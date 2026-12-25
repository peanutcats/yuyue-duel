'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('./shared-game');

const balances = m => m.players.map(p => p.energy);
const tick = (m, n) => { for (let i = 0; i < n; i++) m.step(Y.C.DT); };

function incoming(m, p, extra = {}) {
  m.phase = 'rally';
  Object.assign(m.shuttle, {
    x: p.side * 3, y: 2.3, z: 0, vx: p.dir * 6, vy: 2, vz: 0, lastHitter: 1 - p.idx,
    live: true, held: false, netHit: false, crossedNet: true, selfToss: -1, ...extra,
  });
}

function score(m, winner) {
  const p = m.players[winner];
  Object.assign(m.shuttle, { lastHitter: winner, netHit: false, z: 0 });
  m.scorePoint(p.dir * 4);
}

test('all standard formats start at ten and award three for a win and five for a loss', () => {
  for (const courtMode of ['2d', '3d']) for (const target of [7, 15, 21]) {
    const m = Y.createMatch({ courtMode, ...Y.matchFormat(target), skills: ['tafeng', 'chaolai'] });
    assert.deepEqual(balances(m), [10, 10]);
    for (let i = 0; i < 5; i++) {
      score(m, 0);
      m.resetPoint(false);
    }
    assert.deepEqual(m.score, [5, 0]);
    assert.deepEqual(balances(m), [25, 35]);
    assert.ok(m.players[1].energy < 2 * Y.SKILLS.haomao.cost);
  }
});

test('the 10-energy wager can be activated before the first serve with the opening balance', () => {
  for (const courtMode of ['2d', '3d']) {
    const m = Y.createMatch({ courtMode, skills: [Y.skillSet('guoge', ['ganggan', 'qiquan']), null] });
    const [p] = m.players;
    assert.deepEqual(balances(m), [10, 0]);
    assert.equal(m.phase, 'serve');
    assert.equal(m.useSkill(p, 0), true);
    assert.equal(p.energy, 0);
    assert.ok(m.events.some(e => e.type === 'skill' && e.id === 'ganggan'));
  }
});

test('opening energy applies only to match seats with skills', () => {
  const kits = ['tafeng', 'chaolai'];
  assert.deepEqual(balances(new Y.Match({ practice: true, skills: kits })), [0, 0]);
  assert.deepEqual(balances(new Y.Match()), [0, 0]);
  assert.deepEqual(balances(new Y.Match({ skills: [{ act: [] }, 'chaolai'] })), [0, 10]);
});

test('only free rally flight counts for timed energy, bounded and restarted at each point', () => {
  for (const courtMode of ['2d', '3d']) {
    const m = Y.createMatch({ courtMode, skills: ['tafeng', 'chaolai'] });
    tick(m, 130);
    assert.equal(m.phase, 'serve');
    assert.deepEqual(balances(m), [10, 10]);
    const [p] = m.players;
    incoming(m, p, { y: 100, vx: 0, vy: 0, isServe: true });
    tick(m, 120);
    assert.deepEqual(balances(m), [10, 10], 'a long serve alone earns no timed energy');
    m.afterHit(p, { type: 'clear' }, .7, {});
    tick(m, 239);
    assert.deepEqual(balances(m), [12, 10]);
    m.shuttle.ctl = { k: 'freeze', t: 5, o: 0, vx: 0, vy: 0 };
    tick(m, 160);
    m.shuttle.ctl = null;
    m.hitstop = .5;
    tick(m, 30);
    assert.deepEqual(balances(m), [12, 10]);
    m.hitstop = 0;
    tick(m, 1);
    assert.deepEqual(balances(m), [13, 11]);
    tick(m, 600);
    assert.equal(m.phase, 'rally');
    assert.deepEqual(balances(m), [14, 12]);
    score(m, 0);
    tick(m, 132);
    assert.equal(m.phase, 'point');
    assert.deepEqual(balances(m), [17, 17]);
    m.resetPoint(false);
    incoming(m, p, { y: 100, vx: 0, vy: 0, isServe: true });
    m.afterHit(p, { type: 'clear' }, .7, {});
    tick(m, 240);
    assert.deepEqual(balances(m), [20, 18]);
  }
});

