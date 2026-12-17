// Standalone, read-only verification. This script never contacts a model.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {parseBooks} from '../src/catalog.js'
import {hasIllustration} from '../src/dictionary-index.js'
import {normalizeTerm} from '../src/dictionary.js'

const root=new URL('../',import.meta.url)
const read=name=>readFileSync(new URL(name,root),'utf8')
const hash=text=>createHash('sha256').update(text).digest('hex')
const rows=raw=>raw.trimEnd().split('\n').map(line=>JSON.parse(line))
const han=/\p{Script=Han}/u
const matches=(en,form)=>new RegExp('(^|[^a-z])'+form.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')+'(?![a-z])','i').test(en)
const digest=r=>hash(JSON.stringify([r.headword,r.display,r.tip,r.senses.map(s=>[
  s.display||'',s.pos,s.zh,s.en,...s.ex.flatMap(e=>[e.en,e.zh]),...s.col
])]))

export function loadDictionary(){
  const catalog=parseBooks(read('src/books.txt'))
  const pending=new Map(Object.values(catalog.entries).filter(w=>!hasIllustration(w)).map(w=>[w.id,w]))
  const all=[], terms=new Set(), issued={en:new Map(),zh:new Map()}
  function validate(r,variants){
    const w=pending.get(r.id), word=r.headword, key=normalizeTerm(word)
    assert.ok(w&&w.pack===r.pack&&w.en===word&&!terms.has(key),word)
    assert.equal(w.practice,r.practice,word)
    pending.delete(r.id)
    terms.add(key)
    assert.ok(r.senses.length&&r.display&&han.test(r.tip)&&!/[<>]/.test(JSON.stringify(r)),word)
    const forms=[word,...(Object.hasOwn(variants,word)?variants[word]:[])].map(s=>s.toLowerCase())
    const sentences=new Set()
    for(const [i,s] of r.senses.entries()){
      assert.ok(/[a-z]/i.test(s.pos)&&han.test(s.zh)&&!han.test(s.en)&&/[a-z]/i.test(s.en),word)
      assert.equal(s.ex.length,i?1:2,word)
      assert.equal(s.col.length,i?1:3,word)
      for(const e of s.ex){
        const term=e.form||word
        assert.ok(matches(e.en,term)&&han.test(e.zh)&&!han.test(e.en),word)
        assert.ok(forms.includes(term.toLowerCase()),word)
        assert.ok(!sentences.has(normalizeTerm(e.en)),word)
        sentences.add(normalizeTerm(e.en))
        for(const lang of ['en','zh']){
          const text=normalizeTerm(e[lang])
          assert.ok(!issued[lang].has(text),word+' repeats '+issued[lang].get(text))
          issued[lang].set(text,word)
        }
      }
      for(const text of s.col){
        const [a,b,...rest]=text.split('｜')
        assert.ok(a&&han.test(b)&&!rest.length&&!han.test(a),word)
        assert.ok(forms.some(f=>matches(a,f)),word+' '+text)
      }
    }
    all.push(r)
  }
  const raw=read('data/vocatape/entries.jsonl')
  const manifest=JSON.parse(read('data/vocatape/manifest.json'))
  assert.equal(manifest.formatVersion,1)
  assert.equal(hash(raw),manifest.sha256,'VocaTape dictionary checksum')
  const entries=rows(raw)
  assert.equal(entries.length,manifest.entries)
  let cursor=0
  for(const {first,last,verifiedTextSha256,senses} of manifest.batches){
    assert.equal(first,cursor+1)
    assert.ok(Number.isInteger(last)&&last>=first&&last<=entries.length)
    const batch=entries.slice(cursor,last)
    assert.equal(hash(JSON.stringify(batch.map(digest))),verifiedTextSha256,'reviewed text '+first+'–'+last)
    assert.equal(batch.reduce((num,r)=>num+r.senses.length,0),senses)
    for(const r of batch)validate(r,manifest.variants)
    cursor=last
  }
  assert.equal(cursor,entries.length)
  assert.equal(pending.size,0,'Uncovered non-Atlas terms')
  const senses=all.flatMap(r=>r.senses)
  assert.equal(senses.length,manifest.senses)
  assert.equal(issued.en.size,manifest.examples)
  assert.equal(senses.reduce((n,s)=>n+s.col.length,0),manifest.collocations)
  assert.equal(all.filter(r=>r.senses.length>1).length,manifest.multipleSenses)
  return {all,pending}
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const {all,pending}=loadDictionary()
  console.log({verified:all.length,missing:pending.size})
}
