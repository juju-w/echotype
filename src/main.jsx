import React,{useState,useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Volume2,Settings as Gear,UserRound,CircleCheck,CircleX,RotateCw,Cloud,ChevronDown,ArrowRight,Sun,Moon,Github} from 'lucide-react'
import raw from './books.txt?raw'
import {normalizeAccent,pronunciation,voiceCandidates} from './voices.js'
import {parseBooks,seriesFor} from './catalog.js'
import {project,event,markKey,sessionKey} from './core.js'
import {tasks,makePlan,practiceGroup} from './tasks.js'
import {useProgress,read,save} from './storage.js'
import {usePlayer,prepare,unlock,releaseAudio,cue,fetchPair} from './audio.js'
import {correctStreak} from './reward.js'
import {presenters,Scope,Sound,Feedback} from './Exercises.jsx'
import {Clock,Modal,Account,Library,Settings,Notebook} from './Panels.jsx'
import {Home} from './Home.jsx'
import {ImportBook} from './WordTools.jsx'
import {Dictionary} from './Dictionary.jsx'
import {savedEntry,withSavedEntries} from './dictionary.js'
import {collectionParts,withCollections} from './collections.js'
import {homeProgress} from './home.js'
import {productName} from '../package.json'
import wordmark from './vocatape-wordmark.svg?inline'
import './style.css'
import './theme.css'

const baseCatalog=parseBooks(raw)
const file=location.protocol==='file:'
function route(){
  const [name,encoded]=location.hash.slice(1).split('/')
  const page=['practice','notebook','dictionary'].includes(name)?name:'home'
  let term=''
  if(page==='dictionary'&&encoded){
    try{term=decodeURIComponent(encoded).slice(0,200)}catch{ /* Ignore incomplete shared links. */ }
  }
  return {page,term,entry:history.state?.entry,from:history.state?.from}
}

function ThemePicker({theme='system',update}){
  const names={system:'跟随系统',light:'浅色',dark:'深色'}
  return <label className="theme-picker" title={'外观 · '+names[theme]}>
    <Sun aria-hidden="true"/><Moon aria-hidden="true"/>
    <select aria-label="外观模式" value={theme} onChange={e=>{
      const theme=e.target.value
      update({theme})
      window.dispatchEvent(new CustomEvent('vocatape-theme',{detail:theme}))
    }}>
      {Object.entries(names).map(([value,name])=><option key={value} value={value}>{name}</option>)}
    </select>
  </label>
}

function usePageKey(handler){
  const latest=useRef(handler)
  useLayoutEffect(()=>{latest.current=handler})
  useEffect(()=>{
    const dispatch=e=>latest.current(e)
    window.addEventListener('keydown',dispatch)
    return ()=>window.removeEventListener('keydown',dispatch)
  },[])
}

