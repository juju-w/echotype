// Reassemble the same standalone HTML as the local build. Validate each part
// so an interrupted download or a release change never produces a mixed file.
export const packSeparator=');</script><script>window.ECHO_AUDIO.push('
export async function offlineFile(report,signal){
  const response=await fetch('./offline.json',{signal})
  if(!response.ok)throw Error()
  const {start,parts,end,size}=await response.json()
  let cursor=0,bytes=0
  const items=[['offline-start.txt',start],...parts.map((sha,i)=>['audio-'+i+'.json',sha]),['offline-end.txt',end]]
  const chunks=[]
  async function worker(){
    while(cursor<items.length){
      const i=cursor++
      const [url,sha]=items[i]
      const res=await fetch('./'+url,{signal})
      if(!res.ok)throw Error()
      const buffer=await res.arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',buffer)
      if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==sha)throw Error()
      chunks[i]=new Blob([buffer])
      bytes+=buffer.byteLength
      report(Math.round(bytes/size*100))
    }
  }
  await Promise.all(Array.from({length:5},worker))
  const ordered=[chunks[0]]
  for(const [i,part] of chunks.slice(1,-1).entries()){
    if(i)ordered.push(packSeparator)
    ordered.push(part)
  }
  ordered.push(chunks.at(-1))
  const file=new Blob(ordered,{type:'text/html;charset=utf-8'})
  if(file.size!==size)throw Error()
  return file
}
