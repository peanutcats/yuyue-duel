/* 羽跃对决 · 技能装置与特效绘制
 * 所有技能装置都要“看得见、读得懂”：形状 + 颜色 + 倒计时 / 状态，并在旁边标出名字。
 * 只负责画面；数据来自 match.ents、match.sk、shuttle.ctl 与选手 buff（联机快照同样带有这些字段）。
 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp } = YY;
  const HW = 3.05; // 场地半宽（纵深）
  const TAU = Math.PI * 2;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
  const colOf = (id, fb) => ((YY.SKILLS && YY.SKILLS[id]) || {}).color || fb || '#ffd23f';

  function W(R, x, y) { return [R.sx(x), R.sy(y)]; }
  function font(R, px, w) { return `${w || 800} ${Math.round(px * (R.hudK || 1))}px ${YY.FONT}`; }
  /** 小标签（技能名 / 状态） */
  function tag(R, ctx, text, x, y, color, alpha) {
    const fs = Math.max(10, R.sc * 0.15);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.font = font(R, fs, 800);
    const [X, Y] = W(R, x, y), tw = ctx.measureText(text).width, h = fs + 6;
    ctx.fillStyle = 'rgba(8,10,28,0.72)'; YY.rr(ctx, X - tw / 2 - 6, Y - h / 2, tw + 12, h, h / 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, X, Y + 0.5);
    ctx.restore();
  }
  /** 拍头：椭圆拍框 + 网线；ang 为拍杆方向 */
  function racketHead(ctx, X, Y, ang, k, color, flash) {
    ctx.save(); ctx.translate(X, Y); ctx.rotate(ang);
    if (flash) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, k * 0.28, k * 0.22, 0, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = 'rgba(232,255,247,0.18)'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, k * 0.035);
    ctx.beginPath(); ctx.ellipse(0, 0, k * 0.17, k * 0.13, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,255,247,0.55)'; ctx.lineWidth = 1;
    for (const d of [-0.08, 0, 0.08]) { ctx.beginPath(); ctx.moveTo(d * k, -k * 0.12); ctx.lineTo(d * k, k * 0.12); ctx.moveTo(-k * 0.15, d * k * 0.8); ctx.lineTo(k * 0.15, d * k * 0.8); ctx.stroke(); }
    ctx.restore();
  }
  /** 倒计时圆环：u = 剩余比例 */
  function timer(R, ctx, x, y, r, u, color) {
    const [X, Y] = W(R, x, y), rr = r * R.sc;
    ctx.save();
    ctx.lineWidth = Math.max(2, R.sc * 0.035);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke();
    ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(u, 0, 1)); ctx.stroke();
    ctx.restore();
  }
  /** 地面横条（沿场地纵深铺满） */
  function floorBand(R, ctx, x0, x1, fill, z0, z1) {
    const a = R.P(x0, 0, z0 == null ? -HW : z0), b = R.P(x1, 0, z0 == null ? -HW : z0), c = R.P(x1, 0, z1 == null ? HW : z1), d = R.P(x0, 0, z1 == null ? HW : z1);
    ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
  }
  function floorLine(R, ctx, x, color, width, dash) {
    const a = R.P(x, 0, -HW), b = R.P(x, 0, HW);
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
  }
  /** 地面上的椭圆（透视压扁） */
  function floorOval(R, ctx, x, r, fill, stroke, lw) {
    const [X, Y] = W(R, x, 0);
    ctx.beginPath(); ctx.ellipse(X, Y, r * R.sc, r * R.sc * 0.28, 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function star(ctx, X, Y, r, n, inner) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * (inner || 0.45) : r; ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); }
    ctx.closePath();
  }
  function ghostOf(R, ctx, m, p, x, y, alpha, tint, extra) {
    const look = R.lookOf(m, p.idx), q = Object.assign({}, p, { x, y: y || 0, vx: 0, vy: 0, onGround: !(y > 0), swing: extra && extra.swing || null, buff: {} });
    ctx.save(); ctx.globalAlpha = alpha;
    R.drawCharAt(ctx, q, look, R.charOpts(q, m, Object.assign({ flat: tint || look.shirt }, extra && extra.opts)));
    ctx.restore();
  }

  const FX = {
    // ---------------- 地面层（在选手和球网之前） ----------------
    ground(R, ctx, m, o, dt) {
      const t = R.time, sk = m.sk || {}, k = R.sc;
      // 规则：坐标平移的原网位置
      if (sk.half) {
        if (Math.abs(sk.half[0] - sk.half[1]) > 0.05) {
          const g = -(R.netOff || 0); // 原来的球网位置
          const a = R.P(g, 0, -HW), b = R.P(g, C.NET_H, -HW), c = R.P(g, C.NET_H, HW), d = R.P(g, 0, HW);
          ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,210,63,0.55)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke(); ctx.restore();
          tag(R, ctx, '坐标平移', 0, C.NET_H + 0.75, colOf('pingyi'));
        }
      }
      // 重力换班：己方半场泛紫、光点上浮
      for (const p of m.players) if (p.buff && p.buff.zhongli > 0) {
        floorBand(R, ctx, 0, p.side * 7, 'rgba(150,130,255,0.13)');
        if (R.parts.length < 300 && Math.random() < 0.6) R.add({ type: 'spark', x: p.side * (0.3 + Math.random() * 6), y: Math.random() * 0.5, vx: 0, vy: 1.6, life: 0.9, t: 0, color: '159,180,255', size: 0.03, g: -1, drag: 1 });
      }
      for (const e of m.ents) {
        const p = m.players[e.o], c = colOf(KIND_SKILL[e.k], '#ffd23f');
        switch (e.k) {
          case 'foot': { // 遗憾脚印
            const [X, Y] = W(R, e.x, 0), a = e.n >= 1 ? 0.75 + Math.sin(t * 5) * 0.2 : 0.35;
            ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = c;
            for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(X + s * k * 0.09, Y + s * k * 0.02, k * 0.06, k * 0.025, 0.2 * s, 0, TAU); ctx.fill(); }
            ctx.restore();
            if (e.n >= 1) tag(R, ctx, '+15', e.x, 0.35, c, a);
            break;
          }
          case 'drop': { // 水滴
            const [X, Y] = W(R, e.x, 0.12 + Math.sin(t * 3 + e.id) * 0.03), r = k * 0.07;
            floorOval(R, ctx, e.x, 0.12, 'rgba(92,200,255,0.25)');
            ctx.fillStyle = 'rgba(120,215,255,0.9)';
            ctx.beginPath(); ctx.moveTo(X, Y - r * 1.8); ctx.quadraticCurveTo(X + r * 1.1, Y - r * 0.2, X, Y + r); ctx.quadraticCurveTo(X - r * 1.1, Y - r * 0.2, X, Y - r * 1.8); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(X - r * 0.3, Y - r * 0.1, r * 0.25, 0, TAU); ctx.fill();
            break;
          }
          case 'sign': { // 签到表编号
            const [X, Y] = W(R, e.x, 0), r = k * 0.11;
            ctx.save(); ctx.globalAlpha = 0.35 + 0.2 * (4 - (e.n || 1)) / 3;
            ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(X, Y, r * 1.3, r * 0.45, 0, 0, TAU); ctx.fill();
            ctx.font = font(R, k * 0.16, 900); ctx.fillStyle = '#0a1a1a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(e.n || 1), X, Y);
            ctx.restore();
            break;
          }
          case 'coin': { // 机会价金币
            const [X, Y] = W(R, e.x, 0.35 + Math.sin(t * 4) * 0.05), sq = Math.abs(Math.cos(t * 4)), r = k * 0.1;
            floorOval(R, ctx, e.x, 0.12, 'rgba(0,0,0,0.25)');
            ctx.fillStyle = e.got ? '#7dffb0' : '#ffd23f'; ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(X, Y, r * Math.max(0.15, sq), r, 0, 0, TAU); ctx.fill(); ctx.stroke();
            if (sq > 0.5) { ctx.fillStyle = '#b8860b'; ctx.font = font(R, k * 0.12, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('¥', X, Y + 1); }
            if (e.got) tag(R, ctx, '回球兑现', e.x, 0.75, '#7dffb0');
            break;
          }
          case 'wave': { // 潮来
            const w = 0.55, x0 = e.x - w, x1 = e.x + w;
            floorBand(R, ctx, x0, x1, 'rgba(70,170,255,0.35)');
            const crest = e.x + Math.sign(e.v) * w * 0.6;
            for (let z = -HW; z <= HW; z += 0.25) {
              const h = 0.38 + Math.sin(t * 9 + z * 3) * 0.07, a = R.P(crest, 0, z), b = R.P(crest, h, z);
              ctx.strokeStyle = 'rgba(200,240,255,0.75)'; ctx.lineWidth = Math.max(2, k * 0.05);
              ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            }
            if (R.parts.length < 300 && Math.random() < 0.7) R.add({ type: 'spark', x: crest, y: 0.4, vx: e.v * 0.3, vy: 1.4, life: 0.4, t: 0, color: '210,240,255', size: 0.04, g: 4, drag: 1 });
            tag(R, ctx, (e.ebb ? '退潮' : '涨潮') + ' · 跳过去', e.x, 0.85, '#8fdcff', 0.9);
            break;
          }
          case 'bounce': { // 地板开球：反弹标记（双方都看得见）
            const u = clamp(e.t / 1.0, 0, 1), [X, Y] = W(R, e.x, 0), r = k * 0.3;
            floorOval(R, ctx, e.x, 0.34, `rgba(255,154,61,${0.25 * u})`, `rgba(255,154,61,${u})`, 3);
            ctx.save(); ctx.globalAlpha = u; ctx.strokeStyle = '#ffe0b8'; ctx.lineWidth = Math.max(2, k * 0.03);
            ctx.beginPath(); ctx.moveTo(X - r * 0.6, Y - r * 0.17); ctx.lineTo(X + r * 0.6, Y + r * 0.17); ctx.moveTo(X + r * 0.6, Y - r * 0.17); ctx.lineTo(X - r * 0.6, Y + r * 0.17); ctx.stroke(); ctx.restore();
            tag(R, ctx, e.mode > 0 ? '反弹点 · 低平' : e.mode < 0 ? '反弹点 · 高深' : '反弹点', e.x, 0.45, c, u);
            break;
          }
          case 'ghost': { // 水中月：原落点的虚影
            const a = clamp(e.t / 1.6, 0, 1) * 0.7;
            floorOval(R, ctx, e.x, 0.3, null, `rgba(160,230,255,${a})`, 2);
            floorOval(R, ctx, e.x, 0.15, `rgba(160,230,255,${a * 0.4})`);
            tag(R, ctx, '虚影', e.x, 0.3, '#a8eaff', a);
            break;
          }
          case 'afterimg': { // 闪现起点
            const u = 1 - clamp(e.t / 0.5, 0, 1);
            floorOval(R, ctx, e.x, 0.2 + u * 0.5, null, `rgba(255,159,47,${1 - u})`, 3);
            break;
          }
          case 'cone': { // 标志桶
            const [X, Y] = W(R, e.x, 0), h = k * 0.48, w = k * 0.17, sh = 0;
            floorOval(R, ctx, e.x, 0.22, 'rgba(0,0,0,0.28)');
            ctx.save(); ctx.translate(X + sh, Y);
            ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 0.2, -h); ctx.lineTo(w * 0.2, -h); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#ffffff'; for (const f of [0.35, 0.65]) { const a0 = w * (1 - f * 0.8), a1 = w * (1 - (f + 0.1) * 0.8); ctx.beginPath(); ctx.moveTo(-a0, -h * f); ctx.lineTo(-a1, -h * (f + 0.1)); ctx.lineTo(a1, -h * (f + 0.1)); ctx.lineTo(a0, -h * f); ctx.closePath(); ctx.fill(); }
            ctx.fillStyle = '#d95d0f'; ctx.fillRect(-w * 1.25, -k * 0.03, w * 2.5, k * 0.04);
            ctx.restore();
            timer(R, ctx, e.x, 0.75, 0.14, e.t / 4.5, '#ff8f3a');
            tag(R, ctx, '标志桶 · 跳过去', e.x, 1.08, '#ff8f3a', 0.9);
            break;
          }
          case 'appoint': { // 预约的半场 + 投影脚下
            const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, a = e.zone ? [0.2, 3.3] : [3.3, H];
            floorBand(R, ctx, p.side * a[0], p.side * a[1], `rgba(143,240,220,${e.armed ? 0.16 : 0.07})`);
            floorLine(R, ctx, p.side * 3.3, 'rgba(143,240,220,0.5)', 1.5, [5, 6]);
            floorOval(R, ctx, e.x, 0.42, 'rgba(143,240,220,0.15)', 'rgba(143,240,220,0.6)', 1.5);
            break;
          }
          case 'quake': { // 地板开球的震波
            const u = clamp(e.t / 1.6, 0, 1), [X, Y] = W(R, e.x, 0);
            floorOval(R, ctx, e.x, 0.45, `rgba(255,154,61,${0.3 * u})`, `rgba(255,224,170,${u})`, 3);
            ctx.save(); ctx.strokeStyle = `rgba(255,190,110,${u})`; ctx.lineWidth = Math.max(2, k * 0.03);
            for (let i = 0; i < 4; i++) { const dx = -Math.sign(e.v) * i * 0.22, [AX, AY] = W(R, e.x + dx, 0); ctx.beginPath(); ctx.moveTo(AX - k * 0.05, AY); ctx.lineTo(AX, AY - k * (0.18 - i * 0.03)); ctx.lineTo(AX + k * 0.05, AY); ctx.stroke(); }
            ctx.restore();
            if (!e.hit) tag(R, ctx, '震波 · 跳！', e.x, 0.6, '#ffb36a', u);
            break;
          }
          case 'peel': { // 香蕉皮：飞过去，落地后躺在那里
            const fly = e.fly > 0, u = fly ? 1 - e.fly / 0.55 : 1, x = fly ? e.x0 + (e.x - e.x0) * u : e.x, y = fly ? e.y : 0.02;
            if (!fly) floorOval(R, ctx, x, 0.2, 'rgba(0,0,0,0.2)');
            const [X, Y] = W(R, x, y), r = k * 0.13;
            ctx.save(); ctx.translate(X, Y); if (fly) ctx.rotate(R.time * 12);
            ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#8a6a12'; ctx.lineWidth = 1.2;
            for (const a of [-2.3, -1.57, -0.85]) { ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.45 + r * 0.25, r * 0.75, r * 0.26, a, 0, TAU); ctx.fill(); ctx.stroke(); }
            ctx.fillStyle = '#6b4a10'; ctx.fillRect(-r * 0.12, -r * 0.1, r * 0.24, r * 0.3);
            ctx.restore();
            if (!fly) tag(R, ctx, '香蕉皮', x, 0.4, '#ffd84a', 0.8);
            break;
          }
          case 'bug': { // Bug：贴地爬
            const [X, Y] = W(R, e.x, 0.06), r = k * 0.1, f = Math.sign((m.players[1 - e.o].x - e.x) || 1) * (R.mirror ? -1 : 1);
            floorOval(R, ctx, e.x, 0.16, 'rgba(0,0,0,0.25)');
            ctx.save(); ctx.translate(X, Y);
            ctx.strokeStyle = '#1b2a3a'; ctx.lineWidth = Math.max(1.5, k * 0.018);
            for (let i = -1; i <= 1; i++) for (const sg of [-1, 1]) { const w = Math.sin(R.time * 30 + i * 2 + sg) * r * 0.25; ctx.beginPath(); ctx.moveTo(i * r * 0.5, 0); ctx.lineTo(i * r * 0.5 + w, sg * r * 0.9); ctx.stroke(); }
            ctx.fillStyle = '#e8364f'; ctx.beginPath(); ctx.ellipse(0, -r * 0.2, r * 1.0, r * 0.62, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = '#1b2a3a'; ctx.beginPath(); ctx.arc(f * r * 0.95, -r * 0.25, r * 0.38, 0, TAU); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.font = font(R, k * 0.08, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('404', -f * r * 0.1, -r * 0.2);
            ctx.restore();
            tag(R, ctx, 'BUG · 跳起来踩', e.x, 0.42, '#bfe8ff', 0.85);
            break;
          }

        }
      }
    },

    // ---------------- 球网层 ----------------
    net(R, ctx, m, o, dt) {
      const t = R.time, k = R.sc, sk = m.sk || {}, s = m.shuttle;
      // 防火墙：网上方的程序屏障
      if (sk.netUp > 0) {
        const a = clamp(sk.netUp / 0.3, 0, 1), top = C.NET_H + 0.9;
        const p0 = R.P(0, C.NET_H, -HW), p1 = R.P(0, top, -HW), p2 = R.P(0, top, HW), p3 = R.P(0, C.NET_H, HW);
        ctx.save(); ctx.globalAlpha = 0.85 * a;
        const g = ctx.createLinearGradient(0, p1[1], 0, p0[1]); g.addColorStop(0, 'rgba(79,224,255,0.05)'); g.addColorStop(1, 'rgba(79,224,255,0.35)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#4fe0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        ctx.font = font(R, k * 0.11, 700); ctx.fillStyle = 'rgba(180,245,255,0.7)'; ctx.textAlign = 'center';
        for (let i = 0; i < 6; i++) { const z = -HW + (i + 0.5) * HW / 3, y = C.NET_H + ((t * 0.8 + i * 0.37) % 1) * 0.85, q = R.P(0, y, z); ctx.fillText(i % 2 ? '01' : '10', q[0], q[1]); }
        ctx.restore();
        tag(R, ctx, '防火墙 · 挑高越墙', 0, top + 0.25, '#4fe0ff', a);
      }
      for (const e of m.ents) if (e.k === 'netTwang') { // 借网：网绳一弹
        const u = clamp(e.t / 0.5, 0, 1), a = R.P(0, C.NET_H, -HW), c2 = R.P(0, C.NET_H, HW), mid = R.P(0, C.NET_H + Math.sin(e.age * 40) * 0.25 * u, 0);
        ctx.save(); ctx.strokeStyle = `rgba(255,194,220,${u})`; ctx.lineWidth = Math.max(3, k * 0.06);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mid[0], mid[1], c2[0], c2[1]); ctx.stroke(); ctx.restore();
      }
      // 网带上的蝴蝶结
      for (const e of m.ents) if (e.k === 'bow') {
        const [X, Y] = R.P(0, C.NET_H, e.z || 0), r = k * 0.07;
        ctx.fillStyle = '#ff8fbf'; ctx.strokeStyle = '#c2457f'; ctx.lineWidth = 1;
        for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + sgn * r * 1.6, Y - r); ctx.lineTo(X + sgn * r * 1.6, Y + r); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(X, Y, r * 0.45, 0, TAU); ctx.fill();
      }
      for (const p of m.players) {
        const b = p.buff || {};
        if (b.tangqiu > 0) { // 糖球挂网：网带变成糖浆
          const a = R.P(0, C.NET_H, -HW), c = R.P(0, C.NET_H, HW);
          ctx.save(); ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 6); ctx.strokeStyle = '#ff6fae'; ctx.lineWidth = Math.max(4, k * 0.07);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.restore();
          tag(R, ctx, '糖网 ' + b.tangqiu.toFixed(0) + 's', 0, C.NET_H + 0.4, '#ff6fae', 0.9);
        }
        if (b.jiewang > 0) { // 借网：网带被拉成弹弓
          const a = R.P(0, C.NET_H, -HW), c = R.P(0, C.NET_H, HW), mid = R.P(0, C.NET_H - 0.18 - 0.04 * Math.sin(t * 8), 0);
          ctx.strokeStyle = '#ffc2dc'; ctx.lineWidth = Math.max(3, k * 0.05);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mid[0], mid[1], c[0], c[1]); ctx.stroke();
          tag(R, ctx, '借网 ' + Math.ceil(b.jiewang) + 's · 贴网球会被弹', 0, C.NET_H + 0.4, '#ffc2dc', 0.9);
        }
      }
      // 挂网的球：糖浆包裹 + 滑落方向 + 倒计时
      const c = s.ctl;
      if (s.live && c && c.k === 'stick') {
        const [X, Y] = W(R, s.x, s.y);
        ctx.fillStyle = 'rgba(255,111,174,0.55)'; ctx.beginPath(); ctx.arc(X, Y, k * 0.16, 0, TAU); ctx.fill();
        const [AX] = W(R, c.side * 0.7, s.y);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, k * 0.04);
        ctx.beginPath(); ctx.moveTo(X, Y - k * 0.3); ctx.lineTo(AX, Y - k * 0.3); ctx.lineTo(AX - Math.sign(AX - X) * k * 0.12, Y - k * 0.42); ctx.moveTo(AX, Y - k * 0.3); ctx.lineTo(AX - Math.sign(AX - X) * k * 0.12, Y - k * 0.18); ctx.stroke();
        timer(R, ctx, s.x, s.y, 0.24, c.t / 1.0, '#ff6fae');
      }
    },

    // ---------------- 空中层（真球之前） ----------------
    air(R, ctx, m, o, dt) {
      const t = R.time, k = R.sc, s = m.shuttle;
      for (const e of m.ents) {
        const p = m.players[e.o], c = colOf(KIND_SKILL[e.k], '#ffd23f');
        switch (e.k) {
          case 'star': { // 夜空记事星点
            const [X, Y] = W(R, e.x, e.y), r = k * (0.09 + 0.02 * Math.sin(t * 4 + e.id));
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,226,122,0.85)'; star(ctx, X, Y, r, 4, 0.35); ctx.fill(); ctx.restore();
            break;
          }
          case 'wind': { // 风口：一列流动的箭头
            const dir = Math.sign(e.push) * (R.mirror ? -1 : 1), [X] = W(R, e.x, 0);
            ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, k * 0.04); ctx.globalAlpha = 0.85;
            for (let i = 0; i < 6; i++) {
              const y = 0.4 + i * 0.55, Y = R.sy(y), off = ((t * 2.5 + i * 0.3) % 1 - 0.5) * k * 0.4 * dir;
              ctx.beginPath(); ctx.moveTo(X + off - dir * k * 0.12, Y - k * 0.1); ctx.lineTo(X + off + dir * k * 0.06, Y); ctx.lineTo(X + off - dir * k * 0.12, Y + k * 0.1); ctx.stroke();
            }
            ctx.restore();
            tag(R, ctx, Math.sign(e.push) === Math.sign(p.dir) ? '风口 → 网' : '风口 → 后场', e.x, 3.7, c, 0.9);
            break;
          }
          case 'gust': { const [X, Y] = W(R, e.x, e.y); ctx.save(); ctx.globalAlpha = clamp(e.t / 0.5, 0, 1); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, k * (0.5 - e.t) * 1.2, 0, TAU); ctx.stroke(); ctx.restore(); break; }
          case 'board': { // 几何反射板
            const tx = -e.ny * 0.6, ty = e.nx * 0.6, a = W(R, e.x - tx, e.y - ty), b = W(R, e.x + tx, e.y + ty);
            ctx.save(); ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(255,111,60,0.35)'; ctx.lineWidth = Math.max(10, k * 0.16); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            ctx.strokeStyle = '#ffd8c4'; ctx.lineWidth = Math.max(3, k * 0.05); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            const [X, Y] = W(R, e.x, e.y), [NX, NY] = W(R, e.x + e.nx * 0.45, e.y + e.ny * 0.45); // 法线
            ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(NX, NY); ctx.stroke();
            ctx.restore();
            tag(R, ctx, '反射板 ' + Math.round(Math.atan2(e.ny, Math.abs(e.nx)) * 180 / Math.PI) + '°', e.x, e.y + 0.8, c, 0.9);
            break;
          }
          case 'shards': for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = (0.6 - e.t) * 1.5, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d); ctx.fillStyle = `rgba(255,216,196,${clamp(e.t / 0.6, 0, 1)})`; ctx.fillRect(X - 3, Y - 3, 6, 6); } break;
          case 'moon': { // 月亮
            const [X, Y] = W(R, e.x, e.y), r = k * 0.3;
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(X, Y, 0, X, Y, r * 2.4); g.addColorStop(0, 'rgba(255,243,168,0.5)'); g.addColorStop(1, 'rgba(255,243,168,0)');
            ctx.fillStyle = g; ctx.fillRect(X - r * 2.4, Y - r * 2.4, r * 4.8, r * 4.8); ctx.restore();
            ctx.fillStyle = '#fff3a8'; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(20,24,60,0.95)'; ctx.beginPath(); ctx.arc(X + r * 0.42 * (R.mirror ? -1 : 1) * p.dir, Y - r * 0.15, r * 0.85, 0, TAU); ctx.fill();
            if (s.ctl && s.ctl.k === 'orbit' && s.ctl.o === e.o) { ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,243,168,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X, Y, s.ctl.r * k, 0, TAU); ctx.stroke(); ctx.setLineDash([]); timer(R, ctx, e.x, e.y, 0.42, s.ctl.t / 2.2, '#fff3a8'); }
            else tag(R, ctx, '月亮 · 只抓一次', e.x, e.y + 0.6, c, 0.85);
            break;
          }
          case 'gate': { // 星门：入口在她拍前，出口在对手身后
            const [X, Y] = W(R, e.x, e.y), r = k * (e.pair ? 0.46 : 0.36);
            ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 1.5 * (e.pair ? -1 : 1));
            ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = Math.max(2, k * 0.04);
            ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.75, 0, 0, TAU); ctx.stroke();
            ctx.fillStyle = 'rgba(120,80,255,0.25)'; ctx.fill();
            for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; ctx.fillStyle = '#fff'; star(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.75, k * 0.05, 4, 0.4); ctx.fill(); }
            ctx.restore();
            const other = m.ents.find(g => g.k === 'gate' && g.o === e.o && g !== e);
            if (other && e.pair === 0) { const [OX, OY] = W(R, other.x, other.y); ctx.save(); ctx.setLineDash([3, 8]); ctx.strokeStyle = 'rgba(201,168,255,0.45)'; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(OX, OY); ctx.stroke(); ctx.restore(); }
            if (e.pair) tag(R, ctx, '星门出口', e.x, e.y + 0.65, '#c9a8ff', 0.9);
            break;
          }
          case 'gale': { // 鱼跃挂起的风：整片场地的风线
            const u = clamp(e.t / 0.6, 0, 1) * clamp(e.age / 0.3, 0, 1), d = Math.sign(e.w) || 1;
            ctx.save(); ctx.strokeStyle = `rgba(255,220,200,${0.45 * u})`; ctx.lineWidth = Math.max(1.5, k * 0.02); ctx.lineCap = 'round';
            for (let i = 0; i < 14; i++) {
              const y = 0.6 + (i * 0.37) % 4.2, z = -HW + (i * 1.13) % (HW * 2), x = -7 + ((t * 5 * d + i * 1.9) % 14 + 14) % 14;
              const a = R.P(x, y, z), b = R.P(x - d * 0.9, y + Math.sin(t * 3 + i) * 0.08, z);
              ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            }
            ctx.restore();
            tag(R, ctx, (d * (R.mirror ? -1 : 1) > 0 ? '风 →' : '← 风') + ' ' + Math.ceil(e.t) + 's', 0, 4.6, '#ffd0a8', u);
            break;
          }
          case 'gateFlash': { const [X, Y] = W(R, e.x, e.y); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(201,168,255,${clamp(e.t / 0.5, 0, 1) * 0.7})`; ctx.beginPath(); ctx.arc(X, Y, k * 0.5 * (1.2 - e.t), 0, TAU); ctx.fill(); ctx.restore(); break; }
          case 'pole': { // 伸缩长拍：伸长的拍杆 + 拍头
            const [HX, HY] = W(R, p.x + p.dir * 0.25, p.y + 1.35), [X, Y] = W(R, e.x, e.y), ang = Math.atan2(Y - HY, X - HX);
            ctx.save(); ctx.lineCap = 'round';
            ctx.strokeStyle = '#d9fff0'; ctx.lineWidth = Math.max(2, k * 0.03); ctx.beginPath(); ctx.moveTo(HX, HY); ctx.lineTo(X, Y); ctx.stroke();
            ctx.strokeStyle = '#2fd38a'; ctx.lineWidth = Math.max(3, k * 0.045); // 伸缩节
            for (let i = 1; i < 4; i++) { const u = i / 4, x = HX + (X - HX) * u, y = HY + (Y - HY) * u; ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 3, y - Math.sin(ang) * 3); ctx.lineTo(x + Math.cos(ang) * 3, y + Math.sin(ang) * 3); ctx.stroke(); }
            ctx.restore();
            racketHead(ctx, X, Y, ang, k, e.ph === 1 ? '#ffffff' : c, e.ph === 1);
            if (e.ph === 0 && (o && o.landHint || []).includes(e.o)) tag(R, ctx, '再按：拍头击球', e.x, e.y + 0.45, c, 0.9);
            break;
          }
          case 'spin': { // 双头旋拍：两只拍头绕身体转一圈，身后拖出扫过的轨迹
            const cy = p.y + 1.25, ph = e.ph0 + e.w * (e.age || 0), at = (a) => W(R, p.x + p.dir * e.r * Math.cos(a), cy + e.r * Math.sin(a));
            const [CX, CY] = W(R, p.x, cy);
            ctx.save(); ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(125,255,207,0.45)'; ctx.lineWidth = 2; ctx.beginPath();
            for (let i = 0; i <= 24; i++) { const [X, Y] = at(i / 24 * TAU); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke(); ctx.restore();
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(125,255,207,0.3)'; ctx.lineWidth = k * 0.12; ctx.lineCap = 'round';
            for (const d of [0, Math.PI]) { ctx.beginPath(); for (let i = 0; i <= 6; i++) { const [X, Y] = at(ph + d - Math.sign(e.w) * i * 0.15); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke(); }
            ctx.restore();
            const ends = [0, Math.PI].map(d => at(ph + d));
            ctx.save(); ctx.strokeStyle = '#e8fff7'; ctx.lineWidth = Math.max(2, k * 0.035); ctx.beginPath(); ctx.moveTo(ends[0][0], ends[0][1]); ctx.lineTo(ends[1][0], ends[1][1]); ctx.stroke(); ctx.restore();
            ends.forEach(([X, Y], i) => racketHead(ctx, X, Y, Math.atan2(Y - CY, X - CX), k, e.hit && e.hit.k === i ? '#ffffff' : c, !!(e.hit && e.hit.k === i)));
            break;
          }
          case 'yoyo': { // 悠悠球拍：球线 + 旋转的拍头
            const [HX, HY] = W(R, p.x + p.dir * 0.2, p.y + 1.5), [X, Y] = W(R, e.x, e.y);
            ctx.save(); ctx.strokeStyle = 'rgba(232,255,247,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(HX, HY); ctx.lineTo(X, Y); ctx.stroke(); ctx.restore();
            racketHead(ctx, X, Y, (R.time || 0) * (e.ph === 2 ? -16 : 16), k, c, false);
            if (e.ph < 2 && (o && o.landHint || []).includes(e.o)) tag(R, ctx, '再按：拉回', e.x, e.y + 0.45, c, 0.85);
            break;
          }
          case 'wokArc': { // 回锅再炒：折返的弧线
            ctx.save(); ctx.strokeStyle = `rgba(255,106,61,${clamp(e.t / 0.4, 0, 1) * 0.85})`; ctx.lineWidth = Math.max(2, k * 0.04); ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 50;
            ctx.beginPath(); e.pts.forEach((q, i) => { const [X, Y] = W(R, q[0], q[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.restore();
            break;
          }
          case 'crumbs': { // 包子皮碎开
            const u = 1 - clamp(e.t / 0.7, 0, 1), [X, Y] = W(R, e.x, e.y);
            ctx.save(); ctx.globalAlpha = 1 - u;
            for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + e.id, d = k * (0.15 + u * 0.7); ctx.fillStyle = i % 3 ? '#fff4e0' : '#e8cfa8'; ctx.beginPath(); ctx.ellipse(X + Math.cos(a) * d, Y + Math.sin(a) * d + u * u * k * 0.5, k * 0.07, k * 0.05, a, 0, TAU); ctx.fill(); }
            ctx.restore();
            break;
          }
          case 'fake': { // 镜像假球：和真球一模一样（拖尾、落点提示都有），下落到 1 米高时碎成水花
            const tr = fakeTrail(R, e), sp = Math.hypot(e.vx, e.vy);
            if (tr.length > 2) R.drawTrail(ctx, tr, e.kind, false);
            R.drawShuttle(ctx, { x: e.x, y: Math.max(0.07, e.y), vx: e.vx, vy: e.vy, live: true, speed: sp, shot: e.kind });
            break;
          }
          case 'splash': { // 水花
            const u = 1 - clamp(e.t / 0.6, 0, 1), [X, Y] = W(R, e.x, e.y);
            ctx.save(); ctx.globalAlpha = 1 - u; ctx.fillStyle = '#bff0ff';
            for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = k * (0.1 + u * 0.45); ctx.beginPath(); ctx.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.7 - u * k * 0.15, k * 0.035 * (1 - u * 0.5), 0, TAU); ctx.fill(); }
            ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X, Y, k * (0.1 + u * 0.5), k * (0.05 + u * 0.18), 0, 0, TAU); ctx.stroke();
            ctx.restore();
            break;
          }
          case 'coins': { // 套牢：金币四散
            const u = 1 - clamp(e.t / 0.9, 0, 1);
            ctx.save(); ctx.globalAlpha = 1 - u * 0.8;
            for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3, d = u * 1.1, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d * 0.8 - u * u * 0.8); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#b8860b'; ctx.beginPath(); ctx.ellipse(X, Y, k * 0.05 * Math.abs(Math.cos(t * 9 + i)), k * 0.05, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
            ctx.restore();
            break;
          }
          case 'afterimg': ghostOf(R, ctx, m, p, e.x, e.y, clamp(e.t / 0.5, 0, 1) * 0.5, '#ffb347'); break;
          case 'vine': { // 荡藤：从高处垂下的藤蔓
            const [AX, AY] = W(R, e.x, e.y), cut = !!e.cut || !(p.buff && p.buff.vine > 0);
            const hx = cut ? e.x : p.x, hy = cut ? e.y - 1.2 * clamp(e.t / 0.35, 0, 1) : p.y + 1.9, [HX, HY] = W(R, hx, hy);
            ctx.save(); ctx.strokeStyle = '#5c8a2e'; ctx.lineWidth = Math.max(3, k * 0.05); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(AX, AY - k * 1.2); ctx.lineTo(AX, AY); ctx.quadraticCurveTo((AX + HX) / 2 + Math.sin(t * 7) * 3, (AY + HY) / 2, HX, HY); ctx.stroke();
            ctx.fillStyle = '#7dd35a';
            for (let i = 1; i <= 4; i++) { const f = i / 5, X = AX + (HX - AX) * f, Y = AY + (HY - AY) * f; ctx.beginPath(); ctx.ellipse(X + (i % 2 ? 5 : -5), Y, k * 0.07, k * 0.035, i % 2 ? 0.6 : -0.6, 0, TAU); ctx.fill(); }
            ctx.restore();
            if (!cut) tag(R, ctx, '荡藤 · 再按松手', e.x, e.y + 0.25, '#7dd35a', 0.85);
            break;
          }
          case 'mini': { // 毫毛小猴
            const hop = e.hop > 0 ? Math.sin(clamp(1 - e.hop / 0.6, 0, 1) * Math.PI) * 1.1 : Math.abs(Math.sin(t * 7)) * 0.08;
            const [X, Y] = W(R, e.x, hop), r = k * 0.25, f = (R.mirror ? -1 : 1) * p.dir;
            floorOval(R, ctx, e.x, 0.26, 'rgba(0,0,0,0.25)');
            ctx.save(); ctx.translate(X, Y);
            ctx.strokeStyle = '#9c5416'; ctx.lineWidth = Math.max(2, k * 0.03); ctx.beginPath(); ctx.moveTo(-f * r * 0.6, -r * 0.6); ctx.quadraticCurveTo(-f * r * 1.8, -r * 0.4, -f * r * 1.4, -r * 1.6); ctx.stroke(); // 尾巴
            ctx.fillStyle = '#d9822b'; ctx.beginPath(); ctx.ellipse(0, -r * 0.8, r * 0.7, r * 0.85, 0, 0, TAU); ctx.fill(); // 身子
            ctx.beginPath(); ctx.arc(0, -r * 2.0, r * 0.62, 0, TAU); ctx.fill(); // 头
            for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.arc(s2 * r * 0.66, -r * 2.05, r * 0.24, 0, TAU); ctx.fill(); }
            ctx.fillStyle = '#e8b78e'; ctx.beginPath(); ctx.ellipse(f * r * 0.15, -r * 1.9, r * 0.38, r * 0.32, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = '#24160c'; for (const s2 of [-0.18, 0.18]) { ctx.beginPath(); ctx.arc(f * r * 0.15 + s2 * r, -r * 2.05, r * 0.07, 0, TAU); ctx.fill(); }
            ctx.strokeStyle = '#ff9d2e'; ctx.lineWidth = Math.max(2, k * 0.025); ctx.beginPath(); ctx.moveTo(f * r * 0.5, -r * 1.0); ctx.lineTo(f * r * 1.2, -r * (e.hop ? 2.6 : 1.9)); ctx.stroke(); // 小球拍
            ctx.beginPath(); ctx.ellipse(f * r * 1.25, -r * (e.hop ? 2.85 : 2.15), r * 0.22, r * 0.3, 0, 0, TAU); ctx.stroke();
            ctx.restore();
            if (e.n > 0) { timer(R, ctx, e.x, 1.45, 0.14, e.t / 12, '#ffcf5a'); tag(R, ctx, '小猴巡逻 ×' + e.n, e.x, 1.8, '#ffcf5a', 0.9); }
            break;
          }
          case 'shadow': ghostOf(R, ctx, m, p, e.x, e.y, clamp(e.t / 0.55, 0, 1) * 0.38, '#9ff0ff'); break;
          case 'partner': { // 双机热备
            ghostOf(R, ctx, m, p, e.x, 0, 0.62, '#a8fff0');
            tag(R, ctx, '热备 ×' + (e.n || 0) + ' · ' + Math.ceil(e.t) + 's', e.x, 2.15, colOf('shuangji'), 0.9);
            break;
          }
          case 'appoint': {
            ghostOf(R, ctx, m, p, e.x, 0, 0.45, '#8ff0dc');
            timer(R, ctx, e.x, 2.1, 0.18, e.t / 8, '#8ff0dc');
            tag(R, ctx, (e.zone ? '预约：网前' : '预约：后场') + (e.armed ? ' · 出动' : ''), e.x, 2.55, '#8ff0dc', 0.9);
            break;
          }
          case 'appointGo': ghostOf(R, ctx, m, p, e.x, 0, clamp(e.t / 0.35, 0, 1) * 0.6, '#8ff0dc', { swing: { t: 0.35 - e.t, dur: 0.3, kind: 'over', btn: 'clear' } }); break;
          case 'ring': { const [X, Y] = W(R, e.x, e.y), u = 1 - e.t / 0.45; ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#ffd0a8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(X, Y, k * (0.25 + u * 0.5), k * (0.08 + u * 0.12), 0, 0, TAU); ctx.stroke(); ctx.restore(); break; }
          case 'rewind': { // 回潮：倒流的原路
            ctx.save(); ctx.strokeStyle = `rgba(47,224,255,${clamp(e.t / 0.5, 0, 1) * 0.8})`; ctx.lineWidth = Math.max(2, k * 0.035); ctx.setLineDash([3, 7]); ctx.lineDashOffset = -t * 40;
            ctx.beginPath(); e.pts.forEach((q, i) => { const [X, Y] = W(R, q[0], q[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.restore();
            if (s.live && s.ctl && s.ctl.k === 'rewind') tag(R, ctx, '倒流中 · 随时会放下', s.x, s.y + 0.45, '#2fe0ff', 0.9);
            break;
          }
          case 'ripple': { // 水中月：水纹预警（还没变轨）
            const [X, Y] = W(R, e.x, e.y);
            ctx.save(); ctx.strokeStyle = '#a8eaff'; ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) { const u = (e.age * 2.2 + i / 3) % 1; ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.ellipse(X, Y, k * (0.15 + u * 0.5), k * (0.08 + u * 0.25), 0, 0, TAU); ctx.stroke(); }
            ctx.restore();
            tag(R, ctx, '水中月', e.x, e.y + 0.45, '#5fd0ff', 0.8);
            break;
          }
        }
      }
      // 牵引中的红丝带、哨停的球
      const c = s.ctl;
      if (s.live && c && c.k === 'tether') {
        const p = m.players[c.o], [HX, HY] = W(R, p.x + p.dir * 0.3, p.y + 1.5), [X, Y] = W(R, s.x, s.y);
        ctx.strokeStyle = '#ff4d7a'; ctx.lineWidth = Math.max(2, k * 0.03);
        ctx.beginPath(); ctx.moveTo(HX, HY); ctx.quadraticCurveTo((HX + X) / 2, Math.max(HY, Y) + k * 0.2 + Math.sin(t * 9) * 4, X, Y); ctx.stroke();
        timer(R, ctx, s.x, s.y, 0.2, c.t / 1.2, '#ff4d7a');
      }
      if (s.live && c && c.k === 'cradle') { // 停一下：球停在拍面上
        const [X, Y] = W(R, s.x, s.y);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(184,255,208,0.35)'; ctx.beginPath(); ctx.arc(X, Y, k * 0.2, 0, TAU); ctx.fill(); ctx.restore();
        timer(R, ctx, s.x, s.y, 0.26, c.t / 1.0, '#b8ffd0');
        tag(R, ctx, '持球 · 看站位', s.x, s.y + 0.6, '#b8ffd0', 0.9);
      }
      if (s.live && s.gust && !c) { // 疾风球：旋风
        const [X, Y] = W(R, s.x, s.y);
        ctx.save(); ctx.translate(X, Y); ctx.strokeStyle = 'rgba(255,208,168,0.85)'; ctx.lineWidth = Math.max(2, k * 0.03);
        for (let i = 0; i < 3; i++) { ctx.rotate(t * 14 + i * 2.1); ctx.beginPath(); ctx.arc(0, 0, k * (0.16 + i * 0.07), 0, TAU * 0.55); ctx.stroke(); }
        ctx.restore();
        if (R.parts.length < 300 && Math.random() < 0.6) R.add({ type: 'spark', x: s.x, y: s.y, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, life: 0.35, t: 0, color: '255,208,168', size: 0.035, g: 0, drag: 2 });
      }
      if (s.live && s.monkey && !c) tag(R, ctx, '猴毛球', s.x, s.y + 0.4, '#ffcf5a', 0.8);
      // 谁接盘：挂在球上的仓位
      const sk = m.sk || {};
      if (s.live && sk.potato) {
        const [X, Y] = W(R, s.x, s.y + 0.32), u = sk.potato.t, hot = u < 1;
        ctx.save(); ctx.translate(X + (hot ? Math.sin(t * 50) * 2 : 0), Y);
        ctx.fillStyle = hot ? '#ff4d6d' : '#ff7aa8'; ctx.beginPath(); ctx.ellipse(0, 0, k * 0.13, k * 0.11, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = font(R, k * 0.13, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('¥', 0, 1);
        ctx.restore();
        tag(R, ctx, '谁接盘 ' + Math.max(0, u).toFixed(1) + 's', s.x, s.y + 0.65, hot ? '#ff4d6d' : '#ff7aa8');
        if (hot) { const side = s.x < 0 ? -1 : 1; floorBand(R, ctx, 0, side * 6.7, `rgba(255,77,109,${0.06 + 0.05 * Math.sin(t * 20)})`); }
      }
      if (s.live && s.lever > 1) tag(R, ctx, '杠杆 ×' + s.lever, s.x, s.y + 0.4, '#ff3f6f', 0.9);
      if (s.live && s.wok && !s.wok.used) { // 回锅再炒：球上明显的回旋圈
        const [X, Y] = W(R, s.x, s.y), r = k * 0.26;
        ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 9); ctx.strokeStyle = '#ff6a3d'; ctx.lineWidth = Math.max(2, k * 0.035);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU * 0.75); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r - k * 0.07, -k * 0.06); ctx.lineTo(r + k * 0.05, -k * 0.07); ctx.closePath(); ctx.fillStyle = '#ff6a3d'; ctx.fill();
        ctx.restore();
        tag(R, ctx, '回锅 · 可能收回', s.x, s.y + 0.48, '#ff6a3d', 0.85);
      }
    },

    // ---------------- 最上层（真球之后）：提示与状态条 ----------------
    // （镜像假球的拖尾由 fakeTrail 维护）
    top(R, ctx, m, o, dt) {
      const t = R.time, k = R.sc, s = m.shuttle, sk = m.sk || {};
      const humans = o && o.landHint ? o.landHint : [];
      if (s.live && s.bun) { // 超大肉包球：真球裹在包子里（场上仍只有这一只球）
        const bz = s.bun, cr = bz.crack > 0, [X, Y] = W(R, s.x, s.y), r = k * 0.42, jit = cr ? Math.sin(R.time * 70) * 2 : 0;
        ctx.save(); ctx.translate(X + jit, Y); ctx.rotate(Math.sin(R.time * 2) * 0.2);
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#ecd3ad');
        ctx.globalAlpha = 0.93; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#c9a477'; ctx.lineWidth = 1.6;
        for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.32; ctx.beginPath(); ctx.moveTo(0, -r * 0.62); ctx.quadraticCurveTo(Math.cos(a) * r * 0.4, -r * 0.5, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.2 - r * 0.35); ctx.stroke(); }
        if (cr) { // 裂纹预告
          ctx.strokeStyle = '#7a4a1a'; ctx.lineWidth = 2.2; const u = 1 - clamp(bz.crack / 0.3, 0, 1);
          ctx.beginPath(); ctx.moveTo(-r * 0.8, r * 0.1); ctx.lineTo(-r * 0.3, -r * 0.05); ctx.lineTo(0, r * 0.2 * (1 + u)); ctx.lineTo(r * 0.35, -r * 0.1); ctx.lineTo(r * 0.85 * (0.5 + u * 0.5), r * 0.08); ctx.stroke();
        }
        ctx.restore();
        tag(R, ctx, cr ? '要拆包了！' : '大肉包 · 慢', s.x, s.y + 0.62, cr ? '#ff8a3d' : colOf('baozi'), 0.95);
      }
      for (const p of m.players) {
        const b = p.buff || {}, cnt = p.cnt || {};
        const bar = (u, color, label) => {
          const [X, Y] = W(R, p.x, p.y + 2.25), w = k * 0.7, h = Math.max(4, k * 0.06);
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; YY.rr(ctx, X - w / 2, Y, w, h, h / 2); ctx.fill();
          ctx.fillStyle = color; YY.rr(ctx, X - w / 2, Y, w * clamp(u, 0, 1), h, h / 2); ctx.fill();
          if (label) tag(R, ctx, label, p.x, p.y + 2.55, color, 0.9);
        };
        if (b.ganggan > 0) { const L = Math.min(3, 1 + Math.floor((4 - b.ganggan) / 0.5) * 0.5); bar(1 - b.ganggan / 4, b.ganggan < 0.8 ? '#ff2244' : '#ff3f6f', '杠杆 ×' + L + (b.ganggan < 0.8 ? ' 快爆仓' : '')); }
        if (sk.option && sk.option.o === p.idx) { // 看涨期权：头顶的 K 线
          const n = sk.option.n || 0, [X, Y] = W(R, p.x, p.y + 2.95), w = k * 0.09;
          for (let i = 0; i < 6; i++) { const on = i < n; ctx.fillStyle = on ? (n >= 3 ? '#ffd23f' : '#7dffb0') : 'rgba(255,255,255,0.18)'; ctx.fillRect(X - w * 3.3 + i * w * 1.1, Y - w * (0.6 + i * 0.45), w * 0.8, w * (0.6 + i * 0.45)); }
          tag(R, ctx, n >= 3 ? '期权 · 赢球 ×2' : '期权 ' + n + '/3', p.x, p.y + 3.2, '#ffd23f', 0.95);
        }
        if (cnt.clip) tag(R, ctx, '📋 ' + (YY.SHOT_NAMES[cnt.clip.type] || '球路') + ' · 待粘贴', p.x, p.y + 2.6, colOf('fuzhi'), 0.95);
        if (cnt.combo > 0 && b.jiezou > 0) tag(R, ctx, '节拍 ' + ['', '一', '二、一', '一、二、一'][cnt.combo], p.x, p.y + 2.6, colOf('jiezou'), 0.95);
        if (b.xingmen > 0) { // 星门已开：入口跟在她拍前
          const [X, Y] = W(R, p.x + p.dir * 0.9, p.y + 2.0), r = k * 0.28;
          ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 2); ctx.strokeStyle = 'rgba(201,168,255,0.8)'; ctx.lineWidth = Math.max(2, k * 0.03); ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.75, 0, 0, TAU); ctx.stroke(); ctx.restore();
          tag(R, ctx, '星门 · 下一拍穿越', p.x, p.y + 2.6, '#c9a8ff', 0.9);
        }
        if (cnt.cloud) { // 筋斗云
          const [X, Y] = W(R, p.x, p.y - 0.05), r = k * 0.28;
          ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 2;
          for (const [dx, dy, rr] of [[-1, 0, 0.7], [0, -0.25, 0.9], [1, 0, 0.7], [-0.5, 0.25, 0.6], [0.55, 0.25, 0.6]]) { ctx.beginPath(); ctx.arc(X + dx * r, Y + dy * r, rr * r, 0, TAU); ctx.fill(); ctx.stroke(); }
          ctx.restore();
          if (R.parts.length < 300 && Math.random() < 0.5) R.add({ type: 'spark', x: p.x + (Math.random() - 0.5) * 0.6, y: p.y - 0.05, vx: -p.vx * 0.2, vy: -0.4, life: 0.5, t: 0, color: '255,255,255', size: 0.05, g: 0, drag: 1 });
        }
        if (b.knock > 0) tag(R, ctx, '被击退', p.x, p.y + 2.3, '#ffd0a8', 0.9);
        if (b.soaked > 0) tag(R, ctx, '湿身 · 减速', p.x, p.y + 2.3, '#8fdcff', 0.85);
        if (b.stun > 0) tag(R, ctx, '震麻了', p.x, p.y + 2.3, '#ffb36a', 0.95);
        if (b.slip > 0) tag(R, ctx, '滑倒！', p.x, p.y + 2.3, '#ffd84a', 0.95);
        if (b.bugged > 0) tag(R, ctx, 'BUG · 卡顿', p.x, p.y + 2.3, '#bfe8ff', 0.9);
        if (b.margin > 0) tag(R, ctx, '爆仓！', p.x, p.y + 2.3, '#ff4d6d');
        if (b.taolao > 0) tag(R, ctx, '被套牢', p.x, p.y + 2.3, '#ff7aa8', 0.9);
        if (b.lag > 0) tag(R, ctx, '押错 · 卡顿', p.x, p.y + 2.3, '#ff8a95', 0.9);
        if (cnt.guess) tag(R, ctx, humans.includes(p.idx) ? '押：' + (cnt.guess.front ? '网前' : '后场') : '押题中 ？', p.x, p.y + 2.45, colOf('yati'));
        if (cnt.streak >= 2 && p.kit && p.passive === 'liansha') tag(R, ctx, '🔥 ' + cnt.streak + ' 连杀', p.x, p.y + 2.75, '#ffb347', 0.95);
        if (cnt.recall && !cnt.recall.done && humans.includes(p.idx)) { // 箭头按屏幕方向画：反向移动 = 网向 -ref，换算到屏幕是 -ref·dir
          const word = cnt.recall.ref > 0 ? '后退' : '前进', left = -cnt.recall.ref * p.dir < 0;
          tag(R, ctx, (left ? '← ' + word : word + ' →') + ' 回收', p.x, p.y + 2.3, colOf('jixie'), 0.9);
        }
        if (b.shoushi > 0) tag(R, ctx, '收招', p.x, p.y + 2.3, '#b8ffde', 0.8);

        if (b.tripped > 0) tag(R, ctx, '绊到了', p.x, p.y + 2.3, '#ff8a95', 0.9);
        if (b.prone > 0) tag(R, ctx, '起身中', p.x, 0.9, '#ffb199', 0.9);
      }
      // 角度标尺：本机玩家（小红）看到击球点到网带的参考线
      for (const i of humans) {
        const p = m.players[i];
        if (!p || !p.kit || p.passive !== 'biaochi' || !s.live || s.ctl || s.lastHitter === i || p.side * s.x < 0.2) continue;
        const dy = C.NET_H + 0.05 - s.y, ang = Math.atan2(dy, Math.abs(s.x));
        const col = ang < -0.12 ? '#ff6a52' : ang < 0.12 ? '#5fd0ff' : '#7dffb0', tip = ang < -0.12 ? '可下压' : ang < 0.12 ? '可平推' : '宜挑高';
        const [X, Y] = W(R, s.x, s.y), [NX, NY] = W(R, 0, C.NET_H + 0.05);
        ctx.save(); ctx.setLineDash([8, 5]); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(NX, NY); ctx.stroke(); ctx.restore();
        tag(R, ctx, tip, s.x * 0.5, (s.y + C.NET_H) / 2 + 0.3, col, 0.85);
      }
    },

    // ---------------- 屏幕层 ----------------
    screen(R, ctx, m) {
      const s = m.shuttle;
      if (s.live && s.ctl && s.ctl.k === 'cradle') { ctx.fillStyle = 'rgba(120,255,170,0.06)'; ctx.fillRect(0, 0, R.W, R.H); }
    },

    // ---------------- 选手姿态：翻滚、飞扑、趴地 ----------------
    pose(R, ctx, p, look, m) {
      const b = p.buff || {}, k = R.sc, f = (R.mirror ? -1 : 1) * p.dir;
      const lying = b.dive > 0 || b.prone > 0;
      if (!lying) return false;
      const [X, Y] = W(R, p.x, 0);
      ctx.save();
      { // 飞扑 / 趴地
        const dw = (p.cnt && p.cnt.diveW) || p.dir, s2 = (R.mirror ? -1 : 1) * dw;
        const ease = u => { u = clamp(u, 0, 1); return u*u*(3-2*u); };
        const down = b.dive > 0 ? ease((.42-b.dive)/.1) : ease(b.prone/.24);
        // 离地先伸展再扑倒，末段撑起身体；状态结束时自然接回准备姿态。
        ctx.translate(X, Y); ctx.rotate(s2 * Math.PI / 2 * .92 * down); ctx.translate(-X, -Y + k * .18 * down);
      }
      const q = Object.assign({}, p, { y: 0, vx: 0, vy: 0, onGround: true, motion: null });
      R.drawCharAt(ctx, q, look, R.charOpts(q, m, { mood: 'play' }));
      ctx.restore();
      return true;
    },
  };
  // 装置 → 所属技能（取颜色）
  const KIND_SKILL = {
    foot: 'yihan', drop: 'dishui', sign: 'qiandao', coin: 'jihui', wave: 'chaolai', bounce: 'diban', crumbs: 'baozi', wokArc: 'huiguo',
    pole: 'shensuo', spin: 'xuanpai', yoyo: 'youyou', ghost: 'shuizhong', afterimg: 'jindou', appoint: 'yueqiu', star: 'yekong', wind: 'fengkou', board: 'fanshe',
    moon: 'yueliang', gate: 'xingmen', partner: 'shuangji', vine: 'dangteng', mini: 'haomao', cone: 'biaozhi',
    coins: 'jiepan', splash: 'jingxiang', rewind: 'huichao', gale: 'yuyue', quake: 'diban', peel: 'haomao', bug: 'bug',
  };
  /** 假球的拖尾：第一次出现时借用真球当前的拖尾，之后自己累积，看不出先后 */
  function fakeTrail(R, e) {
    const all = R.fakeTrails || (R.fakeTrails = {});
    let tr = all[e.id];
    if (!tr) { tr = all[e.id] = (R.trail || []).map(q => Object.assign({}, q)); tr.age = 0; }
    if (tr.at !== R.time) { tr.at = R.time; tr.push({ x: e.x, y: e.y, v: Math.hypot(e.vx, e.vy) }); if (tr.length > 22) tr.shift(); }
    tr.seen = R.time;
    for (const id in all) if (R.time - all[id].seen > 1) delete all[id];
    return tr;
  }
  YY.SkillFX = FX;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
