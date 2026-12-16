import {emailAuth,sessionOwner} from './email.js'
const headers = {
  'Cache-Control':'private, no-store',
  'Access-Control-Allow-Headers':'authorization, content-type, if-match',
  'Access-Control-Allow-Methods':'GET, PUT, OPTIONS',
  'Content-Type':'application/json',
  'X-Content-Type-Options':'nosniff',
  'Vary':'Origin'
}
const limit=192*1024
export default {
  async fetch(req,env){
    const url=new URL(req.url)
    if(url.pathname.startsWith('/api/auth/')){
      try{return await emailAuth(req,env,url)}
      catch{return Response.json({},{status:503,headers})}
    }
    const changes=url.pathname==='/api/changes'
    if(!changes&&url.pathname!=='/api/progress')return env.ASSETS.fetch(req)
    const origin=req.headers.get('Origin')
    const reply=(status,json={})=>new Response(JSON.stringify(json),{status,headers:{
      ...headers,'Access-Control-Allow-Origin': origin||url.origin
    }})
    if(origin && origin!==url.origin && origin!=='null' && origin!==env.WEB_ORIGIN)
      return new Response(null,{status:403})
    if(req.method==='OPTIONS')return reply(200)
    const token=req.headers.get('Authorization')??''
    let owner
    if(/^Session [0-9a-f]{64}$/.test(token)){
      owner=await sessionOwner(req,env,url,token.slice(8))
      if(!owner)return reply(401)
      if(!changes&&req.method!=='GET')return reply(405)
    }else{
      if(!/^Bearer [0-9a-f]{64}$/.test(token))return reply(401)
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
      owner=btoa(String.fromCharCode(...new Uint8Array(hash)))
    }
    if(changes){
      if(!await env.DB.prepare('SELECT 1 FROM vaults WHERE owner=?').bind(owner).first())return reply(404)
      if(req.method==='GET'){
        const after=Number(url.searchParams.get('after')||0)
        if(!Number.isSafeInteger(after)||after<0)return reply(400)
        const {results}=await env.DB.prepare('SELECT seq,payload FROM changes WHERE owner=? AND seq>? ORDER BY seq LIMIT 50').bind(owner,after).all()
        return reply(200,{results})
      }
      if(req.method!=='PUT')return reply(405)
      if(Number(req.headers.get('Content-Length'))>limit)return reply(413)
      const body=await req.text()
      if(body.length>limit)return reply(413)
      let rows
      try{rows=JSON.parse(body)}catch{return reply(400)}
      if(!Array.isArray(rows)||!rows.length||rows.length>40||rows.some(r=>
        !r||typeof r.id!=='string'||!/^[0-9a-f]{64}$/.test(r.id)||typeof r.payload!=='string'||
        r.payload.length>48000||!/^[A-Za-z0-9+/=]{40,}$/.test(r.payload)))return reply(400)
      const insert=env.DB.prepare('INSERT INTO changes(owner,event_id,payload) VALUES (?,?,?) ON CONFLICT(owner,event_id) DO NOTHING')
      await env.DB.batch(rows.map(r=>insert.bind(owner,r.id,r.payload)))
      return reply(200)
    }
    if(req.method==='GET'){
      const row=await env.DB.prepare('SELECT payload,revision FROM vaults WHERE owner=?').bind(owner).first()
      return row?reply(200,row):reply(404)
    }
    if(req.method!=='PUT')return reply(405)
    const rev=req.headers.get('If-Match')
    if(!/^(0|[1-9]\d{0,12})$/.test(rev??''))return reply(400)
    if(rev==='0' && env.CREATE_LIMIT){
      const limit=await env.CREATE_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'local'})
      if(!limit.success)return reply(429)
    }
    const len=Number(req.headers.get('Content-Length'))
    if(!len||len>limit)return reply(413)
    const payload=await req.text()
    if(payload.length<40||payload.length>limit||!/^[a-zA-Z0-9+/]+=*$/.test(payload))return reply(400)
    const row=rev==='0'
      ?await env.DB.prepare('INSERT INTO vaults (owner,payload) VALUES (?,?) ON CONFLICT DO NOTHING RETURNING revision').bind(owner,payload).first()
      :await env.DB.prepare('UPDATE vaults SET payload=?, revision=revision+1 WHERE owner=? AND revision=? RETURNING revision').bind(payload,owner,+rev).first()
    return row?reply(200,row):reply(409)
  }
}
