'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const createAudio = require('../minigame/src/audio');
const BANK = require('../minigame/src/audio-bank');
const { EFFECTS, RATE, wav } = require('./sound-design');
const { loadGame } = require('./wechat-test-harness');

function fixture({ rejectEnhanced = false, noAudio = false, loadSubpackage } = {}) {
  let time = 1000;
  const contexts = [], plays = [], requested = [];
  const wx = { setInnerAudioOption() {}, createInnerAudioContext(options) {
    requested.push(options);
    if (rejectEnhanced && options?.useWebAudioImplement) throw Error('old engine');
    const listeners = {};
    const ctx = { listeners, volume: 0, seekCount: 0, destroyed: false, active: false,
      onEnded: fn => listeners.end = fn, onError: fn => listeners.error = fn,
      play() { if (this.destroyed) throw Error('destroyed context played'); this.active = true; plays.push({ name: this.src.split('/').pop().replace(/\.(wav|mp3)$/, ''), ctx, time }); },
      stop() { this.active = false; }, destroy() { this.destroyed = true; this.active = false; },
      seek() { this.seekCount++; }, end() { this.active = false; listeners.end?.(); },
    };
    contexts.push(ctx); return ctx;
  } };
  if (noAudio) delete wx.createInnerAudioContext;
  if (loadSubpackage) wx.loadSubpackage = loadSubpackage;
  const A = createAudio(wx, { now: () => time });
  return { A, contexts, plays, requested, advance(ms) { time += ms; A.update(); } };
}

test('original score replaces the previous phrase, shares headroom and stops without cutting Foley', () => {
 const h=fixture();h.A.storyTheme(2);const old=h.plays.at(-1).ctx;assert.ok(/summer-2\.(wav|mp3)$/.test(old.src));
 h.A.storyTheme(4);assert.ok(old.destroyed);const score=h.plays.at(-1).ctx;assert.ok(/summer-4\.(wav|mp3)$/.test(score.src));
 h.A.storyAction('clamp');const clamp=h.plays.at(-1).ctx;h.A.hit(.9,true,{shot:'smash'});
 const peak=h.contexts.filter(c=>c.active&&!c.destroyed).reduce((n,c)=>n+c.volume*BANK[c.src.split('/').pop().replace(/\.(wav|mp3)$/,'')].peak,0);assert.ok(peak<=.920001);
 h.A.storySilence();assert.ok(score.destroyed);assert.ok(!clamp.destroyed);h.A.destroy();
});

test('new PCM bank has fast clean attack, no clipping or DC, faded tails and distinct strike variants', () => {
  assert.ok(Object.keys(EFFECTS).length >= 39); assert.equal(RATE, 44100);
  for (const [name, e] of Object.entries(EFFECTS)) {
    const data = wav(e.samples), n = e.samples.length;
    assert.equal(data.readUInt32LE(24), RATE); assert.equal(data.readUInt16LE(22), 1);
    let peak = 0, energy = 0, mean = 0;
    for (const v of e.samples) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); mean += v; energy += v * v; }
    assert.ok(peak < .90 && peak > .1, name + ' peak headroom');
    assert.ok(Math.abs(mean / n) < .004, name + ' DC'); assert.ok(energy / n > 1e-6, name + ' is audible');
    assert.equal(Math.abs(e.samples[0]), 0); assert.equal(Math.abs(e.samples[n - 1]), 0);
    if (e.group === 'impact') {
      assert.ok(e.samples.slice(0, Math.floor(RATE * .004)).some(v => Math.abs(v) > .1), name + ' contact in first 4 ms');
      assert.ok(e.duration < .3, name + ' short enough for rallies');
    }
  }
  assert.notDeepEqual(EFFECTS.hit.samples, EFFECTS['hit-2'].samples);
  assert.notDeepEqual(EFFECTS.perfect.samples, EFFECTS.power.samples);
});

