import atlas from './voices.json' with {type:'json'}
import recordings from './recordings.json' with {type:'json'}

const synthesized = new Set(atlas)
export const accents = {auto:'Atlas 优先',human:'真人优先',gb:'英音',us:'美音'}

export function trackSources(en){
  const fallback=synthesized.has(en)?'Word Atlas':'Kokoro'
  const source=accent=>recordings[en]?.[accent]?'Wikimedia Commons':fallback
  return {gb:source('gb'),us:source('us')}
}
export const isRecording=(word,accent)=>word.voice[accent]==='Wikimedia Commons'
export const hasRecording=word=>isRecording(word,'gb')||isRecording(word,'us')

// Fixed accents never cross over in regular practice. A recording-only group
// can change accent, but cannot select any synthetic track, even on a retry.
const primary=['Word Atlas','Wikimedia Commons','Kokoro']
const peopleFirst=['Wikimedia Commons','Word Atlas','Kokoro']
export function voiceLabel(source){
  return source==='Wikimedia Commons'?'真人':source==='Word Atlas'?'Atlas 合成':'预制合成'
}
export function voiceCandidates(word,preference='auto',humanOnly=false){
  const accents=preference==='us'?['us','gb']:['gb','us']
  const priority=preference==='human'||humanOnly?peopleFirst:primary
  const options=humanOnly||!['us','gb'].includes(preference)?accents:accents.slice(0,1)
  return options.map(accent=>({accent,human:isRecording(word,accent),source:word.voice[accent]}))
    .filter(v=>priority.includes(v.source)&&(!humanOnly||v.human))
    .sort((a,b)=>priority.indexOf(a.source)-priority.indexOf(b.source))
}
export function pronunciation(word,preference,humanOnly=false){
  return voiceCandidates(word,preference,humanOnly)[0]
}
