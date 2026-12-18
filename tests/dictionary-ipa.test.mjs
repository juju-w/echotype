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
  let original=0,blank=0,phrases=0,singles=0,composed=0
  const available=new Set(builtin),components=new Set()
  let allPhrases=Array.from(builtin).filter(k=>k.includes(' ')).length,missingPhrases=0
  for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
    const base=get(letter),part='ipa-'+letter
    assert.ok(validDictionaryPart(part))
    const refs=get(part)
    for(const k of Object.keys(base)){
      if(builtin.has(k))continue
      if(k.includes(' '))allPhrases++
      if(base[k][0]){original++;available.add(k)}
      else if(!Object.hasOwn(refs,k)){
        blank++
        if(k.includes(' '))missingPhrases++
      }
    }
    for(const [k,pair] of Object.entries(refs)){
      assert.ok(!builtin.has(k)&&k.startsWith(letter)&&base[k]?.[0]==='',k)
      if(pair.parts){
        assert.ok(referencePair(refs,k)?.composed&&k.includes(' '),k)
        assert.ok(pair.parts.every(s=>/^[\p{Ll}\p{Lm} ]+$/u.test(s)&&s.split(' ').length>=k.split(' ').length),k)
        for(const t of k.split(' '))components.add(t)
        composed++
        continue
      }
      assert.ok(/^[a-z]+( [a-z]+){0,5}$/.test(k)&&pair.length===2&&referencePair(refs,k),k)
      assert.ok(pair.every(s=>s.includes('ˈ')&&/^[\p{Ll}\p{Lm} ]+$/u.test(s)&&s.split(' ').length===k.split(' ').length),k)
      if(k.includes(' '))phrases++
      else {singles++;available.add(k)}
    }
  }
  assert.deepEqual({original,blank,phrases,singles,composed},{original:203077,blank:332366,phrases:171483,singles:4007,composed:38983})
  assert.equal(allPhrases,363441)
  assert.equal(allPhrases-missingPhrases,228758)
  for(const t of components)assert.ok(available.has(t),t)
  for(const k of ['x-axis','xylophone','sedona','aldi','neet','inter virum et uxorem','e.g.','live on air','authorization to use']){
    assert.equal(referencePair(get('ipa-'+k[0]),k),undefined)
  }
})

test('phrase assembly resolves contrasting readings and reduces unstressed words',()=>{
  const phrase=k=>referencePair(get('ipa-'+k[0]),k)
  assert.deepEqual(phrase('lead pipe'),{gb:'/led paɪp/',us:'/led paɪp/',composed:true})
  assert.equal(phrase('lead role').us,'/liːd roʊl/')
  assert.equal(phrase('lead poisoning').gb,'/led ˈpɔɪzənɪŋ/')
  assert.equal(phrase('wind tunnel').us,'/wɪnd ˈtʌnəl/')
  assert.equal(phrase('wind up').gb,'/waɪnd ʌp/')
  assert.equal(phrase('live on').gb,'/lɪv ɒn/')
  assert.equal(phrase('live broadcast').us,'/laɪv ˈbrɔːdkæst/')
  assert.equal(phrase('get out of the way').gb,'/ɡet aʊt əv ðə weɪ/')
  assert.equal(phrase('bank of england').gb,'/bæŋk əv ˈɪŋɡlənd/')
  assert.equal(phrase('insurance company').gb,'/ɪnˈʃʊərəns ˈkʌmpəni/')
  assert.equal(phrase('family reunion').us,'/ˈfæməli ˌriːˈjuːniən/')
  assert.equal(referencePair({x:{parts:['x']}},'x'),undefined)
})
