import {ground,bump} from './sim.js'
import * as T from 'three'
import {bearing,delta,pose,lane,width,wrap,L,watches} from './sim.js'
export function buildTrack(scene,watchesOnly=false){
 const ink='#121929',gold='#ffbd18',white='#fff6d8'
 function paint(draw,w=512,h=512){
 const el=document.createElement('canvas');el.width=w;el.height=h
 const x=el.getContext('2d')
 draw(x,w,h)
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.wrapT=tex.wrapS=T.RepeatWrapping;tex.anisotropy=8
 return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})
 }
 const dial=paint(ctx=>{
  ctx.translate(256,256)
  ctx.lineWidth=12;ctx.strokeStyle=ink;ctx.lineJoin='round';ctx.lineCap='round'
  function disk(x,y,r,color){
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.stroke()
  }
  for(const side of [-1,1]){
   ctx.save();ctx.scale(side,1)
   for(let j=2;j>=0;j--){
    const y=j*45
    ctx.beginPath();ctx.moveTo(92,18+y);ctx.lineTo(111,-37+y)
    ctx.lineTo(248-j*32,-91+y*1.6);ctx.quadraticCurveTo(238-j*32,-6+y*1.4,92,18+y)
    ctx.fillStyle=j?'#98eeff':white;ctx.fill();ctx.stroke()
   }
   ctx.restore()
  }
  ctx.fillStyle=gold;ctx.fillRect(-33,-160,66,45);ctx.strokeRect(-33,-160,66,45)
  disk(0,7,128,'#ed7908');disk(0,-3,125,gold);disk(0,-3,94,white)
  for(let i=0;i<12;i++){
   ctx.rotate(Math.PI/6);ctx.fillStyle=ink;ctx.fillRect(-4,-85,8,i%3===2?17:10)
  }
  ctx.beginPath();ctx.moveTo(-48,-26);ctx.lineTo(0,0);ctx.lineTo(33,-65);ctx.stroke()
  disk(0,0,12,'#ff4828')
 })
 const token=new T.SpriteMaterial({map:dial.map,fog:false,alphaTest:.1})
 const pickups=watches.map(([s,x])=>{
  const p=pose(s,x),sprite=new T.Sprite(token)
  sprite.position.set(p.x,p.y+1.35,p.z);sprite.scale.setScalar(3.35)
  scene.add(sprite);return {sprite,y:p.y+1.35}
 })
 document.documentElement.style.setProperty('--watch','url('+dial.map.image.toDataURL()+')')
 const showWatches=(t,c)=>{

  token.rotation=.1*Math.sin(t*3)
  pickups.forEach(({sprite,y},i)=>{
   sprite.visible=!c.finish&&!c.collected.has(i)
   sprite.position.y=y+.16*Math.sin(t*4+i)
  })
 }
 if(watchesOnly)return showWatches
 const road=paint(x=>{
 x.fillStyle='#505361';x.fillRect(0,0,512,512)
 for(let i=0;i<27000;i++){
 x.fillStyle=Math.random()<.5?'#0b102538':'#ffe9de26'
 x.fillRect(Math.random()*512,Math.random()*512,Math.random()*2,Math.random()*5)
 }
 for(let i=0;i<140;i++){
 x.fillStyle='#0e142110';x.fillRect(25+Math.random()*460,0,Math.random()*5,512)
 }
 for(const xx of [0,492]){
 for(let j=0;j<8;j++){x.fillStyle=j%2?'#e54423':white;x.fillRect(xx,j*64,20,64)}
 x.fillStyle=ink;x.fillRect(xx?487:20,0,5,512)
 x.fillStyle=gold;x.fillRect(xx?478:30,0,4,512)
 }
 x.fillStyle='#fff3cfaa';x.fillRect(253,0,6,140);x.fillRect(253,256,6,140)
 })
 const water=paint(x=>{
 x.fillStyle='#008c9e';x.fillRect(0,0,512,512)
 for(let j=0;j<1800;j++){
 let u=Math.random()*512,v=Math.random()*512
 x.fillStyle=['#01354d66','#92fff580','#02b4ba','#05567a99','#fffcebcc'][j%5]
 x.beginPath();x.moveTo(u,v);x.lineTo(u+Math.random()*37,v-4);x.lineTo(u+7,v+Math.random()*5);x.fill()
 }
 })
 const sand=paint(x=>{
 x.fillStyle='#bf9560';x.fillRect(0,0,512,512)
 for(let i=0;i<4500;i++){x.fillStyle=i%2?'#603f3640':'#ffe8ab60';x.fillRect(Math.random()*512,Math.random()*512,2+Math.random()*12,2)}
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
 const surface=new T.MeshStandardMaterial({map:mat.map,vertexColors:true,side:T.DoubleSide,roughness:mat===water?.17:mat===road?.69:.93,metalness:mat===water?.28:.02,bumpMap:mat.map,bumpScale:mat===water?.09:.028})
 if(mat===road)surface.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float shore=smoothstep(.29,.49,abs(vMapUv.x-.5));
   float damp=shore*smoothstep(.28,.72,sin(vMapUv.y*3.8)*.36+.5+.12*sin(vMapUv.x*76.));
   roughnessFactor=mix(roughnessFactor,.22,damp);
   diffuseColor.rgb*=1.-.35*damp;
  `)
 }
 const stripMesh=new T.Mesh(g,surface);stripMesh.receiveShadow=true;scene.add(stripMesh)
 }
 for(const [a,b] of [[0,340],[660,L]])strip(a,b,s=>[-width(s),width(s)],road,24,true)
 for(const b of ['water','road'])strip(340,660,s=>[lane(s,b)-7,lane(s,b)+7],b==='water'?water:road,16,true)
 strip(340,660,s=>[lane(s,'road')+7,lane(s,'water')-7],sand,20)
 for(const k of [-1,1]){
 const edge=s=>s>=340&&s<=660?lane(s,k<0?'road':'water')+7*k:k*width(s)
 strip(0,L,s=>[edge(s),edge(s)+k*9],sand,9)
 strip(0,L,s=>[edge(s)+k*9,edge(s)+k*44],water,5)
 }
 function ribbon(start,end,b,offset,h,mat,repeat){

 const verts=[],uv=[],idx=[]

 for(let s=start;s<=end;s++){

 const w=b==='main'?width(s):7

 for(let j=0;j<2;j++){

 const p=pose(s,lane(s,b)+offset(w,j),b)

 verts.push(p.x,p.y+h(j),p.z);uv.push(j,(s-start)/repeat)

 }

 let n=(s-start)*2

 if(s>start)idx.push(n-2,n-1,n,n,n-1,n+1)

 }

 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)

 scene.add(new T.Mesh(g,mat))

 }

 const solids=[]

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
 ribbon(0,2,'main',(w,j)=>j?w:-w,()=>.036,checks,2)
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.7}),solids.length)
 mesh.castShadow=mesh.receiveShadow=true
 solids.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});scene.add(mesh)
 return (t,c)=>{water.map.offset.y=-t*.26;showWatches(t,c)}
}
