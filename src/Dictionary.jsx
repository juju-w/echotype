import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,Bookmark,Headphones,Search,Volume2,ChevronLeft,ChevronRight,List} from 'lucide-react'
import {dictionaryPart,searchIndex,lookup,normalizeTerm,referencePart,referencePair} from './dictionary.js'
import {dictionaryScopes,defaultScope,directory,alphabet,letterIndex,initial,hasIllustration,adjacentLetter,pageSize} from './dictionary-index.js'
import {WordIndex} from './WordIndex.jsx'
import {markKey} from './core.js'
import {voiceCandidates} from './voices.js'
import {warmExtended} from './audio.js'
import {AtlasCredit} from './Credits.jsx'
import {WordCheck,PronunciationError} from './WordCheck.jsx'
import './dictionary.css'

const empty={}
const pendingIndex={keys:[],at:()=>undefined}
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
  const [pageOverride,setPage]=useState(null)
  const [issue,warn]=useState('')
  const words=useMemo(()=>Object.values(catalog.entries),[catalog])
  const index=useMemo(()=>{
    const map=new Map()
    for(const word of words){
      const k=normalizeTerm(word.en)
      if(!map.has(k))map.set(k,word)
    }
    for(const word of words){
      if(word.spelling&&!map.has(word.spelling))map.set(word.spelling,word)
    }
    return map
  },[words])
  const selected=normalizeTerm(term)||'library'
  const requested=catalog.entries[entry]
  const local=requested&&normalizeTerm(requested.en)===selected?requested:index.get(selected)
  const extended=usePart(local?'':initial(selected))
  const word=local||lookup(extended.data,selected)
  const play=(w,accent=prefs.accent)=>player.play(w,voiceCandidates(w,accent),prefs.speed)

  const scopes=useMemo(()=>dictionaryScopes(catalog),[catalog])
  const [choice,change]=useState(()=>defaultScope(catalog,local))
  const scope=scopes.some(s=>s.id===choice)?choice:'all'
  const dir=useMemo(()=>directory(catalog,scope),[catalog,scope])
  const [focusLetter,setLetter]=useState('')
  const letter=focusLetter||initial(selected)||'a'
  const q=normalizeTerm(query)
  const part=usePart(q?initial(q):scope==='all'?letter:'',q?130:0)
  const results=useMemo(()=>{
    if(q)return searchIndex(words,q,part.data)
    // Avoid briefly showing the smaller built-in count and wrong neighbours.
    if(scope==='all'&&part.pending)return pendingIndex
    return letterIndex(dir,letter,scope==='all'?part.data:null)
  },[words,q,part.data,part.pending,scope,dir,letter])
  const position=useMemo(()=>results.keys.indexOf(selected),[results,selected])
  const pages=Math.ceil(results.keys.length/pageSize)
  const page=Math.min(Math.max(0,pages-1),pageOverride??(q?0:Math.floor(Math.max(0,position)/pageSize)))
  const go=n=>{setPage(n);highlight(-1)}
  function clearQuery(){
    setQuery('');highlight(-1);setPage(null);setLetter('');warn('')
  }
  function dismiss(){
    intent.current++;edit(false);highlight(-1);search.current.blur()
  }
  function choose(w){
    if(!w)return
    player.clear();dismiss();warn('')
    if(q){
      // On a phone the results list is hidden after selection. Use the A–Z
      // neighbours there, and for a single hit on any screen.
      if(!dir.byTerm.has(normalizeTerm(w.en)))change(defaultScope(catalog,w))
      if(results.keys.length===1||window.matchMedia('(max-width: 759px)').matches)clearQuery()
    }else setLetter('')
    select(w)
  }
  function changeScope(id){
    intent.current++
    clearQuery();change(id)
    const next=directory(catalog,id)
    if(id==='all'&&local?.custom&&!local.id.startsWith('lex:')&&!next.byTerm.has(selected)){
      player.clear();select(next.byTerm.get(next.letters[letter][0]||next.letters.a[0]))
    }else if(id!=='all'&&!next.byTerm.has(selected)){
      const target=next.letters[letter]?.length?letter:alphabet.find(l=>next.letters[l].length)
      if(target){player.clear();select(next.byTerm.get(next.letters[target][0]))}
    }
  }
  // Selecting a letter jumps to its first word. Mobile keeps the list open
  // until the learner taps a word. Crossing a boundary fetches only one shard.
  async function jump(l,last=false,closeList=false){
    if(!l)return
    const ticket=++intent.current
    clearQuery();setLetter(l)
    try{
      const data=scope==='all'?await dictionaryPart(l):null
      if(intent.current!==ticket)return
      const list=letterIndex(dir,l,data)
      const hit=list.at(last?list.keys.length-1:0)
      if(!hit)return
      if(closeList)dismiss()
      player.clear();select(hit)
    }catch{if(ticket===intent.current)warn('请联网后重试，或切换到内置词库。')}
  }
  function neighbor(direction){
    if(position<0)return
    const within=results.at(position+direction)
    const other=!q&&adjacentLetter(dir.letters,letter,direction)
    if(within)return ()=>{
      setPage(Math.floor((position+direction)/pageSize))
      choose(within)
    }
    if(other)return ()=>jump(other,direction===-1,true)
  }
  const prev=neighbor(-1),next=neighbor(1)
  useEffect(()=>{
    const shortcut=e=>{
      if(e.key!=='/'||e.metaKey||e.altKey||e.ctrlKey||e.isComposing||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select'))return
      e.preventDefault();search.current.focus();search.current.select()
    }
    window.addEventListener('keydown',shortcut)
    return ()=>{intent.current++;window.removeEventListener('keydown',shortcut)}
  },[])
  async function keydown(e){
    if(e.nativeEvent.isComposing)return
    if(e.key==='Escape'){e.preventDefault();clearQuery();dismiss()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      const start=cursor<0?page*pageSize-1:cursor
      const next=Math.max(0,Math.min(results.keys.length-1,start+(e.key==='ArrowDown'?1:-1)))
      highlight(next);setPage(Math.floor(next/pageSize))
      requestAnimationFrame(()=>document.getElementById('match-'+next)?.scrollIntoView({block:'nearest'}))
    }
    if(e.key==='Enter'){
      e.preventDefault()
      if(cursor>=0||!q||!part.pending||index.has(q)){choose(results.at(cursor>=0?cursor:page*pageSize));return}
      const token=++intent.current
      const data=await dictionaryPart(initial(q)).catch(()=>empty)
      if(token===intent.current)choose(searchIndex(words,q,data).at(0))
    }
  }
  return <main className={'dictionary'+(editing?' searching':'')}>
    <aside aria-label="词典搜索">
      {returnTo[from]&&<button className="lookup-back link" onClick={()=>history.back()}><ArrowLeft/>返回{returnTo[from]}</button>}
      <div className="lookup-bar">
        <label className="search-line"><Search/>
          <input type="search" ref={search} placeholder="搜单词、词组或中文" aria-label="查词" value={query} maxLength={200}
            autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
            onFocus={()=>edit(true)} onChange={e=>{intent.current++;clearQuery();setQuery(e.target.value);edit(true)}} onKeyDown={keydown}/>
          {!query&&<kbd>/</kbd>}
        </label>
        {editing&&<button className="cancel-search link" onClick={()=>{clearQuery();dismiss()}}>取消</button>}
      </div>
      <WordIndex {...{scope,scopes,changeScope,letter,jump,results,page,go,selected,cursor,choose,play}} query={q} resource={part} letters={dir.letters}/>
      {editing&&<div className="search-playback"><PronunciationError status={player.status}/></div>}
    </aside>
    <div className="dictionary-body">
      <div className="entry-paging">
        <button className="open-index" onClick={()=>{clearQuery();edit(true)}}><List/>A–Z 词目</button>
        {q?<button className="reset-index" onClick={clearQuery}><List/>返回词目</button>:
          <span>{scopes.find(s=>s.id===scope).name} · {letter.toUpperCase()}</span>}
        <button aria-label="上一词" disabled={!prev} onClick={prev}><ChevronLeft/>上一词</button>
        <button aria-label="下一词" disabled={!next} onClick={next}>下一词<ChevronRight/></button>
      </div>
      {issue&&<p role="status">{issue}</p>}
      {word?<Entry key={word.id||word.en} {...{word,player,prefs,append}} saved={!!marks.get(markKey('spell',word.id))?.active}
        toggle={()=>toggle(word)} speak={accent=>play(word,accent)}/>:
        <article><p role="status">{extended.pending?'正在查词…':extended.error?'扩展词典加载失败。':'未找到这个词条，请重新搜索。'}</p>
          {extended.error&&<button className="link" onClick={extended.retry}>重新加载</button>}</article>}
    </div>
  </main>
}

