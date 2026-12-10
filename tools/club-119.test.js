'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const clone=v=>JSON.parse(JSON.stringify(v));
function game(id,acts,space=false,side=0){const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[side]=Y.skillSet(id,acts);const m=new(space?Y.Match3D:Y.Match)({skills});m.phase='rally';for(const p of m.players){p.x=p.side*3;p.energy=100;p.stamina=100;}return m;}
function use(m,p,id){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id));}
function incoming(m,p,y=2.3){Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1,lastHitter:1-p.idx,x:p.x+p.dir*.5,y,z:p.z||0,vx:-p.dir*18,vy:-1,vz:0,speed:18,shot:'drive'});}
function hit(m,p,type='clear',opt={}){const {q=.9,y=2.3,ctx={},flight=null}=opt;incoming(m,p,y);m.shuttle.clubShot=flight;const c={incomingSpeed:18,...ctx};const quality=m.skHitQ(p,q,c);const v=m.courtMode==='3d'?Y.solveShot3D(m.shuttle,{x:p.dir*(type==='drop'?1.5:5),z:1.2},type,1,m.physEnv()):(()=>{const[vx,vy]=m.launchFrom(m.shuttle.x,y,p.dir,type==='drop'?22:48,type==='drop'?1.5:5,.15);return{vx,vy};})();const shot={type,...v};m.skShot(p,shot,c);Object.assign(m.shuttle,shot);m.afterHit(p,shot,quality,c);return{shot,c,q:quality};}
for(const space of[false,true])for(const side of[0,1]){
 const label=`${space?'3D':'2D'} seat ${side}`;
 test(label+' concealed flight has visible launch, receiver-only blackout and safe reappearance',()=>{
  const m=game('zhuzhu',['feibai','liubai'],space,side),p=m.players[side];use(m,p,'feibai');hit(m,p);assert.equal(m.clubReady(p,'feibai').n,1);const f=m.shuttle.clubShot;assert.equal(f.hide,.50);assert.equal(Y.clubVisibility(m,1-side).hidden,false);
  m.time+=.2;assert.equal(Y.clubVisibility(m,1-side).hidden,true);assert.equal(Y.clubVisibility(m,side).hidden,false);assert.equal(Y.clubVisibility(m,side).ghost,true);assert.equal(Y.clubVisibility(m,null).hidden,true);
  m.shuttle.y=.5;assert.equal(Y.clubVisibility(m,1-side).hidden,false);m.shuttle.y=2.3;m.time+=.4;assert.equal(Y.clubVisibility(m,1-side).hidden,true);
  m.time+=.07;assert.equal(Y.clubVisibility(m,1-side).hidden,false);
  hit(m,p);assert.equal(m.clubReady(p,'feibai'),null);m.time+=.2;const o=m.players[1-side];Object.assign(m.shuttle,{x:o.x,y:o.y+Y.C.SHOULDER,z:o.z||0});assert.equal(Y.clubVisibility(m,1-side).hidden,false);
 });
 test(label+' ink charges on perfect returns while the feint keeps independent harmless physics',()=>{
  const m=game('zhuzhu',['feibai','liubai'],space,side),p=m.players[side];hit(m,p,'clear');assert.equal(p.cnt.club.inkCount,1);hit(m,p,'drop');assert.equal(p.cnt.club.inkReady,true);
  use(m,p,'liubai');use(m,p,'feibai');hit(m,p,'drop');assert.equal(m.shuttle.clubShot.hide,.50);assert.equal(m.shuttle.clubShot.ink,true);assert.equal(Y.clubInkCharges(p),2);assert.ok(p.cnt.club.decoy);const before=clone(m.shuttle);m.skStep(.05);assert.notEqual(p.cnt.club.decoy.x,before.x);for(const key of['x','y','z','vx','vy','vz','lastHitter'])assert.equal(m.shuttle[key],before[key]);m.skStep(.7);assert.ok(!p.cnt.club.decoy);
 });
 test(label+' risky line shots land within centimetres and net shots clear a real net',()=>{
  for(const mode of['line','net'])for(const type of['clear','drop','smash']){
   const m=game('zhuzhu',['luokuan'],space,side),p=m.players[side];use(m,p,'luokuan');if(mode==='net')use(m,p,'luokuan');const before=p.stamina;const {c}=hit(m,p,type,{q:.75,y:type==='smash'?3.4:2.3});
   assert.ok(c.clubRisk,mode+' '+type);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>0);assert.ok(m.pred.landX*p.dir<=m.halfOf(1-side)+.01);assert.ok(p.stamina<=before-7.9);assert.equal(m.clubReady(p,'luokuan'),null);
   if(mode==='line')assert.ok(Math.abs(m.pred.landX*p.dir-(m.halfOf(1-side)-.025))<.05);
   else assert.ok(m.pred.netY>Y.C.NET_H+Y.C.SHUTTLE_R+.04&&m.pred.netY<Y.C.NET_H+Y.C.SHUTTLE_R+.19);
  }
  const m=game('zhuzhu',['luokuan'],space,side),p=m.players[side];use(m,p,'luokuan');const {c}=hit(m,p,'clear',{q:.3});assert.ok(!c.clubRisk);assert.equal(m.clubReady(p,'luokuan'),null);
 });
 test(label+' eurostep reads both inputs and a free recast cannot cross the net',()=>{
  const m=game('sun',['ouzhou'],space,side),p=m.players[side];m.inputs[side].move=-1;const x=p.x;use(m,p,'ouzhou');const energy=p.energy;m.inputs[side].move=0;for(let i=0;i<33;i++)m.updatePlayer(p,Y.C.DT);assert.ok(Math.abs(p.x-x)>1.2);
  m.inputs[side].move=1;use(m,p,'ouzhou');assert.equal(p.energy,energy);m.inputs[side].move=0;const old=p.x;for(let i=0;i<33;i++)m.updatePlayer(p,Y.C.DT);assert.ok((p.x-old)*p.dir>1.5);assert.ok(p.side*p.x>=Y.C.X_NEAR);
 });
 test(label+' backboard lifts once in its own lane and creates a manual second attack',()=>{
  const m=game('sun',['gongdan'],space,side),p=m.players[side];incoming(m,p);use(m,p,'gongdan');const e=m.clubReady(p,'gongdan');e.warm=0;Object.assign(m.shuttle,{x:e.x,y:e.y,z:e.z,vy:-2});assert.equal(m.skShuttle({...m.shuttle,y:e.y+.1},null),true);assert.equal(m.shuttle.selfToss,side);assert.equal(m.shuttle.lastHitter,side);assert.ok(m.shuttle.vy>0);assert.equal(m.clubReady(p,'gongdan'),null);assert.equal(m.score[0]+m.score[1],0);assert.equal(p.cnt.club.styleBits||0,0);
  const c={};m.skShot(p,{type:'smash',vx:p.dir*15,vy:-3,vz:0},c);assert.equal(c.clubHoop,true);
  const n=game('sun',['gongdan'],space,side),u=n.players[side];incoming(n,u);use(n,u,'gongdan');const board=n.clubReady(u,'gongdan');board.warm=0;Object.assign(n.shuttle,{x:board.x+u.dir*1.3,y:board.y,z:space?board.z+2:0,vy:-3});assert.equal(n.skShuttle({...n.shuttle},null),false);
 });
 test(label+' buzzer rewards early strokes, upgrades late and expires without a penalty',()=>{
  const m=game('sun',['kongjie'],space,side),p=m.players[side];use(m,p,'kongjie');hit(m,p);assert.equal(m.clubReady(p,'kongjie'),null);assert.ok(m.shuttle.rush>=.3);use(m,p,'kongjie');m.clubReady(p,'kongjie').t=.7;const {c}=hit(m,p);assert.ok(c.clubUsed.includes('kongjie'));assert.ok(c.clubRisk);assert.equal(m.shuttle.rush,.6);assert.equal(m.clubReady(p,'kongjie'),null);
  use(m,p,'kongjie');const stam=p.stamina;m.skStep(6.1);assert.equal(p.stamina,stam);
 });
 test(label+' overload taxes reception then exactly two subsequent strokes including slower recovery',()=>{
  const m=game('dong',['lingxin'],space,side),p=m.players[side],o=m.players[1-side];p.energy=40;
  assert.equal(use(m,p,'lingxin'),true);assert.equal(p.energy,24);assert.deepEqual(m.clubReady(p,'lingxin'),{n:2,t:10});
  incoming(m,p);m.judgeWhiff(p);assert.equal(m.clubReady(p,'lingxin').n,2);
  hit(m,p);assert.equal(Y.skillState(m,p,'lingxin').charges,1);const flight=clone(m.shuttle.clubShot),energy=p.energy;
  const initial=hit(m,o,'clear',{flight});assert.equal(initial.q,.9);assert.equal(o.stamina,86);assert.equal(o.cnt.club.overload.n,2);assert.equal(p.cnt.club.cache,2);assert.equal(p.energy,energy+3);
  const base=m.mods(p).swing;assert.ok(m.mods(o).swing>base*1.2);o.swing=null;o.cooldown=0;m.beginSwing(o,'clear');const slowed=o.swing.dur;assert.ok(slowed>Y.C.SW_DUR*o.st.handling*1.2);o.swing=null;
  assert.equal(hit(m,o,'clear').q,.74);assert.equal(o.cnt.club.overload.n,1);assert.equal(hit(m,o,'drop').q,.74);assert.ok(!o.cnt.club.overload);assert.equal(hit(m,o).q,.9);
  hit(m,o,'clear',{flight,ctx:{device:true}});assert.ok(!o.cnt.club.overload);
  hit(m,p,'clear',{ctx:{device:true}});assert.equal(m.clubReady(p,'lingxin').n,1);
  hit(m,p,'drop');assert.equal(m.shuttle.clubShot.load,true);assert.equal(m.clubReady(p,'lingxin'),null);
  hit(m,p,'clear');assert.equal(m.shuttle.clubShot,null);
 });
 test(label+' sky fog follows height/half and cache pays for a one-time descent',()=>{
  const m=game('dong',['kuorong'],space,side),p=m.players[side],o=m.players[1-side];p.energy=20;
  assert.equal(use(m,p,'kuorong'),true);assert.equal(p.energy,0);
  Object.assign(m.shuttle,{live:true,held:false,lastHitter:side,x:p.dir*1.35,y:2.5,z:o.z||0,ctl:null,netHit:false});
  assert.equal(Y.clubVisibility(m,1-side).hidden,true);assert.equal(Y.clubVisibility(m,side).ghost,true);
  m.shuttle.y=2.2;assert.equal(Y.clubVisibility(m,1-side).hidden,false);p.cnt.club.cache=1;
  const before=clone(m.shuttle);assert.equal(use(m,p,'kuorong'),true);assert.deepEqual(m.shuttle,before);
  assert.equal(m.clubReady(p,'kuorong').height,1.85);assert.equal(m.clubReady(p,'kuorong').t,8);assert.equal(p.cnt.club.cache,0);
  assert.equal(use(m,p,'kuorong'),false);assert.equal(p.energy,0);assert.equal(Y.clubVisibility(m,1-side).hidden,true);
  m.shuttle.x=o.x;assert.equal(Y.clubVisibility(m,1-side).hidden,false);
  if(space){m.shuttle.z=o.z+(o.z>0?-1.8:1.8);assert.equal(Y.clubVisibility(m,1-side).hidden,true);}
  m.shuttle.x=p.side*2;assert.equal(Y.clubVisibility(m,1-side).hidden,false);
 });
 test(label+' counterpressure clears recovery and ailments, then consumes cache on a manual return',()=>{
  const m=game('dong',['rongzai'],space,side),p=m.players[side];p.stamina=60;p.energy=40;p.cooldown=.3;p.swing={hit:true,t:.2,dur:.5};
  p.cnt.club.overload={n:2,t:8};p.cnt.club.inkBlind={t:1,T:1.6};p.cnt.club.cache=3;
  Object.assign(p.buff,{prismGlare:1,prismFrost:1,soaked:1});p.bufferedShot='clear';p.bufferT=.07;
  assert.equal(use(m,p,'rongzai'),true);assert.equal(p.energy,24);assert.equal(m.clubReady(p,'rongzai').t,6);
  assert.equal(p.cooldown,0);assert.equal(p.swing,null);assert.equal(p.bufferedShot,'clear');assert.equal(p.bufferT,.07);
  assert.ok(!p.cnt.club.overload&&!p.cnt.club.inkBlind&&!p.buff.prismGlare&&!p.buff.prismFrost&&!p.buff.soaked);
  assert.equal(p.cnt.club.cache,3);assert.ok(m.mods(p).reachFast>1&&m.mods(p).timing>1.18);
  const paid=p.energy;assert.equal(use(m,p,'rongzai'),false);assert.equal(p.energy,paid);
  p.swing={hit:true,t:.2,dur:.5};const {q}=hit(m,p,'clear',{q:.4,ctx:{incomingSpeed:12}});
  assert.equal(q,.90);assert.equal(m.shuttle.clubShot.counter,true);assert.ok(m.shuttle.rush>.65);
  assert.equal(p.cnt.club.cache,1);assert.equal(p.stamina,75);assert.equal(m.clubReady(p,'rongzai'),null);
  assert.ok(Math.abs((p.swing.dur-p.swing.t)-.204)<1e-8);
 });
}
test('cache pays only for distinct successful hand returns, including fast, high or low saves',()=>{
 for(const space of [false,true]){
  const m=game('dong',['lingxin'],space),p=m.players[0];p.energy=20;
  const stroke=(incomingSpeed,y,extra={})=>hit(m,p,'clear',{y,ctx:{incomingSpeed,...extra}});
  stroke(14,2.3);stroke(20,2.7,{device:true});assert.equal(p.cnt.club.cache,undefined);
  const energy=p.energy;
  stroke(15,2.3);stroke(10,2.45);stroke(10,.6);assert.equal(p.cnt.club.cache,3);
  assert.equal(p.energy,energy+3*(Y.C.ENERGY_RETURN+Y.C.ENERGY_PERFECT+3));
  assert.deepEqual(Y.skillPassiveState(m,p),{label:'缓存',value:3,max:3});
  const capped=p.energy;stroke(20,2.7);assert.equal(p.energy,capped+Y.C.ENERGY_RETURN+Y.C.ENERGY_PERFECT);
  p.cnt.club.cache=0;const before=p.energy;stroke(20,2.7);
  assert.equal(p.cnt.club.cache,1);assert.equal(p.energy,before+Y.C.ENERGY_RETURN+Y.C.ENERGY_PERFECT+3);
 }
});
test('descent with an empty cache shortens the fog by one second and cannot extend it near expiry',()=>{
 for(const time of [8,.1]){
  const m=game('dong',['kuorong']),p=m.players[0];p.energy=20;assert.equal(use(m,p,'kuorong'),true);
  m.clubReady(p,'kuorong').t=time;assert.equal(use(m,p,'kuorong'),true);
  assert.equal(m.clubReady(p,'kuorong').t,time===8?7:.1);assert.equal(p.energy,0);
 }
});
test('3D risky line obeys left/right input and stays inside the sidelines',()=>{
 for(const side of[0,1])for(const lane of[-1,1]){const m=game('zhuzhu',['luokuan'],true,side),p=m.players[side];use(m,p,'luokuan');m.inputs[side].strafe=lane;hit(m,p);assert.ok(Math.abs(m.pred.landZ-lane*2.565)<.05);assert.equal(m.pred.netHit,false);}
});
test('all lasting club preparations persist across points; paused timers, hazards and match reset are coherent',()=>{
 for(const[id,sk]of[['zhuzhu','feibai'],['zhuzhu','luokuan'],['dong','lingxin'],['zhuzhu','liubai'],['sun','ouzhou'],['sun','gongdan'],['sun','kongjie'],['dong','kuorong'],['dong','rongzai']]){const m=game(id,[sk]),p=m.players[0];use(m,p,sk);const e=clone(m.clubReady(p,sk));m.phase='point';m.skStep(2);assert.deepEqual(m.clubReady(p,sk),e);m.resetPoint(false);assert.deepEqual(m.clubReady(p,sk),e);m.resetPoint(true);assert.equal(m.clubReady(p,sk),null);}
});
test('snapshots carry concealment, debt, decoys and anchors; disabled skills clear them',()=>{
 const m=game('zhuzhu',['feibai','liubai']),p=m.players[0];use(m,p,'liubai');use(m,p,'feibai');hit(m,p);p.cnt.club.overload={n:2,t:7};const view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,clone(Y.skPack(m)),1);assert.deepEqual(view.shuttle.clubShot,m.shuttle.clubShot);assert.deepEqual(view.players[0].cnt.club,p.cnt.club);Y.skUnpack(view,Y.skPack(m),0,1);assert.equal(view.shuttle.clubShot,null);assert.deepEqual(view.players[0].cnt,{});
});
test('AI uses remembered position while blinded and never reads the live prediction',()=>{
 for(const space of[false,true]){const m=game('zhuzhu',['feibai'],space),p=m.players[0];use(m,p,'feibai');hit(m,p);m.time+=.2;const ai=Y.createAI(m,1,'hard','lingfeng');m.pred=new Proxy({},{get(){throw Error('hidden prediction leak');}});ai.update(Y.C.DT);assert.equal(ai.blindClub,true);}
});
test('real accelerated buzzer flights finish in bounds on both courts and sides',()=>{
 for(const space of[false,true])for(const side of[0,1])for(const type of['clear','drop']){
  const m=game('sun',['kongjie'],space,side),p=m.players[side];use(m,p,'kongjie');m.clubReady(p,'kongjie').t=.7;const {c}=hit(m,p,type);assert.ok(c.clubRisk);const target=clone(c.clubRisk.target);
  for(let n=0;n<1200&&m.phase==='rally';n++)m.step(Y.C.DT);
  assert.equal(m.phase,'point');assert.equal(m.landMark.inB,true);assert.ok(Math.abs(m.landMark.x-target.x)<.06);if(space)assert.ok(Math.abs(m.landMark.z-target.z)<.06);
 }
});
test('overload also slows a real smash through doHit, not only its opening swing',()=>{
 for(const space of[false,true]){
  const run=debt=>{const m=game('lingfeng',[],space),p=m.players[0];incoming(m,p,3.4);p.y=1;p.onGround=false;p.stamina=100;p.cnt.club.overload=debt?{n:2,t:9}:null;p.swing={btn:'smash',t:Y.C.SW_SWEET,style:'smash',dur:.4};m.doHit(p,p.swing,0,m.reachFor(p));return{q:p.swing.q,dur:p.swing.dur,shot:m.shuttle.shot};};
  const base=run(false),debt=run(true);assert.equal(debt.shot,'smash');assert.ok(Math.abs(base.q-debt.q-.16)<.001);assert.ok(debt.dur>base.dur*1.25);
 }
});
test('every Zhuzhu pair can carry ink, and every Dong pair can generate usable cache',()=>{
 for(const pair of[['liubai','luokuan'],['feibai','liubai'],['feibai','luokuan']]){
  const m=game('zhuzhu',pair),p=m.players[0];hit(m,p,'clear');hit(m,p,'drop');assert.equal(p.cnt.club.inkReady,true);for(const id of pair)use(m,p,id);const stamina=p.stamina;hit(m,p,'drop',{q:.7});assert.equal(Y.clubInkCharges(p),2);assert.equal(m.shuttle.clubShot.ink,true);if(pair.includes('liubai'))assert.equal(p.cnt.club.decoy.life,.6);if(pair.includes('feibai'))assert.equal(m.shuttle.clubShot.hide,.50);if(pair.includes('luokuan'))assert.equal(stamina-p.stamina,8);
 }
 for(const pair of[['lingxin','kuorong'],['lingxin','rongzai'],['kuorong','rongzai']]){const m=game('dong',pair),p=m.players[0];hit(m,p);assert.equal(p.cnt.club.cache,1);const sk=pair.includes('kuorong')?'kuorong':'rongzai';use(m,p,sk);if(sk==='kuorong')use(m,p,sk);else hit(m,p,'clear',{ctx:{incomingSpeed:10}});assert.equal(p.cnt.club.cache,0);}
});
test('devices clear outgoing optical tags and cannot reveal a hidden intercept point',()=>{
 const m=game('zhuzhu',['feibai']),p=m.players[0],o=m.players[1];use(m,p,'feibai');hit(m,p);assert.ok(m.shuttle.clubShot);m.touchShuttle(o,'clear','装置测试','youyou');assert.equal(m.shuttle.clubShot,null);
 const n=game('sun',['gongdan']);const a=n.players[0],b=n.players[1];b.kit=Y.skillSet('dong',['kuorong']);n.cast(b,'kuorong');Object.assign(n.shuttle,{x:a.side*2,y:3.5,live:true,held:false,lastHitter:1,ctl:null,netHit:false});n.pred=new Proxy({},{get(){throw Error('basket must not expose concealed intercept');}});assert.ok(use(n,a,'gongdan'));
});
