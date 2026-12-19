// Fetch one initial or illustration pack. Never construct URLs from a search term.
export const validDictionaryPart=key=>/^(?:(?:ipa-)?[a-z]|(?:atlas|extra|art)-\d{1,5})$/.test(key)
const cache=new Map()
// Deep links can load a dictionary shard before the first service worker
// controls the tab. Keep the original bytes only for a matching release.
export async function saveFirstPart(letter,response,ready,storage){
  const {scope}=await ready
  const url=new URL('dictionary/'+letter+'.json',scope).href
  const bytes=await response.arrayBuffer()
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  for(const name of await storage.keys()){
    if(!name.startsWith('echo-'))continue
    const installed=await storage.open(name)
    const manifest=await installed.match(scope+'offline.json')
    if(manifest&&(await manifest.json()).dictionary?.[letter]===digest)
      await installed.put(url,new Response(bytes,{headers:{'Content-Type':'application/json'}}))
  }
}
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
      const first=import.meta.env?.PROD&&navigator.serviceWorker&&!navigator.serviceWorker.controller
      const res=await fetch('./dictionary/'+letter+'.json')
      if(!res.ok)throw Error('词典暂时无法加载')
      if(first)saveFirstPart(letter,res.clone(),navigator.serviceWorker.ready,globalThis.caches).catch(()=>{})
      return res.json()
    }
    cache.set(letter,request().catch(err=>{cache.delete(letter);throw err}))
  }
  return cache.get(letter)
}

export const normalizeTerm=s=>s.trim().replace(/\s+/g,' ').replace(/[‘’]/g,"'").toLowerCase()
// References are a display-only supplement. Keep the saved, supplied and
// original phonetics intact even if the reference shard is stale.
export function referencePart(word,extra){
  if(!extra||word.pack!=null||word.gb||word.us||word.phonetic||extra.phonetic)return ''
  return 'ipa-'+extra.en[0]
}
export function referencePair(part,en){
  if(!Object.hasOwn(part,en))return
  const row=part[en]
  const composed=!!row&&Object.hasOwn(row,'parts')
  const pair=composed?row.parts:row
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(p=>typeof p==='string'&&p.trim()))return
  return {gb:'/'+pair[0]+'/',us:'/'+pair[1]+'/',...(composed&&{composed:true})}
}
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
  const results=searchIndex(words,q,part)
  return results.keys.slice(0,10).map((_,i)=>results.at(i))
}

// Search is global. Prefer exact matches, then prefixes, then senses and phrases.
// A key may occur in several books but the default lookup keeps the built-in entry.
export function searchIndex(words,q,part){
  const exact=[],prefix=[],more=[],seen=new Map()
  for(const word of words){
    const key=normalizeTerm(word.en)
    if(seen.has(key))continue
    if(key===q)exact.unshift(key)
    else if(word.spelling===q)exact.push(key)
    else if(key.startsWith(q))prefix.push(key)
    else if(word.zh.includes(q)||(q.length>1&&key.includes(q)))more.push(key)
    else continue
    seen.set(key,word)
  }
  const other=[]
  for(const key of Object.keys(part)){
    if(seen.has(key))continue
    if(key===q)exact.push(key)
    else if(key.startsWith(q))other.push(key)
  }
  const keys=[...exact,...prefix.sort(),...other.sort(),...more.sort()]
  return {keys,at:i=>keys[i]&&(seen.get(keys[i])||lookup(part,keys[i]))}
}
