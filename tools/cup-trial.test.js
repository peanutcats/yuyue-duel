'use strict';
const legacy=require('./cup-legacy-fixture');
const test=require('node:test'), assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const plain=v=>JSON.parse(JSON.stringify(v));

function takeGold(R,data,run){
  if(R.rewardType(run)!=='gold')return;
  const hand=R.hand(run);assert.equal(new Set(hand).size,3);assert.ok(hand.every(id=>run.rulesVersion===5?R.describe(id,run).tier>=1:R.cards[id].kind==='金色'));
  assert.ok(R.pick(data,run,run.results.length,hand[0]));
}
function completeMatch(h,win=true) {
  const {app:a}=h,m=a.match,n=m.opt.target;
  m.score=win?[n,2]:[1,n];m.winner=win?0:1;m.phase='over';
  a.recordAIResult(m);a.recordAIResult(m);a.showResult(m);
  assert.equal(a.screen,'result');
  if(h.YY.CupTrial.gate(m.tournament.run,m.tournament.index+1)){
    a.ui.draw();
    h.frames(1,1200);
  }
  h.click('result-menu');
}
function serve(h) {
  h.click('cup-play');
  if(!h.app.ui.cupToss)return;
  h.click('cup-toss-head');h.frames(140);
  if(h.app.ui.cupToss.phase==='won')h.click('cup-toss-serve');
  h.click('cup-toss-go');
}
for(const [mode,medal] of [['2d',false],['3d',true]]) test('nine 2D trial rounds from enrollment to trophy with '+mode+' preferred',t=>{
  const h=loadGame({width:667,height:375,safe:true}),a=h.app,Y=h.YY,R=Y.CupTrial,T=Y.Tournament,data=Y.Profile.d.tournament;
  t.after(()=>a.destroy());
  assert.deepEqual(plain(R.roster(data.progress)),['dingding','canglan','lingfeng']);
  assert.equal(Y.Profile.choose('char','tianchu'),false);a.setCourtMode(mode);h.click('tournament');
  assert.equal(a.cupFormat,'trial');assert.equal(a.cupEntrant().hero,'dingding');
  h.click('cup-hero');h.click('roster-filter-控场');h.click('roster-muqiu');
  assert.equal(a.ui.buttons.find(b=>b.id==='roster-confirm').disabled,true);
  assert.ok(h.texts.some(s=>s.includes('携带契约卡')));
  h.click('roster-filter-全部');h.click('roster-dingding');h.click('roster-confirm');
  h.click('cup-starter');h.click('cup-start-youyou');h.click('cup-starter-done');
  if(medal)h.click('cup-medal');
  const originalGear=plain(Y.Profile.gear('dingding')), originalKit=plain(Y.Profile.kit('dingding'));
  h.click('cup-draw');h.click('cup-skip');
  const run=data.run;
  assert.equal(run.court,'2d');assert.equal(a.settings.courtMode,'2d');
  assert.equal(run.hero,'dingding');assert.equal(run.build.starter,medal?null:'youyou');
  assert.equal(run.build.medal,medal);
  assert.equal(T.enroll(data,{series:'open',format:'trial',hero:'tianchu',court:mode}),null);
  for(let i=0;i<9;i++){
    if(i){
      const hand=plain(R.hand(run));
      assert.equal(new Set(hand).size,3);assert.ok(hand.every(id=>R.describe(id,run).desc));
      assert.equal(T.toss(run,i,'head'),null);assert.equal(T.settle(data,{tournament:{run,index:i},phase:'over',score:[7,1],winner:0}),false);
      if(i===1){
        h.click('cup-redraw');
        assert.notDeepEqual(plain(R.hand(run)),hand);
        assert.equal(R.redraw(run,i),false);
        const reloaded=loadGame({storage:h.storage});
        try{
          const saved=reloaded.YY.Profile.d.tournament;
          assert.deepEqual(plain(saved),plain(data));
          assert.deepEqual(plain(reloaded.YY.CupTrial.hand(saved.run)),plain(R.hand(run)));
          reloaded.app.openTournament();reloaded.click('cup-reward-0');reloaded.click('cup-take');
          assert.equal(saved.run.build.picks.length,1);
        }finally{reloaded.app.destroy();}
      }
      assert.ok(R.hand(run).every(id=>Number.isInteger(R.describe(id,run).tier)));
      h.click('cup-reward-'+(i===1?0:2));h.click('cup-take');
      assert.equal(run.build.picks.filter(p=>!p.gold).length,i);
      if(R.rewardType(run)==='gold'){h.click('cup-reward-0');h.click('cup-take');}
      assert.equal(R.pick(data,run,i,hand[0]),false);
    }
    if(R.relics.offer(run))h.click('cup-market-skip');
    if(R.isFork(run,i)){
      a.ui.draw();assert.equal(a.ui.buttons.find(b=>b.id==='cup-play').disabled,true);
      h.click('cup-lane-club');const club=R.stage(run,i).opponent;h.click('cup-lane-elite');
      assert.notEqual(R.stage(run,i).opponent,club);
    }
    h.click('cup-kit');h.click('back');h.click('cup-board');h.click('back');
    serve(h);
    const m=a.match,p=m.players[0],op=m.players[1],s=R.stage(run,i);
    assert.equal(m.opt.target,i%3===2?15:7);assert.equal(m.courtMode||'2d','2d');
    assert.equal(m.battleMeta.chars[1],s.opponent);
    if(R.isFork(run,i))assert.equal(R.chooseLane(run,i,'club'),false);
    if(i===0){
      assert.deepEqual(plain(p.kit.act),medal?[null,null]:['youyou',null]);
      assert.equal(p.passive,medal?null:Y.char('dingding').passive);
      if(medal){assert.equal(p.gear,null);assert.ok(Object.values(p.st).every(v=>v===1));assert.equal(m.useSkill(p,0,{}),false);}
      else assert.equal(p.gear.r,originalGear.racket);
      assert.equal(op.kit.act.filter(Boolean).length,1);
      a.togglePause();h.click('quit');h.click('dialog-cancel');h.click('resume');assert.equal(a.match,m);assert.equal(run.results.length,0);
    }
    if(i===1){assert.equal(p.kit.act.filter(Boolean).length,medal?1:2);assert.equal(p.passive,Y.char('dingding').passive);}
    if(s.secondStyle){
      const key=s.boss.shift===2?'power':'move',factor=run.rulesVersion===5?1:key==='power'?1.15:1.12,speed=op.st[key];m.score=[8,4];a.handleEvent({type:'point',winner:0,loser:1,x:1,rally:3,reason:'得分'},m);
      assert.equal(op.st[key],speed*factor);assert.equal(a.ais[0].style.name,s.secondStyle.name);
      a.handleEvent({type:'point',winner:0,loser:1,x:1,rally:3,reason:'得分'},m);assert.equal(op.st[key],speed*factor);
    }
    completeMatch(h);
    assert.equal(run.results.length,i+1);
    assert.deepEqual(plain(T.clean(plain(data))),plain(data));
  }
  if(R.rewardType(run)==='gold'){h.click('cup-reward-1');h.click('cup-take');}
  assert.equal(T.view(run).rank,1);assert.equal(R.pending(run),false);assert.equal(data.progress.best,9);
  assert.equal(data.progress.elites,T.view(run).rounds.filter(r=>r.stage.elite).length);assert.equal(data.progress.bosses,3);assert.equal(data.progress.braveCrowns,Number(medal));
  assert.equal(data.records.rookie.log[0].path.length,9);
  assert.equal(data.records.rookie.log[0].medal===true,medal);assert.equal(data.records.rookie.crowns.trial,1);
  assert.equal(R.goal(data.progress,'tianchu').open,medal);
  assert.deepEqual(plain(Y.CloudSave.clean(a.account.capture()).profile.tournament),plain(data));
  h.click('cup-cabinet');h.click('cup-shelf-0');h.frames(100);h.click('cup-cabinet-close');h.click('back');
  h.click('cup-new');assert.equal(data.run,null);assert.equal(Y.Profile.sel.char,'dingding');
  assert.deepEqual(plain(Y.Profile.gear('dingding')),originalGear);assert.deepEqual(plain(Y.Profile.kit('dingding')),originalKit);
});

