'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const clone=x=>JSON.parse(JSON.stringify(x));
function arena(space,seat=0,act=['dixia','chuanmen']){
 const kits=[Y.skillSet('lingfeng'),Y.skillSet('canglan')];kits[seat]=Y.skillSet('pupil',act);
 const m=new(space?Y.Match3D:Y.Match)({skills:kits,stats:[{},{}]});m.phase='rally';m.shuttle.live=false;
 const p=m.players[seat],o=m.players[1-seat];p.x=p.side*1.6;p.z=0;o.x=o.side*2;o.z=0;p.energy=100;p.stamina=60;return{m,p,o};
}
const use=(m,p,id,aim)=>{p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});};
function run(m,t){for(let i=0;i<Math.ceil(t/Y.C.DT);i++)m.step(Y.C.DT);}
function incoming(m,p,{x=p.x+p.dir*.5,y=1.3,z=p.z||0,crossedNet=true}={}){Object.assign(m.shuttle,{x,y,z,vx:-p.dir*4,vy:0,vz:0,live:true,held:false,lastHitter:1-p.idx,crossedNet,netHit:false,ctl:null,selfToss:-1,speed:4,shot:'clear'});m.rePred();}
function hit(m,p){const shot={type:'drop',vx:p.dir*7,vy:5,vz:0},ctx={};m.skShot(p,shot,ctx);Object.assign(m.shuttle,shot);m.afterHit(p,shot,.9,ctx);return ctx;}
for(const space of [false,true])for(const seat of [0,1]){
 const label=`${space?'3D':'2D'} seat ${seat}`;
 test(label+' low shot rolls below the net, cannot be struck or score while rolling, recast pops close and can be returned',()=>{
  const {m,p,o}=arena(space,seat);assert.ok(use(m,p,'dixia'));incoming(m,p);hit(m,p);
  assert.equal(m.shuttle.ctl.k,'schoolRoll');assert.equal(m.shuttle.lastHitter,p.idx);assert.equal(m.shuttle.netHit,false);
  const energy=p.energy;assert.ok(use(m,p,'dixia'));assert.equal(p.energy,energy);
  run(m,.35);assert.equal(m.phase,'rally');assert.ok(m.shuttle.ctl);assert.equal(m.score[0]+m.score[1],0);
  run(m,.4);assert.equal(m.shuttle.ctl,null);assert.ok(m.shuttle.crossedNet);assert.ok(m.shuttle.x*p.dir<1.5);assert.equal(p.cnt.school.last,'dixia');
  // A real ordinary stroke can return the popped ball, using the same contact path as a player.
  o.x=m.shuttle.x-o.dir*Y.C.ARM;o.z=m.shuttle.z||0;m.shuttle.y=Y.C.SHOULDER;o.swing={t:Y.C.SW_SWEET,btn:'clear',kind:'under',dur:.4,hit:false,prevE:99};
  assert.equal(m.checkContact(o,Y.C.DT,null),true);assert.equal(m.shuttle.lastHitter,o.idx);assert.equal(m.shuttle.ctl,null);
 });
 test(label+' late recast changes pop depth, high contacts keep preparation, and opponent lanes remain physical',()=>{
  const {m,p}=arena(space,seat);use(m,p,'dixia');incoming(m,p,{y:2.6});hit(m,p);assert.ok(p.cnt.school.ready>0);assert.equal(m.shuttle.ctl,null);
  incoming(m,p);hit(m,p);run(m,.6);assert.ok(use(m,p,'dixia'));const at=m.shuttle.ctl.popX;assert.ok(at*p.dir>1.6);run(m,.4);assert.equal(m.shuttle.ctl,null);assert.ok(m.shuttle.x*p.dir>1.6);
 });
 test(label+' visit is a limited crossing, cannot hit its own ball or an old return, then accepts a fresh rival return and goes home',()=>{
  const {m,p,o}=arena(space,seat);m.hitCount=2;assert.ok(use(m,p,'chuanmen'));run(m,.31);
  assert.equal(p.side,seat?1:-1);assert.ok(p.x*p.dir>0);assert.equal(p.cnt.school.visit.phase,'visit');
  incoming(m,p,{crossedNet:false});assert.equal(m.contactAllowed(p,m.shuttle),false);
  m.hitCount++;m.shuttle.lastHitter=p.idx;assert.equal(m.contactAllowed(p,m.shuttle),false);
  m.shuttle.lastHitter=o.idx;assert.equal(m.contactAllowed(p,m.shuttle),true);
  const result=hit(m,p);assert.equal(result.schoolSteal,true);assert.equal(m.shuttle.lastHitter,p.idx);assert.equal(m.shuttle.crossedNet,true);
  m.shuttle.live=false;run(m,.3);assert.ok(p.x*p.side>0);assert.equal(p.cnt.school.visit,undefined);assert.equal(p.cnt.school.last,'chuanmen');
 });
 test(label+' manual return and timeout preserve side, score and re-entry checks',()=>{
  const {m,p}=arena(space,seat);p.x=p.side*4;const e=p.energy;assert.equal(use(m,p,'chuanmen'),false);assert.equal(p.energy,e);
  p.x=p.side*1.5;use(m,p,'chuanmen');run(m,.32);assert.ok(use(m,p,'chuanmen'));run(m,.3);assert.ok(p.x*p.side>0);assert.equal(p.cnt.school.visit,undefined);
  p.energy=100;use(m,p,'chuanmen');run(m,2.5);assert.ok(p.x*p.side>0);assert.equal(p.cnt.school.visit,undefined);assert.deepEqual(m.score,[0,0]);
 });
 test(label+' seat marks wait, move only grounded occupants, permit swings, and jumping or leaving avoids them',()=>{
  for(const dodge of ['none','jump','walk']){
   const {m,p,o}=arena(space,seat,['dixia','huanzuo']);assert.ok(use(m,p,'huanzuo'));const mark=clone(p.cnt.school.seat);run(m,.55);assert.equal(o.cnt.school?.seatMove,undefined);
   if(dodge==='jump'){o.y=1;o.onGround=false;o.vy=3;}if(dodge==='walk')o.x+=o.side*1.3;
   run(m,.12);
   if(dodge==='none'){assert.ok(o.cnt.school.seatMove);assert.equal(m.mods(o).noSwing,0);run(m,.3);assert.ok(Math.abs(o.x-mark.to)<.05);assert.equal(p.cnt.school.last,'huanzuo');}
   else {assert.equal(o.cnt.school?.seatMove,undefined);assert.equal(p.cnt.school.last,null);}
  }
 });
 test(label+' alternating success rewards capped at three, preparation persists across points, moving exceptions end',()=>{
  const {m,p,o}=arena(space,seat,['dixia','huanzuo']);p.energy=10;p.stamina=10;
  m.schoolSuccess(p,'dixia');assert.equal(p.energy,10);run(m,.2);const remaining=p.cnt.school.excited;m.schoolSuccess(p,'dixia');assert.equal(p.cnt.school.excited,remaining);
  for(const id of ['huanzuo','dixia','huanzuo','dixia','huanzuo'])m.schoolSuccess(p,id);
  assert.equal(p.energy,28);assert.equal(p.cnt.school.rewards,3);assert.equal(p.cnt.school.quick,8);
  p.cnt.school.ready=5;incoming(m,p);m.shuttle.lastHitter=o.idx;m.scorePoint(p.x);m.resetPoint(false);
  assert.equal(p.cnt.school.ready,5);assert.equal(p.cnt.school.rewards,0);assert.ok(p.cnt.school.excited>0);assert.equal(m.shuttle.ctl,null);
  m.resetPoint(true);assert.equal(p.cnt.school.ready,0);assert.equal(p.cnt.school.last,null);
 });
 test(label+' room snapshots contain complete roll, seat and visit state without aliases',()=>{
  const {m,p}=arena(space,seat,['dixia','huanzuo']);use(m,p,'huanzuo');use(m,p,'dixia');incoming(m,p);hit(m,p);run(m,.2);
  const wire=clone(Y.skPack(m)),view={players:[{},{}],shuttle:{}};Y.skUnpack(view,null,wire,1);
  assert.deepEqual(view.players[seat].cnt.school,p.cnt.school);assert.deepEqual(view.shuttle.ctl,m.shuttle.ctl);
  view.players[seat].cnt.school.seat.t=99;assert.notEqual(p.cnt.school.seat.t,99);Y.skUnpack(view,null,0,1);assert.equal(view.players[seat].cnt.school,undefined);
 });
}
test('skills off and failed activations cannot alter movement or consume energy',()=>{
 const {m,p}=arena(false);m.skillsOn=false;p.x=p.side*.46;m.inputs[p.idx].move=1;run(m,.3);assert.ok(p.x*p.side>=Y.C.X_NEAR);assert.equal(use(m,p,'dixia'),false);assert.equal(p.energy,100);
});

