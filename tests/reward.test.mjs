import {test} from 'node:test'
import assert from 'node:assert/strict'
import {correctStreak,playReward} from '../src/reward.js'

test('a streak includes the new correct answer once, within the current order only',()=>{
  const order=['a','b','c','d','e']
  const done=new Map(['a','b','c','d'].map(id=>[id,{ok:true}]))
  assert.equal(correctStreak(order,done,0),1)
  assert.equal(correctStreak(order,done,2),3)
  assert.equal(correctStreak(order,done,4),5)
  for(const kind of ['submitted','skip','reveal']){
    done.set('c',{ok:false,kind})
    assert.equal(correctStreak(order,done,3),1)
    assert.equal(correctStreak(order,done,4),2)
  }
  done.delete('c')
  assert.equal(correctStreak(order,done,4),2)
  assert.equal(correctStreak(['e','b'],done,0),1)
})

test('reward uses one volume control, adds a milestone note and fades on demand',()=>{
  const voices=[],fades=[]
  const ctx={
    currentTime:5,
    createGain(){
      return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},
        setTargetAtTime(value,at){fades.push([value,at])}}}
    },
    createOscillator(){
      return {frequency:{},connect:node=>node,start(at){voices.push([this.frequency.value,at])},stop(at){assert.ok(at<5.6)}}
    }
  }
  assert.equal(playReward(ctx,0,3),undefined)
  assert.equal(voices.length,0)
  for(const n of [1,2,3,4,5,6,10,20]){
    voices.length=0
    const fade=playReward(ctx,.5,n)
    const notes=voices.filter(([hz])=>hz<1175)
    assert.deepEqual(notes.map(([hz])=>hz),[3,5,10,20].includes(n)?[587.33,739.99,880,1174.66]:[587.33,739.99,880])
    assert.equal(notes[0][1],ctx.currentTime)
    assert.ok(notes.slice(1).every(([,at],i)=>at>notes[i][1]))
    fade()
    assert.deepEqual(fades.pop(),[0,ctx.currentTime])
  }
})
