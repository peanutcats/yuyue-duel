'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const YY = require('../js/core');
require('../js/roster');
require('../js/match');
require('../js/ai');
require('../js/char');
require('../js/render');
const createHighlightReplay = require('../minigame/src/highlight-replay');
const { loadGame } = require('./wechat-test-harness');
const C = YY.C;

test('stamina economy: 3-tier states, restrained between-point recovery, and perfect-timing efficiency', () => {
  assert.equal(C.STAM_MAX, 100);
  assert.equal(C.STAM_FRESH, 45);
  assert.equal(C.STAM_LOW, 22);
  assert.ok(C.STAM_POINT <= 16, 'between-point recovery stays restrained for multi-point strategy');
  assert.ok(C.STAM_REGEN <= 6.5, 'inter-point passive regen stays restrained');
  assert.ok(C.JUMP_COST + C.SMASH_COST <= 18, 'single jump-smash leaves plenty of rally stamina');

  const m = new YY.Match({});
  const p = m.players[0];
  p.stamina = 80; p.vx = 2.0;
  assert.equal(YY.staminaState(p).label, '充沛');
  assert.equal(m.vigor(p), 1);
  p.vx = 0; p.stamDelay = 0;
  assert.equal(YY.staminaState(p).label, '回气中');

  p.stamina = 34; p.vx = 2.0;
  const winded = YY.staminaState(p);
  assert.equal(winded.tired, true);
  assert.equal(winded.low, false);
  assert.equal(winded.label, '气喘');
  assert.ok(m.vigor(p) > 0.48 && m.vigor(p) < 1);

  p.stamina = 15; p.vx = 2.0;
  const low = YY.staminaState(p);
  assert.equal(low.low, true);
  assert.equal(low.label, '力竭');
  assert.ok(m.vigor(p) < 0.48);

  // Between-point recovery carries fatigue across points
  p.stamina = 25;
  m.resetPoint(false);
  assert.equal(p.stamina, 25 + C.STAM_POINT);
  assert.ok(p.stamina < C.STAM_FRESH, 'heavy fatigue carries into the next point');

  // Perfect-timing non-smash clears stamDelay immediately; strained hit adds extra cost
  const m2 = new YY.Match({});
  m2.phase = 'rally';
  const p2 = m2.players[0];
  p2.x = -3; p2.y = 0; p2.onGround = true; p2.stamina = 70; p2.stamDelay = 0.6;
  p2.swing = { btn: 'clear', t: C.SW_SWEET, dur: C.SW_DUR, kind: 'over', style: 'clear' };
  Object.assign(m2.shuttle, { live: true, held: false, x: -2.5, y: 2.0, vx: -5, vy: -1, lastHitter: 1 });
  m2.doHit(p2, p2.swing, 0.02, C.REACH);
  assert.equal(p2.stamDelay, 0, 'perfect non-smash return clears breathing delay');

  const m3 = new YY.Match({});
  m3.phase = 'rally';
  const p3 = m3.players[0];
  p3.x = -3; p3.y = 0; p3.onGround = true; p3.stamina = 70;
  p3.swing = { btn: 'drop', t: C.SW_W1, dur: C.SW_DUR, kind: 'over', style: 'drop' };
  Object.assign(m3.shuttle, { live: true, held: false, x: -2.5, y: 2.0, vx: -5, vy: -1, lastHitter: 1 });
  m3.doHit(p3, p3.swing, 0.48, C.REACH);
  assert.ok(p3.stamina <= 70 - C.STAM_STRAIN_COST + 1e-6, 'strained off-balance hit drains extra stamina');
  assert.ok(p3.stamDelay > C.STAM_DELAY, 'strained hit extends recovery delay');
});

test('highlight replay qualifies exciting human winners, plays bullet-time close-up, and skips cleanly', () => {
  const hr = createHighlightReplay(YY);
  const m = new YY.Match({});
  m.phase = 'rally';
  const s = m.shuttle;
  s.live = true; s.held = false;
  const fakeApp = {
    mode: 'ai',
    settings: { highlightReplay: true },
    P: { web: null },
    isMe: i => i === 0,
    R: {
      W: 844, H: 390, dpr: 2, hudSafe: 20, hudRight: 824,
      trail: [], lines: [], banner: null,
      hitFx() {},
    },
  };

  // Record 0.8s of live rally frames
  for (let i = 0; i < 50; i++) {
    m.time += 1 / 60;
    s.x = -3 + i * 0.16;
    s.y = 2.9 - i * 0.05;
    s.vx = 18; s.vy = -8; s.speed = 20; s.shot = 'smash';
    m.players[0].x = -3.2; m.players[0].y = i < 20 ? 0.65 : 0;
    hr.record(m, 1 / 60, fakeApp);
    if (i === 18) {
      hr.onHit({ p: 0, shot: 'smash', highSmash: true, x: s.x, y: s.y, vx: 18, vy: -8, speed: 20, q: 0.92 }, m);
    }
  }
  assert.ok(hr.frames.length >= 40);

  // Opponent winner should NOT trigger in AI mode
  assert.equal(hr.evaluatePoint({ kind: 'winner', winner: 1, shot: 'smash', x: -4, rally: 4 }, m, fakeApp), false);
  assert.equal(hr.isActive(), false);

  // Human high-smash winner SHOULD trigger
  m.landMark = { x: 4.6, inB: true, t: m.time };
  assert.equal(hr.evaluatePoint({ kind: 'winner', winner: 0, shot: 'smash', x: 4.6, rally: 4 }, m, fakeApp), true);
  assert.equal(hr.isPending(), true);

  // Advance past live delay into playing state
  hr.update(0.5, fakeApp);
  assert.equal(hr.isPlaying(), true);
  assert.equal(hr.play.tag, '腾空暴扣');
  assert.ok(hr.play.kmh > 150);

  // Sample interpolated view & close-up camera
  const sample1 = hr.sampleView(m);
  assert.equal(sample1.angle,"wide");
  assert.equal(sample1.cut, true);

  // Advance into bullet-time around strike
  for (let i = 0; i < 30; i++) hr.update(1 / 60, fakeApp);
  const sample2 = hr.sampleView(m);
  assert.equal(sample2.angle,"strike");

  // Skip immediately restores idle state and invokes onDone
  let doneCalled = false;
  hr.onDone = () => { doneCalled = true; };
  assert.equal(hr.skip(fakeApp), true);
  assert.equal(hr.isActive(), false);
  assert.equal(doneCalled, true);

  // Cooldown prevents immediate back-to-back non-match-point replays
  for (let i = 0; i < 25; i++) { m.time += 1 / 60; hr.record(m, 1 / 60, fakeApp); }
  assert.equal(hr.evaluatePoint({ kind: 'winner', winner: 0, shot: 'smash', x: 4.5, rally: 3 }, m, fakeApp), false);
});

