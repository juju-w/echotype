import test from 'node:test'
import assert from 'node:assert/strict'
import {mediaOutput} from '../src/playback.js'

test('iPhone sets playback at launch, activates audio only on user interaction and primes once',async()=>{
  const events=[]
  const session={type:'auto'}
  const element={play:async()=>events.push(session.type)}
  const output=mediaOutput({userAgent:'iPhone',audioSession:session},()=>element)
  assert.equal(session.type,'playback')
  assert.deepEqual(events,[])
  output.activate();output.activate()
  assert.deepEqual(events,['playback'])
  assert.equal(output.element(),element)
  assert.ok(element.src.startsWith('data:audio/wav;base64,'))
  assert.ok(!element.loop)
  await output.reconnect()
  output.activate()
  assert.equal(session.type,'playback')
  assert.deepEqual(events,['playback'])
})

test('a standalone app repairs stale playback on a separate task before the next word',async()=>{
  const transitions=[]
  // Simulate an iOS audio process reset: the page still thinks it is in
  // playback. Reassigning the cached value alone has no effect.
  let cached='playback',route='ambient'
  const session={
    get type(){return cached},
    set type(value){
      if(cached===value)return
      transitions.push(value)
      cached=route=value
    }
  }
  const output=mediaOutput({standalone:true,audioSession:session},()=>assert.fail('must not autoplay'))
  assert.ok(output.mobile)
  assert.equal(route,'ambient')
  const first=output.reconnect()
  assert.equal(output.reconnect(),first)
  assert.equal(output.ready(),first)
  await Promise.resolve()
  assert.deepEqual(transitions,['ambient'])
  await first
  assert.equal(route,'playback')
  assert.deepEqual(transitions,['ambient','playback'])
  route='ambient'
  await output.reconnect()
  assert.equal(route,'playback')
  assert.deepEqual(transitions,['ambient','playback','ambient','playback'])
})

test('touch iPads can still play media without audioSession, desktop audio is unaffected',async()=>{
  const nav={platform:'MacIntel',maxTouchPoints:5,userAgent:'Macintosh',get audioSession(){throw Error()}}
  const element={play:async()=>{throw Error('interrupted')}}
  const output=mediaOutput(nav,()=>element)
  assert.ok(output.mobile)
  output.activate()
  assert.equal(output.element(),element)
  await output.reconnect()
  const session={type:'auto'}
  const desktop=mediaOutput({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:0,audioSession:session},()=>assert.fail())
  desktop.activate()
  await desktop.reconnect()
  assert.equal(session.type,'auto')
  assert.equal(desktop.mobile,false)
})
