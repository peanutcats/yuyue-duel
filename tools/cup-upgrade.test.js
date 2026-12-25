'use strict';
const legacy=require('./cup-legacy-fixture');
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const attach = require('../minigame/src/cup-effects');
const plain = v => JSON.parse(JSON.stringify(v));

test('trial meta-progression: marks on win/loss, 6 talents, multi-redraw, amulet, codex milestones and brave medal seal', t => {
  const h = loadGame(), a = h.app, Y = h.YY, R = Y.CupTrial, T = Y.Tournament;
  t.after(() => a.destroy());
  const data = Y.Profile.d.tournament, meta = data.progress;
  assert.equal(meta.marks, 0);
  assert.equal(R.halls.length, 8);
  assert.equal(R.guardians.length, 8);
  assert.equal(R.eliteAffixes.length, 5);
  assert.equal(Object.values(R.cards).filter(c => c.kind === '金色').length, 18);

  // Even a defeat awards consolation marks
  Y.Profile.unlock('char','pupil');
  const r0 = T.enroll(data, { series: 'rookie', format: 'trial', hero: 'pupil', court: '2d', starter: 'dixia', medal: false });
  assert.ok(T.settle(data, { tournament: { run: r0, index: 0 }, score: [4, 7], winner: 1, phase: 'over' }));
  assert.ok(meta.marks >= 7);
  data.run = null;

  // Buy talents & claim codex milestone
  meta.marks = 300;
  meta.discovered = Object.keys(R.cards).slice(0, 8);
  assert.equal(R.nextMilestone(meta).ready, true);
  assert.equal(a.claimCupMilestone(), 30);
  assert.equal(meta.marks, 330);
  assert.equal(a.buyCupTalent('agility'), true);
  assert.equal(a.buyCupTalent('strike'), true);
  assert.equal(a.buyCupTalent('spark'), true);
  assert.equal(a.buyCupTalent('reroll'), true);
  assert.equal(a.buyCupTalent('vault'), true);
  assert.equal(a.buyCupTalent('amulet'), true);
  assert.equal(meta.talents.reroll, 1);

  // Normal enrollment inherits talents: boosted stats, starting spark, 2 redraws, amulet rescue
  const run = T.enroll(data, { series: 'open', format: 'trial', hero: 'dingding', court: '2d', starter: 'shensuo', medal: false });
  assert.equal(R.maxRedraws(run), 2);
  const baseSt = Y.buildStats({ char: 'dingding', ...run.build.gear });
  const kit = R.loadout(run, {});
  assert.ok(kit.stats.move > baseSt.move);
  assert.ok(kit.stats.power > baseSt.power);
  const m = Y.createMatch({ skills: [kit.skill, Y.skillSet('xiaohong')], stats: [kit.stats], random: () => .99 });
  attach(Y, m, run);
  assert.match(R.talentDefs.find(t => t.id === 'spark').desc(1), /开局 \+5 能量/);
  assert.equal(m.players[0].energy, Y.C.ENERGY_START + 5); // spark lv1
  m.players[0].stamina = 20;
  m.cupEffects.hit('clear', .7, {});
  assert.equal(m.players[0].stamina, 34); // amulet lv1 (+14)
  assert.equal(m.players[0].energy, Y.C.ENERGY_START + 5 + 6); // spark and first amulet rescue

  // Multi-redraw across 2 different rounds + persistence round-trip
  assert.ok(T.settle(data, { tournament: { run, index: 0 }, score: [7, 2], winner: 0, phase: 'over' }));
  assert.equal(R.redraw(run, 1), true);
  assert.equal(R.wasRedrawn(run, 1), true); // a second roll would spend the remaining free charge
  assert.equal(R.redrawsLeft(run), 1);
  assert.ok(R.pick(data, run, 1, R.hand(run)[1]));
  if (R.rewardType(run) === 'gold') assert.ok(R.pick(data, run, 1, R.hand(run)[0]));
  if (R.isFork(run, 1)) assert.ok(R.chooseLane(run, 1, 'club'));
  assert.ok(T.settle(data, { tournament: { run, index: 1 }, score: [7, 3], winner: 0, phase: 'over' }));
  assert.equal(R.redraw(run, 2), true);
  assert.equal(R.redrawsLeft(run), 0);
  assert.deepEqual(plain(T.clean(plain(data))), plain(data));
  assert.deepEqual(plain(Y.CloudSave.clean(a.account.capture()).profile.tournament), plain(data));

  // Brave medal seals all talents completely
  data.run = null;
  const brave = T.enroll(data, { series: 'open', format: 'trial', hero: 'dingding', court: '2d', medal: true });
  assert.equal(brave.build.talents, undefined);
  assert.equal(R.maxRedraws(brave), 1);
  assert.ok(Object.values(R.loadout(brave, {}).stats).every(v => v === 1));
});

