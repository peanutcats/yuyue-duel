'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const {KEY,ROUTE}=require('../minigame/src/onboarding');
const {steps}=require('../minigame/src/guide-tour');
function tour(h) {
  const a=h.app;
  for (const [screen,id] of steps.slice(a.guideState.tour)) {
    checkButtons(h);
    assert.equal(a.screen,screen);
    assert.deepEqual(Array.from(a.ui.buttons,b=>b.id),[id,a.guideState.required?'guide-skip':'guide-focus-alt']);
    h.click(id);
    if (a.guideState.tour<steps.length) assert.equal(a.net.status,'closed');
  }
  assert.equal(a.guideState.required,false);
  assert.equal(a.guideState.graduated,true);
  assert.equal(a.guideState.tour,steps.length);
  assert.ok(!a.guideCue);
  assert.ok(!h.texts.some(t=>t.includes('入门小测')));
}

function press(h,key,dx=0,dy=0){
  const b=h.app.ui.controls.find(c=>c.action===key);
  assert.ok(b,'missing control '+key);
  h.touch('Start',[[2,b.x,b.y]]);
  if(dx||dy)h.touch('Move',[[2,b.x+dx,b.y+dy]]);
  h.touch('End',[[2,b.x+dx,b.y+dy]]);
}
function play(h,until){
  const a=h.app,dt=h.YY.C.DT;let held=null;
  for(let i=0;i<6500&&!a.screen;i++){
    const pr=a.practice,s=pr.step,m=a.match;
    if(until?.(pr))break;
    if(pr.gate==='position')assert.equal(m.hint.standX,pr.target,'the visible foot marker is the required destination');
    let dx=0,dy=0;
    if(pr.phase!=='feedback'){
      if(s==='right'||s==='left')dx=s==='right'?1:-1;
      if(pr.gate==='position'&&Math.abs(pr.target-pr.player.x)>.105)dx=Math.sign(pr.target-pr.player.x);
      if(s==='shoeRun')dx=1;
      if(s==='sprint')dx=-1;
      if(s==='recover'&&Math.abs(pr.target-pr.player.x)>.24)dx=Math.sign(pr.target-pr.player.x);
      if(s==='forward3d')dy=-1;
      if(s==='across3d')dx=1;
    }
    const control=a.ui.controls.find(c=>c.stick||dx&&c.dir===dx);
    if(held && (!control||held.b!==control||held.dx!==dx||held.dy!==dy||!(dx||dy))){
      h.touch('End',[[1,held.b.x,held.b.y]]);held=null;
    }
    if(!held&&control&&(dx||dy)){
      h.touch('Start',[[1,control.x,control.y]]);
      if(control.stick)h.touch('Move',[[1,control.x+dx*48,control.y+dy*48]]);
      held={b:control,dx,dy};
    }
    if(pr.gate && pr.gate!=='position'){
      const g=pr.gesture;
      press(h,pr.gate,g?g.dx*58:0,g?g.dy*58:0);
    }
    if(pr.serveAction && m.phase==='serve' && !m.serving && (pr.serveAction==='drop' || m.serveMeter()>.7))press(h,pr.serveAction);
    if(pr.freeTiming&&pr.phase==='flight'&&m.shuttle.lastHitter===1){
      if(pr.plan.jumpAt!=null&&m.time>=pr.plan.jumpAt-dt&&!pr.jumpTaken)press(h,'jump');
      if(!pr.player.swing && m.time>=pr.swingAt-dt)press(h,s==='finish'?'smash':'clear');
    }
    a.tick(dt);
  }
  if(held)h.touch('End',[[1,held.b.x,held.b.y]]);
}
function enterElective(h,id){
  h.click('guide-elective-'+id);
  assert.equal(h.app.screen,null);assert.equal(h.app.academy.id,id);
}
function openMove(h,scheme='pad'){
  h.click('onboarding-open');h.click('guide-start');
  assert.equal(h.app.screen,'menu');h.click('settings');
  assert.equal(h.app.screen,'settings');h.click('movectl-'+scheme);
}
test('first launch points at the real home button, then settings; background, exit and restart keep the exact step',t=>{
  const storage=new Map(),h=loadGame({storage,firstVisit:true});t.after(()=>h.app.destroy());
  assert.equal(h.app.screen,'menu');assert.equal(h.app.guideCue,'welcome');
  openMove(h,'stick');
  assert.equal(h.app.screen,null);assert.equal(h.app.practice.step,'right');
  assert.equal(h.app.settings.moveCtrl,'stick');
  for(let i=0;i<170;i++)h.app.tick(h.YY.C.DT);
  assert.equal(h.app.practice.step,'right');
  play(h,p=>p.step==='left');assert.deepEqual(JSON.parse(storage.get(KEY)).route,{stage:0,step:1});
  h.events.Hide();h.events.Show({});assert.equal(h.app.screen,'pause');h.click('resume');
  assert.equal(h.app.practice.step,'left');h.app.togglePause();h.click('quit');
  assert.equal(h.app.screen,'courtGuide');assert.ok(!h.app.ui.buttons.some(b=>['back','guide-tab-advanced'].includes(b.id)));
  h.click('guide-skip');h.click('dialog-cancel');assert.equal(h.app.guideState.route.step,1);
  h.app.leaveOnboarding();assert.equal(h.app.screen,'courtGuide');
  const again=loadGame({storage,firstVisit:true});t.after(()=>again.app.destroy());assert.equal(again.app.screen,'menu');
  assert.ok(again.texts.includes('继续教程'));assert.equal(again.app.guideCue,'welcome');
  again.click('onboarding-open');again.click('guide-start');assert.equal(again.app.practice.step,'left');
  play(again);assert.ok(again.YY.Journey.data.lessons.move);assert.equal(again.app.screen,'courtGuide');
  assert.deepEqual(JSON.parse(storage.get(KEY)).route,{stage:1,step:0});
  assert.equal(again.app.guideAward,'第一步');assert.equal(again.app.guideState.required,true);
});
test('new players keep their tutorial choice on rotation, returning or receiving invites; old saves are exempt',t=>{
  const h=loadGame({firstVisit:true,width:390,height:844});t.after(()=>h.app.destroy());
  assert.equal(h.app.screen,'menu');assert.ok(!h.app.guideCue);assert.equal(JSON.parse(h.storage.get(KEY)).required,true);
  h.resize(844,390);assert.equal(h.app.guideCue,'welcome');h.app.ui.draw();
  assert.deepEqual(Array.from(h.app.ui.buttons,b=>b.id),['onboarding-open','guide-warmup','guide-skip']);
  h.app.startQuick();h.app.startLocal();assert.equal(h.app.startStage,undefined);h.app.startTraining();
  assert.equal(h.app.mode,'attract');
  const skipped=loadGame({firstVisit:true,storage:h.storage});t.after(()=>skipped.app.destroy());
  assert.equal(skipped.app.screen,'menu');assert.equal(skipped.app.guideCue,"welcome");skipped.click('onboarding-open');assert.equal(skipped.app.screen,'courtGuide');
  for(const [key,value] of [['yuyue.sixteen.profile','{}'],['yuyue.onboarding.v1','"entries"'],['yuyue.settings','{}'],['yuyue.courtGuide.v2','{"seen":true,"last":"move","steps":{"move":1},"route":{"stage":3,"step":0}}']]){
    const old=loadGame({firstVisit:true,storage:new Map([[key,value]])});t.after(()=>old.app.destroy());
    assert.equal(old.app.screen,'menu');assert.ok(!old.app.guideCue);old.click('onboarding-open');
    if(key==='yuyue.courtGuide.v2'){
      assert.equal(old.app.guideState.route.stage,3);
      old.click('guide-tab-directory');old.click('guide-module-academy');old.click('guide-visit');old.click('academy-start');
      assert.equal(old.app.practice.step,'left');assert.equal(old.app.academy.intro,false);
    }
  }
  const invited=loadGame({firstVisit:true,wxOverrides:{getLaunchOptionsSync:()=>({query:{room:'QXRX'}})}});t.after(()=>invited.app.destroy());
  assert.equal(invited.app.screen,'lobby');assert.equal(invited.app.guideState.required,false);assert.equal(invited.app.guideState.skipped,true);
  const wake=loadGame({firstVisit:true});t.after(()=>wake.app.destroy());
  wake.click('onboarding-open');wake.click('guide-start');wake.events.Hide();wake.events.Show({query:{room:'QXRX'}});
  assert.equal(wake.app.screen,'lobby');assert.equal(wake.app.guideState.required,false);
});
function checkButtons(h){
  const u=h.app.ui;u.draw();
  for(const button of u.buttons){
    assert.ok(button.w>0&&button.h>0&&button.x>=0&&button.x+button.w<=u.W+.01&&button.y>=0&&button.y+button.h<=u.H+.01,button.id);
    if(button.id==='dialog-scrim'&&button.disabled)continue; // The backdrop covers the entire viewport.
    assert.ok(button.x+button.w<=u.capL+.01||button.y>=u.capB,button.id+' overlaps the WeChat capsule');
  }
}
test('skipping from the welcome note or lesson sheet requires explicit confirmation and survives relaunch',t=>{
  for (const [width,height,open] of [[568,320,false],[844,390,true],[1024,768,false]]) {
    const h=loadGame({firstVisit:true,width,height,safe:true}),a=h.app;t.after(()=>a.destroy());
    if(open)h.click('onboarding-open');
    checkButtons(h);
    const before=h.storage.get(KEY);
    h.click('guide-skip');checkButtons(h);
    assert.match(a.ui.activeDialog.body,/建议先完成教程/);
    assert.equal(a.ui.activeDialog.cancel,'继续教程');assert.equal(a.ui.activeDialog.action,'确认跳过');
    assert.deepEqual(Array.from(a.ui.buttons,b=>b.id),['dialog-scrim','dialog-cancel','dialog-submit']);
    h.click('dialog-cancel');assert.equal(h.storage.get(KEY),before);
    assert.equal(a.screen,open?'courtGuide':'menu');assert.ok(a.guideState.required);
    if(!open)assert.equal(a.guideCue,'welcome');
    h.click('guide-skip');h.click('dialog-submit');
    assert.equal(a.screen,'menu');assert.ok(!a.guideCue);assert.ok(!a.ui.activeDialog);
    const saved=JSON.parse(h.storage.get(KEY));
    assert.ok(saved.seen&&saved.skipped&&!saved.required&&!saved.graduated);
    assert.deepEqual(saved.route,{stage:0,step:0});
    assert.equal(Object.keys(h.YY.Journey.data.lessons).length,0);
    h.click('battle');h.click('ai');assert.equal(a.screen,'ai');
    const again=loadGame({storage:h.storage,firstVisit:true});t.after(()=>again.app.destroy());
    assert.ok(!again.app.guideCue);assert.equal(again.app.guideState.required,false);
    again.click('onboarding-open');again.click('guide-start');assert.equal(again.app.guideCue,'settingsDoor');
  }
});
test('skip from practice pause keeps the last real checkpoint and clears the training session',t=>{
  const h=loadGame({firstVisit:true}),a=h.app;t.after(()=>a.destroy());
  openMove(h);play(h,p=>p.step==='left');
  a.togglePause();h.click('guide-skip');h.click('dialog-cancel');
  assert.equal(a.screen,'pause');assert.equal(a.practice.step,'left');assert.ok(a.paused);
  h.click('guide-skip');h.click('dialog-submit');
  assert.equal(a.screen,'menu');assert.equal(a.mode,'attract');assert.ok(!a.paused&&!a.practice&&!a.academy);
  assert.deepEqual(JSON.parse(h.storage.get(KEY)).route,{stage:0,step:1});
  assert.ok(!h.YY.Journey.data.lessons.move);
  h.click('onboarding-open');h.click('guide-start');assert.equal(a.practice.step,'left');
});
test('invitations enter lobby or bookings directly and a bypassed tour can be resumed voluntarily',t=>{
  for(const query of [{room:'QXRX'},{booking:'1'}]){
    const storage=new Map([[KEY,JSON.stringify({required:true,started:true,route:{stage:ROUTE.length,step:0}})]]);
    const h=loadGame({storage,wxOverrides:{getLaunchOptionsSync:()=>({query})}}),a=h.app;t.after(()=>a.destroy());
    assert.equal(a.screen,query.room?'lobby':'bookings');
    assert.equal(a.guideState.required,false);
    assert.equal(a.guideState.skipped,true);
    if(query.booking)assert.equal(a.bookings.tab,'mine');
    const again=loadGame({storage,firstVisit:true});t.after(()=>again.app.destroy());
    assert.equal(again.app.screen,'menu');assert.ok(!again.app.guideCue);
    again.click('onboarding-open');assert.equal(again.app.guideState.tour,0);
    again.click('guide-focus-alt');assert.equal(again.app.guideTab,'match');
    again.click('back');again.click('onboarding-open');tour(again);
    assert.equal(again.app.screen,'menu');assert.equal(JSON.parse(storage.get(KEY)).skipped,false);
  }
});
test('each directory entry opens its real screen and returns on small landscape, phone and tablet',t=>{
  for(const [width,height] of [[568,320],[844,390],[1024,768]]){
    const h=loadGame({width,height,safe:true,storage:new Map([[KEY,'{"seen":true,"route":{"stage":0,"step":0}}']])}),a=h.app;t.after(()=>a.destroy());
    checkButtons(h);h.click('onboarding-open');
    for(const tab of ['route','advanced','directory']){h.click('guide-tab-'+tab);checkButtons(h);}
    for(const id of ['tournament','battle','friend','academy','practice','team','gear','account']){
      h.click('guide-module-'+id);assert.equal(a.guideDestination,id);
      h.click('guide-visit');assert.equal(a.screen,id);
      h.click('back');assert.equal(a.screen,'courtGuide');assert.equal(a.guideTab,'directory');
    }
    assert.deepEqual(JSON.parse(h.storage.get(KEY)).route,{stage:0,step:0});
  }
});
test('both real movement and shot schemes teach a legal serve, five distinct strokes, an energy cast and a saved loadout',t=>{
  for(const stick of [false,true]){
    const h=loadGame({firstVisit:true,width:667,height:375,safe:true}),a=h.app;t.after(()=>a.destroy());
    Object.assign(a.settings,{shotControl:stick?'swipe':'tap',courtMode:'3d',target:15});
    const trainCfg=JSON.stringify(a.trainCfg),shots=new Set(),coachStrokes=[];
    openMove(h,stick?'stick':'pad');
    for(const [stage,lesson] of ROUTE.slice(0,3).entries()){
      if(stage)h.click('guide-start');
      assert.equal(a.academy.id,lesson.id);assert.equal(h.YY.cleanCourtMode(a.match.courtMode),'2d');
      const pr=a.practice,receive=pr.onEvent;
      assert.ok(a.match.sparring&&a.match.looks[1]);assert.equal(a.match.names[1],a.match.looks[1].name);
      pr.onEvent=function(e){
        if(e.type==='hit'&&e.p===0&&!e.device)shots.add(e.shot);
        if(e.type==='hit'&&e.p===1){
          assert.ok(!e.feed);assert.ok(a.match.players[1].swing?.contact);
          coachStrokes.push(e.shot);
        }
        receive.call(this,e);
      };
      play(h);
      assert.deepEqual(JSON.parse(h.storage.get(KEY)).route,{stage:stage+1,step:0});
    }
    for(const shot of ['sserve','clear','drop','tumble','drive','smash'])assert.ok(shots.has(shot),shot);
    assert.ok(coachStrokes.length>=7);
    assert.ok(h.YY.Journey.data.lessons.move);assert.ok(h.YY.Journey.data.lessons.energy);
    assert.equal(Object.keys(h.YY.Journey.data.lessons).length,2);
    assert.equal(a.screen,'menu');assert.equal(a.guideCue,'teamDoor');
    const me=a.myChar(),char=h.YY.char(me),before=Array.from(h.YY.Profile.kit(me));
    h.click('profile-card');h.click('passive-info');assert.equal(a.ui.info.id,char.passive);
    if(stick){h.click('gallery-skill-demo');h.click('demo-play');assert.equal(a.ui.info.paused,true);}
    h.click('skill-info-close');assert.equal(a.guideState.route.step,1);
    h.click('kit-info-'+char.acts[0]);assert.equal(a.ui.picker.char,me);
    h.click('kit-slot-0');const other=char.acts.find(s=>!before.includes(s));
    h.click('pick-'+other);assert.deepEqual(Array.from(h.YY.Profile.kit(me)),before);
    h.click('pick-info-'+other);assert.equal(a.ui.info.id,other);h.click('skill-info-close');assert.ok(a.ui.picker);
    h.click(stick?'guide-focus-alt':'kit-ok');
    assert.deepEqual(Array.from(h.YY.Profile.kit(me)),stick?before:[other,before[1]]);
    assert.equal(a.screen,'courtGuide');assert.equal(a.guideState.route.stage,4);
    h.click('guide-start');assert.equal(a.academy.id,'longRacket');play(h);
    assert.equal(a.guideCue,'tour');assert.equal(a.guideState.route.stage,ROUTE.length);
    tour(h);assert.equal(a.screen,'menu');h.click('onboarding-open');assert.equal(a.guideTab,'match');
    assert.ok(a.ui.buttons.find(b=>b.id==='guide-play-match').disabled);
    h.click('guide-rival-canglan');h.click('guide-play-match');assert.equal(a.mode,'ai');assert.equal(a.level,'easy');assert.equal(h.YY.cleanCourtMode(a.match.courtMode),'2d');
    assert.deepEqual(Array.from(a.match.battleMeta.chars),[me,'canglan']);
    assert.equal(a.match.opt.target,7);assert.equal(a.settings.courtMode,'3d');assert.equal(a.settings.target,15);assert.equal(JSON.stringify(a.trainCfg),trainCfg);
    a.togglePause();h.click('restart');assert.equal(a.academyMatchBack,'courtGuide');assert.equal(a.match.battleMeta.chars[1],'canglan');
    a.togglePause();h.click('quit');assert.equal(a.screen,'courtGuide');assert.equal(a.guideTab,'match');h.click('guide-tab-route');h.click('guide-replay');h.click('settings');h.click('movectl-pad');
    assert.equal(a.practice.step,'right');assert.ok(h.YY.Journey.data.lessons.energy);
  }
});
test('the first serve accepts short, long and drive via their actual touch buttons',t=>{
  for(const [key,shot] of [['drop','sserve'],['clear','lserve'],['smash','drive']]){
    const h=loadGame(),a=h.app;t.after(()=>a.destroy());
    a.startLesson('openingRally',0,true);
    press(h,key);play(h,p=>p.phase==='feedback');
    assert.equal(a.practice.hit?.shot,shot);assert.equal(a.practice.retry,false);
  }
});
test('guided notes leave real choices uncovered across safe areas, empty loadouts and a restart after reading',t=>{
  for(const [width,height] of [[568,320],[844,390],[1024,768]]){
    const storage=new Map([[KEY,JSON.stringify({seen:true,route:{stage:3,step:0}})]]);
    const h=loadGame({firstVisit:true,width,height,safe:true,storage}),a=h.app;
    t.after(()=>a.destroy());
    const me=a.myChar(),c=h.YY.char(me);
    h.YY.Profile.setKit(me,[null,null]);h.click('onboarding-open');h.click('guide-start');
    function noteFits(game){
      const u=game.app.ui,rect=u.rect;let box;
      u.rect=function(x,y,w,h,fill,...args){if(fill==='#f8edd7')box={x,y,w,h};return rect.call(this,x,y,w,h,fill,...args);};
      try{u.draw();}finally{u.rect=rect;}
      assert.ok(box,'a coaching note is visible');
      assert.ok(box.x>=0&&box.y>=u.capB&&box.x+box.w<=u.W&&box.y+box.h<=u.H);
      for(const id of game.app.guideInstruction().ids){
        const b=u.buttons.find(b=>b.id===id);
        assert.ok(b&&(box.x+box.w<=b.x||b.x+b.w<=box.x||box.y+box.h<=b.y||b.y+b.h<=box.y),id+' is covered');
      }
    }
    noteFits(h);h.click('profile-card');noteFits(h);h.click('passive-info');h.click('skill-info-close');
    const resumed=loadGame({firstVisit:true,width,height,safe:true,storage});t.after(()=>resumed.app.destroy());
    resumed.click('onboarding-open');resumed.click('guide-start');resumed.click('profile-card');
    assert.equal(resumed.app.guideCue,'active');noteFits(resumed);
    resumed.click('kit-info-'+c.acts[1]);noteFits(resumed);
    resumed.click('pick-'+c.acts[1]);noteFits(resumed);resumed.click('kit-ok');
    assert.deepEqual(Array.from(resumed.YY.Profile.kit(me)),[c.acts[1],null]);
    resumed.click('guide-tab-advanced');enterElective(resumed,'gear');resumed.app.togglePause();resumed.click('quit');
    assert.equal(resumed.app.guideTab,'advanced');assert.equal(resumed.app.guideState.electiveDone.gear,false);
    resumed.click('guide-duel');noteFits(resumed);resumed.click('battle');noteFits(resumed);
  }
});
test('optional lessons and equipment can be revisited and quick duel uses both real lobby entrances',t=>{
  const h=loadGame({storage:new Map([[KEY,'{"seen":true,"route":{"stage":0,"step":0}}']])}),a=h.app;t.after(()=>a.destroy());
  h.click('onboarding-open');h.click('guide-tab-advanced');
  for(const id of ['stamina','timing','placement']){
    enterElective(h,id);play(h,p=>p.ok===1);
    a.togglePause();h.click('quit');assert.equal(a.guideTab,'advanced');
    enterElective(h,id);assert.equal(a.practice.ok,1);play(h);
    assert.ok(h.YY.Journey.data.lessons[id]);assert.equal(a.screen,'courtGuide');
  }
  const gear={...h.YY.Profile.gear(a.myChar())};
  enterElective(h,'gear');a.togglePause();h.click('quit');
  assert.deepEqual({...h.YY.Profile.gear(a.myChar())},gear);assert.equal(a.guideTab,'advanced');
  assert.deepEqual(JSON.parse(h.storage.get(KEY)).route,{stage:0,step:0});
  h.click('guide-duel');assert.equal(a.screen,'menu');h.click('battle');assert.equal(a.screen,'battle');
  assert.equal(a.ui.buttons.find(b=>b.id==='ai').label,'快速对决');h.click('ai');assert.equal(a.screen,'ai');assert.ok(!a.guideCue);
});
test('real touch controls complete every guided step and independent test, with both movement schemes and both shot schemes',t=>{
  for(const stick of [false,true]){
    const h=loadGame({width:667,height:375,safe:true}),a=h.app;t.after(()=>a.destroy());
    a.settings.moveCtrl=stick?'stick':'pad';a.settings.shotControl=stick?'swipe':'tap';a.startLesson('move');
    const saved=JSON.stringify(a.trainCfg);
    for(const lesson of a.academyLessons){
      assert.equal(a.academy.id,lesson.id);
      play(h);assert.equal(a.screen,'academyComplete',lesson.id+'/'+a.practice.step+'/'+a.practice.feedback);
      assert.ok(h.YY.Journey.data.lessons[lesson.id]);
      h.click('academy-continue');
      if(lesson.id==='energy'){
        assert.equal(a.screen,'academy');assert.equal(a.academyTab,'advanced');
        assert.equal(a.suggestedLesson,'footwork');h.click('academy-start');
      }
    }
    assert.equal(a.mode,'ai');assert.equal(JSON.stringify(a.trainCfg),saved);assert.equal(a.settings.shotControl,stick?'swipe':'tap');
  }
});
test('the ball and simulation stay frozen for a wrong stroke, cancelled gesture or background interruption',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());a.startLesson('rallyPlan');play(h,p=>!!p.gate);
  assert.equal(a.practice.gate,'clear');const m=a.match,point=()=>[m.time,m.shuttle.x,m.shuttle.y,m.players[0].stamina],before=point();
  press(h,'drop');press(h,'clear');for(let i=0;i<600;i++)a.tick(h.YY.C.DT);
  assert.deepEqual(point(),before);assert.equal(a.practice.ok,0);
  press(h,'clear');a.tick(h.YY.C.DT);
  assert.match(a.practice.coachTip,/高远向上划/);
  assert.ok(a.practice.coachFor>0);
  h.events.Hide();h.events.Show({});assert.equal(a.screen,'pause');h.click('resume');
  const b=a.ui.controls.find(b=>b.action==='clear');h.touch('Start',[[2,b.x,b.y]]);h.touch('Cancel',[[2,b.x,b.y-55]]);
  a.tick(h.YY.C.DT);assert.deepEqual(point(),before);
  press(h,'clear',0,-55);a.tick(h.YY.C.DT);assert.ok(m.time>before[0]);assert.equal(a.practice.gate,null);
});

