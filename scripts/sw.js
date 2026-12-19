const name='echo-'+version
const base=self.registration.scope
const clips='echotype-clips-v1'
const allowed=new Set(assets.map(s=>new URL(s,base).href))
const pages=new Set(['','index.html','latest','latest.html'].map(path=>base+path))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(name)
  const queue=preload.filter(p=>p.startsWith('./audio-'))
  await cache.addAll(preload.filter(p=>!p.startsWith('./audio-')).map(p=>new Request(new URL(p,base),{cache:'reload'})))
  // Reuse unchanged audio from the installed release. A slow or unavailable
  // audio pack should never pin learners to an obsolete word list.
  const manifest=new URL('offline.json',base).href
  const current=await (await cache.match(manifest)).json()
  const oldName=(await caches.keys()).find(key=>key.startsWith('echo-')&&key!==name)
  const old=oldName&&await caches.open(oldName)
  const savedManifest=await old?.match(manifest)
  const previous=await savedManifest?.json().catch(()=>null)
  async function warm(){
    while(queue.length){
      const path=queue.shift(),url=new URL(path,base)
      const id=Number(path.match(/audio-(\d+)/)[1])
      try{
        const saved=previous?.parts?.[id]===current.parts[id]&&await old.match(url)
        if(saved)await cache.put(url,saved)
        else if(!old)await cache.add(new Request(url,{cache:'reload',priority:'low'}))
      }catch{ /* Uncached words can still load on demand. */ }
    }
  }
  await Promise.all([warm(),warm()])
  // Retain downloaded dictionary pages across upgrades when their content
  // is unchanged. Never prefetch the rest of the dictionary on install.
  if(old&&previous?.dictionary){
    for(const req of await old.keys()){
      if(!req.url.startsWith(base+'dictionary/'))continue
      const key=req.url.slice((base+'dictionary/').length,-5)
      if(!current.dictionary?.[key]||previous.dictionary[key]!==current.dictionary[key])continue
      const saved=await old.match(req)
      if(saved)await cache.put(req,saved).catch(()=>{})
    }
  }
  // Older workers mixed immutable per-word clips into the app cache.
  if(old){
    const media=await caches.open(clips)
    for(const req of await old.keys()){
      if(!req.url.startsWith(base+'clips/'))continue
      const response=await old.match(req)
      if(response)await media.put(req,response).catch(()=>{})
    }
  }
  await self.skipWaiting()
})()))
// Keep the last complete build for offline starts. A live HTML response may
// refer to a new bundle that the active worker hasn't installed yet.
async function openPage(request){
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),4500)
  try{
    const response=await fetch(request,{cache:'no-cache',signal:controller.signal})
    if(response.ok)return response
    return await caches.match(base,{cacheName:name})||response
  }catch(error){
    const fallback=await caches.match(base,{cacheName:name})
    if(fallback)return fallback
    throw error
  }finally{clearTimeout(timeout)}
}
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('echo-')&&key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
// A previously unheard word may already be in a cached offline pack.
// Match the requested digest before looking up its slot, just as the builder does.
async function offlineClip(url){
  const [,hash,slot]=url.match(/\/clips\/([0-9a-f]{16})-(\d+)\.json$/)
  const bundle=await caches.open(name)
  const metadata=await bundle.match(base+'offline.json')
  if(!metadata)return
  const {parts}=await metadata.json()
  const id=parts.findIndex(part=>part.startsWith(hash))
  if(id<0)return
  const saved=await bundle.match(base+'audio-'+id+'.json')
  if(!saved)return
  const pair=Object.values(await saved.json())[Number(slot)]
  if(pair)return Response.json(pair)
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url)
  u.search=''
  u.hash=''
  if(e.request.method==='GET'&&e.request.mode==='navigate'&&pages.has(u.href)){
    e.respondWith(openPage(e.request))
    return
  }
  if(u.href===base+'index.html')u.pathname=new URL(base).pathname
  const clip=u.href.startsWith(base)&&/^clips\/[0-9a-f]{16}-\d+\.json$/.test(u.href.slice(base.length))
  if(e.request.method!=='GET'||(!clip&&!allowed.has(u.href)))return
  e.respondWith((async()=>{
    const cache=await caches.open(clip?clips:name)
    const hit=await cache.match(u.href)
    if(hit)return hit
    let response
    try{response=await fetch(e.request)}
    catch(error){
      const fallback=clip&&await offlineClip(u.href)
      if(fallback)return fallback
      throw error
    }
    if(response.ok&&response.status===200)await cache.put(u.href,response.clone()).catch(()=>{})
    return response
  })())
})
