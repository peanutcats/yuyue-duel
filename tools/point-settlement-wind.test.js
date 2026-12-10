'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const dt=Y.C.DT;
function arena(mode,id,skills,seat=0){
  const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet(id,skills);
  const m=Y.createMatch({courtMode:mode,skills:kits});m.phase='rally';m.players[seat].energy=90;
  return m;
}
function steps(m,seconds){for(let i=0;i<Math.ceil(seconds/dt);i++)m.step(dt);}
function incoming(m,p,changes){
  Object.assign(m.shuttle,{live:true,held:false,isServe:false,crossedNet:true,lastHitter:1-p.idx,
    shot:'drop',netHit:false,ctl:null,x:p.x,y:1.33,z:p.z||0,vx:-p.dir,vy:-2,vz:0,...changes});
}
for(const mode of ['2d','3d']){
  test(mode+' a scored point lets the flower and dirty cork finish their flight without spending charges or plant time',()=>{
    const m=arena(mode,'muqiu',['qianhua','xingyin']),p=m.players[0];
    assert.ok(m.useSkill(p,0));const flower=m.entOf('mouthFlower',0);
    Object.assign(flower,{x:5.9,y:2.2,z:2.1,vx:8,vy:2,vz:4,age:7.8,stage:1,flying:true});
    const dirty=m.addEnt('dirty',1,2,2.5,8,{n:2,kind:'clear'});
    Object.assign(dirty,{x:2,y:2.5,z:1,vx:4,vy:1,vz:1.2});
    const expiry=flower.t;incoming(m,p);m.scorePoint(-3);
    const frozen=()=>[dirty.t,dirty.age,dirty.n,flower.t,flower.age,flower.biteCount,flower.rooted];
    const before=frozen();steps(m,.12);
    assert.ok(flower.x>5.9&&dirty.x>2);assert.deepEqual(frozen(),before);
    const [snap]=Y.matchViewForSeat(Y.snapshot(m,[],0),1).k.e.filter(e=>e.id===dirty.id);
    assert.ok(Math.abs(snap.y-dirty.y)<.011&&Math.abs(snap.x-dirty.x)<.011);
    // Reset while both are still in flight, then wait in the actual serve phase.
    m.resetPoint(false);const mid=dirty.y;steps(m,.12);assert.ok(dirty.y<mid);
    steps(m,1.65);assert.equal(m.phase,'serve');assert.equal(dirty.y,Y.C.SHUTTLE_R);assert.equal(flower.y,.12);
    assert.ok(Math.abs(flower.x)<m.halfOf(1));if(mode==='3d')assert.ok(Math.abs(flower.z)<Y.COURT3D.halfWidth);
    assert.deepEqual(frozen(),before);const floor=dirty.x;steps(m,.32);assert.equal(dirty.x,floor);
    assert.equal(flower.rootStart,null);assert.equal(flower.flying,false);assert.equal(flower.t,expiry);
    m.startServe(m.players[m.server],'clear',.9);steps(m,.18);
    assert.equal(dirty.n,3);assert.ok(dirty.vy>0&&dirty.y>Y.C.SHUTTLE_R);assert.ok(flower.age>7.8);
  });
  test(mode+' an interrupted flower scoop finishes once without aging the plant',()=>{
    const m=arena(mode,'muqiu',['qianhua','luchao']),p=m.players[0];m.useSkill(p,0);
    const e=m.entOf('mouthFlower',0);
    Object.assign(e,{y:.3,age:6,scoop:{from:.12,to:2.1,at:5.98},flying:true,vx:-2,vy:3,vz:0});
    m.phase='point';m.skStep(.06);assert.ok(e.y>.3&&e.y<2.1);
    m.resetPoint(false);m.skStep(.06);assert.ok(e.scoop);m.skStep(.06);assert.ok(!e.scoop&&e.flying);
    m.skStep(1.5);assert.equal(e.y,.12);assert.equal(e.age,6);assert.equal(e.hits,0);
  });
  test(mode+' airborne paper props and envelope rain settle while the wind field stays anchored',()=>{
    const m=arena(mode,'linyu',['tianan','jiaoyan']),p=m.players[0];
    assert.ok(m.useSkill(p,0));p.skillCd=0;assert.ok(m.useSkill(p,1));
    const cart=m.entOf('paperCart',0),doll=m.entOf('paperPuppet',0);
    Object.assign(cart,{x:-4,toX:-2.2,rolling:true,air:true,y:.8,vy:3});
    Object.assign(doll,{air:true,y:1,vy:1,rider:0});
    const field=m.addEnt('wind',0,-3,2.1,5,{used:1,push:3});
    const packet=m.addEnt('packet',0,3,0,4,{fall:.6,ph:0,age:.1});
    const remaining=[cart.t,doll.t,packet.t];
    incoming(m,p);m.scorePoint(-4);steps(m,.06);assert.ok(cart.y>.8&&cart.x>-4&&doll.y>1);
    m.resetPoint(false);steps(m,1.2);
    assert.equal(cart.y,0);assert.equal(doll.y,0);assert.equal(packet.age,.1);
    assert.ok(packet.age+packet.fallPause>=packet.fall);assert.deepEqual([cart.t,doll.t,packet.t],remaining);
    assert.deepEqual([field.y,field.t,field.used],[2.1,5,1]);
  });
  for(const seat of [0,1])test(mode+' seat '+seat+' can turn a low dive into a wind-assisted attack',()=>{
    const m=arena(mode,'lingfeng',['yuyue','tafeng'],seat),p=m.players[seat],s=m.shuttle;
    p.x=p.side*3;p.z=0;p.stamina=60;m.inputs[seat].move=mode==='3d'?0:1;m.inputs[seat].strafe=mode==='3d'?1:0;
    incoming(m,p,{x:p.x+(mode==='2d'?p.dir*1.65:0),z:mode==='3d'?1.65:0});
    assert.ok(m.useSkill(p,0));m.diveCatch(p);assert.equal(s.lastHitter,1-seat,'push off before the racket reaches the drop');
    p.buff.dive=Y.lingfengWind.diveTime-.16;m.diveCatch(p);assert.equal(s.lastHitter,seat);assert.equal(p.cnt.savedBonus,1);assert.equal(p.stamina,66);
    assert.equal(s.plunge,seat);assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);
    p.skillCd=0;m.inputs[seat].move=m.inputs[seat].strafe=0;
    assert.ok(m.useSkill(p,1));assert.equal(p.buff.dive,0);assert.equal(p.buff.jifeng,10);
    const ctx={},shot={type:'drive',vx:p.dir*12,vy:1,vz:-.3};
    m.skShot(p,shot,ctx);assert.equal(ctx.windPace,undefined);assert.equal(shot.vx,p.dir*12);
    m.afterHit(p,shot,.95,ctx);assert.equal(Y.returnPace(s),1);
    const h=loadGame();
    try{
      const guest=new h.YY.GuestView();guest.push(Y.matchViewForSeat(Y.snapshot(m,[],1),1-seat),1);guest.update(1.1);
      assert.equal(guest.players[seat].buff.jifeng,10);
      p.onGround=true;p.land=0;m.handlePress(p,{btn:'jump'});assert.ok(!p.onGround);
      p.vy=-1;m.handlePress(p,{btn:'jump'});assert.ok(p.vy>0);assert.equal(p.cnt.airJ,1);
      p.vy=-1;m.handlePress(p,{btn:'jump'});assert.equal(p.vy,-1);
      s.live=false;steps(m,.8);assert.ok(p.onGround);assert.equal(p.cnt.airJ,0);
      m.handlePress(p,{btn:'jump'});p.vy=-1;m.handlePress(p,{btn:'jump'});assert.ok(p.vy>0);
    }finally{h.app.destroy();}
  });
  test(mode+' wind has two independent crossings and cannot spend a refreshed charge twice on the same stroke',()=>{
    const m=arena(mode,'lingfeng',['fengkou','tafeng']),p=m.players[0],s=m.shuttle;
    assert.ok(m.useSkill(p,0));const field=m.entOf('wind',0);assert.equal(field.t,8);
    incoming(m,p,{x:field.x,y:field.y,z:field.z||0});
    const hit=()=>m.skShuttle({...s,x:s.x-.12});hit();assert.equal(field.used,1);hit();assert.equal(field.used,1);
    m.hitCount++;hit();assert.equal(field.used,2);m.hitCount++;hit();assert.equal(field.used,2);
    p.x=field.x;p.z=field.z||0;p.skillCd=0;assert.ok(m.useSkill(p,1));assert.equal(field.used,0);
    hit();assert.equal(field.used,1);p.skillCd=0;p.onGround=true;assert.equal(m.useSkill(p,1),false);hit();assert.equal(field.used,1);
  });
}

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' seat '+seat+' finishes a dive during point settlement and serves from standing',()=>{
    for(const success of [false,true])for(const at of [.08,.39,.49]){
      const m=arena(mode,'lingfeng',['yuyue','tafeng'],seat),p=m.players[seat],s=m.shuttle;
      p.x=p.side*4;p.z=0;m.inputs[seat].move=1;
      incoming(m,p,{x:p.x+p.dir*.7,z:0,live:success});
      assert.ok(m.useSkill(p,0));if(success){p.buff.dive=Y.lingfengWind.diveTime-.08;m.diveCatch(p);}
      assert.equal(!!p.cnt.diveHit,success);
      s.live=false;steps(m,at);
      assert.ok(p.buff.dive>0 || p.buff.prone>0);
      incoming(m,p,{x:-p.side*3,lastHitter:seat});
      m.scorePoint(s.x);const score=m.score.slice(),hits=m.hitCount;
      steps(m,1.2);
      assert.equal(m.phase,'point');
      assert.ok(!(p.buff.dive>0 || p.buff.prone>0 || p.cnt.diving));
      assert.equal(p.onGround,true);assert.equal(m.hitCount,hits);assert.deepEqual(m.score,score);
      steps(m,.85);assert.equal(m.phase,'serve');assert.equal(m.server,seat);
      m.handlePress(p,{btn:'clear'});steps(m,.14);assert.equal(m.phase,'rally');
    }
  });
}
