'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./wechat-test-harness');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');

function checkInNDays(Y, n, startMs = Date.parse('2026-12-01T12:00:00+08:00')) {
  const results = [];
  for (let i = 0; i < n; i++) {
    results.push(Y.Retention.claimCheckIn(Y.Profile.d, startMs + i * 86400000));
  }
  return results;
}

test('Canglan Tide skin ships complete portrait, avatar, rig, hair, idle and expression assets', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/characters/painted/manifest.json'), 'utf8'));
  const tide = manifest.tide;
  assert.ok(tide, 'tide entry exists in manifest');
  assert.equal(tide.name, '沧澜·月澜汐影');
  assert.deepEqual(tide.portrait, [548, 820]);
  assert.deepEqual(tide.hair, [215, 480]);
  assert.ok(Array.isArray(tide.expression) && tide.expression.length === 4);
  assert.ok(tide.idle && tide.idle.layers.length === 3 && tide.idle.pivots.length === 2);
  for (const kind of ['portrait', 'avatar', 'rig', 'hair', 'idle', 'expression']) {
    const srcFile = path.join(root, 'assets/characters/painted/tide', kind + '.png');
    const pkgFile = path.join(root, 'minigame', tide.package, 'tide', kind + '.png');
    assert.ok(fs.existsSync(srcFile), 'missing source asset ' + kind);
    assert.ok(fs.existsSync(pkgFile), 'missing packaged asset ' + kind);
  }
});

test('Canglan tide skin unlocks strictly upon 7-day check-in completion, survives Round 2, and integrates with retention and wardrobe', async t => {
  for (const [width, height] of [[667, 375], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app, Y = h.YY;
    t.after(() => a.destroy());

    // Initially locked
    assert.equal(a.tideQualified(), false);
    assert.equal(Y.tideActive(), false);

    // Days 1..6 do NOT unlock the 7-day skin
    const six = checkInNDays(Y, 6);
    assert.equal(six.every(r => r.ok && !r.skinUnlocked), true);
    assert.equal(Y.Retention.hasSevenDayClear(Y.Profile.d), false);
    assert.equal(a.tideQualified(), false);
    assert.equal(Y.tideActive(), false);

    // Announcement -> Canglan Tide shortcut
    h.click('announcement');
    assert.ok(a.ui.buttons.some(b => b.id === 'announcement-tide'));
    h.click('announcement-tide');
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.hero, 'canglan');
    assert.equal(a.ui.forgeState.selected.id, 'tide');

    // Locked wardrobe CTA routes directly to 7-day check-in screen
    h.click('forge-action');
    assert.equal(a.screen, 'retention');
    assert.equal(a.ui.retentionTab, 'checkin');
    assert.ok(a.ui.buttons.some(b => b.id === 'retention-tide-preview'));
    assert.ok(a.ui.buttons.some(b => b.id === 'retention-checkin-claim'));

    // Preview button on Day 7 card jumps cleanly to Canglan Tide wardrobe
    h.click('retention-tide-preview');
    assert.equal(a.screen, 'forge');
    assert.equal(a.ui.forgeState.hero, 'canglan');
    assert.equal(a.ui.forgeState.selected.id, 'tide');
    h.click('back');
    assert.equal(a.screen, 'retention');

    // Claiming Day 7 via retention CTA unlocks & auto-equips Canglan Tide skin + 100 marks
    const marksBefore = Y.Profile.d.tournament.progress.marks;
    // Set lastCheckIn to yesterday so today's claim is Day 7
    Y.Profile.d.retention.lastCheckIn = '2026-12-06';
    h.frames(2);
    h.click('retention-checkin-claim');
    assert.equal(Y.Profile.d.tournament.progress.marks, marksBefore + 100);
    assert.equal(Y.Retention.hasSevenDayClear(Y.Profile.d), true);
    assert.equal(a.tideQualified(), true);
    assert.equal(Y.tideActive(), true);
    assert.equal(Y.Profile.d.skins.tide, 'on');

    assert.equal(a.ui.rewardCelebration?.id, 'tide');
    h.click('cel-close');

    // Day 8 starts Round 2 (checkInDays resets to 1, checkInRound becomes 1) — skin remains qualified & owned!
    const day8 = Y.Retention.claimCheckIn(Y.Profile.d, Date.now() + 86400000);
    assert.equal(day8.ok, true);
    assert.equal(day8.day, 1);
    assert.equal(Y.Profile.d.retention.checkInRound, 1);
    assert.equal(Y.Retention.hasSevenDayClear(Y.Profile.d), true);
    assert.equal(a.tideQualified(), true);
    assert.equal(Y.tideActive(), true);

    // Inspect all 4 Canglan skills in both 2D and 3D inside wardrobe
    h.click('retention-tide-preview');
    assert.equal(a.screen, 'forge');
    for (const mode of ['2d', '3d']) {
      h.click('forge-mode-' + mode);
      for (const id of ['dishui', 'chaolai', 'tongyin', 'huichao']) {
        h.click('forge-skill-' + id);
        h.frames(12);
        const replay = a.ui.forgeView.replay;
        assert.equal(replay.id, id);
        assert.equal(replay.mode, mode);
        assert.equal(a.R.lookOf(replay.m, 0).tide, true);
        for (const b of a.ui.buttons) {
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= a.ui.W + 1 && b.y + b.h <= a.ui.H + 1, b.id);
        }
      }
    }

    // Unequip to classic & re-equip tide
    h.click('skin-card-classic');
    h.frames(2);
    assert.equal(!!a.R.lookOf(a.ui.forgeView.replay.m, 0).tide, false);
    h.click('forge-action');
    assert.equal(Y.tideActive(), false);
    assert.equal(Y.Profile.d.skins.tide, 'off');

    h.click('skin-card-tide');
    h.frames(2);
    h.click('forge-action');
    assert.equal(Y.tideActive(), true);
    assert.equal(Y.Profile.d.skins.tide, 'on');
  }
});

