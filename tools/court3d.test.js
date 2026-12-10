'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{YY:Y,Rooms}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const{loadGame}=require('./wechat-test-harness');
const dt=Y.C.DT;
const copy=x=>JSON.parse(JSON.stringify(x));
function incoming(m,p,z=p.z,y=2){Object.assign(m.shuttle,{space3D:true,live:true,held:false,x:p.x+p.dir*.55,y,z,vx:-p.dir*9,vy:-1,vz:0,speed:9,lastHitter:1-p.idx,crossedNet:true,netHit:false,selfToss:-1});m.phase='rally';}
function simulate(m,seconds){for(let t=0;t<seconds;t+=dt)m.step(dt);}

test('3D is opt-in; 2D construction and inputs remain unchanged',()=>{
 const m=Y.createMatch({courtMode:'2d'});assert.equal(m.constructor,Y.Match);assert.equal(m.players[0].z,undefined);assert.equal(Y.createMatch({courtMode:'garbage'}).constructor,Y.Match);assert.equal(Y.createMatch({courtMode:'3d'}).constructor,Y.Match3D);
});
test('three-axis flight converges at 30/60/120Hz, with exact cork floor and net interception',()=>{
 const run=step=>{const s={x:-5,y:2,z:-2,vx:13,vy:8,vz:4,space3D:true};for(let t=0;t<6;t+=step)if(Y.stepShuttle(s,step)==='floor')break;return s;};const ref=run(dt);
 for(const step of[1/30,1/60]){const s=run(step);assert.ok(Math.hypot(s.x-ref.x,s.z-ref.z)<.025);assert.equal(s.y,Y.C.SHUTTLE_R);}
 const s={x:-.2,y:1,z:2,vx:45,vy:0,vz:3,space3D:true};assert.equal(Y.stepShuttle(s,1/30),'net');assert.ok(s.netHit);assert.equal(s.crossedNet,false);
});
test('nine aimed court zones work from both ends with diagonal high, drop and smash flights',()=>{
 for(const side of[-1,1])for(const type of['clear','drop','smash'])for(const z of[-2.2,0,2.2])for(const depth of[1.2,3.5,6]){
  const s={x:side*3.4,y:type==='smash'?3.1:2,z:-1.4,space3D:true},target={x:-side*depth,z};Object.assign(s,Y.solveShot3D(s,target,type));const r=Y.simulate3D(s,null,false);
  assert.ok(!r.netHit,`${type}/${depth}/${z}: net`);assert.ok(Math.hypot(r.landX-target.x,r.landZ-z)<.06,`${type}: ${r.landX}, ${r.landZ}`);
 }
});
test('sidelines, line tolerance and last hitter decide 3D score correctly',()=>{
 for(const side of[0,1])for(const z of[2.59,2.63,2.66,-2.66]){const m=new Y.Match3D();m.shuttle.z=z;m.shuttle.lastHitter=side;m.shuttle.shot='clear';m.shuttle.isServe=false;m.scorePoint(m.players[side].dir*4);assert.equal(m.score[Math.abs(z)<=2.64?side:1-side],1);assert.equal(m.landMark.z,z);}
});
test('four-way movement has a normalized diagonal speed and cannot cross net or sideline',()=>{
 const run=(move,strafe)=>{const m=new Y.Match3D();m.phase='rally';m.shuttle.live=false;const p=m.players[0];p.x=-5;p.z=-1.5;m.inputs[0]={move,strafe,presses:[]};simulate(m,.35);return {m,p};};
 const straight=run(1,0),diagonal=run(1,1);assert.ok(Math.hypot(diagonal.p.vx,diagonal.p.vz)<=Y.C.MOVE+1e-6);assert.ok(diagonal.p.x<straight.p.x);simulate(diagonal.m,5);assert.ok(diagonal.p.x<=-Y.C.X_NEAR);assert.ok(diagonal.p.z<=Y.COURT3D.moveLimit);
});
test('a racket cannot contact a shuttle in another lane, including swept fast-ball contacts',()=>{
 for(const i of[0,1]){const m=new Y.Match3D(),p=m.players[i];p.x=p.side*3;p.z=-2;incoming(m,p,2);p.swing={btn:'clear',kind:'over',dur:.3,t:.1,hit:false,prevE:99};assert.ok(m.ringError(p,m.shuttle)>m.reachFor(p));simulate(m,.15);assert.equal(m.hitCount,0);}
});
test('frozen ground occupies a physical lane, permits airborne movement and never controls the ball',()=>{
 const m=new Y.Match3D({skills:[Y.skillSet('laochen',['shuangji','yueqiu']),null]}),p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;p.energy=100;o.x=3;o.z=-1.2;m.useSkill(p,0);const e=m.entOf('pane',0);e.age=.4;o.x=e.x;o.z=e.z;
 assert.equal(m.iceAt(o),e);o.z=e.z+e.width+.2;assert.equal(m.iceAt(o),null);o.z=e.z;o.onGround=false;assert.equal(m.iceAt(o),null);
 incoming(m,p,e.z,1.6);m.shuttle.vz=3;const before={...m.shuttle};m.skShuttle({x:before.x-.1,y:before.y},null);assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.vz,3);
});
test('3D reflector intercepts crossed returns in its lane and keeps its placement aim',()=>{
 const m=new Y.Match3D({skills:[Y.skillSet('xiaohong',['fanshe','pingyi']),null]}),p=m.players[0];
 Object.assign(p,{x:-3,z:-1,energy:100});
 incoming(m,p,p.z,1.6);
 m.inputs[0].strafe=2.7/4.1;
 assert.ok(m.useSkill(p,0));
 const [board]=m.geometryBoards(p);
 board.age=board.warm;
 const pass=(z,overrides={})=>{
  incoming(m,p,z,board.y);
  Object.assign(m.shuttle,{x:board.x,isServe:false,...overrides});
  return m.skShuttle({x:board.x+.2,y:board.y,z});
 };
 assert.equal(pass(board.z-1.2),false,'the next lane is outside the reflector');
 assert.equal(pass(board.z,{lastHitter:p.idx,crossedNet:false}),false,'own returns pass through');
 m.inputs[0].strafe=-1;m.players[1].z=-2;
 assert.equal(pass(board.z,{isServe:true}),true,'a crossed serve is reflected');
 assert.ok(Math.abs(m.pred.landZ-1.7)<.06);
 assert.ok(Math.abs(m.pred.landX-board.depth)<.06);
});
test('clone contact uses its own lane, and relay aims between the two three-dimensional positions',()=>{
 const m=new Y.Match3D({skills:[Y.skillSet('lu',['fuzhi','jieli']),null]}),p=m.players[0];p.z=-2;p.x=-3;const e=m.addEnt('clone',0,-3,0,8,{warm:0,z:2,hits:0});incoming(m,p,2,2);m.shuttle.isServe=true;const plan=Y.relayPlan(m,p,null);assert.equal(plan.from,'clone');assert.equal(plan.to,'body');
 e.sw={t:.2,btn:'clear',kind:'over',dur:.3,hit:false,prevE:99};assert.equal(m.cloneContact(dt,null,dt),true);assert.equal(p.z,-2);assert.equal(m.shuttle.lastHitter,0);assert.ok(Number.isFinite(m.shuttle.vz));
});
test('rewind follows stored lateral trajectory and resets pending strokes between points',()=>{
 const m=new Y.Match3D({skills:[Y.skillSet('canglan',['huichao','chaolai']),null]}),p=m.players[0];incoming(m,p,1);
 const path=[[-1,2,3,1,-1,2],[-2,2,3,1,0,2],[-3,2,3,1,1,2],[-4,2,3,1,2,2]];
 m.shuttle.ctl={k:'rewind',o:0,path,i:3,f:0,t:3};m.skControl(dt);assert.equal(m.shuttle.z,1);m.skControl(dt*.5);assert.equal(m.shuttle.z,0);p.shotQueue3D={btn:'clear',until:99};m.resetPoint(false);assert.equal(p.shotQueue3D,null);
});
test('all 17 character kits and every active pair survive complete spatial rallies with finite state',()=>{
 for(const c of Y.CHARS)for(let omitted=0;omitted<3;omitted++){
  const kit=Y.skillSet(c.id,c.acts.filter((_,i)=>i!==omitted));const m=new Y.Match3D({skills:[kit,kit],target:3,cap:5});const ais=[0,1].map(i=>new Y.AI3D(m,i,'hard',c.id));
  for(let n=0;n<120*18;n++){m.players.forEach(p=>p.energy=100);ais.forEach(a=>a.update(dt));m.step(dt);m.events=[];assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+p.z+p.stamina)),c.id);assert.ok(Number.isFinite(m.shuttle.x+m.shuttle.y+m.shuttle.z+m.shuttle.vz),c.id);}
  assert.ok(m.hitCount>=2,`${c.id} no rally`);
 }
});
test('native floating joystick and swipe shots work independently with a single release',()=>{
 const h=loadGame({width:844,height:390});try{
  const a=h.app;a.show('ai');a.ui.draw();h.click(a.ui.buttons.find(b=>b.id.includes('court-mode')&&b.id.endsWith('3d')).id);a.startQuick();a.match.phase='rally';a.match.shuttle.live=false;
  const stick=a.ui.controls.find(c=>c.stick),shot=a.ui.controls.find(c=>c.action==='clear');assert.equal(shot.aim,'court-shot');
  h.touch('Start',[[1,stick.x+20,stick.y-20],[2,shot.x,shot.y]]);const c=a.input.ctrls[0];assert.equal(c.queue.length,0);
  const pointer=a.input.pointers.get(1);assert.ok(Math.abs(pointer.ox-stick.x-20)<.01);assert.ok(Math.abs(pointer.oy-stick.y+20)<.01);
  h.touch('Move',[[1,stick.x+70,stick.y-58],[2,shot.x-50,shot.y-32]]);assert.ok(c.move()>0&&c.strafe()>0);assert.equal(c.queue.length,0);
  h.touch('End',[[2,shot.x-50,shot.y-32]]);assert.equal(c.queue.length,1);assert.equal(c.queue[0].btn,'clear');
  assert.ok(c.queue[0].strokeAim.x<-.6&&c.queue[0].strokeAim.y>.35);
  h.touch('Cancel',[[1,stick.x+70,stick.y-58]]);assert.equal(c.move(),0);assert.equal(c.strafe(),0);
  h.touch('Start',[[3,shot.x,shot.y]]);h.touch('End',[[3,shot.x,shot.y]]);assert.equal(c.queue[1].strokeAim,undefined);
  a.settings.courtMode='2d';a.startQuick();assert.equal(a.match.constructor,h.YY.Match);assert.ok(!a.ui.controls.some(b=>b.fixed));
 }finally{h.app.destroy();}
});
test('snapshot transports lateral position, velocity, aim, hidden prediction and mirrored-view metadata',()=>{
 const m=new Y.Match3D();m.players[0].z=2;m.players[0].vz=3;m.players[0].aim3D={x:5,z:-2};m.shuttle.z=1;m.shuttle.vz=-2;m.pred={landX:4,landZ:-1,hidden:false};m.shuttle.live=true;
 const h=loadGame();try{const snap=copy(Y.snapshot(m,[],1)),v=new h.YY.GuestView();v.push(snap,1);v.update(1.1);assert.equal(v.courtMode,'3d');assert.equal(v.players[0].z,2);assert.equal(v.shuttle.vz,-2);assert.equal(v.pred.landZ,-1);m.pred.hidden=true;assert.equal(Y.snapshot(m,[],2).d3.pl,null);}finally{h.app.destroy();}
});

