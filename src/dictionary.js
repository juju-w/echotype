// Fetch one initial or illustration pack. Never construct URLs from a search term.
export const validDictionaryPart=key=>/^(?:[a-z]|atlas-\d{1,5})$/.test(key)
const cache=new Map()
export function dictionaryPart(letter){
  if(!validDictionaryPart(letter))return Promise.resolve({})
  if(!cache.has(letter)){
    if(cache.size>=4)cache.delete(cache.keys().next().value)
    const request=async()=>{
      // On a file:// deep link the React app can mount before the final JSON tags.
      if(window.ECHO_AUDIO&&document.readyState==='loading'){
        await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
      }
      const embedded=document.getElementById('dictionary-'+letter)
      if(embedded)return JSON.parse(embedded.textContent)
      if(window.ECHO_AUDIO)throw Error('离线词典不完整')
      const res=await fetch('./dictionary/'+letter+'.json')
      if(!res.ok)throw Error('词典暂时无法加载')
      return res.json()
    }
    cache.set(letter,request().catch(err=>{cache.delete(letter);throw err}))
  }
  return cache.get(letter)
}

export const normalizeTerm=s=>s.trim().replace(/\s+/g,' ').replace(/[‘’]/g,"'").toLowerCase()
export const systemVoice={gb:'系统语音',us:'系统语音'}
const collectible=key=>/^[a-z][a-z.'-]*( [a-z][a-z.'-]*)*$/.test(key)&&key.length<=64
// Only send the spelling and short local gloss with a saved dictionary word.
// Images, longer definitions and examples stay out of progress sync.
export function savedEntry(word){
  if(!word?.id?.startsWith('lex:'))return {}
  return {entry:[word.en,word.zh.slice(0,160),(word.phonetic||'').slice(0,100)]}
}
export function withSavedEntries(catalog,events){
  let entries
  for(const e of events){
    if(!['mark','answer'].includes(e.type)||e.mode!=='spell'||!Array.isArray(e.entry)||e.entry.length!==3)continue
    const [en,zh,phonetic]=e.entry
    if(!e.entry.every(s=>typeof s==='string'&&!/[\x00-\x1f]/.test(s))||!collectible(en)||!zh||zh.length>160||phonetic.length>100||e.word!=='lex:'+en)continue
    entries??=Object.assign(Object.create(null),catalog.entries)
    entries[e.word]={id:e.word,en,zh,phonetic,custom:true,voice:systemVoice}
  }
  return entries?{...catalog,entries}:catalog
}
export function lookup(part,en){
  const key=normalizeTerm(en)
  if(!Object.hasOwn(part,key))return
  const [phonetic,...senses]=part[key]
  const word={en:key,phonetic,senses,zh:senses[0],voice:systemVoice}
  if(collectible(key))word.id='lex:'+key
  return word
}
export function dictionaryMatches(words,query,part){
  const q=normalizeTerm(query)
  if(!q)return []
  const results=new Map(),partial=[]
  const add=w=>{
    const key=normalizeTerm(w.en)
    if(!results.has(key))results.set(key,w)
  }
  for(const w of words){
    const key=normalizeTerm(w.en)
    if(key===q)add(w)
    else if(key.startsWith(q)&&partial.length<10)partial.push(w)
  }
  const exact=lookup(part,q)
  if(exact)add(exact)
  partial.forEach(add)
  if((q.length>1||/\p{Script=Han}/u.test(q))&&results.size<10){
    for(const w of words){
      if(w.zh.includes(q)||normalizeTerm(w.en).includes(q))add(w)
      if(results.size>=10)break
    }
    if(results.size<10)for(const key of Object.keys(part)){
      if(key.startsWith(q))add(lookup(part,key))
      if(results.size>=10)break
    }
  }
  return [...results.values()].slice(0,10)
}
