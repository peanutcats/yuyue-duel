'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');require('../js/char');require('../js/court3d-motion');require('../js/court3d-skill-info');
const baseTip=s=>!!s.tip;
const{loadGame}=require('./wechat-test-harness'),dt=Y.C.DT;
function ball(m){Object.assign(m.shuttle,{x:-4,y:2.3,z:-.7,live:true,held:false,vx:10,vy:7,vz:1.8,netHit:false,lastHitter:0,space3D:true});m.phase='rally';m.rePred();}
test('3D badminton flight pace preserves landing and prediction without slowing player movement',()=>{
 const m=new Y.Match3D();ball(m);const path=Y.simulate3D(m.shuttle,m.physEnv(),false),expected=m.realT(path.t);let end=0;m.inputs[1].strafe=.5;
 for(let i=0;i<120*8;i++){m.step(dt);end+=dt;if(m.phase==='point')break;}
 assert.ok(Math.abs(end-expected)<.03,`${end} vs ${expected}`);assert.ok(Math.abs(m.shuttle.x-path.landX)<.03);assert.ok(Math.abs(m.shuttle.z-path.landZ)<.03);assert.equal(m.shuttleScale(),Y.COURT3D.flightPace);assert.equal(m.maxSpeed(m.players[0]),Y.C.MOVE);
});
test('real-time prediction advances in physical time during 3D flight',()=>{
 const m=new Y.Match3D();ball(m);const initial=m.pred.t;
 for(let i=0;i<48;i++)m.step(dt);
 const remaining=m.pred.t-(m.time-m.pred.t0);assert.ok(Math.abs(remaining-(initial-.4*Y.COURT3D.flightPace))<.01);
 const fresh=Y.simulate3D(m.shuttle,m.physEnv(),false);assert.ok(Math.abs(fresh.t-remaining)<.02);
});
test('3D shuttle follows realistic feather aerodynamics: crisp launch, smooth drag turnover, gentle descent',()=>{
 const clearS={x:-5,y:2.1,z:-1,space3D:true},clearV=Y.solveShot3D(clearS,{x:5.6,z:1.2},'clear');
 const clearPath=Y.simulate3D({...clearS,...clearV,netHit:false},null,true);
 const v0=Math.hypot(clearV.vx,clearV.vy,clearV.vz)*Y.COURT3D.flightPace;
 const end=clearPath.pts[clearPath.pts.length-1],vEnd=Math.hypot(end.vx,end.vy,end.vz)*Y.COURT3D.flightPace;
 assert.ok(v0>=22&&v0<=36,`crisp clear launch: ${v0}`);
 assert.ok(clearPath.apex>=3.6&&clearPath.apex<=5.2,`readable clear apex: ${clearPath.apex}`);
 assert.ok(Math.abs(end.vy)*Y.COURT3D.flightPace<=6.8&&vEnd<v0*.35,`gentle parachute descent: vy=${end.vy*Y.COURT3D.flightPace}`);
 const dropS={x:-4.2,y:2.3,z:-1,space3D:true},dropV=Y.solveShot3D(dropS,{x:1.5,z:1.4},'drop');
 const dropPath=Y.simulate3D({...dropS,...dropV,netHit:false},null,true);
 const dv0=Math.hypot(dropV.vx,dropV.vy,dropV.vz),dEnd=dropPath.pts[dropPath.pts.length-1];
 assert.ok(Math.hypot(dEnd.vx,dEnd.vy,dEnd.vz)<dv0*.75,'drop decelerates smoothly instead of speeding up');
 const smashS={x:-3.5,y:3.0,z:-.8,space3D:true},smashV=Y.solveShot3D(smashS,{x:3.7,z:1.2},'smash');
 const smashPath=Y.simulate3D({...smashS,...smashV,netHit:false},null,true);
 const sv0=Math.hypot(smashV.vx,smashV.vy,smashV.vz),sEnd=smashPath.pts[smashPath.pts.length-1];
 assert.ok(sv0>=36&&Math.hypot(sEnd.vx,sEnd.vy,sEnd.vz)<sv0*.38,'smash bursts fast off strings and brakes aerodynamically');
});
test('short and midcourt attacks leave a reaction interval while preserving placement and faster finishes', () => {
  const flights = [
    ['smash',1.5,3.3,3,.37,.47],
    ['kill',1.2,2.2,2.65,.35,.50],
    ['smash',3.5,3,3.7,.46,.60],
    ['drop',4.2,2.3,1.45,.95,1.25],
    ['clear',5,2.1,5.6,1.45,1.80],
  ];
  for (const sign of [-1,1]) for (const [shot,from,height,to,min,max] of flights) {
    const m = new Y.Match3D(), ball = {x:-sign*from,y:height,z:-sign,space3D:true};
    Object.assign(ball,Y.solveShot3D(ball,{x:sign*to,z:sign},shot));
    const path = Y.simulate3D(ball);
    const receive = path.pts.find(pt => sign*pt.x >= to*.65 && pt.y <= 2.45);
    const seconds = m.realT(receive.t);
    assert.ok(!path.netHit && Math.hypot(path.landX-sign*to,path.landZ-sign) < .05);
    assert.ok(seconds >= min && seconds <= max, shot+' '+seconds);
  }
});
test('one early or late tap returns a close smash from either seat, only in the reachable lane', () => {
  for (const side of [0,1]) for (const [tap,inLane] of [[.10,true],[.50,true],[.25,false],[null,true]]) {
    const m = new Y.Match3D(), p = m.players[side], sign = p.side, s = m.shuttle;
    Object.assign(p,{x:sign*2.65,z:sign*(inLane ? .7 : -2)});
    Object.assign(s,{x:-sign*1.5,y:3.3,z:-sign,live:true,held:false,crossedNet:false,lastHitter:1-side});
    Object.assign(s,Y.solveShot3D(s,{x:sign*3,z:sign},'smash'));
    m.phase='rally'; m.rePred();
    let earlyCue=false;
    for (let frame=0; frame<120 && m.phase==='rally' && s.lastHitter!==side; frame++) {
      if (!s.crossedNet && Y.courtContactPrompt(m,p)) earlyCue=true;
      if (tap!==null && frame===Math.round(tap/dt)) m.inputs[side].presses.push({btn:'clear'});
      m.step(dt);
    }
    assert.equal(earlyCue,inLane);
    assert.equal(m.events.filter(e=>e.type==='hit' && e.p===side).length, Number(tap!==null && inLane));
  }
});
test('guest receives the authoritative flight rate, including slow skills and legacy snapshots', () => {
  const h=loadGame();
  try {
    const m=new Y.Match3D(); ball(m); m.slowT=1; m.slowFor=1;
    const snap=Y.snapshot(m,[],1);
    for (const legacy of [false,true]) {
      if (legacy) delete snap.d3.pace;
      const guest=new h.YY.GuestView(); guest.push(snap,1); guest.update(1.1);
      assert.ok(Math.abs(h.YY.courtFlightScale(guest)-(legacy?Y.COURT3D.flightPace:m.shuttleScale()))<.001);
    }
  } finally { h.app.destroy(); }
});
test('all ordinary strokes, on both ends, read final stick direction and neutral clears it',()=>{
 for(const side of[0,1])for(const btn of['clear','drop','smash']){
 const m=new Y.Match3D(),p=m.players[side];p.x=p.side*3;p.z=.4;p.y=.65;p.onGround=false;
 Object.assign(m.shuttle,{x:p.x+p.dir*.55,y:2.85,z:.4,live:true,held:false,lastHitter:1-side,crossedNet:true,netHit:false,vx:-p.dir*5,vy:-1,vz:0});m.phase='rally';m.inputs[side].strafe=-1;m.beginSwing(p,btn);m.inputs[side].strafe=1;
 const first=m.resolveShot(p,btn,1,false);assert.ok(first.vz>0);m.inputs[side].strafe=0;const straight=m.resolveShot(p,btn,1,false);assert.equal(straight.vz,0);m.inputs[side].strafe=-1;assert.ok(m.resolveShot(p,btn,1,false).vz<0);
 }
});
test('3D skill catalog covers every passive/active and switching never mutates 2D definitions',()=>{
 const before=JSON.stringify(Y.SKILLS);for(const c of Y.CHARS)for(const id of[c.passive,...c.acts]){const a=Y.skillDescription(id,'2d'),b=Y.skillDescription(id,'3d');assert.equal(a,Y.SKILLS[id]);assert.ok(b.prose.startsWith(b.desc)&&(baseTip(a)?b.tip:true),id);assert.ok(!/破解：|对手应对：/.test(b.prose));assert.equal(b.mode,'3d');}assert.equal(JSON.stringify(Y.SKILLS),before);
});
test('radial deadzone and saturated diagonals agree across native and shared inputs',()=>{
 for(const [x,y] of[[0,0],[.1,.05],[.5,.5],[4,-7]]){const a=Y.courtStick(x,y),h=loadGame();try{const r={ox:0,oy:0,hit:{r:1}};h.app.input.steerStick(r,{x,y:-y});assert.ok(Math.abs(a.x-r.dir)<1e-10);assert.ok(Math.abs(a.y-r.axisY)<1e-10);assert.ok(Math.hypot(a.x,a.y)<=1+1e-9);}finally{h.app.destroy();}}
});
test('skill directional rescue, mechanical tools and clone placement respond to the same stick',()=>{
 for(const i of[0,1]){
  const m=new Y.Match3D({skills:[Y.skillSet('dingding',['shensuo','youyou']),Y.skillSet('dingding',['shensuo','youyou'])]}),p=m.players[i];p.energy=100;m.phase='rally';m.shuttle.live=false;m.inputs[i].strafe=1;
  assert.ok(m.useSkill(p,0));const e=m.entOf('pole',i);e.L=2;m.poleHead(p,e);assert.ok(e.z>p.z+.5);assert.ok(Math.abs(e.x-p.x)<.4);
  const c=new Y.Match3D({skills:[Y.skillSet('lu'),null]}),q=c.players[0];q.energy=100;c.phase='rally';c.shuttle.live=false;c.inputs[0].strafe=-1;c.useSkill(q,0);assert.ok(c.entOf('clone',0).z<q.z);
 }
});
test('3D swing pose is finite, varied, continuous and racket head coincides with contact',()=>{
 const m=new Y.Match3D(),p=m.players[0];p.x=-3;p.z=0;m.phase='rally';Object.assign(m.shuttle,{x:-2.5,y:2.2,z:-.65,live:true,lastHitter:1,vx:-5,vy:-1,vz:0});
 const sampled=[];
 for(const style of Y.SWING_STYLES){let prev=null,max=0;for(let i=0;i<=36;i++){p.swing={t:i/120,dur:.3,style,btn:style==='smash'?'smash':'clear',contact:{x:-2.45,y:style==='lift'?.8:2.3,z:-.6,t:.11}};const pose=Y.courtPose3D(p,m,i/120);for(const key of['headR','W','E','K1','F1','hd'])assert.ok(pose[key].every(Number.isFinite),style+key);if(prev)max=Math.max(max,Math.hypot(...pose.headR.map((v,k)=>v-prev[k])));prev=pose.headR;if(i===6)sampled.push(pose.headR.join(','));}assert.ok(max<.65,style+' teleported '+max);}
 assert.ok(new Set(sampled).size>=4);
 p.swing={t:.11,dur:.3,style:'clear',contact:{x:-2.4,y:2.4,z:-.8,t:.11}};assert.deepEqual(Y.courtPose3D(p,m,.11).headR,[-2.4,2.4,-.8]);
});
test('native skill view switches and persists presentation mode without changing match configuration',()=>{
 const h=loadGame({width:844,height:390});
 try{
  const a=h.app;a.settings.courtMode='2d';a.show('team');a.ui.openSkillInfo('youyou');a.ui.draw();
  assert.equal(a.ui.info.mode,'2d');
  for(const [mode,cost,copy,obsolete] of [['3d',28,'飞轮截球','回线变速'],['2d',22,'回线变速','飞轮截球']]){
   h.click('skill-info-mode-'+mode);assert.equal(a.ui.info.mode,mode);assert.equal(a.settings.courtMode,'2d');
   h.texts.length=0;a.ui.draw();
   assert.ok(h.texts.some(t=>String(t).includes(copy)));assert.ok(!h.texts.some(t=>String(t).includes(obsolete)));
   assert.ok(h.texts.includes('主动技能 · '+cost+' 能量'));
  }
 }finally{h.app.destroy();}
});

