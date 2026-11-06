'use strict';
// 技能系统 v3：每人 1 被动 + 3 主动（携带 2），围绕机制设计；场上始终只有一只真实计分的球
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Rooms, YY: SERVER } = require('../server/rooms');

// 游戏代码运行在独立 VM 上下文里，比较前先转成本上下文的普通对象
const same = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, msg);
const rally = (YY, kits) => { const m = new YY.Match({ skills: kits }); m.phase = 'rally'; return m; };
/** 机制测试用的小工具：指定双方角色与携带，发球进入回合，按技能编号施放 */
function kit(YY) {
  const C = YY.C;
  const M = (a, b, actA) => { const m = new YY.Match({ skills: [{ passive: YY.char(a).passive, act: actA || YY.char(a).acts.slice(0, 2) }, { passive: YY.char(b).passive, act: YY.char(b).acts.slice(0, 2) }] }); m.players.forEach(p => p.energy = 100); return m; };
  const serve = (m, srv, btn) => { m.server = srv; m.resetPoint(false); m.players.forEach(p => p.energy = 100); m.startServe(m.players[srv], btn || 'clear', 0.9); for (let i = 0; i < 20 && m.phase !== 'rally'; i++) m.step(C.DT); };
  const run = (m, sec, f) => { for (let t = 0; t < sec; t += C.DT) { if (f) f(); m.step(C.DT); if (m.phase !== 'rally') break; } };
  const cast = (m, i, id, aim) => m.useSkill(m.players[i], m.players[i].kit.act.indexOf(id), aim == null ? null : { aim });
  const ev = (m, t) => m.events.filter(e => e.type === t);
  const incoming = (s, o) => Object.assign(s, { lastHitter: 1, crossedNet: false, netHit: false, live: true, held: false, ctl: null }, o);
  return { C, M, serve, run, cast, ev, incoming };
}

test('every character has one passive and three distinct, affordable actives with counters and descriptions', () => {
  const { YY, app } = loadGame();
  const seen = new Set();
  for (const c of YY.CHARS) {
    const pas = YY.SKILLS[c.passive];
    assert.ok(pas && pas.passive && pas.desc.length > 10, c.id + ' passive');
    assert.equal(c.acts.length, 3, c.id + ' has three actives');
    for (const id of c.acts) {
      const sk = YY.SKILLS[id];
      assert.ok(sk && !sk.passive, id);
      assert.ok(!seen.has(id), id + ' is unique to one character'); seen.add(id);
      assert.ok(sk.cost >= 20 && sk.cost <= 35, id + ' cost keeps casts frequent');
      assert.ok(sk.short.length <= 3 && sk.desc.length > 15, id + ' has button label and description');
      assert.ok(sk.tip && sk.tip.length >= 4, id + ' tells the opponent how to answer it');
    }
    assert.equal(c.skill, c.acts[0], 'legacy primary skill stays the first active');
  }
  assert.equal(seen.size, 39);
  app.destroy();
});

test('loadout picks two of three, persists per character, and rejects foreign skills', () => {
  const storage = new Map();
  const { YY, app } = loadGame({ storage });
  const P = YY.Profile;
  same(P.kit('houzi'), ['jindou', 'dangteng']);
  same(P.toggleKit('houzi', 'haomao'), ['dangteng', 'haomao']);
  same(P.toggleKit('houzi', 'fanshe'), ['dangteng', 'haomao'], 'other characters\' skills are ignored');
  same(P.cycleKit('laochen'), ['yati', 'shuangji']);
  same(P.cycleKit('laochen'), ['yueqiu', 'shuangji']);
  same(YY.skillSet('guoge', ['x', 'jiepan', 'jiepan']), { passive: 'jihui', act: ['jiepan', 'ganggan'] });
  same(YY.skillSet('houzi', ['jiaohuan', 'shanxian']), { passive: 'liansha', act: ['jindou', 'dangteng'] }, 'retired skills in old saves fall back to the defaults');
  same(YY.skillSet('lu', ['chexiao', 'huishou']), { passive: 'rizhi', act: ['fuzhi', 'fanghuo'] }, 'replaced Ctrl+Z / garbage collection fall back too');
  app.destroy();
  const again = loadGame({ storage });
  same(again.YY.Profile.kit('houzi'), ['dangteng', 'haomao'], 'saved locally');
  same(again.YY.Profile.kit('laochen'), ['yueqiu', 'shuangji']);
  again.app.destroy();
});

test('both slots cast by their own cost; energy is shared and casts are frequent', () => {
  const { YY, app } = loadGame();
  const m = rally(YY, [YY.skillSet('canglan', ['tongyin', 'chaolai']), null]), [p, o] = m.players;
  p.energy = 50; p.stamina = 20; o.stamina = 100;
  m.handlePress(p, { btn: 'skill2' }); // 潮来 30
  assert.ok(m.entOf('wave', 0)); assert.equal(p.energy, 20);
  p.skillCd = 0; m.handlePress(p, { btn: 'skill' }); // 同饮一潮 20
  assert.equal(p.energy, 0); assert.equal(Math.round(p.stamina), 60); assert.equal(Math.round(o.stamina), 60);
  p.skillCd = 0; m.handlePress(p, { btn: 'skill' }); assert.equal(Math.round(p.stamina), 60, 'no energy, no cast');
  // 一局 7 分的 AI 对战里，每人能放好几次技能
  let casts = 0;
  for (let k = 0; k < 4; k++) {
    const g = new YY.Match({ skills: [YY.skillSet('lu'), YY.skillSet('zhu')], target: 7, cap: 11 });
    const ais = [new YY.AI(g, 0, 'normal', 'lu'), new YY.AI(g, 1, 'normal', 'zhu')];
    for (let t = 0; g.winner < 0 && t < 500; t += YY.C.DT) { ais.forEach(a => a.update(YY.C.DT)); g.step(YY.C.DT); casts += g.events.filter(e => e.type === 'skill').length; g.events.length = 0; }
  }
  assert.ok(casts / 8 >= 4, 'about one cast every couple of points, got ' + casts / 8);
  app.destroy();
});

test('cast conditions explain themselves and recast releases held devices', () => {
  const { YY, app } = loadGame(), { M, serve, run, cast, ev } = kit(YY);
  const m = M('canglan', 'houzi', ['huichao', 'tongyin']); serve(m, 0, 'clear'); run(m, 0.6);
  assert.ok(m.shuttle.x > 0); assert.equal(cast(m, 0, 'huichao'), false, 'backwash needs an incoming ball on my side');
  same(ev(m, 'skillFail').map(e => e.label), ['球不在己方半场']); assert.equal(m.players[0].energy, 100, 'a failed cast costs nothing');
  const c = M('xingxing', 'canglan'); serve(c, 0, 'clear');
  const p = c.players[0]; p.x = -3; cast(c, 0, 'yueliang');
  const mo = c.entOf('moon', 0); Object.assign(c.shuttle, { x: mo.x + 2, y: mo.y, vx: -8, vy: 0, lastHitter: 1, crossedNet: true });
  run(c, 0.4); assert.equal(c.shuttle.ctl && c.shuttle.ctl.k, 'orbit', 'moon captures the shuttle');
  p.skillCd = 0; assert.ok(cast(c, 0, 'yueliang'), 'pressing again releases'); assert.equal(c.shuttle.lastHitter, 0);
  assert.equal(c.shuttle.ctl, null);
  app.destroy();
});

