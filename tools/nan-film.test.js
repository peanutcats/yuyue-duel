'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const B=Y.FILM_EDIT,DT=Y.C.DT;

function setup(spatial,side,acts){
  const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet('nan',acts);
  const m=spatial?new Y.Match3D({skills:kits}):new Y.Match({skills:kits}),p=m.players[side];
  m.phase='rally';m.shuttle.live=false;Object.assign(p,{x:p.side*3,z:0,energy:100,stamina:55});
  return {m,p};
}
function feed(m,p,options={}){
  Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:2.2,z:p.z||0,vx:-p.dir*3.4,vy:.7,vz:0,
    live:true,held:false,lastHitter:1-p.idx,netHit:false,crossedNet:true,shot:'drive',selfToss:-1,ctl:null,nf:null,...options});
  m.hitCount++;m.rePred();
}
function stroke(m,p,btn){
  const sw={btn,t:Y.C.SW_SWEET,style:btn,kind:'over',dur:.4};
  p.swing=sw;
  const random=Math.random;Math.random=()=>.42;
  try{m.doHit(p,sw,.05,m.reachFor(p));}finally{Math.random=random;p.swing=null;}
  return m.events.findLast(e=>e.type==='hit');
}
function set(m,p,id,aim){
  p.skillCd=0;
  assert.equal(m.useSkill(p,p.kit.act.indexOf(id),{aim}),true);
}
function advance(m,seconds){for(let i=0;i<Math.round(seconds/DT);i++)m.step(DT);}
function land(m){
  const start=m.time;
  for(let i=0;i<650&&m.phase==='rally';i++)m.step(DT);
  assert.equal(m.phase,'point');assert.ok(m.landMark.inB);
  return m.time-start;
}

for(const spatial of [false,true])for(const side of [0,1]){
  const label=(spatial?'3D':'2D')+' seat '+side;
  test(label+': slow lens catches two valid balls early and combines with cut on a manual return',()=>{
    const {m,p}=setup(spatial,side,['sanbu','jingmo']),pace=spatial?Y.COURT3D.flightPace:1;
    set(m,p,'sanbu');set(m,p,'jingmo');
    const lens=m.newcomerEnt(p,'sanbu'),rush=m.newcomerEnt(p,'jingmo');
    feed(m,p,{x:p.dir*.9,y:2.7,vx:p.dir*11,vy:0,crossedNet:false});m.skStep(DT);
    assert.equal(lens.n,2,'ignores a ball headed away');
    const reach=m.reachFor(p),speed=m.maxSpeed(p);
    const returnBall=()=>feed(m,p,{x:p.dir*.9,y:2.7,vx:-p.dir*12,vy:0,crossedNet:false});
    returnBall();const x=m.pred.landX,t=m.pred.t;
    m.skStep(DT);
    assert.equal(lens.n,1);assert.equal(lens.active,true);assert.equal(m.shuttle.crossedNet,false);
    assert.equal(m.pred.landX,x);assert.equal(m.shuttleScale(),(spatial?.54:.62)*pace);
    assert.ok(m.reachFor(p)>reach*1.17);assert.ok(m.maxSpeed(p)>speed*1.14);
    assert.ok(m.realT(t)>t/pace+.4);
    for(let i=0;i<190&&m.shuttle.x*p.side<2.4;i++)m.step(DT);
    assert.ok(m.shuttle.crossedNet);
    const before=m.shuttle.x;const hit=stroke(m,p,'clear');
    assert.equal(hit.edit,B.lens|B.cut);assert.ok(hit.q>=.83);
    assert.equal(lens.active,false);assert.equal(rush.n,1);
    assert.equal(m.shuttle.x,before,'the cut does not move the ball at impact');
    assert.equal(m.shuttleScale(),pace,'normal launch provides the warning window');
    assert.ok(m.shuttle.nf.fast>1.72);
    returnBall();m.skStep(DT);assert.equal(lens.n,0);assert.equal(lens.active,true);
    assert.ok(Y.skillPrepared(m,p,'sanbu'));
    const eta=m.realT(m.pred.t),landing=m.pred.landX;
    assert.ok(Math.abs(land(m)-eta)<.035);
    assert.ok(Math.abs(m.landMark.x-landing)<.06);
    assert.equal(m.newcomerEnt(p,'sanbu'),undefined);
    assert.ok(m.newcomerEnt(p,'jingmo'),'unused cut survives the point');
  });

  test(label+': first-shot replay can cut near or deep and preserve the stroke and its lateral lane',()=>{
    for(const btn of ['drop','clear','smash']){
      const range=(mode)=>{
        const {m,p}=setup(spatial,side,['yipai','jingmo']);
        if(mode){
          set(m,p,'yipai');
          assert.equal(p.cnt.nv?.film,undefined);
          p.energy=0;set(m,p,'yipai',{x:0,y:mode});assert.equal(p.energy,0);
        }
        const y=btn==='smash'?3.4:2.2;
        feed(m,p,{y});
        if(spatial)m.inputs[side].strafe=.33;
        if(btn==='smash'){p.y=.9;p.onGround=false;}
        const hit=stroke(m,p,btn);
        assert.ok(!m.pred.netHit&&p.dir*m.pred.landX>0&&p.dir*m.pred.landX<Y.C.HALF);
        if(mode){assert.equal(hit.edit,B.replay);assert.equal(m.newcomerEnt(p,'yipai').n,1);}
        return {depth:p.dir*m.pred.landX,z:m.pred.landZ,shot:hit.shot};
      };
      const base=range(0),near=range(-1),deep=range(1);
      assert.equal(near.shot,base.shot);assert.equal(deep.shot,base.shot);
      assert.ok(near.depth<base.depth-.35&&deep.depth>base.depth+.35,JSON.stringify({near,base,deep}));
      if(spatial)assert.ok(Math.abs(near.z-base.z)<.08&&Math.abs(deep.z-base.z)<.08,'current diagonal survives');
    }
  });

  test(label+': fast cut shortens actual flight while predictions, snapshots and landing stay coherent',()=>{
    const base=setup(spatial,side,['jingmo']),cut=setup(spatial,side,['jingmo']);
    set(cut.m,cut.p,'jingmo');
    for(const {m,p} of [base,cut]){feed(m,p);if(spatial)m.inputs[side].strafe=-.45;stroke(m,p,'clear');}
    const {m,p}=cut,expected=m.realT(m.pred.t),original=base.m.realT(base.m.pred.t);
    assert.ok(expected<original*.75);
    assert.ok(Math.abs(base.m.pred.landX-m.pred.landX)<.002);
    if(spatial)assert.ok(Math.abs(base.m.pred.landZ-m.pred.landZ)<.002);
    assert.equal(m.events.findLast(e=>e.type==='hit').edit,B.cut);
    assert.equal(m.shuttleScale(),base.m.shuttleScale());
    advance(m,.1);
    advance(base.m,.1);
    assert.ok(Math.abs(m.shuttle.x-base.m.shuttle.x)<.002);
    advance(m,.21);
    assert.ok(m.shuttleScale()>base.m.shuttleScale()*1.65);
    const snapshot=JSON.parse(JSON.stringify(Y.skPack(m))),view={shuttle:{},players:[{},{}]};
    Y.skUnpack(view,null,snapshot,1);
    assert.equal(view.shuttle.nf.edit,B.cut);assert.equal(view.shuttle.nf.cutAt,m.shuttle.nf.cutAt);
    assert.equal(view.ents.find(e=>e.sid==='jingmo').n,1);
    const x=m.pred.landX,z=m.pred.landZ;
    const remaining=m.realT(m.pred.t-(m.time-m.pred.t0));
    const actual=land(m);
    assert.ok(Math.abs(actual-remaining)<.035,JSON.stringify({actual,remaining}));
    assert.ok(Math.abs(m.landMark.x-x)<.06);
    if(spatial)assert.ok(Math.abs(m.landMark.z-z)<.06);
    assert.equal(m.shuttle.nf,null);
    assert.equal(m.newcomerEnt(p,'jingmo').n,1);
  });
}

