'use strict';
// Kinetic Court Surface primitives.
const T = Object.freeze({
  deep: '#060c16', panelHi: '#294663', panel: '#182c44', panelLo: '#0d1a2b',
  text: '#fff8ec', sub: '#d2e2f0', dim: '#a1bad0',
  gold: '#ffcf76', goldHi: '#ffebb3', goldLo: '#e2a03c', goldLip: '#996226',
  cyan: '#86dcff', green: '#9ee4b8', red: '#ff968b', purple: '#c8b5f8',
  // 象牙纸：教练便签专用
  paper: '#f8edd7', paperLo: '#ecdfc2', paperInk: '#193e3a', paperSub: '#3d5850', paperEdge: '#cfad70',
});

module.exports = function install(UI) {
  const P = UI.prototype;

  P.surfaceLayer = function (key, w, h, paint, maxRes = 1.5) {
    const store = this.surfaceLayers || (this.surfaceLayers = new Map());
    const res = Math.min(maxRes, Math.max(1, this.res?.() || 1));
    const id = key + '|' + Math.round(w) + 'x' + Math.round(h) + '|' + res;
    let cv = store.get(id);
    if (!cv) {
      cv = this.YY.platform.createCanvas();
      cv.width = Math.max(1, Math.ceil(w * res)); cv.height = Math.max(1, Math.ceil(h * res));
      const c = cv.getContext('2d');
      c.setTransform(res, 0, 0, res, 0, 0);
      const real = this.g;
      this.g = c;
      try { paint(); } finally { this.g = real; }
      if (store.size > 10) store.delete(store.keys().next().value);
      store.set(id, cv);
    }
    return cv;
  };

  P.inkPanel = function (x, y, w, h, opt = {}) {
    const r = opt.radius ?? 11, accent = opt.accent || T.gold, pad = 8;
    const cv = this.surfaceLayer('panel:' + [r, accent, opt.glow !== false, opt.court !== false, opt.spine || '', opt.glowAlpha ?? '', opt.rimAlpha ?? '', opt.rimWidth ?? ''].join(','), w + pad * 2, h + pad * 2, () => {
      const px = pad, py = pad;
      this.rect(px + 1, py + 6, w, h, 'rgba(2,6,14,.32)', r);
      this.rect(px + 1, py + 3, w, h, 'rgba(2,6,14,.24)', r);
      this.rect(px, py, w, h, this.grad(px, py, px + w * .7, py + h, [[0, T.panelHi], [.5, T.panel], [1, T.panelLo]]), r);
      const g = this.g;
      g.save();
      this.YY.rr(g, px + 1, py + 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
      const sheen = Math.min(h * .32, 30);
      g.fillStyle = this.grad(px, py, px, py + sheen, [[0, 'rgba(255,255,255,.085)'], [1, 'rgba(255,255,255,0)']]);
      g.fillRect(px, py, w, sheen);
      if (opt.glow !== false) {
        const halo = g.createRadialGradient(px + w * .12, py + h * .08, 0, px + w * .12, py + h * .08, Math.max(w, h) * .8);
        halo.addColorStop(0, this.alpha(accent, opt.glowAlpha ?? .11));
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = halo; g.fillRect(px, py, w, h);
      }
      if (opt.court !== false) {
        g.fillStyle = 'rgba(137,184,222,.030)';
        for (const [o, ww] of [[-.08, .13], [.34, .2], [.72, .1]]) {
          const sx = px + w * o, shift = w * .3;
          g.beginPath(); g.moveTo(sx, py + h); g.lineTo(sx + shift, py); g.lineTo(sx + shift + w * ww, py); g.lineTo(sx + w * ww, py + h); g.closePath(); g.fill();
        }
        g.fillStyle = 'rgba(154,205,240,.055)';
        for (const f of [.34, .62, .86]) g.fillRect(px, py + h * f, w, 1);
      }
      g.restore();
      this.rect(px, py, w, h, null, r, this.grad(px, py, px + w, py + h, [
        [0, this.alpha(accent, opt.rimAlpha ?? .5)], [.34, 'rgba(154,205,240,.22)'], [1, 'rgba(110,165,210,.10)'],
      ]), opt.rimWidth ?? 1.1);
      this.rect(px + r * .7, py + .8, Math.max(0, w - r * 1.4), 1, this.grad(px, 0, px + w, 0, [
        [0, this.alpha(accent, .6)], [.4, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)'],
      ]), 0);
      if (opt.spine) this.inkSpine(px, py, h, opt.spine === true ? accent : opt.spine);
    });
    this.g.drawImage(cv, x - pad, y - pad, w + pad * 2, h + pad * 2);
  };

  P.inkSpine = function (x, y, h, color = T.gold, inset = 9) {
    const g = this.g, top = y + inset, bot = y + h - inset, bw = 3.4;
    g.fillStyle = this.grad(x, top, x, bot, [[0, T.goldHi], [.3, color], [1, this.alpha(color, .16)]]);
    g.beginPath(); g.moveTo(x, top + 4); g.lineTo(x + bw, top); g.lineTo(x + bw, bot - 4); g.lineTo(x, bot); g.closePath(); g.fill();
  };

  P.inkInset = function (x, y, w, h, opt = {}) {
    const color = opt.color || T.gold;
    this.rect(x, y, w, h, opt.fill || 'rgba(8,17,30,.5)', opt.radius ?? 7, opt.stroke || 'rgba(154,205,240,.13)', 1);
    if (opt.bar !== false) this.rect(x + 1, y + 7, 2.6, Math.max(2, h - 14), color, 1.3);
  };

  P.inkTicks = function (x, y, w, h, color = 'rgba(154,205,240,.28)', len = 6, inset = 7) {
    const g = this.g;
    g.strokeStyle = color; g.lineWidth = 1; g.lineCap = 'round';
    g.beginPath();
    for (const dx of [0, 1]) for (const dy of [0, 1]) {
      const ax = dx ? x + w - inset : x + inset, ay = dy ? y + h - inset : y + inset;
      g.moveTo(ax + (dx ? -len : len), ay); g.lineTo(ax, ay); g.lineTo(ax, ay + (dy ? -len : len));
    }
    g.stroke();
  };

  P.inkStepper = function (x, y, w, items, opt = {}) {
    const n = items.length, gap = w / n, r = opt.r ?? 8.5, color = opt.color || T.gold;
    const current = items.findIndex(s => s.active);
    const filled = current < 0 ? (items.every(s => s.done) ? n - 1 : 0) : current;
    this.rect(x + gap * .5, y - .8, Math.max(0, w - gap), 1.6, 'rgba(154,205,240,.16)', 1);
    if (filled > 0) {
      this.rect(x + gap * .5, y - .8, gap * filled, 1.6, this.grad(x, 0, x + gap * filled, 0, [
        [0, this.alpha(color, .3)], [1, color],
      ]), 1);
    }
    items.forEach((s, i) => {
      const cx = x + gap * (i + .5);
      if (s.active) {
        const pulse = .5 + .5 * Math.sin(this.now * 3.2);
        this.circle(cx, y, r + 3 + pulse * 2.2, this.alpha(color, .12 + pulse * .1));
      }
      if (s.done) {
        this.circle(cx, y, r, this.grad(cx - r, y - r, cx + r, y + r, [[0, T.goldHi], [1, T.goldLo]]), this.alpha(T.goldHi, .9), 1);
        this.icon('check', cx, y + .3, r * 1.5, '#3a2a10');
      } else {
        this.circle(cx, y, r, s.active ? '#1b2f47' : '#111f31', s.active ? color : 'rgba(154,205,240,.28)', s.active ? 1.7 : 1.1);
        if (s.icon) this.icon(s.icon, cx, y, r * 1.15, s.active ? color : 'rgba(161,186,208,.62)');
      }
      if (s.label) this.text(s.label, cx, y + r + 10, opt.labelSize || 11, s.active ? color : s.done ? T.sub : T.dim, s.active ? 850 : 650, 'center', gap - 4);
    });
  };

  P.inkSheen = function (x, y, w, h, opt = {}) {
    const period = opt.period || 4.2, width = opt.width || Math.min(90, w * .34);
    const cycle = (this.now / period + (opt.offset || 0)) % 1;
    if (cycle > .3) return;
    const u = cycle / .3, sx = x - width + u * (w + width * 2);
    const g = this.g;
    g.save();
    this.YY.rr(g, x, y, w, h, opt.radius ?? 8);
    g.clip();
    g.fillStyle = this.grad(sx - width * .5, y, sx + width * .5, y + h, [
      [0, 'rgba(255,255,255,0)'], [.5, this.alpha(opt.color || T.goldHi, opt.alpha ?? .16)], [1, 'rgba(255,255,255,0)'],
    ]);
    g.beginPath(); g.moveTo(sx - width * .3, y); g.lineTo(sx + width * .5, y); g.lineTo(sx + width * .1, y + h); g.lineTo(sx - width * .7, y + h); g.closePath(); g.fill();
    g.restore();
  };
};
module.exports.T = T;
