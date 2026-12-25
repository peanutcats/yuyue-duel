'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
require('../js/cloud-save');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const {Tournament:T,CupTrial:R}=Y,K=R.kit;
const clone=x=>JSON.parse(JSON.stringify(x));
function enter(opts={},y=Y){
  const d=y.Tournament.empty();d.progress.inherited=y.CHARS.map(c=>c.id);
  y.Tournament.enroll(d,{rulesVersion:4,hero:'dingding',starter:'shensuo',series:'masters',format:'trial',court:'2d',...opts},()=>.51);
  return d;
}
function win(d,y=Y,star=true){
  const t=y.Tournament,r=y.CupTrial,run=d.run,index=run.results.length;
  if(r.isFork(run,index))assert.ok(r.chooseLane(run,index,'club'));
  const plan=t.activePlan(run),target=t.targetOf(run);
  const amt=star?plan.target:0;
  assert.ok(t.settle(d,{tournament:{run,index,plan:plan.id},score:[target,target-2],winner:0,phase:'over',longest:amt,stats:[{[plan.metric]:amt}]}));
}
function add(r,ids,k=K){
  for(const id of ids){r.build.picks.push({id,round:1});k.receive(r,id);}
}
function arena(ids,mode='2d',opts={}){
  const d=enter(opts),run=d.run;add(run,ids);
  const loadout=R.loadout(run,{}),m=Y.createMatch({courtMode:mode,random:()=>.5,skills:[loadout.skill,Y.skillSet('lingfeng')],stats:[loadout.stats]});
  m.phase='rally';m.tournament={run,index:0};attach(Y,m,run);
  const [p,o]=m.players,s=m.shuttle;
  Object.assign(p,{x:-3,y:0,z:0,stamina:80,energy:50});
  Object.assign(o,{x:3,y:0,z:0,energy:50,stamina:100});
  function feed(a=p,extra={}){
    Object.assign(s,{x:a.x+a.dir*.55,y:2.2,z:0,vx:-a.dir*7,vy:-1,vz:0,speed:7,live:true,held:false,netHit:false,
      crossedNet:true,ctl:null,lastHitter:1-a.idx,selfToss:-1,isServe:false,shot:'clear',...extra});
  }
  feed();
  function hit(type,ctx={},a=p,quality=.75,extra={}){
    feed(a,extra);
    m.afterHit(a,{type,vx:7*a.dir,vy:4,vz:0},quality,ctx);
  }
  function cast(i=0,pr={}){p.skillCd=0;return m.useSkill(p,i,pr);}
  return {d,run,m,p,o,s,feed,hit,cast,c:m.cupRules};
}

test('v4 includes all 79 cards, skill bindings, 15 tactics and 5 independent resonance effects',()=>{
  assert.equal(Object.keys(R.cards).length,79);
  assert.equal(Object.keys(K.tactics).length,15);
  assert.equal(Object.keys(K.resonance).length,5);
  const ids=Object.keys(R.cards).concat(['thrift:shensuo','echo:shensuo','follow:shensuo','shock:shensuo','craft:dixia','craft:fanshe','craft:shensuo']);
  assert.equal(new Set(ids.map(id=>K.spec(id).verb)).size,86);
  for(const id of ids){
    const card=K.describe(id);
    assert.ok(card.tags.length&&card.desc.includes(card.trade)&&card.desc.includes(card.effect));
    assert.equal(card.price,card.kind==='金色'?3:['珍藏','招式进阶'].includes(card.kind)?2:1);
  }
  for(const t of Object.values(K.tactics)){
    assert.equal(new Set(t.cores).size,4);
    for(const id of t.cores)assert.ok(K.tags(id).some(tag=>t.schools.includes(tag)),id);
    const run=enter().run;add(run,ids.slice(0,83));
    const route=K.route(run,t.id);
    assert.equal(Object.keys(route.deck).length,4);
    assert.ok(K.change(run,route.deck,t.id));
    assert.equal(K.status(run).active,t.id);
    assert.equal(R.synergies(run).reduce((n,s)=>n+s.count,0),4);
  }
});