function useViewport(){
  const [hidden,hide]=useState(document.hidden)
  useLayoutEffect(()=>{
    const root=document.documentElement,viewport=window.visualViewport
    const bounds=()=>{
      if(viewport&&viewport.scale!==1)return
      const h=Math.round(viewport?.height||innerHeight)
      root.style.setProperty('--view',h+'px')
      root.classList.toggle('compact',innerWidth<760&&(h<590||innerHeight-h>105))
      root.classList.toggle('short',h<405)
      if(viewport?.offsetTop&&document.activeElement?.matches('.typing input'))window.scrollTo(0,0)
    }
    const visibility=()=>hide(document.hidden)
    bounds()
    viewport?.addEventListener('resize',bounds)
    viewport?.addEventListener('scroll',bounds)
    window.addEventListener('resize',bounds)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      viewport?.removeEventListener('resize',bounds)
      viewport?.removeEventListener('scroll',bounds)
      window.removeEventListener('resize',bounds)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[])
  return hidden
}

function Study({progress}){
  const {events,append,account,localError}=progress
  const catalog=useMemo(()=>withSavedEntries(withCollections(baseCatalog,events),events),[events])
  const {groups,books,entries}=catalog
  const view=useMemo(()=>project(events,catalog),[events])
  const initial=useMemo(()=>({plan:makePlan(catalog,practiceGroup(catalog,groups[view.first]),'spell'),done:new Map()}),[view.first])
  const [selected,setSelected]=useState(view.current)
  const [pinned,pin]=useState(null)
  const autoAdvance=useRef(-Infinity)
  const [prefs,setPrefs]=useState(()=>{
    const saved=read('echo:prefs:v2',{})
    return {speed:1,volume:.5,auto:true,...saved,accent:normalizeAccent(saved.accent)}
  })
  const [panel,setPanel]=useState('')
  const [{page,term,entry,from},setRoute]=useState(route)
  const reading=page==='dictionary'
  const home=page==='home',notebook=page==='notebook',practising=page==='practice'
  const [picker,setPicker]=useState(null)
  const homeState=useMemo(()=>home?homeProgress(catalog,view):null,[home,catalog,view])
  const [review,setReview]=useState(null)
  const [typed,setTyped]=useState('')
  const [answer,setAnswer]=useState(null)
  const [replaying,setReplaying]=useState(false)
  const [started,start]=useState(false)
  const [epoch,resetTime]=useState(0)
  const [cached,ready]=useState(file)
  const input=useRef(),lock=useRef(false),pending=useRef(null)
  const navigating=useRef(false),refocus=useRef(false)
  const player=usePlayer()
  const hidden=useViewport()
  const session=view.sessions.get(selected||view.current)||initial
  // Sync can finish a question or restart a group on another device while
  // the learner is typing. Keep the prompt stable until leaving the result.
  const active=review||(pinned&&pinned.session.plan.run!==session.plan.run?pinned.session:session)
  const {plan,done}=active
  const {mode,order}=plan
  const task=tasks[mode],Presenter=presenters[mode]
  const group=groups[plan.group]||groups[session.plan.group]
  const book=books.find(b=>b.id===group.book)
  const id=answer?.word||pinned?.id||order.find(k=>!done.has(k))
  const word=entries[id],index=order.indexOf(id)
  const suspended=!!(word&&(started||pinned||review))
  const overview=home&&suspended?{...homeState,book,group,mode,count:done.size,total:order.length,
    complete:false,advanced:false,resume:true,review:!!review}:homeState
  const currentVoice=word&&(player.actual?.word===word?player.actual.voice:pronunciation(word,prefs.accent))
  const marked=!!view.marks.get(markKey(mode,id))?.active
  const wrong=order.filter(k=>done.has(k)&&!done.get(k).ok)
  const score=done.size-wrong.length
  const playing=player.status==='playing'||player.status==='loading'
  const update=p=>{const v={...prefs,...p};setPrefs(v);save('echo:prefs:v2',v)}
  const focus=()=>{navigating.current=false;input.current?.focus({preventScroll:true})}
  function pinPrompt(subject){
    if(review)return
    setSelected(sessionKey(session.plan.mode,session.plan.group))
    pin({id:subject,session})
  }
  const play=(w=word,p=prefs,advancing=false)=>{
    if(!w)return
    if(answer&&!advancing&&w===word)setReplaying(true)
    if(practising&&(word||advancing)){
      if(advancing||(!pinned&&!answer))pinPrompt(w.id)
      focus();start(true)
    }
    player.play(w,voiceCandidates(w,p.accent),p.speed,advancing)
  }
  function clear(){
    pin(null);setTyped('');setAnswer(null);setReplaying(false);lock.current=false;player.clear()
  }
  function reset(){
    clear();resetTime(x=>x+1);start(false)
  }
  function open(name){
    player.clear();setPanel(name)
  }
  function close(){
    setPanel('');setPicker(null)
  }
  function dictionary(item){
    const path='dictionary'+(item?'/'+encodeURIComponent(item.en):'')
    if(reading){
      if(!item){document.querySelector('.dictionary input[type=search]')?.focus();return}
      history.replaceState({...history.state,entry:item.id},'','#'+path)
      setRoute(route());window.scrollTo(0,0)
    }else switchPage(path,item?.id)
  }
  function importBook(name,rows){
    const batch=collectionParts(name,rows).map(part=>event('collection',part))
    const book=withCollections(baseCatalog,batch).books.at(-1)
    append(batch)
    choose(book)
  }
  function choose(target,kind='mix'){
    setPicker(target?{book:target,kind}:null)
    open(target?'选择分组':'选择词库')
  }
  function navigate(to,entry){
    if(location.hash!=='#'+to){
      history.replaceState({...history.state,scroll:window.scrollY},'')
      history.pushState({from:page,entry},'','#'+to)
    }
    setRoute(route())
    window.scrollTo(0,0)
  }
  // Navigation pauses a prompt. Only starting a new plan discards its draft.
  function switchPage(to,entry){
    pending.current=null
    player.clear();close();navigate(to,entry)
  }
  useEffect(()=>{
    const back=()=>{
      pending.current=null
      player.clear();close();setRoute(route())
      const y=history.state?.scroll||0
      requestAnimationFrame(()=>window.scrollTo(0,y))
    }
    window.addEventListener('popstate',back)
    return ()=>window.removeEventListener('popstate',back)
  },[])
  const loadPlan=p=>{
    unlock();reset();navigate('practice');close()
    pending.current=p
  }
  function go(g,kind=mode,restart=false,shuffle=false){
    const k=sessionKey(kind,g.id)
    const previous=view.sessions.get(k)
    const p=(!restart&&previous?.plan)||makePlan(catalog,practiceGroup(catalog,g),kind,crypto.randomUUID(),shuffle)
    loadPlan(p)
    setReview(null);setSelected(k)
    append([event('start',p)])
  }
  function reviewWords(ids,kind){
    const g={id:'review',ids}
    const plan=makePlan(catalog,g,kind,crypto.randomUUID())
    loadPlan(plan)
    setReview({plan,done:new Map()})
  }
  function toggle(subject,skill,item=entries[subject]){
    const previous=view.marks.get(markKey(skill,subject))
    append([event('mark',{word:subject,mode:skill,...savedEntry(item),response:previous?.response||'',active:!previous?.active})])
  }
  function finish(value,kind='submitted'){
    if(lock.current||!word||answer||!practising||panel)return
    lock.current=true
    const result=event('answer',{mode,version:plan.version,group:plan.group,run:plan.run,word:id,
      kind,...task.assess(word,value)})
    const batch=[]
    if(review)setReview({...review,done:new Map(done).set(id,result)})
    else if(session===initial)batch.push(event('start',plan))
    batch.push(result)
    append(batch)
    const streak=result.ok?correctStreak(order,done,index):0
    setAnswer({...result,streak});start(true)
    if(result.ok)player.reward(prefs.volume,streak)
    else cue('miss',prefs.volume,playing)
  }
  function type(value){
    if(answer||!word||panel||!practising||lock.current)return
    const v=task.clean(word,value,typed)
    if(v===typed)return
    if(!started&&!typed&&v)play()
    else if(!pinned)pinPrompt(id)
    start(true);setTyped(v)
    const goal=task.prepare(word),last=v.trimEnd().length-1
    if(v===goal)finish(v)
    else cue(v.length<typed.length?'delete':v[last]===goal[last]?'key':'bad',prefs.volume,playing)
  }
  function next(automatic=false){
    if(!answer||!lock.current)return
    if(automatic===true)autoAdvance.current=performance.now()
    const latest=review||session
    const nextID=latest.plan.order.find(k=>!latest.done.has(k))
    clear()
    if(nextID)play(entries[nextID],prefs,true)
  }
  function keydown(e){
    if(e.isComposing||e.nativeEvent?.isComposing||e.ctrlKey||e.altKey||e.metaKey||panel||!practising||!word)return
    const key=e.key
    if(key==='Escape'){navigating.current=true;input.current?.blur();return}
    // A click on blank space blurs the input. Keep Tab available there while
    // preserving native navigation from controls, Shift+Tab and Escape.
    if(key==='Tab'&&!e.shiftKey&&(e.target===input.current||(!navigating.current&&e.target===document.body))){
      e.preventDefault()
      if(!e.repeat)play()
      return
    }
    if(key==='Enter'||key==='ArrowRight'){
      e.preventDefault()
      if(e.repeat||(!answer&&!typed&&performance.now()-autoAdvance.current<250))return
      if(answer)next()
      else if(key==='ArrowRight')finish(typed,'skip')
      else finish(typed,typed?'submitted':'reveal')
    }
  }
  useEffect(()=>{
    if(!playing)setReplaying(false)
  },[playing])
  usePageKey(e=>{
    if(e.defaultPrevented||e.target===input.current||panel||!practising||!word||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return
    if(e.target.closest('select, textarea, input, [contenteditable]'))return
    if(e.target.closest('button,a')&&['Enter',' '].includes(e.key))return
    if(mode==='spell'&&/^[a-zA-Z. '\-]$/.test(e.key)){
      e.preventDefault();focus();type(typed+e.key)
    }else if(mode==='spell'&&e.key==='Backspace'){
      e.preventDefault();focus();type(typed.slice(0,-1))
    }else keydown(e)
  })
  useEffect(()=>{
    if(mode!=='spell'||hidden||panel||!practising||answer||!word||typed.length!==task.prepare(word).length)return
    const timer=setTimeout(()=>finish(typed),700)
    return ()=>clearTimeout(timer)
  },[mode,hidden,panel,practising,answer,word,typed])
  useEffect(()=>{
    if(!home||!overview?.group||panel||file||hidden)return
    const g=overview.group
    const current=view.sessions.get(sessionKey(overview.mode,g.id))
    const first=(current?.plan.order||g.ids).find(key=>!current?.done.has(key))
    if(first)fetchPair(entries[first],'high')
  },[home,overview,view,panel,hidden])
  useLayoutEffect(()=>{
    if(panel||!practising||!word)return
    if(pending.current&&pending.current.run===plan.run){
      pending.current=null;focus();play()
    }else if(refocus.current||window.matchMedia('(pointer:fine)').matches)focus()
    refocus.current=false
    prepare(word,currentVoice.accent)
    const queue=order.slice(index+1,index+5).map(k=>entries[k])
    const upcoming=queue.shift()
    if(upcoming)prepare(upcoming,pronunciation(upcoming,prefs.accent).accent)
    if(!file&&!navigator.connection?.saveData)for(const item of queue)fetchPair(item,'low')
  },[id,plan,panel,practising,prefs.accent])
  useEffect(()=>{
    if(hidden)player.clear()
    if(hidden||home)releaseAudio()
  },[hidden,home])
  useEffect(()=>{
    if(!file&&'serviceWorker' in navigator&&import.meta.env.PROD){
      navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>ready(true)).catch(()=>ready(false))
    }
  },[])
  const after=()=>{reset();setReview(null);setSelected(null)}
  const restart=()=>review?reviewWords(order,mode):go(group,mode,true)
  const subsequent=seriesFor(book,group.kind)[group.n]
  function resume(){
    if(suspended){
      unlock();switchPage('practice')
      if(!typed&&!answer)pending.current=plan
      else refocus.current=true
    }else{
      const next=homeState||homeProgress(catalog,view)
      if(next.complete)choose(next.book,next.group.kind)
      else go(next.group,next.mode)
    }
  }
  function answerRow(k){
    const result=done.get(k),subject=entries[k]
    const typo=result&&!result.ok&&task.describe(result,entries)
    return <div key={k} className="row">
      <button aria-label={'重听 '+subject.en} onClick={()=>play(subject)}><Volume2 className="answer-play"/></button>
      <button className="answer-entry" onClick={()=>dictionary(subject)}>
        <b className={result?.ok?'right':''}>{subject.en}</b>
        {typo&&<span className="typo">{typo}</span>}
        <span className="meaning">{subject.zh}</span>
      </button>
    </div>
  }
  return <div className={'app '+(home?'home':reading?'reading':notebook||!word?'listing':'practice')+' '+mode+(prefs.reduceMotion?' reduce-motion':'')}
    onPointerDown={e=>{
      navigating.current=false
      if(practising)unlock()
      if(e.target===input.current&&!started&&word)play()
    }}
    onMouseDown={e=>{
      // Cancel only the focus change. Cancelling pointerdown also suppresses
      // WebKit's click after tapping replay, next or a bookmark.
      if(input.current===document.activeElement&&e.target.closest('.hints button,.sound button,.feedback button'))e.preventDefault()
    }}>
    <header>
      <button className="brand" aria-label={productName} onClick={()=>switchPage('home')}>
        <img className="mark" src={window.ECHO_LOGO||'./wave.svg'} alt=""/>
        <img className="wordmark" src={wordmark} alt=""/>
      </button>
      <nav aria-label="主导航">
        <button aria-current={home?'page':undefined} className={home?'active':''} onClick={()=>switchPage('home')}>首页</button>
        <button aria-current={practising?'page':undefined} className={practising?'active':''} onClick={()=>practising?open('练习菜单'):resume()}>练习{practising&&<ChevronDown/>}</button>
        <button aria-current={notebook?'page':undefined} className={notebook?'active':''} onClick={()=>switchPage('notebook')}>错词本</button>
        <button aria-current={reading?'page':undefined} className={reading?'active':''} onClick={()=>dictionary()}>词典</button>
      </nav>
      <div className="tools">
        <a className="github-link" href="https://github.com/juju-w/vocatape" title="VocaTape 源码" aria-label="VocaTape GitHub 仓库" target="_blank" rel="noopener noreferrer"><Github/></a>
        <ThemePicker theme={prefs.theme} update={update}/>
        <button aria-label="练习设置" onClick={()=>open('练习设置')}><Gear/></button><i className="divider"/>
        <button className="account-link" aria-label="登录同步" title={account?progress.status:'登录同步'} onClick={()=>open('登录同步')}>{account?<Cloud/>:<UserRound/>}{home&&!file&&<span>{account?'账号':'登录'}</span>}</button>
      </div>
    </header>
    {localError&&<div role="alert" className="warning">{localError}</div>}
    {view.incompatible.length>0&&<div className="warning">部分记录来自其他版本，暂未显示，原记录已保留。</div>}
    {home?<Home key={overview.book.id} progress={overview} {...{prefs,update,choose}} start={resume} onNotebook={()=>switchPage('notebook')} markedCount={[...view.marks.values()].filter(m=>m.active&&m.mode===mode).length} onImport={()=>open('导入词库')}/>:
      reading?<Dictionary {...{term,entry,from,catalog,player,prefs,append}} marks={view.marks}
        select={dictionary} toggle={w=>toggle(w.id,'spell',w)}/>:
      notebook?<Notebook marks={view.marks} entries={entries} play={play} dictionary={dictionary} review={reviewWords} toggle={toggle} mode={mode}
        choose={()=>choose()} fromPractice={from==='practice'} back={()=>from==='practice'?history.back():switchPage('home')}/>:
      !word?<main className="summary listPage">
        <CircleCheck/>
        <p className="context-line">{review?'错词本':book.name+' · '+group.name}</p>
        <h1>{review?'本轮复习完成':'本组练习完成'}</h1>
        <div className="numbers">
          <span>正确 <b className="right">{score}</b></span><span>错误 <b className={wrong.length?'wrong':''}>{wrong.length}</b></span>
          <span>正确率 <b>{Math.round(score/order.length*100)}%</b></span>
        </div>
        <div className="actions">
          {!!wrong.length&&<button onClick={()=>reviewWords(wrong,mode)}>只练错词 · {wrong.length}</button>}
          <button onClick={restart}>重新练习</button>
          {review?<button className="primary" onClick={after}>返回练习</button>:
            subsequent?<button className="primary" onClick={()=>go(subsequent,mode)}>下一组<ArrowRight/></button>:
              <button className="primary" onClick={()=>open('选择词库')}>选择词库</button>}
        </div>
        {wrong.length>0&&<section className="answers mistakes">
          <h2>本轮错词</h2>{wrong.map(answerRow)}
        </section>}
        {score>0&&<details className="answers"><summary>{wrong.length?'查看答对的词':'查看本组答案'}</summary>{order.filter(k=>done.get(k)?.ok).map(answerRow)}</details>}
      </main>:null}
    {word&&(practising||suspended)&&<div className="practice-content" hidden={!practising}>
        <main className="stage">
          <Scope {...{group,book,index,open,review}} total={order.length}/>
          <Sound {...{prefs,currentVoice,status:player.status}} play={()=>play()} change={p=>{update(p);play(word,{...prefs,...p})}}/>
          <Presenter {...{word,typed,answer,input,keydown}} change={type}/>
          <Feedback {...{answer,word,marked,next}} prefs={{...prefs,accent:currentVoice.accent}} play={()=>play()} toggle={()=>toggle(id,mode)}
            lookup={()=>dictionary(word)} hold={!!(!practising||hidden||panel||(playing&&replaying))} submit={(_,kind)=>finish(typed,kind)}/>
        </main>
        <footer><span className="right"><CircleCheck/>正确 {score}</span><span className="wrong"><CircleX/>错误 {wrong.length}</span>
          <Clock running={started} count={practising&&!panel&&!hidden} reset={epoch}/>
          <button onClick={()=>open('重新练习')}><RotateCw/>重新练习</button>
        </footer>
      </div>}
    {panel&&<Modal title={panel} close={close}>
      {panel==='练习菜单'&&<>
        {['首页','选择词库','选择分组','错词本','词典','练习设置','登录同步','重新练习'].map(name=>
          <button key={name} className="row" onClick={()=>name==='首页'?switchPage('home'):name==='错词本'?switchPage('notebook'):name==='词典'?dictionary():open(name)}>{name}<ArrowRight/></button>)}
      </>}
      {panel==='登录同步'&&<Account {...{progress,close,after}}/>}
      {panel==='导入词库'&&<ImportBook catalog={catalog} account={account} submit={importBook}/>}
      {panel==='重新练习'&&<>
        <p>本组将开始新一轮练习，历史记录和错词本都会保留。</p>
        <div className="actions"><button onClick={close}>取消</button>
        {!review&&<button onClick={()=>go(group,mode,true,true)}>组内乱序</button>}<button className="primary" onClick={restart}>从头开始</button></div>
      </>}
      {['选择词库','选择分组'].includes(panel)&&<Library {...{catalog,mode,view,go}} group={overview?.group||group}
        book={picker?.book||book} initialKind={picker?.kind} startBook={panel==='选择分组'}/>}
      {panel==='练习设置'&&<Settings {...{prefs,update,progress,catalog,cached,after}}/>}
    </Modal>}
  </div>
}
function App(){
  const progress=useProgress(baseCatalog)
  if(!progress.events)return <div className="summary">{progress.localError||'正在打开练习…'}</div>
  return <Study progress={progress}/>
}
createRoot(document.getElementById('root')).render(<App/>)