test('毛毛 offers a requested rehearsal without awarding the independent lesson',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());
  a.startLesson('timing',1);
  h.click('academy-coach');
  assert.match(a.practice.coachTip,/定格/);
  assert.equal(a.practice.rehearse,true);
  play(h,pr=>pr.phase==='assist');
  assert.equal(a.practice.phase,'assist');
  assert.equal(a.practice.ok,1);
  assert.ok(!h.YY.Journey.data.lessons.timing);
});
test('resuming a second-stage skill restores the first gate and an early independent swing cannot award completion',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());a.startLesson('placement',1);
  assert.equal(a.match.entsOf('gate').length,1);play(h);assert.equal(a.screen,'academyComplete');
  a.startLesson('timing',1);play(h,p=>p.phase==='flight');press(h,'clear');
  for(let i=0;i<400&&a.practice.phase!=='feedback';i++)a.tick(h.YY.C.DT);
  assert.equal(a.practice.retry,true);assert.equal(a.practice.ok,1);assert.ok(!h.YY.Journey.data.lessons.timing);
});

test('a missed independent timing challenge offers one frozen rehearsal and still requires a fresh unassisted hit',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());a.startLesson('timing',1);
  for(let i=0;i<3000&&a.practice.phase!=='assist';i++)a.tick(h.YY.C.DT);
  assert.equal(a.practice.phase,'assist');const time=a.match.time;
  press(h,'drop');a.tick(h.YY.C.DT);assert.equal(time,a.match.time);
  press(h,'clear');for(let i=0;i<600&&a.practice.phase!=='feedback';i++)a.tick(h.YY.C.DT);
  assert.equal(a.practice.ok,1);assert.equal(a.practice.misses,0);
  assert.ok(!h.YY.Journey.data.lessons.timing);
  play(h);assert.equal(a.screen,'academyComplete');
});

