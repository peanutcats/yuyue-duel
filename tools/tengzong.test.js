'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const Y = require('./shared-game');

function makeMatch(mode, acts = ['feisuo', 'caiqiu'], seat = 0) {
  const kits = [Y.skillSet('lingfeng'), Y.skillSet('lingfeng')];
  kits[seat] = Y.skillSet('tengzong', acts);
  const m = Y.createMatch({ courtMode: mode, skills: kits });
  const p = m.players[seat];
  m.phase = 'rally';
  Object.assign(p, { x: p.side * 3.8, y: 0, z: 0, vx: 0, vy: 0, onGround: true, energy: 100, stamina: 80 });
  return { m, p, o: m.players[1 - seat] };
}

function advance(m, seconds, dt = Y.C.DT) {
  for (let i = 0; i < Math.ceil(seconds / dt); i++) m.step(dt);
}

function returnAt(m, p, at, ctx = {}) {
  const shot = { type: 'drive', vx: p.dir * 12, vy: 3, vz: 0 };
  Object.assign(m.shuttle, {
    x: at.x, y: at.y, z: at.z || 0, vx: shot.vx, vy: shot.vy, vz: 0,
    live: true, held: false, ctl: null, netHit: false, crossedNet: true, lastHitter: 1 - p.idx, selfToss: -1,
  });
  m.afterHit(p, shot, .8, ctx);
  m.skShuttle(null, null);
}

test('Tengzong is a 350-marks purchasable hero with complete circus kit and painted assets', t => {
  const storage = new Map(), h = loadGame({ storage });
  t.after(() => h.app.destroy());
  const { YY: U } = h;
  const c = U.char('tengzong');
  assert.equal(U.charName('tengzong'), '滕总');
  assert.equal(U.CHAR_PRICES.tengzong, 350);
  assert.equal(c.passive, 'hecai');
  assert.deepEqual([...c.acts], ['feisuo', 'caiqiu', 'huoquan']);
  assert.equal(U.Profile.has('char', 'tengzong'), false);

  U.Profile.d.tournament.progress.marks = 349;
  assert.equal(U.Profile.buyChar('tengzong').reason, 'insufficient_marks');

  U.Profile.d.tournament.progress.marks = 350;
  const res = U.Profile.buyChar('tengzong');
  assert.equal(res.ok, true);
  assert.equal(res.price, 350);
  assert.equal(res.marks, 0);
  assert.equal(U.Profile.has('char', 'tengzong'), true);
  assert.ok(U.Profile.choose('char', 'tengzong'));
  assert.equal(U.CharacterSprites.info('tengzong').name, '滕总');
  assert.equal(U.CharacterArt.figures[U.charName(c.id)].detail, 'circus');
  assert.equal(U.skillDescription('feisuo', '3d').aim, 'vector');
  for (const mode of ['2d', '3d']) assert.match(U.skillDescription('huoquan', mode).prose, /滕总/);
  U.Profile.setKit(c.id, ['caiqiu', 'huoquan']);
  h.app.show('team');
  h.texts.length = 0;
  h.app.ui.draw();
  assert.ok(h.texts.includes('滕总'));
  const reopened = loadGame({ storage });
  t.after(() => reopened.app.destroy());
  const profile = reopened.YY.Profile;
  assert.equal(profile.has('char', c.id), true);
  assert.equal(profile.sel.char, c.id);
  assert.deepEqual([...profile.kit(c.id)], ['caiqiu', 'huoquan']);
  assert.equal(profile.d.tournament.progress.marks, 0);
});

test('WeChat 3D drag sends both axes to the trapeze and the gallery demonstrates a real return', t => {
  const h = loadGame();
  t.after(() => h.app.destroy());
  const { app, YY: U } = h;
  app.show('team');
  app.trySkill('feisuo', '3d');
  app.practice.feed();
  h.frames(1);
  const b = app.ui.controls.find(b => b.skillId === 'feisuo');
  h.touch('Start', [[1, b.x, b.y]]);
  h.touch('Move', [[1, b.x - 43, b.y + 25]]);
  h.frames(2);
  h.touch('End', [[1, b.x - 43, b.y + 25]]);
  h.frames(2);
  const tr = app.match.players[0].cnt.circus.trapeze;
  assert.ok(tr.tx < tr.sx && tr.tz < tr.sz);
  for (const mode of ['2d', '3d']) {
    const r = new U.SkillReplay('feisuo', mode);
    while (!r.ended && r.time < 10) r.step();
    assert.ok(r.result && r.proc('hecai'));
    assert.ok(r.last('hit', e => e.p === 0 && !e.device && e.shot === 'smash'));
  }
});

