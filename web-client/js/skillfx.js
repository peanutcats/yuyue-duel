/* 羽跃对决 · 技能装置与特效绘制
 * 所有技能装置都要“看得见、读得懂”：形状 + 颜色 + 倒计时 / 状态，并在旁边标出名字。
 * 只负责画面；数据来自 match.ents、match.sk、shuttle.ctl 与选手 buff（联机快照同样带有这些字段）。
 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, lerp } = YY;
  const HW = 3.05; // 场地半宽（纵深）
  const TAU = Math.PI * 2;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
  const colOf = (id, fb) => ((YY.SKILLS && YY.SKILLS[id]) || {}).color || fb || '#ffd23f';

  function W(R, x, y) { return [R.sx(x), R.sy(y)]; }
  function font(R, px, w) { return YY.canvasFont(Math.round(px * (R.hudK || 1)), w || 800); }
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
  function spinRacket(g,p,e,wrist,project,spatial){
    const frame=YY.spinRacketFrame(p,e,spatial),center=project(...wrist);
    const tip=(f,k)=>project(...wrist.map((v,i)=>v+f.heads[k][i]-f.grip[i]));
    const ends=frame.heads.map((_,k)=>tip(frame,k));
    // Briefly pin the striking face to the cork, then release back into the rotation.
    const impact=e.hit,weight=impact?unit(1-(e.age-impact.age)/YY.SKILLS.xuanpai.impactTime):0;
    if(weight){
      const q=project(impact.x,impact.y,impact.z),end=ends[impact.k];
      end.x=lerp(end.x,q.x,weight);end.y=lerp(end.y,q.y,weight);
      const other=ends[1-impact.k];other.x=2*center.x-end.x;other.y=2*center.y-end.y;
    }
    g.save();g.lineCap='round';
    let prev=ends;
    for(let i=1;i<=4;i++){
      const past=YY.spinRacketFrame(p,e,spatial,Math.max(0,e.age-i*.017)),pair=[tip(past,0),tip(past,1)];
      g.strokeStyle='rgba(117,244,202,'+(.36*(5-i)/4)+')';g.lineWidth=1+center.k*.042*(5-i)/4;
      g.beginPath();for(let k=0;k<2;k++){g.moveTo(prev[k].x,prev[k].y);g.lineTo(pair[k].x,pair[k].y);}g.stroke();prev=pair;
    }
    for(const [k,end] of ends.entries()){
      const angle=Math.atan2(end.y-center.y,end.x-center.x);
      g.strokeStyle='#b9d9cc';g.lineWidth=Math.max(1.4,center.k*.034);g.beginPath();g.moveTo(center.x,center.y);g.lineTo(end.x,end.y);g.stroke();
      racketHead(g,end.x,end.y,angle,end.k,k?'#e6c986':'#8bf0c8',weight>.5&&impact.k===k);
    }
    g.restore();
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
  function floorTrack(R,g,e){
    g.save();g.strokeStyle='#bce3c882';g.lineWidth=1.5;g.setLineDash([4,5]);
    g.beginPath();g.moveTo(R.sx(e.x),R.sy(.035));g.lineTo(R.sx(e.toX),R.sy(.035));g.stroke();
    g.restore();floorOval(R,g,e.toX,.20,null,'#f2ca807a',1);
  }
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
  /** 赌场筹码：彩色圆片 + 白色边齿 */
  function chip(ctx, X, Y, r, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, r * .28); ctx.setLineDash([r * .42, r * .42]); ctx.beginPath(); ctx.arc(X, Y, r * .8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(X, Y, r * .38, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.stroke();
  }
  /** 拖动预览：轨迹虚线、落点（绿 = 好、红 = 会丢分）、墙、反弹点、冰窗、文字 */
  function previewDraw(R, ctx, pv, color) {
    const k = R.sc, col = pv.good === false ? '#ff6e6e' : color;
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = .9;
    if (pv.walls) for (const w of pv.walls) { // 地板开球：预览两面墙的位置
      ctx.save(); ctx.globalAlpha = .45; ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ffb36a';
      const a = w.v ? W(R, w.x, 0) : W(R, w.x0, w.y), b = w.v ? W(R, w.x, w.y1 * .82) : W(R, w.x1, w.y);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
    }
    if (pv.pts && pv.pts.length > 1) {
      ctx.setLineDash(pv.bun ? [2, 6] : [6, 5]); ctx.beginPath();
      pv.pts.forEach((q, i) => { const [X, Y] = W(R, q.x, q.y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.setLineDash([]);
    }
    if (pv.line) {
      const [[x0, y0], [x1, y1]] = pv.line, [X0, Y0] = W(R, x0, y0), [X1, Y1] = W(R, x1, y1);
      ctx.setLineDash(pv.ruler ? [10, 5] : [4, 4]); ctx.lineWidth = pv.ruler ? 2.5 : 3; ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X1, Y1); ctx.stroke(); ctx.setLineDash([]);
      if (pv.ruler) { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X0, Y0, k * .42, 0, TAU); ctx.globalAlpha = .4; ctx.stroke(); ctx.globalAlpha = .9; }
    }
    for (const h of pv.hits || []) { const [X, Y] = W(R, h.x, h.y); ctx.beginPath(); ctx.arc(X, Y, k * .09, 0, TAU); ctx.fillStyle = '#fff3e0'; ctx.fill(); ctx.strokeStyle = '#ff9a3d'; ctx.stroke(); }
    if (pv.mark) { const [X, Y] = W(R, pv.mark.x, pv.mark.y); ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(X, Y, k * .2, 0, TAU); ctx.stroke(); }
    if (pv.land != null) { const [LX, LY] = W(R, pv.land, 0); ctx.fillStyle = pv.good ? '#7dffb0' : '#ff6e6e'; ctx.beginPath(); ctx.ellipse(LX, LY, k * .2, k * .065, 0, 0, TAU); ctx.fill(); }
    if (pv.rect) { const r = pv.rect, [X0, Y0] = W(R, r.x - r.h, r.y + r.h), [X1, Y1] = W(R, r.x + r.h, r.y - r.h); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#bfefff'; ctx.fillStyle = 'rgba(191,239,255,.15)'; ctx.beginPath(); ctx.rect(Math.min(X0, X1), Math.min(Y0, Y1), Math.abs(X1 - X0), Math.abs(Y1 - Y0)); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore();
  }
  /** 大肉包：温润蓬松蒸汽肉包 + 立体褶皱 + 袅袅热气 */
  function bunDraw(ctx, r) {
    ctx.save();
    // 柔暖底层阴影 + 饱满面皮径向高光
    const g = ctx.createRadialGradient(-r * 0.28, -r * 0.36, r * 0.08, 0, r * 0.05, r * 1.04);
    g.addColorStop(0, '#fffef9'); g.addColorStop(0.58, '#f8e6c6'); g.addColorStop(1, '#d7b07c');
    ctx.globalAlpha = 0.96; ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.85, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(176,128,74,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    // 顶部手工褶纹与高光收口
    ctx.globalAlpha = 1; ctx.strokeStyle = '#c49863'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.31;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.62);
      ctx.quadraticCurveTo(Math.cos(a) * r * 0.38, -r * 0.48, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.22 - r * 0.34);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff9ec'; ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.16, r * 0.08, 0, 0, TAU); ctx.fill();
    // 暖橘腮红高光点
    ctx.fillStyle = 'rgba(255,148,118,0.34)';
    for (const sx of [-0.44, 0.44]) { ctx.beginPath(); ctx.ellipse(sx * r, r * 0.24, r * 0.16, r * 0.085, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function ghostOf(R, ctx, m, p, x, y, alpha, tint, extra) {
    const look = R.lookOf(m, p.idx), q = Object.assign({}, p, { x, y: y || 0, vx: 0, vy: 0, onGround: !(y > 0), swing: extra && extra.swing || null, buff: {} });
    ctx.save(); ctx.globalAlpha = alpha;
    R.drawCharAt(ctx, q, look, R.charOpts(q, m, Object.assign({ flat: tint || look.shirt }, extra && extra.opts)));
    ctx.restore();
  }

  /** 确定性的小随机：同一个种子、同一时刻总是同一个值（特效不碰比赛随机数） */
  const hash = (a, b) => { let x = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
  const HOLO = '#5fb8ff', DIRTY = '#9dff7a';
  /** 本机正在操作的选手（脏数据的真身只给他们看） */
  const viewers = (o) => (o && (o.meterFor || o.landHint)) || [];
  /** 复制体：全息投影的路先森——原地站着，跟着本体跳跃、挥拍 */
  function cloneDraw(R, ctx, m, p, e, t) {
    const look = R.lookOf(m, p.idx), k = R.sc, y = e.y || 0;
    const q = Object.assign({}, p, { x: e.x, y, vx: 0, onGround: y <= 0.001, swing: e.sw || null, buff: {}, market: null, runPhase: 0,
      motion: { speed: 0, accel: 0, air: (p.motion && p.motion.air) || 0, land: 0, split: 0 } });
    const fade = clamp(e.t / 0.6, 0, 1) * clamp(e.age / 0.3, 0, 1), flick = 0.86 + 0.14 * Math.sin(t * 23 + e.id);
    ctx.save(); ctx.globalAlpha = 0.5 * fade * flick;
    R.drawCharAt(ctx, q, look, R.charOpts(q, m, { flat: HOLO }));
    const g = hash(e.id, Math.floor(t * 9)); // 偶尔错位一下：投影信号不稳
    if (g > 0.72) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 * fade; ctx.translate((g - 0.86) * k * 0.5, 0); R.drawCharAt(ctx, q, look, R.charOpts(q, m, { flat: '#9ffcff' })); }
    ctx.restore();
    // 扫描线
    const [X] = W(R, e.x, 0), top = R.sy(y + 2.05), bot = R.sy(y), w = k * 0.42;
    ctx.save(); ctx.globalAlpha = 0.18 * fade; ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 1;
    const off = (t * 26) % 6;
    for (let Y = top + off; Y < bot; Y += 6) { ctx.beginPath(); ctx.moveTo(X - w, Y); ctx.lineTo(X + w, Y); ctx.stroke(); }
    ctx.restore();
  }
  /** 只有路先森看得到：脏数据球上的数据代码与错位色块 */
  function dirtyMark(R, ctx, e, t) {
    const [X, Y] = W(R, e.x, e.y), k = R.sc, glyph = ['0x', 'NaN', '#!', '∅', '0xDEAD', '??'];
    ctx.save(); ctx.font = font(R, Math.max(9, k * 0.085), 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const a = t * 3.2 + i * TAU / 3, r = k * 0.3, gx = X + Math.cos(a) * r, gy = Y + Math.sin(a) * r * 0.7;
      ctx.globalAlpha = 0.75; ctx.fillStyle = i % 2 ? '#ff6bd6' : DIRTY;
      ctx.fillText(glyph[Math.floor(hash(e.id + i, Math.floor(t * 6)) * glyph.length)], gx, gy);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const h1 = hash(e.id * 7 + i, Math.floor(t * 14)), h2 = hash(e.id * 13 + i, Math.floor(t * 14) + 3);
      ctx.globalAlpha = 0.5; ctx.fillStyle = i % 2 ? 'rgba(255,90,210,.8)' : 'rgba(157,255,122,.8)';
      ctx.fillRect(X + (h1 - 0.5) * k * 0.4, Y + (h2 - 0.5) * k * 0.28, k * (0.04 + h2 * 0.1), Math.max(2, k * 0.025));
    }
    ctx.globalAlpha = 0.9; ctx.strokeStyle = DIRTY; ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.arc(X, Y, k * 0.15, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    tag(R, ctx, '脏数据 ' + (e.n || 0) + '/5', e.x, e.y + 0.42, DIRTY, 0.85);
  }
  /** 像素碎屑：脏数据弹起 / 消失时人人可见 */
  function glitchBurst(R, ctx, e, n, life, spread) {
    const u = 1 - clamp(e.t / life, 0, 1), k = R.sc;
    ctx.save(); ctx.globalAlpha = 1 - u;
    for (let i = 0; i < n; i++) {
      const a = hash(e.id, i) * TAU, d = (0.15 + hash(i, e.id) * 0.85) * spread * (0.3 + u), [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.abs(Math.sin(a)) * d * 0.8 + u * 0.2);
      ctx.fillStyle = i % 3 === 0 ? '#ff6bd6' : i % 3 === 1 ? DIRTY : '#e8fff0';
      const sz = k * (0.03 + hash(i * 3, e.id) * 0.05) * (1 - u * 0.5); ctx.fillRect(X - sz / 2, Y - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  /** 果哥头顶的钱包：金币数 + 装备档；负债时变红；押注时旁边叠一摞筹码 */
  function wallet(R, ctx, p, t) {
    const a = p.market, debt = YY.marketDebt(a.coins), st = YY.marketStyle(a), k = R.sc;
    const fs = Math.max(10, k * .15), [X, Y] = W(R, p.x, p.y + 2.85);
    ctx.save(); ctx.font = font(R, fs, 900);
    const num = (debt ? '负债 ' : '') + Math.round(a.coins), name = [st.name,YY.MarketArt.chargeText(p)].filter(Boolean).join(' · '), w1 = ctx.measureText(num).width;
    ctx.font = font(R, fs * .82, 700); const w2 = ctx.measureText(name).width;
    const h = fs + 8, cr = h * .36, w = cr * 2 + 8 + w1 + 10 + w2 + 12, x0 = X - w / 2;
    ctx.fillStyle = debt ? 'rgba(40,6,8,.82)' : 'rgba(8,10,28,.78)'; YY.rr(ctx, x0, Y - h / 2, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = debt ? '#ff5a4a' : st.color; ctx.lineWidth = 1.4; ctx.stroke();
    const cx = x0 + 6 + cr, flip = Math.abs(Math.cos(t * 3)); // 旋转的金币
    ctx.fillStyle = debt ? '#8a8f99' : '#ffd23f'; ctx.beginPath(); ctx.ellipse(cx, Y, cr * (.35 + .65 * flip), cr, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = debt ? '#4a4f58' : '#b8860b'; ctx.lineWidth = 1; ctx.stroke();
    if (flip > .5) { ctx.fillStyle = debt ? '#4a4f58' : '#b8860b'; ctx.font = font(R, cr * 1.2, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(debt ? '欠' : '¥', cx, Y + .5); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = font(R, fs, 900); ctx.fillStyle = debt ? '#ff8a7a' : '#fff1b8'; ctx.fillText(num, cx + cr + 6, Y + .5);
    ctx.font = font(R, fs * .82, 700); ctx.fillStyle = debt ? '#ff5a4a' : st.color; ctx.fillText(name, cx + cr + 6 + w1 + 10, Y + .5);
    if (a.bet) { // 押注筹码
      const bx = x0 + w + 4 + k * .1;
      for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(bx, Y + h * .25 - i * k * .045); ctx.scale(1, .45); chip(ctx, 0, 0, k * .1, i % 2 ? '#ffd23f' : '#ff3f6f'); ctx.restore(); }
      ctx.font = font(R, fs * .85, 900); ctx.fillStyle = '#ff9ab0'; ctx.fillText('押 ×' + a.bet.odds, bx + k * .14, Y + .5);
    }
    ctx.restore();
    if (a.flash > 0 && a.delta) tag(R, ctx, (a.delta > 0 ? '+' : '') + a.delta, p.x + .7, p.y + 3.3 - (a.flash * .25), a.delta > 0 ? '#7dffb0' : '#ff7777', Math.min(1, a.flash * 2));
  }

  const petalPath = (g, length, width) => {
    g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(-width,-length*.30,-width*.70,-length*.88,0,-length);
    g.bezierCurveTo(width*.90,-length*.92,width,-length*.28,0,0);
    g.closePath();
  };
  function botanicalLeaf(g,x,y,angle,length,color,gold=false) {
    g.save();g.translate(x,y);g.rotate(angle);
    const gradient=g.createLinearGradient(-length*.28,-length, length*.30,0);
    gradient.addColorStop(0,gold?'#fff0a2':'#b7e6b1');
    gradient.addColorStop(.42,color);gradient.addColorStop(1,gold?'#ae813d':'#3b7d68');
    g.fillStyle=gradient;g.strokeStyle=gold?'#775f3e':'#315d50';g.lineWidth=.018;
    if(gold){
      g.beginPath();g.moveTo(0,0);g.lineTo(-length*.43,-length*.55);
      g.bezierCurveTo(-length*.70,-length*.88,-length*.22,-length*1.08,0,-length*.88);
      g.bezierCurveTo(length*.24,-length*1.1,length*.71,-length*.88,length*.43,-length*.55);
      g.closePath();
    }else petalPath(g,length,length*.23);
    g.fill();g.stroke();
    g.strokeStyle=gold?'#fff1b08c':'#e2f3b6a6';g.lineWidth=.009;
    for(const sign of [-1,1]){
      g.beginPath();g.moveTo(0,-.03);g.quadraticCurveTo(sign*length*.10,-length*.45,sign*length*.32,-length*.75);g.stroke();
    }
    g.beginPath();g.moveTo(0,0);g.lineTo(0,-length*.80);g.stroke();
    g.restore();
  }
  const isJaw=e=>e.k==='mouthFlower'||e.k==='mouthFlowerFade';
  const botanicalEntities=new Set(['specimen','mouthFlower','mouthFlowerFade','siphonVine','vineSnare','gardenPod','gardenBurr','gardenGust','gardenShift','gardenBloom','gardenForm']);
  const plantPalette=YY.botanySpecies;
  const unit=u=>clamp(u,0,1);
  const smooth=u=>{u=unit(u);return u*u*(3-2*u);};
  const since=(e,field)=>Number.isFinite(e[field])?Math.max(0,e.age-e[field]):Infinity;
  const impulse=(age,duration)=>Math.sin(Math.PI*unit(age/duration))*(age<duration?1:0);
  function oval(g,x,y,rx,ry,fill,edge,width=.025){
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);
    if(fill){g.fillStyle=fill;g.fill();}if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke();}
  }
  function stem(g,x,y,mx,my,ex,ey,color,width){
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(mx,my,ex,ey);g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  function surface(g,x,y,w,h,color){
    const grad=g.createLinearGradient(x-w,y-h,x+w,y+h);
    grad.addColorStop(0,'#fff4c6');grad.addColorStop(.32,color);grad.addColorStop(1,'#224c47');return grad;
  }
  // Translucent pitcher. Its lip and bulb are centred on the physical intake path.
  function pitcher(g,e,wave){
    const {mouth,belly,entry,hold}=YY.pitcherMotion,age=since(e,'feedAt'),exit=since(e,'spitAt');
    const filled=age<hold,swallow=filled?smooth((age-.07)/entry):0,spit=impulse(exit,.32);
    const width=.29+.10*swallow-.065*spit,lip=.22+.08*(impulse(age,.2)+spit);
    const bottom=-.22,neck=-mouth+.13;
    g.beginPath();g.moveTo(-lip,-mouth);
    g.bezierCurveTo(-.18,neck,-width*1.35,-belly-.09,-width,-belly+.14);
    g.bezierCurveTo(-width*.75,bottom+.04,width*.50,bottom+.06,width*.84,bottom-.06);
    g.bezierCurveTo(width*1.55,-belly,width*.46,neck,lip,-mouth);g.closePath();
    g.fillStyle=surface(g,0,-belly,width,.38,'#35b9a4');g.fill();g.strokeStyle='#235a51';g.lineWidth=.034;g.stroke();
    stem(g,-width*.7,-belly+.09,-width*.94,-belly,-width*.60,-belly-.13,'#bcffdf',.035);
    if(filled&&swallow){
      g.save();g.globalAlpha*=swallow;
      oval(g,.025,-belly,.14+.024*wave,.125,'#cfffdc77');
      g.save();g.translate(.02,-belly);g.rotate(-.52+.055*wave);
      g.beginPath();g.moveTo(-.035,.043);g.lineTo(-.085,-.096);g.quadraticCurveTo(0,-.137,.085,-.096);g.lineTo(.035,.043);
      g.fillStyle='#f7ffe9';g.fill();stem(g,0,-.11,0,-.02,0,.035,'#73a7a1',.013);
      oval(g,0,.058,.037,.040,'#f9db93');g.restore();
      for(let i=0;i<3;i++){const u=(age*2+i/3)%1;oval(g,.10*Math.sin(u*5+i),-belly-.20*u,.019,.019,'#e3ffe4');}
      g.restore();
    }
    oval(g,0,-mouth,lip,.078-.04*swallow+spit*.035,'#184c44','#dbdfa2',.04);
    g.save();g.translate(-lip,-mouth-.005);g.rotate(-.48+1.31*swallow-1.05*spit);
    botanicalLeaf(g,0,0,.78,.44,'#a8cd7c');g.restore();
    if(exit<.32){g.save();g.globalAlpha*=1-exit/.32;oval(g,0,-mouth-exit*1.4,.13+exit*.60,.047,null,'#c2ffdd',.03);g.restore();}
  }
  function canopy(g,r,wave){
    for(let i=-3;i<=3;i++){
      const end=i*r/3,h=r*(.75-.34*Math.abs(i)/3)+wave*.022;
      stem(g,0,0,end*.3,-h,end,-h*.72,'#539594',.028);
      stem(g,end,-h*.72,end+.035,-h,end*.94,-h*1.04,'#eaf9d2',.014);
      oval(g,end*.94,-h*1.04,.075,.038,'#d8fff5','#79b4bb',.011);
    }
  }
  function flowerCrown(g,e,color,wave){
    const cue=impulse(since(e,'cueAt'),.38);
    if(e.recipe==='glider'){canopy(g,.55,wave);return;}
    if(e.recipe==='bellows'){
      for(let i=-1;i<=1;i++){
        const x=i*.145,top=-.37-i*.09+.15*cue;
        stem(g,x,.17,x+.015,.02,x,top,'#386d59',.136);
        stem(g,x-.018,.14,x-.01,0,x-.018,top,'#95ddb4',.065);
        oval(g,x,top,.068,.034,'#2c6658','#d3ecad',.023);
        stem(g,x-.056,-.02,x,0,x+.054,-.018,'#d2e7ae',.022);
      }return;
    }
    if(e.recipe==='cannon'){
      g.rotate((e.facing||1)*(.94+.32*cue));
      g.scale(1+cue*.18,1-cue*.18);
      oval(g,0,-.10,.18,.32,surface(g,0,-.1,.18,.32,color),'#844f42');
      oval(g,0,-.36,.145,.074,'#733e3c','#ffe1ac',.04);
      for(let i=0;i<(e.n??3);i++)oval(g,-.105+i*.09,.03,.035,.048,'#ffe396');
      return;
    }
    if(e.recipe==='carpet'){
      const spread=1-.74*(e.fold||0);
      for(const dir of [-1,1]){
        const ex=dir*.56*spread,ey=-.31-(1-spread)*.18;
        stem(g,0,0,ex*.55,-.11,ex,ey,'#9fa66a',.027);
        for(let i=1;i<=4;i++){
          const u=i/5,x=ex*u,y=ey*u*u;
          botanicalLeaf(g,x,y,dir*(.55+spread*.18),.18-u*.045,'#a8cc91');
          botanicalLeaf(g,x,y,dir*(2.04-spread*.10),.16-u*.035,'#65ad91');
        }
      }
      for(let i=0;i<9;i++){const a=i*TAU/9;
        stem(g,0,-.12,Math.cos(a)*.10,-.22+Math.sin(a)*.10,Math.cos(a)*.16,-.23+Math.sin(a)*.14,color,.017);
        oval(g,Math.cos(a)*.16,-.23+Math.sin(a)*.14,.030,.030,'#ffc2d0');}
      return;
    }
    if(e.recipe==='gate'){
      for(let row=0;row<2;row++)for(let i=-2;i<=2;i++){
        g.save();g.rotate(i*(row?.48:.58)+wave*.025);petalPath(g,row?.31:.56,row?.14:.135);
        g.fillStyle=surface(g,0,-.25,.14,.28,row?'#cba6f5':color);g.fill();g.strokeStyle='#795b8f';g.lineWidth=.012;g.stroke();g.restore();
      }
      oval(g,0,-.09,.105,.057,'#ffe2a5');
      oval(g,0,.04,.42,.07,null,'#d4c2f4',.018);return;
    }
    if(e.recipe==='graft'){
      g.rotate(wave*.07);
      for(const dir of [-1,1]){
        g.save();g.rotate(dir*1.12);
        g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-.23,-.18,-.24,-.47,-.09,-.51);
        g.bezierCurveTo(.20,-.63,.30,-.22,0,0);g.fillStyle=surface(g,0,-.21,.17,.28,color);g.fill();
        stem(g,0,-.02,-.03,-.26,.035,-.41,'#cf8bc6',.018);g.restore();
        botanicalLeaf(g,dir*.055,-.02,dir*2.45,.28,'#cc91ce');
      }
      botanicalLeaf(g,0,-.03,.08,.37,'#fff6e1');
      oval(g,0,.015,.118,.096,'#a3558e','#ffdbb1',.022);
      for(let i=0;i<3;i++)oval(g,(i-1)*.06,-.026-Math.sin(i)*.024,.030,.030,YY.BOTANY_NOTES['CDF'[i]].color);return;
    }
    if(e.recipe==='belt'){for(let i=-1;i<=1;i++)botanicalLeaf(g,i*.085,.05,(e.facing||1)*(.72+i*.23),.38,color);return;}
    if(e.recipe==='roller'||e.recipe==='burr'){
      g.rotate(wave*.12+.38*cue);YY.SkillIcons.draw(g,e.recipe,0,-.12,.77,color);
      if(e.recipe==='burr')oval(g,.22,.06+.12*cue,.075,.094,'#d4a26a','#6b5145');return;
    }
  }
  function jawHead(g,gap){
    // Hinge both jaws at the back tooth. At full closure the opposing teeth interlock.
    g.save();g.translate(-.32,0);
    for(const sign of [-1,1]){
      g.save();g.scale(1,sign);g.rotate(-gap);
      g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-.035,-.30,.47,-.48,.77,-.064);
      g.quadraticCurveTo(.47,.02,0,0);g.closePath();g.fillStyle=surface(g,.35,-.13,.39,.24,'#ed8176');g.fill();g.strokeStyle='#703747';g.lineWidth=.035;g.stroke();
      stem(g,.025,-.015,.40,.015,.755,-.067,'#ffd9a2',.038);
      for(let i=0;i<4;i++){
        const x=.22+.13*i+(sign<0?.045:0),y=-.012-i*.010;
        g.beginPath();g.moveTo(x,y);g.lineTo(x+.041,y+.083);g.lineTo(x+.075,y-.012);g.closePath();g.fillStyle='#fff6dc';g.fill();
      }
      if(sign>0)stem(g,.13,-.20,.25,-.30,.39,-.275,'#ffc2a4',.027);
      g.restore();
    }
    g.restore();
  }
  function flytrap(g,e,wave){
    const growth=e.rooted?1:YY.mouthFlowerGrowth(e),progress=YY.mouthFlowerRootProgress(e);
    const size=.46+.52*smooth(growth),hit=impulse(since(e,'swatAt'),.24);
    g.save();g.scale(size,size);
    if(progress>0){
      for(const side of [-1,1])for(let i=0;i<3;i++){
        const reach=smooth((progress-i*.105)/(1-i*.105)),x=side*(.70-.12*i)*reach;
        const y=(i-1)*.098*reach,arch=(.09+.028*i)*Math.sin(reach*Math.PI);
        stem(g,0,-.075,x*.26,-.07-arch,x*.64,y,'#8e975b',.058-i*.006);
        stem(g,x*.64,y,x*.86,y+(.11-.026*i)*reach,x,y+.032,'#c3b47b',.034);
        if(reach>.48)stem(g,x*.64,y,x*.72,y-.048*reach,x*.78,y-.074*reach,'#a2aa65',.023);
        if(!e.rooted&&reach>0)oval(g,x,y+.028,.032,.019,'#f4cd84');
      }
    }
    g.rotate(e.flying?.20*wave:wave*(.045-.025*progress));
    botanicalLeaf(g,.05,-.12,1.1,.38,'#9dc26f');botanicalLeaf(g,0,-.06,-1.1,.30,'#77a977');
    const bite=e.bitePose,x=bite?.x||0,y=bite?.y??-.37;
    stem(g,0,0,x*.26+.12,Math.min(-.22,y-.12),x,y,'#517c50',.10);
    g.translate(x,y);g.scale(bite?.facing||1,1);
    jawHead(g,bite?.gap??(.33+.10*wave+hit*.18));
    if(bite?.flash>0){
      g.globalAlpha*=bite.flash;g.strokeStyle='#ffeda7';g.lineWidth=.038;
      for(let i=-1;i<=1;i++){const a=i*1.1;g.beginPath();g.moveTo(.35+Math.cos(a)*.12,Math.sin(a)*.17);
        g.lineTo(.35+Math.cos(a)*.33,Math.sin(a)*.34);g.stroke();}
    }
    g.restore();
  }
  function bitingTarget(m,e,viewer){
    if(m.phase!=='rally'||!e.strikes)return null;
    const {bind,recoil}=YY.mouthFlowerBite;let best=null;
    for(let i=0;i<e.strikes.length;i++){
      const hit=e.strikes[i];
      if(!hit||e.age-hit.at>=bind+recoil||YY.teacherAlpha?.(m,m.players[i],viewer)===0)continue;
      if(!best||hit.at>best.hit.at)best={hit,player:m.players[i]};
    }
    return best;
  }
  function bitePose(e,target,project){
    const {bind,recoil}=YY.mouthFlowerBite,t=Math.max(0,e.age-target.hit.at);
    const lunge=smooth(t/.105)*(1-smooth((t-bind)/recoil));
    const root=project(e.x,0,e.z||0),foot=project(target.hit.x,.28,target.hit.z);
    const forward=project(target.hit.x+target.player.dir*.3,.28,target.hit.z);
    const facing=Math.sign(foot.x-root.x)||Math.sign(forward.x-foot.x)||1;
    // Bring the teeth, rather than the centre of the head, onto the ankle.
    const x=((foot.x-root.x)/root.k-facing*.29)*lunge;
    const y=-.37+((foot.y-root.y)/root.k+.37)*lunge-.10*impulse(t,.105);
    const gap=.045+.72*(1-smooth((t-.055)/.075))+.36*smooth((t-bind)/.085);
    return {x,y,facing,gap,flash:impulse(t-.09,.14)};
  }
  function jawStatus(g,x,y,k,buff,time){
    if(!(buff?.jawSlow>0||buff?.jawBind>0))return;
    const bound=buff.jawBind>0,fade=bound?1:unit(buff.jawSlow/.27),col=bound?'#ffb194':'#bedd94';
    g.save();g.translate(x,y);g.globalAlpha*=fade;
    const ankle=bound?.28:.13;
    g.save();g.scale(k,k);
    if(bound){
      const tighten=smooth((YY.mouthFlowerBite.bind-buff.jawBind)/.12);g.globalAlpha*=tighten;
      for(let i=0;i<2;i++)oval(g,0,-ankle-i*.065,.22+.04*i,.053,null,i?'#fed299':'#d57361',.030);
    }else{
      for(let i=0;i<3;i++){const u=(time*1.35+i/3)%1;g.save();g.globalAlpha*=1-u;
        botanicalLeaf(g,(i-1)*.16,-ankle-u*.34,(i-1)*.8,.15,'#c7cc83');g.restore();}
    }
    g.restore();
    const size=clamp(k*.19,10,14),label=bound?'咬住':'减速',cy=-k*1.38;
    g.font=YY.canvasFont(size, 'bold', 'sans-serif');g.textAlign='center';g.textBaseline='middle';
    const width=size*2+13;
    YY.rr(g,-width/2,cy-size*.78,width,size*1.54,5);g.fillStyle='#24332fee';g.fill();
    g.strokeStyle=col;g.lineWidth=1.2;g.stroke();g.fillStyle=col;g.fillText(label,0,cy);
    g.restore();
  }
  // Coordinates inside the rig are in court metres. Only the racket tip and
  // climbing grip use projected world points, so mirrored cameras keep contact.
  function miniGuard(g,e,owner,project,time,showCount=true){
    const base=project(e.x,e.y||0,e.z||0),floor=project(e.x,0,e.z||0),k=base.k;
    const forward=project(e.x+owner.dir*.35,e.y||0,e.z||0);
    const face=Math.sign(forward.x-base.x)||Math.sign((e.z||0)-.1)||1;
    const local=q=>({x:(q.x-base.x)/(face*k),y:(q.y-base.y)/k});
    const swing=e.strike,elapsed=swing?Math.max(0,e.age-swing.at):Infinity;
    const follow=YY.miniGuard.follow,hit=elapsed<follow,climb=e.climb;
    const speed=Math.min(1,Math.hypot(e.vx||0,e.vz||0)/2.45),step=Math.sin(e.age*12)*speed;
    const reach=climb?smooth((e.age-climb.at)/climb.T/.18):0;
    const pull=climb?Math.sin(Math.PI*unit((e.age-climb.at)/climb.T)):0;
    const spring=clamp((e.y||0)/.65,0,1),crouch=.045*Math.abs(step)+(e.ready?.055:0);
    const lean=climb?.09*pull:hit?.08*(1-smooth(elapsed/follow)):.035*step;
    g.save();g.globalAlpha*=clamp(e.t/.21,0,1);
    oval(g,floor.x,floor.y+1,k*(.29-.07*spring),k*.068,'#15261b4e');
    g.translate(base.x,base.y);g.scale(k*face,k);g.lineJoin=g.lineCap='round';
    const outline='#583729',fur='#bf713d',gold='#ffe095',cream='#ffdfa6',scarf='#d8503b';
    const limb=(x,y,cx,cy,tx,ty,width,fill)=>{
      stem(g,x,y,cx,cy,tx,ty,outline,width+.035);stem(g,x,y,cx,cy,tx,ty,fill,width);
    };
    const hip=-.31+crouch,head=-.82+crouch,shoulder=-.55+crouch,wind=Math.sin(e.age*6.2);
    // The tail counterbalances the jump. A curled end remains readable at phone size.
    g.beginPath();g.moveTo(-.11,hip);g.bezierCurveTo(-.50,hip+.13,-.65,-.19-.22*spring,-.56,-.50-.16*spring);
    g.bezierCurveTo(-.48,-.68-.12*spring+wind*.035,-.32,-.64-.14*spring,-.40,-.51-.14*spring);
    g.strokeStyle=outline;g.lineWidth=.103;g.stroke();g.strokeStyle='#d39151';g.lineWidth=.063;g.stroke();
    for(const side of [-1,1]){
      const x=side*.13+step*side*.10,y=-.055-spring*(side===1?.16:.075)-Math.max(0,side*step)*.08;
      limb(side*.10,hip,side*.19+.08*spring,hip+.13,x,y,.096,fur);
      oval(g,x+.033,y+.012,.095,.053,cream,outline,.023);
    }
    oval(g,lean,-.43+crouch,.183,.235,fur,outline,.033);
    oval(g,lean+.045,-.42+crouch,.097,.145,'#f3b878');
    g.beginPath();g.moveTo(lean-.1,shoulder-.08);g.quadraticCurveTo(-.3,shoulder-.05,-.48,shoulder+.06+.05*wind);
    g.lineTo(-.32,shoulder+.085+.05*wind);g.lineTo(-.27,shoulder+.13);g.quadraticCurveTo(-.17,shoulder+.03,lean,shoulder);g.fillStyle=scarf;g.fill();
    let grip;
    if(climb){
      const anchor=local(project(climb.gripX,climb.gripY,climb.gripZ));
      grip={x:.16+.17*reach,y:shoulder-.13-.22*reach+.12*pull};
      const tx=lerp(grip.x,anchor.x,reach),ty=lerp(grip.y,anchor.y,reach);
      const sag=.04+.26*(1-reach)+pull*.04;
      limb(grip.x,grip.y,(grip.x+tx)*.5,(grip.y+ty)*.5+sag,tx,ty,.045,'#99d273');
      for(let i=1;i<=4;i++){
        const t=i/5;oval(g,lerp(grip.x,tx,t),lerp(grip.y,ty,t)+2*t*(1-t)*sag,.040,.022,i%2?'#5b9f57':'#d4ed92');
      }
    }else grip={x:lean-.20-.05*step,y:shoulder+.06+.10*step-.08*spring};
    limb(lean-.08,shoulder,grip.x-.11,grip.y+.10,grip.x,grip.y,.068,fur);
    oval(g,grip.x,grip.y,.060,.056,cream,outline,.017);
    for(const side of [-1,1]){
      oval(g,lean+side*.205,head+.015,.096,.101,fur,outline,.024);
      oval(g,lean+side*.217,head+.018,.054,.060,'#f3a189');
    }
    oval(g,lean,head,.231,.218,fur,outline,.035);
    for(const side of [-1,1])oval(g,lean+.023+side*.078,head+.005,.110,.115,cream);
    oval(g,lean+.045,head+.098,.142,.086,cream);
    stem(g,lean-.177,head-.105,lean,head-.185,lean+.18,head-.107,'#824c25',.075);
    stem(g,lean-.17,head-.116,lean,head-.182,lean+.18,head-.115,gold,.046);
    for(const x of [-.055,.097]){
      oval(g,lean+x+.027,head,.026,.039,'#392e2e');
      oval(g,lean+x+.034,head-.016,.009,.012,'#fff7df');
    }
    oval(g,lean+.065,head+.067,.031,.019,outline);
    stem(g,lean+.025,head+.103,lean+.065,head+.132,lean+.101,head+.096,outline,.016);
    stem(g,lean-.12,shoulder-.083,lean+.035,shoulder-.007,lean+.15,shoulder-.08,scarf,.073);
    let tip={x:e.ready?.22:.42,y:e.ready?-1.26:-.83+.07*step};
    if(climb)tip={x:-.22-.18*pull,y:-1.15-.14*reach};
    if(hit){
      const contact=local(project(swing.x,swing.y,swing.z||0)),u=smooth(elapsed/follow);
      tip={x:lerp(contact.x,.46,u)+.18*Math.sin(u*Math.PI),y:lerp(contact.y,-.78,u)+(swing.style===3?.46:-.31)*Math.sin(u*Math.PI)};
    }
    const dx=tip.x-lean-.09,dy=tip.y-shoulder,d=Math.hypot(dx,dy)||1;
    const arm=clamp(d-.46,.08,.43),hand={x:lean+.09+dx/d*arm,y:shoulder+dy/d*arm};
    limb(lean+.10,shoulder,hand.x-.035,hand.y+.09,hand.x,hand.y,.073,fur);
    stem(g,hand.x,hand.y,(tip.x+hand.x)/2,(tip.y+hand.y)/2,tip.x,tip.y,'#795338',.038);
    g.save();g.translate(tip.x,tip.y);g.rotate(Math.atan2(dy,dx));
    oval(g,0,0,.146,.099,'#f5eac483',outline,.036);oval(g,0,0,.145,.098,null,gold,.019);
    for(const offset of [-.052,0,.052])stem(g,offset,-.073,offset,.002,offset,.073,'#f8f5de',.009);
    stem(g,-.113,0,0,0,.113,0,'#f8f5de',.011);g.restore();
    oval(g,hand.x,hand.y,.061,.052,cream,outline,.018);
    if(hit&&elapsed<.20){
      const q=local(project(swing.x,swing.y,swing.z||0)),u=elapsed/.2;
      g.save();g.globalAlpha*=1-u;
      for(let j=0;j<6;j++){const a=j*TAU/6+.3;stem(g,q.x+Math.cos(a)*(.10+.13*u),q.y+Math.sin(a)*(.10+.13*u),q.x+Math.cos(a)*.28,q.y+Math.sin(a)*.28,q.x+Math.cos(a)*(.28+.18*u),q.y+Math.sin(a)*(.28+.18*u),j%2?gold:'#fff7dc',.033);}
      g.restore();
    }
    g.restore();
    if(showCount&&e.n>0){
      const text=climb?'攀藤':e.warm>0?'准备':e.n+' 拍',size=clamp(k*.19,9,13);
      g.save();g.font=YY.canvasFont(size, 'bold', 'sans-serif');g.textAlign='center';g.textBaseline='middle';
      const w=g.measureText(text).width+10,y=base.y-k*1.28;
      YY.rr(g,base.x-w/2,y-size*.67,w,size*1.38,4);g.fillStyle='#362c21df';g.fill();
      g.fillStyle=gold;g.fillText(text,base.x,y);g.restore();
    }
  }
  function miniWake(g,x,y,k,angle,time,style){
    const colors=style===3?['#d4f68b','#ffb64c']:style===2?['#fff0ae','#efa35a']:['#ffeab0','#d8914a'];
    const length=k*(style===3?1.12:style===2?.86:.68);
    g.save();g.translate(x,y);g.rotate(angle);g.lineCap='round';
    for(let i=-1;i<=1;i++){
      const wave=Math.sin(time*13+i*1.7)*k*.039,tip=-length*(1-.18*Math.abs(i)),dy=k*i*.081;
      stem(g,-k*.04,dy*.36,tip*.58,dy+wave,tip,dy*.8-wave,colors[1]+'90',Math.max(1.4,k*.049));
      stem(g,-k*.035,dy*.36,tip*.56,dy+wave,tip*.94,dy*.8-wave,colors[0],Math.max(.8,k*.022));
      const u=(time*3+i*.33+2)%1;oval(g,-length*u,dy+(1-u)*wave,k*.035*(1-u)+.3,k*.019+.3,'#fff2b9');
    }
    oval(g,0,0,k*.136,k*.115,null,colors[0]+'bb',Math.max(1,k*.025));g.restore();
  }
  function plantArt(g,e,x,y,k,time){
    const jaw=isJaw(e),color=plantPalette[e.recipe]?.color||YY.BOTANY_NOTES[e.note]?.color||(e.recipe==='jaw'?'#f2998c':'#a5c77c');
    const wave=Math.sin(time*3.2+(e.id||0)*.8),age=e.age||0;
    g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';g.lineJoin='round';
    if(e.k==='mouthFlowerFade')g.globalAlpha*=smooth(e.t/.30);
    if(e.k==='siphonVine'||e.k==='vineSnare'){
      const snare=e.k==='vineSnare',length=snare?.74:1.22+(e.index||0)*.16;
      const unfold=smooth((e.unfurl??.3)/.3);
      if(!snare&&unfold<1){g.translate(0,-(1-unfold)*.7);g.scale(1,.55+.45*unfold);}
      g.rotate(wave*.045);const bend=.23+wave*.075;
      g.beginPath();g.moveTo(0,-length*.4);g.bezierCurveTo(bend,-.15,-bend,length*.68,.03,length);
      g.strokeStyle='#264e45';g.lineWidth=.086;g.stroke();g.strokeStyle=color;g.lineWidth=.043;g.stroke();
      for(let i=0;i<3;i++){
        const h=i*.27;
        if(e.note==='C'){stem(g,0,h,.09,h+.02,.16,h+.14,color,.026);oval(g,.16,h+.18,.077,.107,surface(g,.16,h+.18,.1,.1,color));}
        else if(e.note==='D')botanicalLeaf(g,-.04,h,-1.1,.31,color);
        else {g.fillStyle=color;g.beginPath();g.moveTo(0,h);g.lineTo(.24,h+.13);g.lineTo(.04,h+.18);g.fill();}
      }
      if(snare){const coil=smooth(age/.14);for(let i=0;i<3;i++)oval(g,0,i*.18,.42-.16*coil,.090,null,color,.038);}
      else{
        oval(g,.03,length+.13,.146,.146,'#183a37',color);
        g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';
        const label=String((e.index||0)+1);
        if(YY.platform?.wx)YY.fillLocalText(g,label,.03,length+.13,.20,'bold');
        else{g.font='bold .20px sans-serif';g.fillText(label,.03,length+.13);}
      }
    }else if(e.k==='gardenPod'){
      g.rotate((e.facing||1)*.18);oval(g,0,0,.16,.092,surface(g,0,0,.16,.09,color),'#805a48');
    }else if(e.k==='gardenBurr'){
      const u=smooth(age/.35);g.translate(0,-(1-u)*.56);g.rotate((1-u)*2.3);
      YY.SkillIcons.draw(g,'burr',0,-.10,.28+.31*smooth((age-.26)/.09),color);
    }else if(e.k==='gardenGust'){
      for(let i=0;i<3;i++){const u=unit(age/.65*1.30-i*.13);g.save();g.globalAlpha*=Math.sin(Math.PI*u);
        oval(g,Math.sin(u*3+i)*.09,-u*1.8,.23+.43*u,.10+.05*u,null,i===1?'#f6f5cf':color,.043);g.restore();}
    }else if(e.k==='gardenBloom'){
      const u=unit(age/.48),size=e.size||.65;g.globalAlpha*=1-u;
      for(let i=0;i<7;i++){const a=i*TAU/7+(e.id||0),d=size*(.2+.7*u);
        botanicalLeaf(g,Math.cos(a)*d,Math.sin(a)*d*.54-u*.34,a+u,.13+.06*(i%2),i%2?color:'#ffdf9a');}
    }else if(e.k==='gardenForm'){
      if(e.recipe==='roller'){g.rotate(time*7);YY.SkillIcons.draw(g,e.recipe,0,0,1.4,color);}
      else{g.rotate(wave*.095);const open=.35+.65*smooth(age/.19);g.scale(open,.7+.3*open);canopy(g,.96,wave);}
    }else if(e.k==='specimen'||jaw){
      const stage=e.stage||0;
      if(!e.flying)oval(g,0,.02,jaw&&stage===2?.53:.32,.074,'#24473750');
      if(stage===0){
        g.rotate(-.30+wave*.07);oval(g,0,-.14,.15,.21,surface(g,0,-.14,.15,.21,'#a78758'),'#48604b');
        stem(g,-.075,-.24,.07,-.19,0,-.04,color,.028);
      }else if(jaw){
        flytrap(g,e,wave);
      }else{
        const opening=stage===2?smooth((age-YY.botanyGrowth.mature)/.28):0,seedling=stage===2?1:smooth((age-YY.botanyGrowth.sprout)/.20);
        const h=.19+.14*seedling+.32*opening,lean=.045*wave;
        if(stage===2&&['carpet','belt'].includes(e.recipe))for(let i=-4;i<=4;i++){
          const belt=e.recipe==='belt',dir=e.facing??e.dir??1;
          const at=(i+(belt?((time*1.7+Math.min(.8,since(e,'cueAt'))*1.1)%1)*dir:0))*plantPalette[e.recipe].radius/5;
          botanicalLeaf(g,at,.015,belt?dir*.95:i*.21+(e.fold||0)*.85,.22+.045*Math.sin(time*3+i)+.13*impulse(since(e,'cueAt'),.34),color);
        }
        stem(g,0,0,-lean,-h*.56,lean,-h,'#538358',.071);
        botanicalLeaf(g,0,-h*.26,-.95+wave*.07,.22+.14*opening,'#86bc7c');
        botanicalLeaf(g,.02,-h*.47,1.03,.19+.14*opening,'#b0d888');
        if(stage===1)oval(g,lean,-h,.08,.12,color,'#557154');
        else if(e.recipe==='pitcher'){
          const size=e.feedAt!=null||e.spitAt!=null?1:.55+.45*opening;g.scale(size,size);pitcher(g,e,wave);
        }else{
          g.translate(lean,-h);g.scale(.63+.37*opening,.63+.37*opening);flowerCrown(g,e,color,wave);
        }
      }
    }
    g.restore();
  }
  function vineFootprint(g, e, project, spatial) {
    const radius = YY.siphonVine.radius, side = Math.sign(e.x);
    const color = YY.BOTANY_NOTES[e.note].color;
    g.save();
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const angle = TAU * i / 24;
      const x = side * Math.max(.02, side * (e.x + radius * Math.cos(angle)));
      const z = (e.z || 0) + radius * Math.sin(angle);
      const q = project(x, .025, z);
      const y = spatial ? q.y : q.y + 5 * Math.sin(angle);
      if (i === 0) g.moveTo(q.x, y);
      else g.lineTo(q.x, y);
    }
    g.closePath();
    g.fillStyle = color + '12';
    g.fill();
    g.setLineDash([4, 5]);
    g.strokeStyle = color + '77';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  }
  function rootGauge(g,e,x,y,k,offset=0){
    if(e.k!=='mouthFlower'||e.flying||(!e.rooted&&e.rootStart==null))return;
    const width=clamp(k*1.35,57,88),h=clamp(k*.32,16,21),progress=YY.mouthFlowerRootProgress(e);
    const anchor=x,top=y-.94*k-h;
    x+=offset;const left=x-width/2;
    g.save();
    if(offset){
      const edge=x-Math.sign(offset)*width/2;
      stem(g,edge,top+h*.72,(anchor+edge)/2,top+h*.72,anchor,y-.8*k,'#e6d7a4',1.2);
    }
    YY.rr(g,left,top,width,h,5);g.fillStyle='#20332df2';g.fill();
    g.textAlign='center';g.textBaseline='middle';g.font=YY.canvasFont(Math.round(h*.63), 'bold', 'sans-serif');
    if(e.rooted){
      const remaining=YY.mouthFlowerLife.bites-(e.biteCount||0);
      g.fillStyle='#ffdcac';g.fillText('可咬'+remaining+'次 · '+Math.ceil(e.t)+'秒',x,top+h*.52,width-6);
    }else{
      const label='扎根 '+Math.min(99,Math.floor(progress*100))+'%';
      g.fillStyle='#fff1ca';g.fillText(label,x,top+h*.39);
      const start=left+5,length=width-10,trackY=top+h-4;
      g.lineCap='round';
      stem(g,start,trackY,x,trackY,start+length,trackY,'#677561',2.6);
      if(progress>0)stem(g,start,trackY,start+length*progress*.5,trackY,start+length*progress,trackY,'#edc775',2.6);
    }
    g.restore();
  }
  // Connections are projected endpoint by endpoint so a lane change in 3D or a
  // mirrored court still joins the two real plants (or the vine and its victim).
  function plantWorld(g,e,project,time,scale,matchTime,target,showGauge=true){
    const p=project(e.x,isJaw(e)&&!e.flying?0:e.y||0,e.z||0),k=scale??p.k;
    if(e.k==='gardenShift'||e.k==='vineSnare'&&e.fromX!=null){
      const gate=e.k==='gardenShift',a=gate?p:project(e.fromX,e.fromY,e.fromZ);
      const b=gate?project(e.toX,e.y,e.toZ):p,u=unit(e.age/(gate?.36:1.05));
      const cx=(a.x+b.x)/2,cy=gate?Math.max(a.y,b.y)+.31*k:Math.min(a.y,b.y)-.45*k;
      const color=gate?plantPalette.gate.color:YY.BOTANY_NOTES[e.note].color;
      const at=t=>({x:(1-t)**2*a.x+2*(1-t)*t*cx+t*t*b.x,y:(1-t)**2*a.y+2*(1-t)*t*cy+t*t*b.y});
      g.save();g.globalAlpha*=1-smooth((u-.60)/.4);g.lineCap='round';const end=smooth(u/.23);
      for(const [width,tint] of [[.09,gate?'#705679':'#385c47'],[.032,color]]){
        g.beginPath();g.moveTo(a.x,a.y);for(let i=1;i<=14;i++){const q=at(i/14*end);g.lineTo(q.x,q.y);}
        g.strokeStyle=tint;g.lineWidth=Math.max(1,k*width);g.stroke();
      }
      const q=at(gate?smooth(u):1-smooth((u-.22)/.7));
      oval(g,q.x,q.y,k*.065,k*.047,'#fff2c6');
      if(!gate){
        for(let i=0;i<5;i++){
          const f=(u*2.3+i*.19)%1,drop=at(1-f),w=k*(.035+.035*Math.sin(Math.PI*f));
          if(e.note==='D')botanicalLeaf(g,drop.x,drop.y,Math.sin(f*6)*.8,w*3.1,color);
          else if(e.note==='F'){g.save();g.translate(drop.x,drop.y);g.rotate(Math.PI/4+f);g.fillStyle=color;g.fillRect(-w,-w,w*2,w*2);g.restore();}
          else oval(g,drop.x,drop.y,w,w*1.45,color);
          oval(g,drop.x-w*.2,drop.y-w*.2,w*.45,w*.45,'#fff9de');
        }
        const label=YY.BOTANY_NOTES[e.note].detail;
        const fs=clamp(k*.24,12,18),ty=b.y-k*.78;
        g.font=YY.canvasFont(fs, 'bold', 'sans-serif');g.textAlign='center';g.textBaseline='middle';
        const width=g.measureText(label).width+14;
        YY.rr(g,b.x-width/2,ty-fs*.77,width,fs*1.54,5);g.fillStyle='#192c35ee';g.fill();g.fillStyle=color;g.fillText(label,b.x,ty);
      }
      g.restore();if(gate)return;
    }
    const vx=e.vx||0;
    if((e.k==='mouthFlower'&&e.flying||e.k==='gardenPod')&&Math.abs(vx)>.2){
      const b=project(e.x-vx*.06,e.y-(e.vy||0)*.06,(e.z||0)-(e.vz||0)*.06);
      g.save();g.lineCap='round';for(let i=-1;i<=1;i++){
        const dy=i*k*.072;
        stem(g,b.x,b.y+dy,(p.x+b.x)/2,(p.y+b.y)/2+dy+k*.045,p.x,p.y+dy*.55,i?'#ffe3ac80':'#f4cb7770',Math.max(1,k*(i?.022:.047)));
      }g.restore();
    }
    const worldDir=e.dir||Math.sign(vx)||1,next=project(e.x+worldDir*.30,e.y||0,e.z||0);
    plantArt(g,{...e,bitePose:target?bitePose(e,target,project):null,unfurl:Number.isFinite(matchTime)&&e.castAt!=null?matchTime-e.castAt:undefined,facing:Math.sign(next.x-p.x)||worldDir},p.x,p.y,k,time);
    if(showGauge)rootGauge(g,e,p.x,p.y,k);
  }
  function moonArt(g,q,e,time,orbit,{charged=e.charged,ghost=false,project,spatial=false}={}){
    const k=q.k,r=k*.34,range=charged?YY.moonRules.chargedRadius:YY.moonRules.radius;
    const heat=orbit?YY.moonCharge(orbit):0,color=heat>.85?'#ffd787':'#fff0b8';
    g.save();g.translate(q.x,q.y);
    const halo=g.createRadialGradient(0,0,r*.22,0,0,r*3.2);
    halo.addColorStop(0,'#fff4a881');halo.addColorStop(.49,'#c6b5ff48');halo.addColorStop(1,'#b49ffc00');
    oval(g,0,0,r*3.2,r*3.2,halo);
    if(!orbit){
      const stroke=ghost?'#f6ddaa9c':'#f0d5ff85';
      g.setLineDash([3,5]);g.lineDashOffset=-time*12;
      if(spatial&&project){
        const axes=[[0,1],[0,2],[1,2]],side=Math.sign(e.x),edge=YY.C.SHUTTLE_R;
        g.beginPath();
        for(const [a,b] of axes){
          let drawing=false;
          for(let i=0;i<=32;i++){
            const angle=i*TAU/32, point=[e.x,e.y,e.z||0];
            point[a]+=Math.cos(angle)*range;point[b]+=Math.sin(angle)*range;
            if(point[0]*side<edge||point[1]<edge){drawing=false;continue;}
            const v=project(...point);
            if(drawing)g.lineTo(v.x-q.x,v.y-q.y);else g.moveTo(v.x-q.x,v.y-q.y);
            drawing=true;
          }
        }
        g.lineWidth=1.2;g.strokeStyle=stroke;g.stroke();
      }else oval(g,0,0,k*range,k*range,'#d9c9ff09',stroke,1.2);
      g.setLineDash([]);
    }
    const light=g.createRadialGradient(-r*.35,-r*.34,r*.02,0,0,r);
    light.addColorStop(0,'#fffef5');light.addColorStop(.62,'#ffe39a');light.addColorStop(1,'#b88c5d');
    oval(g,0,0,r,r,light,'#fff3ca',1.2);
    g.save();g.beginPath();g.arc(0,0,r-.4,0,TAU);g.clip();
    oval(g,-r*.32,r*.25,r*.20,r*.14,'#ac875964');
    oval(g,-r*.25,-r*.31,r*.17,r*.12,'#ac87594b');oval(g,r*.54,-r*.28,r*.91,r*.83,'#463e6bd8');g.restore();
    if(orbit&&project){
      const arc=(start,span,n)=>{
        g.beginPath();
        for(let i=0;i<=n;i++){
          const {x,y,z}=YY.moonOrbitPoint(orbit,start+span*i/n),p=project(x,y,z);
          if(i)g.lineTo(p.x-q.x,p.y-q.y);else g.moveTo(p.x-q.x,p.y-q.y);
        }
        g.stroke();
      };
      g.strokeStyle='#dfcbff88';g.lineWidth=1.35;arc(0,TAU,32);
      g.lineCap='round';g.strokeStyle=color;g.lineWidth=Math.max(2,k*.053);
      const span=Math.sign(orbit.w)*(.65+1.35*heat);
      arc(orbit.a-span,span,16);
      g.strokeStyle='#fffaf4';g.lineWidth=Math.max(1,k*.023);arc(orbit.a-span*.48,span*.48,10);
      g.strokeStyle=color;g.lineWidth=2;
      g.beginPath();g.arc(0,0,r+4,-Math.PI/2,-Math.PI/2+TAU*unit(orbit.t/YY.moonRules.hold));g.stroke();
    }
    for(let i=0;i<5;i++){
      const a=time*1.4+i*TAU/5,rr=r*(1.42+i%2*.4);
      g.fillStyle=i%2?'#e8d8ff':color;star(g,rr*Math.cos(a),rr*Math.sin(a)*.74,Math.max(1.5,k*(.038+i%2*.016)),4,.34);g.fill();
    }
    g.restore();
  }
  function moonBurst(g,q,e,angle){
    const u=unit(e.age/(e.stage==='catch'?.48:.52)),k=q.k,r=k*(.22+u*1.12);
    g.save();g.translate(q.x,q.y);g.rotate(angle);g.globalAlpha*=1-u;
    oval(g,0,0,r,r*(e.stage==='catch'?1:.54),null,'#fff0aa',Math.max(1.5,k*.045));
    for(let i=0;i<8;i++){
      const a=i*TAU/8,dx=Math.cos(a),dy=Math.sin(a);
      g.fillStyle=i%2?'#ffda8b':'#e9c8ff';star(g,r*dx,r*dy,k*(.03+(1-u)*.06),4,.3);g.fill();
    }
    g.restore();
  }
  function gateArt(g,q,e,time){
    const k=q.k,r=k*YY.starGate.radius*(.92+.18*impulse(since(e,'pulse'),.38)),spin=e.pair?-1:1;
    g.save();g.translate(q.x,q.y);g.rotate(e.pair?.28:-.28);
    const fill=g.createRadialGradient(0,0,r*.06,0,0,r*1.16);
    fill.addColorStop(0,'#fff6dfc4');fill.addColorStop(.34,'#9876ecd6');fill.addColorStop(.73,'#59379bb5');fill.addColorStop(1,'#6c42b300');
    oval(g,0,0,r*.92,r*1.17,fill);
    oval(g,0,0,r*.72,r,null,'#d0a8ff',Math.max(2,k*.044));
    oval(g,0,0,r*.61,r*.87,null,'#f3d8ff8e',1);
    for(let i=0;i<3;i++){
      const a=time*2.2*spin+i*TAU/3;
      g.beginPath();g.ellipse(0,0,r*.55,r*.77,0,a,a+1.47);g.strokeStyle=i===1?'#ffe2ac':'#e6d6ff';g.lineWidth=Math.max(1.5,k*.033);g.stroke();
      g.fillStyle='#fff6df';star(g,r*.72*Math.cos(-a),r*Math.sin(-a),Math.max(2,k*.06),4,.35);g.fill();
    }
    g.restore();
  }
  function positionGhost(g,pv,p,m,project,time,spatial,top=0){
    if(!pv)return;
    const {id,mark,outline,shape,line}=pv,{x,y=0,z=0}=mark;
    const at=project(x,y,z),floor=project(x,.025,z),k=at.k,col=pv.good?id?colOf(id):'#ffe8a1':'#ff9b9b';
    const radius=id==='biaozhi' ? .34 : id==='jibei' ? 1.15 : id ? .55 : .4;
    g.save();g.lineCap='round';g.lineJoin='round';g.strokeStyle=col;g.fillStyle=col+'25';g.lineWidth=1.6;
    g.setLineDash([5,4]);g.lineDashOffset=-time*15;
    if(outline&&spatial){
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dz])=>project(x+dx*outline.x,.026,z+dz*outline.z));
      g.beginPath();corners.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));g.closePath();g.fill();g.stroke();
    }else oval(g,floor.x,floor.y,floor.k*(outline?.x||radius),floor.k*.14,col+'25',col,1.6);
    if(y>.08)stem(g,floor.x,floor.y,(floor.x+at.x)/2,(floor.y+at.y)/2,at.x,at.y,col+'aa',1.4);
    if(line){const a=project(...line[0]),b=project(...line[1]);stem(g,a.x,a.y,(a.x+b.x)/2,Math.min(a.y,b.y)-k*.26,b.x,b.y,col,1.7);}
    g.setLineDash([]);
    if(id){
      g.globalAlpha*=pv.good?.69:.35;
      const e={...shape,...mark,o:p.idx,t:5,age:1};
      if(id==='yueliang')moonArt(g,at,e,time,null,{charged:p.buff?.gravOn>0,ghost:true,project,spatial});
      else if(id==='xingmen')gateArt(g,at,{...e,pair:(m.ents||[]).some(q=>q.k==='gate'&&q.o===p.idx)?1:0},time);
      else if(id==='fanshe')FX.prism(g,at.x,at.y,k,k*.46,e,time,0,null,0,0);
      else if(id==='youyou')YY.CharacterArt.flywheel(g,at.x,at.y,k*.28,time*14,1,0);
      else if(id==='shensuo'){
        const hand=project(p.x,p.y+1.35,0),angle=Math.atan2(at.y-hand.y,at.x-hand.x);
        stem(g,hand.x,hand.y,(hand.x+at.x)/2,(hand.y+at.y)/2,at.x,at.y,'#b4f6dd',3);
        racketHead(g,at.x,at.y,angle,k,col,false);
      }
      else if(id==='haomao')miniGuard(g,e,p,project,time,false);
      else if(id==='dangteng')FX.balanceCourt(g,{...e,k:'vineNet',warm:.28,n:1,radius:.85,preview:true},m,project,time);
      else if(id==='tianan'||id==='jiaoyan'||id==='fanlun'){
        const f=Math.sign(project(x+p.dir*.3,y,z).x-at.x)||1;
        paperArt(g,e,at.x,at.y,k,f);
      }else if(shape?.k)plantArt(g,e,at.x,at.y,k,time);
      else if(id==='biaozhi'){
        g.translate(at.x,at.y);g.scale(k,k);
        g.beginPath();g.moveTo(-.18,0);g.lineTo(-.04,-.5);g.lineTo(.04,-.5);g.lineTo(.18,0);g.closePath();
        g.fillStyle='#ff863b';g.fill();g.strokeStyle='#ffe4b8';g.lineWidth=.025;g.stroke();
        g.fillStyle='#fff2d9';g.fillRect(-.105,-.29,.21,.075);g.fillStyle='#aa431b';g.fillRect(-.23,-.02,.46,.066);
        g.scale(1/k,1/k);g.translate(-at.x,-at.y);
      }else if(id==='jibei'){
        const top=project(x,shape.height,z),w=top.k*1.1;
        g.beginPath();g.moveTo(floor.x-w,floor.y);g.lineTo(top.x-w*.91,top.y);g.lineTo(top.x+w*.91,top.y);g.lineTo(floor.x+w,floor.y);g.closePath();
        g.fillStyle='#866142';g.fill();g.stroke();oval(g,top.x,top.y,w,top.k*.18,'#efd5a1','#fff4ca',2);
        oval(g,top.x,top.y,w*.53,top.k*.09,null,'#a17750',1.2);
      }else if(id==='shuangji'){
        for(let i=0;i<5;i++){
          const a=project(x+(i-2)*(outline.x*.38),.03,z+(spatial?(i%2-.5)*outline.z:0)),h=a.k*(.13+i%3*.13);
          g.beginPath();g.moveTo(a.x-h*.38,a.y);g.lineTo(a.x-h*.2,a.y-h*.7);g.lineTo(a.x+h*.16,a.y-h);g.lineTo(a.x+h*.44,a.y);g.closePath();
          g.fillStyle='#aaedff';g.fill();g.strokeStyle='#f0faff';g.lineWidth=1;g.stroke();
        }
      }else if(id==='fengkou'){
        g.save();g.translate(at.x,at.y);g.rotate(-.22);
        for(let i=0;i<3;i++)oval(g,(i-1)*k*.24,0,k*.36,k*.56,col+'19',i===1?'#f5ffff':col,i===1?2.5:1);
        g.restore();
      }else if(id==='yueqiu'||id==='huanzuo'){
        g.save();g.translate(at.x,at.y);
        if(id==='yueqiu'){sketchFigure(g,'clear',0,-k*.12,k*.98,'#d8fff1');oval(g,0,-k*.08,k*.44,k*.13,null,'#dcfff2',2);}
        else{g.fillStyle='#daebff';YY.rr(g,-k*.28,-k*.56,k*.56,k*.2,4);g.fill();g.stroke();g.fillRect(-k*.23,-k*.36,k*.46,k*.14);g.fillRect(-k*.2,-k*.24,k*.05,k*.23);g.fillRect(k*.15,-k*.24,k*.05,k*.23);}
        g.restore();
      }
      g.globalAlpha/=pv.good?.69:.35;
    }
    const lift=(id==='jibei'?shape.height+.37:{yueliang:1.50,xingmen:.84,haomao:1.18,jiaoyan:1.62,yueqiu:1.20,huanzuo:.76}[id])||.61;
    const tx=at.x,ty=at.y-k*lift<top?Math.max(top,at.y+k*.62):at.y-k*lift,fs=clamp(k*.24,11,15);
    g.font=YY.canvasFont(fs, 'bold');g.textAlign='center';g.textBaseline='middle';
    const width=g.measureText(pv.label).width+14;
    YY.rr(g,tx-width/2,ty-fs*.71,width,fs*1.42,5);g.fillStyle='#15233ce6';g.fill();g.strokeStyle=col+'bb';g.lineWidth=1;g.stroke();
    g.fillStyle=col;g.fillText(pv.label,tx,ty+1);g.restore();
  }
  function moonLanding(g,m,o,project){
    const s=m.shuttle,c=s.ctl;
    if(c?.k!=='orbit'||c.escape||!o.meterFor?.includes(c.o))return;
    const {path,mark,good,label,velocity}=YY.moonForecast(m,m.players[c.o]);
    const start=project(s.x,s.y,s.z||0),lead=.68/(Math.hypot(velocity.vx,velocity.vy,velocity.vz)||1);
    const end=project(s.x+velocity.vx*lead,s.y+velocity.vy*lead,(s.z||0)+velocity.vz*lead);
    const at=project(mark.x,mark.y,mark.z),col=good?'#a5ffcf':'#ffab9c';
    g.save();g.lineJoin=g.lineCap='round';g.strokeStyle=col;g.lineWidth=2;g.globalAlpha*=.75;g.setLineDash([4,5]);
    g.beginPath();
    for(let i=0;i<path.length;i++){
      const a=path[i],q=project(a.x,a.y,a.z);
      if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);
    }
    g.stroke();g.setLineDash([]);g.globalAlpha/=.75;
    g.beginPath();g.moveTo(start.x,start.y);g.lineTo(end.x,end.y);
    const angle=Math.atan2(end.y-start.y,end.x-start.x);
    for(const d of [-.52,.52]){
      g.moveTo(end.x-8*Math.cos(angle+d),end.y-8*Math.sin(angle+d));g.lineTo(end.x,end.y);
    }
    g.stroke();
    oval(g,at.x,at.y,Math.max(5,at.k*.17),Math.max(3,at.k*.065),col+'40',col,1.5);
    g.font=YY.canvasFont(11, 'bold');g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(label).width+12,x=start.x,y=start.y+Math.max(19,start.k*.54);
    YY.rr(g,x-w/2,y-8,w,17,4);g.fillStyle='#102238ec';g.fill();g.fillStyle=col;g.fillText(label,x,y);g.restore();
  }
  // The public print uses a quick gesture figure to show the before/after action.
  function sketchFigure(g,action,x,y,k,color){
    g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';g.lineJoin='round';
    const stride=['advance','retreat','left','right'].includes(action),jump=['air','rise','fall'].includes(action);
    const lean=action==='retreat'?-.17:stride?.17:0,raised=jump||action==='smash'||action==='clear';
    g.strokeStyle=color;g.lineWidth=.065;
    const line=pts=>{g.beginPath();g.moveTo(...pts[0]);for(const q of pts.slice(1))g.lineTo(...q);g.stroke();};
    g.beginPath();g.arc(lean,-.94,.13,0,TAU);g.stroke();
    line([[lean,-.79],[0,-.47],[-.14,-.26],[stride?-.38:-.2,jump?-.23:0]]);
    line([[0,-.47],[stride?.28:.15,-.28],[jump?.29:.22,jump?-.34:0]]);
    line([[lean,-.73],[-.23,-.62],[-.33,raised?-.82:-.52]]);
    line([[lean,-.73],[.20,raised?-.91:-.58],[.34,raised?-1.08:-.64]]);
    line([[.34,raised?-1.08:-.64],[.49,raised?-1.25:-.84]]);
    g.beginPath();g.ellipse(.52,raised?-1.30:-.90,.09,.15,.55,0,TAU);g.stroke();g.restore();
  }
  const inkColors={nuoxiang:'#ff9b4c',gaifeng:'#48dbcc',jiebi:'#b19cff'};
  function sketchArt(g,e,project){
    const flash=e.k==='sketchFlash',p=project(e.x,flash?e.y:.06,e.z||0),k=p.k,color=inkColors[e.sid];
    const tip=project(e.x+e.dx,flash?e.toY:.08,(e.z||0)+e.dz);
    g.save();g.lineCap='round';g.lineJoin='round';
    if(flash){
      const u=unit(e.age/.95),fade=1-smooth((u-.48)/.52);
      g.globalAlpha*=fade;
      const bow=e.sid==='nuoxiang'?-.50:e.sid==='gaifeng'?-.68:-1.35;
      const mx=(p.x+tip.x)/2,my=Math.min(p.y,tip.y)+k*bow;
      const point=t=>({x:lerp(lerp(p.x,mx,t),lerp(mx,tip.x,t),t),y:lerp(lerp(p.y,my,t),lerp(my,tip.y,t),t)});
      const end=smooth(u/.34);
      g.beginPath();g.moveTo(p.x,p.y);
      for(let i=1;i<=16;i++){const q=point(end*i/16);g.lineTo(q.x,q.y);}
      g.strokeStyle=color;g.lineWidth=Math.max(3,k*.083);g.stroke();g.strokeStyle='#fff2ce';g.lineWidth=Math.max(1,k*.022);g.stroke();
      for(let i=0;i<7;i++){
        const a=TAU*i/7+.25,d=k*(.12+.57*end);
        oval(g,p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,k*.047,k*.026,color);
      }
      if(e.sid==='nuoxiang'){
        for(const t of [.22,.62,1]){const q=point(t*end);g.save();g.globalAlpha*=.28+t*.45;sketchFigure(g,e.action,q.x,q.y,k*.95,color);g.restore();}
      }else if(e.sid==='jiebi'){
        // Two leaves turn away from the centre to reveal the borrowed figure.
        const open=e.restore?1-end:end;
        g.translate(p.x,p.y-k*.8);
        for(const side of [-1,1]){
          g.save();g.scale(side,1);g.rotate(.16+.27*open);
          const offset=k*.54*open,width=k*(.47-.23*open);
          g.fillStyle='#fff3d9';g.strokeStyle='#806694';g.lineWidth=Math.max(1,k*.025);
          g.beginPath();g.moveTo(offset,-k*.62);g.quadraticCurveTo(offset+width*.52,-k*.75,offset+width,-k*.54);
          g.lineTo(offset+width,k*.43);g.quadraticCurveTo(offset+width*.4,k*.29,offset,k*.46);
          g.closePath();g.fill();g.stroke();
          for(let i=0;i<3;i++){g.beginPath();g.moveTo(offset+width*.15,k*(-.27+.16*i));g.lineTo(offset+width*.81,k*(-.23+.16*i));g.stroke();}
          g.restore();
        }
      }else if(e.sid==='gaifeng'){
        // The cancelled stroke is crossed out as the replacement sweeps through it.
        g.translate(p.x,p.y);g.scale(k,k);g.lineWidth=.05;g.strokeStyle='#e68188';
        g.beginPath();g.arc(0,-.1,.56,-2.65,-.4);g.stroke();
        g.beginPath();g.moveTo(-.43,-.73);g.lineTo(-.16,-.45);g.moveTo(-.16,-.73);g.lineTo(-.43,-.45);g.stroke();
        const start=-2,endAngle=start+end*2.1,tilt=e.after==='smash'?.85:e.after==='clear'?-.95:.23;
        g.rotate(tilt);g.strokeStyle=color;g.lineWidth=.095;g.beginPath();g.arc(0,0,.75,start,endAngle);g.stroke();
        g.translate(.75*Math.cos(endAngle),.75*Math.sin(endAngle));g.rotate(endAngle+Math.PI/2);
        g.fillStyle='#f3fff5';g.beginPath();g.moveTo(.18,0);g.lineTo(-.09,-.11);g.lineTo(-.09,.11);g.closePath();g.fill();
      }
    }
    g.restore();
  }
  function sketchLabels(g,m,project){
    for(const e of m.ents||[]){
      if(e.k!=='sketchFlash')continue;
      const flash=e.k==='sketchFlash',p=project(e.x,flash?e.y:.06,e.z||0),color=inkColors[e.sid];
      const label=e.sid==='gaifeng'?YY.sketchNames[e.before]+' → '+YY.sketchNames[e.after]:e.sid==='nuoxiang'?(e.dragged?'挪像移位':'挪回原位'):e.restore?'恢复原形':'借笔 · '+YY.charName(e.identity);
      g.save();g.globalAlpha*=unit(e.t/(flash?.38:.5));g.font=YY.canvasFont(12, 'bold');g.textAlign='left';
      const x=p.x+p.k*.55,y=p.y-p.k*.75;
      g.fillStyle='#203140';g.fillRect(x,y-13,g.measureText(label).width+10,18);
      g.fillStyle=color;g.fillText(label,x+5,y);g.restore();
    }
  }
  function sketchHands(g,book,hand,a,free){
    if(a?.draw==null||a.e<.02)return;
    const k=book.k,side=Math.sign(hand.x-book.x)||1,x=book.x+k*.10*side,y=book.y-k*.10;
    const angle=-side*.23+(1-a.e)*.22;
    g.save();g.globalAlpha*=a.e;g.translate(x,y);g.rotate(angle);g.lineJoin='round';g.lineCap='round';
    const w=k*.46,h=k*.28;
    YY.rr(g,-w/2-1,-h/2+2,w+2,h+1,Math.max(1,k*.025));g.fillStyle='#4b465d';g.fill();
    YY.rr(g,-w/2,-h/2,w,h,Math.max(1,k*.026));g.fillStyle='#ffefc8';g.fill();g.strokeStyle='#8a6352';g.lineWidth=1;g.stroke();
    const point=u=>[w*.31*Math.sin(u*Math.PI*5),h*(-.33+.63*u)];
    if(free&&a.draw>0){
      g.beginPath();g.moveTo(...point(0));
      for(let i=1;i<=18;i++)g.lineTo(...point(a.draw*i/18));
      g.strokeStyle='#89554e';g.lineWidth=Math.max(1,k*.023);g.stroke();
    }
    g.restore();
    if(!free)return;
    const touch=unit((a.age-.07)/.08)*(1-unit((a.age-.45)/.09)),[px,py]=point(a.draw);
    const tipX=x+px*Math.cos(angle)-py*Math.sin(angle),tipY=y+px*Math.sin(angle)+py*Math.cos(angle);
    const tx=lerp(hand.x-k*.13,tipX,touch),ty=lerp(hand.y+k*.14,tipY,touch);
    g.save();g.globalAlpha*=a.e;g.lineCap='round';
    stem(g,hand.x+(hand.x-tx)*.55,hand.y+(hand.y-ty)*.55,hand.x,hand.y,tx,ty,'#72433a',Math.max(2,k*.053));
    stem(g,hand.x,hand.y,tx,ty,tx,ty,'#f5bc65',Math.max(1,k*.024));
    g.globalAlpha*=touch;g.fillStyle='#ffe68b';star(g,tx,ty,k*.061,4,.30);g.fill();g.restore();
  }
  function sketchOwner(m,o){
    if(((o.noHud||o.sharedCourt)&&!o.sketchReplay)||o.meterFor?.length!==1)return null;
    const p=m.players[o.meterFor[0]];
    return p?.passive==='suxieben'?p:null;
  }
  function sketchStill(R,m,o,view){
    const p=sketchOwner(m,o),photo=p&&YY.sketchPhoto(m,p);
    if(!photo){R.sketchFrame=null;return;}
    if(R.sketchFrame?.at===photo.stillTime&&R.sketchFrame.owner===p.idx)return;
    const idx=1-p.idx,raw=photo.ball,base=m.players[idx];
    const actor={idx,side:-photo.dir,dir:photo.dir,x:photo.x,y:photo.y,z:photo.z,vx:photo.vx,vy:photo.vy,vz:photo.vz,
      onGround:!photo.air,runPhase:photo.phase,stamina:100,swing:photo.pose,motion:photo.motion,gear:photo.gear,
      cnt:photo.identity?{borrow:{identity:photo.identity}}:{},buff:{}};
    const castPlayers=m.players.map(v=>v===base?actor:v),look=R.lookOf({players:castPlayers,looks:m.looks},idx);
    const scene=Object.assign(Object.create(m),{ents:[],
      shuttle:{x:actor.x+actor.dir,y:actor.y+1.6,z:actor.z,live:!!raw,...raw}});
    // Keep the venue and camera in the captured frame. Rebuild the moving
    // subjects at the authoritative timestamp, which also works after reconnect.
    const project=view?(x,y,z)=>view.project(x,y,z):(x,y)=>({...R.screenPoint(x,y),k:R.sc*R.cam.z});
    const root=project(actor.x,actor.y,actor.z);
    const image=R.sketchFrame?.image||YY.platform.createCanvas();
    const width=200,height=120,sourceH=root.k*2.85,sourceW=sourceH*width/height;
    const facing=Math.sign(project(actor.x+actor.dir*.45,actor.y,actor.z).x-root.x)||1;
    const left=root.x+facing*root.k*.23-sourceW/2,top=root.y-sourceH*.79,dpr=R.dpr;
    image.width=width;image.height=height;
    const c=image.getContext('2d');
    c.fillStyle='#29394b';c.fillRect(0,0,width,height);
    c.drawImage(R.cv,left*dpr,top*dpr,sourceW*dpr,sourceH*dpr,0,0,width,height);
    c.scale(width/sourceW,height/sourceH);c.translate(-left,-top);
    if(!view){
      const cam=R.cam;
      c.save();c.translate(cam.px*(1-cam.z)+R.shx,cam.py*(1-cam.z)+R.shy);c.scale(cam.z,cam.z);
      R.drawNet(c);c.restore();
    }
    if(raw){
      const q=project(raw.x,raw.y,raw.z),tail=project(raw.x-raw.vx*.03,raw.y-raw.vy*.03,raw.z-raw.vz*.03);
      c.save();c.translate(q.x,q.y);c.rotate(Math.atan2(q.y-tail.y,q.x-tail.x));c.scale(q.k,q.k);
      c.beginPath();c.moveTo(.01,0);c.lineTo(-.22,-.09);c.lineTo(-.22,.09);c.closePath();c.fillStyle='#ecf5ff';c.fill();
      oval(c,0,0,.052,.052,'#fff9d7','#30465a',.02);c.restore();
    }
    if(view){
      const still=Object.assign(Object.create(view),{time:photo.stillTime,teacherViewer:null,racketTrails:[[],[]]});
      still.r=Object.assign(Object.create(R),{time:photo.stillTime,characterCasts:[],quality:1,lookOf:()=>look});
      still.net(c,scene);still.player(c,actor,scene);
    }else{
      c.save();c.translate(root.x,root.y);c.scale(root.k*facing,-root.k);
      YY.drawCharacter(c,actor,look,{time:photo.stillTime,mood:'play',f:facing,quality:1});c.restore();
    }
    R.sketchFrame={image,at:photo.stillTime,owner:p.idx};
  }
  function sketchReady(g,id,x,y,r){
    g.save();g.shadowColor='#ffce4e';g.shadowBlur=10;
    oval(g,x,y,r,r,'#5c431f','#ffe263',2.4);g.shadowBlur=0;
    YY.SkillIcons.draw(g,id,x,y,r*1.6,'#fff18d');g.restore();
  }
  // The caller reserves this slot inside the scoreboard, away from the flight path.
  function sketchPage(R,g,m,o,x,y,w,h){
    const p=sketchOwner(m,o),photo=p&&YY.sketchPhoto(m,p);
    if(!p||!photo&&R.touch)return 0;
    const width=Math.min(128,w),thumb=Math.min(h*1.65,width*.48);
    const imageH=thumb*.6,top=y+(h-imageH)/2,tx=x+thumb+5,room=width-thumb-5;
    g.save();g.textAlign='left';g.textBaseline='middle';
    if(photo){
      YY.rr(g,x,top,thumb,imageH,3);g.fillStyle='#38444a';g.fill();
      g.save();g.clip();if(R.sketchFrame?.owner===p.idx&&R.sketchFrame.at===photo.stillTime)
        g.drawImage(R.sketchFrame.image,x,top,thumb,imageH);
      g.restore();
      g.strokeStyle='#d7c095';g.lineWidth=1;g.stroke();
      const left=YY.sketchRemaining(m,photo);
      g.fillStyle='#f3cd7d';g.fillRect(x+1,top+imageH-2,(thumb-2)*unit(left/YY.sketchRules.life),2);
      g.font=YY.canvasFont(10, 'bold');g.fillStyle='#f2d69e';
      g.fillText('写真 '+Math.ceil(left)+'秒',tx,y+h*.28,room);
      const caption=photo.rewrite&&photo.until>m.time?'预写·'+YY.sketchNames[photo.rewrite]:
        YY.sketchNames[photo.heading]+(photo.stroke?'·'+YY.sketchNames[photo.stroke]:'');
      g.font=YY.canvasFont(10);g.fillStyle='#f9f1dd';g.fillText(caption,tx,y+h*.74,room);
    }else{
      g.font=YY.canvasFont(11, 'bold');g.fillStyle='#e1c899';g.fillText('U 写生',x+2,y+h*.27,width-2);
    }
    if(!R.touch&&m.courtMode!=='3d'){
      // Keep both keyboard readiness cues even while the reference is tucked away.
      for(const [i,id] of (p.kit?.act||[]).entries()){
        const ready=YY.skillState(m,p,id)?.canAct;
        g.font=YY.canvasFont(10, 'bold');g.fillStyle=ready?'#ffdf77':'#bccacf';
        const key=i?'O':'I';
        if(photo){
          g.fillStyle=ready?'#ffdf77':'#172833';g.fillRect(x+i*12,top,11,11);
          g.fillStyle=ready?'#30271d':'#cfdbdc';g.fillText(key,x+i*12+2,top+5.5);
        }else g.fillText(key+' '+YY.SKILLS[id].short,x+i*width/2,y+h*.75,width/2-3);
      }
    }
    g.restore();return width+5;
  }
  function sketchShadow(g,m,o,project,spatial){
    const p=sketchOwner(m,o),photo=p&&YY.sketchPhoto(m,p);
    if(!photo||!p.kit?.act?.includes('jiebi')||p.cnt.borrow)return;
    const at=YY.sketchTarget(photo),c=project(at.x,.035,at.z),radius=YY.sketchRules.radius;
    g.save();g.strokeStyle='#ceb4ff';g.fillStyle='#ae91ec24';g.lineWidth=2;g.setLineDash([5,4]);g.beginPath();
    for(let i=0;i<=32;i++){
      const b=TAU*i/32,q=project(at.x+radius*Math.cos(b),.035,at.z+radius*Math.sin(b)),y=q.y+(spatial?0:c.k*.17*Math.sin(b));
      if(i)g.lineTo(q.x,y);else g.moveTo(q.x,y);
    }g.closePath();g.fill();g.stroke();g.setLineDash([]);
    g.font=YY.canvasFont(11, 'bold');g.fillStyle='#ebd8ff';g.textAlign='center';g.fillText('借笔影点',c.x,c.y-6);g.restore();
  }
  function paperArt(g,e,x,y,k,facing=1,project){
    // Map the authoritative contact and outgoing velocity into the puppet's drawing plane.
    const local=(wx,wy,wz)=>{
      if(project){const q=project(wx,wy,wz);return [(q.x-x)/(k*facing),(q.y-y)/k];}
      return [(wx-e.x)*(e.dir||1),e.y-wy];
    };
    const teal='#438d82',light='#abe4cc',ink='#49392d',gold='#efbc6b',red='#bf5044',ivory='#fff0c9';
    g.save();g.translate(x,y);g.scale(k*facing,k);g.lineJoin='round';g.lineCap='round';
    function fold(points,face,edge=ink){
      g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();
      g.fillStyle=face;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=.023;g.stroke();}
    }
    function bar(ax,ay,bx,by,color,width){g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(ax,ay);g.lineTo(bx,by);g.stroke();}
    const age=e.age||0;
    if(e.k==='paperCart'){
      const turn=(e.travel||0)*5.6;
      for(const wx of [-.35,.35]){
        oval(g,wx,-.14,.14,.14,ink,gold,.035);
        for(let i=0;i<3;i++){const a=turn+i*Math.PI/3;bar(wx-.104*Math.cos(a),-.14-.104*Math.sin(a),wx+.104*Math.cos(a),-.14+.104*Math.sin(a),gold,.023);}
        oval(g,wx,-.14,.034,.034,ivory);
      }
      if(e.loadAt!=null)g.translate(0,.07*Math.sin(Math.PI*unit((age-e.loadAt)/.27)));
      if(e.air)g.rotate(-.12*clamp((e.vy||0)/4,-1,1));
      fold([[-.57,-.48],[.56,-.48],[.40,-.21],[-.41,-.21]],teal);
      fold([[-.56,-.48],[-.31,-.59],[.57,-.54],[.56,-.48]],ivory);
      fold([[-.5,-.46],[-.02,-.24],[.49,-.46]],light);
      fold([[.34,-.45],[.58,e.n===0?-.45:-.67],[.55,-.42]],e.n===0?teal:gold);
      bar(-.42,-.23,.39,-.23,gold,.032);
      for(let i=0;i<2;i++)oval(g,-.1+i*.2,-.35,.055,.055,i<(e.n??2)?gold:ink,ivory,.013);
    }else if(e.k==='paperStage'){
      fold([[-.36,-.02],[0,-.29],[.35,-.02]],teal);oval(g,0,-.19,.08,.08,gold,ink);
      for(let i=0;i<2;i++)oval(g,-.16+i*.32,-.09,.047,.047,i<(e.n??2)?gold:ink);
      g.translate(0,-.22);
      g.rotate(e.flipAt==null?-.14:-.14-1.05*Math.sin(Math.PI*unit((age-e.flipAt)/.36)));
      fold([[-.85,-.09],[.75,-.09],[.85,-.17],[-.70,-.17]],ivory);
      fold([[-.85,-.09],[.75,-.09],[.7,.035],[-.8,.035]],red);
      for(let i=-2;i<=2;i++)bar(i*.25,-.14,i*.25-.035,-.088,gold,.023);
    }else if(e.k==='paperPuppet'){
      const t=since(e,'strikeAt'),load=e.poise||0,contact=e.strike;
      const swing=t<.46,follow=swing?Math.sin(Math.PI*unit(t/.42)):0;
      const landing=impulse(since(e,'landAt'),.22),breath=.012*Math.sin(age*4);
      const dismount=impulse(since(e,'offAt'),.38),mount=e.rider?impulse(since(e,'boardAt'),.21):0;
      const hit=contact?local(contact.x,contact.y,contact.z):[.56,-1.40];
      const out=contact?local(contact.x+contact.dx,contact.y+contact.dy,contact.z+contact.dz):[.92,-1.72];
      const bearing=Math.atan2(out[1]-hit[1],out[0]-hit[0]);
      const smash=contact?.type==='smash',soft=contact?.type==='drop'||contact?.type==='net';
      const reach=soft?.37:smash?.74:.60;
      const ready=[.40-.12*dismount,-1.28+breath-.14*mount],wind=[-.11,e.aimY>e.y+1.85?-1.68:-.83];
      const mix=(a,b,u)=>[lerp(a[0],b[0],u),lerp(a[1],b[1],u)];
      const tipAt=time=>{
        if(time<0||time>=.46){
          const aim=e.aimX!=null?local(e.aimX,e.aimY,e.aimZ):ready;
          return mix(mix(ready,wind,smooth(load/.58)),aim,smooth((load-.58)/.42));
        }
        const drive=smooth(time/(soft?.12:.16));
        const tip=[hit[0]+Math.cos(bearing)*reach*drive,hit[1]+Math.sin(bearing)*reach*drive-.12*Math.sin(Math.PI*drive)];
        return mix(tip,ready,smooth((time-.15)/.31));
      };
      const tip=tipAt(t);
      const stride=.085*load+(soft?.06:.13)*follow,crouch=.065*load+.075*landing+.05*mount;
      const lean=-.12*load+(smash?.24:.16)*follow-.24*dismount,bodyX=.10*follow;
      const shoulder=[bodyX+.15*Math.cos(lean)+.81*Math.sin(lean),crouch+breath+.15*Math.sin(lean)-.81*Math.cos(lean)];
      const angle=Math.atan2(tip[1]-shoulder[1],tip[0]-shoulder[0]),dx=Math.cos(angle),dy=Math.sin(angle);
      const armLength=clamp(Math.hypot(tip[0]-shoulder[0],tip[1]-shoulder[1])*.46,.14,.50);
      const hand=[shoulder[0]+dx*armLength,shoulder[1]+dy*armLength];
      const bend=Math.sqrt(Math.max(.002,.26**2-(armLength/2)**2));
      const elbow=[(shoulder[0]+hand[0])*.5+dy*bend,(shoulder[1]+hand[1])*.5-dx*bend];
      if(e.n===0)g.globalAlpha*=smooth((.46-t)/.13);
      for(const side of [-1,1]){
        const foot=side*(.20+stride),lift=e.air?(.09+.10*dismount)*(1-side*.4):side<0?.07*follow+.06*mount:0;
        const knee=side*(.15+stride)+.08*landing;
        bar(bodyX+side*.075,-.45+crouch,knee,-.22-lift,ivory,.09);
        bar(knee,-.22-lift,foot,-.04-lift,teal,.07);bar(foot-.035,-.035-lift,foot+.085,-.035-lift,ink,.065);
      }
      g.save();g.translate(bodyX,crouch+breath);g.rotate(lean);
      fold([[-.22,-.81],[-.10,-.98],[.12,-.96],[.25,-.8],[.15,-.60],[.23,-.39],[-.23,-.44],[-.13,-.64]],red);
      fold([[-.15,-.89],[.11,-.71],[.18,-.8],[.02,-.94]],ivory);
      fold([[-.18,-.96],[-.34,-.87],[-.21,-.77],[-.07,-.88]],gold);
      fold([[-.08,-.59],[.12,-.55],[.09,-.40]],ivory);
      bar(-.17,-.63,.17,-.63,gold,.05);
      const balance=-.34-.13*follow;
      bar(-.12,-.80,balance,-.66-.09*load,ivory,.09);bar(balance,-.66-.09*load,balance-.11,-.83-.11*follow,teal,.065);
      oval(g,.005,-1.05,.125,.14,ivory,ink);bar(.01,-1.09,.105,-1.11,ink,.026);
      fold([[-.17,-1.14],[-.12,-1.30],[-.01,-1.25],[.07,-1.32],[.18,-1.17]],teal);
      bar(.07,-1.036,.107,-1.051,red,.027);bar(-.08,-1.094,-.035,-1.073,ink,.03);
      stem(g,-.025,-1.22,-.18,-1.58,-.27,-1.47+.055*Math.sin(age*9+.65),ivory,.022);
      for(let i=0;i<2;i++)oval(g,-.12+i*.19,-1.30,.06,.06,i<(e.n??2)?gold:ink,ivory,.013);
      stem(g,-.08,-1.23,-.30,-1.66,-.47,-1.36+.08*Math.sin(age*9),gold,.03);
      if(e.boosted||e.rider){
        const length=e.boosted?.62:.42;
        stem(g,-.16,-.87,-length,-.81,-length-.17,-.92+.06*Math.sin(age*10),e.boosted?gold:light,.055);
      }
      g.restore();
      if(swing&&t<.24){
        g.strokeStyle=smash?'#ffc478b8':soft?'#a9e0cfa6':'#fff0b3ac';g.lineWidth=soft?.033:.054;g.beginPath();
        for(let i=0;i<=6;i++){const q=tipAt(Math.max(0,t-.09+i*.015));if(i)g.lineTo(...q);else g.moveTo(...q);}g.stroke();
      }
      bar(...shoulder,...elbow,red,.115);oval(g,...elbow,.055,.055,gold,ink,.013);
      bar(...elbow,...hand,ivory,.078);bar(...hand,...tip,gold,.038);
      oval(g,...hand,.056,.052,ivory,ink,.015);
      g.save();g.translate(...tip);g.rotate(angle);oval(g,0,0,.156,.098,'#b8d6b454',gold,.032);
      for(let i=-1;i<=1;i++)bar(i*.055,-.074,i*.055,.074,ivory,.012);
      bar(-.13,0,.13,0,ivory,.013);g.restore();
    }else if(e.kind==='contact'&&e.strike){
      const q=e.strike,out=local(q.x+q.dx,q.y+q.dy,q.z+q.dz),u=unit(age/.34);
      g.rotate(Math.atan2(out[1],out[0]));g.globalAlpha*=1-smooth(u);
      const color=q.type==='smash'?gold:q.type==='drop'||q.type==='net'?light:ivory;
      oval(g,0,0,.06+.24*u,.045+.14*u,null,color,.03*(1-u));
      for(const i of [-1,0,1]){
        const span=i===0?.54:.29;bar(.06+u*.31,i*.045,(.18+u)*span+.14,i*(.10+u*.14),color,.032*(1-u));
      }
    }else{
      const u=unit(age/.42),heavy=e.kind==='break'||e.kind==='aerial',n=heavy?9:6;
      g.globalAlpha*=1-u;
      if(e.kind==='aerial'||e.kind==='relay'){
        const col=e.kind==='aerial'?gold:light;
        for(const off of [-.12,.12])bar(-.64-u*.3,off-.1,.42+u*.65,off+.09,col,.045*(1-u));
      }
      for(let i=0;i<n;i++){
        const a=i*TAU/n-.5,r=(.12+u*.65)*(heavy?1.4:1);
        g.save();g.translate(r*Math.cos(a),r*Math.sin(a)-.24*u);g.rotate(a+u*2);
        fold([[-.07,0],[.08,-.035],[.03,.055]],i%2?ivory:e.kind==='bow'?gold:light,null);g.restore();
      }
    }
    g.restore();
  }
  const windPalette=['#ff9872','#ffe3ac','#b7fff0'];
  function windStroke(g,color,width,points){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(...points[0]);
    for(let i=1;i<points.length;i+=3)g.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
    g.stroke();
  }
  // The two vanes double as charge marks. A spent one loses its colour.
  function windField(g,q,angle,e,time){
    const left=Math.max(0,YY.lingfengWind.charges-e.used);
    g.save();g.translate(q.x,q.y);g.rotate(angle);g.scale(q.k,q.k);
    g.globalAlpha*=clamp(e.t/.35,0,1);g.lineCap='round';g.lineJoin='round';
    for(const sign of [-1,1]){
      const active=left>=(sign<0?1:2);
      g.strokeStyle=active?'#693d47':'#485655';g.lineWidth=.092;g.beginPath();
      g.moveTo(-.40,sign*.62);g.quadraticCurveTo(-.25,sign*.86,.14,sign*.75);g.lineTo(-.02,sign*.64);g.closePath();
      g.stroke();g.fillStyle=active?(sign<0?windPalette[0]:windPalette[2]):'#829994';g.fill();
    }
    for(let i=0;i<3;i++){
      const u=(time*1.28+i/3)%1,x=-.52+u*.95,y=(i-1)*.29;
      g.save();g.globalAlpha*=Math.sin(Math.PI*u)*(left?.93:.40);
      const pts=[[x-.37,y+.09],[x-.17,y+.12],[x+.08,y-.06],[x+.30,y]];
      windStroke(g,'#344c56',.08,pts);windStroke(g,windPalette[i],.042,pts);
      g.beginPath();g.moveTo(x+.14,y-.095);g.lineTo(x+.32,y);g.lineTo(x+.14,y+.075);g.stroke();g.restore();
    }
    g.restore();
  }
  function windFoot(g,q,dir,ready,time){
    g.save();g.translate(q.x,q.y);g.scale(q.k*dir,q.k);
    g.globalAlpha*=ready?.84+.14*Math.sin(time*5):.56;
    for(const side of [-1,1]){
      g.save();g.translate(.14*side,.041*side);g.rotate(side*.22-.10);
      g.fillStyle='#5c3e45';g.strokeStyle=windPalette[1];g.lineWidth=.021;
      g.beginPath();g.ellipse(0,0,.135,.054,0,0,TAU);g.fill();g.stroke();
      g.fillStyle=windPalette[0];g.fillRect(-.11,-.024,.04,.048);
      for(const x of [0,.054]){g.strokeStyle='#ffe7bf';g.beginPath();g.moveTo(x-.023,-.026);g.lineTo(x+.015,0);g.lineTo(x-.023,.028);g.stroke();}
      g.restore();
    }
    g.restore();
  }
  function windCast(g,e,p,project){
    const start=project(e.x,e.y+.09,e.z||0),end=project(e.toX??p.x,e.big?.27:e.y+.09,e.toZ??p.z??0);
    const unit=start.k,u=clamp(e.age/(e.T||(e.big?.75:.65)),0,1);
    g.save();g.lineCap='round';g.globalAlpha*=Math.sin(Math.PI*Math.sqrt(u));
    if(e.big){
      const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
      g.translate(end.x,end.y);g.rotate(Math.atan2(dy,dx));g.scale(unit,unit);
      const trail=Math.min(2.1,length/unit);
      for(const [i,offset] of [-.14,0,.12].entries()){
        const y=offset*(1+.6*u),span=trail*(1-i*.13);
        windStroke(g,windPalette[i],.042-i*.005,[[-span,y],[-span*.62,y-.22],[-span*.34,y+.07],[-.07,y]]);
      }
    }else{
      g.translate(start.x,start.y);g.scale(unit,unit);
      for(let i=0;i<3;i++){
        const radius=.18+u*.69+i*.085;
        g.strokeStyle=windPalette[i];g.lineWidth=.054-i*.008;g.beginPath();
        g.ellipse(0,-i*.075-u*.10,radius,.08+u*.12,-.12,i*2+u*2,i*2+u*2+4.8);g.stroke();
      }
    }
    g.restore();
  }
  function windWake(g,x,y,k,angle,time){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k);g.lineCap='round';
    for(const sign of [-1,1]){
      const flick=Math.sin(time*17)*.038;
      windStroke(g,sign<0?windPalette[0]:windPalette[2],.045,
        [[-.88,sign*(.12+flick)],[-.56,sign*.28],[-.28,-sign*.045],[-.09,0]]);
    }
    g.restore();
  }
  function windImpact(g,q,e){
    const u=clamp(e.age/(e.T||.5),0,1);
    g.save();g.translate(q.x,q.y);g.scale(q.k,q.k);g.globalAlpha*=1-u;g.lineCap='round';
    for(let i=0;i<5;i++){
      const a=i*TAU/5+.26;g.save();g.rotate(a);g.strokeStyle=windPalette[i%3];g.lineWidth=.047*(1-.65*u);
      g.beginPath();g.moveTo(.08+.25*u,0);g.quadraticCurveTo(.20+.32*u,-.06,.24+.43*u,-.11);g.stroke();g.restore();
    }
    g.restore();
  }
  const FX = {
    windField,windCast,windWake,windImpact,windFoot,
    gravityBall(ctx,x,y,k,t,flip){
      const r=k*(flip?.28:.24);
      ctx.save();ctx.globalCompositeOperation='lighter';
      const glow=ctx.createRadialGradient(x,y,0,x,y,r*1.8);
      glow.addColorStop(0,flip?'rgba(255,226,140,0.8)':'rgba(170,150,255,0.7)');
      glow.addColorStop(1,flip?'rgba(255,170,90,0)':'rgba(120,90,255,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*1.8,0,TAU);ctx.fill();
      ctx.fillStyle=flip?'#fff3c4':'#e4dcff';
      for(let i=0;i<3;i++){
        const a=t*(flip?-10:8)+i*TAU/3;
        star(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r*.6,k*.045,4,.45);ctx.fill();
      }
      if(flip){
        const top=y-r*2.1-Math.sin(t*9)*k*.04;
        ctx.strokeStyle='#ffe9a8';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x-k*.07,top+k*.06);ctx.lineTo(x,top);ctx.lineTo(x+k*.07,top+k*.06);ctx.stroke();
      }
      ctx.restore();
    },
    gateTimers(R,ctx,m,project){
      if(!m.ents?.length)return;
      const gates=m.ents.filter(e=>e.k==='gate'&&e.t>0);
      if(!gates.length)return;
      const serving=YY.serveFlight(m),title=serving?'发球穿门':gates.length===1?'星门吞吐':'双门相通';
      const total=YY.SKILLS.xingmen.dur,board=R.scoreboardLayout(!!project);
      const fontSize=clamp(Math.round(R.H*.029),11,15),height=fontSize+10;
      ctx.save();ctx.font=YY.canvasFont(fontSize, 'bold');ctx.textAlign='center';ctx.textBaseline='middle';
      const width=Math.ceil(ctx.measureText(title+' · 余3.0秒').width)+14;
      const points=gates.map(e=>project?project(e.x,e.y,e.z||0):R.screenPoint(e.x,e.y));
      const gap=p=>(p.k??R.sc*R.cam.z)*.82+3;
      // A far gate can project immediately above the near gate in the depth view.
      const [a,b]=points,beside=b&&Math.abs(a.x-b.x)<width+gap(a)&&Math.abs(a.y-b.y)<gap(a)+gap(b)+height;
      const leftIndex=b&&b.x<a.x?1:0;
      let previous;
      for(const [i,gate] of gates.entries()){
        const p=points[i],radius=gap(p);
        const side=beside?(i===leftIndex?-1:1):0;
        const x=clamp(p.x+side*(radius+width/2+3),width/2+3,R.W-width/2-3);
        const top=x+width/2>board.x&&x-width/2<board.x+board.w?board.y+board.h+3:3;
        let y=beside?p.y-height/2:p.y-radius-height;
        if(!beside&&y<top)y=p.y+radius;
        y=clamp(y,top,R.H-height-3);
        if(previous&&Math.abs(x-previous.x)<width+2&&Math.abs(y-previous.y)<height+2){
          const below=previous.y+height+3;
          y=below+height<=R.H-3?below:previous.y-height-3;
        }
        previous={x,y};
        const left=x-width/2,remaining=clamp(gate.t,0,total);
        const urgent=remaining<=3,color=serving?'#b3a9c1':urgent?'#ffd188':'#e2d3ff';
        const seconds=urgent?(Math.max(1,Math.ceil(remaining*10))/10).toFixed(1):Math.ceil(remaining);
        if(beside){
          ctx.beginPath();ctx.moveTo(p.x+side*radius*.8,p.y);
          ctx.lineTo(x-side*width/2,clamp(p.y,y+3,y+height-3));
          ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
        }
        ctx.fillStyle='#211c32ed';YY.rr(ctx,left,y,width,height,5);ctx.fill();
        ctx.fillStyle=color;ctx.fillText(title+' · 余'+seconds+'秒',x,y+fontSize*.5+3);
        ctx.fillStyle='#635972';ctx.fillRect(left+6,y+height-5,width-12,2);
        ctx.fillStyle=color;ctx.fillRect(left+6,y+height-5,(width-12)*remaining/total,2);
      }
      ctx.restore();
    },
    gateTransit(ctx,a,b,remaining){
      const u=clamp((YY.starGate.transitTime-remaining)/YY.starGate.transitTime,0,1);
      const d=Math.hypot(b.x-a.x,b.y-a.y);if(d<8)return;
      const mx=(a.x+b.x)/2,my=(a.y+b.y)/2-Math.min(38,d*.20);
      const point=t=>[lerp(lerp(a.x,mx,t),lerp(mx,b.x,t),t),lerp(lerp(a.y,my,t),lerp(my,b.y,t),t)];
      ctx.save();ctx.lineCap='round';ctx.strokeStyle='#bcb0ff90';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.stroke();
      for(let i=0;i<5;i++){const t=clamp(u*1.3-i*.06,0,1),[x,y]=point(t);ctx.fillStyle=i?'#baafff':'#fff2b7';
        star(ctx,x,y,i?3.8-i*.4:6,4,.31);ctx.fill();}
      ctx.restore();
    },
    gateBurst(ctx,x,y,k,e,dir){
      const u=unit(e.age/.42);ctx.save();ctx.translate(x,y);ctx.rotate(dir);ctx.globalAlpha*=1-u;
      ctx.strokeStyle='#ddbaff';ctx.lineWidth=Math.max(2,k*.055);ctx.beginPath();ctx.ellipse(0,0,k*(.3+.65*u),k*(.32+.72*u),0,0,TAU);ctx.stroke();
      for(let i=-2;i<=2;i++){
        const a=i*.35,d=k*(.25+.90*u);ctx.fillStyle=i%2?'#a9ebff':'#fff1ad';
        star(ctx,Math.cos(a)*d,Math.sin(a)*d,k*.075,4,.32);ctx.fill();
      }ctx.restore();
    },
    gateExitCue(ctx,x,y,scale,remaining){
      const u=clamp(1-remaining/YY.starGate.transitTime,0,1),r=scale*(YY.starGate.radius+.08);
      ctx.save();ctx.translate(x,y);ctx.lineWidth=Math.max(2,scale*.05);
      ctx.strokeStyle='rgba(223,209,255,.42)';
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
      for(let i=0;i<4;i++){const a=i*TAU/4+u*1.8,d=r*(1.4-.48*u);ctx.fillStyle=i%2?'#bcefff':'#fff1cb';star(ctx,Math.cos(a)*d,Math.sin(a)*d,scale*.085,4,.30);ctx.fill();}
      ctx.strokeStyle='#ffedba';ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,-Math.PI/2+u*TAU);ctx.stroke();
      ctx.restore();
    },
    impact(g,e,x,y,k){
      const ink=e.k==='cinnabarMark',u=unit(e.age/(ink?1.15:.36)),r=k*(.12+.64*smooth(u));
      g.save();g.translate(x,y);g.scale(1,ink?.30:1);g.globalAlpha*=1-u*u;g.lineCap='round';
      oval(g,0,0,r,r,null,ink?'#eb6477':'#85ffe0',Math.max(1.5,k*.042*(1-u)));
      for(let i=0;i<7;i++){
        const a=i*TAU/7+.4,dx=Math.cos(a),dy=Math.sin(a);
        stem(g,dx*r*.65,dy*r*.65,dx*r,dy*r,dx*(r+k*.15),dy*(r+k*.15),i%2?'#fff1c8':ink?'#df405f':'#53d6bd',Math.max(1,k*.06*(1-u)));
      }
      if(ink){g.rotate(-.25);stem(g,-r,0,-r*.1,-r*.6,r,0,'#ff8793',k*.08);}
      g.restore();
    },
    sketchArt,sketchPage,sketchShadow,sketchLabels,miniGuard,miniWake,plantArt,plantWorld,vineFootprint,rootGauge,bitingTarget,jawStatus,botanicalEntities,paperArt,
    spinRacket,positionGhost,moonLanding,moonArt,moonBurst,gateArt,sketchStill,sketchHands,sketchReady,
    pitcherCork(g,x,y,k,timeLeft){
      const age=YY.pitcherMotion.hold-timeLeft,scale=1-smooth((age-.12)/.095);
      if(scale<=0)return;
      g.save();g.translate(x,y);g.scale(k*scale,k*scale);g.rotate(.65*(1-smooth(age/.19)));
      g.beginPath();g.moveTo(-.052,0);g.lineTo(-.115,-.205);g.quadraticCurveTo(0,-.255,.115,-.205);g.lineTo(.052,0);
      g.fillStyle='#fff7d9';g.fill();stem(g,-.078,-.20,-.05,-.10,-.02,-.035,'#98aeaa',.014);
      oval(g,0,.016,.06,.065,'#ffe2a3','#8a765a',.012);g.restore();
    },
    /** 光学切割晶棱（小红反射板 / 晶核）：多面折射质感 + 顶部镜面高光 + 充能晶钻 */
    prism(ctx,X,Y,k,r,e,t,hot,label,charges,capacity,fontFace) {
      ctx.save(); ctx.translate(X, Y);
      const warm = e.warm ?? .45, ready = e.age >= warm;
      ctx.globalAlpha *= ready ? 1 : .35 + .55 * clamp(e.age / (warm || .45), 0, 1);
      // 外层色散辉光（击中时燃起暖金-虹青折光）
      ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(0, 0, r * .15, 0, 0, r * (2.2 + hot * 1.1));
      gl.addColorStop(0, `rgba(255,232,188,${.42 + hot * .48})`);
      gl.addColorStop(.45, `rgba(255,152,92,${.24 + hot * .34})`);
      gl.addColorStop(1, 'rgba(112,220,210,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r * (2.2 + hot * 1.1), 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      const rot = t * .65 + (e.id || 0);
      ctx.rotate(rot);
      const pts = [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * TAU / 6) * r, Math.sin(i * TAU / 6) * r * .82]);
      const inner = pts.map(([px, py]) => [px * .52, py * .52]);
      // 晶体主体立体切面渐变
      const fg = ctx.createLinearGradient(-r, -r, r, r);
      fg.addColorStop(0, 'rgba(255,250,240,.94)');
      fg.addColorStop(.38, 'rgba(255,196,126,.82)');
      fg.addColorStop(.72, 'rgba(255,134,88,.78)');
      fg.addColorStop(1, 'rgba(148,236,232,.88)');
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
      ctx.fillStyle = fg; ctx.fill();
      // 上左高光刻面与下右折光暗面，打造真实光学玻璃层次
      ctx.fillStyle = 'rgba(255,255,255,.46)';
      ctx.beginPath(); ctx.moveTo(inner[3][0], inner[3][1]); ctx.lineTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[4][0], pts[4][1]); ctx.lineTo(pts[5][0], pts[5][1]); ctx.lineTo(inner[5][0], inner[5][1]); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(130,52,28,.22)';
      ctx.beginPath(); ctx.moveTo(inner[0][0], inner[0][1]); ctx.lineTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.lineTo(inner[2][0], inner[2][1]); ctx.closePath(); ctx.fill();
      // 内部切面棱线 + 中央明钻冠面
      ctx.strokeStyle = 'rgba(255,248,236,.72)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      inner.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
      ctx.closePath();
      for (let i = 0; i < 6; i++) { ctx.moveTo(inner[i][0], inner[i][1]); ctx.lineTo(pts[i][0], pts[i][1]); }
      ctx.stroke();
      ctx.lineWidth = Math.max(1.8, k * .032); ctx.strokeStyle = hot > .15 ? '#ffffff' : '#fff4e0';
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.stroke();
      ctx.rotate(-rot);
      if (label != null) {
        ctx.fillStyle = '#3a1408'; ctx.font = fontFace; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, .5);
      }
      // 充能晶钻指示点
      for (let i = 0; i < capacity; i++) {
        const cx = (i - (capacity - 1) / 2) * r * .52, cy = r * 1.05, dr = Math.max(2.6, k * .042);
        ctx.fillStyle = i < charges ? '#ffe59c' : 'rgba(255,255,255,.16)';
        ctx.strokeStyle = i < charges ? '#fffaf0' : 'rgba(255,255,255,.32)'; ctx.lineWidth = .9;
        ctx.beginPath(); ctx.moveTo(cx, cy - dr); ctx.lineTo(cx + dr * .85, cy); ctx.lineTo(cx, cy + dr); ctx.lineTo(cx - dr * .85, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    },
    // ---------------- 地面层（在选手和球网之前） ----------------
    ground(R, ctx, m, o, dt) {
      const t = R.time, sk = m.sk || {}, k = R.sc;
      // 规则：半场被改短（短场练习）时，标出原网位置
      if (sk.half) {
        if (Math.abs(sk.half[0] - sk.half[1]) > 0.05) {
          const g = -(R.netOff || 0); // 原来的球网位置
          const a = R.P(g, 0, -HW), b = R.P(g, C.NET_H, -HW), c = R.P(g, C.NET_H, HW), d = R.P(g, 0, HW);
          ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,210,63,0.55)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke(); ctx.restore();
          tag(R, ctx, '原网位置', 0, C.NET_H + 0.75, '#ffd23f');
        }
      }
      for (const e of m.ents) {
        const p = m.players[e.o], c = colOf(KIND_SKILL[e.k], '#ffd23f');
        switch (e.k) {
          case 'paperCart':
            if(e.rolling){ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);floorTrack(R,ctx,e);ctx.restore();}
            break;
          case 'siphonVine':
            vineFootprint(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y)}),false);
            break;
          case 'specimen': {
            const r=plantPalette[e.recipe],rad=r.radius;
            ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);
            if(rad&&e.stage===2)floorOval(R,ctx,e.x,rad,r.color+'20',r.color+'99',1);
            if(e.recipe==='gate')floorOval(R,ctx,e.toX,rad,r.color+'30',r.color,1);
            if(e.recipe==='gate'){const [x,y]=W(R,e.toX,.04);plantArt(ctx,e,x,y,k*.85,t+.25);}
            plantWorld(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,k,m.time);ctx.restore();break;
          }
          case 'packet': { // 红包雨：从天上飘下，落地躺着，金光一闪一闪
            const fall = clamp((e.age+(e.fallPause||0)) / (e.fall || .45), 0, 1), y = (1 - fall * fall) * 3.4, fade = clamp(e.t / .35, 0, 1), sz = k * .2;
            const [X, Y] = W(R, e.x, y), landed = fall >= 1;
            ctx.save(); ctx.globalAlpha = fade;
            if (landed) { floorOval(R, ctx, e.x, .32, 'rgba(255,210,80,.18)', `rgba(255,220,120,${.35 + .25 * Math.sin(t * 6 + e.ph)})`, 1.5); }
            else floorOval(R, ctx, e.x, .18 * fall, 'rgba(0,0,0,.25)');
            ctx.translate(X, Y - (landed ? sz * .28 : 0));
            ctx.rotate(landed ? -.12 + Math.sin(t * 2 + e.ph) * .04 : Math.sin(t * 8 + e.ph) * .7);
            if (landed) ctx.scale(1, .62); // 平躺在地板上
            YY.MarketArt.envelope(ctx,sz*1.20);
            ctx.restore();
            if (landed && (t * 3 + e.ph) % 1 < .12) { const [GX, GY] = W(R, e.x + .1, .18); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,170,.9)'; star(ctx, GX, GY, k * .07, 4, .25); ctx.fill(); ctx.restore(); }
            break;
          }
          case 'foot': { // 遗憾脚印
            const [X, Y] = W(R, e.x, 0), a = e.n >= 1 ? 0.75 + Math.sin(t * 5) * 0.2 : 0.35;
            windFoot(ctx,{x:X,y:Y,k},(R.mirror?-1:1)*m.players[e.o].dir,e.n>=1,t);
            if (e.n >= 1) tag(R, ctx, '+18', e.x, 0.35, c, a);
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
          case 'pool': { // 潮来（沧澜）：层次清透潮汐水池 + 流动焦散波光 + 浪沫潮线 + 浮托水珠
            const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, fade = clamp(e.t / 0.55, 0, 1) * clamp(e.age / 0.32, 0, 1), sd = p.side;
            const p0 = R.P(sd * 0.08, 0, -HW), p1 = R.P(sd * H, 0, -HW), p2 = R.P(sd * H, 0, HW), p3 = R.P(sd * 0.08, 0, HW);
            ctx.save(); ctx.globalAlpha = fade;
            // 多层透视水体渐变（近网浅碧清透 → 后场深海湛蓝）
            const wg = ctx.createLinearGradient(p0[0], p0[1], p1[0], p2[1]);
            wg.addColorStop(0, 'rgba(92,216,255,0.44)');
            wg.addColorStop(0.45, 'rgba(38,154,238,0.48)');
            wg.addColorStop(1, 'rgba(18,92,196,0.52)');
            ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
            ctx.fillStyle = wg; ctx.fill();
            ctx.save(); ctx.clip();
            // 柔动水面焦散流光带
            for (let i = 0; i < 10; i++) {
              const u = (t * 0.16 + i / 10) % 1, x0 = sd * (0.22 + u * (H - 0.35)), z0 = -HW * 0.88 + ((i * 0.67) % 1) * HW * 1.76;
              const a1 = R.P(x0 - 0.45, 0, z0), a2 = R.P(x0, 0, z0 + Math.sin(t * 2.5 + i) * 0.16), a3 = R.P(x0 + 0.48, 0, z0 + 0.08);
              const al = 0.55 * Math.sin(u * Math.PI);
              ctx.strokeStyle = `rgba(218,248,255,${al})`; ctx.lineWidth = Math.max(1.4, k * 0.026); ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(a1[0], a1[1]); ctx.quadraticCurveTo(a2[0], a2[1], a3[0], a3[1]); ctx.stroke();
              if (i % 2 === 0) {
                const sp = R.P(x0 + 0.15, 0, z0 - 0.06);
                ctx.fillStyle = `rgba(255,255,255,${al * 0.85})`;
                ctx.beginPath(); ctx.ellipse(sp[0], sp[1], Math.max(2, k * 0.06), Math.max(1, k * 0.018), 0, 0, TAU); ctx.fill();
              }
            }
            // 网前与底线卷涌白浪沫潮边
            for (const edgeX of [0.14, H - 0.08]) {
              const surge = Math.sin(t * 3.1 + edgeX) * 0.07;
              ctx.strokeStyle = 'rgba(225,250,255,0.72)'; ctx.lineWidth = Math.max(1.8, k * 0.032);
              ctx.beginPath();
              for (let j = 0; j <= 14; j++) {
                const zz = -HW + (j / 14) * HW * 2, lap = Math.sin(j * 1.6 + t * 4.2) * 0.08 + surge;
                const q = R.P(sd * (edgeX + lap), 0, zz);
                j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
              }
              ctx.stroke();
            }
            ctx.restore();
            // 柔和潮汐外框与余次水珠徽记
            ctx.strokeStyle = 'rgba(175,238,255,0.7)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.stroke();
            ctx.restore();
            const rem = e.n ?? 2;
            const [MX, MY] = W(R, sd * H * 0.5, 0.56);
            for (let i = 0; i < rem; i++) {
              const dx = MX + (i - (rem - 1) / 2) * k * 0.22, dr = Math.max(3.5, k * 0.065);
              ctx.save(); ctx.globalAlpha = fade;
              ctx.fillStyle = '#9fe8ff'; ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.moveTo(dx, MY - dr * 1.4); ctx.quadraticCurveTo(dx + dr * 1.05, MY + dr * 0.1, dx, MY + dr * 0.9); ctx.quadraticCurveTo(dx - dr * 1.05, MY + dr * 0.1, dx, MY - dr * 1.4); ctx.fill(); ctx.stroke();
              ctx.restore();
            }
            timer(R, ctx, sd * H * 0.5 + sd * 0.55, 0.56, 0.14, e.t / 8, '#8be2ff');
            tag(R, ctx, '潮来 ' + Math.ceil(e.t) + 's · 弹起 ×' + rem, sd * H * 0.5, 0.95, '#a8ecff', 0.92 * fade);
            break;
          }
          case 'ripplePool': { // 球落水弹起：双层干涉水纹 + 跃起浪珠
            const u = 1 - clamp(e.t / 0.8, 0, 1);
            for (let i = 0; i < 3; i++) {
              const q = clamp(u * 1.45 - i * 0.18, 0, 1); if (q <= 0) continue;
              floorOval(R, ctx, e.x, 0.18 + q * 0.9, null, `rgba(218,248,255,${(1 - q) * 0.92})`, 2.6 - i * 0.5);
            }
            const [RX, RY] = W(R, e.x, 0.05);
            ctx.save(); ctx.globalAlpha = (1 - u) * 0.9; ctx.fillStyle = '#d8f8ff';
            for (let i = 0; i < 6; i++) {
              const ang = (i - 2.5) * 0.42, sx = RX + Math.sin(ang) * k * u * 0.65, sy = RY - Math.sin(u * Math.PI) * k * (0.35 + (i % 2) * 0.18);
              ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.5, k * 0.032 * (1 - u * 0.4)), 0, TAU); ctx.fill();
            }
            ctx.restore();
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
          case 'cone': { // 标志桶：立体反光警示锥 + 地面脉冲警戒圈
            const [X, Y] = W(R, e.x, 0), h = k * 0.5, w = k * 0.18, pulse = 0.5 + 0.5 * Math.sin(t * 6);
            floorOval(R, ctx, e.x, 0.34, `rgba(255,140,40,${0.12 + 0.08 * pulse})`, `rgba(255,175,85,${0.45 + 0.35 * pulse})`, 1.5);
            floorOval(R, ctx, e.x, 0.22, 'rgba(0,0,0,0.32)');
            ctx.save(); ctx.translate(X, Y);
            const cg = ctx.createLinearGradient(-w, 0, w, 0);
            cg.addColorStop(0, '#c84b0c'); cg.addColorStop(0.35, '#ff8e2b'); cg.addColorStop(0.65, '#ff6a12'); cg.addColorStop(1, '#9e3808');
            ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 0.22, -h); ctx.lineTo(w * 0.22, -h); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(255,220,175,0.55)'; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = '#fff9ee';
            for (const f of [0.34, 0.64]) { const a0 = w * (1 - f * 0.78), a1 = w * (1 - (f + 0.11) * 0.78); ctx.beginPath(); ctx.moveTo(-a0, -h * f); ctx.lineTo(-a1, -h * (f + 0.11)); ctx.lineTo(a1, -h * (f + 0.11)); ctx.lineTo(a0, -h * f); ctx.closePath(); ctx.fill(); }
            ctx.fillStyle = '#b9440c'; YY.rr(ctx, -w * 1.28, -k * 0.035, w * 2.56, k * 0.055, 2); ctx.fill();
            ctx.restore();
            timer(R, ctx, e.x, 0.78, 0.14, e.t / 4.5, '#ff9d4a');
            tag(R, ctx, '标志桶 · 跳过去', e.x, 1.1, '#ffa454', 0.92);
            break;
          }
          case 'clone': { // 复制体脚下的投影台
            const fade = clamp(e.t / 0.6, 0, 1), [X, Y] = W(R, e.x, 0);
            floorOval(R, ctx, e.x, 0.46, `rgba(95,184,255,${0.16 * fade})`, `rgba(95,184,255,${0.7 * fade})`, 1.6);
            ctx.save(); ctx.strokeStyle = `rgba(200,240,255,${0.7 * fade})`; ctx.lineWidth = 1.4; ctx.setLineDash([4, 6]); ctx.lineDashOffset = -t * 30;
            ctx.beginPath(); ctx.ellipse(X, Y, k * 0.3, k * 0.085, 0, 0, TAU); ctx.stroke(); ctx.restore();
            break;
          }
          case 'cloneHop': { // 复制体托底：地面亮一圈，箭头往上
            const u = 1 - clamp(e.t / 0.7, 0, 1);
            floorOval(R, ctx, e.x, 0.2 + u * 0.6, null, `rgba(95,184,255,${1 - u})`, 3);
            tag(R, ctx, '复制体托底', e.x, 0.55 + u * 0.4, HOLO, 1 - u * u);
            break;
          }
          case 'dirtyHop': { // 脏数据落地乱弹：地面闪一下错位像素
            const u = 1 - clamp(e.t / 0.6, 0, 1);
            floorOval(R, ctx, e.x, 0.16 + u * 0.35, null, `rgba(157,255,122,${0.8 * (1 - u)})`, 2);
            glitchBurst(R, ctx, Object.assign({}, e, { y: 0.05 }), 9, 0.6, 0.6);
            break;
          }
          case 'appoint': { // 预约半场：精绘战术蓝图区 + 呼吸瞄准靶环
            const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, a = e.zone ? [0.2, 3.45] : [3.25, H], pulse = 0.5 + 0.5 * Math.sin(t * 5);
            floorBand(R, ctx, p.side * a[0], p.side * a[1], `rgba(120,238,218,${e.armed ? 0.18 + 0.05 * pulse : 0.08})`);
            floorLine(R, ctx, p.side * (e.zone ? 3.45 : 3.25), 'rgba(155,248,230,0.68)', 1.8, [6, 5]);
            floorOval(R, ctx, e.x, 0.48, `rgba(143,240,220,${0.16 + 0.08 * pulse})`, 'rgba(175,255,238,0.8)', 1.8);
            floorOval(R, ctx, e.x, 0.22 + 0.06 * pulse, null, 'rgba(230,255,248,0.85)', 1.3);
            break;
          }
          case 'surge': { // 涌浪推潮（沧澜）：清透翻卷浪峰 + 浪沫弧线 + 潮势水珠
            const pw = e.power || 0, h = 1.15 + pw * 0.18, w = 0.65 + pw * 0.08;
            const [X, Y] = W(R, e.x, 0), dir = (R.mirror ? -1 : 1) * (e.dir || 1), u = clamp(e.t / 0.35, 0, 1);
            floorOval(R, ctx, e.x, w, `rgba(74,188,255,${0.22 * u})`, `rgba(180,244,255,${0.7 * u})`, 1.8);
            ctx.save(); ctx.translate(X, Y); ctx.scale(dir, 1); ctx.globalAlpha = u;
            const g = ctx.createLinearGradient(0, -k * h, 0, 0);
            g.addColorStop(0, 'rgba(184,246,255,0.88)'); g.addColorStop(.45, 'rgba(62,190,255,0.68)'); g.addColorStop(1, 'rgba(24,110,200,0.28)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(-k * w, 0);
            ctx.quadraticCurveTo(-k * w * .3, -k * h * .85, k * w * .42, -k * h);
            ctx.quadraticCurveTo(k * w * .68, -k * h * .76, k * w * .22, -k * h * .55);
            ctx.quadraticCurveTo(k * w * .52, -k * h * .25, k * w * .72, 0);
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(235,252,255,0.92)'; ctx.lineWidth = Math.max(2, k * 0.032);
            ctx.beginPath();
            ctx.moveTo(-k * w * .55, -k * h * .3);
            ctx.quadraticCurveTo(0, -k * h * .95, k * w * .45, -k * h * .96);
            ctx.stroke();
            ctx.restore();
            if (!e.oppHit || e.pushLeft>0) tag(R, ctx, '起跳避浪', e.x, h + 0.35, '#7deaff', 0.9 * u);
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
            const fly=e.fly>0, u=fly?1-e.fly/.7:1, x=e.x, y=fly?e.y:.02;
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
      for(const e of m.ents)if(e.k==='bow'){const [X,Y]=R.P(0,C.NET_H,e.z||0);YY.CharacterArt.butterfly(ctx,X,Y,k*.1,t);}
      for (const p of m.players) {
        const b = p.buff || {};
        if (b.tangqiu > 0) { // 糖球挂网：网带变成糖浆
          const a = R.P(0, C.NET_H, -HW), c = R.P(0, C.NET_H, HW);
          ctx.save(); ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 6); ctx.strokeStyle = '#ff6fae'; ctx.lineWidth = Math.max(4, k * 0.07);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.restore();
          tag(R, ctx, '糖网 ' + b.tangqiu.toFixed(0) + 's', 0, C.NET_H + 0.4, '#ff6fae', 0.9);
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
          case 'mouthFlower': case 'mouthFlowerFade': case 'siphonVine': case 'vineSnare': case 'gardenPod': case 'gardenBurr': case 'gardenGust': case 'gardenShift': case 'gardenBloom': case 'gardenForm': {
            ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);
            plantWorld(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,k,m.time,isJaw(e)&&bitingTarget(m,e,R.teacherViewer));ctx.restore();break;}
          case 'courtStroke': floorOval(R,ctx,e.x,.45,'#b8ebdb45','#b8ebdb',1);break;
          case 'star': { // 夜空记事星点
            const [X, Y] = W(R, e.x, e.y), r = k * (0.09 + 0.02 * Math.sin(t * 4 + e.id));
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,226,122,0.85)'; star(ctx, X, Y, r, 4, 0.35); ctx.fill(); ctx.restore();
            break;
          }
          case 'clone': {
            if (!p) break;
            cloneDraw(R, ctx, m, p, e, t);
            timer(R, ctx, e.x, (e.y || 0) + 2.3, 0.15, e.t / (e.T || 8), HOLO);
            tag(R, ctx, '复制体 ' + Math.ceil(e.t) + 's', e.x, (e.y || 0) + 2.68, HOLO, 0.85);
            break;
          }
          case 'cloneFx': { // 复制体出现 / 击球 / 消失：一道扫描光柱和散开的 0、1
            const life = e.hit ? 0.35 : 0.6, u = 1 - clamp(e.t / life, 0, 1), [X] = W(R, e.x, 0), top = R.sy((e.y || 0) + 2.3), bot = R.sy(e.y || 0);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const w = k * (e.hit ? 0.25 : 0.5) * (e.out ? 1 - u * 0.8 : 0.4 + u * 0.6);
            const gr = ctx.createLinearGradient(X - w, 0, X + w, 0); gr.addColorStop(0, 'rgba(95,184,255,0)'); gr.addColorStop(.5, `rgba(180,230,255,${0.45 * (1 - u)})`); gr.addColorStop(1, 'rgba(95,184,255,0)');
            ctx.fillStyle = gr; ctx.fillRect(X - w, top, w * 2, bot - top);
            ctx.font = font(R, Math.max(9, k * 0.1), 800); ctx.textAlign = 'center'; ctx.fillStyle = `rgba(200,240,255,${1 - u})`;
            for (let i = 0; i < 8; i++) { const hx = (hash(e.id, i) - 0.5) * k * 1.1, hy = bot - hash(i, e.id) * (bot - top) - u * k * 0.5; ctx.fillText(i % 2 ? '1' : '0', X + hx, hy); }
            ctx.restore();
            break;
          }
          case 'relayArc': { // 接力协议：传球路线 + 到达点
            const fade = clamp(e.t / 0.3, 0, 1), col = colOf('jieli');
            ctx.save(); ctx.strokeStyle = col; ctx.globalAlpha = 0.75 * fade; ctx.lineWidth = Math.max(2, k * 0.03); ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 45;
            ctx.beginPath(); e.pts.forEach((q, i) => { const [X, Y] = W(R, q[0], q[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.setLineDash([]);
            const [X, Y] = W(R, e.x, e.y), pu = 0.5 + 0.5 * Math.sin(t * 10);
            ctx.globalAlpha = fade; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X, Y, k * (0.2 + 0.05 * pu), 0, TAU); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(X - k * .32, Y); ctx.lineTo(X - k * .13, Y); ctx.moveTo(X + k * .13, Y); ctx.lineTo(X + k * .32, Y); ctx.moveTo(X, Y - k * .32); ctx.lineTo(X, Y - k * .13); ctx.moveTo(X, Y + k * .13); ctx.lineTo(X, Y + k * .32); ctx.stroke();
            ctx.restore();
            if (viewers(o).includes(e.o)) tag(R, ctx, e.high ? (e.to === 'self' ? '自垫 · 准备击球' : '起跳扣杀点') : '快传到位 · 击球', e.x, e.y + 0.5, col, 0.95 * fade);
            break;
          }
          case 'wind': {
            const angle=Math.sign(e.push)*(R.mirror?-1:1)>0?0:Math.PI;
            windField(ctx,{x:R.sx(e.x),y:R.sy(e.y),k},angle,e,t);break;
          }
          case 'gust':windImpact(ctx,{x:R.sx(e.x),y:R.sy(e.y),k},e);break;
          case 'board': { // 几何反射板：旋转的晶体棱镜；编号 = 弹射顺序，虚线 = 线路
            const mine = m.ents.filter(q => q.k === 'board' && q.o === e.o && q.n>0).sort((u, v) => u.id - v.id), idx = mine.indexOf(e), next = mine[idx + 1];
            const [X, Y] = W(R, e.x, e.y), r = k * (e.radius?e.radius*.76:.34), hot = e.hitT == null || m.time == null ? 0 : clamp(1 - (m.time - e.hitT) / .5, 0, 1);
            const opacity=YY.serveDeviceOpacity(m,e);ctx.save();ctx.globalAlpha*=opacity;
            if(e.slide>0){const [TX,TY]=W(R,e.toX,e.toY);ctx.save();ctx.strokeStyle='#ffe1a1';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(TX,TY);ctx.stroke();ctx.strokeRect(TX-r*.65,TY-r*.65,r*1.3,r*1.3);ctx.restore();}
            if(m.ents.some(q=>q.k==='geometryPrep'&&q.o===e.o)){const [PX,PY]=W(R,p.x+p.dir*.5,p.y+1.9);ctx.save();ctx.strokeStyle='rgba(255,224,153,.5)';ctx.setLineDash([3,6]);ctx.beginPath();ctx.moveTo(X,Y);ctx.quadraticCurveTo((X+PX)/2,Math.min(Y,PY)-k*.6,PX,PY);ctx.stroke();ctx.restore();}
            if (next) { // 线路：流动的箭头虚线
              const [NX, NY] = W(R, next.x, next.y);
              ctx.save(); ctx.strokeStyle = 'rgba(255,170,120,.55)'; ctx.lineWidth = Math.max(1.5, k * .025); ctx.setLineDash([5, 7]); ctx.lineDashOffset = -t * 30;
              ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(NX, NY); ctx.stroke(); ctx.restore();
            }
            FX.prism(ctx,X,Y,k,r,e,t,hot,String(idx+1),e.n,2,font(R,Math.max(10,k*.2),900));
            if(e.n>0&&idx===mine.length-1){const target=-p.side*(e.target??4.2);floorOval(R,ctx,target,.42,'rgba(255,170,100,.08)','rgba(255,185,130,.65)',1.4);tag(R,ctx,e.slide>0?'移板途中':e.age<(e.warm??.45)?'反射板 · 准备中':'定点回球 · '+e.n+'次',e.x,e.y+.65,c,.85*opacity);}
            ctx.restore();
            break;
          }
          case 'shards': {
            const u = clamp(e.t / 0.6, 0, 1);
            for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + e.id, d = (0.6 - e.t) * 1.8, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d); ctx.save(); ctx.translate(X, Y); ctx.rotate(a + t * 6); ctx.fillStyle = i % 2 ? `rgba(255,216,196,${u})` : `rgba(255,150,80,${u})`; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(3, 0); ctx.lineTo(0, 5); ctx.lineTo(-3, 0); ctx.fill(); ctx.restore(); }
            if (e.n) { const [X, Y] = W(R, e.x, e.y + .45 + (0.6 - e.t) * .6); ctx.save(); ctx.globalAlpha = u; ctx.font = font(R, Math.max(12, k * .2), 900); ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#3a1206'; ctx.strokeText('储能 ×' + e.n, X, Y); ctx.fillStyle = '#ffd9a0'; ctx.fillText('储能 ×' + e.n, X, Y); ctx.restore(); }
            break;
          }
          case 'whirl':windCast(ctx,e,p,(x,y)=>({x:R.sx(x),y:R.sy(y),k}));break;
          case 'chips': {
            const [x,y]=W(R,e.x,e.y-.28);
            YY.MarketArt.betChips(ctx,x,y,k,e);break;
          }
          case 'jail': { // 负债入狱：铁栏“哐”地落下，再慢慢散去
            if (!p) break;
            const u = 1 - clamp(e.t / 1.2, 0, 1), drop = clamp(u / .18, 0, 1), fade = u < .6 ? 1 : 1 - (u - .6) / .4;
            ctx.save(); ctx.globalAlpha = fade;
            const top = 2.6 + (1 - drop * drop) * 3, [, YT] = W(R, p.x, top), [, YB] = W(R, p.x, Math.max(0, top - 2.6));
            for (let i = -2; i <= 2; i++) { const [X] = W(R, p.x + i * .22, 0); const g = ctx.createLinearGradient(X - 4, 0, X + 4, 0); g.addColorStop(0, '#5a606c'); g.addColorStop(.5, '#d6dbe4'); g.addColorStop(1, '#4a4f5a'); ctx.fillStyle = g; ctx.fillRect(X - k * .035, YT, k * .07, YB - YT); }
            const [XL] = W(R, p.x - .55, 0), [XR] = W(R, p.x + .55, 0);
            ctx.fillStyle = '#3b404a'; ctx.fillRect(Math.min(XL, XR), YT - k * .08, Math.abs(XR - XL), k * .1); ctx.fillRect(Math.min(XL, XR), YB - k * .06, Math.abs(XR - XL), k * .08);
            ctx.restore();
            break;
          }
          case 'moon': {
            const oc=s.ctl?.k==='orbit'&&s.ctl.o===e.o?s.ctl:null;
            const project=(x,y)=>({x:R.sx(x),y:R.sy(y),k});
            const x=oc?.cx??e.x,y=oc?.cy??e.y;
            moonArt(ctx,project(x,y),e,t,oc,{project,charged:e.charged||p.buff?.gravOn>0});
            tag(R,ctx,oc?oc.escape?'自动等角度':'再按沿切线 · '+Math.max(0,oc.t).toFixed(1)+'秒':'过网入圈',x,y+(oc?1.05:.63),'#fff0a8',.95);
            break;
          }
          case 'moonFlash': {
            const [x,y]=W(R,e.x,e.y),q=e.stage==='release'?W(R,e.x+e.vx*.03,e.y+e.vy*.03):[x+1,y];
            moonBurst(ctx,{x,y,k},e,Math.atan2(q[1]-y,q[0]-x));break;
          }
          case 'gate': {
            const [x,y]=W(R,e.x,e.y);
            ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);
            gateArt(ctx,{x,y,k},e,t);
            const other=m.ents.find(q=>q.k==='gate'&&q.o===e.o&&q!==e);
            if(other&&e.pair===0){
              const [ox,oy]=W(R,other.x,other.y);
              ctx.save();ctx.setLineDash([4,7]);ctx.lineDashOffset=-t*36;
              stem(ctx,x,y,(x+ox)/2,Math.min(y,oy)-k*.45,ox,oy,'#d2b4ff94',1.6);ctx.restore();
            }
            ctx.restore();
            break;
          }
          case 'gale': { // 鱼跃挂起的风：整片场地的风线
            const u = clamp(e.t / 0.6, 0, 1) * clamp(e.age / 0.3, 0, 1), d = Math.sign(e.w) || 1;
            ctx.save(); ctx.strokeStyle = `rgba(255,220,200,${0.45 * u})`; ctx.lineWidth = Math.max(1.5, k * 0.02); ctx.lineCap = 'round';
            for (let i = 0; i < 6; i++) {
              const y = 0.6 + (i * 0.37) % 4.2, z = -HW + (i * 1.13) % (HW * 2), x = -7 + ((t * 5 * d + i * 1.9) % 14 + 14) % 14;
              const a = R.P(x, y, z), b = R.P(x - d * 0.9, y + Math.sin(t * 3 + i) * 0.08, z);
              ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            }
            ctx.restore();
            break;
          }
          case 'gateFlash': {const [x,y]=W(R,e.x,e.y);FX.gateBurst(ctx,x,y,k,e,Math.atan2(-e.vy,e.vx*(R.mirror?-1:1)));break;}
          case 'pole': { // 伸缩长拍（丁丁）：拉丝金属碳杆 + 发光翡翠伸缩节环
            const pose=YY.charPose(p,R.time,R.charOpts(p,m)),head=YY.CharacterArt?.mechanical(m,p)?.head||[e.x,e.y], [HX, HY] = W(R, p.x + p.dir * pose.W[0], p.y + pose.W[1]), [X, Y] = W(R, head[0], head[1]), ang = Math.atan2(Y - HY, X - HX);
            ctx.save(); ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(47,211,138,0.45)'; ctx.lineWidth = Math.max(4.5, k * 0.068); ctx.beginPath(); ctx.moveTo(HX, HY); ctx.lineTo(X, Y); ctx.stroke();
            ctx.strokeStyle = '#e6fff5'; ctx.lineWidth = Math.max(2, k * 0.03); ctx.beginPath(); ctx.moveTo(HX, HY); ctx.lineTo(X, Y); ctx.stroke();
            for (let i = 1; i < 4; i++) {
              const u = i / 4, x = HX + (X - HX) * u, y = HY + (Y - HY) * u;
              ctx.strokeStyle = '#2fd38a'; ctx.lineWidth = Math.max(3.6, k * 0.055);
              ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 3.5, y - Math.sin(ang) * 3.5); ctx.lineTo(x + Math.cos(ang) * 3.5, y + Math.sin(ang) * 3.5); ctx.stroke();
              ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, k * 0.022), 0, TAU); ctx.fill();
            }
            ctx.restore();
            racketHead(ctx, X, Y, ang, k, e.ph === 1 ? '#ffffff' : c, e.ph === 1);
            if (e.ph === 0 && (o && o.landHint || []).includes(e.o)) tag(R, ctx, '再按：拍头击球', e.x, e.y + 0.45, c, 0.9);
            break;
          }
          case 'fossilImpact': {const [x,y]=W(R,e.x,e.y);YY.SkillFX.fossilImpact(ctx,x,y,k,Math.atan2(-e.dy,R.mirror?-e.dx:e.dx),e);break;}
          case 'spinImpact': case 'cinnabarMark': {const [x,y]=W(R,e.x,e.y);FX.impact(ctx,e,x,y,k);break;}
          case 'spin': break; // Drawn in the player's hand with the posed wrist.
          case 'yoyo': {
            const [HX,HY]=W(R,p.x+p.dir*.2,p.y+1.5),[X,Y]=W(R,e.x,e.y),carry=e.ph===3;
            ctx.save();ctx.strokeStyle=carry?'#efd499':'#97cdbd';ctx.lineWidth=carry?1.8:1;ctx.beginPath();ctx.moveTo(HX,HY);ctx.quadraticCurveTo((HX+X)/2,(HY+Y)/2+(carry?0:k*.23),X,Y);ctx.stroke();
            YY.CharacterArt.flywheel(ctx,X,Y,k*.28,e.spin||e.age*14,e.ph,e.charge||0);ctx.restore();
            if(!e.released&&(o?.landHint||[]).includes(e.o))tag(R,ctx,carry?'金窗再按 · 张弦弹射':e.ph<2?'飞轮守点 · 再按召回':'回收中',e.x,e.y+.65,c,.85);break;
          }
          case 'atelier': {
            const [X,Y]=W(R,e.x,e.y);
            if(e.lift){YY.SkillFX.ribbonLift(ctx,X,Y,k,e.age);break;}
            if(e.sid==='jiewang'&&!e.burst)break;
            YY.CharacterArt.burst(ctx,X,Y,k*.8,e.age,e.sid,R.quality);
            if(e.sid==='tangqiu'&&e.to!=null){const [TX,TY]=W(R,e.to,.12);ctx.save();ctx.globalAlpha*=clamp(e.t/.3,0,1)*.7;YY.CharacterArt.ribbon(ctx,[X,Y],[TX,TY],t,k*.045);ctx.restore();}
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
          case 'fake': {
            const tr = fakeTrail(R, e), sp = Math.hypot(e.vx, e.vy);
            ctx.save();
            if (tr.length > 2) R.drawTrail(ctx, tr, e.kind, false);
            R.drawShuttle(ctx, { x: e.x, y: Math.max(0.07, e.y), vx: e.vx, vy: e.vy, live: true, speed: sp, shot: e.kind });
            ctx.restore();
            break;
          }
          case 'dirty': { // 脏数据球：对手看到的和真球一模一样（拖尾、落点圈）；只有路先森看得到数据代码
            const tr = fakeTrail(R, e), sp = Math.hypot(e.vx, e.vy);
            if (tr.length > 2) R.drawTrail(ctx, tr, e.kind, false);
            R.drawShuttle(ctx, { x: e.x, y: Math.max(0.07, e.y), vx: e.vx, vy: e.vy, live: true, speed: sp, shot: e.kind });
            if (viewers(o).includes(e.o)) dirtyMark(R, ctx, e, t);
            break;
          }
          case 'dirtyPop': { // 脏数据清除：碎成像素
            glitchBurst(R, ctx, e, 16, 0.7, 0.9);
            const u = 1 - clamp(e.t / 0.7, 0, 1);
            tag(R, ctx, '数据已清除', e.x, e.y + 0.45 + u * 0.3, DIRTY, 1 - u * u);
            break;
          }
          case 'splash': { // 水花（沧澜）：抛物晶莹浪冠水珠 + 扩散水环
            const u = 1 - clamp(e.t / 0.6, 0, 1), [X, Y] = W(R, e.x, e.y);
            ctx.save(); ctx.globalAlpha = 1 - u;
            for (let i = 0; i < 10; i++) {
              const a = i / 10 * TAU, d = k * (0.12 + u * 0.56), dx = X + Math.cos(a) * d, dy = Y + Math.sin(a) * d * 0.62 - Math.sin(u * Math.PI) * k * 0.28;
              ctx.fillStyle = i % 2 ? '#e8fbff' : '#8ce2ff';
              ctx.beginPath(); ctx.arc(dx, dy, k * 0.038 * (1 - u * 0.45), 0, TAU); ctx.fill();
            }
            ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.2 * (1 - u * 0.4); ctx.beginPath(); ctx.ellipse(X, Y, k * (0.12 + u * 0.58), k * (0.05 + u * 0.2), 0, 0, TAU); ctx.stroke();
            ctx.strokeStyle = 'rgba(130,224,255,0.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(X, Y, k * (0.08 + u * 0.36), k * (0.03 + u * 0.12), 0, 0, TAU); ctx.stroke();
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
          case 'vine': { // 荡藤（猴子）：绞股活藤 + 高光叶簇 + 节点卷须
            const [AX, AY] = W(R, e.x, e.y), cut = !!e.cut || !(p.buff && p.buff.vine > 0);
            const hx = cut ? e.x : p.x, hy = cut ? e.y - 1.2 * clamp(e.t / 0.35, 0, 1) : p.y + 1.9, [HX, HY] = W(R, hx, hy);
            const mx = (AX + HX) / 2 + Math.sin(t * 7) * 4, my = (AY + HY) / 2;
            ctx.save(); ctx.lineCap = 'round';
            // 双层编织藤蔓主茎（深林影 + 翠绿活茎 + 嫩芽高光）
            ctx.strokeStyle = '#2c5922'; ctx.lineWidth = Math.max(4.5, k * 0.072);
            ctx.beginPath(); ctx.moveTo(AX, AY - k * 1.2); ctx.lineTo(AX, AY); ctx.quadraticCurveTo(mx, my, HX, HY); ctx.stroke();
            ctx.strokeStyle = '#6ec94b'; ctx.lineWidth = Math.max(2.6, k * 0.044); ctx.stroke();
            ctx.strokeStyle = '#c4ff8a'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(AX, AY); ctx.quadraticCurveTo(mx - 2, my, HX, HY); ctx.stroke();
            // 顶部缠结节点与沿藤交错叶片
            ctx.fillStyle = '#4c7c32'; ctx.beginPath(); ctx.arc(AX, AY, Math.max(4, k * 0.07), 0, TAU); ctx.fill();
            for (let i = 1; i <= 5; i++) {
              const u = i / 6, qx = (1 - u) * (1 - u) * AX + 2 * (1 - u) * u * mx + u * u * HX, qy = (1 - u) * (1 - u) * AY + 2 * (1 - u) * u * my + u * u * HY, side = i % 2 ? 1 : -1;
              ctx.save(); ctx.translate(qx, qy); ctx.rotate(side * 0.65);
              ctx.fillStyle = i % 2 ? '#8ce862' : '#5bb842'; ctx.strokeStyle = '#d4ff9c'; ctx.lineWidth = 0.8;
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(side * k * 0.09, -k * 0.055, side * k * 0.16, 0); ctx.quadraticCurveTo(side * k * 0.08, k * 0.055, 0, 0); ctx.fill(); ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
            if (!cut) tag(R, ctx, '荡藤 · 再按松手', e.x, e.y + 0.25, '#9bf26b', 0.9);
            break;
          }
          case 'sketchFlash':
            sketchArt(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}));break;
          case 'paperStage': case 'paperCart': case 'paperPuppet': case 'paperBurst': {
            ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);
            paperArt(ctx,e,R.sx(e.x),R.sy(e.y),k,p.dir*(R.mirror?-1:1));ctx.restore();break;
          }
          case 'mini': {
            ctx.save();ctx.globalAlpha*=YY.serveDeviceOpacity(m,e);
            miniGuard(ctx,e,p,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t);ctx.restore();break;
          }
          case 'shadow': ghostOf(R, ctx, m, p, e.x, e.y, clamp(e.t / (e.mirage?.8:.55), 0, 1) * 0.38, '#9ff0ff'); break;
          case 'ribbon': {
            const a=W(R,e.ox??p.x+p.dir*.3,e.oy??p.y+1.45),b=W(R,e.x,e.y);
            YY.CharacterArt.ribbon(ctx,a,b,t,k*.045);YY.CharacterArt.butterfly(ctx,...b,k*.14,t);
            if(e.ph===1&&s.ctl?.k==='tether'){timer(R,ctx,s.x,s.y,.25,s.ctl.t,'#ff4d7a');if((o?.landHint||[]).includes(e.o))tag(R,ctx,'再按压短 · 后拖挑长',s.x,s.y+.55,'#ffc2dc',.9);}break;
          }
          case 'bunFly': { // 飞行中的大肉包
            const [X, Y] = W(R, e.x, e.y), r = k * 0.3;
            ctx.save(); ctx.translate(X, Y); ctx.rotate(e.age * 7 * (p.dir * (R.mirror ? -1 : 1)));
            bunDraw(ctx, r);
            ctx.restore();
            if (R.parts.length < 300 && Math.random() < .5) R.add({ type: 'spark', x: e.x, y: e.y, vx: -e.vx * .1, vy: .8, life: .5, t: 0, color: '255,250,240', size: .05, g: -1, drag: 2 });
            break;
          }
          case 'wall': { // 地板开球的临时墙：砖墙 + 蒸汽管，撞过一次就碎
            const fade = clamp(e.t / 0.3, 0, 1) * clamp(e.age / 0.15, 0, 1), hit = e.hitT != null;
            ctx.save(); ctx.globalAlpha = fade * (hit ? 0.55 : 0.9);
            if (e.v) { // 竖墙：沿纵深立起来
              const a = R.P(e.x, 0, -HW * .7), b2 = R.P(e.x, e.y1 * .82, -HW * .7), c2 = R.P(e.x, e.y1 * .82, HW * .7), d = R.P(e.x, 0, HW * .7);
              const g = ctx.createLinearGradient(a[0], b2[1], a[0], a[1]); g.addColorStop(0, 'rgba(255,170,90,0.12)'); g.addColorStop(1, 'rgba(255,154,61,0.42)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
              ctx.strokeStyle = '#ffd2a0'; ctx.lineWidth = Math.max(2, k * 0.035); ctx.stroke();
              ctx.strokeStyle = 'rgba(255,220,180,0.45)'; ctx.lineWidth = 1;
              for (let i = 1; i < 6; i++) { const yy = e.y1 * .82 * i / 6, l = R.P(e.x, yy, -HW * .7), r2 = R.P(e.x, yy, HW * .7); ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(r2[0], r2[1]); ctx.stroke(); }
              tag(R, ctx, hit ? '后墙 · 碎了' : '后墙', e.x, e.y1 * .82 + 0.25, '#ffb36a', fade);
            } else { // 横墙：头顶的一块天花板
              const a = R.P(e.x0, e.y, -HW * .7), b2 = R.P(e.x1, e.y, -HW * .7), c2 = R.P(e.x1, e.y, HW * .7), d = R.P(e.x0, e.y, HW * .7);
              ctx.fillStyle = 'rgba(255,154,61,0.26)'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
              ctx.strokeStyle = '#ffd2a0'; ctx.lineWidth = Math.max(2, k * 0.035); ctx.stroke();
              tag(R, ctx, hit ? '顶墙 · 碎了' : '顶墙', e.x, e.y + 0.3, '#ffb36a', fade);
            }
            ctx.restore();
            break;
          }
          case 'steam': { // 每弹一次喷一团蒸汽
            const u = 1 - clamp(e.t / 0.8, 0, 1), n = e.big ? 10 : 7;
            ctx.save(); ctx.globalAlpha = (1 - u) * 0.85;
            for (let i = 0; i < n; i++) { const a = i / n * TAU + e.id, d = u * (e.big ? 1.1 : 0.75), [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d * 0.6 + u * 0.6); ctx.fillStyle = i % 2 ? '#ffffff' : '#ffe9d2'; ctx.beginPath(); ctx.arc(X, Y, k * (0.08 + u * 0.12), 0, TAU); ctx.fill(); }
            ctx.restore();
            if (e.n) tag(R, ctx, '×' + e.n + ' 加速', e.x, e.y + 0.5, '#ffb36a', 1 - u);
            break;
          }
          case 'geoNode': case 'geoShards': case 'geoDash': case 'geoLineReady': case 'geoPlane': case 'geoRoute': case 'geoPulse': {
            YY.SkillFX.geometry(ctx,e,m,(x,y,z)=>{const [sx,sy]=W(R,x,y);return{x:sx,y:sy,k};},t);break;
          }
          case 'pane': { if(e.ground)break; // 冻结窗格：磨砂冰晶窗格 + 斜光冰镜反光 + 霜花边角
            const h = e.half || 0.62, [X0, Y0] = W(R, e.x - h, e.y + h), [X1, Y1] = W(R, e.x + h, e.y - h);
            const x0 = Math.min(X0, X1), y0 = Math.min(Y0, Y1), w = Math.abs(X1 - X0), hh = Math.abs(Y1 - Y0), held = s.ctl && s.ctl.k === 'freeze' && s.ctl.e === e.id;
            const fade = clamp(e.t / 0.3, 0, 1) * clamp(e.age / 0.2, 0, 1);
            ctx.save(); ctx.globalAlpha = fade;
            const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + hh);
            g.addColorStop(0, 'rgba(225,250,255,0.48)'); g.addColorStop(0.5, 'rgba(136,214,255,0.26)'); g.addColorStop(1, 'rgba(84,168,236,0.34)');
            ctx.fillStyle = g; YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.fill();
            // 冰面宽斜光反光带
            ctx.save(); YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.clip();
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.beginPath(); ctx.moveTo(x0 + w * .08, y0); ctx.lineTo(x0 + w * .34, y0); ctx.lineTo(x0, y0 + hh * .38); ctx.lineTo(x0, y0 + hh * .12); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(230,250,255,0.42)'; ctx.lineWidth = 1; // 细腻表格冰蚀线
            for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x0 + w * i / 3, y0); ctx.lineTo(x0 + w * i / 3, y0 + hh); ctx.moveTo(x0, y0 + hh * i / 3); ctx.lineTo(x0 + w, y0 + hh * i / 3); ctx.stroke(); }
            ctx.restore();
            ctx.strokeStyle = held ? '#ffffff' : '#ccf4ff'; ctx.lineWidth = Math.max(2, k * 0.035); YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; YY.rr(ctx, x0 + 3, y0 + 3, w - 6, hh - 6, k * 0.04); ctx.stroke();
            ctx.restore();
            if (held) { timer(R, ctx, s.x, s.y, 0.3, s.ctl.t / 1.2, '#dff7ff'); tag(R, ctx, s.ctl.thaw ? '即将解冻！' : (o && o.landHint || []).includes(e.o) ? '冻住 · 再按解冻' : '冻住了', e.x, e.y + h + 0.3, '#bfefff', 0.95); }
            else if (!e.used) { timer(R, ctx, e.x + h * .75, e.y + h * .75, 0.11, e.t / 7, '#bfefff'); tag(R, ctx, e.age<(e.warm??.25)?'冰窗准备中':'冻结窗格', e.x, e.y + h + 0.3, '#bfefff', 0.85 * fade); }
            break;
          }
          case 'iceShard': { // 解冻碎冰：锐利冰棱星晶四溅
            const u = 1 - clamp(e.t / 0.6, 0, 1);
            ctx.save(); ctx.globalAlpha = 1 - u;
            for (let i = 0; i < 10; i++) {
              const a = i / 10 * TAU + .4, d = u * 0.9, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d - u * u * .45), s2 = k * (0.045 + (i % 3) * 0.015) * (1 - u * 0.35);
              ctx.save(); ctx.translate(X, Y); ctx.rotate(a + u * 5);
              ctx.fillStyle = i % 2 ? '#f4fdff' : '#9ee8ff'; ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 0.8;
              ctx.beginPath(); ctx.moveTo(0, -s2 * 1.4); ctx.lineTo(s2 * 0.65, 0); ctx.lineTo(0, s2 * 1.4); ctx.lineTo(-s2 * 0.65, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
            break;
          }
          case 'replace': {
            FX.rewriteTag(ctx,e,...W(R,e.x,e.y),clamp(k/42,.8,1.1),m.phase!=='rally');
            break;
          }
          case 'replaceHit': { // 替换成功：划掉原球路，写上新球路
            const u = 1 - clamp(e.t / 1.2, 0, 1);
            tag(R, ctx, e.from + ' → ' + e.to, e.x, e.y + u * 0.6, '#4fd8c0', 1 - u * u);
            const [X, Y] = W(R, e.x, e.y + u * 0.6); ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#ff6a6a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X - k * .55, Y); ctx.lineTo(X - k * .05, Y); ctx.stroke(); ctx.restore();
            break;
          }
          case 'appoint': {
            const ey = e.y || 0, maxT = e.maxT || 10, rem = e.n ?? 1;
            ghostOf(R, ctx, m, p, e.x, ey, 0.48, '#8ff0dc');
            timer(R, ctx, e.x, ey + 2.1, 0.18, e.t / maxT, '#8ff0dc');
            tag(R, ctx, (e.zone ? '预约：前场' : '预约：后场') + ' ×' + rem + (e.armed ? ' · 接球' : ''), e.x, ey + 2.55, '#8ff0dc', 0.92);
            break;
          }
          case 'appointGo': ghostOf(R, ctx, m, p, e.x, e.y || 0, clamp(e.t / 0.35, 0, 1) * 0.65, '#8ff0dc', { swing: { t: 0.35 - e.t, dur: 0.3, kind: 'over', btn: 'clear' } }); break;
          case 'jetStep': { // 喷射跑鞋：克制青白气浪脉冲
            const u = 1 - clamp(e.t / 0.35, 0, 1), [X, Y] = W(R, e.x, e.y || 0.08), d = (R.mirror ? -1 : 1) * (e.dir || 1);
            ctx.save(); ctx.globalAlpha = (1 - u) * 0.85; ctx.strokeStyle = '#7ce2ff'; ctx.lineWidth = Math.max(1.8, k * 0.028);
            for (let i = 0; i < 2; i++) {
              const ox = -d * k * (0.12 + u * 0.38 + i * 0.12);
              ctx.beginPath(); ctx.moveTo(X + ox, Y - k * 0.06); ctx.lineTo(X + ox - d * k * 0.22, Y - k * 0.02); ctx.stroke();
            }
            ctx.restore();
            break;
          }
          case 'suitShield': { // 动力战衣：抵消控制时的干净翠青护盾波纹
            const u = 1 - clamp(e.t / 0.55, 0, 1), [X, Y] = W(R, e.x, e.y || 1.0);
            ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#52e3a8'; ctx.lineWidth = Math.max(2, k * 0.032);
            ctx.beginPath(); ctx.ellipse(X, Y, k * (0.38 + u * 0.45), k * (0.65 + u * 0.35), 0, 0, TAU); ctx.stroke();
            ctx.restore();
            break;
          }
          case 'jetBoost': { // 火箭喷射器：空中二段点火短促暖橙环
            const u = 1 - clamp(e.t / 0.45, 0, 1), [X, Y] = W(R, e.x, e.y || 0.4);
            ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#ff9848'; ctx.lineWidth = Math.max(2, k * 0.03);
            ctx.beginPath(); ctx.ellipse(X, Y, k * (0.2 + u * 0.42), k * (0.07 + u * 0.12), 0, 0, TAU); ctx.stroke();
            ctx.restore();
            break;
          }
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
      if (s.live && c && c.k === 'tether' && !m.ents.some(e => e.k === 'ribbon' && e.o === c.o)) { // 好友端没有丝带装置时的兜底
        const p = m.players[c.o], [HX, HY] = W(R, p.x + p.dir * 0.3, p.y + 1.5), [X, Y] = W(R, s.x, s.y);
        ctx.strokeStyle = '#ff4d7a'; ctx.lineWidth = Math.max(2, k * 0.03);
        ctx.beginPath(); ctx.moveTo(HX, HY); ctx.quadraticCurveTo((HX + X) / 2, Math.max(HY, Y) + k * 0.2 + Math.sin(t * 9) * 4, X, Y); ctx.stroke();
      }
      if (s.live && c && c.k === 'warp') {
        const [x,y]=W(R,c.x??s.x,c.y??s.y);
        const [ax,ay]=W(R,c.ax??s.x,c.ay??s.y);FX.gateTransit(ctx,{x:ax,y:ay},{x,y},c.t);
        FX.gateExitCue(ctx,x,y,k,c.t);
      }
      if (s.live && c && c.k === 'freeze') { // 冻住的球：冰块
        const [X, Y] = W(R, s.x, s.y), r = k * 0.2;
        ctx.save(); ctx.fillStyle = 'rgba(220,248,255,0.55)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, rr = r * (i % 2 ? .85 : 1.1); i ? ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr) : ctx.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (s.live && s.grav && !c) { // 重力球：紫色光晕 + 绕球转的小星；重力翻转时变金色、火花往上飘
        const flip=s.gravPulse>0;
        const [X,Y]=W(R,s.x,s.y);
        FX.gravityBall(ctx,X,Y,k,t,flip);
        if (R.parts.length < 300 && Math.random() < .5) R.add({ type: 'spark', x: s.x, y: s.y, vx: -s.vx * .08, vy: flip ? 1.4 : -1.2, life: .45, t: 0, color: flip ? '255,220,140' : '175,160,255', size: .04, g: flip ? -3 : 3, drag: 1 });
      }
      if (s.live && s.tide != null && !c) { // 浪涌球：拖着水花
        if (R.parts.length < 300 && Math.random() < .7) R.add({ type: 'spark', x: s.x, y: s.y, vx: -s.vx * .1 + (Math.random() - .5), vy: Math.random() * .8, life: .45, t: 0, color: '150,220,255', size: .05, g: 5, drag: 1 });
      }
      if (s.live && s.slam && !c) { // 地板球：一路冒蒸汽
        if (R.parts.length < 300 && Math.random() < .8) R.add({ type: 'spark', x: s.x, y: s.y, vx: -s.vx * .06, vy: .6, life: .5, t: 0, color: '255,240,225', size: .07, g: -1.5, drag: 2 });
      }
      if (s.live && c && c.k === 'cradle') { // 停一下：球停在拍面上
        const [X, Y] = W(R, s.x, s.y);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(184,255,208,0.35)'; ctx.beginPath(); ctx.arc(X, Y, k * 0.2, 0, TAU); ctx.fill(); ctx.restore();
        timer(R, ctx, s.x, s.y, 0.26, c.t / 1.0, '#b8ffd0');
        tag(R, ctx, '持球 · 看站位', s.x, s.y + 0.6, '#b8ffd0', 0.9);
      }
      if (s.live && s.replacedBy != null && !c) { // 查找替换喂出的机会球：薄荷青校准圈
        const [X, Y] = W(R, s.x, s.y), r = k * 0.22;
        ctx.save(); ctx.strokeStyle = 'rgba(79,216,192,0.88)'; ctx.lineWidth = Math.max(1.6, k * 0.024);
        ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.stroke();
        ctx.restore();
        tag(R, ctx, '反击机会', s.x, s.y + 0.42, '#6fe3d0', 0.85);
      }
      if(s.live&&s.gust&&!s.rocket&&!c){
        windWake(ctx,R.sx(s.x),R.sy(s.y),k,Math.atan2(-s.vy,s.vx*(R.mirror?-1:1)),t);
      }
      if (s.live && s.monkey && !c) tag(R, ctx, s.monkey===3?'藤弓扣杀':s.monkey===2?'跳击毫毛球':'毫毛球', s.x, s.y + 0.4, '#ffcf5a', 0.8);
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
      FX.aim(R,ctx,m,o);
      if(s.live&&s.silkShot){const [X,Y]=W(R,s.x,s.y);YY.CharacterArt.butterfly(ctx,X,Y-k*.19,k*.1,t);}

      FX.tossHint(R, ctx, m, humans);
      if (s.live && s.bun) { // 超大肉包球：真球裹在包子里；包子越鼓说明吸收的力量越多
        const bz = s.bun, st = bz.st || 0, swell = 1 + Math.min(0.35, st / 60), [X, Y] = W(R, s.x, s.y), r = k * 0.38 * swell, jit = st > 12 ? Math.sin(R.time * 60) * 1.5 : 0;
        ctx.save(); ctx.translate(X + jit, Y); ctx.rotate(Math.sin(R.time * 2) * 0.2); bunDraw(ctx, r); ctx.restore();
        if (st > 3) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,190,110,${0.35 + 0.3 * Math.sin(t * 12)})`; ctx.lineWidth = Math.max(2, k * .04); ctx.beginPath(); ctx.arc(X, Y, r * 1.25, 0, TAU); ctx.stroke(); ctx.restore(); }
        timer(R, ctx, s.x, s.y, 0.5 * swell, (bz.t || 0) / 6, '#ffd28a');
        const mine = humans.includes(bz.o);
        tag(R, ctx, (st > 3 ? '蓄力 ' + Math.round(st * 3.6) + ' km/h' : '大肉包 · 慢') + (mine ? (s.lastHitter===bz.o?' · 前短 / 后长':' · 先亲手回球') : ''), s.x, s.y + 0.7 * swell, colOf('baozi'), 0.95);
      }
      for (const p of m.players) {
        if(YY.teacherAlpha?.(m,p,R.teacherViewer)===0)continue;
        const b = p.buff || {}, cnt = p.cnt || {},yoyoBusy=s.ctl?.k==='yoyo'&&s.ctl.o===p.idx||s.live&&s.selfToss===p.idx&&s.tossSkill==='youyou';
        const serveCard=m.phase==='serve'&&(!m.serving||YY.isMeterServer(m,p.idx))&&p.idx===m.server&&o?.meterFor?.includes(p.idx);
        if (p.market && !serveCard) wallet(R, ctx, p, t);
        if(m.phase==='rally'&&o?.practice&&R.teacherViewer===p.idx&&(cnt.garden||cnt.notes))tag(R,ctx,YY.courtResourceLabel(p,m),p.x,p.y+2.65,cnt.notes?'#94e4dc':'#c8df95',.95);
        if (b.grab > 0) tag(R, ctx, '弯腰捡红包…', p.x, p.y + 2.3, '#ff7a6a', 0.95);
        if(cnt.compile) tag(R,ctx,'编译 ×1',p.x,p.y+2.8,'#7fd6ff',.8);
        if(b.overclock>0&&!yoyoBusy) tag(R,ctx,'机械过载',p.x,p.y+2.4,'#7dffcf',.85);
        {const [cx,cy]=W(R,p.x,p.y+2.72);FX.cookPlayer(ctx,p,cx,cy,clamp(k/48,.75,1.05));}
        if(b.vineStrike>0) {
          ctx.save();ctx.strokeStyle='#b3ff82';ctx.globalAlpha=.6;ctx.lineWidth=2;
          const [x,y]=W(R,p.x,p.y+.8);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-p.vx*k*.08,y+p.vy*k*.04);ctx.stroke();ctx.restore();
        }
        const bar = (u, color, label) => {
          const [X, Y] = W(R, p.x, p.y + 2.25), w = k * 0.7, h = Math.max(4, k * 0.06);
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; YY.rr(ctx, X - w / 2, Y, w, h, h / 2); ctx.fill();
          ctx.fillStyle = color; YY.rr(ctx, X - w / 2, Y, w * clamp(u, 0, 1), h, h / 2); ctx.fill();
          if (label) tag(R, ctx, label, p.x, p.y + 2.55, color, 0.9);
        };

        if (cnt.cloud) { // 筋斗云（猴子）：流光祥云底座 + 金边祥卷 + 暖光云尾
          const [X, Y] = W(R, p.x, p.y - 0.04), r = k * 0.3;
          ctx.save();
          const glow = ctx.createRadialGradient(X, Y + r * 0.1, r * 0.1, X, Y + r * 0.1, r * 1.9);
          glow.addColorStop(0, 'rgba(255,222,126,0.42)'); glow.addColorStop(1, 'rgba(255,210,96,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(X, Y + r * 0.1, r * 1.9, r * 0.85, 0, 0, TAU); ctx.fill();
          const cg = ctx.createLinearGradient(X, Y - r * 0.9, X, Y + r * 0.65);
          cg.addColorStop(0, '#fffef7'); cg.addColorStop(0.65, '#fff3cf'); cg.addColorStop(1, '#f2c36b');
          ctx.fillStyle = cg; ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (const [dx, dy, rr] of [[-1.05, 0.05, 0.62], [-0.45, -0.22, 0.78], [0.1, -0.32, 0.84], [0.68, -0.12, 0.68], [1.08, 0.08, 0.54]]) {
            ctx.moveTo(X + (dx + rr) * r, Y + dy * r); ctx.arc(X + dx * r, Y + dy * r, rr * r, 0, TAU);
          }
          ctx.fill();
          ctx.beginPath(); ctx.ellipse(X, Y + r * 0.18, r * 1.38, r * 0.34, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,214,106,0.88)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(X - r * 1.05, Y + r * 0.08, r * 0.32, Math.PI * 0.3, Math.PI * 1.6); ctx.stroke();
          ctx.beginPath(); ctx.arc(X + r * 1.08, Y + r * 0.1, r * 0.28, -Math.PI * 0.6, Math.PI * 0.7); ctx.stroke();
          ctx.restore();
          if (R.parts.length < 300 && Math.random() < 0.55) R.add({ type: 'spark', x: p.x + (Math.random() - 0.5) * 0.65, y: p.y - 0.05, vx: -p.vx * 0.22, vy: -0.35, life: 0.48, t: 0, color: Math.random() < .5 ? '255,232,146' : '255,255,255', size: 0.045, g: 0, drag: 1.2 });
        }
        if (b.knock > 0) tag(R, ctx, '被击退', p.x, p.y + 2.3, '#ffd0a8', 0.9);
        if (b.stun > 0) tag(R, ctx, '震麻了', p.x, p.y + 2.3, '#ffb36a', 0.95);
        if (b.slip > 0) tag(R, ctx, '滑倒！', p.x, p.y + 2.3, '#ffd84a', 0.95);
        if (b.bugged > 0) tag(R, ctx, 'BUG · 卡顿', p.x, p.y + 2.3, '#bfe8ff', 0.9);
        if (b.margin > 0) tag(R, ctx, '爆仓！', p.x, p.y + 2.3, '#ff4d6d');
        if (b.taolao > 0) tag(R, ctx, '被套牢', p.x, p.y + 2.3, '#ff7aa8', 0.9);
        if (b.lag > 0) tag(R, ctx, '押错 · 卡顿', p.x, p.y + 2.3, '#ff8a95', 0.9);
        if (b.gravOn > 0) { // 重力换班开着：脚下一圈紫色引力环
          const [X, Y] = W(R, p.x, p.y + 0.05);
          ctx.save(); ctx.strokeStyle = 'rgba(159,180,255,0.75)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = t * 20;
          ctx.beginPath(); ctx.ellipse(X, Y, k * 0.5, k * 0.14, 0, 0, TAU); ctx.stroke(); ctx.restore();
          tag(R, ctx, '重力翻转 · 耗能', p.x, p.y + 2.45, '#ffe27a', 0.9);
        }
        if (cnt.streak >= 2 && p.kit && p.passive === 'liansha') tag(R, ctx, '🔥 ' + cnt.streak + ' 连杀', p.x, p.y + 2.75, '#ffb347', 0.95);
        if (!yoyoBusy && cnt.recall && !cnt.recall.done && humans.includes(p.idx)) { // 箭头按屏幕方向画：反向移动 = 网向 -ref，换算到屏幕是 -ref·dir
          tag(R, ctx, '再按回收 · +6', p.x, p.y + 2.3, colOf('jixie'), 0.9);
        }
        if (b.shoushi > 0&&!yoyoBusy&&!cnt.recall) tag(R, ctx, '收招', p.x, p.y + 2.3, '#b8ffde', 0.8);

        if (b.tripped > 0) tag(R, ctx, '绊到了', p.x, p.y + 2.3, '#ff8a95', 0.9);
        if (b.prone > 0) tag(R, ctx, '起身中', p.x, 0.9, '#ffb199', 0.9);
      }
      // 角度标尺：本机玩家（小红）看到击球点到网带的参考线
      for (const i of humans) {
        const p = m.players[i];
        if (!p || !p.kit || p.passive !== 'biaochi' || !s.live || s.ctl || s.lastHitter === i || p.side * s.x < 0.2) continue;
        const dy = C.NET_H + 0.05 - s.y, ang = Math.atan2(dy, Math.abs(s.x));
        const col = ang < -0.12 ? '#ff6a52' : ang < 0.12 ? '#5fd0ff' : '#7dffb0';
        const [X, Y] = W(R, s.x, s.y), [NX, NY] = W(R, 0, C.NET_H + 0.05);
        ctx.save(); ctx.setLineDash([8, 5]); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(NX, NY); ctx.stroke(); ctx.restore();
      }
    },

    // ---------------- 屏幕层 ----------------
    aim(R,ctx,m,o) {
      sketchLabels(ctx,m,(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc}));
      sketchShadow(ctx,m,o,(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc}),false);
      const project=(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc});
      moonLanding(ctx,m,o,project);
      for(const a of o.skillAims||[]){
        const p=m.players[a.player];if(!p||a.cancelled)continue;
        if(YY.deviceGhost(a.id)){
          positionGhost(ctx,YY.skillPlacementPreview(m,p,a.id,a.aim),p,m,project,R.time,false,R.H*.18);continue;
        }
        const v=YY.skillVector(a.id,a.aim),color=colOf(a.id);
        const pv=YY.skillPreview(m,p,a.id,v);
        if(pv){previewDraw(R,ctx,pv,color);continue;}
        const x=p.x+p.dir*.25,y=p.y+1.35,target={x:x+p.dir*v.x*3.8,y:Math.max(.25,y+v.y*3.8)};
        const a0=project(x,y),a1=project(target.x,target.y);
        ctx.save();ctx.setLineDash([6,5]);
        stem(ctx,a0.x,a0.y,(a0.x+a1.x)/2,(a0.y+a1.y)/2,a1.x,a1.y,color,2);
        ctx.setLineDash([]);oval(ctx,a1.x,a1.y,R.sc*.20,R.sc*.20,null,color,2);ctx.restore();
      }
    },
    // 自抛之后：本机小红看到最佳扣杀点
    tossHint(R, ctx, m, humans) {
      const s = m.shuttle, pr = m.pred;
      if(s.live&&!s.ctl&&s.tossSkill==='youyou'&&humans.includes(s.selfToss)){const p=m.players[s.selfToss];tag(R,ctx,'接回了 · 自己挥拍',p.x,p.y+2.7,'#b8ffde',.9);return;}
      if (!s.live || s.ctl || s.tossSkill!=='zipao' || !humans.includes(s.selfToss) || !pr || !pr.pts) return;
      const p = m.players[s.selfToss], el = (m.time || 0) - (pr.t0 ?? m.time ?? 0);
      const pt = pr.pts.find(q => q.t > el && q.vy < 0 && q.y < p.y + C.SHOULDER + 1.1 + (p.onGround ? 0.9 : 0));
      if (!pt) return;
      const [X, Y] = W(R, pt.x, pt.y), k = R.sc, u = 0.5 + 0.5 * Math.sin(R.time * 10);
      ctx.save(); ctx.strokeStyle = `rgba(255,176,46,${0.6 + 0.4 * u})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X, Y, k * (0.2 + 0.05 * u), 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X - k * .3, Y); ctx.lineTo(X - k * .12, Y); ctx.moveTo(X + k * .12, Y); ctx.lineTo(X + k * .3, Y); ctx.moveTo(X, Y - k * .3); ctx.lineTo(X, Y - k * .12); ctx.moveTo(X, Y + k * .12); ctx.lineTo(X, Y + k * .3); ctx.stroke(); ctx.restore();
      tag(R, ctx, p.onGround ? '起跳扣杀点' : '扣！', pt.x, pt.y + 0.5, '#ffb02e', 0.95);
    },
    screen(R, ctx, m) {
      const s = m.shuttle;
      if (s.live && s.ctl && s.ctl.k === 'cradle') { ctx.fillStyle = 'rgba(120,255,170,0.06)'; ctx.fillRect(0, 0, R.W, R.H); }
    },

    // ---------------- 选手姿态：翻滚、飞扑、趴地 ----------------
    pose(R, ctx, p, look, m) {
      const b = p.buff || {}, k = R.sc;
      if(b.rollForm>0){
        const [x,y]=W(R,p.x,p.y+.54);
        plantArt(ctx,{k:'gardenForm',recipe:'roller'},x,y,k,R.time);return true;
      }
      return false;
    },
  };
  // 装置 → 所属技能（取颜色）
  const KIND_SKILL = {
    foot: 'yihan', drop: 'dishui', sign: 'qiandao', coin: 'jihui', crumbs: 'baozi', wokArc: 'huiguo',
    pole: 'shensuo', spin: 'xuanpai', yoyo: 'youyou', ghost: 'shuizhong', afterimg: 'jindou', appoint: 'yueqiu', star: 'yekong', wind: 'fengkou', board: 'fanshe',
    moon: 'yueliang', gate: 'xingmen', vine: 'dangteng', mini: 'haomao', cone: 'biaozhi',
    clone: 'fuzhi', cloneFx: 'fuzhi', cloneHop: 'fuzhi', relayArc: 'jieli', dirty: 'zangshu', dirtyPop: 'zangshu', dirtyHop: 'zangshu', pool: 'chaolai', ripplePool: 'chaolai', ribbon: 'hongxian', bunFly: 'baozi', wall: 'diban', steam: 'diban', guide: 'pingyi', lineFlash: 'pingyi', pane: 'shuangji', iceShard: 'shuangji', replace: 'yati', replaceHit: 'yati',
    coins: 'jihui', packet: 'jiepan', chips: 'ganggan', jail: 'jihui', jetStep: 'jihui', suitShield: 'jihui', jetBoost: 'jihui', surge: 'tongyin', whirl: 'yuyue', splash: 'jingxiang', rewind: 'huichao', gale: 'yuyue', quake: 'diban', peel: 'haomao',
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
  // 新角色的装置以不同轮廓表达状态，低画质与联机端共用这些矢量。
  const nGround=FX.ground,nAir=FX.air,nTop=FX.top;
  const nc=e=>YY.SKILLS[e.sid]?.color||({springReady:'#64d7c6',splitBurst:'#a7f4df',curveFx:'#a7f4df',returnSeal:'#f09881'}[e.sid])||'#e9b866';
  FX.ground=function(R,g,m,o,dt){nGround.call(this,R,g,m,o,dt);
    for(const e of m.ents||[]){if(e.k!=='newskill')continue;const k=R.sc,c=nc(e),[x,y]=W(R,e.x,0);g.save();g.strokeStyle=c;g.fillStyle=c;g.lineWidth=2;
      if(e.sid==='jibei'){
        const h=e.height||0,top=R.sy(h),w=k*1.15;
        floorOval(R,g,e.x,1.25,'#402b1944','#d3a15e88',1);
        g.fillStyle='#65482e';g.strokeStyle='#b78a53';g.beginPath();g.moveTo(x-w,y);g.lineTo(x-w*.88,top+5);g.lineTo(x+w*.88,top+5);g.lineTo(x+w,y);g.closePath();g.fill();g.stroke();
        for(let i=-3;i<=3;i++){const xx=x+i*w*.25;g.strokeStyle='#f3d69c';g.lineWidth=k*.055;g.beginPath();g.moveTo(xx,y-2);g.quadraticCurveTo(xx-k*.12,top+(y-top)*.5,xx,top+7);g.stroke();g.fillStyle='#d7b47d';g.beginPath();g.ellipse(xx,top+5,k*.095,k*.055,0,0,TAU);g.fill();}
        g.fillStyle='#e8ce9a';g.strokeStyle='#fff0c8';g.lineWidth=2;g.beginPath();g.ellipse(x,top,w,k*.16,0,0,TAU);g.fill();g.stroke();
        g.strokeStyle='#8c663d';g.lineWidth=1.2;for(let i=0;i<3;i++){g.beginPath();g.ellipse(x,top,w*(.3+i*.23),k*(.05+i*.035),0,0,TAU);g.stroke();}
        timer(R,g,e.x,h+.2,.16,e.t/e.T,c);tag(R,g,(e.raised?'高台 1.25m':'降台接低球')+' · '+Math.ceil(e.t)+'s',e.x,h+.55,c);
      }
      if(['fossilFx','splitBurst'].includes(e.sid)){g.globalAlpha=clamp(e.t/.4,0,1);floorOval(R,g,e.x,.4+e.age*2,null,c,3);}
      g.restore();
    }
  };
  FX.air=function(R,g,m,o,dt){nAir.call(this,R,g,m,o,dt);
    for(const e of m.ents||[]){if(e.k!=='newskill')continue;const p=m.players[e.o];if(!p)continue;const k=R.sc,c=nc(e),[x,y]=W(R,p.x,p.y+1.2),d=R.sx(p.x+p.dir)>x?1:-1;g.save();g.strokeStyle=c;g.fillStyle=c;g.lineWidth=Math.max(1.5,k*.025);
      if(e.sid==='yimo'){
        const beat=Math.sin((R.time||0)*9),span=e.boost?1.55:1.35;
        g.save();g.globalAlpha=.95;g.strokeStyle='#f9dd9c';g.lineWidth=2;
        for(const side of[-1,1]){
          const elbowX=x+side*k*.48,elbowY=y-k*(.42+beat*.12),tipX=x+side*k*span,tipY=y-k*(.2+beat*.24);
          g.fillStyle='#ae6c36bb';g.beginPath();g.moveTo(x,y+k*.15);g.quadraticCurveTo(elbowX,elbowY-k*.2,tipX,tipY);g.lineTo(elbowX,y+k*.33);g.closePath();g.fill();g.stroke();
          for(let i=0;i<9;i++){const u=i/9,fx=elbowX+(tipX-elbowX)*u,fy=elbowY+(tipY-elbowY)*u,len=k*(.5-.25*u);g.fillStyle=i%2?'#e2a94f':'#ffdd91';g.beginPath();g.moveTo(fx,fy);g.quadraticCurveTo(fx+side*k*.12,fy+len*.4,fx-side*k*.08,fy+len);g.quadraticCurveTo(fx-side*k*.14,fy+len*.5,fx-side*k*.1,fy+.02);g.closePath();g.fill();g.stroke();}
          g.strokeStyle='#fff5d7';g.beginPath();g.moveTo(x,y);g.lineTo(elbowX,elbowY);g.lineTo(tipX,tipY);g.stroke();
        }
        // Streamlined tail fan and three bright fossil marks identify the boosted flight.
        for(let i=-1;i<=1;i++){g.fillStyle='#e0ad60';g.beginPath();g.moveTo(x-d*k*.15,y+k*.2);g.lineTo(x-d*k*(.55+i*.12),y+k*(.85+i*.1));g.lineTo(x-d*k*.4,y+k*.25);g.closePath();g.fill();}
        g.restore();tag(R,g,(e.boost?'化石猎航':'始祖鸟猎航')+' '+('◆'.repeat(e.n||0))+' · '+e.t.toFixed(1)+'s',p.x,p.y+2.7,c);
      }
      if(e.sid==='wingBurst'||e.sid==='diveFx'){
        g.globalAlpha=clamp(e.t/.5,0,1);for(let i=0;i<7;i++){const xx=x-d*k*(.2+i*.12+e.age),yy=y+(i-3)*k*.14;g.fillStyle=i%2?'#f9d88c':'#c98d40';g.beginPath();g.ellipse(xx,yy,k*.16,k*.035,-.5*d,0,TAU);g.fill();}g.globalAlpha=1;
      }
      if(e.sid==='weichui'||e.sid==='tailFx'){
        const u=e.sid==='weichui'?clamp(e.age/.6,0,1):e.charge,angle=e.sid==='weichui'?2.6+u*.5:-1.4+e.age*10;
        let px=x,py=y;for(let i=1;i<=7;i++){const a=angle-i*.1,xx=x+Math.cos(a)*k*i*.25*d,yy=y+Math.sin(a)*k*i*.17;g.beginPath();g.moveTo(px,py);g.lineTo(xx,yy);g.stroke();g.fillStyle='#f7e8c2';g.beginPath();g.arc(xx,yy,k*(i===7?.2:.05),0,TAU);g.fill();g.stroke();px=xx;py=yy;}
        if(e.sid==='weichui'){timer(R,g,p.x,p.y+2.3,.3,u,c);tag(R,g,'骨尾 '+(u>=1?'就绪':'蓄力')+' · 普通击球触发',p.x,p.y+2.85,c);}
      }
      if(e.sid==='jieli_jump'){
        const phase=p.cnt?.nv?.turnAngle??TAU*clamp(e.age/.78,0,1);
        const fade=clamp(1-e.age/1.3,0,1);
        for(let i=0;i<3;i++){g.globalAlpha=fade*(.65-i*.16);g.beginPath();g.ellipse(x,y+k*(.38-i*.22),k*(.62+i*.08),k*.14,0,phase-i*.65,phase-i*.65+Math.PI*1.25);g.stroke();}
        if(R.quality!==0&&fade>.15){const ghost={...p,x:p.x-(p.vx||0)*.035,y:Math.max(0,p.y-(p.vy||0)*.025)};g.globalAlpha=.12*fade;R.drawCharAt(g,ghost,R.lookOf(m,p.idx),{...R.charOpts(ghost,m,{mood:'play'}),flat:'#a7f4df'});}
      }
      if(e.sid==='dianbu'&&p.cnt?.nv?.movePose?.w>.1){
        const vx=p.vx||0;g.globalAlpha=.4;for(let i=1;i<=3;i++){g.beginPath();g.moveTo(x-d*k*.18,y+k*(.8-i*.12));g.lineTo(x-vx*k*(.035+i*.025),y+k*(.8-i*.12));g.stroke();}g.globalAlpha=1;
      }
      if(e.sid==='dianbu'){floorOval(R,g,p.x,.65,null,c,1.5);timer(R,g,p.x,.2,.2,e.t/e.T,c);}
      if(e.sid==='bianpai'){
        const sign=e.mode>0?-1:1;g.lineWidth=2;
        g.beginPath();g.moveTo(x+d*k*.4,y-k*.18);g.quadraticCurveTo(x+d*k*.95,y-sign*k*.55,x+d*k*1.02,y+sign*k*.38);g.stroke();
        g.beginPath();g.moveTo(x+d*k*.87,y+sign*k*.22);g.lineTo(x+d*k*1.02,y+sign*k*.38);g.lineTo(x+d*k*1.14,y+sign*k*.2);g.stroke();
        for(let i=0;i<e.n;i++){g.beginPath();g.arc(x+d*k*(.5+i*.2),y+k*.52,2.3,0,TAU);g.fill();}
      }
      if(FX.officeSkill(e.sid)){
        FX.officeReady(g,e,x,y-k*.58,clamp(k/38,.72,1.15));
        FX.officeCast(g,e,x+d*k*.25,y,clamp(k/38,.72,1.15),d);
      }
      if(e.sid==='returnSeal')FX.officeSeal(g,x+d*k*.22,y-k*.18,clamp(k/38,.75,1.15),e.age,e.combo);
      if(['curveFx'].includes(e.sid)){
        g.globalAlpha=clamp(e.t/.5,0,1);g.beginPath();g.arc(x,y,k*(.35+e.age),-.8,2.5);g.stroke();
      }
      if(FX.filmSkill(e.sid))FX.filmReady(g,e,x,y-k*.66,clamp(k/38,.72,1.16));
      g.restore();
    }
  };
  const officeIds=['tongqin','gongwei','jiaban'];
  FX.officeSkill=id=>officeIds.includes(id);
  FX.officeReady=function(g,e,x,y,k){
    const i=officeIds.indexOf(e.sid),c=YY.SKILLS[e.sid].color;
    g.save();g.translate(x+(i-1)*k*22,y);g.scale(k,k);
    g.fillStyle='#142d38ee';g.strokeStyle=c+'a0';g.lineWidth=.75;
    YY.rr(g,-9,-11,18,23,3);g.fill();g.stroke();
    YY.SkillIcons?.draw(g,e.sid,0,-2.5,14,c);
    for(let j=0;j<2;j++){g.fillStyle=j<e.n?c:'#38515e';YY.rr(g,-6+j*7,6,5,2.6,1);g.fill();}
    g.globalAlpha=.55;g.fillStyle=c;g.fillRect(-6,10,12*clamp(e.t/e.T,0,1),.8);g.restore();
  };
  FX.officeCast=function(g,e,x,y,k,dir=1){
    const u=clamp(e.age/.62,0,1);if(u>=1)return;
    const c=YY.SKILLS[e.sid].color;
    g.save();g.translate(x+dir*u*12,y-8*Math.sin(Math.PI*u));g.scale(k,k);g.globalAlpha*=Math.sin(Math.PI*u)*.88;
    if(e.sid==='tongqin'){
      g.strokeStyle=c;g.lineWidth=1.5;g.beginPath();g.arc(0,0,10+u*8,-2.7,-.2);g.stroke();
      g.beginPath();g.moveTo(dir*6,-11);g.lineTo(dir*1,-15);g.lineTo(dir*7,-18);g.stroke();
    }else{
      g.rotate(dir*(u-.5)*.7);
      const w=e.sid==='jiaban'?12:7;
      g.fillStyle='#fff8e9';g.strokeStyle='#9ebfbb';g.lineWidth=.8;
      g.beginPath();g.moveTo(dir*12,0);g.lineTo(-dir*10,-w);g.lineTo(-dir*4,0);g.lineTo(-dir*10,w);g.closePath();g.fill();g.stroke();
      g.strokeStyle='#d0b77f';g.beginPath();g.moveTo(dir*12,0);g.lineTo(-dir*4,0);g.stroke();
    }g.restore();
  };
  FX.officeSeal=function(g,x,y,k,age,combo){
    const u=clamp(age/.55,0,1);if(u>=1)return;
    g.save();g.translate(x,y-9*u);g.rotate(-.16+.06*u);g.scale(k*(1.15+.25*Math.sin(Math.PI*u)),k*1.25);
    g.globalAlpha*=Math.min(1,u*10)*(1-u)*.9;
    g.fillStyle='#301f28df';g.strokeStyle=combo?'#ffe3b1':'#f9a08a';g.lineWidth=1.1;
    YY.rr(g,-15,-9,30,18,2);g.fill();g.stroke();
    g.strokeStyle='#d46c59';g.lineWidth=.65;g.strokeRect(-12.5,-6.5,25,13);
    g.font=YY.canvasFont(10, 800);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe8d5';g.fillText('退回',0,.7);
    g.restore();
  };
  FX.officePulse=function(g,p,x,y,k,now){
    const st=p.cnt?.nv,age=now-(st?.dispatchAt??-99);if(age<0||age>.38)return;
    const a=1-age/.38;
    g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=a*.62;g.strokeStyle='#f4cca1';g.lineWidth=1.5;
    g.beginPath();g.arc(0,0,7+age*27,-1.5,.8);g.stroke();
    for(const side of[-1,1]){g.beginPath();g.moveTo(side*(20-age*24),-4);g.lineTo(side*(14-age*16),0);g.lineTo(side*(20-age*24),4);g.stroke();}
    g.restore();
  };
  // Faceted paper, shared by the native canvas and both court projections.
  // The cork remains at the origin; decorative wings never move the hitbox.
  FX.paperBody=function(g,x,y,angle,k,state,flight){
    const wing=state.wing,span=(flight.paper.dart?.28:.5)+wing*2.25,bank=.08*Math.sin((x+y)*.04)*wing;
    g.save();g.translate(x,y);g.rotate(angle+bank);g.scale(k,k);
    const face=(pts,fill,stroke='#f9f5e7')=>{
      g.beginPath();for(let i=0;i<pts.length;i++)i?g.lineTo(...pts[i]):g.moveTo(...pts[i]);g.closePath();
      g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=.075;g.stroke();}
    };
    const wake=g.createLinearGradient(-7,0,.2,0);wake.addColorStop(0,'#8bdad900');wake.addColorStop(1,flight.paper.dart?'#8bdad955':'#f1d8a145');
    face([[.15,0],[-6.4,-.12],[-2.2,-.52],[-.5,-.2]],wake,null);
    g.save();g.globalAlpha*=.23;face([[.1,.22],[-1.9,span+.22],[-1.24,.32]],'#0b1d30',null);g.restore();
    face([[.23,0],[-1.95,-span],[-1.38,-.08]],'#fffaf0');
    face([[.23,0],[-1.38,.11],[-1.95,span]],'#cbded8');
    face([[.23,0],[-1.8,0],[-1.38,.11]],'#6b9a9d','#d8f2eb');
    face([[.23,0],[-1.38,-.08],[-1.8,0]],'#e7dec5','#fff4d3');
    g.strokeStyle='#84a9a6';g.lineWidth=.045;g.beginPath();g.moveTo(-.2,-.05);g.lineTo(-1.7,-span*.72);g.moveTo(-.2,.05);g.lineTo(-1.7,span*.72);g.stroke();
    if(wing>.22){
      g.save();g.globalAlpha*=wing*.65;g.strokeStyle='#607d83';g.lineWidth=.038;
      for(const side of[-1,1])for(let i=0;i<3;i++){const yy=side*(.38+i*.18);g.beginPath();g.moveTo(-1.44,yy);g.lineTo(-1.12+i*.08,yy*.76);g.stroke();}
      g.restore();
    }
    if(flight.office&YY.OFFICE_FLIGHT.return){g.fillStyle='#d16c5b';g.fillRect(-1.2,-.15,.25,.3);g.strokeStyle='#ffe8cb';g.lineWidth=.035;g.strokeRect(-1.16,-.11,.17,.22);}
    const cork=g.createRadialGradient(-.06,-.06,0,0,0,.21);cork.addColorStop(0,'#fffce7');cork.addColorStop(1,'#d7b681');
    g.fillStyle=cork;g.beginPath();g.arc(0,0,.2,0,TAU);g.fill();g.strokeStyle='#fff6d5';g.lineWidth=.045;g.stroke();
    g.restore();
  };
  const filmIds=['sanbu','yipai','jingmo'];
  FX.filmSkill=id=>filmIds.includes(id);
  FX.filmReady=function(g,e,x,y,k){
    const i=filmIds.indexOf(e.sid),c=YY.SKILLS[e.sid].color;
    g.save();g.translate(x+(i-1)*k*23,y);g.scale(k,k);
    g.fillStyle='#142238e8';g.fillRect(-9,-10,18,22);
    YY.SkillIcons?.draw(g,e.sid,0,-2,13,c);
    if(e.sid==='yipai'&&e.mode){
      g.strokeStyle='#f7e4b4';g.lineWidth=1.3;g.beginPath();
      g.moveTo(-2,6-e.mode*2);g.lineTo(0,6+e.mode*2);g.lineTo(2,6-e.mode*2);g.stroke();
    }
    for(let j=0;j<2;j++){g.fillStyle=j<e.n?c:'#3e4b60';g.fillRect(-6+j*7,9,5,1.6);}
    g.restore();
  };
  FX.filmMeter=function(g,p,x,y,k,now){
    const st=p.cnt?.nv||{},lit=st.filmFlash>now;
    g.save();g.translate(x,y);g.scale(k,k);
    for(let i=0;i<2;i++){
      const u=-10+i*11;
      g.fillStyle=lit?'#ffe9b1':(st.frames||0)>i?'#c8d9ef':'#23334b';
      g.strokeStyle='#8faac6';g.lineWidth=.75;g.fillRect(u,-3,8,6);g.strokeRect(u,-3,8,6);
      g.fillStyle='#293b52';for(const dx of [1,5])g.fillRect(u+dx,-2.25,1.4,1.1);
    }
    g.restore();
  };
  FX.filmBall=function(g,m,project,k){
    const s=m.shuttle,f=s.nf,slow=m.ents.find(e=>e.sid==='sanbu'&&e.active),bits=YY.FILM_EDIT;
    if(!s.live||s.hide||s.veil>0||s.ctl||(!slow&&!f?.edit)||!bits)return;
    const a=project(s.x,s.y,s.z||0);
    const b=project(s.x+s.vx*.03,s.y+s.vy*.03,(s.z||0)+(s.vz||0)*.03);
    g.save();g.translate(a.x,a.y);g.scale(k,k);g.lineWidth=1.6;
    if(slow){
      const life=clamp((slow.until-m.time)/1.45,0,1),w=16+3*life;
      g.strokeStyle='#aed5ff';g.lineCap='round';
      for(const dx of [-1,1])for(const dy of [-1,1]){
        g.beginPath();g.moveTo(dx*w,dy*(w-7));g.lineTo(dx*w,dy*w);g.lineTo(dx*(w-7),dy*w);g.stroke();
      }
      g.globalAlpha=.66;g.beginPath();g.moveTo(-10,w+5);g.lineTo(-10+20*life,w+5);g.stroke();g.globalAlpha=1;
    }
    if(f?.edit){
      g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      if(f.edit&bits.replay){
        g.strokeStyle='#efdeab';g.globalAlpha=.76;g.strokeRect(-16,-6,11,12);
        g.beginPath();for(const y of [-4,4]){g.moveTo(-14,y);g.lineTo(-12,y);g.moveTo(-9,y);g.lineTo(-7,y);}g.stroke();
      }
      if(f.edit&bits.cut){
        const rate=YY.editCutRate(f,m.time),shift=rate>1?9:5;
        g.strokeStyle='#8fd9ff';g.lineWidth=rate>1?2.1:1.4;
        for(let i=0;i<(rate>1?3:2);i++){
          const x=-20-i*shift;g.globalAlpha=.92-i*.24;g.beginPath();
          g.moveTo(x-4,-5);g.lineTo(x,0);g.lineTo(x-4,5);g.stroke();
        }
      }
    }
    g.restore();
  };
  FX.top=function(R,g,m,o,dt){nTop.call(this,R,g,m,o,dt);
    const f=m.shuttle.nf;
    if(f&&(f.spin||f.curve||f.dive)&&m.shuttle.live){const [x,y]=W(R,m.shuttle.x,m.shuttle.y),k=R.sc;g.save();g.strokeStyle=f.curve?'#80e6cf':'#b6d5ff';g.lineWidth=2;
      if(f.dive){g.strokeStyle=f.dive===2?'#ffb04f':'#ffe5a8';const d=m.shuttle.vx>0?1:-1;g.lineWidth=f.dive===2?3:2;for(let i=0;i<3;i++){g.beginPath();g.moveTo(x-d*k*(.2+i*.2),y-(i-1)*5);g.lineTo(x-d*k*(.8+i*.2),y-(i-1)*10);g.stroke();}}
      if(f.curve||f.spin){const dir=Math.sign(m.shuttle.vx)||1;for(let i=0;i<3;i++){g.globalAlpha=.7-i*.18;g.beginPath();g.ellipse(x-dir*k*i*.2,y+Math.sin(m.time*22-i)*k*.06,k*(.17+i*.035),k*.1,m.time*8-i*.7,.3,TAU*.86);g.stroke();}}

      g.restore();
    }
    FX.filmBall(g,m,(x,y)=>{const a=W(R,x,y);return{x:a[0],y:a[1]};},clamp(R.sc/38,.72,1.22));
    for(const p of m.players){const st=p.cnt?.nv||{};
      if(p.kit?.passive==='shihua'){const [x,y]=W(R,p.x,p.y+2.3);g.save();for(let i=0;i<3;i++){g.fillStyle=(st.samples||0)&(1<<i)?'#f8d38d':'#463b2e';g.fillRect(x-18+i*13,y,9,5+i*3);}g.restore();}
      if((st.spin||0)>0){const [x,y]=W(R,p.x-p.dir*.45,p.y+1);g.save();g.strokeStyle='#a7f4df';g.lineWidth=2.5;for(let i=0;i<st.spin;i++){g.beginPath();g.arc(x,y,R.sc*(.16+i*.09),-.7,2.8);g.stroke();}g.restore();}
      if(p.kit?.passive==='gongxiu'&&m.skillsOn){const[x,y]=W(R,p.x+p.dir*.25,p.y+1.35);FX.officePulse(g,p,x,y,clamp(R.sc/38,.72,1.2),m.time);}
      if(p.kit?.passive==='lvyue'&&m.skillsOn){const[x,y]=W(R,p.x-p.dir*.48,p.y+.45);FX.filmMeter(g,p,x,y,clamp(R.sc/38,.72,1.2),m.time);}
    }
  };

  // Club visuals share projections between 2D and 3D and never mutate match state.
  FX.clubRecall=function(g,shadow,project){
    const q=project(shadow.x,shadow.y+2.16,shadow.z||0),label='闪回 '+shadow.t.toFixed(1)+'秒';
    const size=clamp(Math.round(q.k*.21),10,12),h=size+7;
    g.save();g.globalAlpha*=clamp(shadow.t/.28,0,1);
    g.font=YY.canvasFont(size,700);g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(label).width+12;
    YY.rr(g,q.x-w/2,q.y-h/2,w,h,h/2);
    g.fillStyle='#2a1d31ed';g.fill();g.strokeStyle='#d694b4';g.lineWidth=1;g.stroke();
    g.fillStyle='#ffe3ef';g.fillText(label,q.x,q.y+.5);g.restore();
  };
  FX.clubPlayer=function(g,p,x,y,scale,time,viewer=null){
    const st=p.cnt?.club;if(!st)return;
    const list=Object.entries(st.ready||{}).filter(([id,e])=>e.t>0&&(id!=='liubai'||!st.silhouette));
    g.save();g.translate(x,y);g.scale(scale,scale);
    list.forEach(([id,e],i)=>{
      const sk=YY.SKILLS[id],cx=(i-(list.length-1)/2)*83;
      const label=id==='luokuan'?(e.mode==='net'?'贴网':'压线'):id==='kongjie'?(e.t<=YY.sunClockWindow(e)?'压哨绝杀':e.t.toFixed(1)+'s · 强投'):id==='kuorong'?e.height+'m':id==='ouzhou'?(e.second?'可换手'+(e.steps>1?' ×2':''):'切入'):id==='rongzai'?'接球反压':id==='gongdan'?'托球余 '+e.n+' 次':id==='feibai'?'藏羽余 '+e.n+' 拍':id==='lingxin'?'余 '+e.n+' 拍':'下一拍';
      g.fillStyle='#101b2bea';YY.rr(g,cx-40,-13,80,29,8);g.fill();
      g.strokeStyle=e.hot?'#ffd681':sk.color;g.lineWidth=e.hot||id==='kongjie'&&e.t<=YY.sunClockWindow(e)?2:1;g.stroke();
      YY.SkillIcons?.draw(g,id,cx-27,0,17);
      g.font=YY.canvasFont(10, 600);g.textAlign='left';g.textBaseline='middle';g.fillStyle=sk.color;g.fillText(sk.short,cx-14,-4);
      g.font=YY.canvasFont(9);g.fillStyle='#e5e9df';g.fillText(label,cx-14,7);
      g.fillStyle=sk.color;g.fillRect(cx-31,14,62*clamp(e.t/sk.dur,0,1),1.5);
    });
    const meter=st.inkBlind?.t>0?'墨涌致盲 '+st.inkBlind.t.toFixed(1)+'s':st.overload?.n>0?'过载 '+st.overload.n+' 拍':st.cache?'缓存 '+st.cache:null;
    if(meter){g.font=YY.canvasFont(10, 600);g.textAlign='center';g.fillStyle=st.overload?'#ffae7e':'#c7e6db';g.fillText(meter,0,list.length?29:0);}
    if(p.kit?.passive==='moyun'){
      const y=list.length?43:16,charges=YY.clubInkCharges(p),n=charges?2:st.inkCount||0;
      for(let i=0;i<2;i++){g.fillStyle=i<n?'#cbd2ed':'#243246';g.strokeStyle='#a8b4ce';g.lineWidth=.8;g.beginPath();g.moveTo(-12+i*12,y-5);g.bezierCurveTo(-19+i*12,y+3,-7+i*12,y+7,-12+i*12,y-5);g.fill();g.stroke();}
      g.textAlign='left';g.fillStyle='#dae0f2';g.font=YY.canvasFont(9, 600);g.fillText(charges>1?'下拍附墨 ×'+charges:charges?'下拍附墨':'墨涌 '+n+'/2',15,y+1);
    }
    if(p.kit?.passive==='qiuyou'){
      const y=list.length?-31:9;g.font=YY.canvasFont(9, 600);g.textAlign='center';
      ['突破','空接','节奏'].forEach((label,i)=>{const on=st.hot||(st.styleBits||0)&(1<<i);g.fillStyle=on?'#eeb86b':'#283342';YY.rr(g,-48+i*34,y-8,31,17,4);g.fill();g.fillStyle=on?'#261d13':'#9babb8';g.fillText(label,-32+i*34,y+1);});
      if(st.hot){g.fillStyle='#ffe2a3';g.font=YY.canvasFont(10, 700);g.fillText('热手 · 下一招强化',0,y-17);}
      else{g.fillStyle='#f3d8b2';g.font=YY.canvasFont(9);g.fillText('稳定回球 '+(st.possessions||0)+'/3',0,y-17);}
      if(st.drive?.t>0||st.rebound?.t>0){g.fillStyle='#ffe6b4';g.fillText(st.rebound?'篮板补拍 · 94%':'突破回球 · 86%',0,y-32);}
    }
    const mirage=p.cnt?.mirage;
    if(mirage){
      g.textAlign='center';g.font=YY.canvasFont(10, 600);
      const active=Object.entries(mirage.ready||{}).filter(([,e])=>e.t>0);
      active.forEach(([id,e],i)=>{const cx=(i-(active.length-1)/2)*91;g.fillStyle='#102736ed';YY.rr(g,cx-43,-13,86,30,8);g.fill();g.strokeStyle='#83dce9';g.lineWidth=1;g.stroke();g.fillStyle='#c5f5fc';g.fillText(YY.SKILLS[id].short+(id==='jingxiang'?' ×'+e.n:id==='meida'&&e.warm>0?'准备中':'待命'),cx,-2);g.fillStyle='#8eb9c7';g.font=YY.canvasFont(9);g.fillText(id==='jingxiang'&&viewer===p.idx?YY.mirageAimLabel(e.aim):e.t.toFixed(1)+'s',cx,10);});
      const y=active.length?-24:6;g.fillStyle='#b7f5ff';g.font=YY.canvasFont(10, 600);g.fillText('折影 '+(mirage.focus||0)+'/2'+(mirage.focus?' · 待接来球':''),0,y);
      if(mirage.follow>0){g.fillStyle='#e6fcff';g.fillText('真球补拍 · 88%',0,y-16);}
    }
    g.restore();
  };
  // 云衡 · 天空迷雾：多层次体积云幕 + 银青光晕雾线 + 下沉强化态（2D/3D 共享真实高度线）
  FX.clubFog=function(g,m,p,e,project,spatial){
    const side=-p.side,H=m.halfOf(1-p.idx),h=e.height,age=Math.max(0,m.time-(e.at??m.time-1));
    const fade=clamp(age/.35,0,1)*clamp(e.t/.55,0,1),clock=m.time*.22,low=e.lowered;
    const mist=(x,y,z,rx,ry,alpha,tone)=>{
      const q=project(x,y,z);g.save();g.translate(q.x,q.y);g.scale(q.k*rx,q.k*ry);
      const fill=g.createRadialGradient(-.18,-.1,.06,0,0,1);
      fill.addColorStop(0,`rgba(${tone},${alpha})`);
      fill.addColorStop(.52,`rgba(${tone},${alpha*.55})`);
      fill.addColorStop(1,`rgba(${tone},0)`);
      g.fillStyle=fill;g.fillRect(-1,-1,2,2);g.restore();
    };
    g.save();g.globalAlpha*=fade;
    // 1. 三层视差体积云盖：顶层深暮云影 -> 中层银蓝滚云 -> 底层透光青白雾腹
    for(let layer=0;layer<3;layer++)for(let i=0;i<8;i++){
      const u=(i+.5)/8,drift=Math.sin(clock*(1+layer*.35)+i*1.1+layer*2)*.24;
      const x=side*(.22+u*(H-.44)+drift*.35),sway=Math.sin(clock*1.2+layer*1.8+i*.9);
      const y=h+.24+layer*.62+sway*.09,z=spatial?Math.sin(i*1.65+layer*1.1)*1.8:0;
      const edgeFade=1-Math.abs(u-.5)*.38;
      const opacity=(layer===0?(spatial?.52:.44):layer===1?(spatial?.38:.32):(spatial?.28:.24))*edgeFade;
      const tone=layer===0?(low?'148,208,224':'162,196,218'):layer===1?'134,166,198':'94,122,158';
      mist(x,y,z,spatial?1.75:.82+(i%3)*.15,(spatial?.46:.34)+layer*.14,opacity,tone);
      if(spatial)mist(x,y+.14,-z,1.5,.38+layer*.12,opacity*.68,tone);
      // 底层云腹珍珠高光
      if(layer===0)mist(x,y+.08,z,spatial?.95:.56,.14,.22,low?'214,250,255':'228,242,248');
    }
    // 2. 横向游走的云丝与高空雾纱
    for(let i=0;i<5;i++){
      const base=h+.36+i*.34;g.beginPath();
      for(let j=0;j<=26;j++){
        const u=j/26,q=project(side*(.18+u*(H-.36)),base+Math.sin(u*8.5-clock*(1.1+i*.22)+i*1.3)*.11,spatial?Math.cos(i*1.4)*1.35:0);
        j?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);
      }
      g.strokeStyle=i%2?(low?'rgba(175,244,255,0.22)':'rgba(200,228,244,0.18)'):'rgba(235,248,255,0.24)';
      g.lineWidth=i===0?1.6:1.1;g.stroke();
    }
    // 3. 精准清晰的下沿雾线（柔光雾裙 + 银青发丝边界 + 垂丝微雾）
    const edge=(z,alpha,glowW)=>{
      g.beginPath();
      for(let i=0;i<=34;i++){const u=i/34,x=side*(.14+u*(H-.28)),q=project(x,h+Math.sin(u*9+clock*1.4)*.024,z);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}
      if(glowW){g.strokeStyle=low?`rgba(130,236,255,${alpha*.38})`:`rgba(195,232,246,${alpha*.32})`;g.lineWidth=glowW;g.stroke();}
      g.strokeStyle=low?`rgba(196,250,255,${alpha})`:`rgba(222,242,250,${alpha})`;g.lineWidth=1.35;g.stroke();
    };
    edge(spatial?-2.55:0,.72,6);if(spatial)edge(2.55,.30,0);
    // 4. 清晰高度标牌（2D 放于对手半场前中段，避开右侧触屏按键；下沉至 1.95m 时亮起青蓝警示边）
    const q=project(spatial?side*(H-.5):side*2.15,h+.24,spatial?-2.6:0),txt=low?'雾线 '+h.toFixed(2)+'m · 下沉':'雾线 '+h.toFixed(2)+'m';
    g.font=YY.canvasFont(10, 700);g.textAlign='center';g.textBaseline='middle';
    const tw=g.measureText(txt).width+14;
    g.fillStyle=low?'rgba(10,36,52,0.86)':'rgba(12,28,44,0.78)';YY.rr(g,q.x-tw/2,q.y-9,tw,18,9);g.fill();
    g.strokeStyle=low?'rgba(148,242,255,0.72)':'rgba(196,226,242,0.45)';g.lineWidth=1;g.stroke();
    g.fillStyle=low?'#bdf8ff':'#e2f2fa';g.fillText(txt,q.x,q.y+.5);
    g.restore();
  };
  FX.clubTiming=function(g,m,project,viewer){
    if(!m.skillsOn||m.phase!=='rally')return;
    for(const p of m.players){
      if(viewer!=null&&viewer!==p.idx||p.kit?.passive!=='moyun'||YY.clubHintHidden?.(m,p.idx))continue;
      const cue=p.cnt?.club?.timing,s=m.shuttle;if(!cue||s.lastHitter===p.idx||!s.live||s.netHit||s.held||s.ctl||p.swing?.hit||p.cooldown>0)continue;
      const until=cue.pressAt-m.time;if(until<-.1||until>.55)continue;
      const q=project(cue.x,cue.y,cue.z),k=clamp(q.k/42,.75,1.25),ready=until<.045&&until>-.06,closing=clamp(until/.45,0,1);
      const color=ready&&cue.stable?'#d8f9d8':cue.stable?'#e4c8a2':'#aab6cf';
      g.save();g.translate(q.x,q.y);g.scale(k,k);g.globalAlpha=.9;g.strokeStyle=color;g.lineWidth=ready?2.3:1.3;
      g.beginPath();g.arc(0,0,10,0,TAU);g.stroke();g.globalAlpha=.62;g.beginPath();g.arc(0,0,10+closing*17,-Math.PI*.5,Math.PI*1.5);g.stroke();
      g.globalAlpha=1;for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beginPath();g.moveTo(Math.cos(a)*15,Math.sin(a)*15);g.lineTo(Math.cos(a)*19,Math.sin(a)*19);g.stroke();}
      const label=ready?(cue.stable?'挥拍':'站稳挥拍'):cue.stable?'等环合拢':'先稳住站位';
      g.font=YY.canvasFont(10, 600);g.textAlign='center';g.textBaseline='middle';const w=g.measureText(label).width+14;g.fillStyle='#102033dc';YY.rr(g,-w/2,24,w,18,8);g.fill();g.fillStyle=color;g.fillText(label,0,33);g.restore();
    }
  };
  FX.clubCourt=function(g,m,project,spatial){
    if(!m.skillsOn)return;
    const line=(a,b,c,w=1)=>{const p=project(...a),q=project(...b);g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke();};
    const polygon=(points,fill,stroke)=>{g.beginPath();points.forEach((a,i)=>{const p=project(...a);if(i)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);});g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}};
    g.save();
    for(const p of m.players){const st=p.cnt?.club;if(!st)continue;const r=st.ready||{};
      if(p.cnt?.mirage?.flow>0||m.shuttle.mirageMoon?.o===p.idx){const q=project(p.x,.04,p.z||0);g.save();g.strokeStyle='#8de9f2';g.lineWidth=1.5;g.globalAlpha=.65;g.beginPath();g.ellipse(q.x,q.y,q.k*.7,q.k*.17,0,0,TAU);g.stroke();if(m.shuttle.mirageMoon?.o===p.idx){g.font=YY.canvasFont(10, 600);g.textAlign='center';g.fillStyle='#c8f6ff';g.fillText(m.shuttle.crossedNet?'水月 · 再按换线':'水月 · 等待过网',q.x,q.y+18);}g.restore();}
      if(r.kuorong?.t>0)FX.clubFog(g,m,p,r.kuorong,project,spatial);
      if(r.gongdan?.t>0){
        const e=r.gongdan,c=project(e.x,e.y,e.z),k=c.k;
        g.save();g.translate(c.x,c.y);g.globalAlpha=e.warm>0?.42:.94;
        // 钢化玻璃篮板 + 斜向高光 + 暖橘发光篮筐 + 编织球网
        const bg=g.createLinearGradient(-k*.56,-k*.52,k*.56,k*.16);
        bg.addColorStop(0,'rgba(220,242,255,0.28)');bg.addColorStop(1,'rgba(20,42,60,0.78)');
        g.fillStyle=bg;g.strokeStyle='#ffd692';g.lineWidth=2;YY.rr(g,-k*.56,-k*.52,k*1.12,k*.68,4);g.fill();g.stroke();
        g.strokeStyle='rgba(255,255,255,0.45)';g.lineWidth=1.4;g.beginPath();g.moveTo(-k*.42,-k*.46);g.lineTo(-k*.18,-k*.02);g.stroke();
        g.strokeStyle='#ff9f52';g.lineWidth=1.5;g.strokeRect(-k*.22,-k*.32,k*.44,k*.3);
        g.strokeStyle='#ff8a3d';g.lineWidth=2.6;g.beginPath();g.ellipse(0,k*.18,k*.48,k*.12,0,0,TAU);g.stroke();
        g.strokeStyle='rgba(255,248,236,0.8)';g.lineWidth=1;
        for(let i=-2;i<=2;i++){g.beginPath();g.moveTo(i*k*.17,k*.2);g.lineTo(i*k*.1,k*.54);g.stroke();}
        g.beginPath();g.moveTo(-k*.32,k*.34);g.lineTo(k*.32,k*.34);g.moveTo(-k*.24,k*.46);g.lineTo(k*.24,k*.46);g.stroke();
        g.restore();line([e.x,0,e.z],[e.x,e.y-.7,e.z],'#fbc77e66',2);
      }
      if(r.rongzai?.t>0||st.counterFx){
        const q=project(p.x,p.y+1.1,p.z||0),k=q.k,pulse=st.counterFx?1-st.counterFx.t/st.counterFx.T:0;
        g.save();g.translate(q.x,q.y);
        const sg=g.createRadialGradient(0,0,k*.15,0,0,k*(.75+pulse*.35));
        sg.addColorStop(0,'rgba(148,245,214,0.16)');sg.addColorStop(1,'rgba(148,245,214,0)');
        g.fillStyle=sg;g.beginPath();g.arc(0,0,k*(.75+pulse*.35),0,TAU);g.fill();
        g.strokeStyle='#9cf5db';g.lineWidth=2.1;g.globalAlpha=.85;
        for(let i=0;i<3;i++){const a0=i*TAU/3+m.time*1.6;g.beginPath();g.ellipse(0,0,k*(.44+pulse*.36),k*(.68+pulse*.26),0,a0,a0+1.45);g.stroke();}
        g.strokeStyle='#ffe0a2';g.lineWidth=2.6;g.lineCap='round';
        for(let i=0;i<(st.cache||0);i++){g.beginPath();g.moveTo(k*.42,-k*.26+i*k*.22);g.lineTo(k*.52,-k*.16+i*k*.22);g.lineTo(k*.42,-k*.06+i*k*.22);g.stroke();}
        g.restore();
      }
      const risk=r.luokuan;if(risk?.t>0){if(risk.mode==='net'){line([0,C.NET_H+.06,-2.5],[0,C.NET_H+.06,2.5],'rgba(255,148,172,0.45)',5);line([0,C.NET_H+.06,-2.5],[0,C.NET_H+.06,2.5],'#ffc2cf',1.6);if(!spatial){const q=project(0,C.NET_H+.1,0);g.strokeStyle='#ff9db2';g.lineWidth=1.6;g.beginPath();g.arc(q.x,q.y,8,0,TAU);g.stroke();}}else{const H=m.halfOf(1-p.idx);if(spatial){line([p.dir*H,.02,-2.59],[p.dir*H,.02,2.59],'rgba(255,148,172,0.45)',5);line([p.dir*H,.02,-2.59],[p.dir*H,.02,2.59],'#ffc2cf',1.8);}else{const q=project(p.dir*H,0,0);g.fillStyle='#ff9db2';g.fillRect(q.x-3.5,q.y-4,7,9);}}}
    }
    g.restore();
  };
  // Racket-local wet strings and gravity-driven drops. Both model renderers
  // call this at the real racket head; animation never consumes match RNG.
  FX.inkRacket=function(g,x,y,scale,time,angle=0){
    g.save();g.translate(x,y);g.scale(scale,scale);
    const pulse=.5+.5*Math.sin(time*4);
    g.save();g.rotate(angle);g.fillStyle='#0a1125ed';g.strokeStyle='#b9c7e5';g.lineWidth=.9;
    g.beginPath();g.ellipse(0,0,6.5,4.5,0,0,TAU);g.fill();g.stroke();
    g.strokeStyle='#d9e7ff';g.globalAlpha=.7+pulse*.3;g.lineWidth=.8;g.beginPath();g.ellipse(-1,-1,4.5,2.6,-.15,Math.PI,TAU-.35);g.stroke();
    g.fillStyle='#b9d4f4';g.beginPath();g.ellipse(2,-1.2,1.3,.65,-.3,0,TAU);g.fill();g.restore();
    for(let i=0;i<5;i++){
      const u=((time*1.35+i*.217)%1+1)%1,drop=clamp((u-.28)/.72,0,1),dx=(i-2)*2.7+Math.sin(i*2.1)*.5,dy=3+drop*drop*27;
      g.globalAlpha=(1-drop*.85)*.95;g.fillStyle='#0a1429';g.strokeStyle='#afbfdd';g.lineWidth=.65;
      if(u<.42){g.beginPath();g.moveTo(dx,1);g.quadraticCurveTo(dx+.6,4,dx,dy+2);g.strokeStyle='#15223c';g.lineWidth=1.6;g.stroke();g.strokeStyle='#afbfdd';g.lineWidth=.65;}
      const r=(1.1+(i%2)*.35)*(.55+Math.min(1,u/.22)*.45);
      g.beginPath();g.moveTo(dx,dy-r*1.6);g.bezierCurveTo(dx-r*1.6,dy+r,dx+r*1.6,dy+r,dx,dy-r*1.6);g.fill();g.stroke();
      g.fillStyle='#d3e1fb';g.beginPath();g.ellipse(dx-.3,dy,r*.23,r*.4,0,0,TAU);g.fill();
    }g.restore();
  };
  FX.clubInkSplash=function(g,m,project){
    if(!m.skillsOn)return;
    for(const owner of m.players){const b=owner.cnt?.club?.inkBurst;if(!b||b.t<=0)continue;
      const u=clamp(1-b.t/b.T,0,1),q=project(b.x,b.y,b.z),floor=project(b.x,.03,b.z),k=q.k,spread=b.r*(1-(1-u)**3);
      g.save();g.globalAlpha*=Math.min(1,(1-u)*2.6);
      g.fillStyle='#0a122863';g.beginPath();g.ellipse(floor.x,floor.y,floor.k*spread,floor.k*spread*.18,0,0,TAU);g.fill();
      // The burst is centred on the actual airborne fuse position, not the floor.
      g.strokeStyle='#cfddf3';g.lineWidth=1.5;g.globalAlpha*=.65;g.beginPath();g.ellipse(q.x,q.y,k*spread,k*spread*.8,0,0,TAU);g.stroke();g.globalAlpha/=.65;
      const core=k*(.16+.43*Math.sin(Math.PI*u));g.fillStyle='#0b1428e8';g.strokeStyle='#94aaca';g.lineWidth=1.1;
      g.beginPath();for(let j=0;j<=40;j++){const a=j/40*TAU,r=core*(1+.16*Math.sin(a*7+u*6));g.lineTo(q.x+Math.cos(a)*r,q.y+Math.sin(a)*r*.8);}g.closePath();g.fill();g.stroke();
      for(let i=0;i<18;i++){
        const a=i*2.39996,vertical=1-2*(i+.5)/18,radial=Math.sqrt(1-vertical*vertical),v=project(b.x+Math.cos(a)*radial*spread,Math.max(.04,b.y+vertical*spread-u*u*.45),b.z+Math.sin(a)*radial*spread),r=Math.max(1.5,v.k*(.035+(i%3)*.013)*(1-u*.55));
        if(u<.5){g.strokeStyle='#17263da8';g.lineWidth=r*.8;g.beginPath();g.moveTo(q.x,q.y);g.quadraticCurveTo((q.x+v.x)/2,v.y-10,v.x,v.y);g.stroke();}
        g.fillStyle=i%3?'#101a30':'#20314c';g.strokeStyle='#b6c9e2';g.lineWidth=.8;g.beginPath();g.ellipse(v.x,v.y,r,r*(1.3+Math.sin(Math.PI*u)),a*.16,0,TAU);g.fill();g.stroke();
        g.fillStyle='#d1e3f8';g.beginPath();g.ellipse(v.x-r*.25,v.y-r*.4,r*.22,r*.45,-.3,0,TAU);g.fill();
      }
      g.font=YY.canvasFont(10, 600);g.textAlign='center';g.fillStyle='#e0eaff';g.fillText('墨涌',q.x,q.y-core-12);g.restore();
    }
  };
  FX.clubScreen=function(g,m,viewer,W,H){
    const b=YY.clubInkBlind?.(m,viewer);if(!b)return;
    const age=b.T-b.t,fade=clamp(age/.1,0,1)*clamp(b.t/.35,0,1);
    g.save();g.globalAlpha*=fade;
    const ink=g.createRadialGradient(W*.48,H*.52,H*.12,W*.5,H*.5,Math.max(W,H)*.65);
    ink.addColorStop(0,'rgba(3,7,17,.83)');ink.addColorStop(.6,'rgba(2,5,13,.95)');ink.addColorStop(1,'rgba(0,2,8,.98)');g.fillStyle=ink;g.fillRect(0,0,W,H);
    g.fillStyle='#050a16';g.strokeStyle='#34415a70';g.lineWidth=1.5;
    for(let i=0;i<9;i++){
      const x=W*(.08+((i*37)%83)/100),y=H*(.18+((i*23)%60)/100),r=H*(.11+(i%3)*.045);
      g.beginPath();for(let j=0;j<=32;j++){const a=j/32*TAU,rr=r*(1+.13*Math.sin(a*5+i)+.08*Math.sin(a*9));g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr*.63);}g.closePath();g.fill();g.stroke();
    }
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#d7dfec';g.font=YY.canvasFont(clamp(H*.036,12,22), 600);g.fillText('墨涌 · 黑暗致盲',W*.5,H*.39);
    g.fillStyle='#9aa9c2';g.font=YY.canvasFont(clamp(H*.027,10,16));g.fillText(b.t.toFixed(1)+' 秒 · 仍可移动与挥拍',W*.5,H*.46);
    g.restore();
  };
  FX.clubBall=function(g,m,project,vision={}){
    const s=m.shuttle;if(vision.hidden||!s.live||s.hide||s.veil>0)return;
    const f=s.clubShot;if(!f)return;const q=project(s.x,s.y,s.z||0),k=clamp(q.k/42,.65,1.3);
    g.save();g.translate(q.x,q.y);g.scale(k,k);if(vision.ghost)g.globalAlpha*=.25;
    if(f.load){g.strokeStyle='#ffc08a';g.lineWidth=2;g.beginPath();g.arc(0,0,11,m.time*7,m.time*7+4.7);g.stroke();for(let i=0;i<3;i++){const a=m.time*4+i*TAU/3;g.save();g.rotate(a);g.beginPath();g.moveTo(13,-3);g.lineTo(16,0);g.lineTo(13,3);g.stroke();g.restore();}}
    if(f.hide){g.strokeStyle='#e9cadb';g.lineWidth=1.2;g.setLineDash([2,4]);g.beginPath();g.arc(0,0,12,0,TAU);g.stroke();}
    if(f.ink){
      const v=project(s.x-s.vx*.04,s.y-s.vy*.04,(s.z||0)-(s.vz||0)*.04),angle=Math.atan2(v.y-q.y,v.x-q.x),pulse=.5+.5*Math.sin(m.time*9);
      g.setLineDash([]);const halo=g.createRadialGradient(0,0,2,0,0,19+pulse*3);halo.addColorStop(0,'#14243cb0');halo.addColorStop(.55,'#aec9f333');halo.addColorStop(1,'#afceff00');g.fillStyle=halo;g.beginPath();g.arc(0,0,19+pulse*3,0,TAU);g.fill();
      g.save();g.rotate(angle);g.strokeStyle='#c1d3ef';g.lineWidth=.9;
      for(let i=0;i<7;i++){const age=((m.time*2+i*.143)%1+1)%1,x=7+age*35,y=Math.sin(i*2.4+age*4)*(2+age*5);g.globalAlpha=(1-age)*.9;g.fillStyle='#101c33';g.beginPath();g.ellipse(x,y,3.2*(1-age*.65),1.8,Math.sin(i),0,TAU);g.fill();g.stroke();}g.restore();
      g.fillStyle='#0b152a';g.strokeStyle='#d5e3fc';g.lineWidth=1.3;g.beginPath();g.arc(0,0,5.5,0,TAU);g.fill();g.stroke();g.fillStyle='#b6d1f7';g.beginPath();g.ellipse(-1.4,-2,1.8,.9,-.4,0,TAU);g.fill();
      g.strokeStyle='#b9cde9';g.lineWidth=1.3+pulse*.6;for(let i=0;i<3;i++){const a=m.time*1.4+i*TAU/3;g.beginPath();g.arc(0,0,13,a,a+1.2);g.stroke();}
      g.fillStyle='#e1ebff';g.font=YY.canvasFont(9, 600);g.textAlign='center';g.fillText('回击爆墨',0,-20);
    }
    if(f.counter){g.setLineDash([]);g.strokeStyle='#aaf4d4';g.lineWidth=2;g.beginPath();g.arc(0,0,10,-1.1,1.1);g.stroke();g.strokeStyle='#ffe1b2';for(let i=0;i<2;i++){g.beginPath();g.moveTo(-14-i*7,-5);g.lineTo(-8-i*7,0);g.lineTo(-14-i*7,5);g.stroke();}}
    g.restore();
  };
  const clubTop=FX.top;
  FX.top=function(R,g,m,o,dt){clubTop.call(this,R,g,m,o,dt);if(!m.skillsOn)return;
    const project=(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc});
    FX.clubBall(g,m,project,R.clubVision);
    FX.clubInkSplash(g,m,project);
    FX.clubTiming(g,m,project,o.labels?.[0]&&o.labels?.[1]?null:R.mirror?1:0);
    for(const p of m.players){const st=p.cnt?.club,shadow=st?.silhouette;
      if(shadow){
        g.save();g.globalAlpha=.25*clamp(shadow.t/.6,0,1);
        const ghost={...p,...shadow,swing:null,vx:0,vy:0,runPhase:0};
        R.drawCharAt(g,ghost,R.lookOf(m,p.idx),R.charOpts(ghost,m,{flat:'#dca6c1'}));g.restore();
        FX.clubRecall(g,shadow,project);
      }
      if(st?.decoy){const d=st.decoy;g.save();g.globalAlpha*=clamp(d.t/.13,0,1);R.drawShuttle(g,d);if(d.t<.18){g.fillStyle='#ebb5d1';const q=project(d.x,d.y);for(let i=0;i<6;i++){const a=i*TAU/6+m.time;g.beginPath();g.ellipse(q.x+Math.cos(a)*15,q.y+Math.sin(a)*13,4,2,a,0,TAU);g.fill();}}g.restore();}
      const[x,y]=W(R,p.x,p.y+2.35);FX.clubPlayer(g,p,x,Math.max(90,y),clamp(R.sc/42,.7,1.05),m.time,o.labels?.[0]&&o.labels?.[1]?null:R.mirror?1:0);
    }
  };
  // Shared, read-only cooking telegraphs for 2D, 3D and guest snapshots.
  FX.bunBody=bunDraw;
  FX.cookPlayer=function(g,p,x,y,k=1){
    const b=p.buff||{},st=p.cnt?.cook;if(p.passive!=='zheteng'&&!st)return;
    const ready=[b.panReady>0?'锅台':'',b.wokReady>0?'回锅':'',b.bunReady>0?'肉包':''].filter(Boolean);
    const hot=b.cookFire>0||b.wokFollow>0,text=hot?'旺火 · 下一拍强化':ready.length?'备好 '+ready.join(' / '):b.cookChain>0?'换招连携 · 续火':'';
    if(!text)return;
    g.save();g.translate(x,y);g.scale(k,k);g.font=YY.canvasFont(10, 700);g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(text).width+28;g.fillStyle=hot?'#5d2c13ed':'#182a35e8';g.strokeStyle=hot?'#ffd08b':'#bfa16b';g.lineWidth=1;
    YY.rr(g,-w/2,-10,w,20,7);g.fill();g.stroke();
    g.fillStyle=hot?'#ffab55':'#ddbd80';g.beginPath();g.moveTo(-w/2+8,5);g.quadraticCurveTo(-w/2+3,0,-w/2+10,-7);g.quadraticCurveTo(-w/2+10,-1,-w/2+14,1);g.quadraticCurveTo(-w/2+15,6,-w/2+8,5);g.fill();
    g.fillStyle=hot?'#fff1cf':'#e7dcc3';g.fillText(text,5,0);g.restore();
  };
  FX.cookBall=function(g,s,project,time){
    if(!s.live)return;const p=project(s.x,s.y,s.z||0),k=p.k||40;
    g.save();g.translate(p.x,p.y);
    if(s.bun){
      const r=clamp(k*.34,7,19)*(1+Math.min(.25,(s.bun.st||0)/80));bunDraw(g,r);
      g.strokeStyle='#ffcb7f';g.lineWidth=2;g.beginPath();g.arc(0,0,r*1.3,-Math.PI/2,-Math.PI/2+TAU*clamp(s.bun.t/6,0,1));g.stroke();
      g.font=YY.canvasFont(10, 700);g.textAlign='center';g.fillStyle='#ffe3af';g.fillText('蓄馅 '+Math.round(s.bun.st||0),0,-r-10);
    }
    if(s.wok&&!s.wok.used){g.strokeStyle='#ff995b';g.lineWidth=2;g.beginPath();g.arc(0,0,k*.27,time*5,time*5+TAU*.78);g.stroke();}
    if(s.slam){g.font=YY.canvasFont(11, 700);g.textAlign='center';g.fillStyle='#ffd48d';g.fillText(s.slam.outlet?'出锅就绪':'反弹 ×'+(s.slam.n||0),0,-k*.4);}
    g.restore();
  };
  YY.SkillFX = FX;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);

