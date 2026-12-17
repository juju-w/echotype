import {readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'

// Home screens supply their own corner mask. Render the unchanged navigation
// mark at its native aspect ratio inside a white square with 15% side margins.
const dir=new URL('../public/',import.meta.url)
const mark=readFileSync(new URL('wave.svg',dir),'base64')
const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',dir),'utf8'))
const artboard=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" width="2048" height="2048">
  <image x="15" y="15" width="70" height="70" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/svg+xml;base64,${mark}"/>
</svg>`)
const targets=[{src:'apple-touch-icon.png',sizes:'180x180'},...manifest.icons]
for(const {src,sizes} of targets){
  const size=Number(sizes.split('x')[0])
  const png=await sharp(artboard).resize(size,size).flatten({background:'#fff'}).png().toBuffer()
  writeFileSync(new URL(src,dir),png)
}
