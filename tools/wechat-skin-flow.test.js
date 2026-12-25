'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { tournamentSkins } = require('../minigame/src/skin-catalog');

function game(t, options) {
  const h = loadGame(options);
  t.after(() => h.app.destroy());
  return h;
}

function backThrough(h, ...screens) {
  for (const screen of screens) {
    h.click('back');
    assert.equal(h.app.screen, screen);
  }
  assert.deepEqual([...h.app.pageTrail], ['menu']);
}

test('Tide previews return through check-in once, including when the wardrobe was already in the trail', t => {
  const h = game(t), a = h.app;
  for (const steps of [
    ['retention'],
    ['announcement', 'announcement-tide', 'forge-action'],
    ['profile-card', 'char-canglan', 'team-skin', 'skin-card-tide', 'forge-action'],
  ]) {
    for (const id of steps) h.click(id);
    for (let i = 0; i < 3; i++) {
      h.click('retention-tide-preview');
      assert.equal(a.ui.forgeState.selected.id, 'tide');
      assert.equal(a.screen, 'forge');
      h.click(i === 1 ? 'forge-action' : 'back');
      assert.equal(a.screen, 'retention');
      assert.equal(a.ui.retentionTab, 'checkin');
    }
    if (steps[0] === 'retention') backThrough(h, 'menu');
    else backThrough(h, steps[0] === 'announcement' ? 'announcement' : 'team', 'menu');
  }
});

test('cup skin detail preserves the cabinet, wardrobe, and insufficient marks routes', t => {
  const h = game(t), a = h.app, p = h.YY.Profile.d;
  p.skins = { tempest: 'on' };
  a.show('tournament');
  h.click('cup-cabinet');
  h.click('cabinet-prism-skin');
  h.click('cup-skin-cta-tempest');
  assert.equal(a.ui.forgeState.selected.id, 'tempest');
  h.click('back');
  assert.equal(a.screen, 'cupSkins');
  h.click('cup-skin-cta-prism');
  assert.equal(a.ui.activeDialog.action, '去每日福利');
  h.click('dialog-submit');
  h.click('retention-tide-preview');
  backThrough(h, 'retention', 'cupSkins', 'cupCabinet', 'tournament', 'menu');
});

test('opening the ranking reward from the wardrobe and previewing again does not create a return loop', async t => {
  const h = game(t), a = h.app;
  a.account.user = { id: 'test' };
  a.account.token = 'local';
  a.account.request = async () => ({ kind: 'match', rows: [] });
  h.click('announcement');
  h.click('announcement-forge');
  await new Promise(setImmediate);
  h.click('forge-action');
  await new Promise(setImmediate);
  assert.equal(a.screen, 'leaderboard');
  h.click('rank-forge');
  backThrough(h, 'leaderboard', 'announcement', 'menu');
});

test('worn, unequipped, claimable and locked skins use the same state for cards, badges and claim actions', async t => {
  const h = game(t), a = h.app, p = h.YY.Profile.d, ac = a.account;
  const claims = [];
  ac.user = { id: 'player', luna: 'off' };
  ac.token = 'local';
  ac.flush = async () => {};
  ac.request = async (url, method, data) => { claims.push(data.skin); return { user: ac.user }; };
  p.skins = { prism: 'on' };
  p.tournament.records.masters.heroes = ['xiaohong', 'xingxing', 'ranran'];
  a.show('tournament');
  h.click('cup-prism-skin');
  const button = id => a.ui.buttons.find(b => b.id === 'cup-skin-cta-' + id);
  h.texts.length = 0;
  a.ui.draw();
  assert.ok(h.texts.includes('已穿戴') && h.texts.includes('已拥有'));
  assert.ok(h.texts.some(s => /已收集 2\/4.*1 款可领取/.test(s)));
  assert.deepEqual(tournamentSkins().map(s => button(s.id).label), ['去衣橱', '去衣橱', '立即领取', '挑战大师赛']);
  for (const s of tournamentSkins().filter(s => s.id !== 'vibe')) assert.equal(a.ui.claimCupSkin(s), false);
  assert.equal(ac.user.luna, 'off');
  const stale = button('vibe').onClick;
  h.click('cup-skin-cta-vibe');
  assert.equal(a.ui.rewardCelebration.id, 'vibe');
  h.click('cel-close');
  stale();
  await new Promise(setImmediate);
  assert.deepEqual(claims, ['vibe']);
  assert.ok(!a.ui.rewardCelebration);
  assert.equal(button('vibe').label, '去衣橱');
  h.click('cup-skin-cta-vibe');
  await a.ui.updateForge('claim');
  assert.ok(!a.ui.rewardCelebration);
  h.click('skin-card-classic');
  h.click('forge-action');
  h.click('back');
  assert.equal(p.skins.vibe, 'off');
  assert.equal(button('vibe').label, '去衣橱');
  assert.ok(!a.ui.buttons.some(b => b.label === '立即领取'));
  h.click('cup-skin-cta-tempest');
  assert.equal(a.screen, 'tournament');
  assert.equal(a.cupEntrant().hero, 'lingfeng');
  assert.equal(a.cupSeries, 'masters');
  assert.ok(!h.texts.some(s => /通关领3款皮肤/.test(s)));
});