test('the long racket requires a manual angle, a real device interception and a legal landing on each checkpoint',t=>{
  const storage=new Map([[KEY,JSON.stringify({seen:true,route:{stage:4,step:0}})]]);
  let h=loadGame({firstVisit:true,storage});t.after(()=>h.app.destroy());
  h.click('onboarding-open');h.click('guide-start');
  for(const [index,name] of ['poleHigh','poleFlat'].entries()){
    const a=h.app,pr=a.practice,m=a.match,p=pr.player;
    play(h,q=>q.gate==='skill');assert.equal(pr.step,name);
    assert.ok(m.sparring);assert.equal(m.names[1],h.YY.charName('lingfeng'));
    if(index){a.ui.savedControls.solo.skill={x:1,y:0};a.ui.layoutControls();}
    const previous=[m.time,p.energy,pr.ok],b=a.ui.controls.find(b=>b.action==='skill');
    assert.equal(b.skillId,'shensuo');assert.equal(p.energy,h.YY.skillEnergyCost(p,'shensuo'));
    const hud=a.ui.academyHudLayout();assert.ok(b.cancel.y-b.cancel.r>hud.y+hud.h);
    const drag=(dx,dy)=>{h.touch('Start',[[2,b.x,b.y]]);h.touch('Move',[[2,b.x+dx,b.y+dy]]);};
    press(h,'skill');a.tick(h.YY.C.DT);press(h,'skill',-48,8);a.tick(h.YY.C.DT);
    drag(b.cancel.x-b.x,b.cancel.y-b.y);assert.ok(pr.prompt().cancelled);
    h.touch('End',[[2,b.cancel.x,b.cancel.y]]);a.tick(h.YY.C.DT);
    const g=pr.gesture,dist=Math.min(54,(a.ui.W-3-b.x)/g.dx),dx=g.dx*dist,dy=g.dy*dist;
    drag(dx,dy);assert.ok(pr.prompt().aligned);h.events.Hide();h.events.Show({});h.click('resume');a.tick(h.YY.C.DT);
    assert.deepEqual([m.time,p.energy,pr.ok],previous);assert.ok(!m.entOf('pole',0));
    drag(dx,dy);assert.ok(pr.prompt().aligned);
    const live=h.YY.skillPlacementPreview(m,p,'shensuo',a.input.aimRecords()[0].aim);
    assert.ok(Math.hypot(live.mark.x-pr.poleTarget.x,live.mark.y-pr.poleTarget.y)<.02);
    h.touch('End',[[2,b.x+dx,b.y+dy]]);a.tick(h.YY.C.DT);
    assert.ok(pr.cast);assert.equal(p.energy,0);assert.equal(pr.ok,index);
    const pole=m.entOf('pole',0);assert.ok(pole);assert.ok(Math.abs(pole.a-Math.atan2(-dy,dx))<.001);
    play(h,q=>q.phase==='feedback');assert.equal(pr.retry,false);
    assert.equal(pr.hit.skill,'shensuo');assert.ok(pr.hit.device);assert.ok(m.landMark.inB);
    if(!index){
      play(h,q=>q.step==='poleFlat');assert.deepEqual(JSON.parse(storage.get(KEY)).route,{stage:4,step:1});
      a.destroy();h=loadGame({firstVisit:true,storage});h.click('onboarding-open');h.click('guide-start');
    }else play(h);
  }
  assert.equal(h.app.guideTab,'match');assert.equal(h.app.guideState.route.stage,ROUTE.length);
});

