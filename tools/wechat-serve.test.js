'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const YY = require('./shared-game');

for (const courtMode of ['2d', '3d']) test(courtMode + ': each serve keeps its trajectory and lands deeper with more power', () => {
  const C = YY.C, strokes = { drop: 'sserve', smash: 'drive', clear: 'lserve' };
  for (const server of [0, 1]) for (const distance of [C.SHORT_LINE, C.HALF]) {
    const typeDepths = [];
    for (const [btn, type] of Object.entries(strokes)) {
      const depths = [];
      for (const power of [0, .5, 1]) {
        const m = YY.createMatch({ courtMode, firstServer: server, serveMeterFor: [server] });
        const p = m.players[server];
        p.x = distance * p.side;
        if (courtMode === '3d') p.z = p.dir * YY.COURT3D.halfWidth;
        const receiver = m.players[1 - server];
        m.handlePress(receiver, { btn });
        m.handlePress(receiver, { btn: 'jump' });
        m.handlePress(p, { btn: 'jump' });
        assert.equal(m.serving, null);
        assert.ok(p.onGround && receiver.onGround);
        assert.ok(m.shuttle.held);
        m.serveT = power / 1.15;
        m.handlePress(p, { btn });
        m.handlePress(p, { btn: 'drop' });
        assert.equal(m.serving.power, power);
        while (m.phase === 'serve' && m.time < .2) m.step(C.DT);
        assert.equal(m.phase, 'rally');
        const hits = m.events.filter(e => e.type === 'hit');
        assert.equal(hits.length, 1);
        assert.equal(hits[0].servePower, power);
        assert.equal(hits[0].shot, type);
        assert.equal(hits[0].label, '发球');
        assert.equal(m.stats[server].perfect, 0);
        assert.ok(Math.abs(hits[0].x - (p.x + p.dir * .42)) < 1e-6);
        while (m.phase === 'rally' && m.time < 6) m.step(C.DT);
        assert.equal(m.phase, 'point');
        assert.equal(m.server, server);
        assert.ok(m.landMark.inB && !m.shuttle.netHit);
        const depth = m.landMark.x * p.dir;
        assert.ok(depth > C.SHORT_LINE && depth < C.HALF);
        if (courtMode === '3d') assert.ok(m.landMark.z * p.z < 0, 'serve crosses to the diagonal box');
        depths.push(depth);
      }
      assert.ok(depths[0] + .3 < depths[1] && depths[1] + .3 < depths[2]);
      typeDepths.push(depths[1]);
    }
    assert.ok(typeDepths[0] < typeDepths[1] && typeDepths[1] < typeDepths[2]);
  }
});

for (const moveCtrl of ['pad', 'stick']) test(moveCtrl + ': both players can move and serve using separate touch controls', t => {
  const h = loadGame({ width: 568, height: 320, safe: true }), a = h.app;
  t.after(() => a.destroy());
  a.settings.moveCtrl = moveCtrl;
  a.startLocal();
  const m = a.match;
  for (const server of [0, 1]) {
    m.server = server;
    m.resetPoint(false);
    h.frames(3);
    const p = m.players[server], start = p.x;
    const move = a.ui.controls.find(b => b.player === server && (b.stick || b.dir === p.side));
    for (const b of a.ui.controls) {
      if (['clear','drop','smash'].includes(b.action)) assert.equal(a.input.hit(b.x, b.y), b);
      if (b.action === 'jump') {
        h.touch('Start', [[2, b.x, b.y]]); h.touch('End', [[2, b.x, b.y]]);
        assert.ok(!a.ctrlFor[b.player].queue.length);
      }
    }
    assert.ok(!a.ui.buttons.some(b => b.id.startsWith('serve')));
    h.touch('Start', [[1, move.x, move.y]]);
    if (move.stick) h.touch('Move', [[1, move.x + p.side * 50, move.y]]);
    h.frames(12);
    assert.ok(p.side * (p.x - start) > .25);
    assert.ok(Math.abs(m.shuttle.x - (p.x + p.dir * .38)) < 1e-6);
    assert.equal(a.serveControlPlayer(), server);
    const x = p.x;
    h.click(server === 0 ? 'p0-drop' : 'p1-smash');
    h.frames(8);
    assert.equal(m.phase, 'rally');
    assert.ok(Math.abs(m.shuttle.hitX - (x + p.dir * .42)) < 1e-6);
    assert.equal(m.shuttle.shot, server === 0 ? 'sserve' : 'drive');
    const clear = a.ui.controls.find(b => b.player === server && b.action === 'clear');
    assert.equal(a.input.hit(clear.x, clear.y), clear);
    h.touch('End', [[1, move.x, move.y]]);
  }
});

test('the overhead meter follows the serve clock, freezes on tap and leaves the saved stroke in place', t => {
  const h = loadGame(), a = h.app, ui = a.ui;
  t.after(() => a.destroy());
  a.startAI('easy', { opp: 'lingfeng' });
  a.settings.shotControl = 'swipe';
  ui.savedControls.solo = { clear: { x: .59, y: .8 } };
  ui.layoutControls();
  const slot = ui.controls.find(b => b.id === 'clear');
  assert.ok(slot.x < ui.W - 205, 'the saved position is active');
  const shown = [];
  a.R.drawServePower = (_g, x, y, w, height, power, locked) => shown.push({ power, locked });
  const m = a.match;
  for (const time of [.2, .8, 1.2]) { m.serveT = time; a.render(0); }
  assert.ok(shown[0].power < shown[1].power && shown[1].power > shown[2].power);
  h.touch('Start', [[2, slot.x + slot.hitR * .8, slot.y]]);
  assert.equal(a.ctrlFor[0].queue[0].btn, 'clear');
  assert.equal(a.ctrlFor[0].queue[0].serveAt, 1.2);
  h.frames();
  assert.ok(m.serving);
  a.render(0);
  assert.deepEqual(shown.at(-1), { power: m.serving.power, locked: true });
  h.touch('End', [[2, slot.x + slot.hitR * .8, slot.y]]);
  h.frames(8);
  assert.equal(m.shuttle.shot, 'lserve');
  assert.equal(a.input.hit(slot.x, slot.y), slot);
  assert.equal(slot.aim, 'shot', 'rally swipe still uses the saved stroke');
  const jump = ui.controls.find(b => b.action === 'jump');
  assert.equal(a.input.hit(jump.x, jump.y), jump);
});
