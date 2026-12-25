'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Rooms, YY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');

const request = (change = {}) => ({ t: 'queue_join', roomProtocol: 2, courtVersion: 2, physicsVersion: YY.PHYSICS_VERSION, courtMode: '2d', target: 7, skills: true, char: 'dingding', kit: YY.skillSet('dingding').act, ...change });
function fake() { return { readyState: 1, bufferedAmount: 0, messages: [], send(s) { this.messages.push(JSON.parse(s)); }, close() { this.readyState = 3; } }; }
function fixture(options = {}) {
  let time = 0; const r = new Rooms({ clock: () => time, ...options }), clients = [];
  const add = d => { const ws = fake(); clients.push(ws); r.message(ws, request(d)); return ws; };
  const advance = (seconds, heartbeat = true) => { time += seconds; if (heartbeat) for (const ws of clients) if (ws.readyState === 1) r.message(ws, { t: 'ping', active: true }); r.step(); };
  const accept = ws => r.message(ws, { t: 'ready', ready: true, revision: ws.slot.room.revision, matchId: ws.slot.room.id });
  return { r, clients, add, advance, accept };
}
function matched(options) { const h = fixture(options), a = h.add(), b = h.add(); return { ...h, a, b, room: a.slot.room }; }

test('fallback gives ready humans priority even on the deadline and excludes cancelled and away tickets', () => {
  const h=fixture(), a=h.add(), away=h.add({skills:false}), cancel=h.add({target:21});
  h.r.message(cancel,{t:'queue_cancel'});h.advance(29.99);
  assert.equal(a.slot,undefined);assert.ok(!Object.hasOwn(a.messages[0],'botAfter'));
  h.r.message(away,{t:'away'});
  a.ticket.fallbackAt=h.r.now();
  const human=h.add();
  assert.equal(a.slot.room,human.slot.room);
  h.advance(26,false);assert.ok(!away.slot);assert.equal(h.r.rooms.size,1);assert.ok(!cancel.ticket);
  h.r.message(away,{t:'ping',active:true});h.r.step();
  assert.ok(away.slot.room.players[1].botLevel);
  h.r.message(away,{t:'queue_cancel'});
  assert.equal(h.r.rooms.size,1);assert.equal(h.r.matchmaking.waiting().length,0);
});

test('a later ticket can reach its fallback first and reconnect preserves its deadline', () => {
  const h=fixture(), first=h.add(), later=h.add({skills:false});
  assert.ok([first,later].every(ws=>ws.ticket.fallbackAt>=30 && ws.ticket.fallbackAt<=55));
  first.ticket.fallbackAt=55;later.ticket.fallbackAt=30;
  const token=later.ticket.token;
  later.readyState=3;h.r.disconnected(later);h.advance(2);
  const resumed=fake();h.clients.push(resumed);h.r.message(resumed,{t:'queue_resume',roomProtocol:2,ticket:token});
  assert.equal(resumed.ticket.fallbackAt,30);
  h.advance(27);assert.ok(!first.slot&&!resumed.slot);
  h.advance(1);assert.ok(resumed.slot);assert.ok(!first.slot);
  h.advance(24);assert.ok(!first.slot);
  h.advance(1);assert.ok(first.slot);
});

