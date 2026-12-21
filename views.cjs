const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
 const p=await browser.newPage({viewport:{width:1120,height:630}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,250)))
 const url=require('url').pathToFileURL(process.cwd()+'/Faster.html').href
 const html=require('fs').readFileSync('Faster.html','utf8')
 const bridge=`
 globalThis.testLap=(position,b)=>{
   time=15;mode='race'
   for(const c of cars){
    c.distance=position+c.id*10;c.d=c.id%2?-2:2;c.v=23;c.branch=b;c.cam=undefined;c.lap=Math.floor(position/1080)+1;c.air=position===800?2.5:0
   }
 }
 globalThis.wreck=()=>{cars.forEach(c=>c.damage=12)}
 globalThis.attached=()=>models.map(m=>m.userData.panels.filter(panel=>panel.visible).length)
 globalThis.finishTest=()=>{
   for(const c of cars){c.finish=100+c.id;c.place=1+c.id}
 }
 `
 await p.route(url,route=>route.fulfill({contentType:'text/html',body:html.replace(/("faster\/game.js":"data:text\/javascript;base64,)([^"]+)/,(_,head,source)=>head+Buffer.from(Buffer.from(source,'base64').toString()+bridge).toString('base64'))}))
 await p.goto(url);await p.waitForFunction(()=>window.testLap!==undefined,null,{timeout:5000})
 await p.locator('#bellows').click();await p.keyboard.press('Enter')
 for(const [pos,b,name] of [[131,'main','bank'],[297,'main','fork'],[405,'water','canal'],[490,'road','road'],[800,'main','jump']]){
 await p.evaluate(([s,b])=>testLap(s,b),[pos,b]);await p.waitForTimeout(280)
 await p.screenshot({path:process.env.TEMP+'/faster-'+name+'.jpg'})
 }
 await p.evaluate(()=>wreck())
 await p.waitForFunction(()=>attached().every(n=>n===0))
 await p.screenshot({path:process.env.TEMP+'/faster-wreck.jpg'})
 await p.evaluate(()=>finishTest());await p.waitForSelector('#again',{timeout:2000})
 await p.locator('#again').click();assert.equal(await p.locator('#hud').isVisible(),true)
 await p.waitForFunction(()=>attached().every(n=>n===6))
 assert.deepEqual(errors,[])
 console.log('Fork, both routes, results and rematch passed')
 }finally{await browser.close()}
})()


