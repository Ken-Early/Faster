import {graphics} from './lighting.js'
import {makeRoadLife} from './roadlife.js'
import {buildForest} from './forest.js'
import {advanceMetres,trackGap,trackMetres,hazards,skeletons,inReturnDip,forest,selectForest,tune,ground,raceScore,compareResults,badgePoints,checkpointPenalty,seaLevel,slipstreamCharging,pendingDriftTurbo,forestBank} from './sim.js'
import * as T from 'three'
import {makeVehicle} from './vehicles.js'
import {scenery} from './scenery.js'
import {buildTrack} from './track.js'
import {create,shuffledStartGrid,tick,step,wrap,pose,lane,bearing,delta,clamp,L,maxVehicleDamage,damageSpeedPenalty} from './sim.js'
import {Sound} from './audio.js'
import {makeSuspension} from './suspension.js'

const $=id=>document.getElementById(id), canvas=$('game')
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.12,1500)
scene.background=new T.Color(0x93dafa)
scene.fog=new T.Fog(0xb7e7f9,145,570)
const sun=new T.DirectionalLight(0xffedca,2.05)
sun.position.set(-95,138,208)
const skyLight=new T.HemisphereLight(0xfffaff,0xb2aac3,1.8)
scene.add(sun,skyLight)
const lighting=graphics(renderer,scene,camera,sun)
const harbor=new T.Group(),woods=new T.Group()
scene.add(harbor,woods)
const ambient=scenery(harbor,{})
await document.fonts.load('30px Race')
const life=makeRoadLife(scene),options=['spindle','bellows','bike','miata']
const track=buildTrack(harbor),sound=new Sound()
let night,forestBadges
const courseName=()=>forest?'Hollow Pines':'Breakwater Works'
const vehicleChoices=[...options,'random']
const randomVehicle=()=>options[Math.floor(Math.random()*options.length)]
let vehicleChoice='random',courseChosen=false,previewForest=false
try{
 const saved=localStorage.getItem('faster.vehicleChoice')
 if(vehicleChoices.includes(saved))vehicleChoice=saved
 previewForest=localStorage.getItem('faster.course')==='pines'
}catch{}
function saveVehicle(){
 try{localStorage.setItem('faster.vehicleChoice',vehicleChoice)}catch{}
}
function pickCourse(useForest){
 courseChosen=true
 try{localStorage.setItem('faster.course',useForest?'pines':'port')}catch{}
 chooseCourse(useForest)
}
function chooseCourse(useForest){
 selectForest(useForest)
 if(forest&&!night){night=buildForest(woods);forestBadges=buildTrack(woods,true)}
 harbor.visible=!forest;woods.visible=forest
 scene.background.setHex(forest?0x07091a:0x93dafa)
 scene.fog=forest?new T.FogExp2(0x1c2339,.021):new T.Fog(0xb7e7f9,145,570)
 if(forest){
  // Low moonlight rakes across trunks and leaves the road to the headlights.
  sun.position.set(200,55,-24)
  sun.color.setHex(0x93baff);sun.intensity=.86
  skyLight.color.setHex(0x879ad9);skyLight.groundColor.setHex(0x423055);skyLight.intensity=.48
 }else{
  sun.position.set(-95,138,208)
  sun.color.setHex(0xffedca);sun.intensity=3.65
  skyLight.color.setHex(0xf2f6ff);skyLight.groundColor.setHex(0x9895b1);skyLight.intensity=.65
 }
 lighting.course(forest)
 $('pines').classList.toggle('active',courseChosen&&forest)
 $('port').classList.toggle('active',courseChosen&&!forest)
 dock()
}
$('pines').onclick=()=>pickCourse(true)
$('port').onclick=()=>pickCourse(false)
// Bundle long pen strokes around the chase camera's vanishing point.
const streaks=Array.from({length:48},(_,i)=>{
 const side=i%2?1:-1,x=50+side*(i%6<2?15+i*13%34:52)
 const y=i%4<2?-3:103,k=.13+(i*17%23)/100
 const endX=x+(50-x)*k,endY=y+(42-y)*k
 return `<path d="M${x} ${y}l1.1 0L${endX} ${endY}Z M${x-1} ${y}l.32 0L${endX-1.8} ${endY}Z"/>`
}).join('')
const keys=new Set(), vehicles=new Map(), suspensions=new Map()
let mode='dock',ranked=false,types=[vehicleChoice==='random'?randomVehicle():vehicleChoice],cars,models,time=0,clock=0,last=0,acc=0,previousCount=0
const colors=[0xff6308,0xff3376,0x3ed7ff,0xf5eeee]
const resetDropDuration=.22
function model(id,type){
 const key=id+type
 if(!vehicles.has(key)){
 const m=makeVehicle(type,type==='miata'?[0xff68ae,0xc18aff][id]:id===0&&type==='bellows'?0xd4ed17:colors[id])
 const plume=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xe5fcff}),42)
 plume.frustumCulled=false;m.add(plume);m.userData.plume=plume
 vehicles.set(key,m);scene.add(m)
 }
 const m=vehicles.get(key);m.visible=true;return m
}
function setup(grid=types,soloOptions){
 lighting.clearTags()
 sound.clearRivals()
 life.clear();night?.clear();suspensions.clear();track.resetArrowPosts()
 cars=create(grid,soloOptions).slice(0,racing?grid.length:4)
 vehicles.forEach(m=>m.visible=false)
 models=cars.map(c=>model(c.id,c.type))
}
function dock(){
 resetDebugView()
 mode='dock';setup()
 $('exit').textContent='Back to dock'
 $('menu').hidden=false;$('hud').hidden=$('panel').hidden=true;$('count').textContent=''
 document.body.className=''
 $('solo').classList.toggle('active',!ranked);$('online').classList.toggle('active',ranked)
 $('vehicle-picker').hidden=!courseChosen
 $('start').hidden=!courseChosen
 for(const t of vehicleChoices)$(t).classList.toggle('active',vehicleChoice===t)
 $('spec').textContent=vehicleChoice==='random'?'A vehicle is drawn when you start or join a race.':types[0]==='miata'?'Miata · Top down, rear drive, quick into corners.':types[0]==='spindle'?'Turbine trike · Fast on pavement, precise in turns.':types[0]==='bike'?'Motorcycle · Quick, narrow and light in a collision.':'Rescue hovercraft · Fast on water, wide drifting turns.'
 $('identity').hidden=!ranked||!courseChosen
 $('menu').classList.toggle('ranked',ranked)
 $('start').textContent=ranked?'Find match':'Race now'
 $('keys').innerHTML='WASD or arrows · Space brake + drift · Shift boost<br>R recover · Esc pause · L release mouse'
 if(ranked)connect()
}
function begin(){
 if(!courseChosen){$('playNow').click();return}
 if(ranked){if(mode==='results')dock();join();return}
 launch([vehicleChoice==='random'?randomVehicle():vehicleChoice])
}
function launch(grid,startGrid){
 resetDebugView()
 clearPad()
 sound.unlock();setup(grid,racing?undefined:options);mode='grid';time=-3;previousCount=0;acc=0
 if(!racing)startGrid=shuffledStartGrid(cars.length,true)
 if(startGrid)cars.forEach((c,i)=>Object.assign(c,startGrid[i]))
 $('menu').hidden=$('panel').hidden=true;$('hud').hidden=false;document.body.className='playing'
 captureOnDrive=true
 captureMouse()
 $('hud').className='hud'
 $('hud').innerHTML=cars.slice(0,1).map(()=>'<div class="view"><div class="stamp rank"></div><div class="stamp lap"></div><div class="stamp speed"></div><div class="stamp power"></div><div class="meter"><i></i></div><div class="notice"></div><svg class="streaks" viewBox="0 0 100 100" preserveAspectRatio="none">'+streaks+'</svg><div class="saved"></div><div class="reward" hidden><span>+'+badgePoints+' PTS</span><span class="repair" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.7 4.7a7 7 0 0 1-8.8 9.4l-7.3 7.3a2.8 2.8 0 0 1-4-4l7.3-7.3A7 7 0 0 1 18.3 1l-4.5 4.5.8 3 3 .8z"/><circle cx="3.7" cy="19.3" r="1.1" fill="#56ffcf"/></svg>REPAIR</span></div><div class="reset-toast">Reset!</div><div id="opponents"></div><div class="checkpoint-alert" role="status" hidden><strong>Checkpoint missed</strong><span>Stay on track · −'+checkpointPenalty+' pts</span></div></div>').join('')
 const meter=$('hud').querySelector('.meter')
 meter.insertAdjacentHTML('beforeend',[20,40,60,80].map(n=>`<span style="bottom:${n}%"></span>`).join('')+'<em></em><div class="drift-preview" aria-hidden="true" hidden></div>')
 meter.parentElement.insertAdjacentHTML('beforeend','<div class="slipstream" hidden><strong>Slipstream</strong><span>Turbo charging</span></div>')
 meter.parentElement.insertAdjacentHTML('beforeend','<div class="damage-alert" role="status" hidden><strong>Damage penalty</strong><span></span></div>')
 meter.parentElement.insertAdjacentHTML('beforeend','<div class="return-alert" role="status" hidden><kbd>R</kbd> TO RETURN</div>')
}
function pause(){
 if(racing){showLeave();return}
 if(mode==='paused'){mode=time<0?'grid':'race';$('panel').hidden=true;document.body.className='playing';return}
 if(mode!=='race'&&mode!=='grid')return
 mode='paused';keys.clear();document.body.className='';$('count').textContent=''
 $('heading').textContent='PAUSED';$('scores').innerHTML='<div class="info">'+(forest?'Hollow Pines · 3 laps<br>Follow the green markers and boost through the mud.<br>Full damage knocks out your headlights.<br>':'Following tide on laps 1 and 3. Opposing current on lap 2.<br>')+'Tap Space (drift) at takeoff for +25% turbo.<br>Gold stars · +150 points and one repair. Missed checkpoints · −100 points.</div>'
 $('again').textContent='Resume';$('panel').hidden=false
}
function results(){
 mode='results';document.body.className='';$('panel').hidden=false;$('hud').hidden=true
 const order=[...cars].sort(compareResults)
 $('heading').textContent=order[0].id===seat?'VICTORY':'FINISH'
 const racerLabel=c=>c.id===seat?'YOU':c.human?'P'+(c.id+1):'CPU · '+c.type.toUpperCase()
 showFinishRows(order,racerLabel)
 for(const c of cars.filter(racer=>racer.human&&racer.splits.length)){
  const splits=document.createElement('div')
  splits.className='info'
  splits.textContent=racerLabel(c)+' · '+c.splits.map(s=>s.route+' '+s.time.toFixed(1)+'s').join(' / ')
  $('scores').append(splits)
 }
 $('again').textContent='Race again'
}
function showFinishRows(order,racerName){
 const scores=$('scores')
 scores.replaceChildren()
 function row(values,style){
  const line=document.createElement('p')
  line.className='finish-row '+style
  for(const value of values){
   const cell=document.createElement('span')
   cell.textContent=value
   line.append(cell)
  }
  scores.append(line)
 }
 row(['Racer','Time','Score'],'finish-labels')
 order.forEach((c,index)=>row([
  (index+1)+'  '+racerName(c),
  c.left?'OUT':c.finish?format(c.finish):'DNF',
  raceScore(c).toLocaleString()
 ],c.id===seat?'you':''))
}
function format(n){return Math.floor(n/60)+':'+(n%60).toFixed(2).padStart(5,'0')}
function toggleSound(){sound.unlock();sound.mute(!sound.muted);$('sound').textContent=(sound.muted?'Sound off':'Sound on')+'   [N]'}
$('sound').onclick=toggleSound
for(const gesture of ['click','keydown']){
 addEventListener(gesture,()=>sound.unlock(),{once:true})
}
function labelMusic(){$('music').textContent=(sound.musicOff?'Music off':'Music on')+'   [M]'}
labelMusic()
const musicSlider=$('music-volume')
try{
 const saved=localStorage.getItem('faster.musicVolume')
 if(saved!==null&&Number.isFinite(Number(saved)))musicSlider.value=saved
}catch{}
function updateMusicVolume(){
 sound.musicVolume=musicSlider.valueAsNumber/100
}
musicSlider.oninput=()=>{
 updateMusicVolume()
 try{localStorage.setItem('faster.musicVolume',musicSlider.value)}catch{}
}
updateMusicVolume()
$('music').onclick=()=>{
 sound.unlock()
 sound.musicOff=!sound.musicOff
 labelMusic()
}
for(const id of ['solo','online',...vehicleChoices])$(id).onclick=()=>{
 sound.unlock();sound.cue('select')
 if(id==='solo'||id==='online'){
  ranked=id==='online'
  if(!ranked)disconnect()
 }else{
  if(!courseChosen)return
  vehicleChoice=id
  types[0]=id==='random'?randomVehicle():id
  saveVehicle()
 }
 dock()
}
$('playNow').onclick=()=>{
 sound.unlock();sound.cue('select')
 $('menu').classList.remove('welcome')
 pickCourse(forest)
}
$('start').onclick=begin
$('exit').onclick=()=>{if(racing){send({kind:'leave'});disconnect();racing=false;seat=0;ranked=false}dock()}
$('again').onclick=()=>racing?showLeave():mode==='paused'?pause():begin()
addEventListener('keydown',e=>{
 const watchStep=watchId===null?0:({KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1}[e.code]||0)
 if(!watchBar.hidden&&debug.hidden&&$('panel').hidden&&
    (e.code==='KeyT'||watchStep||(watchId!==null&&e.code==='Escape'))){
  e.preventDefault()
  if(!e.repeat){
   if(watchStep)cycleWatch(watchStep)
   else toggleWatch()
  }
  return
 }
 if(e.code==='F6'&&!ranked&&!racing){
  e.preventDefault()
  if(!e.repeat)setFreelook(!freeCamera.active)
  return
 }
 if(e.code==='F7'&&!ranked&&!racing){
  e.preventDefault()
  if(!e.repeat)toggleFramePause()
  return
 }
 if(mode==='dock'&&!courseChosen&&debug.hidden&&e.code==='Enter'){
  e.preventDefault()
  if(!e.repeat)begin()
  return
 }
 if(e.target===$('racer')){if(e.code==='Enter'){e.preventDefault();$('racer').blur();begin()}return}
 if(e.target===musicSlider&&/^(Arrow|Home|End|Page|Enter|Space)/.test(e.code))return
 if(ranked&&(e.code==='Backquote'||e.code==='F2'))return
 if(e.target.closest('#debug')&&['Enter','Space','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.code))return
 if(e.code==='Enter'||e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
 if(e.code==='Backquote'||e.code==='F2'){e.preventDefault();if(!e.repeat)toggleTune();return}
 if(freeCamera.active&&e.code==='Escape'){e.preventDefault();setFreelook(false);return}
 keys.add(e.code);if(e.repeat)return
 if(freeCamera.active&&['Enter','KeyP'].includes(e.code))return
 if(e.code==='KeyL'){if(document.pointerLockElement)releaseMouse();else captureMouse()}
 if(e.code==='Escape'||e.code==='KeyP')pause()
 if(e.code==='KeyN')toggleSound()
 if(e.code==='KeyM')$('music').click()
 if(e.code==='Enter'){if(mode==='dock'||mode==='results')begin();else if(mode==='paused')pause()}
 if(mode==='dock'&&courseChosen&&!queued&&['ArrowRight','ArrowLeft'].includes(e.code))$(vehicleChoices[(vehicleChoices.indexOf(vehicleChoice)+vehicleChoices.length+(e.code==='ArrowRight'?1:-1))%vehicleChoices.length]).click()
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();if(!racing&&!framePaused&&!freeCamera.active&&(mode==='race'||mode==='grid'))pause()})
addEventListener('gamepaddisconnected',()=>{if(!racing&&mode==='race')pause()})
function input(pad){
 if(freeCamera.active||watchId!==null)return {gas:0,brake:0,turn:0}
 const held=(a,b)=>keys.has(a)||keys.has(b)
 const axis=pad?.axes[0]||0,btn=j=>pad?.buttons[j]?.value||0
 return {turn:Math.abs(axis)>.13?axis:Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
 gas:held('KeyW','ArrowUp')?1:btn(7),brake:held('KeyS','ArrowDown')?1:btn(6),drift:held('Space','Numpad0')||!!btn(2),boost:held('ShiftLeft','ShiftRight')||(!blockBoost&&btn(0)),reset:held('KeyR','Slash')||btn(3)}
}
function event(c,name,other,closing){
 if(name==='jump-turbo')c.jumpGlowUntil=clock+.7
 if(c.id===seat&&name==='drift-turbo'){
  const meter=$('hud').querySelector('.meter')
  if(meter){
   const burst=document.createElement('div')
   burst.className='drift-burst'
   burst.setAttribute('aria-hidden','true')
   burst.style.bottom=closing+'%'
   for(let j=0;j<8;j++){
    const spark=document.createElement('b')
    const angle=(j+.35)*Math.PI/4
    const distance=j%2?15:24
    spark.style.setProperty('--dx',Math.cos(angle)*distance+'px')
    spark.style.setProperty('--dy',Math.sin(angle)*distance+'px')
    burst.append(spark)
   }
   burst.addEventListener('animationend',()=>burst.remove(),{once:true})
   meter.append(burst)
  }
 }
 if(c.id===seat&&name==='land'&&closing!=null&&c.impact>.55){
  c.landingAt=clock
  c.landingKick=(c.impact-.55)/.45
 }
 const showDriftTurbo=name==='drift-qualified'&&clock>=(c.nextDriftNotice??0)
 if(c.id===seat&&(name==='jump-turbo'||showDriftTurbo)){
  if(showDriftTurbo){
   c.nextDriftNotice=clock+2
   sound.cue('charge')
  }else if(!c.ready)sound.cue('charge')
  const pop=document.createElement('div')
  pop.className='jump-turbo'
  pop.textContent='+Turbo'
  $('hud').querySelector('.view').append(pop)
  pop.onanimationend=()=>pop.remove()
 }
 if(c.id!==seat&&(name==='boost'||name==='hit'))sound.rivalCue(c.id,name,c.type)
 if(name==='arrow-post'){
  track.breakArrowPost(other.id,c,closing,clock)
  if(c.id===seat)sound.cue('hit')
  return
 }
 if(name==='land'&&closing>=.5)life.landingDust(c,closing)
 if(name==='bones'){
  night.scatter(c,other)
  if(c.id===seat)sound.cue('bones')
  return
 }
 if(name==='collision'){
  const across=other.d-c.d,along=trackGap(c.distance,other.distance,c.branch)
  models[c.id].userData.driverHit?.(across,along,closing)
  models[other.id].userData.driverHit?.(-across,-along,closing)
  life.collision(c,other,closing,models)
  return
 }
 if(c.id!==seat||c.finish&&name!=='finish')return
 if(name==='reset'){
  c.landingKick=0
  c.resetDropUntil=clock+resetDropDuration
  c.cameraY=undefined
  const notice=$('hud').querySelector('.reset-toast')
  if(notice){
   notice.getAnimations().forEach(animation=>animation.cancel())
   notice.animate([{opacity:1},{opacity:0}],{duration:230,iterations:3,easing:'steps(1, end)'})
  }
 }
 const text={ready:'TURBO READY!',hit:'IMPACT',lap:'LAP '+c.lap,fork:c.branch==='road'?'SEAWALL':c.flow>0?'CHANNEL  + FLOW':'CHANNEL  − FLOW'}[name]
 if(name==='badge'){
  c.badgeAt=time
  c.badgeRepaired=closing>0
  sound.cue('badge')
  const sparkle=document.createElement('div')
  sparkle.className='badge-sparkle'
  sparkle.setAttribute('aria-hidden','true')
  for(let j=0;j<10;j++){
   const star=document.createElement('b')
   const angle=(j+.35)*Math.PI/5
   const radius=j%2?1.1:1.7
   star.style.setProperty('--dx',Math.cos(angle)*radius+'em')
   star.style.setProperty('--dy',Math.sin(angle)*radius+'em')
   star.style.setProperty('--delay',(j%3)*35+'ms')
   sparkle.append(star)
  }
  sparkle.addEventListener('animationend',()=>sparkle.remove(),{once:true})
  $('hud').querySelector('.view').append(sparkle)
 }else if(name==='penalty'){
  c.checkpointAlertUntil=clock+2.4
  sound.cue('penalty')
 }else if(text){c.message=text;c.until=time+1.15}
 if(['land','ready','boost','hit','lap','finish'].includes(name))sound.cue(name,name==='land'?c.impact:1,c.type)
}
function label(el,text){
 if(el.textContent!==text)el.textContent=text
}
function hud(c){
 const v=$('hud').children[0].children,s=wrap(c.distance)
 v[11].hidden=!(clock<c.checkpointAlertUntil)
 if(v[0].place!==c.place){v[0].place=c.place;v[0].innerHTML='<b>'+c.place+'</b>/'+cars.length}
 if(v[1].lap!==c.lap){v[1].lap=c.lap;v[1].innerHTML='LAP <b>'+c.lap+'</b>/3'}
 const speed=Math.round(Math.abs(c.v)*3.6)
 if(v[2].speed!==speed){v[2].speed=speed;v[2].innerHTML='<b>'+speed+'</b> <small>KM/H</small>'}
 label(v[3],c.ready?(usingPad?'READY [A]':'READY [SHIFT]'):Math.floor(c.turbo)+'%')
 v[3].dataset.ready=String(c.ready)
 const slipstream=c.draftFade>0
 v[12].hidden=!slipstream
 v[12].style.opacity=c.draftFade
 const damageAlert=v[13]
 const gripLost=c.gripLossTicks>0
 if(c.damage>(damageAlert.previousDamage??0)){
  damageAlert.expires=clock+2.4
 }
 damageAlert.previousDamage=c.damage
 damageAlert.dataset.gripLost=String(gripLost)
 label(damageAlert.firstElementChild,gripLost?'FULL DAMAGE':'Damage penalty')
 label(damageAlert.lastElementChild,gripLost?'GRIP SEVERELY REDUCED':'−'+(100*damageSpeedPenalty(c.damage)).toFixed(1)+'% top speed')
 damageAlert.hidden=!!c.finish||(!gripLost&&!(clock<damageAlert.expires))
 label(v[7],(c.points-c.penalty).toLocaleString()+' PTS')
 const progress=(time-c.badgeAt)/1.2
 v[8].hidden=!(progress>=0&&progress<1)
 if(!v[8].hidden){
  const repair=v[8].lastElementChild
  repair.hidden=!c.badgeRepaired
  const fly=clamp((progress-.72)/.28,0,1)**2
  const pop=Math.sin(Math.min(1,progress*6)*Math.PI)
  v[8].style.opacity=1-fly
  v[8].style.transform='translateY('+(-fly*.65)+'em) skew(-8deg) rotate(-2deg) scale('+(1+.1*pop-.2*fly)+')'
  if(c.badgeRepaired){
   const reveal=clamp((progress-.08)/.13,0,1)
   repair.style.opacity=reveal
   repair.style.transform='translateY('+((reveal-1)*65)+'%)'
  }
 }
 v[4].firstChild.style.height=c.turbo+'%'
 const preview=v[4].querySelector('.drift-preview')
 const pending=pendingDriftTurbo(c)
 preview.hidden=pending<=0
 preview.style.bottom=c.turbo+'%'
 preview.style.height=pending+'%'
 v[4].dataset.drafting=String(slipstream)
 v[4].dataset.ready=String(c.ready)
 for(let j=1;j<=4;j++)v[4].children[j].classList.toggle('charged',c.turbo>=20*j)
 const drift=c.drifting?'DRIFT':''
 const jump=c.jumpLabel?'AIR '+Math.floor(c.jumpMeters)+' M':''
 if(v[4].dataset.bonus!==(jump||drift))v[4].dataset.bonus=jump||drift
 const rush=clamp((c.v-20)/27,0,1)
 v[6].style.opacity=Math.max(rush*.68,Math.min(.95,c.pulse*4))
 v[6].style.fill=forest?'#b4cbff':'#07050c'
 const deep=c.offRoad&&c.wet&&!forest&&seaLevel-ground(s,lane(s,c.branch)+c.d).height>.75
 const terrainLabel=deep?'DEEP WATER':c.wet?'SHALLOWS':'OFF TRACK'
 const forestWater=s>=forestBank.poolStart&&s<=forestBank.poolEnd?'SHALLOW FORD':'BLACKWATER CREEK'
 label(v[5],c.offRoad?terrainLabel:c.finish?'FINISH  '+format(c.finish):!forest&&s>220&&s<340?'← ROAD   /   WATER '+(c.flow>0?'+ FLOW':'− FLOW')+' →':time<c.until?c.message:time<0?courseName().toUpperCase():forest?(c.wet?forestWater:c.dirt?'LOOSE DIRT':''):c.wet?(inReturnDip(s)?'SHALLOWS':c.flow>0?'WITH CURRENT':'AGAINST CURRENT'):'')
 const returnAlert=v[14]
 label(returnAlert.firstElementChild,usingPad?'Y':'R')
 returnAlert.hidden=!(c.offRoadTicks*step>=3)
 if(forest&&c.trail&&!c.finish&&!c.offRoad)v[5].textContent=c.trailPower?'SHORTCUT  //  POWERED':c.ready?'SHORTCUT  //  SHIFT TO BOOST':'DEEP MUD  //  BOOST NEEDED'
}
const obj=new T.Object3D()
function updateModel(c,dt){
 const m=models[c.id],s=wrap(c.distance),b=c.branch,d=lane(s,b)+c.d
 const dropProgress=clamp(1-((c.resetDropUntil??0)-clock)/resetDropDuration,0,1)
 const dropHeight=1.15*(1-dropProgress**2)
 const p=pose(s,d,b),q=pose(s+1,lane(s+1,b)+c.d,b)
 const a=bearing(s,b)
 if(!suspensions.has(c.id))suspensions.set(c.id,makeSuspension(c.type))
 const ride=suspensions.get(c.id)(c,dt)
 if(![ride.y,ride.pitch,ride.roll].every(Number.isFinite)){
  suspensions.delete(c.id)
  Object.assign(ride,{y:p.y,pitch:0,roll:0,travel:[0,0,0,0]})
  console.error('Invalid suspension sample for racer',c.id)
 }
 m.position.set(p.x,ride.y+.045+dropHeight,p.z)
 m.userData.resetDropHeight=dropHeight
 m.rotation.set(ride.pitch,-a-c.yaw-Math.PI/2,ride.roll,'YXZ')
 m.userData.update(dt,c.v,c.steer,c.pulse>0,clock,ride.travel,c.frontAngle,c.power,c.fanBias,c.air)
 m.userData.updateDriver?.(c,cars,dt,clock,ride.travel,mode==='race'&&time>1)
 m.userData.setLights(forest,c.braking,c.damage>=maxVehicleDamage)
 m.userData.beam.castShadow=forest&&c.id===seat&&lighting.settings.quality>1
 life.damage(m,c,dt,ride.travel,clock)
 const strength=Math.max(c.drift,c.skid*2)
 const plume=m.userData.plume
 const onSand=!forest&&!c.wet&&ground(s,d).sand
 m.userData.loose=forest?c.dirt:onSand
 plume.visible=!c.air&&!onSand&&(c.wet||strength>0)&&Math.abs(c.v)>3
 plume.count=2*Math.ceil(c.wet?12+9*strength:3+18*strength)
 plume.material.color.setHex(c.wet?0xe5fcff:0xd8cbbb)
 if(c.wet)plume.material.color.multiplyScalar(forest?.52:1.85)
 if(plume.visible){
 for(let j=0;j<plume.count;j++){
 const t=(clock*2+j*.317)%1,k=j%2?1:-1
 if(c.wet){
  // Two curling fans of foam, with fine flecks above the main wake.
  const speed=clamp(c.v/42,0,1),arc=4*t*(1-t),spray=j%3===0
  const breadth=(.26+speed*.65)*(1+strength*.28)
  obj.position.set(k*(.92+t*breadth*(1+j%5*.12))-c.slide*t*.08,
   (forest?0:Math.max(0,seaLevel-m.position.y))+.08+arc*(spray?.60:.21)*speed*(.7+j%7*.12),.82+t*2.4)
  const size=(spray?.044:.087)*(.5+speed)*(1-t)
  obj.scale.set(size,size*.78,size*(spray?1.45:2.1))
  obj.rotation.set((2*t-1)*.45,k*.37,k*.26)
  obj.updateMatrix();plume.setMatrixAt(j,obj.matrix)
  continue
 }
 obj.position.set(k*(1+t*(1+j%4*.3))-c.slide*t*.115,.08+t*.7+Math.sin(t*Math.PI)*(.22+j%6*.085),1.25+t*5-t*3*(1-strength))
 obj.scale.setScalar((.08+t*.36)*(.32+.85*strength))
 obj.rotation.set(0,k*.37,0);obj.updateMatrix();plume.setMatrixAt(j,obj.matrix)
 obj.scale.set(.18*(1-t),.1,.28+t*.45);if(c.wet&&c.drifting){obj.position.x+=k*t*1.6*strength;obj.position.y+=t*.9*strength;obj.scale.multiplyScalar(1+.7*strength)}if(!c.wet){obj.position.z-=t*3*(1-strength);obj.position.x-=c.slide*t*.115;obj.scale.setScalar((.08+t*.36)*(.32+.85*strength))};obj.rotation.y=k*.37;obj.updateMatrix();plume.setMatrixAt(j,obj.matrix)
 }plume.instanceMatrix.needsUpdate=true
 }
}
const cameraOpponent=new T.Vector3(),cameraPlayer=new T.Vector3(),behindPlayer=new T.Vector3()
function fadeCameraObstructions(player,forward,dt,preview){
 const active=!preview&&['grid','race','paused','results'].includes(mode)
 camera.updateMatrixWorld()
 cameraPlayer.copy(player.position).applyMatrix4(camera.matrixWorldInverse)
 for(const car of cars){
  const model=models[car.id]
  let target=1
  if(active&&model!==player&&model.visible){
   behindPlayer.subVectors(model.position,player.position)
   cameraOpponent.copy(model.position)
   cameraOpponent.y+=.65
   cameraOpponent.applyMatrix4(camera.matrixWorldInverse)
   const depth=-cameraOpponent.z
   const radius=car.type==='bellows'?1.5:car.type==='bike'?.95:1.3
   if(behindPlayer.dot(forward)<-.25&&depth+radius>.1&&depth< -cameraPlayer.z+.25){
    const distance=Math.max(.65,depth)
    // Measure the part of the screen covered by a close rival around the
    // center of the chase view. Near-plane intersections fade early.
    const halfHeight=distance*Math.tan(camera.fov*Math.PI/360)
    const halfWidth=halfHeight*camera.aspect
    const x=Math.abs(cameraOpponent.x/halfWidth)
    const y=Math.abs(cameraOpponent.y/halfHeight+.32)
    const overlapX=clamp(.69+radius/halfWidth-x,0,1.38)
    const overlapY=clamp(.66+radius/halfHeight-y,0,1.32)
    const coverage=overlapX*overlapY/(1.38*1.32)
    target=1-.79*T.MathUtils.smoothstep(coverage,.16,.58)
   }
  }
  const previous=model.userData.cameraOpacity??1
  const next=active?target+(previous-target)*Math.exp(-Math.max(dt,0)*(target<previous?23:8)):1
  model.userData.cameraOpacity=Math.abs(next-target)<.005?target:next
  model.userData.setCameraOpacity(model.userData.cameraOpacity)
 }
}
function render(c,dt,viewDt=dt){
 const w=innerWidth,h=innerHeight,y=0
 const m=models[c.id],p=m.position.clone(),a=bearing(c.distance,c.branch)
 p.y-=m.userData.resetDropHeight
 const dest=a+c.yaw*((!racing&&tune.assist||c.finish) ? .48 : 1)
 c.cam=c.cam===undefined?dest:c.cam+delta(dest,c.cam)*(1-Math.exp(-dt*10))
 const angle=c.cam+(mode==='dock'?.57+.1*Math.sin(clock*.38):0)
 const f=new T.Vector3(Math.cos(angle),0,Math.sin(angle)),r=new T.Vector3(-f.z,0,f.x)
 sound.traffic(cars,models,c.id,f,r,mode==='race')
 const preview=mode==='dock'
 const speedRush=clamp((Math.abs(c.v)*3.6-190)/70,0,1)
 const targetRush=mode==='race'&&!c.finish?clamp(speedRush+(c.pulse>0?.7:0),0,1):0
 c.cameraRush=(c.cameraRush??0)+(targetRush-(c.cameraRush??0))*(1-Math.exp(-dt*7))
 camera.aspect=w/h;camera.fov=preview?43:59+10*c.cameraRush
 camera.updateProjectionMatrix()
 camera.position.copy(p).addScaledVector(f,preview?-7.2:-5.35+clamp((camera.aspect-1.2)*.85,0,.56)-.65*c.cameraRush)
 const heightAt=m=>{
  const at=wrap(advanceMetres(c.distance,m,c.branch))
  return pose(at,lane(at,c.branch)+c.d).y
 }
 const grade=clamp((heightAt(5)-heightAt(-5))/10,-.36,.36)
 if(!preview){
  camera.position.x+=Math.sin(clock*80)*c.hit*.44
 }
 const cameraHeight=preview?2.12:2.28+(c.type==='bike'?.2:0)-.14*c.cameraRush
 c.cameraY=c.cameraY===undefined?p.y+cameraHeight:
   c.cameraY+(p.y+cameraHeight-c.cameraY)*(1-Math.exp(-dt*13))
 camera.position.y=preview?c.cameraY:clamp(c.cameraY,p.y+cameraHeight-.35,p.y+cameraHeight+.35)+Math.cos(clock*66)*c.hit*.32
 const look=p.clone().addScaledVector(f,preview?0:8)
 if(preview)look.addScaledVector(r,-1.9)
 // Keep the rear wheel in frame when the road climbs sharply ahead.
 const climb=Math.max(0,m.rotation.x-.2)
 look.y+=preview?.95:(-.68+grade*3)-climb*3.5
 const elapsed=clock-c.landingAt
 if(!preview&&c.landingKick&&elapsed>=0&&elapsed<.38){
  const kick=c.landingKick*(1-elapsed/.38)**2
  camera.position.y-=.34*kick*Math.sin(elapsed*41)
  camera.position.addScaledVector(r,.075*kick*Math.sin(elapsed*57))
 }
 const roaming=freeCamera.active&&watchId===null
 camera.lookAt(look)
 if(forest&&!preview&&!roaming){
  const s=wrap(c.distance),eye=camera.position
  let lift=0
  if(s>=forestBank.start-10&&s<=forestBank.join+8){
   const pivot=p.y+.75
   for(let i=1;i<=10;i++){
    const t=i/10
    const floor=night.bankHeight(p.x+(eye.x-p.x)*t,p.z+(eye.z-p.z)*t)
    lift=Math.max(lift,(floor+.22-pivot)/t+pivot+.55-eye.y)
   }
  }
  // Clear rising ground immediately, then settle without bobbing over the crest.
  c.bankLift=Math.max(lift,(c.bankLift??0)*Math.exp(-viewDt*6))
  if(c.bankLift>.001){
   const back=Math.hypot(eye.x-p.x,eye.z-p.z),rise=eye.y-p.y-.75
   eye.y+=c.bankLift
   camera.rotateX(Math.atan2(rise,back)-Math.atan2(rise+c.bankLift,back))
  }
 }
 if(roaming)applyFreelook(viewDt)
 fadeCameraObstructions(m,f,dt,preview||roaming)
 const view=$('hud').firstElementChild
 if(view?.querySelector('.badge-sparkle')){
  camera.updateMatrixWorld()
  const anchor=m.position.clone()
  anchor.y+=.9
  anchor.project(camera)
  view.style.setProperty('--badge-x',clamp(50+50*anchor.x,8,92)+'%')
  view.style.setProperty('--badge-y',clamp(50-50*anchor.y,8,92)+'%')
 }
 if(forest){night.view(camera,c);lighting.mist(night.fogField,clock,models);forestBadges(clock,c)}else track(clock,c,cars)
 for(const car of cars)models[car.id].userData.setDetail(car.id===c.id?0:models[car.id].position.distanceTo(camera.position))
 lighting.draw(roaming?camera.position:p,roaming?freeCamera.forward:f,racing&&(mode==='grid'||mode==='race')?models:null,preview||roaming?0:c.cameraRush,watchId)
 if(watchId===null&&(mode==='race'||mode==='grid'))hud(c)
}
function resize(){renderer.setSize(innerWidth,innerHeight,false)}
addEventListener('resize',resize);resize();renderer.setScissorTest(false)
function driving(){
 return !freeCamera.active&&!cars[seat]?.finish&&(mode==='grid'||mode==='race')&&$('panel').hidden&&$('debug').hidden
}
const mouseCaptureEnabled=!navigator.webdriver&&!new URLSearchParams(location.search).has('test')
let captureOnDrive=false
addEventListener('keydown',e=>{
 if(captureOnDrive&&!e.repeat&&/^(Key[WASD]|Arrow)/.test(e.code))captureMouse()
})
function captureMouse(){
 if(!mouseCaptureEnabled||!driving()||document.pointerLockElement||navigator.userActivation?.isActive===false)return
 captureOnDrive=false
 try{$('game').requestPointerLock?.()?.catch(()=>{})}catch{}
}
function releaseMouse(){
 captureOnDrive=false
 if(document.pointerLockElement===$('game'))document.exitPointerLock()
}
addEventListener('click',e=>{if(!e.target.closest('button,input,aside'))captureMouse()})
addEventListener('blur',releaseMouse)
let previousButtons=[],lastDirection='',repeatAt=0,blockBoost=false,usingPad=false,padFocus,nameEdit
function clearPad(){
 if(nameEdit){$('racer').blur();nameEdit=null}
 padFocus?.classList.remove('padFocus')
 padFocus=null
}
function useKeyboard(){usingPad=false;clearPad()}
addEventListener('pointerdown',useKeyboard)
addEventListener('keydown',useKeyboard)
function pollController(now){
 const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)
 if(!pad){previousButtons=[];useKeyboard();return}
 const buttons=pad.buttons.map(b=>b.pressed)
 const pressed=i=>buttons[i]&&!previousButtons[i]
 const x=buttons[14]?-1:buttons[15]?1:Math.abs(pad.axes[0])>.55?Math.sign(pad.axes[0]):0
 const y=buttons[12]?-1:buttons[13]?1:Math.abs(pad.axes[1])>.55?Math.sign(pad.axes[1]):0
 const direction=y?'v'+y:x?'h'+x:''
 const move=direction&&(direction!==lastDirection||now>=repeatAt)
 if(move)repeatAt=now+(direction===lastDirection?125:340)
 lastDirection=direction
 const confirm=pressed(0),back=pressed(1),start=pressed(9),tuning=pressed(8),erase=pressed(2)
 if(move||buttons.some((b,i)=>b&&pressed(i)))usingPad=true
 if(pressed(10))releaseMouse()
 previousButtons=buttons
 if(!buttons[0])blockBoost=false
 if(!watchBar.hidden&&!start&&!tuning){
  if(confirm||back&&watchId!==null)toggleWatch()
  else if(move&&x&&watchId!==null)cycleWatch(x)
  return
 }
 if(nameEdit){
  const field=$('racer'),letters=' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  if(back||confirm||start||field.disabled){
   if(back||!field.value.trim())field.value=nameEdit.before
   clearPad();return
  }
  let pos=nameEdit.pos
  if(move&&x)pos+=x
  pos=Math.max(0,Math.min(17,field.value.length,pos))
  if(move&&y){
   const n=Math.max(0,letters.indexOf(field.value[pos]||' '))
   field.value=field.value.slice(0,pos)+letters[(n-y+letters.length)%letters.length]+field.value.slice(pos+1)
  }
  if(erase){
   pos=Math.max(0,Math.min(pos,field.value.length-1))
   field.value=field.value.slice(0,pos)+field.value.slice(pos+1)
  }
  field.setSelectionRange(pos,pos+1);nameEdit.pos=pos
  return
 }
 if(tuning&&!ranked)toggleTune()
 else if(!debug.hidden&&(back||start))toggleTune()
 else if(start||back&&!$('panel').hidden){
  if(mode==='results'&&back)$('exit').click()
  else if(mode==='dock'||mode==='results')begin()
  else pause()
 }else if(back&&mode==='dock'&&ranked)$(queued?'start':'solo').click()
 else if(!driving()&&usingPad){
  const rows=!debug.hidden?[$('closeTune'),$('freelook'),$('freezeFrame'),$('tuneTabs'),...debug.querySelectorAll('.setting'),$('defaults')]:
   !$('panel').hidden?[$('again'),$('exit'),$('sound'),$('music'),musicSlider,$('tweak')]:
   [$('playNow'),...$('menu').querySelectorAll('.row'),$('identity'),$('start'),$('sound'),$('music'),musicSlider,$('tweak')]
  const visible=rows.map(row=>[...(row.matches('button,input')?[row]:row.querySelectorAll('button,input'))]
   .filter(el=>!el.disabled&&el.getClientRects().length)).filter(row=>row.length)
  let i=visible.findIndex(row=>row.includes(padFocus))
  if(i<0)i=0
  let row=visible[i],j=Math.max(0,row.indexOf(padFocus))
  if(move&&y){
   row=visible[(i+y+visible.length)%visible.length]
   j=Math.min(j,row.length-1)
  }else if(move&&x){
   if(row[j].type==='range'){
    row[j].stepUp(x);row[j].dispatchEvent(new Event('input'))
   }else j=(j+x+row.length)%row.length
  }
  const item=row[j]
  if(item!==padFocus){
   clearPad();padFocus=item;item.classList.add('padFocus');item.scrollIntoView({block:'nearest'})
  }
  if(confirm){
   blockBoost=true
   if(item.id==='racer'){
    nameEdit={before:item.value,pos:0};item.focus();item.setSelectionRange(0,1)
   }else if(item.type==='range')row[1]?.click()
   else item.click()
  }
 }
 if(driving()){clearPad();return pad}
}
function frame(now){
 const viewDt=Math.min(.1,Math.max(0,(now-last)/1000));last=now
 const dt=framePaused?0:viewDt
 if(mode!=='paused')clock+=dt
 const pad=pollController(now)
 const help=$('padHelp')
 help.hidden=!usingPad||driving()
 if(!help.hidden){
  const hint=nameEdit?'← → Cursor · ↑ ↓ Letter · X Delete · A Save · B Cancel':
   !debug.hidden?'← → Adjust · A Save · B Close':'D-pad Navigate · A Select · B Back · Start Race / Resume'
  if(help.textContent!==hint)help.textContent=hint
 }
 if(!driving())releaseMouse()
 if(!framePaused&&(mode==='race'||mode==='grid')&&(!lighting.preparing||racing)){
 const controls=input(pad)
 if(racing){
  networkFrame(controls,now)
 }else{
 const inputs=[controls]
 acc+=dt
 while(acc>=step){
 time+=step;acc-=step
 if(time>=0){mode='race';tick(cars,inputs,time,event)}
 }
 }
 const count=time<0?Math.ceil(-time):time<.65?'GO!':''
 if(count!==previousCount){if(count)sound.cue(count==='GO!'?'go':'tick');previousCount=count}
 label($('count'),String(count))
 const humans=cars.filter(c=>c.human),first=humans.find(c=>c.finish)
 if(!racing&&first&&(cars.every(c=>c.finish)||time-Math.min(...humans.filter(h=>h.finish).map(h=>h.finish))>30))results()
 }
 const c=watchView()
 const listener=c
 // Client-only envelope. Physics awards charge only while actually in the wake.
 for(const car of cars){
  const active=mode==='race'&&slipstreamCharging(car)
  if(active)car.wakeLeader=car.draftTarget
  if(mode!=='paused'){
   car.draftBlend=clamp((car.draftBlend||0)+dt*(active?1/.32:-1/.48),0,1)
   const x=car.draftBlend
   car.draftFade=x*x*(3-2*x)
  }
 }
 const station=wrap(listener.distance)
 const loose=forest?listener.dirt:ground(station,lane(station,listener.branch)+listener.d).sand
 if(!freeCamera.active)sound.update(listener.v,listener.wet,listener.pulse>0,listener.type,mode==='race'&&!framePaused,listener.drift,listener.air,loose,forest,framePaused?'paused':mode,
  listener.turbo/100,listener.draftFade)
 if(!forest)ambient(clock)
 for(const car of cars)updateModel(car,mode==='paused'?0:dt)
 if(forest)night.update(cars,models,clock,mode==='race'?dt:0)
 life.update(cars,mode==='race'?dt:0,clock,models,seat)
 render(c,dt,viewDt)
 if(lighting.preparing&&(mode==='grid'||mode==='race'))label($('count'),'PREPARING GRAPHICS')
 requestAnimationFrame(frame)
}
let socket,profile,queued=false,racing=false,seat=0,roster=[],pending=false
let lastInput='',sentAt=0,lastFrame=0,targets=[]
const localFile=location.protocol==='file:'
const endpoint=localFile?'ws://127.0.0.1:8787/race':(location.protocol==='https:'?'wss://':'ws://')+location.host+(/^\/faster(?:\/|$)/.test(location.pathname)?'/faster/race':'/race')
const storeKey='faster.racer.'+endpoint
const localHost=localFile||['127.0.0.1','localhost','[::1]'].includes(location.hostname)
let secondSeat=false
function stored(key,value){
 try{
  const slot=storeKey+(secondSeat?'.second':'')+key
  if(value!==undefined)localStorage.setItem(slot,value)
  return localStorage.getItem(slot)
 }catch{return null}
}
function identify(){
 // Reserve the primary identity before either tab receives its first response.
 let token=stored('.token')
 if(localHost&&!token){
  token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
  stored('.token',token)
 }
 send({kind:'hello',token,allowSecond:localHost&&!secondSeat})
}
function send(message){
 if(socket?.readyState===1)socket.send(JSON.stringify(message))
}
function setQueue(on){
 queued=on
 for(const id of ['solo','online','racer','pines','port',...vehicleChoices])$(id).disabled=on
 $('start').textContent=on?'Cancel search':'Find match'
}
function disconnect(){
 const old=socket;socket=null;profile=null
 if(secondSeat){secondSeat=false;$('racer').value=''}
 old?.close();pending=false;setQueue(false)
 $('tweak').hidden=false
}
function fail(message){
 disconnect();racing=false;seat=0;ranked=true
 dockAfterError=true;dock();dockAfterError=false
 $('status').textContent=message
 $('start').textContent='Reconnect'
}
let dockAfterError=false
function ratingLine(p){
 return 'Elo '+p.elo+'   ·   OpenSkill '+p.skill.mu.toFixed(1)+' ± '+p.skill.sigma.toFixed(1)+'   ·   '+p.races+(p.races===1?' race':' races')
}
function connect(){
 $('debug').hidden=true;$('tweak').hidden=true
 if(!$('racer').value){
  const n=crypto.getRandomValues(new Uint32Array(1))[0]
  $('racer').value=stored('.name')||['Ghost','Comet','Viper','Raven','Sparks'][n%5]+(100+n%900)
 }
 if(socket||dockAfterError)return
 $('status').textContent='Connecting to matchmaking…'
 const ws=socket=new WebSocket(endpoint)
 ws.onopen=()=>{if(socket===ws)identify()}
 ws.onclose=()=>{
  if(socket!==ws)return
  fail(localFile?'Start the multiplayer server with Play Multiplayer.cmd, then reconnect.':'Connection lost. Reconnect to search again.')
 }
 ws.onmessage=e=>{
  if(socket!==ws)return
  const m=JSON.parse(e.data)
  if(m.kind==='error')return fail(m.message)
  if(m.kind==='secondSeat'&&localHost&&!secondSeat){
   const first=$('racer').value
   secondSeat=true
   $('racer').value=stored('.name')||first.slice(0,15)+' #2'
   identify()
   return
  }
  if(m.kind==='profile'){
   profile=m.profile;stored('.token',m.token)
   $('ranking').textContent=ratingLine(profile)
   $('status').textContent=secondSeat?'Local racer 2 · Separate ranked profile':'Ranked · 2–4 racers · Same course · No bots'
   if(pending){pending=false;join()}
  }
  if(m.kind==='waiting')$('status').textContent=m.count>1?m.count+' racers found · Starting soon…':'Finding racers on '+courseName()+' · '+m.seconds+'s'
  if(m.kind==='cancelled'){setQueue(false);$('status').textContent='Search cancelled.'}
  if(m.kind==='start'){
   setQueue(false);racing=true;seat=m.id;roster=m.roster;targets=[]
   lastInput='';lastFrame=performance.now();keys.clear();launch(roster.map(p=>p.type),m.startGrid)
   roster.forEach((player,id)=>{if(id!==seat)lighting.addTag(id,player.name,player.type)})
   $('exit').textContent='Forfeit race'
  }
  if(m.kind==='state'&&racing)receiveFrame(m)
  if(m.kind==='end'&&racing)rankedResults(m)
 }
}
function join(){
 if(!courseChosen)return
 if(queued){send({kind:'cancel'});return}
 if(!profile){pending=true;connect();return}
 const name=$('racer').value.trim()
 if(!name){$('racer').focus();$('status').textContent='Choose a racer name first.';return}
 stored('.name',name);sound.unlock();setQueue(true)
 $('status').textContent='Searching on '+courseName()+'…'
 send({kind:'join',name,type:vehicleChoice==='random'?randomVehicle():vehicleChoice,forest,sensitivity:tune.sensitivity})
}
function showLeave(){
 $('panel').hidden=!$('panel').hidden
 keys.clear()
 $('heading').textContent='RACE LIVE'
 $('scores').textContent='The race continues. Leaving after the start counts as a forfeit.'
 $('again').textContent='Keep racing'
}
function receiveFrame(m){
 time=m.time;mode=time<0?'grid':'race'
 lastFrame=performance.now()
 targets=m.cars.map((state,i)=>{
  const c=cars[i],start={distance:c.distance,d:c.d,yaw:c.yaw,air:c.air}
  const snap=c.branch!==state.branch||Math.abs(c.d-state.d)>4||Math.abs(trackMetres(c.distance,c.branch)-trackMetres(state.distance,c.branch))>6
  Object.assign(c,state,{collected:new Set(state.collected)})
  models[i].visible=!c.left
  return {start:snap?state:start,state}
 })
 for(const [i,fall,dir] of m.trees)Object.assign(hazards[i],{fall,dir})
 m.bones.forEach((v,i)=>skeletons[i].cooldown=v)
 for(const [id,name,other,speed] of m.events){
  const target=name==='arrow-post'?{id:other}:name==='bones'?skeletons[other]:cars[other]
  event(cars[id],name,target,speed)
 }
 $('opponents').textContent=[...cars].sort((a,b)=>a.place-b.place).map(c=>
  (c.left?'OUT':c.place)+'  '+roster[c.id].name+(c.id===seat?'  ◀':'')).join('\n')
}
function networkFrame(controls,now){
 const data=JSON.stringify($('panel').hidden?controls:{})
 if((data!==lastInput&&now-sentAt>=15)||now-sentAt>100){
  lastInput=data;sentAt=now;send({kind:'input',input:JSON.parse(data)})
 }
 const t=clamp((now-lastFrame)/33,0,1)
 targets.forEach(({start,state},i)=>{
  const c=cars[i]
  for(const key of ['distance','d','air'])c[key]=start[key]+(state[key]-start[key])*t
  c.yaw=start.yaw+delta(state.yaw,start.yaw)*t
 })
}
function rankedResults(m){
 profile=m.profile;mode='results';racing=false
 $('panel').hidden=false;$('hud').hidden=true;$('count').textContent=''
 $('heading').textContent=m.order[0]===seat?'VICTORY':'FINISH'
 showFinishRows(m.order.map(id=>cars[id]),c=>roster[c.id].name)
 $('ranking').textContent=ratingLine(profile)
 $('scores').append(ratingLine(profile)+'  ('+(m.change>=0?'+':'')+m.change+' Elo)')
 $('again').textContent='Find another race';$('exit').textContent='Back to dock'
 $('status').textContent='Ready to race again.'
 seat=0
}
// Following a racer changes only the local view, never the seat or race inputs.
const watchBar=$('watchBar')
let watchId=null
function canWatch(c){
 return c.id!==seat&&!c.finish&&!c.left
}
function selectWatch(id){
 if(watchId===id)return
 if(id===null&&freeCamera.active)captureFreelookPose()
 watchId=id
 keys.clear()
 releaseMouse()
 document.body.classList.toggle('watching',id!==null)
 const target=cars[id??seat]
 target.cam=target.cameraY=undefined
}
function cycleWatch(direction){
 const from=watchId??seat
 for(let offset=1;offset<=cars.length;offset++){
  const c=cars[(from+direction*offset+cars.length)%cars.length]
  if(canWatch(c)){selectWatch(c.id);return}
 }
 selectWatch(null)
}
function toggleWatch(){
 if(watchId===null)cycleWatch(1)
 else selectWatch(null)
}
function watchView(){
 const own=cars[seat]
 const available=(mode==='race'||mode==='grid')&&(freeCamera.active||own.finish)&&cars.some(canWatch)
 if(!available)selectWatch(null)
 else if(watchId!==null&&!canWatch(cars[watchId]))cycleWatch(1)
 watchBar.hidden=!available||!debug.hidden||!$('panel').hidden
 if(!available)return own
 const target=watchId===null?null:cars[watchId]
 watchBar.classList.toggle('afterFinish',!target&&!freeCamera.active&&!!own.finish)
 const single=!target||!cars.some(c=>canWatch(c)&&c!==target)
 $('watchPrev').hidden=$('watchNext').hidden=single
 $('watchName').hidden=!target
 if(target){
  const name=racing?roster[target.id].name:'CPU '+target.id
  label($('watchName'),name+' · '+target.type+' · Lap '+target.lap+'/3 · '+Math.round(Math.abs(target.v)*3.6)+' km/h')
 }
 label($('watchToggle'),target?(freeCamera.active?'Freelook [T]':'Back [T]'):'Spectate [T]')
 return target??own
}
$('watchToggle').onclick=toggleWatch
$('watchPrev').onclick=()=>cycleWatch(-1)
$('watchNext').onclick=()=>cycleWatch(1)
let framePaused=false
const freeCamera={active:false,position:new T.Vector3(),forward:new T.Vector3(),right:new T.Vector3(),
 rotation:new T.Euler(0,0,0,'YXZ'),pointer:null,lookToggled:false}
function captureFreelookPose(){
 freeCamera.position.copy(camera.position)
 freeCamera.rotation.setFromQuaternion(camera.quaternion,'YXZ')
}
function setFreelook(active){
 if(active&&(ranked||racing))return
 keys.clear()
 releaseMouse()
 selectWatch(null)
 freeCamera.active=active
 freeCamera.pointer=null
 freeCamera.lookToggled=false
 sound.pauseForSpectator(active)
 if(active){
  captureFreelookPose()
  $('debug').hidden=true
 }
 $('freelook').setAttribute('aria-pressed',String(active))
 $('free-help').hidden=!active
}
function toggleFramePause(){
 if(ranked||racing)return
 framePaused=!framePaused
 $('freezeFrame').setAttribute('aria-pressed',String(framePaused))
 $('freezeFrame').textContent=framePaused?'Resume frame [F7]':'Frame pause [F7]'
}
function resetDebugView(){
 selectWatch(null)
 if(freeCamera.active)setFreelook(false)
 if(framePaused){
  framePaused=false
  $('freezeFrame').setAttribute('aria-pressed','false')
  $('freezeFrame').textContent='Frame pause [F7]'
 }
}
canvas.addEventListener('pointerdown',e=>{
 if(!freeCamera.active||watchId!==null)return
 if(e.button===1){
  e.preventDefault()
  freeCamera.lookToggled=!freeCamera.lookToggled
  return
 }
 if(e.button!==0)return
 freeCamera.pointer=e.pointerId
 canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove',e=>{
 if(!freeCamera.active||watchId!==null||!$('debug').hidden||(!freeCamera.lookToggled&&freeCamera.pointer!==e.pointerId))return
 freeCamera.rotation.y-=e.movementX*.003
 freeCamera.rotation.x=clamp(freeCamera.rotation.x-e.movementY*.003,-1.52,1.52)
})
for(const event of ['pointerup','pointercancel','lostpointercapture']){
 canvas.addEventListener(event,e=>{if(freeCamera.pointer===e.pointerId)freeCamera.pointer=null})
}
function applyFreelook(dt){
 if($('debug').hidden){
  const direction=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative))
  const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?48:15)*dt
  freeCamera.forward.set(0,0,-1).applyEuler(freeCamera.rotation)
  freeCamera.right.set(1,0,0).applyEuler(freeCamera.rotation)
  freeCamera.position.addScaledVector(freeCamera.forward,direction('KeyW','KeyS')*speed)
  freeCamera.position.addScaledVector(freeCamera.right,direction('KeyD','KeyA')*speed)
  freeCamera.position.y+=direction('KeyE','KeyQ')*speed
 }
 camera.position.copy(freeCamera.position)
 camera.rotation.copy(freeCamera.rotation)
}
$('freelook').onclick=()=>setFreelook(!freeCamera.active)
$('freezeFrame').onclick=toggleFramePause
chooseCourse(previewForest)
sound.unlock()
requestAnimationFrame(frame)

