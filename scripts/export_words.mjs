import {readFileSync,writeFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import sources from '../data/lexical-sources.json' with {type:'json'}
import glosses from '../data/listening-glosses.json' with {type:'json'}
import exceptions from '../data/voice-exceptions.json' with {type:'json'}
import recordings from '../src/recordings.json' with {type:'json'}
import atlas from '../src/voices.json' with {type:'json'}
const cat=parseBooks(readFileSync('src/books.txt','utf8'))
const from=new Map(Object.entries(sources).flatMap(([type,words])=>words.map(w=>[w,type])))
const voice=(word,a)=>recordings[word]?.[a]?.author||(atlas.includes(word)?'Word Atlas':exceptions[a][word]||({gb:'bm_fable',us:'af_bella'})[a])
const labels={ecdict:'ECDICT 释义，自动音标，估算难度',supplement:'项目编校，自动音标，估算难度',atlas:'Word Atlas，按词义整理',edited:'编校补充',composed:'词组组合与校订'}
const rows=[['词条编号','词库','场景','分层组号','组内题号','类型','英文','词性','中文释义','英音音标','美音音标','参考难度','释义、音标与难度来源','语音类型','英音来源','美音来源','英音原始录音','美音原始录音']]
for(const book of cat.books){
 const positions=new Map(book.mix.flatMap(g=>g.ids.map((id,i)=>[id,[g.n,i+1]])))
 for(const id of book.ids){
  const w=cat.entries[id]
  const human=recordings[w.en]
  const source=labels[from.get(w.en.toLowerCase())]
  if(!source)throw Error('缺少词条来源 '+w.en)
  const label=source+(Object.hasOwn(glosses,id)?'，听力场景释义编校':'')
  rows.push([id,book.name,book.topics.find(g=>g.ids.includes(id))?.name||'',...positions.get(id),w.en.includes(' ')?'词组':'单词',w.en,w.pos,w.zh,w.gb,w.us,w.level,label,human?.gb&&human?.us?'双真人':human?.gb?'英音真人':human?.us?'美音真人':'双合成',voice(w.en,'gb'),voice(w.en,'us'),human?.gb?.source||'',human?.us?.source||''])
 }
}
const encode=r=>r.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')
writeFileSync('data/听写词库.csv','\ufeff'+rows.map(encode).join('\r\n')+'\r\n')
console.log(rows.length-1,'rows exported')
