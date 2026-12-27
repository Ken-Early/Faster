import bellowsKit from './bellows-kit.js'
import * as THREE from 'three';
import miataKit from './miata-kit.js'
import spindleKit from './spindle-kit.js'

export const finishScale={value:1}
export const daylight={value:1}
const ink = 0x100f21, rubber = 0x242036, carbon = 0x383750, steel = 0x8292ad;
const ivory = 0xffedcc, red = 0xff4524, amber = 0xffc20a, cyan = 0x00daff;
const coverMap=new THREE.DataTexture(Uint8Array.from(atob(spindleKit.detail),c=>c.charCodeAt(0)),256,256)
coverMap.generateMipmaps=true
coverMap.minFilter=THREE.LinearMipmapLinearFilter
coverMap.magFilter=THREE.LinearFilter
coverMap.needsUpdate=true
const bellowsRelief=new THREE.DataTexture(Uint8Array.from(atob(bellowsKit.relief),c=>c.charCodeAt(0)),128,128,THREE.RGFormat)
bellowsRelief.wrapS=bellowsRelief.wrapT=THREE.RepeatWrapping
bellowsRelief.generateMipmaps=true
bellowsRelief.minFilter=THREE.LinearMipmapLinearFilter
bellowsRelief.magFilter=THREE.LinearFilter
bellowsRelief.needsUpdate=true
const rimLip=0x171522;
const podX=.677, podY=.866, podBand=0x111321;
const pi = Math.PI, up = new THREE.Vector3(0,1,0);
const V = (...v) => new THREE.Vector3(...v);
const sides = [-1,1];
const angles = (n,fn) => { for(let i=0;i<n;i++) fn(i*2*pi/n,i); };

