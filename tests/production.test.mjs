import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../vite.config.js'
import credits from '../src/recordings.json' with {type:'json'}
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import pkg from '../package.json' with {type:'json'}

test('browser and installed app use the same name as offline downloads',()=>{
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const manifest=JSON.parse(read('../public/manifest.webmanifest'))
  assert.ok(pkg.productName)
  assert.equal(manifest.short_name,pkg.productName)
  assert.ok(manifest.name.startsWith(pkg.productName+' '))
  assert.ok(read('../index.html').includes('<title>'+pkg.productName+' · '))
})

test('credit trimming preserves every headword, accent and author in production',()=>{
  const plugin=config.plugins.find(p=>p.name==='recording-credits')
  const result=JSON.parse(plugin.load(fileURLToPath(new URL('../src/recordings.json',import.meta.url))))
  assert.ok(result.dialect)
  assert.deepEqual(Object.keys(result),Object.keys(credits))
  for(const [word,pair] of Object.entries(credits)){
    assert.deepEqual(Object.keys(result[word]),Object.keys(pair))
    for(const [accent,{author,license,source}] of Object.entries(pair))
      assert.deepEqual(result[word][accent],{author,license,source})
  }
})
