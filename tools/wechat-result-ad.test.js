'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const flushAdCallbacks = () => new Promise(resolve => setImmediate(resolve));

function settle(app) {
  const match = app.match;
  match.winner = 0;
  match.phase = 'over';
  match.score = [7, 4];
  app.showResult(match);
  assert.equal(app.screen, 'result');
}

test('the native ad is created once and appears on returning from a finished match, with a three-minute interval', async t => {
  let loaded, destroyed = 0;
  const created = [], shown = [];
  const h = loadGame({ showAnnouncement: true, wxOverrides: {
    getDeviceInfo: () => ({ platform: 'ios' }),
    createInterstitialAd({ adUnitId }) {
      created.push(adUnitId);
      return {
        onLoad(fn) { loaded = fn; },
        show() { shown.push(h.app.screen); return Promise.resolve(); },
        destroy() { destroyed++; },
      };
    },
  } });
  const a = h.app;
  t.after(() => { a.destroy(); assert.equal(destroyed, 1); });
  assert.deepEqual(created, ['adunit-a549363decc069c2']);
  loaded();
  h.click('back');
  a.startQuick(); a.quit();
  a.startQuick(); settle(a); h.click('again'); settle(a);
  assert.deepEqual(shown, []);
  h.click('result-menu');
  assert.deepEqual(shown, ['ai']);
  assert.equal(h.YY.Profile.d.battles.total, 2);
  await flushAdCallbacks();
  loaded();
  a.startQuick(); settle(a); h.click('back');
  assert.equal(shown.length, 1);
  h.advance(180000);
  a.startQuick(); settle(a); h.click('result-menu');
  assert.deepEqual(shown, ['ai', 'ai']);
  assert.equal(created.length, 1);
});

test('Developer Tools skip native interstitials at startup and after a match', t => {
  const simulatorPlatforms = [
    { getDeviceInfo: () => ({ platform: 'devtools' }) },
    { getSystemInfoSync: () => ({ platform: 'devtools' }) },
  ];
  for (const platform of simulatorPlatforms) {
    let created = 0;
    const h = loadGame({ wxOverrides: {
      ...platform,
      createInterstitialAd() { created++; },
    } });
    t.after(() => h.app.destroy());
    h.app.startQuick();
    settle(h.app);
    h.click('result-menu');
    assert.equal(h.app.screen, 'ai');
    assert.equal(created, 0);
  }
});

test('a late load never interrupts the next match and a rejected show preserves the result and return route', async t => {
  let finishLoad, attempts = 0;
  const h = loadGame({ wxOverrides: { createInterstitialAd: () => ({
    onLoad() {},
    load: () => new Promise(resolve => { finishLoad = resolve; }),
    show() { attempts++; return Promise.reject({ errCode: 1004, errMsg: 'no fill' }); },
  }) } });
  const a = h.app;
  t.after(() => a.destroy());
  a.startQuick(); settle(a); h.click('result-menu');
  a.startQuick(); finishLoad(); await flushAdCallbacks();
  assert.equal(attempts, 0); assert.equal(a.screen, null);
  settle(a); h.click('result-menu'); await flushAdCallbacks();
  assert.equal(attempts, 1); assert.equal(a.screen, 'ai');
  assert.equal(h.YY.Profile.d.battles.total, 2);
});

function cupAdGame(t, {ad = {}, devtools = false, width = 844, storage} = {}) {
  const calls = [];
  let close, error;
  const game = loadGame({ width, height:width === 568 ? 320 : 390, safe:true, storage, wxOverrides:{
    getDeviceInfo: () => ({ platform:devtools ? 'devtools' : 'ios' }),
    createInterstitialAd: () => ({
      show() { calls.push('interstitial'); return Promise.resolve(); },
    }),
    createRewardedVideoAd({adUnitId}) {
      calls.push(adUnitId);
      return {
        show() { calls.push('show'); return ad.show?.() ?? Promise.resolve(); },
        load() { calls.push('load'); return ad.load?.() ?? Promise.resolve(); },
        onClose(fn) { close = fn; },
        onError(fn) { error = fn; },
        offClose(fn) { assert.equal(fn, close); calls.push('offClose'); },
        offError(fn) { assert.equal(fn, error); calls.push('offError'); },
        destroy() { calls.push('destroy'); },
      };
    },
  } });
  t.after(() => {
    game.app.destroy();
    if (!devtools) assert.deepEqual(calls.slice(-3), ['offClose','offError','destroy']);
  });
  return {game, calls, close:result => close(result), fail:errorCode => error(errorCode)};
}

