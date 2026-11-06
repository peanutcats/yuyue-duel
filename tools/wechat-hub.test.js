'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

test('home routes to story, free battle hub, friend duel, characters and the armory; each page goes back home', () => {
  const h = loadGame(), { app } = h;
  for (const [id, screen] of [['story', 'story'], ['battle', 'battle'], ['friend', 'friend'], ['team', 'team'], ['armory', 'gear'], ['codex', 'codex'], ['help', 'help'], ['settings', 'settings']]) {
    app.show('menu'); h.frames(); h.click(id); assert.equal(app.screen, screen, id);
    h.click('back'); assert.equal(app.screen, 'menu', id + ' back');
  }
  h.click('profile-card'); assert.equal(app.screen, 'team'); assert.equal(app.gearTabTeam, 'gear');
  h.click('back'); assert.equal(app.screen, 'menu');
  app.destroy();
});

test('free battle hub merges quick match, the training ground and drills; leaving a match returns to the hub', () => {
  const h = loadGame(), { app } = h;
  h.click('battle');
  for (const [id, screen] of [['ai', 'ai'], ['practice', 'practice'], ['drills', 'drills']]) {
    h.click(id); assert.equal(app.screen, screen); h.click('back'); assert.equal(app.screen, 'battle', screen + ' back');
  }
  // 训练场里打开的专项课程返回训练场
  h.click('practice'); h.click('drills'); h.click('back'); assert.equal(app.screen, 'practice'); h.click('back');
  h.click('battle-loadout'); assert.equal(app.screen, 'team'); h.click('back'); assert.equal(app.screen, 'battle');
  h.click('battle-quick'); assert.equal(app.mode, 'ai'); assert.equal(app.screen, null);
  app.quit(); assert.equal(app.screen, 'battle');
  app.startLocal(); app.quit(); assert.equal(app.screen, 'friend');
  app.destroy();
});

test('armory: browse every category, preview locked gear without equipping it, equip owned gear, tune tension', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h, p = YY.Profile;
  app.show('menu'); h.frames(); h.click('armory'); assert.equal(app.gearCat, 'racket');
  for (const cat of ['racket', 'string', 'tension', 'shoe']) { h.click('gcat-' + cat); assert.equal(app.gearCat, cat); h.frames(3); }
  h.click('gcat-racket');
  // 未解锁：可预览，但装备按钮不可用
  h.click('gitem-r_heavy'); assert.equal(app.gearPick.racket, 'r_heavy');
  assert.ok(app.ui.buttons.find(b => b.id === 'gear-equip').disabled); assert.equal(p.sel.racket, 'r_basic');
  // 已解锁：装备后写入存档
  p.unlock('gear', 'r_heavy'); h.click('gear-equip'); assert.equal(p.sel.racket, 'r_heavy');
  assert.ok(app.ui.buttons.find(b => b.id === 'gear-equip').disabled, 'already equipped');
  h.click('gcat-shoe'); h.click('gitem-sh_run'); h.click('gear-equip'); assert.equal(p.sel.shoe, 'sh_run');
  // 磅数：未学会前锁定，学会后预设与精调都生效
  h.click('gcat-tension'); h.click('tpre-29'); assert.equal(p.sel.tension, 24);
  assert.ok(app.ui.buttons.find(b => b.id === 'tension-plus').disabled, 'tension locked until story 2-2');
  p.unlock('feat', 'tension'); h.click('tpre-29'); assert.equal(p.sel.tension, 29); h.click('tension-plus'); assert.equal(p.sel.tension, 30);
  h.click('tension-minus'); h.click('tpre-21'); assert.equal(p.sel.tension, 21);
  // 角色装备页的器械槽位直接定位到对应分类
  app.show('team'); h.frames(); h.click('tab-gear'); h.click('slot-string'); assert.equal(app.screen, 'gear'); assert.equal(app.gearCat, 'string');
  h.click('back'); assert.equal(app.screen, 'team');
  app.destroy();
  const next = loadGame({ storage }); assert.equal(next.YY.Profile.sel.racket, 'r_heavy'); assert.equal(next.YY.Profile.sel.shoe, 'sh_run'); assert.equal(next.YY.Profile.sel.tension, 21); next.app.destroy();
});

test('every gear item has dedicated art metadata, and the new pages stay inside safe bounds on phones and tablets', () => {
  const h0 = loadGame(), GA = h0.app.ui.GA;
  for (const [cat, list] of Object.entries(h0.YY.GEAR)) for (const item of list) {
    const meta = GA.ART[cat][item.id]; assert.ok(meta, item.id); assert.ok(GA.TIERS[meta.tier], item.id); assert.ok(meta.tag, item.id);
  }
  h0.app.destroy();
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768], [1280, 720]]) {
    const h = loadGame({ width, height, safe: true }), { app } = h, u = app.ui;
    const pages = [['menu'], ['battle'], ['friend'], ['team', 'skills'], ['team', 'gear'], ['team', 'stats'], ['gear', 'racket'], ['gear', 'string'], ['gear', 'tension'], ['gear', 'shoe'], ['story']];
    for (const [screen, sub] of pages) {
      if (screen === 'team') app.gearTabTeam = sub; if (screen === 'gear') app.gearCat = sub;
      app.show(screen); h.frames(2);
      for (const b of u.buttons.filter(b => !b.disabled && b.h > 0)) assert.ok(b.x >= -1 && b.x + b.w <= u.W + 1 && b.y >= -1 && b.y + b.h <= u.H + 1, `${width}x${height} ${screen}/${sub} ${b.id}`);
      // 主页右上角的微信胶囊区域不能放按钮
      if (screen === 'menu') for (const b of u.buttons) assert.ok(!(b.x + b.w > u.capL && b.y < u.capB), `${width} menu ${b.id} under capsule`);
    }
    app.destroy();
  }
});
