'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./wechat-test-harness');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');

function completeMastersRun(Y, hero, format = 'eight') {
  if (!Y.Profile.d.chars.includes(hero)) Y.Profile.d.chars.push(hero);
  const data = Y.Profile.d.tournament;
  data.run = null;
  const starter = Y.char(hero).acts[0];
  const run = Y.Tournament.enroll(data, { series: 'masters', format, hero, court: '2d', starter });
  assert.ok(run, 'enrolled masters run for ' + hero);
  for (let round = 0; round < 3; round++) {
    Y.Tournament.toss(run, round, 'head', () => 0);
    const plan = Y.Tournament.activePlan(run);
    const match = {
      phase: 'over', score: [15, 6], winner: 0,
      stats: [{ hits: 10, smash: 3, perfect: 4 }], longest: 6,
      tournament: { run, index: round, plan: plan.id, retry: false },
    };
    assert.equal(Y.Tournament.settle(data, match), true, 'settled round ' + round);
    while (Y.CupTrial.pending(run)) {
      const hand = Y.CupTrial.hand(run);
      assert.ok(Y.CupTrial.pick(data, run, run.results.length, hand[0]), 'picked post-round reward');
    }
  }
  assert.equal(Y.Tournament.view(run).rank, 1);
  data.run = null;
}

test('Xingxing Luna skin ships complete portrait, avatar, rig and hair assets', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/characters/painted/manifest.json'), 'utf8'));
  const luna = manifest.luna;
  assert.ok(luna, 'luna entry exists in manifest');
  assert.equal(luna.name, '星星·月下美少女');
  assert.deepEqual(luna.portrait, [548, 820]);
  assert.deepEqual(luna.hair, [279, 480]);
  assert.equal(luna.expression, null);
  assert.equal(luna.idle, null);
  for (const kind of ['portrait', 'avatar', 'rig', 'hair']) {
    const srcFile = path.join(root, 'assets/characters/painted/luna', kind + '.png');
    const pkgFile = path.join(root, 'minigame', luna.package, 'luna', kind + '.png');
    assert.ok(fs.existsSync(srcFile), 'missing source asset ' + kind);
    assert.ok(fs.existsSync(pkgFile), 'missing packaged asset ' + kind);
  }
  const h = loadGame();
  try {
    assert.ok(h.YY.CharacterSpriteData.luna, 'character-sprite-data includes luna');
    assert.equal(h.YY.CharacterSpriteData.luna.name, '星星·月下美少女');
    assert.equal(h.YY.CharacterSprites.info('luna').portrait[0], 548);
  } finally { h.app.destroy(); }
});

test('Xingxing Luna skin unlocks after clearing Masters with Xingxing and works in the wardrobe', async t => {
  for (const [width, height] of [[667, 375], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app, Y = h.YY;
    t.after(() => a.destroy());

    assert.equal(a.lunaQualified(), false);
    assert.equal(Y.lunaActive(), false);

    // Clearing Masters with another hero does not unlock Luna.
    completeMastersRun(Y, 'xiaohong', 'eight');
    assert.equal(Y.Tournament.hasMastersClear(Y.Profile.d.tournament, 'xiaohong'), true);
    assert.equal(Y.Tournament.hasMastersClear(Y.Profile.d.tournament, 'xingxing'), false);
    assert.equal(a.lunaQualified(), false);

    // Announcement card deep-links into the wardrobe.
    h.click('announcement');
    assert.ok(a.ui.buttons.some(b => b.id === 'announcement-luna'));
    h.click('announcement-luna');
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.hero, 'xingxing');
    assert.equal(a.ui.forgeState.selected.id, 'luna');

    // Locked action routes to Masters with Xingxing preselected.
    if (!Y.Profile.d.chars.includes('xingxing')) Y.Profile.d.chars.push('xingxing');
    h.click('forge-action');
    assert.equal(a.screen, 'tournament');
    assert.equal(a.cupSeries, 'masters');
    assert.equal(a.cupHero, 'xingxing');
    a.quit();

    completeMastersRun(Y, 'xingxing', 'eight');
    assert.equal(a.lunaQualified(), true);

    // Wardrobe claim → equip → inspect all 4 skills in both modes.
    a.ui.openLuna();
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.selected.id, 'luna');
    h.click('forge-action');
    assert.equal(Y.lunaActive(), true);
    assert.equal(Y.Profile.d.skins.luna, 'on');
    assert.equal(a.ui.rewardCelebration?.id, 'luna');
    h.click('cel-close');
    for (const mode of ['2d', '3d']) {
      h.click('forge-mode-' + mode);
      for (const id of ['yueliang', 'xingmen', 'zhongli', 'yekong']) {
        h.click('forge-skill-' + id);
        h.frames(12);
        const replay = a.ui.forgeView.replay;
        assert.equal(replay.id, id);
        assert.equal(replay.mode, mode);
        assert.equal(a.R.lookOf(replay.m, 0).luna, true);
        for (const b of a.ui.buttons) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= a.ui.W + 1 && b.y + b.h <= a.ui.H + 1, b.id);
      }
    }
    h.click('skin-card-classic');
    h.frames(2);
    assert.equal(!!a.R.lookOf(a.ui.forgeView.replay.m, 0).luna, false);
    h.click('forge-action');
    assert.equal(Y.lunaActive(), false);
    assert.equal(Y.Profile.d.skins.luna, 'off');
    h.click('skin-card-luna');
    h.frames(2);
    h.click('forge-action');
    assert.equal(Y.lunaActive(), true);
    assert.equal(Y.Profile.d.skins.luna, 'on');
  }
});

