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
  const env={WORKOS_CLIENT_ID:'local-test',WORKOS_API_KEY:'test-only',EMAIL_VAULT_SECRET:'ab'.repeat(32),
    AUTH_LIMIT:limit,MAIL_LIMIT:limit,DB:database()}
  t.after(()=>env.DB.db.close())
  const request=(path,headers={},body,method=body?'POST':'GET')=>{
    const url=base+'/api/'+path
    const data=body?JSON.stringify(body):undefined
    return app.fetch(new Request(url,{headers:{Origin:base,'Content-Type':'application/json',
      'Content-Length':String(data?.length||0),...headers},method,body:data}),env)
  }
  const email='learner@example.com'
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(new URL(url).origin,'https://api.workos.com')
    if(url.endsWith('/magic_auth'))return Response.json({code:'654321',object:'magic_auth'})
    const input=JSON.parse(opts.body)
    assert.equal(input.grant_type,'urn:workos:oauth:grant-type:magic-auth:code')
    if(input.code!=='654321')return Response.json({message:'private failure'},{status:400})
    return Response.json({access_token:'private-token',user:{id:'user_test',email,email_verified:true}})
  })
  const login=async()=>{
    const res=await request('auth/verify',{},{email,code:'654321'})
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie')
    assert.match(cookie,/^__Host-echo_session=.+HttpOnly; SameSite=Strict; Secure$/)
    const data=await res.json()
    assert.equal(data.access_token,undefined)
    return {data,headers:{Cookie:cookie.split(';')[0],Authorization:'Session '+data.account}}
  }
  return {env,request,email,login}
}

test('email setup, validation and rate limits fail closed without exposing provider data',async t=>{
  const {request,env,email}=setup(t)
  const send=await request('auth/send',{},{email})
  assert.deepEqual(await send.json(),{sent:true})
  assert.equal((await request('auth/verify',{},{email,code:'123456'})).status,401)
  assert.equal((await request('auth/verify',{},{email:'other@example.com',code:'654321'})).status,401)
  assert.equal((await request('auth/send',{Origin:'https://other.example'},{email})).status,403)
  assert.equal((await request('auth/verify',{},{email,code:'abc'})).status,400)
  env.MAIL_LIMIT={limit:async()=>({success:false})}
  assert.equal((await request('auth/send',{},{email})).status,429)
  delete env.WORKOS_API_KEY
  assert.deepEqual(await (await request('auth/status')).json(),{enabled:false})
  assert.equal((await request('auth/send',{},{email})).status,503)
})
test('a verified second device recovers the same vault, with independent revocable sessions',async t=>{
  const {request,env,email,login}=setup(t)
  const a=await login(),b=await login()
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
  assert.equal((await request('auth/verify',{},{email,code:'654321'})).status,503)
})
