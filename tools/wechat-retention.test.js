'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

function finishMatch(app, { won = true, skills = 0 } = {}) {
  const m = app.match;
  m.winner = won ? 0 : 1;
  m.phase = 'over';
  m.score = won ? [7, 3] : [3, 7];
  for(let i=0;i<skills;i++)m.emit({type:'skill',id:'shensuo',p:0});
  app.showResult(m);
}

test('7-day check-in escalates rewards, prevents duplicate same-day claims, and loops cleanly after day 7', t => {
  const day0 = Date.parse('2026-12-10T10:00:00+08:00');
  const h = loadGame({ timeOrigin: day0 });
  t.after(() => h.app.destroy());
  const { YY } = h, R = YY.Retention, p = YY.Profile.d;
  const expectedMarks = [15, 20, 30, 35, 45, 55, 100];
  let total = p.tournament.progress.marks;

  for (let d = 0; d < 7; d++) {
    const now = day0 + d * 86400000;
    const st = R.state(p, now);
    assert.equal(st.canCheckIn, true);
    assert.equal(st.nextCheckInDay, d + 1);
    const res = R.claimCheckIn(p, now);
    assert.equal(res.ok, true);
    assert.equal(res.day, d + 1);
    assert.equal(res.marks, expectedMarks[d]);
    total += expectedMarks[d];
    assert.equal(p.tournament.progress.marks, total);
    // Duplicate same-day claim rejected
    assert.equal(R.claimCheckIn(p, now).ok, false);
  }
  // Day 8 starts round 2 cleanly
  const day8 = day0 + 7 * 86400000;
  assert.equal(R.state(p, day8).nextCheckInDay, 1);
  const loopRes = R.claimCheckIn(p, day8);
  assert.equal(loopRes.ok, true);
  assert.equal(loopRes.day, 1);
  assert.equal(loopRes.marks, 15);
  assert.equal(p.retention.checkInRound, 1);
});

test('daily quests track match results, unlock 100-activity chest, reset at Beijing midnight, and survive CloudSave clean', t => {
  const day1 = Date.parse('2026-12-18T12:00:00+08:00');
  const h = loadGame({ timeOrigin: day1 });
  t.after(() => h.app.destroy());
  const { app, YY } = h, R = YY.Retention, p = YY.Profile.d;

  // Play 3 matches (1 win + 3 skills) -> completes all 4 daily quests -> 100 activity
  app.startQuick(); finishMatch(app, { won: true, skills: 3 }); app.quit();
  app.startQuick(); finishMatch(app, { won: false, skills: 0 }); app.quit();
  app.startQuick(); finishMatch(app, { won: false, skills: 0 }); app.quit();

  const st = R.state(p, day1);
  assert.equal(st.activity, 100);
  assert.equal(st.chestReady, true);
  assert.ok(st.quests.every(q => q.done && q.claimable));

  const marksBefore = p.tournament.progress.marks;
  for (const q of st.quests) {
    assert.equal(R.claimQuest(p, q.id, day1).ok, true);
    assert.equal(R.claimQuest(p, q.id, day1).ok, false);
  }
  assert.equal(R.claimChest(p, day1).ok, true);
  assert.equal(R.claimChest(p, day1).ok, false);
  assert.equal(p.tournament.progress.marks, marksBefore + 10 + 20 + 15 + 20 + 35);

  // CloudSave round-trip preserves retention cleanly and strips forged values
  const cleaned = YY.CloudSave.clean({ v: 1, profile: { ...p, retention: { ...p.retention, dailyClaimed: ['play_1', 'evil_quest'], checkInDays: 99 } }, settings: {}, controls: { v: 1, solo: {}, duo: {} } });
  assert.equal(cleaned.profile.retention.checkInDays, 7);
  assert.deepEqual(Array.from(cleaned.profile.retention.dailyClaimed), ['play_1']);

  // Next Beijing day resets daily quests & activity
  const nextDay = Date.parse('2026-12-19T00:01:00+08:00');
  const stNext = R.state(p, nextDay);
  assert.equal(stNext.activity, 0);
  assert.equal(stNext.chestClaimed, false);
  assert.ok(stNext.quests.every(q => q.progress === 0 && !q.claimed));
});

test('retention UI fits all landscape viewports with zero button clipping and supports check-in, quests and shortcut claim', t => {
  for (const [width, height] of [[568, 320], [667, 375], [844, 390], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true, wxOverrides: { getLaunchOptionsSync: () => ({ query: {}, scene: 1104 }) } });
    t.after(() => h.app.destroy());
    const a = h.app, u = a.ui;
    u.draw();
    assert.ok(u.buttons.some(b => b.id === 'retention'));
    h.click('retention');
    assert.equal(a.screen, 'retention');
    for (const tab of ['checkin', 'daily']) {
      h.click('retention-tab-' + tab);
      u.draw();
      for (const b of u.buttons.filter(b => b.h > 0)) {
        assert.ok(b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= u.W + 1 && b.y + b.h <= u.H + 1, `${width} ${tab} ${b.id}`);
      }
    }
    const before = h.YY.Profile.d.tournament.progress.marks;
    h.click('retention-tab-checkin');
    h.click('retention-checkin-claim');
    assert.equal(h.YY.Profile.d.tournament.progress.marks, before + 15);
    h.click('retention-tab-daily');
    h.click('retention-shortcut');
    assert.equal(h.YY.Profile.d.tournament.progress.marks, before + 15 + 50);
    h.click('back');
    assert.equal(a.screen, 'menu');
  }
});

test('FTUE keeps new and signed-out players offline until they use a cloud feature', async t => {
  let loginCalls = 0;
  const h = loadGame({
    firstVisit: true,
    showAnnouncement: true,
    wxOverrides: {
      login({ success }) { loginCalls++; success({ code: 'silent-code' }); },
      cloud: { init: async () => {}, callContainer: async () => ({ statusCode: 503, data: { message: 'offline' } }) },
    },
  });
  t.after(() => h.app.destroy());
  assert.equal(h.app.screen, 'menu', 'brand-new user must not hit announcement wall');
  assert.equal(h.app.guideCue, 'welcome');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(loginCalls, 0, 'the introductory lesson does not need a cloud account');

  // Signed-out user does NOT auto-login on relaunch
  let loginCalls2 = 0;
  const h2 = loadGame({
    storage: new Map([['yuyue.cloud.signedOut', 'true']]),
    wxOverrides: { login() { loginCalls2++; } },
  });
  t.after(() => h2.app.destroy());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(loginCalls2, 0);
});
