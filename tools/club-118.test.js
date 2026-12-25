'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
require('../js/ai');require('../js/court3d-ai');
const ids=['zhuzhu','sun','dong'];
const copy=v=>JSON.parse(JSON.stringify(v));
function game(id,acts,spatial=false,side=0){
 const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[side]=Y.skillSet(id,acts);
 const m=new(spatial?Y.Match3D:Y.Match)({skills});m.phase='rally';m.shuttle.live=false;
 for(const p of m.players){p.x=p.side*3;p.energy=100;p.stamina=50;}return m;
}
function use(m,p,id){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id));}
function incoming(m,p,y=2.3){Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1,lastHitter:1-p.idx,x:p.x+p.dir*.5,y,z:p.z||0,vx:-p.dir*18,vy:-1,vz:0,speed:18,shot:'drive'});}
function hit(m,p,type='clear',{q=.9,y=2.3,shot=null,ctx={}}={}){
 incoming(m,p,y);let v;
 if(m.courtMode==='3d')v=Y.solveShot3D(m.shuttle,{x:p.dir*(type==='drop'?1.5:5),z:1.2},type,1,m.physEnv());
 else{const a=m.launchFrom(m.shuttle.x,y,p.dir,type==='drop'?20:48,type==='drop'?1.5:5,.15);v={vx:a[0],vy:a[1]};}
 const s={type,...v,...shot},c={incomingSpeed:18,...ctx};m.skShot(p,s,c);Object.assign(m.shuttle,{vx:s.vx,vy:s.vy,vz:s.vz||0});m.afterHit(p,s,q,c);return{s,c};
}
function step(m,t){for(let i=0;i<Math.round(t/Y.C.DT);i++){m.shuttle.live=false;m.step(Y.C.DT);}}
function safe(m,p){assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>.25);assert.ok(m.pred.landX*p.dir<m.halfOf(1-p.idx)-.12);if(m.courtMode==='3d')assert.ok(Math.abs(m.pred.landZ)<2.42);}

test('three adult club members have complete kits, recommendations, and persist once unlocked',()=>{
 const h=loadGame();try{const U=h.YY;assert.equal(U.CHARS.length,25);for(const id of ids){
  const c=U.char(id);assert.equal(c.acts.length,3);assert.equal(U.Profile.has('char',id),false);assert.match(c.bio,/\d+ 岁/);
  assert.equal(U.lookOf(id).name,{zhuzhu:'朱朱',sun:'孙大帅',dong:'云衡'}[id]);assert.ok(U.GEAR_RECOMMEND[id]);
  for(const sk of[c.passive,...c.acts]){assert.ok(U.SkillIcons.paths[sk]);assert.equal(U.skillOwner(sk).id,id);assert.ok(U.plainText(U.SKILLS[sk].desc).length<=70);}
  assert.ok(U.Profile.unlock('char',id));
  assert.ok(U.Profile.choose('char',id));U.Profile.setKit(id,c.acts.slice(1));
 }
 U.Profile.d.stages={'0-1':3};U.Profile.save();
 const r=loadGame({storage:h.storage});try{for(const id of ids)assert.ok(r.YY.Profile.has('char',id));assert.equal(r.YY.Profile.stars('0-1'),3);assert.equal(r.YY.Profile.sel.char,'dong');assert.deepEqual([...r.YY.Profile.kit('dong')],['kuorong','rongzai']);}finally{r.app.destroy();}
 }finally{h.app.destroy();}
});
test('movement and defense return to normal on expiry and with skills disabled; snapshots include remaining charges',()=>{
 for(const id of ids){const c=Y.char(id),m=game(id,c.acts.slice(0,2),true),p=m.players[0];for(const sk of p.kit.act)use(m,p,sk);
  const view={players:[{},{}],shuttle:{}};Y.skUnpack(view,null,copy(Y.skPack(m)),1);assert.deepEqual(view.players[0].cnt.club,copy(p.cnt.club));
  m.skillsOn=false;assert.equal(m.mods(p).move,1);assert.equal(m.mods(p).reach,1);m.skillsOn=true;
  step(m,12);assert.equal(Object.keys(p.cnt.club.ready).length,0);assert.equal(m.mods(p).move,1);
 }
});
test('all club pairs participate in live 2D/3D AI rallies without corrupt state or unbounded effects',()=>{
 const random=Math.random;let seed=118;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{for(const spatial of[false,true])for(const id of ids){const acts=Y.char(id).acts;
  for(const pair of[[acts[0],acts[1]],[acts[0],acts[2]],[acts[1],acts[2]]]){
   const m=new(spatial?Y.Match3D:Y.Match)({skills:[Y.skillSet(id,pair),Y.skillSet('lingfeng')]}),ais=[Y.createAI(m,0,'hard',id),Y.createAI(m,1,'hard','lingfeng')];let uses=0;
   for(let t=0;t<3600;t++){m.players[0].energy=100;for(const ai of ais)ai.update(Y.C.DT);m.step(Y.C.DT);
    for(const e of m.events.splice(0))if(e.type==='skill'&&e.p===0)uses++;
    assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+p.vx+p.vy+(p.z||0))));assert.ok(m.ents.length<90);if(m.phase==='over')break;
   }
   assert.ok(uses>0,`${id} ${pair} ${spatial} skill use`);assert.ok(m.hitCount>2||m.score[0]+m.score[1]>0);
  }
 }}finally{Math.random=random;}
});

for(const spatial of [false,true])test((spatial?'3D':'2D')+' two concealed returns are consumed separately and cinnabar marks the corrected landing',()=>{
 const m=game('zhuzhu',['feibai','luokuan'],spatial),p=m.players[0];
 assert.ok(use(m,p,'feibai'));assert.equal(m.clubReady(p,'feibai').n,2);
 hit(m,p);assert.equal(m.clubReady(p,'feibai').n,1);assert.ok(m.shuttle.clubShot.hide>0);
 hit(m,p);assert.ok(!m.clubReady(p,'feibai'));assert.ok(m.shuttle.clubShot.hide>0);
 hit(m,p);assert.ok(!m.shuttle.clubShot?.hide);
 const energy=p.energy;assert.ok(use(m,p,'luokuan'));assert.equal(energy-p.energy,18);
 hit(m,p);const mark=m.entOf('cinnabarMark',0);assert.ok(mark);assert.equal(mark.x,m.shuttle.clubShot.risk.x);
});
