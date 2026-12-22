import * as THREE from 'three';
import spindleKit from './spindle-kit.js'

export const finishScale={value:1}
export const daylight={value:1}
const ink = 0x100f21, rubber = 0x242036, carbon = 0x383750, steel = 0x8292ad;
const ivory = 0xffedcc, red = 0xff4524, amber = 0xffc20a, cyan = 0x00daff;
const rimLip=0x171522;
const pi = Math.PI, up = new THREE.Vector3(0,1,0);
const V = (...v) => new THREE.Vector3(...v);
const sides = [-1,1];
const angles = (n,fn) => { for(let i=0;i<n;i++) fn(i*2*pi/n,i); };

// Bake small painted parts together. Keep a separate batch only for each moving assembly.
function parts(isWheel=false) {
  const finishData=[],p=[], n=[], c=[], indices=[], outlines=[];
  function add(g, tint, x,y,z, rotation=null, scale=null, edge=false, restrainedGloss=false) {
    if(scale) g.scale(...scale);
    if(rotation) g.applyQuaternion(rotation.isQuaternion ? rotation :
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
    g.translate(x,y,z);
    if(edge) {
      const e=new THREE.EdgesGeometry(g,32);
      outlines.push(...e.attributes.position.array);
      e.dispose();
    }
    const col=new THREE.Color(tint), start=p.length/3;
    p.push(...g.attributes.position.array);
    n.push(...g.attributes.normal.array);
    const surface=restrainedGloss?[.47,.12,.48]:tint===steel?[.23,.92,.1]:tint===rimLip?[.44,.56,.22]:[rubber,ink,carbon].includes(tint)?[.86,.03,0]:[.33,.24,.83]
    for(let i=0;i<g.attributes.position.count;i++){c.push(col.r,col.g,col.b);finishData.push(...surface,+restrainedGloss)}
    if(g.index) for(const idx of g.index.array) indices.push(start+idx);
    else for(let i=start;i<p.length/3;i++) indices.push(i);
    g.dispose();
  }
  const box=(color,x,y,z,w,h,d,rotation,edges=false)=>
    add(new THREE.BoxGeometry(w,h,d),color,x,y,z,rotation,null,edges);
  const ball=(color,x,y,z,w,h,d)=>add(new THREE.SphereGeometry(1,20,12),color,x,y,z,null,[w,h,d]);
  const ring=(color,x,y,z,r,t,rx=0,ry=0)=>
    add(new THREE.TorusGeometry(r,t,7,28),color,x,y,z,[rx,ry,0]);
  const strut=(color,a,b,r,r2=r,sides=10)=>{
    const from=V(...a),to=V(...b),mid=from.clone().lerp(to,.5);
    add(new THREE.CylinderGeometry(r2,r,from.distanceTo(to),sides),color,...mid.toArray(),
      new THREE.Quaternion().setFromUnitVectors(up,to.sub(from).normalize()));
  };
  // A faceted shell lofted between beveled rectangular bulkheads. Each row is
  // [longitudinal coordinate, bottom, top, half-width].
  function hull(color,rows) {
    const verts=[], ids=[];
    rows.forEach(([z,lo,hi,w],j)=>{
      const h=hi-lo;
      verts.push(w,lo+.25*h,z, w,hi-.38*h,z, .73*w,hi,z, -.73*w,hi,z,
        -w,hi-.38*h,z, -w,lo+.25*h,z, -.75*w,lo,z, .75*w,lo,z);
      for(let i=0;j && i<8;i++){
        const a=j*8+i,b=j*8+(i+1)%8;
        ids.push(a-8,b-8,a,a,b-8,b);
      }
    });
    const last=(rows.length-1)*8;
    for(let i=1;i<7;i++) ids.push(0,i+1,i,last,last+i,last+i+1);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    g.setIndex(ids);
    const flat=g.toNonIndexed();
    flat.computeVertexNormals();
    add(flat,color,0,0,0,null,null,true);
  }
  function finish(parent,x=0,y=0,z=0,unlit=false) {
    const g=new THREE.BufferGeometry();
    for(const [key,arr] of [['position',p],['normal',n],['color',c]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(arr,3));
    g.setIndex(indices);
    const mesh=new THREE.Mesh(g,unlit ? new THREE.MeshBasicMaterial({vertexColors:true}) :
      new THREE.MeshPhysicalMaterial({vertexColors:true,clearcoat:1,clearcoatRoughness:.18}));
    if(!unlit){
      const crackAmount={value:0}
      mesh.userData.crackAmount=crackAmount
      g.setAttribute('surfaceData',new THREE.Float32BufferAttribute(finishData,4))
      mesh.receiveShadow=true
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.finishScale=finishScale
        shader.uniforms.daylight=daylight
        shader.uniforms.wheelSurface={value:isWheel?1:0}
        shader.uniforms.crackAmount=crackAmount
        shader.vertexShader='attribute vec4 surfaceData; varying vec4 finishInfo; varying vec3 localPos; varying float crownHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          finishInfo=surfaceData;
          localPos=position;
          crownHeight=(modelMatrix*vec4(position,0.)).y;
        `)
        shader.fragmentShader='uniform float finishScale,crackAmount,daylight,wheelSurface; varying vec4 finishInfo; varying vec3 localPos; varying float crownHeight;\n'+shader.fragmentShader
         .replace('#include <roughnessmap_fragment>',`
           float scar=step(diffuse.g,.8)*step(.94,sin(dot(localPos,vec3(74.,193.,29.))+sin(localPos.z*41.)))*step(.5,finishInfo.z);
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.41,.45),scar);
           if(crackAmount>0.){
             // Jagged fractures and a thin scuffed edge, fixed to the panel.
             vec2 panel=vec2(localPos.z+.63*localPos.x,localPos.y+.48*localPos.x-.22*localPos.z);
             vec2 q=fract(panel*2.8+.5)-.5;
             float jag=q.y-.48*q.x-.075*sin(q.x*37.)-.039*sin(q.x*81.);
             float branch=q.y+.82*q.x+.053*sin(q.x*61.);
             float cut=min(abs(jag),abs(branch)+max(-q.x,0.));
             float fade=1.-smoothstep(.2,.36,length(q));
             float highlight=(1.-smoothstep(.018,.05,cut))*fade*crackAmount;
             float crack=(1.-smoothstep(.007,.022,cut))*fade*crackAmount;
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.43,.33),highlight*.75);
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.008,.016),crack*.95);
             scar=max(scar,highlight);
           }
           float roughnessFactor=clamp(finishInfo.x*finishScale*(1.-.24*daylight*finishInfo.z),.09,1.);
         `)
         .replace('#include <metalnessmap_fragment>','float metalnessFactor=max(scar*.9,finishInfo.y);')
         .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat*=finishInfo.z*(1.-scar);')
         .replace('#include <opaque_fragment>',`
           // Thin, broken glints along painted and machined edges.
           float rim=1.-abs(dot(normal,normalize(vViewPosition)));
           float glint=smoothstep(.54,.62,rim)*smoothstep(.1,.4,normal.y+.28*normal.x);
           vec3 nightEdge=vec3(1.,.91,.73)*glint*(finishInfo.z+.48*finishInfo.y)
             *clamp(length(outgoingLight)*1.7,.055,1.3);
           // A warm backlight catches upper silhouettes, with a softer sky reflection below.
           float facing=normal.y+.32*normal.x;
           float coat=finishInfo.z+.55*finishInfo.y;
           float edgeLight=smoothstep(.52,.91,rim)*smoothstep(.08,.74,facing);
           float highlight=smoothstep(.48,.85,facing)*(.32+.68*rim);
           vec3 sunlight=outgoingLight*vec3(1.03,.91,.84)
              +diffuseColor.rgb*(.085+highlight*.32)
              +vec3(.014,.024,.06)*(1.-highlight)*rim
              +vec3(1.,.46,.075)*edgeLight*(.82+2.8*coat)
              +vec3(1.,.64,.25)*glint*coat*.46;
           // Preserve tread contrast in shade and catch the sun across the tire crown.
           float tire=wheelSurface*step(.8,finishInfo.x);
           // The wheel origin follows its axle. Transform the radial offset
           // into world space so the warm crown stays at the top as it spins.
           float warmCrown=smoothstep(.29,.39,crownHeight);
           float treadValue=dot(outgoingLight,vec3(.2126,.7152,.0722));
           vec3 treadLight=treadValue*vec3(.90,.94,1.08)*mix(.34,.78,smoothstep(.12,.82,normal.y))
              +vec3(1.,.44,.085)*edgeLight*.96*warmCrown;
           sunlight=mix(sunlight,treadLight,tire);
           float lacquer=smoothstep(.18,.65,diffuseColor.r)*smoothstep(.08,.45,diffuseColor.r-diffuseColor.g)*finishInfo.z;
           vec3 reflection=reflect(-normalize(vViewPosition),normal);
           float horizon=reflection.y+.09*reflection.x;
           float skyBand=smoothstep(-.15,.06,horizon)*(1.-.53*smoothstep(.48,.91,horizon));
           float sunStreak=exp(-pow((horizon-.52)*13.,2.))*smoothstep(.04,.85,reflection.x+.34);
           sunlight=mix(sunlight,sunlight*vec3(1.18,.51,.21)+vec3(.16,.025,.004),lacquer*.83);
           sunlight+=lacquer*(vec3(.20,.31,.43)*skyBand*.27+vec3(1.,.72,.39)*sunStreak*.63);
           sunlight+=finishInfo.y*finishInfo.y*(vec3(.15,.29,.46)*skyBand+vec3(1.05,.76,.40)*sunStreak);
           vec3 softGloss=outgoingLight*.68+diffuseColor.rgb*.14
              +vec3(1.,.61,.24)*edgeLight*smoothstep(.76,.97,rim)*.57
              +vec3(1.,.79,.54)*sunStreak*.13;
           sunlight=mix(sunlight,softGloss,finishInfo.w);
           outgoingLight=mix(outgoingLight+nightEdge,sunlight,daylight);
           #include <opaque_fragment>
         `)
      }
    }
    if(!unlit&&finishData[0]===.86&&finishData[1]===.03){
      const compile=mesh.material.onBeforeCompile
      mesh.material.onBeforeCompile=shader=>{
        compile(shader)
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 tread=sin(localPos*vec3(148.,110.,110.));
          normal=normalize(normal+tread*.085*step(.8,finishInfo.x));
        `)
      }
    }
    mesh.position.set(x,y,z);
    mesh.castShadow=!unlit;
    parent.add(mesh);
    if(outlines.length){
      const lines=new THREE.BufferGeometry();
      lines.setAttribute('position',new THREE.Float32BufferAttribute(outlines,3));
      mesh.add(new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:ink})));
    }
    return mesh;
  }
  function sculpt(name,tint,x=0,y=0,z=0,rotation=null,scale=null){
    const [positions,normals,faces]=spindleKit[name]
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
    geometry.setIndex(faces)
    add(geometry,tint,x,y,z,rotation,scale,false,name==='tank'||name==='cover')
  }
  return {box,ball,strut,ring,hull,finish,sculpt};
}

