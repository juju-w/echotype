import React from 'react'

const atlas='https://github.com/designfuchen/word-atlas'
const license=atlas+'/blob/c54bb96e427c369169a9c92c592d170c97951506/CONTENT_LICENSE.md'

export function AtlasCredit({full=false,audio=true}){
  return <>鸣谢 <a href={atlas} target="_blank" rel="noreferrer">词光 · Word Atlas</a>
    {full?<span> 提供雅思综合词表、部分音标、分级与释义，7,297 个词条的英美合成发音，以及 7,298 个词条的插图、双语释义、例句、常用搭配与学习提示。VocaTape 对数据做了筛选、校订、重排和分包，插图沿用原缩略图。原始内容由 AI 生成，未经逐条人工审校。</span>:<span> 提供插图、释义、例句、搭配和提示{audio?'，并提供英美发音':''}。内容经筛选和重排。</span>}
    <br/><a href={license} target="_blank" rel="noreferrer">Word Atlas contributors</a> — <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
  </>
}