test('day seven still grants marks without claiming a restored unequipped Tide again', t => {
  const h = game(t), a = h.app, p = h.YY.Profile.d;
  a.account.user = { id: 'player', tide: 'off' };
  p.retention.checkInDays = 6;
  const before = p.tournament.progress.marks;
  h.click('retention');
  h.click('retention-checkin-claim');
  assert.equal(p.tournament.progress.marks, before + 100);
  assert.equal(p.skins.tide, 'off');
  assert.equal(a.account.user.tide, 'off');
  assert.ok(!a.ui.rewardCelebration);
});

test('cup requirements fit above touch targets, scrolling from a button only reveals the rules', t => {
  for (const [width,height] of [[568,320],[667,375],[740,360],[844,390],[932,430],[1024,768]]) {
    const h = game(t, { width, height, safe: true }), a = h.app, ui = a.ui, g = ui.g;
    const text = [];
    const font = () => Number(g.font.match(/([\d.]+)px/)[1]);
    g.measureText = s => ({ width: [...s].reduce((n,c) => n + (c.charCodeAt(0) < 128 ? .55 : 1), 0) * font() });
    g.fillText = (s,x,y) => text.push({ s,x,y, bottom:y+font()/2, right:x+g.measureText(s).width });
    a.show('tournament');
    a.ui.openCupSkins();
    const inspect = () => {
      text.length = 0;
      ui.draw();
      const buttons = ui.buttons.filter(b => b.id.startsWith('cup-skin-cta-'));
      assert.equal(buttons.length, 4);
      for (const b of buttons) {
        assert.ok(b.h >= 35 && b.y + b.h <= ui.H, width + ' ' + b.id);
        const lines = text.filter(line => line.x >= b.x && line.x <= b.x + b.w &&
          /获取条件|羽印解锁|已解锁|通关大师难度/.test(line.s));
        assert.equal(lines.length, 3, width + ' ' + b.id);
        for (const line of lines) assert.ok(line.bottom < b.y && line.right <= b.x + b.w, width + ' ' + line.s);
      }
      return buttons[0];
    };
    const b = inspect(), region = ui.regions.find(r => r.id === 'cup-skins');
    if (width === 844 || width === 932) assert.ok(region.max > 0);
    if (width === 1024) assert.equal(region.max, 0);
    if (region.max > 0) {
      const x = b.x + b.w / 2, y = b.y + b.h / 2;
      h.touch('Start', [[3,x,y]]);
      h.touch('Move', [[3,x,y-100]]);
      h.touch('End', [[3,x,y-100]]);
      h.frames(2);
      assert.equal(ui.scroll[region.id], region.max);
      assert.ok(!ui.activeDialog && !ui.rewardCelebration);
      assert.equal(a.screen, 'cupSkins');
      assert.ok(inspect().y < b.y);
    }
    const rules = text.find(line => line.s.includes('羽冠试炼'));
    assert.ok(rules && rules.bottom <= region.y + region.h && !rules.s.includes('…'), width + ' shows full rules');
    h.click('cup-skin-cta-prism');
    assert.ok(ui.activeDialog);
    h.click('dialog-cancel');
    backThrough(h, 'tournament', 'menu');
  }
});

test('a stale room outfit cannot undo Classic for the local player or alter an opponent', t => {
  const h = game(t), a = h.app;
  for (const id of ['prism', 'luna', 'vibe', 'tempest', 'tide']) {
    const snapshot = { id: 'player', [id]: 'on' };
    h.YY.Profile.d.skins = { [id]: 'off' };
    assert.equal(a.localSkinIdentity(snapshot, 0)[id], 'off');
    assert.equal(a.localSkinIdentity(snapshot, 1), snapshot);
    assert.equal(snapshot[id], 'on');
  }
});

test('the talent list scrolls to complete high-level requirements without spending marks on drag', t => {
  const h = game(t, { width: 844, height: 390, safe: true }), a = h.app, ui = a.ui;
  const meta = h.YY.Profile.d.tournament.progress;
  meta.marks = 500;
  meta.talents = Object.fromEntries(h.YY.CupTrial.talentDefs.map(def => [def.id, 5]));
  a.cupSeries = 'masters';
  a.show('tournament');
  h.click('cup-codex');
  const region = ui.regions.find(r => r.id === 'cup-talents');
  assert.ok(region.max > 0);
  const b = ui.buttons.find(b => b.id === 'cup-talent-agility');
  const x = b.x + b.w / 2, y = b.y + b.h / 2;
  h.touch('Start', [[9,x,y]]);
  h.touch('Move', [[9,x,y-120]]);
  h.touch('End', [[9,x,y-120]]);
  h.frames(2);
  assert.equal(ui.scroll[region.id], region.max);
  assert.equal(meta.marks, 500);
  assert.ok(h.texts.some(s => s.includes('够球+6%')));
  assert.ok(h.texts.some(s => s.includes('最多+9能')));
  h.click('cup-talent-amulet');
  assert.equal(meta.talents.amulet, 6);
  assert.equal(meta.marks, 280);
  assert.ok(ui.buttons.find(b => b.id === 'cup-talent-amulet').disabled);
});
