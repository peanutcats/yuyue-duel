'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const clone=v=>JSON.parse(JSON.stringify(v));
function arena(space=false,side=0){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet('zhuzhu');const m=new(space?Y.Match3D:Y.Match)({skills:kits});m.phase='rally';for(const p of m.players){p.x=p.side*3;p.z=0;p.stamina=100;p.energy=100;}return{m,p:m.players[side],o:m.players[1-side]};}
function stroke(m,p,q=.9,{y=2.3,context={},flight=null,selfToss=-1,tossSkill=null}={}){
 Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,crossedNet:true,lastHitter:1-p.idx,x:p.x+p.dir*.5,y,z:p.z||0,vx:-p.dir*8,vy:-1,vz:0,speed:8,shot:'drive',selfToss,tossSkill,clubShot:flight});
 const c={incomingSpeed:8,...context},quality=m.skHitQ(p,q,c),shot={type:'clear',vx:p.dir*10,vy:8,vz:0};m.skShot(p,shot,c);Object.assign(m.shuttle,shot);m.afterHit(p,shot,quality,c);return c;
}
function attach(m,p,o,extra={}){Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,lastHitter:p.idx,crossedNet:true,selfToss:-1,x:o.x,y:.7,z:o.z||0,vx:p.dir*2,vy:-2,vz:0,...extra});const s=m.shuttle;s.clubShot=extra.clubShot||{owner:p.idx,at:m.time,ink:true};}
for(const space of[false,true])for(const side of[0,1]){
 const label=`${space?'3D':'2D'} side ${side}`;
 test(label+' accumulates two perfect strokes and inks the following successful return',()=>{
  const {m,p}=arena(space,side);stroke(m,p,.849);assert.ok(!p.cnt.club.inkCount);stroke(m,p,.85);assert.equal(p.cnt.club.inkCount,1);stroke(m,p,.6);assert.equal(p.cnt.club.inkCount,1);stroke(m,p,.95);assert.equal(p.cnt.club.inkReady,true);assert.equal(p.cnt.club.inkCount,0);assert.ok(!m.shuttle.clubShot?.ink);
  stroke(m,p,.5);assert.equal(m.shuttle.clubShot.ink,true);assert.equal(p.cnt.club.inkReady,false);assert.equal(p.cnt.club.inkCount,0);
  for(let i=0;i<2;i++)stroke(m,p);stroke(m,p);assert.equal(m.shuttle.clubShot.ink,true);assert.equal(p.cnt.club.inkCount,1);
 });
 test(label+' ink progress and readiness survive points while invalid hits and whiffs do not spend them',()=>{
  const {m,p,o}=arena(space,side);stroke(m,p);m.scorePoint(o.x);m.resetPoint(false);assert.equal(p.cnt.club.inkCount,1);m.phase='rally';stroke(m,p);assert.equal(p.cnt.club.inkReady,true);
  for(const context of[{serve:true},{device:true},{ownSide:true}]){stroke(m,p,.9,{context});assert.equal(p.cnt.club.inkReady,true);assert.equal(p.cnt.club.inkCount,0);assert.ok(!m.shuttle.clubShot?.ink);}
  stroke(m,p,.9,{selfToss:p.idx,tossSkill:'gongdan'});assert.equal(p.cnt.club.inkReady,true);assert.equal(p.cnt.club.inkCount,0);assert.ok(!m.shuttle.clubShot?.ink);
  m.shuttle.live=false;p.swing=null;p.cooldown=0;m.beginSwing(p,'clear');m.updatePlayer(p,Y.C.DT);assert.equal(p.cnt.club.inkReady,true);
  m.scorePoint(o.x);m.resetPoint(false);assert.equal(p.cnt.club.inkReady,true);m.resetPoint(true);assert.ok(!p.cnt.club.inkReady);assert.ok(!p.cnt.club.inkCount);
 });
 test(label+' a slide catches a reachable incoming shuttle and leaves a free inked recall',()=>{
  const {m,p}=arena(space,side),s=m.shuttle,slot=p.kit.act.indexOf('liubai');
  p.x=p.side*4.4;
  const origin={x:p.x,z:p.z};
  if(space)m.inputs[side].strafe=.8;
  Object.assign(s,{x:p.x+p.dir*(space?.45:1.8),y:1.95,z:space?1.6:0,
    vx:p.side*(space?1.1:3),vy:.3,vz:0,speed:3,shot:'drive',
    live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-side,selfToss:-1,ctl:null});
  m.rePred();
  assert.ok(m.ringError(p,s)>m.reachFor(p));
  assert.ok(m.useSkill(p,slot,space?null:{aim:{x:1,y:0}}));
  assert.equal(Y.clubInkCharges(p),1);
  assert.equal(p.cnt.club.silhouette.t,2);
  m.inputs[side].strafe=0;
  for(let i=0;i<35&&!m.hitCount;i++)m.step(Y.C.DT);
  assert.equal(m.hitCount,1);
  assert.equal(m.events.findLast(e=>e.type==='hit').skill,'liubai');
  assert.equal(m.shuttle.clubShot.ink,true);
  assert.ok(p.cnt.club.decoy);
  assert.equal(Y.clubInkCharges(p),0);
  assert.equal(m.clubReady(p,'liubai'),null);
  assert.equal(Y.skillState(m,p,'liubai').recast,true);
  assert.ok(Math.hypot(p.x-origin.x,p.z-origin.z)>.25);

  const remote=arena(space,side).m;
  Y.skUnpack(remote,null,clone(Y.skPack(m)),1);
  assert.equal(Y.skillState(remote,remote.players[side],'liubai').recast,true);
  assert.deepEqual(remote.players[side].cnt.club.silhouette,p.cnt.club.silhouette);
  while(p.skillCd>0)m.step(Y.C.DT);
  p.energy=0;
  assert.ok(m.useSkill(p,slot));
  assert.deepEqual({x:p.x,z:p.z},origin);
  assert.equal(Y.clubInkCharges(p),1);
  assert.equal(p.energy,0);
  assert.equal(Y.skillState(m,p,'liubai').recast,false);
  assert.equal(m.useSkill(p,slot),false);
 });
 test(label+' slide cannot hit across the net and recall expires after two rally seconds',()=>{
  const {m,p}=arena(space,side),s=m.shuttle,slot=p.kit.act.indexOf('liubai');
  p.x=p.side*Y.C.X_NEAR; p.z=0;
  const x=p.x;
  Object.assign(s,{x:p.dir*.1,y:1.75,z:0,vx:0,vy:2,vz:0,speed:2,shot:'drive',
    live:true,held:false,netHit:false,crossedNet:false,lastHitter:1-side,selfToss:-1,ctl:null});
  assert.ok(m.useSkill(p,slot,space?null:{aim:{x:-1,y:0}}));
  for(let i=0;i<30;i++)m.step(Y.C.DT);
  assert.equal(m.hitCount,0);
  assert.ok(Math.abs(p.x-x)>.5);
  m.skStep(1.76);
  p.energy=0;p.skillCd=0;
  assert.equal(Y.skillState(m,p,'liubai').recast,false);
  assert.equal(m.useSkill(p,slot),false);
  assert.equal(Y.clubInkCharges(p),1);
 });
 test(label+' an opposing return bursts ink once at impact after resolving the unchanged stroke',()=>{
  for(const y of [.7,1.6,2.4]){
   const {m,p,o}=arena(space,side),base=arena(space,side),flight={owner:p.idx,at:0,ink:true};
   stroke(m,o,.7,{y,flight});stroke(base.m,base.o,.7,{y});
   assert.equal(flight.ink,false);assert.ok(p.cnt.club.inkBurst);assert.equal(p.cnt.club.inkBurst.y,y);assert.equal(p.cnt.club.inkBurst.x,o.x+o.dir*.5);assert.equal(p.cnt.club.inkBurst.z,o.z||0);
   assert.equal(o.cnt.club.inkBlind.t,.85);assert.equal(m.events.filter(e=>e.inkBurst).length,1);assert.equal(m.shuttle.clubShot,null);assert.equal(m.shuttle.lastHitter,o.idx);
   for(const key of ['x','y','z','vx','vy','vz','shot','lastHitter'])assert.equal(m.shuttle[key],base.m.shuttle[key],key);assert.deepEqual(m.score,base.m.score);
   m.touchShuttle(o,'clear','再次碰球','youyou');assert.equal(m.events.filter(e=>e.inkBurst).length,1);
  }
 });
 test(label+' uninterrupted flight and landing never burst, regardless of distance or height',()=>{
  const {m,p,o}=arena(space,side),baseline=arena(space,side);attach(m,p,o,{x:o.side*.2,y:1.8,vx:p.dir*10,vy:3});Object.assign(baseline.m.shuttle,clone(m.shuttle),{clubShot:null});m.rePred();baseline.m.rePred();
  for(let i=0;i<480&&m.phase==='rally';i++){m.step(Y.C.DT);assert.ok(!p.cnt.club.inkBurst);assert.ok(!o.cnt.club.inkBlind);}for(let i=0;i<480&&baseline.m.phase==='rally';i++)baseline.m.step(Y.C.DT);
  assert.equal(m.phase,'point');assert.equal(m.events.filter(e=>e.inkBurst).length,0);assert.deepEqual(m.score,baseline.m.score);assert.equal(m.shuttle.clubShot,null);
 });
 test(label+' whiffs and invalid contacts preserve ink without causing a burst',()=>{
  const {m,p,o}=arena(space,side);attach(m,p,o);m.rePred();m.shuttle.x=o.x+o.dir*3;o.swing=null;o.cooldown=0;m.beginSwing(o,'clear');m.updatePlayer(o,.5);assert.ok(m.shuttle.clubShot.ink);assert.ok(!p.cnt.club.inkBurst);
  for(const extra of [{held:true},{netHit:true},{live:false},{lastHitter:o.idx},{selfToss:o.idx},{x:p.x}]){attach(m,p,o,extra);assert.equal(m.clubInkContact(o),null);assert.equal(m.shuttle.clubShot.ink,true);}
  for(const c of [{serve:true},{ownSide:true}]){attach(m,p,o);assert.equal(m.clubInkContact(o,c),null);assert.ok(m.shuttle.clubShot.ink);}
  attach(m,p,o);assert.equal(m.clubInkContact(p),null);m.skillsOn=false;assert.equal(m.clubInkContact(o),null);m.skillsOn=true;m.phase='point';assert.equal(m.clubInkContact(o),null);assert.ok(!p.cnt.club.inkBurst);
 });
 test(label+' opposing device contacts burst, with blindness limited to the real impact radius',()=>{
  for(const method of ['return','touch'])for(const near of [true,false]){
   const {m,p,o}=arena(space,side);attach(m,p,o,{x:o.x+o.side*(near?.5:2.1),y:1.6});
   if(method==='touch')m.touchShuttle(o,'lift','技能触球','youyou',.8);else m.afterHit(o,{type:'clear',vx:o.dir*8,vy:6,vz:0},.8,{device:true});
   assert.ok(p.cnt.club.inkBurst);assert.equal(!!o.cnt.club.inkBlind,near);assert.equal(m.shuttle.clubShot,null);assert.equal(m.events.filter(e=>e.inkBurst).length,1);
  }
 });
 test(label+' blindness is per observer, hides AI prediction and expires without restricting movement',()=>{
  const {m,p,o}=arena(space,side);stroke(m,o,.7,{y:1.6,flight:{owner:p.idx,at:0,ink:true}});
  assert.equal(Y.clubVisibility(m,o.idx).hidden,false);assert.equal(Y.clubVisibility(m,p.idx).hidden,false);assert.equal(Y.clubVisibility(m,null).hidden,false);assert.equal(Y.clubHintHidden(m,p.idx),false);
  const ai=Y.createAI(m,o.idx,'hard','lingfeng'),prediction=m.pred;ai.plan={leave:true};m.pred=new Proxy({},{get(){throw Error('blinded AI read prediction');}});ai.update(Y.C.DT);assert.equal(ai.blindClub,true);assert.ok(Number.isFinite(ai.blindStand.x+ai.blindStand.z));assert.ok(Number.isFinite(m.inputs[o.idx].move+(m.inputs[o.idx].strafe||0)));assert.equal(m.mods(o).move,1);assert.equal(m.mods(o).noSwing,0);assert.equal(Y.clubHintHidden(m,o.idx),true);m.pred=prediction;m.skStep(1.7);assert.equal(Y.clubHintHidden(m,o.idx),false);
 });
}
test('switching the prepared cinnabar line leaves ink and energy intact',()=>{
 const {m,p}=arena();
 p.kit=Y.skillSet('zhuzhu',['luokuan']);
 assert.ok(m.useSkill(p,0));
 const energy=p.energy;
 p.skillCd=0;
 assert.ok(m.useSkill(p,0));
 assert.equal(p.energy,energy);
 assert.equal(Y.clubInkCharges(p),1);
});
test('3D blast radius includes the true lateral lane and packed snapshots preserve impact and per-seat blindness',()=>{
 const {m,p,o}=arena(true);attach(m,p,o,{z:2.1,y:1.6});m.touchShuttle(o,'lift','远处装置','youyou');assert.ok(p.cnt.club.inkBurst);assert.ok(!o.cnt.club.inkBlind);assert.equal(p.cnt.club.inkBurst.z,2.1);
 o.z=.4;stroke(m,o,.7,{y:1.6,flight:{owner:p.idx,at:0,ink:true}});p.cnt.club.inkCount=1;p.cnt.club.inkReady=true;
 const view={skillsOn:true,phase:'rally',shuttle:{...m.shuttle},players:m.players.map(p=>({idx:p.idx,side:p.side,dir:p.dir,x:p.x,y:p.y,z:p.z}))};Y.skUnpack(view,null,clone(Y.skPack(m)),1);assert.deepEqual(view.players[0].cnt.club,p.cnt.club);assert.equal(view.shuttle.clubShot,null);assert.equal(Y.clubVisibility(view,1).hidden,false);assert.ok(Y.clubHintHidden(view,1));assert.equal(Y.clubVisibility(view,0).hidden,false);
 m.skillsOn=false;assert.equal(Y.clubVisibility(m,1).hidden,false);Y.skUnpack(view,Y.skPack(m),0,1);assert.deepEqual(view.players[1].cnt,{});
});
test('every active pairing carries ink until contact, and both Zhuzhu players can exchange distinct inked strokes',()=>{
 for(const pair of [['feibai','liubai'],['feibai','luokuan'],['liubai','luokuan']]){const {m,p,o}=arena();p.kit=Y.skillSet('zhuzhu',pair);for(let i=0;i<2;i++)stroke(m,p);for(const id of pair)m.cast(p,id);stroke(m,p);assert.equal(m.shuttle.clubShot.ink,true);assert.equal(Y.clubInkCharges(p),2);if(pair.includes('feibai'))assert.equal(m.shuttle.clubShot.hide,.26);if(pair.includes('liubai'))assert.equal(p.cnt.club.decoy.t,.6);stroke(m,o,.7,{y:1.6,flight:m.shuttle.clubShot});assert.ok(p.cnt.club.inkBurst);assert.ok(o.cnt.club.inkBlind);}
 const {m,p,o}=arena(true);o.kit=Y.skillSet('zhuzhu');o.passive='moyun';o.cnt.club.inkReady=true;stroke(m,o,.7,{y:1.6,flight:{owner:p.idx,at:0,ink:true}});assert.equal(m.shuttle.clubShot.owner,o.idx);assert.equal(m.shuttle.clubShot.ink,true);assert.ok(o.cnt.club.inkBlind);stroke(m,p,.7,{y:1.6,flight:m.shuttle.clubShot});assert.equal(m.events.filter(e=>e.inkBurst).length,2);assert.ok(p.cnt.club.inkBlind);
});
test('native 2D and 3D racket drips follow only an eligible charged racket and drawing stays simulation-pure',()=>{
 const h=require('./wechat-test-harness').loadGame();try{
  const Y=h.YY,r=h.app.R,g=r.ctx;let calls=0;const wet=Y.SkillFX.inkRacket;Y.SkillFX.inkRacket=(...args)=>{calls++;wet(...args);};const random=Y.rand;Y.rand=()=>{throw Error('ink renderer used match RNG');};
  for(const spatial of[false,true])for(const side of[0,1])for(const quality of[0,1]){
   const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet('zhuzhu');const m=new(spatial?Y.Match3D:Y.Match)({skills:kits}),p=m.players[side];m.phase='rally';m.shuttle.selfToss=-1;m.looks=[Y.lookOf('zhuzhu'),Y.lookOf('zhuzhu')];p.cnt.club.inkReady=true;r.quality=quality;r.time=2;
   const v=new Y.CourtView3D(r);v.time=2;const before=JSON.stringify(m),start=calls;
   Y.drawCharacter(g,p,m.looks[side],r.charOpts(p,m));v.player(g,p,m);assert.equal(calls,start+2);assert.equal(JSON.stringify(m),before);
   v.player(g,p,m,true);assert.equal(calls,start+2,'decoy never advertises real charge');
   for(const phase of['serve','point']){m.phase=phase;assert.equal(Y.clubInkReady(m,p),false);}m.phase='rally';m.shuttle.selfToss=p.idx;assert.equal(Y.clubInkReady(m,p),false);m.shuttle.selfToss=-1;m.skillsOn=false;assert.equal(Y.clubInkReady(m,p),false);m.skillsOn=true;p.cnt.club.inkReady=false;
   Y.drawCharacter(g,p,m.looks[side],r.charOpts(p,m));v.player(g,p,m);assert.equal(calls,start+2,'successful return removes the drip cue');
  }Y.rand=random;
 }finally{h.app.destroy();}
});
