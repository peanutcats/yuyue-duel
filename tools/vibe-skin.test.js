'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./wechat-test-harness');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');

test('Ranran Vibe skin ships complete portrait, avatar, rig, and hair assets', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/characters/painted/manifest.json'), 'utf8'));
  const vibe = manifest.vibe;
  assert.ok(vibe, 'vibe entry exists in manifest');
  assert.equal(vibe.name, '冉冉·酷甜电波');
  assert.deepEqual(vibe.portrait, [548, 820]);
  assert.ok(Array.isArray(vibe.hair) && vibe.hair.length === 2);
  for (const kind of ['portrait', 'avatar', 'rig', 'hair']) {
    const srcFile = path.join(root, 'assets/characters/painted/vibe', kind + '.png');
    const pkgFile = path.join(root, 'minigame', vibe.package, 'vibe', kind + '.png');
    assert.ok(fs.existsSync(srcFile), 'missing source asset ' + kind);
    assert.ok(fs.existsSync(pkgFile), 'missing packaged asset ' + kind);
  }
});

test('Ranran Vibe skin integrates with announcement, wardrobe 2D/3D skill preview, and masters unlock', async t => {
  const h = loadGame({ width: 932, height: 430, safe: true }), a = h.app, Y = h.YY;
  t.after(() => a.destroy());

  // Initially locked
  assert.equal(a.vibeQualified(), false);
  assert.equal(Y.vibeActive(), false);

  // Announcement -> Ranran Vibe shortcut
  h.click('announcement');
  assert.ok(a.ui.buttons.some(b => b.id === 'announcement-vibe'));
  h.click('announcement-vibe');
  assert.equal(a.screen, 'forge');
  assert.equal(a.ui.forgeState.hero, 'ranran');
  assert.equal(a.ui.forgeState.selected.id, 'vibe');

  // Preview all 4 Ranran skills in both 2D and 3D inside wardrobe
  for (const mode of ['2d', '3d']) {
    h.click('forge-mode-' + mode);
    for (const id of ['hudie', 'tangqiu', 'hongxian', 'jiewang']) {
      h.click('forge-skill-' + id);
      h.frames(10);
      const replay = a.ui.forgeView.replay;
      assert.equal(replay.id, id);
      assert.equal(replay.mode, mode);
      assert.equal(a.R.lookOf(replay.m, 0).vibe, true);
    }
  }

  // Simulate Masters clear with Ranran -> unlock & equip
  Y.Profile.d.tournament.records = Y.Profile.d.tournament.records || {};
  Y.Profile.d.tournament.records.masters = { heroes: ['ranran'] };
  assert.equal(a.vibeQualified(), true);
  assert.equal(a.setVibeOutfit('on'), true);
  assert.equal(Y.vibeActive(), true);
  assert.equal(Y.Profile.d.skins.vibe, 'on');

  // Unequip to classic
  assert.equal(a.setVibeOutfit('off'), true);
  assert.equal(Y.vibeActive(), false);
  assert.equal(Y.Profile.d.skins.vibe, 'off');
});

test('Announcement showcase fits all five skins without overlapping the QR column', t => {
  for (const [width, height] of [[667, 375], [740, 360], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app;
    t.after(() => a.destroy());
    a.show('announcement');
    h.frames(2);
    const ids = ['announcement-tide', 'announcement-prism', 'announcement-forge', 'announcement-luna', 'announcement-vibe'];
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
    assert.match(cards.at(-1).label, /冉冉.*酷甜电波/);
  }
});

test('Ranran Vibe icons and skill effects render in 2D and 3D without changing results', t => {
  for (const mode of ['2d', '3d']) {
    const h = loadGame(), a = h.app, Y = h.YY, R = a.R;
    t.after(() => a.destroy());
    let icons = 0, bolts = 0, bows = 0, waves = 0, shards = 0;
    const originalIcon = Y.SkillIcons.vibeIcon;
    const originalBolt = Y.VibeArt.bolt, originalBow = Y.VibeArt.bow;
    const originalWave = Y.VibeArt.wave, originalShard = Y.VibeArt.shard;
    Y.SkillIcons.vibeIcon = function (...args) { icons++; return originalIcon.apply(this, args); };
    Y.VibeArt.bolt = function (...args) { bolts++; return originalBolt.apply(this, args); };
    Y.VibeArt.bow = function (...args) { bows++; return originalBow.apply(this, args); };
    Y.VibeArt.wave = function (...args) { waves++; return originalWave.apply(this, args); };
    Y.VibeArt.shard = function (...args) { shards++; return originalShard.apply(this, args); };
    for (const id of ['hudie', 'tangqiu', 'hongxian', 'jiewang']) {
      const replay = new Y.SkillReplay(id, mode), control = new Y.SkillReplay(id, mode);
      replay.m.identities = [{ vibe: 'on' }, {}];
      a.match = replay.m; a.mode = 'local'; R.clearFx();
      assert.equal(R.lookOf(replay.m, 0).vibe, true);
      assert.ok(!R.lookOf(replay.m, 1).vibe);
      let sent = 0;
      while (!replay.ended && replay.tick < 900) {
        for (let i = 0; i < 4; i++) { replay.step(); control.step(); }
        while (sent < replay.events.length) a.handleEvent(replay.events[sent++].event, replay.m);
        R.draw(replay.m, { alpha: 1, noHud: false }, 1 / 30);
      }
      assert.equal(replay.ended, true, `${mode} ${id}`);
      assert.deepEqual(replay.m.score, control.m.score, `${mode} ${id} must stay visual-only`);
    }
    assert.ok(icons > 0, 'Vibe skill icons rendered in ' + mode);
    assert.ok(bolts > 0 && bows > 0, 'Vibe effect motifs rendered in ' + mode);
    assert.ok(waves > 0 && shards > 0, 'Vibe equalizer and hologram motifs rendered in ' + mode);
  }
});

test('Server seasonReward validates and persists Ranran Vibe skin', async t => {
  const store = new SQLiteStore(':memory:');
  const ac = new Accounts({
    store,
    exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }),
  });
  t.after(() => ac.close());
  const login = await ac.login('vibe-user');
  const session = await ac.authenticate(login.token);

  // Rejected when not qualified
  await assert.rejects(() => ac.seasonReward(session, 'claim', 'vibe'), { status: 403, code: 'NOT_QUALIFIED' });

  // Qualified after masters clear with ranran
  await store.update(session.openid, a => {
    a.save = { profile: { tournament: { records: { masters: { heroes: ['ranran'] } } } } };
    return a;
  });
  const res = await ac.seasonReward(session, 'claim', 'vibe');
  assert.equal(res.user.vibe, 'on');
  const off = await ac.seasonReward(session, 'remove', 'vibe');
  assert.equal(off.user.vibe, 'off');
  const on = await ac.seasonReward(session, 'equip', 'vibe');
  assert.equal(on.user.vibe, 'on');
});
