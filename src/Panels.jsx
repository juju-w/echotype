import {AtlasCredit} from './Credits.jsx'
import {Shelves,categoryFor} from './Shelves.jsx'
const notices=import.meta.glob(['../licenses/*.txt','../licenses/Word-Atlas.md'],{query:'?raw',import:'default',eager:true})
import {offlineFile} from './offline.js'
import React,{useState,useEffect,useLayoutEffect,useRef} from 'react'
import {Timer,Upload,Download,X,ChevronRight,ArrowLeft,BookOpen,Check,Bookmark,Volume2} from 'lucide-react'
import {enabled,auth} from './sync.js'
import {EmailLogin} from './EmailLogin.jsx'
import {decode,download,csv,sessionKey} from './core.js'
import {tasks,advanceDelay,practiceGroup} from './tasks.js'
import {pad,seriesFor} from './catalog.js'
import {productName,version} from '../package.json'

const duration=t=>pad(Math.floor(t/60))+':'+pad(t%60)
const isFile=location.protocol==='file:'
export {Clock,Modal,Account}
function Clock({running,count,reset}){
  const [seconds,set]=useState(0)
  useEffect(()=>{set(0)},[reset])
  useEffect(()=>{
    if(!running||!count)return
    const id=setInterval(()=>{if(!document.hidden)set(s=>s+1)},1000)
    return ()=>clearInterval(id)
  },[running,count])
  return <span><Timer/>{duration(seconds)}</span>
}
function Modal({title,close,children}){
  const ref=useRef()
  useLayoutEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
  return <dialog aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <section><div className="between"><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X/></button></div>{children}</section>
  </dialog>
}
function Account({progress,close,after}){
  const [available,setAvailable]=useState(null)
  useEffect(()=>{
    if(!enabled||progress.account)return
    let live=true
    auth('status').then(config=>{if(live)setAvailable(!!config.enabled)})
      .catch(()=>{if(live)setAvailable(false)})
    return ()=>{live=false}
  },[progress.account])
  if(!enabled)return <p>当前版本仅在本机记录进度。可在设置中导出备份。</p>
  if(progress.account||available)return <EmailLogin {...{progress,after,close}}/>
  if(available===null)return <p role="status">正在连接邮箱登录服务…</p>
  return <p role="status">邮箱登录暂不可用。你可以继续练习，进度会保存在本机。</p>
}

export function Library({book,catalog,mode,view,group,go,startBook,initialKind}){
  const [id,select]=useState(startBook?book.id:null)
  const [selectedKind,filter]=useState(initialKind||(startBook?group.kind:'mix'))
  const [query,setQuery]=useState('')
  const [shelf,showShelf]=useState(()=>categoryFor(book))
  const chosen=catalog.books.find(b=>b.id===id)
  if(!chosen)return <div className="rows">
    <Shelves books={catalog.books} active={shelf} select={showShelf}>{b=><button className="row" key={b.id} onClick={()=>{select(b.id);filter('mix')}}>
      <BookOpen/><div className="col"><strong>{b.name}</strong><small>{b.mix.length} 组 · {b.ids.length} 词条</small></div><ChevronRight/></button>}</Shelves>
  </div>
  const topics=chosen.topicIndex
  const kind=selectedKind==='topic'&&topics?'topic':'mix'
  const sections=kind==='topic'?topics.sections:[]
  const series=seriesFor(chosen,kind)
  const search=query.trim().toLowerCase()
  const matching=!search?series:series.filter(g=>{
    if(/^\d+$/.test(search))return Number(search)===g.n
    return g.name.includes(search)||g.ids.some(key=>catalog.entries[key].en.toLowerCase().includes(search))
  })
  function row(g){
    const s=view.sessions.get(sessionKey(mode,g.id))
    const n=s?.done.size||0,total=s?.plan.order.length||practiceGroup(catalog,g).ids.length
    return <button className={'row '+(group.id===g.id?'chosen':'')} key={g.id} onClick={()=>go(g,mode,n===total)}>
      <strong className="col">{g.name}</strong><small>{n===total?'已完成 · 重练':n+' / '+total}</small><ChevronRight/></button>
  }
  return <>
    <button className="link" onClick={()=>{setQuery('');select(null)}}><ArrowLeft/>{chosen.name}</button>
    {topics&&<div className="switch full">{[['mix','分层随机'],['topic',topics.label]].map(([id,name])=>
      <button key={id} aria-pressed={kind===id} onClick={()=>{setQuery('');filter(id)}}>{name}</button>)}</div>}
    <p>{kind==='mix'?`${chosen.ids.length} 词条 · ${series.length} 组，按难度均衡分配`:
      (sections.length?sections.length+' 个主题 · ':'')+series.length+' 组，专项进度单独记录'}</p>
    {series.length>30&&<input className="filter-words" type="search" aria-label="查找分组"
      placeholder={kind==='mix'?'输入组号或单词':sections.length?'输入主题或单词':'输入场景或单词'} value={query} onChange={e=>setQuery(e.target.value)}/>}
    {matching.length===0&&<p role="status">没有匹配的分组</p>}
    <div className="rows">{!search&&sections.length?sections.map(([name,items])=>
      <details key={name} className="topic-section" open={items.some(g=>g.id===group.id)}>
        <summary className="row"><strong className="col">{name}</strong><small>{items.length} 组</small><ChevronRight/></summary>
        {items.map(row)}
      </details>):matching.map(row)}</div>
  </>
}