for (const mode of ['2d', '3d']) for (const seat of [0, 1]) {
  test(`${mode} seat ${seat}: trapeze swing, directional flip and sweet-spot hover`, () => {
    const { m, p } = makeMatch(mode, ['feisuo', 'huoquan'], seat);
    const startX = p.x;
    const aim = mode === '3d' ? { x: .2, y: .9 } : { x: .9, y: .2 };
    const preview = Y.skillPreview(m, p, 'feisuo', Y.skillVector('feisuo', aim));
    assert.ok(m.useSkill(p, 0, { aim }));
    assert.ok(p.cnt.circus.trapeze);
    assert.equal(p.cnt.circus.trapeze.tx, preview.mark.x);
    assert.equal(p.cnt.circus.trapeze.tz, preview.mark.z);
    for (let step = 0; step < Math.round(.45 / Y.C.DT); step++) {
      m.step(Y.C.DT);
      assert.ok(p.vy > 0 && p.vy < 6, 'the rising arc should never alternate upward and downward velocity');
    }
    assert.ok(p.y > .6, 'trapeze lifts Tengzong along an aerial arc');
    assert.ok(Math.abs(p.x - startX) > .4, 'trapeze swings across the court');
    if (mode === '3d') assert.ok(p.z > .1);

    const energyBeforeFlip = p.energy;
    assert.ok(Y.skillRecastReady(m, p, 'feisuo'));
    assert.ok(m.useSkill(p, 0, { aim: { x: 1, y: 0 } }));
    assert.equal(p.cnt.circus.trapeze, null);
    if (mode === '3d') {
      assert.equal(Math.abs(p.vx), 0, 'a sideways flip must not force a forward lunge');
      assert.ok(p.vz > 0);
    }
    assert.ok(p.cnt.circus.hover > 0, 'sweet-spot release grants brief hover');
    assert.equal(p.energy, energyBeforeFlip + Y.circusRules.trapeze.sweetEnergy);
  });

  test(`${mode} seat ${seat}: circus globe ride speed/jump boost and kick self-toss`, () => {
    const { m, p } = makeMatch(mode, ['caiqiu', 'feisuo'], seat);
    const baseMove = m.mods(p).move;
    assert.ok(m.useSkill(p, 0));
    const globe = m.entOf('circusGlobe', seat);
    assert.ok(globe);
    p.x = globe.x; p.z = globe.z || 0;
    advance(m, .05);
    assert.equal(p.cnt.circus.riding, globe.id);
    assert.ok(m.mods(p).move > baseMove * 1.2, 'riding globe boosts movement speed');
    assert.ok(p.y > .45, 'riding globe elevates player');

    // Vault jump off the globe
    m.handlePress(p, { btn: 'jump' });
    assert.equal(p.onGround, false);
    assert.equal(p.cnt.circus.riding, 0);
    assert.ok(p.vy > Y.C.JUMP_V * 1.1, 'vaulting off globe grants higher jump');

    // Kick the globe to toss a low incoming shuttle
    p.onGround = true; p.y = 0; p.vy = 0; p.skillCd = 0;
    Object.assign(m.shuttle, {
      x: globe.x + p.dir * 1.0, y: 1.05, z: globe.z || 0,
      vx: -p.dir * 3.5, vy: -1.2, vz: 0, speed: 3.7,
      live: true, held: false, ctl: null, netHit: false, crossedNet: true, lastHitter: 1 - seat, selfToss: -1,
    });
    m.rePred();
    assert.ok(m.useSkill(p, 0, { aim: { x: 1, y: 0 } }));
    advance(m, .25);
    assert.equal(m.shuttle.selfToss, seat);
    assert.equal(m.shuttle.tossSkill, 'caiqiu');
    assert.ok(m.shuttle.vy > 2, 'globe pops the low shuttle upward for manual follow-up');
    assert.equal(m.shuttle.assistSetup, seat);
    assert.equal(m.rally, 0, 'a setup is not a return');
    assert.equal(p.cnt.circus.encore, 0);
    Object.assign(m.shuttle, { vx: p.dir * 12, vy: 6, vz: 0 });
    m.afterHit(p, { type: 'clear', vx: p.dir * 12, vy: 6, vz: 0 }, .8, {});
    assert.equal(m.rally, 1);
    assert.equal(m.shuttle.tossSkill, null);
    assert.equal(p.cnt.circus.encore, 0, 'the manual follow-up still has to cross');
    advance(m, .58);
    assert.ok(m.shuttle.crossedNet);
    assert.equal(p.cnt.circus.encore, 1);
    assert.equal(p.cnt.circus.rewards, 1);
    m.dropEnt(globe);
    advance(m, .025);
    assert.equal(p.cnt.circus.riding, 0);
    m.time += 3;
    returnAt(m, p, { x: p.x, y: 2 });
    m.shuttle.crossedNet = true;
    m.skShuttle(null, null);
    assert.equal(p.cnt.circus.rewards, 1, 'later shots cannot reuse the follow-up');
  });

  test(`${mode} seat ${seat}: fire hoop boosts player dash, ignites shuttle, and moves twice for free`, () => {
    const { m, p, o } = makeMatch(mode, ['huoquan', 'feisuo'], seat);
    assert.ok(m.useSkill(p, 0));
    const hoop = m.entOf('circusHoop', seat);
    assert.ok(hoop && hoop.n === (mode==='3d'?4:3) && hoop.moves === 2);
    hoop.age = .3;

    // Free reposition twice
    p.skillCd = 0;
    assert.ok(Y.skillRecastReady(m, p, 'huoquan'));
    assert.ok(m.useSkill(p, 0, { aim: { x: .5, y: .2 } }));
    assert.equal(hoop.moves, 1);
    assert.ok(Y.skillRecastReady(m, p, 'huoquan'));
    advance(m, .25);
    p.skillCd = 0;
    assert.ok(m.useSkill(p, 0, { aim: { x: .4, y: .1 } }));
    assert.equal(hoop.moves, 0);
    assert.equal(Y.skillRecastReady(m, p, 'huoquan'), false);
    advance(m, .25);

    // Player dashes through hoop -> sprint + stamina + flameBlade + encore
    p.stamina = 60;
    p.x = hoop.x; p.y = Math.max(0, hoop.y - 1.0); p.z = hoop.z || 0;
    advance(m, .05);
    assert.ok(p.cnt.circus.dash > 0);
    assert.ok(p.cnt.circus.flameBlade > 0);
    assert.equal(m.mods(p).swing, Y.circusRules.hoop.dashSwing);
    assert.ok(Object.values(m.mods(p)).every(Number.isFinite));
    assert.ok(p.stamina > 60);
    assert.equal(hoop.n, hoop.max-1);
    assert.ok(p.cnt.circus.encore >= 1);

    // Outgoing shuttle flies through hoop (clear flameBlade first to verify physical hoop pass-through)
    p.cnt.circus.flameBlade = 0;
    returnAt(m, p, hoop);
    assert.ok(m.shuttle.circusFlame);
    assert.equal(Y.returnPace(m.shuttle), Y.circusRules.hoop.ballBoost);
    assert.equal(hoop.n, hoop.max-2);
    assert.equal(p.cnt.circus.rewards, 0);
    advance(m, .52);
    assert.ok(m.shuttle.crossedNet);
    assert.equal(p.cnt.circus.encore, 2, 'acrobatics and a flaming shot count once for the same return');
    assert.equal(p.cnt.circus.rewards, 1);

    // Opponent manual return suffers flame recoil, stamina drain & scorch slow
    const oStamBefore = o.stamina;
    m.afterHit(o, { type: 'clear', vx: o.dir * 8, vy: 6 }, .8, {});
    assert.equal(oStamBefore - o.stamina, mode==='3d'?12:10);
    assert.ok(o.cnt.circusScorch > 0);
    assert.ok(m.mods(o).move < 1);
    assert.equal(m.shuttle.fire, false);
    assert.equal(Y.returnPace(m.shuttle), 1);
  });

  test(`${mode} seat ${seat}: standing still, services, devices and failed shots cannot farm applause`, () => {
    const { m, p } = makeMatch(mode, ['huoquan', 'caiqiu'], seat);
    assert.ok(m.useSkill(p, 0));
    const hoop = m.entOf('circusHoop', seat);
    p.x = hoop.x;
    advance(m, 3);
    const st = p.cnt.circus;
    assert.equal(hoop.n, hoop.max-1);
    assert.equal(st.encore, 1);
    assert.equal(m.mods(p).swing, 1);
    p.x -= p.dir * 1.4;
    advance(m, .05);
    p.x = hoop.x;
    advance(m, .05);
    assert.equal(hoop.n, hoop.max-2);
    assert.equal(st.encore, 2);
    st.flameBlade = 0;
    for (const ctx of [{ serve: true }, { device: true }, { ownSide: true }]) {
      returnAt(m, p, hoop, ctx);
      assert.equal(hoop.n, hoop.max-2);
      assert.ok(!m.shuttle.circusFlame);
    }
    returnAt(m, p, hoop);
    assert.ok(m.shuttle.circusFlame);
    m.shuttle.netHit = true;
    m.skStep(Y.C.DT);
    assert.equal(st.encore, 2);
    assert.equal(st.rewards, 0);
    assert.equal(m.shuttle.fire, false);
  });

  test(`${mode} seat ${seat}: retained devices pause between points and work after the next serve`, () => {
    const { m, p } = makeMatch(mode, ['caiqiu', 'huoquan'], seat);
    assert.ok(m.useSkill(p, 0));
    advance(m, .2);
    assert.ok(m.useSkill(p, 1));
    advance(m, .25);
    const g = m.entOf('circusGlobe', seat), h = m.entOf('circusHoop', seat);
    assert.ok(m.useSkill(p, 0, { aim: mode === '3d' ? { x: 0, y: 1 } : { x: 1, y: 0 } }));
    if(mode==='2d'){assert.equal(p.y,Y.circusRules.globe.rideLift);advance(m,.09);assert.equal(p.cnt.circus.riding,0);}
    else assert.equal(p.y,0);
    const before = [g.x, g.z, g.kickCd, g.tossing, g.t, g.kicks, h.t, h.n];
    m.resetPoint(false);
    advance(m, .5);
    assert.deepEqual([g.x, g.z, g.kickCd, g.tossing, g.t, g.kicks, h.t, h.n], before);
    assert.equal(p.cnt.circus.encore, 0);
    assert.equal(Y.skillState(m, p, 'huoquan').canAct, false);
    assert.equal(Y.skillRecastReady(m, p, 'huoquan'), false);
    m.phase = 'rally';
    p.x = h.x; p.z = h.z;
    advance(m, .03);
    assert.equal(h.n, h.max-1);
    assert.equal(p.cnt.circus.encore, 1);
    advance(m, 1.55);
    p.x = g.x; p.z = g.z;
    advance(m, .03);
    assert.equal(p.cnt.circus.riding, g.id);
    assert.ok(g.burning > 0, 'rolling globe through retained hoop ignites after rally resumes');
    assert.equal(g.kicks, Y.circusRules.globe.kicks);
  });

  test(`${mode} seat ${seat}: a distant globe can be recalled and cannot toss a rising shot`, () => {
    const { m, p } = makeMatch(mode, ['caiqiu', 'huoquan'], seat);
    assert.ok(m.useSkill(p, 0));
    advance(m, .2);
    const g = m.entOf('circusGlobe', seat);
    assert.ok(m.useSkill(p, 0));
    Object.assign(m.shuttle, {
      x: g.x, y: .8, z: g.z, live: true, held: false, lastHitter: 1 - seat,
      crossedNet: true, netHit: false, selfToss: -1, vx: -p.dir, vy: 1, vz: 0,
    });
    m.skShuttle(null, null);
    assert.equal(m.shuttle.selfToss, -1);
    m.shuttle.live = false;
    advance(m, .61);
    p.x = p.side * 6.2;
    assert.ok(Math.abs(p.x - g.x) > 4);
    assert.ok(m.useSkill(p, 0, { aim: mode === '3d' ? { x: 0, y: -1 } : { x: -1, y: 0 } }));
    advance(m, .8);
    assert.equal(p.cnt.circus.riding, g.id);
    assert.equal(g.kicks, 1);
  });

  test(`${mode} seat ${seat}: finale survives device hits & skill casts and powers the next manual return`, () => {
    const { m, p } = makeMatch(mode, ['caiqiu', 'huoquan'], seat);
    assert.ok(m.useSkill(p, 0));
    advance(m, .2);
    const st = p.cnt.circus;
    for (let i = 0; i < 3; i++) {
      returnAt(m, p, { x: p.x, y: 2 });
      m.shuttle.crossedNet = true;
      m.skShuttle(null, null);
    }
    assert.equal(st.finale, Y.circusRules.encore.finaleDur);
    // Casting an active skill during Finale must NOT waste Finale!
    p.skillCd = 0;
    assert.ok(m.useSkill(p, 1));
    assert.ok(st.finale > 0, 'casting an active skill preserves Finale for the manual finisher');
    returnAt(m, p, { x: p.x, y: 2 }, { device: true });
    assert.equal(st.encore, 3);
    Object.assign(m.shuttle, { x: p.x + p.dir * .5, y: 1.15, z: 0, vx: -p.dir * 10, vy: -1,
      vz: 0, speed: 10, lastHitter: 1 - seat, crossedNet: true, shot: 'smash' });
    const sw = p.swing = { btn: 'clear', style: 'clear', t: Y.C.SW_SWEET, dur: .45 };
    if (mode === '3d') sw.strike3D = { receive: true, step: { length: .2 } };
    p.energy = 20;
    m.doHit(p, sw, .45, m.reachFor(p));
    assert.ok(sw.q >= .95);
    assert.equal(sw.dur, .45 * .72);
    assert.equal(st.encore, 0);
    assert.equal(st.finale, 0);
    assert.equal(Y.returnPace(m.shuttle), Y.circusRules.encore.finalePace);
    assert.equal(p.energy, 20 + Y.C.ENERGY_RETURN + Y.C.ENERGY_PERFECT + Y.circusRules.encore.refund);
  });

  test(`${mode} seat ${seat}: all 3 circus skill synergies (feisuo+caiqiu, feisuo+huoquan, caiqiu+huoquan) trigger reliably`, () => {
    // 1. feisuo + caiqiu: 借球起索 (free globe kick + energy refund + encore) & 飞索落球 (+1 kick + encore)
    {
      const { m, p } = makeMatch(mode, ['caiqiu', 'feisuo'], seat);
      assert.ok(m.useSkill(p, 0));
      const g = m.entOf('circusGlobe', seat);
      p.x = g.x; p.z = g.z;
      advance(m, .05);
      assert.equal(p.cnt.circus.riding, g.id);
      p.skillCd = 0; p.energy = 50;
      assert.ok(m.useSkill(p, 1, { aim: mode === '3d' ? { x: 0, y: .7 } : { x: .7, y: 0 } }));
      assert.equal(g.kicks, Y.circusRules.globe.kicks, '借球起索 does not spend a kick charge');
      assert.ok(g.tossing > 1.0, 'globe rolls forward armed to toss');
      assert.equal(p.energy, 50 - Y.SKILLS.feisuo.cost + Y.circusRules.trapeze.globeRefund);
      assert.ok(p.cnt.circus.encore >= 2, 'chain + 借球起索 grants encore');
      // Now test 飞索落球: release trapeze and land on stationary globe
      p.cnt.circus.trapeze = null; p.cnt.circus.airFromTrapeze = true;
      g.tossing = 0; g.kicks = 1;
      p.x = g.x; p.z = g.z; p.y = .6; p.vy = -1; p.onGround = false;
      advance(m, .05);
      assert.equal(p.cnt.circus.riding, g.id);
      assert.equal(g.kicks, 2, '飞索落球 restores 1 kick charge');
    }

    // 2. feisuo + huoquan: 烈焰飞人 (free hoop pass-through + extended hover + flameBlade -> next shot ignited)
    {
      const { m, p } = makeMatch(mode, ['huoquan', 'feisuo'], seat);
      assert.ok(m.useSkill(p, 0));
      const h = m.entOf('circusHoop', seat);
      h.age = .3;
      p.skillCd = 0;
      assert.ok(m.useSkill(p, 1, { aim: mode === '3d' ? { x: 0, y: .9 } : { x: .9, y: 0 } }));
      advance(m, .55);
      assert.equal(h.n, h.max, '烈焰飞人 does not consume hoop charge');
      assert.ok(p.cnt.circus.flameBlade > 0, '烈焰飞人 ignites flameBlade');
      assert.ok(p.cnt.circus.hover > 0, '烈焰飞人 grants aerial hover');
      // Next manual hit anywhere ignites into a flaming shot automatically!
      returnAt(m, p, { x: p.side * 5.2, y: 1.8 });
      assert.ok(m.shuttle.circusFlame, 'flameBlade automatically ignites next manual return');
      assert.equal(Y.returnPace(m.shuttle), Y.circusRules.hoop.ballBoost);
    }

    // 3. caiqiu + huoquan: 烈焰彩球 (kicking globe through hoop ignites globe + restores kick + flaming toss follow-up)
    {
      const { m, p } = makeMatch(mode, ['caiqiu', 'huoquan'], seat);
      assert.ok(m.useSkill(p, 0));
      advance(m, .1);
      p.skillCd = 0;
      assert.ok(m.useSkill(p, 1));
      const g = m.entOf('circusGlobe', seat), h = m.entOf('circusHoop', seat);
      h.age = .3; h.x = g.x + p.dir * 1.6; h.z = g.z;
      p.skillCd = 0;
      assert.ok(m.useSkill(p, 0, { aim: mode === '3d' ? { x: 0, y: 1 } : { x: 1, y: 0 } }));
      advance(m, .25);
      assert.ok(g.burning > 4, 'kicking globe through hoop ignites 烈焰彩球');
      assert.equal(g.kicks, Y.circusRules.globe.kicks, '烈焰彩球 refunds 1 kick charge');
      // Stationary guard bounce while burning also grants flameBlade for follow-up smash!
      g.tossing = 0;
      Object.assign(m.shuttle, {
        x: g.x, y: 1.2, z: g.z, vx: -p.dir * 3, vy: -1.5, vz: 0,
        live: true, held: false, ctl: null, netHit: false, crossedNet: true, lastHitter: 1 - seat, selfToss: -1,
      });
      m.skShuttle(null, null);
      assert.equal(m.shuttle.selfToss, seat);
      assert.ok(p.cnt.circus.flameBlade > 0, 'burning globe toss charges flameBlade for follow-up');
    }
  });
}

