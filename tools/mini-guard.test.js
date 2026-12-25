'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Y=require('./shared-game');

function arena(courtMode,seat){
  const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet('houzi',['haomao','dangteng']);
  const m=Y.createMatch({courtMode,skills:kits}),p=m.players[seat];
  p.energy=100;assert.ok(m.useSkill(p,0));
  const mini=m.entOf('mini',seat);mini.seed=87311;mini.nextHop=1.1;return {m,p,mini};
}
function feed(m,p,pos){
  Object.assign(m.shuttle,{live:true,held:false,netHit:false,crossedNet:true,selfToss:-1,isServe:false,ctl:null,
    lastHitter:1-p.idx,x:p.x,y:1.4,z:p.z||0,vx:-p.dir*9,vy:-1,vz:0,speed:9,...pos});
}
function guard(m,p,mini){
  mini.age=Math.max(mini.age,mini.guardReset||0);
  p.skillCd=0;
  const cost=p.energy;
  assert.ok(m.useSkill(p,0));assert.equal(p.energy,cost);
}
function packedView(m){
  const fx=JSON.parse(JSON.stringify(Y.skPack(m))),v={players:[{cnt:{}},{cnt:{}}],shuttle:{}};
  Y.skUnpack(v,fx,fx,1);return v;
}
for(const mode of ['2d','3d'])for(const seat of [0,1]){
 const label=mode+' seat '+seat;
 test(label+' patrol follows seeded waypoints, jumps and uses twelve rally seconds',()=>{
   const {m,p,mini}=arena(mode,seat);m.skStep(1);assert.equal(mini.age,0);assert.equal(mini.n,3);
   m.phase='rally';const x=[],z=[],targets=new Set();let highest=0;
   for(let i=0;i<600;i++){m.skStep(Y.C.DT);x.push(mini.x);z.push(mini.z||0);highest=Math.max(highest,mini.y);targets.add(mini.targetX);}
   assert.ok(targets.size>=3);assert.ok(Math.max(...x)-Math.min(...x)>1);assert.ok(highest>.5);
   if(mode==='3d')assert.ok(Math.max(...z)-Math.min(...z)>.5);
   const t=mini.t;m.resetPoint(false);m.skStep(6);assert.equal(mini.t,t);
   m.phase='rally';m.skStep(t-.01);assert.ok(m.entOf('mini',seat));m.skStep(.011);assert.ok(!m.entOf('mini',seat));assert.equal(m.hitCount,0);
 });
 test(label+' close, vertical and fast diagonal incoming shuttles can each spend one of three returns',()=>{
   const {m,p,mini}=arena(mode,seat);m.phase='rally';mini.warm=0;mini.x=p.x=p.side*2.5;mini.z=p.z=0;
   const x=mini.x+p.dir*.52,y=1.48;
   for(const override of [{lastHitter:seat},{crossedNet:false},{held:true},{netHit:true},{ctl:{k:'freeze'}},...(mode==='3d'?[{z:1.65}]:[])]){
     feed(m,p,{x,y,...override});assert.ok(!m.skShuttle({...m.shuttle}));assert.equal(mini.n,3);
   }
   for(let n=3;n>0;n--){
     feed(m,p,{x,y:n===1?2.48:y,z:0,isServe:n===3});
     const previous={...m.shuttle,...(n===1?{y:.55}:n===2?{x:x+p.dir*2.2,z:mode==='3d'?1.8:0}:{y:1.9})};
     assert.equal(m.skShuttle(previous),false);guard(m,p,mini);
     assert.ok(m.skShuttle(previous),'in reach while beside the owner');assert.equal(mini.n,n-1);
     assert.equal(m.hitCount,4-n);assert.equal(m.shuttle.lastHitter,seat);assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);
     assert.equal(m.shuttle.monkey,1);assert.equal(packedView(m).shuttle.monkey,1);
     assert.ok(!m.skShuttle({...m.shuttle}),'own flight cannot spend a second charge');
   }
   feed(m,p,{x,y});assert.ok(!m.skShuttle({...m.shuttle}));m.skStep(.5);assert.ok(!m.entOf('mini',seat));
 });
 test(label+' jump attacks produce three distinct real trajectories',()=>{
   const {m,p,mini}=arena(mode,seat);m.phase='rally';mini.warm=0;mini.x=p.side*2.2;mini.y=.72;mini.z=0;
   const shots=new Set(),depths=[];
   for(let i=0;i<3;i++){
     feed(m,p,{x:mini.x,y:mini.y+1.0,z:0});guard(m,p,mini);assert.ok(m.skShuttle({...m.shuttle}));
     shots.add(m.shuttle.shot);depths.push(m.pred.landX*p.dir);assert.equal(m.shuttle.monkey,2);
     assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0&&m.pred.landX*p.dir<Y.C.HALF);
   }
   assert.deepEqual(shots,new Set(['drive','drop','lift']));assert.ok(Math.max(...depths)-Math.min(...depths)>3);
 });
 test(label+' sling reserves a single ball, climbs visibly, slams once and lands back on patrol',()=>{
   const {m,p,mini}=arena(mode,seat);p.skillCd=0;assert.ok(m.useSkill(p,1));m.phase='rally';m.skStep(.32);
   const bow=m.entOf('vineNet',seat);mini.x=p.side*5.65;mini.z=mode==='3d'?-1.8:0;
   const savedX=mini.x;feed(m,p,{x:bow.x,y:bow.y,z:bow.z||0});guard(m,p,mini);assert.ok(m.skShuttle({...m.shuttle}));
   assert.equal(m.shuttle.ctl.miniId,mini.id);assert.equal(m.hitCount,0);assert.equal(mini.n,3);
   assert.equal(Y.skillRecastReady(m,p,'dangteng'),false);p.skillCd=0;assert.ok(!m.useSkill(p,1));
   const v=packedView(m);assert.equal(v.shuttle.ctl.miniId,mini.id);assert.equal(v.ents.find(e=>e.id===mini.id).climb.fromX,savedX);
   m.skControl(mini.climb.T*.5);assert.ok(mini.y>0&&Math.abs(mini.x-savedX)>.1);assert.equal(m.hitCount,0);
   for(let n=0;n<120&&m.shuttle.ctl;n++)m.step(Y.C.DT);
   const s=m.shuttle;assert.ok(!s.ctl);assert.equal(s.shot,'smash');assert.equal(s.monkey,3);assert.equal(packedView(m).shuttle.monkey,3);
   assert.equal(s.lastHitter,seat);assert.equal(mini.n,2);assert.ok(!m.entOf('vineNet',seat));
   assert.ok(s.vy<0&&!m.pred.netHit&&m.pred.landX*p.dir>.4);
   assert.equal(m.hitCount,1);assert.ok(mini.fall);assert.equal(mini.strike.style,3);assert.equal(mini.strike.y,s.y);
   m.shuttle.live=false;for(let i=0;i<57;i++)m.step(Y.C.DT);assert.ok(!mini.climb&&!mini.fall&&mini.y===0);
 });
}