for(const space of[false,true])for(const seat of[0,1])test(`${space?'3D':'2D'} seat ${seat}: actual swept swing intercepts after crossing without allowing a second own touch`,()=>{
 const {m,p,o}=arena(space,seat);use(m,p,'chuanmen');run(m,.3);m.hitCount++;
 incoming(m,p,{x:p.x+p.dir*(Y.C.ARM+.30),y:Y.C.SHOULDER,crossedNet:false});m.shuttle.vx=-p.dir*3;m.shuttle.vy=2.3;m.rePred();
 m.handlePress(p,{btn:'clear'});run(m,.3);
 assert.ok(m.events.some(e=>e.type==='hit'&&e.p===seat&&e.skill==='chuanmen'),'normal input reaches real contact');
 assert.equal(p.cnt.school.last,'chuanmen');assert.ok(!p.cnt.school.visit||p.cnt.school.visit.phase==='return');
 assert.equal(m.shuttle.lastHitter,p.idx);assert.ok(m.shuttle.crossedNet);assert.ok(!m.shuttle.netHit);
 run(m,.3);assert.ok(p.x*p.side>0);
});

test('all three pairs produce stable real AI matches with the same controls and finite timers',()=>{
 require('../js/ai');require('../js/court3d-ai');const original=Math.random;let seed=329;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{for(const space of[false,true])for(const pair of[['dixia','chuanmen'],['dixia','huanzuo'],['chuanmen','huanzuo']]){
  const m=new(space?Y.Match3D:Y.Match)({skills:[Y.skillSet('pupil',pair),Y.skillSet('dong')],stats:[Y.buildStats({char:'pupil'}),Y.buildStats({char:'dong'})],target:7,cap:9});
  const ais=[Y.createAI(m,0,'hard','pupil'),Y.createAI(m,1,'hard','dong')],uses=new Set();
  for(let n=0;n<7200&&m.phase!=='over';n++){
   for(const ai of ais)ai.update(Y.C.DT);m.step(Y.C.DT);
   for(const e of m.events.splice(0))if(e.type==='skill'&&e.p===0)uses.add(e.id);
   assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+(p.z||0)+p.energy+p.stamina)));assert.ok(m.ents.length<90);
   for(const p of m.players)if(!p.cnt.school?.visit)assert.ok(p.x*p.side>=Y.C.X_NEAR-1e-6);
  }
  assert.ok(uses.size>0,`${space} ${pair} must cast`);assert.ok(m.hitCount>4,`${space} ${pair} rallies actually happen`);assert.ok(m.score[0]+m.score[1]>0);
 }}finally{Math.random=original;}
});