test('startup warms the click, court clips warm one at a time and strike variants reuse ended voices', () => {
  const h = fixture(); h.A.init();
  assert.equal(h.contexts.length, 1);
  for (let i = 1; i <= 11; i++) {
    h.A.prewarmCourt();
    assert.equal(h.contexts.length, i + 1);
  }
  h.A.prewarmCourt();
  assert.equal(h.contexts.length, 12);
  for(const [name,meta] of Object.entries(BANK))if(meta.group==='impact'&&!meta.root)
    assert.ok(h.contexts.some(c=>c.src==='assets/audio/'+name+'.wav'),name);
  assert.equal(h.plays.length, 0);
  assert.ok(h.requested.every(o => o.useWebAudioImplement));
  for (let i = 0; i < 4; i++) { h.A.hit(.7, false, { shot: 'clear' }); h.advance(180); h.plays.at(-1).ctx.end(); }
  assert.deepEqual(h.plays.map(p => p.name), ['hit', 'hit-2', 'hit-3', 'hit']);
  assert.equal(h.plays[0].ctx, h.plays[3].ctx); assert.equal(h.plays[0].ctx.seekCount, 1);
  h.A.destroy(); assert.ok(h.contexts.every(c => c.destroyed));
});

test('contact variations load once per attempt and cold hits play immediately', async () => {
  const requests = [];
  const h = fixture({ loadSubpackage: request => requests.push(request) });
  try {
    h.A.prepareContacts();
    h.A.prepareContacts();
    assert.deepEqual(requests.map(request => request.name), ['court-foley']);
    h.A.hit(.7, false);
    h.advance(180);
    h.A.hit(.7, false);
    assert.deepEqual(h.plays.map(p => p.name), ['hit', 'hit']);

    requests[0].fail(Error('offline'));
    await Promise.resolve();
    h.A.prepareContacts();
    assert.deepEqual(requests.map(request => request.name), ['court-foley', 'court-foley']);
    requests[1].success();
    await Promise.resolve();
    assert.equal(h.plays.length, 2);
    h.advance(180);
    h.A.hit(.7, false);
    assert.equal(h.plays.at(-1).ctx.src, 'court-foley/hit-3.wav');
  } finally { h.A.destroy(); }
});

test('contact chooses soft, imperfect, sweet, heavy and net-kill timbres; serves and feeds stay light', () => {
  const h = fixture();
  for (const [q, power, event] of [[.9, false, { shot: 'clear' }], [.2, false, { shot: 'clear' }], [.9, false, { shot: 'drop' }], [.9, true, { shot: 'smash' }], [.9, true, { shot: 'kill' }], [.9, false, { serve: true }], [1, false, { feed: true }]]) { h.A.hit(q, power, event); h.advance(400); }
  assert.deepEqual(h.plays.map(p => p.name.replace(/-\d$/, '')), ['perfect', 'mishit', 'touch', 'power', 'kill', 'touch', 'touch']);
  assert.ok(h.plays.at(-1).ctx.volume < h.plays[2].ctx.volume);
  h.A.destroy();
});

test('2D contact force changes playback level and selects separate brush, drive, tape and mesh sounds', () => {
  const h=fixture();
  for(const force of [.18,.92]){
    h.A.hit(.8,false,{shot:'drive',impactForce:force});
    h.advance(600);
  }
  h.A.hit(.8,false,{shot:'slice',impactForce:.25});
  h.A.net({surface:'tape',force:.3});h.advance(600);
  h.A.net({surface:'mesh',force:.9});
  assert.deepEqual(h.plays.map(p=>p.name),['drive','drive-2','brush','net-tape','net']);
  const profile={shot:'drive',impactForce:.18};
  const volume=()=>{h.advance(600);h.A.hit(.8,false,profile);return h.plays.at(-1).ctx.volume;};
  const quiet=volume();profile.impactForce=.92;
  assert.ok(volume()>quiet);
  h.A.destroy();
});

test('low-quality saves still hit strings and short returns silence only their own swing tail', t=>{
  const h=fixture();t.after(()=>h.A.destroy());
  h.A.swing('clear','lift',0);h.advance(17);
  h.A.hit(.22,false,{p:0,shot:'lift',impactForce:.82,save:true});
  h.advance(102);
  const swing=h.plays[0].ctx;
  assert.ok(swing.volume<.095,'a late swish should not come back after ducking');
  h.advance(500);
  h.A.hit(.35,false,{p:1,shot:'net',lowSave:true});
  h.advance(600);h.A.hit(.28,false,{p:0,shot:'lift'});
  assert.deepEqual(h.plays.map(p=>p.name),['swing','hit','touch','mishit']);
  h.advance(600);
  h.A.swing('smash','smash',1);
  const opponent=h.plays.at(-1).ctx,level=opponent.volume;
  h.advance(12);h.A.hit(.78,false,{p:0,shot:'drop'});h.advance(90);
  assert.equal(opponent.volume,level);
});

