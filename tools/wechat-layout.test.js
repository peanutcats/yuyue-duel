'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const safeInsets = require('../minigame/src/safe-area');
const { loadGame } = require('./wechat-test-harness');

test('portrait safe-area coordinates reported in a landscape window reserve the notch without shrinking only the right side', () => {
  const v = safeInsets({ windowWidth: 844, windowHeight: 390, safeArea: { left: 0, top: 59, right: 390, bottom: 810 } });
  assert.deepEqual(v, { left: 59, right: 59, top: 0, bottom: 0, safeAreaSource: 'rotated' });
  // Previous code silently capped the right gap to 15% of 844, shifting
  // the page centre 63.3pt left, exactly the class of failure in the phone image.
  const h = loadGame({ windowInfo: { safeArea: { left: 0, top: 59, right: 390, bottom: 810 } } });
  const u = h.app.ui;
  assert.ok(Math.abs(u.originX + u.W * u.scale / 2 - 422) < .01);
  assert.ok(u.originX >= 59); assert.ok(u.W * u.scale > 720);
  h.click('tournament'); assert.equal(h.app.screen, 'tournament');
  h.click('back'); h.click('battle'); h.click('ai'); h.click('level-normal'); h.click('ai-start');
  const right = h.app.ui.controls.find(b => b.id === 'right');
  h.touch('Start', [[1, right.x, right.y]]); assert.equal(h.app.ctrlFor[0].move(), 1);
  h.touch('End', [[1, right.x, right.y]]); assert.equal(h.app.ctrlFor[0].move(), 0);
  h.app.destroy();
});

test('notch on either side, no safe area, and malformed safe areas keep every landscape page centred and tappable', () => {
  const cases = [
    { width: 667, height: 375, safeArea: null },
    { width: 844, height: 390, safeArea: { left: 47, top: 0, right: 844, bottom: 369 } },
    { width: 844, height: 390, safeArea: { left: 0, top: 0, right: 797, bottom: 369 } },
    { width: 932, height: 430, safeArea: { left: 0, top: 59, right: 430, bottom: 898 } },
    { width: 1024, height: 768, safeArea: { left: 0, top: 24, right: 1024, bottom: 748 } },
    { width: 844, height: 390, safeArea: { left: NaN, top: 999, right: 0, bottom: 0 } },
    { width: 844, height: 390, safeArea: { left: 0, top: 0, right: 300, bottom: 200 } },
  ];
  for (const { width, height, safeArea } of cases) {
    const h = loadGame({ width, height, windowInfo: { safeArea } }), u = h.app.ui;
    assert.ok(Math.abs(u.originX + u.W * u.scale / 2 - width / 2) < .01);
    assert.ok(u.originX >= 12 && u.W * u.scale > width * .75);
    for (const screen of ['menu', 'story', 'team', 'settings', 'help', 'friend']) {
      h.app.show(screen); h.frames();
      const left = u.originX + 20 * u.scale, right = width - (u.originX + (u.W - 20) * u.scale);
      assert.ok(Math.abs(left - right) < .01, `${width} ${screen} gutters`);
      for (const b of u.buttons.filter(b => !b.disabled && b.h > 0)) {
        assert.ok(b.x >= -1 && b.x + b.w <= u.W + 1 && b.y >= -1 && b.y + b.h <= u.H + 1, `${width} ${screen} ${b.id} bounds`);
      }
    }
    h.app.show('menu'); h.frames();
    const b = u.buttons.find(b => b.id === 'tournament');
    // Use raw device coordinates to check render/input transforms together.
    const touch = { identifier: 9, clientX: u.originX + (b.x + b.w / 2) * u.scale, clientY: u.originY + (b.y + b.h / 2) * u.scale };
    h.events.TouchStart({ changedTouches: [touch] }); h.events.TouchEnd({ changedTouches: [touch] });
    assert.equal(h.app.screen, 'tournament'); h.app.destroy();
  }
});

