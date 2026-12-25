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

test('the native ad is created once and appears on returning from a finished match, with a 90-second interval', async t => {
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
  h.advance(31000);
  h.click('result-menu');
  assert.deepEqual(shown, ['ai']);
  assert.equal(h.YY.Profile.d.battles.total, 2);
  await flushAdCallbacks();
  loaded();
  a.startQuick(); settle(a); h.click('back');
  assert.equal(shown.length, 1);
  h.advance(90000);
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
  h.advance(31000); settle(a); h.click('result-menu'); await flushAdCallbacks();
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

test('trial results offer a voluntary video and save 50 marks once after a confirmed full watch', async t => {
  const {game:h, calls, close} = cupAdGame(t, {width:568});
  const {app, YY:Y} = h, id = 'cup-reward-ad';
  assert.deepEqual(calls, [], 'opening the lobby must not pull a reward video');
  const match = finishCup(h), data = Y.Profile.d.tournament, marks = data.progress.marks;
  assert.deepEqual(calls, ['adunit-348e2feb3a0d0513']);
  const record = JSON.stringify(data.records), hand = JSON.stringify(Y.CupTrial.hand(data.run));
  close({isEnded:true});
  assert.equal(data.progress.marks, marks);
  assert.equal(app.ui.buttons.find(b=>b.id===id).label, '看完广告领 50 羽印');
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
  assert.equal(data.progress.marks, marks+50);
  assert.equal(app.ui.buttons.find(b=>b.id===id).label, '已领取 50 羽印');
  assert.equal(app.ui.buttons.find(b=>b.id===id).disabled, true);
  press();
  app.recordAIResult(match);
  assert.equal(data.progress.marks, marks+50);
  assert.equal(calls.filter(c=>c==='show').length, 3);
  assert.equal(JSON.stringify(data.records), record);
  assert.equal(JSON.stringify(Y.CupTrial.hand(data.run)), hand);
  assert.equal(app.account.capture().profile.tournament.progress.marks, marks+50);
  h.click('result-menu');
  assert.equal(app.screen, 'tournament');
  assert.ok(!calls.includes('interstitial'));
  const loaded = loadGame({storage:h.storage});
  t.after(()=>loaded.app.destroy());
  assert.equal(loaded.YY.Profile.d.tournament.progress.marks, marks+50);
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
  assert.equal(data.progress.marks, marks+50);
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
  assert.equal(a.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看广告重试 +50羽印');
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
  assert.equal(data.progress.marks, marks+50);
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
  assert.equal(again.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 50 羽印');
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
  assert.equal(h.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 50 羽印');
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
  assert.equal(brave.app.ui.buttons.find(b=>b.id==='cup-reward-ad').label, '看完广告领 50 羽印');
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

test('optional playback can be skipped, and classic wins do not offer the trial marks bonus', async t => {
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

test('entering an eligible result preloads once, including when load fails before the exit tap', async t => {
  let loads = 0, shows = 0, rejectLoad, resolveLoad, notifyLoad;
  const h = loadGame({wxOverrides:{createInterstitialAd: () => ({
    onLoad(fn) { notifyLoad = fn; },
    load() { loads++; return new Promise((resolve, reject) => { resolveLoad = resolve; rejectLoad = reject; }); },
    show() { shows++; return Promise.resolve(); },
  })}});
  const a = h.app;
  t.after(() => a.destroy());
  a.startQuick(); a.academyMatch = true; settle(a); h.click('result-menu');
  assert.equal(loads, 0);
  a.startQuick(); settle(a);
  assert.equal(loads, 1);
  rejectLoad({errCode:1004, errMsg:'no fill'});
  await flushAdCallbacks();
  h.click('result-menu');
  assert.equal(loads, 1);
  a.startQuick(); settle(a);
  assert.equal(loads, 2);
  h.advance(31000);
  notifyLoad(); // The SDK event can precede the settlement of load().
  h.click('result-menu');
  resolveLoad();
  await flushAdCallbacks();
  assert.equal(shows, 1);
  h.advance(180001);
  a.startQuick(); settle(a); h.click('result-menu');
  assert.equal(loads, 3);
  assert.equal(shows, 1, 'a consumed creative cannot become ready twice');
});

test('trial reward offers suppress interstitial preloading and a classic bracket shortcut skips display', t => {
  const {game:trial} = cupAdGame(t);
  let preloads = 0;
  trial.app.P.resultAd.preload = () => { preloads++; };
  finishCup(trial, {win:false});
  assert.equal(preloads, 0);
  const {game:classic, calls} = cupAdGame(t);
  classic.app.P.resultAd.preload = () => { preloads++; };
  finishCup(classic, {format:'eight'});
  assert.equal(preloads, 1);
  classic.click('again');
  assert.equal(classic.app.screen, 'cupBoard');
  assert.ok(!calls.includes('interstitial'));
});

test('a video error before show resolves releases the button and a completion after leaving gives no marks', async t => {
  let confirmShow;
  const {game:h, fail, close} = cupAdGame(t, {ad:{
    show: () => new Promise(resolve => { confirmShow = resolve; }),
  }});
  finishCup(h);
  const data = h.YY.Profile.d.tournament, marks = data.progress.marks;
  h.click('cup-reward-ad');
  fail({errCode:1004,errMsg:'no fill'});
  confirmShow(); await flushAdCallbacks();
  assert.equal(h.app.cupVideoReward().busy, false);
  assert.match(h.app.ui.feedback.text, /广告暂时无法播放/);
  h.click('cup-reward-ad');
  h.click('result-menu');
  confirmShow(); close({isEnded:true});
  await flushAdCallbacks();
  assert.equal(data.progress.marks, marks);
});

function nativeResultGame(t, options = {}) {
  const views = [];
  const h = loadGame({width:1024, height:768, safe:true, ...options, wxOverrides:{
    createCustomAd({adUnitId, style}) {
      assert.equal(adUnitId, 'adunit-c971efc86ac3bf1a');
      const view = {
        style, shows:0, hides:0, destroys:0,
        onLoad(fn) { this.load = fn; }, onClose(fn) { this.close = fn; },
        onResize(fn) { this.resize = fn; }, onError(fn) { this.error = fn; },
        show() { this.shows++; return new Promise(resolve => { this.shown = resolve; }); },
        hide() { this.hides++; return Promise.resolve(); },
        destroy() { this.destroys++; },
      };
      views.push(view);
      return view;
    },
    ...options.wxOverrides,
  }});
  t.after(() => h.app.destroy());
  return {h, a:h.app, views};
}

test('native ad uses spare space without shifting the scorecard, and clears for dialogs, background and rematches', async t => {
  const {h, a, views} = nativeResultGame(t);
  const drawCard = t.mock.method(a.ui, 'resultCard'), drawText = t.mock.method(a.ui, 'text');
  function layout() {
    drawCard.mock.resetCalls();
    drawText.mock.resetCalls();
    a.ui.draw();
    return {
      card: drawCard.mock.calls[0].result,
      scores: drawText.mock.calls.map(call => call.arguments).filter(args => args[3] === 52),
      buttons: a.ui.buttons.map(({id, x, y, w, h}) => ({id, x, y, w, h})),
    };
  }
  assert.equal(views.length, 0);
  a.startQuick(); settle(a);
  const ad = a.P.resultNativeAd;
  a.P.resultNativeAd = null;
  const original = layout();
  a.P.resultNativeAd = ad;
  assert.deepEqual(layout(), original);
  const [view] = views;
  view.load(); view.shown(); await flushAdCallbacks();
  assert.deepEqual(layout(), original);
  const {left, top, width} = view.style, bottom = top + Math.ceil(width * 7 / 20);
  assert.ok(left >= a.ui.v.left && left + width <= a.ui.v.W - a.ui.v.right);
  assert.ok(top >= a.ui.originY + 284 * a.ui.scale);
  assert.ok(bottom <= a.ui.originY + (a.ui.H - 92) * a.ui.scale);
  for (const button of a.ui.buttons) {
    const b = a.ui.screenRect(button);
    assert.ok(b.x + b.w <= left || b.x >= left + width || b.y + b.h <= top || b.y >= bottom, button.id);
  }
  a.ui.openDialog({title:'测试'}); assert.equal(view.hides, 1);
  await flushAdCallbacks(); a.ui.draw(); assert.equal(view.shows, 1);
  a.ui.closeDialog(); a.ui.draw(); view.shown(); await flushAdCallbacks();
  h.events.Hide(); assert.equal(view.hides, 2);
  a.ui.draw(); assert.equal(view.shows, 2);
  await flushAdCallbacks(); h.events.Show({}); a.ui.draw();
  view.shown(); await flushAdCallbacks();
  h.click('again'); assert.equal(view.hides, 3);
  await flushAdCallbacks(); settle(a); a.ui.draw();
  assert.equal(views.length, 1);
  assert.equal(view.shows, 4);
  // A pending show is discarded on navigation, even if the SDK resolves it late.
  h.click('result-menu'); view.shown(); view.load();
  await flushAdCallbacks();
  assert.equal(view.destroys, 1);
  assert.equal(view.shows, 4);
  assert.equal(a.screen, 'ai');
});

test('native no-fill, oversized creatives and a user close restore the result without per-frame retries', async t => {
  const {h, a, views} = nativeResultGame(t);
  for (const action of ['no-fill','oversized','close']) {
    a.startQuick(); settle(a); a.ui.draw();
    const count = views.length, view = views.at(-1);
    if (action === 'no-fill') view.error({errCode:1004,errMsg:'no fill'});
    if (action === 'oversized') view.resize({width:375,height:400});
    if (action === 'close') { view.load(); view.shown(); await flushAdCallbacks(); view.close(); }
    a.ui.draw(); a.ui.draw(); view.load();
    assert.equal(views.length, count);
    assert.equal(view.destroys, 1);
    assert.equal(view.shows, action === 'close' ? 1 : 0);
    h.click('result-menu'); assert.equal(a.screen, 'ai');
  }
});

test('small windows, portrait hints, academy, tournament and DevTools results keep the native view hidden', t => {
  for (const options of [{width:568,height:320},{width:390,height:844},
    {wxOverrides:{getDeviceInfo:() => ({platform:'devtools'})}}]) {
    const {a, views} = nativeResultGame(t, options);
    a.startQuick(); settle(a); a.ui.draw();
    assert.equal(views.length, 0);
  }
  const {h, a, views} = nativeResultGame(t);
  a.startQuick(); a.academyMatch = true; settle(a); a.ui.draw();
  assert.equal(views.length, 0);
  h.click('result-menu'); a.show('menu'); finishCup(h);
  assert.equal(views.length, 0);
  a.startQuick(); settle(a);
  a.result.challenge = null;
  a.result.note = '这些对局提示占满宽屏结算页下方的空间。'.repeat(40);
  a.ui.draw();
  assert.equal(views.length, 0);
});

test('a late native load after exit cannot show over a new match', t => {
  const {h, a, views} = nativeResultGame(t);
  a.startQuick(); settle(a); a.ui.draw(); h.click('again');
  views[0].load();
  assert.equal(a.screen, null);
  assert.equal(views[0].shows, 0);
});

test('rotating a visible result into portrait immediately hides the old native view', async t => {
  const {h, a, views} = nativeResultGame(t);
  a.startQuick(); settle(a); a.ui.draw();
  const [view] = views;
  view.load(); view.shown(); await flushAdCallbacks();
  h.resize(390,844);
  assert.equal(a.ui.isPortrait, true);
  assert.equal(view.hides, 1);
  a.ui.draw(); assert.equal(view.shows, 1);
  await flushAdCallbacks();
  h.resize(1024,768); a.ui.draw();
  assert.equal(view.shows, 2);
});

test('event-only interstitials wait for SDK readiness and record background, cooldown and SDK failures', async t => {
  const createAd = require('../minigame/src/result-ad');
  const events = [];
  for (const level of ['info','warn']) t.mock.method(console, level, (_, event) => events.push(event));
  let loaded, clock = 0, hidden = false, shows = 0, loads = 0;
  const ad = createAd({now:() => clock, hidden:() => hidden, wx:{createInterstitialAd:() => ({
    onLoad(fn) { loaded = fn; }, load() { loads++; },
    show() { if (++shows === 2) throw {errCode:1004, errMsg:'no fill'}; },
  })}}, 'unit');
  t.after(() => ad.destroy());
  const result = {};
  clock=31000;
  await ad.preload(result); await ad.show(result);
  assert.equal(loads, 1); assert.equal(shows, 0);
  loaded(); hidden = true; await ad.show(result);
  hidden = false; await ad.show(result);
  loaded(); await ad.show({});
  clock = 180000; await ad.show({});
  assert.deepEqual(events.map(e => e.reason), ['load-request','not-ready-load','loaded','hidden','show-request','shown','loaded','in-interval','show-request','show-failed']);
  assert.ok(events.every(e => Number.isFinite(e.timestamp)));
  assert.equal(events.at(-1).errCode, 1004);
  assert.equal(events.at(-1).errMsg, 'no fill');
});

test('landscape phone places the creative beside the stats and restores the full card on no-fill', t => {
  for(const [width,height] of [[844,390],[740,320],[896,414]]) {
    const {a,views} = nativeResultGame(t,{width,height});
    a.startQuick(); settle(a); a.ui.draw();
    const view=views[0], {left,top} = view.style;
    assert.ok(left>=a.ui.v.left && left+375<=width-a.ui.v.right);
    for(const b of a.ui.buttons.map(x=>a.ui.screenRect(x)))
      assert.ok(b.x+b.w<=left || b.x>=left+375 || b.y+b.h<=top || b.y>=top+132);
    const draw=t.mock.method(a.ui,'resultCard');
    view.error({errCode:1004}); a.ui.draw();
    assert.equal(draw.mock.calls.length,1);
    assert.equal(views.length,1);
    assert.ok(a.adStats()['result-native'].noFill>=1);
  }
});

test('rematch break uses ready inventory once, never over play or alongside a native view',async t=>{
  let close,shows=0;
  const {a,h,views}=nativeResultGame(t,{width:844,height:390,wxOverrides:{
    createInterstitialAd:()=>({onClose(fn){close=fn;},show(){assert.equal(a.screen,'result');shows++;return Promise.resolve();}})
  }});
  a.startQuick(); settle(a);h.click('again');
  assert.equal(shows,0);h.advance(31000);settle(a);a.ui.draw();
  assert.equal(shows,1);assert.equal(a.result.breakAd,true);assert.equal(views.length,1);
  assert.equal(views[0].shows,0);
  await flushAdCallbacks(); close(); h.click('again'); settle(a);
  assert.equal(shows,1);h.advance(91000);h.click('again');settle(a);assert.equal(shows,2);
  await flushAdCallbacks();close();h.advance(91000);h.click('result-menu');assert.equal(shows,2);
});