test('shot-specific sounds also work without force metadata and a drive serve stays soft', t => {
  const h=fixture(); t.after(()=>h.A.destroy());
  for(const e of [{shot:'flatclear'},{shot:'tumble'},{shot:'drive',serve:true,impactForce:.75}]) {
    h.A.hit(.91,false,e);
    h.advance(600);
  }
  assert.deepEqual(h.plays.map(p=>p.name),['drive','brush','touch']);
  h.A.swing('smash','drive');
  assert.equal(h.plays.at(-1).name,'swing');
  h.advance(300);h.A.swing('smash','smash');
  assert.equal(h.plays.at(-1).name,'swing-power');
});

test('character effort follows contact force, shot, quality and rally length', t => {
  const h = fixture();
  t.after(() => h.A.destroy());
  const hit = (shot, extra = {}) => {
    const start = h.plays.length;
    h.A.hit(extra.q ?? .96, shot === 'smash', {p:0, charId:'lingfeng', hitId:2, rally:6,
      impactForce:.89, shot, ...extra});
    const sounds = h.plays.slice(start).map(p => p.name);
    assert.equal(BANK[sounds[0]].group, 'impact');
    assert.ok(sounds.length <= 2);
    h.advance(1500);
    return sounds[1];
  };
  for (const flag of ['feed','serve','device','dirty']) assert.equal(hit('drive',{[flag]:true}), undefined);
  for (const shot of ['net','drop','slice','tumble','push','block','lift']) assert.equal(hit(shot), undefined);
  assert.equal(hit('drive',{impactForce:.22}), undefined);
  assert.equal(hit('drive',{q:.3}), undefined);
  assert.equal(hit('drive',{hitId:4}), undefined, 'some hard drives stay quiet');
  assert.equal(hit('drive'), 'voice-lingfeng-drive');
  assert.equal(hit('clear',{rally:3}), undefined);
  assert.equal(hit('clear'), 'voice-lingfeng-clear');
  assert.equal(hit('smash',{p:1,charId:'ruibao'}), 'voice-ruibao');
  assert.equal(hit('lift',{save:true,q:.24}), 'voice-lingfeng-save');
  assert.equal(hit('block',{lowSave:true,q:.19}), 'voice-lingfeng-save');
  assert.equal(hit('smash',{charId:'unknown'}), undefined);
});

test('character effort leaves space between players and preserves the next racket hit', t => {
  const h = fixture();
  t.after(() => h.A.destroy());
  const strike = p => h.A.hit(.97,true,{p,shot:'smash',hitId:2,charId:'dong',impactForce:.98},1,p===0);
  const calls = () => h.plays.filter(p => BANK[p.name].group === 'voice');
  strike(0);
  const direct = calls()[0].ctx.volume;
  const peak = h.plays.reduce((sum,{name,ctx}) => sum+ctx.volume*BANK[name].peak,0);
  assert.ok(peak <= .92 && direct > .1);
  h.advance(260); strike(1);
  assert.equal(calls().length,1);
  h.advance(240); strike(1);
  assert.equal(calls().length,2);
  assert.ok(calls()[1].ctx.volume < direct);
  h.advance(590); strike(0);
  assert.equal(calls().length,2);
  assert.equal(h.plays.filter(p => BANK[p.name].group === 'impact').length,4);
  h.advance(470); strike(0);
  assert.equal(calls().length,3);
  h.A.enabled = false;
  h.advance(2000); strike(0);
  assert.equal(calls().length,3);
});

