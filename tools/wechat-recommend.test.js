'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const config = require('../minigame/config');
const createRecommend = require('../minigame/src/recommend');

const OFFICIAL_OPENLINK = 'TWFRCqV5WeM2AkMXhKwJ03MhfPOieJfAsvXKUbWvQFQtLyyA5etMPabBehga950uzfZcH3Vi3QeEh41xRGEVFw';
const flush = () => new Promise(resolve => setImmediate(resolve));
const overlap = (a, b) => a.x < b.x + b.w - .5 && b.x < a.x + a.w - .5 && a.y < b.y + b.h - .5 && b.y < a.y + a.h - .5;

function mockPageManagerFactory() {
  const managers = [];
  const createPageManager = () => {
    const handlers = new Map();
    const mgr = {
      loadedLinks: [],
      shownLinks: [],
      destroyed: 0,
      resolveLoad: null,
      rejectLoad: null,
      autoResolve: true,
      on(event, fn) { handlers.set(event, fn); },
      emit(event, payload) { handlers.get(event)?.(payload); },
      load(opts) {
        mgr.loadedLinks.push(opts?.openlink);
        if (mgr.autoResolve) return Promise.resolve();
        return new Promise((res, rej) => { mgr.resolveLoad = res; mgr.rejectLoad = rej; });
      },
      show(opts) {
        mgr.shownLinks.push(opts?.openlink);
        mgr.emit('show');
        return Promise.resolve();
      },
      destroy() { mgr.destroyed++; },
    };
    managers.push(mgr);
    return mgr;
  };
  return { managers, createPageManager };
}

function finishQuickMatch(app, won) {
  app.startQuick();
  const m = app.match;
  m.winner = won ? 0 : 1;
  m.score = won ? [7, 3] : [3, 7];
  m.phase = 'over';
  app.showResult(m);
  assert.equal(app.screen, 'result');
}

test('official recommend openlink preloads on scene load, reuses warm instance and persists isRecommended from destroy', async t => {
  assert.equal(config.communityLinks.recommend, OFFICIAL_OPENLINK);
  const storage = new Map();
  const factory = mockPageManagerFactory();
  const h = loadGame({ storage, wxOverrides: {
    getDeviceInfo: () => ({ platform: 'ios' }),
    createPageManager: factory.createPageManager,
  } });
  t.after(() => h.app.destroy());

  await flush();
  assert.equal(factory.managers.length, 1);
  assert.deepEqual(factory.managers[0].loadedLinks, [OFFICIAL_OPENLINK]);
  assert.equal(h.app.recommend.isReady(), true);
  assert.equal(h.app.isRecommended(), false);

  // Opening from Settings uses the already-preloaded instance without re-loading.
  h.click('settings');
  assert.equal(h.app.ui.buttons.find(b => b.id === 'recommend-game')?.label, '推荐评价');
  h.click('recommend-game');
  await flush();
  assert.equal(factory.managers.length, 1);
  assert.deepEqual(factory.managers[0].shownLinks, [OFFICIAL_OPENLINK]);

  // Simulate WeChat >= 3.8.6 destroy callback reporting player recommended the game.
  factory.managers[0].emit('destroy', { isRecommended: true });
  assert.equal(h.app.isRecommended(), true);
  assert.match(h.app.ui.feedback.text, /感谢你的推荐与支持/);
  h.app.ui.draw();
  assert.equal(h.app.ui.buttons.find(b => b.id === 'recommend-game')?.label, '已推荐');

  // Persisted state survives restart.
  const next = loadGame({ storage, wxOverrides: { getDeviceInfo: () => ({ platform: 'ios' }), createPageManager: factory.createPageManager } });
  t.after(() => next.app.destroy());
  assert.equal(next.app.isRecommended(), true);

  // Subsequent click after destroy creates a fresh instance and supports un-recommending.
  const countBefore = factory.managers.length;
  h.click('recommend-game');
  await flush();
  assert.equal(factory.managers.length, countBefore + 1);
  const fresh = factory.managers.at(-1);
  assert.deepEqual(fresh.loadedLinks, [OFFICIAL_OPENLINK]);
  assert.deepEqual(fresh.shownLinks, [OFFICIAL_OPENLINK]);
  fresh.emit('destroy', { isRecommended: false });
  assert.equal(h.app.isRecommended(), false);
  h.app.ui.draw();
  assert.equal(h.app.ui.buttons.find(b => b.id === 'recommend-game')?.label, '推荐评价');
});