test('Tide VFX hooks and skill icons fire in 2D and 3D without altering match simulation', t => {
  for (const mode of ['2d', '3d']) {
    const h = loadGame(), a = h.app, Y = h.YY, R = a.R;
    t.after(() => a.destroy());
    let dropCalls = 0, poolCalls = 0, waveCalls = 0, rewindCalls = 0, iconCalls = 0;
    const origDrop = Y.TideArt.drop;
    const origPool2D = Y.TideArt.pool2D;
    const origPool3D = Y.TideArt.pool3D;
    const origWave = Y.TideArt.wave;
    const origRewind = Y.TideArt.rewind;
    const origIcon = Y.SkillIcons.tideIcon;
    Y.TideArt.drop = function (...args) { dropCalls++; return origDrop.apply(this, args); };
    Y.TideArt.pool2D = function (...args) { poolCalls++; return origPool2D.apply(this, args); };
    Y.TideArt.pool3D = function (...args) { poolCalls++; return origPool3D.apply(this, args); };
    Y.TideArt.wave = function (...args) { waveCalls++; return origWave.apply(this, args); };
    Y.TideArt.rewind = function (...args) { rewindCalls++; return origRewind.apply(this, args); };
    Y.SkillIcons.tideIcon = function (...args) { iconCalls++; return origIcon.apply(this, args); };

    for (const id of ['dishui', 'chaolai', 'tongyin', 'huichao']) {
      const r = new Y.SkillReplay(id, mode);
      const control = new Y.SkillReplay(id, mode);
      r.m.identities = [{ tide: 'on' }, {}];
      a.match = r.m; a.mode = 'local'; R.clearFx();
      assert.equal(R.lookOf(r.m, 0).tide, true);
      assert.ok(!R.lookOf(r.m, 1).tide);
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
    assert.ok(dropCalls > 0, 'TideArt.drop rendered in ' + mode);
    assert.ok(poolCalls > 0, 'TideArt.pool rendered in ' + mode);
    assert.ok(waveCalls > 0, 'TideArt.wave rendered in ' + mode);
    assert.ok(rewindCalls > 0, 'TideArt.rewind rendered in ' + mode);
    assert.ok(iconCalls > 0, 'SkillIcons.tideIcon rendered in ' + mode);
  }
});

test('Server enforces 7-day check-in completion for tide skin claim and preserves across saves', async t => {
  const store = new SQLiteStore(':memory:');
  const ac = new Accounts({
    store,
    exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }),
  });
  t.after(() => ac.close());
  const login = await ac.login('tide-user');
  const session = await ac.authenticate(login.token);

  // Unqualified user cannot claim Canglan Tide skin
  await assert.rejects(() => ac.seasonReward(session, 'claim', 'tide'), { status: 403, code: 'NOT_QUALIFIED' });

  // Uploading forged skins.tide without 7-day check-in gets stripped
  const { YY } = require('../server/rooms');
  const forgedSave = YY.CloudSave.clean(null);
  forgedSave.profile.retention = { ...forgedSave.profile.retention, checkInDays: 5, checkInRound: 0, lastCheckIn: '2026-12-05' };
  forgedSave.profile.skins = { tide: 'on' };
  const forged = await ac.write(session, { baseRevision: 0, save: forgedSave });
  assert.equal(forged.save.profile.skins.tide, undefined);
  assert.equal(forged.user.tide, undefined);

  // Uploading legitimate 7-day check-in completion enables claim/remove/equip
  const clearSave = YY.CloudSave.clean(forged.save);
  clearSave.profile.retention = { ...clearSave.profile.retention, checkInDays: 7, checkInRound: 0, lastCheckIn: '2026-12-07' };
  clearSave.profile.skins = { tide: 'on' };
  const cleared = await ac.write(session, { baseRevision: forged.revision, save: clearSave });
  assert.equal(cleared.save.profile.skins.tide, 'on');
  assert.equal(cleared.user.tide, 'on');

  const removed = await ac.seasonReward(session, 'remove', 'tide');
  assert.equal(removed.user.tide, 'off');
  const equipped = await ac.seasonReward(session, 'equip', 'tide');
  assert.equal(equipped.user.tide, 'on');

  // Round 2 (checkInDays: 1, checkInRound: 1) preserves qualification
  const round2Save = YY.CloudSave.clean(cleared.save);
  round2Save.profile.retention = { ...round2Save.profile.retention, checkInDays: 1, checkInRound: 1, lastCheckIn: '2026-12-08' };
  round2Save.profile.skins = { tide: 'on' };
  const round2 = await ac.write(session, { baseRevision: cleared.revision, save: round2Save });
  assert.equal(round2.save.profile.skins.tide, 'on');
  assert.equal(round2.user.tide, 'on');
});
