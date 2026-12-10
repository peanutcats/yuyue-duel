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
  const portraitCosts = { nuoxiang: 16, gaifeng: 12, jiebi: 11 };
  for (const c of YY.CHARS) {
    const pas = YY.SKILLS[c.passive];
    assert.ok(pas && pas.passive && pas.desc.length > 10, c.id + ' passive');
    assert.equal(c.acts.length, 3, c.id + ' has three actives');
    for (const id of c.acts) {
      const sk = YY.SKILLS[id];
      assert.ok(sk && !sk.passive, id);
      assert.ok(!seen.has(id), id + ' is unique to one character'); seen.add(id);
      if (sk.portraitSkill) assert.equal(sk.cost, portraitCosts[id], id + ' portrait skill cost');
      else assert.ok(sk.cost >= (id === 'zhongli' ? 8 : 16) && sk.cost <= 35, id + ' cost keeps casts frequent'); // 重力换班是按秒耗能的开关
      assert.ok(sk.short.length <= 3 && sk.desc.length > 15, id + ' has button label and description');
      assert.ok(sk.tip && sk.tip.length >= 4, id + ' tells the opponent how to answer it');
    }
    assert.equal(c.skill, c.acts[0], 'legacy primary skill stays the first active');
  }
  assert.equal(seen.size, YY.CHARS.length * 3);
  app.destroy();
});

test('loadout picks two of three, persists per character, and rejects foreign skills', () => {
  const storage = new Map();
  const { YY, app } = loadGame({ storage });
  const P = YY.Profile;
  same(P.kit('houzi'), ['jindou', 'dangteng']);
  same(P.toggleKit('houzi','haomao'),['jindou','dangteng'],'a full kit waits for an explicit choice');
  same(P.toggleKit('houzi','dangteng'),['jindou',null]);
  same(P.toggleKit('houzi','haomao'),['jindou','haomao']);
  same(P.toggleKit('houzi','jindou'),[null,'haomao']);
  same(P.toggleKit('houzi', 'fanshe'), [null, 'haomao'], 'other characters\' skills are ignored');
  same(P.cycleKit('laochen'), ['yati', 'shuangji']);
  same(P.cycleKit('laochen'), ['yueqiu', 'shuangji']);
  same(YY.skillSet('guoge', ['x', 'jiepan', 'jiepan']), { passive: 'jihui', act: ['jiepan', 'ganggan'] });
  same(YY.skillSet('houzi', ['jiaohuan', 'shanxian']), { passive: 'liansha', act: ['jindou', 'dangteng'] }, 'retired skills in old saves fall back to the defaults');
  same(YY.skillSet('lu', ['chexiao', 'huishou']), { passive: 'rizhi', act: ['fuzhi', 'jieli'] }, 'replaced Ctrl+Z / garbage collection fall back too');
  app.destroy();
  const again = loadGame({ storage });
  same(again.YY.Profile.kit('houzi'), [null, 'haomao'], 'saved locally');
  same(again.YY.Profile.kit('laochen'), ['yueqiu', 'shuangji']);
  again.app.destroy();
});

