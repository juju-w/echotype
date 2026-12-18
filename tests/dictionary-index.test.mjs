import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {dictionaryScopes,defaultScope,directory,letterIndex,adjacentLetter,alphabet,hasIllustration} from '../src/dictionary-index.js'
import {searchIndex,validDictionaryPart,normalizeTerm} from '../src/dictionary.js'

const catalog=parseBooks(readFileSync('src/books.txt','utf8'))
const words=Object.values(catalog.entries)
const all=directory(catalog,'all')
const path='public/dictionary/'
const snapshot=JSON.parse(readFileSync('data/vocatape/art/manifest.json'))

test('the default directory combines both text sources and ECDICT while imported terms keep their own book',()=>{
  const scopes=dictionaryScopes(catalog)
  assert.deepEqual(scopes.slice(0,3),[
    {id:'all',name:'全部词条',count:765026},
    {id:'learn',name:'内置词库',count:15110},
    {id:'pictures',name:'图文词典',count:7298+snapshot.images.length}
  ])
  assert.deepEqual(scopes.slice(3).map(s=>s.id),catalog.books.map(b=>b.id))
  for(const word of [undefined,catalog.entries.library,catalog.entries.attic,{custom:true,id:'lex:xylophone'}]){
    assert.equal(defaultScope(catalog,word),'all')
  }
  const book={id:'my-book',custom:true,ids:['custom-word']}
  assert.equal(defaultScope({books:[book]},{custom:true,id:'custom-word'}),book.id)
  const x=letterIndex(all,'x',JSON.parse(readFileSync(path+'x.json')))
  assert.equal(x.keys.length,1178)
  assert.equal(x.at(x.keys.indexOf('xylophone')).id,'lex:xylophone')
  assert.equal(x.at(x.keys.indexOf('x-ray')),catalog.entries['x-ray'])
  assert.deepEqual(directory(catalog,'learn').letters.x,['x-ray','xenophobia','xerox'])
})

test('A–Z and book views keep stable listening groups, distinguish source from artwork and skip empty initials',()=>{
  const frozen=catalog.books.map(b=>b.ids.slice())
  const pictures=directory(catalog,'pictures')
  assert.equal(all.byTerm.size,15110)
  assert.equal(pictures.byTerm.size,7298+snapshot.images.length)
  for(const [k,w] of all.byTerm){
    assert.equal(pictures.byTerm.has(k),hasIllustration(w))
  }
  assert.ok(pictures.byTerm.get('cheque').atlas)
  assert.ok(pictures.byTerm.has('attic')&&!pictures.byTerm.get('attic').atlas)
  assert.equal(hasIllustration({custom:true,id:'attic',en:'attic'}),false)
  for(const b of catalog.books){
    const d=directory(catalog,b.id)
    const keys=Object.values(d.letters).flat()
    assert.deepEqual(keys,b.ids.map(id=>normalizeTerm(catalog.entries[id].en)).sort())
    const used=alphabet.filter(l=>d.letters[l].length)
    for(const [i,l] of used.entries()){
      for(const n of [-1,1])assert.equal(adjacentLetter(d.letters,l,n),used[i+n])
    }
  }
  assert.deepEqual(catalog.books.map(b=>b.ids),frozen)
})

test('letter pages include every ECDICT headword exactly once and prefer local pronunciation',()=>{
  let count=0
  for(const letter of alphabet){
    const part=JSON.parse(readFileSync(path+letter+'.json'))
    const page=letterIndex(all,letter,part)
    assert.equal(page.at(-1),undefined)
    assert.equal(page.at(page.keys.length),undefined)
    assert.ok(page.keys.every((k,i)=>k.startsWith(letter)&&(!i||page.keys[i-1]<k)))
    assert.ok(page.at(page.keys.length-1).zh)
    count+=page.keys.length
  }
  assert.equal(count,765026)
  const q='library'
  const index=letterIndex(all,'l',{library:['','藏书'],lzz:['','示例']})
  assert.equal(index.at(index.keys.indexOf(q)),all.byTerm.get(q))
  assert.equal(index.at(index.keys.indexOf('lzz')).id,'lex:lzz')
})