test('trial entry and skill preview use 2D, and an old 3D trial resumes with its original hand',t=>{
  const h=loadGame({width:1024,height:768}),a=h.app,Y=h.YY,T=Y.Tournament,R=Y.CupTrial;
  t.after(()=>a.destroy());
  a.setCourtMode('3d');h.click('tournament');
  const visible=id=>{a.ui.draw();return a.ui.buttons.some(b=>b.id===id);};
  assert.equal(visible('court-mode-3d'),false);
  h.click('cup-hero');h.click('roster-dingding');h.click('roster-skill-shensuo');
  assert.equal(a.ui.info.mode,'2d');assert.equal(visible('skill-info-mode-3d'),false);
  h.click('skill-try');assert.equal(a.match.courtMode||'2d','2d');
  a.quit();assert.equal(a.screen,'tournament');assert.equal(a.ui.info.mode,'2d');
  assert.equal(visible('skill-info-mode-3d'),false);
  h.click('skill-info-close');h.click('roster-confirm');
  h.click('cup-format-eight');assert.equal(visible('court-mode-3d'),false);
  h.click('cup-format-trial');assert.equal(visible('court-mode-3d'),false);
  h.click('cup-draw');h.click('cup-skip');
  const data=Y.Profile.d.tournament,run=data.run;
  assert.ok(T.settle(data,{tournament:{run,index:0},phase:'over',score:[7,3],winner:0}));
  assert.ok(R.redraw(run,1));
  const expected=plain(data),hand=plain(R.hand(run));
  run.court='3d';Y.Profile.save();
  assert.deepEqual(plain(Y.CloudSave.clean({profile:Y.Profile.d}).profile.tournament),expected);
  const restarted=loadGame({storage:h.storage});t.after(()=>restarted.app.destroy());
  const saved=restarted.YY.Profile.d.tournament;
  assert.deepEqual(plain(saved),expected);
  assert.deepEqual(plain(restarted.YY.CupTrial.hand(saved.run)),hand);
  assert.equal(restarted.app.settings.courtMode,'2d');
});

