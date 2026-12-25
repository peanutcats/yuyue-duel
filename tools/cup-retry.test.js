'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function game(t,storage=new Map(),opts={}){
  let close,creates=0,shows=0;
  const reports=[],cards=[];
  const h=loadGame({width:568,height:320,safe:true,storage,...opts,wxOverrides:{
    createRewardedVideoAd(params){
      assert.equal(params.disableFallbackSharePage,true);
      creates++;
      return {onClose(fn){close=fn;},show(){shows++;return Promise.resolve();}};
    },
    reportEvent:(id,params)=>reports.push([id,params]),
    shareAppMessage:o=>cards.push(o),
    ...opts.wxOverrides,
  }});
  t.after(()=>h.app.destroy());
  return {...h,reports,cards,close:ended=>close({isEnded:ended}),creates:()=>creates,shows:()=>shows};
}
function start(h,format='trial',brave=false){
  h.click('tournament');
  if(format!=='trial')h.click('cup-format-'+format);
  if(brave)h.click('cup-medal');
  h.click('cup-draw');h.click('cup-skip');
  h.app.cupToss('head');h.click('cup-play');
  return h.app.match;
}
function loss(h){
  const m=h.app.match;
  Object.assign(m,{winner:1,phase:'over',score:[2,m.opt.target],longest:6});
  h.app.showResult(m);h.app.ui.draw();
}
function checkLayout(h){
  const ui=h.app.ui;ui.draw();
  for(const [i,b] of ui.buttons.entries()){
    if(b.disabled)continue;
    assert.ok(b.x>=0 && b.x+b.w<=ui.W+.5 && b.y>=0 && b.y+b.h<=ui.H+.5,b.id);
    for(const c of ui.buttons.slice(i+1)){
      if(!c.disabled)assert.ok(c.x>=b.x+b.w-.5||b.x>=c.x+c.w-.5||c.y>=b.y+b.h-.5||b.y>=c.y+c.h-.5,b.id+' overlaps '+c.id);
    }
  }
}
for(const format of ['trial','eight','sixteen','groups']){
  test(format+' quitting requires confirmation and consumes this fixture, while hide/show and cancel preserve the live score',async t=>{
    const h=game(t),a=h.app,m=start(h,format),run=m.tournament.run, data=h.YY.Profile.d.tournament;
    const names=Array.from(m.names),toss=m.opt.firstServer;
    m.score=[1,5];h.events.Hide();h.events.Show({});h.click('resume');
    assert.equal(a.match,m);assert.equal(m.score[1],5);assert.equal(run.inFlight,1);
    a.togglePause();h.click('quit');assert.match(a.ui.activeDialog.body,/判负/);
    h.click('dialog-cancel');h.click('resume');assert.equal(a.match,m);assert.equal(run.results.length,0);
    a.togglePause();h.click('quit');h.click('dialog-submit');checkLayout(h);
    assert.equal(a.screen,'tournament');assert.deepEqual(Array.from(run.results[0]),[0,m.opt.target]);
    assert.equal(data.progress.marks,0);assert.equal(run.stars,0);assert.equal(data.records.rookie.played,1);
    assert.ok(run.loss.forfeit);assert.ok(!run.inFlight);assert.equal(h.YY.Profile.d.battles.total,0);
    if(format!=='groups')assert.ok(!a.ui.buttons.some(b=>b.id==='cup-play'));
    h.click('cup-retry');h.click('dialog-submit');h.close(false);await tick();
    assert.equal(run.retryRound,undefined);
    h.click('cup-retry');h.click('dialog-submit');h.close(true);h.close(true);await tick();
    assert.equal(run.retryRound,1);assert.equal(run.results.length,0);assert.equal(data.progress.marks,0);
    assert.equal(h.shows(),2);h.click('cup-play');
    assert.deepEqual(Array.from(a.match.names),names);assert.equal(a.match.opt.firstServer,toss);
    assert.deepEqual(Array.from(a.match.score),[0,0]);
    a.quit();a.ui.draw();
    assert.equal(h.YY.Tournament.canRetryRound(run),false);assert.equal(data.records.rookie.played,2);
    assert.ok(!a.ui.buttons.some(b=>b.id==='cup-retry'));
    assert.equal(h.reports.filter(([id,v])=>id==='cup_retry'&&v.step==='unlocked').length,1);
  });
}
test('a process restart keeps an unplayed toss but forfeits interrupted play exactly once',async t=>{
  const h=game(t);h.click('tournament');h.click('cup-draw');h.click('cup-skip');
  const toss=h.app.cupToss('tail');
  const next=game(t,h.storage);next.click('tournament');next.click('cup-play');
  assert.equal(next.app.match.opt.firstServer,toss.server);
  const copy=next.app.account.capture().profile.tournament;
  assert.equal(copy.run.inFlight,1);
  const reload=game(t,next.storage),again=game(t,reload.storage);
  const data=again.YY.Profile.d.tournament;
  assert.equal(data.records.rookie.played,1);assert.equal(data.run.loss.forfeit,true);
  assert.equal(again.creates(),0);again.click('tournament');assert.equal(again.creates(),1);
  again.click('cup-retry');again.click('dialog-submit');again.close(true);await tick();
  assert.equal(data.run.retryRound,1);assert.ok(!data.run.loss);
  const third=game(t,again.storage);third.click('tournament');third.click('cup-play');
  assert.equal(third.app.match.tournament.retry,true);
  const final=game(t,third.storage);
  assert.equal(final.YY.Profile.d.tournament.records.rookie.played,2);
  assert.ok(!final.YY.Tournament.canRetryRound(final.YY.Profile.d.tournament.run));
});
test('group play may accept a loss, but cannot reopen it once the next toss is recorded',t=>{
  const h=game(t);start(h,'groups');loss(h);h.click('result-menu');
  const data=h.YY.Profile.d.tournament, first=data.run.loss;
  assert.ok(h.YY.Tournament.canRetryRound(data.run));
  h.app.cupToss('head');assert.equal(h.YY.Tournament.retryRound(data,first),false);
  assert.equal(data.run.retryRound,undefined);
  h.click('cup-play');assert.equal(h.app.match.tournament.index,1);
});
test('an ordinary classic defeat reopens with a full ad only, never from sharing or a stale callback',async t=>{
  const h=game(t),m=start(h,'eight'),run=m.tournament.run;
  loss(h);checkLayout(h);
  const marks=h.YY.Profile.d.tournament.progress.marks;
  h.click('cup-share');h.events.Hide();h.events.Show({});
  assert.equal(h.cards[0].query,'from=cup&rally=6');assert.equal(run.retryRound,undefined);
  assert.equal(h.shows(),0);assert.equal(h.app.screen,'result');
  h.click('cup-reward-ad');h.click('result-menu');h.close(true);await tick();
  assert.equal(run.retryRound,undefined);
  const reload=game(t,h.storage);reload.click('tournament');reload.click('cup-retry');reload.click('dialog-submit');
  reload.close(true);await tick();reload.click('cup-play');
  assert.equal(reload.app.match.tournament.retry,true);
  assert.equal(reload.YY.Profile.d.tournament.progress.marks,marks);
  assert.equal(reload.app.match.tournament.name,m.tournament.name);
  assert.equal(reload.YY.Tournament.settle(reload.YY.Profile.d.tournament,m),false);
});
test('newcomers can play a three point warmup directly or from a shared challenge without losing tutorial progress',t=>{
  for(const shared of [false,true]){
    const h=game(t,new Map(),{firstVisit:true,wxOverrides:{getLaunchOptionsSync:()=>({query:shared?{from:'cup',rally:'8'}:{}})}});
    h.frames(2);checkLayout(h);
    h.click(shared?'dialog-submit':'guide-warmup');
    assert.equal(h.app.warmup,true);assert.equal(h.app.match.opt.target,3);
    assert.equal(h.app.rallyTarget,shared?8:null);
    assert.equal(h.creates(),0);assert.equal(h.shows(),0);assert.equal(h.app.guideState.required,true);
    assert.ok(h.reports.some(([id,v])=>id==='court_enter'&&v.mode==='warmup'));
    assert.equal(h.reports.some(([id])=>id==='rally_start'),shared);
    h.app.quit();assert.equal(h.app.screen,'courtGuide');
  }
});
test('reward video is not pulled for unrelated matches, and brave tournaments cannot reopen',t=>{
  const h=game(t);h.app.startQuick();h.app.quit();h.app.show('menu');
  assert.equal(h.creates(),0);start(h,'trial',true);assert.equal(h.creates(),1);
  h.app.quit();h.app.ui.draw();assert.ok(!h.app.ui.buttons.some(b=>b.id==='cup-retry'));
});
test('native slot logs one skip per small scorecard and does not obscure controls at 720px',t=>{
  for(const [width,height] of [[568,320],[667,375],[720,360],[844,390],[1024,768]]){
    const created=[];
    const h=game(t,new Map(),{width,height,wxOverrides:{createCustomAd(params){
      created.push(params);return {style:params.style,onLoad(){},destroy(){}};
    }}});
    h.app.startQuick();loss(h);h.frames(4);checkLayout(h);
    assert.equal(created.length,Number(width>=720));
    if(!created.length){assert.equal(h.app.adStats()['result-native']['no-space'],1);continue;}
    const ad=created[0].style;
    assert.ok(created[0].adIntervals>=30);
    for(const b of h.app.ui.buttons.map(b=>h.app.ui.screenRect(b)))
      assert.ok(b.x+b.w<=ad.left||b.x>=ad.left+375||b.y+b.h<=ad.top||b.y>=ad.top+132);
  }
});
test('a fallback share page or SDK load failure is never counted as a watched video',async t=>{
  let load,close,shows=0;
  const h=game(t,new Map(),{wxOverrides:{createRewardedVideoAd:()=>({
    onLoad(fn){load=fn;},onClose(fn){close=fn;},show(){shows++;return Promise.resolve();},
    load(){return Promise.reject({errCode:1004});},
  })}});
  const run=start(h,'eight').tournament.run;loss(h);
  load({useFallbackSharePage:true});h.click('cup-reward-ad');await tick();
  assert.equal(shows,0);assert.ok(h.YY.Tournament.canRetryRound(run));
  load({});h.click('cup-reward-ad');await tick();close({isEnded:true});await tick();
  assert.equal(shows,1);assert.equal(run.retryRound,1);
});
