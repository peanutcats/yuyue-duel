'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { YY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const C = YY.C;

function game(charA, actsA, charB = 'lingfeng', actsB) {
  const m = new YY.Match({ skills: [YY.skillSet(charA, actsA), YY.skillSet(charB, actsB)] });
  m.phase = 'rally';
  m.shuttle.live = false;
  m.players.forEach(p => { p.energy = 100; p.stamina = 80; p.x = p.side * 2.8; p.y = 0; p.onGround = true; });
  return m;
}
function cast(m, idx, id, aim) {
  const p = m.players[idx];
  p.skillCd = 0;
  return m.useSkill(p, p.kit.act.indexOf(id), aim != null ? { aim } : undefined);
}
function run(m, sec) {
  for (let i = 0; i < Math.ceil(sec / C.DT); i++) m.step(C.DT);
}
function feedTo(m, p, extra = {}) {
  Object.assign(m.shuttle, {
    x: p.x + p.dir * 0.55, y: 1.8, vx: -p.dir * 8, vy: -1,
    live: true, held: false, netHit: false, crossedNet: true,
    lastHitter: 1 - p.idx, selfToss: -1, ctl: null, shot: 'clear', speed: 8.1, ...extra,
  });
  m.rePred();
}

test('1. Lingfeng tafeng works on ground, cancels yuyue prone, and synergizes with gale & fengkou', () => {
  const m = game('lingfeng', ['yuyue', 'tafeng']);
  const p = m.players[0], o = m.players[1];
  // Activation raises running speed while the player keeps control of takeoff.
  assert.ok(cast(m, 0, 'tafeng'));
  assert.equal(p.onGround,true);assert.equal(p.vy,0);assert.equal(p.buff.jifeng,10);assert.equal(m.mods(p).move,1.25);

  // Dive + prone cancelled by tafeng + gale synergy refunds 5 energy & extends gale
  p.onGround = true; p.y = 0; p.vy = 0; p.buff.jifeng = 0; p.energy = 100;
  assert.ok(cast(m, 0, 'yuyue'));
  const gale = m.entOf('gale', 0);
  assert.ok(gale);
  gale.t = 2.0;
  p.buff.prone = 0.8; p.buff.dive = 0; p.cnt.diving = 0;
  const eBefore = p.energy;
  assert.ok(cast(m, 0, 'tafeng'));
  assert.equal(p.buff.prone, 0, 'tafeng cancels prone');
  assert.equal(p.onGround, false);
  assert.ok(gale.t > 3.5, 'gale duration extended');
  assert.equal(p.energy, eBefore - 20 + 5, 'gale synergy refunds 5 energy');
  assert.equal(p.buff.jifeng,10);

  // Fengkou synergy refreshes used wind tunnel & refunds 6 energy
  const m2 = game('lingfeng', ['fengkou', 'tafeng']);
  const p2 = m2.players[0];
  assert.ok(cast(m2, 0, 'fengkou', { x: 0.2, y: 0 }));
  const w = m2.entOf('wind', 0);
  w.used = 1; w.t = 3; p2.x = w.x; p2.energy = 80;
  assert.ok(cast(m2, 0, 'tafeng'));
  assert.equal(w.used, 0, 'wind tunnel refreshed');
  assert.ok(w.t >= 5);
  assert.equal(p2.energy, 80 - 20 + 6);
});

test('2. Canglan tongyin (涌浪推潮) absorbs droplets, lifts incoming ball, boosts outgoing ball, and soaks grounded opponent', () => {
  const m = game('canglan', ['chaolai', 'tongyin']);
  const p = m.players[0], o = m.players[1];
  p.x = -3.2; p.stamina = 40; p.energy = 100; o.x = 2.2; o.onGround = true;
  assert.ok(cast(m, 0, 'chaolai'));
  const pool = m.entOf('pool', 0);
  pool.t = 4.0;
  m.addEnt('drop', 0, -2.5, 0, 99);
  assert.ok(cast(m, 0, 'tongyin'));
  const surge = m.entOf('surge', 0);
  assert.ok(surge);
  assert.equal(surge.power, 1, 'draws power from active pool');
  assert.ok(pool.t >= 6.4, 'extends pool duration');
  assert.ok(p.buff.tideSave > 3);

  // Incoming low ball in front of surge
  feedTo(m, p, { x: -1.5, y: 0.9, vx: -4, vy: -1.5 });
  const energyAfterCast = p.energy;
  run(m, 0.4);
  assert.equal(m.entsOf('drop', 0).length, 0, 'droplet absorbed');
  assert.ok(p.stamina > 55, 'stamina restored from droplet + lift');
  assert.ok(p.energy >= energyAfterCast + 3, 'energy restored from droplet');
  assert.equal(m.shuttle.puddle, 1, 'lifted ball gets puddle mark for huichao synergy');
  assert.ok(m.shuttle.vy > 1.5, 'incoming ball lifted up');

  // Continue wave into opponent half-court to soak grounded opponent
  m.shuttle.live = false;
  run(m, 0.8);
  assert.ok(o.buff.soaked > 1.5, 'grounded opponent gets soaked');

  // Jumping opponent dodges wave
  const m2 = game('canglan', ['tongyin', 'huichao']);
  const p2 = m2.players[0], o2 = m2.players[1];
  p2.x = -1.0; o2.x = 1.5; o2.onGround = false; o2.y = 0.9; o2.vy = 2;
  assert.ok(cast(m2, 0, 'tongyin'));
  run(m2, 0.5);
  assert.equal(o2.buff.soaked || 0, 0, 'jumping opponent avoids wave');
});