test('an early landing cannot complete a timed tick and training receives no timed energy', () => {
  const m = new Y.Match({ skills: ['tafeng', 'chaolai'] });
  const [p] = m.players;
  incoming(m, p, { y: 100, vx: 0, vy: 0 });
  m.afterHit(p, { type: 'clear' }, .7, {});
  tick(m, 239);
  Object.assign(m.shuttle, { x: 4, y: Y.C.SHUTTLE_R, vy: -2 });
  tick(m, 1);
  assert.equal(m.phase, 'point');
  assert.deepEqual(balances(m), [15, 15]);

  const practice = new Y.Match({ skills: ['tafeng', null], practice: true });
  incoming(practice, practice.players[0], { y: 100, vx: 0, vy: 0 });
  practice.afterHit(practice.players[0], { type: 'clear' }, .7, {});
  tick(practice, 240);
  assert.deepEqual(balances(practice), [2, 0]);
});

test('perfect returns add one, rescues add two, and direct device rewards round up', () => {
  for (const courtMode of ['2d', '3d']) {
    const m = Y.createMatch({ courtMode, skills: ['tafeng', null] });
    const [p] = m.players;
    const returnShot = (quality, context) => {
      m.resetPoint(false);
      incoming(m, p);
      const before = p.energy;
      m.afterHit(p, { type: 'clear' }, quality, context);
      return p.energy - before;
    };
    assert.equal(returnShot(.6, { serve: true }), 0);
    assert.equal(returnShot(.6, {}), 2);
    assert.equal(returnShot(.85, {}), 3);
    assert.equal(returnShot(.6, { save: true }), 4);
    assert.equal(returnShot(.85, { lowSave: true }), 5);
    assert.equal(returnShot(.6, { device: true }), 1);
    assert.equal(returnShot(.94, { device: true }), 2);
  }
});

test('smash energy settles only on a return or a legal winner, and forced errors reward the prior hitter', () => {
  for (const courtMode of ['2d', '3d']) {
    const match = () => Y.createMatch({ courtMode, skills: ['tafeng', 'chaolai'] });
    const m = match();
    const [p, o] = m.players;
    incoming(m, p);
    m.afterHit(p, { type: 'smash' }, .7, {});
    assert.deepEqual(balances(m), [12, 10]);
    incoming(m, o);
    m.afterHit(o, { type: 'lift' }, .35, { save: true });
    assert.deepEqual(balances(m), [13, 14]);
    m.shuttle.netHit = true;
    m.scorePoint(o.side * 2);
    assert.deepEqual(balances(m), [17, 19]);
    assert.equal(m.events.at(-1).pressureEnergy, 1);

    const straight = match();
    incoming(straight, straight.players[0]);
    straight.afterHit(straight.players[0], { type: 'kill' }, .7, {});
    score(straight, 0);
    assert.deepEqual(balances(straight), [16, 15]);

    const fault = match();
    incoming(fault, fault.players[0]);
    fault.afterHit(fault.players[0], { type: 'halfsmash' }, .7, {});
    fault.scorePoint(8);
    assert.deepEqual(balances(fault), [17, 13]);
    assert.equal(fault.events.at(-1).pressureEnergy, undefined);
  }
});

test('serve receipts and routine errors leave the point energy at standard rates', () => {
  for (const shot of ['lserve', 'clear']) {
    const m = new Y.Match({ skills: ['tafeng', 'chaolai'] });
    const [p] = m.players;
    incoming(m, p, { shot, isServe: shot === 'lserve' });
    m.afterHit(p, { type: 'lift' }, .35, { lowSave: shot === 'lserve' });
    m.scorePoint(8);
    assert.equal(m.players[1].energy, 13);
    assert.equal(m.events.at(-1).pressureEnergy, undefined);
  }
});

