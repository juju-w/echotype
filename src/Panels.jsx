import {Shelves,categoryFor} from './Shelves.jsx'
const notices=import.meta.glob('../licenses/*.txt',{query:'?raw',import:'default',eager:true})
import {offlineFile} from './offline.js'
import React,{useState,useEffect,useLayoutEffect,useRef} from 'react'
import {Timer,Copy,RefreshCw,Upload,Download,X,ChevronRight,ArrowLeft,BookOpen,Check,Bookmark} from 'lucide-react'
import {formatCode,enabled,auth} from './sync.js'
import {EmailLogin} from './EmailLogin.jsx'
import {decode,download,csv,sessionKey} from './core.js'
import {tasks,advanceDelay} from './tasks.js'
import {pad,seriesFor} from './catalog.js'
import recordings from './recordings.json' with {type:'json'}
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
  const {account,connect,disconnect,status,sync}=progress
  const [text,set]=useState('')
  const [pending,wait]=useState(false)
  const [message,say]=useState('')
  const [reveal,show]=useState(false)
  const [email,available]=useState(null)
  const [legacy,useLegacy]=useState(false)
  useEffect(()=>{
    if(!enabled||account)return
    let live=true
    auth('status').then(config=>{if(live)available(!!config.enabled)})
      .catch(()=>{if(live)available(false)})
    return ()=>{live=false}
  },[account])
  async function login(create){
    wait(true);say('')
    try{await connect(text,create);show(create);after()}
    catch(e){say(e.name==='Error'?e.message:'连接失败，进度仍在本机，请联网后重试。')}
    finally{wait(false)}
  }
  async function copy(){
    show(true)
    try{await navigator.clipboard.writeText(formatCode(account.code));say('已复制，请保存在自己的密码管理器中。')}
    catch{say('请选择上方的同步码手动复制。')}
  }
  if(account?.account||(!account&&email&&!legacy))return <EmailLogin {...{progress,after,close}} legacy={()=>useLegacy(true)}/>
  if(account)return <>
    <p>账号尾号 {account.code.slice(-5)} · {status}</p>
    <p>在其他设备上，用同一同步码登录。请妥善保管，持码人可读写进度。遗失后无法找回。</p>
    {reveal?<code className="code">{formatCode(account.code)}</code>:<button className="link" onClick={()=>show(true)}>显示我的同步码</button>}
    <div className="actions"><button className="primary" onClick={copy}><Copy/>复制同步码</button><button onClick={sync}><RefreshCw/>立即同步</button></div>
    <p role="status">{message}</p>
    <button className="link" onClick={async()=>{if(confirm('退出后本机将切回访客模式，请确认已保存同步码。')){await disconnect();after();close()}}}>退出登录</button>
  </>
  if(!enabled)return <p>当前版本仅在本机记录进度。可在设置中导出备份。</p>
  if(email===null)return <p role="status">正在检查登录方式…</p>
  return <>
    {email?<button onClick={()=>useLegacy(false)} className="link"><ArrowLeft/>邮箱登录</button>:
      <p>听写和错词本都可以免费使用。进度自动保存在本机，需要跨设备时可使用同步码。</p>}
    <p>首次使用可创建同步码，保存当前访客进度。换设备时粘贴同一个码，就能合并学习记录。</p>
    <label className="label">同步码<input type="password" autoComplete="off" value={text} placeholder="粘贴已保存的同步码" onChange={e=>set(e.target.value)}/></label>
    <div className="actions"><button className="primary" disabled={pending||!text} onClick={()=>login(false)}>登录并同步</button>
      <button disabled={pending} onClick={()=>login(true)}>创建同步码</button></div>
    <p role="status">{pending?'正在连接…':message||'同步码账号和邮箱账号相互独立。持码人可访问进度，遗失无法找回。'}</p>
  </>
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
    const n=s?.done.size||0,total=s?.plan.order.length||g.ids.length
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
    <p>词组用空格分词，Enter 提交或继续。按 Tab 重听，答后重听会在播放结束后重新计时。点击倒计时可暂停。</p>
    <h3>离线与备份</h3>
    <p>{productName} v{version} · {isFile?'独立离线版':'网页版'}{!isFile&&import.meta.env.PROD&&<> · <a className="link" href="./latest">打开最新版</a></>}</p>
    <p>{isFile?'已内置全部词库与发音，可导出进度与网页版合并。':cached?'基础词库已缓存。扩展词库的发音按需缓存，完整离线练习请下载独立文件。':'联网可下载内置所有词库与发音的独立文件。'}</p>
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
  const [expanded,expand]=useState(false)
  const [search,find]=useState('')
  const [limit,more]=useState(40)
  const tracks=Object.entries(recordings).flatMap(([en,pair])=>Object.entries(pair).map(([accent,info])=>({en,accent,...info})))
  const matches=expanded?tracks.filter(t=>t.en.toLowerCase().includes(search.toLowerCase())):[]
  return <details><summary>词库与录音来源</summary>
    <p>初中、高中、四六级和雅思考试词汇按 <a href="https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a" target="_blank" rel="noreferrer">ECDICT</a>（MIT）标签整理，部分释义经过精简。牛津常用词取自其 oxford 字段，未按 Oxford 3000 或 5000 编排。</p>
    <p>小学三至六年级、专四和专八采用 <a href="https://github.com/mikigo/english-chinese-words/tree/1dc3ea383c11f8d2862233a745ba48018c65f573" target="_blank" rel="noreferrer">mikigo 的开源词表</a>（Apache 2.0）做分类，合并并校正词头。PET 对照 <a href="https://www.cambridgeenglish.org/Images/506887-b1-preliminary-vocabulary-list.pdf" target="_blank" rel="noreferrer">剑桥 B1 词表</a>筛选已有词条。均为备考练习，未覆盖全部官方考纲。扩展词条的音标由工具生成，难度仅用于分组。</p>
    <p>雅思综合词汇用于备考练习，未经考试主办方认证。综合词表、部分释义、音标、分级与合成音来自 <a href="https://github.com/designfuchen/word-atlas/blob/c54bb96e427c369169a9c92c592d170c97951506/CONTENT_LICENSE.md" target="_blank" rel="noreferrer">Word Atlas contributors</a>，经筛选、重排与补充，采用 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>。其余合成音来自 <a href="https://huggingface.co/hexgrad/Kokoro-82M" target="_blank" rel="noreferrer">Kokoro</a>，短语按整组朗读。</p>
    <p>{Object.keys(recordings).length} 个词条共 {tracks.length} 条真人录音，来自 Wikimedia Commons，部分由 Lingua Libre 录制、经 <a href="https://huggingface.co/datasets/Reza2kn/wiktionary-ipa-audio-en/tree/6fddef704d13100a74e908872e339ea22a8aaaa6" target="_blank" rel="noreferrer">Wiktionary IPA Audio</a> 分发。经裁剪、滤波、降噪、响度调整和转码，沿用原录音各自的许可。</p>
    <details onToggle={e=>expand(e.currentTarget.open)}><summary>逐条查看作者、原件和许可</summary>
      {expanded&&<input type="search" className="filter-words" placeholder="按单词筛选录音" aria-label="按单词筛选录音" value={search} onChange={e=>{find(e.target.value);more(40)}}/>}
      {expanded&&matches.slice(0,limit).map(({en,accent,author,license,source})=><div className="credit-track" key={source}>
        <strong>{en} · {accent==='gb'?'英音':'美音'}</strong>
        <span>{author}</span>
        <a href={source} target="_blank" rel="noreferrer">原件</a>
        <a href={license} target="_blank" rel="noreferrer">{license.includes('publicdomain')?license.includes('zero')?'CC0':'公有领域':'CC '+license.split('licenses/')[1].slice(0,-1).replaceAll('/',' ').toUpperCase()}</a>
      </div>)}
      {matches.length>limit&&<button className="link" onClick={()=>more(limit+40)}>更多录音（共 {matches.length} 条）</button>}
    </details>
    <details><summary>第三方许可原文</summary>
      {Object.entries(notices).map(([name,value])=><details key={name}><summary>{name.split('/').pop().slice(0,-4)}</summary><pre className="legal-copy">{value}</pre></details>)}
    </details>
  </details>
}

