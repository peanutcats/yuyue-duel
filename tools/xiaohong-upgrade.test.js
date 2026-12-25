'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Y=require('./shared-game');require('../js/skill-guide');
const dt=Y.C.DT;
function exitPace(c,base){
 return base+Math.min(.32,c.travel*.025);
}
function arena(mode,seat,acts=['fanshe','zipao']){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet('xiaohong',acts);const m=Y.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];m.phase='rally';m.shuttle.live=false;for(const q of m.players)Object.assign(q,{x:q.side*3.6,y:0,z:mode==='3d'?.7:0,energy:100,stamina:90,onGround:true});return {m,p};}
function feed(m,p,extra={}){Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:1.8,z:p.z||0,vx:-p.dir*8,vy:-1,vz:0,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-p.idx,selfToss:-1,tossSkill:null,isServe:false,ctl:null,shot:'drive',...extra});m.rePred();}
function use(m,p,id,aim){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function manual(m,p,btn='clear'){p.swing={btn,t:Y.C.SW_SWEET,dur:.45,style:btn,kind:'over'};const old=Math.random;Math.random=()=>.5;try{m.doHit(p,p.swing,.15,m.reachFor(p));}finally{Math.random=old;}return m.events.findLast(e=>e.type==='hit'&&e.p===p.idx&&!e.device);}
for(const mode of ['2d','3d'])for(const seat of [0,1]){const tag=mode+' seat '+seat;
 test(tag+' prism and board exits accelerate by distance, cap, synchronize and reset on an ordinary return',()=>{
  for(const id of ['fanshe','pingyi']){
   const {m,p}=arena(mode,seat,[id,'zipao']);use(m,p,id);m.skStep(.5);
   const field=id==='fanshe'?m.geometryBoards(p)[0]:m.entOf('geoPlane',seat);
   feed(m,p,{x:field.x,y:field.y,z:field.z});assert.ok(m.skShuttle({...m.shuttle}));
   const s=m.shuttle,base=id==='fanshe'?1.16:1.15;assert.equal(s.geoPace,base);
   let travelled=0;
   for(let i=0;i<32;i++){
     const before={...s};s.x+=p.dir*.45;s.y+=.03;if(mode==='3d')s.z+=.02;
     travelled+=Math.hypot(s.x-before.x,s.y-before.y,(s.z||0)-(before.z||0));
     m.skShuttle(before);
     assert.ok(Math.abs(s.geoPace-(base+Math.min(.32,.025*travelled)))<1e-9);
   }
   const snap=Y.skPack(m),view=arena(mode,seat).m;Y.skUnpack(view,null,snap,1);
   assert.equal(view.shuttle.geoPace,s.geoPace);
   const receiver=m.players[1-seat];feed(m,receiver);m.afterHit(receiver,{type:'clear'},.82,{});
   assert.equal(s.geoPace,1);
  }
 });
 test(tag+' manual returns draw at most three distinct nodes and cannot farm serve/device/self-toss',()=>{
  const {m,p}=arena(mode,seat);for(const ctx of [{serve:true},{device:true},{ownSide:true}]){feed(m,p);m.afterHit(p,{type:'clear'},.9,ctx);}assert.equal(m.geometryNodes(p).length,0);
  feed(m,p,{lastHitter:seat,selfToss:seat});m.afterHit(p,{type:'clear'},.95,{});assert.equal(m.geometryNodes(p).length,0);
  feed(m,p);m.afterHit(p,{type:'clear'},.54,{});assert.equal(m.geometryNodes(p).length,0);
  feed(m,p);m.afterHit(p,{type:'clear'},.7,{});const first=m.geometryNodes(p)[0];assert.ok(first);assert.equal(first.t,10);
  feed(m,p);m.afterHit(p,{type:'clear'},.7,{});assert.equal(m.geometryNodes(p).length,1);assert.equal(m.geometryNodes(p)[0].id,first.id);
  for(const x of [.7,1.6,5.3])m.geometryNode(p,p.side*x,2,p.z);assert.equal(m.geometryNodes(p).length,3);assert.ok(!m.ents.includes(first));assert.equal(p.cnt.calibrate||0,0);
  const nodes=m.geometryNodes(p);m.resetPoint(false);m.skStep(1);assert.equal(m.geometryNodes(p).length,3);assert.equal(nodes[0].t,10);
  m.phase='rally';m.shuttle.live=false;m.skStep(10.1);assert.equal(m.geometryNodes(p).length,0);
 });
 test(tag+' 22 energy pays for two separately aimed reflector boards across point breaks',()=>{
  const {m,p}=arena(mode,seat);const x=p.x,spec=Y.REFLECTOR;
  assert.equal(Y.reflectorCharges(p),2);p.energy=21;
  assert.ok(!use(m,p,'fanshe'));assert.equal(p.energy,21);assert.equal(m.geometryBoards(p).length,0);
  p.energy=22;assert.ok(use(m,p,'fanshe'));assert.equal(p.energy,0);assert.equal(p.x,x);
  m.skStep(.5);p.skillCd=0;
  const remote=arena(mode,seat).m;remote.players[seat].energy=0;
  let snap=Y.skPack(m);Y.skUnpack(remote,snap,snap,1);
  const ready=Y.skillState(remote,remote.players[seat],'fanshe');
  assert.equal(ready.charges,1);assert.equal(ready.label,'');assert.equal(Y.skillEnergyCost(remote.players[seat],'fanshe'),0);assert.ok(ready.canAct);
  m.resetPoint(false);m.skStep(20);
  assert.equal(Y.reflectorCharges(p),1);assert.equal(m.geometryBoards(p).length,1);
  m.phase='rally';assert.ok(use(m,p,'fanshe'));assert.equal(p.energy,0);
  const boards=m.geometryBoards(p);assert.equal(boards.length,2);assert.notEqual(boards[0].id,boards[1].id);
  assert.ok(Math.hypot(boards[0].x-boards[1].x,boards[0].y-boards[1].y,boards[0].z-boards[1].z)>=.8);
  assert.equal(boards[1].t,spec.duration);assert.equal(boards[1].warm,spec.warmup);
  assert.equal(Y.skillState(m,p,'fanshe').charges,0);assert.ok(!use(m,p,'fanshe'));assert.equal(m.hitCount,0);
  m.skStep(5.5);assert.equal(Y.reflectorCharges(p),1);
  assert.equal(Y.skillEnergyCost(p,'fanshe'),22);assert.ok(!use(m,p,'fanshe'));p.energy=22;
  assert.ok(use(m,p,'fanshe'));assert.equal(m.geometryBoards(p).length,3);
  snap=Y.skPack(m);Y.skUnpack(remote,snap,snap,1);
  assert.equal(Y.reflectorCharges(remote.players[seat]),0);assert.equal(remote.players[seat].cnt.reflectorChargeTime,p.cnt.reflectorChargeTime);
  m.skStep(.5);assert.equal(Y.reflectorCharges(p),0);assert.ok(!use(m,p,'fanshe'));assert.equal(Y.skillEnergyCost(p,'fanshe'),0);
  m.skStep(5.5);assert.equal(Y.reflectorCharges(p),1);assert.equal(m.geometryBoards(p).length,3);
  assert.ok(boards.every(board=>board.t>0),'the earlier boards last past 10 rally seconds');
  assert.ok(!use(m,p,'fanshe'),'the field is still full');
  m.skStep(boards[1].t+.01);assert.equal(m.geometryBoards(p).length,1);
  assert.ok(use(m,p,'fanshe'));assert.equal(p.energy,0);assert.equal(Y.skillEnergyCost(p,'fanshe'),22);
 });
 for(const btn of ['clear','drop','smash'])test(tag+' line on '+btn+' shows a real corner and consumes exactly one point',()=>{
  const {m,p}=arena(mode,seat,['zipao','pingyi']);const node=m.geometryNode(p,p.side*5,2.6,mode==='3d'?-1:0);assert.ok(use(m,p,'zipao'));assert.equal(use(m,p,'zipao'),false);feed(m,p,{y:2.3});const from={x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z};
  const hit=manual(m,p,btn);assert.ok(hit);const c=m.shuttle.ctl;assert.equal(c?.k,'geoLine');assert.equal(m.entOf('geoLineReady',seat),undefined);assert.equal(m.ents.includes(node),false);assert.equal(m.shuttle.x,from.x);assert.equal(c.x,node.x);assert.equal(c.z,node.z);
  const plan={...c},route=m.entOf('geoRoute',seat);assert.ok(route);assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>.3);if(mode==='3d')assert.ok(Math.abs(m.pred.landZ)<2.5);
  const snap=Y.skPack(m),remote=arena(mode,seat).m;Y.skUnpack(remote,snap,snap,1);assert.deepEqual(remote.shuttle.ctl,{...c});remote.shuttle.ctl.x=99;assert.equal(snap.c.x,c.x);
  m.players[1-seat].x=p.dir*.5;m.players[1-seat].z=-2;let prior={...m.shuttle};for(let i=0;i<100&&m.shuttle.ctl;i++){m.skControl(dt);assert.ok(Math.hypot(m.shuttle.x-prior.x,m.shuttle.y-prior.y,(m.shuttle.z||0)-(prior.z||0))<.2);prior={...m.shuttle};}
  assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.x,plan.x);assert.equal(m.shuttle.vx,plan.vx);assert.equal(m.shuttle.vy,plan.vy);assert.equal(m.shuttle.lastHitter,seat);assert.equal(m.shuttle.selfToss,-1);assert.ok(!m.pred.netHit);
 });
 test(tag+' line works with no stored points and never spends on serves, device hits or empty swings',()=>{
  const {m,p}=arena(mode,seat,['zipao','pingyi']);assert.ok(use(m,p,'zipao'));const ready=m.entOf('geoLineReady',seat);
  for(const ctx of [{serve:true},{device:true},{ownSide:true}]){feed(m,p);m.skShot(p,{type:'clear',vx:p.dir*9,vy:8,vz:0},ctx);assert.equal(ctx.geoLine,undefined);assert.ok(m.ents.includes(ready));}
  feed(m,p);const hit=manual(m,p);assert.equal(hit.skill,'zipao');
  if(mode==='3d')assert.equal(m.shuttle.ctl?.k,'geoLine');
  else{
    assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.shot,'drive');
    assert.ok(m.shuttle.speed>14&&!m.pred.netHit&&m.pred.landX*p.dir>4);
    assert.ok(!m.entOf('geoLineReady',seat)&&!m.entOf('geoRoute',seat));
  }
  assert.equal(m.geometryNodes(p).length,1,'only the actual manual contact makes a lasting node');
 });
 test(tag+' a two-point prism refracts two different incoming shots after warmup',()=>{
  const {m,p}=arena(mode,seat,['pingyi','zipao']);m.geometryNode(p,p.side*2,1.6,-1);m.geometryNode(p,p.side*4.8,2.7,1.8);use(m,p,'pingyi');const e=m.entOf('geoPlane',seat);
  assert.equal(e.n,2);assert.equal(e.t,7);assert.equal(m.geometryNodes(p).length,0);
  const center={x:(e.ax+e.bx+e.cx)/3,y:mode==='3d'?1.8:(e.ay+e.by+e.cy)/3,z:(e.az+e.bz+e.cz)/3};
  feed(m,p,center);m._previous3D={z:center.z};m.skShuttle({...m.shuttle});assert.equal(e.n,2);
  e.age=.36;m.skShuttle({...m.shuttle});assert.equal(e.n,1);assert.equal(m.shuttle.lastHitter,seat);assert.equal(m.shuttle.rainbow.o,seat);assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>1);
  assert.equal(m.geometryNodes(p).length,1);const start=m.shuttle.rainbow.start;
  const k=Y.skPack(m),v=arena(mode,seat).m;Y.skUnpack(v,k,k,1);assert.equal(v.shuttle.rainbow.start,start);v.shuttle.rainbow.start++;assert.equal(k.rainbow.start,start);
  m.skShuttle({...m.shuttle});assert.equal(e.n,1);
  m.touchShuttle(m.players[1-seat],'clear','test',null,.8);feed(m,p,center);assert.ok(m.skShuttle({...m.shuttle}));assert.equal(e.n,0);assert.equal(e.t,7);
 });
 test(tag+' prism interception keeps the rainbow through every ready friendly board and counts one return',()=>{
  const {m,p}=arena(mode,seat,['pingyi','fanshe']);p.z=0;
  assert.ok(use(m,p,'pingyi'));const plane=m.entOf('geoPlane',seat);
  p.x=p.side*6.4;p.z=mode==='3d'?.9:0;assert.ok(use(m,p,'fanshe'));
  p.x=p.side*5.7;p.z=mode==='3d'?-.8:0;assert.ok(use(m,p,'fanshe'));
  m.skStep(.5);
  const ready=m.geometryBoards(p);
  const warm=m.addEnt('geoNode',seat,p.side*5.8,3.3,16,{z:0,guard:1,depth:3,warm:.28});
  const rival=m.addEnt('geoNode',1-seat,p.dir*2,2.5,16,{z:0,guard:1,depth:4,warm:0});
  const at={x:plane.x,y:1.6,z:mode==='3d'?plane.z:0};
  feed(m,p,at);assert.ok(m.skShuttle({...m.shuttle}));
  const s=m.shuttle,c=s.ctl,rainbow=s.rainbow;
  assert.equal(plane.n,0);assert.equal(m.hitCount,1);assert.equal(s.lastHitter,seat);
  assert.ok(rainbow?.o===seat);assert.equal(c?.k,'geoLine');
  assert.deepEqual(c.route.map(q=>q.id),ready.map(board=>board.id));
  const prediction=m.pred;
  const snap=JSON.parse(JSON.stringify(Y.skPack(m))),remote=arena(mode,seat).m;Y.skUnpack(remote,snap,snap,1);
  assert.deepEqual(remote.shuttle.ctl.route,c.route);assert.deepEqual(remote.shuttle.rainbow,rainbow);
  const initialSpeed=s.speed;
  for(let i=0;i<180&&c.bounces===0;i++){m.skControl(dt);m.skStep(dt);}
  assert.equal(c.bounces,1);assert.ok(s.speed>initialSpeed);assert.equal(ready[1].guard,1);
  for(let i=0;i<240&&s.ctl;i++){m.skControl(dt);m.skStep(dt);}
  assert.equal(s.ctl,null);assert.equal(c.bounces,2);assert.ok(Math.abs(s.geoPace-exitPace(c,1.47))<1e-9);assert.equal(s.rainbow,rainbow);
  assert.equal(warm.guard,1);assert.equal(rival.guard,1);assert.ok(ready.every(board=>!board.guard));
  assert.equal(m.hitCount,1);assert.ok(!m.pred.netHit);assert.ok(Math.abs(m.pred.landX-prediction.landX)<1e-6);
  assert.ok(m.pred.landX*p.dir>0&&m.pred.landX*p.dir<m.halfOf(1-seat));
 });
 test(tag+' a defensive prism intercepts a serve only in a live reachable lane',()=>{
  const {m,p}=arena(mode,seat,['pingyi','fanshe']);p.x=p.side*.7;p.z=2.3;use(m,p,'pingyi');const e=m.entOf('geoPlane',seat);e.age=1;assert.equal(e.n,1);
  const center={x:(e.ax+e.bx+e.cx)/3,y:mode==='3d'?1.8:(e.ay+e.by+e.cy)/3,z:(e.az+e.bz+e.cz)/3};assert.ok(Y.geometryInside(m,e,center));
  for(const extra of [{ctl:{k:'freeze',o:1-seat,t:.2}},{netHit:true},{held:true},{crossedNet:false},{live:false},{y:4.5},{x:p.dir*3},...(mode==='3d'?[{z:-2.6}]:[])]){
    feed(m,p,{...center,...extra});m._previous3D={z:m.shuttle.z};m.skShuttle({...m.shuttle});assert.equal(e.n,1,JSON.stringify(extra));
    assert.equal(m.shuttle.rainbow,null);
  }
  feed(m,p,{...center,isServe:true});assert.ok(m.skShuttle({...m.shuttle}));
  assert.equal(e.n,0);assert.equal(m.shuttle.lastHitter,seat);assert.equal(m.shuttle.isServe,false);
 });
 test(tag+' a real own return through a spent prism keeps the original trajectory and applies red stamina loss',()=>{
   const {m,p}=arena(mode,seat,['pingyi','zipao']);assert.ok(use(m,p,'pingyi'));const e=m.entOf('geoPlane',seat);
   e.age=.4;e.n=0;
   const z=e.z,y=mode==='3d'?1.5:(e.ay+e.by+e.cy)/3;
   const before={x:p.side*6.14,y,z},after={x:p.side*.7,y,z};
   feed(m,p,{...before,vy:0});
   manual(m,p);
   const incomingHit=m.hitCount,velocity={vx:m.shuttle.vx,vy:m.shuttle.vy,vz:m.shuttle.vz};
   Object.assign(m.shuttle,after);
   assert.ok(Y.geometryEntry(m,e,before,after));assert.equal(!!m.skShuttle(before),false);
   assert.equal(e.n,0);assert.equal(e.t,7);assert.equal(m.hitCount,incomingHit);
   assert.equal(m.shuttle.rainbow.o,seat);assert.deepEqual({vx:m.shuttle.vx,vy:m.shuttle.vy,vz:m.shuttle.vz},velocity);
   const start=m.shuttle.rainbow.start;m.time+=.03;m.skShuttle(before);assert.equal(m.shuttle.rainbow.start,start);
   const r=m.players[1-seat];r.stamina=60;r.energy=0;
   Object.assign(m.shuttle,{x:r.x,crossedNet:true});m.afterHit(r,{type:'drop'},.7,{});
   assert.equal(r.stamina,60-Y.PRISM_SPECTRUM[0].loss);assert.equal(m.shuttle.rainbow,null);assert.equal(e.n,0);
 });
 test(tag+' a sweeping first board starts a single flight that visits every ready board with rising speed',()=>{
   const {m,p}=arena(mode,seat,['fanshe','zipao']);p.x=p.side*2.7;assert.ok(use(m,p,'fanshe'));
   p.x=p.side*5.7;p.z=mode==='3d'?-.5:0;assert.ok(use(m,p,'fanshe'));
   m.skStep(6.05);p.x=p.side*6.55;p.z=mode==='3d'?1.65:0;assert.ok(use(m,p,'fanshe'));
   m.skStep(.32);
   const [a,b,c]=m.geometryBoards(p);assert.ok(a&&b&&c);
   const before={x:a.x-p.side*.84,y:a.y,z:a.z},after={x:a.x+p.side*.69,y:a.y,z:a.z};
   feed(m,p,after);assert.ok(m.skShuttle(before));
   const ctl=m.shuttle.ctl;assert.deepEqual(ctl.route.map(q=>q.id),[b.id,c.id]);assert.equal(m.hitCount,1);
   assert.equal(a.guard,0);assert.equal(b.guard,1);assert.equal(c.guard,1);
   const stageSpeeds=[m.shuttle.speed];
   for(let i=0;i<150&&m.shuttle.ctl;i++){
     const count=ctl.bounces;m.skControl(dt);if(ctl.bounces>count&&m.shuttle.ctl)stageSpeeds.push(m.shuttle.speed);
   }
   assert.equal(stageSpeeds.length,2);assert.ok(stageSpeeds[1]>stageSpeeds[0]);assert.equal(ctl.bounces,3);
   assert.ok(!m.shuttle.ctl);assert.ok(!b.guard&&!c.guard);assert.equal(m.hitCount,1);
   assert.ok(Math.abs(m.shuttle.geoPace-exitPace(ctl,1.48))<1e-9);assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);
   assert.ok(m.shuttle.speed*m.shuttleScale()>stageSpeeds[1]);
   const base=mode==='3d'?Y.COURT3D.flightPace:1;
   assert.ok(Math.abs(m.realT(m.shuttle.geoPace*base)-1)<1e-9);
 });
 test(tag+' a board chain bends inside the prism without spending its defensive charge',()=>{
   const {m,p}=arena(mode,seat,['fanshe','pingyi']);p.z=0;
   assert.ok(use(m,p,'pingyi'));const e=m.entOf('geoPlane',seat);
   p.x=p.side*2.6;assert.ok(use(m,p,'fanshe'));
   p.x=p.side*6.5;assert.ok(use(m,p,'fanshe'));m.skStep(.45);
   const [a,b]=m.geometryBoards(p);
   feed(m,p,{x:a.x,y:a.y,z:a.z});assert.ok(m.skShuttle({...m.shuttle}));
   const ctl=m.shuttle.ctl;assert.equal(ctl.route.length,1);
   for(let i=0;i<100&&!m.shuttle.rainbow&&m.shuttle.ctl;i++)m.skControl(dt);
   const turn=ctl.route.find(q=>q.prism===e.id);assert.ok(turn);
   assert.ok(Y.geometryInside(m,e,turn));assert.ok(Math.abs(turn.y-a.y)>.04||Math.abs(turn.z-a.z)>.04);
   assert.equal(e.n,1);assert.equal(b.guard,1);assert.equal(m.shuttle.rainbow.o,seat);
   const snap=Y.skPack(m),remote=arena(mode,seat).m;Y.skUnpack(remote,snap,snap,1);
   assert.equal(remote.shuttle.rainbow.start,m.shuttle.rainbow.start);assert.equal(remote.shuttle.ctl.route[0].prism,e.id);
   const start=m.shuttle.rainbow.start;
   for(let i=0;i<150&&m.shuttle.ctl;i++){m.skControl(dt);m.skStep(dt);}
   assert.equal(e.n,1);assert.equal(b.guard,0);assert.equal(ctl.bounces,2);assert.equal(m.shuttle.rainbow.start,start);
   assert.ok(!m.shuttle.ctl&&!m.pred.netHit&&m.pred.landX*p.dir>0);
 });
 test(tag+' the free flight after the last board can refract once without another hit',()=>{
   const {m,p}=arena(mode,seat,['fanshe','pingyi']);p.x=p.side*2.7;p.z=0;
   assert.ok(use(m,p,'pingyi'));const e=m.entOf('geoPlane',seat);
   p.x=p.side*6.15;assert.ok(use(m,p,'fanshe'));m.skStep(.45);
   const [board]=m.geometryBoards(p);
   feed(m,p,{x:board.x,y:board.y,z:board.z});assert.ok(m.skShuttle({...m.shuttle}));
   assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.geoPace,1.16);
   for(let i=0;i<140&&!m.shuttle.rainbow;i++)m.step(dt);
   assert.ok(m.shuttle.rainbow);assert.ok(m.shuttle.geoPace>1.3);
   const pace=m.shuttle.geoPace;for(let i=0;i<24;i++)m.step(dt);
   assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);assert.ok(m.shuttle.geoPace>pace&&m.shuttle.geoPace<=1.31+.32);
   assert.equal(m.hitCount,1);assert.equal(e.n,1);
 });
 test(tag+' an offensive fold uses the prism without spending a defensive charge',()=>{
   for(const btn of ['drop','clear']){
     const {m,p}=arena(mode,seat,['zipao','pingyi']);p.z=0;assert.ok(use(m,p,'pingyi'));
     const e=m.entOf('geoPlane',seat);m.skStep(.5);assert.ok(use(m,p,'zipao'));
     feed(m,p,{x:p.side*4.3,y:2.3,z:p.z});assert.ok(manual(m,p,btn));
     const ctl=m.shuttle.ctl;assert.ok(ctl?.route.at(-1).prism===e.id);assert.ok(Y.geometryInside(m,e,ctl.route.at(-1)));
     assert.equal(e.n,1);assert.equal(m.entOf('geoLineReady',seat),undefined);
     const planned=m.pred.landX;
     for(let i=0;i<150&&m.shuttle.ctl;i++){m.skControl(dt);m.skStep(dt);}
     assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.rainbow.o,seat);assert.ok(Math.abs(m.shuttle.geoPace-exitPace(ctl,1.15))<1e-9);
     assert.equal(e.n,1);assert.ok(Math.abs(m.pred.landX-planned)<1e-8);assert.ok(!m.pred.netHit);
     if(mode==='3d')assert.ok(btn==='drop'?planned*p.dir<3.4:planned*p.dir>3.4);
     else{
       assert.equal(ctl.route.at(-1).y,Math.max(e.ay,e.by,e.cy));assert.ok(m.shuttle.vy<0);
       assert.equal(m.hitCount,1);assert.ok(m.events.some(e=>e.id==='zipao'&&e.label?.includes('借镜下压')));
     }
   }
 });
 test(tag+' frame crossing uses the entry, and an unreturned rainbow scores without a status',()=>{
  const {m,p}=arena(mode,seat,['pingyi','zipao']);use(m,p,'pingyi');const e=m.entOf('geoPlane',seat);e.age=1;
  const y=mode==='3d'?1.7:.6,z=mode==='3d'?(e.az+e.bz+e.cz)/3:0,from={x:p.side*.1,y,z},to={x:p.side*6.4,y,z};
  const entry=Y.geometryEntry(m,e,from,to);feed(m,p,to);m._previous3D={z};assert.ok(m.skShuttle(from));assert.equal(m.shuttle.x,entry.x);
  for(let i=0;i<800&&m.phase==='rally';i++)m.step(dt);
  assert.equal(m.score[seat],1);assert.ok(!m.events.some(e=>e.spectrum!=null));m.resetPoint(false);assert.equal(m.shuttle.rainbow,null);
 });
 test(tag+' seven touch colours apply exactly one distinct effect and never infect the return',()=>{
  for(let i=0;i<7;i++){
   const {m,p}=arena(mode,seat,['pingyi','zipao']),r=m.players[1-seat];use(m,p,'pingyi');const e=m.entOf('geoPlane',seat);e.age=1;
   const center={x:(e.ax+e.bx+e.cx)/3,y:1.6,z:(e.az+e.bz+e.cz)/3};feed(m,p,center);m._previous3D={z:center.z};assert.ok(m.skShuttle({...m.shuttle}));
   const start=m.shuttle.rainbow.start;m.time=start+(i+7)*.16+.02;assert.equal(Y.prismIndex(start,m.time),i);
   p.stamina=70;p.energy=50;r.energy=50;r.stamina=60;r.swing={t:.1,dur:.4,btn:'drop'};m.shuttle.crossedNet=true;m.shuttle.x=r.x;
   m.afterHit(r,{type:'drop'},.7,{});assert.equal(m.shuttle.rainbow,null);
   const results=m.events.filter(e=>e.spectrum!=null);assert.equal(results.length,1);assert.equal(results[0].spectrum,i);
   if(i===0){assert.equal(r.stamina,60-Y.PRISM_SPECTRUM[0].loss);assert.equal(m.mods(r).move,.70);assert.equal(r.buff.prismBurn,1.4);}
   if(i===1){m.inputs[r.idx].move=1;m.inputs[r.idx].strafe=1;m.updatePlayer(r,dt);if(mode==='2d')assert.ok(r.vx*r.dir<0);else{assert.ok(r.vz<0);assert.ok(r.vx*r.dir>0);}}
   if(i===2){
     assert.equal(r.buff.prismGlare,1);assert.ok(!Y.clubVisibility(m,r.idx).hidden);
     assert.ok(!Y.clubVisibility(m,p.idx).hidden);assert.ok(Y.clubHintHidden(m,r.idx));
     m.shuttle.x=r.side*2;assert.ok(!Y.clubVisibility(m,null).hidden);assert.ok(Y.clubHintHidden(m,null));
     m.shuttle.x=p.side*2;assert.ok(!Y.clubVisibility(m,null).hidden);assert.equal(Y.clubVisibility(m,null).glareSide,r.side);
   }
   if(i===3){
     assert.equal(r.buff.prismThorns,2.2);m.handlePress(r,{btn:'jump'});assert.ok(r.onGround);
     const was=r.swing.t;m.updatePlayer(r,dt);assert.ok(Math.abs(r.swing.t-was-dt*.6)<1e-7);
   }
   if(i===4){
     const keys=['clear','drop','smash'],mapped=keys.map(key=>Y.prismShotButton(r.buff,key));
     assert.equal(new Set(mapped).size,3);assert.ok(mapped.every((key,j)=>key!==keys[j]));
     for(const [j,btn] of keys.entries()){
       r.swing=null;r.shotQueue3D=null;r.cooldown=0;
       m.inputs[r.idx].presses.push({btn});m.updatePlayer(r,dt);
       assert.equal((r.shotQueue3D||r.swing).btn,mapped[j]);
     }
     for(const btn of ['jump','skill','skill2'])assert.equal(Y.prismShotButton(r.buff,btn),btn);
   }
   if(i===5){assert.equal(m.mods(r).move,.30);assert.equal(r.buff.prismFrost,1.8);}
   if(i===6){assert.equal(r.energy,32);assert.equal(p.energy,50);}
   if(i!==6){const frames=Math.ceil(Y.PRISM_SPECTRUM[i].duration/dt)+2;for(let n=0;n<frames;n++)m.updatePlayer(r,dt);
     assert.ok(!Object.keys(r.buff).some(k=>k.startsWith('prism')&&r.buff[k]>0));assert.equal(m.mods(r).noJump,0);
     assert.equal(Y.prismShotButton(r.buff,'clear'),'clear');assert.ok(!Y.clubVisibility(m,r.idx).hidden);}
   m.resetPoint(false);assert.equal(m.mods(p).move,1);assert.equal(m.mods(r).move,1);assert.ok(!(r.buff.prismDizzy>0));
  }
 });
 test(tag+' device contact and clones clear the rainbow without a status',()=>{
  for(const clone of [false,true]){
   const {m,p}=arena(mode,seat,['pingyi','zipao']),r=m.players[1-seat];use(m,p,'pingyi');const e=m.entOf('geoPlane',seat);e.age=1;
   feed(m,p,{x:e.x,y:1.5,z:e.z});m._previous3D={z:e.z};assert.ok(m.skShuttle({...m.shuttle}));m.shuttle.crossedNet=true;m.shuttle.x=r.x;
   m.cloneHitting=clone?{o:r.idx}:null;m.afterHit(r,{type:'clear'},.8,{device:!clone});assert.equal(m.shuttle.rainbow,null);assert.ok(!m.events.some(e=>e.spectrum!=null));
  }
 });
}
test('all geometric skills expose current names, instructions and three teaching stages',()=>{
 for(const mode of ['2d','3d'])for(const id of ['biaochi','fanshe','zipao','pingyi'])assert.equal(Y.skillGuide(id,mode).steps.length,3);
 assert.equal(Y.SKILLS.fanshe.cost,22);assert.equal(Y.skillDescription('zipao','3d').cost,16);assert.equal(Y.skillDescription('zipao','2d').cost,18);assert.equal(Y.SKILLS.pingyi.cost,28);assert.equal(Y.SKILLS.biaochi.name,'落点成图');assert.match(Y.SKILLS.zipao.prose,/顶点/);assert.match(Y.SKILLS.pingyi.prose,/每0\.16秒换色/);
});
for(const mode of ['2d','3d'])test(mode+' geometric settling requires proximity and low movement speed, not the mere presence of nodes',()=>{
 const {m,p}=arena(mode,0);feed(m,p);m.geometryNode(p,p.x+p.dir*.6,Y.C.SHOULDER,p.z||0);assert.ok(m.geometrySteady(p));assert.equal(m.skHitQ(p,.2,{}),.84);assert.ok(m.mods(p).timing>1);
 p.vx=3;assert.equal(m.geometrySteady(p),false);assert.equal(m.skHitQ(p,.2,{}),.2);p.vx=0;p.x-=2;assert.equal(m.geometrySteady(p),false);p.x+=2;
 for(const ctx of [{serve:true},{device:true},{ownSide:true}])assert.equal(m.skHitQ(p,.2,ctx),.2);m.skillsOn=false;assert.equal(m.skHitQ(p,.2,{}),.2);
});
for(const mode of ['2d','3d'])test(mode+' line safety fallback does not spend the prepared shot or point',()=>{
 const {m,p}=arena(mode,0,['zipao','pingyi']);use(m,p,'zipao');feed(m,p,{x:p.dir*.1});const ready=m.entOf('geoLineReady',0),ctx={};m.skShot(p,{type:'clear',vx:p.dir*8,vy:8,vz:0},ctx);assert.equal(ctx.geoLine,undefined);assert.ok(m.ents.includes(ready),'overreaching across the net cannot pull a ball back through it');
});
test('all seven prism spectrum triggers emit rich notices, toasts, bursts, status VFX and touch control cues',()=>{
 const {loadGame}=require('./wechat-test-harness');
 const h=loadGame(),a=h.app,YY=h.YY;
 try{
  for(const mode of ['2d','3d']){
   a.settings.courtMode=mode;YY.Profile.choose('char','xiaohong');a.quick.opp='lingfeng';a.startQuick();
   const m=a.match,r=m.players[1],me=m.players[0];m.phase='rally';
   for(let i=0;i<YY.PRISM_SPECTRUM.length;i++){
    const hue=YY.PRISM_SPECTRUM[i];
    const notice=YY.matchNotice({type:'skillProc',p:1,id:'pingyi',spectrum:i},{mine:false});
    assert.equal(notice.toast,true);assert.equal(notice.color,hue.color);assert.match(notice.title,new RegExp(hue.effect));
    a.R.matchNotice({type:'skillProc',p:1,id:'pingyi',spectrum:i},m,{mine:false});
    assert.equal(a.R.effectToast.color,hue.color);assert.ok(a.R.prismBursts.length>0);
    m.shuttle.live=true;m.shuttle.rainbow={o:0,start:m.time-i*.16,hit:1};
    r.buff={prismBurn:1,prismDizzy:1,prismGlare:1,prismThorns:1,prismScrambleA:1,prismFrost:1};
    a.R.draw(m,{},1/60);
   }
   me.buff={prismDizzy:1.2,prismThorns:1.5,prismScrambleA:2.0};
   h.texts.length=0;a.ui.draw();
   assert.ok(h.texts.includes('左右反转'),'dizzy shows reversal cue on movement pad');
   assert.ok(h.texts.includes('禁跳'),'thorns shows jump lock cue on jump button');
   assert.ok(h.texts.some(t=>t.startsWith('→')),'scramble shows swapped shot label on shot buttons');
  }
 }finally{a.destroy();}
});

