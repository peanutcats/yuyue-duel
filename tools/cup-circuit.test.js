'use strict';
const legacy=require('./cup-legacy-fixture');
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
require('../js/cloud-save');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const {Tournament:T,CupTrial:R}=Y;
const plain=value=>JSON.parse(JSON.stringify(value));
const config={rulesVersion:4,format:'trial',series:'rookie',hero:'dingding',starter:'shensuo',court:'2d'};

function enter(overrides={},seed=18){
  const data=T.empty();
  if(overrides.hero==='xiaohong')data.progress.inherited.push('xiaohong');
  const run=T.enroll(data,{...config,...overrides},()=>.5);
  run.seed=seed;
  return data;
}
function win(data,lane='club'){
  const {run}=data,index=run.results.length;
  if(R.isFork(run,index))assert.ok(R.chooseLane(run,index,lane));
  const match={tournament:{run,index},score:[T.targetOf(run),0],winner:0,phase:'over'};
  assert.ok(T.settle(data,match));
  return match;
}
function court(discipline,ids=[],stage=null,data=enter()){
  legacy(data.run);
  const {run}=data;
  if(ids.length)run.build.picks=ids.map((id,i)=>({round:i+1,id}));
  assert.ok(R.setPractice(run,discipline));
  const kit=R.loadout(run,{});
  const m=Y.createMatch({...Y.matchFormat(T.targetOf(run)),skills:[kit.skill,Y.skillSet('lingfeng')],stats:[kit.stats],random:()=>.99});
  m.tournament={run,index:run.results.length};
  attach(Y,m,run,stage);
  const hit=(type,q=.7,ctx={},assisted=false)=>m.cupEffects.hit(type,q,ctx,assisted);
  return {m,data,run,p:m.players[0],r:m.players[1],hit,track:m.cupEffects.practice};
}

test('fresh hands, redraws and archives replay in four formats, including a medal with no skills',()=>{
  for(const format of ['trial','groups','eight','sixteen'])for(let seed=0;seed<56;seed++){
    const medal=seed%2===0,data=enter({format,medal,intent:R.intents[seed%5]},seed),run=data.run;
    run.build.talents=medal?undefined:R.cleanTalents({reroll:3});
    if(medal)delete run.build.talents;
    for(let n=1;n<=T.view(run).length;n++){
      const previous=run.build.picks.map(p=>p.id);
      const match=win(data,seed%3?'elite':'club');
      assert.ok(match.tournament.marks>0);
      while(R.pending(run)){
        const hand=R.hand(run);
        assert.equal(new Set(hand).size,3);
        assert.ok(hand.every(id=>id&&!previous.includes(id)));
        const gold=R.rewardType(run)==='gold';
        if(!gold){
          const copy=structuredClone(run);
          if(R.redraw(copy,n)){
            const next=R.hand(copy);
            assert.ok(next.every(id=>id&&!hand.includes(id)),[seed,format,n,hand,next].join('/'));
            assert.equal(new Set(next).size,3);
            if(n===seed%8+1)assert.ok(R.redraw(run,n));
          }
          if(format!=='trial'&&n===T.view(run).length-1)assert.equal(R.cards[hand[2]].kind,'珍藏');
        }
        if(!R.buildOf(run).skills.length){
          assert.ok(R.hand(run).every(id=>!['rebound','overdriveHit','skillVortex','relay','gClock','gDynamo'].includes(id)));
        }
        const id=R.hand(run)[medal?1:seed%3];
        assert.ok(R.pick(data,run,n,id));
      }
    }
    assert.deepEqual(T.clean(plain(data)),data);
    const entry=data.records.rookie.log[0];
    assert.deepEqual(entry.deck,[...R.buildOf(run).skills.map(id=>'learn:'+id),...Object.keys(run.build.equipped)]);
    assert.equal(entry.tactic,run.build.tactic);assert.ok(R.kit.spent(entry.equipped)<=10);
    assert.ok(!entry.gold||!entry.deck.includes(entry.gold));
    entry.deck.push('fake','learn:fanshe','craft:bad','thrift:shensuo:extra');
    const deck=T.clean(data).records.rookie.log[0].deck;
    assert.ok(deck.every(id=>!['fake','learn:fanshe','craft:bad','thrift:shensuo:extra'].includes(id)));
  }
});