test('a committed racket sweeps its prepared lane, and a laterally deflected cork can miss inside arm reach', () => {
  for (const player of [0,1]) for (const deflect of [false,true]) {
    const m=new Y.Match3D(),p=m.players[player],dt=Y.C.DT;
    Object.assign(p,{x:-3*p.dir,z:0});
    Object.assign(m.shuttle,{x:p.x+.53*p.dir,y:1.87,z:.43*p.dir,vx:0,vy:.4,vz:0,
      live:true,held:false,crossedNet:true,lastHitter:1-player});
    m.phase='rally';m.beginSwing(p,'clear');
    const sw=p.swing,plan=sw.strike3D;
    assert.ok(plan);
    sw.t=plan.t;
    const head=Y.courtRacketAt(p,plan,sw.t);
    const rig=Y.courtPose3D(p,m,0);
    assert.ok(Math.hypot(...head.map((v,i)=>v-rig.headR[i]))<1e-8);
    sw.t=0;
    if(deflect) m.shuttle.z=-.43*p.dir;
    assert.ok(m.ringError(p,m.shuttle)<m.reachFor(p));
    for(let i=0;i<30;i++)m.step(dt);
    assert.equal(m.events.filter(e=>e.type==='hit').length,deflect?0:1);
    if(!deflect){
      const e=m.events.find(e=>e.type==='hit');
      assert.ok(Math.abs(e.speed-Math.hypot(e.vx,e.vy,e.vz))<1e-8);
      assert.ok(Math.abs(e.displaySpeed-e.speed*m.shuttleScale())<1e-8);
      assert.deepEqual([sw.contact.x,sw.contact.y,sw.contact.z],[e.x,e.y,e.z]);
    }
  }
});

