'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Input, HumanCtrl } = require('../minigame/src/input');
const { keyBinding, keyAimDirection } = require('../js/web-controls');
const Y = require('./shared-game');

function fixture({ spatial = false, duo = false, mirror = false } = {}) {
  let playing = true, pauses = 0, now = 100;
  const input = new Input({ onTouchStart() {}, onTouchEnd() {}, onTouchMove() {}, onTouchCancel() {} }, {
    point: (x, y) => ({ x, y }), playing: () => playing, pause: () => pauses++,
    keyBinding, keyAimDirection, now: () => now, courtSwipe: Y.courtSwipe,
    courtStick: Y.courtStick, serveAt: (_, action) => action === 'clear' ? .35 : undefined,
  });
  const first = new HumanCtrl(true), second = new HumanCtrl(false);
  if (spatial) for (const [index, ctrl] of [first, second].entries()) {
    const screenSign = mirror ? -1 : 1;
    Object.assign(ctrl, { court3D: true, sharedCourt: duo, screenSign, depthSign: index ? -screenSign : screenSign, courtAxes: Y.courtAxes });
  }
  input.setCtrls(duo ? [first, second] : [first], duo ? 'duo' : 'solo');
  input.setControls([
    { action: 'skill', player: 0, skillId: 'tianan', aim: 'vector', x: 450, y: 200, r: 30 },
    { action: 'skill2', player: 0, skillId: 'jiaoyan', aim: 'vector', x: 400, y: 250, r: 30 },
    { action: 'sketch', player: 0, skillId: 'suxieben' },
    { action: 'skill', player: 1, skillId: 'fanshe', aim: 'vector', x: 750, y: 200, r: 30 },
  ]);
  const key = (code, down = true, options = {}) => input.key({ code, ...options }, down);
  const advance = (ms, frame = true) => { now += ms; if (frame) input.advanceKeyboardAim(now); };
  return { input, key, advance, first, second, paused: () => pauses, stop() { playing = false; input.releaseAll(); } };
}

test('I/O quick casts preserve movement and timed serves', () => {
  const { input, key, advance, first } = fixture();
  key('KeyD');
  key('KeyI');
  advance(85);
  key('KeyI', true, { repeat: true });
  assert.deepEqual(input.aimRecords(), []);
  assert.deepEqual(first.drain(), []);
  assert.equal(first.move(), 1);
  key('KeyI', false);
  for (const code of ['KeyI', 'KeyO', 'KeyV', 'KeyB']) {
    key(code);
    key(code, false);
  }
  for (const code of ['KeyQ', 'KeyE']) {
    key(code);
    advance(150);
    assert.deepEqual(input.aimRecords(), []);
    key(code, false);
  }
  key('KeyU');
  assert.deepEqual(first.drain(), ['skill', 'skill', 'skill2', 'skill', 'skill2', 'sketch']);
  assert.equal(first.move(), 1);
  key('KeyJ');
  assert.deepEqual(first.drain(), [{ btn: 'clear', serveAt: .35 }]);
  input.releaseAll();
  assert.equal(first.move(), 0);
});

test('a direction chord starts aiming immediately, supports fine adjustments, and consumes movement and jump', () => {
  const { input, key, advance, first } = fixture();
  key('KeyI');
  key('KeyD');
  assert.equal(first.move(), 0);
  const [aim] = input.aimRecords();
  assert.ok(aim.aim.x > 0);
  assert.equal(aim.aim.y, 0);
  const firstStep = aim.aim.x;
  advance(80);
  assert.ok(aim.aim.x > firstStep);

  key('KeyW');
  key('KeyW', false);
  key('KeyD', false);
  assert.ok(aim.aim.y > 0);
  const aimedUp = aim.aim;
  advance(300);
  assert.deepEqual(aim.aim, aimedUp);
  key('KeyS');
  advance(72, false);
  assert.deepEqual(first.drain(), []);
  key('KeyI', false);
  key('KeyI', false);
  assert.equal(input.aimRecords().length, 0);
  assert.ok(aim.aim.y < 0);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: aim.aim }]);
  key('KeyW');
  assert.deepEqual(first.drain(), ['jump']);
});

