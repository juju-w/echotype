// Verification issues a device session and a stable key for this mailbox.
const encode=new TextEncoder()
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('')
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',encode.encode(s)))
const lifetime=90*24*3600
const now=()=>Math.floor(Date.now()/1000)
const configured=env=>!!(env.RESEND_API_KEY&&mailbox(env.EMAIL_FROM)&&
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

export async function emailSession(req,env,url,account){
  if(!configured(env)||!sameSite(req,url))return null
  const id=sessionId(req,url)
  if(!id)return null
  // A different tab may have signed into another account since this page loaded.
  const sid=await sha(id)
  const row=await env.DB.prepare('SELECT owner,expires FROM email_sessions WHERE sid=? AND owner=? AND expires>?')
    .bind(sid,'email:'+account,now()).first()
  if(!row)return null
  return {
    owner:row.owner,
    async renew(res){
      const stamp=now(),expires=stamp+lifetime
      if(!res.ok||row.expires>=expires)return res
      // Recheck after the sync. An in-flight request must never recreate a
      // logged-out session, revive an expired one or shorten a later renewal.
      const updated=await env.DB.prepare(`
        UPDATE email_sessions SET expires=?
        WHERE sid=? AND owner=? AND expires>? AND expires<? RETURNING expires`)
        .bind(expires,sid,row.owner,stamp,expires).first()
      if(updated)res.headers.set('Set-Cookie',sessionCookie(url,id))
      return res
    }
  }
}

async function issueSession(req,env,url,email){
  const subject='mailbox/v1/'+email
  const account=await sha('echotype/account/v1/'+subject)
  const code=(await sign(env,'echotype/key/v1/'+subject)).slice(0,40)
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
  return response(200,{account,code,email},sessionCookie(url,id))
}

function mailbox(value){
  if(typeof value!=='string'||value.length>254)return false
  const [local,domain,...extra]=value.split('@')
  return !!domain&&!extra.length&&local.length<=64&&!local.includes('..')&&
    /^[a-z0-9_%+\-](?:[a-z0-9._%+\-]*[a-z0-9_%+\-])?$/i.test(local)&&
    domain.includes('.')&&domain.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
}

async function sign(env,message){
  const key=await crypto.subtle.importKey('raw',encode.encode(env.EMAIL_VAULT_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['sign'])
  return hex(await crypto.subtle.sign('HMAC',key,encode.encode(message)))
}

function generateCode(){
  // Reject the partial range so all six-digit strings are equally likely.
  let n
  do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=4294000000)
  return String(n%1000000).padStart(6,'0')
}
const proof=(env,recipient,nonce,code)=>sign(env,'otp/v1/'+recipient+'/'+nonce+'/'+code)
const ttl=600
async function sendCode(env,email,recipient){
  if(!(await env.MAIL_LIMIT.limit({key:recipient})).success)return response(429)
  const code=generateCode()
  const nonce=hex(crypto.getRandomValues(new Uint8Array(16)))
  const stamp=now()
  const db=env.DB
  // Enforce the cooldown across all edge locations, including concurrent sends.
  const saved=await db.prepare(`
    INSERT INTO email_challenges(recipient,nonce,proof,issued) VALUES(?,?,?,?)
    ON CONFLICT(recipient) DO UPDATE SET nonce=excluded.nonce,proof=excluded.proof,
      issued=excluded.issued,attempts=0,used=0
    WHERE email_challenges.issued<=excluded.issued-60 RETURNING issued`)
    .bind(recipient,nonce,await proof(env,recipient,nonce,code),stamp).first()
  if(!saved)return response(429)
  await db.prepare('DELETE FROM email_challenges WHERE issued<=?').bind(stamp-ttl).run()
  const result=await fetch('https://api.resend.com/emails',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(9000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.RESEND_API_KEY},
    body:JSON.stringify({
      from:'VocaTape <'+env.EMAIL_FROM+'>',to:[email],subject:'VocaTape 登录验证码',
      text:'你的 VocaTape 登录验证码是 '+code+'，10 分钟内有效。\n\n请勿将验证码告诉他人。如果不是你本人操作，请忽略此邮件。'
    })
  }).catch(()=>null)
  await result?.body?.cancel()
  if(!result?.ok){
    await db.prepare('DELETE FROM email_challenges WHERE recipient=? AND nonce=?').bind(recipient,nonce).run()
    return response(result?.status===429?429:503)
  }
  return response(200,{sent:true})
}

async function consumeCode(env,recipient,code){
  const challenge=await env.DB.prepare('SELECT nonce FROM email_challenges WHERE recipient=?').bind(recipient).first()
  if(!challenge)return false
  // One atomic check and update. A resend invalidates even an in-flight verification.
  const digest=await proof(env,recipient,challenge.nonce,code)
  const row=await env.DB.prepare(`
    UPDATE email_challenges SET attempts=attempts+1,used=(proof=?)
    WHERE recipient=? AND nonce=? AND issued>? AND attempts<5 AND used=0 RETURNING used`)
    .bind(digest,recipient,challenge.nonce,now()-ttl).first()
  return row?.used===1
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
  if(!mailbox(email))return response(400)
  const send=action==='send'
  if(!send&&(typeof input.code!=='string'||!/^\d{6}$/.test(input.code)))return response(400)
  const ip=req.headers.get('CF-Connecting-IP')||'local'
  if(!(await env.AUTH_LIMIT.limit({key:action+'/'+ip})).success)return response(429)
  const recipient=await sign(env,'recipient/v1/'+email)
  if(send)return sendCode(env,email,recipient)
  if(!await consumeCode(env,recipient,input.code))return response(401)
  return issueSession(req,env,url,email)
}
