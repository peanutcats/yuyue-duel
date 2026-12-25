'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { YY: Server } = require('../server/rooms');

function game(t, width = 568, height = 320) {
  const h = loadGame({ width, height, safe: true });
  t.after(() => h.app.destroy());
  return h;
}

function drag(h, id, x, y) {
  const g = h.app.ui.editor.groups.find(g => g.id === id);
  h.touch('Start', [[3, g.x, g.y]]);
  h.touch('Move', [[3, x, y]]);
  h.touch('End', [[3, x, y]]);
  h.frames();
}

test('hit grades follow their contact points on the side court with legacy preferences and expire outside the scoreboard', t => {
  const isGrade = label => /^(完美|稳健|勉强)击球$/.test(label);
  for (const courtMode of ['2d', '3d']) {
    const { app: a } = game(t, 844, 390);
    a.settings.courtMode = courtMode;
    a.startLocal();
    const m = a.match;
    m.phase = 'rally';
    Object.assign(m.shuttle, { x: 0, y: 4.5, z: 0, live: false, held: false });
    const R = a.R, positions = new Map();
    const fillText = R.ctx.fillText;
    R.ctx.fillText = (label, x, y, width) => {
      fillText(label, x, y, width);
      if (isGrade(label)) positions.set(label, { x, y });
    };
    const perfect = { type: 'hit', p: 0, q: .87, x: -4.8, y: 2.05, z: 1.72 };
    const strained = { type: 'hit', p: 1, q: .33, x: 3.5, y: 1.7, z: -2.12 };
    const show = event => R.matchNotice(event, m, { mine: true });
    show(perfect);
    show(strained);
    for (const flag of ['serve', 'feed', 'device', 'dirty']) show({ ...strained, q: 1, [flag]: true });
    const check = (label, contact) => {
      const position = positions.get(label);
      assert.ok(position, courtMode + ' shows ' + label);
      const at = R.court3D ? R.court3D.project(contact.x, contact.y, contact.z) : R.screenPoint(contact.x, contact.y);
      const distance = Math.hypot(position.x - at.x, position.y - at.y);
      assert.ok(distance > 8 && distance < 70, courtMode + ' keeps ' + label + ' beside its contact point');
      const bounds = R.scoreboardLayout();
      assert.ok(position.y > bounds.y + bounds.h || position.x < bounds.x || position.x > bounds.x + bounds.w);
    };
    a.render(0);
    assert.equal(positions.size, 2);
    check('完美击球', perfect);
    check('勉强击球', strained);
    const originalX = positions.get('完美击球').x;
    R.mirror = true;
    positions.clear();
    a.render(0);
    check('完美击球', perfect);
    check('勉强击球', strained);
    assert.ok(Math.abs(positions.get('完美击球').x - originalX) > 80, 'contact projects with mirror');

    show({ ...perfect, q: .6 });
    positions.clear();
    R.drawScoreboard(R.ctx, m);
    assert.equal(positions.size, 0, 'scoreboard paints no hit grades');
    a.render(0);
    check('稳健击球', perfect);
    assert.ok(!positions.has('完美击球'), 'the next contact replaces that player’s previous grade');
    R.time += 1.2;
    positions.clear();
    a.render(0);
    assert.equal(positions.size, 0, 'all grades expire');
    show(perfect);
    show({ type: 'serveReady' });
    a.render(0);
    assert.equal(positions.size, 0, 'a new serve clears the previous rally');
  }
});

test('paused offline and online matches preserve the match while browsing skill details', t => {
  for (const online of [false, true]) {
    const h = game(t), { app: a, YY: Y } = h;
    const chars = ['dingding', 'ranran'];
    if (online) {
      Object.assign(a.net, { status: 'connected', player: 0, code: 'TEST', roomKind: 'friend', features: ['ready-room-v1', 'skill-kit-v2'], send: () => true });
      const rules = { courtMode: '2d', target: 7, skills: true };
      a.startOnline({ matchId: 'test-trial', rules, chars, kits: chars.map(id => Y.char(id).acts.slice(0, 2)), venue: 'arena' });
      const m = new Server.Match({ skills: chars.map(id => Server.skillSet(id)) });
      m.score = [4, 2];
      a.serverMessage(JSON.parse(JSON.stringify({ ...Server.snapshot(m, [], Y.platform.now() / 1000), t: 'st', matchId: 'test-trial', ch: chars })));
    } else {
      a.startAI('easy', { opp: 'ranran' });
      a.match.score = [4, 2];
    }
    h.frames(2);
    const match = online ? a.view : a.match;
    h.click('pause'); h.click('help-pause');
    const id = match.players[0].kit.act[0];
    h.click('help-skill-' + id);
    assert.equal(a.ui.buttons.find(b => b.id === 'skill-try').disabled, true);
    a.trySkill(id, '2d');
    assert.equal(online ? a.view : a.match, match);
    assert.deepEqual([...match.score], [4, 2]);
    h.click('skill-info-close'); h.click('back'); h.click('resume');
    assert.equal(a.screen, null);
    assert.equal(a.paused, false);
  }
});