for (const courtMode of ['2d']) test('matched AI plays an authoritative '+courtMode+' game with a stable simulated identity through reconnect', () => {
  const h=fixture(), user=h.add({courtMode,skills:true,serveMeter:true}), ticket=user.ticket.token;
  const deadline=user.ticket.fallbackAt;
  assert.ok(Number.isInteger(deadline)&&deadline>=30&&deadline<=55);
  h.advance(deadline-1);assert.ok(!user.slot);
  h.advance(1);const room=user.slot.room,bot=room.players[1],id=bot.identity.id;
  assert.match(id,/^YY[A-F0-9]{16}$/);assert.ok(YY.AI_LEVELS[bot.botLevel]);assert.equal(bot.ready,true);
  assert.equal(h.r.roomState(room).players[1].botLevel,undefined);
  assert.deepEqual(room.rules,{courtMode,skills:true,target:7,cap:11});
  assert.equal(new Set(bot.kit).size,2);assert.ok(bot.kit.every(k=>YY.char(bot.char).acts.includes(k)));
  assert.equal(h.r.roomState(room).players[1].connected,true);
  user.readyState=3;h.r.disconnected(user);
  const live=fake();h.clients.push(live);h.r.message(live,{t:'queue_resume',roomProtocol:2,ticket});
  assert.equal(live.slot.room.players[1].identity.id,id);
  h.accept(live);h.advance(3);
  assert.equal(room.phase,'playing');assert.equal(room.ai.character,bot.char);
  assert.equal(h.r.startMessage(room).info.kind,'matchmaking');
  let seq=0,action=0;
  for(let i=0;i<30000 && room.phase==='playing';i++){
    const m=room.match, serving=m.phase==='serve' && m.server===0 && !m.serving && m.serveT>.8;
    if(i%12===0) h.r.message(live,{t:'in',matchId:room.id,seq:++seq,move:0,presses:serving?[{id:++action,btn:'clear'}]:[]});
    h.advance(YY.C.DT,false);
  }
  assert.equal(room.phase,'over');
  assert.equal(room.endReason,null,'the bot must actually finish, never time out or forfeit');
  assert.ok(room.match.score[room.match.winner]>=7);assert.ok(room.wins[room.match.winner]);
  assert.equal(h.r.matchInfo(room).botLevel,undefined);
  h.r.message(live,{t:'leave'});assert.equal(h.r.rooms.size,0);assert.equal(h.r.matchmaking.tickets.size,0);
});

test('FIFO pairing separates rules, allows post-pair lineups, and never exposes another ticket', () => {
  const h = fixture(), a = h.add(), spatial = h.add({ courtMode: '3d' }), long = h.add({ target: 21 }), plain = h.add({ skills: false });
  const b = h.add();
  assert.equal(a.slot.room, b.slot.room); assert.equal(h.r.rooms.size, 1);
  assert.ok(!spatial.ticket&&!spatial.slot);
  assert.ok([long, plain].every(ws => ws.ticket && !ws.slot));
  assert.equal(a.slot.room.kind, 'matchmaking'); assert.deepEqual(a.slot.room.rules, { courtMode: '2d', skills: true, target: 7, cap: 11 });
  const before = JSON.stringify(h.r.roomState(a.slot.room));
  h.r.message(a, { t: 'configure', char: 'dong', target: 21, revision: 1, configRevision:a.slot.configRevision,matchId:a.slot.room.id });
  assert.equal(a.slot.char,'dong'); assert.equal(a.slot.room.rules.target,7);assert.notEqual(JSON.stringify(h.r.roomState(a.slot.room)),before);
  const state = h.r.roomState(a.slot.room); assert.ok(!JSON.stringify(state).includes(a.ticket.token));
  assert.ok(!JSON.stringify(a.messages).includes(b.ticket.token));
  const outsider = fake(); h.r.message(outsider, { t: 'join', roomProtocol: 2, room: a.slot.room.code });
  assert.match(outsider.messages.at(-1).message, /不支持邀请码/);
});

test('protocol, simulation version, invalid rules and capacity are validated before allocating tickets', () => {
  const h = fixture({ maxQueue: 1 });
  for (const change of [{ roomProtocol: 1 }, { physicsVersion: -1 }, { courtVersion: 0 }, { target: 8 }, { skills: 'yes' }, { courtMode: '4d' }]) {
    const ws = fake(); h.r.message(ws, request(change)); assert.equal(ws.messages.at(-1).t, 'error'); assert.equal(h.r.matchmaking.tickets.size, 0);
  }
  const a = h.add(), token = a.ticket.token; h.advance(2);
  h.r.message(a, request({ target: 21 })); assert.equal(a.ticket.token, token); assert.equal(a.ticket.joined, 0); assert.equal(a.ticket.rules.target, 7);
  const b = h.add(); assert.match(b.messages.at(-1).message, /队列已满/);
  h.r.message(a, { t: 'create', roomProtocol: 2 }); assert.equal(h.r.rooms.size, 0);
});

