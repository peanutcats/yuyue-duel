'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const attach=require('../minigame/src/cup-effects');
const {Tournament:T,CupTrial:R,C}=Y;
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);

function court({series='masters',idx=8,stage,id='lingfeng',kit,art=false,version=5}={}){
  const d=T.empty();d.progress.inherited=['sun'];
  const run=T.enroll(d,{format:'trial',series,hero:'sun',starter:'gongdan',rulesVersion:version});
  if(art){run.build.picks.push({id:'art:gongdan',round:1});R.kit.receive(run,'art:gongdan');}
  stage??=R.stage(run,idx);
  const m=new Y.Match({skills:[Y.skillSet('sun',['gongdan',null]),Y.skillSet(id,kit)]});
  m.tournament={run,index:idx};m.phase='rally';attach(Y,m,run,stage);
  const [p,o]=m.players,s=m.shuttle,ai=new Y.AI(m,1,'hard',id);
  const {L,SL}=R.tuning(run,idx);
  Object.assign(ai,{L,SL,rival:m.cupRules.rival});
  return {m,p,o,s,ai,run,q:m.cupRules.q,rival:ai.rival};
}

// Start a real drop into Sun's board. Only regular jump and shot buttons
// after the catch, no edits to positions, contact quality or shot velocity.
function rebound(seed,depth,btn,series,idx,art){
  const previous=Math.random;Math.random=rng(seed);
  try{
    const {m,p,o,s,ai}=court({series,idx,art});
    p.x=-depth-.62;p.energy=60;o.x=3.4;
    assert.ok(m.useSkill(p,0));
    Object.assign(s,{x:3.8,y:2.45,live:true,held:false,lastHitter:1,isServe:false});
    const v=m.resolveShot(o,'drop',.9,false);
    Object.assign(s,{vx:v.vx,vy:v.vy,speed:Math.hypot(v.vx,v.vy),shot:v.type});m.rePred();
    for(let i=0;i<4/C.DT&&s.selfToss!==0;i++)m.step(C.DT);
    assert.equal(s.tossSkill,'gongdan');
    m.events.length=0;
    const attackAt=m.time+m.pred.pts.find(k=>k.vy<0&&k.y<3.13).t;
    let jump=false,swing=false,shot,base;
    for(let i=0;i<4/C.DT&&m.phase==='rally';i++){
      if(!jump&&attackAt-m.time<.39){jump=true;m.inputs[0].presses.push({btn:'jump'});}
      if(!swing&&attackAt-m.time<.11){swing=true;m.inputs[0].presses.push({btn});}
      ai.update(C.DT);
      if(!shot){
        assert.equal(ai.plan,null);
        assert.deepEqual(m.inputs[1].presses,[]);
        assert.ok(o.x>2.5,'the opponent must not rush the net for a self-toss');
      }
      m.step(C.DT);
      for(const e of m.events)if(e.type==='hit'){
        if(!e.p){
          shot=e.shot;base=o.x;
          assert.equal(shot,btn);
          if(art)assert.ok(btn==='drop'?s.cupAir.leaf:s.cupAir.pace>1);
        }else{
          assert.ok(shot&&base>2.5&&e.x>C.SHUTTLE_R&&!e.device);
          return true;
        }
      }
      m.events.length=0;
    }
    assert.ok(shot);
    return false;
  }finally{Math.random=previous;}
}
test('a near-net board setup is guarded, then the actual smash or drop can be returned',()=>{
  for(const btn of ['smash','drop'])for(const art of [false,true]){
    let returns=0;
    for(const depth of [.85,1.55])for(let j=0;j<6;j++)
      returns+=rebound(1746+j*133,depth,btn,'masters',8,art);
    assert.ok(returns>=8,btn+' art='+art+' returned '+returns+'/12');
  }
  for(const [series,idx] of [['rookie',0],['open',4]])rebound(1746,.85,'smash',series,idx,false);
});

test('other self-passes do not lure the receiver forward or spend a skill, even without another hit event',()=>{
  for(const id of ['jieli','fuzhi','meida','caiqiu','tianan','fanlun','huiguo','xingmen','yueliang']){
    const {m,s,o,ai}=court({id:'dingding',kit:['xuanpai','shensuo']});
    Object.assign(s,{x:-1.4,y:2.8,vx:0,vy:1,live:true,held:false,lastHitter:0,selfToss:0,tossSkill:id});
    m.rePred();o.x=1.8;o.energy=100;
    ai.update(C.DT);m.time+=.4;ai.update(C.DT);
    assert.ok(m.inputs[1].move<0,id);assert.equal(ai.plan,null);assert.deepEqual(m.inputs[1].presses,[]);
    Object.assign(s,{x:.3,vx:4.2,vy:-1,crossedNet:true,selfToss:-1,shot:'drop'});m.rePred();
    ai.update(C.DT);m.time=ai.reactAt+.001;ai.update(C.DT);
    assert.ok(ai.plan?.standX>0,id);
  }
});