test('classroom trial returns to the selected skill with original training settings', t => {
  const h = game(t), a = h.app;
  a.show('battle'); h.click('drills'); h.click('academy-tab-heroes');
  const before = JSON.stringify(a.trainCfg), saved = h.storage.get('yuyue.settings');
  const id = h.YY.char(a.myChar()).acts[1];
  h.click('workshop-pick-' + id);
  h.click('workshop-info-' + id);
  assert.ok(!a.ui.buttons.some(b=>b.id==='skill-info-mode-3d')); h.click('skill-try');
  h.click('train-open'); h.click('train-type-drop'); h.click('train-apply');
  assert.equal(a.practice.cfg.type, 'drop');
  assert.equal(a.match.courtMode||'2d', '2d');
  assert.equal(JSON.stringify(a.trainCfg), before);
  assert.equal(h.storage.get('yuyue.settings'), saved);
  h.click('trial-back');
  assert.equal(a.screen, 'academy');
  assert.equal(a.academyTab, 'heroes');
  assert.equal(a.ui.info.id, id);
  assert.equal(a.ui.info.mode, '2d');
  h.click('skill-info-close');
  assert.equal(a.academySkill, id);
  assert.ok(a.ui.buttons.some(b => b.id === 'workshop-' + id));
});

test('classroom uses the shared filtered roster and keeps its character choice local to practice', t => {
  const h = game(t), { app: a, YY: Y } = h;
  a.show('battle'); h.click('drills'); h.click('academy-tab-heroes');
  const original = a.myChar(), kit = JSON.stringify(Y.Profile.d.kits);
  const next = Y.char(original === 'xingxing' ? 'muqiu' : 'xingxing');
  const picked = next.acts[1], filter = 'roster-filter-' + Y.characterRole(next.id);
  a.settings.courtMode = '3d';
  h.click('academy-choose-hero'); h.click(filter); h.click('roster-' + next.id);
  assert.equal(a.ui.characterPicker.value, next.id);
  h.click('roster-cancel');
  assert.ok(a.ui.buttons.some(b => b.id === 'workshop-' + Y.char(original).acts[0]));
  h.click('academy-choose-hero'); h.click(filter); h.click('roster-' + next.id);
  h.click('roster-confirm');
  assert.equal(a.academyChar, next.id);
  assert.equal(a.myChar(), original);
  assert.equal(JSON.stringify(Y.Profile.d.kits), kit);
  for (const id of next.acts) assert.ok(a.ui.buttons.some(b => b.id === 'workshop-pick-' + id));
  h.click('academy-passive');
  assert.equal(a.ui.info.id, next.passive);
  assert.equal(a.ui.info.mode, '2d');
  h.click('skill-info-close'); h.click('workshop-pick-' + picked);
  h.click('workshop-' + picked);
  assert.notEqual(a.match.courtMode, '3d');
  assert.equal(a.academy.char, next.id);
  assert.equal(a.academy.skill, picked);
  a.quit(); h.frames();
  assert.ok(a.ui.buttons.some(b => b.id === 'workshop-' + picked));
});

test('customized action keys stay outside training tools and the emote panel', t => {
  const h = game(t), a = h.app, u = a.ui;
  a.show('settings'); h.click('layout-settings'); drag(h, 'skill', 0, 0);
  h.click('layout-duo'); drag(h, 'p0-skill', 0, 0); h.click('layout-save');
  a.show('team'); a.trySkill('shensuo', '2d');
  h.click('train-open'); assert.equal(a.screen, 'trainer'); h.click('back');
  h.click('trial-back'); assert.equal(a.screen, 'team');
  a.startLocal(); h.frames();
  const rect = u.screenRect(u.emoteButtons()[1]), board = a.R.scoreboardLayout();
  assert.ok(board.x + board.w < rect.x);
  h.click('emote-0');
  const skill = u.controls.find(c => c.id === 'p0-skill');
  assert.equal(u.emoteHit(skill), false);
  h.touch('Start', [[1, skill.x, skill.y]]); h.touch('End', [[1, skill.x, skill.y]]);
  assert.equal(a.ctrlFor[0].drain()[0], 'skill');
  assert.equal(a.emoteLog[0].length, 0);
});

