import lexicon from './lexicon.json' with {type:'json'}
import glosses from '../data/listening-glosses.json' with {type:'json'}
import reference from '../data/sol-reference.json' with {type:'json'}
import {trackSources} from './voices.js'
import published from './published.json' with {type:'json'}

export const pad = n => String(n).padStart(2,'0')
const sources = {雅思听力场景:'listening', 雅思学术词汇:'academic', 四级常用词:'cet4', 雅思综合词汇:'atlas',
  小学英语:'primary',初中英语:'junior',高中英语:'senior','PET 备考词汇':'pet',牛津常用词:'oxford',
  六级常用词:'cet6',雅思考试词汇:'ielts',英语专四:'tem4',英语专八:'tem8'}
// Retain original pack offsets and group IDs for shared words and old backups.
const retired=new Set(['academic'])
// Keep lookup, audio, old plans and saved entries keyed by the published form.
const editorial={
  hats:{zh:'帽子',pos:'n.'}, topics:{zh:'话题；主题',pos:'n.'},
  levels:{zh:'水平；程度',pos:'n.'}, ideas:{zh:'想法；点子',pos:'n.'},
  ohp:{zh:'投影仪（使用透明胶片）',pos:'abbr.',gb:'/ˌəʊ.eɪtʃˈpiː/',us:'/ˌoʊ.eɪtʃˈpiː/'},
  pro:{zh:'专业人士；行家',pos:'n.'},
  knowhow:{zh:'实用知识；实操技能（know-how）',pos:'n.'},
  'sitting-room':{spelling:'sitting room'},
  'world-wide':{spelling:'worldwide'},
  'drop-out':{zh:'辍学者',pos:'n.',spelling:'dropout'},
  'water-proof':{zh:'防水的',pos:'adj.',spelling:'waterproof'},
  'water-clock':{zh:'水钟；滴漏',pos:'n.',spelling:'water clock'},
  'hard-working':{spelling:'hardworking'}, 'co-operation':{spelling:'cooperation'},
  'co-operative':{spelling:'cooperative'}, 'water-skiing':{spelling:'waterskiing'}
}
export function shuffle(items, salt) {
  const out = [...items]
  let seed = 2166136261
  for (const c of salt) seed = Math.imul(seed ^ c.charCodeAt(0),16777619)
  for (let i = out.length - 1; i > 0; i--) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 4294967296 * (i+1))
    ;[out[j],out[i]] = [out[i],out[j]]
  }
  return out
}

// Deal each stratum across all groups without replacement. Publish this order once.
export function stratify(words, size, seed) {
  if (!Number.isSafeInteger(size) || size<1) throw Error('组大小不正确')
  const layers = new Map()
  for (const w of words) {
    const k = (w.en.includes(' ')?'phrase:':'word:')+(w.level||'unknown')
    if (!layers.has(k)) layers.set(k,[])
    layers.get(k).push(w.id)
  }
  const groups = Array.from({length:Math.ceil(words.length/size)},()=>[])
  let pos = 0
  for(const layer of [...layers.keys()].sort()){
    const ids = layers.get(layer).sort()
    for(const id of shuffle(ids, seed+layer)) groups[pos++ % groups.length].push(id)
  }
  return groups.map((ids,i)=>shuffle(ids,seed+'/'+i))
}

// Growth is append-only. Saved sessions, offline peers and their group IDs
// must refer to the same words, even after a level or spelling is corrected.
export function mixedOrder(book,entries,prior=published[book.id]||[]){
  const available=new Set(book.ids)
  const frozen=prior.flat()
  if(new Set(frozen).size!==frozen.length||frozen.some(k=>!available.has(k)))
    throw Error('已发布分组与词表不匹配，请先迁移词条编号 '+book.name)
  for(const key of frozen)available.delete(key)
  const additions=Array.from(available,id=>entries[id])
  const seed=prior.length?book.id+'-after-'+prior.length:book.id+'-v1'
  return [...prior,...stratify(additions,20,seed)]
}

export function seriesFor(book,kind){
  return kind==='topic'&&book.topics.length?book.topics:book.mix
}

