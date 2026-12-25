'use strict';
const legacy=require('./cup-legacy-fixture');
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const copy=v=>JSON.parse(JSON.stringify(v));
const cfg={hero:'dingding',starter:'shensuo',court:'2d',series:'rookie',format:'trial',medal:false};

test('draws vary route topology, encounters, rewards and guardians and replay each saved decision, including the champion vault',t=>{
  const h=loadGame(),Y=h.YY,T=Y.Tournament,R=Y.CupTrial;
  t.after(()=>h.app.destroy());const shapes=new Set(),routes=new Set(),bosses=new Set();
  for(let seed=0;seed<48;seed++){
    const d=T.empty(),run=legacy(T.enroll(d,cfg));run.seed=seed;
    shapes.add(Array.from({length:9},(_,i)=>Number(R.isFork(run,i))).join(''));
    const names=[];
    for(let i=0;i<9;i++){
      if(R.isFork(run,i))assert.ok(R.chooseLane(run,i,seed%2?'elite':'club'));
      const s=R.stage(run,i);names.push(s.name);if(s.boss)bosses.add(s.name);
      assert.ok(T.settle(d,{tournament:{run,index:i},score:[s.target,0],phase:'over',winner:0}));
      assert.deepEqual(copy(R.gate(run,i+1)),{chance:100,open:true,perfect:true});
      if(i<8){
        assert.equal(R.rewardType(run),'normal');
        assert.ok(R.pick(d,run,i+1,R.hand(run)[seed%3]));
      }
      assert.equal(R.rewardType(run),'gold');
      const saved=T.clean(copy(d)),gold=R.hand(run);
      assert.deepEqual(copy(saved),copy(d));assert.deepEqual(copy(R.hand(saved.run)),copy(gold));
      assert.equal(R.redraw(run,i+1),false);assert.equal(R.canPlay(run),false);
      assert.equal(new Set(gold).size,3);assert.ok(gold.every(k=>R.cards[k].kind==='金色'));
      assert.ok(R.pick(d,run,i+1,gold[1]));assert.equal(R.pick(d,run,i+1,gold[1]),false);
      if(i===8)assert.equal(d.records.rookie.log[0].gold,gold[1]);
    }
    routes.add(names.join('/'));assert.equal(run.build.picks.filter(k=>k.gold).length,9);
    assert.deepEqual(copy(T.clean(d)),copy(d));
  }
  assert.ok(shapes.size>=6);assert.ok(routes.size>40);assert.equal(bosses.size,8);
  assert.equal(R.gateChance([7,0]),100);assert.equal(R.gateChance([4,7]),0);
  const chances=[1,2,3,4,5].map(n=>R.gateChance([7,n]));assert.ok(chances.every((p,i)=>p>0&&p<(i?chances[i-1]:100)));
  const d=T.empty(),r=T.enroll(d,cfg);r.results=[[7,4]];
  const openings=Array.from({length:500},(_,seed)=>{r.seed=seed;return Number(R.gate(r,1).open);}).reduce((a,b)=>a+b);
  assert.ok(Math.abs(openings/5-R.gateChance([7,4]))<7);
});

for(const mode of ['2d','3d'])test(mode+' Dingding long-racket achievement counts only the actual long-racket point winner and banks once at official settlement',t=>{
  const h=loadGame(),Y=h.YY,T=Y.Tournament,R=Y.CupTrial;t.after(()=>h.app.destroy());
  const d=T.empty(),run=T.enroll(d,{...cfg,court:mode});
  const m=Y.createMatch({courtMode:mode,skills:[Y.skillSet('dingding',['shensuo',null]),Y.skillSet('pupil')]});
  attach(Y,m,run);const p=m.players[0],s=m.shuttle;
  m.tournament={run,index:0};
  function start(){
    m.resetPoint(false);m.phase='rally';
    Object.assign(s,{live:true,held:false,netHit:false,crossedNet:true,lastHitter:1,selfToss:-1,isServe:false,x:-2.3,y:1.7,z:0,vx:-3,vy:0,vz:0});
  }
  for(let i=0;i<4;i++){
    start();m.mechanicalReturn(p,{},'shensuo',false);m.scorePoint(2.4);assert.equal(m.cupEffects.feats.polePoints,i+1);
  }
  start();m.mechanicalReturn(p,{},'shensuo',false);s.netHit=true;m.scorePoint(-2.4);assert.equal(m.cupEffects.feats.polePoints,4);
  start();m.mechanicalReturn(p,{},'shensuo',false);m.touchShuttle(m.players[1],'clear','普通回球',null,.8,true);m.scorePoint(8);
  assert.equal(m.cupEffects.feats.polePoints,4);
  assert.equal(d.progress.polePoints,0);m.score=[7,2];m.winner=0;m.phase='over';assert.ok(T.settle(d,m));assert.equal(T.settle(d,m),false);
  assert.equal(d.progress.polePoints,4);assert.equal(R.goal(d.progress,'ranran').open,false);
  assert.equal(R.goal(d.progress,'ranran').price,Y.Profile.charStatus('ranran').price);
  assert.equal(R.goal(d.progress,'ruibao').open,false);
});

