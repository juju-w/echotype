import {pad,stratify} from './catalog.js'
import {normalizeTerm,lookup,systemVoice} from './dictionary.js'

export const template='英文,中文释义,词性,英音音标,美音音标\r\nmineral water,矿泉水,n.,,\r\ndepartment,部门,n.,,\r\n'
export const prompt=`请将下面的学习材料整理成适合英语听写的 UTF-8 CSV。仅返回 CSV 文本，不要代码块或解释。
首行严格为「英文,中文释义,词性,英音音标,美音音标」（不含引号）。
一行一个词或短语，不重复，英文仅使用英文字母、空格、英文撇号、连字符和句点。保留词组中的空格。中文释义按原文语境写，简明准确，最多 80 个字。词性用 n.、v. 等。音标用 IPA，不确定就留空，不能编造。含半角逗号的字段用双引号包住。每行保留五列。
学习材料：
`

// One record per line. Also accept a single column or tab-separated spreadsheet paste.
function splitRow(text,line){
  const separator=text.includes('\t')?'\t':','
  const values=[]
  let quoted=false,current=''
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){current+='"';i++}
      else quoted=!quoted
    }else if(!quoted&&ch===separator){values.push(current.trim());current=''}
    else current+=ch
  }
  if(quoted)throw Error('第 '+line+' 行的双引号没有闭合')
  values.push(current.trim())
  return values
}
const validEnglish=en=>en.length<=64&&/^[a-zA-Z][a-zA-Z.'-]*( [a-zA-Z][a-zA-Z.'-]*)*$/.test(en)
const limits=[64,100,16,80,80]
function validRow(row){
  return Array.isArray(row)&&row.length===5&&row.every((s,i)=>typeof s==='string'&&s.length<=limits[i]&&!/[\x00-\x1f]/.test(s))&&validEnglish(row[0])
}
export function parseList(input){
  const rows=[],seen=new Set()
  let duplicates=0
  for(const [i,raw] of input.replace(/^\ufeff/,'').split(/\r\n?|\n/).entries()){
    if(!raw.trim())continue
    const fields=splitRow(raw.trim(),i+1)
    if(!rows.length&&/^(英文|单词|word|english)$/i.test(fields[0])&&fields.length>1&&/^(中文释义|中文|释义|meaning|translation)$/i.test(fields[1]))continue
    fields[0]=fields[0].replace(/[‘’]/g,"'").replace(/ +/g,' ')
    if(!validEnglish(fields[0]))throw Error('第 '+(i+1)+' 行的英文格式有误，请用英文单词或短语，最多 64 个字符')
    while(fields.length<5)fields.push('')
    if(!validRow(fields))throw Error('第 '+(i+1)+' 行列数或长度有误，请检查模板，含英文逗号的释义需用双引号包住')
    const key=normalizeTerm(fields[0])
    if(seen.has(key)){duplicates++;continue}
    seen.add(key)
    rows.push(fields)
    if(rows.length>2000)throw Error('一次可导入 2,000 词，请拆分文件后再试')
  }
  if(!rows.length)throw Error('请先添加要练习的单词')
  return {rows,duplicates}
}
export function wordIndex(catalog){
  return new Map(Object.values(catalog.entries).filter(w=>!w.custom).map(w=>[normalizeTerm(w.en),w]))
}
export async function completeList(input,index,load){
  const {rows,duplicates}=parseList(input)
  const missing=new Map()
  let system=0
  for(const row of rows){
    const en=normalizeTerm(row[0])
    if(index.has(en))continue
    system++
    if(row[1])continue
    if(!missing.has(en[0]))missing.set(en[0],[])
    missing.get(en[0]).push(row)
  }
  for(const [letter,items] of missing){
    const part=await load(letter).catch(()=>({}))
    for(const row of items)row[1]=lookup(part,row[0])?.zh.replace(/\s+/g,' ').slice(0,100)||''
  }
  const unknown=rows.filter(([en,zh])=>!zh&&!index.has(normalizeTerm(en)))
  if(unknown.length)throw Error('请在第二列补上释义后重新导入。未查到 '+unknown.length+' 项，包含 '+unknown.slice(0,3).map(r=>r[0]).join('、'))
  return {rows,duplicates,system}
}

// Keep each encrypted change within the server's per-event limit. Do not
// publish a book in the shelf until all its parts have arrived.
export function collectionParts(name,rows){
  const book='custom-'+crypto.randomUUID(),total=Math.ceil(rows.length/20)
  return Array.from({length:total},(_,part)=>({mode:'spell',book,name,part,total,rows:rows.slice(part*20,part*20+20)}))
}
export function validPart(e){
  return e.mode==='spell'&&typeof e.book==='string'&&/^custom-[a-f0-9-]{36}$/.test(e.book)&&
    typeof e.name==='string'&&e.name.trim().length>0&&e.name.length<=30&&
    Number.isInteger(e.total)&&e.total>0&&e.total<=100&&Number.isInteger(e.part)&&e.part>=0&&e.part<e.total&&
    Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=20&&e.rows.every(validRow)
}
export function withCollections(base,events){
  const batches=new Map()
  for(const e of events)if(e.type==='collection'&&validPart(e)){
    if(!batches.has(e.book))batches.set(e.book,new Map())
    batches.get(e.book).set(e.part,e)
  }
  if(!batches.size)return base
  const index=wordIndex(base)
  const books=[...base.books],groups={...base.groups},entries=Object.assign(Object.create(null),base.entries)
  for(const [id,chunks] of batches){
    const head=chunks.get(0)
    if(!head||chunks.size!==head.total||[...chunks.values()].some(e=>e.total!==head.total||e.name!==head.name))continue
    const book={id,name:head.name,custom:true,ids:[],topics:[]}
    for(let i=0;i<head.total;i++)for(const [en,zh,pos,gb,us] of chunks.get(i).rows){
      const ref=index.get(normalizeTerm(en))
      const key=id+'-'+book.ids.length
      entries[key]={voice:systemVoice,level:'',en,...ref,id:key,custom:true,
        zh:zh||ref?.zh||'',pos:pos||ref?.pos||'',gb:gb||ref?.gb||'',us:us||ref?.us||''}
      book.ids.push(key)
    }
    book.mix=stratify(book.ids.map(k=>entries[k]),20,id).map((ids,i)=>{
      const group=id+'/mix/v1/'+i
      return groups[group]={id:group,name:'第 '+pad(i+1)+' 组',n:i+1,book:id,ids,kind:'mix'}
    })
    books.push(book)
  }
  return {...base,books,allBooks:[...base.allBooks,...books.slice(base.books.length)],groups,entries}
}
