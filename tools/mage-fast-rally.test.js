'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms'),{loadGame}=require('./wechat-test-harness');
const DT=Y.C.DT,B=Y.OFFICE_FLIGHT;
function arena(spatial=false,side=0,acts=['tongqin','gongwei']){
 const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet('mage',acts);
 const m=spatial?new Y.Match3D({skills:kits}):new Y.Match({skills:kits}),p=m.players[side];
 m.phase='rally';m.shuttle.live=false;Object.assign(p,{x:p.side*3,z:0,energy:100,stamina:90});return{m,p};
}
function use(m,p,id){p.skillCd=0;assert.equal(m.useSkill(p,p.kit.act.indexOf(id)),true);}
function feed(m,p,btn='clear',speed=18,extra={}){
 Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:btn==='smash'?3.5:2.2,z:.1,vz:0,vx:-p.dir*speed,vy:-2,live:true,held:false,lastHitter:1-p.idx,crossedNet:true,netHit:false,ctl:null,nf:null,selfToss:-1,shot:'smash',...extra});m.hitCount++;m.rePred();
}
function hit(m,p,btn='clear',speed=18,extra={}){
 feed(m,p,btn,speed,extra);
 if(btn==='smash'){p.y=.7;p.onGround=false;}
 const sw={btn,t:Y.C.SW_SWEET,dur:.45,style:btn};p.swing=sw;
 const random=Math.random;Math.random=()=>.42;
 try{m.doHit(p,sw,.04,m.reachFor(p));}finally{Math.random=random;p.swing=null;}
 return m.events.findLast(e=>e.type==='hit');
}
function idle(m,seconds){m.shuttle.live=false;for(let i=0;i<Math.ceil(seconds/DT);i++)m.step(DT);}
function finish(m){const start=m.time;m.hitstop=0;for(let i=0;i<900&&m.phase==='rally';i++)m.step(DT);assert.equal(m.phase,'point');assert.ok(m.landMark.inB);return m.time-start;}
for(const spatial of[false,true])for(const side of[0,1]){
 const label=(spatial?'3D':'2D')+' seat '+side;
 test(label+': first manual contact borrows pressure and recovers faster without a meter',()=>{
  const low=arena(spatial,side,[]),high=arena(spatial,side,[]);
  hit(low.m,low.p,'smash',6);hit(high.m,high.p,'smash',30);
  assert.equal(high.m.shuttle.nf.office,B.pressure);
  assert.ok(high.m.shuttle.speed>low.m.shuttle.speed*1.08);
  assert.ok(high.p.cnt.nv.pressure>.95&&low.p.cnt.nv.pressure<.1);
  assert.equal(high.p.cnt.nv.momentum,undefined);assert.equal(high.p.cnt.nv.pressureRest,1);
  assert.ok(high.m.pred.t<low.m.pred.t*.96);
 });
 test(label+': all three pairs work immediately for two manual shots and retain current lane',()=>{
  for(const pair of[['tongqin','gongwei'],['tongqin','jiaban'],['gongwei','jiaban']]){
   const{m,p}=arena(spatial,side,pair);
   for(const id of pair)use(m,p,id);
   assert.equal(p.energy,100-Y.SKILLS[pair[0]].cost-Y.SKILLS[pair[1]].cost);
   p.energy=0;const x=p.x,z=p.z;if(spatial)m.inputs[side].strafe=.37;
   const bits=B.pressure|pair.reduce((v,id)=>v|({tongqin:B.return,gongwei:B.dart,jiaban:B.glide}[id]),0);
   for(let n=0;n<2;n++){
    const position={x:p.x,z:p.z};const e=hit(m,p,n?'drop':'clear');assert.equal(e.office,bits);assert.ok(e.q>=(pair.includes('tongqin')?.92:.7));
    assert.ok(m.shuttle.nf.paper);assert.ok(!m.pred.netHit);assert.equal(p.x,position.x);assert.equal(p.z,position.z);
    if(spatial)assert.ok(Math.abs(m.pred.landZ-(.1+.37*4.1))<.1,'shot-time lateral direction survives');
    for(const id of pair)assert.equal(m.newcomerEnt(p,id)?.n||0,1-n);
    idle(m,.4);
   }
  }
 });
 test(label+': dart is faster and flatter; glide has real wing phases and preserves physical landing',()=>{
  const passive=arena(spatial,side,[]),dart=arena(spatial,side,['gongwei']),glide=arena(spatial,side,['jiaban']);
  use(dart.m,dart.p,'gongwei');use(glide.m,glide.p,'jiaban');
  for(const{m,p}of[passive,dart,glide]){if(spatial)m.inputs[side].strafe=-.32;hit(m,p,'clear');}
  assert.ok(dart.m.pred.t<passive.m.pred.t*.8);assert.ok(dart.m.pred.apex<passive.m.pred.apex-.7);
  assert.ok(side===0?glide.m.pred.landX>passive.m.pred.landX+.3:glide.m.pred.landX<passive.m.pred.landX-.3);
  const m=glide.m,expected={...m.pred},paper=m.shuttle.nf.paper;
  let maxWing=0,maxFold=0,previous={x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z||0},jump=0;
  m.hitstop=0;
  for(let i=0;i<800&&m.phase==='rally';i++){
   const aero=Y.paperAero(m.shuttle.x,paper);maxWing=Math.max(maxWing,aero.wing);maxFold=Math.max(maxFold,aero.fold);
   m.step(DT);jump=Math.max(jump,Math.hypot(m.shuttle.x-previous.x,m.shuttle.y-previous.y,(m.shuttle.z||0)-previous.z));previous={x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z||0};
  }
  assert.equal(m.phase,'point');assert.ok(maxWing>.85&&maxFold>.85);assert.ok(jump<.35,'no teleport during folds');
  assert.ok(Math.abs(m.landMark.x-expected.landX)<.06);if(spatial)assert.ok(Math.abs(m.landMark.z-expected.landZ)<.06);
  assert.equal(m.shuttle.nf,null);assert.equal(m.newcomerEnt(glide.p,'jiaban').n,1);
 });
 test(label+': return stabilizes smashed low defense and chooses attack or short placement with normal keys',()=>{
  const a=arena(spatial,side,['tongqin']),b=arena(spatial,side,['tongqin']);use(a.m,a.p,'tongqin');use(b.m,b.p,'tongqin');
  const attack=hit(a.m,a.p,'smash',28),soft=hit(b.m,b.p,'drop',28);
  assert.ok(attack.q>=.92&&soft.q>=.92);assert.ok(a.m.shuttle.speed>35);
  assert.ok(b.p.dir*b.m.pred.landX<1.25);assert.ok(!b.m.pred.netHit);
  assert.equal(attack.office,B.pressure|B.return);assert.equal(soft.office,B.pressure|B.return);
 });
}

