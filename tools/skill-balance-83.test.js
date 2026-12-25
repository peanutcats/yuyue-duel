'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('./shared-game');
const { DT } = Y.C;

function arena(courtMode, seat, char, acts) {
  const skills = [Y.skillSet('lingfeng'), Y.skillSet('lingfeng')];
  skills[seat] = Y.skillSet(char, acts);
  const m = Y.createMatch({ courtMode, skills });
  m.phase = 'rally';
  for (const p of m.players) Object.assign(p, { x: p.side * 3, z: 0, energy: 100, stamina: 40 });
  return { m, p: m.players[seat], o: m.players[1 - seat], s: m.shuttle };
}

function packed(m) {
  const packet = JSON.parse(JSON.stringify(Y.skPack(m)));
  const view = { courtMode: m.courtMode, players: [{}, {}], shuttle: {} };
  Y.skUnpack(view, packet, packet, 1);
  return view;
}

for (const mode of ['2d', '3d']) for (const seat of [0, 1]) {
  const label = mode + ' seat ' + seat;
  const star = () => arena(mode, seat, 'xingxing', ['zhongli', 'yueliang']);

  test(label + ' gravity at exactly 19 powers the forecast and the full half-second of flight', () => {
    const { m, p, s } = star();
    Object.assign(s, { live: true, held: false, netHit: false, ctl: null, isServe: true,
      x: p.dir, y: 3, z: 0, vx: p.dir * 2.5, vy: -2, vz: 0, crossedNet: true, lastHitter: seat, grav: { o: seat } });
    m.rePred();
    const plain = m.pred.t;
    p.energy = 18;
    assert.equal(m.useSkill(p, 0), false);
    assert.equal(p.energy, 18);
    p.energy = 19;
    assert.ok(m.useSkill(p, 0));
    assert.equal(p.energy, 0);
    assert.equal(Y.skillState(m, p, 'zhongli').remaining, .5);
    assert.equal(s.gravPulse, .5 * m.shuttleScale());
    const forecast = m.pred;
    assert.ok(forecast.t > plain);
    for (let i = 0; i < 59; i++) m.step(DT);
    assert.ok(p.buff.gravOn > 0);
    m.step(DT);
    assert.equal(p.buff.gravOn, 0);
    assert.equal(p.buff.gravRest, 1);
    for (let i = 0; i < 300 && m.phase === 'rally'; i++) m.step(DT);
    assert.ok(Math.abs(m.landMark.x - forecast.landX) < .005);
  });

  test(label + ' gravity charges only the metered interval and preserves an exact next cast', () => {
    for (const [initial, ticks, balance] of [[20,80,0], [25,180,0], [44,180,19], [100,180,75]]) {
      const { m, p } = star();
      p.energy = initial;
      assert.ok(m.useSkill(p, 0));
      for (let i = 0; i < ticks - 1; i++) m.skPlayer(p, DT);
      assert.ok(p.buff.gravOn > 0);
      m.skPlayer(p, DT);
      assert.equal(p.buff.gravOn, 0);
      assert.equal(p.energy, balance);
    }
    const { m, p } = star();
    assert.ok(m.useSkill(p, 0));
    m.skPlayer(p, .4);
    assert.equal(p.energy, 81);
    m.skPlayer(p, .35);
    assert.equal(p.energy, 79.5);
    p.skillCd = 0;
    assert.ok(m.useSkill(p, 0));
    assert.equal(p.energy, 79.5);
    assert.equal(p.buff.gravOn, 0);
    assert.equal(p.buff.gravRest, 1);
  });

  test(label + ' gravity distinguishes marks and moons, then resumes only unused prepaid time', () => {
    const { m, p, o, s } = star();
    p.energy = 19;
    Object.assign(s, { live: true, held: false, grav: { o: o.idx } });
    assert.equal(Y.skillState(m, p, 'zhongli').label, '等标记球');
    const moon = m.addEnt('moon', seat, p.x, 2, 8, { used: 0 });
    assert.equal(Y.skillState(m, p, 'zhongli').label, '强化月亮');
    assert.ok(m.useSkill(p, 0));
    assert.ok(moon.charged);
    m.skPlayer(p, .25);
    m.resetPoint(false);
    m.skPlayer(p, 2);
    assert.equal(Y.gravityTimeLeft(p), .25);
    const guest = packed(m).players[seat];
    guest.energy = p.energy;
    assert.equal(Y.gravityTimeLeft(guest), .25);
    m.phase = 'rally';
    m.skPlayer(p, .25);
    assert.equal(p.buff.gravOn, 0);
    assert.equal(Y.moonCaptureRadius(m, p, moon), Y.moonRules.chargedRadius);
  });

  test(label + ' a drop can be picked up once or swept once within the correct lane', () => {
    for (const wave of [false, true]) {
      const width = wave ? 1 : .8;
      for (const dz of [0, width, width + .001, 4.4]) {
        const { m, p, s } = arena(mode, seat, 'canglan', ['tongyin', 'chaolai']);
        s.live = false;
        p.energy = 10;
        p.z = dz === 4.4 ? -2.2 : 0;
        const surge = m.addEnt('surge', seat, p.x, 0, 2, { dir: p.dir, speed: 0, z: p.z, power: 0 });
        const drop = m.addEnt('drop', seat, p.x, 0, 4, { z: p.z + dz });
        const collect = () => m.skPlayer(p, DT);
        const sweep = () => m.surgeStep(surge, p, DT);
        (wave ? sweep : collect)();
        const reachable = mode === '2d' || dz <= width;
        assert.equal(!!m.entOf('drop', seat), !reachable);
        if (!reachable) {
          assert.deepEqual([p.stamina, p.energy, surge.power], [40, 10, 0]);
          drop.z = p.z;
          (wave ? sweep : collect)();
        }
        (wave ? collect : sweep)();
        assert.deepEqual([p.stamina, p.energy, surge.power], wave ? [50, 13, 1] : [52, 10, 0]);
      }
    }
  });

  test(label + ' overload pays 20 for two deliveries and retains the existing discount', () => {
    for (const price of [20, 15]) {
      const { m, p } = arena(mode, seat, 'dong', ['lingxin', 'kuorong']);
      if (price === 15) p.cupThrift = ['lingxin'];
      p.energy = price - 1;
      assert.equal(Y.skillState(m,p,'lingxin').canAct, false);
      assert.equal(m.useSkill(p, 0), false);
      assert.equal(p.energy, price - 1);
      p.energy = price;
      assert.ok(m.useSkill(p, 0));
      assert.equal(p.energy, 0);
      assert.deepEqual(m.clubReady(p, 'lingxin'), { n: 2, t: 10 });
    }
  });

  test(label + ' replacement caps rewards per purchase across points without losing the third rewrite', () => {
    for (const [type, expected] of [['smash', [10,6,0]], ['clear', [6,6,4]]]) {
      const { m, p, o } = arena(mode, seat, 'laochen', ['yati', 'yueqiu']);
      p.cnt.habit = 0;
      assert.ok(m.useSkill(p, 0));
      assert.equal(p.energy, 72);
      const rule = m.entOf('replace', seat);
      rule.age = .2;
      for (const [i, gain] of expected.entries()) {
        if (i === 1) {
          m.resetPoint(false);
          m.phase = 'rally';
          assert.equal(m.entOf('replace', seat).refundLeft, 16 - expected[0]);
          assert.equal(packed(m).ents.find(e => e.k === 'replace').refundLeft, 16 - expected[0]);
        }
        Object.assign(m.shuttle, { x: o.side * 3, y: 2.3, z: 0, live: true, held: false, netHit: false,
          lastHitter: seat, crossedNet: true, ctl: null, selfToss: -1 });
        const before = p.energy, shot = { type };
        assert.equal(m.replaceShot(o, shot, { device: true }), false);
        assert.ok(m.replaceShot(o, shot));
        assert.equal(shot.type, 'lift');
        assert.equal(p.energy - before, gain);
        assert.equal(rule.n, 2 - i);
        if (i === 1 && type === 'smash') assert.equal(Y.skillState(m,p,'yati').label, '仅改写');
      }
      assert.equal(m.entOf('replace', seat), undefined);
      p.skillCd = 0;
      assert.ok(m.useSkill(p, 0));
      assert.equal(m.entOf('replace', seat).refundLeft, 16);
    }
  });
}
