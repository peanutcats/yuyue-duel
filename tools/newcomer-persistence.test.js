'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{YY:Y}=require('../server/rooms');
const kinds={bobo:['jibei','yimo','weichui'],miaomiao:['dianbu','bianpai'],mage:['tongqin','gongwei','jiaban'],nan:['sanbu','yipai','jingmo']};
function setup(char,ids,spatial,side=0){const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[side]=Y.skillSet(char,ids);const m=spatial?new Y.Match3D({skills}):new Y.Match({skills});m.phase='rally';m.shuttle.live=false;m.players.forEach(p=>{p.x=p.side*3;p.energy=100;p.stamina=100;});return m;}
function run(m,seconds){for(let i=0;i<Math.round(seconds/Y.C.DT);i++)m.step(Y.C.DT);}
function point(m){Object.assign(m.shuttle,{live:true,held:false,lastHitter:0,netHit:false,shot:'clear',isServe:false,z:0});m.scorePoint(4);assert.equal(m.phase,'point');}
function fields(e){return JSON.parse(JSON.stringify(e, (key,value)=>['x','y','z','cool'].includes(key)?undefined:value));}
for(const spatial of[false,true])for(const side of[0,1])test(`${spatial?'3D':'2D'} seat ${side}: every persistent newcomer effect pauses through score and serve, then resumes without refreshing`,()=>{
 for(const[char,ids]of Object.entries(kinds))for(const id of ids){
  const m=setup(char,[id],spatial,side),p=m.players[side];m.cast(p,id);m.shuttle.live=false;run(m,.2);const e=m.newcomerEnt(p,id);assert.ok(e,id);
  if(id==='yimo')e.n=1;if(id==='jibei'){e.height=.9;e.raised=false;}if(['tongqin','gongwei','jiaban'].includes(id))e.n=1;if(id==='yipai'){e.n=1;e.mode=-1;}
  const before=fields(e),fixed={x:e.x,z:e.z};point(m);assert.equal(m.newcomerEnt(p,id),e);run(m,.25);assert.deepEqual(fields(e),before,id+' score pause');
  m.resetPoint(false);run(m,2);assert.equal(m.phase,'serve');assert.deepEqual(fields(e),before,id+' serve pause');assert.equal(p.y,0);assert.equal(p.onGround,true);
  if(['jibei'].includes(id)){assert.equal(e.x,fixed.x);assert.equal(e.z,fixed.z);}
  m.startServe(m.players[m.server],'clear',.9);run(m,.12);assert.equal(m.phase,'rally');assert.ok(e.t<=before.t&&e.t>before.t-.06,id+' serve did not spend duration');assert.equal(e.n,before.n);m.shuttle.live=false;
  run(m,.4);assert.ok(Math.abs(e.t-(before.t-.4-.02))<.05,id+' resumes once');
  if(id==='yimo')assert.equal(p.onGround,false);
  const remaining=e.t;point(m);m.resetPoint(false);assert.equal(e.t,remaining,id+' second reset does not refill');
  m.resetPoint(true);assert.equal(m.newcomerEnt(p,id),undefined,id+' new match clears');
 }
});
test('ongoing ball control and movement finish with the point; idle slow lens survives',()=>{
 const m=setup('nan',['sanbu','jingmo'],false),p=m.players[0];m.cast(p,'sanbu');const waiting=m.newcomerEnt(p,'sanbu');
 for(const sid of['returnSeal','jieli_jump','splitBurst','wingBurst'])m.addEnt('newskill',0,-3,1,2,{sid});m.shuttle.nf={fast:1.35};point(m);assert.equal(m.newcomerEnt(p,'sanbu'),waiting);assert.ok(!m.ents.some(e=>['returnSeal','jieli_jump','splitBurst','wingBurst'].includes(e.sid)));assert.equal(m.shuttle.nf,null);
 m.phase='rally';waiting.active=true;waiting.n=1;waiting.hit=m.hitCount;waiting.t=1;point(m);assert.equal(waiting.active,false);assert.equal(waiting.n,1);assert.equal(m.newcomerEnt(p,'sanbu'),waiting);
 m.phase='rally';waiting.active=true;waiting.n=0;point(m);assert.ok(!m.newcomerEnt(p,'sanbu'));
});
test('partial tail charge, slide cooldown, spin and film frames survive a point; per-point rewards reset',()=>{
 const m=setup('miaomiao',['dianbu','bianpai'],false),p=m.players[0];m.cast(p,'dianbu');m.cast(p,'bianpai');p.cnt.nv.spin=2;p.cnt.nv.recoveries=3;const e=m.newcomerEnt(p,'dianbu'),cool=e.cool-m.time;
 point(m);run(m,.2);m.resetPoint(false);run(m,2);assert.ok(Math.abs(e.cool-m.time-cool)<.02);assert.equal(p.cnt.nv.spin,2);assert.equal(p.cnt.nv.recoveries,undefined);
 const n=setup('nan',['yipai','jingmo'],false),q=n.players[0];
 q.cnt.nv={film:{deep:{speed:11,angle:47}},frames:2,lastFilm:'deep',filmRefunds:3};n.cast(q,'yipai');
 const replay=n.newcomerEnt(q,'yipai'),dt=replay.t;point(n);run(n,.2);n.resetPoint(false);run(n,2);
 assert.equal(replay.t,dt);assert.equal(q.cnt.nv.filmRefunds,undefined);assert.equal(q.cnt.nv.frames,2);
 assert.deepEqual(q.cnt.nv.film.deep,{speed:11,angle:47});
 const b=setup('bobo',['weichui'],false),r=b.players[0];b.cast(r,'weichui');run(b,.2);const charge=b.newcomerEnt(r,'weichui').age;point(b);b.resetPoint(false);run(b,2);assert.equal(b.newcomerEnt(r,'weichui').age,charge);
});
test('3D lateral movement during serve cannot consume prepared paper charges or farm pressure recovery',()=>{
 const m=setup('mage',['tongqin','jiaban'],true),p=m.players[0];m.cast(p,'jiaban');const e=m.newcomerEnt(p,'jiaban');e.n=1;point(m);m.resetPoint(false);m.inputs[0].strafe=1;run(m,1);assert.equal(e.n,1);assert.ok(!p.cnt.nv?.pressureRest);
});
test('snapshot preserves paused platform height and remaining hunting returns on the peer',()=>{
 const m=setup('bobo',['jibei','yimo'],true),p=m.players[0];m.cast(p,'jibei');run(m,.5);m.cast(p,'yimo');m.newcomerEnt(p,'yimo').n=2;run(m,.3);const time=m.newcomerEnt(p,'yimo').t;point(m);m.resetPoint(false);run(m,1);
 const data=JSON.parse(JSON.stringify(Y.skPack(m))),v={shuttle:{},players:[{},{}]};Y.skUnpack(v,null,data,1);const wing=v.ents.find(e=>e.sid==='yimo'),pad=v.ents.find(e=>e.sid==='jibei');assert.equal(wing.n,2);assert.ok(Math.abs(wing.t-time)<.01);assert.equal(pad.height,1.25);
});
