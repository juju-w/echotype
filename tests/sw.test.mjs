import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../scripts/sw.js',import.meta.url),'utf8')
const scope='https://example.org/practice/'
function worker(fetch){
  const listeners={}
  const saved=new Map([
    [scope,'installed'],
    [scope+'offline.json',JSON.stringify({parts:['a'.repeat(64)]})],
    [scope+'audio-0.json',JSON.stringify({one:{gb:'1',us:'2'},two:{gb:'3',us:'4'}})]
  ])
  const match=async url=>saved.has(url)?new Response(saved.get(url)):undefined
  const caches={match,open:async()=>({match})}
  const self={registration:{scope},addEventListener:(name,listener)=>{listeners[name]=listener}}
  runInNewContext(source,{version:'example',assets:['./'],preload:[],caches,self,fetch,URL,Response,AbortController,setTimeout,clearTimeout})
  return (path,mode='navigate')=>{
    let job
    listeners.fetch({request:{url:scope+path,method:'GET',mode},respondWith:p=>{job=p}})
    return job
  }
}

test('online navigations always check for a fresh app, without replacing the offline shell',async()=>{
  const request=worker(async (req,options)=>{
    assert.equal(options.cache,'no-cache')
    return new Response('current')
  })
  for(const path of ['','index.html','?version=2','latest','latest.html#practice'])
    assert.equal(await (await request(path)).text(),'current')
  assert.equal(request('api/changes'),undefined)
  assert.equal(request('api/progress','cors'),undefined)
})

test('offline and error responses keep the installed build available',async()=>{
  for(const fetch of [async()=>{throw Error('offline')},async()=>new Response('unavailable',{status:503})]){
    const request=worker(fetch)
    for(const path of ['','latest?source=home'])assert.equal(await (await request(path)).text(),'installed')
  }
})

test('a cold clip can use only the matching offline audio pack and slot',async()=>{
  const request=worker(async()=>{throw Error('offline')})
  const clip=(char,slot)=>request('clips/'+char.repeat(16)+'-'+slot+'.json','cors')
  assert.deepEqual(await (await clip('a',1)).json(),{gb:'3',us:'4'})
  await assert.rejects(clip('a',2),/offline/)
  await assert.rejects(clip('b',1),/offline/)
})

test('a first-visit dictionary response can only populate a matching installed cache',async()=>{
  const {saveFirstPart}=await import('../src/dictionary.js')
  const {createHash}=await import('node:crypto')
  const data=JSON.stringify({'lead pipe':['','铅管']})
  const digest=createHash('sha256').update(data).digest('hex')
  const writes=[]
  const storage={
    keys:async()=>['echo-old','echo-current','vocatape-voice-v1'],
    open:async name=>({
      match:async url=>url===scope+'offline.json'&&Response.json({dictionary:{l:name==='echo-current'?digest:'older'}}),
      put:async(url,res)=>writes.push([name,url,await res.text()])
    })
  }
  await saveFirstPart('l',new Response(data),Promise.resolve({scope}),storage)
  await saveFirstPart('l',new Response(data+' '),Promise.resolve({scope}),storage)
  assert.deepEqual(writes,[['echo-current',scope+'dictionary/l.json',data]])
})

test('worker upgrades copy only unchanged dictionary shards which have already been read',async()=>{
  const listeners={},copied=[]
  const current={dictionary:{l:'keep',a:'changed',z:'not-yet-read'}}
  const old={
    keys:async()=>['dictionary/l.json','dictionary/a.json','dictionary/m.json'].map(k=>({url:scope+k})),
    match:async k=>k===scope+'offline.json'?Response.json({dictionary:{l:'keep',a:'old',m:'gone'}}):new Response('ok')
  }
  const next={addAll:async()=>{},match:async()=>Response.json(current),put:async req=>copied.push(req.url)}
  const caches={keys:async()=>['echo-old','echo-test'],open:async key=>key==='echo-old'?old:next}
  const self={registration:{scope},skipWaiting:async()=>{},addEventListener:(key,fn)=>{listeners[key]=fn}}
  runInNewContext(source,{version:'test',assets:[],preload:[],caches,self,URL,Request,Response})
  let job
  listeners.install({waitUntil:p=>{job=p}})
  await job
  assert.deepEqual(copied,[scope+'dictionary/l.json'])
})
