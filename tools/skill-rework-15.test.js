'use strict';
// 1.5 技能调整：星星月亮切线甩出、小红反射板弹射线路、凌风按移动方向释放、果哥囚服
const test = require('node:test'), assert = require('node:assert/strict');
const { YY } = require('../server/rooms');
const { loadGame } = require('./wechat-test-harness');
const C = YY.C;
function match(id, acts, i = 0) {
  const kits = [YY.skillSet('lingfeng'), YY.skillSet('lingfeng')]; kits[i] = { passive: YY.char(id).passive, act: acts || YY.char(id).acts.slice(0, 2) };
  const m = new YY.Match({ skills: kits }); m.phase = 'rally'; m.players.forEach(p => { p.energy = 100; p.x = p.side * 3; }); return m;
}
const cast = (m, i, id, aim) => { const p = m.players[i]; p.skillCd = 0; return m.useSkill(p, p.kit.act.indexOf(id), { aim }); };
const log = (m) => { const out = []; m.emit = e => out.push(e); return out; };
const orbit = (m, extra) => { const s = m.shuttle, p = m.players[0]; Object.assign(s, { x: p.x + p.dir * 1.2, y: 2.2, vx: 0, vy: 0, live: true, held: false, netHit: false, crossedNet: true, lastHitter: 1, ctl: { k: 'orbit', o: 0, cx: p.x + p.dir * 1.2, cy: 1.6, r: .6, a: Math.PI / 2, w: 5.5, t: YY.moonRules.hold, spun: 0, ...extra } }); m.addEnt('moon', 0, s.ctl.cx, s.ctl.cy, 3, { used: 1 }); };

test('moon: the second press preserves the tangent and charge raises release speed by up to 24%',()=>{
  const speeds=[];
  for(const [spun,a,w] of [[0,0,1],[Math.PI*2,Math.PI/2,-1],[Math.PI*5,Math.PI,1]]){
    const m=match('xingxing',['yueliang','xingmen']);orbit(m,{spun,a,w});
    const s=m.shuttle,{x,y}=s;
    assert.ok(cast(m,0,'yueliang',{x:-1,y:0}));
    const speed=Math.hypot(s.vx,s.vy);
    assert.ok(Math.abs(s.vx/speed+Math.sin(a)*w)<1e-9);
    assert.ok(Math.abs(s.vy/speed-Math.cos(a)*w)<1e-9);
    assert.deepEqual([s.x,s.y],[x,y]);
    assert.equal(s.ctl,null);assert.equal(s.lastHitter,0);assert.ok(!m.entOf('moon',0));
    assert.equal(s.selfToss,0);assert.equal(s.tossSkill,'yueliang');
    speeds.push(speed);
  }
  assert.ok(speeds[0]<speeds[1]&&speeds[1]<speeds[2]);
  assert.ok(Math.abs(speeds[2]/speeds[0]-1-YY.moonRules.maxBoost)<1e-9);
  const m=match('xingxing',['yueliang','xingmen']);orbit(m,{w:3.8});
  const w0=Math.abs(m.shuttle.ctl.w);
  for(let i=0;i<60;i++)m.skControl(C.DT);
  assert.ok(Math.abs(m.shuttle.ctl.w)>w0);assert.ok(m.shuttle.ctl.spun>1.8);
});

test('moon: Xingxing can swing directly at the trapped ball and the cleared shuttle can be followed once',()=>{
  const m=match('xingxing',['yueliang','xingmen']),p=m.players[0];orbit(m);
  const s=m.shuttle,ev=log(m);p.x=s.ctl.cx-p.dir*.6;p.y=0;p.onGround=true;s.ctl.cy=C.SHOULDER;s.ctl.r=.45;s.ctl.w=2;
  m.handlePress(p,{btn:'clear'});for(let i=0;i<60&&s.ctl;i++)m.step(C.DT);
  assert.ok(ev.some(e=>e.type==='hit'&&e.p===0&&!e.device),'hit the ball out of the moon');
  assert.equal(s.ctl,null);assert.ok(!m.entOf('moon',0));
  orbit(m,{a:-Math.PI/2,w:4});cast(m,0,'yueliang');
  assert.equal(s.selfToss,0);
  s.x=.4;s.crossedNet=true;m.skShuttle({...s});
  assert.equal(s.selfToss,-1);assert.equal(s.tossSkill,null);
});

