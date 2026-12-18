import {packSeparator,dictionaryTag} from '../src/offline.js'
import {template as csvTemplate,prompt} from '../src/collections.js'
import fs from 'node:fs'
import pkg from '../package.json' with {type:'json'}
import {createHash} from 'node:crypto'
import {parseBooks} from '../src/catalog.js'
import recordings from '../src/recordings.json' with {type:'json'}

const retired=new Set(Object.values(recordings).flatMap(pair=>Object.values(pair).map(v=>v.sha256)))
const root='dist/'
fs.writeFileSync(root+'vocatape-template.csv','\ufeff'+csvTemplate)
fs.writeFileSync(root+'vocatape-prompt.txt',prompt)
const get=file=>fs.readFileSync(root+file,'utf8')
const sha=data=>createHash('sha256').update(data).digest('hex')
const html=get('index.html')
// A separate path bypasses pre-1.0.3 workers that serve a cached root for
// every query string. It shares the same origin, storage and asset paths.
fs.writeFileSync(root+'latest.html',html)
const packs=fs.readdirSync(root).filter(x=>/^audio-\d+\.json$/.test(x)).sort((a,b)=>parseInt(a.slice(6))-parseInt(b.slice(6)))
const {packs:groups,entries}=parseBooks(fs.readFileSync('src/books.txt','utf8'))
if(packs.length!==groups.length)throw Error('Missing audio packs')
const script=get(html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1])
const css=get(html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1])
const image=(name,type)=>'data:image/'+type+';base64,'+fs.readFileSync(root+name).toString('base64')
const template=html.replace(/<script[^>]+><\/script>/,'').replace(/<link [^>]+>/g,'')
  .replace('</head>',()=>'<style>'+css+'</style></head>')
const [before]=template.split('</body>')
const start=before+'<script>window.ECHO_CASSETTE="'+image('cassette.webp','webp')+'";window.ECHO_LOGO="'+image('wave.svg','svg+xml')+'";window.ECHO_AUDIO=[];window.ECHO_AUDIO.push('
const end=');</script><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>'
fs.writeFileSync(root+'offline-start.txt',start)
fs.writeFileSync(root+'offline-end.txt',end)
fs.mkdirSync('offline',{recursive:true})
const dest='offline/'+pkg.productName+'.html'
fs.writeFileSync(dest,start)
const parts=[]
fs.mkdirSync(root+'clips',{recursive:true})
for(const [i,file] of packs.entries()){
  const raw=fs.readFileSync(root+file)
  const pack=JSON.parse(raw)
  if(file!=='audio-'+i+'.json'||raw.includes('<')||Object.keys(pack).length!==groups[i].words.length)
    throw Error('Invalid audio package '+file)
  const digest=sha(raw)
  for(const w of groups[i].words){
    const payload=JSON.stringify(pack[w.en])
    fs.writeFileSync(root+'clips/'+digest.slice(0,16)+'-'+w.slot+'.json',payload)
  }
  for(const w of groups[i].words)for(const lang of ['us','gb']){
    const data=Buffer.from(pack[w.en]?.[lang]||'','base64')
    if(retired.has(sha(data)))throw Error('Retired recording: '+w.en+' '+lang)
    if(data.length<1024)throw Error(w.en+' '+lang)
  }
  if(i)fs.appendFileSync(dest,packSeparator)
  fs.appendFileSync(dest,raw)
  parts.push(digest)
}
fs.appendFileSync(dest,end)
const dictionary={}
const dictionaryFiles=[]
const readingPacks=fs.readdirSync(root+'dictionary').filter(f=>/^(?:atlas|extra|art)-\d+\.json$/.test(f)).sort().map(f=>f.slice(0,-5))
const letters=[...'abcdefghijklmnopqrstuvwxyz']
for(const letter of [...letters,...letters.map(l=>'ipa-'+l),...readingPacks]){
  const file='dictionary/'+letter+'.json'
  const raw=fs.readFileSync(root+file)
  if(raw.includes('<'))throw Error('Unsafe dictionary data')
  dictionary[letter]=sha(raw)
  dictionaryFiles.push(file)
  fs.appendFileSync(dest,dictionaryTag(letter))
  fs.appendFileSync(dest,raw)
  fs.appendFileSync(dest,'</script>')
}
fs.appendFileSync(dest,'</body></html>')
// A file URL can have its own storage. Keep existing local bookmarks usable
// without producing a duplicate artifact on a clean CI checkout.
const legacy='offline/EchoType.html'
if(dest!==legacy&&fs.existsSync(legacy))fs.copyFileSync(dest,legacy,fs.constants.COPYFILE_FICLONE)
const size=fs.statSync(dest).size
fs.writeFileSync(root+'offline.json',JSON.stringify({start:sha(start),end:sha(end),parts,dictionary,size}))
const icons=JSON.parse(get('manifest.webmanifest')).icons.map(icon=>icon.src.replace(/^\.\//,''))
const core=['index.html','manifest.webmanifest','apple-touch-icon.png',...icons,'wave.svg','cassette.webp','offline.json',...fs.readdirSync(root+'assets').map(x=>'assets/'+x)]
const sw=fs.readFileSync('scripts/sw.js','utf8')
const version=sha(sw+core.map(f=>sha(fs.readFileSync(root+f))).join('')).slice(0,14)
const assets=[...core,...packs,...dictionaryFiles,'offline-start.txt','offline-end.txt']
if(assets.length+Object.keys(entries).length+4>20000)throw Error('Too many static assets for Workers Free')
for(const name of assets)if(fs.statSync(root+name).size>25*1024*1024)throw Error('Asset exceeds Cloudflare limit: '+name)
const relative=s=>s==='index.html'?'./':'./'+s
// Preload the original 760 entries. Fetch the large extension only as needed.
const prefetch=[...core,...packs.slice(0,38)].map(relative)
fs.writeFileSync(root+'sw.js','const version='+JSON.stringify(version)+'\nconst preload='+JSON.stringify(prefetch)+'\nconst assets='+JSON.stringify(assets.map(relative))+'\n'+sw)
console.log('Offline '+version+' • '+Object.keys(entries).length+' entries • '+packs.length+' packs • '+(size/1048576).toFixed(2)+' MiB')
