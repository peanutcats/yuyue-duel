'use strict';
// 羽冠试炼 · 增益触发的美术特效与音效。
// 每个「效果家族」有专属色、徽记、短音和一套粒子配方：
// 回气 / 充能 / 削质 / 抽体 / 迟滞 / 急坠 / 暴击 / 共鸣 / 金卡 / 技强 / 对手 / 护体。
// 徽章浮层挂在 Renderer.drawTexts 之后绘制，2D（sx/sy）与 3D（project）共用一套代码。
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = () => Math.random();
const FAMILIES = {
  heal:    { id: 'heal',    hex: '#9ee4b8', rgb: '158,228,184', sound: 'cue-heal',    vol: .62 },
  charge:  { id: 'charge',  hex: '#86dcff', rgb: '134,220,255', sound: 'cue-charge',  vol: .58 },
  weaken:  { id: 'weaken',  hex: '#c8b5f8', rgb: '200,181,248', sound: 'cue-weaken',  vol: .62 },
  drain:   { id: 'drain',   hex: '#ff968b', rgb: '255,150,139', sound: 'cue-drain',   vol: .66 },
  slow:    { id: 'slow',    hex: '#a8e4ff', rgb: '168,228,255', sound: 'cue-slow',    vol: .58 },
  leaf:    { id: 'leaf',    hex: '#8ae8cf', rgb: '138,232,207', sound: 'cue-leaf',    vol: .56 },
  crit:    { id: 'crit',    hex: '#ffbe7d', rgb: '255,190,125', sound: 'cue-crit',    vol: .74 },
  synergy: { id: 'synergy', hex: '#ffcf76', rgb: '255,207,118', sound: 'cue-synergy', vol: .70 },
  gold:    { id: 'gold',    hex: '#ffebb3', rgb: '255,235,179', sound: 'cue-gold',    vol: .64 },
  cast:    { id: 'cast',    hex: '#87dcff', rgb: '135,220,255', sound: 'cue-cast',    vol: .58 },
  rival:   { id: 'rival',   hex: '#ff8e72', rgb: '255,142,114', sound: 'cue-rival',   vol: .62 },
  guard:   { id: 'guard',   hex: '#8ae8cf', rgb: '138,232,207', sound: 'cue-guard',   vol: .64 },
};
const FAMILY_OF = id => FAMILIES[id] || FAMILIES.cast;
/** 24 单位框内的家族徽记，中心在原点 */
function glyph(g, id) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2.4;
  const P = pts => { g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); };
  const C = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  switch (id) {
    case 'heal': P([[-8, 1], [0, -7], [8, 1]]); g.stroke(); P([[-8, 9], [0, 1], [8, 9]]); g.stroke(); break;
    case 'charge': P([[3, -11], [-7, 2], [-1, 2], [-3, 11], [7, -2], [1, -2]]); g.closePath(); g.fill(); break;
    case 'weaken': P([[-8, -1], [0, 7], [8, -1]]); g.stroke(); P([[-8, -9], [0, -1], [8, -9]]); g.stroke(); break;
    case 'drain': P([[0, -10], [0, 2]]); g.stroke(); P([[-6, -3], [0, 3], [6, -3]]); g.stroke(); P([[-9, 6], [-6, 10], [6, 10], [9, 6]]); g.stroke(); break;
    case 'slow': P([[-7, -10], [7, -10], [0, 0], [7, 10], [-7, 10], [0, 0]]); g.closePath(); g.stroke(); break;
    case 'leaf': g.beginPath(); g.moveTo(-9, 8); g.quadraticCurveTo(-8, -8, 9, -9); g.quadraticCurveTo(8, 8, -9, 8); g.closePath(); g.stroke(); g.lineWidth = 1.6; P([[-9, 8], [3, -3]]); g.stroke(); break;
    case 'crit': P([[0, -11], [3, -3], [11, 0], [3, 3], [0, 11], [-3, 3], [-11, 0], [-3, -3]]); g.closePath(); g.fill(); break;
    case 'synergy': for (const [a, b] of [[0, -7], [-7, 5], [7, 5]]) { C(a, b, 3.4); g.fill(); } g.lineWidth = 1.6; C(0, 1, 10.5); g.stroke(); break;
    case 'gold': P([[-10, 6], [-10, -6], [-5, 0], [0, -8], [5, 0], [10, -6], [10, 6]]); g.closePath(); g.fill(); break;
    case 'cast': P([[0, -9], [2.2, -2.2], [9, 0], [2.2, 2.2], [0, 9], [-2.2, 2.2], [-9, 0], [-2.2, -2.2]]); g.closePath(); g.fill(); g.lineWidth = 1.5; C(0, 0, 11); g.stroke(); break;
    case 'rival': P([[0, -10], [10, 8], [-10, 8]]); g.closePath(); g.stroke(); P([[0, -3], [0, 2]]); g.stroke(); C(0, 5.6, 1.3); g.fill(); break;
    case 'guard': g.beginPath(); g.moveTo(0, -11); g.lineTo(9, -7); g.quadraticCurveTo(9, 6, 0, 11); g.quadraticCurveTo(-9, 6, -9, -7); g.closePath(); g.stroke(); P([[-4, 0], [-1, 3.5], [5, -3]]); g.stroke(); break;
    default: C(0, 0, 4); g.fill();
  }
}
const still = (type, x, y, z, rgb, size, life, extra) => ({ type, x, y, z, life, t: 0, size, color: rgb, vx: 0, vy: 0, g: 0, ...extra });
function sparks(R, x, y, z, n, rgb, spd, size) {
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = spd * (.4 + rnd() * .9); R.add({ type: 'spark', x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .2 + rnd() * .25, t: 0, color: rgb, size, g: 3, drag: 4 }); }
}
function risers(R, x, y, z, n, rgb, spread, size) {
  for (let i = 0; i < n; i++) R.add({ type: 'gstar', x: x + (rnd() - .5) * spread, y: y + rnd() * .9, z, vx: 0, vy: 1.3 + rnd() * 1.2, life: .7 + rnd() * .3, t: 0, color: rgb, size, on: true, g: 0, drag: 1.2 });
}
function stream(R, from, to, n, rgb) {
  for (let i = 0; i < n; i++) {
    const k = rnd(), life = .34 + rnd() * .2;
    R.add({ type: 'spark', x: from.x + (to.x - from.x) * k, y: from.y + 1 + (to.y - from.y) * k, z: (from.z || 0) + ((to.z || 0) - (from.z || 0)) * k,
      vx: (to.x - from.x) / life, vy: (to.y - from.y) / life, life, t: 0, color: rgb, size: .04, g: 0, drag: 0 });
  }
}
/** 按家族在「我方 / 对方」身上放一套粒子；q 越大越铺张。 */
function burst(R, f, me, foe, q) {
  const rgb = f.rgb, z = me.z || 0, fz = foe.z || 0, n = q >= 3 ? 1.6 : q <= 1 ? .55 : 1;
  const cnt = k => Math.max(2, Math.round(k * n));
  switch (f.id) {
    case 'heal': R.add(still('fring', me.x, .02, z, rgb, .7, .7)); R.add(still('glow', me.x, me.y + 1, z, rgb, .6, .5)); risers(R, me.x, me.y + .2, z, cnt(8), rgb, 1, .09); break;
    case 'charge':
      R.add(still('glow', me.x, me.y + 1.15, z, rgb, .65, .45)); R.add(still('ring', me.x, me.y + 1.15, z, rgb, .2, .45));
      for (let i = 0; i < cnt(8); i++) R.add({ type: 'cross', x: me.x + (rnd() - .5) * 1.2, y: me.y + .3 + rnd() * 1.5, z, vx: 0, vy: 1 + rnd(), life: .45 + rnd() * .25, t: 0, color: rgb, size: .1, g: 0, drag: 1 });
      break;
    case 'weaken':
      R.add(still('star', foe.x, foe.y + 1.1, fz, rgb, .36, .38, { rot: rnd() * TAU })); R.add(still('ring', foe.x, foe.y + 1.1, fz, rgb, .16, .42));
      for (let i = 0; i < cnt(3); i++) R.add({ type: 'arc', x: foe.x, y: foe.y + .55 + i * .38, z: fz, ang: Math.PI * (.5 + (rnd() - .5) * .8), size: .5, life: .45, t: 0, color: rgb, twin: i === 1, vx: 0, vy: 0, g: 0 });
      break;
    case 'drain': R.add(still('fring', foe.x, .02, fz, rgb, .6, .6)); stream(R, foe, me, cnt(12), rgb); R.add(still('glow', me.x, me.y + 1, z, rgb, .6, .45)); break;
    case 'slow':
      R.add(still('hexf', foe.x, .02, fz, rgb, .62, .85)); R.add(still('fring', foe.x, .02, fz, rgb, .44, .65));
      for (let i = 0; i < cnt(4); i++) R.add(still('puff', foe.x + (rnd() - .5) * .7, foe.y + .4 + rnd() * 1.1, fz, rgb, .2, .7));
      break;
    case 'leaf':
      R.add(still('wave', me.x, me.y + .9, z, rgb, .4, .7, { soft: true }));
      for (let i = 0; i < cnt(9); i++) R.add({ type: 'petal', x: me.x + (rnd() - .5) * 1.3, y: me.y + 1.4 + rnd() * .8, z, vx: (rnd() - .5) * 1.6, vy: -1.2 - rnd() * 1.2, life: .9 + rnd() * .4, t: 0, color: f.hex, size: .1, rot: rnd() * TAU, vr: (rnd() - .5) * 6, g: 1.2, drag: 1.4 });
      break;
    case 'crit': R.add(still('star', foe.x, foe.y + 1.1, fz, rgb, .55, .3, { rot: rnd() * TAU })); R.add(still('glow', foe.x, foe.y + 1.1, fz, rgb, .75, .34)); R.add(still('ring', foe.x, foe.y + 1.1, fz, rgb, .2, .36)); sparks(R, foe.x, foe.y + 1.1, fz, cnt(14), rgb, 4.4, .045); break;
    case 'synergy':
      R.add(still('fring', me.x, .02, z, rgb, .8, .85)); R.add(still('wave', me.x, me.y + 1, z, rgb, .42, .7)); R.add(still('glow', me.x, me.y + 1, z, rgb, .75, .55));
      for (let i = 0; i < cnt(10); i++) { const a = i / 10 * TAU; R.add({ type: 'gstar', x: me.x + Math.cos(a) * .6, y: me.y + 1 + Math.sin(a) * .6, z, vx: Math.cos(a) * .8, vy: Math.sin(a) * .8 + .6, life: .9, t: 0, color: rgb, size: .1, on: true, g: 0, drag: 1.6 }); }
      break;
    case 'gold':
      R.add(still('glow', me.x, me.y + 1.1, z, rgb, .75, .55)); R.add(still('ring', me.x, me.y + 1.1, z, rgb, .2, .5)); risers(R, me.x, me.y + .3, z, cnt(6), rgb, 1.1, .1);
      for (let i = 0; i < cnt(12); i++) R.add({ type: 'confetti', x: me.x + (rnd() - .5) * 1.3, y: me.y + 1.6 + rnd() * .5, z, vx: (rnd() - .5) * 2.2, vy: 1.4 + rnd() * 1.6, life: 1 + rnd() * .4, t: 0, color: ['#ffcf76', '#fff8ec', '#ffebb3', '#86dcff'][i % 4], size: .07, rot: rnd() * TAU, vr: (rnd() - .5) * 8, g: 3.4, drag: .8 });
      break;
    case 'cast':
      R.add(still('glow', me.x, me.y + 1.1, z, rgb, .62, .45)); R.add(still('ring', me.x, me.y + 1.1, z, rgb, .19, .45));
      for (let i = 0; i < cnt(3); i++) R.add({ type: 'zig', x: me.x, y: me.y + .5 + i * .42, z, ang: i % 2 ? .2 : Math.PI - .2, size: .62, life: .45, t: 0, color: rgb, vx: 0, vy: 0, g: 0 });
      break;
    case 'rival': R.add(still('fring', me.x, .02, z, rgb, .7, .7)); R.add(still('wave', me.x, me.y + 1, z, rgb, .36, .6)); R.add(still('star', me.x, me.y + 1.1, z, rgb, .34, .34, { rot: rnd() * TAU })); sparks(R, me.x, me.y + 1.1, z, cnt(10), rgb, 3.4, .04); break;
    case 'guard': R.add(still('hexf', me.x, .02, z, rgb, .66, .85)); R.add(still('fring', me.x, .02, z, rgb, .48, .65)); R.add(still('glow', me.x, me.y + 1, z, rgb, .66, .5)); break;
  }
}
function drawBadges(R, ctx, dt, project, Y) {
  const list = R.cupBadges;
  if (!list || !list.length) return;
  const H = R.H || 390, W = R.W || 844, u = clamp(H / 390, .82, 1.5);
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    b.t += dt;
    if (b.t >= b.life) { list.splice(i, 1); continue; }
    const a = b.who, k = b.t / b.life, f = b.f, quiet = b.q === 1;
    const wy = a.y + b.base + b.slot * .46 + k * .3;
    const pt = project ? project(a.x, wy, a.z || 0) : null;
    const X = pt ? pt.x : R.sx(a.x), Yp = pt ? pt.y : R.sy(wy);
    const size = (quiet ? 9.5 : 11) * u, padX = 7 * u, gr = (quiet ? 6 : 7.4) * u, h = (quiet ? 16 : 19) * u;
    ctx.save();
    ctx.globalAlpha = clamp(k < .12 ? k / .12 : k > .68 ? (1 - k) / .32 : 1, 0, 1);
    ctx.font = Y.canvasFont(size, 800);
    const padding=padX*2+gr*2+5*u;
    const w = Math.min(b.edge?W*.29:W-8,padding+ctx.measureText(b.label).width);
    const board=b.edge?R.scoreboardLayout?.():null;
    const bx=b.edge?W*(a.idx?.77:.23)-w/2:clamp(X-w/2,4,W-w-4);
    const by=b.edge?Math.max(.14*H,board&&!board.side?board.y+board.h:0)+9*u-k*6*u:Math.max(H*.13,Yp-h/2);
    // Keep the ball (including convincing decoys) readable even on a high
    // arc. The effect lane is painted only and owns no pointer targets.
    if(b.edge)for(const ball of R.nativeMotion?.shuttles||[]){
      if(ball.x>bx-18*u&&ball.x<bx+w+18*u&&Math.abs(ball.y-by-h/2)<26*u){ctx.globalAlpha*=.1;break;}
    }
    ctx.translate(bx + w / 2, by + h / 2);
    const pop = k < .14 ? .74 + .32 * Math.sin((k / .14) * Math.PI * .65) : 1;
    ctx.scale(pop, pop);
    ctx.translate(-w / 2, -h / 2);
    // High-tier proc outer aura
    if (b.q >= 3) {
      ctx.fillStyle = `rgba(${f.rgb},.16)`;
      Y.rr(ctx, -3 * u, -2 * u, w + 6 * u, h + 4 * u, (h + 4 * u) / 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(2,6,14,.48)'; Y.rr(ctx, 0, 2.2 * u, w, h, h / 2); ctx.fill();
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(18,34,54,.95)');
    bg.addColorStop(1, 'rgba(7,15,26,.96)');
    ctx.fillStyle = bg; Y.rr(ctx, 0, 0, w, h, h / 2); ctx.fill();
    // Subtle top specular highlight inside badge
    ctx.save();
    Y.rr(ctx, 0, 0, w, h, h / 2); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.09)';
    ctx.fillRect(0, 0, w, h * .44);
    ctx.restore();
    ctx.strokeStyle = `rgba(${f.rgb},${quiet ? .58 : .92})`; ctx.lineWidth = (quiet ? 1 : 1.35) * u;
    Y.rr(ctx, 0, 0, w, h, h / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(padX + gr, h / 2, gr, 0, TAU);
    ctx.fillStyle = `rgba(${f.rgb},.26)`; ctx.fill();
    ctx.strokeStyle = `rgba(${f.rgb},.80)`; ctx.lineWidth = u; ctx.stroke();
    ctx.save(); ctx.translate(padX + gr, h / 2); const s = gr * 1.12 / 12; ctx.scale(s, s);
    ctx.fillStyle = f.hex; ctx.strokeStyle = f.hex; glyph(ctx, f.id); ctx.restore();
    ctx.fillStyle = b.q >= 3 ? '#fff9e6' : f.hex; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, padX + gr * 2 + 5 * u, h / 2 + .5 * u,w-padding);
    ctx.restore();
  }
}
module.exports = function install(app, Y) {
  Y.drawDealerMask=require('./cup-night-art').mask;
  Y.drawDealerAvatar=(...args)=>require('./cup-night-art').avatar(app.ui,...args);
  const overlay=require('./cup-overlay');
  app.drawCupBoard=(ctx,project)=>overlay(Y,app.R,ctx,app.match,project,app.settings.hint);
  const RP = Y.Renderer && Y.Renderer.prototype;
  if (RP && !RP.__cupFxPatched) {
    RP.__cupFxPatched = true;
    const base = RP.drawTexts;
    RP.drawTexts = function (ctx, dt, project) { base.call(this, ctx, dt, project); this.drawCupBoard?.(ctx,project); drawBadges(this, ctx, dt, project, Y); };
  }
  app.cupFx = {
    families: FAMILIES,
    sounds: Object.values(FAMILIES).map(f => f.sound),
    /** 处理一条 cupProc 事件：放粒子、挂徽章、播家族音 */
    spawn(e, m) {
      const R = app.R;
      if (!R || !m) return;
      const me = m.players[e.p], foe = m.players[1 - e.p];
      if (!me || !foe) return;
      const list = Array.isArray(e.cues) && e.cues.length ? e.cues : (e.label ? [{ n: e.label, f: 'cast', q: 2 }] : []);
      if (!list.length) return;
      const badges = R.cupBadges || (R.cupBadges = []);
      // 同一拍里同家族同轻重的触发合并成一条，徽章最多叠 4 层
      const merged = [];
      for (const c of list) {
        const f = FAMILY_OF(c.f), hit = merged.find(v => v.f === f && v.q === c.q);
        if (hit) { hit.count++; if (c.n && !hit.names.includes(c.n)) hit.names.push(c.n); }
        else merged.push({ f, q: c.q || 2, count: 1, names: c.n ? [c.n] : [] });
      }
      if(m.cupRules?.powers?.relics){
        const recent=badges.find(b=>b.who===me&&b.edge);
        const effect=merged.reduce((a,b)=>a.q>b.q?a:b);
        const text=effect.names.join(' · ')||e.label;
        if(!text)return;
        if(recent&&recent.t<.18){
          if(recent.label===text)return;
          recent.count++;
          if(effect.q>recent.q){recent.name=text;recent.q=effect.q;recent.f=effect.f;}
          recent.label=recent.name+' +'+recent.count;
          return;
        }
        if(recent)badges.splice(badges.indexOf(recent),1);
        badges.push({who:me,f:effect.f,q:effect.q,label:text,name:text,count:0,slot:0,base:0,t:0,life:1.18,edge:true});
        if(!R.reducedEffects){
          R.add(still('fring',me.x,.03,me.z||0,effect.f.rgb,.48,.38));
          sparks(R,me.x,me.y+.28,me.z||0,effect.q>=3?5:3,effect.f.rgb,1.2,.028);
        }
        if(app.settings?.sound!==false)Y.Audio.play(effect.f.sound,effect.f.vol*.65,{key:'cup-'+effect.f.id,cooldown:.15});
        return;
      }
      const used = new Set();
      for (const v of merged) {
        burst(R, v.f, me, foe, v.q);
        if (!v.names.length) continue;
        const label = v.names.length > 2 ? v.names.slice(0, 2).join(' · ') + ' +' + (v.names.length - 2) : v.names.length === 1 && v.count > 1 ? v.names[0] + ' ×' + v.count : v.names.join(' · ');
        const taken = badges.filter(b => b.who === me && b.t < .6).map(b => b.slot);
        let slot = 0;
        while (used.has(slot) || taken.includes(slot)) slot++;
        if (slot >= 4) continue;
        used.add(slot);
        badges.push({ who: me, f: v.f, q: v.q, label, slot, base: 2.5, t: 0, life: v.q === 1 ? .85 : 1.25 });
      }
      while (badges.length > 10) badges.shift();
      if (app.settings?.sound === false) return;
      // 一条事件最多两个音：先播最重的那个，避免和击球声打架
      for (const v of merged.slice().sort((a, b) => b.q - a.q).slice(0, 2)) {
        Y.Audio.play(v.f.sound, v.f.vol * (v.q >= 3 ? 1 : v.q === 1 ? .62 : .86), { key: 'cup-' + v.f.id, cooldown: .11, pitch: v.q === 1 ? 1.12 : 1 });
      }
    },
    clear() { if (app.R) app.R.cupBadges = []; },
  };
};
module.exports.FAMILIES = FAMILIES;