test('Xiaohong reflector can be prepared separately from the next-shot line',()=>{
 const m=match('xiaohong',['fanshe','zipao']),p=m.players[0];m.shuttle.live=false;const x=p.x;
 assert.ok(cast(m,0,'fanshe'));assert.equal(m.geometryNodes(p).length,1);assert.equal(m.geometryNodes(p)[0].guard,1);assert.equal(p.x,x);
 assert.ok(cast(m,0,'zipao'));assert.ok(m.entOf('geoLineReady',0));assert.equal(m.shuttle.live,false);
});

test('lingfeng: dive follows movement and wind step permits an independently triggered air jump', () => {
  assert.ok(!YY.SKILLS.yuyue.aim && !YY.SKILLS.tafeng.aim && YY.SKILLS.yuyue.moveAim && !YY.SKILLS.tafeng.moveAim);
  for (const [move, want] of [[1, 'dir'], [-1, 'side']]) {
    const m = match('lingfeng', ['yuyue', 'tafeng']), p = m.players[0]; m.inputs[0].move = move;
    assert.ok(cast(m, 0, 'yuyue', { x: -move, y: 0 })); assert.equal(p.cnt.diveW, p[want]); assert.ok(m.entOf('whirl', 0)?.big);
  }
  const m = match('lingfeng', ['yuyue', 'tafeng']), p = m.players[0]; p.onGround = false; p.y = 1.2; m.inputs[0].move = -1;
  assert.ok(cast(m, 0, 'tafeng')); assert.equal(p.drive??0,0); assert.ok(m.entOf('whirl', 0));
  const n = match('lingfeng', ['yuyue', 'tafeng']), q = n.players[0]; q.onGround = false; q.y = 1.2; n.inputs[0].move = 0;
  assert.ok(cast(n, 0, 'tafeng')); assert.equal(q.drive ?? null, null, 'no direction: straight up'); n.handlePress(q,{btn:'jump'});assert.ok(q.vy>0);
});

test('guoge in debt wears the prison outfit with cuffs and leg chain; renders without errors; leaving debt restores gear', t => {
  const h = loadGame(); t.after(() => h.app.destroy()); const { app, YY: Y } = h;
  Y.Profile.unlock('char', 'guoge'); Y.Profile.choose('char', 'guoge'); app.startAI('easy'); h.frames(2);
  const m = app.match, p = m.players[0]; m.marketGain(p, -700);
  const look = app.R.lookOf(m, 0); assert.ok(look.prison); assert.equal(look.marketTier, undefined);
  let cuffs = 0, legs = 0; const A = Y.MarketArt, c0 = A.prisonCuffs, l0 = A.prisonLegs;
  A.prisonCuffs = (...a) => { cuffs++; return c0(...a); }; A.prisonLegs = (...a) => { legs++; return l0(...a); };
  h.frames(3); A.prisonCuffs = c0; A.prisonLegs = l0;
  assert.ok(cuffs > 0 && legs > 0, 'cuffs and chain drawn');
  m.marketGain(p, 1500); assert.ok(!app.R.lookOf(m, 0).prison); assert.equal(app.R.lookOf(m, 0).marketTier, Y.marketTier(p.market.coins));
});

test('the old stock index panel is gone from the match screen', t => {
  const h = loadGame(); t.after(() => h.app.destroy()); const { app, YY: Y } = h;
  Y.Profile.unlock('char', 'guoge'); Y.Profile.choose('char', 'guoge'); app.startAI('easy'); h.frames(2);
  const texts = []; const ft = app.R.ctx.fillText; app.R.ctx.fillText = function (s, ...a) { texts.push(String(s)); return ft.call(this, s, ...a); };
  app.match.phase = 'rally'; h.frames(3); app.R.ctx.fillText = ft;
  assert.ok(!texts.some(s => s.includes('球馆指数')), 'no market index');
  assert.ok(texts.some(s => s === '标准装备'), 'wallet tag shows the tier');
});
