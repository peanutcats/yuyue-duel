'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
function arena(acts=['jibei','yimo'],spatial=false,side=0){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet('bobo',acts);const m=spatial?new Y.Match3D({skills:kits}):new Y.Match({skills:kits});m.phase='rally';m.shuttle.live=false;for(const p of m.players){p.x=p.side*3;p.stamina=100;p.energy=100;if(spatial)p.z=0;}return m;}
function use(m,p,id){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id));}
function run(m,seconds){for(let t=0;t<seconds;t+=Y.C.DT){m.shuttle.live=false;m.step(Y.C.DT);}}
function incoming(m,p,y){Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.65,y,vx:-p.dir*2,vy:0,lastHitter:1-p.idx,crossedNet:true,netHit:false,ctl:null,selfToss:-1,z:p.z||0,vz:0});m.rePred();}
function hit(m,p,type='clear',height=3.5){incoming(m,p,height);const shot=m.resolveShot(p,type,.85,false),ctx={};m.skShot(p,shot,ctx);Object.assign(m.shuttle,{vx:shot.vx,vy:shot.vy,vz:shot.vz||0});m.afterHit(p,shot,.85,ctx);return{shot,ctx};}

test('platform and tail consume their exact new costs, and the impact originates at racket contact',()=>{
 const m=arena(['jibei','weichui']),p=m.players[0];p.energy=20;
 assert.ok(use(m,p,'jibei'));assert.equal(p.energy,0);p.energy=22;
 assert.ok(use(m,p,'weichui'));assert.equal(p.energy,0);
 hit(m,p,'smash',3.12);const mark=m.entOf('fossilImpact',0);assert.ok(mark.tail);
 assert.deepEqual([mark.x,mark.y],[m.shuttle.x,3.12]);assert.ok(mark.dx*p.dir>0&&p.cnt.nv.fossilRecoil>0);
 run(m,.36);assert.equal(m.entOf('fossilImpact',0),undefined);assert.equal(p.cnt.nv.fossilRecoil,0);
});
test('platform rises over time, supports standing smashes and stays through multiple hits in both modes and seats',()=>{
 for(const spatial of[false,true])for(const side of[0,1]){const m=arena(undefined,spatial,side),p=m.players[side];use(m,p,'jibei');run(m,.1);assert.ok(p.y<.5);run(m,.4);assert.ok(Math.abs(p.y-1.25)<.001);assert.ok(p.onGround);incoming(m,p,3);assert.equal(m.resolveShot(p,'smash',.9,false).type,'smash');const cost=p.stamina;for(let i=0;i<3;i++){hit(m,p);run(m,.2);assert.ok(p.onGround);assert.ok(p.y>1.24);}assert.ok(m.newcomerEnt(p,'jibei').t>8);assert.equal(p.stamina,cost,'standing on platform costs no repeated jumps');}
});
test('platform can lower for low balls, raise again, and never catches a player in a different lane',()=>{
 for(const spatial of[false,true]){const m=arena(undefined,spatial),p=m.players[0];use(m,p,'jibei');run(m,.5);use(m,p,'jibei');run(m,.3);assert.ok(p.y<.01);use(m,p,'jibei');run(m,.4);assert.ok(p.y>1.24);if(spatial)p.z=2;else p.x=-5;run(m,.6);assert.ok(p.y<.1);assert.equal(p.cnt.nv.platform,0);}
});
test('wing flight is materially faster and wider than walking, auto changes height but never auto steers horizontally',()=>{
 for(const spatial of[false,true])for(const side of[0,1]){const m=arena(['yimo','weichui'],spatial,side),p=m.players[side],speed=m.maxSpeed(p),reach=m.reachFor(p);use(m,p,'yimo');assert.ok(m.maxSpeed(p)>speed*1.2);assert.ok(m.reachFor(p)>reach*1.15);assert.equal(m.mods(p).timing,1.15);const x=p.x;incoming(m,p,4);for(let i=0;i<60;i++)m.updatePlayer(p,Y.C.DT);assert.ok(p.y>1.5);assert.ok(Math.abs(p.x-x)<.01);incoming(m,p,1);for(let i=0;i<60;i++)m.updatePlayer(p,Y.C.DT);assert.ok(p.y<.4);m.inputs[side].move=1;for(let i=0;i<30;i++)m.updatePlayer(p,Y.C.DT);assert.ok((p.x-x)*p.dir>.8);assert.ok(p.side*p.x>0);}
});
test('ordinary swing and whiff preserve wings; two actual manual returns consume them, device hits do not',()=>{
 const m=arena(['yimo','weichui']),p=m.players[0];use(m,p,'yimo');m.handlePress(p,{btn:'clear'});run(m,.4);assert.ok(m.newcomerEnt(p,'yimo'));assert.equal(m.newcomerEnt(p,'yimo').n,2);incoming(m,p,2);m.deviceReturn(p,'clear',.8,'fanshe');assert.equal(m.newcomerEnt(p,'yimo').n,2);hit(m,p);assert.equal(m.newcomerEnt(p,'yimo').n,1);hit(m,p);assert.equal(m.newcomerEnt(p,'yimo'),undefined);assert.equal(m.mods(p).reach,1);
});
test('high platform grants 4.2 seconds and three wing returns, lower or off-lane platforms grant no bonus',()=>{
 for(const spatial of[false,true]){const m=arena(undefined,spatial),p=m.players[0];use(m,p,'jibei');run(m,.5);use(m,p,'yimo');assert.equal(m.newcomerEnt(p,'yimo').n,3);assert.equal(m.newcomerEnt(p,'yimo').t,4.2);hit(m,p);assert.equal(m.newcomerEnt(p,'yimo').n,2);hit(m,p);assert.equal(m.newcomerEnt(p,'yimo').n,1);hit(m,p);assert.ok(!m.newcomerEnt(p,'yimo'));}
 const m=arena(undefined,true),p=m.players[0];use(m,p,'jibei');run(m,.5);p.z=2;use(m,p,'yimo');assert.equal(m.newcomerEnt(p,'yimo').n,2);
});
test('bone-wing attack is a faster steep physical flight with legal net crossing and correct 3D lane',()=>{
 for(const spatial of[false,true])for(const side of[0,1]){const m=arena(['yimo','weichui'],spatial,side),p=m.players[side];use(m,p,'yimo');use(m,p,'weichui');p.y=1.7;p.onGround=false;if(spatial)p.aim3D={x:4.4,z:1.4};incoming(m,p,3.6);const base=m.resolveShot(p,'smash',.9,false);const basePred=spatial?Y.simulate3D({...m.shuttle,...base},m.physEnv()):Y.simulate(m.shuttle.x,3.6,base.vx,base.vy,6,false,false,m.physEnv());const shot={...base},ctx={};m.skShot(p,shot,ctx);assert.equal(m.newcomerEnt(p,'weichui').n,1);assert.ok(shot.vy<0);if(ctx.boboDive)assert.equal(ctx.nFlight.dive,2);const result=spatial?Y.simulate3D({...m.shuttle,...shot},m.physEnv()):Y.simulate(m.shuttle.x,3.6,shot.vx,shot.vy,6,false,false,m.physEnv());assert.ok(!result.netHit);assert.ok(p.dir*result.landX>.5&&Math.abs(result.landX)<6.6);if(ctx.boboDive)assert.ok(result.t<basePred.t,`${spatial}/${side}: ${result.t} vs ${basePred.t}`);if(spatial)assert.ok(Math.abs(result.landZ-basePred.landZ)<.1);}
});
test('flight timeout and platform expiry release support; round reset and snapshots carry no orphaned state',()=>{
 const m=arena(),p=m.players[0];use(m,p,'jibei');run(m,.5);use(m,p,'yimo');const snap=JSON.parse(JSON.stringify(Y.skPack(m))),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,snap,1);assert.equal(view.ents.find(e=>e.sid==='yimo').n,3);assert.equal(view.ents.find(e=>e.sid==='jibei').height,1.25);run(m,12.1);assert.ok(!m.newcomerEnt(p,'yimo'));assert.ok(!m.newcomerEnt(p,'jibei'));run(m,1);assert.ok(p.y<.01);m.resetPoint(false);assert.ok(!p.cnt.nv);assert.ok(!m.ents.some(e=>e.k==='newskill'));
});

