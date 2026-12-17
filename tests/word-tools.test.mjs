import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {parseList,completeList,template,wordIndex,withCollections,collectionParts} from '../src/collections.js'
import {lookup,dictionaryMatches} from '../src/dictionary.js'
import {decode,project,event} from '../src/core.js'
import {compositionEdit,makePlan,tasks} from '../src/tasks.js'
import {homeProgress} from '../src/home.js'

const base=parseBooks('#试验词表\ncredit card 信用卡|book 书')
const index=wordIndex(base)
const part={'beach umbrella':['','n. 遮阳伞'],'book':['buk','n. 书','v. 预订']}
test('Pinyin drafts can cross word boundaries and advance without reusing the previous answer',()=>{
  const word={en:'mineral water'}
  let draft='po st code',typed=''
  function edit(value){
    const raw=compositionEdit(typed,draft,value)
    typed=tasks.spell.clean(word,raw,typed)
    draft=value
  }
  for(const c of 'mineral')edit(draft+c)
  assert.equal(typed,'mineral ')
  edit('post co de mi ne ra')
  assert.equal(typed,'minera')
  edit('post co de mi ne ral')
  assert.equal(typed,'mineral ')
  for(const c of 'water')edit(draft+c)
  assert.equal(typed,word.en)
  assert.equal(compositionEdit('min','min','民'),'min')
  assert.equal(compositionEdit('','postcode','post code m'),'m')
})
test('lookup prioritises the practised entry over extended definitions',()=>{
  const words=[...index.values()]
  assert.equal(dictionaryMatches(words,'BOOK',part)[0].zh,'书')
  assert.equal(dictionaryMatches(words,'信用',part)[0].en,'credit card')
  assert.equal(dictionaryMatches(words,'beach  umbrella',part)[0].zh,'n. 遮阳伞')
  assert.equal(lookup(part,'constructor'),undefined)
})
test('dictionary shards are safe offline data and include independent senses',()=>{
  let count=0
  for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
    const text=readFileSync(new URL('../public/dictionary/'+letter+'.json',import.meta.url),'utf8')
    assert.ok(!text.includes('<'))
    const data=JSON.parse(text)
    count+=Object.keys(data).length
    if(letter==='p')assert.match(lookup(data,'photosynthesis').zh,/光合作用/)
  }
  assert.equal(count,764899)
})
test('UTF-8 CSV, quoted commas, TSV, template, duplicates and rejected input',async()=>{
  assert.equal(parseList('\ufeff'+template).rows.length,2)
  assert.equal(parseList('word,translation\nbook,"预订, 预约"').rows[0][1],'预订, 预约')
  const input='Credit  Card\ncredit card\nbeach umbrella\nbook\t预约\tv.'
  const list=await completeList(input,index,async()=>part)
  assert.equal(list.duplicates,1)
  assert.equal(list.rows[1][1],'n. 遮阳伞')
  assert.equal(list.system,1)
  assert.deepEqual(list.rows[2],['book','预约','v.','',''])
  assert.throws(()=>parseList('book\n=bad,abc'),/第 2 行/)
  assert.throws(()=>parseList('book,"abc'),/双引号/)
  await assert.rejects(completeList('absent',index,async()=>part),/补上释义/)
})
test('a partial transfer never changes the shelf, group IDs or built-in data',()=>{
  const rows=Array.from({length:41},(_,i)=>['term '+String.fromCharCode(97+Math.floor(i/26))+String.fromCharCode(97+i%26),'测试','','',''])
  rows[0]=['book','预约','v.','','']
  const records=collectionParts('听写测试',rows).map(fields=>event('collection',fields))
  assert.equal(withCollections(base,records.slice(1)).books.length,1)
  assert.throws(()=>decode({v:2,events:[{...records[0],part:-1}]},base))
  const catalog=withCollections(base,decode({v:2,events:records},base))
  const book=catalog.books.at(-1)
  assert.equal(book.mix.length,3)
  assert.equal(new Set(book.mix.flatMap(g=>g.ids)).size,41)
  assert.deepEqual(withCollections(base,[...records].reverse()).books.at(-1),book)
  assert.equal(base.entries.book.zh,'书')
  assert.equal(catalog.entries[book.ids[0]].zh,'预约')
  assert.equal(catalog.entries[book.ids[0]].pack,base.entries.book.pack)
  assert.equal(catalog.entries[book.ids[1]].voice.gb,'系统语音')
  const plan=makePlan(catalog,book.mix[0],'spell')
  const history=[...records,event('start',plan),event('answer',{...plan,word:plan.order[0],ok:false,kind:'submitted',response:'oops'})]
  const state=project(decode({v:2,events:history},catalog),catalog)
  assert.equal(homeProgress(catalog,state).book.id,book.id)
  assert.equal(state.marks.size,1)
  assert.equal(state.incompatible.length,0)
})
