// iPadOS can present the desktop Safari user agent.
export const isAppleMobile=nav=>/iPhone|iPod|iPad/.test(nav.userAgent)||
  (nav.platform==='MacIntel'&&nav.maxTouchPoints>1)

// Activate the same media element during the gesture that starts dictation.
// 10ms of unsigned 8-bit PCM silence, once only. Never loop in the background.
const silence='data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='
export function mediaOutput(nav,makeAudio=()=>new Audio()){
  const mobile=isAppleMobile(nav)
  let media,previous
  function activate(){
    if(!mobile)return
    // Set the category before creating AudioContext, including for earcons.
    try{
      const session=nav.audioSession
      if(session&&session.type!=='playback'){
        previous=session.type
        session.type='playback'
      }
    }catch{} // Older WebKit still has native HTML media playback.
    if(!media){
      media=makeAudio()
      media.src=silence
      media.play().catch(()=>{})
    }
  }
  function release(){
    if(previous===undefined)return
    try{if(nav.audioSession.type==='playback')nav.audioSession.type=previous}catch{}
    previous=undefined
  }
  return {mobile,activate,release,element:()=>media??=makeAudio()}
}
