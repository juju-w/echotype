import React,{useState} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,Volume2} from 'lucide-react'
import {alphabet,pageSize} from './dictionary-index.js'

const format=n=>n.toLocaleString('en-US')
function PageInput({page,pages,go}){
  const [value,setValue]=useState(String(page+1))
  function commit(){
    const num=Number(value)
    if(value&&Number.isInteger(num))go(Math.max(0,Math.min(num-1,pages-1)))
    setValue(String(page+1))
  }
  return <label className="index-page">
    <input aria-label="跳至页码" value={value} inputMode="numeric" maxLength={6}
      style={{width:Math.max(String(pages).length+1,3)+'ch'}}
      onChange={e=>setValue(e.target.value.replace(/\D/g,''))}
      onFocus={e=>e.target.select()} onBlur={commit}
      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
    / {pages}
  </label>
}

export function WordIndex({scope,scopes,changeScope,letters,letter,jump,query,results,page,go,selected,cursor,choose,play,resource}){
  const pages=Math.ceil(results.keys.length/pageSize)
  const count=results.keys.length
  const active=scopes.find(s=>s.id===scope)
  return <div className="lookup-results">
    {!query&&<>
      <label className="index-scope">
        <strong>{active.name}</strong><ChevronDown/><span>{format(active.count)} 词</span>
        <select value={scope} aria-label="浏览范围" onChange={e=>changeScope(e.target.value)}>
          {scopes.map(s=><option key={s.id} value={s.id}>{s.name} · {format(s.count)}</option>)}
        </select>
      </label>
      <div className="index-letters" role="group" aria-label="按首字母浏览">
        {alphabet.map(l=><button key={l} aria-pressed={letter===l}
          disabled={scope!=='all'&&!letters[l].length} onClick={()=>jump(l)}>{l.toUpperCase()}</button>)}
      </div>
    </>}
    <div className="index-pager">
      <span aria-live="polite">{query?'搜索结果':letter.toUpperCase()} · {!count&&resource.pending?'…':format(count)}</span>
      {pages>1&&<>
        <button disabled={!page} aria-label="上一页" onClick={()=>go(page-1)}><ChevronLeft/></button>
        <PageInput key={page+'-'+pages} {...{page,pages,go}}/>
        <button disabled={page===pages-1} aria-label="下一页" onClick={()=>go(page+1)}><ChevronRight/></button>
      </>}
    </div>
    {resource.error&&<button className="link" onClick={resource.retry}>词典加载失败，点击重试</button>}
    {!count&&!resource.error&&<p role="status">{resource.pending?'正在查词…':'未找到匹配的词条。试试英文原形或更短的关键词。'}</p>}
    {results.keys.slice(page*pageSize,(page+1)*pageSize).map((key,i)=>{
      const position=page*pageSize+i,w=results.at(position)
      const active=selected===key
      return <div key={key} id={'match-'+position} className={'match'+(active?' selected':'')+(cursor===position?' focused':'')}>
        <button className="match-word" aria-current={active?'true':undefined} onClick={()=>choose(w)}>
          <strong lang="en">{w.en}</strong><small>{w.zh}</small>
        </button>
        <button aria-label={'重听 '+w.en} onClick={()=>play(w)}><Volume2/></button>
      </div>
    })}
  </div>
}