test('energy over 100 converts to stamina at 2:1, up to ten per award and the stamina cap', () => {
  const m = new Y.Match({ skills: ['tafeng', 'chaolai'] });
  const [p, o] = m.players;
  p.energy = 97;
  p.stamina = 60;
  m.gainEnergy(p, 3);
  assert.deepEqual([p.energy, p.stamina], [100, 60]);
  m.gainEnergy(p, 3);
  assert.deepEqual([p.energy, p.stamina], [100, 61.5]);
  m.gainEnergy(p, 28);
  assert.deepEqual([p.energy, p.stamina], [100, 71.5]);
  p.stamina = 99;
  m.gainEnergy(p, 6);
  assert.deepEqual([p.energy, p.stamina], [100, 100]);
  assert.deepEqual([o.energy, o.stamina], [10, 100]);
});

test('point settlement splits a reward between the remaining energy space and stamina', () => {
  const m = new Y.Match({ skills: ['tafeng', 'chaolai'] });
  const [p, o] = m.players;
  p.energy = 98;
  p.stamina = 50;
  o.energy = 96;
  o.stamina = 60;
  score(m, 0);
  assert.deepEqual(balances(m), [100, 100]);
  assert.deepEqual(m.players.map(p => p.stamina), [50.5, 60.5]);
});

test('each side has its own ten-point return budget, shared with devices and renewed at the next serve', () => {
  for(const courtMode of ['2d','3d']){
    const m=Y.createMatch({courtMode,skills:['tafeng','chaolai']});
    const [p,o]=m.players;
    for(let i=0;i<6;i++){
      incoming(m,p);
      m.afterHit(p,{type:'clear'},.9,{device:i>=3});
    }
    assert.deepEqual(balances(m),[20,10]);
    assert.equal(m.rally,6);
    incoming(m,o);
    m.afterHit(o,{type:'lift'},.9,{save:true});
    assert.deepEqual(balances(m),[20,15]);
    m.resetPoint(false);
    incoming(m,p);
    m.afterHit(p,{type:'lift'},.9,{save:true});
    assert.deepEqual(balances(m),[25,15]);
  }
});

test('native icons distinguish energy shortfall, conditional casts and a paid helper at zero balance',t=>{
  const {loadGame}=require('./wechat-test-harness');
  const h=loadGame(),{app:a,YY}=h;t.after(()=>a.destroy());
  a.startAI('normal');a.ais=[];
  const m=a.match,p=m.players[0],ui=a.ui;
  m.phase='rally';m.shuttle.live=false;
  p.kit={act:['meida','jiaoyan']};p.energy=21;
  const button=(id,slot)=>({...ui.controls.find(b=>b.action==='clear'),action:slot?'skill2':'skill',
    skillId:id,color:YY.SKILLS[id].color,label:YY.SKILLS[id].short});
  const captions=[];
  const text=ui.text.bind(ui);
  ui.text=(label,...args)=>{captions.push(label);return text(label,...args);};
  const draw=()=>{
    captions.length=0;
    ui.drawControls([button('meida',0),button('jiaoyan',1)]);
    return captions.slice();
  };
  assert.ok(draw().includes('差1'));assert.ok(draw().includes('差7'));
  m.events.length=0;m.gainEnergy(p,1);assert.ok(draw().includes('等来球'));
  incoming(m,p);assert.ok(draw().includes('就绪 22'));
  m.gainEnergy(p,6);assert.equal(m.events.filter(e=>e.type==='skillReady').length,2);
  assert.ok(m.useSkill(p,1));p.skillCd=0;assert.equal(p.energy,0);
  assert.ok(draw().includes('按键截击'));assert.ok(!draw().includes('差28'));
  assert.ok(m.useSkill(p,1));assert.ok(draw().includes('截击中'));
});
