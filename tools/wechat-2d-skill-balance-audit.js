'use strict';
// Coverage / liveness audit, not a human win-rate estimate. Two seeds and both
// seats exercise all 63 loadouts against a rotating roster at equal equipment.
const Y=require('./shared-game');
const results=[];let seed;
Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function run(char,pair,seat,initialSeed,opponent,seconds=150){
 seed=initialSeed;const acts=[char.acts[pair],char.acts[(pair+1)%3]],ids=seat?[opponent,char.id]:[char.id,opponent];
 const kits=ids.map((id,i)=>Y.skillSet(id,i===seat?acts:null));
 const m=new Y.Match({skills:kits,stats:ids.map(char=>Y.buildStats({char,...Y.recommendedGear(char)}))});
 m.players.forEach(p=>p.energy=65);const ai=ids.map((id,i)=>new Y.AI(m,i,'hard',id));
 const casts={},recasts={};let ticks=0,finite=true,maxRally=0;
 for(;ticks<seconds/Y.C.DT&&m.score[0]+m.score[1]<3;ticks++){
  ai.forEach(a=>a.update(Y.C.DT));m.step(Y.C.DT);maxRally=Math.max(maxRally,m.rally);
  if(!Number.isFinite(m.shuttle.x+m.shuttle.y+m.shuttle.vx+m.shuttle.vy)||m.players.some(p=>!Number.isFinite(p.x+p.y+p.energy+p.stamina)||p.energy<0||p.energy>100.001||p.stamina<0||p.stamina>100.001)){finite=false;break;}
  for(const e of m.events.splice(0))if(e.p===seat){if(e.type==='skill')casts[e.id]=(casts[e.id]||0)+1;if(e.type==='skillMotion'&&e.stage==='recast')recasts[e.id]=(recasts[e.id]||0)+1;}
 }
 results.push({char:char.id,acts,seat,seed:initialSeed,opponent,seconds:Math.round(ticks*Y.C.DT*100)/100,score:m.score,finite,maxRally,casts,recasts,limited:m.score[0]+m.score[1]<3});
}
if(process.argv.includes('--extended')){
 const prior=require('../docs/wechat-2d-skill-137-audit.json');
 for(const r of prior.results.filter(r=>r.limited)){const c=Y.char(r.char);run(c,c.acts.indexOf(r.acts[0]),r.seat,r.seed,r.opponent,600);}
}else{
 for(const initialSeed of[261116,137021])for(const seat of[0,1])for(const [index,char]of Y.CHARS.entries())for(let pair=0;pair<3;pair++)run(char,pair,seat,initialSeed,Y.CHARS[(index+pair+1)%Y.CHARS.length].id);
 for(const seat of[0,1])run(Y.char('nan'),0,seat,137600,'nan',600);
}
const warnings=results.filter(r=>r.limited||!Object.keys(r.casts).length||!r.finite).map(r=>({char:r.char,acts:r.acts,seat:r.seat,seed:r.seed,finite:r.finite,limited:r.limited,noCast:!Object.keys(r.casts).length}));
console.log(JSON.stringify({version:'1.37.0',physics:Y.PHYSICS_VERSION,cases:results.length,finite:results.every(r=>r.finite),seeds:[261116,137021],warnings,results},null,2));
if(results.some(r=>!r.finite))process.exitCode=1;