test('a wing smash meets the rear-court feed on time from either seat', () => {
  for (const spatial of [false, true]) for (const side of [0, 1]) {
    const m = arena(undefined, spatial, side), p = m.players[side];
    use(m, p, 'yimo');
    Object.assign(p, { x: p.side * 5, y: .95, vy: 0 });
    incoming(m, p, 2.75);
    Object.assign(m.shuttle, { x: p.side * 4, vx: -p.dir * 2.7, speed: 2.7, shot: 'clear' });
    m.rePred();
    m.inputs[side].presses.push({ btn: 'smash' });
    // At 120 Hz this feed enters the ordinary racket window by tick 8 in
    // the side view. The spatial stroke plans its contact around the sweet frame.
    const deadline = spatial ? 14 : 8;
    for (let i = 0; i < deadline && m.shuttle.lastHitter !== side; i++) m.step(Y.C.DT);
    assert.equal(m.shuttle.lastHitter, side);
    assert.equal(m.shuttle.shot, 'smash');
    assert.ok(m.shuttle.vx * p.dir > 0);
    assert.equal(m.newcomerEnt(p, 'yimo').n,1);
  }
});

test('an early wing smash can still climb into reach of a high shuttle', () => {
  for (const spatial of [false, true]) {
    const m = arena(undefined, spatial), p = m.players[0];
    use(m, p, 'yimo');
    Object.assign(p, { x: -5, y: .2, vy: 1.5 });
    incoming(m, p, 3.6);
    Object.assign(m.shuttle, { x: -4.6, vx: -3.5, vy: -1, speed: 3.8, shot: 'clear' });
    m.rePred();
    m.inputs[0].presses.push({ btn: 'smash' });
    for (let i = 0; i < 40 && m.shuttle.lastHitter !== 0; i++) m.step(Y.C.DT);
    assert.ok(p.y > .4);
    assert.equal(m.shuttle.lastHitter, 0);
    assert.equal(m.shuttle.shot, 'smash');
  }
});

