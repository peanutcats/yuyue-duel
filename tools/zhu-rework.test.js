'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const {loadGame}=require('./wechat-test-harness');
const dt=Y.C.DT,copy=v=>JSON.parse(JSON.stringify(v));
function arena(space=false,seat=0){
 const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[seat]=Y.skillSet('zhu',['jiezou','tingyixia']);
 const m=new(space?Y.Match3D:Y.Match)({skills}),p=m.players[seat],o=m.players[1-seat];
 m.phase='rally';m.shuttle.live=false;for(const q of m.players)Object.assign(q,{x:q.side*3,z:0,stamina:70,energy:100});return{m,p,o};
}
function use(m,p,id){p.skillCd=0;assert.equal(m.useSkill(p,p.kit.act.indexOf(id)),true);}
function run(m,seconds){for(let i=0;i<Math.round(seconds/dt);i++)m.step(dt);}
function feed(m,p,x=p.x+p.dir*.43,y=1.5,speed=5){Object.assign(m.shuttle,{x,y,z:p.z||0,vx:-p.dir*speed,vy:0,vz:0,speed,live:true,held:false,netHit:false,lastHitter:1-p.idx,crossedNet:true,selfToss:-1,ctl:null,skillTag:null,shot:'clear'});m.rePred();}
function hit(m,p,btn='clear',qError=.02){feed(m,p);const sw={btn,style:btn,t:Y.C.SW_SWEET,dur:.45};p.swing=sw;const r=Math.random;Math.random=()=>.42;try{m.doHit(p,sw,qError,m.reachFor(p));}finally{Math.random=r;}p.swing=null;return m.events.findLast(e=>e.type==='hit'&&e.p===p.idx);}
function cross(m,p){Object.assign(m.shuttle,{x:p.dir*.08,y:2.7,z:0,crossedNet:true,netHit:false});m.skShuttle(null,null);}
for(const space of[false,true])for(const seat of[0,1]){
 const tag=(space?'3D':'2D')+' seat '+seat;
 test(tag+': six-second invisibility and independent echo have per-view visibility',()=>{
  const {m,p,o}=arena(space,seat);use(m,p,'jiezou');const e=m.entOf('teacherEcho',seat);
  assert.equal(p.buff.teacherHide,6);assert.equal(e.t,6);assert.equal(Y.teacherAlpha(m,p,seat),.27);assert.equal(Y.teacherAlpha(m,p,1-seat),0);
  const initial=e.x;m.inputs[seat].move=-1;run(m,.25);assert.ok(Math.abs(p.x-initial)>.1);assert.ok(Math.abs(e.x-initial)<.02,'echo does not copy body movement');
  const perceived=Y.teacherApparent(m,p,o.idx);assert.equal(perceived.x,e.x);assert.notEqual(perceived.x,p.x);
  const ai=new(space?Y.AI3D:Y.AI)(m,o.idx,'nightmare','lingfeng');assert.equal(ai.opponent().x,e.x);
  m.inputs[seat].move=0;run(m,5.8);assert.ok(!(p.buff.teacherHide>0));assert.equal(m.entOf('teacherEcho',seat),undefined);assert.equal(Y.teacherAlpha(m,p,o.idx),1);
 });
 test(tag+': actual body contact and takeoff reveal; concealment resumes only after landing and recovery',()=>{
  const {m,p}=arena(space,seat);use(m,p,'jiezou');hit(m,p,'drop');assert.equal(Y.teacherConcealed(m,p),false);assert.ok(p.cnt.teacher.show>.79);
  m.shuttle.live=false;run(m,.84);assert.equal(Y.teacherConcealed(m,p),true);
  p.cooldown=0;p.land=0;m.handlePress(p,{btn:'jump'});assert.equal(p.onGround,false);assert.equal(Y.teacherAlpha(m,p,1-seat),1);assert.ok(p.cnt.teacher.show>.79);assert.equal(Y.teacherApparent(m,p,1-seat),p);assert.equal(Y.teacherHudPlayer(m,p,1-seat),p);
  run(m,1.05);assert.equal(p.onGround,true);assert.equal(Y.teacherConcealed(m,p),true);assert.ok(p.buff.teacherHide>3);
 });
 test(tag+': prolonged airtime stays visible after the reveal timer, and a blocked jump keeps concealment',()=>{
  const {m,p}=arena(space,seat);use(m,p,'jiezou');p.land=.3;m.handlePress(p,{btn:'jump'});assert.equal(p.onGround,true);assert.equal(Y.teacherConcealed(m,p),true);p.jumpBuffer=0;p.land=0;
  m.handlePress(p,{btn:'jump'});p.y=10;p.vy=0;run(m,.84);assert.equal(p.onGround,false);assert.equal(p.cnt.teacher.show,0);assert.equal(Y.teacherAlpha(m,p,1-seat),1);
  run(m,.8);assert.equal(p.onGround,true);assert.ok(p.buff.teacherHide>0);assert.equal(Y.teacherConcealed(m,p),true);
 });
 test(tag+': echo earns assisted return energy and keeps manual charges and concealment',()=>{
  const {m,p}=arena(space,seat);use(m,p,'jiezou');use(m,p,'tingyixia');const e=m.entOf('teacherEcho',seat),plan=m.entOf('teacherPlan',seat);
  e.age=.4;e.react=0;e.seen=m.hitCount;const energy=p.energy,layers=p.cnt.teacher.layers;
  feed(m,p,e.x+p.dir*.43,1.43,4);assert.equal(m.teacherEchoContact(dt,null),false);use(m,p,'jiezou');m.step(dt);
  const event=m.events.findLast(e=>e.type==='hit'&&e.device&&e.skill==null);assert.ok(event);assert.ok(['lift','drop'].includes(event.shot));assert.equal(m.shuttle.lastHitter,seat);
  assert.equal(plan.n,2);assert.equal(p.energy,energy+1);assert.equal(m.rally,1);assert.equal(p.cnt.teacher.layers,layers);assert.equal(Y.teacherConcealed(m,p),true);assert.equal(p.swing,null);assert.equal(e.hits,1);
  assert.ok(e.cool>.5);assert.equal(e.y,0);assert.equal(e.sw.btn==='smash',false);
 });
 test(tag+': finite echo reaction, coverage and recovery leave real weaknesses',()=>{
  const {m,p}=arena(space,seat);use(m,p,'jiezou');const e=m.entOf('teacherEcho',seat);e.age=.4;e.seen=m.hitCount;use(m,p,'jiezou');
  feed(m,p,e.x+p.dir*.43,1.43);e.react=.2;assert.equal(m.teacherEchoContact(dt,null),false);
  e.react=0;feed(m,p,e.x+p.dir*.43,3.6);assert.equal(m.teacherEchoContact(dt,null),false);
  feed(m,p,e.x+p.dir*.43,.22);assert.equal(m.teacherEchoContact(dt,null),false);
  feed(m,p,e.x+p.dir*1.03,1.43,20);assert.equal(m.teacherEchoContact(dt,null),false,'fast ball outside the smaller quick-return volume');
  if(space){feed(m,p,e.x+p.dir*.43,1.43);m.shuttle.z=e.z+1.3;assert.equal(m.teacherEchoContact(dt,null),false);}
  feed(m,p,e.x+p.dir*.43,1.43);assert.equal(m.teacherEchoContact(dt,null),true);feed(m,p,e.x+p.dir*.43,1.43);assert.equal(m.teacherEchoContact(dt,null),false,'recovery is not an infinite automatic volley');
 });
 test(tag+': manual long-short alternation must cross the net and grants one precise gentle return',()=>{
  const {m,p}=arena(space,seat);hit(m,p,'clear');cross(m,p);assert.equal(p.cnt.teacher.layers,0);
  hit(m,p,'drop');assert.equal(p.cnt.teacher.layers,0);cross(m,p);assert.equal(p.cnt.teacher.layers,1);
  hit(m,p,'clear');cross(m,p);assert.equal(p.cnt.teacher.layers,2);
  hit(m,p,'smash',.3);assert.equal(p.cnt.teacher.layers,2,'smash cannot spend control preparation');
  p.energy=30;p.stamina=50;const event=hit(m,p,'drop',.4);assert.ok(event.q>=.94);assert.equal(p.cnt.teacher.layers,0);assert.equal(p.energy,36);assert.ok(p.stamina>50);
  assert.equal(m.events.filter(e=>e.id==='kandong'&&e.label.includes('精准落子')).length,1);
  cross(m,p);assert.equal(p.cnt.teacher.layers,1,'a new cross begins the next layout cycle');
  const before=p.cnt.teacher.layers;hit(m,p,'clear');m.shuttle.netHit=true;m.teacherCommit();assert.equal(p.cnt.teacher.layers,before,'netted shot gives no stack');
 });
 test(tag+': trap reads the position at the net, chooses legal long/short corners and remains gentle',()=>{
  const {m,p,o}=arena(space,seat);use(m,p,'tingyixia');let plan=m.entOf('teacherPlan',seat);assert.equal(plan.n,2);assert.equal(m.entOf('lesson',seat),undefined);
  hit(m,p,'clear');assert.equal(plan.n,1);assert.ok(m.shuttle.teacherTrap);o.x=o.side*1.25;o.vx=0;o.z=1.2;o.vz=0;cross(m,p);
  assert.equal(m.shuttle.shot,'lift');assert.ok(Math.abs(m.pred.landX)>5.7&&Math.abs(m.pred.landX)<6.7);if(space)assert.ok(m.pred.landZ<-1.7);
  assert.equal(m.shuttle.teacherTarget.deep,true);
  o.x=o.side*1.4;hit(m,p,'drop');assert.equal(m.entOf('teacherPlan',seat),undefined);o.x=o.side*5.6;o.z=-1.2;cross(m,p);
  assert.equal(m.shuttle.shot,'drop');assert.ok(Math.abs(m.pred.landX)>.75&&Math.abs(m.pred.landX)<1.5);if(space)assert.ok(m.pred.landZ>1.7);assert.equal(m.shuttle.teacherTarget.deep,false);
 });
 test(tag+': smash, self-toss, device and whiff cannot consume a trap; enemy contact cancels it',()=>{
  const {m,p,o}=arena(space,seat);use(m,p,'tingyixia');const plan=m.entOf('teacherPlan',seat);hit(m,p,'smash');assert.equal(plan.n,2);
  feed(m,p);m.shuttle.selfToss=seat;p.swing={btn:'clear'};m.skShot(p,{type:'lift',vx:4,vy:8},{ownSide:true});assert.equal(plan.n,2);
  m.skShot(p,{type:'lift',vx:4,vy:8},{device:true});assert.equal(plan.n,2);
  hit(m,p,'drop');assert.equal(plan.n,1);assert.ok(m.shuttle.teacherTrap);
  m.afterHit(o,{type:'clear'},.6,{device:true});assert.equal(m.shuttle.teacherTrap,null);assert.equal(m.shuttle.teacherMark,null);
 });
 test(tag+': echo, invisibility, manual charges and layout preserve exact time through points and snapshots',()=>{
  const {m,p}=arena(space,seat);use(m,p,'jiezou');use(m,p,'tingyixia');p.cnt.teacher.layers=1;
  run(m,.37);const e=m.entOf('teacherEcho',seat),plan=m.entOf('teacherPlan',seat),left=e.t,hide=p.buff.teacherHide,charges=plan.n;
  m.phase='point';m.pointTimer=99;run(m,.5);m.resetPoint(false);run(m,.3);
  assert.equal(e.t,left);assert.equal(p.buff.teacherHide,hide);assert.equal(plan.n,charges);assert.equal(p.cnt.teacher.layers,1);assert.equal(Y.teacherConcealed(m,p),false,'serve preparation is visible');
  const k=copy(Y.skPack(m)),v={phase:m.phase,players:[{idx:0,onGround:true},{idx:1,onGround:true}],shuttle:{}};Y.skUnpack(v,null,k,1);
  assert.equal(v.players[seat].cnt.teacher.layers,1);assert.equal(v.ents.find(q=>q.k==='teacherEcho').t,Math.round(left*100)/100);assert.equal(Y.skillPrepared(v,v.players[seat],'jiezou'),true);
  v.players[seat].cnt.teacher.layers=0;assert.equal(m.players[seat].cnt.teacher.layers,1,'snapshot data is detached');
  m.phase='rally';run(m,.1);assert.ok(e.t<left-.08);m.resetPoint(true);assert.equal(m.entOf('teacherEcho',seat),undefined);assert.equal(p.cnt.teacher,undefined);
 });
}
test('native skill pages render all stages and the match can use both new active skills',()=>{
 const h=loadGame();try{const {app:a,YY:Y}=h;for(const id of['kandong','jiezou','tingyixia'])for(const mode of['2d','3d']){a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode=mode;for(const t of[.1,2.5,4.8]){a.ui.info.time=t;a.ui.draw();}assert.equal(Y.skillGuide(id,mode).steps.length,3);assert.ok(!/示范圈|三拍|首次识别/.test(Y.skillDescription(id,mode).desc));}
  a.ui.info=null;Y.Profile.unlock('char','zhu');assert.ok(Y.Profile.choose('char','zhu'));Y.Profile.setKit('zhu',['jiezou','tingyixia']);a.startAI('easy');a.ais=[];const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,0);p.skillCd=0;m.useSkill(p,1);h.frames(36);assert.ok(m.entOf('teacherEcho',0));assert.ok(m.entOf('teacherPlan',0));assert.equal(Y.teacherAlpha(m,p,1),0);
 }finally{h.app.destroy();}
});

