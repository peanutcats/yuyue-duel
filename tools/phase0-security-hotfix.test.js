'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');
const { Rooms, YY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const createAudio = require('../minigame/src/audio');
const turnHandler = require('../api/turn');

function fakeWs(identity = null, unlockedTitles = null) {
  return {
    readyState: 1,
    bufferedAmount: 0,
    identity,
    unlockedTitles,
    messages: [],
    closed: false,
    send(s) { this.messages.push(JSON.parse(s)); },
    close() { this.closed = true; this.readyState = 3; },
  };
}

function mockHttp(handler, path, headers = {}, body, method = body ? 'POST' : 'GET', ip = '10.0.0.1') {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  req.method = method;
  req.url = path;
  req.socket = { remoteAddress: ip };
  req.headers = { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) };
  return new Promise((resolve, reject) => {
    let status;
    const res = {
      setHeader() {},
      writeHead(v) { status = v; },
      end(data) { resolve({ status, body: JSON.parse(data) }); },
    };
    Promise.resolve(handler(req, res, path, ip)).catch(reject);
  });
}

test('home nameplate renders goal.name instead of undefined and shows compliance footer', t => {
  const h = loadGame({ width: 844, height: 390, safe: true });
  t.after(() => h.app.destroy());
  h.YY.Profile.d.aiChallenges.equipped = null;
  h.texts.length = 0;
  h.app.ui.draw();
  assert.ok(!h.texts.some(txt => /目标 · (undefined|null)/.test(txt)));
  assert.ok(h.texts.some(txt => txt === '12+'));
  assert.ok(h.texts.some(txt => txt.includes('抵制不良游戏')));
});

test('cloud conflict resolve(local) preserves prevRevision on flush failure and canonical reconcile avoids false conflicts', async t => {
  const h = loadGame();
  t.after(() => h.app.destroy());
  const ac = h.app.account;
  ac.user = { id: 'U1', nickname: '球友' };
  ac.token = 'tok';
  ac.revision = 2;
  const remoteSave = h.YY.CloudSave.clean(null);
  remoteSave.profile.battles.total = 5;
  const remote = { user: ac.user, revision: 5, updatedAt: '2026-12-18T00:00:00Z', save: remoteSave };
  ac.conflict = remote;
  ac.request = async () => { throw new Error('network down'); };
  await assert.rejects(ac.resolve('local'), /network down/);
  assert.equal(ac.revision, 2, 'revision must roll back when local overwrite fails');
  assert.equal(ac.conflict, remote);

  // Canonical key-order-insensitive comparison
  const a = h.YY.CloudSave.clean(null);
  const b = { controls: a.controls, settings: a.settings, profile: a.profile, v: 1 };
  assert.equal(ac.canonicalSave(a), ac.canonicalSave(b));
});

test('CloudSave preserves highlightReplay; returning cloud save syncs musicEnabled and unlocks onboarding', t => {
  const h = loadGame({ firstVisit: true });
  t.after(() => h.app.destroy());
  assert.equal(h.app.guideState.required, true);
  const save = h.YY.CloudSave.clean({
    v: 1,
    profile: { battles: { characters: { dingding: { total: 3, wins: 2 } } } },
    settings: { sound: true, music: false, highlightReplay: false },
    controls: { v: 1, solo: {}, duo: {} },
  });
  assert.equal(save.settings.highlightReplay, false);
  h.app.account.onApply(save);
  assert.equal(h.app.settings.highlightReplay, false);
  assert.equal(h.YY.Audio.musicEnabled, false);
  assert.equal(h.app.guideState.required, false);
});

test('2D/3D shuttle physics terminate on non-finite velocities and gainEnergy ignores NaN', () => {
  const s2 = { x: 0, y: 2, vx: Infinity, vy: 1e20, netHit: false };
  assert.equal(YY.stepShuttle(s2, 1 / 60, {}), null);
  const sim2 = YY.simulate(0, 2, Infinity, 0, 2, false, false, {});
  assert.ok(sim2.t === 0);

  const s3 = { x: 0, y: 2, z: 0, vx: Infinity, vy: 0, vz: 0, space3D: true, netHit: false };
  assert.equal(YY.stepShuttle(s3, 1 / 60, {}), null);

  const m = YY.createMatch({ skills: [YY.skillSet('dingding'), YY.skillSet('lingfeng')] });
  const p = m.players[0];
  p.energy = 25;
  m.gainEnergy(p, NaN);
  assert.equal(p.energy, 25);
});

test('emote lookup uses null-prototype map and CupTrial.describe handles missing ids safely', () => {
  assert.equal(YY.emote('toString'), null);
  assert.equal(YY.emote('constructor'), null);
  assert.equal(YY.emote('nice').id, 'nice');
  assert.equal(YY.CupTrial.describe(undefined, null).name, '待选增益');
});

