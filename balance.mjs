import {create,tick,step,ai} from './sim.js'
for(const type of ['spindle','bellows'])for(const mode of ['straight','road','water','tide']){
 const cars=create([type]),p=cars[0];let hits=0
 for(let t=step;t<190&&!p.finish;t+=step){
 const i=ai(p),s=p.distance%1080
 i.gas=1
 if(s>230&&s<340)i.turn=Math.max(-1,Math.min(1,((mode==='water'||mode==='tide'&&p.flow>0?5:-5)-p.d)*.15-p.yaw*2))
 tick(cars,[mode==='straight'?{gas:1}:i],t,(c,e)=>{if(!c.id&&e==='hit')hits++})
 }
 console.log(type,mode,Math.round(p.finish),p.place,hits,p.splits.map(x=>x.route[0]+Math.round(x.time)),cars.map(c=>Math.round(c.distance)))
}
