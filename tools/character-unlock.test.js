'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');

const plain = v => JSON.parse(JSON.stringify(v));

test('roster unlock partition covers all 24 heroes and restricts fresh saves to 3 starters', t => {
  const h = loadGame();
  t.after(() => h.app.destroy());
  const { app, YY: Y } = h;
  const starters = ['dingding', 'canglan', 'lingfeng'];
  assert.deepEqual([...Y.CHAR_STARTERS], starters);
  assert.deepEqual([...Y.Profile.ownedChars()], starters);
  assert.deepEqual([...app.quickOwned()], starters);
  assert.deepEqual([...Y.CupTrial.roster(Y.Profile.d.tournament.progress)], starters);
  assert.equal(app.myChar(), 'dingding');

  const prices = Object.keys(Y.CHAR_PRICES);
  const cups = [...Y.CHAR_CUP_IDS];
  assert.equal(starters.length, 3);
  assert.equal(prices.length, 18);
  assert.equal(cups.length, 4);
  assert.deepEqual(new Set(cups), new Set(['muqiu', 'linyu', 'xiaoguan', 'tianchu']));
  const union = new Set([...starters, ...prices, ...cups]);
  assert.equal(union.size, 25);
  assert.deepEqual(union, new Set(Y.CHARS.map(c => c.id)));
  for (const id of ['ruibao', 'houzi', 'bobo', 'ranran', 'xiaohong', 'lu', 'laochen', 'miaomiao', 'mage', 'pupil']) assert.equal(Y.CHAR_PRICES[id], 150);
  for (const id of ['xingxing', 'zhu', 'guoge', 'nan', 'zhuzhu', 'sun']) assert.equal(Y.CHAR_PRICES[id], 250);
  for (const id of ['dong', 'tengzong']) assert.equal(Y.CHAR_PRICES[id], 350);
});

test('legacy characters and current choice survive rosterV2 migration and repeated cleaning', t => {
  const legacyProfile = {
    v: 6,
    chars: ['dingding', 'zhuzhu', 'sun', 'dong', 'pupil', 'linyu', 'muqiu', 'xiaoguan'],
    sel: { char: 'zhuzhu', racket: 'r_light', string: 's_dur', tension: 24, shoe: 'sh_light' },
    tournament: { progress: { riskBoss: 3, champions: ['dingding'] } },
  };
  const storage = new Map([['yuyue.sixteen.profile', JSON.stringify(legacyProfile)]]);
  const h = loadGame({ storage });
  t.after(() => h.app.destroy());
  const { YY: Y } = h;
  assert.equal(Y.Profile.d.rosterV, 2);
  assert.deepEqual(new Set(Y.Profile.ownedChars()),new Set([...Y.CHAR_STARTERS,...legacyProfile.chars]));
  assert.equal(Y.Profile.sel.char, 'zhuzhu');
  assert.deepEqual(plain(Y.Profile.clean(Y.Profile.d)),plain(Y.Profile.d));
  assert.equal(Y.Profile.has('char', 'muqiu'), true);
});

test('marks shop deducts 羽印, blocks insufficient/duplicate/cup-only buys, and persists across CloudSave', async t => {
  const storage = new Map();
  const h = loadGame({ storage });
  t.after(() => h.app.destroy());
  const { YY: Y, app } = h;

  assert.equal(Y.Profile.buyChar('dingding').reason, 'owned');
  assert.equal(Y.Profile.buyChar('ruibao').reason, 'insufficient_marks');
  Y.Profile.d.tournament.progress.marks = 99999;
  for (const cupId of ['muqiu', 'linyu', 'xiaoguan', 'tianchu']) {
    const res = Y.Profile.buyChar(cupId);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'cup_only');
    assert.equal(Y.Profile.d.tournament.progress.marks, 99999);
  }

  Y.Profile.d.tournament.progress.marks = 300;
  const r1 = Y.Profile.buyChar('ruibao');
  assert.deepEqual(plain(r1), { ok: true, id: 'ruibao', price: 150, marks: 150 });
  assert.equal(Y.Profile.buyChar('ruibao').reason, 'owned');
  assert.equal(Y.Profile.d.tournament.progress.marks, 150);

  const r2 = Y.Profile.buyChar('pupil');
  assert.deepEqual(plain(r2), { ok: true, id: 'pupil', price: 150, marks: 0 });
  assert.ok(Y.Profile.choose('char', 'pupil'));
  assert.equal(app.myChar(), 'pupil');

  const reloaded = loadGame({ storage });
  t.after(() => reloaded.app.destroy());
  assert.equal(reloaded.YY.Profile.has('char', 'ruibao'), true);
  assert.equal(reloaded.YY.Profile.has('char', 'pupil'), true);
  assert.equal(reloaded.YY.Profile.d.tournament.progress.marks, 0);
  assert.equal(reloaded.app.myChar(), 'pupil');

  const svc = new Accounts({ store: new SQLiteStore(':memory:'), exchange: async () => ({ openid: 'unlock-test', key: 'k' }) });
  t.after(() => svc.close());
  const session = await svc.authenticate((await svc.login('code')).token);
  const res = await svc.write(session, { baseRevision: 0, save: app.account.capture() });
  assert.ok(res.save.profile.chars.includes('ruibao'));
  assert.ok(res.save.profile.chars.includes('pupil'));
  assert.equal(res.save.profile.rosterV, 2);
});