test('old v2 hands and growth rules remain independent from new enrollment',()=>{
  const data=enter({intent:'gambit'},0),run=data.run;
  legacy(run);delete run.rulesVersion;
  assert.equal(R.practice(run),null);assert.equal(R.setPractice(run,'trick'),false);
  win(data);
  assert.deepEqual(R.hand(run).filter((_,i)=>i!==1),['learn:youyou','bloodEngine']);
  const original=R.hand(run);
  assert.ok(R.redraw(run,1));
  assert.equal(R.hand(run)[1],original[1]);
  assert.deepEqual(T.clean(plain(data)),data);
  assert.deepEqual(R.hand(T.clean(data).run),R.hand(run));
  const classic=enter({format:'eight'});legacy(classic.run);delete classic.run.rulesVersion;
  win(classic);assert.equal(classic.progress.marks,0);
  assert.deepEqual(R.synergies(classic.run),[]);
});

test('v3 five practices require manual actions in different points, and only a full or hybrid deck unlocks the bonus',()=>{
  for(const id of R.intents){
    const {m,hit,track}=court(id);
    assert.equal(track.ready,false);
    const sequence=assisted=>{
      if(id==='arcane')m.emit({type:'skill',p:0,id:'shensuo',paid:18});
      hit('clear',.7,{save:true},assisted);
      hit(id==='power'?'smash':'drop',.7,{},assisted);
      hit('net',.7,{},assisted);
    };
    sequence(true);assert.equal(track.done,0,id);
    m.emit({type:'serveReady'});sequence(false);sequence(false);assert.equal(track.done,1,id);
    m.emit({type:'serveReady'});sequence(false);assert.equal(track.done,2,id);
    m.emit({type:'serveReady'});sequence(false);assert.equal(track.done,2,id);
  }
  const {hit,track,r,m}=court('trick',['cut','leaf','third','footwork']);
  assert.ok(track.dual&&track.ready);
  hit('clear');hit('net',.7,{},true);hit('drop');assert.equal(track.done,0);
  hit('clear');assert.equal(track.done,1);assert.equal(r.slow,.55);
  m.emit({type:'serveReady'});hit('drop');assert.equal(track.done,1);
  const pure=court('power',['powerCore','jumpSpring','thunder','stepChase']);
  assert.ok(pure.track.ready&&!pure.track.dual);
  pure.hit('smash',.99);assert.equal(pure.m.shuttle.oppQ,.66);
});

test('mastery, automatic bonuses and a retry are settled exactly once and survive cloud cleaning',()=>{
  for(const [before,award] of [[0,8],[1,0],[3,16],[8,28],[9,0]]){
    const {m,data,run,hit}=court('trick');
    data.progress.mastery.trick=before;
    for(let i=0;i<2;i++){m.emit({type:'serveReady'});hit('drop');hit('lift');}
    Object.assign(m,{phase:'over',winner:0,score:[7,3]});
    assert.ok(T.settle(data,m));assert.equal(T.settle(data,m),false);
    assert.equal(data.progress.mastery.trick,before+1);
    assert.equal(data.progress.marks,12+4+award);
    assert.equal(m.tournament.practice.bonus,4+award);
    assert.deepEqual(Y.CloudSave.clean({profile:{tournament:data}}).profile.tournament,data);
    assert.equal(R.setPractice(run,'gambit'),false);
  }
  const {m,data,run,track}=court('endure');
  assert.ok(T.toss(run,0,'head'));
  assert.equal(R.setPractice(run,'gambit'),false);
  track.done=2;Object.assign(m,{phase:'over',winner:1,score:[4,7]});
  assert.ok(T.settle(data,m));assert.equal(data.progress.mastery.endure,0);
  assert.ok(T.retryTrial(data,m));assert.equal(T.settle(data,m),false);
  assert.equal(T.clean(data).run.discipline,'endure');
  const medal=enter({medal:true});assert.equal(R.setPractice(medal.run,'arcane'),false);
  assert.equal(R.practice(enter({format:'eight'}).run).target,3);
});

test('stacking is bounded, penalties stay multiplicative and free skills cannot recharge a deck',()=>{
  const {run}=court('power',['berserk','powerCore','glass','gSovereign','gTitan','jumpSpring']);
  const base=Y.buildStats({char:run.hero,...run.build.gear}),stats=R.loadout(run,{}).stats;
  assert.ok(stats.power/base.power>1.3&&stats.power/base.power<1.45);
  run.build.picks.push({id:'heavyGuard'});assert.equal(R.loadout(run,{}).stats.power,stats.power*.9);
  const {p,r,m,hit,track}=court('arcane',['gClock','echo:shensuo','gDynamo','skillVortex','overdriveHit']);
  p.energy=0;p.stamina=50;r.stamina=100;
  m.emit({type:'skill',p:0,id:'shensuo',paid:0});
  assert.equal(p.energy,0);assert.equal(p.stamina,50);assert.equal(r.stamina,100);
  hit('clear');assert.equal(track.done,0);
  m.emit({type:'skill',p:0,id:'shensuo',paid:18});assert.equal(p.energy,14);
  m.emit({type:'skill',p:0,id:'shensuo',paid:18});assert.equal(p.energy,28);
  hit('net');assert.equal(track.done,1);
});

