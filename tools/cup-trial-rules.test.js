'use strict';
const legacy=require('./cup-legacy-fixture');
const test = require('node:test');
const assert = require('node:assert/strict');
const { YY: server } = require('../server/rooms');
require('../js/cloud-save');
const { loadGame } = require('./wechat-test-harness');
const plain = value => JSON.parse(JSON.stringify(value));
const config = { series:'rookie', format:'trial', hero:'dingding', starter:'shensuo', court:'2d' };

function enroll(Y, seed, options = {}, data = Y.Tournament.empty()) {
  const run = Y.Tournament.enroll(data, { ...config, ...options }, () => .5);
  legacy(run);  run.seed = seed;
  return data;
}

function settleRound(Y, data, { star = false, lose = false, lane = 'club', score } = {}) {
  const T = Y.Tournament, R = Y.CupTrial, run = data.run, index = run.results.length;
  if (R.isFork(run, index)) assert.ok(R.chooseLane(run, index, lane));
  run.plan = T.view(run).current.plans[index % 2];
  const plan = T.activePlan(run), target = T.targetOf(run);
  const points = score || (lose ? [4, target] : [target, target === 7 ? 4 : 12]);
  const match = { tournament:{run, index, plan:plan.id}, score:points, winner:lose ? 1 : 0, phase:'over',
    longest:star ? plan.target : 0, stats:[{[plan.metric]:star ? plan.target : 0}] };
  assert.ok(T.settle(data, match));
  return match;
}

function claim(R, data, id = R.hand(data.run)[0]) {
  assert.ok(R.pick(data, data.run, data.run.results.length, id));
}

function claimAll(R, data) {
  while (R.pending(data.run)) claim(R, data);
}

test('retry reopens a legacy trial that only stored the total number of stars', () => {
  const {Tournament:T, CupTrial:R} = server, data = enroll(server, 13), run = data.run;
  run.entrants = [run.hero, ...run.entrants.filter(id=>id!==run.hero).slice(0,12)];
  run.build = R.newBuild(run.build.starter, false, run.build.gear, 1);
  delete run.rewardVersion;
  delete run.starPlans;
  settleRound(server, data, {star:true});
  claimAll(R,data);
  const loss = settleRound(server,data,{lose:true,star:true});
  assert.equal(run.stars,2);
  assert.ok(T.retryTrial(data,loss));
  const restored = T.clean(plain(data)).run;
  assert.equal(restored.retryRound,2);
  assert.equal(restored.stars,1);
  assert.equal(restored.results.length,1);
  assert.equal(restored.plan,loss.tournament.plan);
  assert.ok(R.canPlay(restored));
});

test('all five intents have six cost-free ordinary cards and two distinct openers and links', () => {
  const R = server.CupTrial;
  assert.deepEqual([...R.intents].sort(), ['arcane','endure','gambit','power','trick']);
  for (const intent of R.intents) {
    const pool = Object.values(R.cards).filter(c => !['契约','珍藏','金色'].includes(c.kind) && !c.cost && R.cardTags(c.id).includes(intent));
    const roles = R.roles[intent], ids = pool.map(c => c.id);
    assert.ok(pool.length >= 6, intent);
    assert.deepEqual(Object.values(roles).flat().sort(), ids.sort(), intent);
    for (const role of ['open','link']) assert.ok(new Set(roles[role]).size >= 2, intent + '/' + role);
  }
  const run = enroll(server, 1).run;
  for (const id of ['learn:xuanpai','craft:shensuo','echo:shensuo']) assert.deepEqual(R.describe(id, run).tags, R.cardTags(id));
});