test('only the real shuttle scores: fakes, phantoms and projections never end a rally', () => {
  const { YY, app } = loadGame(), { C, M, serve, run, cast, ev } = kit(YY);
  // 镜花水月：三条路线、三个一模一样的落点提示；方向键决定真球走哪条
  const lands = {};
  for (const aim of [1, 0, -1]) {
    const m = M('tianchu', 'canglan'); serve(m, 0, 'clear'); run(m, 0.2);
    const orig = m.pred.landX; assert.ok(cast(m, 0, 'jingxiang', aim)); const fakes = m.entsOf('fake', 0);
    assert.equal(fakes.length, 2, 'two mirror fakes');
    assert.ok(fakes.every(f => f.lx != null), 'every fake carries its own landing hint');
    const all = [m.pred.landX, ...fakes.map(f => f.lx)].sort((a, b) => a - b);
    assert.ok(all[1] - all[0] > 1 && all[2] - all[1] > 0.5, 'near, middle and far lines');
    lands[aim] = m.pred.landX;
    if (aim === 0) assert.ok(Math.abs(m.pred.landX - orig) < 0.05, 'no direction keeps the real ball on its line');
    run(m, 3); assert.equal(m.entsOf('fake').length, 0, 'fakes burst before they land'); assert.notEqual(m.phase, 'rally');
    assert.equal(m.score[0] + m.score[1], 1, 'only the real shuttle scored');
  }
  assert.ok(lands[1] < lands[0] && lands[0] < lands[-1], 'forward = near, back = far');
  const q = M('tianchu', 'canglan', ['meida', 'shuizhong']); serve(q, 1, 'clear');
  const tp = q.players[0]; let ok = false, after = null;
  run(q, 2, () => { const s = q.shuttle; if (!ok && s.crossedNet && s.lastHitter === 1 && q.racketGap(tp, s.x, s.y) < 1.4) { q.events.length = 0; ok = cast(q, 0, 'meida'); after = { vy: s.vy, x: s.x, selfToss: s.selfToss }; } else if (!ok && s.crossedNet) tp.x = s.x - tp.dir * 0.4; });
  assert.ok(ok, 'fake swing at a ball in front of the racket');
  assert.equal(q.entsOf('fake', 0).length, 1);
  assert.ok(ev(q, 'hit').length && ev(q, 'hit').every(h => !h.skill), 'the fake swing sounds like an ordinary hit');
  assert.equal(after.selfToss, 0, 'the real shuttle is popped up for a second touch');
  assert.ok(after.vy > 3 && q.players[0].side * after.x > 0, 'and it stays in front of her');
  // 水中月：过网后起水纹；再按一次按方向变轨，原落点留下虚影
  for (const aim of [1, -1]) {
    const w = M('tianchu', 'canglan', ['shuizhong', 'meida']); serve(w, 0, 'clear'); run(w, 0.2);
    const land0 = w.pred.landX; assert.ok(cast(w, 0, 'shuizhong'));
    let bent = false; run(w, 1.2, () => { if (!bent && w.entOf('ripple', 0)) { w.players[0].skillCd = 0; bent = cast(w, 0, 'shuizhong', aim); } });
    assert.ok(bent && w.entsOf('ghost', 0).length, 'recast bends it right away');
    assert.ok(aim > 0 ? w.pred.landX < land0 - 1 : w.pred.landX > land0 + 0.5, 'forward pulls it short, back pushes it deep');
  }
  // 双机热备：分身只是投影，主体换位
  const h = M('laochen', 'canglan', ['shuangji', 'yueqiu']); serve(h, 1, 'clear');
  const p = h.players[0]; p.x = -2; cast(h, 0, 'shuangji'); p.x = -5; p.skillCd = 0; cast(h, 0, 'shuangji');
  assert.equal(p.x, -2); assert.equal(h.entOf('partner', 0).x, -5);
  app.destroy();
});

