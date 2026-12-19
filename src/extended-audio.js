import {normalizeTerm} from './dictionary.js'

const origin='https://audio.vocatape.com/'
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const digest=async bytes=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
const rowSize=24

// Each sorted row stores a term hash, a pack hash, an offset and two lengths.
// The client only requests immutable IDs. Imported text never goes in a URL.
export function locate(bytes,key,accent){
  if(bytes.length%rowSize||!['gb','us'].includes(accent))return
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let lo=0,hi=bytes.length/rowSize
  while(lo<hi){
    const mid=(lo+hi)>>>1,at=mid*rowSize
    let cmp=0
    for(let j=0;j<8&&!cmp;j++)cmp=bytes[at+j]-key[j]
    if(cmp<0)lo=mid+1
    else if(cmp>0)hi=mid
    else{
      const gb=view.getUint16(at+20),us=view.getUint16(at+22)
      const size=accent==='gb'?gb:us
      if(!size)return
      const start=view.getUint32(at+16)+(accent==='gb'?0:gb)
      return {pack:hex(bytes.subarray(at+8,at+16)),start,size}
    }
  }
}

function memo(limit){
  const entries=new Map()
  return (key,get)=>{
    if(entries.has(key))return entries.get(key)
    if(entries.size>=limit)entries.delete(entries.keys().next().value)
    const job=get().catch(()=>{if(entries.get(key)===job)entries.delete(key);return null})
    entries.set(key,job)
    return job
  }
}

// CacheStorage rejects HTTP 206. Store only the extracted complete Ogg file,
// with its own key so two ranges of one pack can never replace each other.
async function cached(storage,key,load,valid){
  let cache
  try{
    cache=await storage()
    const hit=await cache?.match(key)
    if(hit){
      const bytes=new Uint8Array(await hit.arrayBuffer())
      if(await valid(bytes))return bytes
    }
  }catch{}
  const bytes=await load()
  if(!await valid(bytes))throw Error('Invalid voice data')
  try{await cache?.put(key,new Response(bytes))}catch{}
  return bytes
}

export function createVoiceStore(shards,{
  request=fetch,storage=()=>globalThis.caches?.open('vocatape-voice-v1'),timeout=3500
}={}){
  const index=memo(24),clips=memo(48)
  async function download(url,range){
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),timeout)
    try{
      const headers=range?{Range:'bytes='+range.start+'-'+(range.start+range.size-1)}:{}
      const res=await request(url,{headers,signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
      const expected=range&&('bytes '+range.start+'-'+(range.start+range.size-1)+'/')
      if(range?res.status!==206||!res.headers.get('Content-Range')?.startsWith(expected):res.status!==200){
        await res.body?.cancel()
        throw Error('Unexpected voice response')
      }
      return new Uint8Array(await res.arrayBuffer())
    }finally{clearTimeout(timer)}
  }
  async function resolve(en){
    const key=await digest(new TextEncoder().encode(normalizeTerm(en)))
    const id=shards[(key[0]<<1)|(key[1]>>>7)]
    if(!/^[0-9a-f]{16}$/.test(id))return
    const url=origin+'ix-'+id+'.bin'
    const bytes=await index(id,()=>cached(storage,url,()=>download(url),async b=>
      b.length>0&&b.length%rowSize===0&&hex((await digest(b)).subarray(0,8))===id))
    if(bytes)return {key,bytes}
  }
  async function get(en,accents){
    try{
      const row=await resolve(en)
      if(!row)return null
      for(const accent of accents){
        const range=locate(row.bytes,row.key,accent)
        if(!range)continue
        const url=origin+'v1-'+range.pack+'.bin'
        const key=url+'?clip='+range.start+'-'+range.size
        const bytes=await clips(key,()=>cached(storage,key,()=>download(url,range),b=>
          b.length===range.size&&b.length>48&&new TextDecoder().decode(b.subarray(0,4))==='OggS'&&
          new TextDecoder().decode(b.subarray(28,36))==='OpusHead'))
        if(bytes)return {bytes,accent}
        break
      }
    }catch{}
    return null
  }
  return get
}
