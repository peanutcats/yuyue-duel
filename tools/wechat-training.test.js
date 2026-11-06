'use strict';
// 训练场（可调发球机、技能试用）与快速对战自选双方角色
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const plain = v => JSON.parse(JSON.stringify(v)), same = (a, b, msg) => assert.deepEqual(plain(a), plain(b), msg);

test('feeder: every shot type, landing zone, height and speed lands where asked and clears the net', () => {
  const h = loadGame(), { YY } = h, C = YY.C, zones = { front: [0.5, 1.8], mid: [2.3, 4.2], back: [4.7, 6.3] };
  for (const type of Object.keys(YY.FEED_TYPES)) for (const zone of ['auto', 'front', 'mid', 'back']) {
    const [lo, hi] = zone === 'auto' ? YY.FEED_TYPES[type].depth : zones[zone];
    for (const d of [lo, (lo + hi) / 2, hi]) for (const height of ['low', 'mid', 'high']) for (const speed of ['slow', 'mid', 'fast']) {
      const f = YY.feedShot(type, d, height, speed, null), r = YY.simulate(f.x, f.y, f.vx, f.vy, 6, false, false, null);
      const tag = [type, zone, d.toFixed(2), height, speed].join(' ');
      assert.ok(f.x > 0 && f.vx < 0, 'fed from the machine side toward the player: ' + tag);
      assert.ok(!r.netHit, 'clears the net: ' + tag);
      assert.ok(Math.abs(-r.landX - d) < 0.3, `lands ${(-r.landX).toFixed(2)} for ${tag}`);
    }
  }
  // 同一落点：「快」比「慢」更早到，「高弧」比「低弧」更高
  const t = s => YY.simulate(...Object.values(YY.feedShot('clear', 5.4, 'mid', s, null)).slice(0, 4), 6, false, false, null);
  assert.ok(t('fast').t < t('mid').t && t('mid').t < t('slow').t, 'speed setting changes flight time');
  const a = hgt => { const f = YY.feedShot('clear', 5.4, hgt, 'mid', null); return YY.simulate(f.x, f.y, f.vx, f.vy, 6, false, false, null).apex; };
  assert.ok(a('high') > a('mid') && a('mid') > a('low'), 'height setting changes the arc');
  assert.equal(C.HALF > 6, true);
  h.app.destroy();
});

test('training ground: pick any character, tune the feeder, free energy and stamina, skills usable', () => {
  const h = loadGame(), { app, YY } = h;
  h.click('battle'); h.click('practice'); assert.equal(app.screen, 'practice');
  assert.ok(app.ui.buttons.some(b => b.id === 'drills'), 'fixed drills remain one tap away');
  // 未解锁角色可以试用
  const locked = YY.CHARS.find(c => !YY.Profile.has('char', c.id));
  while (app.trainDraft.char !== locked.id) h.click('train-next');
  h.click('train-type-smash'); h.click('train-depth-mid'); h.click('train-speed-fast'); h.click('train-gap-fast'); h.click('train-freeStamina');
  same(YY.cleanTrain(app.settings.train), { ...YY.TRAIN_DEFAULT, char: locked.id, type: 'smash', depth: 'mid', speed: 'fast', gap: 'fast', freeStamina: true }, 'setup changes are saved immediately');
  h.click('train-start');
  assert.equal(app.mode, 'practice'); assert.equal(app.screen, null); assert.ok(app.practice instanceof YY.Training);
  const m = app.match, me = m.players[0];
  assert.equal(app.R.lookOf(m, 0).name, YY.lookOf(locked.id).name);
  assert.ok(m.skillsOn); same(me.kit.act, YY.Profile.kit(locked.id));
  me.energy = 0; me.stamina = 3; h.frames(2);
  assert.equal(me.energy, 100, 'no skill cost'); assert.equal(me.stamina, YY.C.STAM_MAX, 'unlimited stamina');
  // 发球机按设置出球
  let fed = null;
  for (let i = 0; i < 400 && !fed; i++) { h.frames(); if (m.shuttle.live && m.shuttle.lastHitter === 1) fed = { ...m.shuttle }; }
  assert.ok(fed, 'machine feeds'); assert.equal(app.practice.lastKind, 'smash');
  assert.ok(fed.vy < 2, 'smash setting feeds a descending ball');
  // 不接球：落地后计一次尝试，继续下一球
  for (let i = 0; i < 600 && app.practice.att < 1; i++) h.frames();
  assert.equal(app.practice.att, 1); assert.match(app.practice.msg, /没接到/);
  // 技能在训练场可以直接试用（能量始终满）
  app.match.useSkill(me, 0); h.frames();
  assert.equal(me.energy, 100);
  app.destroy();
});

