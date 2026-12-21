import {rate} from 'openskill'
export function standings(players,order){
 const ranks=players.map((_,i)=>order.indexOf(i)+1)
 const updated=rate(players.map(p=>[p.profile.skill]),{rank:ranks})
 const changes=players.map((p,i)=>{
  let score=0
  players.forEach((q,j)=>{
   if(i!==j)score+=(ranks[i]<ranks[j]?1:0)-1/(1+10**((q.profile.elo-p.profile.elo)/400))
  })
  return Math.round(32*score/(players.length-1))
 })
 return players.map((p,i)=>({change:changes[i],profile:{...p.profile,elo:p.profile.elo+changes[i],skill:updated[i][0],races:p.profile.races+1}}))
}
function skillGap(p,q){
 const a=p.profile,b=q.profile
 return Math.abs(a.elo-b.elo)+Math.abs(a.skill.mu-b.skill.mu)*18
}
export function match(queue,start,send){
 const now=Date.now()
 for(const p of queue){
  const waited=(now-p.since)/1000
  const candidates=[...queue].filter(q=>p!==q&&p.forest===q.forest&&
    (waited>=30||skillGap(p,q)<=120+waited*18))
   .sort((a,b)=>skillGap(p,a)-skillGap(p,b)).slice(0,3)
  if(!candidates.length)p.paired=0
  else p.paired||=now
  if(candidates.length===3||p.paired&&now-p.paired>=4000)start([p,...candidates])
  else send(p,{kind:'waiting',count:1+candidates.length,seconds:Math.floor(waited)})
 }
}
