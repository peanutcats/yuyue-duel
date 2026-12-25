'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');

function match(mode,id,kit,seat){
  const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];
  kits[seat]=Y.skillSet(id,kit);
  const m=Y.createMatch({courtMode:mode,skills:kits});m.phase='rally';
  return m;
}
function cast(m,p,id,aim){p.skillCd=0;p.energy=90;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function feed(m,p,x,y,z=0){
  Object.assign(m.shuttle,{x,y,z,vx:p.side*8,vy:-1,vz:0,live:true,held:false,lastHitter:1-p.idx,
    crossedNet:true,selfToss:-1,tossSkill:null,ctl:null,netHit:false,isServe:false});
}
function advance(m,t){for(let i=0;i<Math.ceil(t/Y.C.DT);i++)m.skStep(Y.C.DT);}
for(const mode of ['2d','3d'])for(const seat of [0,1]){
  const tag=mode+' seat '+seat;
  const direction=depth=>mode==='3d'?{x:0,y:depth}:{x:depth,y:0};
  test(tag+' paper props accept aimed placement, embark, brake and disembark independently',()=>{
    const m=match(mode,'linyu',['tianan','jiaoyan'],seat),p=m.players[seat];
    p.x=p.side*4.85;p.z=0;m.phase='serve';
    assert.ok(cast(m,p,'jiaoyan',direction(.05)));assert.ok(cast(m,p,'tianan',direction(.92)));
    const cart=m.entOf('paperCart',seat),doll=m.entOf('paperPuppet',seat);
    m.skStep(.4);assert.equal(cart.age,0);assert.equal(doll.age,0);
    m.phase='rally';advance(m,.95);assert.equal(doll.rider,cart.id);assert.equal(doll.x,cart.x);
    p.skillCd=p.energy=0;assert.ok(m.useSkill(p,1,{aim:direction(-1)}));assert.equal(doll.rider,0);
    const here=doll.x;advance(m,.18);assert.equal(doll.x,here);assert.notEqual(cart.x,here);
    p.skillCd=0;assert.ok(m.useSkill(p,0));assert.equal(cart.rolling,false);
    const pos=cart.x;advance(m,.6);assert.equal(cart.x,pos);assert.equal(doll.rider,0);
    const sn=Y.snapshot(m,[],0);
    for(const viewer of [0,1])assert.ok(Y.matchViewForSeat(sn,viewer).k.e.some(e=>e.id===doll.id&&!e.rider&&e.n===2));
    p.skillCd=0;const target=direction(-.9),preview=Y.skillPreview(m,p,'tianan',Y.skillVector('tianan',target));
    assert.ok(m.useSkill(p,0,{aim:target}));assert.equal(cart.toX,preview.mark.x);assert.equal(p.energy,0);
    advance(m,.9);assert.ok(cart.travel>2);
  });
  test(tag+' cart has two assists and only personal follow-up earns curtain call',()=>{
    const m=match(mode,'linyu',['tianan','fanlun'],seat),p=m.players[seat];
    cast(m,p,'tianan');const cart=m.entOf('paperCart',seat);
    feed(m,p,cart.x,.53,cart.z);m.shuttle.isServe=true;
    if(mode==='3d'){m.shuttle.z=cart.z+1.5;assert.equal(m.skShuttle({...m.shuttle}),false);m.shuttle.z=cart.z;}
    assert.ok(m.skShuttle({...m.shuttle}));assert.equal(m.shuttle.selfToss,seat);assert.equal(cart.n,1);assert.equal(m.shuttle.tossSkill,'tianan');assert.equal(m.shuttle.isServe,false);
    assert.equal(m.skShuttle({...m.shuttle}),false);
    p.energy=5;p.x=m.shuttle.x-p.dir*.55;p.z=cart.z;m.shuttle.y=2;
    p.swing=null;p.cooldown=0;m.beginSwing(p,'clear');p.swing.t=Y.C.SW_SWEET;
    m.doHit(p,p.swing,0,Y.C.REACH);
    assert.equal(m.events.filter(e=>e.type==='skillProc'&&e.id==='jiyao').length,1);
    assert.equal(m.shuttle.selfToss,-1);
    feed(m,p,cart.x,.5,cart.z);assert.ok(m.skShuttle({...m.shuttle}));assert.equal(cart.n,0);
    feed(m,p,cart.x,.5,cart.z);assert.equal(m.skShuttle({...m.shuttle}),false);
  });
  test(tag+' flip launches cart and bearer; two flying returns use both flips without replenishing the cart',()=>{
    const m=match(mode,'linyu',['tianan','fanlun'],seat),p=m.players[seat];p.x=p.side*4;p.z=0;
    cast(m,p,'tianan');cast(m,p,'fanlun');p.skillCd=p.energy=0;
    assert.ok(m.useSkill(p,1));advance(m,.20);const cart=m.entOf('paperCart',seat);
    assert.ok(cart.air&&cart.y>.9);assert.ok(p.vy>0&&!p.onGround);
    feed(m,p,cart.x,cart.y+.5,cart.z);assert.ok(m.skShuttle({...m.shuttle}));
    assert.equal(m.shuttle.selfToss,-1);assert.equal(m.shuttle.skillTag,'tianan');
    assert.equal(cart.n,1);assert.equal(m.shuttle.lastHitter,seat);assert.equal(m.pred.netHit,false);
    assert.ok(!Y.skillRecastReady(m,p,'fanlun'));
    advance(m,1.1);assert.equal(m.entOf('paperCart',seat).air,false);
    const stage=m.entOf('paperStage',seat);assert.equal(stage.n,1);
    // Drive back to the same stage for a second, free launch.
    const depth=1-2*(Math.abs(stage.x)-.45)/(m.halfOf(seat)-.85);
    p.skillCd=0;assert.ok(m.useSkill(p,0,{aim:direction(depth)}));advance(m,1.1);
    p.skillCd=0;assert.ok(m.useSkill(p,1));advance(m,.28);assert.ok(cart.air);
    feed(m,p,cart.x,cart.y+.52,cart.z);assert.ok(m.skShuttle({...m.shuttle}));assert.equal(cart.n,0);
    assert.equal(m.shuttle.shot,'smash');assert.equal(m.pred.netHit,false);
    advance(m,1);assert.ok(!m.entOf('paperCart',seat));assert.ok(!m.entOf('paperStage',seat));
  });
  test(tag+' puppet only intercepts during an open window or a timed stage flip',()=>{
    const m=match(mode,'linyu',['jiaoyan','fanlun'],seat),p=m.players[seat],s=m.shuttle;
    cast(m,p,'jiaoyan',direction(.15));const doll=m.entOf('paperPuppet',seat);
    const incoming=()=>feed(m,p,doll.x+p.dir*.32,doll.y+1.45,doll.z);
    const state=()=>Y.skillState(m,p,'jiaoyan');
    for(const invalid of [{netHit:true},{crossedNet:false},{lastHitter:seat},{selfToss:seat},{held:true},{ctl:{k:'orbit',o:seat}},{live:false}]){
      incoming();Object.assign(s,invalid);assert.equal(m.skShuttle({...s}),false);
    }
    if(mode==='3d'){incoming();s.z+=1.65;assert.equal(m.skShuttle({...s}),false);}
    assert.equal(state().charges,2);incoming();s.isServe=true;
    assert.equal(m.skShuttle({...s}),false,'placement alone does not block');
    p.energy=p.skillCd=0;assert.ok(m.useSkill(p,0));assert.equal(state().label,'截击中');
    advance(m,.43);assert.equal(m.skShuttle({...s}),false,'early command misses');
    assert.equal(state().charges,2);p.skillCd=0;assert.equal(m.useSkill(p,0),false);
    advance(m,.48);assert.ok(m.useSkill(p,0));assert.equal(p.energy,0);
    assert.ok(m.skShuttle({...s}));assert.equal(s.skillTag,'jiaoyan');assert.equal(state().charges,1);
    assert.equal(m.skShuttle({...s}),false);assert.equal(doll.n,1);
    m.skReset(false);assert.equal(doll.n,1);
    cast(m,p,'fanlun',direction(.15));p.energy=p.skillCd=0;assert.ok(m.useSkill(p,1));
    advance(m,.19);assert.ok(doll.air&&doll.boosted);
    feed(m,p,doll.x+p.dir*.32,doll.y+2.59,doll.z);assert.ok(m.skShuttle({...s}));
    assert.equal(s.shot,'smash');assert.equal(s.selfToss,-1);assert.equal(doll.n,0);
    assert.equal(m.pred.netHit,false);assert.ok(m.pred.landX*p.dir>0&&m.pred.landX*p.dir<=m.halfOf(1-seat));
    incoming();assert.equal(m.skShuttle({...s}),false);assert.equal(m.hitCount,2);
    advance(m,.48);assert.equal(m.entOf('paperPuppet',seat),undefined);
  });
  test(tag+' low contact at the net brushes over from the actual contact position',()=>{
    const m=match(mode,'linyu',['jiaoyan','fanlun'],seat),p=m.players[seat];
    cast(m,p,'jiaoyan',direction(1));
    feed(m,p,p.side*.15,.38,0);p.skillCd=p.energy=0;assert.ok(m.useSkill(p,0));
    assert.ok(m.skShuttle({...m.shuttle}));
    assert.equal(m.shuttle.shot,'net');assert.equal(m.pred.netHit,false);
    assert.ok(m.pred.landX*p.dir>0&&m.pred.landX*p.dir<2);
  });
  test(tag+' mounted puppet reads opponent depth and covers a wider radius; jumping spends no shot',()=>{
    const m=match(mode,'linyu',['tianan','jiaoyan'],seat),p=m.players[seat],opp=m.players[1-seat],s=m.shuttle;
    cast(m,p,'jiaoyan',direction(.1));const doll=m.entOf('paperPuppet',seat);
    const incoming=()=>feed(m,p,doll.x+p.dir*(.32+1.2),doll.y+1.25,doll.z);
    incoming();assert.equal(m.skShuttle({...s}),false);
    p.skillCd=p.energy=0;assert.ok(m.useSkill(p,1,{aim:{x:0,y:1}}));assert.ok(doll.air);assert.equal(doll.n,2);advance(m,.95);
    p.x=doll.x;p.z=doll.z;cast(m,p,'tianan',direction(.1));advance(m,.32);assert.ok(doll.rider);
    for(const [depth,type] of [[5.5,'drop'],[1.5,'clear']]){
      opp.x=opp.side*depth;incoming();p.skillCd=0;doll.age+=1;assert.ok(m.useSkill(p,1));assert.ok(m.skShuttle({...s}));assert.equal(s.shot,type);assert.equal(m.pred.netHit,false);
      assert.ok(type==='drop'?Math.abs(m.pred.landX)<2:Math.abs(m.pred.landX)>4.5);
    }
    assert.equal(doll.n,0);
  });
}
test('tournament achievements unlock both characters and then both can be selected',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY:U}=h;
  assert.equal(U.Profile.has('char','linyu'),false);assert.equal(U.Profile.has('char','muqiu'),false);
  U.Profile.d.tournament.progress.riskBoss=3;
  U.Profile.d.tournament.progress.champions=['dingding','canglan','lingfeng'];
  assert.deepEqual([...U.Profile.syncCupChars()].sort(),['linyu','muqiu']);
  for(const id of ['linyu','muqiu']){
    app.show('team');app.teamPeek=id;h.click('char-use');assert.equal(app.myChar(),id);
    app.startAI('normal');assert.equal(app.match.players[0].passive,U.char(id).passive);app.quit();
  }
  const old=JSON.parse(JSON.stringify(U.Profile.d));old.chars=['dingding'];delete old.rosterV;U.Profile.load(old);
  assert.ok(['linyu','muqiu'].every(id=>U.Profile.d.chars.includes(id)));
});

