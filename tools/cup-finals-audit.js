'use strict';
// node tools/cup-finals-audit.js 3|4|5 [--sample] [--active] [--win-market] [--no-seals] > finals.jsonl
// --win-market assumes a 7-4 side win and takes the first two items.
// --active checks active cards every 0.3s using the normal cooldowns.
// One full, seeded master final for each character and preference. Prior rounds only determine legal drops.
const {YY:Y}=require('../server/rooms');
require('../js/char');require('../js/gameplay');
const install=require('../minigame/src/tournament-play'),{Tournament:T,CupTrial:R}=Y;
const assert=require('node:assert/strict');
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const app={...Y.createGameplay(),screen:'tournament',telemetry:{event(){}},R:{showBanner(){}},settings:{sound:false},reset(){},ctrlFor:[],soloCtrl(){},enterGame(){},handleEvent(){}};
Y.Audio={};install(app,Y,{});
const pref={
 power:'gTitan gStorm gSovereign gDrum berserk apexHunter thunder critFeather shockWave jumpSpring powerCore glass switchGrip stepChase',
 trick:'gChrono gFerry gPhantom gSilk gMirror switch netCharge netTrap phantomDrop frost leaf longArm cut pressLine stepChase',
 endure:'gChain gPhoenix gSpring gWings gHook gFerry flowMaster ironLung swiftSole third deepRest comboSpark weave supportTap rescue',
 arcane:'gDynamo gClock gChain gChrono gDrum gFlare bloodEngine skillVortex overdriveHit relay echo shock thrift comboSpark battery coil netCharge',
 gambit:'gPhoenix gSovereign gHook gNerve gDrum bloodEngine berserk fragileEdge gambler rescue mirageStep chase surge breath rescueMid',
};
function choose(run,hand,plan){
  const learn=hand.find(a=>a.startsWith('learn:'));
  if(run.results.length===1&&R.rewardType(run)==='normal'&&learn)return learn;
  const list=pref[plan].split(' ');
  const score=a=>{
    const i=list.indexOf(a.split(':')[0]),tags=R.kit.current(run)?R.kit.tags(a):R.cardTags(a);
    return (i>=0?120-i:0)+(tags.includes(plan)?70:0)+tags.length*2+(a.startsWith('learn:')?6:0);
  };
  return hand.slice().sort((a,b)=>score(b)-score(a))[0];
}
function draw(version,seed,hero,intent){
  const data=T.empty();
  Y.Profile.d.tournament=data;Y.Profile.d.chars=Y.CHARS.map(c=>c.id);
  const run=T.enroll(data,{hero,series:'masters',format:'trial',court:'2d',starter:Y.char(hero).acts[0],
    intent,rulesVersion:version,gear:Y.recommendedGear(hero)},rng(870123+seed));
  if(version===3)require('./cup-legacy-fixture')(run);
  assert.equal(run.rulesVersion,version);
  assert.ok(R.current(run));
  for(let i=0;i<8;i++){
    if(R.isFork(run,i))assert(R.chooseLane(run,i,'elite'));
    const target=T.targetOf(run),opp=target===7?4:11;
    assert(T.settle(data,{tournament:{run,index:i},score:[target,opp],phase:'over',winner:0}));
    while(R.pending(run))assert(R.pick(data,run,i+1,choose(run,R.hand(run),intent)));
    if(process.argv.includes('--win-market')){
      const deal=R.relics.offer(run);
      if(deal){
        assert.ok(R.relics.begin(run,i+1));
        assert.ok(T.settle(data,{tournament:{run,index:i+1,merchant:deal},phase:'over',winner:0,score:[7,4]}));
        assert.ok(R.relics.take(run,i+1,deal.hand.slice(0,2),data.progress));
      }
    }
  }
  return data;
}
// Use the same opponents, opening skills and seeds. Each version earns its own legal hand.
function play(data,seed,version,intent){
  const run=data.run,ki=R.kit;
  if(ki.current(run)&&!R.evolution.current(run)){
    const solo=Object.keys(ki.tactics).find(id=>ki.tactics[id].schools.every(t=>t===intent));
    const best=ki.route(run,solo);
    if(best){
      assert.ok(ki.change(run,best.deck,solo));
      const ids=ki.inventory(run),order=pref[intent].split(' ');
      const score=id=>order.includes(id)?order.indexOf(id):100;
      for(const id of ids.sort((a,b)=>score(a)-score(b)))if(!run.build.equipped[id])ki.receive(run,id);
    }
  }
  assert.deepEqual(T.clean(data).run,run);
  Math.random=rng(7919*(seed+1)+8);T.toss(run,8,'head');app.startCupRound();
  const m=app.match,[p,o]=m.players,ai=Y.createAI(m,0,'hard',run.hero),dt=Y.C.DT;
  const row={market:run.build.trades?.length||0,boss:R.stage(run,8).boss.pattern,version,intent,seed,hero:run.hero,rival:m.battleMeta.chars[1],deck:[...R.buildOf(run).cards],
    tactic:run.build.tactic,ticks:0,low:0,zero:0,early:0,hot:0,full:0,casts:0,points:0,won:0,win:0};
  let returns=0,early=false;
  const base=m.accountReturn;
  m.accountReturn=function(a,...args){
    const res=base.call(this,a,...args);
    if(res&&a===p)returns++;
    return res;
  };
  for(let i=0;i<6000/dt&&m.winner<0;i++){
    if(i%36===0&&process.argv.includes('--active')&&m.phase==='rally'&&m.cupRules?.powers)
      for(const id of m.cupRules.powers.available())m.cupRules.powers.use(id);
    ai.update(dt);app.ais[0].update(dt);m.step(dt);
    if(m.phase==='rally'){
      row.ticks++;row.low+=o.stamina<22;row.zero+=o.stamina===0;
      row.hot+=p.energy>=80;row.full+=p.energy>=99.99;
      if(returns<=3&&o.stamina===0)early=true;
    }
    for(const e of m.events){
      ai.observeSkill(e);app.ais[0].observeSkill(e);
      if(e.type==='skill'&&e.p===0&&e.paid>0)row.casts++;
      if(e.type==='point'){
        row.points++;row.won+=e.winner===0;row.early+=early;returns=0;early=false;
        app.handleEvent(e,m);
      }
    }
    m.events.length=0;
  }
  assert.ok(m.winner>=0&&row.points>0);
  row.win=Number(m.winner===0);
  return row;
}
if(process.argv.includes('--no-seals'))R.relics.seals=()=>[];
const version=Number(process.argv[2]||4);
assert.ok([3,4,5].includes(version));
for(const [i,hero] of Y.CHARS.entries())for(const [j,intent] of R.intents.entries()){
  if(process.argv.includes('--sample')&&j!==i%R.intents.length)continue;
  const seed=602+i*5+j;
  const data=draw(version,seed,hero.id,intent);
  console.log(JSON.stringify(play(data,seed,version,intent)));
}
