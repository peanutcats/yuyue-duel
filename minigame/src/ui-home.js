'use strict';
const { drawWordmark } = require('./wordmark');

// The player stands courtside on the left. The tournament marquee and
// the three supporting destinations share a single grid on the right.
module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;
  const TAU = Math.PI * 2;

  P.homeFigure = function (id, x, y, w, h, skin) {
    const Y = this.YY, look = Y.lookOf(id), g = this.g, time = this.now, artId = skin || this.skinArtId(id), img = Y.CharacterSprites?.image(artId, 'portrait');
    if (img) {
      Y.CharacterSprites.figure(g, artId, x, y, w, h, time, undefined, { explicitSkin: true });
      this.homeFigureState = 'painted';
      return;
    }
    if (this.P.web && Y.CharacterSprites) {
      const meta = Y.CharacterSprites.info(artId);
      const kinds = ['portrait', ...(meta?.expression ? ['expression'] : []), ...(meta?.idle ? ['idle'] : [])];
      Y.CharacterSprites.load(artId, kinds, 'high');
    }
    // Display a still of the selected player while the painted idle is loading.
    const geo = Y.CharacterArt.figureGeometry(look), left = 42, right = 569, top = geo.head[1] - geo.headRadius * 1.62, bottom = geo.footY + 9;
    const k = Math.min(w / (right - left), h / (bottom - top));
    g.save();
    g.translate(x + w / 2 - (left + right) / 2 * k, y + h - bottom * k);
    g.scale(k, k);
    Y.CharacterArt.drawFigure(g, look, 0);
    g.restore();
    this.homeFigureState = 'vector';
  };

  /** 黄金羽球徽章 */
  P.homeCrest = function (x, y, size) {
    const g = this.g, cx = x + size / 2, cy = y + size / 2;
    g.save();
    // 锐利切角菱徽，呼应赛场光刃
    this.bladePath(x, y, size, size, 4, 4);
    g.fillStyle = this.grad(x, y, x + size, y + size, [[0, '#254260'], [1, '#0e1d30']]);
    g.fill();
    g.strokeStyle = this.grad(x, y, x + size, y + size, [[0, C.goldHi], [.58, this.alpha(C.gold, .58)], [1, 'rgba(134,220,255,.28)']]);
    g.lineWidth = 1.2;
    g.stroke();
    g.translate(cx, cy + .5);
    g.rotate(.42);
    const k = size / 26;
    g.scale(k, k);
    g.strokeStyle = C.goldHi;
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    for (const dx of [-4.2, 0, 4.2]) {
      g.beginPath(); g.moveTo(dx * .32, 3.2); g.lineTo(dx, -6.2); g.stroke();
    }
    g.beginPath(); g.moveTo(-4.8, -4.6); g.quadraticCurveTo(0, -8.2, 4.8, -4.6); g.stroke();
    g.fillStyle = C.gold;
    g.beginPath(); g.arc(0, 5.2, 2.8, 0, TAU); g.fill();
    g.restore();
  };

  /** 顶部工具条避让微信右上角胶囊，为左侧羽印货币栏留出充足呼吸空间。 */
  P.homeUtilityBar = function (minLeft) {
    const a = this.app, g = this.g;
    const inProgress = a.guideState.started && !a.guideState.graduated && !a.guideState.matchComplete;
    const h = 30, y = 11, gap = 2;
    const retentionDots = this.YY.Retention ? this.YY.Retention.state(this.YY.Profile.d, Date.now()).badgeCount > 0 : false;
    const availSpace = Math.max(120, this.capL - minLeft);
    const compactIcons = availSpace < 410;
    const wideLabels = availSpace >= 470;
    const items = [
      { id: 'retention', label: '每日福利', shortLabel: wideLabels ? '每日福利' : '福利', icon: 'star', w: wideLabels ? 82 : 58, color: C.goldHi, pulse: retentionDots, onClick: () => this.openRetention() },
      { id: 'leaderboard', label: '排行', shortLabel: '排行', icon: 'trophy', w: 58, color: C.goldHi, pulse: !!a.seasonAwardReady, onClick: () => this.openRankings('match') },
      { id: 'announcement', label: '游戏公告', shortLabel: wideLabels ? '游戏公告' : '公告', icon: 'sound', w: wideLabels ? 82 : 58, color: C.goldHi, onClick: () => a.show('announcement') },
      { id: 'onboarding-open', label: inProgress ? '继续教程' : '新手教程', shortLabel: inProgress ? '继续教程' : '新手教程', icon: 'book', w: compactIcons ? 76 : 88, color: C.gold, pulse: inProgress, onClick: () => a.openOnboarding() },
      { id: 'settings', label: '设置', shortLabel: compactIcons ? '' : '设置', icon: 'gear', iconOnly: compactIcons, w: compactIcons ? 32 : 58, color: C.sub, onClick: () => a.show('settings') },
      this.P.web ? { id: 'web-help', label: '操作', shortLabel: compactIcons ? '' : '操作', icon: 'help', iconOnly: compactIcons, w: compactIcons ? 32 : 58, color: C.sub, onClick: () => a.show('help') }
        : { id: 'share-game', label: '分享', shortLabel: compactIcons ? '' : '分享', icon: 'share', iconOnly: compactIcons, w: compactIcons ? 32 : 58, color: C.cyan, onClick: () => a.shareGame() },
    ];
    const desiredW = items.reduce((s, it) => s + it.w, 0) + gap * (items.length - 1) + 12;
    const left = Math.max(minLeft, this.capL - desiredW);
    const dockW = Math.max(120, this.capL - left);

    // 轻透斜切广播底条：底缘金色细标线
    g.save();
    this.bladePath(left, y, dockW, h, 8, 0);
    g.fillStyle = 'rgba(7,16,29,.72)';
    g.fill();
    g.strokeStyle = 'rgba(176,216,246,.18)';
    g.lineWidth = .9;
    g.stroke();
    g.fillStyle = this.grad(left, y + h, left + dockW, y + h, [
      [0, this.alpha(C.gold, .55)], [.5, 'rgba(134,220,255,.22)'], [1, 'rgba(134,220,255,0)'],
    ]);
    g.fillRect(left + 2, y + h - 1.2, dockW - 4, 1.2);
    g.restore();

    let cx = left + 7;
    const availW = dockW - 12 - gap * (items.length - 1);
    const baseSum = items.reduce((s, it) => s + it.w, 0);
    const scale = Math.min(1, availW / baseSum);
    items.forEach((it, idx) => {
      const bw = Math.floor(it.w * scale);
      const pressed = !it.disabled && this.isPressed(it.id);
      if (pressed) {
        g.save();
        this.bladePath(cx, y + 2, bw, h - 4, 4, 4);
        g.fillStyle = 'rgba(255,244,214,.14)';
        g.fill();
        g.restore();
      }
      g.globalAlpha = it.disabled ? .45 : 1;
      const mid = cx + bw / 2;
      if (it.iconOnly) {
        this.icon(it.icon, mid, y + h / 2, 13.5, it.color);
      } else {
        const label = it.shortLabel;
        const fs = scale < .92 ? 11.5 : 12, tw = this.measure(label, fs, 750);
        const showIcon = bw >= tw + 22;
        if (showIcon) this.icon(it.icon, mid - tw / 2 - 2, y + h / 2, 12, it.color);
        this.text(label, mid + (showIcon ? 7.5 : 0), y + h / 2 + .5, fs, it.color, 750, 'center', bw - (showIcon ? 20 : 4));
      }
      if (it.pulse) {
        const p = .55 + .45 * Math.sin(this.now * 3.4);
        this.circle(cx + bw - 4.5, y + 5.5, 4, this.alpha(C.gold, .22 * p));
        this.circle(cx + bw - 4.5, y + 5.5, 2.1, C.goldHi);
      }
      g.globalAlpha = 1;
      if (idx < items.length - 1) {
        g.save();
        g.strokeStyle = 'rgba(176,216,246,.20)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(cx + bw + 1.5, y + 8);
        g.lineTo(cx + bw - 1.5, y + h - 8);
        g.stroke();
        g.restore();
      }
      this.buttons.push({ id: it.id, label: it.label, x: cx, y, w: bw, h, onClick: it.onClick, disabled: !!it.disabled });
      cx += bw + gap;
    });
  };

  P.menu = function () {
    const a = this.app, Y = this.YY, W = this.W, H = this.H, g = this.g;
    const id = a.myChar(), look = Y.lookOf(id);

    // 柔和角色专属聚光氛围，将前景人物自然融进底层实景球馆
    g.save();
    const heroSpot = g.createRadialGradient(W * .22, H * .50, 0, W * .22, H * .50, W * .36);
    heroSpot.addColorStop(0, this.alpha(look.shirt, .22));
    heroSpot.addColorStop(.55, this.alpha(look.shirt, .06));
    heroSpot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = heroSpot;
    g.fillRect(0, 0, W, H);
    g.restore();

    // ---------- 顶栏广播横幅 + 羽印资源货币栏 ----------
    this.homeCrest(PAD, 11, 29);
    if (!this.homeWordmark) {
      const canvas = this.YY.platform.createCanvas();
      canvas.width = 354;
      canvas.height = 92;
      drawWordmark(canvas.getContext('2d'), 3, 2, 2);
      this.homeWordmark = canvas;
    }
    const logoHeight = this.capL < 625 ? 34 : 38;
    const logoW = logoHeight * 354 / 92;
    g.drawImage(this.homeWordmark, PAD + 33, (51 - logoHeight) / 2, logoW, logoHeight);
    const pillX = Math.round(PAD + 33 + logoW + 10);
    const pill = this.marksPill(pillX, 12, {
      h: 28, size: 12.5, id: 'home-marks',
      showLabel: this.capL - pillX >= 475,
      onClick: () => this.openRetention(),
    });
    this.homeUtilityBar(pill.x + pill.w + 10);

    // 拉伸球网拉绳分隔线（带球网细格刻痕）
    this.rect(PAD, 49, W - PAD * 2, 1, this.grad(PAD, 0, W - PAD, 0, [
      [0, this.alpha(C.gold, .68)], [.36, 'rgba(154,205,240,.28)'], [.78, 'rgba(154,205,240,.08)'], [1, 'rgba(154,205,240,0)'],
    ]), 0);
    g.save();
    g.fillStyle = 'rgba(255,235,179,.28)';
    const netStart = PAD + Math.round((W - PAD * 2) * .37);
    for (let i = 0; i < 6; i++) g.fillRect(netStart + i * 7, 47, 1, 5);
    g.restore();

    const topBase = Math.max(58, this.capB + 5), bottomBase = H - 22;
    const maxStageH = Math.min(bottomBase - topBase, 420);
    const top = Math.round(topBase + (bottomBase - topBase - maxStageH) * .42);
    const bottom = top + maxStageH;
    const stageH = bottom - top;
    const innerW = W - PAD * 2;
    const lw = Math.round(innerW * .345);
    const colGap = 16;
    const rx = PAD + lw + colGap, rw = W - PAD - rx;

    // 左侧：开放式角色球场舞台（无卡片边框）+ 底部赛事下三分之一名牌
    const profileH = 48, heroGap = 9, heroH = stageH - profileH - heroGap;
    this.openHeroStage(id, look, PAD, top, lw, heroH);
    const profileY=top+heroH+heroGap, clubW=this.P.web?0:Math.min(105,Math.round(lw*.35));
    this.broadcastNameplate(id, PAD, profileY, lw-(clubW?clubW+6:0), profileH);
    if(clubW){
      const x=PAD+lw-clubW,cy=profileY+profileH/2;
      this.kineticBlade(x,profileY,clubW,profileH,{slantL:5,accent:C.green,accentWidth:2,
        top:'#254241',bot:'#10282d',pressed:this.isPressed('game-club')});
      this.icon('users',x+clubW*.21,cy,16,C.green);
      this.text('游戏圈',x+clubW*.38,cy,13,C.text,750,'left',clubW*.60);
      this.buttons.push({id:'game-club',label:'游戏圈',x,y:profileY,w:clubW,h:profileH,onClick:()=>a.openCommunity('club')});
    }

    const gap = 10, featureH = Math.round((stageH - gap) * .55);
    const lowerY = top + featureH + gap, lowerH = bottom - lowerY;
    const battleW = Math.round((rw - gap) * .49), sideX = rx + battleW + gap;
    const sideW = rw - battleW - gap, sideH = Math.floor((lowerH - gap) / 2);
    this.homeTournament(rx, top, rw, featureH);
    this.battleBlade(rx, lowerY, battleW, lowerH);
    this.friendBlade(sideX, lowerY, sideW, sideH);
    this.armoryBlade(sideX, lowerY + sideH + gap, sideW, lowerH - sideH - gap, id);

    const footY = H - 9;
    if (this.P.web) {
      const hint = this.P.web.usesKeyboard()
        ? 'A / D 走位 · Space 跳跃 · J / K / L 击球 · I / O 技能 · Q / E 试炼卡 · Esc 暂停 / 返回'
        : '横屏双手操作 · 左手走位 · 右手跳跃、击球与释放技能 · 可在「设置」调整键位';
      this.text('羽跃对决 v' + a.account.config.version + '  ·  ' + hint,
        PAD, footY + .3, 9, 'rgba(176,208,234,.58)', 550, 'left', W - PAD * 2);
    } else {
      // 微信小游戏合规底部栏：CADPA 适龄提示 + 健康游戏忠告
      this.rect(PAD, footY - 6, 26, 12, 'rgba(34,139,84,.28)', 3, 'rgba(104,218,154,.55)', .8);
      this.text('12+', PAD + 13, footY + .3, 8.5, '#9ee4b8', 800, 'center');
      this.text('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
        PAD + 32, footY + .3, 8.5, 'rgba(176,208,234,.56)', 500, 'left', W - PAD * 2 - 34);
    }
  };

  /** 左侧开放式球场立绘台（无盒子包裹，人物直接立于透视发球区光影之上） */
  P.openHeroStage = function (id, look, x, y, w, h) {
    const g = this.g, Y = this.YY, pressed = this.isPressed('profile-card');
    const accent = this.vibrantAccent(look.shirt, C.gold);
    const prog = this.enterProgress(0, .20);
    const slideX = (1 - prog) * -10 * this.enterDir;
    const dy = pressed ? 1 : 0;

    g.save();
    g.globalAlpha *= .82 + .18 * prog;
    g.translate(slideX, 0);

    // 人物背后低饱和角色纹章与环境聚光
    const cx = x + w * .50;
    const floorY = y + h - 46 + dy;

    g.save();
    g.globalAlpha *= .11;
    Y.CharacterArt.emblem(g, Y.CharacterArt.profile(look).motif, cx, y + h * .34, Math.min(w, h) * .36, accent);
    g.restore();

    // 地面透视羽球发球区边线（无框开放舞台感，贴合球场视觉资产）
    g.save();
    const trapTopW = w * .52, trapBotW = w * .90;
    const fy0 = floorY - 12, fy1 = floorY + 14;
    const floorGlow = g.createRadialGradient(cx, floorY, 4, cx, floorY, w * .52);
    floorGlow.addColorStop(0, this.alpha(accent, pressed ? .36 : .22));
    floorGlow.addColorStop(.55, this.alpha(C.gold, pressed ? .12 : .06));
    floorGlow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = floorGlow;
    g.beginPath();
    g.ellipse(cx, floorY, w * .50, 22, 0, 0, TAU);
    g.fill();

    // 透视球场白线与边线刻度
    g.strokeStyle = this.alpha(pressed ? C.goldHi : '#d9eeff', pressed ? .46 : .22);
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(cx - trapTopW * .5, fy0);
    g.lineTo(cx + trapTopW * .5, fy0);
    g.lineTo(cx + trapBotW * .5, fy1);
    g.lineTo(cx - trapBotW * .5, fy1);
    g.closePath();
    g.stroke();
    // 中线 T 字标线
    g.strokeStyle = this.alpha(C.gold, pressed ? .55 : .28);
    g.beginPath();
    g.moveTo(cx, fy0); g.lineTo(cx, fy1);
    g.stroke();
    g.restore();

    // 轻盈飘动的球馆光尘（克制、不遮挡人物面部）
    for (let i = 0; i < 5; i++) {
      const mx = x + w * (.12 + ((i * 39 + this.now * 3.0) % 76) / 100);
      const my = y + h * (.14 + ((i * 23) % 48) / 100) + Math.sin(this.now * 1.4 + i) * 3;
      this.circle(mx, my, i % 2 ? 1.1 : 1.5, this.alpha(C.goldHi, .16 + (i % 3) * .06));
    }

    // 全身角色立绘（直接站立于球场地面，无卡片裁剪限制）
    this.homeFigure(id, x + 4, y + 6 + dy, w - 8, Math.max(90, floorY - y + 4));

    // 左上悬浮角色定位与「换人」操作提示（纯轻线与排版，无沉重胶囊盒）
    const role = Y.characterRole(id);
    const roleW = this.measure(role, 10.5, 800);
    this.circle(x + 6, y + 12 + dy, 3.2, accent, this.alpha(C.goldHi, .45), .7);
    this.text(role, x + 14, y + 12.5 + dy, 10.5, C.sub, 800, 'left');
    // 斜杠 + 换人提示
    const swX = x + 14 + roleW + 10;
    g.save();
    g.strokeStyle = 'rgba(176,216,246,.32)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(swX - 3, y + 7 + dy); g.lineTo(swX - 6, y + 18 + dy); g.stroke();
    g.restore();
    this.text('换人', swX + 2, y + 12.5 + dy, 10.5, pressed ? '#ffffff' : C.goldHi, 800, 'left');
    this.icon('next', swX + this.measure('换人', 10.5, 800) + 8, y + 12 + dy, 8.5, C.gold);

    // 底部开放式角色铭牌（左右柔和羽化承托，无硬矩形边线，直接融入球场）
    const ny = y + h - 44 + dy;
    const baseShade = g.createLinearGradient(x, 0, x + w, 0);
    baseShade.addColorStop(0, 'rgba(6,13,24,.78)');
    baseShade.addColorStop(.72, 'rgba(6,13,24,.56)');
    baseShade.addColorStop(1, 'rgba(6,13,24,0)');
    g.fillStyle = baseShade;
    g.fillRect(x, ny, w, 46);
    // 顶部细微球场底线
    this.rect(x + 2, ny, w * .86, 1, this.grad(x + 2, 0, x + w * .88, 0, [
      [0, this.alpha(accent, .62)], [.55, 'rgba(154,205,240,.18)'], [1, 'rgba(154,205,240,0)'],
    ]), 0);

    // 斜切角色主题色标 + 大号角色名
    g.save();
    g.fillStyle = this.grad(x + 2, ny + 6, x + 2, ny + 26, [[0, C.goldHi], [1, accent]]);
    g.beginPath();
    g.moveTo(x + 5, ny + 6); g.lineTo(x + 9, ny + 6); g.lineTo(x + 6, ny + 26); g.lineTo(x + 2, ny + 26);
    g.closePath(); g.fill();
    g.restore();
    const kit = Y.Profile.kit(id).filter(Boolean);
    this.text(look.name, x + 15, ny + (kit.length ? 15.5 : 22), 21, C.text, 900, 'left', w - 46);
    let sx = x + 15;
    const sy = ny + 35;
    if (kit.length) {
      kit.forEach((kId) => {
        const sk = Y.SKILLS[kId];
        if (!sk) return;
        const label = sk.short || sk.name;
        const col = sk.color || C.cyan;
        const itemW = 16 + this.measure(label, 10, 700) + 10;
        if (sx + itemW > x + w - 26) return;
        this.circle(sx + 6, sy, 6.5, this.alpha(col, .18), this.alpha(col, .52), .85);
        this.icon(kId, sx + 6, sy, 8.5, col);
        this.text(label, sx + 16, sy + .5, 10, C.sub, 700, 'left');
        sx += itemW;
      });
    }

    // 右侧轻盈跳转箭头
    this.icon('next', x + w - 12, ny + 22, 11, pressed ? '#ffffff' : C.gold);
    g.restore();

    // 命中区严格固定在静止坐标（不随进场动效偏移）
    this.buttons.push({
      id: 'profile-card', label: '出战角色', x, y, w, h,
      onClick: () => { this.app.teamBack = 'menu'; this.app.gearTabTeam = 'gear'; this.app.show('team'); },
    });
  };

  /** 左下赛事下三分之一名牌条（开放式光带，路由至个人资料 / 战绩 / 称号） */
  P.broadcastNameplate = function (id, x, y, w, h) {
    const a = this.app, Y = this.YY, g = this.g, pressed = this.isPressed('cloud-account');
    const prog = this.enterProgress(.04, .20);
    const slideX = (1 - prog) * -8 * this.enterDir;
    const identity = a.account.token ? a.account.user : null;
    const title = Y.AIChallenge.equipped();
    const goal = !title ? a.achievementGoal?.() : null;
    const accent = title ? title.color : C.gold;

    g.save();
    g.globalAlpha *= .82 + .18 * prog;
    g.translate(slideX, 0);
    this.kineticBlade(x, y, w, h, {
      slantL: 0, slantR: 10, accent, pressed, accentWidth: 3, openRight: true,
      top: 'rgba(18,34,54,.84)', mid: 'rgba(11,22,38,.78)', bot: 'rgba(7,15,28,.54)',
      rimAlpha: .52, glowAlpha: .15,
    });
    const dy = pressed ? 1 : 0;
    const ax = x + 26, ay = y + dy + h / 2;
    this.circle(ax, ay, 17.5, null, this.alpha(accent, .42), 1.1);
    this.playerAvatar(identity, id, ax, ay, 14.5);
    const tx = x + 50, tw = w - 82;
    const showGoal = goal && !goal.earned;
    const localNick = this.P.web ? this.P.getStorage?.('yuyue.web.nickname') : '';
    this.text(a.account.cachedUser?.nickname || localNick || '个人资料', tx, title || showGoal ? ay - 8 : ay, 13, C.text, 800, 'left', tw);
    if (title) {
      this.circle(tx + 3, ay + 9, 2.4, title.color);
      this.text(title.name, tx + 9, ay + 9.5, 10, title.color, 700, 'left', tw - 9);
    } else if (showGoal) {
      this.circle(tx + 3, ay + 9, 2.4, C.cyan);
      this.text('目标 · ' + (goal.name || goal.title || ''), tx + 9, ay + 9.5, 10, C.cyan, 700, 'left', tw - 9);
    }
    this.icon('next', x + w - 18, ay, 10.5, this.alpha(accent, .88));
    g.restore();

    this.buttons.push({ id: 'cloud-account', label: '个人资料', x, y, w, h, onClick: () => a.show('account') });
  };

  P.battleBlade = function (x, y, w, h) {
    const g = this.g, pressed = this.isPressed('battle'), accent = '#badbe9';
    const cy = y + (pressed ? 1 : 0), entry = this.enterProgress(.035, .22);
    g.save();
    g.translate((1 - entry) * 8 * this.enterDir, 0);
    this.kineticBlade(x, y, w, h, {
      slantL: 5, accent, pressed, accentWidth: 2,
      top: '#2b465b', mid: '#1e3449', bot: '#142639', rimAlpha: .42, glowAlpha: .10,
    });
    g.save();
    this.bladePath(x + 1, cy + 1, w - 2, h - 2, 5, 0); g.clip();
    const markX = x + w * .73, markY = cy + h * .32;
    g.save();
    g.translate(markX, markY); g.rotate(-.29);
    g.strokeStyle = 'rgba(190,225,239,.27)'; g.lineWidth = 1.1;
    g.strokeRect(-w * .31, -h * .24, w * .66, h * .52);
    g.strokeRect(-w * .27, -h * .24, w * .58, h * .52);
    g.beginPath(); g.moveTo(-w * .31, 0); g.lineTo(w * .35, 0);
    g.moveTo(0, 0); g.lineTo(0, h * .28); g.stroke(); g.restore();
    const drift = this.P.web?.reducedMotion?.() ? 0 : Math.sin(this.now * 1.6) * 1.4;
    this.shuttle(markX, markY + drift, Math.min(w * .26, h * .46), 1);
    g.fillStyle = this.grad(0, cy + h * .38, 0, cy + h, [[0, 'rgba(15,30,45,0)'], [.66, 'rgba(15,30,45,.75)'], [1, '#102132']]);
    g.fillRect(x, cy + h * .38, w, h * .62);
    g.restore();
    const tx = x + 15, titleY = cy + h - 36;
    this.text('自由对战', tx, titleY, 21, C.text, 850, 'left', w - 50);
    this.icon('next', x + w - 17, titleY, 12, accent);
    g.restore();
    this.buttons.push({ id: 'battle', label: '自由对战', x, y, w, h, onClick: () => this.app.show('battle') });
  };

  /** Tier 3 左翼：联机对决（冰青色开放光带 + 轻量实时信号波纹，零图标遮挡） */
  P.friendBlade = function (x, y, w, h) {
    const a = this.app, g = this.g, pressed = this.isPressed('friend'), color = '#9dd4de';
    const prog = this.enterProgress(.07, .20);
    const slideX = (1 - prog) * 12 * this.enterDir;
    const dy = pressed ? 1 : 0;

    g.save();
    g.globalAlpha *= .82 + .18 * prog;
    g.translate(slideX, 0);

    const pts = this.kineticBlade(x, y, w, h, {
      slantL: 8, slantR: 6, accent: color, pressed, accentWidth: 3.2, openRight: true,
      top: 'rgba(30,54,77,.97)', mid: 'rgba(21,39,58,.94)', bot: 'rgba(8,18,32,.56)',
      rimAlpha: .62, glowAlpha: .18,
    });

    // 内部视觉资产：右下双场信号波纹（轻柔呼吸）+ 低调双人标识（与右上箭头完全错开）
    g.save();
    this.bladePath(x, y + dy, w, h, 8, 6);
    g.clip();
    const ox = x + w - 40, oy = y + dy + h * .58;
    for (let i = 0; i < 3; i++) {
      const k = (this.now * .36 + i / 3) % 1;
      g.strokeStyle = this.alpha(color, (1 - k) * .25);
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(ox, oy, 10 + k * Math.min(w * .32, h * .60), Math.PI * .78, Math.PI * 1.50);
      g.stroke();
    }
    g.globalAlpha = .24;
    this.icon('users', ox - 4, oy, Math.min(28, h * .34), color);
    g.restore();

    const tx = pts.tl + 13, tw = w - (tx - x) - 34;
    const booking = a.bookings.current();
    const soon=booking && (booking.code || (booking.opponent && booking.at-a.bookings.now()<=300000));
    this.text(soon?(booking.code?'进入约球房间':'约球即将开赛'):'联机对决', tx, y + dy + h / 2 - (booking ? 8 : 0), h < 70 ? 16.5 : 18, C.text, 900, 'left', tw);
    if (booking) this.text(booking.code ? '约球房间 ' + booking.code : '约球 · ' + require('./bookings').label(booking, a.bookings.now()),
      tx, y + dy + h / 2 + 12, 11, C.goldHi, 750, 'left', tw);
    this.icon('next', x + w - 14, y + dy + h / 2, 9, C.cyan);

    g.restore();
    const invite=!booking && !a.guideCue && a.net.configured();
    const inviteW=invite?Math.min(84,w*.39):0;
    this.buttons.push({ id: 'friend', label: '联机对决', x, y, w:w-inviteW, h,
      onClick: () => soon?a.bookings.enter('mine'):a.show('friend') });
    if(invite)this.button('quick-invite','约好友',x+w-inviteW,y+(h-38)/2,inviteW,38,()=>a.hostOnline(),{size:12,color:C.cyan});
  };

  /** Tier 3 右翼：器械库（无图标盒子，真实装备球拍直接悬浮陈列于穿线网纹之上） */
  P.armoryBlade = function (x, y, w, h, charId) {
    const a = this.app, Y = this.YY, g = this.g, pressed = this.isPressed('armory'), color = C.gold;
    const gear = Y.Profile.gear(charId), racket = Y.gear(gear.racket);
    const prog = this.enterProgress(.09, .20);
    const slideX = (1 - prog) * 12 * this.enterDir;
    const dy = pressed ? 1 : 0;

    g.save();
    g.globalAlpha *= .82 + .18 * prog;
    g.translate(slideX, 0);

    const pts = this.kineticBlade(x, y, w, h, {
      slantL: 6, slantR: 0, accent: color, pressed, accentWidth: 3.2, openRight: true,
      top: 'rgba(41,57,73,.96)', mid: 'rgba(22,36,51,.92)', bot: 'rgba(10,19,32,.56)',
      rimAlpha: .62, glowAlpha: .18,
    });

    // 内部视觉资产：斜织球线网格 + 裸装实时球拍展品直接悬浮右侧
    g.save();
    this.bladePath(x, y + dy, w, h, 6, 0);
    g.clip();
    g.strokeStyle = this.alpha(color, .10);
    g.lineWidth = .9;
    g.save();
    g.translate(x + w - 34, y + dy + h * .56);
    g.rotate(-.38);
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo(i * 9, -34); g.lineTo(i * 9, 34); g.stroke();
      g.beginPath(); g.moveTo(-34, i * 9); g.lineTo(34, i * 9); g.stroke();
    }
    g.restore();

    // 悬浮球拍美术资产（摆脱方框束缚，轻柔微浮）
    const rSize = Math.min(h - 10, 64);
    const rx = x + w - rSize - 18, ry = y + dy + (h - rSize) / 2 + 2 + Math.sin(this.now * 1.9 + 1) * 1.6;
    this.gearThumb(racket, rx, ry, rSize, rSize, { bare: true, pad: 1 });
    g.restore();

    const tx = pts.tl + 13, tw = Math.max(70, w - (tx - x) - Math.min(h, 64) - 8);
    this.text('器械库', tx, y + dy + h / 2, h < 70 ? 16.5 : 18, C.text, 900, 'left', tw);
    this.icon('next', x + w - 12, y + dy + h / 2, 9, color);

    g.restore();
    this.buttons.push({ id: 'armory', label: '器械库', x, y, w, h, onClick: () => a.openArmory(null, 'menu') });
  };
};
