import atlas from './voices.json' with {type:'json'}

const atlasWords=new Set(atlas)
export const accents = {auto:'自动',gb:'英音',us:'美音'}
// Older clients stored a source preference in the accent field.
export const normalizeAccent=value=>value==='gb'||value==='us'?value:'auto'

export function trackSources(en){
  const source=atlasWords.has(en)?'Word Atlas':'Kokoro'
  return {gb:source,us:source}
}

// Both accents are published together. Never substitute the opposite
// accent for a learner who explicitly picked British or American English.
export function voiceCandidates(word,preference='auto'){
  const accent=normalizeAccent(preference)
  const options=accent==='auto'?['gb','us']:[accent]
  return options.map(accent=>({accent,source:word.voice[accent]}))
}
export function pronunciation(word,preference){
  return voiceCandidates(word,preference)[0]
}
