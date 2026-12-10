'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { YY: Y } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');

function randomWith(random, fn) {
  const saved = Math.random; Math.random = random;
  try { return fn(); } finally { Math.random = saved; }
}
const steady = fn => randomWith(() => .25, fn); // 高质量对照不额外引入随机误差。
function seeded(fn) {
  let seed = 17;
  return randomWith(() => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return (seed+.5)/4294967296; }, fn);
}
function setup({ side=0, distance=3.5, height=3.1, air=true, half=6.7, power=1, env } = {}) {
  const m = new Y.Match({ env }), p = m.players[side];
  m.phase='rally'; p.x=p.side*distance; p.y=air?Math.max(.2,height-2.1):0; p.onGround=!air; p.st.power=power;
  m.players[1-side].x=-p.side*4.8; m.sk.half[1-side]=half;
  Object.assign(m.shuttle,{x:p.side*distance,y:height,live:true,held:false,lastHitter:1-side,crossedNet:true});
  return {m,p};
}
function shot({m,p}, aim, q=1, extra) {
  p.swing={aim:aim?{x:0,y:aim}:0};
  const s=m.resolveShot(p,'smash',q,false,extra);
  const path=Y.simulate(m.shuttle.x,m.shuttle.y,s.vx,s.vy,6,false,false,m.physEnv());
  return {...s,path,depth:p.dir*path.landX,speed:Math.hypot(s.vx,s.vy)};
}

test('2D near attacks clear the real net from front, middle and rear contacts on both sides',()=>steady(()=>{
  let cases=0;
  for(const side of[0,1])for(const distance of[.7,1.5,2.5,3.5,4.8,6])for(const height of[1.9,2.2,2.5,3.1,3.8])for(const air of[false,true]){
    const state=setup({side,distance,height,air}),tap=shot(state,0),near=shot(state,-1),far=shot(state,1);
    const tag=JSON.stringify({side,distance,height,air,type:near.type});
    assert.equal(near.type,tap.type,tag); assert.equal(near.path.netHit,false,tag); assert.equal(far.path.netHit,false,tag);
    assert.ok(near.depth>.2&&near.depth<Y.C.HALF,tag); assert.ok(near.path.netY>=Y.C.NET_CLEAR+.04,tag);
    assert.ok(near.depth<=tap.depth+.025&&far.depth>=tap.depth-.025,tag);
    cases++;
  }
  assert.equal(cases,120);
}));

test('ordinary timing/placement error cannot overwrite manual attack clearance, while strained hits retain risk',()=>seeded(()=>{
  for(const q of[.4,.6,.85,1])for(const side of[0,1])for(const distance of[.7,2.5,4.8,6])for(const height of[1.9,2.5,3.1,3.8])for(const aim of[-1,-.5,.5,1]){
    const s=shot(setup({side,distance,height}),aim,q);
    assert.equal(s.path.netHit,false,JSON.stringify({q,side,distance,height,aim}));
    assert.ok(Number.isFinite(s.vx+s.vy)&&s.speed>0);
  }
  let faults=0;
  for(let i=0;i<20;i++)faults+=Number(shot(setup({distance:4.8,height:2.5}),-1,.1).path.netHit);
  assert.ok(faults>0,'poor timing still matters; this is not unconditional flight correction');
}));

test('shorter swipes have a continuous reachable range; higher contact permits a closer downward attack',()=>steady(()=>{
  for(const side of[0,1]){
    const state=setup({side,distance:3.5,height:3.1});
    const shots=[-1,-.7,-.35,0,.35,.7,1].map(aim=>shot(state,aim));
    shots.forEach((s,i)=>{ assert.equal(s.path.netHit,false);if(i)assert.ok(s.depth>=shots[i-1].depth-.025); });
    assert.ok(shots.at(-1).depth-shots[0].depth>1);
    assert.ok(shots[0].speed<shots[3].speed&&shots[0].speed>shots[3].speed*.75);
    const low=shot(setup({side,distance:2.5,height:2.5}),-1),high=shot(setup({side,distance:2.5,height:3.8}),-1);
    assert.ok(high.depth<low.depth-.5); assert.ok(high.vy<0); assert.equal(high.type,'smash');
  }
}));

test('placement remains legal with adapted wind, stronger gear and a shortened opposing half',()=>steady(()=>{
  for(const side of[0,1])for(const half of[3.5,4.8,6.7])for(const power of[.76,1,1.45])for(const env of[null,{drag:.066,wind:1.6,adapt:1},{drag:.1,wind:-1.6,adapt:1}])for(const distance of[.7,2.5,4.8,6])for(const height of[1.9,2.5,3.1,3.8]){
    const s=shot(setup({side,half,power,env,distance,height}),-1);
    assert.equal(s.path.netHit,false,JSON.stringify({side,half,power,env,distance,height,type:s.type}));
    assert.ok(s.depth>0&&s.depth<=half+.05,JSON.stringify({half,depth:s.depth}));
  }
}));

test('placement leaves device returns and 3D stick shots unchanged and does not remove low-contact or skill hazards',()=>steady(()=>{
  const state=setup();assert.deepEqual(shot(state,-1,1,{device:true}),shot(state,0,1,{device:true}));
  const m=new Y.Match3D(),p=m.players[0];m.phase='rally';p.x=-3.5;p.y=1;p.onGround=false;Object.assign(m.shuttle,{x:-3,y:3.1,z:0});
  p.swing={aim:{x:0,y:-1}};const near=m.resolveShot(p,'smash',1,false);
  p.swing={aim:{x:0,y:1}};assert.deepEqual(m.resolveShot(p,'smash',1,false),near);
  const low=setup({height:1.3,air:false});assert.equal(shot(low,-1).type,'lift');
  const tired=setup();tired.p.stamina=0;assert.equal(shot(tired,-1).type,'drive');
  const hazard=setup();hazard.m.sk.netUp=1;assert.ok(shot(hazard,-1).path.netHit,'raised net still affects the actual flight');
}));

test('native downward smash gesture resolves through contact, normal recovery and an actual legal landing',()=>steady(()=>{
  const h=loadGame();try{
    const a=h.app;a.settings.shotControl='swipe';a.startQuick();a.ais=[];
    const m=a.match,p=m.players[0],b=a.ui.controls.find(b=>b.action==='smash');
    m.phase='rally';m.hitstop=0;p.x=-3.4;p.y=1.1;p.onGround=false;p.stamina=100;p.swing=null;
    Object.assign(m.shuttle,{x:-2.6,y:3,live:true,held:false,crossedNet:true,lastHitter:1,vx:-12,vy:0,speed:12,shot:'clear'});
    h.touch('Start',[[91,b.x,b.y]]);h.touch('Move',[[91,b.x,b.y+64]]);h.touch('End',[[91,b.x,b.y+64]]);
    const pr=a.input.ctrls[0].drain();assert.equal(pr.length,1);assert.ok(pr[0].aim.y<-.9);m.handlePress(p,pr[0]);p.swing.t=.1;
    m.step(h.YY.C.DT);assert.equal(m.shuttle.lastHitter,0);assert.equal(m.shuttle.shot,'smash');assert.ok(p.stamina<100);assert.ok(p.swing.dur>=h.YY.C.SW_SMASH_DUR*p.st.handling*.95);
    for(let i=0;i<800&&m.phase==='rally';i++)m.step(h.YY.C.DT);
    assert.equal(m.shuttle.netHit,false);assert.equal(m.phase,'point');assert.ok(m.shuttle.x>0&&m.shuttle.x<=h.YY.C.HALF+.05);
  }finally{h.app.destroy();}
}));
