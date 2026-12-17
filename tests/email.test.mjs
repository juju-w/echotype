import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import app from '../backend/worker.js'
import {emailSession} from '../backend/email.js'
import {createSync} from '../src/sync.js'
import {collectionParts} from '../src/collections.js'
import {event} from '../src/core.js'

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
    assert.match(cookie,/Max-Age=7776000;/)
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
  const remaining=env.DB.db.prepare('SELECT expires-unixepoch() AS seconds FROM email_sessions').get()
  assert.ok(remaining.seconds<=7776000&&remaining.seconds>=7775995)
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
  for(const path of ['progress','changes','snapshot']){
    const bearer={Authorization:'Bearer '+a.data.account,'If-Match':'0'}
    assert.equal((await request(path,bearer)).status,401)
    assert.equal((await request(path,bearer,'A'.repeat(80),'PUT')).status,401)
  }
  assert.equal((await request('progress',a.headers,'A'.repeat(80),'PUT')).status,405)
  assert.equal(env.DB.db.prepare('SELECT count(*) AS n FROM vaults').get().n,1)
  assert.equal((await request('auth/logout',a.headers,{})).status,200)
  assert.equal((await request('changes',a.headers)).status,401)
  assert.equal((await request('changes',b.headers)).status,200)
  env.DB.db.exec('UPDATE email_sessions SET expires=0')
  assert.equal((await request('changes',b.headers)).status,401)
  env.EMAIL_VAULT_SECRET='cc'.repeat(32)
  assert.equal((await verify(await send())).status,503)
})

test('an existing 30-day session rolls forward 90 days on each active sync, never after expiry',async t=>{
  const {env,request,login,outbox}=setup(t)
  const day=86400
  let stamp=1800000000
  t.mock.method(Date,'now',()=>stamp*1000)
  const {headers}=await login()
  const db=env.DB.db
  const expires=()=>db.prepare('SELECT expires FROM email_sessions').get().expires
  assert.equal(expires(),stamp+90*day)
  db.prepare('UPDATE email_sessions SET expires=?').run(stamp+30*day)
  function renewed(res){
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie')
    assert.equal(cookie.split(';')[0],headers.Cookie)
    assert.match(cookie,/; Path=\/; Max-Age=7776000; HttpOnly; SameSite=Strict; Secure$/)
    assert.equal(expires(),stamp+90*day)
  }
  stamp+=29*day
  renewed(await request('changes?v=2&after=0',headers))
  stamp+=89*day
  renewed(await request('changes?v=2&after=0',headers,[{id:'1'.repeat(64),payload:'A'.repeat(80)}],'PUT'))
  stamp+=89*day
  renewed(await request('changes?v=2&after=1',headers))
  assert.equal(outbox.length,1)
  stamp+=90*day
  const stale=await request('changes?v=2&after=1',headers)
  assert.equal(stale.status,401)
  assert.equal(stale.headers.has('set-cookie'),false)
  assert.equal(expires(),stamp)
})

