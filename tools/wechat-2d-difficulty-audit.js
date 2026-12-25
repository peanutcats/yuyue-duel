'use strict';
// A repeatable limited-control player proxy, not a measurement of human win rate.
const Y=require('./shared-game'),{configureQuick}=require('../minigame/src/ai-2d');
let seed;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const out=[];
for(const level of['easy','normal','hard','nightmare']){
 let wins=0,points=0,enemyPoints=0,attacks=0,deviceAttacks=0,skills=0,hits=0,unfinished=0;
 for(let trial=0;trial<Y.CHARS.length;trial++){
  seed=611160+trial;const c=Y.CHARS[trial],hero='lingfeng',m=new Y.Match({skills:[Y.skillSet(hero),Y.skillSet(c.id)],stats:[hero,c.id].map(char=>Y.buildStats({char,...Y.recommendedGear(char)}))}),p=new Y.AI(m,0,'easy',hero),enemy=configureQuick(new Y.AI(m,1,level,c.id),level);
  p.L={...p.L,react:.4,err:.38,timing:.045,smash:0,brain:0,tactical:.08};p.thinkSkill=()=>{};p.decideShot=()=>Math.random()<.76?'clear':'drop';
  for(let ticks=0;ticks<70000&&m.winner<0;ticks++){
   p.update(Y.C.DT);enemy.update(Y.C.DT);m.step(Y.C.DT);
   for(const e of m.events.splice(0))if(e.p===1){if(e.type==='skill')skills++;if(e.type==='hit'&&!e.serve){hits++;if(['smash','halfsmash','kill'].includes(e.shot)){if(e.device)deviceAttacks++;else attacks++;}}}
  }
  if(m.winner<0)unfinished++;else if(m.winner===0)wins++;points+=m.score[0];enemyPoints+=m.score[1];
 }
 out.push({level,proxyWins:wins,games:Y.CHARS.length,points,enemyPoints,manualAttacks:attacks,deviceAttacks,hits,skills,unfinished});
}
console.log(JSON.stringify(out,null,2));