test('character effort never plays a stale call after loading the court subpackage', async t => {
  const loads = [], h = fixture({loadSubpackage: req => loads.push(req)});
  t.after(() => h.A.destroy());
  const hit = () => h.A.hit(.94,false,{p:0,charId:'ranran',shot:'drive',impactForce:.9,hitId:2});
  hit();
  assert.deepEqual(h.plays.map(p=>p.name), ['drive']);
  assert.equal(loads.length,1);
  loads[0].success();
  await Promise.resolve();
  assert.equal(h.plays.length,1);
  h.advance(250); hit();
  assert.equal(h.plays.at(-1).name, 'voice-ranran-drive');
});

test('character effort alternates smash takes only after successful playback and resets between matches', t => {
  const h = fixture();
  t.after(() => h.A.destroy());
  const strike = highSmash => h.A.hit(.97,true,{p:0,shot:'smash',hitId:2,charId:'ruibao',highSmash});
  strike(true);
  h.advance(600); strike(false);
  h.advance(900); strike(true);
  h.advance(1450); strike(false);
  h.A.stopVoice();
  assert.ok(h.plays.at(-1).ctx.destroyed);
  strike(true);
  assert.deepEqual(h.plays.filter(p=>BANK[p.name].group==='voice').map(p=>p.name),
    ['voice-ruibao-jump','voice-ruibao','voice-ruibao-jump','voice-ruibao-jump']);
});

test('character effort respects individual restraint over a long rally and leaves quiet strokes', t => {
  const count = charId => {
    const h = fixture();
    t.after(() => h.A.destroy());
    for (let i=0;i<100;i++) {
      h.A.hit(.93,false,{p:0,shot:'drive',charId,hitId:i*2+1,rally:5,impactForce:.78});
      h.advance(1500);
    }
    return h.plays.filter(p=>BANK[p.name].group==='voice').length;
  };
  const loud = count('ruibao'), quiet = count('zhu');
  assert.ok(quiet > 20 && loud < 75 && loud > quiet + 12);
});

test('every playable character has five matching recordings on court without equipped skills', t => {
  const played = [];
  const h = loadGame({wxOverrides:{createInnerAudioContext: () => ({
    play(){played.push(this.src)},onEnded(){},onError(){},stop(){},destroy(){},
  })}});
  t.after(() => h.app.destroy());
  const {app, YY} = h;
  const names = Object.keys(BANK).filter(k=>BANK[k].group==='voice');
  assert.equal(names.length, YY.CHARS.length * 5);
  const m = new YY.Match({practice:true});
  m.hitCount = 2;
  m.rally = 5;
  app.mode = 'practice';
  const event = {type:'hit',shot:'clear',p:0,x:-4,y:2.4,speed:37,q:.95,impactForce:.78};
  for (const {id} of YY.CHARS) {
    m.looks = [YY.lookOf(id), null];
    assert.equal(app.courtCharId(0,m),id);
    for (const suffix of ['', '-drive', '-save', '-clear', '-jump']) {
      const clip = BANK['voice-'+id+suffix];
      assert.equal(clip.group, 'voice');
      assert.equal(clip.root, 'court-foley');
      assert.ok(clip.duration >= .12 && clip.duration <= .36);
    }
    YY.Audio.stop();
    app.handleEvent(event, m);
    assert.equal(played.at(-1), 'court-foley/voice-'+id+'-clear.wav');
  }
  assert.equal(event.charId, undefined);
  assert.equal(event.rally, undefined);
  assert.equal(app.courtCharId(1,m), undefined);
  assert.equal(app.courtCharId(1,{charIds:['bobo','pupil']}),'pupil');
  assert.equal(app.courtCharId(0,{battleMeta:{chars:['dong','pupil']}}),'dong');
});

test('a fast return ducks the previous tail and its swing while preserving headroom', t => {
  const h=fixture(); t.after(()=>h.A.destroy());
  h.A.hit(.98,true,{shot:'smash'});
  const previous=h.plays.at(-1).ctx;
  h.advance(130);h.A.swing('clear','drive');
  const swing=h.plays.at(-1).ctx;
  const tailVolume=previous.volume, swingVolume=swing.volume;
  h.advance(65);h.A.hit(.85,false,{shot:'drive',impactForce:.95});
  const attack=h.plays.at(-1);
  assert.equal(attack.name,'drive');
  assert.ok(attack.ctx.volume>.65);
  assert.ok(previous.volume<tailVolume*.25 && swing.volume<swingVolume*.55);
  assert.ok(h.plays.reduce((sum,{name,ctx})=>sum+ctx.volume*BANK[name].peak,0)<=.92001);
});