test('a visible deflection replaces a committed destination but a hidden path is ignored',()=>{
  const {m,s,ai}=court({stage:{persona:'counter'}});
  Object.assign(ai.L,{err:0,smash:0});
  Object.assign(s,{live:true,held:false,x:-2.5,y:2.2,vx:16,vy:12,lastHitter:0,shot:'clear'});
  m.rePred();ai.update(C.DT);m.time=ai.reactAt+.01;ai.update(C.DT);
  const first=ai.plan;assert.ok(first);
  Object.assign(s,{x:.3,y:2.2,vx:1,vy:-.9,crossedNet:true,shot:'drop'});s.ver++;m.rePred();
  s.hide=true;ai.update(C.DT);assert.equal(ai.plan,first);
  s.hide=false;ai.update(C.DT);assert.equal(ai.plan,null);
  m.time=ai.reactAt+.01;ai.update(C.DT);assert.ok(ai.plan.standX<first.standX-1);
});

test('rivals use equipped skills, active fields and actual player momentum to select a return',()=>{
  const {m,p,ai,rival}=court({stage:{act:1,persona:'power'}});
  m.random=()=>0;
  const pl={band:'over',x:3.7,y:2.1};
  p.x=-2.9;p.kit=Y.skillSet('ranran',['jiewang','tangqiu']);
  assert.equal(rival.shot(ai,pl),'clear');
  p.kit=Y.skillSet('dong',['rongzai','lingxin']);p.cnt.club={ready:{rongzai:{t:3}}};
  assert.equal(rival.shot(ai,pl),'drop');
  p.cnt.club.ready={};p.x=-3.3;p.vx=-3.2;
  assert.equal(rival.shot(ai,pl),'drop');assert.ok(pl.aim.y<0);
  p.vx=3.2;assert.equal(rival.shot(ai,pl),'clear');assert.ok(pl.aim.y>0);
  m.shuttle.hide=true;assert.equal(rival.shot(ai,pl),undefined);
});

