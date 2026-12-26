'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadGame } = require('./wechat-test-harness');
const { webBundle } = require('./build-web');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = new vm.Script(webBundle({ minify: false }), { filename: 'web-game.bundle.js' });

function createWebEnv({ width = 1280, height = 720, coarse = false, search = '', webpFail = false } = {}) {
  const h = loadGame();
  const context = h.context;
  const canvas = h.wx.createCanvas();
  h.app.destroy();
  delete context.GameGlobal;

  const listeners = new Map();
  const addListener = (target, name, fn) => {
    const key = target + ':' + name;
    if (!listeners.has(key)) listeners.set(key, []);
    listeners.get(key).push(fn);
  };
  const emitListener = (target, name, event) => {
    for (const fn of listeners.get(target + ':' + name) || []) fn(event);
  };

  let fullscreenEl = null;
  let fullscreenRequests = 0;
  const clipboardWrites = [];
  const imageRequests = [];
  const storage = new Map();

  class Element {
    constructor(id = '') {
      this.id = id;
      this.dataset = {};
      this.style = {};
      this.hidden = false;
      this.textContent = '';
      this._w = width;
      this._h = height;
      this.children = [];
      this.classList = { add() {}, remove() {} };
    }
    get clientWidth() {
      const court = elements.get('web-court');
      if (this.id === 'court-frame' && court?.dataset.layout === 'rotated') return this._h;
      return this._w;
    }
    get clientHeight() {
      const court = elements.get('web-court');
      if (this.id === 'court-frame' && court?.dataset.layout === 'rotated') return this._w;
      return this._h;
    }
    addEventListener(name, fn) { addListener(this.id || 'el', name, fn); }
    getBoundingClientRect() {
      if (this.id === 'court-tools') return { left: width - 68, top: 10, right: width - 12, bottom: 38, width: 56, height: 28 };
      const court = elements.get('web-court');
      const bw = this.id === 'court-frame' && court?.dataset.layout === 'rotated' ? this._w : this.clientWidth;
      const bh = this.id === 'court-frame' && court?.dataset.layout === 'rotated' ? this._h : this.clientHeight;
      return { left: 0, top: 0, right: bw, bottom: bh, width: bw, height: bh };
    }
    setAttribute(k, v) { this[k] = v; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = [...nodes]; }
    remove() {}
    contains() { return false; }
    closest() { return null; }
    setPointerCapture() {}
    requestFullscreen() { fullscreenRequests++; fullscreenEl = this; return Promise.resolve(); }
  }

  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, new Element(id)]));
  elements.set('game', Object.assign(new Element('game'), canvas));
  elements.get('fullscreen').hidden = true;
  elements.get('portrait-return').hidden = true;
  elements.get('orientation-panel').hidden = true;

  let decodedCount = 0;
  class MockImage {
    constructor() { this.width = 512; this.height = 512; }
    decode() { decodedCount++; return Promise.resolve(); }
    set src(value) {
      this._src = value;
      if (!value) return;
      imageRequests.push(value);
      queueMicrotask(() => {
        if (webpFail && value.includes('.webp')) this.onerror?.();
        else this.onload?.();
      });
    }
    get src() { return this._src || ''; }
  }

  Object.assign(context, {
    Image: MockImage,
    HTMLButtonElement: class {},
    document: {
      baseURI: 'http://localhost/minigame/',
      hidden: false,
      fullscreenEnabled: true,
      get fullscreenElement() { return fullscreenEl; },
      exitFullscreen() { fullscreenEl = null; return Promise.resolve(); },
      addEventListener: (name, fn) => addListener('document', name, fn),
      getElementById: id => elements.get(id),
      createElement: tag => (tag === 'canvas' ? h.wx.createCanvas() : new Element(tag)),
    },
    location: new URL('http://localhost/web' + search),
    URL,
    URLSearchParams,
    navigator: {
      deviceMemory: 8,
      clipboard: { writeText: text => { clipboardWrites.push(text); return Promise.resolve(); } },
      vibrate() {},
    },
    performance: { now: h.app.net.P.now },
    devicePixelRatio: 2,
    innerWidth: width,
    innerHeight: height,
    queueMicrotask,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    matchMedia: q => ({ matches: q.includes('coarse') ? coarse : false, addEventListener() {} }),
    getComputedStyle: () => ({}),
    ResizeObserver: class { observe() {} },
    addEventListener: (name, fn) => addListener('window', name, fn),
  });
  context.window = context;
  context.YY = { MATCH_CONFIG: { enabled: false, accountEnabled: false } };

  source.runInContext(context);
  const app = context.YuyueGame;
  app.settings.sound = app.settings.music = false;
  return {
    app,
    YY: context.YY,
    elements,
    storage,
    imageRequests,
    clipboardWrites,
    get decodedCount() { return decodedCount; },
    get fullscreenRequests() { return fullscreenRequests; },
    frames: (n = 1, step = 1000 / 60) => h.frames(n, step),
    emitWindow: (name, ev) => emitListener('window', name, ev),
    emitEl: (id, name, ev) => emitListener(id, name, ev),
    close: () => app.destroy(),
  };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 25));

