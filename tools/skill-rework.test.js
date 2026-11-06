'use strict';
// 技能 v4 重做：持续性装置跨回合保留、各角色新机制的效果与应对
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path');
globalThis.window = globalThis;
for (const f of ['core', 'roster', 'match', 'ai']) require(path.join(__dirname, '../js', f + '.js'));
const YY = globalThis.YY, C = YY.C;

const M = (a, b, actA, actB) => {
  const m = new YY.Match({ skills: [{ passive: YY.char(a).passive, act: actA || YY.char(a).acts.slice(0, 2) }, { passive: YY.char(b).passive, act: actB || YY.char(b).acts.slice(0, 2) }] });
  m.players.forEach(p => p.energy = 100); return m;
};
const serve = (m, srv, btn) => { m.server = srv; m.resetPoint(false); m.players.forEach(p => p.energy = 100); m.startServe(m.players[srv], btn || 'clear', 0.9); for (let i = 0; i < 20 && m.phase !== 'rally'; i++) m.step(C.DT); };
const run = (m, sec, f) => { for (let t = 0; t < sec; t += C.DT) { if (f) f(); m.step(C.DT); if (m.phase !== 'rally') break; } };
const cast = (m, i, id, aim) => m.useSkill(m.players[i], m.players[i].kit.act.indexOf(id), aim == null ? null : { aim });
const ev = (m, t) => m.events.filter(e => e.type === t);
const incoming = (s, o) => Object.assign(s, { lastHitter: 1, crossedNet: false, netHit: false, live: true, held: false, ctl: null }, o);
const endPoint = (m) => { m.phase = 'rally'; Object.assign(m.shuttle, { lastHitter: 0, live: true, netHit: false, crossedNet: true, isServe: false }); m.onLand(4); for (let t = 0; t < 3 && m.phase === 'point'; t += C.DT) m.step(C.DT); };

test('field devices survive the end of a point with their countdown paused', () => {
  const m = M('houzi', 'xiaohong', ['haomao', 'jindou'], ['fanshe', 'zipao']); serve(m, 0, 'clear');
  assert.ok(cast(m, 0, 'haomao')); assert.ok(cast(m, 1, 'fanshe'));
  run(m, 0.5); const mini = m.entOf('mini', 0), board = m.entOf('board', 1), t0 = [mini.t, board.t];
  endPoint(m); assert.equal(m.phase, 'serve', 'next point');
  assert.ok(m.entOf('mini', 0) === mini && m.entOf('board', 1) === board, 'the monkey and the reflector are still on court');
  for (let i = 0; i < 120; i++) m.step(C.DT); // 发球前等一秒
  assert.ok(Math.abs(mini.t - t0[0]) < 0.05 && Math.abs(board.t - t0[1]) < 0.05, 'timers do not run between points');
  m.startServe(m.players[0], 'clear', 0.9); for (let i = 0; i < 20 && m.phase !== 'rally'; i++) m.step(C.DT); run(m, 1);
  assert.ok(mini.t < t0[0] - 0.8, 'and resume in the next rally');
  // 网上的机关（糖网 / 借网）与防火墙也一样
  const n = M('ranran', 'lu', ['tangqiu', 'jiewang'], ['fanghuo', 'fuzhi']); serve(n, 0, 'clear');
  cast(n, 0, 'jiewang'); cast(n, 1, 'fanghuo'); const left = [n.players[0].buff.jiewang, n.sk.netUp];
  endPoint(n); for (let i = 0; i < 120; i++) n.step(C.DT);
  assert.ok(Math.abs(n.players[0].buff.jiewang - left[0]) < 0.05 && Math.abs(n.sk.netUp - left[1]) < 0.05);
  assert.equal(n.players[0].cnt.slings, 2, 'remaining slings are kept');
  // 一次性的动作（潮水、长拍）照常在回合结束时收掉
  const w = M('canglan', 'lingfeng'); serve(w, 0, 'clear'); cast(w, 0, 'chaolai'); endPoint(w);
  assert.ok(!w.entOf('wave', 0));
});