function opportunity(id,kit,pattern){
  const a=court({id,kit,stage:{act:2,boss:pattern?{pattern}:null}});
  const {ai,m,o,p,s}=a;
  Object.assign(s,{live:true,held:false,shot:'drop',lastHitter:0,x:1.1,y:1.8,vx:2,vy:-1,crossedNet:true});
  m.rePred();m.time=.1;o.energy=60;p.x=-3.3;o.x=2.7;
  ai.reactAt=0;ai.SL={...ai.SL,chance:1};
  ai.plan={band:'low',standX:o.x,x:1.9,y:1.4,tContact:m.time+.35};
  return a;
}
test('technician revalidates a telegraphed skill and never fires a timer into a lost opportunity',()=>{
  const {ai,m,o,q}=opportunity('sun',['kongjie',null],'tech');
  ai.thinkSkill(true);assert.equal(q.program,undefined);
  Object.assign(ai.plan,{band:'smash',y:3,tContact:1.4});m.time=.4;
  ai.thinkSkill(true);assert.equal(q.program,'kongjie');assert.deepEqual(m.inputs[1].presses,[]);
  m.time=q.programAt+.05;Object.assign(ai.plan,{band:'low',y:1.4});ai.thinkSkill(true);
  assert.deepEqual(m.inputs[1].presses,[]);assert.equal(o.energy,60);
  m.time+=.25;Object.assign(ai.plan,{band:'smash',y:3});ai.thinkSkill(true);
  assert.deepEqual(m.inputs[1].presses,[{btn:'skill'}]);
  m.step(C.DT);assert.ok(m.clubReady(o,'kongjie'));
  assert.equal(o.energy,60-Y.SKILLS.kongjie.cost+8);
});
test('rescue beats preparation, moves aim at contact and an expected out gets no cast',()=>{
  const {ai,m,o,s}=opportunity('dong',['lingxin','rongzai']);
  o.energy=22;ai.thinkSkill(true);assert.deepEqual(m.inputs[1].presses,[]);
  s.clubShot={load:true,owner:0};m.time+=.14;ai.thinkSkill(true);
  assert.equal(m.inputs[1].presses[0].btn,'skill2');
  const b=opportunity('sun',['ouzhou','kongjie']);
  b.ai.plan.leave=true;b.ai.thinkSkill(true);assert.deepEqual(b.m.inputs[1].presses,[]);
  Object.assign(b.ai.plan,{standX:5.2,leave:false});b.ai.thinkSkill(true);
  assert.deepEqual(b.m.inputs[1].presses,[{btn:'skill',aim:{x:-1,y:0}}]);
});
test('the free second step is saved until the contact moves out of running range',()=>{
  const {ai,m,o}=opportunity('sun',['ouzhou',null]);
  assert.ok(m.useSkill(o,0,{aim:1}));
  const paid=o.energy;
  for(let i=0;i<36;i++)m.step(C.DT);
  assert.ok(Y.skillRecastReady(m,o,'ouzhou'));
  Object.assign(ai.plan,{standX:o.x,tContact:m.time+.35});
  ai.thinkSkill(true);assert.deepEqual(m.inputs[1].presses,[]);
  ai.plan.standX=o.x+2;
  ai.thinkSkill(true);assert.deepEqual(m.inputs[1].presses,[{btn:'skill',aim:{x:-1,y:0}}]);
  m.step(C.DT);assert.equal(o.energy,paid);
});
test('a fake setup needs a reachable ball inside its warm-up and catch window',()=>{
  const {ai,m,p,o}=opportunity('tianchu',['meida',null]);
  p.x=-4.8;
  ai.plan.tContact=m.time+1;
  ai.thinkSkill(true);assert.deepEqual(m.inputs[1].presses,[]);
  m.time+=.14;ai.plan.tContact=m.time+.32;
  ai.thinkSkill(true);assert.deepEqual(m.inputs[1].presses,[{btn:'skill'}]);
  m.step(C.DT);
  assert.ok(o.cnt.mirage.ready.meida);
  assert.equal(ai.rival.waitForLift(ai.plan),true);
});
test('all eight guardians have distinct perks, triggered by successful actions with per-point limits',()=>{
  const {run}=court(),stages={};
  for(let seed=1;seed<=80;seed++){
    const stage=R.stage({...run,seed},8);stages[stage.boss.pattern]=stage;
  }
  assert.equal(Object.keys(stages).length,8);
  assert.equal(stages.duo.boss.shiftHeal,24);assert.ok(stages.duo.secondStyle);
  assert.equal(stages.tech.energy,28);assert.equal(stages.net.stats.accel,1.12);
  assert.equal(stages.cannon.stats.power,1.10);assert.equal(stages.wall.stats.stamCost,.88);
  for(const [pattern,incoming,reply,stam,energy] of [
    ['wall','smash','block',14,0],['net','drop','kill',8,0],['cannon','clear','smash',0,6],
    ['storm','clear','smash',10,8],['chase','clear','clear',0,7],['mirror','drop','drop',0,10]
  ]){
    const {m,o,p,s,rival,ai}=court({stage:stages[pattern]});
    if(pattern==='mirror')for(let n=0;n<2;n++){
      m.emit({type:'hit',p:0,shot:incoming});m.emit({type:'point',winner:0});m.emit({type:'serveReady'});
    }
    o.x=3.2;o.stamina=50;o.energy=20;
    if(pattern==='chase'){
      p.vx=3;s.lastHitter=0;s.live=true;o.slow=.6;
      rival.observe(ai);assert.equal(rival.shot(ai,{band:'over',x:2.9,y:2.1}),'clear');
    }
    for(let i=0;i<3;i++){
      m.emit({type:'hit',p:0,shot:incoming});
      m.emit({type:'hit',p:1,shot:reply,x:1.5});
    }
    if(pattern==='chase')assert.equal(o.slow,0);
    assert.equal(o.energy,20+energy,pattern);assert.equal(o.stamina,50+stam,pattern);
  }
  assert.equal(court({version:4}).rival,undefined);
});

// Drive the same event stream the match emits. Never put the player's next
// choice on the input queue to teach the AI a pattern.
function lesson(series='masters',stage={act:0,persona:'length'}){
  const a=court({series,stage,idx:0}),{m}=a;
  m.random=()=>.25;
  const hit=(p,shot,props={})=>m.emit({type:'hit',p,shot,...props});
  function point(winner=0,kind='winner',x=1.2){
    m.emit({type:'point',kind,winner,loser:1-winner,x});
    m.server=winner;m.emit({type:'serveReady',server:winner});
  }
  return {...a,hit,point};
}