test('a grounded defender rides the crest until they jump, with independent lanes and bounded push time', () => {
  for(const mode of ['2d','3d'])for(const seat of [0,1]){
    const kits=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];kits[seat]=YY.skillSet('canglan',['tongyin','chaolai']);
    const trial=(jump,offLane=false,shield=false)=>{
      const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat],o=m.players[1-seat];
      m.phase='rally';m.shuttle.live=false;p.x=p.side*.9;p.energy=100;o.x=o.side*1.6;o.z=offLane?2:0;p.z=0;
      let blocked=0;if(shield)m.consumeMarketShield=()=>{blocked++;return true;};
      assert.ok(m.useSkill(p,0));const e=m.entOf('surge',seat);
      for(let i=0;i<90&&!e.oppHit;i++)m.step(C.DT);
      if(offLane||shield){assert.equal(o.x,o.side*1.6);assert.equal(blocked,shield?1:0);return;}
      assert.equal(e.oppHit,1);const before=o.x;
      for(let i=0;i<8;i++)m.step(C.DT);
      assert.ok((o.x-before)*o.side>.40);
      const at=o.x;if(jump)m.inputs[o.idx].presses.push({btn:'jump'});
      for(let i=0;i<18;i++)m.step(C.DT);
      if(jump){assert.ok(!o.onGround);assert.ok(Math.abs(o.x-at)<.01);}
      else{assert.ok((o.x-at)*o.side>1);for(let i=0;i<80;i++)m.step(C.DT);assert.ok(e.pushLeft<.001);assert.ok(o.side*o.x<=m.halfOf(o.idx)+.6);}
    };
    trial(true);trial(false);trial(false,false,true);if(mode==='3d')trial(false,true);
  }
});

test('3. Laochen yueqiu arms mid-flight, intercepts high & low balls up to 2 hits, and ignores opposite half', () => {
  // Bug fix: cast AFTER opponent has already launched a ball into our half-court
  const m = game('laochen', ['yueqiu', 'yati']);
  const p = m.players[0], o = m.players[1];
  p.x = -1.2; o.x = 3.5;
  Object.assign(m.shuttle, { x: 2.5, y: 2.2, live: true, held: false, ctl: null });
  const [vx,vy] = m.launchFrom(2.5, 2.2, o.dir, 44, 4.7, .25);
  Object.assign(m.shuttle,{vx,vy}); m.afterHit(o, {type:'clear',vx,vy}, 0.9, {});
  // Now cast yueqiu for back-court AFTER the shot is already in flight!
  assert.ok(cast(m, 0, 'yueqiu', -1));
  const ap = m.entOf('appoint', 0);
  assert.ok(ap.armed, 'mid-flight cast immediately arms for incoming back-court ball');
  assert.equal(ap.n, 2);
  m.events.length = 0;
  const eBefore = p.energy;
  run(m, Math.max(0,m.pred.t-.5));assert.equal(ap.n,2);assert.ok(cast(m,0,'yueqiu'));
  run(m, .6);
  assert.equal(m.events.filter(e => e.type === 'hit' && e.skill === 'yueqiu').length, 1, 'intercepted first ball');
  assert.equal(ap.n, 1, 'still has 1 charge left');
  assert.ok(p.energy >= eBefore + 3, 'refunded +3 energy');

  // Second ball: low drop into front court when front appointment is cast
  const m2 = game('laochen', ['yueqiu', 'yati']);
  const p2 = m2.players[0], o2 = m2.players[1];
  p2.x = -5.0; o2.x = 2.0;
  assert.ok(cast(m2, 0, 'yueqiu', 1)); // front court
  Object.assign(m2.shuttle, { x: 1.8, y: 1.9, live: true, held: false, ctl: null });
  // Aim inside the reserved front zone. Random shot scatter can legitimately miss it.
  const [shortX,shortY] = m2.launchFrom(1.8, 1.9, o2.dir, 14, 1.5, .12);
  Object.assign(m2.shuttle,{vx:shortX,vy:shortY}); m2.afterHit(o2, {type:'drop',vx:shortX,vy:shortY}, 0.9, {});
  m2.events.length = 0;
  run(m2, Math.max(0,m2.pred.t-.36));assert.ok(cast(m2,0,'yueqiu'));run(m2,.5);
  assert.equal(m2.events.filter(e => e.type === 'hit' && e.skill === 'yueqiu').length, 1, 'front appointment intercepts low drop');
});