function Entry({word,player,prefs,append,saved,toggle,speak}){
  const [check,practice]=useState(false)
  useEffect(()=>{
    if(word.pack!=null)return
    const timer=setTimeout(()=>warmExtended(word.en,prefs.accent==='us'?'us':'gb'),180)
    return ()=>clearTimeout(timer)
  },[word.en,word.pack,prefs.accent])
  const illustrated=hasIllustration(word)
  const month=word.atlas&&word.en==='March'
  const part=usePart(word.pack==null?initial(normalizeTerm(word.en)):(word.atlas?'atlas-':'extra-')+word.pack)
  const picture=usePart(!word.atlas&&illustrated?'art-'+word.pack:'')
  const reading=word.pack!=null?part.data[word.en]:null
  const senses=reading?.month?.senses||reading?.senses
  const showGloss=senses&&(word.custom||word.atlas)&&!senses.some(s=>s.zh.includes(word.zh))
  const ownArt=reading&&picture.data[word.id]
  const art=!month&&(reading?.image||ownArt?.image)
  const waiting=word.atlas?!month&&part.pending:picture.pending||illustrated&&part.pending
  const meaning=ownArt&&senses?.[ownArt.sense-1]?.zh
  const extra=word.pack==null&&lookup(part.data,word.en)
  const ipa=extra?.phonetic||word.phonetic
  const referenceKey=referencePart(word,extra)
  const refs=usePart(referenceKey)
  const generated=referenceKey&&referencePair(refs.data,extra.en)
  const phonetics=generated||word
  const title=(!word.atlas&&reading?.display)||word.en
  const detailed=!word.atlas&&senses?.every(s=>s.ex?.length&&s.col?.length)
  const short=title.split(' ').reduce((n,s)=>Math.max(n,s.length),0)
  const close=()=>{player.clear();practice(false)}
  return <article aria-label={word.en}>
    <div className={'entry-hero'+(art||waiting?' with-art':'')}>
      <div className="entry-sound">
        <h1 lang="en" style={{'--chars':Math.max(short,7)}}>{title}</h1>
        {title.toLowerCase()!==word.en.toLowerCase()&&<small>词表原写法 <span lang="en">{word.en}</span></small>}
        {Object.entries(accentName).map(([a,label])=>
          <button key={a} onClick={()=>speak(a)} aria-label={'播放'+label+'音 '+word.en}>
            <Volume2/><b>{label}{!phonetics[a]&&'音'}</b>{phonetics[a]&&<span>{phonetics[a]}</span>}
          </button>)}
        {generated&&<small className="reference-note">{generated.composed?'按组成词自动生成，实际连读和重音可能不同':'英美音标由工具自动生成，仅供参考'}</small>}
        {refs.error&&<button className="link" onClick={refs.retry}>参考音标加载失败，点击重试</button>}
      </div>
      {art?<img alt={meaning?title+' · '+meaning:word.en+' 词义插图'} width="256" height="256" src={art}/>:waiting?<div className="art-space"/>:null}
      {word.practice==='reference'?<p className="device-note">仅供查阅 · 不加入新的随机听写</p>:word.id&&<div className="entry-actions">
        <button className="start" onClick={()=>{speak();practice(true)}}><Headphones/>听写这个词</button>
        <button onClick={toggle} aria-label={saved?'移出错词本':'加入错词本'} aria-pressed={saved}>
          <Bookmark fill={saved?'currentColor':'none'}/>{saved?'已加入错词本':'加入错词本'}
        </button>
      </div>}
    </div>
    {!word.gb&&!word.us&&ipa&&<p>参考音标 /{ipa}/</p>}
    {word.pack==null&&player.actual?.word.en===word.en&&player.actual.voice.source==='系统语音'&&
      <p className="device-note">本次使用设备上的英语语音</p>}
    <PronunciationError status={player.status}/>
    {part.error&&<button className="link" onClick={part.retry}>扩展内容加载失败，点击重试</button>}
    {picture.error&&<button className="link" onClick={picture.retry}>插图加载失败，点击重试</button>}
    <section><h2>释义</h2>
      {reading?<>{showGloss&&<Sense pos={word.pos} zh={word.zh} label="词库"/>}
        {reading.headword==='cheque/check'&&<p className="variant">英 cheque · 美 check</p>}
        {senses.map((s,i)=><Sense key={word.id+'-'+i} {...s} headword={title} sourceWord={word.en} expanded={i===0} detailed={detailed}
          label={ownArt?.sense>1&&ownArt.sense===i+1?'图示':undefined}/>)}</>:
        <Definitions word={word} extra={extra}/>}
    </section>
    {reading?.month&&<>
      <Reading reading={reading.month} en={word.en} hideCredit/>
      <section className="other-sense"><img width="110" height="110" src={reading.image} alt="march 行进"/><h3 lang="en">march</h3>
        {reading.senses.map((s,i)=><Sense key={i} {...s}/>)}
      </section>
    </>}
    {reading&&<Reading reading={reading} en={word.en} detailed={detailed} fromAtlas={word.atlas} audio={word.voice.gb==='Word Atlas'}/>}
    {word.pack!=null&&!word.atlas&&<MoreDefinitions word={word}/>}
    {extra&&<div className="entry-credit">基础释义来自 <a href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noreferrer">ECDICT</a> · MIT
      {generated?.composed?<> · <a href="https://github.com/juju-w/vocatape/blob/main/SOURCES.md" target="_blank" rel="noreferrer">组合音标来源与校对说明</a></>:generated&&<> · 参考音标由 <a href="https://github.com/espeak-ng/espeak-ng" target="_blank" rel="noreferrer">eSpeak NG</a> 生成，使用 <a href="https://github.com/cmusphinx/cmudict" target="_blank" rel="noreferrer">CMUdict</a> 辅助筛选</>}
    </div>}
    {check&&<WordCheck {...{word,player,prefs,append,speak,close}}/>}
  </article>
}