test('search exposes later pages, exact ECDICT matches, Chinese and phrase queries',()=>{
  const part={mine:['','矿井'],min:['','分钟'],mineralogy:['','矿物学']}
  const found=searchIndex(words,'min',part)
  assert.equal(found.keys[0],'min')
  assert.equal(found.keys.length,new Set(found.keys).size)
  assert.ok(found.keys.length>10)
  assert.ok(found.at(10).zh)
  assert.ok(found.keys.includes('mineral water'))
  assert.ok(searchIndex(words,'矿泉水',{}).keys.includes('mineral water'))
  assert.equal(searchIndex(words,'mineral water',{}).at(0).voice.gb,'Kokoro')
})

test('extensions match their audio packs and include bilingual examples of the actual term',()=>{
  const todo=new Set(words.filter(w=>!w.atlas).map(w=>w.en))
  assert.ok(!validDictionaryPart('extra-2/../x')&&!validDictionaryPart('extra-'))
  for(const file of readdirSync(path).filter(s=>s.startsWith('extra-'))){
    assert.ok(validDictionaryPart(file.slice(0,-5)))
    const raw=readFileSync(path+file,'utf8')
    assert.ok(!raw.includes('<')&&raw.length<512*1024)
    const pack=catalog.packs[Number(file.slice(6,-5))]
    for(const [en,row] of Object.entries(JSON.parse(raw))){
      assert.ok(todo.delete(en)&&pack.words.some(w=>w.en===en),en)
      assert.ok(!row.image&&row.senses.length&&row.senses.every(s=>s.pos&&/[a-z]/i.test(s.en)&&/\p{Script=Han}/u.test(s.zh)),en)
      assert.equal(row.ex.length,2,en)
      assert.equal(new Set(row.ex.map(e=>e.en.toLowerCase())).size,2,en)
      for(const ex of row.ex){
        const form=normalizeTerm(ex.form||en)
        assert.ok(normalizeTerm(ex.en).includes(form)&&/\p{Script=Han}/u.test(ex.zh),en)
        if(ex.form)assert.ok(form.startsWith(normalizeTerm(en).slice(0,1))||form.length>=2,en)
      }
      assert.equal(row.col.length,2,en)
      assert.ok(row.col.every(c=>/^[^｜]+｜[^｜]+$/.test(c)),en)
      assert.equal(typeof row.tip,'string',en)
    }
  }
  assert.equal(todo.size,0)
})

test('only reviewed WebPs for the exact VocaTape word and sense can ship online or offline',()=>{
  const pending=new Map(snapshot.images.map(row=>[row.id,row]))
  assert.equal(pending.size,snapshot.images.length)
  assert.ok(validDictionaryPart('art-0')&&!validDictionaryPart('art-0/../x')&&!validDictionaryPart('art-x'))
  for(const file of readdirSync(path).filter(s=>s.startsWith('art-'))){
    assert.ok(validDictionaryPart(file.slice(0,-5)))
    const pack=Number(file.slice(4,-5))
    const text=JSON.parse(readFileSync(path+'extra-'+pack+'.json'))
    const raw=readFileSync(path+file,'utf8')
    assert.ok(!raw.includes('<')&&Buffer.byteLength(raw)<512*1024)
    for(const [id,{sense,image}] of Object.entries(JSON.parse(raw))){
      const row=pending.get(id), word=catalog.entries[id]
      assert.ok(pending.delete(id)&&word.pack===pack&&!word.atlas&&hasIllustration(word),id)
      assert.equal(row.grade,'A')
      assert.equal(sense,row.sense)
      assert.ok(text[word.en].senses[sense-1].zh)
      assert.equal(image,'data:image/webp;base64,'+readFileSync('data/vocatape/art/'+row.key+'.webp','base64'))
    }
  }
  assert.equal(pending.size,0)
})
