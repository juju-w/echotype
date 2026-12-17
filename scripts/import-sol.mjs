// Convert complete, verified sources to the same dictionary packs used on and offline.
import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadDictionary} from './verify-sol.mjs'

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
mkdirSync(folder,{recursive:true})
for(const [name,raw] of files)writeFileSync(resolve(folder,name),raw)
console.log({entries:all.length,packs:files.length,missing:pending.size,maxBytes:Math.max(...files.map(([,s])=>Buffer.byteLength(s)))})
