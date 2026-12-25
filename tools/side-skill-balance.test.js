'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Y=require('./shared-game');
require('../js/char');
const {loadGame}=require('./wechat-test-harness');
const dt=Y.C.DT;
function setup(seat,id,kit) {
  const kits=[null,null];kits[seat]=Y.skillSet(id,kit);
  const m=new Y.Match({skills:kits}),p=m.players[seat],s=m.shuttle;
  m.phase='rally';
  Object.assign(p,{x:p.side*3.8,energy:100});
  const cast=(slot=0,x=0)=>{p.skillCd=0;return m.useSkill(p,slot,{aim:{x,y:0}});};
  const feed=(x,y)=>Object.assign(s,{x,y,vx:p.side*7,vy:-1,live:true,held:false,ctl:null,netHit:false,
    crossedNet:true,lastHitter:1-seat,shot:'drive',selfToss:-1});
  return {m,p,s,cast,feed};
}
function tick(m,n){for(let i=0;i<n;i++)m.step(dt);}
function playable(m,p){
  assert.ok(!m.pred.netHit&&m.pred.netY>Y.C.NET_H&&m.pred.landX*p.dir>0&&m.pred.landX*p.dir<m.halfOf(1-p.idx));
}
for(const seat of [0,1]){
  test('2D '+seat+' dive rolls into the drop continuously and follows the predicted path',()=>{
    const {m,p,s,feed}=setup(seat,'lingfeng',['yuyue']);
    feed(p.x+p.dir*.85,.72);
    p.cnt.diveW=p.dir;p.buff.dive=.18;
    m.diveCatch(p);playable(m,p);
    const forecast=m.pred,base=Y.simulate(s.x,s.y,s.vx,s.vy,6,false,false,m.physEnv());
    assert.ok(forecast.landX*p.dir<base.landX*p.dir-1);
    let jumps=0;
    for(let i=0;i<350&&m.phase==='rally';i++){
      const {vx,vy}=s;
      m.step(dt);
      if(s.x*p.dir>-.25&&s.x*p.dir<1.6){
        assert.ok(Math.hypot(s.vx-vx,s.vy-vy)<.45,'no frame changes the velocity abruptly');
        jumps++;
      }
    }
    assert.ok(jumps>10);
    assert.ok(Math.abs(s.x-forecast.landX)<.012);
    assert.equal(m.events.filter(e=>e.id==='yuyue'&&e.label==='急坠！').length,1);
  });

  test('2D '+seat+' gate ignores both apertures until another stroke, including after a change of velocity',()=>{
    const {m,p,s,feed,cast}=setup(seat,'xingxing',['xingmen']);
    assert.ok(cast(0,-.7));assert.ok(cast(0,.7));
    const gates=m.entsOf('gate'),[a,b]=gates;
    feed(a.x,a.y);s.vx=p.dir*7;
    assert.ok(m.skShuttle({...s}));m.skControl(.41);assert.equal(s.x,b.x);
    for(const gate of [a,b]){
      s.x=0;s.y=4;s.ver++;m.skShuttle({...s});
      s.x=gate.x;s.y=gate.y;s.vx*=-1;
      assert.equal(m.skShuttle({...s}),false);assert.equal(s.ctl,null);
    }
    m.afterHit(p,{type:'clear'},.9,{});
    assert.ok(m.skShuttle({...s}));assert.equal(s.ctl.k,'warp');
  });

  test('2D '+seat+' clone exchanges positions once, keeps lifetime and jump, even with no energy',()=>{
    const {m,p,cast}=setup(seat,'lu',['fuzhi']);
    p.cnt.compile=1;
    assert.ok(cast());const clone=m.entOf('clone',seat);
    tick(m,55);
    p.energy=0;p.x=p.side*1.7;p.y=clone.y=1;p.onGround=false;
    const x=p.x,other=clone.x,left=clone.t;
    assert.ok(Y.skillFollowUpAvailable(m,p,'fuzhi'));
    assert.ok(m.useSkill(p,0));assert.equal(p.x,other);assert.equal(clone.x,x);
    assert.equal(clone.t,left);assert.equal(p.energy,0);assert.equal(p.y,1);
    assert.equal(Y.skillState(m,p,'fuzhi').canAct,false);
    assert.equal(cast(),false);
    const k=JSON.parse(JSON.stringify(Y.skPack(m))),view={shuttle:{},players:[{},{}],phase:'rally'};
    Y.skUnpack(view,null,k,1);view.players[seat].idx=seat;
    assert.equal(Y.skillRecastReady(view,view.players[seat],'fuzhi'),false);
    assert.equal(view.ents.find(e=>e.k==='clone').swapped,true);
  });

  test('2D '+seat+' rolling puppet drives forward, clears backward and spends its own two jewels',()=>{
    const {m,p,s,cast,feed}=setup(seat,'linyu',['tianan','jiaoyan']);
    assert.ok(cast(1,.05));assert.ok(cast(0,.9));
    const cart=m.entOf('paperCart',seat),doll=m.entOf('paperPuppet',seat);
    for(const dir of [1,-1]){
      if(dir===-1){s.live=false;assert.ok(cast(0,-.95));}
      tick(m,33);
      assert.equal(cart.travelDir,dir);assert.equal(doll.rider,cart.id);
      assert.ok(!doll.guardUntil);
      feed(doll.x+p.dir*.32,doll.y+1.92);
      assert.ok(m.skShuttle({...s}));playable(m,p);
      assert.equal(s.skillTag,'jiaoyan');assert.equal(cart.n,2);
      if(dir>0){
        assert.equal(s.shot,'drive');assert.ok(s.vy<0&&s.vx*p.dir>18);assert.equal(doll.n,1);
      }else{
        assert.equal(s.shot,'clear');assert.ok(m.pred.apex>4.5&&p.dir*m.pred.landX>6);assert.equal(doll.n,0);
      }
      assert.equal(m.skShuttle({...s}),false);
    }
  });

  test('2D '+seat+' stage-launched puppet catches after the ordinary guard window, stops on landing',()=>{
    const {m,p,s,cast,feed}=setup(seat,'linyu',['jiaoyan','fanlun']);
    assert.ok(cast(0,.05));assert.ok(cast(1,.05));assert.ok(cast(1));
    const doll=m.entOf('paperPuppet',seat);
    tick(m,69);assert.ok(doll.boosted&&doll.age>doll.guardUntil);
    feed(doll.x+p.dir*.32,doll.y+1.3);
    assert.ok(m.skShuttle({...s}));assert.equal(s.skillTag,'jiaoyan');playable(m,p);
    s.live=false;tick(m,90);
    feed(doll.x+p.dir*.32,1.4);assert.equal(m.skShuttle({...s}),false);
    assert.equal(doll.n,1);
  });

  test('2D '+seat+' tail attacks are faster, high clears reach the back line and the two charges end',()=>{
    const {m,p,s,cast,feed}=setup(seat,'bobo',['weichui']);
    assert.ok(cast());
    for(const btn of ['smash','clear']){
      feed(p.side*2.8,btn==='smash'?3.5:2.3);
      const shot={type:btn,vx:p.dir*(btn==='smash'?29:7.6),vy:btn==='smash'?-10:8.6},ctx={};
      const base=Y.simulate(s.x,s.y,shot.vx,shot.vy,6,false,false,m.physEnv());
      m.skShot(p,shot,ctx);Object.assign(s,shot);m.afterHit(p,shot,.92,ctx);
      playable(m,p);assert.equal(ctx.skill,'weichui');
      const fx=m.ents.filter(e=>e.sid==='tailFx'&&e.t>0);
      assert.equal(fx.length,1);assert.deepEqual([fx[0].hx,fx[0].hy],[s.x,s.y]);
      if(btn==='smash')assert.ok(shot.vy<-10&&m.pred.t<base.t);
      else assert.ok(m.pred.apex>base.apex&&m.pred.landX*p.dir>6.25);
    }
    assert.equal(m.newcomerEnt(p,'weichui'),undefined);
  });

  test('2D '+seat+' distant globe rejects a kick without cost, near or mounted kicks launch on shoe contact',()=>{
    for(const mounted of [false,true]){
      const {m,p,cast}=setup(seat,'tengzong',['caiqiu','huoquan']);
      assert.ok(cast());const g=m.entOf('circusGlobe',seat);
      g.x=p.x+p.dir*2.5;const energy=p.energy;
      assert.equal(cast(),false);assert.equal(cast(0,1),false);
      assert.equal(g.kicks,3);assert.equal(g.vx,0);assert.equal(p.energy,energy);
      assert.equal(Y.skillState(m,p,'caiqiu').label,'后拖召回');
      assert.equal(Y.skillPlacementPreview(m,p,'caiqiu',{x:1,y:0}).good,false);
      g.x=p.x+p.dir*.78;
      if(mounted){tick(m,1);assert.equal(p.cnt.circus.riding,g.id);assert.equal(m.mods(p).move,1.24);}
      const start=g.x;
      assert.ok(cast());assert.equal(g.vx,0);
      tick(m,Math.round(Y.circusRules.side.kickWindup/dt));
      assert.equal(g.x,start);assert.ok(g.vx*p.dir>9);assert.equal(g.kicks,2);
      assert.equal(p.cnt.circus.riding,0);
      const pose=Y.charPose(p,m.time),foot=pose.F1;
      assert.ok(Math.abs(Math.hypot(p.x+foot[0]*p.dir-g.x,p.y+foot[1]-g.y)-Y.circusRules.globe.ballRadius)<.02);
      tick(m,60);assert.equal(p.cnt.circus.kick,undefined);assert.equal(p.y,0);
    }
  });
}
test('WeChat 2D mirrored tail meets the real contact and flame stays on the shuttle',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  const {YY:U,app:{R}}=h;
  const r=new U.SkillReplay('weichui','2d');
  while(!r.ended&&!r.m.ents.some(e=>e.sid==='tailFx'))r.step();
  const e=r.m.ents.find(e=>e.sid==='tailFx');
  assert.ok(e&&r.m.hitstop>0);
  for(const mirror of [false,true]){
    R.mirror=mirror;
    const opt=R.charOpts(r.p,r.m);
    assert.ok(opt.boneTail&&opt.hideRacket);
    const project=(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc});
    const tip=U.SkillFX.sideBoneTail(R.ctx,e,project,r.m.time,r.p,true,opt);
    assert.ok(Math.hypot(tip.x-R.sx(e.hx),tip.y-R.sy(e.hy))<.01);
  }
  let ribbons=0;const paint=U.SkillFX.shuttleEmbers;
  U.SkillFX.shuttleEmbers=(...args)=>{ribbons++;paint(...args);};
  R.drawShuttle(R.ctx,{...r.s,circusFlame:{o:0},fire:true},0,r.m);
  assert.equal(ribbons,2);
});
