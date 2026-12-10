'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const { Rooms, YY } = require('../server/rooms');
require('../js/ai');
const clone = x => JSON.parse(JSON.stringify(x)), same = (a, b, msg) => assert.deepEqual(clone(a), clone(b), msg);
function match(id, acts, i=0) {
  const kits=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];kits[i]={passive:YY.char(id).passive,act:acts || YY.char(id).acts.slice(0,2)};
  const m=new YY.Match({skills:kits});m.phase='rally';m.players.forEach(p=>{p.energy=100;p.x=p.side*3;});return m;
}
function ball(m,i=0,extra={}) {const p=m.players[i];Object.assign(m.shuttle,{x:p.x+p.dir,y:2,vx:-p.dir*8,vy:-1,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-i,ctl:null,...extra});m.rePred();}
function cast(m,i,id,aim) {const p=m.players[i];p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}

test('directional skills ignore movement, accept continuous vectors and mirror around the net',()=>{
  for(const [id,char,entity] of [['fanshe','xiaohong','geoNode'],['shensuo','dingding','pole'],['youyou','dingding','yoyo'],['yueliang','xingxing','moon']]) {
    const states=[];
    for(const move of [-1,1]) {const m=match(char,[id]);ball(m);m.inputs[0].move=move;cast(m,0,id,{x:-.6,y:.8});const e=m.entOf(entity,0);states.push(clone(e));assert.equal(m.inputs[0].move,move);}
    assert.deepEqual(states[0],states[1],id+' must not bind to movement');
    const a=match(char,[id]),b=match(char,[id],1);ball(a);ball(b,1);cast(a,0,id,{x:.6,y:.8});cast(b,1,id,{x:.6,y:.8});
    const x=a.entOf(entity,0),y=b.entOf(entity,1);assert.ok(Math.abs(x.x+y.x)<1e-9);assert.equal(x.y,y.y);
  }
  assert.equal(YY.cleanSkillAim({x:NaN,y:1}),0);assert.equal(YY.cleanSkillAim(Infinity),0);
  assert.ok(Math.hypot(...Object.values(YY.cleanSkillAim({x:20,y:20})))<=1.000001);
});

test('touch aiming holds until release, leaves movement active and supports cancellation and a second finger',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY:Y}=h;
  Y.Profile.unlock('char','dingding');Y.Profile.choose('char','dingding');Y.Profile.setKit('dingding',['shensuo','youyou']);app.startAI('easy');
  app.ais=[];const m=app.match;m.phase='rally';m.shuttle.live=false;m.players[0].energy=100;
  const b=app.ui.controls.find(b=>b.action==='skill'),left=app.ui.controls.find(b=>b.dir<0),jump=app.ui.controls.find(b=>b.action==='jump');
  h.touch('Start',[[1,left.x,left.y],[2,b.x,b.y]]);assert.equal(app.ctrlFor[0].move(),-1);assert.deepEqual([...app.ctrlFor[0].queue],[]);
  h.touch('Move',[[2,b.x-35,b.y-50]]);h.touch('Start',[[3,jump.x,jump.y]]);h.touch('End',[[3,jump.x,jump.y]]);
  assert.equal(app.ctrlFor[0].queue[0],'jump');h.touch('End',[[2,b.x-35,b.y-50]]);
  const shot=app.ctrlFor[0].queue[1];assert.equal(shot.btn,'skill');assert.ok(shot.aim.x<0&&shot.aim.y>0);assert.equal(app.ctrlFor[0].move(),-1);
  app.tick(Y.C.DT);assert.ok(m.entOf('pole',0));assert.equal(m.players[0].energy,100-Y.SKILLS.shensuo.cost);
  h.touch('Start',[[4,b.x,b.y]]);h.touch('Move',[[4,b.cancel.x,b.cancel.y]]);h.touch('End',[[4,b.cancel.x,b.cancel.y]]);
  assert.equal(app.ctrlFor[0].queue.length,0,'cancel does not enqueue or spend energy');
  h.touch('Start',[[5,b.x,b.y]]);h.touch('Cancel',[[5,b.x+30,b.y-40]]);assert.equal(app.ctrlFor[0].queue.length,0);
  h.touch('Start',[[6,b.x,b.y]]);app.hide();assert.equal(app.input.pointers.size,0);assert.equal(app.ctrlFor[0].move(),0);
});

