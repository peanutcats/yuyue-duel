'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Rooms } = require('../server/rooms');

const hero = 'tengzong';
const start = Date.parse('2026-12-19T00:00:00+08:00');
const end = Date.parse('2026-12-22T00:00:00+08:00');
function at(t, time, options = {}) {
  // The simulated WeChat clock starts at 100 ms.
  const h = loadGame({ timeOrigin: time - 100, ...options });
  t.after(() => h.app.destroy());
  return h;
}

test('滕总限免按北京时间统一起止，跨零点无需重启', t => {
  const h = at(t, start - 1000, { showAnnouncement: true });
  const { YY: Y, app: a } = h, p = Y.Profile;
  assert.equal(p.choose('char', hero), false);
  assert.equal(p.charStatus(hero).price, 350);
  assert.equal(Y.charTrialActive(hero, start - 1), false);
  assert.equal(Y.charTrialActive(hero, start), true);
  assert.equal(Y.charTrialActive(hero, end - 1), true);
  assert.equal(Y.charTrialActive(hero, end), false);
  assert.equal(Y.charTrialActive('xiaohong', start), false);
  assert.ok(!h.texts.includes('全员限免'));
  h.advance(1000); h.frames(3);
  assert.ok(h.texts.includes('全员限免'));
  assert.equal(p.charStatus(hero).source, 'trial');
  assert.ok(a.quickOwned().includes(hero));
  assert.ok(!p.has('char', hero));
  assert.ok(!p.ownedChars().includes(hero));
  assert.ok(p.choose('char', hero));
  h.texts.length = 0;
  h.advance(end - start); h.frames(3);
  assert.ok(!h.texts.includes('全员限免'));
  assert.equal(p.sel.char, 'dingding');
  assert.ok(!a.quickOwned().includes(hero));
  assert.equal(p.choose('char', hero), false);
  assert.equal(p.charStatus(hero).source, 'marks');
  assert.equal(p.buyChar(hero).reason, 'insufficient_marks');
});

test('零羽印新玩家和老玩家可直接出战，试用资格不计入收藏或永久存档', t => {
  for (const [width, height] of [[568, 320], [844, 390], [1024, 768]]) {
    const storage = new Map();
    if (width !== 568) storage.set('yuyue.sixteen.profile', JSON.stringify({ v:6, chars:['xiaohong'], sel:{char:'xiaohong'} }));
    const h = at(t, start, { storage, width, height, safe:true });
    const { app: a, YY: Y } = h, p = Y.Profile;
    const before = [...p.ownedChars()];
    a.show('team');
    h.click('char-tengzong');
    assert.ok(h.texts.includes('12月19日—21日'));
    assert.ok(h.texts.includes('免费出战'));
    assert.ok(!a.ui.buttons.some(b => b.id === 'unlock-char'));
    h.click('char-use');
    assert.equal(a.myChar(), hero);
    assert.ok(a.duoChars().owned.includes(hero));
    assert.deepEqual([...p.ownedChars()], before);
    assert.equal(p.d.tournament.progress.marks, 0);
    const save = a.account.capture();
    assert.equal(save.profile.sel.char, hero);
    assert.ok(!save.profile.chars.includes(hero));
    assert.equal(Y.CloudSave.summary(save).chars, before.length);
    a.startQuick();
    assert.equal(a.match.battleMeta.chars[0], hero);
    const onLastDay = at(t, end - 1000, { storage });
    assert.equal(onLastDay.app.myChar(), hero);
    const expired = at(t, end, { storage });
    assert.equal(expired.app.myChar(), 'dingding');
    assert.equal(expired.YY.CloudSave.clean(save).profile.sel.char, 'dingding');
    assert.deepEqual([...expired.YY.Profile.ownedChars()], before);
  }
});

test('快速对战、锦标赛与联机房间共用限免，无需兑换且不扣羽印', t => {
  const h = at(t, start + 3600000), { YY: Y, app: a } = h, p = Y.Profile;
  const data = p.d.tournament;
  data.progress.marks = 500;
  assert.equal(p.buyChar(hero).reason, 'trial');
  a.show('ai'); h.click('me-choose'); h.click('roster-tengzong'); h.click('roster-confirm');
  assert.equal(a.myChar(), hero);
  assert.equal(Y.CupTrial.goal(data.progress, hero).source, 'trial');
  assert.ok(Y.CupTrial.roster(data.progress).includes(hero));
  a.openTournament(); h.click('cup-hero'); h.click('roster-tengzong'); h.click('roster-confirm');
  assert.equal(a.cupEntrant().hero, hero);
  assert.ok(Y.Tournament.enroll(data, {series:'rookie', format:'trial', hero, starter:'feisuo', court:'2d'}));
  const sent = [];
  Object.assign(a.net, { player:0, status:'connected', features:['gear-v1'], awaitingWelcome:false, send:msg=>sent.push(msg) });
  a.roomState = {phase:'lobby', revision:2, venue:'arena', rules:{...Y.matchFormat(7),skills:true},
    players:[{char:'dingding',connected:true},{char:'canglan',connected:true}]};
  a.show('lobby'); h.click('room-character'); h.click('roster-tengzong'); h.click('roster-confirm');
  assert.equal(sent.at(-1).char, hero);
  assert.equal(data.progress.marks, 500);
  assert.ok(!p.d.chars.includes(hero));
  a.roomState.players[0].char = hero;
  h.advance(end - start); h.frames(3);
  assert.equal(sent.at(-1).char, 'dingding');
  assert.equal(data.run.hero, hero, '已报名的赛事可以继续');
  assert.equal(Y.CupTrial.goal(data.progress, hero).open, false);
  assert.equal(a.cupEntrant().hero, 'dingding');
  assert.equal(p.buyChar(hero).ok, true);
  assert.equal(data.progress.marks, 150);
});

