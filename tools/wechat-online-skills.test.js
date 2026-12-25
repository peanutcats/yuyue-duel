'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { Rooms, YY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const copy = value => JSON.parse(JSON.stringify(value));

// Exercise the actual input, server event serialization, GuestView and RAF path.
// Only the socket transport and wall clock are replaced for deterministic tests.
function onlineGame(t, chars, { legacy = false, skills = true, kits = [null, null], courtMode = '2d', serveMeterFor = [], servePowerFor = [] } = {}) {
  let now = .1;
  const rooms = new Rooms({ clock: () => now });
  const sockets = [0, 1].map(() => ({ readyState: 1, bufferedAmount: 0, messages: [],
    send(raw) { this.messages.push(JSON.parse(raw)); }, close() { this.readyState = 3; } }));
  rooms.create(sockets[0], { char: chars[0], skills, venue: 'neon', kit: kits[0], courtMode, courtVersion:2,
    serveMeter: serveMeterFor.includes(0), servePower: servePowerFor.includes(0) });
  const room = sockets[0].slot.room;
  rooms.join(sockets[1], { room: room.code, char: chars[1], kit: kits[1], courtVersion:2,
    serveMeter: serveMeterFor.includes(1), servePower: servePowerFor.includes(1) });
  for (const ws of sockets) rooms.ready(ws.slot, { ready: true, revision: room.revision });
  rooms.start(room);
  const clients = sockets.map((ws, i) => {
    const h = loadGame(), { app } = h;
    t.after(() => app.destroy());
    app.net.player = i; app.net.code = room.code; app.net.features = legacy ? ['skills', 'ready-room-v1'] : rooms.features;
    app.net.serverTime = () => now;
    app.net.send = packet => { rooms.message(ws, copy(packet)); return true; };
    app.startOnline(rooms.startMessage(room));
    return h;
  });
  function deliver(i, packet) {
    const sn = copy(packet);
    if (legacy) for (const event of sn.ev || []) delete event.skillId;
    clients[i].app.serverMessage(sn);
  }
  function broadcast() {
    rooms.broadcast(room);
    sockets.forEach((ws, i) => deliver(i, ws.messages.at(-1)));
  }
  function frames(count = 1) {
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 2; j++) { now += YY.C.DT; rooms.step(); }
      broadcast();
      for (const h of clients) h.frames();
    }
  }
  function tap(i, id) {
    const h = clients[i], button = h.app.ui.controls.find(b => b.id === id);
    assert.ok(button, id + ' control exists');
    h.touch('Start', [[1, button.x, button.y]]); h.touch('End', [[1, button.x, button.y]]);
  }
  /** 进入回合：球高高地停在空中（多数技能只能在回合中、有球在飞时发动） */
  function rally(by = 0) {
    const m = room.match; m.phase = 'rally'; m.serving = null;
    Object.assign(m.shuttle, { x: by ? 1.5 : -1.5, y: 5, vx: 0, vy: 2, live: true, held: false, lastHitter: by, crossedNet: false, netHit: false, ctl: null });
  }
  sockets.forEach((ws, i) => deliver(i, ws.messages.at(-1)));
  frames(3);
  return { rooms, room, sockets, clients, frames, broadcast, deliver, tap, rally };
}

test('both WeChat seats receive the opening balance and the stamina from point-energy overflow', t => {
  const game = onlineGame(t, ['dingding', 'canglan']);
  const { match: m } = game.room, [p, opponent] = m.players;
  assert.deepEqual(m.players.map(seat => seat.energy), [10, 10]);
  for (const { app } of game.clients) assert.equal(app.view.players[app.playerIndex].energy, 10);

  Object.assign(p, { energy: 99, stamina: 50, stamDelay: 1 });
  Object.assign(m.shuttle, { lastHitter: 0, netHit: false });
  m.scorePoint(4);
  assert.deepEqual([p.energy, p.stamina, opponent.energy], [100, 51, 15]);
  game.frames(5);
  for (const { app } of game.clients) {
    assert.deepEqual([app.view.players[0].energy, app.view.players[0].stamina, app.view.players[1].energy], [100, 51, 15]);
  }
});

for (const courtMode of ['2d']) test(courtMode + ': both clients see the gravity threshold and the prepaid window at zero balance', t => {
  const g = onlineGame(t, ['lingfeng', 'xingxing'], { courtMode, kits: [null, ['zhongli', 'yueliang']] });
  const m = g.room.match, p = m.players[1];
  g.rally(0);
  p.energy = 18.8;
  g.broadcast();
  g.frames(6);
  for (const { app, YY: Y } of g.clients) {
    const v = app.view, guest = v.players[1];
    assert.equal(guest.energy, 18.8);
    assert.equal(Y.skillState(v, guest, 'zhongli').canAct, false);
  }
  p.energy = 19;
  g.broadcast();
  g.frames(6);
  for (const { app, YY: Y } of g.clients) {
    const v = app.view, state = Y.skillState(v, v.players[1], 'zhongli');
    assert.equal(state.label, '等标记球');
    assert.ok(state.canAct);
  }
  g.tap(1, 'skill');
  g.frames(10);
  assert.equal(p.energy, 0);
  for (const { app, YY: Y } of g.clients) {
    const v = app.view, state = Y.skillState(v, v.players[1], 'zhongli');
    assert.equal(v.players[1].energy, 0);
    assert.ok(state.active && state.remaining > 0 && state.remaining <= .5);
  }
  g.frames(30);
  assert.equal(p.buff.gravOn, 0);
  for (const { app } of g.clients) assert.ok(app.view.players[1].buff.gravRest > 0);
});

for (const courtMode of ['2d']) test(courtMode + ': timed and forced-error energy reach both WeChat clients', t => {
  const g = onlineGame(t, ['lingfeng', 'canglan'], { courtMode });
  const { match: m } = g.room, [p, opponent] = m.players;
  const energies = () => m.players.map(seat => seat.energy);
  const verifyViews = expected => {
    assert.deepEqual(energies(), expected);
    for (const { app } of g.clients) assert.deepEqual(Array.from(app.view.players, seat => seat.energy), expected);
  };
  g.rally(0);
  Object.assign(m.shuttle, { x: 3, y: 2, z: 0, vx: -6, vy: 2, crossedNet: true, isServe: true, shot: 'lserve' });
  m.afterHit(opponent, { type: 'drive' }, .7, {});
  Object.assign(m.shuttle, { y: 100, vx: 0, vy: 0, vz: 0 });
  g.frames(119);
  verifyViews([10, 12]);
  g.frames(1);
  assert.deepEqual(energies(), [11, 13]);
  g.frames(8); // Allow the guest view's snapshot interpolation to catch up.
  verifyViews([11, 13]);

  Object.assign(m.shuttle, { x: -3, y: 2, vx: 6, vy: 2, crossedNet: true, isServe: false, shot: 'drive' });
  m.afterHit(p, { type: 'lift' }, .38, { stretch: true });
  m.scorePoint(8);
  g.frames(1);
  for (const socket of g.sockets) assert.equal(socket.messages.at(-1).ev.find(e => e.type === 'point').pressureEnergy, 1);
  g.frames(8);
  verifyViews([18, 17]);
});

for (const courtMode of ['2d']) test(courtMode + ': the guest serves with the displayed power and keeps mixed-client compatibility', t => {
  const g = onlineGame(t, ['dingding', 'lingfeng'], { courtMode, serveMeterFor: [1], servePowerFor: [0] });
  const m = g.room.match, h = g.clients[1], a = h.app, seat = g.sockets[1].slot;
  m.server = 1;
  m.resetPoint(false);
  g.frames(8);
  assert.equal(g.clients[0].app.serveControlPlayer(), null);
  assert.equal(a.serveControlPlayer(), 0, 'online uses the local controls even from the second seat');

  const move = a.ui.controls.find(b => b.stick || b.id === 'left');
  const p = m.players[1], oldX = p.x, oldZ = p.z;
  h.touch('Start', [[5, move.x, move.y]]);
  if (move.stick) h.touch('Move', [[5, move.x - 48, move.y]]);
  g.frames(10);
  assert.ok(courtMode === '3d' ? Math.abs(p.z - oldZ) > .25 : p.x - oldX > .25);
  h.touch('End', [[5, move.x, move.y]]);

  const seq = seat.seq;
  g.tap(1, 'jump');
  g.tap(0, 'jump');
  assert.equal(seat.seq, seq);
  assert.ok(!g.sockets[0].slot.queue.some(action => action.btn === 'jump'));
  g.rooms.input(seat, { matchId: g.room.id, seq: seq + 1, move: 0, presses: [{ id: seat.action + 1, btn: 'clear', serveAt: -1 }] });
  assert.equal(seat.seq, seq);
  const shown = a.view.serveT, expected = a.view.serveMeter();
  m.serveT = shown + .17;
  g.tap(1, 'smash');
  assert.deepEqual(seat.queue.at(-1), { btn: 'smash', serveAt: shown });
  g.frames();
  assert.equal(m.serving.power, expected);
  assert.deepEqual(g.sockets[1].messages.at(-1).sp, expected);
  g.frames(10);
  assert.equal(m.phase, 'rally');
  assert.equal(m.shuttle.shot, 'drive');
  assert.equal(m.shuttle.isServe,true);
  for(const client of g.clients){
    const v=client.app.view;
    assert.equal(v.shuttle.shot,'drive');
    assert.equal(v.shuttle.isServe,true);
    for(const kind of ['board','gate','geoPlane','mini','vineNet','paperCart','paperPuppet','paperStage','gardenGust']){
      assert.equal(client.YY.serveDeviceOpacity(v,{k:kind}),1);
    }
    assert.equal(client.YY.serveDeviceOpacity(v,{k:'geoNode',guard:true}),1);
    assert.equal(client.YY.serveDeviceOpacity(v,{k:'specimen',recipe:'pitcher'}),1);
  }
  assert.ok(-m.pred.landX > 3 && -m.pred.landX < 5.2);
  assert.equal(m.stats[1].perfect, 0);
  const receiver=m.players[0];
  m.afterHit(receiver,{type:'drive',vx:8,vy:3,vz:0},.72,{});
  g.frames(5);
  for(const client of g.clients){
    assert.equal(client.app.view.shuttle.isServe,false);
    assert.equal(client.YY.serveDeviceOpacity(client.app.view,{k:'gate'}),1);
  }

  m.server = 0;
  m.resetPoint(false);
  g.frames(8);
  assert.equal(g.clients[0].app.serveControlPlayer(), null);
  g.rooms.input(g.sockets[0].slot, { matchId: g.room.id, seq: g.sockets[0].slot.seq + 1, move: 0,
    presses: [{ id: g.sockets[0].slot.action + 1, btn: 'serve', power: 'weak' }] });
  g.frames(10);
  assert.equal(m.phase, 'rally');
  assert.equal(m.shuttle.shot, 'sserve');
});

