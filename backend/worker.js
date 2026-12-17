import {emailAuth,emailSession} from './email.js'
const headers={
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Vary':'Origin'
}
const reply=(status,json={})=>Response.json(json,{status,headers})
const ciphertext=value=>typeof value==='string'&&/^[A-Za-z0-9+/]+=*$/.test(value)
const snapshotLimit=1024*1024

// The event log remains authoritative. Only email vaults with an empty or
// earlier gzip checkpoint can be updated. Never replace legacy data.
async function snapshot(req,db,owner,seq){
  if(req.method!=='PUT')return reply(405)
  if(!seq)return reply(400)
  if(Number(req.headers.get('Content-Length'))>snapshotLimit)return reply(413)
  const body=await req.text()
  if(body.length>snapshotLimit)return reply(413)
  if(body.length<40||!ciphertext(body))return reply(400)
  await db.prepare(`UPDATE vaults SET revision=?, payload=? WHERE owner=?
    AND (payload='' OR (substr(payload,1,4)='gz1:' AND revision<?))
    AND EXISTS(SELECT 1 FROM changes WHERE owner=? AND seq=?)`)
    .bind(seq,'gz1:'+body,owner,seq,owner,seq).run()
  return reply(200)
}
async function changes(req,url,db,owner,after){
  const modern=url.searchParams.get('v')==='2'
  if(req.method==='PUT'){
    const limit=192*1024
    if(Number(req.headers.get('Content-Length'))>limit)return reply(413)
    const body=await req.text()
    if(body.length>limit)return reply(413)
    let rows
    try{rows=JSON.parse(body)}catch{return reply(400)}
    if(!Array.isArray(rows)||!rows.length||rows.length>40||rows.some(r=>
      !r||typeof r.id!=='string'||!/^[0-9a-f]{64}$/.test(r.id)||!ciphertext(r.payload)||
      r.payload.length<40||r.payload.length>48000))return reply(400)
    const insert=db.prepare('INSERT INTO changes(owner,event_id,payload) VALUES (?,?,?) ON CONFLICT(owner,event_id) DO NOTHING')
    await db.batch(rows.map(r=>insert.bind(owner,r.id,r.payload)))
    if(!modern)return reply(200)
  }else if(req.method!=='GET')return reply(405)
  else if(modern&&!after&&url.searchParams.get('snapshot')==='1'){
    const row=await db.prepare('SELECT revision,payload FROM vaults WHERE owner=?').bind(owner).first()
    if(row?.payload.startsWith('gz1:'))return reply(200,{snapshot:row.payload.slice(4),seq:row.revision})
  }
  // After a write, return the ordered delta including concurrent devices.
  // The maximum inserted seq alone could skip another device's answer.
  const limit=modern?200:50
  const {results}=await db.prepare('SELECT seq,payload FROM changes WHERE owner=? AND seq>? ORDER BY seq LIMIT ?')
    .bind(owner,after,limit).all()
  return reply(200,{results,more:results.length===limit})
}
export default {
  async fetch(req,env){
    const url=new URL(req.url)
    if(url.pathname.startsWith('/api/auth/')){
      try{return await emailAuth(req,env,url)}
      catch{return reply(503)}
    }
    if(!['/api/changes','/api/progress','/api/snapshot'].includes(url.pathname))return env.ASSETS.fetch(req)
    const token=req.headers.get('Authorization')||''
    if(!/^Session [0-9a-f]{64}$/.test(token))return reply(401)
    const session=await emailSession(req,env,url,token.slice(8))
    if(!session)return reply(401)
    // Installed versions through 1.2.2 expect an empty email vault before
    // reading the same event log. They cannot decode compressed snapshots.
    if(url.pathname==='/api/progress')return req.method==='GET'?session.renew(reply(200,{payload:'',revision:1})):reply(405)
    const after=Number(url.searchParams.get('after')||0)
    if(!Number.isSafeInteger(after)||after<0)return reply(400)
    if(url.pathname==='/api/snapshot')return snapshot(req,env.DB,session.owner,after)
    const result=await changes(req,url,env.DB,session.owner,after)
    // A page left open polls every 30 seconds, even when nobody is practising.
    if(req.method==='GET'&&url.searchParams.get('poll')==='1')return result
    return session.renew(result)
  }
}