// Derive the navigation from the actual titles. Group IDs and order stay intact.
function topicIndex(book){
  if(!book.topics.length)return null
  const label=book.id==='listening'?'场景专项':book.id==='cet4'?'专项练习':'主题专项'
  const sections=new Map()
  for(const group of book.topics){
    const name=group.name.replace(/ \d+$/,'')
    if(!sections.has(name))sections.set(name,[])
    sections.get(name).push(group)
  }
  return {label,sections:sections.size<book.topics.length?[...sections]:[]}
}

export function parseBooks(raw) {
  const books = [], packs = [], entries = Object.create(null), groups = {}
  let book, title
  for(let line of raw.trim().split(/\r?\n/)){
    line = line.trim()
    if (!line) continue
    if(line.startsWith('#')){
      const name=line.slice(1)
      title=''
      const id=sources[name]||encodeURIComponent(name)
      const existing=books.find(b=>b.id===id)
      if(existing){book=existing;continue}
      book={id,name:name==='雅思听力场景'?'雅思听力核心词':name,topics:[],mix:[],ids:[]}
      books.push(book)
    }else if(line.includes('|')||/^[a-zA-Z].*?\s+[^\x00-\x7F]/.test(line)){
      const pack=packs.length
      const words=line.split('|').map(token=>{
        if(token.startsWith('@')){
          const shared=entries[token.slice(1)]
          if(!shared)throw Error('找不到共享词条 '+token)
          return shared
        }
        const [,en,zh]=token.match(/^(.+?)\s+([^\x00-\x7F].*)$/)
        const id=['prototype','constructor'].includes(en.toLowerCase())?'term-'+en.toLowerCase():en.toLowerCase().replaceAll(' ','-')
        const [gb,us,level,pos]=lexicon[en.toLowerCase()]||[]
        if(entries[id] && entries[id].zh!==zh) throw Error('需要为多义词分配独立编号 '+id)
        const voice=trackSources(en)
        return entries[id]??={id,en,zh,pack,gb,us,level,pos,voice}
      })
      const fresh=words.filter(w=>w.pack===pack)
      fresh.forEach((item,slot)=>{item.slot=slot})
      if(fresh.length)packs.push({id:pack,name:title,words:fresh})
      const ids=words.map(w=>w.id)
      book.ids.push(...ids)
      if(title){
        const topic={id:book.id+'/topic/'+encodeURIComponent(title),name:title,book:book.id,ids,kind:'topic',n:book.topics.length+1}
        if(groups[topic.id])throw Error('场景重复 '+title)
        book.topics.push(topic)
        groups[topic.id]=topic
        title=''
      }
    }else title=line
  }
  // Keep shared word IDs and audio intact while adding the listening sense
  // to the definition shown in exercises, exports and the notebook.
  for(const [id,edit] of Object.entries(glosses)){
    if(entries[id])Object.assign(entries[id],edit)
  }
  for(const [id,edit] of Object.entries(editorial)){
    if(entries[id]?.en.toLowerCase()!==id||glosses[id])continue
    Object.assign(entries[id],edit)
    if(edit.spelling&&entries[edit.spelling]?.en===edit.spelling)
      entries[edit.spelling].hyphenAt=id.indexOf('-')
  }
  for(const [id,[pos,zh]] of Object.entries(reference)){
    if(entries[id]&&!glosses[id])Object.assign(entries[id],{pos,zh,practice:'reference'})
  }
  for(const b of books){
    b.ids=[...new Set(b.ids)]
    // Shared entries may have a different voice (cheque) or belong to other books.
    if(b.id==='atlas')for(const id of b.ids)entries[id].atlas=true
    b.topicIndex=topicIndex(b)
    b.mix=mixedOrder(b,entries).map((ids,i)=>{
      const id=b.id+'/mix/v1/'+i
      return groups[id]={id,ids,name:'第 '+pad(i+1)+' 组',n:i+1,book:b.id,kind:'mix'}
    })
  }
  const active=books.filter(b=>!retired.has(b.id))
  return {books:active,allBooks:books,entries,packs,groups,first:active[0].mix[0].id}
}