test('training overlay: change feeder live, or switch character / skills which re-enters the court', () => {
  const h = loadGame(), { app, YY } = h;
  app.startTraining({ char: 'lingfeng', type: 'clear' }); h.frames(5);
  const first = app.match;
  h.click('train-open'); assert.equal(app.screen, 'trainer'); assert.ok(app.paused);
  h.click('train-type-net'); h.click('train-hint');
  assert.equal(app.practice.cfg.type, 'clear', 'draft only until applied');
  h.click('train-apply');
  assert.equal(app.screen, null); assert.ok(!app.paused); assert.equal(app.match, first, 'feeder changes keep the session');
  assert.equal(app.practice.cfg.type, 'net'); assert.equal(app.practice.cfg.hint, false);
  // 关闭不保存
  h.click('train-open'); h.click('train-type-drop'); h.click('back'); assert.equal(app.practice.cfg.type, 'net');
  // 换角色：重新入场
  h.click('train-open'); h.click('train-next'); const next = app.trainDraft.char; h.click('train-apply');
  assert.notEqual(app.match, first); assert.equal(app.practice.cfg.char, next); assert.equal(app.screen, null);
  // 换技能：同样重新入场并带上新组合
  const acts = YY.char(next).acts, want = [acts[2], acts[0]];
  h.click('train-open'); h.click('train-kit'); assert.ok(app.ui.picker);
  app.ui.picker.sel = want.slice(); h.click('kit-ok'); h.click('train-apply');
  same(app.match.players[0].kit.act, want);
  // 关掉技能：比赛里没有技能键
  h.click('train-open'); h.click('train-skills'); h.click('train-apply');
  assert.ok(!app.match.skillsOn); assert.ok(!app.ui.controls.some(c => c.action === 'skill'));
  // 暂停菜单也能打开训练设置；离开后回到训练场页面
  app.togglePause(); h.click('trainer-pause'); assert.equal(app.screen, 'trainer');
  h.click('back'); app.togglePause(); h.click('quit'); assert.equal(app.screen, 'practice');
  // 重新开始沿用当前训练设置
  app.startTraining(); app.restart(); assert.ok(app.practice instanceof YY.Training);
  app.destroy();
});

test('pre-serve skills can be tried while the machine is waiting between feeds', () => {
  const h = loadGame(), { app, YY } = h;
  YY.Profile.setKit('xiaohong', ['pingyi', 'fanshe']);
  app.startTraining({ char: 'xiaohong', gap: 'slow' });
  const m = app.match, me = m.players[0];
  h.frames(1); assert.equal(m.phase, 'idle'); assert.equal(me.energy, 100);
  assert.ok(m.useSkill(me, 0), 'coordinate shift works before the feed');
  assert.equal(m.sk.shift, 1);
  // 一球结束后回合规则复原
  for (let i = 0; i < 900 && !(app.practice.att >= 1 && m.phase === 'idle'); i++) h.frames();
  h.frames(2); assert.equal(m.sk.shift, 0);
  app.destroy();
});

