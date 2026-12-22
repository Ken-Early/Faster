import test from 'node:test'
import assert from 'node:assert/strict'
import {create,tick,step,ai,L,tune,bearing,delta,pose,badgePoints,checkpointPenalty,maxVehicleDamage} from './sim.js'
test('three laps in both seats with no duplicated split or finish',t=>{
 // The AI supplies steering relative to the course.
 const saved=tune.assist
 tune.assist=1
 t.after(()=>{tune.assist=saved})
 const cars=create(['spindle','bellows']), finishes=[], flows=[]
 for(let n=1;n<=60*190;n++){
  tick(cars,cars.map(ai),n*step,(c,e)=>{
   if(e==='finish')finishes.push(c.id)
   if(e==='fork'&&!c.id&&!c.finish)flows.push(c.flow)
  })
 }
 assert.deepEqual(finishes.sort(),[0,1,2,3])
 assert.deepEqual(flows,[1,-1,1])
 for(const c of cars){assert.equal(c.splits.length,3);assert.ok(c.finish>0);assert.equal(c.penalty,0)}
})
test('branch handling and optional open-course recovery',()=>{
 for(const d of [-5,5]){
  const c=create(['spindle'])[0]
  Object.assign(c,{distance:339.9,d,v:28})
  tick([c],[{gas:1}],1)
  assert.equal(c.branch,d<0?'road':'water')
  c.branch='main';c.d=22;c.distance=42;c.v=20
  tick([c],[{gas:1}],2)
  assert.equal(c.offRoad,true)
  const before=c.distance;assert.equal(c.wet,true)
  for(let n=0;n<10;n++)tick([c],[{reset:true}],3+n*step)
  assert.equal(c.offRoad,false)
  assert.ok(c.ghost>0&&c.distance>=before&&Math.abs(c.d)<1&&c.v>=0)
 }
})
test('drifting earns turbo, ready cue fires once, turbo boosts, reverse does not finish',()=>{
 const c=create(['bellows'])[0]
 Object.assign(c,{distance:120,d:0,v:19})
 let cues=0
 for(let n=0;n<1200;n++)tick([c],[{gas:1,turn:Math.sin(n*.035)}],n*step,(q,e)=>{if(e==='ready')cues++})
 assert.equal(c.ready,true);assert.equal(cues,1)
 tick([c],[{gas:1,boost:true}],30)
 assert.equal(c.ready,false);assert.ok(c.pulse>0);assert.equal(c.turbo,0)
 c.distance=2*L+.01;c.v=-5;c.lap=3;c.finish=0
 tick([c],[{brake:1}],2)
 assert.equal(c.finish,0)
 assert.equal(c.lap,3)
})