test('quiet seats send four inputs per second, with movement and button presses sent immediately', t => {
  const g = onlineGame(t, ['dingding', 'lingfeng']);
  const times = g.sockets.map(ws => ws.slot.seq), time = g.room.match.time;
  g.frames(120);
  for (const [i, ws] of g.sockets.entries()) assert.ok(ws.slot.seq - times[i] >= 7 && ws.slot.seq - times[i] <= 9);
  assert.ok(g.room.match.time - time > 1.9, 'both seats stay well within the server liveness deadline');
  const h = g.clients[0], seat = g.sockets[0].slot, input = seat.seq;
  const right = h.app.ui.controls.find(b => b.id === 'right');
  h.touch('Start', [[5, right.x, right.y]]);
  assert.equal(seat.move, 1);
  assert.ok(seat.seq > input);
  g.tap(0, 'clear');
  assert.equal(seat.queue.at(-1).btn, 'clear');
  h.touch('End', [[5, right.x, right.y]]);
  assert.equal(seat.move, 0);
  h.app.togglePause();
  assert.equal(seat.away, true);
  h.app.togglePause();
  assert.equal(seat.away, false, 'resume sends an immediate heartbeat even if the stick stays neutral');
  const afterPause = seat.seq;
  h.frames(3, 400);
  assert.equal(seat.seq - afterPause, 3, 'the heartbeat uses wall time during long frames');
});

test('retired court requests cannot create an unplayable room', () => {
  const rooms = new Rooms(), sent = [];
  const socket = { readyState:1, bufferedAmount:0, send(raw){sent.push(JSON.parse(raw));} };
  rooms.create(socket, { courtMode:'3d', courtVersion:2 });
  assert.ok(!socket.slot);
  assert.match(JSON.stringify(sent), /横版/);
});

for (const courtMode of ['2d']) test(courtMode + ' online grades use the server contact on both client views', t => {
  const g = onlineGame(t, ['dingding', 'lingfeng'], { courtMode, skills: false });
  g.rally(1);
  const m = g.room.match, p = m.players[0];
  p.z = .52;
  Object.assign(m.shuttle, { x: -3.55, y: 2.15, z: 1.72, held: false, crossedNet: true, oppQ: 1 });
  m.beginSwing(p, 'clear');
  p.swing.t = YY.C.SW_SWEET;
  m.doHit(p, p.swing, .05, m.reachFor(p));
  const event = m.events.find(e => e.type === 'hit');
  assert.ok(event.q >= .85);
  g.frames(12);
  for (const [seat, { app, texts }] of g.clients.entries()) {
    const notice = app.R.hitNotices[p.idx];
    assert.deepEqual([notice.x, notice.y, notice.z], [event.x, event.y, event.z ?? 0]);
    assert.equal(app.R.mirror, seat === 1);
    assert.ok(texts.includes('完美击球'));
  }
});

for (const courtMode of ['2d']) test(courtMode+' online: prepare two reflectors and a prism before serving', t => {
  const kits = [['fanshe','zipao'], ['pingyi','fanshe']];
  const g = onlineGame(t, ['xiaohong','xiaohong'], {courtMode,kits});
  const m = g.room.match, [a,b] = m.players;
  a.energy = YY.SKILLS.fanshe.cost; b.energy = YY.SKILLS.pingyi.cost;
  g.broadcast(); g.frames(8);
  g.tap(0,'skill'); g.tap(1,'skill'); g.frames(32);
  const board = m.geometryBoards(a)[0], prism = m.entOf('geoPlane',1);
  assert.ok(board && prism); assert.equal(a.energy,0); assert.equal(b.energy,0);
  const own = g.clients[0].app.view;
  assert.ok(YY.skillState(own,own.players[0],'fanshe').canAct, 'free second reflector lights up with zero energy');
  g.tap(0,'skill'); g.frames(12);
  assert.equal(m.geometryBoards(a).length,2);
  assert.equal(m.phase,'serve'); assert.ok(m.shuttle.held);
  assert.equal(board.age,0); assert.equal(prism.age,0); assert.equal(prism.n,1);
  for (const h of g.clients) assert.ok(h.app.view.ents.some(e => e.k === 'geoPlane' && e.o === 1));
  g.tap(m.server,'clear'); g.frames(18);
  assert.equal(m.phase,'rally'); assert.ok(board.age>0 && prism.age>0);
  assert.ok(m.shuttle.isServe && !m.shuttle.ctl && prism.n===1);
});

// 每个角色挑一个“回合中随时能放”的主动技能放在第一格
const READY = { xiaoguan:'nuoxiang',linyu:'jiaoyan',muqiu:'qianhua',pupil:'dixia', zhuzhu:'feibai',sun:'gongdan',dong:'lingxin', bobo:"jibei",miaomiao:"bianpai",mage:"gongwei",nan:"sanbu", lingfeng: 'fengkou', canglan: 'chaolai', xiaohong: 'fanshe', ranran: 'tangqiu', ruibao: 'huiguo', xingxing: 'yueliang', dingding: 'shensuo',
  houzi: 'jindou', lu: 'fuzhi', laochen: 'shuangji', guoge: 'jiepan', tianchu: 'jingxiang', zhu: 'jiezou', tengzong: 'feisuo' };
for (const char of YY.CHARS) for (const player of [0, 1]) {
  test(`online ${char.id}: player ${player} uses skill and both clients keep rendering and sending input`, t => {
    const chars = ['lingfeng', 'canglan']; chars[player] = char.id;
    const id = READY[char.id], kits = [null, null]; kits[player] = [id, char.acts.find(a => a !== id)];
    const g = onlineGame(t, chars, { kits }), effects = [[], []];
    g.clients.forEach(({ app }, i) => {
      const cutIn = app.R.skillCutIn.bind(app.R);
      app.R.skillCutIn = (id, left) => { effects[i].push({ id, left }); cutIn(id, left); };
    });
    g.room.match.players[player].energy = 100; g.rally(player);
    g.broadcast(); g.frames(3);
    if(char.id==='xiaoguan'){const opponent=g.room.match.players[1-player];opponent.vx=opponent.dir*3;g.tap(player,'sketch');g.frames(1);opponent.vx=opponent.dir*3;}
    g.tap(player, 'skill'); g.frames(1);
    const packets = g.sockets.map(ws => copy(ws.messages.at(-1)));
    const event = packets[0].ev.find(e => e.type === 'skill');
    assert.ok(event, 'server accepted the skill press');
    // Drain the interpolation buffer through real app frames, where the freeze occurred.
    g.frames(5);
    for (const [i, h] of g.clients.entries()) {
      // 隐身技能（田楚的幻术）只在施放者自己这边播放特写，对手看不出她出了招
      const seen = YY.SKILLS[id].stealth && player !== i ? [] : [{ id, left: player === i }];
      assert.deepEqual(effects[i], seen);
      assert.ok(h.app.raf != null, 'next frame is still scheduled');
    }
    assert.equal(event.skillId, id, 'wire payload preserves the skill identifier');
    assert.ok(Number.isSafeInteger(event.id), 'wire sequence is still numeric');
    assert.deepEqual(packets[0].ev, packets[1].ev);
    assert.ok(g.room.match.players[player].energy < 100, 'skill consumes authoritative energy');
    // Duplicate events in a later snapshot must not play the cut-in a second time.
    g.clients.forEach((h, i) => g.deliver(i, { ...g.sockets[i].messages.at(-1), ev: packets[i].ev }));
    g.frames(5);
    for (const list of effects) assert.ok(list.length <= 1);
    const seq = g.sockets.map(ws => ws.slot.seq), ticks = g.clients.map(h => h.app.tickN);
    const time = g.room.match.time;
    // Keep the match alive beyond the server's 1.2-second input timeout.
    g.frames(90);
    assert.ok(g.room.match.time > time + 1);
    g.clients.forEach((h, i) => {
      assert.ok(h.app.tickN > ticks[i]); assert.ok(g.sockets[i].slot.seq > seq[i]);
      assert.equal(h.app.serverWait, null); assert.ok(h.app.raf != null);
    });
  });
}

test('online skill effects also work with legacy servers that only send numeric event IDs', t => {
  const g = onlineGame(t, ['laochen', 'zhu'], { legacy: true });
  for (const player of [0, 1]) {
    g.room.match.players[player].energy = 100; g.rally(player); g.broadcast(); g.frames(3);
    g.tap(player, 'skill'); g.frames(6);
    for (const [viewer,{ app }] of g.clients.entries()) {
      const id=g.room.match.players[player].skill;
      if(!YY.SKILLS[id].stealth||viewer===player)assert.equal(app.R.cutin.id,id);
      else assert.notEqual(app.R.cutin?.id,id,'stealth cast is not announced to the opponent');
      assert.ok(app.raf != null);
    }
  }
});

test('simultaneous skills render once, resume does not replay them, and new rounds reset event deduplication', t => {
  const g = onlineGame(t, ['lingfeng', 'canglan']), effects = [[], []];
  g.clients.forEach(({ app }, i) => {
    const cutIn = app.R.skillCutIn.bind(app.R);
    app.R.skillCutIn = (id, left) => { effects[i].push(id); cutIn(id, left); };
  });
  g.room.match.players.forEach(p => { p.energy = 100; }); g.rally(1); g.broadcast(); g.frames(3);
  g.tap(0, 'skill'); g.tap(1, 'skill'); g.rooms.step(); g.rooms.broadcast(g.room);
  const events = copy(g.sockets[0].messages.at(-1).ev);
  assert.equal(events.filter(e => e.type === 'skill').length, 2);
  // Repetition within a single received packet must also be deduplicated.
  for (let i = 0; i < 2; i++) g.deliver(i, { ...g.sockets[i].messages.at(-1), ev: [...events, ...events] });
  g.frames(6);
  for (const list of effects) assert.deepEqual(list, ['yuyue', 'chaolai']);

  const eventId = g.clients[1].app.lastEventId;
  g.clients[1].app.startOnline(g.rooms.startMessage(g.room));
  assert.equal(g.clients[1].app.lastEventId, eventId);
  g.deliver(1, { ...g.sockets[1].messages.at(-1), ev: events }); g.frames(6);
  assert.equal(effects[1].length, 2);
  g.room.match.ents = g.room.match.ents.filter(e => e.k !== 'pool'); // 潮来同时只能有一片积水
  g.room.match.players[1].energy = 100; g.room.match.players[1].skillCd = 0; g.rally(1); g.broadcast(); g.frames(3); // 防连点保护过后再放
  g.tap(1, 'skill'); g.frames(6);
  for (const list of effects) assert.equal(list.length, 3, 'new events still play after resume');

  const oldMatch = g.room.id;
  g.room.match.phase = 'over'; g.room.match.winner = 0; g.rooms.rematch(g.room);
  for (const ws of g.sockets) g.rooms.ready(ws.slot, { ready: true, revision: g.room.revision });
  g.rooms.start(g.room); assert.notEqual(g.room.id, oldMatch);
  for (const { app } of g.clients) {
    app.startOnline(g.rooms.startMessage(g.room)); assert.equal(app.lastEventId, 0);
  }
  g.room.match.players[0].energy = 100; g.rally(1); g.broadcast(); g.frames(3);
  g.tap(0, 'skill'); g.frames(6);
  for (const list of effects) { assert.equal(list.length, 4); assert.equal(list.at(-1), 'yuyue'); }
});

