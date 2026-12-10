'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { Rooms } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const { webBundle } = require('./build-web');
const root = path.resolve(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = new vm.Script(webBundle(), { filename: 'web-game.bundle.js' });
const drain = () => new Promise(resolve => setImmediate(resolve));

// Run the current browser entry with a Canvas and local socket adapter.
function webClient(rooms) {
  const h = loadGame(), context = h.context, canvas = h.wx.createCanvas();
  h.app.destroy();
  delete context.GameGlobal;
  class Element {
    constructor() {
      this.dataset = {}; this.style = {}; this.clientWidth = 960; this.clientHeight = 540;
    }
    addEventListener() {}
    getBoundingClientRect() { return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight }; }
    setAttribute() {}
    append() {}
    remove() {}
  }
  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, new Element()]));
  elements.set('game', Object.assign(new Element(), canvas));
  Object.assign(context, {
    document: {
      baseURI: 'http://localhost/minigame/', hidden: false, addEventListener() {},
      getElementById: id => elements.get(id), createElement: tag => tag === 'canvas' ? h.wx.createCanvas() : new Element(),
    },
    location: new URL('http://localhost/web'), URL, URLSearchParams,
    performance: { now: h.app.net.P.now }, devicePixelRatio: 1, queueMicrotask,
    localStorage: { getItem: h.wx.getStorageSync, setItem: h.wx.setStorageSync },
    matchMedia: () => ({ matches: false }), getComputedStyle: () => ({}),
    ResizeObserver: class { observe() {} }, addEventListener() {},
  });
  context.window = context;
  context.YY = { MATCH_CONFIG: { accountEnabled: false } };
  class WebSocketAdapter {
    static OPEN = 1;
    constructor(url) {
      assert.equal(url, 'ws://localhost/ws');
      this.readyState = 0; this.bufferedAmount = 0; this.handlers = {};
      this.server = {
        readyState: 1, bufferedAmount: 0, close: () => this.close(),
        send: data => queueMicrotask(() => this.emit('message', { data })),
      };
      queueMicrotask(() => { if (this.readyState !== 3) { this.readyState = 1; this.emit('open'); } });
    }
    addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }
    emit(name, event) { for (const fn of this.handlers[name] || []) fn(event); }
    send(data) { rooms.message(this.server, JSON.parse(data)); }
    close() {
      if (this.readyState === 3) return;
      this.readyState = this.server.readyState = 3;
      rooms.disconnected(this.server);
      queueMicrotask(() => this.emit('close'));
    }
  }
  context.WebSocket = WebSocketAdapter;
  source.runInContext(context);
  const app = context.YuyueGame;
  app.settings.sound = app.settings.music = false;
  app.show('matchmaking');
  h.frames();
  const button = id => app.ui.buttons.find(b => b.id === id && !b.disabled);
  return {
    app, WebSocketAdapter, button, step: () => h.frames(), close: () => app.destroy(),
    click(id) {
      app.ui.draw();
      const b = button(id);
      assert.ok(b, 'missing ' + id);
      const p = { x: (b.x + b.w / 2) * app.ui.scale + app.ui.originX, y: (b.y + b.h / 2) * app.ui.scale + app.ui.originY, identifier: 99 };
      app.input.start([p]); app.input.end([p], false);
      h.frames();
    },
  };
}

