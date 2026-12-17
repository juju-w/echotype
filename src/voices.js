import atlas from './voices.json' with {type:'json'}
import recordings from './recordings.json' with {type:'json'}

const synthesized = new Set(atlas)
export const accents = {auto:'自动',gb:'英音',us:'美音'}
// Older clients stored a source preference in the accent field.
export const normalizeAccent=value=>value==='gb'||value==='us'?value:'auto'

export function trackSources(en){
  const fallback=synthesized.has(en)?'Word Atlas':'Kokoro'
  const source=accent=>recordings[en]?.[accent]?'Wikimedia Commons':fallback
  return {gb:source('gb'),us:source('us')}
}
export const isRecording=(word,accent)=>word.voice[accent]==='Wikimedia Commons'
export const hasRecording=word=>isRecording(word,'gb')||isRecording(word,'us')

// Fixed accents never cross over in regular practice. A recording-only group
// can change accent, but cannot select any synthetic track, even on a retry.
const priority=['Word Atlas','Wikimedia Commons','Kokoro']
export function voiceCandidates(word,preference='auto',humanOnly=false){
  const accent=normalizeAccent(preference)
  const both=accent==='us'?['us','gb']:['gb','us']
  const options=humanOnly||accent==='auto'?both:[accent]
  return options.map(accent=>({accent,human:isRecording(word,accent),source:word.voice[accent]}))
    .filter(v=>priority.includes(v.source)&&(!humanOnly||v.human))
    .sort((a,b)=>priority.indexOf(a.source)-priority.indexOf(b.source))
}
export function pronunciation(word,preference,humanOnly=false){
  return voiceCandidates(word,preference,humanOnly)[0]
}
