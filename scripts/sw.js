const name='echo-'+version
const base=self.registration.scope
const allowed=new Set(assets.map(s=>new URL(s,base).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(name)
  await cache.addAll(preload.map(p=>new Request(new URL(p,base),{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('echo-')&&key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url)
  u.search=''
  u.hash=''
  if(u.href===base+'index.html')u.pathname=new URL(base).pathname
  if(e.request.method!=='GET'||!allowed.has(u.href))return
  e.respondWith((async()=>{
    const cache=await caches.open(name)
    const hit=await cache.match(u.href)
    if(hit)return hit
    const response=await fetch(e.request)
    if(response.ok&&response.status===200)await cache.put(u.href,response.clone()).catch(()=>{})
    return response
  })())
})