test('graduation offers the roster, keeps the selected opponent on rematch, and replays aiming without resetting graduation',t=>{
  for(const [width,height] of [[568,320],[844,390],[1024,768]]){
    const h=loadGame({firstVisit:true,width,height,safe:true,storage:new Map([[KEY,JSON.stringify({seen:true,route:{stage:ROUTE.length,step:0}})]])}),a=h.app;
    t.after(()=>a.destroy());const saved=JSON.stringify(a.settings),me=a.myChar();
    h.click('onboarding-open');checkButtons(h);assert.ok(!a.ui.buttons.some(b=>b.id==='guide-rival-'+me));
    h.click('guide-all-rivals');h.click('roster-cancel');assert.ok(!a.guideOpponent);
    h.click('guide-all-rivals');h.click('roster-xiaohong');h.click('roster-confirm');
    assert.equal(a.guideOpponent,'xiaohong');checkButtons(h);
    h.click('guide-review-pole');assert.equal(a.academy.id,'longRacket');play(h);
    assert.equal(a.guideState.route.stage,ROUTE.length);assert.equal(a.guideTab,'match');
    h.click('guide-play-match');assert.equal(a.level,'easy');assert.equal(a.match.battleMeta.chars[1],'xiaohong');assert.ok(a.ais.length);
    assert.equal(JSON.stringify(a.settings),saved);
  }
});