test('pole and yoyo intercept swept paths at arbitrary angles and leave only one valid hit',()=>{
  for(const id of ['shensuo','youyou'])for(const angle of [-.45,.4,1.25,2.4]) {
    const m=match('dingding',[id]),p=m.players[0];p.x=-3.5;
    cast(m,0,id,{x:Math.cos(angle),y:Math.sin(angle)});const e=m.entOf(id==='shensuo'?'pole':'yoyo',0);
    if(id==='shensuo'){e.L=1.4;m.poleHead(p,e);}else{e.d=1.4;m.yoyoHead(p,e);e.ph=1;}
    ball(m,0,{x:e.x+.55,y:e.y,vx:-60,vy:0,path:[[e.x-.55,e.y,60,0],[e.x+.55,e.y,60,0]]});
    e.px=e.x;e.py=e.y;
    if(id==='shensuo')m.poleTry(p,e);else m.skStep(.001);
    assert.equal(m.shuttle.lastHitter,0,id+' angle '+angle);assert.ok(p.buff.overclock>0);
    if(id==='shensuo')assert.ok(!m.pred.netHit&&m.pred.landX>0&&m.pred.landX<YY.C.HALF,id+' return stays in court');else assert.equal(m.shuttle.ctl?.k,'yoyo','yoyo captures for a manual return');
    const n=m.hitCount;m.skStep(.01);assert.equal(m.hitCount,n,'one ball cannot be hit twice by one device');
  }
});

test('yoyo stays at its aimed world position while the player can move and swing',()=>{
  const m=match('dingding',['youyou']);cast(m,0,'youyou',{x:.6,y:.8});const p=m.players[0],e=m.entOf('yoyo',0);
  for(let i=0;i<60;i++)m.skStep(YY.C.DT);
  const x=e.x,y=e.y;p.x-=1;m.skStep(YY.C.DT);assert.equal(e.x,x);assert.equal(e.y,y);assert.equal(m.mods(p).noSwing,0);
  cast(m,0,'youyou');const energy=p.energy;cast(m,0,'youyou');assert.equal(p.energy,energy+6);assert.ok(!m.entOf('yoyo',0));
});

test('pole can redirect its sweep and recasts are rejected after the point ends',()=>{
  const m=match('dingding',['shensuo']),p=m.players[0];cast(m,0,'shensuo',{x:1,y:0});const e=m.entOf('pole',0);e.L=2;
  const energy=p.energy;cast(m,0,'shensuo',{x:0,y:1});assert.equal(e.a,Math.PI/2);assert.equal(p.energy,energy);
  m.phase='point';p.skillCd=0;assert.equal(m.useSkill(p,0),false);
});

test('wealth tiers set outfits and stats at exact thresholds; debt below zero jails him; savings last only this match',()=>{
  const m=match('guoge'),p=m.players[0];assert.equal(p.market.coins,500);
  const cases=[[1,0],[99,0],[100,1],[299,1],[300,2],[599,2],[600,3],[899,3],[900,4],[1200,5],[1599,5],[1600,6]];
  for(const [coins,tier]of cases){m.marketGain(p,coins-p.market.coins);assert.equal(p.market.tier,tier);assert.equal(m.mods(p).move,YY.MARKET_TIERS[tier].move);}
  m.resetPoint(false);assert.equal(p.market.coins,1600);m.resetPoint(true);assert.equal(p.market.coins,500);
  const log=[];m.emit=e=>log.push(e);
  m.marketGain(p,-500);assert.equal(p.market.coins,0);assert.ok(YY.marketDebt(0));assert.equal(m.mods(p).move,YY.MARKET_DEBT.move);assert.equal(m.mods(p).jump,YY.MARKET_DEBT.jump);
  assert.ok(m.entOf('jail',0),'jail bars drop');assert.ok(log.some(e=>e.label==='负债入狱！'));
  m.marketGain(p,-10000);assert.equal(p.market.coins,YY.MARKET_MIN);
  m.marketGain(p,1500);assert.ok(log.some(e=>e.label==='还清债务 · 出狱'));m.marketGain(p,20000);assert.equal(p.market.coins,9999);
});