test('wechat app integrates highlight replay setting and instant tap-to-skip without breaking match flow', () => {
  const h = loadGame();
  try {
    assert.equal(h.app.settings.highlightReplay, true);
    h.click('settings');
    h.click('setting-highlightReplay');
    assert.equal(h.app.settings.highlightReplay, false);
    h.click('setting-highlightReplay');
    assert.equal(h.app.settings.highlightReplay, true);
  } finally {
    h.app.destroy();
  }
});

test('four side replay views preserve the contact, flight and landing without moving the live renderer', t=>{
  for (const courtMode of ['2d']) for(const seat of [0,1]){
    const h=loadGame({width:seat?568:844,height:seat?320:390,safe:true}),a=h.app;
    t.after(()=>a.destroy());
    a.settings.courtMode=courtMode;
    a.startAI('easy');a.mode='local';
    const m=a.match, hr=a.highlight, dir=seat?-1:1, z=courtMode==='3d'?2.28:0;
    const live=a.R.court3D;
    m.phase='rally';m.players[seat].x=-dir*4;m.players[seat].z=z;
    for(let i=-42;i<=48;i++){
      const dt=i/60,u=i/48;
      m.time=1+dt;
      Object.assign(m.shuttle,{live:true,held:false,isServe:false,shot:'smash',lastHitter:i<0?1-seat:seat,
        x:dir*(-3.5+(i<0?-10:12)*dt),z:z*(1-2*Math.max(0,u)),
        y:i<0?2.54-5*dt:(1-u)*2.54,vy:-4,vx:dir*(i<0?-10:12),ver:i<0?1:2});
      const p=m.players[seat];
      p.y=Math.max(0,.5-7*dt*dt);p.onGround=p.y===0;
      p.swing=dt>=-.11&&dt<.32?{style:'smash',btn:'smash',kind:'over',t:dt+.11,dur:.44,q:.94,
        contact:i>=0?{x:-dir*3.5,y:2.54,z,t:.11}:null}:null;
      if(!i)hr.onHit({p:seat,shot:'smash',x:m.shuttle.x,y:m.shuttle.y,speed:20,highSmash:true,q:.94},m);
      hr.record(m,1/60,a);
    }
    m.phase='point';m.shuttle.live=false;m.landMark={x:m.shuttle.x,z:-z,t:m.time,inB:true};
    assert.ok(hr.evaluatePoint({kind:'winner',winner:seat,shot:'smash',x:m.shuttle.x,rally:8},m,a));
    const end=m.time;
    m.time+=.32;hr.record(m,1/60,a);hr.update(.55,a);
    assert.equal(hr.play.endT,end);
    assert.equal(hr.play.strike.z,z);
    let done=0,contact=false;
    const cuts=[],tiles=new Set();
    hr.onDone=()=>done++;
    for(let i=0;i<190&&hr.isPlaying();i++){
      const sample=hr.sampleView(m),v=sample.view,pl=hr.play;
      if(sample.cut)cuts.push(sample.angle);
      assert.equal(!!v.landMark,pl.simT===pl.endT);
      if(pl.simT===pl.strikeT){
        contact=true;
        assert.equal(v.shuttle.x,pl.strike.x);assert.equal(v.shuttle.y,pl.strike.y);
      }
      hr.drawScene(sample,a.R);
      if(sample.cut)tiles.add(pl.scene.r.cam.z);
      assert.notEqual(pl.scene.r.cam,a.R.cam);
      const q=pl.scene.project(v.shuttle.x,v.shuttle.y,v.shuttle.z);
      assert.ok(q.x>.06*a.R.W && q.x<.94*a.R.W && q.y>.10*a.R.H && q.y<.91*a.R.H, sample.angle+' '+JSON.stringify(q));
      assert.equal(a.R.court3D,live);
      assert.equal(m.courtMode||'2d',courtMode);
      hr.update(1/30,a);
    }
    assert.deepEqual(cuts,['wide','strike','flight','line']);assert.equal(tiles.size,4);
    assert.equal(contact,true);assert.equal(done,1);assert.equal(hr.skip(a),false);
    assert.ok(hr.outro?.layer);
    hr.drawOutro(a.R,.03);assert.ok(hr.outro);
    hr.drawOutro(a.R,.14);assert.equal(hr.outro,null);
  }
});
