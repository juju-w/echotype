// Fetch only the requested initial. Keep the standalone HTML network-free.
const cache=new Map()
export function dictionaryPart(letter){
  if(!/^[a-z]$/.test(letter))return Promise.resolve({})
  if(!cache.has(letter)){
    if(cache.size>=4)cache.delete(cache.keys().next().value)
    const request=async()=>{
      const embedded=document.getElementById('dictionary-'+letter)
      if(embedded)return JSON.parse(embedded.textContent)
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
export function lookup(part,en){
  const key=normalizeTerm(en)
  if(!Object.hasOwn(part,key))return
  const [phonetic,...senses]=part[key]
  return {en:key,phonetic,senses,zh:senses[0],voice:systemVoice}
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
  if(q.length>1&&results.size<10){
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
