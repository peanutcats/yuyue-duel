'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Rooms, YY: SY } = require('../server/rooms');

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('free battle, training and story read each character\'s own loadout; story still swaps locked gear for starters', () => {
  const h = loadGame(), { app, YY } = h, p = YY.Profile, me = app.myChar();
  p.choose('racket', 'r_heavy'); p.choose('shoe', 'sh_stable'); p.choose('tension', 28);
  assert.equal(p.gear(me).racket, 'r_heavy'); assert.equal(p.sel.racket, 'r_heavy');
  const free = YY.buildStats({ char: me, ...p.gear(me) });
  app.startAI('normal'); assert.ok(near(app.match.players[0].st.power, free.power)); assert.ok(near(app.match.players[0].st.move, free.move));
  assert.deepEqual({ ...app.match.players[0].gear }, { r: 'r_heavy', s: 'sh_stable' });
  // 快速对战的 AI 对手带它的推荐组合
  const opp = app.match.players[1], rec = YY.GEAR_RECOMMEND[app.match.chars ? app.match.chars[1] : opp.char];
  if (rec) assert.equal(opp.gear.r, rec[0]);
  app.quit();
  app.startTraining({ char: 'canglan' }); // 训练场里试用别的角色：用该角色自己的搭配（默认是推荐组合）
  const trial = YY.buildStats({ char: 'canglan', ...p.gear('canglan') });
  assert.equal(p.gear('canglan').racket, 'r_tide'); assert.equal(p.gear('canglan').shoe, 'sh_cruise');
  assert.ok(near(app.match.players[0].st.power, trial.power)); app.quit();
  app.mode = 'story'; const story = app.myLoadout(); app.mode = 'attract';
  assert.equal(story.gear.racket, 'r_basic'); assert.equal(story.gear.shoe, 'sh_basic'); assert.equal(story.gear.tension, 24);
  app.destroy();
});

test('every character starts on the recommended combo; switching characters swaps the loadout, reset restores it', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h, p = YY.Profile;
  for (const c of YY.CHARS) {
    const rec = YY.GEAR_RECOMMEND[c.id]; assert.ok(rec, c.id + ' has a combo'); assert.equal(YY.gear(rec[0]).cat, 'racket'); assert.equal(YY.gear(rec[1]).cat, 'shoe');
    assert.equal(p.gear(c.id).racket, rec[0]); assert.equal(p.gear(c.id).shoe, rec[1]);
  }
  p.setGear('ranran', 'racket', 'r_prism'); p.setGear('ranran', 'tension', 27);
  assert.equal(p.gear('ranran').racket, 'r_prism'); assert.equal(p.gear('lingfeng').racket, 'r_light', 'other characters untouched');
  p.unlock('char', 'ranran'); p.choose('char', 'ranran'); assert.equal(p.sel.racket, 'r_prism'); assert.equal(p.sel.tension, 27);
  p.choose('char', 'lingfeng'); assert.equal(p.sel.racket, 'r_light');
  app.show('team'); app.teamPeek = 'ranran'; h.click('tab-gear'); h.frames();
  h.click('gear-reset'); assert.equal(p.gear('ranran').racket, 'r_silk'); assert.equal(p.gear('ranran').tension, 24);
  p.setGear('ranran', 'shoe', 'sh_moon'); app.destroy();
  const again = loadGame({ storage }); assert.equal(again.YY.Profile.gear('ranran').shoe, 'sh_moon'); again.app.destroy();
});

test('new summer ignores old world loadouts and preserves new per-character equipment', () => {
 const storage=new Map([['yuyue.profile',JSON.stringify({v:4,sel:{char:'lingfeng',racket:'r_heavy',tension:26}})]]);
 const h=loadGame({storage}),p=h.YY.Profile;assert.equal(p.sel.char,'dingding');assert.equal(p.gear('dingding').racket,h.YY.recommendedGear('dingding').racket);
 p.setGear('dingding','racket','r_heavy');p.setGear('dingding','tension',26);h.app.destroy();const r=loadGame({storage});assert.equal(r.YY.Profile.gear('dingding').racket,'r_heavy');assert.equal(r.YY.Profile.gear('dingding').tension,26);r.app.destroy();
});

test('battle hub and quick match share a single tabbed loadout and apply gear on save', () => {
  const h = loadGame(), { app, YY } = h;
  app.show('battle'); h.frames();
  h.click('battle-gear');
  for (const cat of ['racket','string','tension','shoe','skill']) { h.click('gcat-'+cat); assert.equal(app.ui.picker.tab,cat); }
  h.click('kit-close');assert.equal(app.screen,'battle');
  h.click('ai'); h.click('ai-gear');h.click('gcat-shoe');assert.equal(app.ui.picker.char,app.myChar());
  h.click('kit-edit'); h.click('gitem-sh_cushion'); h.click('kit-ok'); assert.equal(app.screen, 'ai');
  assert.equal(YY.Profile.gear(app.myChar()).shoe, 'sh_cushion');
  app.destroy();
});

