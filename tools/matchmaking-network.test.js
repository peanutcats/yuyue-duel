'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { once } = require('node:events');
const { WebSocket } = require('ws');
const Network = require('../minigame/src/network');
const { createServer } = require('../server');
const { YY } = require('../server/rooms');
const join = { t: 'queue_join', courtMode: '2d', skills: true, target: 15, courtVersion: 2, physicsVersion: YY.PHYSICS_VERSION, char: 'dong' };
async function until(fn, timeout = 4000) {
  const end = Date.now() + timeout;
  while (!fn()) { if (Date.now() > end) throw Error('Timed out waiting for matchmaking transport'); await new Promise(r => setTimeout(r, 20)); }
}
function client(url) {
  const sockets = [];
  const n = new Network({ now: () => performance.now(), hidden: () => false, wx: { connectSocket() {
    const ws = new WebSocket(url); sockets.push(ws);
    return { onOpen: fn => ws.on('open', fn), onMessage: fn => ws.on('message', data => fn({ data: String(data) })), onClose: fn => ws.on('close', fn), onError: fn => ws.on('error', fn),
      send({ data, success, fail }) { ws.send(data, err => err ? fail?.(err) : success?.()); }, close() { ws.close(); } };
  } } }, { serverUrl: url, allowLocalhost: true });
  n.messages = []; n.onMessage = d => n.messages.push(d); n.onStart = d => { n.start = d; }; n.onEnd = message => { n.ended = message; };
  n.sockets = sockets; return n;
}

test('real matchmaking WebSocket: long queue heartbeat, reconnect, ready, gameplay, forfeit and another search', { timeout: 25000 }, async t => {
  const app = createServer();
  // Register cleanup before listen so sandbox/network failures cannot hang tests.
  const clients = []; let timer;
  t.after(async () => { clearInterval(timer); clients.forEach(n => n.close()); await app.close(); });
  app.server.listen(0, '127.0.0.1'); await once(app.server, 'listening');
  const port = app.server.address().port, url = `ws://127.0.0.1:${port}/ws`, a = client(url), b = client(url); clients.push(a, b);
  timer = setInterval(() => clients.forEach(n => n.update()), 20);
  await a.connect(join); const ticket = a.queueToken;
  assert.ok(ticket); assert.equal(a.code, null);
  // Queue authentication must survive the existing 10-second room join timeout.
  await until(() => a.queueState?.elapsed >= 11, 13000); assert.equal(a.status, 'connected');
  a.sockets.at(-1).terminate(); await until(() => a.status === 'connected' && !a.awaitingWelcome && a.sockets.length === 2);
  assert.equal(a.queueToken, ticket); assert.ok(a.queueState.elapsed >= 11);
  await b.connect({ ...join, char: 'zhuzhu' }); await until(() => a.code && a.code === b.code && a.messages.some(d => d.t === 'room'));
  const room = app.rooms.rooms.get(a.code);
  assert.equal(room.prepareSeconds,60);assert.ok(a.features.includes('match-prep-v2'));
  const revision=room.revision;
  // Both edits are sent from the same broadcast: per-seat revisions accept both.
  for(const [n,char]of[[a,'mage'],[b,'laochen']])n.send({t:'configure',requestId:11,matchId:n.matchId,revision,configRevision:0,char,kit:YY.char(char).acts.slice(1),target:21});
  await until(()=>clients.every(n=>n.messages.some(d=>d.t==='configure_ack'&&d.requestId===11)));
  assert.deepEqual(room.players.map(p=>p.char),['mage','laochen']);assert.equal(room.rules.target,15);
  for (const n of clients) n.send({ t: 'ready', ready: true, revision: room.revision, matchId: n.matchId });
  await until(() => a.start && b.start);
  assert.equal(a.start.matchId, b.start.matchId); assert.equal(a.start.rules.target, 15); assert.equal(a.start.rules.courtMode, '2d');
  for (const n of clients) n.send({ t: 'in', matchId: n.matchId, seq: ++n.seq, move: .5, strafe: -.25, presses: [] });
  await until(() => a.messages.some(d => d.t === 'st' && d.ack.every(Boolean)));
  const state = a.messages.findLast(d => d.t === 'st'); assert.ok(!state.d3); assert.deepEqual(state.sc, [0, 0]);
  assert.ok(a.start.info.startedAt>0);assert.equal(a.start.info.kind,'matchmaking');
  b.close(); await until(() => a.messages.some(d => d.t === 'st' && d.ph === 'over'));
  assert.equal(a.messages.findLast(d => d.t === 'st').w, a.player); assert.equal(a.status, 'connected');
  const completed=a.messages.findLast(d=>d.t==='st'&&d.ph==='over');assert.ok(completed.info.endedAt>=completed.info.startedAt);assert.ok(completed.info.seconds>=0);
  await a.connect(join); assert.ok(a.queueToken); await until(() => app.rooms.rooms.size === 0);
  const health = await (await fetch(`http://127.0.0.1:${port}/healthz`)).json();
  assert.equal(health.matchmaking.queued, 1); assert.ok(health.features.includes('matchmaking-v1'));
  assert.ok(!JSON.stringify(health).includes(a.queueToken));
});
