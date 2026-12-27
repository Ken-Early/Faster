import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {advanceMetres,trackGap,hazards,pose,L,clamp,bearing,shortcuts,trailAt,skeletons,creekLevel,forestClearing,clearingDivider,forestEdge,forestBank,poolShoreLimit,moonRail,ground} from './sim.js'

const pi=Math.PI,up=new T.Vector3(0,1,0)
const vec=(...a)=>new T.Vector3(...a)
function sky(scene){
 const mat=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{clock:{value:0}},
  vertexShader:`varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 ray; uniform float clock;
  float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.54);}
  float noise(vec2 p){
   vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float storm(vec2 p){return noise(p)*.55+noise(p*2.1)*.27+noise(p*4.4)*.13+noise(p*9.)*.05;}
  void main(){
   vec3 d=normalize(ray);
   float m=distance(d,normalize(vec3(1.,.235,-.12)));
   vec3 col=mix(vec3(.13,.16,.27),vec3(.008,.013,.055),smoothstep(-.07,.53,d.y));
   col+=vec3(.43,.40,.32)*exp(-m*5.);
   float pits=storm(d.zy*35.);
   col=mix(col,vec3(1.,.89,.61)-vec3(.07,.16,.16)*smoothstep(.49,.6,pits),1.-smoothstep(.145,.148,m));
   vec2 uv=d.xz/(max(0.,d.y)+.16)*vec2(3.,1.5)+clock*vec2(.022,-.009);
   float n=storm(uv);
   vec3 cloud=mix(vec3(.105,.11,.19),vec3(.017,.019,.052),smoothstep(.46,.69,n));
   cloud+=vec3(.47,.39,.26)*exp(-m*5.)*(1.-smoothstep(.43,.58,n));
   col=mix(col,cloud,smoothstep(.42,.53,n-.18*exp(-m*6.)));
   gl_FragColor=vec4(pow(col,vec3(2.2)),1.);
   #include <colorspace_fragment>
  }`
 })
 const sphere=new T.Mesh(new T.SphereGeometry(750,40,24),mat)
 sphere.renderOrder=10;scene.add(sphere)
 return sphere
}