test('v4 deterministic rerolls, same-hand extra purchase, golden rewards and cloud reload with equipment changes',()=>{
  for(let seed=0;seed<24;seed++){
    const d=enter({intent:R.intents[seed%5]}),run=d.run;run.seed=seed;
    for(let n=1;n<=9;n++){
      win(d);
      if([2,5,8].includes(n))assert.equal(R.gate(run,n).chance,100);
      while(R.pending(run)){
        const gold=R.rewardType(run)==='gold',first=R.hand(run);
        assert.equal(new Set(first).size,3);
        if(n===1&&!gold||n===5&&gold){
          assert.ok(R.redraw(run,n));
          assert.ok(!R.hand(run).some(id=>first.includes(id)));
          assert.deepEqual(T.clean(clone(d)).run,run);
        }
        const hand=R.hand(run),double=!gold&&n===2;
        if(double){
          assert.ok(R.canExtra(run));assert.equal(R.pick(d,run,n,hand[0],hand[0]),false);
          assert.equal(R.pick(d,run,n,hand[0],'unowned'),false);
        }
        assert.ok(R.pick(d,run,n,hand[0],double?hand[1]:null));
        assert.equal(R.canExtra(run),false);
        assert.ok(K.status(run).spent<=10);
        if(n===4&&K.routes(run).length){
          const move=K.routes(run)[0];assert.ok(K.change(run,K.route(run,move).deck,move));
        }
        assert.deepEqual(T.clean(clone(d)).run,run);
        assert.equal(Y.CloudSave.clean({profile:{tournament:clone(d)}}).profile.tournament.run.build.tactic,run.build.tactic);
      }
    }
    assert.equal(R.starBalance(run),6);
    assert.ok(K.status(run).reserve.length);
    const award=d.records.masters.log[0];
    assert.ok(award.deck.every(id=>id.startsWith('learn:')||run.build.equipped[id]));
    assert.deepEqual(award.equipped,run.build.equipped);
    assert.equal(award.tactic,run.build.tactic);
    assert.equal(K.change(run,{}),false);
    const corrupt=clone(d);corrupt.run.build.equipped={fake:'power',thunder:'trick'};
    corrupt.run.build.tactic='攻攻';
    assert.deepEqual(T.clean(corrupt).run.build.equipped,{});
    assert.equal(T.clean(corrupt).run.build.tactic,null);
  }
});

test('one direction per card, core is required and cannot be counted on the wrong side',()=>{
  const run=enter().run;
  add(run,['switchGrip','jumpSpring','leaf','phantomDrop','gPhantom','netCharge','gStorm','gSilk']);
  const deck={switchGrip:'power',jumpSpring:'power',leaf:'trick',phantomDrop:'trick',gPhantom:'trick',netCharge:'trick'};
  assert.ok(K.change(run,deck,'攻变'));
  assert.equal(K.status(run).spent,8);
  assert.equal(K.change(run,{...deck,gStorm:'power'}),false);
  assert.equal(K.change(run,{...deck,leaf:'power'}),false);
  assert.equal(K.change(run,{...deck,unknown:'power'}),false);
  assert.ok(K.change(run,{...deck,switchGrip:'trick'}));
  assert.deepEqual(K.status(run).moves,['变变']);
  assert.deepEqual(K.status(run).counts,{power:1,trick:5,arcane:0,endure:0,gambit:0});
  assert.equal(K.unlocked(run,{thunder:'power',powerCore:'power',pressLine:'power',stepChase:'power'}).length,0);
  assert.equal(K.route(run,'攻变').spent,4);
  T.toss(run,0,'head');assert.equal(K.change(run,deck),false);
  const classic=enter({format:'eight'}).run;
  add(classic,['switchGrip','jumpSpring','leaf']);
  assert.ok(K.route(classic,'攻变'));
});