test('unknown skill effects cannot stop later events or either client frame loop', t => {
  const g = onlineGame(t, ['lingfeng', 'canglan']);
  g.room.match.emit({ type: 'skill', p: 0, id: 'future-skill' });
  g.room.match.emit({ type: 'skill', p: 99, id: 'yuyue' });
  g.room.match.emit({ type: 'skillProc', p: 99, id: 'yati', label: 'invalid player' });
  g.room.match.emit({ type: 'skill', p: 1, id: 'chaolai' });
  g.rooms.collect(g.room); g.broadcast(); g.frames(6);
  for (const { app } of g.clients) {
    assert.equal(app.R.cutin.id, 'chaolai');
    assert.ok(app.raf != null);
  }
});

test('skill proc events retain their identifier without showing floating text', t => {
  const g = onlineGame(t, ['guoge', 'laochen']);
  const received = g.clients.map(({ app }) => {
    const seen = [], handleEvent = app.handleEvent.bind(app);
    app.handleEvent = (event, match) => {
      if (event.type === 'skillProc') seen.push(event.id);
      handleEvent(event, match);
    };
    return seen;
  });
  for (const [p, id] of [[0, 'jiepan'], [1, 'yati']]) {
    const label = 'proc-' + id;
    g.room.match.emit({ type: 'skillProc', p, id, label });
    g.rooms.collect(g.room); g.broadcast(); g.frames(6);
    for (const [i, { app }] of g.clients.entries()) {
      assert.equal(received[i].at(-1), id);
      assert.ok(!app.R.texts.some(effect => effect.text === label));
    }
  }
});

test('disabled room skills reject skill actions and keep both clients running', t => {
  const g = onlineGame(t, ['lingfeng', 'canglan'], { skills: false });
  g.room.match.players.forEach(p => { p.energy = 100; });
  for (const [i, h] of g.clients.entries()) {
    assert.ok(!h.app.ui.controls.some(b => b.id === 'skill'));
    g.rooms.message(g.sockets[i], { t: 'in', matchId: g.room.id, seq: ++h.app.net.seq,
      move: 0, presses: [{ id: ++h.app.net.action, btn: 'skill' }] });
  }
  g.frames(90);
  for (const { app } of g.clients) { assert.equal(app.R.cutin, null); assert.ok(app.raf != null); }
  assert.ok(g.room.match.players.every(p => p.energy === 100));
});

for (const player of [0,1]) for(const btn of ['clear','drop','smash',null]) {
 test(`online teacher: player ${player}, ${btn||'no swing'} keeps manual charges, authoritative contact and both loops alive`,t=>{
  const chars=['lingfeng','canglan'],kits=[null,null];chars[player]='zhu';kits[player]=['tingyixia','jiezou'];
  const g=onlineGame(t,chars,{kits}),m=g.room.match,p=m.players[player];g.rally(1-player);m.shuttle.live=false;p.x=p.side*3;p.energy=100;g.broadcast();g.frames(2);
  g.tap(player,'skill');g.frames(16);const zone=m.entOf('teacherPlan',player);assert.ok(zone);assert.equal(zone.n,2);assert.equal(m.shuttle.ctl,null);
  Object.assign(m.shuttle,{x:p.x+p.dir*.65,y:btn==='smash'?3.2:1.85,vx:-p.dir*2.5,vy:0,live:true,held:false,netHit:false,lastHitter:1-player,crossedNet:true,selfToss:-1});
  if(btn==='smash'){p.y=.65;p.onGround=false;p.vy=1;}
  m.rePred();g.broadcast();g.frames(1);
  if(btn)g.tap(player,btn);g.frames(btn?18:10);
  assert.equal(m.shuttle.ctl,null);
  if(btn){assert.equal(m.shuttle.lastHitter,player);assert.equal(zone.n,btn==='smash'?2:1);if(btn!=='smash')assert.ok(m.shuttle.teacherTrap||m.shuttle.teacherTarget);}
  else {assert.equal(zone.n,2);assert.equal(m.shuttle.lastHitter,1-player);}
  for(const ws of g.sockets){const frame=ws.messages.findLast(s=>s.t==='snap');if(frame?.k)assert.ok(frame.k.e.some(e=>e.k==='teacherPlan'&&e.n===zone.n));}
  const ticks=g.clients.map(h=>h.app.tickN),seq=g.sockets.map(ws=>ws.slot.seq),time=m.time;g.frames(90);assert.ok(m.time>time+1);
  g.clients.forEach((h,i)=>{assert.ok(h.app.raf!=null);assert.ok(h.app.tickN>ticks[i]);assert.ok(g.sockets[i].slot.seq>seq[i]);assert.equal(h.app.serverWait,null);});
 });
}

for(const courtMode of ['2d'])for(const owner of[0,1])test(`online ink surge ${courtMode} owner ${owner}: spray and blindness remain per seat and expire`,t=>{
 const chars=['lingfeng','lingfeng'];chars[owner]='zhuzhu';const g=onlineGame(t,chars,{courtMode}),m=g.room.match,p=m.players[owner],o=m.players[1-owner];g.rally(owner);
 assert.equal(m.courtMode==='3d',courtMode==='3d');
 p.cnt.club.inkCount=1;p.cnt.club.inkReady=true;
 Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,selfToss:-1,x:o.x+o.dir*.5,y:1.6,z:o.z||0,vx:-o.dir*6,vy:-1,vz:0,speed:6,crossedNet:true,lastHitter:owner,clubShot:{owner,at:m.time,ink:true}});
 const packed=YY.skPack(m);assert.equal(packed.cf.ink,true);assert.equal(YY.clubInkReady(m,p),true);
 o.swing={btn:'clear',t:YY.C.SW_SWEET,style:'clear',dur:.4};m.doHit(o,o.swing,0,m.reachFor(o));o.swing=null;g.broadcast();g.frames(3);
 const event=g.sockets[0].messages.flatMap(x=>x.ev||[]).find(e=>e.inkBurst);assert.equal(event.skillId,'moyun');assert.ok(Number.isSafeInteger(event.id));
 for(const[i,h]of g.clients.entries()){
  const v=h.app.view;assert.equal(v.players[owner].cnt.club.inkCount,1);assert.equal(v.players[owner].cnt.club.inkReady,true);assert.ok(v.players[owner].cnt.club.inkBurst);assert.equal(v.players[owner].cnt.club.inkBurst.y,1.6);assert.ok(v.players[1-owner].cnt.club.inkBlind);assert.equal(v.shuttle.clubShot,null);assert.equal(h.YY.clubVisibility(v,i).hidden,false);assert.equal(h.YY.clubHintHidden(v,i),i!==owner);assert.equal(h.YY.clubInkBlind(v,i)!=null,i!==owner);
 }
 // Keep the rally alive while the timed status expires, then deliver real frames.
 Object.assign(m.shuttle,{y:7,vy:0,vx:0,clubShot:null});g.frames(110);
 for(const[i,h]of g.clients.entries())assert.equal(h.YY.clubInkBlind(h.app.view,i),null);
});

for(const courtMode of['2d'])test(`online club 1.21 ${courtMode}: timing cue and hot enhancement are identical in both views`,t=>{
 const g=onlineGame(t,['sun','zhuzhu'],{courtMode,kits:[['gongdan','kongjie'],['feibai','liubai']]}),m=g.room.match,p=m.players[1],sun=m.players[0];g.rally(0);p.x=p.side*3;p.z=0;p.vx=p.vy=p.vz=0;p.stamina=100;
 Object.assign(m.shuttle,{x:p.x+p.dir*2,y:2.3,z:0,vx:-p.dir*4,vy:-1,vz:0,speed:4,crossedNet:true});m.rePred();m.clubTiming(p);assert.ok(p.cnt.club.timing);sun.cnt.club.hot=true;m.cast(sun,'gongdan');g.broadcast();g.frames(3);
 for(const h of g.clients){const v=h.app.view;assert.ok(v.players[1].cnt.club.timing);assert.equal(v.players[0].cnt.club.ready.gongdan.n,2);assert.equal(v.players[0].cnt.club.ready.gongdan.hot,true);assert.equal(v.players[0].cnt.club.hot,false);}
 assert.deepEqual(copy(g.clients[0].app.view.players[1].cnt.club.timing),copy(g.clients[1].app.view.players[1].cnt.club.timing));
});
for(const courtMode of['2d'])test(`online club 1.21 ${courtMode}: remote counter press clears blindness and recovers immediately`,t=>{
 const g=onlineGame(t,['zhuzhu','dong'],{courtMode,kits:[['feibai','liubai'],['rongzai','lingxin']]}),m=g.room.match,p=m.players[1];g.rally(0);p.energy=16;p.cnt.club.inkBlind={t:1.6,T:1.6};p.cnt.club.overload={n:2,t:8};p.buff.prismGlare=1;p.cooldown=.4;g.broadcast();g.frames(3);g.tap(1,'skill');g.frames(5);
 assert.ok(m.clubReady(p,'rongzai'));assert.equal(p.energy,0);assert.ok(p.cooldown<=0);assert.ok(!p.cnt.club.inkBlind&&!p.cnt.club.overload&&!p.buff.prismGlare);
 for(const h of g.clients){assert.ok(h.app.view.players[1].cnt.club.ready.rongzai);assert.equal(h.YY.clubVisibility(h.app.view,1).hidden,false);}
});
for(const courtMode of ['2d'])test(`online Yunheng ${courtMode}: two overload returns and cache rewards reach both views`,t=>{
 const g=onlineGame(t,['lingfeng','dong'],{courtMode,kits:[null,['lingxin','kuorong']]}),m=g.room.match,[o,p]=m.players;
 g.rally(0);for(const player of [o,p]){player.x=player.side*3;player.z=0;}p.energy=20;
 g.broadcast();g.frames(3);g.tap(1,'skill');g.frames(10);
 assert.equal(p.energy,0);
 const checkViews=(charges,cache)=>{
  for(const {YY:Y,app} of g.clients){
   const v=app.view,player=v.players[1],phase=Y.skillState(v,player,'lingxin');
   assert.equal(phase.charges,charges);
   if(charges)assert.equal(phase.maxCharges,2);
   assert.deepEqual(copy(Y.skillPassiveState(v,player)),{label:'缓存',value:cache,max:3});
  }
 };
 const returnBall=player=>{
  player.cooldown=0;player.swing=null;player.shotQueue3D=null;
  Object.assign(m.shuttle,{x:player.x+player.dir*.65,y:1.85,z:0,vx:-player.dir*2.5,vy:0,vz:0,speed:2.5,
   live:true,held:false,netHit:false,lastHitter:1-player.idx,crossedNet:true,selfToss:-1,ctl:null});
  m.rePred();g.broadcast();g.frames();g.tap(player.idx,'clear');
  for(let i=0;i<20&&m.shuttle.lastHitter!==player.idx;i++)g.frames();
  assert.equal(m.shuttle.lastHitter,player.idx);
  g.frames(5);
 };
 checkViews(2,0);
 returnBall(p);assert.equal(m.shuttle.clubShot?.load,true);checkViews(1,0);
 const energy=p.energy;returnBall(o);assert.equal(p.energy,energy+3);checkViews(1,1);
 returnBall(p);assert.equal(m.shuttle.clubShot?.load,true);checkViews(null,1);
});