test('four guaranteed hands and redraws offer an unowned ordinary card across 2,048 seeds per intent', () => {
  const R = server.CupTrial, T = server.Tournament;
  for (const intent of R.intents) {
    const covered = {1:0, 2:0, 4:0, 5:0};
    for (let seed = 0; seed < 2048; seed++) {
      const data = enroll(server, seed, {intent}), run = data.run;
      for (let n = 1; n <= 5; n++) {
        settleRound(server, data, {lane:seed % 2 ? 'club' : 'elite'});
        const owned = R.buildOf(run).cards, hand = R.hand(run);
        const count = R.synergies(run).find(s => s.id === intent).count;
        const guaranteed = R.guaranteed(run, n, owned);
        assert.equal(guaranteed, n !== 3 && count < 4 ? intent : null);
        if (guaranteed) {
          covered[n]++;
          const free = {...run, build:{...run.build, intent:null}};
          const base = R.hand(free);
          const redraw = {...run, build:{...run.build}};
          assert.ok(R.redraw(redraw, n));
          for (const cards of [hand, R.hand(redraw)]) {
            const card = R.cards[cards[1]];
            assert.ok(card && !card.cost && !['契约','珍藏','金色'].includes(card.kind) && card.tags.includes(intent), [intent, seed, n, cards].join('/'));
            assert.equal(new Set(cards).size, 3);
            assert.ok(cards.every(id => !owned.has(id)));
          }
          assert.deepEqual([hand[0],hand[2]], [base[0],base[2]]);
          if (!R.cardTags(base[1]).includes(intent)) {
            const roles = R.roles[intent];
            const missing = Object.values(roles).find(ids => !ids.some(id => owned.has(id)));
            if (missing) assert.ok(missing.includes(hand[1]));
          }
          if (seed % 128 === 0) assert.deepEqual(R.hand(T.clean({...data, run:redraw}).run), R.hand(redraw));
        }
        // Pursue the intent in ordinary hands, exercising the four-piece cutoff.
        // Prefer off-intent bonus cards so later guarantees are still exercised.
        const pick = guaranteed ? hand[1] : hand.find(id => !R.cardTags(id).includes(intent));
        claim(R, data, pick || hand[0]);
        if (R.rewardType(run) === 'gold') {
          const gold = R.hand(run);
          claim(R, data, gold.find(id => !R.cardTags(id).includes(intent)) || gold[0]);
        }
      }
      assert.ok(R.synergies(run).find(s => s.id === intent).count >= 4);
    }
    for (const n of Object.keys(covered)) assert.ok(covered[n] >= 1024, intent + ' round ' + n + ': ' + covered[n]);
  }
});

test('tuning is deterministic and bounded for every stage, series and lane', () => {
  const R = server.CupTrial;
  for (const [series, habit, showcase] of [['rookie',3,2],['open',2,1],['masters',3,0]]) {
    const run = enroll(server, 5, {series}).run;
    for (let i = 0; i < 9; i++) {
      const normal = R.tuning(run, i);
      for (const lane of R.isFork(run,i) ? ['elite','club'] : ['club']) {
        run.build.lanes[i] = lane;
        const before = plain(run), tuned = R.tuning(run, i);
        const stage=R.stage(run,i,lane==='elite');
        assert.equal(stage.d,tuned.d);
        assert.equal(stage.level,tuned.d<.20?'easy':tuned.d<.60?'normal':tuned.d<.80?'hard':'nightmare');
        assert.deepEqual(tuned, R.tuning(plain(run), i));
        assert.deepEqual(run, before);
        assert.ok(tuned.d >= 0 && tuned.d <= .94);
        assert.ok([...Object.values(tuned.L),...Object.values(tuned.SL)].every(Number.isFinite));
        assert.equal(tuned.habitAfter, habit);
        assert.equal(tuned.showcase, i === 6 && lane === 'club' ? showcase : 0);
        if (lane === 'elite') assert.ok(tuned.d > normal.d && tuned.L.react < normal.L.react);
      }
    }
    assert.ok(R.tuning(run,2).d > R.tuning(run,1).d);
  }
});