test('2D 烈焰拍刃收在拍头附近，星芒描边也按比例缩放（不再遮挡视野）', () => {
  const SVGContext = require('./story-svg-context');
  const h = loadGame();
  try {
    const F = h.YY.SkillFX;
    const draw = sc => {
      const g = new SVGContext();
      F.circusFlameRacket(g, 0, 0, sc, 0, 0, true);
      return g;
    };
    const radius = sc => {
      const radial = draw(sc).defs.filter(d => d.kind === 'radial');
      assert.equal(radial.length, 1);
      return radial[0].v[5];
    };
    // char.js 的 2D 角色在世界单位画布里以 1/42 调用（与 inkRacket 同一约定）。
    const twoD = radius(1 / 42);
    assert.ok(Math.abs(twoD - 11 * (1 / 42) * .82) < 1e-6, '2D 火焰半径应按传入的 1/42 缩小到球拍附近，实际 ' + twoD);
    assert.ok(twoD <= .25, '2D 火焰光晕半径应保持在拍头大小的 1~2 倍内，实际 ' + twoD);
    // 3D 仍以像素比例 k/42 调用，大小随比例线性变化。
    assert.ok(Math.abs(radius(2) / twoD - 84) < 1e-6, '火焰大小必须与调用方传入的比例线性一致');
    // 星芒描边必须跟着 sc 缩放：裸 0.6 世界单位 ≈ 58px，会把小星芒撑成粉色巨星。
    const svg = draw(1 / 42).svg('flame');
    const widths = [...svg.matchAll(/stroke="#ff595e" stroke-width="([0-9.]+)"/g)].map(m => +m[1]);
    assert.ok(widths.length >= 3, 'orbiting stars should be drawn');
    assert.ok(widths.every(w => w > 0 && w <= .03), '星芒描边必须按 1/42 缩放，实际 ' + widths);
    // 整团火焰（含火舌与星芒）的坐标范围应在拍头附近，而不是盖住角色。
    const coords = [...svg.matchAll(/ d="([^"]+)"/g)].flatMap(m => m[1].match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || []).map(Number);
    assert.ok(coords.length && Math.max(...coords.map(Math.abs)) < .4, '2D 火焰整体应只在拍头附近（世界单位 < 0.4）');
  } finally { h.app.destroy(); }
});
