import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight,Mail,RefreshCw} from 'lucide-react'
import {auth} from './sync.js'

export function EmailLogin({progress,after,close,legacy}){
  const {account,connect,disconnect,status,sync}=progress
  const [email,address]=useState(account?.email||'')
  const [otp,setOtp]=useState('')
  const [sent,setSent]=useState(false)
  const [pending,setPending]=useState(false)
  const [lastSend,setLastSend]=useState(null)
  const [now,tick]=useState(Date.now)
  const [message,notify]=useState('')
  const codeField=useRef()
  const recipient=email.trim().toLowerCase()
  const seconds=lastSend?.recipient===recipient?Math.max(0,Math.ceil((lastSend.retryAt-now)/1000)):0
  const cooling=seconds>0
  const reauth=status==='请重新验证邮箱'
  useEffect(()=>{
    if(!cooling)return
    const timer=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[cooling])
  useEffect(()=>{if(sent&&!pending)codeField.current?.select()},[sent,pending])
  async function run(action){
    if(pending)return
    setPending(true);notify('')
    try{await action()}
    catch(e){notify(e.name==='Error'?e.message:'暂时未能同步，请联网后重试。')}
    finally{setPending(false)}
  }
  const send=()=>run(async()=>{
    if(cooling)return
    const result=await auth('send',{email:recipient})
    if(!result.sent)throw Error('当前无法发送验证码。')
    setSent(true);setOtp('');tick(Date.now());setLastSend({recipient,retryAt:Date.now()+60000})
  })
  const verify=()=>run(async()=>{
    await connect(otp,false,recipient)
    after();close()
  })
  const logout=()=>run(async()=>{
    if(status!=='已同步'&&!confirm('尚有进度可能未同步。退出前建议先在设置中导出备份。确定退出吗？'))return
    await disconnect();after();close()
  })
  if(account&&!reauth)return <>
    <p className="signed-email"><Mail/>{account.email}</p>
    <p role="status">{message||status}</p>
    <div className="actions">
      <button className="primary" disabled={pending||status==='同步中'} onClick={sync}><RefreshCw/>立即同步</button>
      <button disabled={pending} onClick={logout}>退出登录</button>
    </div>
  </>
  return <form className="email-login" onSubmit={e=>{e.preventDefault();sent?verify():send()}}>
    <p>{sent?'验证码已发至 '+recipient+'，10 分钟内有效。':reauth?'登录已过期。请重新验证邮箱，本机进度会保留。':'首次验证后自动注册。当前访客进度和错词会合并到账号。'}</p>
    {sent?<label className="label">邮箱验证码
      <input ref={codeField} value={otp} required readOnly={pending} inputMode="numeric" pattern="[0-9]{6}"
        autoComplete="one-time-code" placeholder="6 位数字" onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))}/>
    </label>:<label className="label">邮箱
      <input value={email} type="email" required readOnly={!!account||pending} maxLength={254} autoComplete="email" autoCapitalize="none"
        spellCheck={false} placeholder="name@example.com" onChange={e=>address(e.target.value)}/>
    </label>}
    <div className="actions">
      <button className="primary" type="submit" disabled={pending||(sent?otp.length!==6:!email.trim()||cooling)}>
        {pending?'请稍候…':sent?'登录并同步':cooling?seconds+' 秒后可发送':'获取验证码'}<ArrowRight/>
      </button>
      {sent&&<button type="button" disabled={pending||cooling} onClick={send}>{cooling?seconds+' 秒后重发':'重新发送'}</button>}
    </div>
    {message&&<p role="alert">{message}</p>}
    {!sent&&<small>验证码由 Resend 发送。请使用自己的邮箱。</small>}
    {account?<button className="link" type="button" disabled={pending} onClick={logout}>退出登录</button>:
      <button className="link" type="button" disabled={pending} onClick={sent?()=>{setSent(false);notify('')}:legacy}>
        {sent?'更换邮箱':'使用同步码登录'}
      </button>}
  </form>
}