test('native catalogue, demonstrations and chalk effects render finite coordinates without changing match state',()=>{
 const h=require('./wechat-test-harness').loadGame();try{
  const {app:a,YY:Y}=h;assert.equal(Y.Profile.has('char','pupil'),false);Y.Profile.d.tournament.progress.marks=150;assert.ok(Y.Profile.buyChar('pupil').ok);assert.ok(Y.Profile.choose('char','pupil'));
  for(const id of ['kejian','dixia','chuanmen','huanzuo'])for(const mode of['2d','3d']){
   a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode=mode;for(const t of[.2,2.5,4.7]){a.ui.info.time=t;a.ui.draw();}assert.equal(Y.skillGuide(id,mode).steps.length,3);
  }
  const g=a.R.ctx,log=[];for(const name of['moveTo','lineTo','ellipse','arc','fillText']){const old=g[name];g[name]=(...args)=>{const numbers=name==='fillText'?args.slice(1):args.filter(v=>typeof v==='number');assert.ok(numbers.every(Number.isFinite),`${name} ${args}`);log.push(name);return old(...args);};}
  const m=new Y.Match({skills:[Y.skillSet('pupil',['dixia','huanzuo']),Y.skillSet('canglan')]}),p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,1);p.cnt.school.excited=5;p.cnt.school.ready=3;
  const before=JSON.stringify(m);Y.SkillFX.schoolCourt(g,m,(x,y,z)=>a.R.P(x,y,z),1);Y.SkillFX.top(a.R,g,m,{},.01);assert.equal(JSON.stringify(m),before);assert.ok(log.includes('fillText'));
 }finally{h.app.destroy();}
});

test('purchased pupil persists across saves, retains per-character loadouts, and has weaker power in authoritative friend rooms',()=>{
 const {loadGame}=require('./wechat-test-harness'),h=loadGame();try{
  const Y=h.YY;Y.Profile.d.tournament.progress.marks=150;assert.ok(Y.Profile.buyChar('pupil').ok);
  Y.Profile.choose('char','canglan');Y.Profile.setKit('canglan',['tongyin','huichao']);Y.Profile.save();
  const restored=loadGame({storage:h.storage});try{assert.ok(restored.YY.Profile.has('char','pupil'));assert.equal(restored.YY.Profile.sel.char,'canglan');assert.deepEqual(clone(restored.YY.Profile.kit('canglan')),['tongyin','huichao']);}finally{restored.app.destroy();}
 }finally{h.app.destroy();}
 const {Rooms,YY}=require('../server/rooms'),rooms=new Rooms({clock:()=>0}),socket=()=>({readyState:1,bufferedAmount:0,send(){}}),a=socket(),b=socket();
 rooms.create(a,{char:'pupil',kit:['dixia','huanzuo']});rooms.join(b,{room:a.slot.room.code,char:'lingfeng'});const room=a.slot.room;rooms.ready(a.slot,{ready:true,revision:room.revision});rooms.ready(b.slot,{ready:true,revision:room.revision});rooms.start(room);
 assert.ok(Math.abs(room.match.players[0].st.power-.82)<1e-9);assert.ok(Math.abs(room.match.players[0].st.accel-1.14)<1e-9);assert.equal(room.match.players[1].st.power,1);assert.equal(YY.PHYSICS_VERSION,h.YY.PHYSICS_VERSION);
});
