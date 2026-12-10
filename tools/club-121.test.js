'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const clone=v=>JSON.parse(JSON.stringify(v));
function arena(id='sun',skills=null,space=false,side=0){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet(id,skills);const m=new(space?Y.Match3D:Y.Match)({skills:kits});m.phase='rally';for(const p of m.players){p.x=p.side*3;p.z=0;p.energy=100;p.stamina=70;}return{m,p:m.players[side],o:m.players[1-side]};}
function use(m,p,id){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id));}
function hit(m,p,{type='clear',q=.9,y=2.3,ctx={},flight=null,hoop=false}={}){Object.assign(m.shuttle,{live:true,held:false,crossedNet:!hoop,netHit:false,ctl:null,lastHitter:hoop?p.idx:1-p.idx,selfToss:hoop?p.idx:-1,tossSkill:hoop?'gongdan':null,x:p.x+p.dir*.5,y,z:p.z||0,vx:-p.dir*18,vy:-1,vz:0,speed:18,shot:'drive',clubShot:flight});const c={incomingSpeed:18,...ctx},quality=m.skHitQ(p,q,c),v=m.courtMode==='3d'?Y.solveShot3D(m.shuttle,{x:p.dir*5,z:1},type,1,m.physEnv()):(()=>{const[vx,vy]=m.launchFrom(m.shuttle.x,y,p.dir,48,5,.15);return{vx,vy};})();const shot={type,...v};m.skShot(p,shot,c);Object.assign(m.shuttle,shot);m.afterHit(p,shot,quality,c);return{c,shot,q:quality};}
function dashEnd(m,p){m.inputs[p.idx].move=0;m.inputs[p.idx].strafe=0;for(let i=0;i<34;i++){m.time+=Y.C.DT;m.updatePlayer(p,Y.C.DT);}}
for(const space of[false,true])for(const side of[0,1]){
 const name=`${space?'3D':'2D'} side ${side}`;
 test(name+' standing Zhu cue times an actual perfect return and survives a snapshot without changing input',()=>{
  const {m,p}=arena('zhuzhu',null,space,side);p.stamina=100;Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,lastHitter:1-side,crossedNet:true,x:p.x+p.dir*2,y:2.3,z:0,vx:-p.dir*4,vy:-1,vz:0,speed:4});m.rePred();const ball=clone(m.shuttle),inputs=clone(m.inputs);m.clubTiming(p);const cue=p.cnt.club.timing;assert.ok(cue?.stable);assert.ok(cue.pressAt>=-.01&&cue.pressAt<.5);assert.deepEqual(m.inputs,inputs);assert.deepEqual(m.shuttle,ball);
  const view={players:[{},{}],shuttle:{}};Y.skUnpack(view,null,clone(Y.skPack(m)),1);assert.deepEqual(view.players[side].cnt.club.timing,cue);
  while(m.time<cue.pressAt)m.step(Y.C.DT);m.handlePress(p,{btn:'clear'});for(let n=0;n<60&&!m.stats[side].hits;n++)m.step(Y.C.DT);
  assert.ok(m.stats[side].perfect>0,'pressing the cue at a stable station produces a real perfect hit');assert.equal(p.cnt.club.inkCount,1);
 });
 test(name+' Zhu cue is suppressed by concealment, cooldown, wrong lane and skill-off mode',()=>{
  const {m,p,o}=arena('zhuzhu',null,space,side);Object.assign(m.shuttle,{live:true,held:false,lastHitter:o.idx,netHit:false,ctl:null,crossedNet:true,x:p.x+p.dir*1.2,y:2,z:space?2.5:0,vx:-p.dir*4,vy:-1,vz:0,speed:4});m.rePred();m.clubTiming(p);if(space)assert.equal(p.cnt.club.timing,undefined);
  p.cnt.club.inkBlind={t:1,T:1.6};m.pred=new Proxy({},{get(){throw Error('hidden cue consulted prediction');}});m.clubTiming(p);assert.equal(p.cnt.club.timing,undefined);
  delete p.cnt.club.inkBlind;m.skillsOn=false;m.clubTiming(p);assert.equal(p.cnt.club.timing,undefined);m.skillsOn=true;p.cooldown=.3;m.clubTiming(p);assert.equal(p.cnt.club.timing,undefined);
 });
 test(name+' two different styles or three returns charge heat, invalid strokes cannot farm it',()=>{
  const {m,p}=arena('sun',null,space,side);hit(m,p);p.x-=p.dir*1.4;hit(m,p);assert.equal(p.cnt.club.styleBits,Y.SUN_STYLE.step);hit(m,p,{ctx:{device:true}});assert.equal(p.cnt.club.possessions,2);assert.ok(!p.cnt.club.hot);
  hit(m,p,{type:'drop',ctx:{serve:true}});assert.ok(!p.cnt.club.hot);hit(m,p,{type:'drop'});assert.equal(p.cnt.club.hot,true);assert.equal(p.cnt.club.styleBits,0);hit(m,p,{type:'clear'});assert.equal(p.cnt.club.hot,true);assert.equal(p.cnt.club.styleBits,0);
 });
 test(name+' hoop manual return and late buzzer provide linked air/rhythm styles',()=>{
  const {m,p}=arena('sun',['gongdan','kongjie'],space,side);hit(m,p,{hoop:true});assert.equal(p.cnt.club.styleBits,Y.SUN_STYLE.air);use(m,p,'kongjie');m.clubReady(p,'kongjie').t=.6;hit(m,p);assert.equal(p.cnt.club.hot,true);
  // This volley may satisfy several styles, but cannot create two badges at once.
  const other=arena('sun',['kongjie'],space,side),u=other.p;use(other.m,u,'kongjie');other.m.clubReady(u,'kongjie').t=.6;u.onGround=false;u.y=1;hit(other.m,u,{y:3});assert.equal(u.cnt.club.styleBits,Y.SUN_STYLE.air);assert.ok(!u.cnt.club.hot);
 });
 test(name+' hot eurostep has exactly three deliberate moves with no second payment',()=>{
  const {m,p}=arena('sun',['ouzhou'],space,side);p.cnt.club.hot=true;use(m,p,'ouzhou');const cost=p.energy;assert.ok(!p.cnt.club.hot);assert.equal(m.clubReady(p,'ouzhou').steps,2);assert.equal(use(m,p,'ouzhou'),false);dashEnd(m,p);m.inputs[p.idx].move=-1;assert.equal(use(m,p,'ouzhou'),true);dashEnd(m,p);assert.equal(m.clubReady(p,'ouzhou').steps,1);m.inputs[p.idx].move=1;assert.equal(use(m,p,'ouzhou'),true);dashEnd(m,p);assert.equal(m.clubReady(p,'ouzhou').steps,0);assert.equal(use(m,p,'ouzhou'),false);assert.equal(p.energy,cost);assert.ok(p.side*p.x>=Y.C.X_NEAR);
 });
 test(name+' hot backboard catches two opposing balls only and cannot replay its own toss',()=>{
  const {m,p}=arena('sun',['gongdan'],space,side);p.cnt.club.hot=true;use(m,p,'gongdan');const e=m.clubReady(p,'gongdan');assert.equal(e.t,9);assert.equal(e.n,2);
  const drop=()=>{Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,crossedNet:true,lastHitter:1-side,x:e.x,y:1.2,z:e.z,vy:-1});e.warm=0;return m.skShuttle({...m.shuttle,y:1.3});};
  assert.equal(drop(),true);assert.equal(e.n,1);assert.equal(m.skShuttle({...m.shuttle}),false);assert.equal(drop(),true);assert.equal(m.clubReady(p,'gongdan'),null);assert.ok(!p.cnt.club.hot);
 });
 test(name+' hot buzzer has a wider window and no timeout penalty; heat survives only when unspent',()=>{
  const {m,p,o}=arena('sun',['kongjie'],space,side);p.cnt.club.hot=true;m.shuttle.lastHitter=p.idx;m.scorePoint(o.x);m.resetPoint(false);assert.equal(p.cnt.club.hot,true);m.phase='rally';use(m,p,'kongjie');assert.equal(m.clubReady(p,'kongjie').t,6);m.skStep(4.75);const {c}=hit(m,p);assert.ok(c.clubBuzzer&&c.clubRisk);assert.equal(m.clubReady(p,'kongjie'),null);
  p.cnt.club.hot=true;p.energy=100;use(m,p,'kongjie');const stamina=p.stamina;m.skStep(6.01);assert.equal(p.stamina,stamina);m.resetPoint(true);assert.ok(!p.cnt.club.hot);
 });
 test(name+' counterpressure cleanses and recovers without teleporting or cancelling a fresh swing',()=>{
  const {m,p}=arena('dong',['rongzai'],space,side);p.cnt.club.overload={n:2,t:7};p.cnt.club.inkBlind={t:1,T:1.6};p.cooldown=.3;p.swing={hit:true,t:.2,dur:.5};const pos=[p.x,p.y,p.z];assert.ok(use(m,p,'rongzai'));assert.equal(p.cooldown,0);assert.equal(p.swing,null);assert.deepEqual([p.x,p.y,p.z],pos);assert.ok(!p.cnt.club.inkBlind&&!p.cnt.club.overload);assert.ok(m.mods(p).reach>1);const paid=p.energy;assert.equal(use(m,p,'rongzai'),false);assert.equal(p.energy,paid);
  delete p.cnt.club.ready.rongzai;p.swing={hit:false,t:.02,dur:.5};const sw=p.swing;p.energy=100;assert.ok(use(m,p,'rongzai'));assert.equal(p.swing,sw);
 });
 test(name+' counterpressure absorbs one overload, uses cache and preserves a legal flight',()=>{
  const {m,p}=arena('dong',['rongzai'],space,side);p.cnt.club.cache=2;use(m,p,'rongzai');const stam=p.stamina,energy=p.energy;const result=hit(m,p,{q:.2,ctx:{incomingSpeed:14},flight:{owner:1-side,load:true}});assert.equal(result.q,.90);assert.ok(result.c.clubCounter);assert.equal(p.stamina,stam+15);assert.equal(p.energy,energy+Y.C.ENERGY_RETURN+Y.C.ENERGY_PERFECT+4);assert.equal(p.cnt.club.cache,0);assert.ok(!p.cnt.club.overload);assert.equal(m.clubReady(p,'rongzai'),null);assert.ok(m.shuttle.rush>.8&&m.shuttle.clubShot.counter);const target={x:m.pred.landX,z:m.pred.landZ};for(let n=0;n<1200&&m.phase==='rally';n++)m.step(Y.C.DT);assert.equal(m.landMark.inB,true);assert.ok(Math.abs(m.landMark.x-target.x)<.06);if(space)assert.ok(Math.abs(m.landMark.z-target.z)<.06);
 });
 test(name+' counter with overload/fog pairs preserves both effects and snapshots',()=>{
  for(const id of['lingxin','kuorong']){const {m,p}=arena('dong',['rongzai',id],space,side);use(m,p,'rongzai');use(m,p,id);hit(m,p);assert.equal(m.shuttle.clubShot.counter,true);if(id==='lingxin')assert.equal(m.shuttle.clubShot.load,true);else assert.ok(m.clubReady(p,'kuorong'));
   const v={players:[{},{}],shuttle:{}};Y.skUnpack(v,null,clone(Y.skPack(m)),1);assert.equal(v.shuttle.clubShot.counter,true);assert.deepEqual(v.players[side].cnt.club,p.cnt.club);m.resetPoint(false);assert.equal(m.clubReady(p,'rongzai'),null);
  }
 });
}