test('all 25 characters and 6 skins ship optimized WebP assets for web', () => {
  const ctx = { YY: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/character-sprite-data.js'), 'utf8'), ctx);
  const data = ctx.YY.CharacterSpriteData;
  const ids = Object.keys(data.characters);
  assert.equal(ids.length, 25);
  for (const id of [...ids, 'forge', 'prism', 'tide', 'luna', 'vibe', 'tempest']) {
    const meta = data.characters[id] || data[id];
    for (const kind of ['portrait', 'avatar', 'rig', ...(['hair', 'expression', 'idle'].filter(k => meta[k]))]) {
      const file = path.join(root, 'assets/characters/web', id, kind + '.webp');
      assert.ok(fs.existsSync(file), 'missing webp: ' + id + '/' + kind);
      const buf = fs.readFileSync(file);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', file);
      assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', file);
    }
  }
});

test('web sprites load WebP with async decode, retain full roster cache, and fall back to PNG on error', async t => {
  const env = createWebEnv();
  t.after(() => env.close());
  const S = env.YY.CharacterSprites;
  await flush();
  assert.ok(env.imageRequests.some(u => u.includes('/assets/characters/web/') && u.includes('.webp?v=')), 'uses versioned WebP on web');
  assert.ok(env.decodedCount > 0, 'uses async image.decode() before marking ready');

  // Load all 25 character portraits and confirm web does NOT evict at WeChat's 8-portrait cap.
  for (const c of env.YY.CHARS) await S.load(c.id, ['portrait']);
  assert.equal(S.stats().byKind.portrait, 25, 'web keeps all 25 portraits resident in cache');

  // Verify graceful automatic PNG fallback if WebP fails.
  const fallbackEnv = createWebEnv({ webpFail: true });
  t.after(() => fallbackEnv.close());
  await fallbackEnv.YY.CharacterSprites.load('lingfeng', ['portrait']);
  assert.equal(fallbackEnv.YY.CharacterSprites.ready('lingfeng', 'portrait'), true);
  assert.ok(fallbackEnv.imageRequests.some(u => u.includes('characters-0/lingfeng/portrait.png?v=')), 'fell back to PNG cleanly');
});

test('web syncs 1.41 content (announcement, 6 skins, rally share, local nickname) while excluding WeChat-only SDK features', async t => {
  const env = createWebEnv({ search: '?rally=12&from=cup' });
  t.after(() => env.close());
  const { app, elements } = env;
  env.frames(2);

  // 1) Rally URL query is parsed and opens the friend rally challenge dialog on Web.
  assert.equal(app.ui.activeDialog?.title, '好友回合挑战');
  app.ui.closeDialog();
  env.frames(2);

  // 2) Home screen has announcement, retention, leaderboard, onboarding, settings, help — NO WeChat-only buttons.
  const homeIds = new Set(app.ui.buttons.map(b => b.id));
  assert.ok(homeIds.has('announcement'), 'announcement enabled on web');
  assert.ok(homeIds.has('retention'), 'daily rewards enabled on web');
  assert.ok(homeIds.has('leaderboard'), 'leaderboard enabled on web');
  assert.ok(homeIds.has('onboarding-open'), 'onboarding enabled on web');
  assert.ok(homeIds.has('web-help'), 'web controls help enabled on web');
  assert.ok(!homeIds.has('game-club'), 'WeChat game club excluded on web');
  assert.ok(!homeIds.has('exit-game'), 'WeChat exitMiniProgram excluded on web');
  assert.equal(app.P.resultAd, undefined);
  assert.equal(app.P.cupRewardAd, undefined);
  assert.equal(app.P.resultNativeAd, undefined);
  assert.equal(app.recommend, undefined);

  // 3) Announcement screen shows all 6 skin cards and omits WeChat group QR & WeChat club button.
  app.show('announcement');
  env.frames(2);
  const annIds = new Set(app.ui.buttons.map(b => b.id));
  for (const skin of ['tide', 'prism', 'forge', 'luna', 'vibe', 'tempest']) {
    assert.ok(annIds.has('announcement-' + skin), 'skin preview present: ' + skin);
  }
  assert.ok(!annIds.has('join-group'), 'WeChat group QR excluded on web');
  assert.ok(!annIds.has('announcement-club'), 'WeChat club CTA excluded on web');

  // 4) Daily rewards omits WeChat mini-program shortcut card on web.
  app.ui.openRetention('daily');
  env.frames(2);
  assert.ok(!app.ui.buttons.some(b => b.id === 'retention-shortcut'));

  // 5) Offline web player can edit local nickname and share rewards natively via clipboard.
  app.show('account');
  env.frames(2);
  assert.ok(app.ui.buttons.some(b => b.id === 'account-nickname'), 'offline web player can edit nickname');
  app.P.setStorage('yuyue.web.nickname', '球馆闪电');
  await app.P.shareReward({ title: '测试炫耀分享' });
  assert.ok(env.clipboardWrites.at(-1)?.includes('测试炫耀分享'));
  assert.equal(elements.get('fullscreen').hidden, false);
});

test('web runs UI/home at smooth 60 FPS and PC controls avoid auto-fullscreen hijacking while supporting Escape/Arrow keys', t => {
  const env = createWebEnv({ width: 1280, height: 720, coarse: false });
  t.after(() => env.close());
  const { app } = env;

  // Home runs at 60 FPS on web (not throttled to 15 FPS).
  env.frames(3, 1000 / 60);
  assert.equal(app.frameRate, 60);
  assert.equal(app.settings.matchFps, 120);

  // Clicking on desktop never forces fullscreen unexpectedly.
  env.emitEl('web-court', 'click', { isTrusted: true, target: env.elements.get('game') });
  assert.equal(env.fullscreenRequests, 0, 'desktop click does not hijack into fullscreen');

  // Escape navigates back cleanly and ArrowRight browses characters in Team.
  app.show('team');
  env.frames(2);
  const initialPeek = app.teamPeek;
  env.emitWindow('keydown', { code: 'ArrowRight', key: 'ArrowRight', repeat: false, target: {}, preventDefault() {} });
  assert.notEqual(app.teamPeek, initialPeek, 'ArrowRight cycles character in gallery');
  env.emitWindow('keydown', { code: 'Escape', key: 'Escape', repeat: false, target: {}, preventDefault() {} });
  assert.equal(app.screen, 'menu', 'Escape returns from team to menu');
});

test('mobile portrait switches cleanly into rotated landscape mode and maps touch coordinates', async t => {
  const env = createWebEnv({ width: 390, height: 844, coarse: true });
  t.after(() => env.close());
  const { app, elements } = env;

  assert.equal(elements.get('web-court').dataset.layout, 'portrait');
  assert.equal(elements.get('orientation-panel').hidden, false);

  // Tap "进入横屏球馆" button -> enters rotated landscape and unlocks audio.
  env.emitEl('landscape', 'click', { isTrusted: true, target: elements.get('landscape') });
  await flush();
  assert.equal(elements.get('web-court').dataset.layout, 'rotated');
  assert.equal(elements.get('orientation-panel').hidden, true);
  assert.equal(app.P.web.usesKeyboard(), false);
  assert.equal(app.settings.matchFps, 60);

  // Settings allows selecting 60/90/120 FPS on mobile web too.
  assert.equal(app.ui.isPortrait, false);
  app.show('settings');
  env.frames(2);
  assert.ok(app.ui.buttons.some(b => b.id === 'match-fps-120'), 'mobile web can choose high refresh rate');
  assert.equal(elements.get('portrait-return').hidden, false, 'portrait return tool shown in rotated mobile mode');
});

test('home buttons fit cleanly within compact mobile landscape viewports without overlapping #court-tools', t => {
  for (const [width, height] of [[844, 390], [667, 375], [1280, 720]]) {
    const env = createWebEnv({ width, height, coarse: false });
    t.after(() => env.close());
    const { app } = env;
    env.frames(2);
    for (const b of app.ui.buttons) {
      if (b.disabled || b.w <= 0 || b.h <= 0 || /-(block|scrim)$/.test(b.id)) continue;
      const r = app.ui.screenRect(b);
      assert.ok(r.x >= 0 && r.x + r.w <= width + 1, `${width}x${height} button ${b.id} fits horizontally (${r.x}..${r.x + r.w})`);
      assert.ok(r.y >= 0 && r.y + r.h <= height + 1, `${width}x${height} button ${b.id} fits vertically (${r.y}..${r.y + r.h})`);
      if (b.y < 50) {
        assert.ok(r.x + r.w <= width - 70, `${width}x${height} top button ${b.id} clears #court-tools (${r.x + r.w} <= ${width - 70})`);
      }
    }
  }
});