test('only eligible, distinct cards can be claimed; failed runs and withdrawals keep earned qualifications',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial,T=Y.Tournament;t.after(()=>h.app.destroy());
  assert.deepEqual(new Set(R.orderedIds()),new Set(Array.from(Y.CHARS,c=>c.id)));
  const cfg={rulesVersion:4,series:'rookie',format:'trial',hero:'xiaohong',court:'2d',starter:'fanshe',medal:false};
  const blank=T.empty();
  assert.equal(T.enroll(blank,{...cfg,hero:'tianchu',starter:'jingxiang'}),null);
  assert.equal(T.enroll(blank,{...cfg,starter:'jindou'}),null);
  const variety=new Set();
  for(let seed=1;seed<=32;seed++){
    const data=T.empty();data.progress.inherited=['xiaohong'];const run=T.enroll(data,cfg);run.seed=seed;
    for(let i=0;i<9;i++){
      if(R.isFork(run,i))assert.equal(R.chooseLane(run,i,seed%2?'elite':'club'),true);
      const target=T.targetOf(run,i),m={tournament:{run,index:i},score:[target,0],winner:0,phase:'over'};
      assert.equal(T.settle(data,m),true);assert.equal(T.settle(data,m),false);
      if(i===8){takeGold(R,data,run);break;}
      const hand=R.hand(run);
      assert.equal(hand.length,3);assert.equal(new Set(hand).size,3);
      assert.ok(hand.every(key=>typeof key==='string'&&!run.build.picks.some(p=>p.id===key)));
      if(i===0)variety.add(hand.join('/'));
      assert.equal(R.pick(data,run,i+1,'invented'),false);
      assert.equal(R.pick(data,{...run},i+1,hand[0]),false);
      if(R.stage(run,i).elite||R.stage(run,i).boss)assert.equal(R.describe(hand[2],run).kind,'珍藏');
      assert.ok(R.pick(data,run,i+1,hand[seed%4===0?0:2]));
      takeGold(R,data,run);assert.ok(R.buildOf(run).skills.length<=2);
    }
  }
  assert.ok(variety.size>20);
  const data=T.empty();data.progress.inherited=['xiaohong'];const run=T.enroll(data,cfg);
  T.settle(data,{tournament:{run,index:0},score:[7,1],winner:0,phase:'over'});
  const hand=R.hand(run);R.pick(data,run,1,hand[2]);takeGold(R,data,run);R.chooseLane(run,1,'club');
  assert.equal(T.settle(data,{tournament:{run,index:1},score:[0,7],winner:1,phase:'over'}),true);
  assert.equal(T.view(run).rank,-1);assert.deepEqual(plain(R.hand(run)),[]);
  const bad=plain(data);bad.run.build.picks[0].id='invented';
  const restored=T.clean(bad).run;assert.equal(restored.results.length,1);assert.deepEqual(plain(R.hand(restored)),plain(hand));
  data.run=null;assert.equal(data.progress.routeWins,1);assert.equal(R.goal(data.progress,'bobo').open,false);assert.equal(R.goal(data.progress,'muqiu').open,false);assert.equal(R.goal(data.progress,'lingfeng').open,true);
  assert.equal(T.enroll(data,{...cfg}).build.picks.length,0);
});