test('finite net catches a cork descending inside the tape slab and lets a shuttle outside the posts pass', () => {
  const s={space3D:true,x:-.009,y:Y.C.NET_H+Y.C.SHUTTLE_R+.018,z:.9,vx:2,vy:-6,vz:0};
  const outside={...s,z:Y.COURT3D.netWidth+.2};
  assert.equal(Y.stepShuttle(s,dt),'net');
  assert.equal(s.netHit,true);
  assert.equal(Y.stepShuttle(outside,dt),null);
  assert.ok(!outside.netHit);
});

test('a crosswind advects the entire 3D trajectory and gravity approaches feather terminal speed', () => {
  const base={space3D:true,x:-4,y:90,z:.3,vx:0,vy:0,vz:0,netHit:true};
  const still={...base},wind={...base,vz:2.4};
  for(let i=0;i<720;i++){Y.stepShuttle(still,dt);Y.stepShuttle(wind,dt,{windZ:2.4});}
  assert.ok(Math.abs(still.vy+Math.sqrt(Y.C.G/Y.COURT3D.drag))<.01);
  assert.ok(Math.abs(wind.y-still.y)<1e-8);
  assert.ok(Math.abs(wind.z-still.z-2.4*6)<1e-8);
});

test('both local swipe directions use the same screen axes as the movement stick', () => {
  const h=loadGame();try{
    const a=h.app;a.setCourtMode('3d');a.startLocal();
    for(let i=0;i<2;i++){
      const c=a.input.ctrls[i];
      for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
        c.touchDir=dx;c.touchY=dy;
        const press={startX:200,startY:150,hit:{player:i,aim:'court-shot'}};
        a.input.updateAim(press,{x:200+dx*65,y:150-dy*65});
        assert.ok(Math.abs(press.aim.x-c.strafe())<1e-8);
        assert.ok(Math.abs(press.aim.y-c.move())<1e-8);
      }
    }
  } finally { h.app.destroy(); }
});

