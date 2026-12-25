'use strict';
// node tools/cup-balance-audit.js [seeds per series] [player AI]
// Replay the real WeChat match setup. Score each fixture independently, then
// advance a fixed 7:4 / 15:11 route so every seed samples all nine stages.
const {YY:Y}=require('../server/rooms');
require('../js/char');
require('../js/gameplay');
const install=require('../minigame/src/tournament-play');
const {Tournament:T,CupTrial:R}=Y;
const assert=require('node:assert/strict');
const seeds=Number(process.argv[2]??5),playerLevel=process.argv[3]||'normal';
assert.ok(Number.isInteger(seeds)&&seeds>=0&&Y.AI_LEVELS[playerLevel]);
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const app={...Y.createGameplay(),R:{showBanner(){}},settings:{sound:false},reset(){},ctrlFor:[],soloCtrl(){},enterGame(){},handleEvent(){}};
Y.Audio={};
install(app,Y,{});
function start(seed,series){
  const data=Y.Profile.d.tournament=T.empty(),hero=R.starters[seed%3];
  const run=T.enroll(data,{hero,series,format:'trial',starter:Y.char(hero).acts[0],intent:R.intents[seed%5],gear:Y.recommendedGear(hero)},rng(71279+seed));
  return {data,run};
}
function advance(data,run,i){
  const target=T.targetOf(run),score=[target,target===7?4:11];
  assert.ok(T.settle(data,{tournament:{run,index:i},score,phase:'over',winner:0}));
}
function take(data,run,seen){
  while(R.pending(run)){
    const hand=R.hand(run);
    assert.equal(new Set(hand).size,3);
    for(const id of hand)if(R.cards[id])seen?.add(id);
    const id=hand.find(id=>R.kit.tags(id).includes(run.build.intent))||hand[1];
    assert.ok(R.pick(data,run,run.results.length,id));
  }
}
function survey(){
  let total=0,repeats=0,full=0,moves=0,three=0;
  const seen=new Set(),counts=Object.fromEntries(Object.keys(R.kit.tactics).map(k=>[k,0]));
  for(let seed=0;seed<500;seed++){
    const {data,run}=start(seed,'open');
    for(let i=0;i<8;i++){
      if(R.isFork(run,i))R.chooseLane(run,i,seed%2?'club':'elite');
      advance(data,run,i);
      if(R.guaranteed(run,i+1,R.buildOf(run).cards)){
        const copy=structuredClone(run);
        assert.ok(R.redraw(copy,i+1));total++;
        if(R.hand(run)[1]===R.hand(copy)[1])repeats++;
      }
      take(data,run,seen);
    }
    const choices=R.kit.routes(run);
    moves+=choices.length;
    if(choices.length>=3)three++;
    for(const k of choices)counts[k]++;
    if(choices.some(k=>R.kit.tactics[k].schools.every(t=>t===run.build.intent)))full++;
    assert.deepEqual(T.clean(data).run,run);
  }
  console.log({routes:500,full,guaranteedRedraws:total,sameMiddle:repeats,mean:moves/500,three,counts,
    missing:Object.keys(R.cards).filter(id=>!seen.has(id))});
}
function play(run,seed,i){
  Math.random=rng(7919*(seed+1)+i);
  T.toss(run,i,'head');
  app.startCupRound();
  const m=app.match,ai=Y.createAI(m,0,playerLevel,run.hero);
  const dt=Y.C.DT;
  for(let tick=0;tick<1200/dt&&m.winner<0;tick++){
    ai.update(dt);app.ais[0].update(dt);m.step(dt);
    for(const e of m.events)if(e.type==='point')app.handleEvent(e,m);
    m.events.length=0;
  }
  assert.ok(m.winner>=0&&Number.isFinite(m.shuttle.x+m.shuttle.y),[seed,i,m.score]);
  for(const p of m.players)assert.ok(p.energy>=0&&p.energy<=100&&p.stamina>=0&&p.stamina<=100);
  return m.score;
}
survey();
for(const {id} of T.series){
  const rows=Array.from({length:9},()=>({wins:0,points:0,total:0}));
  for(let seed=0;seed<seeds;seed++){
    const {data,run}=start(seed,id);
    rows.forEach((row,i)=>{
      if(R.isFork(run,i))R.chooseLane(run,i,'club');
      const [a,b]=play(run,seed,i);
      row.wins+=Number(a>b);row.points+=a;row.total+=a+b;
      advance(data,run,i);take(data,run);
    });
  }
  if(seeds)console.log(id,playerLevel,'wins / '+seeds,rows.map(r=>r.wins).join(' '),'point share %',rows.map(r=>Math.round(100*r.points/r.total)).join(' '));
}