test('small skill picker separates changing a skill from viewing its details', t => {
  const h = game(t), a = h.app, u = a.ui;
  a.show('ai'); u.openKitPicker({ char: 'pupil', kit: ['chuanmen', 'huanzuo'] }); u.draw();
  const b = u.buttons.find(b => b.id === 'pick-info-chuanmen'), body = u.buttons.find(b => b.id === 'pick-chuanmen');
  assert.ok(b.h*u.scale>=30 && b.x+b.w < body.x);
  const p = [1, b.x+4, b.y+b.h/2];
  h.touch('Start', [p]); h.touch('End', [p]);
  assert.equal(u.info.id, 'chuanmen');
  assert.deepEqual([...u.picker.sel], ['chuanmen', 'huanzuo']);
});

test('text helpers respect the available room and keep punctuation off the following line', t => {
  const h = game(t), u = h.app.ui;
  u.draw();
  h.texts.length = 0;
  assert.equal(u.fitWrap('说明内容', 0, 0, 50, 4), false);
  assert.equal(u.fitRich('{技能}说明', 0, 0, 50, 0), false);
  assert.equal(u.wrap('说明', 0, 0, 50, 12, undefined, 16, 0), 0);
  assert.deepEqual(h.texts, []);
  assert.deepEqual([...u.lines('前往网，向后跑。', 42, 12)], ['前往', '网，向', '后跑。']);
  assert.deepEqual(Array.from(u.richLines('前往{网}，向后跑。', 42, 12), line => line.map(run => run.t).join('')), ['前往', '网，向', '后跑。']);
});

test('skin requirements fit below the portrait and beside the action until claimed', t => {
  for (const [width, height] of [[568, 320], [929, 429], [1024, 768]]) {
    const h = game(t, width, height), ui = h.app.ui, profile = h.YY.Profile.d;
    const labels = new Map(), stage = ui.skinStage.bind(ui), g = ui.g;
    let stageBottom;
    ui.skinStage = (s, x, y, w, height) => {
      stageBottom = y + height;
      stage(s, x, y, w, height);
    };
    const fontSize = () => Number(g.font.match(/([\d.]+)px/)[1]);
    g.measureText = text => ({ width: [...text].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? .55 : 1), 0) * fontSize() });
    g.fillText = (text, x, y) => labels.set(text, { top: y - fontSize() / 2, right: x + g.measureText(text).width });
    const check = (source, goal) => {
      labels.clear();
      ui.draw();
      const action = ui.buttons.find(b => b.id === 'forge-action');
      for (const text of [source, goal]) {
        const line = labels.get(text);
        assert.ok(line, width + ' shows the full text ' + text);
        assert.ok(line.top > stageBottom && line.right < action.x, text);
      }
    };
    ui.openPrism();
    check('锦标赛·大师难度', '使用小红通关');
    profile.tournament.records.masters.heroes = ['xiaohong'];
    check('锦标赛·大师难度', '条件已达成');
    h.click('forge-action');
    labels.clear();
    ui.draw();
    assert.ok(labels.get('已领取并穿戴')?.top > stageBottom && !labels.has('锦标赛·大师难度'));
    h.click('cel-close');
    h.click('skin-card-classic');
    h.click('skin-card-prism');
    labels.clear();
    ui.draw();
    assert.ok(labels.has('已穿戴') && !labels.has('已领取并穿戴'));
    profile.retention.checkInDays = 6;
    ui.openTide();
    check('七日签到', '累计签到 6/7 天');
  }
});

test('short landscapes can scroll locked gear descriptions without hitting the equip action', t => {
  const h = game(t, 844, 390), { app: a } = h, u = a.ui;
  a.openArmory('racket', 'battle');
  h.click('gitem-r_heavy');
  const description = u.regions.find(r => r.id === 'gear-description');
  const equip = u.buttons.find(b => b.id === 'gear-equip');
  assert.ok(description.max > 0 && description.y + description.h < equip.y);
  const x = description.x + 30, y = description.y + description.h - 5, end = y - description.max - 20;
  h.touch('Start', [[1, x, y]]);
  h.touch('Move', [[1, x, end]]);
  h.touch('End', [[1, x, end]]);
  h.frames();
  assert.equal(u.scroll['gear-description'], description.max);
  assert.equal(a.gearPick.racket, 'r_heavy');
  assert.notEqual(h.YY.Profile.gear(a.gearChar).racket,'r_heavy');
  h.click('gitem-r_basic');
  assert.equal(u.scroll['gear-description'], 0);
});

