import {accents} from './voices.js'
import React,{useLayoutEffect,useRef,useState,useEffect} from 'react'
import {Bookmark,Check,Zap,CircleX,Timer,ArrowRight,RotateCw,BookOpen,ChevronDown,ChevronLeft,Volume2,FileSearch,PauseCircle,PlayCircle} from 'lucide-react'
import {align,difference,feedbackSeconds,compositionEdit} from './tasks.js'
import {pad} from './catalog.js'

export function Scope({group,book,index,total,open,review}){
  return <section className="scope">
    <div className="context">
      <button className="compact-nav" aria-label="练习菜单" onClick={()=>open('练习菜单')}><ChevronLeft/></button>
      <button className="book-name" onClick={()=>open('选择词库')}>
        <BookOpen className="book-icon"/><img className="compact-logo" src={window.ECHO_LOGO||'./wave.svg'} alt=""/>
        {book.name}<ChevronDown className="book-arrow"/>
      </button>
      <i className="divider"/>
      <button className="group-name" onClick={()=>open('选择分组')}>{review?'错词复习':group.name}<ChevronDown/></button>
      <strong className="number">{pad(index+1)} / {pad(total)}</strong>
    </div>
    <div className="track" role="progressbar" aria-label="练习进度" aria-valuemax={total} aria-valuenow={index+1}>
      <div style={{width:(index+1)/total*100+'%'}}/>
    </div>
  </section>
}

