import {finishScale,daylight} from './vehicles.js'
import * as T from 'three'

// Linear HDR sky, bright sun or moon, and a broken horizon for reflections.
function environment(renderer,night){
 const w=512,h=256,data=new Float32Array(w*h*4)
 const light=new T.Vector3(...(night?[1,.275,-.12]:[-.69,1,1.51])).normalize()
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const a=(i/w-.5)*Math.PI*2,b=(j/h-.5)*Math.PI
  const x=Math.cos(a)*Math.cos(b),y=Math.sin(b),z=Math.sin(a)*Math.cos(b)
  const horizon=.025+.12*Math.sin(6*a)**4+(night?.24*Math.sin(69*a)**8:.07*Math.sin(25*a)**4)
  const sky=y>horizon,glow=Math.max(0,x*light.x+y*light.y+z*light.z)
  const key=sky?(night?9:28)*glow**800+1.7*glow**24:0
  const c=sky?(night?[.16,.24,.58]:[.62,1.05,1.65]):night?[.025,.022,.065]:[.18,.22,.28]
  const k=4*(j*w+i)
  for(let n=0;n<3;n++)data[k+n]=c[n]*(sky?1.65-y:1)+key*(night?[.58,.77,1]:[1,.87,.65])[n]
  data[k+3]=1
 }
 const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
 tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true
 const pm=new T.PMREMGenerator(renderer),target=pm.fromEquirectangular(tex)
 pm.dispose();tex.dispose()
 return target.texture
}

// Store the grade in square-root space for finer shadow steps in the 8-bit cube.
function printLUT(night){
 const data=new Uint8Array(32**3*4)
 let i=0
 for(let b=0;b<32;b++)for(let g=0;g<32;g++)for(let r=0;r<32;r++){
  const R=r/31,G=g/31,B=b/31
  const y=.21*R+.72*G+.07*B
  const shade=(1-y)**3*T.MathUtils.smoothstep(y,0,.24), light=T.MathUtils.smoothstep(y,.32,.97)
  const ocean=Math.max(0,Math.min(G,B)-R)
  const warmth=light*(1-ocean)*(night?.25:1)
  const grade=night?
   [R+.025*shade+.06*warmth,G*.99+.015*shade,B+.047*shade+.025*y]:
   [R+.045*shade+.12*warmth+.055*y,G+.064*shade+.038*warmth+.027*ocean,B+.115*shade-.075*warmth-.045*ocean]
  for(const x of grade)data[i++]=Math.round(255*T.MathUtils.clamp(x,0,1))
  data[i++]=255
 }
 const tex=new T.Data3DTexture(data,32,32,32)
 tex.minFilter=tex.magFilter=T.LinearFilter
 tex.needsUpdate=true
 return tex
}