test('finishing the selected easy match graduates on either result and quitting early keeps the lesson open',t=>{
  for(const winner of [0,1]){
    const storage=new Map([[KEY,JSON.stringify({seen:true,route:{stage:ROUTE.length,step:0}})]]);
    const h=loadGame({firstVisit:true,storage}),a=h.app;
    t.after(()=>a.destroy());
    a.settings.skills=false;
    const quickSetup=a.aiSetup={opp:'xingxing'};
    h.click('onboarding-open');h.click('guide-rival-canglan');h.click('guide-play-match');
    assert.equal(a.match.skillsOn,true);assert.equal(a.aiSetup,quickSetup);
    a.togglePause();h.click('quit');assert.equal(a.guideState.matchComplete,false);
    h.click('back');assert.equal(a.ui.buttons.find(b=>b.id==='onboarding-open').label,'继续教程');
    h.click('onboarding-open');h.click('guide-rival-canglan');h.click('guide-play-match');
    const m=a.match;
    m.score[winner]=6;m.shuttle.lastHitter=winner;
    m.scorePoint(winner===0?2:-2);
    for(let i=0;i<300&&m.phase!=='over';i++)a.tick(h.YY.C.DT);
    assert.equal(m.winner,winner);assert.equal(m.phase,'over');
    a.showResult(m);a.ui.draw();
    assert.ok(h.texts.includes('入门实战已完成'));
    assert.equal(JSON.parse(storage.get(KEY)).matchComplete,true);assert.equal(a.settings.skills,false);
    h.click('result-menu');h.click('back');
    const resumed=loadGame({firstVisit:true,storage});t.after(()=>resumed.app.destroy());
    assert.equal(resumed.app.ui.buttons.find(b=>b.id==='onboarding-open').label,'新手教程');
    resumed.click('onboarding-open');assert.ok(resumed.texts.includes('再约一位球友切磋'));
  }
});

