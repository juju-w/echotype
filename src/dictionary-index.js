import {lookup,normalizeTerm} from './dictionary.js'
import illustrated from './illustrated.json' with {type:'json'}

export const alphabet=[...'abcdefghijklmnopqrstuvwxyz']
export const pageSize=8
const artwork=new Set(illustrated)
export const hasIllustration=w=>!!w.atlas||(!w.custom&&artwork.has(w.id))
export const initial=s=>/^[a-z]/.test(s)?s[0]:''
const compare=(a,b)=>a===b?0:a<b?-1:1

export function dictionaryScopes(catalog){
  const builtIn=Object.values(catalog.entries).filter(w=>!w.custom)
  return [
    {id:'all',name:'全部词条',count:765026},
    {id:'learn',name:'内置词库',count:builtIn.length},
    {id:'pictures',name:'图文词典',count:builtIn.filter(hasIllustration).length},
    ...catalog.books.map(b=>({id:b.id,name:b.name,count:b.ids.length}))
  ]
}

export function defaultScope(catalog,word){
  // Only entries exclusive to an imported book need their own directory.
  if(word?.custom&&!word.id?.startsWith('lex:')){
    return catalog.books.find(b=>b.custom&&b.ids.includes(word.id))?.id||'all'
  }
  return 'all'
}

// Order the catalog independently of the published (stratified) lesson sequence.
// Keep just the current letter of ECDICT in memory and hydrate visible rows only.
export function directory(catalog,scope){
  const book=catalog.books.find(b=>b.id===scope)
  const source=book?book.ids.map(id=>catalog.entries[id]):Object.values(catalog.entries)
  const byTerm=new Map()
  for(const word of source){
    if(!book&&word.custom)continue
    if(scope==='pictures'&&!hasIllustration(word))continue
    byTerm.set(normalizeTerm(word.en),word)
  }
  const letters=Object.fromEntries(alphabet.map(l=>[l,[]]))
  for(const key of byTerm.keys())letters[key[0]].push(key)
  for(const keys of Object.values(letters))keys.sort(compare)
  return {letters,byTerm}
}

export function letterIndex({letters,byTerm},letter,part){
  const own=letters[letter]||[]
  const keys=part?[...own,...Object.keys(part).filter(k=>k[0]===letter&&!byTerm.has(k))].sort(compare):own
  return {keys,at:i=>keys[i]&&(byTerm.get(keys[i])||lookup(part,keys[i]))}
}

export function adjacentLetter(letters,letter,direction){
  for(let i=alphabet.indexOf(letter)+direction;i>=0&&i<alphabet.length;i+=direction){
    if(letters[alphabet[i]].length)return alphabet[i]
  }
}