export function Settings({prefs,update,progress,catalog,cached,after}){
  const [notice,tell]=useState('')
  const input=useRef()
  const job=useRef()
  const [percent,setPercent]=useState(null)
  const [size,setSize]=useState(null)
  useEffect(()=>{
    if(isFile||!import.meta.env.PROD)return
    const controller=new AbortController()
    fetch('./offline.json',{signal:controller.signal}).then(res=>res.json())
      .then(({size})=>setSize(Math.ceil(size/1048576))).catch(()=>{})
    return ()=>controller.abort()
  },[])
  useEffect(()=>()=>job.current?.abort(),[])
  async function prepareFile(){
    if(job.current)return
    const controller=job.current=new AbortController()
    setPercent(0);tell('')
    try{
      const file=await offlineFile(setPercent,controller.signal)
      download(productName+'.html',file,'text/html;charset=utf-8')
      tell('离线文件已生成。请保存到本机，用浏览器打开。')
    }catch{
      if(!controller.signal.aborted)tell('下载中断或版本已更新。请联网刷新页面后重试。')
      controller.abort()
    }finally{
      job.current=null;setPercent(null)
    }
  }
  async function restore(file){
    if(!file)return
    try{
      const rows=decode(JSON.parse(await file.text()),catalog)
      await progress.append(rows)
      tell('已合并备份，重复记录只保留一次。');after()
    }catch{tell('备份无法识别，已保留原有记录。')}
    input.current.value=''
  }
  return <>
    <label className="row"><span className="col">自动继续<small>答对 {advanceDelay.correct} 秒，答错 {advanceDelay.correction} 秒</small></span><input type="checkbox" checked={prefs.auto} onChange={e=>update({auto:e.target.checked})}/></label>
    <label className="row">减少动效<input type="checkbox" checked={!!prefs.reduceMotion} onChange={e=>update({reduceMotion:e.target.checked})}/></label>
    <label className="row">键盘与提示音<input aria-label="键盘与提示音" type="range" min="0" max="1" step="0.1" value={prefs.volume} onChange={e=>update({volume:+e.target.value})}/></label>
    <p>词组会自动补空格，直接连着输入即可。按 Enter 提交或继续，按 Tab 重听。答后重听会在播放结束后重新计时。点击倒计时可暂停。</p>
    <h3>离线与备份</h3>
    <p>{productName} v{version} · {isFile?'独立离线版':'网页版'}{!isFile&&import.meta.env.PROD&&<> · <a className="link" href="./latest">打开最新版</a></>}</p>
    <p>{isFile?'内置词库可离线听写，扩展词条使用设备语音。进度可导出，与网页版合并。':cached?'内置词库已缓存。扩展词典的图文和发音会在使用时缓存。':'独立文件包含图文词典和内置词库的英美发音，扩展词条使用设备语音。'}</p>
    {!isFile&&import.meta.env.PROD&&<button className="link" disabled={percent!==null} onClick={prepareFile}><Download/>{percent===null?'下载完整离线版'+(size?'（约 '+size+' MiB）':''):'正在准备离线版 '+percent+'%'}</button>}
    <div className="actions">
      <button onClick={()=>download(productName+'-进度.json',JSON.stringify({v:2,events:progress.events}),'application/json')}><Download/>导出进度</button>
      <button onClick={()=>input.current.click()}><Upload/>合并备份</button>
    </div>
    <input ref={input} type="file" hidden accept=".json" onChange={e=>restore(e.target.files[0])}/><p role="status">{notice}</p>
    <Credits/>
  </>
}