test('new cards, side-effect contracts, skill upgrades, 5 synergies and boss mechanics work on court', t => {
  const h = loadGame(), Y = h.YY, R = Y.CupTrial, T = Y.Tournament;
  t.after(() => h.app.destroy());

  function setup(picks, stage = null) {
    const data = T.empty();
    data.progress.inherited.push('xiaohong');
    const run = legacy(T.enroll(data, { series: 'open', format: 'trial', hero: 'xiaohong', court: '2d', starter: 'fanshe', medal: false }));
    run.build.picks = picks.map((id, i) => ({ round: i + 1, id }));
    const mine = R.loadout(run, {});
    const m = Y.createMatch({ skills: [mine.skill, Y.skillSet('lingfeng')], stats: [mine.stats], random: () => 0 });
    attach(Y, m, run, stage);
    return { run, m, p: m.players[0], r: m.players[1] };
  }

  // 1. Power 4-piece synergy + berserk contract + gTitan + powerCore
  {
    const { run, m, p, r } = setup(['powerCore', 'critFeather', 'berserk', 'gTitan']);
    const powSyn = R.synergies(run).find(s => s.id === 'power');
    assert.equal(powSyn.level, 2);
    p.stamina = 80; r.stamina = 100; p.energy = 0;
    m.cupEffects.hit('smash', .8, {});
    assert.ok(r.stamina < 40); // critFeather(12) + berserk(10) + gTitan(20) + synPower(10+14)
    assert.equal(p.stamina, 74); // berserk self cost -6
    assert.ok(r.slow >= .55);
    assert.ok(m.shuttle.oppQ <= .66);
    assert.ok(p.energy >= 5);
  }

  // 2. Skill upgrades echo + shock, gDynamo, arcane 4-piece synergy, mirrorCast boss
  {
    const mirrorBoss = R.guardians.find(g => g.mirrorCast);
    const { run, m, p, r } = setup(['echo:fanshe', 'shock:fanshe', 'gDynamo', 'overdriveHit', 'skillVortex'], { boss: mirrorBoss });
    assert.equal(R.synergies(run).find(s => s.id === 'arcane').level, 2);
    assert.equal(p.energy, Y.C.ENERGY_START + 24); // gDynamo start
    p.stamina = 50; r.stamina = 100; r.energy = 0;
    m.emit({ type: 'skill', p: 0, id: 'fanshe' });
    assert.equal(p.stamina, 80); // echo(14) + gDynamo(16)
    assert.equal(p.energy, Y.C.ENERGY_START + 38); // 24 + echo(6) + gDynamo(8)
    assert.ok(r.slow >= .55);    // shock
    assert.equal(r.energy, 6);   // mirrorCast boss stole 6 energy
    // 2nd cast triggers skillVortex + arcane tier 2 refund
    m.emit({ type: 'skill', p: 0, id: 'fanshe' });
    assert.ok(p.energy >= Y.C.ENERGY_START + 70);
    // Next hit gets overdriveHit + arcaneFollow
    m.cupEffects.hit('clear', .8, {});
    assert.ok(m.shuttle.oppQ <= .70);
  }

  // 3. Boss antiShort (网前哨兵) + trick synergy + gPhantom
  {
    const antiBoss = R.guardians.find(g => g.antiShort);
    const { m, r } = setup(['cut', 'leaf', 'netTrap', 'gPhantom'], { boss: antiBoss });
    r.stamina = 70; r.energy = 0;
    const ctx1 = {}, ctx2 = {};
    m.cupEffects.hit('drop', .8, ctx1);
    assert.equal(ctx1.cupLeaf, true);
    m.cupEffects.hit('net', .8, ctx2);
    assert.equal(r.energy, 8); // 网前哨兵反制连续短球
  }

  // 4. Gambit contract gambler side effect on loss + gPhoenix low-stamina revive
  {
    const { m, p } = setup(['gambler', 'fragileEdge', 'gPhoenix']);
    p.stamina = 30; p.energy = 20;
    m.cupEffects.hit('clear', .9, {});
    assert.ok(p.stamina >= 68); // gPhoenix +38
    const eBefore = p.energy, sBefore = p.stamina;
    m.cupEffects.event({ type: 'point', winner: 1, loser: 0 });
    assert.equal(p.energy, eBefore - 12); // gambler loss cost
    assert.equal(p.stamina, sBefore - 10); // fragileEdge loss cost
  }
});

