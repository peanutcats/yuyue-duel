'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('./shared-game');
require('../js/char');
require('../js/skill-replay');

test('every codex entry reaches its demonstrated effect on the side court, including stale mode settings', () => {
  const skills = Y.CHARS.flatMap(char => [char.passive, ...char.acts]).sort();
  assert.deepEqual(Object.keys(Y.SKILL_REPLAYS).sort(), skills);
  for (const id of skills) {
    for (const mode of ['2d', '3d']) {
      const label = `${id} ${mode}`;
      const replay = new Y.SkillReplay(id, mode);
      assert.equal(replay.m.courtMode || '2d', '2d', label);
      assert.equal(replay.labels.length, 3, label);
      while (!replay.ended && replay.time < 20) replay.step();
      assert.ok(replay.ended && replay.result, label);
      const [start, action, effect] = replay.cues;
      assert.ok(start === 0 && start < action && action < effect && effect < replay.duration, label);
      assert.ok(replay.events.length > 0, label);
      assert.ok(!replay.events.some(({ event }) => event.type === 'skillFail'), label);
    }
  }
});

test('seeking, restarting and looping reproduce the same skill events and resources', () => {
  for (const [id, mode] of [['liansha', '2d'], ['xingmen', '3d']]) {
    const replay = new Y.SkillReplay(id, mode);
    const effect = replay.cueTime(2);
    const capture = () => ({
      events: replay.events.map(row => row.event),
      point: [replay.s.x, replay.s.y, replay.s.z],
      readout: Y.skillReplayReadout(replay),
    });
    const expected = capture();
    const first = replay.m;
    replay.seek(0);
    assert.notEqual(replay.m, first);
    assert.equal(replay.stage, 0);
    replay.seek(effect);
    assert.equal(replay.stage, 2);
    assert.deepEqual(capture(), expected);
    replay.seek(20);
    replay.seek(replay.duration * 2 + effect);
    assert.deepEqual(capture(), expected);
  }
});

test('藤蔓吸取回放以真实腾空触发三色藤，计费和施加的效果与比赛一致', () => {
  for (const mode of ['2d', '3d']) {
    const replay = new Y.SkillReplay('xingyin', mode), catches = [];
    while (!replay.ended && replay.time < 20) {
      const before = replay.events.length, stamina = replay.o.stamina;
      replay.step();
      for (const { event } of replay.events.slice(before)) {
        if (event.type !== 'skillProc' || event.id !== 'xingyin') continue;
        assert.equal(event.target, replay.o.idx);
        assert.equal(replay.o.onGround, false);
        assert.equal(replay.o.swing, null);
        if (event.vineNote === 'C') assert.ok(replay.o.buff.vineWeight > 0);
        if (event.vineNote === 'D') assert.ok(replay.o.buff.vineWrist > 0);
        if (event.vineNote === 'F') assert.equal(stamina - replay.o.stamina, 18);
        catches.push(event.vineNote);
      }
    }
    assert.deepEqual(catches, ['C', 'D', 'F']);
    assert.equal(replay.events.filter(({ event }) => event.type === 'skill' && event.id === 'xingyin').length, 1);
    assert.equal(replay.m.entsOf('siphonVine', 0).length, 0);
    assert.ok(replay.result);
  }
});
