import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../vite.config.js'
import credits from '../src/recordings.json' with {type:'json'}
import {fileURLToPath} from 'node:url'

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
