import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {RotateCw,Volume2} from 'lucide-react'
import {event} from './core.js'
import {cue} from './audio.js'
import {tasks} from './tasks.js'
import {savedEntry} from './dictionary.js'
import {presenters} from './Exercises.jsx'
import {Modal} from './Panels.jsx'

const task=tasks.spell,Spelling=presenters.spell

// A single-word check records the attempt without starting or replacing a book session.
export function WordCheck({word,player,prefs,speak,append,close}){
  const input=useRef(),locked=useRef(false)
  const [typed,setTyped]=useState('')
  const [answer,setAnswer]=useState(null)
  const focus=()=>input.current?.focus({preventScroll:true})
  useLayoutEffect(focus,[])
  function finish(value){
    if(locked.current)return
    locked.current=true
    const result=event('answer',{mode:task.id,version:task.version,group:'dictionary',run:crypto.randomUUID(),
      word:word.id,kind:value?'submitted':'reveal',...task.assess(word,value),...savedEntry(word)})
    setAnswer(result)
    append([result])
    if(result.ok)player.reward(prefs.volume,1)
    else cue('miss',prefs.volume,player.status==='playing')
  }
  function change(raw){
    if(locked.current)return
    const value=task.clean(word,raw,typed)
    if(value===typed)return
    setTyped(value)
    if(value===task.prepare(word))finish(value)
    else cue(value.length<typed.length?'delete':task.prepare(word).startsWith(value)?'key':'bad',prefs.volume,player.status==='playing')
  }
  useEffect(()=>{
    if(answer||typed.length!==task.prepare(word).length)return
    const timer=setTimeout(()=>finish(typed),700)
    return ()=>clearTimeout(timer)
  },[typed,answer,word.en])
  function keydown(e){
    if(e.nativeEvent.isComposing||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
    if(e.key!=='Enter'&&e.key!=='Tab')return
    e.preventDefault()
    if(!e.repeat){
      if(e.key==='Tab')speak()
      else if(answer)close()
      else finish(typed)
    }
  }
  function retry(){
    locked.current=false;setAnswer(null);setTyped('');focus();speak()
  }
  return <Modal title="单词听写" close={close}>
    <div className="word-check">
      <button className="link" onClick={()=>{focus();speak()}}><Volume2/>重听</button>
      <div className="check-field"><Spelling {...{word,typed,answer,input,change,keydown}}/></div>
      <div role="status">
        {answer?<><strong className={answer.ok?'right':'wrong'}>{answer.ok?'拼写正确':'已加入错词本'}</strong>
          <p>{word.spelling||word.en} · {word.zh}</p></>:<small>输入听到的单词</small>}
      </div>
      <PronunciationError status={player.status}/>
      <div className="actions">
        {answer?<button onClick={retry}><RotateCw/>再练一次</button>:<button onClick={close}>返回词典</button>}
        <button className="primary" onClick={()=>answer?close():finish(typed)}>{answer?'返回词典':typed?'检查拼写':'查看答案'}</button>
      </div>
    </div>
  </Modal>
}

export function PronunciationError({status}){
  if(!['unavailable','error','blocked'].includes(status))return null
  return <p role="status">{status==='unavailable'?'设备缺少对应的英语语音，可尝试另一种口音。':'发音暂时无法播放，请稍后再试。'}</p>
}