function MoreDefinitions({word}){
  const [open,set]=useState(false)
  const part=usePart(open?initial(normalizeTerm(word.en)):'')
  const extra=lookup(part.data,word.en)
  return <details className="more-definitions" onToggle={e=>set(e.target.open)}>
    <summary>查看 ECDICT 释义</summary>
    {extra?<Definitions word={extra} extra={extra}/>:part.error?<button className="link" onClick={part.retry}>重新加载</button>:
      <p>{part.pending?'正在查词…':'暂无其他释义。'}</p>}
  </details>
}

function Definitions({word,extra}){
  const gloss=word.pos?word.pos+' '+word.zh:word.zh
  const list=Array.from(new Set([gloss,...(extra?.senses||[]).filter(s=>s!==word.zh)]))
  return list.map((s,i)=>{
    const match=s.match(/^([a-z]{1,7}\.)\s*(.+)$/i)
    return <Sense key={i} pos={match?.[1]} zh={match?.[2]||s}/>
  })
}

function Sense({pos,zh,en,label,display,headword,sourceWord,detailed,expanded,ex,col}){
  return <div className="sense">{pos&&<i>{pos}</i>}<div>
    {detailed&&display&&display!==headword&&<strong lang="en" className="sense-title">{display}</strong>}
    {zh}{label&&<small> · {label}</small>}
    {en&&<p lang="en">{en}</p>}
    {detailed&&<details className="sense-usage" open={expanded}>
      <summary>例句与搭配</summary>
      {ex.map((sentence,i)=><Example key={i} sentence={sentence} en={sourceWord}/>)}
      <Collocations items={col}/>
    </details>}
  </div></div>
}

