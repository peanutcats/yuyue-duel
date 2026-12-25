'use strict';
// 奖杯柜：三格玻璃柜门 → 开门 → 取出奖杯 → 回顾夺冠时间与夺冠路线。
// 柜门、取出与放回都是绘制层动画，命中区始终按静止位置注册。

const surface = require('./ui-surface');
const T = surface.T;
const TAU = Math.PI * 2;

const placements = { 1: '冠军', 2: '亚军', 4: '四强', 8: '八强', 16: '十六强' };
const formatNames = { trial:'羽冠试炼', eight: '八强淘汰', sixteen: '十六强淘汰', groups: '小组出线' };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const easeOut = t => { const u = 1 - clamp01(t); return 1 - u * u * u; };
const lerp = (a, b, t) => a + (b - a) * t;
const stamp = at => {
  if (!at) return '';
  const d = new Date(at);
  return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
};

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  function layout(ui) {
    const top = Math.max(55, ui.capB + 5), foot = ui.H - 53, w = Math.min(1060, ui.W - 2 * PAD);
    const h = Math.min(376, foot - top - 11), x = (ui.W - w) / 2, y = top + (foot - top - 11 - h) / 2;
    return { x, y, w, h, foot };
  }

  /** 一扇玻璃门：hinge=-1 左门、1 右门；open 0 关闭、1 完全打开 */
  P.cupGlassDoor = function (x, y, w, h, hinge, open) {
    const g = this.g, k = Math.cos(clamp01(open) * Math.PI / 2), dw = w * k;
    if (dw < .6) {
      // 打开后只剩门缝的一线晶莹厚度
      this.rect(hinge < 0 ? x : x + w - 2, y, 2, h, this.alpha('#bfe2f7', .38), 0);
      return;
    }
    const dx = hinge < 0 ? x : x + w - dw;
    g.save();
    g.globalAlpha *= .52 + .48 * k;
    // 通透水晶玻璃面 + 柔和边线（中缝柔和，不切断奖杯徽章）
    this.rect(dx, y, dw, h, 'rgba(155,212,248,.055)', 3, this.alpha('#cfeaff', .22), .9);
    g.save();
    this.YY.rr(g, dx, y, dw, h, 3); g.clip();
    // 对角折射高光
    g.fillStyle = this.grad(dx, y, dx + dw, y + h, [
      [0, 'rgba(255,255,255,0)'],
      [.36, 'rgba(255,255,255,.09)'],
      [.44, 'rgba(255,255,255,.02)'],
      [.54, 'rgba(255,255,255,.06)'],
      [.62, 'rgba(255,255,255,0)'],
    ]);
    g.fillRect(dx, y, dw, h);
    g.fillStyle = this.grad(dx, y, dx, y + h, [[0, 'rgba(255,255,255,.10)'], [.24, 'rgba(255,255,255,0)']]);
    g.fillRect(dx, y, dw, h);
    g.restore();
    // 鎏金下置门把手（置于下方底座区域，绝不遮挡奖杯主徽章）
    const hx = hinge < 0 ? dx + dw - 5.5 : dx + 5.5;
    const hy = y + h * .77, hh = Math.min(18, h * .12);
    this.rect(hx - 1.1, hy, 2.2, hh, this.grad(hx, hy, hx, hy + hh, [[0, T.goldHi], [1, T.goldLo]]), 1.1);
    g.restore();
  };

  P.cupCabinet = function () {
    const a = this.app, Y = this.YY, Tr = Y.Tournament, records = Y.Profile.d.tournament.records, g = this.g;
    this.header('奖杯柜', '', () => { this.cupShelf = null; a.back('tournament'); });
    const { x, y, w, h, foot } = layout(this);
    const total = Tr.series.reduce((sum, s) => sum + Object.values(records[s.id].crowns).reduce((n, v) => n + v, 0), 0);
    this.text('系列赛奖杯', x + 2, y + 13, 19, C.text, 850);
    this.text('累计夺冠  ' + total + '  次', x + w - 2, y + 13, 13, C.gold, 700, 'right');
    const top = y + 33, bodyH = h - 33;
    const pad = 10, gap = 10, colW = (w - pad * 2 - gap * 2) / 3;
    const plateH = Math.min(54, bodyH * .27), shelfH = bodyH - pad * 2 - plateH - 6;
    const sel = this.cupShelf, still = this.P.web?.reducedMotion?.();
    const openT = sel != null && !still ? this.now - this.cupShelfAt : 9;
    const detail = sel != null ? easeOut((openT - .42) / .42) : 0;
    const closing = this.cupClosing && !still ? 1 - easeOut((this.now - this.cupClosing.at) / .4) : 0;

    // 柜体：深色木框 + 顶部灯带
    this.inkPanel(x, top, w, bodyH, { radius: 12, accent: T.gold, court: false, glowAlpha: .08 });
    g.save();
    this.YY.rr(g, x + 1, top + 1, w - 2, bodyH - 2, 11); g.clip();
    g.fillStyle = this.grad(0, top, 0, top + 16, [[0, this.alpha(T.gold, .16)], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(x, top, w, 16);
    g.restore();

    let flyFrom = null;
    Tr.series.forEach((s, i) => {
      const r = records[s.id], bx = x + pad + i * (colW + gap), sy = top + pad;
      const count = Object.values(r.crowns).reduce((n, v) => n + v, 0);
      const isSel = sel === i;
      const open = isSel ? easeOut(openT / .5) : (this.cupClosing?.index === i ? closing : 0);
      const dim = sel != null && !isSel ? .42 : 1;
      g.save();
      g.globalAlpha *= dim;
      // 柜格：深邃绒面背板 + 顶部展柜射灯锥 + 鎏金隔板
      this.rect(bx, sy, colW, shelfH, this.grad(0, sy, 0, sy + shelfH, [[0, '#091320'], [.6, '#122436'], [1, '#193045']]), 7, this.alpha(s.color, count ? .46 : .24), count ? 1.2 : 1);
      g.save(); this.YY.rr(g, bx + 1, sy + 1, colW - 2, shelfH - 2, 6); g.clip();
      const beam = g.createLinearGradient(0, sy, 0, sy + shelfH);
      beam.addColorStop(0, this.alpha(count ? s.color : '#8aa4b8', count ? .22 : .08));
      beam.addColorStop(.7, this.alpha(count ? s.color : '#8aa4b8', .04));
      beam.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(bx + colW * .30, sy); g.lineTo(bx + colW * .70, sy);
      g.lineTo(bx + colW * .94, sy + shelfH); g.lineTo(bx + colW * .06, sy + shelfH);
      g.closePath(); g.fill();
      const lamp = g.createRadialGradient(bx + colW / 2, sy + 4, 0, bx + colW / 2, sy + 4, colW * .72);
      lamp.addColorStop(0, this.alpha(count ? s.color : '#8aa4b8', count ? .40 : .20)); lamp.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lamp; g.fillRect(bx, sy, colW, shelfH);
      // 顶部射灯灯珠条
      this.rect(bx + colW * .34, sy + 1, colW * .32, 2.2, this.alpha(count ? T.goldHi : '#a5bfd4', count ? .82 : .36), 1);
      g.restore();
      this.rect(bx + 3, sy + shelfH - 7, colW - 6, 5.5, this.grad(bx, sy + shelfH - 7, bx + colW, sy + shelfH - 2, [[0, '#182b3d'], [.5, '#2b445b'], [1, '#162738']]), 2);
      this.rect(bx + 4, sy + shelfH - 8, colW - 8, 1.1, this.alpha(count ? T.goldHi : T.gold, count ? .52 : .26), 0);
      const size = Math.min(colW * .56, shelfH * .78), cx = bx + colW / 2, cy = sy + shelfH * .5;
      if (!(isSel && detail > 0)) this.cupAward(s.id, cx, cy, size * (1 + open * .06), !!count);
      if (isSel) flyFrom = { cx, cy, size };
      // 玻璃门
      const half = colW / 2;
      this.cupGlassDoor(bx, sy, half, shelfH, -1, open);
      this.cupGlassDoor(bx + half, sy, half, shelfH, 1, open);
      // 铭牌
      const py = sy + shelfH + 6;
      this.text(s.name, bx + colW / 2, py + 11, 15.5, C.text, 850, 'center', colW - 10);
      this.text(count ? '冠军 × ' + count : r.best ? '最佳 · ' + placements[r.best] : '待夺冠', bx + colW / 2, py + 30, 12, count ? s.color : C.dim, 750, 'center', colW - 10);
      const fw = (colW - 11) / 4;
      Tr.allFormats.forEach((f, k) => {
        const fx = bx + 4 + k * (fw + 1), n = r.crowns[f.id];
        this.rect(fx, py + 40, fw - 1, 15, n ? '#324554' : 'rgba(8,17,30,.5)', 3, n ? this.alpha(s.color, .6) : C.hair);
        this.text(['试炼','八强', '十六强', '小组'][k] + ' ' + n, fx + (fw - 1) / 2, py + 47.5, 10, n ? s.color : C.dim, 650, 'center', fw - 4);
      });
      g.restore();
      if (sel == null) {
        this.buttons.push({ id: 'cup-shelf-' + i, label: s.name + ' 奖杯格', x: bx, y: sy, w: colW, h: shelfH + plateH, onClick: () => this.openCupShelf(i) });
      }
    });

    if (sel != null) this.drawCupShelfDetail(sel, { x, top, w, bodyH, detail, flyFrom, records, still, openT });

    // 全能杯王 + 锦标赛限定皮肤统一入口
    const { tournamentRewards } = require('./skin-catalog');
    const { skins:cupSkins, ownedCount:cupOwned, ready } = tournamentRewards(a);
    const cupReady = ready.length > 0;
    const progress = Y.Journey.progress(Y.Journey.badge('cup-formats')).current;
    this.icon('trophy', x + 9, foot + 19, 17, C.gold);
    this.text('全能杯王', x + 26, foot + 19, 15, C.goldHi, 750);
    this.text('任意三种赛制各夺冠一次', x + 106, foot + 19, 12.5, C.sub, 600, 'left', Math.max(80, w - 390));
    const skinBtnW = 138, skinBtnX = x + w - skinBtnW;
    this.button('cabinet-prism-skin', cupReady ? '领取限定皮肤' : `锦标赛皮肤 ${cupOwned}/${cupSkins.length}`, skinBtnX, foot + 3, skinBtnW, 32,
      () => this.openCupSkins(), { icon: 'shirt', size: 11.5, primary: cupReady, color: cupOwned >= cupSkins.length ? C.cyan : C.goldHi });
    const barW = Math.min(126, w * .16), bx = skinBtnX - 66 - barW;
    this.rect(bx, foot + 17, barW, 5, 'rgba(154,205,240,.16)', 2.5);
    if (progress > 0) this.rect(bx, foot + 17, barW * Math.min(1, progress / 3), 5, this.grad(bx, 0, bx + barW, 0, [[0, C.goldLo], [1, C.goldHi]]), 2.5);
    for (let i = 1; i < 3; i++) this.rect(bx + barW * i / 3 - 1, foot + 15, 2, 9, 'rgba(6,13,24,.9)', 0);
    this.text(progress + ' / 3', skinBtnX - 14, foot + 19, 16.5, C.goldHi, 800, 'right');
  };

  P.openCupShelf = function (index) {
    const Y = this.YY, run = Y.Profile.d.tournament.run;
    this.cupShelf = index; this.cupShelfAt = this.now; this.cupClosing = null; this.cupLogAt = 0;
    this.buttons = []; this.regions = [];
    if (this.app.settings.sound !== false) Y.Audio.menu('open');
    this.app.requestDraw();
  };
  P.closeCupShelf = function () {
    if (this.cupShelf == null) return;
    this.cupClosing = { index: this.cupShelf, at: this.now };
    this.cupShelf = null;
    this.cupDeckEntry=null;
    if (this.app.settings.sound !== false) this.YY.Audio.menu('close');
    this.app.requestDraw();
  };

  /** 取出奖杯后的详情：左侧奖杯展台，右侧夺冠时间与夺冠路线 */
  P.drawCupShelfDetail = function (index, o) {
    const Y = this.YY, Tr = Y.Tournament, g = this.g, { x, top, w, bodyH, detail, flyFrom, records, still, openT } = o;
    const s = Tr.series[index], r = records[s.id], log = r.log || [];
    const count = Object.values(r.crowns).reduce((n, v) => n + v, 0);
    const logIndex = Math.min(this.cupLogAt || 0, Math.max(0, log.length - 1));
    const entry = log[log.length - 1 - logIndex] || null;
    if (detail <= 0) return;
    const fly = still ? 1 : easeOut((openT - .42) / .5);
    g.save();
    g.globalAlpha *= detail;
    // 展台面板
    this.rect(x + 4, top + 4, w - 8, bodyH - 8, this.grad(x, top, x + w * .7, top + bodyH, [[0, '#243d55'], [.5, '#15283c'], [1, '#0b1726']]), 10, this.alpha(s.color, .5), 1.2);
    const leftW = w * .36, cx = x + leftW * .5, cy = top + bodyH * .52;
    const lamp = g.createRadialGradient(cx, top + 14, 0, cx, top + 14, leftW * .9);
    lamp.addColorStop(0, this.alpha(count ? s.color : '#8aa4b8', .38)); lamp.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lamp; g.fillRect(x + 5, top + 5, leftW, bodyH - 10);
    this.cupRays(cx, cy, leftW * .8, count ? .22 * detail : 0, this.now * .16, s.color);
    this.text(s.name, cx, top + bodyH - 22, 16, C.text, 850, 'center', leftW - 16);
    // 右侧：历程
    const tx = x + leftW + 12, tw = w - leftW - 28, ty = top + 18;
    this.text(entry ? formatNames[entry.f] + ' · 第 ' + (log.length - logIndex) + ' 届' : '尚未夺冠', tx, ty, 17, C.text, 850, 'left', tw - 120);
    this.button('cup-cabinet-close', '放回柜中', x + w - 116, top + 10, 104, 30, () => this.closeCupShelf(), { icon: 'back', size: 12, radius: 6 });
    this.rect(tx, ty + 18, tw, 1, C.line, 0);
    if (!entry) {
      this.text('这一格还空着', tx, ty + 48, 15, C.sub, 800, 'left', tw);
      this.text('已赛 ' + r.played + ' 场 · ' + r.wins + ' 胜' + (r.best ? ' · 最佳 ' + placements[r.best] : ''), tx, ty + 72, 12.5, C.dim, 650, 'left', tw);
      this.text('夺冠后可以在这里回看每一轮的比分与对手', tx, ty + 96, 12, C.dim, 600, 'left', tw);
    } else {
      const rows = entry.path.length, listH=bodyH-(log.length>1?137:105), rowH=Math.max(22,Math.min(30,listH / rows));
      this.text('夺冠时间', tx, ty + 36, 11.5, C.dim, 700);
      const showDeck=entry.deck&&this.cupDeckEntry===entry;
      const buttonW=entry.deck?94:0;
      this.text(stamp(entry.at) || '时间未记录', tx + 62, ty + 36, 13, T.goldHi, 800, 'left', tw - 70-buttonW);
      if(entry.deck)this.button('cup-cabinet-deck',showDeck?'查看比分':'冠军构筑',tx+tw-buttonW,ty+26,buttonW,24,()=>{
        this.cupDeckEntry=showDeck?null:entry;this.app.requestDraw();
      },{icon:showDeck?'map':'cards',size:11.5,radius:5,color:T.goldHi});
      const starTotal = entry.f==='trial'?9:entry.f === 'sixteen' ? 4 : entry.f === 'groups' ? 5 : 3;
      const rw = this.cupStarRack(tx + 2, ty + 58, starTotal, entry.stars, { r: 5.8, gap: 2.5, still });
      this.text((entry.tactic?Y.CupTrial.kit.tactics[entry.tactic].name+' · ':'')+(entry.medal?'勇者 · ':'')+'战术星 ' + entry.stars + '/' + starTotal + '  ·  ' + (entry.hero ? Y.charName(entry.hero) : '我方'), tx + rw + 10, ty + 58.5, 12, C.sub, 700, 'left', tw - rw - 16);
      if (entry.gold) {
        const gLabel = entry.rulesVersion===5?'冠军纪念 · '+Y.CupTrial.describe(entry.gold,{rulesVersion:5,relics:entry.relics,format:'trial',rewardVersion:2,build:{version:2,picks:[]}}).name:'冠军金卡 · ' + Y.CupTrial.cards[entry.gold].name;
        const gW = Math.min(tw, this.measure(gLabel, 12, 850) + 28);
        this.rect(tx, ty + 70, gW, 21, this.grad(tx, ty + 70, tx + gW, ty + 91, [[0, 'rgba(84,64,22,.68)'], [1, 'rgba(34,28,16,.68)']]), 5.5, this.alpha(C.goldHi, .65), .95);
        this.cupCrownEmblem(tx + 12, ty + 80.5, 15, C.goldHi);
        this.text(gLabel, tx + 23, ty + 81, 12, C.goldHi, 850, 'left', gW - 28);
      }
      const extra = entry.gold ? 26 : 0, listY = ty + 74 + extra;
      if(showDeck){
        const cards=entry.deck.map(id=>Y.CupTrial.describe(id,{rulesVersion:entry.rulesVersion,relics:entry.relics,format:entry.f,rewardVersion:2,build:{version:2,medal:false,picks:[]}}));
        const row=entry.rulesVersion>=4?76:56;
        this.scrollArea('cup-deck-'+index+'-'+logIndex,tx,listY,tw,listH-extra,cards.length*row,offset=>cards.forEach((c,i)=>{
          const yy=offset+i*row,col=c.roleColor?c.roleColor:c.kind==='金色'?T.goldHi:c.kind==='契约'?C.orange:C.cyan;
          this.rect(tx,yy,tw,row-4,'rgba(8,17,30,.56)',5,this.alpha(col,.3),1);
          this.text(c.name+(entry.equipped?.[c.id]?' · '+Y.CupTrial.archetypes[entry.equipped[c.id]].short+' '+(c.role||c.price+'点'):''),tx+9,yy+10.5,12,col,850,'left',tw-90);
          this.text(c.id.startsWith('learn:')?'上场主动':c.kind,tx+tw-9,yy+10.5,10.5,C.sub,750,'right',74);
          this.fitWrap(c.desc,tx+9,yy+25,tw-18,row-30,C.sub,{size:10.5,min:9,weight:650,lead:1.2});
        }));
      }else this.scrollArea('cup-path-'+index+'-'+logIndex,tx,listY,tw,listH-extra,rows*rowH,offset=>entry.path.forEach(([name, mine, theirs], i) => {
        const yy = offset + i * rowH;
        this.rect(tx, yy, tw, rowH - 4, i % 2 ? 'rgba(8,17,30,.34)' : 'rgba(8,17,30,.56)', 5, this.alpha(s.color, .22), 1);
        this.circle(tx + 14, yy + (rowH - 4) / 2, 8.5, this.alpha(s.color, .16), this.alpha(s.color, .55), 1);
        this.text(String(i + 1), tx + 14, yy + (rowH - 4) / 2 + .5, 10.5, s.color, 800, 'center');
        this.text(name, tx + 30, yy + (rowH - 4) / 2, 13, C.text, 750, 'left', tw - 120);
        this.text(mine + ' : ' + theirs, tx + tw - 12, yy + (rowH - 4) / 2, 13.5, T.goldHi, 850, 'right', 70);
      }));
      if (log.length > 1) {
        const by = top + bodyH - 36;
        this.button('cup-cabinet-prev', '', tx, by, 34, 28, () => { this.cupLogAt = Math.min(log.length - 1, logIndex + 1); this.app.requestDraw(); }, { icon: 'back', iconSize: 13, radius: 6, disabled: logIndex >= log.length - 1, ariaLabel: '上一届' });
        this.button('cup-cabinet-next', '', tx + 40, by, 34, 28, () => { this.cupLogAt = Math.max(0, logIndex - 1); this.app.requestDraw(); }, { icon: 'next', iconSize: 13, radius: 6, disabled: logIndex <= 0, ariaLabel: '下一届' });
        this.text('共 ' + log.length + ' 届 · 左右翻看', tx + 84, by + 14, 11.5, C.dim, 650, 'left', tw - 90);
      }
    }
    g.restore();
    // 飞行中的奖杯：从柜格飞到展台
    if (flyFrom && fly < 1) {
      const size = lerp(flyFrom.size, Math.min(bodyH * .62, leftW * .66), fly);
      this.cupAward(s.id, lerp(flyFrom.cx, cx, fly), lerp(flyFrom.cy, cy, fly) - Math.sin(fly * Math.PI) * 18, size, !!count);
    } else if (flyFrom) {
      this.cupAward(s.id, cx, cy, Math.min(bodyH * .62, leftW * .66), !!count);
    }
  };
};
