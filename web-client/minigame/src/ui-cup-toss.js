'use strict';
// 投币定发球权：每轮开赛前的一次猜正反面。
// 结果在落币那一刻就写进存档（run.toss），所以中途退出、重进或换设备都不会重掷。

const surface = require('./ui-surface');
const T = surface.T;
const TAU = Math.PI * 2;
const FLIP = 1.72;
const IMPACT_U = .78;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/** 四芒星粒子，用于抛币星尘与落币星芒 */
function drawSpark(g, x, y, s, color, alpha) {
  if (alpha <= .01 || s <= .3) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, -s); g.lineTo(s * .28, -s * .28);
  g.lineTo(s, 0); g.lineTo(s * .28, s * .28);
  g.lineTo(0, s); g.lineTo(-s * .28, s * .28);
  g.lineTo(-s, 0); g.lineTo(-s * .28, -s * .28);
  g.closePath(); g.fill();
  g.restore();
}

/** 球馆聚光舞台 + 中圈发球台 + 动态落点光环 */
function drawTossStage(ui, box, cx, baseY, floorY, r, st) {
  const g = ui.g, { x, y, w, h } = box;
  const tone = st.tone, liftRatio = st.liftRatio;
  g.save();
  ui.bladePath(x, y, w, h, 5, 0);
  g.clip();

  // 1. 顶部球馆垂落聚光束（柔边渐变，不生硬）
  const spotR = Math.max(120, w * .34);
  const spot = g.createRadialGradient(cx, baseY + 6, 8, cx, baseY + 6, spotR);
  spot.addColorStop(0, ui.alpha(tone, .13));
  spot.addColorStop(.55, ui.alpha(tone, .045));
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = spot;
  g.fillRect(cx - spotR, y, spotR * 2, floorY - y + 36);

  const beam = g.createLinearGradient(0, y, 0, floorY + 20);
  beam.addColorStop(0, ui.alpha(tone, .085));
  beam.addColorStop(.6, ui.alpha(tone, .032));
  beam.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(cx - 46, y); g.lineTo(cx + 46, y);
  g.lineTo(cx + 156, floorY + 20); g.lineTo(cx - 156, floorY + 20);
  g.closePath();
  g.fill();

  // 2. 舞台中心线与中圈发球台（椭圆透视）
  const lineW = Math.min(w * .74, 320);
  g.fillStyle = ui.grad(cx - lineW / 2, floorY, cx + lineW / 2, floorY, [
    [0, 'rgba(154,205,240,0)'], [.5, 'rgba(154,205,240,.20)'], [1, 'rgba(154,205,240,0)'],
  ]);
  g.fillRect(cx - lineW / 2, floorY - .5, lineW, 1);

  const ringAlpha = .20 + (1 - liftRatio) * .18;
  g.strokeStyle = ui.alpha(tone, ringAlpha * .65); g.lineWidth = 1;
  g.beginPath(); g.ellipse(cx, floorY, r * 1.85, 11.5, 0, 0, TAU); g.stroke();
  g.fillStyle = ui.alpha(tone, .06 + (1 - liftRatio) * .05);
  g.beginPath(); g.ellipse(cx, floorY, r * 1.22, 7.2, 0, 0, TAU); g.fill();
  g.strokeStyle = ui.alpha(tone, ringAlpha); g.lineWidth = 1.25;
  g.stroke();

  // 2.5 舞台聚光浮尘（缓慢上升的金色/青色微光尘粒）
  if (!st.still) {
    for (let i = 0; i < 8; i++) {
      const seed = ((i * 1993 + 71) % 100) / 100;
      const u = (ui.now * (.15 + seed * .12) + seed) % 1;
      const dx = (seed - .5) * Math.min(w * .54, 210) + Math.sin(ui.now * 1.1 + i) * 7;
      const dy = floorY - u * (floorY - y - 24);
      drawSpark(g, cx + dx, dy, 1.5 + seed * 1.8, i % 3 === 0 ? '#fff9e6' : tone, Math.sin(u * Math.PI) * .38);
    }
  }

  // 3. 落定光束（猜中时背后轻旋放射光）
  if (st.rayAlpha > .01) {
    ui.cupRays(cx, baseY, r * 2.55, st.rayAlpha, ui.now * .28, T.goldHi);
  }

  // 4. 触地冲击波纹（硬币首次砸中台面时向外扩散）
  if (st.impactAge >= 0 && st.impactAge < .72) {
    const k = ui.easeOut(st.impactAge / .72), fade = (1 - k) * .78;
    const rx = r * (.75 + k * 1.9), ry = 4.5 + k * 10;
    g.strokeStyle = ui.alpha(tone, fade); g.lineWidth = 2.1 - k * 1.3;
    g.beginPath(); g.ellipse(cx, floorY, rx, ry, 0, 0, TAU); g.stroke();
    if (k < .65) {
      const k2 = ui.easeOut(st.impactAge / .46);
      g.strokeStyle = ui.alpha('#fff8ec', (1 - k2) * .45); g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(cx, floorY, r * (.55 + k2 * 1.25), 3 + k2 * 6.5, 0, 0, TAU); g.stroke();
    }
  }

  // 5. 抛币动态尾迹与星尘粒子
  if (st.flipU > 0 && st.flipU < 1 && !st.still) {
    const coinY = baseY - st.lift;
    if (st.flipU < IMPACT_U) {
      const p = st.flipU / IMPACT_U, rising = p < .5;
      const tailLen = Math.sin(p * Math.PI) * 34;
      const dir = rising ? 1 : -1;
      const trail = g.createLinearGradient(cx, coinY, cx, coinY + dir * tailLen);
      trail.addColorStop(0, ui.alpha(tone, .26));
      trail.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = trail;
      g.fillRect(cx - r * .52, Math.min(coinY, coinY + dir * tailLen), r * 1.04, Math.abs(tailLen));
    }
    // 10 颗确定性星尘（起抛与触地各迸发一次，无额外数组分配）
    for (let i = 0; i < 10; i++) {
      const burst = i < 4 ? st.flipU / .55 : (st.flipU - IMPACT_U) / (1 - IMPACT_U + .25);
      if (burst <= 0 || burst >= 1) continue;
      const ang = (i * 2.399 + st.seed * .7) % TAU;
      const dist = r * (.55 + burst * (i < 4 ? 1.55 : 1.75));
      const sx = cx + Math.cos(ang) * dist;
      const sy = (i < 4 ? coinY + burst * 18 : floorY - Math.sin(burst * Math.PI) * 22 + Math.sin(ang) * 4);
      const col = i % 3 === 0 ? '#fff8ec' : i % 2 ? T.goldHi : T.cyan;
      drawSpark(g, sx, sy, (1 - burst) * 5.2, col, (1 - burst) * .85);
    }
  }

  // 6. 随高度缩放的地面投影（越高越虚、越近越实）
  const shRx = r * (.88 - liftRatio * .42), shRy = 5.4 - liftRatio * 2.4;
  const shAlpha = .48 - liftRatio * .30;
  const sh = g.createRadialGradient(cx, floorY, 0, cx, floorY, shRx);
  sh.addColorStop(0, `rgba(2,6,14,${shAlpha})`);
  sh.addColorStop(.68, `rgba(2,6,14,${shAlpha * .42})`);
  sh.addColorStop(1, 'rgba(2,6,14,0)');
  g.fillStyle = sh;
  g.beginPath(); g.ellipse(cx, floorY, shRx, shRy, 0, 0, TAU); g.fill();

  ui.inkTicks(x + 8, y + 6, w - 16, h - 12, ui.alpha(tone, .24), 6, 4);
  g.restore();
}

