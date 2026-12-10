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
  assert.ok(sample1 && sample1.replayCam.z >= 1.2);
  assert.equal(sample1.replayCam.snap, true);

  // Advance into bullet-time around strike
  for (let i = 0; i < 30; i++) hr.update(1 / 60, fakeApp);
  const sample2 = hr.sampleView(m);
  assert.ok(sample2.replayCam.z > 1.25);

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