for(const mode of ['2d','3d']){
  test(mode+' three gold cards do not passively drain, devices do not prime, repeated contact in the storm pays once',()=>{
    const {m,p,o,s,hit,c}=arena(['gTitan','gStorm','gSovereign','thunder'],mode);
    assert.equal(c.synLevel.power,1);
    o.energy=0;hit('smash',{device:true});hit('clear',{save:true},o);
    assert.equal(c.q.hits,0);assert.equal(c.q.storm,undefined);
    hit('smash');assert.equal(o.stamina,100);
    hit('clear',{save:true},o);assert.equal(o.stamina,93);assert.ok(c.q.storm);
    hit('smash');hit('clear',{save:true},o);assert.equal(o.stamina,84);
    for(let i=0;i<8;i++){hit('smash');hit('clear',{save:true},o);}
    assert.equal(o.stamina,84);
    assert.equal(c.q.energy,0);assert.equal(c.q.drain,16);
    assert.equal(p.energy,50+Y.C.ENERGY_RETURN_CAP+11*Y.C.ENERGY_SMASH);
    m.resetPoint(false);assert.equal(c.q.storm,undefined);assert.equal(c.q.drain,0);
  });
  test(mode+' storm respects evasion and time, formation does not count pure assists but accepts a setup',()=>{
    const {m,c,p,o,hit}=arena(['gStorm','third','supportTap'],mode);
    hit('smash');hit('clear',{},o);
    hit('smash');hit('clear',{},o,.7,{x:5});
    assert.equal(o.stamina,100);
    m.time+=2.1;hit('smash');hit('clear',{},o);assert.equal(o.stamina,100);
    assert.ok(c.q.freeJump);m.handlePress(p,{btn:'jump'});assert.equal(p.stamina,80);
    m.resetPoint(false);m.phase='rally';
    hit('lift',{device:true,setup:true});assert.equal(c.q.hits,0);
    hit('clear',{},p,.7,{lastHitter:0,selfToss:0});assert.equal(c.q.hits,1);
  });
  test(mode+' no simultaneous funding, real debt repays across points, failures and free recasts preserve funds',()=>{
    const {m,p,c,cast}=arena(['battery','sparkDebt','bloodEngine','learn:xuanpai'],mode);
    p.energy=5;assert.equal(cast(),false);assert.equal(p.energy,5);assert.equal(c.bank.debt,0);
    p.energy=10;assert.equal(c.quote('shensuo').source,'battery');assert.ok(cast());
    assert.equal(p.energy,0);assert.ok(c.bank.battery);assert.equal(p.stamina,80);
    assert.ok(cast());assert.equal(c.q.casts,1);
    p.energy=24;p.stamina=54;
    assert.equal(cast(1),false);assert.equal(c.bank.debt,0);
    m.dropEnt(m.entOf('pole',0));
    assert.ok(cast(1));assert.equal(p.energy,0);assert.equal(c.bank.debt,4);
    m.resetPoint(false);m.gainEnergy(p,3);assert.equal(p.energy,0);assert.equal(c.bank.debt,1);
    m.gainEnergy(p,5);assert.equal(p.energy,4);assert.equal(c.bank.debt,0);
  });
  test(mode+' fire conversion, dedicated discounts, relay and reactor require payment and intervening returns',()=>{
    const {p,cast,c,hit,m}=arena(['bloodEngine','thrift:shensuo','relay','gDynamo','learn:xuanpai'],mode);
    assert.equal(Y.skillEnergyCost(p,'shensuo'),15);assert.ok(cast());
    assert.equal(p.energy,35);assert.equal(p.stamina,80);assert.equal(c.bank.heat,1);
    hit('clear');m.dropEnt(m.entOf('pole',0));assert.equal(c.quote('xuanpai').source,'bloodEngine');assert.ok(cast(1));
    assert.equal(p.stamina,68);assert.equal(c.q.casts,2);
    assert.equal(c.bank.heat,1);
    const other=arena(['gDynamo','relay','learn:xuanpai'],mode);
    other.m.emit({type:'skill',id:'shensuo',p:0,paid:18});
    other.m.emit({type:'skill',id:'xuanpai',p:0,paid:26});
    assert.equal(other.c.bank.heat,0);
    other.m.emit({type:'skill',id:'shensuo',p:0,paid:18});
    other.hit('clear');
    other.m.emit({type:'skill',id:'xuanpai',p:0,paid:26});
    assert.equal(other.c.bank.heat,2);
    assert.ok(other.c.quote('shensuo').credits.includes('gDynamo'));
    assert.equal(other.c.quote('shensuo').fee,9,'combined credits cannot exceed half the base cost');
    assert.equal(c.q.energy,0);
  });
  test(mode+' a volley is one payment even with overlapping charge effects, no duplicate credit or global balance changes',()=>{
    const {c,p,m,hit}=arena(['coil','surge','gChain','siphonHit','gPhoenix'],mode);
    c.bank.losses=2;c.q.coilReady=true;c.q.siphon=true;
    hit('drop',{},p,.9,{shot:'smash'});
    assert.equal(c.q.energy,9);
    const old=p.energy;
    c.returned(p,'drop',1,{save:true});c.returned(p,'drop',1,{save:true});
    assert.equal(p.energy,old);assert.equal(c.q.hits,1);
    for(let i=0;i<40;i++){c.q.coilReady=true;hit('drop');}
    assert.ok(c.q.energy<=26);
    m.resetPoint(false);m.phase='rally';assert.equal(c.q.energy,0);
  });
  test(mode+' prepayment, trigger timing and legal flight in a real swing',()=>{
    const {m,p,s,c,feed}=arena(['jumpSpring','thunder','powerCore','critFeather','leaf','gTitan'],mode);
    c.q.runDist=1.3;c.q.runDir=1;const before=m.jumpVelocity(p);
    m.handlePress(p,{btn:'jump'});assert.ok(Math.abs(p.vy-before*1.12)<1e-6);
    Object.assign(p,{onGround:true,y:0,vy:0});
    feed(p,{x:-2.45,y:1.75});m.beginSwing(p,'smash');
    const sw=p.swing;sw.t=Y.C.SW_SWEET;
    m.doHit(p,sw,.02,.45);
    assert.equal(c.q.hits,1);assert.ok(Number.isFinite(s.vx+s.vy+m.pred.landX));assert.equal(s.lastHitter,0);
    if(s.shot==='drive')assert.equal(s.cupAir.pace,1.12);
  });
  test(mode+' charged pole and tap pole are distinct, free reflector can pass only the owner’s shot',()=>{
    for(const hold of [0,.31]){
      const {m,p,cast}=arena(['craft:shensuo'],mode);
      assert.ok(cast(0,{cupHold:hold}));const pole=m.entOf('pole',0);
      assert.equal(pole.boost,!!hold);assert.equal(!!pole.cupRetract,!hold);
    }
    const {m,p,cast,c}=arena(['craft:fanshe'],mode,{hero:'xiaohong',starter:'fanshe'});
    assert.ok(cast(0,{aim:{x:1,y:0}}));m.inputs[0].move=-1;
    assert.ok(cast(0,{aim:{x:-1,y:0}}));
    assert.equal(m.geometryBoards(p).filter(e=>e.cupPass).length,1);assert.equal(c.q.casts,1);
  });
}

