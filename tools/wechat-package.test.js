'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { loadGame } = require('./wechat-test-harness');
const root = path.resolve(__dirname, '..');

test('client packages exclude retired story and 3D runtimes', t => {
  const h = loadGame(); t.after(()=>h.app.destroy());
  const Y=h.YY, bundle=require('./build-web').webBundle();
  for(const id of ['Match3D','CourtView3D','StoryMatch','STAGES','CAMPAIGN'])assert.equal(Y[id],undefined);
  for(const id of ['story','campaign','scenes','court3d','court3d-ai','court3d-render','character-model3d']){
    assert.ok(!fs.existsSync(path.join(root,'minigame/shared',id+'.js')),id);
    assert.ok(!bundle.includes('"minigame/shared/'+id+'.js"'),id);
  }
  assert.equal(Y.createMatch({courtMode:'3d'}).courtMode||'2d','2d');
  assert.equal(Y.CloudSave.clean({settings:{courtMode:'3d'}}).settings.courtMode,'2d');
  assert.ok(!Y.Journey.lessons.includes('spatial'));
  for(const screen of ['battle','ai','practice','team','settings','tournament','matchmaking']){
    h.app.show(screen);h.app.ui.draw();
    assert.ok(!h.app.ui.buttons.some(b=>['story','court-mode-3d','reset-save'].includes(b.id)));
  }
});

test('WeChat project binds the supplied AppID and ships the current shared code and assets within budget', () => {
  const project = require('../project.config.json'), game = require('../minigame/game.json'), config = require('../minigame/config');
  assert.equal(project.appid, 'wx4c24e883bac82367'); assert.equal(project.appid, config.appId); assert.equal(project.compileType, 'game'); assert.equal(project.miniprogramRoot, 'minigame/'); assert.equal(game.deviceOrientation, 'landscape'); assert.equal(project.setting.urlCheck, true);
  assert.ok(!fs.existsSync(path.join(root, 'minigame/assets/skills')), 'native skills draw their shared vector paths');
  assert.ok(project.packOptions.ignore.some(rule => rule.type === 'file' && rule.value === 'build-manifest.json'));
  const manifest = require('../minigame/build-manifest.json');
  const sharedDir = path.join(root, 'minigame/shared');
  const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
  assert.deepEqual(Object.keys(manifest.packagedShared).sort(), [...Object.keys(manifest.shared), 'net-view'].sort());
  assert.deepEqual(fs.readdirSync(sharedDir).filter(file => file.endsWith('.js')).sort(),
    Object.keys(manifest.packagedShared).map(name => name + '.js').sort());
  for (const [name, hash] of Object.entries(manifest.shared)) {
    const source = fs.readFileSync(path.join(root, 'js', name + '.js'));
    assert.equal(sha256(source), hash, name + ': run npm run build:wechat');
  }
  for (const [name, hash] of Object.entries(manifest.packagedShared)) {
    const packaged = fs.readFileSync(path.join(sharedDir, name + '.js'));
    assert.equal(sha256(packaged), hash, name + ': packaged code must come from the build');
  }
  function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]); }
  const files = walk(path.join(root, 'minigame'));
  for (const file of files.filter(f => f.endsWith('.js'))) {
    const source = fs.readFileSync(file, 'utf8');
    for (const [, relative] of source.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
      assert.ok(relative.startsWith('.'), 'Unexpected external dependency: ' + relative);
      const target = path.resolve(path.dirname(file), relative + (relative.endsWith('.js') ? '' : '.js'));
      assert.ok(target.startsWith(path.join(root, 'minigame') + path.sep)); assert.ok(fs.existsSync(target));
    }
    assert.ok(!/eval\s*\(|new Function\s*\(/.test(source), 'Runtime compilation in ' + file);
  }
  const audioBank = require('../minigame/src/audio-bank');
  for (const kind of ['hit', 'perfect', 'power', 'touch', 'kill', 'mishit']) {
    assert.equal(audioBank[kind].root, undefined, kind + ' is available immediately');
    assert.equal(audioBank[kind + '-2'].root, 'court-foley');
    if (audioBank[kind + '-3']) assert.equal(audioBank[kind + '-3'].root, 'court-foley');
  }
  assert.equal(files.filter(f => /\.(wav|mp3)$/.test(f)).length, Object.keys(audioBank).length);
  for (const name of Object.keys(audioBank)) {
    const clip=audioBank[name];
    const data = fs.readFileSync(path.join(root, 'minigame',clip.src || (clip.root||'assets/audio')+'/'+name+(clip.format==='mp3'?'.mp3':'.wav')));
    if(clip.format==='mp3') {
      assert.equal(clip.channels,clip.group==='music'?2:1);
      assert.ok(data.includes(Buffer.from('Info')) || data.includes(Buffer.from('Xing')), name+' has MP3 timing metadata');
    }
    else {assert.equal(data.toString('ascii', 0, 4), 'RIFF');assert.equal(data.readUInt32LE(24), manifest.audio.sampleRate);}
    assert.equal(sha256(data), manifest.audio.files[name]);
  }
  assert.equal(manifest.voices,0);assert.equal(manifest.story,undefined);
  const roots=new Set(game.subpackages.map(p=>p.root));
  const scoreRoots=new Set(Object.values(audioBank).map(clip=>clip.root).filter(Boolean));
  const art=JSON.parse(fs.readFileSync(path.join(root,'assets/characters/painted/manifest.json'),'utf8'));
  const characterRoots=new Set(Object.values(art.characters).map(c=>c.package));
  assert.deepEqual([...roots].sort(),[...scoreRoots,...characterRoots].sort());
  for(const [id,c]of Object.entries(art.characters))for(const kind of ['portrait','avatar','rig','expression','idle',...(c.hair?['hair']:[])]){
    assert.ok(fs.readFileSync(path.join(root,'assets/characters/painted',id,kind+'.png')).equals(fs.readFileSync(path.join(root,'minigame',c.package,id,kind+'.png'))),id+'/'+kind+' has matching art on both hosts');
  }
  assert.ok(roots.has('summer-score'));
  for(const part of roots)assert.ok(fs.existsSync(path.join(root,'minigame',part,'game.js')),part+' entry');
  assert.ok(files.filter(f=>f.endsWith('.mp3')).every(f=>audioBank[path.basename(f,'.mp3')]?.format==='mp3'),'only current cues and music are packaged');
  assert.ok(!fs.existsSync(path.join(root,'minigame/src/voice-bank.js')));
  assert.ok(Object.keys(audioBank).every(id=>! /^(summer-|story-|bgm-story-|bgm-map$)/.test(id)));
  let main=0,total=0;const sizes={};
  for(const file of files){
    const relative=path.relative(path.join(root,'minigame'),file).split(path.sep).join('/');
    if(project.packOptions.ignore.some(rule=>rule.type==='file'&&relative===rule.value||rule.type==='folder'&&relative.startsWith(rule.value+'/')))continue;
    const size=fs.statSync(file).size,part=relative.split('/')[0];
    total+=size;if(roots.has(part))sizes[part]=(sizes[part]||0)+size;else main+=size;
  }
  assert.ok(main<4*1024*1024, `WeChat main package is ${main} bytes`);assert.ok(total<30*1024*1024);assert.ok(Object.values(sizes).every(n=>n<4*1024*1024));
});

