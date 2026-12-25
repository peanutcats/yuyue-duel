'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const copy=x=>JSON.parse(JSON.stringify(x));

test('quick roster filters, previews, opens skill lessons and commits only on confirmation',()=>{
  const h=loadGame();try{
    const {app:a,YY:Y}=h,before=a.myChar();a.show('ai');h.click('me-choose');h.click('roster-filter-控场');h.click('roster-canglan');
    assert.equal(a.myChar(),before);assert.equal(a.ui.characterPicker.value,'canglan');
    h.click('roster-skill-chaolai');assert.equal(a.ui.info.id,'chaolai');assert.equal(a.myChar(),before);
    h.click('skill-info-close');assert.equal(a.ui.characterPicker.value,'canglan');h.click('roster-cancel');assert.equal(a.myChar(),before);
    h.click('me-choose');h.click('roster-filter-控场');h.click('roster-canglan');h.click('roster-confirm');assert.equal(a.myChar(),'canglan');
    h.click('opp-choose');assert.ok(!a.ui.buttons.some(b=>b.id==='roster-canglan'));h.click('roster-confirm');assert.equal(a.quick.opp,'random');
    assert.equal(Y.CHARS.length,25);
  }finally{h.app.destroy();}
});

test('character page browsing is separate from use, and public queues defer character changes until paired',()=>{
  const h=loadGame();try{
    const {app:a}=h,before=a.myChar();a.show('team');h.click('char-canglan');assert.equal(a.myChar(),before);h.click('char-use');assert.equal(a.myChar(),'canglan');
    a.show('matchmaking');h.frames();assert.ok(!a.ui.buttons.some(b=>['match-character','match-loadout'].includes(b.id)));assert.equal(a.myChar(),'canglan');
    assert.ok(a.ui.buttons.some(b=>b.id==='match-start'));
  }finally{h.app.destroy();}
});

test('format and venue selection is a cancellable draft; public matchmaking keeps random venues independent',()=>{
  const h=loadGame();try{
    const {app:a}=h;a.settings.target=7;a.settings.venue='arena';a.show('ai');h.click('match-format');h.click('format-21');h.click('map-sunset');
    assert.equal(a.settings.target,7);assert.equal(a.settings.venue,'arena');h.click('back');assert.equal(a.settings.target,7);
    h.click('match-format');h.click('format-15');h.click('map-sunset');h.click('match-settings-confirm');assert.equal(a.settings.target,15);assert.equal(a.settings.venue,'sunset');
    a.show('matchmaking');h.click('match-format');assert.equal(a.matchSettingsDraft.venue,'random');assert.ok(a.ui.buttons.find(b=>b.id==='map-arena').disabled);
    h.click('format-21');h.click('match-settings-confirm');assert.equal(a.settings.venue,'sunset');assert.equal(a.settings.target,21);
    assert.equal(a.ui.venuePreviews.size,h.YY.VENUE_IDS.length);
  }finally{h.app.destroy();}
});

test('room selection sends one complete loadout only on confirmation and guests cannot edit host rules',()=>{
  const h=loadGame();try{
    const {app:a,YY:Y}=h,sent=[];Y.Profile.unlock('char','miaomiao');a.net.player=1;a.net.status='connected';a.net.features=['gear-v1'];a.net.awaitingWelcome=false;a.net.send=x=>sent.push(x);
    a.roomState={phase:'lobby',revision:4,venue:'arena',rules:{...Y.matchFormat(7),skills:true},players:[{char:'lingfeng',connected:true},{char:'canglan',connected:true}]};
    a.show('lobby');h.click('room-character');h.click('roster-filter-灵动');h.click('roster-miaomiao');assert.equal(sent.length,0);h.click('roster-confirm');
    assert.equal(sent.length,1);assert.equal(sent[0].revision,4);assert.equal(sent[0].char,'miaomiao');assert.deepEqual(copy(sent[0].kit),copy(Y.Profile.kit('miaomiao')));assert.ok(sent[0].gear);
    h.click('match-format');assert.ok(a.ui.buttons.find(b=>b.id==='format-15').disabled);h.click('match-settings-confirm');assert.equal(sent.length,1);assert.equal(a.screen,'lobby');
    a.roomState.players[1].ready=true;h.click('room-character');assert.equal(sent.at(-1).t,'ready');assert.equal(sent.at(-1).ready,false);h.click('roster-cancel');assert.equal(sent.filter(s=>s.t==='configure').length,1);
  }finally{h.app.destroy();}
});