// Bake small painted parts together. Keep a separate batch only for each moving assembly.
function parts(isWheel=false, treadRadius=0, outerShoulder=0, matteFrame=false,roadster=false,hoverPaint=null) {
  const treadBlur={value:0}
  let coverUV=null
  const finishData=[],p=[], n=[], c=[], indices=[], outlines=[];
  function add(g, tint, x,y,z, rotation=null, scale=null, edge=false, finishMask=0) {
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
    if(hoverPaint!==null&&finishMask===0){
      if(tint===hoverPaint||tint===red)finishMask=-6
      else if(tint===rubber)finishMask=-7
    }
    if(roadster&&finishMask===0)finishMask=[ink,carbon].includes(tint)?-1:tint===steel?-5:-2
    if((matteFrame&&tint===ink)||tint===podBand)finishMask=-1;
    p.push(...g.attributes.position.array);
    n.push(...g.attributes.normal.array);
    const surface=finishMask===1?[.47,.12,.48]:tint===steel?[.23,.92,.1]:tint===rimLip?[.44,.56,.22]:[rubber,ink,carbon].includes(tint)?[.86,.03,0]:[.33,.24,.83]
    for(let i=0;i<g.attributes.position.count;i++){c.push(col.r,col.g,col.b);finishData.push(...surface,tint===0xffcc00?4:finishMask)}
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
      const chargeInk=mesh.userData.chargeInk={value:0}
      if(treadRadius)mesh.userData.treadBlur=treadBlur
      g.setAttribute('surfaceData',new THREE.Float32BufferAttribute(finishData,4))
      if(coverUV){
        while(coverUV.length<p.length/3*2)coverUV.push(0)
        g.setAttribute('uv',new THREE.Float32BufferAttribute(coverUV,2))
        mesh.material.customProgramCacheKey=()=>'spindle-vent-bake'
      }
      mesh.receiveShadow=true
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.finishScale=finishScale
        shader.uniforms.daylight=daylight
        shader.uniforms.wheelSurface={value:isWheel?1:0}
        shader.uniforms.crackAmount=crackAmount
        shader.uniforms.chargeInk=chargeInk
        shader.fragmentShader='uniform float chargeInk;\n'+shader.fragmentShader
        shader.uniforms.treadBlur=mesh.material.userData.sharedBlur??treadBlur
        shader.uniforms.treadRadius={value:treadRadius}
        shader.uniforms.outerShoulder={value:outerShoulder}
        const panelNormal='varying vec3 panelNormal;\n'
        shader.vertexShader=panelNormal+'attribute vec4 surfaceData; varying vec4 finishInfo; varying vec3 localPos; varying float crownHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          panelNormal=normal;
          finishInfo=surfaceData;
          localPos=position;
          crownHeight=(modelMatrix*vec4(position,0.)).y;
        `)
        shader.fragmentShader=panelNormal+'uniform float finishScale,crackAmount,daylight,wheelSurface; varying vec4 finishInfo; varying vec3 localPos; varying float crownHeight;\n'+shader.fragmentShader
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
           float spindleTrim=step(3.95,finishInfo.w);
           vec3 restrainedTrim=outgoingLight*.76+diffuseColor.rgb*.16
              +vec3(1.,.57,.20)*edgeLight*smoothstep(.65,.95,rim)*.86
              +vec3(1.,.74,.44)*sunStreak*.16;
           sunlight=mix(sunlight,restrainedTrim,spindleTrim*.70);
           // Spindle enamel. Keep the inked planes stable as the car banks,
           // with a moving specular line and a soft ceiling on hot reflections.
           bool pod=abs(finishInfo.w-1.)<.25;
           if(pod || finishInfo.w>4.5){
             vec3 N=normalize(panelNormal);
             // Recreate the previous rolled bevels on the sharper Blender panels.
             // Use panel space so the reflected bands follow detached parts too.
             if(!pod){
               bool lid=finishInfo.w<5.5;
               float z=localPos.z+(lid?.71:-.19);
               float width=.35-.05*clamp((z-.55)/.55,0.,1.)-.055*max(0.,(z-1.1)/.24);
               float ridge=lid?.73*width:.488-.115*clamp((z-1.09)/.26,0.,1.);
               float offset=abs(localPos.x)-ridge;
               float tilt=.12+.70*smoothstep(-.042,.057,offset);
               vec3 rolled=vec3(sign(localPos.x)*tilt,sqrt(1.-tilt*tilt),N.z);
               float mask=lid?smoothstep(.27,.56,N.y)*smoothstep(-.055,-.023,offset)
                 :smoothstep(.1,.28,N.y)*smoothstep(.05,.14,localPos.y);
               N=normalize(mix(N,rolled,mask));
             }
             float key=N.y-.36*N.x;
             float shoulder=smoothstep(.12,.2,key);
             float crown=smoothstep(.76,.83,key);
             vec3 light=outgoingLight/(1.+outgoingLight*.85);
             vec3 enamel;
             if(pod){
               vec3 cream=mix(vec3(.14,.17,.23),vec3(.56,.49,.48),shoulder);
               cream=mix(cream,vec3(.94,.98,1.04),crown);
               float stripe=1.-smoothstep(.015,.064,abs(N.x+.48));
               enamel=diffuseColor.rgb*cream+light*.28+vec3(.39,.38,.34)*stripe*crown;
             }else{
               vec3 plane=mix(vec3(.29,.16,.13),vec3(.63,.37,.29),shoulder);
               plane=mix(plane,vec3(1.06,1.,.82),crown);
               float bevel=smoothstep(.19,.32,abs(N.x))*(1.-smoothstep(.38,.53,abs(N.x)));
               enamel=diffuseColor.rgb*plane+light*vec3(.29,.22,.17)
                 +vec3(.54,.29,.105)*bevel*crown;
               if(finishInfo.w>5.5){
                 enamel*=1.-.65*smoothstep(.406,.54,abs(localPos.x));
                 enamel*=1.-.32*(1.-smoothstep(.27,.37,abs(localPos.x)));
               }
             }
             sunlight=enamel+vec3(1.,.78,.49)*(.17*edgeLight+.09*sunStreak);
             nightEdge*=.25;
           }
           // Exposed frame faces graze the camera when the fairings break off.
           // Keep their physical lighting without the additive gold rim.
           if(finishInfo.w<-.5){
             sunlight=outgoingLight*.82+diffuseColor.rgb*.3+vec3(.012,.019,.032)*edgeLight;
             nightEdge=vec3(0.);
           }
           // Candy enamel with cool shadows and a thin reflection on the fenders.
           if(finishInfo.w< -1.5&&finishInfo.w> -5.5){
             vec3 N=normalize(panelNormal);
             float sun=N.y-.43*N.x+.20*N.z;
             vec3 reflected=outgoingLight/(1.+outgoingLight);
             vec3 tone=mix(vec3(.35,.28,.48),vec3(.86,.75,.89),smoothstep(-.16,.15,sun));
             tone=mix(tone,vec3(1.13,1.24,1.08),smoothstep(.58,.71,sun));
             float streak=(1.-smoothstep(.014,.078,abs(N.y-.81)))*smoothstep(.1,.46,abs(N.x)+abs(N.z));
             sunlight=diffuseColor.rgb*tone+reflected*.28+vec3(1.,.78,.53)*(.42*streak+.17*edgeLight+.09*sunStreak);
             if(abs(finishInfo.w+3.)<.25){
               float ridge=1.-smoothstep(.01,.055,abs(abs(localPos.x)-.715));
               sunlight+=vec3(.55,.32,.16)*ridge*smoothstep(.68,.94,N.y);
             }
             if(finishInfo.w< -4.5)sunlight=reflected*.66+vec3(.09,.12,.17)*skyBand+vec3(.89,.78,.58)*sunStreak;
             nightEdge*=.35;
           }
           if(finishInfo.w< -5.5){
             vec3 reflected=outgoingLight/(1.+outgoingLight);
             float upper=smoothstep(.0,.78,normalize(panelNormal).y);
             if(finishInfo.w> -6.5){
               sunlight=diffuseColor.rgb*mix(.24,1.08,smoothstep(.27,.68,upper))+reflected*.12
                 +vec3(1.,.82,.54)*(.14*edgeLight+.09*sunStreak);
             }else{
               sunlight=diffuseColor.rgb*mix(.30,1.22,smoothstep(.18,.82,upper))+reflected*.10
                 +vec3(.022,.031,.048)*upper;
             }
             nightEdge*=.2;
           }
           outgoingLight=mix(outgoingLight+nightEdge,sunlight,daylight);
           #include <opaque_fragment>
           // Reserve a small gap below opaque scene alpha for vehicle print/AA.
           gl_FragColor.a=.984375*(1.-chargeInk);
         `)
        if(hoverPaint!==null){
          shader.uniforms.bellowsRelief={value:bellowsRelief}
          shader.fragmentShader='uniform sampler2D bellowsRelief; uniform mat3 normalMatrix;\n'+shader.fragmentShader.replace(
            '#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            if(finishInfo.w< -5.5){
              vec3 axis=abs(normalize(panelNormal));
              vec3 weight=pow(axis,vec3(6.));
              weight/=max(.001,weight.x+weight.y+weight.z);
              vec3 uv=localPos*vec3(5.,7.,5.);
              vec2 yz=(texture2D(bellowsRelief,uv.yz).rg-.502)*weight.x;
              vec2 xz=(texture2D(bellowsRelief,uv.xz).rg-.502)*weight.y;
              vec2 xy=(texture2D(bellowsRelief,uv.xy).rg-.502)*weight.z;
              vec3 relief=vec3(xz.x+xy.x,yz.x+xy.y,yz.y+xz.y);
              normal=normalize(normal+normalMatrix*relief*(finishInfo.w< -6.5?.72:.42));
              roughnessFactor=clamp(roughnessFactor+(length(relief)-.03)*.52,.19,.94);
            }
          `)
        }
        if(coverUV){
          shader.uniforms.coverMap={value:coverMap}
          shader.vertexShader='varying vec2 ventUV;\n'+shader.vertexShader.replace('panelNormal=normal;','panelNormal=normal;ventUV=uv;')
          shader.fragmentShader='uniform sampler2D coverMap;varying vec2 ventUV;\n'+shader.fragmentShader.replace('vec3 N=normalize(panelNormal);',`
            vec4 detail=texture2D(coverMap,ventUV);
            vec2 slope=detail.rg*2.-1.;
            vec3 N=normalize(mix(panelNormal,vec3(slope.x,sqrt(max(.001,1.-dot(slope,slope))),slope.y),smoothstep(.52,.95,panelNormal.y)*.56));
          `).replace('nightEdge*=.25;',`
            float relief=detail.a-.502;
            sunlight*=detail.b*(1.+min(0.,relief)*1.55);
            sunlight+=vec3(.16,.11,.05)*max(0.,relief);
            nightEdge*=.25;
          `)
        }
        if(treadRadius){
          shader.vertexShader='uniform float treadBlur,treadRadius;\n'+shader.vertexShader.replace('#include <project_vertex>',`
            // Raise the continuous carcass until the repeating relief is covered.
            float carcass=step(2.95,surfaceData.w);
            float tread=step(1.95,surfaceData.w)*step(surfaceData.w,2.05);
            float rise=min(length(position.yz),treadRadius)*.107;
            transformed.yz+=normalize(position.yz+vec2(.000001,0.))*treadBlur*
              (rise*carcass-treadRadius*.045*tread);
            crownHeight=(modelMatrix*vec4(transformed,0.)).y;
            #include <project_vertex>
          `)
          shader.fragmentShader='uniform float treadBlur,treadRadius,outerShoulder;\n'+shader.fragmentShader.replace(
            'sunlight=mix(sunlight,treadLight,tire);',`
            // Average the rubber texture along the rolling direction. The
            // streaks only vary across the axle, so they cannot appear to reverse.
            float carcassSurface=step(2.95,finishInfo.w);
            float across=localPos.x;
            float streaks=.50*sin(across*73.+.7)+.30*sin(across*139.)+.20*sin(across*211.+2.);
            float rollingSheen=smoothstep(.14,.77,normal.y)*(.48+.52*rim);
            treadLight*=1.+carcassSurface*treadBlur*(.13*streaks+.19*rollingSheen);
            // Let the rim light wrap onto the outer rubber shoulder without
            // forming a warm stripe across the chevrons.
            float sideWidth=abs(outerShoulder);
            float shoulder=sign(outerShoulder)*localPos.x/ max(sideWidth,.001);
            float smoothRubber=carcassSurface*treadBlur;
            float shoulderWrap=smoothstep(mix(.48,.34,smoothRubber),.94,shoulder);
            float upperSide=smoothstep(-.27,.33,crownHeight/treadRadius);
            treadLight+=vec3(.67,.27,.06)*shoulderWrap*upperSide*
              smoothstep(mix(.22,.09,smoothRubber),mix(.72,.56,smoothRubber),rim)*step(.001,sideWidth);
            sunlight=mix(sunlight,treadLight,tire);
          `)
        }
      }
    }
    if(!unlit&&finishData[0]===.86&&finishData[1]===.03){
      const compile=mesh.material.onBeforeCompile
      mesh.material.onBeforeCompile=shader=>{
        compile(shader)
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 tread=sin(localPos*vec3(148.,110.,110.));
          normal=normalize(normal+tread*.085*step(.8,finishInfo.x)${treadRadius?'*(1.-treadBlur*step(2.95,finishInfo.w))':''});
        `)
      }
    }
    if(hoverPaint!==null)mesh.material.customProgramCacheKey=()=>'bellows-relief'
    if(treadRadius)mesh.material.customProgramCacheKey=()=>'sculpted-tire-blur'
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
    const [positions,normals,faces]=bellowsKit[name]??miataKit[name]??spindleKit[name]
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
    geometry.setIndex(faces)
    if(name.startsWith('skirt')){
      const n=geometry.attributes.normal
      for(let i=0;i<n.count;i++){
        // Smooth across the two removable halves while they are attached.
        if(Math.abs(positions[i*3])>.0001||Math.abs(n.getX(i))>.9)continue
        const length=Math.hypot(n.getY(i),n.getZ(i))
        if(length>.001)n.setXYZ(i,0,n.getY(i)/length,n.getZ(i)/length)
      }
    }
    if(name==='cover'){
      coverUV=Array(p.length/3*2).fill(0)
      for(let i=0;i<positions.length;i+=3)coverUV.push(positions[i]/.74+.5,positions[i+2]/1.4)
    }
    const mask={deck:-3,nose:-3,tread:2,tank:1,tail:1,cover:5,fairing:6,vent:-1,coil:4}
    add(geometry,tint,x,y,z,rotation,scale,false,name.startsWith('shoulder')?6:mask[name]??0)
  }
  function tireCarcass(radius,width){
    const geometry=new THREE.CylinderGeometry(radius,radius,width,64)
    add(geometry,rubber,0,0,0,[0,0,Math.PI/2],null,false,3)
  }
  function marking(color,corners){
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(corners.flat(),3))
    geometry.setIndex([0,1,2,0,2,3,2,1,0,3,2,0])
    const flat=geometry.toNonIndexed()
    geometry.dispose()
    flat.computeVertexNormals()
    add(flat,color,0,0,0)
  }
  return {box,ball,strut,ring,hull,finish,sculpt,tireCarcass,marking};
}