function finishCup(game, {format = 'trial', medal = false, win = true} = {}) {
  const {app, click} = game;
  click('tournament');
  if (format !== 'trial') click('cup-format-' + format);
  if (medal) click('cup-medal');
  click('cup-draw');
  click('cup-skip');
  app.cupToss('head');
  click('cup-play');
  return settleCupMatch(game, {win});
}

function settleCupMatch(game, {win = true, star = false} = {}) {
  const {app, YY:Y} = game;
  const match = app.match, target = match.opt.target;
  match.winner = win ? 0 : 1;
  match.phase = 'over';
  match.score = win ? [target, 4] : [4, target];
  if (star) {
    const plan = Y.Tournament.plans[match.tournament.plan];
    if (plan.metric === 'longest') match.longest = plan.target;
    else match.stats[0][plan.metric] = plan.target;
  }
  app.showResult(match);
  assert.equal(app.screen, 'result');
  app.ui.draw();
  if (Y.CupTrial.gate(match.tournament.run, match.tournament.index + 1)) game.frames(1, 1200);
  return match;
}

test('trial results offer a voluntary video and save 5 marks once after a confirmed full watch', async t => {
  const {game:h, calls, close} = cupAdGame(t, {width:568});
  const {app, YY:Y} = h, id = 'cup-reward-ad';
  assert.deepEqual(calls, ['adunit-348e2feb3a0d0513']);
  const match = finishCup(h), data = Y.Profile.d.tournament, marks = data.progress.marks;
  const record = JSON.stringify(data.records), hand = JSON.stringify(Y.CupTrial.hand(data.run));
  close({isEnded:true});
  assert.equal(data.progress.marks, marks);
  assert.equal(app.ui.buttons.find(b=>b.id===id).label, '看完广告领 5 羽印');
  const buttons = ['result-menu','again',id].map(key => app.ui.buttons.find(b=>b.id===key));
  assert.ok(buttons.every((b,i)=>b.x>=0 && b.x+b.w<=app.ui.W && (!i || buttons[i-1].x+buttons[i-1].w<=b.x)));
  const press = buttons[2].onClick;
  h.click(id);
  press();
  await flushAdCallbacks();
  assert.equal(calls.filter(c=>c==='show').length, 1);
  assert.equal(data.progress.marks, marks);
  close({isEnded:false});
  await flushAdCallbacks();
  assert.equal(data.progress.marks, marks);
  assert.match(app.ui.feedback.text, /看完视频/);
  h.click(id);
  close();
  await flushAdCallbacks();
  assert.equal(data.progress.marks, marks);
  h.click(id);
  h.events.Hide();
  close({isEnded:true});
  close({isEnded:true});
  await flushAdCallbacks();
  h.events.Show({});
  app.ui.draw();
  assert.equal(data.progress.marks, marks+5);
  assert.equal(app.ui.buttons.find(b=>b.id===id).label, '已领取 5 羽印');
  assert.equal(app.ui.buttons.find(b=>b.id===id).disabled, true);
  press();
  app.recordAIResult(match);
  assert.equal(data.progress.marks, marks+5);
  assert.equal(calls.filter(c=>c==='show').length, 3);
  assert.equal(JSON.stringify(data.records), record);
  assert.equal(JSON.stringify(Y.CupTrial.hand(data.run)), hand);
  assert.equal(app.account.capture().profile.tournament.progress.marks, marks+5);
  h.click('result-menu');
  assert.equal(app.screen, 'tournament');
  assert.ok(!calls.includes('interstitial'));
  const loaded = loadGame({storage:h.storage});
  t.after(()=>loaded.app.destroy());
  assert.equal(loaded.YY.Profile.d.tournament.progress.marks, marks+5);
});

