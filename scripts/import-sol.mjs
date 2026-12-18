// Convert complete, verified sources to the same dictionary packs used on and offline.
import assert from 'node:assert/strict'
import {mkdirSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadDictionary} from './verify-sol.mjs'
import {buildArt} from './dictionary-art.mjs'

const {all,pending}=loadDictionary()
const dest=fileURLToPath(new URL('../public/dictionary/',import.meta.url))
const preview=process.argv[2]==='--preview'&&process.argv[3]
const folder=preview?resolve(preview):resolve(dest)
assert.equal(pending.size,0)
const packs=new Map()
for(const {headword,display,pack,senses,tip} of all){
  if(!packs.has(pack))packs.set(pack,Object.create(null))
  const first=senses[0]
  // Retain the header fields consumed by earlier offline readers.
  packs.get(pack)[headword]={display,senses,ex:first.ex,col:first.col.slice(0,2),tip,source:'VocaTape'}
}
const files=[]
for(const [id,part] of packs){
  const raw=JSON.stringify(part)+'\n'
  assert.ok(!raw.includes('<')&&Buffer.byteLength(raw)<512*1024,'pack '+id)
  files.push(['extra-'+id+'.json',raw])
}
const art=await buildArt(all)
files.push(...art.packs)
mkdirSync(folder,{recursive:true})
if(!preview){
  const current=new Set(art.packs.map(([name])=>name))
  for(const old of readdirSync(folder)){
    if(/^art-\d+\.json$/.test(old)&&!current.has(old))unlinkSync(resolve(folder,old))
  }
  writeFileSync(new URL('../src/illustrated.json',import.meta.url),JSON.stringify(art.ids)+'\n')
}
for(const [name,raw] of files)writeFileSync(resolve(folder,name),raw)
console.log({entries:all.length,illustrations:art.ids.length,packs:files.length,missing:pending.size,maxBytes:Math.max(...files.map(([,s])=>Buffer.byteLength(s)))})