test('both slots cast by their own cost; energy is shared and casts are frequent', () => {
  const { YY, app } = loadGame();
  const m = rally(YY, [YY.skillSet('canglan', ['tongyin', 'chaolai']), null]), [p, o] = m.players;
  p.energy = YY.SKILLS.chaolai.cost + YY.SKILLS.tongyin.cost; p.stamina = 20; o.stamina = 100;
  m.handlePress(p, { btn: 'skill2' }); // 潮来 30
  assert.ok(m.entOf('pool', 0)); assert.equal(p.energy, YY.SKILLS.tongyin.cost);
  p.skillCd = 0; m.handlePress(p, { btn: 'skill' }); // 涌浪推潮
  assert.equal(p.energy, 0); assert.ok(m.entOf('surge', 0)); assert.ok(p.buff.tideSave > 0);
  p.skillCd = 0; m.handlePress(p, { btn: 'skill' }); assert.equal(m.entsOf('surge', 0).length, 1, 'no energy, no cast');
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
  same(ev(m, 'skillFail').map(e => e.label), ['等来球过网']); assert.equal(m.players[0].energy, 100, 'a failed cast costs nothing');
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
  // 镜花水月：网前选真球方向，未选方向保留原线；假球从不计分。
  for (const aim of [1, 0, -1]) {
    const m = M('tianchu', 'canglan'); serve(m, 0, 'clear'); run(m, 0.2);
    assert.ok(m.shuttle.isServe);const orig = m.pred.landX; assert.ok(cast(m, 0, 'jingxiang', aim)); const fakes = m.entsOf('fake', 0);
    assert.equal(fakes.length, 2, 'two mirror fakes');
    assert.ok(fakes.every(f => f.lx != null), 'every fake carries its own landing hint');
    const all = [m.pred.landX, ...fakes.map(f => f.lx)].sort((a, b) => a - b);
    assert.ok(all[2]-all[0]>1.5,'fakes split the landing area');
    if(!aim||m.shuttle.crossedNet)assert.ok(Math.abs(m.pred.landX-orig)<.05,'neutral or late split keeps original flight');else assert.ok(aim<0?m.pred.landX<1.5:m.pred.landX>6,'manual selection chooses true landing');
    run(m, 3); assert.equal(m.entsOf('fake').length, 0, 'fakes burst before they land'); assert.notEqual(m.phase, 'rally');
    assert.equal(m.score[0] + m.score[1], 1, 'only the real shuttle scored');
  }
  const q = M('tianchu', 'canglan', ['meida', 'shuizhong']); serve(q, 1, 'clear');
  const tp=q.players[0],s=q.shuttle;Object.assign(s,{x:tp.x+tp.dir*.5,y:1.8,vx:-tp.dir*10,vy:-1,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,ctl:null});q.events.length=0;
  assert.ok(cast(q,0,'meida'),'prepare near contact without skipping startup');assert.equal(q.entsOf('fake',0).length,0);q.skStep(.2);assert.ok(q.mirageCatch());
  assert.equal(q.entsOf('fake',0).length,1);assert.equal(s.selfToss,0);assert.ok(s.vy>3&&tp.side*s.x>0);
  assert.equal(q.mirageCatch(),false,'same toss cannot feed an automatic loop');
  // 水中月：过网后起水纹；再按一次按方向变轨，原落点留下虚影
  for (const aim of [1, -1]) {
    const w = M('tianchu', 'canglan', ['shuizhong', 'meida']); serve(w, 0, 'clear'); run(w, 0.2);
    assert.ok(w.shuttle.isServe); assert.ok(cast(w, 0, 'shuizhong'));
    let bent = false, result; run(w, 1.2, () => { if (!bent && w.shuttle.mirageMoon&&w.shuttle.crossedNet) { w.players[0].skillCd = 0; bent = cast(w, 0, 'shuizhong', aim); result={fakes:w.entsOf('fake',0).length,land:w.pred.landX,net:w.pred.netHit}; } });
    assert.ok(bent && result.fakes===1, 'recast immediately creates an ordinary-looking decoy');
    assert.equal(result.net,false);assert.ok(aim<0?result.land<2.5:result.land>5,'forward selects deep, backward selects shallow');
  }
  // 冻结窗格：冻住的是真球本身，不会多出第二只计分球（详见 skill-rework-v4）
  const h = M('laochen', 'canglan', ['shuangji', 'yueqiu']); serve(h, 1, 'clear');
  assert.ok(cast(h, 0, 'shuangji')); assert.equal(h.entsOf('pane', 0).length, 1);
  app.destroy();
});