for(const courtMode of ['2d'])for(const owner of[0,1])test(`online teacher ${courtMode} owner ${owner}: private body, timed echo and reveal agree in both native clients`,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[owner]='zhu';kits[owner]=['jiezou','tingyixia'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner];g.rally(1-owner);m.shuttle.live=false;p.x=p.side*3;p.z=0;p.energy=100;g.broadcast();g.frames(2);
 g.tap(owner,'skill');g.frames(20);assert.ok(m.entOf('teacherEcho',owner));
 for(const[i,h]of g.clients.entries()){
  const v=h.app.view,q=v.players[owner];assert.equal(h.YY.teacherAlpha(v,q,i),i===owner?.27:0);assert.ok(v.ents.some(e=>e.k==='teacherEcho'&&e.o===owner));
 }
 // The real hand remains idle; only the echo is placed on the incoming stroke.
 const echo=m.entOf('teacherEcho',owner);Object.assign(echo,{age:.5,react:0,cool:0,seen:m.hitCount,vx:0,vz:0});
 Object.assign(m.shuttle,{x:echo.x+p.dir*.43,y:1.43,z:echo.z||0,vx:-p.dir*3,vy:0,vz:0,speed:3,live:true,held:false,crossedNet:true,lastHitter:1-owner,netHit:false,selfToss:-1});m.rePred();
 const energy=p.energy;g.frames(3);assert.equal(m.shuttle.lastHitter,1-owner);
 g.tap(owner,'skill');g.frames(5);assert.equal(m.shuttle.lastHitter,owner);assert.equal(p.energy,energy+1);assert.equal(YY.teacherConcealed(m,p),true);
 for(const h of g.clients){const v=h.app.view;assert.ok(v.ents.find(e=>e.k==='teacherEcho'&&e.o===owner)?.sw?.hit);assert.equal(v.players[owner].cnt.teacher.show,0);}
 // Takeoff reveals the real body immediately on both clients, before a smash can land.
 m.shuttle.live=false;p.land=0;g.tap(owner,'jump');g.frames(3);assert.equal(p.onGround,false);
 for(const[i,h]of g.clients.entries()){const v=h.app.view,q=v.players[owner];assert.equal(h.YY.teacherAlpha(v,q,i),1);assert.equal(h.YY.teacherHudPlayer(v,q,i),q);assert.equal(h.YY.teacherApparent(v,q,i),q);}
 g.frames(70);assert.equal(p.onGround,true);assert.ok(p.buff.teacherHide>0);
 for(const[i,h]of g.clients.entries())assert.equal(h.YY.teacherAlpha(h.app.view,h.app.view.players[owner],i),i===owner?.27:0);
 m.teacherReveal(p,.8);g.broadcast();g.frames(2);
 for(const h of g.clients)assert.equal(h.YY.teacherAlpha(h.app.view,h.app.view.players[owner],h.app.myIdx),1);
});

for(const courtMode of ['2d'])for(const owner of [0,1])test(`online pupil ${courtMode} owner ${owner}: roll, seat and visiting positions survive authoritative snapshots`,t=>{
 const chars=['canglan','dong'];chars[owner]='pupil';const kits=[null,null];kits[owner]=['dixia','huanzuo'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner],o=m.players[1-owner];g.rally(1-owner);
 p.x=p.side*1.6;p.z=0;p.energy=100;o.x=o.side*3;o.z=0;o.vx=0;o.vz=0;
 assert.ok(m.useSkill(p,1));p.skillCd=0;assert.ok(m.useSkill(p,0));
 Object.assign(m.shuttle,{x:p.x+p.dir*.5,y:1.25,z:0,vx:-p.dir*4,vy:0,vz:0,live:true,held:false,lastHitter:o.idx,crossedNet:true,netHit:false,ctl:null,selfToss:-1});
 const shot={type:'drop',vx:p.dir*7,vy:5,vz:0},ctx={};m.skShot(p,shot,ctx);Object.assign(m.shuttle,shot);m.afterHit(p,shot,.9,ctx);g.broadcast();g.frames(5);
 for(const h of g.clients){assert.equal(h.app.view.shuttle.ctl.k,'schoolRoll');assert.ok(h.app.view.players[owner].cnt.school.seat);h.app.render(0);}
 g.frames(45);for(const h of g.clients){assert.equal(h.app.view.shuttle.ctl,null);assert.ok(h.app.raf);}
 // Return/steal movement must not be clamped back to the owner court by local prediction.
 p.kit.act=['dixia','chuanmen'];m.phase='rally';m.shuttle.live=false;p.x=p.side*1.5;p.y=0;p.onGround=true;p.energy=100;p.skillCd=0;
 assert.ok(m.useSkill(p,1));g.frames(30);
 for(const h of g.clients){const shown=h.app.view.players[owner];assert.ok(shown.x*p.side<0,`${courtMode} client must see the visit`);assert.equal(shown.cnt.school.visit.phase,'visit');}
 p.skillCd=0;assert.ok(m.useSkill(p,1));g.frames(24);
 for(const h of g.clients){assert.ok(h.app.view.players[owner].x*p.side>0);assert.equal(h.app.view.players[owner].cnt.school.visit,undefined);}
});

for(const courtMode of['2d'])for(const owner of[0,1])test(`online Miaomiao flow ${courtMode} side ${owner}: real hit, refunded dash and double-swallow flight reach both views`,t=>{
 const chars=['lingfeng','canglan'];chars[owner]='miaomiao';const kits=[null,null];kits[owner]=['dianbu','bianpai'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner];g.rally(1-owner);p.x=p.side*3.8;p.z=0;p.energy=100;p.stamina=100;
 assert.ok(m.useSkill(p,0,{aim:{x:-1,y:0}}));m.shuttle.live=false;g.frames(20);p.skillCd=0;assert.ok(m.useSkill(p,1));p.cnt.nv.spin=3;
 Object.assign(m.shuttle,{live:true,held:false,lastHitter:1-owner,crossedNet:true,netHit:false,selfToss:-1,ctl:null,x:p.x+p.dir*.65,y:2.8,z:0,vx:-p.dir*4,vy:0,vz:0});
 p.swing={t:YY.C.SW_SWEET,dur:.5,btn:'clear',hit:false};m.doHit(p,p.swing,0,m.reachFor(p));assert.ok(m.shuttle.nf.swallow);assert.equal(m.newcomerEnt(p,'dianbu').n,2);
 g.broadcast();g.frames(5);
 for(const h of g.clients){assert.ok(h.app.view.shuttle.nf.swallow);assert.equal(h.app.view.players[owner].cnt.nv.flowRewards,1);assert.equal(h.app.view.ents.find(e=>e.o===owner&&e.sid==='dianbu').n,2);h.app.render(0);assert.ok(h.app.raf);}
});

for(const courtMode of['2d'])for(const player of[0,1])test(`online mirror ${courtMode} seat ${player}: directional client input, free re-aim and motion phase agree on both peers`,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[player]='tianchu';kits[player]=['jingxiang','shuizhong'];
 const g=onlineGame(t,chars,{kits,courtMode}),m=g.room.match,p=m.players[player],spatial=courtMode==='3d';g.rally(1-player);m.shuttle.live=false;p.energy=100;p.x=p.side*3;p.z=0;g.broadcast();g.frames(2);
 const a=g.clients[player].app,c=a.ctrlFor[player];
 const press=(depth,lane)=>{p.skillCd=0;if(spatial){c.touchY=depth/c.depthSign;c.touchDir=lane/c.screenSign;}c.push('skill',{x:depth,y:0});a.sendInput();g.frames(2);c.touchY=0;c.touchDir=0;a.sendInput();};
 press(-1,spatial?-1:0);assert.deepEqual(copy(p.cnt.mirage.ready.jingxiang.aim),{depth:-1,lane:spatial?-1:0});const paid=p.energy,time=p.cnt.mirage.ready.jingxiang.t;
 press(1,spatial?1:0);assert.equal(p.energy,paid);assert.equal(p.cnt.mirage.ready.jingxiang.n,2);assert.ok(p.cnt.mirage.ready.jingxiang.t<=time);
 Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.5,y:2.8,z:0,vx:-p.dir*12,vy:-1,vz:0,speed:12,netHit:false,ctl:null,lastHitter:1-player,crossedNet:true,selfToss:-1,isServe:false,shot:'drive'});
 p.swing={btn:'clear',style:'clear',t:YY.C.SW_SWEET,dur:.45};m.doHit(p,p.swing,.1,m.reachFor(p));p.swing=null;m.hitstop=0;g.broadcast();g.frames(7);
 const fakes=m.entsOf('fake',player);assert.equal(fakes.length,2);assert.ok(Math.abs(m.pred.landX)>5.9);if(spatial)assert.ok(m.pred.landZ>1.9);
 for(const h of g.clients){const view=h.app.view,sk=view.players[player].cnt.mirage.ready.jingxiang;assert.deepEqual(copy(sk.aim),{depth:1,lane:spatial?1:0});assert.equal(sk.n,1);assert.equal(view.ents.filter(e=>e.k==='fake').length,2);}
 for(const e of fakes)e.age=.46;m.mirageMotion();g.broadcast();g.frames(7);
 for(const [idx,h]of g.clients.entries()){const Y=h.YY,fs=h.app.view.ents.filter(e=>e.k==='fake');assert.equal(fs.length,2);assert.ok(fs.every(e=>Y.mirageMotionReadable(e)&&Number.isFinite(e.pace)&&e.revealed===undefined));assert.ok(h.app.raf!=null);}
});


