// iPadOS can present the desktop Safari user agent.
export const isAppleMobile=nav=>nav.standalone===true||/iPhone|iPod|iPad/.test(nav.userAgent)||
  (nav.platform==='MacIntel'&&nav.maxTouchPoints>1)

// Activate the same media element during the gesture that starts dictation.
// 10ms of unsigned 8-bit PCM silence, once only. Never loop in the background.
const silence='data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='
export function mediaOutput(nav,makeAudio=()=>new Audio()){
  const mobile=isAppleMobile(nav)
  let media,repair
  function select(type){
    try{
      const session=nav.audioSession
      if(!session)return false
      session.type=type
      return true
    }catch{return false}
  }
  // Establish the category at startup. Changing it doesn't start any audio.
  if(mobile)select('playback')

  // WebKit can report "playback" while the system still routes audio as
  // ambient. Force two distinct transitions on separate tasks, even if the
  // reported type looks right. https://bugs.webkit.org/show_bug.cgi?id=323104
  function reconnect(){
    if(!mobile||repair)return repair
    if(!select('ambient')){
      select('playback')
      return
    }
    repair=new Promise(resolve=>setTimeout(()=>{
      select('playback')
      repair=null
      resolve()
    },0))
    return repair
  }
  function activate(){
    if(!mobile)return
    if(!media){
      media=makeAudio()
      media.src=silence
      media.play().catch(()=>{})
    }
  }
  return {mobile,activate,reconnect,ready:()=>repair,element:()=>media??=makeAudio()}
}