test('far contacts soften the direct hit more than its room return and reset on reuse', t => {
  const h = fixture({ loadSubpackage() {} }); // keep the same main-package recording
  t.after(() => h.A.destroy());
  const hit = near => {
    h.A.hit(.7, false, {shot:'clear'}, 1, near);
    return h.plays.at(-1).ctx;
  };
  const voice = hit(true), close = voice.volume;
  h.advance(200); voice.end(); h.advance(50);
  assert.equal(hit(false), voice);
  const direct = voice.volume;
  assert.ok(direct < close*.85 && direct > close*.7);
  h.advance(65);
  assert.ok(voice.volume > close*.93 && voice.volume <= close);
  h.advance(135); voice.end(); h.advance(50);
  assert.equal(hit(true).volume, close);
  assert.equal(h.plays.length, 3);
});

test('local footwork stays audible, with a quieter far side and a separate hard stop', t => {
  const h=fixture();t.after(()=>h.A.destroy());
  h.A.step({p:0,v:6,foot:0});
  const close=h.plays[0].ctx.volume;
  assert.ok(close*BANK.step.peak>.07);
  h.advance(85);h.A.turn({p:0,v:6});
  assert.equal(h.plays.at(-1).name,'skid');
  h.advance(650);h.A.step({p:1,v:6,foot:0},.94);
  assert.ok(h.plays.at(-1).ctx.volume<close*.65);
  h.A.land();const near=h.plays.at(-1).ctx.volume;
  h.advance(600);h.A.land(false);
  assert.ok(h.plays.at(-1).ctx.volume<near*.8);
});

test('voice pressure preserves a new hit, ducks long cues and keeps summed peak below full scale', () => {
  const h = fixture();
  for (const name of ['cheer', 'cheer-big', 'skill', 'skill-flow', 'win', 'lose', 'ready']) h.A.play(name);
  assert.equal(h.A.diagnostics().voices, 7);
  const skill = h.plays.find(p => p.name === 'skill').ctx, before = skill.volume;
  h.A.hit(1, true, { shot: 'smash' });
  assert.equal(h.plays.at(-1).name, 'power'); assert.equal(h.A.diagnostics().voices, 7);
  assert.ok(skill.volume < before);
  assert.ok(h.plays.some(p => p.name.startsWith('cheer') && p.ctx.destroyed));
  const peak = h.plays.filter(p => p.ctx.active && !p.ctx.destroyed).reduce((s, p) => s + p.ctx.volume * BANK[p.name].peak, 0);
  assert.ok(peak <= .920001, String(peak));
  h.advance(130); assert.ok(skill.volume > before * .38);
  h.A.destroy();
});

test('long sessions, missing ended callbacks and memory pressure never exhaust or leak contexts', () => {
  const h = fixture(); const names = Object.keys(BANK);
  for (let i = 0; i < 150; i++) {
    h.A.play(names[i % names.length]); h.advance(200);
    assert.ok(h.A.diagnostics().contexts <= 24); assert.ok(h.A.diagnostics().voices <= 7);
  }
  h.advance(Math.max(...Object.values(BANK).map(e=>e.duration))*1000+400); assert.equal(h.A.diagnostics().voices, 0);
  h.A.releaseCache(); assert.equal(h.A.diagnostics().contexts, 0);
  h.A.hit(.8, false); assert.ok(h.A.diagnostics().voices > 0);
  h.A.destroy(); assert.equal(h.A.diagnostics().contexts, 0);
});