for(const courtMode of ['2d'])for(const owner of [0,1])for(const hue of [0,1,2,3,4,5,6])test('online prism '+YY.PRISM_SPECTRUM[hue].effect+' '+courtMode+' seat '+owner,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[owner]='xiaohong';kits[owner]=['pingyi','zipao'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner],r=m.players[1-owner];
 g.rally(1-owner);m.shuttle.live=false;p.x=p.side*3;p.z=0;p.energy=100;
 g.tap(owner,'skill');g.frames(30);const e=m.entOf('geoPlane',owner);assert.ok(e);
 Object.assign(m.shuttle,{x:e.x,y:1.5,z:e.z,vx:-p.dir*4,vy:-1,vz:0,live:true,held:false,lastHitter:1-owner,isServe:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1});m.rePred();g.frames(6);
 const rw=m.shuttle.rainbow;assert.equal(rw.o,owner);
 for(const {app,YY:Y} of g.clients){const v=app.view;assert.equal(v.shuttle.rainbow.start,rw.start);assert.equal(Y.prismIndex(v.shuttle.rainbow.start,v.time),YY.prismIndex(rw.start,v.time));}
 r.energy=8;r.stamina=85;
 m.time=rw.start+hue*YY.PRISM_INTERVAL+.02;m.shuttle.crossedNet=true;m.shuttle.x=r.x;r.swing={btn:'clear',t:.1,dur:.4};m.afterHit(r,{type:'clear'},.7,{});m.shuttle.live=false;
 if(hue===0)assert.equal(r.stamina,85-YY.PRISM_SPECTRUM[0].loss);
 g.broadcast();g.frames(5);
 for(const [viewer,{app,YY:Y,texts}] of g.clients.entries()){
   const v=app.view;assert.equal(v.shuttle.rainbow,null);
   assert.equal(app.R.skillNotices[r.idx].text,Y.PRISM_SPECTRUM[hue].notice);
   assert.equal(app.R.skillNotices[r.idx].color,Y.PRISM_SPECTRUM[hue].color);
   assert.ok(texts.includes(Y.PRISM_SPECTRUM[hue].notice),'affected side shows the status on either client');
   assert.ok(!app.R.texts.some(t=>t.text===Y.PRISM_SPECTRUM[hue].notice),'status belongs in the HUD');
   if(hue===2){assert.equal(Y.clubVisibility(v,viewer).hidden,false);assert.equal(Y.clubHintHidden(v,viewer),viewer===r.idx);app.render(0);}
   else if(hue===4){
     const mapped=Y.prismShotButton(v.players[r.idx].buff,'clear');
     assert.notEqual(mapped,'clear');assert.equal(mapped,YY.prismShotButton(r.buff,'clear'));
   }else if(hue===6){assert.equal(r.energy,0);assert.equal(v.players[r.idx].energy,0);}
   else{
     const key=['prismBurn','prismDizzy',null,'prismThorns',null,'prismFrost'][hue];
     assert.ok(v.players[r.idx].buff[key]>0);assert.ok(!(v.players[owner].buff[key]>0));app.render(0);
   }
 }
 if(hue===4){
   r.swing=null;r.cooldown=0;const expected=YY.prismShotButton(r.buff,'clear');
   const app=g.clients[r.idx].app;app.ctrlFor[r.idx].push('clear');app.sendInput();g.frames(2);
   assert.equal((r.shotQueue3D||r.swing).btn,expected);
 }
});

for(const courtMode of ['2d'])for(const owner of [0,1])test('online boards cost 22 for two and share charges and the prism corner '+courtMode+' seat '+owner,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[owner]='xiaohong';kits[owner]=['fanshe','pingyi'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner];
 g.rally(1-owner);Object.assign(m.shuttle,{live:false,held:false});p.x=p.side*3.6;p.z=0;
 p.energy=YY.SKILLS.pingyi.cost+YY.SKILLS.fanshe.cost;
 g.tap(owner,'skill2');g.frames(28);
 const plane=m.entOf('geoPlane',owner);assert.ok(plane);
 p.x=p.side*2.6;g.tap(owner,'skill');g.frames(28);
 assert.equal(p.energy,0);
 for(const {YY:Y,app} of g.clients){
   const state=Y.skillState(app.view,app.view.players[owner],'fanshe');
   assert.equal(state.charges,1);assert.equal(state.label,'');assert.equal(Y.skillEnergyCost(app.view.players[owner],'fanshe'),0);assert.ok(state.canAct);
 }
 p.x=p.side*6.5;g.tap(owner,'skill');g.frames(28);
 assert.equal(p.energy,0);
 const [a,b]=m.geometryBoards(p);assert.ok(a&&b);
 for(const {YY:Y,app} of g.clients){
   assert.equal(Y.skillState(app.view,app.view.players[owner],'fanshe').charges,0);
   assert.equal(app.view.ents.filter(e=>e.k==='geoNode'&&e.o===owner&&e.guard>0).length,2);
 }
 Object.assign(m.shuttle,{x:a.x,y:a.y,z:a.z,vx:-p.dir*4,vy:0,vz:0,live:true,held:false,lastHitter:1-owner,
   isServe:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1});m.rePred();
 const seen=g.clients.map(()=>({corner:false,exit:false}));
 for(let i=0;i<65&&!seen.every(s=>s.corner&&s.exit);i++){
   g.frames(1);
   for(const [viewer,{app}] of g.clients.entries()){
     const v=app.view,s=v.shuttle;
     assert.equal(v.ents.find(e=>e.id===plane.id)?.n,1);
     if(s.ctl?.route?.some(q=>q.prism===plane.id)&&s.rainbow?.o===owner)seen[viewer].corner=true;
     if(!s.ctl&&s.rainbow?.o===owner&&s.geoPace>1.4)seen[viewer].exit=true;
   }
 }
 assert.ok(seen.every(s=>s.corner&&s.exit),JSON.stringify(seen));
 assert.equal(m.hitCount,1);assert.equal(plane.n,1);
});

for(const courtMode of ['2d'])for(const owner of [0,1])test('both clients see a prism-first catch turn at its two reflector boards '+courtMode+' seat '+owner,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[owner]='xiaohong';kits[owner]=['pingyi','fanshe'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner];
 g.rally(1-owner);m.shuttle.live=false;p.x=p.side*3.6;p.z=0;p.energy=100;
 g.tap(owner,'skill');g.frames(28);const plane=m.entOf('geoPlane',owner);
 p.x=p.side*6.4;p.z=courtMode==='3d'?.9:0;g.tap(owner,'skill2');g.frames(28);
 p.x=p.side*5.7;p.z=courtMode==='3d'?-.8:0;g.tap(owner,'skill2');g.frames(28);
 const boards=m.geometryBoards(p),ids=boards.map(e=>e.id);assert.equal(ids.length,2);
 Object.assign(m.shuttle,{x:plane.x,y:1.6,z:plane.z,vx:-p.dir*5,vy:-.4,vz:0,live:true,held:false,lastHitter:1-owner,
   isServe:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1});m.rePred();
 const seen=g.clients.map(()=>({path:false,exit:false}));
 for(let i=0;i<70&&!seen.every(s=>s.path&&s.exit);i++){
   g.frames();
   for(const [i,{app}] of g.clients.entries()){
     const s=app.view.shuttle;
     if(!s.rainbow)continue;
     const vPlane=app.view.ents.find(e=>e.id===plane.id);
     assert.equal(vPlane.n,0);assert.equal(s.rainbow.o,owner);
     if(s.ctl){assert.deepEqual(Array.from(s.ctl.route,e=>e.id),ids);seen[i].path=true;}
     else if(!s.ctl&&s.geoPace>1.32){seen[i].exit=true;}
   }
 }
 assert.ok(seen.every(s=>s.path&&s.exit),JSON.stringify(seen));
 assert.equal(m.hitCount,1);
});

for(const courtMode of ['2d'])for(const owner of [0,1])test('both clients see the same vine strength and boosted return '+courtMode+' seat '+owner,t=>{
 const chars=['lingfeng','lingfeng'],kits=[null,null];chars[owner]='houzi';kits[owner]=['dangteng','jindou'];
 const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[owner];
 g.rally(1-owner);m.shuttle.live=false;p.energy=17;
 g.frames(8);g.tap(owner,'skill');g.frames(8);
 assert.equal(m.entOf('vineNet',owner),undefined);assert.equal(p.energy,17);
 p.energy=18;g.frames(8);
 g.tap(owner,'skill');g.frames(25);const bow=m.entOf('vineNet',owner);assert.ok(bow);
 assert.equal(p.energy,0);
 Object.assign(m.shuttle,{x:bow.x,y:bow.y,z:bow.z,vx:-p.dir*30,vy:-2,vz:0,live:true,held:false,lastHitter:1-owner,
   isServe:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1});m.rePred();
 g.frames(7);
 assert.equal(m.shuttle.ctl.k,'vineBow');assert.equal(m.hitCount,0);
 for(const {app} of g.clients){
   assert.equal(app.view.shuttle.ctl.incomingSpeed,m.shuttle.ctl.incomingSpeed);
   assert.equal(app.view.players[owner].energy,0);
 }
 g.tap(owner,'skill');g.frames(8);
 assert.equal(m.hitCount,1);assert.equal(m.rally,1);assert.equal(m.shuttle.ctl,null);assert.equal(p.energy,1);
 assert.equal(m.shuttle.vinePace,1.4);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir<2);
 for(const {app,texts} of g.clients){
   assert.equal(app.view.shuttle.vinePace,1.4);
   assert.equal(app.view.players[owner].energy,1);
   assert.ok(app.view.ents.some(e=>e.k==='vineSnap'&&e.strength===1));
   assert.ok(texts.includes('借力反弹 · 球速 +40%'));
 }
});

for(const courtMode of ['2d'])test('both clients render Guoge ignition and clear the trail on return in '+courtMode,t=>{
  const g=onlineGame(t,['lingfeng','guoge'],{courtMode}),m=g.room.match,p=m.players[1],s=m.shuttle;
  g.rally(0);m.marketGain(p,800);p.buff.rocketReady=1;p.x=3;p.z=.45;
  Object.assign(s,{x:2.4,y:2.65,z:.45,vx:8,vy:0,vz:0,speed:8,held:false,crossedNet:true,selfToss:-1,shot:'clear'});
  p.swing={btn:'smash',style:'smash',t:YY.C.SW_SWEET,dur:.45};
  m.doHit(p,p.swing,0,m.reachFor(p));m.hitstop=0;g.broadcast();g.frames(6);
  for(const {app} of g.clients){
    assert.equal(app.view.shuttle.rocket,'thrust');assert.equal(app.view.shuttle.gust.rocket,1);
    assert.ok(!app.view.players[1].buff.rocketReady);
  }
  const o=m.players[0];
  Object.assign(s,{x:-2,y:1.9,z:0,lastHitter:1,crossedNet:true});
  o.swing={btn:'clear',t:YY.C.SW_SWEET,dur:.45};m.doHit(o,o.swing,0,m.reachFor(o));g.broadcast();g.frames(6);
  for(const {app} of g.clients){assert.equal(app.view.shuttle.rocket,null);assert.ok(app.view.players[0].buff.knock>0);}
});

