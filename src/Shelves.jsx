import React from 'react'
const shelves=[
  ['雅思',['listening','atlas','ielts']],
  ['中小学',['primary','junior','senior']],
  ['四六级 · 专四八',['cet4','cet6','tem4','tem8']],
  ['PET · 牛津',['pet','oxford']]
]
export function categoryFor(book){
  if(book.custom)return shelves.length
  return shelves.findIndex(([,ids])=>ids.includes(book.id))
}
export function Shelves({books,active,select,children}){
  const custom=books.filter(b=>b.custom)
  const tabs=custom.length?[...shelves,['自建',custom.map(b=>b.id)]]:shelves
  const ids=tabs[active]?.[1]||shelves[0][1]
  const byId=new Map(books.map(b=>[b.id,b]))
  return <>
    <div className="shelf-tabs" role="group" aria-label="词库分类">
      {tabs.map(([label],i)=><button key={label} aria-pressed={i===active} onClick={()=>select(i)}>{label}</button>)}
    </div>
    <div className="shelf-list">{ids.map(id=>byId.get(id)).filter(Boolean).map(children)}</div>
  </>
}
