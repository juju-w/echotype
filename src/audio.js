import {useEffect,useRef,useState} from 'react'
import {playReward} from './reward.js'
import {mediaOutput} from './playback.js'
import {createVoiceStore} from './extended-audio.js'
import shards from './voice-shards.json' with {type:'json'}
const output=mediaOutput(navigator)
const extended=createVoiceStore(shards)
let opus
function supportsExtended(){
  // Never allocate the iPhone playback element before the first user gesture.
  if(window.ECHO_AUDIO||location.protocol==='file:')return false
  return opus??=!!document.createElement('audio').canPlayType('audio/ogg; codecs="opus"')
}
export function warmExtended(en,accent){
  if(!navigator.connection?.saveData&&supportsExtended())extended(en,[accent])
}
const packs=new Map()
export function fetchPack(id){
  if(window.ECHO_AUDIO)return Promise.resolve(window.ECHO_AUDIO[id])
  if(packs.size>=36&&!packs.has(id))packs.delete(packs.keys().next().value)
  if(!packs.has(id))packs.set(id,fetch('./audio-'+id+'.json').then(response=>{
    if(!response.ok)throw Error()
    return response.json()
  }).catch(()=>{packs.delete(id);return null}))
  return packs.get(id)
}
// Serve one word per request. Full packs remain the offline fallback for
// older clients and the standalone file. Both accents share a single fetch.
const versions=import.meta.env.PROD?__PACK_HASHES__:[]
const pairs=new Map()
export function fetchPair(word,priority='auto'){
  if(word.pack==null)return Promise.resolve(null)
  if(window.ECHO_AUDIO)return Promise.resolve(window.ECHO_AUDIO[word.pack]?.[word.en])
  const fallback=async()=> (await fetchPack(word.pack))?.[word.en]
  if(!versions[word.pack])return fallback()
  const key=versions[word.pack]+'-'+word.slot
  if(!pairs.has(key)){
    if(pairs.size>=60)pairs.delete(pairs.keys().next().value)
    const job=fetch('./clips/'+key+'.json',{priority}).then(async res=>{
      if(!res.ok)throw Error()
      const result=await res.json()
      if(!result.gb||!result.us)throw Error()
      return result
    }).catch(fallback).then(result=>{
      if(!result)pairs.delete(key)
      return result
    })
    pairs.set(key,job)
  }
  return pairs.get(key)
}
let ctx
function unlockContext(){
  try{
    if(!ctx||ctx.state==='closed')ctx=new AudioContext()
    if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }catch{}
}
export function unlock(){
  // Keep the iPhone word player independent of the Web Audio effects mixer.
  // Create the mixer only when there is an actual sound effect to play.
  if(output.mobile)output.activate()
  else unlockContext()
}
export function releaseAudio(){
  if(!output.mobile||!ctx)return
  const old=ctx
  ctx=null
  if(old.state!=='closed')old.close().catch(()=>{})
}
export function cue(kind,level,quiet){
  if(!level)return
  unlockContext()
  if(!ctx||ctx.state!=='running')return
  const [hz,end,length,gain]={
    key:[870,360,.025,.042],bad:[190,120,.082,.08],delete:[600,290,.028,.032],
    miss:[300,178,.13,.055]
  }[kind]
  const osc=ctx.createOscillator(),amp=ctx.createGain(),t=ctx.currentTime
  osc.type=kind==='key'?'triangle':'sine'
  osc.frequency.setValueAtTime(hz,t)
  osc.frequency.exponentialRampToValueAtTime(end,t+length)
  amp.gain.setValueAtTime(.0001,t)
  amp.gain.linearRampToValueAtTime(gain*level*(quiet?.15:1),t+.003)
  amp.gain.exponentialRampToValueAtTime(.0001,t+length)
  osc.connect(amp).connect(ctx.destination);osc.start(t);osc.stop(t+length+.01)
}
const buffers=new Map()
async function decode(word,accent){
  const key=word.id+'-'+accent
  if(!buffers.has(key)){
    if(buffers.size>14)buffers.delete(buffers.keys().next().value)
    buffers.set(key,fetchPair(word).then(async pair=>{
      const value=pair?.[accent]
      if(!value||!ctx)throw Error()
      const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(value),c=>c.charCodeAt(0)).buffer)
      // Keep soft consonants. The older Kokoro clips contain substantial silence.
      const channel=buffer.getChannelData(0),sr=buffer.sampleRate
      let from=0,to=channel.length-1
      while(from<to&&Math.abs(channel[from])<.004)from++
      while(to>from&&Math.abs(channel[to])<.004)to--
      const start=Math.max(0,from/sr-.04)
      return {buffer,start,length:Math.min(buffer.duration,to/sr+.08)-start}
    }).catch(()=>{buffers.delete(key);return null}))
  }
  return buffers.get(key)
}
export function prepare(word,accent){
  if(!word)return
  if(word.pack==null){
    window.speechSynthesis?.getVoices()
    warmExtended(word.en,accent)
    return
  }
  if(ctx&&!output.mobile)decode(word,accent)
  else fetchPair(word)
}
export function usePlayer(){
  const [status,setStatus]=useState('idle')
  const [actual,setActual]=useState(null)
  const state=useRef({sequence:0})
  const reward=(volume,streak)=>{
    if(!volume)return
    unlockContext()
    if(!ctx||ctx.state!=='running')return
    const quiet=status==='playing'||status==='loading'
    state.current.fadeReward=playReward(ctx,volume*(quiet?.4:1),streak)
  }
  const stop=()=>{
    const s=state.current
    s.sequence++
    s.fadeReward?.()
    s.fadeReward=null
    if(s.speech){s.speech=null;window.speechSynthesis.cancel()}
    if(s.source){s.source.onended=null;s.source.stop();s.source=null}
    if(s.media){
      s.media.onplaying=s.media.onended=s.media.onerror=null
      s.media.pause()
    }
  }
  useEffect(()=>{
    if(!output.mobile)return stop
    // Never restore "auto" on backgrounding, or auto-play on return.
    const visible=()=>{if(!document.hidden)output.reconnect()}
    const restored=e=>{if(e.persisted)visible()}
    document.addEventListener('visibilitychange',visible)
    window.addEventListener('pageshow',restored)
    return ()=>{
      document.removeEventListener('visibilitychange',visible)
      window.removeEventListener('pageshow',restored)
      stop()
    }
  },[])
  const play=async(word,candidates,speed,advancing=false)=>{
    stop()
    const s=state.current,seq=s.sequence
    const change=v=>{if(seq===s.sequence)setStatus(v)}
    unlock();change('loading')
    setActual(null)
    const localSpeech=()=>{
      if(seq!==s.sequence)return
      const tts=window.speechSynthesis
      const voices=tts?.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang))||[]
      const region=accent=>accent==='gb'?'en-GB':'en-US'
      const choose=accent=>voices.find(v=>v.lang.replace('_','-').toLowerCase()===region(accent).toLowerCase())
      const pick=candidates.find(v=>choose(v.accent))||candidates[0]
      const voice=choose(pick.accent)||(candidates.length>1&&voices[0])
      if(!voice){change('unavailable');return}
      const speech=s.speech=new SpeechSynthesisUtterance(word.en)
      speech.lang=voice.lang
      speech.voice=voice
      speech.rate=speed
      speech.onstart=()=>change('playing')
      speech.onend=()=>change('idle')
      speech.onerror=()=>change('error')
      setActual({word,voice:{...pick,source:'系统语音'}})
      tts.speak(speech)
    }
    if(word.pack==null){
      if(!supportsExtended())return localSpeech()
      const route=advancing?output.ready():output.reconnect()
      const [clip]=await Promise.all([extended(word.en,candidates.map(v=>v.accent)),route])
      if(seq!==s.sequence)return
      if(!clip)return localSpeech()
      const media=s.media=output.element()
      let active=true
      const release=()=>{
        if(seq!==s.sequence||!active)return false
        active=false
        media.onplaying=media.onended=media.onerror=null
        return true
      }
      // Safari versions differ in their ability to decode Opus in Ogg.
      const fallback=()=>{if(release())localSpeech()}
      setActual({word,voice:{accent:clip.accent,source:'Kokoro'}})
      // WebKit can reject blob: media while offline, even with cached bytes.
      media.src='data:audio/ogg;base64,'+btoa(Array.from(clip.bytes,b=>String.fromCharCode(b)).join(''))
      media.preservesPitch=true
      media.playbackRate=speed
      media.onplaying=()=>change('playing')
      media.onended=()=>{if(release())change('idle')}
      media.onerror=fallback
      try{await media.play()}catch(err){
        if(err.name==='NotAllowedError'){if(release())change('blocked')}
        else fallback()
      }
      return
    }
    // Play recordings directly through iOS's media channel even at 1x.
    // An interrupted Web Audio context must not block word playback.
    if(output.mobile||speed!==1||!ctx||ctx.state!=='running'){
      const route=advancing?output.ready():output.reconnect()
      const [pair]=await Promise.all([fetchPair(word),route])
      if(seq!==s.sequence)return
      const voice=candidates.find(v=>pair?.[v.accent])
      if(!voice){change('error');return}
      const trim=!output.mobile&&ctx?.state==='running'?await decode(word,voice.accent):null
      if(seq!==s.sequence)return
      setActual({word,voice})
      const media=s.media=output.element()
      media.src='data:audio/mpeg;base64,'+pair[voice.accent]
      media.preservesPitch=true
      media.playbackRate=speed
      if(trim?.start)media.currentTime=trim.start
      media.onplaying=()=>change('playing')
      media.onended=()=>change('idle')
      media.onerror=()=>change('error')
      try{await media.play();return}
      catch(err){
        if(seq!==s.sequence)return
        media.onplaying=media.onended=media.onerror=null
        media.pause()
        if(output.mobile&&speed===1)unlockContext()
        if(speed!==1||ctx?.state!=='running'){
          change(err.name==='NotAllowedError'?'blocked':'error')
          return
        }
      }
    }
    let item
    for(const voice of candidates){
      item=await decode(word,voice.accent)
      if(seq!==s.sequence)return
      if(!item)continue
      setActual({word,voice})
      break
    }
    if(ctx&&ctx.state!=='running'){change('blocked');return}
    if(!item){change('error');return}
    const source=s.source=ctx.createBufferSource()
    source.buffer=item.buffer
    source.connect(ctx.destination)
    source.onended=()=>{if(seq===s.sequence){s.source=null;change('idle')}}
    source.start(0,item.start,item.length);change('playing')
  }
  return {status,play,actual,reward,clear:()=>{stop();setStatus('idle');setActual(null)}}
}