test('local duel: each side edits its own character\'s loadout, and the match uses both', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h, p = YY.Profile;
  p.unlock('char','canglan'); app.show('duo'); h.frames();
  const [c0, c1] = app.duoPick;
  h.click('duo-gear-1');h.click('gcat-racket');assert.equal(app.ui.picker.char,c1);
  h.click('kit-edit'); h.click('gitem-r_flex'); h.click('gcat-tension'); h.click('tpre-29'); h.click('kit-ok');
  assert.equal(app.screen, 'duo'); assert.equal(p.gear(c1).racket, 'r_flex'); assert.equal(p.gear(c1).tension, 29);
  if (c0 !== c1) assert.notEqual(p.gear(c0).racket, 'r_flex', 'P2 edits stay on P2\'s character');
  h.click('duo-gear-0');h.click('gcat-racket');assert.equal(app.ui.picker.char,c0); h.click('kit-edit'); h.click('gitem-r_heavy'); h.click('kit-ok');
  h.click('duo-start'); assert.equal(app.mode, 'local');
  const [s0, s1] = app.match.players.map(q => q.st), g0 = YY.gearStats(p.gear(c0)), g1 = YY.gearStats(p.gear(c1));
  assert.ok(near(s0.power, g0.power)); assert.ok(near(s1.control, g1.control));
  assert.equal(app.match.players[0].gear.r, 'r_heavy'); assert.equal(app.match.players[1].gear.r, 'r_flex');
  app.destroy();
  const again = loadGame({ storage }); assert.equal(again.YY.Profile.gear(c1).racket, 'r_flex'); again.app.destroy();
});

test('story unlocks: every locked racket and shoe is rewarded by exactly the stage its badge names', () => {
  const h = loadGame(), { YY } = h, rewards = {};
  const stages = YY.CAMPAIGN.flatMap(ch => ch.stages || []); assert.ok(stages.length > 30);
  for (const st of stages) for (const id of st.rewards.gear || []) (rewards[id] = rewards[id] || []).push(st.id);
  const items = [...YY.GEAR.racket, ...YY.GEAR.shoe];
  assert.equal(YY.GEAR.racket.filter(it => it.trait).length, 8); assert.equal(YY.GEAR.shoe.filter(it => it.trait).length, 6);
  for (const it of items) {
    if (it.trait) { assert.ok(it.cost && it.fits && it.fits.length && it.style && it.lock, it.id + ' has trait, cost, fits, style, lock'); for (const c of it.fits) assert.ok(YY.CHARS.some(x => x.id === c), it.id + ' fits ' + c); }
    if (!it.lock) continue;
    assert.deepEqual(rewards[it.id], [it.lock], it.id);
  }
  h.app.destroy();
});

test('online rooms accept validated gear from new clients and keep old clients on equal base stats', () => {
  function fake() { return { readyState: 1, bufferedAmount: 0, messages: [], send(s) { this.messages.push(JSON.parse(s)); }, close() { this.readyState = 3; } }; }
  const r = new Rooms(), a = fake(), b = fake();
  r.create(a, { venue: 'neon', gear: { racket: 'r_heavy', string: 's_rep', shoe: 'sh_light', tension: 99 } });
  assert.ok(a.messages.find(m => m.t === 'welcome').features.includes('gear-v1'));
  const room = a.slot.room;
  assert.deepEqual(a.slot.gear, { racket: 'r_heavy', string: 's_rep', tension: 30, shoe: 'sh_light' });
  r.join(b, { room: room.code }); assert.equal(b.slot.gear, null);
  // 非法 id 回落入门款；换装会取消准备
  r.ready(a.slot, { ready: true, revision: room.revision });
  r.configure(b.slot, { revision: room.revision, gear: { racket: 'r_hack', shoe: 'sh_run', tension: 21 } });
  assert.deepEqual(b.slot.gear, { racket: 'r_basic', string: 's_dur', tension: 21, shoe: 'sh_run' }); assert.equal(a.slot.ready, false);
  const state = a.messages.filter(m => m.t === 'room').pop(); assert.equal(state.players[1].gear.shoe, 'sh_run');
  const rev = room.revision; r.ready(a.slot, { ready: true, revision: rev }); r.ready(b.slot, { ready: true, revision: rev }); r.start(room);
  assert.ok(near(room.match.players[0].st.power, SY.gearStats(a.slot.gear).power)); assert.ok(near(room.match.players[1].st.accel, SY.gearStats(b.slot.gear).accel));
  assert.deepEqual(a.messages.find(m => m.t === 'start').gears[1], b.slot.gear);
  // 两个旧客户端：不传器械，比赛保持统一基础能力
  const r2 = new Rooms(), c = fake(), d = fake(); r2.create(c, {}); r2.join(d, { room: c.slot.room.code });
  const rv = c.slot.room.revision; r2.ready(c.slot, { ready: true, revision: rv }); r2.ready(d.slot, { ready: true, revision: rv }); r2.start(c.slot.room);
  for (const pl of c.slot.room.match.players) assert.equal(pl.st.power, 1);
});

