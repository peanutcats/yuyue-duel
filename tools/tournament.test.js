'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const plain=value=>JSON.parse(JSON.stringify(value));

function finish(h,won) {
  const a=h.app,m=a.match,target=m.opt.target;
  m.score=won?[target,target-3]:[target-3,target];m.winner=won?0:1;m.phase='over';
  a.recordAIResult(m);a.recordAIResult(m);a.showResult(m);
  assert.equal(a.screen,'result');
}
// 每一轮开赛前都要先投币：猜正反面 → 落币 → 猜中时选发球或接发 → 开赛。
function takeReward(h) {
  const run=h.YY.Profile.d.tournament.run;
  if(h.YY.CupTrial.pending(run)){h.click('cup-reward-0');h.click('cup-take');}
}
function playRound(h,serve) {
  takeReward(h);
  h.click('cup-play');
  const toss=h.app.ui.cupToss;
  if(!toss) return null;
  h.click('cup-toss-head');h.frames(140);
  const entry=h.app.ui.cupToss.entry;
  if(h.app.ui.cupToss.phase==='won')h.click(serve?'cup-toss-serve':'cup-toss-receive');
  h.click('cup-toss-go');
  return entry;
}

for(const [format,size,length] of [['eight',8,3],['sixteen',16,4],['groups',8,5]]) {
  test('draw, play, resume and settle '+format+' without replaying a result',t=>{
    const store=new Map(), h=loadGame({storage:store}),a=h.app,Y=h.YY;
    t.after(()=>a.destroy());
    h.click('tournament');h.click('cup-open');h.click('cup-format-'+format);h.click('cup-draw');h.click('cup-skip');
    const data=Y.Profile.d.tournament,run=data.run;
    assert.equal(run.entrants.length,size);assert.equal(new Set(run.entrants).size,size);
    a.settings.skills=false; a.settings.target=7; const hero=run.hero;
    Y.Profile.choose('char',run.entrants.find(id=>id!==hero));
    const opponents=[];
    for(let i=0;i<length;i++){
      const v=Y.Tournament.view(run), f=v.current.mine,opp=f.a===hero?f.b:f.a;
      assert.ok(!v.rank);assert.equal(f.score,null);opponents.push(opp);
      const toss=playRound(h);
      assert.deepEqual(plain(a.match.battleMeta.chars),[hero,opp]);
      assert.deepEqual(plain(a.match.players[1].kit.act),plain(f.kit));
      assert.equal(a.match.opt.target,15);assert.equal(a.match.skillsOn,true);
      assert.equal(a.match.opt.firstServer,toss.server);
      assert.equal(a.R.venueId,f.venue);assert.equal(a.ais[0].character,opp);
      if(i===0){const live=a.match;h.events.Hide();h.events.Show({});h.click('resume');assert.equal(a.match,live);assert.equal(run.results.length,0);}
      finish(h,true);assert.equal(data.records.open.played,i+1);
      h.click('result-menu');assert.equal(a.screen,'tournament');
      const reloaded=loadGame({storage:store});
      try{
        const restored=reloaded.YY.Profile.d.tournament;
        assert.deepEqual(plain(restored),plain(data));
        reloaded.app.ui.draw();
        const entry=reloaded.app.ui.buttons.find(b=>b.id==='tournament');
        assert.equal(entry.label,'锦标赛 · '+(i===length-1?'查看赛果':'继续参赛'));
        reloaded.click('tournament');assert.equal(restored.run.results.length,i+1);
        assert.deepEqual(plain(reloaded.YY.Tournament.view(restored.run)),plain(Y.Tournament.view(run)));
      }finally{reloaded.app.destroy();}
    }
    assert.equal(Y.Tournament.view(run).rank,1);assert.equal(data.records.open.crowns[format],1);
    assert.equal(data.records.open.wins,length);assert.ok(Y.Journey.has('cup-open'));
    assert.ok(Y.AIChallenge.equip('journey-cup-open'));assert.equal(Y.Profile.d.battles.history[0].kind,'tournament');
    assert.equal(Y.CloudSave.clean(a.account.capture()).profile.tournament.records.open.crowns[format],1);
    if(format!=='groups')assert.equal(new Set(opponents).size,length);
    h.click('cup-board');h.click('back');h.click('cup-back');assert.equal(a.screen,'menu');
    h.click('tournament');h.click('cup-new');assert.equal(data.run,null);assert.equal(data.records.open.best,1);
  });
}
test('group losses play out three fixtures; invalid, stale and incomplete games never advance a draw',t=>{
  const h=loadGame(),a=h.app,Y=h.YY,T=Y.Tournament,d=Y.Profile.d.tournament;t.after(()=>a.destroy());
  a.openTournament();h.click('cup-format-groups');h.click('cup-draw');h.click('cup-skip');
  const r=d.run;for(let i=0;i<3;i++){
    playRound(h);const m=a.match;
    assert.equal(T.settle(d,m),false);
    m.phase='over';m.score=[1,0];m.winner=0;assert.equal(T.settle(d,m),false);
    finish(h,false);assert.equal(r.results.length,i+1);assert.equal(T.settle(d,m),false);h.click('result-menu');
  }
  const v=T.view(r);assert.equal(v.rank,8);assert.equal(v.rounds.length,3);
  for(const table of v.tables)assert.equal(table.reduce((s,p)=>s+p.wins,0),6);
  assert.equal(d.records.rookie.crowns.groups,0);
  const broken=plain(d);broken.run.entrants[1]=broken.run.entrants[0];assert.equal(T.clean(broken).run,null);
});

