import {accents} from './voices.js'
import React,{useState} from 'react'
import {Shelves,categoryFor} from './Shelves.jsx'
import {ArrowRight,BookOpen,ChevronDown,ChevronRight,Headphones,Volume2,LibraryBig,Plus} from 'lucide-react'
import './home.css'

const covers={listening:Headphones,cet4:BookOpen,atlas:LibraryBig}

export function Home({progress,prefs,update,start,choose,onImport,onNotebook,markedCount}){
  const {book,group,count,total,complete,advanced,books,resume,review}=progress
  const [shelf,select]=useState(()=>categoryFor(book))
  const title=complete?'所有分组已完成':(count||resume)?'继续上次的听写':advanced?'开始下一组听写':'开始今天的听写'
  return <main className="home-page">
    <section className="home-intro">
      <div className="home-copy">
        <h1>{title}</h1>
        <div className="home-selection">
          <button onClick={()=>choose()}>{book.name}</button>
          <span aria-hidden="true">/</span>
          <button onClick={()=>choose(book,group.kind)}>{review?'错词复习':group.name}<ChevronDown/></button>
        </div>
        <div className="home-progress">
          <div role="progressbar" aria-label="本组已练习" aria-valuemin={0} aria-valuenow={count} aria-valuemax={total}>
            <span style={{width:count/total*100+'%'}}/>
          </div>
          <span>{count} / {total}</span>
        </div>
        <div className="home-actions">
          <button className="start" onClick={()=>complete?choose(book,group.kind):start(group)}>
            {complete?'选择分组':(count||resume)?'继续练习':'开始听写'}<ArrowRight/>
          </button>
          <label className="home-accent">
            <Volume2/>{prefs.accent==='auto'?'口音':accents[prefs.accent]}<ChevronDown/>
            <select aria-label="口音" value={prefs.accent} onChange={e=>update({accent:e.target.value})}>
              {Object.entries(accents).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>
      <img className="cassette" src={window.ECHO_CASSETTE||'./cassette.webp'} alt="" width="1635" height="962" draggable="false"/>
    </section>
    <section className="home-shelf" aria-labelledby="shelf-title">
      <div className="between"><h2 id="shelf-title">我的词库</h2><div className="shelf-actions">{markedCount>0&&<button className="link" onClick={onNotebook}>复习错词 · {markedCount}</button>}<button className="link import-book" onClick={onImport}><Plus/>导入词库</button></div></div>
      <Shelves books={books} active={shelf} select={select}>{b=>{
        const Icon=covers[b.id]||BookOpen
        return <button key={b.id} className="book-row" onClick={()=>choose(b,b.id===book.id?group.kind:'mix')}>
          <span className={'cover '+b.id}><Icon/></span>
          <span className="book-text"><strong>{b.name}</strong><small>{b.ids.length} 词条 · {b.mix.length} 组</small></span>
          <span className="book-count" title="已练过的不同练习词数">{b.practised} / {b.practiceCount}</span>
          <ChevronRight/>
        </button>
      }}</Shelves>
    </section>
  </main>
}