test('限免到期不打断已开赛的对局，下一场重新核对资格', t => {
  const h = at(t, end - 1000), { app: a, YY: Y } = h;
  assert.ok(Y.Profile.choose('char', hero));
  a.startQuick();
  h.advance(1200); h.frames(2);
  assert.equal(a.match.battleMeta.chars[0], hero);
  a.startQuick();
  assert.equal(a.match.battleMeta.chars[0], 'dingding');
});

test('永久拥有的滕总在限免前后始终可用', t => {
  const h = at(t, start - 1000), { app: a, YY: Y } = h, p = Y.Profile;
  p.d.tournament.progress.marks = 350;
  assert.ok(p.buyChar(hero).ok);
  assert.ok(p.choose('char', hero));
  for (const elapsed of [1500, end - start]) {
    h.advance(elapsed); h.frames(2);
    assert.ok(p.has('char', hero));
    assert.equal(p.charStatus(hero).shortText, '已解锁');
    assert.equal(a.myChar(), hero);
    assert.equal(p.buyChar(hero).reason, 'owned');
    assert.equal(p.d.tournament.progress.marks, 0);
  }
});

for (const courtMode of ['2d', '3d']) for (const seat of [0, 1]) {
  test(`好友对决同屏 ${courtMode} ${seat+1}号在重绘后确认限免滕总并开赛`, t => {
    const h = at(t, start + 1000), { app, YY: Y } = h;
    app.show('friend');
    h.click('local');
    app.setCourtMode(courtMode);
    const before = [...app.duoChars().pick];
    const pick = () => {
      h.click('duo-choose-' + seat);
      h.click('roster-tengzong');
      h.frames(6);
      assert.equal(app.ui.characterPicker.value, hero);
      assert.deepEqual([...app.duoPick], before);
    };
    pick();
    h.click('roster-cancel');
    assert.deepEqual([...app.duoPick], before);
    pick();
    h.click('roster-confirm');
    h.frames(6);
    assert.equal(app.duoPick[seat], hero);
    assert.equal(app.duoPick[1-seat], before[1-seat]);
    h.click('duo-start');
    assert.equal(app.match.courtMode || '2d', courtMode);
    assert.equal(app.match.looks[seat].name, '滕总');
    assert.equal(app.match.players[seat].passive, 'hecai');
    assert.deepEqual([...app.match.players[seat].kit.act], ['feisuo', 'caiqiu']);
    assert.equal(Y.Profile.has('char', hero), false);
    assert.equal(Y.Profile.d.tournament.progress.marks, 0);
  });

  test(`好友房间 ${courtMode} ${seat ? '访客' : '房主'}从选角到开赛，两端都收到滕总和所选技能`, t => {
    const rooms = new Rooms();
    const clients = [at(t, start + 1000), at(t, start + 1000)];
    const sockets = clients.map(({ app }, i) => {
      const ws = { readyState:1, bufferedAmount:0, send(raw) {
        const msg = JSON.parse(raw);
        if (msg.t === 'welcome') {
          Object.assign(app.net, { player:i, status:'connected', features:msg.features,
            code:msg.room, matchId:msg.matchId, awaitingWelcome:false });
        } else if (msg.t === 'start') {
          app.net.matchId = msg.matchId;
          app.startOnline(msg);
        } else app.serverMessage(msg);
      }};
      app.net.send = packet => { rooms.message(ws, JSON.parse(JSON.stringify(packet))); return true; };
      return ws;
    });
    rooms.create(sockets[0], { char:'dingding', courtMode, courtVersion:2 });
    const room = sockets[0].slot.room;
    rooms.join(sockets[1], { char:'canglan', room:room.code, courtVersion:2 });
    const h = clients[seat], kit = ['huoquan','feisuo'];
    h.YY.Profile.setKit(hero, kit);
    h.click('room-character');
    h.click('roster-tengzong');
    rooms.broadcastRoom(room);
    h.frames(3);
    h.click('roster-confirm');
    assert.equal(room.players[seat].char, hero);
    assert.deepEqual(room.players[seat].kit, kit);
    for (const client of clients) {
      assert.equal(client.app.roomState.players[seat].char, hero);
      client.click('room-ready');
    }
    rooms.start(room);
    assert.equal(room.match.players[seat].passive, 'hecai');
    for (const { app, frames } of clients) {
      frames(4);
      assert.equal(app.onlineChars[seat], hero);
      assert.deepEqual([...app.view.kits[seat]], kit);
      assert.deepEqual([...app.view.players[seat].kit.act], kit);
    }
    assert.equal(h.YY.Profile.has('char', hero), false);
    assert.equal(h.YY.Profile.d.tournament.progress.marks, 0);
  });
}
