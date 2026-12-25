/* 羽跃对决 · 场馆：静态层（缓存）+ 动态层（灯光、观众、天气、霓虹） */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
  const NUMF = '"DIN Alternate","Bahnschrift","Arial Black",sans-serif';
  YY.FONT = FONT; YY.NUMF = NUMF;
  const nativeCanvas = Boolean(YY.platform?.wx);
  // Some mini game runtimes ignore CSS weight values such as 650 or 850.
  // Use the native common subset so a rejected assignment cannot inherit the last label's size.
  const canvasFont = YY.canvasFont = function (size, weight, family = FONT, style) {
    const prefix = style ? style + ' ' : '';
    if (nativeCanvas) {
      const bold = weight === 'bold' || weight >= 600 ? 'bold ' : '';
      const px = Number.isFinite(size) ? Math.max(1, Math.round(size)) : 12;
      return `${prefix}${bold}${px}px sans-serif`;
    }
    return `${prefix}${weight ? weight + ' ' : ''}${size}px ${family}`;
  };

  // Kit numbers and court markers use world units. Scale the transform so the
  // native font still uses whole pixels without changing the on-court size.
  YY.fillLocalText = function (g, text, x, y, size, weight, family, style) {
    const px = 12, scale = size / px;
    g.save(); g.translate(x, y); g.scale(scale, scale);
    g.font = canvasFont(px, weight, family, style);
    g.fillText(text, 0, 0);
    g.restore();
  };

  /** 屏幕几何：世界坐标 → 屏幕（不含镜像与镜头） */
  YY.geometry = function (W, H, touch, replay = false) {
    // 手机横屏：镜头更近、俯角更大，球场呈近宽远窄的透视梯形，人物占画面更大比例
    // 图鉴没有触控区。镜头保留后场和高球所需的空间，把空置的场边收进来。
    const bottom = H * (replay ? .06 : touch ? .145 : .055);
    const top = replay ? H * .055 : touch ? Math.max(36, H * .072) : Math.max(52, H * .095);
    const span = replay ? 15.0 : touch ? 14.25 : 15.8;
    const sc = Math.min(W / span, (H - bottom - top) / (touch ? 5.15 : 6.55));
    const gy = H - bottom - 0.35 * sc;
    const V = touch ? { W, H, sc, gy, cx: W / 2, ox: 0.02 * sc, oy: 0.19 * sc, pz: 0.05 }
      : { W, H, sc, gy, cx: W / 2, ox: 0.1 * sc, oy: 0.085 * sc, pz: 0 };
    V.standTop = gy - 5.8 * sc;
    V.adTop = gy - (touch ? 1.5 : 1.3) * sc; // 俯角更大时地板更深，广告牌随之后移
    V.adH = 0.55 * sc;
    V.floorTop = V.adTop + V.adH;
    // 深度 z（+z 靠近镜头）带透视缩放：选手所在的 z=0 平面与旧投影完全一致
    V.depth = (z) => Math.max(0.3, 1 + z * V.pz);
    V.P = (x, y, z) => { const k = V.depth(z); return [V.cx + x * sc * k + z * V.ox, gy - y * sc * k + z * V.oy]; };
    return V;
  };

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  YY.rr = rr;
  function quad(g, V, x0, x1, z0, z1) {
    const a = V.P(x0, 0, z0), b = V.P(x1, 0, z0), c = V.P(x1, 0, z1), d = V.P(x0, 0, z1);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath();
  }
  function seg(g, V, x0, z0, x1, z1) {
    const a = V.P(x0, 0, z0), b = V.P(x1, 0, z1);
    g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
  }
  const HW = 3.05, SW = 2.59;
  /** 球场线 */
  function courtLines(g, V, col, w) {
    g.beginPath();
    for (const z of [-HW, HW, -SW, SW]) seg(g, V, -C.HALF, z, C.HALF, z);
    for (const x of [-C.HALF, C.HALF, -C.SHORT_LINE, C.SHORT_LINE, -C.LONG_LINE, C.LONG_LINE]) seg(g, V, x, -HW, x, HW);
    seg(g, V, -C.HALF, 0, -C.SHORT_LINE, 0);
    seg(g, V, C.SHORT_LINE, 0, C.HALF, 0);
    g.strokeStyle = col;
    g.lineWidth = w;
    g.stroke();
  }
  function court(g, V, surround, main, line, noise) {
    // 专业羽球地胶外沿投影与厚边，让地胶从场馆地板上立体浮起
    g.save();
    quad(g, V, -C.HALF - 0.98, C.HALF + 0.98, -HW - 0.98, HW + 0.98);
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill();
    quad(g, V, -C.HALF - 0.9, C.HALF + 0.9, -HW - 0.9, HW + 0.9);
    const sa = V.P(0, 0, -HW - 0.9), sb = V.P(0, 0, HW + 0.9);
    const sgr = g.createLinearGradient(0, sa[1], 0, sb[1]);
    sgr.addColorStop(0, YY.shade(surround, 0.84));
    sgr.addColorStop(0.55, surround);
    sgr.addColorStop(1, YY.shade(surround, 1.12));
    g.fillStyle = sgr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = Math.max(1, V.sc * 0.022); g.stroke();
    quad(g, V, -C.HALF, C.HALF, -HW, HW);
    const a = V.P(0, 0, -HW), b = V.P(0, 0, HW);
    const gr = g.createLinearGradient(0, a[1], 0, b[1]);
    gr.addColorStop(0, YY.shade(main, 0.86));
    gr.addColorStop(0.48, main);
    gr.addColorStop(1, YY.shade(main, 1.12));
    g.fillStyle = gr; g.fill();
    g.save(); quad(g, V, -C.HALF, C.HALF, -HW, HW); g.clip();
    // 柔润球场中心聚光反光带与双侧斜光高光，提升赛场材质质感
    const sheen = g.createRadialGradient(V.cx, V.gy, V.sc * 0.4, V.cx, V.gy, V.sc * 7.2);
    sheen.addColorStop(0, 'rgba(255,255,245,0.14)');
    sheen.addColorStop(0.55, 'rgba(255,255,245,0.04)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = sheen; g.fillRect(0, a[1] - 4, V.W, b[1] - a[1] + 8);
    // 细微地胶横向拼接压纹
    g.strokeStyle = 'rgba(0,0,0,0.045)'; g.lineWidth = 1;
    g.beginPath();
    for (let z = -HW + 0.76; z < HW; z += 0.76) seg(g, V, -C.HALF, z, C.HALF, z);
    g.stroke();
    if (noise) {
      const r = rng(7);
      g.fillStyle = 'rgba(0,0,0,0.055)';
      for (let i = 0; i < 900; i++) {
        const p = V.P(-C.HALF + r() * C.HALF * 2, 0, -HW + r() * HW * 2);
        g.fillRect(p[0], p[1], 1.2, 1.2);
      }
      g.fillStyle = 'rgba(255,255,255,0.035)';
      for (let i = 0; i < 320; i++) {
        const p = V.P(-C.HALF + r() * C.HALF * 2, 0, -HW + r() * HW * 2);
        g.fillRect(p[0], p[1], 1.1, 1.1);
      }
    }
    g.restore();
    if (line) {
      const lw = Math.max(1.6, V.sc * 0.048);
      // 柔和暗边衬托，让界线在不同光照场馆中都利落清晰
      courtLines(g, V, 'rgba(0,0,0,0.22)', lw + 1.4);
      courtLines(g, V, line, lw);
    }
    g.restore();
  }

  /** 观众条带（每排一张画布，便于做欢呼波浪） */
  function crowdStrips(V, seed, opts) {
    const r = rng(seed);
    const rows = 6;
    const top = V.standTop + V.sc * 0.5, bot = V.adTop + V.sc * 0.1;
    const rh = (bot - top) / rows;
    const strips = [];
    for (let row = 0; row < rows; row++) {
      const c = YY.platform.createCanvas();
      const dpr = V.dpr || 1;
      const h = rh * 1.9;
      c.width = Math.max(1, Math.round(V.W * dpr)); c.height = Math.max(1, Math.round(h * dpr));
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = rh * (0.34 + row * 0.03);
      const n = Math.floor(V.W / (s * 1.25));
      const light = (opts.light || 0.55) + row * (opts.lightStep || 0.08);
      for (let i = 0; i < n; i++) {
        if (r() < (opts.empty || 0.05)) continue;
        const x = (i + 0.5 + (r() - 0.5) * 0.5) * (V.W / n);
        const y = h - rh * 0.25 + (r() - 0.5) * rh * 0.15;
        const shirt = opts.shirts[Math.floor(r() * opts.shirts.length)];
        const skin = opts.skins[Math.floor(r() * opts.skins.length)];
        g.globalAlpha = opts.alpha != null ? opts.alpha : 1;
        g.fillStyle = YY.shade(shirt, light);
        rr(g, x - s * 0.62, y - s * 1.1, s * 1.24, s * 1.4, s * 0.45); g.fill();
        g.fillStyle = YY.shade(skin, light);
        g.beginPath(); g.arc(x, y - s * 1.45, s * 0.42, 0, Math.PI * 2); g.fill();
        g.fillStyle = YY.shade(opts.hairs[Math.floor(r() * opts.hairs.length)], light);
        g.beginPath(); g.arc(x, y - s * 1.55, s * 0.42, Math.PI * 1.05, Math.PI * 1.95); g.fill();
        if (r() < (opts.flags != null ? opts.flags : 0.1)) { // 举旗 / 灯牌
          g.fillStyle = YY.shade(r() < 0.5 ? '#ff4b55' : '#2f9bff', light + 0.1);
          g.fillRect(x + s * 0.3, y - s * 3.1, s * 1.3, s * 0.85);
          g.fillStyle = 'rgba(255,255,255,0.7)';
          g.fillRect(x + s * 0.3, y - s * 3.1, s * 0.08, s * 2.2);
        }
      }
      strips.push({ c, y: top + row * rh + rh - h, h, row });
    }
    return strips;
  }

  // ======================================================================
  // 场馆一：星光体育馆（夜场室内）
  // ======================================================================
  const arena = {
    id: 'arena', name: '星光体育馆', desc: '夜场聚光灯 · 抛光木地板', glossy: 0.22,
    shadow: { skew: 0, len: 1, alpha: 0.38 },
    paintFar(g, V) {
      const { W, H, sc } = V;
      const bg = g.createLinearGradient(0, 0, 0, V.adTop);
      bg.addColorStop(0, '#05071a'); bg.addColorStop(0.5, '#10143a'); bg.addColorStop(1, '#1b1d4c');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // 屋顶钢拱与桁架结构（增加纵深空间感）
      const ty = Math.max(14, V.standTop - 1.7 * sc);
      g.strokeStyle = 'rgba(95,120,185,0.22)'; g.lineWidth = Math.max(1.5, sc * 0.045);
      for (let i = 0; i < 3; i++) {
        const ay = ty - sc * (0.2 + i * 0.35);
        g.beginPath(); g.moveTo(0, ay + sc * 0.5); g.quadraticCurveTo(W * 0.5, ay - sc * 0.45, W, ay + sc * 0.5); g.stroke();
      }
      g.strokeStyle = 'rgba(130,148,210,0.34)'; g.lineWidth = Math.max(1, sc * 0.032);
      g.beginPath(); g.moveTo(0, ty); g.lineTo(W, ty); g.moveTo(0, ty + sc * 0.32); g.lineTo(W, ty + sc * 0.32);
      for (let x = 0; x < W; x += sc * 0.6) { g.moveTo(x, ty); g.lineTo(x + sc * 0.3, ty + sc * 0.32); g.lineTo(x + sc * 0.6, ty); }
      g.stroke();
      // 屋顶悬吊中央计分屏剪影与细微蓝金灯饰
      const jw = sc * 2.2, jh = sc * 0.62, jx = W * 0.5 - jw / 2, jy = Math.max(2, ty - sc * 0.14);
      g.fillStyle = '#0c132d'; rr(g, jx, jy, jw, jh, 4); g.fill();
      g.strokeStyle = 'rgba(255,212,126,0.42)'; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = 'rgba(98,214,255,0.18)'; g.fillRect(jx + 5, jy + 5, jw - 10, jh - 10);
      g.fillStyle = 'rgba(255,222,140,0.55)'; g.fillRect(jx + jw * 0.2, jy + jh * 0.46, jw * 0.6, 1.5);
      V.lamps = [];
      for (let i = 0; i < 6; i++) {
        const lx = W * (0.09 + i * 0.164), ly = ty + sc * 0.42;
        V.lamps.push([lx, ly]);
        const gl = g.createRadialGradient(lx, ly, 2, lx, ly, sc * 1.9);
        gl.addColorStop(0, 'rgba(255,248,224,0.62)'); gl.addColorStop(0.45, 'rgba(190,224,255,0.18)'); gl.addColorStop(1, 'rgba(255,244,214,0)');
        g.fillStyle = gl; g.fillRect(lx - sc * 1.9, ly - sc * 1.9, sc * 3.8, sc * 3.8);
        g.fillStyle = '#2a2f55'; rr(g, lx - sc * 0.30, ly - sc * 0.14, sc * 0.60, sc * 0.22, 3); g.fill();
        g.strokeStyle = 'rgba(160,185,245,0.35)'; g.lineWidth = 1; g.stroke();
        g.fillStyle = '#fffef2'; rr(g, lx - sc * 0.24, ly + sc * 0.02, sc * 0.48, sc * 0.08, 2); g.fill();
      }
      // 看台
      const st = V.standTop, sb = V.adTop + V.adH * 0.5;
      const tiers = 6;
      for (let i = 0; i < tiers; i++) {
        const y0 = st + (i / tiers) * (sb - st), y1 = st + ((i + 1) / tiers) * (sb - st);
        const gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, i % 2 ? '#1c2155' : '#20265e'); gr.addColorStop(1, '#141842');
        g.fillStyle = gr; g.fillRect(0, y0, W, y1 - y0);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y0, W, 1);
      }
      for (let i = 1; i < 6; i++) {
        const x = (W / 6) * i;
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x - sc * 0.18, st, sc * 0.36, sb - st);
      }
      // 上层看台冠军横幅（沉稳赛场黑金配色，与新 UI 风格统一）
      const by = st - sc * 0.34;
      const ban = g.createLinearGradient(0, by, 0, by + sc * 0.34);
      ban.addColorStop(0, '#1c3350'); ban.addColorStop(1, '#0d1a2e');
      g.fillStyle = ban; g.fillRect(0, by, W, sc * 0.34);
      g.fillStyle = '#ffcf76'; g.fillRect(0, by, W, 1.5); g.fillRect(0, by + sc * 0.34 - 1.5, W, 1.5);
      // 两侧主题色斜切装饰条
      for (const [sx, col] of [[W * 0.24, '#ff685e'], [W * 0.76, '#64c8ff']]) {
        g.fillStyle = col;
        g.beginPath(); g.moveTo(sx - sc * 0.4, by + 2); g.lineTo(sx + sc * 0.4, by + 2); g.lineTo(sx + sc * 0.25, by + sc * 0.32); g.lineTo(sx - sc * 0.55, by + sc * 0.32); g.closePath(); g.fill();
      }
      g.fillStyle = '#fff8ec';
      g.font = canvasFont(Math.round(sc * 0.19), 900); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('羽跃杯 · 冠军赛场', W * 0.5, by + sc * 0.175);
      // 两侧锦标挂旗（金色滚边）
      for (const [x, col, ch] of [[W * 0.045, '#d63b4b', '羽'], [W * 0.955, '#2b7de0', '跃']]) {
        const fg = g.createLinearGradient(x, ty + sc * 0.4, x, ty + sc * 2.5);
        fg.addColorStop(0, col); fg.addColorStop(1, YY.shade(col, 0.52));
        g.fillStyle = fg;
        g.beginPath(); g.moveTo(x - sc * 0.34, ty + sc * 0.4); g.lineTo(x + sc * 0.34, ty + sc * 0.4);
        g.lineTo(x + sc * 0.34, ty + sc * 2.55); g.lineTo(x, ty + sc * 2.25); g.lineTo(x - sc * 0.34, ty + sc * 2.55); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,215,130,0.65)'; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = '#fff8ec';
        g.font = canvasFont(Math.round(sc * 0.28), 900);
        g.fillText(ch, x, ty + sc * 1.25);
      }
    },
    paintNear(g, V) {
      const { W, H, sc } = V;
      // LED 广告板框
      g.fillStyle = '#0b0d1c'; g.fillRect(0, V.adTop - 3, W, V.adH + 6);
      g.fillStyle = '#05060f'; g.fillRect(0, V.adTop, W, V.adH);
      // 木地板
      const ft = V.floorTop;
      const fl = g.createLinearGradient(0, ft, 0, H);
      fl.addColorStop(0, '#4a2a14'); fl.addColorStop(0.4, '#7a4724'); fl.addColorStop(1, '#a8693a');
      g.fillStyle = fl; g.fillRect(0, ft, W, H - ft);
      const r = rng(3);
      let y = ft + 3, k = 0;
      while (y < H) {
        const h = 4 + (y - ft) * 0.07;
        g.fillStyle = k % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,220,170,0.03)';
        g.fillRect(0, y, W, h);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y, W, 1);
        g.fillStyle = 'rgba(0,0,0,0.12)';
        for (let x = r() * 80; x < W; x += 60 + r() * 120) g.fillRect(x, y, 1, h);
        y += h; k++;
      }
      // 地板反光
      const sh = g.createRadialGradient(V.cx, V.gy, 10, V.cx, V.gy, W * 0.55);
      sh.addColorStop(0, 'rgba(255,240,210,0.18)'); sh.addColorStop(1, 'rgba(0,0,0,0.3)');
      g.fillStyle = sh; g.fillRect(0, ft, W, H - ft);
      court(g, V, '#155a3f', '#1f8a5c', 'rgba(255,255,255,0.95)', true);
      // 裁判椅（球网后方）：金属高脚梯 + 软垫椅背 + 计时平板细节
      const base = V.P(0, 0, -4.6), seat = V.P(0, 1.55, -4.6);
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.beginPath(); g.ellipse(base[0], base[1], sc * 0.44, sc * 0.09, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#303854'; g.lineWidth = Math.max(2.2, sc * 0.055);
      g.beginPath();
      g.moveTo(base[0] - sc * 0.32, base[1]); g.lineTo(seat[0] - sc * 0.18, seat[1]);
      g.moveTo(base[0] + sc * 0.32, base[1]); g.lineTo(seat[0] + sc * 0.18, seat[1]);
      for (let i = 1; i < 4; i++) { const yy = base[1] - (base[1] - seat[1]) * (i / 4); g.moveTo(base[0] - sc * 0.26, yy); g.lineTo(base[0] + sc * 0.26, yy); }
      g.stroke();
      g.strokeStyle = 'rgba(180,202,240,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(base[0] - sc * 0.30, base[1]); g.lineTo(seat[0] - sc * 0.16, seat[1]); g.stroke();
      g.fillStyle = '#242b47'; rr(g, seat[0] - sc * 0.30, seat[1] - sc * 0.09, sc * 0.60, sc * 0.14, 3); g.fill();
      g.fillStyle = '#ffd27a'; g.fillRect(seat[0] - sc * 0.26, seat[1] - sc * 0.09, sc * 0.52, 1.5);
      g.fillStyle = '#e8ecf4'; rr(g, seat[0] - sc * 0.16, seat[1] - sc * 0.62, sc * 0.32, sc * 0.55, sc * 0.1); g.fill();
      g.fillStyle = '#2b3a60'; g.fillRect(seat[0] - sc * 0.14, seat[1] - sc * 0.35, sc * 0.28, sc * 0.12);
      g.fillStyle = '#e7b993'; g.beginPath(); g.arc(seat[0], seat[1] - sc * 0.78, sc * 0.135, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#20222c'; g.beginPath(); g.arc(seat[0], seat[1] - sc * 0.83, sc * 0.138, Math.PI, 0); g.fill();
    },
    init(V, R) {
      const st = { cheer: 0, flashes: [], motes: [], led: null };
      st.strips = crowdStrips(V, 11, {
        shirts: ['#ff4b55', '#2f9bff', '#d9dce8', '#ffd23f', '#3a3f6b', '#ff8a3d', '#6a4cd6', '#3a3f6b', '#2a2f55'],
        skins: ['#f1c7a1', '#e0ac85', '#c98e64', '#f5d4b5'], hairs: ['#1b1416', '#3a2a20', '#6b4a2d', '#111'],
        light: 0.3, lightStep: 0.055,
      });
      for (let i = 0; i < 46; i++) st.motes.push({ x: Math.random(), y: Math.random(), s: Math.random() });
      return st;
    },
    event(st, type, d) {
      if (type === 'point') { st.cheer = 1; st.led = { text: d.text, color: d.color, t: 0 }; }
      if (type === 'smash') st.cheer = Math.max(st.cheer, 0.45);
      if (type === 'over') { st.cheer = 1.4; st.led = { text: d.text, color: d.color, t: -1.5 }; }
    },
    nearTop(V) { return Math.min(V.adTop - 6, V.P(0, 2.6, -4.6)[1]); },
    bakeFar(g, V) {
      // 聚光灯光柱（静态烘焙，省去每帧大面积叠加混合）
      g.globalCompositeOperation = 'lighter';
      for (const [lx, ly] of V.lamps || []) {
        const fx = V.cx + (lx - V.cx) * 0.35, fy = V.gy;
        const w0 = V.sc * 0.2, w1 = V.sc * 1.5;
        const gr = g.createLinearGradient(lx, ly, fx, fy);
        gr.addColorStop(0, 'rgba(255,240,205,0.16)'); gr.addColorStop(1, 'rgba(255,240,205,0.0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(lx - w0, ly); g.lineTo(lx + w0, ly); g.lineTo(fx + w1, fy); g.lineTo(fx - w1, fy); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    },
    afterCrowd(g, V) {
      // 看台暗部：让视觉焦点回到明亮的球场
      const hz = g.createLinearGradient(0, V.standTop, 0, V.adTop);
      hz.addColorStop(0, 'rgba(6,8,26,0.55)'); hz.addColorStop(1, 'rgba(6,8,26,0.12)');
      g.fillStyle = hz; g.fillRect(0, V.standTop - V.sc * 0.4, V.W, V.adTop - V.standTop + V.sc * 0.4);
    },
    drawFar(ctx, R, t, st, dt) {
      st.cheer = Math.max(0, st.cheer - dt * 0.45);
      if (st.liveCrowd) {
        for (const s of st.strips) {
          const bounce = Math.abs(Math.sin(t * 11 + s.row * 0.9)) * st.cheer * s.h * 0.16;
          ctx.drawImage(s.c, 0, s.y - bounce, R.W, s.h);
        }
        this.afterCrowd(ctx, R.V);
      }
      // 观众闪光灯
      const rate = 0.6 + st.cheer * 26;
      if (Math.random() < rate * dt) st.flashes.push({ x: Math.random() * R.W, y: R.V.standTop + Math.random() * (R.V.adTop - R.V.standTop), t: 0 });
      ctx.globalCompositeOperation = 'lighter';
      for (let i = st.flashes.length - 1; i >= 0; i--) {
        const f = st.flashes[i];
        f.t += dt;
        if (f.t > 0.25) { st.flashes.splice(i, 1); continue; }
        const a = 1 - f.t / 0.25, s = R.sc * 0.18 * a;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(f.x - s, f.y - 1, s * 2, 2); ctx.fillRect(f.x - 1, f.y - s, 2, s * 2);
      }
      // 光柱中的浮尘
      for (const m of st.motes) {
        m.y -= dt * 0.01 * (0.5 + m.s); m.x += Math.sin(t + m.s * 10) * dt * 0.004;
        if (m.y < 0) m.y = 1;
        const x = m.x * R.W, y = R.V.standTop + m.y * (R.gy - R.V.standTop);
        ctx.fillStyle = `rgba(255,240,210,${0.25 + 0.3 * Math.sin(t * 2 + m.s * 9) ** 2})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    drawNear(ctx, R, t, st, dt) {
      const V = R.V;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, V.adTop, R.W, V.adH); ctx.clip();
      const h = V.adH;
      if (st.led && st.led.t < 2.2) {
        st.led.t += dt;
        const on = Math.floor(t * 8) % 2 === 0;
        const gr = ctx.createLinearGradient(0, V.adTop, 0, V.adTop + h);
        gr.addColorStop(0, st.led.color); gr.addColorStop(1, YY.shade(st.led.color, 0.45));
        ctx.fillStyle = on ? gr : '#05060f';
        ctx.fillRect(0, V.adTop, R.W, h);
        ctx.fillStyle = on ? '#fff' : st.led.color;
        ctx.font = canvasFont(Math.round(h * 0.62), 900, undefined, 'italic'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 3; i++) ctx.fillText(st.led.text, R.W * (0.17 + i * 0.33), V.adTop + h / 2);
      }
      // 平时柔和赛场光带（无刺眼闪烁）
      if (!st.led || st.led.t >= 2.2) {
        const ribbon = ctx.createLinearGradient(0, V.adTop, R.W, V.adTop);
        const shift = (t * 0.08) % 1;
        ribbon.addColorStop(0, '#091526');
        ribbon.addColorStop(Math.max(0.05, Math.min(0.95, shift)), '#183758');
        ribbon.addColorStop(1, '#091526');
        ctx.fillStyle = ribbon; ctx.fillRect(0, V.adTop, R.W, h);
        ctx.fillStyle = 'rgba(255,207,118,0.42)'; ctx.fillRect(0, V.adTop, R.W, 1.2);
        ctx.fillStyle = 'rgba(134,220,255,0.22)'; ctx.fillRect(0, V.adTop + h - 1, R.W, 1);
      }
      // LED 点阵质感
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      for (let y = V.adTop; y < V.adTop + h; y += 3) ctx.fillRect(0, y, R.W, 1);
      ctx.restore();
    },
  };

  // ======================================================================
  // 场馆二：落日天台（户外黄昏）
  // ======================================================================
  const sunset = {
    id: 'sunset', name: '落日天台', desc: '城市黄昏 · 串灯与晚风', glossy: 0,
    shadow: { skew: -1.6, len: 2.4, alpha: 0.32 },
    paintFar(g, V) {
      const { W, H, sc } = V;
      const hz = V.adTop + V.adH * 0.3;
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#1c1a4d'); sky.addColorStop(0.35, '#5b3478'); sky.addColorStop(0.68, '#e5615f'); sky.addColorStop(1, '#ffc178');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const r = rng(21);
      // 星星
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 40; i++) { const y = r() * hz * 0.3; g.globalAlpha = 0.3 + r() * 0.6; g.fillRect(r() * W, y, 1.4, 1.4); }
      g.globalAlpha = 1;
      // 太阳与斜射晚霞光束
      const sx = W * 0.7, sy = hz - sc * 1.0, sr = sc * 0.98;
      V.sun = [sx, sy, sr];
      const glow = g.createRadialGradient(sx, sy, sr * 0.45, sx, sy, sr * 5.6);
      glow.addColorStop(0, 'rgba(255,224,158,0.72)'); glow.addColorStop(0.45, 'rgba(255,148,110,0.22)'); glow.addColorStop(1, 'rgba(255,140,90,0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, hz + sc);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [ang, spread] of [[-2.45, 0.11], [-2.12, 0.08], [-1.72, 0.09], [-1.25, 0.07]]) {
        const rg = g.createLinearGradient(sx, sy, sx + Math.cos(ang) * sr * 6.5, sy + Math.sin(ang) * sr * 6.5);
        rg.addColorStop(0, 'rgba(255,222,155,0.16)'); rg.addColorStop(1, 'rgba(255,170,115,0)');
        g.fillStyle = rg;
        g.beginPath(); g.moveTo(sx, sy);
        g.lineTo(sx + Math.cos(ang - spread) * sr * 6.5, sy + Math.sin(ang - spread) * sr * 6.5);
        g.lineTo(sx + Math.cos(ang + spread) * sr * 6.5, sy + Math.sin(ang + spread) * sr * 6.5);
        g.closePath(); g.fill();
      }
      g.restore();
      const sun = g.createRadialGradient(sx, sy - sr * 0.3, sr * 0.1, sx, sy, sr);
      sun.addColorStop(0, '#fffdf0'); sun.addColorStop(0.68, '#ffd680'); sun.addColorStop(1, '#ff9c58');
      g.fillStyle = sun; g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(229,97,95,0.32)';
      for (let i = 0; i < 4; i++) g.fillRect(sx - sr, sy + sr * (0.16 + i * 0.21), sr * 2, sr * 0.055);
      // 远景云层
      for (let i = 0; i < 9; i++) {
        const cx = r() * W, cy = hz * (0.25 + r() * 0.45), w = sc * (1.5 + r() * 2.5);
        g.fillStyle = `rgba(255,${150 + r() * 60 | 0},${150 + r() * 40 | 0},${0.18 + r() * 0.15})`;
        for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(cx + (k - 1.5) * w * 0.35, cy + (r() - 0.5) * sc * 0.2, w * 0.4, sc * 0.18, 0, 0, Math.PI * 2); g.fill(); }
      }
      // 城市天际线（两层）
      const sky1 = (col, base, maxH, minW, maxW, lit) => {
        let x = -10;
        while (x < W + 10) {
          const w = sc * (minW + r() * (maxW - minW)), h = sc * (maxH * (0.35 + r() * 0.65));
          g.fillStyle = col; g.fillRect(x, base - h, w, h + 2);
          if (r() < 0.25) { g.fillRect(x + w * 0.45, base - h - sc * 0.5, sc * 0.04, sc * 0.5); }
          if (lit) {
            for (let yy = base - h + sc * 0.15; yy < base - sc * 0.1; yy += sc * 0.18)
              for (let xx = x + sc * 0.08; xx < x + w - sc * 0.08; xx += sc * 0.16)
                if (r() < 0.32) { g.fillStyle = r() < 0.8 ? 'rgba(255,214,130,0.85)' : 'rgba(170,220,255,0.8)'; g.fillRect(xx, yy, sc * 0.07, sc * 0.08); }
            g.fillStyle = col;
          }
          x += w + sc * r() * 0.15;
        }
      };
      sky1('rgba(108,64,120,0.85)', hz, 3.4, 0.6, 1.4, false);
      // 电视塔
      const tx = W * 0.22;
      g.fillStyle = '#3c2752';
      g.beginPath(); g.moveTo(tx - sc * 0.12, hz); g.lineTo(tx - sc * 0.05, hz - sc * 3.6); g.lineTo(tx + sc * 0.05, hz - sc * 3.6); g.lineTo(tx + sc * 0.12, hz); g.fill();
      g.beginPath(); g.ellipse(tx, hz - sc * 2.6, sc * 0.3, sc * 0.18, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(tx - 1, hz - sc * 4.4, 2, sc * 0.8);
      V.towerTip = [tx, hz - sc * 4.4];
      sky1('#2a1d43', hz + 2, 2.2, 0.5, 1.2, true);
      // 水塔
      const wx = W * 0.88, wy = hz;
      g.fillStyle = '#1d1430';
      g.fillRect(wx - sc * 0.5, wy - sc * 1.9, sc * 1.0, sc * 0.9);
      g.beginPath(); g.moveTo(wx - sc * 0.55, wy - sc * 1.9); g.lineTo(wx, wy - sc * 2.3); g.lineTo(wx + sc * 0.55, wy - sc * 1.9); g.fill();
      g.fillRect(wx - sc * 0.4, wy - sc * 1.0, sc * 0.05, sc * 1.0); g.fillRect(wx + sc * 0.35, wy - sc * 1.0, sc * 0.05, sc * 1.0);
    },
    paintNear(g, V) {
      const { W, H, sc } = V;
      // 女儿墙 + 栏杆
      const pt = V.adTop + V.adH * 0.3;
      g.strokeStyle = 'rgba(40,25,50,0.9)'; g.lineWidth = Math.max(1.5, sc * 0.035);
      g.beginPath(); g.moveTo(0, pt - sc * 0.55); g.lineTo(W, pt - sc * 0.55);
      for (let x = 0; x < W; x += sc * 0.45) { g.moveTo(x, pt - sc * 0.55); g.lineTo(x, pt); }
      g.stroke();
      const wall = g.createLinearGradient(0, pt, 0, V.floorTop);
      wall.addColorStop(0, '#8a6f73'); wall.addColorStop(1, '#5a4552');
      g.fillStyle = wall; g.fillRect(0, pt, W, V.floorTop - pt);
      g.fillStyle = 'rgba(255,200,150,0.35)'; g.fillRect(0, pt, W, 2);
      // 屋顶地砖
      const ft = V.floorTop;
      const fl = g.createLinearGradient(0, ft, 0, H);
      fl.addColorStop(0, '#7d6870'); fl.addColorStop(1, '#b39a8f');
      g.fillStyle = fl; g.fillRect(0, ft, W, H - ft);
      g.strokeStyle = 'rgba(40,25,30,0.18)'; g.lineWidth = 1;
      g.beginPath();
      for (let z = -9; z <= 8; z += 1.2) seg(g, V, -12, z, 12, z);
      for (let x = -12; x <= 12; x += 1.2) seg(g, V, x, -9, x, 8);
      g.stroke();
      const warm = g.createLinearGradient(W, ft, 0, H);
      warm.addColorStop(0, 'rgba(255,170,100,0.3)'); warm.addColorStop(1, 'rgba(60,20,60,0.25)');
      g.fillStyle = warm; g.fillRect(0, ft, W, H - ft);
      court(g, V, '#2a6e66', '#33978a', 'rgba(255,250,240,0.9)', true);
      // 道具：盆栽、空调外机、场边长椅
      const pot = (x, z, s) => {
        const p = V.P(x, 0, z);
        g.fillStyle = 'rgba(30,14,24,0.28)'; g.beginPath(); g.ellipse(p[0] - sc * 0.1 * s, p[1], sc * 0.34 * s, sc * 0.08 * s, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5b3a2e'; rr(g, p[0] - sc * 0.25 * s, p[1] - sc * 0.4 * s, sc * 0.5 * s, sc * 0.4 * s, 4); g.fill();
        g.fillStyle = '#7e5240'; g.fillRect(p[0] - sc * 0.28 * s, p[1] - sc * 0.42 * s, sc * 0.56 * s, sc * 0.08 * s);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 ? '#3d744a' : '#2b5836';
          g.beginPath(); g.ellipse(p[0] + (i - 2.5) * sc * 0.1 * s, p[1] - sc * (0.65 + (i % 3) * 0.15) * s, sc * 0.16 * s, sc * 0.34 * s, (i - 2.5) * 0.25, 0, Math.PI * 2); g.fill();
        }
      };
      pot(-8.2, -3.5, 1.1); pot(8.3, -3.2, 1.0);
      const ac = V.P(-7.3, 0, -7);
      g.fillStyle = '#6d6470'; rr(g, ac[0] - sc * 0.52, ac[1] - sc * 0.62, sc * 1.04, sc * 0.62, 3); g.fill();
      g.fillStyle = 'rgba(255,214,165,0.28)'; g.fillRect(ac[0] - sc * 0.52, ac[1] - sc * 0.62, sc * 1.04, 2);
      g.strokeStyle = '#433b48'; g.lineWidth = 1.4; g.beginPath(); g.arc(ac[0] - sc * 0.1, ac[1] - sc * 0.31, sc * 0.21, 0, Math.PI * 2); g.stroke();
      // 右侧场边暖木长椅
      const bn = V.P(6.6, 0, -5.6);
      g.fillStyle = '#4e353d'; g.fillRect(bn[0] - sc * 0.75, bn[1] - sc * 0.28, sc * 0.08, sc * 0.28); g.fillRect(bn[0] + sc * 0.67, bn[1] - sc * 0.28, sc * 0.08, sc * 0.28);
      g.fillStyle = '#9c6848'; rr(g, bn[0] - sc * 0.85, bn[1] - sc * 0.34, sc * 1.7, sc * 0.11, 2); g.fill();
      g.fillStyle = 'rgba(255,216,162,0.4)'; g.fillRect(bn[0] - sc * 0.82, bn[1] - sc * 0.34, sc * 1.64, 1.5);
    },
    nearTop(V) { return V.adTop + V.adH * 0.3 - V.sc * 0.62; },
    tint(g, V) {
      // 夕阳暖光（烘焙进缓存层，不再逐帧全屏叠加）
      const w = g.createLinearGradient(V.W, 0, V.W * 0.3, V.H);
      w.addColorStop(0, 'rgba(255,150,80,0.12)'); w.addColorStop(1, 'rgba(255,150,80,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = w; g.fillRect(0, 0, V.W, V.H); g.restore();
    },
    init(V) {
      const st = { clouds: [], birds: [], flies: [], cheer: 0 };
      for (let i = 0; i < 5; i++) st.clouds.push({ x: Math.random(), y: 0.15 + Math.random() * 0.4, w: 1.5 + Math.random() * 2, s: 0.004 + Math.random() * 0.006 });
      for (let i = 0; i < 26; i++) st.flies.push({ x: Math.random() * 18 - 9, y: Math.random() * 5, ph: Math.random() * 6 });
      return st;
    },
    event(st, type) { if (type === 'point' || type === 'over') st.cheer = 1; },
    drawFar(ctx, R, t, st, dt) {
      const V = R.V, hz = V.adTop;
      for (const c of st.clouds) {
        c.x += c.s * dt; if (c.x > 1.2) c.x = -0.2;
        const x = c.x * R.W, y = c.y * hz, w = c.w * R.sc;
        ctx.fillStyle = 'rgba(255,190,170,0.16)';
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(x + (k - 1) * w * 0.4, y + (k % 2) * R.sc * 0.08, w * 0.45, R.sc * 0.2, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      if (Math.random() < dt * 0.12 && st.birds.length < 4) st.birds.push({ x: -0.05, y: 0.15 + Math.random() * 0.3, s: 0.04 + Math.random() * 0.03, ph: Math.random() * 6 });
      ctx.strokeStyle = 'rgba(40,20,50,0.75)'; ctx.lineWidth = 1.5;
      for (let i = st.birds.length - 1; i >= 0; i--) {
        const b = st.birds[i];
        b.x += b.s * dt; if (b.x > 1.1) { st.birds.splice(i, 1); continue; }
        const x = b.x * R.W, y = b.y * hz, f = Math.sin(t * 9 + b.ph) * R.sc * 0.08, w = R.sc * 0.14;
        ctx.beginPath(); ctx.moveTo(x - w, y - f); ctx.quadraticCurveTo(x - w * 0.4, y - f * 0.3 - 2, x, y); ctx.quadraticCurveTo(x + w * 0.4, y - f * 0.3 - 2, x + w, y - f); ctx.stroke();
      }
      // 电视塔航标灯
      if (V.towerTip && Math.floor(t * 1.2) % 2 === 0) {
        ctx.fillStyle = '#ff5050';
        ctx.beginPath(); ctx.arc(V.towerTip[0], V.towerTip[1], 2.5, 0, Math.PI * 2); ctx.fill();
      }
    },
    drawNear(ctx, R, t, st, dt) {
      // 串灯（世界坐标，随风轻摆）
      const V = R.V;
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#2a1d35'; ctx.lineWidth = Math.max(2, R.sc * 0.06);
      ctx.beginPath();
      for (const x of [-8.6, 8.6]) { const a = V.P(x, 0, -3.4), b = V.P(x, 5.6, -3.4); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
      for (let line = 0; line < 2; line++) {
        const z = -3.4, h = 5.5 - line * 0.35, sag = 0.9 + line * 0.25;
        const pts = [];
        for (let i = 0; i <= 28; i++) {
          const u = i / 28, x = -8.6 + u * 17.2;
          const y = h - Math.sin(u * Math.PI) * sag + Math.sin(t * 1.4 + u * 6 + line) * 0.05 * Math.sin(u * Math.PI);
          pts.push(V.P(x, y, z));
        }
        ctx.strokeStyle = 'rgba(30,18,30,0.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 1; i < pts.length; i += 2) {
          const p = pts[i];
          const fl = 0.75 + 0.25 * Math.sin(t * 3 + i * 1.7 + line) + st.cheer * 0.4 * Math.sin(t * 20 + i);
          const r = R.sc * 0.22;
          const gr = ctx.createRadialGradient(p[0], p[1] + 3, 0, p[0], p[1] + 3, r);
          const col = i % 6 === 1 ? '255,120,140' : i % 6 === 3 ? '140,220,255' : '255,214,140';
          gr.addColorStop(0, `rgba(${col},${0.85 * fl})`); gr.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = gr; ctx.fillRect(p[0] - r, p[1] + 3 - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      st.cheer = Math.max(0, st.cheer - dt * 0.6);
      // 萤火 / 暖光尘
      ctx.globalCompositeOperation = 'lighter';
      for (const f of st.flies) {
        f.y += dt * 0.15; f.x += Math.sin(t * 0.7 + f.ph) * dt * 0.2;
        if (f.y > 6) { f.y = 0; f.x = Math.random() * 18 - 9; }
        const p = V.P(f.x, f.y, -1);
        const a = 0.35 + 0.35 * Math.sin(t * 2.5 + f.ph);
        ctx.fillStyle = `rgba(255,210,140,${a})`;
        ctx.beginPath(); ctx.arc(p[0], p[1], 1.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    drawFront(ctx, R, t) {
      const s = R.V.sun;
      if (!s) return;
      ctx.globalCompositeOperation = 'lighter';
      // 镜头光晕
      const vx = R.W / 2 - s[0], vy = R.H / 2 - s[1];
      [[0.4, 0.12, '255,200,140'], [0.75, 0.06, '255,140,180'], [1.2, 0.18, '180,200,255']].forEach(([k, r, col]) => {
        ctx.fillStyle = `rgba(${col},0.07)`;
        ctx.beginPath(); ctx.arc(s[0] + vx * k, s[1] + vy * k, R.sc * r * 3, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
    },
  };

  // ======================================================================
  // 场馆三：霓虹电竞场
  // ======================================================================
  function neonText(g, text, x, y, size, col, font) {
    g.font = font || canvasFont(size, 900, undefined, 'italic');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const [w, a] of [[size * 0.5, 0.06], [size * 0.28, 0.12], [size * 0.14, 0.25], [size * 0.06, 0.6]]) {
      g.strokeStyle = col.replace('A', a); g.lineWidth = w; g.strokeText(text, x, y);
    }
    g.fillStyle = '#ffffff'; g.fillText(text, x, y);
  }
  // The old neon ID stays stable for saved rooms and venue preferences.
  // 重绘升级：夏夜羽球场（柔美暮蓝→桃金天色、暖灯串光晕、夏夜微星、社区天际线与清透球网围栏）
  YY.paintSummerCourt = function (g, W, H) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#162b4a'); sky.addColorStop(.42, '#3d587c'); sky.addColorStop(.78, '#8f8ba4'); sky.addColorStop(1, '#e6b79f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // 暮夜微星
    g.fillStyle = 'rgba(255,248,228,.65)';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 193 + 47) % 997) / 997 * W, sy = ((i * 89 + 13) % 311) / 311 * H * .44;
      g.globalAlpha = .25 + (i % 4) * .16;
      g.fillRect(sx, sy, i % 5 === 0 ? 1.8 : 1.1, i % 5 === 0 ? 1.8 : 1.1);
    }
    g.globalAlpha = 1;
    // 柔润明月与外层暖光晕
    const mx = W * .77, my = H * .24, mr = H * .078;
    const mg = g.createRadialGradient(mx, my, mr * .4, mx, my, mr * 3.8);
    mg.addColorStop(0, 'rgba(255,236,192,.44)'); mg.addColorStop(.5, 'rgba(255,214,158,.12)'); mg.addColorStop(1, 'rgba(255,214,158,0)');
    g.fillStyle = mg; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
    g.fillStyle = '#fff0c8'; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
    // 远近两层夏夜天际线与灯火窗格
    for (let layer = 0; layer < 2; layer++) {
      g.fillStyle = layer ? '#283f56' : '#4a617a';
      for (let i = 0; i < 20; i++) {
        const x = i * W / 19 - 4, bw = W * .062, hh = H * (.11 + ((i * 17 + layer * 5) % 11) / 56);
        const topY = H * (.76 + layer * .09) - hh;
        g.fillRect(x, topY, bw, hh + H * .3);
        if (layer) {
          for (let k = 0; k < 4; k++) {
            if ((i + k) % 3 === 0) continue;
            g.fillStyle = (i + k) % 4 === 1 ? 'rgba(176,228,255,.42)' : 'rgba(255,218,154,.68)';
            g.fillRect(x + bw * .18 + (k % 2) * bw * .38, topY + 10 + Math.floor(k / 2) * 12, bw * .22, 4.5);
          }
          g.fillStyle = '#283f56';
        }
      }
    }
    // 树冠剪影衬托球场围栏
    g.fillStyle = '#1e3545';
    for (let i = 0; i < 16; i++) {
      g.beginPath(); g.arc(i * W / 15, H * .87, H * (.06 + (i % 3) * .02), 0, Math.PI * 2); g.fill();
    }
    // 优雅双排暖光串灯（带柔和外晕，无刺眼激光）
    for (const [base, sag] of [[.08, .25], [.24, .22]]) {
      g.strokeStyle = 'rgba(28,44,60,.82)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, H * base); g.quadraticCurveTo(W * .5, H * (base + sag), W, H * base); g.stroke();
      for (let i = 0; i < 16; i++) {
        const u = (i + .5) / 16, x = W * u, y = H * (base + 2 * sag * u * (1 - u));
        const lr = Math.max(8, H * .055);
        const lg = g.createRadialGradient(x, y, 0, x, y, lr);
        lg.addColorStop(0, i % 3 ? 'rgba(255,232,174,.55)' : 'rgba(255,192,164,.48)');
        lg.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = lg; g.fillRect(x - lr, y - lr, lr * 2, lr * 2);
        g.fillStyle = i % 3 ? '#fff3cc' : '#ffd5be';
        g.beginPath(); g.arc(x, y, Math.max(2, H * .011), 0, Math.PI * 2); g.fill();
      }
    }
    // 球场低围栏与扶手反光
    g.fillStyle = '#243a4d'; g.fillRect(0, H * .89, W, H * .11);
    g.strokeStyle = 'rgba(218,232,238,.55)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(0, H * .90); g.lineTo(W, H * .90); g.stroke();
    g.strokeStyle = 'rgba(170,198,214,.32)'; g.lineWidth = 1.1;
    for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(W * i / 13, H * .90); g.lineTo(W * i / 13, H); g.stroke(); }
  };
  const neon = {
    id: 'neon', name: '夏夜羽球场', desc: '灯串与晚风', glossy: .08, shadow: { skew: .24, len: 1.1, alpha: .3 },
    paintFar(g, V) { YY.paintSummerCourt(g, V.W, V.adTop + V.adH); },
    nearTop(V) { return V.adTop - 4; },
    paintNear(g, V) {
      const { W, H } = V;
      g.fillStyle = '#2a4152'; g.fillRect(0, V.adTop - 3, W, H - V.adTop + 3);
      const floor = g.createLinearGradient(0, V.floorTop, 0, H);
      floor.addColorStop(0, '#446373'); floor.addColorStop(1, '#263f52');
      g.fillStyle = floor; g.fillRect(0, V.floorTop, W, H - V.floorTop);
      // 串灯柔暖地光
      const sh = g.createRadialGradient(V.cx, V.gy, 10, V.cx, V.gy, W * .55);
      sh.addColorStop(0, 'rgba(255,228,176,.14)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
      g.fillStyle = sh; g.fillRect(0, V.floorTop, W, H - V.floorTop);
      court(g, V, '#264456', '#3d8b97', '#faf0d2', true);
    },
    init() { return { cheer: 0 }; }, event(st, type) { if (type === 'point') st.cheer = 1; },
    drawFar(g, R, t) {
      const H = R.V.adTop + R.V.adH, W = R.W, n = R.quality === 0 ? 6 : 16;
      g.save();
      for (let i = 0; i < n; i++) {
        const x = ((i * 151.7 + Math.sin(t * .6 + i) * 24) % W + W) % W;
        const y = H * (.42 + ((i * 41) % 44) / 100) + Math.cos(t * 1.1 + i) * 5;
        const a = .22 + .32 * Math.sin(t * 2.2 + i * 1.9) ** 2;
        g.fillStyle = `rgba(255,232,174,${a})`;
        g.beginPath(); g.arc(x, y, 1.7, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    },
    drawNear() {},
  };

  const outdoors = {
    bamboo: { id: 'bamboo', name: '竹影溪谷', desc: '竹海与溪流 · 轻盈木琴', sky: '#0e2832', top: '#7ca892', floor: '#173c3b', court: '#378270', near: '#2c6456', rim: '#cfebac', light: '#dff4be' },
    harbor: { id: 'harbor', name: '蓝湾码头', desc: '帆影与潮汐 · 海风律动', sky: '#0e3656', top: '#a7d2d0', floor: '#223d50', court: '#257c98', near: '#1f647d', rim: '#ffdb9c', light: '#ffe5b3' },
    aurora: { id: 'aurora', name: '极光雪境', desc: '雪山与极光 · 空灵电子', sky: '#0b1730', top: '#255a6c', floor: '#233c54', court: '#356f8e', near: '#285675', rim: '#b5fae3', light: '#b5fae3' },
  };
  // 重绘升级三座户外实景（2D 与 3D 共用同一地标与氛围层次）
  YY.paintLandscape = function (g, id, W, H, time = 0) {
    const c = outdoors[id]; if (!c) return;
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, c.sky); sky.addColorStop(1, c.top); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const disc = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    if (id === 'bamboo') {
      // 晨曦竹雾光晕 + 斜射竹林晨光
      const sg = g.createRadialGradient(W * .69, H * .24, H * .05, W * .69, H * .24, H * .56);
      sg.addColorStop(0, 'rgba(244,252,216,.65)'); sg.addColorStop(.45, 'rgba(204,236,196,.18)'); sg.addColorStop(1, 'rgba(204,236,196,0)');
      g.fillStyle = sg; g.fillRect(0, 0, W, H);
      disc(W * .69, H * .24, H * .105, '#eef5d4');
      // 远山青黛叠嶂 + 山间云霭
      for (let layer = 0; layer < 3; layer++) {
        const mg = g.createLinearGradient(0, H * (.34 + layer * .12), 0, H);
        mg.addColorStop(0, ['#4a7470', '#335a58', '#224544'][layer]);
        mg.addColorStop(1, ['#2c5150', '#1e3e3d', '#143030'][layer]);
        g.fillStyle = mg; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, H * (.47 + layer * .13) - Math.sin(x / W * 8.5 + layer * 2.1) * H * .12 - Math.sin(x / W * 18 + layer) * H * .032);
        g.lineTo(W, H); g.closePath(); g.fill();
        // 山腰晨雾带
        const mist = g.createLinearGradient(0, H * (.56 + layer * .10), 0, H * (.74 + layer * .09));
        mist.addColorStop(0, 'rgba(210,242,226,0)'); mist.addColorStop(.5, 'rgba(210,242,226,.09)'); mist.addColorStop(1, 'rgba(210,242,226,0)');
        g.fillStyle = mist; g.fillRect(0, H * (.52 + layer * .09), W, H * .24);
      }
      // 斜射竹林晨光束
      g.save();
      for (const [u, bw] of [[.56, .08], [.70, .11], [.82, .06]]) {
        g.fillStyle = 'rgba(232,250,206,.065)';
        g.beginPath(); g.moveTo(W * u, 0); g.lineTo(W * (u + bw), 0); g.lineTo(W * (u + bw - .22), H); g.lineTo(W * (u - .22), H); g.closePath(); g.fill();
      }
      g.restore();
      // 溪谷微光水面
      g.fillStyle = 'rgba(148,214,202,.28)'; g.beginPath(); g.ellipse(W * .52, H * .94, W * .40, H * .11, 0, 0, Math.PI * 2); g.fill();
      // 远近层次翠竹与细致竹节、竹叶簇
      for (let i = 0; i < 32; i++) {
        const x = (i / 31) * W, fore = i % 3 === 0, w = fore ? 5.2 : 2.6 + (i % 2) * 1.1;
        const y = H * (.05 + (i * 13 % 11) / 30);
        g.strokeStyle = fore ? '#123934' : i % 2 ? '#1c4a42' : '#265c4e'; g.lineWidth = w;
        g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + (fore ? 9 : 6), y + H * .22, x - 6, y); g.stroke();
        for (let k = 0; k < 5; k++) {
          const yy = y + k * (H - y) / 5;
          g.strokeStyle = fore ? 'rgba(182,226,166,.48)' : 'rgba(128,176,138,.36)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x - w * .9, yy); g.lineTo(x + w * .9, yy); g.stroke();
          if (k < 3) for (const side of [-1, 1]) {
            g.fillStyle = fore ? '#235645' : i % 2 ? '#2c604c' : '#3d7453';
            g.beginPath(); g.ellipse(x + side * 14, yy - 4, 21, 2.8, -side * .48, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.ellipse(x + side * 11, yy + 2, 15, 2.2, -side * .22, 0, Math.PI * 2); g.fill();
          }
        }
      }
      // 石灯笼与暖灯晕
      for (const x of [W * .12, W * .88]) {
        g.strokeStyle = '#5a4a3a'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x, H); g.lineTo(x, H * .62); g.stroke();
        const lg = g.createRadialGradient(x, H * .65, 2, x, H * .65, 30);
        lg.addColorStop(0, 'rgba(255,232,162,.62)'); lg.addColorStop(1, 'rgba(255,214,132,0)');
        g.fillStyle = lg; g.fillRect(x - 30, H * .65 - 30, 60, 60);
        disc(x, H * .65, 8.5, '#f4cf84'); disc(x, H * .65, 4, '#fff7d4');
      }
    } else if (id === 'harbor') {
      // 海平线日光辉耀
      const sg = g.createRadialGradient(W * .75, H * .26, H * .04, W * .75, H * .26, H * .55);
      sg.addColorStop(0, 'rgba(255,238,190,.62)'); sg.addColorStop(.5, 'rgba(255,216,158,.16)'); sg.addColorStop(1, 'rgba(255,216,158,0)');
      g.fillStyle = sg; g.fillRect(0, 0, W, H);
      disc(W * .75, H * .26, H * .115, '#ffe5b0');
      // 远海半岛与灯塔（带柔光射束）
      g.fillStyle = '#2d5c74';
      g.beginPath(); g.moveTo(W * .56, H * .61); g.quadraticCurveTo(W * .76, H * .48, W, H * .56); g.lineTo(W, H * .61); g.closePath(); g.fill();
      const lhx = W * .91, lhy = H * .54;
      const beam = g.createLinearGradient(lhx, lhy - 24, lhx - W * .24, lhy - 56);
      beam.addColorStop(0, 'rgba(255,244,196,.26)'); beam.addColorStop(1, 'rgba(255,244,196,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(lhx, lhy - 24); g.lineTo(lhx - W * .24, lhy - 72); g.lineTo(lhx - W * .24, lhy - 34); g.closePath(); g.fill();
      g.fillStyle = '#e8e4d4'; g.fillRect(lhx - 4, lhy - 22, 8, 22);
      g.fillStyle = '#d84f48'; g.fillRect(lhx - 4, lhy - 15, 8, 5);
      disc(lhx, lhy - 24, 5.5, 'rgba(255,242,184,.82)');
      // 层次渐变海面 + 阳光碎金波光
      const sea = g.createLinearGradient(0, H * .60, 0, H);
      sea.addColorStop(0, '#2a6f8a'); sea.addColorStop(.55, '#1d5570'); sea.addColorStop(1, '#143f56');
      g.fillStyle = sea; g.fillRect(0, H * .60, W, H * .40);
      for (let i = 0; i < 36; i++) {
        const x = ((i * 137) % 991) / 991 * W, yy = H * (.63 + (i % 8) * .044);
        const nearSun = Math.abs(x - W * .75) < W * .18;
        g.strokeStyle = nearSun ? 'rgba(255,234,174,.52)' : i % 2 ? 'rgba(186,226,232,.34)' : 'rgba(18,64,88,.45)';
        g.lineWidth = nearSun ? 1.5 : 1;
        g.beginPath(); g.moveTo(x, yy); g.lineTo(x + W * (nearSun ? .055 : .036), yy); g.stroke();
      }
      // 帆船与水面轻倒影
      for (const [x, k] of [[W * .24, 1], [W * .64, .65], [W * .83, .45]]) {
        g.fillStyle = 'rgba(22,60,80,.28)'; g.fillRect(x - 18 * k, H * .76, 36 * k, 6 * k);
        g.fillStyle = '#153a4e'; g.beginPath(); g.moveTo(x - 25 * k, H * .72); g.lineTo(x + 28 * k, H * .72); g.lineTo(x + 17 * k, H * .76); g.lineTo(x - 17 * k, H * .76); g.closePath(); g.fill();
        g.strokeStyle = '#dad6be'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, H * .73); g.lineTo(x, H * (.73 - .42 * k)); g.stroke();
        g.fillStyle = '#f8f0d6'; g.beginPath(); g.moveTo(x + 3, H * (.73 - .4 * k)); g.lineTo(x + 3, H * .69); g.lineTo(x + 39 * k, H * .69); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,214,148,.85)'; g.beginPath(); g.moveTo(x - 2, H * (.73 - .32 * k)); g.lineTo(x - 2, H * .69); g.lineTo(x - 20 * k, H * .69); g.closePath(); g.fill();
      }
      // 港湾吊机剪影
      for (const x of [W * .05, W * .44]) {
        g.strokeStyle = '#254a5c'; g.lineWidth = 3.8;
        g.beginPath(); g.moveTo(x, H * .64); g.lineTo(x, H * .32); g.lineTo(x + W * .13, H * .32);
        g.moveTo(x, H * .38); g.lineTo(x + W * .08, H * .24); g.lineTo(x + W * .13, H * .32); g.stroke();
        g.lineWidth = 1; g.beginPath(); g.moveTo(x + W * .12, H * .32); g.lineTo(x + W * .12, H * .54); g.stroke();
      }
      // 码头灯串与暖光晕
      g.strokeStyle = '#243844'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, H * .08); g.quadraticCurveTo(W * .5, H * .40, W, H * .08); g.stroke();
      for (let i = 0; i < 15; i++) {
        const u = (i + .5) / 15, bx = W * u, by = H * (.08 + .64 * u * (1 - u));
        disc(bx, by, 7, 'rgba(255,228,165,.24)');
        disc(bx, by, 2.8, '#fff0be');
      }
    } else {
      // 极光雪境：繁星璀璨夜空 + 多重翡翠紫蓝极光幕 + 冰面反光雪峰
      for (let i = 0; i < 78; i++) {
        const sx = ((i * 137) % 997) / 997 * W, sy = ((i * 71) % 257) / 257 * H * .66;
        disc(sx, sy, i % 7 === 0 ? 1.6 : i % 3 === 0 ? 1.0 : .65, i % 9 === 0 ? '#a8f6ff' : '#e4fff7b8');
      }
      for (let k = 0; k < 4; k++) {
        const glow = g.createLinearGradient(0, H * (.04 + k * .05), 0, H * (.56 + k * .08));
        glow.addColorStop(0, 'rgba(110,255,212,0)');
        glow.addColorStop(.42, k === 1 ? 'rgba(164,178,255,.36)' : k === 3 ? 'rgba(110,224,255,.28)' : 'rgba(92,242,202,.44)');
        glow.addColorStop(1, 'rgba(110,235,220,0)');
        g.fillStyle = glow; g.beginPath();
        for (let i = 0; i <= 42; i++) { const x = i / 42 * W, y = H * (.26 + k * .075 + Math.sin(i * .15 + k * 1.4) * .12); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        for (let i = 42; i >= 0; i--) g.lineTo(i / 42 * W, H * (.04 + k * .06 + Math.sin(i * .15 + k * 1.4) * .12));
        g.closePath(); g.fill();
      }
      // 极光竖向垂幕微纹
      g.strokeStyle = 'rgba(182,255,235,.10)'; g.lineWidth = 1;
      for (let i = 0; i < 24; i++) {
        const vx = (i + .5) / 24 * W, topY = H * (.08 + Math.sin(i * .5) * .06);
        g.beginPath(); g.moveTo(vx, topY); g.lineTo(vx, topY + H * .30); g.stroke();
      }
      // 层次冰川雪山 + 冰蓝向阳/背阴面
      for (let k = 0; k < 2; k++) {
        const mg = g.createLinearGradient(0, H * .36, 0, H);
        mg.addColorStop(0, k ? '#365872' : '#4f7a8e'); mg.addColorStop(1, k ? '#1c344a' : '#2c4c60');
        g.fillStyle = mg; g.beginPath(); g.moveTo(0, H);
        for (let i = 0; i < 10; i++) g.lineTo(i * W / 8, H * (i % 2 ? .84 : .39 + k * .13));
        g.lineTo(W, H); g.closePath(); g.fill();
      }
      for (let i = 0; i < 5; i++) {
        const x = i * W / 4;
        g.fillStyle = '#d4f0f4'; g.beginPath(); g.moveTo(x - 22, H * .64); g.lineTo(x, H * .39); g.lineTo(x + 26, H * .65); g.lineTo(x + 6, H * .59); g.lineTo(x - 6, H * .58); g.closePath(); g.fill();
        g.fillStyle = 'rgba(92,158,186,.38)'; g.beginPath(); g.moveTo(x, H * .39); g.lineTo(x + 26, H * .65); g.lineTo(x + 6, H * .59); g.closePath(); g.fill();
      }
      // 雪原天文观测圆顶（带暖色观星窗）
      const x = W * .84;
      g.fillStyle = '#162b46'; g.fillRect(x - 25, H * .74, 50, H * .26);
      g.beginPath(); g.arc(x, H * .74, 25, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,224,158,.75)'; g.fillRect(x - 12, H * .81, 9, 6); g.fillRect(x + 3, H * .81, 9, 6);
      g.strokeStyle = '#a7e7e4'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, H * .74); g.lineTo(x + 20, H * .54); g.stroke();
    }
    g.restore();
  };
  function outdoor(c) {
    return {
      ...c, glossy: .08, shadow: { skew: .3, len: 1.2, alpha: .3 },
      paintFar(g, V) { YY.paintLandscape(g, c.id, V.W, V.floorTop); },
      paintNear(g, V) {
        const { W, H, sc } = V;
        const fl = g.createLinearGradient(0, V.floorTop, 0, H);
        fl.addColorStop(0, YY.shade(c.floor, 1.15)); fl.addColorStop(1, YY.shade(c.floor, 0.82));
        g.fillStyle = fl; g.fillRect(0, V.floorTop, W, H - V.floorTop);
        // 场馆定制地面纹理：竹林木纹栈道 / 码头甲板木板 / 极光冰晶微闪
        g.save();
        if (c.id === 'bamboo' || c.id === 'harbor') {
          g.strokeStyle = c.id === 'harbor' ? 'rgba(12,28,40,0.22)' : 'rgba(16,42,36,0.18)';
          g.lineWidth = 1;
          for (let y = V.floorTop + 5; y < H; y += 7 + (y - V.floorTop) * 0.06) {
            g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
          }
          if (c.id === 'harbor') {
            // 码头系缆桩
            for (const bx of [-8.2, 8.2]) {
              const p = V.P(bx, 0, -4.4);
              g.fillStyle = '#182b3a'; rr(g, p[0] - sc * 0.14, p[1] - sc * 0.34, sc * 0.28, sc * 0.34, 3); g.fill();
              g.fillStyle = '#d8bc86'; g.fillRect(p[0] - sc * 0.18, p[1] - sc * 0.36, sc * 0.36, sc * 0.08);
            }
          }
        } else if (c.id === 'aurora') {
          const r = rng(42);
          for (let i = 0; i < 70; i++) {
            const sx = r() * W, sy = V.floorTop + r() * (H - V.floorTop);
            g.fillStyle = i % 3 ? 'rgba(190,255,238,0.18)' : 'rgba(255,255,255,0.24)';
            g.fillRect(sx, sy, 1.8, 1.8);
          }
        }
        g.restore();
        // 柔和场地中心环境高光
        const sh = g.createRadialGradient(V.cx, V.gy, 10, V.cx, V.gy, W * .55);
        sh.addColorStop(0, c.id === 'aurora' ? 'rgba(181,250,227,.18)' : c.id === 'harbor' ? 'rgba(255,229,179,.18)' : 'rgba(223,244,190,.16)');
        sh.addColorStop(1, 'rgba(0,0,0,.22)');
        g.fillStyle = sh; g.fillRect(0, V.floorTop, W, H - V.floorTop);
        court(g, V, c.near || c.floor, c.court, '#f4fae4', true);
      },
      init() { return {}; },
      drawFar(g, R, t) {
        const H = R.V.floorTop, W = R.W; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
        const count = R.quality === 0 ? 8 : 20;
        for (let i = 0; i < count; i++) {
          const x = ((i * 127.3 + t * (c.id === 'aurora' ? 9 : c.id === 'harbor' ? 22 : 16)) % (W + 30)) - 15;
          const y = H * (.12 + ((i * 37) % 71) / 100) + Math.sin(t * 1.2 + i) * 4.5;
          g.fillStyle = c.id === 'aurora' ? '#defff090' : c.id === 'bamboo' ? '#c8e49272' : '#fff0cc70';
          g.beginPath();
          g.ellipse(x, y, c.id === 'bamboo' ? 4.4 : 1.5, c.id === 'bamboo' ? 1.2 : 1.5, Math.sin(t + i), 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      },
    };
  }
  YY.VENUES = { arena, sunset, neon, ...Object.fromEntries(Object.entries(outdoors).map(([id,c])=>[id,outdoor(c)])) };
  YY.VENUE_UI={
    arena:{panelTop:'#294c65',panelBot:'#19384d',bg:'#142c40',gold:'#ffe0a0',line:'#83cbd04d'},
    sunset:{panelTop:'#62465b',panelBot:'#3a344d',bg:'#28263d',gold:'#ffdaab',line:'#e8b39b55'},
    neon:{panelTop:'#49617b',panelBot:'#2a435c',bg:'#20374f',gold:'#ffe1b4',line:'#f0c9a455'},
    bamboo:{panelTop:'#365c55',panelBot:'#213e39',bg:'#182f2d',gold:'#e0eebc',line:'#add8bd55'},
    harbor:{panelTop:'#2c6175',panelBot:'#1c4056',bg:'#17364a',gold:'#ffe0a1',line:'#9dd4df55'},
    aurora:{panelTop:'#3a5e79',panelBot:'#263f5b',bg:'#1e334d',gold:'#c8f8e9',line:'#b6d9ed55'}
  };
  YY.VENUE_IDS = YY.MATCH_VENUES.slice();


  /** 场馆缩略图（菜单用） */
  YY.venueThumb = function (id, w, h) {
    const v = YY.VENUES[id];
    const c = YY.platform.createCanvas();
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const V = YY.geometry(w, h, false);
    V.dpr = 1;
    v.paintFar(g, V);
    if (v.bakeFar) v.bakeFar(g, V);
    const st = v.init(V);
    if (st.strips) for (const s of st.strips) g.drawImage(s.c, 0, s.y, w, s.h);
    if (v.afterCrowd) v.afterCrowd(g, V);
    const fakeR = { W: w, H: h, sc: V.sc, cx: V.cx, gy: V.gy, V };
    if (v.drawFar) v.drawFar(g, fakeR, 2, st, 0);
    v.paintNear(g, V);
    if (v.tint) v.tint(g, V);
    if (v.drawNear) v.drawNear(g, fakeR, 2, st, 0);
    if (v.drawFront) v.drawFront(g, fakeR, 2, st);
    return c;
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