test('special returns must cross the net: devices, boards, floor bounces, recalled balls and racket devices', () => {
  const { YY, app } = loadGame(), { M, serve, run, cast, ev, incoming } = kit(YY);
  // 几何反射板：杀球打在板上沿法线反弹过网
  let m = M('xiaohong', 'canglan', ['fanshe', 'zipao']); serve(m, 0, 'clear');
  m.players[1].x = 4; run(m, 0.05); m.players[0].x = -3; cast(m, 0, 'fanshe');
  incoming(m.shuttle, { x: 3, y: 2.5, vx: -18, vy: -2 }); m.events.length = 0; run(m, 2);
  assert.equal(ev(m, 'hit').filter(e => e.skill === 'fanshe').length, 1); assert.equal(m.shuttle.lastHitter, 0); assert.ok(m.shuttle.crossedNet || m.phase === 'point');
  // 地板开球：砸在己方地面不算失分，弹过网；方向键决定弹点与球路
  const floor = (aim, land) => {
    const g = M('ruibao', 'canglan', ['diban', 'huiguo']); g.phase = 'rally'; const r = g.players[0]; r.x = -3.5; g.players[1].x = 5.8;
    incoming(g.shuttle, { x: r.x + r.dir * 0.6, y: 1.6, vx: -8, vy: -2, crossedNet: true });
    assert.ok(cast(g, 0, 'diban', aim)); const b = g.entOf('bounce', 0); assert.ok(b && r.side * b.x > 0, 'bounce mark on his own side');
    let apex = 0; run(g, 4, () => { if (!g.shuttle.ctl) apex = Math.max(apex, g.shuttle.y); });
    same(g.score, [1, 0], 'the floor touch is exempt; it scores on the far side');
    assert.ok(Math.abs(g.landMark.x - land) < 0.4, 'landing ' + g.landMark.x);
    return { apex, b: r.side * b.x };
  };
  const low = floor(1, 3.3), high = floor(-1, 5.9);
  assert.ok(low.b < 2.5 && low.apex < 2.6, 'toward the net: bounce near the net, low and flat');
  assert.ok(high.apex > 4, 'back: high and deep');
  m = M('ruibao', 'canglan', ['diban', 'huiguo']); m.phase = 'rally';
  incoming(m.shuttle, { x: -1, y: 0.2, vx: -1, vy: -3, crossedNet: true }); m.players[0].x = -1.6;
  run(m, 0.2); assert.equal(cast(m, 0, 'diban'), false, 'a ball that already landed cannot be saved'); same(m.score, [0, 1]);
  // 回锅再炒：对手碰到之前收回，弧线越过球网落到他头顶，必须自己再打一拍
  m = M('ruibao', 'canglan', ['huiguo', 'baozi']); serve(m, 0, 'clear'); const rb = m.players[0];
  assert.ok(cast(m, 0, 'huiguo')); run(m, 0.45); assert.ok(m.shuttle.x > 0, 'already over the net');
  rb.skillCd = 0; assert.ok(cast(m, 0, 'huiguo')); assert.equal(m.shuttle.ctl.k, 'wok');
  let netY = null; run(m, 1.2, () => { const s = m.shuttle; if (s.ctl && netY == null && s.x < 0) netY = s.y; });
  assert.ok(netY > YY.C.NET_H + 0.5, 'the recall arc clears the net');
  assert.equal(m.shuttle.selfToss, 0); assert.ok(rb.side * m.shuttle.x > 0);
  let sw = false; run(m, 1.5, () => { const s = m.shuttle; if (!sw && s.selfToss === 0 && s.y < 2.4) { rb.x = s.x - rb.dir * 0.5; m.handlePress(rb, { btn: 'clear' }); sw = true; } });
  assert.ok(ev(m, 'hit').some(e => e.p === 0 && e.skill === 'huiguo'), 'he hits the recalled ball himself');
  assert.ok(ev(m, 'skillProc').some(e => e.id === 'zheteng'), 'finishing the trick feeds the passive');
  m = M('ruibao', 'canglan', ['huiguo', 'baozi']); serve(m, 0, 'clear'); cast(m, 0, 'huiguo'); run(m, 2.5);
  same(m.score, [1, 0], 'not recalled: the ball keeps its line');
  // 丁丁的球拍装置：长拍拍头、旋拍拍头、悠悠拍头都能完成一次过网回球
  m = M('dingding', 'canglan', ['shensuo', 'xuanpai']); m.phase = 'rally'; const dd = m.players[0]; dd.x = -3;
  assert.ok(cast(m, 0, 'shensuo')); incoming(m.shuttle, { x: 1.5, y: 3.6, vx: -6.5, vy: 0 }); m.events.length = 0; run(m, 2);
  const longHit = ev(m, 'hit').find(e => e.p === 0 && e.skill === 'shensuo');
  assert.ok(longHit && longHit.big, 'the stretched head hits the far ball by itself, with heavy feedback');
  m = M('dingding', 'canglan', ['shensuo', 'xuanpai']); m.phase = 'rally'; m.players[0].x = -3;
  cast(m, 0, 'shensuo'); run(m, 1.2); const pole = m.entOf('pole', 0);
  incoming(m.shuttle, { x: m.players[0].x + 0.25 + pole.L / 2 * Math.cos(pole.a), y: 1.35 + pole.L / 2 * Math.sin(pole.a), vx: 0, vy: 0 }); run(m, 0.1);
  assert.ok(!ev(m, 'hit').some(e => e.skill === 'shensuo'), 'the shaft is not a racket face');
  m = M('dingding', 'canglan', ['youyou', 'xuanpai']); m.phase = 'rally'; m.players[0].x = -4.5;
  incoming(m.shuttle, { x: -0.3, y: 2.6, vx: -5, vy: -1.5, crossedNet: true }); assert.ok(cast(m, 0, 'youyou', 1));
  assert.ok(m.players[0].buff.youyou > 0 && m.mods(m.players[0]).noSwing, 'no normal swing while the head is out');
  run(m, 2.5); assert.ok(ev(m, 'hit').some(e => e.p === 0 && e.skill === 'youyou')); same(m.score, [1, 0]);
  m = M('dingding', 'canglan', ['youyou', 'xuanpai']); m.phase = 'rally'; m.players[0].x = -2;
  incoming(m.shuttle, { x: 2.5, y: 6, vx: 0, vy: 0, crossedNet: false }); cast(m, 0, 'youyou', -1);
  let pulled = false; run(m, 2, () => { const e = m.entOf('yoyo', 0); if (!pulled && e && e.ph === 1) { m.players[0].skillCd = 0; pulled = cast(m, 0, 'youyou'); incoming(m.shuttle, { x: (e.x + m.players[0].x) / 2, y: e.y, vx: 0, vy: 0, crossedNet: true }); } });
  assert.ok(pulled && ev(m, 'hit').some(e => e.p === 0 && e.skill === 'youyou'), 'thrown behind, the head catches it on the way back');
  // 毫毛小猴：在网前时扑杀飘过网的球；巡逻到中场时挑回平快球；回出去的球藏起落点
  m = M('houzi', 'canglan', ['haomao', 'jindou']); serve(m, 0, 'clear'); cast(m, 0, 'haomao');
  incoming(m.shuttle, { x: 1.6, y: 2.0, vx: -6, vy: 0.4 }); m.events.length = 0; run(m, 0.6);
  same(ev(m, 'hit').filter(e => e.skill === 'haomao').map(e => e.shot), ['kill']); assert.equal(m.shuttle.lastHitter, 0);
  assert.ok(m.pred.hidden, 'monkey returns hide their landing spot');
  m = M('houzi', 'canglan', ['haomao', 'jindou']); serve(m, 0, 'clear'); cast(m, 0, 'haomao', -1);
  incoming(m.shuttle, { x: 3, y: 2.0, vx: -16, vy: 0.5 }); m.events.length = 0; run(m, 0.8);
  const lifted = ev(m, 'hit').filter(e => e.skill === 'haomao').map(e => e.shot);
  assert.ok(lifted.length === 1 && ['clear', 'lift'].includes(lifted[0]), 'the midcourt monkey lifts a flat ball back');
  // 小猴会往对面丢香蕉皮：跑着踩上去会滑倒，慢慢走或跳过去没事
  m = M('houzi', 'canglan', ['haomao', 'jindou']); serve(m, 0, 'clear'); cast(m, 0, 'haomao'); m.entOf('mini', 0).throwT = 0; run(m, 0.05);
  const peel = m.entOf('peel', 0); assert.ok(peel && peel.x > 0, 'a banana peel flies over the net'); assert.ok(!m.entOf('mini', 0).t || m.entOf('mini', 0).t > 11);
  run(m, 0.6); const ov = m.players[1]; ov.x = peel.x - 0.6; ov.vx = 0;
  run(m, 0.6, () => { m.inputs[1].move = -1; }); // 朝网跑（对面的“向网”是 -x）
  assert.ok(ev(m, 'skillProc').some(e => e.label === '踩到香蕉皮！') && !m.entsOf('peel', 0).includes(peel), 'running onto it slips');
  // 回潮：来球沿原路倒流；再按一次在对面松手，记为她的回球
  m = M('canglan', 'lingfeng', ['huichao', 'chaolai']); serve(m, 1, 'clear'); run(m, 1.1);
  assert.ok(cast(m, 0, 'huichao')); assert.equal(m.shuttle.ctl.k, 'rewind');
  run(m, 0.65); assert.ok(m.shuttle.x > 0, 'flowed back over the net');
  m.players[0].skillCd = 0; assert.ok(cast(m, 0, 'huichao'));
  assert.equal(m.shuttle.lastHitter, 0); assert.ok(m.shuttle.crossedNet && !m.shuttle.ctl);
  run(m, 3); same(m.score, [1, 0], 'dropped on the far side where nobody stands');
  m = M('canglan', 'lingfeng', ['huichao', 'chaolai']); serve(m, 1, 'clear'); run(m, 1.1); cast(m, 0, 'huichao'); run(m, 0.1);
  m.players[0].skillCd = 0; cast(m, 0, 'huichao'); assert.equal(m.shuttle.crossedNet, false);
  run(m, 3); same(m.score, [0, 1], 'released before the net: it falls on her own side');
  // 预约击球：预约后场，对手的高远球落进来，投影滑过去替他接；球落到另一半就不出动
  const appoint = (aim, btn) => {
    const g = M('laochen', 'canglan', ['yueqiu', 'shuangji']); serve(g, 1, 'clear'); const lc = g.players[0], op = g.players[1];
    lc.x = -1; cast(g, 0, 'yueqiu', aim); const ap = g.entOf('appoint', 0);
    Object.assign(g.shuttle, { x: 3.2, y: 2.2, live: true, held: false, ctl: null }); op.x = 3.8;
    const sh = g.resolveShot(op, btn, 0.9, false); g.shuttle.vx = sh.vx; g.shuttle.vy = sh.vy; g.afterHit(op, sh, 0.9, {});
    const armed = !!ap.armed; g.events.length = 0; run(g, 3);
    return { armed, hits: ev(g, 'hit').filter(x => x.skill === 'yueqiu').length, score: g.score.slice() };
  };
  const deep = appoint(0, 'clear'); assert.ok(deep.armed && deep.hits === 1, 'the back-court appointment returns the clear');
  const miss = appoint(1, 'clear'); assert.ok(!miss.armed && miss.hits === 0, 'a front-court appointment ignores a clear');
  app.destroy();
});

