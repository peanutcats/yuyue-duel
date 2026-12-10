'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

test('home routes to tournaments, free battle, friend duels, characters and the armory; each page goes back home', () => {
  const h = loadGame(), { app } = h;
  for (const [id, screen] of [['tournament', 'tournament'], ['battle', 'battle'], ['friend', 'friend'], ['profile-card', 'team'], ['armory', 'gear'], ['settings', 'settings']]) {
    app.show('menu'); h.frames(); h.click(id); assert.equal(app.screen, screen, id);
    h.click('back'); assert.equal(app.screen, 'menu', id + ' back');
  }
  h.click('battle'); h.click('story'); h.click('story-codex'); assert.equal(app.screen, 'codex'); h.click('back'); assert.equal(app.screen, 'story'); h.click('back'); assert.equal(app.screen,'battle'); h.click('back');
  h.click('settings'); h.click('help'); assert.equal(app.screen, 'help'); h.click('back'); assert.equal(app.screen, 'settings'); h.click('back');
  assert.equal(app.screen, 'menu');
  app.destroy();
});

test('free battle hub links to quick match, training and drills; its quick-start match returns to quick setup', () => {
  const h = loadGame(), { app } = h;
  h.click('battle');
  for (const [id, screen] of [['ai', 'ai'], ['practice', 'practice'], ['drills', 'academy']]) {
    h.click(id); assert.equal(app.screen, screen); h.click('back'); assert.equal(app.screen, 'battle', screen + ' back');
  }
  // 专项课程统一从自由对战进入，训练场不再重复入口。
  h.click('practice'); assert.ok(!app.ui.buttons.some(b=>b.id==='drills')); h.click('back');
  h.click('battle-loadout'); assert.equal(app.screen, 'team'); h.click('back'); assert.equal(app.screen, 'battle');
  h.click('battle-quick'); assert.equal(app.mode, 'ai'); assert.equal(app.screen, null);
  h.click('pause'); h.click('quit'); assert.equal(app.screen, 'ai');
  h.click('back'); assert.equal(app.screen, 'battle');
  app.startLocal(); app.quit(); assert.equal(app.screen, 'friend');
  app.destroy();
});

test('armory: browse every category, freely equip any gear and tension; story keeps its unlock gates', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h, p = YY.Profile;
  app.show('menu'); h.frames();  h.click('armory'); assert.equal(app.gearCat, 'racket');
  assert.equal(app.ui.picker, null);
  const list = app.ui.regions.find(r => r.id === 'glist');
  const detail = app.ui.regions.find(r => r.id === 'gear-description');
  assert.ok(list.x + list.w < detail.x, 'standalone armory leaves space between the list and details for the equipment stand');
  for (const cat of ['racket', 'string', 'tension', 'shoe']) { h.click('gcat-' + cat); assert.equal(app.gearCat, cat); h.frames(3); }
  h.click('gcat-racket');
  // 未解锁的器械也能直接装备（自由搭配），故事模式里以入门款代替
  h.click('gitem-r_heavy'); assert.equal(app.gearPick.racket, 'r_heavy'); assert.ok(!p.has('gear', 'r_heavy'));
  h.click('gear-equip'); assert.equal(p.sel.racket, 'r_heavy'); assert.equal(p.gear().racket, 'r_heavy'); assert.equal(p.storyGear().racket, 'r_basic');
  assert.ok(app.ui.buttons.find(b=>b.id==='gear-equip').disabled);
  p.unlock('gear', 'r_heavy'); assert.equal(p.storyGear().racket, 'r_heavy');
  h.click('gcat-shoe'); h.click('gitem-sh_stable'); h.click('gear-equip'); assert.equal(p.sel.shoe, 'sh_stable');
  // 磅数：20–30 随时可调；故事里学会磅数前仍按 24 磅计
  h.click('gcat-tension'); h.click('tpre-29'); assert.equal(p.gear().tension,29); h.click('tension-plus'); assert.equal(p.sel.tension,30);
  assert.ok(app.ui.buttons.find(b => b.id === 'tension-plus').disabled, 'max 30'); assert.equal(p.storyGear().tension, 24);
  p.unlock('feat', 'tension'); assert.equal(p.storyGear().tension, 30);
  h.click('tension-minus'); h.click('tpre-21'); assert.equal(p.gear().tension,21); h.click('tension-minus');assert.equal(p.sel.tension,20);
  assert.ok(app.ui.buttons.find(b => b.id === 'tension-minus').disabled, 'min 20');
  // 角色装备页的器械槽位直接定位到对应分类
  app.show('team'); h.frames(); h.click('tab-gear'); h.click('slot-string'); assert.equal(app.screen, 'gear'); assert.equal(app.gearCat, 'string');
  h.click('back'); assert.equal(app.screen, 'team');
  // 器械库里切换角色：给另一位角色换装，不影响当前出战角色
  app.openArmory('racket'); h.frames(); const me = app.gearChar; h.click('gchar-next'); assert.notEqual(app.gearChar, me);
  const other = app.gearChar; h.click('gitem-r_flex'); h.click('gear-equip');
  assert.equal(p.gear(other).racket, 'r_flex'); assert.equal(p.sel.racket, 'r_heavy'); assert.equal(p.gear(me).racket, 'r_heavy');
  h.click('gchar-prev'); assert.equal(app.gearChar, me);
  app.destroy();
  const next = loadGame({ storage }); assert.equal(next.YY.Profile.sel.racket, 'r_heavy'); assert.equal(next.YY.Profile.sel.shoe, 'sh_stable'); assert.equal(next.YY.Profile.sel.tension, 20);
  assert.equal(next.YY.Profile.gear(other).racket, 'r_flex'); next.app.destroy();
});

test('every gear item has dedicated art metadata, and the new pages stay inside safe bounds on phones and tablets', () => {
  const h0 = loadGame(), GA = h0.app.ui.GA;
  for (const [cat, list] of Object.entries(h0.YY.GEAR)) for (const item of list) {
    const meta = GA.ART[cat][item.id]; assert.ok(meta, item.id); assert.ok(GA.TIERS[meta.tier], item.id); assert.ok(meta.tag, item.id);
  }
  h0.app.destroy();
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768], [1280, 720]]) {
    const h = loadGame({ width, height, safe: true }), { app } = h, u = app.ui;
    const pages = [['menu'], ['battle'], ['ai'], ['duo'], ['friend'], ['team', 'skills'], ['team', 'gear'], ['team', 'stats'], ['gear', 'racket'], ['gear', 'string'], ['gear', 'tension'], ['gear', 'shoe'], ['story']];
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