test('master medals count distinct formats across cups; an older cloud client preserves a draw and its medals',async t=>{
  const {YY:Y}=require('../server/rooms'),{Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
  const svc=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'test-circuit-migration',key:'test'})});
  t.after(()=>svc.close());const login=await svc.login('test'),session=await svc.authenticate(login.token);
  const save=Y.CloudSave.clean(null),d=save.profile.tournament;
  for(const [i,f] of ['eight','sixteen','groups'].entries()){
    const cup=Y.Tournament.series[i];d.run=Y.Tournament.draw(cup.id,f,'sun','3d');
    while(!Y.Tournament.view(d.run).rank){
      assert.ok(Y.Tournament.settle(d,{tournament:{run:d.run,index:d.run.results.length},phase:'point',winner:0,score:[Y.Tournament.TARGET,0]}));
    }
  }
  d.run=Y.Tournament.draw('masters','sixteen','miaomiao','2d');
  const current=await svc.write(session,{baseRevision:0,save});
  const fromOld=plain(current.save);delete fromOld.profile.tournament;
  for(const key of ['stats','unlocked'])for(const id of Object.keys(fromOld.profile.aiChallenges.journey[key])){
    if(id.startsWith('cup-'))delete fromOld.profile.aiChallenges.journey[key][id];
  }
  fromOld.profile.stages['0-1']=1;
  const next=await svc.write(session,{baseRevision:1,save:fromOld});
  assert.deepEqual(next.save.profile.tournament,current.save.profile.tournament);
  assert.equal(next.save.profile.aiChallenges.journey.stats['cup-formats'],3);
  assert.equal(next.save.profile.aiChallenges.journey.unlocked['cup-formats'],current.save.profile.aiChallenges.journey.unlocked['cup-formats']);
  assert.equal((await svc.write(session,{baseRevision:1,save:fromOld})).revision,2);
});

test('draw reel locks onto the official opponent once, pauses in background and restores the same draw',t=>{
  const h=loadGame(),a=h.app,Y=h.YY,cues=[];t.after(()=>a.destroy());
  Y.Audio.play=(name,volume,opts)=>{cues.push({name,opts});};
  a.openTournament();h.click('cup-format-sixteen');h.click('cup-draw');
  const run=Y.Profile.d.tournament.run,saved=plain(run),draw=a.cupReveal;
  const f=Y.Tournament.view(run).current.mine;
  assert.equal(draw.rival,f.a===run.hero?f.b:f.a);
  assert.ok(draw.reel.every(id=>id!==run.hero && run.entrants.includes(id)));
  a.drawTournament();a.playTournamentRound();assert.equal(a.cupReveal,draw);assert.equal(a.mode,'attract');
  h.frames(22);assert.ok(draw.position>1);const before=draw.elapsed;
  h.events.Hide();h.frames(90);assert.equal(draw.elapsed,before);h.events.Show({query:{}});
  h.frames(45);assert.ok(draw.position>8);
  h.frames(70);assert.equal(draw.locked,true);assert.equal(draw.reel[draw.position%draw.reel.length],draw.rival);
  h.frames(55);assert.equal(a.cupReveal,null);
  assert.ok(cues.filter(c=>c.opts?.key==='cup-reel').length>=8);assert.equal(cues.filter(c=>c.name==='menu-confirm').length,1);
  assert.deepEqual(plain(run),saved);const restarted=loadGame({storage:h.storage});t.after(()=>restarted.app.destroy());
  restarted.app.openTournament();restarted.app.ui.draw();
  assert.deepEqual(plain(restarted.YY.Profile.d.tournament.run),saved);assert.ok(restarted.app.ui.buttons.some(b=>b.id==='cup-play'));
});

