'use strict';
// 故事扩写、剧情场景、对战技能、新球路的回归测试
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Rooms, YY: SERVER } = require('../server/rooms');

test('every story dialog has a drawable scene, known speakers and valid expressions', () => {
  const h = loadGame(), { app, YY } = h;
  const ids = new Set([...YY.CHARS.map(c => c.id),...Object.keys(YY.STORY_NPCS)]);
  for (const st of YY.STAGES) for (const step of st.steps) {
    if (step.t !== 'dialog') continue;
    assert.ok(YY.SCENES[step.scene], `${st.id} uses unknown scene ${step.scene}`);
    step.lines.forEach(([who, text, mood], i) => {
      assert.ok(who === 'me' || who === 'mm' || who === 'nar' || ids.has(who), `${st.id}: unknown speaker ${who}`);
      assert.ok(text.length > 0);
      if (mood) assert.ok(YY.MOODS.includes(mood) || ['focus','stage','lesson','thought','intent','chapter'].includes(mood), `${st.id}: unknown mood ${mood}`);
      const view = app.storyView({ step, i, lines: step.lines }, true);
      for (let k = 0; k < 3; k++) app.R.drawStory(view, 0.2); // 入场动画、烟花、闪电等动态层都要跑到
    });
  }
  app.destroy();
});

test('screenplay roles have no character rewards and old story saves do not enter the new summer', () => {
  const storage=new Map([['yuyue.profile',JSON.stringify({v:1,chars:['lingfeng','canglan','xiaohong'],stages:{'0-3':3,'2-3':2},sel:{char:'xiaohong'}})]]);
  const h=loadGame({storage}),{YY}=h;
  assert.deepEqual({...YY.Profile.d.stages},{});assert.deepEqual([...YY.Profile.d.chars],['dingding','canglan','lingfeng']);
  for(const c of YY.CHARS)assert.equal(c.lock,undefined,c.id);
  for(const st of YY.STAGES)assert.equal(st.rewards.chars,undefined,st.id);
  assert.ok(YY.stageOpen('0-1'));assert.ok(!YY.stageOpen('0-2'));h.app.destroy();
});

test('status skills change the body: a stretched long racket allows jumping and light movement; recovery permits normal swings', () => {
  const h = loadGame(), { YY } = h, C = YY.C;
  const m = new YY.Match({ skills: [{ passive: 'jixie', act: ['shensuo', 'xuanpai'] }, null] });
  m.phase = 'rally';
  const a = m.players[0]; a.energy = 100;
  assert.ok(m.useSkill(a, 0)); assert.ok(a.buff.shensuo > 0 && m.entOf('pole', 0));
  m.handlePress(a, { btn: 'clear' }); assert.equal(a.swing, null, 'the racket is out on the pole: no normal swing');
  m.handlePress(a, { btn: 'jump' }); assert.ok(!a.onGround, 'the upgraded pole allows jumping');
  a.onGround=true;a.y=0;a.vy=0;a.x = -5.5; const x0 = a.x; m.inputs[0].move = 1; for (let i = 0; i < 40; i++) m.updatePlayer(a, C.DT);
  const n = new YY.Match({}); n.phase = 'rally'; const c = n.players[0]; c.x = -5.5; const y0 = c.x; n.inputs[0].move = 1; for (let i = 0; i < 40; i++) n.updatePlayer(c, C.DT);
  assert.ok(Math.abs(a.x - x0) < Math.abs(c.x - y0), 'the pole only lightly slows movement');
  const g = new YY.Match({ skills: [{ passive: 'jixie', act: ['xuanpai', 'shensuo'] }, null] }); g.phase = 'rally';
  const p = g.players[0]; p.energy = 100; assert.ok(g.useSkill(p, 0)); assert.ok(g.entOf('spin', 0));
  assert.ok(g.mods(p).move>1,'spinning boosts movement');
  for (let i = 0; i < Math.ceil(YY.SKILLS.xuanpai.dur/C.DT)+3; i++) g.step(C.DT);
  assert.ok(!g.entOf('spin', 0) && p.buff.shoushi > 0, 'the full sequence of sweeps, then a short recovery');
  g.handlePress(p, { btn: 'clear' }); assert.ok(p.swing, 'normal swing is available during recovery');
  h.app.destroy();
});

