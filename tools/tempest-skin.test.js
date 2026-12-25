'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./wechat-test-harness');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');

test('Lingfeng Tempest skin ships complete portrait, avatar, rig, expression, and 6-layer idle assets', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/characters/painted/manifest.json'), 'utf8'));
  const tempest = manifest.tempest;
  assert.ok(tempest, 'tempest entry exists in manifest');
  assert.equal(tempest.name, '凌风·飓风之子');
  assert.deepEqual(tempest.portrait, [548, 820]);
  assert.ok(Array.isArray(tempest.expression) && tempest.expression.length === 4);
  assert.ok(tempest.idle && tempest.idle.pivots?.length === 5 && tempest.idle.layers?.length === 6);
  for (const kind of ['portrait', 'avatar', 'rig', 'expression', 'idle']) {
    const srcFile = path.join(root, 'assets/characters/painted/tempest', kind + '.png');
    const pkgFile = path.join(root, 'minigame', tempest.package, 'tempest', kind + '.png');
    assert.ok(fs.existsSync(srcFile), 'missing source asset ' + kind);
    assert.ok(fs.existsSync(pkgFile), 'missing packaged asset ' + kind);
  }
});

test('Lingfeng Tempest skin integrates with announcement, wardrobe 2D/3D preview, cupSkins, and masters unlock', async t => {
  const h = loadGame({ width: 932, height: 430, safe: true }), a = h.app, Y = h.YY;
  t.after(() => a.destroy());

  // Initially locked
  assert.equal(a.tempestQualified(), false);
  assert.equal(Y.tempestActive(), false);

  // Announcement -> Lingfeng Tempest shortcut
  h.click('announcement');
  assert.ok(a.ui.buttons.some(b => b.id === 'announcement-tempest'));
  h.click('announcement-tempest');
  assert.equal(a.screen, 'forge');
  assert.equal(a.ui.forgeState.hero, 'lingfeng');
  assert.equal(a.ui.forgeState.selected.id, 'tempest');

  // Preview all 4 Lingfeng skills in both 2D and 3D inside wardrobe
  for (const mode of ['2d', '3d']) {
    h.click('forge-mode-' + mode);
    for (const id of ['yihan', 'yuyue', 'tafeng', 'fengkou']) {
      h.click('forge-skill-' + id);
      h.frames(10);
      const replay = a.ui.forgeView.replay;
      assert.equal(replay.id, id);
      assert.equal(replay.mode, mode);
      assert.equal(a.R.lookOf(replay.m, 0).tempest, true);
    }
  }

  // Simulate Masters clear with Lingfeng -> unlock via cupSkins & toggle equip
  Y.Profile.d.tournament.records = Y.Profile.d.tournament.records || {};
  Y.Profile.d.tournament.records.masters = { heroes: ['lingfeng'] };
  assert.equal(a.tempestQualified(), true);

  a.ui.openCupSkins();
  h.frames(2);
  assert.ok(a.ui.buttons.some(b => b.id === 'cup-skin-cta-tempest'));
  h.click('cup-skin-cta-tempest');
  assert.equal(Y.tempestActive(), true);
  assert.equal(Y.Profile.d.skins.tempest, 'on');
  assert.equal(a.ui.rewardCelebration?.id, 'tempest');
  a.ui.closeCelebration();

  // Unequip to classic
  assert.equal(a.setTempestOutfit('off'), true);
  assert.equal(Y.tempestActive(), false);
  assert.equal(Y.Profile.d.skins.tempest, 'off');

  // Re-equip
  assert.equal(a.setTempestOutfit('on'), true);
  assert.equal(Y.tempestActive(), true);
});

test('Announcement showcase fits all six skins and cupSkins fits all four tournament skins cleanly', t => {
  for (const [width, height] of [[667, 375], [740, 360], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app;
    t.after(() => a.destroy());

    // 1. Announcement 6-skin strip
    a.show('announcement');
    h.frames(2);
    const ids = ['announcement-tide', 'announcement-prism', 'announcement-forge', 'announcement-luna', 'announcement-vibe', 'announcement-tempest'];
    const cards = ids.map(id => {
      const button = a.ui.buttons.find(b => b.id === id);
      assert.ok(button, `${width}px: missing ${id}`);
      return button;
    });
    for (const b of a.ui.buttons) {
      assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= a.ui.W + 1 && b.y + b.h <= a.ui.H + 1,
        `${width}px: ${b.id} outside the viewport`);
    }
    for (let i = 1; i < cards.length; i++) {
      const prev = cards[i - 1], cur = cards[i];
      assert.ok(prev.x + prev.w <= cur.x + .5, `${width}px: skin cards overlap`);
      assert.ok(Math.abs(prev.y - cur.y) < .5 && Math.abs(prev.h - cur.h) < .5, `${width}px: skin cards not aligned`);
    }
    const join = a.ui.buttons.find(b => b.id === 'join-group');
    assert.ok(join, `${width}px: missing group invite action`);
    assert.ok(cards.at(-1).x + cards.at(-1).w < join.x, `${width}px: skin strip enters the QR column`);
    assert.match(cards.at(-1).label, /凌风.*飓风之子/);

    // 2. CupSkins 4-card gallery
    a.ui.openCupSkins();
    h.frames(2);
    const cupIds = ['cup-skin-cta-prism', 'cup-skin-cta-luna', 'cup-skin-cta-vibe', 'cup-skin-cta-tempest'];
    const cupBtns = cupIds.map(id => {
      const btn = a.ui.buttons.find(b => b.id === id);
      assert.ok(btn, `${width}px cupSkins: missing ${id}`);
      assert.ok(btn.x >= 0 && btn.x + btn.w <= a.ui.W + 1 && btn.y >= 0 && btn.y + btn.h <= a.ui.H + 1,
        `${width}px cupSkins: ${id} out of bounds`);
      return btn;
    });
    for (let i = 1; i < cupBtns.length; i++) {
      assert.ok(cupBtns[i - 1].x + cupBtns[i - 1].w <= cupBtns[i].x + .5, `${width}px cupSkins: CTA buttons overlap`);
    }
  }
});

