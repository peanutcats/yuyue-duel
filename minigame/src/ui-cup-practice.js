'use strict';

// 备战与秘典共用同一块流派面板。预览不修改本届选择，确认后才写入存档。
module.exports = function install(UI, C) {
  const P = UI.prototype;
  P.cupPracticeButton = function (run, x, y, w) {
    const R = this.YY.CupTrial, form = R.practice(run);
    if (!form) return 0;
    const ar = R.archetypes[form.id], width = Math.floor(w * .5);
    this.button('cup-practice', '试招 · ' + ar.short, x + w - width, y, width, 41, () => {
      this.cupPracticePreview = { run, id: form.id, at: this.now };
      this.cupShowUntil = this.now + .45;
      this.app.requestDraw();
    }, { color: form.ready ? C.goldHi : ar.color, icon: ar.icon, size: 13 });
    return width + 7;
  };
  P.cupPracticeModal = function (run) {
    const preview = this.cupPracticePreview;
    if (preview?.run !== run) return;
    const a = this.app, Y = this.YY, R = Y.CupTrial;
    const close = () => { this.cupPracticePreview = null; a.requestDraw(); };
    const { x, y, w, h } = this.cupModal(606, 332, { at: preview.at, accent: R.archetypes[preview.id].color, onScrim: close });
    const px = x + 16, pw = w - 32, locked = !!Y.Tournament.tossOf(run, run.results.length);
    this.text('本场试招', px, y + 23, 18, C.text, 900);
    this.text(locked ? '已锁定 · 达成目标并赢球得额外羽印' : '对局挑战：达成目标并赢球，额外得羽印', px + pw, y + 23, 11, C.sub, 700, 'right', pw - 102);
    this.cupPracticePanel(px, y + 44, pw, h - 96, preview, run);
    const by = y + h - 43, canCast = preview.id !== 'arcane' || R.buildOf(run).skills.length;
    const sel = R.practice(run).id === preview.id;
    this.button('cup-practice-close', '返回', px, by, 82, 32, close, { size: 13 });
    const label = locked ? '已锁定' : !canCast ? '先学一个主动' : sel ? '本场已选' : '选用 · ' + R.forms[preview.id].name;
    this.button('cup-practice-apply', label, px + pw - 152, by, 152, 32, () => {
      if (a.chooseCupPractice(run, preview.id)) close();
    }, { primary: true, disabled: locked || !canCast || sel, size: 13, icon: 'check' });
  };
  P.cupPracticePanel = function (x, y, w, h, preview, run) {
    const Y = this.YY, R = Y.CupTrial, meta = Y.Profile.d.tournament.progress, g = this.g;
    const id = preview.id, ar = R.archetypes[id], art = R.forms[id], progress = R.mastery(meta, id);
    const active = run ? R.practice(run) : null, form = run ? R.practice(run, id) : null;
    const still = !!this.P.web?.reducedMotion?.();
    const gap = 7, sw = (w - 4 * gap) / 5, sh = Math.min(60, Math.floor(h * .24));

    R.intents.forEach((key, i) => {
      const a0 = R.archetypes[key], sx = x + i * (sw + gap), sel = id === key, level = R.mastery(meta, key).level;
      const bg = sel
        ? this.grad(sx, y, sx + sw * .7, y + sh, [[0, this.alpha(a0.color, .28)], [1, 'rgba(11,22,36,.92)']])
        : this.grad(sx, y, sx, y + sh, [[0, 'rgba(16,30,46,.86)'], [1, 'rgba(7,15,26,.90)']]);
      this.rect(sx, y, sw, sh, bg, 8, sel ? a0.color : 'rgba(154,205,240,.18)', sel ? 1.65 : 1);
      if (sel) {
        this.rect(sx + 6, y + 1, sw - 12, 2, this.grad(sx + 6, 0, sx + sw - 6, 0, [[0, a0.color], [1, this.alpha(a0.color, .2)]]), 1);
        if (!still) this.inkSheen(sx, y, sw, sh, { radius: 8, period: 4.4, alpha: .14 });
      }
      const cy0 = y + sh * .39;
      this.circle(sx + sw / 2 - 17, cy0, 10.5, this.alpha(a0.color, sel ? .24 : .12), this.alpha(a0.color, sel ? .65 : .30), .9);
      this.icon(a0.icon, sx + sw / 2 - 17, cy0, 12.5, a0.color);
      this.text(a0.short, sx + sw / 2 + 9, cy0 + .4, 12.5, sel ? C.text : a0.color, 850, 'center');
      if (active?.id === key) {
        this.circle(sx + sw - 11, y + 11, 6, C.goldHi);
        this.icon('check', sx + sw - 11, y + 11.3, 8, '#3a2a10');
      }
      for (let k = 0; k < 3; k++) {
        const bx0 = sx + sw / 2 - 19 + 13 * k, lit = k < level;
        this.rect(bx0, y + sh * .74, 11, 3.6, lit ? this.grad(bx0, 0, bx0 + 11, 0, [[0, C.goldHi], [1, C.gold]]) : 'rgba(154,205,240,.18)', 1.8);
      }
      this.buttons.push({
        id: 'cup-form-' + key, label: a0.name, x: sx, y, w: sw, h: sh, onClick: () => {
          preview.id = key; this.app.requestDraw();
        },
      });
    });

    const by = y + sh + 10, bh = h - sh - 10, lw = Math.floor(w * .56), rx = x + lw + 10, rw = w - lw - 10;
    this.kineticBlade(x, by, lw, bh, { slantL: 4, accent: ar.color, accentWidth: 2.4, top: '#1d3449', bot: '#0b1827' });
    this.kineticBlade(rx, by, rw, bh, { slantL: 4, accent: C.gold, accentWidth: 2.4, top: '#21364a', bot: '#0c1826' });

    // 左侧：试招动作与流派共鸣
    const tx = x + 15, tw = lw - 28;
    const hY = by + Math.max(22, bh * .14);
    this.circle(tx + 12, hY, 12, this.alpha(ar.color, .20), this.alpha(ar.color, .65), 1);
    this.icon(ar.icon, tx + 12, hY, 13, ar.color);
    this.text(art.name, tx + 30, hY, 16, ar.color, 900, 'left', tw - 110);
    const nameW = this.measure(ar.name, 10.5, 800) + 12;
    this.rect(tx + tw - nameW, hY - 9.5, nameW, 19, this.alpha(ar.color, .14), 5, this.alpha(ar.color, .45), .85);
    this.text(ar.name, tx + tw - nameW / 2, hY + .3, 10.5, ar.color, 800, 'center');

    // 怎么完成嵌入式目标卡
    const gBoxY = by + bh * .25, gBoxH = Math.max(46, bh * .31);
    this.rect(tx, gBoxY, tw, gBoxH, 'rgba(6,15,26,.64)', 7, this.alpha(ar.color, .30), .95);
    this.rect(tx + 1, gBoxY + 6, 2.6, gBoxH - 12, ar.color, 1.3);
    const tagW = this.measure('怎么完成', 10, 850) + 12;
    this.rect(tx + 10, gBoxY + 8, tagW, 17, this.alpha(ar.color, .20), 4, this.alpha(ar.color, .55), .85);
    this.text('怎么完成', tx + 10 + tagW / 2, gBoxY + 16.8, 10, ar.color, 850, 'center');
    this.text(art.goal, tx + 16 + tagW, gBoxY + 16.8, 12.5, C.text, 850, 'left', tw - tagW - 22);
    this.text(form ? '在不同回合完成 ' + form.target + ' 次 · 赢球额外 +' + form.marks + ' 羽印' : '在不同回合完成：7分场 2 次 / 15分场 3 次',
      tx + 10, gBoxY + gBoxH - 12, 10.5, C.sub, 650, 'left', tw - 18);

    // 下方奖励与共鸣说明卡片
    const rBoxY = gBoxY + gBoxH + 8, rBoxH = Math.max(38, by + bh - rBoxY - 12);
    const ready = form?.id === id && form.ready;
    const modern = !run || R.kit.current(run);
    this.rect(tx, rBoxY, tw, rBoxH, 'rgba(7,16,28,.54)', 7, this.alpha(ready ? C.goldHi : C.cyan, ready ? .45 : .20), .9);
    const need = modern ? '搭配 2 张「' + ar.short + '」流派卡激活共鸣' : ready ? (form.dual ? '两种流派各 2 张 · 已激活' : '同流派 4 张 · 已激活') : '同流派集齐 4 张，或两种流派各 2 张';
    this.text(need, tx + 10, rBoxY + 13, 10.5, ready ? C.goldHi : C.dim, 750, 'left', tw - 18);
    this.fitWrap(modern ? '共鸣效果：' + R.kit.resonance[id] : '完成后生效：' + art.effect, tx + 10, rBoxY + 26, tw - 18, Math.max(16, rBoxH - 28), ready ? ar.color : C.sub, { size: 11.5, min: 9.5, weight: 750, lead: 1.25 });

    // 右侧：流派累计奖励轨道
    const mx = rx + 14, mw = rw - 28;
    this.text('累计进度 · ' + progress.title, mx, hY, 14.5, C.goldHi, 850, 'left', mw - 72);
    const winTxt = progress.wins + ' 场完成', winW = this.measure(winTxt, 11, 850) + 14;
    this.rect(mx + mw - winW, hY - 9.5, winW, 19, this.alpha(C.gold, .16), 5, this.alpha(C.goldHi, .55), .9);
    this.text(winTxt, mx + mw - winW / 2, hY + .3, 11, C.goldHi, 850, 'center');
    this.text('累计完成并赢球，自动领羽印奖励', mx, by + bh * .29, 10.5, C.sub, 650, 'left', mw);

    const railX = mx + 12;
    const nodeY = i => by + bh * (.46 + i * .20);
    // 纵向连轨
    g.save();
    g.strokeStyle = 'rgba(154,205,240,.22)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(railX, nodeY(0)); g.lineTo(railX, nodeY(R.ranks.length - 1)); g.stroke();
    if (progress.level > 1) {
      g.strokeStyle = C.gold; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(railX, nodeY(0)); g.lineTo(railX, nodeY(Math.min(R.ranks.length - 1, progress.level - 1))); g.stroke();
    }
    g.restore();

    R.ranks.forEach((r, i) => {
      const done = progress.level > i, cy = nodeY(i), rowH = Math.min(28, bh * .17);
      this.rect(mx + 24, cy - rowH / 2, mw - 24, rowH, done ? 'rgba(255,207,118,.10)' : 'rgba(7,16,28,.54)', 6, this.alpha(done ? C.gold : C.cyan, done ? .42 : .16), .9);
      if (done) {
        this.circle(railX, cy, 7, this.grad(railX - 7, cy - 7, railX + 7, cy + 7, [[0, C.goldHi], [1, C.goldLo]]), 'rgba(58,42,16,.55)', 1);
        this.icon('check', railX, cy + .3, 8.5, '#3a2a10');
      } else {
        this.circle(railX, cy, 6.2, '#0e1d2e', 'rgba(154,205,240,.45)', 1.2);
      }
      this.text(r.name + ' · ' + r.wins + ' 胜', mx + 34, cy + .3, 11.5, done ? C.goldHi : C.text, 800, 'left', mw - 102);
      const badge = done ? '已获得' : '+' + r.marks + ' 羽印', bw = this.measure(badge, 10, 800) + 10;
      this.rect(mx + mw - bw - 5, cy - 8.5, bw, 17, done ? 'rgba(154,205,240,.10)' : this.alpha(C.gold, .18), 4.5, done ? 'rgba(154,205,240,.22)' : this.alpha(C.goldHi, .55), .85);
      this.text(badge, mx + mw - bw / 2 - 5, cy + .3, 10, done ? C.dim : C.goldHi, 800, 'center');
    });
  };
};
