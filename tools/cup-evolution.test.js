'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/cloud-save');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const clone=value=>JSON.parse(JSON.stringify(value));
const {Tournament:T,CupTrial:R}=Y,K=R.kit,E=R.evolution;
function begin(y=Y,seed=42,extra={}){
  const d=y.Tournament.empty();d.progress.inherited=['sun'];
  const r=y.Tournament.enroll(d,{format:'trial',series:'open',hero:'dingding',starter:'shensuo',...extra},()=>.3);
  r.seed=seed;return d;
}
function win(y,d){
  const r=d.run,i=r.results.length,target=y.Tournament.targetOf(r);
  if(y.CupTrial.isFork(r,i))assert.ok(y.CupTrial.chooseLane(r,i,'club'));
  assert.ok(y.Tournament.settle(d,{tournament:{run:r,index:i},score:[target,4],phase:'over',winner:0}));
}
function pickAll(y,d){
  const r=d.run,R=y.CupTrial;
  while(R.pending(r))assert.ok(R.pick(d,r,r.results.length,R.hand(r)[0]));
}
function extra(r,ids,k=K){
  for(const id of ids){r.build.picks.push({id,round:1});k.receive(r,id);}
}
function arena(ids=[],stage){
  const d=begin(),r=d.run;extra(r,ids);
  const loadout=R.loadout(r,{}),m=Y.createMatch({stats:[loadout.stats],skills:[loadout.skill,Y.skillSet('lingfeng')]});
  m.tournament={run:r,index:0};m.phase='rally';attach(Y,m,r,stage||R.stage(r,0));
  return {r,m,p:m.players[0],o:m.players[1],c:m.cupRules};
}
test('v5 all tier buckets are exact, and each of the 75 skills has two compatible upgrades',()=>{
  for(const vault of [false,true]){
    const counts=Array(7).fill(0);
    for(let i=0;i<10000;i++)counts[E.drawTier(()=>((i+.5)/10000),vault)]++;
    assert.deepEqual(counts,E.odds[+vault]);assert.equal(counts.reduce((a,b)=>a+b),10000);
  }
  const skills=Y.CHARS.flatMap(c=>c.acts);
  assert.equal(skills.length,75);
  for(const id of skills)for(const k of ['art:','flow:']){
    const card=E.decorate(K.describe(k+id));assert.equal(card.skill,id);assert.ok(card.name&&!card.name.includes('undefined'));assert.ok(card.desc.includes(Y.SKILLS[id].name));
  }
  assert.equal(Object.keys(E.cards).length,191+R.relics.stock.length);
});
test('v5 no slot limit, base stats, dual schools and extra picks survive a reload',()=>{
  const {r,p}=arena(['force0','tank0','speed1','aim0','gTitan','gMirror','gClock','gDrum','gStorm','gWings','gFerry','gFlare','gNerve','gPhantom']);
  const initial=R.loadout(begin().run,{}).stats;
  assert.equal(R.buildOf(r).cards.size,14);
  assert.ok(p.st.power>initial.power&&p.st.move>initial.move&&p.st.stamCost<initial.stamCost&&p.st.control>initial.control);
  assert.equal(K.status(r).reserve.length,0);
  assert.ok(!K.change(r,{}));
  for(let seed=0;seed<30;seed++){
    const d=begin(Y,seed),run=d.run;
    for(let i=1;i<=9;i++){
      win(Y,d);
      if(i===1)R.redraw(run,1);
      while(R.pending(run)){
        const hand=R.hand(run);
        assert.equal(new Set(hand).size,3);
        for(const id of hand){
          assert.ok(!run.build.picks.some(p=>p.id===id&&!p.expired&&!p.lost));
          if(E.cards[id]?.skill)assert.ok(R.buildOf(run).skills.includes(E.cards[id].skill));
        }
        assert.ok(R.pick(d,run,i,hand[seed%3]));
      }
      assert.deepEqual(T.clean(clone(d)),d);
      assert.equal(K.status(run).reserve.length,0);
    }
  }
});
test('legacy v5 one-shot cards disappear only on success, including after resuming a saved run',()=>{
  let data,id;
  for(let seed=0;seed<100;seed++){
    data=begin(Y,seed);delete data.run.relics;win(Y,data);id=R.hand(data.run).find(k=>k==='mint'||k==='cell');if(id)break;
  }
  assert.ok(id);
  const run=data.run;
  assert.ok(R.pick(data,run,1,id));pickAll(Y,data);
  const m=new Y.Match({skills:[Y.skillSet('dingding'),Y.skillSet('lingfeng')]});
  m.tournament={run,index:1};attach(Y,m,run,R.stage(run,1));
  const p=m.players[0],a=m.cupRules.powers;
  p.energy=p.stamina=100;assert.equal(a.use(id),false);assert.ok(a.available().includes(id));
  p.energy=p.stamina=32;assert.ok(a.use(id));assert.equal(a.use(id),false);assert.ok(!R.buildOf(run).cards.has(id));
  const clean=T.clean(clone(data));
  assert.ok(!R.buildOf(clean.run).cards.has(id));assert.deepEqual(clean.run.build.spent,[id]);
});
test('permanent card clock crosses points and declines an empty or duplicate activation',()=>{
  const {p,m,c}=arena(['jet','calm','redBlade','needle','flash','amber','art:shensuo']);
  const a=c.powers;
  assert.ok(a.use('jet'));assert.ok(m.mods(p).move>1);assert.equal(a.left('jet'),23);
  assert.ok(a.use('calm'));assert.ok(!a.use('needle'));assert.ok(a.available().includes('needle'));
  const air={};c.q.prev='long';a.shot('drop',false,air);assert.ok(air.leaf);
  p.onGround=false;assert.equal(a.shot('smash',true,{}),1.18);
  assert.ok(a.use('redBlade'));assert.equal(a.shot('smash',true,{}),1.30);
  m.resetPoint(false);assert.equal(a.use('jet'),false);m.time+=23.1;assert.ok(a.use('jet'));
  assert.equal(a.use('cell'),false);
});
test('rivals remember net assists across points and plan legal deep or short replies',()=>{
  const {p,m,c}=arena([],{boss:{pattern:'mirror'},act:2});
  for(let i=0;i<2;i++){
    c.event({type:'hit',p:0,device:true,skill:'gongdan',x:-1});
    c.event({type:'hit',p:0,shot:'kill'});c.event({type:'point',winner:0});c.event({type:'serveReady'});
  }
  assert.equal(c.q.adapt,'board');
  const board={x:-.8,y:1.5,t:6,n:1,radius:1.1,warm:0};
  p.cnt.club={ready:{gongdan:board}};
  m.random=()=>0;
  const ai=new Y.AI(m,1,'normal','lingfeng'),pl={band:'over',x:3.5,y:2.3};
  ai.rival=c.rival;c.rival.observe(ai);m.time+=.4;
  assert.equal(ai.decideShot(pl),'clear');board.x=-4.9;
  assert.equal(ai.decideShot(pl),'drop');
  m.shuttle.hide=true;assert.equal(c.rival.shot(ai,pl),undefined);
  const patterns=new Set();
  for(let seed=0;seed<40;seed++)for(const i of [2,5,8])patterns.add(R.stage(begin(Y,seed).run,i).boss.pattern);
  assert.equal(patterns.size,8);
});
test('WeChat touch shows individual active cards without blocking emotes or score', t=>{
  const h=loadGame({width:667,height:375,safe:true}),{YY:y,app:a}=h;
  t.after(()=>a.destroy());const d=y.Profile.d.tournament=begin(y);
  extra(d.run,['jet','calm'],y.CupTrial.kit);
  a.show('tournament');a.cupToss('head');a.startCupRound();h.frames();
  const jetBtn=a.ui.buttons.find(b=>b.id==='cup-cast-jet');
  const calmBtn=a.ui.buttons.find(b=>b.id==='cup-cast-calm');
  assert.ok(jetBtn&&calmBtn);
  h.click('cup-cast-calm');
  assert.ok(a.match.cupRules.powers.left('calm')>0);
  const emote=a.ui.emoteButtons()[0];
  assert.ok(jetBtn.y>=emote.y+emote.h);
  const rect=a.ui.screenRect(calmBtn);
  assert.ok(a.R.scoreboardLayout().y+a.R.scoreboardLayout().h<=rect.y);
});
test('opt-in late redraw rejects incomplete/stale videos, excludes medal and vault, and replays exactly',async t=>{
  let close;
  const h=loadGame({wxOverrides:{createRewardedVideoAd:()=>({onClose(fn){close=fn;},show(){return Promise.resolve();}})}});
  const {YY:y,app:a}=h,trial=y.CupTrial; t.after(()=>a.destroy());
  const d=y.Profile.d.tournament=begin(y),r=d.run;
  for(let n=1;n<=5;n++){
    win(y,d);
    if(n===1)assert.ok(trial.redraw(r,n));
    if(n!==5)pickAll(y,d);
  }
  a.show('tournament');a.ui.cupTour=null;a.ui.draw();
  assert.ok(a.cupVideoRollAvailable(r));
  assert.ok(!trial.canVideoRoll({...r,build:{...r.build,videoMarks:[5]}}));
  const before=clone(trial.hand(r));
  const play=async ended=>{const task=a.claimCupVideoRoll(r);close({isEnded:ended});await task;};
  await play(false);assert.deepEqual(clone(trial.hand(r)),before);
  const waiting=a.claimCupVideoRoll(r);a.show('cupBuild');close({isEnded:true});await waiting;
  assert.deepEqual(clone(trial.hand(r)),before);a.show('tournament');
  await play(true);assert.notDeepEqual(clone(trial.hand(r)),before);
  assert.ok(!a.cupVideoRollAvailable(r));assert.equal(trial.starBalance(r),0);
  assert.deepEqual(clone(trial.hand(y.Tournament.clean(clone(d)).run)),clone(trial.hand(r)));
  assert.equal(R.canVideoRoll({...r,build:{...r.build,medal:true}}),false);
  assert.ok(trial.pick(d,r,5,trial.hand(r)[0]));assert.equal(trial.rewardType(r),'gold');assert.equal(trial.canVideoRoll(r),false);
});
test('new build payoffs unlock tactics via the same route used by the book and keep all cards',()=>{
  for(const t of Object.values(K.tactics)){
    const cores=K.coresFor({rulesVersion:5,format:'trial'},t);
    assert.deepEqual(K.coresFor({rulesVersion:4,format:'trial'},t),t.cores);
    for(const id of cores.slice(t.cores.length)){
      assert.ok(K.tags(id).some(k=>t.schools.includes(k)),id);
    }
  }
  const {r}=arena(['force0','force1','springUp1','flash','tank1','art:gongdan','aim0']);
  assert.ok(K.status(r).moves.includes('攻攻'));
  assert.ok(K.status(r).moves.includes('攻变'));
  const plan=K.route(r,'攻变');
  assert.ok(plan.deck['art:gongdan']);
  assert.ok(K.change(r,{...K.status(r).deck,...plan.deck},'攻变'));
  assert.equal(K.status(r).spent,7);
  assert.equal(K.status(r).active,'攻变');
});
test('new classic tournaments share the card rules, replay all wins and retain the three-card tactic threshold',()=>{
  for(const format of ['eight','sixteen','groups']){
    const data=begin(Y,1234,{format}),r=data.run;
    assert.equal(r.rulesVersion,5);
    assert.equal(K.size(r),3);
    while(!T.view(r).rank){
      win(Y,data);
      while(R.pending(r)){
        const hand=R.hand(r);
        assert.ok(hand.every(id=>Number.isInteger(R.describe(id,r).tier)));
        assert.ok(!R.canVideoRoll(r));
        assert.ok(R.pick(data,r,r.results.length,hand[1]));
      }
      assert.deepEqual(T.clean(clone(data)),data);
    }
    const probe=begin(Y,12,{format}).run;
    extra(probe,['force0','force1','flash','tank0','speed1','aim0','jet','tide','amber','nova','hawk']);
    assert.equal(R.buildOf(probe).cards.size,11);
    assert.ok(K.status(probe).moves.includes('攻攻'));
  }
});
test('a real board catch lets Sun use his expansion for a steep short return or faster attack',()=>{
  for(const btn of ['drop','smash']){
    const run=begin(Y,113,{hero:'sun',starter:'gongdan'}).run;
    extra(run,['art:gongdan']);
    const m=new Y.Match({skills:[Y.skillSet('sun',['gongdan',null]),Y.skillSet('lingfeng')]});
    m.tournament={run,index:0};m.phase='rally';attach(Y,m,run,R.stage(run,0));
    const [p,o]=m.players,s=m.shuttle;
    Object.assign(p,{x:-1.45,energy:60,stamina:70});
    assert.ok(m.useSkill(p,0));
    Object.assign(s,{x:3.8,y:2.45,live:true,held:false,netHit:false,lastHitter:1,crossedNet:false,isServe:false});
    Object.assign(o,{x:4.25,y:.6,onGround:false});
    const v=m.resolveShot(o,'drop',.9,false);
    Object.assign(s,{vx:v.vx,vy:v.vy,speed:Math.hypot(v.vx,v.vy),shot:v.type});
    m.rePred();
    for(let i=0;i<4/Y.C.DT&&m.phase==='rally'&&s.tossSkill!=='gongdan';i++)m.step(Y.C.DT);
    assert.equal(s.tossSkill,'gongdan');
    p.x=s.x-.5;
    for(let i=0;i<60&&s.y<2.13;i++)m.step(Y.C.DT);
    const sw=p.swing={btn,style:btn,t:Y.C.SW_SWEET,dur:.45};
    m.doHit(p,sw,.35,m.reachFor(p));
    if(btn==='drop')assert.ok(s.cupAir?.leaf);
    else assert.equal(s.cupAir?.pace,1.18);
    assert.equal(m.cupRules.powers.calls.get('art:gongdan'),1);
  }
});
test('neighbouring regular rooms have different plans on either path',()=>{
  const seen=new Set();
  for(let hero=0;hero<Y.CHARS.length;hero++){
    const run=begin(Y,hero).run;
    run.entrants=Y.CHARS.map(c=>c.id).filter(id=>id!==run.hero).slice(hero%9,hero%9+15).concat(run.hero);
    for(const i of [0,3,6])for(const lane of ['club','elite']){
      run.build.lanes[i]=lane;
      const first=R.stage(run,i);
      for(const elite of [true,false]){
        const second=R.stage(run,i+1,elite);
        seen.add(first.persona);seen.add(second.persona);
        assert.notEqual(first.persona,second.persona);
        assert.ok(second.tip&&second.counter);
      }
    }
  }
  assert.equal(seen.size,6);
});
