import {seriesFor} from './catalog.js'
import {practiceGroup} from './tasks.js'
import {markKey,sessionKey} from './core.js'

// A group measures the current run. The book measures distinct words practised
// across all runs and scenes, so starting a new round never resets coverage.
export function homeProgress(catalog,view){
  const last=view.sessions.get(view.current)
  const mode=last?.plan.mode||'spell'
  const current=catalog.groups[last?.plan.group||view.first||catalog.first]
  const book=catalog.books.find(b=>b.id===current.book)
  const series=seriesFor(book,current.kind)
  const state=g=>{
    const session=view.sessions.get(sessionKey(mode,g.id))
    return {group:g,count:session?.done.size||0,total:session?.plan.order.length||practiceGroup(catalog,g).ids.length}
  }
  const following=[...series.slice(current.n-1),...series.slice(0,current.n-1)]
  const next=following.map(state).find(s=>s.count<s.total)
  const books=catalog.books.map(b=>{
    const ids=b.ids.filter(id=>catalog.entries[id]?.practice!=='reference')
    return {...b,practiceCount:ids.length,practised:ids.filter(id=>view.skill.has(markKey(mode,id))).length}
  })
  return {book,books,mode,...(next||state(current)),complete:!next,advanced:!!next&&next.group!==current}
}