export function buildForest(scene){
 let seed=3413
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const dome=sky(scene)
 function texture(draw){
  const el=document.createElement('canvas');el.width=el.height=1024
  draw(el.getContext('2d'))
  const map=new T.CanvasTexture(el)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
 }
 function path(fill,grit){
  return texture(x=>{
   x.fillStyle=fill;x.fillRect(0,0,1024,1024)
   for(let i=0;i<grit;i++){
    const a=rnd()*1024,b=rnd()*1024,w=rnd()**4*19+1
    x.fillStyle=['#0b08175c','#9889a354','#e0b88838','#12121e4a'][i%4]
    x.beginPath();x.moveTo(a,b);x.lineTo(a+w,b-3);x.lineTo(a+w*.6,b+w*.5);x.lineTo(a-w*.2,b+2);x.fill()
   }
  })
 }
 const road=path('#4a4555',21000),soil=path('#774636',17500),floor=path('#202333',17000)
 const ctx=road.image.getContext('2d')
 // Repeat the worn asphalt across wide roads, but only paint one divider.
 const stripes=texture(x=>{
  x.fillStyle='#d0a454'
  for(let j=0;j<2;j++)for(let i=0;i<150;i++)
   x.fillRect(493+j*28+rnd()*6,rnd()*1024,4+rnd()*6,4+rnd()*15)
 })
 stripes.wrapS=T.ClampToEdgeWrapping
 for(let i=0;i<105;i++){
  let a=rnd()*1024,b=rnd()*1024
  ctx.beginPath();ctx.moveTo(a,b)
  for(let j=0;j<9;j++)ctx.lineTo(a+=rnd()*54-22,b+=rnd()*27-9)
  ctx.strokeStyle='#181522';ctx.lineWidth=rnd()*4+1;ctx.stroke()
 }
 for(let i=0;i<62;i++){
  const a=rnd()*1024,b=rnd()*1024,r=10+rnd()*65
  ctx.beginPath()
  for(let j=0;j<13;j++){
   const t=j*2*pi/13,k=(.42+rnd()*.6)*r
   ctx.lineTo(a+k*Math.cos(t),b+k*Math.sin(t))
  }
  ctx.closePath();ctx.fillStyle='#2b2630';ctx.fill()
  ctx.strokeStyle='#706170';ctx.lineWidth=3;ctx.stroke()
 }
 const water=texture(x=>{
  x.fillStyle='#1c6582';x.fillRect(0,0,1024,1024)
  for(let i=0;i<900;i++){
   x.fillStyle=i%4?'#152e54aa':'#87efefbb'
   x.fillRect(rnd()*1024,rnd()*1024,rnd()*96+8,rnd()*4+1)
  }
 })
 // Retain just the bank rows for vertical camera probes against the drawn triangles.
 const bankRows=[]
 const ray=new T.Ray(vec(0,100,0),vec(0,-1,0))
 const va=vec(0,0,0),vb=va.clone(),vc=va.clone(),hit=va.clone()
 function bankHeight(x,z){
  ray.origin.set(x,100,z)
  let y=-Infinity
  for(const row of bankRows){
   const {bounds,positions,index,start,end}=row
   if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.z||z>bounds.max.z)continue
   for(let i=start;i<end;i+=3){
    va.fromBufferAttribute(positions,index[i])
    vb.fromBufferAttribute(positions,index[i+1])
    vc.fromBufferAttribute(positions,index[i+2])
    if(ray.intersectTriangle(va,vb,vc,false,hit))y=Math.max(y,hit.y)
   }
  }
  return y
 }
 function dividerAt(s,mid){
  if(s<=forestBank.start||s>=forestBank.end)return mid
  // Follow the dry lane as the road fans out around the ford.
  const t=clamp(Math.min((s-forestBank.start)/16,(forestBank.end-s)/17),0,1)
  return mid-15*t*t*(3-2*t)
 }
 function ribbon(from,to,left,right,map,river=false,path=null){
  const points=[],uv=[],indices=[],colors=[],n=map===floor?52:map===road&&from===forestClearing.end?48:16
  for(let s=from;s<=to;s++){
   const lo=typeof left==='function'?left(s):left,hi=typeof right==='function'?right(s):right
   for(let j=0;j<=n;j++){
    const taper=path?.depth?clamp(Math.min(s-from,to-s)/4,0,1):1
    const d=(lo+(hi-lo)*j/n)*taper+(path?path.center(s):0),p=pose(s,d)
    points.push(p.x,river===true?creekLevel:typeof river==='number'?river:p.y+(path?.055:0),p.z)
    const u=map===road?.5+(d-dividerAt(s,(lo+hi)/2))/16:(d-lo)/16
    uv.push(u,s/16)
    const shade=river?1:(.86+.11*Math.cos(s*.72+d*.5))*(s>451&&s<509?.56:1)
    colors.push(shade,shade,shade)
    const k=points.length/3-1
    if(j&&s>from)indices.push(k-n-2,k,k-1,k-n-2,k-n-1,k)
   }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,size] of [['position',points,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,size))
  g.setIndex(indices)
  for(let s=Math.max(from,forestBank.start-20);s<Math.min(to,moonRail.end+15);s++){
   const positions=g.attributes.position,index=g.index.array,start=(s-from)*n*6,end=start+n*6
   const bounds=new T.Box3()
   for(let i=start;i<end;i++)bounds.expandByPoint(va.fromBufferAttribute(positions,index[i]))
   bankRows.push({bounds,positions,index,start,end})
  }
  g.computeVertexNormals()
  const surface=new T.Mesh(g,new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:river?.13:map===soil?.48:.74,bumpMap:map,bumpScale:river?.12:.045}))
  if(map===road)surface.material.onBeforeCompile=shader=>{
   shader.uniforms.dividerMap={value:stripes}
   shader.fragmentShader='uniform sampler2D dividerMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec4 paint=texture2D(dividerMap,vMapUv);
    diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb,paint.a);
   `)
  }
  surface.receiveShadow=true;scene.add(surface)
 }
 const {start:clearingStart,end:clearingEnd}=forestClearing
 const leftEdge=s=>forestEdge(s,-1),rightEdge=s=>forestEdge(s,1)
 ribbon(0,clearingStart,-8,8,road)
 ribbon(clearingStart,clearingEnd,leftEdge,clearingDivider,soil)
 ribbon(clearingStart,clearingEnd,clearingDivider,rightEdge,road)
 ribbon(clearingEnd,L,leftEdge,rightEdge,road)
 ribbon(0,L,-60,leftEdge,floor);ribbon(0,L,rightEdge,60,floor)
 ribbon(294,316,-60,60,water,true)
 ribbon(forestBank.poolStart,forestBank.poolEnd,poolShoreLimit,forestBank.poolRight,water,forestBank.waterLevel)
 const stone=new T.DodecahedronGeometry(1,0)
 const dummy=new T.Object3D()
 function batch(geo,items,mat=new T.MeshStandardMaterial({flatShading:true,roughness:.51})){
  const mesh=new T.InstancedMesh(geo,mat,items.length)
  items.forEach(([p,x,y,z,color,angle=0,tilt=0],i)=>{
   dummy.position.copy(p);dummy.rotation.set(0,angle,tilt);dummy.scale.set(x,y,z)
   dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(color))
  })
  mesh.castShadow=mesh.receiveShadow=!mat.isMeshBasicMaterial
  scene.add(mesh);return mesh
 }
 const stones=[],debris=[],lights=[],boards=[]
 const marker=texture(x=>{
  x.fillStyle='#0c101e';x.fillRect(0,0,1024,1024)
  x.strokeStyle='#58ffdd';x.lineWidth=27;x.strokeRect(19,39,986,946)
  x.fillStyle='#58ffdd';x.font='218px Race';x.textAlign='center';x.textBaseline='middle'
  x.fillText('BOOST',638,529,630)
  x.beginPath();x.moveTo(89,512);x.lineTo(293,272);x.lineTo(293,752);x.fill()
 })
 const signMat=new T.MeshBasicMaterial({map:marker})
 const turnFaces=[-1,1].map(direction=>texture(ctx=>{
  ctx.fillStyle='#151922';ctx.fillRect(0,0,1024,1024)
  ctx.strokeStyle='#a56624';ctx.lineWidth=24;ctx.strokeRect(27,29,970,966)
  ctx.translate(512,512);ctx.scale(direction,1)
  ctx.fillStyle='#ffcb67'
  for(const x of [-270,-15,240]){
   ctx.beginPath();ctx.moveTo(x-110,-266);ctx.lineTo(x+20,-266)
   ctx.lineTo(x+145,0);ctx.lineTo(x+20,266);ctx.lineTo(x-110,266)
   ctx.lineTo(x+20,0);ctx.closePath();ctx.fill()
  }
 }))
 // Stations follow race direction. Put the boards on the outside of each
 // bend and face them toward the approach, including across the lap seam.
 const faces=[[],[]]
 function markTurn(direction,size,stations,inset=-.5){
  const side=-direction
  for(const s of stations){
   const p=pose(s,forestEdge(s,side)-side*inset)
   const heading=bearing(s-4,'main'),angle=-heading-pi/2
   const y=p.y+1.68*size
   faces[direction<0?0:1].push([vec(p.x-Math.cos(heading)*.11,y,p.z-Math.sin(heading)*.11),
    2.45*size,1.12*size,1,0xffffff,angle])
   boards.push([vec(p.x,p.y+.82*size,p.z),.15,1.68*size,.15,0x211c24])
   boards.push([vec(p.x,y,p.z),2.52*size,1.2*size,.12,0x161a20,angle])
  }
 }
 const left=-1,right=1
 markTurn(left,1.2,[21,49,77])
 markTurn(right,1.1,[143,177])
 markTurn(left,1.45,[241,271,301,329]) // creek
 markTurn(left,1.25,[431])
 markTurn(left,1.1,[458,480,502],.4) // inside the tunnel lining
 markTurn(right,1.2,[548,577])
 markTurn(left,1.25,[623,648])
 markTurn(right,1.6,[672,682,690,698,706,714,722,730,738]) // high bank
 markTurn(left,1.45,[748,755,760,765,771,780,790,799])
 markTurn(right,1.5,[816,826,832])
 markTurn(right,1.65,[835,838,841,844,847,850,853],-1.1)
 // Follow the actual shoulder grade, including the run-out below the final sign.
 let previous
 for(let s=moonRail.start;s<=moonRail.end;s+=.5){
  const p=pose(s,forestEdge(s,-1)-moonRail.offset)
  const top=vec(p.x,p.y+moonRail.height,p.z)
  if(Number.isInteger(s)){
   boards.push([vec(p.x,p.y+.5,p.z),.17,1.28,.17,0x242637])
   lights.push([top.clone(),.19,.15,.2,0xffbe42])
  }
  if(previous){
   const diff=top.clone().sub(previous),mid=previous.clone().lerp(top,.5)
   const yaw=-Math.atan2(diff.z,diff.x),tilt=Math.atan2(diff.y,Math.hypot(diff.x,diff.z))
   boards.push([mid.clone().add(vec(0,-.21,0)),diff.length()+.05,.36,.16,0x606781,yaw,tilt])
   lights.push([mid,diff.length()+.02,.065,.17,0xe9952d,yaw,tilt])
  }
  previous=top
 }
 markTurn(left,1.15,[887,921,955])
 markTurn(left,1.1,[1047,1073])
 faces.forEach((items,i)=>batch(new T.PlaneGeometry(),items,new T.MeshBasicMaterial({map:turnFaces[i]})))
 // Raised studs use the placard colors to trace the edges through the clearing.
 for(let s=clearingStart+4;s<clearingEnd;s+=5){
  const divider=clearingDivider(s)
  for(const side of [-1,1]){
   const edge=forestEdge(s,side)
   if(side<0&&divider-edge<2)continue
   for(const d of [divider+side*.78,edge-side*.42]){
    const p=pose(s,d)
    lights.push([vec(p.x,p.y+.08,p.z),.40,.12,.25,side>0?0xffb846:0x61e8c7,-p.a])
   }
  }
 }
 for(const path of shortcuts){
  ribbon(path.start,path.end,-path.halfWidth,path.halfWidth,soil,false,path)
  const s=path.split,divider=(path.center(s)+path.halfWidth+forestEdge(s,-1))*.5
  const p=pose(s,divider),heading=bearing(s-4,'main')
  const sign=new T.Mesh(new T.PlaneGeometry(3.75,1.25),signMat)
  sign.rotation.y=-heading-pi/2
  sign.position.set(p.x-Math.cos(heading)*.12,p.y+2.5,p.z-Math.sin(heading)*.12)
  scene.add(sign)
  boards.push([vec(p.x,p.y+1.26,p.z),.19,2.54,.19,0x192329])
  boards.push([vec(p.x,p.y+2.5,p.z),3.81,1.3,.16,0x172329,-heading-pi/2])
  for(let s=path.start;s<=path.end;s+=4)for(const edge of [-1,1]){
   if(path.depth&&(s-path.start<4||path.end-s<4))continue
   const x=path.center(s)+edge*(path.halfWidth-.2)
   if(x> -6)continue
   const q=pose(s,x)
   lights.push([vec(q.x,q.y+.27,q.z),.18,.54,.18,0x51ffcf])
  }
 }
 // Amber lights crest the high bank. Low teal reflectors trace the ford.
 for(let s=forestBank.start+8;s<forestBank.end-4;s+=4){
  const rim=pose(s,forestEdge(s,-1)+.40)
  lights.push([vec(rim.x,rim.y+.15,rim.z),.44,.16,.25,0xffc779,-rim.a])
  if(s>forestBank.poolStart&&s<forestBank.poolEnd){
   let shore=poolShoreLimit(s),wet=0
   if(!ground(s,wet).wet)continue
   for(let i=0;i<7;i++){
    const x=(shore+wet)/2
    if(ground(s,x).wet)wet=x
    else shore=x
   }
   const p=pose(s,shore-.22)
   lights.push([vec(p.x,Math.max(p.y,forestBank.waterLevel)+.09,p.z),.34,.15,.20,0x6bffe3,-p.a])
  }
 }
 // Use larger left-facing boards on the outside of the exit bend.
 const exitStart=forestBank.end-7,exitEnd=forestBank.end+23
 for(let s=exitStart-4;s<exitEnd+1;s+=1.35){
  for(const side of [-1,1]){
   const p=pose(s,forestEdge(s,side)-side*.65)
   lights.push([vec(p.x,p.y+.13,p.z),.75,.15,.38,side===1?0xffb54c:0xffe7b8,-p.a])
  }
 }
 for(const h of hazards)if(h.rock){
  const {p,r}=h
  stones.push([vec(p.x,p.y+r*.63,p.z),r,r,r,0x77718b,rnd()*6])
 }
 for(let i=0;i<5500;i++){
  const s=rnd()*L,x=(rnd()<.5?-1:1)*(rnd()<.8?6.5+rnd()*4:rnd()*7)
  if(s>=clearingStart&&s<clearingEnd||s>293&&s<317)continue
  const p=pose(s,x),r=(.05+rnd()*.17)*(Math.abs(x)<6.5?.5:1)
  debris.push([vec(p.x,p.y,p.z),r,r*.6,r*1.4,i%2?0x514851:0x716574,rnd()*6])
 }
 batch(stone,stones)
 // Pebbles are only a few pixels wide. Keep their shading but omit their
 // shadow-map draws, and cull stretches of road behind the chase camera.
 const stretches=Array.from({length:18},()=>[])
 for(const item of debris){
  const [{x,z}]=item
  const angle=Math.atan2(x,z)+pi
  stretches[Math.floor(angle/(2*pi)*stretches.length)%stretches.length].push(item)
 }
 for(const items of stretches)if(items.length)batch(stone,items).castShadow=false
 for(let s=0;s<L;s+=12)for(const side of [-1,1]){
  if(side<0&&trailAt(s)&&Math.abs(trailAt(s).center(s)+8)<5)continue
  const edge=forestEdge(s,side)
  const p=pose(s,edge-side*.15),v=vec(p.x,p.y+.55,p.z)
  boards.push([v,.13,1.25,.13,0x281925])
  lights.push([v.clone().add(vec(0,.58,0)),.21,.28,.21,side<0?0xff9a38:0xffca6a])

 }
 for(let i=0;i<24;i++)for(let j=0;j<2;j++){
  const p=pose(j*.58,i*.65-7.475)
  lights.push([vec(p.x,p.y+.024,p.z),.59,.036,.65,(i+j)%2?0xf0dec2:0x10101e,-p.a])
 }
 batch(new T.BoxGeometry(),boards);batch(new T.BoxGeometry(),lights,new T.MeshBasicMaterial())

 // Build each tree as one colored mesh so the trunk and crown fall together.
 function painted(g,color){
  const geo=g.index?g.toNonIndexed():g
  const col=new T.Color(color),a=[]
  for(let i=0;i<geo.attributes.position.count;i++)a.push(col.r,col.g,col.b)
  geo.setAttribute('color',new T.Float32BufferAttribute(a,3))
  return geo
 }
 function limb(a,b,r,t,color){
  const g=new T.CylinderGeometry(t,r,a.distanceTo(b),7)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize()))
  g.translate(...a.clone().lerp(b,.5).toArray())
  return painted(g,color)
 }
 const bark=0x392338
 function tree(pine){
  const parts=[limb(vec(0,-.4,0),vec(0,9,0),.65,.14,bark)]
  for(let i=0;i<8;i++){
   const t=i*2.4,y=2.9+i*.67
   const ray=vec(Math.sin(t),0,Math.cos(t)),joint=ray.clone().multiplyScalar(1.6)
   joint.y=y+.44
   parts.push(limb(vec(0,y,0),joint,.24,.13,bark))
   const tip=joint.clone().addScaledVector(ray,.65);tip.y+=2.1
   parts.push(limb(joint,tip,.14,.02,0x24172c))
   if(!pine)parts.push(limb(joint,tip.clone().add(vec(1,-1,.9)),.105,.01,0x24172c))
  }
  if(pine)for(let i=0;i<4;i++){
   const g=new T.ConeGeometry(2.7-i*.43,4.6,9)
   g.rotateY(i);g.translate(0,5.7+i*1.73,0)
   parts.push(painted(g,[0x12192a,0x192338,0x1b2f40,0x233748][i]))
  }
  return mergeGeometries(parts)
 }
 const trees=hazards.filter(h=>!h.rock)
 const forestMat=new T.MeshStandardMaterial({roughness:.86,vertexColors:true,flatShading:true})
 // Cut away only the part of a tree between this camera and its driver.
 function cameraClearance(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float clearance = smoothstep(4.2,7.2,vViewPosition.z);
   float edge = smoothstep(1.15,2.9,length(vViewPosition.xy));
   float stipple = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   if(stipple>max(clearance,edge))discard;
   #include <opaque_fragment>`)
 }
 forestMat.onBeforeCompile=cameraClearance
 const batches=[tree(false),tree(true)].map(geo=>{
  const m=new T.InstancedMesh(geo,forestMat,trees.length)
  m.castShadow=m.receiveShadow=true
  m.count=0;m.frustumCulled=false;scene.add(m);return m
 })
 const falling=new Map()
 // Keep a shared program alive for the first transition from instanced
 // trees to individually animated, translucent trunks.
 const fallingMaterial=forestMat.clone()
 fallingMaterial.transparent=true
 fallingMaterial.onBeforeCompile=cameraClearance
 const prototype=new T.Mesh(batches[0].geometry,fallingMaterial)
 prototype.visible=false
 prototype.receiveShadow=prototype.castShadow=true
 scene.add(prototype)
 for(const h of trees){
  const mesh=batches[rnd()<.54?1:0]
  h.mesh=mesh
  dummy.position.copy(h.p);dummy.rotation.set(0,rnd()*6,0)
  dummy.scale.set(h.r/.53,.86+rnd()*.45,h.r/.53)
  dummy.updateMatrix();h.matrix=dummy.matrix.clone()
 }
 // Beyond 140 m the exponential fog obscures over 99.9% of the tree.
 // Keep a margin for the crown, the camera and shadow casters on either side.
 const treeAnchor=vec(Infinity,0,0)
 function visibleTrees(position){
  if(treeAnchor.distanceToSquared(position)<36)return
  treeAnchor.copy(position)
  for(const mesh of batches)mesh.count=0
  for(const h of trees){
   if(h.fall||Math.hypot(position.x-h.p.x,position.z-h.p.z)>155)continue
   h.mesh.setMatrixAt(h.mesh.count++,h.matrix)
  }
  for(const mesh of batches)mesh.instanceMatrix.needsUpdate=true
 }
 const far=[]
 for(let i=0;i<1100;i++){
  const s=rnd()*L,side=i%2?-1:1
  // Keep the full cone base beyond the widened bank's crest.
  const near=side<0&&s>=forestBank.start&&s<=forestBank.end
   ?Math.max(24,-leftEdge(s)+8):24
  const d=side*(near+rnd()*(55-near))
  if(trailAt(s)&&Math.abs(trailAt(s).center(s)-d)<11)continue
  const p=pose(s,d)
  far.push([vec(p.x,p.y+5,p.z),3+rnd()*4,14+rnd()*22,4,0x101325,rnd()*6])
 }
 batch(new T.ConeGeometry(1,1,7),far)
 function updateTrees(){
  for(const h of trees){
   let f=falling.get(h)
   if(!h.fall){
    if(f){
     treeAnchor.x=Infinity
     scene.remove(f);f.material.dispose();falling.delete(h)
    }
    continue
   }
   if(!f){
    treeAnchor.x=Infinity
    f=new T.Mesh(h.mesh.geometry,fallingMaterial.clone());f.castShadow=f.receiveShadow=true
    f.material.onBeforeCompile=cameraClearance
    h.matrix.decompose(f.position,f.quaternion,f.scale)
    f.userData.base=f.quaternion.clone();falling.set(h,f);scene.add(f)
   }
   const t=Math.min(1,h.fall/.72)
   f.quaternion.setFromAxisAngle(vec(Math.sin(h.dir),0,-Math.cos(h.dir)),t*t*pi*.5).multiply(f.userData.base)
   f.position.y=h.p.y+.32*t
   f.material.opacity=clamp((2.95-h.fall)/1.3,0,1)
   f.visible=f.material.opacity>0
  }
 }
 // A colossal hollow trunk spans the road. Irregular bark ribs surround the passage.
 const trunk=[],leaves=[],spores=[]
 function arch(s,t,r){
  const p=pose(s,r*Math.cos(t))
  return vec(p.x,pose(s,0).y-.65+Math.sin(t)*r,p.z)
 }
 for(let i=0;i<36;i++){
  const t=pi*i/35,rad=10.2+rnd()*.7
  let prev=arch(450,t,rad)
  for(let s=455;s<=510;s+=5){
   const next=arch(s,t+.035*Math.sin(i+s*.22),rad+rnd()*.45)
   trunk.push(limb(prev,next,1.06,1.15,[0x4b2c35,0x392233,0x2a1d2d][i%3]))
   prev=next
  }
 }
 for(const s of [450,510]){
  const center=pose(s)
  for(let j=0;j<3;j++)for(let i=0;i<28;i++){
   const t=i*pi/28,r=10+j*1.95
   trunk.push(limb(arch(s,t,r),arch(s,t+pi/28,r),1.3,1.3,[0x875142,0x663943,0x492635][j]))
  }
  for(const side of [-1,1]){
   for(let i=0;i<6;i++){
    const root=pose(s+(s===450?-1:1)*(5+rnd()*9),side*(9+rnd()*6))
    trunk.push(limb(arch(s,side<0?pi-.38:.38,12),vec(root.x,root.y,root.z),2.3,.22,bark))
   }
  }
  const base=vec(center.x,center.y+11,center.z)
  for(let k=0;k<16;k++){
   const tip=base.clone().add(vec(rnd()*32-16,7+rnd()*20,rnd()*26-13))
   trunk.push(limb(base,tip,3,.6,bark))
   leaves.push([tip,6,5,7,0x192536])
  }
 }
 for(let s=450;s<510;s+=2)for(const side of [-1,1]){
  const p=pose(s,side*(8.2+rnd()*.7))
  spores.push([vec(p.x,p.y+.6+rnd()*2,p.z),.36,.17,.28,s%4?0x45f2cc:0x8bb8ff])
 }
 // Carry the tunnel spores along low-contrast edges. Keep route dividers
 // open and space markers in metres even on the stretched bank.
 function guideEdge(start,end,side,spacing,path){
  let i=0
  for(let s=start;s<end;s=advanceMetres(s,spacing)){
   const d=path?path.center(s)-path.halfWidth:forestEdge(s,side)
   if(path&&d>forestEdge(s,-1)-.5)continue
   const x=d+side*.22,p=pose(s,x),g=ground(s,x)
   const floor=g.wet?Math.max(p.y,g.waterLevel):p.y
   const y=floor+.88+.19*Math.sin(s*1.7+side)
   spores.push([vec(p.x,y,p.z),.32,.16,.27,i++%3?0x45f2cc:0x8bb8ff])
  }
 }
 for(const side of [-1,1]){
  guideEdge(283,329,side,4)
  guideEdge(forestClearing.start+8,forestClearing.end-8,side,8)
 }
 guideEdge(forestBank.poolStart-3,forestBank.poolEnd+2,1,7)
 guideEdge(779,806,1,8)
 for(const path of shortcuts)guideEdge(path.start,path.end,-1,6,path)
 const tunnel=new T.Mesh(mergeGeometries(trunk),forestMat);tunnel.castShadow=tunnel.receiveShadow=true;scene.add(tunnel)
 batch(stone,leaves);batch(stone,spores,new T.MeshBasicMaterial({color:new T.Color(1.6,2.4,2.2)}))
 // Reuse the articulated pieces as debris, with no rigid bodies to slow racers.
 const boneColor=0xffecc3
 const parts=[]
 function piece(geo,pos){
  parts.push({geo,pos})
 }
 function oval(x,y,z,w,h,d,color=boneColor){
  const g=new T.SphereGeometry(1,10,7)
  g.scale(w,h,d);g.translate(x,y,z)
  return painted(g,color)
 }
 function bone(a,b,r=.053){
  const mid=a.clone().lerp(b,.5)
  a.sub(mid);b.sub(mid)
  piece(mergeGeometries([limb(a,b,r,r,boneColor),
   ...[a,b].map(p=>oval(p.x,p.y,p.z,r*1.35,r*1.35,r*1.35))]),mid)
 }
 const skull=[oval(0,.04,0,.32,.3,.26),oval(0,-.15,0,.23,.17,.2),
  oval(0,-.11,.2,.046,.059,.035,0x171020)]
 for(const k of [-1,1]){
  skull.push(oval(k*.123,.036,.224,.095,.105,.045,0x130c21),
   oval(k*.123,.032,.268,.032,.036,.012,0x68ffcc))
  bone(vec(k*.12,.88,0),vec(k*.22,.49,.05),.067)
  bone(vec(k*.22,.49,.05),vec(k*.27,.12,0))
  piece(oval(0,0,0,.11,.076,.18),vec(k*.27,.075,.08))
  bone(vec(k*.24,1.49,0),vec(k*.52,1.27,.07))
  bone(vec(k*.52,1.27,.07),vec(k*.69,1.64,.16))
  piece(oval(0,0,0,.095,.12,.075),vec(k*.69,1.75,.16))
 }
 for(let i=-2;i<=2;i++)skull.push(painted(new T.BoxGeometry(.058,.09,.07).translate(i*.068,-.246,.16),boneColor))
 piece(mergeGeometries(skull),vec(0,1.91,0))
 bone(vec(0,.87,0),vec(0,1.71,0))
 bone(vec(-.25,1.49,0),vec(.25,1.49,0))
 piece(oval(0,0,0,.235,.13,.138),vec(0,.9,0))
 for(let j=0;j<4;j++){
  const ring=new T.TorusGeometry(.25-j*.021,.032,6,16)
  ring.rotateX(pi/2);ring.scale(1,1,.67)
  piece(painted(ring,boneColor),vec(0,1.43-j*.102,0))
 }
 const cast=new Map()
 for(const actor of skeletons){
  const group=new T.Group(),p=pose(actor.s,actor.x)
  group.rotation.y=-p.a-pi/2
  group.position.set(p.x,p.y,p.z)
  const mat=new T.MeshLambertMaterial({vertexColors:true,emissive:0x29202a,transparent:true})
  mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\nif(diffuseColor.g>diffuseColor.r*2.0) totalEmissiveRadiance+=vec3(.14,3.,1.7);')
  }
  for(const part of parts){
   const m=new T.Mesh(part.geo,mat)
   m.castShadow=true;m.receiveShadow=true;m.position.copy(part.pos);group.add(m)
  }
  scene.add(group);cast.set(actor,{group,mat,alarm:0})
 }
 function scatter(c,actor){
  const {group}=cast.get(actor)
  for(const m of group.children){
   m.userData.velocity=vec((rnd()-.5)*12,2+rnd()*6,-c.v*(.28+rnd()*.48))
   m.userData.spin=vec(rnd()*14-7,rnd()*17-8,rnd()*12-6)
  }
 }
 function updateBones(clock,dt,cars){
  for(const [actor,rig] of cast){
   const {group,mat}=rig
   const age=9-actor.cooldown
   group.visible=!actor.cooldown||age<1.75
   if(!group.visible)continue
   if(!actor.cooldown){
    mat.opacity=1
    const near=cars.some(c=>!c.left&&!c.finish&&Math.hypot(trackGap(actor.s,c.distance),c.d-actor.x)<24)
    rig.alarm=clamp(rig.alarm+dt*(near?4.8:-1.6),0,1)
    const idle=1-rig.alarm**2*(3-2*rig.alarm)
    const sway=Math.sin(clock*1.8+actor.s)
    group.rotation.z=idle*.055*sway+(1-idle)*.07*Math.sin(clock*4+actor.s)
    group.children.forEach((m,i)=>{
     m.position.copy(parts[i].pos);m.rotation.set(0,0,0)
     if(i<12&&i%6>=3){
      const k=i<6?-1:1
      const shoulder=vec(k*.24,1.49,0),elbow=vec(k*.52,1.27,.07)
      const a=-k*idle*(.68+.12*sway)
      const b=-k*idle*(2.42+.13*Math.sin(clock*2+k))
      if(i%6>3)m.position.sub(elbow).applyAxisAngle(zAxis,b-a).add(elbow)
      m.position.sub(shoulder).applyAxisAngle(zAxis,a).add(shoulder)
      m.rotation.z=i%6===3?a:b
     }
     if(i===12)m.rotation.y=idle*.55*sway
     if(parts[i].pos.y>1)m.position.y+=.045*Math.sin(clock*7+actor.x)*(1-.8*idle)
    })
    continue
   }
   mat.opacity=clamp((1.75-age)/.78,0,1)
   for(const m of group.children){
    const {velocity,spin}=m.userData
    velocity.y-=17*dt
    m.position.addScaledVector(velocity,dt)
    const floor=pose(advanceMetres(actor.s,-m.position.z),actor.x+m.position.x).y-group.position.y+.075
    if(m.position.y<floor){
     m.position.y=floor;velocity.y=Math.abs(velocity.y)*.39
     velocity.x*=.72;velocity.z*=.72;spin.multiplyScalar(.85)
    }
    m.rotation.x+=spin.x*dt;m.rotation.y+=spin.y*dt;m.rotation.z+=spin.z*dt
   }
  }
 }
 const zAxis=vec(0,0,1)
 const dustMap=texture(x=>{
  const g=x.createRadialGradient(512,512,0,512,512,510)
  g.addColorStop(0,'#ffe7ca');g.addColorStop(.55,'#e1b597bc');g.addColorStop(1,'#bf8e6600')
  x.fillStyle=g;x.fillRect(0,0,1024,1024)
 })
 let dustCursor=0
 const dust=Array.from({length:144},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:dustMap,color:0xbe927e,transparent:true,depthWrite:false}))
  sprite.visible=false;scene.add(sprite);return sprite
 })
 // Bake ground elevation and mist density in world XZ. Average nearby
 // samples so the mist follows banks without copying every bump in the road.
 const fogField=makeFogField()
 function clear(){
  for(const rig of cast.values())rig.alarm=0
  dust.forEach(d=>d.visible=false)
 }
 function update(cars,models,clock,dt){
  dome.material.uniforms.clock.value=clock
  water.offset.x=clock*.38
  updateTrees()
  updateBones(clock,dt,cars)
  if(!dt)return
  for(const c of cars){
   if(!c.dirt||c.air>.12||Math.abs(c.v)<5||c.type==='bellows')continue
   c.dustTimer=(c.dustTimer||0)-dt
   if(c.dustTimer>0)continue
   c.dustTimer=.065
   for(const side of [-1,1]){
    const d=dust[dustCursor++%dust.length],m=models[c.id]
    d.visible=true;d.material.rotation=rnd()*pi
    d.position.set(side*(c.type==='bike'?.16:.75),.48,1.65).applyQuaternion(m.quaternion).add(m.position)
    d.userData={owner:c.id,age:0,dx:rnd()*2-1,dz:rnd()*2-1,size:4.6+rnd()*2.2}
   }
  }
  for(const d of dust)if(d.visible){
   const f=d.userData,t=(f.age+=dt)/2.35
   d.visible=t<1
   d.position.y+=dt*(.54+5*Math.exp(-f.age*4));d.position.x+=dt*f.dx;d.position.z+=dt*f.dz
   d.scale.setScalar(.85+f.size*(1-Math.exp(-f.age*3.2)))
   f.opacity=.21*Math.min(1,t*14)*Math.max(0,1-t)
  }
 }
 return {fogField,clear,update,scatter,bankHeight,view(camera,c){
  visibleTrees(camera.position)
  for(const [actor,{group}] of cast){
   if(!actor.cooldown)group.visible=group.position.distanceToSquared(camera.position)<140*140
  }
  dome.position.copy(camera.position)
  for(const d of dust)if(d.visible){
   const dist=d.position.distanceTo(camera.position)
   const near=clamp((dist-3)/3,0,1)
   d.material.opacity=d.userData.opacity*near*(d.userData.owner===c.id?.26:1)
  }
 }}
}

