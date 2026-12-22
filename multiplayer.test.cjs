const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {rate,rating}=require('openskill')
const port=18937
let server,browser
async function start(){
 server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),FASTER_TEST_DB:'1'},stdio:['ignore','pipe','inherit'],windowsHide:true})
 await once(server.stdout,'data')
}
async function stop(){if(server&&server.exitCode===null){server.kill();await once(server,'exit')}}
async function run(){
 await start()
 browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 const errors=[]
 const pages=await Promise.all([0,1].map(async id=>{
 const ctx=await browser.newContext({viewport:{width:700,height:520}})
 const p=await ctx.newPage()
 p.setDefaultTimeout(18000)
 p.on('pageerror',e=>{errors.push(e.message.slice(0,160));console.log('ERROR',errors.at(-1))})
 p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,150))})
 await p.addInitScript(i=>{
  window.historyLog=[]
  window.WebSocket=class extends WebSocket{
   constructor(...a){
    super(...a)
    this.addEventListener('message',e=>{
     const m=JSON.parse(e.data)
     if(m.kind==='profile')window.profile=m.profile
     if(m.kind==='start'){window.seat=m.id;window.historyLog=[]}
     if(m.kind==='state'){
      const c=m.cars[window.seat]
      window.car=c
      if(window.historyLog.at(-1)!==c.lap)window.historyLog.push(c.lap)
      window.times=m.cars.map(a=>a.finish)
      window.scores=m.cars.map(a=>a.score)
     }
     if(m.kind==='end')window.result=m
    })
   }
  }
  window.driver=i
 },id)
 await p.goto('http://127.0.0.1:'+port)
 await p.click('#online')
 await p.waitForFunction(()=>!!window.profile)
 const generated=await p.inputValue('#racer')
 assert.ok(generated)
 console.log(id,generated,await p.innerText('#ranking'))
 await p.fill('#racer',['Indigo','Marigold'][id])
 await p.evaluate(async()=>{
  const {bearing,delta,tune}=await import('faster/sim.js')
  function drive(c,id){
const s=c.distance, speed=id?26:29
const k=delta(bearing(s+8,'main'),bearing(s,'main'))/8
const desired=k*c.v
const slip=delta(bearing(s,'main')+c.yaw,c.travelHeading??bearing(s,'main'))
const err=-.055*c.d-c.yaw+desired*.25+slip*.38
const turn=Math.max(-1,Math.min(1,(desired+err*2.8)/1.8))
return {gas:speed/(tune.base/3.6),turn:Math.sign(turn)*Math.pow(Math.abs(turn),.66),reset:c.offRoad}
}
  Object.defineProperty(navigator,'getGamepads',{value:()=>{
   if(!window.car)return []
   const c=drive(window.car,window.driver)
   const buttons=Array.from({length:8},()=>({value:0}))
   buttons[7].value=c.gas;buttons[3].value=+c.reset
   return [{axes:[c.turn],buttons}]
  }})
 })
 return p
 }))
 const [a,b]=pages
 await b.click('#port')
 await a.click('#start');await b.click('#start')
 await b.waitForFunction(()=>document.getElementById('status').textContent.includes('Breakwater'))
 await b.waitForTimeout(4600)
 assert.ok(await a.isVisible('#menu')&&await b.isVisible('#menu'))
 console.log('Separate courses stayed queued')
 await b.click('#start');await b.waitForFunction(()=>!document.getElementById('pines').disabled)
 await b.click('#pines');await b.click('#start')
 await Promise.all(pages.map(p=>p.waitForFunction(()=>window.car)))
 console.log('Matched',await Promise.all(pages.map(p=>p.evaluate(()=>window.seat))))
 for(let j=0;j<40;j++){
  await a.waitForTimeout(5000)
  const progress=await Promise.all(pages.map(p=>p.evaluate(()=>[window.car.lap,Math.round(window.car.distance),window.car.damage,!!window.result])))
  console.log('Progress',JSON.stringify(progress))
  if(progress.every(r=>r[3]))break
 }
 const results=await Promise.all(pages.map(async p=>{
  await p.waitForFunction(()=>!!window.result)
  const r=await p.evaluate(()=>({result:window.result,laps:window.historyLog,times:window.times,scores:window.scores,seat:window.seat,ui:document.querySelector('#scores').innerText}))
  console.log(r)
  assert.deepEqual(r.laps,[1,2,3]);assert.ok(r.times.every(t=>t>0))
  return r
 }))
 assert.deepEqual(results[0].times,results[1].times)
 assert.deepEqual(results[0].scores,results[1].scores)
 const expected=rate([[rating()],[rating()]],{rank:[1,2]})
 for(const r of results){
  const i=r.result.order.indexOf(r.seat)
  const p=r.result.profile
  assert.equal(p.elo,i?1184:1216)
  assert.equal(p.races,1)
  assert.deepEqual(p.skill,expected[i][0])
  assert.ok(r.ui.includes('Elo '+p.elo)&&r.ui.includes('OpenSkill '+p.skill.mu.toFixed(1)))
  assert.ok(r.scores[r.result.order[0]]>=r.scores[r.result.order[1]])
 }
 await Promise.all(pages.map(p=>p.click('#exit').then(()=>p.click('#solo'))))
 await stop();await start()
 for(const [i,p] of pages.entries()){
  await p.reload();await p.click('#online');await p.waitForFunction(()=>!!window.profile)
  assert.deepEqual(await p.evaluate(()=>window.profile),results[i].result.profile)
  assert.equal(await p.inputValue('#racer'),results[i].result.profile.name)
 }
 assert.deepEqual(errors,[])
 console.log('PASS two clients, three laps, ranking, server restart, profiles')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop()})
