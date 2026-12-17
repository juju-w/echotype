import test from 'node:test'
import assert from 'node:assert/strict'
import {mediaOutput} from '../src/playback.js'

test('iPhone requests media playback, primes only once and restores the prior session on exit',()=>{
  const events=[]
  const session={type:'auto'}
  const element={play:async()=>events.push(session.type)}
  const output=mediaOutput({userAgent:'iPhone',audioSession:session},()=>element)
  assert.equal(session.type,'auto')
  output.activate();output.activate()
  assert.deepEqual(events,['playback'])
  assert.equal(output.element(),element)
  assert.ok(element.src.startsWith('data:audio/wav;base64,'))
  assert.ok(!element.loop)
  output.release()
  assert.equal(session.type,'auto')
  output.activate()
  assert.equal(session.type,'playback')
  assert.deepEqual(events,['playback'])
})
test('touch iPads can still play media without audioSession, desktop audio is unaffected',()=>{
  const nav={platform:'MacIntel',maxTouchPoints:5,userAgent:'Macintosh',get audioSession(){throw Error()}}
  const element={play:async()=>{throw Error('interrupted')}}
  const output=mediaOutput(nav,()=>element)
  assert.ok(output.mobile)
  output.activate()
  assert.equal(output.element(),element)
  output.release()
  const desktop=mediaOutput({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:0},()=>assert.fail())
  desktop.activate()
  assert.equal(desktop.mobile,false)
})
