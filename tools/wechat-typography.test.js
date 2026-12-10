'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

// Model a Canvas that retains its previous font when it rejects a CSS shorthand.
function withStrictFonts(t, options) {
  const draws = [], rejected = [];
  const gradient = { addColorStop() {} };
  function createCanvas() {
    const canvas = { width: 1, height: 1 }, stack = [];
    let font = { text: '10px sans-serif', size: 10 };
    function measureText(text) {
      let width = 0;
      for (const c of String(text)) width += (c === ' ' ? .32 : c.codePointAt(0) < 128 ? .56 : 1) * font.size;
      return { width };
    }
    const ctx = new Proxy({
      canvas, measureText,
      get font() { return font.text; },
      set font(text) {
        const match = /^(?:italic )?(?:bold )?([1-9]\d*)px sans-serif$/.exec(text);
        if (match) font = { text, size: Number(match[1]) };
        else rejected.push(text);
      },
      save() { stack.push(font); },
      restore() { font = stack.pop(); },
      createLinearGradient() { return gradient; },
      createRadialGradient() { return gradient; },
      fillText(text) { draws.push({ text: String(text), font: font.text }); },
    }, { get: (target, key) => key in target ? target[key] : () => {} });
    canvas.getContext = () => ctx;
    return canvas;
  }
  const h = loadGame({ ...options, wxOverrides: { createCanvas } });
  t.after(() => h.app.destroy());
  return { ...h, draws, rejected };
}

test('skill atlas and scoreboard keep their intended sizes on strict phone canvases', t => {
  const viewports = [
    { width: 920, height: 438, windowInfo: { pixelRatio: 1 } },
    { width: 844, height: 390, safe: true },
    { width: 568, height: 320 },
  ];
  for (const viewport of viewports) {
    const { app: a, frames, draws, rejected } = withStrictFonts(t, viewport);
    const u = a.ui;
    const has = (text, font) => assert.ok(draws.some(d => d.text === text && d.font === font),
      `${viewport.width} ${text} at ${font}`);
    for (const mode of ['2d', '3d']) {
      a.show('team'); u.openSkillInfo('ganggan', mode);
      draws.length = 0; frames();
      has('果哥 · 技能图鉴', 'bold 20px sans-serif');
      has('装备交易所', 'bold 13px sans-serif');
      has('红包雨', 'bold 13px sans-serif');
      has('押这一分', 'bold 13px sans-serif');
      has('押这一分', 'bold 21px sans-serif');
      has('实战回放', 'bold 12px sans-serif');

      if (mode === '2d') {
        const rows = u.skillProseLayouts.get('skill-info').rows;
        assert.ok(rows.some(row => row.line.some(run => run.t.includes('200'))));
        assert.ok(rows.some(row => row.line.some(run => run.t.includes('300'))));
      }
      a.settings.courtMode = mode;
      a.startLocal(); draws.length = 0; a.render(0);
      const size = Math.round(a.R.scoreboardLayout().u * 1.28);
      has('0', `bold ${size}px sans-serif`);
    }
    assert.deepEqual(rejected, []);
  }
});

test('plain and rich text share whole-number wrapping and preserve the cached full text', t => {
  const { app: { ui: u }, draws } = withStrictFonts(t);
  u.draw();
  const plain = '上局获胜600、再得200金币。';
  const rich = '上局获胜{600}、再得<200>金币。';
  const copy = rows => Array.from(rows, row => row.map(run => run.t).join(''));
  const expected = ['上局获胜', '600、再', '得200金', '币。'];
  assert.deepEqual([...u.lines(plain, 40, 10)], expected);
  assert.deepEqual(copy(u.richLines(rich, 40, 10)), expected);
  assert.deepEqual([...u.lines('比例12.5%\n比分10:12', 32, 10)], ['比例', '12.5%', '比分', '10:12']);
  assert.deepEqual([...u.lines('1234567', 20, 10)], ['123', '456', '7']);
  assert.equal(u.measure('字', 14.5, 650), 15);
  assert.equal(u.measure('字', 21, 850), 21);

  const narrower = copy(u.richLines(rich, 40, 10));
  draws.length = 0;
  assert.equal(u.fitRich(rich, 0, 10, 50, 14, undefined, { size: 10, min: 10 }), false);
  assert.ok(draws.some(d => d.text.endsWith('…')));
  assert.deepEqual(copy(u.richLines(rich, 40, 10)), narrower);
});