test('master reads the pattern before contact in every act, without changing gameplay stats',()=>{
  for(const stage of [{act:0},{act:1,elite:true},{act:2,boss:{pattern:'cannon'}}]){
    const {hit,point,rival,q,ai,m,o}=lesson('masters',stage);
    const stats={...o.st},initial=[o.energy,o.stamina];
    for(let n=0;n<2;n++){
      hit(0,'clear');hit(1,'clear');hit(0,'slice');point();
    }
    hit(0,'clear');hit(1,'drop');
    assert.equal(q.expect.kind,'short');
    const depth=rival.home(3.6);
    assert.ok(depth<2.45,depth);
    hit(0,'drop');
    assert.ok(q.readBall.confidence>.6);
    Object.assign(ai,{reactAt:m.time+.3,err:.4,resid:.2});
    rival.receive(ai,false);
    assert.ok(ai.reactAt>m.time&&ai.reactAt<m.time+.25);
    assert.deepEqual(o.st,stats);assert.deepEqual([o.energy,o.stamina],initial);
    assert.ok(m.events.some(e=>e.type==='cupProc'&&e.p===1&&e.label.includes('防短球')));
  }
});

test('master distinguishes two three-shot chains, then abandons a contradicted prediction',()=>{
  const {hit,point,q}=lesson();
  function start(first){
    hit(0,first);hit(1,'clear');hit(0,'drive');hit(1,'drop');
  }
  for(let i=0;i<2;i++){
    start('clear');hit(0,'net');point();
    start('drop');hit(0,'smash');point(0,'winner',4);
  }
  start('clear');assert.equal(q.expect.kind,'short');
  hit(0,'smash');assert.equal(q.readBall,null);point(0,'winner',4);
  start('clear');assert.notEqual(q.expect?.kind,'short');
  hit(0,'smash');point(0,'winner',4);
  start('clear');assert.equal(q.expect.kind,'attack');
  hit(0,'smash');point(0,'winner',4);
  for(let n=0;n<7;n++)point(1,'error');
  start('clear');assert.equal(q.expect,null);
});

test('learning changes both serve selection and receiving depth, without assuming an ace',()=>{
  const {m,hit,point,ai,rival,q}=lesson();
  for(let i=0;i<2;i++){
    hit(1,'lserve',{serve:true});hit(0,'smash');point(0,'winner',4.1);
  }
  assert.equal(rival.serve(ai),'drop','stop giving away the same return winner');
  for(let i=0;i<2;i++){
    hit(0,'sserve',{serve:true});hit(1,'drop');hit(0,'kill');point();
  }
  assert.equal(q.expect.kind,'short');
  assert.ok(rival.receiveDepth()<2.9);
  m.phase='serve';m.players[1].x=2.9;ai.update(C.DT);
  assert.ok(m.inputs[1].move>0);
  hit(0,'lserve',{serve:true});assert.equal(q.readBall,null);
});

test('repeated losing feeds change, successful alternatives reinforce, errors are attributed to our own stroke',()=>{
  const {hit,point,rival,ai,q,m}=lesson();
  const low={band:'low',x:2.2,y:1.2};
  for(let i=0;i<2;i++){
    hit(0,'drive');hit(1,'clear');hit(0,'smash');point(0,'winner',4.4);
  }
  hit(0,'drive');assert.equal(rival.shot(ai,low),'drop');
  hit(1,'drop');point(1,'winner',-1.2);
  hit(0,'drive');assert.equal(rival.shot(ai,low),'drop');
  hit(1,'drop');point(1,'winner',-1.2);
  assert.ok(m.events.some(e=>e.label?.includes('变招')));
  for(let i=0;i<3;i++){
    hit(0,'smash');hit(1,'block');point(0,'error');
    assert.equal(q.adapt,undefined);
  }
  hit(0,'smash');assert.equal(rival.shot(ai,low),'clear');
});

test('master learns a visible backboard follow-up after its reaction delay, even when other winners differ',()=>{
  const {hit,point,ai,m,q,rival,s}=lesson();
  function board(){
    Object.assign(s,{selfToss:0,lastHitter:0});
    hit(0,'lift',{device:true,skill:'gongdan'});
  }
  for(let i=0;i<2;i++){
    board();hit(0,'drop');point();
    hit(0,'smash');point(0,'winner',4.2);
  }
  board();rival.observe(ai);assert.ok(!q.expect);
  m.time+=ai.L.react+.01;rival.observe(ai);
  assert.equal(q.expect.kind,'short');
  assert.ok(rival.home(3.3)<2.65);
  hit(0,'kill');assert.equal(q.readBall,null);
});