function wheel(parent,x,y,z,r,w,color,sculpted=false) {
  const {strut,ring,box,finish,sculpt}=parts(true);
  const h=w*.5;
  strut(rubber,[-h,0,0],[h,0,0],r-(sculpted?.044:.028),r-(sculpted?.044:.028),32);
  if(sculpted){
    angles(16,t=>sculpt('tread',carbon,0,0,0,[t,0,0],[w/.41,r/.43,r/.43]))
  }
  for(const s of sides){
    ring(rimLip,s*(h-.028),0,0,r-.09,.055,0,pi/2);
    strut(ink,[s*h,0,0],[s*(h+.013),0,0],r*.68,r*.68,20);
    ring(color,s*(h+.02),0,0,r*.58,.018,0,pi/2);
    angles(6,t=>strut(steel,[s*(h+.018),0,0],[s*(h+.02),.54*r*Math.cos(t),.54*r*Math.sin(t)],.028));
    strut(ink,[s*h,0,0],[s*(h+.05),0,0],.084);
    strut(steel,[s*(h+.05),0,0],[s*(h+.06),0,0],.045,.045,6);
    if(!sculpted)angles(18,t=>{
      box(carbon,s*w*.245,(r-.027)*Math.cos(t),(r-.027)*Math.sin(t),w*.45,.054,r*.19,[t,s*.34,0]);
    });
  }
  return finish(parent,x,y,z);
}

