const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage({viewport:{width:1161,height:782}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message.slice(0,450)))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
await p.goto(require('url').pathToFileURL(process.cwd()+'/Faster.html').href)
const shot=async name=>{
 await p.waitForTimeout(900)
 const frame=await p.screenshot({path:process.env.TEMP+'/faster-'+name+'.jpg'})
 // Sample the scene away from the menu, HUD and central countdown.
 const counts=await p.evaluate(async ({name,src})=>{
  const img=new Image()
  img.src='data:image/jpeg;base64,'+src
  await img.decode()
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.canvas.width=300;ctx.canvas.height=200
  ctx.drawImage(img,0,0,300,200)
  return [0].map(y=>{
   const pixels=ctx.getImageData(name==='dock'?165:105,y+93,90,75).data
   const colors=new Set()
   for(let i=0;i<pixels.length;i+=4)colors.add((pixels[i]>>4)*256+(pixels[i+1]>>4)*16+(pixels[i+2]>>4))
   return colors.size
  })
 },{name,src:frame.toString('base64')})
 console.log(name,counts)
 assert.deepEqual(errors,[])
 assert.ok(counts.every(n=>n>35),name+' scene is blank or lacks detail')
}
await shot('dock')
await p.keyboard.press('F2')
assert.equal(await p.locator('#debug input').count(),10)
await p.locator('#debug input').first().press('ArrowRight')
assert.equal(await p.locator('#debug output').first().textContent(),'1.05')
await p.locator('.setting button').first().click()
await p.locator('#debug input').nth(1).press('ArrowRight')
await p.reload()
await p.locator('#tweak').click()
assert.equal(await p.locator('#debug input').first().inputValue(),'1.05')
assert.equal(await p.locator('#debug input').nth(1).inputValue(),'3.1')
await p.locator('#defaults').click()
await p.keyboard.press('F2')
await p.locator('#bellows').click();await shot('bellows')
await p.locator('#bike').click();await shot('bike')
await p.locator('#spindle').click()
await p.keyboard.press('Enter');await p.keyboard.down('w');await p.waitForTimeout(3300);await shot('race')
console.log((await p.locator('body').innerText()).slice(0,260))
await p.keyboard.press('Escape');await p.locator('#exit').click({timeout:3000})
}finally{await browser.close()}
})()

