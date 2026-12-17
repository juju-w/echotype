import {useEffect,useRef,useState} from 'react'
import {decode,union} from './core.js'
import {synchronize,newCode,storageKey,enabled,forget,auth} from './sync.js'

export function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
export function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
const guest='echo:guest:1'
const owner=account=>account?.key||guest
let db
function transact(key,write,rows=[]){
  if(!db)db=new Promise((resolve,reject)=>{
    const req=indexedDB.open('echo-learning-v2',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('events').createIndex('byUser','key')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  return db.then(database=>new Promise((resolve,reject)=>{
    const tx=database.transaction('events',write?'readwrite':'readonly')
    const table=tx.objectStore('events')
    let req
    if(write){
      for(const e of rows)table.put({key,e},[key,e.id])
    }else req=table.index('byUser').getAll(key)
    tx.oncomplete=()=>resolve(req?.result.map(x=>x.e))
    tx.onabort=()=>reject(tx.error)
  }))
}
async function persist(key,events){
  if(!events.length)return
  // A refresh can tear down an in-flight IDB transaction. Keep each commit's
  // own short journal until the transaction has finished, even across tabs.
  const slot=key+':pending:'+events[0].id
  const journaled=save(slot,events)
  try{await transact(key,true,events)}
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
  const stored=await transact(key,false).catch(()=>[])
  const old=read(key,null)
  const v1=old&&!read(key+':imported',false)?decode(old,catalog):[]
  if(v1.length){await persist(key,v1);save(key+':imported',true)}
  return decode({v:2,events:union(stored,fallback,v1,...pending)},catalog)
}
const savedAccount=()=>enabled?read('echo:account',null):null
export function useProgress(catalog){
  const [account,setAccount]=useState(savedAccount)
  const [events,setEvents]=useState(null)
  const active=useRef(account),latest=useRef([]),busy=useRef(false)
  const [status,setStatus]=useState(account?'等待同步':'本机保存')
  const [localError,warn]=useState('')
  const channel=useRef()
  async function append(rows,broadcast=true){
    const ids=new Set(latest.current.map(e=>e.id))
    const incoming=rows.filter(e=>!ids.has(e.id))
    if(!incoming.length)return
    const key=owner(active.current)
    latest.current=union(latest.current,incoming)
    setEvents(latest.current)
    if(broadcast)channel.current?.postMessage({key,rows:incoming})
    try{await persist(key,incoming)}
    catch{warn('本机保存失败，请立即导出备份。')}
  }
  function change(user,rows){
    active.current=user;latest.current=rows
    setAccount(user);setEvents(rows)
    if(!save('echo:account',user))warn('登录状态无法保存，请在设置中导出备份。')
  }
  async function connect(input,create,email){
    if(busy.current)throw Error('正在同步，请稍后再试。')
    busy.current=true
    try{
      const identity=email?await auth('verify',{email,code:input}):null
      if(email&&(!identity?.account||!identity.code))throw Error('邮箱登录暂不可用。')
      if(active.current?.account&&active.current.account!==identity?.account)throw Error('账号不一致，请先退出当前账号。')
      const code=identity?.code||(create?newCode():input.toLowerCase().replace(/[\s-]/g,''))
      const key=await storageKey(code)
      const local=union(await load(key,catalog),latest.current)
      let merged,status
      try{
        merged=await synchronize(code,local,catalog,create,identity?.account)
        status='已同步'
      }catch(e){
        // A verified one-time code has already been consumed. Keep the account
        // and retry the encrypted transfer when connectivity returns.
        if(!identity)throw e
        merged=local
        status=e.message==='请重新验证邮箱'?e.message:'等待同步'
      }
      await persist(key,merged)
      change({...identity,code,key},union(merged,latest.current))
      setStatus(status)
    }finally{busy.current=false}
  }
  async function disconnect(){
    if(active.current?.account)await auth('logout',{})
    forget()
    change(null,await load(guest,catalog))
    setStatus('本机保存')
  }
  async function sync(){
    const user=active.current
    if(!user||busy.current||!enabled||status==='请重新验证邮箱')return
    if(navigator.onLine===false){setStatus('等待同步');return}
    busy.current=true;setStatus('同步中')
    try{
      const merged=await synchronize(user.code,latest.current,catalog,false,user.account)
      if(active.current!==user)return
      await append(merged)
      setStatus('已同步')
    }catch(e){if(active.current===user)setStatus(e.message==='请重新验证邮箱'?e.message:'等待同步')}
    finally{busy.current=false}
  }
  useEffect(()=>{
    let live=true
    if('BroadcastChannel' in window){
      channel.current=new BroadcastChannel('echo:events:2')
      channel.current.onmessage=({data})=>{if(data.key===owner(active.current))append(data.rows,false)}
    }
    load(owner(active.current),catalog).then(rows=>{
      if(!live)return
      latest.current=union(rows,latest.current);setEvents(latest.current)
    }).catch(()=>warn('读取失败，旧记录已保留。请用原版本导出备份。'))
    return ()=>{live=false;channel.current?.close()}
  },[])
  useEffect(()=>{
    if(!account||events===null||status==='请重新验证邮箱')return
    const timer=setTimeout(sync,600)
    const visible=()=>{if(!document.hidden)sync()}
    const interval=setInterval(visible,30000)
    window.addEventListener('online',visible)
    document.addEventListener('visibilitychange',visible)
    return ()=>{
      clearTimeout(timer);clearInterval(interval)
      window.removeEventListener('online',visible)
      document.removeEventListener('visibilitychange',visible)
    }
  },[events,account,status==='请重新验证邮箱'])
  return {events,append,account,connect,disconnect,sync,status,localError}
}
