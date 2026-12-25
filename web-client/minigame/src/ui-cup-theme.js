'use strict';
const surface = require('./ui-surface'), { styles, trophy } = require('./cup-art'), T = surface.T;

module.exports = function install(UI) {
  const P = UI.prototype, TAU = Math.PI * 2;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const easeOut = t => { const u = 1 - clamp01(t); return 1 - u * u * u; };

  P.cupStadium = function (venue, x, y, w, h, tone, opt = {}) {
    const pad = 8, left = opt.left ?? .38, slant = opt.slant ?? 5;
    const cv = this.surfaceLayer('stadium2:' + [venue, tone, left, slant].join(','), w + pad * 2, h + pad * 2, () => {
      const px = pad, py = pad, g = this.g;
      this.rect(px + 2, py + 6, w, h, 'rgba(2,6,14,.42)', 4);
      g.save();
      this.bladePath(px, py, w, h, slant, 0);
      g.clip();
      this.venuePreview(venue, px, py, w, h, 0);
      // Left-to-right readability veil
      g.fillStyle = this.grad(px, 0, px + w, 0, [
        [0, `rgba(7,17,28,${.95 - left * .10})`],
        [left, 'rgba(10,22,36,.74)'],
        [Math.min(.86, left + .34), 'rgba(12,26,40,.14)'],
        [1, 'rgba(9,20,33,.28)'],
      ]);
      g.fillRect(px, py, w, h);
      // Atmospheric top spotlight cone & bottom ground depth
      const beam = g.createRadialGradient(px + w * .72, py - h * .1, 4, px + w * .72, py + h * .38, Math.max(w, h) * .72);
      beam.addColorStop(0, this.alpha(tone, .20));
      beam.addColorStop(.55, this.alpha(tone, .05));
      beam.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = beam;
      g.fillRect(px, py, w, h);
      g.fillStyle = this.grad(0, py, 0, py + h, [[0, 'rgba(8,18,29,.22)'], [.46, 'rgba(8,18,29,0)'], [1, 'rgba(5,13,22,.86)']]);
      g.fillRect(px, py, w, h);
      // Top glass rim sheen
      g.fillStyle = this.grad(px, py, px, py + Math.min(h * .28, 28), [[0, 'rgba(255,255,255,.11)'], [1, 'rgba(255,255,255,0)']]);
      g.fillRect(px, py, w, Math.min(h * .28, 28));
      // Subtle court-angle geometric sheen ribbon
      g.fillStyle = 'rgba(255,255,255,.028)';
      g.beginPath();
      g.moveTo(px + w * .38, py); g.lineTo(px + w * .52, py);
      g.lineTo(px + w * .34, py + h); g.lineTo(px + w * .20, py + h);
      g.closePath();
      g.fill();
      g.restore();

      // Dual-tone crisp outer frame + glowing accent header bar
      this.bladePath(px, py, w, h, slant, 0);
      g.strokeStyle = this.grad(px, py, px + w, py + h, [
        [0, this.alpha(tone, .68)], [.45, 'rgba(154,205,240,.24)'], [1, this.alpha(tone, .32)],
      ]);
      g.lineWidth = 1.15;
      g.stroke();
      const barW = Math.min(92, w * .24);
      this.rect(px + slant, py, barW, 2.2, this.grad(px + slant, 0, px + slant + barW, 0, [[0, T.goldHi], [.4, tone], [1, this.alpha(tone, 0)]]), 0);
      this.inkTicks(px + slant + 4, py + 5, w - slant - 8, h - 10, this.alpha(tone, .26), 6, 3);
    });
    this.g.drawImage(cv, x - pad, y - pad, w + pad * 2, h + pad * 2);
  };

  P.cupAward = function (id, cx, cy, size, earned = true) {
    const g = this.g, st = styles[id] || styles.masters;
    const tone = earned ? st.mid : '#8197a8', hi = earned ? st.light : '#b8cbd8';
    const still = !!this.P.web?.reducedMotion?.();
    const r = size * .72, pulse = still ? .5 : .5 + .5 * Math.sin(this.now * 2.4);

    // Volumetric soft radial halo + subtle spotlight wash
    const glow = g.createRadialGradient(cx, cy - size * .06, 0, cx, cy, r * (1.06 + pulse * .07));
    glow.addColorStop(0, this.alpha(hi, earned ? .28 + pulse * .08 : .10));
    glow.addColorStop(.45, this.alpha(tone, earned ? .18 + pulse * .05 : .06));
    glow.addColorStop(1, this.alpha(tone, 0));
    g.fillStyle = glow;
    g.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 2.4);

    // Stepped museum plinth with illuminated metallic top surface
    const floor = cy + size * .412;
    // Soft floor pool glow beneath podium
    const pool = g.createRadialGradient(cx, floor + 4, 2, cx, floor + 4, size * .64);
    pool.addColorStop(0, this.alpha(tone, earned ? .32 : .12));
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool;
    g.beginPath(); g.ellipse(cx, floor + 4, size * .64, Math.max(4, size * .10), 0, 0, TAU); g.fill();

    // Tier 1 illuminated lip
    this.rect(cx - size * .37, floor, size * .74, 3.2,
      this.grad(cx - size * .37, 0, cx + size * .37, 0, [[0, this.alpha(tone, .35)], [.5, hi], [1, this.alpha(tone, .35)]]), 1.2);
    // Tier 2 beveled riser
    this.rect(cx - size * .44, floor + 3.8, size * .88, 5.2,
      this.grad(cx - size * .44, floor + 4, cx + size * .44, floor + 9, [[0, '#162838'], [.5, '#274258'], [1, '#122232']]), 1.5, this.alpha(tone, .32), .7);
    // Tier 3 wide base
    this.rect(cx - size * .52, floor + 9.6, size * 1.04, 6.2,
      this.grad(cx - size * .52, floor + 10, cx + size * .52, floor + 16, [[0, '#0f1e2d'], [.5, '#1c3246'], [1, '#0b1622']]), 1.5, this.alpha(tone, .22), .7);
    // Specular baseline
    this.rect(cx - size * .58, floor + 16.5, size * 1.16, 1,
      this.grad(cx - size * .58, 0, cx + size * .58, 0, [[0, 'rgba(255,255,255,0)'], [.5, this.alpha(hi, earned ? .58 : .28)], [1, 'rgba(255,255,255,0)']]), 0);

    trophy(this, id, cx, cy, size, earned);

    // Rising ambient sparkles on hero-sized earned trophies
    if (earned && size >= 58 && !still) {
      for (let i = 0; i < 6; i++) {
        const seed = ((i * 2971 + 43) % 100) / 100;
        const u = (this.now * (.22 + seed * .14) + seed) % 1;
        const sx = cx + Math.sin(seed * 20 + this.now * 1.1) * size * (.32 + seed * .16);
        const sy = floor - u * size * .92;
        this.cupSpark(sx, sy, (1.8 + seed * 1.8) * Math.sin(u * Math.PI), i % 2 ? hi : tone, Math.sin(u * Math.PI) * .62);
      }
    }
  };

  P.cupFormatGlyph = function (id, x, y, size, color) {
    const g = this.g, s = size / 24;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1.55;
    const bar = (bx, by, bw, bh) => { g.beginPath(); g.rect(bx, by, bw, bh); g.fill(); };
    const link = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y1); g.lineTo(x2, y2); g.stroke(); };
    if (id === 'trial') {
      g.beginPath(); g.moveTo(-10, 0); g.lineTo(-2, -7); g.lineTo(8, 0); g.lineTo(-2, 7); g.closePath(); g.stroke();
      for (const [xx, yy] of [[-10, 0], [-2, -7], [-2, 7], [8, 0]]) { g.beginPath(); g.arc(xx, yy, 2.4, 0, TAU); g.fill(); }
    } else if (id === 'groups') {
      for (const side of [-1, 1]) {
        this.YY.rr(g, side * 6.5 - 4.5, -9, 9, 11, 2); g.stroke();
        for (const [dx, dy] of [[-2, -5.5], [2, -5.5], [-2, -1.5], [2, -1.5]]) { g.beginPath(); g.arc(side * 6.5 + dx, dy, 1.15, 0, TAU); g.fill(); }
      }
      link(-6.5, 2.5, 0, 8); link(6.5, 2.5, 0, 8); bar(-3.5, 7, 7, 3);
    } else {
      const levels = id === 'sixteen' ? 4 : 3, rows = 2 ** (levels - 1), colX = [-11, -3.5, 3.5, 10].slice(0, levels), bw = 4.6, bh = Math.min(3.4, 17 / rows);
      for (let d = 0; d < levels; d++) {
        const n = rows >> d, step = 18 / n;
        for (let i = 0; i < n; i++) {
          const cy = -9 + step * (i + .5);
          bar(colX[d], cy - bh / 2, bw, bh);
          if (d < levels - 1) link(colX[d] + bw, cy, colX[d + 1] - 1.5, -9 + (18 / (n >> 1)) * (Math.floor(i / 2) + .5));
        }
      }
    }
    g.restore();
  };

  P.cupCrownEmblem = function (cx, cy, size, color = T.goldHi) {
    const g = this.g, s = size / 28;
    g.save(); g.translate(cx, cy); g.scale(s, s);
    // Subtle luminous medallion
    const gl = g.createRadialGradient(0, -1, 0, 0, 0, 14);
    gl.addColorStop(0, this.alpha(color, .28));
    gl.addColorStop(1, this.alpha(color, 0));
    g.fillStyle = gl;
    g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill();
    g.strokeStyle = this.alpha(color, .52); g.lineWidth = 1.05;
    g.beginPath(); g.arc(0, 0, 12.5, 0, TAU); g.stroke();
    // Three-plume feather crown
    g.fillStyle = this.grad(0, -11, 0, 8, [[0, '#fffdf2'], [.44, color], [1, T.goldLo]]);
    g.beginPath();
    g.moveTo(-9, 4.2); g.lineTo(-10.8, -5.8); g.lineTo(-4.4, -1.2); g.lineTo(0, -11);
    g.lineTo(4.4, -1.2); g.lineTo(10.8, -5.8); g.lineTo(9, 4.2); g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(122,74,16,.45)'; g.lineWidth = .7; g.stroke();
    // Center bright facet
    g.fillStyle = this.alpha('#fffdf2', .82);
    g.beginPath(); g.moveTo(0, -9.5); g.lineTo(2.1, -1.2); g.lineTo(0, 2.6); g.lineTo(-2.1, -1.2); g.closePath(); g.fill();
    // Jewel tip dots
    g.fillStyle = '#fffdf2';
    for (const [jx, jy] of [[0, -11.4], [-10.8, -6.2], [10.8, -6.2]]) {
      g.beginPath(); g.arc(jx, jy, 1.15, 0, TAU); g.fill();
    }
    this.rect(-8.6, 5.5, 17.2, 2.6, this.grad(-8.6, 0, 8.6, 0, [[0, T.goldLo], [.5, '#fff6d8'], [1, T.goldLo]]), 1.3);
    g.restore();
  };

  P.cupActProgress = function (x, y, w, done, active) {
    const g = this.g, still = !!this.P.web?.reducedMotion?.();
    const tones = ['#9ee4b8', '#86dcff', '#ffcf76'];
    const gap = w / 9, r = Math.min(3.9, gap * .28), bossR = r + 2;
    const cxOf = i => x + gap * (i + .5);

    // Sleek recessed track capsule
    this.rect(x + 1, y - 9, w - 2, 18, 'rgba(7,16,28,.56)', 9, 'rgba(154,205,240,.14)', .9);

    for (let a = 0; a < 3; a++) {
      const x0 = cxOf(a * 3), x1 = cxOf(a * 3 + 2);
      this.rect(x0, y - 1, x1 - x0, 2, this.alpha(tones[a], .24), 1);
      if (a < 2) {
        const bx0 = x1 + bossR + 2, bx1 = cxOf((a + 1) * 3) - r - 2;
        if (bx1 > bx0) this.rect(bx0, y - .6, bx1 - bx0, 1.2, 'rgba(154,205,240,.16)', 1);
      }
    }
    if (done > 0) {
      const x0 = cxOf(0), x1 = cxOf(Math.min(done, 8));
      this.rect(x0, y - 1.2, Math.max(0, x1 - x0), 2.4,
        this.grad(x0, 0, x1, 0, [[0, tones[0]], [.5, tones[1]], [1, T.goldHi]]), 1.2);
    }
    for (let i = 0; i < 9; i++) {
      const cx = cxOf(i), act = Math.floor(i / 3), col = tones[act], boss = i % 3 === 2;
      const cleared = i < done, cur = i === active;
      if (cur) {
        const p = still ? .5 : .5 + .5 * Math.sin(this.now * 3.4);
        this.circle(cx, y, (boss ? bossR : r) + 3.4 + p * 2.1, this.alpha(col, .16 + p * .18));
      }
      if (boss) {
        g.save(); g.translate(cx, y); g.rotate(Math.PI / 4);
        const s = bossR * .86;
        if (cleared) {
          this.rect(-s, -s, s * 2, s * 2, this.grad(-s, -s, s, s, [[0, '#fff7da'], [1, T.goldLo]]), 1.3, T.goldHi, 1.1);
        } else if (cur) {
          this.rect(-s, -s, s * 2, s * 2, '#1a2f48', 1.3, col, 1.8);
          this.circle(0, 0, 1.8, T.goldHi);
        } else {
          this.rect(-s, -s, s * 2, s * 2, '#0e1b2c', 1.3, this.alpha(col, .5), 1.1);
        }
        g.restore();
      } else {
        if (cleared) this.circle(cx, y, r, col, this.alpha('#fff8ec', .82), .9);
        else if (cur) {
          this.circle(cx, y, r + .6, '#182c44', col, 1.8);
          this.circle(cx, y, r * .44, '#fff8ec');
        } else {
          this.circle(cx, y, r, '#0e1b2c', 'rgba(154,205,240,.32)', 1);
        }
      }
    }
  };

  P.cupProgress = function (x, y, w, total, done, active, color = T.gold) {
    if (total === 9) { this.cupActProgress(x, y, w, done, active); return; }
    const gap = w / total, r = Math.min(4.4, gap * .34);
    this.rect(x + gap * .5, y - 1, Math.max(0, w - gap), 2, 'rgba(154,205,240,.18)', 1);
    if (done > 0) {
      const span = gap * Math.min(done, Math.max(0, total - 1));
      this.rect(x + gap * .5, y - 1, span, 2, this.grad(x, 0, x + span, 0, [[0, this.alpha(color, .4)], [1, T.goldHi]]), 1);
    }
    for (let i = 0; i < total; i++) {
      const cx = x + gap * (i + .5);
      if (i < done) this.circle(cx, y, r, color, this.alpha(T.goldHi, .92), 1);
      else if (i === active) {
        const p = .5 + .5 * Math.sin(this.now * 3.2);
        this.circle(cx, y, r + 2.6 + p * 1.8, this.alpha(color, .18 + p * .15));
        this.circle(cx, y, r, '#1b2f47', color, 1.7);
        this.circle(cx, y, r * .4, '#fff8ec');
      } else this.circle(cx, y, r, '#111f31', 'rgba(154,205,240,.32)', 1.1);
    }
  };

  P.cupVersus = function (x, y, w, label, mine, theirs, opt = {}) {
    const color = opt.color || T.gold, total = Math.max(1, mine + theirs), size = opt.size || 11.5;
    const mineW = w * mine / total, tail = ' / ' + theirs, tailW = this.measure(tail, size, 650), by = y + (opt.gap || 11);
    const leads = mine > theirs;
    this.text(label, x, y, size, T.dim, 650, 'left', w * .5);
    this.text(String(mine), x + w - tailW, y, size + 1.5, leads ? T.goldHi : T.text, 850, 'right');
    this.text(tail, x + w, y, size, T.dim, 650, 'right');
    this.rect(x, by, w, 4.2, 'rgba(10,22,36,.72)', 2.1, 'rgba(154,205,240,.14)', .7);
    if (theirs > 0) {
      const tw = Math.max(0, w - mineW - 2);
      if (tw > 2) this.rect(x + mineW + 2, by + .5, tw, 3.2, 'rgba(134,220,255,.22)', 1.6);
    }
    if (mineW > 0) {
      const mw = Math.max(4, mineW);
      this.rect(x, by, mw, 4.2,
        this.grad(x, 0, x + mw, 0, [[0, this.alpha(color, .5)], [.75, color], [1, leads ? T.goldHi : color]]), 2.1);
      if (leads && mw > 8) this.circle(x + mw - 2, by + 2.1, 2.2, '#fff8ec');
    }
  };

  P.cupFormatTile = function (id, name, x, y, w, h, selected, pressed, badge, sub) {
    const g = this.g, accent = selected ? T.gold : T.cyan, still = !!this.P.web?.reducedMotion?.();
    const dy = pressed ? 1 : 0;
    g.save();
    g.translate(0, dy);
    // Soft elevation shadow
    if (!pressed) this.rect(x + 1, y + 4, w, h, 'rgba(2,6,14,.36)', 10);
    // Card body gradient
    const bg = selected
      ? this.grad(x, y, x + w * .7, y + h, [[0, 'rgba(62,48,24,.88)'], [.52, 'rgba(30,36,48,.88)'], [1, 'rgba(12,22,36,.94)']])
      : pressed
        ? this.grad(x, y, x + w * .7, y + h, [[0, 'rgba(32,56,78,.88)'], [1, 'rgba(12,24,38,.92)']])
        : this.grad(x, y, x + w * .7, y + h, [[0, 'rgba(22,40,59,.84)'], [1, 'rgba(9,19,32,.90)']]);
    this.rect(x, y, w, h, bg, 10,
      selected ? this.grad(x, y, x + w, y + h, [[0, T.goldHi], [.5, this.alpha(T.gold, .78)], [1, this.alpha(T.gold, .38)]])
        : 'rgba(154,205,240,.20)',
      selected ? 1.65 : 1);

    g.save();
    this.YY.rr(g, x + 1, y + 1, w - 2, h - 2, 9);
    g.clip();
    // Top glass highlight
    g.fillStyle = this.grad(x, y, x, y + Math.min(26, h * .34), [[0, selected ? 'rgba(255,244,210,.14)' : 'rgba(255,255,255,.07)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(x, y, w, Math.min(26, h * .34));
    // Subtle decorative watermark of the format glyph in bottom-right corner
    g.save();
    g.globalAlpha *= selected ? .13 : .07;
    const wmSize = Math.min(w, h) * .68;
    if (id === 'trial') this.cupCrownEmblem(x + w - wmSize * .26, y + h - wmSize * .24, wmSize, accent);
    else this.cupFormatGlyph(id, x + w - wmSize * .32, y + h - wmSize * .32, wmSize, accent);
    g.restore();

    if (selected) {
      const gl = g.createRadialGradient(x + w * .24, y + h * .30, 0, x + w * .24, y + h * .30, Math.max(w, h) * .78);
      gl.addColorStop(0, this.alpha(T.gold, .26)); gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.fillRect(x, y, w, h);
      this.rect(x + 8, y, w - 16, 2.4, this.grad(x, 0, x + w, 0, [[0, T.goldHi], [.6, T.gold], [1, 'rgba(255,207,118,0)']]), 1);
      if (!still) this.inkSheen(x, y, w, h, { radius: 10, period: 4.4, alpha: .16, width: Math.min(68, w * .48) });
    }
    g.restore();

    if (selected) this.inkTicks(x + 4, y + 4, w - 8, h - 8, this.alpha(T.goldHi, .42), 5, 3);

    // Icon medallion
    const gx = x + 28, gy = y + Math.min(29, h * .32);
    this.circle(gx, gy, 18, this.alpha(accent, selected ? .10 : .04), this.alpha(accent, selected ? .26 : .10), .9);
    this.circle(gx, gy, 14.8,
      this.grad(gx - 14, gy - 14, gx + 14, gy + 14, [[0, this.alpha(accent, selected ? .30 : .14)], [1, 'rgba(7,16,28,.86)']]),
      this.alpha(accent, selected ? .78 : .32), 1.15);
    if (id === 'trial') this.cupCrownEmblem(gx, gy, 21, selected ? T.goldHi : T.gold);
    else this.cupFormatGlyph(id, gx, gy, 18.5, selected ? T.goldHi : this.alpha(T.cyan, .88));

    // Top-right badge or check seal
    if (badge) {
      const bw = this.measure(badge, 9.5, 850) + 12;
      this.rect(x + w - bw - 9, y + 9, bw, 17,
        selected ? this.grad(x + w - bw - 9, y + 9, x + w - 9, y + 26, [[0, T.goldHi], [1, T.goldLo]]) : this.alpha(T.gold, .16),
        8.5, this.alpha(T.goldHi, selected ? .9 : .62), .9);
      this.text(badge, x + w - bw / 2 - 9, y + 17.8, 9.5, selected ? '#2c1e08' : T.goldHi, 850, 'center');
    } else if (selected) {
      this.circle(x + w - 16, y + 16, 7.5, this.grad(x + w - 23, y + 9, x + w - 9, y + 23, [[0, T.goldHi], [1, T.goldLo]]), 'rgba(58,42,16,.55)', 1);
      this.icon('check', x + w - 16, y + 16.4, 9, '#3a2a10');
    }

    const nameY = sub ? y + h - 32 : y + h - 20;
    this.text(name, x + 14, nameY, Math.min(16, w * .125), selected ? T.goldHi : T.text, 850, 'left', w - 26);
    if (sub) this.text(sub, x + 14, y + h - 13.5, Math.min(10.5, w * .082), selected ? this.alpha(T.goldHi, .85) : T.dim, 650, 'left', w - 26);
    g.restore();
  };

  P.cupRays = function (cx, cy, r, alpha, rot = 0, color = T.goldHi) {
    if (alpha <= 0) return;
    const g = this.g;
    g.save(); g.translate(cx, cy); g.rotate(rot); g.globalAlpha *= alpha;
    for (let i = 0; i < 12; i++) {
      g.rotate(TAU / 12);
      const spread = i % 2 === 0 ? .10 : .055;
      g.fillStyle = this.grad(0, 0, r, 0, [[0, this.alpha(color, i % 2 === 0 ? .60 : .36)], [1, this.alpha(color, 0)]]);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(r, -r * spread); g.lineTo(r, r * spread); g.closePath(); g.fill();
    }
    g.restore();
  };

  P.cupConfetti = function (x, y, w, h, life, count = 38) {
    if (life <= 0 || life > 3.6) return;
    const g = this.g, fade = clamp01((3.6 - life) / .85);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = 0; i < count; i++) {
      const rnd = ((i * 9301 + 49297) % 233280) / 233280, t = life - rnd * .72;
      if (t <= 0) continue;
      const py = y - 12 + t * (h * .46 + rnd * 42);
      if (py > y + h + 10) continue;
      g.save();
      g.globalAlpha = fade * (.55 + rnd * .45);
      g.translate(x + ((i * 73 + 13) % 101) / 101 * w + Math.sin(t * 2.5 + i) * 10, py);
      g.rotate(i * 1.7 + t * (2 + rnd * 3.2));
      const col = [T.gold, T.cyan, '#fff8ec', T.goldHi, T.green][i % 5];
      if (i % 4 === 0) this.cupSpark(0, 0, 3.6, col, 1);
      else this.rect(-1.6, -3.6, 3.2, 7.2, col, .6);
      g.restore();
    }
    g.restore();
  };

  P.cupCrownShow = function (x, y, w, h, id, t) {
    const g = this.g, cx = x + w * .75, cy = y + h * .52, size = Math.min(h * .72, w * .41);
    const rise = easeOut((t - .16) / .85), fl = clamp01(1 - t / .42);
    g.save(); this.bladePath(x, y, w, h, 5, 0); g.clip();
    this.cupRays(cx, cy, Math.max(w, h) * .80, .38 * easeOut((t - .12) / .7), t * .22);
    this.cupAward(id, cx, cy + (1 - rise) * 34, size * (.72 + rise * .28), true);
    this.cupConfetti(x, y, w, h, t - .45);
    if (fl > 0) { g.fillStyle = this.alpha('#fff8ec', fl * .5); g.fillRect(x, y, w, h); }
    g.restore();
  };

  P.cupEliminatedShow = function (x, y, w, h, t, label) {
    const g = this.g, close = t < .26 ? easeOut(t / .26) : t < .5 ? 1 : 1 - easeOut((t - .5) / .4), stampT = t - .34, fall = (t - .5) / 2.4;
    g.save(); this.bladePath(x, y, w, h, 5, 0); g.clip();
    g.fillStyle = `rgba(8,14,24,${.38 * easeOut(t / .6)})`; g.fillRect(x, y, w, h);
    if (close > 0) {
      const bar = h * .34 * close;
      g.fillStyle = 'rgba(4,9,16,.94)'; g.fillRect(x, y, w, bar); g.fillRect(x, y + h - bar, w, bar);
      g.fillStyle = this.alpha(T.gold, .5 * close); g.fillRect(x, y + bar - 1, w, 1); g.fillRect(x, y + h - bar, w, 1);
    }
    if (stampT > 0) {
      const k = easeOut(stampT / .28), sc = 2.1 - k * 1.1, sh = stampT < .5 ? Math.sin(stampT * 46) * (1 - stampT / .5) * 2.4 : 0, sw = Math.min(w * .44, 128), sH = 44;
      g.save(); g.translate(x + w * .70 + sh, y + h * .24); g.rotate(-.09); g.scale(sc, sc); g.globalAlpha = clamp01(stampT / .16);
      this.rect(-sw / 2, -sH / 2, sw, sH, 'rgba(10,18,30,.85)', 7, this.alpha(T.cyan, .78), 1.8);
      this.rect(-sw / 2 + 4, -sH / 2 + 4, sw - 8, sH - 8, null, 5, this.alpha(T.cyan, .34), 1);
      this.text(label, 0, .5, 22, T.cyan, 900, 'center', sw - 16);
      g.restore();
    }
    if (fall > 0 && fall < 1) { g.save(); g.globalAlpha = clamp01(1.15 - fall) * .9; this.shuttle(x + w * .3 + Math.sin(fall * 5.2) * 16, y - 18 + fall * (h + 30), 40, 1); g.restore(); }
    g.restore();
  };

  P.cupAdvanceShow = function (x, y, w, h, t) {
    const g = this.g, sweep = clamp01(t / .75), ring = clamp01((t - .1) / .7);
    if (sweep >= 1) return;
    g.save(); this.bladePath(x, y, w, h, 5, 0); g.clip();
    const by = y + h - sweep * (h + 64);
    g.fillStyle = this.grad(0, by, 0, by + 64, [[0, 'rgba(255,207,118,0)'], [.55, this.alpha(T.goldHi, .30)], [1, 'rgba(255,207,118,0)']]);
    g.fillRect(x, by, w, 64);
    if (ring > 0 && ring < 1) {
      g.strokeStyle = this.alpha(T.goldHi, (1 - ring) * .68); g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(x + w * .5, y + h * .86, w * (.2 + ring * .36), 8 + ring * 13, 0, 0, TAU); g.stroke();
    }
    g.restore();
  };

  P.cupSpark = function (x, y, s, color = T.goldHi, alpha = 1) {
    if (alpha <= .01 || s <= .3) return;
    const g = this.g;
    g.save(); g.globalAlpha *= alpha; g.fillStyle = color; g.translate(x, y);
    g.beginPath();
    g.moveTo(0, -s); g.lineTo(s * .26, -s * .26); g.lineTo(s, 0); g.lineTo(s * .26, s * .26);
    g.lineTo(0, s); g.lineTo(-s * .26, s * .26); g.lineTo(-s, 0); g.lineTo(-s * .26, -s * .26);
    g.closePath(); g.fill();
    g.restore();
  };

  P.cupVaultBackdrop = function (x, y, w, h, openT = 9) {
    const g = this.g, cx = x + w * .5, still = this.P.web?.reducedMotion?.();
    const open = still ? 1 : easeOut(clamp01(openT / .58)), pulse = still ? .5 : .5 + .5 * Math.sin(this.now * 2.1);
    g.save();
    this.YY.rr(g, x, y, w, h, 12);
    g.clip();
    // Imperial vault backdrop
    g.fillStyle = this.grad(x, y, x, y + h, [[0, '#241c12'], [.42, '#171a26'], [1, '#09101a']]);
    g.fillRect(x, y, w, h);
    // Overhead celestial spotlight + floor golden bounce
    const spotR = Math.max(w * .54, h * .9);
    const halo = g.createRadialGradient(cx, y + h * .24, 6, cx, y + h * .44, spotR);
    halo.addColorStop(0, this.alpha(T.goldHi, (.26 + pulse * .07) * open));
    halo.addColorStop(.45, this.alpha(T.gold, .11 * open));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(x, y, w, h);
    const floorGlow = g.createRadialGradient(cx, y + h + 10, 4, cx, y + h, w * .52);
    floorGlow.addColorStop(0, this.alpha(T.gold, .18 * open));
    floorGlow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = floorGlow; g.fillRect(x, y + h * .6, w, h * .4);

    this.cupRays(cx, y + h * .30, spotR * .95, (.22 + pulse * .06) * open, still ? 0 : this.now * .12, T.goldHi);

    // Double vaulted arches + delicate fluted side pilasters
    const archW = Math.min(w * .48, 370), ax = cx - archW / 2, ay = y + h * .10;
    for (const [ins, al, lw] of [[0, .32, 1.8], [11, .16, 1], [22, .08, .8]]) {
      g.strokeStyle = this.alpha(ins ? T.goldHi : T.gold, al * open); g.lineWidth = lw;
      g.beginPath();
      g.moveTo(ax + ins, y + h); g.lineTo(ax + ins, ay + archW * .38);
      g.arc(cx, ay + archW * .38, Math.max(10, archW / 2 - ins), Math.PI, 0, false);
      g.lineTo(ax + archW - ins, y + h); g.stroke();
    }
    // Crown keystone ornament at top of arch
    if (open > .4) this.cupSpark(cx, ay - 2, 6.5 * open, '#fff9e6', .65 * open);

    // Rising golden motes
    if (!still) for (let i = 0; i < 20; i++) {
      const seed = ((i * 7919 + 104729) % 1000) / 1000, u = (this.now * (.12 + seed * .15) + seed) % 1;
      this.cupSpark(x + ((i * 61 + 17) % 97) / 97 * w + Math.sin(this.now * 1.4 + i) * 8, y + h - u * (h + 16),
        2.2 + seed * 2.8, i % 3 === 0 ? '#fff9e6' : T.goldHi, Math.sin(u * Math.PI) * (.38 + seed * .36) * open);
    }

    // Parting vault doors during reveal
    if (!still && open < .99) {
      const dW = w * .5 * (1 - open), fl = clamp01(1 - openT / .40);
      g.fillStyle = this.grad(x, y, x, y + h, [[0, 'rgba(18,16,22,.92)'], [1, 'rgba(8,12,20,.94)']]);
      g.fillRect(x, y, dW, h); g.fillRect(x + w - dW, y, dW, h);
      g.fillStyle = this.alpha(T.goldHi, (1 - open) * .9);
      g.fillRect(x + dW - 2.5, y, 2.5, h); g.fillRect(x + w - dW, y, 2.5, h);
      if (fl > 0) {
        const sm = g.createLinearGradient(cx - 90, 0, cx + 90, 0);
        sm.addColorStop(0, 'rgba(255,235,179,0)');
        sm.addColorStop(.5, this.alpha('#fff7da', fl * .52));
        sm.addColorStop(1, 'rgba(255,235,179,0)');
        g.fillStyle = sm; g.fillRect(cx - 90, y, 180, h);
      }
    }
    g.restore();
    this.rect(x, y, w, h, null, 12, this.alpha(T.gold, .36 * open), 1.1);
    this.inkTicks(x + 6, y + 6, w - 12, h - 12, this.alpha(T.goldHi, .44 * open), 9, 4);
  };

  P.cupVaultGate = function (cx, cy, r, gate, revealAge) {
    const g = this.g, waiting = revealAge < 0, open = !waiting && gate.open, still = !!this.P.web?.reducedMotion?.();
    const tone = open ? T.goldHi : waiting ? T.gold : T.cyan;
    const flare = open && !still ? 1 - clamp01(revealAge / .65) : 0;
    if (open) {
      const pulse = still ? .5 : .5 + .5 * Math.sin(this.now * 3.2);
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r * 2.05);
      glow.addColorStop(0, this.alpha(T.gold, .30 + pulse * .08 + .38 * flare));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      this.circle(cx, cy, r * 2.05, glow);
      if (!still) this.cupRays(cx, cy, r * 1.85, .24 + .28 * flare, this.now * .35, T.goldHi);
    }
    // Outer filigree ring
    this.circle(cx, cy, r + 3, null, this.alpha(tone, .18), .9);
    this.circle(cx, cy, r, 'rgba(9,20,34,.88)', this.alpha(tone, .32), 1.8);
    if (gate.chance > 0) {
      const endAng = -Math.PI / 2 + TAU * gate.chance / 100;
      g.save();
      g.strokeStyle = tone; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, endAng); g.stroke();
      // Luminous tip dot
      g.fillStyle = '#fff9e6';
      g.beginPath(); g.arc(cx + Math.cos(endAng) * r, cy + Math.sin(endAng) * r, 2.2, 0, TAU); g.fill();
      g.restore();
    }
    if (waiting && !still) {
      const a0 = this.now * 5.2;
      g.save(); g.strokeStyle = this.alpha(T.goldHi, .86); g.lineWidth = 2.1; g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy, r + 4, a0, a0 + 1.2); g.stroke(); g.restore();
    }
    this.icon(waiting ? 'clock' : open ? 'check' : 'lock', cx, cy, r * .92, tone);
    if (flare > 0) {
      this.cupSpark(cx + r * .95, cy - r * .82, 6 * flare + 2, '#fff8ec', flare);
      this.cupSpark(cx - r * .92, cy + r * .68, 4.5 * flare + 1.5, T.goldHi, flare * .88);
    }
  };

  P.cupPulseFx = function (fx) {
    if (!fx) return false;
    const still = !!this.P.web?.reducedMotion?.(), age = still ? 9 : this.now - fx.at, dur = .52;
    if (age >= dur) return false;
    const g = this.g, u = easeOut(age / dur), fade = 1 - u, col = fx.color || T.goldHi;
    g.save();
    g.strokeStyle = this.alpha(col, fade * .82); g.lineWidth = 2.4 - u * 1.5;
    g.beginPath(); g.arc(fx.x, fx.y, (fx.r || 18) + u * 28, 0, TAU); g.stroke();
    if (u < .75) {
      const u2 = easeOut(age / (dur * .75));
      g.strokeStyle = this.alpha('#fff8ec', (1 - u2) * .48); g.lineWidth = 1.4 - u2 * .8;
      g.beginPath(); g.arc(fx.x, fx.y, (fx.r || 14) + u2 * 18, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + .25, d = (fx.r || 14) + u * (i % 2 ? 34 : 24);
      this.cupSpark(fx.x + Math.cos(a) * d, fx.y + Math.sin(a) * d, (i % 2 ? 4.6 : 3.2) * fade, i % 2 ? col : '#fff8ec', fade);
    }
    g.restore();
    return true;
  };

  P.cupCardFlyFx = function (fx) {
    if (!fx) return false;
    const age = this.P.web?.reducedMotion?.() ? 9 : this.now - fx.at, dur = .48;
    if (age >= dur) return false;
    const g = this.g, u = easeOut(age / dur), mx = (fx.x0 + fx.x1) * .5, my = Math.min(fx.y0, fx.y1) - 48, inv = 1 - u, col = fx.color || T.goldHi;
    const ptAt = t => { const ti = 1 - t; return [ti * ti * fx.x0 + 2 * ti * t * mx + t * t * fx.x1, ti * ti * fx.y0 + 2 * ti * t * my + t * t * fx.y1]; };
    const [px, py] = ptAt(u);
    g.save();
    // Luminous arc ribbon trail
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const tu = clamp01(u - i * .045), [tx, ty] = ptAt(tu);
      if (i === 0) g.moveTo(tx, ty); else g.lineTo(tx, ty);
    }
    g.strokeStyle = this.alpha(col, (1 - u * .4) * .55);
    g.lineWidth = Math.max(1.5, 5 * (1 - u * .6));
    g.lineCap = 'round';
    g.stroke();

    for (let i = 1; i <= 6; i++) {
      const tu = clamp01(u - i * .06), [sx, sy] = ptAt(tu);
      this.cupSpark(sx, sy, (6 - i * .75) * (1 - u * .35), i % 2 ? col : '#fff8ec', (1 - i / 7) * (1 - u * .25));
    }
    g.translate(px, py); g.rotate(u * .38); g.scale(1 - u * .72, 1 - u * .72); g.globalAlpha = 1 - u * .32;
    this.rect(-24, -34, 48, 68, this.alpha(col, .36), 6, col, 1.8);
    if(!fx.card||!require('./cup-illustrations').draw(this,fx.card,0,0,29))this.icon(fx.icon || 'spark',0,0,22,'#fff8ec');
    g.restore();
    if (u > .58) {
      const k = (u - .58) / .42;
      g.save();
      g.strokeStyle = this.alpha(col, (1 - k) * .85); g.lineWidth = 2.4 - k * 1.4;
      g.beginPath(); g.arc(fx.x1, fx.y1, 10 + k * 32, 0, TAU); g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6, d = 12 + k * 24;
        this.cupSpark(fx.x1 + Math.cos(a) * d, fx.y1 + Math.sin(a) * d, 4.2 * (1 - k), '#fff8ec', 1 - k);
      }
      g.restore();
    }
    return true;
  };
};
module.exports.T = T;
module.exports.styles = styles;