test('a skipped silent draw keeps the same opponent and withdraw requires its own confirmation',t=>{
  const h=loadGame({wxOverrides:{showModal(){assert.fail('native alert');}}}),a=h.app,Y=h.YY;
  t.after(()=>a.destroy());a.settings.sound=false;const sounds=[];
  Y.Audio.play=(name,volume,opts)=>{sounds.push(name);};
  a.openTournament();h.click('cup-draw');const run=Y.Profile.d.tournament.run;
  h.frames(20);h.click('cup-skip');h.click('cup-withdraw');assert.ok(a.ui.activeDialog.danger);
  a.ui.draw();assert.deepEqual(plain(a.ui.buttons.map(b=>b.id)),['dialog-scrim','dialog-cancel','dialog-submit']);
  h.touch('Start',[[8,4,4]]);h.touch('End',[[8,4,4]]);assert.ok(a.ui.activeDialog);
  h.click('dialog-cancel');assert.equal(Y.Profile.d.tournament.run,run);assert.deepEqual(sounds,[]);
  playRound(h);finish(h,true);h.click('cup-reveal-gate');h.click('result-menu');
  const records=plain(Y.Profile.d.tournament.records);h.click('cup-withdraw');h.click('dialog-submit');
  assert.equal(Y.Profile.d.tournament.run,null);assert.deepEqual(plain(Y.Profile.d.tournament.records),records);
});

test('mirrored knockout trees preserve seeds, score orientation, group crossovers and the real champion',t=>{
  const {bracketRounds}=require('../minigame/src/ui-cup-bracket');
  const h=loadGame(),Y=h.YY,T=Y.Tournament;t.after(()=>h.app.destroy());
  for(const fmt of T.formats){
    const run=T.draw('open',fmt.id,'sun','2d'),d=T.empty();d.run=run;
    const layers=()=>bracketRounds(run,T.view(run));
    if(fmt.id==='groups')assert.deepEqual(layers()[0].pairs.flatMap(f=>[f.a,f.b]),[null,null,null,null]);
    else assert.deepEqual(layers()[0].pairs.flatMap(f=>[f.a,f.b]),plain(run.entrants));
    while(!T.view(run).rank){
      const v=T.view(run),f=v.current.mine;
      const offset=fmt.id==='groups'?3:0,round=run.results.length-offset;
      assert.equal(T.settle(d,{tournament:{run,index:run.results.length},phase:'over',score:[15,11],winner:0}),true);
      if(fmt.id==='groups'&&run.results.length===3){
        const [a,b]=T.view(run).tables;
        assert.deepEqual(layers()[0].pairs.flatMap(f=>[f.a,f.b]),[a[0].id,b[1].id,b[0].id,a[1].id]);
      }
      if(round>=0){
        const updated=layers()[round].pairs.find(pair=>pair.a===run.hero||pair.b===run.hero);
        assert.deepEqual(plain(updated.score),f.a===run.hero?[15,11]:[11,15]);
      }
    }
    const tree=layers(),final=tree.at(-1).pairs[0];assert.equal(final.score[0]>final.score[1]?final.a:final.b,run.hero);
    for(let i=1;i<tree.length;i++){
      const winners=tree[i-1].pairs.map(f=>f.score[0]>f.score[1]?f.a:f.b);
      assert.deepEqual(tree[i].pairs.flatMap(f=>[f.a,f.b]),winners);
    }
  }
});