for(const court of ['2d'])test(court+' on-court passives use actual contacts and paid skill activations, with bounded effects',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial;t.after(()=>h.app.destroy());
  const data=Y.Tournament.empty();data.progress.inherited=['xiaohong'];const run=legacy(Y.Tournament.enroll(data,{series:'open',format:'trial',hero:'xiaohong',court,starter:'fanshe',medal:true}));
  const prizeIds=['learn:fanshe','thrift:fanshe','follow:fanshe','cut','leaf','frost','sparkDebt','glass'];
  run.build.picks=prizeIds.map((id,i)=>({id,round:i+1}));
  const kit=R.loadout(run,{}),m=Y.createMatch({courtMode:court,skills:[kit.skill,Y.skillSet('dingding')],stats:[kit.stats],random:()=>0});
  const p=m.players[0],o=m.players[1];attach(Y,m,run);
  assert.equal(p.st.power,1.23);assert.equal(p.st.reach,.88);assert.equal(o.st.power,1);
  assert.equal(Y.skillEnergyCost(p,'fanshe'),Math.ceil(Y.SKILLS.fanshe.cost*.75));
  p.energy=100;assert.ok(m.useSkill(p,0,{aim:0}));assert.equal(p.energy,100-Math.ceil(Y.SKILLS.fanshe.cost*.75));
  m.phase='rally';
  function hit(random,actor=p,ctx={},ownBall=false) {
    m.opt.random=()=>random;actor.x=actor.side*1.6;actor.stamina=80;
    Object.assign(m.shuttle,{x:actor.x,y:1.48,z:0,vx:actor.dir*6,vy:4,vz:0,live:true,held:false,netHit:false,crossedNet:!ownBall,lastHitter:ownBall?actor.idx:1-actor.idx,selfToss:-1,oppQ:1,ctl:null,shot:'drive'});
    actor.swing={btn:'drop',t:Y.C.SW_SWEET,dur:.45,style:'net',kind:'side'};
    const before=m.events.length;
    m.afterHit(actor,{type:'net',vx:actor.dir*6,vy:4,vz:0},.9,ctx);
    return m.events.slice(before).filter(e=>e.type==='cupProc');
  }
  assert.equal(hit(0,p,{device:true},true).length,0);
  assert.equal(hit(0,p,{serve:true}).length,0);
  assert.equal(hit(0,o).length,0);
  assert.match(hit(0)[0].label,/压拍追击/);assert.equal(m.shuttle.oppQ,.68);
  assert.equal(m.physEnv().gFar.m,1.65);assert.equal(o.slow,.8);
  const s=m.shuttle;
  const flight=env=>court==='3d'?Y.simulate3D(s,env):Y.simulate(s.x,s.y,s.vx,s.vy,6,false,false,env);
  const dip=flight(m.physEnv()),normal=flight({...m.physEnv(),gFar:null});
  assert.ok(dip.landX>0 && dip.landX<normal.landX);
  assert.equal(p.stamina,75);
  assert.doesNotMatch(hit(.99).map(e=>e.label).join(','),/压拍追击|落叶切吊|切羽|薄冰/);
  assert.equal(m.shuttle.oppQ,1);assert.equal(m.physEnv()?.gFar,undefined);
});