test('compact touch interface selects an extra card, changes direction, applies a recipe and undoes without losing inventory',t=>{
  const h=loadGame({width:667,height:375,safe:true}),{YY:y,app:a}=h;
  t.after(()=>a.destroy());
  const data=enter({},y),r=data.run;y.Profile.d.tournament=data;
  win(data,y);y.CupTrial.pick(data,r,1,y.CupTrial.hand(r)[1]);
  if(y.CupTrial.pending(r))y.CupTrial.pick(data,r,1,y.CupTrial.hand(r)[0]);
  win(data,y);
  a.show('tournament');a.ui.draw();h.click('cup-reward-0');h.click('cup-extra');h.click('cup-reward-1');h.click('cup-take');
  assert.equal(r.build.picks.filter(p=>p.extra).length,1);
  assert.equal(y.CupTrial.starBalance(r),0);
  h.click('cup-reward-1');h.click('cup-take');
  add(r,['switchGrip','jumpSpring','leaf','phantomDrop'],y.CupTrial.kit);
  a.show('cupBuild');a.ui.draw();h.click('cup-load-book');
  const before=clone(r.build.equipped),n=r.build.picks.length;
  h.click('cup-load-item-攻变');h.click('cup-tactic-fit');
  assert.equal(r.build.tactic,'攻变');assert.equal(Object.keys(r.build.equipped).length,4);
  h.click('cup-load-cards');h.click('cup-load-item-switchGrip');h.click('cup-tag');
  assert.equal(r.build.equipped.switchGrip,'trick');
  h.click('cup-undo');h.click('cup-undo');
  assert.deepEqual(clone(r.build.equipped),before);assert.equal(r.build.picks.length,n);
});

