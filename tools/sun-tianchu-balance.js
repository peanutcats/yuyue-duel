'use strict';
// Deterministic smoke tournament, not a population win-rate estimate.
const fs=require('node:fs'),{YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const control=process.argv.includes('--control'),results=[];let seed=20261114;const random=Math.random;
Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
try{
 for(const space of[false,true])for(const char of['sun','tianchu'])for(const opponent of['mage','zhu'])for(const seat of[0,1])for(let pair=0;pair<3;pair++){
  const chars=[opponent,opponent];chars[seat]=char;const acts=Y.char(char).acts,chosen=[acts[pair],acts[(pair+1)%3]],kits=chars.map((id,i)=>Y.skillSet(id,i===seat?chosen:null));
  if(control)kits[seat]={passive:null,act:[]};
  const stats=chars.map(id=>Y.buildStats({char:id,racket:'r_basic',string:'s_dur',shoe:'sh_basic',tension:24}));
  const m=new(space?Y.Match3D:Y.Match)({skills:kits,stats,target:3,cap:5,firstServer:seat}),ais=chars.map((id,i)=>Y.createAI(m,i,'hard',id)),uses={},procs={};let steps=0;
  while(m.phase!=='over'&&steps<120*240){
   for(const ai of ais)ai.update(Y.C.DT);m.step(Y.C.DT);steps++;
   for(const e of m.events){if(e.p===seat&&e.type==='skill')uses[e.id]=(uses[e.id]||0)+1;if(e.p===seat&&e.type==='proc')procs[e.id]=(procs[e.id]||0)+1;}
   m.events.length=0;
   if(!Number.isFinite(m.shuttle.x+m.shuttle.y+(m.shuttle.z||0))||m.players.some(p=>!Number.isFinite(p.x+p.y+(p.z||0))||p.energy<0||p.energy>100.001))throw Error('Non-finite or out-of-range state');
  }
  if(m.phase!=='over')throw Error('Simulation stalled: '+char+'/'+opponent+'/'+space);
  results.push({mode:space?'3d':'2d',char,opponent,seat,skills:chosen,score:m.score,won:m.winner===seat,seconds:Math.round(steps/120),uses,procs});
 }
}finally{Math.random=random;}
const summary=[];for(const mode of['2d','3d'])for(const char of['sun','tianchu']){const r=results.filter(q=>q.mode===mode&&q.char===char),uses={};for(const q of r)for(const[id,n]of Object.entries(q.uses))uses[id]=(uses[id]||0)+n;summary.push({mode,char,games:r.length,wins:r.filter(q=>q.won).length,uses});}
fs.mkdirSync('output/playwright',{recursive:true});fs.writeFileSync('output/playwright/sun-tianchu-balance'+(control?'-control':'')+'.json',JSON.stringify({seed:20261114,control,note:'48 seeded hard-AI short matches; smoke coverage only, not a player win-rate estimate',summary,results},null,2)+'\n');console.log(JSON.stringify(summary,null,2));