test('all skills use unified prose in both modes and keep isolated demo playback',()=>{
  const h=loadGame();try{
    const {app:a,YY:Y}=h;a.show('team');const settings=copy(a.settings),profile=copy(Y.Profile.sel);
    for(const mode of ['2d','3d'])for(const id of Object.keys(Y.SKILLS)){
      const skill=Y.skillDescription(id,mode),guide=Y.skillGuide(id);
      assert.ok(guide.owner&&guide.type,id);assert.equal(guide.steps.length,3,id);
      assert.ok(skill.prose.length>skill.desc.length&&skill.prose.startsWith(skill.desc),id);
      assert.doesNotMatch(skill.prose,/\n|怎么用|释放条件|限制与代价/,id);
      if(mode==='3d'&&!Y.spatialSkillDrag(id)&&!['suxieben','nuoxiang','jiebi'].includes(id))assert.doesNotMatch(skill.prose,/拖动|拖技能键|松手/,id);
      a.ui.openSkillInfo(id,mode);h.texts.length=0;
      for(const time of [.1,2.1,4.1]){a.ui.info.time=time;a.ui.draw();}
      assert.ok(h.texts.includes(skill.name),id);
      assert.ok(!h.texts.some(t=>['怎么用','什么时候能放','限制与代价','技能数值','实战思路'].includes(t)),id);
    }
    a.ui.openSkillInfo('jiyao','2d');h.click('skill-guide-tianan');
    assert.equal(a.ui.info.id,'tianan');
    assert.match(Y.skillDescription('tianan','2d').prose,/沿球场前后拖动/);
    h.click('skill-info-mode-3d');assert.equal(a.ui.info.mode,'3d');
    assert.match(Y.skillDescription('tianan','3d').prose,/选球道和前后深度/);
    a.ui.openSkillInfo('dianbu');h.click('demo-step-2');const t=a.ui.info.time;h.frames(6);assert.equal(a.ui.info.time,t);h.click('demo-play');h.frames(6);assert.ok(a.ui.info.time>t);
    h.click('demo-speed');assert.equal(a.ui.info.speed,.5);h.click('demo-replay');assert.ok(a.ui.info.time<.1);
    assert.deepEqual(copy(a.settings),settings);assert.deepEqual(copy(Y.Profile.sel),profile);
  }finally{h.app.destroy();}
});

test('skill replay fills the primary area, expands in place and keeps controls within the native safe area', t => {
  for (const [width, height] of [[568, 320], [667, 375], [920, 438], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), { app: a } = h, u = a.ui;
    t.after(() => a.destroy());
    a.show('team');
    u.openSkillInfo('yueqiu', '2d');
    u.info.paused = true;
    u.draw();
    const v = u.skillReplayView, draw = v.draw;
    let field;
    v.draw = function (g, x, y, w, h, ...args) {
      field = { x, y, w, h };
      return draw.call(this, g, x, y, w, h, ...args);
    };
    const checkControls = () => {
      const buttons = u.buttons.filter(b => b.id !== 'modal-block' && !b.disabled);
      for (const [i, b] of buttons.entries()) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= u.W && b.y + b.h <= u.H, b.id);
        assert.ok(b.x + b.w <= u.capL || b.y >= u.capB, b.id + ' respects the capsule');
        for (const c of buttons.slice(i + 1))
          assert.ok(b.x + b.w <= c.x + .001 || c.x + c.w <= b.x + .001 ||
            b.y + b.h <= c.y + .001 || c.y + c.h <= b.y + .001, b.id + ' and ' + c.id);
      }
    };
    h.click('demo-step-2');
    checkControls();
    const original = { ...field }, time = u.info.time;
    assert.ok(original.w > (u.W - 40) * .63);
    assert.ok(original.h * u.scale >= height * .32);
    const tryButton = u.buttons.find(b => b.id === 'skill-try');
    if (u.H > u.W * .7) assert.ok(tryButton.y > field.y + field.h + 100);
    else assert.ok(tryButton.x > field.x + field.w);
    assert.ok(h.texts.includes('重播'), 'replay control has a text label even on small phones');
    h.click('demo-focus');
    checkControls();
    assert.equal(u.skillReplayView, v);
    assert.equal(u.info.time, time);
    assert.equal(u.info.paused, true);
    assert.ok(field.w >= original.w && field.h > original.h);
    assert.ok(!u.regions.some(r => r.id === 'skill-info'));
    h.click('demo-speed');
    assert.equal(u.info.speed, .5);
    h.click('skill-info-close');
    assert.equal(u.info.focus, false);
    assert.equal(u.info.time, time);
    assert.equal(u.info.speed, .5);
    h.click('skill-info-mode-3d');
    assert.equal(u.info.mode, '3d');
    assert.equal(v.renderer.court3D.cameraName, 'replay');
    checkControls();
    h.click('skill-info-close');
    assert.equal(u.info, null);
  }
});