test('queue cancellation and a cancellation racing pairing remove seats and requeue the other player', () => {
  const h = fixture(), a = h.add(); h.r.message(a, { t: 'queue_cancel' });
  assert.equal(h.r.matchmaking.tickets.size, 0); assert.equal(a.ticket, null);
  const b = h.add(); assert.ok(!b.slot);
  h.r.message(a, request()); assert.ok(a.slot); h.r.message(a, { t: 'queue_cancel' });
  assert.equal(h.r.rooms.size, 0); assert.equal(a.slot, null); assert.equal(b.slot, null);
  assert.equal(b.messages.at(-1).t, 'queue'); assert.match(b.messages.at(-1).reason, /对手已离开/);
  const c = h.add(); assert.equal(b.slot.room, c.slot.room);
});

test('both accept the exact pairing before countdown; stale acceptance and late cancel cannot affect a new game', () => {
  const h = matched(), original = h.room.id;
  h.r.message(h.a, { t: 'ready', ready: true, revision: 1, matchId: 'stale' }); assert.equal(h.a.slot.ready, false);
  h.accept(h.a); h.advance(1); assert.equal(h.room.phase, 'lobby');
  h.accept(h.b); h.advance(2); assert.equal(h.room.phase, 'countdown');
  h.advance(1); assert.equal(h.room.phase, 'playing'); assert.notEqual(h.room.id, original);
  assert.equal(h.a.messages.filter(d => d.t === 'start').length, 1); assert.equal(h.b.messages.filter(d => d.t === 'start').length, 1);
  h.r.message(h.a, { t: 'queue_cancel' }); assert.equal(h.room.phase, 'playing');
});

test('confirmation expiry preserves the accepting player FIFO time and removes the non-accepting player', () => {
  const h = matched(); h.accept(h.a); h.advance(h.r.matchmaking.confirmTimeout);
  assert.equal(h.r.rooms.size, 0); assert.equal(h.a.slot, null); assert.equal(h.a.ticket.joined, 0);
  assert.equal(h.b.ticket, null); assert.equal(h.b.readyState, 3);
  const c = h.add(); assert.equal(h.a.slot.room, c.slot.room); assert.equal(h.a.slot.ready, false);
  assert.match(h.a.messages.findLast(d => d.t === 'queue').reason, /未及时确认/);
});

test('nobody accepting releases both clients and all room and ticket state', () => {
  const h = matched(); h.advance(h.r.matchmaking.confirmTimeout);
  assert.equal(h.r.rooms.size, 0); assert.equal(h.r.matchmaking.tickets.size, 0);
  assert.equal(h.a.messages.at(-1).t, 'ended'); assert.equal(h.b.messages.at(-1).t, 'ended');
});

test('queue reconnect authenticates tickets, retains order, and cannot pair a disconnected or background client', () => {
  const h = fixture(), a = h.add(), token = a.ticket.token;
  const bad = fake(); h.r.message(bad, { t: 'queue_resume', ticket: token, roomProtocol: 2 }); assert.equal(bad.messages.at(-1).t, 'error');
  a.readyState = 3; h.r.disconnected(a); h.advance(3); const b = h.add(); assert.ok(!b.slot);
  const fresh = fake(); h.clients.push(fresh); h.r.message(fresh, { t: 'queue_resume', ticket: token, roomProtocol: 2 });
  assert.equal(fresh.slot.room, b.slot.room); assert.equal(fresh.slot.i, 0); assert.equal(fresh.ticket.joined, 0);
  const c = h.add({ target: 15 }); h.r.message(c, { t: 'away' }); const d = h.add({ target: 15 }); assert.ok(!d.slot);
  h.r.message(c, { t: 'ping', active: true }); h.r.step(); assert.equal(c.slot.room, d.slot.room);
});

test('lost pairing welcome can resume using the queued ticket; disconnected ready-check player must confirm again', () => {
  const h = matched(), ticket = h.a.ticket.token; h.accept(h.a); h.accept(h.b);
  h.a.readyState = 3; h.r.disconnected(h.a); assert.equal(h.room.phase, 'lobby');
  const fresh = fake(); h.clients.push(fresh); h.r.message(fresh, { t: 'queue_resume', roomProtocol: 2, ticket });
  assert.equal(fresh.slot.room, h.room); assert.equal(fresh.slot.ready, false); assert.equal(h.b.slot.ready, true);
  h.accept(fresh); h.advance(3); assert.equal(h.room.phase, 'playing');
});