test('phone controls are reachable inward from screen edges, clear system gesture strip, and support simultaneous movement/jump/swing', () => {
  for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
    const h = loadGame({ width, height }); h.app.startAI('normal'); h.app.match.phase = 'rally'; h.frames();
    const u = h.app.ui, get = id => u.controls.find(b => b.id === id);
    const left = get('left'), right = get('right'), jump = get('jump'), clear = get('clear');
    assert.ok(u.originX + (left.x - left.r) * u.scale >= 70, 'pad no longer hugs the device edge');
    assert.ok(height - (u.originY + (left.y + left.r) * u.scale) >= 35, 'pad stays above home gesture edge');
    assert.equal(u.W - jump.x, 62, 'right cluster uses the new default');
    for (const b of u.controls.filter(b => b.action)) {
      assert.ok(b.x + b.hitR <= u.W, b.id + ' touch target fits inside the safe area');
    }
    assert.ok(left.r * u.scale >= 35, 'keep large finger target');
    h.touch('Start', [[1, right.x, right.y], [2, jump.x, jump.y], [3, clear.x, clear.y]]);
    assert.equal(h.app.ctrlFor[0].move(), 1);
    assert.deepEqual([...h.app.ctrlFor[0].drain()], ['jump', 'clear']);
    h.touch('Move', [[1, left.x, left.y]]); assert.equal(h.app.ctrlFor[0].move(), -1);
    h.resize(height, width); assert.equal(h.app.ctrlFor[0].move(), 0);
    h.resize(width, height); h.frames();
    assert.ok(Math.abs(h.app.ui.originX + h.app.ui.W * h.app.ui.scale / 2 - width / 2) < .01);
    h.app.destroy();
  }
});

test('a saved jump position keeps its old neighbours when a new default overlaps it', () => {
  const h = loadGame();
  try {
    const u = h.app.ui, layout = require('../minigame/src/control-layout');
    const groups = layout.groups(u.makeControls('solo', true));
    const jump = groups.find(g => g.id === 'jump');
    // Move jump into the gap between the old clear and smash buttons.
    const saved = { jump: layout.encode({ ...jump, x: u.W - 100, y: u.H - 64 }, u.W, u.H, 'solo') };
    const result = u.arrangedControls('solo', saved, true);
    assert.ok(result.fits && !result.adapted);
    assert.ok(Math.abs(result.groups.find(g => g.id === 'jump').x - (u.W - 100)) < .001);
    assert.equal(result.groups.find(g => g.id === 'clear').x, u.W - 182);
    assert.equal(u.arrangedControls('solo', {}, true).groups.find(g => g.id === 'clear').x, u.W - 158);
  } finally { h.app.destroy(); }
});

test('modal close buttons stay left of native controls and close only the top panel through real touches', () => {
  for(const [width,height]of[[667,375],[811,374],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,u=a.ui;
    try{
      const menu=h.YY.platform.viewport().nativeMenu;
      const check=()=>{
        for(const b of u.buttons.filter(b=>!b.disabled&&b.h>0&&b.id!=='modal-block')){
          const r={x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale,w:b.w*u.scale,h:b.h*u.scale};
          assert.ok(r.x+r.w<=menu.left||r.x>=menu.right||r.y+r.h<=menu.top||r.y>=menu.bottom,`${width}: ${b.id} overlaps native menu`);
        }
      };
      for(const screen of['menu','settings','battle','ai','friend','practice','story','account']){a.show(screen);h.frames();check();}
      a.show('ai');u.openKitPicker({char:'zhu',kit:h.YY.Profile.kit('zhu')});h.frames();check();
      assert.ok(u.buttons.find(b=>b.id==='kit-close').x<u.W*.2);
      h.click('pick-info-jiezou');h.click('skill-info-mode-3d');check();
      assert.ok(u.buttons.find(b=>b.id==='skill-info-close').x<u.W*.2);
      h.click('skill-info-close');assert.equal(u.info,null);assert.ok(u.picker,'returns to skill picker');
      h.click('kit-close');assert.equal(u.picker,null);assert.equal(a.screen,'ai');
      // Rotation recomputes the native reservation; neither close target is cached.
      u.openSkillInfo('tingyixia');h.resize(932,430);h.frames();h.click('skill-info-close');assert.equal(u.info,null);
    }finally{a.destroy();}
  }
});

test('missing, throwing or stale portrait capsule coordinates keep modal dismissal and header actions reachable',()=>{
  for(const getMenuButtonBoundingClientRect of[()=>null,()=>{throw Error('unavailable');},()=>({left:240,right:330,top:12,bottom:44}),()=>({left:NaN,right:800,top:0,bottom:40})]){
    const h=loadGame({wxOverrides:{getMenuButtonBoundingClientRect}});
    try{
      h.app.show('menu');h.frames();const u=h.app.ui,menu=h.YY.platform.viewport().nativeMenu,share=u.buttons.find(b=>b.id==='share-game');
      assert.ok(u.originX+(share.x+share.w)*u.scale<menu.left);
      h.app.show('team');u.openSkillInfo('jiezou');h.frames();h.click('skill-info-close');assert.equal(u.info,null);
    }finally{h.app.destroy();}
  }
});