test('4. Laochen yati grants 3 charges with habit zone, feeds counter ball with speed/stamina payoff', () => {
  const m = game('laochen', ['yati', 'yueqiu']);
  const p = m.players[0], o = m.players[1];
  p.cnt.habit = 1; // habit zone established
  assert.ok(cast(m, 0, 'yati', 0));
  const rep = m.entOf('replace', 0);
  assert.equal(rep.n, 3, 'habit zone increases replace charges to 3');
  rep.age = 0.25;
  feedTo(m, o, { x: o.x + o.dir * 0.5, y: 2.4, lastHitter: 0 });
  const shot = { type: 'smash', vx: -18, vy: -3 };
  const ctx = {};
  p.energy = 40;
  assert.ok(m.replaceShot(o, shot, ctx));
  assert.equal(shot.type, 'lift');
  assert.equal(p.energy, 50, 'intercepting attack shot grants +10 energy');
  assert.ok(o.slow >= 0.25, 'opponent slightly slowed on attack rewrite');
  m.afterHit(o, shot, 0.8, ctx);
  assert.equal(m.shuttle.replacedBy, 0, 'ball marked for counterattack');

  // Laochen counters the replaced ball
  p.stamina = 50;
  feedTo(m, p, { y: 2.3, lastHitter: 1, replacedBy: 0 });
  const counterCtx = {};
  const q = m.skHitQ(p, 0.5, counterCtx);
  assert.ok(q >= 0.92 && counterCtx.replacedCounter === 1);
  const cShot = { type: 'drive', vx: 12, vy: 2 };
  m.skShot(p, cShot, counterCtx);
  assert.ok(cShot.vx > 13, 'counterattack speed boosted');
  assert.equal(p.stamina, 62, 'counterattack restores +12 stamina');
});

test('5. Guoge 4 progressive equipment traits (jet shoes, power suit, rocket racket, rocket jetpack)', () => {
  const m = game('guoge', ['ganggan', 'qiquan']);
  const p = m.players[0];

  // Tier 3 (600-899): Jet Running Shoes — reversal skips turn stamina cost + jetBurst
  m.marketGain(p, 150); // 650 -> tier 3
  assert.equal(p.market.tier, 3);
  assert.equal(YY.MARKET_TIERS[3].name, '喷射跑鞋');
  p.stamina = 70; p.runSgn = 1; p.peakV = 4.0; p.vx = -2.0; p.onGround = true;
  m.runCost(p, C.DT);
  assert.ok(p.stamina > 69.9, 'jet shoes skip reversal stamina cost');
  assert.ok(p.buff.jetBurst > 0.4, 'jet shoes trigger jetBurst');
  assert.ok(m.entOf('jetStep', 0));

  // Tier 4 (900-1199): Power Suit — shield blocks knockback/soaked & restores +10 stamina
  m.marketGain(p, 300); // 950 -> tier 4
  assert.equal(p.market.tier, 4);
  assert.equal(YY.MARKET_TIERS[4].name, '动力战衣');
  assert.equal(p.cnt.gearEx.shield, 1, 'entering tier 4 activates suit shield');
  p.stamina = 60;
  assert.equal(m.consumeMarketShield(p, '击退'), true);
  assert.equal(p.cnt.gearEx.shield, 0);
  assert.equal(p.stamina, 70);
  assert.ok(m.entOf('suitShield', 0));

  // Tier 5 (1200-1599): Rocket Racket — charges on returns and fires boosted shot
  m.marketGain(p, 300); // 1250 -> tier 5
  assert.equal(p.market.tier, 5);
  assert.equal(YY.MARKET_TIERS[5].name, '火箭球拍');
  m.practicePassive(p, { type: 'clear' }, 0.9, {}); // +2 charge
  m.practicePassive(p, { type: 'clear' }, 0.7, {}); // +1 charge -> ready!
  assert.ok(p.buff.rocketReady > 0);
  const rkShot = { type: 'smash', vx: 20, vy: -4 }, rkCtx = {};
  m.skShot(p, rkShot, rkCtx);
  assert.equal(p.buff.rocketReady, 0, 'rocketReady consumed');
  Object.assign(m.shuttle, {vx:rkShot.vx,vy:rkShot.vy});
  m.afterHit(p,rkShot,.9,rkCtx);
  assert.equal(m.shuttle.rocket,'thrust');
  assert.equal(m.shuttle.vx*m.shuttleScale(),24.8,'rocket advances the legal smash path 24% faster');
  assert.equal(rkCtx.gust, 1, 'rocket strike knocks opponent back');

  // Tier 6 (1600+): Rocket Jetpack — midair second jump + jetHover + faster 2-charge rocket
  m.marketGain(p, 400); // 1650 -> tier 6
  assert.equal(p.market.tier, 6);
  assert.equal(YY.MARKET_TIERS[6].name, '火箭喷射器');
  p.onGround = false; p.y = 0.8; p.vy = -1;
  m.handlePress(p, { btn: 'jump' });
  assert.equal(p.cnt.rocketAirJ, 1);
  assert.ok(p.vy > 3, 'jetpack second air jump boosts upward');
  assert.ok(p.buff.jetHover > 0.3, 'jetpack grants brief hover');
  assert.ok(m.entOf('jetBoost', 0));

  // Verify rendering all tiers produces finite coordinates without error
  const h = loadGame();
  try {
    for (const coins of [500, 650, 950, 1250, 1650]) {
      const look = h.app.ui.marketLook(coins);
      h.app.ui.figure(look, 200, 300, 180);
    }
  } finally { h.app.destroy(); }
});

