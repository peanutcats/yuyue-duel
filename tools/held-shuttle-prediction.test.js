'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { YY } = require('../server/rooms');
const createPrediction = require('../minigame/src/prediction');

for (const skill of ['tingyixia', 'hongxian']) for (const side of [0, 1]) {
  test(`${skill}: player ${side} may move and press shots without prediction releasing the authoritative shuttle`, () => {
    const char = skill === 'tingyixia' ? 'zhu' : 'ranran';
    const kits = [YY.skillSet('lingfeng'), YY.skillSet('canglan')];
    kits[side] = YY.skillSet(char, [skill]);
    const m = new YY.Match({ skills: kits }); m.phase = 'rally';
    const p = m.players[side]; p.x = p.side * 3; p.energy = 100;
    Object.assign(m.shuttle, { live: true, held: false, lastHitter: 1-side, crossedNet: true, netHit: false,
      x: p.x+p.dir*.55, y: 2, vx: -p.dir*6, vy: -1 });
    assert.ok(m.useSkill(p, 0));
    const sn = JSON.parse(JSON.stringify(YY.snapshot(m, [], 10)));
    sn.ack = [0, 0];
    const Prediction = createPrediction(YY, { serverTime: () => 10.12, rtt: .08 });
    for (const btn of ['clear', 'drop', 'smash']) for (const buffered of [false, true]) {
      const frame = JSON.parse(JSON.stringify(sn)), predictor = new Prediction(side), view = { players: [{}, {}] };
      if (buffered) Object.assign(frame.pp[side], { bufferedShot: btn, bufferT: .12, swing: null, cooldown: 0 });
      const before = JSON.stringify(frame);
      predictor.snapshot(frame);
      predictor.pending = [{ seq: 1, at: 10.01, move: 1, presses: buffered ? [] : [{ btn }] }];
      const original = YY.Match.prototype.releaseCradle, tether = YY.Match.prototype.releaseTether;
      let releases = 0;
      YY.Match.prototype.releaseCradle = function (...args) { releases++; return original.apply(this, args); };
      YY.Match.prototype.releaseTether = function (...args) { releases++; return tether.apply(this, args); };
      try {
        assert.doesNotThrow(() => predictor.apply(view, 1/60), btn + (buffered ? ' buffered' : ' pressed'));
        assert.equal(releases, 0, 'only the server releases controlled shuttles');
        assert.equal(JSON.stringify(frame), before, 'snapshot remains immutable');
        assert.ok(Number.isFinite(view.players[side].x));
        assert.ok((view.players[side].x-p.x)*p.dir > 0, 'movement remains responsive while holding');
      } finally { YY.Match.prototype.releaseCradle=original; YY.Match.prototype.releaseTether=tether; }
    }
  });
}