for(const id of Object.keys(K.tactics)) test('tactic '+id+' · '+K.tactics[id].name+' pays once and clears on serve',()=>{
  const route=K.route(enter().run,id,Object.keys(R.cards));
  const d=enter(),run=d.run;
  add(run,Object.keys(route.deck));assert.ok(K.change(run,route.deck,id));
  const m=Y.createMatch({skills:[Y.skillSet('dingding',['shensuo']),Y.skillSet('lingfeng')]});
  m.phase='rally';attach(Y,m,run);
  const c=m.cupRules,{q}=c,[p,o]=m.players,s=m.shuttle;
  Object.assign(p,{x:-3,stamina:28,energy:45,z:0});
  Object.assign(o,{x:3,z:0});
  const feed=(a=p,extra={})=>Object.assign(s,{x:a.x,y:2,z:0,vx:-a.dir*15,vy:0,vz:0,speed:15,live:true,held:false,
    netHit:false,lastHitter:1-a.idx,crossedNet:true,shot:'smash',ctl:null,...extra});
  const hit=(type,a=p,ctx={},quality=.8,extra={})=>{
    feed(a,extra);c.returned(a,type,quality,ctx);m.hitCount++;
  };
  const paid=()=>m.emit({type:'skill',p:0,paid:18,id:'shensuo'});
  const face=(from,to)=>{
    feed();m.beginSwing(p,from);p.swing.t=.1;
    m.handlePress(p,{btn:to});assert.equal(p.swing.btn,to);
  };
  feed();
  switch(id){
    case '攻攻':hit('smash');hit('clear',o);c.jump(p);assert.equal(q.takeoff,.1);break;
    case '变变':hit('clear');hit('drop');hit('clear');face('clear','drop');break;
    case '稳稳':
      for(let i=0;i<2;i++){
        p.x=-5;q.lastX=-5;c.moved(p,.01);p.x=-3;q.lastX=-3;q.stand=.4;c.moved(p,.01);
      }
      assert.ok(c.steady(p));break;
    case '能能':
      paid();hit('clear');hit('drop');p.skillCd=.1;assert.ok(c.press(p,{btn:'skill'}));p.skillCd=0;
      c.tick(.01);assert.ok(m.entOf('pole',0));break;
    case '逆逆':
      m.score[1]=1;hit('lift',p,{save:true});assert.equal(c.quality(p,{btn:'clear'},.2,{},.1,.4),.4);break;
    case '攻变':
      p.onGround=false;face('smash','drop');c.shot(p,{type:'drop',vx:4,vy:5},.8,{},p.swing);
      p.onGround=true;m.inputs[0].move=1;c.tick(.01);assert.ok(q.dash>m.time);break;
    case '攻稳':
      q.stand=.45;hit('lift');p.vx=-3;p.swing={btn:'smash'};s.y=1.7;assert.ok(c.steady(p));break;
    case '攻能':
      paid();hit('smash');hit('lift',o);assert.ok(c.jump(p).free);assert.equal(p.energy,41);break;
    case '攻逆':
      hit('lift',p,{save:true});assert.equal(c.jump(p).scale,1.12);assert.ok(q.gambleArmed);hit('smash',p);break;
    case '变稳':
      p.x=-1.6;hit('drop');p.x=-3;face('clear','clear');break;
    case '变能':
      hit('clear');hit('drop');paid();face('drop','clear');break;
    case '变逆':
      p.vx=-2;hit('lift',p,{incomingSpeed:15});m.beginSwing(p,'drop');assert.ok(p.swing);break;
    case '稳能':
      p.x=-5;q.lastX=-5;c.moved(p,.01);p.x=-3;q.lastX=-3;q.stand=.4;c.moved(p,.01);
      hit('clear',o);assert.equal(p.energy,50);break;
    case '稳逆':
      hit('lift',p,{lowSave:true},.7,{y:.5});q.stand=.4;q.lastX=p.x;c.moved(p,.01);break;
    case '能逆':
      m.score[1]=1;hit('clear');paid();c.bank.debt=8;hit('lift',o,{},.3);assert.equal(c.bank.debt,2);break;
  }
  assert.ok(q.used.has('tactic'));assert.equal(m.events.filter(e=>e.type==='cupProc'&&e.label===K.tactics[id].name).length,1);
  m.resetPoint(false);assert.equal(q.used.has('tactic'),false);assert.equal(q.hits,0);
});