test('tablet and compact landscape layouts keep controls inside safe bounds and separate touch hit circles', () => {
  for (const [width, height] of [[667, 375], [844, 390], [1024, 768], [1280, 720]]) {
    const h = loadGame({ width, height, safe: true });
    for (const mode of ['solo', 'duo']) {
      if (mode === 'duo') h.app.startLocal(); else h.app.startAI('normal');
      h.frames(); const controls = h.app.ui.controls;
      for (const b of controls) { assert.ok(b.x - b.r >= 0); assert.ok(b.y - b.r >= 0); assert.ok(b.x + b.r <= h.app.ui.W); assert.ok(b.y + b.r <= h.app.ui.H); }
      for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i], b = controls[j]; assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r, `${width} ${mode}: ${a.id}/${b.id} overlap`);
      }
    }
    h.app.destroy();
  }
});

test('local action prediction never changes authority snapshot, shuttle trajectory or scores', () => {
  const h = loadGame(), { YY } = h;
  const Prediction = require('../minigame/src/prediction')(YY, { serverTime: () => 10.05, rtt: .05 });
  const predictor = new Prediction(0), m = new YY.Match(); m.phase = 'rally';
  const snapshot = { nt: 10, ph: 'rally', sv: 1, st: 0, sg: 0, hs: 0, im: [0, 0], ack: [0, 0], pp: m.players, s: [0, 3, -2, 1] };
  const original = JSON.stringify(snapshot), view = { players: [{}, {}], score: [2, 3], shuttle: { x: 0, y: 3, vx: -2, vy: 1 } };
  predictor.snapshot(snapshot); predictor.input({ seq: 1, move: 1, presses: [{ id: 1, btn: 'jump' }] });
  predictor.apply(view, 1 / 60);
  assert.ok(view.players[0]); assert.equal(JSON.stringify(snapshot), original);
  assert.deepEqual(view.score, [2, 3]); assert.deepEqual(view.shuttle, { x: 0, y: 3, vx: -2, vy: 1 });
  h.app.destroy();
});