test('master excludes autonomous returns, concealment and stealth and starts each match clean',()=>{
  const {hit,point,m,q,s}=lesson();
  for(let i=0;i<3;i++){
    m.emit({type:'skill',p:0,id:'jingxiang'});assert.ok(!q.setup);
    hit(0,'clear');hit(1,'drop');hit(0,'kill',{device:true});point();
    s.hide=true;hit(0,'clear');hit(1,'drop');hit(0,'kill');s.hide=false;point();
  }
  hit(0,'clear');hit(1,'drop');assert.equal(q.expect,null);
  for(let i=0;i<4;i++){hit(0,'clear');hit(1,'drop');}
  assert.equal(q.expect.kind,'long','repetition within the current rally is enough');
  const other=lesson();other.hit(0,'clear');other.hit(1,'drop');assert.equal(other.q.expect,null);
  for(const series of ['rookie','open']){
    const b=lesson(series);
    for(let i=0;i<4;i++){b.hit(0,'drop');b.hit(1,'drop');b.hit(0,'smash');b.point();}
    b.hit(0,'drop');b.hit(1,'drop');assert.equal(b.q.expect,undefined);
    assert.equal(b.rival.receiveDepth(),2.9);
  }
});

test('repeated fast net interceptions are anticipated only when the visible ball offers the same opening',()=>{
  const {hit,point,s,ai,m,q,rival,p}=lesson();
  for(let i=0;i<2;i++){
    hit(0,'lift');hit(1,'clear');hit(0,'kill');point(0,'winner',3.3);
  }
  hit(0,'lift');hit(1,'clear');
  assert.equal(q.guardNet,true);
  p.x=-1.45;Object.assign(s,{x:-1.1,y:2.1,lastHitter:1,crossedNet:true,live:true,held:false,hide:true});
  rival.observe(ai);assert.equal(q.guardNet,true);
  s.hide=false;rival.observe(ai);assert.equal(q.guardNet,false);
  assert.ok(ai.homeD>2.8&&ai.homeD<3.4);
  hit(0,'kill');ai.reactAt=m.time+.3;
  rival.receive(ai,false);assert.ok(ai.reactAt>m.time+.05&&ai.reactAt<m.time+.1);
  hit(1,'clear');hit(0,'drop');assert.equal(q.readBall,null);
});

test('a long rally cannot bury a repeated losing answer from the previous point',()=>{
  const {hit,point,ai,m,rival}=lesson();
  for(let i=0;i<2;i++){
    for(let j=0;j<60;j++){hit(0,'lift');hit(1,'slice');}
    hit(0,'drive');hit(1,'clear');hit(0,'kill');point();
  }
  m.random=()=>.999;
  hit(0,'drive');
  assert.equal(rival.shot(ai,{band:'low',x:2.9,y:1.4}),'drop');
});

test('repeated net rushes can be learned and abandoned within a single point',()=>{
  const {hit,q}=lesson();
  for(let n=0;n<2;n++){hit(0,'kill');hit(1,'clear');}
  assert.equal(q.guardNet,true);
  for(let n=0;n<12;n++){hit(0,'clear');hit(1,'drop');}
  assert.equal(q.guardNet,false);
});

test('master saves a rear-court half-smash for the next short lift during sustained clears',()=>{
  const {hit,rival,ai,p,o}=lesson();
  p.x=-3.3;o.onGround=true;o.stamina=48;
  for(let i=0;i<4;i++){hit(0,'clear');hit(1,'drop');}
  hit(0,'clear');
  assert.notEqual(rival.shot(ai,{band:'over',x:5.2,y:2.12}),'smash');
  hit(1,'clear');hit(0,'lift');
  assert.equal(rival.shot(ai,{band:'over',x:3.1,y:2.12}),'smash');
});

test('consecutive losses accelerate recovery only for the predicted finish and reset after winning',()=>{
  const {hit,point,ai,m,q,rival,s}=lesson();
  for(let i=0;i<2;i++){
    hit(0,'clear');hit(1,'lift');hit(0,'drop');point();
  }
  assert.equal(q.repeatLoss,'short');
  hit(0,'clear');hit(1,'lift');
  Object.assign(s,{lastHitter:1,live:true,held:false});ai.homeAt=m.time+.32;
  rival.observe(ai);assert.ok(ai.homeAt<=m.time+.04);
  hit(0,'smash');assert.equal(q.readBall,null,'a read never follows the actual input');
  hit(1,'block');point(1,'winner',-1.5);
  assert.equal(q.repeatLoss,undefined);
});