function spindle(root,body,lights,paint,spin) {
  const {box,strut,ring,hull,ball}=body;
  hull(ink,[[-1.76,.25,.52,.18],[-.4,.17,.78,.5],[1.4,.15,.68,.4]]);
  body.section(5)
  body.sculpt('fairing',paint)
  body.section(4)
  body.sculpt('cover',paint)
  for(let i=0;i<4;i++){
    const y=1.12-i*.02,z=.697+i*.11
    body.sculpt('vent',ink,0,y,z,[.17,0,0])
    box(steel,0,y+.012,z+.026,.334,.009,.009)
  }
  body.section(-1)
  // Open cockpit, striped helmet and roll hoop.
  ball(ink,0,.87,-.34,.36,.19,.55);
  ball(ivory,0,1.17,-.35,.235,.246,.24);
  ball(ink,0,1.17,-.43,.24,.157,.19);
  for(const s of sides) ring(paint,.055*s,1.17,-.35,.237,.016,0,pi/2);
  strut(steel,[-.23,1.22,.035],[.23,1.22,.035],.038);
  for(const s of sides){
    body.section(s<0?2:3)
    strut(ink,[s*.45,.8,.22],[s*.23,1.22,.035],.047);
    strut(steel,[s*.45,.82,.24],[s*.23,1.22,.06],.024);
    strut(ink,[s*.43,.83,-.78],[s*.43,.83,.53],.051);
    body.section(s<0?0:1)
    // Pontoons with nose cones, banding and anchors.
    const x=s*.61;
    body.sculpt('tank',ivory,x,.83)
    body.sculpt('tail',paint,x,.83)
    ring(steel,x,.83,.846,.144,.012)
    ring(ink,x,.83,1.135,.086,.012)
    ring(ink,x,.83,1.18,.052,.012);
    for(const z of [-.67,.1,.77]) {
      ring(ink,x,.83,z,.155,.016);
      ring(steel,x,.83,z+.018,.155,.007);
      box(steel,x,.988,z,.063,.022,.046);
    }
    body.section(-1)
    strut(ink,[s*.24,.36,-.98],[s*.15,.34,-1.58],.037);
    box(ink,s*.408,.6,1.32,.114,.27,.09,[0,s*.29,0]);
    for(let j=0;j<4;j++) box(steel,s*.404,.52+j*.057,1.37,.095,.011,.02);
    box(ink,s*.32,.24,1.45,.062,.2,.31,[.18,0,s*.27]);
  }
  // Rear jet, turbine blades and illuminated rings.
  strut(ink,[0,.57,1.16],[0,.57,1.57],.382,.35,28);
  ring(steel,0,.57,1.5,.338,.037);
  ring(ink,0,.57,1.57,.302,.03);
  angles(12,t=>{
    const x=.34*Math.cos(t),y=.57+.34*Math.sin(t)
    strut(ink,[x,y,1.53],[x,y,1.554],.025,.025,8)
    strut(ivory,[x,y,1.554],[x,y,1.568],.017,.016,6)
  })
  lights.ring(cyan,0,.57,1.581,.258,.022);
  lights.ball(0xcaffff,0,.57,1.625,.081,.081,.055);
  const blades=parts();
  angles(14,t=>{
    const x=.163*Math.cos(t),y=.163*Math.sin(t);
    blades.box(0x00679c,x,y,0,.21,.052,.022,[0,0,t+.48]);
    blades.box(cyan,x-.018*Math.sin(t),y+.018*Math.cos(t),.013,.2,.012,.006,[0,0,t+.48]);
  });
  const impeller=blades.finish(root,0,.57,1.6,true);
  impeller.material.color.multiplyScalar(2.2);
  spin.push([impeller,1]);
  lampGlow(root,0,.57,1.69,.83,0x00cbff);
  const wheels=sides.map(s=>wheel(root,s*.984,.431,1.21,.43,.41,paint,true));
  const front=wheel(root,0,.34,-1.63,.34,.26,paint,true);
  const links=sides.map(s=>{
    const damper=parts(),arm=parts()
    damper.strut(steel,[0,0,0],[0,1,0],.048)
    for(let i=0;i<7;i++)damper.strut(0xffcc00,[0,.1+i*.12,0],[0,.17+i*.12,0],.085)
    arm.strut(carbon,[0,0,0],[0,1,0],.067)
    return [damper.finish(root),arm.finish(root)]
  })
  function link(mesh,a,b){
    const axis=b.clone().sub(a)
    mesh.position.copy(a);mesh.scale.y=axis.length()
    mesh.quaternion.setFromUnitVectors(up,axis.normalize())
  }
  return (dt,speed,steer,travel,frontAngle)=>{
    wheels.forEach((w,i)=>{
      const s=sides[i],dy=travel[i]
      w.position.y=.431+dy
      link(links[i][0],V(s*.45,.85,1.38),V(s*.78,.35+dy,1.38))
      link(links[i][1],V(s*.18,.3,1.25),V(s*.97,.4+dy,1.25))
    })
    front.position.y=.34+travel[2]

    for(const w of wheels) w.rotation.x-=dt*speed/.43;
    front.rotation.order='YXZ';
    front.rotation.x-=dt*speed/.34;
    front.rotation.y=-frontAngle;
  };
}