for(const court of ['2d'])test(court+' assisted returns advance Trial rally cards once per returned opponent ball',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial;t.after(()=>h.app.destroy());
  const run={hero:'lu',build:R.newBuild('fuzhi',false,Y.GEAR_DEFAULT)};
  run.build.picks=['tempoBank','comboSpark','first','rescue'].map((id,i)=>({id,round:i+1}));
  const kit=R.loadout(run,{}),m=Y.createMatch({courtMode:court,skills:[kit.skill,null],stats:[kit.stats],random:()=>0});
  const [p]=m.players;
  attach(Y,m,run);
  const incoming=()=>{
    m.phase='rally';p.stamina=60;
    Object.assign(m.shuttle,{x:p.side*2,y:1.8,z:0,vx:p.dir*6,vy:5,vz:0,live:true,held:false,netHit:false,
      crossedNet:true,lastHitter:1,selfToss:-1,oppQ:1,ctl:null,shot:'smash'});
  };
  const touch=(setup=false)=>m.touchShuttle(p,'lift','机关','jieli',.78,true,{setup});

  incoming();touch();
  assert.deepEqual([m.rally,p.energy],[1,11]);
  touch();
  assert.deepEqual([m.rally,p.energy],[1,11],'same-side device chaining earns no second contact');

  incoming();m.cloneHitting={o:p.idx};
  m.afterHit(p,{type:'lift'},.94,{save:true});m.cloneHitting=null;
  assert.deepEqual([m.rally,p.energy,p.stamina],[2,19,60],'clone earns half of 5 rounded up plus 5 from the second-return card');
  assert.equal(m.shuttle.oppQ,1,'a precise clone swing does not consume the first-perfect card');

  incoming();touch(true);
  assert.deepEqual([m.rally,p.energy],[2,19],'setup waits for the follow-up');
  m.shuttle.selfToss=p.idx;
  m.afterHit(p,{type:'lift'},.8,{});
  assert.deepEqual([m.rally,p.energy],[3,31],'the manual follow-up counts once and unlocks the third-return card');

  incoming();m.afterHit(p,{type:'lift'},.94,{save:true});
  assert.deepEqual([m.rally,p.energy,p.stamina],[4,47,68]);
  assert.equal(m.shuttle.oppQ,.64);
});

