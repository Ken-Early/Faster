import {parentPort as port,workerData} from 'node:worker_threads'
import {selectForest,create,tick,step,hazards,skeletons,netTime} from './sim.js'

// Each worker has its own course state and uses the stock handling settings.
const {roster,forest}=workerData
selectForest(forest)
const cars=create(roster.map(p=>p.type)).slice(0,roster.length)
const inputs=cars.map(()=>({})),last=cars.map(()=>0)
cars.forEach((c,i)=>{
 c.sensitivity=roster[i].sensitivity
 c.distance=-5
 c.d=(i-(cars.length-1)/2)*3.3
 c.place=i+1
})
let frame=-180,deadline=360,ended=false
const events=[]
function event(c,name,other,closing){
 if(name==='finish')deadline=Math.min(deadline,frame*step+30)
 events.push([c.id,name,name==='bones'?skeletons.indexOf(other):other?.id,closing])
}
function state(){
 const trees=[]
 if(forest)hazards.forEach((h,i)=>{if(h.fall)trees.push([i,h.fall,h.dir])})
 port.postMessage({kind:'state',time:frame*step,deadline,trees,bones:skeletons.map(s=>s.cooldown),
  cars:cars.map(({lastLog,collected,...c})=>({...c,collected:[...collected]})),events:events.splice(0)})
}
function end(cancel=false){
 if(ended)return
 ended=true
 clearInterval(timer)
 const order=[...cars].sort((a,b)=>{
  if(a.finish&&b.finish)return netTime(a)-netTime(b)||a.finish-b.finish
  if(a.finish||b.finish)return a.finish?-1:1
  if(a.left||b.left)return (b.left||Infinity)-(a.left||Infinity)
  return b.distance-a.distance
 }).map(c=>c.id)
 state()
 port.postMessage({kind:'end',order:cancel?null:order})
}
const axis=x=>Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0
port.on('message',({id,input,leave})=>{
 const c=cars[id]
 if(ended||c.left||c.finish)return
 if(leave){
  c.left=frame+181
  if(frame<0)return end(true)
  if(cars.filter(r=>!r.left).length<2||cars.every(r=>r.finish||r.left))end()
 }else if(input){
  inputs[id]={gas:Math.max(0,axis(input.gas)),turn:axis(input.turn),brake:!!input.brake,
   boost:!!input.boost,drift:!!input.drift,reset:!!input.reset}
  last[id]=frame
 }
})
const start=performance.now()
const timer=setInterval(()=>{
 const target=Math.floor((performance.now()-start)*.06)-180
 while(!ended&&frame<target){
  frame++
  if(frame>=0){
   for(const c of cars)if(frame-last[c.id]>30)inputs[c.id]={}
   tick(cars.filter(c=>!c.left),inputs,frame*step,event)
   if(frame*step>=deadline||cars.every(c=>c.finish||c.left))return end()
  }
  if(frame%2===0)state()
 }
},8)