test('all four tournament-exclusive characters enforce strict milestone thresholds', t => {
  const h = loadGame();
  t.after(() => h.app.destroy());
  const { YY: Y } = h;
  const meta = Y.Profile.d.tournament.progress;

  // muqiu: riskBoss >= 3
  meta.riskBoss = 2;
  assert.equal(Y.Profile.has('char', 'muqiu'), false);
  meta.riskBoss = 3;
  assert.equal(Y.Profile.has('char', 'muqiu'), true);

  // linyu: champions.length >= 3
  meta.champions = ['dingding', 'canglan'];
  assert.equal(Y.Profile.has('char', 'linyu'), false);
  meta.champions = ['dingding', 'canglan', 'lingfeng'];
  assert.equal(Y.Profile.has('char', 'linyu'), true);

  // xiaoguan: open/masters best >= 9 AND distinctBoss >= 4
  meta.series.rookie.best = 9;
  meta.bossNames = ['A', 'B', 'C', 'D'];
  meta.distinctBoss = 4;
  assert.equal(Y.Profile.has('char', 'xiaoguan'), false, 'rookie clear alone does not unlock xiaoguan');
  meta.series.open.best = 9;
  meta.bossNames = ['A', 'B', 'C'];
  meta.distinctBoss = 3;
  assert.equal(Y.Profile.has('char', 'xiaoguan'), false, 'requires 4 distinct guardians');
  meta.bossNames = ['A', 'B', 'C', 'D'];
  meta.distinctBoss = 4;
  assert.equal(Y.Profile.has('char', 'xiaoguan'), true);

  // tianchu: braveBest >= 9
  meta.braveBest = 8;
  assert.equal(Y.Profile.has('char', 'tianchu'), false);
  meta.braveBest = 9;
  assert.equal(Y.Profile.has('char', 'tianchu'), true);
});

test('gallery, quick-match, room pickers, and free-trial modes behave cleanly across viewports', t => {
  for (const [width, height] of [[667, 375], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true });
    t.after(() => h.app.destroy());
    const { app, YY: Y } = h;

    // Gallery: insufficient marks routes to retention; sufficient marks buys in place
    app.show('team');
    h.click('char-xiaohong');
    assert.ok(app.ui.buttons.some(b => b.id === 'unlock-char'));
    h.click('unlock-char');
    assert.ok(app.ui.activeDialog);
    h.click('dialog-submit');
    assert.equal(app.screen, 'retention');

    // Give 150 羽印 and purchase 小红 in Gallery
    Y.Profile.d.tournament.progress.marks = 150;
    app.show('team');
    h.click('char-xiaohong');
    h.click('unlock-char');
    h.click('dialog-submit');
    assert.equal(app.ui.rewardCelebration?.kind, 'char');
    assert.equal(app.ui.rewardCelebration?.id, 'xiaohong');
    h.click('cel-close');
    assert.equal(Y.Profile.has('char', 'xiaohong'), true);
    assert.equal(Y.Profile.d.tournament.progress.marks, 0);
    assert.equal(app.myChar(), 'xiaohong');

    // Cup-exclusive character in Gallery links to Tournament
    h.click('team-filter-技巧');
    h.click('char-tianchu');
    h.click('unlock-char');
    assert.ok(app.ui.activeDialog.title.includes('田楚'));
    h.click('dialog-submit');
    assert.equal(app.screen, 'tournament');
    app.teamFilter = '全部';

    // Quick battle: opponent picker & training remain unlocked for all 24
    app.show('ai');
    h.click('opp-choose');
    h.click('roster-tianchu');
    h.click('roster-confirm');
    assert.equal(app.quick.opp, 'tianchu');
    app.show('practice');
    h.click('train-char-xiaohong');
    assert.equal(app.trainDraft.char, 'xiaohong');
    app.setTrain('char', 'tianchu');
    assert.equal(app.trainDraft.char, 'tianchu');

    // Quick battle player picker allows unlocking with 羽印 inline
    Y.Profile.d.tournament.progress.marks = 150;
    app.show('ai');
    h.click('me-choose');
    h.click('roster-ruibao');
    h.click('roster-confirm');
    assert.ok(app.ui.activeDialog.title.includes('瑞宝'));
    h.click('dialog-submit');
    assert.equal(app.ui.rewardCelebration?.kind, 'char');
    h.click('cel-close');
    assert.equal(Y.Profile.has('char', 'ruibao'), true);
    assert.equal(app.myChar(), 'ruibao');

    // Room character picker enforces ownership and lets affordable characters unlock inline
    app.net.player = 0;
    app.net.status = 'connected';
    app.net.features = ['gear-v1'];
    app.net.awaitingWelcome = false;
    const sent = [];
    app.net.send = x => sent.push(x);
    app.roomState = {
      phase: 'lobby',
      revision: 2,
      venue: 'arena',
      rules: { ...Y.matchFormat(7), skills: true },
      players: [{ char: 'dingding', connected: true }, { char: 'canglan', connected: true }],
    };
    app.show('lobby');
    Y.Profile.d.tournament.progress.marks = 150;
    h.click('room-character');
    h.click('roster-bobo');
    assert.equal(app.ui.buttons.find(b => b.id === 'roster-confirm').disabled, false);
    h.click('roster-confirm');
    assert.ok(app.ui.activeDialog.title.includes('波波'));
    h.click('dialog-submit');
    assert.equal(app.ui.rewardCelebration?.kind, 'char');
    h.click('cel-close');
    assert.equal(Y.Profile.has('char', 'bobo'), true);
    assert.equal(sent.at(-1).char, 'bobo');
  }
});