test('authoritative rooms negotiate 3D, reject old peers and validate aim/strafe without changing 2D rooms',()=>{
 const socket=()=>({readyState:1,bufferedAmount:0,messages:[],send(x){this.messages.push(JSON.parse(x));},close(){this.readyState=3;}});
 const rooms=new Rooms({clock:()=>10}),host=socket(),guest=socket(),old=socket();
 rooms.create(host,{courtMode:'3d',courtVersion:2,skills:false});const room=host.slot.room;assert.equal(room.rules.courtMode,'3d');rooms.join(old,{room:room.code});assert.equal(old.slot,undefined);assert.equal(old.messages.at(-1).t,'error');
 rooms.join(guest,{room:room.code,courtVersion:2});for(const p of room.players)p.ready=true;room.phase='countdown';rooms.start(room);assert.equal(room.match.constructor,Y.Match3D);
 assert.ok(host.messages.find(m=>m.t==='welcome').features.includes('court3d-swipe-v1'));
 const p=host.slot,packet={matchId:room.id,seq:1,move:0,strafe:.75,target:{x:5.2,z:-1.8},presses:[{id:1,btn:'clear',strokeAim:{x:.8,y:.4},target:{x:5.2,z:-1.8}}]};rooms.input(p,packet);assert.equal(p.strafe,.75);assert.equal(p.queue[0].target.z,-1.8);assert.deepEqual(p.queue[0].strokeAim,{x:.8,y:.4});
 rooms.input(p,{...packet,seq:2,presses:[{id:2,btn:'clear',strokeAim:{x:1,y:1}}]});assert.equal(p.seq,1);
 rooms.input(p,{...packet,seq:2,strafe:Infinity});assert.equal(p.seq,1);rooms.input(p,{...packet,seq:2,target:{x:1,z:99}});assert.equal(p.seq,1);
 rooms.input(p,{...packet,seq:2,presses:[{id:1,btn:'clear'}]});assert.equal(p.queue.length,1,'duplicate actions ignored');
 const sn=Y.snapshot(room.match,[],10);assert.ok(sn.d3);assert.equal(rooms.startMessage(room).rules.courtMode,'3d');
});