test('quick match: choose your character, the AI character and both skill kits; settings persist', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h;
  YY.Profile.unlock('char', 'ranran');
  h.click('battle'); h.click('ai'); assert.equal(app.screen, 'ai');
  assert.equal(app.quick.opp, 'random');
  // 自己：只能在已解锁角色中切换，同时成为出战角色
  const owned = app.quickOwned(); h.click('me-next');
  assert.equal(YY.Profile.sel.char, owned[1]);
  // 对手：任意角色（不与自己相同）
  while (app.quick.opp !== 'xingxing') h.click('opp-next');
  h.click('opp-kit'); assert.equal(app.ui.picker.char, 'xingxing');
  app.ui.picker.sel = ['zhongli', 'xingmen']; h.click('kit-ok');
  same(app.quick.kit, ['zhongli', 'xingmen']);
  h.click('level-hard');
  h.click('ai-start');
  const m = app.match;
  assert.equal(app.mode, 'ai'); assert.equal(app.level, 'hard');
  assert.equal(app.R.lookOf(m, 1).name, YY.lookOf('xingxing').name);
  assert.equal(app.R.lookOf(m, 0).name, YY.lookOf(owned[1]).name);
  same(m.players[1].kit.act, ['zhongli', 'xingmen']);
  // 再来一局沿用同一设置
  app.restart(); assert.equal(app.R.lookOf(app.match, 1).name, YY.lookOf('xingxing').name); same(app.match.players[1].kit.act, ['zhongli', 'xingmen']);
  // 换对手后技能回到随机；切到和对手相同的角色时对手改为随机
  app.quit(); h.click('ai'); h.click('opp-kit-random'); assert.equal(app.quick.kit, null);
  app.quick.opp = owned[0]; app.saveQuick(); YY.Profile.choose('char', owned[0]); app.show('ai'); assert.equal(app.quick.opp, 'random');
  app.quick.opp = 'xingxing'; app.saveQuick(); app.destroy();
  const next = loadGame({ storage });
  assert.equal(next.app.quick.opp, 'xingxing'); assert.equal(next.app.quick.level, 'hard');
  next.app.destroy();
});

test('random opponent still works, and corrupt saved setups fall back safely', () => {
  const storage = new Map([['yuyue.settings', JSON.stringify({ quick: { opp: '<bad>', kit: ['x'], level: 'insane' }, train: { char: 'nobody', type: 'laser', freeEnergy: 'yes' } })]]);
  const h = loadGame({ storage }), { app, YY } = h;
  same(app.quick, { level: 'normal', opp: 'random', kit: null });
  same(app.trainCfg, { ...YY.TRAIN_DEFAULT });
  for (let i = 0; i < 5; i++) { app.startQuick(); assert.notEqual(app.R.lookOf(app.match, 1).name, app.R.lookOf(app.match, 0).name); }
  app.destroy();
});

test('training and quick-match pages fit common screens without overlapping controls', () => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768], [2400 / 3, 1080 / 3]]) {
    const h = loadGame({ width, height, safe: true }), { app } = h, ui = app.ui;
    const check = (name) => {
      ui.draw(); const list = ui.buttons.filter(b => b.h > 0);
      for (const b of list) {
        assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= ui.W + 1 && b.y + b.h <= ui.H + 1, `${name} ${b.id} stays on screen at ${width}x${height}`);
        assert.ok(b.w >= 30 && b.h >= 28, `${name} ${b.id} is finger sized at ${width}x${height}`);
      }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const overlap = a.x < b.x + b.w - .5 && b.x < a.x + a.w - .5 && a.y < b.y + b.h - .5 && b.y < a.y + a.h - .5;
        assert.ok(!overlap, `${name}: ${a.id} overlaps ${b.id} at ${width}x${height}`);
      }
    };
    app.show('practice'); check('training setup');
    app.show('ai'); check('quick match');
    app.quick.opp = 'zhu'; app.quick.kit = ['jiezou', 'biaozhi']; check('quick match with fixed opponent');
    app.show('drills'); check('drills');
    app.startTraining(); h.frames(2); h.click('train-open'); check('training overlay');
    app.destroy();
  }
});