test('star purchases replay against the earned balance, keep the trophy total and survive a retry', () => {
  const Y=server,T=Y.Tournament,R=Y.CupTrial,data=enroll(Y,5),run=data.run;
  assert.equal(R.spendStars(run,1,'energy'),false);
  settleRound(Y,data,{star:true});claimAll(R,data);
  assert.ok(R.spendStars(run,2,'energy'));
  assert.equal(R.spendStars(run,2,'energy'),false);
  assert.equal(R.starBalance(run),0);
  const loss=settleRound(Y,data,{star:true,lose:true});
  assert.ok(T.retryTrial(data,loss));
  assert.equal(R.starBalance(run),0);
  assert.equal(R.hasStarBuy(run,2,'energy'),true);
  const retry={...loss,tournament:{...loss.tournament,retry:true},winner:0,score:[7,4]};
  assert.ok(T.settle(data,retry));
  assert.equal(R.gate(run,2).starProgress,2);
  claimAll(R,data);
  for(let round=3;round<=4;round++){
    settleRound(Y,data,{star:true});
    if(round===3)claimAll(R,data);
  }
  assert.equal(R.gate(run,4).open,false);
  const ordinary=plain(R.hand(run));
  assert.ok(R.spendStars(run,4,'vault'));
  assert.equal(run.stars,4);
  assert.equal(R.starBalance(run),0);
  assert.equal(R.spendStars(run,4,'vault'),false);
  assert.deepEqual(R.hand(run),ordinary);
  claim(R,data);
  assert.equal(R.rewardType(run),'gold');
  assert.deepEqual(T.clean(plain(data)),data);
  claimAll(R,data);
  for(let round=5;round<=9;round++){
    settleRound(Y,data,{star:true,score:round===9?[21,20]:undefined});
    if(round===9&&!R.gate(run,round).open)assert.ok(R.spendStars(run,round,'vault'));
    claimAll(R,data);
  }
  assert.equal(data.records.rookie.log[0].stars,9);
  assert.ok(data.records.rookie.log[0].gold);
  assert.deepEqual(T.clean(plain(data)),data);
  const tampered=plain(data);
  tampered.run.starBuys.unshift({round:1,kind:'energy'},{round:2,kind:'vault'});
  tampered.run.starBuys.push({round:4,kind:'vault'});
  assert.deepEqual(T.clean(tampered),data);
  for(const config of [{medal:true},{format:'eight'}])assert.equal(R.hasStarWallet(enroll(Y,5,config).run),false);
});

test('trial prep shows the route and tactics without difficulty tags or a gate odds popup', t => {
  for(const medal of [false,true]){
    const h=loadGame({width:667,height:375,safe:true}),{app,YY:Y}=h,T=Y.Tournament,R=Y.CupTrial;
    t.after(()=>app.destroy());
    const data=enroll(Y,5,{medal},Y.Profile.d.tournament),run=data.run;
    app.openTournament();
    h.texts.length=0;
    app.ui.draw();
    assert.ok(h.texts.includes('常规 · 7 分'));
    assert.ok(!app.ui.buttons.some(b=>b.id==='cup-odds'));
    h.click('cup-scout-detail');
    h.click('cup-scout-close');
    h.click('cup-board');
    h.click('back');
    settleRound(Y,data,{star:true});claimAll(R,data);
    app.openTournament();h.click('cup-lane-elite');h.click('cup-plan-detail');
    const other=T.view(run).current.plans[1];
    if(!medal)h.click('cup-star-energy');
    else assert.ok(!app.ui.buttons.some(b=>b.id==='cup-star-energy'));
    h.click('cup-plan-pick-'+other);
    assert.equal(run.plan,other);
    assert.ok(h.texts.includes('精英 · 7 分'));
    assert.ok(!h.texts.some(s=>/(?:简单|普通|困难|噩梦)(?: \d| ·|$)|光门概率/.test(s)));
    app.cupToss('head');h.click('cup-play');
    const match=app.match,player=match.players[0],plan=T.plans[other];
    assert.equal(player.st[plan.stat],R.loadout(run,{}).stats[plan.stat]*(medal?1:plan.factor));
    assert.equal(app.level,R.stage(run,1).level);
    const reference=Y.createMatch({...match.opt}).players[0].energy;
    assert.equal(player.energy,Math.min(Y.C.ENERGY_MAX,reference+(medal?0:R.starEnergy)));
  }
});