function bellows(root,body,lights,paint,spin) {
  const {box,strut,ring,hull,ball}=body;
  // Inflatable skirt with individual seams and a wraparound bumper.
  const deck=[[-1.77,.28,.54,.52],[-1.37,.27,.64,.99],[-.55,.26,.72,1.07],
              [1.18,.26,.69,1.03],[1.66,.29,.62,.79]];
  hull(ink,deck.map(([z,a,b,w])=>[z,a-.23,b-.29,w]));
  body.section(5);hull(paint,deck);
  for(const s of sides) {
    body.section(s<0?0:1)
    const path=[[0,.25,-1.72],[s*.53,.25,-1.72],[s*.94,.25,-1.31],[s*1.02,.25,-.56],
      [s*1,.25,1.15],[s*.78,.25,1.56],[s*.57,.25,1.69],[0,.25,1.69]];
    for(let j=1;j<path.length;j++){
      const a=V(...path[j-1]),b=V(...path[j]);
      strut(rubber,path[j-1],path[j],.239,.239,16);
      ball(rubber,...path[j],.237,.237,.237);
      const count=Math.ceil(a.distanceTo(b)/.35);
      for(let i=0;i<count;i++){
        const start=a.clone().lerp(b,i/count);
        strut(ink,start.toArray(),start.clone().lerp(b,.075/(count-i)).toArray(),.246,.246,16);
      }
    }
    strut(red,[s*.94,.59,-1.1],[s*.94,.59,.91],.028);
    for(let j=0;j<4;j++)
      box(ink,s*.93,.59,j*.26-.9,.21,.045,.124,[0,s*.36,-s*.65]);
    box(red,s*.822,.577,1.485,.31,.137,.054,[0,.58*s,0]);
    for(let j=-1;j<=1;j++) box(ink,s*(.826+j*.082),.577,1.513-j*.054,.042,.138,.029,[0,.58*s,-s*.3]);
    ring(red,s*.46,.433,1.828,.057,.012);
  }
  body.section(-1)
  hull(ink,[[-1.42,.54,.72,.47],[-.47,.55,1.04,.69],[.34,.55,1.04,.66],[.72,.58,.89,.49]]);
  body.section(4)
  hull(0x195576,[[-1.33,.6,.74,.43],[-.47,.65,1.025,.695],[.23,.65,1.025,.67]]);
  hull(paint,[[-.6,.99,1.087,.5],[.41,.93,1.075,.53],[.97,.67,1.06,.19],[1.58,.61,.78,.17]]);
  strut(ink,[0,1,.06],[0,1.71,.06],.018,.006);
  strut(ink,[0,1.06,.31],[0,1.11,.31],.098);
  lights.ball(red,0,1.109,.31,.075,.072,.075);
  for(let j=0;j<6;j++)box(ink,0,1.035-j*.031,1.046+j*.065,.174,.028,.043,[.43,0,0]);
  box(ink,0,.554,1.674,1.22,.169,.086);
  for(const s of sides){
    body.section(-1)
    strut(carbon,[s*.53,.34,.86],[s*.53,1.04,1.15],.089)
    strut(steel,[s*.53,1.04,.86],[s*.53,1.04,1.24],.1)
    body.section(s<0?2:3)
    const x=s*.527,y=1.042;
    strut(ink,[x,y,.686],[x,y,1.164],.398,.399,32);
    strut(red,[x,y,.7],[x,y,1.126],.414,.414,32);
    ring(ink,x,y,1.12,.393,.031);
    ring(red,x,y,1.155,.392,.023);
    ring(steel,x,y,1.172,.361,.008);
    const blade=parts();
    angles(7,t=>{
      blade.box(steel,.211*Math.cos(t),.211*Math.sin(t),0,.283,.09,.018,[0,0,t+.17]);
      blade.box(paint,.313*Math.cos(t),.313*Math.sin(t),.014,.028,.086,.019,[0,0,t+.17]);
    });
    spin.push([blade.finish(root,x,y,1.18),s]);
    for(const r of [.174,.27,.349]) ring(ink,x,y,1.213,r,.006);
    angles(10,(t,i)=>{
      strut(ink,[x,y,1.25],[x+.375*Math.cos(t),y+.375*Math.sin(t),1.204],i%2?.006:.012);
      ball(steel,x+.394*Math.cos(t),y+.394*Math.sin(t),1.181,.011,.011,.011);
    });
    strut(red,[x,y,1.254],[x+s*.074,.641,1.49],.038,.06);
    strut(ink,[x,y,1.212],[x,y,1.283],.114);
    strut(steel,[x,y,1.28],[x,y,1.294],.083,.083,10);
    strut(ink,[x,y,1.29],[x,y,1.303],.036,.036,6);
    ring(red,x*.57,.701,1.51,.054,.012);
    strut(carbon,[s*.171,.729,1.42],[s*.47,.731,1.425],.037);
  }
  return ()=>{};
}