test('absolute queue timeout, reconnect deadline and capacity waiting do not leak tickets or starve older players', () => {
  const h = fixture({ maxRooms: 1 }), blocker = fake(); h.r.create(blocker, {});
  const a = h.add(), b = h.add(); h.advance(10); assert.ok(!a.slot && !b.slot); assert.equal(a.messages.at(-1).capacity, true);
  h.r.destroy(blocker.slot.room, 'released'); h.advance(.1); assert.equal(a.slot.room, b.slot.room);
  const c = h.add({ target: 15 }); h.advance(180); assert.equal(c.ticket, null); assert.match(c.messages.at(-1).message, /超时/);
  const d = h.add({ target: 21 }), ticket = d.ticket.token; d.readyState = 3; h.r.disconnected(d); h.advance(20);
  assert.equal(h.r.matchmaking.tickets.has(ticket), false);
});

test('public game departure is a forfeit and keeps the survivor result available for the next match', () => {
  const h = matched(); h.accept(h.a); h.accept(h.b); h.advance(3);
  h.room.match.score = [2, 3]; h.r.message(h.a, { t: 'leave' });
  assert.equal(h.room.phase, 'over'); assert.equal(h.room.match.winner, 1); assert.deepEqual(h.room.match.score, [2, 3]);
  assert.deepEqual(h.room.wins, [0, 1]); assert.equal(h.b.readyState, 1);
  assert.ok(!h.b.messages.some(d => d.t === 'ended')); assert.match(h.b.messages.findLast(d => d.t === 'st').endReason, /退出/);
  h.r.message(h.a, { t: 'leave' }); assert.deepEqual(h.room.wins, [0, 1]);
  h.r.message(h.b, { t: 'leave' }); assert.equal(h.r.rooms.size, 0); assert.equal(h.r.matchmaking.tickets.size, 0);
  h.r.message(h.b, request()); const c = h.add(); assert.equal(h.b.slot.room, c.slot.room);
});

test('completed result survives peer leaving; idle/away timeout cannot freeze a public match forever', () => {
  const h = matched(); h.accept(h.a); h.accept(h.b); h.advance(3);
  h.room.match.phase = 'over'; h.room.match.winner = 0; h.r.recordResult(h.room); h.r.message(h.b, { t: 'leave' });
  assert.equal(h.room.match.winner, 0); assert.deepEqual(h.room.wins, [1, 0]); assert.equal(h.a.readyState, 1);
  const other = matched(); other.accept(other.a); other.accept(other.b); other.advance(3);
  other.r.message(other.a, { t: 'away' }); other.advance(19, false);
  other.r.message(other.b, { t: 'in', matchId: other.room.id, seq: 1, move: 0, presses: [] });
  other.advance(1, false); assert.equal(other.room.phase, 'over'); assert.equal(other.room.match.winner, 1);
});

test('background handshake never pairs an absent player and both absent players end without an arbitrary winner', () => {
  const h = fixture(), a = h.add({ active: false }), b = h.add(); assert.equal(h.r.rooms.size, 0);
  h.r.message(a, { t: 'ping', active: true }); h.r.step(); h.accept(a); h.accept(b); h.advance(3);
  h.advance(20, false); assert.equal(h.r.rooms.size, 0); assert.equal(h.r.matchmaking.tickets.size, 0);
  assert.match(a.messages.at(-1).message, /双方/); assert.ok(!a.messages.some(d => d.t === 'st' && d.ph === 'over'));
});

test('ready-check disconnect returns accepted peer to queue; expired queue tokens cannot seize another seat', () => {
  const h = matched(); h.accept(h.b); const ticket = h.a.ticket.token;
  h.a.readyState = 3; h.r.disconnected(h.a); h.advance(h.r.matchmaking.confirmTimeout);
  assert.equal(h.b.slot, null); assert.ok(h.b.ticket); assert.equal(h.r.matchmaking.tickets.has(ticket), false);
  const bad = fake(); h.r.message(bad, { t: 'queue_resume', roomProtocol: 2, ticket }); assert.equal(bad.messages.at(-1).t, 'error');
  const c = h.add(); assert.equal(c.slot.room, h.b.slot.room);
});