for(const mode of ['2d','3d']){
  test(mode+' silk holds exactly one legal contact and releases a real short or deep shot',()=>{
    for(const btn of ['clear','drop',null]){
      const {m,p,c,s,feed}=arena(['gSilk'],mode);c.q.stand=.5;feed(p,{shot:'drive',speed:18});
      m.beginSwing(p,'drop');p.swing.t=.09;m.doHit(p,p.swing,.09,.48);
      assert.equal(s.ctl.k,'cupSilk');assert.equal(c.q.hits,0);
      if(btn)m.handlePress(p,{btn});else for(let i=0;i<23;i++)m.step(Y.C.DT);
      assert.equal(c.q.hits,1);assert.equal(s.ctl,null);assert.equal(s.lastHitter,0);
      assert.ok(!m.pred.netHit&&m.pred.landX>0&&m.pred.landX<=m.halfOf(1));
      assert.equal(s.shot,btn==='clear'?'lift':'drop');
    }
  });
  test(mode+' golden clock and echo use live entity time, cancellation is never a refund',()=>{
    const {m,p,c,cast}=arena(['gClock','echo:yueliang','learn:zhongli'],mode,{hero:'xingxing',starter:'yueliang'});
    assert.ok(cast());const moon=m.entOf('moon',0);assert.ok(moon);
    const paid=p.energy;c.tick(.05);assert.equal(p.energy,paid);
    moon.t=0;c.tick(.05);assert.equal(p.energy,paid+6);
    c.tick(.05);assert.equal(p.energy,paid+6);
    m.resetPoint(false);m.phase='rally';m.dropEnt(moon);
    assert.ok(cast());m.emit({type:'skillMotion',stage:'recast',p:0,id:'yueliang'});
    const energy=p.energy;m.entOf('moon',0).t=0;c.tick(.05);assert.equal(p.energy,energy);
  });
  test(mode+' dawn only arms a self buff before service and checks price at launch',()=>{
    const {m,p,c}=arena(['gFlare'],mode,{hero:'dong',starter:'lingxin'});
    m.phase='serve';p.energy=20;
    m.handlePress(p,{btn:'skill'});assert.equal(c.q.preselect,'lingxin');assert.equal(p.energy,20);
    m.phase='rally';c.tick(.01);assert.equal(p.energy,0);assert.equal(m.clubReady(p,'lingxin').n,2);
  });
}

