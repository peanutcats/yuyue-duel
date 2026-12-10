'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{YY:Y}=require('../server/rooms');
const copy=x=>JSON.parse(JSON.stringify(x));
function game(space=false,side=0,pair=['dianbu','jieli_jump']){
 const skills=[Y.skillSet('lingfeng'),Y.skillSet('canglan')];skills[side]=Y.skillSet('miaomiao',pair);
 const m=new(space?Y.Match3D:Y.Match)({skills}),p=m.players[side];m.phase='rally';m.shuttle.live=false;
 for(const q of m.players){q.x=q.side*3.6;q.z=0;q.energy=100;q.stamina=65;}return{m,p,o:m.players[1-side]};
}
const run=(m,t)=>{for(let i=0;i<Math.ceil(t/Y.C.DT);i++)m.step(Y.C.DT);};
const cast=(m,p,id,aim)=>{p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});};
function hit(m,p,{quality=1,height=2.8,kind='clear',self=false}={}){
 const s=m.shuttle;Object.assign(s,{live:true,held:false,ctl:null,nf:null,netHit:false,crossedNet:true,lastHitter:self?p.idx:1-p.idx,selfToss:self?p.idx:-1,x:p.x+p.dir*.6,y:height,z:p.z||0,vx:-p.dir*8,vy:0,vz:0,speed:8});
 p.swing={t:Y.C.SW_SWEET,btn:kind,kind:'over',dur:.5,hit:true};
 const ctx={},q=m.skHitQ(p,quality,ctx),shot=m.resolveShot(p,kind,q,false);m.skShot(p,shot,ctx);Object.assign(s,shot);m.afterHit(p,shot,q,ctx);return{ctx,shot};
}
for(const space of[false,true])for(const side of[0,1]){
 const label=`${space?'3D':'2D'} side ${side}`;
 test(label+' air/ground dash can reverse, cancels only successful recovery, and keeps both charges finite',()=>{
  const {m,p}=game(space,side);p.swing={t:.18,dur:.5,hit:true};assert.ok(cast(m,p,'dianbu',{x:1,y:0}));assert.equal(p.swing,null);run(m,.3);
  const at=p.x;m.handlePress(p,{btn:'jump'});assert.ok(!p.onGround);p.swing={t:0,dur:.5,hit:false,btn:'clear'};const swing=p.swing;
  assert.ok(cast(m,p,'dianbu',{x:-1,y:0}));assert.equal(p.swing,swing);run(m,.25);
  if(!space)assert.ok((p.x-at)*p.dir<-1.8);
  assert.equal(m.newcomerEnt(p,'dianbu'),undefined);assert.ok(p.x*p.side>=Y.C.X_NEAR);assert.equal(m.hitCount,0);
 });
 test(label+' spinning jump can boost in air once, dive once, and does not spend energy for failed recasts',()=>{
  const {m,p}=game(space,side);m.handlePress(p,{btn:'jump'});run(m,.1);assert.ok(cast(m,p,'jieli_jump'));const energy=p.energy;run(m,.17);
  assert.ok(cast(m,p,'jieli_jump',{x:-1,y:0}));assert.equal(p.energy,energy);assert.ok(p.vy<0);assert.ok(m.newcomerEnt(p,'jieli_jump').dived);assert.ok(p.cnt.nv.flowUntil>m.time);
  assert.equal(cast(m,p,'jieli_jump'),false);assert.equal(p.energy,energy);run(m,.8);assert.ok(p.onGround);assert.ok(!p.cnt.nv.airTurn);
  assert.ok(cast(m,p,'jieli_jump'));assert.equal(m.hitCount,0);
 });
 test(label+' precise window return consumes spin, makes a legal flight and refunds one dash at most',()=>{
  const {m,p}=game(space,side,['dianbu','bianpai']);cast(m,p,'dianbu',{x:-1,y:0});run(m,.3);cast(m,p,'bianpai');p.cnt.nv.spin=2;
  const result=hit(m,p);assert.ok(result.ctx.miaoFlow);assert.ok(m.shuttle.nf.swallow);assert.equal(p.cnt.nv.spin,0);assert.equal(p.cnt.nv.flowRewards,1);assert.equal(m.newcomerEnt(p,'dianbu').n,2);assert.ok(p.swing.dur<.32);
  assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>0&&m.pred.landX*p.dir<Y.C.HALF);if(space)assert.ok(Math.abs(m.pred.landZ)<2.45);
  const ball={...m.shuttle},pred=copy(m.pred);for(let i=0;i<1600;i++)if(Y.stepShuttle(ball,Y.C.DT,m.physEnv())==='floor')break;
  assert.ok(Math.abs(ball.x-pred.landX)<.04);if(space)assert.ok(Math.abs(ball.z-pred.landZ)<.04);
  p.cnt.nv.spin=3;hit(m,p);assert.equal(m.newcomerEnt(p,'dianbu').n,2,'no second refund');
  for(let i=0;i<4;i++){p.cnt.nv.spin=3;hit(m,p);}assert.equal(p.cnt.nv.flowRewards,3);
 });
 test(label+' low quality, stale windows, self tosses and failed swings never grant flow',()=>{
  for(const opt of[{quality:.5},{stale:true},{self:true}]){
   const {m,p}=game(space,side,['dianbu','bianpai']);cast(m,p,'dianbu',{x:-1,y:0});run(m,.3);cast(m,p,'bianpai');p.cnt.nv.spin=2;
   if(opt.stale)run(m,.5);const {ctx}=hit(m,p,opt);assert.ok(!ctx.miaoFlow);assert.ok(!p.cnt.nv.flowRewards);assert.equal(m.newcomerEnt(p,'dianbu').n,1);
  }
 });
 test(label+' flow may restore the spent second dash, but cannot multiply charges across a point',()=>{
  const {m,p}=game(space,side,['dianbu','bianpai']);cast(m,p,'dianbu',{x:1,y:0});run(m,.3);cast(m,p,'dianbu',{x:-1,y:0});run(m,.25);assert.equal(m.newcomerEnt(p,'dianbu'),undefined);
  cast(m,p,'bianpai');p.cnt.nv.spin=2;hit(m,p);const e=m.newcomerEnt(p,'dianbu');assert.equal(e.n,1);assert.ok(e.refunded);
  m.shuttle.lastHitter=p.idx;m.scorePoint(p.dir*3);m.resetPoint(false);assert.equal(m.newcomerEnt(p,'dianbu').n,1);assert.ok(e.refunded);assert.ok(!p.cnt.nv?.flowUntil);assert.ok(!p.cnt.nv?.flowRewards);
 });
 test(label+' authority packs charges, flow indication and curve without sharing nested state',()=>{
  const {m,p}=game(space,side,['dianbu','bianpai']);cast(m,p,'dianbu',{x:-1,y:0});run(m,.3);cast(m,p,'bianpai');p.cnt.nv.spin=2;hit(m,p);
  const k=copy(Y.skPack(m)),v={players:[{},{}],shuttle:{}};Y.skUnpack(v,null,k,1);
  assert.deepEqual(v.players[side].cnt.nv,p.cnt.nv);assert.deepEqual(v.shuttle.nf,m.shuttle.nf);assert.equal(v.ents.find(e=>e.sid==='dianbu').n,2);
 });
}

test('flow flight is materially faster than an ordinary prepared return while preserving legal curvature',()=>{
 for(const space of[false,true]){
  const cases=[];for(const flow of[false,true]){const{m,p}=game(space,0,['dianbu','bianpai']);cast(m,p,'bianpai');p.cnt.nv.spin=flow?3:0;hit(m,p,{height:3.4});cases.push({t:m.pred.t,speed:m.shuttle.speed,flow:!!m.shuttle.nf.swallow});}
  assert.ok(cases[1].flow);assert.ok(cases[1].t<cases[0].t*.96||cases[1].speed>cases[0].speed*1.08,JSON.stringify(cases));
 }
});