test('small landscape bracket keeps every fixture clickable, mirrors both sides and supports group tabs',t=>{
  const h=loadGame({width:667,height:375,safe:true}),a=h.app;t.after(()=>a.destroy());
  a.openTournament();h.click('cup-format-sixteen');h.click('cup-draw');h.click('cup-skip');h.click('cup-board');
  const u=a.ui;u.draw();const nodes=u.buttons.filter(b=>/^cup-node/.test(b.id)),final=u.buttons.find(b=>b.id==='cup-final');
  assert.equal(nodes.length,14);assert.ok(nodes.every(b=>b.x>=0&&b.x+b.w<=u.W&&b.y>=0&&b.y+b.h<=u.H));
  const center=final.x+final.w/2;
  for(let d=0;d<3;d++){
    const level=nodes.filter(b=>b.id.startsWith('cup-node-'+d+'-')),side=level.length/2;
    for(let i=0;i<side;i++){assert.ok(Math.abs(level[i].x+level[i].w+level[side+i].x-2*center)<1);assert.equal(level[i].y,level[i+side].y);}
  }
  h.click('cup-node-0-7');assert.deepEqual(plain(u.bracketPick),{depth:0,i:7});h.click('cup-final');assert.equal(u.bracketPick.depth,3);
  h.click('back');h.click('cup-withdraw');h.click('dialog-submit');h.click('cup-format-groups');h.click('cup-draw');h.click('cup-skip');h.click('cup-board');
  assert.ok(u.buttons.some(b=>b.id==='cup-round-0'));h.click('cup-sheet-tree');h.click('cup-final');h.click('cup-sheet-groups');
  assert.equal(u.bracketPick,null);assert.ok(u.buttons.some(b=>b.id==='cup-round-0'));
});

test('eliminated players can view a complete reproducible AI bracket without extra personal wins or matches',t=>{
  const h=loadGame(),T=h.YY.Tournament,{bracketRounds}=require('../minigame/src/ui-cup-bracket');
  t.after(()=>h.app.destroy());
  for(const fmt of T.formats){
    const d=T.empty(),run=d.run=T.draw('rookie',fmt.id,'sun','2d');
    assert.ok(bracketRounds(run,T.view(run)).at(-1).pairs[0].score===null);
    const played=fmt.id==='groups'?3:1;
    for(let i=0;i<played;i++)T.settle(d,{tournament:{run,index:i},phase:'over',score:[11,15],winner:1});
    const v=T.view(run);assert.equal(v.current.mine.a===run.hero||v.current.mine.b===run.hero,true);
    assert.equal(v.rounds.length,played);assert.ok(v.afterElimination.length>0);
    assert.equal(run.results.length,played);assert.equal(d.records.rookie.played,played);assert.equal(d.records.rookie.wins,0);
    const tree=bracketRounds(run,v),final=tree.at(-1).pairs[0];assert.ok(final.score);assert.ok(![final.a,final.b].includes(run.hero));
    for(const round of v.afterElimination)for(const f of round.fixtures){assert.ok(f.score);assert.ok(![f.a,f.b].includes(run.hero));}
    const restored=T.clean(plain(d)).run;
    assert.deepEqual(plain(bracketRounds(restored,T.view(restored))),plain(tree));
  }
});

for(const court of ['2d'])test('seeded players, scouting and tactical stars follow the actual cup match in '+court,t=>{
  const h=loadGame(),a=h.app,Y=h.YY,T=Y.Tournament;t.after(()=>a.destroy());
  a.setCourtMode(court);h.click('tournament');h.click('cup-open');h.click('cup-format-eight');h.click('cup-draw');h.click('cup-skip');
  const data=Y.Profile.d.tournament,run=data.run,v=T.view(run),f=v.current.mine,id=f.a===run.hero?f.b:f.a;
  const identities=Object.values(v.field);
  assert.equal(new Set(identities.map(p=>p.name)).size,7);
  assert.equal(new Set(identities.map(p=>p.style.name)).size,4);
  const alternative=T.view({...run,seed:(run.seed+1)>>>0});assert.notDeepEqual(plain(alternative.field),plain(v.field));
  h.click('cup-plan-'+v.current.plans[1]);const plan=T.activePlan(run);
  let restored=T.clean(plain(data)).run;
  assert.equal(T.activePlan(restored).id,plan.id);assert.deepEqual(plain(T.view(restored).field),plain(v.field));
  const st=a.myLoadout(null,run.hero).stats;
  playRound(h);
  const m=a.match,ai=a.ais[0],name=v.field[id].name,style=v.field[id].style;
  assert.equal(m.names[1],name);assert.equal(ai.style.name,style.name);assert.equal(ai.style.drop,style.drop);
  assert.equal(ai.L.longServe,style.longServe);if(court==='3d')assert.equal(ai.level3D,ai.L);
  assert.equal(m.players[0].st[plan.stat],st[plan.stat]*plan.factor);
  h.texts.length=0;a.render(.016);assert.ok(h.texts.includes(name));assert.ok(!h.texts.some(s=>/^AI · /.test(s)));
  if(plan.metric==='longest')m.longest=plan.target;else m.stats[0][plan.metric]=plan.target;
  finish(h,true);
  assert.equal(run.stars,1);assert.equal(data.records.open.bestStars,1);assert.equal(run.plan,null);
  assert.equal(Y.Profile.d.battles.history[0].opponent,name);assert.equal(Y.Profile.d.battles.history[0].level,'');
  assert.notDeepEqual(plain(T.view(run).current.plans),plain(v.current.plans));
  restored=T.clean(plain(data)).run;assert.equal(restored.stars,1);
  const old=plain(data);delete old.run.plan;delete old.run.stars;delete old.records.open.bestStars;
  // V4 can recover the balance from per-round evidence. Earlier classic cups only kept the total.
  assert.equal(T.clean(old).run.stars,1);
  require('./cup-legacy-fixture')(old.run);
  assert.deepEqual(plain(T.clean(old).run.results),plain(run.results));assert.equal(T.clean(old).run.stars,0);
});

