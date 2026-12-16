const name='echo-'+version
const base=self.registration.scope
const allowed=new Set(assets.map(s=>new URL(s,base).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(name)
  const queue=preload.filter(p=>p.startsWith('./audio-'))
  await cache.addAll(preload.filter(p=>!p.startsWith('./audio-')).map(p=>new Request(new URL(p,base),{cache:'reload'})))
  // Avoid competing with the first exercise for dozens of concurrent requests.
  async function warm(){
    while(queue.length)await cache.add(new Request(new URL(queue.shift(),base),{cache:'reload',priority:'low'}))
  }
  await Promise.all([warm(),warm()])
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
  const clip=u.href.startsWith(base)&&/^clips\/[0-9a-f]{16}-\d+\.json$/.test(u.href.slice(base.length))
  if(e.request.method!=='GET'||(!clip&&!allowed.has(u.href)))return
  e.respondWith((async()=>{
    const cache=await caches.open(name)
    const hit=await cache.match(u.href)
    if(hit)return hit
    const response=await fetch(e.request)
    if(response.ok&&response.status===200)await cache.put(u.href,response.clone()).catch(()=>{})
    return response
  })())
})