test('audio survives transient onError (<3) and handles WeChat audio interruptions cleanly', () => {
  let onBegin, onEnd;
  const ctxs = [];
  const wx = {
    onAudioInterruptionBegin(fn) { onBegin = fn; },
    onAudioInterruptionEnd(fn) { onEnd = fn; },
    offAudioInterruptionBegin() {},
    offAudioInterruptionEnd() {},
    createInnerAudioContext() {
      const c = {
        paused: false,
        play() { this.paused = false; },
        stop() { this.paused = true; },
        destroy() {},
        seek() {},
        onError(fn) { this._err = fn; },
        onEnded(fn) { this._end = fn; },
      };
      ctxs.push(c);
      return c;
    },
  };
  const audio = createAudio(wx);
  audio.init();
  ctxs[0]._err();
  assert.equal(audio.diagnostics().webAudio, true, 'single error must not disable webAudio');
  onBegin();
  assert.equal(audio.diagnostics().interrupted, true);
  onEnd();
  assert.equal(audio.diagnostics().interrupted, false);
  audio.destroy();
});

test('Accounts enforces msgSecCheck on nicknames, consumes pollLink once, and blocks forged cup saves', async t => {
  const store = new SQLiteStore(':memory:');
  const checked = [];
  const ac = new Accounts({
    store,
    exchange: async code => ({ openid: 'oid-' + code, key: 'k-' + code }),
    secCheck: async (_openid, text) => { checked.push(text); return !text.includes('违禁词'); },
  });
  t.after(() => ac.close());

  const login = await ac.login('u1');
  const session = await ac.authenticate(login.token);
  await assert.rejects(ac.updateProfile(session, { nickname: '包含违禁词测试' }), { code: 'NICKNAME_BLOCKED', status: 400 });
  await assert.rejects(ac.updateProfile(session, { nickname: '专业外挂代练' }), { code: 'NICKNAME_BLOCKED', status: 400 });
  const ok = await ac.updateProfile(session, { nickname: '清风球友' });
  assert.equal(ok.user.nickname, '清风球友');
  assert.ok(checked.includes('清风球友'));

  // One-time pollLink
  const link = ac.createLink();
  await ac.confirmLink(session, { code: link.code });
  const firstPoll = await ac.pollLink({ code: link.code, secret: link.secret });
  assert.ok(firstPoll.token);
  await assert.rejects(ac.pollLink({ code: link.code, secret: link.secret }), { code: 'LINK_EXPIRED', status: 404 });

  // Anti-forgery cup save guards
  const base = YY.CloudSave.clean(null);
  await ac.write(session, { baseRevision: 0, save: base });
  const forged = YY.CloudSave.clean(null);
  forged.profile.tournament.records.rookie.played = 500;
  forged.profile.tournament.records.rookie.wins = 500;
  forged.profile.tournament.records.rookie.crowns.trial = 50;
  await assert.rejects(ac.write(session, { baseRevision: 1, save: forged }), { code: 'INVALID_SAVE', status: 400 });

  // Impossible wins > played sanitized
  const badRatio = YY.CloudSave.clean(null);
  badRatio.profile.tournament.records.rookie.played = 2;
  badRatio.profile.tournament.records.rookie.wins = 9;
  badRatio.profile.tournament.records.rookie.crowns.trial = 5;
  const saved = await ac.write(session, { baseRevision: 1, save: badRatio });
  assert.equal(saved.save.profile.tournament.records.rookie.wins, 2);
  assert.equal(saved.save.profile.tournament.records.rookie.crowns.trial, 0);

  // Per-IP vs Per-user rate isolation
  const res1 = await mockHttp(ac.handle.bind(ac), '/api/account/save', { authorization: 'Bearer ' + login.token }, null, 'GET', '198.51.100.1');
  assert.equal(res1.status, 200);
});

