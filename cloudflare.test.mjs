import WebSocket from 'ws'
import assert from 'node:assert/strict'
import {bearing,delta,selectForest,tune} from './sim.js'
import {rate,rating} from 'openskill'
const base=process.argv[2]||'http://127.0.0.1:8790/faster'
const origin=new URL(base).origin
const page=await fetch(base)
assert.equal(page.status,200)
assert.match(await page.text(),/faster\/game.js/)
assert.equal((await fetch(base+'/race')).status,426)
const url=base.replace(/^http/,'ws')+'/race'
const timeout=setTimeout(()=>{throw Error('Race timed out')},250000)
function connect(name,token){
 return new Promise((resolve,reject)=>{
  const ws=new WebSocket(url,{origin})
  const send=m=>ws.send(JSON.stringify(m))
  ws.on('error',reject)
  ws.on('open',()=>send({kind:'hello',token}))
  let seat,lap=0
  ws.on('message',data=>{
   const m=JSON.parse(data)
   if(m.kind==='error')return reject(Error(m.message))
   if(m.kind==='profile'){
    if(token||process.env.PROBE){
     ws.close();return resolve(m.profile)
    }
    token=m.token
    send({kind:'join',name,type:'spindle',forest:true})
   }
   if(m.kind==='start')seat=m.id
   if(m.kind==='state'){
    const c=m.cars[seat],s=c.distance
    if(c.lap!==lap){lap=c.lap;console.log(name,'lap',lap)}
    const desired=delta(bearing(s+8,'main'),bearing(s,'main'))*c.v/8
    const slip=delta(bearing(s,'main')+c.yaw,c.travelHeading??bearing(s,'main'))
    const turn=(desired+(-.055*c.d-c.yaw+desired*.25+slip*.38)*2.8)/1.8
    send({kind:'input',input:{gas:(seat?26:29)/(tune.base/3.6),turn:Math.sign(turn)*Math.abs(turn)**.66,reset:c.offRoad}})
   }
   if(m.kind==='end'){
    ws.close()
    resolve({token,seat,lap,...m})
   }
  })
 })
}
selectForest(true)
const players=await Promise.all(['Indigo','Marigold'].map(n=>connect(n)))
if(!process.env.PROBE){
 const expected=rate([[rating()],[rating()]],{rank:[1,2]})
 assert.deepEqual(players[0].order,players[1].order)
 for(const p of players){
  assert.equal(p.lap,3)
  const rank=p.order.indexOf(p.seat)
  assert.equal(p.profile.elo,rank?1184:1216)
  assert.deepEqual(p.profile.skill,expected[rank][0])
  assert.equal(p.profile.races,1)
  assert.deepEqual(await connect(p.profile.name,p.token),p.profile)
 }
}
clearTimeout(timeout)
console.log('PASS',process.env.PROBE?'asset and two WebSocket profiles':'race, Elo, OpenSkill and D1 reconnect')