test('special returns must cross the net: devices, boards, floor bounces, recalled balls and racket devices', () => {
  const { YY, app } = loadGame(), { M, serve, run, cast, ev, incoming } = kit(YY);
  // 几何反射板把已过网的来球打回对方半场。
  let m = M('xiaohong', 'canglan', ['fanshe', 'zipao']); serve(m, 0, 'clear');
  m.players[1].x = 4; run(m, 0.05); m.players[0].x = -3; assert.ok(cast(m, 0, 'fanshe'));
  const [board] = m.geometryBoards(m.players[0]);
  board.age = .5;
  incoming(m.shuttle, { x: board.x + .5, y: board.y + .1, vx: -7, vy: 0, crossedNet: true, isServe: false });
  m.events.length = 0; run(m, 2);
  assert.equal(ev(m, 'hit').filter(e => e.skill === 'fanshe').length, 1); assert.equal(m.shuttle.lastHitter, 0); assert.ok(m.shuttle.crossedNet || m.phase === 'point');
  // 地板开球的方向、墙壁与加速见 skill-rework-v4；已经落地的球救不回来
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
  assert.ok(m.players[0].buff.youyou > 0 && !m.mods(m.players[0]).noSwing, 'the handle remains available while the head is out');
  run(m, 2.5); assert.ok(ev(m, 'hit').some(e => e.p === 0 && e.skill === 'youyou')); same(m.score, [0, 1], 'yoyo recall still requires a manual followup');
  m = M('dingding', 'canglan', ['youyou', 'xuanpai']); m.phase = 'rally'; m.players[0].x = -2;
  incoming(m.shuttle, { x: 2.5, y: 6, vx: 0, vy: 0, crossedNet: false }); cast(m, 0, 'youyou', -1);
  let pulled = false; run(m, 2, () => { const e = m.entOf('yoyo', 0); if (!pulled && e && e.ph === 1) { m.players[0].skillCd = 0; pulled = cast(m, 0, 'youyou'); incoming(m.shuttle, { x: (e.x + m.players[0].x) / 2, y: e.y, vx: 0, vy: 0, crossedNet: true }); } });
  assert.ok(pulled && ev(m, 'hit').some(e => e.p === 0 && e.skill === 'youyou'), 'thrown behind, the head catches it on the way back');
  // 一次协防消耗一拍，保留落点提示。
  m = M('houzi','canglan',['haomao','jindou']);serve(m,0,'clear');cast(m,0,'haomao');
  m.players[0].x=-5;const mini=m.entOf('mini',0);mini.warm=0;
  incoming(m.shuttle,{x:mini.x,y:1.6,vx:-5,vy:0,crossedNet:true});m.events.length=0;
  assert.ok(m.skShuttle({x:mini.x+.1,y:1.6},null));
  assert.equal(mini.n,2);assert.equal(m.shuttle.lastHitter,0);assert.equal(m.pred.hidden,false);
  // 小猴会往对面丢香蕉皮：跑着踩上去会滑倒，慢慢走或跳过去没事
  m = M('houzi', 'canglan', ['haomao', 'jindou']); serve(m, 0, 'clear'); cast(m, 0, 'haomao'); m.entOf('mini', 0).warm = 0; m.entOf('mini', 0).throwT = 0; run(m, 0.05);
  const peel = m.entOf('peel', 0); assert.ok(peel && peel.x>peel.x0 && peel.toX>0, 'a banana peel travels toward the far court'); assert.ok(!m.entOf('mini', 0).t || m.entOf('mini', 0).t > 6);
  run(m, .72); assert.ok(Math.abs(peel.x-peel.toX)<1e-10); const ov = m.players[1]; ov.x = peel.x - 0.6; ov.vx = 0;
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

test('ribbon kit keeps the passive bow, spends it deliberately, and never controls the whole net', () => {
  const {YY,app}=loadGame(),{M,cast}=kit(YY);try{
    const m=M('ranran','canglan',['tangqiu','jiewang']),p=m.players[0];m.phase='rally';m.shuttle.live=false;p.x=-3;
    const x=p.x;assert.ok(cast(m,0,'tangqiu'));for(let i=0;i<40;i++)m.step(YY.C.DT);
    assert.ok(p.x>x+.8,'immediate forward footwork');assert.ok(!p.buff.tangqiu,'no sticky net');
    const energy=p.energy;assert.ok(cast(m,0,'jiewang'));assert.equal(p.energy,energy-YY.SKILLS.jiewang.cost);assert.equal(p.cnt.ribbon.field.guards,1);p.buff.silkReady=0;
    m.addEnt('bow',0,0,YY.C.NET_H,99);p.skillCd=0;assert.ok(cast(m,0,'jiewang'));assert.equal(m.entsOf('bow',0).length,0);assert.ok(p.buff.silkReady>0);assert.ok(!p.buff.jiewang);
    p.skillCd=0;assert.ok(cast(m,0,'jiewang'));assert.equal(p.cnt.ribbon.deep,true);
  }finally{app.destroy();}
});

test('court rules: fixed net, market equipment, teacher invisibility and tactical preparation', () => {
  const { YY, app } = loadGame(), { C, M, serve, run, cast, ev, incoming } = kit(YY);
  // 三角棱镜生效时，两边半场仍等长。
  let m = M('xiaohong', 'canglan', ['pingyi', 'fanshe']); serve(m, 0, 'clear'); assert.ok(cast(m, 0, 'pingyi', { x: 1, y: .3 }));
  assert.ok(m.entOf('geoPlane', 0)); assert.equal(m.halfOf(0), C.HALF); assert.equal(m.halfOf(1), C.HALF);
  // 果哥的三技能是局内经济：花钱买效果；计分保持每球一分。
  m = M('guoge','canglan',['qiquan','jiepan']); serve(m,0,'clear');
  const g=m.players[0]; assert.ok(cast(m,0,'qiquan')); assert.equal(g.market.coins,450); assert.ok(g.buff.gold>0);
  g.skillCd=0;assert.ok(cast(m,0,'jiepan'));assert.equal(g.market.coins,390);assert.equal(m.entsOf('packet',0).length,3);
  assert.equal(m.skPts(4,0,'winner'),1);
  // 老谋深算：本体隐身自由移动，幻象独立协防，不再自动改写三拍。
  m=M('zhu','canglan',['jiezou','tingyixia']);m.phase='rally';m.shuttle.live=false;const z=m.players[0];z.x=-3;
  assert.ok(cast(m,0,'jiezou'));const echo=m.entOf('teacherEcho',0);assert.equal(echo.t,6);assert.equal(YY.teacherAlpha(m,z,1),0);
  assert.equal(z.cnt.combo,undefined);assert.equal(m.skHitQ(z,.3,{}),.3);
  m.inputs[0].move=-1;run(m,.2);assert.ok(z.x<-3.1);assert.ok(Math.abs(echo.x+3)<.02);
  z.skillCd=0;assert.ok(cast(m,0,'tingyixia'));assert.equal(m.entOf('teacherPlan',0).n,2);assert.equal(m.shuttle.ctl,null);
  app.destroy();
});

test('movement and space skills: dive, cloud, tide, cone, spin and recall all have answers', () => {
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
  // 潮来：积水只在自己半场，不再推人
  m = M('canglan', 'lingfeng'); serve(m, 0, 'clear'); const o = m.players[1], ox = o.x;
  assert.ok(cast(m, 0, 'chaolai')); const pool = m.entOf('pool', 0); assert.ok(pool && m.players[0].side * pool.x > 0 && pool.t === 8);
  run(m, 1, () => { m.inputs[1].move = 0; }); assert.ok(Math.abs(o.x - ox) < 0.3, 'the pool never moves the opponent');
  // 标志桶：地上跑不过去，起跳越过
  m = M('zhu', 'canglan',['jiezou','biaozhi']); serve(m, 0, 'clear'); const z = m.players[1]; z.x = 4; z.cnt.px = 4; cast(m, 0, 'biaozhi');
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
  cast(m, 0, 'xuanpai', 1); const e0 = jx.energy; run(m, YY.SKILLS.xuanpai.dur + .05); assert.ok(jx.cnt.recall);
  run(m, 0.3, () => { m.inputs[0].move = -1; });
  assert.equal(jx.energy, e0 + 6); assert.ok(!(jx.buff.shoushi > 0), 'the recovery is cut short');
  assert.equal(ev(m, 'skillProc').filter(e => e.id === 'jixie').length, 1);
  m = M('dingding', 'canglan', ['xuanpai', 'shensuo']); m.phase = 'rally'; cast(m, 0, 'xuanpai', 1); const e1 = m.players[0].energy;
  run(m, 1, () => { m.inputs[0].move = 1; }); assert.equal(m.players[0].energy, e1, 'moving the same way gives nothing');
  app.destroy();
});

test('passives: zhu rewards alternating manual long and short returns after crossing the net',()=>{
  const {YY,app}=loadGame(),{M}=kit(YY),m=M('zhu','canglan'),p=m.players[0];m.phase='rally';
  for(const type of ['clear','drop','clear']){
    Object.assign(m.shuttle,{live:true,held:false,lastHitter:1,crossedNet:true,selfToss:-1,netHit:false});
    m.afterHit(p,{type},.8,{});m.shuttle.crossedNet=true;m.teacherCommit();
  }
  assert.equal(p.cnt.teacher.layers,2);assert.ok(m.events.some(e=>e.id==='kandong'&&e.label.includes('布局已成')));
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
  same(room.players.map(p => p.kit), [['dangteng', 'haomao'], ['jiezou', 'tingyixia']]);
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

test('empty slots survive cloud saves, authoritative rooms and start packets with the passive intact',()=>{
  const h=loadGame(),Y=h.YY;
  try{
    for(const kit of [[null,'haomao'],['haomao',null],[null,null]]){
      Y.Profile.setKit('houzi',kit);
      const data=h.app.account.capture();data.settings.quick={opp:'houzi',level:'normal',kit};
      const cleaned=Y.CloudSave.clean(data);
      same(cleaned.profile.kits.houzi,kit);same(cleaned.settings.quick.kit,kit);
      for(const courtMode of ['2d','3d']){
        const r=new Rooms({clock:()=>0}),socks=[0,1].map(()=>({readyState:1,sent:[],send(raw){this.sent.push(JSON.parse(raw));},close(){}}));
        r.message(socks[0],{t:'create',roomProtocol:2,courtVersion:2,courtMode,char:'houzi',kit});
        const room=socks[0].slot.room;
        r.message(socks[1],{t:'join',roomProtocol:2,courtVersion:2,room:room.code,char:'lingfeng'});
        for(const ws of socks)r.message(ws,{t:'ready',revision:room.revision,ready:true});
        r.start(room);
        same(socks[1].sent.find(m=>m.t==='start').kits[0],kit);
        const m=room.match,p=m.players[0];
        same(p.kit.act,kit);assert.equal(p.passive,'liansha');m.phase='rally';p.energy=100;
        kit.forEach((id,slot)=>{if(!id)assert.equal(!!m.canUse(p,slot),false);});
      }
    }
  }finally{h.app.destroy();}
});

test('mini-game shows two skill keys with costs, and the team screen switches the carried pair', () => {
  const h = loadGame(), { app, YY } = h;
  YY.Profile.unlock('char', 'laochen'); YY.Profile.choose('char', 'laochen');
  app.settings.skills = true; app.startAI('normal');
  const keys = app.ui.controls.filter(b => b.action === 'skill' || b.action === 'skill2');
  same(keys.map(b => [b.action, b.label, b.cost]), [['skill', YY.SKILLS.yati.short, YY.SKILLS.yati.cost], ['skill2', YY.SKILLS.yueqiu.short, YY.SKILLS.yueqiu.cost]]);
  app.match.players[0].energy = YY.SKILLS.yueqiu.cost; app.match.phase = 'rally';
  app.ctrlFor[0].push('skill2'); app.tick(YY.C.DT);
  assert.ok(app.match.entOf('appoint', 0), 'second key casts the second carried skill');
  h.frames(3); // 对局画面（含两枚技能键、能量环与预约投影）能正常绘制
  app.quit(); app.teamBack = 'menu'; app.gearTab = 'skills'; app.show('team'); h.frames(2);
  const btn = app.ui.buttons.find(b => b.id === 'kit-info-shuangji');
  assert.ok(btn, 'gallery offers every active as a skill seal'); h.click('kit-info-shuangji'); h.click('kit-slot-1'); h.click('pick-shuangji'); h.click('kit-ok');
  same(YY.Profile.kit('laochen'), ['yati', 'shuangji']);
  h.app.destroy();
});

test('quick and same-screen lineups replace the tapped slot and preserve a two-skill draft', () => {
  const h = loadGame(), { app, YY } = h;
  YY.Profile.unlock('char', 'laochen'); YY.Profile.choose('char', 'laochen');
  app.settings.skills = true; app.show('ai'); h.frames(1);
  h.click('loadout');
  assert.ok(app.ui.picker, 'picker opens from the quick-match row');
  for (const k of ['yati', 'yueqiu', 'shuangji']) assert.ok(app.ui.buttons.some(b => b.id === 'pick-' + k), 'all three actives are selectable');
  assert.ok(!app.ui.buttons.some(b => b.id === 'ai-start'), 'picker is modal: page buttons underneath are disabled');
  const shown = h.texts ? h.texts.join('\n') : '';
  if (shown) assert.match(shown, /被动/);
  h.click('pick-yati'); same(app.ui.picker.sel, ['yati','yueqiu']);
  h.click('kit-slot-0');same(app.ui.picker.sel,[null,'yueqiu']);
  h.click('pick-shuangji'); same(app.ui.picker.sel, ['shuangji','yueqiu']);
  h.click('kit-slot-1');h.click('pick-yati');same(app.ui.picker.sel,['shuangji','yati']);
  h.click('kit-ok');assert.equal(app.ui.picker,null);same(YY.Profile.kit('laochen'),['shuangji','yati']);
  h.click('loadout-1');assert.equal(app.ui.picker.slot,1);
  h.click('kit-slot-0');same(app.ui.picker.sel,[null,'yati']);h.click('kit-close');
  same(YY.Profile.kit('laochen'),['shuangji','yati']);
  // 同屏：每位玩家各自打开面板
  app.show('duo'); h.frames(1);
  const id = app.duoChars().pick[1];
  h.click('duo-kit-1'); assert.equal(app.ui.picker.char, id);
  const acts = YY.char(id).acts;
  h.click('kit-slot-1');h.click('pick-' + acts[2]);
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
  a.click('room-kit'); a.click('kit-slot-0');a.click('pick-haomao'); a.click('kit-ok');
  same(wa.slot.room.players[0].kit, ['haomao', 'dangteng']);
  assert.equal(a.app.roomState.players[0].ready, false, 'changing skills un-readies');
  b.click('room-peek');
  const pk = b.app.ui.picker; assert.ok(pk.readOnly); assert.equal(pk.char, 'houzi');
  same(pk.sel, ['haomao', 'dangteng']);
  assert.ok(!b.app.ui.buttons.some(btn => btn.id.startsWith('pick-') && !btn.id.startsWith('pick-info-')), 'friend\'s skills cannot be changed');
  assert.ok(b.app.ui.buttons.some(btn => btn.id === 'pick-info-liansha'), 'but their details can be read');
  b.click('kit-ok'); assert.equal(b.app.ui.picker, null);
  a.app.destroy(); b.app.destroy();
});

test('long skill descriptions fit scrollable details; gallery popovers and full lessons isolate underlying controls', () => {
  const h = loadGame(), { app, YY } = h, ui = app.ui;
  assert.equal(ui.fitWrap('短说明', 0, 0, 400, 100), true);
  assert.equal(ui.fitRich('短说明{关键}', 0, 0, 400, 100), true);
  assert.equal(ui.fitRich('很长的说明'.repeat(30), 0, 0, 100, 40), false, 'overflow is reported');
  YY.Profile.unlock('char', 'ruibao'); YY.Profile.choose('char', 'ruibao');
  app.teamBack = 'menu'; app.gearTab = 'skills'; app.show('team'); h.frames(1); ui.draw();
  assert.ok(ui.buttons.find(b => b.id === 'kit-info-diban'), 'every skill row offers a detail button');
  h.click('kit-info-diban'); h.click('pick-info-diban'); assert.equal(ui.info.id, 'diban'); h.frames(1);
  assert.ok(ui.buttons.some(b => b.id === 'skill-info-close'));
  assert.ok(ui.picker);assert.ok(!ui.buttons.some(b => b.id === 'char-use'||b.id === 'kit-info-diban'), 'the gallery underneath is not clickable');
  h.click('skill-info-close'); assert.equal(ui.info, null); h.click('kit-close');
  h.frames(1); assert.ok(ui.buttons.some(b => b.id === 'passive-info')); h.click('passive-info'); assert.equal(ui.info.id, 'zheteng'); ui.info = null;
  app.show('ai'); h.frames(1);
  ui.openKitPicker({ char: 'ruibao', kit: ['diban', 'huiguo'] }); ui.draw();
  h.click('pick-info-diban'); assert.equal(ui.info.id, 'diban'); ui.draw();
  assert.ok(!ui.buttons.some(b => b.id === 'pick-huiguo'), 'detail page sits above the skill cards');
  h.click('skill-info-close'); assert.equal(ui.info, null);
  same(ui.picker.sel, ['diban', 'huiguo'], 'reading details does not change the selection');
  ui.draw(); h.click('pick-info-zheteng'); assert.equal(ui.info.id, 'zheteng', 'the passive has a detail page too');
  app.destroy();
});

test('guoge detail page previews every wealth tier with the real in-match outfit, including jail', () => {
  const h = loadGame(), { app, YY } = h, ui = app.ui;
  const tiers = ui.marketTiers();
  assert.equal(tiers.length, YY.MARKET_TIERS.length + 1);
  assert.ok(tiers[0].coins <= 0 && ui.marketLook(tiers[0].coins).prison, 'first card is the jail outfit');
  tiers.slice(1).forEach((t, i) => { assert.equal(ui.marketLook(t.coins).marketTier, i); assert.ok(t.perk && t.range); });
  app.show('ai'); h.frames(1); ui.openSkillInfo('jihui');
  h.click('skill-tab-performance');
  for(const [i,tier] of tiers.entries()){
    h.click('market-form-'+i);
    h.texts.length=0;ui.draw();
    assert.ok(h.texts.join('').includes(tier.perk),'full effect for '+tier.name);
    const r=ui.regions.find(q=>q.id==='market-form-detail');
    ui.scroll[r.id]=r.max;h.texts.length=0;ui.draw();
    assert.ok(h.texts.join('').includes('超过60金才降档'),'upgrade rules can be read below the stats');
  }
  app.destroy();
});

test('online snapshot carries market, gust, streak, combo, cloud and hidden guess', () => {
  const { YY, app } = loadGame(), { M, serve, run, cast } = kit(YY);
  const m = M('guoge', 'laochen', ['qiquan', 'jiepan']); serve(m, 0, 'clear');
  assert.ok(cast(m, 0, 'qiquan', 1)); m.players[0].skillCd = 0; assert.ok(cast(m, 0, 'jiepan'));
  m.marketGain(m.players[0],1000); m.players[0].market.bet = { stake: 100, odds: 2 }; m.shuttle.gold = { o: 0 }; m.shuttle.gust = { o: 0 }; m.players[0].cnt.streak = 2; m.players[1].cnt.guess = { front: 1 };
  m.players[1].cnt.combo = 2; m.players[0].cnt.cloud = { tx: 0, ty: 0, t: 1 };
  run(m, 0.02);
  const k = JSON.parse(JSON.stringify(YY.skPack(m))), v = { time: 10, shuttle: {}, players: [{}, {}] };
  YY.skUnpack(v, null, k, 1);
  assert.equal(v.players[0].market.coins,m.players[0].market.coins);
  same(v.players[0].market.bet, { stake: 100, odds: 2 }); same(v.shuttle.gold, { o: 0 }); same(v.shuttle.gust, { o: 0 });
  assert.equal(v.players[0].cnt.streak, 2); same(v.players[1].cnt.guess, { front: 1 });
  assert.equal(v.players[1].cnt.combo, 2); assert.ok(v.players[0].cnt.cloud);
  app.destroy();
});

test('card descriptions stay readable, every skill has a full detail page, and marks are balanced', () => {
  const { YY, app } = loadGame();
  same(YY.richText('按[前进]{冲出去}，<会摔>。'), [{ t: '按', k: null }, { t: '前进', k: 'op' }, { t: '冲出去', k: 'key' }, { t: '，', k: null }, { t: '会摔', k: 'risk' }, { t: '。', k: null }]);
  assert.equal(YY.plainText('按[前进]{冲出去}，<会摔>。'), '按前进冲出去，会摔。');
  for (const id of new Set(YY.CHARS.flatMap(c=>[c.passive,...c.acts]))) {
    const sk=YY.SKILLS[id], plain = YY.plainText(sk.desc);
    assert.ok(plain.length <= 70, id + ' card description stays readable: ' + plain.length);
    assert.equal(sk.detail || '', '', id + ' avoids redundant strategy prose');
    assert.ok(!/破解：|对手应对：/.test(sk.desc), id + ' describes only its effects');
    assert.ok(!/[{}\[\]<>]/.test(plain), id + ' marks are balanced');
    assert.ok(YY.richText(sk.desc).some(x => x.k === 'key'), id + ' highlights its key effect');
  }
  app.destroy();
});

test('a saved empty or one-skill lineup reopens unchanged and exposes exactly those match keys',t=>{
  for(const mode of ['2d','3d']){
    for(const remaining of [0,1,2]){
      const storage=new Map(),h=loadGame({storage}),a=h.app,char=a.myChar();
      t.after(()=>a.destroy());
      a.settings.skills=true;a.show('ai');h.click('loadout');
      const before=[...a.ui.picker.sel],want=before.map((id,i)=>i===remaining?id:null);
      for(let i=0;i<2;i++)if(i!==remaining)h.click('kit-slot-'+i);
      for(const id of want.filter(Boolean))h.click('pick-'+id);
      same(a.ui.picker.sel,want);h.click('kit-ok');
      const again=loadGame({storage}),next=again.app;t.after(()=>next.destroy());
      next.settings.courtMode=mode;next.settings.skills=true;next.show('ai');again.click('loadout');
      same(next.ui.picker.sel,want);again.click('kit-close');again.click('ai-start');
      same(next.match.players[0].kit.act,want);assert.equal(next.match.players[0].passive,again.YY.char(char).passive);
      same(next.ui.controls.filter(b=>['skill','skill2'].includes(b.action)).map(b=>b.skillId),want.filter(Boolean));
      const energy=[],draw=next.R.drawEnergy;
      next.R.drawEnergy=function(ctx,player,x,y,r,id){
        if(player.idx===0)energy.push(id);
        return draw.call(this,ctx,player,x,y,r,id);
      };
      next.R.drawScoreboard(next.R.ctx,next.match);
      same(energy,want.filter(Boolean));
    }
  }
});