test('only announced guardian rules fire, consecutive families reset on variation and at service',()=>{
  const final=R.stage(enter({series:'masters'}).run,8);
  assert.equal(final.readAfter,2);assert.ok(final.footwork>0);
  const {m,hit,r}=court('endure',[],{boss:{},readAfter:2,hall:{firstCastRefund:6,skillStam:8,rallyEnergy:8}});
  r.energy=0;r.stamina=50;r.slow=.7;
  m.emit({type:'skill',p:1,id:'whatever'});
  hit('drop');hit('clear');hit('drop');assert.equal(r.energy,0);assert.equal(r.stamina,50);
  hit('net');assert.equal(r.energy,8);assert.equal(r.stamina,62);assert.equal(r.slow,0);
  hit('drop');assert.equal(r.energy,8);
  m.emit({type:'serveReady'});hit('drop');assert.equal(r.energy,8);hit('slice');assert.equal(r.energy,16);
  for(const format of ['eight','sixteen','groups'])for(const {id:series} of T.series){
    const run=enter({format,series}).run;
    const stages=Array.from({length:T.view(run).length},(_,i)=>R.tuning(run,i));
    assert.ok(stages.every((s,i)=>!i||s.L.react<stages[i-1].L.react));
  }
});

test('practice selector, mastery and archived cards fit landscape safe areas and persist a choice',t=>{
  for(const [width,height] of [[667,375],[844,390],[1024,768]]){
    const h=loadGame({width,height,safe:true}),{YY:Y,app:a}=h,u=a.ui;
    t.after(()=>a.destroy());
    function fit(){
      u.draw();
      const buttons=u.buttons.filter(b=>!['cup-scrim','modal-block'].includes(b.id)&&b.h>0);
      for(const [i,b] of buttons.entries()){
        assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);
        for(const o of buttons.slice(i+1))assert.ok(b.x+b.w<=o.x+.5||o.x+o.w<=b.x+.5||b.y+b.h<=o.y+.5||o.y+o.h<=b.y+.5,b.id+' and '+o.id);
      }
    }
    a.openTournament();h.click('cup-tour-skip');h.click('cup-codex');h.click('codex-tab-forms');
    for(const id of R.intents){h.click('cup-form-'+id);fit();}
    h.click('back');h.click('cup-format-eight');h.click('cup-draw');h.click('cup-skip');fit();
    h.click('cup-practice');fit();h.click('cup-form-arcane');h.click('cup-practice-apply');
    const data=Y.Profile.d.tournament;
    assert.equal(data.run.discipline,'arcane');
    const reload=loadGame({storage:h.storage});assert.equal(reload.YY.Profile.d.tournament.run.discipline,'arcane');reload.app.destroy();
    for(let i=0;i<3;i++){
      assert.ok(Y.Tournament.settle(data,{phase:'over',score:[15,8],winner:0,tournament:{run:data.run,index:i}}));
      if(i<2){h.click('cup-reward-1');h.click('cup-take');}
    }
    h.click('cup-cabinet');h.click('cup-shelf-0');h.frames(100);h.click('cup-cabinet-deck');fit();
    assert.ok(h.texts.includes('上场主动'));h.click('cup-cabinet-deck');fit();
  }
});