function bike(root,body,lights,paint){
 const {box,ball,strut,hull,ring}=body
 const rear=wheel(root,0,.49,1.21,.49,.43,paint)
 const front=wheel(root,0,.46,-1.63,.46,.28,paint)
 hull(carbon,[[-1.3,.84,1.25,.16],[-.4,.32,1.12,.35],[.48,.44,1,.27],[1.37,1,1.11,.15]])
 ball(steel,0,.59,-.14,.32,.32,.41)
 box(ink,0,1,.5,.47,.16,.95,[.1,0,0])
 ball(paint,0,1.14,-.58,.38,.25,.57)
 const fork=parts()
 fork.strut(ink,[-.58,1.39,.63],[.58,1.39,.63],.049)
 const torso=parts()
 torso.strut(ink,[0,0,0],[0,.52,-.65],.255,.33)
 torso.strut(paint,[0,.18,-.17],[0,.48,-.60],.28,.34)
 torso.ball(ivory,0,.77,-.88,.29,.3,.32)
 torso.ball(ink,0,.78,-.99,.305,.19,.27)
 torso.box(paint,0,1.02,-.86,.09,.085,.33)
 const rider=torso.finish(root,0,1.16,.31)
 const limbs=[]
 function limb(color,radius){
  const batch=parts()
  batch.strut(color,[0,-.5,0],[0,.5,0],radius)
  return batch.finish(root)
 }
 for(const k of sides){
  fork.strut(amber,[k*.17,.46,0],[k*.17,1.4,.63],.052)
  strut(steel,[k*.26,.49,1.21],[k*.26,.57,.05],.064)
  limbs.push({
   k,upperArm:limb(ink,.115),forearm:limb(ivory,.09),
   thigh:limb(ink,.146),shin:limb(carbon,.108),
   shoulder:V(),hip:V(),elbow:V(),knee:V(),
   hand:V(k*.50,1.39,-1),boot:V(k*.37,.44,.27)
  })
  box(ink,k*.37,.42,.18,.2,.18,.4)
  body.section(k<0?0:1)
  strut(steel,[k*.4,.49,.22],[k*.42,.95,1.53],.094,.156)
  ring(ink,k*.42,.95,1.54,.12,.04)
  body.section(k<0?2:3)
  box(paint,k*.36,.84,-.78,.14,.45,.68,[-.3,0,k*.13],true)
  body.section(-1)
 }
 body.section(4)
 hull(paint,[[.56,.93,1.15,.28],[1.36,1.05,1.24,.34],[1.69,1.12,1.21,.21]])
 box(ink,0,1.16,1.7,.42,.12,.05)
 body.section(5)
 box(paint,0,1.2,-1.53,.39,.15,.83,[-.17,0,0],true)
 box(0x214656,0,1.54,-1.22,.59,.51,.1,[-.48,0,0])
 body.section(-1)
 const steeringFork=fork.finish(root,0,0,-1.63)
 let standing=0,crouch=0
 const direction=V()
 function placeLimb(mesh,from,to){
  mesh.position.copy(from).lerp(to,.5)
  direction.subVectors(to,from)
  mesh.scale.y=direction.length()
  mesh.quaternion.setFromUnitVectors(up,direction.normalize())
 }
 return (dt,v,steer,travel,frontAngle,lean,air,boost)=>{
  rear.rotation.x-=dt*v/.49;front.rotation.order='YXZ';front.rotation.x-=dt*v/.46
  steeringFork.rotation.y=front.rotation.y=-frontAngle
  steeringFork.scale.y=(1.4-.46-travel[2])/(1.4-.46)
  steeringFork.position.y=1.4*(1-steeringFork.scale.y)
  rear.position.y=.49+(travel[0]+travel[1])/2;front.position.y=.46+travel[2]
  const standTarget=THREE.MathUtils.smoothstep(air,.60,1.20)
  standing+=(standTarget-standing)*(1-Math.exp(-dt*(standTarget>standing?10:8)))
  const tuckTarget=Math.max(boost?.85:0,Math.min(1,Math.abs(lean)/.48))
  crouch+=(tuckTarget-crouch)*(1-Math.exp(-dt*8))
  const tuck=crouch*(1-standing)
  rider.position.set(-lean*.30,1.16+.38*standing-.08*tuck,.31-.20*standing-.08*tuck)
  rider.rotation.set(-.17*tuck+.32*standing,0,lean*.40*(1-standing))
  rider.updateMatrix()
  for(const limb of limbs){
   const {k,shoulder,hip,elbow,knee,hand,boot}=limb
   shoulder.set(k*.23,.49,-.59).applyMatrix4(rider.matrix)
   hip.set(k*.19,0,0).applyMatrix4(rider.matrix)
   elbow.set(k*(.51+.08*standing)-lean*.15,1.32+.23*standing-.09*tuck,-.47-.07*tuck)
   knee.set(k*.36,.77+.21*standing,-.42+.34*standing)
   hand.set(k*.50,1.39,.63).applyAxisAngle(up,-frontAngle)
   hand.z-=1.63
   placeLimb(limb.upperArm,shoulder,elbow)
   placeLimb(limb.forearm,elbow,hand)
   placeLimb(limb.thigh,hip,knee)
   placeLimb(limb.shin,knee,boot)
  }
 }
}