for (const mode of ['2d', '3d']) test(`web ${mode}: ready UI, mirrored input, result and retry`, async t => {
  let now = .1;
  const rooms = new Rooms({ clock: () => now }), a = webClient(rooms), b = webClient(rooms);
  t.after(() => { a.close(); b.close(); });
  for (const c of [a, b]) { c.app.setCourtMode(mode); c.app.settings.target = 21; c.step(); }
  assert.ok(a.button('match-start'));
  await a.app.startMatchmaking(); await drain(); a.step();
  assert.equal(a.app.screen, 'matching', JSON.stringify(a.app.messageData)); assert.equal(a.button('match-accept'), undefined);
  await b.app.startMatchmaking(); await drain(); b.step(); a.step();
  assert.equal(a.app.roomState.kind, 'matchmaking');
  a.click('match-accept'); b.click('match-accept'); await drain();
  for (let i = 0; i < 195; i++) { now += 1 / 60; a.step(); b.step(); rooms.step(); rooms.step(); rooms.broadcastAll(); await drain(); }
  assert.equal(a.app.mode, 'online'); assert.equal(b.app.view.courtMode || '2d', mode); assert.equal(b.app.R.mirror, true);
  assert.equal(a.app.matchId, b.app.matchId); assert.equal(b.app.isMe(1), true);
  assert.equal(b.app.view.opt.target, 21);
  const room = rooms.rooms.get(a.app.net.code), ctrl = b.app.ctrlFor[1];
  assert.equal(ctrl.court3D, mode === '3d');
  ctrl.touchDir = 1;
  b.app.sendInput();
  if (mode === '3d') assert.equal(room.players[1].strafe, -1);
  else assert.equal(room.players[1].move, 1);
  ctrl.push('skill'); await drain();
  assert.equal(room.players[1].queue.at(-1)?.btn, 'skill');
  b.app.quit(); await drain();
  for (let i = 0; i < 85; i++) { now += 1 / 60; a.step(); rooms.step(); rooms.step(); rooms.broadcastAll(); await drain(); }
  assert.equal(a.app.screen, 'result'); assert.equal(a.app.result.title, '胜利！'); assert.equal(a.button('again').label, '继续匹配');
  a.click('again'); await drain();
  assert.ok(a.app.net.queueToken);
  a.app.cancelMatchmaking();
  assert.equal(rooms.matchmaking.tickets.size, 0);
});

test('rapid web cancellation and new searches ignore callbacks from older attempts', async t => {
  const rooms = new Rooms(), c = webClient(rooms);
  t.after(() => c.close());
  const first = c.app.startMatchmaking(); c.app.cancelMatchmaking(); const second = c.app.startMatchmaking();
  await Promise.all([first, second]); await drain();
  assert.equal(c.app.screen, 'matching'); assert.ok(c.app.net.queueToken); assert.equal(rooms.matchmaking.waiting().length, 1);
  c.app.cancelMatchmaking(); await drain();
  assert.equal(c.app.net.status, 'closed'); assert.equal(rooms.matchmaking.tickets.size, 0);
});

test('browser and WeChat share a public queue, rules, snapshots and mirrored controls', async t => {
  let now = .1;
  const rooms = new Rooms({ clock: () => now }), web = webClient(rooms), wx = loadGame();
  t.after(() => { web.close(); wx.app.destroy(); });
  wx.app.net.config = { serverUrl: 'wss://test.invalid/ws' };
  wx.app.net.P.wx.connectSocket = () => {
    const ws = new web.WebSocketAdapter('ws://localhost/ws');
    return { onOpen: fn => ws.addEventListener('open', fn), onMessage: fn => ws.addEventListener('message', fn), onClose: fn => ws.addEventListener('close', fn), onError: fn => ws.addEventListener('error', fn),
      send({ data, success }) { ws.send(data); success?.(); }, close() { ws.close(); } };
  };
  for (const a of [web.app, wx.app]) { a.settings.courtMode = '3d'; a.settings.target = 15; a.settings.skills = true; }
  await web.app.startMatchmaking(); await wx.app.startMatchmaking(); await drain();
  assert.equal(web.app.net.code, wx.app.net.code);
  web.click('match-accept'); wx.app.roomReady(); await drain();
  for (let i = 0; i < 200; i++) { now += 1 / 60; web.step(); wx.frames(); rooms.step(); rooms.step(); rooms.broadcastAll(); await drain(); }
  assert.equal(web.app.mode, 'online'); assert.equal(wx.app.mode, 'online'); assert.equal(web.app.matchId, wx.app.matchId);
  assert.equal(web.app.view.opt.target, 15); assert.equal(wx.app.view.opt.target, 15);
  const room = rooms.rooms.get(wx.app.net.code), ctrl = wx.app.ctrlFor[1];
  ctrl.touchDir = 1; wx.app.sendInput(); assert.equal(room.players[1].strafe, -1);
  wx.app.net.disconnected(); wx.advance(800); now += .8; wx.frames(); await drain();
  assert.equal(wx.app.net.status, 'connected'); assert.equal(wx.app.net.matchId, web.app.net.matchId); assert.equal(wx.app.R.mirror, true);
});
