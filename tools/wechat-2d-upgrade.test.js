'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{loadGame}=require('./wechat-test-harness');
const plain=x=>JSON.parse(JSON.stringify(x));
function settled(h,won=true){const a=h.app,m=a.match;m.score=won?[7,3]:[3,7];m.winner=won?0:1;m.phase='over';a.handleEvent({type:'over',winner:m.winner},m);return a.recordAIResult(m);}
test('native 2D tiers are isolated from shared constants, 3D and story and never change player physics',()=>{
 const h=loadGame(),a=h.app,Y=h.YY,original=plain(Y.AI_LEVELS),skills=plain(Y.AI_SKILL_LEVELS);assert.equal(a.quick.level,'easy');
 for(const level of['easy','normal','hard','nightmare']){a.startAI(level,{opp:'xiaohong'});const ai=a.ais[0];assert.equal(ai.nativeTier.name,a.ai2dTiers[level].name);assert.equal(a.match.players[1].st.move,Y.buildStats({char:'xiaohong',...Y.recommendedGear('xiaohong')}).move);}
 a.settings.courtMode='3d';a.startAI('easy',{opp:'xiaohong'});assert.equal(a.ais[0].nativeTier,undefined);assert.equal(a.ais[0].L.react,original.easy.react);assert.deepEqual(plain(Y.AI_LEVELS),original);assert.deepEqual(plain(Y.AI_SKILL_LEVELS),skills);a.destroy();
});
test('easy uses no attack/jump inputs and the skill gate also constrains special-character shortcuts',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;a.startAI('easy',{opp:'pupil',kit:['dixia','huanzuo']});const ai=a.ais[0],m=a.match,p=ai.p;m.phase='rally';m.shuttle.live=true;m.rally=1;p.energy=100;m.time=20;ai.update(0);
 for(let i=0;i<100;i++)assert.notEqual(ai.decideShot({band:'smash',y:3,x:1}), 'smash');ai.press('smash');ai.press('jump');assert.ok(m.inputs[1].presses.every(e=>!['smash','jump'].includes(e.btn)));
 assert.equal(ai.castId('dixia'),false);m.rally=4;m.time=40;assert.equal(ai.castId('dixia'),true);assert.equal(ai.castId('huanzuo'),false,'one queued proposal per decision');p.skillCd=.2;ai.update(0);p.skillCd=0;m.time=60;assert.equal(ai.castId('huanzuo'),false,'per-point budget');
 m.score=[1,0];ai.update(0);m.time+=13;assert.equal(ai.castId('huanzuo'),true);a.destroy();
});
test('each course and skill classroom starts on its designated court with unchanged saved selections',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;const sel=plain(Y.Profile.sel),kits=plain(Y.Profile.d.kits);a.settings.shotControl='swipe';
 for(const l of a.academyLessons){a.startLesson(l.id);assert.equal(a.match.courtMode==='3d',l.mode==='3d');assert.equal(a.screen,null);assert.ok(a.academy);assert.ok(a.practice);h.frames(3);a.quit();assert.equal(a.settings.shotControl,'swipe');}
 for(const c of Y.CHARS)for(const id of c.acts){a.startWorkshop(c.id,id);assert.ok(a.match.players[0].kit.act.includes(id));assert.equal(a.academy.skill,id);assert.ok(a.match.skillsOn);h.frames(2);}
 assert.deepEqual(plain(Y.Profile.sel),sel);assert.deepEqual(plain(Y.Profile.d.kits),kits);a.destroy();
});
test('collection counts only finished registered 2D matches, is idempotent and retains legacy titles, loadouts and lessons',()=>{
 const storage=new Map(),h=loadGame({storage}),a=h.app,Y=h.YY,J=Y.Journey;
 a.startAI('easy',{opp:'ranran'});const m=a.match;assert.equal(a.recordAIResult(m),null);assert.equal(J.data.stats.games||0,0);
 const result=settled(h,false);assert.equal(J.data.stats.games,1);assert.ok(J.has('first-game'));assert.equal(J.has('easy-win'),false);assert.equal(a.recordAIResult(m),result);assert.equal(J.data.stats.games,1);
 a.startAI('normal',{opp:'xiaohong'});settled(h,true);assert.ok(J.has('normal-win'));assert.ok(Y.AIChallenge.has('first-win'));J.track('all-rivals');assert.ok(Y.AIChallenge.equip('journey-normal-win'));J.finishLesson('serve');Y.Profile.setGear('ranran',{racket:'r_silk'});
 const equipped=Y.AIChallenge.equipped().id;Y.Profile.resetStory();assert.equal(Y.AIChallenge.equipped().id,equipped);a.destroy();
 const next=loadGame({storage});assert.equal(next.YY.AIChallenge.equipped().id,equipped);assert.equal(next.YY.Journey.data.tracked,'all-rivals');assert.equal(next.YY.Journey.data.stats.games,2);assert.ok(next.YY.Journey.data.lessons.serve);assert.ok(next.YY.AIChallenge.has('first-win'));next.app.destroy();
});
test('cloud schema round-trips bounded journey counters and titles; unknown and malformed fields cannot become rewards',()=>{
 const h=loadGame(),Y=h.YY,J=Y.Journey;const bad=J.clean({lessons:{move:1,bad:2},stats:{games:-1,linked:NaN,nightmareWins:1e15},heroes:{bad:{games:2},ranran:{games:'3',seal:'yes'}},unlocked:{bad:2},equipped:'bad',rivals:['bad','ranran','ranran'],venues:['bad']});
 assert.equal(bad.stats.games,0);assert.equal(bad.stats.linked,0);assert.equal(bad.unlocked.bad,undefined);assert.deepEqual(plain(bad.rivals),['ranran']);assert.equal(bad.heroes.ranran.seal,false);
 J.finishLesson('move');Y.AIChallenge.equip('journey-first-step');const clean=Y.CloudSave.clean({profile:Y.Profile.d,settings:h.app.settings});assert.equal(clean.profile.aiChallenges.journey.equipped,'first-step');assert.ok(clean.profile.aiChallenges.journey.lessons.move);h.app.destroy();
});
test('touch targets in academy, collection and 2D quick battle fit phone/tablet safe areas',()=>{
 for(const[width,height]of[[568,320],[667,375],[844,390],[932,430],[1024,768]]){const h=loadGame({width,height,safe:true}),a=h.app;
  for(const screen of['academy','collection','ai'])for(const mode of screen==='academy'?['core','advanced','heroes','practice']:screen==='collection'?h.YY.Journey.groups.map(g=>g.id):['easy','normal','hard','nightmare']){
   a.academyTab=mode;a.collectionGroup=mode;if(screen==='ai')a.quick.level=mode;a.show(screen);a.ui.draw();const buttons=a.ui.buttons.filter(b=>!b.disabled&&b.w>0&&b.h>0);
   for(const b of buttons)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+1&&b.y+b.h<=a.ui.H+1,screen+'/'+mode+'/'+b.id);
   for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const x=buttons[i],y=buttons[j];assert.ok(!(x.x<y.x+y.w-.5&&y.x<x.x+x.w-.5&&x.y<y.y+y.h-.5&&y.y<x.y+x.h-.5),screen+': '+x.id+'/'+y.id);}
  }a.destroy();
 }
});

