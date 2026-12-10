'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

test('home caps drawing without slowing the demo, and opaque and idle screens skip hidden work', t => {
  const rates = [], h = loadGame({ wxOverrides: { setPreferredFramesPerSecond: rate => rates.push(rate) } });
  const a = h.app, u = a.ui;
  t.after(() => a.destroy());
  let courts = 0, pages = 0, snapshots = 0;
  for (const [obj, name, count] of [[a.R, 'draw', () => courts++], [u, 'draw', () => pages++], [a.R, 'capture', () => snapshots++]]) {
    const paint = obj[name];
    obj[name] = function (...args) { count(); return paint.apply(this, args); };
  }
  const before = a.tickN;
  h.frames(60);
  assert.equal(rates.at(-1), 30);
  assert.equal(courts, 30);
  assert.equal(pages, 30);
  assert.ok(Math.abs(a.tickN - before - 120) <= 1);
  assert.equal(snapshots, courts, 'only the final physics step before drawing needs a snapshot');

  a.show('team');
  const demoTime = a.match.time;
  h.frames(60);
  assert.equal(courts, 30);
  assert.equal(a.match.time, demoTime);
  assert.equal(pages, 60, 'the character gallery still animates at 30 fps');

  a.show('settings'); h.frames(30);
  const stable = pages;
  h.frames(120);
  assert.equal(rates.at(-1), 15);
  assert.equal(pages, stable, 'settings waits for invalidation after the transition');
  assert.equal(a.match.time, demoTime);
  const setting = u.buttons.find(b => b.id === 'setting-haptics');
  const point = [[41, setting.x + setting.w / 2, setting.y + setting.h / 2]];
  h.touch('Start', point); h.frames();
  assert.ok(u.isPressed('setting-haptics'));
  h.touch('End', point); h.frames();
  assert.equal(a.settings.haptics, false);
  assert.ok(pages > stable, 'tapping a resting screen redraws it');
});

test('playing targets 60 fps and reduces only rendering quality under sustained load', t => {
  const rates = [], h = loadGame({ wxOverrides: { setPreferredFramesPerSecond: rate => rates.push(rate) } });
  const a = h.app, r = a.R;
  t.after(() => a.destroy());
  h.frames(150, 1000 / 30);
  assert.equal(r.quality, 1, '30 fps on the home screen is intentional');
  assert.equal(r.dpr, 3);
  a.setCourtMode('3d'); a.startLocal();
  h.frames(20);
  assert.equal(rates.at(-1), 60);
  const ticks = a.tickN;
  h.frames(120, 1000 / 35);
  assert.ok(Math.abs(a.tickN - ticks - 120 * 120 / 35) <= 1);
  assert.equal(rates.at(-1), 60);
  assert.equal(r.quality, 0);
  const lowDpr = Math.sqrt(1.15e6 / (r.W * r.H));
  assert.equal(r.dpr, lowDpr);
  h.frames(360);
  assert.equal(r.quality, 0);
  assert.equal(r.dpr, lowDpr);
  a.match.phase='rally';a.match.shuttle.live=false;a.smoothTime=26;
  h.frames(2);assert.equal(r.quality,0,'do not resize during a rally');
  a.match.phase='serve';h.frames(2);assert.equal(r.quality,1);assert.equal(r.dpr,3);
  assert.equal(r.reducedEffects,true,'allow time to measure load at full display resolution');
  a.lowerQuality(true);assert.equal(a.canRestoreDensity,false,'avoid repeated resolution changes');
});

test('offscreen caches build lazily and the frame callback is cancelled on hide', t => {
  const h = loadGame({ storage: new Map([['yuyue.settings', '{"venue":"arena"}']]) }), a = h.app, r = a.R;
  t.after(() => a.destroy());
  a.show('settings');
  a.setVenueSetting('neon');
  assert.equal(r.far, null);
  h.frames(30);
  assert.equal(r.far, null);
  a.setCourtMode('3d'); a.startLocal(); h.frames();
  assert.ok(r.court3D.background);
  assert.equal(r.far, null, '3D does not allocate the 2D court');
  const now = a.match.time;
  h.events.Hide();
  assert.equal(a.raf, null);
  const count = h.canvases.length;
  h.events.MemoryWarning(); h.frames(30);
  assert.equal(h.canvases.length, count);
  assert.equal(r.court3D.background, null);
  assert.equal(a.match.time, now);
  h.events.Show({}); h.frames();
  assert.equal(a.screen, 'pause');
  assert.equal(a.match.time, now);
  h.click('resume');
  assert.ok(r.court3D.background);
  assert.equal(r.dpr, Math.sqrt(1.15e6 / (r.W * r.H)));
  assert.ok(a.match.time > now);
});