test('mobile matchmaking screens fit phones, route loadout editing back, and keep cancel available', () => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height }), a = h.app; a.show('friend'); h.click('matchmaking');
    assert.equal(a.screen, 'matchmaking'); h.click('match-format');h.click('format-15');h.click('match-settings-confirm'); assert.equal(a.settings.target, 15);
    assert.ok(!a.ui.buttons.some(b=>b.id==='match-loadout'),'lineup selection appears after pairing');
    for (const screen of ['matchmaking', 'matching']) {
      a.show(screen); h.frames();
      for (const b of a.ui.buttons.filter(b => !b.disabled && b.h > 0)) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= a.ui.W + 1 && b.y + b.h <= a.ui.H + 1, `${width} ${screen} ${b.id}`);
    }
    h.click('match-cancel'); assert.equal(a.screen, 'matchmaking'); h.app.destroy();
  }
});

// The same SocketTask/JSON protocol runs through the actual app and server here,
// without a network port. Real WebSocket coverage is in matchmaking-network.test.
const drain = () => new Promise(resolve => setImmediate(resolve));
function connectInMemory(h, r) {
  const n = h.app.net; n.config = { serverUrl: 'wss://test.invalid/ws' };
  n.P.wx.connectSocket = () => {
    const handlers = {}, ws = { readyState: 1, bufferedAmount: 0, send(data) { queueMicrotask(() => handlers.message?.({ data })); }, close() { if (this.readyState === 3) return; this.readyState = 3; r.disconnected(this); queueMicrotask(() => handlers.close?.()); } };
    const task = { onOpen: fn => handlers.open = fn, onMessage: fn => handlers.message = fn, onClose: fn => handlers.close = fn, onError: fn => handlers.error = fn,
      send({ data, success, fail }) { if (ws.readyState !== 1) return fail?.(); r.message(ws, JSON.parse(data)); success?.(); }, close() { ws.close(); } };
    queueMicrotask(() => handlers.open?.()); return task;
  };
}
test('a solo mobile match uses the same queue, opponent card, result and history as a paired match',async t=>{
  const h=loadGame(),a=h.app,r=new Rooms({clock:()=>a.net.P.now()/1000});
  t.after(()=>a.destroy());connectInMemory(h,r);
  await a.startMatchmaking();await drain();
  h.texts.length=0;a.ui.draw();
  assert.ok(!h.texts.some(s=>/同规则等待|补位|AI/.test(s)));
  h.advance(55010);a.net.ping();r.step();r.broadcastAll();await drain();
  const state=a.roomState, bot=state.players[1],room=r.rooms.get(a.net.code);
  assert.equal(a.screen,'matching');assert.equal(bot.botLevel,undefined);assert.doesNotMatch(bot.identity.nickname,/AI/);
  h.texts.length=0;a.ui.draw();assert.ok(h.texts.some(s=>s.startsWith('对手 · ')));assert.ok(!h.texts.some(s=>/补位|AI 陪练/.test(s)));
  h.click('match-accept');await drain();
  for(let i=0;i<190;i++){h.frames();r.step();r.broadcastAll();await drain();}
  assert.equal(a.mode,'online');assert.equal(a.matchId,room.id);assert.equal(a.roomScore(),'在线匹配');
  room.match.score=[7,5];room.match.winner=0;room.match.phase='over';r.recordResult(room);r.broadcast(room);
  await drain();for(let i=0;i<90;i++){h.frames();r.step();r.broadcastAll();await drain();}
  assert.equal(a.screen,'result');
  const record=a.result.battle;assert.equal(record.kind,'matchmaking');assert.equal(record.opponentId,bot.identity.id);
  assert.equal(record.level,'');assert.equal(record.target,7);assert.equal(h.YY.battleMode(record),'在线匹配');
  h.click('again');await drain();assert.equal(a.screen,'matching');assert.ok(a.net.queueToken);
});
test('older matchmaking records use neutral labels in history and details without editing the save', t => {
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());
  const record={mode:'online',kind:'match-bot',char:'dong',opponentChar:'nan',opponent:'晚场常客 · AI',
    opponentId:'AI-12345678',level:'hard',won:true,score:[7,5],court:'2d',at:Date.now(),seconds:180};
  h.YY.Profile.d.battles.history=[record];a.show('account');h.click('profile-tabs-history');
  h.texts.length=0;a.ui.draw();h.click('battle-0');a.ui.draw();
  assert.ok(h.texts.includes('晚场常客'));assert.ok(!h.texts.some(s=>s.includes('AI')||s.includes('困难')));
  assert.equal(record.opponent,'晚场常客 · AI');
});

