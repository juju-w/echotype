import {useEffect,useRef,useState} from 'react'
import {decode,union} from './core.js'
import {createSync,storageKey,enabled,auth} from './sync.js'

export function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
export function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
const guest='echo:guest:1'
const owner=account=>account?.key||guest
let db
function transact(key,rows,checkpoint){
  if(!db)db=new Promise((resolve,reject)=>{
    const req=indexedDB.open('echo-learning-v2',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('events').createIndex('byUser','key')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  return db.then(database=>new Promise((resolve,reject)=>{
    const tx=database.transaction('events',rows?'readwrite':'readonly')
    const table=tx.objectStore('events')
    // The cursor at [key] has no "key" property, so old byUser readers see
    // only [key,id] events. No DB upgrade or lock on other tabs is required.
    const meta=table.get([key])
    let records
    if(rows){
      try{
        for(const e of rows)table.put({key,e,synced:!!checkpoint},[key,e.id])
        if(checkpoint)meta.onsuccess=()=>{
          const prev=meta.result
          if(!prev||prev.cursor<checkpoint.cursor||
            (prev.cursor===checkpoint.cursor&&prev.snapshotCount<=checkpoint.snapshotCount)){
            table.put(checkpoint,[key])
          }
        }
      }catch(e){tx.abort();reject(e)}
    }else records=table.index('byUser').getAll(key)
    tx.oncomplete=()=>resolve({rows:records?.result,meta:meta.result})
    tx.onabort=()=>reject(tx.error)
  }))
}
async function persist(key,events){
  if(!events.length)return
  // A refresh can tear down an in-flight IDB transaction. Keep each commit's
  // own short journal until the transaction has finished, even across tabs.
  const slot=key+':pending:'+events[0].id
  const journaled=save(slot,events)
  try{await transact(key,events)}
  catch{
    if(!save(key+':local-v2',union(read(key+':local-v2',[]),events)))throw Error('浏览器存储空间不足')
  }
  if(journaled)localStorage.removeItem(slot)
}
async function load(key,catalog){
  const fallback=read(key+':local-v2',[])
  let pending=[]
  try{pending=Object.keys(localStorage).filter(k=>k.startsWith(key+':pending:')).map(k=>read(k,[]))}catch{}
  for(const rows of pending)await persist(key,rows)
  const {rows,meta}=await transact(key).catch(()=>({rows:[]}))
  const old=read(key,null)
  const v1=old&&!read(key+':imported',false)?decode(old,catalog):[]
  if(v1.length){await persist(key,v1);save(key+':imported',true)}
  const events=decode({v:2,events:union(rows.map(x=>x.e),fallback,v1,...pending)},catalog)
  const confirmed=rows.filter(x=>x.synced).map(x=>x.e)
  if(!meta||!Number.isSafeInteger(meta.cursor)||meta.cursor<=0||meta.count!==confirmed.length)return {events}
  return {events,confirmed,cursor:meta.cursor,snapshotCount:meta.snapshotCount}
}
async function checkpoint(key,rows,meta){
  try{await transact(key,rows,meta)}
  catch{
    // Never write a standalone cursor if the associated records didn't commit.
    if(rows.length&&!save(key+':local-v2',union(read(key+':local-v2',[]),rows)))throw Error('本机保存失败')
  }
}
function savedAccount(){
  const user=enabled&&read('echo:account',null)
  return user?.account&&user.code&&user.key?user:null
}
export function useProgress(catalog){
  const [account,setAccount]=useState(savedAccount)
  const [events,setEvents]=useState(null)
  const active=useRef(account),latest=useRef([]),ids=useRef(new Set()),busy=useRef(false)
  const [status,setStatus]=useState(account?'等待同步':'本机保存')
  const [localError,warn]=useState('')
  const channel=useRef(),client=useRef()
  const expired=status==='请重新验证邮箱'
  function add(rows,broadcast){
    const incoming=rows.filter(e=>!ids.current.has(e.id))
    if(!incoming.length)return incoming
    for(const e of incoming)ids.current.add(e.id)
    latest.current=latest.current.concat(incoming)
    setEvents(latest.current)
    if(broadcast)channel.current?.postMessage({key:owner(active.current),rows:incoming})
    return incoming
  }
  async function append(rows,broadcast=true){
    const incoming=add(rows,broadcast)
    if(!incoming.length)return
    client.current?.queue(incoming)
    if(client.current)setStatus(s=>s==='请重新验证邮箱'?s:'等待同步')
    // Another tab already owns the write. Rewriting its row could clear an ACK.
    if(!broadcast)return
    try{await persist(owner(active.current),incoming)}
    catch{warn('本机保存失败，请立即导出备份。')}
  }
  function change(user,state,remember=true){
    active.current=user
    latest.current=state.events
    ids.current=new Set(state.events.map(e=>e.id))
    client.current=user?createSync(user,state,async(rows,meta)=>{
      await checkpoint(user.key,rows,meta)
      if(active.current===user)add(rows,true)
    }):null
    setAccount(user);setEvents(state.events)
    setStatus(user?'等待同步':'本机保存')
    if(remember&&!save('echo:account',user))warn('登录状态无法保存，请在设置中导出备份。')
  }
  async function connect(input,email){
    if(busy.current)throw Error('正在同步，请稍后再试。')
    busy.current=true
    try{
      const identity=await auth('verify',{email,code:input})
      if(!identity?.account||!identity.code)throw Error('邮箱登录暂不可用。')
      if(active.current&&active.current.account!==identity.account)throw Error('账号不一致，请先退出当前账号。')
      const key=await storageKey(identity.code)
      const state=await load(key,catalog)
      const stored=new Set(state.events.map(e=>e.id))
      const extra=latest.current.filter(e=>!stored.has(e.id))
      // Save the verified account before network sync. Pending guest answers
      // can then be retried even if the connection drops right after login.
      change({...identity,key},{...state,events:state.events.concat(extra)})
      try{await persist(key,extra)}
      catch{warn('本机保存失败，请立即导出备份。')}
    }finally{busy.current=false}
  }
  async function disconnect(){
    if(active.current)await auth('logout',{})
    change(null,await load(guest,catalog))
  }
  async function sync({poll=false}={}){
    const current=client.current
    if(!current||busy.current||expired)return
    if(navigator.onLine===false){setStatus('等待同步');return}
    busy.current=true;setStatus('同步中')
    try{
      await current.flush({poll})
      if(client.current!==current)return
      setStatus(current.dirty?'等待同步':'已同步')
      if(current.dirty)setTimeout(()=>{if(client.current===current&&current.dirty)sync()},600)
    }catch(e){
      if(client.current===current)setStatus(e.message==='请重新验证邮箱'?e.message:'等待同步')
    }finally{busy.current=false}
  }
  useEffect(()=>{
    let live=true
    if('BroadcastChannel' in window){
      channel.current=new BroadcastChannel('echo:events:2')
      channel.current.onmessage=({data})=>{if(data.key===owner(active.current))append(data.rows,false)}
    }
    load(owner(active.current),catalog).then(state=>{
      if(live)change(active.current,{...state,events:union(state.events,latest.current)},false)
    }).catch(()=>warn('读取失败，旧记录已保留。请用原版本导出备份。'))
    return ()=>{live=false;channel.current?.close()}
  },[])
  const ready=events!==null
  useEffect(()=>{
    if(!account||!ready||expired)return
    const visible=()=>{if(!document.hidden)sync()}
    const timer=setTimeout(visible,0)
    const interval=setInterval(()=>{if(!document.hidden)sync({poll:true})},30000)
    window.addEventListener('online',visible)
    document.addEventListener('visibilitychange',visible)
    return ()=>{
      clearTimeout(timer);clearInterval(interval)
      window.removeEventListener('online',visible)
      document.removeEventListener('visibilitychange',visible)
    }
  },[account,ready,expired])
  useEffect(()=>{
    if(!expired&&client.current?.dirty){
      const timer=setTimeout(()=>{if(client.current?.dirty)sync()},600)
      return ()=>clearTimeout(timer)
    }
  },[events,expired])
  return {events,append,account,connect,disconnect,sync,status,localError}
}
