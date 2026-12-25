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
      phase: 'over',
      score: [15, 6],
      winner: 0,
      stats: [{ hits: 10, smash: 3, perfect: 4 }],
      longest: 6,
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

test('Xiao Hong Astral Prism ships complete portrait, avatar, rig, idle and expression assets', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/characters/painted/manifest.json'), 'utf8'));
  const prism = manifest.prism;
  assert.ok(prism, 'prism entry exists in manifest');
  assert.equal(prism.name, '小红·星轨棱镜');
  assert.deepEqual(prism.portrait, [548, 820]);
  assert.ok(Array.isArray(prism.expression) && prism.expression.length === 4);
  assert.ok(prism.idle && prism.idle.layers.length === 3 && prism.idle.pivots.length === 2);
  for (const kind of ['portrait', 'avatar', 'rig', 'idle', 'expression']) {
    const srcFile = path.join(root, 'assets/characters/painted/prism', kind + '.png');
    const pkgFile = path.join(root, 'minigame', prism.package, 'prism', kind + '.png');
    assert.ok(fs.existsSync(srcFile), 'missing source asset ' + kind);
    assert.ok(fs.existsSync(pkgFile), 'missing packaged asset ' + kind);
  }
});

test('Xiao Hong prism skin unlocks strictly after clearing Masters tournament with Xiao Hong and supports wardrobe, entries, 2D/3D VFX and icons', async t => {
  for (const [width, height] of [[667, 375], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app, Y = h.YY;
    t.after(() => a.destroy());

    // Initially locked
    assert.equal(a.prismQualified(), false);
    assert.equal(Y.prismActive(), false);

    // Clearing Masters with another character (dingding) does NOT unlock Xiao Hong's skin
    completeMastersRun(Y, 'dingding', 'eight');
    assert.equal(Y.Tournament.hasMastersClear(Y.Profile.d.tournament, 'dingding'), true);
    assert.equal(Y.Tournament.hasMastersClear(Y.Profile.d.tournament, 'xiaohong'), false);
    assert.equal(a.prismQualified(), false);

    // Open announcement -> Xiao Hong skin shortcut
    h.click('announcement');
    assert.ok(a.ui.buttons.some(b => b.id === 'announcement-prism'));
    h.click('announcement-prism');
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.hero, 'xiaohong');
    assert.equal(a.ui.forgeState.selected.id, 'prism');

    // Unlock Xiao Hong in roster (or verify redirect pre-selects Xiao Hong when unlocked)
    Y.Profile.d.chars.push('xiaohong');
    // Locked action redirects to Tournament Masters with Xiao Hong pre-selected
    h.click('forge-action');
    assert.equal(a.screen, 'tournament');
    if (a.ui.cupTour) { a.ui.closeCupTour?.(); h.frames(2); }
    assert.equal(a.cupSeries, 'masters');
    assert.equal(a.cupHero, 'xiaohong');
    assert.ok(a.ui.buttons.some(b => b.id === 'cup-prism-skin'));
    assert.ok(a.ui.buttons.some(b => b.id === 'cup-masters-skin'));

    // Trophy cabinet also provides a direct entry
    h.click('cup-cabinet');
    assert.equal(a.screen, 'cupCabinet');
    assert.ok(a.ui.buttons.some(b => b.id === 'cabinet-prism-skin'));
    h.click('back');
    assert.equal(a.screen, 'tournament');

    // Clearing Masters with Xiao Hong qualifies immediately
    completeMastersRun(Y, 'xiaohong', 'eight');
    assert.equal(Y.Tournament.hasMastersClear(Y.Profile.d.tournament, 'xiaohong'), true);
    assert.equal(a.prismQualified(), true);

    // Open unified tournament skins page from tournament Masters badge and claim
    h.click('cup-masters-skin');
    assert.equal(a.screen, 'cupSkins');
    h.click('cup-skin-cta-prism');
    assert.equal(Y.prismActive(), true);
    assert.equal(Y.Profile.d.skins.prism, 'on');
    assert.equal(a.ui.rewardCelebration?.kind, 'skin');
    h.click('cel-close');
    // Open wardrobe to inspect 2D/3D skill previews
    a.ui.openPrism();
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.selected.id, 'prism');

    // Inspect all 4 Xiao Hong skills in both 2D and 3D with Prism skin active
    for (const mode of ['2d', '3d']) {
      h.click('forge-mode-' + mode);
      for (const id of ['biaochi', 'fanshe', 'zipao', 'pingyi']) {
        h.click('forge-skill-' + id);
        h.frames(12);
        const replay = a.ui.forgeView.replay;
        assert.equal(replay.id, id);
        assert.equal(replay.mode, mode);
        assert.equal(a.R.lookOf(replay.m, 0).prism, true);
        for (const b of a.ui.buttons) {
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= a.ui.W + 1 && b.y + b.h <= a.ui.H + 1, b.id);
        }
      }
    }

    // Unequip to classic & re-equip prism
    h.click('skin-card-classic');
    h.frames(2);
    assert.equal(!!a.R.lookOf(a.ui.forgeView.replay.m, 0).prism, false);
    h.click('forge-action');
    assert.equal(Y.prismActive(), false);
    assert.equal(Y.Profile.d.skins.prism, 'off');

    h.click('skin-card-prism');
    h.frames(2);
    h.click('forge-action');
    assert.equal(Y.prismActive(), true);
    assert.equal(Y.Profile.d.skins.prism, 'on');
  }
});

