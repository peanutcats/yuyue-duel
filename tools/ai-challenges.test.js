'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { loadGame } = require('./wechat-test-harness');

function loadCore(raw) {
  let saved = raw;
  const context = vm.createContext({ GameGlobal: { YY: { platform: {
    getStorage: () => saved == null ? null : JSON.stringify(saved),
    setStorage: (key, value) => { saved = JSON.parse(value); },
  } } } });
  for (const name of ['core', 'achievements', 'roster', 'match', 'ai']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8'), context, { filename: name });
  return { YY: context.GameGlobal.YY, saved: () => saved };
}
function finish(YY, char, level, winner = 0) {
  const m = new YY.Match();
  YY.AIChallenge.begin(m, char, level);
  m.phase = 'over'; m.winner = winner; m.score = winner ? [3, 7] : [7, 3];
  return { m, result: YY.AIChallenge.finish(m, 'ai') };
}

test('only a registered, finished AI match counts; losses, abandoned games and repeated settlement do not award extra wins', () => {
  const { YY } = loadCore(), c = YY.AIChallenge, m = new YY.Match();
  c.begin(m, 'ranran', 'nightmare');
  assert.equal(c.finish(m, 'ai'), null);
  m.phase = 'over'; m.winner = 0; m.score = [1, 0];
  assert.equal(c.finish(m, 'ai'), null, 'unfinished score');
  m.score = [7, 3];
  for (const mode of ['practice', 'story', 'local', 'online', 'attract']) assert.equal(c.finish(m, mode), null, mode);
  assert.equal(c.finish(new YY.Match(), 'ai'), null, 'unregistered game');
  const result = c.finish(m, 'ai');
  assert.equal(result.wins, 1); assert.equal(result.rewards[0].id, 'first-win');
  assert.equal(c.finish(m, 'ai'), result); assert.equal(c.wins('nightmare', 'ranran'), 1);
  assert.equal(c.wins('hard', 'ranran'), 0, 'difficulties count independently');
  const loss = finish(YY, 'ranran', 'nightmare', 1);
  assert.equal(loss.result.won, false); assert.equal(c.wins('nightmare', 'ranran'), 1);
  assert.equal(loss.result.rewards.length, 0);
  const practice = new YY.Match({ practice: true }); c.begin(practice, 'ranran', 'easy'); practice.phase = 'over'; practice.winner = 0; practice.score = [7, 0];
  assert.equal(c.finish(practice, 'ai'), null);
  const lastPoint = new YY.Match(); c.begin(lastPoint, 'xiaohong', 'normal');
  lastPoint.score = [6, 3]; lastPoint.shuttle.lastHitter = 0; lastPoint.scorePoint(3);
  assert.equal(lastPoint.phase, 'point'); assert.equal(lastPoint.winner, 0);
  assert.equal(c.finish(lastPoint, 'ai').wins, 1, 'save on the deciding point, before the end animation');
  const deuce = new YY.Match(); c.begin(deuce, 'ruibao', 'hard'); deuce.phase = 'over'; deuce.winner = 0; deuce.score = [7, 6];
  assert.equal(c.finish(deuce, 'ai'), null, 'needs a two point lead');
  deuce.score = [11, 10]; assert.equal(c.finish(deuce, 'ai').wins, 1, 'the cap allows a one point lead');
});

test('every role must meet the exact threshold at the exact difficulty; nightmare crowns unlock once at 1, 3 and 10 each', () => {
  const { YY } = loadCore(), c = YY.AIChallenge;
  const last = YY.CHARS[YY.CHARS.length - 1];
  for (const need of [1, 3, 10]) {
    const id = 'nightmare-' + need, prior = need === 1 ? 0 : need === 3 ? 1 : 3;
    for (const char of YY.CHARS.slice(0, -1)) for (let n = prior; n < need; n++) finish(YY, char.id, 'nightmare');
    assert.equal(c.has(id), false, 'one role still missing');
    for (let n = prior; n < need - 1; n++) finish(YY, last.id, 'nightmare');
    const r = finish(YY, last.id, 'nightmare').result;
    assert.ok(r.rewards.some(t => t.id === id)); assert.equal(c.has(id), true); assert.equal(c.equipped().id, id);
    assert.equal(c.progress(c.title(id)).cleared, YY.CHARS.length);
    assert.equal(c.progress(c.title(id)).current, YY.CHARS.length * need);
    assert.equal(c.has('hard-' + need), false);
  }
  assert.equal(c.equipped().name, '永夜主宰');
  assert.equal(finish(YY, last.id, 'nightmare').result.rewards.length, 0);
  for (const level of ['easy', 'normal', 'hard']) for (const char of YY.CHARS) finish(YY, char.id, level);
  for (const level of ['easy', 'normal', 'hard']) assert.equal(c.has(level + '-1'), true);
  assert.equal(c.equipped().id, 'nightmare-10', 'lower rewards do not replace a higher equipped title');
});

test('legacy saves keep existing gear and story progress; wins, earned timestamps and title selection survive reload and story reset', () => {
  const old = { v: 5, chars: ['lingfeng', 'canglan'], stages: { '0-1': 2 }, kits: {}, loadouts: { lingfeng: { racket: 'r_heavy', shoe: 'sh_stable', tension: 26 } }, sel: { char: 'lingfeng' } };
  const h = loadCore(old), { YY } = h, c = YY.AIChallenge;
  assert.equal(YY.Profile.stars('0-1'), 2); assert.equal(YY.Profile.gear('lingfeng').racket, 'r_heavy');
  assert.equal(c.total(), 0);
  finish(YY, 'ranran', 'hard');
  const stamp = c.data.unlocked['first-win'];
  assert.equal(c.equip('nightmare-1'), false, 'locked title');
  assert.equal(c.equip('first-win'), true);
  const reload = loadCore(h.saved()).YY;
  assert.equal(reload.AIChallenge.wins('hard', 'ranran'), 1);
  assert.equal(reload.AIChallenge.equipped().id, 'first-win');
  assert.equal(reload.AIChallenge.data.unlocked['first-win'], stamp);
  reload.Profile.resetStory(); assert.equal(reload.AIChallenge.wins('hard', 'ranran'), 1);
  reload.AIChallenge.equip(null); reload.Profile.save();
  const d = JSON.parse(JSON.stringify(reload.Profile.d));
  assert.equal(loadCore(d).YY.AIChallenge.equipped(), null, 'taking off a title persists');
});

test('corrupt counters and unknown IDs are discarded; valid saved progress recovers rewards without crashing', () => {
  const { YY } = loadCore({ aiChallenges: { wins: { easy: { ranran: -1, xiaohong: 1.5, ruibao: '3', unknown: 5 }, nightmare: { ranran: 1e12 } }, unlocked: { bad: 9, 'nightmare-1': 'bad' }, equipped: { toString: null } } });
  const c = YY.AIChallenge;
  assert.equal(c.wins('easy', 'ranran'), 0); assert.equal(c.wins('easy', 'xiaohong'), 0); assert.equal(c.wins('easy', 'ruibao'), 0);
  assert.equal(c.wins('nightmare', 'ranran'), 999999); assert.equal(c.has('nightmare-1'), false);
  assert.equal(c.equipped().id, 'first-win');
  const raw = c.empty(); for (const char of YY.CHARS) raw.wins.nightmare[char.id] = 1;
  const repaired = loadCore({ aiChallenges: raw }).YY.AIChallenge;
  assert.equal(repaired.has('nightmare-1'), true); assert.equal(repaired.equipped().id, 'nightmare-1');
});

test('real app records the actual random opponent and launch difficulty before results, and settlement remains idempotent', () => {
  const storage = new Map(), h = loadGame({ storage }), { app, YY } = h, c = YY.AIChallenge;
  YY.Profile.choose('char', 'lingfeng');
  app.startAI('nightmare', { opp: 'random' });
  const m = app.match, opponent = YY.CHARS.find(char => YY.lookOf(char.id).name === m.looks[1].name).id;
  app.level = 'easy'; app.aiSetup = { opp: 'ranran' };
  m.phase = 'over'; m.winner = 0; m.score = [7, 4];
  app.handleEvent({ type: 'over', winner: 0 }, m);
  assert.equal(c.wins('nightmare', opponent), 1, 'persisted before the delayed results screen');
  app.showResult(m); assert.equal(app.result.challenge.level, 'nightmare');
  app.resultShown = false; app.showResult(m); assert.equal(c.wins('nightmare', opponent), 1);
  h.click('result-challenges'); assert.equal(app.screen, 'collection');
  h.click('back'); assert.equal(app.screen, 'result');
  app.destroy();
  const next = loadGame({ storage }); assert.equal(next.YY.AIChallenge.wins('nightmare', opponent), 1); next.app.destroy();
});

test('native challenge buttons launch the specified role, allow owned titles, preserve their choice and clear intro effects on exit', () => {
  const h = loadGame(), { app, YY } = h, c = YY.AIChallenge;
  YY.Profile.d.chars = ['lingfeng'];
  YY.Profile.choose('char', 'lingfeng');
  app.show('battle'); h.click('battle-challenges'); h.click('collection-legacy'); h.click('challenge-level-nightmare');
  h.click('challenge-goal-3'); assert.equal(app.challengeNeed, 3);
  h.click('challenge-missing'); assert.equal(app.challengeMissing, true);
  h.click('challenge-lingfeng'); assert.equal(app.level, 'nightmare'); assert.equal(app.match.looks[1].name, YY.charName('lingfeng'));
  assert.equal(app.match.looks[0].name, YY.charName('lingfeng'), 'one owned role can challenge its own AI without using a locked player');
  YY.Profile.unlock('char', 'canglan'); app.challengeAI('lingfeng', 'nightmare');
  assert.equal(app.match.looks[0].name, YY.charName('lingfeng'), 'free character selection is preserved even when challenging the same role');
  assert.equal(app.match.looks[1].name, YY.charName('lingfeng'), 'the requested opponent never changes');
  app.quit(); finish(YY, 'ranran', 'hard');
  app.openAIChallenges('battle'); h.click('collection-legacy'); h.click('challenge-collection'); h.click('title-unequip');
  assert.equal(c.equipped(), null); h.click('equip-first-win'); assert.equal(c.equipped().id, 'first-win');
  app.startAI('easy', { opp: 'ranran' }); assert.equal(app.R.titleIntro.title.name, '初战告捷'); h.frames(3);
  assert.ok(h.texts.includes('初战告捷'));
  h.click('clear'); h.frames(75);
  assert.equal(app.R.titleIntro, null, 'the first serve dismisses the intro immediately');
  app.quit(); assert.equal(app.R.titleIntro, null); app.destroy();
});

test('challenge pages and touch targets fit phone/tablet safe areas at every difficulty, threshold and collection tab', () => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768], [1280, 720]]) {
    const h = loadGame({ width, height, safe: true }), { app } = h;
    app.openAIChallenges('battle'); h.click('collection-legacy');
    for (const level of ['easy', 'normal', 'hard', 'nightmare', 'titles']) for (const need of [1, 3, 10]) {
      app.challengeLevel = level; app.challengeNeed = need; h.frames();
      for (const b of app.ui.buttons.filter(b => !b.disabled && b.h > 0)) {
        assert.ok(b.x >= 0 && b.x + b.w <= app.ui.W + 1 && b.y >= 0 && b.y + b.h <= app.ui.H + 1, `${width}x${height} ${level}/${need}: ${b.id}`);
        assert.ok(!(b.x + b.w > app.ui.capL && b.y < app.ui.capB), `${width}x${height} capsule: ${b.id}`);
      }
    }
    app.destroy();
  }
});