test('quick play persists the toss and forfeiture through reload, rejects stale taps and respects forks',t=>{
  for(const format of ['trial','eight']){
    const h=loadGame(),{YY:Y,app}=h,{Tournament:T,CupTrial:R}=Y,data=Y.Profile.d.tournament;
    t.after(()=>app.destroy());
    const run=T.enroll(data,{...config,format},()=>.5);
    app.openTournament();app.quickCupRound(run,0);
    assert.equal(T.tossOf(run,0),null);
    assert.ok(T.settle(data,{phase:'over',winner:0,score:[T.targetOf(run),0],tournament:{run,index:0}}));
    app.quickCupRound(run,1);assert.equal(T.tossOf(run,1),null);
    while(R.pending(run))R.pick(data,run,1,R.hand(run)[1]);
    if(format==='trial'){
      app.quickCupRound(run,1);assert.equal(T.tossOf(run,1),null);
      h.click('cup-lane-club');
    }
    h.click('cup-quick');
    const entry=T.tossOf(run,1),m=app.match;
    assert.equal(entry.pick,'head');assert.equal(entry.server,m.opt.firstServer);
    app.quickCupRound(run,1);assert.equal(app.match,m);
    app.quit();app.quickCupRound(run,1);assert.equal(app.screen,'tournament');
    const reload=loadGame({storage:h.storage});t.after(()=>reload.app.destroy());
    reload.app.openTournament();reload.app.ui.draw();
    const saved=reload.YY.Profile.d.tournament.run;
    assert.equal(saved.loss.forfeit,true);
    assert.equal(saved.results.length,2);
    assert.equal(reload.YY.Tournament.tossOf(saved,1).server,entry.server);
    assert.ok(!reload.app.ui.buttons.some(b=>b.id==='cup-play'));
  }
});

test('star energy shows only the portion that fits and the app skips a zero-gain purchase',t=>{
  const h=loadGame(),{YY:Y,app:a}=h,R=Y.CupTrial,T=Y.Tournament,data=Y.Profile.d.tournament;
  t.after(()=>a.destroy());
  const run=legacy(T.enroll(data,config));run.stars=1;a.openTournament();
  run.build.picks=['gFlare','bloodEngine','battery'].map(id=>({id}));
  assert.equal(R.openingBonus(run),83);
  assert.ok(R.starGain(run)<=7);
  run.build.picks.push({id:'gDynamo'});
  assert.equal(R.starGain(run),0);
  a.spendCupStars(run,1,'energy');assert.equal(R.starBalance(run),1);
});

test('older clients cannot strip a new draw, a mastery rank or a champion deck during a cloud write',async t=>{
  const {Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
  const svc=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'test-circuit',key:'test'})});
  t.after(()=>svc.close());
  const session=await svc.authenticate((await svc.login('test')).token),save=Y.CloudSave.clean(null);
  const data=save.profile.tournament,run=T.enroll(data,{...config,format:'eight'});
  data.progress.mastery.power=4;
  for(let n=1;n<=3;n++){
    win(data);
    while(R.pending(run))R.pick(data,run,n,R.hand(run)[1]);
  }
  data.run=null;
  let stored=await svc.write(session,{baseRevision:0,save});
  const v3=plain(stored.save),trophy=v3.profile.tournament.records.rookie.log[0];
  delete trophy.rulesVersion;delete trophy.equipped;delete trophy.tactic;
  const merged=await svc.write(session,{baseRevision:stored.revision,save:v3});
  assert.deepEqual(merged.save.profile.tournament,stored.save.profile.tournament);
  stored=merged;
  for(const active of [false,true]){
    if(active){
      T.enroll(data,config);win(data);
      stored=await svc.write(session,{baseRevision:stored.revision,save});
    }
    if(active){
      const stale=plain(stored.save);
      legacy(stale.profile.tournament.run);
      const next=await svc.write(session,{baseRevision:stored.revision,save:stale});
      assert.deepEqual(next.save.profile.tournament,stored.save.profile.tournament);
      stored=next;
    }
    const old=plain(stored.save),cup=old.profile.tournament;
    delete cup.progress.mastery;delete cup.records.rookie.log[0].deck;cup.run=null;
    const next=await svc.write(session,{baseRevision:stored.revision,save:old});
    assert.deepEqual(next.save.profile.tournament,stored.save.profile.tournament);
    stored=next;
  }
});

test('a real paired reflector cast reports the cost before toggling the free board',()=>{
  const {m,p,r,track}=court('arcane',['echo:fanshe','thrift:fanshe','gClock','skillVortex','gDynamo'],null,
    enter({hero:'xiaohong',starter:'fanshe'}));
  m.phase='rally';p.energy=65;
  const cost=Y.skillEnergyCost(p,'fanshe');
  assert.ok(m.useSkill(p,0,{aim:0}));
  assert.equal(p.energy,65-cost+Math.floor(cost*.8));
  const after=[p.energy,p.stamina,r.stamina];
  assert.equal(Y.skillEnergyCost(p,'fanshe'),0);
  p.skillCd=0;
  assert.ok(m.useSkill(p,0,{aim:0}));
  assert.deepEqual(m.events.filter(e=>e.type==='skill').map(e=>e.paid),[cost,0]);
  assert.deepEqual([p.energy,p.stamina,r.stamina],after);
  assert.equal(track.done,0);
});
