/* 果哥装备：贴合球场运动画风的渐进式高性能装备。纯 Canvas，无贴图和额外物理状态。
 * 600–899：喷射跑鞋；900–1199：+动力战衣；1200–1599：+火箭球拍；1600+：+火箭喷射器。 */
(function(G) {
  'use strict';
  const Y = G.YY, TAU = Math.PI * 2;
  const THEMES = {
    3: { light: '#4ecbff', rgb: '78,203,255', hot: '#dff7ff', metal: '#2c3d4f', plate: '#e4eef5', dark: '#182430' },
    4: { light: '#52e3a8', rgb: '82,227,168', hot: '#d8ffee', metal: '#213a3d', plate: '#d9eee8', dark: '#122428' },
    5: { light: '#ff9e44', rgb: '255,158,68', hot: '#fff1cc', metal: '#36323a', plate: '#f4e6d2', dark: '#1e1c24' },
    6: { light: '#ff6e48', rgb: '255,110,72', hot: '#ffe8b8', metal: '#343740', plate: '#f2ece4', dark: '#1b1e26' },
  };
  function path(g, pts) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); }
  function plate(g, pts, fill, edge, width = .012) { path(g, pts); g.fillStyle = fill; g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = width; g.stroke(); } }
  function line(g, pts, color, width = .012) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.strokeStyle = color; g.lineWidth = width; g.stroke(); }
  function disk(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
  function shortFlame(g, x, y, w, h, time) {
    const f = 1 + Math.sin(time * 28 + x * 6) * .1;
    plate(g, [[x - w, y], [x, y - h * f], [x + w, y]], '#ff8844');
    plate(g, [[x - w * .52, y], [x, y - h * .64 * f], [x + w * .52, y]], '#fff0c2');
  }
  // ---------- 负债入狱：手铐、脚镣与铁球（骨骼局部坐标，y 向上，单位米） ----------
  const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  function cuff(g, x, y, r, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.lineWidth = r * .55; g.strokeStyle = '#5c626e'; g.beginPath(); g.ellipse(0, 0, r, r * .62, 0, 0, TAU); g.stroke();
    g.lineWidth = r * .2; g.strokeStyle = '#e6eaf0'; g.beginPath(); g.ellipse(0, 0, r, r * .62, 0, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
    g.fillStyle = '#3d424c'; g.fillRect(-r * .25, -r * .95, r * .5, r * .32);
    g.restore();
  }
  /** 沿二次曲线画铁链：一节横、一节竖 */
  function chain(g, a, b, sag, links, time) {
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag];
    for (let i = 0; i <= links; i++) {
      const u = i / links, q = [(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1]];
      const d = [2 * (1 - u) * (c[0] - a[0]) + 2 * u * (b[0] - c[0]), 2 * (1 - u) * (c[1] - a[1]) + 2 * u * (b[1] - c[1])], ang = Math.atan2(d[1], d[0]);
      g.save(); g.translate(q[0], q[1]); g.rotate(ang); g.lineWidth = .009; g.strokeStyle = i % 2 ? '#8b919c' : '#c9ced6';
      g.beginPath(); g.ellipse(0, 0, .024, i % 2 ? .006 : .013, 0, 0, TAU); g.stroke(); g.restore();
    }
  }
  function prisonCuffs(g, P, look, time) {
    const a = lerp2(P.E, P.W, .9), b = lerp2(P.E2, P.W2, .9), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    cuff(g, a[0], a[1], .042, Math.atan2(P.W[1] - P.E[1], P.W[0] - P.E[0]) + Math.PI / 2);
    cuff(g, b[0], b[1], .04, Math.atan2(P.W2[1] - P.E2[1], P.W2[0] - P.E2[0]) + Math.PI / 2);
    if (d < .95) chain(g, a, b, Math.max(.02, (.95 - d) * .35), Math.max(4, Math.round(d / .045)), time);
    else {
      for (const [p, s] of [[a, 1], [b, -1]]) { const sw = Math.sin(time * 6 + s) * .03; chain(g, p, [p[0] + sw, p[1] - .16], .01, 4, time); }
    }
  }
  function prisonLegs(g, P, look, time) {
    const a = lerp2(P.K1, P.F1, .82), b = lerp2(P.K2, P.F2, .82);
    cuff(g, a[0], a[1], .05, 0); cuff(g, b[0], b[1], .05, 0);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]); chain(g, a, b, Math.max(.03, (1.1 - d) * .18), Math.max(5, Math.round(d / .05)), time);
    const bx = Math.min(P.F1[0], P.F2[0]) - .3, by = Math.min(P.F1[1], P.F2[1]) + .07;
    chain(g, lerp2(P.K2, P.F2, .82), [bx + .06, by + .02], .03, 6, time);
    const f = g.createRadialGradient(bx - .03, by + .03, .01, bx, by, .09); f.addColorStop(0, '#9aa1ad'); f.addColorStop(.6, '#3b4049'); f.addColorStop(1, '#1d2026');
    g.fillStyle = f; g.beginPath(); g.arc(bx, by, .085, 0, TAU); g.fill(); g.lineWidth = .012; g.strokeStyle = '#14161b'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(bx - .03, by + .035, .016, 0, TAU); g.fill();
    g.save(); g.translate(bx, by); g.scale(1, -1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d9dde4';
    if (Y.platform?.wx) Y.fillLocalText(g, '债', 0, .005, .05, 900);
    else { g.font = '900 .05px sans-serif'; g.fillText('债', 0, .005); }
    g.restore();
  }

  const A = Y.MarketArt = {
    themes: THEMES, prisonCuffs, prisonLegs,
    chargeText(p) {
      const need=Y.marketRocketCapacity(p.market);
      return !need?'':p.buff?.rocketReady>0?'点火就绪':'蓄压 '+(p.cnt?.rocketCharge||0)+'/'+need;
    },
    // One measured caption for both courts. The power meter owns the space
    // immediately below it, including when the court is mirrored or zoomed.
    serveCaption(g,p,label,x,y,fs,left,right) {
      const gear=Y.marketStyle(p.market),charge=A.chargeText(p);
      const info=[p.market.coins+' 金',gear.name,charge,p.market.bet?'押 ×'+p.market.bet.odds:''].filter(Boolean).join(' · ');
      g.save();g.font=Y.canvasFont(fs, 700);
      const title=g.measureText(label).width;
      g.font=Y.canvasFont(Math.round(fs*.87), 600);
      const width=Math.min(right-left,g.measureText(info).width+title+27),h=fs+8;
      const start=Y.clamp(x-width/2,left,right-width);
      g.fillStyle='#142137f0';Y.rr(g,start,y-h/2,width,h,h/2);g.fill();
      g.strokeStyle=gear.color;g.lineWidth=1;g.stroke();
      g.textBaseline='middle';g.textAlign='left';g.font=Y.canvasFont(fs, 700);
      g.fillStyle='#fff8df';g.fillText(label,start+8,y);
      const rule=start+title+13;g.fillStyle='#ab976d';g.fillRect(rule,y-fs*.34,1,fs*.68);
      g.font=Y.canvasFont(Math.round(fs*.87), 600);g.fillStyle=gear.color;
      g.fillText(info,rule+6,y,Math.max(1,width-title-27));g.restore();
    },
    // The feather and cork are drawn over the exhaust. Cold light at the
    // nozzle and two fading rails distinguish a fired charge from a normal hit.
    shuttleWake(g,s,x,y,angle,k,time) {
      if(!s.live||s.held||s.ctl||s.netHit||(!s.rocket&&!s.gold))return;
      const dive=s.rocket==='dive', gold=!!s.gold;
      const len=Y.clamp(k*(dive?.64:s.rocket==='overdrive'?1.35:1.04),17,68);
      const w=Y.clamp(k*.095,2,6),pulse=.92+.08*Math.sin(time*24);
      g.save();g.translate(x,y);g.rotate(angle);
      const plume=g.createLinearGradient(-len,0,-w,0);
      plume.addColorStop(0,'rgba(255,120,40,0)');plume.addColorStop(.46,dive?'#ea566ba8':gold?'#e9b63da8':'#ff823bb0');
      plume.addColorStop(1,gold?'#fff0a4':'#fff4d5');g.fillStyle=plume;
      g.beginPath();g.moveTo(-w,0);g.quadraticCurveTo(-len*.26,-w*2*pulse,-len,0);
      g.quadraticCurveTo(-len*.30,w*1.55*pulse,-w,0);g.fill();
      if(s.rocket)for(const side of [-1,1]){
        g.strokeStyle=dive?'#ffd3bc':'#9cecff';g.lineWidth=Math.max(1,w*.26);
        g.beginPath();g.moveTo(-w*1.4,side*w*.70);g.quadraticCurveTo(-len*.27,side*w*1.4,-len*.6,side*w*.48);g.stroke();
      }
      if(gold)for(let i=0;i<3;i++){
        const u=(time*2+i/3)%1,cx=-len*(.22+.72*u),cy=Math.sin(i*2+u*4)*w*1.8,r=w*(1-u*.55);
        plate(g,[[cx-r,cy],[cx,cy-r],[cx+r,cy],[cx,cy+r]],'#ffdf77','#926326',.7);
      }
      g.restore();
    },
    envelope(g,size) {
      const w=size,h=size*1.34;
      const paper=g.createLinearGradient(-w/2,-h/2,w/2,h/2);
      paper.addColorStop(0,'#ff8070');paper.addColorStop(.46,'#d93346');paper.addColorStop(1,'#8d1c3b');
      g.fillStyle=paper;Y.rr(g,-w/2,-h/2,w,h,w*.13);g.fill();
      g.strokeStyle='#ffc97a';g.lineWidth=Math.max(.8,w*.045);g.stroke();
      plate(g,[[-w*.46,-h*.40],[0,-h*.06],[w*.46,-h*.40],[w*.46,-h*.48],[-w*.46,-h*.48]],'#a22537');
      line(g,[[-w*.46,-h*.40],[0,-h*.06],[w*.46,-h*.40]],'#ffce86',Math.max(.8,w*.05));
      disk(g,0,-h*.08,w*.20,'#ffdb82');disk(g,0,-h*.08,w*.10,'#b77c3d');
      line(g,[[-w*.24,h*.30],[0,h*.36],[w*.24,h*.30]],'#f7ac6d',Math.max(.65,w*.03));
    },
    betChips(g,x,y,k,e) {
      const u=Y.clamp(e.age,0,1);
      g.save();g.globalAlpha*=Math.min(1,(1-u)*5);
      for(let i=0;i<3;i++){
        const t=Y.clamp(u*1.8-i*.13,0,1),arc=Math.sin(t*Math.PI);
        const cx=x+(i-1)*k*.30*arc,cy=y-k*(.48*arc+.055*i);
        g.save();g.translate(cx,cy);g.scale(1,.43+.40*arc);
        disk(g,0,2,k*.14,'#63273d');disk(g,0,0,k*.14,i===1?'#274356':'#ba3a50');
        g.lineWidth=Math.max(1,k*.028);g.strokeStyle='#ffdb95';g.setLineDash([k*.045,k*.04]);
        g.beginPath();g.arc(0,0,k*.115,0,TAU);g.stroke();g.restore();
      }
      g.restore();
    },
    /** 1600+ 火箭喷射器：紧凑贴背的双筒运动喷射背包（无浮夸机甲大翼） */
    back(g, P, look, p, o) {
      const tier = look.marketTier;
      if (!(tier >= 6)) return;
      const t = THEMES[6], time = o.time || 0;
      const thrust = !p.onGround || (p.buff && p.buff.jetHover > 0);
      g.save(); g.translate(P.H[0] - .15, P.H[1] + .31); g.rotate(-P.lean * .85);
      // 紧凑背板与双燃料筒
      plate(g, [[-.02, -.14], [-.14, -.12], [-.15, .17], [-.02, .19]], t.dark, '#262933', .012);
      for (const ox of [-.12, -.20]) {
        plate(g, [[ox - .048, -.13], [ox - .052, .13], [ox, .21], [ox + .052, .13], [ox + .048, -.13]], t.plate, t.dark, .013);
        plate(g, [[ox - .046, .03], [ox + .046, .03], [ox + .046, -.03], [ox - .046, -.03]], t.light);
        plate(g, [[ox - .038, -.13], [ox - .05, -.19], [ox + .05, -.19], [ox + .038, -.13]], t.metal, t.dark, .011);
        if (thrust) shortFlame(g, ox, -.195, .036, (p.buff?.jetHover > 0 ? .28 : .18), time + ox * 10);
      }
      g.restore();
    },
    /** 900+ 动力战衣：贴身剪裁的高性能碳纤运动战衣（保留人物体态，不套厚重机甲） */
    torso(g, P, look) {
      const tier = look.marketTier;
      if (!(tier >= 4)) return;
      const t = THEMES[4];
      g.save(); g.translate(...P.H); g.rotate(-P.lean);
      // 修身碳纤球衣剪裁
      plate(g, [[-.15, -.02], [-.175, .28], [-.155, .49], [.145, .50], [.175, .28], [.145, -.02]], '#1d3240', '#101d26', .014);
      // 运动护肩与胸前V字供能线
      plate(g, [[-.16, .35], [-.08, .48], [.08, .48], [.16, .35], [.06, .27], [-.06, .27]], '#294859', '#13242e', .011);
      line(g, [[-.13, .36], [0, .24], [.13, .36]], t.light, .022);
      line(g, [[-.11, .12], [.11, .12]], t.light, .012);
      // 胸口紧凑状态灯（小巧克制）
      disk(g, 0, .35, .032, t.dark);
      disk(g, 0, .35, .018, t.light);
      g.restore();
    },
    /** 900+ 动力战衣护臂/护腿压条（仅细窄运动护具条，不画重甲） */
    limb(g, from, to, look, kind) {
      const tier = look.marketTier;
      if (!(tier >= 4)) return;
      if (kind !== 'arm' && kind !== 'shoulder') return;
      const t = THEMES[4], dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy);
      if (L < .05) return;
      g.save(); g.translate(...from); g.rotate(Math.atan2(dy, dx));
      if (kind === 'shoulder') {
        plate(g, [[-.02, -.058], [.11, -.05], [.12, .05], [-.02, .058]], '#213a47', '#101d26', .011);
        line(g, [[.01, -.035], [.09, -.032]], t.light, .013);
      } else {
        plate(g, [[L * .52, -.044], [L * .84, -.038], [L * .84, .038], [L * .52, .044]], '#1d3240', '#101d26', .01);
        line(g, [[L * .64, -.038], [L * .64, .038]], t.light, .013);
      }
      g.restore();
    },
    /** 600+ 喷射跑鞋：银蓝流线型专业羽球跑鞋 + 鞋跟微型喷气口 */
    shoe(g, look, time = 0, air = false) {
      const tier = look.marketTier;
      if (!(tier >= 3)) return;
      const t = THEMES[3];
      // 运动鞋主体轮廓（与 char.js 普通球鞋尺寸一致）
      plate(g, [[-.10, -.035], [.17, -.035], [.20, -.01], [.17, .028], [.08, .068], [-.07, .078], [-.115, .028]], t.plate, t.dark, .014);
      // 减震中底与青蓝速度条
      plate(g, [[-.10, -.035], [.18, -.035], [.18, -.012], [-.10, -.012]], t.metal, t.dark, .009);
      line(g, [[-.06, .016], [.05, .034], [.14, .008]], t.light, .018);
      // 鞋跟紧凑微型喷气口
      plate(g, [[-.11, .032], [-.16, .022], [-.155, -.026], [-.10, -.026]], t.metal, t.dark, .01);
      disk(g, -.145, -.002, .014, t.light);
      if (air) {
        g.save(); g.translate(-.165, -.004); g.rotate(-Math.PI / 2);
        plate(g, [[-.022, 0], [0, -.095 - Math.sin(time * 24) * .015], [.022, 0]], t.hot);
        g.restore();
      }
    },
    /** 1200+ 火箭球拍：真实球拍比例的暗金碳纤拍 + 拍喉双微型喷嘴 */
    racket(g, P, look, o, charged) {
      const tier = look.marketTier;
      if (!(tier >= 5)) return false;
      const t = THEMES[5], time = o.time || 0, center = Y.racketHead(P);
      g.save(); g.translate(...P.W); g.rotate(P.Rk);
      line(g, [[0, 0], [.14, 0]], t.dark, .048);
      line(g, [[.13, 0], [.36 * (P.rs || 1), 0]], t.metal, .026);
      line(g, [[.15, .009], [.35 * (P.rs || 1), .009]], t.light, .01);
      g.restore();
      g.save(); g.translate(...center); g.rotate(P.Rk); g.scale(1, P.face || 1);
      A.weaponFace(g, look, time, charged ? 1.25 : 1);
      g.restore();
      return true;
    },
    weaponFace(g, look, time = 0, pulse = 1) {
      const tier = look.marketTier;
      if (!(tier >= 5)) return;
      const t = THEMES[5];
      // 真实羽毛球拍椭圆形拍框 + 拍线
      g.strokeStyle = 'rgba(255,238,200,.42)'; g.lineWidth = .006;
      for (let i = -2; i <= 2; i++) {
        const x = i * .065;
        g.beginPath(); g.moveTo(x, -.12); g.lineTo(x, .12); g.stroke();
      }
      for (let j = -1; j <= 1; j++) {
        const y = j * .055;
        g.beginPath(); g.moveTo(-.18, y); g.lineTo(.18, y); g.stroke();
      }
      g.beginPath(); g.ellipse(0, 0, .22, .145, 0, 0, TAU);
      g.strokeStyle = t.dark; g.lineWidth = .034; g.stroke();
      g.strokeStyle = t.light; g.lineWidth = .018; g.stroke();
      g.beginPath(); g.ellipse(0, 0, .205, .13, 0, -.5, .5);
      g.strokeStyle = t.hot; g.lineWidth = .012; g.stroke();
      // 拍框底部一对紧凑矢量喷嘴
      for (const sgn of [-1, 1]) {
        plate(g, [[-.15, sgn * .08], [-.25, sgn * .135], [-.25, sgn * .065], [-.15, sgn * .04]], t.metal, t.dark, .01);
        if (pulse > 1.1) {
          g.save(); g.translate(-.255, sgn * .098); g.rotate(-Math.PI / 2);
          shortFlame(g, 0, 0, .024, .12, time + sgn);
          g.restore();
        }
      }
    },
    /** 保留角色原本脸部与神情，不戴遮脸科幻头盔 */
    visor() {},
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
