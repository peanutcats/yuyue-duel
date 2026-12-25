'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const {loadGame}=require('./wechat-test-harness');
const copy=v=>JSON.parse(JSON.stringify(v)),dt=Y.C.DT;
function arena(char,acts,space,seat){const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[seat]=Y.skillSet(char,acts);const m=new(space?Y.Match3D:Y.Match)({skills});m.phase='rally';m.shuttle.live=false;for(const p of m.players)Object.assign(p,{x:p.side*3,z:0,energy:100,stamina:60});return{m,p:m.players[seat],o:m.players[1-seat]};}
function use(m,p,id,aim=0){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function feed(m,p,y=1.9){Object.assign(m.shuttle,{x:p.x+p.dir*.5,y,z:p.z||0,vx:-p.dir*12,vy:-1,vz:0,speed:12,live:true,held:false,netHit:false,ctl:null,lastHitter:1-p.idx,crossedNet:true,selfToss:-1,tossSkill:null,shot:'drive',isServe:false,skillTag:null});m.rePred();}
function hit(m,p,btn='clear',toss=false){if(!toss)feed(m,p);const sw={btn,style:btn,t:Y.C.SW_SWEET,dur:.45};p.swing=sw;const rand=Math.random;Math.random=()=>.42;try{m.doHit(p,sw,.35,m.reachFor(p));}finally{Math.random=rand;}p.swing=null;return m.events.findLast(e=>e.type==='hit'&&e.p===p.idx&&!e.device);}
function run(m,t){for(let i=0;i<Math.ceil(t/dt)&&m.phase==='rally';i++)m.step(dt);}
for(const space of[false,true])for(const seat of[0,1]){
 const tag=(space?'3D':'2D')+' seat '+seat;
 test(tag+' Sun has reliable heat, a single refill, and progress persists across points',()=>{
  const{m,p}=arena('sun',['ouzhou','kongjie'],space,seat);p.energy=20;hit(m,p);hit(m,p);assert.equal(p.cnt.club.possessions,2);assert.ok(!p.cnt.club.hot);
  m.phase='point';m.pointTimer=99;m.resetPoint(false);m.phase='rally';hit(m,p);assert.equal(p.cnt.club.hot,true);assert.equal(p.cnt.club.possessions,0);
  const procs=m.events.filter(e=>e.id==='qiuyou'&&e.label.includes('热手就绪')).length;hit(m,p);assert.equal(m.events.filter(e=>e.id==='qiuyou'&&e.label.includes('热手就绪')).length,procs);
  p.energy=100;assert.ok(use(m,p,'ouzhou'));assert.equal(m.clubReady(p,'ouzhou').steps,2);assert.equal(p.cnt.club.hot,false);
 });
 test(tag+' Eurostep improves a real manual return once and never grants resources on a whiff',()=>{
  const{m,p}=arena('sun',['ouzhou'],space,seat);assert.ok(use(m,p,'ouzhou'));const stamina=p.stamina;assert.ok(m.mods(p).reach>=1.14);assert.equal(p.stamina,stamina);
  const e=hit(m,p);assert.ok(e.q>=.86);assert.ok(m.shuttle.rush>=.24);assert.equal(p.cnt.club.drive,undefined);assert.equal(p.cnt.club.possessions,1);
 });
 test(tag+' Backboard grants a true manual follow-up and cannot intercept its own toss',()=>{
  const{m,p}=arena('sun',['gongdan'],space,seat);feed(m,p);assert.ok(use(m,p,'gongdan'));const board=m.clubReady(p,'gongdan');board.warm=0;
  Object.assign(m.shuttle,{x:board.x,y:board.y,z:board.z,vy:-3,isServe:true});assert.equal(m.skShuttle({...m.shuttle,y:board.y+.1}),true);assert.equal(m.shuttle.isServe,false);assert.equal(m.shuttle.vy,7.2);assert.equal(m.mods(p).jump,1.16);
  assert.equal(m.skShuttle({...m.shuttle}),false);p.x=m.shuttle.x-p.dir*.5;p.z=m.shuttle.z;const event=hit(m,p,'clear',true);assert.ok(event.q>=.94);assert.ok(m.shuttle.rush>=.42);assert.equal(p.cnt.club.rebound,undefined);assert.ok(!m.pred.netHit);
 });
 test(tag+' Early and late finishers both work, with legal accelerated late trajectories and no timeout tax',()=>{
  for(const late of[false,true]){
   const{m,p}=arena('sun',['kongjie'],space,seat);assert.ok(use(m,p,'kongjie'));if(late)m.clubReady(p,'kongjie').t=.7;
   const e=hit(m,p,'clear');assert.ok(e.q>=(late?.96:.88));assert.ok(m.shuttle.rush>=(late?.6:.3));assert.equal(m.clubReady(p,'kongjie'),null);assert.ok(!m.pred.netHit);
   const target=copy(m.pred);run(m,7);assert.equal(m.phase,'point');assert.equal(m.landMark.inB,true);assert.ok(Math.abs(m.landMark.x-target.landX)<.07);if(space)assert.ok(Math.abs(m.landMark.z-target.landZ)<.07);
  }
  const{m,p}=arena('sun',['kongjie'],space,seat);use(m,p,'kongjie');const before=p.stamina;m.skStep(5.1);assert.equal(p.stamina,before);assert.equal(m.clubReady(p,'kongjie'),null);
 });
 test(tag+' Tianchu turns along either axis, banks focus, and cashes it only on a manual hit',()=>{
  const{m,p}=arena('tianchu',['jingxiang'],space,seat);
  function turn(){const d=space?(p.z>0?-1:1):(p.x*p.side<2?p.side:p.dir);p.vx=space?0:d*4;p.vz=space?d*4:0;m.mirageMove(p,.04);for(let i=0;i<6;i++){if(space)p.z+=d*.16;else p.x+=d*.16;m.mirageMove(p,.04);}p.vx=0;p.vz=0;m.mirageMove(p,.04);}
  turn();assert.equal(p.cnt.mirage.focus,1);assert.ok(m.mods(p).move>1);const shadow=m.entOf('shadow',seat);assert.ok(shadow);if(space)assert.equal(shadow.vz,4);
  turn();assert.equal(p.cnt.mirage.focus,1,'cooldown prevents rapid farming');m.mirageMove(p,1.81);turn();assert.equal(p.cnt.mirage.focus,2);
  const energy=p.energy;feed(m,p);m.skShot(p,{type:'clear',vx:5,vy:8},{device:true});assert.equal(p.cnt.mirage.focus,2);assert.equal(p.energy,energy);
  const e=hit(m,p);assert.ok(e.q>=.9);assert.equal(p.cnt.mirage.focus,0);assert.equal(m.entsOf('fake',seat).length,1);
 });
 test(tag+' Two prepared mirror returns preserve real physics, spread fake lanes and ignore device hits',()=>{
  const{m,p}=arena('tianchu',['jingxiang'],space,seat);assert.ok(use(m,p,'jingxiang'));assert.equal(p.energy,100-Y.SKILLS.jingxiang.cost);const plan=p.cnt.mirage.ready.jingxiang;assert.equal(plan.n,2);
  const paid=p.energy,left=plan.t;assert.equal(use(m,p,'jingxiang'),true);assert.equal(p.energy,paid);assert.equal(plan.t,left);assert.equal(plan.n,2);
  feed(m,p);m.skShot(p,{type:'clear',vx:5,vy:8},{device:true});assert.equal(plan.n,2);
  let e=hit(m,p);assert.ok(e.q>=.9);assert.equal(plan.n,1);assert.equal(m.entsOf('fake',seat).length,2);
  const real=copy(m.shuttle);m.skStep(.05);for(const key of['x','y','z','vx','vy','vz','lastHitter'])assert.equal(m.shuttle[key],real[key]);
  if(space){const f=m.entsOf('fake',seat);assert.ok(f[0].lz<-1.8&&f[1].lz>1.8);}
  e=hit(m,p,'drop');assert.ok(e.q>=.9);assert.equal(p.cnt.mirage.ready.jingxiang,undefined);assert.equal(m.entsOf('fake',seat).length,2);
 });
 test(tag+' Prepared feint catches once, leaves a real toss and pays its follow-up only on contact',()=>{
  const{m,p}=arena('tianchu',['meida','jingxiang'],space,seat);feed(m,p);assert.ok(use(m,p,'meida'));assert.ok(use(m,p,'jingxiang'));m.skStep(.2);feed(m,p);if(space){m.shuttle.z=2.5;assert.equal(m.mirageCatch(),false);m.shuttle.z=0;}
  assert.equal(m.mirageCatch(),true);assert.equal(m.shuttle.selfToss,seat);assert.equal(p.cnt.mirage.ready.meida,undefined);assert.equal(p.cnt.mirage.ready.jingxiang.n,2);
  const stam=p.stamina;assert.equal(m.mirageCatch(),false);assert.equal(p.stamina,stam);const e=hit(m,p,'clear',true);assert.ok(e.q>=.9);assert.equal(m.shuttle.selfToss,-1);assert.equal(m.shuttle.rush,0);assert.equal(p.cnt.mirage.ready.jingxiang.n,1);assert.equal(p.cnt.mirage.follow,0);
 });
 test(tag+' Water moon prepares before contact, waits for input and solves a real safe lane',()=>{
  for(const aim of[-1,1]){
   const{m,p,o}=arena('tianchu',['shuizhong'],space,seat);assert.ok(use(m,p,'shuizhong'));hit(m,p);assert.ok(m.shuttle.mirageMoon);assert.equal(p.cnt.mirage.ready.shuizhong,undefined);
   const paid=p.energy,ver=m.shuttle.ver;assert.equal(use(m,p,'shuizhong',aim),false);assert.equal(m.shuttle.ver,ver,'cannot recast before crossing');
   Object.assign(m.shuttle,{x:p.dir*.4,y:3.2,z:0,vx:p.dir*5,vy:0,vz:0,crossedNet:true});o.x=o.side*6;o.z=0;m.rePred();m.inputs[seat].move=aim;m.inputs[seat].strafe=space?-1:0;
   const original=copy(m.shuttle);m.skStep(.8);assert.equal(m.shuttle.vx,original.vx,'no surprise timer-based change');assert.ok(use(m,p,'shuizhong',aim));assert.equal(p.energy,paid);assert.equal(m.shuttle.mirageMoon,null);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>.5&&m.pred.landX*p.dir<Y.C.HALF);
   assert.ok(aim<0?Math.abs(m.pred.landX)<2:Math.abs(m.pred.landX)>5);if(space)assert.ok(m.pred.landZ<-1.9);
   const target=copy(m.pred);run(m,7);assert.equal(m.landMark.inB,true);assert.ok(Math.abs(m.landMark.x-target.landX)<.07);if(space)assert.ok(Math.abs(m.landMark.z-target.landZ)<.07);
  }
 });
 test(tag+' Water moon refuses receiver proximity, low flight, control, scoring and disabled skills',()=>{
  const{m,p,o}=arena('tianchu',['shuizhong'],space,seat);use(m,p,'shuizhong');hit(m,p);Object.assign(m.shuttle,{x:o.x+o.dir*.5,y:1.6,z:o.z||0,crossedNet:true});m.rePred();let before=copy(m.shuttle);assert.equal(m.wobble(seat,1),false);assert.deepEqual(m.shuttle,before);
  Object.assign(m.shuttle,{x:p.dir*.3,y:.6});assert.equal(m.wobble(seat,-1),false);m.shuttle.y=3;m.shuttle.ctl={k:'test'};assert.equal(m.wobble(seat,-1),false);m.shuttle.ctl=null;m.skillsOn=false;assert.equal(m.wobble(seat,-1),false);m.skillsOn=true;m.phase='point';assert.equal(m.wobble(seat,-1),false);
 });
 test(tag+' Only persistent Tianchu preparations and focus survive across points and detached online snapshots',()=>{
  for(const pair of[['jingxiang','meida'],['jingxiang','shuizhong'],['meida','shuizhong']]){
   const{m,p}=arena('tianchu',pair,space,seat);feed(m,p);for(const id of pair)assert.ok(use(m,p,id));p.cnt.mirage.focus=2;m.skStep(.37);const before=copy(p.cnt.mirage.ready);delete before.meida;const persistent=pair.find(id=>id!=='meida');
   m.phase='point';m.skStep(1);m.resetPoint(false);assert.deepEqual(p.cnt.mirage.ready,before);assert.equal(p.cnt.mirage.focus,2);m.phase='rally';m.skStep(.1);assert.ok(p.cnt.mirage.ready[persistent].t<before[persistent].t);
   const v={players:[{},{}],shuttle:{}};Y.skUnpack(v,null,copy(Y.skPack(m)),1);assert.deepEqual(v.players[seat].cnt.mirage,p.cnt.mirage);v.players[seat].cnt.mirage.ready[persistent].n=99;assert.notEqual(p.cnt.mirage.ready[persistent].n,99);
   Y.skUnpack(v,null,0,1);assert.equal(v.players[seat].cnt.mirage,undefined);m.resetPoint(true);assert.equal(p.cnt.mirage,undefined);
  }
 });
}
test('native pages and both courts render the eight revised skills and live preparations',()=>{
 const h=loadGame();try{const{app:a,YY:Y}=h;for(const id of['qiuyou','ouzhou','gongdan','kongjie','canying','jingxiang','meida','shuizhong'])for(const mode of['2d','3d']){a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode=mode;for(const t of[.1,2.5,4.8]){a.ui.info.time=t;a.ui.draw();}assert.equal(Y.skillGuide(id).steps.length,3);assert.ok(Y.skillDescription(id,mode).prose.length>50);}
  a.ui.info=null;for(const space of[false,true])for(const char of['sun','tianchu']){Y.Profile.choose('char',char);Y.Profile.setKit(char,char==='sun'?['gongdan','kongjie']:['jingxiang','meida']);a.startAI('easy');a.ais=[];if(space){const prev=a.match;a.match=new Y.Match3D({skills:prev.players.map(p=>p.kit)});}const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,0);p.skillCd=0;m.useSkill(p,1);h.frames(20);}
 }finally{h.app.destroy();}
});