function miata(root,body,lights,paint){
 const {box,ball,strut,hull,ring}=body
 const rose=0xcf215f,cream=0xfff3e3,blush=0xffbdd9
 // Sills and cockpit tub stay with the running gear.
 hull(ink,[[-1.94,.2,.47,.72],[-1.55,.15,.58,.73],[1.54,.15,.59,.73],[1.94,.21,.53,.75]])
 box(carbon,0,.59,.04,1.52,.14,1.45)
 body.section(4)
 hull(paint,[[-2.02,.23,.52,.68],[-1.89,.17,.64,.84],[-1.63,.19,.72,.89],[-.69,.24,.83,.88],[-.52,.29,.8,.84]])
 ball(ink,0,.365,-2.016,.44,.108,.034)
 ball(rose,0,.34,-2.045,.25,.04,.012)
 body.section(5)
 hull(paint,[[.68,.24,.84,.86],[1.19,.2,.89,.91],[1.76,.19,.84,.9],[1.96,.24,.78,.8]])
 box(rose,0,.29,1.962,1.49,.045,.03)
 box(ink,0,.56,1.97,1.55,.29,.04,null,true)
 box(blush,0,.55,1.998,.48,.19,.024)
 box(cream,0,.55,2.012,.438,.152,.009)
 // Pixel lettering on the rear plate.
 ;['110 100 111 111 10001','101 100 101 101 11011','110 100 101 101 10101','101 100 101 101 10001','110 111 111 111 10001'].forEach((row,j)=>{
  for(let i=0;i<row.length;i++)if(row[i]==='1')box(rose,(i-10)*.019,.603-j*.026,2.02,.018,.024,.006)
 })
 box(paint,0,.845,1.815,1.66,.065,.14,[.1,0,0],true)
 for(const s of sides){
  body.section(4)
  // Raised popup lamps and paired bonnet stripes.
  box(cream,.107*s,.778,-1.16,.156,.012,1.02,[-.115,0,0])
  box(ink,.59*s,.796,-1.58,.346,.25,.26,[.12,0,0],true)
  box(paint,.59*s,.925,-1.58,.36,.036,.3,[.12,0,0],true)
  ring(steel,.59*s,.799,-1.725,.107,.012)
  lights.ball(amber,s*.66,.55,-1.973,.112,.032,.032)
  body.section(5)
  box(cream,s*.107,.873,1.47,.156,.012,.57,[.085,0,0])
  ball(ink,s*.532,.58,1.983,.285,.145,.04)
  ring(rose,s*.607,.58,2.038,.079,.011)
  lights.ball(0xffc27b,s*.405,.58,2.01,.075,.073,.024)
  lights.ball(cream,s*.434,.608,2.032,.027,.022,.008)
  body.section(s<0?0:1)
  strut(ink,[s*.81,.79,-.46],[s*.981,.88,-.49],.029)
  ball(paint,s*1.01,.9,-.49,.112,.065,.077)
  ball(steel,s*1.01,.9,-.44,.093,.052,.042)
  body.section(s<0?2:3)
  box(paint,s*.802,.502,.012,.173,.608,1.414,null,true)
  box(rose,s*.87,.225,0,.106,.104,1.5,null,true)
  box(ink,s*.896,.72,.47,.021,.042,.167)
  box(cream,s*.91,.73,.47,.015,.024,.129)
  for(const [z,y,r] of [[-.35,.49,.145],[.08,.58,.09],[.4,.4,.068]]){
   angles(5,t=>ball(cream,s*.897,y+r*.62*Math.cos(t),z+r*.62*Math.sin(t),.012,r*.44,r*.44))
   ball(amber,s*.91,y,z,.012,r*.36,r*.36)
  }
  for(const z of [-1.21,1.21]){
   body.section(z<0?4:5)
   // The fender lip follows the wheel arch, leaving the tire sidewall exposed.
   for(let i=0;i<14;i++){
    const point=t=>[s*.898,.34+.404*Math.sin(t),z+.412*Math.cos(t)]
    strut(paint,point(pi*i/14),point(pi*(i+1)/14),.054)
   }
  }
  body.section(-1)
  box(ink,s*.78,.8,.065,.088,.047,1.34)
  ball(cream,s*.409,.895,.425,.266,.342,.127)
  ball(rose,s*.409,.909,.487,.214,.27,.085)
  box(cream,s*.409,1.181,.44,.334,.224,.143,null,true)
  strut(ink,[s*.782,.79,-.66],[s*.657,1.362,-.327],.046)
  strut(paint,[s*.795,.8,-.665],[s*.67,1.362,-.33],.028)
 }
 box(ink,0,1.367,-.329,1.38,.074,.083,null,true)
 box(paint,0,1.402,-.33,1.36,.019,.08)
 const glass=new THREE.Mesh(new THREE.PlaneGeometry(1.36,.64),
  new THREE.MeshPhysicalMaterial({roughness:.08,metalness:.35,clearcoat:1,color:0x80edff,opacity:.24,transparent:true,side:THREE.DoubleSide,depthWrite:false}))
 glass.position.set(0,1.075,-.5);glass.rotation.x=.535;root.add(glass)
 box(ink,0,1.262,-.258,.24,.073,.056)
 // Folded roof behind the seats, driver with a satin bow.
 for(let j=0;j<3;j++)ball(j===1?carbon:ink,0,.84+j*.036,.81-j*.066,.779,.078,.16)
 ring(ink,-.41,.946,-.255,.167,.025,-.34)
 ball(rose,-.41,.91,.085,.238,.28,.22)
 ball(cream,-.41,1.298,.121,.231,.244,.228)
 ball(ink,-.41,1.292,.026,.239,.134,.18)
 for(const s of sides){
  strut(blush,[-.41+s*.16,.994,.08],[-.41+s*.15,.994,-.24],.063)
  strut(rose,[-.41,1.496,.23],[-.41+s*.149,1.532,.23],.032,.092)
  strut(paint,[-.41,1.506,.247],[-.41+s*.135,1.54,.247],.029,.072)
 }
 ball(amber,-.41,1.508,.27,.047,.049,.047)
 strut(steel,[.53,.205,1.72],[.53,.205,2.06],.092)
 ball(ink,.53,.205,2.061,.073,.073,.01)
 const tires=[1.21,-1.21].flatMap(z=>sides.map(s=>{
  const w=wheel(root,s*.82,.35,z,.35,.244,cream)
  w.rotation.order='YXZ'
  const rim=parts()
  angles(5,t=>rim.ball(cream,s*.157,.112*Math.cos(t),.112*Math.sin(t),.024,.064,.064))
  rim.ball(amber,s*.183,0,0,.036,.064,.064)
  rim.finish(w)
  return w
 }))
 return (dt,v,steer,travel,angle)=>tires.forEach((w,i)=>{
  w.position.y=.35+travel[i];w.rotation.x-=dt*v/.35
  if(i>=2)w.rotation.y=-angle
 })
}

