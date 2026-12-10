'use strict';
// 体力系统重做、技术动作风格、摇杆操作与噩梦难度的回归测试
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path');
const { loadGame } = require('./wechat-test-harness');
globalThis.window = globalThis;
for (const f of ['core', 'roster', 'match', 'ai', 'char']) require(path.join(__dirname, '../js', f + '.js'));
const YY = globalThis.YY, C = YY.C;

function rally() {
  const m = new YY.Match(); m.phase = 'rally';
  const s = m.shuttle; s.live = true; s.held = false; s.x = 3; s.y = 4; s.vx = 0; s.vy = 0;
  return { m, p: m.players[0] };
}
const run = (m, p, move, seconds) => { m.inputs[p.idx].move = move; for (let t = 0; t < seconds; t += C.DT) m.updatePlayer(p, C.DT); };

test('stamina carries over between points and only partially recovers', () => {
  const m = new YY.Match({});
  for (const p of m.players) p.stamina = 20;
  m.resetPoint(false);
  for (const p of m.players) assert.equal(p.stamina, 20 + C.STAM_POINT);
  const prac = new YY.Match({ practice: true }); prac.players[0].stamina = 5; prac.resetPoint(false);
  assert.equal(prac.players[0].stamina, C.STAM_MAX, 'drills still start fresh');
});

test('sprinting and sharp direction changes cost stamina; standing still recovers it', () => {
  const { m, p } = rally();
  p.x = -7; run(m, p, 1, 1.0);
  const afterRun = p.stamina; assert.ok(afterRun < C.STAM_MAX - 2, 'sprinting drains and does not regenerate');
  let turns = 0; m.emit = e => { if (e.type === 'turn') turns++; };
  run(m, p, -1, 0.5); assert.equal(turns, 1, 'full-speed reversal is one shuttle-run cost');
  assert.ok(afterRun - p.stamina > C.STAM_TURN * 0.5);
  const low = p.stamina; run(m, p, 0, 2.5);
  assert.ok(p.stamina >= Math.min(C.STAM_MAX, low + C.STAM_REST), 'holding position lets the player breathe');
  const jog = rally(); jog.p.x = -3; run(jog.m, jog.p, 0.25, 1); assert.equal(Math.round(jog.p.stamina), C.STAM_MAX, 'light footwork is free');
});

test('fatigue continuously slows movement, acceleration, jump and swing recovery and weakens power shots', () => {
  const { m, p } = rally();
  const fresh = { v: m.maxSpeed(p), j: m.jumpVelocity(p) };
  m.beginSwing(p, 'clear'); const durFresh = p.swing.dur; p.swing = null;
  p.stamina = C.STAM_FRESH; assert.equal(m.maxSpeed(p), fresh.v, 'no penalty while fresh');
  p.stamina = 0;
  assert.ok(m.maxSpeed(p) < fresh.v * 0.75 && m.maxSpeed(p) > fresh.v * 0.7);
  assert.equal(m.jumpVelocity(p), C.JUMP_V_LOW);
  m.beginSwing(p, 'clear'); assert.ok(p.swing.dur > durFresh * 1.25, 'tired swing recovers slower');
  // Same contact, same quality: a tired clear lands shorter and a tired smash is slower.
  const shot = (stamina, btn, air) => {
    const r = rally(); r.p.stamina = stamina; r.p.x = -5.2; r.p.onGround = !air; r.p.y = air ? 0.6 : 0;
    Object.assign(r.m.shuttle, { x: -4.9, y: air ? 3.1 : 2.4 });
    const prev = Math.random; Math.random = () => 0.5;
    try { return r.m.resolveShot(r.p, btn, 1, false); } finally { Math.random = prev; }
  };
  const land = s => YY.simulate(-4.9, 2.4, s.vx, s.vy, 6).landX;
  assert.ok(land(shot(100, 'clear')) - land(shot(0, 'clear')) > 0.6, 'tired clears fall short');
  const sp = (s) => Math.hypot(s.vx, s.vy);
  assert.ok(sp(shot(0, 'smash', true)) < sp(shot(100, 'smash', true)) * 0.9, 'tired smashes are slower');
});

test('training free-stamina mode and skills that waive costs are not penalised', () => {
  const { m, p } = rally(); p.stamina = 0;
  m.mods = () => Object.assign({}, YY.Match.prototype.mods.call(m, p), { free: 1 });
  assert.equal(m.vigor(p), 1);
});