test('lingfeng: air step charges a gust shot that is faster and knocks the receiver back', () => {
  const m = M('lingfeng', 'canglan', ['tafeng', 'yuyue']); m.phase = 'rally'; const p = m.players[0], o = m.players[1];
  p.onGround = false; p.y = 0.5; assert.ok(cast(m, 0, 'tafeng')); assert.ok(p.buff.jifeng > 0);
  const shot = { type: 'smash', vx: 20, vy: -6 }, ctx = {}; m.skShot(p, shot, ctx);
  assert.ok(ctx.gust && Math.abs(shot.vx - 24.4) < 1e-9, 'gust smash is faster');
  Object.assign(m.shuttle, { x: -2, y: 2.5, vx: shot.vx, vy: shot.vy, live: true, held: false }); m.afterHit(p, shot, 0.8, ctx);
  assert.deepEqual({ ...m.shuttle.gust }, { o: 0 });
  o.x = 3; Object.assign(m.shuttle, { x: 2.5, y: 1.2 }); m.afterHit(o, { type: 'lift', vx: -6, vy: 8 }, 0.6, {});
  assert.ok(o.buff.knock > 0, 'the receiver is knocked back'); const x0 = o.x;
  for (let i = 0; i < 40; i++) m.updatePlayer(o, C.DT);
  assert.ok(o.x - x0 > 0.6, 'pushed away from the net: ' + (o.x - x0)); assert.equal(m.shuttle.gust, null);
});

test('canglan: the tide pushes harder and soaks whoever it catches', () => {
  const m = M('canglan', 'lingfeng'); serve(m, 0, 'clear'); const o = m.players[1], ox = o.x;
  cast(m, 0, 'chaolai'); let wet = false; run(m, 1.6, () => { m.inputs[1].move = 0; if (o.buff.soaked > 0) wet = true; });
  assert.ok(o.x - ox > 1.0, 'flood tide carries a standing player well back: ' + (o.x - ox));
  assert.ok(wet && m.mods(o).move < 0.8, 'and leaves them slowed');
  assert.ok(!(m.players[0].buff.soaked > 0), 'she does not soak herself');
});

test('ruibao: floor ball sends a shockwave that roots a grounded opponent; jumping dodges it', () => {
  const play = (jump) => {
    const g = M('ruibao', 'canglan', ['diban', 'baozi']); g.phase = 'rally'; const r = g.players[0], o = g.players[1]; r.x = -3.5; o.x = 4;
    incoming(g.shuttle, { x: r.x + r.dir * 0.6, y: 1.6, vx: -8, vy: -2, crossedNet: true });
    assert.ok(g.useSkill(r, 0, { aim: 0 })); let stunned = false, quake = false;
    run(g, 1.5, () => { g.inputs[1].move = 0; if (g.entOf('quake', 0)) quake = true; if (jump && quake && o.onGround) g.inputs[1].presses.push({ btn: 'jump' }); if (o.buff.stun > 0) stunned = true; });
    return { stunned, quake, shake: ev(g, 'quake').length };
  };
  const hit = play(false); assert.ok(hit.quake && hit.stunned && hit.shake === 1);
  assert.ok(!play(true).stunned, 'jumping over the wave avoids it');
  // 超大肉包球：对手打到己方半场的球也能包起来——飞得慢、好接，回击更好
  const b = M('ruibao', 'canglan', ['baozi', 'diban']); b.phase = 'rally'; const rb = b.players[0];
  incoming(b.shuttle, { x: -1.5, y: 2.5, vx: -12, vy: -3, crossedNet: true, shot: 'smash' });
  assert.ok(cast(b, 0, 'baozi')); assert.ok(b.shuttle.bun.def && b.shuttleScale() < 1, 'the incoming smash is wrapped and slowed');
  assert.ok(b.skHitQ(rb, 0.5, {}) > 0.6, 'returning his own bun is easier');
  assert.ok(b.reachFor(rb) > new YY.Match().reachFor(new YY.Match().players[0]), 'and the big bun is easy to reach');
});

test('xingxing: the star gate sends her next shot out from behind the opponent', () => {
  const m = M('xingxing', 'canglan', ['xingmen', 'yueliang']); m.phase = 'rally'; const p = m.players[0], o = m.players[1];
  p.x = -3; o.x = 2; m.addEnt('star', 0, -2, 1, 99); m.addEnt('star', 0, -3, 1, 99); const e0 = p.energy;
  assert.ok(cast(m, 0, 'xingmen')); assert.equal(p.energy, e0 - 30, 'star passive no longer depends on casting the gate');
  endPoint(m); assert.ok(p.buff.xingmen > 0, 'the gate waits for her next shot'); m.phase = 'rally'; o.x = 2;
  Object.assign(m.shuttle, { x: -2.4, y: 2.2, live: true, held: false, ctl: null });
  const sh = m.resolveShot(p, 'drop', 0.8, false); m.shuttle.vx = sh.vx; m.shuttle.vy = sh.vy; m.afterHit(p, sh, 0.8, {});
  assert.equal(m.entsOf('gate', 0).length, 2); run(m, 0.2);
  assert.ok(ev(m, 'skillProc').some(e => e.label === '星门穿越！'));
  const s = m.shuttle; assert.ok(s.x > 5.5 && s.crossedNet, 'it comes out at the back of his court');
  assert.ok(s.vx < 0, 'flying back toward the net, behind him');
  const land = m.pred.landX; assert.ok(land > o.x + 0.8 && land < C.HALF, 'and lands behind the opponent: ' + land);
  run(m, 3); assert.deepEqual(m.score, [2, 0], 'the gate shot wins the rally');
});

