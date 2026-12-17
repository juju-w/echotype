import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseBooks,stratify,mixedOrder,seriesFor} from '../src/catalog.js'
import {createHash} from 'node:crypto'
import recordings from '../src/recordings.json' with {type:'json'}
import atlas from '../src/voices.json' with {type:'json'}
import {accents,normalizeAccent,pronunciation,voiceCandidates} from '../src/voices.js'
import published from '../src/published.json' with {type:'json'}
import archived from '../src/human-published.json' with {type:'json'}
import {makePlan,tasks,difference,feedbackSeconds} from '../src/tasks.js'
import {project,decode,event,union,markKey,csv} from '../src/core.js'

const raw=readFileSync(new URL('../src/books.txt',import.meta.url),'utf8')
const c=parseBooks(raw)
const g=c.groups[c.first]
const w=c.entries['credit-card']
test('give extra review time for a miss or a revealed answer',()=>{
  assert.equal(feedbackSeconds({ok:true,kind:'submitted'}),3)
  assert.equal(feedbackSeconds({ok:false,kind:'submitted'}),7)
  assert.equal(feedbackSeconds({ok:false,kind:'reveal'}),7)
  assert.equal(feedbackSeconds({ok:false,kind:'skip'}),3)
})
test('every entry has two local recordings, a sense and both transcriptions',()=>{
  assert.equal(Object.keys(c.entries).length,15110)
  const hashes=new Set()
  for(const p of c.packs){
    const media=JSON.parse(readFileSync(new URL('../public/audio-'+p.id+'.json',import.meta.url),'utf8'))
    assert.deepEqual(Object.keys(media),p.words.map(w=>w.en))
    for(const entry of p.words)for(const accent of ['gb','us']){
      assert.ok(entry[accent]&&entry.pos&&entry.zh,entry.en)
      assert.match(entry[accent],/^\/[^/;]+\/$/,entry.en)
      assert.match(entry.level,/^[ABC][12]$/,entry.en)
      const bytes=Buffer.from(media[entry.en][accent],'base64')
      assert.ok(bytes.length>1024,entry.en)
      const digest=createHash('sha256').update(bytes).digest('hex')
      assert.ok(!hashes.has(digest),'duplicate track '+entry.en+' '+accent)
      hashes.add(digest)
      assert.equal(entry.voice[accent],atlas.includes(entry.en)?'Word Atlas':'Kokoro')
      assert.equal(pronunciation(entry,accent).accent,accent)
    }
  }
  // Historical credits are retained for older versions. No historical
  // recording may be present in any pack, even under a different word.
  for(const pair of Object.values(recordings))
    for(const {sha256} of Object.values(pair))assert.ok(!hashes.has(sha256))
})
test('accent options keep fixed accents and migrate old source choices to the default',()=>{
  assert.deepEqual(Object.keys(accents),['auto','gb','us'])
  for(const value of ['auto','gb','us'])assert.equal(normalizeAccent(value),value)
  for(const value of [undefined,'human','unknown']){
    assert.equal(normalizeAccent(value),'auto')
    assert.equal(pronunciation(c.entries.department,value).source,'Word Atlas')
  }
})
test('both accents use the matching Atlas word or a pre-rendered Kokoro pair',()=>{
  assert.equal(new Set(atlas).size,7297)
  for(const id of ['department','part-time','first-aid','air-conditioning'])
    assert.deepEqual(c.entries[id].voice,{gb:'Word Atlas',us:'Word Atlas'})
  assert.deepEqual(c.entries.cheque.voice,{gb:'Kokoro',us:'Kokoro'})
})
test('auto offers both accents, explicit accent selection stays fixed',()=>{
  for(const w of Object.values(c.entries)){
    const picks=voiceCandidates(w,'auto')
    assert.deepEqual(picks.map(v=>v.accent),['gb','us'])
    for(const pick of picks){
      assert.ok(['Word Atlas','Kokoro'].includes(pick.source))
      assert.deepEqual(voiceCandidates(w,pick.accent),[pick])
    }
  }
})
test('offer only content-based series, with named sections where the book provides them',()=>{
  assert.deepEqual(c.books.filter(b=>b.topicIndex).map(b=>[b.id,b.topicIndex.label,b.topics.length]),[
    ['listening','场景专项',100],['cet4','专项练习',4],['atlas','主题专项',376]
  ])
  for(const b of c.books){
    assert.equal(seriesFor(b,'human'),b.mix)
    assert.equal(seriesFor(b,'topic'),b.topics.length?b.topics:b.mix)
    assert.equal(b.human,undefined)
  }
  const atlas=c.books.find(b=>b.id==='atlas')
  assert.equal(atlas.topicIndex.sections.length,19)
  assert.deepEqual(atlas.topicIndex.sections.flatMap(([,groups])=>groups),atlas.topics)
  assert.equal(c.books.find(b=>b.id==='pet').mix.length,128)
  assert.ok(Object.values(c.groups).every(group=>group.kind==='mix'||group.kind==='topic'))
})
test('old recording-only backups retain attempts and mistakes without hijacking real groups',()=>{
  const pet=c.books.find(b=>b.id==='pet')
  const old={id:'pet/human/v1/0',ids:archived.pet[0]}
  const plan=makePlan(c,old,'spell','old')
  const word=plan.order[0]
  const start={...event('start',plan),at:3}
  const answer={...event('answer',{group:old.id,mode:'spell',run:plan.run,word,ok:false,response:'z',kind:'submitted'}),at:4}
  const events=decode({v:2,events:[answer,start]},c)
  const view=project(events,c)
  assert.equal(view.incompatible.length,0)
  assert.equal(view.skill.get(markKey('spell',word)).tried,1)
  assert.equal(view.marks.get(markKey('spell',word)).active,true)
  const progress=homeProgress(c,view)
  assert.equal(progress.group.id,pet.mix[0].id)
  assert.equal(progress.books.find(b=>b.id==='pet').practised,1)
  assert.equal(progress.count,0)
  const prev={...event('start',makePlan(c,pet.mix[4],'spell','normal')),at:1}
  const other={...event('start',makePlan(c,g,'spell','other')),at:2}
  assert.equal(homeProgress(c,project([...events,prev,other],c)).group.id,pet.mix[4].id)
  assert.equal(homeProgress(c,project([...events,prev,{...other,at:5}],c)).group.id,g.id)
  assert.equal(project([{...start,group:'unknown/human/v1/0'}],c).incompatible.length,1)
})
test('reproducible mixed groups without replacement or reliance on input order',()=>{
  for(const b of c.books){
    const ids=b.mix.flatMap(x=>x.ids)
    assert.deepEqual([...ids].sort(),[...b.ids].sort())
    assert.equal(new Set(ids).size,ids.length)
    assert.ok(b.mix.every(g=>g.ids.length>=19&&g.ids.length<=20))
    assert.equal(b.mix.length,Math.ceil(b.ids.length/20))
    const words=b.ids.map(id=>c.entries[id])
    assert.deepEqual(b.mix.map(g=>g.ids),published[b.id])
    assert.deepEqual(mixedOrder({...b,ids:[...b.ids].reverse()},c.entries),published[b.id])
    assert.deepEqual(stratify([...words].reverse(),20,b.id+'-v1'),stratify(words,20,b.id+'-v1'))
    assert.ok(stratify(words,17,b.id).every(x=>x.length<=17))
  }
  const counts=c.books[0].mix.map(g=>g.ids.filter(id=>c.entries[id].en.includes(' ')).length)
  assert.equal(counts.reduce((sum,n)=>sum+n,0),265)
  assert.deepEqual(counts.slice(12,30),Array(18).fill(10))
  assert.equal(counts.slice(30).filter(n=>n===1).length,60)
})
test('the original 400 positions are frozen and the new listening groups are reproducible',()=>{
  const fingerprints=['5fe241d0f2fc83ebd1d1a3a10971b994d613b6501f29b0164609bf51aa5ed933',
    'd1f3d40e6c8a3ba0224506ae8df7b5795ba95e334c40981b9044357e94ba0a91',
    '4a6848998d1ccaf1167abba1c124dc932d7ae776eef7559678146f96074b71c9']
  for(const [i,b] of c.allBooks.slice(0,3).entries()){
    const prior=published[b.id].slice(0,i?4:12)
    assert.equal(createHash('sha256').update(JSON.stringify(prior)).digest('hex'),fingerprints[i])
    if(b.id==='listening'){
      const original=published.listening.slice(0,30)
      assert.deepEqual(mixedOrder({...b,ids:b.ids.slice(0,600)},c.entries,prior),original)
      assert.deepEqual(mixedOrder(b,c.entries,original),published.listening)
    }else assert.deepEqual(mixedOrder(b,c.entries,prior),published[b.id])
    assert.deepEqual(b.topics.flatMap(g=>g.ids),b.id==='cet4'?b.ids.slice(0,80):b.ids)
    assert.equal(new Set(b.topics.map(g=>g.id)).size,b.topics.length)
  }
  assert.equal(c.books[0].topics.length,100)
  for(const group of c.books[0].topics)assert.equal(group.ids.length,20)
  for(const group of c.books[0].topics.slice(12,30))
    assert.equal(group.ids.filter(k=>c.entries[k].en.includes(' ')).length,10)
})
test('listening expansion preserves published sessions and adds reviewed senses',()=>{
  const book=c.books[0]
  const hash=items=>createHash('sha256').update(JSON.stringify(items.map(g=>g.ids))).digest('hex')
  assert.equal(hash(book.mix.slice(0,30)),'b37885e8e401156d7dfbda4611dd2fc21283d06695c44e872c86e09a57b0c7d5')
  assert.equal(hash(archived.listening.slice(0,11).map(ids=>({ids}))),'e992f75dd4914008c4a05661c26e5115dd946f4f90406fdcc2798c66c023f105')
  assert.equal(book.ids.filter(id=>c.entries[id].voice.gb==='Word Atlas').length,1604)
  const added=book.topics.slice(30).flatMap(g=>g.ids)
  assert.equal(new Set(added).size,1400)
  assert.deepEqual(added.sort(),book.mix.slice(30).flatMap(g=>g.ids).sort())
  const edits=JSON.parse(readFileSync(new URL('../data/listening-glosses.json',import.meta.url),'utf8'))
  for(const [key,edit] of Object.entries(edits)){
    assert.ok(added.includes(key),key)
    assert.equal(c.entries[key].zh,edit.zh)
  }
  assert.match(c.entries.mouse.zh,/鼠标/)
  assert.match(c.entries['get-on'].zh,/上车/)
  assert.match(c.entries['based-on'].zh,/根据/)
  const ielts=c.books.filter(b=>['listening','atlas','ielts'].includes(b.id))
  assert.equal(new Set(ielts.flatMap(b=>b.ids)).size,9045)
})
test('all Atlas terms can be entered, recorded and resumed with stable references',()=>{
  const full=c.books.find(b=>b.id==='atlas')
  assert.equal(full.ids.length,7298)
  assert.equal(full.mix.length,365)
  assert.deepEqual(full.topics.flatMap(g=>g.ids),full.ids)
  assert.equal(new Set(full.topics.map(g=>g.name)).size,full.topics.length)
  const original=new Set(c.allBooks.slice(0,3).flatMap(b=>b.topics.slice(0,30).flatMap(g=>g.ids)))
  assert.equal(full.ids.filter(id=>original.has(id)).length,516)
  for(const g of full.mix){
    const plan=makePlan(c,g,'spell')
    const start=event('start',plan)
    assert.deepEqual(decode({v:2,events:[start]},c),[start])
    for(const key of g.ids){
      const w=c.entries[key]
      assert.equal(tasks.spell.assess(w,tasks.spell.clean(w,w.en)).ok,true,w.en)
    }
  }
})
test('all books keep stable ids, support typing and have specific source records',()=>{
  assert.deepEqual(Object.fromEntries(c.books.map(b=>[b.id,b.ids.length])),{
    listening:2000,cet4:3871,atlas:7298,primary:816,junior:1603,
    senior:3677,pet:2547,oxford:3461,cet6:5407,ielts:5040,tem4:4340,tem8:12410
  })
  const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'))
  const source=Object.values(read('data/lexical-sources.json')).flat().sort()
  assert.deepEqual(source,Object.values(c.entries).map(w=>w.en.toLowerCase()).sort())
  for(const b of c.books){
    assert.ok(archived[b.id].flat().every(id=>c.entries[id]))
    for(const g of b.mix){
      const first=event('start',makePlan(c,g,'spell'))
      assert.deepEqual(decode({v:2,events:[first]},c),[first])
    }
  }
  for(const w of Object.values(c.entries)){
    assert.ok(tasks.spell.assess(w,tasks.spell.clean(w,w.en)).ok,w.en)
    assert.match(w.zh,/[一-龥]/,w.en)
    assert.ok(!/[|\n]/.test(w.zh),w.en)
  }
})
test('dictation plans keep the same order online and offline and cover every word',()=>{
  assert.deepEqual(Object.keys(tasks),['spell'])
  for(const group of Object.values(c.groups)){
    const a=makePlan(c,group,'spell','attempt',true)
    assert.deepEqual(a,makePlan(c,group,'spell','attempt',true))
    assert.deepEqual([...a.order].sort(),[...group.ids].sort())
  }
})
test('spell normalization, replacement, insertion and omission',()=>{
  assert.ok(tasks.spell.assess(w,'Credit Card').ok)
  assert.ok(!tasks.spell.assess(w,'credit cart').ok)
  assert.deepEqual(difference(w.en,'credit cart'),{expected:[10],actual:[10]})
  assert.deepEqual(difference('credit','creit'),{expected:[3],actual:[]})
  assert.deepEqual(difference('credit','crexdit'),{expected:[],actual:[3]})
})
test('legacy v1 mapping is frozen and re-import is idempotent',()=>{
  const all=decode({v:1,last:{},mistakes:{},groups:Object.fromEntries(
    Array.from({length:20},(_,i)=>[i,{answers:[]}]))},c)
  assert.deepEqual(all.map(e=>c.groups[e.group].book),[
    ...Array(12).fill('listening'),...Array(4).fill('academic'),...Array(4).fill('cet4')
  ])
  const old={v:1,last:{id:3,at:88},groups:{3:{run:2,answers:[{ok:true,at:23}]}},mistakes:{66:{active:true,typed:'credit cart',at:44}}}
  const rows=decode(old,c)
  const view=project(union(rows,decode(old,c)),c)
  assert.equal(view.marks.get('spell:credit-card').response,'credit cart')
  assert.equal(view.sessions.get(view.current).done.size,1)
  assert.equal(view.sessions.get(view.current).plan.order[0],'appointment')
  assert.equal(view.sessions.get(view.current).plan.order[6],'credit-card')
  assert.deepEqual(decode({v:2,events:rows},c),rows)
  assert.throws(()=>decode({v:2,events:[{type:'answer'}]},c))
  assert.throws(()=>decode({v:3},c))
})
test('retired IELTS sample keeps word history without taking over the next practice',()=>{
  const active=new Set(c.books.flatMap(b=>b.ids))
  assert.equal(active.size,15110)
  assert.equal(c.books.reduce((n,b)=>n+b.ids.length,0),52470)
  const old=c.allBooks.find(b=>b.id==='academic')
  assert.equal(old.ids.length,80)
  assert.ok(!c.books.includes(old)&&old.ids.every(id=>active.has(id)))
  const plan=makePlan(c,old.mix[0],'spell')
  const word=plan.order[0]
  const start={...event('start',plan),at:2}
  const miss=event('answer',{mode:'spell',run:plan.run,group:plan.group,word,response:'typo',ok:false,kind:'submitted'})
  const rows=decode({v:2,events:[start,miss]},c)
  const view=project(rows,c)
  assert.equal(homeProgress(c,view).group.id,c.first)
  assert.equal(view.marks.get(markKey('spell',word)).active,true)
  assert.equal(view.skill.get(markKey('spell',word)).tried,1)
  assert.deepEqual(view.incompatible,[])
  const recent=c.books.find(b=>b.id==='ielts').mix[3]
  const earlier={...event('start',makePlan(c,recent,'spell')),at:1}
  assert.equal(homeProgress(c,project([...rows,earlier],c)).group.id,recent.id)
  const v1=decode({v:1,last:{id:12,at:7},groups:{12:{answers:[]},16:{answers:[]}},mistakes:{}},c)
  assert.deepEqual(v1.map(e=>[c.groups[e.group].book,e.order[0]]),[
    ['academic','analysis'],['cet4','ability'],['academic','analysis']
  ])
  assert.equal(homeProgress(c,project(v1,c)).book.id,'cet4')
})
test('order-independent sync, new runs retain mistakes',()=>{
  const p=makePlan(c,g,'spell')
  const start=event('start',p)
  const word=p.order[0]
  const a=event('answer',{mode:'spell',run:p.run,group:g.id,word,response:'typo',ok:false,kind:'submitted'})
  const b=event('answer',{...a,word:p.order[1],ok:true})
  const history=union([a,start],[start,b,a])
  assert.equal(history.length,3)
  const view=project(history,c)
  assert.equal(view.sessions.get(view.current).done.size,2)
  assert.equal(view.marks.get(markKey('spell',word)).active,true)
  assert.match(csv([a],c.entries),/typo/)
  const restart={...event('start',makePlan(c,g,'spell','new',true)),at:start.at+10}
  const next=project([restart,...history],c)
  assert.equal(next.sessions.get(next.current).done.size,0)
  assert.equal(next.marks.get(markKey('spell',word)).active,true)
})
test('newer modules can be backed up without dropping past progress',()=>{
  const newer=event('start',{...makePlan(c,g,'spell'),mode:'long-sentence',version:3})
  const [preserved]=decode({v:2,events:[newer]},c)
  assert.deepEqual(project([preserved],c).incompatible,[newer])
})
test('a book without topic metadata supports mixed practice on its own',()=>{
  const mini=parseBooks('#高中词表\ncredit card 信用卡|landlord 房东\npostcode 邮政编码')
  const b=mini.books[0]
  assert.equal(b.topics.length,0)
  assert.equal(b.mix.length,1)
  assert.deepEqual(makePlan(mini,b.mix[0],'spell').order.sort(),['credit-card','landlord','postcode'])
})
test('review can contain one miss and keeps the separate words of a phrase',()=>{
  const plan=makePlan(c,{id:'review',ids:['credit-card']},'spell')
  assert.deepEqual(plan.order,['credit-card'])
  assert.equal(tasks.spell.clean(w,'CrEdiT cArD!'),'credit card')
  assert.equal(tasks.spell.prepare(w),'credit card')
  assert.deepEqual(difference('credit card','creditcard'),{expected:[6],actual:[]})
})
test('phrase boundaries advance automatically and take one Backspace per letter',()=>{
  const word=c.entries['mineral-water'],spell=tasks.spell
  let value=''
  const edit=key=>value=spell.clean(word,key==='Backspace'?value.slice(0,-1):value+key,value)
  for(const key of 'mineral')edit(key)
  assert.equal(value,'mineral ')
  assert.equal(edit(' '),'mineral ')
  assert.equal(edit('w'),'mineral w')
  assert.equal(edit('Backspace'),'mineral ')
  assert.equal(edit('Backspace'),'minera')
  assert.equal(edit('x'),'minerax ')
  assert.equal(edit('water'),'minerax water')
  assert.deepEqual(spell.assess(word,value),{ok:false,response:'minerax water'})
  assert.deepEqual(difference(word.en,value),{expected:[6],actual:[6]})
  assert.equal(spell.assess(word,'mineralwaterx').ok,false)
  assert.equal(spell.assess(word,'mineralwate').ok,false)
  assert.equal(spell.clean(word,' MINERAL  water'),'mineral water')
})
test('every phrase can be typed continuously or with manual spaces, including in review',()=>{
  for(const word of Object.values(c.entries).filter(w=>w.en.includes(' '))){
    const goal=tasks.spell.prepare(word)
    for(const input of [word.en,word.en.replaceAll(' ','')]){
      let typed=''
      for(const k of input)typed=tasks.spell.clean(word,typed+k,typed)
      assert.equal(typed,goal,word.en)
      assert.deepEqual(tasks.spell.assess(word,input),{ok:true,response:goal})
      while(typed){
        const shorter=tasks.spell.clean(word,typed.slice(0,-1),typed)
        assert.equal(shorter.replaceAll(' ',''),typed.replaceAll(' ','').slice(0,-1))
        typed=shorter
      }
    }
  }
})
test('automatic spaces do not supply punctuation or a missing letter',()=>{
  for(const en of ["o'clock",'mid-term','a.m.','take a dancing class']){
    const word={en}
    const input=en.replaceAll(' ','')
    assert.equal(tasks.spell.clean(word,input),en)
    assert.equal(tasks.spell.assess(word,input.replace(/[.'-]|d/g,'')).ok,false)
  }
  assert.equal(tasks.spell.clean({en:"o'clock"},'o’clock'),"o'clock")
})

import {homeProgress} from '../src/home.js'
test('home recommends the first group, resumes it, then suggests the next unfinished group',()=>{
  const plan=makePlan(c,g,'spell','home')
  const events=[event('start',plan)]
  const read=()=>homeProgress(c,project(events,c))
  assert.equal(homeProgress(c,project([],c)).group.id,g.id)
  const attempt=word=>event('answer',{mode:plan.mode,group:plan.group,word,run:plan.run,ok:true,kind:'submitted',response:c.entries[word].en})
  events.push(...plan.order.slice(0,7).map(attempt))
  assert.equal(read().count,7)
  assert.equal(read().books[0].practised,7)
  events.push(...plan.order.slice(7).map(attempt))
  assert.equal(read().group.id,c.books[0].mix[1].id)
  assert.equal(read().advanced,true)
  assert.equal(read().count,0)
  assert.equal(read().books[0].practised,20)
})
test('topic resume keeps its group and book progress counts a word only once',()=>{
  const book=c.books[0],id=g.ids[0]
  const topic=book.topics.find(group=>group.ids.includes(id))
  const events=[g,topic].flatMap((group,i)=>{
    const plan=makePlan(c,group,'spell','repeat-'+i)
    return [event('start',{...plan}),event('answer',{mode:'spell',group:group.id,run:plan.run,word:id,kind:'submitted',ok:false,response:'x'})]
  }).map((x,i)=>({...x,at:5+i}))
  const state=homeProgress(c,project(events,c))
  assert.equal(state.group.id,topic.id)
  assert.equal(state.count,1)
  assert.equal(state.books[0].practised,1)
})