test('net play produces kills, tumbling net shots and pushes; ground smashes become stick smashes', () => {
  const h = loadGame(), { YY } = h;
  const m = new YY.Match({}); m.phase = 'rally';
  const p = m.players[0], s = m.shuttle;
  const shot = (btn, x, y, q = 0.9, move = 0, air = false) => { s.x = x; s.y = y; p.onGround = !air; m.inputs[0].move = move; return m.resolveShot(p, btn, q, false).type; };
  assert.equal(shot('smash', -1.0, 2.0), 'kill');
  assert.equal(shot('drop', -1.0, 1.5), 'tumble');
  assert.equal(shot('drop', -1.0, 1.5, 0.3), 'net');
  assert.equal(shot('clear', -1.2, 1.4, 0.8, 1), 'push');
  assert.equal(shot('smash', -4.0, 2.2), 'halfsmash');
  assert.equal(shot('smash', -4.0, 2.7, 0.9, 0, true), 'smash');
  for (const type of ['kill', 'tumble', 'push', 'halfsmash']) assert.ok(YY.SHOT_NAMES[type] && YY.SHOT_CAT[type]);
  h.app.destroy();
});

test('same-screen duel: both players pick characters and each gets a working skill button', () => {
  const h = loadGame(), { app, YY } = h;
  ['xingxing', 'lu'].forEach(id => YY.Profile.unlock('char', id));
  app.show('friend'); h.click('local'); assert.equal(app.screen, 'duo');
  h.click('duo-choose-1');h.click('roster-lu');h.click('roster-confirm');h.frames();
  h.click('duo-choose-0');h.click('roster-xingxing');h.click('roster-confirm');h.frames();
  assert.deepEqual([...app.duoPick], ['xingxing', 'lu']);
  YY.Profile.setKit('lu', ['fuzhi', 'zangshu']);
  h.click('duo-start');
  assert.equal(app.mode, 'local');
  assert.deepEqual([...app.match.players.map(p => p.skill)], ['yueliang', 'fuzhi']);
  const btn = app.ui.controls.find(b => b.id === 'p1-skill');
  assert.ok(btn && app.ui.controls.find(b => b.id === 'p0-skill'));
  app.match.players[1].energy = 100; app.match.phase = 'rally';
  h.touch('Start', [[3, btn.x, btn.y]]); h.touch('End', [[3, btn.x, btn.y]]); h.frames(2);
  assert.ok(app.match.entOf('clone',1), 'P2 left a clone behind');
  for (const b of app.ui.controls) if (!b.dir) assert.ok(b.x - b.r >= 0 && b.x + b.r <= app.ui.W && b.y + b.r <= app.ui.H, b.id + ' on screen');
  app.destroy();
});

test('online rooms: confirmed characters, skill presses, snapshots and default roster fallback', () => {
  const fake = () => ({ readyState: 1, bufferedAmount: 0, messages: [], send(s) { this.messages.push(JSON.parse(s)); }, close() { this.readyState = 3; } });
  const r = new Rooms(), a = fake(), b = fake();
  r.create(a, { venue: 'neon', char: 'zhu' }); r.join(b, { room: a.slot.room.code, char: 'hacker' });
  const revision = a.slot.room.revision;
  r.ready(a.slot, { revision, ready: true }); r.ready(b.slot, { revision, ready: true }); r.start(a.slot.room);
  const room = a.slot.room;
  assert.ok(a.messages[0].features.includes('ready-room-v1'));
  assert.deepEqual(room.chars, ['zhu', 'canglan'], 'unknown characters fall back to defaults');
  assert.deepEqual(room.match.players.map(p => p.skill), ['jiezou', 'chaolai']);
  assert.deepEqual(room.match.players[0].st, room.match.players[1].st, 'online stats stay equal');
  room.match.players[0].energy = 100; room.match.phase = 'rally';
  r.message(a, { t: 'in', matchId: room.id, seq: 1, move: 0, presses: [{ id: 1, btn: 'skill' }] });
  r.step();
  assert.ok(room.match.players[0].buff.teacherHide > 0 && room.match.entOf('teacherEcho',0), '老谋深算 creates an independent echo on the server');
  r.broadcast(room);
  const sn = b.messages.at(-1);
  assert.deepEqual(sn.ch, ['zhu', 'canglan']);
  assert.ok(sn.k.e.some(e=>e.k==='teacherEcho'&&e.o===0), 'the snapshot carries the echo to the guest');
  // No chosen character: both seats receive a valid default before confirming.
  const r2 = new Rooms(), c = fake(), d = fake();
  r2.create(c, {}); r2.join(d, { room: c.slot.room.code });
  r2.ready(c.slot, { revision: c.slot.room.revision, ready: true }); r2.ready(d.slot, { revision: c.slot.room.revision, ready: true }); r2.start(c.slot.room);
  assert.deepEqual(c.slot.room.chars, ['lingfeng', 'canglan']);
});

