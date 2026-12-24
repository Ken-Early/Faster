import {DurableObject} from 'cloudflare:workers'
import {rating} from 'openskill'
import {match,standings} from './ranked.mjs'
import {runRace} from './race-loop.mjs'
import {shuffledStartGrid} from './sim.js'

export default {
 async fetch(req,env){
  const url=new URL(req.url)
  if(url.pathname==='/faster/race'){
   if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426})
   if(req.headers.get('Origin')!==url.origin)return new Response('Invalid origin',{status:403})
   return env.LOBBY.getByName('ranked').fetch(req)
  }
  if(!['/faster','/faster/'].includes(url.pathname))return new Response('Not found',{status:404})
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405})
  const asset=await env.ASSETS.fetch(new URL('/Faster.html',url),{method:req.method})
  const response=new Response(asset.body,asset)
  response.headers.set('Cache-Control','no-cache')
  return response
 }
}

const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
function send(p,m){
 if(p.socket.readyState===1)p.socket.send(typeof m==='string'?m:JSON.stringify(m))
}
function fail(p,e){
 console.error(e)
 send(p,{kind:'error',message:'Multiplayer unavailable. Please reconnect.'})
 p.socket.close(1011)
}

// A single lobby reserves each profile until its match has settled.
export class Lobby extends DurableObject {
 online=new Map()
 queue=new Set()
 fetch(req){
  const [client,socket]=Object.values(new WebSocketPair())
  const p={socket,local:['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname)}
  socket.accept()
  const close=()=>{
   if(p.closed)return
   p.closed=true
   this.queue.delete(p)
   if(p.room)this.forward(p,{leave:true})
   else this.release(p)
  }
  socket.addEventListener('close',close)
  socket.addEventListener('error',close)
  let windowStart=Date.now(),count=0
  socket.addEventListener('message',({data})=>{
   if(Date.now()-windowStart>=1000){windowStart=Date.now();count=0}
   if(typeof data!=='string'||data.length>2048||++count>120)return socket.close(1008)
   let m
   try{m=JSON.parse(data)}catch{return socket.close(1008)}
   if(m?.kind)this.handle(p,m).catch(e=>fail(p,e))
  })
  return new Response(null,{status:101,webSocket:client})
 }
 release(p){
  if(p.id&&this.online.get(p.id)===p)this.online.delete(p.id)
 }
 async identify(p,m){
  if(p.busy||p.id)return
  p.busy=true
  const token=m.token||hex(crypto.getRandomValues(new Uint8Array(32)))
  if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return p.socket.close(1008)
  const id=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))))
  if(p.closed)return
  if(this.online.has(id)){
   p.busy=false
   return send(p,p.local&&m.allowSecond?{kind:'secondSeat'}:{kind:'error',message:'This racer is already connected or in a race.'})
  }
  p.id=id
  this.online.set(id,p)
  const row=await this.env.DB.prepare('SELECT profile FROM racers WHERE id=?').bind(id).first()
  p.profile=row?JSON.parse(row.profile):{name:'Racer',elo:1200,skill:rating(),races:0}
  p.busy=false
  send(p,{kind:'profile',token,profile:p.profile})
 }
 save(p,profile){
  return this.env.DB.prepare('INSERT OR REPLACE INTO racers (id,profile) VALUES (?,?)').bind(p.id,JSON.stringify(profile))
 }
 async handle(p,m){
  if(p.closed)return
  if(m.kind==='hello')return this.identify(p,m)
  if(!p.profile)return
  if(p.room){
   if(m.kind==='leave')this.forward(p,{leave:true})
   if(m.kind==='input'&&m.input)this.forward(p,{input:m.input})
   return
  }
  if(m.kind==='cancel'){
   this.queue.delete(p);p.cancelled=true
   return send(p,{kind:'cancelled'})
  }
  if(m.kind!=='join'||p.busy||this.queue.has(p))return
  if(!['bike','miata','spindle','bellows'].includes(m.type)||typeof m.name!=='string'||!m.name.trim())
   return send(p,{kind:'error',message:'Choose a vehicle and racer name.'})
  p.busy=true;p.cancelled=false
  p.profile.name=m.name.trim().slice(0,18)
  await this.save(p,p.profile).run()
  p.busy=false
  if(p.closed||p.cancelled)return
  p.type=m.type;p.forest=!!m.forest
  p.sensitivity=Number.isFinite(m.sensitivity)?Math.max(.25,Math.min(2,m.sensitivity)):1
  p.since=Date.now();p.paired=0
  this.queue.add(p)
  this.timer??=setInterval(()=>{
   match(this.queue,players=>this.start(players),send)
   if(!this.queue.size){clearInterval(this.timer);this.timer=null}
  },500)
 }
 forward(p,action){
  const socket=p.room.socket
  if(socket?.readyState===1)socket.send(JSON.stringify({id:p.seat,...action}))
  else if(action.leave)p.left=true
 }
 async start(players){
  const room={players}
  const roster=players.map(p=>({name:p.profile.name,type:p.type,elo:p.profile.elo,sensitivity:p.sensitivity}))
  players.forEach((p,id)=>{
   this.queue.delete(p);p.room=room;p.seat=id;p.left=false
  })
  try{
   const races=this.env.RACES
   const stub=races.get(races.newUniqueId())
   const res=await stub.fetch('https://race.internal/',{headers:{Upgrade:'websocket'}})
   const ws=room.socket=res.webSocket
   ws.accept()
   ws.addEventListener('message',({data})=>{
    if(room.done)return
    const msg=JSON.parse(data)
    if(msg.kind==='end')this.finish(room,msg.order)
    else for(const p of players)send(p,data)
   })
   for(const event of ['close','error'])ws.addEventListener(event,()=>this.finish(room,null))
   const startGrid=shuffledStartGrid(roster.length)
   ws.send(JSON.stringify({roster,forest:players[0].forest,startGrid}))
   players.forEach((p,id)=>{
    send(p,{kind:'start',id,roster,startGrid})
    if(p.left)this.forward(p,{leave:true})
   })
  }catch(e){console.error(e);this.finish(room,null)}
 }
 async finish(room,order){
  if(room.done)return
  room.done=true
  const {players}=room
  try{
   room.socket?.close(1000)
   if(!order){
    for(const p of players)send(p,{kind:'error',message:'Race interrupted. Ratings unchanged.'})
    return
   }
   const results=standings(players,order)
   await this.env.DB.batch(players.map((p,i)=>this.save(p,results[i].profile)))
   players.forEach((p,i)=>{
    p.profile=results[i].profile
    send(p,{kind:'end',order,...results[i]})
   })
  }catch(e){for(const p of players)fail(p,e)}
  finally{
   for(const p of players){p.room=null;if(p.closed)this.release(p)}
  }
 }
}

// Only the lobby has access to this internal socket and assigns seat numbers.
export class Race extends DurableObject {
 fetch(){
  const [client,socket]=Object.values(new WebSocketPair())
  socket.accept()
  let race
  socket.addEventListener('message',({data})=>{
   const m=JSON.parse(data)
   if(!race)race=runRace(m,msg=>socket.send(JSON.stringify(msg)),e=>{
    console.error(e);socket.close(1011)
   })
   else race.receive(m)
  })
  for(const event of ['close','error'])socket.addEventListener(event,()=>race?.stop())
  return new Response(null,{status:101,webSocket:client})
 }
}