test('temporary teaching controls cannot overwrite saved preferences, and 3D challenge routing stays unchanged',()=>{
 const h=loadGame(),a=h.app;a.settings.shotControl='swipe';a.saveSettings();a.startLesson('shots');assert.equal(a.ui.controls.find(b=>b.id==='clear').aim,'shot');assert.equal(a.account.capture().settings.shotControl,'swipe');a.saveSettings();assert.equal(JSON.parse(h.storage.get('yuyue.settings')).shotControl,'swipe');a.quit();assert.equal(a.settings.shotControl,'swipe');
 a.settings.courtMode='3d';a.openAIChallenges('battle');assert.equal(a.screen,'challenges');a.settings.courtMode='2d';a.openAIChallenges('battle');assert.equal(a.screen,'collection');a.destroy();
});
test('an older client upload preserves new cloud collection progress and retry idempotency',async t=>{
 const{Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store'),{YY}=require('../server/rooms');
 const svc=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'journey-save',key:'test'})});t.after(()=>svc.close());const login=await svc.login('test'),session=await svc.authenticate(login.token),save=YY.CloudSave.clean(null);
 save.profile.aiChallenges.journey.lessons.move=1700000000000;const first=await svc.write(session,{baseRevision:0,save});assert.equal(first.revision,1);
 const legacy=plain(first.save);delete legacy.profile.aiChallenges.journey;legacy.profile.stages['1-1']=2;const next=await svc.write(session,{baseRevision:1,save:legacy});assert.equal(next.save.profile.aiChallenges.journey.lessons.move,1700000000000);assert.equal(next.revision,2);
 assert.equal((await svc.write(session,{baseRevision:1,save:legacy})).revision,2);
});

test('a workshop requires a manual legal return after its successful cast, never a prior return or device auto-hit',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;a.startWorkshop('dingding','shensuo');const pr=a.practice,m=a.match;
 const land=()=>{pr.fed=true;pr.onEvent({type:'pland',x:3,inB:true,netHit:false,hitter:0});};
 pr.onEvent({type:'hit',p:0,shot:'clear',name:'高远',label:'好球'});land();assert.ok(pr.ok>0);assert.equal(pr.done,false);
 pr.onEvent({type:'skill',p:0,id:'shensuo'});assert.equal(pr.done,false);
 pr.onEvent({type:'hit',p:0,device:true,shot:'clear',name:'长拍',label:'好球'});land();assert.equal(pr.done,false);
 pr.onEvent({type:'hit',p:0,shot:'clear',name:'高远',label:'好球'});land();assert.equal(pr.done,true);a.tick(Y.C.DT);assert.ok(Y.Journey.data.workshops.shensuo);a.destroy();
});
test('collection excludes out balls, device returns and fake hits, and records a legal touch only once',()=>{
 const h=loadGame(),a=h.app,J=h.YY.Journey;a.startAI('normal',{opp:'ranran'});const m=a.match;
 for(const extra of[{device:true},{dirty:12},{serve:true}]){m.shuttle.lastHitter=0;m.shuttle.crossedNet=true;J.event(m,{type:'hit',p:0,shot:'net',...extra});J.event(m,{type:'point',inB:true,winner:0,kind:'winner',rally:1});}
 for(let i=0;i<5;i++){m.shuttle.lastHitter=0;m.shuttle.crossedNet=false;J.event(m,{type:'hit',p:0,shot:'net'});m.shuttle.crossedNet=true;J.event(m,{type:'flight'});J.event(m,{type:'point',inB:false,winner:1,kind:'out',rally:1});}
 m.shuttle.lastHitter=0;m.shuttle.crossedNet=false;J.event(m,{type:'hit',p:0,shot:'net'});m.shuttle.crossedNet=true;J.event(m,{type:'flight'});J.event(m,{type:'flight'});J.event(m,{type:'point',inB:true,winner:0,kind:'winner',rally:8});
 const r=settled(h,true);assert.equal(r.journey.hits,1);assert.equal(J.data.stats.netPoints,1);assert.ok(J.has('rally-eight'));assert.equal(J.data.heroes.lingfeng?.seal||false,false);a.destroy();
});
