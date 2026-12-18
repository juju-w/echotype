import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {lookup,referencePart,referencePair,savedEntry,validDictionaryPart} from '../src/dictionary.js'
const get=key=>JSON.parse(readFileSync('public/dictionary/'+key+'.json','utf8'))

test('automatic references never override imported, saved, dictionary or built-in phonetics',()=>{
  const entry=lookup(get('t'),'throat infection')
  assert.equal(referencePart(entry,entry),'ipa-t')
  for(const fields of [{gb:'test'},{us:'test'},{pack:0},{phonetic:'saved'}]){
    assert.equal(referencePart({...entry,...fields},entry),'')
  }
  assert.equal(referencePart(entry,{...entry,phonetic:'original'}),'')
  assert.equal(referencePart(entry,undefined),'')
  assert.deepEqual(referencePair(get('ipa-t'),entry.en),{gb:'/ˈθrəʊt ɪnˈfɛkʃən/',us:'/ˈθroʊt ɪnˈfɛkʃən/'})
  assert.equal(savedEntry(entry).entry[2],'')
  assert.equal(referencePair({x:['a','']},'x'),undefined)
  assert.equal(referencePair({},'constructor'),undefined)
  for(const key of ['ipa-a.json','ipa-a/../x','ipa-Z','ipa-ab','ipa-','ipa-0'])assert.ok(!validDictionaryPart(key))
})

test('all reference pairs fill real blanks and stay separate from source rows',()=>{
  const {entries}=parseBooks(readFileSync('src/books.txt','utf8'))
  const builtin=new Set(Object.values(entries).map(w=>w.en.toLowerCase()))
  let original=0,blank=0,phrases=0,singles=0
  for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
    const base=get(letter),part='ipa-'+letter
    assert.ok(validDictionaryPart(part))
    const refs=get(part)
    for(const k of Object.keys(base)){
      if(builtin.has(k))continue
      if(base[k][0])original++
      else if(!Object.hasOwn(refs,k))blank++
    }
    for(const [k,pair] of Object.entries(refs)){
      assert.ok(!builtin.has(k)&&k.startsWith(letter)&&base[k]?.[0]==='',k)
      assert.ok(/^[a-z]+( [a-z]+){0,5}$/.test(k)&&pair.length===2&&referencePair(refs,k),k)
      assert.ok(pair.every(s=>s.includes('ˈ')&&/^[\p{Ll}\p{Lm} ]+$/u.test(s)&&s.split(' ').length===k.split(' ').length),k)
      if(k.includes(' '))phrases++
      else singles++
    }
  }
  assert.deepEqual({original,blank,phrases,singles},{original:203077,blank:371349,phrases:171483,singles:4007})
  for(const k of ['x-axis','xylophone','sedona','aldi','neet','inter virum et uxorem','e.g.','lead pipe']){
    assert.equal(referencePair(get('ipa-'+k[0]),k),undefined)
  }
})