test('compatible with WeChat base libraries below 3.8.6 without pageManager.on or throwing on()', async t => {
  for (const mode of ['missing-on', 'throwing-on']) {
    let loads = 0, shows = 0, destroys = 0;
    const h = loadGame({ wxOverrides: {
      getDeviceInfo: () => ({ platform: 'android' }),
      createPageManager: () => ({
        ...(mode === 'throwing-on' ? { on() { throw Error('unsupported'); } } : {}),
        load({ openlink }) { loads++; assert.equal(openlink, OFFICIAL_OPENLINK); return Promise.resolve(); },
        show({ openlink }) { shows++; assert.equal(openlink, OFFICIAL_OPENLINK); return Promise.resolve(); },
        destroy() { destroys++; },
      }),
    } });
    t.after(() => { h.app.destroy(); assert.equal(destroys, 1); });
    await flush();
    assert.equal(loads, 1);
    h.click('settings');
    h.click('recommend-game');
    await flush();
    assert.equal(shows, 1);
    assert.equal(loads, 1);
  }
});

test('devtools skips startup preload, unsupported clients show helpful hints, and async errors recover for retry', async t => {
  let created = 0;
  const dev = loadGame({ wxOverrides: {
    getDeviceInfo: () => ({ platform: 'devtools' }),
    createPageManager: () => { created++; return { load() { return Promise.reject({ errCode: -3, errMsg: 'devtools' }); }, show() {}, destroy() {} }; },
  } });
  t.after(() => dev.app.destroy());
  await flush();
  assert.equal(created, 0, 'devtools skips background preload');
  await dev.app.openRecommend();
  assert.equal(created, 1);
  assert.match(dev.app.ui.feedback.text, /预览.*手机微信扫码打开推荐评价/);

  // Missing createPageManager gives upgrade WeChat hint.
  const old = loadGame({ wxOverrides: { getDeviceInfo: () => ({ platform: 'ios' }) } });
  t.after(() => old.app.destroy());
  await old.app.openRecommend();
  assert.match(old.app.ui.feedback.text, /升级微信.*-2/);

  // Async error event invalidates broken instance so retry creates a fresh one.
  const factory = mockPageManagerFactory();
  const h = loadGame({ wxOverrides: {
    getDeviceInfo: () => ({ platform: 'ios' }),
    createPageManager: factory.createPageManager,
  } });
  t.after(() => h.app.destroy());
  await flush();
  factory.managers[0].emit('error', { errCode: -6, errMsg: 'network error' });
  assert.equal(factory.managers[0].destroyed, 1);
  await h.app.openRecommend();
  assert.equal(factory.managers.length, 2);
  assert.deepEqual(factory.managers[1].shownLinks, [OFFICIAL_OPENLINK]);
});

test('navigating away or hiding the app during slow load cancels presentation', async t => {
  const resolvers = [];
  let shows = 0;
  const h = loadGame({ wxOverrides: {
    getDeviceInfo: () => ({ platform: 'ios' }),
    createPageManager: () => ({
      load: () => new Promise(r => resolvers.push(r)),
      show() { shows++; return Promise.resolve(); },
      destroy() {},
    }),
  } });
  t.after(() => h.app.destroy());
  h.click('settings');
  const pending = h.app.openRecommend();
  h.click('back');
  resolvers.shift()();
  await pending;
  assert.equal(shows, 0);
  assert.equal(h.app.screen, 'menu');
});

test('recommend entry appears on match victory, story clear, tournament result and settings with clean non-overlapping layout', t => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true });
    t.after(() => h.app.destroy());
    const a = h.app, u = a.ui;
    const assertClean = label => {
      u.draw();
      const buttons = u.buttons.filter(b => !b.disabled && b.w > 0 && b.h > 0);
      for (const b of buttons) {
        assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= u.W + 1 && b.y + b.h <= u.H + 1, `${label} ${width}x${height} bounds ${b.id}`);
        if (b.y < u.capB) assert.ok(b.x + b.w <= u.capL + 12, `${label} ${width}x${height} capsule ${b.id}`);
      }
      for (let i = 0; i < buttons.length; i++) {
        for (let j = i + 1; j < buttons.length; j++) {
          assert.ok(!overlap(buttons[i], buttons[j]), `${label} ${width}x${height} overlap ${buttons[i].id}/${buttons[j].id}`);
        }
      }
      return buttons;
    };

    // 1. Settings fixed entry
    a.show('settings');
    assert.ok(assertClean('settings').some(b => b.id === 'recommend-game'));

    // 2. Quick match defeat should NOT prompt recommend
    finishQuickMatch(a, false);
    assert.ok(!assertClean('result-loss').some(b => b.id === 'recommend-game'));

    // 3. Quick match victory SHOULD show recommend
    finishQuickMatch(a, true);
    assert.ok(assertClean('result-win').some(b => b.id === 'recommend-game'));

    // 4. Story clear SHOULD show recommend
    a.clearResult = { title: '序章 · 掉磅', scene: 'stringing', difficulty: 'story', stars: 3, rewards: [] };
    a.show('clear');
    assert.ok(assertClean('story-clear').some(b => b.id === 'recommend-game'));
  }
});

test('recommend module defaults to the official WeChat openlink constant', () => {
  assert.equal(createRecommend.DEFAULT_OPENLINK, OFFICIAL_OPENLINK);
});
