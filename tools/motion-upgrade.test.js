'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const YY = require('../js/core');
require('../js/roster'); require('../js/match'); require('../js/char'); require('../js/venues'); require('../js/render');
global.window = globalThis; global.location = { search: '' }; require('../js/net');
const C = YY.C;
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const joints = ['H','K1','K2','F1','F2','S','S2','E','W','E2','W2','hd'];
function player(style, t=0, dur=C.SW_DUR) {
  const p = new YY.Match({}).players[0];
  p.swing = {t,dur,style,kind:YY.MOTION_CLIPS[style].family==='over'?'over':'under',btn:'clear'};
  return p;
}

test('all 15 stroke rigs have finite joints, continuous weight transfer and independent forearm/racket motion', () => {
  assert.equal(YY.SWING_STYLES.length,15);
  for(const style of YY.SWING_STYLES) for(const dur of [.23,.3,.44,.65]) {
    const p=player(style,0,dur);let prev;
    for(let i=0;i<=300;i++) {
      p.swing.t=dur*i/300;const pose=YY.charPose(p,0,{});
      for(const key of joints) {
        assert.ok(pose[key].every(Number.isFinite),`${style} ${key}`);
        if(prev)assert.ok(dist(pose[key],prev[key])<.13,`${style} ${key} snaps at ${p.swing.t}`);
      }
      assert.ok(Math.abs(dist(pose.S,pose.E)-.29)<1e-7);
      assert.ok(Math.abs(dist(pose.E,pose.W)-.27)<1e-7);
      prev=pose;
    }
    const end=YY.charPose(p,0,{});p.swing=null;const ready=YY.charPose(p,0,{});
    for(const key of joints)assert.ok(dist(end[key],ready[key])<.015,`${style} ends outside ready pose: ${key}`);
  }
  const p=player('clear',.07), f=YY.motionFrame(p);
  assert.ok(f.hipYaw>f.chestYaw,'hips start opening before shoulders');
  assert.ok(f.arm[2]>f.arm[1]&&f.arm[1]>f.arm[0],'racket lags forearm, forearm lags elbow');
  assert.ok(f.chestYaw<-.4,'preparation visibly side-on');
});

test('jump smash scissors exchange legs; lunge plants front foot and lowers hips', () => {
  const p=player('smash',.045,.44);Object.assign(p,{y:.65,vy:1,onGround:false,motion:{speed:0,accel:0,air:.2,land:0,split:0}});
  const back=YY.charPose(p,0,{});p.swing.t=.19;const through=YY.charPose(p,0,{});
  assert.ok(back.F1[0]<back.F2[0]);assert.ok(through.F1[0]>through.F2[0]);
  const q=player('net',.11), lunge=YY.charPose(q,0,{});q.swing=null;const ready=YY.charPose(q,0,{});
  assert.equal(lunge.F1[1],0);assert.ok(lunge.F1[0]>ready.F1[0]+.3);assert.ok(lunge.H[1]<ready.H[1]-.1);
});

test('fatigue lengthens recovery without turning drives and net shots into overhead smashes', () => {
  for(const style of ['drive','net','block','lift']) {
    const p=player(style,.08,.62), pose=YY.charPose(p,0,{});
    assert.equal(pose.smash,false);assert.equal(pose.style,style);
  }
});

test('side-view support shoes stay planted walking, sprinting and retreating on either half',()=>{
  for(const seat of [0,1])for(const direction of [.22,1,-.45,-1]){
    const m=new YY.Match(),p=m.players[seat];m.phase='rally';m.shuttle.live=false;
    p.x=p.side*(direction>0?6.7:.5);m.inputs[seat].move=direction;
    let previous,planted=0,slide=0;
    for(let i=0;i<110;i++){
      m.step(C.DT);
      const f=YY.charPose(p,m.time),feet=[f.F1,f.F2].map(([x,y])=>[p.x+p.dir*x,y]);
      if(i>48&&Math.abs(p.vx)>.5)for(let j=0;j<2;j++){
        if(feet[j][1]<.001&&previous[j][1]<.001){slide+=Math.abs(feet[j][0]-previous[j][0]);planted+=C.DT;}
      }
      previous=feet;
    }
    assert.ok(planted>.25&&slide/planted<.09,'planted speed '+slide/planted);
  }
});