/* Fixed coaching zone, ground ice and paper folding use the same geometry in both projections. */
(function(G){
  'use strict';const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp}=Y;
  const point=(project,x,y,z)=>{const p=project(x,y,z);return Array.isArray(p)?p:[p.x,p.y];};
  const worldPath=(g,project,pts,fill,stroke,width=1)=>{g.beginPath();pts.forEach((p,i)=>{const q=point(project,...p);i?g.lineTo(...q):g.moveTo(...q);});g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}};
  // 老陈 · 冰面冻结：镜面冰层反光带 + 冰晶霜缘 + 分支裂纹 + 贴地寒气雾（2D/3D 共用）
  F.icePatch=function(g,e,project,time,quality=1){
    const h=e.half||1.4,w=e.width||1.05,z=e.z||0,y=.035,warm=e.warm||.35,prog=clamp(e.age/warm,0,1);
    const fade=clamp(prog,.22,1)*clamp(e.t/.38,0,1),p=(a,b,yy=y)=>[e.x+a,yy,z+b];
    const c0=point(project,...p(-h,-w)),c1=point(project,...p(h,-w)),c2=point(project,...p(h,w)),c3=point(project,...p(-h,w));
    g.save();g.globalAlpha*=fade;
    // 1. 冰层主体冷冽深浅渐变（外缘霜青 → 内部透亮冰蓝）
    const ig=g.createLinearGradient(c0[0],c0[1],c2[0],c2[1]);
    ig.addColorStop(0,'rgba(208,248,255,0.52)');
    ig.addColorStop(0.45,'rgba(128,220,255,0.34)');
    ig.addColorStop(1,'rgba(78,176,238,0.44)');
    g.beginPath();g.moveTo(...c0);g.lineTo(...c1);g.lineTo(...c2);g.lineTo(...c3);g.closePath();
    g.fillStyle=ig;g.fill();
    // 2. 镜面打滑斜向反光带（直观传达“极度光滑打滑”）
    g.save();g.clip();
    const sweep=((time*.18)%1)*1.4-.7;
    for(const [off,bw,al]of [[sweep-.35,.26,.30],[sweep+.28,.14,.22]]){
      worldPath(g,project,[p(h*(off-.32),-w),p(h*(off-.32+bw),-w),p(h*(off+.32+bw),w),p(h*(off+.32),w)],`rgba(255,255,255,${al})`,null);
    }
    // 保留老陈标志性细腻表格冰蚀刻线
    for(let i=-2;i<=2;i++){
      worldPath(g,project,[p(h*i/3,-w),p(h*i/3,w)],null,'rgba(220,250,255,0.28)',.75);
      worldPath(g,project,[p(-h,w*i/3),p(h,w*i/3)],null,'rgba(220,250,255,0.28)',.75);
    }
    // 有机冰裂分支纹理
    for(const [sx,sz,dx,dz]of [[-.72,-.55,.45,.32],[.65,.48,-.52,-.26],[-.15,.62,.38,-.44]]){
      const m1=p(h*sx,w*sz),m2=p(h*(sx+dx*.55),w*(sz+dz*.4)),m3=p(h*(sx+dx),w*(sz+dz));
      worldPath(g,project,[m1,m2,m3],null,'rgba(244,254,255,0.68)',1.25);
      worldPath(g,project,[m2,p(h*(sx+dx*.75),w*(sz+dz*.82))],null,'rgba(210,245,255,0.48)',.9);
    }
    g.restore();
    // 3. 霜花外框 + 冻结完成闪边
    g.beginPath();g.moveTo(...c0);g.lineTo(...c1);g.lineTo(...c2);g.lineTo(...c3);g.closePath();
    g.strokeStyle='rgba(140,230,255,0.5)';g.lineWidth=4;g.stroke();
    g.strokeStyle=prog<1?'#ffffff':'#d6f8ff';g.lineWidth=1.5;g.stroke();
    // 4. 六角雪晶闪耀与贴地流动寒雾（提示地面打滑、跳起可避开）
    const nSnow=quality?7:4;
    for(let i=0;i<nSnow;i++){
      const sx=Math.sin(i*2.71)*h*.78,sz=Math.cos(i*3.41)*w*.72,szR=.095+(i%3)*.03;
      const tw=.55+.45*Math.sin(time*4+i*1.7);
      for(let k=0;k<3;k++){const a=k*Math.PI/3+time*.25;worldPath(g,project,[p(sx+Math.cos(a)*szR,sz+Math.sin(a)*szR),p(sx-Math.cos(a)*szR,sz-Math.sin(a)*szR)],null,`rgba(250,255,255,${tw*.85})`,1);}
    }
    if(quality){
      for(let i=0;i<3;i++){
        const u=(time*.28+i/3)%1,mx=e.x+(u-.5)*h*1.4,mz=z+Math.sin(i*2.4+time)*w*.48;
        const mq=point(project,mx,.11,mz),mr=16+i*5;
        const mg=g.createRadialGradient(mq[0],mq[1],1,mq[0],mq[1],mr);
        mg.addColorStop(0,`rgba(220,250,255,${.22*Math.sin(u*Math.PI)})`);mg.addColorStop(1,'rgba(180,238,255,0)');
        g.fillStyle=mg;g.beginPath();g.ellipse(mq[0],mq[1],mr*1.5,mr*.45,0,0,TAU);g.fill();
      }
    }
    g.restore();
  };
  F.rewriteTag=function(g,e,x,y,k=1,paused=false){
    g.save();g.translate(x,y);g.scale(k,k);g.font=Y.canvasFont(10, 800);g.textAlign='center';g.textBaseline='middle';
    const text='Ctrl+H  → '+(e.mode?'网前':'高球'),w=122;
    g.fillStyle='#082e2de8';g.strokeStyle='#6be8cf';g.lineWidth=1;Y.rr(g,-w/2,-12,w,26,5);g.fill();g.stroke();
    g.fillStyle=e.age<(e.warm||.18)?'#819d9b':'#d9fff2';g.fillText(text,0,-1);
    for(let i=0;i<2;i++){g.fillStyle=i<(e.n??2)?'#7cffe0':'#325a56';g.fillRect(-12+i*15,7,9,2);}
    if(paused){g.fillStyle='#f7d291';g.font=Y.canvasFont(8, 700);g.fillText('分间保留',0,21);}g.restore();
  };
  F.officeFold=function(g,e,x,y,k=1){
    const u=clamp(e.age/.48,0,1),dir=e.dir||1,c=e.glide?'#ffe6a8':'#a5fff3';
    g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=Math.sin(Math.PI*u)*.85;
    for(const sign of[-1,1]){const w=(e.glide?23:12)*(1-u),xx=dir*(u*26-9),yy=sign*w;g.fillStyle=sign>0?'#d1e8df':'#fff9df';g.strokeStyle=c;g.lineWidth=.8;g.beginPath();g.moveTo(xx,0);g.lineTo(xx-dir*16,yy);g.lineTo(xx-dir*9,sign*3);g.closePath();g.fill();g.stroke();}
    g.strokeStyle=c;g.lineWidth=1.6;for(let i=0;i<3;i++){g.beginPath();g.moveTo(-dir*(5+i*8),-8+i*8);g.lineTo(dir*(8+u*22-i*7),-8+i*8);g.stroke();}g.restore();
  };
  const ground=F.ground,air=F.air;
  F.ground=function(R,g,m,o,dt){ground.call(this,R,g,m,o,dt);const project=(x,y,z)=>R.P(x,y,z);
    for(const e of m.ents||[]){
      if(e.k==='pane'&&e.ground){F.icePatch(g,e,project,R.time,R.quality);tag(R,g,'冰区 · '+Math.ceil(e.t)+'s',e.x,.42,'#c6f5ff');}
      if(e.k==='iceSkid'){
        const fade=clamp(e.t/.4,0,1);
        g.save();g.globalAlpha=fade*.9;g.lineCap='round';
        for(const sign of[-1,1]){
          const a=point(project,e.x,.04,(e.z||0)+sign*.13),b=point(project,e.x-e.vx*.15,.04,(e.z||0)-e.vz*.15+sign*.13);
          g.strokeStyle='rgba(142,226,255,0.55)';g.lineWidth=3.2;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();
          g.strokeStyle='#f4feff';g.lineWidth=1.3;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();
        }
        const sp=point(project,e.x-e.vx*.06,.09,e.z||0);
        g.fillStyle='rgba(232,252,255,0.85)';g.beginPath();g.arc(sp[0],sp[1],2.2*fade,0,TAU);g.fill();
        g.restore();
      }
    }
  };
  F.air=function(R,g,m,o,dt){air.call(this,R,g,m,o,dt);
    for(const e of m.ents||[]){
      if(e.k==='officeFold')F.officeFold(g,e,...W2(R,e.x,e.y),clamp(R.sc/38,.8,1.3));
    }
  };
  function W2(R,x,y){return [R.sx(x),R.sy(y)];}
  function tag(R,g,text,x,y,color){const [a,b]=W2(R,x,y);g.save();g.font=Y.canvasFont(10, 800);g.textAlign='center';g.textBaseline='middle';const w=g.measureText(text).width+14;g.fillStyle='#0b2936df';Y.rr(g,a-w/2,b-9,w,18,5);g.fill();g.fillStyle=color;g.fillText(text,a,b);g.restore();}
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 翡翠棋局：本体与幻象分层，落子指示只跟真实变线，三维与横版共用。 */
(function(G){
  'use strict';const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp}=Y;
  const pos=(project,x,y,z=0)=>{const p=project(x,y,z);return Array.isArray(p)?p:[p.x,p.y];};
  function piece(g,x,y,r,label,color){
    g.save();g.fillStyle='#122d30e8';g.strokeStyle=color;g.lineWidth=1.25;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.stroke();g.beginPath();g.arc(x,y,r*.74,0,TAU);g.stroke();g.fillStyle=color;g.font=Y.canvasFont(Math.max(8,r*.95), 800);g.textAlign='center';g.textBaseline='middle';g.fillText(label,x,y+.5);g.restore();
  }
  F.teacherCourt=function(g,m,project,viewer,k=1){
    for(const e of m.ents||[]){
      if(e.k==='teacherMist'&&(viewer==null||viewer===e.o)){
        const [x,y]=pos(project,e.x,e.y,e.z||0),u=clamp(e.age/.55,0,1);g.save();g.globalAlpha*=1-u;g.strokeStyle='#a9eed8';g.lineWidth=1.2;
        for(let i=0;i<4;i++){const a=e.age*1.3+i*TAU/4;g.beginPath();g.ellipse(x+Math.cos(a)*u*22*k,y-Math.sin(a)*u*11*k,(6+u*15)*k,(14+u*12)*k,-.3+a*.2,.15,TAU*.82);g.stroke();}g.restore();
      }
      if(e.k==='teacherTurn'){
        const [x,y]=pos(project,e.x,e.y,e.z||0),u=clamp(e.age/.65,0,1);g.save();g.globalAlpha*=1-u;
        piece(g,x,y-u*10*k,(8+u*3)*k,e.echo?'虚':e.deep?'长':'短',e.echo?'#9ce3d0':'#efd899');
        if(!e.echo&&viewer===e.o){const q=pos(project,e.tx,.025,e.tz||0);g.setLineDash([3,5]);g.beginPath();g.moveTo(x,y);g.lineTo(...q);g.strokeStyle='#efd89977';g.stroke();g.setLineDash([]);g.beginPath();g.ellipse(...q,(12+u*5)*k,5*k,0,0,TAU);g.stroke();}g.restore();
      }
      if(e.k==='teacherEcho'&&(viewer==null||viewer===e.o)){
        const [x,y]=pos(project,e.x,2.05,e.z||0);g.save();g.font=Y.canvasFont(Math.round(10*k), 700);g.textAlign='center';g.fillStyle='#bdeadd';g.fillText('幻象 · '+Math.ceil(e.t)+'s',x,y);g.restore();
      }
    }
    for(const p of m.players){
      if(Y.teacherAlpha?.(m,p,viewer)===0)continue;
      const st=p.cnt?.teacher,plan=m.ents?.find(e=>e.k==='teacherPlan'&&e.o===p.idx),showLayers=p.passive==='kandong'||p.kit?.passive==='kandong';
      if(!showLayers&&!plan)continue;
      const [x,y]=pos(project,p.x,p.y+2.48,p.z||0);g.save();g.globalAlpha*=Y.teacherConcealed?.(m,p)?.65:1;
      if(showLayers)for(let i=0;i<2;i++)piece(g,x+(i?10:-10)*k,y,7*k,(st?.layers||0)>i?'策':'·',(st?.layers||0)>i?'#c6edbc':'#667d79');
      if(plan){g.font=Y.canvasFont(Math.round(9*k), 800);g.textAlign='center';g.fillStyle='#edda9e';g.fillText('设局 '+plan.n+' · '+Math.ceil(plan.t)+'s',x,y+(showLayers?19:0)*k);}g.restore();
    }
  };
  const air=F.air,top=F.top;
  F.air=function(R,g,m,o,dt){
    air.call(this,R,g,m,o,dt);
    for(const e of m.ents||[])if(e.k==='teacherEcho'){
      const p=m.players[e.o],q={...p,x:e.x,y:0,z:e.z||0,vx:e.vx,vy:0,runPhase:e.runPhase,onGround:true,swing:e.sw||null,buff:{},cnt:{},market:null,motion:{speed:e.vx*p.dir,accel:0,air:0,land:0,split:0}};
      const own=R.teacherViewer==null||R.teacherViewer===e.o;
      g.save();g.globalAlpha=own?.65:1;
      R.drawCharAt(g,q,R.lookOf(m,p.idx),R.charOpts(q,m,own?{action:null,flat:'#8dd7bd',glow:0}:{action:null}));
      if(!own&&o.labels?.[p.idx]){const X=R.sx(q.x),Y0=R.sy(2.2),fs=Math.round(Math.max(11,.19*R.sc)*R.hudK),look=R.lookOf(m,p.idx);g.font=Y.canvasFont(fs, 900);const tw=g.measureText(o.labels[p.idx]).width;g.fillStyle=look.shirt;Y.rr(g,X-tw/2-7,Y0-fs-6,tw+14,fs+6,(fs+6)/2);g.fill();g.beginPath();g.moveTo(X-4,Y0);g.lineTo(X+4,Y0);g.lineTo(X,Y0+5);g.fill();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(o.labels[p.idx],X,Y0-fs/2-3);}
      g.restore();
    }
  };
  F.top=function(R,g,m,o,dt){top.call(this,R,g,m,o,dt);F.teacherCourt(g,m,(x,y,z)=>R.P(x,y,z),R.teacherViewer,clamp(R.sc/45,.75,1.1));};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 粉笔游戏：落点预告、串门出口与座位连线，两种投影使用同一份公开状态。 */
(function(G){
  'use strict';const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2;
  F.schoolCourt=function(g,m,project,k=1){
    const pt=(x,y=0,z=0)=>{const q=project(x,y,z);return Array.isArray(q)?q:[q.x,q.y];};
    const line=(points,color,dash=false)=>{g.beginPath();points.forEach((p,i)=>{const q=pt(...p);i?g.lineTo(...q):g.moveTo(...q);});g.strokeStyle=color;g.lineWidth=1.8*k;g.setLineDash(dash?[4*k,4*k]:[]);g.stroke();g.setLineDash([]);};
    const text=(s,x,y,z,color)=>{const q=pt(x,y,z);g.font=Y.canvasFont(Math.round(11*k), 800);g.textAlign='center';g.textBaseline='middle';const w=g.measureText(s).width+12*k;g.fillStyle='#14243de8';Y.rr(g,q[0]-w/2,q[1]-10*k,w,20*k,5*k);g.fill();g.fillStyle=color;g.fillText(s,...q);};
    const box=(x,z,half,width,color)=>{const pts=[[x-half,.035,z-width],[x+half,.035,z-width],[x+half,.035,z+width],[x-half,.035,z+width],[x-half,.035,z-width]];line(pts,color);};
    g.save();
    const c=m.shuttle.ctl;
    if(c?.k==='schoolRoll'){
      line([[m.shuttle.x,.06,c.z||0],[c.popX,.06,c.z||0]],'#ffdb78',true);
      box(c.popX,c.z||0,.25,.28,'#fff1ae');
      const q=pt(m.shuttle.x,m.shuttle.y,c.z||0);g.strokeStyle='#ffdc79';g.lineWidth=2*k;g.beginPath();g.ellipse(q[0],q[1],9*k,5*k,0,0,TAU);g.stroke();
      text(c.pop?'即将弹起':'再按弹起 · 后拉短/前推深',c.popX,.6,c.z||0,'#ffe3a0');
    }
    for(const p of m.players){
      const st=p.cnt?.school;if(!st)continue;
      const e=st.seat;
      if(e){box(e.x,e.z,e.half,e.width,'#ffae9a');box(e.to,e.toZ,.45,.45,'#ffe5b9');line([[e.x,.06,e.z],[e.to,.06,e.toZ]],'#ffb7a4',true);text('换座 '+Math.max(0,e.t).toFixed(1)+'s',e.x,.78,e.z,'#ffbcaa');text('新座位',e.to,.45,e.toZ,'#ffe5b9');}
      const v=st.visit;
      if(v){
        box(p.dir*1.15,v.z,.32,.4,'#86eee0');line([[p.side*1.1,.06,v.z],[p.dir*1.15,.06,v.z]],'#86eee0',true);
        text(v.phase==='visit'?'串门 '+Math.max(0,v.t).toFixed(1)+'s · 可返回':v.phase==='enter'?'钻网串门':'回家啦',p.x,p.y+2.1,p.z||0,'#98f4e4');
      }else if(st.excited>0&&p.passive==='kejian'){
        text('课间 '+Math.ceil(st.excited)+'s · 连招 '+st.rewards+'/3',p.x,p.y+2.12,p.z||0,'#ffe097');
      }
      if(st.ready>0)text('网底球待命',p.x,p.y+2.58,p.z||0,'#ffe097');
      if(st.seatMove){
        const q=pt(p.x,.2,p.z||0);g.strokeStyle='#ffb998';g.lineWidth=2*k;g.beginPath();g.moveTo(q[0]-9*k,q[1]);g.lineTo(q[0]+9*k,q[1]);g.moveTo(q[0]-7*k,q[1]);g.lineTo(q[0]-7*k,q[1]+8*k);g.moveTo(q[0]+7*k,q[1]);g.lineTo(q[0]+7*k,q[1]+8*k);g.stroke();
      }
    }
    g.restore();
  };
  const top=F.top;
  F.top=function(R,g,m,o,dt){top.call(this,R,g,m,o,dt);F.schoolCourt(g,m,(x,y,z)=>{const q=R.P(x,y,0);return[q[0],q[1]+(z||0)*R.sc*.2];},Y.clamp(R.sc/45,.75,1.1));};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 苗苗 · 青金双燕：窄带轨迹与羽片围绕真实人物/真球，不遮挡半场。 */
(function(G){
 'use strict';const Y=G.YY,F=Y.SkillFX,{clamp}=Y,TAU=Math.PI*2;
 F.swallowCourt=function(g,m,project,k=1){
  const pt=(x,y,z=0)=>{const q=project(x,y,z);return Array.isArray(q)?q:[q.x,q.y];};
  const feather=(x,y,r,angle,color,alpha)=>{g.save();g.globalAlpha*=alpha;g.translate(x,y);g.rotate(angle);g.fillStyle=color;g.beginPath();g.moveTo(-r,0);g.quadraticCurveTo(0,-r*.64,r,0);g.quadraticCurveTo(0,r*.18,-r,0);g.fill();g.strokeStyle='#effffb';g.lineWidth=.6*k;g.beginPath();g.moveTo(-r*.7,0);g.lineTo(r*.75,0);g.stroke();g.restore();};
  g.save();
  for(const p of m.players){
   if(p.passive!=='dingzhou'&&p.kit?.passive!=='dingzhou')continue;
   const st=p.cnt?.nv||{},dash=m.ents?.find(e=>e.o===p.idx&&e.sid==='splitBurst'),roll=m.ents?.find(e=>e.o===p.idx&&e.sid==='jieli_jump');
   const hot=(st.spin||0)>=2&&(st.flowUntil>m.time||roll&&Math.abs(p.vy)<1.2)||(st.spin||0)>=3;
   const q=pt(p.x,p.y+2.48,p.z||0),flow=st.flowFx>0;
   g.font=Y.canvasFont(Math.round(10*k), 800);g.textAlign='center';g.textBaseline='middle';
   const label=flow?'流转！':hot?'合拍窗口':null;
   if(label){g.fillStyle='#0b2735df';Y.rr(g,q[0]-34*k,q[1]-10*k,68*k,20*k,8*k);g.fill();g.fillStyle=flow?'#ffda88':'#a7ffe4';g.fillText(label,q[0],q[1]);}
   for(let i=0;i<3;i++)feather(q[0]+(i-1)*13*k,q[1]+(label?17:0)*k,6*k,-.6,i<(st.spin||0)?'#ffda88':'#49766d',i<(st.spin||0)?1:.6);
   if(dash||roll){
    const base=pt(p.x,p.y+.85,p.z||0),alpha=dash?.62:.4;
    for(let i=0;i<2;i++){
     const col=i?'#ffda88':'#78efdc';g.strokeStyle=col;g.lineWidth=(i?1.4:2.3)*k;g.globalAlpha=alpha;
     g.beginPath();for(let j=0;j<=18;j++){const u=j/18,angle=u*Math.PI*1.65+m.time*7+i*Math.PI;
      const wx=p.x-Math.cos(angle)*.58-(p.vx||0)*u*.055,wy=p.y+.75+Math.sin(angle)*.45,wz=(p.z||0)+Math.sin(angle)*.38;
      const q=pt(wx,wy,wz);j?g.lineTo(...q):g.moveTo(...q);
     }g.stroke();g.globalAlpha=1;
     for(let j=0;j<3;j++)feather(base[0]-(p.vx||p.dir*3)*(3+j*2)*k,base[1]+(j-1)*9*k,7*k,-.45+i*.8,col,(.5-j*.12));
    }
   }
   if(flow){const q=pt(p.x,p.y+1.2,p.z||0),u=1-st.flowFx/.7;for(let i=0;i<6;i++){const a=i*TAU/6+u;feather(q[0]+Math.cos(a)*(12+u*24)*k,q[1]+Math.sin(a)*(10+u*16)*k,8*k,a,i%2?'#ffdf92':'#80f4db',1-u);}}
  }
  const s=m.shuttle;if(s.live&&s.nf?.swallow){
   const q=pt(s.x,s.y,s.z||0),tail=pt(s.x-s.vx*.055,s.y-s.vy*.055,(s.z||0)-(s.vz||0)*.055),a=Math.atan2(q[1]-tail[1],q[0]-tail[0]);
   for(let i=0;i<2;i++){const side=i?1:-1;g.strokeStyle=i?'#ffdb82':'#77f0de';g.lineWidth=(i?1.8:2.5)*k;g.beginPath();g.moveTo(tail[0],tail[1]+side*6*k);g.quadraticCurveTo((tail[0]+q[0])/2,(tail[1]+q[1])/2+side*11*k,q[0],q[1]);g.stroke();feather(q[0]-Math.cos(a)*9*k,q[1]-Math.sin(a)*9*k+side*5*k,7*k,a, i?'#ffdf92':'#9affe6',.85);}
  }
  g.restore();
 };
 const top=F.top,air=F.air;
 F.air=function(R,g,m,o,dt){
  air.call(this,R,g,m,o,dt);if(R.quality===0)return;
  for(const p of m.players){if(p.passive!=='dingzhou'||!m.ents?.some(e=>e.o===p.idx&&e.sid==='splitBurst'))continue;
   for(let i=2;i>0;i--){const ghost={...p,x:p.x-p.vx*.025*i,y:Math.max(0,p.y-p.vy*.025*i)};g.save();g.globalAlpha=.09/i;R.drawCharAt(g,ghost,R.lookOf(m,p.idx),R.charOpts(ghost,m,{flat:i===1?'#ffdc87':'#77efda'}));g.restore();}
  }
 };
 F.top=function(R,g,m,o,dt){top.call(this,R,g,m,o,dt);F.swallowCourt(g,m,(x,y,z)=>R.P(x,y,z||0),clamp(R.sc/45,.75,1.1));};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 冉冉 · 蝶翼丝网。翼面和地面绣边分别投影到拦截区和站位区。 */
(function(G){
  'use strict';
  const Y=G.YY,F=Y.SkillFX,{domain,forecourt}=Y.ranranRules;
  const upper='M0 0 C.16 -.16 .40 -.83 .92 -1 Q1 -.99 .98 -.79 C.94 -.59 .99 -.49 .86 -.38 Q.84 -.27 .68 -.22 C.47 -.07 .25 -.01 0 0 Z';
  const lower='M0 .02 C.24 -.02 .52 -.13 .76 -.23 C.83 -.01 .76 .25 .63 .27 Q.62 .43 .46 .47 Q.38 .54 .32 .84 Q.29 .93 .27 .82 C.31 .51 .12 .39 0 .02 Z';
  const veins='M0 0 Q.54 -.43 .92 -.94 M.38 -.35 Q.68 -.52 .90 -.57 M.21 -.16 Q.54 -.21 .73 -.30 M.02 .03 Q.38 .16 .66 .02 M.05 .07 Q.37 .30 .34 .64';
  function wings(g,x,y,rx,ry,time,opacity){
    if(rx<=0||ry<=0)return;
    const path=Y.CharacterArt.vectorPath;
    g.save();g.translate(x,y);g.scale(rx,ry);g.globalAlpha*=opacity;g.lineJoin='round';
    const silk=g.createLinearGradient(0,-1,.2,.85);
    silk.addColorStop(0,'#ffebcaaf');silk.addColorStop(.18,'#ff9fce86');silk.addColorStop(.59,'#cc75b02b');silk.addColorStop(1,'#c6a8fa80');
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      path(g,lower,silk,'#f9b8e2a6',.015);path(g,upper,silk,'#ffe4d2d9',.021);
      path(g,veins,null,'#ffeed296',.012);
      for(let i=0;i<3;i++){
        g.fillStyle=i===0?'#fff2d9':'#ffd5ec';g.beginPath();g.ellipse(.90-i*.086,-.77+i*.13,.025,.047,-.62,0,Math.PI*2);g.fill();
      }
      const u=(time*.48+.21)%1;
      g.fillStyle='#fff5d4';g.beginPath();g.arc(.91*u,-.94*u*u,.018,0,Math.PI*2);g.fill();g.restore();
    }
    path(g,'M0 -.11 Q.065 -.02 0 .17 Q-.065 -.02 0 -.11 Z','#ffe8ac');g.restore();
  }
  F.ribbonLift=function(g,x,y,scale,age){
    const u=Y.clamp(age/.65,0,1),rise=1-(1-u)*(1-u);
    g.save();g.translate(x,y);g.scale(scale,scale);g.globalAlpha*=1-u*u;
    for(const side of [-1,1]){
      g.save();g.scale(side,1);g.fillStyle=side>0?'#ffb3d9c9':'#ffe1b8d9';
      const dx=.11+.29*rise,dy=.13-.68*rise;
      g.beginPath();g.moveTo(0,.12);g.bezierCurveTo(.16,.22,.36,dy+.18,dx,dy);
      g.bezierCurveTo(.31,dy+.19,.17,.32,0,.12);g.fill();g.restore();
    }
    wings(g,0,-.76*rise,.24+.15*Math.cos(6*u)**2,.24+.12*rise,u,1);g.restore();
  };
  F.ribbonCourt=function(g,m,project,k,overlay=false){
    if(m.skillsOn===false)return;
    const pt=(x,y,z)=>{const q=project(x,y,z);return Array.isArray(q)?q:[q.x,q.y];};
    for(const p of m.players){
      const st=p.cnt?.ribbon,f=st?.field;
      if(overlay){
        const age=m.time-(st?.catchUntil-domain.follow);
        if(f&&p.buff.silkReady>0&&m.phase==='rally'&&m.shuttle.live&&f.seen===m.hitCount&&age>=0&&age<.60){
          const q=pt(p.x,p.y+1.55,p.z||0);
          q[0]+=Math.sign(q[0]-pt(0,p.y+1.55,0)[0]||p.side)*23*k;
          g.save();g.globalAlpha*=Math.min(1,(.60-age)*5);g.font=Y.canvasFont(Math.round(12*k),800);
          g.textAlign='center';g.lineJoin='round';g.lineWidth=2.5*k;g.strokeStyle='#46243b';g.strokeText('补拍',...q);g.fillStyle='#fff1d1';g.fillText('补拍',...q);g.restore();
        }
        if(p.passive==='hudie'){
          const n=(m.ents||[]).filter(e=>e.k==='bow'&&e.o===p.idx&&e.t>0).length;
          if(n){const q=pt(p.x,p.y+2.05,p.z||0);for(let i=0;i<n;i++)Y.CharacterArt.butterfly(g,q[0]+(i-(n-1)/2)*13*k,q[1],5*k,m.time+i);}
        }
        continue;
      }
      if(p.buff?.silkReady>0&&f){
        const spatial=m.courtMode==='3d',width=f.width||domain.width,z=f.z||0;
        const near=p.side*domain.near,far=p.side*domain.far,mid=(near+far)/2;
        const grow=Y.clamp(1-f.warm/domain.warmup,0,1),top=domain.bottom+(domain.height-domain.bottom)*grow;
        const base=(d,lane)=>pt(p.side*d,.03,z+lane*width);
        g.save();g.lineCap='round';g.lineJoin='round';
        g.globalAlpha*=Y.serveFlight(m) ? .30 : Y.ribbonInPosition(p,f,spatial) ? 1 : .43;
        const end=base(forecourt,0),start=base(domain.near,0);
        const dye=g.createLinearGradient(...start,...end);
        dye.addColorStop(0,'#f6b9de24');dye.addColorStop(.55,'#ef8ac61c');dye.addColorStop(1,'#faafc50a');
        g.beginPath();g.moveTo(...base(domain.near,-.80));
        for(const side of [-1,1]){
          const a=side<0?domain.near:forecourt,b=side<0?forecourt:domain.near,sign=-side;
          g.quadraticCurveTo(...base(a,side),...base(a+sign*.16,side));g.lineTo(...base(b-sign*.16,side));
          g.quadraticCurveTo(...base(b,side),...base(b,side*.80));g.lineTo(...base(b,-side*.80));
        }
        g.closePath();g.fillStyle=dye;g.fill();g.lineWidth=.85*k;g.strokeStyle='#fac1de80';g.stroke();
        if(f.guards>0&&grow>0){
          for(const side of [-1,1]){
            g.beginPath();g.moveTo(...base(domain.near,side));g.lineTo(...base(domain.far,side));
            g.strokeStyle='#ffddadbf';g.lineWidth=1.5*k;g.stroke();
          }
          const across=spatial&&Math.abs(pt(mid,0,z+width)[0]-pt(mid,0,z-width)[0])>Math.abs(pt(near,0,z)[0]-pt(far,0,z)[0]);
          const face=(v,h)=>across?pt(mid,h,z+v*width):pt(mid+v*(far-near)/2,h,z);
          const crown=face(0,top),foot=face(0,domain.bottom),left=face(-1,top),right=face(1,top);
          const ry=(foot[1]-crown[1])/1.93;
          wings(g,(left[0]+right[0])/2,crown[1]+ry,Math.abs(left[0]-right[0])*.5,ry,m.time,.83);
        }
        g.restore();
      }
    }
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 点线面使用统一几何投影；每个实体只有少量顶点和线段。 */
(function(G){
 const Y=G.YY,{clamp}=Y,TAU=Math.PI*2;
 // All measurements are relative to the cork. The nose always marks the real contact point.
 Y.SkillFX.rainbowBall=function(g,x,y,angle,size,time,index){
   const hue=Y.PRISM_SPECTRUM[index],wave=Math.sin(time*12),turn=time*5;
   g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size);
   g.lineCap='round';g.lineJoin='round';g.lineWidth=.18;
   function shape(points,fill,stroke){
     g.beginPath();g.moveTo(...points[0]);for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
     if(fill){g.closePath();g.fillStyle=fill;g.fill();}
     if(stroke){g.strokeStyle=stroke;g.stroke();}
   }
   function spark(px,py,r,col){g.fillStyle=col;g.beginPath();g.arc(px,py,r,0,TAU);g.fill();}
   switch(index){
     case 0: { // Forked flame, with a lighter tongue and detached embers.
       g.beginPath();g.moveTo(.2,-.08);g.bezierCurveTo(-.5,-.94,-1.6,-.45,-2.6,-1.05+wave*.18);
       g.quadraticCurveTo(-2.5,-.47,-2.1,-.24);g.lineTo(-3.9,.03+wave*.22);
       g.quadraticCurveTo(-3,.63,-2.4,.49);g.lineTo(-2.85,1+wave*.13);
       g.bezierCurveTo(-1.55,.76,-.55,1.02,.2,-.08);g.closePath();g.fillStyle='#ee543b';g.fill();
       shape([[.1,0],[-1.55,-.5],[-1.22,-.12],[-2.99,.12+wave*.14],[-1.6,.48]],'#ffbc53');
       spark(-3.33,-.68+wave*.18,.16,'#ffb34c');spark(-4.2,.48-wave*.18,.10,'#ff7960');break;
     }
     case 1: { // An orange vortex narrows toward the moving cork.
       for(let j=2;j>=0;j--){
         const r=.48+j*.21,phase=turn+j*1.1,px=-.48-j*1.05;
         g.beginPath();g.ellipse(px,0,r*.44,r,-.32,phase,phase+TAU*.84);g.strokeStyle=j===1?'#ffe2a1':'#ffa044';g.lineWidth=.24;g.stroke();
         const a=phase+TAU*.84,dx=r*.44*Math.cos(a),dy=r*Math.sin(a);
         spark(px+dx*Math.cos(-.32)-dy*Math.sin(-.32),dx*Math.sin(-.32)+dy*Math.cos(-.32),.18,'#fff1c2');
       }break;
     }
     case 2: { // A solar corona with long cardinal rays and short intervening rays.
       g.save();g.translate(-.6,0);g.rotate(turn*.32);
       g.strokeStyle='#ffce4d';g.beginPath();g.arc(0,0,.89,0,TAU);g.stroke();
       for(let j=0;j<8;j++){const r=j%2?1.24:1.75+.13*wave;
         shape([[.70,-.13],[r,0],[.70,.13]],j%2?'#ffd861':'#fff4a6');g.rotate(TAU/8);}
       spark(0,0,.67,'#ffce48');g.restore();break;
     }
     case 3: { // Hooked thorns alternate along a curved vine.
       g.strokeStyle='#6bd479';g.lineWidth=.30;g.beginPath();g.moveTo(.05,0);
       g.bezierCurveTo(-1.15,-1.03-wave*.12,-2,.90,-3.75,.16+wave*.18);g.stroke();
       shape([[-.75,-.31],[-1.02,-1.24],[-1.21,-.81],[-1.19,-.21]],'#adf48a');
       shape([[-1.72,.11],[-2.08,.98],[-2.29,.85],[-2.16,.11]],'#64ce70');
       shape([[-2.68,.31],[-3.16,-.58],[-3.26,-.19],[-3.12,.31]],'#a4eb82');break;
     }
     case 4: { // Two opposing arrowheads on intersecting tracks.
       const spread=.76+wave*.14;
       g.lineWidth=.22;
       shape([[-3.65,-spread],[-2.65,-spread],[-1.35,spread],[-.91,spread]],null,'#42cabb');
       shape([[-1.05,spread-.36],[-.45,spread],[-1.05,spread+.36]],'#53dccd');
       shape([[-.48,-spread],[-1.35,-spread],[-2.65,spread],[-3.07,spread]],null,'#b4fff2');
       shape([[-3,spread-.37],[-3.65,spread],[-3,spread+.37]],'#a1ffef');break;
     }
     case 5: { // Faceted spear with a six-branched snow crystal in its wake.
       shape([[.30,0],[-1.88,-.60],[-2.35,-.17],[-1.64,.57]],'#538dec','#c0e5ff');
       shape([[.22,0],[-2.23,-.15],[-1.64,.50]],'#a2dfff');
       g.save();g.translate(-3.06,.02);g.rotate(turn*.55);g.lineWidth=.14;
       for(let j=0;j<6;j++){shape([[0,0],[.84,0]],null,'#bbebff');shape([[.50,-.22],[.33,0],[.50,.22]],null,'#a8dfff');g.rotate(TAU/6);}
       g.restore();break;
     }
     case 6: { // A broken violet seal folds inward around a dark diamond.
       g.save();g.translate(-1.15,0);g.rotate(-turn*.6);g.lineWidth=.23;
       for(let j=0;j<3;j++){g.beginPath();g.arc(0,0,1.03,j*TAU/3,j*TAU/3+1.46);g.strokeStyle=j===1?'#ebc5ff':'#b97df4';g.stroke();}
       g.restore();shape([[-.52,0],[-1.19,-.69],[-1.81,0],[-1.19,.69]],'#674096','#f3ceff');
       for(let j=0;j<2;j++){const px=-2.35-j*.76-wave*.16,py=j?.38:-.43;
         shape([[px+.31,py],[px,py-.26],[px-.25,py],[px,py+.26]],j?'#aa72ee':'#e5afff');}break;
     }
   }
   // Pale feather ribs and the ivory cork remain readable against all seven trails.
   g.lineWidth=.13;shape([[-.08,0],[-1.31,-.48],[-1.38,.45]],hue.color,'#fff5d8');
   shape([[-1.26,-.16],[-.20,0],[-1.26,.19]],null,'#ffffffb8');
   spark(0,0,.36,'#172937');spark(.02,-.025,.28,'#fff9e2');g.restore();
 };
 Y.SkillFX.prismGlare=function(g,left,W,H,clip){
   if(!(left>0))return;
   const duration=Y.PRISM_SPECTRUM[2].duration;
   const alpha=clamp((duration-left)/.13,0,1)*clamp(left/.38,0,1);
   g.save();g.globalAlpha*=alpha;
   const wash=g.createRadialGradient(W*.5,H*.46,0,W*.5,H*.46,Math.max(W,H)*.66);
   wash.addColorStop(0,'rgba(255,249,208,.98)');wash.addColorStop(.58,'rgba(255,226,155,.95)');wash.addColorStop(1,'rgba(232,176,97,.85)');
   g.fillStyle=wash;if(clip)g.fillRect(...clip);else g.fillRect(0,0,W,H);g.restore();
 };
 // Wrap two barbed shoots around the shins for the entire grounding effect.
 Y.SkillFX.prismThorns=function(g,x,y,k,left,time){
   if(!(left>0))return;
   g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=clamp(left/.20,0,1);
   g.strokeStyle='rgba(117,231,129,.45)';g.lineWidth=.035;g.beginPath();g.ellipse(0,-.04,.38,.11,0,0,TAU);g.stroke();
   for(let j=0;j<2;j++){
     g.strokeStyle=j?'#b0ed86':'#408654';g.lineWidth=.053;g.beginPath();
     for(let i=0;i<=20;i++){
       const u=i/20,phase=u*TAU*1.15+Math.PI*j+Math.sin(time*3)*.18,px=Math.cos(phase)*(.28+.05*u),py=-.05-u*.79+Math.sin(phase)*.055;
       if(!i)g.moveTo(px,py);else g.lineTo(px,py);
       if(i%5===3){g.lineTo(px+Math.cos(phase)*.10,py-.12);g.lineTo(px,py);}
     }g.stroke();
   }g.restore();
 };
 // Compact live color badge near the flying rainbow shuttle so both players can read the active spectrum.
 Y.SkillFX.rainbowTag=function(g,x,y,index,time){
   const hue=Y.PRISM_SPECTRUM?.[index];if(!hue)return;
   const text=hue.name+'·'+hue.effect;
   g.save();
   g.font=Y.canvasFont(10.5, 800);
   const tw=g.measureText(text).width,w=tw+18,h=18,px=x-w/2,py=y-26;
   g.fillStyle='rgba(8,18,32,.86)';Y.rr(g,px,py,w,h,9);g.fill();
   g.strokeStyle=hue.color;g.lineWidth=1.2;g.stroke();
   g.fillStyle=hue.color;g.beginPath();g.arc(px+8,py+h/2,3.2,0,TAU);g.fill();
   g.textAlign='left';g.textBaseline='middle';g.fillStyle='#fff9ef';
   g.fillText(text,px+14,py+h/2+.5);
   g.restore();
 };
 // Visual status auras on affected players for all Xiaohong prism spectrum effects.
 Y.SkillFX.prismStatus=function(g,x,y,k,buff,time){
   if(!buff)return;
   if(buff.prismThorns>0)Y.SkillFX.prismThorns(g,x,y,k,buff.prismThorns,time);
   if(buff.prismBurn>0){
     const alpha=clamp(buff.prismBurn/.22,0,1);
     g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=alpha;
     const glow=g.createRadialGradient(0,-.75,.06,0,-.75,.72);
     glow.addColorStop(0,'rgba(255,104,94,.32)');glow.addColorStop(1,'rgba(255,104,94,0)');
     g.fillStyle=glow;g.beginPath();g.arc(0,-.75,.72,0,TAU);g.fill();
     for(let i=0;i<6;i++){
       const u=((time*2.2+i/6)%1),fx=Math.sin(time*5+i*1.9)*(.24+.14*(1-u)),fy=-.12-u*1.45;
       const r=(1-u)*.095;
       g.fillStyle=i%2?'#ff7056':'#ffd166';
       g.beginPath();g.moveTo(fx,fy-r*1.8);g.quadraticCurveTo(fx+r,fy,fx,fy+r);g.quadraticCurveTo(fx-r,fy,fx,fy-r*1.8);g.fill();
     }
     g.restore();
   }
   if(buff.prismDizzy>0){
     const alpha=clamp(buff.prismDizzy/.20,0,1);
     g.save();g.translate(x,y-k*1.98);g.scale(k,k);g.globalAlpha*=alpha;
     g.strokeStyle='rgba(255,180,82,.75)';g.lineWidth=.032;
     g.beginPath();g.ellipse(0,0,.36,.12,0,0,TAU);g.stroke();
     for(let i=0;i<3;i++){
       const a=time*6+i*TAU/3,sx=Math.cos(a)*.36,sy=Math.sin(a)*.12;
       g.fillStyle=i%2?'#ffe69b':'#ffa044';
       g.beginPath();
       for(let j=0;j<8;j++){const r=j%2?.045:.11,ang=j*Math.PI/4+time*4;j?g.lineTo(sx+Math.cos(ang)*r,sy+Math.sin(ang)*r):g.moveTo(sx+Math.cos(ang)*r,sy+Math.sin(ang)*r);}
       g.closePath();g.fill();
     }
     g.restore();
   }
   if(buff.prismGlare>0){
     const alpha=clamp(buff.prismGlare/.25,0,1);
     g.save();g.translate(x,y-k*1.65);g.scale(k,k);g.globalAlpha*=alpha*.85;
     g.rotate(time*2.4);
     for(let i=0;i<8;i++){
       const len=i%2?.34:.52;
       g.strokeStyle=i%2?'#fff6b5':'#ffe55d';g.lineWidth=.035;
       g.beginPath();g.moveTo(.16,0);g.lineTo(len,0);g.stroke();g.rotate(TAU/8);
     }
     g.restore();
   }
   if(buff.prismScrambleA>0||buff.prismScrambleB>0){
     const left=Math.max(buff.prismScrambleA||0,buff.prismScrambleB||0),alpha=clamp(left/.25,0,1);
     g.save();g.translate(x,y-k*1.05);g.scale(k,k);g.globalAlpha*=alpha*.9;
     g.strokeStyle='#58dfdc';g.lineWidth=.038;
     for(const sign of [-1,1]){
       const start=time*3.6+(sign<0?Math.PI:0);
       g.beginPath();g.arc(0,0,.46,start,start+1.7);g.stroke();
       const ex=Math.cos(start+1.7)*.46,ey=Math.sin(start+1.7)*.46,tan=start+1.7+Math.PI/2;
       g.fillStyle='#a8fff8';g.beginPath();
       g.moveTo(ex+Math.cos(tan)*.10,ey+Math.sin(tan)*.10);
       g.lineTo(ex-Math.cos(tan-.5)*.08,ey-Math.sin(tan-.5)*.08);
       g.lineTo(ex-Math.cos(tan+.5)*.08,ey-Math.sin(tan+.5)*.08);
       g.closePath();g.fill();
     }
     g.restore();
   }
   if(buff.prismFrost>0){
     const alpha=clamp(buff.prismFrost/.25,0,1);
     g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=alpha;
     const ice=g.createRadialGradient(0,-.25,.05,0,-.25,.55);
     ice.addColorStop(0,'rgba(146,214,255,.36)');ice.addColorStop(1,'rgba(99,155,255,0)');
     g.fillStyle=ice;g.beginPath();g.ellipse(0,-.12,.52,.22,0,0,TAU);g.fill();
     g.fillStyle='rgba(150,218,255,.30)';g.strokeStyle='#bfe7ff';g.lineWidth=.032;
     for(const [cx,w,h] of [[-.26,.14,.42],[0,.18,.58],[.24,.14,.38]]){
       g.beginPath();g.moveTo(cx-w,-.02);g.lineTo(cx,-h);g.lineTo(cx+w,-.02);g.closePath();g.fill();g.stroke();
     }
     for(let i=0;i<5;i++){
       const u=((time*1.4+i*.21)%1),sx=Math.sin(time*2.5+i*2.1)*.42,sy=-1.5+u*1.35;
       g.fillStyle='rgba(220,245,255,'+((1-u)*.85)+')';g.beginPath();g.arc(sx,sy,.032,0,TAU);g.fill();
     }
     g.restore();
   }
 };
 // Dramatic chromatic shockwave burst when any rainbow spectrum effect lands (especially instant purple drain).
 Y.SkillFX.prismTrigger=function(g,x,y,k,u,color){
   const alpha=Math.sin(Math.PI*clamp(u,0,1));
   g.save();g.translate(x,y);g.globalAlpha*=alpha;
   const r=k*(.25+u*1.05);
   g.strokeStyle=color;g.lineWidth=Math.max(1.5,k*.06*(1-u*.6));
   g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
   g.strokeStyle='#ffffffcc';g.lineWidth=1.2;
   for(let i=0;i<8;i++){
     const a=i*TAU/8+u*.65;
     g.beginPath();g.moveTo(Math.cos(a)*r*.65,Math.sin(a)*r*.65);g.lineTo(Math.cos(a)*(r+k*.18),Math.sin(a)*(r+k*.18));g.stroke();
   }
   g.restore();
 };
 // A flaking amber strike and a refracted wake both follow the projected exit direction.
 Y.SkillFX.fossilImpact=function(g,x,y,k,angle,e){
   const u=clamp(e.age/.32,0,1),spread=Math.sqrt(u);
   g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k);g.globalAlpha*=1-u*u;
   g.strokeStyle=e.tail?'#efac55':'#e7c68a';g.lineWidth=.065*(1-u)+.012;
   g.beginPath();g.ellipse(0,0,.11+.29*spread,.18+.42*spread,0,.54,TAU-.54);g.stroke();
   for(let i=-2;i<=2;i++){
     g.save();g.rotate(i*.35);const r=.10+spread*(.60-.085*Math.abs(i));
     g.fillStyle=i%2?'#ffcf86':'#fff6da';g.beginPath();g.moveTo(r+.16*(1-u),0);
     g.lineTo(r-.08,.042);g.lineTo(r-.18*(1-u),0);g.lineTo(r-.08,-.035);g.closePath();g.fill();g.restore();
   }
   g.restore();
 };
 Y.SkillFX.geometryWake=function(g,x,y,k,angle,pace,rainbow){
   const length=.34+Math.min(1,pace-1)*1.65;
   const colors=rainbow?['#ff99aa','#fff1aa','#86edff']:['#ffc36c','#fff7cf','#ffda96'];
   g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k);
   for(let i=0;i<3;i++){
     const off=(i-1)*.065,tail=-length*(i===1?1:.76);
     const fade=g.createLinearGradient(tail,0,-.04,0);fade.addColorStop(0,'transparent');fade.addColorStop(1,colors[i]);
     g.fillStyle=fade;g.beginPath();g.moveTo(-.06,off*.26);g.lineTo(tail,off*1.8);
     g.lineTo(-.28,off+.025);g.closePath();g.fill();
   }
   g.restore();
 };
 Y.SkillFX.geometry=function(g,e,m,project,time){
  const spatial=m.courtMode==='3d',pt=(x,y,z=0)=>project(x,y,z),q=pt(e.x,e.y,e.z||0),scale=clamp(q.k||38,20,80);
  const opacity=Y.serveDeviceOpacity(m,e),life=clamp(e.t/.25,0,1),fade=life*opacity,col=e.k==='geoPlane'||e.prism?'#70dbc5':'#ffdc9c';
  const path=(points,close=false)=>{g.beginPath();points.forEach((v,i)=>{const p=pt(...v);i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);});if(close)g.closePath();};
  const dot=(v,r=3)=>{const p=pt(...v);g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.fill();};
  g.save();g.globalAlpha*=fade;g.strokeStyle=col;g.fillStyle=col;g.lineWidth=1.5;
  if(e.k==='geoNode'){
   if(e.guard){
     const anchors=m.ents.filter(v=>v.k==='geoNode'&&v.o===e.o&&v.guard);
     if(anchors.length===1&&!m.ents.some(v=>['geoRoute','geoLineReady'].includes(v.k)&&v.o===e.o)){
       const target=pt(m.players[e.o].dir*e.depth,.04,e.lane||0);
       g.save();g.globalAlpha*=clamp(e.age/e.warm,0,1);g.strokeStyle='rgba(255,185,130,.65)';g.fillStyle='rgba(255,170,100,.08)';
       g.beginPath();g.ellipse(target.x,target.y,scale*.39,scale*.09,0,0,TAU);g.fill();g.stroke();g.restore();
     }
     Y.SkillFX.prism(g,q.x,q.y,scale,scale*.46,e,time,0,null,0,0);
   }else{
     const r=scale*.1*(1+.3*Math.exp(-e.age*12));g.beginPath();g.arc(q.x,q.y,r,0,TAU);g.fill();g.globalAlpha*=.6;g.beginPath();g.arc(q.x,q.y,r+4,-Math.PI/2,-Math.PI/2+TAU*clamp(e.t/10,0,1));g.stroke();
   }
  }else if(e.k==='geoShards'){
   const u=clamp(e.age/.45,0,1),boost=clamp((e.bounces||1)-1,0,2);
   g.globalAlpha*=1-u;
   for(let i=0;i<9;i++){
     const angle=e.id+i*TAU/9,r=scale*(.15+u*(.7+boost*.2));
     g.save();g.translate(q.x+r*Math.cos(angle),q.y+r*Math.sin(angle));g.rotate(angle+u*2);
     g.fillStyle=i%2?'#ffedb5':'#ff9c4d';g.beginPath();g.moveTo(0,-4-boost);g.lineTo(2.5,0);g.lineTo(0,4+boost);g.lineTo(-2.5,0);g.closePath();g.fill();g.restore();
   }
  }else if(e.k==='geoDash'){
   g.globalAlpha*=.6;g.setLineDash([4,5]);path([[e.sx,.06,e.sz],[e.tx,.06,e.tz]]);g.stroke();g.setLineDash([]);const end=pt(e.tx,.08,e.tz);g.beginPath();g.ellipse(end.x,end.y,scale*.24,scale*.08,0,0,TAU);g.stroke();dot([e.sx,.08,e.sz]);
  }else if(e.k==='geoLineReady'){
   const p=m.players[e.o];g.globalAlpha*=.65;path([[p.x-p.dir*.25,p.y+2.15,p.z||0],[p.x+p.dir*.2,p.y+2.4,p.z||0],[p.x+p.dir*.55,p.y+2.1,p.z||0]]);g.stroke();
  }else if(e.k==='geoPlane'){
   // 小红 · 三棱镜本体：立体光学水晶棱柱 + 镜面焦散扫光 + 色散双边晕 + 白光入射七彩光谱扇（2D/3D 共用）
   const a=[e.ax,spatial?.06:e.ay,e.az],b=[e.bx,spatial?.06:e.by,e.bz],c=[e.cx,spatial?.06:e.cy,e.cz];
   const hot=e.hitT==null?0:clamp(1-(m.time-e.hitT)/.65,0,1),warm=e.age<e.warm,pa=pt(...a),pb=pt(...b),pc=pt(...c);
   const cx=(pa.x+pb.x+pc.x)/3,cy=(pa.y+pb.y+pc.y)/3;
   if(spatial){
    const topH=3.7,aT=[a[0],topH,a[2]],bT=[b[0],topH,b[2]],cT=[c[0],topH,c[2]];
    g.save();g.globalAlpha=fade*(warm?.14:.30+hot*.18);
    for(const [f1,f2,f3,f4,col1,col2]of [[a,b,bT,aT,'rgba(162,250,242,0.34)','rgba(86,188,225,0.08)'],[b,c,cT,bT,'rgba(225,255,252,0.28)','rgba(116,214,238,0.06)'],[c,a,aT,cT,'rgba(190,235,255,0.22)','rgba(92,165,228,0.05)']]){
     const p1=pt(...f1),p3=pt(...f3),fg=g.createLinearGradient(p1.x,p1.y,p3.x,p3.y);
     fg.addColorStop(0,col1);fg.addColorStop(1,col2);
     path([f1,f2,f3,f4],true);g.fillStyle=fg;g.fill();
    }
    g.strokeStyle=hot>.1?'rgba(255,255,255,0.85)':'rgba(178,252,244,0.52)';g.lineWidth=1.1;
    for(const [v,vT]of [[a,aT],[b,bT],[c,cT]]){path([v,vT]);g.stroke();}
    path([aT,bT,cT],true);g.strokeStyle='rgba(220,255,252,0.42)';g.stroke();
    g.restore();
   }
   g.save();g.globalAlpha=fade*(warm?.38:.94);
   const glass=g.createLinearGradient(pa.x,pa.y,pc.x,pc.y);
   glass.addColorStop(0,hot>.1?'rgba(255,255,255,0.58)':'rgba(232,255,252,0.38)');
   glass.addColorStop(0.5,hot>.1?'rgba(155,255,232,0.44)':'rgba(104,228,214,0.24)');
   glass.addColorStop(1,'rgba(92,168,236,0.32)');
   path([a,b,c],true);g.fillStyle=glass;g.fill();
   g.save();g.clip();
   const glint=((time*.45)%1)*2.2-1.1,gx=cx+glint*scale*1.5;
   const gg=g.createLinearGradient(gx-scale*.35,cy-scale,gx+scale*.35,cy+scale);
   gg.addColorStop(0,'rgba(255,255,255,0)');gg.addColorStop(.5,'rgba(255,255,255,0.44)');gg.addColorStop(1,'rgba(255,255,255,0)');
   g.fillStyle=gg;g.fillRect(cx-scale*3,cy-scale*3,scale*6,scale*6);
   g.strokeStyle='rgba(255,255,255,0.48)';g.lineWidth=1;
   for(const v of [pa,pb,pc]){g.beginPath();g.moveTo(cx,cy);g.lineTo(v.x,v.y);g.stroke();}
   g.restore();
   if(!warm){
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=0.42+hot*.4;
    g.translate(-1.6,0);path([a,b,c],true);g.strokeStyle='#ff74a8';g.lineWidth=1.4;g.stroke();
    g.translate(3.2,0);path([a,b,c],true);g.strokeStyle='#6cf6ff';g.lineWidth=1.4;g.stroke();
    g.restore();
   }
   path([a,b,c],true);g.setLineDash(warm?[5,5]:[]);
   g.strokeStyle=hot>.1?'#ffffff':'#c4fff6';g.lineWidth=warm?1.4:2;g.stroke();g.setLineDash([]);
   g.restore();
   // 白光入射 → 中心色散星核 → 七彩光学丝带扇形色散
   const origin=pt(e.x,spatial?1.15:e.y,e.z||0),dir=m.players[e.o].dir;
   const end=pt(e.x+dir*.98,spatial?1.45:e.y+.32,e.z||0),start=pt(e.x-dir*.68,spatial?.95:e.y-.14,e.z||0);
   g.save();g.globalCompositeOperation='lighter';g.globalAlpha=fade*(warm?.35:hot?.98:.78);
   g.strokeStyle='rgba(255,252,238,0.45)';g.lineWidth=5;g.beginPath();g.moveTo(start.x,start.y);g.lineTo(origin.x,origin.y);g.stroke();
   g.strokeStyle='#ffffff';g.lineWidth=1.8;g.beginPath();g.moveTo(start.x,start.y);g.lineTo(origin.x,origin.y);g.stroke();
   const dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy)||1,nx=-dy/length,ny=dx/length;
   Y.PRISM_SPECTRUM.forEach((h,i)=>{
    const spread=(i-3)*scale*(hot?.13:.082),ex=end.x+nx*spread,ey=end.y+ny*spread;
    const sg=g.createLinearGradient(origin.x,origin.y,ex,ey);
    sg.addColorStop(0,h.color+'dd');sg.addColorStop(.75,h.color+'99');sg.addColorStop(1,h.color+'00');
    g.strokeStyle=sg;g.lineWidth=hot>.1?4.6:3.2;g.beginPath();g.moveTo(origin.x,origin.y);g.lineTo(ex,ey);g.stroke();
    g.strokeStyle='#ffffffaa';g.lineWidth=.9;g.beginPath();g.moveTo(origin.x,origin.y);g.lineTo(origin.x+(ex-origin.x)*.7,origin.y+(ey-origin.y)*.7);g.stroke();
   });
   const coreG=g.createRadialGradient(origin.x,origin.y,0,origin.x,origin.y,scale*(.28+hot*.22));
   coreG.addColorStop(0,'rgba(255,255,255,0.95)');coreG.addColorStop(.45,'rgba(170,255,242,0.42)');coreG.addColorStop(1,'rgba(170,255,242,0)');
   g.fillStyle=coreG;g.beginPath();g.arc(origin.x,origin.y,scale*(.28+hot*.22),0,TAU);g.fill();
   g.restore();
   g.globalAlpha=fade*.96;
   for(const v of [pa,pb,pc]){
    const dr=warm?3:4.4;
    g.fillStyle='#effffc';g.strokeStyle='#5de6d2';g.lineWidth=1.2;
    g.beginPath();g.moveTo(v.x,v.y-dr);g.lineTo(v.x+dr,v.y);g.lineTo(v.x,v.y+dr);g.lineTo(v.x-dr,v.y);g.closePath();g.fill();g.stroke();
   }
   const label='余 '+Math.max(0,e.n||0)+' 次',size=clamp(Math.round(scale*.22),11,15);
   g.globalAlpha=life*(opacity<1?.72:1);g.setLineDash([]);
   g.font=Y.canvasFont(size,800);g.textAlign='center';g.textBaseline='middle';
   const w=g.measureText(label).width+14,h=size+8;
   const owner=m.players[e.o];
   const anchor=[pa,pb,pc].reduce((best,v)=>spatial?
     (Math.abs(v.x-cx)>Math.abs(best.x-cx)?v:best):(v.y<best.y?v:best));
   const avatar=pt(owner.x,owner.y+2.35,owner.z||0);
   const back=Math.sign(pt(owner.x-owner.dir,0,owner.z||0).x-avatar.x)||1;
   const bx=spatial?Y.lerp(cx,anchor.x,.8):Math.abs(anchor.x-avatar.x)<w/2+12?avatar.x+back*(w/2+17):anchor.x;
   const by=anchor.y-h/2-6;
   g.fillStyle='#102831';Y.rr(g,bx-w/2,by-h/2,w,h,h/2);g.fill();
   g.strokeStyle=e.n>0?'#8fe5d8':'#77979c';g.lineWidth=1;g.stroke();
   g.fillStyle=e.n>0?'#e5fff9':'#b9c9ca';g.fillText(label,bx,by+.5);
  }else if(e.k==='geoRoute'){
   const a=[e.ax,e.ay,e.az],c=[e.cx,e.cy,e.cz];
   const route=e.route.map(v=>[v.x,v.y,v.z]);
   let colored=!!e.prism;
   route.forEach((point,i)=>{
    const corner=e.route[i],beamCol=colored||corner.prism?'#82f7dc':'#ffe39c';
    g.save();g.globalAlpha*=.28;g.strokeStyle=beamCol;g.lineWidth=corner.board?6.5:5;path([route[i-1]||a,point]);g.stroke();g.restore();
    g.save();g.globalAlpha*=.88;g.setLineDash([6,5]);g.lineDashOffset=-time*45;g.lineWidth=corner.board?2.3:1.8;g.strokeStyle=beamCol;path([route[i-1]||a,point]);g.stroke();g.restore();
    colored||=!!corner.prism;
   });
   g.save();g.globalAlpha*=.72;g.setLineDash([5,5]);g.lineDashOffset=-time*45;g.strokeStyle=colored?'#82f7dc':'#ffe39c';g.lineWidth=1.8;path([route.at(-1),c]);g.stroke();g.restore();
   for(const [i,point] of route.entries()){
    const v=pt(...point),dr=e.route[i].board?5.5:3.5;
    g.fillStyle=e.route[i].prism?'#b8fff0':'#fff6d6';g.strokeStyle=e.route[i].prism?'#5ce8cc':'#ffbe64';g.lineWidth=1.2;
    g.beginPath();g.moveTo(v.x,v.y-dr);g.lineTo(v.x+dr,v.y);g.lineTo(v.x,v.y+dr);g.lineTo(v.x-dr,v.y);g.closePath();g.fill();g.stroke();
   }
   const end=pt(...c);g.strokeStyle=colored?'#82f7dc':'#ffe39c';g.lineWidth=1.6;g.beginPath();g.ellipse(end.x,end.y,scale*.28,scale*.09,0,0,TAU);g.stroke();
  }else{g.globalAlpha*=clamp(e.t/.3,0,1);g.beginPath();g.arc(q.x,q.y,scale*(.1+.45*e.age/.3),0,TAU);g.stroke();}
  g.restore();
 };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
(function(G){
 const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2;
 // 猴子 · 藤蔓弹弓 & 筋斗云补追：活藤编织弓臂 + 木结双锚 + 蓄力弹性兜网 + 崩射落叶震波（2D/3D 共用）
 F.balanceCourt=function(g,e,m,project,time){
  const q=project(e.x,e.y,e.z||0),k=q.k||40;
  const leaf=(x,y,ang,sz,col)=>{g.save();g.translate(x,y);g.rotate(ang);g.fillStyle=col;g.strokeStyle='#dcffa8';g.lineWidth=.7;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(sz*.55,-sz*.4,sz,0);g.quadraticCurveTo(sz*.55,sz*.4,0,0);g.fill();g.stroke();g.restore();};
  g.save();g.globalAlpha*=Y.clamp(e.t/.3,0,1)*Y.serveDeviceOpacity(m,e);
  if(e.k==='cloudRest'){
   const gl=g.createRadialGradient(q.x,q.y,2,q.x,q.y,k*.72);gl.addColorStop(0,'rgba(255,228,140,0.42)');gl.addColorStop(1,'rgba(255,212,102,0)');
   g.fillStyle=gl;g.beginPath();g.ellipse(q.x,q.y,k*.72,k*.24,0,0,TAU);g.fill();
   g.fillStyle='rgba(255,248,224,0.34)';g.strokeStyle='#ffe29a';g.lineWidth=1.8;
   g.beginPath();g.ellipse(q.x,q.y,k*.6,k*.17,0,0,TAU);g.fill();g.stroke();
   g.font=Y.canvasFont(10, 700);g.fillStyle='#ffe8ae';g.textAlign='center';g.fillText('筋斗云 · 再追一次',q.x,q.y-12);
  }else if(e.k==='vineNet'){
   const s=m.shuttle,hold=s.ctl?.k==='vineBow'&&s.ctl.e===e.id,strength=hold?Y.vineStrength(s.ctl.incomingSpeed):0;
   const warm=e.age<e.warm,left=project(e.x-.62,e.y+.52,(e.z||0)-.22),right=project(e.x+.62,e.y+.52,(e.z||0)+.22);
   const cord=hold&&Number.isFinite(s.x)&&Number.isFinite(s.y)?project(s.x,s.y,s.z||0):{x:q.x,y:q.y+Math.sin(time*4)*2.2};
   if(!Number.isFinite(cord.x)||!Number.isFinite(cord.y)||!Number.isFinite(left.x)||!Number.isFinite(right.x)){g.restore();return;}
   g.globalAlpha*=warm?.42:.96;g.lineCap='round';g.lineJoin='round';
   // 1. 柔光生态场晕（蓄力拉弓时亮起翡翠金芒）
   const aura=g.createRadialGradient(cord.x,cord.y,2,cord.x,cord.y,k*(.62+strength*.45));
   aura.addColorStop(0,hold?`rgba(222,255,134,${.34+strength*.34})`:'rgba(136,228,104,0.18)');aura.addColorStop(1,'rgba(120,210,90,0)');
   g.fillStyle=aura;g.beginPath();g.arc(cord.x,cord.y,k*(.62+strength*.45),0,TAU);g.fill();
   // 2. 顶部编织藤弓弧与下垂叶须（暗林影 + 翠绿藤 + 嫩黄缠丝）
   const midX=(left.x+right.x)/2,midY=(left.y+right.y)/2+k*.14;
   g.strokeStyle='#2a5822';g.lineWidth=Math.max(4.2,k*.08);g.beginPath();g.moveTo(left.x,left.y);g.quadraticCurveTo(midX,midY,right.x,right.y);g.stroke();
   g.strokeStyle='#69c74c';g.lineWidth=Math.max(2.4,k*.046);g.stroke();
   g.strokeStyle='#c9ff8e';g.lineWidth=1.1;g.beginPath();g.moveTo(left.x,left.y-1);g.quadraticCurveTo(midX,midY-2,right.x,right.y-1);g.stroke();
   // 垂挂细藤蔓丝，柔化悬空结构
   g.strokeStyle='rgba(128,216,96,0.52)';g.lineWidth=1.1;
   for(let i=1;i<5;i++){
    const u=i/5,bx=(1-u)*(1-u)*left.x+2*(1-u)*u*midX+u*u*right.x,by=(1-u)*(1-u)*left.y+2*(1-u)*u*midY+u*u*right.y;
    const sway=Math.sin(time*3.2+i*1.4)*3.5;
    g.beginPath();g.moveTo(bx,by);g.quadraticCurveTo(bx+sway,by+k*.18,bx+sway*.6,by+k*(.26+(i%2)*.1));g.stroke();
    if(i%2===1)leaf(bx,by,i<3?-2.3:-.8,Math.max(6,k*.14),'#7ce058');
   }
   // 3. 弹性藤蔓弹弓主绳（接球兜住时绷紧发亮、微颤蓄能）
   const vib=hold?Math.sin(time*48)*strength*1.8:0;
   const cordCol=hold?(strength>.45?'#eeff8c':'#c8ff7d'):'#98e66e';
   for(const anchor of [left,right]){
    const mx=(anchor.x+cord.x)/2+vib,my=(anchor.y+cord.y)/2+(hold?0:k*.06);
    g.strokeStyle='#244b1d';g.lineWidth=Math.max(3.6,k*.065)+strength*1.8;g.beginPath();g.moveTo(anchor.x,anchor.y);g.quadraticCurveTo(mx,my,cord.x,cord.y);g.stroke();
    g.strokeStyle=cordCol;g.lineWidth=Math.max(1.8,k*.035)+strength*1.8;g.stroke();
    if(hold){g.strokeStyle='#ffffffcc';g.lineWidth=1;g.beginPath();g.moveTo(anchor.x,anchor.y);g.lineTo(cord.x,cord.y);g.stroke();}
   }
   // 4. 中央叶兜（接球蓄力时呈现蓄能环与双叶托兜）
   if(hold){
    g.strokeStyle=strength>.45?'#f4ff9c':'#b8ff80';g.lineWidth=1.8+strength*1.6;
    g.beginPath();g.arc(cord.x,cord.y,k*(.16+strength*.08),0,TAU);g.stroke();
    leaf(cord.x-4,cord.y,-2.5,Math.max(7,k*.18),'#b8ff72');leaf(cord.x+4,cord.y,-.6,Math.max(7,k*.18),'#86e85b');
   }else{
    leaf(cord.x-3,cord.y,-2.6,Math.max(6,k*.15),'#8ce663');leaf(cord.x+3,cord.y,-.5,Math.max(6,k*.15),'#6ac949');
   }
   // 5. 左右双木结缠藤锚点（清晰展示弹弓支架）
   for(const [idx,a]of [[0,left],[1,right]]){
    const ar=Math.max(4.5,k*.09);
    g.fillStyle='#5c3c20';g.strokeStyle='#a8ec6e';g.lineWidth=1.6;g.beginPath();g.arc(a.x,a.y,ar,0,TAU);g.fill();g.stroke();
    g.fillStyle='#ffe28a';g.beginPath();g.arc(a.x,a.y,ar*.38,0,TAU);g.fill();
    leaf(a.x,a.y,idx?-.5:-2.6,Math.max(7,k*.16),'#8ee862');
    leaf(a.x,a.y,idx?.4:2.7,Math.max(6,k*.13),'#58b842');
   }
  }else{
   // vineSnap：弹弓崩射回弹震波 + 翠叶与金汁星芒迸发
   const strength=e.strength||0,u=Y.clamp(e.age/.32,0,1),rad=k*(.18+u*(.95+strength*.65));
   g.strokeStyle='#e6ff96';g.lineWidth=2.2+2.4*strength*(1-u*.6);g.beginPath();g.arc(q.x,q.y,rad,0,TAU);g.stroke();
   g.strokeStyle='#8ef264';g.lineWidth=1.4;g.beginPath();g.arc(q.x,q.y,rad*.62,0,TAU);g.stroke();
   for(let i=0;i<6;i++){
    const a=i*TAU/6+u*.7,d=rad*(.65+(i%2)*.28);
    leaf(q.x+Math.cos(a)*d,q.y+Math.sin(a)*d,a,Math.max(6,k*.15)*(1-u*.35),i%2?'#d8ff88':'#72dc54');
   }
  }g.restore();
 };
 const air=F.air;F.air=function(R,g,m,o,dt){air.call(this,R,g,m,o,dt);for(const e of m.ents||[])if(['vineNet','vineSnap','cloudRest'].includes(e.k))F.balanceCourt(g,e,m,(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc}),R.time);};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
