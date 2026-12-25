'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const attach=require('../minigame/src/cup-effects');
const T=Y.Tournament,R=Y.CupTrial,X=R.relics;
const clone=data=>JSON.parse(JSON.stringify(data));
function start(seed,y=Y,series='open'){
  const d=y.Tournament.empty();
  d.run=y.Tournament.enroll(d,{series,hero:'lingfeng',format:'trial',starter:'tafeng'});
  d.run.seed=seed;
  return d;
}
function finish(d,y=Y,won=true){
  const r=d.run,i=r.results.length,t=y.Tournament.targetOf(r);
  if(y.CupTrial.isFork(r,i))y.CupTrial.chooseLane(r,i,'club');
  const tag={run:r,index:i,retry:r.retryRound===i+1};
  assert.ok(y.Tournament.settle(d,{tournament:tag,score:won?[t,4]:[2,t],phase:'over',winner:won?0:1}));
}
function collect(d,y=Y){
  const r=d.run,R=y.CupTrial;
  while(R.pending(r)){
    const h=R.hand(r);
    assert.ok(R.pick(d,r,r.results.length,h.find(id=>R.kit.price(id))||h[0]));
  }
}
function market(y=Y){
  for(let seed=1;seed<80;seed++){
    const d=start(seed,y);
    for(let n=0;n<3;n++){finish(d,y);collect(d,y);}
    if(y.CupTrial.relics.offer(d.run))return d;
  }
  assert.fail('no encounter');
}
function arena(ids,goods=[]){
  const d=start(2),r=d.run;
  for(const id of ids){r.build.picks.push({id,round:0});R.kit.receive(r,id);}
  const m=new Y.Match({skills:[Y.skillSet('lingfeng'),Y.skillSet('dingding')]});
  m.tournament={run:r,index:0,...(goods.length?{merchant:{hand:goods}}:{})};m.phase='rally';
  attach(Y,m,r,R.stage(r,0));
  const [p,o]=m.players,c=m.cupRules,a=c.powers;
  const hit=(type,side=0,ctx={},device=false)=>{
    m.hitCount++;m.shuttle.lastHitter=1-side;
    c.returned(m.players[side],type,.91,ctx,device);
    m.shuttle.shot=type;
  };
  return {m,d,r,p,o,c,a,hit};
}
test('new vault rates, no change in archived draws, all recipes use obtainable cards',()=>{
  const r=start(0).run;
  for(const run of [r,{...r,relics:undefined},{...r,format:'eight'}]){
    const count=Array(7).fill(0);
    for(let i=0;i<10000;i++)count[R.evolution.drawTier(()=>((i+.5)/10000),true,run)]++;
    assert.deepEqual(count,run===r?X.vault:R.evolution.odds[1]);
  }
  assert.deepEqual([...new Set(X.sets.map(c=>c.ids.length))],[2,3,4]);
  for(const c of X.sets)for(const id of c.ids){
    assert.ok(R.kit.price(id)>0&&(R.evolution.cards[id]||R.cards[id]),id);
  }
  const weight=ids=>X.weights(new Set(ids)).get('gStorm')||1;
  assert.deepEqual([weight([]),weight(['force0']),weight(['force0','thunder']),weight(['force0','thunder','flash'])],[1,3,6,12]);
  const d=start(8);delete d.run.relics;
  for(let i=0;i<9;i++){finish(d);collect(d);}
  assert.ok(!d.run.build.picks.some(p=>R.kit.spec(p.id)?.relic));
  assert.deepEqual(T.clean(clone(d)),d);
});
test('paid rolls debit exactly once, share a round across vault and normal, preserve free rolls and replay',()=>{
  const d=start(27),r=d.run;finish(d);collect(d);finish(d);
  d.progress.marks=35;
  const free=R.redrawsLeft(r),hand=R.hand(r);
  assert.ok(X.refresh(d,r,2,5));assert.notDeepEqual(R.hand(r),hand);
  assert.ok(!X.refresh(d,r,2,5));assert.ok(!X.refresh(d,r,1,10));
  assert.ok(R.pick(d,r,2,R.hand(r)[0]));assert.equal(R.rewardType(r),'gold');
  assert.equal(X.price(r),10);assert.ok(X.refresh(d,r,2,10));
  assert.ok(X.refresh(d,r,2,15));assert.ok(!X.refresh(d,r,2,20));assert.equal(d.progress.marks,5);
  assert.equal(R.redrawsLeft(r),free);assert.ok(R.redraw(r,2));assert.equal(R.redrawsLeft(r),free-1);
  assert.deepEqual(T.clean(clone(d)),d);
  const bad=clone(d);bad.run.build.rolls[1].marks=0;
  assert.ok(!T.clean(bad).run.build.rolls.some(c=>c.marks===10));
  collect(d);finish(d);assert.equal(X.price(r),5);
});
test('temporary cards can cycle through cooldowns, then expire used or unused even on retry',()=>{
  const {d,r,p,m,a}=arena(Object.keys(X.temporary));
  for(const [id,cd] of Object.entries(X.temporary)){
    p.energy=p.stamina=12;
    assert.ok(a.use(id));assert.equal(a.left(id),cd);assert.ok(!a.use(id));
    m.resetPoint(false);p.energy=p.stamina=12;
    assert.ok(!a.use(id));m.time+=cd+.1;assert.ok(a.use(id));
    assert.ok(R.buildOf(r).cards.has(id));
  }
  finish(d,Y,false);assert.ok(!R.buildOf(r).cards.size);
  assert.ok(T.retryRound(d,r.loss));assert.ok(!R.buildOf(r).cards.size);
  for(let seed=0;seed<150;seed++){
    const save=start(seed);finish(save);const k=R.hand(save.run).find(id=>X.temporary[id]);
    if(!k)continue;
    R.pick(save,save.run,1,k);collect(save);finish(save,Y,false);
    T.retryRound(save,save.run.loss);assert.deepEqual(T.clean(clone(save)),save);
    assert.ok(!R.buildOf(save.run).cards.has(k));return;
  }
  assert.fail('no temporary card');
});
test('specific two-, three- and four-card effects stack, reset per point and ignore devices',()=>{
  const {m,c,a,hit,o}=arena(['force0','thunder','flash','gStorm','amber','switch','frost']);
  assert.equal(a.shot('smash',false,{}),1.16);assert.equal(a.shot('smash',false,{}),1);
  c.q.prev='long';const air={},ctx={};a.shot('drop',false,air,ctx);assert.ok(ctx.cupFake&&air.leaf);
  hit('smash');m.hitCount++;m.shuttle.lastHitter=0;c.returned(o,'lift',.9,{},true);
  assert.ok(!m.mods(o).noJump);
  hit('smash');m.hitCount++;m.shuttle.lastHitter=0;c.returned(o,'lift',.9);
  assert.ok(m.mods(o).noJump);assert.ok(c.jump(m.players[0]).free);
  m.time+=1.1;assert.ok(!m.mods(o).noJump);
  c.event({type:'serveReady'});assert.equal(a.shot('smash',false,{}),1.16);
});
test('dealer and player use the same relics and independent timers',()=>{
  const goods=['decree','paper','eclipse'],{m,p,o,hit,c}=arena(goods,goods);
  m.shuttle.shot='smash';o.stamina=40;p.stamina=80;
  hit('clear',1,{},true);assert.equal(p.stamina,80);
  m.shuttle.shot='smash';hit('clear',1);assert.equal(p.stamina,68);assert.equal(o.stamina,52);
  assert.equal(m.mods(p).noJump,1);assert.ok(!m.mods(o).noJump);
  hit('drop',1);assert.ok(m.mods(o).reach>1);hit('smash',1);
  assert.ok(m.mods(o).move>1);hit('clear');assert.ok(m.mods(o).noJump);
  c.event({type:'serveReady'});assert.ok(!m.mods(p).noJump&&!m.mods(o).noJump);
});
test('ancient recovery resets cooldowns, nova trades the chase for a decoy, recharge never leaks into a new match',()=>{
  const {p,c,a,hit}=arena(['redEcho','nova','jet']);
  a.use('jet');p.stamina=15;hit('clear');assert.equal(a.left('jet'),0);
  c.q.nova=c.q.novaJump=true;
  const air={},ctx={};a.shot('drop',false,air,ctx);assert.ok(air.leaf&&ctx.cupFake);
  assert.ok(!c.q.nova&&!c.q.novaJump);
  assert.equal(arena(['jet']).a.left('jet'),0);
});
test('each guardian awards a scoped seal, replay cannot invent more seals and the final vault upgrades the trophy',()=>{
  for(const series of ['rookie','open','masters']){
    const d=start(74,Y,series),r=d.run;
    for(let n=1;n<=9;n++){
      finish(d);assert.equal(X.seals(r).length,Math.floor(n/3));
      if(n===3||n===6){
        const seal=X.seals(r).at(-1),stat=Object.keys(seal.stats)[0];
        const old=R.loadout({...r,relics:undefined},{}).stats;
        assert.notEqual(R.loadout(r,{}).stats[stat],old[stat]);
      }
      if(n===9)assert.ok(R.hand(r).length===3&&R.hand(r).every(id=>R.describe(id,r).tier>=4));
      collect(d);assert.deepEqual(T.clean(clone(d)),d);
    }
  }
});
test('encounter outcomes, stake selection and pair selection are replayed exactly without touching the bracket',()=>{
  for(const outcome of ['skip','win','loss','quit']){
    const d=market(),r=d.run,n=r.results.length,offer=X.offer(r);
    const path=clone(r.results),stars=r.stars,records=clone(d.records),inv=R.kit.inventory(r);
    assert.deepEqual(X.offer(r),offer);assert.equal(offer.kit.length,2);
    assert.equal(new Set(offer.hand).size,3);
    assert.ok(offer.hand.every(id=>R.describe(id,r).tier>=2&&!inv.includes(id)));
    assert.ok(X.begin(r,n,outcome==='skip'));assert.ok(!X.begin(r,n));assert.deepEqual(T.clean(clone(d)),d);
    if(outcome==='skip'){assert.equal(X.offer(r),null);continue;}
    assert.equal(T.toss(r,n,'head'),null);
    const win=outcome==='win',m={tournament:{run:r,index:n,merchant:offer},score:win?[7,1]:[2,7],phase:'over',winner:win?0:1};
    assert.ok(outcome==='quit'?T.forfeit(d):T.settle(d,m));assert.ok(!T.settle(d,m));
    assert.deepEqual(T.clean(clone(d)),d);
    if(win){
      assert.ok(!X.take(r,n,[offer.hand[1],offer.hand[1]]));assert.ok(!X.take(r,n,['aurora','zenith']));
      assert.ok(X.take(r,n,offer.hand.slice(1),d.progress));assert.ok(!X.take(r,n,offer.hand.slice(1)));
      assert.equal(R.kit.inventory(r).length,inv.length+2);
    }else{
      const id=X.record(r).lost;assert.ok(inv.includes(id));assert.ok(!R.buildOf(r).cards.has(id));
      assert.equal(R.kit.inventory(r).length,inv.length-1);
      const fake=clone(d);fake.run.build.trades[0].lost='fake';
      assert.deepEqual(T.clean(fake),d);
    }
    assert.ok(R.kit.valid(r,r.build.equipped));assert.deepEqual(T.clean(clone(d)),d);
    assert.deepEqual(path,r.results);assert.equal(r.stars,stars);assert.deepEqual(records,d.records);
    finish(d);collect(d);assert.deepEqual(T.clean(clone(d)),d);
  }
});
test('WeChat market match, win, two picks, combos and return to the same fixture',t=>{
  const h=loadGame({width:667,height:375,safe:true}),{app:a,YY:y}=h;t.after(()=>a.destroy());
  const d=y.Profile.d.tournament=market(y),r=d.run,x=y.CupTrial.relics,offer=x.offer(r);
  a.show('tournament');a.ui.cupTour=null;a.ui.draw();h.click('cup-market-build');h.click('cup-load-sets');
  h.click('cup-combo-back');h.click('cup-market-play');
  const m=a.match;assert.ok(m.players[1].cupDealer);assert.equal(m.opt.target,7);assert.equal(m.cupRules.practice,null);
  assert.deepEqual(clone(m.players[1].kit.act),clone(offer.kit));
  h.frames(4);m.winner=0;m.score=[7,2];m.phase='over';a.showResult(m);h.click('result-menu');
  assert.equal(x.record(r).status,'prize');h.click('cup-goods-0');h.click('cup-goods-2');h.click('cup-market-take');
  assert.ok(y.CupTrial.buildOf(r).cards.has(offer.hand[0]));assert.equal(r.results.length,3);
  assert.deepEqual(clone(y.Tournament.clean(clone(d))),clone(d));
});
test('a final seal is spent at the next regular same-series enrollment only and cannot stack',()=>{
  let d=start(731,Y,'masters');
  for(let i=0;i<9;i++){finish(d);collect(d);}
  assert.deepEqual(d.progress.blessings,['masters']);
  for(const [series,medal,bonus] of [['rookie',false,0],['masters',true,0],['masters',false,10],['masters',false,0]]){
    d.run=null;
    const run=T.enroll(d,{series,medal,hero:'lingfeng',format:'trial',starter:'tafeng'});
    assert.equal(R.openingBonus(run),bonus);
    d=T.clean(clone(d));assert.equal(R.openingBonus(d.run),bonus);
    finish(d);assert.equal(R.openingBonus(d.run),0);
  }
});
test('interrupted market match forfeits only the stake, cannot be played again or restore spent cards',t=>{
  const h=loadGame(),{app:a,YY:y}=h;t.after(()=>a.destroy());
  const d=y.Profile.d.tournament=market(y),r=d.run,x=y.CupTrial.relics;
  a.show('tournament');a.ui.cupTour=null;h.click('cup-market-play');h.frames(2);
  const next=loadGame({storage:h.storage});t.after(()=>next.app.destroy());
  next.app.openTournament();
  const save=next.YY.Profile.d.tournament.run;
  assert.equal(save.results.length,3);assert.equal(x.record(save).status,'lost');assert.equal(x.offer(save),null);
  assert.equal(R.kit.inventory(save).length,R.kit.inventory(r).length-1);
  assert.ok(!T.forfeit({run:save}));
});
test('active cards page without overlapping tap zones and card feedback never creates a touch target',t=>{
  const h=loadGame({width:667,height:375,safe:true}),{app:a,YY:y}=h;t.after(()=>a.destroy());
  const d=y.Profile.d.tournament=start(6,y),r=d.run,k=y.CupTrial.kit;
  const ids=Object.keys(y.CupTrial.evolution.cards).filter(id=>k.spec(id).active);
  for(const id of ids){r.build.picks.push({id,round:0});k.receive(r,id);}
  a.show('tournament');a.cupToss('head');a.startCupRound();h.frames();
  const seen=new Set();
  for(let i=0;i<ids.length&&seen.size<ids.length;i++){
    a.ui.draw();
    const slots=a.ui.cupActiveSlots(a.match);
    for(let j=0;j<slots.length;j++){
      if(j)assert.ok(slots[j-1].x+slots[j-1].w<=slots[j].x);
      if(slots[j].id)seen.add(slots[j].id);
    }
    h.click('cup-cast-next');
  }
  assert.equal(seen.size,ids.length);
  const before=a.ui.buttons.length;
  for(let i=0;i<8;i++)a.cupFx.spawn({p:0,cues:[{n:'卡'+i,f:'heal',q:2}]},a.match);
  assert.equal(a.ui.buttons.length,before);assert.equal(a.R.cupBadges.filter(b=>b.who.idx===0).length,1);
});
test('WeChat refresh confirms the price, preserves free rolls and saves the new hand across restart',t=>{
  const h=loadGame({width:667,height:375,safe:true}),{app:a,YY:y}=h;t.after(()=>a.destroy());
  const d=y.Profile.d.tournament=start(23,y);finish(d,y);a.show('tournament');a.ui.cupTour=null;
  const before=d.progress.marks,r=d.run,hand=y.CupTrial.hand(r).join('|');
  h.click('cup-mark-refresh');h.click('dialog-cancel');assert.equal(d.progress.marks,before);
  h.click('cup-mark-refresh');h.click('dialog-submit');assert.equal(d.progress.marks,before-5);
  assert.ok(!a.cupMarkRefresh(r,1,5,hand));assert.equal(y.CupTrial.redrawsLeft(r),1);
  const b=loadGame({storage:h.storage});t.after(()=>b.app.destroy());
  const saved=b.YY.Profile.d.tournament;
  assert.equal(saved.progress.marks,before-5);assert.equal(b.YY.CupTrial.relics.price(saved.run),10);
  assert.equal(b.YY.CupTrial.hand(saved.run).join('|'),y.CupTrial.hand(r).join('|'));
});
test('a real weighted hand favours the missing piece while retaining the tier odds',()=>{
  const d=start(1),r=d.run;
  finish(d);collect(d);finish(d);
  const draft=(seed,owned)=>{
    const run={...r,seed,build:{...r.build,picks:owned.map(id=>({id,round:1}))}};
    return R.hand(run);
  };
  let base=0,bonus=0;
  for(let seed=0;seed<600;seed++){
    const a=draft(seed,['tank0']),b=draft(seed,['force0']);
    base+=a.includes('thunder');bonus+=b.includes('thunder');
    assert.deepEqual(a.map(R.evolution.tier),b.map(R.evolution.tier));
  }
  assert.ok(bonus>base*2,JSON.stringify({base,bonus}));
});
