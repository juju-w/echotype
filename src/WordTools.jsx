import React,{useState,useMemo,useRef} from 'react'
import {Check,Copy,Download,Upload} from 'lucide-react'
import {download} from './core.js'
import {dictionaryPart,normalizeTerm} from './dictionary.js'
import {wordIndex,completeList,prompt,template} from './collections.js'
import './word-tools.css'

export function ImportBook({catalog,account,submit}){
  const [name,rename]=useState('')
  const [text,write]=useState('')
  const [preview,setPreview]=useState(null)
  const [error,warn]=useState('')
  const [busy,setBusy]=useState(false)
  const [copied,setCopied]=useState(false)
  const file=useRef(),instructions=useRef()
  const index=useMemo(()=>wordIndex(catalog),[catalog])
  async function load(e){
    const selected=e.target.files[0]
    if(!selected)return
    e.target.value=''
    warn('');setPreview(null)
    if(selected.size>2*1024*1024)return warn('请使用 2 MB 以内的 UTF-8 文本文件')
    try{
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer())
      if(!name)rename(selected.name.replace(/\.[^.]+$/,'').slice(0,30))
      write(content)
    }catch{warn('无法读取，请另存为 UTF-8 CSV 再导入。')}
  }
  async function check(){
    warn('')
    if(!name.trim())return warn('请填写词库名称')
    if(catalog.books.some(b=>b.name===name.trim()))return warn('已有同名词库，请换个名称')
    setBusy(true)
    try{setPreview(await completeList(text,index,dictionaryPart))}
    catch(e){warn(e.message)}
    finally{setBusy(false)}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(prompt);setCopied(true)}
    catch{instructions.current.focus();instructions.current.select()}
  }
  return <div className="importer">
    {preview?<><h3>{name.trim()}</h3>
      <p>{preview.rows.length} 个词条 · {Math.ceil(preview.rows.length/20)} 组{preview.duplicates>0?' · 已跳过 '+preview.duplicates+' 个重复项':''}</p>
      {preview.rows.slice(0,4).map(([en,zh])=><div className="row" key={en}><strong>{en}</strong><small>{zh||index.get(normalizeTerm(en))?.zh}</small></div>)}
      {preview.system>0&&<details><summary>{preview.system} 个词条在内置词库之外</summary>
        <p>网页版会优先查找扩展词典发音。没有可用录音时，将使用设备上的英语语音。</p>
        <p>{preview.rows.filter(([en])=>!index.has(normalizeTerm(en))).map(([en])=>en).join('、')}</p>
      </details>}
      <p>{account?'将随当前账号的学习进度加密同步。':'先保存在本机，登录后会随学习进度同步。'}</p>
      <div className="actions"><button onClick={()=>setPreview(null)}>返回修改</button><button className="primary" onClick={()=>submit(name.trim(),preview.rows)}>确认导入</button></div>
    </>:<>
      <label className="label">词库名称<input maxLength="30" value={name} placeholder="例如 旅行英语" disabled={busy} onChange={e=>rename(e.target.value)}/></label>
      <div className="between">
        <button className="link" disabled={busy} onClick={()=>file.current.click()}><Upload/>选择文件</button>
        <button className="link" onClick={()=>download('VocaTape-词库模板.csv','\ufeff'+template,'text/csv;charset=utf-8')}><Download/>下载模板</button>
      </div>
      <input type="file" ref={file} hidden accept=".csv,.tsv,.txt" onChange={load}/>
      <textarea aria-label="词库内容" disabled={busy} value={text} placeholder={'也可以直接粘贴，每行一个词或词组\nmineral water\ndepartment'} onChange={e=>{write(e.target.value);warn('')}} spellCheck={false}/>
      <small>每次最多 2,000 项。支持 UTF-8 CSV、TSV 和 TXT。只填英文时自动查找释义。</small>
      <details><summary>用 AI 制作词库</summary>
        <textarea ref={instructions} readOnly value={prompt} aria-label="制表提示词"/>
        <button className="link" onClick={copy}>{copied?<Check/>:<Copy/>}{copied?'已复制':'复制提示词'}</button>
      </details>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button className="primary" onClick={check} disabled={busy||!text.trim()}>{busy?'正在匹配词条…':'预览词库'}</button></div>
    </>}
  </div>
}
