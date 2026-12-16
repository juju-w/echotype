// Count within the current run, including the just-completed question.
// A skipped word or a missing answer breaks the run, even after a sync.
export function correctStreak(order,done,index){
  let count=1
  for(let i=index-1;i>=0&&done.get(order[i])?.ok;i--)count++
  return count
}

// A short D-major arpeggio. A quieter, faster-decaying overtone gives each
// attack a soft mallet sound. Schedule against the audio clock, not UI timers.
const notes=[[0,587.33,.21],[.077,739.99,.23],[.155,880,.33]]
const octave=[.253,1174.66,.31]
export function playReward(ctx,volume,streak){
  if(!volume)return
  const start=ctx.currentTime
  const bus=ctx.createGain()
  bus.gain.value=volume
  bus.connect(ctx.destination)
  function strike(time,hz,length,peak){
    const osc=ctx.createOscillator(),amp=ctx.createGain()
    osc.frequency.value=hz
    amp.gain.setValueAtTime(0,time)
    amp.gain.linearRampToValueAtTime(peak,time+.008)
    amp.gain.exponentialRampToValueAtTime(peak*.32,time+length*.32)
    amp.gain.exponentialRampToValueAtTime(.0001,time+length)
    osc.connect(amp).connect(bus)
    osc.start(time)
    osc.stop(time+length+.005)
  }
  const bonus=streak===3||(streak>0&&streak%5===0)
  for(const [delay,hz,length] of bonus?[...notes,octave]:notes){
    const peak=hz>1000?.08:.135
    strike(start+delay,hz,length,peak)
    strike(start+delay,hz*2.005,length*.48,peak*.16)
  }
  // Fade pending notes as well as the current one on replay or advance.
  return ()=>bus.gain.setTargetAtTime(0,ctx.currentTime,.004)
}