test('coins follow the rally: returns, perfect shots, won and lost points; no random market remains',()=>{
  const m=match('guoge',['ganggan','qiquan']),p=m.players[0];
  assert.equal(m.sk.market,undefined,'no stock index');assert.equal(typeof m.marketStep,'undefined');
  m.skAfterHit(p,{type:'clear'},.6,{});assert.equal(p.market.coins,515);
  m.skAfterHit(p,{type:'smash'},.9,{});assert.equal(p.market.coins,545);
  m.skAfterHit(p,{type:'drive'},.9,{device:true});assert.equal(p.market.coins,545,'devices do not pay');
  m.skPointEnd(3,0,1,'winner');assert.equal(p.market.coins,645);
  m.skPointEnd(-3,1,0,'winner');assert.equal(p.market.coins,525);
});

test('bet on this point pays x3 before the serve and x2 in a rally; losing keeps nothing; debt is allowed',()=>{
  const m=match('guoge',['ganggan','jiepan']),p=m.players[0];
  m.phase='serve';assert.ok(cast(m,0,'ganggan'));same(p.market.bet,{stake:100,odds:3});assert.equal(p.market.coins,400);assert.equal(m.mods(p).move,1,'betting no longer grants free movement');
  assert.ok(!cast(m,0,'ganggan'),'one bet per point');
  m.skPointEnd(3,0,1,'winner');assert.equal(p.market.coins,400+100+300);assert.equal(p.market.bet,null);
  m.phase='rally';p.energy=100;assert.ok(cast(m,0,'ganggan'));assert.equal(p.market.bet.odds,2);m.skPointEnd(-3,1,0,'winner');assert.equal(p.market.coins,800-100-120);
  m.marketGain(p,30-p.market.coins);p.energy=100;m.resetPoint(false);m.phase='rally';assert.ok(cast(m,0,'ganggan'),'can borrow');assert.ok(p.market.coins<0);
  assert.ok(m.castCheck(p,'jiepan'),'broke: cannot throw red packets');
});

test('red packets land in the opponent half; stepping on one makes them stop to pick it up, jumping avoids it',()=>{
  const m=match('guoge',['jiepan','qiquan']),p=m.players[0],o=m.players[1];
  assert.ok(cast(m,0,'jiepan'));const ps=m.entsOf('packet',0);assert.equal(ps.length,3);
  for(const e of ps)assert.ok(o.side*e.x>.5 && o.side*e.x<m.halfOf(1),'inside their half');
  for(let i=0;i<2;i++)assert.ok(Math.abs(ps[i+1].x-ps[i].x)>=.69,"packets spread out");
  o.x=ps[0].x;o.onGround=false;o.y=.5;m.skPlayer(o,YY.C.DT);assert.equal(m.entsOf('packet',0).length,3,'still falling / airborne');
  ps.forEach(e=>e.age=1);m.skPlayer(o,YY.C.DT);assert.equal(m.entsOf('packet',0).length,3,'airborne players fly over');
  o.y=0;o.onGround=true;o.vx=4;m.skPlayer(o,YY.C.DT);assert.equal(m.entsOf('packet',0).length,2);assert.ok(o.buff.grab>0);assert.equal(m.mods(o).move,0);
});

test('gold brick shot is heavy to receive, knocks the receiver back and pays 200 if it wins outright',()=>{
  const m=match('guoge',['qiquan','jiepan']),p=m.players[0],o=m.players[1];
  assert.ok(cast(m,0,'qiquan'));assert.equal(p.market.coins,450);
  const shot={type:'smash',vx:20,vy:-5},ctx={};m.skShot(p,shot,ctx);assert.ok(ctx.gold && ctx.lever===1.8);assert.equal(shot.vx,20);
  m.skAfterHit(p,shot,.6,ctx);same(m.shuttle.gold,{o:0});assert.equal(m.shuttle.lever,1.8);
  const before=p.market.coins;m.skPointEnd(4,0,1,'winner');assert.equal(p.market.coins,before+100+200);
  m.shuttle.gold={o:0};m.skAfterHit(o,{type:'clear'},.6,{});assert.ok(o.buff.knock>0,'receiver knocked back');assert.equal(m.shuttle.gold,null);
});

