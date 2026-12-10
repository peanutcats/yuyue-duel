'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const YY = require('./shared-game');

test('both seats can place their field skills before serve, with normal costs and a closed serve windup', () => {
  for (const mode of ['2d','3d']) for (const seat of [0,1]) for (const char of YY.CHARS) for (const id of char.acts) {
    const kits = [null, null]; kits[seat] = YY.skillSet(char.id, [id, char.acts.find(other => other !== id)]);
    const m = YY.createMatch({courtMode:mode, skills:kits}), p = m.players[seat];
    p.energy = 100;
    if(p.cnt.garden)p.cnt.garden.notes=['C','D','F'];
    const held = { ...m.shuttle };
    const eligible = !!YY.SKILLS[id].preServePlacement || id === 'ganggan';
    const label = [mode,seat,id].join('/');
    assert.equal(YY.skillState(m,p,id).canAct, eligible, label);
    assert.equal(m.useSkill(p,0), eligible, label);
    assert.equal(p.energy, 100 - (eligible ? YY.SKILLS[id].cost : 0), label);
    assert.deepEqual(m.shuttle, held, label);
    assert.equal(m.phase, 'serve', label);
    if (!YY.SKILLS[id].preServePlacement) continue;
    const next = YY.createMatch({courtMode:mode, skills:kits}), player = next.players[seat];
    player.energy = 100;
    next.startServe(next.players[next.server], 'clear', 1);
    assert.equal(YY.skillState(next,player,id).canAct, false, label);
    assert.equal(next.useSkill(player,0), false, label);
    assert.equal(player.energy, 100, label);
  }
});
