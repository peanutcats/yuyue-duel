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

test('hit grades follow their contact points through both cameras and expire outside the scoreboard', t => {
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
  h.click('skill-info-mode-3d'); h.click('skill-try');
  h.click('train-open'); h.click('train-type-drop'); h.click('train-apply');
  assert.equal(a.practice.cfg.type, 'drop');
  assert.equal(a.match.courtMode, '3d');
  assert.equal(JSON.stringify(a.trainCfg), before);
  assert.equal(h.storage.get('yuyue.settings'), saved);
  h.click('trial-back');
  assert.equal(a.screen, 'academy');
  assert.equal(a.academyTab, 'heroes');
  assert.equal(a.ui.info.id, id);
  assert.equal(a.ui.info.mode, '3d');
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

test('3D training shows a predicted landing ring, uses its practice HUD, and keeps the chosen camera', t => {
  const h = game(t), { app: a, YY: Y } = h;
  a.openSpatialTraining(); h.click('train-start');
  const m = a.match, r = a.R;
  assert.equal(m.courtMode, '3d');
  a.practice.feed(); a.render(.016);
  const v = r.court3D, ring = v.ring, calls = [];
  v.ring = function (ctx, x, z, rad, color, ...opt) {
    if (color === '#6cf1ef') calls.push([x, z]);
    return ring.call(this, ctx, x, z, rad, color, ...opt);
  };
  h.texts.length = 0; a.render(.016);
  assert.ok(calls.some(([x, z]) => x === m.pred.landX && z === m.pred.landZ));
  assert.ok(h.texts.includes('发球机') && h.texts.includes(a.practice.def.name));
  assert.ok(!h.texts.includes('7 分制'));
  assert.equal(v.cameraName, 'baseline');
  assert.ok(v.project(Y.C.HALF, 0, 0).y < r.H * .45, 'far baseline is readable from the raised end camera');
  const projected = v.project(-4, 0, 1.4), back = v.groundAt(projected.x, projected.y);
  assert.ok(Math.abs(back.x + 4) < 1e-8 && Math.abs(back.z - 1.4) < 1e-8);
  h.click('pause');
  const camera = a.ui.buttons.find(b => b.id === 'court-camera');
  assert.ok(camera.x + camera.w < a.ui.capL);
  h.click('court-camera'); h.click('resume');
  assert.equal(v.cameraName, 'wide');
  assert.equal(Y.CloudSave.settings(a.settings).courtCamera, 'wide');
});

test('3D side scores follow the viewing seat and leave room for controls, stickers and high clears', t => {
  const overlap = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  for (const [width,height] of [[568,320],[667,375],[844,390],[1024,768]]) {
    const {app:a,texts}=game(t,width,height), r=a.R, ui=a.ui;
    a.setCourtMode('3d');
    for (const mode of ['ai','local']) {
      if (mode==='ai') a.startAI('normal'); else a.startLocal();
      const m=a.match;
      m.phase='rally'; m.score=[6,4]; m.server=0; m.rally=5;
      for (const mirror of [false,true]) {
        r.mirror=mirror;
        texts.length=0; a.render(0);
        const b=r.scoreboardLayout(), v=r.court3D;
        assert.ok(b.side && b.x>=ui.v.left && b.x+b.w<width*.30);
        assert.ok(b.y+b.h<height*.60 && b.y>v.ballTop);
        assert.ok(ui.courtControlRects().every(button=>!overlap(b,button)));
        assert.equal(v.shuttleTop(width/2),v.ballTop);
        const pause = ui.headerControlRects()[0], menu = ui.v.nativeMenu;
        assert.ok(v.shuttleTop(pause.x+pause.w/2)>pause.y+pause.h);
        assert.ok(v.shuttleTop((menu.left+menu.right)/2)>menu.bottom);
        for (const trigger of ui.emoteButtons()) {
          const panel=ui.emotePanelRect(trigger);
          assert.ok(panel && !overlap(b,ui.screenRect(panel)), mode+' '+width+' sticker picker fits beside the score');
        }
        assert.ok(texts.includes('赛点') && texts.includes('回合 5'));
        const names=m.identities.map(player=>player.nickname);
        if(mode==='ai')names[1]='AI · 认真';
        const positions=names.map(name=>texts.indexOf(name));
        assert.ok(positions.every(index=>index>=0));
        assert.ok(positions[mirror?1:0]<positions[mirror?0:1]);
      }
    }
  }
});

test('3D courts keep their framing through lateral movement, high clears and smash impact', t => {
  const { app: a, YY: Y, texts } = game(t, 844, 390), r = a.R;
  a.settings.courtMode = '3d'; a.startAI('normal'); a.render(1 / 60);
  const v = r.court3D, h = Y.C.HALF, w = Y.COURT3D.netWidth, m = a.match;
  const frame = () => [v.project(-h, 0, -w), v.project(0, Y.C.NET_H, w), v.project(h, 0, w)];
  const initial = frame(), background = v.background;
  m.phase = 'rally';
  v.event({ type: 'hit', shot: 'smash', x: -2, y: 2.7, z: .5, speed: 50 }, m);
  for (let i = 0; i < 40; i++) {
    m.players[0].z = 2.4 * Math.sin(i * .1);
    Object.assign(m.shuttle, { live: true, held: false, x: 0, y: 5.8, z: m.players[0].z, vx: -1, vy: 0, vz: 0 });
    a.render(1 / 60);
    const current=frame(),pan=current[0].x-initial[0].x;
    assert.ok(Math.abs(pan)<=16);
    current.forEach((q,j)=>{
      assert.ok(Math.abs(q.x-initial[j].x-pan)<1e-8,'court, net and athlete share one horizontal pan');
      for(const key of ['y','k','d'])assert.equal(q[key],initial[j][key]);
    });
    assert.equal(v.background, background);
  }
  assert.ok(v.project(0, 5.8, 0).y < v.ballTop);
  assert.ok(texts.includes('5.8 m'), 'a high clear outside the close framing has a height marker');
  for (const [width, height] of [[1620, 945], [1150, 647], [844, 390], [568, 320], [1024, 768]]) {
    r.W = width; r.H = height;
    for (const mirrored of [false, true]) {
      r.mirror = mirrored;
      for (const camera of ['baseline', 'wide', 'sideline', 'sidelineWide']) {
        v.setCamera(camera); v.fitCamera();
        if (camera === 'baseline') {
          const sign = mirrored ? -1 : 1;
          const bodyHeight = x => (v.project(x*sign,0,0).y-v.project(x*sign,1.7,0).y)/height;
          const near = v.project(-h*sign,0,0), far = v.project(h*sign,0,0);
          assert.ok(near.y-far.y > height*.43 && near.x === far.x);
          const board = r.scoreboardLayout(true);
          const head = v.project(Y.C.X_FAR*sign,1.9,0);
          assert.ok(head.y >= v.ballTop && head.x > board.x+board.w, 'far player is visible beside the score');
          if (width === 1620) {
            const fraction = (actual, reference) => assert.ok(Math.abs(actual-reference) < .035, actual+' vs '+reference);
            fraction(near.y/height,.94); fraction(far.y/height,.335);
            fraction(v.project(0,Y.C.NET_H,0).y/height,.295);
            fraction(2*Math.abs(v.project(-h*sign,0,w).x-width/2)/width,.85);
          }
          if (width/height > 1.7) {
            assert.ok(bodyHeight(-2) >= .26 && bodyHeight(-2) <= .33, 'near player fills the foreground');
            assert.ok(bodyHeight(3.15) >= .20 && bodyHeight(3.15) <= .27, 'far player stays readable');
          }
          for (const z of [-Y.COURT3D.moveLimit,Y.COURT3D.moveLimit]) {
            const foot=v.project(-Y.C.X_FAR*sign,0,z);
            assert.ok(foot.x > 0 && foot.x < width && foot.y < height, 'backcourt footwork stays in frame');
          }
        }
        if (camera === 'wide') assert.ok(v.project(0,5.8,0).y > v.ballTop, 'high clear fits within the central flight area');
        for (const x of [-h, h]) for (const z of [-w, w]) {
          const q = v.project(x, 0, z), back = v.groundAt(q.x, q.y);
          assert.ok(q.x > 0 && q.x < width && q.y > 0 && q.y < height, camera);
          assert.ok(Math.abs(back.x - x) < 1e-8 && Math.abs(back.z - z) < 1e-8);
        }
      }
    }
  }
});

test('close 3D framing softens control backgrounds over players while preserving touch targets', t => {
  const {app:a}=game(t,568,320), ui=a.ui;
  a.setCourtMode('3d'); a.startAI('normal');
  a.match.phase = 'rally';
  const p=a.match.players[0], shot=ui.controls.find(b=>b.action==='smash');
  p.x=-7.3; p.z=3.05; a.render(.016);
  const torso=a.R.court3D.project(p.x,1.3,p.z);
  const place=ui.point(torso.x,torso.y);
  const cover={...shot,...place}, far={...shot,x:0,y:0}, opacities=[];
  const paint=ui.controlFace;
  ui.controlFace=(_b,_r,_on,_editing,alpha)=>opacities.push(alpha);
  try { ui.drawControls([cover,far]); ui.drawControls([cover],true); }
  finally { ui.controlFace=paint; }
  assert.ok(opacities[0]<.4);
  assert.deepEqual(opacities.slice(1),[1,1]);
  assert.equal(a.input.hit(shot.x,shot.y).id,shot.id);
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

test('3D and 2D share default and saved action positions for solo and local doubles', t => {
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
        assert.ok(u.controls.some(b => b.stick));
        for (const b of u.controls.filter(b => b.spatialShot)) {
          assert.equal(a.input.hit(b.x, b.y), b);
          assert.equal(b.aim, 'court-shot');
        }
      }
    }
  }
});

test('3D displays an extended live trail and clears it for concealed, decoy and new flights', t => {
  const { app: a, YY: Y } = game(t, 844, 390);
  a.startTraining({ type: 'clear', depth: 'mid', lane: 'alternate', hint: true }, { courtMode: '3d' });
  a.practice.feed(); a.render(1 / 60);
  const m = a.match, v = a.R.court3D, future = v.remainingFlight(m), landing = v.project(m.pred.landX, Y.C.SHUTTLE_R, m.pred.landZ);
  assert.ok(future.length > 10);
  assert.ok(Math.hypot(future.at(-1).x - landing.x, future.at(-1).y - landing.y) < .01);
  for (let i = 0; i < 72; i++) { m.step(Y.C.DT); a.render(Y.C.DT); }
  assert.ok(m.time - v.trail[0].t > .45);
  assert.ok(v.trail.some(p => Math.abs(p.z - v.trail[0].z) > .05));
  let forecasts = 0;
  const draw = v.drawForecast;
  v.drawForecast = function (...args) { forecasts++; return draw.apply(this, args); };
  a.render(1 / 60); assert.equal(forecasts, 1);
  a.practice.cfg.hint = false;
  a.render(1 / 60); assert.equal(forecasts, 1); assert.ok(v.trail.length > 3);
  a.practice.cfg.hint = true;
  m.ents.push({ k: 'fake', x: 2, y: 3, z: 0 });
  a.render(1 / 60); assert.equal(forecasts, 1); assert.equal(v.trail.length, 0);
  m.ents.pop();
  m.shuttle.veil = .4;
  a.render(1 / 60); assert.equal(forecasts, 1); assert.equal(v.trail.length, 0);
  m.shuttle.veil = 0;
  a.render(1 / 60); assert.equal(forecasts, 2); assert.equal(v.trail.length, 1);
  m.hitCount++;
  a.render(1 / 60); assert.equal(v.trail.length, 1);
});

test('3D renders a compatible forecast from authoritative landing coordinates only', t => {
  const { app: a, YY: Y } = game(t);
  const m = new Server.Match3D(), s = m.shuttle;
  Object.assign(s, { x: 3.2, y: 2.3, z: .5, vx: -9, vy: 5, vz: -1.3, live: true, held: false, lastHitter: 1 });
  m.phase = 'rally'; m.hitCount = 2; m.rePred();
  const guest = new Y.GuestView();
  guest.push(JSON.parse(JSON.stringify(Server.snapshot(m, [], 1))), 1); guest.update(1.1);
  assert.equal(guest.hitCount, 2);
  assert.equal(guest.pred.pts, undefined);
  const v = new Y.CourtView3D(a.R), path = v.remainingFlight(guest);
  assert.ok(path?.length > 10);
  const landing = v.project(guest.pred.landX, Y.C.SHUTTLE_R, guest.pred.landZ);
  assert.ok(Math.hypot(path.at(-1).x - landing.x, path.at(-1).y - landing.y) < .01);
  guest.pred.landZ += 2;
  assert.equal(v.remainingFlight(guest), null);
});

test('spatial hit effects and stickers advance and expire, and impact stars receive finite transforms', t => {
  const h = game(t), a = h.app, r = a.R, g = r.ctx;
  a.settings.courtMode = '3d'; a.startLocal();
  const m = a.match; a.handleEvent({ type: 'dirtyBounce', p: 0, x: -3, z: 1.4 }, m);
  const dust = r.parts.filter(p => p.type === 'dust');
  assert.ok(dust.length && dust.every(p => p.z === 1.4));
  h.click('emote-0'); h.click('emo-bonk');
  const emote = r.emotes[0];
  for (let i = 0; i < 60; i++) a.render(1 / 60);
  assert.ok(emote.hit && dust.every(p => p.t > 0));
  assert.ok(dust.every(p => !r.parts.includes(p)));
  for (let i = 0; i < 120; i++) a.render(1 / 60);
  assert.equal(r.emotes.length, 0);
  const rotate = g.rotate;
  g.rotate = n => { assert.ok(Number.isFinite(n)); rotate.call(g, n); };
  r.impact(-3, 1.5, '255,255,255', .2);
  r.drawParts(g, .016);
});
