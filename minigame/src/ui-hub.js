'use strict';
/*
 * 羽跃对决 · 主要入口页面（主页 / 自由对战 / 好友对决 / 角色装备 / 器械库）
 * 作为 UI 的原型扩展安装，复用 ui.js 的按钮、卡片、文字与滚动区工具。
 * 版式统一：深色玻璃底 + 每个入口一套主题色；插画全部 Canvas 绘制，随时间轻微律动。
 */
const TAU = Math.PI * 2;
const GEAR_CATS = ['racket', 'string', 'tension', 'shoe'];
const LEVEL_TONE = { easy: '#a4c99b', normal: '#ffd078', hard: '#e18f82', nightmare: '#b9adc8' };
const LEVEL_NAME = { easy: '轻松热身', normal: '认真切磋', hard: '高手过招', nightmare: '噩梦' };

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  // ---------------- 通用视觉 ----------------
  P.res = function () { return this.scale * (this.app.R.dpr || 1); };
  /** 圆形头像 */
  P.roundPortrait = function (id, cx, cy, r, ring, ringW = 2) {
    const g = this.g; id = id === 'me' ? 'lingfeng' : id;
    let cv = this.portraits.get(id);
    if (!cv) { cv = this.YY.portrait(this.YY.lookOf(id), 160); this.portraits.set(id, cv); }
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
    g.fillStyle = this.grad(0, cy - r, 0, cy + r, [[0, '#3f6480'], [1, '#203d57']]); g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.drawImage(cv, cx - r, cy - r, r * 2, r * 2); g.restore();
    if (ring) this.circle(cx, cy, r, null, ring, ringW);
  };
  /** 高级入口卡：主题色渐变玻璃 + 左侧色条 + 图标徽章 + 右侧箭头 */
  P.glassTile = function (id,x,y,w,h,o) {
    const g=this.g,color=o.color||C.gold,size=Math.min(o.iconSize||30,h-22),cy=y+h/2,pressed=this.isPressed(id),dy=pressed?1:0;
    // 统一深色底，主题色只做“路标”：左侧色条 + 角落光晕 + 描边，避免混色发浊。
    this.inkSurface(x,y+dy,w,h,{pressed,stroke:this.alpha(color,.34)});
    this.rect(x+1,y+dy+1,3,h-2,this.grad(0,y,0,y+h,[[0,color],[1,this.alpha(color,.25)]]),2);
    g.save();this.YY.rr(g,x,y+dy,w,h,10);g.clip();
    const glow=g.createRadialGradient(x+w*.08,y+dy+h*.5,0,x+w*.08,y+dy+h*.5,w*.85);
    glow.addColorStop(0,this.alpha(color,.16));glow.addColorStop(.55,this.alpha(color,.045));glow.addColorStop(1,this.alpha(color,0));
    g.fillStyle=glow;g.fillRect(x,y+dy,w,h);
    g.restore();
    this.circle(x+17+size/2,cy+dy,size/2+3,this.mixHex(C.bg,color,.24),this.alpha(color,.5),1);
    this.icon(o.icon,x+17+size/2,cy+dy,size*.7,color);
    const tx=x+size+30,tw=w-(tx-x)-34;
    this.text(o.title,tx,cy+dy-(o.sub?9:0),o.titleSize||17,C.text,800,'left',tw);
    if(o.sub)this.text(o.sub,tx,cy+dy+13,10.5,C.dim,500,'left',tw);
    this.icon('next',x+w-16,cy+dy,11,this.alpha(color,.85));
    this.buttons.push({id,label:o.title,x,y,w,h,onClick:o.onClick,disabled:!!o.disabled});
  };
  /** 两个 #hex（或 rgb()）按比例混色；卡片主题色由公共组件统一推导。 */
  P.mixHex = function(a,b,t){
    const p=c=>{const s=String(c),m=s.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)/);if(m)return [+m[1],+m[2],+m[3]];const n=parseInt(s.slice(1),16);return [(n>>16)&255,(n>>8)&255,n&255];};
    const [r1,g1,b1]=p(a),[r2,g2,b2]=p(b);
    return `rgb(${Math.round(r1+(r2-r1)*t)},${Math.round(g1+(g2-g1)*t)},${Math.round(b1+(b2-b1)*t)})`;
  };
  /** 胶囊行动按钮（卡片内的“进入”提示） */
  P.ctaPill = function (label, x, y, color, align = 'right', dark = false) {
    const w = this.measure(label, 12, 800) + 34, h = 26, left = align === 'right' ? x - w : x;
    this.rect(left, y - h / 2, w, h, dark ? 'rgba(22,42,67,.88)' : this.alpha(color, .2), h / 2, dark ? null : this.alpha(color, .6));
    this.text(label, left + 13, y + .5, 12, dark ? color : color, 800);
    this.icon('next', left + w - 13, y, 10, color);
    return w;
  };
  /** 一件器械的缩略图（带底框），locked 时压暗并加锁 */
  P.gearThumb = function (item, x, y, w, h, opt = {}) {
    const GA = this.GA, g = this.g;
    if (!opt.bare) this.rect(x, y, w, h, this.grad(0, y, 0, y + h, [[0, 'rgba(51,81,108,.7)'], [1, 'rgba(26,48,76,.8)']]), opt.radius || 10, opt.stroke || 'rgba(255,255,255,.1)');
    g.save(); g.globalAlpha *= opt.locked ? .3 : 1;
    if (item === 'tension' || item?.cat === 'tension') GA.dial(g, x + w / 2, y + h / 2 + 2, Math.min(w, h) * .44, opt.value || 24, { mini: true, res: this.res() });
    else { const pad = opt.pad != null ? opt.pad : 4, cv = GA.art(item, w - pad * 2, h - pad * 2, this.res()); GA.blit(g, cv, x + pad, y + pad, w - pad * 2, h - pad * 2); }
    g.restore();
    if (opt.locked) this.icon('lock', x + w / 2, y + h / 2, Math.min(16, h * .4), C.sub);
  };
  // ---------------- 主页 ----------------
  P.exitButton = function(x,y,w=120,h=36) {
    if (this.P.web) return;
    this.button('exit-game',this.app.exitPending?'正在退出…':'退出小游戏',x,y,w,h,()=>this.app.exitMiniGame(),{icon:'exit',size:12.5,color:C.sub,radius:11,disabled:!!this.app.exitPending});
  };
  // ---------------- 自由对战大厅（非对称赛场枢纽：左旗舰对战台 + 右双层动感阶梯刃） ----------------
  P.battle = function () {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, q = a.quick, me = a.myChar();
    this.header('自由对战', '', () => a.backFromGuideModule());
    this.button('battle-challenges', '挑战成就', this.capL - 126, 10, 118, 38, () => a.openAIChallenges('battle'), { icon: 'trophy', color: C.purple, size: 13.5, radius: 7 });
    this.courtModeSelector();

    const top = Math.max(59, this.capB + 4), barH = 46, by = H - barH - 12, gap = 10;
    const avail = by - 12 - top;
    const stageH = Math.min(avail, 370), stageY = Math.round(top + (avail - stageH) * .5);
    const innerW = W - PAD * 2;
    const leftW = Math.round((innerW - gap) * .49), rightW = innerW - gap - leftW;
    const rx = PAD + leftW + gap;
    const coreDone = a.academyCore.filter(l => YY.Journey.data.lessons[l.id]).length;

    // 左侧旗舰赛场：快速对战（双人实景对峙台，非普通列表卡）
    this.battleVersusStage(PAD, stageY, leftW, stageH, {
      level: LEVEL_NAME[q.level] || '认真切磋',
      levelCol: LEVEL_TONE[q.level] || C.gold,
      oppName: q.opp === 'random' ? '随机对手' : YY.charName(q.opp),
    });

    const storyH = Math.round((stageH - 2*gap) * .37);
    const classH = Math.floor((stageH - 2*gap - storyH) / 2);
    const classY = stageY + storyH + gap, practiceY = classY + classH + gap;
    const chapter = a.storyMapChapter();
    this.battleSideBlade('story', rx, stageY, rightW, storyH, {
      title:'故事模式', sub:'十六根羽毛 · '+chapter.title.split(' · ')[0],
      color:'#dbcfaa', scene:chapter.scene, onClick:()=>a.show('story'),
    });
    this.battleSideBlade('drills', rx, classY, rightW, classH, {
      title: '羽球课堂', color: C.green, art: this.artDrills, delay: .03,
      stepsDone: coreDone, stepsTotal: a.academyCore.length,
      onClick: () => { a.academyTab = 'core'; a.academyPick = null; a.openAcademy('battle'); },
    });
    this.battleSideBlade('practice', rx, practiceY, rightW, stageY + stageH - practiceY, {
      title: '训练场', color: C.cyan, art: this.artFeeder, delay: .06,
      onClick: () => a.show('practice'),
    });

    this.button('battle-quick','快速开打',PAD,by,leftW,barH,()=>a.startQuick(),{primary:true,icon:'play',size:16});
    const look=YY.lookOf(me),pressed=this.isPressed('battle-loadout'),dy=pressed?1:0;
    const charW=Math.min(165,Math.round(rightW*.50));
    this.kineticBlade(rx, by, rightW, barH, {
      slantL: 0, slantR: 8, accent: look.shirt, accentWidth: 3,
      top: 'rgba(20,38,58,.90)', mid: 'rgba(13,26,42,.92)', bot: 'rgba(9,18,32,.95)',
      rimAlpha: .44, glowAlpha: .14,
    });
    if (pressed) this.rect(rx + 3, by + 2, charW - 5, barH - 4, 'rgba(255,255,255,.07)', 6);
    this.roundPortrait(me, rx + 25, by + dy + barH / 2, 15, look.shirt);
    this.text(look.name, rx + 48, by + dy + 16, 14, C.text, 800, 'left', charW - 54);
    this.text('更换出战角色', rx + 48, by + dy + 32, 10.5, C.dim, 550, 'left', charW - 54);
    this.buttons.push({ id: 'battle-loadout', label:'更换出战角色', x: rx, y: by, w: charW, h: barH, onClick: () => { a.teamBack = 'battle'; a.gearTabTeam = 'gear'; a.show('team'); } });
    this.button('battle-gear','出战搭配',rx+charW,by+5,rightW-charW-11,barH-10,
      ()=>this.openKitPicker({char:me,kit:YY.Profile.kit(me),gear:YY.Profile.gear(me),onDone:k=>YY.Profile.setKit(me,k)}),
      {icon:'racket',size:14});
  };

  /** 自由对战左侧旗舰对峙舞台（快速对战） */
  P.battleVersusStage = function (x, y, w, h, info) {
    const g = this.g, pressed = this.isPressed('ai'), dy = pressed ? 1 : 0;
    const prog = this.enterProgress(0, .20);
    const slideX = (1 - prog) * -10 * this.enterDir;

    g.save();
    g.globalAlpha *= .84 + .16 * prog;
    g.translate(slideX, 0);

    const pts = this.kineticBlade(x, y, w, h, {
      slantL: 0, slantR: 12, accent: C.gold, pressed, accentWidth: 3.8,
      top:'#2c465f',mid:'#1b3047',bot:'#112235',
      rimAlpha: .76, glowAlpha: .22, sheen: true,
    });

    const artH = Math.round(h * .58);
    g.save();
    this.bladePath(x, y + dy, w, h, 0, 12);
    g.clip();
    // 对峙背景舞台光 + 球场透视中线
    const topGlow = g.createLinearGradient(x, y + dy, x + w, y + dy + artH);
    topGlow.addColorStop(0, this.alpha(C.gold, .16));
    topGlow.addColorStop(.5, 'rgba(14,28,44,.04)');
    topGlow.addColorStop(1, this.alpha(C.red, .18));
    g.fillStyle = topGlow;
    g.fillRect(x, y + dy, w, artH);
    this.artVersus(x, y + dy + 8, w - 8, artH - 8, C.red);
    const fade = g.createLinearGradient(0, y + dy + artH - 34, 0, y + dy + artH + 4);
    fade.addColorStop(0, 'rgba(14,28,44,0)');
    fade.addColorStop(1, 'rgba(14,28,44,.94)');
    g.fillStyle = fade;
    g.fillRect(x, y + dy + artH - 34, w, 38);
    g.restore();

    const tx = pts.tl + 16;
    const cy = y + dy + (artH + h) / 2;
    this.text('快速对决', tx, cy - 12, 22, C.text, 900, 'left', w - 62);
    this.icon('next', x + w - 28, cy - 12, 11, C.gold);
    const chipY = cy + 15;
    const w1 = this.chip(info.level, tx, chipY, info.levelCol, { size: 10.5, h: 20 });
    this.chip(info.oppName, tx + w1 + 6, chipY, C.red, { size: 10.5, h: 20 });
    g.restore();

    this.buttons.push({ id: 'ai', label: '快速对决', x, y, w, h, onClick: () => this.app.show('ai') });
  };

  /** Secondary destinations share their title alignment and a right-hand illustration. */
  P.battleSideBlade = function (id, x, y, w, h, o) {
    const g = this.g, pressed = this.isPressed(id), dy = pressed ? 1 : 0, col = o.color;
    const prog = this.enterProgress(o.delay || 0, .20);
    const slideX = (1 - prog) * 12 * this.enterDir;

    g.save();
    g.globalAlpha *= .84 + .16 * prog;
    g.translate(slideX, 0);

    const pts = this.kineticBlade(x, y, w, h, {
      slantL: 12, slantR: 0, accent: col, pressed, accentWidth: 3.4, openRight: true,
      top:'#264259',mid:'#1b3146',bot:'#122337',
      rimAlpha: .66, glowAlpha: .18,
    });

    // 右侧留给动态小场景插画（发球机 / 落点靶心），绝不遮挡左侧文字
    const artW = Math.min(136, Math.round(w * .39));
    g.save();
    this.bladePath(x, y + dy, w, h, 12, 0);
    g.clip();
    if(o.scene) this.storyImage(o.scene,x+w*.26,y+dy,w*.74,h);
    else o.art.call(this, x + w - artW - 4, y + dy + 4, artW, h - 8, col);
    const scrim = g.createLinearGradient(x, 0, x + w, 0);
    scrim.addColorStop(0, o.scene?'#1d3339':'#233a49');
    scrim.addColorStop(.39, o.scene?'rgba(19,39,46,.95)':'rgba(19,34,50,.85)');
    scrim.addColorStop(.82, 'rgba(11,22,38,.08)');
    scrim.addColorStop(1, 'rgba(11,22,38,.18)');
    g.fillStyle = scrim;
    g.fillRect(x, y + dy, w, h);
    g.restore();

    const tx = pts.tl + 14, tw = w - (tx - x) - artW - 12;
    const titleY = y + dy + h / 2 - (o.sub ? 10 : o.stepsTotal ? 7 : 0);
    const size = h < 118 ? 19 : 21;
    this.text(o.title, tx, titleY, size, C.text, 900, 'left', tw);
    this.icon('next', tx + Math.min(tw, this.measure(o.title, size, 900)) + 10, titleY, 9, col);
    if(o.sub)this.text(o.sub,tx,titleY+24,12,C.sub,650,'left',w*.66-20);

    if (o.stepsTotal) {
      const gap = 4, segW = (Math.min(tw, this.measure(o.title, size, 900)) - (o.stepsTotal - 1) * gap) / o.stepsTotal;
      for (let i = 0; i < o.stepsTotal; i++) {
        this.rect(tx + i * (segW + gap), titleY + 19, segW, 3, i < o.stepsDone ? col : this.alpha(col, .24), 1.5);
      }
    }

    g.restore();
    this.buttons.push({ id, label: o.title, x, y, w, h, onClick: o.onClick });
  };

  // —— 插画：对战（两名角色对峙） ——
  P.artVersus = function (x, y, w, h, color) {
    const a = this.app, YY = this.YY, q = a.quick, g = this.g, r = Math.min(h * .32, w * .17), cy = y + h * .54;
    g.strokeStyle = this.alpha(color, .55); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + w * .5 - 10, y + 6); g.lineTo(x + w * .5 + 10, y + h - 6); g.stroke();
    this.roundPortrait(a.myChar(), x + w * .28, cy, r, C.gold, 2.4);
    if (q.opp === 'random') { this.circle(x + w * .72, cy, r, this.grad(0, cy - r, 0, cy + r, [[0, '#3f6480'], [1, '#203d57']]), C.red, 2.4); this.text('?', x + w * .72, cy + 2, r, C.red, 900, 'center'); }
    else this.roundPortrait(q.opp, x + w * .72, cy, r, C.red, 2.4);
    const pulse = 1 + Math.sin(this.now * 3.4) * .05;
    this.circle(x + w / 2, cy, 15 * pulse, 'rgba(10,20,34,.92)', this.alpha(color, .85), 1.5);
    this.text('VS', x + w / 2, cy + 1, 11.5, C.goldHi, 900, 'center');
  };
  // —— 插画：发球机与飞行的球 ——
  P.artFeeder = function (x, y, w, h, color) {
    const g = this.g, bx = x + w * .22, by = y + h * .64;
    this.rect(bx - 18, by - 13, 36, 30, this.grad(0, by - 13, 0, by + 17, [[0, '#36586e'], [1, '#152b42']]), 6, this.alpha(color, .6));
    g.save(); g.translate(bx + 5, by - 11); g.rotate(-.6); this.rect(-4, -20, 10, 22, '#24455a', 3, this.alpha(color, .65)); g.restore();
    this.circle(bx - 6, by + 3, 2.6, color); this.circle(bx + 3, by + 3, 2.6, C.gold);
    for (let i = 0; i < 3; i++) {
      const k = ((this.now * .48 + i / 3) % 1), px = bx + 16 + k * w * .58, py = by - 22 - Math.sin(k * Math.PI) * h * .40 + k * h * .18;
      g.globalAlpha = Math.sin(k * Math.PI); this.shuttle(px, py, 16, 1); g.globalAlpha = 1;
    }
    const tx = x + w * .82, ty = y + h * .78;
    g.strokeStyle = this.alpha(color, .68); g.lineWidth = 1.3;
    for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(tx, ty, k * 8, k * 3, 0, 0, TAU); g.stroke(); }
  };
  // —— 插画：靶心与落点轨迹 ——
  P.artDrills = function (x, y, w, h, color) {
    const g = this.g, cx = x + w * .68, cy = y + h * .58, R = Math.min(h * .34, w * .22);
    [[1, '#ffffff'], [.72, color], [.46, '#ffffff'], [.22, C.red]].forEach(([k, c]) => this.circle(cx, cy, R * k, this.alpha(c, .20), this.alpha(c, .62), 1.1));
    const k = (this.now * .55) % 1, sx = x + w * .12, sy = y + h * .78;
    g.strokeStyle = this.alpha(C.gold, .72); g.lineWidth = 1.5; if (g.setLineDash) g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + cx) / 2, y + 6, cx, cy); g.stroke(); if (g.setLineDash) g.setLineDash([]);
    const u = k, px = (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * ((sx + cx) / 2) + u * u * cx, py = (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * (y + 6) + u * u * cy;
    this.circle(px, py, 3, '#fff9e6');
  };

  // ---------------- 联机对决（隔网双半场对战舞台，告别双栏圆角盒） ----------------
  P.friend = function () {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, g = this.g, online = a.net.configured(), me = a.myChar(), other = me === 'canglan' ? 'lingfeng' : 'canglan';
    this.header('联机对决', '', () => a.backFromGuideModule());
    this.courtModeSelector(a.settings.courtMode, v => a.setCourtMode(v), false, { reserve: 202 });
    this.formatButton(this.capL - 190, 10, 182, 'friend');

    const top = 66, gap = 22, w = (W - 2 * PAD - gap) / 2, h = H - top - 14, ih = Math.round(h * .38);
    const prog = this.enterProgress(0, .20);
    const netX = PAD + w + gap / 2;

    // 中央竖向羽球网分隔线（把联机页变成真正的左右两个半场！）
    g.save();
    g.strokeStyle = 'rgba(255,235,179,.32)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(netX, top + 6); g.lineTo(netX, top + h - 6); g.stroke();
    g.strokeStyle = 'rgba(154,205,240,.18)';
    g.lineWidth = 1;
    for (let yy = top + 14; yy < top + h - 10; yy += 12) {
      g.beginPath(); g.moveTo(netX - 4, yy); g.lineTo(netX + 4, yy); g.stroke();
    }
    this.circle(netX, top + 6, 3, C.gold);
    this.circle(netX, top + h - 6, 3, C.cyan);
    g.restore();

    const courtHalf = (x, color, slantL, slantR, art) => {
      this.kineticBlade(x, top, w, h, {
        slantL, slantR, accent: color, accentWidth: 3.5,
        top:'#28445b',mid:'#1d3248',bot:'#122337',
        rimAlpha: .62, glowAlpha: .18,
      });
      g.save();
      this.bladePath(x, top, w, h, slantL, slantR);
      g.clip();
      g.fillStyle = this.grad(0, top, 0, top + ih, [[0, this.alpha(color, .22)], [1, this.alpha(color, .02)]]);
      g.fillRect(x, top, w, ih);
      art(x, top, w, ih);
      g.restore();
    };

    // 左半场：同屏切磋
    g.save();
    g.globalAlpha *= .84 + .16 * prog;
    g.translate((1 - prog) * -10 * this.enterDir, 0);
    courtHalf(PAD, C.gold, 0, 8, (x, y, ww, hh) => {
      const dw = Math.min(ww * .62, hh * 1.5), dh = dw * .56, dx = x + (ww - dw) / 2, dy = y + (hh - dh) / 2 + 6;
      this.rect(dx - 5, dy - 5, dw + 10, dh + 10, '#13263d', 8, 'rgba(255,255,255,.28)', 1.3);
      this.rect(dx, dy, dw / 2, dh, this.alpha(C.red, .24), 4); this.rect(dx + dw / 2, dy, dw / 2, dh, this.alpha(C.cyan, .24), 4);
      this.rect(dx + dw / 2 - .75, dy + 4, 1.5, dh - 8, 'rgba(255,255,255,.72)', 1);
      const bob = Math.sin(this.now * 3) * 2;
      this.roundPortrait(me, dx + dw * .25, dy + dh * .5 + bob, dh * .3, C.red); this.roundPortrait(other, dx + dw * .75, dy + dh * .5 - bob, dh * .3, C.cyan);
      this.text('1号', dx + 10, dy + 12, 10, C.red, 900); this.text('2号', dx + dw - 10, dy + 12, 10, C.cyan, 900, 'right');
    });
    this.text('同屏切磋', PAD + 18, top + ih + 34, 20, C.text, 900);
    this.fitWrap('两人共用一台设备。', PAD + 18, top + ih + 58, w - 36, h - ih - 58 - 66, C.sub, { size: 12.5, min: 11, lead: 1.48 });
    g.restore();
    this.button('local', '选择角色', PAD + 16, top + h - 58, w - 32, 44, () => a.show('duo'), { primary: true, size: 16, icon: 'users', radius: 7 });

    // 右半场：在线约球
    const x = PAD + w + gap;
    g.save();
    g.globalAlpha *= .84 + .16 * prog;
    g.translate((1 - prog) * 10 * this.enterDir, 0);
    courtHalf(x, C.cyan, 8, 0, (x0, y, ww, hh) => {
      const pw = Math.min(44, hh * .48), ph = pw * 1.65, cy = y + hh / 2 + 6;
      for (const [k, id, col] of [[.24, me, C.gold], [.76, other, C.cyan]]) {
        const px = x0 + ww * k - pw / 2; this.rect(px, cy - ph / 2, pw, ph, '#13263d', 7, 'rgba(255,255,255,.32)', 1.3);
        this.roundPortrait(id, px + pw / 2, cy - 4, pw * .3, col);
        this.rect(px + pw * .25, cy + ph / 2 - 9, pw * .5, 2.5, 'rgba(255,255,255,.35)', 1.5);
      }
      for (let i = 0; i < 3; i++) { const k = (this.now * .75 + i / 3) % 1; g.globalAlpha = 1 - k; this.circle(x0 + ww / 2, cy, 8 + k * ww * .14, null, C.cyan, 1.5); } g.globalAlpha = 1;
      this.icon('share', x0 + ww / 2, cy, 19, C.gold);
    });
    this.text('在线约球', x + 22, top + ih + 30, 20, C.text, 900);
    if (!online) this.chip('暂未开放', x + w - 16, top + ih + 30, C.cyan, { align: 'right', size: 10.5, h: 20 });
    else this.chip('天梯实时匹配', x + w - 16, top + ih + 30, C.cyan, { align: 'right', size: 10, h: 19, icon: 'target' });
    this.fitWrap('全服在线匹配计入排行榜，也可建房邀请好友切磋。', x + 22, top + ih + 53, w - 40, Math.max(20, h - ih - 166), C.sub, { size: 12, min: 10.5, lead: 1.4 });
    g.restore();
    this.button('matchmaking', '在线匹配', x + 18, top + h - 108, w - 34, 42, () => a.show('matchmaking'), { primary: true, disabled: !online, size: 15.5, icon: 'target', radius: 7 });
    if (online && !this.P.web?.reducedMotion?.()) this.inkSheen(x + 18, top + h - 108, w - 34, 42, { radius: 7, period: 3.6, alpha: .24 });
    const bw = (w - 44) / 2;
    this.button('host', '创建房间', x + 18, top + h - 58, bw, 44, () => a.hostOnline(), { disabled: !online, size: 14.5, icon: 'share', radius: 7 });
    this.button('join', '加入房间', x + 28 + bw, top + h - 58, bw, 44, () => { a.roomInput = ''; a.show('join'); }, { disabled: !online, size: 14.5, icon: 'key', radius: 7 });
  };

  /** 角色的器械搭配：四个槽位 + 推荐组合（每位角色单独保存） */
  P.teamGear = function (x,y,w,h,charId) {
    const a=this.app,Y=this.YY,p=Y.Profile,gear=p.gear(charId),gap=6,cw=(w-gap*3)/4,ch=h-36;
    GEAR_CATS.forEach((cat,i)=>{
      const bx=x+i*(cw+gap),item=cat==='tension'?null:Y.gear(gear[cat]),meta=this.GA.CATS[cat];
      this.rect(bx,y,cw,ch,'#1a304c',10,C.hair);
      this.gearThumb(item||'tension',bx+4,y+4,cw-8,ch-38,{value:gear.tension,bare:true});
      this.text(meta.name,bx+cw/2,y+ch-26,9.5,meta.color,600,'center',cw-8);
      this.text(item?item.name:gear.tension+' 磅',bx+cw/2,y+ch-11,10.5,C.text,700,'center',cw-8);
      this.buttons.push({id:'slot-'+cat,x:bx,y,w:cw,h:ch,onClick:()=>a.openArmory(cat,'team',charId)});
    });
    const rec=Y.recommendedGear(charId),same=GEAR_CATS.every(k=>gear[k]===rec[k]);
    this.button('gear-reset',same?'已使用推荐搭配':'使用推荐搭配',x,y+h-28,w,28,()=>{p.resetGear(charId);this.P.toast('已使用推荐搭配');},{size:11,icon:'retry',disabled:same});
  };
  P.teamStats = function (x,y,w,h,charId) {
    const Y=this.YY,stats=Y.Profile.stats(true,charId),view=Y.STAT_VIEW,cols=3,gap=8,cw=(w-gap*2)/3,rows=Math.ceil(view.length/cols),rh=Math.max(34,Math.min(70,h/rows));
    this.scrollArea('team-stats',x,y,w,h,rows*rh,yy=>view.forEach(([label,fn],i)=>{
      const bx=x+i%cols*(cw+gap),by=yy+Math.floor(i/cols)*rh,v=Math.round(fn(stats)*100),color=v>100?C.green:v<100?C.orange:C.sub;
      this.rect(bx,by,cw,rh-6,'#1a304c',8,C.hair);
      this.text(label,bx+8,by+(rh-6)*.4,11,C.sub,600,'left',cw-48);
      this.text(v,bx+cw-8,by+(rh-6)*.4,13,color,800,'right',32);
      this.bar(bx+8,by+rh-15,cw-16,3,v/140,color);
    }));
  };

  // ---------------- 器械库 ----------------
  // 器械库同时是赛前搭配器：自由对战、训练场与好友对决可用全部器械和 20–30 磅；
  // 故事里只认已解锁的器械（未解锁的以入门款代替），所以未解锁只显示为“故事锁”角标，不再禁止装备。
  /** 该器械在故事模式里是否可用 */
  P.storyOk = function (item) { const p = this.YY.Profile; return item ? !item.lock || p.has('gear', item.id) : p.canTune(); };
  P.gear = function () {
    const YY = this.YY, a = this.app, p = YY.Profile, W = this.W, H = this.H, GA = this.GA, g = this.g;
    const cat = GEAR_CATS.includes(a.gearCat) ? a.gearCat : 'racket'; a.gearCat = cat;
    const who = a.gearChar || a.myChar(), loadout = { ...p.gear(who), char: who };
    const all = Object.values(YY.GEAR).flat(), own = all.filter(it => p.has('gear', it.id)).length;
    this.header('器械库', `已收集 ${own}/${all.length}`, () => a.show(a.gearBack || 'menu'));
    const top = Math.max(58,this.capB+4), detW = W < 760 ? 230 : 252, listW = W < 760 ? 158 : 178, gap = 10;
    const leftW = W - PAD * 2 - detW - gap, stageW = leftW - listW - gap, bodyY = top + 46, bodyH = H - bodyY - 12;
    const dx = W - PAD - detW;
    this.button('gchar-prev','',dx,top,37,38,()=>a.gearCycleChar(-1),{icon:'back'});
    this.roundPortrait(who,dx+60,top+19,14,C.gold,1.3);
    this.text(YY.charName(who),dx+83,top+19,15,C.text,800,'left',detW-130);
    this.button('gchar-next','',dx+detW-37,top,37,38,()=>a.gearCycleChar(1),{icon:'next'});
    // —— 分类标签 ——
    const tw = (leftW - 6 * 3) / 4;
    GEAR_CATS.forEach((k, i) => {
      const m = GA.CATS[k], sel = k === cat, bx = PAD + i * (tw + 6), id = 'gcat-' + k, pressed = this.isPressed(id);
      const list = YY.GEAR[k] || [], count = k === 'tension' ? '20–30' : `${list.filter(it => p.has('gear', it.id)).length}/${list.length}`;
      this.rect(bx, top + (pressed ? 1 : 0), tw, 38, sel ? this.grad(0, top, 0, top + 38, [[0, this.alpha(m.color, .34)], [1, this.alpha(m.color, .12)]]) : 'rgba(255,255,255,.04)', 12, sel ? m.color : 'rgba(255,255,255,.1)', sel ? 1.6 : 1);
      const showCount = tw >= 104;
      const iconX = bx + (showCount ? 17 : tw / 2 - 17);
      this.icon(m.icon, iconX, top + 19, 15, sel ? m.color : C.dim);
      this.text(m.name, iconX + 14, top + 19.5, 14, sel ? C.text : C.sub, sel ? 800 : 600);
      if(showCount)this.text(count, bx + tw - 9, top + 19.5, 10, sel ? m.color : C.dim, 700, 'right');
      this.buttons.push({ id, x: bx, y: top, w: tw, h: 38, onClick: () => { if (a.gearCat !== k) { a.gearCat = k; this.scroll.glist = this.scroll['gear-description'] = this.scroll['gear-trait'] = 0; } } });
    });
    if (cat === 'tension') return this.tensionBench(PAD, bodyY, listW, stageW, bodyH, dx, bodyY, detW, bodyH, loadout);
    const list = YY.GEAR[cat];
    a.gearPick = a.gearPick || {};
    const preview = YY.gear(a.gearPick[cat]);
    const pick = preview?.cat === cat ? preview : YY.gear(loadout[cat]);
    a.gearPick[cat] = pick.id;
    // —— 列表 ——
    const rh = 58;
    this.scrollArea('glist', PAD, bodyY, listW - 4, bodyH, list.length * (rh + 6) - 6, y => list.forEach((it, i) => {
      const on = it.id === pick.id, used = loadout[cat] === it.id, tier = GA.tier(it), yy = y + i * (rh + 6), id = 'gitem-' + it.id, pressed = this.isPressed(id);
      this.rect(PAD, yy + (pressed ? 1 : 0), listW - 4, rh, on ? this.grad(PAD, 0, PAD + listW, 0, [[0, this.alpha(tier.color, .26)], [1, 'rgba(20,30,60,.9)']]) : 'rgba(255,255,255,.04)', 12, on ? tier.color : 'rgba(255,255,255,.08)', on ? 1.6 : 1);
      this.gearThumb(it, PAD + 6, yy + 6, 54, rh - 12, { stroke: this.alpha(tier.color, .3) });
      const tx = PAD + 68, mw = listW - 4 - 74;
      this.text(it.name, tx, yy + 19, 13, on ? C.text : C.sub, 800, 'left', mw);
      this.text(tier.name + ' · ' + GA.meta(it).tag, tx, yy + 39, 10.5, tier.color, 700, 'left', mw - (used ? 16 : 0));
      if (used) this.circle(PAD + listW - 14, yy + 39, 4, C.green);
      this.buttons.push({ id, x: PAD, y: yy, w: listW - 4, h: rh, onClick: () => { a.gearPick[cat] = it.id; this.scroll['gear-description'] = this.scroll['gear-trait'] = 0; } });
    }));
    // —— 展台 ——
    const sx = PAD + listW + gap, tier = GA.tier(pick);
    const traitH = pick.trait ? Math.min(82, bodyH * .32) : 0, artH = bodyH - traitH;
    const info = GA.stage(g, pick, sx, bodyY, stageW, artH, this.now, this.res(), {burst: this.burstAt == null ? null : (this.now-this.burstAt)/.9});
    this.rect(sx+.5,bodyY+.5,stageW-1,artH-1,null,4,this.alpha(tier.color,.45),1.2);
    this.chip(tier.name,sx+12,bodyY+18,tier.color,{size:10.5,h:20});
    if(!this.storyOk(pick))this.chip('故事未解锁',sx+stageW-10,bodyY+18,C.dim,{align:'right',size:10,h:20});
    if(info.readout){
      this.rect(sx+10,bodyY+artH-27,stageW-20,19,'rgba(5,14,26,.78)',9);
      this.text(info.readout,sx+stageW/2,bodyY+artH-17,11,C.sub,700,'center',stageW-30);
    }
    if(pick.trait){
      const y=bodyY+artH+5;
      this.card(sx,y,stageW,traitH-5,{radius:10,stroke:this.alpha(tier.color,.36)});
      this.text(pick.trait.name,sx+11,y+15,13,tier.color,800,'left',stageW-22);
      const lines=this.lines(pick.trait.desc,stageW-30,11.5);
      this.scrollArea('gear-trait',sx+10,y+26,stageW-20,traitH-35,lines.length*17,yy=>{
        lines.forEach((line,i)=>this.text(line,sx+11,yy+i*17+8,11.5,C.sub));
      },{fade:false});
    }
    // —— 详情 ——
    this.gearDetail(pick, dx, bodyY, detW, bodyH, loadout);
  };
  P.gearDetail = function (item,x,y,w,h,loadout) {
    const YY=this.YY, p=YY.Profile, cat=item.cat, tier=this.GA.tier(item), used=loadout[cat]===item.id;
    this.card(x,y,w,h,{radius:14,stroke:this.alpha(tier.color,.46)});
    this.chip(tier.name,x+12,y+15,tier.color,{size:10,h:18});
    if(used)this.chip('已装备',x+w-12,y+15,C.green,{align:'right',size:10,h:18,icon:'check'});
    else if(YY.recommendedGear(loadout.char)[cat]===item.id)this.chip('角色推荐',x+w-12,y+15,C.gold,{align:'right',size:10,h:18});
    this.text(item.name,x+12,y+41,18,C.text,850,'left',w-24);
    this.text(item.spec,x+12,y+62,11.5,tier.color,650,'left',w-24);
    const by=y+h-43, statH=Math.min(91,h*.33), sy=by-statH-6, descY=y+75;
    const notes=[[item.desc,C.sub],[item.cost,C.orange]];
    if(item.fits?.length)notes.push(['适合 · '+item.fits.map(id=>YY.charName(id)).join('、'),C.green]);
    if(!this.storyOk(item))notes.push([YY.lockText(item.lock)+'后可在故事模式中生效。',C.gold]);
    const rows=notes.filter(([str])=>str).flatMap(([str,col])=>this.lines(str,w-37,12).map(line=>[line,col]));
    this.scrollArea('gear-description',x+12,descY,w-24,sy-descY-5,rows.length*18,yy=>{
      rows.forEach(([line,col],i)=>this.text(line,x+12,yy+i*18+9,12,col));
    },{fade:false});
    this.statCompare(cat,item.id,x+10,sy,w-20,statH,null,loadout);
    this.button('gear-equip',used?'已装备':'装备此'+this.GA.CATS[cat].name,x+10,by,w-20,35,()=>{
      p.setGear(loadout.char,cat,item.id);this.burstAt=this.now;YY.Audio.ready?.();this.P.toast(item.name+' 已装备');
    },{primary:!used,disabled:used,selected:used,icon:used?'check':'shirt',size:14});
  };
  /** 3×3 属性对比：换上该器械后的数值，以及相对当前搭配的变化 */
  P.statCompare = function (cat, id, x, y, w, h, override, loadout) {
    const YY = this.YY, s = loadout;
    // 普通器械：与当前搭配比较；磅数：与标准 24 磅比较
    const now = YY.buildStats(override ? { ...s, tension: YY.TENSION.def } : s);
    const next = YY.buildStats(override ? { ...s, tension: override.tension } : { ...s, [cat]: id }), view = YY.STAT_VIEW, cw = w / 3, rh = h / 3;
    this.rect(x, y, w, h, 'rgba(0,0,0,.22)', 12, 'rgba(255,255,255,.06)');
    view.forEach(([label, fn], i) => {
      const v = Math.round(fn(next) * 100), d = v - Math.round(fn(now) * 100), bx = x + (i % 3) * cw, by = y + Math.floor(i / 3) * rh;
      const col = d > 0 ? C.green : d < 0 ? C.red : C.text;
      this.text(label, bx + 9, by + rh / 2 - 7, 10.5, C.dim, 600);
      this.text(v, bx + 9, by + rh / 2 + 8, 13.5, d ? col : C.text, 800);
      if (d) this.text((d > 0 ? '▲' : '▼') + Math.abs(d), bx + cw - 7, by + rh / 2 + 8.5, 10, col, 800, 'right');
    });
  };
  /** 磅数工作台：分区预设 + 表盘展台 + 精调 */
  P.tensionBench = function (x, y, listW, stageW, h, dx, dy, dw, dh, loadout) {
    const YY = this.YY, p = YY.Profile, GA = this.GA, g = this.g, val = loadout.tension;
    const dt = Math.min(.1, Math.max(0, this.now - (this.dialT || this.now))); this.dialT = this.now;
    this.dialV = this.dialV == null ? val : this.dialV + (val - this.dialV) * Math.min(1, dt * 9);
    const presets = [[21, '低磅'], [24, '中磅'], [26, '中高磅'], [29, '高磅']], rh = (h - 18) / 4;
    presets.forEach(([v, name], i) => {
      const z = GA.zoneOf(v), on = GA.zoneOf(val)[2] === name, id = 'tpre-' + v, yy = y + i * (rh + 6), pressed = this.isPressed(id);
      this.rect(x, yy + (pressed ? 1 : 0), listW - 4, rh, on ? this.grad(x, 0, x + listW, 0, [[0, this.alpha(z[3], .26)], [1, 'rgba(20,30,60,.9)']]) : 'rgba(255,255,255,.04)', 12, on ? z[3] : 'rgba(255,255,255,.08)', on ? 1.6 : 1);
      const dr = Math.min((rh - 14) / 2, 26);
      GA.dial(g, x + 8 + dr, yy + rh / 2 + 1, dr, v, { mini: true, res: this.res() });
      this.text(name, x + dr * 2 + 18, yy + rh / 2 - 8, 13.5, on ? C.text : C.sub, 800, 'left', listW - dr * 2 - 26);
      this.text(`${z[0]}–${z[1]} 磅`, x + dr * 2 + 18, yy + rh / 2 + 10, 10.5, z[3], 700);
      this.buttons.push({ id, x, y: yy, w: listW - 4, h: rh, onClick: () => p.setGear(loadout.char,'tension',v) });
    });
    const sx = x + listW + 10;
    GA.stage(g, null, sx, y, stageW, h, this.now, this.res(), { value: this.dialV, color: GA.zoneOf(val)[3] });
    this.rect(sx + .5, y + .5, stageW - 1, h - 1, null, 4, this.alpha(GA.zoneOf(val)[3], .45), 1.2);
    this.chip('穿线磅数', sx + 12, y + 18, C.orange, { size: 10.5, h: 20 });
    if(!p.canTune())this.chip('故事未解锁',sx+stageW-10,y+18,C.dim,{align:'right',size:10,h:20});
    // —— 详情：精调 ——
    const z = GA.zoneOf(val);
    this.card(dx, dy, dw, dh, { radius: 18, glow: this.alpha(z[3], .2), stroke: this.alpha(z[3], .45) });
    this.chip(z[2], dx + 14, dy + 22, z[3], { size: 10.5, h: 20 });
    this.text('对比标准 24 磅', dx + dw - 14, dy + 22, 11, C.dim, 700, 'right');
    const cy = dy + 58;
    this.button('tension-minus', '−', dx + 14, cy - 23, 46, 46, () => p.setGear(loadout.char,'tension',val-1), { disabled: val <= YY.TENSION.min, size: 24 });
    this.button('tension-plus', '+', dx + dw - 60, cy - 23, 46, 46, () => p.setGear(loadout.char,'tension',val+1), { disabled: val >= YY.TENSION.max, size: 24 });
    this.text(val, dx + dw / 2 - 10, cy, 36, z[3], 900, 'center'); this.text('磅', dx + dw / 2 + 26, cy + 6, 13, C.sub, 700, 'center');
    const ry = cy + 32, rx = dx + 18, rw = dw - 36;
    this.rect(rx, ry - 3, rw, 6, 'rgba(0,0,0,.35)', 3);
    GA.ZONES.forEach(([lo, hi, , col]) => this.rect(rx + (lo - 20) / 10 * rw, ry - 3, Math.max(4, (hi - lo + (hi === 30 ? 0 : 1)) / 10 * rw), 6, this.alpha(col, .55), 3));
    this.circle(rx + (val - 20) / 10 * rw, ry, 7, '#ffffff', z[3], 2.5);
    this.text('20', rx, ry + 15, 10, C.dim, 600); this.text('30', rx + rw, ry + 15, 10, C.dim, 600, 'right');
    const btnStat = Math.min(91,dh*.33), sy = dy + dh - btnStat - 12, ny = ry + 24;
    const lines = this.lines(YY.tensionNote(val), dw-38, 12);
    this.scrollArea('tension-note',dx+14,ny,dw-28,sy-26-ny,lines.length*17,yy=>{
      lines.forEach((line,i)=>this.text(line,dx+14,yy+i*17+8,12,C.sub));
    },{fade:false});
    let cx = dx + 14;
    for (const t of YY.fxTags(YY.tensionFx(val)).slice(0, 4)) { const w = this.measure(t.text, 10, 700) + 18; if (cx + w > dx + dw - 10) break; this.chip(t.text, cx, sy - 14, t.good ? C.green : C.red, { size: 10, h: 18 }); cx += w + 4; }
    if (!YY.fxTags(YY.tensionFx(val)).length) this.text('标准磅数 · 各项均衡', dx + 14, sy - 14, 11, C.dim, 600);
    this.statCompare('tension', null, dx + 10, sy, dw - 20, btnStat, { tension: val }, loadout);
  };
};