test('switching stroke families earns usable film frames and an edited return spends at most one',()=>{
  const {m,p}=setup(false,0,['yipai','jingmo']);
  p.energy=15;
  const play=(btn)=>{feed(m,p);return stroke(m,p,btn);};
  play('clear');play('clear');assert.equal(p.cnt.nv.frames,1);
  play('drop');assert.equal(p.cnt.nv.frames,2);
  assert.ok(p.cnt.nv.film.deep.speed>0&&p.cnt.nv.film.short.speed>0);
  p.energy=85;set(m,p,'yipai');set(m,p,'jingmo');
  p.stamina=50;
  const energy=p.energy,remaining=Y.C.ENERGY_RETURN_CAP-m.returnEnergy[0],hit=play('drop');
  assert.equal(hit.edit,B.replay|B.cut);
  assert.equal(p.cnt.nv.frames,1);assert.equal(p.cnt.nv.filmRefunds,1);
  assert.equal(p.energy-energy,5+Math.min(remaining,Y.C.ENERGY_RETURN+(hit.q>=.85?Y.C.ENERGY_PERFECT:0)));assert.equal(p.stamina,54);
  assert.equal(m.newcomerEnt(p,'yipai').n,1);assert.equal(m.newcomerEnt(p,'jingmo').n,1);
  p.cnt.nv.filmRefunds=3;
  play('drop');assert.equal(p.cnt.nv.frames,1);assert.equal(p.cnt.nv.filmRefunds,3);
});

test('a slow replay opens an extra placement margin; held, self-toss and device hits do not spend a cut',()=>{
  const range=(lens)=>{
    const {m,p}=setup(false,0,['sanbu','yipai']);
    set(m,p,'yipai',{x:0,y:-1});if(lens)set(m,p,'sanbu');
    feed(m,p);m.skStep(DT);
    const hit=stroke(m,p,'clear');
    assert.equal(hit.edit,lens?(B.lens|B.replay):B.replay);
    return m.pred.landX;
  };
  assert.ok(range(true)<range(false)-.23);
  const {m,p}=setup(false,0,['yipai','jingmo']);
  set(m,p,'yipai');set(m,p,'jingmo');
  feed(m,p,{selfToss:p.idx});stroke(m,p,'clear');
  feed(m,p);m.deviceReturn(p,'clear',.8,'fanshe');
  assert.equal(m.newcomerEnt(p,'yipai').n,2);assert.equal(m.newcomerEnt(p,'jingmo').n,2);
  assert.equal(p.cnt.nv?.frames,undefined);
  m.resetPoint(false);m.startServe(m.players[m.server],'clear',.9);advance(m,.15);
  assert.equal(m.newcomerEnt(p,'yipai').n,2);assert.equal(m.newcomerEnt(p,'jingmo').n,2);
});