for(const mode of ['2d','3d'])test(mode+' wax sleeve carries a default roll farther, then a second input stops it on the far side',()=>{
  const {m,p,s,cast,feed}=arena(['craft:dixia'],mode,{hero:'pupil',starter:'dixia'});
  assert.ok(cast());
  feed(p,{x:-2,y:1.35,vx:6,vy:3});m.afterHit(p,{type:'drop',vx:6,vy:3,vz:0},.9,{});
  assert.equal(s.ctl.popX,4.25);
  for(let i=0;i<70;i++)m.step(Y.C.DT);
  const x=s.x;assert.ok(x>.65&&x<4.25);
  assert.ok(cast());assert.equal(s.ctl.popX,x);m.step(Y.C.DT);
  assert.equal(s.ctl,null);assert.ok(s.crossedNet);assert.ok(s.vy>0);
});

for(const format of ['eight','sixteen','groups'])test(format+' records earned stars and a two-card choice before the final',()=>{
  const data=enter({format,court:'3d'}),run=data.run;
  win(data);
  const first=R.hand(run)[1];
  assert.ok(R.pick(data,run,1,first));
  win(data);
  assert.equal(R.starBalance(run),2);
  const [,second,third]=R.hand(run);
  assert.equal(R.canExtra(run),true);
  assert.ok(R.pick(data,run,2,second,third));
  assert.equal(R.starBalance(run),0);
  assert.equal(K.inventory(run).length,3);
  assert.equal(K.size(run),3);
  assert.deepEqual(T.clean(clone(data)).run,run);
  const edited=clone(data);
  edited.run.starPlans[0]='unearned';
  assert.equal(T.clean(edited).run.build.picks.length,1);
});

test('two-card preview follows ordered capacity checks without committing either choice',()=>{
  const {run}=enter();
  add(run,['gStorm','gWings','gTitan']);
  const before=clone(run);
  for(const pair of [['relay','coil'],['coil','relay']]){
    const next=K.preview(run,...pair);
    assert.equal(next.spent,10);assert.deepEqual(next.reserve,['relay']);
    assert.deepEqual(run,before);
  }
});

test('modifiers bind only to skills with the corresponding hit or natural expiry',()=>{
  assert.equal(K.compatible('follow:tafeng'),false);
  assert.equal(K.compatible('shock:zhongli'),false);
  assert.equal(K.compatible('echo:chuanmen'),false);
  for(const id of ['echo','thrift','follow','shock'])assert.ok(K.compatible(id+':shensuo'));
  const {c,m,p,o,s,cast,feed}=arena(['echo:shensuo','shock:shensuo','follow:shensuo']);
  assert.ok(cast());
  const pole=m.entOf('pole',0);
  feed(p,{x:pole.x,y:pole.y});
  m.poleTry(p,pole);
  assert.ok(pole.used);assert.ok(c.q.follow);assert.ok(c.q.shock);
  assert.equal(c.bank.watch.size,0);
  const after=p.energy;pole.t=0;c.tick(.01);assert.equal(p.energy,after);
  c.jump(o);c.moved(o,.01);c.turn(o);
  assert.ok(c.q.turnLock>m.time);
});

test('all 79 fixed cards are reachable, relay only after learning another skill',()=>{
  const seen=new Set(),missing=()=>Object.keys(R.cards).filter(id=>!seen.has(id));
  for(let seed=0;seed<150&&missing().length;seed++){
    const data=enter({intent:R.intents[seed%5]}),run=data.run;
    run.seed=seed;
    for(let n=1;n<=8;n++){
      win(data);
      while(R.pending(run)){
        const hand=R.hand(run);
        for(const id of hand){
          if(id==='relay')assert.equal(R.buildOf(run).skills.length,2);
          if(id.includes(':'))assert.ok(K.compatible(id));
          seen.add(id);
        }
        const choice=seed%2&&hand.find(id=>id.startsWith('learn:'))||hand[(seed+n)%hand.length];
        assert.ok(R.pick(data,run,n,choice));
      }
    }
  }
  assert.deepEqual(missing(),[]);
});