test('the report shows the match odds before revealing the saved gate outcome', t => {
  const scenarios = [
    {seed:3, score:[7,4], chance:33, outcome:'藏宝室光门开启！'},
    {seed:5, score:[7,4], chance:33, outcome:'光门未开 · 摘星 0/2'},
    {seed:5, score:[7,0], chance:100, outcome:'完美零封 · 光门洞开！', revealByTap:true},
    {seed:5, score:[4,7], chance:0, outcome:'本场惜败 · 光门未开'},
  ];
  for(const {seed,score,chance,outcome,revealByTap} of scenarios){
    const h=loadGame({width:568,height:320,safe:true}),{app,YY:Y}=h,R=Y.CupTrial;
    t.after(()=>app.destroy());
    const data=enroll(Y,seed,{},Y.Profile.d.tournament),run=data.run;
    app.openTournament();
    app.cupToss('head');
    h.click('cup-play');
    const match=app.match, won=score[0]>score[1];
    Object.assign(match,{phase:'over',winner:won?0:1,score});
    app.showResult(match);
    const saved=plain(data), gate=plain(R.gate(run,1)), oddsLabel='光门概率 '+chance+'%';
    h.texts.length=0;
    h.frames();
    assert.ok(h.texts.includes(oddsLabel));
    assert.equal(h.texts.includes('即将揭晓…'),won);
    assert.equal(h.texts.includes(outcome),!won);
    assert.ok(!app.ui.buttons.some(b=>b.id==='cup-odds'));
    assert.equal(app.ui.buttons.some(b=>b.id==='result-menu'),!won);

    if(won){
      h.texts.length=0;
      h.frames(1,450);
      assert.ok(h.texts.includes('即将揭晓…'));
      assert.ok(!h.texts.includes(outcome));
      h.texts.length=0;
      if(revealByTap)h.click('cup-reveal-gate');
      else h.frames(1,750);
      assert.ok(h.texts.includes(oddsLabel)&&h.texts.includes(outcome));
      assert.equal(app.screen,'result');
      assert.ok(app.ui.buttons.some(b=>b.id==='result-menu'&&b.label==='领取三选一奖励'));
      assert.ok(!app.ui.buttons.some(b=>b.id==='cup-reveal-gate'));
    }
    assert.deepEqual(plain(data),saved);
    assert.deepEqual(plain(R.gate(run,1)),gate);
    h.click('result-menu');
    assert.equal(app.screen,'tournament');
    if(won){
      h.click('cup-reward-0');h.click('cup-take');
      assert.equal(R.rewardType(run),gate.open?'gold':null);
    }
  }
});

test('a missed gate can be bought from the draft and champion screens and survives closing the game', t => {
  const h=loadGame({width:568,height:320,safe:true}),{app,YY:Y}=h,R=Y.CupTrial;
  t.after(()=>app.destroy());
  const data=enroll(Y,5,{},Y.Profile.d.tournament),run=data.run;
  app.openTournament();
  for(let n=1;n<=9;n++){
    settleRound(Y,data,{star:true,score:n===9?[21,20]:undefined});
    if(n===4||n===9){
      assert.equal(R.gate(run,n).open,false);
      h.click('cup-star-vault');
      assert.equal(R.gate(run,n).bought,true);
      const fresh=loadGame({storage:h.storage});
      try{
        const restored=fresh.YY.Profile.d.tournament.run;
        assert.equal(fresh.YY.CupTrial.starBalance(restored),R.starBalance(run));
        assert.deepEqual(plain(fresh.YY.CupTrial.hand(restored)),plain(R.hand(run)));
      }finally{fresh.app.destroy();}
    }
    claimAll(R,data);
  }
  assert.equal(run.stars,9);
  assert.equal(R.starBalance(run),3);
  assert.equal(data.records.rookie.log[0].gold,run.build.picks.at(-1).id);
});