// Two metres per texel, centred on the extended course.
function makeFogField(){
 const w=512,h=256,n=w*h
 const heights=new Float32Array(n),density=new Float32Array(n),weights=new Float32Array(n)
 for(let s=0;s<L;s+=s>=forestBank.start&&s<forestBank.join?.5:2){
  const portal=Math.min(Math.abs(s-450),Math.abs(s-510))
  const cover=1-.88*clamp((30-Math.abs(s-480))/13,0,1)
  const mist=cover*(.42+.46*Math.exp(-((portal/11)**2))+.45*Math.exp(-(((s-305)/30)**2)))
  for(let x=-48;x<=48;x+=2){
   const p=pose(s,x),g=ground(s,x)
   const y=g.wet?Math.max(p.y,g.waterLevel):p.y
   const u=(p.x+672)/2-.5,v=(p.z+256)/2-.5
   const amount=(g.wet?.96:mist)*clamp((48-Math.abs(x))/18,0,1)
   for(let j=Math.floor(v)-1;j<=Math.floor(v)+2;j++)for(let i=Math.floor(u)-1;i<=Math.floor(u)+2;i++){
    if(i<0||j<0||i>=w||j>=h)continue
    const k=i+j*w,f=(2-Math.abs(i-u))*(2-Math.abs(j-v))
    weights[k]+=f;heights[k]+=y*f;density[k]+=amount*f
   }
  }
 }
 const data=new Uint8Array(n*4)
 let seed=781
 for(let i=0;i<n;i++){
  const weight=weights[i]||1
  data[4*i]=255*clamp((heights[i]/weight+16)/48,0,1)
  data[4*i+1]=255*clamp(density[i]/weight,0,1)
  data[4*i+2]=(seed=Math.imul(seed,1664525)+1013904223)>>>24
  data[4*i+3]=255
 }
 const map=new T.DataTexture(data,w,h)
 map.magFilter=map.minFilter=T.LinearFilter
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.needsUpdate=true
 return map
}
