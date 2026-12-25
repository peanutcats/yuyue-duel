'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
function arena(mode,seat,kit,opponent='xingxing',oppKit=['xingmen','yueliang']){
  const kits=[];kits[seat]=Y.skillSet('xiaoguan',kit);kits[1-seat]=Y.skillSet(opponent,oppKit);
  const m=Y.createMatch({courtMode:mode,skills:kits}),p=m.players[seat],o=m.players[1-seat];m.phase='rally';
  for(const q of [p,o])Object.assign(q,{x:q.side*3.5,z:q.dir*.8,energy:100});
  m.shuttle.live=m.shuttle.held=false;
  const book=()=>m.handlePress(p,{btn:'sketch'}),cast=(id,aim)=>{p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});};
  function incoming(q,btn){
    const s=m.shuttle;Object.assign(s,{x:q.x+q.dir*.5,y:2.25,z:q.z||0,vx:-q.dir*6,vy:0,vz:0,crossedNet:true,
      live:true,held:false,netHit:false,ctl:null,isServe:false,selfToss:-1,lastHitter:1-q.idx,shot:'clear',speed:6});
    q.swing=null;q.cooldown=0;m.beginSwing(q,btn);q.swing.t=.07;
  }
  return {m,p,o,book,cast,incoming};
}
for(const mode of ['2d','3d'])for(const seat of [0,1]){
 const tag=mode+' portrait seat '+seat;
 test(tag+' free timed capture saves a frozen pose, can be replaced after 3.2s and lasts 12s',()=>{
   const {m,p,o,book,incoming}=arena(mode,seat,['nuoxiang','gaifeng']);p.energy=0;
   book();assert.ok(!p.cnt.sketch);assert.ok(!p.cnt.drawReady);
   o.vx=-o.dir*2;incoming(o,'smash');book();const photo=p.cnt.sketch;
   assert.equal(photo.heading,'retreat');assert.equal(photo.stroke,'smash');assert.equal(photo.x,o.x);assert.equal(p.energy,0);
   assert.deepEqual(photo.ball,{x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z,vx:m.shuttle.vx,vy:m.shuttle.vy,vz:m.shuttle.vz});
   assert.equal(photo.pose.t,o.swing.t);assert.notEqual(photo.motion,o.motion);
   const motion=m.events.filter(e=>e.type==='skillMotion'&&e.id==='suxieben');assert.equal(motion.length,1);
   const source=JSON.stringify(photo);o.x+=o.dir;o.swing.t=.25;o.swing=null;o.vx=0;o.motion.land=.2;m.shuttle.x=0;
   m.time=3.19;book();assert.equal(JSON.stringify(photo),source);assert.equal(p.cnt.sketch,photo);
   m.time=3.2;o.onGround=false;o.y=.65;o.vy=2;book();assert.notEqual(p.cnt.sketch,photo);
   assert.equal(p.cnt.sketch.air,true);assert.equal(p.cnt.sketch.stroke,null);assert.equal(p.cnt.sketch.until,15.2);
   assert.equal(p.cnt.sketch.heading,'rise');assert.equal(Y.photoReason(m,p,'nuoxiang'),null);
   o.vy=-2;m.time=6.19;assert.equal(Y.photoReason(m,p,'nuoxiang'),null);
   m.time=6.21;assert.equal(Y.photoReason(m,p,'nuoxiang'),'等相同腾空方向');
   m.resetPoint(false);assert.equal(p.cnt.sketch.until,15.2);
   const left=Y.sketchRemaining(m,p.cnt.sketch);m.practice=true;
   for(let i=0;i<1800;i++)m.step(Y.C.DT);
   assert.equal(m.phase,'serve');assert.equal(Y.sketchRemaining(m,p.cnt.sketch),left);
   const packed=Y.skPack(m),guest={players:[{},{}],shuttle:{},time:m.time};
   Y.skUnpack(guest,packed,packed,1);assert.equal(Y.sketchRemaining(guest,guest.players[seat].cnt.sketch),left);
   m.startServe(m.players[m.server],'clear',.8);m.launchServe();m.shuttle.live=false;
   m.time+=left-.01;m.step(.02);assert.ok(!p.cnt.sketch);
 });
 test(tag+' only the artist receives the reference; public animation carries no sampled data',()=>{
   const {m,p,o,book}=arena(mode,seat,['nuoxiang','gaifeng']);o.vx=o.dir*2;book();
   const snap=Y.snapshot(m,m.events),mine=Y.matchViewForSeat(snap,seat),other=Y.matchViewForSeat(snap,1-seat);
   assert.equal(mine.k.p[seat][12].sketch.x,o.x);assert.ok(!other.k.p[seat][12].sketch);
   assert.ok(!other.pp[seat].cnt.sketch);assert.equal(other.ev.find(e=>e.id==='suxieben').type,'skillMotion');
   assert.ok(!JSON.stringify(other).includes('"heading":"advance"'));
 });
 test(tag+' movement grace expires independently of the rewrite preparation window',()=>{
   const {m,p,o,book,incoming}=arena(mode,seat,['nuoxiang','gaifeng']);
   for(const id of p.kit.act)assert.equal(Y.skillState(m,p,id).canAct,false);
   incoming(o,'clear');o.vx=o.dir*2;book();
   for(const id of p.kit.act){
     p.energy=100;p.skillCd=0;assert.equal(Y.skillState(m,p,id).canAct,true);
     p.skillCd=.1;assert.equal(Y.skillState(m,p,id).canAct,false);
     p.skillCd=0;p.energy=0;assert.equal(Y.skillState(m,p,id).canAct,false);
   }
   p.energy=100;o.swing=null;o.vx=-o.dir*2;
   m.time=2.99;assert.equal(Y.skillState(m,p,'nuoxiang').canAct,true);assert.equal(Y.skillState(m,p,'gaifeng').label,'可预写');
   m.time=3.01;
   assert.equal(Y.skillState(m,p,'nuoxiang').canAct,false);assert.equal(Y.skillState(m,p,'gaifeng').canAct,true);
 });
 test(tag+' matching direction recalls exact recorded position and height; wrong direction costs nothing',()=>{
   const {m,p,o,book,cast}=arena(mode,seat,['nuoxiang','jiebi']);
   o.vx=o.dir*2;o.vz=mode==='3d'?.75:0;o.y=.52;o.vy=-1;o.onGround=false;book();
   const old={x:o.x,z:o.z};o.x+=o.dir*2;o.z+=.6;o.onGround=true;o.y=0;o.vx=-o.dir*3;m.time=3.01;
   assert.equal(cast('nuoxiang'),false);assert.equal(p.energy,100);
   o.vx=o.dir*3;assert.ok(cast('nuoxiang'));assert.equal(o.x,old.x);if(mode==='3d')assert.equal(o.z,old.z);
   assert.equal(o.y,.52);assert.equal(o.vy,-1);assert.equal(o.onGround,false);assert.equal(p.energy,84);assert.ok(p.cnt.sketch);
 });
 if(mode==='3d')test(tag+' a diagonal run 50° from the photo can trigger recall, while 60° cannot',()=>{
   const {m,p,o,book,cast}=arena(mode,seat,['nuoxiang','jiebi']);
   o.vx=o.dir*2;book();
   const capturedX=o.x;
   m.time=3.01;o.x+=o.dir*2;
   const moveAt=degrees=>{
     const radians=degrees*Math.PI/180;
     o.vx=o.dir*2*Math.cos(radians);o.vz=2*Math.sin(radians);
   };
   moveAt(60);
   assert.equal(cast('nuoxiang'),false);assert.equal(p.energy,100);
   moveAt(50);
   assert.ok(cast('nuoxiang'));assert.equal(o.x,capturedX);assert.equal(p.energy,84);
 });
 test(tag+' rewrites the matching windup once before contact and changes the genuine outgoing shot',()=>{
   const {m,p,o,book,cast,incoming}=arena(mode,seat,['gaifeng','nuoxiang']);
   incoming(o,'clear');book();
   incoming(o,'clear');assert.ok(cast('gaifeng'));assert.equal(o.swing.btn,'drop');assert.ok(o.swing.rewritten);
   assert.equal(o.swing.style,m.swingStyle(o,'drop'));m.doHit(o,o.swing,0,Y.C.REACH);
   assert.ok(['drop','slice','tumble','net'].includes(m.shuttle.shot));assert.equal(m.shuttle.lastHitter,o.idx);
   assert.equal(cast('gaifeng'),false);
   incoming(o,'clear');assert.ok(cast('gaifeng',mode==='3d'?{x:0,y:-1}:{x:-1,y:0}));assert.equal(o.swing.btn,'smash');
 });
 test(tag+' advance rewrite waits through misses and other shots, spending once on real matching contact',()=>{
   const {m,p,o,book,cast,incoming}=arena(mode,seat,['gaifeng','nuoxiang']);
   incoming(o,'clear');book();incoming(o,'drop');
   assert.ok(cast('gaifeng'));assert.equal(p.energy,100);
   assert.equal(Y.skillState(m,p,'gaifeng').label,'已预写·吊球');
   assert.equal(cast('gaifeng'),false);
   const snapshot=Y.snapshot(m,[]);
   assert.equal(Y.matchViewForSeat(snapshot,seat).k.p[seat][12].sketch.rewrite,'drop');
   assert.ok(!JSON.stringify(Y.matchViewForSeat(snapshot,1-seat)).includes('"rewrite":"drop"'));
   m.doHit(o,o.swing,0,Y.C.REACH);assert.equal(p.energy,100);
   incoming(o,'clear');o.swing=null;assert.ok(p.cnt.sketch.rewrite);
   incoming(o,'clear');m.doHit(o,o.swing,0,Y.C.REACH);
   assert.equal(o.swing.rewritten,true);assert.equal(o.swing.btn,'drop');assert.equal(p.energy,88);
   assert.equal(p.cnt.sketch.rewrite,undefined);assert.equal(cast('gaifeng'),false);
   assert.equal(m.events.filter(e=>e.type==='skill'&&e.id==='gaifeng').length,1);
 });
 test(tag+' the artist can photograph a completed return and redirect the same moving shuttle once',()=>{
   for(const crossed of [false,true]){
     const {m,p,o,book,cast,incoming}=arena(mode,seat,['gaifeng','nuoxiang']);
     incoming(o,'smash');m.doHit(o,o.swing,0,Y.C.REACH);
     m.time+=2.2;o.swing=null;o.vx=0;book();
     assert.equal(p.cnt.sketch.stroke,'smash');assert.match(Y.skillState(m,p,'gaifeng').label,/补改/);
     const s=m.shuttle;
     Object.assign(s,{x:o.dir*(crossed?2:-2),y:2.35,z:o.z,crossedNet:crossed});
     const hits=m.hitCount,stats=JSON.parse(JSON.stringify(m.stats)),otherEnergy=o.energy,pos=[s.x,s.y,s.z],ver=s.ver;
     m.time=2.99;assert.ok(cast('gaifeng'));assert.equal(s.shot,'drop');assert.ok(s.vx*o.dir>0);
     assert.ok(s.ver>ver);assert.deepEqual([s.x,s.y,s.z],pos);
     assert.ok(!m.pred.netHit&&m.pred.landX*o.dir>0&&m.pred.landX*o.dir<Y.C.HALF);
     assert.equal(s.lastHitter,o.idx);assert.equal(s.crossedNet,crossed);
     stats[seat].skills++;
     assert.equal(m.hitCount,hits);assert.deepEqual(m.stats,stats);assert.equal(o.energy,otherEnergy);
     assert.equal(cast('gaifeng'),false);assert.equal(p.energy,88);
   }
 });
 test(tag+' late rewrites end on expiry, possession change or a controlled shuttle',()=>{
   for(const end of ['expiry','contact','held','net']){
     const {m,p,o,book,cast,incoming}=arena(mode,seat,['gaifeng','nuoxiang']);
     incoming(o,'clear');book();m.doHit(o,o.swing,0,Y.C.REACH);o.swing=null;
     if(end==='expiry')m.time=3.001;
     if(end==='contact'){m.hitCount++;m.shuttle.lastHitter=p.idx;}
     if(end==='held')m.shuttle.ctl={k:'freeze',o:seat};
     if(end==='net')m.shuttle.netHit=true;
     assert.equal(Y.skillState(m,p,'gaifeng').label,'可预写');
     const ball={...m.shuttle};assert.ok(cast('gaifeng'));assert.deepEqual(m.shuttle,ball);assert.equal(p.energy,100);
     m.resetPoint(false);assert.equal(p.cnt.sketch.rewrite,undefined);assert.equal(p.cnt.seenStroke,undefined);
   }
 });
 test(tag+' a matching return at the end of the photo still gets its full reaction window',()=>{
   const {m,p,o,book,cast,incoming}=arena(mode,seat,['gaifeng','nuoxiang']);
   incoming(o,'clear');book();m.time=11.95;m.doHit(o,o.swing,0,Y.C.REACH);
   o.swing=null;m.time=14.94;
   assert.ok(Y.skillState(m,p,'gaifeng').canAct);
   assert.ok(cast('gaifeng',mode==='3d'?{x:0,y:-1}:{x:-1,y:0}));
   assert.equal(m.shuttle.shot,'smash');assert.equal(p.energy,88);
 });
 test(tag+' 1.75m own-side target, ten-second two-slot transformation and restore across points',()=>{
   const {m,p,o,book,cast}=arena(mode,seat,['jiebi','nuoxiang']);const original=p.kit;
   p.x=p.side*.6;o.vx=o.dir*2;book();assert.equal(cast('jiebi'),false);
   const axis=mode==='3d'?'z':'x';
   p.x=-o.x;p.z=-o.z;p[axis]+=1.8;assert.equal(cast('jiebi'),false);
   p[axis]-=.1;
   assert.ok(cast('jiebi'));assert.deepEqual(p.kit.act,['xingmen','yueliang']);assert.equal(p.cnt.borrow.identity,'xingxing');
   assert.equal(p.passive,'suxieben');assert.equal(p.energy,100-Y.SKILLS.jiebi.cost);
   assert.ok(cast('xingmen'));assert.ok(m.entOf('gate',seat));assert.equal(o.energy,100);
   m.time=5;m.resetPoint(false);assert.equal(p.cnt.borrow.until,10);
   m.time=9.999;m.step(.002);assert.equal(p.kit,original);assert.equal(p.skill,'jiebi');assert.ok(!p.cnt.borrow);
 });
}
test('borrow can use a market active without granting coins permanently or affecting its lender',()=>{
  const {m,p,o,book,cast}=arena('2d',0,['jiebi','nuoxiang'],'guoge',['jiepan','qiquan']);
  o.vx=o.dir;book();p.x=-o.x;assert.ok(cast('jiebi'));assert.ok(cast('jiepan'));
  assert.ok(o.market.coins>p.market.coins);m.time=p.cnt.borrow.until;m.step(.02);assert.equal(p.market,null);
});
test('opponent without an equipped skill cannot be borrowed; aborted cast leaves the photograph intact',()=>{
  const {p,o,book,cast}=arena('3d',1,['jiebi','gaifeng']);o.kit=null;o.vx=o.dir;book();
  assert.equal(cast('jiebi'),false);assert.equal(p.energy,100);assert.ok(p.cnt.sketch);
});
test('legacy kits migrate to the current painter skills',()=>{
 assert.deepEqual(Y.skillSet('xiaoguan').act,['nuoxiang','jiebi']);assert.deepEqual(Y.skillSet('xiaoguan',['tuobi','huajia']).act,['gaifeng','jiebi']);
});
for(const mode of ['2d','3d'])test(mode+' borrowed loadouts retain every roster active and restore once, including resource-dependent casts',()=>{
  for(const hero of Y.CHARS)for(const id of hero.acts){
    const second=hero.acts.find(k=>k!==id);
    const {m,p,o,book,cast,incoming}=arena(mode,0,['jiebi','nuoxiang'],hero.id,[id,second]);
    o.vx=o.dir*2;incoming(o,'clear');
    if(o.cnt.garden)o.cnt.garden.notes=['C','D','F'];
    book();p.x=-o.x;p.z=-o.z;
    assert.ok(cast('jiebi'),hero.id);
    assert.deepEqual(p.kit.act,[id,second]);assert.equal(p.passive,'suxieben');
    const lenderKit=o.kit.act.slice();
    if(id==='chuanmen')p.x=p.side*1.5;
    if(id==='tafeng'){p.onGround=false;p.y=.7;}
    incoming(p,'clear');
    m.shuttle.path=Array.from({length:24},()=>[p.x+p.dir*.6,2.2,-p.dir*4,0,0,0]);
    const until=p.cnt.borrow.until;
    assert.equal(cast(id),id!=='jiebi',hero.id+'/'+id);
    assert.equal(p.cnt.borrow.until,until,'borrowing a painter cannot extend the timer');
    m.time=until;for(let tick=0;tick<18&&p.cnt.borrow;tick++)m.step(Y.C.DT);
    assert.ok(!p.cnt.borrow,hero.id+'/'+id+' expiry');assert.deepEqual(p.kit.act,['jiebi','nuoxiang']);assert.deepEqual(o.kit.act,lenderKit);
  }
});
test('the borrower can occupy a photographed visitor’s real position on the same side of the net',()=>{
  const {m,p,o,book,cast}=arena('3d',0,['jiebi','nuoxiang'],'pupil',['chuanmen','dixia']);
  o.x=p.side*1.6;o.z=1.4;o.vx=o.dir*2;book();
  assert.deepEqual(Y.sketchTarget(p.cnt.sketch),{x:o.x,z:o.z});p.x=o.x;p.z=o.z;
  assert.ok(cast('jiebi'));assert.equal(p.cnt.borrow.identity,'pupil');
});