test('net mechanisms: candy net sticks and slides, firewall raises the net, borrowed net slings', () => {
  const { YY, app } = loadGame(), { C, M, serve, run, cast, ev, incoming } = kit(YY);
  let m = M('ranran', 'canglan'); serve(m, 1, 'drop'); cast(m, 0, 'tangqiu');
  let stuck = false; run(m, 3, () => { if (m.shuttle.ctl && m.shuttle.ctl.k === 'stick') stuck = true; });
  assert.ok(stuck, 'a net cord ball hangs on the candy net first');
  m = M('lu', 'canglan', ['fanghuo', 'bug']); serve(m, 1, 'clear'); cast(m, 0, 'fanghuo');
  assert.ok(m.sk.netUp > 0); assert.ok(m.physEnv().netH > C.NET_H + 0.5);
  incoming(m.shuttle, { x: 2, y: 1.9, vx: -10, vy: 0 }); run(m, 0.5);
  assert.ok(m.shuttle.netHit, 'a flat ball runs into the firewall');
  // 把网借我一下：撞网的球被弹起；贴网过来的对手球被弹高送到她这边，她自己的贴网球被弹下压
  m = M('ranran', 'canglan', ['jiewang', 'hongxian']); serve(m, 1, 'clear'); cast(m, 0, 'jiewang');
  incoming(m.shuttle, { x: 2, y: 1.2, vx: -6, vy: 1 }); m.events.length = 0; run(m, 0.6);
  assert.ok(ev(m, 'skillProc').some(e => e.id === 'jiewang'), 'the net slings the shuttle up');
  m = M('ranran', 'canglan', ['jiewang', 'hongxian']); serve(m, 1, 'clear'); cast(m, 0, 'jiewang');
  incoming(m.shuttle, { x: 0.5, y: 1.85, vx: -5, vy: 0 }); run(m, 0.12);
  assert.ok(m.shuttle.x < 0 && m.shuttle.vy > 3, 'a low ball from the opponent pops up on her side');
  m = M('ranran', 'canglan', ['jiewang', 'hongxian']); serve(m, 0, 'clear'); cast(m, 0, 'jiewang');
  Object.assign(m.shuttle, { x: -0.5, y: 1.85, vx: 5, vy: 0, lastHitter: 0, crossedNet: false, netHit: false, ctl: null }); run(m, 0.12);
  assert.ok(m.shuttle.x > 0 && m.shuttle.vy < -2, 'her own low ball is snapped down');
  // 联动：糖网粘住的球再借网，立即弹射成扑杀
  m = M('ranran', 'canglan', ['tangqiu', 'jiewang']); serve(m, 1, 'drop'); cast(m, 0, 'tangqiu');
  let fired = false; m.events.length = 0;
  run(m, 4, () => { if (!fired && m.shuttle.ctl && m.shuttle.ctl.k === 'stick') { m.players[0].skillCd = 0; fired = cast(m, 0, 'jiewang', 1); } });
  assert.ok(fired && ev(m, 'hit').some(e => e.skill === 'jiewang' && e.big), 'the candy ball is fired off the net');
  same(m.score, [1, 0], 'and it lands on the far side');
  // 提交 Bug：追着对手爬，碰到就卡顿；2 秒没踩扁会复制一只；跳起来落下能踩扁
  const lob = (g) => Object.assign(g.shuttle, { x: -3, y: 30, vx: 0, vy: 0, lastHitter: 1, crossedNet: true, netHit: false, ctl: null, live: true, held: false });
  m = M('lu', 'canglan', ['bug', 'fuzhi']); serve(m, 1, 'clear'); lob(m); const ob = m.players[1]; ob.x = 4;
  assert.ok(cast(m, 0, 'bug')); run(m, 2, () => { m.inputs[1].move = 0; });
  assert.ok(ob.buff.bugged > 0 && m.mods(ob).move < 0.7 && m.mods(ob).swing > 1.2, 'the bug catches a standing opponent');
  m = M('lu', 'canglan', ['bug', 'fuzhi']); serve(m, 1, 'clear'); lob(m); m.players[1].x = 6.6;
  cast(m, 0, 'bug'); run(m, 2.1, () => { m.inputs[1].move = 0; m.players[1].x = 6.6; });
  assert.equal(m.entsOf('bug', 0).length, 2, 'an unfixed bug copies itself');
  m = M('lu', 'canglan', ['bug', 'fuzhi']); serve(m, 1, 'clear'); lob(m); const oj = m.players[1]; oj.x = 3;
  cast(m, 0, 'bug'); m.entOf('bug', 0).x = 3.1; Object.assign(oj, { onGround: false, y: 0.4, vy: 0 }); run(m, 0.4);
  assert.equal(m.entsOf('bug', 0).length, 0, 'landing on it squashes it'); assert.ok(!(oj.buff.bugged > 0));
  // Ctrl+C / V：复制来球（球速、角度、落点深度），下一拍原样粘贴回去
  m = M('lu', 'canglan', ['fuzhi', 'bug']); m.phase = 'rally'; const lu = m.players[0]; lu.x = -4;
  incoming(m.shuttle, { x: 5, y: 3.4, vx: -19, vy: -4, shot: 'smash', path: [[5, 3.4, -19, -4]] }); m.rePred();
  const depth = -m.pred.landX; assert.ok(depth > 2.5, 'copied a deep smash ' + depth); assert.ok(cast(m, 0, 'fuzhi')); assert.equal(lu.cnt.clip.type, 'smash');
  Object.assign(m.shuttle, { x: lu.x + 0.6, y: 2.9 }); lu.onGround = false; lu.y = 0.6;
  const pasted = { type: 'clear', vx: 5, vy: 8 }, pc = {}; m.skShot(lu, pasted, pc);
  assert.equal(pasted.type, 'smash'); assert.equal(pc.skill, 'fuzhi'); assert.ok(!(lu.buff.clip > 0), 'the clipboard is used once');
  assert.ok(Math.abs(Math.hypot(pasted.vx, pasted.vy) - Math.hypot(19, 4)) < 0.5, 'same speed');
  const flown = YY.simulate(m.shuttle.x, m.shuttle.y, pasted.vx, pasted.vy, 6, false, false);
  assert.ok(!flown.netHit && Math.abs(flown.landX - depth) < 0.4, 'same depth on the other side: ' + flown.landX + ' vs ' + depth);
  app.destroy();
});