test('Prism VFX hooks fire in 2D and 3D without altering simulation outcome or RNG', t => {
  for (const mode of ['2d', '3d']) {
    const h = loadGame(), a = h.app, Y = h.YY, R = a.R;
    t.after(() => a.destroy());
    let geoCalls = 0, iconCalls = 0;
    const origGeo = Y.PrismArt.geometry;
    const origIcon = Y.SkillIcons.prismIcon;
    Y.PrismArt.geometry = function (...args) { geoCalls++; return origGeo.apply(this, args); };
    Y.SkillIcons.prismIcon = function (...args) { iconCalls++; return origIcon.apply(this, args); };

    for (const id of ['fanshe', 'zipao', 'pingyi', 'biaochi']) {
      const r = new Y.SkillReplay(id, mode);
      const control = new Y.SkillReplay(id, mode);
      r.m.identities = [{ prism: 'on' }, {}];
      a.match = r.m; a.mode = 'local'; R.clearFx();
      assert.equal(R.lookOf(r.m, 0).prism, true);
      assert.ok(!R.lookOf(r.m, 1).prism);
      let sent = 0;
      while (!r.ended && r.tick < 600) {
        for (let i = 0; i < 4; i++) { r.step(); control.step(); }
        while (sent < r.events.length) a.handleEvent(r.events[sent++].event, r.m);
        R.draw(r.m, { alpha: 1, noHud: false }, 1 / 30);
      }
      assert.equal(r.ended, true, mode + ' ' + id);
      assert.deepEqual(r.m.score, control.m.score);
      assert.deepEqual(r.events.filter(x => x.event.type === 'hit'), control.events.filter(x => x.event.type === 'hit'));
    }
    assert.ok(geoCalls > 0, 'PrismArt.geometry rendered in ' + mode);
    assert.ok(iconCalls > 0, 'SkillIcons.prismIcon rendered in ' + mode);
  }
});

test('Server enforces Xiao Hong Masters clear for prism skin claim and syncs across saves', async t => {
  const store = new SQLiteStore(':memory:');
  const ac = new Accounts({
    store,
    exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }),
  });
  t.after(() => ac.close());
  const login = await ac.login('prism-user');
  const session = await ac.authenticate(login.token);

  // Unqualified claim rejected with 403
  await assert.rejects(ac.seasonReward(session, 'claim', 'prism'), { status: 403, code: 'NOT_QUALIFIED' });

  // Upload save with legitimate Masters clear by Xiao Hong
  const { YY } = require('../server/rooms');
  const save = YY.CloudSave.clean(null);
  const masters = save.profile.tournament.records.masters;
  masters.played = 3;
  masters.wins = 3;
  masters.best = 1;
  masters.crowns.eight = 1;
  masters.heroes = ['xiaohong'];
  masters.log = [{ f: 'eight', at: Date.now(), stars: 2, hero: 'xiaohong', path: [['林知遥', 15, 6], ['许泽川', 15, 8], ['陆景行', 15, 9]] }];
  await ac.write(session, { baseRevision: 0, save });

  // Qualified claim succeeds
  const claimed = await ac.seasonReward(session, 'claim', 'prism');
  assert.equal(claimed.user.prism, 'on');
  const removed = await ac.seasonReward(session, 'remove', 'prism');
  assert.equal(removed.user.prism, 'off');
  const equipped = await ac.seasonReward(session, 'equip', 'prism');
  assert.equal(equipped.user.prism, 'on');
});
