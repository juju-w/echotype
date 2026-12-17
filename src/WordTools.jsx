import React,{useState,useMemo,useRef,useEffect} from 'react'
import {Bookmark,Check,Copy,Download,Search,Upload,Volume2,ChevronRight,ChevronLeft} from 'lucide-react'
import {markKey,download} from './core.js'
import {dictionaryPart,dictionaryMatches,lookup,normalizeTerm} from './dictionary.js'
import {wordIndex,completeList,prompt,template} from './collections.js'
import {voiceCandidates} from './voices.js'
import './word-tools.css'

const empty={}
export function Dictionary({initial,catalog,player,prefs,marks,toggle}){
  const [word,select]=useState(initial)
  const [query,setQuery]=useState('')
  const [loaded,setLoaded]=useState(null)
  const input=useRef()
  const words=useMemo(()=>Object.values(catalog.entries),[catalog])
  const search=normalizeTerm(word?.en||query),letter=/^[a-z]/.test(search)?search[0]:''
  useEffect(()=>{
    if(!letter)return
    let live=true
    const timer=setTimeout(()=>dictionaryPart(letter)
      .then(data=>{if(live)setLoaded({letter,data})})
      .catch(()=>{if(live)setLoaded({letter,error:true})}),140)
    return ()=>{live=false;clearTimeout(timer)}
  },[letter])
  const active=loaded?.letter===letter?loaded:null
  const part=active?.data||empty
  const results=useMemo(()=>word?[]:dictionaryMatches(words,query,part),[words,query,part,word])
  const extra=word&&lookup(part,word.en)
  const saved=word?.id&&marks.get(markKey('spell',word.id))?.active
  const choose=w=>{player.clear();select(w);input.current.blur()}
  const back=()=>{player.clear();select(null);input.current.focus()}
  const speak=accent=>player.play(word,voiceCandidates(word,accent),prefs.speed)
  return <div className="dictionary">
    <div className="search-line"><Search/>
      <input type="search" ref={input} placeholder="查英文单词、短语或中文释义" aria-label="查词" value={query}
        autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        onChange={e=>{if(word)player.clear();select(null);setQuery(e.target.value)}}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&results.length)choose(results[0])}}/>
    </div>
    {word?<article className="word-detail">
      {query&&<button className="link" onClick={back}><ChevronLeft/>返回搜索结果</button>}
      <div className="between">
        <h3 lang="en">{word.en}</h3>
        {word.id&&<button className="icon" aria-label={saved?'移出错词本':'加入错词本'} onClick={()=>toggle(word.id)}><Bookmark className={saved?'saved':''} fill={saved?'currentColor':'none'}/></button>}
      </div>
      <div className="pronunciations">{['gb','us'].map(a=>{
        const label=a==='gb'?'英':'美'
        return <button key={a} onClick={()=>speak(a)} aria-label={'播放'+label+'音 '+word.en}><Volume2/>{label} {word[a]}</button>
      })}</div>
      {!word.gb&&!word.us&&extra?.phonetic&&<small>参考音标 /{extra.phonetic}/</small>}
      {word.pack==null&&<small className="voice-note">此词使用设备上的英语语音</small>}
      {['unavailable','error','blocked'].includes(player.status)&&<p role="status">{player.status==='unavailable'?'设备缺少对应口音的英语语音，可试试另一种口音。':'发音暂时无法播放，请稍后再试。'}</p>}
      <p className="main-meaning">{word.pos} {word.zh}</p>
      {extra&&<div className="senses">
        {extra.senses.filter(s=>s!==word.zh&&s!==word.pos+' '+word.zh).map((s,i)=><p key={i}>{s}</p>)}
        <small>扩展释义来自 ECDICT</small>
      </div>}
    </article>:query.trim()?<div className="lookup-results">
      {results.map(w=><button key={w.en} className="row" onClick={()=>choose(w)}>
        <span className="col"><strong>{w.en}</strong><small>{w.zh}</small></span><ChevronRight/>
      </button>)}
      {!results.length&&<p role="status">{letter&&!active?'正在查词…':active?.error?'扩展词典暂时不可用，请联网后重试。':'没有找到匹配的词条，试试英文原形或更短的关键词。'}</p>}
    </div>:<>
      <p>英文可查扩展词典，中文可查练习词库。</p>
      <div className="examples">{['mineral water','department','accommodation'].map(s=><button className="link" key={s} onClick={()=>setQuery(s)}>{s}</button>)}</div>
    </>}
  </div>
}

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
      {preview.system>0&&<details><summary>{preview.system} 个词条需使用设备上的英语语音</summary>
        <p>离线前请确认已安装对应口音。{preview.rows.filter(([en])=>!index.has(normalizeTerm(en))).map(([en])=>en).join('、')}</p>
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
