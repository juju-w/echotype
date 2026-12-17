import {decode,union} from './core.js'

const enc=new TextEncoder()
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
const digest=async s=>crypto.subtle.digest('SHA-256',enc.encode(s))
export const newCode=()=>hex(crypto.getRandomValues(new Uint8Array(20)))
export const formatCode=c=>c.match(/.{1,5}/g).join('-')
export const storageKey=async c=>'echo:1:'+hex(await digest('device/'+c)).slice(0,24)
const server=import.meta.env?.VITE_SYNC_URL||''
export const enabled=location.protocol!=='file:'&&(!!server||import.meta.env?.PROD)
export async function auth(action,data){
  if(!enabled||server&&new URL(server,location.href).origin!==location.origin)return {enabled:false}
  const options=data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}
  let res
  try{
    res=await fetch('/api/auth/'+action,{...options,cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)})
  }catch{throw Error('无法连接登录服务，请联网后重试。')}
  if(res.status===400&&action==='send')throw Error('请检查邮箱地址格式。')
  if(res.status===429)throw Error(action==='send'?'发送受限，请稍后再试。同一邮箱每分钟可发送一次。':'请求较频繁，请稍后再试。')
  if(res.status===401)throw Error('验证码有误或已失效。请检查最新邮件，输错 5 次后需重新获取。')
  if(!res.ok||!res.headers.get('content-type')?.includes('json'))throw Error('邮箱登录暂不可用，进度仍在本机。')
  return res.json()
}
const clients=new Map()
export function forget(){clients.clear()}

async function connect(code,create,catalog,accountId){
  const token=hex(await digest('echo/auth/'+code))
  const key=await crypto.subtle.importKey('raw',await digest('echo/key/'+code),'AES-GCM',false,['encrypt','decrypt'])
  const seal=async value=>{
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(value)))
    return btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted)))
  }
  const unseal=async value=>{
    const bytes=Uint8Array.from(atob(value),ch=>ch.charCodeAt(0))
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
    return JSON.parse(new TextDecoder().decode(raw))
  }
  const request=async(path,body)=>{
    const res=await fetch((accountId?'':server)+'/api/'+path,{cache:'no-store',credentials:accountId?'same-origin':'omit',
      signal:AbortSignal.timeout(9500),headers:{Authorization:accountId?'Session '+accountId:'Bearer '+token,'If-Match':'0'},
      method:body?'PUT':'GET',body})
    if(accountId&&res.status===401)throw Error('请重新验证邮箱')
    if(res.status===404)throw Error('未找到账号，请检查同步码')
    if(!res.ok||!res.headers.get('content-type')?.includes('json'))throw Error('同步暂不可用，记录仍保存在本机。')
    return res.json()
  }
  // Keep the old encrypted snapshot read-only for existing accounts.
  const row=await request('progress',create?await seal({v:1,groups:{},mistakes:{},last:{id:0,at:0}}):undefined)
  const old=row.payload?decode(await unseal(row.payload),catalog):[]
  const known=new Set()
  let cursor=0
  return async local=>{
    const received=[]
    let after=cursor
    while(true){
      const {results}=await request('changes?after='+after)
      for(const r of results){
        received.push(await unseal(r.payload))
        after=r.seq
      }
      if(results.length<50)break
    }
    const remote=decode({v:2,events:received},catalog)
    const all=union(old,local,remote)
    for(const e of remote)known.add(e.id)
    const pending=all.filter(e=>!known.has(e.id))
    for(let i=0;i<pending.length;){
      const batch=[]
      let size=0
      while(i<pending.length&&batch.length<40&&size<140000){
        const e=pending[i++],payload=await seal(e)
        if(payload.length>48000)throw Error('单条学习记录过大，请导出备份。')
        batch.push({id:hex(await digest(code+'/'+e.id)),payload})
        size+=payload.length+120
      }
      await request('changes',JSON.stringify(batch))
      batch.forEach((_,j)=>known.add(pending[i-batch.length+j].id))
    }
    cursor=after
    return all
  }
}
export async function synchronize(code,local,catalog,create=false,accountId){
  if(!/^[a-f0-9]{40}$/.test(code))throw Error('请完整输入 8 段同步码')
  const key=(accountId||'sync')+':'+code
  if(!clients.has(key))clients.set(key,await connect(code,create,catalog,accountId))
  return clients.get(key)(local)
}
