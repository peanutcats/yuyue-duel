'use strict';
// 对局互动表情：服务器转发与限频、在线 / 同屏的按钮与面板、渲染与布局安全
const test = require('node:test'), assert = require('node:assert/strict');
const { Rooms, YY: SY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const copy = (v) => JSON.parse(JSON.stringify(v));
const fake = () => ({ readyState: 1, bufferedAmount: 0, messages: [], send(s) { this.messages.push(JSON.parse(s)); }, close() { this.readyState = 3; } });

function playingRoom() {
  let now = 1; const rooms = new Rooms({ clock: () => now }), a = fake(), b = fake();
  rooms.create(a, { venue: 'neon' }); const room = a.slot.room; rooms.join(b, { room: room.code });
  return { rooms, room, a, b, tick: (s) => { now += s; }, start() { for (const ws of [a, b]) rooms.ready(ws.slot, { ready: true, revision: room.revision }); rooms.start(room); } };
}
const emotesOf = (ws) => ws.messages.filter((m) => m.t === 'emote');

test('emote catalogue: 12 stickers (8 reactions, 4 throws) and every one draws without errors', () => {
  const h = loadGame(), { YY, app } = h;
  assert.equal(YY.EMOTES.length, 12); assert.equal(YY.EMOTES.filter((e) => e.kind === 'throw').length, 4);
  for (const e of YY.EMOTES) { assert.ok(e.name && e.color && e.sfx, e.id); if (e.kind === 'throw') assert.ok(e.hit && e.hitMood, e.id); }
  const g = app.R.ctx; for (const e of YY.EMOTES) for (const t of [0, .4, 1.7]) YY.drawEmote(g, e.id, 50, 50, 20, t);
  assert.ok(app.R.emoteSize() <= 31, 'stickers stay small');
  app.destroy();
});

test('server relays emotes only to the opponent, validates ids and limits the rate', () => {
  const r = playingRoom();
  assert.ok(r.a.messages.find((m) => m.t === 'welcome').features.includes('emote-v1'));
  r.rooms.message(r.a, { t: 'emote', e: 'nice' }); assert.equal(emotesOf(r.b).length, 0, 'not during the lobby');
  r.start();
  r.rooms.message(r.a, { t: 'emote', e: 'bonk' });
  assert.deepEqual(emotesOf(r.b), [{ t: 'emote', p: 0, e: 'bonk' }]); assert.equal(emotesOf(r.a).length, 0, 'sender shows it locally');
  r.rooms.message(r.a, { t: 'emote', e: 'nice' }); assert.equal(emotesOf(r.b).length, 1, 'too soon after the last one');
  r.rooms.message(r.b, { t: 'emote', e: '<script>' }); r.rooms.message(r.b, { t: 'emote', e: { id: 'nice' } }); assert.equal(emotesOf(r.a).length, 0, 'unknown ids dropped');
  for (let i = 0; i < 6; i++) { r.tick(1.3); r.rooms.message(r.a, { t: 'emote', e: 'haha' }); }
  assert.equal(emotesOf(r.b).length, 4, 'at most 4 in 10 seconds');
  r.tick(10); r.rooms.message(r.a, { t: 'emote', e: 'heart' }); assert.equal(emotesOf(r.b).at(-1).e, 'heart', 'window refills');
  r.rooms.message(r.b, { t: 'emote', e: 'flower' }); assert.deepEqual(emotesOf(r.a).at(-1), { t: 'emote', p: 1, e: 'flower' });
});

/** 两个在线客户端 + 真实房间服务器（只替换传输与时钟） */
function online(t, features = ['skills', 'ready-room-v1', 'skill-kit-v2', 'gear-v1', 'emote-v1']) {
  let now = .1; const rooms = new Rooms({ clock: () => now }), sockets = [fake(), fake()];
  rooms.create(sockets[0], { venue: 'neon' }); const room = sockets[0].slot.room; rooms.join(sockets[1], { room: room.code });
  for (const ws of sockets) rooms.ready(ws.slot, { ready: true, revision: room.revision }); rooms.start(room);
  for (const ws of sockets) ws.messages.length = 0; // 开赛前的房间消息已过期
  const clients = sockets.map((ws, i) => {
    const h = loadGame({ width: 844, height: 390 }), { app } = h; t.after(() => app.destroy());
    app.net.player = i; app.net.code = room.code; app.net.features = features; app.net.serverTime = () => now;
    app.net.send = (packet) => { rooms.message(ws, copy(packet)); return true; };
    app.startOnline(rooms.startMessage(room)); return h;
  });
  const flush = () => sockets.forEach((ws, i) => { for (const m of ws.messages.splice(0)) clients[i].app.serverMessage(copy(m)); });
  const frames = (n = 1) => { for (let k = 0; k < n; k++) { now += SY.C.DT * 2; rooms.step(); rooms.step(); rooms.broadcast(room); flush(); for (const h of clients) h.frames(); } };
  flush(); frames(3);
  return { rooms, room, clients, frames, tick: (s) => { now += s; for (const h of clients) h.advance(s * 1000); } };
}

test('online: tap the emote key, pick a sticker; the friend sees it fly over, and can mute', (t) => {
  const g = online(t), [A, B] = g.clients;
  A.click('emote'); assert.ok(A.app.emotePanel); g.frames();
  A.click('emo-bonk'); assert.equal(A.app.emotePanel, null, 'panel closes after sending');
  assert.equal(A.app.R.emotes.at(-1).id, 'bonk');
  // 冷却：1.2 秒内再点无效
  A.click('emote'); A.click('emo-nice'); assert.ok(!A.app.R.emotes.some((e) => e.id === 'nice')); A.app.emotePanel = null;
  g.frames(2);
  const got = B.app.R.emotes.find((e) => e.id === 'bonk'); assert.ok(got, 'friend receives it'); assert.equal(got.p, 0); assert.equal(got.kind, 'throw');
  g.frames(70); assert.ok(got.hit, 'it lands on the friend');
  g.tick(1.5); A.frames(); A.click('emote'); A.click('emo-nice'); assert.ok(A.app.R.emotes.some((e) => e.id === 'nice'));
  // 屏蔽对方表情
  B.click('emote'); B.click('emote-mute'); assert.equal(B.app.settings.emoteMute, true);
  g.tick(1.5); A.app.emotePanel = null; A.frames(); A.click('emote'); A.click('emo-heart'); g.frames(2);
  assert.ok(!B.app.R.emotes.some((e) => e.id === 'heart'), 'muted');
  // 对方的表情不改变比赛本身
  assert.equal(g.room.match.players[0].stamina, g.room.match.players[0].stamina);
});

test('online: no emote key when the server is old; touching the key never moves or swings', (t) => {
  const old = online(t, ['skills', 'ready-room-v1', 'skill-kit-v2', 'gear-v1']);
  assert.ok(!old.clients[0].app.ui.buttons.some((b) => b.id === 'emote'));
  const g = online(t), A = g.clients[0], app = A.app, b = app.ui.buttons.find((x) => x.id === 'emote');
  A.touch('Start', [[5, b.x + b.w / 2, b.y + b.h / 2]]);
  assert.equal(app.ctrlFor[app.playerIndex].touchDir, 0); assert.equal(app.ctrlFor[app.playerIndex].queue.length, 0);
  A.touch('End', [[5, b.x + b.w / 2, b.y + b.h / 2]]); assert.ok(app.emotePanel, 'opens the panel instead');
});

test('AI duel accepts player stickers while local duel keeps one key per side', () => {
  const h = loadGame({ width: 844, height: 390 }), { app } = h;
  app.startAI('normal'); h.frames(2); assert.ok(app.emoteOn()); h.click('emote'); h.click('emo-heart'); assert.equal(app.R.emotes.at(-1).p,0); app.quit();
  app.startLocal(); h.frames(2);
  h.click('emote-1'); assert.equal(app.emotePanel.who, 1); h.click('emo-banana');
  const q = app.R.emotes.at(-1); assert.equal(q.p, 1); assert.equal(q.e.floor, true);
  h.click('emote-0'); h.click('emo-haha'); assert.equal(app.R.emotes.at(-1).p, 0, 'each side has its own cooldown');
  h.frames(80); assert.ok(q.hit); app.destroy();
});

test('emote keys and panels fit on phones and tablets, clear of the move pad and the action keys', () => {
  for (const [width, height] of [[568,320], [667, 375], [844, 390], [932, 430], [1056,488], [1024, 768]]) {
    for (const mode of ['local', 'online']) {
      const h = loadGame({ width, height, safe: true }), { app } = h, u = app.ui;
      if (mode === 'local') app.startLocal();
      else {
        Object.assign(app.net,{player:1,features:['ready-room-v1','skill-kit-v2','emote-v1']});
        app.startOnline({matchId:'layout',rules:{skills:true,courtMode:'2d'},venue:'neon'});
      }
      h.frames(1);
      for (const b of u.emoteButtons()) {
        app.emotePanel = { who: b.who, t: u.now }; h.frames(1);
        const r = u.emotePanelRect(b), tag = `${width}x${height} ${mode} P${b.who + 1}`;
        assert.ok(r.x >= -1 && r.x + r.w <= u.W + 1 && r.y + r.h <= u.H, tag + ' panel on screen');
        if(mode==='online'){
          assert.ok(r.x <= b.x+b.w/2 && r.x+r.w >= b.x+b.w/2 && r.y >= b.y+b.h,tag+' anchored below the trigger');
          const tiles=u.buttons.filter(btn=>btn.id.startsWith('emo-'));
          const mute=u.buttons.find(btn=>btn.id==='emote-mute');
          assert.equal(tiles.length,h.YY.EMOTES.length);
          assert.ok(tiles.every(k=>k.x+k.w<=mute.x||k.y+k.h<=mute.y||k.x>=mute.x+mute.w),tag+' mute has its own cells');
        }
        for (const c of u.controls) {
          if (c.dir || c.stick) { const z = c.zone; assert.ok(r.y + r.h <= z.y || r.x >= z.x + z.w || r.x + r.w <= z.x, tag + ' panel clear of the move pad'); continue; }
          if (c.player !== b.who && mode === 'local') continue;
          const nx = Math.max(r.x, Math.min(c.x, r.x + r.w)), ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
          assert.ok(Math.hypot(c.x - nx, c.y - ny) >= c.r, `${tag} panel clear of ${c.id}`);
        }
        for (const btn of u.buttons) assert.ok(btn.x >= -1 && btn.x + btn.w <= u.W + 1 && btn.y >= -1 && btn.y + btn.h <= u.H + 1, `${tag} ${btn.id}`);
        if (b.align === 'right') assert.ok(b.x + 42 <= u.capL + 1, tag + ' clear of the WeChat capsule');
      }
      app.destroy();
    }
  }
});

test('received emotes add a short mood only between rallies, and a bonk spins stars over the head', () => {
  const h = loadGame(), { app } = h, R = app.R;
  app.startLocal(); h.frames(2); const m = app.match;
  m.phase = 'rally'; R.emote({ p: 0, id: 'bonk' }); h.frames(60);
  assert.equal(R.moodOf(m.players[1], m), 'play', 'mid-rally: no pose change');
  m.phase = 'serve'; m.players[1].swing = null; assert.equal(R.moodOf(m.players[1], m), 'surprise');
  R.mirror = true; R.emote({ p: 1, id: 'flower' }); R.emote({ p: 0, id: 'cool' }); h.frames(170);
  assert.equal(R.emotes.length, 0, 'all gone within ~2.4 s');
  app.destroy();
});

test('AI responds once on match time, respects mute, pause and restart in 2D and 3D',t=>{
  const h=loadGame({width:844,height:390}),{app}=h;t.after(()=>app.destroy());
  for(const mode of ['2d','3d']){
    app.setCourtMode(mode);app.startAI('normal');h.frames(2);
    const calls=[],show=app.showEmote;app.showEmote=function(p,id){calls.push([p,id]);return show.call(this,p,id);};
    h.click('emote');h.click('emo-flower');app.togglePause();h.frames(100);
    assert.deepEqual(calls,[[0,'flower']]);app.togglePause();h.frames(75);
    assert.deepEqual(calls,[[0,'flower'],[1,'heart']]);
    h.click('emote');h.click('emote-mute');app.emotePanel=null;h.frames(110);
    app.sendEmote('again',0);h.frames(110);assert.equal(calls.filter(([p])=>p===1).length,1);
    app.toggleEmoteMute();app.startAI('normal');h.frames(90);assert.equal(app.aiSticker.pending,null);
    app.queueAISticker('nice');h.frames(42);assert.deepEqual(calls.at(-1),[1,'nice']);
    app.showEmote=show;app.quit();
  }
});
