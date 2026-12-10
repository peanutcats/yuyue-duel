'use strict';
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { KEY: ONBOARDING_KEY } = require('../minigame/src/onboarding');
const root = path.resolve(__dirname, '../minigame');
function loadGame({ width = 844, height = 390, storage = new Map(), firstVisit = false, showAnnouncement = false, timeOrigin = 1700000000000, safe = false, performanceScale = 1, windowInfo, wxOverrides, productionPreview } = {}) {
  let now = 100, nextRAF = 0;
  const raf = new Map(), events = {}, texts = [], canvases = [];
  const gradient = { addColorStop() {} };
  function canvas() {
    const c = { width: 1, height: 1 };
    const g = new Proxy({ canvas: c, measureText: text => ({ width: [...String(text)].length * 14 }), createLinearGradient: () => gradient, createRadialGradient: () => gradient, fillText: text => texts.push(text) }, { get(target, key) { return key in target ? target[key] : () => {}; }, set(target, key, value) { target[key] = value; return true; } });
    c.getContext = () => g; canvases.push(c); return c;
  }
  const wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }),
    createCanvas: canvas, getPerformance: () => ({ now: () => now * performanceScale }),
    getWindowInfo: () => ({ windowWidth: width, windowHeight: height, pixelRatio: 3, safeArea: { left: safe ? 32 : 0, right: width - (safe ? 24 : 0), top: 0, bottom: height - (safe ? 12 : 0) }, ...(typeof windowInfo === 'function' ? windowInfo(width, height) : windowInfo) }),
    getMenuButtonBoundingClientRect: () => ({ left: width - 102, right: width - 12, top: 12, bottom: 40 }),
    // Tests of other game flows start after today's announcement has been dismissed.
    getStorageSync: key => storage.get(key) ?? (key === 'yuyue.announcement.mutedDay' && !showAnnouncement
      ? new Date(timeOrigin + now + 8 * 3600000).toISOString().slice(0, 10)
      : !firstVisit && key === ONBOARDING_KEY ? '{"seen":true,"steps":{}}' : ''),
    setStorageSync: (key, value) => storage.set(key, value),
    getLaunchOptionsSync: () => ({ query: {} }), showToast() {}, showShareMenu() {}, onShareAppMessage() {}, shareAppMessage() {}, vibrateShort() {},
    showModal: options => options.success({ confirm: true }),
  };
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show', 'WindowResize', 'MemoryWarning', 'NetworkStatusChange']) wx['on' + name] = fn => { events[name] = fn; };
  Object.assign(wx, wxOverrides);
  class TestDate extends Date { static now() { return Math.floor(timeOrigin + now); } }
  const context = vm.createContext({ GameGlobal: {}, wx, console, Date: TestDate, setTimeout, clearTimeout, requestAnimationFrame(fn) { const id = ++nextRAF; raf.set(id, fn); return id; }, cancelAnimationFrame: id => raf.delete(id) });
  const cache = new Map();
  function load(name) {
    name = path.resolve(root, name); if (!name.endsWith('.js')) name += '.js';
    if (productionPreview !== undefined && name === path.join(root, 'production-preview.js')) return productionPreview;
    if (cache.has(name)) return cache.get(name).exports;
    const module = { exports: {} }; cache.set(name, module);
    const fn = vm.runInContext(`(function(require,module,exports){${fs.readFileSync(name, 'utf8')}\n})`, context, { filename: name });
    fn(relative => load(path.resolve(path.dirname(name), relative)), module, module.exports); return module.exports;
  }
  load('game.js');
  const app = context.GameGlobal.YuyueGame, YY = context.GameGlobal.YY;
  function frames(count = 1, step = 1000 / 60) { for (let i = 0; i < count; i++) { now += step; const callbacks = [...raf.values()]; raf.clear(); callbacks.forEach(fn => fn(now)); } }
  function touch(type, touches) {
    events['Touch' + type]({ changedTouches: touches.map(([identifier, x, y]) => ({ identifier, clientX: app.ui.originX + x * app.ui.scale, clientY: app.ui.originY + y * app.ui.scale })) });
  }
  function click(id) {
    app.ui.draw();
    const button = app.ui.buttons.find(b => b.id === id && !b.disabled);
    const control = !button && !app.screen && app.ui.controls.find(b => b.id === id && b.r && app.courtActionAllowed(b.player, b.action));
    if (!button && !control) throw Error('Button unavailable: ' + id);
    const x = button ? button.x + button.w / 2 : control.x;
    const y = button ? button.y + button.h / 2 : control.y;
    touch('Start', [[99, x, y]]); touch('End', [[99, x, y]]); frames();
  }
  return { app, YY, wx, events, frames, click, touch, storage, context, canvases, texts, resize(w, h) { width = w; height = h; events.WindowResize({}); }, advance(ms) { now += ms; } };
}
module.exports = { loadGame };