test('direction samples the stick at contact, ignores stale targets and neutral sends straight',()=>{
 for(const i of[0,1]){
  const m=new Y.Match3D(),p=m.players[i];incoming(m,p,.6,2.3);m.inputs[i].strafe=-1;m.beginSwing(p,'clear');m.inputs[i].strafe=1;
  p.aim3D={x:1,z:-2};p.swing.target3D={x:1,z:-2};m.inputs[i].target={x:1,z:-2};
  const hit=()=>Y.simulate3D({...m.shuttle,...m.resolveShot(p,'clear',1,false),netHit:false},null,false);
  assert.ok(hit().landZ>2.3);m.inputs[i].strafe=0;assert.ok(Math.abs(hit().landZ-.6)<.01);m.inputs[i].strafe=-1;assert.ok(hit().landZ< -2.3);
 }
});

test('swipe aim survives the shot buffer and takes priority at contact on both ends', () => {
  for (const i of [0, 1]) {
    const m = new Y.Match3D(), p = m.players[i];
    incoming(m, p, 0, 2.3);
    m.handlePress(p, { btn: 'clear', strokeAim: { x: -.78, y: .5 } });
    assert.ok(p.shotQueue3D);
    m.inputs[i].strafe = 1;
    m.checkContact(p, dt, null);
    assert.ok(p.swing.strokeAim.x < -.7);
    const shot = m.resolveShot(p, 'clear', 1, false);
    const path = Y.simulate3D({ ...m.shuttle, ...shot, netHit: false }, null, false);
    assert.ok(path.landZ < -2 && path.landX * p.dir > 5.7);
  }
});