test('a straight world-space segment stays straight in projection even above the HUD', () => {
  const h=loadGame();try{
    for(const mirror of [true,false])for(const camera of ['baseline','wide','sideline','sidelineWide']){
      const r=h.app.R;r.mirror=mirror;const view=new h.YY.CourtView3D(r);view.setCamera(camera);
      const a=view.project(-1,1,-1),b=view.project(0,4,0),c=view.project(1,7,1);
      const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      assert.ok(Math.abs(area)<1e-7,camera);
    }
  } finally { h.app.destroy(); }
});

test('a 3D guest retains the prepared swing and does not interpolate a lateral skill teleport', () => {
  const h=loadGame();try{
    const m=new Y.Match3D(),p=m.players[0];ball(m);
    m.shuttle.lastHitter=1;p.x=m.shuttle.x-.5;p.z=m.shuttle.z;m.beginSwing(p,'clear');
    const first=JSON.parse(JSON.stringify(Y.snapshot(m,[],10)));
    m.time+=.06;m.shuttle.ver++;m.shuttle.z+=2.1;
    const second=JSON.parse(JSON.stringify(Y.snapshot(m,[],10.06)));
    const view=new h.YY.GuestView();view.push(first,10);view.push(second,10.06);
    view.update(10.03+view.delay);
    assert.equal(view.shuttle.z,first.d3.s[0]);
    assert.deepEqual({...view.players[0].swing.strike3D},{...p.swing.strike3D});
    view.update(10.061+view.delay);
    assert.equal(view.shuttle.z,second.d3.s[0]);
  }finally{h.app.destroy();}
});

