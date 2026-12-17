import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import app from '../backend/worker.js'

const base='https://study.example'
const schema=readFileSync(new URL('../backend/schema.sql',import.meta.url),'utf8')
function database(){
  const db=new DatabaseSync(':memory:')
  db.exec(schema)
  const prepare=sql=>({bind(...args){
    const stmt=db.prepare(sql)
    return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})}
  }})
  return {prepare,batch:rows=>rows.map(row=>row.run()),db}
}
function setup(t){
  const limit={limit:async()=>({success:true})}
  const env={EMAIL_FROM:'login@auth.example.com',RESEND_API_KEY:'test-only',EMAIL_VAULT_SECRET:'ab'.repeat(32),
    AUTH_LIMIT:limit,MAIL_LIMIT:limit,DB:database()}
  t.after(()=>env.DB.db.close())
  const request=(path,headers={},body,method=body?'POST':'GET')=>{
    const url=base+'/api/'+path
    const data=body?JSON.stringify(body):undefined
    return app.fetch(new Request(url,{headers:{Origin:base,'Content-Type':'application/json',
      'Content-Length':String(data?.length||0),...headers},method,body:data}),env)
  }
  const email='learner@example.com'
  const outbox=[]
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url,'https://api.resend.com/emails')
    assert.equal(opts.headers.Authorization,'Bearer test-only')
    const msg=JSON.parse(opts.body)
    assert.equal(msg.from,'VocaTape <login@auth.example.com>')
    assert.equal(msg.to.length,1)
    const code=msg.text.match(/\b\d{6}\b/)[0]
    outbox.push({to:msg.to[0],code})
    return Response.json({id:'private-id'})
  })
  const send=async(address=email)=>{
    const res=await request('auth/send',{},{email:address})
    assert.equal(res.status,200)
    assert.deepEqual(await res.json(),{sent:true})
    return outbox.at(-1).code
  }
  const verify=(code,address=email)=>request('auth/verify',{},{email:address,code})
  const login=async()=>{
    const res=await verify(await send())
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie')
    assert.match(cookie,/^__Host-echo_session=.+HttpOnly; SameSite=Strict; Secure$/)
    const data=await res.json()
    assert.equal(data.access_token,undefined)
    return {data,headers:{Cookie:cookie.split(';')[0],Authorization:'Session '+data.account}}
  }
  const age=seconds=>env.DB.db.prepare('UPDATE email_challenges SET issued=issued-?').run(seconds)
  return {env,request,email,login,send,verify,outbox,age}
}

test('email setup, validation and rate limits fail closed without exposing provider data',async t=>{
  const {request,env,email,send,verify,outbox}=setup(t)
  assert.deepEqual(await (await request('auth/status')).json(),{enabled:true})
  const code=await send('  '+email.toUpperCase()+' ')
  assert.equal(outbox[0].to,email)
  assert.equal((await verify(code,'other@example.com')).status,401)
  for(const bad of ['x,y@example.org','a@@b.com','a@b.com,hello@example.com','x\n@example.com','a..b@c.org']){
    assert.equal((await request('auth/send',{},{email:bad})).status,400)
  }
  assert.equal((await request('auth/send',{Origin:'https://other.example'},{email})).status,403)
  assert.equal((await request('auth/verify',{},{email,code:'abc'})).status,400)
  env.MAIL_LIMIT={limit:async()=>({success:false})}
  assert.equal((await request('auth/send',{},{email})).status,429)
  assert.equal(outbox.length,1)
  delete env.RESEND_API_KEY
  assert.deepEqual(await (await request('auth/status')).json(),{enabled:false})
  assert.equal((await request('auth/send',{},{email})).status,503)
})
test('a verified second device recovers the same vault, with independent revocable sessions',async t=>{
  const {request,env,send,verify,login,age}=setup(t)
  const a=await login()
  age(61)
  const b=await login()
  assert.deepEqual(a.data,b.data)
  assert.notEqual(a.headers.Cookie,b.headers.Cookie)
  const entry={id:'a'.repeat(64),payload:'f'.repeat(72)}
  assert.equal((await request('changes',a.headers,[entry],'PUT')).status,200)
  const result=await (await request('changes',b.headers)).json()
  assert.equal(result.results[0].payload,entry.payload)
  assert.equal((await request('progress',{Authorization:a.headers.Authorization})).status,401)
  assert.equal((await request('progress',{...a.headers,Authorization:'Session '+'1'.repeat(64)})).status,401)
  assert.equal((await request('progress',{Authorization:'Bearer '+a.data.account})).status,404)
  assert.equal((await request('auth/logout',a.headers,{})).status,200)
  assert.equal((await request('changes',a.headers)).status,401)
  assert.equal((await request('changes',b.headers)).status,200)
  env.DB.db.exec('UPDATE email_sessions SET expires=0')
  assert.equal((await request('changes',b.headers)).status,401)
  env.EMAIL_VAULT_SECRET='cc'.repeat(32)
  assert.equal((await verify(await send())).status,503)
})

test('D1 rate limits resends, expires stale codes and atomically consumes a matching code',async t=>{
  const {env,send,verify,request,age,outbox,email}=setup(t)
  const a=await send()
  const row=env.DB.db.prepare('SELECT * FROM email_challenges').get()
  assert.equal(row.proof.length,64)
  assert.notEqual(row.proof,a)
  assert.ok(!JSON.stringify(row).includes(email))
  assert.equal((await request('auth/send',{},{email})).status,429)
  assert.equal(outbox.length,1)
  age(60)
  const b=await send()
  if(a!==b)assert.equal((await verify(a)).status,401)
  assert.deepEqual((await Promise.all([verify(b),verify(b)])).map(x=>x.status).sort(),[200,401])
  assert.equal((await verify(b)).status,401)
  age(60)
  const c=await send()
  age(600)
  assert.equal((await verify(c)).status,401)
  await send('another@example.com')
  assert.equal(env.DB.db.prepare('SELECT count(*) AS n FROM email_challenges').get().n,1)
})

test('five wrong guesses lock the challenge without creating accounts',async t=>{
  const {send,verify,env}=setup(t)
  const good=await send()
  const bad=good==='000000'?'111111':'000000'
  for(let i=0;i<5;i++)assert.equal((await verify(bad)).status,401)
  assert.equal((await verify(good)).status,401)
  assert.equal(env.DB.db.prepare('SELECT count(*) AS n FROM email_accounts').get().n,0)
})

test('mail failures never return provider details or leave an active code',async t=>{
  const {request,email,env}=setup(t)
  for(const status of [403,429,503]){
    globalThis.fetch.mock.mockImplementation(async()=>status===503?Promise.reject(Error('private')):new Response('private',{status}))
    const res=await request('auth/send',{},{email})
    assert.equal(res.status,status===429?429:503)
    assert.deepEqual(await res.json(),{})
    assert.equal(env.DB.db.prepare('SELECT count(*) AS n FROM email_challenges').get().n,0)
  }
})