test('gate odds apply venue and talent bonuses, cap non-shutouts and guarantee shutouts',()=>{
  const R=server.CupTrial,run=enroll(server,5).run;
  run.build.talents={vault:3};
  for(const [i,elite] of [[0,false],[1,true],[2,false]]){
    if(elite)run.build.lanes[i]='elite';
    const stage=R.stage(run,i,elite),target=stage.target;
    for(const score of [[target,0],[target,1],[target,target-2],[target-2,target]]){
      run.results[i]=score;
      const odds=R.gateOdds(run,stage,score);
      assert.equal(odds.talent,15);
      assert.equal(odds.venue,elite?12:stage.boss?8:0);
      assert.equal(odds.chance,R.gate(run,i+1)?.chance||0);
      if(score[1]===0)assert.equal(odds.chance,100);
      else assert.ok(odds.chance<=96);
    }
  }
  run.build.medal=true;
  assert.equal(R.gateOdds(run,R.stage(run,1,true),[7,4]).chance,45);
});

test('rookie and open ease into the first guardian, then build pressure across acts', () => {
  const R = server.CupTrial;
  const curves = ['rookie','open','masters'].map(series => {
    const run = enroll(server, 5, {series}).run;
    const stages = Array.from({length:9}, (_, i) => R.tuning(run, i));
    if (series !== 'masters') {
      assert.ok(stages[0].L.react >= .50 && stages[0].L.smash < .15);
      assert.ok(stages[2].L.react >= .42 && stages[2].SL.interval >= .55 && stages[2].SL.combo < 2);
      for (let i = 1; i < stages.length; i++) assert.ok(stages[i].d - stages[i-1].d <= .20, 'gradual pressure between rounds');
      run.build.lanes[1] = 'elite';
      const elite = R.tuning(run, 1);
      assert.ok(stages[1].d < elite.d && elite.d < stages[2].d);
    }
    for (let act = 0; act < 3; act++) {
      const i = act * 3;
      assert.ok(stages[i].d < stages[i+1].d && stages[i+1].d < stages[i+2].d);
      if (act > 0) {
        assert.ok(stages[i].d < stages[i-1].d, 'breather after a guardian');
        assert.ok(stages[i].d > stages[i-3].d && stages[i+2].d > stages[i-1].d);
      }
    }
    return stages;
  });
  for (let i = 0; i < 9; i++) {
    const [rookie, open, masters] = curves.map(stages => stages[i]);
    assert.ok(rookie.L.react > open.L.react && open.L.react > masters.L.react);
    assert.ok(rookie.SL.chance < open.SL.chance && open.SL.chance < masters.SL.chance);
  }
});

test('the registration touch targets use the selected hero, explicit intent, freedom and brave seal', t => {
  for (const [hero, choice, medal, format, expected] of [
    ['canglan',null,false,'trial','endure'], ['lingfeng',null,false,'trial','trick'], ['dingding',null,false,'trial','power'],
    ['dingding','free',false,'trial',null], ['canglan','arcane',false,'trial','arcane'],
    ['lingfeng','arcane',true,'trial',null], ['dingding',null,false,'eight',null],
  ]) {
    const h = loadGame(), {app, YY:Y} = h;
    t.after(() => app.destroy());
    h.click('tournament');
    h.click('cup-hero'); h.click('roster-' + hero); h.click('roster-confirm');
    h.click('cup-format-' + format);
    if (choice) { h.click('cup-starter'); h.click('cup-intent-' + choice); h.click('cup-starter-done'); }
    if (medal) h.click('cup-medal');
    h.click('cup-draw');
    const run = Y.Profile.d.tournament.run;
    assert.equal(app.cupReveal.run, run);
    assert.equal(run.hero, hero);
    assert.equal(Y.CupTrial.intentOf(run), expected);
    assert.equal(run.build.medal, medal);
    h.click('cup-skip');
  }
  assert.equal(server.CupTrial.recommendIntent('xiaohong'), null);
});