test('every classic cup round is a 15-point game decided by a persisted coin toss, and a crown keeps its dated route',t=>{
  const store=new Map(),h=loadGame({storage:store}),a=h.app,Y=h.YY,T=Y.Tournament;t.after(()=>a.destroy());
  for(const series of ['rookie','open','masters']){
    a.openTournament();h.click('cup-'+series);h.click('cup-format-eight');h.click('cup-draw');h.click('cup-skip');
    const run=Y.Profile.d.tournament.run;
    assert.equal(run.target,15);assert.equal(T.targetOf(run),15);assert.equal(run.toss.length,0);
    a.leaveTournament();h.click('dialog-submit');
  }
  a.openTournament();h.click('cup-masters');h.click('cup-format-eight');h.click('cup-draw');h.click('cup-skip');
  const data=Y.Profile.d.tournament,run=data.run;
  // 投币前不能开赛；猜中时可以改选接发，猜错就直接由对手发球。
  h.click('cup-play');assert.ok(a.ui.cupToss);assert.equal(a.match?.tournament?.run,undefined);
  h.click('cup-toss-tail');h.frames(140);
  const toss=T.tossOf(run,0);
  assert.ok(toss&&['head','tail'].includes(toss.face));
  if(toss.pick===toss.face){assert.equal(toss.server,0);h.click('cup-toss-receive');assert.equal(T.tossOf(run,0).server,1);}
  else assert.equal(toss.server,1);
  h.click('cup-toss-go');
  assert.equal(a.match.opt.target,15);assert.equal(a.match.opt.firstServer,T.tossOf(run,0).server);
  // 暂停再继续不重新掷币，不能通过重新开始清空比分。
  a.togglePause();a.restart();h.click('resume');assert.equal(a.match.opt.firstServer,T.tossOf(run,0).server);
  const restored=T.clean(plain(data)).run;
  assert.deepEqual(plain(restored.toss),plain(run.toss));assert.equal(restored.target,15);
  const m=a.match;m.score=[15,6];m.winner=0;m.phase='over';a.recordAIResult(m);a.showResult(m);h.click('result-menu');
  while(!T.view(run).rank){
    takeReward(h);
    h.click('cup-play');const entry=T.tossOf(run,run.results.length);
    if(!entry){h.click('cup-toss-head');h.frames(140);if(a.ui.cupToss.phase==='won')h.click('cup-toss-serve');h.click('cup-toss-go');}
    const mm=a.match;mm.score=[15,8];mm.winner=0;mm.phase='over';a.recordAIResult(mm);a.showResult(mm);h.click('result-menu');
  }
  const log=data.records.masters.log;
  assert.equal(log.length,1);assert.equal(log[0].f,'eight');assert.equal(log[0].path.length,3);
  assert.ok(log[0].at>0);assert.deepEqual(plain(log[0].path.map(row=>row[1])),[15,15,15]);
  const reloaded=loadGame({storage:store});t.after(()=>reloaded.app.destroy());
  assert.deepEqual(plain(reloaded.YY.Profile.d.tournament.records.masters.log),plain(log));
  assert.equal(T.clean({records:{masters:{log:[{f:'eight',at:1,path:[['x',1,2]]},{f:'nope',path:[]}]}}}).records.masters.log.length,1);
});