for (const space of [false,true]) for (const seat of [0,1]) test('静川 · 分区协防后首次手动接应 '+space+'/'+seat,()=>{
 const {m,p}=arena(space,seat);
 p.x=p.side*1.7;use(m,p,'jiezou');assert.equal(p.energy,78);
 const e=m.entOf('teacherEcho',seat);
 e.react=0;e.think=0;e.seen=m.hitCount;
 m.teacherEchoStep(e,p,dt);assert.ok(e.tx*p.side>4,'covers the unguarded deep court');
 e.age=.35;e.cool=0;use(m,p,'jiezou');feed(m,p,e.x+p.dir*.43,1.43,5);
 assert.ok(m.teacherEchoContact(dt,null));assert.equal(p.cnt.teacher.reply,true);
 assert.match(Y.skillRecastText(m,p,'jiezou'),/反击/);
 const snapshot=Y.skPack(m);assert.equal(snapshot.teacher[seat].reply,true);
 const actual=hit(m,p,'clear',.31);assert.ok(actual.q>=.96);assert.equal(p.cnt.teacher.reply,false);
 e.cool=0;e.react=0;e.age+=1;use(m,p,'jiezou');feed(m,p,e.x+p.dir*.43,1.43,5);assert.ok(m.teacherEchoContact(dt,null));
 assert.equal(p.cnt.teacher.reply,false,'cannot recharge on a second echo contact');
});