test('phone display density is independent of court cache density and logical touch coordinates', t => {
  for (const [width,height,ratio] of [[852,393,3],[852,393,1],[852,393,1.5],[1366,1024,3]]) {
    const h=loadGame({width,height,windowInfo:{pixelRatio:ratio}}), {R:r,ui}=h.app;
    t.after(()=>h.app.destroy());
    const expected=Math.min(ratio,3,Math.sqrt(3.2e6/(width*height)));
    assert.equal(r.cv.width,Math.round(width*expected));
    assert.equal(r.cv.height,Math.round(height*expected));
    assert.equal(r.layer(()=>{}).width,Math.round(width*Math.min(expected,1.5)));
    const before=ui.point(245,180);
    h.app.lowerQuality();
    assert.deepEqual(ui.point(245,180),before);
    assert.ok(r.dpr<=ratio && r.dpr<=2);
    assert.equal(r.cv.width,Math.round(width*r.dpr));
    assert.equal(r.layer(()=>{}).width,Math.round(width*Math.min(r.dpr,1.25)));
  }
  const legacy=loadGame({windowInfo:{pixelRatio:undefined},wxOverrides:{getSystemInfoSync:()=>({pixelRatio:3})}});
  t.after(()=>legacy.app.destroy());
  assert.equal(legacy.app.R.dpr,3);
});

test('steady background music leaves the native volume alone', async t => {
  let writes = 0;
  const h = loadGame({ wxOverrides: {
    loadSubpackage({ success }) { success(); },
    createInnerAudioContext() {
      return { play() {}, stop() {}, destroy() {}, set volume(_) { if (/\/bgm-[^/]+\.mp3$/.test(this.src)) writes++; } };
    },
  } });
  t.after(() => h.app.destroy());
  await new Promise(resolve => setImmediate(resolve));
  h.frames(180);
  assert.ok(writes > 0);
  const steady = writes;
  h.frames(120);
  assert.equal(writes, steady);
});

test('story art is built only when displayed and unlocked CGs outside the scroll view stay lazy', t => {
  const h = loadGame(), a = h.app, y = h.YY;
  t.after(() => a.destroy());
  const built = art => Object.values(Object.getOwnPropertyDescriptors(art)).filter(entry => entry.value).length;
  assert.ok(built(y.STORY_ART) <= 1);
  assert.equal(built(y.STORY_CGS), 0);
  y.Profile.d.campaign.gallery = Object.keys(y.STORY_CGS);
  a.journalTab = 'gallery'; a.show('journal'); h.frames();
  const loaded = built(y.STORY_CGS);
  assert.ok(loaded > 0 && loaded < Object.keys(y.STORY_CGS).length);
  const canvases = h.canvases.length;
  h.frames(20);
  assert.equal(h.canvases.length, canvases);
  const region = a.ui.regions.find(r => r.id === 'cg-gallery');
  a.ui.scroll['cg-gallery'] = region.max; h.frames(2);
  assert.ok(built(y.STORY_CGS) > loaded);
  assert.ok(a.ui.storyImages.size <= 12);
});

test('moderate load relieves effects first and restores them after sustained smooth frames', t => {
  const h=loadGame(),a=h.app,r=a.R;
  t.after(()=>a.destroy());
  a.startAI('normal');h.frames(85,25);
  assert.equal(r.reducedEffects,true);
  assert.equal(r.quality,1);
  assert.equal(r.dpr,3);
  h.frames(600);
  assert.equal(r.reducedEffects,false);
  assert.equal(r.dpr,3);
});