for (const courtMode of ['2d']) test(`actual mobile apps: ${courtMode} queue, confirm, authoritative controls, result and continue matching`, async t => {
  const a = loadGame(), b = loadGame(), r = new Rooms({ clock: () => a.app.net.P.now() / 1000 });
  t.after(() => { a.app.destroy(); b.app.destroy(); });
  for (const h of [a, b]) { connectInMemory(h, r); h.app.settings.courtMode = courtMode; h.app.settings.target = 15; h.app.settings.skills = true; }
  await a.app.startMatchmaking(); await drain(); assert.equal(a.app.screen, 'matching'); assert.ok(a.app.net.queueToken);
  await b.app.startMatchmaking(); await drain(); assert.equal(a.app.roomState.players.length, 2); assert.equal(a.app.roomState.kind, 'matchmaking');
  a.click('match-accept'); b.click('match-accept'); await drain();
  for (let i = 0; i < 190; i++) { a.frames(); b.frames(); r.step(); r.broadcastAll(); await drain(); }
  assert.equal(a.app.mode, 'online'); assert.equal(b.app.mode, 'online'); assert.equal(a.app.view.courtMode, courtMode);
  assert.equal(b.app.R.mirror, true); assert.equal(a.app.matchId, b.app.matchId);
  const room = r.rooms.get(a.app.net.code), seq = room.players[1].seq;
  assert.deepEqual(room.match.serveMeterFor, [0, 1]);
  b.app.ctrlFor[1].push('clear'); b.app.sendInput(); await drain(); r.step(); assert.ok(room.players[1].seq > seq);
  if (courtMode === '3d') assert.ok(b.app.ctrlFor[1].court3D);
  b.app.quit(); await drain();
  for (let i = 0; i < 80; i++) { a.frames(); r.step(); r.broadcastAll(); await drain(); }
  assert.equal(a.app.screen, 'result'); assert.equal(a.app.result.won, true);
  assert.ok(a.texts.includes('继续匹配'));
  await a.app.restart(); await drain(); assert.equal(a.app.screen, 'matching'); assert.ok(a.app.net.queueToken); assert.equal(r.rooms.size, 0);
});

test('actual queue client stays authenticated while waiting, resumes its ticket and stops old callbacks after cancellation', async t => {
  const h = loadGame(), r = new Rooms({ clock: () => h.app.net.P.now() / 1000 }); t.after(() => h.app.destroy()); connectInMemory(h, r);
  await h.app.startMatchmaking(); await drain(); const ticket = h.app.net.queueToken;
  for (let i = 0; i < 720; i++) { h.frames(); r.step(); await drain(); }
  assert.equal(h.app.net.status, 'connected'); assert.equal(h.app.net.awaitingWelcome, false); assert.equal(h.app.net.queueToken, ticket);
  assert.ok(h.app.net.queueState.elapsed >= 11);
  h.app.net.disconnected(); h.advance(800); h.frames(); await drain();
  assert.equal(h.app.net.queueToken, ticket); assert.equal(h.app.net.retrySince, null); assert.equal(r.matchmaking.tickets.size, 1);
  h.app.cancelMatchmaking(); await drain(); assert.equal(h.app.screen, 'matchmaking'); assert.equal(r.matchmaking.tickets.size, 0);
  const first = h.app.startMatchmaking(); h.app.cancelMatchmaking(); const second = h.app.startMatchmaking();
  await Promise.all([first, second]); await drain(); assert.equal(h.app.screen, 'matching'); assert.equal(r.matchmaking.tickets.size, 1);
});
