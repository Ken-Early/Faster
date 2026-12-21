import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const ink = 0x142032, ivory = 0xffebc9, red = 0xdc333a, amber = 0xffac12, steel = 0x4e6480;
function paint(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function backdrop(scene, rand) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1050,48,24),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    vertexShader:`
      varying float h;
      void main(){
        h = normalize(position).y;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying float h;
      void main(){
        vec3 c=mix(vec3(.56,.89,.99),vec3(.002,.51,.85),smoothstep(-.035,.22,h));
        c=mix(c,vec3(.006,.144,.5),smoothstep(.18,.68,h));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = 10;
  scene.add(sky);

  // Scalloped cloud banks with a halftone underside.
  const clouds = Array.from({length:4},()=>paint(512,g=>{
    const blobs=[];
    for(let i=0;i<95;i++) {
      const x=38+436*rand(), puff=Math.sin(Math.PI*(x-38)/436);
      const r=5+rand()*(17+28*puff);
      blobs.push([x,349-r-rand()*puff*(72+62*rand()),r]);
    }
    const circle=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,TAU);g.fill()};
    for(const [color,dy] of [['#aadefa',18],['#fff8ea',0],['#ffffff',-4]]) {
      g.fillStyle=color;
      for(const [x,y,r] of blobs)circle(x,y+dy,r);
    }
    g.globalCompositeOperation='source-atop';
    g.fillStyle='#b9e5ff';
    for(const [x,y,r] of blobs)if(rand()<.65)circle(x+8,y+42,r*.81);
    g.fillStyle='#599ccc66';
    for(let y=245;y<390;y+=5)for(let x=y%2*2;x<512;x+=5)circle(x,y,(y-245)/80);
  }));
  for(let i=0;i<19;i++){
    const a=i*TAU/19, w=280+rand()*420;
    const cloud=new THREE.Mesh(new THREE.PlaneGeometry(w,w*.72),new THREE.MeshBasicMaterial({
      map:clouds[i%4],alphaTest:.4,fog:false,depthWrite:false
    }));
    cloud.renderOrder=11;
    cloud.position.set(635*Math.sin(a),w*.15+rand()*58,635*Math.cos(a));
    cloud.lookAt(0,cloud.position.y,0);
    scene.add(cloud);
  }

  const grain=paint(256,g=>{
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      g.fillStyle='hsl(0 0% '+Math.floor(rand()*100)+'%)';
      g.fillRect(x,y,1,1);
    }
  });
  grain.colorSpace=THREE.NoColorSpace;
  const ocean=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),new THREE.ShaderMaterial({
    uniforms:{clock:{value:0},grain:{value:grain}},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 world;
      uniform float clock;
      uniform sampler2D grain;
      void main(){
        vec2 p=world.xz;
        float d=distance(cameraPosition,world);
        float t=clock*.13;
        float v=texture2D(grain,p*.00065+vec2(t*.01,0.)).r;
        vec2 q=p*vec2(.0015,.004)+vec2(v*.002,t*.005);
        float f=texture2D(grain,q).r*.68+texture2D(grain,q.yx*2.3-vec2(.02*t,.0)).r*.32;
        vec3 c=mix(vec3(.003,.105,.21),vec3(.0,.50,.51),.3*v+.38*step(.45,f)+.28*step(.57,f));
        c=mix(c,vec3(.29,.91,.94),smoothstep(.675,.71,f));
        c+=vec3(2.7,2.35,1.7)*smoothstep(.71,.77,f);
        vec3 reflected=reflect(normalize(world-cameraPosition),normalize(vec3((v-.5)*.42,1.,(f-.5)*.58)));
        c+=vec3(3.,2.5,1.7)*pow(max(dot(reflected,normalize(vec3(-.69,1.,1.51))),0.),64.);
        c=mix(c,vec3(.53,.79,.96),.32*pow(1.-abs(reflected.y),5.));
        c=mix(c,vec3(.22,.67,.85),smoothstep(90.,540.,d));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  ocean.renderOrder=9;
  ocean.rotation.x=-Math.PI/2;
  ocean.position.y=-.6;
  scene.add(ocean);
  return time=>{ocean.material.uniforms.clock.value=time};
}

export function scenery(scene,track) {
  let seed=6114;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const sea=backdrop(scene,rand);
  const texture=paint(256,g=>{
    g.fillStyle='white';g.fillRect(0,0,256,256);
    for(let i=0;i<270;i++) {
      const x=rand()*256,y=rand()*256;
      g.fillStyle=rand()<.44?'#39211e50':'#1a254324';
      g.fillRect(x,y,rand()*3,rand()*7);
      if(i%3===0)g.fillRect(x,y,.9,rand()*50);
    }
    g.fillStyle='#26203262';
    g.fillRect(0,0,256,2);g.fillRect(0,0,1,256);
    for(let i=0;i<45;i++)g.fillRect(rand()*256,0,2,rand()*24);
  });
  const mat=new THREE.MeshLambertMaterial({map:texture,vertexColors:true,flatShading:true});
  const edges=new THREE.LineBasicMaterial({color:0x111829});
  let pieces=[], lines=[];
  const add=(geo,pos,color,outline=false,rotation=null)=>{
    if(rotation)geo.applyQuaternion(rotation);
    geo.translate(pos.x,pos.y,pos.z);
    if(outline)lines.push(new THREE.EdgesGeometry(geo,28));
    if(geo.index)geo=geo.toNonIndexed();
    const a=new Float32Array(geo.attributes.position.count*3), c=new THREE.Color(color);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    geo.setAttribute('color',new THREE.BufferAttribute(a,3));
    pieces.push(geo);
  };
  const box=(x,y,z,w,h,d,c,b=true)=>add(new THREE.BoxGeometry(w,h,d),V(x,y,z),c,b);
  const tube=(a,b,r,c,n=10,r2=r,outline=false)=>{
    const axis=b.clone().sub(a);
    add(new THREE.CylinderGeometry(r2,r,axis.length(),n),a.clone().lerp(b,.5),c,outline,
      new THREE.Quaternion().setFromUnitVectors(V(0,1,0),axis.normalize()));
  };
  const flush=(obj=scene)=>{
    const solid=new THREE.Mesh(mergeGeometries(pieces),mat);solid.castShadow=solid.receiveShadow=true;obj.add(solid);
    if(lines.length)obj.add(new THREE.LineSegments(mergeGeometries(lines),edges));
    pieces=[];lines=[];
  };
  const stack=(x,z,y,r,h)=>{
    const ring=(base,len,rad,c)=>tube(V(x,base,z),V(x,base+len,z),rad,c,28,rad,true);
    for(let i=0;i<6;i++){
      ring(y+h*i/6,h/6,r,i%2?red:ivory);
      ring(y+h*i/6,.13,r+.05,ink);
    }
    const top=y+h;
    ring(top,.68,r+1.25,steel);
    ring(top+.68,1.88,r*.82,ink);
    ring(top+2.56,.42,r*.9,ivory);
    ring(top+3,1,r*.47,amber);
    ring(top+4,7,.18,ink);
    ring(top+11,.66,.4,red);
    for(let j=0;j<24;j++){
      const a=j*TAU/24;
      const rail=(angle,height)=>V(x+Math.cos(angle)*(r+1),top+height,z+Math.sin(angle)*(r+1));
      tube(rail(a,.65),rail(a,2.45),.11,ink,5);
      tube(rail(a,2.45),rail(a+TAU/24,2.45),.16,amber,6);
      if(j%4===0)tube(rail(a,-h),rail(a,0),.35,steel,8);
    }
    for(let i=0;i<h;i+=1.4)box(x,y+i,z+r+1,1.7,.16,.16,amber,false);
    for(const side of [-.8,.8])box(x+side,top-h*.5,z+r+1,.19,h,.19,ink,false);
  };
  function plant(x,z,s) {
    const group=new THREE.Group();
    box(0,2,0,64,10,43,ivory);
    box(0,.2,0,65,3,44,steel);
    box(0,6,0,65,.8,44,red);
    for(let i=-3;i<=3;i++){
      box(9*i,3,22,1.6,9,2,ivory);
      if(i!==3){
        const a=9*i+4.5;
        tube(V(a,1,21),V(a,1,22.4),3.45,steel,16);
        tube(V(a,1,22.4),V(a,1,22.6),2.95,ink,16);
        for(let k=0;k<6;k++)tube(V(a,1,22.7),V(a+2.8*Math.cos(k*TAU/6),1+2.8*Math.sin(k*TAU/6),22.7),.2,steel,5);
      }
    }
    for(const side of [-1,1]){
      const h=side===1?10:16;
      box(side*21,7+h/2,0,16,h,29,ivory);
      box(side*21,7+h,0,17,.8,30,ink);
      box(side*21,8+h,-2,7,2,12,steel);
      for(let i=-2;i<=2;i++){
        box(side*21+i*2.8,4+h,14.6,2.3,3,.25,ink);
        box(side*21+i*2.8,4+h,14.8,1.9,2.6,.1,0x25829a,false);
      }
    }
    stack(0,0,7,12,39);
    flush(group);
    group.position.set(x,0,z);
    group.rotation.y=Math.atan2(x,z)+(Math.hypot(x,z)>200?Math.PI:0);
    group.scale.setScalar(s);
    scene.add(group);
  }
  plant(58,46,1);
  plant(-54,-41,.81);
  plant(39,-62,.59);
  // Elevated water mains and flange couplings
  for(const [a,b] of [[V(-54,13,-41),V(39,13,-62)],[V(39,13,-62),V(58,13,46)],[V(58,11,46),V(-54,11,-41)]]){
    tube(a,b,2.3,ivory,14);
    for(let i=1;i<12;i++){
      const p=a.clone().lerp(b,i/12);
      tube(p,p.clone().lerp(b,.5/p.distanceTo(b)),2.7,ink,14);
      if(i%2===0) {
        box(p.x,p.y/2,p.z,2,p.y,2,red);
        box(p.x,p.y-2,p.z,6,1,6,steel);
      }
    }
  }
  flush();

  // A gatehouse on the far headland is the visual anchor on the grid.
  plant(192,191,1.32);
  const rotors=[];
  function turbine(x,y,z,scale) {
    const pole=V(x,y+42*scale,z);
    tube(V(x,y-3,z),pole,1.8*scale,ivory,10,.85*scale,true);
    const facing=Math.atan2(-x,-z)+.37;
    const forward=V(Math.sin(facing),0,Math.cos(facing));
    tube(pole.clone().addScaledVector(forward,-3),pole.clone().addScaledVector(forward,3),2,ivory,10,1.6,true);
    flush();
    const mast=new THREE.Group(),rotor=new THREE.Group();
    mast.position.copy(pole).addScaledVector(forward,3.5);
    mast.rotation.y=facing;
    mast.scale.setScalar(scale);
    mast.add(rotor);
    scene.add(mast);
    tube(V(0,0,0),V(0,0,2),1.82,ivory,10,.64,true);
    for(let j=0;j<3;j++) {
      const a=j*TAU/3,p=r=>V(Math.sin(a)*r,Math.cos(a)*r,0);
      tube(p(1),p(7),.61,ivory,5,1.39,true);
      tube(p(7),p(22),1.39,ivory,5,.58,true);
      tube(p(22),p(26),.58,red,5,.34,true);
    }
    flush(rotor);
    rotors.push([rotor,rand()*TAU,.52+rand()*.19]);
  }
  for(const [start,length,dist] of [[.38,1.04,314],[1.89,.81,281],[3.03,.93,327],[4.53,1.06,302],[5.9,.31,307]]){
    const height=t=>24+25*Math.sin(Math.PI*t)+7*Math.cos(t*14);
    for(let j=0;j<length*30;j++){
      const t=j/(length*30),a=start+t*length;
      const r=dist+rand()*33;
      const x=r*Math.sin(a),z=r*Math.cos(a),h=height(t)+rand()*6;
      const top=V(x,h,z),radius=14+rand()*16;
      tube(V(x*.96,-9,z*.96),top,radius*1.26,[0xdbbeac,0xc5b8bb,0xffe0c3][j%3],6,radius);
      tube(top,V(x,h+4,z),radius+.25,j%2?0x84bb38:0xa8c745,6,radius*.88);
      add(new THREE.DodecahedronGeometry(5+rand()*8),V(x*.86,0,z*.86),0x64637a);
    }
    flush();
    for(let j=0;j<Math.ceil(length*3);j++) {
      const t=(j+.5)/Math.ceil(length*3),a=start+t*length;
      turbine((dist+11)*Math.sin(a),height(t)+5,(dist+11)*Math.cos(a),.86+rand()*.46);
    }
  }
  return time=>{
    sea(time);
    for(const [rotor,phase,speed] of rotors) rotor.rotation.z=phase+speed*time;
  };
}