test('court rules: coordinate shift, option, hot potato, leverage, three-beat combo and the held ball', () => {
  const { YY, app } = loadGame(), { C, M, serve, run, cast, ev, incoming } = kit(YY);
  let m = M('xiaohong', 'canglan', ['pingyi', 'fanshe']); assert.ok(cast(m, 0, 'pingyi'));
  same(m.sk.half, [7.5, 5.9]); assert.equal(m.halfOf(0) + m.halfOf(1), C.HALF * 2, 'the net moves, the court does not grow');
  // 看涨期权：本分他每回一拍涨一档，满 3 档后赢球算两分；对手赢球不受影响
  const point = (g, by, x) => { g.phase = 'rally'; Object.assign(g.shuttle, { lastHitter: by, live: true, netHit: false, crossedNet: true, isServe: false }); g.onLand(x); };
  const hits = (g, i, n) => { for (let k = 0; k < n; k++) g.afterHit(g.players[i], { type: 'clear' }, 0.7, {}); };
  m = M('guoge', 'canglan', ['qiquan', 'jiepan']); assert.ok(cast(m, 0, 'qiquan'), 'can buy before the serve');
  assert.equal(m.sk.option.n, 0); hits(m, 0, 3); assert.equal(m.sk.option.n, 3);
  point(m, 0, 4); same(m.score, [2, 0], 'a held option pays two points');
  m = M('guoge', 'canglan', ['qiquan', 'jiepan']); cast(m, 0, 'qiquan'); hits(m, 0, 2); point(m, 0, 4); same(m.score, [1, 0], 'not held long enough: one point');
  m = M('guoge', 'canglan', ['qiquan', 'jiepan']); cast(m, 0, 'qiquan'); hits(m, 0, 4); point(m, 1, -3); same(m.score, [0, 1], 'the opponent never gets the bonus');
  // 谁接盘：倒计时归零时球在谁的半场，谁被套牢：减速、不能跳、掉能量和体力
  m = M('guoge', 'canglan', ['jiepan', 'qiquan']); serve(m, 0, 'clear'); m.players[1].energy = 40; m.players[0].energy = 50;
  assert.ok(cast(m, 0, 'jiepan')); m.sk.potato.t = 0.005; m.shuttle.x = 3; const st0 = m.players[1].stamina; run(m, 0.02);
  const v = m.players[1]; assert.ok(v.buff.taolao > 1.5 && m.mods(v).move <= 0.5 && m.mods(v).noJump, 'stuck holding the bag');
  assert.equal(v.energy, 25); assert.equal(m.players[0].energy, 40); assert.ok(v.stamina < st0 - 10);
  // 加杠杆：0.5 秒一档、2 秒加满 ×3；杀球和平抽都能用；4 秒没打就爆仓
  m = M('guoge', 'canglan'); serve(m, 0, 'clear'); const g = m.players[0]; assert.ok(cast(m, 0, 'ganggan'));
  for (let t = 0; t < 1.05; t += C.DT) m.updatePlayer(g, C.DT);
  assert.equal(m.levOf(g), 2);
  const shot = { type: 'drive', vx: 20, vy: -1 }, ctx = {}; m.skShot(g, shot, ctx);
  assert.equal(ctx.lever, 2); assert.ok(Math.abs(shot.vx - 22.8) < 1e-9, 'a leveraged drive is faster'); assert.ok(!(g.buff.ganggan > 0), 'used up');
  m.afterHit(g, shot, 0.8, ctx); assert.ok(m.shuttle.oppQ < 0.9, 'and heavier to return');
  cast(m, 0, 'ganggan'); for (let t = 0; t < 2.05; t += C.DT) m.updatePlayer(g, C.DT); assert.equal(m.levOf(g), 3);
  for (let t = 0; t < 2.1; t += C.DT) m.updatePlayer(g, C.DT);
  assert.ok(g.buff.margin > 0, 'liquidated'); assert.ok(m.mods(g).noSwing);
  // 一、二、一：三拍连招，每拍打向离对手最远的地方，质量提高
  m = M('zhu', 'canglan'); serve(m, 0, 'clear'); const z = m.players[0], zo = m.players[1]; assert.ok(cast(m, 0, 'jiezou'));
  assert.equal(z.cnt.combo, 3); assert.ok(m.skHitQ(z, 0.3, {}) >= 0.85, 'a delicate touch');
  const combo = (oppX, y) => {
    zo.x = oppX; Object.assign(m.shuttle, { x: z.x + 0.6, y });
    const sh = { type: 'clear', vx: 0, vy: 0 }; m.skShot(z, sh, {});
    return { type: sh.type, land: YY.simulate(m.shuttle.x, m.shuttle.y, sh.vx, sh.vy, 6, false, false) };
  };
  z.x = -3.5; const c1 = combo(1.5, 1.4), c2 = combo(5.6, 2.6), c3 = combo(1.8, 2.7);
  assert.ok(!c1.land.netHit && c1.land.landX > 5.6 && c1.land.landX < 6.7, 'opponent at the net: sent to the baseline');
  assert.ok(!c2.land.netHit && c2.land.landX > 0 && c2.land.landX < 2, 'opponent at the back: dropped short');
  assert.equal(c3.type, 'drive'); assert.ok(c3.land.landX > 5 && c3.land.landX < 6.7, 'third beat: a fast flat ball to the far corner');
  assert.equal(z.cnt.combo, 0); assert.ok(!(z.buff.jiezou > 0));
  // 停一下，看站位：拍前来球停在拍面上，可以走动；按击球键精准出手，落点不给对手看
  m = M('zhu', 'canglan', ['tingyixia', 'jiezou']); m.phase = 'rally'; const zh = m.players[0]; zh.x = -3;
  incoming(m.shuttle, { x: zh.x + 0.7, y: 2.0, vx: -6, vy: -1, crossedNet: true });
  assert.ok(cast(m, 0, 'tingyixia')); assert.equal(m.shuttle.ctl.k, 'cradle');
  run(m, 0.3, () => { m.inputs[0].move = 1; }); assert.ok(zh.x > -3 + 0.3, 'walks while holding the ball'); assert.ok(m.shuttle.ctl, 'still holding');
  assert.ok(Math.abs(m.shuttle.x - (zh.x + 0.55)) < 0.05, 'the ball rides on his racket');
  m.events.length = 0; m.inputs[0].move = 0; m.handlePress(zh, { btn: 'drop' });
  const rel = ev(m, 'hit')[0]; assert.ok(rel && rel.skill === 'tingyixia' && rel.q >= 0.9, 'a precise release');
  assert.ok(m.pred.hidden && m.hintHidden(), 'the opponent cannot see where it lands');
  run(m, 3); same(m.score, [1, 0]);
  m = M('zhu', 'canglan', ['tingyixia', 'jiezou']); m.phase = 'rally'; m.players[0].x = -3;
  incoming(m.shuttle, { x: -2.3, y: 2.0, vx: -6, vy: -1, crossedNet: true }); cast(m, 0, 'tingyixia'); run(m, 1.1);
  assert.ok(!m.shuttle.ctl && m.shuttle.lastHitter === 0, 'held too long: it is lifted out automatically');
  app.destroy();
});