function wheel(parent,x,y,z,r,w,color,sculpted=false) {
  const {strut,ring,box,finish,sculpt,tireCarcass}=parts(true,sculpted?r:0,Math.sign(x)*w*.5);
  const h=w*.5;
  if(sculpted){
    tireCarcass(r-.044,w)
  }else strut(rubber,[-h,0,0],[h,0,0],r-.028,r-.028,32);
  for(const s of sides){
    ring(rimLip,s*(h-.028),0,0,r-.09,.055,0,pi/2);
    if(sculpted)ring(rubber,s*(h-.029),0,0,r*.844,r*.093,0,pi/2)
    strut(ink,[s*h,0,0],[s*(h+.013),0,0],r*.68,r*.68,20);
    ring(color,s*(h+(sculpted?.009:.02)),0,0,r*.58,.018,0,pi/2);
    angles(6,t=>strut(steel,[s*(h+.018),0,0],[s*(h+.02),.54*r*Math.cos(t),.54*r*Math.sin(t)],.028));
    strut(ink,[s*h,0,0],[s*(h+.05),0,0],.084);
    strut(steel,[s*(h+.05),0,0],[s*(h+.06),0,0],.045,.045,6);
    if(!sculpted)angles(18,t=>{
      box(carbon,s*w*.245,(r-.027)*Math.cos(t),(r-.027)*Math.sin(t),w*.45,.054,r*.19,[t,s*.34,0]);
    });
  }
  const wheel=finish(parent,x,y,z);
  if(sculpted){
    const tread=parts(true,r,Math.sign(x)*w*.5)
    angles(16,t=>tread.sculpt('tread',carbon,0,0,0,[t,0,0],[w/.41,r/.43,r/.43]))
    const relief=tread.finish(wheel)
    relief.userData.treadBlur=wheel.userData.treadBlur
    relief.material.userData.sharedBlur=wheel.userData.treadBlur
    wheel.userData.relief=relief
  }
  return wheel;
}

function rollTire(wheel,dt,speed,radius){
  const angle=dt*speed/radius
  wheel.rotation.x-=angle
  // Begin blending before the first half-pitch of motion per frame,
  // then hold the smooth look above that threshold.
  const pitches=Math.abs(angle)*16/(2*Math.PI)
  const target=THREE.MathUtils.smoothstep(pitches,.20,.50)
  const blur=wheel.userData.treadBlur
  blur.value=THREE.MathUtils.lerp(blur.value,target,1-Math.exp(-dt*(target>blur.value?34:15)))
  const relief=wheel.userData.relief
  relief.visible=blur.value<(relief.visible?.995:.965)
}

