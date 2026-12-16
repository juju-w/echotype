// Email login is optional. Existing sync-code vaults don't depend on WorkOS.
const encode=new TextEncoder()
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('')
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',encode.encode(s)))
const lifetime=30*24*3600
const now=()=>Math.floor(Date.now()/1000)
const configured=env=>!!(env.WORKOS_CLIENT_ID&&env.WORKOS_API_KEY&&
  /^[a-f0-9]{64}$/i.test(env.EMAIL_VAULT_SECRET||'')&&env.AUTH_LIMIT&&env.MAIL_LIMIT)
const cookieName=url=>url.protocol==='https:'?'__Host-echo_session':'echo_local_session'
function sessionCookie(url,id){
  return cookieName(url)+'='+id+'; Path=/; Max-Age='+(id?lifetime:0)+'; HttpOnly; SameSite=Strict'+
    (url.protocol==='https:'?'; Secure':'')
}
function sessionId(req,url){
  const name=cookieName(url)+'='
  const id=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name))?.slice(name.length)
  return /^[a-f0-9]{64}$/.test(id||'')?id:null
}
function sameSite(req,url){
  const origin=req.headers.get('Origin')
  return (!origin||origin===url.origin)&&(url.protocol==='https:'||['localhost','127.0.0.1','[::1]'].includes(url.hostname))
}
const response=(status,json={},cookie)=>Response.json(json,{status,headers:{
  'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',
  ...(cookie?{'Set-Cookie':cookie}:{})
}})

export async function sessionOwner(req,env,url,account){
  if(!configured(env)||!sameSite(req,url))return null
  const id=sessionId(req,url)
  if(!id)return null
  // A different tab may have signed into another account since this page loaded.
  const row=await env.DB.prepare('SELECT owner FROM email_sessions WHERE sid=? AND owner=? AND expires>?')
    .bind(await sha(id),'email:'+account,now()).first()
  return row?.owner
}

async function issueSession(req,env,url,user){
  const subject=env.WORKOS_CLIENT_ID+'/'+user.id
  const account=await sha('echotype/account/v1/'+subject)
  const key=await crypto.subtle.importKey('raw',encode.encode(env.EMAIL_VAULT_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['sign'])
  const code=hex(await crypto.subtle.sign('HMAC',key,encode.encode('echotype/key/v1/'+subject))).slice(0,40)
  // A missing/rotated secret must not create unreadable data in an existing vault.
  const binding=await sha('echotype/binding/'+code)
  const owner='email:'+account
  const db=env.DB
  const marker=await db.prepare('INSERT INTO email_accounts(owner,key_id) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET owner=excluded.owner RETURNING key_id')
    .bind(owner,binding).first()
  if(marker?.key_id!==binding)return response(503)
  const id=hex(crypto.getRandomValues(new Uint8Array(32)))
  const previous=sessionId(req,url)
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO vaults(owner,payload) VALUES(?,'')").bind(owner),
    db.prepare('DELETE FROM email_sessions WHERE sid=? OR expires<=?').bind(previous?await sha(previous):'',now()),
    db.prepare('INSERT INTO email_sessions(sid,owner,expires) VALUES(?,?,?)').bind(await sha(id),owner,now()+lifetime)
  ])
  return response(200,{account,code,email:user.email},sessionCookie(url,id))
}

async function workos(env,path,data){
  const send=path==='magic_auth'
  return fetch('https://api.workos.com/user_management/'+path,{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(9000),
    headers:{'Content-Type':'application/json',...(send?{Authorization:'Bearer '+env.WORKOS_API_KEY}:{})},
    body:JSON.stringify(data)
  })
}

export async function emailAuth(req,env,url){
  if(!sameSite(req,url))return response(403)
  const action=url.pathname.slice('/api/auth/'.length)
  if(action==='status'&&req.method==='GET')return response(200,{enabled:configured(env)})
  if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||
    req.headers.get('Content-Type')?.split(';')[0]!=='application/json')return response(403)
  if(action==='logout'){
    const id=sessionId(req,url)
    if(id)await env.DB.prepare('DELETE FROM email_sessions WHERE sid=?').bind(await sha(id)).run()
    return response(200,{},sessionCookie(url,''))
  }
  if(!configured(env))return response(503)
  if(!['send','verify'].includes(action))return response(404)
  const size=Number(req.headers.get('Content-Length'))
  if(!size||size>1024)return response(413)
  const input=await req.json().catch(()=>null)
  const email=typeof input?.email==='string'?input.email.trim().toLowerCase():''
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)return response(400)
  const send=action==='send'
  if(!send&&(typeof input.code!=='string'||!/^\d{6}$/.test(input.code)))return response(400)
  const ip=req.headers.get('CF-Connecting-IP')||'local'
  if(!(await env.AUTH_LIMIT.limit({key:action+'/'+ip})).success)return response(429)
  if(send&&!(await env.MAIL_LIMIT.limit({key:await sha(email)})).success)return response(429)
  const result=send?await workos(env,'magic_auth',{email}):
    await workos(env,'authenticate',{
      grant_type:'urn:workos:oauth:grant-type:magic-auth:code',client_id:env.WORKOS_CLIENT_ID,
      client_secret:env.WORKOS_API_KEY,email,code:input.code,
      ...(ip!=='local'?{ip_address:ip}:{}),user_agent:req.headers.get('User-Agent')||'EchoType'
    })
  if(result.status===429)return response(429)
  if(!result.ok)return response(!send&&[400,422].includes(result.status)?401:503)
  // The provider's send response can include the OTP. Never forward it or log it.
  if(send){await result.body?.cancel();return response(200,{sent:true})}
  const {user,impersonator}=await result.json()
  if(impersonator||typeof user?.id!=='string'||!user.id||user.email_verified!==true||
    user.email?.toLowerCase()!==email)return response(401)
  return issueSession(req,env,url,user)
}