test('movement and space skills: dive, cloud, vine, tide, cone, spin and recall all have answers', () => {
  const { YY, app } = loadGame(), { C, M, serve, run, cast, ev, incoming } = kit(YY);
  let m = M('lingfeng', 'canglan'); serve(m, 1, 'drop');
  let s = m.shuttle, p = m.players[0], t = 0; while (!(s.x < -0.3 && s.y < 1.3) && t < 3) { m.step(C.DT); t += C.DT; }
  p.x = s.x - 2.0; m.events.length = 0; assert.ok(cast(m, 0, 'yuyue', 1)); let lay = false; run(m, 1, () => { if (p.buff.prone > 0) lay = true; });
  assert.equal(ev(m, 'hit').filter(e => e.skill === 'yuyue').length, 1, 'dive saves the drop'); assert.ok(lay, 'then lies on the floor for a moment');
  assert.ok(ev(m, 'skillProc').some(e => e.id === 'yuyue' && e.label === '急坠！'), 'the saved ball plunges once it crosses the net');
  const gale = m.entOf('gale'); assert.ok(gale && Math.sign(gale.w) === p.dir, 'a gust blows the way he dived');
  assert.equal(m.physEnv().wind, gale.w, 'and every flight feels it');
  // 筋斗云：飞到来球的高点悬停，空中扣杀，这一拍质量更高
  m = M('houzi', 'canglan'); serve(m, 1, 'clear'); run(m, 0.25);
  const hz = m.players[0]; hz.x = -2; assert.ok(cast(m, 0, 'jindou'));
  assert.ok(hz.cnt.cloud && hz.cnt.cloud.hi, 'heads for the high point of the lob');
  let smashed = null; run(m, 2, () => {
    const s = m.shuttle, dx = (s.x - hz.x) * hz.dir, dy = s.y - (hz.y + C.SHOULDER);
    if (!smashed && hz.cnt.cloud && s.lastHitter === 1 && Math.hypot(dx - 0.3, dy - 0.75) < 0.35) { m.handlePress(hz, { btn: 'smash' }); smashed = { y: hz.y }; }
  });
  assert.ok(smashed && smashed.y > 0.3, 'hovering in the air when the ball arrives');
  const air = ev(m, 'hit').find(e => e.p === 0 && !e.serve); assert.ok(air && air.shot === 'smash' && air.q >= 0.75, 'an airborne smash off the cloud: ' + (air && air.shot));
  assert.ok(!hz.cnt.cloud || hz.cnt.cloud.t < 0.2, 'the cloud leaves after the hit');
  // 荡藤飞跃：顺着摆动按方向越荡越高，再按一次带着速度飞出去
  m = M('houzi', 'canglan', ['dangteng', 'haomao']); serve(m, 1, 'clear'); const v = m.players[0]; v.x = -3;
  assert.ok(cast(m, 0, 'dangteng', 1)); let top = 0, xs = [];
  run(m, 1.2, () => { m.inputs[0].move = v.cnt.vine && v.cnt.vine.w * v.dir > 0 ? 1 : -1; top = Math.max(top, v.y); xs.push(v.x); });
  assert.ok(top > 1.0, 'swings up into the air'); assert.ok(Math.max(...xs) - Math.min(...xs) > 2.5 && Math.max(...xs) < -C.X_NEAR, 'stays on its own side');
  v.skillCd = 0; assert.ok(cast(m, 0, 'dangteng')); const fly = v.vx; assert.ok(Math.abs(fly) > 1 && !v.cnt.vine);
  run(m, 0.2, () => { m.inputs[0].move = -Math.sign(fly) * v.dir; }); assert.equal(Math.sign(v.vx), Math.sign(fly), 'cannot steer until landing');
  m = M('canglan', 'lingfeng'); serve(m, 0, 'clear'); const o = m.players[1], ox = o.x;
  cast(m, 0, 'chaolai'); run(m, 2.5, () => { m.inputs[1].move = 0; });
  assert.ok(o.x - ox > 0.6, 'flood tide pushes a standing opponent back');
  m = M('canglan', 'lingfeng'); serve(m, 0, 'clear'); m.players[1].x = 5; cast(m, 0, 'chaolai', -1);
  assert.ok(m.entOf('wave', 0).ebb); run(m, 2, () => { m.inputs[1].move = 0; });
  assert.ok(m.players[1].x < 4.4, 'ebb tide drags the opponent toward the net');
  m = M('canglan', 'lingfeng'); serve(m, 0, 'clear'); cast(m, 0, 'chaolai'); const wv = m.entOf('wave', 0);
  incoming(m.shuttle, { x: wv.x + 0.3, y: 0.4, vx: -2, vy: -3, crossedNet: true }); run(m, 0.1);
  assert.ok(m.shuttle.vy > 2, 'the crest lifts a low ball');
  // 标志桶：地上跑不过去，起跳越过
  m = M('zhu', 'canglan'); serve(m, 0, 'clear'); const z = m.players[1]; z.x = 4; z.cnt.px = 4; cast(m, 0, 'biaozhi');
  const cone = m.entOf('cone', 0); assert.equal(cone.x, 3);
  run(m, 0.6, () => { m.inputs[1].move = 1; }); assert.ok(z.x > cone.x, 'blocked on the ground');
  m.inputs[1].presses.push({ btn: 'jump' }); run(m, 0.6, () => { m.inputs[1].move = 1; }); assert.ok(z.x < cone.x, 'jumped over');
  // 双头旋拍：转到哪一段碰球，决定挑还是压
  const spin = (aim, o) => {
    const g = M('dingding', 'canglan', ['xuanpai', 'shensuo']); g.phase = 'rally'; g.players[0].x = -3;
    incoming(g.shuttle, Object.assign({ crossedNet: true }, o)); assert.ok(cast(g, 0, 'xuanpai', aim)); run(g, 0.6);
    return ev(g, 'skillProc').filter(e => e.id === 'xuanpai').map(e => e.label);
  };
  const behind = { x: -3 - 1.15, y: 1.25, vx: 0, vy: 0 }, ahead = { x: -3 + 1.15, y: 1.25, vx: 0, vy: 0 };
  same(spin(-1, behind), ['压！'], 'back-first: the head sweeping behind him is coming down');
  same(spin(1, behind), ['挑！'], 'front-first: the second head comes up behind him');
  same(spin(1, ahead), ['压！'], 'front-first: the first head sweeps down in front');
  same(spin(-1, ahead), ['挑！'], 'back-first: the second head comes up in front');
  // 机械回收：收招时反向移动，拍子瞬间收回、返还能量，每次技能只领一次
  m = M('dingding', 'canglan', ['xuanpai', 'shensuo']); m.phase = 'rally'; const jx = m.players[0];
  cast(m, 0, 'xuanpai', 1); const e0 = jx.energy; run(m, 0.7); assert.ok(jx.cnt.recall);
  run(m, 0.3, () => { m.inputs[0].move = -1; });
  assert.equal(jx.energy, e0 + 6); assert.ok(!(jx.buff.shoushi > 0), 'the recovery is cut short');
  assert.equal(ev(m, 'skillProc').filter(e => e.id === 'jixie').length, 1);
  m = M('dingding', 'canglan', ['xuanpai', 'shensuo']); m.phase = 'rally'; cast(m, 0, 'xuanpai', 1); const e1 = m.players[0].energy;
  run(m, 1, () => { m.inputs[0].move = 1; }); assert.equal(m.players[0].energy, e1, 'moving the same way gives nothing');
  app.destroy();
});

test('passives: watching zhu learns each new skill once and gets its counter tip', () => {
  const { YY, app } = loadGame(), { M, serve, cast, ev } = kit(YY);
  const m = M('canglan', 'zhu'); serve(m, 0, 'clear');
  m.events.length = 0; cast(m, 0, 'chaolai');
  const tips = ev(m, 'skillProc').filter(e => e.id === 'kandong');
  assert.equal(tips.length, 1); assert.equal(tips[0].p, 1); assert.ok(tips[0].tip); assert.equal(tips[0].label, YY.SKILLS.chaolai.tip);
  m.players[0].skillCd = 0; m.players[0].energy = 100; m.events.length = 0; m.entsOf('wave', 0).forEach(e => m.dropEnt(e)); cast(m, 0, 'chaolai');
  assert.equal(ev(m, 'skillProc').filter(e => e.id === 'kandong').length, 0, 'only the first time');
  app.destroy();
});