test('2D action keys yield to the displayed opponent and shuttle on both sides of the camera', t => {
  const {app:a}=game(t,1056,488),u=a.ui,r=a.R;
  a.startAI('normal'); const m=a.match,p=m.players[1],s=m.shuttle;
  m.phase='rally';p.x=5;Object.assign(s,{live:true,held:false,x:2,y:2,hide:false,veil:0});
  const paint=u.controlFace, samples=[];
  u.controlFace=(b,_r,_on,_editing,alpha)=>samples.push(alpha);
  try {
    for(const mirror of [false,true]){
      r.mirror=mirror; a.render(.016);
      const torso=r.screenPoint(p.x,p.y+1), bird=r.screenPoint(s.x,s.y);
      const key=u.controls.find(k=>k.action==='drop');
      const at=q=>({...key,...u.point(q.x,q.y)});
      samples.length=0;u.drawControls([at(torso),at(bird),{...key,x:0,y:0}]);
      assert.ok(samples[0]<.35 && samples[1]<.35);assert.equal(samples[2],1);
      assert.ok(r.nativeMotion.shuttles.some(q=>Math.hypot(q.x-bird.x,q.y-bird.y)<1));
      s.hide=true;a.render(.016);samples.length=0;u.drawControls([at(bird)]);
      assert.equal(samples[0],1);assert.equal(r.nativeMotion.shuttles.length,0);s.hide=false;
    }
  } finally { u.controlFace=paint; }
});

test('the live online HUD shows a small green RTT at the safe bottom, only for the current connection', t => {
  const h=game(t),a=h.app,u=a.ui,drawText=u.text,calls=[];
  u.text=function(...args){if(String(args[0]).startsWith('延迟'))calls.push(args);return drawText.apply(this,args);};
  try{
    a.startAI('normal');u.draw();assert.equal(calls.length,0);
    Object.assign(a.net,{player:0,status:'connected',features:['ready-room-v1','emote-v1']});
    a.startOnline({matchId:'latency',rules:{skills:false,courtMode:'2d'},venue:'arena'});
    u.draw();assert.equal(calls.at(-1)[0],'延迟 —');
    a.net.latencyMs=37;u.draw();
    const [label,x,y,size,color]=calls.at(-1);
    assert.equal(label,'延迟 37 ms');assert.equal(x,u.W/2);assert.ok(y>u.H*.9&&y<u.H);
    assert.equal(size,11);assert.equal(color,require('../minigame/src/ui-theme').colors.green);
    calls.length=0;a.net.status='reconnecting';u.draw();assert.equal(calls.length,0);
  } finally {u.text=drawText;}
});

test('a passing shuttle leaves both energy and passive progress text fully readable', t => {
  const {app:a}=game(t,852,393), u=a.ui;
  a.startTraining({char:'lingfeng',type:'clear',skills:true},{courtMode:'2d'});
  a.match.players[0].energy=100;
  a.render(0);
  const skill=u.controls.find(b=>b.action==='skill2'), motion=a.R.nativeMotion;
  const bird={x:u.originX+(skill.x-skill.r-25)*u.scale,y:u.originY+(skill.y+18)*u.scale,r:19*u.scale};
  motion.shuttles.splice(0,motion.shuttles.length,bird);
  const calls=[],draw=u.text;
  u.text=function(label,x,y,...rest){
    if(label.startsWith('能量 ')||label.startsWith('险救 '))calls.push({label,y});
    return draw.call(this,label,x,y,...rest);
  };
  try {
    u.drawControls();
    assert.deepEqual(calls.map(c=>c.label),['能量 100','险救 0/1']);
    for(const c of calls)assert.ok(Math.abs(c.y-(skill.y+18))>19+6);
    calls.length=0;motion.shuttles.length=0;u.drawControls();
    assert.deepEqual(calls.map(c=>c.y),[skill.y,skill.y+18]);
  } finally { u.text=draw; }
});

test('a stale court choice preserves default and saved action positions for solo and local doubles', t => {
  for (const [width, height] of [[568, 320], [844, 390], [1024, 768]]) {
    const { app: a } = game(t, width, height);
    const u = a.ui;
    for (const moveCtrl of ['pad', 'stick']) for (const mode of ['solo', 'duo']) {
      a.settings.moveCtrl = moveCtrl;
      const actionKeys = () => Array.from(u.controls.filter(b => b.action), b => [b.id, b.x, b.y, b.r, b.hitR, b.label]);
      const start = court => {
        a.settings.courtMode = court;
        if (mode === 'duo') a.startLocal();
        else a.startAI('normal');
        a.match.phase = 'rally';
      };
      for (const saved of [{}, mode === 'solo' ?
        { move: { x: .22, y: .9 }, clear: { x: .62, y: .91 } } :
        { 'p0-move': { x: .08, y: .8 }, 'p1-move': { x: .08, y: .8 }, 'p0-clear': { x: .46, y: .83 } }]) {
        u.savedControls[mode] = saved;
        start('2d'); const keys = actionKeys();
        assert.ok(keys.some(b => b[0].endsWith('skill2')));
        start('3d'); assert.deepEqual(actionKeys(), keys);
        assert.ok(!u.controls.some(b => b.spatialShot));
        assert.equal(!!u.controls.find(b => b.stick), moveCtrl === 'stick');
      }
    }
  }
});