test('ruibao: a slam while the bun holds the ball becomes a steam floor; the bun survives the wok recall',()=>{
  const m=match('ruibao',['baozi','diban']);ball(m);m.shuttle.bun={o:0,st:6,t:5};m.players[0].x=m.shuttle.x-m.players[0].dir*0.6;
  assert.ok(cast(m,0,'diban'));assert.equal(m.shuttle.slam.steam,1,'steam floor');assert.equal(m.shuttle.bun,null,'the bun is spent on it');
  assert.ok(Math.hypot(m.shuttle.vx,m.shuttle.vy)>18,'steam slams harder');
  const n=match('ruibao',['huiguo','baozi']);ball(n,0,{x:-2,y:3,lastHitter:0,crossedNet:false,hitAt:0});
  cast(n,0,'huiguo');n.shuttle.bun={o:0,st:5,t:5};n.shuttle.x=1;assert.ok(cast(n,0,'huiguo'));assert.equal(n.shuttle.ctl.k,'wok');assert.ok(n.shuttle.bun,'the filling stays in the wok');
});

test('moon release activates star gate; the gravity switch flips the moon\'s gravity ball',()=>{
  const m=match('xingxing',['yueliang','xingmen']);ball(m);cast(m,0,'yueliang',{x:.2,y:.3});const moon=m.entOf('moon',0);
  m.shuttle.ctl={k:'orbit',o:0,a:0,w:5,cx:moon.x,cy:moon.y,t:1,r:.5};m.shuttle.x=moon.x;m.shuttle.y=moon.y;
  cast(m,0,'xingmen');cast(m,0,'xingmen');cast(m,0,'yueliang',{x:.9,y:.2});assert.equal(m.entsOf('gate',0).length,2);assert.ok(!m.shuttle.ctl);
  const n=match('xingxing',['yueliang','zhongli']);ball(n);cast(n,0,'yueliang');cast(n,0,'zhongli');const e=n.entOf('moon',0);assert.ok(e.charged);
  Object.assign(n.shuttle,{x:e.x-.95,y:e.y});assert.equal(n.skShuttle({x:e.x-.96,y:e.y},null),true);assert.equal(n.shuttle.ctl.k,'orbit');
  n.players[0].skillCd=0;cast(n,0,'yueliang',{x:.9,y:.4});assert.deepEqual({...n.shuttle.grav},{o:0},'the moon throw is her shot: a gravity ball');
  assert.ok(n.players[0].buff.gravOn>0,'the switch stays on');
  assert.ok(!n.flightEnv()?.gravityPulse,'the pulse waits for the ball to cross the net');
});

test('summon has warmup, three returns, visible landing and only one banana',()=>{
  const m=match('houzi',['haomao']);m.players[0].x=-5;cast(m,0,'haomao');const e=m.entOf('mini',0);assert.equal(e.t,12);assert.equal(e.n,3);
  ball(m,0,{x:e.x,y:1.5});assert.equal(m.skShuttle({x:e.x+.1,y:1.5},null),false);
  e.warm=0;e.throwT=0;m.miniStep(e,m.players[0],.1,true);e.throwT=0;m.miniStep(e,m.players[0],.1,true);assert.equal(m.entsOf('peel',0).length,1);
  ball(m,0,{x:e.x,y:2.2});assert.equal(m.skShuttle({x:e.x+.1,y:2.2},null),false,'high ball bypasses guard');
  ball(m,0,{x:e.x,y:1.5});assert.equal(m.skShuttle({x:e.x+.1,y:1.5},null),true);assert.equal(e.n,2);assert.equal(m.shuttle.hide,false);assert.ok(e.t>1);
});