// Route each decorative assembly into its own batch while building the frame.
function bodywork(){
 const core=parts(),panels=Array.from({length:6},()=>parts())
 let dest=core
 const api={section:i=>dest=panels[i]||core}
 for(const key of Object.keys(core))api[key]=(...args)=>dest[key](...args)
 api.mount=parent=>panels.map((batch,index)=>{
  const mesh=batch.finish(parent)
  mesh.geometry.computeBoundingBox()
  const center=mesh.geometry.boundingBox.getCenter(V())
  for(const child of [mesh,...mesh.children])child.geometry.translate(-center.x,-center.y,-center.z)
  mesh.position.copy(center)
  const {min,max}=mesh.geometry.boundingBox
  if(index<4){
   const side=index%2?1:-1
   mesh.userData.hinge={pivot:V(side>0?min.x:max.x,max.y,0),axis:V(0,0,side),limit:.25}
  }else{
   const end=index===4?-1:1
   mesh.userData.hinge={pivot:V(0,min.y,end<0?max.z:min.z),axis:V(-end,0,0),limit:.18}
  }
  return mesh
 })
 return api
}
let flareMap
function lampGlow(parent,x,y,z,size,color){
 if(!flareMap){
  const bytes=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
   const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
   bytes.set([255,255,255,Math.round(255*Math.max(0,1-r)**2.5)],4*i)
  }
  flareMap=new THREE.DataTexture(bytes,64,64)
  flareMap.magFilter=THREE.LinearFilter
  flareMap.needsUpdate=true
 }
 const glow=new THREE.Sprite(new THREE.SpriteMaterial({
  map:flareMap,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
 }))
 glow.position.set(x,y,z);glow.scale.setScalar(size);parent.add(glow)
 return glow
}

