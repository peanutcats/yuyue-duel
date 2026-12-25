'use strict';

module.exports = function installCelebration(UI, C) {
  const P = UI.prototype;

  P.openSkinCelebration = function (skin, opt = {}) {
    if (!skin) return;
    const a = this.app, Y = this.YY;
    const hero = skin.hero || 'dingding';
    const heroName = Y.charName(hero);
    const sourceText = skin.reward === 'masters' ? '锦标赛 · 大师难度限定'
      : skin.reward === 'checkin7' ? '七日签到限定'
      : skin.reward === 'season' ? '排位赛季限定'
      : '限定外观';
    Y.CharacterSprites?.load(skin.art, ['portrait', 'avatar']).then(() => a.requestDraw()).catch(() => {});
    Y.Audio?.menu('reward');
    this.P.vibrate?.('medium');
    this.rewardCelebration = {
      kind: 'skin',
      id: skin.id,
      hero,
      heroName,
      name: skin.name,
      art: skin.art,
      accent: skin.accent || C.cyan,
      sourceText: opt.sourceText || sourceText,
      at: this.now,
      onClose: opt.onClose || null,
    };
    a.requestDraw();
  };

  P.openCharCelebration = function (charId, opt = {}) {
    const a = this.app, Y = this.YY;
    const ch = Y.char?.(charId);
    if (!ch) return;
    const role = Y.characterRole ? Y.characterRole(charId) : '';
    const skillNames = [ch.passive, ...(ch.acts || [])]
      .map(sid => Y.SKILLS?.[sid]?.name)
      .filter(Boolean);
    Y.CharacterSprites?.load(charId, ['portrait', 'avatar']).then(() => a.requestDraw()).catch(() => {});
    Y.Audio?.menu('reward');
    this.P.vibrate?.('medium');
    this.rewardCelebration = {
      kind: 'char',
      id: charId,
      hero: charId,
      heroName: ch.name,
      name: ch.name,
      art: charId,
      accent: ch.color || C.goldHi,
      role,
      motto: ch.tag || ch.title || '已加入你的球员阵容',
      skillNames,
      sourceText: opt.sourceText || '羽印兑换 · 永久解锁',
      at: this.now,
      onClose: opt.onClose || null,
    };
    a.requestDraw();
  };

  P.closeCelebration = function () {
    const cel = this.rewardCelebration;
    this.rewardCelebration = null;
    cel?.onClose?.();
    this.app.requestDraw();
  };

  P.drawCelebration = function () {
    const cel = this.rewardCelebration;
    if (!cel) return;
    const g = this.g, Y = this.YY;
    const t = Math.max(0, this.now - cel.at);
    const enter = Math.min(1, t / 0.42);
    const easeOut = 1 - Math.pow(1 - enter, 3);
    const cx = this.W / 2, cy = this.H / 2;
    const accent = cel.accent || C.goldHi;
    const isSkin = cel.kind === 'skin';

    // Block clicks behind overlay
    this.buttons = [{ id: 'cel-block', x: 0, y: 0, w: this.W, h: this.H, onClick: () => {} }];
    this.regions = [];

    // Full-screen atmospheric backdrop
    g.save();
    g.fillStyle = `rgba(5,12,24,${(0.88 * Math.min(1, t / 0.2)).toFixed(3)})`;
    g.fillRect(0, 0, this.W, this.H);

    // Rotating radial light rays
    g.save();
    g.translate(cx, cy - 12);
    g.rotate(t * 0.22);
    const rayCount = 12;
    const maxR = Math.hypot(this.W, this.H) * 0.58;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, maxR, ang, ang + Math.PI / rayCount * 0.65);
      g.closePath();
      const rg = g.createRadialGradient(0, 0, 18, 0, 0, maxR);
      rg.addColorStop(0, this.alpha(accent, 0.22 * easeOut));
      rg.addColorStop(0.55, this.alpha(C.goldHi, 0.08 * easeOut));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fill();
    }
    g.restore();

    // Expanding entry shockwave ring
    if (t < 0.75) {
      const p = t / 0.75;
      const ringR = 40 + p * Math.min(this.W, this.H) * 0.46;
      g.beginPath();
      g.arc(cx, cy - 12, ringR, 0, Math.PI * 2);
      g.strokeStyle = this.alpha(accent, (1 - p) * 0.65);
      g.lineWidth = 3 * (1 - p) + 0.8;
      g.stroke();
    }

    // Floating sparkle particles
    for (let i = 0; i < 20; i++) {
      const seed = i * 1.6180339;
      const px = cx + Math.sin(seed * 7.3 + t * (0.6 + (i % 4) * 0.15)) * (this.W * 0.34);
      const py = cy + Math.cos(seed * 5.1 - t * (0.5 + (i % 3) * 0.18)) * (this.H * 0.34);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.6 + seed * 4));
      const r = 1.6 + (i % 3) * 1.1;
      g.fillStyle = this.alpha(i % 2 ? C.goldHi : accent, tw * 0.78 * easeOut);
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }

    // Center showcase card
    const cardW = Math.min(480, this.W - 44);
    const cardH = Math.min(350, this.H - 34);
    const scale = 0.86 + 0.14 * easeOut;

    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    g.translate(-cx, -cy);

    const x = cx - cardW / 2, y = cy - cardH / 2;
    const bg = this.grad(x, y, x, y + cardH, [[0, '#1e3852'], [0.55, '#122439'], [1, '#091422']]);
    this.rect(x, y, cardW, cardH, bg, 18, this.alpha(accent, 0.85), 2);
    this.rect(x + 28, y + 1, cardW - 56, 3, this.grad(x + 28, 0, x + cardW - 28, 0, [[0, 'rgba(255,255,255,0)'], [0.5, C.goldHi], [1, 'rgba(255,255,255,0)']]), 1.5);

    // Top celebration header badge
    const badgeLabel = isSkin ? '✦ 恭喜获得限定皮肤 ✦' : '✦ 新球员解锁成功 ✦';
    this.text(badgeLabel, cx, y + 26, 15, C.goldHi, 900, 'center');

    // Split layout: Left portrait stage, Right info & badges
    const pad = 18;
    const stageW = Math.round(cardW * 0.42);
    const stageH = cardH - 118;
    const sx = x + pad, sy = y + 48;
    const stageGrad = this.grad(sx, sy, sx, sy + stageH, [[0, this.alpha(accent, 0.28)], [1, 'rgba(8,18,32,0.92)']]);
    this.rect(sx, sy, stageW, stageH, stageGrad, 14, this.alpha(accent, 0.55), 1.3);

    // Portrait glow + gentle float
    const floatY = Math.sin(t * 2.4) * 3.5;
    const pg = g.createRadialGradient(sx + stageW / 2, sy + stageH * 0.52, 8, sx + stageW / 2, sy + stageH * 0.52, stageW * 0.65);
    pg.addColorStop(0, this.alpha(accent, 0.42));
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pg;
    g.fillRect(sx, sy, stageW, stageH);

    const artImg = Y.CharacterSprites?.image(cel.art, 'portrait') || Y.CharacterSprites?.image(cel.art, 'avatar');
    g.save();
    Y.rr(g, sx + 1, sy + 1, stageW - 2, stageH - 2, 13);
    g.clip();
    if (artImg) {
      const iw = artImg.width || 1, ih = artImg.height || 1;
      const sc = Math.min((stageW - 10) / iw, (stageH - 8) / ih);
      const dw = iw * sc, dh = ih * sc;
      g.drawImage(artImg, sx + (stageW - dw) / 2, sy + stageH - dh - 2 + floatY, dw, dh);
    } else {
      const ps = Math.min(stageW * 0.78, stageH * 0.86);
      this.portrait(cel.hero, sx + (stageW - ps) / 2, sy + (stageH - ps) / 2 + floatY, ps);
    }
    g.restore();

    // Right info column
    const rx = sx + stageW + 18, rw = x + cardW - pad - rx;
    let ry = sy + 16;
    // Source chip
    const srcW = Math.min(rw, Math.max(96, this.measure(cel.sourceText, 10.5, 800) + 18));
    this.rect(rx, ry - 10, srcW, 20, this.alpha(accent, 0.2), 10, this.alpha(accent, 0.65), 1);
    this.text(cel.sourceText, rx + srcW / 2, ry + 0.5, 10.5, accent, 800, 'center', srcW - 10);

    ry += 30;
    this.text(cel.name, rx, ry, 23, C.text, 900, 'left', rw);
    ry += 24;
    if (isSkin) {
      this.text(`${cel.heroName} · 专属皮肤`, rx, ry, 13, C.goldHi, 800, 'left', rw);
      ry += 26;
      this.rect(rx, ry, rw, 56, 'rgba(8,19,34,0.72)', 10, 'rgba(154,205,240,0.22)', 1);
      this.icon('check', rx + 16, ry + 20, 13, C.green);
      this.text('已永久加入衣橱并自动穿戴', rx + 30, ry + 20.5, 11.5, '#a8f0c8', 750, 'left', rw - 38);
      this.icon('star', rx + 16, ry + 40, 12, C.goldHi);
      this.text('对局展示专属特效与外观', rx + 30, ry + 40.5, 11, C.sub, 650, 'left', rw - 38);
    } else {
      this.text(cel.role ? `定位：${cel.role}` : '全模式可用球员', rx, ry, 13, accent, 800, 'left', rw);
      ry += 22;
      this.text(cel.motto || '已永久加入你的阵容', rx, ry, 11.5, C.sub, 650, 'left', rw);
      ry += 22;
      if (cel.skillNames?.length) {
        this.text('专属技能', rx, ry, 10.5, C.goldHi, 800, 'left');
        ry += 16;
        const chipW = Math.floor((rw - 6) / 2);
        cel.skillNames.slice(0, 4).forEach((sn, i) => {
          const bx = rx + (i % 2) * (chipW + 6);
          const by = ry + Math.floor(i / 2) * 24;
          this.rect(bx, by, chipW, 20, 'rgba(8,19,34,0.78)', 6, this.alpha(accent, 0.38), 1);
          this.text(sn, bx + chipW / 2, by + 10.5, 10.5, C.text, 700, 'center', chipW - 8);
        });
      }
    }

    // Bottom action buttons
    const btnY = y + cardH - 54;
    const btnH = 38;
    const shareW = Math.round((cardW - pad * 2 - 12) * 0.48);
    const okW = cardW - pad * 2 - 12 - shareW;

    this.button('cel-share', '炫耀分享', x + pad, btnY, shareW, btnH, () => {
      const title = isSkin
        ? `我在《羽跃对决》解锁了限定皮肤「${cel.heroName} · ${cel.name}」！快来一起打球吧！`
        : `我在《羽跃对决》解锁了新球员「${cel.name}」！快来球场一决高下！`;
      this.P.shareReward({ kind: cel.kind, id: cel.id, title });
    }, { primary: true, icon: 'share', size: 13.5, radius: 10 });

    this.button('cel-close', isSkin ? '收下皮肤' : '收入阵容', x + pad + shareW + 12, btnY, okW, btnH, () => {
      this.closeCelebration();
    }, { icon: 'check', size: 13.5, radius: 10 });

    g.restore();
    g.restore();
  };
};