test('court and control tiles are reused, invalidated on camera changes, and released on memory pressure',t=>{
  const h=loadGame(),a=h.app,r=a.R;
  t.after(()=>a.destroy());
  a.setCourtMode('2d');a.startAI('normal');h.frames(6);
  const button=a.ui.controls.find(c=>c.action==='jump');
  a.ui.g.globalAlpha=1;a.ui.controlFace(button,button.r,false,false,1);
  const net=r.flatNet,buttons=a.ui.faceTiles;
  assert.ok(net&&buttons.size);
  h.frames(8);assert.equal(r.flatNet,net);
  const resource=buttons.values().next().value;
  assert.ok([...a.ui.faceTiles.values()].includes(resource));
  r.netWob=.5;
  let live=0;const paint=r.paintNet;
  r.paintNet=function(...args){live++;return paint.apply(this,args);};
  h.frames(2);assert.ok(live>=1);assert.equal(r.flatNet,net);
  a.setCourtMode('3d');a.startAI('normal');h.frames(4);
  const view=r.court3D,tile=view.netSprite;
  assert.ok(tile);h.frames(3);assert.equal(view.netSprite,tile);
  a.settings.courtCamera='wide';h.frames(2);assert.notEqual(view.netSprite,tile);
  a.match.sk.netUp=1;h.frames(2);assert.ok(view.netSprite.raised);assert.notEqual(view.netSprite,tile);
  h.events.MemoryWarning();
  assert.equal(r.flatNet,null);assert.equal(view.netSprite,null);assert.equal(a.ui.faceTiles.size,0);
});

test('fading controls never create a new canvas for each opacity', t=>{
  const h=loadGame(),a=h.app,u=a.ui;t.after(()=>a.destroy());
  a.startAI('normal');h.frames(2);
  const b=u.controls.find(c=>c.action==='jump'),g=u.g;
  const before=h.canvases.length;
  for(let i=1;i<60;i++){g.globalAlpha=i/64;u.controlFace(b,b.r,false,false,1);}
  assert.equal(h.canvases.length,before);
  g.globalAlpha=1;u.controlFace(b,b.r,false,false,1);
  const warmed=h.canvases.length;u.controlFace(b,b.r,false,false,1);
  assert.equal(h.canvases.length,warmed);
});

test('old and invalid settings default to 120 FPS; each cap paces both courts independently of physics', t=>{
  for(const mode of ['2d','3d']){
    const storage=new Map([['yuyue.settings',JSON.stringify({courtMode:mode})]]);
    const h=loadGame({storage}),a=h.app;t.after(()=>a.destroy());
    assert.equal(a.settings.matchFps,120);
    for(const target of [120,60,90]){
      a.show('settings');h.click('match-fps-'+target);
      assert.equal(JSON.parse(storage.get('yuyue.settings')).matchFps,target);
      assert.equal(a.account.capture().settings.matchFps,target);
      a.startAI('normal');h.frames(12,1000/120);
      const tick=a.tickN,draw=a.render;
      let count=0;a.render=function(...args){count++;return draw.apply(this,args);};
      h.frames(120,1000/120);a.render=draw;
      assert.equal(count,target,mode+' render cap');
      assert.ok(Math.abs(a.tickN-tick-120)<=1,mode+' fixed physics');
    }
    const restart=loadGame({storage});assert.equal(restart.app.settings.matchFps,90);restart.app.destroy();
    assert.equal(h.YY.CloudSave.settings({matchFps:240}).matchFps,120);
  }
});

test('native sessions respect WeChat frame API limits while preserving the selected target after resume',t=>{
  const requested=[],storage=new Map([['yuyue.settings','{"matchFps":90}']]);
  const h=loadGame({storage,wxOverrides:{setPreferredFramesPerSecond:r=>requested.push(r)}}),a=h.app;t.after(()=>a.destroy());
  a.startAI('normal');h.frames();assert.equal(a.frameRate,90);assert.equal(requested.at(-1),60);
  h.events.Hide();h.events.Show({});h.frames(25);h.click('resume');h.frames(3);
  assert.equal(a.frameRate,90);assert.equal(requested.at(-1),60);assert.ok(requested.every(v=>v<=60));
});
