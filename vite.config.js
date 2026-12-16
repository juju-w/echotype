import {readFileSync} from 'node:fs'

// Keep provenance digests in the audited build inputs. Browsers only need
// the credit, licence and Commons link, including in the standalone edition.
export default {
  base:'./',
  plugins:[{
    name:'recording-credits',
    enforce:'pre',
    load(id){
      if(!id.endsWith('/src/recordings.json'))return
      const data=JSON.parse(readFileSync(id,'utf8'))
      // Filter fields only inside individual credits. "dialect" is also a word.
      for(const pair of Object.values(data))for(const credit of Object.values(pair)){
        for(const key of Object.keys(credit))
          if(!['author','license','source'].includes(key))delete credit[key]
      }
      return JSON.stringify(data)
    }
  }],
  build:{modulePreload:false,chunkSizeWarningLimit:2200}
}
