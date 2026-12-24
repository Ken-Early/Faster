import {createServer} from 'node:http'
import {createHash,randomBytes} from 'node:crypto'
import {Worker} from 'node:worker_threads'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import {WebSocketServer} from 'ws'
import {match,standings} from './ranked.mjs'
import {shuffledStartGrid} from './sim.js'
import {rating} from 'openskill'

const port=Number(process.env.PORT||8787),lan=process.argv.includes('--lan')
const dir=new URL(process.env.FASTER_TEST_DB==='1'?'./.faster-data/test/':'./.faster-data/',import.meta.url)
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(new URL('profiles.sqlite',dir))
db.exec('CREATE TABLE IF NOT EXISTS racers (id TEXT PRIMARY KEY, profile TEXT NOT NULL)')
const get=db.prepare('SELECT profile FROM racers WHERE id=?')
const put=db.prepare('INSERT OR REPLACE INTO racers VALUES (?,?)')
const save=p=>put.run(p.id,JSON.stringify(p.profile))
const pageURL=new URL('./Faster.html',import.meta.url)
const server=createServer((req,res)=>{
 if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
 if(!['/','/Faster.html'].includes(req.url)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
 res.end(readFileSync(pageURL))
})
const sockets=new WebSocketServer({server,path:'/race',maxPayload:2048,perMessageDeflate:false})
const online=new Map(),queue=new Set()
function send(p,msg){
 if(p.socket.readyState===1)p.socket.send(JSON.stringify(msg))
}
function remove(p){
 queue.delete(p)
 if(p.id&&online.get(p.id)===p&&!p.room)online.delete(p.id)
}
function identity(p,m){
 if(p.id)return
 const token=m.token||randomBytes(32).toString('hex')
 if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return p.socket.close(1008)
 const id=createHash('sha256').update(token).digest('hex')
 if(online.has(id)){
  if(p.local&&m.allowSecond)return send(p,{kind:'secondSeat'})
  return send(p,{kind:'error',message:'This racer is already connected or in a race.'})
 }
 const row=get.get(id)
 p.id=id
 p.profile=row?JSON.parse(row.profile):{name:'Racer',elo:1200,skill:rating(),races:0}
 online.set(id,p)
 send(p,{kind:'profile',token,profile:p.profile})
}
function finish(players,order){
 const results=standings(players,order)
 db.exec('BEGIN')
 players.forEach((p,i)=>{
  p.profile=results[i].profile
  save(p)
 })
 db.exec('COMMIT')
 players.forEach((p,i)=>send(p,{kind:'end',order,change:results[i].change,profile:p.profile}))
}
function start(players){
 const roster=players.map(p=>({name:p.profile.name,type:p.type,elo:p.profile.elo,sensitivity:p.sensitivity}))
 const startGrid=shuffledStartGrid(roster.length)
 const worker=new Worker(new URL('./race.mjs',import.meta.url),{workerData:{roster,forest:players[0].forest,startGrid}})
 players.forEach((p,id)=>{
  queue.delete(p);p.room=worker;p.seat=id
  send(p,{kind:'start',id,roster,startGrid})
 })
 function release(){
  for(const p of players){
   p.room=null
   if(p.socket.readyState!==1)remove(p)
  }
  worker.terminate()
 }
 worker.on('message',m=>{
  if(m.kind==='end'){
   if(m.order)finish(players,m.order)
   else players.forEach(p=>send(p,{kind:'error',message:'Race cancelled before the start. Ratings unchanged.'}))
   release()
  }else{
   const packet=JSON.stringify(m)
   for(const p of players)if(p.socket.readyState===1){
    if(p.socket.bufferedAmount>1024*1024)p.socket.terminate()
    else p.socket.send(packet)
   }
  }
 })
 worker.on('error',e=>{
  console.error(e)
  players.forEach(p=>send(p,{kind:'error',message:'Race interrupted. Ratings unchanged.'}))
  release()
 })
}
setInterval(()=>match(queue,start,send),500)
sockets.on('connection',(socket,req)=>{
 if(req.headers.origin&&req.headers.origin!=='null'&&!['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin))return socket.close(1008)
 const p={socket,alive:true,local:['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)}
 socket.on('error',()=>socket.terminate())
 socket.on('pong',()=>p.alive=true)
 socket.on('close',()=>{
  if(p.room)p.room.postMessage({id:p.seat,leave:true})
  remove(p)
 })
 socket.on('message',data=>{
  let m
  try{m=JSON.parse(data)}catch{return socket.close(1008)}
  if(!m||typeof m!=='object')return
  if(m.kind==='hello')return identity(p,m)
  if(!p.id)return
  if(p.room){
   if(m.kind==='input')p.room.postMessage({id:p.seat,input:m.input})
   if(m.kind==='leave')p.room.postMessage({id:p.seat,leave:true})
   return
  }
  if(m.kind==='cancel'){queue.delete(p);send(p,{kind:'cancelled'});return}
  if(m.kind!=='join'||queue.has(p))return
  if(!['bike','miata','spindle','bellows'].includes(m.type)||typeof m.name!=='string'||!m.name.trim())
   return send(p,{kind:'error',message:'Enter a racer name.'})
  p.profile.name=m.name.trim().slice(0,18);save(p)
  p.type=m.type;p.forest=!!m.forest
  p.sensitivity=Number.isFinite(m.sensitivity)?Math.max(.25,Math.min(2,m.sensitivity)):1
  p.since=Date.now();p.paired=0;queue.add(p)
 })
})
setInterval(()=>{
 for(const p of online.values())if(p.socket.readyState===1){
  if(!p.alive)p.socket.terminate()
  else{p.alive=false;p.socket.ping()}
 }
},10000)
server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
 console.log('Faster online at http://127.0.0.1:'+port)
 if(lan)for(const list of Object.values(networkInterfaces()))for(const ip of list)
  if(ip.family==='IPv4'&&!ip.internal)console.log('Join on LAN at http://'+ip.address+':'+port)
})