for(const mode of ['2d','3d']){
 test(mode+' a low shuttle beside the tape is brushed across from its actual contact point',()=>{
  const {m,p,mini}=arena(mode,0);m.phase='rally';mini.warm=0;mini.x=-.42;mini.z=0;
  feed(m,p,{x:-.115,y:.17,z:0});guard(m,p,mini);assert.ok(m.skShuttle({...m.shuttle}));
  assert.equal(mini.strike.x,-.115);assert.equal(mini.strike.y,.17);
  assert.equal(m.shuttle.shot,'net');assert.ok(!m.pred.netHit&&m.pred.landX>0);
 });
 test(mode+' a point break cancels the climb, and an expiring guard leaves a manual sling available',()=>{
  const {m,p,mini}=arena(mode,0);p.skillCd=0;assert.ok(m.useSkill(p,1));m.phase='rally';m.skStep(.36);
  let bow=m.entOf('vineNet',0);feed(m,p,{x:bow.x,y:bow.y,z:bow.z||0});guard(m,p,mini);assert.ok(m.skShuttle({...m.shuttle}));assert.ok(mini.climb);
  m.skControl(.20);m.resetPoint(false);assert.ok(!mini.climb&&!m.shuttle.ctl&&!m.entOf('vineNet',0));assert.equal(mini.n,3);
  m.phase='rally';p.energy=100;p.skillCd=0;assert.ok(m.useSkill(p,1));bow=m.entOf('vineNet',0);m.skStep(.3);mini.t=.13;
  feed(m,p,{x:bow.x,y:bow.y,z:bow.z||0});guard(m,p,mini);assert.ok(m.skShuttle({...m.shuttle}));
  assert.equal(m.shuttle.ctl.k,'vineBow');assert.ok(!m.shuttle.ctl.miniId);
  assert.ok(Y.skillRecastReady(m,p,'dangteng'));p.skillCd=0;assert.ok(m.useSkill(p,1));assert.equal(mini.n,3);
  assert.ok(!m.shuttle.ctl&&!m.shuttle.monkey&&m.pred.landX>0);
 });
}
