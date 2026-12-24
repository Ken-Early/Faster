export const tune={suspension:2,grip:3.1,angle:10,speed:12,water:.61,charge:48,gravity:25,base:220,assist:0,sensitivity:1}
const minDriftCharge=35
export function pendingDriftTurbo(c){
 return !c.ready&&c.driftCharge>=minDriftCharge?Math.min(c.driftCharge,100-c.turbo):0
}
export const badges=[[92,-5],[176,5],[293,-5],[711,5],[826,-5],[927,5]]
export const breakwaterGuardrails=[
 {start:222,end:327,offset:.65,height:2.2},
 {start:744,end:810,offset:.65,height:2.2}
]
export function guardrailHeight(rail,s){
 const endDistance=Math.min(s-rail.start,rail.end-s)
 return .25+(rail.height-.25)*smooth(endDistance/9)
}
export const badgePoints=150
export const checkpointPenalty=100
export const maxVehicleDamage=15
export const damageSpeedPenalty=damage=>.05*damage/maxVehicleDamage
export const raceScore=c=>(c.points||0)-(c.penalty||0)+(c.finish?10000+Math.max(0,60000-Math.round(c.finish*100)):0)
export function compareResults(a,b){
 if(a.left||b.left)return (b.left||Infinity)-(a.left||Infinity)
 return raceScore(b)-raceScore(a)||(a.finish&&b.finish?a.finish-b.finish:b.distance-a.distance)
}
export let forest=false
export let hazards=[]
export let skeletons=[[78,-2],[215,3],[392,-3],[482,1],[588,4],[806,-2],[1019,2]].map(([s,x])=>({s,x,cooldown:0}))
export const shortcuts=[{start:662,end:758},{start:859,end:990}]
// Intersect each track cross-section with a straight line across the bend.
function layTrail(path){
 const {start,end}=path,p=pose(start,-3),q=pose(end,-3)
 const dx=q.x-p.x,dz=q.z-p.z
 const offsets=[]
 for(let s=start;s<=end;s++){
  const m=pose(s)
  offsets.push(((m.x-p.x)*dz-(m.z-p.z)*dx)/(Math.cos(m.a)*dx+Math.sin(m.a)*dz))
 }
 path.center=s=>{
  const i=clamp(Math.floor(s)-start,0,offsets.length-2)
  return offsets[i]+(offsets[i+1]-offsets[i])*clamp(s-start-i,0,1)
 }
}
export function trailAt(s){
 return shortcuts.find(path=>path.center&&s>=path.start&&s<=path.end)
}
export function selectForest(enabled){
 forest=enabled
 if(!enabled||hazards.length)return
 for(const path of shortcuts)layTrail(path)
 function add(s,x,rock,r){
  const path=trailAt(s)
  if(path&&Math.abs(x-path.center(s))<5.5+r)return
  const p=pose(s,x)
  hazards.push({s,x,rock,r,p,fall:0,dir:0})
 }
 for(let i=0;i<180;i++){
  const s=i*6
  for(const side of [-1,1]){
   const n=i*7+side*3
   if(s>440&&s<520||s>290&&s<320)continue
   const rock=n%5===0
   add(s+side*1.3,side*(10.5+2*Math.sin(n*13.3)),rock,rock?1.35:.53)
   add(s+2,side*(16+4*Math.cos(n*4.56)),false,.42)
  }
 }
 for(const [s,x] of [[58,6],[147,-6],[230,6],[350,-6],[400,6],[560,6],[695,-6],[790,6],[902,-6],[985,6]])add(s,x,true,1.42)
}
// Leave a straight landing and steering zone after each crest.
// Course position, lateral offset, half-width (0 spans the road), height.
export const bumps=[
 [124,0,0,.85],
 [675,-4,4,.95],
 [856,0,0,.85],[1039,-4,4,1.1]
]
export function bump(s,x){
 s=wrap(s)
 const fork=s>=340&&s<=660
 const roadCenter=fork?lane(s,'road'):0
 const roadHalfWidth=fork?7:width(s)
 const pavement=roadHalfWidth-Math.abs(x-roadCenter)
 if(pavement<=0)return 0
 let h=0
 for(const [at,d,w,amp] of bumps){
  if(Math.abs(s-at)<6)h+=amp*Math.cos((s-at)*Math.PI/12)**2*(w?Math.cos(Math.min(1,Math.abs(x-d)/w)*Math.PI/2)**2:1)
 }
 return h*smooth(pavement/1.5)
}
export const seaLevel=.41
export const creekLevel=.015
export function rideSurface(terrain,hover){
 return hover&&terrain.wet?Math.max(terrain.height,forest?creekLevel:seaLevel):terrain.height
}
export function ground(s,x){
 s=wrap(s)
 if(forest){
  const a=rad(s),edge=Math.abs(x)-8,path=trailAt(s)
  const gap=path?Math.abs(x-path.center(s)):Infinity
  const trail=gap<4.3&&x< -8
  const creek=Math.abs(s-305)
  const dry=smooth((creek-11)/27)
  let hill=6+4*Math.sin(3*a)+2.8*Math.sin(5*a)+.14*clamp(x,-12,12)*Math.sin(6*a)
  // Staggered low lanes with a continuous, driveable cross-slope.
  for(const [start,side,depth] of lowLanes){
   if(s>start&&s<start+94)hill-=depth*smooth((s-start)/24)*smooth((start+94-s)/24)*smooth((side*x+.65)/6.7)
  }
  // Keep small rubble within suspension travel so the tires stay loaded.
  const rough=.022*Math.sin(s*.52+x*.35)*Math.cos(x*.86)+smooth(edge/10)*smooth((gap-4)/4)*(1.4+Math.sin(s*.26+x*.3))
  return {height:(hill+rough)*dry-.24*(1-dry),edge:trail?-1:edge,trail,wet:creek<=11,dirt:trail||s>=610&&s<688,b:'main'}
 }
 const fork=s>=340&&s<=660
 const left=fork?lane(s,'road'):-0,right=fork?lane(s,'water'):0,w=fork?7:width(s)
 const gap=right-left-2*w
 const mid=fork&&x>left+w&&x<right-w
 const b=fork?(x<(left+right)/2?'road':'water'):'main'
 const edge=Math.min(Math.abs(x-left),Math.abs(x-right))-w
 const bank=(b==='water'?0:bankSlope(s))*(x-lane(s,b))
 const h=mid?surface(s,'road')+(surface(s,'water')-surface(s,'road'))*smooth((x-left-w)/gap)+bankSlope(s)*w*(1-smooth((x-left-w)/gap)):surface(s,b)+bank
 const fall=mid?0:smooth(edge/10)
 // A shallow shelf runs along both shores. The seabed falls away gradually.
 const bed=.05-.66*smooth((edge-12)/14)
 const sandbar=fork&&x>right+w?.63*hill(edge,4.5,4.5)*split(s):0
 const height=h+(bed-h)*fall+bump(s,x)+sandbar
 const channelBeach=fork&&x>=right-w
 const beachShelf=edge>0&&height<seaLevel+1.1
 return {height,edge,wet:height<seaLevel,sand:channelBeach||beachShelf,b}
}
export const L=1080, step=1/60, clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const lowLanes=[[105,1,2.45],[337,-1,2.7],[516,1,2.3],[761,-1,2.6]]
export const wrap=s=>(s%L+L)%L
const rad=s=>s*Math.PI*2/L
function point(s){
 if(forest){
  const a=rad(s),r=161+16*Math.cos(3*a)+7*Math.sin(5*a)
  return [r*Math.sin(a),.94*r*Math.cos(a)]
 }
 const a=rad(s), originalRadius=165+14*Math.sin(3*a)**2+10*Math.sin(5*a)*Math.sin(a)
 // Push the Dock exit seaward and spread the left turn over a longer arc.
 const blend=(center,span)=>Math.max(0,1-((s-center)/span)**2)**3
 const r=originalRadius+(180-originalRadius)*.6*blend(270,100)+4*blend(252,90)
 return [r*Math.sin(a),r*Math.cos(a)]
}
function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t)}
export function split(s){return smooth((s-340)/68)*smooth((660-s)/68)}
export function width(s){return 9+5*smooth((s-260)/80)*smooth((740-s)/80)}
export function lane(s,b){
 if(b==='main')return 0
 const f=split(s)
 return b==='water'?7+f*6:-7-f*(10+8*Math.sin((s-400)/30))
}
function hill(s,center,radius){
 return Math.abs(s-center)>=radius?0:Math.cos((s-center)*Math.PI/(2*radius))**2
}
function bankSlope(s){
 return .39*hill(s,140,57)-.19*hill(s,191,35)+.40*hill(s,270,73)+.46*hill(s,462,92)-.36*hill(s,570,72)+.42*hill(s,772,75)-.43*hill(s,960,85)
}
export function surface(s,b){
 const f=split(s)
 const main=2.1+13*hill(s,151,78)+5*hill(s,260,79)+17*hill(s,765,88)+22*hill(s,943,110)
 return main*(1-f)+(b==='water'?.05:6+23*hill(s,494,113))*f
}
export function pose(distance,d=0,b='road'){
 const s=wrap(distance), [x,z]=point(s),[u,v]=point(s+.1),a=Math.atan2(v-z,u-x)
 return {x:x-d*Math.sin(a),z:z+d*Math.cos(a),y:ground(s,d).height,a}
}
export function bearing(distance,b){
 const s=wrap(distance),p=pose(s,lane(s,b),b),q=pose(s+.5,lane(s+.5,b),b)
 return Math.atan2(q.z-p.z,q.x-p.x)
}
export function delta(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
export const breakwaterArrowPosts=[]
for(const [start,end,branch] of [[0,340,'main'],[340,660,'road'],[660,L,'main']]){
 for(const side of [-1,1])for(let s=start+12;s<end;s+=24){
  const curve=delta(bearing(s+22,branch),bearing(s,branch))
  if(Math.abs(curve)<=.09||side*curve>=0||s<=30||Math.abs(s-340)<=40)continue
  const lateral=lane(s,branch)+side*(branch==='main'?width(s):7)
  const point=pose(s,lateral,branch)
  const rail=side===1&&breakwaterGuardrails.find(r=>s>=r.start&&s<=r.end)
  const railTop=rail?ground(s,width(s)+rail.offset).height+guardrailHeight(rail,s):point.y
  const panelHeight=Math.max(1.84,railTop-point.y+.96)
  breakwaterArrowPosts.push({id:breakwaterArrowPosts.length,s,branch,side,panelHeight,...point})
 }
}
function hitArrowPosts(c,s,oldX,at,x,heading,emit){
 if(!c.brokenArrowPosts||c.ghost||Math.abs(c.v)<3)return
 const speed=Math.abs(c.v)
 const radius=c.type==='bike'?.58:1.10
 for(const sign of breakwaterArrowPosts){
  if(Math.abs(at-sign.s)>5||c.brokenArrowPosts.has(sign.id))continue
  const from=pose(s,oldX),to=pose(at,x)
  const dx=Math.cos(heading),dz=Math.sin(heading)
  // Sweep a capsule through the tick, including the vehicle's nose and tail.
  const ax=from.x-1.05*dx,az=from.z-1.05*dz
  const ux=to.x+1.42*dx-ax,uz=to.z+1.42*dz-az
  const t=clamp(((sign.x-ax)*ux+(sign.z-az)*uz)/Math.max(.01,ux*ux+uz*uz),0,1)
  const aboveBase=from.y+(to.y-from.y)*t+c.air-sign.y
  if(Math.hypot(sign.x-ax-ux*t,sign.z-az-uz*t)>radius||aboveBase < -1.15||aboveBase>sign.panelHeight+.65)continue
  c.brokenArrowPosts.add(sign.id)
  c.v*=.94
  emit(c,'arrow-post',sign,speed)
 }
}
// Project a straight world-space displacement back onto the curved course grid.
export function manualMove(s,x,heading,distance){
 const p=pose(s,x),tx=p.x+distance*Math.cos(heading),tz=p.z+distance*Math.sin(heading)
 let ds=0
 for(let j=0;j<3;j++){
  const q=pose(s+ds,x),r=pose(s+ds+.01,x)
  const ca=Math.cos(q.a),sa=Math.sin(q.a)
  const scale=((r.x-q.x)*ca+(r.z-q.z)*sa)*100
  if(Math.abs(scale)<.001)break
  ds+=clamp(((tx-q.x)*ca+(tz-q.z)*sa)/scale,-3,3)
  x+=(tz-q.z)*ca-(tx-q.x)*sa
 }
 return {ds,x}
}
function applyDamage(c,amount){
 const damage=Math.min(maxVehicleDamage,c.damage+amount)
 if(c.damage<maxVehicleDamage&&damage===maxVehicleDamage)c.gripLossTicks=3/step
 c.damage=damage
}
function forestContact(c,assisted,emit){
 const p=pose(c.distance,c.d),angle=p.a+c.yaw
 const travel=assisted?angle:c.travelHeading
 const vx=Math.cos(travel)*c.v,vz=Math.sin(travel)*c.v
 for(const h of hazards){
  if(h.fall>=2.25||Math.abs(wrap(c.distance-h.s+L/2)-L/2)>25)continue
  const log=h.fall>.72
  if(h.fall&&!log)continue
  let dx=p.x-h.p.x,dz=p.z-h.p.z
  if(log){
   const u=Math.cos(h.dir),v=Math.sin(h.dir),along=clamp(dx*u+dz*v,0,9)
   dx-=u*along;dz-=v*along
   if(c.air>.5||c.lastLog===h||dx*dx+dz*dz>1.6)continue
   c.lastLog=h;c.v*=.84;c.air=.04;c.vy=2.7;c.skid=.22;c.yaw+=Math.sign(h.x)*.075
   emit(c,'land');return
  }
  const radius=h.r+(c.type==='bike'?.48:.9)
  const dy=h.rock?p.y+c.air+.6-h.p.y-h.r*.63:0
  const dist=Math.hypot(dx,dz)
  if(dist*dist+dy*dy>=radius*radius)continue
  let nx=dist?dx/dist:-Math.cos(angle),nz=dist?dz/dist:-Math.sin(angle)
  const speed=-(nx*vx+nz*vz)
  if(h.rock){
   const normal=Math.atan2(nz,nx)
   const push=manualMove(c.distance,c.d,normal,Math.sqrt(radius*radius-dy*dy)-dist+.005)
   c.distance+=push.ds;c.d=push.x
   if(speed<=0)return
   // Remove inward velocity. A glancing blow keeps the tangent component.
   const tangent=-nz*vx+nx*vz
   const along=(Math.sign(tangent)||1)*Math.max(Math.abs(tangent),speed*.38)
   const out=Math.atan2(nz*speed*.055+nx*along,nx*speed*.055-nz*along)
   c.v=Math.min(Math.abs(c.v),Math.hypot(along,speed*.055)+speed*.13)
   // Slide the velocity around the stone without whipping the chase camera sideways.
   const road=bearing(c.distance,'main')
   const deflection=clamp(delta(out,angle)*.3,-.29,.29)
   c.yaw=delta(angle+deflection,road)
   c.slide=c.v*Math.sin(out-road)
   if(!assisted)c.travelHeading=out
   c.obstacleSlide=.46
  }else{
   if(speed<.2)continue
   h.fall=.001;h.dir=Math.atan2(vz,vx)-Math.sign(h.x)*.65
   c.v*=c.hit?.95:.76;c.yaw+=clamp((nz*Math.cos(angle)-nx*Math.sin(angle))*.21,-.16,.16)
   c.obstacleSlide=.52
  }
  if(!c.hit&&(!h.rock||speed>1)){
   c.hit=.42;c.skid=h.rock?.16:.26
   applyDamage(c,speed>17?2:1)
   emit(c,'hit')
  }
  return
 }
}
// Durable Objects may share an isolate. Bind each race's mutable course
// state before every synchronous simulation callback.
export function raceCourse(enabled){
 const trees=[],bones=skeletons.map(({s,x})=>({s,x,cooldown:0}))
 function activate(){forest=enabled;hazards=trees;skeletons=bones}
 activate()
 selectForest(enabled)
 return activate
}
export function shuffledStartGrid(count,staggered=false){
 const slots=Array.from({length:count},(_,i)=>({
  distance:staggered?(i<2?-1:-7):-5,
  d:staggered?(i%2?3.3:-3.3):(i-(count-1)/2)*3.3,
  place:i+1
 }))
 for(let i=slots.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  const slot=slots[i]
  slots[i]=slots[j]
  slots[j]=slot
 }
 return slots
}
export function create(types){
 for(const bones of skeletons)bones.cooldown=0
 for(const h of hazards)h.fall=0
 const brokenArrowPosts=new Set()
 return Array.from({length:4},(_,id)=>({
 brokenArrowPosts,
 id,human:id<types.length,type:types[id]||['spindle','bellows','bike','spindle'][id],
 distance:-(id<2?7:1),d:(id%2?1:-1)*3.3,v:0,yaw:0,slide:0,steer:0,
 driftCharge:0,airTurn:0,jumpMeters:0,jumpLabel:0,
 driftHeld:false,jumpBuffer:0,takeoffWindow:0,
 branch:'main',wet:false,flow:1,pulse:0,pressed:false,hit:0,clean:true,
 damage:0,gripLossTicks:0,skid:0,drafting:false,air:0,vy:0,impact:0,drift:0,reset:0,ghost:0,lap:1,finish:0,penalty:0,points:0,lastMissedCheckpoint:0,splits:[],entered:0,place:4-id,turbo:0,ready:false,offRoad:0,offRoadTicks:0,collected:new Set(),lastSafe:0,lastSafeD:(id%2?1:-1)*3.3
 }))
}
export function ai(c){
 const s=wrap(c.distance), water=c.flow>0 && (c.type==='bellows'||c.id===2)
 const target=(!forest&&s>255&&s<340)?(water?5:-5):Math.sin(s/41+c.id*2)*2.6
 const curve=delta(bearing(s+14,c.branch),bearing(s,c.branch))/14
 const speed=(26+c.id*1.2)*tune.base/115-Math.min(6,Math.abs(curve)*95)+(c.wet&&c.flow>0?10:0)
 return {turn:clamp((target-c.d)*.115-c.yaw*1.8+curve*10,-1,1),gas:c.v<speed?1:0,brake:0,
  drift:!c.finish&&!c.ready&&!c.ghost&&!c.driftHeld&&c.takeoffWindow>0&&c.air>.08,
  slowingForTurn:Math.abs(curve)>.01&&c.v>speed+.2,boost:(s>145&&s<155)||(s>790&&s<800)}
}
function chargeTurbo(c,amount,emit){
 if(c.ready||amount<=0)return 0
 const before=c.turbo
 c.turbo=Math.min(100,before+amount)
 if(c.turbo>=100){c.ready=true;emit(c,'ready')}
 return c.turbo-before
}
export function tick(cars,inputs,time,emit=()=>{}){
 const dt=step
 if(forest)for(const h of hazards)if(h.fall&&h.fall<3)h.fall+=dt
 if(forest)for(const bones of skeletons)bones.cooldown=Math.max(0,bones.cooldown-dt)
 for(const c of cars){
 const damageGrip=c.gripLossTicks>0?.45:1
 c.gripLossTicks=Math.max(0,c.gripLossTicks-1)
 const s=wrap(c.distance), lap=c.lap, i=c.human&&!c.finish?inputs[c.id]:ai(c)
 const oldX=lane(s,c.branch)+c.d
 const terrain=ground(s,oldX)
 const sled=c.type==='bellows', wet=c.wet=terrain.wet
 const startFloor=rideSurface(terrain,sled)
 const edge=terrain.edge>0
 const bike=c.type==='bike',base=tune.base/3.6*(bike?1.04:sled?.94:1)
 c.dirt=!!terrain.dirt
 const surfaceSpeed=wet&&sled?1:edge?(wet?tune.water:.83):wet?(forest?.74:.69):1
 const bellowsSurfaceBonus=sled&&!wet&&c.dirt&&!edge?.05:0
 const current=wet&&!edge&&!forest?(c.flow>0?15:sled?0:-7):0
 let max=(base*(surfaceSpeed+bellowsSurfaceBonus)+current)*(1-damageSpeedPenalty(c.damage))
 c.skid=Math.max(0,c.skid-dt)
 c.obstacleSlide=Math.max(0,(c.obstacleSlide||0)-dt)
 const previousTarget=c.draftTarget
 c.draftTarget=null
 let nearest=Infinity
 if(!c.ghost&&!c.finish&&c.v>10)for(const o of cars){
  if(o===c||o.finish||o.ghost||o.v<10||o.branch!==c.branch)continue
  const gap=wrap(o.distance-c.distance)
  // A little extra clearance on exit prevents chatter at the edge of a wake.
  const held=o.id===previousTarget
  if(gap>3&&gap<nearest&&gap<(held?41:38)&&Math.abs(o.d-c.d)<1.8+gap*.05+(held?.35:0)){
   nearest=gap;c.draftTarget=o.id
  }
 }
 c.drafting=c.draftTarget!==null
 c.hit=Math.max(0,c.hit-dt);c.ghost=Math.max(0,c.ghost-dt)
 c.pulse=Math.max(0,c.pulse-dt)
 if((!c.air||sled)&&i.boost&&!c.pressed&&c.ready&&c.v>1&&!c.pulse){
 c.pulse=.95;c.turbo=0;c.ready=false;c.v+=10;emit(c,'boost')
 }
 c.pressed=i.boost
 c.trail=!!terrain.trail
 c.trailPower=c.trail&&(c.pulse>0||c.trailPower)
 if(c.trail)max*=c.trailPower?1.1:.46
 const assisted=!c.human||c.finish||tune.assist
 const a=bearing(s,c.branch),heading=a+c.yaw
 const sensitivity=c.human&&!c.finish?(c.sensitivity??tune.sensitivity):1
 const turn=i.turn||0
 const signedSlip=assisted?delta(c.yaw,Math.atan2(c.slide,c.v*Math.cos(c.yaw))):delta(heading,c.travelHeading??heading)
 const counter=!c.air&&c.v>tune.speed&&turn*signedSlip<0&&Math.abs(signedSlip)>.1
 const player=c.human&&!c.finish
 c.steer+=(turn-c.steer)*(player?(counter?.38:!turn?.26:.16):.16)
 const lock=player&&!counter?c.steer*(.38+.62*Math.abs(c.steer)):c.steer
 const command=lock*sensitivity
 const handbrake=!!i.drift&&!c.air
 // Buffer a fresh button edge just before takeoff. Held drifts cannot retrigger.
 const driftPress=i.drift&&!c.driftHeld
 c.jumpBuffer=driftPress&&(!c.air||c.takeoffWindow>0) ? .15 : Math.max(0,c.jumpBuffer-dt)
 c.driftHeld=!!i.drift
 // AI uses its speed target to slow for bends. Hold the signal through short input gaps.
 const brakeSignal=i.drift||(i.brake&&c.v>=0)||(i.slowingForTurn&&!c.air)
 c.brakeLightTime=brakeSignal?.14:Math.max(0,(c.brakeLightTime||0)-dt)
 c.braking=c.brakeLightTime>0
 c.brakeTime=handbrake?(c.brakeTime||0)+dt:0
 const driftAssist=handbrake&&c.v>tune.speed&&Math.abs(turn)>.12&&!counter
 // A tap breaks rear traction. Holding the brake progressively sheds speed.
 const entry=driftAssist?clamp(1-(c.brakeTime-.12)/.24,0,1):0
 c.slideHold=driftAssist?.2:counter||!turn||c.air||c.v<=tune.speed?0:Math.max(0,(c.slideHold||0)-dt)
 const sliding=c.slideHold>0
 const target=i.brake?-6:i.gas?max*i.gas+(c.pulse?8:0):0
 const engine=bike?12.5:sled?10:c.type==='miata'?12:11
 // Rear tires share traction between propulsion and cornering.
 let traction=1
 if(!sled&&!c.air&&(i.gas||i.brake)){
  const tireGrip=offset=>{
   const rear=manualMove(s,lane(s,c.branch)+c.d,heading-Math.atan2(offset,1.21),-Math.hypot(1.21,offset))
   const g=ground(s+rear.ds,rear.x)
   return g.wet?.54:g.edge>0?.78:1
  }
  const halfTrack=c.type==='miata'?.82:.984
  traction=bike?tireGrip(0):(tireGrip(-halfTrack)+tireGrip(halfTrack))*.5
  traction*=c.skid?.42:1
 }
 // Give trailing racers more forward acceleration without changing the speed target.
 const catchUp=i.gas&&!i.brake&&!c.finish&&c.v>=0&&c.v<max?1+.08*(c.place-1):1
 const bogged=c.trail&&!c.trailPower
 const drive=c.air||handbrake?0:clamp((target-c.v)/dt,-(i.brake?(c.v>0?18:engine*traction):bogged?27:edge?24:i.gas?6:4),engine*traction*catchUp)
 c.power=handbrake?0:i.brake&&c.v<=0?-1:i.brake?0:c.pulse?1:i.gas||0
 c.fanBias=sled?clamp(command*.55,-.85,.85):0
 const thrust=sled?engine*c.power:0
 const leftThrust=thrust*.5*(1+c.fanBias),rightThrust=thrust-leftThrust
 const powered=c.power*drive>0
 const push=powered&&!assisted?delta(heading,c.travelHeading??heading):0
 const longitudinal=c.v+drive*dt*Math.cos(push),lateral=drive*dt*Math.sin(push)
 if(lateral&&Math.abs(c.v)>.1){
  // The signed speed and heading must use the direction after acceleration.
  // Reusing the old sign can rotate the heading almost 180° as speed crosses zero.
  const direction=longitudinal===0?Math.sign(c.v):Math.sign(longitudinal)
  c.travelHeading+=Math.atan2(lateral*direction,longitudinal*direction)
  c.v=direction*Math.hypot(longitudinal,lateral)
 }else c.v=longitudinal
 if(!c.air){
  const x=lane(s,c.branch)+c.d
  const before=assisted?pose(s-1,lane(s-1,c.branch)+c.d):manualMove(s,x,heading,-1)
  const after=assisted?pose(s+1,lane(s+1,c.branch)+c.d):manualMove(s,x,heading,1)
  if(!assisted||sled){
   before.y=rideSurface(ground(assisted?s-1:s+before.ds,assisted?lane(s-1,c.branch)+c.d:before.x),sled)
   after.y=rideSurface(ground(assisted?s+1:s+after.ds,assisted?lane(s+1,c.branch)+c.d:after.x),sled)
  }
  const horizontal=assisted?Math.hypot(after.x-before.x,after.z-before.z):1
  const grade=Math.atan2(after.y-before.y,2*horizontal)
  // Gravity accelerates downhill and resists the engine uphill, in either gear.
  c.v-=tune.gravity*Math.sin(grade)*dt
  // Ease off as speed drops. Braking through zero must never engage reverse.
  if(handbrake){
   const decel=i.brake?18:8+6*clamp(Math.abs(c.v)/32,0,1)-
    (driftAssist?6*clamp((.72-c.brakeTime)/.38,0,1):0)
   c.v-=clamp(c.v,-decel*dt,decel*dt)
  }
 }
 const next=bearing(s+1,c.branch)
 const k=delta(next,a), speed=Math.min(1,Math.abs(c.v)/6)
 // Bicycle model. Reduce lock as speed rises and use the same angle for the mesh.
 const wheelbase=c.type==='miata'?2.42:2.84
 let frontGrip=1
 if(!forest&&!sled&&terrain.edge>-3){
  const forward=c.type==='miata'?1.21:1.63
  const offsets=c.type==='miata'?[-.82,.82]:[0]
  const x=lane(s,c.branch)+c.d
  const contacts=c.frontContacts??=[]
  frontGrip=offsets.reduce((sum,offset,index)=>{
   const wheel=manualMove(s,x,heading+Math.atan2(offset,forward),Math.hypot(offset,forward))
   const floor=ground(s+wheel.ds,wheel.x).height
   const previous=contacts[index]
   const predicted=previous?previous.height+(previous.velocity-tune.gravity*dt)*dt:floor
   const height=c.ghost>.73?floor:Math.max(floor,predicted)
   contacts[index]={height,velocity:!previous||c.ghost>.73?0:clamp((height-previous.height)/dt,-30,12)}
   return sum+1-clamp((height-floor-.045)/.23,0,1)
  },0)/offsets.length
 }else c.frontContacts=undefined
 c.frontAngle=sled?0:Math.atan(command*wheelbase*(bike?2.25:c.type==='miata'?2:1.8)/Math.max(8,Math.abs(c.v)))
 const fanTurn=command*speed*1.15+(leftThrust-rightThrust)*.527*.16
 // A small midair correction changes the nose more than the flight path.
 const airControl=sled?1.5:1
 const airLimit=.31*airControl
 const airInput=c.air&&player?clamp(c.airTurn+turn*dt*.52*airControl,-airLimit,airLimit)-c.airTurn:0
 c.airTurn+=airInput
 const wheelTurn=sled?fanTurn:c.v*Math.tan(c.frontAngle)/wheelbase
 // Rotate the tail on entry, then ease steering as slip builds to avoid a spin.
 const catchSlide=sliding?clamp((Math.abs(signedSlip)-.36)/.29,0,1):0
 const steering=c.air?airInput:dt*(wheelTurn*(1-.65*catchSlide)+entry*turn*.64*sensitivity)*frontGrip*damageGrip
 c.yaw=assisted?clamp(c.yaw+steering-dt*(c.yaw*2.9+k*c.v*.62),-1.45,1.45):delta(c.yaw+steering,0)
 const grit=tune.grip*(c.trailPower?1:c.dirt?(sled?.82:.55):1)
 const rearLoad=!sled&&c.v>tune.speed&&!counter?Math.max(0,c.power)**2*Math.abs(lock):0
 const surfaceGrip=wet?(bike?.55:.7):sled?.85:1
 const grip=grit*(c.obstacleSlide?(counter?2.2:1.35):c.skid?.14:counter?2.2:sliding?.27+.28*catchSlide:bike?1.2:1)*surfaceGrip*(1-.26*rearLoad)*(.35+.65*frontGrip)*damageGrip
 if(assisted){
  c.travelHeading=undefined
  if(c.air)c.slide+=airInput*.45*c.v
  if(!c.air)c.slide+=(Math.sin(c.yaw)*c.v-c.slide)*(1-Math.exp(-dt*grip))
 }else{
  c.travelHeading??=heading
  c.travelHeading+=airInput*.45
  if(!c.air)c.travelHeading+=delta(a+c.yaw,c.travelHeading)*(1-Math.exp(-dt*grip))
  c.slide=c.v*Math.sin(c.travelHeading-a)
 }
 const forward=c.v*Math.cos(c.yaw)
 const slip=Math.abs(assisted?delta(c.yaw,Math.atan2(c.slide,forward)):delta(a+c.yaw,c.travelHeading))
 const excess=slip-tune.angle*Math.PI/180
 c.drifting=!c.air&&!c.obstacleSlide&&c.v>tune.speed&&excess>0
 // Excess lateral speed drives the strength of the wake, smoke and tire sound.
 c.drift=c.drifting?clamp(Math.sin(excess)*c.v/9,0,1):0
 if(!c.pulse&&c.drafting)chargeTurbo(c,dt*.75*27,emit)
 if(c.drifting&&!c.pulse&&!c.ready&&!c.ghost&&!c.finish){
  const before=c.driftCharge
  c.driftCharge+=dt*.5625*tune.charge*clamp(slip*4,.6,2)
  if(before<minDriftCharge&&c.driftCharge>=minDriftCharge)emit(c,'drift-qualified')
 }
 const p=pose(s,lane(s,c.branch),c.branch),q=pose(s+1,lane(s+1,c.branch),c.branch)
 const metric=clamp(Math.hypot(q.x-p.x,q.z-p.z),.65,1.55)
 const move=assisted?null:manualMove(s,lane(s,c.branch)+c.d,c.travelHeading,dt*c.v)
 const ds=assisted?dt*forward/metric:move.ds
 const prev=c.distance
 c.distance=assisted?Math.max((lap-1)*L-8,c.distance+ds):c.distance+ds
 if(assisted)c.d+=c.slide*dt
 else c.d=move.x-lane(wrap(c.distance),c.branch)
 if(!c.finish&&!c.ghost&&c.branch==='main'&&ds>0&&c.air<1.9){
  badges.forEach(([at,offset],id)=>{
   const line=(lap-1)*L+at
   if(prev<line&&c.distance>=line&&!c.collected.has(id)&&Math.abs(c.d-offset)<1.85){
    c.collected.add(id)
    c.points+=badgePoints
    const repaired=Math.min(c.damage,2)
    c.damage-=repaired
    emit(c,'badge',undefined,repaired)
   }
  })
 }
 const t=wrap(c.distance)
 if(!forest&&s<340&&t>=340&&ds>0&&t<400){
 c.branch=c.d>=0?'water':'road';c.d+=c.branch==='water'?-7:7
 c.entered=time;c.clean=true;emit(c,'fork')
 }
 if(!forest&&s<660&&t>=660&&ds>0&&t<700){
 if(!c.finish)c.splits.push({route:c.branch,time:time-c.entered,clean:c.clean})
 c.d+=c.branch==='water'?7:-7;c.branch='main'
 
 }
 if(!forest&&ds<0&&((s>=340&&t<340)||(s>=660&&t<660))){
  if(assisted){c.distance=prev;c.v=0}
  else{
   c.branch=t<340?'main':ground(t,move.x).b
   c.d=move.x-lane(t,c.branch)
  }
 }
 let at=wrap(c.distance),x=lane(at,c.branch)+c.d,g=ground(at,x)
 if(!forest&&at>=340&&at<660&&g.b!==c.branch&&g.edge<=0){
  c.branch=g.b;c.d=x-lane(at,c.branch)
 }
 if(!assisted)c.yaw=delta(a+c.yaw,bearing(at,c.branch))
 const guardrail=forest?null:breakwaterGuardrails.find(rail=>at>=rail.start&&at<=rail.end)
 if(guardrail){
  const railX=width(at)+guardrail.offset
  const clearance=bike?.65:1.15
  const limit=railX-clearance
  // Catch cars overlapping the road-facing side, including low jumps.
  if(x>limit&&x<railX+clearance&&startFloor+c.air<ground(at,railX).height+guardrailHeight(guardrail,at)){
   c.d=x=limit
   g=ground(at,x)
   c.slide=Math.min(0,c.slide)
   if(!assisted){
    const tangent=pose(at,x).a
    const outward=Math.sin(delta(c.travelHeading,tangent))
    if(outward>0){
     c.v*=1-.2*outward
     c.travelHeading=tangent+(Math.cos(delta(c.travelHeading,tangent))<0?Math.PI:0)
     c.yaw*=.8
    }
   }
  }
 }
 if(!forest&&!c.finish)hitArrowPosts(c,s,oldX,at,x,a+c.yaw,emit)
 if(forest&&!c.ghost&&!c.finish){
  forestContact(c,assisted,emit)
  at=wrap(c.distance);g=ground(at,c.d)
  if(c.air<1.95&&Math.abs(c.v)>1)for(const bones of skeletons){
   if(!bones.cooldown&&Math.abs(at-bones.s)<1.65&&Math.abs(c.d-bones.x)<(bike?.87:1.38)){
    bones.cooldown=9
    emit(c,'bones',bones)
   }
  }
 }
 c.offRoad=g.edge>0
 const checkpoints=forest?[lap*L]:[(lap-1)*L+340,(lap-1)*L+660,lap*L]
 if(!c.finish&&ds>0&&c.offRoad)for(const checkpoint of checkpoints){
  if(prev<checkpoint&&c.distance>=checkpoint&&checkpoint>c.lastMissedCheckpoint){
   c.lastMissedCheckpoint=checkpoint
   c.penalty+=checkpointPenalty
   c.clean=false
   emit(c,'penalty')
  }
 }
 if(c.offRoad)c.clean=false
 if(c.offRoad&&i.reset){
  c.d=0;c.slide=c.yaw=0;c.travelHeading=undefined;c.v=Math.max(0,c.v*.43);c.ghost=.75;c.pulse=0;c.offRoad=false;c.drifting=false;c.cam=undefined;emit(c,'reset')
 }
 // Keep upward velocity when the ground rolls away under the chassis.
 const contact=ground(at,lane(at,c.branch)+c.d),floor=rideSurface(contact,sled)
 const rise=(floor-startFloor)/dt
 const height=startFloor+c.air+c.vy*dt-.5*tune.gravity*dt*dt
 const dropOff=!forest&&!sled&&contact.edge>0&&rise<c.vy-.85
 c.jumpLabel=Math.max(0,c.jumpLabel-dt)
 if(c.air&&c.ghost<=.73){
  c.jumpMeters+=Math.abs(c.v)*dt
  if(c.jumpMeters>12)c.jumpLabel=1
 }
 c.impact=Math.max(0,c.impact-4*dt)
 if(c.ghost>.73){
  c.takeoffWindow=c.jumpBuffer=0
  c.air=c.vy=c.impact=c.airTurn=c.jumpLabel=0;c.drift=0
 }else if(height>floor&&(c.air>0||dropOff||c.vy>1.4&&(!forest||height-floor>.006))){
  if(!c.air){
   c.airTurn=c.jumpMeters=c.jumpLabel=0
   c.takeoffWindow=.18
  }
  c.air=height-floor;c.vy-=tune.gravity*dt
  // Ignore tiny contact gaps. Consume the window even if the bar is full.
  if(c.takeoffWindow>0&&c.jumpBuffer>0&&c.air>.08&&!c.ghost&&!c.finish){
   c.takeoffWindow=c.jumpBuffer=0
   if(chargeTurbo(c,25,emit)>0){
    c.vy+=4
    emit(c,'jump-turbo')
   }
  }
  c.takeoffWindow=Math.max(0,c.takeoffWindow-dt)
  c.drift=0;c.drifting=false
 }else{
  if(c.air)c.jumpBuffer=0
  c.takeoffWindow=0
  if(c.air>0&&rise-c.vy>3){
   c.impact=clamp((rise-c.vy)/10,0,1)
   const dust=!g.wet&&c.jumpMeters>=6?c.impact:0
   emit(c,'land',undefined,dust)
  }
  c.vy=clamp(rise,-14,11);c.air=0
 }
 if(c.distance>=lap*L&&lap===3&&!c.finish&&c.offRoad){
  // Restore finishers to the road with enough room to approach the line again.
  c.distance=lap*L-2.5
  c.d=0;c.slide=c.yaw=0;c.travelHeading=undefined
  c.v=Math.max(0,c.v*.43);c.ghost=.75;c.pulse=0
  c.offRoad=false;c.drifting=false;c.cam=undefined
  c.air=c.vy=c.impact=c.airTurn=c.jumpLabel=0
  emit(c,'reset')
 }
 if(c.distance>=lap*L){
 if(lap===3&&!c.finish){c.finish=time-dt*(c.distance-3*L)/ds;emit(c,'finish')}
 else if(!c.finish){c.lap++;c.collected.clear();c.flow=c.lap===2?-1:1;emit(c,'lap')}
 }
 }
 for(const c of cars)for(const o of cars){
 if(Math.abs(c.air-o.air)>1.3||o.id<=c.id||c.finish||o.finish||c.ghost||o.ghost||c.branch!==o.branch)continue
 const gap=wrap(c.distance-o.distance+L/2)-L/2,side=c.d-o.d
 const radius=r=>r.type==='bike'?.54:r.type==='miata'?.97:1.16
 const sx=radius(c)+radius(o)-Math.abs(side),sz=3.45-Math.abs(gap)
 if(sx<=0||sz<=0)continue
 const mass=r=>r.type==='bike'?.58:r.type==='bellows'?1.32:1
 const a=mass(o)/(mass(c)+mass(o)),b=1-a
 const sign=side>=0?1:-1
 const end=sz<sx,normal=gap>=0?1:-1
 const closing=Math.max(0,end?(o.v-c.v)*normal:(o.slide-c.slide)*sign)
 if(end){
  c.v+=normal*closing*1.25*a;o.v-=normal*closing*1.25*b
 }else{
  c.d+=sign*sx*a;o.d-=sign*sx*b
 }
 const kick=sign*(end?.38:1.32)*closing
 c.slide+=kick*a;o.slide-=kick*b
 if(c.travelHeading!==undefined)c.travelHeading+=Math.atan2(kick*a,Math.max(5,Math.abs(c.v)))*Math.cos(c.yaw)
 if(o.travelHeading!==undefined)o.travelHeading-=Math.atan2(kick*b,Math.max(5,Math.abs(o.v)))*Math.cos(o.yaw)
 if(closing>2.2){
  if(!c.hit||!o.hit)emit(c,'collision',o,closing)
  for(const [r,weight,dir] of [[c,a,sign],[o,b,-sign]]){
   if(r.hit)continue
   r.hit=.44;r.skid=.36;r.yaw+=dir*weight*Math.min(.52,closing*.043)
   applyDamage(r,closing>10?3:closing>5?2:1)
   emit(r,'hit')
  }
 }
 }
 for(const c of cars){
  c.offRoadTicks=c.offRoad&&!c.finish?c.offRoadTicks+1:0
  if((c.hit&&c.obstacleSlide)||c.ghost||c.finish)c.driftCharge=0
  if(c.driftCharge>0){
   const amount=pendingDriftTurbo(c)
   if(!c.drifting||amount>=100-c.turbo){
    c.driftCharge=0
    if(chargeTurbo(c,amount,emit)>0)emit(c,'drift-turbo',undefined,c.turbo)
   }
  }
 }
 ;[...cars].sort((a,b)=>a.finish||b.finish?compareResults(a,b):b.distance-a.distance).forEach((c,j)=>c.place=j+1)
}


export function slipstreamCharging(c){
 return c.drafting&&c.turbo<100&&!c.pulse&&!c.ghost&&!c.finish
}