test('old reading checkpoints lead straight to a court and keep earlier action checkpoints',t=>{
  const storage=new Map([[KEY,JSON.stringify({electivePages:{gear:3,timing:1},steps:{timing:1},route:{stage:2,step:0}})]]);
  const h=loadGame({storage}),a=h.app;t.after(()=>a.destroy());
  h.click('onboarding-open');h.click('guide-tab-advanced');enterElective(h,'gear');
  assert.equal(a.practice.ok,0);a.togglePause();h.click('quit');enterElective(h,'timing');
  assert.equal(a.practice.step,'independent');assert.deepEqual(JSON.parse(storage.get(KEY)).route,{stage:2,step:0});
});

test('the endurance elective follows actual spend, recovery and legal attack and can resume its final stroke',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());
  a.openOnboarding();a.startGuideElective('stamina');
  assert.equal(a.practice.startStamina,h.YY.C.STAM_MAX);
  assert.equal(a.practice.step,'attack');play(h,pr=>pr.step==='sprint');assert.ok(a.practice.player.stamina<h.YY.C.STAM_MAX);
  play(h,pr=>pr.phase==='feedback');assert.ok(a.practice.player.spent>a.practice.startSpent);
  play(h,pr=>pr.step==='economy');play(h,pr=>pr.phase==='feedback');
  assert.equal(a.practice.retry,false);assert.equal(h.YY.SHOT_CAT[a.practice.hit.shot],'drop');
  play(h,pr=>pr.step==='recover');
  assert.ok(a.practice.startStamina<h.YY.C.STAM_FRESH);
  play(h,pr=>pr.step==='matchServe');assert.ok(a.practice.pointGain>0);assert.ok(a.practice.startStamina>=h.YY.C.STAM_FRESH);
  a.togglePause();h.click('quit');assert.equal(a.guideState.electiveDone.stamina,false);
  enterElective(h,'stamina');assert.equal(a.practice.step,'matchServe');play(h);
  assert.equal(a.guideState.electiveDone.stamina,true);
  assert.equal(a.guideState.steps.staminaPlan,undefined);
});

