'use strict';
// Read-only seeded smoke audit: no balance edits and no claims of human win rate.
const Y=require('./shared-game');require('../js/character-art');require('../js/char');require('../js/skill-guide');
let seed=261116;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const results=[];
for(const char of Y.CHARS){
 const runs=[];
 for(let pair=0;pair<3;pair++){
  const kit=[char.acts[pair],char.acts[(pair+1)%3]],ids=[char.id,'lingfeng'];
  const m=new Y.Match({skills:[Y.skillSet(char.id,kit),Y.skillSet('lingfeng')],stats:ids.map(char=>Y.buildStats({char,...Y.recommendedGear(char)}))});
  m.players.forEach(p=>p.energy=65);const ais=ids.map((id,i)=>new Y.AI(m,i,'hard',id)),casts={},procs={},fails={},shots={};let finite=true,maxRally=0,ticks=0;
  for(;ticks<18000&&m.score[0]+m.score[1]<3;ticks++){
   ais.forEach(a=>a.update(Y.C.DT));m.step(Y.C.DT);maxRally=Math.max(maxRally,m.rally);
   if(!Number.isFinite(m.shuttle.x+m.shuttle.y)||m.players.some(p=>!Number.isFinite(p.x+p.y+p.energy))){finite=false;break;}
   for(const e of m.events.splice(0))if(e.p===0){const o=e.type==='skill'?casts:e.type==='skillProc'?procs:e.type==='skillFail'?fails:e.type==='hit'?shots:null;if(o){const k=e.id||e.shot||e.label;o[k]=(o[k]||0)+1;}}
  }
  runs.push({kit,score:m.score,ticks,finite,maxRally,casts,procs,fails,shots});
 }
 results.push({id:char.id,name:Y.charName(char.id),skills:[char.passive,...char.acts].map(id=>({id,name:Y.SKILLS[id].name,passive:!!Y.SKILLS[id].passive,recast:!!Y.SKILLS[id].recast,moveAim:!!Y.SKILLS[id].moveAim,guide:Y.skillGuide(id,'2d').steps,motion:!!Y.CharacterArt.action(id,.25)})),runs});
}
console.log(JSON.stringify({seed:261116,mode:'2d',roles:results.length,results},null,2));
