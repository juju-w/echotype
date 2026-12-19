import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {locate,createVoiceStore} from '../src/extended-audio.js'
import published from '../src/voice-shards.json' with {type:'json'}

const hash=s=>createHash('sha256').update(s).digest().subarray(0,8)
const gb=Buffer.alloc(103),us=Buffer.alloc(136)
for(const clip of [gb,us]){
  clip.write('OggS')
  clip.write('OpusHead',28)
}
function fixture({hasGB=true}={}){
  const table=Buffer.alloc(72)
  const term=hash('lead pipe')
  term.copy(table,24)
  table.fill(255,48)
  Buffer.from('01234567abcdef89','hex').copy(table,32)
  table.writeUInt32BE(123,40)
  table.writeUInt16BE(hasGB?gb.length:0,44)
  table.writeUInt16BE(us.length,46)
  const shards=[]
  shards[term.readUInt16BE(0)>>>7]=hash(table).toString('hex')
  const calls=[]
  const request=async(url,opts)=>{
    calls.push({url,opts})
    if(url.includes('/ix-'))return new Response(table)
    const range=opts.headers.Range
    const clip=range==='bytes=123-225'?gb:us
    return new Response(clip,{status:206,headers:{'Content-Range':range.replace('=',' ')+'/4096'}})
  }
  return {shards,table,term,request,calls}
}

test('voice catalog has one immutable index per nine-bit prefix',()=>{
  assert.equal(published.length,512)
  assert.equal(new Set(published).size,512)
  assert.ok(published.every(id=>/^[a-f0-9]{16}$/.test(id)))
})
test('sorted binary index selects the exact accent, including offset zero',()=>{
  const {table,term}=fixture()
  assert.deepEqual(locate(table,term,'gb'),{pack:'01234567abcdef89',start:123,size:gb.length})
  assert.equal(locate(table,term,'us').start,123+gb.length)
  table.writeUInt32BE(0,40)
  assert.equal(locate(table,term,'gb').start,0)
  assert.equal(locate(table,hash('lead role'),'gb'),undefined)
  assert.equal(locate(table.subarray(1),term,'gb'),undefined)
})
test('one verified index, distinct byte ranges, deduplicated replay and no search text in URLs',async()=>{
  const {request,shards,calls}=fixture()
  const get=createVoiceStore(shards,{request})
  const [a,b,c]=await Promise.all(['gb','us','gb'].map(ac=>get(' Lead   Pipe ',[ac])))
  assert.equal(a.bytes,c.bytes)
  assert.equal(a.bytes.length,gb.length)
  assert.equal(b.bytes.length,us.length)
  assert.equal(calls.length,3)
  assert.deepEqual(calls.slice(1).map(c=>c.opts.headers.Range).sort(),['bytes=123-225','bytes=226-361'])
  for(const {url,opts} of calls){
    assert.match(url,/^https:\/\/audio\.vocatape\.com\/(?:ix|v1)-[a-f0-9]{16}\.bin$/)
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'no-referrer')
  }
})
test('a missing GB track never switches an explicit choice to US',async()=>{
  const {request,shards,calls}=fixture({hasGB:false})
  const get=createVoiceStore(shards,{request})
  assert.equal(await get('lead pipe',['gb']),null)
  assert.equal(calls.length,1)
  assert.equal((await get('lead pipe',['gb','us'])).accent,'us')
  assert.equal(calls[1].opts.headers.Range,'bytes=123-258')
})
test('corrupt index, ignored Range, wrong offset and broken audio all fail closed and allow retry',async()=>{
  const {request,shards}=fixture()
  const bad=[
    new Response(new Uint8Array(72)),
    new Response(gb),
    new Response(gb,{status:206,headers:{'Content-Range':'bytes 122-224/4096'}}),
    new Response(Buffer.alloc(gb.length),{status:206,headers:{'Content-Range':'bytes 123-225/4096'}})
  ]
  const get=createVoiceStore(shards,{request:(url,opts)=>{
    if(bad.length===4||(!url.includes('/ix-')&&bad.length))return bad.shift()
    return request(url,opts)
  }})
  for(let i=0;i<4;i++)assert.equal(await get('lead pipe',['gb']),null)
  assert.equal((await get('lead pipe',['gb'])).bytes.length,gb.length)
})
test('complete per-clip cache entries work after restart while offline, even for a shared pack',async()=>{
  const {request,shards}=fixture()
  const saved=new Map()
  const storage=async()=>({match:async k=>saved.get(k)?.clone(),put:async(k,r)=>{
    assert.equal(r.status,200)
    saved.set(k,r)
  }})
  const online=createVoiceStore(shards,{request,storage})
  for(const a of ['us','gb'])await online('lead pipe',[a])
  assert.equal(saved.size,3)
  let calls=0
  const offline=createVoiceStore(shards,{storage,request:async()=>{calls++;throw Error()}})
  assert.equal((await offline('lead pipe',['us'])).bytes.length,us.length)
  assert.equal((await offline('lead pipe',['gb'])).bytes.length,gb.length)
  assert.equal(calls,0)
})
test('no cache permission or a slow network will not block device fallback',async()=>{
  const {request,shards}=fixture()
  const get=createVoiceStore(shards,{request,storage:async()=>{throw Error()}})
  assert.ok(await get('lead pipe',['gb']))
  const slow=createVoiceStore(shards,{timeout:10,request:(_,opts)=>new Promise((_,reject)=>
    opts.signal.addEventListener('abort',()=>reject(Error('timeout'))))})
  assert.equal(await slow('lead pipe',['gb']),null)
})