test('both online players can inspect Guoge’s equipped form from the pause menu',t=>{
  const g=onlineGame(t,['lingfeng','guoge'],{courtMode:'2d'}),m=g.room.match,p=m.players[1];
  m.marketGain(p,700);m.marketGain(p,-50);g.frames(8);
  for(const [i,h] of g.clients.entries()){
    h.app.togglePause();h.click('pause-market-forms');
    h.texts.length=0;h.app.ui.draw();
    assert.ok(h.texts.includes('本局 · '+(i?'你':'对手')+' · 1150 金 · 火箭球拍'));
    h.click('market-form-7');h.click('skill-info-close');
    assert.equal(h.app.screen,'pause');assert.equal(h.app.paused,true);
  }
  assert.equal(p.market.coins,1150);assert.equal(p.market.tier,5);
});

for(const courtMode of ['2d'])for(const seat of [0,1])test('paper cart, flip stage, mouth flowers and hanging vines through native inputs '+courtMode+' seat '+seat,t=>{
  const rival=1-seat,chars=[],kits=[];chars[seat]='linyu';chars[rival]='muqiu';
  kits[seat]=['tianan','fanlun'];kits[rival]=['qianhua','xingyin'];
  const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[seat],mu=m.players[rival];
  mu.cnt.garden.notes=['D','C','F'];p.energy=mu.energy=100;g.broadcast();g.frames(8);
  g.tap(seat,'skill');g.tap(rival,'skill');g.frames(30);
  const mark=m.entOf('paperCart',seat),root=m.entOf('mouthFlower',rival);
  assert.ok(mark&&root);assert.equal(root.age,0);assert.equal(mark.age,0);
  for(const h of g.clients){
    assert.ok(h.app.view.ents.some(e=>e.id===mark.id));
    assert.ok(h.app.view.ents.some(e=>e.id===root.id));
  }
  g.tap(seat,'skill2');g.tap(rival,'skill2');g.frames(28);
  const frame=m.entOf('paperStage',seat);assert.ok(frame&&frame.flipAt==null);
  g.rally(seat);m.shuttle.live=false;g.frames(54);
  assert.equal(root.stage,1);assert.equal(root.hits,0);
  for(const h of g.clients){
    assert.ok(h.app.view.ents.some(e=>e.k==='siphonVine'&&e.note==='D'));
    assert.deepEqual([...h.app.view.players[rival].cnt.garden.vines.order],['D','C','F']);
  }
  mu.x=root.x-mu.dir*.2;mu.z=root.z;g.broadcast();g.frames(5);
  g.tap(rival,'clear');g.frames(14);assert.equal(root.hits,1);assert.equal(m.hitCount,0);
  for(const h of g.clients)assert.ok(h.app.view.ents.some(e=>e.id===root.id&&e.hits===1));
  p.skillCd=p.energy=0;
  g.tap(seat,'skill2');g.frames(3);assert.ok(frame.flipAt!=null);
  Object.assign(m.shuttle,{x:frame.x,y:.41,z:frame.z,vx:p.side*3,vy:-.5,vz:0,live:true,held:false,
    lastHitter:rival,crossedNet:true,selfToss:-1,ctl:null,netHit:false,isServe:false});
  m.rePred();g.frames(8);assert.equal(m.shuttle.tossSkill,'fanlun');assert.equal(m.shuttle.selfToss,seat);assert.equal(m.hitCount,1);g.frames(19);
  for(const h of g.clients){assert.equal(h.app.view.ents.find(e=>e.id===frame.id)?.n,1);assert.equal(h.app.view.shuttle.lastHitter,seat);}
});

for(const courtMode of ['2d'])test('a changed notebook keeps the held pitcher and its recast ring on both clients in '+courtMode,t=>{
  const seat=1,g=onlineGame(t,['dingding','muqiu'],{courtMode,kits:[['youyou','shensuo'],['luchao','qianhua']]});
  const m=g.room.match,p=m.players[seat],s=m.shuttle;
  p.cnt.garden.notes=[...'CCF'];p.energy=100;g.broadcast();g.frames(8);g.tap(seat,'skill');g.frames(7);
  const cup=m.entOf('specimen',seat);assert.ok(cup);
  g.rally(0);s.live=false;g.frames(165);
  p.cnt.garden.notes=[...'FFD'];p.x=p.side*5.55;p.z=-.8;
  Object.assign(s,{x:cup.x-.48*p.side,y:1.04,z:cup.z+.24,vx:p.side*2.3,vy:-1,vz:0,
    live:true,held:false,crossedNet:true,lastHitter:0,selfToss:-1,isServe:false,netHit:false,shot:'drop',ctl:null});
  m.rePred();g.frames(18);
  for(const {app,YY:Y} of g.clients){
    const v=app.view,mu=v.players[seat];assert.equal(v.shuttle.ctl?.e,cup.id);assert.equal(Y.botanyButtonRecipe(v,mu).species,'pitcher');
    const state=Y.skillState(v,mu,'luchao');assert.equal(state.charges,1);assert.equal(state.maxCharges,2);
    assert.ok(Y.skillFollowUpAvailable(v,mu,'luchao'));assert.ok(Math.abs(v.shuttle.x-cup.x)<.06);assert.ok(v.shuttle.y<.75);
  }
  const energy=p.energy;g.tap(seat,'skill');g.frames(10);
  assert.equal(s.ctl,null);assert.ok(s.vy>0);assert.equal(p.energy,energy);assert.equal(m.hitCount,0);
  for(const {app,YY:Y} of g.clients){const v=app.view;assert.ok(!v.shuttle.ctl);assert.equal(Y.botanyButtonRecipe(v,v.players[seat]).species,'burr');assert.ok(!Y.skillFollowUpAvailable(v,v.players[seat],'luchao'));}
});

for(const courtMode of ['2d'])test(courtMode+' both WeChat seats see the flower bite and release its opponent',t=>{
  const g=onlineGame(t,['muqiu','dingding'],{courtMode,kits:[['qianhua','luchao'],['youyou','shensuo']]}),m=g.room.match;
  const [p,o]=m.players;p.energy=100;g.broadcast();g.frames(8);g.tap(0,'skill');g.frames(7);
  const jaw=m.entOf('mouthFlower',0);g.rally(0);m.shuttle.live=false;
  Object.assign(jaw,{age:8,x:2.1,z:.25,y:.15,vx:0,vy:-3,vz:0,flying:true});o.x=3.6;o.z=.25;
  g.frames(75);
  for(const {app,YY:Y} of g.clients){
    const flower=app.view.ents.find(e=>e.id===jaw.id),progress=Y.mouthFlowerRootProgress(flower);
    assert.ok(!flower.rooted&&progress>.4&&progress<.6);assert.ok(!app.view.players[1].buff.jawBind);
  }
  g.frames(100);assert.ok(jaw.rooted);assert.ok(!o.buff.jawBind);
  o.x=jaw.x+.60;g.frames(12);
  for(const {app,YY:Y} of g.clients){
    const v=app.view,target=v.players[1],flower=v.ents.find(e=>e.id===jaw.id);
    const strike=Y.SkillFX.bitingTarget(v,flower,app.playerIndex);
    assert.equal(flower.biteCount,1);assert.equal(strike.player.idx,1);assert.ok(Math.abs(strike.hit.x-o.x)<.03);assert.ok(target.buff.jawBind>0);
  }
  g.tap(1,'jump');g.tap(1,'clear');g.frames(7);assert.equal(o.y,0);assert.equal(o.swing,null);
  g.frames(37);assert.ok(!(o.buff.jawBind>0));assert.ok(o.buff.jawSlow>0);
  for(const {app,YY:Y} of g.clients){
    const v=app.view,flower=v.ents.find(e=>e.id===jaw.id);assert.equal(Y.SkillFX.bitingTarget(v,flower,1),null);
    assert.ok(v.players[1].buff.jawSlow>0&&!(v.players[1].buff.jawBind>0));
  }
});

for(const courtMode of ['2d'])test(courtMode+' online dragged gates and timed vine charges match both WeChat clients',t=>{
  const g=onlineGame(t,['muqiu','xingxing'],{courtMode,kits:[['xingyin','qianhua'],['xingmen','zhongli']]}),m=g.room.match;
  const [mu,star]=m.players;mu.energy=star.energy=100;mu.cnt.garden.notes=[...'FCD'];g.broadcast();g.frames(8);
  function drag(seat,dx,dy){
    const h=g.clients[seat],b=h.app.ui.controls.find(q=>q.id==='skill');
    h.touch('Start',[[1,b.x,b.y]]);h.touch('Move',[[1,b.x+dx,b.y+dy]]);h.touch('End',[[1,b.x+dx,b.y+dy]]);
    g.frames(18);
  }
  drag(1,-36,-45);const first=m.entOf('gate',1);assert.ok(first);
  drag(1,36,45);const pair=m.entsOf('gate',1);assert.equal(pair.length,2);assert.ok(first.x*pair[1].x<0);
  assert.equal(star.energy,100-YY.SKILLS.xingmen.cost);
  drag(0,32,-31);const vine=m.entOf('siphonVine',0);assert.ok(vine&&vine.x>0);
  for(const h of g.clients){
    const v=h.app.view,seen=v.ents.find(e=>e.id===vine.id);assert.ok(Math.abs(seen.x-vine.x)<.02);
    assert.equal(v.ents.filter(e=>e.k==='gate').length,2);
    assert.ok(h.YY.skillState(v,v.players[0],'xingyin').ratio>.87);
  }
  g.frames(220);assert.ok(mu.cnt.garden.vines?.window<.3);
  g.frames(25);assert.ok(!mu.cnt.garden.vines);assert.equal(mu.energy,78);
  for(const h of g.clients){const v=h.app.view;assert.ok(!h.YY.skillRecastReady(v,v.players[0],'xingyin'));assert.ok(v.ents.some(e=>e.id===vine.id));}
});