test('early and apex jump smashes keep the exchanged legs through recovery and landing, locally and on a guest',()=>{
  for(const seat of [0,1])for(const height of [3.72,4.1]){
    const m=new YY.Match({random:()=>.52}),p=m.players[seat];m.phase='rally';p.x=p.side*4;
    Object.assign(m.shuttle,{x:p.x+p.dir*(height<4?1.25:1.75),y:height,vx:-p.dir*2.7,vy:-.2,lastHitter:1-seat,live:true,held:false,crossedNet:true});
    m.inputs[seat].presses.push({btn:'jump'});
    let recovery,landing,previous;
    for(let i=0;i<156;i++){
      if(i===39)m.inputs[seat].presses.push({btn:'smash'});
      m.step(C.DT);const f=YY.charPose(p,m.time);
      if(previous&&p.swing?.contact)for(const key of ['F1','F2'])
        assert.ok(dist(f[key],previous[key])<.20,'scissors snap on '+key);
      if(p.motion.scissor===1&&!p.onGround&&!p.swing&&!recovery){
        recovery=f;const snap=YY.snapshot(m,[]);snap.nt=m.time;
        const guest=new YY.GuestView();guest.push(snap,m.time);guest.update(m.time+.2);
        const remote=guest.players[seat],pose=YY.charPose(remote,m.time);
        assert.equal(remote.motion.scissor,1);assert.ok(pose.F1[0]>pose.F2[0]);
      }
      if(p.motion.land===.2)landing=f;
      previous=f;
    }
    assert.equal(m.events.filter(e=>e.type==='hit'&&e.shot==='smash').length,1);
    assert.ok(recovery.F1[0]-recovery.F2[0]>.4);
    assert.ok(landing.F1[1]>.07&&landing.F2[1]<.005);
    assert.equal(p.motion.scissor,undefined);
  }
});

test('actual contact stays exact on both sides; racket leaves the contact smoothly without a sticky hold', () => {
  for(const side of [-1,1])for(const style of YY.SWING_STYLES) {
    const p=player(style,.11,style==='smash'?.44:.3);p.side=side;p.dir=-side;p.x=side*3;
    const target=style==='lift'?[.45,.6]:[.52,1.97];
    p.swing.contact={x:p.x+p.dir*target[0],y:target[1],t:.11};
    const pose=YY.charPose(p,0,{});assert.ok(dist(YY.racketHead(pose),target)<1e-8);
    p.swing.t=.14;const next=YY.racketHead(YY.charPose(p,0,{}));
    assert.ok(dist(next,target)>.005,'follow-through should already move at 30ms');
  }
});

test('rally remains live through ordinary hits; only heavy hits have at most two physics ticks of impact pause', () => {
  for(const shot of ['clear','drop','lift','drive','net','block','smash','halfsmash','kill']) {
    const m=new YY.Match({}),p=m.players[0];m.phase='rally';
    Object.assign(m.shuttle,{x:p.x+.6,y:2.2,live:true,held:false,lastHitter:1});
    p.swing={t:.11,dur:.3,btn:'clear',kind:'over'};
    m.resolveShot=()=>({type:shot,vx:9,vy:3});m.doHit(p,p.swing,.02,C.REACH);
    assert.ok(m.hitstop<=2*C.DT);if(!['smash','halfsmash','kill'].includes(shot))assert.equal(m.hitstop,0);
    const before=m.time;m.inputs[1].move=1;
    for(let i=0;i<4;i++)m.step(C.DT);
    assert.ok(m.time>before&&m.players[1].vx<0);
  }
});

test('one jump buffered just before landing executes once; mid-air spam and restricted skills cannot double jump', () => {
  const m=new YY.Match({}),p=m.players[0];m.phase='rally';m.shuttle.live=false;
  Object.assign(p,{y:.1,vy:-3,onGround:false});m.handlePress(p,{btn:'jump'});
  assert.ok(p.jumpBuffer>0);
  for(let i=0;i<35;i++)m.step(C.DT);
  assert.equal(m.events.filter(e=>e.type==='jump').length,1);assert.ok(p.y>.1);
  m.handlePress(p,{btn:'jump'});assert.equal(p.jumpBuffer,0);
  const blocked=new YY.Match({}),b=blocked.players[0];blocked.phase='rally';b.land=.05;
  blocked.handlePress(b,{btn:'jump'});b.buff.cradle=1;
  for(let i=0;i<30;i++)blocked.step(C.DT);
  assert.equal(blocked.events.filter(e=>e.type==='jump').length,0);
});

test('queued shots still respect a skill lock that starts during recovery', () => {
  const m=new YY.Match({}),p=m.players[0];m.phase='rally';m.shuttle.live=false;
  p.swing={t:.28,dur:.3,btn:'clear',kind:'over'};m.handlePress(p,{btn:'drop'});p.buff.dive=.5;
  for(let i=0;i<12;i++)m.step(C.DT);
  assert.equal(p.swing,null);assert.equal(m.events.filter(e=>e.type==='swing').length,0);
});

