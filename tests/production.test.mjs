import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../vite.config.js'
import credits from '../src/recordings.json' with {type:'json'}
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import pkg from '../package.json' with {type:'json'}

test('browser and installed app use the same name as offline downloads',()=>{
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const manifest=JSON.parse(read('../public/manifest.webmanifest'))
  assert.ok(pkg.productName)
  assert.equal(manifest.short_name,pkg.productName)
  assert.ok(manifest.name.startsWith(pkg.productName+' '))
  assert.ok(read('../index.html').includes('<title>'+pkg.productName+' · '))
})

test('home screen icons keep the five bars proportional, opaque and clear of the rounded corners',async()=>{
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const html=read('../index.html')
  assert.match(html,/<link rel="apple-touch-icon" sizes="180x180" href="\.\/apple-touch-icon\.png"/)
  const {icons}=JSON.parse(read('../public/manifest.webmanifest'))
  assert.deepEqual(icons.map(i=>i.sizes),['192x192','512x512'])
  const [,width,height]=read('../public/wave.svg').match(/viewBox="\S+ \S+ (\d+) (\d+)"/)
  for(const icon of [{src:'apple-touch-icon.png',sizes:'180x180'},...icons]){
    const file=fileURLToPath(new URL('../public/'+icon.src,import.meta.url))
    const {data,info}=await sharp(file).raw().toBuffer({resolveWithObject:true})
    const n=info.width
    assert.equal(n,info.height)
    assert.equal(icon.sizes,n+'x'+n)
    assert.equal(info.channels,3)
    const ink=new Set()
    let top=n,bottom=0
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=3*(y*n+x)
      if(Math.min(x,y,n-1-x,n-1-y)<n*.14)assert.equal(data[i]+data[i+1]+data[i+2],765)
      if(data[i+1]<180){ink.add(x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
    }
    const left=Math.min(...ink),right=Math.max(...ink)
    assert.equal([...ink].filter(x=>!ink.has(x-1)).length,5)
    assert.ok(Math.abs(left+right+1-n)<=1&&Math.abs(top+bottom+1-n)<=1)
    assert.ok(Math.abs((right-left+1)/(bottom-top+1)-width/height)<.02)
    assert.ok(Math.abs((right-left+1)/n-.7)<.02)
  }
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
