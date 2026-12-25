'use strict';
// A controlled exercise, not tournament win rates. Same opponent kits and
// seven-point format for every fixed shot script. Use a fresh process per run.
const assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const attach=require('../minigame/src/cup-effects');
const {Tournament:T,CupTrial:R,C}=Y;
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const patterns=['长短','扣杀','短吊','高远'];
const seed=Number(process.argv[2]??872119);
assert.ok(Number.isSafeInteger(seed),'Expected an integer seed');

function exercise(index,pattern){
  Math.random=rng(seed+index*749);
  const run=T.enroll(T.empty(),{series:'masters',format:'trial',hero:'lingfeng',starter:'tafeng'});
  const stage=R.stage(run,index%3===0?2:0);
  const m=new Y.Match({target:7,cap:11,serveMeterFor:[1],
    skills:[Y.skillSet('lingfeng',[null,null]),Y.skillSet(stage.opponent,stage.kit)]});
  m.tournament={run,index:stage.index};
  attach(Y,m,run,stage);
  const player=new Y.AI(m,0,'hard','lingfeng'),ai=new Y.AI(m,1,stage.level,stage.opponent);
  const {L,SL}=R.tuning(run,stage.index);
  Object.assign(ai,{rival:m.cupRules.rival,L,SL});
  let shot=0,streak=0,longest=0,repeated=0,ticks=0;
  player.chooseServe=()=>pattern==='短吊'?'drop':'clear';
  player.decideShot=pl=>{
    if(pattern==='扣杀')return pl.y>=1.8?'smash':'clear';
    if(pattern==='短吊')return 'drop';
    if(pattern==='高远')return 'clear';
    return shot++%2?'drop':'clear';
  };
  while(m.winner<0&&ticks++<6000/C.DT){
    player.update(C.DT);ai.update(C.DT);m.step(C.DT);
    for(const e of m.events){
      player.observeSkill(e);ai.observeSkill(e);
      if(e.type==='point'){
        shot=0;streak=e.winner===0?streak+1:0;
        longest=Math.max(streak,longest);
        if(streak>1)repeated++;
      }
    }
    m.events.length=0;
  }
  assert.ok(m.winner>=0,pattern+' / '+stage.opponent);
  return {index,pattern,rival:stage.opponent,score:m.score,longest,repeated,ticks};
}
const original=Math.random;
try{
  for(let i=0;i<8;i++)for(const pattern of patterns)console.log(JSON.stringify(exercise(i,pattern)));
}finally{Math.random=original;}