test('renewal is device-bound and cannot outlive a logout or an expiry during a request',async t=>{
  const {env,request,login,age}=setup(t)
  let stamp=1800000000
  t.mock.method(Date,'now',()=>stamp*1000)
  const a=await login()
  age(61)
  const b=await login()
  const sessions=()=>env.DB.db.prepare('SELECT expires FROM email_sessions ORDER BY expires').all().map(r=>r.expires)
  const old=stamp+7776000
  stamp+=86400
  for(const res of [
    await request('changes?after=-1',a.headers),
    await request('changes',a.headers,[],'PUT'),
    await request('changes',{...a.headers,Authorization:'Session '+'f'.repeat(64)}),
    await request('changes',{...a.headers,Origin:'https://other.example'})
  ]){
    assert.equal(res.ok,false)
    assert.equal(res.headers.has('set-cookie'),false)
  }
  assert.deepEqual(sessions(),[old,old])
  const session=user=>{
    const url=new URL(base+'/api/changes')
    return emailSession(new Request(url,{headers:user.headers}),env,url,user.data.account)
  }
  const delayed=await session(a)
  assert.equal((await request('progress',a.headers)).status,200)
  assert.deepEqual(sessions(),[old,stamp+7776000])
  const logout=await request('auth/logout',a.headers,{})
  assert.match(logout.headers.get('set-cookie'),/Max-Age=0;/)
  stamp++
  assert.equal((await delayed.renew(Response.json({}))).headers.has('set-cookie'),false)
  assert.deepEqual(sessions(),[old])
  const late=await session(b)
  stamp=old
  assert.equal((await late.renew(Response.json({}))).headers.has('set-cookie'),false)
  assert.deepEqual(sessions(),[old])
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

const mark=n=>({type:'mark',id:'mark-'+n,mode:'spell',at:1000+n,word:'private-word-'+n,response:'attempt',active:true})
async function syncFixture(t){
  const {login,env,age}=setup(t)
  const first=await login()
  age(61)
  const second=await login()
  const calls=[]
  let cookie=first.headers.Cookie
  globalThis.fetch.mock.mockImplementation(async(path,options)=>{
    const req=new Request(base+path,{...options,headers:{...options.headers,Cookie:cookie,Origin:base}})
    const res=await app.fetch(req,env)
    const result=await res.clone().json()
    calls.push({method:req.method,path,count:result.results?.length,snapshot:!!result.snapshot})
    return res
  })
  function device(initial=[]){
    const local=new Map(initial.map(e=>[e.id,e]))
    const received=new Map()
    let metadata={}
    const resume=()=>createSync(first.data,{...metadata,events:[...local.values()],confirmed:[...received.values()]},
      async(rows,state)=>{
        for(const row of rows){local.set(row.id,row);received.set(row.id,row)}
        metadata=state
      })
    return {local,resume}
  }
  return {db:env.DB.db,device,calls,first,second,useSecond:()=>{cookie=second.headers.Cookie}}
}

test('an imported book syncs in encrypted parts and restores on another device',async t=>{
  const {device,db,useSecond}=await syncFixture(t)
  const rows=Array.from({length:100},(_,i)=>['custom '+String.fromCharCode(97+Math.floor(i/26))+String.fromCharCode(97+i%26),'释义'.repeat(50),'n.','',''])
  const events=collectionParts('自建词库测试',rows).map(v=>event('collection',v))
  await device(events).resume().flush()
  const payloads=db.prepare('SELECT payload FROM changes').all()
  assert.equal(payloads.length,5)
  assert.ok(payloads.every(r=>r.payload.length<48000&&!r.payload.includes('自建词库测试')))
  useSecond()
  const other=device()
  await other.resume().flush()
  assert.deepEqual([...other.local.values()],events)
})

test('idle checks do not slide the session but an active refresh does, with no extra network call',async t=>{
  let stamp=1800000000
  t.mock.method(Date,'now',()=>stamp*1000)
  const {db,device,calls}=await syncFixture(t)
  const expires=()=>db.prepare('SELECT max(expires) AS latest FROM email_sessions').get().latest
  const client=device().resume()
  const initial=expires()
  stamp+=30
  await client.flush({poll:true})
  assert.equal(expires(),initial)
  assert.match(calls[0].path,/poll=1/)
  stamp+=30
  await client.flush()
  assert.equal(expires(),initial+60)
  assert.equal(calls.length,2)
})

test('encrypted checkpoints bootstrap a second device and reload requests only its delta',async t=>{
  const {device,calls,db,useSecond,first}=await syncFixture(t)
  const history=Array.from({length:520},(_,i)=>mark(i))
  const a=device(history)
  const client=a.resume()
  await client.flush()
  assert.equal(client.dirty,false)
  const snapshot=db.prepare('SELECT * FROM vaults').get()
  assert.equal(snapshot.revision,520)
  assert.ok(snapshot.payload.startsWith('gz1:'))
  assert.ok(!snapshot.payload.includes('private-word'))
  const old=await fetch('/api/progress',{headers:first.headers})
  assert.deepEqual(await old.json(),{payload:'',revision:1})
  client.queue([mark(520)])
  await client.flush()
  useSecond()
  calls.length=0
  const b=device()
  await b.resume().flush()
  assert.deepEqual(calls.map(c=>c.snapshot?'snapshot':c.count),['snapshot',1])
  assert.equal(b.local.size,521)
  assert.deepEqual(b.local.get('mark-111'),mark(111))
  calls.length=0
  await b.resume().flush()
  assert.deepEqual(calls,[{method:'GET',path:'/api/changes?v=2&after=521',count:0,snapshot:false}])
  const c=b.resume()
  c.queue([mark(521)])
  calls.length=0
  await c.flush()
  assert.equal(calls.length,1)
  assert.equal(calls[0].method,'PUT')
  assert.equal(calls[0].count,1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM changes').get().n,522)
  db.exec("UPDATE vaults SET payload='gz1:broken'")
  const d=device()
  calls.length=0
  await d.resume().flush()
  assert.equal(d.local.size,522)
  assert.deepEqual(calls.filter(c=>c.count).map(c=>c.count),[200,200,122])
})

test('parallel answers, offline edits and retry after a failed commit never skip or duplicate events',async t=>{
  const {device,db,calls,first}=await syncFixture(t)
  const a=device([mark(1)])
  await a.resume().flush()
  const b=device()
  await b.resume().flush()
  b.local.set('mark-2',mark(2))
  const reader=b.resume()
  const writer=a.resume()
  writer.queue([mark(3)])
  await writer.flush()
  await reader.flush()
  assert.deepEqual([...b.local.keys()].sort(),['mark-1','mark-2','mark-3'])
  const offline=device([mark(2),mark(4)])
  await offline.resume().flush()
  await a.resume().flush()
  assert.equal(a.local.size,4)
  assert.equal(db.prepare('SELECT count(*) AS n FROM changes').get().n,4)
  let fail=true
  const interrupted=createSync(first.data,{},async rows=>{
    if(fail){fail=false;throw Error('quota')}
    assert.equal(rows.length,4)
  })
  calls.length=0
  await assert.rejects(interrupted.flush(),/quota/)
  await interrupted.flush()
  assert.equal(calls[0].path,calls[1].path)
  db.exec('DELETE FROM email_sessions')
  await assert.rejects(reader.flush(),/重新验证邮箱/)
})
