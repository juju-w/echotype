import legacy from './legacy.json' with {type:'json'}
import {makePlan,tasks} from './tasks.js'
import {validPart} from './collections.js'

export const sessionKey=(mode,group)=>mode+':'+group
export const markKey=(mode,word)=>mode+':'+word
export function event(type,fields){
  return {...fields, type, id:crypto.randomUUID(), at:Date.now()}
}
export function union(...batches){
  return [...new Map(batches.flat().map(e=>[e.id,e])).values()]
}
const validID=s=>typeof s==='string'&&s.length>0&&s.length<=256&&!['__proto__','constructor','prototype'].includes(s)
const list=ids=>Array.isArray(ids)&&ids.length<=500&&ids.every(validID)
function validEvent(e){
  if(!e||!validID(e.id)||!validID(e.mode)||!Number.isSafeInteger(e.at)||e.at<0||e.at>Date.now()+86400000)return false
  if(e.type==='collection')return validPart(e)
  if(e.type==='mark')return validID(e.word)&&typeof e.active==='boolean'&&typeof e.response==='string'
  if(!validID(e.group)||!validID(e.run))return false
  if(e.type==='start')return list(e.order)&&e.order.length>0&&new Set(e.order).size===e.order.length

  return e.type==='answer'&&validID(e.word)&&typeof e.response==='string'&&e.response.length<=2000
    &&typeof e.ok==='boolean'&&['submitted','reveal','skip'].includes(e.kind)
}
export function decode(raw,catalog){
  if(raw?.v===2&&Array.isArray(raw.events)&&raw.events.every(validEvent))return union(raw.events)
  if(raw?.v!==1||!raw.groups||!raw.mistakes||!raw.last)throw Error('无法识别此备份版本，原有进度已保留。')
  // v1 positions are mapped via the original, frozen manifest, never today's sort.
  const topics=catalog.allBooks.flatMap(b=>b.topics)
  const priorGroup=i=>{
    const ids=legacy.slice(+i*20,+i*20+20)
    // A term can now occur in several books. Match the entire frozen group.
    const original=topics.find(g=>g.ids.length===ids.length&&ids.every((id,j)=>g.ids[j]===id))
    if(!original||ids.some(id=>!catalog.entries[id]))throw Error('旧词库不完整，已保留原备份。')
    return {...original,ids}
  }
  const rows=[]
  function start(i,at){
    const g=priorGroup(i),run='legacy-'+(raw.groups[i]?.run||0)
    rows.push({...makePlan(catalog,g,'spell',run),type:'start',id:'v1-start-'+i+'-'+run+'-'+at,at})
  }
  for(const [i,s] of Object.entries(raw.groups)){
    if(!Array.isArray(s.answers)||s.answers.length>20)throw Error('旧备份格式不符')
    start(i,s.run||0)
    const plan=rows.at(-1)
    s.answers.forEach((a,j)=>rows.push({type:'answer',id:'v1-'+i+'-'+j+'-'+a.at+'-'+a.ok,
      group:plan.group,run:plan.run,mode:'spell',word:plan.order[j],at:a.at,
      ok:a.ok,kind:'submitted',response:'',legacy:true}))
  }
  for(const [i,m] of Object.entries(raw.mistakes))rows.push({type:'mark',mode:'spell',id:'v1-mark-'+i+'-'+m.at+'-'+m.active,word:legacy[i],at:m.at,response:m.typed||'',active:m.active})
  if(raw.last.at)start(raw.last.id,raw.last.at)
  if(!rows.every(validEvent))throw Error('旧备份有未匹配的记录，未覆盖进度。')
  return rows
}

export function project(events,catalog){
  const sessions=new Map(),marks=new Map(),skill=new Map(),incompatible=[]
  const activeBooks=new Map(catalog.books.map(b=>[b.id,b]))
  const recent=new Map()
  const sorted=[...events].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))
  let current,first=catalog.first
  for(const e of sorted){
    if(!Object.hasOwn(tasks,e.mode)||e.version>tasks[e.mode].version){incompatible.push(e);continue}
    if(e.type==='start'){
      const group=Object.hasOwn(catalog.groups,e.group)?catalog.groups[e.group]:null
      // Older clients saved the full order with each recording-only session.
      // Keep its attempts and marks, but only resume content-based groups.
      const archived=!group&&/^([^/]+)\/human\/v1\/\d+$/.exec(e.group)
      const bookId=group?.book||archived?.[1]
      if((!group&&!catalog.allBooks.some(b=>b.id===bookId))||!e.order.every(id=>Object.hasOwn(catalog.entries,id))){incompatible.push(e);continue}
      const key=sessionKey(e.mode,e.group)
      const book=activeBooks.get(bookId)
      if(book){
        if(group)recent.set(bookId,key)
        current=recent.get(bookId)
        first=book.mix[0].id
      }
      sessions.set(key,{plan:e,done:new Map()})
    }
  }
  for(const e of sorted){
    if(!['answer','mark'].includes(e.type)||!catalog.entries[e.word]||!Object.hasOwn(tasks,e.mode)||e.version>tasks[e.mode].version)continue
    const key=markKey(e.mode,e.word)
    if(e.type==='mark'){marks.set(key,e);continue}
    const state=sessions.get(sessionKey(e.mode,e.group))
    if(state?.plan.run===e.run&&state.plan.order.includes(e.word))state.done.set(e.word,e)
    const history=skill.get(key)||{tried:0,correct:0}
    skill.set(key,{tried:history.tried+1,correct:history.correct+Number(e.ok),last:e})
    if(!e.ok&&!e.legacy)marks.set(key,{...e,active:true})
  }
  return {sessions,current,first,marks,skill,incompatible}
}

export function csv(events,entries){
  const header=['题型','英文','释义','你的答案','错误类型','记录时间']
  const escape=value=>'"'+String(value).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
  return '\ufeff'+[header,...events.map(e=>{
    const word=entries[e.word],task=tasks[e.mode]
    return [task.name,word.en,word.zh,task.describe(e,entries),
      e.kind==='skip'?'跳过':e.kind==='reveal'?'查看答案':e.type==='mark'?'收录':'答错',new Date(e.at).toLocaleString('zh-CN')]
  })].map(row=>row.map(escape).join(',')).join('\r\n')
}
export function download(filename,text,type){
  const link=document.createElement('a')
  link.download=filename
  link.href=URL.createObjectURL(new Blob([text],{type}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