test('mute and background cancel old audio; stale callbacks cannot silence a new hit', () => {
  const h = fixture(); h.A.hit(.7, false); const old = h.plays.at(-1).ctx;
  h.A.enabled = false; assert.equal(h.A.diagnostics().voices, 0); assert.ok(old.destroyed);
  h.A.hit(.7, false); assert.equal(h.plays.length, 1);
  h.A.enabled = true; h.A.hit(.7, false); old.listeners.end(); old.listeners.error();
  assert.equal(h.A.diagnostics().voices, 1);
  assert.equal(h.A.diagnostics().webAudio, true);
  h.A.suspend(); h.A.skill('yati'); assert.equal(h.A.diagnostics().voices, 0);
  globalThis.YY = { SKILLS: { chaolai: { sfx: 'skill-flow' } } }; // 技能音效取自技能表的 sfx 字段
  h.A.resume(); h.A.skill('chaolai'); assert.equal(h.plays.at(-1).name, 'skill-flow'); delete globalThis.YY;
  h.A.destroy(); h.A.hit(.7, false); assert.equal(h.A.diagnostics().contexts, 0);
});

test('unsupported driver, async SDK errors, unknown clips and absent audio APIs fail safely', () => {
  const h = fixture({ rejectEnhanced: true }); h.A.hit(.7, false);
  assert.equal(h.A.diagnostics().webAudio, false); assert.equal(h.plays.length, 1);
  h.plays[0].ctx.listeners.error(); h.A.hit(.7, false); assert.equal(h.plays.length, 2);
  assert.equal(h.A.play('not-a-file'), false); assert.equal(h.A.play('hit', NaN), false); h.A.destroy();
  const silent = fixture({ noAudio: true }); silent.A.init(); assert.doesNotThrow(() => silent.A.hit(.9, true)); silent.A.destroy();
});

test('a net kill emits one impact; ordinary points and training no longer trigger loud crowd/whistle stacks', () => {
  const h = loadGame(), { app, YY } = h, calls = [];
  for (const name of ['hit', 'swing', 'skill', 'floor', 'whistle', 'cheer', 'land', 'point', 'success']) YY.Audio[name] = (...args) => calls.push({ name, args });
  app.startPractice('receive'); const m = app.match;
  app.handleEvent({ type: 'hit', p: 0, shot: 'kill', name: '扑球', q: .9, x: -1, y: 2, speed: 18 }, m);
  assert.equal(calls.filter(c => c.name === 'hit').length, 1);
  assert.equal(calls[0].args[2].shot, 'kill'); calls.length = 0;
  app.handleEvent({ type: 'swing', p: 0, btn: 'smash' }, m); assert.equal(calls[0].args[0], 'smash');
  calls.length = 0; app.handleEvent({ type: 'point', winner: 0, loser: 1, x: 3, inB: true, reason: '落地', rally: 3, kind: 'winner' }, m);
  assert.deepEqual(calls.map(c => c.name), ['floor', 'point']);
  calls.length = 0; app.handleEvent({ type: 'pres', ok: true }, m); assert.deepEqual(calls.map(c => c.name), ['success']);
  calls.length = 0; app.handleEvent({ type: 'land', p: 0 }, m); assert.equal(calls[0].name, 'land');
  app.destroy();
});

test('crowd reacts to standout returns and points, with a separate cooldown from the impact', () => {
  const h=fixture(),m={phase:'rally',winner:-1},hit={type:'hit',shot:'smash',q:.92};
  for(const extra of [{q:.7},{serve:true},{device:true},{feed:true}])h.A.crowd({...hit,...extra},m);
  h.A.crowd(hit,{...m,practice:true});
  assert.equal(h.plays.length,0);
  h.A.crowd(hit,m);h.A.crowd({...hit,save:true},m);
  h.A.crowd({type:'point',rally:2,kind:'winner'},m);
  assert.deepEqual(h.plays.map(p=>p.name),['cheer','applause']);
  h.advance(1900);
  h.A.crowd({type:'hit',q:.45,lowSave:true},m);
  h.A.crowd({type:'point',rally:10,kind:'winner'},m);
  assert.deepEqual(h.plays.slice(-2).map(p=>p.name),['cheer','cheer-big']);
  h.advance(2000);h.A.crowd({type:'point',rally:1},{winner:1,phase:'over'});
  assert.equal(h.plays.at(-1).name,'cheer-big');
  h.A.enabled=false;h.advance(2000);h.A.crowd(hit,m);assert.equal(h.plays.length,5);
  h.A.destroy();
});
