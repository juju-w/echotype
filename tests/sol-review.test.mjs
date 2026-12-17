import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {tasks,practiceGroup,makePlan} from '../src/tasks.js'

const catalog=parseBooks(readFileSync(new URL('../src/books.txt',import.meta.url),'utf8'))
const {spell}=tasks

test('accept only reviewed variants without changing the word id or requiring punctuation',()=>{
  for(const [id,goal] of Object.entries({
    'water-proof':'waterproof','water-clock':'water clock','drop-out':'dropout','world-wide':'worldwide','sitting-room':'sitting room',
    'hard-working':'hardworking','co-operation':'cooperation','co-operative':'cooperative','water-skiing':'waterskiing'
  })){
    const w=catalog.entries[id]
    assert.equal(w.id,id)
    assert.equal(spell.prepare(w),goal)
    const sibling=catalog.entries[goal]
    if(sibling)assert.ok(spell.assess(sibling,id).ok)
    for(const text of [id,goal,goal.replace(' ','')]){
      assert.ok(spell.assess(w,text).ok,text)
      let value=''
      for(const letter of text){
        value=spell.clean(w,value+letter,value)
        assert.ok(goal.startsWith(value),text+' / '+value)
      }
      assert.equal(value,goal)
    }
    assert.ok(!spell.assess(w,'-'+goal).ok)
  }
  assert.ok(!spell.assess({en:'high-rise'},'highrise').ok)
  assert.ok(!spell.assess(catalog.entries['water-proof'],'wa-terproof').ok)
  assert.equal(spell.clean(catalog.entries['water-clock'],'water','water '),'wate')
})

test('new mixed practice omits reference forms, preserving original plans and lookup',()=>{
  for(const id of ['mathematic','flourishment']){
    const group=Object.values(catalog.groups).find(g=>g.kind==='mix'&&g.ids.includes(id))
    const saved=makePlan(catalog,group,'spell')
    assert.ok(!practiceGroup(catalog,group).ids.includes(id))
    assert.ok(group.ids.includes(id)&&saved.order.includes(id))
    assert.deepEqual(practiceGroup(catalog,{id:'review',ids:[id]}).ids,[id])
    assert.match(catalog.entries[id].zh,/罕用/)
  }
  assert.equal(catalog.entries.hats.zh,'帽子')
  assert.match(catalog.entries.ohp.zh,/投影仪/)
  assert.match(catalog.entries.ohp.gb,/piː/)
  for(const id of ['cance','reservior','beddings'])assert.equal(catalog.entries[id].practice,'reference')
  for(const id of ['chance','reservoir','bedding'])assert.notEqual(catalog.entries[id].practice,'reference')
})

test('reviewed packs expose phrases, reviewed spelling, irregular forms and bilingual examples per sense',()=>{
  const get=id=>{
    const w=catalog.entries[id]
    return JSON.parse(readFileSync(new URL('../public/dictionary/extra-'+w.pack+'.json',import.meta.url),'utf8'))[w.en]
  }
  const work=get('work'), beg=get('beg')
  assert.ok(work.senses.some(s=>s.display==='work out'))
  assert.ok(beg.senses.some(s=>s.display?.includes('beg your pardon')))
  assert.ok(beg.senses.every(s=>s.ex.length&&s.col.length&&s.zh&&s.en))
  assert.equal(get('reservior').display,'reservoir')
  assert.equal(get('cance').display,'Cance')
  assert.match(get('cance').senses[0].zh,/姓/)
  assert.match(get('forsake').tip,/forsook.*forsaken/)
  assert.equal(get('vcd').source,'VocaTape')
  assert.match(get('vcd').senses[0].zh,/视频光盘/)
  assert.deepEqual(new Set(get('his').senses.map(s=>s.pos)),new Set(['det.','pron.']))
  const used=get('used').senses
  assert.ok(used.some(s=>s.zh.includes('二手')))
  for(const phrase of ['used to','be used to','get used to']){
    const sense=used.find(s=>s.display===phrase)
    assert.ok(sense?.ex.length && sense.col.length,phrase)
  }
  assert.ok(get('be').senses.some(s=>s.display==='have been to'))
})