test('contracts charge their cost, rally synergies reset between points and rare rewards stay within resource caps',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial;t.after(()=>h.app.destroy());
  function match(ids){
    const run={hero:'dingding',build:R.newBuild('shensuo',false,Y.GEAR_DEFAULT)};
    run.build.picks=ids.map((id,i)=>({round:i+1,id}));
    const mine=R.loadout(run,{}),m=Y.createMatch({skills:[mine.skill,Y.skillSet('xiaohong')],stats:[mine.stats],random:()=>0});
    attach(Y,m,run);const p=m.players[0],r=m.players[1];p.stamina=40;
    return {m,p,r,hit:(type='clear',q=.8,ctx={})=>m.cupEffects.hit(type,q,ctx)};
  }
  const base=match([]).p.st;
  for(const id of ['glass','rush','anchor','silk','footwork','poise']){
    const {p}=match([id]);
    for(const [stat,factor] of Object.entries(R.cards[id].stats))assert.equal(p.st[stat],base[stat]*factor,id);
  }
  {
    const {m,p,r,hit}=match(['battery','spring','coil','switch','sparkDebt','thunder']);
    assert.equal(p.energy,Y.C.ENERGY_START+20);
    hit();assert.equal(p.stamina,49);assert.equal(p.energy,Y.C.ENERGY_START+33);
    hit('drop');assert.equal(p.energy,Y.C.ENERGY_START+52);assert.equal(p.stamina,44);
    const theirEnergy=r.energy;hit('smash');assert.equal(r.stamina,Y.C.STAM_MAX-14);assert.equal(r.energy,theirEnergy);
    m.cupEffects.event({type:'serveReady'});hit('clear');assert.equal(p.energy,Y.C.ENERGY_START+78);
  }
  {
    const {m,p,hit}=match(['third','rescue','first','surge','counter','reserve','breath','rations']);
    m.score=[0,1];m.shuttle.shot='smash';p.stamina=25;hit('block',.9,{save:true});
    assert.equal(p.stamina,64);assert.equal(p.energy,Y.C.ENERGY_START+25);assert.equal(m.shuttle.oppQ,.64);
    m.shuttle.oppQ=1;m.shuttle.shot='clear';hit('drop',.9);assert.equal(m.shuttle.oppQ,1);
    hit('net');assert.equal(p.stamina,76);
    p.stamina=97;m.cupEffects.event({type:'point',winner:0,loser:1});assert.equal(p.stamina,100);assert.equal(p.energy,Y.C.ENERGY_START+31);
    p.stamina=13;m.cupEffects.event({type:'point',winner:1,loser:0});assert.equal(p.stamina,27);
    m.cupEffects.event({type:'serveReady'});hit('drop',.9);assert.equal(m.shuttle.oppQ,.64);assert.equal(p.stamina,58);
  }
  {
    const {m,p}=match(['learn:youyou','relay']);p.energy=0;
    for(const id of ['shensuo','shensuo','youyou','shensuo'])m.emit({type:'skill',p:0,id});
    assert.equal(p.energy,24);
    m.emit({type:'skillMotion',p:0,id:'youyou'});m.emit({type:'skill',p:1,id:'youyou'});assert.equal(p.energy,24);
    m.emit({type:'serveReady'});m.emit({type:'skill',p:0,id:'youyou'});assert.equal(p.energy,24);
  }
});

