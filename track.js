import {ground,bump,seaLevel} from './sim.js'
import * as T from 'three'
import {bearing,delta,pose,lane,width,wrap,L,badges,breakwaterGuardrails,guardrailHeight} from './sim.js'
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
 const pickups=badges.map(([s,x])=>{
  const p=pose(s,x),sprite=new T.Sprite(token)
  sprite.position.set(p.x,p.y+1.35,p.z);sprite.scale.setScalar(3.35)
  scene.add(sprite);return {sprite,y:p.y+1.35}
 })
 document.documentElement.style.setProperty('--badge','url('+badgeArt.map.image.toDataURL()+')')
 const showBadges=(t,c)=>{

  token.rotation=.1*Math.sin(t*3)
  pickups.forEach(({sprite,y},i)=>{
   sprite.visible=!c.finish&&!c.collected.has(i)
   sprite.position.y=y+.16*Math.sin(t*4+i)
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
 const sand=paint(x=>{
 x.fillStyle='#bf9560';x.fillRect(0,0,512,512)
 for(let i=0;i<950;i++){x.fillStyle=i%2?'#603f3640':'#ffe8ab60';x.fillRect(Math.random()*512,Math.random()*512,2+Math.random()*12,2)}
 })
 function strip(start,end,extent,mat,n,roadway=false){
 const v=[],uv=[],idx=[],colors=[]
 for(let s=start;s<=end;s++){
 const [a,b]=extent(s)
 for(let j=0;j<=n;j++){
 const x=a+(b-a)*j/n,p=pose(s,x),h=ground(s,x).height
 v.push(p.x,h,p.z);uv.push(roadway?j/n:x/9,s/16)
 const mark=bump(s,x)>.03
 colors.push(mark?2.7:1,mark?1.48:1,mark?.22:1)
 const i=v.length/3-1
 if(j&&s>start)idx.push(i-n-2,i-n-1,i,i-n-2,i,i-1)
 }}
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
 g.computeVertexNormals()
 const surface=new T.MeshStandardMaterial({map:mat.map,vertexColors:true,side:T.DoubleSide,roughness:mat===road?.69:.93,metalness:.02,bumpMap:mat.map,bumpScale:.028})
 if(mat===road)surface.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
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

 const p=pose(s,lane(s,b)+offset(w,j),b)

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
 surf.transparent=true;surf.depthWrite=false
 for(const side of [-1,1]){
  for(const [start,end,branch] of [[0,340,'main'],[340,660,side<0?'road':'water'],[660,L,'main']]){
   ribbon(start,end,branch,(w,j)=>side*(w+(j?11.3:7.2)),()=>seaLevel+.026,surf,side<0?49:57)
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

 for(const [start,end,b] of [[0,340,'main'],[340,660,'road'],[340,660,'water'],[660,L,'main']]){

 const wet=b==='water'

 for(const k of [-1,1]){
 const lo=start,hi=end
 for(let s=lo+12;s<hi;s+=24){
 const p=pose(s,lane(s,b)+k*(b==='main'?width(s):7),b)
 if(wet){
 p.y+=.46;box(p,.5,1.4,.55,0xff5320);p.y+=.3;box(p,.54,.16,.59,0xffedb7)
 }else{
 p.y+=1;box(p,.33,1.75,.35,0x172132)
 const curve=delta(bearing(s+22,b),bearing(s,b))
 if(Math.abs(curve)>.09&&k*curve<0&&s>30&&Math.abs(s-340)>40){
 p.y+=.84;panel(p,2.6,1.3,arrows[k===1?0:1])
 }else{p.y+=.76;box(p,.39,.26,.41,0xff8a19)}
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
 function gantry(s,label,color){
 const w=width(s)
 for(const k of [-1,1]){
 const p=pose(s,k*(w-.3));p.y+=3.35;box(p,.48,6.7,.6,0x182238)
 p.y-=1.9;box(p,.64,2.9,.76,0xff6926)
 }
 const p=pose(s);p.y+=6;box(p,2*w,1.45,.52,0x121929)
 p.x-=Math.cos(p.a)*.35;p.z-=Math.sin(p.a)*.35
 if(s===334){
 for(const k of [-1,1]){
 const j=pose(s,k*7);j.x-=Math.cos(j.a)*.35;j.z-=Math.sin(j.a)*.35;j.y=p.y
 panel(j,11,2.35,sign(k<0?'SEAWALL':'CHANNEL',k<0?gold:'#4defea',ink))
 }
 }else panel(p,10,2.35,sign(label,color,ink))
 }
 gantry(0,'FASTER',gold);gantry(334);gantry(180,'01   //   DOCK',white);gantry(675,'03   //   MERGE',white);gantry(820,'04   //   CREST',gold)
 const checks=paint(x=>{for(let i=0;i<24;i++)for(let j=0;j<2;j++){x.fillStyle=(i+j)%2?white:ink;x.fillRect(i*512/24,j*256,22,256)}})
 ribbon(0,2,'main',(w,j)=>j?w:-w,(_,y)=>y+.036,checks,2)
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.7}),solids.length)
 mesh.castShadow=mesh.receiveShadow=true
 solids.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});scene.add(mesh)
 return (t,c,cars)=>{

  surf.map.offset.y=t*.012
  showBadges(t,c)
  updateWakes(t,cars)
 }
}
