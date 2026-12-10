'use strict';
// Equal-difficulty AI smoke, not an estimate of human competitive win rates.
const Y=require('./shared-game'),fs=require('node:fs');
const results=[];let seed=1;const random=Math.random;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
try{
 for(const mode of ['2d','3d'])for(const seat of [0,1])for(const pair of [0,1,2])for(const initialSeed of [261117,8216])for(const opponent of ['lingfeng','ranran','canglan']){
  seed=initialSeed;const acts=Y.char('xiaohong').acts,kit=[acts[pair],acts[(pair+1)%3]],ids=seat?[opponent,'xiaohong']:['xiaohong',opponent];
  const m=Y.createMatch({courtMode:mode,skills:ids.map((id,i)=>Y.skillSet(id,i===seat?kit:null)),stats:ids.map(char=>Y.buildStats({char,...Y.recommendedGear(char)}))});m.players.forEach(p=>p.energy=60);
  const ai=ids.map((id,i)=>Y.createAI(m,i,'hard',id)),casts={},events={line:0,prism:0,reflect:0},pointTimes=[];let finite=true,steps=0;
  for(;steps<600/Y.C.DT&&m.score[0]+m.score[1]<7;steps++){
   ai.forEach(a=>a.update(Y.C.DT));m.step(Y.C.DT);
   if(!Number.isFinite(m.shuttle.x+m.shuttle.y+(m.shuttle.z||0))||m.players.some(p=>!Number.isFinite(p.x+p.y+p.energy+p.stamina)||p.energy<0||p.energy>100.001)){finite=false;break;}
   for(const e of m.events.splice(0)){
    if(e.type==='point')pointTimes.push(m.time);
    if(e.p!==seat)continue;
    if(e.type==='skill')casts[e.id]=(casts[e.id]||0)+1;
    if(e.type==='skillProc'&&e.id==='zipao'&&e.label.includes('出球'))events.line++;
    if(e.type==='hit'&&e.skill==='pingyi'&&e.device)events.prism++;
    if(e.type==='skillProc'&&e.id==='fanshe'&&(e.label.includes('板接')||e.label.includes('反射回球')))events.reflect++;
   }
  }
  results.push({mode,seat,kit,opponent,seed:initialSeed,score:m.score,points:m.score[seat],total:m.score[0]+m.score[1],limited:m.score[0]+m.score[1]<7,finite,casts,events,seconds:+m.time.toFixed(2)});
 }
}finally{Math.random=random;}
const groups=[];for(const mode of ['2d','3d'])for(const pair of [0,1,2]){const rs=results.filter(r=>r.mode===mode&&r.kit[0]===Y.char('xiaohong').acts[pair]);const points=rs.reduce((a,r)=>a+r.points,0),total=rs.reduce((a,r)=>a+r.total,0);groups.push({mode,kit:rs[0].kit,cases:rs.length,points,total,pointShare:+(points/total).toFixed(3),lines:rs.reduce((a,r)=>a+r.events.line,0),prisms:rs.reduce((a,r)=>a+r.events.prism,0),reflections:rs.reduce((a,r)=>a+r.events.reflect,0)});}
const report={scope:'Equal hard AI, recommended equipment, both seats, two seeds; liveness and gross balance only, not human win rate.',cases:results.length,finite:results.every(r=>r.finite),limited:results.filter(r=>r.limited).length,groups,results};
fs.writeFileSync('docs/xiaohong-geometry-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,results:undefined},null,2));if(!report.finite)process.exitCode=1;