function vehicleLights(chassis,type){
 const front=parts(),rear=parts(),trim=parts(),white=0xffffff
 const [spacing,height,nose,radius]={
  spindle:[.39,.68,-1.64,.105],bellows:[.44,.59,-1.77,.114],
  bike:[0,1.2,-1.97,.145],miata:[.59,.799,-1.719,.119]
 }[type]
 const headlights=[],brakes=[]
 for(const sign of spacing?sides:[0]){
  const x=spacing*sign
  if(type==='spindle'){
   // Twin lamp stays are fixed to the frame, independent of the six damage panels.
   trim.strut(ink,[sign*.20,.42,-1.24],[x,height,nose+.12],.055)
   trim.strut(steel,[sign*.16,.39,-1.49],[x,height,nose+.12],.035)
   trim.ball(steel,x,height,nose+.12,.088,.088,.088)
   trim.ring(amber,x,height,nose+.03,radius*1.18,.012)
  }
  if(type!=='miata'){
   trim.strut(ink,[x,height,nose+.18],[x,height,nose],radius*1.18)
   trim.ring(steel,x,height,nose,radius,.014)
  }
  front.ball(white,x,height,nose,radius,radius*.86,.03)
  headlights.push(lampGlow(chassis,x,height,nose-.055,.98,0xffedb3))
 }
 function brake(x,y,z,w,h,round=false){
  if(round)rear.ball(white,x,y,z,w,h,.032)
  else rear.box(white,x,y,z,w,h,.025)
  brakes.push(lampGlow(chassis,x,y,z+.052,round?.84:.7,0xff2014))
 }
 if(type==='miata'){
  brake(0,.833,1.89,.53,.04)
  for(const sign of sides)brake(sign*.607,.58,2.009,.126,.11,true)
 }else if(type==='bike')brake(0,1.16,1.73,.38,.085)
 else if(type==='bellows'){
  for(const sign of sides)brake(sign*.235,.562,1.73,.47,.09)
 }else{
  brake(0,.167,1.46,.26,.055)
 }
 if(type!=='miata')trim.finish(chassis)
 const lenses=front.finish(chassis,0,0,0,true)
 const tails=rear.finish(chassis,0,0,0,true)
 // All lenses use the same brake color, including the separate pod meshes.
 tails.material.vertexColors=false
 if(type==='spindle'){
  sides.forEach((sign,i)=>{
   const pod=chassis.parent.userData.panels[i]
   const socket=V(sign*.61,.83,1.19).sub(pod.position)
   const lens=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),tails.material)
   lens.scale.set(.069,.067,.032)
   lens.position.copy(socket)
   pod.add(lens)
   brakes.push(lampGlow(pod,socket.x,socket.y,socket.z+.052,.84,0xff2014))
  })
 }
 // One low beam per vehicle.
 const beam=new THREE.SpotLight(0xffecbf,124,54,.55,.65,1.12)
 beam.position.set(0,height,nose-.09)
 beam.target.position.set(0,height-1.35,nose-21)
 chassis.parent.userData.beam=beam
 beam.shadow.mapSize.set(1024,1024);beam.shadow.normalBias=.035;beam.shadow.bias=-.00025
 chassis.add(beam,beam.target)
 return (night,braking,broken)=>{
  const on=night&&!broken
  // Keep the shader's light count stable when a headlight breaks.
  beam.visible=night
  beam.intensity=on?124:0
  lenses.material.color.setHex(on?0xfff9dc:broken?0x252335:0x8591a3).multiplyScalar(on?3:1)
  tails.material.color.setHex(braking?0xff4834:night?0xbf1023:0x821322).multiplyScalar(braking?3:1)
  for(const g of headlights)g.visible=on
  for(const g of brakes)g.material.opacity=braking?1:night?.18:0
 }
}

export function makeVehicle(type,color) {
  const hover=type==='bellows', root=new THREE.Group(), chassis=new THREE.Group();
  root.add(chassis);
  const body=bodywork(),lights=parts(),spin=[];
  const paint=color??(hover?0xd4ed17:0xff6308);
  root.userData.paint=paint;
  const animate=({bellows,bike,miata,spindle}[type])(chassis,body,lights,paint,spin);
  body.section(-1);body.finish(chassis);root.userData.panels=body.mount(chassis);
  lights.finish(chassis,0,0,0,true);
  root.userData.setLights=vehicleLights(chassis,type)
  const thrust=parts();
  for(const s of hover?sides:[0]){
    const x=type==='miata'?.53:s*.527,y=type==='miata'?.205:hover?1.042:.57,z=type==='miata'?2.08:hover?1.31:1.65;
    thrust.strut(cyan,[x,y,z],[x,y,z+.78],.177,.015);
    thrust.strut(0xf5ffff,[x,y,z+.12],[x,y,z+1.05],.114,.001);
    thrust.ring(0xf5ffff,x,y,z+.045,.206,.023);
  }
  const exhaust=thrust.finish(chassis,0,0,0,true);
  exhaust.visible=false;
  let bikeLean=0
  root.userData.update=(dt,speed,steer,boost,time,travel,frontAngle=0,power=0,fanBias=0,air=0)=>{
    const steeringLean=steer*Math.min(Math.abs(speed)/12,1)
    if(type==='bike'){
      const target=-.48*steeringLean*(1-.85*THREE.MathUtils.smoothstep(air,.12,1))
      bikeLean+=(target-bikeLean)*(1-Math.exp(-dt*6))
    }
    animate(dt,speed,steer,travel,frontAngle,bikeLean,air,boost);
    for(const [rotor,dir] of spin){
      const rpm=hover?5+Math.abs(power)*33*(1-dir*fanBias):7+Math.abs(speed)*1.9
      rotor.rotation.z+=dir*dt*(rpm+(boost?32:0))
    }
    chassis.position.y=hover?.035+.029*Math.sin(time*5):0;
    chassis.rotation.z=hover?.066*steeringLean:bikeLean;
    exhaust.visible=!!boost;
    if(boost){
      const anchor=type==='miata'?2.08:hover?1.31:1.65;
      exhaust.scale.z=1+.16*Math.sin(time*76);
      exhaust.position.z=anchor*(1-exhaust.scale.z);
    }
  };
  return root;
}