function Example({sentence,en}){
  const term=sentence.form||en
  const escaped=term.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
  const hit=new RegExp('(^|[^a-z])'+escaped+'(?![a-z])','i').exec(sentence.en)
  const start=hit?hit.index+hit[1].length:-1
  return <div className="sentence"><div lang="en">
    {start<0?sentence.en:<>{sentence.en.slice(0,start)}<mark>{sentence.en.slice(start,start+term.length)}</mark>{sentence.en.slice(start+term.length)}</>}
  </div><p>{sentence.zh}</p></div>
}

function Collocations({items}){
  return items.map((s,i)=>{
    const [phrase,zh]=s.split('｜')
    return <div className="collocation" key={i}><strong lang="en">{phrase}</strong><span>{zh}</span></div>
  })
}

function Reading({reading,en,fromAtlas,audio,detailed,hideCredit}){
  return <>
    {!detailed&&!!reading.ex.length&&<section><h2>双语例句</h2>
      {reading.ex.map((sentence,i)=><Example key={i} {...{sentence,en}}/>)}
    </section>}
    {!detailed&&!!reading.col.length&&<section><h2>常用搭配</h2>
      <Collocations items={reading.col}/>
    </section>}
    {reading.tip&&<section><h2>学习提示</h2><p>{reading.tip}</p></section>}
    {!hideCredit&&<div className="entry-credit">{fromAtlas?<AtlasCredit audio={audio}/>:<>VocaTape 自编词典 · AI 辅助编写与复核，未经逐条人工审定。</>}</div>}
  </>
}
