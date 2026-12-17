import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {lookup,dictionaryMatches,validDictionaryPart,withSavedEntries,savedEntry} from '../src/dictionary.js'
import {event,project,decode,markKey} from '../src/core.js'
import {makePlan} from '../src/tasks.js'
import {wordIndex} from '../src/collections.js'

const books=parseBooks(readFileSync('src/books.txt','utf8'))
test('all published illustrations match the spelling, pack and CC BY snapshot',()=>{
  const dir='public/dictionary/'
  const remaining=new Set(Object.values(books.entries)
    .filter(w=>w.voice.gb==='Word Atlas'||w.en==='cheque').map(w=>w.en))
  assert.equal(remaining.size,7298)
  for(const file of readdirSync(dir).filter(name=>name.startsWith('atlas-'))){
    assert.ok(validDictionaryPart(file.slice(0,-5)))
    const raw=readFileSync(dir+file,'utf8')
    assert.ok(!raw.includes('<')&&raw.length<512*1024)
    const pack=books.packs[Number(file.slice(6,-5))]
    for(const [en,row] of Object.entries(JSON.parse(raw))){
      assert.ok(remaining.delete(en),en)
      if(en==='March'){
        assert.equal(row.headword,'march')
        assert.equal(row.month.senses[0].zh,'三月')
        assert.ok(row.month.ex.every(s=>s.en.includes('March')))
      }
      if(en==='cheque')assert.equal(row.headword,'cheque/check')
      assert.ok(pack.words.some(w=>w.en===en),en)
      assert.ok(row.senses.length&&row.senses.every(s=>s.zh&&s.en),en)
      assert.ok(row.ex.length===2&&row.ex.every(s=>s.zh&&s.en),en)
      assert.ok(row.col.every(c=>c.includes('｜'))&&row.tip,en)
      assert.ok(row.image.startsWith('data:image/webp;base64,UklGR'),en)
      const image=Buffer.from(row.image.split(',')[1],'base64')
      assert.equal(image.toString('ascii',8,12),'WEBP')
      assert.equal(image.readUInt32LE(4)+8,image.length)
    }
  }
  assert.equal(remaining.size,0)
})

test('search accepts one Han character, but requests only known dictionary filenames',()=>{
  assert.ok(dictionaryMatches(Object.values(books.entries),'水',{}).length)
  for(const key of ['a','z','atlas-0','atlas-413'])assert.ok(validDictionaryPart(key))
  for(const key of ['atlas-','atlas--1','atlas-1/..','a.json','../p','<script>',''])assert.ok(!validDictionaryPart(key))
})

test('dictionary-only words survive backup and review without replacing the active lesson',()=>{
  const word=lookup({photosynthesis:['','n. 光合作用','第二义项']},'Photosynthesis')
  const plan=makePlan(books,books.groups[books.first],'spell')
  const events=[event('start',plan),event('answer',{mode:'spell',group:'dictionary',run:'once',word:word.id,
    ...savedEntry(word),kind:'submitted',response:'photo',ok:false})]
  const restored=decode({v:2,events},books)
  const catalog=withSavedEntries(books,restored)
  assert.equal(catalog.entries[word.id].zh,word.zh)
  assert.equal(books.entries[word.id],undefined)
  assert.equal(wordIndex(catalog).has(word.en),false)
  const view=project(restored,catalog)
  assert.ok(view.marks.get(markKey('spell',word.id)).active)
  assert.equal(view.sessions.get(view.current).done.size,0)
  const review=makePlan(catalog,{id:'review',ids:[word.id]},'spell')
  assert.deepEqual(review.order,[word.id])
  assert.equal(withSavedEntries(books,[{...events[1],word:'library'}]),books)
  assert.equal(withSavedEntries(books,[{...events[1],entry:[word.en,{},'']}]),books)
  assert.equal(lookup({'test 2':['','测试']},'test 2').id,undefined)
})