test('6. Pupil costs, dixia directional pop, chuanmen steal variety, huanzuo wider box & dodge refund', () => {
  assert.equal(YY.SKILLS.dixia.cost, 20);
  assert.equal(YY.SKILLS.chuanmen.cost, 26);
  assert.equal(YY.SKILLS.huanzuo.cost, 22);

  // Dixia directional pop: back = short low pop, forward = darting deep pop
  const m = game('pupil', ['dixia', 'huanzuo']);
  const p = m.players[0], o = m.players[1];
  p.x = -1.6;
  assert.ok(cast(m, 0, 'dixia'));
  feedTo(m, p, { y: 2.15 }); // triggers above old 1.9m limit!
  m.afterHit(p, { type: 'drop', vx: 7, vy: 4 }, 0.9, {});
  assert.equal(m.shuttle.ctl.k, 'schoolRoll');
  m.inputs[0].move = 1; // forward = darting deep pop
  assert.ok(cast(m, 0, 'dixia'));
  assert.equal(m.shuttle.ctl.popMode, 1);
  run(m, 0.5);
  assert.equal(m.shuttle.ctl, null);
  assert.ok(Math.abs(m.shuttle.vx) > 2.5, 'forward pop darts deep');

  // Huanzuo dodge refunds +6 energy; hit applies seatDaze while keeping noSwing=0
  p.energy = 50;
  assert.ok(cast(m, 0, 'huanzuo'));
  assert.equal(p.cnt.school.seat.half, 0.95);
  o.onGround = false; o.y = 0.8; o.vy = 2; // dodge by jumping
  run(m, 0.65);
  assert.equal(p.energy, 50 - 22 + 6, 'dodged huanzuo refunds 6 energy');

  // Chuanmen usable from 2.8m away, buffs speed/reach, smash steal executes kill + restores energy/stamina
  const m2 = game('pupil', ['chuanmen', 'dixia']);
  const p2 = m2.players[0], o2 = m2.players[1];
  p2.x = -2.8; p2.energy = 60; p2.stamina = 50; m2.hitCount = 2;
  assert.ok(cast(m2, 0, 'chuanmen'), 'chuanmen works at 2.8m from net');
  run(m2, 0.25);
  assert.equal(p2.cnt.school.visit.phase, 'visit');
  assert.ok(m2.mods(p2).move > 1.1 && m2.mods(p2).reach > 1.1, 'visit buffs speed & reach');
  m2.hitCount++;
  feedTo(m2, p2, { x: p2.x + 0.5, y: 1.9, lastHitter: 1, crossedNet: false });
  p2.swing = { btn: 'smash', t: 0.1, dur: 0.35 };
  const sShot = { type: 'smash', vx: 10, vy: 2 }, sCtx = {};
  m2.skShot(p2, sShot, sCtx);
  assert.equal(sShot.type, 'kill', 'smash steal executes kill');
  m2.afterHit(p2, sShot, 0.92, sCtx);
  assert.ok(p2.energy >= 60 - 24 + 5, 'steal refunds +5 energy');
  assert.ok(p2.stamina >= 60, 'steal restores +10 stamina');
});