test('guest view applies character looks, energy, buffs, devices and rule changes from snapshots', () => {
  const h = loadGame(), { YY } = h;
  const m = new YY.Match({ skills: [{ passive: 'hudie', act: ['tangqiu', 'jiewang'] }, { passive: 'yihan', act: ['fengkou', 'tafeng'] }] });
  m.players[0].energy = 64; m.players[0].buff.tangqiu = 2.5; m.players[1].buff.zhongli = 1;
  m.addEnt('wind', 1, 2, 1.6, 7, { push: 4.2 }); m.sk.half = [7.5, 5.9]; m.sk.netUp = 2;
  Object.assign(m.shuttle, { live: true, held: false, ctl: { k: 'stick', o: 0, t: 0.6, side: -1 } });
  const sn = { ...SERVER.snapshot(m, [], 10), ch: ['ranran', 'lingfeng'] };
  m.entOf('wind', 1).x = 3;
  const sn2 = { ...SERVER.snapshot(m, [], 10.1), ch: ['ranran', 'lingfeng'] };
  const v = new YY.GuestView(); v.push(sn, 10); v.push(sn2, 10.1); v.update(10.05 + v.delay);
  assert.equal(v.players[0].energy, 64);
  assert.equal(v.players[0].buff.tangqiu, 2.5); assert.ok(v.players[1].buff.zhongli > 0);
  assert.equal(v.players[0].passive, 'hudie');
  assert.equal(v.ents.length, 1); assert.equal(v.ents[0].k, 'wind'); assert.ok(v.ents[0].x >= 2 && v.ents[0].x <= 3, 'devices interpolate between snapshots');
  assert.equal(v.halfOf(0), 7.5); assert.equal(v.halfOf(1), 5.9); assert.equal(v.sk.netUp, 2);
  assert.equal(v.shuttle.ctl.k, 'stick');
  assert.equal(v.looks[1].name, YY.lookOf('lingfeng').name);
  assert.ok(v.skillsOn);
  h.app.R.draw(v, { landHint: [1] }, 1 / 60); // 渲染器能直接画好友端视图（含装置与平移后的球网）
  h.app.destroy();
});

test('guest view receives the shot type, so online clients draw the tumbling net shot like offline play', () => {
  const h = loadGame(), { YY } = h;
  const m = new YY.Match({});
  Object.assign(m.shuttle, { x: -0.4, y: 1.6, vx: 1, vy: 1, live: true, held: false, shot: 'tumble', lastHitter: 0 });
  const v = new YY.GuestView(); v.push(SERVER.snapshot(m, [], 10), 10); v.update(10.2);
  assert.equal(v.shuttle.shot, 'tumble');
  // 渲染端据此旋转羽毛球：与单机相同的判断
  assert.ok(v.shuttle.live && v.shuttle.shot === 'tumble' && Math.abs(v.shuttle.x) < 1.2);
  // 新一拍换成其他球路后，翻滚状态随之清除
  m.shuttle.shot = 'clear'; v.push(SERVER.snapshot(m, [], 10.1), 10.1); v.update(10.4);
  assert.equal(v.shuttle.shot, 'clear');
  m.shuttle.shot = null; v.push(SERVER.snapshot(m, [], 10.2), 10.2); v.update(10.6);
  assert.equal(v.shuttle.shot, null);
  h.app.destroy();
});

test('every character\'s AI actually casts its carried skills', () => {
  const h = loadGame(), { YY } = h, C = YY.C;
  for (const c of YY.CHARS) {
    const used = new Set();
    for (let k = 0; k < 3 && !used.size; k++) {
      const g = new YY.Match({ skills: [YY.skillSet(c.id), YY.skillSet('canglan')], target: 5, cap: 7 });
      const ais = [new YY.AI(g, 0, 'hard', c.id), new YY.AI(g, 1, 'normal', 'canglan')];
      for (let t = 0; g.winner < 0 && t < 900; t += C.DT) {
        ais.forEach(a => a.update(C.DT)); g.step(C.DT);
        for (const e of g.events) if (e.type === 'skill' && e.p === 0) used.add(e.id);
        g.events.length = 0;
      }
      assert.ok(g.winner >= 0, c.id + ' match finishes');
    }
    assert.ok(used.size >= 1, c.id + ' AI cast a skill');
  }
  h.app.destroy();
});

test('fixed and chosen story protagonists use their own kits without changing the saved selection', () => {
  const h=loadGame(),{YY,app}=h;YY.STAGES.forEach(s=>YY.Profile.setStars(s.id,1));
  const enter=(id)=>{app.startStage(id);app.story.i=YY.stage(id).steps.findIndex(s=>s.t==='match');app.story.resume=null;app.runStep();};
  enter('1-3');assert.equal(app.match.looks[0].name,'猴子');assert.equal(app.match.players[0].skill,'jindou');
  enter('5-3');assert.equal(app.match.looks[0].name,'老陈');
  enter('2-5');assert.equal(app.screen,'storysetup');app.setupActor('xingxing');app.finishStorySetup();assert.equal(app.match.looks[0].name,'星星');assert.equal(app.match.looks[1].name,'冉冉');
  assert.equal(YY.Profile.sel.char,'dingding');enter('4-2');assert.equal(app.match.looks[0].name,'沧澜');assert.equal(app.match.players[1].kit.act.length,0);h.app.destroy();
});