test('3D anticipation accepts one stroke change and late placement without buying time or a free smash',()=>{
 for(const seat of [0,1]){
  const m=new Y.Match3D(),p=m.players[seat];m.phase='rally';m.shuttle.live=false;
  m.handlePress(p,{btn:'clear'});const expires=p.shotQueue3D.until,afterClear=p.stamina;
  m.handlePress(p,{btn:'smash',strokeAim:{x:.75,y:-.3}});
  assert.equal(p.shotQueue3D.btn,'smash');assert.ok(p.stamina<afterClear);
  const afterSmash=p.stamina;
  m.handlePress(p,{btn:'smash',strokeAim:{x:-.6,y:.4}});m.handlePress(p,{btn:'drop'});
  assert.equal(p.stamina,afterSmash);assert.equal(p.shotQueue3D.until,expires);assert.equal(p.shotQueue3D.btn,'smash');
  assert.ok(p.shotQueue3D.strokeAim.x<-.5);
  assert.equal(p.onGround,true);
  m.resetPoint(false);assert.equal(p.shotQueue3D,null);
 }
});

test('the receiving cylinder, paid approach step and low return resolve through real input on both halves',()=>{
  function receive(seat,z,y,stamina=100){
    const m=new Y.Match3D({random:()=>.51}),p=m.players[seat];
    Object.assign(p,{x:p.side*3,z:0,stamina});m.phase='rally';
    Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,lastHitter:1-seat,
      x:p.x+p.dir*.2,y,z:p.dir*z,vx:-p.dir*.65,vy:.2,vz:-p.dir*.1,isServe:false});
    m.inputs[seat].presses.push({btn:'clear'});let maxTick=0,plan;
    for(let i=0;i<90&&m.phase==='rally'&&m.shuttle.lastHitter!==seat;i++){
      const x=p.x,z=p.z;m.step(Y.C.DT);plan=p.swing?.strike3D||plan;
      maxTick=Math.max(maxTick,Math.hypot(p.x-x,p.z-z));
    }
    return {m,p,plan,maxTick,hit:m.events.find(e=>e.type==='hit'&&e.p===seat)};
  }
  for(const seat of [0,1]){
    const ordinary=receive(seat,.35,1.6),low=receive(seat,.35,.65),far=receive(seat,1.65,.65);
    assert.ok(ordinary.hit&&low.hit&&far.hit);assert.ok(!ordinary.plan.step&&!low.plan.step);
    assert.equal(low.hit.shot,'lift');assert.equal(far.hit.shot,'lift');
    assert.ok(ordinary.hit.q>low.hit.q&&low.hit.q>far.hit.q);
    assert.ok(far.hit.speed<low.hit.speed);assert.ok(far.p.stamina<low.p.stamina);
    assert.ok(far.plan.step.length>.5&&far.plan.step.length<=.97);
    assert.ok(far.p.z*far.p.dir>.5&&far.maxTick<.13);
    assert.equal(receive(seat,2.6,1).hit,undefined);
    assert.equal(receive(seat,1.75,.65,4).hit,undefined);
    const guest=Y.snapshot(far.m,[]).d3.p[seat][6];assert.deepEqual(guest.step,far.plan.step);
  }
});

test('solo camera follow stays bounded and reversible, landing rings converge at striking height even with hints off',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY}=h;
  app.setCourtMode('3d');app.startAI('easy');const R=app.R,m=app.match,p=m.players[0];
  m.phase='rally';p.z=2.6;
  Object.assign(m.shuttle,{x:-.9,z:.6,y:4,live:true,held:false,crossedNet:true,lastHitter:1,vy:-2});
  m.pred={landX:-3,landZ:1.25};const o={labels:['你',null],landHint:null};
  R.draw(m,o,0);const V=R.court3D,bg=V.background,cam=V.camera;const marks=[],draw=V.ring;
  V.ring=function(g,x,z,r,color,...args){if(x===m.pred.landX&&z===m.pred.landZ)marks.push({r,color});return draw.call(this,g,x,z,r,color,...args);};
  R.draw(m,o,1/60);const high=marks.splice(0);
  assert.ok(V.panX<0&&V.panX>-2);const first=V.panX;
  for(let i=0;i<15;i++)R.draw(m,o,1/60);
  assert.ok(V.panX<first&&V.panX>=-16);assert.equal(V.background,bg);assert.equal(V.camera,cam);
  const q=V.project(-2,0,.8),back=V.groundAt(q.x,q.y);assert.ok(Math.hypot(back.x+2,back.z-.8)<1e-8);
  marks.length=0;m.shuttle.y=1.55;R.draw(m,o,0);assert.equal(high.length,3);assert.equal(marks.length,3);
  assert.ok(marks[1].r<high[1].r&&marks[1].color!==high[1].color);
  marks.length=0;m.pred.hidden=true;R.draw(m,o,0);assert.equal(marks.length,0);
  R.draw(m,{...o,sharedCourt:true},1/60);assert.equal(V.panX,0);
});