test('paper dynamics stay legal across low/overhead contacts, court halves, flight families and both directions',()=>{
 const random=Math.random;Math.random=()=>.42;
 try{for(const spatial of[false,true])for(const side of[0,1])for(const pair of[['tongqin','gongwei'],['tongqin','jiaban'],['gongwei','jiaban']])for(const h of[.75,1.4,2.4,3.8])for(const btn of['clear','drop','smash']){
  const{m,p}=arena(spatial,side,pair);for(const id of pair)use(m,p,id);if(spatial)m.inputs[side].strafe=side?.4:-.4;
  const e=hit(m,p,btn,20,{y:h});
  assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+p.vx+p.vy)));
  if(e.office&~B.pressure){assert.ok(!m.pred.netHit);assert.ok(p.dir*m.pred.landX>.4&&p.dir*m.pred.landX<Y.C.HALF);if(spatial)assert.ok(Math.abs(m.pred.landZ)<2.45);}
 }}finally{Math.random=random;}
});
test('prepared paper charges ignore whiffs, own tosses, devices, score breaks and serve time',()=>{
 const{m,p}=arena(true,1,['gongwei','jiaban']);for(const id of p.kit.act)use(m,p,id);
 m.handlePress(p,{btn:'clear'});idle(m,.6);assert.ok(p.kit.act.every(id=>m.newcomerEnt(p,id).n===2));
 feed(m,p,'clear',20,{lastHitter:p.idx,selfToss:p.idx,crossedNet:false});
 const shot=m.resolveShot(p,'clear',1,false),ctx={skill:'zipao'};m.skShot(p,shot,ctx);assert.equal(ctx.office,undefined);
 m.deviceReturn(p,'clear',.8,'fanshe');assert.ok(p.kit.act.every(id=>m.newcomerEnt(p,id).n===2));
 hit(m,p,'clear');const states=p.kit.act.map(id=>({id,t:m.newcomerEnt(p,id).t,n:m.newcomerEnt(p,id).n}));
 m.resetPoint(false);idle(m,2);for(const e of states){assert.equal(m.newcomerEnt(p,e.id).t,e.t);assert.equal(m.newcomerEnt(p,e.id).n,1);}
 m.startServe(m.players[m.server],'clear',.9);for(let i=0;i<15;i++)m.step(DT);
 assert.ok(p.kit.act.every(id=>m.newcomerEnt(p,id).n===1));
 const before=p.cnt.nv?.pressureRest||0;assert.equal(before,0);
});
test('actual swings use prepared paper twice and passive borrowing immediately afterward',()=>{
 for(const spatial of[false,true])for(const side of[0,1]){
  const{m,p}=arena(spatial,side,['tongqin','jiaban']);for(const id of p.kit.act)use(m,p,id);
  for(let n=0;n<3;n++){
   feed(m,p,'clear',1.5,{y:1.9,vy:.5});m.events=[];m.handlePress(p,{btn:'clear'});let hit;
   for(let i=0;i<60;i++){m.step(DT);hit=m.events.find(e=>e.type==='hit'&&e.p===side);if(hit)break;}
   assert.ok(hit);assert.equal(hit.office,n<2?B.pressure|B.return|B.glide:B.pressure);if(n<2)assert.ok(hit.q>=(spatial?.92:.9));idle(m,.5);
  }
 }
});
test('native skill buttons show remaining two shots at zero energy and the shared view carries paper physics',()=>{
 const h=loadGame();try{
  const{app:a,YY:Y}=h;Y.Profile.unlock('char','mage');assert.ok(Y.Profile.choose('char','mage'));Y.Profile.setKit('mage',['gongwei','jiaban']);a.setCourtMode('3d');a.startQuick();a.ais=[];const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=50;
  use(m,p,'gongwei');use(m,p,'jiaban');p.energy=0;
  assert.equal(Y.skillPrepared(m,p,'gongwei'),true);assert.equal(Y.skillRecastReady(m,p,'gongwei'),false);
  assert.equal(Y.skillRecastText(m,p,'gongwei'),'余 2 拍');m.useSkill(p,0);assert.ok(!m.events.some(e=>e.type==='skillFail'));
  h.texts.length=0;a.render(.016);a.ui.draw();
  assert.equal(h.texts.filter(text=>text==='×2').length,2);
  assert.ok(!h.texts.includes('余 2 拍'));
  const{m:auth,p:q}=arena(true,0,['gongwei','jiaban']);use(auth,q,'gongwei');use(auth,q,'jiaban');hit(auth,q,'clear');
  const k=JSON.parse(JSON.stringify(Y.skPack(auth))),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,k,1);
  assert.deepEqual(view.shuttle.nf.paper,auth.shuttle.nf.paper);assert.equal(view.shuttle.nf.office,B.pressure|B.dart|B.glide);
  assert.equal(view.ents.find(e=>e.sid==='gongwei').n,1);
 }finally{h.app.destroy();}
});
