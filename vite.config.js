import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'

function audioVersions(){
  const hashes=[]
  for(const file of readdirSync('public')){
    const m=/^audio-(\d+)\.json$/.exec(file)
    if(m)hashes[Number(m[1])]=createHash('sha256').update(readFileSync('public/'+file)).digest('hex').slice(0,16)
  }
  return hashes
}

export default {
  base:'./',
  define:{__PACK_HASHES__:JSON.stringify(audioVersions())},
  build:{modulePreload:false,chunkSizeWarningLimit:2200}
}
