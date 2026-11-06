'use strict';
/*
 * 羽跃对决 · 主要入口页面（主页 / 自由对战 / 好友对决 / 角色装备 / 器械库）
 * 作为 UI 的原型扩展安装，复用 ui.js 的按钮、卡片、文字与滚动区工具。
 * 版式统一：深色玻璃底 + 每个入口一套主题色；插画全部 Canvas 绘制，随时间轻微律动。
 */
const TAU = Math.PI * 2;
const GEAR_CATS = ['racket', 'string', 'tension', 'shoe'];
const LEVEL_TONE = { easy: '#5fe3a1', normal: '#ffcf4a', hard: '#ff5d6c', nightmare: '#b59cff' };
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
    g.fillStyle = this.grad(0, cy - r, 0, cy + r, [[0, '#2c4374'], [1, '#121c38']]); g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.drawImage(cv, cx - r, cy - r, r * 2, r * 2); g.restore();
    if (ring) this.circle(cx, cy, r, null, ring, ringW);
  };
  /** 高级入口卡：主题色渐变玻璃 + 右侧插画 + 斜向高光 + 左上图标徽章 */
  P.glassTile = function (id, x, y, w, h, o) {
    const g = this.g, color = o.color || C.gold, pressed = !o.disabled && this.isPressed(id), dy = pressed ? 2 : 0, r = o.radius || 18;
    g.globalAlpha = o.disabled ? .5 : 1;
    if (!pressed) this.rect(x, y + 4, w, h, 'rgba(0,0,0,.34)', r);
    this.rect(x, y + dy, w, h, this.grad(x, y, x + w, y + h, [[0, this.alpha(color, .30)], [.45, 'rgba(22,32,64,.94)'], [1, 'rgba(12,18,38,.96)']]), r);
    g.save(); this.YY.rr(g, x, y + dy, w, h, r); g.clip();
    if (o.art) o.art.call(this, x, y + dy, w, h);
    g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo(x + w * .52, y + dy); g.lineTo(x + w * .66, y + dy); g.lineTo(x + w * .5, y + dy + h); g.lineTo(x + w * .36, y + dy + h); g.fill();
    g.fillStyle = this.grad(0, y + dy, 0, y + dy + Math.min(40, h), [[0, 'rgba(255,255,255,.10)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(x, y + dy, w, Math.min(40, h));
    g.restore();
    if (pressed) this.rect(x, y + dy, w, h, 'rgba(255,255,255,.08)', r);
    this.rect(x + .5, y + dy + .5, w - 1, h - 1, null, r, this.grad(x, y, x + w, y + h, [[0, this.alpha(color, .7)], [.5, 'rgba(160,190,255,.14)'], [1, 'rgba(160,190,255,.08)']]), 1.2);
    const s = o.iconSize || Math.min(36, h - 28), ix = x + 14, iy = y + dy + (o.iconTop ? 14 : (h - s) / 2);
    this.rect(ix, iy, s, s, this.grad(0, iy, 0, iy + s, [[0, this.alpha(color, .32)], [1, this.alpha(color, .14)]]), s * .3, this.alpha(color, .55));
    this.icon(o.icon, ix + s / 2, iy + s / 2, s * .55, color);
    const tx = ix + s + 12, maxW = (o.textW || w - 14) - (tx - x);
    if (o.sub) {
      this.text(o.title, tx, iy + s / 2 - 9, o.titleSize || 18, C.text, 800, 'left', maxW);
      this.text(o.sub, tx, iy + s / 2 + 12, 12, C.sub, 500, 'left', maxW);
    } else this.text(o.title, tx, iy + s / 2, o.titleSize || 18, C.text, 800, 'left', maxW);
    if (o.badge) this.chip(o.badge, x + w - 12, y + dy + 16, color, { align: 'right', size: 10.5, h: 18 });
    g.globalAlpha = 1;
    this.buttons.push({ id, x, y, w, h, onClick: o.onClick, disabled: !!o.disabled });
  };
  /** 胶囊行动按钮（卡片内的“进入”提示） */
  P.ctaPill = function (label, x, y, color, align = 'right', dark = false) {
    const w = this.measure(label, 12, 800) + 34, h = 26, left = align === 'right' ? x - w : x;
    this.rect(left, y - h / 2, w, h, dark ? 'rgba(17,23,38,.88)' : this.alpha(color, .2), h / 2, dark ? null : this.alpha(color, .6));
    this.text(label, left + 13, y + .5, 12, dark ? color : color, 800);
    this.icon('next', left + w - 13, y, 10, color);
    return w;
  };
  /** 一件器械的缩略图（带底框），locked 时压暗并加锁 */
  P.gearThumb = function (item, x, y, w, h, opt = {}) {
    const GA = this.GA, g = this.g;
    if (!opt.bare) this.rect(x, y, w, h, this.grad(0, y, 0, y + h, [[0, 'rgba(40,58,104,.7)'], [1, 'rgba(10,16,34,.8)']]), opt.radius || 10, opt.stroke || 'rgba(255,255,255,.1)');
    g.save(); g.globalAlpha *= opt.locked ? .3 : 1;
    if (item === 'tension' || item?.cat === 'tension') GA.dial(g, x + w / 2, y + h / 2 + 2, Math.min(w, h) * .44, opt.value || 24, { mini: true, res: this.res() });
    else { const pad = opt.pad != null ? opt.pad : 4, cv = GA.art(item, w - pad * 2, h - pad * 2, this.res()); GA.blit(g, cv, x + pad, y + pad, w - pad * 2, h - pad * 2); }
    g.restore();
    if (opt.locked) this.icon('lock', x + w / 2, y + h / 2, Math.min(16, h * .4), C.sub);
  };

  // ---------------- 主页 ----------------
  P.menu = function () {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, g = this.g, p = YY.Profile;
    const lw = Math.max(232, Math.min(290, W * .35)), hy = Math.max(0, (H - 380) / 2);
    // —— 左：品牌标识 ——
    this.rect(PAD, 26 + hy, 22, 4, C.gold, 2);
    this.text('BADMINTON DUEL', PAD + 30, 28 + hy, 11.5, C.gold, 800);
    this.text('羽跃', PAD - 3, 76 + hy, 54, C.text, 900);
    this.font(54, 900); g.fillStyle = this.grad(0, 108 + hy, 0, 156 + hy, [[0, C.goldHi], [1, C.goldLo]]); g.textAlign = 'left'; g.fillText('对决', PAD - 3, 134 + hy);
    const bob = Math.sin(this.now * 1.8) * 5;
    g.save(); g.globalAlpha = .25; this.circle(PAD + 160, 104 + hy, 44 + Math.sin(this.now * 1.2) * 3, this.grad(0, 60 + hy, 0, 150 + hy, [[0, 'rgba(255,207,74,.6)'], [1, 'rgba(255,207,74,0)']])); g.restore();
    this.shuttle(PAD + 160, 100 + hy + bob, 84);
    // —— 左：出战卡（角色 + 当前器械），点击进入角色装备 ——
    const id = a.myChar(), look = YY.lookOf(id), c = YY.char(id), sel = p.sel, cy = 166 + hy, ch = 108, pressed = this.isPressed('profile-card'), dy = pressed ? 2 : 0;
    this.card(PAD, cy + dy, lw, ch, { radius: 18, glow: this.alpha(look.shirt, .22), stroke: this.alpha(look.shirt, .45), flat: pressed });
    this.roundPortrait(id, PAD + 40, cy + dy + 38, 26, look.shirt, 2);
    this.text(look.name, PAD + 76, cy + dy + 28, 17, C.text, 800, 'left', lw - 150);
    this.text(c.title, PAD + 76, cy + dy + 48, 11.5, C.sub, 500, 'left', lw - 150);
    this.chip('出战', PAD + lw - 12, cy + dy + 22, C.green, { align: 'right', size: 10.5, h: 18 });
    const tw = (lw - 28 - 18) / 4, ty = cy + dy + 70;
    [YY.gear(sel.racket), YY.gear(sel.string), 'tension', YY.gear(sel.shoe)].forEach((item, i) => this.gearThumb(item, PAD + 14 + i * (tw + 6), ty, tw, 28, { value: p.canTune() ? sel.tension : 24, radius: 8 }));
    this.buttons.push({ id: 'profile-card', x: PAD, y: cy, w: lw, h: ch, onClick: () => { a.teamBack = 'menu'; a.gearTabTeam = 'gear'; a.show('team'); } });
    // —— 左下：场馆 ——
    const done = YY.STAGES.filter(s => p.stars(s.id)).length;
    this.icon('map', PAD + 8, cy + ch + 26, 14, C.dim);
    this.text(YY.VENUES[a.R.venueId].name + ' · 正在进行表演赛', PAD + 22, cy + ch + 26, 12, C.dim, 500, 'left', lw - 24);
    // —— 右：入口 ——
    const x = PAD + lw + 16, w = W - x - PAD, gap = 9;
    const k = Math.max(1, Math.min(1.4, (H - 70) / 310)), rows = [104 * k, 78 * k, 64 * k, Math.min(48, 38 * k)], total = rows.reduce((s, v) => s + v, 0) + gap * 3;
    const top = Math.max(this.capB + 6, 50, (H - total) / 2), gw = (w - gap) / 2;
    const st = YY.STAGES.find(s => !p.stars(s.id)) || YY.STAGES[YY.STAGES.length - 1], chap = st.chapter, chapIdx = YY.STORY.indexOf(chap);
    const stars = YY.STAGES.reduce((n, s) => n + p.stars(s.id), 0);
    this.storyHero(x, top, w, rows[0], { chap, st, chapIdx, stars, done });
    let yy = top + rows[0] + gap;
    this.glassTile('battle', x, yy, gw, rows[1], {
      icon: 'bolt', color: C.red, title: '自由对战', sub: '人机 · 训练场 · 课程', onClick: () => a.show('battle'),
      art(x0, y0, w0, h0) {
        const g = this.g; g.save(); g.globalAlpha = .55; g.translate(x0 + w0 - 40, y0 + h0 / 2 + 6);
        const a1 = this.YY.gear(this.YY.Profile.sel.racket), a2 = this.YY.gear('r_heavy');
        const L = h0 * 1.25; g.rotate(.5); this.GA.racket(g, this.GA.ART.racket[a1.id], L, { logo: false }); g.rotate(-1); this.GA.racket(g, this.GA.ART.racket[a2.id], L, { logo: false }); g.restore();
      },
    });
    this.glassTile('friend', x + gw + gap, yy, gw, rows[1], {
      icon: 'users', color: C.cyan, title: '好友对决', sub: '同屏 · 在线房间', onClick: () => a.show('friend'),
      art(x0, y0, w0, h0) {
        const g = this.g; g.save(); g.globalAlpha = .6;
        this.roundPortrait(id, x0 + w0 - 52, y0 + h0 / 2 + 8, 19, C.red); this.roundPortrait(id === 'canglan' ? 'lingfeng' : 'canglan', x0 + w0 - 24, y0 + h0 / 2 - 6, 19, C.cyan);
        g.restore();
      },
    });
    yy += rows[1] + gap;
    const owned = YY.CHARS.filter(ch => p.has('char', ch.id)).length, gearAll = Object.values(YY.GEAR).flat(), gearOwn = gearAll.filter(it => p.has('gear', it.id)).length;
    this.glassTile('team', x, yy, gw, rows[2], {
      icon: 'shirt', color: C.purple, title: '角色装备', sub: `${owned}/${YY.CHARS.length} 位角色`, titleSize: 16, iconSize: 32, onClick: () => { a.teamBack = 'menu'; a.show('team'); },
      art(x0, y0, w0, h0) { const g = this.g; g.save(); g.globalAlpha = .4; this.roundPortrait(id, x0 + w0 - 30, y0 + h0 / 2 + 10, 30); g.restore(); },
    });
    this.glassTile('armory', x + gw + gap, yy, gw, rows[2], {
      icon: 'racket', color: C.gold, title: '器械库', sub: `已收集 ${gearOwn}/${gearAll.length}`, titleSize: 16, iconSize: 32, onClick: () => a.openArmory(null, 'menu'),
      art(x0, y0, w0, h0) {
        const g = this.g; g.save(); g.globalAlpha = .7;
        this.gearThumb(YY.gear(sel.shoe), x0 + w0 - 66, y0 + h0 - 32, 62, 30, { bare: true, pad: 0 });
        g.restore();
      },
    });
    yy += rows[2] + gap;
    const sw = (w - gap * 2) / 3;
    [['codex', '图鉴', 'cards'], ['help', '玩法', 'help'], ['settings', '设置', 'gear']].forEach(([bid, label, icon], i) =>
      this.button(bid, label, x + i * (sw + gap), yy, sw, rows[3], () => a.show(bid), { icon, size: 14, radius: 13 }));
  };
  /** 主页故事大卡：金色主视觉 + 星座连线 + 章节水印 + 进度 */
  P.storyHero = function (x, y, w, h, d) {
    const a = this.app, YY = this.YY, g = this.g, pressed = this.isPressed('story'), dy = pressed ? 2 : 0, r = 20;
    this.rect(x, y + 4, w, h, C.goldLip, r);
    this.rect(x, y + dy, w, h, this.grad(x, y, x + w, y + h, [[0, C.goldHi], [.55, C.gold], [1, C.goldLo]]), r);
    g.save(); this.YY.rr(g, x, y + dy, w, h, r); g.clip();
    const yy = y + dy;
    let gl = g.createRadialGradient(x + w * .85, yy, 0, x + w * .85, yy, h * 1.4); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(x, yy, w, h);
    // 星座
    const pts = [[.56, .3], [.64, .18], [.72, .36], [.8, .22], [.88, .42], [.76, .62]];
    g.strokeStyle = 'rgba(17,23,38,.22)'; g.lineWidth = 1.2; g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(x + w * u, yy + h * v) : g.moveTo(x + w * u, yy + h * v)); g.stroke();
    pts.forEach(([u, v], i) => { g.fillStyle = 'rgba(17,23,38,.35)'; g.beginPath(); g.arc(x + w * u, yy + h * v, 2 + (i % 2) + Math.sin(this.now * 2 + i) * .6, 0, TAU); g.fill(); });
    // 章节水印
    this.font(h * .62, 900); g.fillStyle = 'rgba(17,23,38,.07)'; g.textAlign = 'right'; g.fillText('CH.' + String(d.chapIdx).padStart(2, '0'), x + w - 96, yy + h * .52);
    this.shuttle(x + w - 50, yy + h * .5 + Math.sin(this.now * 1.6) * 3, h * .92, .9);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(x + w * .5, yy); g.lineTo(x + w * .62, yy); g.lineTo(x + w * .5, yy + h); g.lineTo(x + w * .38, yy + h); g.fill();
    g.restore();
    if (pressed) this.rect(x, yy, w, h, 'rgba(255,255,255,.1)', r);
    // 文字
    const parts = d.chap.title.split(' · ');
    this.rect(x + 16, yy + 14, 76, 22, 'rgba(17,23,38,.86)', 11);
    this.icon('book', x + 29, yy + 25, 12, C.gold); this.text('故事模式', x + 39, yy + 25.5, 11.5, C.gold, 800);
    this.text(parts[0], x + 102, yy + 25.5, 12, 'rgba(17,23,38,.7)', 700, 'left', w * .4);
    this.text(parts.slice(1).join(' · ') || d.chap.title, x + 16, yy + 54, 24, C.ink, 900, 'left', w * .62);
    this.text(`下一关 ${d.st.id} · ${d.st.title}`, x + 16, yy + 78, 12, 'rgba(17,23,38,.72)', 600, 'left', w * .5);
    const bw = Math.min(150, w * .3), bx = x + 16, by = yy + h - 13;
    this.rect(bx, by - 3, bw, 6, 'rgba(17,23,38,.18)', 3); this.rect(bx, by - 3, Math.max(6, bw * d.done / YY.STAGES.length), 6, C.ink, 3);
    this.icon('star', bx + bw + 14, by, 11, C.ink); this.text(String(d.stars), bx + bw + 23, by + .5, 11.5, C.ink, 800);
    this.ctaPill('继续冒险', x + w - 16, yy + h - 22, C.gold, 'right', true);
    this.buttons.push({ id: 'story', x, y, w, h, onClick: () => a.show('story') });
  };

  // ---------------- 自由对战大厅（快速对战 / 训练场 / 专项课程） ----------------
  P.battle = function () {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, q = a.quick, me = a.myChar();
    this.header('自由对战', '人机对战 · 训练场 · 专项课程', () => a.show('menu'));
    const top = 62, barH = 48, by = H - barH - 10, gap = 12, cardH = by - 10 - top, cw = (W - PAD * 2 - gap * 2) / 3;
    const T = this.app.trainCfg || {}, feed = T.type === 'mix' || !YY.FEED_TYPES[T.type] ? '混合球路' : YY.FEED_TYPES[T.type].name;
    const cards = [
      { id: 'ai', color: C.red, icon: 'bolt', title: '快速对战', en: 'VERSUS AI', desc: '自选你与 AI 对手的角色和技能，7 分制快节奏比赛。', chips: [LEVEL_NAME[q.level] || '认真切磋', q.opp === 'random' ? '随机对手' : YY.charName(q.opp)], cta: '选择对手', art: this.artVersus },
      { id: 'practice', color: C.cyan, icon: 'target', title: '训练场', en: 'TRAINING', desc: '自由调整发球机，可试用全部角色与技能，无能耗练习。', chips: [feed, T.char ? YY.charName(T.char) : '自选角色'], cta: '调整发球机', art: this.artFeeder },
      { id: 'drills', color: C.green, icon: 'map', title: '专项课程', en: 'DRILLS', desc: `${Object.keys(YY.DRILLS).length} 项落点课程，按提示练好每一种击球。`, chips: ['落点目标', '挥拍提示'], cta: '选择课程', art: this.artDrills },
    ];
    cards.forEach((c, i) => this.modeCard(c, PAD + i * (cw + gap), top, cw, cardH, () => { if (c.id === 'drills') a.drillsBack = 'battle'; a.show(c.id); }));
    // 底栏：出战配置 + 一键开打
    const qw = Math.min(210, W * .28), lw = W - PAD * 2 - qw - 12, look = YY.lookOf(me), sel = YY.Profile.sel, pressed = this.isPressed('battle-loadout'), dy = pressed ? 2 : 0;
    this.card(PAD, by + dy, lw, barH, { radius: 14, flat: pressed, glow: this.alpha(look.shirt, .16) });
    this.roundPortrait(me, PAD + 26, by + dy + barH / 2, 16, look.shirt);
    this.text(look.name, PAD + 50, by + dy + 17, 14, C.text, 800, 'left', 90);
    this.text('出战配置 · 点击更换', PAD + 50, by + dy + 34, 11, C.dim, 500, 'left', 110);
    const items = [YY.gear(sel.racket), YY.gear(sel.string), 'tension', YY.gear(sel.shoe)], tx = PAD + 170, tw = Math.min(56, (lw - 180 - 30) / 4);
    if (tw > 30) items.forEach((it, i) => this.gearThumb(it, tx + i * (tw + 6), by + dy + 7, tw, barH - 14, { value: YY.Profile.canTune() ? sel.tension : 24, radius: 8 }));
    this.icon('next', PAD + lw - 16, by + dy + barH / 2, 12, C.dim);
    this.buttons.push({ id: 'battle-loadout', x: PAD, y: by, w: lw, h: barH, onClick: () => { a.teamBack = 'battle'; a.gearTabTeam = 'gear'; a.show('team'); } });
    this.button('battle-quick', '快速开打', W - PAD - qw, by, qw, barH, () => a.startQuick(), { primary: true, icon: 'play', size: 17, sub: null });
  };
  /** 模式卡：上半插画区、标题、说明、标签、底部行动提示 */
  P.modeCard = function (c, x, y, w, h, onClick) {
    const g = this.g, pressed = this.isPressed(c.id), dy = pressed ? 2 : 0, r = 18, ih = Math.round(h * .46);
    if (!pressed) this.rect(x, y + 4, w, h, 'rgba(0,0,0,.34)', r);
    this.rect(x, y + dy, w, h, this.grad(0, y, 0, y + h, [[0, 'rgba(26,38,74,.96)'], [1, 'rgba(12,18,38,.97)']]), r);
    g.save(); this.YY.rr(g, x, y + dy, w, h, r); g.clip();
    g.fillStyle = this.grad(0, y + dy, 0, y + dy + ih, [[0, this.alpha(c.color, .34)], [1, this.alpha(c.color, .04)]]); g.fillRect(x, y + dy, w, ih);
    c.art.call(this, x, y + dy, w, ih, c.color);
    g.fillStyle = this.grad(0, y + dy + ih - 30, 0, y + dy + ih, [[0, 'rgba(16,24,50,0)'], [1, 'rgba(16,24,50,.85)']]); g.fillRect(x, y + dy + ih - 30, w, 30);
    g.restore();
    if (pressed) this.rect(x, y + dy, w, h, 'rgba(255,255,255,.07)', r);
    this.rect(x + .5, y + dy + .5, w - 1, h - 1, null, r, this.grad(0, y, 0, y + h, [[0, this.alpha(c.color, .75)], [1, 'rgba(160,190,255,.1)']]), 1.3);
    this.text(c.en, x + 14, y + dy + 16, 9.5, this.alpha(c.color, .95), 900);
    let ty = y + dy + ih + 18;
    this.icon(c.icon, x + 24, ty, 18, c.color);
    this.text(c.title, x + 40, ty, 19, C.text, 900, 'left', w - 54);
    ty += 18;
    const bottom = y + dy + h - 40, dh = Math.max(14, bottom - 28 - ty);
    this.fitWrap(c.desc, x + 14, ty + 8, w - 28, dh, C.sub, { size: 12.5, min: 10.5, lead: 1.42 });
    let cx = x + 14; const chipY = bottom - 10;
    for (const label of c.chips) { if (cx + this.measure(label, 10.5, 700) + 18 > x + w - 10) break; cx += this.chip(label, cx, chipY, c.color, { size: 10.5, h: 20 }) + 6; }
    this.rect(x + 12, y + dy + h - 30, w - 24, 1, 'rgba(255,255,255,.08)', 0);
    this.text(c.cta, x + 14, y + dy + h - 15, 13, c.color, 800);
    this.circle(x + w - 24, y + dy + h - 15, 11, c.color); this.icon('next', x + w - 23, y + dy + h - 15, 9, C.ink);
    this.buttons.push({ id: c.id, x, y, w, h, onClick });
  };
  // —— 插画：对战（两名角色对峙） ——
  P.artVersus = function (x, y, w, h, color) {
    const a = this.app, YY = this.YY, q = a.quick, g = this.g, r = Math.min(h * .3, w * .17), cy = y + h * .55;
    g.strokeStyle = this.alpha(color, .5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w * .5 - 8, y + 10); g.lineTo(x + w * .5 + 8, y + h - 6); g.stroke();
    this.roundPortrait(a.myChar(), x + w * .28, cy, r, C.gold, 2.4);
    if (q.opp === 'random') { this.circle(x + w * .72, cy, r, this.grad(0, cy - r, 0, cy + r, [[0, '#2c4374'], [1, '#121c38']]), C.red, 2.4); this.text('?', x + w * .72, cy + 2, r, C.red, 900, 'center'); }
    else this.roundPortrait(q.opp, x + w * .72, cy, r, C.red, 2.4);
    const pulse = 1 + Math.sin(this.now * 4) * .06;
    this.circle(x + w / 2, cy, 15 * pulse, 'rgba(8,13,30,.9)', this.alpha(color, .8), 1.5);
    this.text('VS', x + w / 2, cy + 1, 12, C.gold, 900, 'center');
  };
  // —— 插画：发球机与飞行的球 ——
  P.artFeeder = function (x, y, w, h, color) {
    const g = this.g, bx = x + w * .2, by = y + h * .62;
    this.rect(bx - 20, by - 14, 40, 34, this.grad(0, by - 14, 0, by + 20, [[0, '#3c5a92'], [1, '#1a2848']]), 8, this.alpha(color, .6));
    g.save(); g.translate(bx + 6, by - 12); g.rotate(-.6); this.rect(-5, -24, 12, 26, '#2a4070', 4, this.alpha(color, .6)); g.restore();
    this.circle(bx - 8, by + 4, 3, color); this.circle(bx + 2, by + 4, 3, C.gold);
    for (let i = 0; i < 3; i++) {
      const k = ((this.now * .5 + i / 3) % 1), px = bx + 18 + k * w * .62, py = by - 26 - Math.sin(k * Math.PI) * h * .42 + k * h * .2;
      g.globalAlpha = Math.sin(k * Math.PI); this.shuttle(px, py, 18, 1); g.globalAlpha = 1;
    }
    const tx = x + w * .82, ty = y + h * .78;
    g.strokeStyle = this.alpha(color, .7); g.lineWidth = 1.5;
    for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(tx, ty, k * 9, k * 3.4, 0, 0, TAU); g.stroke(); }
  };
  // —— 插画：靶心与落点轨迹 ——
  P.artDrills = function (x, y, w, h, color) {
    const g = this.g, cx = x + w * .66, cy = y + h * .56, R = Math.min(h * .36, w * .2);
    [[1, '#ffffff'], [.72, color], [.46, '#ffffff'], [.22, C.red]].forEach(([k, c]) => this.circle(cx, cy, R * k, this.alpha(c, .22), this.alpha(c, .65), 1.2));
    const k = (this.now * .6) % 1, sx = x + w * .12, sy = y + h * .8;
    g.strokeStyle = this.alpha(C.gold, .7); g.lineWidth = 1.6; if (g.setLineDash) g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + cx) / 2, y + 4, cx, cy); g.stroke(); if (g.setLineDash) g.setLineDash([]);
    const u = k, px = (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * ((sx + cx) / 2) + u * u * cx, py = (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * (y + 4) + u * u * cy;
    this.circle(px, py, 3.2, '#ffffff');
    ['up', 'down', 'spark', 'bolt'].forEach((ic, i) => { const ix = x + 18 + i * 22, iy = y + 26; this.circle(ix, iy, 9, 'rgba(8,13,30,.7)', this.alpha(color, .5)); this.icon(ic, ix, iy, 10, color); });
  };

  // ---------------- 好友对决 ----------------
  P.friend = function () {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, g = this.g, online = a.net.configured(), me = a.myChar(), other = me === 'canglan' ? 'lingfeng' : 'canglan';
    this.header('好友对决', '同屏切磋 · 在线约球', () => a.show('menu'));
    const top = 62, gap = 14, w = (W - 2 * PAD - gap) / 2, h = H - top - 40, ih = Math.round(h * .42);
    const panel = (x, color, art) => {
      this.rect(x, top + 4, w, h, 'rgba(0,0,0,.32)', 18);
      this.rect(x, top, w, h, this.grad(0, top, 0, top + h, [[0, 'rgba(26,38,74,.96)'], [1, 'rgba(12,18,38,.97)']]), 18);
      g.save(); this.YY.rr(g, x, top, w, h, 18); g.clip();
      g.fillStyle = this.grad(0, top, 0, top + ih, [[0, this.alpha(color, .3)], [1, this.alpha(color, .03)]]); g.fillRect(x, top, w, ih);
      art(x, top, w, ih); g.restore();
      this.rect(x + .5, top + .5, w - 1, h - 1, null, 18, this.grad(0, top, 0, top + h, [[0, this.alpha(color, .7)], [1, 'rgba(160,190,255,.1)']]), 1.3);
    };
    // 同屏
    panel(PAD, C.gold, (x, y, ww, hh) => {
      const dw = Math.min(ww * .62, hh * 1.5), dh = dw * .56, dx = x + (ww - dw) / 2, dy = y + (hh - dh) / 2 + 6;
      this.rect(dx - 6, dy - 6, dw + 12, dh + 12, '#0b1124', 12, 'rgba(255,255,255,.3)', 1.5);
      this.rect(dx, dy, dw / 2, dh, this.alpha(C.red, .25), 6); this.rect(dx + dw / 2, dy, dw / 2, dh, this.alpha(C.cyan, .25), 6);
      this.rect(dx + dw / 2 - .75, dy + 4, 1.5, dh - 8, 'rgba(255,255,255,.7)', 1);
      const bob = Math.sin(this.now * 3) * 2;
      this.roundPortrait(me, dx + dw * .25, dy + dh * .5 + bob, dh * .3, C.red); this.roundPortrait(other, dx + dw * .75, dy + dh * .5 - bob, dh * .3, C.cyan);
      this.text('P1', dx + 10, dy + 12, 10, C.red, 900); this.text('P2', dx + dw - 10, dy + 12, 10, C.cyan, 900, 'right');
    });
    this.text('同屏切磋', PAD + 18, top + ih + 22, 20, C.text, 900);
    this.chip('一台设备', PAD + w - 16, top + ih + 22, C.gold, { align: 'right', size: 10.5, h: 20 });
    this.fitWrap('和身边的好友共用一块屏幕，左右各一套按键，各自选择角色、携带技能。', PAD + 18, top + ih + 46, w - 36, h - ih - 46 - 66, C.sub, { size: 13, min: 11, lead: 1.5 });
    this.button('local', '选择角色', PAD + 16, top + h - 60, w - 32, 46, () => a.show('duo'), { primary: true, size: 16, icon: 'users' });
    // 在线
    const x = PAD + w + gap;
    panel(x, C.cyan, (x0, y, ww, hh) => {
      const pw = Math.min(46, hh * .5), ph = pw * 1.7, cy = y + hh / 2 + 6;
      for (const [k, id, col] of [[.24, me, C.gold], [.76, other, C.cyan]]) {
        const px = x0 + ww * k - pw / 2; this.rect(px, cy - ph / 2, pw, ph, '#0b1124', 9, 'rgba(255,255,255,.35)', 1.4);
        this.roundPortrait(id, px + pw / 2, cy - 4, pw * .3, col);
        this.rect(px + pw * .25, cy + ph / 2 - 10, pw * .5, 3, 'rgba(255,255,255,.35)', 2);
      }
      for (let i = 0; i < 3; i++) { const k = (this.now * .8 + i / 3) % 1; g.globalAlpha = 1 - k; this.circle(x0 + ww / 2, cy, 8 + k * ww * .14, null, C.cyan, 1.6); } g.globalAlpha = 1;
      this.text('A7K2', x0 + ww / 2, cy, 12, C.gold, 900, 'center');
    });
    this.text('在线约球', x + 18, top + ih + 22, 20, C.text, 900);
    this.chip(online ? '房间码邀请' : '暂未开放', x + w - 16, top + ih + 22, C.cyan, { align: 'right', size: 10.5, h: 20 });
    this.fitWrap(online ? '创建房间并分享给好友，或输入 4 位房间码加入；双方准备后开局。' : '在线房间暂未开放，可先与好友同屏对战。', x + 18, top + ih + 46, w - 36, h - ih - 46 - 66, C.sub, { size: 13, min: 11, lead: 1.5 });
    const bw = (w - 42) / 2;
    this.button('host', '创建房间', x + 16, top + h - 60, bw, 46, () => a.hostOnline(), { disabled: !online, size: 15, icon: 'share' });
    this.button('join', '加入房间', x + 26 + bw, top + h - 60, bw, 46, () => { a.roomInput = ''; a.show('join'); }, { disabled: !online, size: 15, icon: 'key' });
    this.icon('info', PAD + 8, H - 20, 13, C.dim);
    this.text('好友对决统一基础能力，不计装备加成；技能规则由双方在赛前确认', PAD + 22, H - 20, 12, C.dim, 500, 'left', W - PAD * 2 - 30);
  };

  // ---------------- 角色装备 ----------------
  P.team = function () {
    const YY = this.YY, a = this.app, p = YY.Profile, W = this.W, H = this.H, g = this.g;
    const char = YY.char(a.teamPeek || p.sel.char), owned = p.has('char', char.id), look = YY.lookOf(char.id);
    const passive = YY.SKILLS[char.passive] || YY.SKILLS[char.skill];
    this.header('角色装备', '选择出战角色 · 搭配技能与器械', () => { a.show(a.teamBack || 'menu'); a.teamBack = null; });
    const rail = Math.min(150, W * .19), top = 62;
    this.scrollArea('roster', PAD, top, rail, H - top - 12, YY.CHARS.length * 54 - 6, y => YY.CHARS.forEach((c, i) => {
      const has = p.has('char', c.id), yy = y + i * 54, sel = char.id === c.id, inUse = p.sel.char === c.id, lk = YY.lookOf(c.id);
      this.button('char-' + c.id, '', PAD, yy, rail, 48, () => { a.teamPeek = c.id; if (has) p.choose('char', c.id); }, { selected: sel });
      g.globalAlpha = has ? 1 : .5;
      this.roundPortrait(c.id, PAD + 25, yy + 24, 17, sel ? lk.shirt : null);
      if (!has) { this.circle(PAD + 25, yy + 24, 17, 'rgba(0,0,0,.5)'); this.icon('lock', PAD + 25, yy + 24, 12, C.text); }
      this.text(has ? YY.charName(c.id) : '未解锁', PAD + 50, yy + (inUse ? 17 : 24), 14, sel ? C.gold : C.text, 700, 'left', rail - 58);
      if (inUse) this.text('出战中', PAD + 50, yy + 34, 10.5, C.green, 700);
      g.globalAlpha = 1;
    }));
    const x0 = PAD + rail + 14, w0 = W - x0 - PAD, sw = Math.max(178, Math.min(232, w0 * .38)), sh = H - top - 12;
    // —— 角色展示 ——
    this.card(x0, top, sw, sh, { radius: 18, glow: this.alpha(look.shirt, .28), stroke: this.alpha(look.shirt, .5) });
    g.save(); this.YY.rr(g, x0, top, sw, sh, 18); g.clip();
    const pr = Math.min(sw * .28, sh * .2), pcx = x0 + sw / 2, pcy = top + 18 + pr;
    for (let k = 0; k < 3; k++) this.circle(pcx, pcy, pr + 8 + k * 10 + Math.sin(this.now * 1.5 + k) * 1.5, null, this.alpha(look.shirt, .22 - k * .06), 1.2);
    g.restore();
    this.roundPortrait(char.id, pcx, pcy, pr, look.shirt, 2.5);
    if (!owned) { this.circle(pcx, pcy, pr, 'rgba(0,0,0,.45)'); this.icon('lock', pcx, pcy, pr * .5, C.text); }
    let ty = pcy + pr + 22;
    this.text(look.name, pcx, ty, 20, C.text, 900, 'center', sw - 24);
    this.text(char.title, pcx, ty + 21, 11.5, C.sub, 600, 'center', sw - 24);
    ty += 40;
    this.chip('被动 · ' + passive.name, pcx, ty, passive.color || C.gold, { align: 'center', size: 11, h: 22, icon: char.passive });
    const bh = 34, btY = top + sh - bh - 12, descY = ty + 18, descH = btY - 10 - descY;
    if (descH > 18) this.fitRich(owned ? passive.desc : YY.lockText(char.lock), x0 + 14, descY + 7, sw - 28, descH, C.sub, { size: 12, min: 10, lead: 1.38 });
    const hw = (sw - 34) / 2;
    this.button('character-bio', '介绍', x0 + 12, btY, hw, bh, () => a.message(YY.charName(char.id), char.title + '\n' + char.bio + '\n被动「' + passive.name + '」：' + YY.plainText(passive.desc) + '\n主动：' + (char.acts || []).map(k => YY.SKILLS[k].name).join('、'), 'team'), { size: 13, icon: 'info' });
    const inUse = p.sel.char === char.id;
    this.button('char-use', inUse ? '出战中' : owned ? '设为出战' : '未解锁', x0 + 22 + hw, btY, hw, bh, () => { p.choose('char', char.id); this.P.toast(look.name + ' 已设为出战角色'); }, { size: 13, primary: owned && !inUse, selected: inUse, disabled: !owned || inUse, icon: inUse ? 'check' : null });
    // —— 右侧：技能 / 装备 / 能力 ——
    const cx = x0 + sw + 12, cw = W - PAD - cx;
    const tabs = [['skills', '技能', 'spark'], ['gear', '装备', 'racket'], ['stats', '能力', 'stats']];
    const tab = tabs.some(t => t[0] === a.gearTabTeam) ? a.gearTabTeam : 'skills'; a.gearTabTeam = tab;
    this.seg('tab', cx, top, cw, 38, tabs.map(([k, l]) => [k, l]), tab, v => { a.gearTabTeam = v; }, { size: 14 });
    const by = top + 48, bh2 = H - by - 12;
    if (tab === 'skills') this.teamSkills(char, owned, cx, by, cw, bh2);
    else if (tab === 'gear') this.teamGear(cx, by, cw, bh2);
    else this.teamStats(cx, by, cw, bh2);
  };
  P.teamSkills = function (char, owned, x, y, w, h) {
    const YY = this.YY, a = this.app, p = YY.Profile, g = this.g, kit = p.kit(char.id), acts = char.acts || [], gap = 8, rh = (h - gap * (acts.length - 1)) / acts.length;
    acts.forEach((k, i) => {
      const sk = YY.SKILLS[k], on = kit.includes(k), id = 'kit-' + k, pressed = this.isPressed(id), yy = y + i * (rh + gap) + (pressed ? 2 : 0);
      this.card(x, yy, w, rh, { radius: 14, glow: on ? this.alpha(sk.color, .18) : null, stroke: on ? this.alpha(sk.color, .8) : 'rgba(255,255,255,.1)', flat: pressed });
      if (on) this.rect(x, yy + 10, 3, rh - 20, sk.color, 2);
      this.buttons.push({ id, x, y: y + i * (rh + gap), w: w - 44, h: rh, onClick: () => { if (owned) p.toggleKit(char.id, k); else this.P.toast(YY.lockText(char.lock)); } });
      g.globalAlpha = owned ? 1 : .55;
      const is = Math.min(34, rh - 20);
      this.rect(x + 12, yy + 10, is, is, this.alpha(sk.color, .16), 10, this.alpha(sk.color, .45));
      this.icon(k, x + 12 + is / 2, yy + 10 + is / 2, is * .7, sk.color);
      const tx = x + 22 + is;
      this.text(sk.name, tx, yy + 18, 14.5, on ? C.gold : C.text, 800, 'left', w - (tx - x) - 130);
      this.text('能量 ' + sk.cost, tx + Math.min(this.measure(sk.name, 14.5, 800), w - (tx - x) - 130) + 10, yy + 18.5, 11, sk.color, 700);
      if (on) this.chip('携带 · 技能' + (kit.indexOf(k) ? '二' : '一'), x + w - 52, yy + 18, C.green, { align: 'right', size: 10.5, h: 20 });
      else this.text(owned ? '点击携带' : '未解锁', x + w - 52, yy + 18, 11, C.dim, 600, 'right');
      this.fitRich(sk.desc, tx, yy + 38, w - (tx - x) - 50, rh - 44, on ? C.text : C.sub, { size: 12, min: 10, lead: 1.36 });
      g.globalAlpha = 1;
      this.button('kit-info-' + k, '', x + w - 42, yy + rh / 2 - 15 + 8, 32, 30, () => a.message(sk.name + ' · 能量 ' + sk.cost, YY.plainText(sk.desc) + (sk.tip ? '\n应对：' + sk.tip : ''), 'team'), { icon: 'info', iconSize: 15, radius: 10 });
    });
  };
  P.teamGear = function (x, y, w, h) {
    const YY = this.YY, a = this.app, p = YY.Profile, sel = p.sel, GA = this.GA, gap = 8, bh = 40;
    const cw = (w - gap) / 2, ch = (h - bh - gap * 2) / 2;
    GEAR_CATS.forEach((cat, i) => {
      const meta = GA.CATS[cat], item = cat === 'tension' ? null : YY.gear(sel[cat]), id = 'slot-' + cat, pressed = this.isPressed(id), dy = pressed ? 2 : 0;
      const bx = x + (i % 2) * (cw + gap), yy = y + Math.floor(i / 2) * (ch + gap) + dy, tier = item ? GA.tier(item) : { color: meta.color, name: p.canTune() ? '可调' : '未解锁' };
      this.card(bx, yy, cw, ch, { radius: 14, glow: this.alpha(tier.color, .14), flat: pressed });
      const tw = Math.min(cw * .34, ch * 1.25), th = ch - 20;
      this.gearThumb(item || 'tension', bx + 10, yy + 10, tw, th, { value: p.canTune() ? sel.tension : 24, stroke: this.alpha(tier.color, .3) });
      const tx = bx + tw + 20, mw = cw - (tx - bx) - 10;
      this.text(meta.name, tx, yy + 18, 11, meta.color, 800);
      this.text(item ? item.name : (p.canTune() ? sel.tension : 24) + ' 磅', tx, yy + ch / 2 + 2, 13.5, C.text, 800, 'left', mw);
      this.text(item ? GA.meta(item).tag : GA.zoneOf(p.canTune() ? sel.tension : 24)[2], tx, yy + ch - 16, 11, tier.color, 700, 'left', mw - 14);
      this.icon('next', bx + cw - 12, yy + ch - 16, 10, C.dim);
      this.buttons.push({ id, x: bx, y: yy - dy, w: cw, h: ch, onClick: () => a.openArmory(cat, 'team') });
    });
    const all = Object.values(YY.GEAR).flat(), own = all.filter(it => p.has('gear', it.id)).length;
    this.button('open-armory', `进入器械库 · 已收集 ${own}/${all.length}`, x, y + h - bh, w, bh, () => a.openArmory(null, 'team'), { icon: 'racket', size: 14 });
  };
  P.teamStats = function (x, y, w, h) {
    const YY = this.YY, g = this.g, stats = YY.Profile.stats(), view = YY.STAT_VIEW, n = view.length;
    this.card(x, y, w, h, { radius: 16 });
    const R = Math.min(h * .38, w * .22), cx = x + R + 26, cy = y + h / 2 + 4;
    const val = i => Math.max(.15, Math.min(1, (view[i][1](stats) * 100 - 55) / 75));
    const pt = (i, k) => { const ang = -Math.PI / 2 + i / n * TAU; return [cx + Math.cos(ang) * R * k, cy + Math.sin(ang) * R * k]; };
    for (const k of [.25, .5, .75, 1]) { g.beginPath(); for (let i = 0; i <= n; i++) { const [px, py] = pt(i % n, k); if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.strokeStyle = 'rgba(255,255,255,' + (k === 1 ? .2 : .08) + ')'; g.lineWidth = 1; g.stroke(); }
    const base = (100 - 55) / 75; g.beginPath(); for (let i = 0; i <= n; i++) { const [px, py] = pt(i % n, base); if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.strokeStyle = 'rgba(255,255,255,.35)'; if (g.setLineDash) g.setLineDash([3, 3]); g.stroke(); if (g.setLineDash) g.setLineDash([]);
    const grow = Math.min(1, (this.now - (this.statsT || 0)) * 3) || 1;
    g.beginPath(); for (let i = 0; i <= n; i++) { const [px, py] = pt(i % n, val(i % n) * grow); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.fillStyle = 'rgba(255,207,74,.22)'; g.fill(); g.strokeStyle = C.gold; g.lineWidth = 2; g.stroke();
    view.forEach(([label], i) => { const [px, py] = pt(i, 1.2); this.text(label, px, py, 10.5, C.sub, 700, 'center'); });
    const lx = cx + R + 34, lw = x + w - 16 - lx, rh = Math.min(26, (h - 40) / n);
    this.text('综合能力 · 100 为标准', lx, y + 18, 11, C.dim, 700, 'left', lw);
    view.forEach(([label, fn], i) => {
      const v = Math.round(fn(stats) * 100), yy = y + 38 + i * rh, col = v > 100 ? C.green : v < 100 ? C.orange : C.text;
      this.text(label, lx, yy, 12, C.sub, 600);
      this.bar(lx + 36, yy - 3, lw - 76, 6, v / 140, v > 100 ? C.green : v < 100 ? C.orange : C.gold);
      this.text(v, lx + lw, yy, 13, col, 800, 'right');
    });
  };

  // ---------------- 器械库 ----------------
  P.gear = function () {
    const YY = this.YY, a = this.app, p = YY.Profile, W = this.W, H = this.H, GA = this.GA, g = this.g;
    const cat = GEAR_CATS.includes(a.gearCat) ? a.gearCat : 'racket'; a.gearCat = cat;
    const all = Object.values(YY.GEAR).flat(), own = all.filter(it => p.has('gear', it.id)).length;
    this.header('器械库', `已收集 ${own}/${all.length} · 器械加成用于故事与人机模式`, () => a.show(a.gearBack || 'menu'));
    const top = 58, detW = W < 760 ? 230 : 252, listW = W < 760 ? 158 : 178, gap = 10;
    const leftW = W - PAD * 2 - detW - gap, stageW = leftW - listW - gap, bodyY = top + 46, bodyH = H - bodyY - 12;
    // —— 分类标签 ——
    const tw = (leftW - 6 * 3) / 4;
    GEAR_CATS.forEach((k, i) => {
      const m = GA.CATS[k], sel = k === cat, bx = PAD + i * (tw + 6), id = 'gcat-' + k, pressed = this.isPressed(id);
      const list = YY.GEAR[k] || [], count = k === 'tension' ? (p.canTune() ? '可调' : '锁定') : `${list.filter(it => p.has('gear', it.id)).length}/${list.length}`;
      this.rect(bx, top + (pressed ? 1 : 0), tw, 38, sel ? this.grad(0, top, 0, top + 38, [[0, this.alpha(m.color, .34)], [1, this.alpha(m.color, .12)]]) : 'rgba(255,255,255,.04)', 12, sel ? m.color : 'rgba(255,255,255,.1)', sel ? 1.6 : 1);
      this.icon(m.icon, bx + 18, top + 19, 15, sel ? m.color : C.dim);
      this.text(m.name, bx + 32, top + 19.5, 14, sel ? C.text : C.sub, sel ? 800 : 600, 'left', tw - 70);
      this.text(count, bx + tw - 10, top + 19.5, 10.5, sel ? m.color : C.dim, 700, 'right');
      this.buttons.push({ id, x: bx, y: top, w: tw, h: 38, onClick: () => { if (a.gearCat !== k) { a.gearCat = k; this.scroll.glist = 0; } } });
    });
    if (cat === 'tension') return this.tensionBench(PAD, bodyY, listW, stageW, bodyH, W - PAD - detW, top, detW, H - top - 12);
    const list = YY.GEAR[cat];
    a.gearPick = a.gearPick || {};
    const pick = YY.gear(a.gearPick[cat]) && YY.gear(a.gearPick[cat]).cat === cat ? YY.gear(a.gearPick[cat]) : YY.gear(p.sel[cat]);
    a.gearPick[cat] = pick.id;
    // —— 列表 ——
    const rh = 58;
    this.scrollArea('glist', PAD, bodyY, listW - 4, bodyH, list.length * (rh + 6) - 6, y => list.forEach((it, i) => {
      const has = p.has('gear', it.id), on = it.id === pick.id, used = p.sel[cat] === it.id, tier = GA.tier(it), yy = y + i * (rh + 6), id = 'gitem-' + it.id, pressed = this.isPressed(id);
      this.rect(PAD, yy + (pressed ? 1 : 0), listW - 4, rh, on ? this.grad(PAD, 0, PAD + listW, 0, [[0, this.alpha(tier.color, .26)], [1, 'rgba(20,30,60,.9)']]) : 'rgba(255,255,255,.04)', 12, on ? tier.color : 'rgba(255,255,255,.08)', on ? 1.6 : 1);
      this.gearThumb(it, PAD + 6, yy + 6, 54, rh - 12, { locked: !has, stroke: this.alpha(tier.color, .3) });
      const tx = PAD + 68, mw = listW - 4 - 74;
      this.text(it.name, tx, yy + 19, 13, has ? (on ? C.text : C.sub) : C.dim, 800, 'left', mw);
      this.text(has ? tier.name + ' · ' + GA.meta(it).tag : '未解锁', tx, yy + 39, 10.5, has ? tier.color : C.dim, 700, 'left', mw - (used ? 16 : 0));
      if (used) this.circle(PAD + listW - 14, yy + 39, 4, C.green);
      this.buttons.push({ id, x: PAD, y: yy, w: listW - 4, h: rh, onClick: () => { a.gearPick[cat] = it.id; this.stageT = this.now; } });
    }));
    // —— 展台 ——
    const sx = PAD + listW + gap, has = p.has('gear', pick.id), tier = GA.tier(pick);
    this.rect(sx, bodyY, stageW, bodyH, null, 16);
    const info = GA.stage(g, pick, sx, bodyY, stageW, bodyH, this.now, this.res(), { burst: this.burstAt != null ? (this.now - this.burstAt) / .9 : null });
    if (!has) {
      g.save(); this.YY.rr(g, sx, bodyY, stageW, bodyH, 16); g.clip(); g.fillStyle = 'rgba(4,8,20,.55)'; g.fillRect(sx, bodyY, stageW, bodyH); g.restore();
      this.circle(sx + stageW / 2, bodyY + bodyH * .42, 22, 'rgba(8,13,30,.85)', C.sub); this.icon('lock', sx + stageW / 2, bodyY + bodyH * .42, 18, C.text);
      this.text(YY.lockText(pick.lock), sx + stageW / 2, bodyY + bodyH * .42 + 38, 12, C.sub, 700, 'center', stageW - 30);
    }
    this.rect(sx + .5, bodyY + .5, stageW - 1, bodyH - 1, null, 16, this.alpha(tier.color, .45), 1.2);
    this.chip(tier.name, sx + 12, bodyY + 18, tier.color, { size: 10.5, h: 20 });
    this.text(GA.CATS[cat].en, sx + stageW - 12, bodyY + 18, 10, this.alpha(tier.color, .8), 900, 'right');
    if (has && info.readout) { this.rect(sx + 10, bodyY + bodyH - 30, stageW - 20, 22, 'rgba(4,8,20,.6)', 11); this.icon('spark', sx + 24, bodyY + bodyH - 19, 11, tier.color); this.text(info.readout, sx + 34, bodyY + bodyH - 18.5, 11.5, C.text, 700, 'left', stageW - 52); }
    // —— 详情 ——
    this.gearDetail(pick, W - PAD - detW, top, detW, H - top - 12);
  };
  P.gearDetail = function (item, x, y, w, h) {
    const YY = this.YY, a = this.app, p = YY.Profile, GA = this.GA, cat = item.cat, tier = GA.tier(item), has = p.has('gear', item.id), used = p.sel[cat] === item.id;
    this.card(x, y, w, h, { radius: 18, glow: this.alpha(tier.color, .2), stroke: this.alpha(tier.color, .45) });
    let ty = y + 22;
    this.chip(tier.name, x + 14, ty, tier.color, { size: 10.5, h: 20 });
    if (used) this.chip('使用中', x + w - 14, ty, C.green, { align: 'right', size: 10.5, h: 20, icon: 'check' });
    ty += 28;
    this.text(item.name, x + 14, ty, 19, C.text, 900, 'left', w - 28);
    ty += 22;
    this.text(GA.meta(item).tag, x + 14, ty, 12, tier.color, 700, 'left', w - 28);
    ty += 18;
    let cx = x + 14, row = 0;
    for (const s of item.spec.split(' · ')) {
      const cw = this.measure(s, 10.5, 700) + 18;
      if (cx + cw > x + w - 12) { if (row) break; row++; cx = x + 14; ty += 24; }
      this.chip(s, cx, ty + 2, C.sub, { size: 10.5, h: 20, fill: 'rgba(255,255,255,.05)', stroke: 'rgba(255,255,255,.14)' }); cx += cw + 5;
    }
    ty += 18;
    const btnH = 42, statH = 98, by = y + h - btnH - 12, sy = by - 10 - statH, dh = sy - 8 - ty;
    if (dh > 16) this.fitWrap(has ? item.desc : item.desc + '\n' + YY.lockText(item.lock), x + 14, ty + 8, w - 28, dh, C.sub, { size: 12, min: 10, lead: 1.45 });
    this.statCompare(cat, item.id, x + 10, sy, w - 20, statH);
    const label = used ? '使用中' : has ? '装备此' + GA.CATS[cat].name : '尚未解锁';
    this.button('gear-equip', label, x + 12, by, w - 24, btnH, () => { p.choose(cat, item.id); this.burstAt = this.now; this.YY.Audio.ready?.(); this.P.toast(item.name + ' 已装备'); }, { primary: has && !used, selected: used, disabled: !has || used, icon: used ? 'check' : has ? 'shirt' : 'lock', size: 15 });
  };
  /** 3×3 属性对比：换上该器械后的数值，以及相对当前配置的变化 */
  P.statCompare = function (cat, id, x, y, w, h, override) {
    const YY = this.YY, p = YY.Profile, s = { ...p.sel };
    if (!p.canTune()) s.tension = YY.TENSION.def;
    // 普通器械：与当前配置比较；磅数：与标准 24 磅比较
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
  P.tensionBench = function (x, y, listW, stageW, h, dx, dy, dw, dh) {
    const YY = this.YY, a = this.app, p = YY.Profile, GA = this.GA, g = this.g, can = p.canTune(), val = can ? p.sel.tension : YY.TENSION.def;
    const dt = Math.min(.1, Math.max(0, this.now - (this.dialT || this.now))); this.dialT = this.now;
    this.dialV = this.dialV == null ? val : this.dialV + (val - this.dialV) * Math.min(1, dt * 9);
    const presets = [[21, '低磅'], [24, '中磅'], [26, '中高磅'], [29, '高磅']], rh = (h - 18) / 4;
    presets.forEach(([v, name], i) => {
      const z = GA.zoneOf(v), on = GA.zoneOf(val)[2] === name, id = 'tpre-' + v, yy = y + i * (rh + 6), pressed = this.isPressed(id);
      this.rect(x, yy + (pressed ? 1 : 0), listW - 4, rh, on ? this.grad(x, 0, x + listW, 0, [[0, this.alpha(z[3], .26)], [1, 'rgba(20,30,60,.9)']]) : 'rgba(255,255,255,.04)', 12, on ? z[3] : 'rgba(255,255,255,.08)', on ? 1.6 : 1);
      const dr = Math.min((rh - 14) / 2, 26);
      g.save(); g.globalAlpha = can ? 1 : .4; GA.dial(g, x + 8 + dr, yy + rh / 2 + 1, dr, v, { mini: true, res: this.res() }); g.restore();
      this.text(name, x + dr * 2 + 18, yy + rh / 2 - 8, 13.5, on ? C.text : C.sub, 800, 'left', listW - dr * 2 - 26);
      this.text(`${z[0]}–${z[1]} 磅`, x + dr * 2 + 18, yy + rh / 2 + 10, 10.5, z[3], 700);
      this.buttons.push({ id, x, y: yy, w: listW - 4, h: rh, onClick: () => { if (!can) return this.P.toast(YY.lockText('2-2')); p.choose('tension', v); } });
    });
    const sx = x + listW + 10;
    GA.stage(g, null, sx, y, stageW, h, this.now, this.res(), { value: this.dialV, color: GA.zoneOf(val)[3] });
    this.rect(sx + .5, y + .5, stageW - 1, h - 1, null, 16, this.alpha(GA.zoneOf(val)[3], .45), 1.2);
    this.chip('穿线磅数', sx + 12, y + 18, C.orange, { size: 10.5, h: 20 });
    if (!can) {
      g.save(); this.YY.rr(g, sx, y, stageW, h, 16); g.clip(); g.fillStyle = 'rgba(4,8,20,.55)'; g.fillRect(sx, y, stageW, h); g.restore();
      this.icon('lock', sx + stageW / 2, y + h / 2 - 10, 22, C.text); this.text(YY.lockText('2-2'), sx + stageW / 2, y + h / 2 + 20, 12, C.sub, 700, 'center', stageW - 30);
    }
    // —— 详情：精调 ——
    const z = GA.zoneOf(val);
    this.card(dx, dy, dw, dh, { radius: 18, glow: this.alpha(z[3], .2), stroke: this.alpha(z[3], .45) });
    this.chip(z[2], dx + 14, dy + 22, z[3], { size: 10.5, h: 20 });
    this.text('对比标准 24 磅', dx + dw - 14, dy + 22, 11, C.dim, 700, 'right');
    const cy = dy + 66;
    this.button('tension-minus', '−', dx + 14, cy - 23, 46, 46, () => p.choose('tension', Math.max(20, p.sel.tension - 1)), { disabled: !can || p.sel.tension <= 20, size: 24 });
    this.button('tension-plus', '+', dx + dw - 60, cy - 23, 46, 46, () => p.choose('tension', Math.min(30, p.sel.tension + 1)), { disabled: !can || p.sel.tension >= 30, size: 24 });
    this.text(val, dx + dw / 2 - 10, cy, 36, z[3], 900, 'center'); this.text('磅', dx + dw / 2 + 26, cy + 6, 13, C.sub, 700, 'center');
    const ry = cy + 32, rx = dx + 18, rw = dw - 36;
    this.rect(rx, ry - 3, rw, 6, 'rgba(0,0,0,.35)', 3);
    GA.ZONES.forEach(([lo, hi, , col]) => this.rect(rx + (lo - 20) / 10 * rw, ry - 3, Math.max(4, (hi - lo + (hi === 30 ? 0 : 1)) / 10 * rw), 6, this.alpha(col, .55), 3));
    this.circle(rx + (val - 20) / 10 * rw, ry, 7, '#ffffff', z[3], 2.5);
    this.text('20', rx, ry + 15, 10, C.dim, 600); this.text('30', rx + rw, ry + 15, 10, C.dim, 600, 'right');
    const btnStat = 98, sy = dy + dh - btnStat - 12, ny = ry + 24;
    this.fitWrap(can ? YY.tensionNote(val) : '完成故事 2-2，在穿线铺学会磅数知识后即可自由调整。', dx + 14, ny + 6, dw - 28, sy - 28 - ny, C.sub, { size: 12, min: 10, lead: 1.4 });
    let cx = dx + 14;
    for (const t of YY.fxTags(YY.tensionFx(val)).slice(0, 4)) { const w = this.measure(t.text, 10, 700) + 18; if (cx + w > dx + dw - 10) break; this.chip(t.text, cx, sy - 14, t.good ? C.green : C.red, { size: 10, h: 18 }); cx += w + 4; }
    if (!YY.fxTags(YY.tensionFx(val)).length) this.text('标准磅数 · 各项均衡', dx + 14, sy - 14, 11, C.dim, 600);
    this.statCompare('tension', null, dx + 10, sy, dw - 20, btnStat, { tension: val });
  };
};