export function graphics(renderer,scene,camera,sun){
 const settings={quality:2,nativeResolution:0,exposure:1,reflections:1,shadows:.85,bloom:.38,occlusion:.6,ink:1.1,roughness:1,kuwahara:.65,inkWeight:.7,lut:.8}
 const grades=[printLUT(false),printLUT(true)]
 const skies=[],key=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 scene.add(sun.target)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:.5,far:150})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00012;sun.shadow.normalBias=.045
 const hdr=!!renderer.extensions.has('EXT_color_buffer_float')
 const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
  depthTexture:new T.DepthTexture(1,1),generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const lamps=Array.from({length:4},()=>new T.Vector3())
 const axes=lamps.map(()=>new T.Vector3())
 const uniforms={fogField:{value:null},fogClock:{value:0},lamps:{value:lamps},axes:{value:axes},
  eyeWorld:{value:camera.matrixWorld},invLens:{value:camera.projectionMatrixInverse},
  imageMap:{value:target.texture},depthMap:{value:target.depthTexture},pixel:{value:new T.Vector2()},
  gradeMap:{value:grades[0]},night:{value:0},focusStrength:{value:0},...Object.fromEntries(Object.entries(settings).map(([k,value])=>[k,{value}]))}
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthTest:false,depthWrite:false,uniforms,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  uniform sampler2D imageMap,depthMap;
  uniform highp sampler3D gradeMap;
  uniform float kuwahara,inkWeight,lut;
  uniform float exposure,bloom,occlusion,ink,night,quality,focusStrength;
  uniform vec2 pixel;
  varying vec2 v;
  float depth(vec2 p){return .12/(1.-.99992*texture2D(depthMap,p).r);}
  // Soft Kuwahara: four overlapping quadrants share their axial samples.
  // Bias toward low variance without popping between competing regions.
  vec4 region(vec3 c,vec3 a,vec3 b,vec3 d){
   vec3 m=(a+b+c+d)*.25;
   vec3 variance=max((a*a+b*b+c*c+d*d)*.25-m*m,vec3(0.));
   float k=1.+650.*dot(variance,vec3(.25,.55,.2));
   return vec4(m,1.)/(k*k);
  }
  vec3 paint(vec3 c,vec2 x,vec2 y){
   vec3 a=textureLod(imageMap,v+x,0.).rgb,b=textureLod(imageMap,v+y,0.).rgb;
   vec3 d=textureLod(imageMap,v-x,0.).rgb,e=textureLod(imageMap,v-y,0.).rgb;
   vec4 q=region(c,a,b,textureLod(imageMap,v+x+y,0.).rgb)
         +region(c,b,d,textureLod(imageMap,v-x+y,0.).rgb)
         +region(c,d,e,textureLod(imageMap,v-x-y,0.).rgb)
         +region(c,e,a,textureLod(imageMap,v+x-y,0.).rgb);
   return q.rgb/max(q.a,1.e-20);
  }
  uniform sampler2D fogField;
  uniform mat4 eyeWorld,invLens;
  uniform vec3 lamps[4],axes[4];
  uniform float fogClock;
  vec3 groundMist(vec3 color,float depthZ){
   // Reconstruct the camera ray and integrate only up to the first solid surface.
   vec3 ray=mat3(eyeWorld)*(invLens*vec4(v*2.-1.,1.,1.)).xyz;
   float reach=min(depthZ*length(ray),64.);
   if(reach<2.)return color;
   ray=normalize(ray);
   vec3 eye=eyeWorld[3].xyz;
   float haze=0.,litMist=0.;
   vec2 wind=vec2(.45,.17)*fogClock;
   float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
   for(int i=0;i<8;i++){
    float t=(float(i)+.5+jitter*.65)*reach/8.;
    vec3 p=eye+t*ray;
    vec2 uv=(p.xz+vec2(672.,256.))/vec2(1024.,512.);
    vec2 field=textureLod(fogField,clamp(uv,.003,.997),0.).rg;
    float height=p.y-(field.r*48.-16.);
    vec2 q=(p.xz-wind+vec2(.35,-.6)*p.y)/vec2(512.,256.);
    float noise=.68*textureLod(fogField,q*.105,0.).b+.32*textureLod(fogField,q*.29+wind*.0008,0.).b;
    float layer=1.-smoothstep(.15,2.+noise*3.,height);
    float fog=field.g*layer*smoothstep(1.,7.,t)*(1.-smoothstep(42.,64.,t))*(.25+1.5*noise*noise);
    haze+=fog;
    float light=0.;
    for(int j=0;j<4;j++){
     vec3 d=p-lamps[j];
     float along=dot(d,axes[j]);
     float radius=.75+.42*along;
     float cone=1.-smoothstep(0.,radius*radius+.01,dot(d,d)-along*along);
     light=max(light,cone*smoothstep(0.,4.,along)*(1.-smoothstep(8.,38.,along)));
    }
    litMist+=fog*light;
   }
   float stepSize=reach/8.;
   return mix(color,vec3(.075,.105,.19),1.-exp(-.018*haze*stepSize))
          +vec3(.004,.0034,.0026)*litMist*stepSize;
  }
  void main(){
   vec4 surface=texture2D(imageMap,v);
   vec3 rgb=surface.rgb;
   float z=depth(v),edge=0.,ao=0.;
   float luminance=dot(rgb,vec3(.21,.72,.07));
   vec2 grad=vec2(dFdx(luminance),dFdy(luminance));
   // Filter high-contrast mechanical edges along their tangent, leaving
   // painted faces, distant scenery and the HTML HUD sharp.
   if(surface.a<.992&&z<15.&&quality>1.&&length(grad)>.045){
    vec2 along=normalize(vec2(-grad.y,grad.x))*pixel*.82;
    vec3 aa=textureLod(imageMap,v-along,0.).rgb+textureLod(imageMap,v+along,0.).rgb;
    rgb=mix(rgb,aa*.5,.42);
   }
   float detail=smoothstep(5.,14.,z);
   if(kuwahara>0.&&z>5.&&z<570.){
    vec2 normal=length(grad)>.012?normalize(grad):vec2(1.,0.);
    vec2 radius=pixel*max(1.,1./(pixel.y*1080.));
    vec3 soft=paint(rgb,normal*radius*1.15,vec2(-normal.y,normal.x)*radius*2.15);
    float preserve=smoothstep(.035,.18,max(length(grad),length(soft-rgb)));
    rgb=mix(rgb,soft,kuwahara*detail*(1.-preserve));
   }
   float nib=mix(1.,mix(1.52,.77,smoothstep(4.,70.,z)),inkWeight);
   if(z<180.&&(ink>0.||occlusion>0.)){
    for(int i=0;i<8;i++){
     float a=float(i)*.785398;
     vec2 d=vec2(cos(a),sin(a))*pixel;
     if(ink>0.){
      float gap=depth(v+d*(.75+ink)*nib*max(1.,1./(pixel.y*1350.)))-z;
      edge=max(edge,smoothstep(.022,.105,gap/z)*mix(1.,.5+.5*smoothstep(.08,.36,gap/z),inkWeight));
     }
     if(quality>1.&&occlusion>0.){
      float diff=z-depth(v+d*clamp(110./z,3.,19.));
      ao+=smoothstep(.03,.24,diff)*(1.-smoothstep(.38,1.4,diff));
     }
    }
    rgb*=1.-ao*.115*occlusion;
    float l=dot(rgb,vec3(.21,.72,.07));
    float band=fract(sqrt(max(l,0.))*4.);
    float strength=min(ink,1.4);
    rgb*=1.+strength*.52*(smoothstep(.41,.59,band)-band);
    // Split the print palette between cool shadow ink and warm paper.
    float lit=smoothstep(.045,.52,l);
    vec3 cool=mix(vec3(.71,.84,1.13),vec3(.93,.83,1.18),night);
    vec3 warm=mix(vec3(1.14,1.025,.87),vec3(1.09,1.035,.95),night);
    rgb*=mix(vec3(1.),mix(cool,warm,lit),strength*.8);
    // Rotated print screen in shaded midtones, fading into distant fog.
    vec2 printUV=mat2(.866,.5,-.5,.866)*gl_FragCoord.xy*min(.2,pixel.y*240.);
    float dots=1.-smoothstep(.11,.32,length(fract(printUV)-.5));
    float shade=smoothstep(.008,.035,l)*(1.-smoothstep(.065,.23,l));
    float hatch=1.-smoothstep(.04,.22,abs(fract(printUV.x-.35*printUV.y)-.5));
    float printWeight=surface.a<.992?.36:1.;
    rgb*=1.-(dots*.31+hatch*.16*(1.-lit))*shade*strength*printWeight*(1.-smoothstep(20.,64.,z));
   }
   // Keep daylight silhouettes legible beyond the foreground print pass.
   // Use a narrower four-tap stroke in the distance, without extending AO.
   float distant=(1.-night)*smoothstep(42.,135.,z);
   if(distant>0.&&ink>0.&&z<570.){
    vec2 r=pixel*max(1.,1./(pixel.y*1080.))*(.58+.64*ink);
    float farZ=max(max(depth(v+vec2(r.x,0.)),depth(v-vec2(r.x,0.))),
                   max(depth(v+vec2(0.,r.y)),depth(v-vec2(0.,r.y))));
    float contour=smoothstep(.035,.14,(farZ-z)/z);
    edge=mix(edge,contour,distant);
   }
   float weight=mix(1.-smoothstep(30.,mix(148.,82.,night),z),
                    .91*(1.-smoothstep(130.,570.,z)),distant);
   // Keep the chase car and driving line in focus while softening very near and distant scenery.
   float defocus=focusStrength*max(1.-smoothstep(1.4,3.8,z),.65*smoothstep(55.,190.,z));
   if(defocus>.01){
    rgb=mix(rgb,textureLod(imageMap,v,2.2*defocus).rgb,.5*defocus);
    weight*=1.-.25*defocus;
   }
   rgb=mix(rgb,vec3(.001,.0007,.003),edge*min(ink,1.)*weight);
   rgb=mix(rgb,vec3(.06,1.35,1.9),edge*max(0.,1.-surface.a/.984375));
   if(bloom>0.){
    vec3 glow=textureLod(imageMap,v,2.6).rgb*.6+textureLod(imageMap,v,4.3).rgb*.4;
    rgb+=bloom*max(glow-vec3(mix(.85,.25,night)),vec3(0.));
   }
   if(night>.5)rgb=groundMist(rgb,z);
   rgb*=exposure;
   rgb=rgb*(1.+rgb*.18)/(1.+rgb*.75);
   // Roll off bright daylight colors together so individual channels retain hue.
   float peak=max(rgb.r,max(rgb.g,rgb.b));
   rgb/=1.+(1.-night)*max(0.,peak-.62)*.31;
   rgb=mix(vec3(dot(rgb,vec3(.21,.72,.07))),rgb,1.11+.09*min(ink,1.));
   rgb*=1.-.32*dot(v-.5,v-.5);
   if(lut>0.){
    vec3 coord=(sqrt(clamp(rgb,0.,1.))*31.+.5)/32.;
    vec3 graded=texture(gradeMap,coord).rgb;
    rgb=mix(rgb,graded*graded,lut);
   }
   gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
   #include <colorspace_fragment>
  }`
 }))
 quad.frustumCulled=false
 const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
 // Draw after grading, sampling the same depth buffer as the ink pass. Sample
 // the car itself so a label can't peek over a hill while its driver is hidden.
 const tags=[],anchor=new T.Vector3()
 function clearTags(){
  for(const {mesh} of tags){
   quad.remove(mesh)
   mesh.material.uniforms.badge.value.dispose()
   mesh.material.dispose()
  }
  tags.length=0
 }
 function addTag(id,name,type){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  const font='22px Race, sans-serif'
  ctx.font=font
  const width=Math.ceil(Math.min(238,ctx.measureText(name).width))+44
  canvas.width=width*2;canvas.height=96
  ctx.scale(2,2)
  function plate(color,points){
   ctx.fillStyle=color;ctx.beginPath()
   for(const [x,y] of points)ctx.lineTo(x,y)
   ctx.closePath();ctx.fill()
  }
  const w=width,m=w/2
  plate('#070712',[[9,4],[w,0],[w-8,32],[m+9,35],[m,47],[m-8,35],[0,38],[8,31],[2,31]])
  plate('#fff43b',[[5,34],[w-6,29],[w-9,32],[m+6,34],[m,43],[m-5,34]])
  plate('#fff43b',[[12,9],[17,9],[10,25],[5,25]])
  ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.translate(m+2,17);ctx.rotate(-.035);ctx.fillStyle='#fff7de'
  ctx.fillText(name,0,0,238)
  const badge=new T.CanvasTexture(canvas)
  badge.colorSpace=T.SRGBColorSpace
  const material=new T.ShaderMaterial({
   transparent:true,depthTest:false,depthWrite:false,
   uniforms:{badge:{value:badge},depthMap:uniforms.depthMap,anchor:{value:new T.Vector3()},
    size:{value:new T.Vector2()},lift:{value:0},fade:{value:1}},
   vertexShader:`
    uniform sampler2D depthMap;
    uniform vec3 anchor;
    uniform vec2 size;
    uniform float lift,fade;
    varying vec2 tex;
    varying float visibility;
    void main(){
     tex=uv;
     vec2 center=anchor.xy*.5+.5;
     float seen=0.;
     for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 at=center+vec2(float(i)*.32,float(j)*.23)*lift;
      float z=.12/(1.-.99992*textureLod(depthMap,at,0.).r);
      seen+=smoothstep(anchor.z-3.,anchor.z-1.75,z);
     }
     visibility=fade*smoothstep(.05,.8,seen/9.);
     gl_Position=vec4(anchor.xy+vec2(0.,lift)+(uv-vec2(.5,0.))*size,0.,1.);
    }`,
   fragmentShader:`
    uniform sampler2D badge;
    varying vec2 tex;
    varying float visibility;
    void main(){
     gl_FragColor=texture2D(badge,tex);
     gl_FragColor.a*=visibility;
     #include <colorspace_fragment>
    }`
  })
  const mesh=new T.Mesh(quad.geometry,material)
  mesh.frustumCulled=false;mesh.visible=false
  quad.add(mesh)
  tags.push({id,mesh,width,height:type==='bike'?2.18:type==='bellows'?2.35:2.05})
 }
 function updateTags(models,watchId){
  for(const {id,mesh,width,height} of tags){
   const model=models?.[id]
   mesh.visible=false
   if(id===watchId||!model?.visible)continue
   anchor.copy(model.position);anchor.y+=.95
   anchor.applyMatrix4(camera.matrixWorldInverse)
   const z=-anchor.z
   if(z<1||z>=85)continue
   anchor.applyMatrix4(camera.projectionMatrix)
   if(Math.abs(anchor.x)>=1||Math.abs(anchor.y)>=1)continue
   const u=mesh.material.uniforms
   const scale=T.MathUtils.clamp(innerHeight/810,.84,1.35)*(.6+.52/(1+z/22))
   u.anchor.value.set(anchor.x,anchor.y,z)
   u.size.value.set(2*width*scale/innerWidth,96*scale/innerHeight)
   u.lift.value=(height-.95)*camera.projectionMatrix.elements[5]/z+.012
   u.fade.value=(1-T.MathUtils.smoothstep(z,46,85))*(1-T.MathUtils.smoothstep(Math.abs(anchor.x),.88,1))
   mesh.visible=true
  }
 }
 let level=0,lastRatio=0
 const warmed=new Map()
 let pending=false
 function prepare(){
  const signature=scene.children.filter(m=>m.visible&&m.userData.beam).map(m=>m.id).join(',')
  const key=uniforms.night.value+':'+level+':'+signature
  if(!warmed.has(key)){
   const hidden=[]
   function visit(o){
    if(o.isLight||(!o.visible&&o.isGroup&&o.parent===scene))return
    if(!o.visible){hidden.push(o);o.visible=true}
    for(const child of o.children)visit(child)
   }
   visit(scene)
   let ready
   try{
    ready=Promise.all([renderer.compileAsync(scene,camera),renderer.compileAsync(quad,screen)])
   }finally{
    for(const o of hidden)o.visible=false
   }
   const state={ready:false}
   warmed.set(key,state)
   ready.catch(error=>console.warn('Shader preparation failed',error)).finally(()=>{state.ready=true})
  }
  pending=!warmed.get(key).ready
  return !pending
 }
 function course(dark){
  uniforms.gradeMap.value=grades[+dark]
  daylight.value=dark?0:1
  uniforms.night.value=+dark
  key.copy(sun.position).normalize().multiplyScalar(70)
  right.crossVectors(camera.up,key).normalize();up.crossVectors(key,right).normalize()
  scene.environment=skies[+dark]??=environment(renderer,dark)
 }
 function draw(p,f,models,focusStrength,watchId){
  const q=settings.quality
  if(level!==q){
   level=q
   const size=[0,1024,2048,3072][q]
   sun.shadow.map?.dispose();sun.shadow.map=null
   sun.shadow.mapSize.set(size,size)
  }
  // Bound HDR, depth and post-processing bandwidth on large displays.
  // The HTML HUD stays at the browser's native resolution.
  const budget=[0,1920*1080,2560*1440,3072*1728][q]
  const ratio=settings.nativeResolution?devicePixelRatio:
   Math.min(devicePixelRatio,[0,1,1.35,1.75][q],Math.sqrt(budget/(innerWidth*innerHeight)))
  if(lastRatio!==ratio){
   renderer.setPixelRatio(ratio)
   lastRatio=ratio
  }
  const w=renderer.domElement.width,h=renderer.domElement.height
  target.setSize(w,h);uniforms.pixel.value.set(1/w,1/h)
  uniforms.focusStrength.value=focusStrength
  for(const name in settings)uniforms[name].value=settings[name]
  finishScale.value=settings.roughness
  sun.shadow.intensity=settings.shadows
  sun.target.position.copy(p).addScaledVector(f,8)
  // Lock the light projection to shadow texels to reduce shimmer in motion.
  const texel=46/sun.shadow.mapSize.x
  for(const axis of [right,up]){
   const offset=sun.target.position.dot(axis)
   sun.target.position.addScaledVector(axis,Math.round(offset/texel)*texel-offset)
  }
  sun.position.copy(sun.target.position).add(key)
  scene.environmentIntensity=settings.reflections*(uniforms.night.value?.42:.31)
  renderer.setRenderTarget(target)
  if(!prepare()){renderer.setRenderTarget(null);return}
  renderer.render(scene,camera)
  updateTags(models,watchId)
  renderer.setRenderTarget(null);renderer.render(quad,screen)
 }
 function mist(field,clock,models){
  uniforms.fogField.value=field
  uniforms.fogClock.value=clock
  for(let i=0;i<lamps.length;i++){
   const beam=models[i]?.userData.beam
   if(!beam?.visible||!beam.intensity){axes[i].set(0,0,0);continue}
   beam.getWorldPosition(lamps[i])
   beam.target.getWorldPosition(axes[i]).sub(lamps[i]).normalize()
  }
 }
 return {settings,course,draw,mist,clearTags,addTag,get preparing(){return pending}}
}