test('all four gear pairs use real hands-on actions, controlled feeds and a safe temporary loadout',t=>{
  for(const [width,height,scheme] of [[568,320,'pad'],[844,390,'stick']]){
    const h=loadGame({width,height,safe:true}),a=h.app,Y=h.YY;
    t.after(()=>a.destroy());a.settings.moveCtrl=scheme;
    const hero=a.myChar(),original={...Y.Profile.gear(hero)},cfg=JSON.stringify(a.trainCfg);
    h.click('onboarding-open');h.click('guide-tab-advanced');enterElective(h,'gear');
    let beforeFeed;
    for(let i=0;i<8;i++){
      const pr=a.practice,d=pr.gearDrill,p=pr.player;
      assert.equal(pr.ok,i);
      const expected={...original,[d.pair.cat]:d.pair.items[i%2]};
      assert.deepEqual({...p.gear},{r:expected.racket,s:expected.shoe});
      for(const [key,v] of Object.entries(Y.buildStats({char:hero,...expected})))assert.equal(p.st[key],v,key);
      for(let k=0;k<25;k++)a.tick(Y.C.DT);
      assert.equal(pr.ok,i);assert.ok(!pr.gearDecision);
      if(pr.step!=='shoeRun'){
        play(h,q=>q.phase==='flight');const feed=[a.match.shuttle.x,a.match.shuttle.y,a.match.shuttle.vx,a.match.shuttle.vy];
        if(i%2)assert.deepEqual(feed,beforeFeed);else beforeFeed=feed;
      }
      play(h,q=>q.gearDecision);
      assert.ok(pr.gearDecision,d.pair.cat+' '+pr.phase);assert.ok(Number.isFinite(d.results[i%2])&&d.results[i%2]>0);
      if(pr.step!=='shoeRun')assert.ok(pr.hit&&!pr.hit.device&&a.match.landMark.inB);
      if(i%2){if(pr.step==='shoeRun')assert.ok(d.results[1]<d.results[0]);else assert.ok(d.results[1]>d.results[0],d.pair.cat);}
      assert.deepEqual({...Y.Profile.gear(hero)},original);assert.equal(JSON.stringify(a.trainCfg),cfg);
      const id=i%2?'gear-next':'gear-swap';
      a.ui.draw();const button=a.ui.buttons.find(b=>b.id===id);assert.ok(button);
      assert.ok(button.x+button.w<=a.ui.W&&button.y+button.h<=a.ui.H);
      const time=a.match.time;for(let k=0;k<60;k++)a.tick(Y.C.DT);assert.equal(a.match.time,time);
      h.click(id);
    }
    assert.equal(a.guideState.electiveDone.gear,true);assert.equal(a.screen,'courtGuide');assert.deepEqual({...Y.Profile.gear(hero)},original);
  }
});

