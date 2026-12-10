'use strict';

const { spirit } = require('./guide-art');
const { T } = require('./ui-guide-theme');

module.exports = function install(UI) {
  UI.prototype.guideMatchSheet = function (x, y, w, h) {
    const a = this.app, Y = this.YY, g = this.g;
    const ids = a.guideRivals(), selected = ids.includes(a.guideOpponent) ? a.guideOpponent : null;
    const pad = 18, gap = 10, left = x + pad, inner = w - pad * 2, footer = y + h - 52;
    this.guidePanel(x, y, w, h, { accent: T.gold, glowAlpha: .13, spine: true });
    const complete = a.guideState.matchComplete;
    this.chip((complete ? '入门实战已完成' : '最后一课') + '  /  简单 AI · 7 分制', left, y + 22, complete ? T.green : T.gold, { size: 11.5, h: 20, icon: complete ? 'check' : null });
    this.text(complete ? '再约一位球友切磋' : '挑一位球友，打一场', left + 2, y + 52, 25, T.text, 900, 'left', inner - 236);
    this.rect(left, y + 68, Math.min(46, inner * .2), 2, this.grad(left, 0, left + 46, 0, [[0, T.gold], [1, this.alpha(T.gold, 0)]]), 1);
    this.button('guide-review-pole', '复习长拍', x + w - pad - 216, y + 17, 100, 34,
      () => a.startLesson('longRacket', a.guideState.steps.longRacket || 0, false, true), { icon: 'shensuo', size: 13, radius: 6 });
    this.button('guide-all-rivals', '全部球友', x + w - pad - 108, y + 17, 108, 34, () => this.openCharacterPicker({
      title: '选择实战对手', subtitle: '简单 AI · 7 分制', value: selected || ids[0], exclude: a.myChar(), skillMode: '2d', showLoadout: false,
      onConfirm: id => { a.guideOpponent = id; Y.CharacterSprites?.load(id, ['portrait']); },
    }), { icon: 'users', size: 13, radius: 6 });
    const top = y + 78, cw = (inner - 2 * gap) / 3, ch = footer - 13 - top;
    ids.forEach((id, i) => {
      const bx = left + i * (cw + gap), on = id === selected, look = Y.lookOf(id);
      const style = Y.AI_STYLES[id], caption = top + ch - 43, pad = 8;
      // 对手卡底（渐变、角色色光晕、迷你球场线、名牌带、已选徽标）烘进离屏层；
      // 角色立绘有待机动画，留在逐帧绘制里
      const card = this.guideLayer('rival:' + id + ':' + on, cw + pad * 2, ch + pad * 2, () => {
        const px = pad, py = pad, c = this.g, artH = ch - 40;
        this.rect(px + 1, py + 4, cw, ch, 'rgba(2,6,14,.36)', 8);
        this.rect(px, py, cw, ch, this.grad(px, py, px + cw * .6, py + ch, [
          [0, on ? '#2c4d6c' : '#223c57'], [.55, '#15283d'], [1, '#0b1828'],
        ]), 8, on ? T.gold : 'rgba(154,205,240,.2)', on ? 2 : 1);
        c.save(); this.YY.rr(c, px + 2, py + 2, cw - 4, ch - 4, 6); c.clip();
        const halo = c.createRadialGradient(px + cw * .57, py + artH * .57, 0, px + cw * .57, py + artH * .57, artH * .71);
        halo.addColorStop(0, this.alpha(look.shirt, .5)); halo.addColorStop(1, 'rgba(19,60,57,0)');
        c.fillStyle = halo; c.fillRect(px, py, cw, artH);
        // 卡片内的迷你球场线，把角色放回场地语境
        c.strokeStyle = 'rgba(186,226,255,.13)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(px + cw * .06, py + artH); c.lineTo(px + cw * .44, py + 12); c.lineTo(px + cw * .82, py + 12); c.lineTo(px + cw * .98, py + artH); c.stroke();
        c.strokeStyle = this.alpha(T.gold, .2);
        c.beginPath(); c.moveTo(px + cw * .63, py + 12); c.lineTo(px + cw * .63, py + artH); c.stroke();
        this.rect(px, py + ch - 43, cw, 43, on ? 'rgba(255,207,118,.13)' : 'rgba(8,17,30,.6)', 0);
        this.rect(px, py + ch - 43, cw, 1, on ? this.alpha(T.gold, .7) : 'rgba(154,205,240,.2)', 0);
        if (on) {
          this.rect(px + 8, py + 8, 53, 20, this.grad(px + 8, py + 8, px + 8, py + 28, [[0, T.goldHi], [1, T.gold]]), 4);
          this.icon('check', px + 19, py + 18, 10, '#2a1c08');
          this.text('已选', px + 28, py + 18, 10.5, '#2a1c08', 800);
        }
        c.restore();
      });
      g.drawImage(card, bx - pad, top - pad, cw + pad * 2, ch + pad * 2);
      g.save(); Y.rr(g, bx + 2, top + 2, cw - 4, ch - 4, 6); g.clip();
      this.homeFigure(id, bx + 8, top + 6, cw - 16, ch - 44);
      g.restore();
      this.text(Y.charName(id), bx + 12, caption + 20, 19, on ? T.goldHi : T.text, 850, 'left', cw * .49);
      this.text(style?.name || Y.characterRole(id), bx + cw - 11, caption + 22, 12, on ? T.gold : T.dim, 650, 'right', cw * .47);
      this.buttons.push({ id: 'guide-rival-' + id, label: '选择' + Y.charName(id), x: bx, y: top, w: cw, h: ch, onClick: () => { a.guideOpponent = id; } });
    });
    const bw = Math.min(190, inner * .31), textW = inner - bw - 62;
    // 教练提示：象牙纸便签条，与引导气泡同一套语言
    this.rect(left + 1, footer + 3, textW + 46, 44, 'rgba(2,6,14,.36)', 9);
    this.rect(left, footer, textW + 46, 44, this.grad(left, footer, left, footer + 44, [[0, T.paper], [1, T.paperLo]]), 9, this.alpha(T.paperEdge, .9), 1.1);
    this.rect(left + 1.5, footer + 9, 3, 26, this.grad(left, footer + 9, left, footer + 35, [[0, T.goldHi], [1, T.gold]]), 1.5);
    spirit(g, left + 24, footer + 24, 38, this.now, selected ? 'happy' : 'ready');
    const hint = selected ? '对阵' + Y.charName(selected) + '，' + (Y.AI_STYLES[selected]?.weakness || '先站稳，再找出拍时机') + '。' : '点选对手，带上自己的角色和技能开球。';
    this.fitWrap(hint, left + 48, footer + 11, textW - 10, 24, T.paperInk, { size: 13, min: 11.5, weight: 700, lead: 1.18 });
    this.button('guide-play-match', selected ? '和' + Y.charName(selected) + '开球' : '请先选对手', x + w - pad - bw, footer + 2, bw, 40,
      () => a.startAcademyMatch('courtGuide', selected), { primary: !!selected, disabled: !selected, icon: 'play', size: 15, radius: 7 });
  };
};