test('a rejected video is loaded and retried once, then the same reward can be requested again', async t => {
  let mode = 'unavailable', attempts = 0;
  const {game:h, calls, close, fail} = cupAdGame(t,{ad:{
    show() {
      attempts++;
      if (mode==='unavailable' || attempts===3) return Promise.reject({errCode:1004, errMsg:'no fill'});
      return Promise.resolve();
    },
  }});
  finishCup(h, {win:false});
  const data = h.YY.Profile.d.tournament, marks = data.progress.marks;
  h.click('cup-reward-ad');
  await flushAdCallbacks();
  assert.deepEqual(calls.slice(1), ['show','load','show']);
  assert.match(h.app.ui.feedback.text, /广告暂时无法播放/);
  assert.equal(data.progress.marks, marks);
  mode = 'available';
  h.click('cup-reward-ad');
  await flushAdCallbacks();
  assert.deepEqual(calls.slice(4), ['show','load','show']);
  fail({errMsg:'playback interrupted'});
  await flushAdCallbacks();
  assert.equal(data.progress.marks, marks);
  assert.equal(data.run.retryRound, undefined);
  assert.equal(h.app.screen, 'result');
  h.click('cup-reward-ad');
  close({isEnded:true});
  await flushAdCallbacks();
  assert.equal(data.progress.marks, marks+5);
  assert.equal(data.run.retryRound, 1);
  assert.equal(h.app.screen, 'tournament');
});