for(const seat of [0,1]){
 const tag='2D 折点抢攻 '+seat;
 function land(m,p){
  const target=m.pred.landX;
  for(let i=0;i<450&&m.phase==='rally';i++)m.step(dt);
  assert.equal(m.score[p.idx],1);assert.ok(Math.abs(m.shuttle.x-target)<.02);
  assert.equal(m.hitCount,1);assert.equal(m.events.filter(e=>e.type==='hit').length,1);
 }
 test(tag+' 先经顺路顶点再取最高点，低点抬角过网，高点向下且落点更近',()=>{
  const depths=[];
  for(const height of [1.6,2.5,3.35]){
   const {m,p}=arena('2d',seat);p.energy=18;p.x=p.side*4.8;
   const top=m.geometryNode(p,p.side*1.65,height);
   const via=m.geometryNode(p,p.side*3.3,1.55);
   const far=m.geometryNode(p,p.side*6.1,.85);
   feed(m,p);assert.ok(use(m,p,'zipao'));assert.equal(p.energy,0);
   m.skStep(dt);assert.equal(m.entOf('geoLineReady',seat).peakY,height);
   assert.equal(manual(m,p).skill,'zipao');
   const s=m.shuttle,c=s.ctl;
   assert.ok(c.attack);assert.equal(c.route.at(-1).id,top.id);
   if(height<3)assert.equal(c.route[0].id,via.id);
   assert.ok(m.ents.includes(far));assert.ok(!m.ents.includes(top));
   assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);depths.push(m.pred.landX*p.dir);
   if(height>=2.5)assert.ok(c.vy<0);
   const snap=JSON.parse(JSON.stringify(Y.skPack(m))),view=arena('2d',seat).m;
   Y.skUnpack(view,snap,snap,1);assert.deepEqual(view.shuttle.ctl,c);
   assert.equal(view.entOf('geoRoute',seat).arc.length,4);
   land(m,p);
  }
  assert.ok(depths[0]>depths[1]&&depths[1]>depths[2],depths.join(','));
 });
 test(tag+' 反射板截击接高板，逐块触发且只算一拍',()=>{
  const {m,p}=arena('2d',seat);p.energy=40;
  assert.ok(use(m,p,'fanshe',{x:.35,y:.05}));assert.ok(use(m,p,'fanshe',{x:.8,y:.85}));
  m.skStep(.4);const [a,b]=m.geometryBoards(p);
  assert.ok(use(m,p,'zipao'));assert.equal(p.energy,0);
  feed(m,p,{x:a.x,y:a.y});assert.ok(m.skShuttle({...m.shuttle}));
  const s=m.shuttle,c=s.ctl;
  assert.equal(c.bounces,1);assert.equal(a.guard,0);assert.equal(b.guard,1);
  assert.equal(c.route.at(-1).id,b.id);assert.equal(m.entOf('geoLineReady',seat),undefined);
  for(let i=0;i<90&&s.ctl;i++)m.step(dt);
  assert.equal(b.guard,0);assert.equal(c.bounces,2);assert.ok(s.vy<0);
  assert.ok(Math.abs(s.geoPace-exitPace(c,1.32))<1e-9);
  assert.ok(m.events.some(e=>e.id==='zipao'&&e.label?.includes('借板下压')));
  land(m,p);
 });
 test(tag+' 首板已在最高处时直接下压，保留较低的第二块板',()=>{
  const {m,p}=arena('2d',seat);
  assert.ok(use(m,p,'fanshe',{x:.65,y:.7}));assert.ok(use(m,p,'fanshe',{x:-.1,y:.1}));
  m.skStep(.45);const [high,low]=m.geometryBoards(p);
  assert.ok(use(m,p,'zipao'));feed(m,p,{x:high.x,y:high.y});
  assert.ok(m.skShuttle({...m.shuttle}));
  assert.equal(m.shuttle.ctl,null);assert.ok(m.shuttle.vy<0);
  assert.equal(high.guard,0);assert.equal(low.guard,1);assert.equal(m.shuttle.geoPace,1.16);
  assert.ok(!m.entOf('geoLineReady',seat));land(m,p);
 });
 test(tag+' 亲手借高板出球，未展开的板保留',()=>{
  const {m,p}=arena('2d',seat);assert.ok(use(m,p,'fanshe',{x:.48,y:.48}));m.skStep(.4);
  assert.ok(use(m,p,'fanshe',{x:-.6,y:.9}));const [ready,warm]=m.geometryBoards(p);
  feed(m,p);assert.ok(use(m,p,'zipao'));manual(m,p,'drop');
  const s=m.shuttle;assert.equal(s.ctl.route.at(-1).id,ready.id);
  assert.equal(ready.guard,1);
  for(let i=0;i<70&&s.ctl;i++)m.step(dt);
  assert.equal(ready.guard,0);assert.equal(warm.guard,1);
  assert.ok(s.geoPace>1.16&&s.vy<0);land(m,p);
 });
 test(tag+' 棱镜拦截扣一次，彩虹只染一次，保留抢攻落点和七色状态',()=>{
  const {m,p}=arena('2d',seat,['pingyi','zipao']);
  m.geometryNode(p,p.side*2.3,3.3);m.geometryNode(p,p.side*4.9,2.1);
  assert.ok(use(m,p,'pingyi'));m.skStep(.45);const e=m.entOf('geoPlane',seat);
  assert.equal(e.n,2);assert.ok(use(m,p,'zipao'));
  feed(m,p,{x:e.x,y:(e.ay+e.by+e.cy)/3});assert.ok(m.skShuttle({...m.shuttle}));
  const s=m.shuttle,first=s.rainbow,target=m.pred.landX;
  assert.equal(e.n,1);assert.equal(s.ctl.route.at(-1).prism,e.id);
  assert.ok(!m.entOf('geoLineReady',seat));assert.equal(s.ctl.vy<0,true);
  for(let i=0;i<110&&s.ctl;i++)m.step(dt);
  assert.equal(s.rainbow,first);assert.equal(s.ctl,null);assert.equal(e.n,1);
  assert.ok(s.geoPace>1.15&&Math.abs(m.pred.landX-target)<.02);
  assert.equal(m.hitCount,1);
  const rival=m.players[1-seat];s.crossedNet=true;s.x=rival.x;
  m.afterHit(rival,{type:'clear'},.8,{});
  assert.equal(s.rainbow,null);assert.equal(s.geoPace,1);
  assert.equal(m.events.filter(e=>e.spectrum!=null).length,1);
 });
 test(tag+' 准备超时不截球，3D 保留原有能耗与技能说明',()=>{
  for(const mode of ['2d','3d']){
   const {m,p}=arena(mode,seat);const cost=mode==='2d'?18:16;
   p.energy=cost-1;assert.equal(use(m,p,'zipao'),false);
   p.energy=cost;assert.ok(use(m,p,'zipao'));assert.equal(p.energy,0);
   assert.equal(Y.skillDescription('zipao',mode).desc.includes('折点抢攻'),mode==='2d');
   m.skStep(6.01);assert.ok(!m.entOf('geoLineReady',seat));
   feed(m,p);assert.notEqual(manual(m,p).skill,'zipao');
  }
 });
}