test('steer back from shallow water without recovery',()=>{
 const c=create(['spindle'])[0]
 Object.assign(c,{distance:30,d:22,v:31})
 let wet=false
 for(let n=0;n<240;n++){
  tick([c],[{gas:1,turn:-1}],n*step)
  wet ||= c.wet
  if(!c.offRoad)break
 }
 assert.ok(wet&&!c.offRoad&&!c.ghost&&c.v>0)
})
test('aligned sideways travel does not count as drift',()=>{
 const c=create(['spindle'])[0]
 Object.assign(c,{distance:40,v:25,yaw:.35,slide:Math.sin(.35)*25,steer:.6})
 tick([c],[{gas:1,turn:.6}],step)
 assert.equal(c.drifting,false)
 c.slide=-6
 c.travelHeading=bearing(c.distance,c.branch)+Math.atan2(c.slide,c.v*Math.cos(c.yaw))
 tick([c],[{gas:1,turn:.6}],2*step)
 assert.ok(c.drifting&&c.turbo>0)
})
test('the first crest launches both machines at speed and lets them land',()=>{
 for(const type of ['spindle','bellows']){
  const c=create([type])[0]
  Object.assign(c,{distance:117,v:30,d:0})
  let peak=0,lands=0
  // Stop at touchdown so a subsequent bump cannot mask the first landing.
  for(let n=0;n<150&&!lands;n++){
   tick([c],[{gas:1}],n*step,(_,event)=>{if(event==='land')lands++})
   peak=Math.max(peak,c.air)
   if(c.air)assert.equal(c.drift,0)
  }
  assert.ok(peak>.9, `Expected ${type} to clear 0.9 m at the first crest, reached ${peak} m`)
  assert.equal(c.air,0)
  assert.equal(lands,1)
 }
})
test('draft charges turbo only when lined up behind another racer',()=>{
 const pair=create(['spindle','bike']).slice(0,2)
 pair.forEach((c,i)=>Object.assign(c,{distance:10+i*14,v:23,d:0}))
 tick(pair,[{gas:1},{gas:1}],step)
 assert.ok(pair[0].turbo>0&&pair[1].turbo===0)
 pair[0].d=5
 tick(pair,[{gas:1},{gas:1}],2*step)
 assert.equal(pair[0].drafting,false)
})
test('a rear impact damages both and throws the lighter bike harder',()=>{
 const pair=create(['bellows','bike']).slice(0,2)
 pair.forEach((c,i)=>Object.assign(c,{distance:12+i*3,v:i?12:28,d:0}))
 tick(pair,[{gas:1},{gas:1}],step)
 assert.ok(pair.every(c=>c.damage>0&&c.skid>0))
 assert.ok(Math.abs(pair[1].slide)>Math.abs(pair[0].slide))
})
test('full damage costs exactly five percent of dry top speed',()=>{
 const speed=damage=>{
  const c=create(['spindle'])[0]
  Object.assign(c,{damage,distance:1,v:tune.base/3.6-1,d:0})
  for(let i=0;i<50;i++)tick([c],[{gas:1}],i*step)
  return c.v
 }
 assert.ok(Math.abs(speed(maxVehicleDamage)/speed(0)-.95)<.00001)
})
test('manual steering holds world heading and straight path through a bend',()=>{
 const saved=tune.assist
 try{
  tune.assist=0
  for(const type of ['spindle','bike','bellows']){
   const c=create([type])[0]
   Object.assign(c,{distance:20,d:0,v:24})
   const start=pose(20,0),heading=bearing(20,'main')
   for(let n=0;n<100;n++){
    tick([c],[{gas:1}],n*step)
    const p=pose(c.distance,c.d)
    assert.ok(Math.abs(delta(bearing(c.distance,c.branch)+c.yaw,heading))<1e-6)
    assert.ok(Math.abs((p.z-start.z)*Math.cos(heading)-(p.x-start.x)*Math.sin(heading))<.001)
   }
   assert.ok(Math.abs(c.d)>2)
  }
 }finally{tune.assist=saved}
})
test('lightning badges award points without changing turbo',()=>{
 const c=create(['spindle'])[0],out=[]
 Object.assign(c,{distance:91.8,d:-5,v:30})
 tick([c],[{gas:1}],step,(_,event)=>out.push(event))
 assert.equal(c.points,badgePoints);assert.equal(c.turbo,0)
 c.distance=175.8;c.d=5
 tick([c],[{gas:1}],2*step,(_,event)=>out.push(event))
 assert.equal(c.points,2*badgePoints)
 assert.equal(out.filter(x=>x==='badge').length,2)
})
test('off-road finish crossing resets onto track before the finish line',()=>{
 const saved=tune.assist;tune.assist=0
 try{
  const c=create(['spindle'])[0],events=[]
  c.lap=3;c.distance=3*L-.05;c.d=12;c.v=20
  c.travelHeading=bearing(c.distance,'main')
  tick([c],[{gas:1}],step,(_,event)=>events.push(event))
  assert.ok(events.includes('reset'))
  assert.equal(c.finish,0)
  assert.equal(c.penalty,checkpointPenalty)
  assert.equal(c.offRoad,false)
  assert.ok(c.distance<3*L)
  assert.ok(Math.abs(c.d)<1)
  assert.ok(c.ghost>0)
 }finally{tune.assist=saved}
})