function spindle(root,body,lights,paint,spin) {
  const {box,strut,ring,hull,ball}=body;
  hull(ink,[[-1.76,.25,.52,.18],[-.4,.17,.78,.5],[1.4,.15,.68,.4]]);
  body.section(5)
  body.sculpt('fairing',paint)
  for(const s of sides){
    body.sculpt('shoulder'+s,paint)
    strut(podBand,[s*.334,.986,1.095],[s*.539,.899,1.095],.006)
    strut(podBand,[s*.539,.899,1.095],[s*.445,.716,1.345],.006)
  }
  body.section(4)
  body.sculpt('cover',paint)
  for(const s of sides){
    const seam=[[s*.329,1.022,.49],[s*.284,.957,1.1],[s*.239,.846,1.334]]
    for(let j=1;j<seam.length;j++)strut(podBand,seam[j-1],seam[j],.009)
  }
  for(let i=0;i<4;i++){
    const z=.66+i*.119,y=1.15-(z-.55)*.18
    body.sculpt('vent',ink,0,y-.027,z,[.178,0,0],[1.06,1,1.12])
    box(carbon,0,y-.013,z+.029,.37,.007,.008)
  }
  body.section(-1)
  // Open cockpit, striped helmet and roll hoop.
  ball(ink,0,.87,-.34,.36,.19,.55);
  ball(0xf8e4c3,0,1.17,-.35,.235,.246,.24)
  ball(ink,0,1.17,-.43,.24,.157,.19)
  strut(paint,[-.052,1.17,-.35],[.052,1.17,-.35],.245,.245,40)
  for(const s of sides){
    ring(podBand,.052*s,1.17,-.35,.244,.005,0,pi/2)
    body.section(s<0?2:3)
    body.sculpt('hoop'+s,podBand)
    strut(ink,[s*.43,.83,-.78],[s*.43,.83,.53],.051);
    body.section(s<0?0:1)
    // Pontoons with nose cones, banding and anchors.
    const x=s*podX;
    body.sculpt('tank',ivory,x,podY,0,null,[1.12,1.12,1])
    body.sculpt('tail',ivory,x,podY,0,null,[1.12,1.12,1])
    ring(podBand,x,podY,1.157,.087,.016)
    ring(podBand,x,podY,1.18,.069,.013);
    for(const z of [-.67,.1,.819]) {
      const r=z>.8?.167:.174
      ring(podBand,x,podY,z,r,.022);
      ring(carbon,x,podY,z+.018,r,.007);
      box(podBand,x-s*.138,podY-.087,z,.135,.069,.062)
      strut(steel,[x-s*.13,podY-.05,z],[x-s*.13,podY-.034,z],.017,.017,6)
    }
    body.section(-1)
    strut(ink,[s*.24,.36,-.98],[s*.15,.34,-1.58],.037);
    box(ink,s*.408,.6,1.32,.114,.27,.09,[0,s*.29,0]);
    for(let j=0;j<4;j++) box(steel,s*.404,.52+j*.057,1.37,.095,.011,.02);
    box(ink,s*.32,.24,1.45,.062,.2,.31,[.18,0,s*.27]);
  }
  // Rear jet, turbine blades and illuminated rings.
  strut(ink,[0,.57,1.16],[0,.57,1.51],.382,.35,40)
  strut(0x092236,[0,.57,1.51],[0,.57,1.525],.293,.293,40)
  ring(ink,0,.57,1.53,.346,.055)
  ring(steel,0,.57,1.565,.358,.014)
  ring(podBand,0,.57,1.582,.323,.038)
  ring(carbon,0,.57,1.595,.289,.012)
  angles(12,t=>{
    const x=.339*Math.cos(t),y=.57+.339*Math.sin(t)
    strut(ink,[x,y,1.592],[x,y,1.624],.029,.029,8)
    strut(0xd5b891,[x,y,1.621],[x,y,1.642],.021,.018,6)
    strut(carbon,[x,y,1.642],[x,y,1.644],.008,.008,6)
  })
  lights.ring(0x009bc4,0,.57,1.556,.268,.009)
  lights.ball(0x58eaff,0,.57,1.58,.076,.076,.05)
  lights.ball(0xeaffff,0,.57,1.616,.047,.047,.029)
  const blades=parts()
  angles(spindleKit.bladeCount,t=>{
    blades.sculpt('blade',0x007294,0,0,0,[0,0,t])
    blades.sculpt('bladeEdge',0x22edff,0,0,0,[0,0,t])
  })
  const impeller=blades.finish(root,0,.57,1.555,true)
  impeller.material.color.multiplyScalar(1.85)
  spin.push([impeller,1])
  const jetGlow=lampGlow(root,0,.57,1.68,.68,0x00cbff)
  const wheels=sides.map(s=>wheel(root,s*.984,.431,1.21,.43,.41,paint,true));
  const front=wheel(root,0,.34,-1.63,.34,.26,paint,true);
  const links=sides.map(s=>{
    const damper=parts(),arm=parts()
    damper.strut(steel,[0,0,0],[0,1,0],.042)
    damper.strut(podBand,[0,.5,0],[0,.9,0],.055)
    damper.sculpt('coil',0xffc008)
    for(const h of [.09,.91]){
      damper.strut(podBand,[0,h-.045,0],[0,h+.045,0],.094,.094,16)
      damper.ring(steel,0,h,0,.087,.007,pi/2)
    }
    for(const h of [0,1]){
      damper.ball(carbon,0,h,0,.063,.09,.063)
      damper.strut(steel,[0,h,.045],[0,h,.071],.034,.034,6)
    }
    arm.strut(carbon,[0,0,0],[0,1,0],.067)
    return [damper.finish(root),arm.finish(root)]
  })
  function link(mesh,a,b){
    const axis=b.clone().sub(a)
    mesh.position.copy(a);mesh.scale.y=axis.length()
    mesh.quaternion.setFromUnitVectors(up,axis.normalize())
  }
  return (dt,speed,steer,travel,frontAngle,lean,air,boost)=>{
    jetGlow.material.opacity=boost?1:.65
    jetGlow.scale.setScalar(boost?1.04:.68)
    wheels.forEach((w,i)=>{
      const s=sides[i],dy=travel[i]
      w.position.y=.431+dy
      link(links[i][0],V(s*.45,.85,1.38),V(s*.78,.35+dy,1.38))
      link(links[i][1],V(s*.18,.3,1.25),V(s*.97,.4+dy,1.25))
    })
    front.position.y=.34+travel[2]

    for(const w of wheels)rollTire(w,dt,speed,.43)
    front.rotation.order='YXZ';
    rollTire(front,dt,speed,.34)
    front.rotation.y=-frontAngle;
  };
}