test('render interpolation is read-only, tracks fractional ticks and snaps at hits, net collisions and resets', () => {
  const r=Object.create(YY.Renderer.prototype),m=new YY.Match({});m.phase='rally';m.shuttle.held=false;m.shuttle.live=true;
  m.shuttle.x=-2;m.shuttle.y=3;m.shuttle.vx=4;m.shuttle.vy=1;m.inputs[0].move=1;
  r.capture(m);m.step(C.DT);const truth=JSON.stringify(m.players),x=m.players[0].x;
  const a=r.interpolate(m,.2),b=r.interpolate(m,.8);
  assert.ok(a.players[0].x<b.players[0].x&&b.players[0].x<x);assert.equal(JSON.stringify(m.players),truth);
  assert.equal(r.interpolate(m,1).players[0].x,x);
  m.hitCount++;assert.equal(r.interpolate(m,.5),m);m.hitCount--;
  m.shuttle.netHit=true;assert.equal(r.interpolate(m,.5).shuttle,m.shuttle);
  m.phase='point';assert.equal(r.interpolate(m,.5),m);
});

test('motion state survives snapshot interpolation and older snapshots fall back cleanly', () => {
  const m=new YY.Match({});m.time=1;m.players[0].motion={speed:2,accel:.3,air:0,land:.1,split:.1};
  const a=YY.snapshot(m,[]);a.nt=1;m.time=1.02;m.players[0].motion={speed:2.04,accel:.32,air:0,land:.08,split:.08};
  const b=YY.snapshot(m,[]);b.nt=1.02;const v=new YY.GuestView();v.push(a,1);v.push(b,1.02);v.clockOff=0;v.update(1.01+v.delay);
  assert.ok(Math.abs(v.players[0].motion.speed-2.02)<1e-6);
  for(const sn of [a,b])for(const p of sn.p)p.length=10;
  v.update(1.04+v.delay);assert.equal(v.players[0].motion,null);assert.ok(YY.charPose(v.players[0],0,{}).H.every(Number.isFinite));
});

test('late contact and shot downgrades blend body mechanics instead of snapping the torso', () => {
  for(const [initial,actual] of [['smash','drive'],['clear','lift'],['drop','net'],['smash','smash']]) {
    const p=player(initial,.18,.3),before=YY.charPose(p,0,{});
    p.swing={...p.swing,fromStyle:initial,fromDur:.3,style:actual,dur:actual==='smash'?.44:.3,contact:{x:p.x+.7,y:1.7,t:.18}};
    const after=YY.charPose(p,0,{});
    for(const key of ['H','S','S2','K1','K2','F1','F2','hd'])assert.ok(dist(before[key],after[key])<1e-8,initial+' → '+actual+' '+key);
  }
});

test('30, 60 and 120 Hz display clocks preserve the same movement and jump simulation', () => {
  const {loadGame}=require('./wechat-test-harness'),results=[];
  for(const hz of [30,60,120]) {
    const h=loadGame();h.app.startAI('easy');h.app.ais=[];h.app.match.phase='idle';h.app.match.shuttle.live=false;h.app.match.shuttle.held=false;
    const m=h.app.match;m.inputs[0].move=1;h.app.ctrlFor=[null,null];m.inputs[0].presses.push({btn:'jump'});
    h.frames(hz,1000/hz);results.push({...m.players[0]});h.app.destroy();
  }
  for(const p of results) {
    assert.ok(Math.abs(p.x-results[0].x)<.045);assert.ok(Math.abs(p.y-results[0].y)<.04);
    assert.ok(p.motion.land>=0&&p.motion.land<=.2);assert.ok(Number.isFinite(p.motion.speed));
  }
});

test('airborne strokes blend into and out of the raised ready stance without popping arms or feet', () => {
  for(const style of YY.SWING_STYLES)for(const endpoint of [0,.44]) {
    const p=player(style,endpoint,.44);Object.assign(p,{onGround:false,y:.6,vy:0,motion:{speed:0,accel:0,air:.2,land:0,split:0}});
    const stroke=YY.charPose(p,0,{});p.swing=null;const ready=YY.charPose(p,0,{});
    for(const joint of joints)assert.ok(dist(stroke[joint],ready[joint])<1e-8,`${style} ${endpoint} ${joint}`);
  }
});

test('online prediction advances a finite simulation clock without mutating authoritative motion or history', () => {
  const {loadGame}=require('./wechat-test-harness'),h=loadGame(),Y=h.YY,m=new Y.Match({});m.phase='rally';
  const Prediction=require('../minigame/src/prediction')(Y,{serverTime:()=>10.12,rtt:.04}),prediction=new Prediction(0);
  const sn={nt:10,ht:5,ph:'rally',sv:1,st:0,sg:0,hs:0,im:[0,0],ack:[0,0],pp:m.players,s:[1,3,-2,1]};
  const original=JSON.stringify(sn),view={players:[{},{}]};prediction.snapshot(sn);prediction.input({seq:1,move:1,presses:[]});prediction.apply(view,1/60);
  const hist=view.players[0].hist;assert.ok(hist.length>0);assert.ok(hist.every(p=>Number.isFinite(p.t)&&p.t>=5&&p.t<5.25));
  assert.ok(hist.every((p,i)=>!i||p.t>hist[i-1].t));assert.equal(JSON.stringify(sn),original);h.app.destroy();
});
