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
  // 飞轮悬在副手下方，挂线时跟随羽裙。收线后轮芯沿金线退回，不覆盖球头。
  function drawReel(R,g,m,e,p){
    const s=m.shuttle,flight=e.stroke!=null,age=e.pulledAt==null?-1:e.age-e.pulledAt;
    if(m.phase!=='rally'||age>.34||flight&&(!s.live||s.ctl||s.netHit||s.hide||s.veil>0||R.clubVision?.hidden))return;
    const opt=R.charOpts(p,m),pose=opt.pose||YY.charPose(p,R.time,opt),k=R.sc;
    const handX=p.x+pose.W2[0]*p.dir,handY=p.y+pose.W2[1];
    const [hx,hy]=W(R,handX,handY),[faceX,faceY]=W(R,p.x+pose.hd[0]*p.dir,p.y+pose.hd[1]);
    const fine=R.quality&&!R.reducedEffects,gold=age>=0;
    const pull=clamp((age-.075)/.265,0,1),back=pull*pull*(3-2*pull);
    const x=flight?lerp(s.x-p.dir*.38,handX,back):handX+p.dir*.1*Math.sin(e.age*6);
    const y=flight?lerp(s.y+.035,handY,back)-Math.sin(back*Math.PI)*.22:handY-.31+.025*Math.cos(e.age*6);
    const [tx,ty]=W(R,x,y),spin=e.age*14-(gold?age*40:0);
    const color=gold?'#ffca59':'#76eed5',radius=k*(flight?.116:.14);
    g.save();g.globalAlpha*=1-back;
    if(R.lookOf(m,e.o)?.forge){
      YY.ForgeArt.wheel(g,{x:hx,y:hy,k},{x:tx,y:ty,k},{x:faceX,y:faceY,k},
        {...e,x,y,spin,ph:gold?2:1},m.time,fine);
    }else{
      const sag=flight?(gold?0:.33):.025;
      g.beginPath();g.moveTo(hx,hy);g.quadraticCurveTo((hx+tx)/2,(hy+ty)/2+k*sag,tx,ty);
      g.strokeStyle=gold?'#62411ee6':'#0e373f99';g.lineWidth=gold?3:2;g.stroke();
      g.strokeStyle=gold?'#ffd774':flight?'#76eed59c':color;g.lineWidth=gold?1.65:1;g.stroke();
      YY.CharacterArt.flywheel(g,tx,ty,radius,spin,1);
    }
    if(flight){
      // 两侧均能看到过网开窗与收线信号，只有技能键显示操作文字。
      g.lineWidth=gold?2:1.25;g.strokeStyle=color;
      const r=radius*(gold?1.6+2.1*back:1.5);
      for(let i=0;i<2;i++){
        const start=spin*.4+i*Math.PI;
        g.beginPath();g.arc(tx,ty,r,start,start+(e.open?2.62:1.32));g.stroke();
      }
      if(gold&&fine){
        const u=clamp(age/.18,0,1),[sx,sy]=W(R,s.x,s.y);
        g.globalAlpha*=1-u;
        for(let i=0;i<6;i++){
          const a=TAU*i/6+.4,dx=Math.cos(a)*k,dy=Math.sin(a)*k;
          g.beginPath();g.moveTo(sx+dx*(.18+.18*u),sy+dy*(.18+.18*u));
          g.lineTo(sx+dx*(.30+.22*u),sy+dy*(.30+.22*u));g.stroke();
        }
      }
    }
    g.restore();
  }
  function font(R, px, w) { return YY.canvasFont(Math.round(px * (R.hudK || 1)), w || 800); }
  /** 小标签（技能名 / 状态）：磨砂玻璃战术徽牌 + 柔光描边 + 技能色点 */
  function tag(R, ctx, text, x, y, color, alpha) {
    const fs = Math.max(10, R.sc * 0.15);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.font = font(R, fs, 800);
    const [X, Y] = W(R, x, y), tw = ctx.measureText(text).width, h = fs + 7, pw = tw + 18, px = X - pw / 2, py = Y - h / 2;
    ctx.fillStyle = 'rgba(2,6,18,0.42)'; YY.rr(ctx, px + 1, py + 2.5, pw, h, h / 2); ctx.fill();
    const bg = ctx.createLinearGradient(0, py, 0, py + h);
    bg.addColorStop(0, 'rgba(18,30,52,0.88)'); bg.addColorStop(1, 'rgba(7,12,28,0.86)');
    ctx.fillStyle = bg; YY.rr(ctx, px, py, pw, h, h / 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(px + h * 0.45, py + 0.8, Math.max(0, pw - h * 0.9), 1);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px + 6.5, Y, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, X + 2.5, Y + 0.5);
    ctx.restore();
  }
  /** 拍头：椭圆拍框 + 网线；ang 为拍杆方向 */
  function racketHead(ctx, X, Y, ang, k, color, flash) {
    ctx.save(); ctx.translate(X, Y); ctx.rotate(ang);
    if (flash) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, k * 0.28, k * 0.22, 0, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    // 拍框外发光
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(0, 0, k * 0.08, 0, 0, k * 0.3);
    halo.addColorStop(0, 'rgba(180,255,225,0.22)'); halo.addColorStop(1, 'rgba(120,240,200,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.ellipse(0, 0, k * 0.3, k * 0.24, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // 拍面：半透明网底
    ctx.fillStyle = 'rgba(232,255,247,0.18)'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, k * 0.035);
    ctx.beginPath(); ctx.ellipse(0, 0, k * 0.17, k * 0.13, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // 拍框内侧高光圈
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, k * 0.155, k * 0.115, 0, 0, TAU); ctx.stroke();
    // 网线
    ctx.strokeStyle = 'rgba(232,255,247,0.55)'; ctx.lineWidth = 1;
    for (const d of [-0.08, 0, 0.08]) { ctx.beginPath(); ctx.moveTo(d * k, -k * 0.12); ctx.lineTo(d * k, k * 0.12); ctx.moveTo(-k * 0.15, d * k * 0.8); ctx.lineTo(k * 0.15, d * k * 0.8); ctx.stroke(); }
    // 拍框与拍杆的连接喉部
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-k * 0.2, -k * 0.03); ctx.lineTo(-k * 0.14, -k * 0.05); ctx.lineTo(-k * 0.14, k * 0.05); ctx.lineTo(-k * 0.2, k * 0.03); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function spinRacket(g,p,e,wrist,project,spatial,forge=false,head=null,fine=true){
    const frame=YY.spinRacketFrame(p,e,spatial),center=project(...wrist);
    const tip=(f,k)=>project(...wrist.map((v,i)=>v+f.heads[k][i]-f.grip[i]));
    const ends=frame.heads.map((_,k)=>forge?YY.ForgeArt.spinTip(frame,k,project):tip(frame,k));
    // Briefly pin the striking face to the cork, then release back into the rotation.
    const impact=e.hit,weight=impact?unit(1-(e.age-impact.age)/YY.SKILLS.xuanpai.impactTime):0;
    if(weight){
      const q=project(impact.x,impact.y,impact.z),end=ends[impact.k];
      end.x=lerp(end.x,q.x,weight);end.y=lerp(end.y,q.y,weight);
      if(!forge){
        const other=ends[1-impact.k];other.x=2*center.x-end.x;other.y=2*center.y-end.y;
      }
    }
    if(forge)return YY.ForgeArt.spin(g,center,ends,head,e,weight,fine,project,p,spatial);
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
  /** 倒计时圆环：u = 剩余比例（带柔光轨道与高光端珠） */
  function timer(R, ctx, x, y, r, u, color) {
    const [X, Y] = W(R, x, y), rr = r * R.sc, ratio = clamp(u, 0, 1);
    const endA = -Math.PI / 2 + TAU * ratio;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.4, R.sc * 0.042);
    ctx.strokeStyle = 'rgba(4,10,24,0.52)'; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke();
    if (ratio > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.45;
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(4, R.sc * 0.07);
      ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, endA); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, R.sc * 0.036);
      ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, endA); ctx.stroke();
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath(); ctx.arc(X + Math.cos(endA) * rr, Y + Math.sin(endA) * rr, Math.max(1.5, R.sc * 0.025), 0, TAU); ctx.fill();
    }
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
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.35; ctx.lineWidth = 5;
      ctx.beginPath(); pv.pts.forEach((q, i) => { const [X, Y] = W(R, q.x, q.y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
      ctx.restore();
      ctx.setLineDash(pv.bun ? [2, 6] : [7, 5]); ctx.lineDashOffset = -(R.time || 0) * 34; ctx.beginPath();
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
    // 底部暗面：让包子有坐实的体积
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.85, 0, 0, TAU); ctx.clip();
    const ug = ctx.createLinearGradient(0, r * 0.1, 0, r * 0.9);
    ug.addColorStop(0, 'rgba(190,130,70,0)'); ug.addColorStop(1, 'rgba(150,96,48,0.42)');
    ctx.fillStyle = ug; ctx.fillRect(-r, 0, r * 2, r);
    // 顶部高光斑
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.38, r * 0.28, r * 0.15, -0.5, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(176,128,74,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.85, 0, 0, TAU); ctx.stroke();
    // 顶部手工褶纹与高光收口
    ctx.globalAlpha = 1; ctx.strokeStyle = '#c49863'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.26;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.62);
      ctx.quadraticCurveTo(Math.cos(a) * r * 0.38, -r * 0.48, Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.22 - r * 0.34);
      ctx.stroke();
    }
    // 褶纹之间的阴影，让褶子立体
    ctx.strokeStyle = 'rgba(160,110,60,0.35)'; ctx.lineWidth = r * 0.05;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i - 3.5) * 0.26;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.58);
      ctx.quadraticCurveTo(Math.cos(a) * r * 0.36, -r * 0.44, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.2 - r * 0.32);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff9ec'; ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.17, r * 0.085, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c49863'; ctx.lineWidth = 1; ctx.stroke();
    // 暖橘腮红高光点
    ctx.fillStyle = 'rgba(255,148,118,0.34)';
    for (const sx of [-0.44, 0.44]) { ctx.beginPath(); ctx.ellipse(sx * r, r * 0.24, r * 0.16, r * 0.085, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  /** 肉包上方的袅袅热气：几缕向上飘散、逐渐变淡的蒸汽丝 */
  function bunSteam(ctx, r, time, alpha = 1) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const u = (time * 0.55 + i / 3) % 1, x0 = (i - 1) * r * 0.42, y0 = -r * 0.72 - u * r * 1.1;
      const fade = Math.sin(Math.PI * u) * alpha;
      const sg = ctx.createLinearGradient(0, y0, 0, y0 - r * 0.6);
      sg.addColorStop(0, `rgba(255,252,244,0)`); sg.addColorStop(0.5, `rgba(255,252,244,${0.62 * fade})`); sg.addColorStop(1, `rgba(255,252,244,0)`);
      ctx.strokeStyle = sg; ctx.lineWidth = r * 0.14;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + r * 0.26, y0 - r * 0.18, x0 - r * 0.26, y0 - r * 0.4, x0 + Math.sin(time * 2 + i) * r * 0.12, y0 - r * 0.6);
      ctx.stroke();
    }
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
    const [X] = W(R, e.x, 0), top = R.sy(y + 2.05), bot = R.sy(y), w = k * 0.42;
    // 投影光锥：从脚下升起的一束全息光
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const cone = ctx.createLinearGradient(X, bot, X, top);
    cone.addColorStop(0, `rgba(95,184,255,${0.30 * fade})`); cone.addColorStop(0.6, `rgba(95,184,255,${0.10 * fade})`); cone.addColorStop(1, 'rgba(95,184,255,0)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(X - w * 0.55, bot); ctx.lineTo(X - w * 1.05, top); ctx.lineTo(X + w * 1.05, top); ctx.lineTo(X + w * 0.55, bot); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.5 * fade * flick;
    R.drawCharAt(ctx, q, look, R.charOpts(q, m, { flat: HOLO }));
    const g = hash(e.id, Math.floor(t * 9)); // 偶尔错位一下：投影信号不稳
    if (g > 0.72) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 * fade; ctx.translate((g - 0.86) * k * 0.5, 0); R.drawCharAt(ctx, q, look, R.charOpts(q, m, { flat: '#9ffcff' })); }
    ctx.restore();
    // 扫描线：一条明亮的扫描带 + 细密静态线
    ctx.save(); ctx.globalAlpha = 0.18 * fade; ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 1;
    const off = (t * 26) % 6;
    for (let Y = top + off; Y < bot; Y += 6) { ctx.beginPath(); ctx.moveTo(X - w, Y); ctx.lineTo(X + w, Y); ctx.stroke(); }
    ctx.globalAlpha = 0.5 * fade; ctx.strokeStyle = '#bfeaff'; ctx.lineWidth = Math.max(1.4, k * 0.022);
    const sweepY = bot - ((t * 0.9) % 1) * (bot - top);
    ctx.beginPath(); ctx.moveTo(X - w, sweepY); ctx.lineTo(X + w, sweepY); ctx.stroke();
    // 扫描带上的亮点
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const px = X + (hash(e.id + i, Math.floor(t * 5)) - 0.5) * w * 2; ctx.fillStyle = `rgba(200,244,255,${0.8 * fade})`; ctx.fillRect(px - k * 0.03, sweepY - 1, k * 0.06, 2); }
    ctx.restore();
    // 轮廓角标：四个全息取景框角
    ctx.save(); ctx.globalAlpha = 0.7 * fade; ctx.strokeStyle = HOLO; ctx.lineWidth = Math.max(1.4, k * 0.022); ctx.lineCap = 'round';
    const cw = w * 1.1, ch = (bot - top) * 0.5, cl = k * 0.12;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const cx = X + sx * cw, cy = (top + bot) / 2 + sy * ch;
      ctx.beginPath(); ctx.moveTo(cx - sx * cl, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * cl); ctx.stroke();
    }
    ctx.restore();
  }
  /** 只有路先森看得到：脏数据球上的数据代码与错位色块 */
  function dirtyMark(R, ctx, e, t) {
    const [X, Y] = W(R, e.x, e.y), k = R.sc, glyph = ['0x', 'NaN', '#!', '∅', '0xDEAD', '??'];
    ctx.save(); ctx.font = font(R, Math.max(9, k * 0.085), 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 数据环：两道错位旋转的虚线环
    ctx.strokeStyle = DIRTY; ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.arc(X, Y, k * 0.15, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ff6bd6'; ctx.lineDashOffset = -t * 20;
    ctx.beginPath(); ctx.ellipse(X, Y, k * 0.24, k * 0.11, t * 1.4, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // 环绕的数据代码
    for (let i = 0; i < 3; i++) {
      const a = t * 3.2 + i * TAU / 3, r = k * 0.3, gx = X + Math.cos(a) * r, gy = Y + Math.sin(a) * r * 0.7;
      ctx.globalAlpha = 0.75; ctx.fillStyle = i % 2 ? '#ff6bd6' : DIRTY;
      ctx.fillText(glyph[Math.floor(hash(e.id + i, Math.floor(t * 6)) * glyph.length)], gx, gy);
    }
    // 错位色块：RGB 分离感的横向条
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const h1 = hash(e.id * 7 + i, Math.floor(t * 14)), h2 = hash(e.id * 13 + i, Math.floor(t * 14) + 3);
      ctx.globalAlpha = 0.5; ctx.fillStyle = i % 2 ? 'rgba(255,90,210,.8)' : 'rgba(157,255,122,.8)';
      ctx.fillRect(X + (h1 - 0.5) * k * 0.4, Y + (h2 - 0.5) * k * 0.28, k * (0.04 + h2 * 0.1), Math.max(2, k * 0.025));
    }
    // 向上飘的数据流字符
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.9 + i / 4) % 1, px = X + (hash(e.id + i * 3, 7) - 0.5) * k * 0.5, py = Y - u * k * 0.55;
      ctx.globalAlpha = 0.8 * Math.sin(Math.PI * u); ctx.fillStyle = i % 2 ? '#e8fff0' : DIRTY;
      ctx.fillText(i % 2 ? '1' : '0', px, py);
    }
    ctx.restore();
    tag(R, ctx, '脏数据 ' + (e.n || 0) + '/5', e.x, e.y + 0.42, DIRTY, 0.85);
  }
  /** 像素碎屑：脏数据弹起 / 消失时人人可见 */
  function glitchBurst(R, ctx, e, n, life, spread) {
    const u = 1 - clamp(e.t / life, 0, 1), k = R.sc;
    ctx.save(); ctx.globalAlpha = 1 - u;
    // 中心故障闪光
    const [CX, CY] = W(R, e.x, e.y);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const fl = ctx.createRadialGradient(CX, CY, 0, CX, CY, k * 0.5);
    fl.addColorStop(0, `rgba(255,255,255,${0.85 * (1 - u)})`); fl.addColorStop(0.45, `rgba(157,255,122,${0.4 * (1 - u)})`); fl.addColorStop(1, 'rgba(255,107,214,0)');
    ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(CX, CY, k * 0.5, 0, TAU); ctx.fill();
    // 横向故障条
    for (let i = 0; i < 4; i++) {
      const h1 = hash(e.id * 5 + i, Math.floor(e.age * 18)), yy = CY + (h1 - 0.5) * k * 0.5;
      ctx.fillStyle = i % 2 ? `rgba(255,107,214,${0.55 * (1 - u)})` : `rgba(157,255,122,${0.55 * (1 - u)})`;
      ctx.fillRect(CX + (hash(i, e.id) - 0.5) * k * 0.7, yy, k * (0.15 + h1 * 0.4), Math.max(2, k * 0.03));
    }
    ctx.restore();
    for (let i = 0; i < n; i++) {
      const a = hash(e.id, i) * TAU, d = (0.15 + hash(i, e.id) * 0.85) * spread * (0.3 + u), [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.abs(Math.sin(a)) * d * 0.8 + u * 0.2);
      ctx.fillStyle = i % 3 === 0 ? '#ff6bd6' : i % 3 === 1 ? DIRTY : '#e8fff0';
      const sz = k * (0.03 + hash(i * 3, e.id) * 0.05) * (1 - u * 0.5); ctx.fillRect(X - sz / 2, Y - sz / 2, sz, sz);
      // 像素拖影
      ctx.globalAlpha = (1 - u) * 0.45;
      ctx.fillRect(X - sz / 2 - (X - CX) * 0.12, Y - sz / 2 - (Y - CY) * 0.12, sz, sz);
      ctx.globalAlpha = 1 - u;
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
  // At the shuttle's court depth the capture sphere is a disc in the height/lane plane.
  function moonDepthSection(g,q,e,x,range,project){
    const dx=x-e.x, radiusSquared=range*range-dx*dx;
    if(radiusSquared<=0)return;
    const radius=Math.sqrt(radiusSquared), floor=YY.C.SHUTTLE_R;
    const start=Math.asin(clamp((floor-e.y)/radius,-1,1)),span=Math.PI-2*start;
    g.beginPath();
    for(let i=0;i<=48;i++){
      const angle=start+span*i/48;
      const p=project(x,e.y+radius*Math.sin(angle),(e.z||0)+radius*Math.cos(angle));
      if(i)g.lineTo(p.x-q.x,p.y-q.y);else g.moveTo(p.x-q.x,p.y-q.y);
    }
    // Closing the arc along the floor also marks the lowest legal cork height.
    g.closePath();g.fillStyle='#ffe2a524';g.fill();
    g.strokeStyle='#ffe6a9';g.lineWidth=1.6;g.stroke();
  }
  function moonWireframe(g,q,e,range,project,stroke,side){
    const edge=YY.C.SHUTTLE_R;
    g.beginPath();
    for(const [a,b] of [[0,1],[0,2],[1,2]]){
      let drawing=false;
      for(let i=0;i<=32;i++){
        const angle=i*TAU/32,point=[e.x,e.y,e.z||0];
        point[a]+=Math.cos(angle)*range;point[b]+=Math.sin(angle)*range;
        if(point[0]*side<edge||point[1]<edge){drawing=false;continue;}
        const v=project(...point);
        if(drawing)g.lineTo(v.x-q.x,v.y-q.y);else g.moveTo(v.x-q.x,v.y-q.y);
        drawing=true;
      }
    }
    g.lineWidth=1.2;g.strokeStyle=stroke;g.stroke();
  }
  function moonShowsIncoming(m,owner,viewer){
    if(!YY.moonCanCatch(m,owner)||m.shuttle.hide||m.shuttle.veil>0||m.pred?.hidden)return false;
    const vision=YY.clubVisibility(m,viewer);
    return !vision.hidden&&!vision.ghost&&!m.ents.some(e=>e.k==='fake'||e.k==='dirty');
  }
  function moonArt(g,q,e,time,orbit,{m,ghost=false,project,spatial=false,viewer=null}={}){
    const range=YY.moonCaptureRadius(m,m?.players?.[e.o],e), k=q.k,r=k*.34;
    const heat=orbit?YY.moonCharge(orbit):0,color=heat>.85?'#ffd787':'#fff0b8';
    g.save();g.translate(q.x,q.y);
    const glow=orbit?r*3.2:k*range;
    // The uncaptured field ends at the same net/floor planes as the swept test.
    g.save();
    if(!orbit&&!spatial&&project){
      const side=m.players[e.o].side,edge=YY.C.SHUTTLE_R;
      const net=project(side*edge,edge,0),facing=Math.sign(project(e.x+side,e.y,0).x-q.x);
      const left=facing>0?net.x-q.x:-glow-2, right=facing>0?glow+2:net.x-q.x;
      g.beginPath();g.rect(left,-glow-2,Math.max(0,right-left),Math.max(0,net.y-q.y+glow+2));g.clip();
    }
    const waiting=!orbit&&!e.used&&e.t>0;
    const incoming=waiting&&moonShowsIncoming(m,e.o,viewer);
    if(orbit||!spatial&&incoming){
      const halo=g.createRadialGradient(0,0,r*.22,0,0,glow);
      halo.addColorStop(0,'#fff4a881');halo.addColorStop(.49,'#c6b5ff48');halo.addColorStop(1,'#b49ffc00');
      oval(g,0,0,glow,glow,halo);
    }
    if(waiting){
      const stroke=ghost?'#f6ddaa9c':'#f0d5ff85';
      g.setLineDash(incoming?[]:[3,5]);g.lineDashOffset=-time*12;
      if(!spatial)oval(g,0,0,glow,glow,'#d9c9ff09',incoming?'#ffe6a9':stroke,incoming?1.6:1.2);
      else if(incoming)moonDepthSection(g,q,e,m.shuttle.x,range,project);
      else moonWireframe(g,q,e,range,project,stroke,m.players[e.o].side);
      g.setLineDash([]);
      // 捕球引力环：向月心收拢的三道弧，暗示"会被吸进来"
      if(incoming&&!ghost&&!spatial){
        g.lineCap='round';
        for(let i=0;i<3;i++){
          const u=(time*.42+i/3)%1,rr=k*range*(1-u*.78),a0=time*.6+i*TAU/3;
          g.strokeStyle=`rgba(255,236,180,${.42*Math.sin(Math.PI*u)})`;g.lineWidth=Math.max(1.2,k*.024);
          g.beginPath();g.arc(0,0,rr,a0,a0+1.9);g.stroke();
        }
      }
    }
    g.restore();
    // 月晕外辉
    const auraRadius=orbit?r*2.1:r*1.45;
    const aura=g.createRadialGradient(0,0,r*.8,0,0,auraRadius);
    aura.addColorStop(0,`rgba(255,244,190,${.30+heat*.25})`);aura.addColorStop(.5,'rgba(200,180,255,0.12)');aura.addColorStop(1,'rgba(180,159,252,0)');
    g.fillStyle=aura;g.beginPath();g.arc(0,0,auraRadius,0,TAU);g.fill();
    const light=g.createRadialGradient(-r*.35,-r*.34,r*.02,0,0,r);
    light.addColorStop(0,'#fffef5');light.addColorStop(.62,'#ffe39a');light.addColorStop(1,'#b88c5d');
    oval(g,0,0,r,r,light,'#fff3ca',1.2);
    g.save();g.beginPath();g.arc(0,0,r-.4,0,TAU);g.clip();
    // 月海：几处柔边暗斑
    oval(g,-r*.32,r*.25,r*.20,r*.14,'#ac875964');
    oval(g,-r*.25,-r*.31,r*.17,r*.12,'#ac87594b');
    oval(g,r*.30,r*.36,r*.15,r*.10,'#ac875948');
    oval(g,r*.08,-r*.05,r*.11,r*.08,'#ac875938');
    // 晨昏线：右下的大片暗面
    oval(g,r*.54,-r*.28,r*.91,r*.83,'#463e6bd8');
    // 边缘反光：让月面有球体感
    const rim=g.createRadialGradient(-r*.4,-r*.42,0,0,0,r);
    rim.addColorStop(0,'rgba(255,255,255,0.55)');rim.addColorStop(.45,'rgba(255,255,255,0)');
    g.fillStyle=rim;g.fillRect(-r,-r,r*2,r*2);
    g.restore();
    if(orbit&&project){
      const arc=(start,span,n)=>{
        g.beginPath();
        for(let i=0;i<=n;i++){
          const {x,y,z}=YY.moonOrbitPoint(orbit,start+span*i/n),p=project(x,y,z);
          if(i)g.lineTo(p.x-q.x,p.y-q.y);else g.moveTo(p.x-q.x,p.y-q.y);
        }
        g.stroke();
      };
      // 轨道全环 + 轨道星尘
      g.strokeStyle='#dfcbff88';g.lineWidth=1.35;arc(0,TAU,32);
      g.fillStyle='#fff6dc';
      for(let i=0;i<10;i++){const a=time*.9+i*TAU/10,{x,y,z}=YY.moonOrbitPoint(orbit,a),p=project(x,y,z);
        g.globalAlpha=.5+.4*Math.sin(time*4+i);g.beginPath();g.arc(p.x-q.x,p.y-q.y,Math.max(1,k*.022),0,TAU);g.fill();}
      g.globalAlpha=1;
      g.lineCap='round';g.strokeStyle=color;g.lineWidth=Math.max(2,k*.053);
      const span=Math.sign(orbit.w)*(.65+1.35*heat);
      arc(orbit.a-span,span,16);
      g.strokeStyle='#fffaf4';g.lineWidth=Math.max(1,k*.023);arc(orbit.a-span*.48,span*.48,10);
      // 蓄满时的金色辉光
      if(heat>.5){g.save();g.globalCompositeOperation='lighter';g.strokeStyle=`rgba(255,215,135,${(heat-.5)*.9})`;g.lineWidth=Math.max(4,k*.12);arc(orbit.a-span,span,16);g.restore();}
      g.strokeStyle=color;g.lineWidth=2;
      g.beginPath();g.arc(0,0,r+4,-Math.PI/2,-Math.PI/2+TAU*unit(orbit.t/YY.moonRules.hold));g.stroke();
    }
    // 环绕的星芒
    for(let i=0;i<6;i++){
      const a=time*1.4+i*TAU/6,rr=r*(1.42+i%2*.4),tw=.55+.45*Math.sin(time*5+i*2.1);
      g.fillStyle=i%2?`rgba(232,216,255,${tw})`:`rgba(255,240,184,${tw})`;
      star(g,rr*Math.cos(a),rr*Math.sin(a)*.74,Math.max(1.5,k*(.038+i%2*.016)),4,.34);g.fill();
    }
    g.restore();
    if(orbit)return orbit.escape?'自动等角度':'再按沿切线 · '+Math.max(0,orbit.t).toFixed(1)+'秒';
    if(!incoming)return '等待来球';
    const depth=(m.shuttle.x-e.x)*m.players[e.o].side;
    if(spatial&&Math.abs(depth)>range)return depth>0?'球更靠底线':'球更靠球网';
    return '球头入金圈即抓';
  }
  function moonBurst(g,q,e,angle){
    const u=unit(e.age/(e.stage==='catch'?.48:.52)),k=q.k,r=k*(.22+u*1.12),catch_=e.stage==='catch';
    g.save();g.translate(q.x,q.y);g.rotate(angle);g.globalAlpha*=1-u;g.lineCap='round';
    // 中心闪光
    g.save();g.globalCompositeOperation='lighter';
    const fl=g.createRadialGradient(0,0,0,0,0,r*(.9+u*.5));
    fl.addColorStop(0,`rgba(255,255,255,${.9*(1-u)})`);fl.addColorStop(.45,`rgba(255,232,170,${.42*(1-u)})`);fl.addColorStop(1,'rgba(200,180,255,0)');
    g.fillStyle=fl;g.beginPath();g.arc(0,0,r*(.9+u*.5),0,TAU);g.fill();
    g.restore();
    // 冲击环：抓住时是正圆，弹出时被压扁成切线方向的椭圆
    oval(g,0,0,r,r*(catch_?1:.54),null,'#fff0aa',Math.max(1.5,k*.045));
    oval(g,0,0,r*.66,r*(catch_?.66:.36),null,'#e9c8ff',Math.max(1,k*.028));
    // 放射星芒
    for(let i=0;i<8;i++){
      const a=i*TAU/8,dx=Math.cos(a),dy=Math.sin(a),rr=r*(1.15+u*.5);
      g.strokeStyle=i%2?'rgba(255,218,139,0.8)':'rgba(233,200,255,0.8)';g.lineWidth=Math.max(1.2,k*.03*(1-u));
      g.beginPath();g.moveTo(dx*r*.8,dy*r*(catch_?.8:.45));g.lineTo(dx*rr,dy*rr*(catch_?1:.55));g.stroke();
      g.fillStyle=i%2?'#ffda8b':'#e9c8ff';star(g,r*dx,r*dy*(catch_?1:.54),k*(.03+(1-u)*.06),4,.3);g.fill();
    }
    // 弹出时沿切线喷出的星流
    if(!catch_)for(let i=0;i<6;i++){
      const d=r*(.6+i*.22),sp=Math.sin(i*1.7)*k*.14*(1-u);
      g.fillStyle=`rgba(255,246,220,${.8*(1-u)})`;star(g,d,sp,k*(.05-.005*i),4,.3);g.fill();
    }
    g.restore();
  }
  function gateArt(g,q,e,time){
    const k=q.k,r=k*YY.starGate.radius*(.92+.18*impulse(since(e,'pulse'),.38)),spin=e.pair?-1:1;
    g.save();g.translate(q.x,q.y);g.rotate(e.pair?.28:-.28);
    // 外层吸积盘辉光
    const disk=g.createRadialGradient(0,0,r*.7,0,0,r*1.9);
    disk.addColorStop(0,'rgba(152,118,236,0.34)');disk.addColorStop(.5,'rgba(108,66,179,0.14)');disk.addColorStop(1,'rgba(108,66,179,0)');
    g.fillStyle=disk;g.beginPath();g.ellipse(0,0,r*1.9,r*1.5,0,0,TAU);g.fill();
    const fill=g.createRadialGradient(0,0,r*.06,0,0,r*1.16);
    fill.addColorStop(0,'#fff6dfc4');fill.addColorStop(.34,'#9876ecd6');fill.addColorStop(.73,'#59379bb5');fill.addColorStop(1,'#6c42b300');
    oval(g,0,0,r*.92,r*1.17,fill);
    // 门心深空：中心的暗核 + 旋臂星云
    g.save();g.beginPath();g.ellipse(0,0,r*.72,r,null,0,TAU);g.clip();
    const deep=g.createRadialGradient(0,0,0,0,0,r*.72);
    deep.addColorStop(0,'rgba(22,10,48,0.86)');deep.addColorStop(.6,'rgba(60,34,120,0.42)');deep.addColorStop(1,'rgba(120,90,200,0)');
    g.fillStyle=deep;g.beginPath();g.ellipse(0,0,r*.72,r,0,0,TAU);g.fill();
    // 旋臂：向门心卷入的星尘
    g.lineCap='round';
    for(let i=0;i<4;i++){
      const a0=time*1.5*spin+i*TAU/4;
      g.strokeStyle=i%2?`rgba(255,226,172,${.5})`:`rgba(214,196,255,${.5})`;g.lineWidth=Math.max(1.2,k*.03);
      g.beginPath();
      for(let j=0;j<=10;j++){const u=j/10,a=a0+u*1.5,rr=r*(.72-.5*u);
        const px=Math.cos(a)*rr,py=Math.sin(a)*rr*1.32;j?g.lineTo(px,py):g.moveTo(px,py);}
      g.stroke();
    }
    // 门心里的星点
    for(let i=0;i<7;i++){
      const a=time*.5*spin+i*2.4,rr=r*(.14+.4*((i*37)%10)/10),tw=.4+.6*Math.abs(Math.sin(time*3+i*1.3));
      g.fillStyle=`rgba(255,248,224,${tw})`;g.beginPath();g.arc(Math.cos(a)*rr,Math.sin(a)*rr*1.3,Math.max(.8,k*.016),0,TAU);g.fill();
    }
    g.restore();
    oval(g,0,0,r*.72,r,null,'#d0a8ff',Math.max(2,k*.044));
    oval(g,0,0,r*.61,r*.87,null,'#f3d8ff8e',1);
    // 外环刻度：沿门框流动的光点
    for(let i=0;i<3;i++){
      const a=time*2.2*spin+i*TAU/3;
      g.beginPath();g.ellipse(0,0,r*.55,r*.77,0,a,a+1.47);g.strokeStyle=i===1?'#ffe2ac':'#e6d6ff';g.lineWidth=Math.max(1.5,k*.033);g.stroke();
      g.fillStyle='#fff6df';star(g,r*.72*Math.cos(-a),r*Math.sin(-a),Math.max(2,k*.06),4,.35);g.fill();
    }
    for(let i=0;i<8;i++){const a=-time*1.1*spin+i*TAU/8;
      g.fillStyle=`rgba(255,246,223,${.35+.35*Math.sin(time*4+i)})`;g.beginPath();g.arc(r*.94*Math.cos(a),r*1.18*Math.sin(a),Math.max(.9,k*.016),0,TAU);g.fill();}
    g.restore();
  }
  function positionGhost(g,pv,p,m,project,time,spatial,top=0,viewer=null){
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
      if(id==='yueliang')moonArt(g,at,e,time,null,{m,ghost:true,project,spatial,viewer});
      else if(id==='xingmen')gateArt(g,at,{...e,pair:(m.ents||[]).some(q=>q.k==='gate'&&q.o===p.idx)?1:0},time);
      else if(id==='fanshe'){
        if(m.identities?.[p.idx]?.prism==='on'&&m.looks?.[p.idx]?.name==='小红'&&YY.PrismArt)
          YY.PrismArt.reflector(g,at.x,at.y,k,k*.46,e,time,0,null,0,0);
        else FX.prism(g,at.x,at.y,k,k*.46,e,time,0,null,0,0);
      }
      else if(m.identities?.[p.idx]?.forge==='on'&&m.looks?.[p.idx]?.name==='丁丁'&&(id==='youyou'||id==='shensuo'))
        YY.ForgeArt.preview(g,id,at,project(p.x,p.y+1.35,p.z||0),time);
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
      // 墨线：起笔重、收笔轻（笔锋宽度随 t 变化）+ 飞白
      const segs=16;
      for(let i=0;i<segs;i++){
        const a=point(end*i/segs),b=point(end*(i+1)/segs),w=i/segs;
        const lw=Math.max(2,k*.083*(1.15-.55*w));
        g.strokeStyle=color;g.lineWidth=lw;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
      }
      // 亮芯高光
      g.strokeStyle='#fff2ce';g.lineWidth=Math.max(1,k*.022);g.beginPath();
      for(let i=0;i<=segs;i++){const q=point(end*i/segs);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}
      g.stroke();
      // 飞白：沿笔迹的断续细线
      g.strokeStyle=color;g.globalAlpha*=.5;g.lineWidth=Math.max(1,k*.03);
      g.setLineDash([k*.12,k*.09]);g.beginPath();
      for(let i=0;i<=segs;i++){const q=point(end*i/segs);i?g.lineTo(q.x+3,q.y-2):g.moveTo(q.x+3,q.y-2);}
      g.stroke();g.setLineDash([]);g.globalAlpha/=.5;
      // 起笔墨点
      g.fillStyle=color;g.beginPath();g.arc(p.x,p.y,Math.max(2,k*.06),0,TAU);g.fill();
      // 溅墨
      for(let i=0;i<9;i++){
        const a=TAU*i/9+.25,d=k*(.12+.57*end),r=k*(.047-(i%3)*.012);
        oval(g,p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,r,r*.6,color);
      }
      if(e.sid==='nuoxiang'){
        // 挪像：三重残影（越靠后越实）+ 地面墨渍
        for(const t of [.22,.62,1]){const q=point(t*end);g.save();g.globalAlpha*=.28+t*.45;sketchFigure(g,e.action,q.x,q.y,k*.95,color);g.restore();}
        const fq=point(end);
        g.save();g.globalAlpha*=.35;g.fillStyle=color;g.beginPath();g.ellipse(fq.x,fq.y+k*.04,k*.2,k*.05,0,0,TAU);g.fill();g.restore();
      }else if(e.sid==='jiebi'){
        // 借笔：两页翻开，纸面带横线与页边阴影
        const open=e.restore?1-end:end;
        g.translate(p.x,p.y-k*.8);
        for(const side of [-1,1]){
          g.save();g.scale(side,1);g.rotate(.16+.27*open);
          const offset=k*.54*open,width=k*(.47-.23*open);
          g.fillStyle='rgba(0,0,0,0.25)';g.beginPath();g.moveTo(offset+k*.03,-k*.6);g.quadraticCurveTo(offset+width*.52+k*.03,-k*.73,offset+width+k*.03,-k*.52);
          g.lineTo(offset+width+k*.03,k*.45);g.quadraticCurveTo(offset+width*.4+k*.03,k*.31,offset+k*.03,k*.48);g.closePath();g.fill();
          const pg=g.createLinearGradient(offset,-k*.6,offset+width,k*.5);
          pg.addColorStop(0,'#fffaf0');pg.addColorStop(1,'#f2e2c0');
          g.fillStyle=pg;g.strokeStyle='#806694';g.lineWidth=Math.max(1,k*.025);
          g.beginPath();g.moveTo(offset,-k*.62);g.quadraticCurveTo(offset+width*.52,-k*.75,offset+width,-k*.54);
          g.lineTo(offset+width,k*.43);g.quadraticCurveTo(offset+width*.4,k*.29,offset,k*.46);
          g.closePath();g.fill();g.stroke();
          g.strokeStyle='#b9a6d6';g.lineWidth=Math.max(.8,k*.014);
          for(let i=0;i<3;i++){g.beginPath();g.moveTo(offset+width*.15,k*(-.27+.16*i));g.lineTo(offset+width*.81,k*(-.23+.16*i));g.stroke();}
          g.restore();
        }
      }else if(e.sid==='gaifeng'){
        // 改锋：划掉原球路（红弧 + 叉），再画上新球路
        g.translate(p.x,p.y);g.scale(k,k);g.lineWidth=.05;g.strokeStyle='#e68188';
        g.beginPath();g.arc(0,-.1,.56,-2.65,-.4);g.stroke();
        g.beginPath();g.moveTo(-.43,-.73);g.lineTo(-.16,-.45);g.moveTo(-.16,-.73);g.lineTo(-.43,-.45);g.stroke();
        const start=-2,endAngle=start+end*2.1,tilt=e.after==='smash'?.85:e.after==='clear'?-.95:.23;
        g.rotate(tilt);
        // 新球路：宽墨带 + 亮芯 + 笔锋
        g.strokeStyle=color;g.lineWidth=.095;g.beginPath();g.arc(0,0,.75,start,endAngle);g.stroke();
        g.strokeStyle='#f3fff5';g.lineWidth=.026;g.beginPath();g.arc(0,0,.75,start,endAngle);g.stroke();
        g.strokeStyle=color;g.globalAlpha*=.45;g.lineWidth=.03;g.setLineDash([.09,.07]);g.beginPath();g.arc(0,0,.82,start,endAngle);g.stroke();g.setLineDash([]);g.globalAlpha/=.45;
        g.translate(.75*Math.cos(endAngle),.75*Math.sin(endAngle));g.rotate(endAngle+Math.PI/2);
        g.fillStyle='#f3fff5';g.strokeStyle=color;g.lineWidth=.02;
        g.beginPath();g.moveTo(.18,0);g.lineTo(-.09,-.11);g.lineTo(-.09,.11);g.closePath();g.fill();g.stroke();
      }
    }
    g.restore();
  }
  function sketchLabels(g,m,project){
    for(const e of m.ents||[]){
      if(e.k!=='sketchFlash')continue;
      const flash=e.k==='sketchFlash',p=project(e.x,flash?e.y:.06,e.z||0),color=inkColors[e.sid];
      const label=e.sid==='gaifeng'?(YY.sketchNames[e.before]||'原路')+' → '+(YY.sketchNames[e.after]||'新路'):e.sid==='nuoxiang'?(e.dragged?'挪像移位':'挪回原位'):e.restore?'恢复原形':'借笔 · '+(e.identity?YY.charName(e.identity):'对手');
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
  // ====================================================================
  // 水系（沧澜）：清透青蓝 + 浪沫白 + 焦散高光
  // 统一语言：立体水珠（渐变球体 + 高光）、水冠、拖尾飞沫、焦散网。
  // ====================================================================
  const WATER_RGB=['92,200,255','47,224,255','216,248,255'];
  /** 立体水珠：径向渐变球体 + 顶部高光 */
  function waterBead(g,x,y,r,alpha=1,tint=0){
    const grad=g.createRadialGradient(x-r*.35,y-r*.42,r*.08,x,y,r);
    grad.addColorStop(0,`rgba(255,255,255,${alpha})`);
    grad.addColorStop(.38,`rgba(${WATER_RGB[tint]},${alpha})`);
    grad.addColorStop(1,`rgba(22,104,186,${alpha*.88})`);
    g.fillStyle=grad;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
    g.fillStyle=`rgba(255,255,255,${alpha*.9})`;
    g.beginPath();g.ellipse(x-r*.34,y-r*.36,r*.20,r*.13,-.6,0,TAU);g.fill();
  }
  /** 水滴形（尖顶圆底），带内部折射亮弧 */
  function waterDrop(g,x,y,r,alpha=1){
    const grad=g.createLinearGradient(x,y-r*1.85,x,y+r*1.1);
    grad.addColorStop(0,`rgba(232,252,255,${alpha})`);
    grad.addColorStop(.45,`rgba(92,200,255,${alpha})`);
    grad.addColorStop(1,`rgba(22,104,186,${alpha})`);
    g.fillStyle=grad;g.beginPath();
    g.moveTo(x,y-r*1.85);
    g.bezierCurveTo(x+r*.22,y-r*1.12,x+r*1.04,y-r*.34,x+r*.98,y+r*.14);
    g.arc(x,y+r*.14,r*.98,0,Math.PI);
    g.bezierCurveTo(x-r*1.04,y-r*.34,x-r*.22,y-r*1.12,x,y-r*1.85);
    g.fill();
    g.fillStyle=`rgba(255,255,255,${alpha*.92})`;
    g.beginPath();g.ellipse(x-r*.34,y-r*.02,r*.19,r*.33,-.42,0,TAU);g.fill();
    g.strokeStyle=`rgba(255,255,255,${alpha*.5})`;g.lineWidth=Math.max(.6,r*.09);
    g.beginPath();g.arc(x,y+r*.16,r*.64,.42,1.22);g.stroke();
  }
  /** 抛物飞沫：从 p0 沿 (vx,vy) 飞出，带一段渐隐拖尾；floorY 以下不再下落 */
  function waterSpray(g,x0,y0,vx,vy,grav,tt,size,rgb,alpha,floorY){
    const at=t=>{const px=x0+vx*t,py=y0-vy*t+grav*t*t;return [px,floorY==null?py:Math.min(py,floorY)];};
    g.strokeStyle=`rgba(${rgb},${alpha*.55})`;g.lineWidth=size*1.1;g.lineCap='round';
    g.beginPath();
    for(let s=0;s<=3;s++){const [px,py]=at(Math.max(0,tt-s*.035));s?g.lineTo(px,py):g.moveTo(px,py);}
    g.stroke();
    const [hx,hy]=at(tt);
    g.fillStyle=`rgba(${rgb},${alpha})`;g.beginPath();g.arc(hx,hy,size,0,TAU);g.fill();
    g.fillStyle=`rgba(255,255,255,${alpha*.85})`;g.beginPath();g.arc(hx-size*.3,hy-size*.3,size*.36,0,TAU);g.fill();
  }
  /** 侧视水冠：一排向上、向外张开的水柱，尖端带浪沫 */
  function waterCrown(g,x,y,k,spread,rise,fade,count){
    if(fade<=0)return;
    for(let i=0;i<count;i++){
      const u=(i+.5)/count*2-1,lean=u*spread;
      const h=rise*(.55+.45*Math.cos(u*1.35))*(.8+.4*hash(i,7));
      const bx=x+lean*.35,tx=x+lean,ty=y-h;
      const grad=g.createLinearGradient(0,y,0,ty);
      grad.addColorStop(0,`rgba(47,170,235,${.55*fade})`);grad.addColorStop(1,`rgba(232,252,255,${.95*fade})`);
      g.fillStyle=grad;g.beginPath();
      g.moveTo(bx-k*.045,y);g.quadraticCurveTo(bx+lean*.3,y-h*.55,tx,ty);
      g.quadraticCurveTo(bx+lean*.45+k*.03,y-h*.45,bx+k*.045,y);g.closePath();g.fill();
      g.fillStyle=`rgba(255,255,255,${fade})`;g.beginPath();g.arc(tx,ty,k*.032,0,TAU);g.fill();
    }
  }
  // —— 以下三件装置 2D / 3D 共用：project(x,y,z) → {x,y,k} ——
  /** 滴水回澜的水滴：立体水滴 + 地面水渍涟漪 + 周期滴落 */
  function dropArt(g,e,project,time,fine){
    const z=e.z||0,bob=Math.sin(time*2.6+e.id)*.04,q=project(e.x,.30+bob,z),f=project(e.x,0,z),r=q.k*.088;
    const ring=(rad,stroke,lw)=>{g.strokeStyle=stroke;g.lineWidth=lw;g.beginPath();g.ellipse(f.x,f.y,rad*q.k,rad*q.k*.28,0,0,TAU);g.stroke();};
    g.fillStyle='rgba(92,200,255,0.22)';g.beginPath();g.ellipse(f.x,f.y,.17*q.k,.17*q.k*.28,0,0,TAU);g.fill();
    ring(.17,'rgba(170,235,255,0.5)',1.2);
    const ru=(time*.8+e.id*.37)%1;ring(.17+ru*.44,`rgba(205,246,255,${.62*(1-ru)})`,1.6);
    g.fillStyle='rgba(0,0,0,0.24)';g.beginPath();g.ellipse(f.x,f.y,r*.95,r*.3,0,0,TAU);g.fill();
    const halo=g.createRadialGradient(q.x,q.y,0,q.x,q.y,r*2.7);
    halo.addColorStop(0,'rgba(130,225,255,0.48)');halo.addColorStop(1,'rgba(92,200,255,0)');
    g.fillStyle=halo;g.beginPath();g.arc(q.x,q.y,r*2.7,0,TAU);g.fill();
    const wob=1+.055*Math.sin(time*5+e.id);
    g.save();g.translate(q.x,q.y);g.scale(wob,2-wob);waterDrop(g,0,0,r,1);g.restore();
    const du=(time*1.05+e.id*.53)%1;
    if(du<.55){g.fillStyle=`rgba(222,250,255,${.85*(1-du/.55)})`;g.beginPath();g.ellipse(q.x,q.y+r*1.05+du*2*q.k*.2,Math.max(1,r*.22),Math.max(1.4,r*.34),0,0,TAU);g.fill();}
  }
  /** 水花 / 积水托球：水雾 + 扩散水环 + 水冠 + 抛物飞沫（带拖尾） */
  function splashArt(g,e,project,time,fine,pool){
    const life=pool?.8:.6,u=1-clamp(e.t/life,0,1),z=e.z||0;
    const q=project(e.x,pool?.02:(e.y||0),z),f=project(e.x,0,z),k=q.k;
    g.save();g.globalAlpha*=1-u*u;
    const mist=g.createRadialGradient(q.x,q.y,0,q.x,q.y,k*.8);
    mist.addColorStop(0,`rgba(214,248,255,${.55*(1-u)})`);mist.addColorStop(.5,`rgba(120,220,255,${.2*(1-u)})`);mist.addColorStop(1,'rgba(92,200,255,0)');
    g.fillStyle=mist;g.beginPath();g.ellipse(q.x,q.y,k*.8,k*.34,0,0,TAU);g.fill();
    for(let i=0;i<(fine?4:2);i++){
      const uu=clamp(u*1.5-i*.17,0,1);if(uu<=0)continue;
      const rad=(pool?.16:.12)+uu*(pool?1.05:.62);
      g.strokeStyle=`rgba(222,250,255,${(1-uu)*.95})`;g.lineWidth=2.8-i*.5;
      g.beginPath();g.ellipse(f.x,f.y,rad*k,rad*k*.3,0,0,TAU);g.stroke();
    }
    const rise=Math.sin(Math.PI*clamp(u*1.7,0,1));
    waterCrown(g,q.x,q.y,k,k*(pool?.34+u*.5:.24+u*.42),k*(pool?.62:.5)*rise,clamp(1-(u-.3)/.5,0,1),fine?(pool?9:7):4);
    const n=fine?(pool?9:13):5;
    for(let i=0;i<n;i++){
      const a=pool?(i-(n-1)/2)/((n-1)/2):i/n*TAU+e.id*.7,sp=.6+.5*hash(i,e.id);
      const vx=pool?a*k*.55*sp:Math.cos(a)*k*.66*sp,vy=pool?k*(.85+.35*(1-Math.abs(a)))*sp:Math.abs(Math.sin(a))*k*.8*sp+k*.12;
      waterSpray(g,q.x+(pool?a*k*.1:0),q.y-k*.06,vx,vy,k*1.5,u*.98,Math.max(1.5,k*.038*(1-u*.4)),i%2?'232,252,255':'140,226,255',(1-u)*.95,f.y);
    }
    g.restore();
  }
  /** 回潮：沿原球路倒流的水带 + 回卷水珠 + 起止水纹；shuttle 存在时画出裹球的水纹 */
  function rewindArt(g,e,project,time,fine,shuttle){
    const pts=e.pts,n=pts.length;if(n<2)return;
    const z=shuttle?.z||0,fade=clamp(e.t/.5,0,1);
    const at=(u)=>{const pos=clamp(u,0,1)*(n-1),j=Math.min(Math.floor(pos),n-2),a=pts[j],b=pts[j+1];return project(lerp(a[0],b[0],pos-j),lerp(a[1],b[1],pos-j),z);};
    const first=at(0),last=at(1),k=first.k||38;
    const path=()=>{g.beginPath();for(let i=0;i<n;i++){const q=project(pts[i][0],pts[i][1],z);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}};
    g.save();
    const band=g.createLinearGradient(first.x,first.y,last.x,last.y);
    band.addColorStop(0,`rgba(47,224,255,${.30*fade})`);band.addColorStop(1,`rgba(47,224,255,${.06*fade})`);
    g.strokeStyle=band;g.lineWidth=Math.max(4,k*.11);g.lineCap='round';g.lineJoin='round';path();g.stroke();
    g.strokeStyle=`rgba(190,250,255,${.85*fade})`;g.lineWidth=Math.max(2,k*.032);g.setLineDash([k*.09,k*.14]);g.lineDashOffset=time*k*.9;path();g.stroke();g.setLineDash([]);
    const count=fine?6:3;
    for(let i=0;i<count;i++){
      const u=1-(e.age*.94+i/count)%1,a=at(u),b=at(Math.min(1,u+.07));
      g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x));g.globalAlpha*=Math.sin(Math.PI*u)*fade;
      const tail=g.createLinearGradient(0,0,k*.3,0);
      tail.addColorStop(0,'rgba(190,255,242,.9)');tail.addColorStop(1,'rgba(190,255,242,0)');
      g.fillStyle=tail;g.beginPath();g.moveTo(0,-k*.045);g.lineTo(k*.3,0);g.lineTo(0,k*.045);g.closePath();g.fill();
      waterBead(g,0,0,Math.max(2,k*.058),1,1);
      g.restore();
    }
    for(let i=0;i<2;i++){const qq=(time*1.4+i/2)%1;g.globalAlpha=(1-qq)*fade;g.strokeStyle='rgba(190,250,255,.85)';g.lineWidth=1.8;g.beginPath();g.ellipse(first.x,first.y,k*(.1+qq*.26),k*(.06+qq*.15),0,0,TAU);g.stroke();}
    g.globalAlpha=fade;g.fillStyle='rgba(47,224,255,0.35)';g.beginPath();g.ellipse(last.x,last.y,k*.14,k*.08,0,0,TAU);g.fill();
    g.strokeStyle=`rgba(190,250,255,${.9*fade})`;g.lineWidth=2;g.beginPath();g.ellipse(last.x,last.y,k*.14,k*.08,0,0,TAU);g.stroke();
    g.restore();
    if(shuttle&&shuttle.live&&shuttle.ctl?.k==='rewind'){
      const c=project(shuttle.x,shuttle.y,shuttle.z||0),ck=c.k||k;
      g.save();g.globalAlpha=.9*fade;g.lineCap='round';
      for(let i=0;i<3;i++){const a0=-time*5+i*TAU/3;g.strokeStyle=i%2?'rgba(190,255,242,.95)':'rgba(47,224,255,.9)';g.lineWidth=Math.max(1.6,ck*.028);g.beginPath();g.arc(c.x,c.y,ck*(.24+.03*i),a0,a0+1.5);g.stroke();}
      g.restore();
      return c;
    }
    return null;
  }

  // A forward-breaking crest in normalized wave width/height. The hollow
  // curl exposes the court behind it; foam is carried forward then falls.
  function breakingWave(g,age,fine){
    const roll=Math.sin(age*8.2),crest=-.96+.035*roll,lip=.33+.09*roll;
    const sea=g.createLinearGradient(0,-1,-.25,.05);
    sea.addColorStop(0,'#e2fff8');sea.addColorStop(.16,'rgba(96,236,222,.93)');
    sea.addColorStop(.5,'rgba(24,164,196,.86)');sea.addColorStop(1,'rgba(18,88,160,.56)');
    g.lineJoin='round';g.lineCap='round';
    // 浪体背光层：让浪有厚度
    g.fillStyle='rgba(10,60,120,.30)';g.beginPath();
    g.moveTo(-1.30,.005);g.bezierCurveTo(-.66,-.03,-.58,-.74,-.02,crest+.04);
    g.bezierCurveTo(.36,crest-.06,.72,crest+.16,.56,crest+.38);
    g.bezierCurveTo(.44,crest+.46,.30,crest+.42,.24,crest+.34);
    g.bezierCurveTo(-.06,crest+.36,.02,-.14,.92,-.015);g.closePath();g.fill();
    g.fillStyle=sea;g.beginPath();
    g.moveTo(-1.36,.005);g.bezierCurveTo(-.69,-.06,-.55,-.79,.04,crest);
    g.bezierCurveTo(.40,crest-.13,.78,crest+.12,.60,crest+.35);
    g.bezierCurveTo(.49,crest+.44,lip+.05,crest+.43,lip,crest+.39);
    g.bezierCurveTo(.63,crest+.36,.49,crest+.15,.30,crest+.20);
    g.bezierCurveTo(-.02,crest+.30,.09,-.17,.95,-.015);g.closePath();g.fill();
    // 浪体内部透光：浪峰下方的亮芯
    const inner=g.createRadialGradient(-.12,crest+.42,0,-.12,crest+.42,.62);
    inner.addColorStop(0,'rgba(190,255,246,.42)');inner.addColorStop(1,'rgba(120,230,240,0)');
    g.save();g.clip();g.fillStyle=inner;g.fillRect(-1.4,-1.2,2.6,1.4);g.restore();
    // Subsurface filaments follow the rising face, then the whitecap folds over.
    for(let i=0;i<(fine?5:2);i++){
      const off=i*.085,sway=.02*Math.sin(age*7+i);
      g.strokeStyle=i%2?'#a6f7e6c0':'#1f79a8b0';g.lineWidth=.022+.005*i;g.beginPath();
      g.moveTo(-1.02+off,-.045);g.bezierCurveTo(-.53+off,-.14,-.53+off+sway,-.64,.01+off,crest+.11+off*.25);g.stroke();
    }
    // 浪底卷起的回旋
    if(fine){
      g.strokeStyle='rgba(210,255,248,.55)';g.lineWidth=.020;g.beginPath();
      g.arc(-.72,-.14,.15,2.2+age*2.2,5.0+age*2.2);g.stroke();
    }
    // 浪峰白沫：主白帽 + 内层亮边
    g.fillStyle='#f2fff7';g.beginPath();g.moveTo(-.51,-.59);
    g.bezierCurveTo(-.23,-.91,.05,crest-.10,.29,crest-.065);
    g.bezierCurveTo(.60,crest-.12,.80,crest+.13,.59,crest+.34);
    g.quadraticCurveTo(.73,crest+.09,.43,crest+.07);
    g.quadraticCurveTo(.41,crest+.14,.33,crest+.075);
    g.quadraticCurveTo(.12,crest-.064,-.10,crest+.095);g.closePath();g.fill();
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=.020;g.beginPath();
    g.moveTo(-.46,-.62);g.bezierCurveTo(-.20,-.88,.06,crest-.07,.30,crest-.04);g.stroke();
    // 浪尖飞沫：沿抛物线甩出并下落
    for(let i=0;i<(fine?12:4);i++){
      const u=(age*(1.48+.08*(i%3))+i*.381)%1;
      const x=.36+u*(.36+.30*(i%3)),y=crest-.05-(.14+.035*(i%4))*Math.sin(Math.PI*u)+.31*u*u;
      g.save();g.globalAlpha*=(1-u)*.92;g.fillStyle=i%3?'#eaffee':'#8adfde';
      g.beginPath();g.ellipse(x,y,.024+.016*(i%3),.016+.024*u,u-.4,0,TAU);g.fill();g.restore();
    }
    // 浪后拖出的水痕与前沿潮线
    g.strokeStyle='#c6fff1b8';g.lineWidth=.028;g.beginPath();g.moveTo(-1.44,.016);
    g.bezierCurveTo(-1,-.09,-.79,.06,-.46,-.03);g.moveTo(.42,-.07);g.quadraticCurveTo(.75,.03,1.08,-.018);g.stroke();
    if(fine){
      g.strokeStyle='rgba(232,252,255,.45)';g.lineWidth=.016;g.beginPath();
      for(let i=0;i<3;i++){const xx=-1.2+i*.22;g.moveTo(xx,-.02);g.quadraticCurveTo(xx+.09,-.06,xx+.18,-.015);}
      g.stroke();
    }
  }
  // ====================================================================
  // 风系（凌风）：暖橙气流 + 奶油高光 + 青白风眼
  // 统一语言：丝带流线（渐隐尾迹）、涡旋臂、飘絮粒子、冲击环。
  // 所有粒子都由 hash() 决定，同一帧重绘结果一致。
  // ====================================================================
  const windPalette=['#ff9872','#ffe3ac','#b7fff0'];
  const WIND_RGB=['255,152,114','255,227,172','183,255,240'];
  const easeOut=u=>{u=clamp(u,0,1);return 1-(1-u)*(1-u);};
  const easeInOut=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
  function windStroke(g,color,width,points){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(...points[0]);
    for(let i=1;i<points.length;i+=3)g.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
    g.stroke();
  }
  /** 渐隐丝带：沿 x 方向从透明渐变到实色，尾迹自然消失 */
  function windRibbon(g,rgb,alpha,width,x0,x1,points){
    const fade=g.createLinearGradient(x0,0,x1,0);
    fade.addColorStop(0,`rgba(${rgb},0)`);fade.addColorStop(.55,`rgba(${rgb},${alpha*.55})`);fade.addColorStop(1,`rgba(${rgb},${alpha})`);
    g.strokeStyle=fade;g.lineWidth=width;g.beginPath();g.moveTo(...points[0]);
    for(let i=1;i<points.length;i+=3)g.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
    g.stroke();
  }
  /** 一片飘絮（羽毛 / 叶屑）：沿风向滑行并翻转 */
  function windMote(g,x,y,size,angle,rgb,alpha,squash){
    g.save();g.translate(x,y);g.rotate(angle);g.globalAlpha*=alpha;
    g.fillStyle=`rgba(${rgb},1)`;
    g.beginPath();g.moveTo(-size,0);g.quadraticCurveTo(0,-size*.55*squash,size,0);g.quadraticCurveTo(0,size*.55*squash,-size,0);g.fill();
    g.restore();
  }
  /** 涡旋臂：绕中心旋转的螺旋线，r0→r1，angle0 起，sweep 弧度 */
  function windSpiral(g,cx,cy,r0,r1,angle0,sweep,color,width){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();
    const n=14;
    for(let i=0;i<=n;i++){const u=i/n,a=angle0+sweep*u,r=lerp(r0,r1,u);const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.62;i?g.lineTo(x,y):g.moveTo(x,y);}
    g.stroke();
  }

  // 风场（风口急转）：风眼涡旋 + 双风叶 + 穿场丝带 + 飘絮
  // 两片风叶同时是"剩余变向次数"的读数：用尽后整体失色。
  function windField(g,q,angle,e,time,streamers=0){
    const left=Math.max(0,YY.lingfengWind.charges-e.used),live=left>0;
    const lift=(e.lift||0)*Math.cos(angle)*.13;
    g.save();g.translate(q.x,q.y);g.rotate(angle);g.scale(q.k,q.k);
    g.globalAlpha*=clamp(e.t/.35,0,1)*clamp(e.age/.22,0,1);g.lineCap='round';g.lineJoin='round';
    const fine=streamers>2;
    // 1. 风眼辉光 + 影响半径的柔边圆盘（读得懂范围）
    const glow=g.createRadialGradient(0,0,0,0,0,1.25);
    glow.addColorStop(0,`rgba(${WIND_RGB[live?2:0]},${live?.30:.12})`);
    glow.addColorStop(.45,`rgba(${WIND_RGB[0]},${live?.12:.05})`);
    glow.addColorStop(1,`rgba(${WIND_RGB[0]},0)`);
    g.fillStyle=glow;g.beginPath();g.ellipse(0,0,1.25,.82,0,0,TAU);g.fill();
    g.save();g.setLineDash([.05,.09]);g.lineDashOffset=-time*.5;
    g.strokeStyle=`rgba(${WIND_RGB[live?1:0]},${live?.34:.16})`;g.lineWidth=.014;
    g.beginPath();g.ellipse(0,0,1.04,.70,0,0,TAU);g.stroke();g.restore();
    // 2. 旋臂：三层螺旋，方向与风向一致
    const spin=time*(live?2.6:1.1);
    for(let i=0;i<(fine?3:2);i++){
      const a=spin+i*TAU/(fine?3:2);
      windSpiral(g,0,0,.10,.92,a,2.2,`rgba(${WIND_RGB[i%3]},${live?.42:.16})`,.036-i*.006);
    }
    // 3. 风眼核心
    const core=g.createRadialGradient(0,0,0,0,0,.24);
    core.addColorStop(0,`rgba(255,255,255,${live?.95:.35})`);
    core.addColorStop(.5,`rgba(${WIND_RGB[live?2:0]},${live?.55:.2})`);
    core.addColorStop(1,`rgba(${WIND_RGB[0]},0)`);
    g.fillStyle=core;g.beginPath();g.ellipse(0,0,.24,.17,0,0,TAU);g.fill();
    // 4. 穿场丝带：长尾渐隐，越靠近风眼越亮
    const bands=fine?5:3;
    for(let i=0;i<bands;i++){
      const u=(time*(.62+.07*i)+i*.37)%1,side=i%2?1:-1;
      const x=-1.05+1.9*u,y=side*(.36+.13*Math.sin(u*TAU+i));
      g.save();g.globalAlpha*=Math.sin(Math.PI*u)*(live?.9:.3);
      windRibbon(g,WIND_RGB[i%3],.85,.030-i*.003,x-.46,x+.30,
        [[x-.46,y+.10],[x-.20,y+.17],[x+.10,y-lift],[x+.30,y-lift-.05]]);
      g.restore();
    }
    // 5. 飘絮：顺着风向滑过风眼
    if(fine){
      for(let i=0;i<7;i++){
        const u=(time*(.44+.06*i)+hash(e.id,i))%1,side=i%2?1:-1;
        const x=-1.1+2.1*u,y=side*(.2+.5*hash(i,e.id+7))+.05*Math.sin(u*9+i);
        windMote(g,x,y-lift*u,.055+.03*hash(i,3),u*5+i,WIND_RGB[i%3],Math.sin(Math.PI*u)*.8,Math.cos(time*6+i));
      }
    }
    // 6. 双风叶（剩余次数）：点亮时带描边高光与呼吸
    for(const sign of [-1,1]){
      const active=left>=(sign<0?1:2),breathe=active?1+.05*Math.sin(time*4+sign):1;
      g.save();g.translate(0,sign*.68);g.scale(breathe,breathe);
      g.strokeStyle=active?'#693d47':'#485655';g.lineWidth=.092;g.lineJoin='round';
      g.beginPath();g.moveTo(-.40,0);g.quadraticCurveTo(-.25,sign*.24,.14,sign*.13);g.lineTo(-.02,sign*.02);g.closePath();
      g.stroke();
      g.fillStyle=active?(sign<0?windPalette[0]:windPalette[2]):'#829994';g.fill();
      if(active){
        g.strokeStyle=`rgba(255,255,255,.55)`;g.lineWidth=.018;
        g.beginPath();g.moveTo(-.34,sign*.02);g.quadraticCurveTo(-.22,sign*.19,.06,sign*.11);g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
  // 遗憾脚印：鞋底纹路 + 点亮后的小气旋与光尘
  function windFoot(g,q,dir,ready,time){
    g.save();g.translate(q.x,q.y);g.scale(q.k*dir,q.k);
    const pulse=.5+.5*Math.sin(time*4.2);
    g.globalAlpha*=ready?.9+.1*pulse:.62;
    // 地面柔光
    const halo=g.createRadialGradient(0,0,0,0,0,.62);
    halo.addColorStop(0,`rgba(${WIND_RGB[ready?1:0]},${ready?.34:.12})`);
    halo.addColorStop(1,`rgba(${WIND_RGB[0]},0)`);
    g.fillStyle=halo;g.beginPath();g.ellipse(0,0,.62,.19,0,0,TAU);g.fill();
    // 左右两只鞋印（前掌 + 后跟），带防滑纹
    for(const side of [-1,1]){
      g.save();g.translate(.15*side,.045*side);g.rotate(side*.22-.10);
      g.fillStyle=ready?'#6a434b':'#4a3d42';g.strokeStyle=ready?windPalette[1]:'#8d8f8c';g.lineWidth=.022;
      g.beginPath();g.ellipse(-.03,0,.105,.05,0,0,TAU);g.fill();g.stroke();
      g.beginPath();g.ellipse(.095,0,.045,.036,0,0,TAU);g.fill();g.stroke();
      g.fillStyle=ready?windPalette[0]:'#777d7b';g.fillRect(-.115,-.026,.04,.052);
      for(const x of [-.02,.04]){g.strokeStyle=ready?'#ffe7bf':'#a9adaa';g.lineWidth=.016;g.beginPath();g.moveTo(x-.022,-.026);g.lineTo(x+.014,0);g.lineTo(x-.022,.028);g.stroke();}
      g.restore();
    }
    if(ready){
      // 升起的小气旋：三道螺旋 + 上升光尘（悬在鞋印上方，不遮住读数）
      g.lineCap='round';
      for(let i=0;i<3;i++){
        const u=(time*.9+i/3)%1,r=.17+.17*u;
        g.strokeStyle=`rgba(${WIND_RGB[i]},${.72*(1-u)})`;g.lineWidth=.026;
        g.beginPath();g.ellipse(0,-.30-u*.46,r,r*.30,0,time*3+i*2,time*3+i*2+3.6);g.stroke();
      }
      for(let i=0;i<6;i++){
        const u=(time*.7+hash(i,11))%1,ang=hash(i,5)*TAU+time*1.4,r=.12+.14*hash(i,9);
        g.fillStyle=`rgba(${WIND_RGB[i%3]},${.9*Math.sin(Math.PI*u)})`;
        g.beginPath();g.arc(Math.cos(ang)*r,-.22-u*.70,.020*(1-u*.5),0,TAU);g.fill();
      }
    }
    g.restore();
  }
  // 旋风（鱼跃 / 踏风）：叠层螺旋风柱 + 环绕飘絮 + 破风刃
  function windCast(g,e,p,project){
    const start=project(e.x,e.y+.09,e.z||0),end=project(e.toX??p.x,e.big?.27:e.y+.09,e.toZ??p.z??0);
    const unit=start.k,u=clamp(e.age/(e.T||(e.big?.75:.65)),0,1);
    const fade=Math.sin(Math.PI*Math.sqrt(u));
    g.save();g.lineCap='round';g.lineJoin='round';g.globalAlpha*=fade;
    if(e.big){
      // 大旋风：长风带拖尾（随推进展开）+ 破风 V 形冲击 + 飘絮尾迹
      const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
      g.translate(end.x,end.y);g.rotate(Math.atan2(dy,dx));g.scale(unit,unit);
      const reach=easeOut(clamp(u*1.5,0,1)),trail=Math.min(2.2,length/unit)*(.35+.65*reach);
      // 风带底衬：让拖尾有体积
      const under=g.createLinearGradient(-trail,0,0,0);
      under.addColorStop(0,`rgba(${WIND_RGB[0]},0)`);under.addColorStop(1,`rgba(${WIND_RGB[0]},.20)`);
      g.fillStyle=under;g.beginPath();g.moveTo(-trail,-.30*(1-u*.5));g.quadraticCurveTo(-trail*.4,-.42,.06,0);
      g.quadraticCurveTo(-trail*.4,.42,-trail,.30*(1-u*.5));g.closePath();g.fill();
      for(const [i,offset] of [-.16,0,.14].entries()){
        const y=offset*(1+.7*u),span=trail*(1-i*.13);
        windRibbon(g,WIND_RGB[i],.95,i===1?.070:.052,-span,0,
          [[-span,y],[-span*.62,y-.24],[-span*.34,y+.08],[-.05,y]]);
      }
      // 破风刃：两道向前张开的弧 + 中心亮芯
      for(const s of [-1,1]){
        g.strokeStyle=`rgba(255,255,255,${.85*(1-u)})`;g.lineWidth=.034;
        g.beginPath();g.moveTo(.02,0);g.quadraticCurveTo(.20,s*.10,.34+u*.3,s*(.26+u*.2));g.stroke();
      }
      const core=g.createRadialGradient(0,0,0,0,0,.30);
      core.addColorStop(0,`rgba(255,255,255,${.9*(1-u)})`);core.addColorStop(1,`rgba(${WIND_RGB[2]},0)`);
      g.fillStyle=core;g.beginPath();g.arc(0,0,.30,0,TAU);g.fill();
      // 风带里的飘絮
      for(let i=0;i<8;i++){
        const uu=(u*1.6+hash(e.id,i))%1,x=-trail*uu,y=(hash(i,e.id)-.5)*.4*(1-uu*.5);
        windMote(g,x,y,.05+.03*hash(i,2),u*7+i,WIND_RGB[i%3],(1-uu)*.85,Math.cos(e.age*9+i));
      }
    }else{
      // 旋风柱：下窄上宽的漏斗风柱，随推进向前倾，带螺旋带与顶部风眼
      g.translate(start.x,start.y);g.scale(unit,unit);
      const grow=.6+.4*easeOut(u*.9),top=1.08*grow,lean=.26*u,spin=e.age*7.5;
      const body=g.createLinearGradient(0,0,0,-top);
      body.addColorStop(0,`rgba(${WIND_RGB[0]},.14)`);
      body.addColorStop(.55,`rgba(${WIND_RGB[1]},.26)`);
      body.addColorStop(1,`rgba(${WIND_RGB[2]},.40)`);
      g.fillStyle=body;g.beginPath();
      g.moveTo(-.07,0);g.bezierCurveTo(-.15,-top*.34,-.42*grow,-top*.68,-.52*grow+lean,-top);
      g.lineTo(.52*grow+lean,-top);g.bezierCurveTo(.42*grow,-top*.68,.15,-top*.34,.07,0);g.closePath();g.fill();
      // 自下而上逐层张开的螺旋带
      for(let i=0;i<5;i++){
        const v=i/4,y=-top*v*.96,w=lerp(.10,.52,v)*grow,hgt=lerp(.034,.135,v)*grow,ph=spin+i*1.3;
        g.strokeStyle=`rgba(${WIND_RGB[i%3]},${.94-.11*i})`;g.lineWidth=lerp(.028,.050,v);
        g.beginPath();g.ellipse(lean*v,y,w,hgt,0,ph,ph+4.5);g.stroke();
      }
      // 顶部风眼
      const eye=g.createRadialGradient(lean,-top,0,lean,-top,.26*grow);
      eye.addColorStop(0,`rgba(255,255,255,${.9*(1-u)})`);eye.addColorStop(.5,`rgba(${WIND_RGB[2]},.45)`);eye.addColorStop(1,`rgba(${WIND_RGB[0]},0)`);
      g.fillStyle=eye;g.beginPath();g.ellipse(lean,-top,.26*grow,.10*grow,0,0,TAU);g.fill();
      // 环绕飘絮
      for(let i=0;i<7;i++){
        const v=hash(i,e.id),a=spin*1.2+i*TAU/7,r=lerp(.14,.56,v)*grow;
        windMote(g,lean*v+Math.cos(a)*r,-top*v*.9+Math.sin(a)*r*.3,.042+.02*hash(i,2),Math.cos(a)*1.2,WIND_RGB[i%3],.85,Math.cos(e.age*9+i));
      }
      // 贴地的尘环
      g.strokeStyle=`rgba(${WIND_RGB[1]},${.5*(1-u)})`;g.lineWidth=.022;
      g.beginPath();g.ellipse(0,0,.30+.5*u,.09+.14*u,0,0,TAU);g.stroke();
    }
    g.restore();
  }
  // 球的顺风尾迹：三层渐隐风带
  function windWake(g,x,y,k,angle,time){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k);g.lineCap='round';
    for(const [i,sign] of [[0,-1],[1,1],[2,0]].entries()){
      const flick=Math.sin(time*17+i)*.038,len=i===2?1.25:.88;
      const pts=sign?[[-len,sign*(.12+flick)],[-len*.64,sign*.28],[-len*.32,-sign*.045],[-.09,0]]
                    :[[-len,0],[-len*.6,-.10],[-len*.3,.07],[-.06,0]];
      windRibbon(g,WIND_RGB[i],i===2?.55:.9,i===2?.022:.045,-len,0,pts);
    }
    g.restore();
  }
  // 风击（球穿风口 / 扑救触球）：闪光 + 冲击环 + 放射风刃 + 飞散飘絮
  function windImpact(g,q,e){
    const u=clamp(e.age/(e.T||.5),0,1),spread=easeOut(u);
    g.save();g.translate(q.x,q.y);g.scale(q.k,q.k);g.globalAlpha*=1-u*u;g.lineCap='round';
    // 中心闪光
    const flash=g.createRadialGradient(0,0,0,0,0,.55*(1-u*.4));
    flash.addColorStop(0,'rgba(255,255,255,.95)');flash.addColorStop(.35,`rgba(${WIND_RGB[1]},.6)`);flash.addColorStop(1,`rgba(${WIND_RGB[0]},0)`);
    g.fillStyle=flash;g.beginPath();g.arc(0,0,.55*(1-u*.4),0,TAU);g.fill();
    // 两道扩散冲击环（透视压扁）
    for(let i=0;i<2;i++){
      const uu=clamp(u*1.35-i*.22,0,1);if(uu<=0)continue;
      g.strokeStyle=`rgba(${WIND_RGB[i?2:1]},${(1-uu)*.85})`;g.lineWidth=.045*(1-uu*.6);
      g.beginPath();g.ellipse(0,0,.20+uu*.72,.13+uu*.46,0,0,TAU);g.stroke();
    }
    // 放射风刃：长短交替，末端收尖
    for(let i=0;i<7;i++){
      const a=i*TAU/7+.26,len=(i%2?.62:.9)*(.35+.75*spread);
      g.save();g.rotate(a);
      g.strokeStyle=`rgba(${WIND_RGB[i%3]},${.95*(1-u)})`;g.lineWidth=.050*(1-.6*u);
      g.beginPath();g.moveTo(.08+.22*u,0);g.quadraticCurveTo(.18+.30*u,-.06,.10+len,-.11);g.stroke();
      g.restore();
    }
    // 飞散飘絮
    for(let i=0;i<7;i++){
      const a=i*TAU/7+.6,r=.25+spread*(.55+.35*hash(e.id,i));
      windMote(g,Math.cos(a)*r,Math.sin(a)*r*.7,.045+.025*hash(i,e.id),a+u*4,WIND_RGB[i%3],(1-u)*.9,Math.cos(u*9+i));
    }
    g.restore();
  }
  const FX = {
    windField,windCast,windWake,windImpact,windFoot,
    // 水系（沧澜）与风系（凌风）的共用绘制件，2D 与 3D 球场共用同一套几何
    breakingWave,waterBead,waterDrop,waterSpray,waterCrown,windMote,windRibbon,
    dropArt,splashArt,rewindArt,
    WIND_RGB,WATER_RGB,easeOut,easeInOut,star,racketHead,
    gravityBall(ctx,x,y,k,t,flip){
      const r=k*(flip?.28:.24);
      ctx.save();ctx.globalCompositeOperation='lighter';
      const glow=ctx.createRadialGradient(x,y,0,x,y,r*1.8);
      glow.addColorStop(0,flip?'rgba(255,226,140,0.8)':'rgba(170,150,255,0.7)');
      glow.addColorStop(1,flip?'rgba(255,170,90,0)':'rgba(120,90,255,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*1.8,0,TAU);ctx.fill();
      // 重力扭曲环：两道反向旋转的椭圆环
      ctx.lineCap='round';
      for(let i=0;i<2;i++){
        const a=t*(flip?-7:5)*(i?1:-1)+i*1.2,rr=r*(1.25+i*.32);
        ctx.strokeStyle=flip?(i?'rgba(255,233,168,0.7)':'rgba(255,190,110,0.6)'):(i?'rgba(228,220,255,0.7)':'rgba(160,140,255,0.6)');
        ctx.lineWidth=Math.max(1.2,k*.026);
        ctx.beginPath();ctx.ellipse(x,y,rr,rr*.5,0,a,a+2.4);ctx.stroke();
      }
      ctx.fillStyle=flip?'#fff3c4':'#e4dcff';
      for(let i=0;i<3;i++){
        const a=t*(flip?-10:8)+i*TAU/3;
        star(ctx,x+Math.cos(a)*r,y+Math.sin(a)*r*.6,k*.045,4,.45);ctx.fill();
      }
      if(flip){
        // 上飘箭头：两道连续向上流动的箭头
        for(let i=0;i<2;i++){
          const u=(t*1.5+i/2)%1,top=y-r*2.1-Math.sin(t*9)*k*.04-u*k*.5,al=Math.sin(Math.PI*u);
          ctx.strokeStyle=`rgba(255,233,168,${al})`;ctx.lineWidth=Math.max(1.6,k*.03);
          ctx.beginPath();ctx.moveTo(x-k*.07,top+k*.06);ctx.lineTo(x,top);ctx.lineTo(x+k*.07,top+k*.06);ctx.stroke();
        }
      }else{
        // 下坠箭头：正常重力时向下
        const bot=y+r*2.1+Math.sin(t*6)*k*.03;
        ctx.strokeStyle='rgba(200,186,255,0.75)';ctx.lineWidth=Math.max(1.4,k*.024);
        ctx.beginPath();ctx.moveTo(x-k*.06,bot-k*.06);ctx.lineTo(x,bot);ctx.lineTo(x+k*.06,bot-k*.06);ctx.stroke();
      }
      ctx.restore();
    },
    gateTimers(R,ctx,m,project){
      if(!m.ents?.length)return;
      const gates=m.ents.filter(e=>e.k==='gate'&&e.t>0);
      if(!gates.length)return;
      const title=gates.length===1?'星门吞吐':'双门相通';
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
        const urgent=remaining<=3,color=urgent?'#ffd188':'#e2d3ff';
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
      const u=unit(e.age/.42);ctx.save();ctx.translate(x,y);ctx.rotate(dir);ctx.globalAlpha*=1-u;ctx.lineCap='round';
      // 中心闪光
      ctx.save();ctx.globalCompositeOperation='lighter';
      const fl=ctx.createRadialGradient(0,0,0,0,0,k*(.45+u*.55));
      fl.addColorStop(0,`rgba(255,255,255,${.85*(1-u)})`);fl.addColorStop(.45,`rgba(210,180,255,${.4*(1-u)})`);fl.addColorStop(1,'rgba(120,90,200,0)');
      ctx.fillStyle=fl;ctx.beginPath();ctx.arc(0,0,k*(.45+u*.55),0,TAU);ctx.fill();ctx.restore();
      // 双层冲击环
      ctx.strokeStyle='#ddbaff';ctx.lineWidth=Math.max(2,k*.055*(1-u*.5));ctx.beginPath();ctx.ellipse(0,0,k*(.3+.65*u),k*(.32+.72*u),0,0,TAU);ctx.stroke();
      ctx.strokeStyle='rgba(255,241,173,0.7)';ctx.lineWidth=Math.max(1,k*.025);ctx.beginPath();ctx.ellipse(0,0,k*(.18+.42*u),k*(.2+.46*u),0,0,TAU);ctx.stroke();
      // 喷出的星流：沿方向散开的星芒 + 拖尾
      for(let i=-3;i<=3;i++){
        const a=i*.28,d=k*(.25+.95*u),dx=Math.cos(a)*d,dy=Math.sin(a)*d;
        ctx.strokeStyle=i%2?'rgba(169,235,255,0.55)':'rgba(255,241,173,0.55)';ctx.lineWidth=Math.max(1,k*.022);
        ctx.beginPath();ctx.moveTo(Math.cos(a)*d*.55,Math.sin(a)*d*.55);ctx.lineTo(dx,dy);ctx.stroke();
        ctx.fillStyle=i%2?'#a9ebff':'#fff1ad';
        star(ctx,dx,dy,k*(.075+.03*(1-Math.abs(i)/3)),4,.32);ctx.fill();
      }
      ctx.restore();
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
      // 呼吸光环：两道反向旋转的刻度弧，标示"可反弹"的待机态
      if (ready) {
        const breathe = .5 + .5 * Math.sin(t * 2.4 + (e.id || 0));
        ctx.strokeStyle = `rgba(255,214,150,${.20 + .16 * breathe + hot * .3})`;
        ctx.lineWidth = Math.max(1, r * .035);
        for (let i = 0; i < 3; i++) {
          const a0 = t * .5 + i * TAU / 3;
          ctx.beginPath(); ctx.arc(0, 0, r * (1.36 + .06 * breathe), a0, a0 + 1.15); ctx.stroke();
        }
      }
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
      // 逐面明暗：让六个切面各自带上环境色
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6, shade = Math.cos(i * TAU / 6 - t * .9);
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${.16 * shade})` : `rgba(120,60,40,${-.14 * shade})`;
        ctx.beginPath(); ctx.moveTo(inner[i][0], inner[i][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]); ctx.lineTo(inner[j][0], inner[j][1]); ctx.closePath(); ctx.fill();
      }
      // 内部切面棱线 + 中央明钻冠面
      ctx.strokeStyle = 'rgba(255,248,236,.72)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      inner.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
      ctx.closePath();
      for (let i = 0; i < 6; i++) { ctx.moveTo(inner[i][0], inner[i][1]); ctx.lineTo(pts[i][0], pts[i][1]); }
      ctx.stroke();
      // 镜面扫光：一道沿晶面滑过的高光带
      ctx.save();
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
      const sweep = ((t * .55 + (e.id || 0) * .37) % 1) * 3.4 - 1.7;
      const sg = ctx.createLinearGradient(sweep * r - r * .5, -r, sweep * r + r * .5, r);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, `rgba(255,255,255,${.5 + hot * .3})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      ctx.restore();
      ctx.lineWidth = Math.max(1.8, k * .032); ctx.strokeStyle = hot > .15 ? '#ffffff' : '#fff4e0';
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.stroke();
      ctx.rotate(-rot);
      // 棱边色散：左右两侧的青/品红偏色描边
      if (ready) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= .34 + hot * .4;
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = '#6cf6ff'; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0] + 1.6, q[1]) : ctx.moveTo(q[0] + 1.6, q[1])); ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = '#ff74a8'; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0] - 1.6, q[1]) : ctx.moveTo(q[0] - 1.6, q[1])); ctx.closePath(); ctx.stroke();
        ctx.restore();
      }
      // 受击星芒：击中瞬间从板心迸出的四向光针
      if (hot > .02) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= hot;
        ctx.strokeStyle = '#fff6dc'; ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const a = i * TAU / 4 + .4, len = r * (1.5 + 1.6 * (1 - hot));
          ctx.lineWidth = Math.max(1.2, r * .09 * hot);
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * .7, Math.sin(a) * r * .6);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len * .85); ctx.stroke();
        }
        ctx.restore();
      }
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
          case 'packet': { // 红包雨：飘落拖尾 + 落地金雾（与 3D 共用投影式绘制件）
            FX.packetArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,R.quality&&!R.reducedEffects);
            break;
          }
          case 'foot': { // 遗憾脚印
            const [X, Y] = W(R, e.x, 0), a = e.n >= 1 ? 0.75 + Math.sin(t * 5) * 0.2 : 0.35;
            const tempest = !!R.lookOf?.(m, e.o)?.tempest && !!YY.TempestArt;
            (tempest ? YY.TempestArt.windFoot : windFoot)(ctx,{x:X,y:Y,k},(R.mirror?-1:1)*m.players[e.o].dir,e.n>=1,t);
            if (e.n >= 1) tag(R, ctx, '+18', e.x, 0.35, tempest ? '#58f8f2' : c, a);
            break;
          }
          case 'drop': { // 水滴（滴水回澜）
            const tide = !!R.lookOf?.(m, e.o)?.tide && !!YY.TideArt;
            (tide ? YY.TideArt.drop : dropArt)(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,R.quality&&!R.reducedEffects);
            break;
          }
          case 'sign': { // 签到表编号：表格贴纸 + 勾选框 + 编号 + 盖章动效
            const [X, Y] = W(R, e.x, 0), n = e.n || 1, r = k * 0.11, fine = R.quality && !R.reducedEffects;
            const lit = clamp((t * 0.9 - (n - 1) * 0.35) % 2.4, 0, 1), pop = 1 + 0.35 * Math.exp(-((t * 0.9) % 2.4) * 6);
            ctx.save(); ctx.globalAlpha = 0.55 + 0.35 * lit;
            // 地面贴纸：一块略微倾斜的表格纸
            const pw = r * 2.5 * pop, ph = r * 1.25 * pop;
            ctx.save(); ctx.translate(X, Y); ctx.rotate(-0.08);
            ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(-pw / 2 + 2, -ph / 2 + 3, pw, ph);
            const pg = ctx.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
            pg.addColorStop(0, '#f4fffb'); pg.addColorStop(1, c);
            ctx.fillStyle = pg; ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
            ctx.strokeStyle = '#0a1a1a'; ctx.lineWidth = 1.2; ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
            // 表格线
            ctx.strokeStyle = 'rgba(10,26,26,0.45)'; ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.moveTo(-pw / 2, -ph * 0.12); ctx.lineTo(pw / 2, -ph * 0.12); ctx.moveTo(-pw * 0.08, -ph / 2); ctx.lineTo(-pw * 0.08, ph / 2); ctx.stroke();
            // 勾选框 + 勾
            ctx.strokeStyle = '#0a1a1a'; ctx.lineWidth = 1.2; ctx.strokeRect(-pw * 0.40, -ph * 0.08, ph * 0.34, ph * 0.34);
            if (lit > 0.2) { ctx.strokeStyle = '#0d8a6a'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-pw * 0.38, ph * 0.09); ctx.lineTo(-pw * 0.30, ph * 0.20); ctx.lineTo(-pw * 0.14, -ph * 0.04); ctx.stroke(); }
            ctx.restore();
            // 编号
            ctx.font = font(R, k * 0.17 * pop, 900); ctx.fillStyle = '#0a1a1a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(String(n), X + pw * 0.2, Y + 1);
            ctx.restore();
            // 盖章时的扩散环与光点
            if (fine && lit < 0.5) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.5 - lit) * 2;
              ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.2, k * 0.022);
              ctx.beginPath(); ctx.ellipse(X, Y, r * (1.4 + lit * 2.2), r * (0.5 + lit * 0.8), 0, 0, TAU); ctx.stroke();
              ctx.restore();
            }
            break;
          }
          case 'coin': { // 机会价金币：立体币缘 + 齿边 + 浮雕 ¥ + 扫光
            FX.coinArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t);
            if (e.got) tag(R, ctx, '回球兑现', e.x, 0.75, '#7dffb0');
            break;
          }
          case 'pool': { // 潮来（沧澜）：多层透视水体 + 焦散网 + 浪沫潮线 + 浮托水珠
            if (R.lookOf?.(m, e.o)?.tide && YY.TideArt) {
              const info = YY.TideArt.pool2D(R, ctx, m, e, p, k, HW, t, C);
              const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, sd = p.side, rem = e.n ?? 2;
              timer(R, ctx, sd * H * 0.5 + sd * 0.55, 0.56, 0.14, e.t / 8, '#f6d178');
              tag(R, ctx, '月潮 ' + Math.ceil(e.t) + 's · 弹起 ×' + rem, sd * H * 0.5, 0.95, '#fff3c4', 0.94 * info.fade);
              break;
            }
            const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, fade = clamp(e.t / 0.55, 0, 1) * clamp(e.age / 0.32, 0, 1), sd = p.side;
            const p0 = R.P(sd * 0.08, 0, -HW), p1 = R.P(sd * H, 0, -HW), p2 = R.P(sd * H, 0, HW), p3 = R.P(sd * 0.08, 0, HW);
            ctx.save(); ctx.globalAlpha = fade;
            // 0. 水体外发光：让水面与地板分离
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const glow = ctx.createLinearGradient(p0[0], p0[1], p1[0], p2[1]);
            glow.addColorStop(0, 'rgba(70,190,255,0.10)'); glow.addColorStop(1, 'rgba(30,120,220,0.14)');
            ctx.fillStyle = glow; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
            ctx.restore();
            // 1. 多层透视水体渐变（近网浅碧清透 → 后场深海湛蓝）
            const wg = ctx.createLinearGradient(p0[0], p0[1], p1[0], p2[1]);
            wg.addColorStop(0, 'rgba(112,226,255,0.46)');
            wg.addColorStop(0.38, 'rgba(46,166,242,0.50)');
            wg.addColorStop(0.75, 'rgba(24,112,206,0.54)');
            wg.addColorStop(1, 'rgba(14,74,172,0.58)');
            ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
            ctx.fillStyle = wg; ctx.fill();
            ctx.save(); ctx.clip();
            const fine = R.quality && !R.reducedEffects;
            // 2. 焦散网：纵横两组波光曲线交织，随时间流动
            const cells = fine ? 7 : 4;
            for (let i = 0; i < cells; i++) {
              const u = (i + 0.5) / cells, z = -HW + u * HW * 2;
              ctx.strokeStyle = `rgba(214,250,255,${0.15 + 0.11 * Math.sin(t * 1.7 + i * 1.3)})`;
              ctx.lineWidth = Math.max(1, k * 0.018);
              ctx.beginPath();
              for (let j = 0; j <= 8; j++) {
                const xx = sd * (0.1 + (H - 0.2) * j / 8);
                const pt = R.P(xx, 0.012, z + Math.sin(j * 1.1 + t * 1.6 + i * 1.7) * 0.24);
                j ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]);
              }
              ctx.stroke();
            }
            for (let i = 0; i < cells; i++) {
              const u = (i + 0.5) / cells, x = sd * (0.1 + (H - 0.2) * u);
              ctx.strokeStyle = `rgba(214,250,255,${0.12 + 0.10 * Math.sin(t * 1.3 + i * 2.1)})`;
              ctx.lineWidth = Math.max(1, k * 0.016);
              ctx.beginPath();
              for (let j = 0; j <= 8; j++) {
                const zz = -HW + HW * 2 * j / 8;
                const pt = R.P(x + Math.sin(j * 1.3 + t * 1.9 + i) * 0.22, 0.012, zz);
                j ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]);
              }
              ctx.stroke();
            }
            // 3. 推潮的低矮波峰：沿纵深铺开，被场地边界裁掉（不会暗示更大的救球范围）
            for (let lane = 0; lane < (fine ? 3 : 1); lane++) {
              const phase = (e.age * 0.32 + lane / 3) % 1;
              ctx.strokeStyle = `rgba(205,255,244,${0.34 * Math.sin(Math.PI * phase)})`;
              ctx.lineWidth = Math.max(1.2, k * 0.036); ctx.beginPath();
              for (let j = 0; j <= 10; j++) {
                const z = HW * (j / 5 - 1), dist = 0.1 + phase * (H - 0.2) + 0.14 * Math.cos(z * 1.4 + e.age);
                const pt = R.P(sd * dist, 0.014, z); if (j) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]);
              }
              ctx.stroke();
            }
            // 4. 浮光掠影：短促的高光笔触 + 星点反光
            for (let i = 0; i < (fine ? 11 : 4); i++) {
              const u = (t * 0.16 + i / 11) % 1, x0 = sd * (0.22 + u * (H - 0.35)), z0 = -HW * 0.88 + ((i * 0.67) % 1) * HW * 1.76;
              const a1 = R.P(x0 - 0.45, 0, z0), a2 = R.P(x0, 0, z0 + Math.sin(t * 2.5 + i) * 0.16), a3 = R.P(x0 + 0.48, 0, z0 + 0.08);
              const al = 0.58 * Math.sin(u * Math.PI);
              ctx.strokeStyle = `rgba(226,250,255,${al})`; ctx.lineWidth = Math.max(1.4, k * 0.026); ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(a1[0], a1[1]); ctx.quadraticCurveTo(a2[0], a2[1], a3[0], a3[1]); ctx.stroke();
              if (i % 2 === 0) {
                const sp = R.P(x0 + 0.15, 0, z0 - 0.06);
                ctx.fillStyle = `rgba(255,255,255,${al * 0.9})`;
                ctx.beginPath(); ctx.ellipse(sp[0], sp[1], Math.max(2, k * 0.06), Math.max(1, k * 0.018), 0, 0, TAU); ctx.fill();
              }
            }
            // 5. 网前与底线卷涌白浪沫潮边（双层 + 泡沫点）
            for (const edgeX of [0.14, H - 0.08]) {
              const surge = Math.sin(t * 3.1 + edgeX) * 0.07;
              for (const [layer, w, a] of [[0, 0.040, 0.5], [1, 0.026, 0.85]]) {
                ctx.strokeStyle = `rgba(228,252,255,${a})`; ctx.lineWidth = Math.max(1.6, k * w);
                ctx.beginPath();
                for (let j = 0; j <= 14; j++) {
                  const zz = -HW + (j / 14) * HW * 2, lap = Math.sin(j * 1.6 + t * 4.2 + layer * 0.9) * (0.08 - layer * 0.03) + surge;
                  const q = R.P(sd * (edgeX + lap + layer * 0.05), 0, zz);
                  j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
                }
                ctx.stroke();
              }
              if (fine) for (let j = 0; j < 7; j++) {
                const zz = -HW + ((j * 0.43 + t * 0.35) % 1) * HW * 2, lap = Math.sin(j * 2.3 + t * 3.4) * 0.09 + surge;
                const q = R.P(sd * (edgeX + lap), 0.01, zz);
                ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(t * 5 + j)})`;
                ctx.beginPath(); ctx.ellipse(q[0], q[1], Math.max(1.5, k * 0.04), Math.max(1, k * 0.014), 0, 0, TAU); ctx.fill();
              }
            }
            ctx.restore();
            // 6. 近侧水墙：给水面一点厚度
            const wall = Math.max(2, k * 0.05);
            const wg2 = ctx.createLinearGradient(0, p3[1], 0, p3[1] + wall);
            wg2.addColorStop(0, 'rgba(20,96,180,0.55)'); wg2.addColorStop(1, 'rgba(14,70,150,0)');
            ctx.fillStyle = wg2; ctx.beginPath();
            ctx.moveTo(p3[0], p3[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p2[0], p2[1] + wall); ctx.lineTo(p3[0], p3[1] + wall); ctx.closePath(); ctx.fill();
            // 7. 柔和潮汐外框
            ctx.strokeStyle = 'rgba(182,240,255,0.72)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.stroke();
            ctx.restore();
            // 8. 余次水珠徽记 + 倒计时
            const rem = e.n ?? 2;
            const [MX, MY] = W(R, sd * H * 0.5, 0.56);
            for (let i = 0; i < rem; i++) {
              const dx = MX + (i - (rem - 1) / 2) * k * 0.24, dr = Math.max(3.5, k * 0.07);
              ctx.save(); ctx.globalAlpha = fade;
              waterDrop(ctx, dx, MY, dr, 1);
              ctx.restore();
            }
            timer(R, ctx, sd * H * 0.5 + sd * 0.55, 0.56, 0.14, e.t / 8, '#8be2ff');
            tag(R, ctx, '潮来 ' + Math.ceil(e.t) + 's · 弹起 ×' + rem, sd * H * 0.5, 0.95, '#a8ecff', 0.92 * fade);
            break;
          }
          case 'ripplePool': { // 球落水弹起
            const tide = !!R.lookOf?.(m, e.o)?.tide && !!YY.TideArt;
            (tide ? YY.TideArt.splash : splashArt)(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,R.quality&&!R.reducedEffects,true);
            break;
          }
          case 'ghost': { // 水中月：原落点的水镜虚影
            FX.ghostArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,R.quality&&!R.reducedEffects);
            const a = clamp(e.t / 1.6, 0, 1) * 0.7;
            tag(R, ctx, '虚影', e.x, 0.3, '#a8eaff', a);
            break;
          }
          case 'afterimg': { // 闪现起点
            const u = 1 - clamp(e.t / 0.5, 0, 1);
            floorOval(R, ctx, e.x, 0.2 + u * 0.5, null, `rgba(255,159,47,${1 - u})`, 3);
            break;
          }
          case 'cone': { // 标志桶：立体反光警示锥 + 脉冲警戒圈（与 3D 共用）
            FX.coneArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,R.quality&&!R.reducedEffects);
            timer(R, ctx, e.x, 0.78, 0.14, e.t / 4.5, '#ff9d4a');
            tag(R, ctx, '标志桶 · 跳过去', e.x, 1.1, '#ffa454', 0.92);
            break;
          }
          case 'clone': { // 复制体脚下的投影台：多层全息底座
            const fade = clamp(e.t / 0.6, 0, 1), [X, Y] = W(R, e.x, 0), pulse = 0.5 + 0.5 * Math.sin(t * 4);
            floorOval(R, ctx, e.x, 0.46, `rgba(95,184,255,${0.16 * fade})`, `rgba(95,184,255,${0.7 * fade})`, 1.6);
            floorOval(R, ctx, e.x, 0.3, `rgba(95,184,255,${(0.10 + 0.08 * pulse) * fade})`, `rgba(160,220,255,${0.5 * fade})`, 1.2);
            ctx.save(); ctx.strokeStyle = `rgba(200,240,255,${0.7 * fade})`; ctx.lineWidth = 1.4; ctx.setLineDash([4, 6]); ctx.lineDashOffset = -t * 30;
            ctx.beginPath(); ctx.ellipse(X, Y, k * 0.3, k * 0.085, 0, 0, TAU); ctx.stroke();
            // 反向旋转的内环
            ctx.strokeStyle = `rgba(95,184,255,${0.6 * fade})`; ctx.lineDashOffset = t * 24;
            ctx.beginPath(); ctx.ellipse(X, Y, k * 0.18, k * 0.05, 0, 0, TAU); ctx.stroke();
            ctx.setLineDash([]);
            // 沿底座上升的光点
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 5; i++) {
              const u = (t * 0.8 + i / 5) % 1, a = i * 2.4;
              ctx.fillStyle = `rgba(180,230,255,${0.85 * Math.sin(Math.PI * u) * fade})`;
              ctx.beginPath(); ctx.arc(X + Math.cos(a) * k * 0.3, Y - u * k * 0.45, Math.max(1.2, k * 0.02), 0, TAU); ctx.fill();
            }
            ctx.restore();
            break;
          }
          case 'cloneHop': { // 复制体托底：地面亮一圈 + 向上托举的光柱
            const u = 1 - clamp(e.t / 0.7, 0, 1), [X, Y] = W(R, e.x, 0);
            floorOval(R, ctx, e.x, 0.2 + u * 0.6, null, `rgba(95,184,255,${1 - u})`, 3);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const w = k * 0.3, gr = ctx.createLinearGradient(0, Y, 0, Y - k * 0.9);
            gr.addColorStop(0, `rgba(150,220,255,${0.5 * (1 - u)})`); gr.addColorStop(1, 'rgba(95,184,255,0)');
            ctx.fillStyle = gr; ctx.fillRect(X - w, Y - k * 0.9, w * 2, k * 0.9);
            // 上升箭头
            ctx.strokeStyle = `rgba(220,245,255,${1 - u})`; ctx.lineWidth = Math.max(2, k * 0.03); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (let i = 0; i < 2; i++) {
              const yy = Y - k * (0.3 + 0.35 * ((t * 1.6 + i / 2) % 1));
              ctx.beginPath(); ctx.moveTo(X - k * 0.1, yy + k * 0.08); ctx.lineTo(X, yy); ctx.lineTo(X + k * 0.1, yy + k * 0.08); ctx.stroke();
            }
            ctx.restore();
            tag(R, ctx, '复制体托底', e.x, 0.55 + u * 0.4, HOLO, 1 - u * u);
            break;
          }
          case 'dirtyHop': { // 脏数据落地乱弹：地面闪一下错位像素
            const u = 1 - clamp(e.t / 0.6, 0, 1);
            floorOval(R, ctx, e.x, 0.16 + u * 0.35, null, `rgba(157,255,122,${0.8 * (1 - u)})`, 2);
            glitchBurst(R, ctx, Object.assign({}, e, { y: 0.05 }), 9, 0.6, 0.6);
            break;
          }
          case 'appoint': { // 预约半场：精绘战术蓝图区 + 呼吸瞄准靶环 + 网格与箭头
            const H = m.sk && m.sk.half ? m.sk.half[e.o] : C.HALF, a = e.zone ? [0.2, 3.45] : [3.25, H], pulse = 0.5 + 0.5 * Math.sin(t * 5);
            floorBand(R, ctx, p.side * a[0], p.side * a[1], `rgba(120,238,218,${e.armed ? 0.18 + 0.05 * pulse : 0.08})`);
            // 蓝图网格：纵横细线，像战术板
            ctx.save(); ctx.strokeStyle = `rgba(175,255,238,${e.armed ? 0.22 : 0.12})`; ctx.lineWidth = 1;
            for (let i = 1; i < 5; i++) { const z = -HW + i * HW / 2.5, q0 = R.P(p.side * a[0], 0, z), q1 = R.P(p.side * a[1], 0, z); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); }
            for (let i = 1; i < 4; i++) { const x = p.side * (a[0] + (a[1] - a[0]) * i / 4), q0 = R.P(x, 0, -HW), q1 = R.P(x, 0, HW); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); }
            ctx.restore();
            floorLine(R, ctx, p.side * (e.zone ? 3.45 : 3.25), 'rgba(155,248,230,0.68)', 1.8, [6, 5]);
            floorOval(R, ctx, e.x, 0.48, `rgba(143,240,220,${0.16 + 0.08 * pulse})`, 'rgba(175,255,238,0.8)', 1.8);
            floorOval(R, ctx, e.x, 0.22 + 0.06 * pulse, null, 'rgba(230,255,248,0.85)', 1.3);
            // 靶心十字 + 旋转刻度弧
            const [TX, TY] = W(R, e.x, 0);
            ctx.save(); ctx.strokeStyle = `rgba(230,255,248,${0.55 + 0.3 * pulse})`; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(TX - k * 0.2, TY); ctx.lineTo(TX - k * 0.06, TY); ctx.moveTo(TX + k * 0.06, TY); ctx.lineTo(TX + k * 0.2, TY);
            ctx.moveTo(TX, TY - k * 0.07); ctx.lineTo(TX, TY - k * 0.02); ctx.moveTo(TX, TY + k * 0.02); ctx.lineTo(TX, TY + k * 0.07); ctx.stroke();
            for (let i = 0; i < 3; i++) { const a0 = t * 1.5 + i * TAU / 3; ctx.beginPath(); ctx.ellipse(TX, TY, k * 0.3, k * 0.085, 0, a0, a0 + 1.1); ctx.stroke(); }
            ctx.restore();
            break;
          }
          case 'surge': { // 涌浪推潮（沧澜）：清透翻卷浪峰 + 浪沫弧线 + 潮势水珠
            const pw = e.power || 0, h = 1.15 + pw * 0.18, w = 0.65 + pw * 0.08;
            const [X, Y] = W(R, e.x, 0), dir = (R.mirror ? -1 : 1) * (e.dir || 1), u = clamp(e.t / 0.35, 0, 1);
            const tide = !!R.lookOf?.(m, e.o)?.tide && !!YY.TideArt;
            floorOval(R, ctx, e.x, w, tide ? `rgba(22,148,176,${0.26 * u})` : `rgba(74,188,255,${0.22 * u})`, tide ? `rgba(246,209,120,${0.82 * u})` : `rgba(180,244,255,${0.7 * u})`, 1.8);
            ctx.save();ctx.translate(X,Y);ctx.scale(dir*k*w,k*h);ctx.globalAlpha*=u;
            (tide ? YY.TideArt.wave : breakingWave)(ctx,e.age,R.quality&&!R.reducedEffects);
            ctx.restore();
            if (!e.oppHit || e.pushLeft>0) tag(R, ctx, '起跳避浪', e.x, h + 0.35, tide ? '#fff3c4' : '#7deaff', 0.9 * u);
            break;
          }
          case 'quake': { // 地板开球的震波：多层冲击环 + 地面裂纹 + 弹跳碎屑
            const u = clamp(e.t / 1.6, 0, 1), [X, Y] = W(R, e.x, 0), fine = R.quality && !R.reducedEffects;
            // 地面冲击环：三层依次扩散
            for (let i = 0; i < (fine ? 3 : 2); i++) {
              const q = clamp(u * 1.5 - i * 0.2, 0, 1); if (q <= 0) continue;
              floorOval(R, ctx, e.x, 0.42 + q * 1.15, `rgba(255,154,61,${0.22 * (1 - q)})`, `rgba(255,224,170,${(1 - q)})`, 3.2 - i * 0.6);
            }
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            // 地面裂纹：从落点向四周放射
            ctx.strokeStyle = `rgba(255,196,128,${u * 0.85})`; ctx.lineWidth = Math.max(1.4, k * 0.022);
            for (let i = 0; i < 5; i++) {
              const a = -Math.PI / 2 + (i - 2) * 0.5, len = k * (0.35 + 0.12 * (i % 2));
              ctx.beginPath(); ctx.moveTo(X, Y);
              ctx.lineTo(X + Math.cos(a) * len * 0.55 + k * 0.03, Y + Math.sin(a) * len * 0.2);
              ctx.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len * 0.32); ctx.stroke();
            }
            // 弹跳的碎屑：沿地面弹起再落下
            const n = fine ? 8 : 4;
            for (let i = 0; i < n; i++) {
              const dir = -Math.sign(e.v || 1) * (0.4 + 0.9 * hash(i, 3)), hop = Math.abs(Math.sin(Math.PI * clamp(u * 2.2 - i * 0.07, 0, 1)));
              const [PX, PY] = W(R, e.x + dir * u * 1.3, hop * (0.25 + 0.35 * hash(i, 7)));
              ctx.fillStyle = i % 2 ? `rgba(255,226,180,${u})` : `rgba(255,150,80,${u})`;
              ctx.beginPath(); ctx.ellipse(PX, PY, Math.max(1.5, k * 0.03), Math.max(1.2, k * 0.022), hash(i, 11) * 3, 0, TAU); ctx.fill();
            }
            // 竖起的震波尖刺：由近及远依次弹起
            ctx.strokeStyle = `rgba(255,190,110,${u})`; ctx.lineWidth = Math.max(2, k * 0.03);
            for (let i = 0; i < 4; i++) {
              const dx = -Math.sign(e.v || 1) * i * 0.22, lift = Math.sin(Math.PI * clamp(u * 1.8 - i * 0.12, 0, 1));
              const [AX, AY] = W(R, e.x + dx, 0), h = k * (0.26 - i * 0.04) * lift;
              ctx.beginPath(); ctx.moveTo(AX - k * 0.06, AY); ctx.lineTo(AX, AY - h); ctx.lineTo(AX + k * 0.06, AY); ctx.stroke();
            }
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
      // 防火墙：网上方的全息程序屏障（带扫描光栅、流光顶缘与立体光柱）
      if (sk.netUp > 0) {
        const a = clamp(sk.netUp / 0.3, 0, 1), top = C.NET_H + 0.9;
        const p0 = R.P(0, C.NET_H, -HW), p1 = R.P(0, top, -HW), p2 = R.P(0, top, HW), p3 = R.P(0, C.NET_H, HW);
        ctx.save(); ctx.globalAlpha = 0.9 * a;
        const g = ctx.createLinearGradient(0, p1[1], 0, p0[1]); g.addColorStop(0, 'rgba(79,224,255,0.08)'); g.addColorStop(0.6, 'rgba(79,224,255,0.24)'); g.addColorStop(1, 'rgba(79,224,255,0.44)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(130,240,255,0.55)'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        ctx.strokeStyle = '#e8fcff'; ctx.lineWidth = 1.6; ctx.stroke();
        // 横向能量扫描线
        for (let i = 0; i < 3; i++) {
          const sy = C.NET_H + ((t * 0.9 + i / 3) % 1) * 0.88, s0 = R.P(0, sy, -HW), s1 = R.P(0, sy, HW);
          ctx.strokeStyle = 'rgba(180,250,255,0.38)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
        }
        ctx.restore();
        ctx.font = font(R, k * 0.11, 800); ctx.fillStyle = 'rgba(205,250,255,0.82)'; ctx.textAlign = 'center';
        for (let i = 0; i < 6; i++) { const z = -HW + (i + 0.5) * HW / 3, y = C.NET_H + ((t * 0.85 + i * 0.37) % 1) * 0.84, q = R.P(0, y, z); ctx.fillText(i % 2 ? '01' : '10', q[0], q[1]); }
        ctx.restore();
        tag(R, ctx, '防火墙 · 挑高越墙', 0, top + 0.25, '#4fe0ff', a);
      }
      for (const e of m.ents) if (e.k === 'netTwang') { // 借网：双层弹性丝带震荡
        const u = clamp(e.t / 0.5, 0, 1), a = R.P(0, C.NET_H, -HW), c2 = R.P(0, C.NET_H, HW), mid = R.P(0, C.NET_H + Math.sin(e.age * 40) * 0.25 * u, 0);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255,140,192,${u * 0.55})`; ctx.lineWidth = Math.max(6, k * 0.11);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mid[0], mid[1], c2[0], c2[1]); ctx.stroke();
        ctx.strokeStyle = `rgba(255,236,246,${u})`; ctx.lineWidth = Math.max(2.2, k * 0.036); ctx.stroke();
        ctx.restore();
      }
      // 网带上的蝴蝶结
      for(const e of m.ents)if(e.k==='bow'){const [X,Y]=R.P(0,C.NET_H,e.z||0),pop=1+.5*Math.exp(-(e.age||0)*9),sz=k*.14*pop;
        YY.CharacterArt.butterfly(ctx,X,Y,sz,t);
        // 蝴蝶结下方的垂丝与微光
        ctx.save();ctx.globalAlpha*=.7;ctx.strokeStyle='#ffd6e8';ctx.lineWidth=Math.max(1,k*.012);ctx.lineCap='round';
        for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(X+s*sz*.2,Y+sz*.5);ctx.quadraticCurveTo(X+s*sz*.5+Math.sin(t*3+e.id)*sz*.2,Y+sz*1.2,X+s*sz*.35,Y+sz*1.8);ctx.stroke();}
        ctx.restore();}
      for (const p of m.players) {
        const b = p.buff || {};
        if (b.jifeng > 0 && R.lookOf?.(m, p.idx)?.tempest && YY.TempestArt) {
          YY.TempestArt.tafengAura(ctx, { x: R.sx(p.x), y: R.sy(p.y + .06), k }, t, R.quality && !R.reducedEffects);
        }
        if (b.tangqiu > 0) { // 糖球挂网：网带变成糖浆（vibe 皮肤为酷甜电波网）
          const isVibe = !!R.lookOf(m, p.idx)?.vibe;
          const a = R.P(0, C.NET_H, -HW), c = R.P(0, C.NET_H, HW);
          ctx.save(); ctx.globalAlpha = 0.55 + 0.22 * Math.sin(t * 7);
          ctx.strokeStyle = isVibe ? '#ff4fd8' : '#ff6fae'; ctx.lineWidth = Math.max(4, k * 0.075);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
          if (isVibe) {
            ctx.strokeStyle = '#5ef2ff'; ctx.lineWidth = Math.max(2, k * 0.032);
            ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 48;
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
            if (YY.VibeArt) {
              ctx.setLineDash([]); ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < 5; i++) {
                const u = (i + .5) / 5, gx = a[0] + (c[0] - a[0]) * u, gy = a[1] + Math.sin(t * 6 + i * 1.4) * k * .035;
                YY.VibeArt.glint(ctx, gx, gy, k * (.06 + .022 * Math.sin(t * 5 + i * 1.7)), i % 2 ? '#5ef2ff' : '#e9fcff');
              }
              ctx.globalCompositeOperation = 'source-over';
            }
          }
          ctx.restore();
          tag(R, ctx, (isVibe ? '电波网 ' : '糖网 ') + b.tangqiu.toFixed(0) + 's', 0, C.NET_H + 0.4, isVibe ? '#5ef2ff' : '#ff6fae', 0.9);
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
          case 'star': { // 夜空记事星点：十字星芒 + 呼吸辉光 + 闪烁
            const [X, Y] = W(R, e.x, e.y), tw = 0.5 + 0.5 * Math.sin(t * 4 + e.id * 1.7), r = k * (0.09 + 0.03 * tw);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const halo = ctx.createRadialGradient(X, Y, 0, X, Y, r * (2.6 + tw));
            halo.addColorStop(0, `rgba(255,240,170,${0.55 + 0.3 * tw})`); halo.addColorStop(0.45, 'rgba(255,210,110,0.18)'); halo.addColorStop(1, 'rgba(255,190,90,0)');
            ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(X, Y, r * (2.6 + tw), 0, TAU); ctx.fill();
            // 十字光针
            ctx.strokeStyle = `rgba(255,248,214,${0.55 + 0.4 * tw})`; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, k * 0.016);
            for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2, len = r * (1.9 + 0.9 * tw); ctx.beginPath(); ctx.moveTo(X - Math.cos(a) * len, Y - Math.sin(a) * len); ctx.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len); ctx.stroke(); }
            ctx.fillStyle = `rgba(255,236,150,${0.85 + 0.15 * tw})`; star(ctx, X, Y, r, 4, 0.35); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(X, Y, Math.max(1, r * 0.22), 0, TAU); ctx.fill();
            ctx.restore();
            break;
          }
          case 'clone': {
            if (!p) break;
            cloneDraw(R, ctx, m, p, e, t);
            timer(R, ctx, e.x, (e.y || 0) + 2.3, 0.15, e.t / (e.T || 8), HOLO);
            tag(R, ctx, '复制体 ' + Math.ceil(e.t) + 's', e.x, (e.y || 0) + 2.68, HOLO, 0.85);
            break;
          }
          case 'cloneFx': { // 复制体出现 / 击球 / 消失：扫描光柱 + 散开的 0/1 + 扩散环
            const life = e.hit ? 0.35 : 0.6, u = 1 - clamp(e.t / life, 0, 1), [X] = W(R, e.x, 0), top = R.sy((e.y || 0) + 2.3), bot = R.sy(e.y || 0);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const w = k * (e.hit ? 0.25 : 0.5) * (e.out ? 1 - u * 0.8 : 0.4 + u * 0.6);
            const gr = ctx.createLinearGradient(X - w, 0, X + w, 0); gr.addColorStop(0, 'rgba(95,184,255,0)'); gr.addColorStop(.5, `rgba(180,230,255,${0.45 * (1 - u)})`); gr.addColorStop(1, 'rgba(95,184,255,0)');
            ctx.fillStyle = gr; ctx.fillRect(X - w, top, w * 2, bot - top);
            // 光柱内的扫描横条
            for (let i = 0; i < 5; i++) { const yy = top + ((t * 2.2 + i / 5) % 1) * (bot - top); ctx.fillStyle = `rgba(220,245,255,${0.35 * (1 - u)})`; ctx.fillRect(X - w * 0.8, yy, w * 1.6, Math.max(1.5, k * 0.02)); }
            // 地面扩散环
            ctx.strokeStyle = `rgba(180,230,255,${0.8 * (1 - u)})`; ctx.lineWidth = Math.max(1.6, k * 0.03);
            ctx.beginPath(); ctx.ellipse(X, bot, k * (0.2 + (1 - u) * 0.55), k * (0.06 + (1 - u) * 0.16), 0, 0, TAU); ctx.stroke();
            // 散开的 0 / 1
            ctx.font = font(R, Math.max(9, k * 0.1), 800); ctx.textAlign = 'center'; ctx.fillStyle = `rgba(200,240,255,${1 - u})`;
            for (let i = 0; i < 10; i++) { const hx = (hash(e.id, i) - 0.5) * k * 1.3, hy = bot - hash(i, e.id) * (bot - top) - u * k * 0.6; ctx.fillText(i % 2 ? '1' : '0', X + hx, hy); }
            ctx.restore();
            break;
          }
          case 'relayArc': { // 接力协议：传球光束 + 到达点准星 + 沿途光点
            const fade = clamp(e.t / 0.3, 0, 1), col = colOf('jieli'), n = e.pts.length;
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            if (n > 1) {
              const P = e.pts.map(q => W(R, q[0], q[1]));
              if(e.link&&e.age<.22){
                const start=W(R,e.link.x,e.link.y);
                ctx.save();ctx.globalAlpha*=1-e.age/.22;ctx.strokeStyle=col;ctx.lineWidth=2.5;
                ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...P[0]);ctx.stroke();ctx.restore();
              }
              // 宽光束底衬
              const a = P[0], b = P[n - 1], beam = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
              beam.addColorStop(0, `rgba(79,224,255,${0.10 * fade})`); beam.addColorStop(1, `rgba(79,224,255,${0.42 * fade})`);
              ctx.strokeStyle = beam; ctx.lineWidth = Math.max(5, k * 0.11);
              ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
              // 亮芯 + 流动虚线
              ctx.strokeStyle = col; ctx.globalAlpha = 0.85 * fade; ctx.lineWidth = Math.max(2, k * 0.03); ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 45;
              ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); ctx.setLineDash([]);
              // 沿路线滑向到达点的光点
              ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < 3; i++) {
                const u = (t * 1.3 + i / 3) % 1, pos = u * (n - 1), j = Math.min(Math.floor(pos), n - 2);
                const x = P[j][0] + (P[j + 1][0] - P[j][0]) * (pos - j), y = P[j][1] + (P[j + 1][1] - P[j][1]) * (pos - j);
                ctx.fillStyle = `rgba(200,245,255,${Math.sin(Math.PI * u) * fade})`;
                ctx.beginPath(); ctx.arc(x, y, Math.max(2, k * 0.045), 0, TAU); ctx.fill();
              }
              ctx.globalCompositeOperation = 'source-over';
            }
            const [X, Y] = W(R, e.x, e.y), pu = 0.5 + 0.5 * Math.sin(t * 10);
            ctx.globalAlpha = fade;
            // 到达点：旋转准星 + 呼吸环
            ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 1.6);
            ctx.strokeStyle = col; ctx.lineWidth = 2.5;
            for (let i = 0; i < 4; i++) { ctx.rotate(TAU / 4); ctx.beginPath(); ctx.arc(0, 0, k * (0.2 + 0.05 * pu), 0, 0.9); ctx.stroke(); }
            ctx.restore();
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(X - k * .32, Y); ctx.lineTo(X - k * .13, Y); ctx.moveTo(X + k * .13, Y); ctx.lineTo(X + k * .32, Y); ctx.moveTo(X, Y - k * .32); ctx.lineTo(X, Y - k * .13); ctx.moveTo(X, Y + k * .13); ctx.lineTo(X, Y + k * .32); ctx.stroke();
            ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, Y, Math.max(2, k * 0.035), 0, TAU); ctx.fill();
            ctx.restore();
            if (viewers(o).includes(e.o)) tag(R, ctx, e.high ? (e.to === 'self' ? '自垫 · 准备击球' : '起跳扣杀点') : '快传到位 · 击球', e.x, e.y + 0.5, col, 0.95 * fade);
            break;
          }
          case 'wind': {
            const angle=Math.sign(e.push)*(R.mirror?-1:1)>0?0:Math.PI;
            const tempest=!!R.lookOf?.(m,e.o)?.tempest&&!!YY.TempestArt;
            (tempest?YY.TempestArt.windField:windField)(ctx,{x:R.sx(e.x),y:R.sy(e.y),k},angle,e,t,R.quality&&!R.reducedEffects?5:2);break;
          }
          case 'gust': {
            const tempest=!!R.lookOf?.(m,e.o)?.tempest&&!!YY.TempestArt;
            (tempest?YY.TempestArt.windImpact:windImpact)(ctx,{x:R.sx(e.x),y:R.sy(e.y),k},e);break;
          }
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
            if(R.lookOf(m,e.o)?.prism&&YY.PrismArt)YY.PrismArt.reflector(ctx,X,Y,k,r,e,t,hot,String(idx+1),e.n,2,font(R,Math.max(10,k*.2),900));
            else FX.prism(ctx,X,Y,k,r,e,t,hot,String(idx+1),e.n,2,font(R,Math.max(10,k*.2),900));
            if(e.n>0&&idx===mine.length-1){const target=-p.side*(e.target??4.2);floorOval(R,ctx,target,.42,'rgba(255,170,100,.08)','rgba(255,185,130,.65)',1.4);tag(R,ctx,e.slide>0?'移板途中':e.age<(e.warm??.45)?'反射板 · 准备中':'定点回球 · '+e.n+'次',e.x,e.y+.65,c,.85*opacity);}
            ctx.restore();
            break;
          }
          case 'shards': {
            const u = clamp(e.t / 0.6, 0, 1), [SX, SY] = W(R, e.x, e.y), fine = R.quality && !R.reducedEffects;
            // 中心闪光 + 扩散光环
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const fl = ctx.createRadialGradient(SX, SY, 0, SX, SY, k * (0.5 + u * 0.5));
            fl.addColorStop(0, `rgba(255,255,255,${0.85 * u})`); fl.addColorStop(0.4, `rgba(255,206,140,${0.45 * u})`); fl.addColorStop(1, 'rgba(255,150,80,0)');
            ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(SX, SY, k * (0.5 + u * 0.5), 0, TAU); ctx.fill();
            ctx.strokeStyle = `rgba(255,226,180,${0.8 * u})`; ctx.lineWidth = Math.max(1.4, k * 0.035 * u);
            ctx.beginPath(); ctx.arc(SX, SY, k * (0.16 + (1 - u) * 0.62), 0, TAU); ctx.stroke();
            ctx.restore();
            const n = fine ? 12 : 9;
            for (let i = 0; i < n; i++) {
              const a = i / n * TAU + e.id, d = (0.6 - e.t) * 1.8, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d);
              ctx.save(); ctx.translate(X, Y); ctx.rotate(a + t * 6);
              // 拖尾
              ctx.fillStyle = `rgba(255,196,130,${0.4 * u})`; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-11, 0); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
              ctx.fillStyle = i % 2 ? `rgba(255,216,196,${u})` : `rgba(255,150,80,${u})`;
              ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(3, 0); ctx.lineTo(0, 5); ctx.lineTo(-3, 0); ctx.fill();
              ctx.fillStyle = `rgba(255,255,255,${0.8 * u})`; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(1.4, -1.2); ctx.lineTo(0, 0); ctx.lineTo(-1.4, -1.2); ctx.fill();
              ctx.restore();
            }
            if (e.n) { const [X, Y] = W(R, e.x, e.y + .45 + (0.6 - e.t) * .6); ctx.save(); ctx.globalAlpha = u; ctx.font = font(R, Math.max(12, k * .2), 900); ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#3a1206'; ctx.strokeText('储能 ×' + e.n, X, Y); ctx.fillStyle = '#ffd9a0'; ctx.fillText('储能 ×' + e.n, X, Y); ctx.restore(); }
            break;
          }
          case 'whirl': {
            const tempest=!!R.lookOf?.(m,e.o)?.tempest&&!!YY.TempestArt;
            (tempest?YY.TempestArt.windCast:windCast)(ctx,e,p,(x,y)=>({x:R.sx(x),y:R.sy(y),k}));break;
          }
          case 'chips': { // 押注筹码：桌面光晕 + 落下冲击环 + 赔率牌
            FX.chipsArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,R.quality&&!R.reducedEffects);break;
          }
          case 'jail': { // 负债入狱：铁栏“哐”地落下，再慢慢散去
            if (!p) break;
            FX.jailArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,p,R.quality&&!R.reducedEffects);
            break;
          }
          case 'moon': {
            const oc=s.ctl?.k==='orbit'&&s.ctl.o===e.o?s.ctl:null;
            const project=(x,y)=>({x:R.sx(x),y:R.sy(y),k});
            const x=oc?.cx??e.x,y=oc?.cy??e.y;
            const label=moonArt(ctx,project(x,y),e,t,oc,{m,project,viewer:R.teacherViewer});
            tag(R,ctx,label,x,y+(oc?1.05:.63),'#fff0a8',.95);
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
            const fine = R.quality && !R.reducedEffects;
            if (R.lookOf?.(m, e.o)?.tempest && YY.TempestArt) {
              YY.TempestArt.gale(ctx, (x, y, z) => { const q = R.P(x, y, z); return { x: q[0], y: q[1], k }; }, e, t, fine, HW, 15);
              break;
            }
            const u = clamp(e.t / 0.6, 0, 1) * clamp(e.age / 0.3, 0, 1), d = Math.sign(e.w) || 1;
            const count = fine ? 14 : 6;
            ctx.save(); ctx.lineCap = 'round';
            // 长短不一的风线：头尾渐隐，顺风方向滑过整个场地
            for (let i = 0; i < count; i++) {
              const y = 0.45 + ((i * 0.613) % 1) * 4.4, z = -HW + ((i * 1.137) % 1) * HW * 2;
              const len = 1.1 + 1.3 * hash(i, 5), speed = 3.6 + 2.2 * hash(i, 9);
              const x = -7.5 + (((t * speed * d + i * 1.93) % 15) + 15) % 15;
              const a = R.P(x, y, z), b = R.P(x - d * len, y + Math.sin(t * 2.6 + i) * 0.10, z);
              const rgb = WIND_RGB[i % 3];
              const fade = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
              fade.addColorStop(0, `rgba(${rgb},${0.62 * u})`); fade.addColorStop(1, `rgba(${rgb},0)`);
              ctx.strokeStyle = fade; ctx.lineWidth = Math.max(1.4, k * 0.022 * (0.7 + 0.6 * hash(i, 3)));
              ctx.beginPath(); ctx.moveTo(a[0], a[1]);
              ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - k * 0.05 * Math.sin(t * 3 + i), b[0], b[1]); ctx.stroke();
            }
            // 顺风飘过的絮屑
            if (fine) for (let i = 0; i < 9; i++) {
              const y = 0.6 + hash(i, 21) * 4.0, z = -HW + hash(i, 31) * HW * 2;
              const x = -7.5 + (((t * (2.6 + 1.8 * hash(i, 41)) * d + i * 2.37) % 15) + 15) % 15;
              const q = R.P(x, y + Math.sin(t * 2 + i) * 0.12, z);
              windMote(ctx, q[0], q[1], k * (0.05 + 0.035 * hash(i, 51)), t * 2 + i, WIND_RGB[i % 3], 0.6 * u, Math.cos(t * 5 + i));
            }
            ctx.restore();
            break;
          }
          case 'gateFlash': {const [x,y]=W(R,e.x,e.y);FX.gateBurst(ctx,x,y,k,e,Math.atan2(-e.vy,e.vx*(R.mirror?-1:1)));break;}
          case 'pole': { const forge=R.lookOf(m,p.idx)?.forge; // 伸缩长拍（丁丁）：拉丝金属碳杆 + 发光翡翠伸缩节环 + 伸展流光
            const opt=R.charOpts(p,m),pose=opt.pose||YY.charPose(p,R.time,opt),head=opt.mechanical?.head||[e.x,e.y], [HX, HY] = W(R, p.x + p.dir * pose.W[0], p.y + pose.W[1]), [X, Y] = W(R, head[0], head[1]), ang = Math.atan2(Y - HY, X - HX);
            const len = Math.hypot(X - HX, Y - HY), ux = Math.cos(ang), uy = Math.sin(ang), fine = R.quality && !R.reducedEffects;
            if(forge){
              const [hx,hy]=W(R,p.x+p.dir*pose.hd[0],p.y+pose.hd[1]);
              YY.ForgeArt.pole(ctx,{x:HX,y:HY,k},{x:X,y:Y,k},{x:hx,y:hy,k},e,m.time,fine);
              if(e.ph===0&&o?.landHint?.includes(e.o))tag(R,ctx,'再按：拍头击球',e.x,e.y+.45,'#ffcf7e',.9);
              break;
            }
            ctx.save(); ctx.lineCap = 'round';
            // 外发光：整根杆的翡翠辉光
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const eg = ctx.createLinearGradient(HX, HY, X, Y);
            eg.addColorStop(0, 'rgba(47,211,138,0.10)'); eg.addColorStop(1, 'rgba(120,255,200,0.42)');
            ctx.strokeStyle = eg; ctx.lineWidth = Math.max(9, k * 0.15); ctx.beginPath(); ctx.moveTo(HX, HY); ctx.lineTo(X, Y); ctx.stroke();
            ctx.restore();
            // 逐节变细的套管：越靠近拍头越细，像真实伸缩杆
            const N = 4;
            for (let i = 0; i < N; i++) {
              const u0 = i / N, u1 = (i + 1) / N, w = Math.max(2.4, k * 0.062) * (1 - i * 0.14);
              const x0 = HX + (X - HX) * u0, y0 = HY + (Y - HY) * u0, x1 = HX + (X - HX) * u1, y1 = HY + (Y - HY) * u1;
              const sg = ctx.createLinearGradient(x0, y0, x1, y1);
              sg.addColorStop(0, '#1d6f52'); sg.addColorStop(0.5, '#3fe09c'); sg.addColorStop(1, '#b9ffe0');
              ctx.strokeStyle = sg; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
              // 拉丝高光：沿杆的一条细亮线
              ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, w * 0.22);
              ctx.beginPath(); ctx.moveTo(x0 - uy * w * 0.22, y0 + ux * w * 0.22); ctx.lineTo(x1 - uy * w * 0.22, y1 + ux * w * 0.22); ctx.stroke();
            }
            // 伸缩节环：每一节接口处的翡翠环 + 高光点
            for (let i = 1; i < N; i++) {
              const u = i / N, x = HX + (X - HX) * u, y = HY + (Y - HY) * u, rw = Math.max(4, k * 0.07) * (1 - i * 0.1);
              ctx.strokeStyle = '#0f4a36'; ctx.lineWidth = rw * 1.5; ctx.beginPath(); ctx.moveTo(x - uy * rw, y + ux * rw); ctx.lineTo(x + uy * rw, y - ux * rw); ctx.stroke();
              ctx.strokeStyle = '#7dffcf'; ctx.lineWidth = rw; ctx.beginPath(); ctx.moveTo(x - uy * rw, y + ux * rw); ctx.lineTo(x + uy * rw, y - ux * rw); ctx.stroke();
              ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, k * 0.024), 0, TAU); ctx.fill();
            }
            // 沿杆流动的伸展流光：表示"正在伸出"
            if (fine) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < 3; i++) {
                const u = (t * 1.4 + i / 3) % 1, x = HX + (X - HX) * u, y = HY + (Y - HY) * u, a = Math.sin(Math.PI * u);
                ctx.fillStyle = `rgba(200,255,232,${0.9 * a})`;
                ctx.beginPath(); ctx.ellipse(x, y, Math.max(3, k * 0.07), Math.max(1.4, k * 0.025), ang, 0, TAU); ctx.fill();
              }
              ctx.restore();
            }
            ctx.restore();
            racketHead(ctx, X, Y, ang, k, e.ph === 1 ? '#ffffff' : c, e.ph === 1);
            // 拍头击球时的冲击星芒
            if (e.ph === 1) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#eafff6'; ctx.lineCap = 'round';
              for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 3, r0 = k * 0.2, r1 = k * (0.32 + 0.06 * Math.sin(t * 14 + i)); ctx.lineWidth = Math.max(1.4, k * 0.028); ctx.beginPath(); ctx.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0); ctx.lineTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1); ctx.stroke(); }
              ctx.restore();
            }
            if (e.ph === 0 && (o && o.landHint || []).includes(e.o)) tag(R, ctx, '再按：拍头击球', e.x, e.y + 0.45, c, 0.9);
            break;
          }
          case 'fossilImpact': {const [x,y]=W(R,e.x,e.y);YY.SkillFX.fossilImpact(ctx,x,y,k,Math.atan2(-e.dy,R.mirror?-e.dx:e.dx),e);break;}
          case 'spinImpact': case 'cinnabarMark': {const [x,y]=W(R,e.x,e.y);FX.impact(ctx,e,x,y,k);break;}
          case 'spin': break; // Drawn in the player's hand with the posed wrist.
          case 'reel':drawReel(R,ctx,m,e,p);break;
          case 'yoyo': {
            const opt=R.charOpts(p,m),pose=opt.pose||YY.charPose(p,R.time,opt);
            const [HX,HY]=W(R,p.x+p.dir*pose.W2[0],p.y+pose.W2[1]),[X,Y]=W(R,e.x,e.y),carry=e.ph===3,fine=R.quality&&!R.reducedEffects;
            if(R.lookOf(m,p.idx)?.forge){
              const [hx,hy]=W(R,p.x+p.dir*pose.hd[0],p.y+pose.hd[1]);
              YY.ForgeArt.wheel(ctx,{x:HX,y:HY,k},{x:X,y:Y,k},{x:hx,y:hy,k},e,m.time,fine);
              if(!e.released&&o?.landHint?.includes(e.o))tag(R,ctx,carry?'金窗再按 · 张弦弹射':e.ph<2?'飞轮守点 · 再按召回':'回收中',e.x,e.y+.65,'#ffcf7e',.85);
              break;
            }
            const len=Math.hypot(X-HX,Y-HY),ang=Math.atan2(Y-HY,X-HX),r=k*.28;
            // 回收光链：链条由一串小环组成，随相位改变松紧
            ctx.save();ctx.lineCap='round';
            const sag=carry?0:k*.23,mx=(HX+X)/2,my=(HY+Y)/2+sag;
            ctx.strokeStyle=carry?'#efd499':'#97cdbd';ctx.lineWidth=carry?1.8:1;
            ctx.beginPath();ctx.moveTo(HX,HY);ctx.quadraticCurveTo(mx,my,X,Y);ctx.stroke();
            if(fine){
              // 链节
              for(let i=1;i<8;i++){const u=i/8,qx=(1-u)*(1-u)*HX+2*(1-u)*u*mx+u*u*X,qy=(1-u)*(1-u)*HY+2*(1-u)*u*my+u*u*Y;
                ctx.fillStyle=carry?'#ffe9b0':'#c9f2e4';ctx.beginPath();ctx.arc(qx,qy,Math.max(1.4,k*.02),0,TAU);ctx.fill();}
              // 沿链流动的能量点
              ctx.globalCompositeOperation='lighter';
              for(let i=0;i<2;i++){const u=(t*1.3+i/2)%1,qx=(1-u)*(1-u)*HX+2*(1-u)*u*mx+u*u*X,qy=(1-u)*(1-u)*HY+2*(1-u)*u*my+u*u*Y;
                ctx.fillStyle=carry?`rgba(255,236,170,${Math.sin(Math.PI*u)})`:`rgba(180,255,226,${Math.sin(Math.PI*u)})`;
                ctx.beginPath();ctx.arc(qx,qy,Math.max(2,k*.035),0,TAU);ctx.fill();}
            }
            ctx.restore();
            // 飞轮光晕：相位越接近张弦越亮
            ctx.save();ctx.globalCompositeOperation='lighter';
            const glow=ctx.createRadialGradient(X,Y,r*.4,X,Y,r*(carry?2.4:1.7));
            glow.addColorStop(0,carry?'rgba(255,233,167,0.55)':'rgba(150,255,214,0.32)');glow.addColorStop(1,'rgba(120,240,200,0)');
            ctx.fillStyle=glow;ctx.beginPath();ctx.arc(X,Y,r*(carry?2.4:1.7),0,TAU);ctx.fill();
            // 旋转残影弧
            const spin=e.spin||e.age*14;
            ctx.lineCap='round';
            for(let i=0;i<3;i++){const a0=spin*1+i*TAU/3;ctx.strokeStyle=carry?`rgba(255,220,140,${.34})`:`rgba(150,255,214,${.30})`;
              ctx.lineWidth=Math.max(1.4,k*.03);ctx.beginPath();ctx.arc(X,Y,r*(1.28+i*.14),a0,a0+1.5);ctx.stroke();}
            ctx.restore();
            YY.CharacterArt.flywheel(ctx,X,Y,r,spin,e.ph,e.charge||0);
            // 张弦时的蓄力光针
            if(carry){
              ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle='#fff3c8';ctx.lineCap='round';
              const ch=e.charge||0;
              for(let i=0;i<4;i++){const a=i*TAU/4+spin*.3,r0=r*1.5,r1=r*(1.8+ch*.9);
                ctx.lineWidth=Math.max(1.2,k*.026);ctx.beginPath();ctx.moveTo(X+Math.cos(a)*r0,Y+Math.sin(a)*r0);ctx.lineTo(X+Math.cos(a)*r1,Y+Math.sin(a)*r1);ctx.stroke();}
              ctx.restore();
            }
            if(!e.released&&(o?.landHint||[]).includes(e.o))tag(R,ctx,carry?'金窗再按 · 张弦弹射':e.ph<2?'飞轮守点 · 再按召回':'回收中',e.x,e.y+.65,c,.85);break;
          }
          case 'atelier': {
            const [X,Y]=W(R,e.x,e.y);
            if(e.sid==='youyou'&&R.lookOf(m,e.o)?.forge){
              YY.ForgeArt.clutch(ctx,{x:X,y:Y,k},e,R.quality&&!R.reducedEffects);
              break;
            }
            if(e.lift){YY.SkillFX.ribbonLift(ctx,X,Y,k,e.age);break;}
            if(e.sid==='jiewang'&&!e.burst)break;
            YY.CharacterArt.burst(ctx,X,Y,k*.8,e.age,e.sid,R.quality);
            if(R.lookOf(m,e.o)?.vibe&&YY.VibeArt&&(e.sid==='tangqiu'||e.sid==='hongxian'||e.sid==='jiewang')){
              const u=clamp(e.age/.38,0,1),rad=k*(.25+.75*u);
              ctx.save();ctx.globalAlpha*=(1-u)*.9;
              ctx.strokeStyle='#ff4fd8';ctx.lineWidth=Math.max(2,k*.04);ctx.beginPath();ctx.arc(X,Y,rad,0,TAU);ctx.stroke();
              ctx.strokeStyle='#5ef2ff';ctx.lineWidth=Math.max(1.4,k*.024);ctx.beginPath();ctx.arc(X,Y,rad*.72,0,TAU);ctx.stroke();
              YY.VibeArt.bolt(ctx,X+rad*.55,Y-rad*.45,k*.16*(1-u*.4),u*.8,'#5ef2ff');
              YY.VibeArt.bow(ctx,X-rad*.5,Y-rad*.35,k*.15*(1-u*.4),-u*.6,'#ff4fd8');
              YY.VibeArt.wave(ctx,X,Y+rad*.95,k*.34,t,(1-u)*.85,'#5ef2ff');
              for(let i=0;i<4;i++){
                const a=i*TAU/4+u*1.8,sr=rad*(.82+.16*i);
                YY.VibeArt.shard(ctx,X+Math.cos(a)*sr,Y+Math.sin(a)*sr*.72,k*.11*(1-u*.35),a+u*1.5,(1-u)*.72,i%2?'#5ef2ff':'#ff4fd8');
              }
              YY.VibeArt.glint(ctx,X-rad*.84,Y+rad*.08,k*.1*(1-u),'#e9fcff');
              ctx.restore();
            }
            if(e.sid==='tangqiu'&&e.to!=null){const [TX,TY]=W(R,e.to,.12);ctx.save();ctx.globalAlpha*=clamp(e.t/.3,0,1)*.7;YY.CharacterArt.ribbon(ctx,[X,Y],[TX,TY],t,k*.045);ctx.restore();}
            break;
          }
          case 'wokArc': { // 回锅再炒：抛物火线 + 回卷的锅气
            const fade = clamp(e.t / 0.4, 0, 1), pts = e.pts, n = pts.length;
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            if (n > 1) {
              const P = pts.map(q => W(R, q[0], q[1]));
              // 宽火带底衬
              const a = P[0], b = P[n - 1], band = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
              band.addColorStop(0, `rgba(255,106,61,${0.22 * fade})`); band.addColorStop(1, `rgba(255,190,110,${0.52 * fade})`);
              ctx.strokeStyle = band; ctx.lineWidth = Math.max(6, k * 0.15);
              ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
              // 亮芯 + 流动虚线
              ctx.strokeStyle = `rgba(255,236,200,${0.85 * fade})`; ctx.lineWidth = Math.max(2, k * 0.035);
              ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 50;
              ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
              ctx.setLineDash([]);
              // 沿弧线回卷的锅气火星
              for (let i = 0; i < 5; i++) {
                const u = 1 - (t * 0.9 + i / 5) % 1, pos = u * (n - 1), j = Math.min(Math.floor(pos), n - 2);
                const x = P[j][0] + (P[j + 1][0] - P[j][0]) * (pos - j), y = P[j][1] + (P[j + 1][1] - P[j][1]) * (pos - j);
                ctx.globalAlpha = Math.sin(Math.PI * u) * fade;
                ctx.fillStyle = i % 2 ? '#ffd08a' : '#ff8a4a';
                ctx.beginPath(); ctx.arc(x, y - Math.sin(Math.PI * u) * k * 0.12, Math.max(2.2, k * 0.06), 0, TAU); ctx.fill();
              }
            }
            ctx.restore();
            break;
          }
          case 'crumbs': { // 包子皮碎开：面皮碎屑 + 肉馅 + 芝麻 + 蒸汽
            const u = 1 - clamp(e.t / 0.7, 0, 1), [X, Y] = W(R, e.x, e.y), fine = R.quality && !R.reducedEffects;
            ctx.save(); ctx.globalAlpha = 1 - u;
            // 中心蒸汽闪光
            const fl = ctx.createRadialGradient(X, Y, 0, X, Y, k * (0.45 + u * 0.4));
            fl.addColorStop(0, `rgba(255,255,255,${0.85 * (1 - u)})`); fl.addColorStop(0.45, `rgba(255,232,200,${0.42 * (1 - u)})`); fl.addColorStop(1, 'rgba(255,214,170,0)');
            ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(X, Y, k * (0.45 + u * 0.4), 0, TAU); ctx.fill();
            const n = fine ? 13 : 8;
            for (let i = 0; i < n; i++) {
              const a = i / n * TAU + e.id, sp = 0.6 + 0.6 * hash(i, 4), d = k * (0.15 + u * 0.75) * sp;
              const px = X + Math.cos(a) * d, py = Y + Math.sin(a) * d * 0.8 + u * u * k * 0.55, rot = a + u * 6;
              // 面皮碎屑（带焦边）或肉馅粒
              if (i % 3 === 2) { ctx.fillStyle = '#c9724a'; ctx.beginPath(); ctx.arc(px, py, Math.max(1.6, k * 0.04), 0, TAU); ctx.fill(); }
              else {
                ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
                const sz = k * (0.06 + 0.03 * hash(i, 9));
                ctx.fillStyle = i % 2 ? '#fff4e0' : '#f0d6ae';
                ctx.beginPath(); ctx.moveTo(-sz, -sz * 0.5); ctx.lineTo(sz * 0.8, -sz * 0.7); ctx.lineTo(sz, sz * 0.4); ctx.lineTo(-sz * 0.6, sz * 0.7); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = '#c49460'; ctx.lineWidth = 1; ctx.stroke();
                ctx.restore();
              }
            }
            // 飘散的芝麻
            if (fine) for (let i = 0; i < 6; i++) {
              const a = i / 6 * TAU + e.id * 2, d = k * (0.1 + u * 0.5);
              ctx.fillStyle = '#3a2a1c';
              ctx.beginPath(); ctx.ellipse(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.7 - u * k * 0.2, Math.max(1, k * 0.016), Math.max(1, k * 0.01), a, 0, TAU); ctx.fill();
            }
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
          case 'splash': { // 水花（沧澜）
            const tide = !!R.lookOf?.(m, e.o)?.tide && !!YY.TideArt;
            (tide ? YY.TideArt.splash : splashArt)(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,R.quality&&!R.reducedEffects,false);
            break;
          }
          case 'coins': { // 套牢 / 购入变卖：金币四散
            FX.coinsArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,R.quality&&!R.reducedEffects);
            break;
          }
          case 'afterimg': ghostOf(R, ctx, m, p, e.x, e.y, clamp(e.t / 0.5, 0, 1) * 0.5, '#ffb347'); break;
          case 'vine': { // 荡藤（猴子）：绞股活藤 + 高光叶簇 + 节点卷须 + 缠藤握把
            const [AX, AY] = W(R, e.x, e.y), cut = !!e.cut || !(p.buff && p.buff.vine > 0);
            const hx = cut ? e.x : p.x, hy = cut ? e.y - 1.2 * clamp(e.t / 0.35, 0, 1) : p.y + 1.9, [HX, HY] = W(R, hx, hy);
            const mx = (AX + HX) / 2 + Math.sin(t * 7) * 4, my = (AY + HY) / 2, fine = R.quality && !R.reducedEffects;
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            // 藤上柔光
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const vg = ctx.createLinearGradient(AX, AY, HX, HY);
            vg.addColorStop(0, 'rgba(160,255,110,0.34)'); vg.addColorStop(1, 'rgba(120,230,90,0.10)');
            ctx.strokeStyle = vg; ctx.lineWidth = Math.max(9, k * 0.16);
            ctx.beginPath(); ctx.moveTo(AX, AY); ctx.quadraticCurveTo(mx, my, HX, HY); ctx.stroke();
            ctx.restore();
            // 双层编织藤蔓主茎（深林影 + 翠绿活茎 + 嫩芽高光）
            ctx.strokeStyle = '#2c5922'; ctx.lineWidth = Math.max(4.5, k * 0.072);
            ctx.beginPath(); ctx.moveTo(AX, AY - k * 1.2); ctx.lineTo(AX, AY); ctx.quadraticCurveTo(mx, my, HX, HY); ctx.stroke();
            ctx.strokeStyle = '#6ec94b'; ctx.lineWidth = Math.max(2.6, k * 0.044); ctx.stroke();
            ctx.strokeStyle = '#c4ff8a'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(AX, AY); ctx.quadraticCurveTo(mx - 2, my, HX, HY); ctx.stroke();
            // 绞股：两条绕主茎螺旋的细藤
            if (fine) {
              ctx.strokeStyle = 'rgba(214,255,150,0.75)'; ctx.lineWidth = Math.max(1.1, k * 0.016);
              for (const phase of [0, Math.PI]) {
                ctx.beginPath();
                for (let i = 0; i <= 22; i++) {
                  const u = i / 22, bx = (1 - u) * (1 - u) * AX + 2 * (1 - u) * u * mx + u * u * HX, by = (1 - u) * (1 - u) * AY + 2 * (1 - u) * u * my + u * u * HY;
                  const w = Math.sin(u * 16 + phase - t * 4) * k * 0.034;
                  i ? ctx.lineTo(bx + w, by - w * 0.4) : ctx.moveTo(bx + w, by - w * 0.4);
                }
                ctx.stroke();
              }
            }
            // 顶部缠结节点与沿藤交错叶片
            ctx.fillStyle = '#4c7c32'; ctx.beginPath(); ctx.arc(AX, AY, Math.max(4, k * 0.07), 0, TAU); ctx.fill();
            ctx.fillStyle = '#8ce862'; ctx.beginPath(); ctx.arc(AX - k * 0.02, AY - k * 0.02, Math.max(1.6, k * 0.03), 0, TAU); ctx.fill();
            for (let i = 1; i <= 5; i++) {
              const u = i / 6, qx = (1 - u) * (1 - u) * AX + 2 * (1 - u) * u * mx + u * u * HX, qy = (1 - u) * (1 - u) * AY + 2 * (1 - u) * u * my + u * u * HY, side = i % 2 ? 1 : -1;
              ctx.save(); ctx.translate(qx, qy); ctx.rotate(side * 0.65 + Math.sin(t * 4 + i) * 0.12);
              ctx.fillStyle = i % 2 ? '#8ce862' : '#5bb842'; ctx.strokeStyle = '#d4ff9c'; ctx.lineWidth = 0.8;
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(side * k * 0.09, -k * 0.055, side * k * 0.16, 0); ctx.quadraticCurveTo(side * k * 0.08, k * 0.055, 0, 0); ctx.fill(); ctx.stroke();
              // 叶脉
              ctx.strokeStyle = 'rgba(60,120,40,0.7)'; ctx.lineWidth = 0.7;
              ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(side * k * 0.13, 0); ctx.stroke();
              ctx.restore();
            }
            // 手握处的缠藤圈
            if (!cut) {
              ctx.strokeStyle = '#2c5922'; ctx.lineWidth = Math.max(3, k * 0.05);
              for (let i = 0; i < 3; i++) { const a = i * 1.1 + t * 2; ctx.beginPath(); ctx.arc(HX, HY, Math.max(4, k * 0.06), a, a + 1.5); ctx.stroke(); }
              ctx.strokeStyle = '#b6ff86'; ctx.lineWidth = Math.max(1.2, k * 0.02);
              for (let i = 0; i < 3; i++) { const a = i * 1.1 + t * 2; ctx.beginPath(); ctx.arc(HX, HY, Math.max(4, k * 0.06), a, a + 1.5); ctx.stroke(); }
            }
            // 沿藤流动的生机光点
            if (fine) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < 3; i++) {
                const u = 1 - (t * 0.9 + i / 3) % 1, bx = (1 - u) * (1 - u) * AX + 2 * (1 - u) * u * mx + u * u * HX, by = (1 - u) * (1 - u) * AY + 2 * (1 - u) * u * my + u * u * HY;
                ctx.fillStyle = `rgba(220,255,160,${0.9 * Math.sin(Math.PI * u)})`;
                ctx.beginPath(); ctx.arc(bx, by, Math.max(1.6, k * 0.028), 0, TAU); ctx.fill();
              }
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
          case 'bunFly': { // 飞行中的大肉包：旋转 + 蒸汽拖尾 + 热气
            const [X, Y] = W(R, e.x, e.y), r = k * 0.3, fine = R.quality && !R.reducedEffects;
            // 蒸汽拖尾：沿飞行反方向拉出的一串渐隐汽团
            const sp = Math.hypot(e.vx || 0, e.vy || 0) || 1, ux = -(e.vx || 0) / sp, uy = -(e.vy || 0) / sp;
            ctx.save();
            for (let i = 0; i < (fine ? 7 : 4); i++) {
              const u = i / (fine ? 7 : 4), d = r * (0.9 + u * 3.4), wob = Math.sin(t * 9 + i * 1.7) * r * 0.3 * u;
              const px = X + ux * d - uy * wob, py = Y + uy * d + ux * wob - u * r * 0.5;
              ctx.fillStyle = `rgba(255,250,240,${0.42 * (1 - u)})`;
              ctx.beginPath(); ctx.arc(px, py, r * (0.34 + u * 0.5), 0, TAU); ctx.fill();
            }
            ctx.restore();
            ctx.save(); ctx.translate(X, Y);
            bunSteam(ctx, r, t, 0.9);
            ctx.rotate(e.age * 7 * (p.dir * (R.mirror ? -1 : 1)));
            bunDraw(ctx, r);
            ctx.restore();
            if (R.parts.length < 300 && Math.random() < .5) R.add({ type: 'spark', x: e.x, y: e.y, vx: -e.vx * .1, vy: .8, life: .5, t: 0, color: '255,250,240', size: .05, g: -1, drag: 2 });
            break;
          }
          case 'wall': { // 地板开球的临时墙：砖墙 + 蒸汽管，撞过一次就碎
            const fade = clamp(e.t / 0.3, 0, 1) * clamp(e.age / 0.15, 0, 1), hit = e.hitT != null;
            ctx.save(); ctx.globalAlpha = fade * (hit ? 0.55 : 0.92);
            ctx.lineJoin = 'round';
            // 砖石纹理：错缝砌块 + 砖缝阴影
            const bricks = (a, b2, c2, d, rows, cols) => {
              for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                  const u0 = (c + (r % 2) * 0.5) / cols, u1 = Math.min(1, (c + 1 + (r % 2) * 0.5) / cols), v0 = r / rows, v1 = (r + 1) / rows;
                  if (u0 >= 1) continue;
                  const L = (u, v) => [a[0] + (d[0] - a[0]) * u + (b2[0] - a[0]) * v, a[1] + (d[1] - a[1]) * u + (b2[1] - a[1]) * v];
                  const q = [L(u0, v0), L(u1, v0), L(u1, v1), L(u0, v1)];
                  const warm = (r * 3 + c * 5) % 4;
                  ctx.fillStyle = hit ? 'rgba(255,190,130,0.16)' : ['rgba(255,168,96,0.34)', 'rgba(255,140,72,0.30)', 'rgba(255,190,120,0.30)', 'rgba(240,120,60,0.28)'][warm];
                  ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
                  ctx.strokeStyle = 'rgba(120,52,20,0.34)'; ctx.lineWidth = 1; ctx.stroke();
                }
              }
            };
            if (e.v) { // 竖墙：沿纵深立起来
              const a = R.P(e.x, 0, -HW * .7), b2 = R.P(e.x, e.y1 * .82, -HW * .7), c2 = R.P(e.x, e.y1 * .82, HW * .7), d = R.P(e.x, 0, HW * .7);
              const g = ctx.createLinearGradient(a[0], b2[1], a[0], a[1]); g.addColorStop(0, 'rgba(255,170,90,0.16)'); g.addColorStop(1, 'rgba(255,154,61,0.46)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
              bricks(a, b2, c2, d, 6, 4);
              ctx.strokeStyle = '#ffd2a0'; ctx.lineWidth = Math.max(2, k * 0.035); ctx.stroke();
              // 顶部蒸汽管：沿墙顶的一根亮管 + 冒出的热气
              ctx.strokeStyle = '#ffe9cc'; ctx.lineWidth = Math.max(3, k * 0.055); ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.stroke();
              ctx.strokeStyle = '#ffb36a'; ctx.lineWidth = Math.max(1.4, k * 0.02);
              ctx.beginPath(); ctx.moveTo(b2[0], b2[1] + 2); ctx.lineTo(c2[0], c2[1] + 2); ctx.stroke();
              for (let i = 0; i < 4; i++) {
                const u = (i + 0.5) / 4, px = b2[0] + (c2[0] - b2[0]) * u, py = b2[1] + (c2[1] - b2[1]) * u, w = (t * 0.7 + i * 0.31) % 1;
                ctx.fillStyle = `rgba(255,250,240,${0.5 * (1 - w)})`;
                ctx.beginPath(); ctx.arc(px + Math.sin(t * 3 + i) * k * 0.04, py - w * k * 0.5, k * (0.05 + w * 0.07), 0, TAU); ctx.fill();
              }
              tag(R, ctx, hit ? '后墙 · 碎了' : '后墙', e.x, e.y1 * .82 + 0.25, '#ffb36a', fade);
            } else { // 横墙：头顶的一块天花板
              const a = R.P(e.x0, e.y, -HW * .7), b2 = R.P(e.x1, e.y, -HW * .7), c2 = R.P(e.x1, e.y, HW * .7), d = R.P(e.x0, e.y, HW * .7);
              ctx.fillStyle = 'rgba(255,154,61,0.30)'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
              bricks(a, b2, c2, d, 5, 5);
              ctx.strokeStyle = '#ffd2a0'; ctx.lineWidth = Math.max(2, k * 0.035); ctx.stroke();
              tag(R, ctx, hit ? '顶墙 · 碎了' : '顶墙', e.x, e.y + 0.3, '#ffb36a', fade);
            }
            // 撞碎：飞溅的砖屑
            if (hit && e.hitT != null && m.time != null) {
              const hu = clamp((m.time - e.hitT) / 0.5, 0, 1);
              if (hu < 1) {
                const [HX, HY] = W(R, e.x, e.v ? e.y1 * 0.5 : e.y);
                ctx.save(); ctx.globalAlpha = 1 - hu;
                for (let i = 0; i < 9; i++) {
                  const a = i / 9 * TAU + e.id, d = k * (0.1 + hu * 0.75);
                  ctx.fillStyle = i % 2 ? '#ffd9a8' : '#ff9a54';
                  ctx.save(); ctx.translate(HX + Math.cos(a) * d, HY + Math.sin(a) * d * 0.7 + hu * hu * k * 0.5); ctx.rotate(a + hu * 5);
                  ctx.fillRect(-k * 0.035, -k * 0.022, k * 0.07, k * 0.044); ctx.restore();
                }
                ctx.restore();
              }
            }
            ctx.restore();
            break;
          }
          case 'steam': { // 每弹一次喷一团蒸汽：翻卷的体积汽团 + 上升热浪
            const u = 1 - clamp(e.t / 0.8, 0, 1), n = e.big ? 11 : 7, fine = R.quality && !R.reducedEffects;
            ctx.save();
            for (let i = 0; i < n; i++) {
              const a = i / n * TAU + e.id, d = u * (e.big ? 1.1 : 0.75), [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d * 0.6 + u * 0.6);
              const rad = k * (0.09 + u * 0.15) * (0.8 + 0.5 * hash(i, 5));
              const g = ctx.createRadialGradient(X - rad * 0.3, Y - rad * 0.3, 0, X, Y, rad);
              g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - u)})`); g.addColorStop(0.6, `rgba(255,236,214,${0.55 * (1 - u)})`); g.addColorStop(1, 'rgba(255,214,180,0)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, rad, 0, TAU); ctx.fill();
            }
            // 上升的热浪丝
            if (fine) {
              ctx.lineCap = 'round';
              for (let i = 0; i < 4; i++) {
                const x0 = e.x + (i - 1.5) * 0.22, w = (t * 1.3 + i * 0.27) % 1;
                const [SX, SY] = W(R, x0, e.y + u * 0.5 + w * 0.5);
                ctx.strokeStyle = `rgba(255,252,246,${0.5 * (1 - u) * Math.sin(Math.PI * w)})`; ctx.lineWidth = Math.max(1.4, k * 0.025);
                ctx.beginPath(); ctx.moveTo(SX, SY);
                ctx.bezierCurveTo(SX + k * 0.07, SY - k * 0.08, SX - k * 0.07, SY - k * 0.18, SX + Math.sin(t * 4 + i) * k * 0.04, SY - k * 0.28); ctx.stroke();
              }
            }
            ctx.restore();
            if (e.n) tag(R, ctx, '×' + e.n + ' 加速', e.x, e.y + 0.5, '#ffb36a', 1 - u);
            break;
          }
          case 'geoNode': case 'geoShards': case 'geoDash': case 'geoLineReady': case 'geoPlane': case 'geoRoute': case 'geoPulse': {
            YY.SkillFX.geometry(ctx,e,m,(x,y,z)=>{const [sx,sy]=W(R,x,y);return{x:sx,y:sy,k};},t);break;
          }
          case 'pane': { if(e.ground)break; // 冻结窗格：磨砂冰晶窗格 + 斜光冰镜反光 + 霜花边角 + 冷雾
            const h = e.half || 0.62, [X0, Y0] = W(R, e.x - h, e.y + h), [X1, Y1] = W(R, e.x + h, e.y - h);
            const x0 = Math.min(X0, X1), y0 = Math.min(Y0, Y1), w = Math.abs(X1 - X0), hh = Math.abs(Y1 - Y0), held = s.ctl && s.ctl.k === 'freeze' && s.ctl.e === e.id;
            const fade = clamp(e.t / 0.3, 0, 1) * clamp(e.age / 0.2, 0, 1), fine = R.quality && !R.reducedEffects;
            ctx.save(); ctx.globalAlpha = fade;
            // 外发光：让冰窗与背景分离
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const og = ctx.createRadialGradient(x0 + w / 2, y0 + hh / 2, Math.min(w, hh) * 0.3, x0 + w / 2, y0 + hh / 2, Math.max(w, hh) * 0.85);
            og.addColorStop(0, 'rgba(160,230,255,0.26)'); og.addColorStop(1, 'rgba(120,200,255,0)');
            ctx.fillStyle = og; ctx.fillRect(x0 - w * 0.3, y0 - hh * 0.3, w * 1.6, hh * 1.6);
            ctx.restore();
            const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + hh);
            g.addColorStop(0, 'rgba(225,250,255,0.48)'); g.addColorStop(0.5, 'rgba(136,214,255,0.26)'); g.addColorStop(1, 'rgba(84,168,236,0.34)');
            ctx.fillStyle = g; YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.fill();
            ctx.save(); YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.clip();
            // 冰面宽斜光反光带
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.beginPath(); ctx.moveTo(x0 + w * .08, y0); ctx.lineTo(x0 + w * .34, y0); ctx.lineTo(x0, y0 + hh * .38); ctx.lineTo(x0, y0 + hh * .12); ctx.closePath(); ctx.fill();
            // 缓慢滑过的第二道反光
            const sw = ((t * 0.35) % 1) * 2.2 - 0.6;
            const sg = ctx.createLinearGradient(x0 + w * sw - w * 0.2, y0, x0 + w * sw + w * 0.2, y0 + hh);
            sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.34)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sg; ctx.fillRect(x0, y0, w, hh);
            ctx.strokeStyle = 'rgba(230,250,255,0.42)'; ctx.lineWidth = 1; // 细腻表格冰蚀线
            for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x0 + w * i / 3, y0); ctx.lineTo(x0 + w * i / 3, y0 + hh); ctx.moveTo(x0, y0 + hh * i / 3); ctx.lineTo(x0 + w, y0 + hh * i / 3); ctx.stroke(); }
            // 霜花：从四角向内生长的冰晶枝
            if (fine) {
              ctx.strokeStyle = 'rgba(240,252,255,0.72)'; ctx.lineWidth = 1; ctx.lineCap = 'round';
              for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + hh, 1, -1], [x0 + w, y0 + hh, -1, -1]]) {
                for (let i = 0; i < 3; i++) {
                  const a = (i * 0.5 + 0.25), len = Math.min(w, hh) * (0.20 + 0.05 * Math.sin(t * 2 + i));
                  const ex = cx + sx * Math.cos(a) * len, ey = cy + sy * Math.sin(a) * len;
                  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey);
                  // 侧枝
                  for (const s of [-1, 1]) { const bx = cx + sx * Math.cos(a) * len * 0.55, by = cy + sy * Math.sin(a) * len * 0.55, ba = a + s * 0.9; ctx.moveTo(bx, by); ctx.lineTo(bx + sx * Math.cos(ba) * len * 0.28, by + sy * Math.sin(ba) * len * 0.28); }
                  ctx.stroke();
                }
              }
            }
            ctx.restore();
            ctx.strokeStyle = held ? '#ffffff' : '#ccf4ff'; ctx.lineWidth = Math.max(2, k * 0.035); YY.rr(ctx, x0, y0, w, hh, k * 0.06); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; YY.rr(ctx, x0 + 3, y0 + 3, w - 6, hh - 6, k * 0.04); ctx.stroke();
            // 窗格下方飘落的冷雾
            if (fine) for (let i = 0; i < 4; i++) {
              const u = (t * 0.45 + i / 4) % 1, px = x0 + w * (0.15 + 0.7 * ((i * 37) % 10) / 10) + Math.sin(t * 1.6 + i) * k * 0.05, py = y0 + hh + u * hh * 0.35;
              ctx.fillStyle = `rgba(220,246,255,${0.34 * Math.sin(Math.PI * u)})`;
              ctx.beginPath(); ctx.arc(px, py, k * (0.05 + u * 0.06), 0, TAU); ctx.fill();
            }
            ctx.restore();
            if (held) { timer(R, ctx, s.x, s.y, 0.3, s.ctl.t / 1.2, '#dff7ff'); tag(R, ctx, s.ctl.thaw ? '即将解冻！' : (o && o.landHint || []).includes(e.o) ? '冻住 · 再按解冻' : '冻住了', e.x, e.y + h + 0.3, '#bfefff', 0.95); }
            else if (!e.used) { timer(R, ctx, e.x + h * .75, e.y + h * .75, 0.11, e.t / 7, '#bfefff'); tag(R, ctx, e.age<(e.warm??.25)?'冰窗准备中':'冻结窗格', e.x, e.y + h + 0.3, '#bfefff', 0.85 * fade); }
            break;
          }
          case 'iceShard': { // 解冻碎冰：锐利冰棱星晶四溅 + 寒气闪光
            const u = 1 - clamp(e.t / 0.6, 0, 1), [CX, CY] = W(R, e.x, e.y), fine = R.quality && !R.reducedEffects;
            ctx.save(); ctx.globalAlpha = 1 - u;
            // 中心寒光
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const fl = ctx.createRadialGradient(CX, CY, 0, CX, CY, k * (0.4 + u * 0.5));
            fl.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - u)})`); fl.addColorStop(0.45, `rgba(190,238,255,${0.45 * (1 - u)})`); fl.addColorStop(1, 'rgba(120,200,255,0)');
            ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(CX, CY, k * (0.4 + u * 0.5), 0, TAU); ctx.fill();
            // 扩散环
            ctx.strokeStyle = `rgba(220,246,255,${0.8 * (1 - u)})`; ctx.lineWidth = Math.max(1.4, k * 0.03 * (1 - u));
            ctx.beginPath(); ctx.arc(CX, CY, k * (0.15 + u * 0.6), 0, TAU); ctx.stroke();
            ctx.restore();
            const n = fine ? 13 : 10;
            for (let i = 0; i < n; i++) {
              const a = i / n * TAU + .4, d = u * 0.9, [X, Y] = W(R, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d - u * u * .45), s2 = k * (0.045 + (i % 3) * 0.015) * (1 - u * 0.35);
              ctx.save(); ctx.translate(X, Y); ctx.rotate(a + u * 5);
              // 拖尾
              ctx.fillStyle = `rgba(200,240,255,${0.4 * (1 - u)})`; ctx.beginPath(); ctx.moveTo(0, -s2 * 1.2); ctx.lineTo(-s2 * 2.4, 0); ctx.lineTo(0, s2 * 1.2); ctx.closePath(); ctx.fill();
              // 冰棱：带明暗两面的晶体
              ctx.fillStyle = i % 2 ? '#f4fdff' : '#9ee8ff'; ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 0.8;
              ctx.beginPath(); ctx.moveTo(0, -s2 * 1.4); ctx.lineTo(s2 * 0.65, 0); ctx.lineTo(0, s2 * 1.4); ctx.lineTo(-s2 * 0.65, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
              ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(0, -s2 * 1.4); ctx.lineTo(s2 * 0.3, -s2 * 0.1); ctx.lineTo(0, s2 * 0.2); ctx.lineTo(-s2 * 0.3, -s2 * 0.1); ctx.closePath(); ctx.fill();
              ctx.restore();
            }
            // 飘散的冰晶尘
            if (fine) for (let i = 0; i < 8; i++) {
              const a = i / 8 * TAU + 1.1, d = k * u * 0.55;
              ctx.fillStyle = `rgba(240,252,255,${0.9 * (1 - u)})`;
              ctx.beginPath(); ctx.arc(CX + Math.cos(a) * d, CY + Math.sin(a) * d * 0.8 + u * u * k * 0.3, Math.max(1, k * 0.016), 0, TAU); ctx.fill();
            }
            ctx.restore();
            break;
          }
          case 'replace': {
            FX.rewriteTag(ctx,e,...W(R,e.x,e.y),clamp(k/42,.8,1.1),m.phase!=='rally');
            break;
          }
          case 'replaceHit': { // 替换成功：划掉原球路，写上新球路 + 闪光
            const u = 1 - clamp(e.t / 1.2, 0, 1), [X, Y] = W(R, e.x, e.y + u * 0.6);
            // 中心闪光
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - u;
            const fl = ctx.createRadialGradient(X, Y, 0, X, Y, k * (0.35 + u * 0.4));
            fl.addColorStop(0, `rgba(255,255,255,${0.8 * (1 - u)})`); fl.addColorStop(0.45, `rgba(79,216,192,${0.4 * (1 - u)})`); fl.addColorStop(1, 'rgba(79,216,192,0)');
            ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(X, Y, k * (0.35 + u * 0.4), 0, TAU); ctx.fill();
            ctx.restore();
            tag(R, ctx, e.from + ' → ' + e.to, e.x, e.y + u * 0.6, '#4fd8c0', 1 - u * u);
            // 划掉原球路：两道交错的红色删除线
            ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#ff6a6a'; ctx.lineWidth = Math.max(2, k * 0.03); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(X - k * .55, Y); ctx.lineTo(X - k * .05, Y);
            ctx.moveTo(X - k * .5, Y - k * 0.05); ctx.lineTo(X - k * .1, Y + k * 0.05); ctx.stroke();
            // 写上新球路：一条翠色下划线 + 箭头
            ctx.strokeStyle = '#4fd8c0'; ctx.lineWidth = Math.max(2, k * 0.03);
            ctx.beginPath(); ctx.moveTo(X + k * .05, Y + k * 0.11); ctx.lineTo(X + k * .5, Y + k * 0.11);
            ctx.moveTo(X + k * .42, Y + k * 0.05); ctx.lineTo(X + k * .5, Y + k * 0.11); ctx.lineTo(X + k * .42, Y + k * 0.17); ctx.stroke();
            ctx.restore();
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
          case 'jetStep': { // 喷射跑鞋：青白气浪脉冲 + 地面尘环
            FX.jetArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,'jetStep',R.quality&&!R.reducedEffects);
            break;
          }
          case 'suitShield': { // 动力战衣：蜂巢纹翠青护盾波纹
            FX.jetArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,'suitShield',R.quality&&!R.reducedEffects);
            break;
          }
          case 'jetBoost': { // 火箭喷射器：空中二段点火的暖橙环
            FX.jetArt(ctx,e,(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k};},t,'jetBoost',R.quality&&!R.reducedEffects);
            break;
          }
          case 'ring': { const [X, Y] = W(R, e.x, e.y), u = 1 - e.t / 0.45; ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#ffd0a8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(X, Y, k * (0.25 + u * 0.5), k * (0.08 + u * 0.12), 0, 0, TAU); ctx.stroke(); ctx.restore(); break; }
          case 'rewind': { // 回潮：倒流的原路
            const tide = !!R.lookOf?.(m, e.o)?.tide && !!YY.TideArt;
            const c = (tide ? YY.TideArt.rewind : rewindArt)(ctx,e,(x,y)=>({x:R.sx(x),y:R.sy(y),k}),t,R.quality&&!R.reducedEffects,s);
            if (c) tag(R, ctx, '倒流中 · 随时会放下', s.x, s.y + 0.45, tide ? '#fff3c4' : '#2fe0ff', 0.9);
            break;
          }
          case 'ripple': { // 水中月：多层折光水纹与月晕微光
            const [X, Y] = W(R, e.x, e.y);
            ctx.save();
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const mg = ctx.createRadialGradient(X, Y, 0, X, Y, k * 0.55);
            mg.addColorStop(0, 'rgba(185,244,255,0.34)'); mg.addColorStop(1, 'rgba(95,208,255,0)');
            ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(X, Y, k * 0.55, 0, TAU); ctx.fill();
            ctx.restore();
            for (let i = 0; i < 3; i++) {
              const u = (e.age * 2.2 + i / 3) % 1;
              ctx.strokeStyle = i === 0 ? '#e2faff' : '#7ae2ff';
              ctx.lineWidth = Math.max(1.4, k * 0.032 * (1 - u * 0.5));
              ctx.globalAlpha = (1 - u) * 0.9;
              ctx.beginPath(); ctx.ellipse(X, Y, k * (0.16 + u * 0.56), k * (0.08 + u * 0.28), 0, 0, TAU); ctx.stroke();
            }
            ctx.restore();
            tag(R, ctx, '水中月', e.x, e.y + 0.48, '#5fd0ff', 0.88);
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
      if (s.live && c && c.k === 'freeze') { // 冻住的球：多切面霜晶冰棱与寒雾辉光
        const [X, Y] = W(R, s.x, s.y), r = k * 0.24;
        ctx.save();
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(X, Y, r * 0.2, X, Y, r * 1.9);
        cg.addColorStop(0, 'rgba(210,248,255,0.48)'); cg.addColorStop(1, 'rgba(120,210,255,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(X, Y, r * 1.9, 0, TAU); ctx.fill();
        ctx.restore();
        const ig = ctx.createLinearGradient(X - r, Y - r, X + r, Y + r);
        ig.addColorStop(0, 'rgba(245,254,255,0.82)'); ig.addColorStop(0.5, 'rgba(155,232,255,0.52)'); ig.addColorStop(1, 'rgba(92,188,242,0.68)');
        ctx.fillStyle = ig; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
        ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, rr = r * (i % 2 ? .86 : 1.15); i ? ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr) : ctx.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X - r * 0.45, Y - r * 0.55); ctx.lineTo(X + r * 0.35, Y + r * 0.45); ctx.moveTo(X + r * 0.4, Y - r * 0.45); ctx.lineTo(X - r * 0.25, Y + r * 0.35); ctx.stroke();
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
        const tempest=!!R.lookOf?.(m,s.gust.o)?.tempest&&!!YY.TempestArt;
        (tempest?YY.TempestArt.windWake:windWake)(ctx,R.sx(s.x),R.sy(s.y),k,Math.atan2(-s.vy,s.vx*(R.mirror?-1:1)),t);
      }
      if (s.live && s.monkey && !c) tag(R, ctx, s.monkey===3?'藤弓扣杀':s.monkey===2?'跳击毫毛球':'毫毛球', s.x, s.y + 0.4, '#ffcf5a', 0.8);
      if (s.live && s.wok && !s.wok.used) { // 回锅再炒：双层焰弧回旋圈 + 火星
        const [X, Y] = W(R, s.x, s.y), r = k * 0.28;
        ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 9.5);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,148,74,0.45)'; ctx.lineWidth = Math.max(4.5, k * 0.075);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU * 0.76); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = '#ff6a3d'; ctx.lineWidth = Math.max(2.2, k * 0.038); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU * 0.76); ctx.stroke();
        ctx.strokeStyle = '#ffe5a8'; ctx.lineWidth = Math.max(1, k * 0.016);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0.25, TAU * 0.72); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r - k * 0.08, -k * 0.07); ctx.lineTo(r + k * 0.06, -k * 0.08); ctx.closePath(); ctx.fillStyle = '#ffd08a'; ctx.fill();
        ctx.restore();
        tag(R, ctx, '回锅 · 可能收回', s.x, s.y + 0.5, '#ff8552', 0.9);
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
        if(m.phase==='rally'&&o?.practice&&R.teacherViewer===p.idx&&(cnt.garden||cnt.notes)){const [gx,gy]=W(R,p.x,p.y+2.65);YY.SkillFX.wuhouArt(ctx,p,gx,gy,clamp(R.sc/45,.7,1.15),m.time,R.quality!==0&&!R.reducedEffects);}
        if(cnt.paper||cnt.jiyao){const [jx,jy]=W(R,p.x,p.y+2.9);YY.SkillFX.jiyaoArt(ctx,p,jx,jy,clamp(R.sc/45,.7,1.15),m.time,R.quality!==0&&!R.reducedEffects);}
        if (b.grab > 0) tag(R, ctx, '弯腰捡红包…', p.x, p.y + 2.3, '#ff7a6a', 0.95);
        if(cnt.compile) tag(R,ctx,'编译 ×1',p.x,p.y+2.8,'#7fd6ff',.8);
        if(b.overclock>0&&!yoyoBusy){
          const forge=R.lookOf(m,p.idx)?.forge;
          if(forge){
            const [x,y]=W(R,p.x-p.dir*.48,p.y+1.26);
            YY.ForgeArt.overdrive(ctx,{x,y,k},b.overclock,m.time,R.quality&&!R.reducedEffects);
          }
          const showRecall=cnt.recall&&!cnt.recall.done&&humans.includes(p.idx)||b.shoushi>0&&!cnt.recall;
          if(!showRecall)tag(R,ctx,'机械过载',p.x,p.y+2.4,forge?'#ffcf7e':'#7dffcf',.85);
        }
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
        if (b.gravOn > 0) { // 重力换班开着：脚下双层引力环 + 向上飘的微粒
          const [X, Y] = W(R, p.x, p.y + 0.05), pulse = 0.5 + 0.5 * Math.sin(t * 4);
          ctx.save();
          ctx.strokeStyle = `rgba(159,180,255,${0.55 + 0.3 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = t * 20;
          ctx.beginPath(); ctx.ellipse(X, Y, k * 0.5, k * 0.14, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = `rgba(255,226,122,${0.45 + 0.3 * pulse})`; ctx.lineDashOffset = -t * 26;
          ctx.beginPath(); ctx.ellipse(X, Y, k * 0.34, k * 0.095, 0, 0, TAU); ctx.stroke();
          ctx.setLineDash([]);
          // 引力透镜：向内收拢的弧
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const u = (t * 0.6 + i / 3) % 1, a0 = t * 1.2 + i * TAU / 3;
            ctx.strokeStyle = `rgba(200,190,255,${0.6 * Math.sin(Math.PI * u)})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(X, Y, k * (0.7 - 0.3 * u), k * (0.2 - 0.085 * u), 0, a0, a0 + 1.6); ctx.stroke();
          }
          // 向上飘的反重力微粒
          for (let i = 0; i < 6; i++) {
            const u = (t * 0.8 + i / 6) % 1, a = i * 2.4, px = X + Math.cos(a) * k * 0.36, py = Y - u * k * 1.1;
            ctx.fillStyle = `rgba(255,226,150,${0.8 * Math.sin(Math.PI * u)})`;
            ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, k * 0.022), 0, TAU); ctx.fill();
          }
          ctx.restore();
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
          positionGhost(ctx,YY.skillPlacementPreview(m,p,a.id,a.aim),p,m,project,R.time,false,R.H*.18,R.teacherViewer);continue;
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
    const project=(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k:R.sc};},fine=R.quality&&!R.reducedEffects;
    for(const e of m.ents||[]){if(e.k!=='newskill')continue;const c=nc(e);
      if(e.sid==='jibei'){
        FX.jibeiArt(g,e,project,R.time,fine);
        timer(R,g,e.x,(e.height||0)+.2,.16,e.t/e.T,c);tag(R,g,(e.raised?'高台 1.25m':'降台接低球')+' · '+Math.ceil(e.t)+'s',e.x,(e.height||0)+.55,c);
      }
      if(['fossilFx','splitBurst'].includes(e.sid)){g.save();g.globalAlpha=clamp(e.t/.4,0,1);floorOval(R,g,e.x,.4+e.age*2,null,c,3);g.restore();}
    }
  };
  FX.air=function(R,g,m,o,dt){nAir.call(this,R,g,m,o,dt);
    const project=(x,y,z)=>{const q=R.P(x,y,z||0);return{x:q[0],y:q[1],k:R.sc};},fine=R.quality&&!R.reducedEffects;
    for(const e of m.ents||[]){if(e.k!=='newskill')continue;const p=m.players[e.o];if(!p)continue;const k=R.sc,c=nc(e),[x,y]=W(R,p.x,p.y+1.2),d=R.sx(p.x+p.dir)>x?1:-1;
      if(e.sid==='yimo'){
        FX.yimoArt(g,e,project,R.time,p,fine);
        tag(R,g,(e.boost?'化石猎航':'始祖鸟猎航')+' '+('◆'.repeat(e.n||0))+' · '+e.t.toFixed(1)+'s',p.x,p.y+2.7,c);
      }
      if(e.sid==='wingBurst'||e.sid==='diveFx'&&!e.tail)FX.wingBurstArt(g,e,project,R.time,p,fine);
      if(e.sid==='weichui'||e.sid==='tailFx'){
        const strike=m.ents.find(q=>q.o===p.idx&&q.sid==='tailFx'&&q.t>0);
        if(!strike||e===strike)FX.sideBoneTail(g,e,project,R.time,p,fine,R.charOpts?.(p,m));
        if(e.sid==='weichui'&&!strike&&!p.swing){timer(R,g,p.x,p.y+2.3,.3,e.t/e.T,c);tag(R,g,'骨尾 · '+e.n+' 拍',p.x,p.y+2.65,c);}
      }
      if(e.sid==='jieli_jump'){
        FX.jieliJumpArt(g,e,project,R.time,p,fine);
        const fade=clamp(1-e.age/1.3,0,1);
        if(R.quality!==0&&fade>.15){const ghost={...p,x:p.x-(p.vx||0)*.035,y:Math.max(0,p.y-(p.vy||0)*.025)};g.save();g.globalAlpha=.12*fade;R.drawCharAt(g,ghost,R.lookOf(m,p.idx),{...R.charOpts(ghost,m,{mood:'play'}),flat:'#a7f4df'});g.restore();}
      }
      if(e.sid==='dianbu'){FX.dianbuArt(g,e,project,R.time,p,fine);timer(R,g,p.x,.2,.2,e.t/e.T,c);}
      if(e.sid==='bianpai')FX.bianpaiArt(g,e,project,R.time,p,fine);
      if(FX.officeSkill(e.sid)){
        FX.officeCardArt(g,e,x,y-k*.58,clamp(k/38,.72,1.15));
        FX.officeCastArt(g,e,x+d*k*.25,y,clamp(k/38,.72,1.15),d,fine);
      }
      if(e.sid==='returnSeal')FX.officeSealArt(g,x+d*k*.22,y-k*.18,clamp(k/38,.75,1.15),e.age,e.combo,fine);
      if(['curveFx'].includes(e.sid)){
        g.save();g.strokeStyle=c;g.lineWidth=Math.max(1.5,k*.025);g.globalAlpha=clamp(e.t/.5,0,1);g.beginPath();g.arc(x,y,k*(.35+e.age),-.8,2.5);g.stroke();g.restore();
      }
      if(FX.filmSkill(e.sid))FX.filmCardArt(g,e,x,y-k*.66,clamp(k/38,.72,1.16));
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
    if(f&&(f.spin||f.curve||f.dive)&&m.shuttle.live){const [x,y]=W(R,m.shuttle.x,m.shuttle.y),k=R.sc;g.save();g.lineCap='round';
      if(f.dive){const d=m.shuttle.vx>0?1:-1;
        g.save();g.globalCompositeOperation='lighter';
        g.strokeStyle=f.dive===2?'rgba(255,168,68,0.45)':'rgba(255,224,148,0.38)';g.lineWidth=f.dive===2?6:4;
        for(let i=0;i<3;i++){g.beginPath();g.moveTo(x-d*k*(.18+i*.2),y-(i-1)*5);g.lineTo(x-d*k*(.86+i*.22),y-(i-1)*10);g.stroke();}
        g.restore();
        g.strokeStyle=f.dive===2?'#ffbe63':'#fff2c4';g.lineWidth=f.dive===2?2.8:2;
        for(let i=0;i<3;i++){g.beginPath();g.moveTo(x-d*k*(.18+i*.2),y-(i-1)*5);g.lineTo(x-d*k*(.86+i*.22),y-(i-1)*10);g.stroke();}
      }
      if(f.curve||f.spin){const dir=Math.sign(m.shuttle.vx)||1,col=f.curve?'#80f0d8':'#b6dcff';
        for(let i=0;i<3;i++){
          g.globalAlpha=.78-i*.2;g.strokeStyle=col;g.lineWidth=2.3-i*.35;
          g.beginPath();g.ellipse(x-dir*k*i*.2,y+Math.sin(m.time*22-i)*k*.06,k*(.18+i*.04),k*.105,m.time*8-i*.7,.3,TAU*.86);g.stroke();
          if(i===0){g.strokeStyle='#ffffff';g.lineWidth=1;g.globalAlpha=.75;g.stroke();}
        }
      }
      g.restore();
    }
    FX.filmBallArt(g,m,(x,y)=>{const a=W(R,x,y);return{x:a[0],y:a[1]};},clamp(R.sc/38,.72,1.22),R.quality&&!R.reducedEffects);
    for(const p of m.players){const st=p.cnt?.nv||{},fine=R.quality&&!R.reducedEffects;
      // 化石采样：三枚化石标本（点亮态带辉光与螺旋纹）
      if(p.kit?.passive==='shihua'){const [x,y]=W(R,p.x,p.y+2.3);FX.shihuaArt(g,x,y,R.sc/45,st,m.time);}
      // 顺势旋力：旋力羽片 + 合拍窗口光环
      if((st.spin||0)>0){const [x,y]=W(R,p.x-p.dir*.45,p.y+1);FX.dingzhouArt(g,x,y,R.sc/45,st,m.time);}
      // 压力转接：借力回弹脉冲
      if(p.kit?.passive==='gongxiu'&&m.skillsOn){const[x,y]=W(R,p.x+p.dir*.25,p.y+1.35);FX.officePulseArt(g,p,x,y,clamp(R.sc/38,.72,1.2),m.time,fine);}
      if(p.kit?.passive==='lvyue'&&m.skillsOn){const[x,y]=W(R,p.x-p.dir*.48,p.y+.45);FX.filmMeterArt(g,p,x,y,clamp(R.sc/38,.72,1.2),m.time,fine);}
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
    const fine=scale>.8;
    const list=Object.entries(st.ready||{}).filter(([id,e])=>e.t>0&&(id!=='liubai'||!st.silhouette));
    g.save();g.translate(x,y);g.scale(scale,scale);
    list.forEach(([id,e],i)=>{
      const sk=YY.SKILLS[id],cx=(i-(list.length-1)/2)*83;
      const label=id==='luokuan'?(e.mode==='net'?'贴网':'压线'):id==='kongjie'?(e.t<=YY.sunClockWindow(e)?'压哨绝杀':e.t.toFixed(1)+'s · 强投'):id==='kuorong'?e.height+'m':id==='ouzhou'?(e.second?'可换手'+(e.steps>1?' ×2':''):'切入'):id==='rongzai'?'接球反压':id==='gongdan'?'托球余 '+e.n+' 次':id==='feibai'?'藏羽余 '+e.n+' 拍':id==='lingxin'?'余 '+e.n+' 拍':'下一拍';
      YY.SkillFX.clubCardArt(g,id,e,cx,sk,label,scale,fine);
    });
    // 负载回收（东）：过载 / 缓存读数
    if(st.overload?.n>0||st.cache||st.inkBlind?.t>0)YY.SkillFX.guanceArt(g,st,0,list.length,time,fine);
    if(p.kit?.passive==='moyun'){
      const y=list.length?43:16,charges=YY.clubInkCharges(p),n=charges?2:st.inkCount||0;
      YY.SkillFX.moyunArt(g,p,st,y,charges,n,fine);
    }
    if(p.kit?.passive==='qiuyou')YY.SkillFX.qiuyouArt(g,st,list.length?-31:9,list.length,time,fine);
    const mirage=p.cnt?.mirage;
    if(mirage){
      g.textAlign='center';g.textBaseline='middle';g.font=YY.canvasFont(10, 600);
      const active=Object.entries(mirage.ready||{}).filter(([,e])=>e.t>0);
      active.forEach(([id,e],i)=>{const cx=(i-(active.length-1)/2)*91;
        g.fillStyle='rgba(0,0,0,0.3)';YY.rr(g,cx-42.4,-11.6,86,30,8);g.fill();
        const bg=g.createLinearGradient(cx-43,-13,cx+43,17);bg.addColorStop(0,'#153247');bg.addColorStop(1,'#0b1c28');
        g.fillStyle=bg;YY.rr(g,cx-43,-13,86,30,8);g.fill();g.strokeStyle='#83dce9';g.lineWidth=1;g.stroke();
        g.fillStyle='#c5f5fc';g.fillText(YY.SKILLS[id].short+(id==='jingxiang'?' ×'+e.n:id==='meida'&&e.warm>0?'准备中':'待命'),cx,-2);
        g.fillStyle='#8eb9c7';g.font=YY.canvasFont(9);g.fillText(id==='jingxiang'&&viewer===p.idx?YY.mirageAimLabel(e.aim):e.t.toFixed(1)+'s',cx,10);});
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
  FX.clubCourt=function(g,m,project,spatial,fine=true){
    if(!m.skillsOn)return;
    g.save();
    for(const p of m.players){const st=p.cnt?.club;if(!st)continue;const r=st.ready||{};
      if(p.cnt?.mirage?.flow>0||m.shuttle.mirageMoon?.o===p.idx){const q=project(p.x,.04,p.z||0);g.save();g.strokeStyle='#8de9f2';g.lineWidth=1.5;g.globalAlpha=.65;g.beginPath();g.ellipse(q.x,q.y,q.k*.7,q.k*.17,0,0,TAU);g.stroke();if(m.shuttle.mirageMoon?.o===p.idx){g.font=YY.canvasFont(10, 600);g.textAlign='center';g.fillStyle='#c8f6ff';g.fillText(m.shuttle.crossedNet?'水月 · 再按换线':'水月 · 等待过网',q.x,q.y+18);}g.restore();}
      if(r.kuorong?.t>0)FX.clubFog(g,m,p,r.kuorong,project,spatial);
      if(r.gongdan?.t>0&&Number.isFinite(r.gongdan.x)&&Number.isFinite(r.gongdan.y))YY.SkillFX.gongdanArt(g,r.gongdan,project,m.time,fine);
      if(r.rongzai?.t>0||st.counterFx)YY.SkillFX.rongzaiArt(g,p,st,project,m.time,fine);
      const risk=r.luokuan;if(risk?.t>0)YY.SkillFX.luokuanArt(g,p,risk,project,m.time,spatial,m,fine);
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
      g.save();g.globalAlpha*=.6*(1-u);
      g.fillStyle='#0a122863';g.beginPath();g.ellipse(floor.x,floor.y,floor.k*spread,floor.k*spread*.18,0,0,TAU);g.fill();
      // The burst is centred on the actual airborne fuse position, not the floor.
      g.strokeStyle='#cfddf3';g.lineWidth=1.5;g.globalAlpha*=.65;g.beginPath();g.ellipse(q.x,q.y,k*spread,k*spread*.8,0,0,TAU);g.stroke();g.globalAlpha/=.65;
      const core=k*(.08+.20*Math.sin(Math.PI*u));g.fillStyle='#0b142845';g.strokeStyle='#94aaca';g.lineWidth=1.1;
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
  // Keep both the racket and the shuttle clear, even with overlapping debuffs.
  FX.clubScreen=function(g,m,viewer,W,H){
    const b=YY.clubInkBlind?.(m,viewer);if(!b)return;
    const age=b.T-b.t,fade=clamp(age/.09,0,1)*clamp(b.t/.32,0,1);
    g.save();g.globalAlpha*=fade*.55;
    for(const side of [-1,1]){
      if(viewer==null&&m.players.find(p=>p.side===side)?.cnt?.club?.inkBlind?.t==null)continue;
      const edge=side<0?0:W;
      g.fillStyle='#162337';g.strokeStyle='#9ac0d9';g.lineWidth=1;
      for(let i=0;i<7;i++){
        const y=H*(.21+i*.085),r=Math.min(W*.015,H*.024)*(1+.4*Math.sin(i+age*5));
        g.beginPath();g.ellipse(edge,y,r,r*1.9,side*.12,0,TAU);g.fill();g.stroke();
      }
    }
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
    const ready=[b.panReady>0?'锅台':'',b.wokReady>0?'回锅':'',b.bunRethrow>0?'再投':''].filter(Boolean);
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
  // A shrinking arc at the helper's feet keeps the shuttle and racket visible.
  F.guardArc=function(g,e,project,k){
    const [x,y]=pos(project,e.x,e.y+.06,e.z),left=clamp((e.guardUntil-e.age)/Y.assistRules.window,0,1);
    g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';
    g.beginPath();g.ellipse(0,0,20,5,0,0,TAU);g.strokeStyle='#142f42cc';g.lineWidth=4;g.stroke();
    g.beginPath();g.ellipse(0,0,20,5,0,-Math.PI/2,TAU*left-Math.PI/2);
    g.strokeStyle='#ffe277';g.lineWidth=2.7;g.stroke();g.restore();
  };
  F.teacherCourt=function(g,m,project,viewer,k=1,fine=true){
    for(const e of m.ents||[]){
      if(m.phase==='rally'&&e.guardUntil>e.age&&(e.k!=='teacherEcho'||viewer==null||viewer===e.o))F.guardArc(g,e,project,k);
      if(e.k==='teacherMist'||e.k==='teacherTurn'||e.k==='teacherEcho')F.teacherArt(g,e,project,m.time,viewer,k,fine);
    }
    for(const p of m.players){
      if(Y.teacherAlpha?.(m,p,viewer)===0)continue;
      const st=p.cnt?.teacher,plan=m.ents?.find(e=>e.k==='teacherPlan'&&e.o===p.idx),showLayers=p.passive==='kandong'||p.kit?.passive==='kandong';
      if(!showLayers&&!plan)continue;
      const [x,y]=pos(project,p.x,p.y+2.48,p.z||0);g.save();g.globalAlpha*=Y.teacherConcealed?.(m,p)?.65:1;
      if(st?.reply&&p.buff.teacherHide>0&&(viewer==null||viewer===p.idx))F.teacherPiece(g,x+30*k,y,8*k,'攻','#ffdf86',k);
      // 长短有章：两枚玉石棋子（已攒的层数点亮）
      if(showLayers)for(let i=0;i<2;i++){const on=(st?.layers||0)>i;
        F.teacherPiece(g,x+(i?10:-10)*k,y,7*k,on?'策':'·',on?'#c6edbc':'#667d79',k);}
      // 请君入瓮：设局读数 + 剩余两拍的棋子
      if(plan){
        const yy=y+(showLayers?19:0)*k;
        if(fine)for(let i=0;i<(plan.n||0);i++)F.teacherPiece(g,x+(i-(plan.n-1)/2)*13*k,yy+11*k,4.6*k,'','#ecd18e',k);
        g.font=Y.canvasFont(Math.round(9*k),800);g.textAlign='center';g.textBaseline='middle';
        g.fillStyle='#edda9e';g.fillText('设局 '+plan.n+' · '+Math.ceil(plan.t)+'s',x,yy);
      }
      g.restore();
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
  F.top=function(R,g,m,o,dt){top.call(this,R,g,m,o,dt);F.teacherCourt(g,m,(x,y,z)=>R.P(x,y,z),R.teacherViewer,clamp(R.sc/45,.75,1.1),R.quality!==0&&!R.reducedEffects);};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 粉笔游戏：落点预告、串门出口与座位连线，两种投影使用同一份公开状态。 */
(function(G){
  'use strict';const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2;
  F.schoolCourt=function(g,m,project,k=1,fine=true,opt){F.schoolArt(g,m,project,k,fine);F.circusArt(g,m,project,k,fine,opt);};
  const top=F.top,net=F.net;
  F.net=function(R,g,m,o,dt){net.call(this,R,g,m,o,dt);F.circusBack(g,m,(x,y,z)=>{const q=R.P(x,y,0);return{x:q[0],y:q[1]+(z||0)*R.sc*.2,k:R.sc};},Y.clamp(R.sc/45,.75,1.1),R.quality!==0&&!R.reducedEffects);};
  F.top=function(R,g,m,o,dt){top.call(this,R,g,m,o,dt);F.schoolCourt(g,m,(x,y,z)=>{const q=R.P(x,y,0);return{x:q[0],y:q[1]+(z||0)*R.sc*.2,k:R.sc};},Y.clamp(R.sc/45,.75,1.1),R.quality!==0&&!R.reducedEffects,{hoopFrontOnly:true,skipGlobe:true});};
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
  const Y=G.YY,F=Y.SkillFX,{domain,forecourt}=Y.ranranRules,TAU=Math.PI*2;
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
    // 托举光晕 + 上升光尘
    const halo=g.createRadialGradient(0,-.3*rise,0,0,-.3*rise,.9);
    halo.addColorStop(0,`rgba(255,236,214,${.55*(1-u)})`);halo.addColorStop(.5,`rgba(255,170,210,${.22*(1-u)})`);halo.addColorStop(1,'rgba(255,143,191,0)');
    g.fillStyle=halo;g.beginPath();g.arc(0,-.3*rise,.9,0,Math.PI*2);g.fill();
    // 两片托举的丝带翼
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      const dx=.11+.29*rise,dy=.13-.68*rise;
      const wg=g.createLinearGradient(0,.12,dx,dy);
      wg.addColorStop(0,side>0?'#ff8fc0':'#ffc890');wg.addColorStop(1,side>0?'#ffd3e6':'#fff0d8');
      g.fillStyle=wg;g.beginPath();g.moveTo(0,.12);g.bezierCurveTo(.16,.22,.36,dy+.18,dx,dy);
      g.bezierCurveTo(.31,dy+.19,.17,.32,0,.12);g.fill();
      g.strokeStyle='#fff2f6';g.lineWidth=.02;g.stroke();
      g.restore();
    }
    // 上升的细碎光尘
    for(let i=0;i<7;i++){
      const v=(u*1.5+i/7)%1,a=i*2.4,r=.18+.32*((i*37)%10)/10;
      g.fillStyle=`rgba(255,240,220,${.8*Math.sin(Math.PI*v)*(1-u)})`;
      g.beginPath();g.arc(Math.cos(a)*r,-v*.95,Math.max(.012,.028*(1-v)),0,Math.PI*2);g.fill();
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
          if(n){
            const isVibe=m.identities?.[p.idx]?.vibe==='on';
            const q=pt(p.x,p.y+2.05,p.z||0);
            for(let i=0;i<n;i++){
              const bx=q[0]+(i-(n-1)/2)*13*k, by=q[1];
              if(isVibe&&Y.VibeArt) Y.VibeArt.bow(g,bx,by,6.5*k,Math.sin(m.time*4+i)*.18,'#ff4fd8');
              else Y.CharacterArt.butterfly(g,bx,by,5*k,m.time+i);
            }
          }
        }
        continue;
      }
      if(p.buff?.silkReady>0&&f){
        const spatial=m.courtMode==='3d',width=f.width||domain.width,z=f.z||0,time=m.time||0;
        const near=p.side*domain.near,far=p.side*domain.far,mid=(near+far)/2;
        const grow=Y.clamp(1-f.warm/domain.warmup,0,1),top=domain.bottom+(domain.height-domain.bottom)*grow;
        const base=(d,lane)=>pt(p.side*d,.03,z+lane*width);
        const inPos=Y.ribbonInPosition(p,f,spatial),breathe=.5+.5*Math.sin(time*2.6);
        g.save();g.lineCap='round';g.lineJoin='round';
        g.globalAlpha*=inPos ? 1 : .43;
        const end=base(forecourt,0),start=base(domain.near,0);
        // 站位区：多层染色 + 呼吸脉动 + 流动丝纹
        const isVibe=m.identities?.[p.idx]?.vibe==='on';
        const dye=g.createLinearGradient(...start,...end);
        if(isVibe){dye.addColorStop(0,'#ff4fd842');dye.addColorStop(.55,'#5ef2ff30');dye.addColorStop(1,'#ff4fd814');}
        else{dye.addColorStop(0,'#f6b9de3a');dye.addColorStop(.55,'#ef8ac62e');dye.addColorStop(1,'#faafc514');}
        g.beginPath();g.moveTo(...base(domain.near,-.80));
        for(const side of [-1,1]){
          const a=side<0?domain.near:forecourt,b=side<0?forecourt:domain.near,sign=-side;
          g.quadraticCurveTo(...base(a,side),...base(a+sign*.16,side));g.lineTo(...base(b-sign*.16,side));
          g.quadraticCurveTo(...base(b,side),...base(b,side*.80));g.lineTo(...base(b,-side*.80));
        }
        g.closePath();g.fillStyle=dye;g.fill();
        // 站位区内的流动丝纹：沿纵深滑过的细丝
        g.save();g.clip();
        for(let i=0;i<5;i++){
          const u=(time*.32+i/5)%1,d0=domain.near+u*(forecourt-domain.near);
          g.strokeStyle=`rgba(255,214,236,${.34*Math.sin(Math.PI*u)})`;g.lineWidth=1.1*k;
          g.beginPath();g.moveTo(...base(d0,-.80));g.quadraticCurveTo(...base(d0+.08,0),...base(d0,-.80*.0+0.80));g.stroke();
        }
        // 中心站位靶：提示"守在这里"
        const c0=base(forecourt*.55,0);
        g.strokeStyle=`rgba(255,236,246,${.28+.22*breathe})`;g.lineWidth=1.3*k;
        g.beginPath();g.ellipse(c0[0],c0[1],(Math.abs(base(forecourt*.55,.5)[0]-c0[0])||12*k)*(.55+.1*breathe),Math.max(2,Math.abs(base(forecourt*.55,.5)[1]-c0[1])*1.1),0,0,TAU);g.stroke();
        g.restore();
        g.lineWidth=.85*k;g.strokeStyle='#fac1de80';g.stroke();
        // 边界呼吸描边
        g.strokeStyle=`rgba(255,194,222,${.45+.3*breathe})`;g.lineWidth=1.6*k;
        g.beginPath();g.moveTo(...base(domain.near,-.80));g.lineTo(...base(forecourt,-.80));g.moveTo(...base(domain.near,.80));g.lineTo(...base(forecourt,.80));g.stroke();
        if(f.guards>0&&grow>0){
          // 两侧丝线：带柔光与流动光点
          for(const side of [-1,1]){
            const s0=base(domain.near,side),s1=base(domain.far,side);
            g.strokeStyle='#ff9fce55';g.lineWidth=4.5*k;g.beginPath();g.moveTo(...s0);g.lineTo(...s1);g.stroke();
            g.strokeStyle='#ffe6c4d0';g.lineWidth=1.6*k;g.beginPath();g.moveTo(...s0);g.lineTo(...s1);g.stroke();
            for(let i=0;i<2;i++){const u=(time*.6+i/2+side*.25)%1;
              g.fillStyle=`rgba(255,250,236,${.9*Math.sin(Math.PI*u)})`;
              g.beginPath();g.arc(s0[0]+(s1[0]-s0[0])*u,s0[1]+(s1[1]-s0[1])*u,Math.max(1.4,1.9*k),0,TAU);g.fill();}
          }
          const across=spatial&&Math.abs(pt(mid,0,z+width)[0]-pt(mid,0,z-width)[0])>Math.abs(pt(near,0,z)[0]-pt(far,0,z)[0]);
          const face=(v,h)=>across?pt(mid,h,z+v*width):pt(mid+v*(far-near)/2,h,z);
          const crown=face(0,top),foot=face(0,domain.bottom),left=face(-1,top),right=face(1,top);
          const ry=(foot[1]-crown[1])/1.93;
          // 蝶翼光幕底晕
          const cx=(left[0]+right[0])/2,cy=crown[1]+ry,span=Math.abs(left[0]-right[0])*.5;
          const aura=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(span,ry)*1.5);
          aura.addColorStop(0,`rgba(255,214,236,${.26+.10*breathe})`);aura.addColorStop(.6,'rgba(255,150,205,0.08)');aura.addColorStop(1,'rgba(255,143,191,0)');
          g.fillStyle=aura;g.beginPath();g.ellipse(cx,cy,Math.max(span,ry)*1.5,Math.max(span,ry)*1.2,0,0,TAU);g.fill();
          // 蝶翼上方的丝网：几道下垂的弧线，提示"网"
          g.strokeStyle=`rgba(255,226,240,${.30+.16*breathe})`;g.lineWidth=1*k;
          for(let i=1;i<=3;i++){
            const yy=crown[1]+ry*(.2*i),sag=ry*.16;
            g.beginPath();g.moveTo(left[0]+span*.1,yy);g.quadraticCurveTo(cx,yy+sag,right[0]-span*.1,yy);g.stroke();
          }
          wings(g,cx,cy,span,ry,time,.83);
          // 剩余截流次数：蝶翼上方的小蝴蝶
          for(let i=0;i<f.guards;i++){
            const bx=cx+(i-(f.guards-1)/2)*span*.5,by=crown[1]-ry*.1+Math.sin(time*3+i)*ry*.05;
            Y.CharacterArt.butterfly(g,bx,by,Math.max(3,ry*.11),time*1.6+i*2,'#ffb3d9');
          }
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
   const [x,y,w,h]=clip||[0,0,W,H];
   const rim=Math.min(24,w*.065,h*.1);
   for(const side of [-1,1]){
     if(side<0&&x>0||side>0&&x+w<W)continue;
     const edge=side<0?x:x+w,inside=edge-side*rim;
     const wash=g.createLinearGradient(edge,0,inside,0);
     wash.addColorStop(0,'rgba(255,229,117,.42)');wash.addColorStop(1,'rgba(255,220,92,0)');
     g.fillStyle=wash;g.fillRect(Math.min(edge,inside),y,rim,h);
   }
   g.restore();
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
  // 抢攻点的两枚小箭头在折转时沿真实出射方向展开。普通与棱镜外观共用投影。
  if(e.attack||e.k==='geoLineReady'&&e.peakX!=null){
    const fired=!!e.attack,u=fired?clamp(e.age/.24,0,1):.15+.08*Math.sin(9*time);
    const a=project(e.peakX??e.x,e.peakY??e.y,0),p=m.players[e.o];
    const tip=fired?project(e.x+e.vx*.06,e.y+e.vy*.06,0):project(e.peakX+p.dir,e.peakY-.55,0);
    const k=clamp(a.k||38,24,76);
    g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(tip.y-a.y,tip.x-a.x));
    g.globalAlpha*=fired?1-u:.87;g.lineCap='round';g.lineJoin='round';
    for(let i=0;i<2;i++){
      const x=(.22+i*.13+u*(fired?.75:.33))*k;
      g.beginPath();g.moveTo(x-k*.09,-k*.13);g.lineTo(x,0);g.lineTo(x-k*.09,k*.13);
      g.lineWidth=4;g.strokeStyle='#162236';g.stroke();
      g.lineWidth=2;g.strokeStyle=e.prism?'#7cffe6':i?'#ffab51':'#fff2ba';g.stroke();
    }
    g.restore();
  }
  if(m.identities?.[e.o]?.prism==='on'&&m.looks?.[e.o]?.name==='小红'&&Y.PrismArt){
    return Y.PrismArt.geometry(g,e,m,project,time);
  }
  const spatial=m.courtMode==='3d',pt=(x,y,z=0)=>project(x,y,z),q=pt(e.x,e.y,e.z||0),scale=clamp(q.k||38,20,80);
  const opacity=Y.serveDeviceOpacity(m,e),life=clamp(e.t/.25,0,1),fade=life*opacity*(e.k==='geoPlane'?.49:e.k==='geoRoute'?.58:e.k==='geoNode'?.78:1),col=e.k==='geoPlane'||e.prism?'#70dbc5':'#ffdc9c';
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
     // 几何顶点：菱形晶核 + 呼吸光环 + 十字星芒 + 寿命弧
     const pop=1+.3*Math.exp(-e.age*12),r=scale*.1*pop,breathe=.5+.5*Math.sin(time*3.2+e.id);
     g.save();g.globalCompositeOperation='lighter';
     const halo=g.createRadialGradient(q.x,q.y,0,q.x,q.y,r*(3.2+1.2*breathe));
     halo.addColorStop(0,'rgba(255,236,180,0.55)');halo.addColorStop(.5,'rgba(255,170,96,0.20)');halo.addColorStop(1,'rgba(255,170,96,0)');
     g.fillStyle=halo;g.beginPath();g.arc(q.x,q.y,r*(3.2+1.2*breathe),0,TAU);g.fill();
     g.strokeStyle=`rgba(255,222,160,${.34+.22*breathe})`;g.lineWidth=1.2;
     g.beginPath();g.arc(q.x,q.y,r*(1.9+.35*breathe),time*.9+e.id,time*.9+e.id+2.2);g.stroke();
     g.beginPath();g.arc(q.x,q.y,r*(1.9+.35*breathe),time*.9+e.id+Math.PI,time*.9+e.id+Math.PI+2.2);g.stroke();
     // 十字星芒
     g.strokeStyle='rgba(255,246,214,0.85)';g.lineCap='round';g.lineWidth=Math.max(1,r*.16);
     for(let i=0;i<2;i++){const a=i*Math.PI/2+Math.PI/4,len=r*(1.7+.5*breathe);
       g.beginPath();g.moveTo(q.x-Math.cos(a)*len,q.y-Math.sin(a)*len);g.lineTo(q.x+Math.cos(a)*len,q.y+Math.sin(a)*len);g.stroke();}
     g.restore();
     // 菱形晶核
     g.save();g.translate(q.x,q.y);g.rotate(time*.8+e.id);
     const cg=g.createLinearGradient(-r,-r,r,r);
     cg.addColorStop(0,'#fffdf2');cg.addColorStop(.5,'#ffd591');cg.addColorStop(1,'#ff9c56');
     g.fillStyle=cg;g.beginPath();g.moveTo(0,-r);g.lineTo(r*.82,0);g.lineTo(0,r);g.lineTo(-r*.82,0);g.closePath();g.fill();
     g.strokeStyle='#fff8e6';g.lineWidth=1;g.stroke();
     g.fillStyle='rgba(255,255,255,0.7)';g.beginPath();g.moveTo(0,-r*.62);g.lineTo(r*.42,-r*.1);g.lineTo(0,r*.1);g.lineTo(-r*.42,-r*.1);g.closePath();g.fill();
     g.restore();
     // 寿命弧：10 秒后消失
     g.save();g.globalAlpha*=.72;g.lineWidth=1.6;g.strokeStyle='#ffe1a8';g.lineCap='round';
     g.beginPath();g.arc(q.x,q.y,r*2.5,-Math.PI/2,-Math.PI/2+TAU*clamp(e.t/10,0,1));g.stroke();g.restore();
   }
  }else if(e.k==='geoShards'){
   const u=clamp(e.age/.45,0,1),boost=clamp((e.bounces||1)-1,0,2),fine=m.courtMode==='3d'||true;
   g.globalAlpha*=1-u;
   // 折点闪光
   g.save();g.globalCompositeOperation='lighter';
   const flash=g.createRadialGradient(q.x,q.y,0,q.x,q.y,scale*(.35+boost*.12)*(1+u*.6));
   flash.addColorStop(0,`rgba(255,255,255,${.9*(1-u)})`);flash.addColorStop(.4,`rgba(255,214,140,${.5*(1-u)})`);flash.addColorStop(1,'rgba(255,160,90,0)');
   g.fillStyle=flash;g.beginPath();g.arc(q.x,q.y,scale*(.35+boost*.12)*(1+u*.6),0,TAU);g.fill();
   // 扩散光环
   g.strokeStyle=`rgba(255,232,180,${.8*(1-u)})`;g.lineWidth=Math.max(1.4,scale*.035*(1-u));
   g.beginPath();g.arc(q.x,q.y,scale*(.16+u*(.62+boost*.2)),0,TAU);g.stroke();
   g.restore();
   const n=fine?12:9;
   for(let i=0;i<n;i++){
     const angle=e.id+i*TAU/n,r=scale*(.15+u*(.7+boost*.2));
     g.save();g.translate(q.x+r*Math.cos(angle),q.y+r*Math.sin(angle));g.rotate(angle+u*2);
     // 拖尾
     g.fillStyle=`rgba(255,220,150,${.35*(1-u)})`;g.beginPath();g.moveTo(0,-3-boost);g.lineTo(-9-boost*2,0);g.lineTo(0,3+boost);g.closePath();g.fill();
     g.fillStyle=i%2?'#ffedb5':'#ff9c4d';g.beginPath();g.moveTo(0,-4-boost);g.lineTo(2.5,0);g.lineTo(0,4+boost);g.lineTo(-2.5,0);g.closePath();g.fill();
     g.fillStyle='rgba(255,255,255,0.75)';g.beginPath();g.moveTo(0,-4-boost);g.lineTo(1.2,-1);g.lineTo(0,0);g.lineTo(-1.2,-1);g.closePath();g.fill();
     g.restore();
   }
  }else if(e.k==='geoDash'){
   // 落点预告：渐隐光束 + 流动箭头 + 呼吸落点靶
   const a=pt(e.sx,.06,e.sz),b=pt(e.tx,.06,e.tz),pulse=.5+.5*Math.sin(time*5);
   const beam=g.createLinearGradient(a.x,a.y,b.x,b.y);
   beam.addColorStop(0,'rgba(255,220,156,0.10)');beam.addColorStop(1,'rgba(255,220,156,0.55)');
   g.save();g.globalAlpha*=.75;g.strokeStyle=beam;g.lineWidth=Math.max(3,scale*.11);g.lineCap='round';
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
   g.strokeStyle='#fff0c8';g.lineWidth=1.4;g.setLineDash([5,6]);g.lineDashOffset=-time*38;
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.setLineDash([]);
   // 沿光束滑向落点的光点
   for(let i=0;i<3;i++){const u=(time*.8+i/3)%1,px=a.x+(b.x-a.x)*u,py=a.y+(b.y-a.y)*u;
     g.fillStyle=`rgba(255,248,220,${Math.sin(Math.PI*u)*.9})`;g.beginPath();g.arc(px,py,Math.max(1.6,scale*.045),0,TAU);g.fill();}
   g.restore();
   g.save();g.globalAlpha*=.85;
   g.fillStyle=`rgba(255,190,110,${.10+.08*pulse})`;g.strokeStyle='#ffe2a6';g.lineWidth=1.5;
   g.beginPath();g.ellipse(b.x,b.y,scale*.24*(1+.08*pulse),scale*.08*(1+.08*pulse),0,0,TAU);g.fill();g.stroke();
   g.strokeStyle='rgba(255,240,205,0.7)';g.lineWidth=1;
   g.beginPath();g.ellipse(b.x,b.y,scale*.13,scale*.043,0,0,TAU);g.stroke();
   g.restore();
   g.save();g.fillStyle='#ffe9b8';g.beginPath();g.arc(a.x,a.y,Math.max(2.4,scale*.055),0,TAU);g.fill();
   g.strokeStyle='#fff8e6';g.lineWidth=1;g.stroke();g.restore();
  }else if(e.k==='geoLineReady'){
   // 折线准星：三段折线 + 旋转的瞄准括号 + 蓄势光晕
   const p=m.players[e.o],pts=[[p.x-p.dir*.25,p.y+2.15,p.z||0],[p.x+p.dir*.2,p.y+2.4,p.z||0],[p.x+p.dir*.55,p.y+2.1,p.z||0]];
   const proj=pts.map(v=>pt(...v)),pulse=.5+.5*Math.sin(time*6);
   g.save();g.globalAlpha*=.85;g.lineCap='round';g.lineJoin='round';
   g.strokeStyle=`rgba(255,190,110,${.28+.22*pulse})`;g.lineWidth=Math.max(4,scale*.13);
   path(pts);g.stroke();
   g.strokeStyle='#fff0c8';g.lineWidth=2;g.setLineDash([5,4]);g.lineDashOffset=-time*42;path(pts);g.stroke();g.setLineDash([]);
   for(const v of proj){g.fillStyle='#fff6dc';g.beginPath();g.arc(v.x,v.y,Math.max(2.2,scale*.05),0,TAU);g.fill();}
   // 末端箭头
   const tail=proj[1],tip=proj[2],ang=Math.atan2(tip.y-tail.y,tip.x-tail.x),ah=scale*.13;
   g.fillStyle='#fff6dc';g.beginPath();g.moveTo(tip.x+Math.cos(ang)*ah,tip.y+Math.sin(ang)*ah);
   g.lineTo(tip.x+Math.cos(ang+2.5)*ah,tip.y+Math.sin(ang+2.5)*ah);g.lineTo(tip.x+Math.cos(ang-2.5)*ah,tip.y+Math.sin(ang-2.5)*ah);g.closePath();g.fill();
   g.restore();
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
     const from=route[i-1]||a,p0=pt(...from),p1=pt(...point);
     // 宽光束底衬
     g.save();g.globalAlpha*=.30;g.strokeStyle=beamCol;g.lineWidth=corner.board?7:5.5;g.lineCap='round';path([from,point]);g.stroke();g.restore();
     // 高亮芯线
     g.save();g.globalAlpha*=.55;g.strokeStyle='#ffffff';g.lineWidth=corner.board?2.6:2;g.lineCap='round';path([from,point]);g.stroke();g.restore();
     // 流动虚线
     g.save();g.globalAlpha*=.9;g.setLineDash([6,5]);g.lineDashOffset=-time*45;g.lineWidth=corner.board?2.3:1.8;g.strokeStyle=beamCol;path([from,point]);g.stroke();g.restore();
     // 沿光束滑行的光子
     for(let j=0;j<2;j++){const u=(time*1.5+j/2+i*.27)%1;
       g.save();g.globalCompositeOperation='lighter';g.fillStyle=beamCol;g.globalAlpha*=Math.sin(Math.PI*u);
       g.beginPath();g.arc(p0.x+(p1.x-p0.x)*u,p0.y+(p1.y-p0.y)*u,Math.max(2,scale*.05),0,TAU);g.fill();g.restore();}
     colored||=!!corner.prism;
   });
   g.save();g.globalAlpha*=.72;g.setLineDash([5,5]);g.lineDashOffset=-time*45;g.strokeStyle=colored?'#82f7dc':'#ffe39c';g.lineWidth=1.8;path([route.at(-1),...(e.arc||[]),c]);g.stroke();g.restore();
   for(const [i,point] of route.entries()){
    const v=pt(...point),dr=e.route[i].board?5.5:3.5;
    // 折点闪光
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=.55;
    const fg=g.createRadialGradient(v.x,v.y,0,v.x,v.y,dr*3);
    fg.addColorStop(0,cornerGlow(e.route[i]));fg.addColorStop(1,'rgba(255,220,160,0)');
    g.fillStyle=fg;g.beginPath();g.arc(v.x,v.y,dr*3,0,TAU);g.fill();g.restore();
    g.fillStyle=e.route[i].prism?'#b8fff0':'#fff6d6';g.strokeStyle=e.route[i].prism?'#5ce8cc':'#ffbe64';g.lineWidth=1.2;
    g.beginPath();g.moveTo(v.x,v.y-dr);g.lineTo(v.x+dr,v.y);g.lineTo(v.x,v.y+dr);g.lineTo(v.x-dr,v.y);g.closePath();g.fill();g.stroke();
   }
   const end=pt(...c);g.save();g.strokeStyle=colored?'#82f7dc':'#ffe39c';g.lineWidth=1.6;
   g.beginPath();g.ellipse(end.x,end.y,scale*.28,scale*.09,0,0,TAU);g.stroke();
   g.globalAlpha*=.4;g.fillStyle=colored?'#82f7dc':'#ffe39c';g.beginPath();g.ellipse(end.x,end.y,scale*.28,scale*.09,0,0,TAU);g.fill();g.restore();
  }else{
   // 几何脉冲：双层扩散环 + 十字光针
   const u=clamp(e.age/.3,0,1);
   g.save();g.globalAlpha*=clamp(e.t/.3,0,1)*(1-u*.75);g.lineCap='round';
   g.strokeStyle=col;g.lineWidth=Math.max(1.6,scale*.045*(1-u));
   g.beginPath();g.arc(q.x,q.y,scale*(.1+.45*u),0,TAU);g.stroke();
   g.globalAlpha*=.5;g.lineWidth=1.2;
   g.beginPath();g.arc(q.x,q.y,scale*(.06+.30*u),0,TAU);g.stroke();
   g.globalAlpha/=.5;
   for(let i=0;i<4;i++){const a=i*TAU/4+Math.PI/4,r0=scale*(.12+.3*u),r1=scale*(.22+.6*u);
     g.beginPath();g.moveTo(q.x+Math.cos(a)*r0,q.y+Math.sin(a)*r0);g.lineTo(q.x+Math.cos(a)*r1,q.y+Math.sin(a)*r1);g.stroke();}
   g.restore();
  }
  g.restore();
 };
 const cornerGlow=corner=>corner.prism?'rgba(150,255,236,0.75)':'rgba(255,232,180,0.75)';
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
(function(G){
 const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2;
 // 猴子 · 藤蔓弹弓 & 筋斗云补追：活藤编织弓臂 + 木结双锚 + 蓄力弹性兜网 + 崩射落叶震波（2D/3D 共用）
 F.balanceCourt=function(g,e,m,project,time){
  const q=project(e.x,e.y,e.z||0),k=q.k||40;
  const leaf=(x,y,ang,sz,col)=>{g.save();g.translate(x,y);g.rotate(ang);g.fillStyle=col;g.strokeStyle='#dcffa8';g.lineWidth=.7;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(sz*.55,-sz*.4,sz,0);g.quadraticCurveTo(sz*.55,sz*.4,0,0);g.fill();g.stroke();g.restore();};
  g.save();g.globalAlpha*=Y.clamp(e.t/.3,0,1)*Y.serveDeviceOpacity(m,e);
  if(e.k==='cloudRest'){
   // 筋斗云：体积云团 + 卷云纹 + 上升金尘 + 底部托影
   const bob=Math.sin(time*2.2)*k*.03,cy=q.y+bob;
   // 底部托影
   g.fillStyle='rgba(20,40,30,0.22)';g.beginPath();g.ellipse(q.x,q.y+k*.2,k*.62,k*.13,0,0,TAU);g.fill();
   // 外发光
   const gl=g.createRadialGradient(q.x,cy,2,q.x,cy,k*.9);gl.addColorStop(0,'rgba(255,236,160,0.50)');gl.addColorStop(.55,'rgba(255,214,110,0.16)');gl.addColorStop(1,'rgba(255,212,102,0)');
   g.fillStyle=gl;g.beginPath();g.ellipse(q.x,cy,k*.9,k*.32,0,0,TAU);g.fill();
   // 云团：几团错落的圆叠出蓬松体积
   const puffs=[[-.44,.02,.26],[-.16,-.10,.33],[.16,-.07,.31],[.44,.03,.25],[0,.06,.36]];
   for(const [dx,dy,r] of puffs){
    const px=q.x+dx*k,py=cy+dy*k,pr=r*k;
    const pg=g.createRadialGradient(px-pr*.3,py-pr*.4,0,px,py,pr);
    pg.addColorStop(0,'rgba(255,255,248,0.95)');pg.addColorStop(.6,'rgba(255,244,206,0.78)');pg.addColorStop(1,'rgba(255,214,130,0.45)');
    g.fillStyle=pg;g.beginPath();g.arc(px,py,pr,0,TAU);g.fill();
   }
   // 云底暖金描边
   g.strokeStyle='#ffd97a';g.lineWidth=1.6;
   g.beginPath();g.ellipse(q.x,cy+k*.07,k*.6,k*.15,0,0.1,Math.PI-.1);g.stroke();
   // 卷云纹：三道随时间旋转的螺旋
   g.strokeStyle='rgba(255,200,96,0.75)';g.lineWidth=Math.max(1.4,k*.03);g.lineCap='round';
   for(let i=0;i<3;i++){
    const cx=q.x+(i-1)*k*.3,cyy=cy-k*.02+Math.sin(time*1.6+i)*k*.02;
    g.beginPath();
    for(let j=0;j<=14;j++){const u=j/14,a=time*.9+i*2.1+u*4.6,r=k*.11*(1-u*.72);
      const px=cx+Math.cos(a)*r,py=cyy+Math.sin(a)*r*.7;j?g.lineTo(px,py):g.moveTo(px,py);}
    g.stroke();
   }
   // 上升的金尘
   for(let i=0;i<6;i++){
    const u=(time*.5+i/6)%1,a=i*2.4,r=k*(.2+.4*((i*37)%10)/10);
    g.fillStyle=`rgba(255,240,180,${.85*Math.sin(Math.PI*u)})`;
    g.beginPath();g.arc(q.x+Math.cos(a)*r,cy-k*.1-u*k*.55,Math.max(1.2,k*.022),0,TAU);g.fill();
   }
   g.font=Y.canvasFont(10, 700);g.fillStyle='#ffe8ae';g.textAlign='center';g.fillText('筋斗云 · 再追一次',q.x,cy-k*.42);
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
   // 中心闪光
   g.save();g.globalCompositeOperation='lighter';
   const fl=g.createRadialGradient(q.x,q.y,0,q.x,q.y,rad*.8);
   fl.addColorStop(0,`rgba(255,255,230,${.9*(1-u)})`);fl.addColorStop(.45,`rgba(226,255,150,${.45*(1-u)})`);fl.addColorStop(1,'rgba(160,240,110,0)');
   g.fillStyle=fl;g.beginPath();g.arc(q.x,q.y,rad*.8,0,TAU);g.fill();g.restore();
   // 三层冲击环
   g.strokeStyle='#e6ff96';g.lineWidth=2.2+2.4*strength*(1-u*.6);g.beginPath();g.arc(q.x,q.y,rad,0,TAU);g.stroke();
   g.strokeStyle='#8ef264';g.lineWidth=1.4;g.beginPath();g.arc(q.x,q.y,rad*.62,0,TAU);g.stroke();
   g.strokeStyle='rgba(200,255,150,0.55)';g.lineWidth=1;g.beginPath();g.arc(q.x,q.y,rad*.38,0,TAU);g.stroke();
   // 崩开的藤丝：向四周弹出的弧线
   g.strokeStyle=`rgba(214,255,140,${.8*(1-u)})`;g.lineWidth=Math.max(1.4,k*.03);g.lineCap='round';
   for(let i=0;i<8;i++){
    const a=i*TAU/8+u*.5,r0=rad*.5,r1=rad*(.95+(i%2)*.3);
    g.beginPath();g.moveTo(q.x+Math.cos(a)*r0,q.y+Math.sin(a)*r0);
    g.quadraticCurveTo(q.x+Math.cos(a+.3)*(r0+r1)/2,q.y+Math.sin(a+.3)*(r0+r1)/2,q.x+Math.cos(a)*r1,q.y+Math.sin(a)*r1);g.stroke();
   }
   // 飞散的叶片
   const n=9;
   for(let i=0;i<n;i++){
    const a=i*TAU/n+u*.7,d=rad*(.65+(i%2)*.28);
    leaf(q.x+Math.cos(a)*d,q.y+Math.sin(a)*d,a+u*3,Math.max(6,k*.15)*(1-u*.35),i%2?'#d8ff88':'#72dc54');
   }
   // 金汁星芒
   for(let i=0;i<5;i++){
    const a=i*TAU/5-u*1.4,d=rad*(.4+(i%3)*.18);
    g.fillStyle=`rgba(255,240,170,${.9*(1-u)})`;
    g.save();g.translate(q.x+Math.cos(a)*d,q.y+Math.sin(a)*d);g.rotate(a+time*4);
    g.beginPath();for(let j=0;j<8;j++){const rr=(j%2?1:2.4)*Math.max(2,k*.028),aa=j*TAU/8;g.lineTo(Math.cos(aa)*rr,Math.sin(aa)*rr);}
    g.closePath();g.fill();g.restore();
   }
  }g.restore();
};
 const air=F.air;F.air=function(R,g,m,o,dt){air.call(this,R,g,m,o,dt);for(const e of m.ents||[])if(['vineNet','vineSnap','cloudRest'].includes(e.k))F.balanceCourt(g,e,m,(x,y)=>({x:R.sx(x),y:R.sy(y),k:R.sc}),R.time);};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 果哥（金币 / 红包 / 筹码 / 负债铁栏 / 喷射装备）、田楚（镜水虚影）、
 * 朱老师（棋局 / 标志桶）的装置绘制。
 * 全部写成 project(x,y,z)→{x,y,k} 投影式，2D 与 3D 共用同一份矢量。 */
(function(G){
  'use strict';
  const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp,lerp}=Y;
  const GOLD=['#fff3b8','#ffd23f','#e0a020','#a8710c'];
  const pt=(project,x,y,z)=>{const q=project(x,y,z||0);return Array.isArray(q)?{x:q[0],y:q[1],k:0}:q;};
  /** 地面椭圆环（按投影逐点连线，2D 的斜投影与 3D 相机都成立） */
  function floorRing(g,project,cx,cz,r,stroke,lw,fill,alpha=1,y=.02){
    const c=pt(project,cx,y,cz),k=c.k||1;
    g.save();g.globalAlpha*=alpha;
    g.beginPath();
    for(let i=0;i<=40;i++){const a=i/40*TAU,q=pt(project,cx+Math.cos(a)*r,y,cz+Math.sin(a)*r);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
    g.restore();return c;
  }
  /** 四角星芒 */
  function glint(g,x,y,r,alpha,rot=0){
    if(alpha<=0)return;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=alpha;g.translate(x,y);g.rotate(rot);
    g.fillStyle='#fff6cf';g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8,rr=i%2?r*.16:r;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}
    g.closePath();g.fill();g.restore();
  }

  // —— 果哥：机会价金币（被动）。立体币缘 + 齿边 + 浮雕 ¥ + 扫光 + 地面光晕 ——
  F.coinArt=function(g,e,project,time){
    const bob=.35+Math.sin(time*4)*.05,c=pt(project,e.x,bob,e.z||0),k=c.k,r=k*.1;
    const spin=Math.abs(Math.cos(time*4)),sq=Math.max(.14,spin);
    const lit=!!e.got,tint=lit?['#eafff2','#7dffb0','#3fcf86','#1f7d52']:GOLD;
    floorRing(g,project,e.x,e.z||0,.16,null,0,'rgba(0,0,0,0.28)',1,0);
    floorRing(g,project,e.x,e.z||0,.3,lit?'rgba(125,255,176,0.5)':'rgba(255,210,63,0.45)',Math.max(1,k*.018),lit?'rgba(125,255,176,0.10)':'rgba(255,210,63,0.10)',.6+.4*Math.sin(time*5));
    g.save();g.translate(c.x,c.y);
    // 币身厚度：侧转时露出侧面
    const edge=r*.22*(1-sq);
    g.fillStyle=tint[3];g.beginPath();g.ellipse(edge,0,r*sq,r,0,0,TAU);g.fill();
    const face=g.createLinearGradient(-r*sq,0,r*sq,0);
    face.addColorStop(0,tint[2]);face.addColorStop(.32,tint[1]);face.addColorStop(.55,tint[0]);face.addColorStop(1,tint[2]);
    g.fillStyle=face;g.beginPath();g.ellipse(0,0,r*sq,r,0,0,TAU);g.fill();
    g.strokeStyle=tint[3];g.lineWidth=Math.max(1,r*.09);g.stroke();
    // 齿边
    g.strokeStyle=tint[0];g.globalAlpha=.75;g.lineWidth=Math.max(.8,r*.05);g.setLineDash([r*.13,r*.11]);
    g.beginPath();g.ellipse(0,0,r*sq*.82,r*.82,0,0,TAU);g.stroke();g.setLineDash([]);g.globalAlpha=1;
    // 浮雕 ¥
    if(sq>.45){
      g.fillStyle=tint[3];g.font=Y.canvasFont(Math.max(7,r*1.15),900);g.textAlign='center';g.textBaseline='middle';
      g.fillText('¥',0,r*.06);
      g.fillStyle=tint[0];g.globalAlpha=.55;g.fillText('¥',-r*.03,r*.03);g.globalAlpha=1;
    }
    // 扫光
    const sweep=((time*.7)%1)*2-1;
    if(sq>.3){g.save();g.beginPath();g.ellipse(0,0,r*sq,r,0,0,TAU);g.clip();
      g.globalCompositeOperation='lighter';g.fillStyle='rgba(255,255,255,0.42)';
      g.beginPath();g.moveTo((sweep-.2)*r*sq,-r);g.lineTo((sweep+.2)*r*sq,-r);g.lineTo((sweep+.05)*r*sq,r);g.lineTo((sweep-.35)*r*sq,r);g.closePath();g.fill();
      g.restore();}
    g.restore();
    glint(g,c.x+r*.55,c.y-r*.62,r*.5,.55+.45*Math.sin(time*6),time*.6);
    if(lit)for(let i=0;i<4;i++){const u=((time*.8+i*.25)%1);g.save();g.globalAlpha=(1-u)*.8;g.fillStyle='#b8ffd6';
      g.beginPath();g.arc(c.x+Math.sin(i*2.1)*r*(.8+u),c.y-r*(.9+u*2.2),Math.max(1,r*.09*(1-u)),0,TAU);g.fill();g.restore();}
    return c;
  };

  // —— 果哥：套牢 / 购入变卖时的金币四散。带拖尾、落地弹跳、星芒 ——
  F.coinsArt=function(g,e,project,time,fine){
    const u=1-clamp(e.t/.9,0,1),n=fine?12:8,c=pt(project,e.x,e.y,e.z||0),k=c.k;
    if(u<.35){const f=1-u/.35;g.save();g.globalCompositeOperation='lighter';
      const fl=g.createRadialGradient(c.x,c.y,0,c.x,c.y,k*.5);
      fl.addColorStop(0,`rgba(255,250,210,${.85*f})`);fl.addColorStop(.5,`rgba(255,210,63,${.35*f})`);fl.addColorStop(1,'rgba(255,210,63,0)');
      g.fillStyle=fl;g.beginPath();g.arc(c.x,c.y,k*.5,0,TAU);g.fill();g.restore();}
    for(let i=0;i<n;i++){
      const a=i/n*TAU+.3,d=u*(.75+((i*7)%5)/5*.55),drop=u*u*(.9+((i*3)%4)/4*.5);
      const px=e.x+Math.cos(a)*d,py=Math.max(.05,e.y+Math.sin(a)*d*.8-drop*.8);
      const q=pt(project,px,py,(e.z||0)+Math.sin(a)*d*.4);
      if(fine){const b=pt(project,e.x+Math.cos(a)*d*.72,e.y+Math.sin(a)*d*.58-drop*.5,(e.z||0)+Math.sin(a)*d*.3);
        g.save();g.globalAlpha=(1-u)*.35;g.strokeStyle='#ffd23f';g.lineWidth=Math.max(1,q.k*.03);g.lineCap='round';
        g.beginPath();g.moveTo(b.x,b.y);g.lineTo(q.x,q.y);g.stroke();g.restore();}
      const sq=Math.abs(Math.cos(time*9+i*1.3)),r=q.k*(.055+((i*5)%3)*.008);
      g.save();g.globalAlpha=1-u*.75;g.translate(q.x,q.y);
      g.fillStyle=GOLD[3];g.beginPath();g.ellipse(r*.2*(1-sq),0,r*Math.max(.15,sq),r,0,0,TAU);g.fill();
      g.fillStyle=i%2?GOLD[1]:GOLD[0];g.beginPath();g.ellipse(0,0,r*Math.max(.15,sq),r,0,0,TAU);g.fill();
      g.strokeStyle=GOLD[3];g.lineWidth=Math.max(.8,r*.16);g.stroke();
      g.restore();
      if(i%3===0)glint(g,q.x+r,q.y-r,r*.7,(1-u)*(.5+.5*Math.sin(time*12+i)),time+i);
    }
  };

  // —— 果哥：负债入狱。铁栏带铆钉与高光、落地冲击环、锁头、消散时碎成光点 ——
  F.jailArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const u=1-clamp(e.t/1.2,0,1),drop=clamp(u/.18,0,1),fade=u<.6?1:1-(u-.6)/.4;
    const top=2.6+(1-drop*drop)*3,px=player.x,pz=player.z||0,base=Math.max(0,top-2.6);
    // 铁栏沿屏幕横向展开：2D 投影下是 x，3D 相机下可能是 z（取投影后更宽的那一轴）
    const o=pt(project,px,0,pz),alongX=Math.abs(pt(project,px+1,0,pz).x-o.x),alongZ=Math.abs(pt(project,px,0,pz+1).x-o.x);
    const along=alongX>=alongZ?'x':'z';
    const at=(d,y)=>along==='x'?pt(project,px+d,y,pz):pt(project,px,y,pz+d);
    const a=at(-.55,base),b=at(.55,top),k=b.k;
    g.save();g.globalAlpha*=fade;
    // 落地冲击环与尘土
    if(drop>=1&&u<.55){const f=1-clamp((u-.18)/.37,0,1);
      floorRing(g,project,px,pz,.5+u*1.1,'rgba(220,228,240,0.8)',Math.max(1.5,k*.03),null,f);
      for(let i=0;i<8;i++){const ang=i*TAU/8+.2,rr=.45+u*.9,q=pt(project,px+Math.cos(ang)*rr,.05,pz+Math.sin(ang)*rr);
        g.save();g.globalAlpha*=f*.7;g.fillStyle='#cfd6e2';g.beginPath();g.arc(q.x,q.y,Math.max(1,k*.035*(1-u)),0,TAU);g.fill();g.restore();}}
    // 竖栏：金属渐变 + 高光 + 铆钉（按屏幕 x 从远到近画，保证遮挡正确）
    const bars=[-2,-1,0,1,2].map(i=>({i,q:at(i*.22,top),bot:at(i*.22,base)})).sort((m,n)=>m.q.x-n.q.x);
    for(const {q,bot} of bars){
      const w=Math.max(2,k*.07);
      const gr=g.createLinearGradient(q.x-w/2,0,q.x+w/2,0);
      gr.addColorStop(0,'#3d424c');gr.addColorStop(.3,'#c9cfd9');gr.addColorStop(.5,'#f2f5fa');gr.addColorStop(.75,'#8a909c');gr.addColorStop(1,'#2f333b');
      g.fillStyle=gr;g.fillRect(q.x-w/2,q.y,w,bot.y-q.y);
      if(fine){g.fillStyle='rgba(255,255,255,0.55)';g.fillRect(q.x-w*.12,q.y,w*.14,bot.y-q.y);
        g.fillStyle='#20242b';for(const f of [.06,.94]){g.beginPath();g.arc(q.x,q.y+(bot.y-q.y)*f,Math.max(.8,w*.2),0,TAU);g.fill();}}
    }
    // 上下横梁 + 锁头
    const bw=Math.abs(b.x-a.x),bx=Math.min(a.x,b.x);
    for(const [yy,hh] of [[b.y-k*.09,k*.11],[a.y-k*.06,k*.09]]){
      const bg=g.createLinearGradient(0,yy,0,yy+hh);
      bg.addColorStop(0,'#5c626e');bg.addColorStop(.4,'#2f333b');bg.addColorStop(1,'#171a20');
      g.fillStyle=bg;Y.rr(g,bx,yy,bw,hh,Math.max(1,hh*.3));g.fill();
      g.strokeStyle='rgba(255,255,255,0.28)';g.lineWidth=1;g.stroke();
    }
    const lx=(a.x+b.x)/2,ly=b.y+(a.y-b.y)*.5;
    g.fillStyle='#ffd23f';g.strokeStyle='#8a5a08';g.lineWidth=Math.max(1,k*.014);
    Y.rr(g,lx-k*.07,ly-k*.05,k*.14,k*.13,2);g.fill();g.stroke();
    g.beginPath();g.arc(lx,ly-k*.05,k*.045,Math.PI,0);g.stroke();
    g.fillStyle='#3a2604';g.beginPath();g.arc(lx,ly+k*.01,Math.max(1,k*.018),0,TAU);g.fill();
    g.restore();
    // 消散：铁栏碎成上升光点
    if(u>.6&&fine){const f=(u-.6)/.4;
      for(let i=0;i<14;i++){const q=at(((i*37)%11)/11*1.1-.55,base+((i*53)%7)/7*2.6+f*.5);
        g.save();g.globalAlpha=(1-f)*.8;g.fillStyle=i%2?'#dfe6f0':'#ffd23f';
        g.fillRect(q.x-k*.02,q.y-k*.02,k*.04*(1-f*.5),k*.04*(1-f*.5));g.restore();}}
  };

  // —— 果哥：红包。飘落时带丝带拖尾，落地有金雾与扩散环 ——
  F.packetArt=function(g,e,project,time,fine){
    const fall=clamp((e.age+(e.fallPause||0))/(e.fall||.45),0,1),y=(1-fall*fall)*3.4;
    const fade=clamp(e.t/.35,0,1),landed=fall>=1,c=pt(project,e.x,y,e.z||0),k=c.k,sz=k*.2;
    g.save();g.globalAlpha*=fade;
    if(landed){
      const pulse=.5+.5*Math.sin(time*6+(e.ph||0));
      floorRing(g,project,e.x,e.z||0,.34,`rgba(255,220,120,${.35+.25*pulse})`,Math.max(1.2,k*.02),'rgba(255,210,80,0.16)');
      floorRing(g,project,e.x,e.z||0,.2+((time*.6+(e.ph||0))%1)*.2,`rgba(255,236,170,${.5*(1-((time*.6+(e.ph||0))%1))})`,Math.max(1,k*.014));
    }else floorRing(g,project,e.x,e.z||0,.18*fall+0.04,'rgba(0,0,0,0.25)',1,'rgba(0,0,0,0.25)');
    // 飘落拖尾
    if(!landed&&fine){g.save();g.globalCompositeOperation='lighter';
      for(let i=1;i<=4;i++){const yy=y+i*.22,q=pt(project,e.x+Math.sin(time*8+(e.ph||0)+i)*.05,yy,e.z||0);
        g.globalAlpha*=1-i/5;g.fillStyle='rgba(255,190,120,0.35)';
        g.beginPath();g.ellipse(q.x,q.y,sz*.5*(1-i/6),sz*.7*(1-i/6),0,0,TAU);g.fill();}
      g.restore();}
    g.translate(c.x,c.y-(landed?sz*.28:0));
    g.rotate(landed?-.12+Math.sin(time*2+(e.ph||0))*.04:Math.sin(time*8+(e.ph||0))*.7);
    if(landed)g.scale(1,.62);
    if(fine){g.save();g.globalCompositeOperation='lighter';
      const halo=g.createRadialGradient(0,0,sz*.2,0,0,sz*1.5);
      halo.addColorStop(0,'rgba(255,200,120,0.35)');halo.addColorStop(1,'rgba(255,200,120,0)');
      g.fillStyle=halo;g.beginPath();g.arc(0,0,sz*1.5,0,TAU);g.fill();g.restore();}
    Y.MarketArt.envelope(g,sz*1.2);
    g.restore();
    if(landed)glint(g,c.x+sz*.5,c.y-sz*.5,sz*.4,.35+.65*Math.max(0,Math.sin(time*5+(e.ph||0))),time*.8);
    return c;
  };

  // —— 果哥：押注筹码。给 MarketArt 的筹码堆加桌面光晕、落下冲击环与赔率牌 ——
  F.chipsArt=function(g,e,project,time,fine){
    const c=pt(project,e.x,e.y-.28,e.z||0),k=c.k,u=clamp(e.age,0,1);
    if(u<.3){const f=1-u/.3;floorRing(g,project,e.x,e.z||0,.2+u*.9,`rgba(255,219,149,${.8*f})`,Math.max(1.5,k*.03));}
    if(fine){g.save();g.globalCompositeOperation='lighter';
      const halo=g.createRadialGradient(c.x,c.y-k*.2,0,c.x,c.y-k*.2,k*.7);
      halo.addColorStop(0,`rgba(255,210,120,${.30*(1-u)})`);halo.addColorStop(1,'rgba(255,210,120,0)');
      g.fillStyle=halo;g.beginPath();g.arc(c.x,c.y-k*.2,k*.7,0,TAU);g.fill();g.restore();}
    Y.MarketArt.betChips(g,c.x,c.y,k,e);
    // 赔率牌
    const rise=clamp(u*2.2,0,1),ty=c.y-k*(.95+rise*.12);
    g.save();g.globalAlpha*=clamp(u*4,0,1)*clamp((1-u)*4,0,1);
    const w=k*.62,h=k*.3;
    g.fillStyle='rgba(10,16,30,0.82)';g.strokeStyle='#ffd23f';g.lineWidth=Math.max(1,k*.016);
    Y.rr(g,c.x-w/2,ty-h/2,w,h,h*.3);g.fill();g.stroke();
    g.fillStyle='#ffe9a8';g.font=Y.canvasFont(Math.max(9,k*.17),800);g.textAlign='center';g.textBaseline='middle';
    g.fillText('押 ×'+(e.odds||2),c.x,ty+h*.04);
    g.restore();
    glint(g,c.x-k*.3,c.y-k*.55,k*.16,.5+.5*Math.sin(time*8),time);
  };

  // —— 果哥：喷射跑鞋 / 动力战衣 / 火箭喷射器 ——
  F.jetArt=function(g,e,project,time,kind,fine){
    const c=pt(project,e.x,e.y||0,e.z||0),k=c.k;
    if(kind==='jetStep'){ // 青白气浪：多层渐隐弧 + 地面尘环
      const u=1-clamp(e.t/.35,0,1),d=e.dir||1;
      g.save();g.globalAlpha*=(1-u);
      floorRing(g,project,e.x,e.z||0,.16+u*.34,'rgba(124,226,255,0.7)',Math.max(1.2,k*.02));
      for(let i=0;i<(fine?4:2);i++){
        const ox=-d*k*(.1+u*.36+i*.11),h=k*(.2-i*.03);
        const gr=g.createLinearGradient(c.x+ox,c.y-h,c.x+ox,c.y+h*.2);
        gr.addColorStop(0,'rgba(124,226,255,0)');gr.addColorStop(.45,'rgba(190,244,255,0.95)');gr.addColorStop(1,'rgba(124,226,255,0)');
        g.strokeStyle=gr;g.lineWidth=Math.max(1.6,k*.03*(1-i*.18));g.lineCap='round';
        g.beginPath();g.moveTo(c.x+ox,c.y-h);g.quadraticCurveTo(c.x+ox-d*k*.14,c.y-h*.35,c.x+ox-d*k*.2,c.y+h*.1);g.stroke();
      }
      g.restore();
    }else if(kind==='suitShield'){ // 翠青护盾：六边形蜂巢纹 + 双层波纹
      const u=1-clamp(e.t/.55,0,1),rx=k*(.38+u*.45),ry=k*(.65+u*.35);
      g.save();g.globalAlpha*=1-u;g.translate(c.x,c.y);
      const sg=g.createRadialGradient(0,0,rx*.2,0,0,ry);
      sg.addColorStop(0,'rgba(82,227,168,0)');sg.addColorStop(.75,'rgba(82,227,168,0.20)');sg.addColorStop(1,'rgba(180,255,220,0.34)');
      g.fillStyle=sg;g.beginPath();g.ellipse(0,0,rx,ry,0,0,TAU);g.fill();
      g.save();g.beginPath();g.ellipse(0,0,rx,ry,0,0,TAU);g.clip();
      if(fine){g.strokeStyle='rgba(200,255,230,0.5)';g.lineWidth=Math.max(.8,k*.012);
        const s=k*.11;for(let row=-6;row<=6;row++)for(let col=-6;col<=6;col++){
          const hx=col*s*1.5,hy=row*s*1.732+(col%2?s*.866:0);
          g.beginPath();for(let i=0;i<6;i++){const a=i*TAU/6+Math.PI/6;g.lineTo(hx+Math.cos(a)*s,hy+Math.sin(a)*s);}g.closePath();g.stroke();}
        const sy=-ry+((time*1.6)%1)*ry*2;g.fillStyle='rgba(220,255,240,0.35)';g.fillRect(-rx,sy-ry*.04,rx*2,ry*.08);
      }
      g.restore();
      g.strokeStyle='#52e3a8';g.lineWidth=Math.max(2,k*.032);g.beginPath();g.ellipse(0,0,rx,ry,0,0,TAU);g.stroke();
      g.strokeStyle='rgba(200,255,230,0.7)';g.lineWidth=Math.max(1,k*.014);g.beginPath();g.ellipse(0,0,rx*.86,ry*.88,0,0,TAU);g.stroke();
      g.restore();
    }else{ // jetBoost：暖橙点火环 + 向下喷射的焰舌
      const u=1-clamp(e.t/.45,0,1);
      g.save();g.globalAlpha*=1-u;g.translate(c.x,c.y);
      g.globalCompositeOperation='lighter';
      const fl=g.createRadialGradient(0,0,0,0,0,k*(.3+u*.3));
      fl.addColorStop(0,`rgba(255,240,200,${.8*(1-u)})`);fl.addColorStop(.5,`rgba(255,152,72,${.4*(1-u)})`);fl.addColorStop(1,'rgba(255,120,40,0)');
      g.fillStyle=fl;g.beginPath();g.arc(0,0,k*(.3+u*.3),0,TAU);g.fill();
      g.globalCompositeOperation='source-over';
      g.strokeStyle='#ff9848';g.lineWidth=Math.max(2,k*.03);
      g.beginPath();g.ellipse(0,0,k*(.2+u*.42),k*(.07+u*.12),0,0,TAU);g.stroke();
      g.strokeStyle='rgba(255,220,170,0.8)';g.lineWidth=Math.max(1,k*.014);
      g.beginPath();g.ellipse(0,0,k*(.13+u*.3),k*(.045+u*.08),0,0,TAU);g.stroke();
      if(fine)for(let i=0;i<5;i++){const a=i*TAU/5+time*3,rr=k*(.2+u*.42);
        g.fillStyle='rgba(255,200,130,0.85)';g.beginPath();g.arc(Math.cos(a)*rr,Math.sin(a)*rr*k*.3/k,Math.max(1,k*.022),0,TAU);g.fill();}
      g.restore();
    }
  };

  // —— 田楚：水中月虚影。水镜涟漪 + 月牙倒影 + 升腾水雾 ——
  F.ghostArt=function(g,e,project,time,fine){
    const a=clamp(e.t/1.6,0,1)*.7,c=pt(project,e.x,.02,e.z||0),k=c.k;
    floorRing(g,project,e.x,e.z||0,.34,`rgba(160,230,255,${a})`,Math.max(1.5,k*.022),`rgba(120,210,255,${a*.22})`);
    floorRing(g,project,e.x,e.z||0,.16,`rgba(200,245,255,${a*.8})`,Math.max(1,k*.014),`rgba(160,230,255,${a*.35})`);
    if(fine){
      // 向外扩散的涟漪
      for(let i=0;i<3;i++){const u=((time*.55+i/3)%1);
        floorRing(g,project,e.x,e.z||0,.1+u*.34,`rgba(200,245,255,${a*(1-u)*.9})`,Math.max(1,k*.012));}
      // 月牙倒影
      g.save();g.globalAlpha*=a*1.1;g.translate(c.x,c.y);
      g.fillStyle='rgba(220,250,255,0.85)';
      g.beginPath();g.ellipse(0,0,k*.11,k*.035,0,0,TAU);g.fill();
      g.globalCompositeOperation='destination-out';g.beginPath();g.ellipse(k*.045,-k*.012,k*.095,k*.03,0,0,TAU);g.fill();
      g.restore();
      // 升腾水雾
      for(let i=0;i<5;i++){const u=((time*.5+i*.2)%1),q=pt(project,e.x+Math.sin(i*2.3+time)*.12,.02+u*.5,e.z||0);
        g.save();g.globalAlpha*=a*(1-u)*.7;g.fillStyle='#c8f6ff';
        g.beginPath();g.arc(q.x,q.y,Math.max(1,k*.03*(1-u*.5)),0,TAU);g.fill();g.restore();}
    }
    return c;
  };

  // —— 朱老师：标志桶。立体反光锥 + 白色反光带 + 底座 + 脉冲警戒圈 + 倒影 ——
  F.coneArt=function(g,e,project,time,fine){
    const c=pt(project,e.x,0,e.z||0),k=c.k,h=k*.5,w=k*.18,pulse=.5+.5*Math.sin(time*6);
    floorRing(g,project,e.x,e.z||0,.36,`rgba(255,175,85,${.45+.35*pulse})`,Math.max(1.2,k*.02),`rgba(255,140,40,${.12+.08*pulse})`);
    if(fine)for(let i=0;i<2;i++){const u=((time*.7+i*.5)%1);
      floorRing(g,project,e.x,e.z||0,.2+u*.3,`rgba(255,200,130,${.6*(1-u)})`,Math.max(1,k*.014));}
    floorRing(g,project,e.x,e.z||0,.24,null,0,'rgba(0,0,0,0.32)');
    g.save();g.translate(c.x,c.y);
    // 底座
    const base=g.createLinearGradient(-w*1.3,0,w*1.3,0);
    base.addColorStop(0,'#7c2c06');base.addColorStop(.4,'#e0601a');base.addColorStop(1,'#6b2405');
    g.fillStyle=base;Y.rr(g,-w*1.28,-k*.04,w*2.56,k*.06,2);g.fill();
    // 锥体
    const cg=g.createLinearGradient(-w,0,w,0);
    cg.addColorStop(0,'#c84b0c');cg.addColorStop(.32,'#ff8e2b');cg.addColorStop(.5,'#ffb057');cg.addColorStop(.68,'#ff6a12');cg.addColorStop(1,'#9e3808');
    g.fillStyle=cg;g.beginPath();g.moveTo(-w,-k*.02);g.lineTo(-w*.22,-h);g.lineTo(w*.22,-h);g.lineTo(w,-k*.02);g.closePath();g.fill();
    // 白色反光带（随锥面收窄）
    g.fillStyle='#fff9ee';
    for(const f of [.34,.64]){const a0=w*(1-f*.78),a1=w*(1-(f+.11)*.78);
      g.beginPath();g.moveTo(-a0,-h*f);g.lineTo(-a1,-h*(f+.11));g.lineTo(a1,-h*(f+.11));g.lineTo(a0,-h*f);g.closePath();g.fill();}
    // 锥顶高光与描边
    g.strokeStyle='rgba(255,225,185,0.6)';g.lineWidth=1;g.beginPath();g.moveTo(-w,-k*.02);g.lineTo(-w*.22,-h);g.lineTo(w*.22,-h);g.lineTo(w,-k*.02);g.stroke();
    g.fillStyle='rgba(255,255,255,0.5)';g.beginPath();g.moveTo(-w*.1,-h*.96);g.lineTo(w*.02,-h*.96);g.lineTo(w*.3,-k*.06);g.lineTo(-w*.02,-k*.06);g.closePath();g.fill();
    g.fillStyle='#d9540e';g.beginPath();g.ellipse(0,-h,w*.22,k*.022,0,0,TAU);g.fill();
    g.restore();
    glint(g,c.x+w*.3,c.y-h*.98,k*.07,.4+.6*pulse,time);
    return c;
  };

  // —— 朱老师：棋局。棋子（立体玉石）、落点虚线、幻象标签、设局读数 ——
  F.teacherArt=function(g,e,project,time,viewer,k=1,fine){
    if(e.k==='teacherMist'&&(viewer==null||viewer===e.o)){
      // 幻象现身：旋转的雾环 + 竖向光幕
      const c=pt(project,e.x,e.y,e.z||0),u=clamp(e.age/.55,0,1),f=1-u;
      g.save();g.globalAlpha*=f;
      for(let i=0;i<4;i++){const a=e.age*1.3+i*TAU/4;
        g.strokeStyle='#a9eed8';g.lineWidth=Math.max(1,k*.014);
        g.beginPath();g.ellipse(c.x+Math.cos(a)*u*22*k,c.y-Math.sin(a)*u*11*k,(6+u*15)*k,(14+u*12)*k,-.3+a*.2,.15,TAU*.82);g.stroke();}
      if(fine){g.globalCompositeOperation='lighter';
        const beam=g.createLinearGradient(0,c.y-60*k,0,c.y+10*k);
        beam.addColorStop(0,'rgba(169,238,216,0)');beam.addColorStop(.6,`rgba(169,238,216,${.35*f})`);beam.addColorStop(1,'rgba(169,238,216,0)');
        g.fillStyle=beam;g.fillRect(c.x-14*k*(1-u*.5),c.y-60*k,28*k*(1-u*.5),70*k);}
      g.restore();
    }
    if(e.k==='teacherTurn'){
      // 落子：棋子从击球点飞向落点，带轨迹虚线与落点靶
      const c=pt(project,e.x,e.y,e.z||0),u=clamp(e.age/.65,0,1),f=1-u;
      const label=e.echo?'虚':e.deep?'长':'短',col=e.echo?'#9ce3d0':'#efd899';
      g.save();g.globalAlpha*=f;
      if(!e.echo&&viewer===e.o){
        const q=pt(project,e.tx,.025,e.tz||0);
        g.setLineDash([3*k,5*k]);g.lineDashOffset=-time*20;
        g.strokeStyle='#efd89999';g.lineWidth=Math.max(1,k*.012);
        g.beginPath();g.moveTo(c.x,c.y);g.lineTo(q.x,q.y);g.stroke();g.setLineDash([]);
        g.beginPath();g.ellipse(q.x,q.y,(12+u*5)*k,5*k,0,0,TAU);g.stroke();
        if(fine){g.beginPath();g.ellipse(q.x,q.y,(6+u*3)*k,2.5*k,0,0,TAU);g.stroke();
          g.beginPath();g.moveTo(q.x-16*k,q.y);g.lineTo(q.x-9*k,q.y);g.moveTo(q.x+9*k,q.y);g.lineTo(q.x+16*k,q.y);g.stroke();}
      }
      pieceArt(g,c.x,c.y-u*10*k,(8+u*3)*k,label,col,k);
      g.restore();
    }
    if(e.k==='teacherEcho'&&(viewer==null||viewer===e.o)){
      const c=pt(project,e.x,2.05,e.z||0);
      g.save();g.font=Y.canvasFont(Math.round(10*k),700);g.textAlign='center';g.textBaseline='middle';
      const txt=(e.hits?'协防 · ':'幻象 · ')+Math.ceil(e.t)+'s',tw=g.measureText(txt).width;
      g.fillStyle='rgba(8,24,26,0.72)';Y.rr(g,c.x-tw/2-6*k,c.y-8*k,tw+12*k,16*k,8*k);g.fill();
      g.strokeStyle='#8dd7bd';g.lineWidth=1;g.stroke();
      g.fillStyle='#bdeadd';g.fillText(txt,c.x,c.y+.5);g.restore();
    }
  };
  /** 立体玉石棋子：底影 + 径向玉质 + 内圈刻线 + 高光 */
  function pieceArt(g,x,y,r,label,color,k){
    g.save();
    g.fillStyle='rgba(0,0,0,0.3)';g.beginPath();g.ellipse(x+r*.12,y+r*.2,r,r*.92,0,0,TAU);g.fill();
    const jg=g.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);
    jg.addColorStop(0,'#2c5a55');jg.addColorStop(.6,'#122d30');jg.addColorStop(1,'#0a1c1e');
    g.fillStyle=jg;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
    g.strokeStyle=color;g.lineWidth=Math.max(1.2,r*.14);g.stroke();
    g.strokeStyle=color+'88';g.lineWidth=Math.max(.8,r*.06);g.beginPath();g.arc(x,y,r*.74,0,TAU);g.stroke();
    g.fillStyle='rgba(255,255,255,0.22)';g.beginPath();g.ellipse(x-r*.32,y-r*.42,r*.34,r*.2,-.6,0,TAU);g.fill();
    g.fillStyle=color;g.font=Y.canvasFont(Math.max(8,r*.95),800);g.textAlign='center';g.textBaseline='middle';g.fillText(label,x,y+r*.05);
    g.restore();
  }
  F.teacherPiece=pieceArt;
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 波波（脊骨高台 / 始祖鸟翼膜 / 骨尾 / 化石采样）、喵喵（回旋滑步 / 燕尾双旋 /
 * 腾身转体 / 顺势旋力）、牛马（通勤 / 纸镖 / 周报滑翔 / 压力转接）的装置绘制。
 * 与第四批一样写成 project(x,y,z)→{x,y,k} 投影式，2D 与 3D 共用。 */
(function(G){
  'use strict';
  const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp,lerp}=Y;
  const pt=(project,x,y,z)=>{const q=project(x,y,z||0);return Array.isArray(q)?{x:q[0],y:q[1],k:0}:q;};
  function floorRing(g,project,cx,cz,r,stroke,lw,fill,alpha=1,y=.02){
    g.save();g.globalAlpha*=alpha;g.beginPath();
    for(let i=0;i<=40;i++){const a=i/40*TAU,q=pt(project,cx+Math.cos(a)*r,y,cz+Math.sin(a)*r);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
    g.restore();
  }
  function glint(g,x,y,r,alpha,rot=0,color='#fff6cf'){
    if(alpha<=0)return;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=alpha;g.translate(x,y);g.rotate(rot);
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8,rr=i%2?r*.16:r;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}
    g.closePath();g.fill();g.restore();
  }
  /** 一片羽：羽轴 + 两侧羽片 + 尖端亮斑 */
  function feather(g,x,y,r,angle,color,alpha,k,edge='#effffb'){
    g.save();g.globalAlpha*=alpha;g.translate(x,y);g.rotate(angle);
    const fg=g.createLinearGradient(-r,0,r,0);
    fg.addColorStop(0,color);fg.addColorStop(.7,color);fg.addColorStop(1,'#ffffff');
    g.fillStyle=fg;g.beginPath();g.moveTo(-r,0);g.quadraticCurveTo(0,-r*.66,r,0);g.quadraticCurveTo(0,r*.2,-r,0);g.fill();
    g.strokeStyle=edge;g.lineWidth=Math.max(.6,k*.012);g.beginPath();g.moveTo(-r*.72,0);g.lineTo(r*.78,0);g.stroke();
    g.restore();
  }

  // —— 波波：脊骨高台。化石岩层台体 + 脊椎肋骨 + 顶面年轮 + 升降动效 ——
  F.jibeiArt=function(g,e,project,time,fine){
    const h=e.height||0,z=e.z||0,c=pt(project,e.x,h,z),base=pt(project,e.x,0,z),k=c.k,w=k*1.15;
    const settle=clamp(e.age/.3,0,1),bounce=1+Math.sin(settle*Math.PI)*.06;
    floorRing(g,project,e.x,z,1.25,'#d3a15e88',Math.max(1.2,k*.02),'#402b1944');
    // 台体：三层岩层
    const layers=[['#5a3f27','#8a633c'],['#6f4f31','#a67a47'],['#7d5a37','#b78a53']];
    g.save();
    layers.forEach(([dark,light],i)=>{
      const y0=base.y+(c.y-base.y)*(i/3),y1=base.y+(c.y-base.y)*((i+1)/3),ww=w*(1-i*.055)*bounce,ww1=w*(1-(i+1)*.055)*bounce;
      const lg=g.createLinearGradient(c.x-ww,0,c.x+ww,0);
      lg.addColorStop(0,dark);lg.addColorStop(.35,light);lg.addColorStop(.7,light);lg.addColorStop(1,dark);
      g.fillStyle=lg;g.beginPath();g.moveTo(c.x-ww,y0);g.lineTo(c.x-ww1,y1);g.lineTo(c.x+ww1,y1);g.lineTo(c.x+ww,y0);g.closePath();g.fill();
      if(i<2){g.strokeStyle='rgba(40,24,10,0.55)';g.lineWidth=Math.max(1,k*.014);g.beginPath();g.moveTo(c.x-ww1,y1);g.lineTo(c.x+ww1,y1);g.stroke();}
    });
    // 脊椎肋骨：7 对，带关节球
    for(let i=-3;i<=3;i++){
      const xx=c.x+i*w*.25,top=c.y+5,bend=k*.12;
      const bg=g.createLinearGradient(xx-k*.06,0,xx+k*.06,0);
      bg.addColorStop(0,'#c9a36a');bg.addColorStop(.5,'#fff0c8');bg.addColorStop(1,'#b08a52');
      g.strokeStyle=bg;g.lineWidth=k*.055;g.lineCap='round';
      g.beginPath();g.moveTo(xx,base.y-2);g.quadraticCurveTo(xx-bend,(top+base.y)*.5,xx,top+7);g.stroke();
      g.fillStyle='#e2c08a';g.strokeStyle='#8c663d';g.lineWidth=1;
      g.beginPath();g.ellipse(xx,top+5,k*.095,k*.055,0,0,TAU);g.fill();g.stroke();
      if(fine){g.fillStyle='rgba(255,255,255,0.6)';g.beginPath();g.ellipse(xx-k*.03,top+3,k*.03,k*.018,0,0,TAU);g.fill();}
    }
    // 顶面：骨板 + 年轮
    const tg=g.createRadialGradient(c.x-w*.3,c.y-k*.05,k*.05,c.x,c.y,w);
    tg.addColorStop(0,'#fff3d0');tg.addColorStop(.6,'#e8ce9a');tg.addColorStop(1,'#b98f58');
    g.fillStyle=tg;g.strokeStyle='#fff0c8';g.lineWidth=2;
    g.beginPath();g.ellipse(c.x,c.y,w*bounce,k*.16,0,0,TAU);g.fill();g.stroke();
    g.strokeStyle='#8c663d';g.lineWidth=1.2;
    for(let i=0;i<3;i++){g.beginPath();g.ellipse(c.x,c.y,w*(.3+i*.23)*bounce,k*(.05+i*.035),0,0,TAU);g.stroke();}
    g.restore();
    // 升降提示：向上 / 向下的流动箭头
    if(fine){const up=e.raised,yy=c.y-k*.3;
      g.save();g.globalAlpha*=.75;g.strokeStyle=up?'#ffe9a8':'#9be8d0';g.lineWidth=Math.max(1.4,k*.022);g.lineCap='round';
      const ph=(time*1.2)%1;
      for(let i=0;i<2;i++){const o=(ph+i*.5)%1,ay=yy+(up?-1:1)*o*k*.22;
        g.globalAlpha*=1-o;g.beginPath();g.moveTo(c.x-k*.07,ay+(up?1:-1)*k*.05);g.lineTo(c.x,ay);g.lineTo(c.x+k*.07,ay+(up?1:-1)*k*.05);g.stroke();}
      g.restore();}
    return c;
  };

  // —— 波波：始祖鸟翼膜。骨翼 + 翼膜 + 飞羽 + 尾扇 ——
  F.yimoArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k,d=player.dir||1;
    const beat=Math.sin(time*9),span=(e.boost?1.55:1.35);
    g.save();g.globalAlpha*=.96;g.lineJoin='round';
    for(const side of[-1,1]){
      const elbowX=c.x+side*k*.48,elbowY=c.y-k*(.42+beat*.12),tipX=c.x+side*k*span,tipY=c.y-k*(.2+beat*.24);
      // 翼膜（半透明，带骨纹）
      const mg=g.createLinearGradient(c.x,c.y,elbowX,tipY);
      mg.addColorStop(0,'rgba(120,72,32,0.78)');mg.addColorStop(.6,'rgba(196,128,60,0.72)');mg.addColorStop(1,'rgba(240,190,110,0.62)');
      g.fillStyle=mg;g.strokeStyle='#f9dd9c';g.lineWidth=Math.max(1.2,k*.02);
      g.beginPath();g.moveTo(c.x,c.y+k*.15);g.quadraticCurveTo(elbowX,elbowY-k*.2,tipX,tipY);g.lineTo(elbowX,c.y+k*.33);g.closePath();g.fill();g.stroke();
      if(fine){g.strokeStyle='rgba(255,240,200,0.35)';g.lineWidth=Math.max(.8,k*.01);
        for(let i=1;i<=4;i++){const u=i/5,fx=elbowX+(tipX-elbowX)*u,fy=elbowY+(tipY-elbowY)*u;
          g.beginPath();g.moveTo(elbowX,elbowY);g.quadraticCurveTo((elbowX+fx)/2,fy+k*.05,fx,c.y+k*(.3-u*.1));g.stroke();}}
      // 飞羽
      const n=fine?9:6;
      for(let i=0;i<n;i++){const u=i/n,fx=elbowX+(tipX-elbowX)*u,fy=elbowY+(tipY-elbowY)*u,len=k*(.5-.25*u);
        feather(g,fx-side*k*.02,fy+len*.45,k*.3,-Math.PI/2+side*.12,i%2?'#e2a94f':'#ffdd91',1,k,'#fff5d7');}
      // 翼骨
      g.strokeStyle='#fff5d7';g.lineWidth=Math.max(1.6,k*.026);g.lineCap='round';
      g.beginPath();g.moveTo(c.x,c.y);g.lineTo(elbowX,elbowY);g.lineTo(tipX,tipY);g.stroke();
      g.fillStyle='#fff5d7';g.beginPath();g.arc(elbowX,elbowY,Math.max(1.5,k*.035),0,TAU);g.fill();
    }
    // 尾扇
    for(let i=-1;i<=1;i++){
      const tg=g.createLinearGradient(c.x,c.y,c.x-d*k*.6,c.y+k*.9);
      tg.addColorStop(0,'#c98d40');tg.addColorStop(1,'#f0c06a');
      g.fillStyle=tg;g.strokeStyle='#f9dd9c';g.lineWidth=Math.max(1,k*.014);
      g.beginPath();g.moveTo(c.x-d*k*.15,c.y+k*.2);g.lineTo(c.x-d*k*(.55+i*.12),c.y+k*(.85+i*.1));g.lineTo(c.x-d*k*.4,c.y+k*.25);g.closePath();g.fill();g.stroke();
    }
    // 强化态：金色辉光 + 化石印记
    if(e.boost){
      g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(c.x,c.y,0,c.x,c.y,k*1.7);
      hg.addColorStop(0,'rgba(255,220,130,0.30)');hg.addColorStop(1,'rgba(255,220,130,0)');
      g.fillStyle=hg;g.beginPath();g.arc(c.x,c.y,k*1.7,0,TAU);g.fill();
      g.globalCompositeOperation='source-over';
      g.strokeStyle='#ffe9a8';g.lineWidth=Math.max(1.2,k*.02);
      for(let i=0;i<3;i++){const a=time*3+i*TAU/3;g.beginPath();g.arc(c.x,c.y,k*(1.15+i*.12),a,a+.7);g.stroke();}
    }
    g.restore();
    glint(g,c.x+k*span*.9,c.y-k*.5,k*.12,.5+.5*Math.sin(time*7),time);
    return c;
  };

  // —— 波波：翼膜爆散 / 俯冲的飞羽 ——
  F.wingBurstArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k,d=player.dir||1,u=1-clamp(e.t/.5,0,1);
    g.save();g.globalAlpha*=u;
    if(u>.6){g.globalCompositeOperation='lighter';
      const fl=g.createRadialGradient(c.x,c.y,0,c.x,c.y,k*.6);
      fl.addColorStop(0,`rgba(255,240,200,${.7*(u-.6)/.4})`);fl.addColorStop(1,'rgba(255,200,120,0)');
      g.fillStyle=fl;g.beginPath();g.arc(c.x,c.y,k*.6,0,TAU);g.fill();
      g.globalCompositeOperation='source-over';}
    const n=fine?9:6;
    for(let i=0;i<n;i++){
      const a=(i-(n-1)/2)*.34,dist=k*(.2+i*.12+e.age*1.6);
      feather(g,c.x-d*dist*Math.cos(a*.5),c.y+Math.sin(a)*dist*.9,k*.2,-.5*d+i*.12,i%2?'#f9d88c':'#c98d40',1,k,'#fff5d7');
    }
    g.restore();
  };

  // 侧视骨尾从当前髋骨出发，挥击前预瞄，命中后使用固定的世界触球点。
  // 弧线在角色局部坐标中求解，最后才投影，左右场和观战镜像共用。
  F.sideBoneTail=function(g,e,project,time,p,fine,opt){
    const hip=opt?.pose?.H||[0,.84],root=[hip[0]-.11,hip[1]+.04];
    const sw=p.swing?.serve?null:p.swing,hit=e.sid==='tailFx',age=e.age||0;
    const up=hit?e.up>0:e.mode?e.mode>0:sw?.btn==='clear';
    const ease=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
    const ready=[root[0]-1.36,root[1]+.14+.11*Math.sin(time*4+p.idx)];
    const at=Math.max(.025,opt?.aim?.at||Y.C.SW_SWEET);
    const target=hit?{x:e.hx,y:e.hy}:opt?.aim;
    const goal=target?[(target.x-p.x)*p.dir,target.y-p.y]:[1,up?1.25:1.85];
    const u=hit?1:sw?clamp(sw.t/at,0,1):0;
    const recover=hit?ease((age-.09)/.33):sw?ease((sw.t-at)/.14):0;
    const follow=hit?1-(1-clamp((age-.012)/.11,0,1))**2:0;
    const power=u*(1-recover),rise=up?-.52:1.2;
    function point(v){
      const w=v*v*(2-v),arc=4*v*(1-v);
      return [lerp(ready[0],goal[0],w)-.24*arc,Math.max(.2,lerp(ready[1],goal[1],w)+rise*arc)];
    }
    const tip=point(u);
    tip[0]+=.52*follow;tip[1]=Math.max(.2,tip[1]+(up?.55:-.84)*follow);
    for(let i=0;i<2;i++)tip[i]=lerp(tip[i],ready[i],recover);
    tip[1]=Math.max(.2,tip[1]+Math.sin(recover*Math.PI)*(up?.74:-.58));
    const to=(x,y)=>pt(project,p.x+x*p.dir,p.y+y,0);
    const end=to(...tip),k=end.k;
    g.save();g.lineCap='round';g.lineJoin='round';
    if(hit&&e.last)g.globalAlpha*=1-ease((age-.26)/.16);
    if(power>.05){
      g.save();g.globalAlpha*=power*(1-follow*.86);
      for(let i=0;i<9;i++){
        const a=to(...point(Math.max(0,u-(9-i)*.047)));
        const b=i===8?end:to(...point(Math.max(0,u-(8-i)*.047)));
        g.strokeStyle='rgba(255,175,54,'+(.06+i*.066)+')';g.lineWidth=k*(.02+i*.023);
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
      }
      g.restore();
    }
    // 尾根领转，末端拖后。第七节在命中帧严格与球头重合。
    const joints=[];
    for(let i=0;i<=7;i++){
      const a=i/7,b=4*a*(1-a);
      const x=lerp(root[0],tip[0],a)-b*(.16+.38*power);
      const y=lerp(root[1],tip[1],a)+b*lerp(-.31,up?-.35:.45-.71*follow,power);
      joints.push(to(x,Math.max(.12,y)));
    }
    for(let i=1;i<=7;i++){
      const a=joints[i-1],b=joints[i],w=k*(.132-i*.009);
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
      g.lineWidth=w+k*.045;g.strokeStyle='#573923';g.stroke();
      g.lineWidth=w;g.strokeStyle=i%2?'#f4cd91':'#d49955';g.stroke();
      if(i===7)continue;
      g.fillStyle='#ffe7b5';g.strokeStyle='#71462b';g.lineWidth=k*.018;
      g.beginPath();g.arc(b.x,b.y,w*.76,0,TAU);g.fill();g.stroke();
    }
    const r=k*(.158+.043*power);
    g.translate(end.x,end.y);g.rotate((p.dir||1)*power*(up?-2:2));
    g.strokeStyle='#5d361e';g.lineWidth=.028*k;
    g.fillStyle=hit&&age<.06?'#fff6cb':'#e69842';
    g.beginPath();
    for(let i=0;i<12;i++){
      const a=i*TAU/12,d=i%2?r*.82:r*1.16;
      g.lineTo(Math.cos(a)*d,Math.sin(a)*d);
    }
    g.closePath();g.fill();g.stroke();
    g.fillStyle='#fff1cb';g.beginPath();g.arc(0,0,r*.66,0,TAU);g.fill();
    if(fine){g.strokeStyle='#a56031';g.beginPath();g.arc(0,0,.4*r,.3,5.1);g.stroke();}
    g.restore();
    return end;
  };

  // —— 波波：立体场骨尾 ——
  F.weichuiArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k,d=player.dir||1;
    const strike=e.sid==='tailFx';
    const u=strike?clamp(e.age/.27,0,1):clamp(e.age/.6,0,1);
    const angle=strike?-1.4+e.age*10:2.6+u*.5;
    let px=c.x,py=c.y;
    g.save();g.lineCap='round';
    const joints=[];
    for(let i=1;i<=7;i++){
      const a=angle-i*.1,xx=c.x+Math.cos(a)*k*i*.25*d,yy=c.y+Math.sin(a)*k*i*.17;
      const w=Math.max(2,k*(.075-i*.006));
      g.strokeStyle='#8b643d';g.lineWidth=w+Math.max(1.5,k*.02);
      g.beginPath();g.moveTo(px,py);g.lineTo(xx,yy);g.stroke();
      g.strokeStyle=i%2?'#ffe4b0':'#d6a466';g.lineWidth=w;
      g.beginPath();g.moveTo(px,py);g.lineTo(xx,yy);g.stroke();
      joints.push([xx,yy,i]);
      px=xx;py=yy;
    }
    for(const [xx,yy,i] of joints){
      if(i===7)continue;
      const r=k*(.05+i*.004);
      g.fillStyle='#f7e8c2';g.strokeStyle='#8b643d';g.lineWidth=1;
      g.beginPath();g.arc(xx,yy,r,0,TAU);g.fill();g.stroke();
      if(fine){g.fillStyle='rgba(255,255,255,0.7)';g.beginPath();g.arc(xx-r*.3,yy-r*.3,r*.3,0,TAU);g.fill();}
    }
    // 尾锤
    const [hx,hy]=joints[6],hr=k*.2;
    const hg=g.createRadialGradient(hx-hr*.3,hy-hr*.35,hr*.1,hx,hy,hr);
    hg.addColorStop(0,'#fff6da');hg.addColorStop(.55,'#e9c68a');hg.addColorStop(1,'#9a7040');
    g.fillStyle=hg;g.strokeStyle='#8b643d';g.lineWidth=Math.max(1.2,k*.02);
    g.beginPath();g.arc(hx,hy,hr,0,TAU);g.fill();g.stroke();
    // 骨纹
    if(fine){g.strokeStyle='rgba(139,100,61,0.6)';g.lineWidth=1;
      for(let i=0;i<3;i++){g.beginPath();g.arc(hx,hy,hr*(.35+i*.2),i*1.2,i*1.2+1.6);g.stroke();}}
    // 蓄力 / 挥击辉光
    const charge=strike?1:u;
    if(charge>.5){g.globalCompositeOperation='lighter';
      const cg=g.createRadialGradient(hx,hy,0,hx,hy,hr*(1.6+charge*.8));
      cg.addColorStop(0,`rgba(255,220,140,${.5*(charge-.5)*2})`);cg.addColorStop(1,'rgba(255,200,110,0)');
      g.fillStyle=cg;g.beginPath();g.arc(hx,hy,hr*(1.6+charge*.8),0,TAU);g.fill();
      g.globalCompositeOperation='source-over';}
    g.restore();
    if(strike){glint(g,hx,hy,hr*1.5,(1-u)*.9,time*3);}
    return {c,hx,hy,hr,u};
  };

  // —— 波波：化石采样（被动）。三枚化石标本 + 采集进度 ——
  F.shihuaArt=function(g,x,y,k,st,time){
    const n=3,gap=13*k;
    g.save();
    for(let i=0;i<n;i++){
      const on=((st?.samples||0)&(1<<i))>0,cx=x+(i-1)*gap,cy=y,w=9*k,h=(5+i*3)*k;
      if(on){
        g.save();g.globalCompositeOperation='lighter';
        const hg=g.createRadialGradient(cx,cy+h/2,0,cx,cy+h/2,h*1.5);
        hg.addColorStop(0,'rgba(255,220,140,0.45)');hg.addColorStop(1,'rgba(255,220,140,0)');
        g.fillStyle=hg;g.beginPath();g.arc(cx,cy+h/2,h*1.5,0,TAU);g.fill();g.restore();
      }
      const bg=g.createLinearGradient(cx-w/2,cy,cx+w/2,cy+h);
      bg.addColorStop(0,on?'#ffe9b0':'#5a4c3a');bg.addColorStop(1,on?'#e0a94f':'#3a3024');
      g.fillStyle=bg;g.strokeStyle=on?'#fff3d0':'#6b5a44';g.lineWidth=Math.max(.8,k*.012);
      Y.rr(g,cx-w/2,cy,w,h,1.5*k);g.fill();g.stroke();
      // 化石螺旋纹
      g.strokeStyle=on?'rgba(120,74,20,0.75)':'rgba(20,16,10,0.5)';g.lineWidth=Math.max(.7,k*.01);
      g.beginPath();for(let a=0;a<TAU*1.4;a+=.4){const rr=h*.36*(1-a/(TAU*1.6));g.lineTo(cx+Math.cos(a)*rr,cy+h/2+Math.sin(a)*rr*.8);}g.stroke();
      if(on)glint(g,cx+w*.3,cy+h*.2,k*.06,.5+.5*Math.sin(time*5+i),time);
    }
    g.restore();
  };

  // —— 喵喵：回旋滑步。脚下旋涡 + 三道速度线 + 飘羽 ——
  F.dianbuArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k,d=player.dir||1,vx=player.vx||0;
    const mv=player.cnt?.nv?.movePose?.w>.1;
    // 脚下旋涡
    g.save();
    floorRing(g,project,player.x,player.z||0,.65,'#64d7c6',Math.max(1.4,k*.022));
    if(fine){
      for(let i=0;i<3;i++){const u=((time*1.3+i/3)%1);
        floorRing(g,project,player.x,player.z||0,.2+u*.5,`rgba(100,215,198,${.7*(1-u)})`,Math.max(1,k*.014));}
      // 旋转的弧形风刃
      g.strokeStyle='#a7f4df';g.lineWidth=Math.max(1.6,k*.026);g.lineCap='round';
      for(let i=0;i<3;i++){const a0=time*6+i*TAU/3;
        g.beginPath();g.ellipse(c.x,c.y+k*.55,k*(.5+i*.07),k*.13,0,a0,a0+1.9);g.stroke();}
    }
    // 速度线
    if(mv){g.globalAlpha*=.55;
      for(let i=1;i<=3;i++){const yy=c.y+k*(.8-i*.12),x0=c.x-d*k*.18,x1=c.x-vx*k*(.035+i*.025);
        const sg=g.createLinearGradient(x0,0,x1,0);sg.addColorStop(0,'rgba(167,244,223,0.95)');sg.addColorStop(1,'rgba(167,244,223,0)');
        g.strokeStyle=sg;g.lineWidth=Math.max(1.4,k*.024);g.beginPath();g.moveTo(x0,yy);g.lineTo(x1,yy);g.stroke();}
      g.globalAlpha=1;
      if(fine)for(let i=0;i<3;i++)feather(g,c.x-vx*k*(.05+i*.03),c.y+k*(.5+i*.14),k*.14,-.45*d,'#a7f4df',.7-i*.18,k);}
    g.restore();
    return c;
  };

  // —— 喵喵：燕尾双旋。分叉的燕尾弧 + 箭头 + 剩余次数羽片 ——
  F.bianpaiArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k,d=player.dir||1,sign=e.mode>0?-1:1;
    g.save();g.lineCap='round';g.lineJoin='round';
    for(const s of [1,-1]){
      const sg=s*sign,alpha=s>0?1:.55;
      g.globalAlpha*=alpha;
      const x0=c.x+d*k*.4,y0=c.y-k*.18,x2=c.x+d*k*1.02,y2=c.y+sg*k*.38,cx=c.x+d*k*.95,cy=c.y-sg*k*.55;
      const gr=g.createLinearGradient(x0,y0,x2,y2);
      gr.addColorStop(0,'rgba(167,244,223,0.25)');gr.addColorStop(.6,'#a7f4df');gr.addColorStop(1,'#ffffff');
      g.strokeStyle=gr;g.lineWidth=Math.max(2,k*.032);
      g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();
      g.lineWidth=Math.max(1.6,k*.026);g.strokeStyle='#ffffff';
      g.beginPath();g.moveTo(x2-d*k*.15,y2-sg*k*.16);g.lineTo(x2,y2);g.lineTo(x2+d*k*.12,y2-sg*k*.18);g.stroke();
      if(fine){g.globalCompositeOperation='lighter';
        const pg=g.createRadialGradient(x2,y2,0,x2,y2,k*.22);
        pg.addColorStop(0,'rgba(167,244,223,0.7)');pg.addColorStop(1,'rgba(167,244,223,0)');
        g.fillStyle=pg;g.beginPath();g.arc(x2,y2,k*.22,0,TAU);g.fill();
        g.globalCompositeOperation='source-over';}
    }
    g.globalAlpha=1;
    // 剩余次数：羽片
    for(let i=0;i<(e.n||0);i++)feather(g,c.x+d*k*(.5+i*.2),c.y+k*.52,k*.1,-.5*d,'#a7f4df',1,k);
    g.restore();
    return c;
  };

  // —— 喵喵：腾身转体。三层旋转光环 + 飘羽 + 上升气流 ——
  F.jieliJumpArt=function(g,e,project,time,player,fine){
    if(!player)return;
    const c=pt(project,player.x,player.y+1.2,player.z||0),k=c.k;
    const phase=player.cnt?.nv?.turnAngle??TAU*clamp(e.age/.78,0,1),fade=clamp(1-e.age/1.3,0,1);
    g.save();g.lineCap='round';
    for(let i=0;i<3;i++){
      const ry=k*(.14),rx=k*(.62+i*.08),yy=c.y+k*(.38-i*.22);
      const gr=g.createLinearGradient(c.x-rx,0,c.x+rx,0);
      gr.addColorStop(0,'rgba(55,182,177,0)');gr.addColorStop(.5,i%2?'#a7f4df':'#64d7c6');gr.addColorStop(1,'rgba(55,182,177,0)');
      g.globalAlpha=fade*(.8-i*.18);g.strokeStyle=gr;g.lineWidth=Math.max(1.8,k*.032*(1-i*.15));
      g.beginPath();g.ellipse(c.x,yy,rx,ry,0,phase-i*.65,phase-i*.65+Math.PI*1.25);g.stroke();
    }
    g.globalAlpha=1;
    if(fine){
      // 旋转飘羽
      for(let i=0;i<6;i++){const a=phase*1.4+i*TAU/6,r=k*(.62+i*.03);
        feather(g,c.x+Math.cos(a)*r,c.y+k*.25+Math.sin(a)*k*.12,k*.13,a+.6,i%2?'#ffdc87':'#77efda',fade*(.9-i*.08),k);}
      // 上升气流
      g.globalCompositeOperation='lighter';
      for(let i=0;i<5;i++){const u=((time*1.5+i*.2)%1),xx=c.x+Math.sin(i*2.1)*k*.4,yy=c.y+k*.7-u*k*1.4;
        g.globalAlpha=fade*(1-u)*.55;g.strokeStyle='#a7f4df';g.lineWidth=Math.max(1,k*.016);
        g.beginPath();g.moveTo(xx,yy);g.lineTo(xx,yy-k*.18);g.stroke();}
      g.globalCompositeOperation='source-over';
    }
    g.restore();
    return c;
  };

  // —— 喵喵：顺势旋力（被动）。旋力羽片计数 + 合拍窗口光环 ——
  F.dingzhouArt=function(g,x,y,k,st,time){
    const spin=st?.spin||0,hot=spin>=2;
    g.save();
    if(hot){g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(x,y,0,x,y,k*.5);
      hg.addColorStop(0,`rgba(255,220,135,${.3+.2*Math.sin(time*8)})`);hg.addColorStop(1,'rgba(255,220,135,0)');
      g.fillStyle=hg;g.beginPath();g.arc(x,y,k*.5,0,TAU);g.fill();g.restore();}
    g.strokeStyle=hot?'#ffda88':'#a7f4df';g.lineWidth=Math.max(2,k*.04);g.lineCap='round';
    for(let i=0;i<spin;i++){const r=k*(.16+i*.09),a0=time*(hot?4:2)+i*.8;
      g.beginPath();g.arc(x,y,r,a0,a0+2.2);g.stroke();}
    for(let i=0;i<3;i++)feather(g,x+(i-1)*k*.2,y-k*.28,k*.1,-.6,i<spin?'#ffda88':'#49766d',i<spin?1:.55,k);
    g.restore();
  };

  // —— 牛马：当场退回 / 纸镖 / 滑翔的技能卡（图标 + 次数 + 倒计时）——
  F.officeCardArt=function(g,e,x,y,k){
    const ids=['tongqin','gongwei','jiaban'],i=ids.indexOf(e.sid),c=Y.SKILLS[e.sid].color;
    g.save();g.translate(x+(i-1)*k*22,y);g.scale(k,k);
    // 卡片：投影 + 渐变底 + 描边
    g.fillStyle='rgba(0,0,0,0.3)';Y.rr(g,-8.4,-10,18,23,3);g.fill();
    const bg=g.createLinearGradient(-9,-11,9,12);
    bg.addColorStop(0,'#1b3a47');bg.addColorStop(1,'#0f222b');
    g.fillStyle=bg;g.strokeStyle=c;g.lineWidth=.85;Y.rr(g,-9,-11,18,23,3);g.fill();g.stroke();
    g.strokeStyle=c+'44';g.lineWidth=.5;Y.rr(g,-7.8,-9.8,15.6,20.6,2.2);g.stroke();
    Y.SkillIcons?.draw(g,e.sid,0,-2.5,14,c);
    // 次数格
    for(let j=0;j<2;j++){g.fillStyle=j<e.n?c:'#38515e';Y.rr(g,-6+j*7,6,5,2.6,1);g.fill();
      if(j<e.n){g.fillStyle='rgba(255,255,255,0.5)';g.fillRect(-5.4+j*7,6.4,4,0.7);}}
    // 倒计时条
    g.fillStyle='#0b1a21';g.fillRect(-6,10,12,.9);
    g.fillStyle=c;g.fillRect(-6,10,12*clamp(e.t/e.T,0,1),.9);
    g.restore();
  };

  // —— 牛马：施法动效。退回 = 回弹弧 + 折线箭头；纸镖 / 滑翔 = 折纸镖 ——
  F.officeCastArt=function(g,e,x,y,k,dir=1,fine){
    const u=clamp(e.age/.62,0,1);if(u>=1)return;
    const c=Y.SKILLS[e.sid].color;
    g.save();g.translate(x+dir*u*12,y-8*Math.sin(Math.PI*u));g.scale(k,k);g.globalAlpha*=Math.sin(Math.PI*u)*.9;
    if(e.sid==='tongqin'){
      // 回弹弧：两道渐隐弧 + 折线箭头 + 冲击点
      for(let i=0;i<(fine?3:2);i++){
        g.strokeStyle=c;g.globalAlpha*=1-i*.3;g.lineWidth=1.5-i*.3;
        g.beginPath();g.arc(0,0,10+u*8+i*3,-2.7,-.2);g.stroke();
      }
      g.globalAlpha=1;g.lineWidth=1.6;g.lineCap='round';g.lineJoin='round';
      g.beginPath();g.moveTo(dir*6,-11);g.lineTo(dir*1,-15);g.lineTo(dir*7,-18);g.stroke();
      if(fine)glint(g,dir*7,-18,4,.8*Math.sin(Math.PI*u),u*3);
    }else{
      g.rotate(dir*(u-.5)*.7);
      const w=e.sid==='jiaban'?12:7;
      // 纸镖：投影 + 四个折面 + 折痕高光
      g.save();g.globalAlpha*=.3;g.fillStyle='#0b1d30';
      g.beginPath();g.moveTo(dir*12,1.2);g.lineTo(-dir*10,-w+1.2);g.lineTo(-dir*4,1.2);g.lineTo(-dir*10,w+1.2);g.closePath();g.fill();g.restore();
      const face=(pts,fill,stroke)=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=.7;g.stroke();}};
      face([[dir*12,0],[-dir*10,-w],[-dir*4,0]],'#fffaf0','#dfe9e2');
      face([[dir*12,0],[-dir*4,0],[-dir*10,w]],'#cbded8','#b9d2cb');
      face([[dir*12,0],[-dir*4,0],[-dir*5.5,-w*.12]],'#6b9a9d','#d8f2eb');
      g.strokeStyle='#d0b77f';g.lineWidth=.9;g.beginPath();g.moveTo(dir*12,0);g.lineTo(-dir*4,0);g.stroke();
      if(fine){g.strokeStyle='rgba(255,255,255,0.8)';g.lineWidth=.5;g.beginPath();g.moveTo(dir*11,-.4);g.lineTo(-dir*9,-w*.9);g.stroke();
        // 拖尾
        g.globalCompositeOperation='lighter';
        const tg=g.createLinearGradient(-dir*26,0,-dir*10,0);
        tg.addColorStop(0,'rgba(159,222,221,0)');tg.addColorStop(1,c+'aa');
        g.fillStyle=tg;g.beginPath();g.moveTo(-dir*10,-w*.5);g.lineTo(-dir*26,0);g.lineTo(-dir*10,w*.5);g.closePath();g.fill();
        g.globalCompositeOperation='source-over';}
    }
    g.restore();
  };

  // —— 牛马：退回印章 ——
  F.officeSealArt=function(g,x,y,k,age,combo,fine){
    const u=clamp(age/.55,0,1);if(u>=1)return;
    g.save();g.translate(x,y-9*u);g.rotate(-.16+.06*u);g.scale(k*(1.15+.25*Math.sin(Math.PI*u)),k*1.25);
    g.globalAlpha*=Math.min(1,u*10)*(1-u)*.92;
    g.fillStyle='rgba(0,0,0,0.3)';Y.rr(g,-14,-7.6,30,18,2);g.fill();
    g.fillStyle='#301f28';g.strokeStyle=combo?'#ffe3b1':'#f9a08a';g.lineWidth=1.1;
    Y.rr(g,-15,-9,30,18,2);g.fill();g.stroke();
    g.strokeStyle='#d46c59';g.lineWidth=.65;g.strokeRect(-12.5,-6.5,25,13);
    if(fine){g.strokeStyle='#d46c5988';g.lineWidth=.4;g.strokeRect(-11.2,-5.2,22.4,10.4);}
    g.font=Y.canvasFont(10,800);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe8d5';g.fillText('退回',0,.7);
    g.restore();
    if(fine&&u<.5){g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=(1-u*2)*.7;
      g.strokeStyle=combo?'#ffe3b1':'#f9a08a';g.lineWidth=Math.max(1,k*.02);
      g.beginPath();g.ellipse(x,y-9*u*k*1.25,k*(18+u*30),k*(6+u*10),-.16,0,TAU);g.stroke();g.restore();}
  };

  // —— 牛马：压力转接（被动）。回弹脉冲 + 两侧收拢箭头 + 借力闪光 ——
  F.officePulseArt=function(g,p,x,y,k,now,fine){
    const st=p.cnt?.nv,age=now-(st?.dispatchAt??-99);if(age<0||age>.38)return;
    const a=1-age/.38;
    g.save();g.translate(x,y);g.scale(k,k);g.globalAlpha*=a;
    g.globalCompositeOperation='lighter';
    const fl=g.createRadialGradient(0,0,0,0,0,14+age*30);
    fl.addColorStop(0,`rgba(255,224,180,${.55*a})`);fl.addColorStop(1,'rgba(244,204,161,0)');
    g.fillStyle=fl;g.beginPath();g.arc(0,0,14+age*30,0,TAU);g.fill();
    g.globalCompositeOperation='source-over';
    g.strokeStyle='#f4cca1';g.lineWidth=1.5;g.lineCap='round';g.lineJoin='round';
    for(let i=0;i<(fine?2:1);i++){g.globalAlpha*=1-i*.35;
      g.beginPath();g.arc(0,0,7+age*27+i*5,-1.5,.8);g.stroke();}
    g.globalAlpha=a;
    for(const side of[-1,1]){g.beginPath();g.moveTo(side*(20-age*24),-4);g.lineTo(side*(14-age*16),0);g.lineTo(side*(20-age*24),4);g.stroke();}
    g.restore();
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 南振（慢镜取景 / 轨迹复映 / 快进一拍 / 读羽留影）、竹竹（飞白藏羽 / 妩媚回眸 /
 * 朱砂险线 / 墨涌）、孙（欧洲步 / 篮板空接 / 压哨绝杀 / 三威胁热手）、
 * 东（过载投递 / 天空迷雾 / 熔断反压 / 负载回收）的装置绘制。
 * 写成 project(x,y,z)→{x,y,k} 投影式，2D 与 3D 共用。 */
(function(G){
  'use strict';
  const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp,lerp}=Y;
  const pt=(project,x,y,z)=>{const q=project(x,y,z||0);return Array.isArray(q)?{x:q[0],y:q[1],k:0}:q;};
  function floorRing(g,project,cx,cz,r,stroke,lw,fill,alpha=1,y=.02){
    g.save();g.globalAlpha*=alpha;g.beginPath();
    for(let i=0;i<=40;i++){const a=i/40*TAU,q=pt(project,cx+Math.cos(a)*r,y,cz+Math.sin(a)*r);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
    g.restore();
  }
  function glint(g,x,y,r,alpha,rot=0,color='#fff6cf'){
    if(alpha<=0)return;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=alpha;g.translate(x,y);g.rotate(rot);
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8,rr=i%2?r*.16:r;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}
    g.closePath();g.fill();g.restore();
  }

  // —— 南振：胶片技能卡（慢镜 / 复映 / 快进）。胶片齿孔 + 图标 + 次数 + 倒计时 ——
  F.filmCardArt=function(g,e,x,y,k){
    const ids=['sanbu','yipai','jingmo'],i=ids.indexOf(e.sid),c=Y.SKILLS[e.sid].color;
    g.save();g.translate(x+(i-1)*k*23,y);g.scale(k,k);
    g.fillStyle='rgba(0,0,0,0.32)';g.fillRect(-8.4,-9,18,22);
    const bg=g.createLinearGradient(-9,-10,9,12);
    bg.addColorStop(0,'#1b2c48');bg.addColorStop(1,'#0e1828');
    g.fillStyle=bg;g.fillRect(-9,-10,18,22);
    g.strokeStyle=c;g.lineWidth=.8;g.strokeRect(-9,-10,18,22);
    // 上下齿孔
    g.fillStyle='#0a101c';
    for(let j=0;j<4;j++){g.fillRect(-7.6+j*4.6,-9.3,2.4,1.5);g.fillRect(-7.6+j*4.6,7.8,2.4,1.5);}
    Y.SkillIcons?.draw(g,e.sid,0,-2,13,c);
    if(e.sid==='yipai'&&e.mode){
      g.strokeStyle='#f7e4b4';g.lineWidth=1.3;g.lineJoin='round';g.lineCap='round';
      g.beginPath();g.moveTo(-2,6-e.mode*2);g.lineTo(0,6+e.mode*2);g.lineTo(2,6-e.mode*2);g.stroke();
    }
    for(let j=0;j<2;j++){g.fillStyle=j<e.n?c:'#3e4b60';g.fillRect(-6+j*7,9,5,1.6);
      if(j<e.n){g.fillStyle='rgba(255,255,255,0.45)';g.fillRect(-5.6+j*7,9.3,4,.5);}}
    g.restore();
  };

  // —— 南振：读羽留影（被动）。胶片进度表 + 闪光 ——
  F.filmMeterArt=function(g,p,x,y,k,now,fine){
    const st=p.cnt?.nv||{},lit=st.filmFlash>now;
    g.save();g.translate(x,y);g.scale(k,k);
    if(lit){g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(0,0,0,0,0,20);
      hg.addColorStop(0,'rgba(255,233,177,0.55)');hg.addColorStop(1,'rgba(255,233,177,0)');
      g.fillStyle=hg;g.beginPath();g.arc(0,0,20,0,TAU);g.fill();g.restore();}
    for(let i=0;i<2;i++){
      const u=-10+i*11,on=(st.frames||0)>i;
      g.fillStyle='rgba(0,0,0,0.3)';g.fillRect(u+.6,-2.4,8,6);
      const fg=g.createLinearGradient(u,-3,u,3);
      if(lit){fg.addColorStop(0,'#fff6d8');fg.addColorStop(1,'#ffe9b1');}
      else if(on){fg.addColorStop(0,'#e3eefc');fg.addColorStop(1,'#b4c8e4');}
      else{fg.addColorStop(0,'#2c3e58');fg.addColorStop(1,'#1b2838');}
      g.fillStyle=fg;g.strokeStyle=lit?'#fff3d0':'#8faac6';g.lineWidth=.75;g.fillRect(u,-3,8,6);g.strokeRect(u,-3,8,6);
      g.fillStyle='#293b52';for(const dx of [1,5])g.fillRect(u+dx,-2.25,1.4,1.1);
      if(on&&fine){g.fillStyle='rgba(255,255,255,0.5)';g.fillRect(u+.6,-2.4,6.8,.8);}
    }
    g.restore();
  };

  // —— 南振：球上的剪辑标记。慢镜取景框 / 复映胶片格 / 快进箭头 ——
  F.filmBallArt=function(g,m,project,k,fine){
    const s=m.shuttle,f=s.nf,slow=m.ents.find(e=>e.sid==='sanbu'&&e.active),bits=Y.FILM_EDIT;
    if(!s.live||s.hide||s.veil>0||s.ctl||(!slow&&!f?.edit)||!bits)return;
    const a=project(s.x,s.y,s.z||0),b=project(s.x+s.vx*.03,s.y+s.vy*.03,(s.z||0)+(s.vz||0)*.03);
    g.save();g.translate(a.x,a.y);g.scale(k,k);g.lineWidth=1.6;g.lineCap='round';
    if(slow){
      const life=clamp((slow.until-m.time)/1.45,0,1),w=16+3*life;
      // 取景框：四角 + 中心十字 + 呼吸辉光 + 倒计时条
      g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(0,0,0,0,0,w*1.5);
      hg.addColorStop(0,'rgba(174,213,255,0.28)');hg.addColorStop(1,'rgba(174,213,255,0)');
      g.fillStyle=hg;g.beginPath();g.arc(0,0,w*1.5,0,TAU);g.fill();g.restore();
      g.strokeStyle='#aed5ff';
      for(const dx of [-1,1])for(const dy of [-1,1]){
        g.beginPath();g.moveTo(dx*w,dy*(w-7));g.lineTo(dx*w,dy*w);g.lineTo(dx*(w-7),dy*w);g.stroke();
      }
      if(fine){g.globalAlpha=.5;g.lineWidth=1;g.beginPath();g.moveTo(-4,0);g.lineTo(4,0);g.moveTo(0,-4);g.lineTo(0,4);g.stroke();
        g.strokeStyle='#d8ecff';g.beginPath();g.arc(0,0,w*.42,0,TAU);g.stroke();
        g.globalAlpha=1;g.lineWidth=1.6;}
      g.globalAlpha=.66;g.beginPath();g.moveTo(-10,w+5);g.lineTo(-10+20*life,w+5);g.stroke();g.globalAlpha=1;
    }
    if(f?.edit){
      g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      if(f.edit&bits.replay){
        // 复映：一格胶片 + 齿孔 + 拖影
        g.strokeStyle='#efdeab';g.globalAlpha=.8;g.strokeRect(-16,-6,11,12);
        g.beginPath();for(const y of [-4,4]){g.moveTo(-14,y);g.lineTo(-12,y);g.moveTo(-9,y);g.lineTo(-7,y);}g.stroke();
        if(fine){g.globalAlpha=.35;g.strokeRect(-22,-5,8,10);g.strokeRect(-27,-4,6,8);g.globalAlpha=.8;
          g.fillStyle='rgba(239,222,171,0.25)';g.fillRect(-16,-6,11,12);}
        g.globalAlpha=1;
      }
      if(f.edit&bits.cut){
        // 快进：倍速箭头 + 速度线
        const rate=Y.editCutRate(f,m.time),shift=rate>1?9:5;
        g.strokeStyle='#8fd9ff';g.lineWidth=rate>1?2.1:1.4;
        for(let i=0;i<(rate>1?3:2);i++){
          const x=-20-i*shift;g.globalAlpha=.92-i*.24;g.beginPath();
          g.moveTo(x-4,-5);g.lineTo(x,0);g.lineTo(x-4,5);g.stroke();
        }
        if(fine&&rate>1){g.globalAlpha=.5;g.lineWidth=1;for(let i=0;i<3;i++){const y=(i-1)*4;g.beginPath();g.moveTo(-34,y);g.lineTo(-24,y);g.stroke();}}
        g.globalAlpha=1;
      }
    }
    g.restore();
  };

  // —— 竹竹 / 孙 / 东：俱乐部技能卡（图标 + 状态标签 + 倒计时条 + 热手描边）——
  F.clubCardArt=function(g,id,e,cx,sk,label,k,fine){
    g.save();g.translate(cx,0);
    const hot=e.hot||id==='kongjie'&&e.t<=Y.sunClockWindow(e);
    // 投影 + 渐变底
    g.fillStyle='rgba(0,0,0,0.32)';Y.rr(g,-39.4,-11.6,80,29,8);g.fill();
    const bg=g.createLinearGradient(-40,-13,40,16);
    bg.addColorStop(0,'#17273b');bg.addColorStop(1,'#0c1622');
    g.fillStyle=bg;Y.rr(g,-40,-13,80,29,8);g.fill();
    g.strokeStyle=hot?'#ffd681':sk.color;g.lineWidth=hot?2:1;g.stroke();
    if(hot&&fine){g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=.35+.25*Math.sin(k*0+ (e.t||0)*0);
      g.strokeStyle='#ffd681';g.lineWidth=3.5;Y.rr(g,-40,-13,80,29,8);g.stroke();g.restore();}
    Y.SkillIcons?.draw(g,id,-27,0,17);
    g.font=Y.canvasFont(10,600);g.textAlign='left';g.textBaseline='middle';g.fillStyle=sk.color;g.fillText(sk.short,-14,-4);
    g.font=Y.canvasFont(9);g.fillStyle='#e5e9df';g.fillText(label,-14,7);
    // 倒计时条
    g.fillStyle='#0a121c';g.fillRect(-31,14,62,1.5);
    g.fillStyle=sk.color;g.fillRect(-31,14,62*clamp(e.t/sk.dur,0,1),1.5);
    g.restore();
  };

  // —— 孙：篮板。钢化玻璃 + 斜高光 + 篮筐 + 编织网 + 立柱 + 落地投影 ——
  F.gongdanArt=function(g,e,project,time,fine){
    const c=pt(project,e.x,e.y,e.z||0),k=c.k,base=pt(project,e.x,0,e.z||0);
    g.save();g.globalAlpha*=e.warm>0?.42:.94;
    // 立柱
    const pg=g.createLinearGradient(c.x-k*.04,0,c.x+k*.04,0);
    pg.addColorStop(0,'#5a4a36');pg.addColorStop(.5,'#fbc77e');pg.addColorStop(1,'#5a4a36');
    g.strokeStyle=pg;g.lineWidth=Math.max(2,k*.05);g.lineCap='round';
    g.beginPath();g.moveTo(base.x,base.y);g.lineTo(c.x,c.y-k*.45);g.stroke();
    if(fine){floorRing(g,project,e.x,e.z||0,.34,'rgba(251,199,126,0.45)',Math.max(1,k*.016),'rgba(251,199,126,0.10)');}
    g.translate(c.x,c.y);
    // 篮板：钢化玻璃
    const bg=g.createLinearGradient(-k*.56,-k*.52,k*.56,k*.16);
    bg.addColorStop(0,'rgba(220,242,255,0.32)');bg.addColorStop(.5,'rgba(120,170,210,0.28)');bg.addColorStop(1,'rgba(20,42,60,0.80)');
    g.fillStyle=bg;g.strokeStyle='#ffd692';g.lineWidth=Math.max(1.5,k*.03);Y.rr(g,-k*.56,-k*.52,k*1.12,k*.68,4);g.fill();g.stroke();
    g.strokeStyle='rgba(255,255,255,0.5)';g.lineWidth=Math.max(1,k*.02);
    g.beginPath();g.moveTo(-k*.42,-k*.46);g.lineTo(-k*.18,-k*.02);g.moveTo(-k*.3,-k*.46);g.lineTo(-k*.14,-k*.2);g.stroke();
    if(fine){g.globalCompositeOperation='lighter';g.fillStyle='rgba(255,255,255,0.14)';
      const sw=((time*.35)%1)*k*1.6-k*.8;g.beginPath();g.moveTo(sw,-k*.5);g.lineTo(sw+k*.14,-k*.5);g.lineTo(sw-k*.1,k*.16);g.lineTo(sw-k*.24,k*.16);g.closePath();g.fill();
      g.globalCompositeOperation='source-over';}
    // 瞄准框
    g.strokeStyle='#ff9f52';g.lineWidth=Math.max(1.2,k*.025);g.strokeRect(-k*.22,-k*.32,k*.44,k*.3);
    // 篮筐
    g.strokeStyle='#ff8a3d';g.lineWidth=Math.max(2,k*.04);g.beginPath();g.ellipse(0,k*.18,k*.48,k*.12,0,0,TAU);g.stroke();
    g.strokeStyle='rgba(255,220,170,0.8)';g.lineWidth=Math.max(1,k*.014);g.beginPath();g.ellipse(0,k*.18-k*.012,k*.48,k*.12,0,Math.PI,TAU);g.stroke();
    // 编织网
    g.strokeStyle='rgba(255,248,236,0.85)';g.lineWidth=Math.max(1,k*.016);
    for(let i=-2;i<=2;i++){g.beginPath();g.moveTo(i*k*.17,k*.2);g.quadraticCurveTo(i*k*.14,k*.4,i*k*.1,k*.54);g.stroke();}
    for(const [a,b] of [[.34,.30],[.46,.40]]){g.beginPath();g.moveTo(-k*.32,k*a);g.quadraticCurveTo(0,k*(a+.05),k*.32,k*a);g.stroke();
      g.beginPath();g.moveTo(-k*.24,k*b);g.quadraticCurveTo(0,k*(b+.04),k*.24,k*b);g.stroke();}
    g.restore();
    glint(g,c.x-k*.4,c.y-k*.4,k*.1,.5+.5*Math.sin(time*5),time,'#fff3d0');
    return c;
  };

  // —— 东：熔断反压。径向光晕 + 三段旋转护盾弧 + 缓存箭头 + 触发脉冲 ——
  F.rongzaiArt=function(g,p,st,project,time,fine){
    const q=pt(project,p.x,p.y+1.1,p.z||0),k=q.k,pulse=st.counterFx?1-st.counterFx.t/st.counterFx.T:0;
    g.save();g.translate(q.x,q.y);
    const sg=g.createRadialGradient(0,0,k*.15,0,0,k*(.75+pulse*.35));
    sg.addColorStop(0,'rgba(148,245,214,0.18)');sg.addColorStop(.6,'rgba(148,245,214,0.08)');sg.addColorStop(1,'rgba(148,245,214,0)');
    g.fillStyle=sg;g.beginPath();g.arc(0,0,k*(.75+pulse*.35),0,TAU);g.fill();
    // 护盾弧：三层，每层带高光
    for(let i=0;i<3;i++){
      const a0=i*TAU/3+time*1.6,rx=k*(.44+pulse*.36),ry=k*(.68+pulse*.26);
      g.strokeStyle='#9cf5db';g.lineWidth=Math.max(1.8,k*.034);g.globalAlpha=.85;g.lineCap='round';
      g.beginPath();g.ellipse(0,0,rx,ry,0,a0,a0+1.45);g.stroke();
      if(fine){g.strokeStyle='#eafff7';g.lineWidth=Math.max(1,k*.012);g.globalAlpha=.9;
        g.beginPath();g.ellipse(0,0,rx,ry,0,a0+.2,a0+.7);g.stroke();}
    }
    g.globalAlpha=1;
    // 熔断触发：向内收拢的环
    if(pulse>0){g.strokeStyle='#ffe0a2';g.lineWidth=Math.max(1.5,k*.026);g.globalAlpha=1-pulse;
      g.beginPath();g.ellipse(0,0,k*(1.3-pulse*.8),k*(1.7-pulse*1.0),0,0,TAU);g.stroke();g.globalAlpha=1;}
    // 缓存箭头
    g.strokeStyle='#ffe0a2';g.lineWidth=Math.max(2,k*.04);g.lineCap='round';g.lineJoin='round';
    for(let i=0;i<(st.cache||0);i++){g.beginPath();g.moveTo(k*.42,-k*.26+i*k*.22);g.lineTo(k*.52,-k*.16+i*k*.22);g.lineTo(k*.42,-k*.06+i*k*.22);g.stroke();}
    g.restore();
    return q;
  };

  // —— 竹竹：朱砂险线。贴网 / 压线两种模式，带流动光点与警示闪烁 ——
  F.luokuanArt=function(g,p,risk,project,time,spatial,m,fine){
    const H=m.halfOf(1-p.idx);
    const draw=(a,b,alpha)=>{
      const p0=pt(project,...a),p1=pt(project,...b);
      g.save();
      g.strokeStyle=`rgba(255,148,172,${.45*alpha})`;g.lineWidth=5;g.lineCap='round';
      g.beginPath();g.moveTo(p0.x,p0.y);g.lineTo(p1.x,p1.y);g.stroke();
      g.strokeStyle='#ffc2cf';g.lineWidth=1.6;
      g.beginPath();g.moveTo(p0.x,p0.y);g.lineTo(p1.x,p1.y);g.stroke();
      if(fine){
        // 沿线的流动光点
        g.globalCompositeOperation='lighter';
        for(let i=0;i<5;i++){const u=((time*.45+i/5)%1),x=p0.x+(p1.x-p0.x)*u,y=p0.y+(p1.y-p0.y)*u;
          g.fillStyle='rgba(255,220,230,0.9)';g.beginPath();g.arc(x,y,Math.max(1.5,p0.k*.03),0,TAU);g.fill();}
        g.globalCompositeOperation='source-over';
        // 朱砂颗粒
        g.fillStyle='rgba(227,103,119,0.75)';
        for(let i=0;i<7;i++){const u=((i*37)%100)/100,x=p0.x+(p1.x-p0.x)*u,y=p0.y+(p1.y-p0.y)*u+(Math.sin(time*3+i)*2-1);
          g.beginPath();g.arc(x,y,Math.max(1,p0.k*.016),0,TAU);g.fill();}
      }
      g.restore();
    };
    if(risk.mode==='net'){
      draw([0,Y.C.NET_H+.06,-2.5],[0,Y.C.NET_H+.06,2.5],1);
      if(!spatial){const q=pt(project,0,Y.C.NET_H+.1,0);
        g.save();g.strokeStyle='#ff9db2';g.lineWidth=1.6;g.beginPath();g.arc(q.x,q.y,8,0,TAU);g.stroke();
        if(fine){g.strokeStyle='#ffd0da';g.lineWidth=1;g.beginPath();g.arc(q.x,q.y,4,0,TAU);g.stroke();}
        g.restore();}
    }else{
      if(spatial)draw([p.dir*H,.02,-2.59],[p.dir*H,.02,2.59],1);
      else{const q=pt(project,p.dir*H,0,0);
        g.save();g.fillStyle='#ff9db2';g.fillRect(q.x-3.5,q.y-4,7,9);
        if(fine){g.fillStyle='#ffd0da';g.fillRect(q.x-1.5,q.y-2,3,5);}g.restore();}
    }
  };

  // —— 竹竹：墨涌被动读数。两滴墨 + 附墨层数 ——
  F.moyunArt=function(g,p,st,y,charges,n,fine){
    g.save();
    for(let i=0;i<2;i++){
      const on=i<n,cx=-12+i*12;
      if(on&&fine){g.save();g.globalCompositeOperation='lighter';
        const hg=g.createRadialGradient(cx,y,0,cx,y,9);
        hg.addColorStop(0,'rgba(203,210,237,0.5)');hg.addColorStop(1,'rgba(203,210,237,0)');
        g.fillStyle=hg;g.beginPath();g.arc(cx,y,9,0,TAU);g.fill();g.restore();}
      const dg=g.createLinearGradient(cx-5,y-5,cx+5,y+6);
      dg.addColorStop(0,on?'#eef2ff':'#2c3a52');dg.addColorStop(1,on?'#aab4d6':'#1b2536');
      g.fillStyle=dg;g.strokeStyle=on?'#ffffff':'#a8b4ce';g.lineWidth=.8;
      g.beginPath();g.moveTo(cx,y-5);g.bezierCurveTo(cx-7,y+3,cx+5,y+7,cx,y-5);g.fill();g.stroke();
      if(on){g.fillStyle='rgba(255,255,255,0.8)';g.beginPath();g.ellipse(cx-1.5,y+1,1,.9,-.4,0,TAU);g.fill();}
    }
    g.textAlign='left';g.textBaseline='middle';g.fillStyle='#dae0f2';g.font=Y.canvasFont(9,600);
    g.fillText(charges>1?'下拍附墨 ×'+charges:charges?'下拍附墨':'墨涌 '+n+'/2',15,y+1);
    g.restore();
  };

  // —— 孙：三威胁热手（被动）。三种花式徽章 + 热手辉光 + 稳定回球进度 ——
  F.qiuyouArt=function(g,st,y,listLen,time,fine){
    const yy=listLen?-31:9;
    g.save();
    const hot=!!st.hot;
    if(hot&&fine){g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(0,yy,0,0,yy,56);
      hg.addColorStop(0,`rgba(255,226,163,${.28+.12*Math.sin(time*7)})`);hg.addColorStop(1,'rgba(255,226,163,0)');
      g.fillStyle=hg;g.beginPath();g.arc(0,yy,56,0,TAU);g.fill();g.restore();}
    g.font=Y.canvasFont(9,600);g.textAlign='center';g.textBaseline='middle';
    ['突破','空接','节奏'].forEach((label,i)=>{
      const on=hot||(st.styleBits||0)&(1<<i),cx=-32+i*34;
      g.fillStyle='rgba(0,0,0,0.3)';Y.rr(g,cx-15,y-7,31,17,4);g.fill();
      const bg=g.createLinearGradient(cx-15,y-8,cx+15,y+9);
      if(on){bg.addColorStop(0,'#ffd896');bg.addColorStop(1,'#e09a48');}else{bg.addColorStop(0,'#2e3a4c');bg.addColorStop(1,'#1c2532');}
      g.fillStyle=bg;Y.rr(g,cx-15.5,y-8,31,17,4);g.fill();
      if(on){g.strokeStyle='#fff0cf';g.lineWidth=.8;g.stroke();}
      g.fillStyle=on?'#261d13':'#9babb8';g.fillText(label,cx,y+1);
    });
    if(hot){g.fillStyle='#ffe2a3';g.font=Y.canvasFont(10,700);g.fillText('热手 · 下一招强化',0,yy-17);}
    else{g.fillStyle='#f3d8b2';g.font=Y.canvasFont(9);g.fillText('稳定回球 '+(st.possessions||0)+'/3',0,yy-17);}
    if(st.drive?.t>0||st.rebound?.t>0){g.fillStyle='#ffe6b4';g.fillText(st.rebound?'篮板补拍 · 94%':'突破回球 · 86%',0,yy-32);}
    g.restore();
  };

  // —— 东：负载回收（被动）。缓存格 + 过载读数 ——
  F.guanceArt=function(g,st,y,listLen,time,fine){
    const yy=listLen?29:0;
    g.save();
    const n=st.cache||0,over=st.overload?.n||0;
    if(over>0&&fine){g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(0,yy,0,0,yy,40);
      hg.addColorStop(0,`rgba(255,174,126,${.3+.12*Math.sin(time*8)})`);hg.addColorStop(1,'rgba(255,174,126,0)');
      g.fillStyle=hg;g.beginPath();g.arc(0,yy,40,0,TAU);g.fill();g.restore();}
    g.font=Y.canvasFont(10,600);g.textAlign='center';g.textBaseline='middle';
    if(over>0){
      g.fillStyle='#ffae7e';g.fillText('过载 '+over+' 拍',0,yy);
      // 过载计数点
      for(let i=0;i<3;i++){g.fillStyle=i<over?'#ffae7e':'#2c3a48';g.beginPath();g.arc(-12+i*12,yy+11,2.6,0,TAU);g.fill();}
    }else if(n>0){
      g.fillStyle='#c7e6db';g.fillText('缓存 '+n,0,yy);
      for(let i=0;i<3;i++){g.fillStyle=i<n?'#8de0cf':'#2c3a48';g.beginPath();g.arc(-12+i*12,yy+11,2.6,0,TAU);g.fill();}
    }else if(st.inkBlind?.t>0){
      g.fillStyle='#c7e6db';g.fillText('墨涌干扰 '+st.inkBlind.t.toFixed(1)+'s',0,yy);
    }
    g.restore();
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 小学生（网底球 / 串门 / 换座位 / 课间十分钟）、霖余（巡台纸车 / 武生纸偶 / 翻板戏台 / 谢幕）、
 * 沐秋（植物图谱读数）、小管（挪像 / 借笔 / 改锋 / 写生本）的装置绘制。
 * 写成 project(x,y,z)→{x,y,k} 投影式，2D 与 3D 共用。 */
(function(G){
  'use strict';
  const Y=G.YY,F=Y.SkillFX,TAU=Math.PI*2,{clamp,lerp}=Y;
  const pt=(project,x,y,z)=>{const q=project(x,y,z||0);return Array.isArray(q)?{x:q[0],y:q[1],k:0}:q;};
  function glint(g,x,y,r,alpha,rot=0,color='#fff6cf'){
    if(alpha<=0)return;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=alpha;g.translate(x,y);g.rotate(rot);
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8,rr=i%2?r*.16:r;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}
    g.closePath();g.fill();g.restore();
  }
  /** 粉笔质感地面框：粉笔灰边 + 手绘抖动 + 四角加粗 + 内部粉笔灰填充 */
  function chalkBox(g,project,x,z,half,width,color,time,fine){
    const corners=[[x-half,z-width],[x+half,z-width],[x+half,z+width],[x-half,z+width]];
    const P=corners.map(c=>pt(project,c[0],.035,c[1]));
    const k=P[0].k||1;
    g.save();
    // 粉笔灰底
    g.fillStyle=color+'1c';g.beginPath();P.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));g.closePath();g.fill();
    // 手绘抖动边（两遍略有偏移，模拟粉笔反复描）
    for(let pass=0;pass<(fine?2:1);pass++){
      g.strokeStyle=color;g.globalAlpha*=pass?.45:.9;g.lineWidth=Math.max(1.4,k*(pass?.016:.024));g.lineCap='round';g.lineJoin='round';
      g.beginPath();
      for(let i=0;i<=4;i++){
        const a=P[i%4],b=P[(i+1)%4];
        for(let j=0;j<6;j++){const u=j/6,wob=Math.sin(time*2.2+i*1.7+j*2.3+pass*1.3)*k*.012;
          const px=lerp(a.x,b.x,u)+wob,py=lerp(a.y,b.y,u)+wob*.6;
          i===0&&j===0?g.moveTo(px,py):g.lineTo(px,py);}
      }
      g.stroke();
    }
    g.globalAlpha=1;
    // 四角加粗
    g.strokeStyle=color;g.lineWidth=Math.max(2,k*.036);
    for(let i=0;i<4;i++){const a=P[i],b=P[(i+1)%4],c=P[(i+3)%4];
      g.beginPath();g.moveTo(lerp(a.x,b.x,.22),lerp(a.y,b.y,.22));g.lineTo(a.x,a.y);g.lineTo(lerp(a.x,c.x,.22),lerp(a.y,c.y,.22));g.stroke();}
    // 粉笔灰颗粒
    if(fine){g.fillStyle=color;g.globalAlpha*=.5;
      for(let i=0;i<10;i++){const u=((i*37)%100)/100,v=((i*53)%100)/100;
        const px=lerp(lerp(P[0].x,P[1].x,u),lerp(P[3].x,P[2].x,u),v),py=lerp(lerp(P[0].y,P[1].y,u),lerp(P[3].y,P[2].y,u),v);
        g.beginPath();g.arc(px,py,Math.max(.8,k*.012),0,TAU);g.fill();}
      g.globalAlpha=1;}
    g.restore();
    // 中心点
    const c=pt(project,x,.035,z);
    g.save();g.fillStyle=color;g.globalAlpha*=.7;g.beginPath();g.arc(c.x,c.y,Math.max(1.2,k*.02),0,TAU);g.fill();g.restore();
    return c;
  }
  /** 粉笔虚线：流动的短划 */
  function chalkLine(g,project,a,b,color,time,fine){
    const p0=pt(project,...a),p1=pt(project,...b),k=p0.k||1;
    g.save();g.strokeStyle=color;g.lineWidth=Math.max(1.4,k*.022);g.lineCap='round';
    g.setLineDash([k*.09,k*.07]);g.lineDashOffset=-time*k*.25;
    g.beginPath();g.moveTo(p0.x,p0.y);g.lineTo(p1.x,p1.y);g.stroke();g.setLineDash([]);
    if(fine){g.fillStyle=color;g.globalAlpha*=.6;
      for(let i=0;i<6;i++){const u=((i*29)%100)/100;g.beginPath();g.arc(lerp(p0.x,p1.x,u),lerp(p0.y,p1.y,u)+Math.sin(i*3)*k*.012,Math.max(.8,k*.012),0,TAU);g.fill();}}
    g.restore();
  }
  /** 标签牌 */
  function plate(g,text,x,y,k,color,bg='#14243de8'){
    g.save();g.font=Y.canvasFont(Math.round(11*k),800);g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(text).width+12*k,h=20*k;
    g.fillStyle='rgba(0,0,0,0.3)';Y.rr(g,x-w/2+1,y-h/2+2,w,h,5*k);g.fill();
    g.fillStyle=bg;Y.rr(g,x-w/2,y-h/2,w,h,5*k);g.fill();
    g.strokeStyle=color+'88';g.lineWidth=1;g.stroke();
    g.fillStyle=color;g.fillText(text,x,y+.5);g.restore();
  }

  // —— 小学生：粉笔游戏全场装置 ——
  F.schoolArt=function(g,m,project,k=1,fine=true){
    g.save();
    const c=m.shuttle.ctl;
    if(c?.k==='schoolRoll'){
      // 网底球：落点预告 + 弹起框 + 球上黄圈
      chalkLine(g,project,[m.shuttle.x,.06,c.z||0],[c.popX,.06,c.z||0],'#ffdb78',m.time,fine);
      const cc=chalkBox(g,project,c.popX,c.z||0,.25,.28,'#fff1ae',m.time,fine);
      const q=pt(project,m.shuttle.x,m.shuttle.y,c.z||0);
      g.save();g.strokeStyle='#ffdc79';g.lineWidth=Math.max(1.6,2*k);g.beginPath();g.ellipse(q.x,q.y,9*k,5*k,0,0,TAU);g.stroke();
      if(fine){g.strokeStyle='#fff6cf';g.lineWidth=Math.max(1,k*.012);g.beginPath();g.ellipse(q.x,q.y,6*k,3.2*k,0,0,TAU);g.stroke();}
      g.restore();
      if(c.pop){g.save();g.globalCompositeOperation='lighter';
        const hg=g.createRadialGradient(cc.x,cc.y,0,cc.x,cc.y,26*k);
        hg.addColorStop(0,'rgba(255,241,174,0.5)');hg.addColorStop(1,'rgba(255,241,174,0)');
        g.fillStyle=hg;g.beginPath();g.arc(cc.x,cc.y,26*k,0,TAU);g.fill();g.restore();}
      const tq=pt(project,c.popX,.6,c.z||0);
      plate(g,c.pop?'即将弹起':'再按弹起 · 后拉短/前推深',tq.x,tq.y,k,'#ffe3a0');
    }
    for(const p of m.players){
      const st=p.cnt?.school;if(!st)continue;
      const e=st.seat;
      if(e){
        // 换座位：旧座框 + 新座框 + 连线
        chalkBox(g,project,e.x,e.z,e.half,e.width,'#ffae9a',m.time,fine);
        chalkBox(g,project,e.to,e.toZ,.45,.45,'#ffe5b9',m.time,fine);
        chalkLine(g,project,[e.x,.06,e.z],[e.to,.06,e.toZ],'#ffb7a4',m.time,fine);
        const a=pt(project,e.x,.78,e.z),b=pt(project,e.to,.45,e.toZ);
        plate(g,'换座 '+Math.max(0,e.t).toFixed(1)+'s',a.x,a.y,k,'#ffbcaa');
        plate(g,'新座位',b.x,b.y,k,'#ffe5b9');
        // 移动方向箭头
        if(fine){const mx=lerp(a.x,b.x,.5),my=lerp(a.y,b.y,.5)+12*k,ang=Math.atan2(b.y-a.y,b.x-a.x);
          g.save();g.translate(mx,my);g.rotate(ang);g.strokeStyle='#ffe5b9';g.lineWidth=Math.max(1.4,k*.022);g.lineCap='round';g.lineJoin='round';
          const ph=((m.time*1.5)%1)*k*.16;
          g.beginPath();g.moveTo(-k*.08+ph,-k*.05);g.lineTo(ph,0);g.lineTo(-k*.08+ph,k*.05);g.stroke();g.restore();}
      }
      const v=st.visit;
      if(v){
        // 串门：出口框 + 钻网连线
        chalkBox(g,project,p.dir*1.15,v.z,.32,.4,'#86eee0',m.time,fine);
        chalkLine(g,project,[p.side*1.1,.06,v.z],[p.dir*1.15,.06,v.z],'#86eee0',m.time,fine);
        const tq=pt(project,p.x,p.y+2.1,p.z||0);
        plate(g,v.phase==='visit'?'串门 '+Math.max(0,v.t).toFixed(1)+'s · 可返回':v.phase==='enter'?'钻网串门':'回家啦',tq.x,tq.y,k,'#98f4e4');
      }else if(st.excited>0&&p.passive==='kejian'){
        const tq=pt(project,p.x,p.y+2.12,p.z||0);
        plate(g,'课间 '+Math.ceil(st.excited)+'s · 连招 '+st.rewards+'/3',tq.x,tq.y,k,'#ffe097');
      }
      if(st.ready>0){const tq=pt(project,p.x,p.y+2.58,p.z||0);plate(g,'网底球待命',tq.x,tq.y,k,'#ffe097');}
      if(st.seatMove){
        // 椅子：座面 + 两条腿
        const q=pt(project,p.x,.2,p.z||0);
        g.save();g.strokeStyle='#ffb998';g.lineWidth=Math.max(1.6,2*k);g.lineCap='round';
        g.beginPath();g.moveTo(q.x-9*k,q.y);g.lineTo(q.x+9*k,q.y);g.moveTo(q.x-7*k,q.y);g.lineTo(q.x-7*k,q.y+8*k);g.moveTo(q.x+7*k,q.y);g.lineTo(q.x+7*k,q.y+8*k);g.stroke();
        if(fine){g.beginPath();g.moveTo(q.x-9*k,q.y);g.lineTo(q.x-9*k,q.y-9*k);g.moveTo(q.x-9*k,q.y-9*k);g.lineTo(q.x+2*k,q.y-9*k);g.stroke();}
        g.restore();
      }
    }
    g.restore();
  };

  // —— 沐秋：植物图谱读数（被动）。花谱 / 锁谱 + 音符 + 藤蔓额度 ——
  F.wuhouArt=function(g,p,x,y,k,time,fine){
    const gd=p.cnt?.garden;if(!gd)return;
    const vines=!!gd.vines;
    const notes=Array.isArray(gd.notes)?gd.notes:(gd.notes?String(gd.notes).split(''):[]);
    const text=(vines?'锁谱 ':'花谱 ')+(Y.botanyNotation?.(notes)||'—')+(vines?' · 已用 '+gd.vines.spent+'/3':'');
    g.save();
    g.font=Y.canvasFont(Math.round(10*k),700);g.textAlign='center';g.textBaseline='middle';
    const w=g.measureText(text).width+16*k,h=20*k;
    g.fillStyle='rgba(0,0,0,0.3)';Y.rr(g,x-w/2+1,y-h/2+2,w,h,h/2);g.fill();
    const bg=g.createLinearGradient(x-w/2,y-h/2,x+w/2,y+h/2);
    bg.addColorStop(0,vines?'#1f3a34':'#263a2a');bg.addColorStop(1,vines?'#12241f':'#152118');
    g.fillStyle=bg;Y.rr(g,x-w/2,y-h/2,w,h,h/2);g.fill();
    g.strokeStyle=vines?'#94e4dc':'#c8df95';g.lineWidth=1;g.stroke();
    g.fillStyle=vines?'#c8f6ee':'#e2f2c2';g.fillText(text,x,y+.5);
    // 音符点：已记下的谱
    if(fine&&notes.length){
      const n=Math.min(4,notes.length);
      for(let i=0;i<n;i++){const cx=x-w/2+8*k+i*7*k,cy=y+h/2+5*k;
        g.fillStyle=vines?'#94e4dc':'#c8df95';g.beginPath();g.arc(cx,cy,Math.max(1.5,2.2*k),0,TAU);g.fill();
        g.strokeStyle=vines?'#94e4dc':'#c8df95';g.lineWidth=Math.max(.8,k*.01);g.beginPath();g.moveTo(cx+1.8*k,cy);g.lineTo(cx+1.8*k,cy-6*k);g.stroke();}
    }
    // 藤蔓额度格
    if(vines){for(let i=0;i<3;i++){const cx=x+w/2-22*k+i*8*k,cy=y+h/2+5*k,on=i<(3-(gd.vines.spent||0));
      g.fillStyle=on?'#e8bd65':'#2c3a34';g.strokeStyle='#e8bd65';g.lineWidth=.8;
      g.beginPath();g.ellipse(cx,cy,2.6*k,3.4*k,0,0,TAU);g.fill();g.stroke();}}
    g.restore();
  };

  // —— 霖余：谢幕（被动）。纸花 + 幕布弧 ——
  F.jiyaoArt=function(g,p,x,y,k,time,fine){
    const st=p.cnt?.paper||p.cnt?.jiyao;if(!st)return;
    g.save();g.translate(x,y);g.scale(k,k);
    const n=st.curtain??st.left??0;
    // 幕布弧
    g.strokeStyle='#ffce82';g.lineWidth=1.6;g.lineCap='round';
    g.beginPath();g.moveTo(-16,0);g.quadraticCurveTo(0,-9,16,0);g.stroke();
    if(fine){g.strokeStyle='#ffe6b8';g.lineWidth=.8;g.beginPath();g.moveTo(-13,2);g.quadraticCurveTo(0,-5,13,2);g.stroke();}
    // 纸花
    for(let i=0;i<3;i++){
      const on=i<n,cx=(i-1)*9,cy=8;
      if(on){
        for(let j=0;j<5;j++){const a=j*TAU/5+time*.6;g.fillStyle=j%2?'#ffd896':'#ffce82';
          g.beginPath();g.ellipse(cx+Math.cos(a)*2.2,cy+Math.sin(a)*2.2,2,1.3,a,0,TAU);g.fill();}
        g.fillStyle='#fff6e0';g.beginPath();g.arc(cx,cy,1,0,TAU);g.fill();
      }else{g.strokeStyle='#5a4a36';g.lineWidth=.8;g.beginPath();g.arc(cx,cy,2.4,0,TAU);g.stroke();}
    }
    g.restore();
  };

  // —— 滕总：马戏团演员（喝彩聚光 / 飞索秋千 / 杂技彩球 / 穿火戏圈） ——
  function circusStar(g,x,y,R,r,rot=0,fill='#fff1b3',stroke='#c6881d',lw=1){
    g.save();g.translate(x,y);g.rotate(rot);g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8-Math.PI/2,rad=i%2?r:R;i?g.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):g.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);}
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
    g.restore();
  }
  function qRot(q,vx,vy,vz){
    const w=q[0],x=q[1],y=q[2],z=q[3];
    const tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
    return [vx+w*tx+(y*tz-z*ty),vy+w*ty+(z*tx-x*tz),vz+w*tz+(x*ty-y*tx)];
  }
  function flameTongue(g,x,y,ang,len,wid,cOuter,cInner){
    g.save();g.translate(x,y);g.rotate(ang);
    g.fillStyle=cOuter;
    g.beginPath();g.moveTo(0,-wid);g.quadraticCurveTo(len*.55,-wid*.65,len,0);g.quadraticCurveTo(len*.55,wid*.65,0,wid);g.quadraticCurveTo(-wid*.45,0,0,-wid);g.closePath();g.fill();
    if(cInner){
      g.fillStyle=cInner;
      g.beginPath();g.moveTo(0,-wid*.48);g.quadraticCurveTo(len*.38,-wid*.32,len*.68,0);g.quadraticCurveTo(len*.38,wid*.32,0,wid*.48);g.closePath();g.fill();
    }
    g.restore();
  }
  F.circusFlameRacket=function(g,x,y,sc=1,t=0,ang=0,fine=true){
    // 2D 角色在“世界单位”画布中以 1/42 传入比例；3D 传入像素比例 k/42。
    // 不要给 sc 设下限，否则 2D 会被放大成铺满全屏的火焰（2026-12 视野遮挡 bug）。
    // 拍刃只是拍头附近的点缀：光晕半径收在拍头大小的 1~2 倍内并压低亮度，
    // 不再盖住角色的脸和来球路线（二次反馈：仍然过大遮挡视线）。
    const s=Math.max(.001,sc),pulse=.82+.18*Math.sin(t*22);
    g.save();g.translate(x,y);g.rotate(ang);g.globalCompositeOperation='lighter';
    const gr=g.createRadialGradient(0,0,1*s,0,0,11*s*pulse);
    gr.addColorStop(0,'rgba(255,252,215,0.5)');
    gr.addColorStop(.4,'rgba(255,156,48,0.34)');
    gr.addColorStop(.75,'rgba(255,62,32,0.18)');
    gr.addColorStop(1,'rgba(220,24,24,0)');
    g.fillStyle=gr;g.beginPath();g.ellipse(0,0,9.5*s*pulse,11.5*s*pulse,0,0,TAU);g.fill();
    const n=fine?5:3;
    for(let i=0;i<n;i++){
      const a=t*6.5+i*TAU/n,ox=Math.cos(a)*5*s,oy=Math.sin(a)*6.5*s;
      const flick=.78+.34*Math.sin(t*24+i*1.9);
      flameTongue(g,ox,oy,a-.22,(5+3.2*flick)*s,(2.1+.7*flick)*s,i%2?'rgba(255,108,36,0.82)':'rgba(255,192,48,0.86)',fine?'rgba(255,250,210,0.86)':null);
    }
    g.strokeStyle='rgba(255,232,128,0.78)';g.lineWidth=1.3*s;
    g.beginPath();g.ellipse(0,0,5.4*s,7*s,0,0,TAU);g.stroke();
    if(fine){
      for(let i=0;i<3;i++){
        const a=t*9+i*TAU/3,r=(8+2*Math.sin(t*14+i))*s;
        // 星芒描边同样按 sc 缩放：2D 画布是世界单位，裸 .6 会变成 58px 粗的粉色巨星。
        circusStar(g,Math.cos(a)*r,Math.sin(a)*r*1.15,2.5*s,1.0*s,a,'#fff8c8','#ff595e',Math.min(.6,.6*s));
      }
    }
    g.restore();
  };
  F.drawCircusGlobe=function(g,e,m,project,k=1,fine=true){
    const R=Y.circusRules,t=m.time||0,rBall=R.globe.ballRadius||.34;
    const owner=m.players?.[e.o],ridden=owner?.cnt?.circus?.riding===e.id;
    const gx=ridden?owner.x:e.x;
    const gz=ridden?(owner.z||0):(e.z||0);
    const gy=ridden?Math.max(rBall,owner.y-(R.globe.rideLift-rBall)):(e.y||rBall);
    const c=pt(project,gx,gy,gz),sh=pt(project,gx,.02,gz);
    const topP=pt(project,gx,gy+rBall,gz),botP=pt(project,gx,Math.max(0,gy-rBall),gz);
    const rad=Math.max(10,Math.abs(topP.y-botP.y)*.5||(c.k||45)*rBall);
    const burning=e.burning>0,is3D=c.d!=null;
    const screenDir=is3D?1:(Math.sign(pt(project,gx+.35,gy,gz).x-c.x)||1);
    const q=e.q||(()=>{const a=(e.spin||0)*.5;return[Math.cos(a),0,0,-Math.sin(a)];})();
    const projSphere=(vx,vy,vz)=>{
      const [rx,ry,rz]=qRot(q,vx,vy,vz);
      if(is3D){
        const p=pt(project,gx+rBall*rx,gy+rBall*ry,gz+rBall*rz);
        return {x:p.x-c.x,y:p.y-c.y,front:(c.d-p.d)/rBall};
      }
      return {x:screenDir*rad*rx,y:-rad*ry,front:rz};
    };
    g.save();
    // 地面投影
    g.fillStyle=burning?'rgba(255,105,36,0.42)':'rgba(8,14,26,0.38)';
    g.beginPath();g.ellipse(sh.x,sh.y,rad*(burning?1.45:1.12),rad*.34,0,0,TAU);g.fill();
    // 垫球感应环（踢出高亮 / 静止守护淡环 / 烈焰扩圈）
    if(e.tossing>0||(e.guardLeft>0&&!ridden)){
      const pulse=.55+.45*Math.sin(t*(e.tossing>0?18:6));
      const ringScale=(e.tossing>0?2.5:1.8)*(burning?1.22:1);
      g.strokeStyle=burning?'rgba(255,120,45,'+(0.88*pulse)+')':e.tossing>0?'rgba(255,212,72,'+(0.8*pulse)+')':'rgba(255,212,72,'+(0.34*pulse)+')';
      g.lineWidth=e.tossing>0||burning?2.4:1.4;
      g.beginPath();g.ellipse(sh.x,sh.y,rad*ringScale,rad*ringScale*.32,0,0,TAU);g.stroke();
    }
    // 踩球滚动时球底接触面的细微摩擦火花/滚尘
    const mvSpd=ridden?Math.hypot(owner.vx||0,owner.vz||0):Math.hypot(e.vx||0,e.vz||0);
    if(mvSpd>1.2){
      const backX=ridden?-(owner.vx||0)/mvSpd:-(e.vx||0)/mvSpd;
      const backZ=ridden&&is3D?-(owner.vz||0)/mvSpd:is3D?-(e.vz||0)/mvSpd:0;
      const tail=pt(project,gx+backX*.42,.04,gz+backZ*.42);
      g.save();g.globalCompositeOperation='lighter';
      for(let i=0;i<(fine?4:2);i++){
        const u=((t*7+i*.27)%1);
        const px=lerp(sh.x,tail.x,u)+(i%2?2:-2)*k,py=lerp(sh.y,tail.y,u)-Math.sin(u*Math.PI)*5*k;
        g.fillStyle=burning?'rgba(255,175,65,'+(1-u)*.85+')':'rgba(255,232,165,'+(1-u)*.55+')';
        g.beginPath();g.arc(px,py,(burning?3.2:2.2)*(1-u*.5)*k,0,TAU);g.fill();
      }
      g.restore();
    }
    g.save();g.translate(c.x,c.y);
    if(burning){
      g.save();g.globalCompositeOperation='lighter';
      const bg=g.createRadialGradient(0,0,rad*.72,0,0,rad*1.85);
      bg.addColorStop(0,'rgba(255,238,145,0.62)');bg.addColorStop(.52,'rgba(255,102,36,0.44)');bg.addColorStop(1,'rgba(220,38,62,0)');
      g.fillStyle=bg;g.beginPath();g.arc(0,0,rad*1.85,0,TAU);g.fill();
      for(let i=0;i<(fine?8:5);i++){
        const a=t*6.5+i*TAU/(fine?8:5),fx=Math.cos(a)*rad*1.04,fy=Math.sin(a)*rad*1.04;
        flameTongue(g,fx,fy,a,(7+4*Math.sin(t*18+i))*k,3.4*k,'rgba(255,105,36,0.88)','rgba(255,244,175,0.9)');
      }
      g.restore();
    }
    // 球体底色
    g.beginPath();g.arc(0,0,rad,0,TAU);g.fillStyle=burning?'#ffe69c':'#fff6e4';g.fill();
    g.save();g.clip();
    // 真实 3D 四元数旋转球面花纹：6 个球面圆片 + 3 条正交金带 + 可见球面星徽
    const drawCap=(ux,uy,uz,e1x,e1y,e1z,e2x,e2y,e2z,angR,fill)=>{
      const ctr=projSphere(ux,uy,uz);
      if(ctr.front<-.48)return;
      const ca=Math.cos(angR),sa=Math.sin(angR),steps=14;
      g.beginPath();
      for(let i=0;i<=steps;i++){
        const a=i/steps*TAU,cc=Math.cos(a)*sa,ss=Math.sin(a)*sa;
        const p=projSphere(ux*ca+e1x*cc+e2x*ss,uy*ca+e1y*cc+e2y*ss,uz*ca+e1z*cc+e2z*ss);
        i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);
      }
      g.closePath();g.fillStyle=fill;g.fill();
    };
    const red=burning?'#ef441f':'#dc283e',blue=burning?'#ff9824':'#1c2a4d',gold='#f6c344';
    drawCap(1,0,0, 0,1,0, 0,0,1, .84, red);
    drawCap(-1,0,0, 0,1,0, 0,0,-1, .84, red);
    drawCap(0,0,1, 1,0,0, 0,1,0, .84, blue);
    drawCap(0,0,-1, -1,0,0, 0,1,0, .84, blue);
    drawCap(0,1,0, 1,0,0, 0,0,1, .52, gold);
    drawCap(0,-1,0, 1,0,0, 0,0,-1, .52, gold);
    const drawBand=(e1x,e1y,e1z,e2x,e2y,e2z)=>{
      const steps=24;
      g.strokeStyle=gold;g.lineWidth=Math.max(1.8,rad*.14);g.lineCap='round';
      let drawing=false;
      g.beginPath();
      for(let i=0;i<=steps;i++){
        const a=i/steps*TAU,p=projSphere(e1x*Math.cos(a)+e2x*Math.sin(a),e1y*Math.cos(a)+e2y*Math.sin(a),e1z*Math.cos(a)+e2z*Math.sin(a));
        if(p.front>=-.08){if(!drawing){g.moveTo(p.x,p.y);drawing=true;}else g.lineTo(p.x,p.y);}
        else drawing=false;
      }
      g.stroke();
    };
    drawBand(1,0,0, 0,1,0);
    drawBand(0,1,0, 0,0,1);
    drawBand(1,0,0, 0,0,1);
    for(const [sx,sy,sz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
      const p=projSphere(sx,sy,sz);
      if(p.front>.16){
        const sr=rad*.26*(.55+.45*clamp(p.front,0,1));
        circusStar(g,p.x,p.y,sr,sr*.38,Math.atan2(p.y,p.x),'#fff6c8','#231618',1);
      }
    }
    // 球体 3D 体积光影与脚底压印阴影
    const shadeG=g.createRadialGradient(-rad*.32,-rad*.36,rad*.1,0,0,rad*1.08);
    shadeG.addColorStop(0,'rgba(255,255,255,0.34)');
    shadeG.addColorStop(.52,'rgba(255,255,255,0)');
    shadeG.addColorStop(1,'rgba(12,18,36,0.38)');
    g.fillStyle=shadeG;g.fillRect(-rad,-rad,rad*2,rad*2);
    if(ridden){
      g.fillStyle='rgba(12,16,30,0.34)';
      g.beginPath();g.ellipse(0,-rad*.82,rad*.54,rad*.17,0,0,TAU);g.fill();
    }
    g.restore();
    // 高光 + 轮廓
    g.fillStyle='rgba(255,255,255,0.32)';g.beginPath();g.ellipse(-rad*.30,-rad*.34,rad*.28,rad*.15,-.48,0,TAU);g.fill();
    g.strokeStyle=burning?'#ffae2a':'#231618';g.lineWidth=2.2;g.beginPath();g.arc(0,0,rad,0,TAU);g.stroke();
    for(let i=0;i<R.globe.kicks;i++){
      const ox=(i-(R.globe.kicks-1)/2)*9*k,oy=rad+8*k;
      circusStar(g,ox,oy,i<e.kicks?4.2*k:2.8*k,i<e.kicks?1.6*k:1.0*k,0,i<e.kicks?(burning?'#ff8c42':'#ffca3a'):'rgba(80,75,65,.5)','#231618',.9);
    }
    g.strokeStyle=burning?'rgba(255,112,48,0.92)':'rgba(255,202,58,0.85)';g.lineWidth=2;
    g.beginPath();g.arc(0,0,rad+3.5,-Math.PI/2,-Math.PI/2+TAU*clamp(e.t/R.globe.life,0,1));g.stroke();
    g.restore();g.restore();
  };
  // 小火舌贴着环缘走，环心保持透明。前后两半分别在人物两侧绘制。
  function sideHoop(g,e,c,t,fine,pass){
    const ry=c.k*.79,rx=ry*.48,flash=clamp((e.flash||0)/.58,0,1);
    const start=pass==='back'?Math.PI/2:-Math.PI/2;
    const span=pass==='full'?TAU:Math.PI;
    g.save();g.translate(c.x,c.y);g.lineCap='round';
    g.beginPath();g.ellipse(0,0,rx,ry,0,start,start+span);
    g.strokeStyle='#9e341ee0';g.lineWidth=ry*.106;g.stroke();
    g.strokeStyle=flash>.4?'#ffc15c':'#ff852f';g.lineWidth=ry*.057;g.stroke();
    const n=(fine?8:5)*(pass==='full'?2:1);
    for(let i=0;i<n;i++){
      const a=start+span*(i+.5)/n;
      const length=ry*(.125+.036*Math.sin(8*t+a*5)+.055*flash);
      flameTongue(g,rx*Math.cos(a),ry*Math.sin(a),-Math.PI/2+.38*Math.cos(a),length,ry*.041,'#ff6126de','#ffdf83');
    }
    if(pass!=='back'){
      for(let i=0;i<e.max;i++){
        g.fillStyle=i<e.n?'#ffc353':'#643b2b99';g.strokeStyle='#763c22';g.lineWidth=.8;
        g.beginPath();g.arc((i-(e.max-1)/2)*ry*.21,ry*1.19,ry*.062,0,TAU);g.fill();g.stroke();
      }
    }
    g.restore();
  }
  // 与羽裙共用球头原点、转角和比例。背面火舌和正面火线包住羽裙，露出软木球头。
  F.shuttleEmbers=function(g,sz,t,front){
    g.save();g.scale(sz,sz);g.lineCap='round';
    if(!front){
      for(const sign of [-1,1]){
        const flick=1.8*Math.sin(13*t+sign);
        g.fillStyle='#ff5b1be6';g.beginPath();g.moveTo(1,sign*2.8);
        g.quadraticCurveTo(-6,sign*8,-18-flick,sign*8.6);
        g.lineTo(-15,sign*5);g.lineTo(-21+flick,sign*2);g.lineTo(-6,0);g.fill();
        flameTongue(g,-9,sign*5.6,Math.PI-sign*.16,9+flick,1.9,'#ff9a21','#ffe18a');
      }
    }else{
      const wave=1.45*Math.sin(12*t);
      for(const [w,col] of [[2.35,'#f77118ed'],[.95,'#ffda70']]){
        g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(-3,-2.6);
        g.bezierCurveTo(-7,-5+wave,-9,6+wave,-15,5);g.stroke();
      }
    }
    g.restore();
  };
  F.drawCircusHoop=function(g,e,m,project,k=1,fine=true,pass='full'){
    const R=Y.circusRules,t=m.time||0;
    const c=pt(project,e.x,e.y,e.z||0),base=pt(project,e.x,.04,e.z||0);
    if(m.courtMode!=='3d')return sideHoop(g,e,c,t,fine,pass);
    const fl=clamp((e.flash||0)/.58,0,1),swell=1+.17*Math.sin(fl*Math.PI);
    const ry=Math.max(26,(c.k||45)*.92)*swell,rx=(m.courtMode==='3d'?ry*.82:ry*.48)*swell;
    const a0=pass==='back'?Math.PI/2:pass==='front'?-Math.PI/2:0;
    const a1=pass==='back'?Math.PI*1.5:pass==='front'?Math.PI/2:TAU;
    g.save();
    if(pass!=='front'){
      g.fillStyle='rgba(255,118,42,'+(0.26+0.34*fl)+')';
      g.beginPath();g.ellipse(base.x,base.y,rx*(1.22+.32*fl),rx*.35,0,0,TAU);g.fill();
      g.strokeStyle='rgba(255,196,74,0.48)';g.lineWidth=1.4;g.setLineDash([4,4]);
      g.beginPath();g.moveTo(base.x,base.y);g.lineTo(c.x,c.y+ry);g.stroke();g.setLineDash([]);
      // 火圈内热浪光幕
      g.save();g.globalCompositeOperation='lighter';
      const inner=g.createRadialGradient(c.x,c.y,ry*.12,c.x,c.y,ry*1.05);
      inner.addColorStop(0,'rgba(255,244,175,'+(0.06+0.44*fl)+')');
      inner.addColorStop(.72,'rgba(255,112,42,'+(0.12+0.38*fl)+')');
      inner.addColorStop(1,'rgba(255,58,28,0)');
      g.fillStyle=inner;g.beginPath();g.ellipse(c.x,c.y,rx*1.05,ry*1.05,0,0,TAU);g.fill();
      g.restore();
    }
    if(fine){
      g.save();g.globalCompositeOperation='lighter';
      const hg=g.createRadialGradient(c.x,c.y,ry*.52,c.x,c.y,ry*(1.42+.35*fl));
      hg.addColorStop(0,'rgba(255,146,76,0)');
      hg.addColorStop(.66,'rgba(255,112,42,'+(0.38+0.48*fl)+')');
      hg.addColorStop(1,'rgba(255,58,28,0)');
      g.fillStyle=hg;g.beginPath();g.ellipse(c.x,c.y,rx*(1.46+.35*fl),ry*(1.42+.35*fl),0,a0,a1);g.fill();
      g.restore();
    }
    // 铁环与烈焰外框
    g.strokeStyle='#231618';g.lineWidth=Math.max(5.5,7.6*k);
    g.beginPath();g.ellipse(c.x,c.y,rx,ry,0,a0,a1);g.stroke();
    g.strokeStyle=fl>.25?'#ffae36':'#ff6b35';g.lineWidth=Math.max(3.6,5.2*k);
    g.beginPath();g.ellipse(c.x,c.y,rx,ry,0,a0,a1);g.stroke();
    g.strokeStyle=fl>.15?'#fffbe0':'#ffe680';g.lineWidth=Math.max(1.5,2.3*k*(1+fl*.6));
    g.beginPath();g.ellipse(c.x,c.y,rx*.96,ry*.96,0,a0,a1);g.stroke();
    // 环绕跳动火舌（穿圈瞬间暴涨！）
    const flames=fine?16:10;
    for(let i=0;i<flames;i++){
      const a=((e.spin||0)*1.05+i*TAU/flames)%TAU;
      const inBack=a>Math.PI/2&&a<Math.PI*1.5;
      if(pass==='back'&&!inBack)continue;
      if(pass==='front'&&inBack)continue;
      const fx=c.x+Math.cos(a)*rx,fy=c.y+Math.sin(a)*ry;
      const flick=.75+.38*Math.sin(t*18+i*2.1);
      const boost=1+fl*1.25;
      const fh=(9.5+5.5*flick)*k*boost,fw=(4.4+1.6*fl)*k;
      g.save();g.translate(fx,fy);g.rotate(a+Math.PI/2);
      g.fillStyle=i%2?'#ffca3a':'#ff4d2e';
      g.beginPath();g.moveTo(-fw,0);g.quadraticCurveTo(0,-fh*1.4,fw,0);g.closePath();g.fill();
      if(fine||fl>.1){g.fillStyle='#fff9d6';g.beginPath();g.moveTo(-fw*.48,0);g.quadraticCurveTo(0,-fh*.85,fw*.48,0);g.closePath();g.fill();}
      g.restore();
    }
    // 穿圈瞬间：环体额外白金冲击光圈
    if(fl>.05&&pass!=='back'){
      const u=1-fl;
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=fl;
      g.strokeStyle='#fff6cc';g.lineWidth=Math.max(2,4.5*fl*k);
      g.beginPath();g.ellipse(c.x,c.y,rx*(1+u*.42),ry*(1+u*.36),0,0,TAU);g.stroke();
      g.restore();
    }
    if(pass!=='back'){
      const total=e.max||R.hoop.uses;
      for(let i=0;i<total;i++){
        const px=c.x+(i-(total-1)/2)*9*k,py=c.y+ry+10*k;
        g.fillStyle=i<e.n?'#ffca3a':'rgba(70,55,45,.55)';g.strokeStyle='#231618';g.lineWidth=1;
        g.beginPath();g.arc(px,py,3.3*k,0,TAU);g.fill();g.stroke();
      }
    }
    g.restore();
  };
  F.circusShuttleFlame=function(g,s,project,k=1,t=0,fine=true){
    const q=pt(project,s.x,s.y,s.z||0);
    const vx=s.vx||0,vy=s.vy||0,vz=s.vz||0;
    const tail1=pt(project,s.x-vx*.075,s.y-vy*.075,(s.z||0)-vz*.075);
    const tail2=pt(project,s.x-vx*.165,s.y-vy*.165,(s.z||0)-vz*.165);
    const ang=Math.atan2(q.y-tail1.y,q.x-tail1.x);
    const tailLen=Math.max(36*k,Math.hypot(q.x-tail2.x,q.y-tail2.y));
    const sc=clamp((q.k||45)/45,.72,1.3)*k;
    const pulse=.85+.15*Math.sin(t*32);
    g.save();
    // 1. 地面火球映照热晕
    const ground=pt(project,s.x,.02,s.z||0);
    const gAlpha=clamp(.52-s.y*.07,.08,.48);
    g.save();g.globalCompositeOperation='lighter';
    const gr=g.createRadialGradient(ground.x,ground.y,0,ground.x,ground.y,26*sc);
    gr.addColorStop(0,'rgba(255,140,42,'+gAlpha+')');gr.addColorStop(1,'rgba(255,48,18,0)');
    g.fillStyle=gr;g.beginPath();g.ellipse(ground.x,ground.y,26*sc,8.5*sc,0,0,TAU);g.fill();
    g.restore();
    // 2. 炽烈火焰彗星尾焰（三层渐变 + 波动火舌边缘）
    g.save();g.globalCompositeOperation='lighter';
    g.translate(q.x,q.y);g.rotate(ang);
    const outerG=g.createLinearGradient(6*sc,0,-tailLen,0);
    outerG.addColorStop(0,'rgba(255,252,212,0.98)');
    outerG.addColorStop(.26,'rgba(255,148,40,0.92)');
    outerG.addColorStop(.62,'rgba(236,46,24,0.62)');
    outerG.addColorStop(1,'rgba(180,18,22,0)');
    const w1=14*sc*pulse,wob=Math.sin(t*38)*3.8*sc;
    g.fillStyle=outerG;
    g.beginPath();
    g.moveTo(8*sc,0);
    g.quadraticCurveTo(-tailLen*.28,-w1+wob,-tailLen*.68,-w1*.52-wob*.7);
    g.lineTo(-tailLen,wob*.4);
    g.lineTo(-tailLen*.68,w1*.52+wob*.7);
    g.quadraticCurveTo(-tailLen*.28,w1-wob,8*sc,0);
    g.closePath();g.fill();
    // 中层亮橙火柱
    const midG=g.createLinearGradient(5*sc,0,-tailLen*.74,0);
    midG.addColorStop(0,'rgba(255,255,232,1)');
    midG.addColorStop(.4,'rgba(255,198,66,0.94)');
    midG.addColorStop(1,'rgba(255,82,24,0)');
    g.fillStyle=midG;
    g.beginPath();
    g.moveTo(6*sc,0);
    g.quadraticCurveTo(-tailLen*.22,-w1*.55,-tailLen*.74,0);
    g.quadraticCurveTo(-tailLen*.22,w1*.55,6*sc,0);
    g.closePath();g.fill();
    // 球头火球核心光晕
    const coreG=g.createRadialGradient(0,0,1*sc,0,0,26*sc*pulse);
    coreG.addColorStop(0,'rgba(255,255,235,0.96)');
    coreG.addColorStop(.32,'rgba(255,196,68,0.78)');
    coreG.addColorStop(.68,'rgba(255,76,26,0.34)');
    coreG.addColorStop(1,'rgba(220,24,24,0)');
    g.fillStyle=coreG;g.beginPath();g.arc(0,0,26*sc*pulse,0,TAU);g.fill();
    // 扫掠烈焰火舌（包裹球头向后喷射）
    const tongues=fine?6:4;
    for(let i=0;i<tongues;i++){
      const spread=((i/(tongues-1))-.5)*1.25;
      const flick=.78+.32*Math.sin(t*28+i*2.3);
      flameTongue(g,-2*sc,spread*6*sc,Math.PI+spread*.45,(18+12*flick)*sc,(4.2+1.2*flick)*sc,i%2?'rgba(255,112,32,0.88)':'rgba(255,204,64,0.92)','rgba(255,252,216,0.9)');
    }
    // 2 道穿破空气的热浪激波环
    for(let i=0;i<2;i++){
      const u=((t*5.5+i*.5)%1);
      const rx=(-8-u*tailLen*.58),rr=(7+u*11)*sc;
      g.strokeStyle='rgba(255,234,142,'+(0.82*(1-u))+')';
      g.lineWidth=(2.4-u*1.4)*sc;
      g.beginPath();g.ellipse(rx,0,rr*.38,rr,0,0,TAU);g.stroke();
    }
    // 飞溅火星与马戏金星
    const sparks=fine?9:5;
    for(let i=0;i<sparks;i++){
      const u=((t*4.8+i/sparks)%1);
      const sx=-6*sc-u*tailLen*1.08;
      const sy=Math.sin(i*2.7+u*7.5)*(6+u*15)*sc;
      if(i%3===0){
        circusStar(g,sx,sy,(5.4*(1-u*.45))*sc,(2.0*(1-u*.45))*sc,t*12+i,'#fff8cc','#ff4d2e',.7);
      }else{
        g.fillStyle=i%2?'rgba(255,244,175,'+(1-u)+')':'rgba(255,112,36,'+(1-u)+')';
        g.beginPath();g.arc(sx,sy,(3.2*(1-u*.6))*sc,0,TAU);g.fill();
      }
    }
    g.restore();g.restore();
  };
  F.circusBack=function(g,m,project,k=1,fine=true){
    const t=m.time||0;
    g.save();
    // 1. 玩家穿圈冲刺背焰光晕（先画在人物身后）
    for(const p of m.players){
      const st=p.cnt?.circus;if(!st)continue;
      if(m.courtMode==='3d'&&(st.dash>0||st.hoopBurst>0)){
        const mid=pt(project,p.x,p.y+.95,p.z||0),foot=pt(project,p.x,p.y+.04,p.z||0);
        const sc=clamp((foot.k||45)/45,.65,1.25)*k;
        const intense=clamp(st.dash/.6,0,1)+clamp((st.hoopBurst||0)/.35,0,1)*.7;
        g.save();g.globalCompositeOperation='lighter';
        const aura=g.createRadialGradient(mid.x,mid.y,4*sc,mid.x,mid.y,(36+12*Math.sin(t*22))*sc);
        aura.addColorStop(0,'rgba(255,235,135,'+(0.42*Math.min(1.2,intense))+')');
        aura.addColorStop(.52,'rgba(255,96,32,'+(0.34*Math.min(1.2,intense))+')');
        aura.addColorStop(1,'rgba(220,28,32,0)');
        g.fillStyle=aura;g.beginPath();g.ellipse(mid.x,mid.y,34*sc,46*sc,0,0,TAU);g.fill();
        g.restore();
      }
    }
    // 2. 彩球（先于人物绘制，保证双脚清晰踩在彩球顶部）与火圈后半环（实现人物与羽毛球真正穿圈）
    for(const e of m.ents||[]){
      if(e.k==='circusGlobe')F.drawCircusGlobe(g,e,m,project,k,fine);
      else if(e.k==='circusHoop')F.drawCircusHoop(g,e,m,project,k,fine,'back');
    }
    g.restore();
  };
  F.circusArt=function(g,m,project,k=1,fine=true,opt){
    const R=Y.circusRules,t=m.time||0;
    g.save();
    // 1. 喝彩聚光灯 + 飞索秋千 + 滞空星翼 + 烈焰拍刃 + 钻圈烈焰冲刺 + 对手灼热减速
    for(const p of m.players){
      const foot=pt(project,p.x,p.y,p.z||0),head=pt(project,p.x,p.y+2.15,p.z||0);
      const sc=clamp((foot.k||45)/45,.65,1.25)*k;
      if((p.cnt?.circusScorch||0)>0){
        const sq=clamp(p.cnt.circusScorch/.9,0,1);
        g.save();g.globalCompositeOperation='lighter';
        const sg=g.createRadialGradient(foot.x,foot.y,2*sc,foot.x,foot.y,28*sc);
        sg.addColorStop(0,'rgba(255,120,38,'+(0.45*sq)+')');sg.addColorStop(1,'rgba(220,32,24,0)');
        g.fillStyle=sg;g.beginPath();g.ellipse(foot.x,foot.y,28*sc,9*sc,0,0,TAU);g.fill();
        g.strokeStyle='rgba(255,112,42,'+(0.9*sq)+')';g.lineWidth=2.5*sc;
        g.beginPath();g.ellipse(foot.x,foot.y,22*sc,7.2*sc,0,0,TAU);g.stroke();
        for(let i=0;i<(fine?5:3);i++){
          const a=t*6.5+i*TAU/(fine?5:3),rise=((t*36+i*11)%26)*sc;
          flameTongue(g,foot.x+Math.cos(a)*16*sc,foot.y-rise*.5,-Math.PI/2,(7+3*sq)*sc,3.2*sc,'rgba(255,98,32,0.85)','rgba(255,235,145,0.85)');
        }
        g.restore();
      }
      const st=p.cnt?.circus;if(!st)continue;
      if(st.encore>0||st.finale>0){
        const bright=st.finale>0?1:.42+st.encore*.18;
        if(fine){
          const topP=pt(project,p.x-p.dir*.35,p.y+4.8,p.z||0);
          g.save();g.globalCompositeOperation='lighter';
          const grad=g.createLinearGradient(topP.x,topP.y,foot.x,foot.y);
          grad.addColorStop(0,'rgba(255,238,150,'+(0.28*bright)+')');
          grad.addColorStop(.65,'rgba(255,202,58,'+(0.12*bright)+')');
          grad.addColorStop(1,'rgba(255,202,58,0)');
          g.fillStyle=grad;
          g.beginPath();g.moveTo(topP.x-10*sc,topP.y);g.lineTo(topP.x+10*sc,topP.y);
          g.lineTo(foot.x+46*sc,foot.y+8*sc);g.lineTo(foot.x-46*sc,foot.y+8*sc);g.closePath();g.fill();
          g.restore();
        }
        for(let i=0;i<R.encore.max;i++){
          const ang=t*(st.finale>0?3.8:1.7)+i*TAU/R.encore.max;
          const sx=head.x+Math.cos(ang)*21*sc,sy=head.y-8*sc+Math.sin(ang)*5.5*sc;
          const lit=i<st.encore||st.finale>0;
          circusStar(g,sx,sy,(lit?6.5:3.8)*sc,(lit?2.4:1.4)*sc,t*2.4+i,lit?(st.finale>0?'#fff7cc':'#ffca3a'):'rgba(90,75,55,.45)',lit?'#d9263c':'#5a4a36',1);
        }
        if(st.finale>0)plate(g,'压轴返场 '+st.finale.toFixed(1)+'s',head.x,head.y-25*sc,k,'#ffe680','#3a1020e6');
      }
      // 人物穿圈后：全身烈焰斗篷 + 多股火焰拖尾 + 爆发火环
      if(m.courtMode==='3d'&&(st.dash>0||st.hoopBurst>0)){
        const mid=pt(project,p.x,p.y+1.0,p.z||0);
        const mv=Math.hypot(p.vx||0,p.vy||0,p.vz||0);
        const bx=mv>.3?-(p.vx||0)/mv:-p.dir,by=mv>.3?-(p.vy||0)/mv*.45:-.05,bz=mv>.3&&m.courtMode==='3d'?-(p.vz||0)/mv:0;
        const tail=pt(project,p.x+bx*1.75,Math.max(.18,p.y+.85+by*1.2),(p.z||0)+bz*1.75);
        const tailAng=Math.atan2(tail.y-mid.y,tail.x-mid.x),tailD=Math.max(24*sc,Math.hypot(tail.x-mid.x,tail.y-mid.y));
        const dashA=clamp(st.dash/.35,0,1),burstA=clamp((st.hoopBurst||0)/.58,0,1);
        g.save();g.globalCompositeOperation='lighter';
        // 1) 三股炽烈火焰拖尾带
        for(let j=-1;j<=1;j++){
          const offY=j*12*sc,wob=Math.sin(t*24+j*2.2)*5*sc;
          const x0=mid.x,y0=mid.y+offY*.6,x1=mid.x+Math.cos(tailAng)*tailD*(j===0?1.12:.86),y1=mid.y+Math.sin(tailAng)*tailD*(j===0?1.12:.86)+offY+wob;
          const fg=g.createLinearGradient(x0,y0,x1,y1);
          fg.addColorStop(0,'rgba(255,248,185,'+(0.95*Math.max(dashA,burstA))+')');
          fg.addColorStop(.38,'rgba(255,124,36,'+(0.82*Math.max(dashA,burstA))+')');
          fg.addColorStop(.78,'rgba(225,38,32,'+(0.42*Math.max(dashA,burstA))+')');
          fg.addColorStop(1,'rgba(200,20,20,0)');
          g.strokeStyle=fg;g.lineWidth=(j===0?14:8.5)*sc;g.lineCap='round';
          g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo((x0+x1)*.5,(y0+y1)*.5-wob,x1,y1);g.stroke();
        }
        // 2) 周身升腾火舌（头肩、腰侧、脚边）
        const nF=fine?7:4;
        for(let i=0;i<nF;i++){
          const u=((t*3.6+i/nF)%1);
          const side=Math.sin(i*2.3+t*7)*16*sc;
          const fy=foot.y-(.1+u*.92)*Math.max(38*sc,foot.y-head.y);
          flameTongue(g,mid.x+side,fy,-Math.PI/2+Math.sin(t*14+i)*.25,(11+7*(1-u))*sc,(4.2+1.6*(1-u))*sc,'rgba(255,96,28,'+(0.88*(1-u*.55))+')','rgba(255,250,198,'+(0.92*(1-u*.6))+')');
        }
        // 3) 脚底灼热冲刺光环
        g.strokeStyle='rgba(255,176,56,'+(0.88*Math.max(dashA,burstA))+')';g.lineWidth=2.4*sc;
        g.beginPath();g.ellipse(foot.x,foot.y,22*sc,6.8*sc,0,0,TAU);g.stroke();
        // 4) 刚穿过火圈的瞬时全身炽光波纹
        if(burstA>0){
          const u=1-burstA;
          g.strokeStyle='rgba(255,244,172,'+(0.95*burstA)+')';g.lineWidth=(4.2-u*2.8)*sc;
          g.beginPath();g.arc(mid.x,mid.y,(18+u*42)*sc,0,TAU);g.stroke();
          for(let i=0;i<(fine?6:4);i++){
            const a=u*4+i*TAU/(fine?6:4),r=(18+u*36)*sc;
            circusStar(g,mid.x+Math.cos(a)*r,mid.y+Math.sin(a)*r,6.5*burstA*sc,2.4*burstA*sc,a,'#fff9d2','#ff4d2e',.8);
          }
        }
        g.restore();
      }
      // 拍刃燃焰状态：除球拍本体直接燃焰外，附加环绕火花与清晰状态提示
      if(m.courtMode==='3d'&&st.flameBlade>0){
        const pulse=.78+.22*Math.sin(t*18);
        g.save();g.globalCompositeOperation='lighter';
        for(let i=0;i<(fine?4:2);i++){
          const a=t*6.5+i*TAU/(fine?4:2);
          const rx=foot.x+Math.cos(a)*20*sc,ry=lerp(foot.y,head.y,.58)+Math.sin(a)*10*sc;
          circusStar(g,rx,ry,5.4*sc*pulse,2.0*sc*pulse,a,'#fff6c2','#ff4d2e',.8);
        }
        g.restore();
        if(!(st.finale>0))plate(g,'烈焰拍刃 '+st.flameBlade.toFixed(1)+'s',head.x,head.y-24*sc,k,'#ffd87a','#4a1210e6');
      }
      if(st.hover>0){
        const pulse=.6+.4*Math.sin(t*18);
        g.save();g.globalCompositeOperation='lighter';
        g.strokeStyle='rgba(255,222,102,'+(0.85*pulse)+')';g.lineWidth=2.3*sc;
        g.beginPath();g.ellipse(foot.x,foot.y+3*sc,19*sc,6.5*sc,0,0,TAU);g.stroke();
        circusStar(g,foot.x-19*sc,foot.y,6.5*sc,2.2*sc,t*5,'#fff4b8','#ff595e',1);
        circusStar(g,foot.x+19*sc,foot.y,6.5*sc,2.2*sc,-t*5,'#fff4b8','#ff595e',1);
        g.restore();
      }
      // 飞索秋千：高空锚环 + 红金编织索 + 摆荡弧线 + 黄金脱索区
      if(st.trapeze){
        const tr=st.trapeze;
        const anc=pt(project,tr.ax,tr.ay,tr.az||0),hand=pt(project,p.x,p.y+1.52,p.z||0);
        const u=clamp(1-tr.t/tr.T,0,1),sweet=u>=R.trapeze.sweetLo&&u<=R.trapeze.sweetHi;
        g.save();g.strokeStyle=sweet?'rgba(255,234,118,0.9)':'rgba(255,115,105,0.58)';
        g.lineWidth=Math.max(1.4,2.1*sc);g.setLineDash([6*sc,5*sc]);
        g.beginPath();
        for(let i=0;i<=14;i++){
          const point=Y.circusArcPoint(tr,i/14);
          const q=pt(project,point.x,point.y,point.z);
          i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);
        }
        g.stroke();g.setLineDash([]);
        g.strokeStyle='#231618';g.lineWidth=Math.max(3,4.4*sc);
        g.beginPath();g.moveTo(anc.x,anc.y);g.lineTo(hand.x,hand.y);g.stroke();
        g.strokeStyle=sweet?'#ffe985':'#ff595e';g.lineWidth=Math.max(1.8,2.5*sc);
        g.beginPath();g.moveTo(anc.x,anc.y);g.lineTo(hand.x,hand.y);g.stroke();
        g.fillStyle='#f6c344';g.strokeStyle='#231618';g.lineWidth=1.8;
        g.beginPath();g.arc(anc.x,anc.y,6.5*sc,0,TAU);g.fill();g.stroke();
        g.fillStyle='#dc283e';g.beginPath();g.moveTo(anc.x-16*sc,anc.y);g.lineTo(anc.x-8*sc,anc.y+9*sc);g.lineTo(anc.x-4*sc,anc.y);g.closePath();g.fill();
        g.beginPath();g.moveTo(anc.x+16*sc,anc.y);g.lineTo(anc.x+8*sc,anc.y+9*sc);g.lineTo(anc.x+4*sc,anc.y);g.closePath();g.fill();
        g.strokeStyle='#ffca3a';g.lineWidth=3.4*sc;g.lineCap='round';
        g.beginPath();g.moveTo(hand.x-10*sc,hand.y);g.lineTo(hand.x+10*sc,hand.y);g.stroke();
        if(sweet)plate(g,'黄金脱索！',head.x,head.y-18*sc,k,'#fff1a8','#4f1420e6');
        g.restore();
      }
    }
    // 2. 场上马戏道具实体：彩球 / 火圈前半环 / 穿圈重做爆发特效 / 空翻星环
    for(const e of m.ents||[]){
      if(e.k==='circusGlobe'){
        if(!opt?.skipGlobe&&!opt?.skipProps)F.drawCircusGlobe(g,e,m,project,k,fine);
      }else if(e.k==='circusHoop'){
        if(!opt?.skipProps)F.drawCircusHoop(g,e,m,project,k,fine,opt?.hoopFrontOnly?'front':'full');
      }else if(e.k==='circusRingBurst'||(e.k==='circusCombo'&&e.kind==='aerialHoop')){
        if(m.courtMode!=='3d')continue;
        // 重做：人/球穿火圈 & 烈焰命中时的定向烈焰爆发冲击波！
        const c=pt(project,e.x,e.y,e.z||0);
        const dur=e.k==='circusCombo'?.66:e.kind==='impact'?.56:.62;
        const u=clamp(1-e.t/dur,0,1),inv=1-u,sc=clamp((c.k||45)/45,.7,1.3)*k;
        const aim=pt(project,e.x+(e.dx||1)*1.4,e.y+(e.dy||0)*1.4,(e.z||0)+(e.dz||0)*1.4);
        const dirA=Math.atan2(aim.y-c.y,aim.x-c.x);
        const isShuttle=e.kind==='shuttle',isAerial=e.k==='circusCombo';
        g.save();g.globalCompositeOperation='lighter';
        // 层 1：中心白金烈焰闪爆
        if(u<.45){
          const fA=(1-u/.45);
          const flG=g.createRadialGradient(c.x,c.y,2*sc,c.x,c.y,(58+u*42)*sc);
          flG.addColorStop(0,'rgba(255,255,230,'+(0.95*fA)+')');
          flG.addColorStop(.4,'rgba(255,156,42,'+(0.75*fA)+')');
          flG.addColorStop(1,'rgba(235,40,24,0)');
          g.fillStyle=flG;g.beginPath();g.arc(c.x,c.y,(58+u*42)*sc,0,TAU);g.fill();
        }
        // 层 2：双层扩张烈焰冲击环
        const rad=(22+u*(isAerial?86:isShuttle?78:72))*sc;
        const rx=m.courtMode==='3d'?rad*.88:rad*.62;
        g.globalAlpha*=inv;
        g.strokeStyle='#fff3b8';g.lineWidth=Math.max(1.8,(7.2-u*5.4)*sc);
        g.beginPath();g.ellipse(c.x,c.y,rx,rad,0,0,TAU);g.stroke();
        g.strokeStyle='#ff5a24';g.lineWidth=Math.max(1.4,(4.8-u*3.2)*sc);
        g.beginPath();g.ellipse(c.x,c.y,rx*1.22,rad*1.16,0,0,TAU);g.stroke();
        // 层 3：沿穿圈行进方向喷射的火焰锥与烈焰火舌
        const rays=fine?11:7;
        for(let i=0;i<rays;i++){
          const spread=((i/(rays-1))-.5)*(e.kind==='impact'?TAU:1.45);
          const a=dirA+spread;
          const dist=(16+u*(isAerial?118:isShuttle?108:94))*(.75+.35*Math.sin(i*3.1))*sc;
          const bx=c.x+Math.cos(a)*dist*.55,by=c.y+Math.sin(a)*dist*.55;
          flameTongue(g,bx,by,a,(20+22*inv)*sc,(5.2+2.4*inv)*sc,i%2?'rgba(255,186,48,0.95)':'rgba(255,78,28,0.92)','rgba(255,252,218,0.92)');
        }
        // 层 4：螺旋飞散马戏火花星芒
        const stars=fine?10:6;
        for(let i=0;i<stars;i++){
          const a=dirA+((i/stars)-.5)*2.6+u*2.2;
          const d=(24+u*98*(.65+(i%3)*.22))*sc;
          circusStar(g,c.x+Math.cos(a)*d,c.y+Math.sin(a)*d,(8.2*inv+2.2)*sc,(3.0*inv+.8)*sc,a+u*4,i%2?'#fff9cc':'#ffca3a','#ff4d2e',.9);
        }
        g.restore();
      }else if(e.k==='circusPop'&&e.kind==='kick'){
        const q=pt(project,e.x,e.y,0),u=clamp(e.age/.22,0,1);
        g.save();g.globalAlpha*=1-u;g.strokeStyle='#ffcb59';g.lineWidth=q.k*.037;
        g.beginPath();g.arc(q.x,q.y,(.22+.25*u)*q.k,0,TAU);g.stroke();g.restore();
      }else if(e.k==='circusFlip'||e.k==='circusPop'||e.k==='circusCombo'||e.k==='circusFinale'){
        const c=pt(project,e.x,e.y,e.z||0),dur=e.k==='circusFinale'?.55:e.k==='circusCombo'?.6:.45;
        const u=clamp(1-e.t/dur,0,1),rad=(14+u*(e.k==='circusFinale'?62:e.k==='circusCombo'?52:38))*k;
        g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=(1-u);
        g.strokeStyle=e.k==='circusFinale'?'#fff1a8':e.k==='circusCombo'?'#ffca3a':e.sweet?'#ffe985':'#ff595e';
        g.lineWidth=Math.max(1.5,(4.8-u*3.2)*k);
        g.beginPath();g.arc(c.x,c.y,rad,0,TAU);g.stroke();
        if(e.k==='circusCombo'||e.k==='circusFinale'){
          g.strokeStyle='#ff595e';g.lineWidth=Math.max(1.2,(3.2-u*2.2)*k);
          g.beginPath();g.arc(c.x,c.y,rad*.72,0,TAU);g.stroke();
        }
        const count=e.k==='circusFinale'?8:e.k==='circusCombo'?6:5;
        for(let i=0;i<count;i++){
          const a=u*4.5+i*TAU/count;
          circusStar(g,c.x+Math.cos(a)*rad,c.y+Math.sin(a)*rad,(e.k==='circusFinale'?7.5:5.8)*k,2.2*k,a,i%2?'#fff6c8':'#ffca3a','#ff595e',.8);
        }
        g.restore();
      }
    }
    // 3. 穿圈烈焰羽毛球（重做炽烈火球特效）& 绝技/压轴加速球专属金星尾焰
    const s=m.shuttle;
    if(s?.live&&s.circusFlame){
      if(m.courtMode==='3d')F.circusShuttleFlame(g,s,project,k,t,fine);
    }else if(s?.live&&(s.circusPace||1)>1){
      const q=pt(project,s.x,s.y,s.z||0),back=pt(project,s.x-(s.vx||0)*.09,s.y-(s.vy||0)*.09,(s.z||0)-(s.vz||0)*.09);
      g.save();g.globalCompositeOperation='lighter';
      const fg=g.createLinearGradient(q.x,q.y,back.x,back.y);
      fg.addColorStop(0,'rgba(255,248,200,0.95)');fg.addColorStop(.5,'rgba(255,202,58,0.68)');fg.addColorStop(1,'rgba(255,202,58,0)');
      g.strokeStyle=fg;g.lineWidth=8*k;g.lineCap='round';
      g.beginPath();g.moveTo(q.x,q.y);g.lineTo(back.x,back.y);g.stroke();
      circusStar(g,q.x,q.y,8.5*k,3.2*k,t*15,'#fff6c8','#f6c344',1);
      g.restore();
    }
    g.restore();
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