test('upgraded tournament, codex, trial, vault and matchmaking screens fit all phone/tablet safe areas without overlap', t => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430], [1024, 768]]) {
    const h = loadGame({ width, height, safe: true }), a = h.app, u = a.ui, Y = h.YY;
    t.after(() => a.destroy());
    const check = label => {
      u.draw();
      const buttons = u.buttons.filter(b => b.h > 0 && !b.disabled && !['cup-scrim', 'modal-block'].includes(b.id));
      for (const b of buttons) {
        assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= u.W + 1 && b.y + b.h <= u.H + 1, `${label} ${width}x${height} ${b.id} OOB`);
        if (b.y < u.capB) assert.ok(b.x + b.w <= u.capL + 12, `${label} ${width}x${height} ${b.id} capsule`);
      }
      for (let i = 0; i < buttons.length; i++) {
        for (let j = i + 1; j < buttons.length; j++) {
          const A = buttons[i], B = buttons[j];
          const overlap = A.x < B.x + B.w - .5 && B.x < A.x + A.w - .5 && A.y < B.y + B.h - .5 && B.y < A.y + A.h - .5;
          assert.ok(!overlap, `${label} ${width}x${height} overlap: ${A.id} & ${B.id}`);
        }
      }
    };

    // Tournament hub & automatic 7-step onboarding tour on first entry
    a.openTournament();
    assert.equal(u.cupTour.step, 0);
    for (let s = 0; s < 7; s++) {
      check('cup-tour-step-' + s);
      if (s === 2) { h.click('cup-tour-prev'); assert.equal(u.cupTour.step, 1); h.click('cup-tour-next'); }
      h.click('cup-tour-next');
    }
    assert.equal(u.cupTour, null);
    // Re-entering does not auto-open again, but '?' button replays it anytime
    a.show('menu'); a.openTournament(); assert.equal(u.cupTour, null);
    h.click('cup-guide'); assert.equal(u.cupTour.step, 0); h.click('cup-tour-skip'); assert.equal(u.cupTour, null);
    check('tournament-hub');

    // Codex talents & collectible vertical card binder + inspector (locked & unlocked)
    Y.Profile.d.tournament.progress.discovered = ['cut', 'gTitan'];
    h.click('cup-codex'); check('codex-talents');
    h.click('codex-tab-cards'); check('codex-cards-all');
    h.click('codex-card-cut'); check('codex-cards-unlocked');
    h.click('codex-f-被动'); check('codex-cards-passive');
    const locked=u.buttons.find(b=>b.id.startsWith('codex-card-')&&!['codex-card-cut','codex-card-gTitan'].includes(b.id));
    assert.ok(locked);h.click(locked.id);check('codex-cards-locked');
    h.click('back');

    // Starter skill & enrolled trial stage, scout modal, map, build
    h.click('cup-starter'); check('cup-starter');
    h.click('cup-starter-done');
    h.click('cup-draw'); h.click('cup-skip');
    check('trial-stage');
    if (u.buttons.some(b => b.id === 'cup-scout-detail')) {
      h.click('cup-scout-detail'); check('trial-scout-modal');
      h.click('cup-scout-close');
    }
    h.click('cup-kit'); check('trial-build'); h.click('back');
    h.click('cup-board'); check('trial-map'); h.click('back');

    if (width === 667) {
      // Single-skill opening match still displays the player's energy readout on touch controls
      h.click('cup-play'); h.click('cup-toss-head'); h.frames(140);
      if (u.cupToss.phase === 'won') h.click('cup-toss-serve');
      h.click('cup-toss-go');
      a.match.players[0].energy = 42;
      h.texts.length = 0; u.draw();
      assert.ok(h.texts.includes('能量 42'), '1-skill trial match shows energy readout');
      const m=a.match;
      m.winner=0;m.score=[7,0];m.phase='over';
      a.recordAIResult(m);a.quit();
    }
    // Normal rewards & gold vault rewards
    const run = Y.Profile.d.tournament.run;
    if(width!==667)assert.ok(Y.Tournament.settle(Y.Profile.d.tournament, { tournament: { run, index: 0 }, score: [7, 0], winner: 0, phase: 'over' }));
    check('trial-rewards-normal');
    h.click('cup-reward-0'); h.click('cup-take');
    assert.equal(Y.CupTrial.rewardType(run), 'gold'); // 7:0 guarantees gold vault!
    check('trial-rewards-vault');

    // Matchmaking rules + searching + paired confirmation
    a.show('matchmaking'); check('matchmaking');
    a.show('matching'); check('matching-queue');
    a.net.player = 0; a.net.status = 'connected'; a.net.awaitingWelcome = false;
    a.roomState = {
      kind: 'matchmaking', phase: 'lobby', confirmRemaining: 42, venue: 'aurora',
      rules: { courtMode: '2d', target: 15, skills: true },
      players: [{ char: 'lingfeng', connected: true, ready: false }, { char: 'canglan', connected: true, ready: true }],
    };
    check('matching-paired');
  }
});