for(const mode of ['2d','3d'])test(mode+' puppet prepares for an incoming cork and preserves actual contact and outgoing direction in snapshots',()=>{
  const m=match(mode,'linyu',['jiaoyan','fanlun'],0),p=m.players[0],s=m.shuttle;
  const e=m.addEnt('paperPuppet',0,-3,0,16,{dir:p.dir,sid:'jiaoyan',n:2,z:.25});
  feed(m,p,-1.1,1.55,.25);s.vx=-8;s.vy=0;m.skStep(.05);
  assert.ok(e.poise>0&&Number.isFinite(e.aimX));
  feed(m,p,-2.45,2.05,.25);assert.ok(m.useSkill(p,0));assert.ok(m.skShuttle({...s}));
  assert.equal(e.n,1);assert.equal(e.strike.type,s.shot);
  assert.deepEqual([e.strike.x,e.strike.y,e.strike.z],[s.x,s.y,s.z||0]);
  assert.ok(Math.abs(e.strike.dx*s.vy-e.strike.dy*s.vx)<1e-5);
  const sn=JSON.parse(JSON.stringify(Y.skPack(m))),v={players:[{},{}],shuttle:{}};
  Y.skUnpack(v,sn,sn,1);assert.deepEqual(v.ents.find(q=>q.id===e.id).strike,e.strike);
  assert.equal(m.hitCount,1);assert.equal(m.skShuttle({...s}),false);
});