for(const mode of ['2d','3d'])test(`skill trial equips the requested skill in ${mode} without changing the saved loadout`,()=>{
  const h=loadGame();try{
    const {app:a,YY:Y}=h;Y.Profile.setKit('lu',['fuzhi','jieli']);const before=copy(Y.Profile.sel);a.show('team');a.trySkill('zangshu',mode);
    assert.equal(a.screen,null);assert.equal(a.match.courtMode||'2d',mode);assert.ok(a.match.players[0].kit.act.includes('zangshu'));assert.equal(a.practice.cfg.freeEnergy,true);
    assert.deepEqual(copy(Y.Profile.kit('lu')),['fuzhi','jieli']);assert.deepEqual(copy(Y.Profile.sel),before);
    a.practice.feed();assert.equal(a.match.phase,'rally');if(mode==='3d'){assert.ok(Number.isFinite(a.match.pred.landZ));assert.equal(a.match.shuttle.vz,0);}
    h.frames(30);a.restart();assert.ok(a.match.players[0].kit.act.includes('zangshu'));assert.equal(a.match.courtMode||'2d',mode);
    h.click('train-open');h.click('train-apply');assert.ok(a.match.players[0].kit.act.includes('zangshu'));h.click('trial-back');assert.equal(a.screen,'team');assert.equal(a.ui.info.id,'zangshu');assert.equal(a.ui.info.mode,mode);assert.deepEqual(copy(Y.Profile.kit('lu')),['fuzhi','jieli']);
  }finally{h.app.destroy();}
});

test('diagonal thumb drift does not dilute shot depth, and a second finger cannot steal a floating stick',()=>{
  const h=loadGame();try{
    const {app:a}=h;a.startQuick();a.ais=[];a.match.phase='rally';a.match.shuttle.live=false;a.settings.shotControl='swipe';a.settings.moveCtrl='stick';a.ui.layoutControls();
    const b=a.ui.controls.find(b=>b.action==='clear'),c=a.input.ctrls[0];
    const stroke=(id,dx)=>{h.touch('Start',[[id,b.x,b.y]]);h.touch('Move',[[id,b.x+dx,b.y-48]]);h.touch('End',[[id,b.x+dx,b.y-48]]);return c.drain()[0].aim.y;};
    assert.equal(stroke(91,0),stroke(92,72));
    const stick=a.ui.controls.find(b=>b.stick);h.touch('Start',[[1,stick.x,stick.y]]);h.touch('Move',[[1,stick.x+40,stick.y]]);const dir=c.touchDir;
    h.touch('Start',[[2,stick.x-30,stick.y]]);assert.equal(c.touchDir,dir);h.touch('End',[[1,stick.x+40,stick.y]]);assert.equal(c.touchDir,0);
  }finally{h.app.destroy();}
});

test('selection, lessons and settings remain inside phone safe areas, including capsule and resized grids',()=>{
  for(const [width,height] of [[667,375],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true});try{
      const a=h.app,u=a.ui;a.show('ai');
      const check=label=>{u.draw();const buttons=u.buttons.filter(b=>b.h>0&&!b.disabled&&b.id!=='modal-block');for(const b of buttons){assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,`${label} ${width} ${b.id}`);if(b.y<u.capB)assert.ok(b.x+b.w<=u.capL+12,`${label} ${b.id} capsule`);}for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const a=buttons[i],b=buttons[j];assert.ok(!(a.x<b.x+b.w-.5&&b.x<a.x+a.w-.5&&a.y<b.y+b.h-.5&&b.y<a.y+a.h-.5),`${label} ${a.id}/${b.id} overlap`);}};
      u.chooseBattleCharacter('me');check('roster');u.openSkillInfo('dianbu');check('skill');u.info=null;u.characterPicker=null;u.openMatchSettings('ai');check('settings');
      a.controlsGuideBack='ai';a.show('controlsGuide');check('controls');
      a.show('friend');check('friend');a.show('matchmaking');check('matchmaking');
    }finally{h.app.destroy();}
  }
});