test('lobby gear: editing in the armory does not get yanked back by room updates, and syncs on return', () => {
  const h = loadGame(), { app, YY } = h, sent = [];
  app.net.features = ['skills', 'ready-room-v1', 'skill-kit-v2', 'gear-v1']; app.net.code = 'ABCD'; app.net.player = 0; app.net.status = 'connected';
  app.net.send = m => sent.push(m); app.net.reconnectRemaining = () => null; app.net.connectionText = () => '已连接';
  const room = { t: 'room', room: 'ABCD', phase: 'lobby', revision: 3, rules: { skills: true }, wins: [0, 0], players: [{ char: 'lingfeng', kit: null, gear: YY.Profile.gear(), ready: false, connected: true }, { char: 'canglan', kit: null, gear: null, ready: false, connected: true }] };
  app.serverMessage(room); assert.equal(app.screen, 'lobby'); h.frames();
  h.click('room-gear');h.click('gcat-tension');
  app.serverMessage({ ...room, revision: 3 }); assert.equal(app.ui.picker.tab,'tension','room updates keep the tab open');
  h.click('kit-edit');h.click('tpre-26'); h.click('kit-ok'); assert.equal(app.screen, 'lobby');
  const cfg = sent.filter(m => m.t === 'configure').pop(); assert.equal(cfg.gear.tension, 26); assert.equal(cfg.revision, 3);
  app.destroy();
});

test('skill cast feedback stays a small text-free icon on the caster side', () => {
  for (const [width, height] of [[667, 375], [844, 390], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), { app, YY } = h, R = app.R;
    app.startAI('normal'); h.frames(5);
    const kit = app.match.players[0].kit.act;
    R.flash = 0; app.match.emit({ type: 'skill', p: 0, id: kit[0] }); h.frames(1);
    assert.ok(R.cutin, 'cut-in shown'); assert.ok(R.flash < 0.05, 'no white flash');
    const b = R.cutInBounds(R.cutin), bar = 8 + Math.max(15, Math.min(30, Math.round(R.H * 0.043 * R.hudK))) * 2.15;
    assert.equal(b.w, b.h, 'bounds fit only the icon');
    assert.ok(b.y >= bar, 'below the scoreboard bar'); assert.ok(b.y + b.h < R.H * 0.5, 'stays in the upper band');
    assert.ok(b.w <= R.W * 0.4 + 1 && b.x >= 0 && b.x + b.w <= R.W, 'side card, not full width');
    assert.ok(b.x + b.w <= R.W / 2 || b.x >= R.W / 2, 'stays on the caster side');
    assert.ok(b.x >= app.ui.originX - 1, 'clear of the notch');
    // 对手一侧的卡片不压住右上的技能键
    const opp = R.cutInBounds({ ...R.cutin, left: false });
    for (const card of [b, opp]) for (const r of app.ui.controlRects()) assert.ok(!(card.x < r.x + r.w && card.x + card.w > r.x && card.y < r.y + r.h && card.y + card.h > r.y), `${width} card covers a touch control or the pause key`);
    h.frames(80); assert.equal(R.cutin, null, 'gone within ~1.1s');
    app.destroy();
  }
});

test('paired equipment previews the confirmed lineup, sends nothing on inspection, and keeps the other three slots when edited',t=>{
  const h=loadGame(),{app:a,YY:Y}=h,sent=[];
  t.after(()=>a.destroy());
  a.net.player=0;a.net.status='connected';a.net.features=['gear-v1','match-prep-v2'];a.net.send=p=>{sent.push(p);return true;};
  const char='mage',gear=Y.cleanGear({racket:'r_heavy',shoe:'sh_stable',string:'s_rep',tension:21});
  a.roomState={kind:'matchmaking',phase:'lobby',revision:7,venue:'arena',confirmRemaining:49,rules:{skills:true,target:7},players:[
    {char,kit:Y.Profile.kit(char),gear,connected:true},{char:'sun',connected:true,gear:Y.Profile.gear('sun')}]};
  a.show('matching');h.click('room-gear');h.click('gcat-tension');
  assert.deepEqual({...a.ui.picker.gear},{...gear});h.click('kit-close');
  assert.equal(sent.length,0);
  h.click('room-gear');h.click('gcat-tension');h.click('kit-edit');h.click('tpre-26');h.click('kit-ok');
  assert.equal(sent.length,1);assert.deepEqual({...sent[0].gear},{...gear,tension:26});
});
