import {decode,union} from './core.js'

const enc=new TextEncoder()
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
const digest=async s=>crypto.subtle.digest('SHA-256',enc.encode(s))
export const storageKey=async c=>'echo:1:'+hex(await digest('device/'+c)).slice(0,24)
export const enabled=globalThis.location?.protocol!=='file:'&&!!import.meta.env?.PROD
export async function auth(action,data){
  if(!enabled)return {enabled:false}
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

const snapshotInterval=500
const maxSnapshotBytes=16*1024*1024
function base64(bytes){
  let text=''
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(text)
}
async function transform(bytes,stream){
  const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader()
  const chunks=[]
  let size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.length
    if(size>maxSnapshotBytes){await reader.cancel();throw Error('快照过大')}
    chunks.push(value)
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

// Scope the queue, crypto and cursor to one verified account and one tab.
// Only records read back in server order can enter a checkpoint.
export function createSync({code,account},{cursor=0,confirmed=[],snapshotCount=0,events=[]},commit){
  const remote=new Map(confirmed.map(e=>[e.id,e]))
  const pending=new Map()
  function queue(rows){
    for(const e of rows)if(!remote.has(e.id))pending.set(e.id,e)
  }
  queue(events)
  const key=digest('echo/key/'+code).then(raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']))
  const params=(iv,seq)=>seq?{name:'AES-GCM',iv,additionalData:enc.encode('snapshot/gz1/'+seq)}:{name:'AES-GCM',iv}
  async function seal(bytes,seq){
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const encrypted=await crypto.subtle.encrypt(params(iv,seq),await key,bytes)
    const payload=new Uint8Array(12+encrypted.byteLength)
    payload.set(iv);payload.set(new Uint8Array(encrypted),12)
    return base64(payload)
  }
  async function unseal(value,seq){
    const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0))
    return new Uint8Array(await crypto.subtle.decrypt(params(bytes.slice(0,12),seq),await key,bytes.slice(12)))
  }
  async function request(path,body){
    const res=await fetch('/api/'+path,{cache:'no-store',credentials:'same-origin',
      signal:AbortSignal.timeout(15000),headers:{Authorization:'Session '+account},method:body?'PUT':'GET',body})
    if(res.status===401)throw Error('请重新验证邮箱')
    if(!res.ok||!res.headers.get('content-type')?.includes('json'))throw Error('同步暂不可用，记录仍保存在本机。')
    return res.json()
  }
  const parse=bytes=>JSON.parse(new TextDecoder().decode(bytes))
  async function accept(rows,seq,snapshot=false){
    const validated=decode({v:2,events:rows})
    const count=remote.size+validated.filter(e=>!remote.has(e.id)).length
    const saved=snapshot?count:snapshotCount
    await commit(validated,{cursor:seq,count,snapshotCount:saved})
    snapshotCount=saved
    cursor=seq
    for(const e of validated){remote.set(e.id,e);pending.delete(e.id)}
  }
  async function publish(){
    if(remote.size-snapshotCount<snapshotInterval||!globalThis.CompressionStream)return
    // Once the history reaches its size cap, retain the last usable snapshot
    // and serve remaining records as ordinary deltas.
    const json=enc.encode(JSON.stringify([...remote.values()]))
    if(json.length<=maxSnapshotBytes){
      const compressed=await transform(json,new CompressionStream('gzip'))
      const payload=await seal(compressed,cursor)
      if(payload.length<=1024*1024)await request('snapshot?after='+cursor,payload)
    }
    snapshotCount=remote.size
    await commit([],{cursor,count:remote.size,snapshotCount})
  }
  async function exchange(body,poll=false){
    let allowSnapshot=!cursor&&!body&&!!globalThis.DecompressionStream
    for(;;){
      const page=await request('changes?v=2&after='+cursor+(allowSnapshot?'&snapshot=1':'')+(poll?'&poll=1':''),body)
      body=undefined
      if(allowSnapshot&&page.snapshot){
        allowSnapshot=false
        let rows
        try{
          if(!Number.isSafeInteger(page.seq)||page.seq<=0)throw Error()
          const bytes=await unseal(page.snapshot,page.seq)
          rows=decode({v:2,events:parse(await transform(bytes,new DecompressionStream('gzip')))})
          if(!rows.length)throw Error()
        }catch{continue} // Any unreadable cache can be rebuilt from the log.
        await accept(rows,page.seq,true)
        continue
      }
      const {results}=page
      if(!Array.isArray(results))throw Error('同步暂不可用')
      if(!results.length)return
      let after=cursor
      for(const r of results){
        if(!Number.isSafeInteger(r.seq)||r.seq<=after)throw Error('同步顺序异常')
        after=r.seq
      }
      const rows=await Promise.all(results.map(async r=>parse(await unseal(r.payload))))
      await accept(rows,after)
      if(!(page.more??(results.length===50)))return
    }
  }
  async function flush({poll=false}={}){
    if(!cursor||!pending.size)await exchange(undefined,poll)
    // Keep edits made while this batch is in flight for the next flush.
    const outgoing=[...pending.values()]
    for(let i=0;i<outgoing.length;){
      const batch=[]
      let size=0
      while(i<outgoing.length&&batch.length<40&&size<140000){
        const e=outgoing[i++]
        if(!pending.has(e.id))continue
        const payload=await seal(enc.encode(JSON.stringify(e)))
        if(payload.length>48000)throw Error('单条学习记录过大，请导出备份。')
        batch.push({id:hex(await digest(code+'/'+e.id)),payload})
        size+=payload.length+120
      }
      if(batch.length)await exchange(JSON.stringify(batch))
    }
    if(outgoing.some(e=>pending.has(e.id)))throw Error('部分记录尚未确认')
    // A failed optional checkpoint must not undo a successful log transfer.
    await publish().catch(()=>{})
  }
  return {queue,flush,get dirty(){return pending.size>0}}
}
