import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,Bookmark,Headphones,Search,Volume2} from 'lucide-react'
import {dictionaryPart,dictionaryMatches,lookup,normalizeTerm} from './dictionary.js'
import {markKey} from './core.js'
import {voiceCandidates} from './voices.js'
import {AtlasCredit} from './Credits.jsx'
import {WordCheck,PronunciationError} from './WordCheck.jsx'
import './dictionary.css'

const empty={},examples=['library','department','accommodation','reservation','postcode']
const initial=s=>/^[a-z]/.test(s)?s[0]:''
const returnTo={practice:'练习',notebook:'错词本'}
const accentName={gb:'英',us:'美'}

function usePart(key,delay=0){
  const [loaded,setLoaded]=useState(null)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(!key)return
    let live=true
    const timer=setTimeout(()=>dictionaryPart(key)
      .then(data=>{if(live)setLoaded({key,data})})
      .catch(()=>{if(live)setLoaded({key,error:true})}),delay)
    return ()=>{live=false;clearTimeout(timer)}
  },[key,delay,attempt])
  const current=loaded?.key===key?loaded:null
  return {data:current?.data||empty,pending:!!key&&!current,error:current?.error,
    retry:()=>{setLoaded(null);retry(n=>n+1)}}
}

export function Dictionary({term,entry,from,catalog,player,prefs,marks,toggle,select,append}){
  const search=useRef(),intent=useRef(0)
  const [query,setQuery]=useState('')
  const [editing,edit]=useState(false)
  const [cursor,highlight]=useState(-1)
  const words=useMemo(()=>Object.values(catalog.entries),[catalog])
  const index=useMemo(()=>{
    const map=new Map()
    for(const word of words){
      const k=normalizeTerm(word.en)
      if(!map.has(k))map.set(k,word)
    }
    return map
  },[words])
  const selected=normalizeTerm(term)||examples[0]
  const requested=catalog.entries[entry]
  const local=requested&&normalizeTerm(requested.en)===selected?requested:index.get(selected)
  const extended=usePart(local?'':initial(selected))
  const word=local||lookup(extended.data,selected)
  const q=normalizeTerm(query)
  const part=usePart(initial(q),130)
  const results=useMemo(()=>q?dictionaryMatches(words,q,part.data):examples.map(s=>index.get(s)).filter(Boolean),[words,index,q,part.data])
  const play=(w,accent=prefs.accent)=>player.play(w,voiceCandidates(w,accent),prefs.speed)
  useEffect(()=>{
    const shortcut=e=>{
      if(e.key!=='/'||e.metaKey||e.altKey||e.ctrlKey||e.isComposing||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select'))return
      e.preventDefault();search.current.focus();search.current.select()
    }
    window.addEventListener('keydown',shortcut)
    return ()=>{intent.current++;window.removeEventListener('keydown',shortcut)}
  },[])
  function dismiss(){
    intent.current++;edit(false);highlight(-1);search.current.blur()
  }
  function choose(w){
    if(!w)return
    player.clear();dismiss();select(w)
  }
  async function keydown(e){
    if(e.nativeEvent.isComposing)return
    if(e.key==='Escape'){e.preventDefault();dismiss()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      const next=Math.max(0,Math.min(results.length-1,cursor+(e.key==='ArrowDown'?1:-1)))
      highlight(next)
      document.getElementById('match-'+next)?.scrollIntoView({block:'nearest'})
    }
    if(e.key==='Enter'){
      e.preventDefault()
      if(cursor>=0||!part.pending||index.has(q)){choose(results[cursor]||results[0]);return}
      // Fast Enter should prefer an exact dictionary hit over a partial book match.
      const token=++intent.current
      const data=await dictionaryPart(initial(q)).catch(()=>empty)
      if(token===intent.current)choose(dictionaryMatches(words,q,data)[0])
    }
  }
  return <main className={'dictionary'+(editing?' searching':'')}>
    <aside aria-label="词典搜索">
      {returnTo[from]&&<button className="lookup-back link" onClick={()=>history.back()}><ArrowLeft/>返回{returnTo[from]}</button>}
      <div className="lookup-bar">
        <label className="search-line"><Search/>
          <input type="search" ref={search} placeholder="搜单词、词组或中文" aria-label="查词" value={query} maxLength={200}
            autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
            onFocus={()=>edit(true)} onChange={e=>{intent.current++;highlight(-1);setQuery(e.target.value)}} onKeyDown={keydown}/>
          {!query&&<kbd>/</kbd>}
        </label>
        {editing&&<button className="cancel-search link" onClick={dismiss}>取消</button>}
      </div>
      <div className="lookup-results">
        <h2>{q?'搜索结果':'推荐查阅'}</h2>
        {results.map((w,i)=>{
          const active=selected===normalizeTerm(w.en)
          return <div key={w.en} id={'match-'+i} className={'match'+(active?' selected':'')+(i===cursor?' focused':'')}>
            <button className="match-word" aria-current={active?'true':undefined} onClick={()=>choose(w)}>
              <strong lang="en">{w.en}</strong><small>{w.zh}</small>
            </button>
            <button aria-label={'重听 '+w.en} onClick={()=>play(w)}><Volume2/></button>
          </div>
        })}
        {part.error?<button className="link" onClick={part.retry}>扩展词典加载失败，点击重试</button>:
          !results.length&&<p role="status">{part.pending?'正在查词…':'未找到匹配的词条。试试英文原形或更短的关键词。'}</p>}
        {editing&&<div className="search-playback"><PronunciationError status={player.status}/></div>}
      </div>
    </aside>
    {word?<Entry key={word.id||word.en} {...{word,player,prefs,append}} saved={!!marks.get(markKey('spell',word.id))?.active}
      toggle={()=>toggle(word)} speak={accent=>play(word,accent)}/>:
      <article><p role="status">{extended.pending?'正在查词…':extended.error?'扩展词典加载失败。':'未找到这个词条，请重新搜索。'}</p>
        {extended.error&&<button className="link" onClick={extended.retry}>重新加载</button>}</article>}
  </main>
}

function Entry({word,player,prefs,append,saved,toggle,speak}){
  const [check,practice]=useState(false)
  const illustrated=word.voice.gb==='Word Atlas'&&word.en!=='March'
  const part=usePart(illustrated?'atlas-'+word.pack:initial(normalizeTerm(word.en)))
  const atlas=illustrated?part.data[word.en]:null
  const extra=!illustrated&&lookup(part.data,word.en)
  const ipa=extra?.phonetic||word.phonetic
  const short=word.en.split(' ').reduce((n,s)=>Math.max(n,s.length),0)
  const close=()=>{player.clear();practice(false)}
  return <article aria-label={word.en}>
    <div className={'entry-hero'+(atlas||illustrated&&part.pending?' with-art':'')}>
      <div className="entry-sound">
        <h1 lang="en" style={{'--chars':Math.max(short,7)}}>{word.en}</h1>
        {Object.entries(accentName).map(([a,label])=>
          <button key={a} onClick={()=>speak(a)} aria-label={'播放'+label+'音 '+word.en}>
            <Volume2/><b>{label}{!word[a]&&'音'}</b>{word[a]&&<span>{word[a]}</span>}
          </button>)}
      </div>
      {atlas?<img alt={word.en+' 词义插图'} width="256" height="256" src={atlas.image}/>:illustrated&&part.pending?<div className="art-space"/>:null}
      {word.id&&<div className="entry-actions">
        <button className="start" onClick={()=>{speak();practice(true)}}><Headphones/>听写这个词</button>
        <button onClick={toggle} aria-label={saved?'移出错词本':'加入错词本'} aria-pressed={saved}>
          <Bookmark fill={saved?'currentColor':'none'}/>{saved?'已加入错词本':'加入错词本'}
        </button>
      </div>}
    </div>
    {!word.gb&&!word.us&&ipa&&<p>参考音标 /{ipa}/</p>}
    {word.pack==null&&<p className="device-note">发音使用设备上的英语语音</p>}
    <PronunciationError status={player.status}/>
    {part.error&&<button className="link" onClick={part.retry}>扩展内容加载失败，点击重试</button>}
    <section><h2>释义</h2>
      {atlas?<>{!atlas.senses.some(s=>s.zh.includes(word.zh))&&<Sense pos={word.pos} zh={word.zh} label="词库"/>}
        {atlas.senses.map((s,i)=><Sense key={i} {...s}/>)}</>:
        <Definitions word={word} extra={extra}/>}
    </section>
    {atlas&&<Reading atlas={atlas} en={word.en}/>}
    {extra&&<div className="entry-credit">扩展词典来自 <a href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noreferrer">ECDICT</a> · MIT</div>}
    {check&&<WordCheck {...{word,player,prefs,append,speak,close}}/>}
  </article>
}

function Definitions({word,extra}){
  const gloss=word.pos?word.pos+' '+word.zh:word.zh
  const list=Array.from(new Set([gloss,...(extra?.senses||[]).filter(s=>s!==word.zh)]))
  return list.map((s,i)=>{
    const match=s.match(/^([a-z]{1,7}\.)\s*(.+)$/i)
    return <Sense key={i} pos={match?.[1]} zh={match?.[2]||s}/>
  })
}

function Sense({pos,zh,en,label}){
  return <div className="sense">{pos&&<i>{pos}</i>}<div>{zh}{label&&<small> · {label}</small>}
    {en&&<p lang="en">{en}</p>}</div></div>
}

function Example({sentence,en}){
  const escaped=en.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
  const start=sentence.en.search(new RegExp('\\b'+escaped+'\\b','i'))
  return <div className="sentence"><div lang="en">
    {start<0?sentence.en:<>{sentence.en.slice(0,start)}<mark>{sentence.en.slice(start,start+en.length)}</mark>{sentence.en.slice(start+en.length)}</>}
  </div><p>{sentence.zh}</p></div>
}

function Reading({atlas,en}){
  return <>
    {!!atlas.ex.length&&<section><h2>双语例句</h2>
      {atlas.ex.map((sentence,i)=><Example key={i} {...{sentence,en}}/>)}
    </section>}
    {!!atlas.col.length&&<section><h2>常用搭配</h2>
      {atlas.col.map((s,i)=>{
        const [phrase,zh]=s.split('｜')
        return <div className="collocation" key={i}><strong lang="en">{phrase}</strong><span>{zh}</span></div>
      })}
    </section>}
    {atlas.tip&&<section><h2>学习提示</h2><p>{atlas.tip}</p></section>}
    <div className="entry-credit"><AtlasCredit/></div>
  </>
}