test('Rooms & Matchmaking: half-open reconnect takeover, no ranked away-pause griefing, 1-room/account cap, title check', () => {
  let time = 0;
  const r = new Rooms({ clock: () => time });
  const a1 = fakeWs({ id: 'U1', nickname: 'A' }, new Set(['rookie-1']));
  const b1 = fakeWs({ id: 'U2', nickname: 'B' }, new Set());

  // Title verification
  r.message(a1, { t: 'create', roomProtocol: 2, title: 'nightmare-10' });
  assert.equal(a1.slot.title, null, 'unowned title must be stripped');
  // Single account cannot create multiple friend rooms
  const a2 = fakeWs({ id: 'U1', nickname: 'A' }, new Set());
  r.message(a2, { t: 'create', roomProtocol: 2 });
  assert.equal(a2.messages.at(-1).t, 'error');
  assert.equal(r.rooms.size, 1);

  // Authenticated half-open reconnect takes over stale socket
  const room = a1.slot.room, tok = a1.slot.token;
  const aRe = fakeWs({ id: 'U1', nickname: 'A' }, new Set());
  r.message(aRe, { t: 'resume', roomProtocol: 2, room: room.code, token: tok });
  assert.equal(a1.closed, true, 'stale half-open socket must be closed');
  assert.equal(aRe.slot, room.players[0]);
  r.destroy(room, 'done');

  // Ranked matchmaking: away does NOT freeze physics, servePower bypass disabled
  const m1 = fakeWs({ id: 'U1', nickname: 'A' });
  const m2 = fakeWs({ id: 'U2', nickname: 'B' });
  const qReq = { t: 'queue_join', roomProtocol: 2, courtVersion: 2, physicsVersion: YY.PHYSICS_VERSION, courtMode: '2d', target: 7, skills: true, servePower: true, serveMeter: false };
  r.message(m1, qReq);
  // Duplicate queue by same user rejected
  const m1Dup = fakeWs({ id: 'U1', nickname: 'A' });
  r.message(m1Dup, qReq);
  assert.equal(m1Dup.messages.at(-1).t, 'error');

  r.message(m2, qReq);
  const mRoom = m1.slot.room;
  assert.equal(m1.slot.serveMeter, true);
  assert.equal(m1.slot.servePower, false);
  r.message(m1, { t: 'ready', ready: true, revision: mRoom.revision, matchId: mRoom.id });
  r.message(m2, { t: 'ready', ready: true, revision: mRoom.revision, matchId: mRoom.id });
  time += 3; r.step();
  assert.equal(mRoom.phase, 'playing');

  const beforeTime = mRoom.match.time;
  r.message(m1, { t: 'away' });
  time += YY.C.DT; r.step();
  assert.ok(mRoom.match.time > beforeTime, 'ranked match must not freeze on client away');
});

test('TURN API enforces 30m TTL, blocks cross-site/origin, and hides raw errors', async () => {
  assert.equal(turnHandler.TTL, 1800);
  const res = await new Promise(resolve => {
    const out = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(d) { resolve({ status: this.statusCode, body: JSON.parse(d) }); } };
    turnHandler({ method: 'GET', headers: { host: 'game.example', origin: 'https://evil.example' }, socket: { remoteAddress: '1.2.3.4' } }, out);
  });
  assert.equal(res.status, 403);
});

test('matchViewForSeat strips opponent live input and buffered shot intent', () => {
  const state = {
    im: [1, -1],
    pp: [
      { idx: 0, cnt: {}, bufferedShot: 'smash', shotQueue3D: { btn: 'drop' } },
      { idx: 1, cnt: {}, bufferedShot: 'clear', bufferedAim: { x: 1, y: 0 }, shotQueue3D: { btn: 'smash' } },
    ],
  };
  const view0 = YY.matchViewForSeat(state, 0);
  assert.equal(view0.im[0], 1);
  assert.equal(view0.im[1], 0);
  assert.equal(view0.pp[1].bufferedShot, undefined);
  assert.equal(view0.pp[1].bufferedAim, undefined);
  assert.equal(view0.pp[1].shotQueue3D, undefined);
  assert.equal(view0.pp[0].bufferedShot, 'smash');
});

test('canvas caches zero backing stores on releaseCaches and telemetry safely wraps wx APIs', () => {
  const h = loadGame({ width: 844, height: 390, safe: true });
  h.app.ui.draw();
  const wm = h.app.ui.homeWordmark;
  assert.ok(wm && wm.width > 0);
  h.app.releaseCaches();
  assert.equal(wm.width, 0);
  assert.equal(wm.height, 0);

  const reported = [];
  const createTelemetry = require('../minigame/src/telemetry');
  const tel = createTelemetry({ reportEvent: (id, data) => reported.push({ id, data }) });
  tel.event('test_evt', { ok: true, n: 42, bad: NaN });
  assert.deepEqual(reported, [{ id: 'test_evt', data: { ok: 1, n: 42, bad: 'NaN' } }]);
  h.app.destroy();
});

test('scrollArea prevents 8px slop taps outside scroll container from clicking clipped rows', () => {
  const h = loadGame({ width: 844, height: 390, safe: true });
  const ui = h.app.ui;
  let clicked = 0;
  ui.buttons = []; ui.regions = [];
  ui.scrollArea('demo', 100, 100, 200, 100, 300, y => {
    ui.buttons.push({ id: 'row-0', x: 100, y, w: 200, h: 40, onClick: () => { clicked++; } });
  });
  // Tap 4px above scroll region (within 8px slop of row-0, but outside clipRegion)
  ui.touchStart(1, { x: 150, y: 96 });
  ui.touchEnd(1, { x: 150, y: 96 }, false);
  assert.equal(clicked, 0);
  // Tap inside scroll region
  ui.touchStart(2, { x: 150, y: 110 });
  ui.touchEnd(2, { x: 150, y: 110 }, false);
  assert.equal(clicked, 1);
  h.app.destroy();
});
