import * as coast from './coast.js'
import embankmentPaint from './embankment-paint.js'
import {pose,lane,seaLevel,L} from './sim.js'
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
    if(i<1 || i>5)scene.add(cloud);
  }

  const grain=paint(256,g=>{
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      g.fillStyle='hsl(0 0% '+Math.floor(rand()*100)+'%)';
      g.fillRect(x,y,1,1);
    }
  });
  grain.colorSpace=THREE.NoColorSpace;
  // Bake the shelf and the channel into a world-space tint mask once.
  const shelf=paint(1024,g=>{
    g.translate(512,512);g.scale(2,-2)
    g.fillStyle='black';g.fillRect(-256,-256,512,512)
    g.lineJoin='round';g.lineCap='round'
    for(const branch of ['road','water']){
      g.beginPath()
      for(let s=0;s<=L;s+=2){
        const p=pose(s,s>=340&&s<=660?lane(s,branch):0)
        g.lineTo(p.x,p.z)
      }
      for(const [width,value] of [[68,48],[55,92],[47,156],[40,230]]){
        g.lineWidth=width;g.strokeStyle='rgb('+value+',0,0)';g.stroke()
      }
    }
    g.beginPath()
    for(let s=366;s<=634;s+=2){
      const p=pose(s,lane(s,'water'))
      g.lineTo(p.x,p.z)
    }
    for(const [width,value] of [[18,65],[15,128],[13,190],[10,255]]){
      g.lineWidth=width;g.strokeStyle='rgb(230,'+value+',0)';g.stroke()
    }
  })
  shelf.colorSpace=THREE.NoColorSpace
  shelf.wrapS=shelf.wrapT=THREE.ClampToEdgeWrapping
  const clock={value:0}
  const sea=new THREE.MeshLambertMaterial()
  sea.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{clock,grain:{value:grain},shelf:{value:shelf}})
    shader.vertexShader='varying vec3 seaPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      seaPosition=(modelMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 seaPosition; uniform float clock; uniform sampler2D grain,shelf;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=seaPosition.xz;
      vec3 eye=normalize(cameraPosition-seaPosition);
      float distanceFade=smoothstep(15.,160.,distance(cameraPosition,seaPosition));
      vec2 drift=vec2(.15,-.22)*clock;
      float swell=texture2D(grain,(p+drift)*vec2(.00032,.00074)).r;
      vec2 warped=p+vec2(1.6,2.9)*(swell-.5);
      vec2 bands=texture2D(shelf,warped/512.+.5).rg;
      float wave=texture2D(grain,(warped-drift)*vec2(.00073,.0056)).r;
      float ripple=texture2D(grain,(p+drift)*vec2(.002,.014)).r;
      float crest=.58*wave+.23*ripple+.19*swell;
      float aa=max(.014,fwidth(crest)*.65);
      vec3 waterInk=mix(vec3(.002,.095,.17),vec3(.003,.43,.42),bands.r);
      waterInk=mix(waterInk,vec3(.003,.153,.235),bands.g);
      float brush=smoothstep(.56-aa,.56+aa,crest);
      waterInk+=vec3(.006,.092,.082)*brush*(1.-bands.g*.73);
      waterInk*=.84+.21*smoothstep(.32,.42,swell);
      float sunPath=pow(max(dot(normalize(eye.xz),vec2(.42,-.9075)),0.),12.);
      float glitter=smoothstep(.78-aa,.78+aa,crest+.07*sunPath);
      waterInk+=mix(vec3(.18,.40,.38),vec3(1.6,1.02,.44),sunPath)*glitter*(1.-distanceFade);
      waterInk=mix(waterInk,vec3(.11,.54,.63),distanceFade*.65);
      // Use the renderer's shadowed light to anchor vehicles to the water.
      outgoingLight=waterInk*mix(.50,1.,smoothstep(.36,.90,outgoingLight.r));
      #include <opaque_fragment>
    `)
  }
  const ocean=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),sea);
  ocean.receiveShadow=true;
  ocean.renderOrder=9;
  ocean.rotation.x=-Math.PI/2;
  ocean.position.y=seaLevel;
  scene.add(ocean);
  return time=>{clock.value=time};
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
  function plant(x,z,s,landmark=false) {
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
    stack(landmark?-8:0,landmark?-4:0,7,landmark?9:12,landmark?34:39);
    if(landmark){
      // A single broad intake joins the tower and the low pump hall.
      const start=V(-8,26,-4),elbow=V(12,26,8),end=V(30,11,17);
      tube(start,elbow,2.55,steel,14,2.55,true);
      tube(elbow,end,2.55,ivory,14,2.55,true);
      add(new THREE.IcosahedronGeometry(2.55,1),elbow,steel);
      for(const [a,b] of [[start,elbow],[elbow,end]]){
        const axis=b.clone().sub(a).normalize();
        for(const fraction of [.14,.51,.86]){
          const p=a.clone().lerp(b,fraction);
          tube(p,p.clone().addScaledVector(axis,.38),2.8,ink,14,2.8,true);
        }
      }
      box(19,13,10,1.8,25,2,red);
    }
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
  plant(202,209,1.08,true);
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
  const cliffs=new THREE.BufferGeometry();
  const positions=[],colors=[],rockUV=[];
  const palette=coast.palette.map(hex=>new THREE.Color('#'+hex));
  coast.indices.forEach((index,i)=>{
    const start=index*3;
    const [x,y,z]=coast.positions.slice(start,start+3);
    positions.push(x,y,z);
    const azimuth=(Math.atan2(x,z)+TAU)%TAU;
    rockUV.push(azimuth*2.4+y*.0017,THREE.MathUtils.clamp((y+3)/39,0,1));
    palette[coast.shades[Math.floor(i/3)]].toArray(colors,colors.length);
  });
  cliffs.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  cliffs.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  cliffs.setAttribute('uv',new THREE.Float32BufferAttribute(rockUV,2));
  const cliffPaint=new THREE.TextureLoader().load(embankmentPaint);
  cliffPaint.colorSpace=THREE.SRGBColorSpace;
  cliffPaint.wrapS=THREE.MirroredRepeatWrapping;
  cliffPaint.anisotropy=8;
  const rock=new THREE.MeshBasicMaterial({map:cliffPaint,vertexColors:true,side:THREE.DoubleSide});
  rock.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rockPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrockPoint=position;');
    shader.fragmentShader='varying vec3 rockPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=rockPoint;
      float strata=p.y*.19+p.x*.009+sin(p.z*.061)*.28+sin(p.x*.12+p.z*.07)*.06;
      float sketch=sin(dot(p,vec3(.29,.53,.41)))*sin(dot(p,vec3(.83,-.24,.49)));
      float wear=smoothstep(-.55,.52,sin(p.x*.071+p.z*.086+p.y*.14)+.31*sketch);
      float line=(1.-smoothstep(.018,.071,abs(fract(strata)-.43)))*wear;
      float lip=(1.-smoothstep(.012,.065,abs(fract(strata)-.51)))*wear;
      float fade=1.-smoothstep(130.,480.,distance(cameraPosition,p));
      float bands=smoothstep(.46,.51,fract(strata*.48))-.5;
      vec3 pigment=texture2D(map,vMapUv).rgb;
      float orange=smoothstep(.075,.48,pigment.r);
      vec3 painted=mix(diffuseColor.rgb*vec3(.33,.42,.58),vec3(.69,.41,.25),orange);
      painted*=.69+.51*smoothstep(.022,.20,pigment.g);
      float distanceBlend=mix(.60,.86,fade);
      diffuseColor.rgb=mix(diffuseColor.rgb,painted,distanceBlend);
      diffuseColor.rgb*=1.+fade*(bands*.07-line*.12+lip*.10+sketch*.02);
    `);
  };
  scene.add(new THREE.Mesh(cliffs,rock));
  for(const [a,r,h] of [[.63,343,28],[1.17,344,36],[2.21,289,41],[3.22,331,32],[3.61,329,49],[4.96,306,43],[5.26,308,41]]){
    turbine(r*Math.sin(a),h,r*Math.cos(a),1);
  }
  return time=>{
    sea(time);
    for(const [rotor,phase,speed] of rotors) rotor.rotation.z=phase+speed*time;
  };
}