test('previous cups retain their earned player licenses, old hand, route and absence of surprise vaults when reloaded',t=>{
  const h=loadGame(),Y=h.YY,R=Y.CupTrial,T=Y.Tournament;t.after(()=>h.app.destroy());
  const d=T.empty(),run=T.enroll(d,cfg);run.entrants=[run.hero,...run.entrants.filter(k=>k!==run.hero).slice(0,12)];
  run.build=R.newBuild('shensuo',false,Y.GEAR_DEFAULT,1);
  delete d.progress.revision;d.progress.perfect=3;d.progress.rally=6;
  assert.ok(T.settle(d,{tournament:{run,index:0},score:[7,0],winner:0,phase:'over'}));
  const saved=T.clean(copy(d));assert.equal(saved.run.build.version,undefined);
  assert.equal(R.goal(saved.progress,'ranran').open,true);assert.equal(R.goal(saved.progress,'ruibao').open,true);
  assert.deepEqual(copy(R.hand(saved.run)),copy(R.hand(run)));assert.equal(R.gate(saved.run,1),null);
});

test('gold builds pay at the advertised event, respect point resets and leave the opponent loadout intact',t=>{
  const h=loadGame(),Y=h.YY,T=Y.Tournament,R=Y.CupTrial;t.after(()=>h.app.destroy());
  function game(ids){
    const run=legacy(T.enroll(T.empty(),cfg));run.build.picks=ids.map((id,i)=>({round:i+1,id,gold:true}));
    const mine=R.loadout(run,{}),m=Y.createMatch({skills:[mine.skill,Y.skillSet('pupil')],stats:[mine.stats],random:()=>1});
    attach(Y,m,run);const p=m.players[0],r=m.players[1];
    return {m,p,r,hit:(type,q=.8,ctx={})=>m.cupEffects.hit(type,q,ctx)};
  }
  {
    const {m,p,r,hit}=game(['gStorm','gClock','gHook','gMirror','gFerry','gChain']);
    p.energy=0;p.stamina=10;hit('drop',.9);assert.equal(m.shuttle.oppQ,.6);
    hit('clear');assert.equal(p.energy,5);assert.equal(p.stamina,19);
    // 雷池每分首次扣杀 -18；逆手钩 +15、四拍鸣钟 +16/+12；续航两件第 3 次回球 +10/+5、首次救险 +6
    hit('smash');assert.equal(r.stamina,82);hit('smash',.8,{save:true});
    assert.equal(r.stamina,82);assert.equal(p.energy,22);assert.equal(p.stamina,66);
    // 金表发条每分首招 +9；两招各触发灵能两件削对手 10 体
    for(let i=0;i<2;i++)m.emit({type:'skill',p:0,id:'shensuo'});
    assert.equal(p.energy,31);assert.equal(r.stamina,62);
    // 新一分重置后雷池再次生效，且不再保留上一分招式削体
    m.emit({type:'serveReady'});hit('smash');assert.equal(r.stamina,44);
  }
  {
    const {m,p}=game(['gNerve','gDrum','gFlare']);assert.equal(p.energy,Y.C.ENERGY_START+28);p.stamina=20;
    m.emit({type:'point',winner:1,loser:0});assert.equal(p.energy,Y.C.ENERGY_START+40);assert.equal(p.stamina,29);
    m.emit({type:'point',winner:0,loser:1});assert.equal(p.energy,Y.C.ENERGY_START+48);
  }
  for(const id of ['gSilk','gWings','gSpring']){
    const base=game([]),{p,r}=game([id]);for(const [key,factor] of Object.entries(R.cards[id].stats)){
      assert.equal(p.st[key],base.p.st[key]*factor);assert.equal(r.st[key],base.r.st[key]);
    }
  }
});