export function Sound({prefs,play,change,status,currentVoice}){
  return <div className={'sound '+status}>
    <button aria-label="播放单词" aria-keyshortcuts="Tab" title="重听 (Tab)" className="speaker" onClick={play}><Volume2/></button>
    <label>
      <span>{accents[currentVoice.accent]}</span><ChevronDown/>
      <select aria-label="口音" value={prefs.accent} onChange={e=>change({accent:e.target.value})}>
        {Object.entries(accents).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <i className="divider"/>
    <label><span>{prefs.speed.toFixed(1)}×</span><ChevronDown/>
      <select aria-label="语速" value={prefs.speed} onChange={e=>change({speed:Number(e.target.value)})}>
        {[.8,1,1.2].map(n=><option key={n} value={n}>{n.toFixed(1)}×</option>)}
      </select>
    </label>
    {['error','blocked'].includes(status)&&<button className="retry" onClick={play}>{status==='blocked'?'轻触播放':'音频不可用，点击重试'}</button>}
    {status==='unavailable'&&<button className="retry" onClick={play}>请安装对应的系统英语语音后重试</button>}
  </div>
}

function Spelling({word,answer,input,typed,change,keydown}){
  const field=useRef(null),composing=useRef(null)
  const [draft,setDraft]=useState(null)
  const [width,resize]=useState(0)
  useLayoutEffect(()=>{
    const node=field.current
    const sync=()=>resize(node.clientWidth)
    sync()
    const ob=new ResizeObserver(sync)
    ob.observe(node)
    return ()=>ob.disconnect()
  },[])
  const spelling=word.spelling||word.en
  const target=spelling.toLowerCase()
  const parts=target.split(' ')
  const count=target.length
  const available=width||600
  const wrap=available/count<15.5&&parts.length>1
  const units=wrap?Math.max(...parts.map(w=>w.length)):count
  const pitch=.72
  const scale=Math.min(available/(units*(pitch+.01)),available<600?44:102)
  const aligned=answer?align(target,typed):null
  const simpleOmission=aligned&&aligned.actual.length===0&&aligned.expected.length>0
  function edit(e){
    const value=e.currentTarget.value
    if(composing.current===null)return change(value)
    // Rewriting the marked text interrupts iOS Pinyin. Mirror it verbatim
    // in the native field and send only the typed letters to spelling.
    setDraft(value)
    if(e.nativeEvent.inputType==='deleteCompositionText'||/[^a-z.\s'’-]/i.test(value))return
    change(compositionEdit(typed,composing.current,value))
    composing.current=value
  }
  let offset=0
  return <div ref={field} className={'typing'+(wrap?' wrap':'')+(answer?.ok?' solved':'')} style={{'--scale':scale+'px','--pitch':pitch+'em'}}>
    <input ref={input} lang="en" type="text" aria-label="输入听到的单词" autoCapitalize="off" enterKeyHint="next"
      inputMode="text"
      autoComplete="off" autoCorrect="off" spellCheck={false} value={draft??typed}
      onCompositionStart={e=>{composing.current=e.currentTarget.value;setDraft(composing.current)}}
      onCompositionEnd={e=>{
        if(composing.current!==null&&e.data)edit(e)
        composing.current=null
        setDraft(null)
      }}
      onChange={edit}
      onSelect={e=>{const el=e.currentTarget;if(composing.current===null&&el.selectionStart!==typed.length)el.setSelectionRange(typed.length,typed.length)}}
      onKeyDown={keydown}/>
    {parts.map((part,k)=>{
      const start=offset
      offset+=part.length+1
      return <span className="token" key={k} aria-hidden="true">{[...(k?' ':'')+part].map((ch,j)=>{
        const i=start+j-Number(k>0)
        if(ch===' ')return <span key={i} className="cell space"/>
        const source=simpleOmission?aligned.slots[i]:i
        const v=typed[source]
        const bad=v&&(aligned?aligned.actual.includes(source):v!==ch)
        const state=v?bad?'wrong':'right':answer?'missing':i===typed.length?'current':''
        const glyph=v===ch?spelling[i]:v
        return <span key={i} className={'cell '+state} style={answer?.ok?{'--beat':Math.round(190*i/count)+'ms'}:undefined}>
          <span data-glyph={glyph}>{glyph}</span>
        </span>
      })}</span>
    })}
  </div>
}
export const presenters={spell:Spelling}

function Sparks(){
  return <span aria-hidden="true" className="sparks"><svg viewBox="0 0 64 48">
    <path fill="#ffb524" d="M25 0Q27 12 36 13Q27 15 25 26Q23 15 14 13Q23 12 25 0"/>
    <circle cx="8" cy="32" r="4" fill="#58cc99"/>
    <path d="m40 27 13-6" stroke="#17aa65" strokeWidth="5" strokeLinecap="round"/>
    <path d="m32 37 6 5" stroke="#ff8548" strokeWidth="5" strokeLinecap="round"/>
  </svg></span>
}

function Success({streak}){
  return <div className="success">
    <Sparks/>
    <strong className="right"><span aria-hidden="true" className="success-check"><Check/></span>拼写正确</strong>
    {streak>=3&&<span className="streak"><Zap aria-hidden="true" fill="currentColor"/>连对 {streak} 题</span>}
    <Sparks/>
  </div>
}

function Result({answer,word,accent,marked,toggle,lookup}){
  const spelling=word.spelling||word.en
  const errors=answer.ok?[]:difference(spelling,answer.response).expected
  const result=answer.kind==='skip'?'已跳过':answer.kind==='reveal'?'已看答案':'拼写错误'
  return <div className="feedback" role="status">
    <div className="outcome">
      {answer.ok?<Success streak={answer.streak}/>:<>
        <strong className="wrong"><CircleX/>{result}</strong>
        <i className="divider"/>
        <strong className="correct-word" aria-label={spelling}>
          {Array.from(spelling).map((c,i)=>errors.includes(i)?<span key={i} className="right">{c}</span>:c)}
        </strong>
      </>}
    </div>
    <div className="definition">
      {word[accent]&&<><span className="ipa">{word[accent]}</span><i className="divider"/></>}
      <button className="lookup-definition" aria-label={'查看词典 '+word.en} onClick={lookup}><strong>{word.pos} {word.zh}</strong><BookOpen/></button>
      <button aria-label={marked?'移出错词本':'加入错词本'} onClick={toggle} className={marked?'saved':''}>
        <Bookmark fill={marked?'currentColor':'none'}/>{marked&&<span>已加入错词本</span>}
      </button>
    </div>
  </div>
}

function Countdown({next,hold,seconds}){
  const [remaining,set]=useState(seconds)
  const [paused,pause]=useState(false)
  const current=useRef(next)
  current.current=next
  useEffect(()=>{
    set(seconds)
    if(hold||paused)return
    const deadline=performance.now()+seconds*1000
    const timer=setInterval(()=>set(Math.max(1,Math.ceil((deadline-performance.now())/1000))),150)
    const timeout=setTimeout(()=>{if(!document.hidden)current.current(true)},seconds*1000)
    return ()=>{clearInterval(timer);clearTimeout(timeout)}
  },[hold,paused,seconds])
  return <button className="countdown" aria-label={paused?'继续计时':'暂停计时'} onClick={()=>pause(!paused)}>
    {paused?<PlayCircle/>:hold?<PauseCircle/>:<Timer/>}
    {paused?'继续计时':hold?'计时暂停':<span>{remaining} 秒后<span className="desktop">自动</span>继续</span>}
  </button>
}
export function Feedback({answer,word,prefs,marked,toggle,play,submit,next,hold,lookup}){
  return <div className="below">
    {answer&&<Result {...{answer,word,marked,toggle,lookup}} accent={prefs.accent}/>}
    <div className="hints">
      <button onClick={play}><kbd>Tab</kbd><RotateCw/>重听</button>
      {answer?<>{prefs.auto&&<><i className="divider"/><Countdown key={answer.id} next={next} hold={hold} seconds={feedbackSeconds(answer)}/><i className="divider"/></>}
        <button className="next" onClick={next}><kbd>Enter</kbd>下一题<ArrowRight/></button></>:<>
        <button onClick={()=>submit('','reveal')}><kbd>Enter</kbd><FileSearch/>查看答案</button>
        <button className="skip" onClick={()=>submit('','skip')}><kbd><ArrowRight/></kbd>跳过</button>
      </>}
    </div>
  </div>
}