test('each stroke has its own animation and online snapshots carry it', () => {
  for (const style of ['clear', 'drop', 'slice', 'drive', 'net', 'tumble', 'lift', 'block', 'kill', 'push', 'halfsmash'])
    assert.ok(YY.SWING_STYLES.includes(style), style);
  const { m, p } = rally(); p.x = -1.2; Object.assign(m.shuttle, { x: -0.6, y: 1.0 });
  m.beginSwing(p, 'drop'); assert.ok(['net', 'tumble'].includes(p.swing.style), 'drop near the net is a net stroke');
  const lunge = YY.charPose(Object.assign({}, p, { swing: Object.assign({}, p.swing, { t: 0.15 }) }), 0, {});
  const stand = YY.charPose(Object.assign({}, p, { swing: null }), 0, {});
  assert.ok(lunge.F1[0] - lunge.F2[0] > stand.F1[0] - stand.F2[0] + 0.25, 'net strokes lunge forward');
  for (const st of YY.SWING_STYLES) {
    const q = Object.assign({}, p, { swing: { t: 0.3, dur: 0.3, kind: 'over', style: st } });
    assert.ok(Math.abs(YY.swingAngle(q, 0) - 45) < 1e-9, st + ' returns to the ready position');
  }
});

test('nightmare is a selectable level above hard with a full tactical brain', () => {
  const L = YY.AI_LEVELS;
  assert.ok(L.nightmare && L.nightmare.brain === 1);
  for (const k of ['react', 'err', 'timing']) assert.ok(L.nightmare[k] < L.hard[k], k);
  const { m } = rally(); const ai = new YY.AI(m, 1, 'nightmare', 'lingfeng');
  const opp = m.players[0];
  for (const [oppX, vx, band, y] of [[-1.5, 0, 'over', 2.2], [-5.5, 0, 'over', 2.2], [-3, 3, 'low', 1], [-3, -3, 'over', 2.0], [-3, 0, 'smash', 3]]) {
    opp.x = oppX; opp.vx = vx; m.players[1].onGround = band !== 'smash';
    const btn = ai.decideShot({ band, y, x: 3 });
    assert.ok(['clear', 'drop', 'smash'].includes(btn), btn);
  }
  opp.x = -1.5; opp.vx = 3 * opp.dir; // running to the net → hit behind them
  assert.equal(ai.brainShot({ band: 'over', y: 2.1, x: 4 }), 'clear');
  opp.x = -5; opp.vx = -3 * opp.dir; // backing off → drop short
  assert.equal(ai.brainShot({ band: 'over', y: 2.1, x: 4 }), 'drop');
});

test('a rival commits to a rally plan, serves to different depths and packs legal complementary skills',()=>{
  const h=loadGame(),Y=h.YY;try{
    let seed=3182;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    require('node:vm').runInContext('Math.random = seeded',Object.assign(h.context,{seeded:random}));
    const m=Y.createMatch({courtMode:'3d',serveMeterFor:[0,1]}),ai=Y.createAI(m,1,'nightmare','xingxing');
    const plans=new Set(),serves=new Set(),lanes=new Set(),kits=new Set();
    for(let n=0;n<100;n++){
      m.score=[n,0];ai.planPoint();plans.add(ai.tactic);serves.add(ai.chooseServe());
      const plan=ai.tactic;ai.planPoint();assert.equal(ai.tactic,plan);
      ai.chooseLane('smash');lanes.add(ai.lastLane);
      const pair=Y.rivalKit('xingxing','nightmare',random);kits.add([...pair].sort().join('/'));
      assert.equal(new Set(pair).size,2);assert.ok(pair.every(id=>Y.char('xingxing').acts.includes(id)));
    }
    assert.equal(plans.size,3);assert.equal(serves.size,3);assert.equal(lanes.size,4);assert.equal(kits.size,3);
    const setup=Y.rivalKit('xingxing','nightmare',()=>.1);assert.deepEqual([...setup],['yueliang','xingmen']);
  }finally{h.app.destroy();}
});

test('quick match offers nightmare and persists it', () => {
  const h = loadGame(); h.click('battle'); h.click('ai'); h.click('level-nightmare'); h.click('ai-start');
  assert.equal(h.app.level, 'nightmare');
  assert.match(h.app.match.names[1], /噩梦/);
  h.app.destroy();
});

