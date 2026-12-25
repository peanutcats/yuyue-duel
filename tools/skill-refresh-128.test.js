'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const createPrediction=require('../minigame/src/prediction');
const dt=Y.C.DT,copy=v=>JSON.parse(JSON.stringify(v));
function arena(char,acts,space=false,side=0,enemy='lingfeng'){
 const skills=[Y.skillSet(enemy),Y.skillSet(enemy)];skills[side]=Y.skillSet(char,acts);
 const m=new (space?Y.Match3D:Y.Match)({skills}),p=m.players[side];m.phase='rally';m.shuttle.live=false;
 for(const q of m.players)Object.assign(q,{x:q.side*3,z:0,stamina:70,energy:100});
 return {m,p,o:m.players[1-side]};
}
function use(m,p,id,aim){p.skillCd=0;const move=m.inputs[p.idx].move;if(m.courtMode==='3d'&&typeof aim==='number')m.inputs[p.idx].move=aim;assert.equal(m.useSkill(p,p.kit.act.indexOf(id),{aim}),true,id);m.inputs[p.idx].move=move;}
function run(m,t){for(let i=0;i<Math.round(t/dt);i++)m.step(dt);}
function feed(m,p,btn='clear',speed=18){
 Object.assign(m.shuttle,{x:p.x+p.dir*.55,y:btn==='smash'?3.6:1.9,z:p.z||0,vz:0,vx:-p.dir*speed,vy:-1,
 live:true,held:false,lastHitter:1-p.idx,crossedNet:true,netHit:false,ctl:null,selfToss:-1,shot:'drive',skillTag:null});
 m.rePred();
}
function hit(m,p,btn='clear',speed=18,error=.04){
 feed(m,p,btn,speed);if(btn==='smash'){p.onGround=false;p.y=.75;}
 const sw={btn,t:Y.C.SW_SWEET,dur:.45,style:btn};p.swing=sw;
 const random=Math.random;Math.random=()=>.42;
 try{m.doHit(p,sw,error,m.reachFor(p));}finally{Math.random=random;}
 return m.events.findLast(e=>e.type==='hit'&&e.p===p.idx);
}
function point(m){Object.assign(m.shuttle,{live:true,held:false,lastHitter:0,shot:'clear',isServe:false,netHit:false,z:0});m.scorePoint(4);assert.equal(m.phase,'point');m.pointTimer=100;}
for(const space of [false,true])for(const seat of [0,1]){
 const label=(space?'3D':'2D')+' seat '+seat;
 test(label+': frozen floor affects opposing ground grip, leaves flight untouched and permits jumping',()=>{
  const {m,p,o}=arena('laochen',['shuangji','yati'],space,seat);use(m,p,'shuangji');const ice=m.entOf('pane',seat);
  assert.ok(ice.x*o.side>ice.half);assert.equal(ice.ground,1);assert.equal(ice.y,.025);assert.equal(Y.SKILLS.shuangji.recast,undefined);
  o.x=ice.x;o.z=ice.z||0;o.vx=o.dir*4;if(space)o.vz=3;
  assert.equal(m.iceAt(o),null,'telegraph has a real warm-up');ice.age=.36;assert.equal(m.iceAt(o),ice);assert.equal(m.iceAt(p),null);
  const vx=o.vx,vz=o.vz||0;m.inputs[o.idx].move=-1;m.inputs[o.idx].strafe=space?-1:0;m.updatePlayer(o,dt);
  assert.ok(Math.abs(o.vx-vx)<.15,'reversal cannot instantly cancel momentum');if(space)assert.ok(Math.abs(o.vz-vz)<.15);
  Object.assign(o,{onGround:false,y:.5,vy:1});assert.equal(m.iceAt(o),null,'airborne player escapes ice');
  Object.assign(o,{onGround:true,y:0,x:ice.x+ice.half+.2});assert.equal(m.iceAt(o),null,'outside floor patch has normal grip');
  if(space){Object.assign(o,{x:ice.x,z:ice.z+ice.width+.2});assert.equal(m.iceAt(o),null,'other lane is clear');}
  feed(m,p);const before=copy(m.shuttle);m.skShuttle({x:before.x-.02,y:before.y},null);
  assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.vx,before.vx);assert.equal(m.shuttle.vy,before.vy);
 });
 test(label+': two rewrites cover every manual flight family without spending enemy preparation',()=>{
  for(const aim of [-1,1])for(const btn of ['clear','drop','smash']){
   const {m,p,o}=arena('laochen',['yati','shuangji'],space,seat,'mage');
   o.kit=Y.skillSet('mage',['gongwei','jiaban']);o.passive=o.kit.passive;use(m,o,'gongwei');
   use(m,p,'yati',aim);const rule=m.entOf('replace',seat);rule.age=.2;
   for(let i=0;i<2;i++){
    const e=hit(m,o,btn);assert.equal(e.skill,'yati');assert.equal(m.shuttle.shot,aim<0?'drop':'lift');
    assert.ok(!m.pred.netHit&&m.pred.landX*p.side>0&&Math.abs(m.pred.landX)<Y.C.HALF);
    assert.equal(m.newcomerEnt(o,'gongwei').n,2,'rewritten hit does not burn its paper charges');
    assert.equal(rule.n,1-i);m.shuttle.live=false;o.swing=null;o.onGround=true;o.y=0;
   }
   assert.equal(m.entOf('replace',seat),undefined);
  }
 });
 test(label+': teacher preparation requires two manual gentle contacts and never holds the shuttle',()=>{
  const {m,p}=arena('zhu',['tingyixia','jiezou'],space,seat);use(m,p,'tingyixia');const plan=m.entOf('teacherPlan',seat);
  assert.equal(plan.n,2);assert.equal(m.entOf('lesson',seat),undefined);
  feed(m,p);const before=copy(m.shuttle);m.skStep(dt);assert.equal(plan.n,2);assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.vx,before.vx);
  hit(m,p,'smash');assert.equal(plan.n,2);p.onGround=true;p.y=0;p.swing=null;
  hit(m,p,'clear');assert.equal(plan.n,1);assert.ok(m.shuttle.teacherTrap);p.swing=null;
  hit(m,p,'drop');assert.equal(m.entOf('teacherPlan',seat),undefined);assert.ok(m.shuttle.teacherTrap);
 });
 test(label+': field effects retain partial warm-up, charges and timers over consecutive points and serve waiting',()=>{
  for(const [char,ids,key] of [
   ['laochen',['shuangji','yati'],'pane'],['laochen',['yati','yueqiu'],'replace'],['zhu',['tingyixia','jiezou'],'teacherPlan'],
   ['guoge',['jiepan','qiquan'],'packet'],['xiaohong',['pingyi','zipao'],'geoPlane'],['lu',['fuzhi','jieli'],'clone'],
   ['canglan',['chaolai','tongyin'],'pool'],['houzi',['haomao','jindou'],'mini'],['xingxing',['yueliang','xingmen'],'moon']]){
   const {m,p}=arena(char,ids,space,seat);use(m,p,ids[0]);const e=m.entOf(key,seat);assert.ok(e,key);e.age=.07;if(e.n)e.n=1;
   const before=copy(e);point(m);run(m,.25);assert.equal(e.t,before.t,key+' score duration');assert.equal(e.age,before.age,key+' score activation');
   m.resetPoint(false);run(m,1.8);assert.equal(m.phase,'serve');assert.equal(e.t,before.t);assert.equal(e.age,before.age);assert.equal(e.n,before.n);
   const snap=copy(Y.skPack(m)),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,snap,1);
   const peer=view.ents.find(q=>q.id===e.id);assert.ok(peer);assert.ok(Math.abs(peer.t-e.t)<.011);assert.equal(peer.n,e.n);
   m.phase='rally';m.shuttle.live=false;run(m,.1);assert.ok(e.t<before.t-.08);const left=e.t;
   point(m);m.resetPoint(false);assert.equal(e.t,left,'second point never refreshes the duration');
   m.resetPoint(true);assert.equal(m.entOf(key,seat),undefined,'fresh match clears prior effects');
  }
 });
 test(label+': next-shot buffs and lasting penalties pause without blocking the next serve',()=>{
  const {m,p}=arena('xingxing',['zhongli','xingmen'],space,seat);Object.assign(p.buff,{gold:2,silkReady:2,jifeng:2,tideSave:2,overclock:2,teacherHide:2,rocketReady:2,soaked:2,bugged:2,stun:2,grab:2,prone:2,slip:2,knock:2,gravOn:99});
  p.cnt.kbV=2;p.cnt.slipV=2;p.cnt.gravLeft=.8;p.cnt.ribbon={deep:true};p.cnt.rocketCharge=2;const b={...copy(p.buff),prone:0};
  point(m);run(m,.2);assert.ok(p.buff.prone<2,'ground recovery runs during settlement');m.resetPoint(false);run(m,1);assert.deepEqual(p.buff,b);assert.equal(p.cnt.gravLeft,.8);assert.equal(p.cnt.rocketCharge,2);assert.equal(p.cnt.ribbon.deep,true);
  assert.equal(m.mods(p).noSwing,0);assert.equal(m.mods(p).move,1,'paused debuffs do not affect serve preparation');
  m.startServe(m.players[m.server],'clear',.9);run(m,.15);assert.equal(m.phase,'rally');assert.ok(p.buff.soaked<2&&p.buff.soaked>1.9);assert.ok(p.cnt.gravLeft<.8);
 });
}
test('all club timers, remaining activations, fog height, ink blindness and overload survive score and resume once',()=>{
 for(const space of [false,true])for(const [char,id]of [['zhuzhu','liubai'],['zhuzhu','feibai'],['zhuzhu','luokuan'],['sun','ouzhou'],['sun','gongdan'],['sun','kongjie'],['dong','lingxin'],['dong','kuorong'],['dong','rongzai']]){
  const {m,p}=arena(char,[id],space);use(m,p,id);const e=m.clubReady(p,id),before=copy(e);assert.ok(e);
  p.cnt.club.overload={n:1,t:3,owner:1};p.cnt.club.inkBlind={t:1.2,T:1.6,owner:1};
  point(m);run(m,.2);m.resetPoint(false);run(m,1.5);assert.deepEqual(copy(m.clubReady(p,id)),before,id);assert.equal(p.cnt.club.overload.n,1);assert.equal(p.cnt.club.inkBlind.t,1.2);assert.equal(p.cnt.club.dash,undefined);
  m.phase='rally';m.shuttle.live=false;run(m,.2);assert.ok(e.t<before.t-.18);assert.ok(p.cnt.club.inkBlind.t<1.02);
 }
});
test('local movement prediction keeps frozen-floor grip and never edits the authoritative snapshot',()=>{
 const {m,p,o}=arena('laochen',['shuangji','yati']);use(m,p,'shuangji');const e=m.entOf('pane',0);e.age=.5;o.x=e.x;o.vx=o.dir*4;
 const sn=copy(Y.snapshot(m,[],10));sn.ack=[0,0];const original=JSON.stringify(sn),P=createPrediction(Y,{serverTime:()=>10.1,rtt:.08}),predictor=new P(1),view={players:[{},{}]};
 predictor.snapshot(sn);predictor.pending=[{seq:1,at:10,move:0,presses:[]}];predictor.apply(view,1/60);
 assert.ok(Math.abs(view.players[1].vx)>3.1,'braking stays gradual in the predicted display');assert.equal(JSON.stringify(sn),original);
});
test('new coaching and ice pages render with native skill buttons and match their current mechanics',()=>{
 const h=loadGame();try{const {app:a,YY:Y}=h;
  for(const id of ['tingyixia','shuangji','yati','tongqin','gongwei','jiaban'])for(const mode of ['2d','3d']){
   a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode=mode;
   for(const t of [.1,2.4,4.6]){a.ui.info.time=t;a.ui.draw();}
   const g=Y.skillGuide(id);assert.equal(g.steps.length,3);assert.match(Y.skillDescription(id,mode).prose,/点按/);
  }
  a.ui.info=null;Y.Profile.unlock('char','zhu');assert.ok(Y.Profile.choose('char','zhu'));Y.Profile.setKit('zhu',['tingyixia','jiezou']);a.startAI('easy');a.ais=[];const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,0);h.frames(24);assert.equal(m.entOf('teacherPlan',0).n,2);
  assert.equal(Y.skillGuide('shuangji').type,'ice');assert.equal(Y.skillGuide('tingyixia').type,'tactics');
 }finally{h.app.destroy();}
});