const debug=$('debug'),defaults={...tune,...lighting.settings}
function toggleTune(){debug.hidden=!debug.hidden}
$('tweak').onclick=toggleTune
$('closeTune').onclick=toggleTune
const tabs=document.createElement('div')
tabs.id='tuneTabs'
tabs.setAttribute('role','tablist')
tabs.setAttribute('aria-label','Tuning categories')
debug.insertBefore(tabs,$('defaults'))
const groups={}
for(const title of ['Style','Graphics','Driving','Physics']){
 const tab=document.createElement('button'),panel=document.createElement('div')
 tab.textContent=title
 tab.id='tab'+title
 tab.setAttribute('role','tab')
 panel.id='tune'+title
 panel.setAttribute('role','tabpanel')
 panel.setAttribute('aria-labelledby',tab.id)
 tab.setAttribute('aria-controls',panel.id)
 tabs.append(tab)
 debug.insertBefore(panel,$('defaults'))
 groups[title]=panel
 tab.onclick=()=>{
  for(const button of tabs.children){
   button.setAttribute('aria-selected',String(button===tab))
   button.tabIndex=button===tab?0:-1
   groups[button.textContent].hidden=button!==tab
  }
 }
 tab.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  const next=e.key==='ArrowRight'?tab.nextElementSibling||tabs.firstElementChild:tab.previousElementSibling||tabs.lastElementChild
  next.click();next.focus()
 }
}
tabs.firstElementChild.click()
for(const [key,label,min,max,inc] of [
 ['kuwahara','Kuwahara filter',0,1,.05],['inkWeight','Variable ink weight',0,1,.05],['lut','Color grade (LUT)',0,1,.05],
 ['quality','Graphics 1 Low / 2 High / 3 Ultra',1,3,1],
 ['nativeResolution','Force native resolution',0,1,1],
 ['exposure','Exposure',.5,2,.05],['reflections','Reflections',0,2,.05],['shadows','Shadow darkness',0,1,.05],
 ['bloom','Bloom',0,1.5,.05],['occlusion','Ambient occlusion',0,1,.05],['ink','Comic lines',0,2.5,.05],['roughness','Vehicle roughness',.4,2,.05],
 ['suspension','Suspension travel',0,2,.05],['grip','Lateral grip',1,9,.1],
 ['sensitivity','Steering sensitivity (%)',25,200,5],
 ['speed','Drift speed (km/h)',18,108,1],['angle','Slip angle (°)',3,28,1],
 ['base','Base speed (km/h)',55,400,1],['assist','Auto-steer',0,1,1],['gravity','Gravity (m/s²)',10,30,1],['charge','Turbo gain',10,100,1],['water','Shallow speed (%)',25,95,1]]){
 const factor=key==='water'||key==='sensitivity'?100:key==='speed'?3.6:1
 const row=document.createElement('div')
 row.className='setting'
 row.innerHTML='<label>'+label+'<output></output><input type="range" min="'+min+'" max="'+max+'" step="'+inc+'"></label><button>Save</button>'
 const slider=row.querySelector('input'),save=row.querySelector('button')
 const storageKey='faster.tuning.'+key
 let saved
 try{saved=localStorage.getItem(storageKey)}catch{}
 function update(){
  if(key in lighting.settings)lighting.settings[key]=Number(slider.value)
  else tune[key]=Number(slider.value)/factor
  row.querySelector('output').value=key==='assist'||key==='nativeResolution'?(Number(slider.value)?'On':'Off'):slider.value
  save.textContent=saved===slider.value?'Saved':'Save'
 }
 slider.oninput=update
 save.setAttribute('aria-label','Save '+label)
 save.onclick=()=>{
  try{localStorage.setItem(storageKey,slider.value);saved=slider.value;update()}
  catch{save.textContent='Blocked'}
 }
 $('defaults').addEventListener('click',()=>{slider.value=defaults[key]*factor;update()})
 slider.value=saved??defaults[key]*factor
 const category=['kuwahara','inkWeight','lut','ink','bloom'].includes(key)?'Style':
  key in lighting.settings?'Graphics':['gravity','suspension','grip','water'].includes(key)?'Physics':'Driving'
 slider.id='setting-'+key
 update();groups[category].append(row)
}
