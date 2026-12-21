import * as T from 'three'
import * as C from 'cannon-es'
import {forest,ground,pose,wrap,lane,L} from './sim.js'

// Loose panels use track coordinates (lateral, height, distance).
export function makeRoadLife(scene){
 const world=new C.World({gravity:new C.Vec3(0,-17,0)}),pieces=[]
 // Cosmetic debris shares two draw calls, independent of the detachable panels.
 function batch(geometry,count){
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}),count)
  // Allocate instance colors before warmup so impact effects reuse that shader.
  mesh.setColorAt(0,new T.Color())
  mesh.frustumCulled=false;mesh.count=0;scene.add(mesh)
  return {mesh,count,particles:[]}
 }
 const chips=batch(new T.TetrahedronGeometry(1),96)
 const sparks=batch(new T.OctahedronGeometry(1),160)
 const dummy=new T.Object3D(),up=new T.Vector3(0,1,0),direction=new T.Vector3()
 function collision(c,o,closing,models){
  const point=r=>pose(r.distance,lane(wrap(r.distance),r.branch)+r.d)
  const a=point(c),b=point(o),strength=Math.min(1,closing/13)
  const center=new T.Vector3((a.x+b.x)/2,(a.y+c.air+b.y+o.air)/2+.66,(a.z+b.z)/2)
  const speed=(c.v+o.v)*.38
  for(const pool of [chips,sparks]){
   const hot=pool===sparks,n=hot?14+Math.round(15*strength):8+2*Math.round(5*strength)
   for(let j=0;j<n;j++){
    const angle=j*2.4+Math.random(),spread=(hot?8:5)*(.5+strength)*(.45+Math.random())
    const velocity=new T.Vector3(speed*Math.cos(a.a)+Math.cos(angle)*spread,
     1+Math.random()*(hot?6:4),speed*Math.sin(a.a)+Math.sin(angle)*spread)
    const color=new T.Color(hot?[0xff8c16,0xffda43,0xfffbd5][j%3]:models[j%2?c.id:o.id].userData.paint)
    if(pool.particles.length>=pool.count)pool.particles.shift()
    pool.particles.push({pos:center.clone(),velocity,color,angle,age:0,
     size:hot?.22+Math.random()*.42:.08+Math.random()*.1,
     life:hot?.17+Math.random()*.24:.48+Math.random()*.45})
   }
  }
 }
 function scatter(pool,dt){
  const {mesh,particles}=pool
  mesh.count=0
  for(let j=particles.length-1;j>=0;j--){
   const p=particles[j]
   p.age+=dt
   if(p.age>=p.life){particles.splice(j,1);continue}
   p.velocity.y-=17*dt
   p.pos.addScaledVector(p.velocity,dt)
   dummy.position.copy(p.pos)
   const size=p.size*Math.sqrt(1-p.age/p.life)
   if(pool===sparks){
    dummy.quaternion.setFromUnitVectors(up,direction.copy(p.velocity).normalize())
    dummy.scale.set(.026,size,.026)
   }else{
    dummy.rotation.set(p.angle+p.age*15,p.age*22,p.angle-p.age*9)
    dummy.scale.set(size,size*.36,size*.8)
   }
   dummy.updateMatrix()
   mesh.setMatrixAt(mesh.count,dummy.matrix)
   mesh.setColorAt(mesh.count++,p.color)
  }
  if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true}
 }
 // Four tapered, travelling ribbons per drafting pair, in world coordinates.
 const steps=18
 function makeWake(){
  const geometry=new T.BufferGeometry(),indices=[]
  const vertices=new T.BufferAttribute(new Float32Array(4*(steps+1)*6),3)
  for(let j=0;j<4;j++)for(let i=0;i<steps;i++){
   const k=2*(j*(steps+1)+i)
   indices.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  geometry.setAttribute('position',vertices);geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xb0faff,transparent:true,
   opacity:.74,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}))
  mesh.frustumCulled=false;scene.add(mesh)
  return mesh
 }
 const localWake=makeWake()
 localWake.visible=false
 function draft(c,models,clock,viewer){
  const model=models[c.id],data=model.userData
  const active=c.drafting&&!c.ghost&&!c.air&&!c.finish
  for(const panel of data.panels)panel.material.emissive.setHex(active?0x155668:0)
  if(c.id!==viewer)return
  const mesh=localWake
  if(!active){mesh.visible=false;return}
  mesh.visible=true
  const start=models[c.draftTarget].position,end=model.position
  const dx=end.x-start.x,dz=end.z-start.z,length=Math.max(.1,Math.hypot(dx,dz))
  const vertices=mesh.geometry.attributes.position
  let k=0
  for(let j=0;j<4;j++){
   const side=j%2?1:-1,high=j>=2
   const phase=(clock*1.65+j*.27)%1
   for(let i=0;i<=steps;i++){
    const u=i/steps,t=(u*.52+phase*.48)
    const along=1.2+t*Math.max(.1,length-2.7)
    const width=(high?.042:.065)*Math.sin(Math.PI*u)*Math.sin(Math.PI*phase)
    const offset=side*(.77+t*.65+.13*Math.sin(8*t-clock*6+j))
    const x=start.x+(dx*along-dz*offset)/length,z=start.z+(dz*along+dx*offset)/length
    const y=start.y+(end.y-start.y)*along/length+(high?1.05:.46)+.13*Math.sin(10*t-clock*7+j)
    vertices.setXYZ(k++,x,y-width,z);vertices.setXYZ(k++,x,y+width,z)
   }
  }
  vertices.needsUpdate=true
 }
 function detach(mesh,c,index){
  const copy=mesh.clone(),body=new C.Body({mass:3,linearDamping:.18,angularDamping:.4})
  const size=mesh.geometry.boundingBox.getSize(new T.Vector3())
  body.addShape(new C.Box(new C.Vec3(...size.toArray().map(v=>Math.max(.05,v*.38)))))
  const side=index%2?1:-1
  body.position.set(lane(wrap(c.distance),c.branch)+c.d+mesh.position.x,mesh.getWorldPosition(new T.Vector3()).y,c.distance-mesh.position.z)
  body.velocity.set(c.slide+side*3,4+index*.35,c.v*.58)
  body.angularVelocity.set(side*6,4,9)
  copy.visible=true;scene.add(copy);world.addBody(body)
  pieces.push({body,copy,rest:.13+Math.min(.25,size.y*.25)})
 }
 function damage(m,c,dt,travel,clock){
  m.userData.panels.forEach((mesh,i)=>{
   const state=c.damage-i*2
   const rest=mesh.userData.rest??=mesh.position.clone()
   const sign=i%2?-1:1
   const compression=travel[i%4]
   if(state===1){
    const spring=mesh.userData.spring??={angle:0,rate:7,compression,impact:0}
    const speed=Math.min(1,Math.abs(c.v)/28)
    const target=.19*sign*c.steer*speed+.08*speed*Math.sin(clock*16+i*2)+.15*Math.min(1,c.air)
    if(dt>0){
     spring.rate+=5*(spring.compression-compression)+7*Math.max(0,c.impact-spring.impact)
     spring.compression=compression;spring.impact=c.impact
     const steps=Math.ceil(dt*120),h=dt/steps
     for(let n=0;n<steps;n++){
      spring.rate+=((target-spring.angle)*(145+i*13)-4.3*spring.rate)*h
      spring.angle+=spring.rate*h
     }
    }
    const swing=.65*Math.tanh(spring.angle/.65)
    mesh.rotation.set(.19+swing*.65,sign*swing*.24,sign*(.27+swing))
    mesh.position.copy(rest);mesh.position.y-=.045+swing*.22
   }else if(state<=0){
    mesh.userData.spring=null
    mesh.position.copy(rest);mesh.rotation.set(0,0,0)
   }
   mesh.scale.y=state>0?.7:1
   mesh.material.color.setHex(state>0?0xa38978:0xffffff)
   if(state>=2&&mesh.visible)detach(mesh,c,i)
   mesh.visible=state<2
  })
 }
 const crabs=[]
 const cube=new T.BoxGeometry(),shell=new T.DodecahedronGeometry(1,0)
 const mats=[0xf5451b,0xff922c,0x141525,0xfff8dd].map(color=>new T.MeshLambertMaterial({color}))
 for(const [i,s] of [53,113,194,280,309,705,799,851,1007,1045].entries()){
  const group=new T.Group()
  function bit(mat,x,y,z,w,h,d,round=false){
   const m=new T.Mesh(round?shell:cube,mats[mat]);m.position.set(x,y,z);m.scale.set(w,h,d);group.add(m);return m
  }
  bit(0,0,.25,0,.41,.25,.32,true)
  for(const k of [-1,1]){
   bit(3,k*.15,.5,.16,.105,.14,.1,true)
   bit(2,k*.15,.52,.24,.054,.072,.055,true)
   bit(1,k*.46,.32,.24,.19,.18,.16,true)
   for(let j=-1;j<=1;j++)bit(0,k*.38,.13,j*.18,.45,.075,.08).rotation.z=-k*.51
  }
  scene.add(group);crabs.push({group,s,start:[-3,2,0,4,-1][i%5]})
 }
 function clear(){
  for(const pool of [sparks,chips]){pool.particles.length=0;pool.mesh.count=0}
  localWake.visible=false
  for(const {body,copy} of pieces){world.removeBody(body);scene.remove(copy)}
  pieces.length=0
  for(const a of crabs)Object.assign(a,{x:a.start,run:0,fly:0,wait:0})
 }
 function update(cars,dt,clock,models,viewer){
  scatter(chips,dt);scatter(sparks,dt)
  for(const c of cars)draft(c,models,clock,viewer)
  if(dt>0)world.step(1/60,dt,7)
  for(const {body,copy,rest} of pieces){
   const p=body.position,v=body.velocity,g=ground(p.z,p.x)
   if(p.y<g.height+rest){
    p.y=g.height+rest
    v.y=Math.max(0,-v.y*.36)
    const drag=Math.exp(-dt*4)
    v.x*=drag;v.z*=drag;body.angularVelocity.scale(drag,body.angularVelocity)
    for(const c of cars){
     if(c.air||c.v<3||Math.abs(wrap(c.distance-p.z+L/2)-L/2)>1.65)continue
     const dx=p.x-lane(wrap(c.distance),c.branch)-c.d
     if(Math.abs(dx)<1.2){v.y=3;v.x=Math.sign(dx||1)*4;v.z=c.v*.52;body.angularVelocity.x=10}
    }
   }
   const q=pose(p.z,p.x)
   copy.position.set(q.x,p.y,q.z);copy.quaternion.copy(body.quaternion)
  }
  for(const a of crabs){
   const {group,s}=a
   if(forest){group.visible=false;continue}
   group.visible=a.wait<=0
   if(a.wait>0){a.wait-=dt;continue}
   for(const c of cars){
    const gap=wrap(s-c.distance+L/2)-L/2
    if(c.v<2||gap< -1||gap>14)continue
    if(!a.run)a.run=a.x>=0?1:-1
    if(!a.fly&&gap<1.6&&c.air<.45&&Math.abs(a.x-c.d)<1.22)a.fly=.72
   }
   if(dt)a.x+=a.run*dt*(a.fly?12:5)
   a.fly=Math.max(0,a.fly-dt)
   const q=pose(s,a.x)
   group.position.set(q.x,q.y+(a.fly?Math.sin(a.fly/.72*Math.PI)*2.6:Math.abs(Math.sin(clock*22)*a.run)*.12),q.z)
   group.rotation.set(0,-q.a-Math.PI/2,a.fly?Math.PI*4*a.fly/.72:Math.sin(clock*18)*a.run*.14,'YXZ')
   if(Math.abs(a.x)>13&&!a.fly)Object.assign(a,{x:a.start,wait:9,run:0})
  }
 }
 return {damage,clear,update,collision}
}