for(const courtMode of ['2d'])test(courtMode+' a jump without a swing triggers an in-range vine on both WeChat clients',t=>{
  const g=onlineGame(t,['muqiu','lingfeng'],{courtMode,kits:[['xingyin','qianhua'],null]});
  const m=g.room.match,[mu,opponent]=m.players;
  const aim=direction=>courtMode==='3d'?{x:0,y:direction}:{x:direction,y:0};
  mu.energy=100;mu.cnt.garden.notes=[...'CDF'];
  assert.ok(m.useSkill(mu,0,{aim:aim(-1)}));
  mu.skillCd=0;assert.ok(m.useSkill(mu,0,{aim:aim(1)}));
  const [front,back]=m.entsOf('siphonVine',0);
  Object.assign(opponent,{x:back.x,z:back.z});
  g.rally(0);g.frames(6);assert.equal(m.entsOf('siphonVine',0).length,2);
  g.tap(1,'jump');g.frames(26);
  assert.equal(opponent.swing,null);
  assert.ok(opponent.buff.vineWrist>0);
  assert.ok(m.ents.includes(front));
  for(const {app} of g.clients){
    assert.ok(app.view.players[1].buff.vineWrist>0);
    assert.ok(!app.view.ents.some(e=>e.id===back.id));
    assert.ok(app.view.ents.some(e=>e.k==='vineSnare'&&e.target===1&&e.note==='D'));
  }
});

for(const courtMode of ['2d'])test(courtMode+' both WeChat clients draw each gate lifetime through refresh and expiry',t=>{
  const g=onlineGame(t,['xingxing','lingfeng'],{courtMode,kits:[['xingmen','zhongli'],null]}),m=g.room.match;
  const labels=h=>{
    h.texts.length=0;h.app.render(0);
    return h.texts.filter(s=>/^(星门吞吐|双门相通) · 余/.test(s));
  };
  const check=expected=>{for(const h of g.clients)assert.deepEqual(labels(h),expected);};
  m.players[0].energy=YY.SKILLS.xingmen.cost;g.frames(8);g.tap(0,'skill');g.frames(30);
  check(['星门吞吐 · 余12秒']);
  g.rally(1);m.shuttle.live=false;m.skStep(5.2);g.frames(12);
  check(['星门吞吐 · 余7秒']);
  g.tap(0,'skill');g.frames(15);
  check(['双门相通 · 余12秒','双门相通 · 余12秒']);
  m.skStep(9.2);g.frames(10);
  for(const h of g.clients){
    const times=labels(h);assert.equal(times.length,2);
    assert.match(times[0],/^双门相通 · 余2\.\d秒$/);assert.equal(times[1],times[0]);
  }
  m.skStep(3);g.frames(12);check([]);
});

for(const courtMode of ['2d'])test(courtMode+' both WeChat clients draw the prism charges after each actual interception',t=>{
  const g=onlineGame(t,['xiaohong','lingfeng'],{courtMode,kits:[['fanshe','pingyi'],null]});
  const m=g.room.match,p=m.players[0],s=m.shuttle;
  g.rally(1);s.live=false;
  p.energy=100;p.x=-3.2;p.z=0;
  m.geometryNode(p,-2.2,1.6,-1);
  m.geometryNode(p,-4.6,2.7,1.5);
  g.frames(8);g.tap(0,'skill2');g.frames(30);
  const prism=m.entOf('geoPlane',0);
  assert.ok(prism);
  function shown(n){
    for(const h of g.clients){
      h.texts.length=0;h.app.render(0);
      assert.ok(h.texts.includes('余 '+n+' 次'));
      assert.equal(h.YY.skillState(h.app.view,h.app.view.players[0],'pingyi').charges,n);
    }
  }
  shown(2);
  for(const n of [1,0]){
    Object.assign(s,{x:prism.x,y:courtMode==='3d'?1.7:(prism.ay+prism.by+prism.cy)/3,z:prism.z,
      live:true,held:false,netHit:false,ctl:null,crossedNet:true,lastHitter:1,isServe:n===1,selfToss:-1,vx:-4,vy:0,vz:0});
    assert.ok(m.skShuttle({...s}));
    assert.equal(prism.n,n);
    g.frames(8);shown(n);
    for(const h of g.clients){assert.equal(h.app.view.shuttle.lastHitter,0);assert.equal(h.app.view.shuttle.isServe,false);}
  }
});

for(const courtMode of ['2d'])test(courtMode+' a guest can flash back after an automatic inked rally return',t=>{
  const g=onlineGame(t,['lingfeng','zhuzhu'],{courtMode,kits:[null,['feibai','liubai']]});
  const m=g.room.match,p=m.players[1],s=m.shuttle;
  g.rally(0);
  Object.assign(p,{x:3.1,z:0,energy:100});
  Object.assign(s,{x:3.7,y:1.95,z:0,vx:.22,vy:.3,vz:0,speed:1,shot:'drive',
    lastHitter:0,crossedNet:true,selfToss:-1,isServe:false});
  m.rePred();g.frames(6);
  g.tap(1,'skill2');g.frames(25);
  assert.equal(m.hitCount,1);
  assert.equal(s.lastHitter,1);
  assert.ok(s.clubShot?.ink);
  assert.ok(p.x>4);
  p.energy=0;g.frames(6);
  for(const h of g.clients){
    const view=h.app.view,guest=view.players[1];
    assert.ok(h.YY.skillState(view,guest,'liubai').recast);
    assert.equal(h.YY.clubInkCharges(guest),0);
    h.texts.length=0;h.app.render(0);
    assert.ok(h.texts.some(text=>/^闪回 1\.\d秒$/.test(text)));
  }
  g.tap(1,'skill2');g.frames(10);
  assert.equal(p.x,3.1);
  assert.equal(p.energy,0);
  for(const h of g.clients){
    const view=h.app.view,guest=view.players[1];
    assert.equal(guest.x,3.1);
    assert.equal(h.YY.skillState(view,guest,'liubai').recast,false);
    assert.equal(h.YY.clubInkCharges(guest),1);
  }
});

for(const courtMode of ['2d'])test(courtMode+' both WeChat clients see the exit, then the last hitter can play again',t=>{
  const g=onlineGame(t,['lingfeng','xingxing'],{courtMode,kits:[null,['xingmen','zhongli']]}),m=g.room.match;
  const p=m.players[1],s=m.shuttle;p.energy=YY.SKILLS.xingmen.cost;g.frames(8);
  g.tap(1,'skill');g.frames(18);g.tap(1,'skill');g.frames(18);
  const [exit,entry]=m.entsOf('gate',1);assert.ok(exit.x>0&&entry.x<0);
  g.rally(1);Object.assign(s,{x:entry.x,y:entry.y,z:entry.z,vx:-p.dir*2,vy:1.1,vz:0,isServe:false});
  p.x=exit.x-p.dir*(YY.C.ARM+.16);p.z=exit.z;
  assert.ok(m.skShuttle({...s}));g.frames(12);
  assert.equal(s.ctl.k,'warp');
  for(const {app} of g.clients){
    const c=app.view.shuttle.ctl;assert.equal(c.k,'warp');
    assert.deepEqual([c.x,c.y,c.z],[exit.x,exit.y,exit.z]);
  }
  g.frames(15);assert.equal(s.ctl,null);
  for(const h of g.clients){
    assert.equal(h.app.view.shuttle.lastHitter,1);
    assert.equal(h.app.view.shuttle.selfToss,1);assert.equal(h.app.view.shuttle.tossSkill,'xingmen');
  }
  g.tap(1,'clear');g.frames(18);
  assert.equal(m.hitCount,1);assert.equal(s.selfToss,-1);
  for(const h of g.clients)assert.equal(h.app.view.shuttle.selfToss,-1);
});

for(const courtMode of ['2d'])test(courtMode+' both WeChat seats see the monkey climb, one smash and the remaining charges',t=>{
  const owner=1,g=onlineGame(t,['lingfeng','houzi'],{courtMode,kits:[null,['haomao','dangteng']]}),m=g.room.match;
  const p=m.players[owner],s=m.shuttle;p.energy=100;g.broadcast();g.frames(8);
  g.tap(owner,'skill');g.frames(27);g.tap(owner,'skill2');g.frames(16);
  const mini=m.entOf('mini',owner),bow=m.entOf('vineNet',owner);assert.ok(mini&&bow);
  g.rally(0);s.live=false;g.frames(24);g.tap(owner,'skill');g.frames(4);
  Object.assign(s,{live:true,held:false,netHit:false,crossedNet:true,isServe:false,ctl:null,selfToss:-1,
    x:bow.x,y:bow.y,z:bow.z||0,vx:6,vy:0,vz:0,lastHitter:0,speed:6});m.rePred();
  g.frames(11);assert.equal(s.ctl?.miniId,mini.id);
  for(const {app,YY:Y} of g.clients){
    const v=app.view,e=v.ents.find(q=>q.id===mini.id);assert.ok(e.climb&&e.n===3);
    assert.equal(v.shuttle.ctl.miniId,e.id);assert.equal(Y.skillFollowUpAvailable(v,v.players[owner],'dangteng'),false);
  }
  g.frames(32);assert.equal(m.hitCount,1);assert.equal(s.monkey,3);
  for(const {app} of g.clients){
    const v=app.view,e=v.ents.find(q=>q.id===mini.id);assert.equal(e.n,2);assert.equal(v.shuttle.monkey,3);
    assert.equal(v.shuttle.lastHitter,owner);assert.ok(!v.ents.some(q=>q.id===bow.id));
  }
});

