import {BatchedRenderer,ParticleSystem,ConstantValue,IntervalValue,RenderMode} from 'three.quarks'
import * as T from 'three'
import * as C from 'cannon-es'
import {forest,ground,pose,wrap,lane,trackGap,trackMetres,stationAtMetres,advanceMetres} from './sim.js'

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
 const rotatedHinge=new T.Vector3()
 const flameGeometry=new T.OctahedronGeometry(1)
 const smokeGeometry=new T.IcosahedronGeometry(1,1)
 const dustPuffs=[]
 const sandPuffs=[],sandDelay=new Map()
 const sandCanvas=document.createElement('canvas')
 sandCanvas.width=sandCanvas.height=64
 const sandBrush=sandCanvas.getContext('2d')
 for(const [x,y,r] of [[31,33,27],[22,32,18],[44,33,16],[33,22,19],[33,43,16]]){
  const shade=sandBrush.createRadialGradient(x,y,0,x,y,r)
  shade.addColorStop(0,'#ffffff78')
  shade.addColorStop(.43,'#ffffff45')
  shade.addColorStop(1,'#ffffff00')
  sandBrush.fillStyle=shade
  sandBrush.fillRect(0,0,64,64)
 }
 const sandTexture=new T.CanvasTexture(sandCanvas)
 function updateSand(cars,dt){
  for(const puff of sandPuffs){
   const {sprite,velocity}=puff
   if(!sprite.visible)continue
   puff.age+=dt
   const life=puff.age/puff.duration
   if(life>=1){sprite.visible=false;continue}
   sprite.position.addScaledVector(velocity,dt)
   velocity.multiplyScalar(Math.exp(-dt*1.45))
   const spread=puff.size*(.70+life*1.95)
   sprite.scale.set(spread*1.38,spread*.66,1)
   sprite.material.opacity=puff.opacity*Math.min(1,life*24)*(1-life)**1.65
  }
  if(forest||dt<=0)return
  for(const c of cars){
   const speed=Math.abs(c.v)
   if(c.left||c.air>.06||speed<3){sandDelay.delete(c.id);continue}
   const s=wrap(c.distance),x=lane(s,c.branch)+c.d
   const surface=ground(s,x)
   if(!surface.sand||surface.wet){sandDelay.delete(c.id);continue}
   const delay=(sandDelay.get(c.id)??0)-dt
   sandDelay.set(c.id,delay)
   if(delay>0)continue
   const pace=Math.min(1,speed/22)
   sandDelay.set(c.id,.115-.065*pace)
   const p=pose(s,x),heading=p.a+c.yaw
   const dx=Math.cos(heading),dz=Math.sin(heading)
   for(const side of c.type==='bike'?[0]:[-1,1]){
    let puff=sandPuffs.find(item=>!item.sprite.visible)
    if(!puff){
     if(sandPuffs.length>=112)break
     const sprite=new T.Sprite(new T.SpriteMaterial({
      map:sandTexture,color:0xe3c19a,depthWrite:false,opacity:0
     }))
     scene.add(sprite)
     sandPuffs.push(puff={sprite,velocity:new T.Vector3()})
    }
    const rear=-Math.sign(c.v)*(1.08+Math.random()*.30)
    const lateral=side*(.72+Math.random()*.2)
    const {sprite,velocity}=puff
    sprite.position.set(p.x+rear*dx-lateral*dz,p.y+.32,p.z+rear*dz+lateral*dx)
    sprite.visible=true
    sprite.material.opacity=0
    sprite.material.rotation=(Math.random()-.5)*.65
    velocity.set(dx*c.v*.37-dz*side*(.8+pace),.48+pace*.85,dz*c.v*.37+dx*side*(.8+pace))
    Object.assign(puff,{age:0,duration:.66+pace*.36,size:.76+pace*.64,opacity:.60+pace*.24})
   }
  }
 }
 function landingDust(c,strength){
  const p=pose(c.distance,lane(wrap(c.distance),c.branch)+c.d)
  const heading=pose(c.distance).a+c.yaw
  for(let i=0;i<6;i++){
   let puff=dustPuffs.find(item=>!item.mesh.visible)
   if(!puff){
    if(dustPuffs.length>=36)break
    const mesh=new T.Mesh(smokeGeometry,new T.MeshBasicMaterial({
     color:0xe3d3af,transparent:true,opacity:0,depthWrite:false
    }))
    scene.add(mesh)
    dustPuffs.push(puff={mesh,velocity:new T.Vector3()})
   }
   const side=i%2?1:-1,lateral=side*(.48+.20*Math.random())
   const rear=-.70-Math.random()*.70
   const {mesh,velocity}=puff
   mesh.position.set(p.x+rear*Math.cos(heading)-lateral*Math.sin(heading),p.y+.22,
    p.z+rear*Math.sin(heading)+lateral*Math.cos(heading))
   mesh.rotation.set(i,2*i,.5*i)
   mesh.scale.set(.3,.18,.3)
   mesh.material.opacity=.22*strength
   mesh.visible=true
   velocity.set(-side*Math.sin(heading)*1.6,.50+Math.random()*.35,side*Math.cos(heading)*1.6)
   Object.assign(puff,{age:0,life:.35+Math.random()*.24,strength})
  }
 }
 const flameMaterial=new T.MeshBasicMaterial()
 const smokeMaterial=new T.MeshBasicMaterial({transparent:true,opacity:.55,depthWrite:false})
 const flameColors=[0xff3b0a,0xff991a,0xffe377].map(color=>new T.Color(color).multiplyScalar(1.8))
 const smokeColors=[0x282332,0x413849,0x625969].map(color=>new T.Color(color))
 function burn(model,c,clock){
  const remaining=(c.burnUntil??0)-clock
  let effect=model.userData.burnEffect
  if(remaining<=0){
   if(effect)effect.visible=false
   return
  }
  if(!effect){
   effect=new T.Group()
   effect.add(new T.InstancedMesh(flameGeometry,flameMaterial,15),
    new T.InstancedMesh(smokeGeometry,smokeMaterial,16))
   for(const mesh of effect.children)mesh.frustumCulled=false
   model.add(effect)
   model.userData.burnEffect=effect
  }
  effect.visible=true
  const strength=Math.min(1,remaining/.42)
  const sourceZ=c.type==='miata'?-1.14:.75
  const trail=Math.max(-1,Math.min(1,c.v/32))
  for(const [kind,mesh] of effect.children.entries()){
   const smoke=kind===1
   const colors=smoke?smokeColors:flameColors
   for(let i=0;i<mesh.count;i++){
    const age=(clock*(smoke?1.15:4.1)+i*.618)%1
    const x=Math.sin(i*2.4+age*3)*(.22+age*.27)
    const y=.69+age*(smoke?2.6:1.18)
    const z=sourceZ+age*trail*(smoke?4.4:.8)+Math.cos(i*2.4)*.22
    const size=smoke?(.19+.37*age)*(1-age*.55):.3*(1-age)
    dummy.position.set(x,y,z)
    dummy.rotation.set(age*.8,i,age*.65)
    dummy.scale.set(size*strength,size*strength*(smoke?.85:2.1),size*strength)
    dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix)
    mesh.setColorAt(i,colors[smoke?Math.floor(age*3):i%3])
   }
   mesh.instanceMatrix.needsUpdate=true
   mesh.instanceColor.needsUpdate=true
  }
 }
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
  // Two counter-rotating wakes, feathered across their width and along the gap.
 const steps=48, wakeGeo=new T.BufferGeometry(), indices=[]
 const vertices=new T.BufferAttribute(new Float32Array(2*(steps+1)*5*3),3)
 const colors=[]
 for(let side=0;side<2;side++)for(let i=0;i<=steps;i++){
  const fade=Math.sin(Math.PI*i/steps)
  for(let j=0;j<5;j++){
   colors.push(.3,1,1.3,fade*[0,.09,.38,.1,0][j])
   const k=(side*(steps+1)+i)*5+j
   if(i<steps&&j<4)indices.push(k,k+1,k+5,k+5,k+1,k+6)
  }
 }
 wakeGeo.setIndex(indices)
 wakeGeo.setAttribute('position',vertices)
 wakeGeo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
 const localWake=new T.Mesh(wakeGeo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
  depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,forceSinglePass:true}))
 const sink=new T.Vector3(),source=new T.Vector3(),across=new T.Vector3(),bend=new T.Vector3()
 const batchVFX=new BatchedRenderer()
 const glint=document.createElement('canvas')
 glint.width=glint.height=64
 const ctx=glint.getContext('2d'),halo=ctx.createRadialGradient(32,32,0,32,32,32)
 halo.addColorStop(0,'#ffffff');halo.addColorStop(.18,'#baffff')
 halo.addColorStop(.36,'#37ebff99');halo.addColorStop(1,'#00cfff00')
 ctx.fillStyle=halo;ctx.fillRect(0,0,64,64)
 const texture=new T.CanvasTexture(glint)
 texture.colorSpace=T.SRGBColorSpace
 let serial=0,wakeFade=0
 const motes=new ParticleSystem({
  looping:true,worldSpace:true,renderMode:RenderMode.BillBoard,
  startLife:new IntervalValue(.72,1.05),startSize:new IntervalValue(.15,.32),
  emissionOverTime:new ConstantValue(44),
  material:new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),
  behaviors:[{
   initialize(p){p.side=serial++%2?1:-1;p.phase=serial*2.4;p.velocity.set(0,0,0)},
   frameUpdate(){},reset(){},
   update(p){
    // Follow both moving endpoints through turns and elevation changes.
    const u=Math.min(1,p.age/p.life),a=u*8+p.phase
    const spread=(1-T.MathUtils.smoothstep(u,.81,1))*(.74+.98*u+.42*Math.cos(a))
    const t=u*(1.6-.6*u)
    p.position.copy(source).lerp(sink,t).addScaledVector(bend,4*t*(1-t)).addScaledVector(across,p.side*spread)
    p.position.y+=(.92+.48*Math.sin(a))*(1-u)
    p.color.w=wakeFade*Math.min(1,8*u,10*(1-u))
   }
  }]
 })
 batchVFX.addSystem(motes)
 scene.add(batchVFX,motes.emitter)
 batchVFX.visible=false
 localWake.frustumCulled=false
 localWake.visible=false
 scene.add(localWake)
 function draft(c,models,clock,viewer,dt,cars){
  const model=models[c.id],data=model.userData
  const fade=c.draftFade||0
  if(!data.inkParts){
   data.inkParts=[]
   model.traverse(m=>{if(m.userData.chargeInk)data.inkParts.push(m.userData.chargeInk)})
  }
  const pulse=.5+.5*Math.sin(clock*8)
  const jumpGlow=Math.max(0,((c.jumpGlowUntil??0)-clock)/.7)
  for(const ink of data.inkParts)ink.value=Math.max(jumpGlow,fade*(.56+.44*pulse))
  if(c.id!==viewer)return
  const active=fade>0&&!!models[c.wakeLeader]
  localWake.material.opacity=wakeFade=fade
  localWake.visible=active
  if(!active){
   if(batchVFX.visible)motes.restart()
   batchVFX.visible=false
   return
  }
  const start=models[c.wakeLeader].position,end=model.position
  const dx=end.x-start.x,dz=end.z-start.z,length=Math.max(.1,Math.hypot(dx,dz))
  const rightX=-dz/length,rightZ=dx/length
  // Bend the ribbons and motes through the road midpoint. Only use its
  // cross-track displacement, since stations aren't evenly spaced.
  bend.set(0,0,0)
  const leader=cars.find(o=>o.id===c.wakeLeader)
  if(leader&&leader.branch===c.branch){
   const span=trackGap(c.distance,leader.distance,c.branch)
   if(span>0&&span<100){
    const s=wrap(advanceMetres(c.distance,span*.5,c.branch))
    const mid=pose(s,lane(s,c.branch)+(c.d+leader.d)*.5)
    const offset=(mid.x-start.x)*rightX+(mid.z-start.z)*rightZ
    bend.set(rightX*offset,0,rightZ*offset)
   }
  }
  let k=0
  for(const side of [-1,1])for(let i=0;i<=steps;i++){
   const u=i/steps,t=1/length+u*(1-1.6/length)
   const a=u*9-clock*5,r=.16+.48*u
   for(let j=-2;j<=2;j++){
    const off=side*(.76+u*.9+(r+j*.105)*Math.cos(a))
    vertices.setXYZ(k++,start.x+dx*t+rightX*off+bend.x*4*t*(1-t),
     start.y+(end.y-start.y)*t+.86+(r+j*.105)*Math.sin(a),start.z+dz*t+rightZ*off+bend.z*4*t*(1-t))
   }
  }
  vertices.needsUpdate=true
  // Fan outward around the chassis, then draw the motes into the rear intake.
  sink.set(0,c.type==='bellows'?1:.65,c.type==='bike'?1.1:1.68).applyQuaternion(model.quaternion).add(end)
  source.copy(start)
  across.set(rightX,0,rightZ)
  batchVFX.visible=true
  batchVFX.update(dt)
 }
 function detach(mesh,c,index,towHook=false){
  const copy=mesh.clone(),body=new C.Body({mass:towHook?.45:3,linearDamping:.18,angularDamping:.4})
  copy.material=mesh.material.clone()
  if(copy.material.alphaHash)copy.material.opacity=1
  copy.material.onBeforeCompile=mesh.material.onBeforeCompile
  copy.material.emissive.setHex(0xff190e)
  const size=mesh.geometry.boundingBox.getSize(new T.Vector3())
  if(towHook){
   // Approximate the two legs and the bottom crossbar, leaving the opening clear.
   for(const x of [-.064,.064]){
    body.addShape(new C.Box(new C.Vec3(.026,.071,.035)),new C.Vec3(x,.017,-.005))
   }
   body.addShape(new C.Box(new C.Vec3(.069,.026,.027)),new C.Vec3(0,-.066,.02))
  }else body.addShape(new C.Box(new C.Vec3(...size.toArray().map(v=>Math.max(.05,v*.38)))))
  const lateral=lane(wrap(c.distance),c.branch)+c.d
  const center=pose(c.distance,lateral)
  const position=mesh.getWorldPosition(new T.Vector3())
  const dx=position.x-center.x,dz=position.z-center.z
  const sin=Math.sin(center.a),cos=Math.cos(center.a)
  const offset=dz*cos-dx*sin
  const side=Math.sign(mesh.position.x)|| (index%2?1:-1)
  // Cannon integrates z in metres along the course, x across it.
  body.position.set(lateral+offset,position.y,trackMetres(c.distance)+dx*cos+dz*sin)
  const rotation=mesh.getWorldQuaternion(new T.Quaternion())
  body.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w)
  // Launch into the chase view, then let air resistance and ground drag take over.
  const forward=c.travelHeading===undefined?c.v*Math.cos(c.yaw):c.v*Math.cos(c.travelHeading-center.a)
  body.velocity.set(c.slide*.75+side*(2.5+index*.24),
   5.5+index*.35+Math.max(0,c.vy)*.55,forward*1.06+Math.sign(forward||1)*3.4)
  body.angularVelocity.set(side*(5+index*.6),3.5,side*7)
  copy.position.copy(position);copy.quaternion.copy(rotation)
  copy.visible=true;scene.add(copy);world.addBody(body)
  pieces.push({body,copy,age:0,rest:.13+Math.min(.25,size.y*.25)})
 }
 function damage(m,c,dt,travel,clock){
  m.userData.towHooks?.forEach((hook,i)=>{
   const attached=c.damage<3+i*2
   if(!attached&&hook.visible)detach(hook,c,i,true)
   hook.visible=attached
  })
  function damagePanel(mesh,i,state,lastPanel=false,detached=state>=5){
   const rest=mesh.userData.rest??=mesh.position.clone()
   const compression=travel[i%4]
   const loose=state>=3
   if(loose&&mesh.visible){
    const {pivot,axis,limit}=mesh.userData.hinge
    const spring=mesh.userData.spring??={angle:0,rate:1.8,compression,impact:0}
    const speed=Math.min(1,Math.abs(c.v)/28)
    const target=.07+.045*Math.abs(c.steer)*speed+.032*speed*Math.sin(clock*16+i*2)+.045*Math.min(1,c.air)
    if(dt>0){
     spring.rate+=5*(spring.compression-compression)+7*Math.max(0,c.impact-spring.impact)
     spring.compression=compression;spring.impact=c.impact
     const steps=Math.ceil(dt*120),h=dt/steps
     for(let n=0;n<steps;n++){
      spring.rate+=((target-spring.angle)*(145+i*13)-4.3*spring.rate)*h
      spring.angle+=spring.rate*h
      // The panel can rattle against its mount, but it cannot fold inward.
      if(spring.angle<0||spring.angle>limit){
       spring.angle=Math.max(0,Math.min(limit,spring.angle))
       spring.rate*=-.28
      }
     }
    }
    mesh.quaternion.setFromAxisAngle(axis,spring.angle)
    rotatedHinge.copy(pivot).applyQuaternion(mesh.quaternion)
    mesh.position.copy(rest).add(pivot).sub(rotatedHinge)
   }else if(!loose){
    mesh.userData.spring=null
    mesh.position.copy(rest);mesh.rotation.set(0,0,0)
   }
   mesh.userData.crackAmount.value=Math.min(1,Math.max(0,state)*.4)
   mesh.material.color.setHex(loose?0xa38978:0xffffff)
   if(detached&&mesh.visible){
    detach(mesh,c,i)
    if(lastPanel)c.burnUntil=clock+3
   }
   mesh.visible=!detached
  }
  const panels=m.userData.panels
  panels.forEach((mesh,i)=>{
   // Bellows keeps its original skirt cracks and hinge motion, but sheds
   // panels 2–5 first. Keep mesh indices intact for hinges and debris.
   const bellows=c.type==='bellows'
   const stage=bellows?(i+4)%6:i
   const wear=bellows&&i<2?i:stage
   damagePanel(mesh,i,c.damage-wear*2,stage===panels.length-1,c.damage>=5+stage*2)
  })
  m.userData.fanBraces?.forEach((mesh,i)=>damagePanel(mesh,i,c.damage-2-i*2))
  burn(m,c,clock)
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
  for(const {sprite} of sandPuffs)sprite.visible=false
  sandDelay.clear()
  for(const {mesh} of dustPuffs)mesh.visible=false
  for(const pool of [sparks,chips]){pool.particles.length=0;pool.mesh.count=0}
  localWake.visible=false
  batchVFX.visible=false
  motes.restart()
  for(const {body,copy} of pieces){world.removeBody(body);scene.remove(copy);copy.material.dispose()}
  pieces.length=0
  for(const a of crabs)Object.assign(a,{x:a.start,run:0,fly:0,wait:0})
 }
 function update(cars,dt,clock,models,viewer){
  updateSand(cars,dt)
  for(const puff of dustPuffs){
   const {mesh}=puff
   if(!mesh.visible)continue
   puff.age+=dt
   const progress=puff.age/puff.life
   if(progress>=1){mesh.visible=false;continue}
   mesh.position.addScaledVector(puff.velocity,dt)
   const size=.30+.59*progress
   mesh.scale.set(size,size*.62,size)
   mesh.material.opacity=.22*puff.strength*(1-progress)**1.4
  }
  scatter(chips,dt);scatter(sparks,dt)
  for(const c of cars)draft(c,models,clock,viewer,dt,cars)
  if(dt>0)world.step(1/60,dt,7)
  for(const piece of pieces){
   const {body,copy,rest}=piece
   piece.age+=dt
   const pulse=Math.max(0,Math.cos(piece.age*2.5*Math.PI*2))**2
   copy.material.emissiveIntensity=pulse*1.65*Math.max(0,1-piece.age/1.2)
   const p=body.position,v=body.velocity,s=stationAtMetres(p.z),g=ground(s,p.x)
   if(p.y<g.height+rest){
    p.y=g.height+rest
    v.y=Math.max(0,-v.y*.36)
    const drag=Math.exp(-dt*4)
    v.x*=drag;v.z*=drag;body.angularVelocity.scale(drag,body.angularVelocity)
    for(const c of cars){
     if(c.air||c.v<3||Math.abs(trackGap(c.distance,s))>1.65)continue
     const dx=p.x-lane(wrap(c.distance),c.branch)-c.d
     if(Math.abs(dx)<1.2){v.y=3;v.x=Math.sign(dx||1)*4;v.z=c.v*.52;body.angularVelocity.x=10}
    }
   }
   const q=pose(s,p.x)
   copy.position.set(q.x,p.y,q.z);copy.quaternion.copy(body.quaternion)
  }
  for(const a of crabs){
   const {group,s}=a
   if(forest){group.visible=false;continue}
   group.visible=a.wait<=0
   if(a.wait>0){a.wait-=dt;continue}
   for(const c of cars){
    const gap=trackGap(c.distance,s)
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
 return {damage,clear,update,collision,landingDust}
}