test('holding a skill takes over already-held directions, and releasing or cancelling restores movement', () => {
  const f = fixture(), { key, input, advance, first } = f;
  key('KeyD');
  key('KeyI');
  advance(160);
  assert.equal(first.move(), 0);
  assert.deepEqual(first.drain(), []);
  assert.ok(input.aimRecords()[0].aim.x > 0);
  key('KeyI', false);
  assert.equal(first.move(), 1);
  assert.equal(first.drain().length, 1);

  key('KeyI');
  advance(200);
  key('Escape');
  assert.equal(first.move(), 1);
  key('KeyI', true, { repeat: true });
  key('KeyI', false);
  assert.deepEqual(input.aimRecords(), []);
  assert.deepEqual(first.drain(), []);
  assert.equal(f.paused(), 0);
  key('Escape');
  assert.equal(f.paused(), 1);

  key('KeyO');
  advance(300);
  f.stop();
  key('KeyO', false);
  assert.deepEqual(first.drain(), []);
  assert.equal(first.move(), 0);
});

test('both 3D local players can aim independently in screen coordinates, with radial limits', () => {
  const { input, key, advance, first, second } = fixture({ spatial: true, duo: true });
  key('ArrowDown');
  key('KeyI');
  key('KeyW');
  assert.equal(first.move(), 0);
  assert.ok(second.move() > 0);
  key('Quote');
  key('ArrowLeft');
  assert.equal(Math.abs(second.move()), 0);
  assert.equal(second.strafe(), 0);
  advance(500);
  const [p1, p2] = input.aimRecords();
  assert.deepEqual(p1.aim, Y.courtSwipe(0, 68, 1, 1, true));
  assert.deepEqual(p2.aim, Y.courtSwipe(p2.dx, p2.dy, 1, -1, true));
  assert.ok(p2.dx < 0 && p2.dy < 0);
  assert.ok(Math.abs(Math.hypot(p2.dx, p2.dy) - 68) < 1e-10);

  key('KeyI', false);
  assert.ok(first.move() > 0);
  assert.equal(Math.abs(second.move()), 0);
  assert.deepEqual(input.aimRecords(), [p2]);
  key('Quote', false);
  assert.ok(first.move() > 0 && second.move() > 0);
  key('Semicolon');
  key('Numpad3');
  assert.deepEqual(second.drain(), [{ btn: 'skill', aim: p2.aim }, { btn: 'skill2' }, { btn: 'smash' }]);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: p1.aim }]);
});

test('3D aiming follows the mirrored view and a recentered aim uses the same default as its preview', () => {
  const { input, key, first } = fixture({ spatial: true, mirror: true });
  key('KeyI');
  key('KeyD');
  assert.deepEqual(input.aimRecords()[0].aim, Y.courtSwipe(20, 0, -1, -1));
  key('KeyD', false);
  key('KeyA');
  assert.equal(input.aimRecords()[0].aim, 0);
  key('KeyI', false);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: { x: 0, y: 0 } }]);
  assert.equal(first.strafe(), 1);
});

test('mobile skill dragging still uses touch displacement, and immediate recasts stay on keydown', () => {
  const { input, key, first } = fixture();
  const origin = { identifier: 1, x: 450, y: 200 };
  const target = { ...origin, x: 484, y: 166 };
  input.start([origin]);
  input.move([target]);
  assert.deepEqual(input.aimRecords()[0].aim, { x: .5, y: .5 });
  input.end([target], false);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: { x: .5, y: .5 } }]);
  input.controls[0].tangentRelease = true;
  key('KeyI');
  assert.deepEqual(input.aimRecords(), []);
  assert.deepEqual(first.drain(), ['skill']);
  key('KeyI', false);
  assert.deepEqual(first.drain(), []);
});

for(const spatial of [false,true])test('tournament pole charge is measured on touch and keyboard release in '+(spatial?'3D':'2D'),()=>{
  const {input,first,key,advance}=fixture({spatial});
  input.controls[0].skillId='shensuo';
  first.cupPole=true;
  const origin={identifier:1,x:450,y:200};
  input.start([origin]);advance(300);input.end([origin],false);
  assert.equal(first.drain()[0].cupHold,.3);
  key('KeyI');advance(300);key('KeyI',false);
  assert.equal(first.drain()[0].cupHold,.3);
  input.start([origin]);advance(299);input.end([origin],false);
  assert.equal(first.drain()[0].cupHold,undefined);
  input.start([origin]);advance(310);input.end([origin],true);
  assert.deepEqual(first.drain(),[]);
});