for(const courtMode of ['2d'])for(const seat of [0,1])test('paper theatre touch placement, boarding and reverse-drag dismount on both screens '+courtMode+' seat '+seat,t=>{
  const chars=['sun','sun'],kits=[null,null];chars[seat]='linyu';kits[seat]=['tianan','jiaoyan'];
  const g=onlineGame(t,chars,{courtMode,kits}),m=g.room.match,p=m.players[seat],h=g.clients[seat];
  p.x=p.side*5.6;p.z=0;p.energy=100;g.broadcast();g.frames(8);
  function swipe(id,dx,dy){
    const b=h.app.ui.controls.find(q=>q.id===id);
    h.touch('Start',[[9,b.x,b.y]]);h.touch('Move',[[9,b.x+dx,b.y+dy]]);
    const pointer=[...h.app.input.pointers.values()].find(q=>q.aiming);
    assert.ok(pointer&&!pointer.cancelled);
    const preview=h.YY.skillPreview(h.app.view,h.app.view.players[seat],b.skillId,h.YY.skillVector(b.skillId,pointer.aim));
    h.touch('End',[[9,b.x+dx,b.y+dy]]);g.frames(18);return preview;
  }
  const ctrl=h.app.ctrlFor[seat],forward=ctrl.netRight?1:-1;
  const dx=courtMode==='2d'?47*forward:12,dy=courtMode==='2d'?0:-47*ctrl.depthSign;
  const route=swipe('skill',dx,dy),cart=m.entOf('paperCart',seat);
  assert.equal(cart.toX,route.mark.x);assert.equal(cart.toZ,route.mark.z);
  const spawn=swipe('skill2',dx*.66,dy*.66),doll=m.entOf('paperPuppet',seat);
  assert.equal(doll.x,spawn.mark.x);assert.equal(doll.z,spawn.mark.z);
  g.rally(1-seat);m.shuttle.live=false;g.frames(115);
  for(const client of g.clients)assert.equal(client.app.view.ents.find(e=>e.id===doll.id).rider,cart.id);
  const energy=p.energy,cmd=swipe('skill2',-dx,-dy);assert.equal(cmd.label,'翻身下车');
  assert.ok(p.energy>=energy);assert.ok(!doll.rider);
  for(const client of g.clients){const d=client.app.view.ents.find(e=>e.id===doll.id);assert.ok(!d.rider);assert.equal(d.n,2);}
  for(const remaining of [1,0]){
    m.shuttle.live=false;g.frames(60);
    g.tap(seat,'skill2');g.frames(4);
    assert.ok(doll.guardUntil>doll.age);
    Object.assign(m.shuttle,{x:doll.x+p.dir*.32,y:doll.y+1.6,z:doll.z,live:true,held:false,isServe:false,
      vx:p.side*2,vy:0,vz:0,crossedNet:true,lastHitter:1-seat,selfToss:-1,netHit:false,ctl:null});
    m.rePred();g.frames(9);assert.equal(doll.n,remaining);
    for(const {app,YY:Y} of g.clients){
      const v=app.view,seen=v.ents.find(e=>e.id===doll.id);
      assert.equal(seen.n,remaining);assert.equal(Y.skillState(v,v.players[seat],'jiaoyan').charges,remaining);
      assert.equal(v.shuttle.lastHitter,seat);
    }
  }
});

for(const courtMode of ['2d'])test(courtMode+' private portrait and public borrowed skill buttons survive transport and restore',t=>{
  const g=onlineGame(t,['xingxing','xiaoguan'],{courtMode,kits:[['xingmen','yueliang'],['jiebi','nuoxiang']]});
  g.rally(1);const m=g.room.match,p=m.players[1],o=m.players[0];m.shuttle.live=false;p.energy=100;g.frames(6);
  o.vx=o.dir*2;g.tap(1,'sketch');g.frames(6);
  assert.equal(p.cnt.sketch.heading,'advance');assert.ok(!g.clients[0].app.view.players[1].cnt.sketch);
  assert.equal(g.clients[1].app.view.players[1].cnt.sketch.heading,'advance');
  p.x=-p.cnt.sketch.x;p.z=-p.cnt.sketch.z;g.tap(1,'skill');g.frames(24);
  for(const h of g.clients){assert.equal(h.app.view.players[1].cnt.borrow.identity,'xingxing');assert.deepEqual([...h.app.view.players[1].kit.act],['xingmen','yueliang']);}
  const own=g.clients[1].app;assert.equal(own.ui.controls.find(b=>b.id==='skill').skillId,'xingmen');
  g.tap(1,'skill');g.frames(16);assert.ok(m.entOf('gate',1));
  m.time=p.cnt.borrow.until;g.frames(14);assert.ok(!p.cnt.borrow);
  assert.equal(own.ui.controls.find(b=>b.id==='skill').skillId,'jiebi');
});

for(const [courtMode,seat] of [['2d',0],['2d',1]])test(courtMode+' seat '+seat+' painter can sketch and drag after a friend-room rematch',t=>{
  const chars=['dingding','dingding'];chars[seat]='xiaoguan';
  const g=onlineGame(t,chars,{courtMode}),{room,rooms,clients,sockets}=g;
  const own=clients[seat],book=()=>own.app.ui.controls.find(b=>b.action==='sketch');
  assert.ok(book());room.match.phase='over';room.match.winner=seat;
  own.app.restart();assert.equal(room.phase,'lobby');
  for(let i=0;i<2;i++)clients[i].app.serverMessage(sockets[i].messages.at(-1));
  for(const player of room.players)rooms.ready(player,{ready:true,revision:room.revision});
  rooms.start(room);assert.equal(room.round,2);
  for(const h of clients)h.app.startOnline(rooms.startMessage(room));
  assert.ok(book(),'available before the first snapshot');own.frames();g.frames(6);
  assert.ok(book());assert.ok(!clients[1-seat].app.ui.controls.some(b=>b.action==='sketch'));
  const m=room.match,p=m.players[seat],o=m.players[1-seat];g.rally(seat);
  m.shuttle.live=false;p.energy=100;o.x=o.side*3.5;o.z=0;o.vx=o.dir*3;
  g.tap(seat,'sketch');g.frames(6);assert.ok(p.cnt.sketch);
  o.vx=0;g.frames(24);assert.ok(m.time<p.cnt.sketch.nuoxiangUntil);
  const b=own.app.ui.controls.find(b=>b.skillId==='nuoxiang'),oldX=o.x;
  own.touch('Start',[[8,b.x,b.y]]);own.touch('Move',[[8,b.x+55,b.y]]);own.touch('End',[[8,b.x+55,b.y]]);
  g.frames(5);
  const early=(o.x-oldX)*p.dir;
  assert.ok(early>0&&early<1);
  g.frames(22);assert.ok((o.x-oldX)*p.dir>1);
  assert.equal(p.energy,84);assert.ok(!clients[1-seat].app.view.players[seat].cnt.sketch);
});

for(const [mode,seat] of [['2d',0],['2d',1]])test(mode+' seat '+seat+' online late rewrite changes one flight and both seats see its new shot',t=>{
  const chars=['lingfeng','lingfeng'],kits=[null,null];
  chars[seat]='xiaoguan';kits[seat]=['gaifeng','nuoxiang'];
  const g=onlineGame(t,chars,{courtMode:mode,kits}),m=g.room.match,p=m.players[seat],o=m.players[1-seat];
  g.rally(seat);p.energy=100;
  Object.assign(o,{x:o.side*4,z:0});Object.assign(m.shuttle,{x:o.x+.3*o.dir,y:2.8,z:0,vx:-o.dir*5,vy:0,vz:0,crossedNet:true});
  m.beginSwing(o,'clear');o.swing.t=.09;m.doHit(o,o.swing,0,YY.C.REACH);o.swing=null;
  g.frames(7);g.tap(seat,'sketch');g.frames(7);
  const own=g.clients[seat],guest=own.app.view,other=g.clients[1-seat].app.view;
  assert.equal(guest.players[seat].cnt.sketch.stroke,'clear');
  assert.match(own.YY.skillState(guest,guest.players[seat],'gaifeng').label,/补改/);
  assert.ok(!other.players[seat].cnt.seenStroke);
  const hits=m.hitCount;g.tap(seat,'skill');g.frames(9);
  assert.equal(m.shuttle.shot,'drop');assert.equal(m.hitCount,hits);assert.equal(p.energy,88);
  for(const h of g.clients){assert.equal(h.app.view.shuttle.shot,'drop');assert.equal(h.app.view.shuttle.lastHitter,o.idx);}
  g.tap(seat,'skill');g.frames(2);assert.equal(p.energy,88);
});

test('2D reel on the mirrored seat shows both clients the same zero-energy pull window and closes it once', t => {
  const g = onlineGame(t, ['lingfeng', 'dingding'], { kits: [null, ['youyou', 'shensuo']] });
  const m = g.room.match, p = m.players[1], s = m.shuttle;
  g.rally(0); p.energy = 22; g.frames(6);
  g.tap(1, 'skill'); g.frames(10);
  assert.equal(p.energy, 0); assert.ok(m.entOf('reel', 1));
  Object.assign(s, { x:p.x + p.dir*.6, y:2, vx:-p.dir*8, vy:-1, crossedNet:true, lastHitter:0 });
  const sw = p.swing = { btn:'clear', style:'clear', t:YY.C.SW_SWEET, dur:.45 };
  m.doHit(p,sw,.05,m.reachFor(p)); p.swing=null; p.energy=0;
  const original = m.pred.landX*p.dir, stroke = m.hitCount;
  for(let n=0;n<90&&!YY.skillRecastReady(m,p,'youyou');n++)g.frames();
  g.frames(6);
  function check(label,ready) {
    for(const {app,YY:Y} of g.clients){
      const v=app.view, state=Y.skillState(v,v.players[1],'youyou');
      assert.equal(v.players[1].energy,0);assert.equal(state.label,label);assert.equal(state.recast,ready);
    }
  }
  check('收线',true);
  g.tap(1,'skill');g.frames(9);
  check('已收线',false);
  assert.ok(s.reel);assert.equal(m.hitCount,stroke);assert.ok(m.pred.landX*p.dir<original-1.5);
});

test('2D 折点抢攻在镜像端点按，双方收到相同的抢攻点、彩虹球和一次拦截',t=>{
  const g=onlineGame(t,['lingfeng','xiaohong'],{kits:[null,['zipao','pingyi']]});
  const m=g.room.match,p=m.players[1],s=m.shuttle;
  g.rally(0);s.live=false;p.energy=46;g.frames(6);
  g.tap(1,'skill2');g.frames(32);
  const plane=m.entOf('geoPlane',1);assert.equal(plane.n,1);
  g.tap(1,'skill');g.frames(8);
  const stroke=m.hitCount;
  for(const {app,YY:Y} of g.clients){
    const v=app.view,ready=v.ents.find(e=>e.k==='geoLineReady');
    assert.equal(ready.peakY,plane.cy);
    assert.equal(Y.skillState(v,v.players[1],'zipao').label,'高点抢攻');
    assert.equal(v.players[1].energy,0);
  }
  Object.assign(s,{x:plane.x,y:.55,vx:3,vy:0,lastHitter:0,crossedNet:true,live:true,held:false,netHit:false,selfToss:-1,ctl:null});
  m.rePred();g.frames(6);
  for(const {app} of g.clients){
    const route=app.view.ents.find(e=>e.k==='geoRoute');
    assert.equal(route.route.at(-1).prism,plane.id);
    assert.ok(app.view.shuttle.rainbow);
    assert.equal(route.arc.length,4);
  }
  g.frames(9);assert.equal(m.hitCount,stroke+1);assert.ok(s.vy<0);
  for(const {app} of g.clients){
    const v=app.view;
    assert.equal(v.ents.find(e=>e.k==='geoPlane').n,0);
    assert.ok(!v.ents.some(e=>e.k==='geoLineReady'));
    assert.ok(v.shuttle.geoPace>1.15);
    assert.equal(v.shuttle.rainbow.start,s.rainbow.start);
  }
});