for(const court of ['2d'])test(court+' first guardian offers the learned signature and the selected evolution changes the skill object in play',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial,T=Y.Tournament;t.after(()=>h.app.destroy());
  for(const [hero,starter] of [['pupil','dixia'],['dingding','shensuo'],['xiaohong','fanshe']]){
    const d=T.empty();d.progress.inherited=['pupil','xiaohong'];const run=legacy(T.enroll(d,{hero,starter,court,series:'rookie',format:'trial',medal:false}));
    for(let i=0;i<3;i++){
      if(R.isFork(run,i))R.chooseLane(run,i,'club');
      assert.ok(T.settle(d,{tournament:{run,index:i},score:[T.targetOf(run),1],winner:0,phase:'over'}));
      if(i<2){assert.ok(R.pick(d,run,i+1,R.hand(run)[1]));takeGold(R,d,run);}
    }
    assert.equal(R.hand(run)[0],'craft:'+starter);assert.ok(R.pick(d,run,3,'craft:'+starter));
    assert.equal(d.progress.upgrades,1);assert.deepEqual(plain(T.clean(d).run),plain(run));
    const mine=R.loadout(run,{}),m=Y.createMatch({courtMode:court,skills:[mine.skill,Y.skillSet('lingfeng')],stats:[mine.stats]}),p=m.players[0];
    attach(Y,m,run);m.phase='rally';p.energy=100;
    assert.equal(m.useSkill(p,0,{aim:0}),true);
    if(starter==='shensuo'){
      const pole=m.entOf('pole',0);assert.equal(pole.boost,true);
      for(let i=0;i<64;i++)m.skStep(Y.C.DT);
      assert.equal(pole.L,4.2);
    }else if(starter==='fanshe'){
      const [board]=m.geometryBoards(p);assert.equal(board.warm,.14);assert.equal(board.t,20);
    }else{
      Object.assign(m.shuttle,{x:-2,y:1.35,z:0,vx:6,vy:3,vz:0,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1,selfToss:-1});
      m.afterHit(p,{type:'drop',vx:6,vy:3,vz:0},.9,{});
      assert.equal(m.shuttle.ctl.speed,11.25);assert.equal(m.shuttle.speed,11.25);assert.ok(m.pred.schoolRoll);
    }
  }
});

test('a legacy entrant can finish the original cup after an update, with its original kit and score rules',t=>{
  const h=loadGame(),Y=h.YY,T=Y.Tournament,d=Y.Profile.d.tournament;
  t.after(()=>h.app.destroy());
  d.run=T.draw('rookie','eight','tianchu','2d');delete d.run.target;
  Y.Profile.save();const next=loadGame({storage:h.storage});t.after(()=>next.app.destroy());
  const saved=next.YY.Profile.d.tournament,run=saved.run;
  assert.equal(run.build,undefined);assert.equal(run.hero,'tianchu');
  next.app.openTournament();
  for(let i=0;i<3;i++){
    serve(next);
    assert.equal(next.app.match.skillsOn,false);assert.equal(next.app.match.opt.target,7);
    completeMatch(next);
    assert.equal(next.YY.CupTrial.pending(run),false);
  }
  assert.equal(saved.records.rookie.crowns.eight,1);assert.equal(saved.progress.best,0);
});

test('a client predating trial hands cannot erase an active build, career or archived brave crown',async t=>{
  const {YY:Y}=require('../server/rooms'),{Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
  const svc=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'cup-trial-compat',key:'test'})});
  t.after(()=>svc.close());
  const session=await svc.authenticate((await svc.login('test')).token),save=Y.CloudSave.clean(null),data=save.profile.tournament;
  const run=Y.Tournament.enroll(data,{series:'open',format:'trial',hero:'dingding',court:'3d',medal:true});
  for(let i=0;i<9;i++){
    if(Y.CupTrial.isFork(run,i))Y.CupTrial.chooseLane(run,i,'elite');
    Y.Tournament.settle(data,{tournament:{run,index:i},winner:0,score:[Y.Tournament.targetOf(run),0],phase:'over'});
    if(i===0){
      let current=await svc.write(session,{baseRevision:0,save});
      const older=plain(current.save);delete older.profile.tournament.progress;older.profile.tournament.run=null;
      current=await svc.write(session,{baseRevision:current.revision,save:older});
      assert.deepEqual(plain(current.save.profile.tournament),plain(data));
    }
    if(i<8){const id=Y.CupTrial.hand(run)[0];assert.ok(Y.CupTrial.pick(data,run,i+1,id));}
    takeGold(Y.CupTrial,data,run);
  }
  data.run=null;
  const latest=await svc.write(session,{baseRevision:1,save}),older=plain(latest.save);
  delete older.profile.tournament.progress;const record=older.profile.tournament.records.open;
  delete record.crowns.trial;record.log=[];record.bestStars=Math.min(5,record.bestStars);
  const merged=await svc.write(session,{baseRevision:latest.revision,save:older});
  assert.deepEqual(plain(merged.save.profile.tournament),plain(data));
});