test('changing the registered player replaces an earlier manual intent and uses the trial AI in the match', t => {
  const h = loadGame(), {YY:Y, app} = h, R = Y.CupTrial;
  t.after(() => app.destroy());
  h.click('tournament'); h.click('cup-starter'); h.click('cup-intent-gambit'); h.click('cup-starter-done');
  h.click('cup-hero'); h.click('roster-lingfeng'); h.click('roster-confirm');
  h.click('cup-draw'); h.click('cup-skip');
  const run = Y.Profile.d.tournament.run, tuning = R.tuning(run, 0);
  assert.equal(R.intentOf(run), 'trick');
  h.click('cup-play'); h.click('cup-toss-head'); h.frames(140);
  if (app.ui.cupToss.phase === 'won') h.click('cup-toss-serve');
  h.click('cup-toss-go');
  assert.equal(app.ais[0].L.habitAfter, tuning.habitAfter);
  assert.equal(app.ais[0].L.err, tuning.L.err);
  assert.equal(app.ais[0].L.smash, tuning.L.smash, 'the 2D shot planner applies the rival jump style');
  assert.deepEqual(plain(app.ais[0].SL), plain(tuning.SL));
});

test('an act-one star door survives native restart and cloud replay before and after each claim', t => {
  const h = loadGame(), {YY:Y} = h, R = Y.CupTrial, T = Y.Tournament;
  t.after(() => h.app.destroy());
  const data = enroll(Y, 5, {intent:'gambit'}, Y.Profile.d.tournament), run = data.run;
  function checkReplay() {
    Y.Profile.save();
    const next = loadGame({storage:h.storage});
    try {
      const saved = next.YY.Profile.d.tournament;
      assert.deepEqual(plain(saved), plain(data));
      assert.deepEqual(plain(next.YY.CupTrial.hand(saved.run)), plain(R.hand(run)));
      const cloud = server.CloudSave.clean(h.app.account.capture()).profile.tournament;
      assert.deepEqual(plain(cloud), plain(data));
      assert.deepEqual(plain(server.CupTrial.hand(cloud.run)), plain(R.hand(run)));
    } finally { next.app.destroy(); }
  }
  for (let n = 1; n <= 4; n++) {
    const match = settleRound(Y, data, {star:n !== 2});
    assert.equal(T.settle(data, match), false);
    const gate = R.gate(run, n);
    assert.equal(gate.open, n === 3);
    assert.equal(gate.starProgress, [1,1,2,undefined][n-1]);
    assert.equal(R.rewardType(run), 'normal');
    if (n === 1) assert.ok(R.redraw(run, n));
    checkReplay(); claim(R, data); checkReplay();
    if (n === 3) {
      assert.equal(R.rewardType(run), 'gold');
      const prize = R.hand(run)[0];
      claim(R, data, prize); checkReplay();
      assert.equal(R.pick(data, run, n, prize), false);
    }
    assert.equal(R.rewardType(run), null);
  }
  assert.equal(run.stars, 3);
  assert.equal(run.build.picks.filter(p => p.gold).length, 1);
});

test('natural doors take priority, only two eligible first-act wins count, and brave and old runs keep natural odds', () => {
  const Y = server, R = Y.CupTrial;
  const scenarios = [
    {seed:5, stars:[1,1,1,1], doors:[0,'star',0,0]},
    {seed:3, stars:[1,1,1], doors:['natural',0,0]},
    {seed:2, stars:[1,1,1], doors:[0,'natural',0]},
    {seed:7, stars:[1,1,1], doors:[0,'star','natural']},
    {seed:5, stars:[1,0,0,1], doors:[0,0,0,0]},
    {seed:5, stars:[1,1,1], doors:[0,0,0], medal:true},
    {seed:5, stars:[1,1,1], doors:[0,0,0], old:true},
  ];
  for (const s of scenarios) {
    const data = enroll(Y, s.seed, {medal:!!s.medal}), run = data.run;
    if (s.old) { delete run.rewardVersion; delete run.starPlans; }
    for (let i = 0; i < s.stars.length; i++) {
      settleRound(Y, data, {star:!!s.stars[i]});
      const gate = R.gate(run, i + 1);
      assert.equal(gate.open ? (gate.starProgress === 2 ? 'star' : 'natural') : 0, s.doors[i]);
      claimAll(R, data);
    }
    assert.equal(run.build.picks.filter(p => p.gold).length, s.doors.filter(Boolean).length);
    assert.deepEqual(Y.Tournament.clean(plain(data)), data);
  }
  const lost = enroll(Y, 5);
  settleRound(Y, lost, {star:true}); claimAll(R, lost);
  settleRound(Y, lost, {star:true, lose:true});
  assert.equal(lost.run.stars, 2);
  assert.equal(R.gate(lost.run, 2), null);
  assert.equal(R.rewardType(lost.run), null);
});

