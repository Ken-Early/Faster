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

export function graphics(renderer,scene,camera,sun){
 const settings={quality:2,nativeResolution:0,exposure:1,reflections:1,shadows:.85,bloom:.38,occlusion:.6,ink:1.1,roughness:1}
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
 const uniforms={imageMap:{value:target.texture},depthMap:{value:target.depthTexture},pixel:{value:new T.Vector2()},
  night:{value:0},...Object.fromEntries(Object.entries(settings).map(([k,value])=>[k,{value}]))}
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthTest:false,depthWrite:false,uniforms,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  uniform sampler2D imageMap,depthMap;
  uniform float exposure,bloom,occlusion,ink,night,quality;
  uniform vec2 pixel;
  varying vec2 v;
  float depth(vec2 p){return .12/(1.-.99992*texture2D(depthMap,p).r);}
  void main(){
   vec3 rgb=texture2D(imageMap,v).rgb;
   float z=depth(v),edge=0.,ao=0.;
   if(z<180.&&(ink>0.||occlusion>0.)){
    for(int i=0;i<8;i++){
     float a=float(i)*.785398;
     vec2 d=vec2(cos(a),sin(a))*pixel;
     if(ink>0.){
      float gap=depth(v+d*(.75+ink)*max(1.,1./(pixel.y*1350.)))-z;
      edge=max(edge,smoothstep(.022,.105,gap/z));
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
    rgb*=1.-(dots*.31+hatch*.16*(1.-lit))*shade*strength*(1.-smoothstep(20.,64.,z));
    rgb=mix(rgb,vec3(.001,.0007,.003),edge*min(ink,1.)*(1.-smoothstep(30.,mix(148.,82.,night),z)));
   }
   if(bloom>0.){
    vec3 glow=textureLod(imageMap,v,2.6).rgb*.6+textureLod(imageMap,v,4.3).rgb*.4;
    rgb+=bloom*max(glow-vec3(mix(.85,.25,night)),vec3(0.));
   }
   rgb*=exposure;
   rgb=rgb*(1.+rgb*.18)/(1.+rgb*.75);
   rgb=mix(vec3(dot(rgb,vec3(.21,.72,.07))),rgb,1.11+.09*min(ink,1.));
   rgb*=1.-.32*dot(v-.5,v-.5);
   gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
   #include <colorspace_fragment>
  }`
 }))
 quad.frustumCulled=false
 const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
 let level=0,lastRatio=0
 const warmed=new Set()
 // Submit an actual draw for first-use materials and textures before the race.
 // A tiny scissor avoids shading the full screen or displaying hidden effects.
 function prepare(){
  const key=uniforms.night.value+':'+level+':'+scene.children.filter(m=>m.visible&&m.userData.beam).length
  if(warmed.has(key))return
  const restore=[]
  function visit(o){
   if(o.isLight||(!o.visible&&o.isGroup&&o.parent===scene))return
   if(o.isMesh||o.isSprite||o.isLine){
    restore.push([o,o.visible,o.frustumCulled,o.count])
    o.visible=true;o.frustumCulled=false
    if(o.isInstancedMesh&&!o.count)o.count=1
   }
   for(const child of o.children)visit(child)
  }
  visit(scene)
  renderer.setScissor(0,0,4,4);renderer.setScissorTest(true)
  try{renderer.render(scene,camera);warmed.add(key)}
  finally{
   renderer.setScissorTest(false)
   for(const [o,visible,culled,count] of restore){
    o.visible=visible;o.frustumCulled=culled
    if(o.isInstancedMesh)o.count=count
   }
  }
 }
 function course(dark){
  daylight.value=dark?0:1
  uniforms.night.value=+dark
  key.copy(sun.position).normalize().multiplyScalar(70)
  right.crossVectors(camera.up,key).normalize();up.crossVectors(key,right).normalize()
  scene.environment=skies[+dark]??=environment(renderer,dark)
 }
 function draw(p,f){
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
  renderer.setRenderTarget(target);prepare();renderer.render(scene,camera)
  renderer.setRenderTarget(null);renderer.render(quad,screen)
 }
 return {settings,course,draw}
}
