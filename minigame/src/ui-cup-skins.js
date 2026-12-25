'use strict';
const { tournamentSkins, tournamentRewards, status, skinsFor } = require('./skin-catalog');

module.exports = function installCupSkins(UI, C, PAD) {
  const P = UI.prototype;

  P.openCupSkins = function () {
    const a = this.app;
    this.cupSkinsWatch ||= {};
    for (const skin of tournamentSkins()) {
      if (!this.cupSkinsWatch[skin.art]) {
        this.cupSkinsWatch[skin.art] = true;
        this.YY.CharacterSprites?.watch(skin.art, 'portrait', () => a.requestDraw());
        this.YY.CharacterSprites?.watch(skin.art, 'avatar', () => a.requestDraw());
      }
      this.YY.CharacterSprites?.load(skin.art, ['portrait', 'avatar']).then(() => a.requestDraw()).catch(() => {});
    }
    a.showDetail('cupSkins');
  };

  P.claimCupSkin = function (skin) {
    if (skin?.reward === 'masters') return this.applyLocalSkin(skin, 'claim');
    return false;
  };

  P.cupSkins = function () {
    const a = this.app, Y = this.YY;
    const { skins, ownedCount, ready } = tournamentRewards(a);
    const subtitle = `已收集 ${ownedCount}/${skins.length}` +
      (ready.length ? `  ·  ${ready.length} 款可领取` : ownedCount === skins.length ? '  ·  已集齐' : '  ·  大师难度限定');
    const top = Math.max(60, this.capB + 8);
    const w = Math.min(1040, this.W - PAD * 2), x = (this.W - w) / 2;
    const gap = w < 700 ? 8 : 11, cardW = (w - gap * (skins.length - 1)) / skins.length;
    const tight = cardW < 185, pad = tight ? 8 : 10;
    const innerW = cardW - 2 * pad, font = tight ? 11.5 : 12.5, lead = tight ? 16 : 18;
    const cards = skins.map(skin => {
      const state = status(skin, skinsFor(skin.hero), a), owned = state !== 'locked';
      const claim = ready.some(s => s.id === skin.id), cleared = owned || claim;
      const hero = Y.Profile.charStatus(skin.hero), name = Y.charName(skin.hero);
      const access = hero.source === 'trial' ? name + '限免中' : hero.open ? '已解锁' + name
        : cleared ? '已使用' + name + '参赛' : `${hero.price} 羽印解锁${name}`;
      const goal = cleared ? '已通关大师难度' : `用${name}通关大师难度`;
      const steps = [access, goal].map(text => this.lines(text, innerW - 29, font, 700));
      return { skin, name, state, owned, claim, cleared, hero, steps };
    });

    // Reserve the full measured conditions and a separate touch target before sizing the art.
    const rows = [0, 1].map(i => Math.max(...cards.map(c => c.steps[i].length)));
    const condH = 36 + (rows[0] + rows[1]) * lead;
    const titleH = tight ? 34 : 38, btnH = 36;
    const fixedH = pad + titleH + condH + 8 + btnH + 10;
    const available = this.H - top - 12, ruleH = 46;
    const fits = available >= fixedH + 110 + ruleH + 4;
    const cardH = Math.max(fixedH + 102, Math.min(440, available - 4 - (fits ? ruleH : 0)));
    const contentH = cardH + ruleH + 4, viewH = Math.min(available, contentH);
    const y = top + (available - viewH) / 2;
    const scrollable = contentH > viewH + 1;
    this.header('锦标赛限定皮肤', subtitle, () => a.back('tournament'), 'back', scrollable ? 118 : 0);

    this.scrollArea('cup-skins', x, y, w, viewH, contentH, sy => {
      // Fold the portrait space first, keeping faces visible as the rule strip slides in.
      const fold = Math.min(y - sy, cardH - fixedH - 84);
      const cy = sy + 2 + fold, h = cardH - fold;
      const stageH = h - fixedH, btnY = cy + h - btnH - 10;
      const condY = btnY - 8 - condH;
      cards.forEach((card, idx) => {
        const { skin, name, owned, claim, cleared, hero, steps } = card;
        const cx = x + idx * (cardW + gap), left = cx + pad;
        const accent = claim ? C.goldHi : skin.accent;
        const fill = this.grad(cx, cy, cx, cy + h, [[0, claim ? '#433620' : '#1b334a'], [.58, '#142940'], [1, '#0c1828']]);
        this.rect(cx, cy, cardW, h, fill, 13, this.alpha(accent, claim ? .95 : owned ? .62 : .38), claim ? 1.8 : 1);
        this.rect(cx + 18, cy + 1, cardW - 36, 2.5, accent, 1.2);
        this.cupSkinPortrait(card, left, cy + pad, innerW, stageH);
        const titleY = condY - titleH / 2;
        this.text(skin.name, left + 2, titleY, tight ? 15 : 17, claim ? C.goldHi : C.text, 900, 'left', innerW - 40);
        this.text(name, left + innerW - 2, titleY, 12, skin.accent, 800, 'right', 36);

        this.rect(left, condY, innerW, condH, 'rgba(7,17,30,.72)', 8, C.hair);
        this.icon('trophy', left + 14, condY + 15, 12, C.goldHi);
        this.text('获取条件', left + 25, condY + 15, font, C.goldHi, 800);
        const progress = cleared ? 2 : hero.open ? 1 : 0;
        this.text(progress + '/2', left + innerW - 9, condY + 15, 11, cleared ? C.green : C.sub, 750, 'right');
        steps.forEach((lines, i) => {
          const done = i < progress;
          const rowY = condY + 28 + (i ? rows[0] * lead + 3 : 0) + lead / 2;
          this.icon(done ? 'check' : i ? 'star' : 'lock', left + 14, rowY, 11, done ? C.green : i ? C.cyan : C.orange);
          lines.forEach((line, j) => this.text(line, left + 25, rowY + j * lead, font, done ? '#a8f0c8' : C.text, 700));
        });

        const label = claim ? '立即领取' : owned ? '去衣橱' : hero.open ? '挑战大师赛' : '解锁' + name;
        const icon = claim ? 'star' : owned ? 'shirt' : hero.open ? 'trophy' : 'lock';
        this.button('cup-skin-cta-' + skin.id, label, left, btnY, innerW, btnH, () => {
          if (claim) return this.claimCupSkin(skin);
          if (owned) return this.openWardrobe(skin.hero, skin.id);
          if (!hero.open) return this.promptUnlockCharacter(skin.hero, { onUnlocked: () => a.requestDraw() });
          if (a.guideState?.required) return a.P.toast('请先完成或跳过新手教程');
          if (!Y.Profile.d.tournament.run) {
            a.cupSeries = 'masters';
            a.cupHero = skin.hero;
          } else a.P.toast('请先完成当前赛事，再报名大师赛');
          a.openTournament();
        }, { primary: claim, icon, size: 13, radius: 9 });
      });
      const ruleY = cy + h + 10;
      this.rect(x, ruleY, w, 36, '#102439', 9, C.hair);
      this.icon('trophy', x + 19, ruleY + 18, 15, C.goldHi);
      this.text('大师难度', x + 34, ruleY + 18, 12.5, C.goldHi, 850);
      this.text('用对应角色通关羽冠试炼，或在其他任一赛制夺冠，即可免费领取该角色的皮肤。', x + 101, ruleY + 18, 12, C.text, 650, 'left', w - 112);
    }, { fade: false });

    if (scrollable) {
      const more = this.scroll['cup-skins'] < contentH - viewH - 1;
      const hint = more ? '上滑看说明' : '下滑收起';
      this.text(hint, this.capL - 7, 28, 12, C.cyan, 750, 'right');
      this.g.save();
      this.g.translate(this.capL - 19 - this.measure(hint, 12, 750), 28);
      if (!more) this.g.rotate(Math.PI);
      this.icon('up', 0, 0, 12, C.cyan);
      this.g.restore();
    }
  };

  P.cupSkinPortrait = function ({ skin, state, owned, claim }, x, y, w, h) {
    const Y = this.YY, g = this.g, accent = skin.accent;
    const cx = x + w / 2, cy = y + h * .52, r = Math.min(w, h) * .44;
    const fill = this.grad(x, y, x, y + h, [[0, this.alpha(accent, .22)], [1, '#09182a']]);
    this.rect(x, y, w, h, fill, 9, this.alpha(accent, .28));
    g.save();
    Y.rr(g, x, y, w, h, 9);
    g.clip();
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
    glow.addColorStop(0, this.alpha(accent, .4));
    glow.addColorStop(1, this.alpha(accent, 0));
    this.circle(cx, cy, r * 1.4, glow);
    this.circle(cx, cy, r, null, this.alpha(accent, .23), 1);
    this.circle(cx, cy, r * .86, null, this.alpha(accent, .13), 1);
    const img = Y.CharacterSprites?.image(skin.art, 'portrait') || Y.CharacterSprites?.image(skin.art, 'avatar');
    if (img) {
      const scale = Math.min((w - 10) / img.width, (h - 6) / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      g.drawImage(img, cx - dw / 2, y + h - dh - 2, dw, dh);
    } else {
      const size = Math.min(w * .72, h * .88);
      this.portrait(skin.hero, cx - size / 2, cy - size / 2, size);
    }
    g.restore();
    const label = claim ? '可领取' : state === 'worn' ? '已穿戴' : owned ? '已拥有' : '未达成';
    const color = claim ? C.goldHi : state === 'worn' ? C.cyan : owned ? C.green : C.sub;
    this.chip(label, x + 6, y + 16, color, { size: 10.5, h: 19, fill: '#081525e6' });
  };
};
