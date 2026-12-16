import {accents,isRecording,voiceLabel} from './voices.js'
import React,{useLayoutEffect,useRef,useState,useEffect} from 'react'
import {Bookmark,Check,Zap,CircleX,Timer,ArrowRight,RotateCw,BookOpen,ChevronDown,ChevronLeft,Volume2,FileSearch,PauseCircle,PlayCircle} from 'lucide-react'
import {align,difference,feedbackSeconds} from './tasks.js'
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

export function Sound({word,prefs,play,change,status,humanOnly,currentVoice}){
  return <div className={'sound '+status}>
    <button aria-label="播放单词" aria-keyshortcuts="Tab" title="重听 (Tab)" className="speaker" onClick={play}><Volume2/></button>
    <label title={(humanOnly?'真人专练':accents[prefs.accent])+' · '+currentVoice.source}>
      <span>{accents[currentVoice.accent]}</span>
      <small className={'voice-kind'+(currentVoice.human?' recorded':'')}>{voiceLabel(currentVoice.source)}</small><ChevronDown/>
      <select aria-label="口音" value={humanOnly?currentVoice.accent:prefs.accent} onChange={e=>change({accent:e.target.value})}>
        {!humanOnly&&<><option value="auto">Atlas 优先</option><option value="human">真人优先</option></>}
        {['gb','us'].map(a=><option key={a} value={a} disabled={humanOnly&&!isRecording(word,a)}>
          {accents[a]} · {voiceLabel(word.voice[a])}
        </option>)}
      </select>
    </label>
    <i className="divider"/>
    <label><span>{prefs.speed.toFixed(1)}×</span><ChevronDown/>
      <select aria-label="语速" value={prefs.speed} onChange={e=>change({speed:Number(e.target.value)})}>
        {[.8,1,1.2].map(n=><option key={n} value={n}>{n.toFixed(1)}×</option>)}
      </select>
    </label>
    {['error','blocked'].includes(status)&&<button className="retry" onClick={play}>{status==='blocked'?'轻触播放':'音频不可用，点击重试'}</button>}
  </div>
}

function Spelling({word,answer,input,typed,change,keydown}){
  const field=useRef(null),composing=useRef(false)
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
  const target=word.en.toLowerCase()
  const chars=Array.from(target)
  const count=chars.length
  const available=width||600
  const wrap=available/count<15.5&&target.includes(' ')
  const units=wrap?Math.max(...target.split(' ').map(w=>w.length)):count
  // Short words have room for wider slots. Keep the token edges fixed while typing.
  const pitch=count<=8?.72:.66
  const scale=Math.min(available/(units*(pitch+.01)),available<600?44:102)
  const aligned=answer?align(target,typed):null
  const simpleOmission=aligned&&aligned.actual.length===0&&aligned.expected.length>0
  let offset=0
  return <div ref={field} className={'typing'+(wrap?' wrap':'')+(answer?.ok?' solved':'')} style={{'--scale':scale+'px'}}>
    <input ref={input} lang="en" type="text" aria-label="输入听到的单词" autoCapitalize="off" inputMode="text" enterKeyHint="next"
      autoComplete="off" autoCorrect="off" spellCheck={false} value={draft??typed} maxLength={count}
      onCompositionStart={()=>{composing.current=true;setDraft(typed)}}
      onCompositionEnd={e=>{composing.current=false;setDraft(null);change(e.currentTarget.value)}}
      onChange={e=>composing.current?setDraft(e.target.value):change(e.target.value)}
      onSelect={e=>{const el=e.currentTarget;if(!composing.current&&el.selectionStart!==typed.length)el.setSelectionRange(typed.length,typed.length)}}
      onKeyDown={keydown}/>
    {target.split(' ').map((part,k)=>{
      const start=offset
      offset+=part.length+1
      return <span className="token" key={k} aria-hidden="true" style={{'--word-width':part.length*pitch+'em'}}>{[...(k?' ':'')+part].map((ch,j)=>{
        const i=start+j-Number(k>0)
        const source=simpleOmission?aligned.slots[i]:i
        const v=typed[source]
        const bad=v&&(aligned?aligned.actual.includes(source):v!==ch)
        const state=v?bad?'wrong':'right':answer?'missing':i===typed.length?'current':''
        // Fit only visible glyphs. Empty underlines must not hint at the answer.
        const glyph=v===' '?(bad?'␣':''):v===ch?word.en[i]:v
        const shape=ch===' '?' space':!glyph?'':/[mwMW]/.test(glyph)?' wide':
          /[ilj']/.test(glyph)?' slim':/[frt-]/.test(glyph)?' narrow':''
        return <span key={i} className={'cell '+state+shape} style={answer?.ok?{'--beat':Math.round(190*i/count)+'ms'}:undefined}>
          <span>{glyph}</span>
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

function Result({answer,word,accent,marked,toggle}){
  const errors=answer.ok?[]:difference(word.en,answer.response).expected
  const result=answer.kind==='skip'?'已跳过':answer.kind==='reveal'?'已看答案':'拼写错误'
  return <div className="feedback" role="status">
    <div className="outcome">
      {answer.ok?<Success streak={answer.streak}/>:<>
        <strong className="wrong"><CircleX/>{result}</strong>
        <i className="divider"/>
        <strong className="correct-word" aria-label={word.en}>
          {Array.from(word.en).map((c,i)=>errors.includes(i)?<span key={i} className="right">{c}</span>:c)}
        </strong>
      </>}
    </div>
    <div className="definition">
      {word[accent]&&<><span className="ipa">{word[accent]}</span><i className="divider"/></>}
      <strong>{word.pos} {word.zh}</strong>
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
export function Feedback({answer,word,prefs,marked,toggle,play,submit,next,hold}){
  return <div className="below">
    {answer&&<Result {...{answer,word,marked,toggle}} accent={prefs.accent}/>}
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