export function Notebook({marks,entries,play,review,toggle,back,mode,fromPractice}){
  const list=Array.from(marks.values()).filter(m=>m.active&&m.mode===mode).sort((a,b)=>b.at-a.at)
  return <main className="listPage">
    <div className="between"><h1>错词本 <small>{list.length}</small></h1><button className="link" onClick={back}>{fromPractice?'返回练习':'返回首页'}</button></div>
    {!!list.length&&<div className="actions"><button onClick={()=>download(productName+'-错词.csv',csv(list,entries),'text/csv;charset=utf-8')}><Download/>导出</button>
      <button className="primary" onClick={()=>review(list.map(m=>m.word),mode)}>练习错词</button></div>}
    {list.length===0&&<div className="empty"><Bookmark/><h2>还没有收录错词</h2><p>练习时答错的内容会自动出现在这里。</p><button className="primary" onClick={back}>{fromPractice?'继续练习':'去选词库'}</button></div>}
    {list.map(e=>{
      const w=entries[e.word],value=tasks[mode].describe(e,entries)
      return <div key={e.word} className="row">
        <button className="col" onClick={()=>play(w)}><strong>{w.en}</strong><small>{w.zh}</small></button>
        {value&&<span className="typo">{value}</span>}
        <button className="link" onClick={()=>toggle(e.word,mode)}>移出</button>
      </div>
    })}
  </main>
}