const bellowsFan={x:.485,y:1.14,z:1.158,scale:.82,depth:.89}
function bellows(root,body,lights,paint,spin) {
  const {box,strut,ring,hull,ball,sculpt,marking}=body;
  // Inflatable skirt with individual seams and a wraparound bumper.
  const deck=[[-1.77,.28,.54,.52],[-1.37,.27,.64,.99],[-.55,.26,.72,1.07],
              [1.18,.26,.69,1.03],[1.66,.29,.62,.79]];
  // The inner tub must clear the underside of the inflated skirt.
  hull(podBand,deck.map(([z,a,b,w])=>[z*.89,a-.12,b-.28,w*.82]));
  // A recessed crash bar stays with the chassis after the painted deck falls off.
  sculpt('rearValance',podBand,0,.073,.06,null,[.94,.83,.94])
  body.section(5);sculpt('rescueDeck',paint);
  for(const s of sides) {
    body.section(s<0?0:1)
    sculpt('skirt'+s,rubber)
  }
  body.section(5)
  for(const s of sides){
    strut(red,[s*.96,.692,-.84],[s*.96,.685,.85],.024);
    box(ink,s*.861,.674,.994,.163,.021,.24,[.11,0,-s*.29],true)
    for(let j=0;j<3;j++)box(steel,s*.861,.688,.922+j*.069,.097,.012,.013,[0,0,-s*.23])
    // Flush reflective tape, parallel to the wraparound rear corner.
    bellowsKit['hazard'+s].forEach((tiles,i)=>{
      for(const corners of tiles)marking(i?0xffa127:ink,corners)
    })
    const panelPaint=new THREE.Color(paint).multiplyScalar(.57).getHex()
    const hatchColors=[ink,panelPaint,podBand]
    bellowsKit['hatch'+s].forEach((tiles,i)=>{
      for(const corners of tiles)marking(hatchColors[i]??carbon,corners)
    })
    for(const z of [.81,1.32])ball(steel,s*.747,.692,z,.018,.009,.018)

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
  body.section(5)
  sculpt('rearValance',carbon)
  box(ink,0,.512,1.789,1.032,.098,.018)
  box(red,0,.512,1.799,.974,.067,.009)
  for(let j=0;j<21;j++)box(0xff9f53,(j-10)*.043,.512,1.806,.011,.039,.005)
  for(const s of sides){
    const x=s*.49
    box(ink,x,.448,1.79,.19,.093,.035)
  }
  const towHooks=root.parent.userData.towHooks=sides.map(s=>{
    const hook=parts(false,0,0,false,paint)
    const profile=[[-.071,.076,-.019],[-.071,-.032,.014],[-.047,-.072,.021],
      [.047,-.072,.021],[.071,-.032,.014],[.071,.076,-.019]]
    for(let i=1;i<profile.length;i++){
      hook.strut(red,profile[i-1],profile[i],.024,.024,10)
      hook.ball(red,...profile[i],.024,.024,.024)
    }
    const mesh=hook.finish(root,s*.49,.395,1.837)
    mesh.geometry.computeBoundingBox()
    return mesh
  })
  const {x:fanX,y,z,scale,depth}=bellowsFan
  const fanScale=[scale,scale,depth]
  const aft=offset=>z+offset*depth
  const braces=root.parent.userData.fanBraces=[]
  for(const s of sides){
    const x=s*fanX
    body.section(-1)
    strut(carbon,[x,.70,.88],[x,y,1.05],.055)
    strut(carbon,[x,y,.87],[x,y,1.22],.055)
    body.section(s<0?2:3)
    sculpt('fanDuct',red,x,y,z,null,fanScale)
    sculpt('fanLip',podBand,x,y,z,null,fanScale)
    strut(ink,[x,y,aft(-.429)],[x,y,aft(-.401)],.349*scale,.349*scale,36)
    const blade=parts();
    angles(8,t=>{
      blade.sculpt('fanBlade',carbon,0,0,0,[0,0,t],fanScale);
      blade.sculpt('fanEdge',0x454d63,0,0,0,[0,0,t],fanScale);
    });
    spin.push([blade.finish(root,x,y,aft(-.028)),s]);
    ring(ink,x,y,aft(.048),.349*scale,.008);
    angles(5,t=>strut(ink,[x,y,aft(.092)],[x+.369*scale*Math.cos(t),y+.369*scale*Math.sin(t),aft(.046)],.006));
    const footX=x+s*.093
    const brace=parts(false,0,0,false,paint)
    const foot=V(footX,.684,1.58)
    brace.strut(red,[x-foot.x,y-foot.y,aft(.096)-foot.z],[0,0,0],.027,.043)
    const braceMesh=brace.finish(root,...foot.toArray())
    braceMesh.geometry.computeBoundingBox()
    const center=braceMesh.geometry.boundingBox.getCenter(V())
    braceMesh.geometry.translate(-center.x,-center.y,-center.z)
    braceMesh.position.add(center)
    braceMesh.userData.hinge={pivot:center.negate(),axis:V(1,0,0),limit:.16}
    braces.push(braceMesh)
    body.section(-1)
    box(ink,footX,.664,1.58,.12,.04,.116,[.08,s*.16,0],true)
    body.section(s<0?2:3)
    strut(ink,[x,y,aft(.054)],[x,y,aft(.125)],.114*scale);
    strut(podBand,[x,y,aft(.122)],[x,y,aft(.136)],.083*scale,.083*scale,10);
    strut(ink,[x,y,aft(.132)],[x,y,aft(.145)],.036*scale,.036*scale,6);
  }
  const hookPivot=V(0,.076,-.019),pivotOffset=V()
  const hookPositions=towHooks.map(hook=>hook.position.clone())
  const swings=towHooks.map(()=>({pitch:0,pitchRate:0}))
  let previousSpeed,previousAir=0,distance=0
  return (dt,speed,steer,travel,frontAngle,lean,air)=>{
    if(dt<=0)return
    const {clamp,smoothstep}=THREE.MathUtils
    const attitude=root.parent.rotation
    const acceleration=clamp((speed-(previousSpeed??speed))/dt,-27,27)
    const moving=smoothstep(Math.abs(speed),0,18)
    const flight=smoothstep(air,0,.45)
    const touchdown=previousAir>0&&air<=0
    previousSpeed=speed;previousAir=air
    distance+=speed*dt
    for(const [i,hook] of towHooks.entries()){
      const swing=swings[i],side=sides[i]
      // Each shackle pivots around its fixed transverse pin. Small road
      // vibrations excite each mount at a slightly different frequency.
      const vibration=moving*(1-flight)*Math.sin(distance*.31+side*.6)
      const pitch=clamp(-acceleration*.034-attitude.x+travel[i]*1.2
        -.24*moving-.52*flight+.12*vibration,-1.12,.16)
      if(touchdown){
        swing.pitchRate-=7+side
      }
      for(let remaining=dt;remaining>0;remaining-=1/120){
        const step=Math.min(remaining,1/120)
        const gravity=(98+side*7)*(1-.62*flight)
        swing.pitchRate+=(gravity*Math.sin(pitch-swing.pitch)-4.6*swing.pitchRate)*step
        swing.pitch+=step*swing.pitchRate
        // The rear bumper stops the hook swinging through the hull.
        if(swing.pitch>.2||swing.pitch< -1.35){
          swing.pitch=clamp(swing.pitch,-1.35,.2)
          swing.pitchRate*=-.32
        }
      }
      hook.rotation.x=swing.pitch
      pivotOffset.copy(hookPivot).applyQuaternion(hook.quaternion)
      hook.position.copy(hookPositions[i]).add(hookPivot).sub(pivotOffset)
    }
  };
}


function bike(root,body,lights,paint){
 const {box,ball,strut,hull,ring}=body
 const rear=wheel(root,0,.49,1.21,.49,.43,paint)
 const front=wheel(root,0,.46,-1.63,.46,.28,paint)
 // The swingarm belongs to the running gear, outside the breakaway panels.
 const pivot=V(0,.65,.26),axle=V()
 const rearArm=parts()
 for(const s of sides){
  rearArm.strut(carbon,[s*.254,0,0],[s*.269,1,0],.076,.059,8)
  rearArm.strut(steel,[s*.305,.12,.018],[s*.309,.89,.018],.018,.013,6)
  rearArm.strut(steel,[s*.238,1,0],[s*.328,1,0],.062,.053,12)
 }
 rearArm.strut(ink,[-.29,.22,0],[.29,.22,0],.068,.068,10)
 const swingarm=rearArm.finish(root)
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
  axle.subVectors(rear.position,pivot)
  swingarm.position.copy(pivot)
  swingarm.scale.y=axle.length()
  swingarm.quaternion.setFromUnitVectors(up,axle.normalize())
  const standTarget=THREE.MathUtils.smoothstep(air,.60,1.20)
  standing+=(standTarget-standing)*(1-Math.exp(-dt*(standTarget>standing?10:8)))
  const speedTuck=THREE.MathUtils.smoothstep(v*3.6,60,160)
  const leanTuck=Math.min(1,Math.abs(lean)/.48)
  const tuckTarget=boost?1:.5*Math.max(speedTuck,leanTuck)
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

// Animation lives on the cached model. No gesture or spring feeds the simulation.
function miataDriver(root,paint,rose,cream,blush){
 const batch=()=>parts(false,0,0,false,true)
 const jacket=batch(),shell=batch(),wheel=batch()
 jacket.ball(rose,0,.181,0,.214,.245,.161)
 jacket.ball(blush,0,.315,-.012,.194,.113,.13)
 jacket.strut(ink,[0,.335,0],[0,.489,0],.091)
 const torso=jacket.finish(root,-.41,.69,.085)
 shell.ball(cream,0,0,0,.231,.244,.228)
 shell.ball(ink,0,-.006,-.095,.239,.134,.18)
 shell.ball(steel,0,.032,-.25,.126,.021,.023)
 shell.ball(amber,0,.213,.107,.049,.05,.049)
 const head=shell.finish(torso,0,.608,.036)
 head.rotation.order='YXZ'
 wheel.ring(ink,0,0,0,.167,.023)
 wheel.ball(rose,0,0,0,.046,.046,.032)
 for(const a of [0,pi,1.5*pi])wheel.strut(steel,[0,0,0],[.16*Math.cos(a),.16*Math.sin(a),0],.014)
 const steering=wheel.finish(root,-.41,.946,-.255)
 steering.rotation.x=-.34
 const link=(color,r)=>{
  const b=batch()
  b.strut(color,[0,0,0],[0,1,0],r,r*.86)
  b.ball(color,0,0,0,r,r*.27,r)
  return b.finish(root)
 }
 const arms=sides.map(s=>{
  const loop=batch(),glove=batch()
  loop.strut(rose,[s*.014,0,0],[s*.153,.034,0],.029,.092)
  loop.strut(paint,[s*.02,.008,.018],[s*.149,.047,.018],.024,.068)
  loop.ball(blush,s*.112,.074,.059,.034,.009,.009)
  glove.ball(cream,0,0,0,.066,.075,.066)
  glove.ball(blush,-s*.046,0,.023,.033,.044,.034)
  glove.ball(rose,0,.008,.06,.026,.026,.01)
  return {s,bow:loop.finish(head,0,.207,.109),upper:link(rose,.066),lower:link(blush,.06),
   hand:glove.finish(root),shoulder:V(),elbow:V(),grip:V()}
 })
 const axis=V(),bend=V(),raised=V()
 function connect(mesh,a,b){
  mesh.position.copy(a)
  mesh.scale.y=axis.subVectors(b,a).length()
  mesh.quaternion.setFromUnitVectors(up,axis.normalize())
 }
 // A damped response for each joint. Substeps keep hard landings stable at low FPS.
 const springs=[]
 function joint(rate,damping=.72){
  const joint={x:0,v:0}
  springs.push(joint)
  return (goal,dt,kick=0)=>{
   joint.v+=kick
   for(let t=dt;t>0;t-=1/120){
    const h=Math.min(t,1/120)
    joint.v+=((goal-joint.x)*rate*rate-2*damping*rate*joint.v)*h
    joint.x+=joint.v*h
   }
   return joint.x
  }
 }
 const roll=joint(12),pitch=joint(14),lift=joint(19,.52),neck=joint(15,.56),look=joint(12),
  nod=joint(17,.5),wheelAngle=joint(20),pump=joint(20),win=joint(12)
 for(const arm of arms)arm.flutter=joint(22+arm.s*2,.39)
 const {clamp,smoothstep,lerp}=THREE.MathUtils
 let glance=0,glanceEnd=0,glancing=false
 let owner,speed,slide,hit,impact,place,gesture=0,until=0,cooldown=0,passes=0,shock=0,sideHit=0
 let foreHit=0
 root.parent.userData.driverHit=(across,along,closing)=>{
  shock=clamp(closing/16,.22,1)
  const angle=Math.atan2(across,along)-(owner?.yaw??0)
  sideHit=Math.sin(angle)*shock
  foreHit=Math.cos(angle)*shock
 }
 root.parent.userData.updateDriver=(c,cars,dt,time,travel,racing)=>{
  if(owner!==c||c.ghost>0){
   glancing=false;glanceEnd=0
   owner=c;speed=c.v;slide=c.slide;hit=c.hit;impact=c.impact;place=c.place
   gesture=until=cooldown=passes=shock=sideHit=foreHit=0
   for(const j of springs)j.x=j.v=0
  }
  if(dt<=0)return
  const pace=smoothstep(Math.abs(c.v),0,14)
  const accel=clamp((c.v-speed)/Math.max(dt,.016)/23,-1,1)
  const slam=c.impact>impact+.02?c.impact:0
  if(c.hit>hit+.04&&!shock){
   shock=clamp(Math.hypot(c.slide-slide,c.v-speed)/10,.32,1)
   const angle=Math.atan2(slide-c.slide,speed-c.v)
   sideHit=Math.sin(angle)*shock
   foreHit=Math.cos(angle)*shock
  }
  speed=c.v;slide=c.slide;hit=c.hit;impact=c.impact
  // A nearby opponent gets a quick look. The driver returns to the road
  // even if both cars remain side by side.
  let nearby=0,best=5.8
  for(const o of cars){
   if(o===c||o.left||o.ghost||o.branch!==c.branch)continue
   const along=o.distance-c.distance,across=o.d-c.d
   if(Math.abs(along)>3.4||Math.abs(across)<1.15||Math.abs(o.air-c.air)>1.5)continue
   const gap=Math.hypot(along,across)
   if(gap<best){best=gap;nearby=Math.sign(across)}
  }
  if(!nearby)glancing=false
  if(nearby&&!glancing&&racing){
   glance=nearby;glanceEnd=time+.52;glancing=true
  }
  if(racing&&place!==c.place&&c.v>6&&!c.finish&&!c.ghost&&!c.hit&&time>=cooldown){
   const gained=c.place<place
   if(!gained||passes++%2===0){
    gesture=gained?1:-1;until=time+.77;cooldown=time+2.6
   }
  }
  place=c.place
  if(time>=until||c.hit||c.finish||c.air>.25||!racing)gesture=0
  const victory=win(c.finish&&c.place===1?1:0,dt)
  const fist=pump(gesture===1&&until-time>.21?1:0,dt)
  const shake=gesture===-1?.55*Math.sin((until-time)*19)*Math.sin(pi*(until-time)/.77):0
  const steer=c.frontAngle||0
  const turn=clamp(Math.tan(steer)*c.v*c.v/54,-1,1)
  const drift=c.drift||0,boost=c.pulse>0?1:0
  const reverse=smoothstep(-c.v,.2,2.8)
  const air=smoothstep(c.air,.06,.85)
  const bump=clamp((travel[0]+travel[1]+travel[2]+travel[3])*.25,-.12,.12)
  const lean=roll(.24*turn*(1-air)+.09*reverse,dt,-sideHit*4)
  const tilt=pitch(.115*accel+.085*boost-.24*drift-(c.braking&&c.v>1?.15:0),dt,-foreHit*3.4)
  const bounce=lift(.108*air+.26*bump+.036*victory,dt,-slam*3.65)
  torso.position.y=.69+clamp(bounce,-.119,.15)
  torso.rotation.set(clamp(tilt,-.34,.145),.48*reverse,clamp(lean,-.34,.34),'ZXY')
  const peek=time<glanceEnd&&pace>.15?glance:0
  const direction=drift>.1?clamp(c.slide/Math.max(3,Math.abs(c.v))-c.yaw,-.91,.91):0
  const target=reverse>0?1.61*reverse:peek&&drift<.25?-peek*1.05:-.43*c.steer*pace-direction*drift
  head.rotation.y=look(target+shake,dt)
  head.rotation.z=neck(-lean*1.42-.12*turn,dt,-sideHit*6)
  head.rotation.x=nod(tilt*.58+.095*boost-.19*victory+.12*air,dt,-slam*3.9-foreHit*5)
  steering.rotation.z=wheelAngle(-clamp(steer*4.2+c.steer*.48,-1.24,1.24),dt)
  torso.updateMatrix();steering.updateMatrix()
  for(const arm of arms){
   const {s,bow,upper,lower,hand,shoulder,elbow,grip}=arm
   const wind=pace*(.09+.17*boost)
   const flap=arm.flutter(wind*Math.sin(time*(16+s*2)+s)+bump*.95+air*.18,dt,(slam+shock)*6+s*sideHit*2)
   bow.rotation.set(.12+wind+flap*.48,lean*.55,s*clamp(flap,-.62,.62)-lean*.52)
   shoulder.set(s*.173,.316,-.018).applyMatrix4(torso.matrix)
   grip.set(s*.167,0,0).applyMatrix4(steering.matrix)
   const angry=gesture===-1&&s>0
   const progress=clamp((until-time)/.77,0,1)
   const reach=angry?Math.min(1,progress*6,(1-progress)*7):Math.max(victory,s>0?fist:0)
   raised.set(-.41+s*(.328+.055*victory),1.617+.045*Math.sin(time*12+s),.065)
   if(angry){
    const swing=Math.sin(time*31)
    raised.x+=.089*swing
    raised.y+=.03*Math.cos(time*31)
    raised.z-=.052*swing
   }
   hand.position.copy(grip).lerp(raised,reach)
   hand.position.x+=s*.135*Math.sin(pi*reach)
   hand.rotation.z=lerp(steering.rotation.z,-s*.23,reach)
   // Bend outwards and down, keeping the hands locked to the wheel rim.
   axis.subVectors(hand.position,shoulder)
   const length=axis.length()
   axis.normalize()
   bend.set(s*.65,-1,.32)
   bend.addScaledVector(axis,-axis.dot(bend)).normalize()
   elbow.lerpVectors(shoulder,hand.position,.5).addScaledVector(bend,Math.sqrt(Math.max(.001,.082-length*length*.25)))
   connect(upper,shoulder,elbow);connect(lower,elbow,hand.position)
  }
  sideHit=foreHit=shock=0
 }
}

function miata(root,body,lights,paint){
 const {box,ball,strut,hull,ring}=body
 const rose=0xcf215f,cream=0xfff3e3,blush=0xffbdd9
 // Sills and cockpit tub stay with the running gear.
 hull(ink,[[-1.94,.2,.47,.72],[-1.55,.15,.58,.73],[1.54,.15,.59,.73],[1.94,.21,.53,.75]])
 box(carbon,0,.59,.04,1.52,.14,1.45)
 body.section(4)
 body.sculpt('nose',paint)
 ball(ink,0,.365,-2.016,.44,.108,.034)
 ball(rose,0,.34,-2.045,.25,.04,.012)
 body.section(5)
 body.sculpt('deck',paint)
 body.sculpt('valance',paint)
 body.sculpt('lip',ink)
 body.sculpt('ducktail',paint)
 // Small enamel daisy above the plate echoes the flower wheel centres.
 angles(5,t=>ball(cream,.031*Math.cos(t),.735+.031*Math.sin(t),1.95,.021,.021,.009))
 ball(amber,0,.735,1.96,.02,.02,.01)
 for(const s of sides){
  strut(ink,[0,.871,1.894],[s*.617,.848,1.857],.012)
  strut(ink,[s*.617,.848,1.857],[s*.814,.809,1.832],.011)
  box(rose,s*.54,.338,1.955,.197,.033,.016)
 }
 box(ink,0,.9,1.906,.457,.043,.015)
 body.sculpt('plate',ink,0,.556,1.979,null,[1.05,1.07,1])
 box(blush,0,.556,1.999,.492,.198,.012)
 box(cream,0,.556,2.009,.46,.176,.009)
 for(const s of sides)ball(steel,s*.237,.556,2.012,.005,.005,.005)
 // BOUGIE
 ;['110 111 101 0111 111 111',
   '101 101 101 1000 010 100',
   '110 101 101 1011 010 111',
   '101 101 101 1001 010 100',
   '110 111 111 0111 111 111'].forEach((row,j)=>{
  for(let i=0;i<row.length;i++)if(row[i]==='1')box(rose,(i-(row.length-1)/2)*.018,.608-j*.026,2.02,.017,.024,.006)
 })
 function stripes(s,rows){
  for(let i=1;i<rows.length;i++){
   const [z0,y0]=rows[i-1],[z1,y1]=rows[i]
   box(cream,s*.101,(y0+y1)*.5+.003,(z0+z1)*.5,.143,.006,Math.hypot(z1-z0,y1-y0),[-Math.atan2(y1-y0,z1-z0),0,0])
  }
 }
 for(const s of sides){
  body.section(4)
  // Raised popup lamps and paired bonnet stripes.
  stripes(s,[[-1.66,.737],[-1.23,.789],[-.75,.827]])
  box(ink,.59*s,.796,-1.58,.346,.25,.26,[.12,0,0],true)
  box(paint,.59*s,.925,-1.58,.36,.036,.3,[.12,0,0],true)
  ring(steel,.59*s,.799,-1.725,.107,.012)
  ball(amber,s*.66,.55,-1.973,.112,.032,.032)
  body.section(5)
  stripes(s,[[.91,.897],[.96,.899],[1.27,.908],[1.62,.876],[1.77,.845]])
  body.sculpt('bezel',ink,s*.534,.566,1.969)
  const x=s*.624
  ring(steel,x,.566,1.995,.111,.01)
  ring(ink,x,.566,2.002,.099,.012)
  ring(rose,x,.566,2.029,.079,.008)
  ring(steel,s*.416,.566,2,.067,.009)
  ball(0xffab37,s*.416,.566,2.006,.059,.059,.021)
  ball(cream,s*.416-.016,.588,2.024,.015,.011,.006)
  ball(blush,x-.034,.616,2.031,.021,.009,.004)
  body.section(s<0?0:1)
  strut(ink,[s*.81,.79,-.46],[s*.981,.88,-.49],.029)
  ball(paint,s*1.01,.9,-.49,.112,.065,.077)
  ball(steel,s*1.01,.9,-.44,.093,.052,.042)
  body.section(s<0?2:3)
  body.sculpt('door'+s,paint)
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
   body.sculpt('arch',paint,s*.922,.339,z)
   ball(ink,s*.697,.449,z,.012,.28,.393)
  }
  body.section(-1)
  box(ink,s*.78,.8,.065,.088,.047,1.34)
  ball(cream,s*.409,.895,.425,.266,.342,.127)
  ball(rose,s*.409,.909,.487,.214,.27,.085)
  body.sculpt('headrest',cream,s*.409,1.158,.437)
  body.sculpt('headrest',rose,s*.409,1.158,.481,null,[.82,.78,.55])
  let last=[s*.409-.208,.879,.59]
  for(let j=0;j<=16;j++){
    const a=pi*j/16
    const next=[s*.409-.208*Math.cos(a),1.052+.208*Math.sin(a),.59]
    strut(steel,last,next,.026)
    last=next
  }
  strut(steel,last,[s*.409+.208,.879,.59],.026)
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
 body.sculpt('tonneau',ink,0,.887,.748)
 for(const s of sides)strut(rose,[0,.945,.86],[s*.605,.945,.86],.007)
 miataDriver(root,paint,rose,cream,blush)
 strut(steel,[.53,.205,1.72],[.53,.205,2.06],.092,.096,28)
 ring(steel,.53,.205,2.063,.087,.012)
 strut(ink,[.53,.205,2.059],[.53,.205,2.065],.079,.079,28)
 const tires=[1.21,-1.21].flatMap(z=>sides.map(s=>{
  const w=wheel(root,s*.82,.35,z,.35,.244,cream,true)
  w.rotation.order='YXZ'
  const rim=parts()
  angles(5,t=>rim.ball(cream,s*.157,.112*Math.cos(t),.112*Math.sin(t),.024,.064,.064))
  rim.ball(amber,s*.183,0,0,.036,.064,.064)
  rim.finish(w)
  return w
 }))
 return (dt,v,steer,travel,angle)=>tires.forEach((w,i)=>{
  w.position.y=.35+travel[i]
  rollTire(w,dt,v,.35)
  if(i>=2)w.rotation.y=-angle
 })
}

// Route each decorative assembly into its own batch while building the frame.
function bodywork(matteFrame,roadster,hoverPaint){
 const core=parts(false,0,0,matteFrame,roadster,hoverPaint),panels=Array.from({length:6},()=>parts(false,0,0,false,roadster,hoverPaint))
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
  brake(0,.90,1.917,.411,.024)
  for(const sign of sides)brake(sign*.624,.566,2.008,.094,.094,true)
 }else if(type==='bike')brake(0,1.16,1.73,.38,.085)
 else if(type==='bellows'){
  brake(0,.512,1.813,.94,.049)
 }else{
  brake(0,.167,1.46,.26,.055)
 }
 if(type!=='miata')trim.finish(chassis)
 const lenses=front.finish(chassis,0,0,0,true)
 const tails=rear.finish(chassis,0,0,0,true)
 if(type==='bellows'){
  const panel=chassis.parent.userData.panels[5]
  for(const item of [tails,...brakes]){
   item.position.sub(panel.position)
   panel.add(item)
  }
 }
 if(type==='miata'){
  // Keep the lamp assemblies attached as the front and rear panels break away.
  const panels=chassis.parent.userData.panels
  for(const [part,items] of [[panels[4],[lenses,...headlights]],[panels[5],[tails,...brakes]]]){
   for(const item of items){
    item.position.sub(part.position)
    part.add(item)
   }
  }
 }
 // All lenses use the same brake color, including the separate pod meshes.
 tails.material.vertexColors=false
 if(type==='spindle'){
  sides.forEach((sign,i)=>{
   const pod=chassis.parent.userData.panels[i]
   const socket=V(sign*podX,podY,1.19).sub(pod.position)
   const lens=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),tails.material)
   lens.scale.set(.068,.068,.042)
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
  tails.material.color.setHex(braking?0xff4834:night?0xbf1023:type==='spindle'?0xb81415:0x821322).multiplyScalar(braking?3:1)
  for(const g of headlights)g.visible=on
  for(const g of brakes)g.material.opacity=braking?1:night?.18:0
 }
}


// Collapse triangles onto a spatial grid. Material and normal bins preserve
// hard edges, markings and the finish attributes used by the vehicle shader.
function vehicleDetail(geometry,cell){
 const attributes=Object.entries(geometry.attributes)
 const {position,normal,color,surfaceData}=geometry.attributes
 const vertices=new Map(), remap=new Int32Array(position.count)
 const arrays=attributes.map(()=>[])
 for(let i=0;i<position.count;i++){
  const key=[Math.round(position.getX(i)/cell),Math.round(position.getY(i)/cell),Math.round(position.getZ(i)/cell),
   Math.round(normal.getX(i)),Math.round(normal.getY(i)),Math.round(normal.getZ(i)),
   color.getX(i),color.getY(i),color.getZ(i),surfaceData.getW(i)].join(',')
  if(!vertices.has(key)){
   vertices.set(key,vertices.size)
   attributes.forEach(([,attr],j)=>{
    for(let k=0;k<attr.itemSize;k++)arrays[j].push(attr.array[i*attr.itemSize+k])
   })
  }
  remap[i]=vertices.get(key)
 }
 const indices=[],seen=new Set(),source=geometry.index.array
 for(let i=0;i<source.length;i+=3){
  const a=remap[source[i]],b=remap[source[i+1]],c=remap[source[i+2]]
  if(a===b||b===c||a===c)continue
  const key=[a,b,c].sort((x,y)=>x-y).join(',')
  if(seen.has(key))continue
  seen.add(key);indices.push(a,b,c)
 }
 const reduced=new THREE.BufferGeometry()
 attributes.forEach(([name,attr],j)=>reduced.setAttribute(name,new THREE.Float32BufferAttribute(arrays[j],attr.itemSize)))
 reduced.setIndex(indices)
 reduced.boundingBox=geometry.boundingBox?.clone()??null
 reduced.boundingSphere=geometry.boundingSphere?.clone()??null
 return reduced
}
const shadowOnly=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,transparent:true})
class VehicleShadow extends THREE.Mesh {
 onBeforeShadow(){this.geometry.setDrawRange(0,Infinity)}
 onAfterShadow(){this.geometry.setDrawRange(0,0)}
}
function setupVehicleDetail(root){
 const meshes=[]
 root.traverse(o=>{
  if(o.isMesh&&o.geometry.index&&o.geometry.hasAttribute('surfaceData'))meshes.push(o)
 })
 const levels=meshes.map(mesh=>{
  const full=mesh.geometry
  const geometries=[full,...[.055,.115,.22].map(cell=>vehicleDetail(full,cell))]
  if(mesh.castShadow){
   mesh.castShadow=false
   const reduced=geometries[3]
   const shadowGeometry=new THREE.BufferGeometry()
   shadowGeometry.setAttribute('position',reduced.attributes.position)
   shadowGeometry.setIndex(reduced.index)
   shadowGeometry.setDrawRange(0,0)
   const proxy=new VehicleShadow(shadowGeometry,shadowOnly)
   proxy.castShadow=true
   mesh.add(proxy)
  }
  return {mesh,geometries}
 })
 let current=0
 root.userData.setDetail=distance=>{
  const next=[Infinity,16,41,81].reduce((tier,threshold,i)=>distance>threshold+(current<i?2:-2)?i:tier,0)
  if(next===current)return
  current=next
  for(const {mesh,geometries} of levels)mesh.geometry=geometries[next]
 }
}

