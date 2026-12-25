'use strict';
// 锦标赛战术卡 · 发牌动画 · 纪念币。
// 卡片是本轮战术的「实体」：一张有牌背、有徽记、有目标星的卡，而不是三行文字。
// 发牌动画只移动绘制坐标（g.translate），命中区始终按最终静止位置注册。

const surface = require('./ui-surface');
const T = surface.T;
const TAU = Math.PI * 2;

const PLAN = {
  attack: { color: '#ff8a6a', hi: '#ffc7a8', glyph: 'bolt', tag: '进攻', note: '强化扣杀初速与压迫感，抢先建立主动权' },
  rally: { color: '#7fd6ff', hi: '#c8eeff', glyph: 'retry', tag: '续航', note: '降低挥拍与跑动体耗，稳住多拍相持拉锯' },
  tempo: { color: '#9ee4b8', hi: '#d5f7e2', glyph: 'steps', tag: '机动', note: '提升横向启动与回位步频，抢占网前高点' },
  control: { color: '#c8b5f8', hi: '#e6dcff', glyph: 'target', tag: '精准', note: '扩大击球甜区容错，回球落点更贴边线' },
};
const TRIAL_STYLE = {
  '主动解锁': { ink: '#87dcff', hi: '#d6f4ff', top: '#22465e', mid: '#142d42', bot: '#0c1c2c', tier: '技' },
  '技能强化': { ink: '#a6d7ff', hi: '#e2f2ff', top: '#254460', mid: '#162d44', bot: '#0d1c2e', tier: '强' },
  '招式进阶': { ink: '#ffdf8c', hi: '#fff4cf', top: '#4c3e22', mid: '#2d2820', bot: '#171922', tier: '阶' },
  '基础':     { ink: '#8fe6d8', hi: '#d6fff7', top: '#20444d', mid: '#142c38', bot: '#0c1c26', tier: '基' },
  '球路':     { ink: '#93e2cc', hi: '#d8f9ee', top: '#1f4246', mid: '#142b34', bot: '#0c1b24', tier: '路' },
  '步法':     { ink: '#a6e5b7', hi: '#defbe6', top: '#204238', mid: '#142c2a', bot: '#0c1c1e', tier: '步' },
  '蓄能':     { ink: '#9edbff', hi: '#def4ff', top: '#1f3f58', mid: '#142a40', bot: '#0b1a2a', tier: '能' },
  '联动':     { ink: '#d5afff', hi: '#f0e2ff', top: '#372c56', mid: '#221e3e', bot: '#121328', tier: '联' },
  '契约':     { ink: '#ff9b7d', hi: '#ffd4c4', top: '#4d2728', mid: '#2f1a22', bot: '#191019', tier: '契' },
  '珍藏':     { ink: '#ffcf76', hi: '#ffefc7', top: '#493a24', mid: '#2b2520', bot: '#161720', tier: '珍' },
  '金色':     { ink: '#ffdb82', hi: '#fff6d4', top: '#634d24', mid: '#3a2d18', bot: '#1c1813', tier: '金' },
};
const STAT_LABELS = {
  power: '力量', move: '移速', accel: '启动', control: '控球', reach: '够球',
  jump: '起跳', stamCost: '体耗', regen: '恢复',
};
function statChips(stats) {
  if (!stats) return [];
  const out = [];
  for (const [k, v] of Object.entries(stats)) {
    if (!STAT_LABELS[k] || v === 1) continue;
    const pct = Math.round((v - 1) * 100);
    const good = k === 'stamCost' ? pct < 0 : pct > 0;
    out.push({ text: STAT_LABELS[k] + (pct > 0 ? ' +' : ' ') + pct + '%', good });
  }
  return out.slice(0, 3);
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;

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

module.exports = function install(UI) {
  const P = UI.prototype;

  /** 多面体战术星：lit=true 为切割立体金星，lit=false 为暗色星槽 */
  P.cupStarIcon = function (cx, cy, r, lit = true, opt = {}) {
    const g = this.g, scale = opt.scale || 1, rot = opt.rot || 0;
    const inner = r * .44, pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? inner : r;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    if (lit && (opt.glow ?? .28) > 0) {
      const hr = r * 2.15 * scale, ga = opt.glow ?? .28;
      const halo = g.createRadialGradient(cx, cy, 0, cx, cy, hr);
      halo.addColorStop(0, this.alpha(T.gold, .48 * ga));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo; g.fillRect(cx - hr, cy - hr, hr * 2, hr * 2);
    }
    g.save();
    g.translate(cx, cy);
    if (rot) g.rotate(rot);
    if (scale !== 1) g.scale(scale, scale);
    g.beginPath();
    pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.closePath();
    if (!lit) {
      g.fillStyle = '#0b1624'; g.fill();
      g.strokeStyle = 'rgba(154,205,240,.30)'; g.lineWidth = Math.max(.85, r * .14); g.stroke();
      g.beginPath(); g.arc(0, 0, Math.max(.9, r * .16), 0, TAU);
      g.fillStyle = 'rgba(154,205,240,.18)'; g.fill();
      g.restore();
      return;
    }
    g.fillStyle = this.grad(-r, -r, r, r, [[0, '#fff7da'], [.35, T.goldHi], [.7, T.gold], [1, T.goldLo]]);
    g.fill();
    // 宝石切面明暗：十个三角切面交替高光/阴影，微缩尺寸也立体
    if (r >= 5) {
      for (let i = 0; i < 10; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % 10];
        g.beginPath(); g.moveTo(0, 0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.closePath();
        g.fillStyle = i % 2 === 0 ? 'rgba(255,252,235,.32)' : 'rgba(130,76,12,.22)';
        g.fill();
      }
    }
    g.beginPath();
    pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.closePath();
    g.strokeStyle = 'rgba(138,84,18,.65)'; g.lineWidth = Math.max(.7, r * .1); g.stroke();
    g.restore();
  };

  /**
   * 战术星槽条：展示本届总轮次与已获战术星。
   * opt.newIndex / opt.stampT 用于赛果页刚摘星时的落印 + 星芒动画。
   */
  P.cupStarRack = function (x, y, total, earned, opt = {}) {
    const r = opt.r ?? 6.5, gap = opt.gap ?? 4, step = r * 2 + gap;
    const width = total > 0 ? total * r * 2 + (total - 1) * gap : 0;
    const startX = opt.align === 'right' ? x - width : opt.align === 'center' ? x - width / 2 : x;
    const g = this.g, still = !!opt.still;
    for (let i = 0; i < total; i++) {
      const cx = startX + r + i * step;
      const isNew = !still && opt.newIndex === i && opt.stampT != null;
      if (isNew) {
        const t = clamp01(opt.stampT);
        if (t <= 0) { this.cupStarIcon(cx, y, r, false); continue; }
        const k = this.easeOut(Math.min(1, t / .42));
        const scale = t < .42 ? 2.35 - k * 1.48 : 1 + Math.sin(clamp01((t - .42) / .35) * Math.PI) * .14;
        const rot = (1 - k) * -.45;
        this.cupStarIcon(cx, y, r, true, { scale, rot, glow: .55 });
        if (t > .34 && t < 1) {
          const sk = this.easeOut((t - .34) / .66), fade = 1 - sk;
          g.save();
          g.strokeStyle = this.alpha(T.goldHi, fade * .75); g.lineWidth = 1.6 - sk * .9;
          g.beginPath(); g.arc(cx, y, r * (.95 + sk * 1.45), 0, TAU); g.stroke();
          g.restore();
          for (let s = 0; s < 6; s++) {
            const ang = s * TAU / 6 + .3, dist = r * (.8 + sk * 1.75);
            drawSpark(g, cx + Math.cos(ang) * dist, y + Math.sin(ang) * dist, fade * 3.8, s % 2 ? T.goldHi : '#fff8ec', fade);
          }
        }
      } else {
        const lit = i < earned;
        const pulse = lit && !still ? .24 + .12 * Math.sin(this.now * 2.6 + i * .9) : 0;
        this.cupStarIcon(cx, y, r, lit, { glow: pulse });
      }
    }
    return width;
  };

  /** 战术徽记：四张卡各有一个一眼可辨的多层运动徽记，40×40 局部坐标 */
  P.cupPlanArt = function (id, cx, cy, size, color, hi) {
    const g = this.g, k = size / 40;
    g.save(); g.translate(cx, cy); g.scale(k, k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const stroke = (w, c) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
    const fill = c => { g.fillStyle = c; g.fill(); };
    if (id === 'attack') {
      // 高点抢攻：高空光环球点 + 双层下劈速度线 + 落点冲击星
      g.beginPath(); g.arc(0, -13, 8.2, 0, TAU); fill(this.alpha(color, .18));
      g.beginPath(); g.arc(0, -13, 6.2, 0, TAU); stroke(1.4, color);
      g.beginPath(); g.arc(0, -13, 3.3, 0, TAU); fill(hi);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(s * 12.5, -13); g.lineTo(s * 12.5, 4); stroke(1.3, this.alpha(color, .45));
        g.beginPath(); g.moveTo(s * 8, -7); g.lineTo(s * 8, 2); stroke(1.1, this.alpha(hi, .45));
      }
      g.beginPath(); g.moveTo(0, -6.5); g.lineTo(0, 8.5); stroke(2.8, color);
      g.beginPath(); g.moveTo(-6.5, 2); g.lineTo(0, 9.5); g.lineTo(6.5, 2); stroke(2.6, hi);
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8, r = i % 2 ? 2.4 : 6.2; g.lineTo(Math.cos(a) * r, 15 + Math.sin(a) * r * .58); }
      g.closePath(); fill(hi);
    } else if (id === 'rally') {
      // 多拍相持：外环光轨 + 双色互搏回环箭头 + 中心发光羽球节点
      g.beginPath(); g.arc(0, 0, 15.5, 0, TAU); stroke(1, this.alpha(color, .22));
      g.beginPath(); g.moveTo(-14, -3); g.bezierCurveTo(-9, -15, 9, -15, 14, -3); stroke(2.4, color);
      g.beginPath(); g.moveTo(9, -6.5); g.lineTo(14.5, -2.5); g.lineTo(15.5, -9); stroke(2.3, hi);
      g.beginPath(); g.moveTo(14, 3); g.bezierCurveTo(9, 15, -9, 15, -14, 3); stroke(2.4, color);
      g.beginPath(); g.moveTo(-9, 6.5); g.lineTo(-14.5, 2.5); g.lineTo(-15.5, 9); stroke(2.3, hi);
      g.beginPath(); g.arc(0, 0, 6.2, 0, TAU); fill(this.alpha(color, .22));
      g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); fill(hi);
    } else if (id === 'tempo') {
      // 快步抢位：速度线 + 三级渐变推进折线 + 领跑星点
      for (const [y, x0, len] of [[-13, -17, 11], [0, -18, 6], [13, -17, 15]]) {
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y); stroke(1.3, this.alpha(color, .48));
      }
      for (let i = 0; i < 3; i++) {
        const x = -12 + i * 8.5, c = i === 2 ? hi : this.alpha(color, .38 + i * .30);
        g.beginPath(); g.moveTo(x, -9.5); g.lineTo(x + 7.5, 0); g.lineTo(x, 9.5); stroke(i === 2 ? 2.9 : 2.3, c);
      }
      g.beginPath(); g.arc(15, 0, 2.4, 0, TAU); fill(hi);
    } else {
      // 甜区控球：精度准星靶环 + 45度角标 + 菱形甜区核
      g.beginPath(); g.arc(0, 0, 14.5, 0, TAU); stroke(1.4, this.alpha(color, .52));
      g.beginPath(); g.arc(0, 0, 9.2, 0, TAU); stroke(2.1, color);
      g.beginPath(); g.arc(0, 0, 5.2, 0, TAU); fill(this.alpha(color, .22));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        g.beginPath(); g.moveTo(dx * 10.5, dy * 10.5); g.lineTo(dx * 17.5, dy * 17.5); stroke(1.7, hi);
      }
      g.beginPath(); g.moveTo(0, -4.4); g.lineTo(4.4, 0); g.lineTo(0, 4.4); g.lineTo(-4.4, 0); g.closePath(); fill(hi);
    }
    g.restore();
  };

  /** 牌背：墨色底 + 斜织纹 + 金色菱格徽框 + 羽球徽 */
  P.cupCardBack = function (w, h, r) {
    const g = this.g;
    this.rect(1, 5, w, h, 'rgba(2,6,14,.42)', r);
    this.rect(0, 0, w, h, this.grad(0, 0, w, h, [[0, '#22384d'], [.5, '#152739'], [1, '#0c1927']]), r);
    g.save();
    this.YY.rr(g, 0, 0, w, h, r); g.clip();
    g.strokeStyle = this.alpha(T.gold, .12); g.lineWidth = 1;
    for (let i = -h; i < w + h; i += 9) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    const halo = g.createRadialGradient(w * .5, h * .48, 0, w * .5, h * .48, Math.max(w, h) * .5);
    halo.addColorStop(0, this.alpha(T.gold, .24)); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    // 菱格徽框
    const ds = Math.min(w, h) * .28;
    g.save(); g.translate(w * .5, h * .48); g.rotate(Math.PI / 4);
    this.rect(-ds, -ds, ds * 2, ds * 2, 'rgba(8,17,30,.46)', 3, this.alpha(T.gold, .42), 1);
    g.restore();
    this.shuttle(w * .5, h * .48, Math.min(w, h) * .42, .92);
    g.restore();
    this.rect(0, 0, w, h, null, r, this.grad(0, 0, w, h, [[0, this.alpha(T.goldHi, .75)], [.5, this.alpha(T.gold, .3)], [1, 'rgba(134,220,255,.24)']]), 1.2);
  };

  /** 牌堆：几张错位叠放的牌背，发牌动画的起点 */
  P.cupDeck = function (cx, cy, w, h, n = 3) {
    const g = this.g;
    g.save();
    g.translate(cx - w / 2, cy - h / 2);
    for (let k = n - 1; k >= 0; k--) {
      g.save();
      g.translate(k * 2.5, -k * 2.5);
      g.globalAlpha = k === 0 ? 1 : .76;
      this.cupCardBack(w, h, Math.min(8, w * .1));
      g.restore();
    }
    g.restore();
  };

  /**
   * 战术卡正面：三段式无重叠结构（顶部徽记舞台 / 中部牌名与增益胶囊 / 底部摘星任务条）。
   * opt.t 为发牌进度（0→1，含翻面）；opt.from 是发牌起点；opt.pickAt 为选中瞬间时间戳。
   */
  P.cupPlanCard = function (id, x, y, w, h, opt = {}) {
    const Y = this.YY, plan = Y.Tournament.plans[id], st = PLAN[id] || PLAN.attack, g = this.g;
    if (!plan) return;
    const sel = !!opt.selected, pressed = !!opt.pressed, big = !!opt.big, r = Math.min(10, w * .095);
    const t = opt.t, delay = opt.delay || 0, still = t == null || this.P.web?.reducedMotion?.();
    const slide = still ? 1 : this.easeOut(clamp01((t - delay) / .48));
    const flip = still ? 1 : clamp01((t - delay - .16) / .38);
    const from = opt.from || { x: x + w * .5, y: y - h * .5 };
    const cx = lerp(from.x, x + w / 2, slide), cy = lerp(from.y, y + h / 2, slide) - Math.sin(slide * Math.PI) * 14;
    const pickAge = !still && opt.pickAt != null ? Math.max(0, this.now - opt.pickAt) : 99;
    const pickPop = pickAge < .32 ? Math.sin((pickAge / .32) * Math.PI) * .045 : 0;
    const scale = (opt.scale || 1) * (1 + pickPop);
    const lift = sel ? 3 : 0, dy = (pressed ? 1 : 0) - lift;
    g.save();
    g.translate(cx, cy + dy);
    g.rotate((1 - slide) * (opt.spin ?? -.42));
    g.scale(Math.max(.05, Math.abs(Math.cos(flip * Math.PI))) * scale, scale);
    g.translate(-w / 2, -h / 2);
    if (flip < .5) { this.cupCardBack(w, h, r); g.restore(); return; }

    // 选中态外晕 + 切换瞬间金色脉冲框
    if (sel) {
      const glow = g.createRadialGradient(w * .5, h * .45, 0, w * .5, h * .45, Math.max(w, h) * .72);
      glow.addColorStop(0, this.alpha(T.gold, .28)); glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow; g.fillRect(-w * .18, -h * .16, w * 1.36, h * 1.32);
      if (pickAge < .4) {
        const pk = this.easeOut(pickAge / .4), pad = pk * 6;
        g.save(); g.globalAlpha *= (1 - pk) * .72;
        this.rect(-pad, -pad, w + pad * 2, h + pad * 2, null, r + pad * .4, T.goldHi, 2 - pk * 1.2);
        g.restore();
      }
    }

    this.rect(1, 5, w, h, 'rgba(2,6,14,.45)', r);
    this.rect(0, 0, w, h, this.grad(0, 0, w * .7, h, [[0, '#2a4359'], [.52, '#16283b'], [1, '#0c1826']]), r);

    const artH = h * .42, footH = Math.max(20, h * (big ? .175 : .205)), footY = h - footH;
    g.save();
    this.YY.rr(g, 0, 0, w, h, r); g.clip();

    // 1. 顶部徽记舞台：径向主题色晕 + 细球场交叉线 + 多层徽记
    const wash = g.createRadialGradient(w * .5, artH * .55, 0, w * .5, artH * .55, Math.max(w, h) * .56);
    wash.addColorStop(0, this.alpha(st.color, sel ? .38 : .26)); wash.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = wash; g.fillRect(0, 0, w, artH + 12);
    g.strokeStyle = this.alpha(st.color, .12); g.lineWidth = 1;
    g.beginPath(); g.arc(w * .5, artH * .56, Math.min(w * .32, artH * .68), 0, TAU); g.stroke();
    g.fillStyle = this.alpha(st.color, .10); g.fillRect(10, artH * .56 - .5, w - 20, 1);

    // 静态斜向箔片高光 + 翻面/选中动态扫光
    g.fillStyle = this.grad(0, 0, w, h * .9, [[0, 'rgba(255,255,255,0)'], [.46, 'rgba(255,255,255,.075)'], [.54, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, w, h);
    if (!still) {
      let sweepU = -1;
      if (t != null && flip >= .5 && flip < 1) sweepU = (flip - .5) * 2;
      else if (pickAge < .42) sweepU = pickAge / .42;
      else if (sel) { const cyc = (this.now * .28) % 1; if (cyc < .26) sweepU = cyc / .26; }
      if (sweepU >= 0 && sweepU <= 1) {
        const sx = -w * .4 + sweepU * w * 1.8;
        g.fillStyle = this.grad(sx - 24, 0, sx + 24, h, [
          [0, 'rgba(255,255,255,0)'], [.5, this.alpha(T.goldHi, pickAge < .42 ? .32 : .16)], [1, 'rgba(255,255,255,0)'],
        ]);
        g.fillRect(0, 0, w, h);
      }
    }

    this.cupPlanArt(id, w * .5, artH * .54, Math.min(w * .44, artH * .82), st.color, st.hi);

    // 左上角战术类别小签
    const tagW = this.measure(st.tag, big ? 9.5 : 8.5, 750) + 10;
    this.rect(6, 6, tagW, big ? 16 : 14, 'rgba(7,16,27,.62)', 3, this.alpha(st.color, .38), .8);
    this.text(st.tag, 6 + tagW / 2, 6 + (big ? 8 : 7), big ? 9.5 : 8.5, st.hi, 750, 'center');

    // 中部分隔细线
    g.fillStyle = this.grad(8, artH, w - 8, artH, [[0, 'rgba(255,255,255,0)'], [.5, this.alpha(sel ? T.goldHi : st.color, .45)], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(8, artH, w - 16, 1);

    // 3. 底部摘星任务条
    g.fillStyle = 'rgba(5,11,20,.88)';
    g.fillRect(0, footY, w, footH);
    g.fillStyle = sel ? this.alpha(T.gold, .48) : 'rgba(154,205,240,.14)';
    g.fillRect(0, footY, w, 1);
    if (sel && !still) {
      for (let i = 0; i < 4; i++) {
        const seed = ((i * 2311 + 29) % 100) / 100, u = (this.now * (.22 + seed * .14) + seed) % 1;
        drawSpark(g, 12 + (w - 24) * ((i * 31 + 17) % 100 / 100), artH - u * (artH - 8), 1.8 + seed * 1.6, i % 2 ? T.goldHi : st.hi, Math.sin(u * Math.PI) * .55);
      }
    }
    g.restore();

    // 边框 + 内饰角标 + 顶部折光线
    this.rect(0, 0, w, h, null, r, sel ? T.goldHi : this.alpha(st.color, .54), sel ? 1.85 : 1.1);
    if (sel) this.inkTicks(4, 4, w - 8, h - 8, this.alpha(T.goldHi, .42), 5, 2);
    this.rect(r * .8, .8, w - r * 1.6, 1.1, this.grad(0, 0, w, 0, [[0, this.alpha(sel ? T.goldHi : st.hi, .85)], [1, 'rgba(255,255,255,0)']]), 0);

    // 2. 中部：牌名 + 增益胶囊（精准分格，绝不重叠）
    const midH = footY - artH;
    const nameSize = big ? 16 : Math.min(13.5, w * .125);
    const subSize = big ? 12 : Math.min(10.5, w * .096);
    const titleY = artH + midH * .32, pillY = artH + midH * .72;
    this.text(plan.name, w * .5, titleY, nameSize, sel ? T.goldHi : T.text, 850, 'center', w - 12);

    const effect=opt.goalOnly?'勇者摘星':plan.effect;
    const pillH = big ? 21 : 17, pillW = Math.min(w - 14, this.measure(effect, subSize, 750) + 14);
    this.rect(w * .5 - pillW / 2, pillY - pillH / 2, pillW, pillH, this.alpha(st.color, sel ? .20 : .13), 4, this.alpha(st.color, sel ? .58 : .36), .9);
    this.text(effect, w * .5, pillY + .4, subSize, st.hi, 750, 'center', pillW - 6);

    // 3. 底部任务：立体战术星 + 目标文字
    const goalSize = big ? 11.5 : Math.min(10.5, w * .094), starR = big ? 5.2 : 4.5;
    const goalW = this.measure(plan.goal, goalSize, 700) + starR * 2 + 6;
    const gx = w * .5 - goalW / 2, fcy = footY + footH * .52;
    this.cupStarIcon(gx + starR, fcy, starR, sel, { glow: sel ? .4 : 0 });
    this.text(plan.goal, gx + starR * 2 + 5, fcy + .4, goalSize, sel ? T.goldHi : T.sub, 700, 'left', w - 12 - starR * 2);

    if (sel) {
      const bx = w - 14, by = 14;
      this.circle(bx, by, 7.8, this.grad(bx - 7, by - 7, bx + 7, by + 7, [[0, T.goldHi], [1, T.goldLo]]), this.alpha('#3a2a10', .55), 1);
      this.icon('check', bx, by + .4, 10, '#3a2a10');
    }
    if (opt.dim) { g.fillStyle = 'rgba(6,13,23,.16)'; this.YY.rr(g, 0, 0, w, h, r); g.fill(); }
    g.restore();
  };

  /** 币面底纹：正面「羽」用对称羽球徽，反面「跃」用双弧球路与跃星 */
  function drawCoinRelief(ui, r, face, crisp) {
    const g = ui.g;
    if (face === 'tail') {
      // 反面「跃」：深邃玄青珐琅内盘 + 金色内嵌边框 + 双弧跃动轨迹
      ui.circle(0, 0, r * .81, ui.grad(-r * .7, -r * .7, r * .8, r * .8, [
        [0, '#274c6e'], [.46, '#142b42'], [1, '#091523'],
      ]), ui.alpha(T.goldHi, .85), crisp ? 1.1 : 1.45);
      if (!crisp) {
        ui.circle(0, 0, r * .71, null, ui.alpha(T.cyan, .30), .9);
        g.save();
        g.beginPath(); g.arc(0, 0, r * .76, 0, TAU); g.clip();
        g.strokeStyle = ui.alpha(T.cyan, .26); g.lineWidth = 1.25; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-r * .62, r * .28); g.quadraticCurveTo(-r * .05, -r * .56, r * .58, -r * .14); g.stroke();
        g.strokeStyle = ui.alpha(T.gold, .26); g.lineWidth = 1;
        g.beginPath(); g.moveTo(-r * .56, r * .46); g.quadraticCurveTo(0, -r * .26, r * .56, r * .16); g.stroke();
        // 顶部跃星与底部场线刻度
        g.fillStyle = ui.alpha(T.goldHi, .65);
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8, sr = i % 2 ? r * .045 : r * .115;
          g.lineTo(Math.cos(a) * sr, -r * .50 + Math.sin(a) * sr);
        }
        g.closePath(); g.fill();
        g.restore();
        for (const sx of [-1, 1]) ui.circle(sx * r * .56, 0, r * .048, ui.alpha(T.gold, .72));
      }
      return;
    }
    // 正面「羽」：暖耀冠军金内盘 + 精致羽球翼纹浮雕
    ui.circle(0, 0, r * .81, ui.grad(-r * .75, -r * .75, r * .8, r * .8, [
      [0, '#fff7dc'], [.36, '#ffd985'], [.74, '#e5a43e'], [1, '#b67520'],
    ]), ui.alpha('#8a5416', .72), crisp ? 1.1 : 1.35);
    if (!crisp) {
      ui.circle(0, 0, r * .71, null, ui.alpha('#7a4a12', .26), .9);
      // 水印羽球徽记：5 片对称羽片 + 球托弧
      g.save();
      g.translate(0, r * .06);
      for (let i = -2; i <= 2; i++) {
        g.save();
        g.rotate(i * .21);
        g.fillStyle = 'rgba(122,74,18,.15)';
        g.beginPath();
        g.moveTo(-r * .055, r * .08);
        g.lineTo(-r * .09, -r * .42);
        g.quadraticCurveTo(0, -r * .54, r * .09, -r * .42);
        g.lineTo(r * .055, r * .08);
        g.closePath();
        g.fill();
        g.restore();
      }
      g.fillStyle = 'rgba(122,74,18,.19)';
      g.beginPath(); g.arc(0, r * .14, r * .14, 0, Math.PI); g.fill();
      g.restore();
      // 左右菱形星徽
      for (const sx of [-1, 1]) {
        const dx = sx * r * .56, s = r * .065;
        g.fillStyle = ui.alpha('#7a4a12', .68);
        g.beginPath(); g.moveTo(dx, -s); g.lineTo(dx + s * .75, 0); g.lineTo(dx, s); g.lineTo(dx - s * .75, 0); g.closePath(); g.fill();
      }
    }
  }

  /**
   * 纪念币：正面「羽」（纯耀金）、反面「跃」（玄青金银嵌纹）。
   * spin 为绕竖轴的转角（弧度），决定横向透视压缩、立体币缘厚度与扫光角度；
   * face 决定当前朝上的一面；opt 可传 { tilt, scale, glowColor, sheen }。
   */
  P.cupCoin = function (cx, cy, r, face, spin = 0, glow = 0, opt = {}) {
    const g = this.g, c = Math.cos(spin), s = Math.sin(spin);
    const sx = Math.max(.06, Math.abs(c)), crisp = r < 14;
    const scale = opt.scale || 1, tilt = opt.tilt || 0;
    const haloColor = opt.glowColor || (face === 'tail' ? T.cyan : T.gold);
    if (glow > 0) {
      const hr = r * 2.15 * scale;
      const halo = g.createRadialGradient(cx, cy, r * .15, cx, cy, hr);
      halo.addColorStop(0, this.alpha(haloColor, .38 * glow));
      halo.addColorStop(.52, this.alpha(haloColor, .14 * glow));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo; g.fillRect(cx - hr, cy - hr, hr * 2, hr * 2);
    }
    g.save();
    g.translate(cx, cy);
    if (tilt) g.rotate(tilt);
    if (scale !== 1) g.scale(scale, scale);

    // 1. 立体圆柱币缘：无缝包络前后两面，带金属高光与滚边防滑齿纹
    const halfThick = r * .125;
    const faceX = (c >= 0 ? 1 : -1) * s * halfThick, backX = -faceX;
    if (Math.abs(faceX - backX) > .55) {
      const dir = faceX >= backX ? 1 : -1;
      g.beginPath();
      if (dir > 0) {
        g.ellipse(backX, 0, r * sx, r, 0, Math.PI * .5, Math.PI * 1.5, false);
        g.ellipse(faceX, 0, r * sx, r, 0, -Math.PI * .5, Math.PI * .5, false);
      } else {
        g.ellipse(backX, 0, r * sx, r, 0, -Math.PI * .5, Math.PI * .5, false);
        g.ellipse(faceX, 0, r * sx, r, 0, Math.PI * .5, Math.PI * 1.5, false);
      }
      g.closePath();
      g.fillStyle = this.grad(0, -r, 0, r, [
        [0, '#5a350f'], [.18, '#b87a28'], [.36, '#ffebb3'], [.54, '#e2a03c'], [.82, '#8a541a'], [1, '#47280a'],
      ]);
      g.fill();
      g.strokeStyle = 'rgba(72,42,10,.6)'; g.lineWidth = .9; g.stroke();
      if (!crisp) {
        g.save();
        g.clip();
        for (let k = -7; k <= 7; k++) {
          const yy = Math.sin(k * .185) * r;
          g.strokeStyle = 'rgba(42,20,4,.42)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(-r, yy); g.lineTo(r, yy); g.stroke();
          g.strokeStyle = 'rgba(255,244,210,.22)'; g.lineWidth = .7;
          g.beginPath(); g.moveTo(-r, yy + .9); g.lineTo(r, yy + .9); g.stroke();
        }
        g.restore();
      }
    }

    // 2. 币面主体（按面中心与横向压缩变换）
    g.translate(faceX, 0);
    g.scale(sx, 1);
    const rimGrad = this.grad(-r + s * r * .32, -r, r + s * r * .32, r, [
      [0, '#fff5d6'], [.26, T.goldHi], [.58, T.gold], [.84, T.goldLo], [1, '#845016'],
    ]);
    this.circle(0, 0, r, rimGrad, 'rgba(92,54,14,.65)', crisp ? .8 : 1.1);
    // 外缘受光高光弧
    if (!crisp) {
      g.strokeStyle = 'rgba(255,252,232,.68)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, r - 1.1, Math.PI * .95, Math.PI * 1.68); g.stroke();
      // 连珠齿边
      const ticks = 32;
      g.fillStyle = 'rgba(104,62,14,.55)';
      for (let i = 0; i < ticks; i++) {
        const a = i * TAU / ticks;
        g.beginPath(); g.arc(Math.cos(a) * r * .89, Math.sin(a) * r * .89, r * .026, 0, TAU); g.fill();
      }
    }

    // 3. 内盘浮雕与字徽
    drawCoinRelief(this, r, face, crisp);
    if (sx > .24) {
      g.save();
      g.globalAlpha *= clamp01((sx - .24) / .35);
      const ch = face === 'tail' ? '跃' : '羽', fs = r * (crisp ? .94 : .86);
      if (face === 'tail') {
        this.text(ch, 0, 2, fs, 'rgba(4,10,18,.75)', 900, 'center');
        this.text(ch, 0, .6, fs, '#e8f8ff', 900, 'center');
      } else {
        this.text(ch, 0, 1.8, fs, 'rgba(255,248,224,.68)', 900, 'center');
        this.text(ch, 0, .6, fs, '#6b3e0d', 900, 'center');
      }
      g.restore();
    }

    // 4. 动态金属镜面扫光（随 spin 转角与落地脉冲在币面滑过）
    const sheenAlpha = opt.sheen ?? (.14 + Math.abs(s) * .22);
    if (!crisp && sheenAlpha > .01) {
      g.save();
      g.beginPath(); g.arc(0, 0, r * .96, 0, TAU); g.clip();
      const shift = s * r * .68 + (opt.sheenShift || 0) * r;
      g.fillStyle = this.grad(shift - r * .55, -r, shift + r * .55, r, [
        [0, 'rgba(255,255,255,0)'], [.42, `rgba(255,252,238,${sheenAlpha})`],
        [.52, `rgba(255,255,255,${sheenAlpha * 1.35})`], [.64, 'rgba(255,255,255,0)'],
      ]);
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
    g.restore();
  };

  // ==================== 羽冠试炼典藏卡牌（翻面发牌 / 稀有度材质 / 流派标签 / 契约双区 / 金卡流光） ====================
  P.cupTrialCardBack = function (w, h, r, kind) {
    const g = this.g, gold = kind === '金色', risk = kind === '契约', rare = kind === '珍藏' || kind === '招式进阶';
    const ink = gold ? T.goldHi : risk ? '#ff9b7d' : rare ? T.gold : T.cyan;
    this.rect(2, 6, w, h, 'rgba(2,6,14,.50)', r);
    this.rect(0, 0, w, h, this.grad(0, 0, w, h,
      gold ? [[0, '#624b22'], [.48, '#332717'], [1, '#14110f']]
        : risk ? [[0, '#4c2327'], [.48, '#28151c'], [1, '#120b12']]
          : [[0, '#253f57'], [.48, '#15283c'], [1, '#0a1624']]), r);
    g.save(); this.YY.rr(g, 0, 0, w, h, r); g.clip();
    // Diagonal metallic lattice
    g.strokeStyle = this.alpha(ink, .12); g.lineWidth = 1;
    for (let i = -h; i < w + h; i += 10) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    // Radial center aura
    const halo = g.createRadialGradient(w * .5, h * .48, 0, w * .5, h * .48, Math.max(w, h) * .56);
    halo.addColorStop(0, this.alpha(ink, gold ? .38 : .24)); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    // Concentric filigree rings
    const ringR = Math.min(w, h) * .35;
    g.strokeStyle = this.alpha(ink, .22); g.lineWidth = 1;
    g.beginPath(); g.arc(w * .5, h * .48, ringR, 0, TAU); g.stroke();
    g.strokeStyle = this.alpha(ink, .12);
    g.beginPath(); g.arc(w * .5, h * .48, ringR * 1.24, 0, TAU); g.stroke();
    // Inner double-framed diamond medallion
    const ds = Math.min(w, h) * .25;
    g.save(); g.translate(w * .5, h * .48); g.rotate(Math.PI / 4);
    this.rect(-ds - 3, -ds - 3, (ds + 3) * 2, (ds + 3) * 2, null, 4, this.alpha(ink, .26), .9);
    this.rect(-ds, -ds, ds * 2, ds * 2, 'rgba(7,14,25,.66)', 3, this.alpha(ink, .62), 1.2);
    g.restore();
    if (gold) this.cupCrownEmblem(w * .5, h * .48, Math.min(w, h) * .30, T.goldHi);
    else if (risk) this.icon('bolt', w * .5, h * .48, Math.min(w, h) * .24, '#ff9b7d');
    else this.shuttle(w * .5, h * .48, Math.min(w, h) * .36, .94);
    // Top glass edge sheen
    g.fillStyle = this.grad(0, 0, 0, 26, [[0, 'rgba(255,255,255,.10)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, w, 26);
    g.restore();
    this.rect(5, 5, w - 10, h - 10, null, Math.max(4, r - 3), this.alpha(ink, .24), .9);
    this.inkTicks(6, 6, w - 12, h - 12, this.alpha(ink, gold ? .68 : .42), 7, 3);
    this.rect(0, 0, w, h, null, r, this.alpha(ink, gold ? .86 : .52), gold ? 1.6 : 1.15);
  };

  P.cupTrialCard = function (c, x, y, w, h, opt = {}) {
    const g=this.g,Y=this.YY;
    const st=c.roleColor&&c.tier!=null?{ink:c.roleColor,hi:this.mixHex(c.roleColor,'#ffffff',.48),
      top:this.mixHex('#112335',c.roleColor,.30),mid:this.mixHex('#102032',c.roleColor,.12),bot:'#091525'}:TRIAL_STYLE[c.kind]||TRIAL_STYLE['球路'];
    const {ink,hi}=st;
    const gold = c.tier>=4||c.kind === '金色', rare = c.tier===3||c.kind === '珍藏' || c.kind === '招式进阶', risk = c.kind === '契约'||c.kind==='被动·契约';
    const sel = !!opt.selected, pressed = !!opt.pressed, still = this.P.web?.reducedMotion?.(), r = Math.min(11, w * .065);
    const dealAge = opt.dealAt != null && !still ? Math.max(0, this.now - opt.dealAt) : 9, delay = opt.delay || 0;
    const slide = still ? 1 : this.easeOut(clamp01((dealAge - delay) / .36)), flip = still ? 1 : clamp01((dealAge - delay - .09) / .28);
    const pickAge = !still && opt.pickAt != null ? Math.max(0, this.now - opt.pickAt) : 9;
    const pickPop = pickAge < .32 ? Math.sin((pickAge / .32) * Math.PI) * .038 : 0;
    const dy = (pressed ? 1.5 : 0) - (sel ? 4.5 : 0) + (1 - slide) * 24;
    const sx = Math.max(.05, Math.abs(Math.cos(flip * Math.PI))) * (1 + pickPop), sy = (1 + pickPop) * (.94 + slide * .06);
    const boosts = opt.synergyBoost, counts = opt.synergyCounts, willActivate = !!(boosts && boosts.size);

    g.save();
    g.translate(x + w / 2, y + h / 2 + dy);
    g.rotate((1 - slide) * (opt.spin ?? -.05));
    g.scale(sx, sy);
    g.translate(-w / 2, -h / 2);
    g.globalAlpha *= .25 + slide * .75;
    if (flip < .5) { this.cupTrialCardBack(w, h, r, c.kind); g.restore(); return; }

    // Outer ambient glow for selected, Gold, or synergy-activating cards
    if (sel || gold || willActivate) {
      const glowCol = sel || willActivate ? T.goldHi : ink;
      const gl = g.createRadialGradient(w * .5, h * .44, 0, w * .5, h * .44, Math.max(w, h) * .78);
      gl.addColorStop(0, this.alpha(glowCol, sel ? .34 : gold ? .20 : .16));
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.fillRect(-w * .16, -h * .14, w * 1.32, h * 1.28);
    }
    if (sel && !still && pickAge < .44) {
      const pk = this.easeOut(pickAge / .44), pd = pk * 7;
      g.save(); g.globalAlpha *= (1 - pk) * .80;
      this.rect(-pd, -pd, w + pd * 2, h + pd * 2, null, r + pd * .4, T.goldHi, 2.3 - pk * 1.3);
      g.restore();
    }

    // Card elevation shadow & main metallic enamel body
    this.rect(2, 7, w, h, 'rgba(2,6,14,.52)', r);
    this.rect(0, 0, w, h, this.grad(0, 0, w * .65, h, [
      [0, sel ? this.mixHex(st.top, T.gold, .20) : st.top],
      [.48, st.mid],
      [1, st.bot],
    ]), r);

    const pad = Math.max(10, Math.min(14, w * .065)), headH = Math.round(Math.min(96, Math.max(66, h * .36)));
    g.save(); this.YY.rr(g, 0, 0, w, h, r); g.clip();

    // Header radial aura spotlight behind medallion
    const wash = g.createRadialGradient(w * .76, headH * .52, 0, w * .76, headH * .52, Math.max(w, h) * .60);
    wash.addColorStop(0, this.alpha(ink, gold ? .46 : sel ? .40 : .28));
    wash.addColorStop(.6, this.alpha(ink, .08));
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = wash; g.fillRect(0, 0, w, headH + 28);

    // Rarity-specific surface textures & ambient particles
    if (gold) {
      g.strokeStyle = this.alpha(T.goldHi, .11); g.lineWidth = 1;
      for (let i = -h; i < w + h; i += 14) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
      this.cupRays(w * .76, headH * .52, Math.max(w, h) * .52, .20, still ? 0 : this.now * .18, T.goldHi);
      if (!still) for (let i = 0; i < 6; i++) {
        const seed = ((i * 3571 + 17) % 100) / 100, u = (this.now * (.16 + seed * .13) + seed) % 1;
        drawSpark(g, pad + (w - pad * 2) * ((i * 37 + 19) % 100 / 100), h - u * (h + 10), 2.3 + seed * 2.1, i % 2 ? '#fff9e6' : T.goldHi, Math.sin(u * Math.PI) * .52);
      }
    } else if (risk) {
      g.strokeStyle = 'rgba(255,120,96,.10)'; g.lineWidth = 1.25;
      for (let i = -h; i < w + h; i += 15) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * .55, h); g.stroke(); }
      if (!still) for (let i = 0; i < 3; i++) {
        const seed = ((i * 2113 + 7) % 100) / 100, u = (this.now * (.18 + seed * .12) + seed) % 1;
        drawSpark(g, pad + (w - pad * 2) * ((i * 43 + 23) % 100 / 100), h - u * (h * .8), 1.8 + seed * 1.4, '#ffb09c', Math.sin(u * Math.PI) * .36);
      }
    } else {
      g.strokeStyle = this.alpha(ink, .12); g.lineWidth = 1;
      g.beginPath(); g.arc(w * .76, headH * .52, Math.min(w * .33, headH * .74), 0, TAU); g.stroke();
      g.beginPath(); g.arc(w * .76, headH * .52, Math.min(w * .22, headH * .48), 0, TAU); g.stroke();
      if (rare && !still) for (let i = 0; i < 3; i++) {
        const seed = ((i * 1997 + 13) % 100) / 100, u = (this.now * (.16 + seed * .10) + seed) % 1;
        drawSpark(g, pad + (w - pad * 2) * ((i * 53 + 11) % 100 / 100), h - u * (h * .7), 1.8 + seed * 1.4, hi, Math.sin(u * Math.PI) * .38);
      }
    }

    // Subtle top glass lip highlight
    g.fillStyle = this.grad(0, 0, 0, 28, [[0, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, w, 28);

    // Dynamic metallic foil sheen sweep
    if (!still) {
      let su = -1;
      if (flip >= .5 && flip < 1) su = (flip - .5) * 2;
      else if (pickAge < .42) su = pickAge / .42;
      else if (gold || sel || rare || willActivate) {
        const cy = ((this.now + (opt.index || 0) * .7) / (gold ? 3.0 : 4.1)) % 1;
        if (cy < .26) su = cy / .26;
      }
      if (su >= 0 && su <= 1) {
        const swx = -w * .35 + su * w * 1.7;
        g.fillStyle = this.grad(swx - 28, 0, swx + 28, h, [
          [0, 'rgba(255,255,255,0)'],
          [.5, this.alpha(gold || sel ? T.goldHi : hi, pickAge < .42 ? .36 : gold ? .26 : .16)],
          [1, 'rgba(255,255,255,0)'],
        ]);
        g.fillRect(0, 0, w, h);
      }
    }
    // Top luminous ribbon trim
    this.rect(0, 0, w, 3.2, this.grad(0, 0, w, 0, [[0, ink], [.58, this.alpha(hi, .85)], [1, 'rgba(255,255,255,0)']]), 0);
    g.restore();

    // Recessed inner channel + main frame + corner filigree brackets
    this.rect(2.5, 2.5, w - 5, h - 5, null, Math.max(4, r - 2), this.alpha(sel ? T.goldHi : ink, gold ? .26 : .14), .8);
    this.rect(0, 0, w, h, null, r,
      sel ? this.grad(0, 0, w, h, [[0, '#fff7dc'], [.5, T.goldHi], [1, T.gold]])
        : gold ? this.grad(0, 0, w, h, [[0, '#fff2c2'], [.5, T.gold], [1, T.goldLo]])
          : willActivate ? this.alpha(T.goldHi, .86)
            : this.alpha(ink, rare || risk ? .76 : .50),
      sel ? 2.1 : gold || willActivate ? 1.7 : 1.2);
    if (gold || rare || sel) this.inkTicks(4, 4, w - 8, h - 8, this.alpha(sel ? T.goldHi : ink, gold || sel ? .68 : .40), 7, 3);

    // 1. 顶部区：类别签 + 角色/能耗/点数微签 + 徽记圆章 + 牌名
    if(c.tier>=3){
      const glint=c.tier===6?this.grad(0,0,w,0,[[0,'#7cfbff'],[.5,'#ffe9af'],[1,'#ff9cea']]):ink;
      this.rect(10,1,w-20,2.5,glint,1);
      if(!still)this.inkSheen(1,1,w-2,h-2,{radius:r,period:c.tier>=4?2.2:3.8,alpha:.2});
    }
    const typeName=c.tier!=null?c.role+' · '+c.kind+(c.kind==='学招'?' '+c.cost+'能':''):c.kind;
    const kindW = this.measure(typeName, 10, 800) + 14;
    this.rect(pad, 10, kindW, 18, 'rgba(5,12,23,.78)', 4.5, this.alpha(ink, .62), .9);
    this.rect(pad + 1, 12.5, 2.6, 13, ink, 1.3);
    this.text(typeName, pad + 8, 19.4, 10, c.roleColor||hi, 800, 'left',w-pad*2-52);

    const iconR = Math.min(31, headH * .355, w * .135), ix = w - pad - iconR - 2, iy = headH * .56;
    if (sel) {
      this.circle(w - 15, 16, 8.2, this.grad(w - 23, 8, w - 7, 24, [[0, '#fff7dc'], [.5, T.goldHi], [1, T.goldLo]]), 'rgba(58,42,16,.65)', 1);
      this.icon('check', w - 15, 16.4, 10, '#3a2a10');
    }
    const subTag = c.tier!=null?null:c.price ? { text: c.price + '点', col: c.price === 3 ? T.goldHi : hi } : c.role ? { text: c.role, col: c.roleColor || T.goldHi } : c.cost > 0 ? { text: c.cost + '能', col: T.cyan } : null;
    if (subTag) {
      const rw = this.measure(subTag.text, 9.5, 850) + 11, rx = pad + kindW + 5;
      if (rx + rw <= ix - iconR - 6) {
        this.rect(rx, 10, rw, 18, this.alpha(subTag.col, .18), 4.5, this.alpha(subTag.col, .65), .9);
        this.text(subTag.text, rx + rw / 2, 19.4, 9.5, subTag.col, 850, 'center');
      }
    }

    // Layered emblem medallion with halo + outer orbit ring
    const medGlow = g.createRadialGradient(ix, iy, iconR * .2, ix, iy, iconR * 1.5);
    medGlow.addColorStop(0, this.alpha(ink, gold || sel ? .36 : .22));
    medGlow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = medGlow; g.fillRect(ix - iconR * 1.5, iy - iconR * 1.5, iconR * 3, iconR * 3);
    this.circle(ix, iy, iconR + 4.2, this.alpha(ink, .08), this.alpha(ink, .28), 1);
    this.circle(ix, iy, iconR, this.grad(ix - iconR, iy - iconR, ix + iconR, iy + iconR, [[0, this.alpha(ink, .32)], [1, 'rgba(6,14,25,.86)']]), this.alpha(gold ? T.goldHi : ink, .76), 1.3);
    if (!require('./cup-illustrations').draw(this,c,ix,iy,iconR*1.9))this.icon(c.icon || 'spark', ix, iy, iconR * 1.04, gold ? T.goldHi : hi);

    const titleMaxW = Math.max(58, ix - iconR - pad - 8);
    let titleSize = Math.min(20, Math.max(13.5, w / 9.5));
    while (titleSize > 10.5 && this.measure(c.name, titleSize, 900) > titleMaxW) titleSize -= .5;
    this.text(c.name, pad, headH * .69, titleSize, sel || gold ? T.goldHi : T.text, 900, 'left', titleMaxW);

    const sepY = headH + 2;
    g.fillStyle = this.grad(pad, sepY, w - pad, sepY, [[0, this.alpha(ink, .62)], [.55, this.alpha(hi, .28)], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(pad, sepY, w - pad * 2, 1.1);

    // 3. 底部流派共鸣脚条（预留固定高度，绝不挤动正文）
    const tags = c.tags || [], archs = Y.CupTrial?.archetypes;
    const hasFooter = tags.length > 0 && !!archs || !!c.combo;
    const footH = hasFooter ? 27 : 0, footY = h - footH;

    // 2. 中部效果面板：嵌入式玻璃质感 + 属性胶囊 / 契约双区
    const bodyY = sepY + 8, bodyH = Math.max(44, footY - bodyY - (hasFooter ? 6 : 10));
    if (risk && c.benefit && c.cost) {
      const sH = Math.max(26, (bodyH - 6) / 2), cy2 = bodyY + sH + 6;
      this.rect(pad, bodyY, w - pad * 2, sH, this.grad(pad, bodyY, pad, bodyY + sH, [[0, 'rgba(26,68,52,.52)'], [1, 'rgba(14,38,32,.56)']]), 6, 'rgba(158,228,184,.48)', .95);
      this.rect(pad + 1, bodyY + 5, 2.8, sH - 10, T.green, 1.4);
      this.fitWrap('收益  ' + c.benefit, pad + 9, bodyY + 10, w - pad * 2 - 14, sH - 6, '#cbf7db', { size: 12.5, min: 9.5, weight: 750, lead: 1.22 });
      this.rect(pad, cy2, w - pad * 2, sH, this.grad(pad, cy2, pad, cy2 + sH, [[0, 'rgba(92,32,30,.52)'], [1, 'rgba(46,16,20,.58)']]), 6, 'rgba(255,150,139,.48)', .95);
      this.rect(pad + 1, cy2 + 5, 2.8, sH - 10, T.red, 1.4);
      this.fitWrap('代价  ' + c.cost, pad + 9, cy2 + 10, w - pad * 2 - 14, sH - 6, '#ffc2b8', { size: 12.5, min: 9.5, weight: 700, lead: 1.22 });
    } else {
      const chips = c.tier!=null?[]:statChips(c.stats), cH = chips.length ? 22 : 0;
      const boxH = Math.max(32, bodyH - cH - (chips.length ? 4 : 0));
      this.rect(pad, bodyY, w - pad * 2, boxH,
        this.grad(pad, bodyY, pad, bodyY + boxH, [[0, 'rgba(8,18,32,.62)'], [1, 'rgba(5,12,22,.72)']]),
        6.5, this.alpha(ink, gold ? .36 : .24), .95);
      this.rect(pad + 1, bodyY + 6, 2.6, Math.max(6, boxH - 12), this.alpha(ink, .82), 1.3);
      const contentW = w - pad * 2 - 20;
      const offset = 12;
      this.fitWrap(c.desc, pad + 12, bodyY + offset, contentW, Math.max(20, boxH - offset + 1), gold ? '#fff4d8' : T.text, { size: 13.5, min: 10, weight: 650, lead: 1.3 });
      if (chips.length) {
        let cx0 = pad, chipY = bodyY + boxH + 5;
        for (const ch of chips) {
          const col = ch.good ? T.green : T.red, cw0 = this.measure(ch.text, 9.5, 800) + 12;
          if (cx0 + cw0 > w - pad + 2) break;
          this.rect(cx0, chipY, cw0, 17, this.alpha(col, .17), 4.5, this.alpha(col, .56), .85);
          this.text(ch.text, cx0 + cw0 / 2, chipY + 8.8, 9.5, col, 800, 'center');
          cx0 += cw0 + 5;
        }
      }
    }

    // 底部流派共鸣条：显示实时进度与归属流派
    if (hasFooter) {
      g.save(); this.YY.rr(g, 0, 0, w, h, r); g.clip();
      g.fillStyle = 'rgba(4,10,19,.74)'; g.fillRect(0, footY, w, footH);
      g.fillStyle = willActivate ? this.alpha(T.gold, .54) : 'rgba(154,205,240,.14)'; g.fillRect(0, footY, w, 1);
      g.restore();
      let tx = pad, ty = footY + footH / 2 + .3;
      if(c.combo){
        const done=!c.combo.missing.length,tone=done?T.green:T.goldHi;
        const title=c.combo.name+'  '+c.combo.next+'/'+c.combo.ids.length+(done?' · 集齐':'');
        this.text(title,w-pad,ty,10.5,tone,850,'right',w-2*pad-30);
        if(c.direction)this.text(archs[c.direction].short,pad,ty,10,archs[c.direction].color,800,'left',26);
      }
      for (const tid of c.combo?[]:tags.slice(0, 2)) {
        const ar = archs[tid]; if (!ar) continue;
        const wt = boosts?.has(tid), cur = counts ? (counts[tid] || 0) : null;
        const next = cur != null ? cur + 1 : null, goal = next != null ? (next <= 2 ? 2 : 4) : null;
        const isDir = c.direction === tid;
        const lb = c.tier!=null?ar.short+(isDir?' '+next+(next===2?' · 共鸣':' ✓'):''):c.price ? ar.short + (isDir ? ' ✓' : '') : wt ? ar.short + (next === 4 ? ' 升级' : ' 激活') : cur != null ? ar.short + (cur >= 4 ? ' 已满' : ' ' + next + '/' + goal) : ar.short;
        const fz = 9.5, tw = this.measure(lb, fz, 800) + 14;
        if (tx + tw > w - pad + 2) break;
        const col = wt ? T.goldHi : ar.color;
        this.rect(tx, ty - 8.5, tw, 17, this.alpha(wt ? T.gold : ar.color, wt || isDir ? .26 : .14), 4.5, this.alpha(col, wt || isDir ? .88 : .48), .9);
        this.text(lb, tx + tw / 2, ty, fz, col, 800, 'center');
        tx += tw + 5;
      }
    }
    if (opt.dim) { g.fillStyle = 'rgba(5,11,20,.20)'; this.YY.rr(g, 0, 0, w, h, r); g.fill(); }
    g.restore();
  };
};
module.exports.PLAN = PLAN;
module.exports.TRIAL_STYLE = TRIAL_STYLE;
