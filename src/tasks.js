import {shuffle} from './catalog.js'

// A task owns its prompt, accepted response, assessment and review details.
// The interface and the progress log use the same stable subject and skill ids.
const norm = s => s.trim().toLowerCase().replace(/\s+/g,' ')
export const advanceDelay = {correct:3, correction:7}
export function feedbackSeconds(answer){
  return answer.ok||answer.kind==='skip'?advanceDelay.correct:advanceDelay.correction
}
export function align(goal, typed) {
  const a=norm(goal), b=norm(typed)
  const d=Array.from({length:a.length+1},(_,i)=>[i])
  for(let j=1;j<=b.length;j++)d[0][j]=j
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]))
  const expected=[], actual=[], slots=Array(a.length).fill(null)
  let i=a.length,j=b.length
  while(i||j){
    if(i&&j&&d[i][j]===d[i-1][j-1]+Number(a[i-1]!==b[j-1])){
      --i;--j
      slots[i]=j
      if(a[i]!==b[j]){expected.push(i);actual.push(j)}
    }else if(i&&d[i][j]===d[i-1][j]+1)expected.push(--i)
    else actual.push(--j)
  }
  return {expected,actual,slots}
}
export function difference(goal,typed){
  const {expected,actual}=align(goal,typed)
  return {expected,actual}
}

const spell={
  id:'spell',name:'听音拼写',version:1,
  prepare:word=>word.en.toLowerCase(),
  clean:(word,input)=>input.toLowerCase().replace(/[^a-z. '\-]/g,'').slice(0,word.en.length),
  assess:(word,input)=>({ok:norm(input)===norm(word.en),response:input}),
  describe:event=>event.response
}
export const tasks={spell}

export function makePlan(catalog,group,mode,run='base',random=false){
  if(!Object.hasOwn(tasks,mode))throw Error('暂不支持此练习')
  if(!group.ids.every(id=>Object.hasOwn(catalog.entries,id)))throw Error('词库中有未识别的词条')
  const order=random?shuffle(group.ids,run):[...group.ids]
  return {group:group.id,mode,run,version:tasks[mode].version,order}
}
