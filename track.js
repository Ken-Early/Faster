import {ground,bump,seaLevel,manualMove,inReturnDip} from './sim.js'
import banks from './embankments.js'
import embankmentPaint from './embankment-paint.js'
import * as T from 'three'
import {bearing,pose,lane,width,wrap,L,badges,breakwaterGuardrails,guardrailHeight,breakwaterArrowPosts} from './sim.js'
export function buildTrack(scene,badgesOnly=false){
 const ink='#121929',gold='#ffbd18',white='#fff6d8'
 function paint(draw,w=512,h=512){
 const el=document.createElement('canvas');el.width=w;el.height=h
 const x=el.getContext('2d')
 draw(x,w,h)
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.wrapT=tex.wrapS=T.RepeatWrapping;tex.anisotropy=8
 return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})
 }
 const badgeArt=paint(ctx=>{
  ctx.translate(256,256)
  ctx.lineJoin='round'
  function plate(radius,color){
   ctx.beginPath()
   for(let i=0;i<6;i++){
    const angle=i*Math.PI/3-Math.PI/2
    ctx.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius)
   }
   ctx.closePath();ctx.fillStyle=color;ctx.fill()
  }
  plate(239,ink);plate(213,'#b66a1b');plate(181,'#ffe193');plate(152,'#713d19')
  ctx.beginPath()
  for(let i=0;i<10;i++){
   const angle=i*Math.PI/5-Math.PI/2
   const radius=i%2?55:131
   ctx.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius)
  }
  ctx.closePath()
  ctx.fillStyle='#fff4c3';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=12;ctx.stroke()
  ctx.fillStyle=white
  ctx.fillRect(-152,-114,34,9);ctx.fillRect(119,103,39,9)
 })
 const token=new T.SpriteMaterial({map:badgeArt.map,fog:false,alphaTest:.1})
 const badgeSize=3.35,badgeRadius=badgeSize*239/512
 const pickups=badges.map(([s,x])=>{
  const p=pose(s,x),sprite=new T.Sprite(token)
  // The badge faces the camera, so allow for uphill ground anywhere under its silhouette.
  let floor=p.y
  for(const radius of [badgeRadius*.5,badgeRadius]){
   for(let i=0;i<16;i++){
    const sample=manualMove(s,x,i*Math.PI/8,radius)
    floor=Math.max(floor,ground(s+sample.ds,sample.x).height)
   }
  }
  const y=floor+badgeRadius+.15
  sprite.position.set(p.x,y,p.z);sprite.scale.setScalar(badgeSize)
  scene.add(sprite);return {sprite,y}
 })
 document.documentElement.style.setProperty('--badge','url('+badgeArt.map.image.toDataURL()+')')
 const showBadges=(t,c)=>{

  token.rotation=.1*Math.sin(t*3)
  pickups.forEach(({sprite,y},i)=>{
   sprite.visible=!c.finish&&!c.collected.has(i)
   sprite.position.y=y+.16*(1+Math.sin(t*4+i))
  })
 }
 if(badgesOnly)return showBadges
 const road=paint(x=>{
 x.fillStyle='#736966';x.fillRect(0,0,512,512)
 for(let i=0;i<4500;i++){
 x.fillStyle=Math.random()<.5?'#0b102519':'#ffe9de18'
 x.fillRect(Math.random()*512,Math.random()*512,Math.random()*2,Math.random()*5)
 }
 for(const u of [104,185,327,408]){
  const rubber=x.createLinearGradient(u-24,0,u+24,0)
  rubber.addColorStop(0,'#24232a00');rubber.addColorStop(.5,'#24232a44');rubber.addColorStop(1,'#24232a00')
  x.fillStyle=rubber;x.fillRect(u-24,0,48,512)
 }
 for(const xx of [0,492]){
 for(let j=0;j<8;j++){x.fillStyle=j%2?'#e54423':white;x.fillRect(xx,j*64,20,64)}
 x.fillStyle=ink;x.fillRect(xx?487:20,0,5,512)
 x.fillStyle=gold;x.fillRect(xx?478:30,0,4,512)
 }
 x.fillStyle='#fff3cfaa';x.fillRect(253,0,6,140);x.fillRect(253,256,6,140)
 // Broken tar seams with a sunlit lip and flecks of chipped lane paint.
 for(let i=0;i<17;i++){
  let u=40+Math.random()*430,v=Math.random()*512
  x.beginPath();x.moveTo(u,v)
  for(let j=0;j<12;j++)x.lineTo(u+=Math.random()*14-7,v+=Math.random()*7)
  x.strokeStyle='#26192595';x.lineWidth=1.6;x.stroke()
  x.save();x.translate(1,0);x.strokeStyle='#ffeccb66';x.lineWidth=.85;x.stroke();x.restore()
 }
 x.fillStyle='#40343488'
 for(let j=0;j<1000;j++)x.fillRect([0,249,490][j%3]+Math.random()*22,Math.random()*512,2,Math.random()*6)
 })
 const rockPaint=new T.TextureLoader().load(embankmentPaint)
 rockPaint.colorSpace=T.SRGBColorSpace
 rockPaint.anisotropy=8
 rockPaint.wrapS=T.MirroredRepeatWrapping
 const sand=new T.MeshBasicMaterial({map:rockPaint,side:T.DoubleSide})
 const beach=paint((ctx,w,h)=>{
  ctx.fillStyle='#cba77a'
  ctx.fillRect(0,0,w,h)
  let seed=9121
  const grain=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<3600;i++){
   const x=grain()*w,y=grain()*h
   ctx.fillStyle=['#8d68432e','#f4d9a889','#a884594c','#e4c29470'][i%4]
   ctx.fillRect(x,y,1+i%6,1+i%3)
  }
 }).map
 sand.onBeforeCompile=shader=>{
  shader.uniforms.beachMap={value:beach}
  shader.vertexShader='attribute float beachWeight; varying float sandy; varying vec2 beachPoint;\n'+
   shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsandy=beachWeight;beachPoint=position.xz;')
  shader.fragmentShader='uniform sampler2D beachMap; varying float sandy; varying vec2 beachPoint;\n'+
   shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 drySand=texture2D(beachMap,beachPoint*.23).rgb;
    diffuseColor.rgb=mix(diffuseColor.rgb,drySand,sandy);
   `)
 }
 // Compacted red earth, with paired ruts and broken tread impressions.
 const clay=paint((ctx,w,h)=>{
  let seed=371
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  ctx.fillStyle='#b4693d';ctx.fillRect(0,0,w,h)
  function fleck(x,y,r,len,color){
   ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x-r,y)
   ctx.lineTo(x+r*.4,y-len);ctx.lineTo(x+r,y+len*.3)
   ctx.lineTo(x-r*.45,y+len);ctx.fill()
  }
  for(let i=0;i<2900;i++)fleck(rand()*w,rand()*h,1+rand()*13,4+rand()*58,i%3?'#ffbb591d':'#421f2a26')
  for(const lane of [.235,.47,.765])for(const side of [-1,1]){
   const x=lane*w+side*55
   for(let y=0;y<h;y+=2){
    const mid=x+9*Math.sin(y*2*Math.PI/h+lane*13)
    ctx.globalAlpha=.6+.33*Math.sin(y*4*Math.PI/h+lane*22+side)
    ctx.fillStyle='#552b2c77';ctx.fillRect(mid-14,y,28,2)
    ctx.fillStyle='#ffd084aa';ctx.fillRect(mid+14,y,2+rand()*4,2)
    if(y%16===0&&rand()>.2){
     ctx.strokeStyle='#341f2999';ctx.lineWidth=4
     ctx.beginPath();ctx.moveTo(mid-12,y);ctx.lineTo(mid,y+6);ctx.lineTo(mid+12,y);ctx.stroke()
    }
   }
  }
  ctx.globalAlpha=1
  for(let i=0;i<9300;i++){
   const x=rand()*w,y=rand()*h,r=.6+rand()**5*6
   fleck(x,y,r,r*.72,'#45243399')
   fleck(x+r*.18,y-r*.42,r*.85,r*.56,i%3?'#ffca7d99':'#9e5036')
  }
 },1024,768).map
 function strip(start,end,extent,mat,n,roadway=false){
 const v=[],uv=[],idx=[],heights=[],beachWeights=[]
 for(let s=start;s<=end;s++){
 const [a,b]=extent(s)
 for(let j=0;j<=n;j++){
 const x=a+(b-a)*j/n,p=pose(s,x),terrain=ground(s,x),h=terrain.height
 v.push(p.x,h,p.z)
 if(mat===sand){
  // Use the same mapping across the joins between shoulder strips.
  const fork=s>=340&&s<=660
  const offset=fork?Math.min(Math.abs(x-lane(s,'road')),Math.abs(x-lane(s,'water')))-7:Math.abs(x)-width(s)
  uv.push(s*12/L,1-Math.min(1,Math.max(0,offset)/10.5))
  const channelBeach=fork&&x>=lane(s,'water')-7-.001
  beachWeights.push(channelBeach?1:terrain.sand?T.MathUtils.smoothstep(seaLevel+1.1-h,0,.65):0)
 }else uv.push(roadway?j/n:x/9,s/16)
 if(mat===road)heights.push(bump(s,x))
 const i=v.length/3-1
 if(j&&s>start)idx.push(i-n-2,i-n-1,i,i-n-2,i,i-1)
 }}
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
 if(mat===road)g.setAttribute('mound',new T.Float32BufferAttribute(heights,1))
 g.computeVertexNormals()
 if(mat===sand)g.setAttribute('beachWeight',new T.Float32BufferAttribute(beachWeights,1))
 const surface=mat===sand?sand:new T.MeshStandardMaterial({map:mat.map,side:T.DoubleSide,roughness:.69,metalness:.02,bumpMap:mat.map,bumpScale:.028})
 if(mat===road)surface.onBeforeCompile=shader=>{
  shader.uniforms.clayMap={value:clay}
  shader.uniforms.beachMap={value:beach}
  shader.vertexShader='attribute float mound; varying float rise; varying vec2 dipPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrise=mound;dipPoint=position.xz;')
  shader.fragmentShader='uniform sampler2D clayMap, beachMap; varying float rise; varying vec2 dipPoint;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float shore=smoothstep(.29,.49,abs(vMapUv.x-.5));
   float damp=shore*smoothstep(.28,.72,sin(vMapUv.y*3.8)*.36+.5+.12*sin(vMapUv.x*76.));
   roughnessFactor=mix(roughnessFactor,.22,damp);
   diffuseColor.rgb*=1.-.35*damp;
   float run=vMapUv.y;
   float shoulder=abs(vMapUv.x-.5);
   // One skewed, clipped resurfacing cut per section, with a tar perimeter.
   float section=floor(run*.72);
   vec3 seed=fract(sin(section*vec3(7.51,13.17,5.39)+2.3)*4375.8);
   vec2 q=vec2(vMapUv.x-.5-(seed.x-.5)*.51,fract(run*.72)-.5);
   q.x+=q.y*(seed.y-.5)*.34;
   q.y+=q.x*(seed.z-.5)*.57;
   vec2 edge=abs(q)-vec2(.09+.12*seed.y,.10+.17*seed.z);
   float cut=max(max(edge.x,edge.y),.7*(edge.x+edge.y+.047));
   cut+=.004*sin(q.x*114.+q.y*91.)+.002*sin(q.y*261.-q.x*176.);
   float aa=max(.001,fwidth(cut)*.6);
   float repair=1.-smoothstep(-aa,aa,cut);
   float tar=1.-smoothstep(.003-aa,.003+aa,abs(cut));
   float pavement=(1.-smoothstep(.415,.43,shoulder))*smoothstep(.006,.011,shoulder);
   diffuseColor.rgb*=1.+pavement*(repair*mix(-.34,.32,step(.54,seed.x+seed.y*.3))-.48*tar);
   roughnessFactor-=.13*repair*pavement;
   vec3 soil=texture2D(clayMap,vMapUv).rgb;
   // A few shallow tongues of beach sand wash across the low curb.
   if(rise<0.&&vMapUv.x<.22){
    vec3 grains=texture2D(beachMap,dipPoint*.23).rgb;
    float reach=.102+.042*sin(run*4.)+.024*sin(run*9.+1.)+.009*sin(run*23.);
    float edgeDistance=reach-vMapUv.x+.074*(grains.r-.59);
    float wash=smoothstep(.15,1.18,-rise)*smoothstep(-.036,.029,edgeDistance);
    diffuseColor.rgb=mix(diffuseColor.rgb,grains,.94*wash);
    roughnessFactor=mix(roughnessFactor,.94,wash);
   }
   float x=vMapUv.x;
   float rim=rise-.065+.027*sin(33.*x+run)+.018*sin(102.*x+run*3.)+.075*(soil.r-.47);
   float cover=smoothstep(.003,.034,rise)*smoothstep(-.024,.012,rim)*smoothstep(.008,.044,.5-shoulder);
   float crest=smoothstep(.54,.84,rise);
   vec3 earth=soil*mix(vec3(.59,.44,.48),vec3(1.32,1.5,1.48),smoothstep(.01,.32,rim));
   earth+=crest*vec3(.19,.095,.029);
   diffuseColor.rgb=mix(diffuseColor.rgb,earth,cover);
   roughnessFactor=mix(roughnessFactor,.96,cover);
  `)
 }
 const stripMesh=new T.Mesh(g,surface);stripMesh.receiveShadow=true;scene.add(stripMesh)
 }
 for(const [a,b] of [[0,340],[660,L]])strip(a,b,s=>[-width(s),width(s)],road,24,true)
 for(const b of ['water','road'])strip(340,660,s=>[lane(s,b)-7,lane(s,b)+7],b==='water'?sand:road,16,true)
 strip(340,660,s=>[lane(s,'road')+7,lane(s,'water')-7],sand,20)
 for(const k of [-1,1]){
 const edge=s=>s>=340&&s<=660?lane(s,k<0?'road':'water')+7*k:k*width(s)
 strip(0,L,s=>[edge(s),edge(s)+k*9],sand,9)
 strip(0,L,s=>[edge(s)+k*9,edge(s)+k*11],sand,2)
 }
 function ribbon(start,end,b,offset,h,mat,repeat){

 const verts=[],uv=[],idx=[]

 for(let s=start;s<=end;s++){

 const w=b==='main'?width(s):7

 for(let j=0;j<2;j++){

 const p=pose(s,lane(s,b)+offset(w,j,s),b)

 verts.push(p.x,h(j,p.y),p.z);uv.push(j,(s-start)/repeat)

 }

 let n=(s-start)*2

 if(s>start)idx.push(n-2,n-1,n,n,n-1,n+1)

 }

 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)

 scene.add(new T.Mesh(g,mat))

 }

 const solids=[]
 const surf=paint((ctx,w,h)=>{
  for(let row=0;row<h;row++){
   const angle=row/h*Math.PI*2
   const swell=.42+.47*Math.sin(angle*3)+.32*Math.sin(angle*7+.8)+.18*Math.sin(angle*19)
   ctx.globalAlpha=Math.min(1,Math.max(0,swell*1.45))
   if(!ctx.globalAlpha)continue
   const crest=185+43*Math.sin(angle*7)+25*Math.sin(angle*15)
   const foam=ctx.createLinearGradient(crest-52,0,crest+62,0)
   foam.addColorStop(0,'#affaf400');foam.addColorStop(.45,'#c8ffef65')
   foam.addColorStop(.64,'#fff9e4db');foam.addColorStop(1,'#f5fff100')
   ctx.fillStyle=foam;ctx.fillRect(0,row,w,1)
   ctx.fillStyle='#e9fff775'
   if(row%17<11)ctx.fillRect(crest+74+18*Math.sin(angle*29),row,7,1)
  }
 })
 const bankFoam=paint((ctx,w,h)=>{
  for(let i=0;i<35;i++){
   const x=(i+.2)*w/35
   const reach=12+8*Math.sin(i*2.17)
   ctx.fillStyle=i%3?'#def4e8a0':'#fff3c8e6'
   ctx.beginPath()
   ctx.moveTo(x,26)
   ctx.quadraticCurveTo(x+14,7,x+reach,35)
   ctx.quadraticCurveTo(x+reach*.73,84+(i%5)*18,x+3,59)
   ctx.quadraticCurveTo(x+reach*.67,47,x,26)
   ctx.fill()
   ctx.fillRect(x+reach*.8,86+(i%4)*19,3+i%5,6)
  }
 },512,256).map
 function paintedBankMesh(data,map,foam){
  const [points,uv,indices]=data
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float ends=min(vMapUv.x,1.-vMapUv.x);
    diffuseColor.a*=smoothstep(.01,.12,ends);
    ${foam?'':'diffuseColor.a*=1.-smoothstep(.89,1.,vMapUv.y);'}
   `)
  }
  material.customProgramCacheKey=()=>foam?'painted-bank-foam':'painted-bank-rock'
  const mesh=new T.Mesh(geometry,material)
  mesh.renderOrder=foam?14:12
  scene.add(mesh)
 }
 for(const bank of banks){
  paintedBankMesh(bank.land,rockPaint,false)
  paintedBankMesh(bank.foam,bankFoam,true)
 }
 surf.transparent=true;surf.depthWrite=false
 for(const side of [-1,1]){
  for(const [start,end,branch] of [[0,340,'main'],[340,660,side<0?'road':'water'],[660,L,'main']]){
   ribbon(start,end,branch,(w,j,s)=>{
    if(side<0&&inReturnDip(s)){
     // Trace the actual shore as it sweeps over the curb.
     let dry=0,wet=w+11
     for(let i=0;i<10;i++){
      const mid=(dry+wet)/2
      if(ground(s,-mid).wet)wet=mid
      else dry=mid
     }
     const blend=Math.min(1,(s-916)/20,(1050-s)/20)
     return -(w+9.25+(wet-w-9.25)*blend+(j?1:-1)*(2.05-blend))
    }
    return side*(w+(j?11.3:7.2))
   },()=>seaLevel+.026,surf,side<0?49:57)
  }
 }

 // Swept foam curls taper toward the tail of the wake.
 const foamMap=paint((ctx,w,h)=>{
  ctx.fillStyle='#fff'
  for(let i=0;i<260;i++){
   const y=i*h/260,phase=y/h*Math.PI*2
   const center=w*(.49+.07*Math.sin(3*phase)+.05*Math.sin(8*phase))
   const fleck=i%3!==0
   const x=center+Math.sin(i*27.73)*w*(fleck?.36:.095)
   const size=(fleck?3:12)*(1+.66*Math.sin(i*8.19))
   for(const row of [y-h,y,y+h]){
    ctx.beginPath()
    ctx.moveTo(x-size,row)
    ctx.quadraticCurveTo(x-size*.3,row-size*1.45,x+size,row)
    ctx.quadraticCurveTo(x,row+size,x+size*.68,row+size*2.65)
    ctx.closePath()
    ctx.fill()
   }
  }
 },192,512).map
 const wakeGeometry=new T.BufferGeometry()
 const wakeVertices=new T.BufferAttribute(new Float32Array(4*24*12*3),3)
 const wakeAlpha=new T.BufferAttribute(new Float32Array(4*24*12),1)
 const wakeUV=new T.BufferAttribute(new Float32Array(4*24*12*2),2)
 wakeGeometry.setAttribute('uv',wakeUV)
 wakeGeometry.setAttribute('position',wakeVertices)
 wakeGeometry.setAttribute('foam',wakeAlpha)
 const wake=new T.Mesh(wakeGeometry,new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{foamMap:{value:foamMap}},
  vertexShader:`attribute float foam;varying float opacity;varying vec2 brush;
   void main(){brush=uv;opacity=foam;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying float opacity;varying vec2 brush;uniform sampler2D foamMap;
   void main(){
   float coverage=texture2D(foamMap,brush).a;
   gl_FragColor=vec4(1.5,1.9,1.95,smoothstep(.12,.55,coverage)*opacity);
   #include <colorspace_fragment>
   }`
 }))
 wake.frustumCulled=false;wakeGeometry.setDrawRange(0,0);scene.add(wake)
 const trails=Array.from({length:4},()=>[])
 function updateWakes(time,cars){
  let vertex=0
  function put(p,side,u){
   const age=time-p.t
   const offset=.86+age*4.3+(u-.5)*(1.24+age*1.7)
   wakeVertices.setXYZ(vertex,p.x+p.nx*side*offset,p.y,p.z+p.nz*side*offset)
   wakeUV.setXY(vertex,u,p.run/5+side*.21)
   wakeAlpha.setX(vertex++,Math.max(0,1-age/.29)**1.3)
  }
  for(const c of cars){
   const trail=trails[c.id]
   if(!trail)continue
   while(trail.length&&time-trail[0].t>.78)trail.shift()
   const previous=trail.at(-1)
   if(c.wet&&c.air<.22&&Math.abs(c.v)>6&&!c.left&&(!previous||time-previous.t>.032)){
    const p=pose(c.distance,lane(wrap(c.distance),c.branch)+c.d)
    const angle=c.travelHeading??p.a+c.yaw
    p.run=previous?(previous.run+Math.hypot(p.x-previous.x,p.z-previous.z)):0
    p.t=time;p.nx=-Math.sin(angle);p.nz=Math.cos(angle);p.y=seaLevel+.045
    if(trail.length===25)trail.shift()
    trail.push(p)
   }
   for(let i=1;i<trail.length;i++){
    const a=trail[i-1],b=trail[i]
    if(b.t-a.t>.18||Math.hypot(b.x-a.x,b.z-a.z)>8)continue
    if(time-b.t>.29)continue
    for(const side of [-1,1]){
     put(a,side,0);put(a,side,1);put(b,side,0)
     put(a,side,1);put(b,side,1);put(b,side,0)
    }
   }
  }
  wakeGeometry.setDrawRange(0,vertex)
  if(vertex){wakeVertices.needsUpdate=true;wakeAlpha.needsUpdate=true;wakeUV.needsUpdate=true}
 }

 function box(p,w,h,l,color){

 const o=new T.Object3D();o.position.set(p.x,p.y,p.z);o.rotation.y=-p.a;o.scale.set(l,h,w);o.updateMatrix();solids.push([o.matrix,color])

 }

 function panel(p,w,h,mat){

 const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.rotation.y=-p.a-Math.PI/2;m.position.set(p.x,p.y,p.z);scene.add(m)
 return m

 }

 function sign(name,bg,fg){

 return paint((x,w,h)=>{

 x.fillStyle=ink;x.fillRect(0,0,w,h);x.fillStyle=bg;x.fillRect(10,10,w-20,h-20)

 x.fillStyle=fg;x.font='180px Race, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(name,w/2,h*.46,w-75)

 },1024,256)

 }

 const arrows=[-1,1].map(k=>paint((x,w,h)=>{

 x.fillStyle=ink;x.fillRect(0,0,w,h);x.fillStyle=gold

 x.translate(256,128);x.scale(k,1)

 for(let i=-2;i<=1;i++){

 x.beginPath();x.moveTo(125*i,-101);x.lineTo(125*i+56,-101);x.lineTo(125*i+125,0);x.lineTo(125*i+56,101);x.lineTo(125*i,101);x.lineTo(125*i+69,0);x.fill()

 }

 },512,256))

 const arrowPosts=breakwaterArrowPosts.map(sign=>{
  const {x,y,z,a,side,panelHeight}=sign
  const rest=new T.Vector3(x,y+panelHeight*.5,z)
  // Turn the face slightly toward the racing line on either side of the road.
  const facing=-a-Math.PI/2-side*T.MathUtils.degToRad(14)
  const group=new T.Group()
  group.position.copy(rest)
  group.rotation.y=facing
  const post=new T.Mesh(new T.BoxGeometry(.33,panelHeight,.35),new T.MeshStandardMaterial({color:0x172132,roughness:.73}))
  post.castShadow=true
  // Put the artwork directly on the panel's +Z face. A separate plane
  // just above it can flicker as the camera moves and depth precision changes.
  const edge=post.material
  const plate=new T.Mesh(new T.BoxGeometry(2.6,1.3,.075),
   [edge,edge,edge,edge,arrows[side===1?0:1],edge])
  plate.position.set(0,panelHeight*.5,.204)
  plate.castShadow=true
  group.add(post,plate)
  scene.add(group)
  return {group,rest,facing,panelHeight,side}
 })
 const arrowByStation=new Set(breakwaterArrowPosts.map(({s,branch,side})=>branch+':'+s+':'+side))
 function breakArrowPost(id,c,speed,time){
  const post=arrowPosts[id]
  if(!post||post.impact)return
  const sign=breakwaterArrowPosts[id]
  const heading=(c.travelHeading??(bearing(c.distance,c.branch)+c.yaw))+(c.v<0?Math.PI:0)
  const forward=new T.Vector3(Math.cos(heading),0,Math.sin(heading))
  // Carry the sign ahead of the bumper before drag lets the car pass it.
  const launch=speed*1.06+3.4
  post.impact={time,last:time,s:sign.s,x:lane(sign.s,sign.branch)+sign.side*(sign.branch==='main'?width(sign.s):7),
   heading:heading+Math.atan2(post.side*2.7,launch),speed:launch,
   vy:5.8+Math.min(1.6,speed*.04)+Math.max(0,c.vy||0)*.55,
   axis:new T.Vector3(forward.z,0,-forward.x),forward}
 }
 function resetArrowPosts(){
  for(const post of arrowPosts){
   post.impact=null
   post.group.visible=true
   post.group.position.copy(post.rest)
   post.group.rotation.set(0,post.facing,0)
  }
 }
 function updateArrowPosts(time){
  for(const post of arrowPosts){
   if(!post.impact)continue
   const {group,facing,impact}=post
   const age=time-impact.time
   group.visible=age<5
   if(!group.visible||impact.settled)continue
   while(impact.last<time){
    const dt=Math.min(1/60,time-impact.last)
    impact.last+=dt
    const move=manualMove(impact.s,impact.x,impact.heading,impact.speed*dt)
    impact.s=wrap(impact.s+move.ds);impact.x=move.x
    const floor=ground(impact.s,impact.x).height+.19
    impact.vy-=19*dt
    group.position.y+=impact.vy*dt
    impact.speed*=Math.exp(-dt*(impact.bounced?6:impact.last-impact.time<.42?.26:2.6))
    if(group.position.y<=floor){
     group.position.y=floor
     if(impact.bounced){impact.settled=true;break}
     impact.bounced=true
     impact.vy=2.6
     impact.speed*=.4
    }
   }
   const p=pose(impact.s,impact.x)
   group.position.x=p.x;group.position.z=p.z
   const spin=T.MathUtils.smoothstep(age,0,.95)
   const flip=T.MathUtils.smoothstep(age,.34,1.02)
   group.rotation.set(0,facing,0)
   group.rotateOnWorldAxis(impact.forward,post.side*spin*Math.PI*2)
   group.rotateOnWorldAxis(impact.axis,flip*Math.PI*2.5)
  }
 }

 for(const [start,end,b] of [[0,340,'main'],[340,660,'road'],[340,660,'water'],[660,L,'main']]){

 const wet=b==='water'

 for(const k of [-1,1]){
 const lo=start,hi=end
 for(let s=lo+12;s<hi;s+=24){
 const p=pose(s,lane(s,b)+k*(b==='main'?width(s):7),b)
 if(wet){
 p.y+=.46;box(p,.5,1.4,.55,0xff5320);p.y+=.3;box(p,.54,.16,.59,0xffedb7)
 }else{
 if(arrowByStation.has(b+':'+s+':'+k))continue
 p.y+=1;box(p,.33,1.75,.35,0x172132)
 p.y+=.76;box(p,.39,.26,.41,0xff8a19)
 }
 }
 }
 }
 for(const rail of breakwaterGuardrails){
 const railPoint=s=>pose(s,width(s)+rail.offset)
 for(let s=rail.start;s<rail.end;s+=3){
  const next=Math.min(s+3,rail.end)
  const a=railPoint(s),b=railPoint(next)
  const heightA=guardrailHeight(rail,s),heightB=guardrailHeight(rail,next)
  const span=new T.Vector3(b.x-a.x,b.y+heightB-a.y-heightA,b.z-a.z)
  const midpoint=new T.Vector3(a.x,a.y+heightA,a.z).addScaledVector(span,.5)
  const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),span.clone().normalize())
  for(const [height,depth,color] of [[.42,.18,0x151b2a],[.28,.26,0xffb722]]){
   const position=midpoint.clone()
   position.y-=height/2
   solids.push([new T.Matrix4().compose(position,rotation,new T.Vector3(span.length()+.10,height,depth)),color])
  }
  const post=s===rail.start?0xff6926:0x172132
  box({...a,y:a.y+heightA*.48},.30,heightA*.98,.30,post)
 }
 const endPost=railPoint(rail.end)
 const endHeight=guardrailHeight(rail,rail.end)
 box({...endPost,y:endPost.y+endHeight*.48},.34,endHeight,.38,0xff6926)
 }
 let channelSign
 const channelClear=sign('CHANNEL','#4defea',ink)
 const channelWarning=paint((x,w,h)=>{
  x.fillStyle=ink;x.fillRect(0,0,w,h)
  x.fillStyle=gold;x.fillRect(10,10,w-20,h-20)
  x.textAlign='center';x.textBaseline='middle'
  x.fillStyle=ink;x.font='105px Race, sans-serif'
  x.fillText('CHANNEL',w/2,66,w-70)
  x.fillRect(20,119,w-40,h-139)
  x.fillStyle=gold;x.font='92px Race, sans-serif'
  x.fillText('AGAINST CURRENT',w/2,181,w-100)
 },1024,256)
 function gantry(s,label,color){
 const w=width(s),beam=pose(s)
 beam.y+=6
 for(const k of [-1,1]){
 const foot=pose(s,k*(w-.3))
 const height=beam.y+.70-foot.y
 box({...foot,y:foot.y+height/2},.48,height,.6,0x182238)
 box({...foot,y:foot.y+1.45},.64,2.9,.76,0xff6926)
 }
 const p=beam;box(p,2*w,1.45,.52,0x121929)
 p.x-=Math.cos(p.a)*.35;p.z-=Math.sin(p.a)*.35
 if(s===334){
 for(const k of [-1,1]){
 const j=pose(s,k*7);j.x-=Math.cos(j.a)*.35;j.z-=Math.sin(j.a)*.35;j.y=p.y
 if(k<0)panel(j,11,2.35,sign('SEAWALL',gold,ink))
 else channelSign=panel(j,11,2.35,channelClear)
 }
 }else panel(p,10,2.35,sign(label,color,ink))
 }
 gantry(0,'FASTER',gold);gantry(334);gantry(180,'01   //   DOCK',white);gantry(675,'03   //   MERGE',white);gantry(820,'04   //   CREST',gold)
 const checks=paint(x=>{for(let i=0;i<24;i++)for(let j=0;j<2;j++){x.fillStyle=(i+j)%2?white:ink;x.fillRect(i*512/24,j*256,22,256)}})
 ribbon(0,2,'main',(w,j)=>j?w:-w,(_,y)=>y+.036,checks,2)
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.7}),solids.length)
 mesh.castShadow=mesh.receiveShadow=true
 solids.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});scene.add(mesh)
 const update=(t,c,cars)=>{

  surf.map.offset.y=t*.012
  channelSign.material=c.flow<0?channelWarning:channelClear
  showBadges(t,c)
  updateWakes(t,cars)
  updateArrowPosts(t)
 }
 return Object.assign(update,{breakArrowPost,resetArrowPosts})
}