test('wing dive keeps the target lane and reaction time with bounded work at contact', t => {
  const solve = t.mock.method(Y, 'solveSpeed');
  for (const spatial of [false, true]) for (const side of [0, 1]) {
    const m = arena(undefined, spatial, side), p = m.players[side];
    use(m, p, 'yimo');
    incoming(m, p, 3.6);
    const seed = { type: 'smash', vx: p.dir * 9, vy: 1, ...(spatial ? { vz: 1.4 } : {}) };
    const predict = shot => spatial
      ? Y.simulate3D({ ...m.shuttle, ...shot }, m.physEnv(), false)
      : Y.simulate(m.shuttle.x, m.shuttle.y, shot.vx, shot.vy, 6, false, false, m.physEnv());
    const base = predict(seed), shot = { ...seed }, ctx = {};
    solve.mock.resetCalls();
    m.skShot(p, shot, ctx);
    assert.ok(solve.mock.callCount() <= 8, 'at most eight angle solves per wing attack');
    assert.equal(ctx.nFlight?.dive, 1);
    const flight = predict(shot);
    assert.ok(!flight.netHit && flight.t >= .40 && flight.t < base.t);
    assert.ok(Math.abs(flight.landX - base.landX) < .03);
    if (spatial) assert.ok(Math.abs(flight.landZ - base.landZ) < .03);
  }
});