test('jump smash is the hardest ball to defend while drives and half smashes give more time', () => {
  const { YY, app } = loadGame(), C = YY.C;
  const m = new YY.Match(), p = m.players[1];
  const fly = (btn, x, y, air) => {
    m.phase = 'rally'; p.x = x + 0.6; p.onGround = !air; m.players[0].x = -3;
    Object.assign(m.shuttle, { x, y, live: true, held: false });
    const sh = m.resolveShot(p, btn, 0.8, false), s = { x, y, vx: sh.vx, vy: sh.vy, netHit: false };
    let t = 0; while (s.x > -3 && t < 2) { YY.stepShuttle(s, C.DT); t += C.DT; }
    return { type: sh.type, t, v: Math.hypot(sh.vx, sh.vy) };
  };
  const smash = fly('smash', 4.6, 3.2, true), half = fly('smash', 4.6, 2.2, false), drive = fly('smash', 4.0, 1.7, false);
  assert.equal(smash.type, 'smash'); assert.equal(half.type, 'halfsmash'); assert.equal(drive.type, 'drive');
  assert.ok(smash.v > half.v * 1.4 && smash.v > drive.v * 1.5, 'jump smash is much faster');
  assert.ok(half.t > smash.t + 0.06 && drive.t > smash.t + 0.04, 'flat attacks arrive later than a jump smash');
  // 接跳杀：判定更紧、回球质量下降更多
  const r = new YY.Match(); r.phase = 'rally'; const q = r.players[0];
  Object.assign(r.shuttle, { speed: 20, shot: 'smash' }); const rs = r.reachFor(q);
  r.shuttle.shot = 'drive'; const rd = r.reachFor(q);
  assert.ok(rd > rs * 1.2);
  app.destroy();
});

const YY_HALF = SERVER.C.HALF;
test('online rooms carry each player\'s two skills; second skill key works and foreign kits are rejected', () => {
  const rooms = new Rooms({ clock: () => 0 }), socks = [0, 1].map(() => ({ readyState: 1, sent: [], send(m) { this.sent.push(JSON.parse(m)); }, close() {} }));
  rooms.message(socks[0], { t: 'create', roomProtocol: 2, char: 'houzi', kit: ['dangteng', 'haomao'] });
  const room = [...rooms.rooms.values()][0];
  rooms.message(socks[1], { t: 'join', roomProtocol: 2, room: room.code, char: 'zhu', kit: ['fanshe', 'pingyi'] });
  same(room.players.map(p => p.kit), [['dangteng', 'haomao'], ['jiezou', 'biaozhi']]);
  assert.ok(socks[0].sent.find(m => m.t === 'welcome').features.includes('skill-kit-v2'));
  rooms.message(socks[1], { t: 'configure', revision: room.revision, kit: ['tingyixia', 'biaozhi'] });
  same(room.players[1].kit, ['tingyixia', 'biaozhi']);
  for (const ws of socks) rooms.message(ws, { t: 'ready', revision: room.revision, ready: true });
  room.countdownAt = 0; rooms.step();
  same(room.match.players[0].kit, { passive: 'liansha', act: ['dangteng', 'haomao'] });
  same(socks[1].sent.find(m => m.t === 'start').kits, [['dangteng', 'haomao'], ['tingyixia', 'biaozhi']]);
  room.match.phase = 'rally'; room.match.players[0].energy = 100;
  rooms.message(socks[0], { t: 'in', matchId: room.id, seq: 1, move: 0, presses: [{ id: 1, btn: 'skill2' }] });
  rooms.step();
  assert.ok(room.match.entOf('mini', 0), 'second skill cast on the server');
  assert.equal(room.match.players[0].energy, 70);
  assert.ok(SERVER.SKILLS.haomao);
  // 联机快照带上技能装置与规则改动，好友端可以照样画出来
  const snap = SERVER.snapshot(room.match, []);
  assert.ok(snap.k && snap.k.e.some(x => x.k === 'mini')); same(snap.k.r[0], [YY_HALF, YY_HALF]);
});

test('mini-game shows two skill keys with costs, and the team screen switches the carried pair', () => {
  const h = loadGame(), { app, YY } = h;
  YY.Profile.unlock('char', 'laochen'); YY.Profile.choose('char', 'laochen');
  app.settings.skills = true; app.startAI('normal');
  const keys = app.ui.controls.filter(b => b.action === 'skill' || b.action === 'skill2');
  same(keys.map(b => [b.action, b.label, b.cost]), [['skill', YY.SKILLS.yati.short, 20], ['skill2', YY.SKILLS.yueqiu.short, 25]]);
  app.match.players[0].energy = 25; app.match.phase = 'rally';
  app.ctrlFor[0].push('skill2'); app.tick(YY.C.DT);
  assert.ok(app.match.entOf('appoint', 0), 'second key casts the second carried skill');
  h.frames(3); // 对局画面（含两枚技能键、能量环与预约投影）能正常绘制
  app.quit(); app.teamBack = 'menu'; app.gearTab = 'skills'; app.show('team'); h.frames(2);
  const btn = app.ui.buttons.find(b => b.id === 'kit-shuangji');
  assert.ok(btn, 'skills tab lists every active'); h.click('kit-shuangji');
  same(YY.Profile.kit('laochen'), ['yueqiu', 'shuangji']);
  h.app.destroy();
});

test('skill picker: tap to choose two skills in quick match and duo, with passive and full descriptions shown', () => {
  const h = loadGame(), { app, YY } = h;
  YY.Profile.unlock('char', 'laochen'); YY.Profile.choose('char', 'laochen');
  app.settings.skills = true; app.show('ai'); h.frames(1);
  h.click('loadout');
  assert.ok(app.ui.picker, 'picker opens from the quick-match row');
  for (const k of ['yati', 'yueqiu', 'shuangji']) assert.ok(app.ui.buttons.some(b => b.id === 'pick-' + k), 'all three actives are selectable');
  assert.ok(!app.ui.buttons.some(b => b.id === 'ai-start'), 'picker is modal: page buttons underneath are disabled');
  const shown = h.texts ? h.texts.join('\n') : '';
  if (shown) assert.match(shown, /被动/);
  h.click('pick-yati'); same(app.ui.picker.sel, ['yueqiu']);
  assert.ok(app.ui.buttons.find(b => b.id === 'kit-ok').disabled, 'confirm needs exactly two');
  h.click('pick-shuangji'); same(app.ui.picker.sel, ['yueqiu', 'shuangji']);
  h.click('pick-yati'); same(app.ui.picker.sel, ['shuangji', 'yati'], 'a third tap replaces the earlier pick');
  h.click('kit-ok'); assert.equal(app.ui.picker, null);
  same(YY.Profile.kit('laochen'), ['shuangji', 'yati']);
  // 取消不保存
  h.click('loadout'); h.click('pick-shuangji'); h.click('pick-yueqiu'); h.click('kit-cancel');
  same(YY.Profile.kit('laochen'), ['shuangji', 'yati']);
  // 同屏：每位玩家各自打开面板
  app.show('duo'); h.frames(1);
  const id = app.duoChars().pick[1];
  h.click('duo-kit-1'); assert.equal(app.ui.picker.char, id);
  const acts = YY.char(id).acts;
  h.click('pick-' + acts[0]); h.click('pick-' + acts[2]);
  if (app.ui.picker.sel.length < 2) h.click('pick-' + acts[0]);
  const want = JSON.parse(JSON.stringify(app.ui.picker.sel));
  h.click('kit-ok'); same(YY.Profile.kit(id), want);
  // 离开页面时面板自动关闭
  h.click('duo-kit-0'); app.show('menu'); h.frames(1); assert.equal(app.ui.picker, null);
  h.app.destroy();
});