test('Lingfeng Tempest icons, scarf, and hurricane VFX render in 2D and 3D without changing match results', t => {
  for (const mode of ['2d', '3d']) {
    const h = loadGame(), a = h.app, Y = h.YY, R = a.R;
    t.after(() => a.destroy());
    let icons = 0, fields = 0, casts = 0, feet = 0, auras = 0;
    const origIcon = Y.SkillIcons.tempestIcon;
    const origField = Y.TempestArt.windField, origCast = Y.TempestArt.windCast;
    const origFoot = Y.TempestArt.windFoot, origAura = Y.TempestArt.tafengAura;
    Y.SkillIcons.tempestIcon = function (...args) { icons++; return origIcon.apply(this, args); };
    Y.TempestArt.windField = function (...args) { fields++; return origField.apply(this, args); };
    Y.TempestArt.windCast = function (...args) { casts++; return origCast.apply(this, args); };
    Y.TempestArt.windFoot = function (...args) { feet++; return origFoot.apply(this, args); };
    Y.TempestArt.tafengAura = function (...args) { auras++; return origAura.apply(this, args); };

    for (const id of ['yihan', 'yuyue', 'tafeng', 'fengkou']) {
      const replay = new Y.SkillReplay(id, mode), control = new Y.SkillReplay(id, mode);
      replay.m.identities = [{ tempest: 'on' }, {}];
      a.match = replay.m; a.mode = 'local'; R.clearFx();
      assert.equal(R.lookOf(replay.m, 0).tempest, true);
      assert.ok(!R.lookOf(replay.m, 1).tempest);
      let sent = 0;
      while (!replay.ended && replay.tick < 900) {
        for (let i = 0; i < 4; i++) { replay.step(); control.step(); }
        while (sent < replay.events.length) a.handleEvent(replay.events[sent++].event, replay.m);
        R.draw(replay.m, { alpha: 1, noHud: false }, 1 / 30);
      }
      assert.equal(replay.ended, true, `${mode} ${id}`);
      assert.deepEqual(replay.m.score, control.m.score, `${mode} ${id} must stay visual-only`);
    }
    assert.ok(icons > 0, 'Tempest skill icons rendered in ' + mode);
    assert.ok(fields > 0, 'Tempest windField rendered in ' + mode);
    assert.ok(casts > 0, 'Tempest windCast rendered in ' + mode);
    assert.ok(feet > 0, 'Tempest windFoot rendered in ' + mode);
    assert.ok(auras > 0, 'Tempest tafengAura rendered in ' + mode);
  }
  // Regression guard: 2D scarf runs in meter space (unit = 1) and must never clamp lineWidth to pixel floors (~0.8m halo!)
  const h2 = loadGame(), Y2 = h2.YY;
  t.after(() => h2.app.destroy());
  let maxLw = 0;
  const meterCtx = {
    save(){}, restore(){}, translate(){}, beginPath(){}, moveTo(){}, bezierCurveTo(){}, quadraticCurveTo(){}, closePath(){}, fill(){},
    createLinearGradient(){ return { addColorStop(){} }; },
    stroke(){ if (this.lineWidth > maxLw) maxLw = this.lineWidth; },
    lineWidth: 0,
  };
  Y2.TempestArt.scarf(meterCtx, { x: 0, y: -1.4 }, 1, 1.2, 3, 2, true, 1);
  assert.ok(maxLw > 0 && maxLw < 0.05, `2D scarf lineWidth must stay unit-scaled (<0.05m), got ${maxLw}`);
});

test('Server seasonReward validates and persists Lingfeng Tempest skin', async t => {
  const store = new SQLiteStore(':memory:');
  const ac = new Accounts({
    store,
    exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }),
  });
  t.after(() => ac.close());
  const login = await ac.login('tempest-user');
  const session = await ac.authenticate(login.token);

  // Rejected when not qualified
  await assert.rejects(() => ac.seasonReward(session, 'claim', 'tempest'), { status: 403, code: 'NOT_QUALIFIED' });

  // Qualified after masters clear with lingfeng
  await store.update(session.openid, a => {
    a.save = { profile: { tournament: { records: { masters: { heroes: ['lingfeng'] } } } } };
    return a;
  });
  const res = await ac.seasonReward(session, 'claim', 'tempest');
  assert.equal(res.user.tempest, 'on');
  const off = await ac.seasonReward(session, 'remove', 'tempest');
  assert.equal(off.user.tempest, 'off');
  const on = await ac.seasonReward(session, 'equip', 'tempest');
  assert.equal(on.user.tempest, 'on');
});
