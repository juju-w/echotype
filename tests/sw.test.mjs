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