for(const mode of ['2d','3d'])test(mode+' puppet checks the actual outgoing flight in headwinds and below a raised net',()=>{
  let hits=0,declines=0;
  for(const seat of [0,1])for(const wind of [-1.5,0,1.5])for(const netUp of [0,1])for(const [x,y] of [[.15,.29],[.48,.62],[1.05,.29],[1.35,1.12],[3.9,2.1]]){
    const m=match(mode,'linyu',['jiaoyan','fanlun'],seat),p=m.players[seat],s=m.shuttle;
    m.env={wind:wind*p.dir};m.sk.netUp=netUp;cast(m,p,'jiaoyan');
    const doll=m.entOf('paperPuppet',seat);doll.x=x*p.side-.32*p.dir;doll.z=1.35;
    feed(m,p,x*p.side,y,1.35);p.skillCd=0;assert.ok(m.useSkill(p,0));const old={...s},before=m.hitCount;
    const prev={...s,x:s.x+p.dir*.018};
    if(!m.skShuttle(prev)){
      declines++;assert.deepEqual(s,old);assert.equal(doll.n,2);assert.equal(m.hitCount,before);continue;
    }
    hits++;assert.equal(doll.n,1);assert.equal(m.hitCount,before+1);
    const check=mode==='3d'?Y.simulate3D(s,m.physEnv(),false):Y.simulate(s.x,s.y,s.vx,s.vy,6,false,false,m.physEnv());
    assert.ok(!check.netHit&&check.landX*p.dir>Y.C.SHUTTLE_R&&check.landX*p.dir<=m.halfOf(1-seat));
    assert.ok(check.apex<5.26);if(mode==='3d')assert.ok(Math.abs(check.landZ)<Y.COURT3D.halfWidth);
  }
  assert.ok(hits>37);assert.ok(declines>0);
});