test('switching to or from free is one-time, preserves prior drafts and only changes future guarantees', t => {
  for (const [initial, next] of [['power','trick'],['power','free'],[null,'arcane']]) {
    const h = loadGame({width:667,height:375,safe:true}), {YY:Y} = h, R = Y.CupTrial;
    t.after(() => h.app.destroy());
    const data = enroll(Y, 1, {intent:initial}, Y.Profile.d.tournament), run = data.run;
    assert.equal(R.setIntent(run, next), false);
    for (let n = 1; n <= 4; n++) {
      settleRound(Y, data);
      if (n < 4) { claim(R, data, R.hand(run)[1]); claimAll(R, data); }
    }
    const due = plain(R.hand(run)), picks = plain(run.build.picks);
    h.app.openTournament();
    h.click('cup-kit'); h.click('cup-intent-switch'); h.click('cup-intent-pick-' + next);
    assert.equal(run.build.intentRound, 4);
    assert.equal(R.intentOf(run), next === 'free' ? null : next);
    assert.deepEqual(plain(R.hand(run)), due);
    assert.equal(R.setIntent(run, 'endure'), false);
    const reload = loadGame({storage:h.storage});
    try {
      assert.deepEqual(plain(reload.YY.Profile.d.tournament), plain(data));
      assert.deepEqual(plain(reload.YY.CupTrial.hand(reload.YY.Profile.d.tournament.run)), due);
    } finally { reload.app.destroy(); }
    assert.deepEqual(plain(server.CloudSave.clean(h.app.account.capture()).profile.tournament), plain(data));
    assert.deepEqual(plain(run.build.picks), picks);
    claimAll(R, data); settleRound(Y, data);
    assert.equal(R.guaranteed(run, 5, R.buildOf(run).cards), next === 'free' ? null : next);
    assert.deepEqual(plain(Y.Tournament.clean(plain(data))), plain(data));
    for (const blocked of [{...run,format:'eight'}, {...run,build:{...run.build,intentRound:0,medal:true}},
      {...run,build:{...run.build,intentRound:0,version:1}}]) assert.equal(R.setIntent(blocked,'trick'),false);
  }
});

test('legacy hands replay under their own rules, including saves that only retained the final intent', () => {
  const Y = server, T = Y.Tournament, R = Y.CupTrial;
  const old = enroll(Y, 0, {intent:'gambit'});
  delete old.run.rewardVersion; delete old.run.starPlans;
  settleRound(Y, old);
  const oldHand = ['learn:youyou','powerCore','bloodEngine'];
  assert.deepEqual(R.hand(old.run), oldHand);
  assert.deepEqual(R.hand(T.clean(plain(old)).run), oldHand);
  const fresh = enroll(Y, 0, {intent:'gambit'}); settleRound(Y, fresh);
  const newHand = R.hand(fresh.run);
  assert.equal(newHand[0], oldHand[0]); assert.equal(newHand[2], oldHand[2]);
  assert.ok(R.cardTags(newHand[1]).includes('gambit'));

  const data = enroll(Y, 1, {intent:'power'}), run = data.run;
  delete run.rewardVersion; delete run.starPlans;
  for (let n = 1; n <= 3; n++) {
    settleRound(Y, data, {score:[T.targetOf(run),2]});
    claim(R, data, R.hand(run)[1]); claimAll(R, data);
  }
  assert.ok(R.setIntent(run, 'trick'));
  const snapshot = plain(data); delete snapshot.run.build.initialIntent;
  assert.deepEqual(T.clean(snapshot), data);
  assert.deepEqual(T.clean(T.clean(snapshot)), data);
});
