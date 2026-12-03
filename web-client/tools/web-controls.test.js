'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Input, HumanCtrl } = require('../minigame/src/input');
const { keyBinding } = require('../js/web-controls');
const Y = require('./shared-game');

function fixture({ spatial = false, duo = false } = {}) {
  let playing = true, pauses = 0;
  const input = new Input({ onTouchStart() {}, onTouchEnd() {}, onTouchMove() {}, onTouchCancel() {} }, {
    point: (x, y) => ({ x, y }), playing: () => playing, pause: () => pauses++,
    keyBinding, keyboardAimPoint: () => ({ x: 100, y: 100 }), courtSwipe: Y.courtSwipe,
    courtStick: Y.courtStick, serveAt: (_, action) => action === 'clear' ? .35 : undefined,
  });
  const first = new HumanCtrl(true), second = new HumanCtrl(false);
  if (spatial) for (const [index, ctrl] of [first, second].entries()) {
    Object.assign(ctrl, { court3D: true, sharedCourt: duo, screenSign: 1, depthSign: index ? -1 : 1, courtAxes: Y.courtAxes });
  }
  input.setCtrls(duo ? [first, second] : [first], duo ? 'duo' : 'solo');
  input.setControls([
    { action: 'skill', player: 0, skillId: 'tianan', aim: 'vector', x: 450, y: 200, r: 30 },
    { action: 'skill2', player: 0, skillId: 'jiaoyan', aim: 'vector', x: 400, y: 250, r: 30 },
    { action: 'sketch', player: 0, skillId: 'suxieben' },
  ]);
  const key = (code, down = true, options = {}) => input.key({ code, ...options }, down);
  return { input, key, first, second, paused: () => pauses, stop() { playing = false; input.releaseAll(); } };
}

test('keyboard skills fire on the initial press, allow rapid recasts, and retain former keys', () => {
  const { input, key, first } = fixture();
  key('KeyD');
  key('KeyQ');
  key('KeyQ', true, { repeat: true });
  key('KeyQ', false);
  key('KeyQ');
  key('KeyE');
  key('KeyI');
  key('KeyO');
  key('KeyU');
  assert.deepEqual(first.drain(), ['skill', 'skill', 'skill2', 'skill', 'skill2', 'sketch']);
  assert.equal(first.move(), 1);
  key('KeyJ');
  assert.deepEqual(first.drain(), [{ btn: 'clear', serveAt: .35 }]);
  input.releaseAll();
  assert.equal(first.move(), 0);
});

test('modifier aim uses the shared swipe math, release queues once, and Escape or leaving play cancels', () => {
  const f = fixture(), { key, input, first } = f;
  key('KeyQ', true, { shiftKey: true });
  assert.deepEqual(first.drain(), []);
  input.steerKeyboardAim({ x: 134, y: 66 });
  key('KeyQ', false);
  key('KeyQ', false);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: { x: .5, y: .5 } }]);

  key('KeyQ', true, { shiftKey: true });
  key('Escape');
  key('KeyQ', false);
  assert.deepEqual(first.drain(), []);
  assert.equal(f.paused(), 0);
  key('Escape');
  assert.equal(f.paused(), 1);

  key('KeyE', true, { shiftKey: true });
  f.stop();
  key('KeyE', false);
  assert.deepEqual(first.drain(), []);
});

test('3D keyboard aiming matches the touch direction and same-device players use separate bindings', () => {
  const { input, key, first, second } = fixture({ spatial: true, duo: true });
  key('KeyW');
  key('ArrowDown');
  key('KeyQ', true, { shiftKey: true });
  input.steerKeyboardAim({ x: 152, y: 70 });
  key('KeyQ', false);
  assert.deepEqual(first.drain(), [{ btn: 'skill', aim: Y.courtSwipe(52, 30, 1, 1, true) }]);
  assert.ok(first.move() > 0 && second.move() > 0);
  key('Quote');
  key('Semicolon');
  key('Numpad3');
  assert.deepEqual(second.drain(), [{ btn: 'skill' }, { btn: 'skill2' }, { btn: 'smash' }]);
  assert.deepEqual(first.drain(), []);
});