module.exports = function install(UI) {
  const P = UI.prototype;

  P.openCupToss = function () {
    const a = this.app, Y = this.YY, run = Y.Profile.d.tournament.run;
    if (!run || Y.Tournament.view(run).rank) return;
    const index = run.results.length, entry = Y.Tournament.tossOf(run, index);
    this.cupToss = {
      run, index, entry, phase: entry ? 'ready' : 'pick',
      at: this.now, landed: true, impacted: !!entry,
      impactAt: entry ? this.now - 10 : null,
      landedAt: entry ? this.now - 10 : null,
    };
    a.requestDraw();
  };
  P.closeCupToss = function () {
    if (!this.cupToss) return;
    this.cupToss = null;
    this.app.requestDraw();
  };
  P.pickCupToss = function (pick) {
    const a = this.app, Y = this.YY, t = this.cupToss;
    if (!t || t.phase !== 'pick') return;
    const entry = a.cupToss(pick);
    if (!entry) return;
    t.entry = entry; t.phase = 'flip'; t.at = this.now;
    t.landed = false; t.impacted = false; t.impactAt = null; t.landedAt = null;
    if (a.settings.sound !== false) Y.Audio.menu('open');
    a.requestDraw();
  };
  P.chooseCupServe = function (server) {
    const a = this.app, t = this.cupToss;
    if (!t || t.phase !== 'won') return;
    a.cupChooseServe(server);
    t.phase = 'ready';
    if (a.settings.sound !== false) this.YY.Audio.menu('select');
    a.requestDraw();
  };

  /** 浮层：整屏压暗 + 居中面板。返回面板矩形，调用方负责往里画东西。 */
  P.cupModal = function (w, h, opt = {}) {
    const g = this.g, W = this.W, H = this.H;
    const enter = this.P.web?.reducedMotion?.() ? 1 : this.easeOut((this.now - (opt.at ?? this.now)) / .22);
    this.buttons = []; this.regions = [];
    g.fillStyle = `rgba(4,10,18,${.62 + enter * .26})`;
    g.fillRect(-this.originX / this.scale, -this.originY / this.scale, this.v.W / this.scale, this.v.H / this.scale);
    this.buttons.push({ id: opt.scrim || 'cup-scrim', x: 0, y: 0, w: W, h: H, onClick: opt.onScrim || (() => {}) });
    const pw = Math.min(w, W - 60), ph = Math.min(h, H - 64);
    const x = (W - pw) / 2, y = Math.max(this.capB + 2, (H - ph) / 2) + (1 - enter) * 10;
    g.save();
    g.globalAlpha = .35 + enter * .65;
    this.rect(x + 2, y + 6, pw, ph, 'rgba(2,6,14,.5)', 8);
    this.kineticBlade(x, y, pw, ph, { slantL: 5, accent: opt.accent || T.gold, top: '#27415a', bot: '#0e1e30', accentWidth: 3 });
    g.restore();
    return { x, y, w: pw, h: ph };
  };

  P.drawCupToss = function () {
    const a = this.app, Y = this.YY, t = this.cupToss, g = this.g;
    if (!t) return;
    if (Y.Profile.d.tournament.run !== t.run || a.screen !== 'tournament') { this.cupToss = null; return; }
    const view = Y.Tournament.view(t.run), entry = t.entry, index = t.index;
    const still = this.P.web?.reducedMotion?.();
    const wonToss = entry && entry.pick === entry.face;
    const modalAccent = t.phase === 'flip' || t.phase === 'pick' ? T.gold : wonToss ? T.gold : T.cyan;
    const box = this.cupModal(456, 296, { at: t.openedAt ?? (t.openedAt = this.now), accent: modalAccent, onScrim: () => {} });
    const { x, y, w, h } = box, cx = x + w / 2;

    // 顶部赛事轮次标识
    this.rect(x + 20, y + 14, 3, 12, view.cup.color, 1.5);
    this.text(view.cup.name + ' · ' + view.current.name, x + 28, y + 20, 11, view.cup.color, 750, 'left', w - 84);

    const title = t.phase === 'pick' ? '投币定发球权'
      : t.phase === 'flip' ? '硬币抛起中…'
      : wonToss ? (t.phase === 'won' ? '猜中了！' : '发球权已定')
      : '猜错了';
    const titleColor = t.phase === 'ready' && !wonToss ? T.cyan : T.goldHi;
    this.text(title, cx, y + 39, 20.5, titleColor, 850, 'center', w - 86);

    const sub = t.phase==='pick'&&Y.Tournament.canRetryRound(t.run) ? '投币后将确认上轮赛果，不能再重试上轮'
      : t.phase === 'ready' ? '开赛后退出或关闭游戏，本轮按弃权判负'
      : t.phase === 'pick' ? '猜中正反面的一方决定首分谁先发球'
      : t.phase === 'flip' ? '正反轮转 · 静候落定'
      : '由你选择本场先发球或先接发';
    this.text(sub, cx, y + 61, 12, T.sub, 650, 'center', w - 40);

    // 硬币物理轨迹：抛起 → 高空翻转 → 触地弹跳 → 落定闪光
    const r = Math.min(34, h * .135), baseY = y + h * .505, floorY = baseY + r + 8;
    const maxLift = Math.max(r * .72, baseY - (y + 72) - r * 1.12);
    let spin = 0, lift = 0, face = 'head', tilt = 0, scale = 1, flipU = 0, sheen, sheenShift = 0;

    if (t.phase === 'flip') {
      flipU = clamp01((this.now - t.at) / (still ? .01 : FLIP));
      const turns = entry.face === 'head' ? 8 : 7;
      if (flipU < IMPACT_U) {
        const p = flipU / IMPACT_U;
        const arc = p < .06 ? -Math.sin(p / .06 * Math.PI) * r * .10 : Math.pow(Math.sin(((p - .06) / .94) * Math.PI), .85) * maxLift;
        lift = arc;
        spin = (1 - Math.pow(1 - p, 2.15)) * Math.PI * turns;
        tilt = Math.sin(p * Math.PI * 3.2) * .12 * (1 - p);
      } else {
        if (!t.impacted) {
          t.impacted = true; t.impactAt = this.now;
          if (!still && a.settings.sound !== false) Y.Audio.play('click', .68, { pitch: 1.42 });
        }
        const b = (flipU - IMPACT_U) / (1 - IMPACT_U);
        lift = b < .64 ? Math.sin(b / .64 * Math.PI) * r * .21 : Math.sin((b - .64) / .36 * Math.PI) * r * .055;
        spin = Math.PI * turns + Math.sin(b * Math.PI * 2.2) * .34 * (1 - b);
        tilt = Math.sin(b * Math.PI * 2.5) * .08 * (1 - b);
      }
      scale = 1 + (Math.max(0, lift) / maxLift) * .24;
      face = Math.floor(spin / Math.PI + .5) % 2 ? 'tail' : 'head';
      if (flipU >= 1 && !t.landed) {
        t.landed = true; t.landedAt = this.now;
        t.phase = wonToss ? 'won' : 'ready';
        if (a.settings.sound !== false) Y.Audio.menu('confirm', wonToss ? .95 : .74);
      }
    } else if (entry) {
      face = entry.face;
      spin = entry.face === 'head' ? 0 : Math.PI;
      if (!still && t.landedAt != null) {
        const age = this.now - t.landedAt;
        if (age >= 0 && age < .6) { sheen = .42 * (1 - age / .6); sheenShift = -1.2 + (age / .6) * 2.4; }
      }
    } else if (!still) {
      // 待猜时轻盈悬浮摆动；按住正面/反面按钮时略微转过去预览对应币面
      const pTail = this.isPressed('cup-toss-tail'), pHead = this.isPressed('cup-toss-head');
      if (pTail) { face = 'tail'; spin = Math.PI - .22; lift = 3; }
      else if (pHead) { face = 'head'; spin = .22; lift = 3; }
      else { spin = Math.sin(this.now * 1.35) * .48; lift = 2 + Math.sin(this.now * 2.1) * 2.4; }
    }

    const landAge = t.landedAt != null ? Math.max(0, this.now - t.landedAt) : 99;
    const impactAge = t.impactAt != null ? Math.max(0, this.now - t.impactAt) : -1;
    const rayAlpha = !still && entry && wonToss && t.landed ? .28 * this.easeOut(Math.min(1, landAge / .45)) : 0;
    const glowColor = t.phase === 'flip' ? (face === 'tail' ? T.cyan : T.gold) : modalAccent;
    drawTossStage(this, box, cx, baseY, floorY, r, {
      tone: glowColor, lift, liftRatio: clamp01(Math.max(0, lift) / maxLift),
      rayAlpha, impactAge, flipU, seed: (t.run.seed || 1) + index * 31, still,
    });

    const glow = t.phase === 'pick' ? .52 : t.phase === 'flip' ? .72 : .6 + .38 * Math.sin(this.now * 3.6);
    this.cupCoin(cx, baseY - lift, r, face, spin, glow, { tilt, scale, glowColor, sheen, sheenShift });

    // 落地瞬间的纪念币扫光爆发环
    if (!still && t.landed && landAge < .42 && wonToss) {
      const fk = this.easeOut(landAge / .42);
      g.save();
      g.strokeStyle = this.alpha(T.goldHi, (1 - fk) * .65); g.lineWidth = 2.2 - fk * 1.4;
      g.beginPath(); g.arc(cx, baseY, r * (1.05 + fk * .75), 0, TAU); g.stroke();
      g.restore();
    }

    const by = y + h - 49, bw = Math.min(156, (w - 48) / 2), gap = 12;
    if (t.phase === 'pick') {
      const sides = [
        ['head', '正面', T.gold, T.goldHi],
        ['tail', '反面', T.cyan, '#ddf4ff'],
      ];
      sides.forEach(([id, label, col, textCol], i) => {
        const bx = cx - bw - gap / 2 + i * (bw + gap);
        const dy = this.isPressed('cup-toss-' + id) ? 1 : 0;
        this.button('cup-toss-' + id, label, bx, by, bw, 40, () => this.pickCupToss(id), {
          size: 15, weight: 850, stroke: this.alpha(col, .62), accent: col, color: textCol,
        });
        this.cupCoin(bx + bw - 22, by + 20 + dy, 10.5, id, 0, .2);
      });
      this.button('cup-toss-close', '', x + w - 44, y + 8, 34, 32, () => this.closeCupToss(), { icon: 'cross', iconSize: 15, radius: 6, flat: true, ariaLabel: '稍后再投' });
    } else if (t.phase === 'flip') {
      const pickTail = entry.pick === 'tail';
      this.chip(pickTail ? '所选 · 反面「跃」' : '所选 · 正面「羽」', cx, by + 20, pickTail ? T.cyan : T.gold, {
        align: 'center', size: 12, h: 25,
      });
    } else if (t.phase === 'won') {
      this.chip(entry.face === 'tail' ? '猜中反面「跃」' : '猜中正面「羽」', cx, by - 22, T.gold, { align: 'center', size: 11.5, h: 22, icon: 'star' });
      this.button('cup-toss-serve', '我先发球', cx - bw - gap / 2, by, bw, 40, () => this.chooseCupServe(0), { primary: true, icon: 'play', size: 15, weight: 850 });
      this.button('cup-toss-receive', '我接发球', cx + gap / 2, by, bw, 40, () => this.chooseCupServe(1), { icon: 'shield', stroke: this.alpha(T.cyan, .48), size: 15, weight: 800 });
    } else if (t.phase === 'ready') {
      const mine = entry.server === 0;
      this.chip(mine ? '你先发球' : '对手先发球', cx, by - 22, mine ? T.gold : T.cyan, { align: 'center', size: 12, h: 23, icon: mine ? 'play' : 'shield' });
      this.button('cup-toss-go', '开赛', cx - bw / 2, by, bw, 40, () => { this.cupToss = null; a.startCupRound(); }, { primary: true, icon: 'play', size: 16, weight: 850 });
      if (!still) this.inkSheen(cx - bw / 2, by, bw, 40, { radius: 8, period: 3.2, alpha: .26 });
      this.button('cup-toss-close', '', x + w - 44, y + 8, 34, 32, () => this.closeCupToss(), { icon: 'cross', iconSize: 15, radius: 6, flat: true, ariaLabel: '返回备战' });
    }
    a.requestDraw();
  };
};