test('one smash tap times a high feed, takes a rushed one on the rise and leaves low or wide feeds grounded',()=>{
  for(const seat of [0,1])for(const scenario of ['apex','manual','rush','standing','wide']){
    const m=new Y.Match3D({random:()=>.51}),p=m.players[seat],s=m.shuttle;
    const rush=scenario==='rush',standing=scenario==='standing';
    p.x=p.side*4;p.z=0;m.phase='rally';
    Object.assign(s,{x:p.x+p.dir*(rush?.65:standing?.5:1.85),y:rush?3.1:standing?2.3:3.8,
      z:p.dir*(scenario==='wide'?2.4:.2),vx:-p.dir*(rush?2:standing?.7:4),vy:rush?-2:-.4,vz:0,
      live:true,held:false,crossedNet:true,lastHitter:1-seat});
    if(scenario==='manual')m.inputs[seat].presses.push({btn:'jump'});
    m.inputs[seat].presses.push({btn:'smash'});
    let impact,landing,old;
    for(let i=0;i<165;i++){
      m.step(dt);
      const f=Y.courtPose3D(p,m,m.time),c=p.swing?.contact;
      if(c&&!impact){
        const at=Y.courtPose3D({...p,swing:{...p.swing,t:c.t}},m,m.time);
        assert.deepEqual(at.headR,[c.x,c.y,c.z]);
        if(scenario==='apex'||scenario==='manual'){
          assert.ok(Math.hypot(...at.W.map((v,i)=>v-at.S1[i]))>.51,'elbow stayed folded at the high contact');
          assert.ok(Math.abs(Math.hypot(...at.W.map((v,i)=>v-at.headR[i]))-.42)<.012);
        }
        impact={vy:p.vy,rise:p.y};
      }
      if(p.motion.land===.2)landing=f;
      if(old&&scenario==='wide'){
        const travel=Math.hypot(...f.W2.map((v,i)=>v-old.W2[i]));
        assert.ok(travel<.13,'free hand snapped when the early input expired');
      }
      old=f;
    }
    const hits=m.events.filter(e=>e.type==='hit'),jumps=m.events.filter(e=>e.type==='jump');
    assert.equal(jumps.length,Number(!standing&&scenario!=='wide'));
    if(scenario==='wide'){assert.equal(hits.length,0);continue;}
    assert.equal(hits.length,1);
    if(standing){assert.equal(hits[0].shot,'halfsmash');continue;}
    assert.equal(hits[0].shot,'smash');
    if(rush){assert.ok(impact.vy>1.5&&hits[0].jumpPower3D<.5);}
    else{assert.ok(impact.rise>.85&&Math.abs(impact.vy)<.5&&hits[0].jumpPower3D>.8);}
    assert.ok(landing.F2[1]<.005&&landing.F1[1]>.055);
    assert.ok((landing.F1[0]-landing.F2[0])*p.dir>.35);
    assert.equal(p.scissorAt3D,null);
  }
});

test('a guest retains the exchanged feet after the racket recovers, and accepts an older snapshot',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  const m=new Y.Match3D(),p=m.players[1];m.time=2.6;m.phase='rally';
  Object.assign(p,{scissorAt3D:2.22,y:.24,vy:-3.3,onGround:false});
  const snap=Y.snapshot(m,[],8);
  for(const legacy of [false,true]){
    const sn=JSON.parse(JSON.stringify(snap));if(legacy)sn.d3.p[1].length=7;
    const guest=new h.YY.GuestView();guest.push(sn,8);guest.update(8.1);
    const remote=guest.players[1],f=h.YY.courtPose3D(remote,guest,guest.time);
    assert.equal(remote.scissorAt3D,legacy?null:2.22);
    assert.ok(f.F1.every(Number.isFinite));
    if(!legacy)assert.ok((f.F1[0]-f.F2[0])*remote.dir>.25);
  }
});