test('quality practice requires moving into position, displays an actual contact grade and distinguishes a miss',t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());
  a.openOnboarding();a.startGuideElective('timing');
  const pr=a.practice;
  play(h,p=>p.gate==='position');assert.equal(pr.step,'sweet');
  play(h,p=>p.phase==='feedback');
  assert.equal(pr.retry,false);
  assert.ok(pr.feedback.startsWith(pr.hit.label+' '+Math.floor(pr.hit.q*100)+' 分'));
  play(h,p=>p.step==='independent');
  for(let i=0;i<1000&&pr.phase!=='feedback';i++)a.tick(h.YY.C.DT);
  assert.equal(pr.retry,true);assert.equal(pr.hit,null);assert.match(pr.feedback,/球擦过去/);
  assert.equal(a.guideState.electiveDone.timing,false);play(h);
  assert.equal(a.guideState.electiveDone.timing,true);
});

test('leaving between equipment swaps restores the pair with a fresh baseline on relaunch',t=>{
  const storage=new Map(),h=loadGame({storage}),a=h.app;
  t.after(()=>a.destroy());
  h.click('onboarding-open');h.click('guide-tab-advanced');enterElective(h,'gear');
  for(const button of ['gear-swap','gear-next','gear-swap']){
    play(h,p=>p.gearDecision);h.click(button);
  }
  assert.equal(a.practice.ok,3);a.togglePause();h.click('quit');assert.equal(a.guideState.steps.gearCourt,2);
  const again=loadGame({storage});t.after(()=>again.app.destroy());
  again.click('onboarding-open');again.click('guide-tab-advanced');enterElective(again,'gear');
  assert.equal(again.app.practice.ok,2);assert.equal(again.app.practice.gearDrill.pair.cat,'string');
  assert.equal(again.app.guideState.electiveDone.gear,false);
});

test('tour resumes on phones and tablets, while invitations enter lobby directly without losing tour progress',t=>{
  for (const [width,height] of [[568,320],[844,390],[932,430],[1024,768]]) {
    const storage=new Map([[KEY,JSON.stringify({required:true,route:{stage:ROUTE.length,step:0}})]]);
    const h=loadGame({storage,width,height,safe:true});t.after(()=>h.app.destroy());
    h.click('onboarding-open');h.click('battle');h.click('ai');
    const invited=loadGame({storage,width,height,safe:true,wxOverrides:{getLaunchOptionsSync:()=>({query:{room:'QXRX'}})}});t.after(()=>invited.app.destroy());
    assert.equal(invited.app.screen,'lobby');assert.equal(invited.app.guideState.tour,2);
    invited.app.net.close(); invited.app.show('menu');
    invited.click('onboarding-open');assert.equal(invited.app.guideState.tour,2);
    tour(invited);assert.equal(invited.app.screen,'menu');
    const veteran=loadGame({storage,firstVisit:true});t.after(()=>veteran.app.destroy());
    assert.ok(!veteran.app.guideCue);veteran.click('battle');assert.equal(veteran.app.screen,'battle');
  }
});

test('old quiz saves graduate on launch, including a booking notification',t=>{
  for(const check of [0,1,2]){
    const storage=new Map([[KEY,JSON.stringify({required:true,started:true,route:{stage:ROUTE.length,step:0},tour:steps.length,check})]]);
    const h=loadGame({storage,wxOverrides:{getLaunchOptionsSync:()=>({query:check?{booking:'1'}:{}})}});t.after(()=>h.app.destroy());
    assert.equal(h.app.screen,check?'bookings':'menu');assert.ok(!h.app.guideCue);
    if(check)assert.equal(h.app.bookings.tab,'mine');
    const state=JSON.parse(storage.get(KEY));
    assert.equal(state.required,false);assert.equal(state.graduated,true);assert.ok(!('check' in state));
  }
});