test('a full video reopens the lost fork once, and a saved retry plays the same fixture from zero', async t => {
  const {game:h, close, calls} = cupAdGame(t, {width:568});
  const {app:a, YY:Y, click} = h, {Tournament:T, CupTrial:R} = Y;
  finishCup(h);
  click('result-menu');
  const data = Y.Profile.d.tournament, run = data.run;
  while (R.pending(run)) {
    click('cup-reward-0');
    click('cup-take');
  }
  click('cup-lane-elite');
  a.cupToss('head');
  const toss = JSON.stringify(T.tossOf(run, 1)), build = JSON.stringify(run.build);
  const {b:opponent, venue} = T.view(run).current.mine;
  const stars = run.stars;
  click('cup-play');
  const lost = settleCupMatch(h, {win:false, star:true});
  const marks = data.progress.marks, records = JSON.stringify(data.records);
  assert.equal(a.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看广告重试本关');
  assert.equal(run.stars, stars+1);
  assert.equal(T.view(run).rank, -1);
  click('cup-reward-ad');
  close({isEnded:false});
  await flushAdCallbacks();
  assert.equal(run.retryRound, undefined);
  assert.equal(run.results.length, 2);
  assert.equal(data.progress.marks, marks);
  assert.match(a.ui.feedback.text, /看完视频后可重试/);
  click('cup-reward-ad');
  h.events.Hide();
  close({isEnded:true});
  close({isEnded:true});
  await flushAdCallbacks();
  h.events.Show({});
  a.ui.draw();
  assert.equal(a.screen, 'tournament');
  assert.equal(a.ui.buttons.find(b=>b.id==='cup-play').label, '开始重试');
  assert.equal(data.progress.marks, marks+5);
  assert.equal(JSON.stringify(data.records), records);
  assert.equal(Y.Profile.d.battles.total, 2);
  assert.equal(run.results.length, 1);
  assert.equal(run.retryRound, 2);
  assert.equal(run.stars, stars);
  assert.equal(run.starPlans.length, 1);
  assert.equal(JSON.stringify(run.build), build);
  assert.equal(T.activePlan(run).id, lost.tournament.plan);
  assert.equal(T.settle(data, lost), false);
  assert.ok(!calls.includes('interstitial'));

  const {game:again} = cupAdGame(t, {storage:h.storage});
  again.click('tournament');
  const saved = again.YY.Profile.d.tournament, loaded = saved.run;
  assert.equal(loaded.retryRound, 2);
  assert.equal(JSON.stringify(loaded), JSON.stringify(a.account.capture().profile.tournament.run));
  assert.equal(JSON.stringify(again.YY.Tournament.tossOf(loaded, 1)), toss);
  assert.equal(again.YY.Tournament.view(loaded).current.mine.b, opponent);
  assert.equal(again.YY.Tournament.view(loaded).current.mine.venue, venue);
  again.click('cup-play');
  assert.deepEqual(Array.from(again.app.match.score), [0,0]);
  assert.equal(again.app.match.opt.firstServer, lost.opt.firstServer);
  const won = settleCupMatch(again);
  assert.equal(won.tournament.retry, true);
  assert.equal(saved.records.rookie.played, 3);
  assert.equal(saved.records.rookie.wins, 2);
  assert.equal(loaded.results.length, 2);
  assert.equal(loaded.stars, stars);
  assert.equal(again.YY.CupTrial.rewardType(loaded), 'normal');
  assert.equal(again.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 5 羽印');
});

test('a second defeat ends the trial and a brave defeat only offers the usual marks', async t => {
  const {game:h, close} = cupAdGame(t);
  finishCup(h, {win:false});
  h.click('cup-reward-ad');
  close({isEnded:true});
  await flushAdCallbacks();
  h.click('cup-play');
  settleCupMatch(h, {win:false});
  const data = h.YY.Profile.d.tournament;
  assert.equal(data.run.retryRound, 1);
  assert.equal(h.YY.Tournament.view(data.run).rank, -1);
  assert.equal(h.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 5 羽印');
  h.click('cup-reward-ad');
  close({isEnded:true});
  await flushAdCallbacks();
  assert.equal(h.app.screen, 'result');
  assert.equal(h.YY.Tournament.view(data.run).rank, -1);
  assert.equal(data.records.rookie.played, 2);
  h.click('result-menu');
  h.click('cup-new');
  h.click('cup-draw'); h.click('cup-skip');
  assert.equal(h.YY.Profile.d.tournament.run.retryRound, undefined);

  const {game:brave, close:closeBrave} = cupAdGame(t);
  const lost = finishCup(brave, {medal:true, win:false});
  assert.equal(brave.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 5 羽印');
  brave.click('cup-reward-ad');
  closeBrave({isEnded:true});
  await flushAdCallbacks();
  assert.equal(brave.app.screen, 'result');
  assert.equal(lost.tournament.run.retryRound, undefined);
  assert.equal(brave.YY.Tournament.view(lost.tournament.run).rank, -1);
});

test('leaving a result during the fallback load keeps the next screen free of the video', async t => {
  let finishLoad;
  const {game:h, calls, close} = cupAdGame(t,{ad:{
    show: () => Promise.reject({errMsg:'not loaded'}),
    load: () => new Promise(resolve=>{finishLoad=resolve;}),
  }});
  finishCup(h, {win:false});
  const data = h.YY.Profile.d.tournament, marks = data.progress.marks;
  h.click('cup-reward-ad');
  await flushAdCallbacks();
  close({isEnded:true}); // A close outside playback is not a claim.
  h.click('result-menu');
  finishLoad();
  await flushAdCallbacks();
  assert.equal(h.app.screen, 'tournament');
  assert.deepEqual(calls.slice(1), ['show','load']);
  assert.equal(data.progress.marks, marks);
  assert.equal(data.run.retryRound, undefined);
});

test('optional playback can be skipped, and the rewarded slot is scoped to native trial results', async t => {
  const {game:h, calls} = cupAdGame(t);
  finishCup(h);
  h.click('again');
  assert.equal(h.app.screen, 'cupBoard');
  assert.deepEqual(calls, ['adunit-348e2feb3a0d0513']);

  const {game:classic} = cupAdGame(t);
  finishCup(classic, {format:'eight'});
  assert.ok(!classic.app.ui.buttons.some(b=>b.id==='cup-reward-ad'));
  const {game:simulator, calls:simulatorCalls} = cupAdGame(t,{devtools:true});
  finishCup(simulator);
  assert.ok(!simulator.app.ui.buttons.some(b=>b.id==='cup-reward-ad'));
  assert.deepEqual(simulatorCalls, []);
});

test('a late completed callback cannot credit a different account progress', async t => {
  const {game:h, close} = cupAdGame(t);
  finishCup(h, {win:false});
  const {YY:Y} = h, data = Y.Profile.d.tournament, marks = data.progress.marks;
  h.click('cup-reward-ad');
  Y.Profile.load(Y.CloudSave.clean(null).profile);
  close({isEnded:true});
  await flushAdCallbacks();
  assert.equal(Y.Profile.d.tournament.progress.marks, 0);
  assert.equal(data.progress.marks, marks);
  assert.equal(data.run.retryRound, undefined);
});