test('Luna look, icons and skill materials stay visual-only in 2D and 3D', t => {
  for (const mode of ['2d', '3d']) {
    const h = loadGame(), a = h.app, Y = h.YY, R = a.R;
    t.after(() => a.destroy());
    let icons = 0;
    const origIcon = Y.SkillIcons.lunaIcon;
    Y.SkillIcons.lunaIcon = function (...args) { icons++; return origIcon.apply(this, args); };
    for (const id of ['yueliang', 'xingmen', 'zhongli', 'yekong']) {
      const r = new Y.SkillReplay(id, mode), control = new Y.SkillReplay(id, mode);
      r.m.identities = [{ luna: 'on' }, {}];
      a.match = r.m; a.mode = 'local'; R.clearFx();
      assert.equal(R.lookOf(r.m, 0).luna, true);
      assert.ok(!R.lookOf(r.m, 1).luna);
      let sent = 0;
      while (!r.ended && r.tick < 900) {
        for (let i = 0; i < 4; i++) { r.step(); control.step(); }
        while (sent < r.events.length) a.handleEvent(r.events[sent++].event, r.m);
        R.draw(r.m, { alpha: 1, noHud: false }, 1 / 30);
      }
      assert.equal(r.ended, true, mode + ' ' + id);
      assert.deepEqual(r.m.score, control.m.score);
    }
    assert.ok(icons > 0, 'SkillIcons.lunaIcon rendered in ' + mode);
  }
});

test('Server enforces Xingxing Masters clear for luna skin claim and syncs across saves', async t => {
  const store = new SQLiteStore(':memory:');
  const ac = new Accounts({ store, exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }) });
  t.after(() => ac.close());
  const login = await ac.login('luna-user');
  const session = await ac.authenticate(login.token);

  await assert.rejects(() => ac.seasonReward(session, 'claim', 'luna'), { status: 403, code: 'NOT_QUALIFIED' });

  const { YY } = require('../server/rooms');
  const forgedSave = YY.CloudSave.clean(null);
  forgedSave.profile.skins = { luna: 'on' };
  const forged = await ac.write(session, { baseRevision: 0, save: forgedSave });
  assert.equal(forged.save.profile.skins.luna, undefined);
  assert.equal(forged.user.luna, undefined);

  const clearSave = YY.CloudSave.clean(forged.save);
  const masters = clearSave.profile.tournament.records.masters;
  masters.played = 3; masters.wins = 3; masters.best = 1; masters.crowns.eight = 1;
  masters.heroes = ['xingxing'];
  masters.log = [{ f: 'eight', at: Date.now(), stars: 2, hero: 'xingxing', path: [['凌风', 15, 6], ['冉冉', 15, 8], ['沧澜', 15, 9]] }];
  clearSave.profile.skins = { luna: 'on' };
  const cleared = await ac.write(session, { baseRevision: forged.revision, save: clearSave });
  assert.equal(cleared.save.profile.skins.luna, 'on');
  assert.equal(cleared.user.luna, 'on');

  const removed = await ac.seasonReward(session, 'remove', 'luna');
  assert.equal(removed.user.luna, 'off');
  const equipped = await ac.seasonReward(session, 'equip', 'luna');
  assert.equal(equipped.user.luna, 'on');
});