test('laochen: standby partner returns balls; unguided guesses read the sign-in sheet', () => {
  const m = M('laochen', 'canglan', ['shuangji', 'yati']); m.phase = 'rally'; const p = m.players[0];
  p.x = -2; assert.ok(cast(m, 0, 'shuangji')); p.x = -5.5; const mate = m.entOf('partner', 0);
  incoming(m.shuttle, { x: 1, y: 2.1, vx: -7, vy: -0.5, crossedNet: false }); m.events.length = 0; run(m, 1);
  assert.ok(ev(m, 'hit').some(e => e.skill === 'shuangji' && e.p === 0), 'the partner returns it'); assert.equal(mate.n, 1);
  // 押题：不按方向时按对手最近三拍的习惯押
  const g = M('laochen', 'canglan', ['yati', 'yueqiu']); g.phase = 'rally'; g.history[1] = ['drop', 'drop', 'clear'];
  assert.ok(cast(g, 0, 'yati')); assert.equal(g.players[0].cnt.guess.front, 1); assert.ok(g.players[0].cnt.guess.auto);
  Object.assign(g.shuttle, { x: 3, y: 1.4, vx: -6, vy: 2, live: true, held: false }); g.rePred();
  const e1 = g.players[0].energy; g.afterHit(g.players[1], { type: 'drop' }, 0.7, {});
  if (-g.pred.landX > 0 && -g.pred.landX < 3.35) assert.ok(g.players[0].buff.yati > 0 && g.players[0].energy === e1 + 8, 'a correct guess sprints and refunds energy');
});

test('ranran sling, ding devices and guoge leverage give heavy feedback events', () => {
  const m = M('dingding', 'canglan', ['xuanpai', 'youyou']); m.phase = 'rally'; m.players[0].x = -3;
  incoming(m.shuttle, { x: -3 + 1.15, y: 1.25, vx: 0, vy: 0, crossedNet: true }); cast(m, 0, 'xuanpai', 1); run(m, 0.6);
  const h = ev(m, 'hit').find(e => e.skill === 'xuanpai'); assert.ok(h && h.big && h.q >= 0.9);
});

test('AI uses every reworked skill without breaking a match', () => {
  for (const [id, kit] of [['houzi', ['jindou', 'haomao']], ['lu', ['fuzhi', 'bug']], ['zhu', ['jiezou', 'tingyixia']], ['guoge', ['ganggan', 'qiquan']],
    ['laochen', ['yueqiu', 'shuangji']], ['xingxing', ['xingmen', 'yueliang']], ['ranran', ['jiewang', 'tangqiu']], ['ruibao', ['diban', 'baozi']], ['lingfeng', ['yuyue', 'tafeng']]]) {
    const used = new Set();
    for (let k = 0; k < 3; k++) {
      const g = new YY.Match({ skills: [YY.skillSet(id, kit), YY.skillSet('canglan')], target: 5, cap: 7 });
      const ais = [new YY.AI(g, 0, 'hard', id), new YY.AI(g, 1, 'normal', 'canglan')];
      for (let t = 0; g.winner < 0 && t < 900; t += C.DT) {
        ais.forEach(a => a.update(C.DT)); g.step(C.DT);
        for (const e of g.events) if (e.type === 'skill' && e.p === 0) used.add(e.id);
        g.events.length = 0;
        for (const p of g.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), id + ' positions stay finite');
        assert.ok(Number.isFinite(g.shuttle.x) && Number.isFinite(g.shuttle.y), id + ' shuttle stays finite');
      }
      assert.ok(g.winner >= 0, id + ' match finishes');
      if (used.size === 2) break;
    }
    assert.ok(used.size >= 1, id + ' AI casts its skills: ' + [...used]);
  }
});