for(const mode of ['2d','3d'])for(const seat of [0,1])for(const id of ['nuoxiang','jiebi']){
  test(mode+' seat '+seat+' '+id+' drag spends a latched opportunity at the previewed position',()=>{
    const {m,p,o,book,cast}=arena(mode,seat,['nuoxiang','jiebi']);
    o.vx=o.dir*2;book();
    // Leave both triggers. The serialized painter view must agree with the authority.
    p.x=p.side*.55;o.vx=-o.dir*2;m.time=2.99;
    const v={players:[{},{}],shuttle:{},time:m.time,phase:m.phase,courtMode:mode,skillsOn:true};
    const sn=Y.matchViewForSeat(Y.snapshot(m,[]),seat);
    Y.skUnpack(v,sn.k,sn.k,1);
    v.players.forEach((q,i)=>Object.assign(q,{idx:i,dir:m.players[i].dir,side:m.players[i].side,x:m.players[i].x,y:0,z:m.players[i].z,energy:100}));
    const aim=mode==='3d'?{x:.3,y:.4}:{x:-.5,y:0};
    const preview=Y.skillPreview(v,v.players[seat],id,Y.skillVector(id,aim));
    assert.ok(preview.good);const oldX=o.x,oldZ=o.z;
    assert.ok(cast(id,aim));
    if(id==='nuoxiang'){
      assert.equal(o.x,oldX);
      for(let i=0;i<24;i++)m.step(Y.C.DT);
      assert.ok(Math.abs(o.x-oldX)>0&&Math.abs(o.x-oldX)<Math.abs(preview.mark.x-oldX));
      for(let i=0;i<24;i++)m.step(Y.C.DT);
    }
    assert.equal(o.x,preview.mark.x);
    if(mode==='3d')assert.equal(o.z,preview.mark.z);
    assert.ok(Math.abs(Math.hypot(o.x-oldX,o.z-oldZ)-(id==='nuoxiang'?1.35:1))<1e-6);
    assert.equal(p.energy,100-Y.SKILLS[id].cost);assert.equal(!!p.cnt.borrow,id==='jiebi');
    assert.equal(cast(id,aim),false,'one release per latched opportunity');
  });
}
test('a late matching movement grants a full window, and dragging cannot push through the net',()=>{
  const {m,p,o,book,cast}=arena('3d',1,['nuoxiang','jiebi']);
  o.vx=o.dir*2;book();
  m.time=11.96;m.inputs[o.idx].move=1;m.step(Y.C.DT);
  const until=p.cnt.sketch.nuoxiangUntil;
  assert.ok(until>14.9);o.vx=-o.dir*2;o.x=o.side*.45;
  m.time=until-.01;
  assert.ok(cast('nuoxiang',{x:0,y:-1}));
  for(let i=0;i<49;i++)m.step(Y.C.DT);
  assert.equal(o.x,o.side*Y.C.X_NEAR);
  assert.equal(Y.photoReason(m,p,'gaifeng'),'先按写生');
  m.time=until+.01;assert.equal(cast('nuoxiang',{x:0,y:1}),false);
  assert.equal(p.energy,84);
});