// Compress close headlight hotspots on paint and helmets only.
const vehicleLighting=THREE.ShaderChunk.lights_fragment_begin.replace(
 'getSpotLightInfo( spotLight, geometryPosition, directLight );',
 '$&\n directLight.color *= 0.65 / (1.0 + 0.22 * directLight.color.r);'
)
function softenHeadlights(material){
 if(!material.isMeshStandardMaterial)return
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer)
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',vehicleLighting)
 }
 material.customProgramCacheKey=()=>key+'-vehicle-lighting'
}
export function makeVehicle(type,color) {
  const hover=type==='bellows', root=new THREE.Group(), chassis=new THREE.Group();
  root.add(chassis);
  const paint=color??(hover?0xd4ed17:0xff6308);
  const body=bodywork(type==='spindle',type==='miata',hover?paint:null),lights=parts(),spin=[];
  root.userData.paint=paint;
  const animate=({bellows,bike,miata,spindle}[type])(chassis,body,lights,paint,spin);
  body.section(-1);body.finish(chassis);root.userData.panels=body.mount(chassis);
  lights.finish(chassis,0,0,0,true);
  root.userData.setLights=vehicleLights(chassis,type)
  const thrust=parts();
  for(const s of hover?sides:[0]){
    const x=type==='miata'?.53:s*bellowsFan.x,y=type==='miata'?.205:hover?bellowsFan.y:.57,z=type==='miata'?2.08:hover?1.31:1.65;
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
  setupVehicleDetail(root)
  const cameraMaterials=new Map()
  root.traverse(object=>{
   const material=object.material
   if(!material||!material.colorWrite||cameraMaterials.has(material))return
   softenHeadlights(material)
   // Dither opaque parts so their surviving pixels still write depth.
   // This avoids sorting the wheels, chassis and driver as glass.
   if(!material.transparent)material.alphaHash=true
   cameraMaterials.set(material,material.opacity)
  })
  let cameraOpacity=1
  root.userData.setCameraOpacity=opacity=>{
   if(opacity===cameraOpacity)return
   cameraOpacity=opacity
   for(const [material,original] of cameraMaterials){
    if(material.isSpriteMaterial)continue
    material.opacity=original*opacity
   }
  }
  return root;
}
