'use strict';
/* 挑战殿堂：难度里程碑、逐角色战绩与可佩戴的荣誉称号。 */
module.exports = function install(UI, C, PAD) {
  UI.prototype.challenges = function () {
    const a = this.app, YY = this.YY, challenge = YY.AIChallenge, W = this.W, H = this.H, g = this.g;
    this.header('挑战殿堂', '', () => a.show(a.challengeBack || 'battle'));
    const equipped = challenge.equipped(), preview = equipped || challenge.title('nightmare-1');
    const rail = Math.max(182, Math.min(224, W * .27)), x = PAD + rail + 14, w = W - x - PAD;
    this.card(PAD, 62, rail, H - 74, { radius: 18, glow: this.alpha(preview.color, .2), stroke: this.alpha(preview.color, .5) });
    this.text(equipped ? '当前佩戴' : '传说目标', PAD + 16, 84, 12, preview.color, 800);
    if (equipped) this.button('title-unequip', '卸下', PAD + rail - 61, 72, 48, 24, () => challenge.equip(null), { size: 11, radius: 8 });
    challenge.drawCrest(g, PAD + rail / 2, 140, 88, preview, this.now);
    this.text(preview.name, PAD + rail / 2, 199, 23, preview.color, 900, 'center', rail - 26);
    const count = challenge.titles.filter(t => challenge.has(t.id)).length;
    this.text(String(challenge.total()), PAD + rail * .28, H - 110, 25, C.text, 900, 'center');
    this.text(`${count}/${challenge.titles.length}`, PAD + rail * .74, H - 110, 25, preview.color, 900, 'center');
    this.text('累计胜场', PAD + rail * .28, H - 87, 10, C.dim, 600, 'center');
    this.text('称号收藏', PAD + rail * .74, H - 87, 10, C.dim, 600, 'center');
    this.button('challenge-collection', '查看称号陈列', PAD + 14, H - 64, rail - 28, 38, () => { a.challengeLevel = 'titles'; }, { icon: 'trophy', size: 13, color: preview.color, selected: a.challengeLevel === 'titles' });
    const level = a.challengeLevel || 'nightmare';
    this.seg('challenge-level', x, 62, w, 34, [...challenge.levels.map(l => [l.id, l.name]), ['titles', '称号']], level, value => { a.challengeLevel = value; a.challengeNeed = null; this.scroll['challenge-roster'] = 0; }, { size: 12, color: challenge.levels.find(l => l.id === level)?.color || C.gold });
    if (level === 'titles') {
      const cols = w > 560 ? 2 : 1, gap = 9, cw = (w - gap * (cols - 1)) / cols, rh = 91;
      this.scrollArea('challenge-titles', x, 106, w - 5, H - 122, Math.ceil(challenge.titles.length / cols) * rh - gap, y => challenge.titles.forEach((t, i) => {
        const bx = x + i % cols * (cw + gap), by = y + Math.floor(i / cols) * rh, has = challenge.has(t.id), on = equipped?.id === t.id, p = challenge.progress(t);
        this.card(bx, by, cw, rh - gap, { radius: 12, stroke: this.alpha(has ? t.color : C.dim, has ? .5 : .16) });
        this.icon(has ? 'trophy' : 'lock', bx + 22, by + 24, 19, has ? t.color : C.dim);
        this.text(t.name, bx + 40, by + 24, 17, has ? t.color : C.sub, 800, 'left', cw - 145);
        this.text(challenge.description(t), bx + 14, by + 53, 10.5, C.dim, 500, 'left', cw - 28);
        this.rect(bx + 14, by + 69, cw - 28, 3, 'rgba(255,255,255,.09)', 2);
        if (p.current) this.rect(bx + 14, by + 69, (cw - 28) * p.current / p.total, 3, t.color, 2);
        this.button('equip-' + t.id, on ? '佩戴中' : has ? '佩戴' : `${p.current}/${p.total}`, bx + cw - 89, by + 10, 76, 28, () => challenge.equip(t.id), { disabled: !has || on, selected: on, size: 11, radius: 9, color: t.color });
      }));
    } else {
      const titles = challenge.titles.filter(t => t.level === level), goal = [1, 3, 10].includes(a.challengeNeed) ? a.challengeNeed : challenge.next(level).need;
      const selected = titles.find(t => t.need === goal), tone = selected.color, gap = 8, cw = (w - gap * 2) / 3;
      titles.forEach((t, i) => {
        const bx = x + i * (cw + gap), p = challenge.progress(t), on = t.need === goal;
        this.button('challenge-goal-' + t.need, '', bx, 106, cw, 80, () => { a.challengeNeed = t.need; this.scroll['challenge-roster'] = 0; }, { selected: on, radius: 12 });
        this.text(`全角色各胜 ${t.need} 次`, bx + 11, 121, 10, C.sub, 600, 'left', cw - 20);
        this.text(t.name, bx + 11, 143, 15, tone, 800, 'left', cw - 20);
        this.rect(bx + 11, 161, cw - 22, 3, 'rgba(255,255,255,.1)', 2);
        if (p.current) this.rect(bx + 11, 161, (cw - 22) * p.current / p.total, 3, tone, 2);
        this.text(challenge.has(t.id) ? '✓ 已解锁' : `${p.current}/${p.total} 场 · ${p.cleared} 位达标`, bx + 11, 175, 9, C.dim, 500, 'left', cw - 20);
      });
      const p = challenge.progress(selected);
      this.text(`角色战绩  ${p.cleared}/${YY.CHARS.length} 达标`, x + 2, 207, 12, C.sub, 700, 'left', w - 216);
      if (challenge.has(selected.id)) this.button('challenge-equip', equipped?.id === selected.id ? '佩戴中' : '佩戴称号', x + w - 205, 195, 96, 26, () => challenge.equip(selected.id), { size: 11, color: tone, disabled: equipped?.id === selected.id });
      this.button('challenge-missing', a.challengeMissing ? '显示全部' : '只看未完成', x + w - 101, 195, 101, 26, () => { a.challengeMissing = !a.challengeMissing; this.scroll['challenge-roster'] = 0; }, { selected: a.challengeMissing, size: 11, color: tone });
      const chars = YY.CHARS.filter(c => !a.challengeMissing || challenge.wins(level, c.id) < goal), cols = 2, sw = (w - 8) / 2, rh = 58;
      this.scrollArea('challenge-roster', x, 231, w - 5, H - 247, Math.max(1, Math.ceil(chars.length / cols)) * rh - 6, y => {
        if (!chars.length) this.text('全部角色已达标，称号已收入陈列', x + w / 2, y + 30, 13, tone, 700, 'center', w - 20);
        chars.forEach((c, i) => {
          const bx = x + i % cols * (sw + 8), by = y + Math.floor(i / cols) * rh, n = challenge.wins(level, c.id), done = n >= goal;
          this.rect(bx, by, sw, rh - 6, 'rgba(20,39,60,.65)', 11, this.alpha(done ? tone : C.dim, done ? .3 : .12));
          this.roundPortrait(c.id, bx + 23, by + 25, 15);
          this.text(YY.charName(c.id), bx + 45, by + 16, 12, C.text, 700, 'left', sw - 106);
          this.text(`${n} 胜 · ${done ? '✓ 达标' : '还差 ' + (goal - n)}`, bx + 45, by + 35, 9, done ? tone : C.dim, 500, 'left', sw - 106);
          this.button('challenge-' + c.id, '挑战', bx + sw - 56, by + 10, 48, 31, () => a.challengeAI(c.id, level), { size: 11, radius: 9, color: tone });
        });
      });
    }
  };
};