test('trial UI renders zero ellipsis truncations with realistic CJK glyph widths across viewports', t => {
  const cjkWidth = (text, font) => {
    const m = String(font || '').match(/(\d+(?:\.\d+)?)px/), sz = m ? parseFloat(m[1]) : 14;
    const bold = /([789]\d\d|bold)/.test(font || '') ? 1.04 : 1.0;
    let w = 0;
    for (const ch of String(text || '')) w += ch.charCodeAt(0) > 127 ? sz * 1.04 * bold : ch === ' ' ? sz * .32 : 'ilI1.,:;|!'.includes(ch) ? sz * .34 * bold : sz * .58 * bold;
    return w;
  };
  for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
    const h = loadGame({ width, height }), a = h.app, u = a.ui, Y = h.YY;
    t.after(() => a.destroy());
    const clipped = [];
    u.g.measureText = text => ({ width: cjkWidth(text, u.g.font) });
    const origFit = u.fitLine.bind(u);
    u.fitLine = (text, w, font) => {
      const out = origFit(text, w, font);
      if (out !== text) clipped.push(`${width}x${height}: "${text}" -> "${out}"`);
      return out;
    };
    const draw = () => { u.textWidths.clear(); u.wrappedText.clear(); u.draw(); };
    a.cupFormat = 'trial';
    a.show('tournament'); draw();
    for (let s = 0; s < 7; s++) { u.openCupTour(s); draw(); }
    u.closeCupTour(true);
    a.show('cupStarterSkill'); draw();
    u.cupCodexTab = 'talents'; a.show('cupCodex'); draw();
    Y.Profile.d.tournament.progress.discovered = Object.keys(Y.CupTrial.cards);
    u.cupCodexTab = 'cards'; a.show('cupCodex');
    for (const cid of ['cut', 'berserk', 'fragileEdge', 'gTitan', 'gSovereign', 'gChrono']) { u.cupCodexPick = cid; draw(); }
    Y.Profile.unlock('char','pupil');
    const run = Y.Tournament.enroll(Y.Profile.d.tournament, { series: 'open', format: 'trial', hero: 'pupil', court: '2d', starter: 'dixia', medal: false });
    run.seed = 202;
    for (let i = 0; i < 9; i++) {
      run.results = Array.from({ length: i }, () => [7, 2]);
      run.build.picks = [{ round: 1, id: 'critFeather' }, { round: 2, id: 'shockWave' }, { round: 3, id: 'berserk' }, { round: 4, id: 'gTitan' }];
      a.show('tournament'); draw();
      const st = Y.Tournament.view(run).current.stage;
      if (st?.fork) { run.build.lanes[i] = 'elite'; draw(); }
      else { u.cupTrialScout = true; draw(); u.cupTrialScout = false; }
      u.cupMapInspect = i; u.openCupBoard(); draw();
    }
    a.show('cupBuild');
    for (const sid of ['power', 'trick', 'endure', 'arcane', 'gambit']) { u.cupBuildSyn = sid; draw(); }
    run.results = [[7, 4]]; run.build.picks = [{ round: 0, id: 'critFeather' }]; a.show('tournament'); draw();
    run.results = [[7, 0]]; run.build.picks = []; a.show('tournament'); draw();
    assert.deepEqual(clipped, [], `Unexpected ellipsis truncations at ${width}x${height}:\n${clipped.join('\n')}`);
  }
});