test('higher AI tiers open the gate first; manual AI release waits for a legal tangent',()=>{
  const m=match('xingxing',['yueliang','xingmen']),p=m.players[0];ball(m);
  const orbit=a=>{m.shuttle.ctl={k:'orbit',o:0,t:.7,a,w:5,r:.57,cx:-1.72,cy:2.32,spun:3};
    Object.assign(m.shuttle,YY.moonOrbitPoint(m.shuttle.ctl));};
  const rnd=Math.random;Math.random=()=>.1;
  try {
    orbit(-1.39);assert.ok(YY.moonForecast(m,p,false).good);
    new YY.AI(m,0,'hard','xingxing').thinkSkill(false);assert.equal(m.inputs[0].presses[0].btn,'skill2');
    m.inputs[0].presses=[];new YY.AI(m,0,'easy','xingxing').thinkSkill(false);assert.equal(m.inputs[0].presses[0]?.btn,'skill');
    m.inputs[0].presses=[];orbit(Math.PI/2);assert.ok(!YY.moonForecast(m,p,false).good);
    new YY.AI(m,0,'easy','xingxing').thinkSkill(false);assert.ok(!m.inputs[0].presses.some(q=>q.btn==='skill'));
  } finally { Math.random=rnd; }
  const tiers=['easy','normal','boss','hard','nightmare'];for(let i=1;i<tiers.length;i++)assert.ok(YY.AI_SKILL_LEVELS[tiers[i]].interval<YY.AI_SKILL_LEVELS[tiers[i-1]].interval);
});

test('authority accepts independent aim, rejects malformed aim and snapshots all market state',()=>{
  const r=new Rooms({clock:()=>0}),socks=[0,1].map(()=>({readyState:1,send(){},close(){}}));
  r.message(socks[0],{t:'create',roomProtocol:2,char:'dingding',kit:['shensuo','youyou']});const room=[...r.rooms.values()][0];
  r.message(socks[1],{t:'join',roomProtocol:2,room:room.code,char:'guoge'});for(const ws of socks)r.message(ws,{t:'ready',revision:room.revision,ready:true});room.countdownAt=0;r.step();room.match.phase='rally';room.match.players[0].energy=100;
  const base={t:'in',matchId:room.id,move:-1};r.message(socks[0],{...base,seq:1,presses:[{id:1,btn:'skill',aim:{x:.6,y:.8}}]});r.step();
  assert.ok(Math.abs(room.match.entOf('pole',0).a-Math.atan2(.8,.6))<1e-9);
  const seq=room.players[0].seq;for(const aim of [{x:8,y:3},{x:null,y:1},'left'])r.message(socks[0],{...base,seq:2,presses:[{id:2,btn:'skill2',aim}]});assert.equal(room.players[0].seq,seq);
  room.match.marketGain(room.match.players[1],2900);const k=clone(YY.skPack(room.match)),view={players:[{},{}],shuttle:{}};YY.skUnpack(view,null,k,1);
  assert.equal(view.players[1].market.tier,6);assert.equal(view.players[1].market.coins,3400);assert.equal(k.market,undefined,'no stock index in snapshots');
});

test('all wealth tiers draw distinct equipment and effects without changing saved loadout',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY:Y}=h;Y.Profile.unlock('char','guoge');Y.Profile.choose('char','guoge');app.startAI('easy');
  const m=app.match,p=m.players[0],saved=JSON.stringify(Y.Profile.sel),base=JSON.stringify(m.looks[0]);
  for(const coins of [99,299,500,600,900,1200,1600]) {
    m.marketGain(p,coins-p.market.coins);const look=app.R.lookOf(m,0);assert.equal(look.marketTier,Y.marketTier(coins));
    h.frames(2);assert.equal(JSON.stringify(m.looks[0]),base);
    if(coins>=600){app.R.clearFx();app.R.marketHit(p,{p:0,x:p.x,y:2,vx:20,vy:-2,shot:'smash'});assert.ok(app.R.parts.length>0);}
  }
  assert.equal(JSON.stringify(Y.Profile.sel),saved);
});
