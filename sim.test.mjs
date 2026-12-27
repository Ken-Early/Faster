import test from 'node:test'
import assert from 'node:assert/strict'
import {ground,rideSurface,creekLevel,lane,advanceMetres,trackMetres,trackGap,stationAtMetres,raceCourse,hazards,create,tick,step,ai,L,tune,bearing,delta,pose,badgePoints,checkpointPenalty,maxVehicleDamage,pendingDriftTurbo,slipstreamCharging} from './sim.js'
test('solo opponents exhaust unused vehicles before repeating a type',t=>{
 const options=['spindle','bellows','bike','miata']
 const random=t.mock.method(Math,'random',()=>0)
 for(const player of options){
  const cars=create([player],options)
  assert.equal(cars[0].type,player)
  assert.deepEqual(cars.map(c=>c.human),[true,false,false,false])
  assert.deepEqual(new Set(cars.map(c=>c.type)),new Set(options))
 }
 const draw=()=>create(['bike'],options).map(c=>c.type)
 const first=draw()
 random.mock.mockImplementation(()=>.99)
 assert.notDeepEqual(draw(),first)
 const limited=create(['bike'],['bike','miata','bellows'])
 assert.equal(new Set(limited.slice(0,3).map(c=>c.type)).size,3)
})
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
test('a drift that fills the meter unlocks boost immediately, and reverse does not finish',()=>{
 const c=create(['bellows'])[0]
 Object.assign(c,{distance:40,v:25,turbo:99.9,driftCharge:34.9})
 c.travelHeading=bearing(c.distance,c.branch)-.5
 let cues=0
 let qualifications=0
 const payoutLevels=[]
 const emit=(_,event,other,level)=>{
  if(event==='ready')cues++
  if(event==='drift-qualified')qualifications++
  if(event==='drift-turbo')payoutLevels.push(level)
 }
 assert.equal(pendingDriftTurbo(c),0)
 tick([c],[{gas:1}],step,emit)
 assert.equal(c.drifting,true)
 assert.equal(qualifications,1)
 assert.equal(c.turbo,100)
 assert.equal(c.ready,true);assert.equal(cues,1)
 assert.equal(pendingDriftTurbo(c),0)
 assert.deepEqual(payoutLevels,[100])
 tick([c],[{gas:1,boost:true}],2*step,emit)
 assert.equal(c.drifting,true)
 assert.equal(c.ready,false);assert.ok(c.pulse>0);assert.equal(c.turbo,0)
 assert.equal(cues,1)
 assert.deepEqual(payoutLevels,[100])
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
test('aligned sideways travel does not count as drift and short drifts earn no turbo',()=>{
 const c=create(['spindle'])[0]
 Object.assign(c,{distance:40,v:25,yaw:.35,slide:Math.sin(.35)*25,steer:.6})
 tick([c],[{gas:1,turn:.6}],step)
 assert.equal(c.drifting,false)
 c.slide=-6
 c.travelHeading=bearing(c.distance,c.branch)+Math.atan2(c.slide,c.v*Math.cos(c.yaw))
 tick([c],[{gas:1,turn:.6}],2*step)
 assert.equal(c.drifting,true)
 assert.equal(c.turbo,0)
 assert.ok(c.driftCharge>0)
 const awards=[]
 c.yaw=0
 c.slide=0
 c.travelHeading=undefined
 c.steer=0
 for(let n=3;n<=4;n++)tick([c],[{gas:1}],n*step,(_,name,other,level)=>{if(name==='drift-turbo')awards.push(level)})
 assert.equal(c.drifting,false)
 assert.equal(c.turbo,0)
 assert.equal(c.driftCharge,0)
 assert.deepEqual(awards,[])
})
test('drift charge keeps building off course and across the shoreline',()=>{
 const c=create(['bellows'])[0]
 c.driftCharge=34
 for(const [n,d,wet,offRoad] of [[1,0,false,false],[2,12,false,true],[3,20,true,true]]){
  const before=c.driftCharge
  Object.assign(c,{distance:40,d,v:25,yaw:0,slide:0,air:0,vy:0,travelHeading:bearing(40,'main')-.5})
  tick([c],[{gas:1}],n*step)
  assert.equal(c.wet,wet)
  assert.equal(c.offRoad,offRoad)
  assert.ok(c.driftCharge>before)
  assert.equal(c.turbo,0)
 }
 const pending=pendingDriftTurbo(c)
 assert.ok(pending>=35)
 Object.assign(c,{yaw:0,slide:0,travelHeading:undefined})
 tick([c],[{gas:1}],4*step)
 assert.equal(c.offRoad,true)
 assert.equal(c.turbo,pending)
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
test('slipstream charges when the follower, leader, or both are airborne',()=>{
 for(const [followerAir,leaderAir] of [[1,0],[0,1],[1,1]]){
  const [follower,leader]=create(['spindle','bike'])
  Object.assign(follower,{distance:10,v:23,d:0,air:followerAir})
  Object.assign(leader,{distance:24,v:23,d:0,air:leaderAir})
  tick([follower,leader],[{gas:1},{gas:1}],step)
  assert.equal(follower.draftTarget,leader.id)
  assert.ok(follower.turbo>0)
  assert.ok(slipstreamCharging(follower))
 }
})
test('drafting has separate entry and exit limits',()=>{
 const pair=create(['spindle','bike']).slice(0,2)
 function check(gap,offset=0){
  pair.forEach((c,i)=>Object.assign(c,{distance:10+i*gap,v:23,d:i*offset}))
  tick(pair,[{gas:1},{gas:1}],step)
  return pair[0].drafting
 }
 assert.equal(check(39),false)
 assert.equal(check(37),true)
 // 39 stations here span 39.95 metres, inside the 41 m release limit.
 assert.equal(check(39),true)
 assert.equal(check(40),false)
 assert.equal(check(42),false)
 assert.equal(check(20,2.7),true)
 assert.equal(check(20,3),true)
 assert.equal(check(20,3.3),false)
})
test('a rear impact damages both and throws the lighter bike harder',()=>{
 const pair=create(['bellows','bike']).slice(0,2)
 pair.forEach((c,i)=>Object.assign(c,{distance:12+i*3,v:i?12:28,d:0}))
 tick(pair,[{gas:1},{gas:1}],step)
 assert.ok(pair.every(c=>c.damage>0&&c.skid>0))
 assert.ok(Math.abs(pair[1].slide)>Math.abs(pair[0].slide))
})
test('opponent impacts preserve drift charge and let the same drift keep charging',()=>{
 const [c,rival]=create(['spindle','spindle'])
 Object.assign(c,{distance:12,d:0,v:28,travelHeading:bearing(12,'main')-.5,driftCharge:35})
 Object.assign(rival,{distance:15,d:0,v:12})
 tick([c,rival],[{gas:1},{gas:1}],step)
 assert.ok(c.hit>0&&c.damage>0&&c.drifting)
 assert.ok(c.driftCharge>35)
 const pending=c.driftCharge
 tick([c],[{gas:1}],2*step)
 assert.ok(c.hit>0&&c.drifting)
 assert.ok(c.driftCharge>pending)
})
test('reaching full damage cuts grip for three seconds without retriggering at full damage',()=>{
 const [c,rival]=create(['spindle','spindle'])
 const collide=time=>{
  Object.assign(c,{distance:12,v:28,d:0,yaw:0,slide:0,travelHeading:undefined,hit:0})
  Object.assign(rival,{distance:15,v:12,d:0,yaw:0,slide:0,travelHeading:undefined,hit:0})
  tick([c,rival],[{gas:1},{gas:1}],time)
 }
 c.damage=maxVehicleDamage-1
 collide(step)
 assert.equal(c.damage,maxVehicleDamage)
 assert.equal(c.gripLossTicks,180)
 for(let n=1;n<180;n++)tick([c],[{}],(n+1)*step)
 assert.equal(c.gripLossTicks,1)
 collide(181*step)
 assert.equal(c.gripLossTicks,0)
 assert.ok(c.hit>0)
})
test('full damage costs exactly five percent of dry top speed',()=>{
 const speed=damage=>{
  const c=create(['spindle'])[0]
  // Use the level right lane to isolate the damage penalty from the left-side dip.
  Object.assign(c,{damage,distance:1,v:tune.base/3.6-1,d:4})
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
test('gold stars award points and repair one part without changing turbo',()=>{
 const c=create(['spindle'])[0],out=[]
 Object.assign(c,{distance:91.8,d:-5,v:30,damage:3})
 const emit=(_,event,other,repaired)=>{if(event==='badge')out.push(repaired)}
 tick([c],[{gas:1}],step,emit)
 assert.equal(c.points,badgePoints);assert.equal(c.turbo,0)
 assert.equal(c.damage,1)
 c.distance=175.8;c.d=5
 tick([c],[{gas:1}],2*step,emit)
 assert.equal(c.points,2*badgePoints)
 assert.equal(c.damage,0)
 assert.deepEqual(out,[2,1])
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

test('takeoff rewards one fresh drift tap, never distance or a held brake',()=>{
 function fly(press,initial=0){
  const [c]=create(['spindle'])
  Object.assign(c,{distance:5,v:38,d:0,turbo:initial})
  let awards=0
  for(let j=-12;j<=28;j++){
   if(j===0)c.vy=10
   tick([c],[{gas:1,drift:press(j)}],(j+13)*step,(_,name)=>{if(name==='jump-turbo')awards++})
  }
  assert.ok(c.jumpMeters>12)
  return [c.turbo,awards]
 }
 assert.deepEqual(fly(()=>false),[0,0])
 assert.deepEqual(fly(()=>true),[0,0])
 assert.deepEqual(fly(j=>j===-4),[25,1])
 assert.deepEqual(fly(j=>j===0||j===5),[25,1])
 assert.deepEqual(fly(j=>j===7),[25,1])
 assert.deepEqual(fly(j=>j===14),[0,0])
 assert.deepEqual(fly(j=>j===0,90),[100,1])
})

test('a jump turbo award gives one upward kick',()=>{
 const [tapped]=create(['spindle']),[control]=create(['spindle'])
 for(const c of [tapped,control])Object.assign(c,{distance:5,v:38,air:1,vy:4,takeoffWindow:.15})
 tick([tapped],[{gas:1,drift:true}],step)
 tick([control],[{gas:1}],step)
 assert.equal(tapped.turbo,25)
 assert.ok(Math.abs(tapped.vy-control.vy-4)<1e-9)
 tick([tapped],[{gas:1}],2*step)
 tick([control],[{gas:1}],2*step)
 tick([tapped],[{gas:1,drift:true}],3*step)
 tick([control],[{gas:1}],3*step)
 assert.equal(tapped.turbo,25)
 assert.ok(Math.abs(tapped.vy-control.vy-4)<1e-9)
})

test('AI only taps the jump handbrake from 5 m/s forward',()=>{
 const c=create([])[0]
 Object.assign(c,{distance:5,d:0,air:1,vy:4,takeoffWindow:.15})
 for(const v of [-10,0,4.99,5,38]){
  c.v=v
  assert.equal(ai(c,[c]).drift,v>=5)
 }
})
test('AI uses the takeoff handbrake when it has room for turbo',()=>{
 const c=create(['spindle'])[1],events=[]
 Object.assign(c,{distance:5,d:0,v:38,air:1,vy:4,takeoffWindow:.15})
 tick([c],[],step,(_,name)=>events.push(name))
 assert.equal(c.turbo,25)
 assert.ok(c.vy>7.5)
 assert.equal(c.takeoffWindow,0)
 assert.deepEqual(events,['jump-turbo'])
})

// Approach wide, commit to the left turn, then unwind toward the straight.
function runReturn(type,start,duration,lead,drift,gas=1){
 const c=create([type])[0]
 const top=tune.base/3.6*(type==='bike'?1.04:type==='bellows'?.94:1)
 Object.assign(c,{distance:845,d:0,v:top*gas})
 let wet=false,frames=0,minSpeed=top
 while(c.distance<L&&frames<400&&!c.offRoad&&!c.damage){
  const s=c.distance,a=bearing(s,'main')
  const future=delta(bearing(s+lead,'main'),a)
  const travel=delta(c.travelHeading??a,a)
  const target=s>870&&s<912?4:0
  const commit=s>=start&&s<start+duration
  const turn=commit?-1:Math.max(-1,Math.min(1,2.5*(future-c.yaw)-1.6*travel-.08*(c.d-target)))
  tick([c],[{gas,turn,drift:drift&&commit}],frames++*step)
  wet ||= c.wet
  minSpeed=Math.min(minSpeed,c.v)
 }
 return {wet,clean:c.distance>=L&&!c.offRoad&&!c.damage,frames,speed:minSpeed/top}
}

test('Breakwater bank rewards a timed drift at full throttle without turbo',t=>{
 const saved=tune.assist
 tune.assist=0
 t.after(()=>{tune.assist=saved})
 for(const line of [['spindle',924,32,32],['miata',930,14,34],['bike',930,8,32],['bellows',924,14,34]]){
  const fast=runReturn(...line,true),wide=runReturn(...line,false)
  assert.ok(fast.clean&&!fast.wet&&fast.speed>.93,line[0])
  assert.ok(!wide.clean||(wide.wet&&wide.frames>fast.frames),line[0])
 }
})

test('Breakwater bank still allows a slower dry run without drifting',t=>{
 const saved=tune.assist
 tune.assist=0
 t.after(()=>{tune.assist=saved})
 const slow=runReturn('spindle',0,0,22,false,.72)
 assert.ok(slow.clean&&!slow.wet)
})

test('Hollow Pines AI anticipates solid obstacles and ignores cleared trees',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 const car=create([])[0]
 Object.assign(car,{distance:100,v:45,d:0})
 const open=ai(car)
 const tree={s:114,x:0,r:1,fall:0}
 hazards.push(tree)
 const blocked=ai(car)
 assert.ok(blocked.turn>open.turn)
 assert.equal(blocked.brake,1)
 tree.fall=3
 assert.deepEqual(ai(car),open)
})
test('Hollow Pines AI holds the road through the left hairpin after the bank',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 const cars=create([])
 cars[3].type='miata'
 for(let n=1;n<=3600&&cars.some(c=>c.distance<804);n++){
  tick(cars,[],n*step)
  for(const c of cars)if(c.distance>=755&&c.distance<=803)
   assert.ok(!c.offRoad,c.type+' left the road at '+c.distance)
 }
 for(const c of cars)assert.ok(c.distance>=804,c.type+' failed to exit')
})

test('Hollow Pines opens the throttle on the bank and brakes before the hairpin',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 for(const type of ['spindle','bike','miata','bellows']){
  const c=create([])[0]
  Object.assign(c,{type,distance:648,v:33,d:type==='bellows'?-4:4})
  let peak=0,braked=false
  for(let n=1;n<=1200&&c.distance<804;n++){
   if(c.distance>=680&&c.distance<755){
    peak=Math.max(peak,c.v)
    if(c.distance>710&&ai(c,[c]).brake)braked=true
   }
   tick([c],[],n*step)
   assert.ok(!c.offRoad&&!c.trail,type+' lost the road at '+c.distance)
  }
  assert.ok(peak*3.6>195&&braked&&c.distance>=804,type+' peak '+peak*3.6)
 }
})

test('Hollow Pines AI taps or holds the handbrake by vehicle and earns normal drift charge',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 const durations={}
 for(const type of ['miata','spindle','bike','bellows']){
  const c=create([])[0]
  Object.assign(c,{type,distance:755,d:-1,v:45,slide:10})
  assert.equal(ai(c,[c,{...c,distance:advanceMetres(755,2)}]).drift,false)
  assert.equal(ai(c,[c,{...c,distance:757}]).drift,ai(c,[c]).drift)
  let held=0
  const events=[]
  for(let n=1;n<=90;n++){
   tick([c],[],n*step,(_,event)=>events.push(event))
   if(c.brakeTime)held++
   assert.ok(!c.offRoad)
  }
  durations[type]=held
  if(type==='miata'){
   assert.ok(events.includes('drift-qualified')&&events.includes('drift-turbo'))
   assert.ok(c.turbo>=35)
  }else assert.equal(c.turbo,0)
 }
 assert.ok(durations.miata>durations.spindle&&durations.spindle>durations.bike)
 assert.ok(durations.bike>0&&durations.bike<=9)
 assert.equal(durations.bellows,0)
})

test('vehicle contact follows physical gaps on stretched and compressed roads',t=>{
 t.after(()=>raceCourse(false))
 for(const [forest,s,separation,hit] of [
  [true,700,2,false],[true,790,2,false],[true,820,.5,true],
  [true,845,1,false],[true,890,4,true],[false,790,3.4,false],
  [false,1079,3,true]
 ]){
  raceCourse(forest)
  const pair=create(['spindle','spindle']).slice(0,2)
  pair.forEach((c,i)=>Object.assign(c,{distance:s+i*separation,d:0,v:i?12:28}))
  tick(pair,[{gas:1},{gas:1}],step)
  assert.equal(pair[0].hit>0,hit,'station '+s)
 }
})
test('vehicles can make contact across the fork boundary but clear each other vertically',t=>{
 raceCourse(false)
 for(const air of [0,3]){
  const [rear,front]=create(['miata','spindle'])
  Object.assign(rear,{distance:339,d:-4,v:28,air})
  Object.assign(front,{distance:341,d:3,branch:'road',v:12})
  tick([rear,front],[{gas:1},{gas:1}],step)
  assert.equal(rear.hit>0,air===0)
 }
})

test('slipstream range follows metres across the Pines bank, bend and straight',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 for(const [s,gap,expected] of [[700,2,true],[700,15,false],[790,2,true],
  [790,37,false],[820,.45,false],[820,6,true],[820,7,false],[851,20,true],[890,42,true]]){
  const [f,l]=create(['bike','miata'])
  Object.assign(f,{distance:s,d:0,v:35})
  Object.assign(l,{distance:s+gap,d:0,v:35})
  tick([f,l],[{gas:1},{gas:1}],step)
  assert.equal(f.drafting,expected,'start '+s+' gap '+gap)
  assert.equal(f.turbo>0,expected)
 }
})
test('physical ranges follow each course and split lane across lap boundaries',t=>{
 t.after(()=>raceCourse(false))
 for(const forest of [true,false]){
  raceCourse(forest)
  for(const branch of forest?['main']:['main','road','water']){
   for(const s of [-3,0,364,452,664,700,754,790,852,927,L-1,2*L+5]){
    const m=trackMetres(s,branch)
    assert.ok(Math.abs(stationAtMetres(m,branch)-s)<1e-7)
    const end=advanceMetres(s,12,branch)
    assert.ok(Math.abs(trackGap(s,end+L,branch)-12)<1e-7)
    assert.ok(Math.abs(trackGap(end,s,branch)+12)<1e-7)
    let length=0,prev
    for(let i=0;i<=60;i++){
     const at=s+(end-s)*i/60
     const p=pose(at,lane(at,branch))
     if(prev)length+=Math.hypot(p.x-prev.x,p.z-prev.z)
     prev=p
    }
    assert.ok(Math.abs(length-12)<.1, [forest,branch,s,length].join(' '))
   }
  }
 }
})

test('Hollow Pines creek bed meets the floating ride at both shores',t=>{
 raceCourse(true)
 t.after(()=>raceCourse(false))
 for(const x of [-7,0,7])for(const shore of [294,316]){
  for(const hover of [true,false]){
   for(const offset of [-.01,0,.01]){
    const floor=rideSurface(ground(shore+offset,x),hover)
    assert.ok(Math.abs(floor-creekLevel)<.0001)
   }
  }
 }
})
