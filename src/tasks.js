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

// A phrase's separators occupy display slots, never keystrokes. Insert a
// separator as soon as its preceding word is full, even before the next key.
function spacePhrase(goal,input){
  let value=input.toLowerCase().replace(/\s/g,'')
  for(let i=goal.indexOf(' ');i!==-1&&i<=value.length;i=goal.indexOf(' ',i+1)){
    value=value.slice(0,i)+' '+value.slice(i)
  }
  return value
}

// Some IMEs keep composing across prompts and insert separators as they
// recognise syllables. Apply only the change in Latin letters to this answer.
export function compositionEdit(typed,before,after){
  const letters=s=>s.toLowerCase().replace(/\s/g,'')
  const prev=letters(before),next=letters(after)
  if(prev===next||/[^a-z.'’-]/.test(next))return typed
  let i=0
  while(i<prev.length&&prev[i]===next[i])i++
  const current=letters(typed)
  return current.slice(0,Math.max(0,current.length-(prev.length-i)))+next.slice(i)
}

function spellingInput(word,input){
  const goal=word.spelling||word.en
  // Only a curated legacy spelling can have an optional hyphen, at its
  // original boundary. Keep all other hyphens significant.
  if(word.spelling||word.hyphenAt){
    const at=word.hyphenAt??word.en.indexOf('-')
    if(at>0&&input[at]==='-')input=input.slice(0,at)+input.slice(at+1)
  }
  return spacePhrase(goal,input)
}
const spell={
  id:'spell',name:'听音拼写',version:1,
  prepare:word=>(word.spelling||word.en).toLowerCase(),
  clean(word,input,previous=''){
    // Native Backspace first removes just the generated space. Remove the
    // preceding letter in the same edit so the caret can cross the boundary.
    if(previous.endsWith(' ')&&input===previous.slice(0,-1))input=input.slice(0,-1)
    const letters=input.replace(/[’‘]/g,"'").replace(/[^a-z.'-]/gi,'')
    return spellingInput(word,letters).slice(0,this.prepare(word).length)
  },
  assess(word,input){
    const response=spellingInput(word,input).trimEnd()
    return {ok:response===this.prepare(word),response}
  },
  describe:event=>event.response
}
export const tasks={spell}

// Only new mixed sessions use the teaching selection. Never rewrite saved orders.
export function practiceGroup(catalog,group){
  if(group.kind!=='mix')return group
  const ids=group.ids.filter(id=>catalog.entries[id]?.practice!=='reference')
  return ids.length&&ids.length!==group.ids.length?{...group,ids}:group
}

export function makePlan(catalog,group,mode,run='base',random=false){
  if(!Object.hasOwn(tasks,mode))throw Error('暂不支持此练习')
  if(!group.ids.every(id=>Object.hasOwn(catalog.entries,id)))throw Error('词库中有未识别的词条')
  const order=random?shuffle(group.ids,run):[...group.ids]
  return {group:group.id,mode,run,version:tasks[mode].version,order}
}