test('joystick mode: analog speed, dead zone, floating origin, follow-through reversal, and pad mode untouched', () => {
  assert.equal(require('../minigame/src/input').Input.stickValue(0.1), 0);
  const storage = new Map();
  const h = loadGame({ storage }); const { app } = h;
  app.setMoveCtrl('stick');
  h.click('battle'); h.click('ai'); h.click('level-normal'); h.click('ai-start');
  const m = app.match; m.server = 1; m.resetPoint(); m.phase = 'idle'; m.shuttle.held = false;
  const c = app.ctrlFor[0], st = app.ui.controls.find(b => b.stick);
  assert.ok(st && !app.ui.controls.some(b => b.dir), 'stick replaces the arrow pad');
  const x0 = st.zone.x + st.zone.w * 0.6, y0 = st.zone.y + st.zone.h * 0.6;
  h.touch('Start', [[1, x0, y0]]); assert.equal(c.move(), 0, 'touch-down is neutral wherever it lands');
  h.touch('Move', [[1, x0 + st.r * 0.05, y0]]); assert.equal(c.move(), 0, 'dead zone');
  h.touch('Move', [[1, x0 + st.r * 0.45, y0]]); const half = c.move();
  assert.ok(half > 0.3 && half < 0.6, 'half push is half speed ' + half);
  h.touch('Move', [[1, x0 + st.r * 3, y0]]); assert.equal(c.move(), 1);
  h.touch('Move', [[1, x0 + st.r * 3 - st.r * 1.2, y0]]); assert.ok(c.move() < 0, 'reversing after over-pushing turns immediately');
  h.touch('End', [[1, x0, y0]]); assert.equal(c.move(), 0);
  const jump = app.ui.controls.find(b => b.id === 'jump');
  h.touch('Start', [[2, x0, y0], [3, jump.x, jump.y]]); assert.deepEqual([...c.drain()], ['jump'], 'stick and actions work together');
  h.touch('End', [[2, x0, y0], [3, jump.x, jump.y]]);
  assert.equal(JSON.parse(storage.get('yuyue.settings') || '{}').moveCtrl ?? app.settings.moveCtrl, 'stick');
  app.setMoveCtrl('pad'); assert.ok(app.ui.controls.some(b => b.dir) && !app.ui.controls.some(b => b.stick));
  app.destroy();
});

test('joystick can be dragged in the control editor and both layouts fit on common phones', () => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
    const h = loadGame({ width, height, safe: true }); const { app } = h;
    app.setMoveCtrl('stick'); app.ui.openControlEditor('settings'); h.frames(1);
    for (const mode of ['solo', 'duo']) {
      app.ui.editor.mode = mode; app.ui.refreshControlEditor();
      assert.equal(app.ui.editor.conflicts.size, 0); assert.ok(!app.ui.editor.adapted, `${width} ${mode} default fits`);
      assert.ok(app.ui.editor.groups.some(g => g.buttons[0].stick));
    }
    app.show('settings'); h.frames(1);
    for (const b of app.ui.buttons) assert.ok(b.y + b.h <= app.ui.H + 1, `${width} settings: ${b.id} fits`);
    app.destroy();
  }
});

test('every roster skill has a tactical role and both AIs target the lane outside visible puppet coverage',()=>{
  const Y=require('./shared-game');
  for(const c of Y.CHARS)for(const id of [c.passive,...c.acts])assert.ok(Y.aiSkillRoles[id],c.id+'/'+id);
  for(const mode of ['2d','3d'])for(const seat of [0,1]){
    const m=Y.createMatch({courtMode:mode,skills:[Y.skillSet('linyu'),Y.skillSet('linyu')]});
    const p=m.players[seat],o=m.players[1-seat],ai=Y.createAI(m,seat,'nightmare','linyu');
    m.phase='rally';p.z=o.z=0;o.x=o.side*3.2;
    assert.equal(ai.counterTarget(),null);
    const d=m.addEnt('paperPuppet',o.idx,o.side*1.22,0,14,{n:2,z:.8,sid:'jiaoyan'});
    const first=ai.counterTarget();assert.ok(first.deep);
    d.x=o.side*5.72;m.time+=Y.C.DT;assert.ok(!ai.counterTarget().deep);
    m.shuttle.hide=true;assert.equal(ai.counterTarget(),null);m.shuttle.hide=false;d.n=0;m.time+=Y.C.DT;assert.equal(ai.counterTarget(),null);
    ai.observeSkill({type:'skill',id:'qiquan',p:o.idx});assert.equal(ai.visibleTell(),null);
    m.time+=.6;assert.equal(ai.visibleTell(),'attack');assert.ok(ai.counterTarget());
    m.score[seat]++;assert.equal(ai.visibleTell(),null);
  }
});