test('online lobby: pick my skills by tapping and view the friend\'s passive and carried skills read-only', () => {
  const fake = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() { this.readyState = 3; } });
  const bridge = (h, rooms) => {
    const ws = fake(), app = h.app, net = app.net;
    net.status = 'connected'; net.manual = false; net.awaitingWelcome = false;
    ws.send = raw => {
      const d = JSON.parse(raw);
      if (d.t === 'welcome') Object.assign(net, { code: d.room, player: d.player, token: d.token, features: d.features, seq: d.seq, action: d.action, status: 'connected' });
      else if (d.t !== 'pong' && d.t !== 'start') app.serverMessage(d);
    };
    net.send = d => { rooms.message(ws, d); return true; };
    return ws;
  };
  const a = loadGame(), b = loadGame(), r = new Rooms({ clock: () => 100 }), wa = bridge(a, r), wb = bridge(b, r);
  r.create(wa, { char: 'houzi', kit: ['jindou', 'dangteng'] }); r.join(wb, { room: a.app.net.code, char: 'guoge', kit: ['jiepan', 'qiquan'] });
  a.click('room-ready'); assert.ok(a.app.roomState.players[0].ready);
  a.click('room-kit'); a.click('pick-jindou'); a.click('pick-haomao'); a.click('kit-ok');
  same(wa.slot.room.players[0].kit, ['dangteng', 'haomao']);
  assert.equal(a.app.roomState.players[0].ready, false, 'changing skills un-readies');
  b.click('room-peek');
  const pk = b.app.ui.picker; assert.ok(pk.readOnly); assert.equal(pk.char, 'houzi');
  same(pk.sel, ['dangteng', 'haomao']);
  assert.ok(!b.app.ui.buttons.some(btn => btn.id.startsWith('pick-')), 'friend\'s skills cannot be changed');
  b.click('kit-ok'); assert.equal(b.app.ui.picker, null);
  a.app.destroy(); b.app.destroy();
});

test('long skill descriptions shrink to fit, and anything still cut off opens a full detail view', () => {
  const h = loadGame(), { app, YY } = h, ui = app.ui;
  // 足够大的区域：完整显示，不截断
  assert.equal(ui.fitWrap('短说明', 0, 0, 400, 100), true);
  assert.equal(ui.fitRich('短说明{关键}', 0, 0, 400, 100), true);
  assert.equal(ui.fitRich('很长的说明'.repeat(30), 0, 0, 100, 40), false, 'overflow is reported');
  // 现有说明都很短；人为加长一条，验证放不下时的兜底：角色页给出“详情”，技能面板给出详情浮层
  const orig = YY.SKILLS.diban.desc;
  YY.SKILLS.diban.desc = orig + '反弹点有标记，这次落地不算失分，弹起后的球照常要过网。'.repeat(4);
  YY.Profile.unlock('char', 'ruibao'); YY.Profile.choose('char', 'ruibao');
  app.teamBack = 'menu'; app.gearTab = 'skills'; app.show('team'); h.frames(1); ui.draw();
  const info = ui.buttons.find(b => b.id === 'kit-info-diban');
  assert.ok(info, 'truncated card offers a detail button');
  h.click('kit-info-diban');
  assert.equal(app.screen, 'message'); assert.match(app.messageData.text, /反弹点有标记/); assert.match(app.messageData.text, /应对：/);
  assert.ok(!/[{}\[\]<>]/.test(app.messageData.text), 'the plain-text dialog hides the highlight marks');
  app.show('ai'); h.frames(1);
  ui.openKitPicker({ char: 'ruibao', kit: ['diban', 'huiguo'] }); ui.draw();
  if (ui.buttons.some(b => b.id === 'pick-info-diban')) {
    h.click('pick-info-diban'); assert.equal(ui.picker.detail, 'diban');
    assert.ok(!ui.buttons.some(b => b.id === 'pick-huiguo' && !b.disabled) || ui.buttons.findIndex(b => b.id === 'pick-detail-bg') > ui.buttons.findIndex(b => b.id === 'pick-huiguo'), 'detail overlay sits above the cards');
    h.click('pick-detail-ok'); assert.equal(ui.picker.detail, null);
    same(ui.picker.sel, ['diban', 'huiguo'], 'reading details does not change the selection');
  }
  YY.SKILLS.diban.desc = orig;
  app.destroy();
});

test('online snapshot carries the new rule devices: option, hot potato, leverage, gust, streak, combo, clipboard, cloud and hidden guess', () => {
  const { YY, app } = loadGame(), { M, serve, run, cast } = kit(YY);
  const m = M('guoge', 'laochen', ['qiquan', 'jiepan']); serve(m, 0, 'clear');
  assert.ok(cast(m, 0, 'qiquan', 1)); m.players[0].skillCd = 0; assert.ok(cast(m, 0, 'jiepan'));
  m.sk.option.n = 2; m.shuttle.lever = 3; m.shuttle.gust = { o: 0 }; m.players[0].cnt.streak = 2; m.players[1].cnt.guess = { front: 1 };
  m.players[1].cnt.combo = 2; m.players[1].cnt.clip = { type: 'smash' }; m.players[0].cnt.cloud = { tx: 0, ty: 0, t: 1 };
  run(m, 0.02);
  const k = JSON.parse(JSON.stringify(YY.skPack(m))), v = { time: 10, shuttle: {}, players: [{}, {}] };
  YY.skUnpack(v, null, k, 1);
  same([v.sk.option.o, v.sk.option.n], [0, 2]);
  assert.equal(v.sk.potato.o, 0); assert.ok(v.sk.potato.t > 2.5);
  assert.equal(v.shuttle.lever, 3); same(v.shuttle.gust, { o: 0 });
  assert.equal(v.players[0].cnt.streak, 2); same(v.players[1].cnt.guess, { front: 1 });
  assert.equal(v.players[1].cnt.combo, 2); same(v.players[1].cnt.clip, { type: 'smash' }); assert.ok(v.players[0].cnt.cloud);
  app.destroy();
});

test('skill descriptions stay short and mark key effects, controls and risks', () => {
  const { YY, app } = loadGame();
  same(YY.richText('按[前进]{冲出去}，<会摔>。'), [{ t: '按', k: null }, { t: '前进', k: 'op' }, { t: '冲出去', k: 'key' }, { t: '，', k: null }, { t: '会摔', k: 'risk' }, { t: '。', k: null }]);
  assert.equal(YY.plainText('按[前进]{冲出去}，<会摔>。'), '按前进冲出去，会摔。');
  for (const [id, sk] of Object.entries(YY.SKILLS)) {
    const plain = YY.plainText(sk.desc);
    assert.ok(plain.length <= 45, id + ' description is short: ' + plain.length);
    assert.ok(!/[{}\[\]<>]/.test(plain), id + ' marks are balanced');
    assert.ok(YY.richText(sk.desc).some(x => x.k === 'key'), id + ' highlights its key effect');
  }
  app.destroy();
});
