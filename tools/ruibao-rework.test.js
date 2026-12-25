'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const DT=Y.C.DT,copy=x=>JSON.parse(JSON.stringify(x));
function arena(space=false,side=0,acts=['diban','huiguo']){
 const skills=[Y.skillSet('lingfeng'),Y.skillSet('canglan')];skills[side]=Y.skillSet('ruibao',acts);
 const m=new(space?Y.Match3D:Y.Match)({skills}),p=m.players[side],o=m.players[1-side];
 m.phase='rally';m.shuttle.live=false;Object.assign(p,{x:p.side*3.2,z:.35,energy:100,stamina:65});o.x=o.side*5.9;o.z=-1.7;return{m,p,o};
}
function use(m,p,id,dir=0){p.skillCd=0;if(m.courtMode==='3d')m.inputs[p.idx].move=dir;assert.ok(m.useSkill(p,p.kit.act.indexOf(id),{aim:dir?{x:dir,y:0}:0}),id);}
function feed(m,p,extra={}){Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:2.4,z:p.z,vz:0,vx:-p.dir*13,vy:-1,live:true,held:false,ctl:null,netHit:false,crossedNet:true,lastHitter:1-p.idx,selfToss:-1,tossSkill:null,wok:null,slam:null,cookShot:null,...extra});m.hitCount++;m.rePred();}
function stroke(m,p,btn='clear'){
 const sw={btn,t:Y.C.SW_SWEET,dur:.45,style:btn};p.swing=sw;
 const random=Math.random;Math.random=()=>.42;try{m.doHit(p,sw,.03,m.reachFor(p));}finally{Math.random=random;}
 const e=m.events.findLast(e=>e.type==='hit');p.swing=null;return e;
}
function stepUntil(m,fn,seconds=3){for(let i=0;i<seconds/DT&&!fn()&&m.phase==='rally';i++)m.step(DT);assert.ok(fn(),'condition reached: '+JSON.stringify({phase:m.phase,s:m.shuttle.x,y:m.shuttle.y,slam:m.shuttle.slam}));}
function catchBun(m,p){
 feed(m,p,{x:p.x+p.dir*.75,y:1.8,vx:-p.dir*5,vy:1});
 use(m,p,'baozi');assert.ok(m.entOf('bunFly',p.idx));assert.ok(!m.shuttle.bun);
 stepUntil(m,()=>!!m.shuttle.bun,.6);assert.equal(m.shuttle.bun.o,p.idx);
}
function legal(m,p){const s=m.shuttle,r=m.courtMode==='3d'?Y.simulate3D(s,m.physEnv(),false):Y.simulate(s.x,s.y,s.vx,s.vy,6,false,false,m.physEnv());assert.ok(!r.netHit&&p.dir*r.landX>.5&&p.dir*r.landX<Y.C.HALF-.1,JSON.stringify(r));if(m.courtMode==='3d')assert.ok(Math.abs(r.landZ)<=2.4);return r;}
for(const space of[false,true])for(const side of[0,1]){
 const label=(space?'3D':'2D')+' seat '+side;
 test(label+': floor and wok preparations persist, but missed projectiles never attach to a later hit',()=>{
  for(const pair of[['diban','huiguo'],['diban','baozi'],['huiguo','baozi']]){
   const {m,p}=arena(space,side,pair);for(const id of pair)use(m,p,id);
   const energy=100-pair.reduce((n,id)=>n+Y.SKILLS[id].cost,0);assert.equal(p.energy,energy);
   for(const id of pair){
    if(id==='baozi'){assert.ok(m.entOf('bunFly',side));assert.ok(!Y.skillPrepared(m,p,id));continue;}
    assert.ok(Y.skillPrepared(m,p,id));p.energy=0;p.skillCd=0;assert.equal(m.useSkill(p,p.kit.act.indexOf(id)),false);assert.equal(p.energy,0);}
   m.phase='point';m.skReset(false);for(const id of pair)assert.equal(!!Y.skillPrepared(m,p,id),id!=='baozi');m.phase='rally';
   feed(m,p);stroke(m,p);
   for(const id of pair)assert.ok(!Y.skillPrepared(m,p,id));
   if(pair.includes('diban')){assert.ok(m.shuttle.slam);assert.equal(m.entsOf('wall',side).length,2);}
   if(pair.includes('huiguo'))assert.equal(m.shuttle.wok.o,side);
   assert.ok(!m.shuttle.bun);
  }
 });
 test(label+': floor outlet queues before a bounce, costs no extra energy, and exits to two legal zones',()=>{
  const lands=[];
  for(const dir of[1,-1]){
   const {m,p}=arena(space,side);feed(m,p,{y:1.7});use(m,p,'diban');p.energy=0;const count=m.hitCount;
   use(m,p,'diban',dir);assert.equal(p.energy,0);assert.ok(m.shuttle.slam.outlet);assert.equal(m.hitCount,count);
   stepUntil(m,()=>!m.shuttle.slam&&m.shuttle.cookShot?.kind==='diban',2);
   assert.ok(m.shuttle.cookShot.heat>=1);const r=legal(m,p);assert.ok(r.t>=.35);lands.push(p.dir*r.landX);
   stepUntil(m,()=>m.shuttle.crossedNet,2);assert.ok(p.buff.cookChain>0);assert.equal(p.cnt.cook.last,'diban');
  }
  assert.ok(lands[0]>lands[1]+2.5,JSON.stringify(lands));
 });
 test(label+': bun release improves slow flight, preserves ownership and chooses near/deep or a lateral lane',()=>{
  const lands=[];
  for(const dir of[1,-1]){
   const {m,p}=arena(space,side,['baozi','huiguo']);catchBun(m,p);stroke(m,p);assert.ok(m.shuttle.bun.st>=8);
   const own=m.shuttle.lastHitter,at=[m.shuttle.x,m.shuttle.y,m.shuttle.z],energy=p.energy;
   if(space)m.inputs[side].strafe=.35;
   use(m,p,'baozi',dir);assert.equal(m.shuttle.bun,null);assert.equal(m.shuttle.lastHitter,own);assert.deepEqual([m.shuttle.x,m.shuttle.y,m.shuttle.z],at);
   assert.equal(p.energy,Math.min(100,energy+6));const r=legal(m,p);assert.ok(r.t>=.35);lands.push(p.dir*r.landX);
   if(space)assert.ok(Math.abs(r.landZ-(p.z+.35*3.6))<.15);
  }assert.ok(lands[0]>lands[1]+2.5);
  const {m,p,o}=arena(space,side,['baozi','huiguo']);feed(m,p,{bun:{o:side,st:20,t:6}});const state=copy(m.shuttle);assert.equal(m.bunRelease(p),false);assert.deepEqual(copy(m.shuttle),state);assert.equal(m.shuttle.lastHitter,o.idx);
 });
 test(label+': bun into floor earns real combination fire, while duplicate callbacks cannot farm it',()=>{
  const {m,p}=arena(space,side,['diban','baozi']);feed(m,p,{bun:{o:side,st:18,t:6},y:1.7});use(m,p,'diban');
  assert.equal(m.shuttle.bun,null);assert.equal(m.shuttle.slam.steam,1);assert.equal(p.cnt.cook.last,'baozi');
  use(m,p,'diban',-1);stepUntil(m,()=>m.shuttle.crossedNet,3);assert.ok(p.buff.cookFire>0);assert.equal(p.cnt.ztGain,12);
  const en=p.energy,st=p.stamina;m.zheteng(p,'duplicate','diban');assert.equal(p.energy,en);assert.equal(p.stamina,st);
  feed(m,p);const hit=stroke(m,p,'smash');assert.ok(hit.q>=.92);assert.equal(p.buff.cookFire,0);legal(m,p);
 });
 test(label+': floor recall is continuous and gives a manual follow-up rather than an automatic attack',()=>{
  const {m,p}=arena(space,side);feed(m,p,{y:1.7});use(m,p,'diban');use(m,p,'diban',-1);stepUntil(m,()=>m.shuttle.crossedNet,3);
  use(m,p,'huiguo');const hits=m.stats[side].hits;use(m,p,'huiguo');assert.equal(m.shuttle.ctl.k,'wok');assert.equal(m.shuttle.ctl.pan,true);
  stepUntil(m,()=>!m.shuttle.ctl,2);assert.equal(m.stats[side].hits,hits);assert.equal(m.shuttle.selfToss,side);assert.ok(p.buff.cookFire>0&&p.buff.wokFollow>0);
  const hit=stroke(m,p,'smash');assert.ok(hit.q>=.92);assert.equal(m.shuttle.selfToss,-1);assert.equal(p.cnt.cook.last,'huiguo');legal(m,p);
 });
 test(label+': recalled filling only transfers on a second physical throw',()=>{
  const {m,p}=arena(space,side,['baozi','huiguo']);use(m,p,'huiguo');catchBun(m,p);stroke(m,p);
  const pressure=m.shuttle.bun.st;use(m,p,'huiguo');assert.equal(m.shuttle.ctl.k,'wok');stepUntil(m,()=>!m.shuttle.ctl,2);
  assert.equal(m.shuttle.bun,null);assert.ok(Y.skillRecastReady(m,p,'baozi'));assert.ok(p.cnt.cook.filling.st>=pressure);
  const hit=stroke(m,p,'smash');assert.ok(hit.q>=.95);assert.ok(!m.shuttle.bun);
  p.energy=0;use(m,p,'baozi');const fly=m.entOf('bunFly',side);
  assert.ok(fly.charge>=pressure);assert.ok(!m.shuttle.bun);assert.equal(p.cnt.cook.filling,undefined);
  Object.assign(fly,{x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z});m.skStep(DT);
  assert.ok(m.shuttle.bun.st>=pressure);assert.equal(p.energy,0);assert.equal(p.buff.bunRethrow,0);
  use(m,p,'baozi',1);assert.equal(m.shuttle.bun,null);legal(m,p);
 });
}
test('3D thrown bun travels into the actual shuttle lane and catches without changing ball ownership',()=>{
 for(const side of[0,1]){
  const {m,p}=arena(true,side,['baozi','diban']);p.z=-1.0;feed(m,p,{x:p.x+p.dir*1.4,y:2.7,z:.65,vx:-p.dir*6,vy:0});
  use(m,p,'baozi');const e=m.entOf('bunFly',side);assert.ok(e&&e.vz>0);const initial=e.z;
  stepUntil(m,()=>!!m.shuttle.bun,1.5);assert.ok(e.z>initial+.3);assert.equal(m.shuttle.lastHitter,1-side);assert.equal(m.shuttle.bun.o,side);
 }
});
test('passive refunds are capped, chain state is serialized independently, and transient flight ends with the rally',()=>{
 const {m,p}=arena(false,0);p.energy=0;p.stamina=0;
 for(let i=0;i<8;i++){m.hitCount++;m.zheteng(p,'success',i%2?'baozi':'diban');}
 assert.equal(p.energy,24);assert.equal(p.stamina,32);assert.ok(p.buff.cookFire>0);
 const sn=copy(Y.skPack(m)),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,sn,1);assert.deepEqual(copy(view.players[0].cnt.cook),copy(p.cnt.cook));
 view.players[0].cnt.cook.seen.baozi=-100;assert.notEqual(sn.p[0][12].cook.seen.baozi,-100);
 m.shuttle.cookShot={o:0,kind:'baozi',heat:1};m.shuttle.live=false;m.skStep(DT);assert.equal(m.shuttle.cookShot,null);
 Y.skUnpack(view,null,null,0);assert.equal(view.shuttle.cookShot,null);
});
test('queued outlets preserve the chosen depth and lane even if the player moves before the cooldown ends',()=>{
 for(const space of[false,true]){
  const {m,p}=arena(space,0);feed(m,p,{y:1.7});use(m,p,'diban');p.skillCd=.08;p.energy=0;
  m.inputs[0].move=1;m.inputs[0].strafe=.4;
  assert.ok(m.useSkill(p,0,{aim:{x:1,y:0}}));assert.ok(p.cnt.skillBuffer.cookTarget.deep);
  const z=p.cnt.skillBuffer.cookTarget.z;m.inputs[0].move=-1;m.inputs[0].strafe=-.4;
  stepUntil(m,()=>!m.shuttle.slam&&m.shuttle.cookShot?.kind==='diban',2);
  const r=legal(m,p);assert.ok(r.landX>4.5);if(space)assert.ok(Math.abs(r.landZ-z)<.15);
 }
});
test('expired prepared filling cannot be reused by a later fresh bun, and a missed recalled ball still loses the point',()=>{
 const {m,p}=arena(false,0,['huiguo','baozi']);p.cnt.cook={filling:{o:0,st:30,t:6}};p.buff.bunRethrow=.01;m.step(.02);assert.equal(p.cnt.cook.filling,undefined);
 catchBun(m,p);stroke(m,p,'drop');assert.ok(m.shuttle.bun.st<30);
 use(m,p,'huiguo');use(m,p,'huiguo');stepUntil(m,()=>!m.shuttle.ctl,2);
 stepUntil(m,()=>m.phase==='point',3);assert.deepEqual(m.score,[0,1]);
});