function Credits(){
  return <details><summary>鸣谢与数据来源</summary>
    <p><AtlasCredit full/></p>
    <p><a href="https://github.com/juju-w/vocatape/tree/main/data/vocatape" target="_blank" rel="noreferrer">VocaTape 自编词典</a> 收录另外 7,812 个词条。中英释义、例句、搭配与用法提示由 VocaTape 项目使用 Sol 辅助编写和复核。自编词条的插图由 Qwen-Image 2.1 生成，经 Terra 对照具体义项筛选。图文未经逐条人工审定。基础词典收录 ECDICT 的 764,899 个词头。</p>
    <p>初中、高中、四六级和雅思考试词汇按 <a href="https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a" target="_blank" rel="noreferrer">ECDICT</a>（MIT）标签整理，部分释义经过精简。牛津常用词取自其 oxford 字段，未按 Oxford 3000 或 5000 编排。</p>
    <p>小学三至六年级、专四和专八采用 <a href="https://github.com/mikigo/english-chinese-words/tree/1dc3ea383c11f8d2862233a745ba48018c65f573" target="_blank" rel="noreferrer">mikigo 的开源词表</a>（Apache 2.0）做分类，合并并校正词头。PET 对照 <a href="https://www.cambridgeenglish.org/Images/506887-b1-preliminary-vocabulary-list.pdf" target="_blank" rel="noreferrer">剑桥 B1 词表</a>筛选已有词条。均为备考练习，未覆盖全部官方考纲。扩展词条的音标由工具生成，难度仅用于分组。</p>
    <p>词典保留 ECDICT 原标音。175,490 个缺少音标的词条由 <a href="https://github.com/espeak-ng/espeak-ng" target="_blank" rel="noreferrer">eSpeak NG</a> 补充英美参考音标，使用 <a href="https://github.com/cmusphinx/cmudict" target="_blank" rel="noreferrer">CMUdict</a> 辅助筛选。自动生成的音标未经逐条人工核对。</p>
    <p>另有 38,983 个短语的参考音标按组成词自动生成，复用内置词库和词典数据，部分来自词光。已处理部分多音词和弱读，实际语流中的连读、重音可能不同。</p>
    <p>雅思综合词汇用于备考练习，未经考试主办方认证。其他预制合成音来自 <a href="https://huggingface.co/hexgrad/Kokoro-82M" target="_blank" rel="noreferrer">Kokoro</a>，短语按整组朗读。</p>
    <details><summary>第三方许可原文</summary>
      {Object.entries(notices).map(([name,value])=><details key={name}><summary>{name.split('/').pop().replace(/\.[^.]+$/,'')}</summary><pre className="legal-copy">{value}</pre></details>)}
    </details>
  </details>
}

export function Notebook({marks,entries,play,dictionary,review,toggle,back,mode,fromPractice,choose}){
  const list=Array.from(marks.values()).filter(m=>m.active&&m.mode===mode).sort((a,b)=>b.at-a.at)
  return <main className="listPage">
    <div className="between"><h1>错词本 <small>{list.length}</small></h1><button className="link" onClick={back}>{fromPractice?'返回练习':'返回首页'}</button></div>
    {!!list.length&&<div className="actions"><button onClick={()=>download(productName+'-错词.csv',csv(list,entries),'text/csv;charset=utf-8')}><Download/>导出</button>
      <button className="primary" onClick={()=>review(list.map(m=>m.word),mode)}>练习错词</button></div>}
    {list.length===0&&<div className="empty"><Bookmark/><h2>还没有收录错词</h2><p>练习时答错的内容会自动出现在这里。</p><button className="primary" onClick={fromPractice?back:choose}>{fromPractice?'继续练习':'去选词库'}</button></div>}
    {list.map(e=>{
      const w=entries[e.word],value=tasks[mode].describe(e,entries)
      return <div key={e.word} className="row">
        <button className="link" aria-label={'重听 '+w.en} onClick={()=>play(w)}><Volume2/></button>
        <button className="col" onClick={()=>dictionary(w)}><strong>{w.en} <ChevronRight className="notebook-arrow"/></strong><small>{w.zh}</small></button>
        {value&&<span className="typo">{value}</span>}
        <button className="link" onClick={()=>toggle(e.word,mode)}>移出</button>
      </div>
    })}
  </main>
}
