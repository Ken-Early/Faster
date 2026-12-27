import * as C from 'cannon-es'
import {tune,ground,lane,wrap,clamp,pose,bearing,forest,trackGap,rideSurface,creekLevel} from './sim.js'

// Vertical suspension at each contact. The arcade controller supplies planar motion.
export function makeSuspension(type){
 const world=new C.World(),hover=type==='bellows'
 const rearWidth=type==='bike'?0:type==='miata'?.82:.984,frontWidth=hover||type==='miata'?rearWidth:0
 const nose=frontWidth?1.21:1.63
 const miata=type==='miata'
 const rideLift=miata?.16:0
 const maxCompression=miata?.09:hover?.46:.24
 const maxExtension=.62
 const posts=[[-rearWidth,1.21],[rearWidth,1.21],[-frontWidth,-nose],[frontWidth,-nose]].map(([x,z])=>{
  const body=new C.Body({mass:1,linearDamping:0})
  world.addBody(body)
  return {x,z,body}
 })
 let last,airPitch,airRoll,groundPitch,groundRoll
 return (c,dt)=>{
  const s=wrap(c.distance),x=lane(s,c.branch)+c.d
  const center=pose(s,x),terrain=ground(s,x),base=rideSurface(terrain,hover)
  const floating=hover&&terrain.wet
  const next=pose(s+.1,x)
  const scale=Math.max(.3,10*Math.hypot(next.x-center.x,next.z-center.z))
  // The model faces -Z. Positive steering points its nose toward increasing track offset.
  const heading=bearing(s,c.branch)+c.yaw-center.a
  const sin=Math.sin(heading),cos=Math.cos(heading)
  const amount=hover?.35:tune.suspension
  const reset=last===undefined||Math.abs(trackGap(last,c.distance,c.branch))>5||c.ghost>.73
  let nearEdge=false
  for(const p of posts){
   const u=p.x*cos-p.z*sin
   const v=(-p.x*sin-p.z*cos)/scale
   const contact=ground(s+v,x+u)
   p.floor=rideSurface(contact,hover)
   nearEdge ||= contact.edge>-.65
   const y=p.body.position
   if(reset||!amount){
    y.y=p.floor;p.body.velocity.y=0
   }
  }
  last=c.distance
  if(dt>0&&amount){
   // Softer springs and much lighter damping give the chassis visible rebound
   // after a landing or a one-sided bump. The shocks still keep every tire near
   // its own sampled contact height.
   const n=Math.ceil(dt*180),omega=12/Math.sqrt(amount)
   for(let j=0;j<n;j++){
    for(const {body,floor,x,z} of posts){
     const load=clamp(c.v/30,0,1)*(-x*c.steer*.105+(c.pulse?-.06*z:0))*amount
     body.force.y=(floor+load-body.position.y)*omega**2-omega*.42*body.velocity.y
    }
    world.step(dt/n)
    for(const {body,floor} of posts)body.position.y=clamp(body.position.y,floor-.58,floor+.9)
   }
  }
  // Local +Z is the rear axle on the vehicle models, so the first two posts
  // are rear contacts and the last two are front contacts.
  const [rl,rr,fl,fr]=posts.map(p=>p.floor),front=(fl+fr)/2,rear=(rl+rr)/2
  const [a,b,d,e]=posts.map(p=>p.body.position.y)
  const bounce=((a+b)*nose+(d+e)*1.21)/(2*(nose+1.21))-base
  const bounceY=base+rideLift+clamp(bounce*(miata?1.3:1),-.48,.65)
  const lift=floating&&forest&&terrain.waterLevel===creekLevel?clamp((base-terrain.height)/.24,0,1):1
  const y=floating?Math.max(base+.09*lift,bounceY):bounceY
  const contactPitch=Math.atan2(front-rear,nose+1.21)
  const contactBank=rearWidth?(rr-rl+fr-fl)/(2*(rearWidth+frontWidth)):0
  const contactRoll=Math.atan(contactBank*Math.cos(contactPitch))
  // Limit how quickly a wheel dropping over the edge can tip the chassis.
  if(floating){
   groundPitch=clamp(contactPitch,-.045,.045);groundRoll=clamp(contactRoll,-.045,.045)
  }else if(reset||forest||hover){
   groundPitch=contactPitch;groundRoll=contactRoll
  }else{
   const rate=nearEdge?1.8:8
   groundPitch+=clamp(contactPitch-groundPitch,-rate*dt,rate*dt)
   groundRoll+=clamp(contactRoll-groundRoll,-rate*dt,rate*dt)
  }
  const pitch=groundPitch,roll=groundRoll
  const bank=Math.tan(roll)/Math.cos(pitch)
  if(c.air>0){
   const blend=clamp(c.air/.32,0,1)
   // Ease from the takeoff angle, halving the remaining tilt every 0.4 seconds.
   const ease=1-2**(-dt/.4)
   airPitch??=pitch
   airRoll??=roll
   airPitch+=(clamp(c.vy*.027,-.27,.27)-airPitch)*ease
   airRoll*=1-ease
   // Match the landing surface as the wheels approach it on descent.
   const flight=c.vy<0?clamp(c.air/Math.max(.32,-c.vy*.12),0,1):1
   return {y:base+c.air+rideLift+(y-base-rideLift)*(1-blend),pitch:pitch+(airPitch-pitch)*flight,
    roll:roll+(airRoll-roll)*flight,travel:posts.map(()=>Math.max(-maxExtension,-rideLift-.19*blend*amount))}
  }
  airPitch=pitch
  airRoll=roll
  const compression=floating?.75*Math.max(0,c.impact-.55):(miata?.46:.34)*c.impact*Math.min(1.5,amount)
  const normalY=Math.cos(pitch)*Math.cos(roll)
  const requested=posts.map(p=>(p.floor-y+compression+p.z*Math.tan(pitch)-p.x*bank)*normalY)
  // The bump stop raises the chassis so the compressed tire can stay at contact height.
  const stop=hover?0:Math.max(0,Math.max(...requested)-maxCompression)
  const travel=requested.map(value=>clamp(value-stop,-maxExtension,maxCompression))
  return {y:y-compression+stop/Math.max(.1,normalY),pitch,roll,travel}
 }
}

