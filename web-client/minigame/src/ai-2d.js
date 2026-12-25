'use strict';
// Native quick matches only. Same bodies, stamina, collisions and legal inputs.
const TIERS={
 easy:{name:'简单',react:.56,err:.62,timing:.078,recover:.52,recDelay:.46,smash:0,tactical:.06,read:.08,brain:0,serveQ:.52,longServe:.92,move:.70,replan:.52,skillGap:12,skillLimit:1,opening:3,interval:1.1,chance:.16,combo:0,attack:0},
 normal:{name:'普通',react:.44,err:.51,timing:.061,recover:.68,recDelay:.34,smash:.12,tactical:.16,read:.22,brain:.08,serveQ:.65,longServe:.75,move:.8,replan:.38,skillGap:9,skillLimit:2,opening:2,interval:.65,chance:.38,combo:0,attack:.18},
 hard:{name:'困难',react:.28,err:.34,timing:.038,recover:.86,recDelay:.18,smash:.36,tactical:.5,read:.5,brain:.28,serveQ:.8,longServe:.55,move:.96,replan:.25,skillGap:4.5,skillLimit:3,opening:1,interval:.2,chance:.76,combo:2,attack:.65},
 nightmare:{name:'噩梦',react:.1,err:.13,timing:.011,recover:1,recDelay:.02,smash:.9,tactical:.98,read:1,brain:1,serveQ:.94,longServe:.4,move:1,replan:.16,skillGap:0,skillLimit:99,opening:0,interval:.065,chance:1,combo:3,attack:1},
};
// Keep the established online fallback unchanged. Tune the offline ladder independently.
const QUICK={
 ...TIERS,
 normal:{...TIERS.normal, react:.42, timing:.058, attack:.26, smash:.16, move:.82},
 hard:{...TIERS.hard, react:.38, err:.45, timing:.052, move:.85, recover:.76, recDelay:.27,
   tactical:.31, read:.36, smash:.24, attack:.4, skillGap:7, opening:2, combo:1, interval:.4, chance:.55},
};
function configureQuick(ai,level){return configure(ai,level,QUICK);}
function configure(ai,level,tiers=TIERS){
 if(ai.m.courtMode==='3d'||!TIERS[level])return ai;
 const t=tiers[level];ai.nativeTier=t;ai.L={...ai.L,...t};ai.SL={...ai.SL,interval:t.interval,chance:t.chance,combo:t.combo};
 const old={};for(const k of['update','moveTo','makePlan','decideShot','castId','press','thinkPre'])old[k]=ai[k];
 let point='',casts=0,nextSkill=0,pending=null;
 ai.update=function(dt){
  const key=this.m.score.join(':');if(key!==point){point=key;casts=0;pending=null;nextSkill=this.m.time+t.skillGap*.5;}
  // Count confirmed casts, never failed proposals. Multi-stage releases stay usable.
  if(pending){if(this.p.skillCd>0||this.p.energy<pending.energy){casts++;nextSkill=this.m.time+t.skillGap;}pending=null;}
  return old.update.call(this,dt);
 };
 ai.moveTo=function(...args){old.moveTo.apply(this,args);const inp=this.m.inputs[this.i];inp.move=Math.max(-t.move,Math.min(t.move,inp.move));};
 ai.makePlan=function(){
  const error=this.err;old.makePlan.call(this);if(level==='easy'||level==='normal')this.err=error;
  if(this.plan)this.plan.replanAt=this.m.time+t.replan;
 };
 ai.decideShot=function(pl){
  const btn=old.decideShot.call(this,pl);
  if(btn==='smash'&&(level==='easy'||Math.random()>t.attack)){
    this.shotMod=this.tactic==='pace'?.68:0;
    return Math.abs(this.opponent().x)>3.6||this.tactic==='net'?'drop':'clear';
  }
  return btn;
 };
 ai.press=function(btn,aim){
  if(level==='easy'&&btn==='smash')btn='clear';
  if(level==='easy'&&btn==='jump')return;
  return old.press.call(this,btn,aim);
 };
 ai.castId=function(id,aim){
  const m=this.m,p=this.p,release=m.shuttle.ctl?.o===this.i&&({hongxian:'tether',yueliang:'orbit',huichao:'rewind',youyou:'yoyo',dixia:'schoolRoll'})[id]===m.shuttle.ctl.k||['shensuo','youyou','xuanpai'].includes(id)&&m.ents.some(e=>e.o===this.i&&['pole','yoyo','spin'].includes(e.k));
  const ready=!!m.recast&&m.skillsOn&&requireReady(m,p,id);
  const preparation=m.phase==='serve'&&(level==='hard'||level==='nightmare');
  const skilled=level==='hard'||level==='nightmare';
  const followUp=skilled && this.lastSkill && this.lastSkill!==id && (m.shuttle.selfToss===this.i || m.shuttle.ctl?.o===this.i || m.ents.some(e=>e.o===this.i&&e.sid===this.lastSkill&&e.t>0));
  if(!release&&!ready&&(pending||casts>=t.skillLimit||!preparation&&!followUp&&(m.time<nextSkill||m.rally<t.opening)))return false;
  const used=old.castId.call(this,id,aim);if(used&&!release&&!ready)pending={energy:p.energy};return used;
 };
 ai.thinkPre=function(){if(level==='easy'||level==='normal')return;return old.thinkPre.call(this);};
 return ai;
}
function requireReady(m,p,id){const Y=typeof GameGlobal!=='undefined'?GameGlobal.YY:globalThis.YY;return !!Y?.skillRecastReady?.(m,p,id);}
module.exports={TIERS,configure,configureQuick};
