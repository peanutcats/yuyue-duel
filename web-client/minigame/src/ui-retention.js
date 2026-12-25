'use strict';

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  P.openRetention = function (tab) {
    const Y = this.YY, st = Y.Retention.state(Y.Profile.d, Date.now());
    this.retentionTab = tab || (st.canCheckIn ? 'checkin' : 'daily');
    Y.CharacterSprites?.load('tide', ['avatar', 'portrait'])?.then(() => this.app.requestDraw());
    this.app.show('retention');
  };

  P.claimRetentionCheckIn = function () {
    const a = this.app, Y = this.YY, R = Y.Retention;
    const now = Date.now(), tide = a.tideOutfit();
    // A restored account may already own Tide while the local check-in record catches up.
    if (tide && !Y.Profile.d.skins?.tide) {
      const st = R.state(Y.Profile.d, now);
      if (st.canCheckIn && st.nextCheckInDay === 7) Y.Profile.d.skins = { ...Y.Profile.d.skins, tide };
    }
    const res = R.claimCheckIn(Y.Profile.d, now);
    if (!res.ok) return;
    a.telemetry?.event('retention_checkin', { day: res.day, marks: res.marks, skin: res.skin || undefined });
    if (res.skinUnlocked) {
      if (a.account?.user) a.account.acceptUser({ ...a.account.user, tide: 'on' });
      const tideSkin = require('./skin-catalog').findSkin('canglan', 'tide');
      this.syncLocalSkin(tideSkin, 'claim');
      this.openSkinCelebration(tideSkin, { sourceText: `七日签到 · +${res.marks} 羽印` });
    } else {
      Y.Audio.menu('reward');
      this.notify(`签到成功！获得 ${res.marks} 羽印`);
    }
    a.requestDraw();
  };

  P.retention = function () {
    const a = this.app, Y = this.YY, g = this.g, W = this.W, H = this.H;
    const R = Y.Retention, st = R.state(Y.Profile.d, Date.now());
    const tab = this.retentionTab || (st.canCheckIn ? 'checkin' : 'daily');
    this.header('每日福利', '', () => a.back('menu'), 'back', 220);
    const titleW = this.measure('每日福利', 22, 850) + 23;
    this.marksPill(PAD + 48 + titleW + 8, 13, { h: 28, size: 12.5, marks: st.marks });

    const tabs = [
      { id: 'checkin', label: '七日签到', dot: st.canCheckIn },
      { id: 'daily', label: '每日任务', dot: st.quests.some(q => q.claimable) || st.chestReady },
    ];
    const tabW = 104, tabGap = 6, totalTabW = tabs.length * tabW + tabGap;
    const tabX = Math.max(PAD + 210, this.capL - totalTabW - 6);
    tabs.forEach((t, i) => {
      const bx = tabX + i * (tabW + tabGap), sel = tab === t.id;
      this.button('retention-tab-' + t.id, t.label, bx, 10, tabW, 34, () => { this.retentionTab = t.id; a.requestDraw(); },
        { primary: sel, selected: sel, size: 13 });
      if (t.dot) {
        const pulse = .55 + .45 * Math.sin(this.now * 3.4);
        this.circle(bx + tabW - 9, 17, 5, this.alpha('#ff5a6e', .24 * pulse));
        this.circle(bx + tabW - 9, 17, 2.7, '#ff5a6e');
      }
    });

    const top = Math.max(58, this.capB + 8), bottom = H - 14;
    if (tab === 'checkin') this.drawRetentionCheckIn(st, top, bottom);
    else this.drawRetentionDaily(st, top, bottom);
  };

  P.drawRetentionCheckIn = function (st, top, bottom) {
    const a = this.app, Y = this.YY, R = Y.Retention, W = this.W;
    const rewards = R.CHECKIN_REWARDS;
    const ctaH = 42, ctaY = bottom - ctaH;
    const gridH = Math.max(140, ctaY - top - 12);
    const gap = 8, rowH = Math.floor((gridH - gap) / 2);
    const innerW = W - PAD * 2;
    const col4W = Math.floor((innerW - gap * 3) / 4);

    // 第一行：第 1–4 天
    for (let i = 0; i < 4; i++) {
      const item = rewards[i], x = PAD + i * (col4W + gap), y = top;
      this.drawCheckInCard(item, st, x, y, col4W, rowH, false);
    }
    // 第二行：第 5–6 天 + 第 7 天双倍宽限定皮肤金卡
    const y2 = top + rowH + gap, h2 = gridH - rowH - gap;
    const w56 = col4W;
    const w7 = innerW - w56 * 2 - gap * 2;
    this.drawCheckInCard(rewards[4], st, PAD, y2, w56, h2, false);
    this.drawCheckInCard(rewards[5], st, PAD + w56 + gap, y2, w56, h2, false);
    this.drawCheckInCard(rewards[6], st, PAD + (w56 + gap) * 2, y2, w7, h2, true);

    // 底部操作栏：说明 + 签到按钮
    const nextReward = rewards[Math.max(0, Math.min(6, st.nextCheckInDay - 1))];
    const tideOwned = !!a.tideOutfit();
    const roundLabel = st.round > 0 ? `第 ${st.round + 1} 轮 · ` : '';
    const footText = tideOwned
      ? roundLabel + '每日 0 点（北京时间）刷新，满 7 天自动开启新一轮'
      : roundLabel + '累计签到满 7 天即赠沧澜限定皮肤「月澜汐影」与 100 羽印';
    this.text(footText, PAD, ctaY + ctaH / 2, 11.5, C.sub, 600, 'left', innerW - 248);
    const btnW = Math.min(238, innerW * .5), btnX = W - PAD - btnW;
    const day7Skin = nextReward.day === 7 && !tideOwned;
    const label = st.canCheckIn
      ? (day7Skin ? '第7天签到 · 领皮肤+100羽印' : `今日签到 · 领 ${nextReward.marks} 羽印`)
      : (day7Skin ? '今日已签 · 明日领沧澜皮肤' : `今日已签 · 明日领 ${nextReward.marks} 羽印`);
    this.button('retention-checkin-claim', label, btnX, ctaY, btnW, ctaH, () => this.claimRetentionCheckIn(),
      { primary: st.canCheckIn, disabled: !st.canCheckIn, icon: st.canCheckIn ? 'star' : 'check', size: 13.5 });
  };

  P.drawCheckInCard = function (item, st, x, y, w, h, wide) {
    const Y = this.YY, g = this.g, a = this.app;
    const done = item.day <= st.completedDays;
    const current = st.canCheckIn && item.day === st.nextCheckInDay;
    const tideSkin = wide && item.skin === 'tide';
    const tideState = tideSkin ? a.tideOutfit() : null;
    const accent = tideSkin ? '#6ceff6' : wide ? C.goldHi : current ? C.gold : done ? C.green : C.cyan;
    const topC = tideSkin ? '#163f54' : wide ? '#3d3119' : current ? '#2e455c' : done ? '#162f33' : '#182b3e';
    const botC = tideSkin ? '#0b1c2d' : wide ? '#1c1810' : done ? '#0d1d22' : '#0c1826';
    this.kineticBlade(x, y, w, h, {
      slantL: 4, slantR: 0, accent: current ? C.goldHi : accent, accentWidth: current || wide ? 2.8 : 1.8,
      top: topC, bot: botC, rimAlpha: current || wide ? .76 : .30, glowAlpha: current ? .24 : tideSkin ? .15 : .08,
    });
    this.chip(`第 ${item.day} 天`, x + 10, y + 16, current ? C.goldHi : done ? C.green : tideSkin ? '#6ceff6' : C.sub, { size: 9.5, h: 17 });
    if (done) {
      this.icon('check', x + w - 16, y + 16, 13, C.green);
    } else if (current) {
      this.text(tideState ? '可领羽印' : '可领取', x + w - 10, y + 16, 10, C.goldHi, 800, 'right');
    } else if (tideSkin) {
      this.text(tideState === 'on' ? '已穿戴' : tideState === 'off' ? '已拥有' : '限定皮肤',
        x + w - 10, y + 16, 9.5, tideState ? C.green : C.goldHi, 800, 'right');
    }
    const midY = y + h * .56;
    if (tideSkin) {
      // Decorative moon-tide crest glow behind Day 7 skin showcase
      g.save();
      Y.rr(g, x, y, w, h, 8); g.clip();
      if (Y.TideArt) {
        g.globalAlpha = .16;
        Y.TideArt.crest(g, x + w - 34, y + h * .55, Math.min(48, h * .52), -.2);
        g.globalAlpha = 1;
      }
      g.restore();
      const thumbSize = Math.max(42, Math.min(64, h - 34));
      const tx = x + 12, ty = y + h - thumbSize - 8;
      const avatar = Y.CharacterSprites?.image('tide', 'avatar');
      if (avatar) {
        g.save();
        Y.rr(g, tx, ty, thumbSize, thumbSize, 10); g.clip();
        g.fillStyle = '#0e3248'; g.fillRect(tx, ty, thumbSize, thumbSize);
        g.drawImage(avatar, tx, ty, thumbSize, thumbSize);
        g.restore();
        this.rect(tx, ty, thumbSize, thumbSize, null, 10, current ? C.goldHi : '#6ceff699', 1.6);
      } else {
        this.portrait('tide', tx, ty, thumbSize, current ? C.goldHi : '#6ceff6');
      }
      const textX = tx + thumbSize + 12;
      const previewW = Math.min(96, Math.max(84, w * .26));
      const infoW = Math.max(80, w - (textX - x) - previewW - 14);
      this.text('沧澜 · 月澜汐影', textX, ty + thumbSize * .28, Math.min(15.5, h < 92 ? 13.5 : 15.5), C.goldHi, 900, 'left', infoW);
      this.text(tideState ? `+${item.marks} 羽印` : `+${item.marks} 羽印 · 专属特效`, textX, ty + thumbSize * .66, 11, '#a2f6ff', 700, 'left', infoW);
      const previewLabel = tideState ? '去衣橱' : '预览皮肤';
      const pbx = x + w - previewW - 10, pbh = Math.min(30, Math.max(24, h * .34)), pby = ty + (thumbSize - pbh) / 2;
      if (current) {
        // Make card body clickable to claim Day 7, while preview pill still opens wardrobe cleanly
        this.buttons.push({
          id: 'retention-day-' + item.day, label: `领取第${item.day}天签到`, x, y, w: Math.max(40, pbx - x - 4), h,
          onClick: () => this.claimRetentionCheckIn(),
        });
      }
      this.button('retention-tide-preview', previewLabel, pbx, pby, previewW, pbh, () => this.openTide(),
        { icon: 'shirt', size: 10.5, tone: 'good' });
      return;
    }
    if (wide) {
      this.icon('trophy', x + 36, midY, Math.min(30, h * .38), C.goldHi);
      this.text(`+${item.marks} 羽印`, x + 64, midY - 9, 20, C.goldHi, 900, 'left', w - 76);
      this.text(`${item.title} · ${item.desc}`, x + 64, midY + 13, 11.5, C.sub, 650, 'left', w - 76);
    } else {
      this.text(`+${item.marks}`, x + w / 2, midY - 5, h < 86 ? 18 : 21, current ? C.goldHi : done ? C.green : C.text, 900, 'center');
      this.text(`羽印 · ${item.title}`, x + w / 2, midY + 15, 10.5, done ? C.green : C.sub, 650, 'center', w - 14);
    }
    if (current) {
      this.buttons.push({
        id: 'retention-day-' + item.day, label: `领取第${item.day}天签到`, x, y, w, h,
        onClick: () => this.claimRetentionCheckIn(),
      });
    }
  };

  P.drawRetentionDaily = function (st, top, bottom) {
    const a = this.app, Y = this.YY, R = Y.Retention, W = this.W;
    const innerW = W - PAD * 2;
    // 顶部活跃度进度条 + 100 活跃宝箱
    const barH = 44;
    this.card(PAD, top, innerW, barH, { radius: 8, stroke: this.alpha(st.chestReady ? C.goldHi : C.cyan, .42) });
    this.icon('spark', PAD + 18, top + barH / 2, 16, C.goldHi);
    this.text(`今日活跃 ${st.activity} / ${R.CHEST_REWARD.activity}`, PAD + 34, top + 14, 12.5, C.goldHi, 800);
    const chestW = 148, progW = Math.max(80, innerW - chestW - 56);
    this.bar(PAD + 34, top + 27, progW, 7, st.activity / R.CHEST_REWARD.activity, st.chestReady ? C.goldHi : C.cyan);
    const chestLabel = st.chestClaimed ? '宝箱已领取' : st.chestReady ? `领宝箱 +${R.CHEST_REWARD.marks} 羽印` : `满100领 +${R.CHEST_REWARD.marks}`;
    this.button('retention-chest', chestLabel, W - PAD - chestW - 6, top + 6, chestW, barH - 12, () => {
      const res = R.claimChest(Y.Profile.d, Date.now());
      if (!res.ok) return;
      Y.Audio.menu('reward');
      a.telemetry?.event('retention_chest', { marks: res.marks });
      this.notify(`开启活跃宝箱！获得 ${res.marks} 羽印`);
    }, { primary: st.chestReady, disabled: !st.chestReady, icon: st.chestClaimed ? 'check' : 'trophy', size: 12 });

    // 底部：微信小程序添加引导卡（未领取且微信端显示）
    const showShortcut = !this.P.web && !st.shortcutClaimed;
    const shortH = showShortcut ? 44 : 0;
    const listTop = top + barH + 8;
    const listH = Math.max(80, bottom - listTop - (showShortcut ? shortH + 8 : 0));
    const rowH = Math.max(50, Math.min(58, Math.floor((listH - 18) / 4)));
    const contentH = st.quests.length * (rowH + 6) - 6;

    this.scrollArea('retention-quests', PAD, listTop, innerW, listH, contentH, sy => {
      st.quests.forEach((q, idx) => {
        const y = sy + idx * (rowH + 6);
        const accent = q.claimable ? C.goldHi : q.claimed ? C.green : C.cyan;
        this.rect(PAD, y, innerW, rowH, q.claimable ? 'rgba(56,44,20,.56)' : 'rgba(13,26,41,.74)', 7,
          this.alpha(accent, q.claimable ? .62 : .24), q.claimable ? 1.2 : 1);
        this.rect(PAD + 1, y + 7, 3, rowH - 14, accent, 1.5);
        this.text(q.name, PAD + 14, y + 16, 13.5, q.claimed ? C.sub : C.text, 850, 'left', innerW - 220);
        this.chip(`+${q.marks} 羽印 · +${q.activity} 活跃`, PAD + 14 + Math.min(100, this.measure(q.name, 13.5, 850) + 10), y + 16,
          q.claimable ? C.goldHi : C.cyan, { size: 9.5, h: 17 });
        this.text(`${q.desc}（${q.progress}/${q.target}）`, PAD + 14, y + rowH - 14, 11, C.sub, 550, 'left', innerW - 134);
        const bw = 96, bx = W - PAD - bw - 10, by = y + (rowH - 32) / 2;
        if (q.claimed) {
          this.button('quest-' + q.id, '已领取', bx, by, bw, 32, () => {}, { disabled: true, icon: 'check', size: 12 });
        } else if (q.claimable) {
          this.button('quest-' + q.id, '领取奖励', bx, by, bw, 32, () => {
            const res = R.claimQuest(Y.Profile.d, q.id, Date.now());
            if (!res.ok) return;
            Y.Audio.menu('reward');
            a.telemetry?.event('retention_quest', { id: q.id, marks: res.marks });
            this.notify(`任务完成！获得 ${res.marks} 羽印`);
          }, { primary: true, size: 12.5 });
        } else {
          this.button('quest-' + q.id, '去完成', bx, by, bw, 32, () => {
            if (q.route === 'tournament') a.openTournament();
            else a.show('ai');
          }, { size: 12, icon: 'play' });
        }
      });
    });

    if (showShortcut) {
      const sy = bottom - shortH;
      this.rect(PAD, sy, innerW, shortH, 'rgba(18,42,46,.76)', 7, this.alpha(C.green, .46), 1);
      this.icon('star', PAD + 18, sy + shortH / 2, 16, C.goldHi);
      this.text('从微信快捷入口回访 · 领 50 羽印', PAD + 34, sy + 14, 12.5, C.goldHi, 800, 'left', innerW - 178);
      this.text('点右上角「···」→「添加到我的小程序」，下次秒进球馆', PAD + 34, sy + 30, 10.5, C.sub, 550, 'left', innerW - 178);
      const fromShortcut = [1023, 1089, 1103, 1104].includes(Number(a.launchScene));
      this.button('retention-shortcut', fromShortcut ? '立即领取' : '查看引导', W - PAD - 118, sy + 6, 110, shortH - 12, () => {
        const claim = () => {
          const res = R.claimShortcut(Y.Profile.d);
          if (!res.ok) return;
          Y.Audio.menu('reward');
          a.telemetry?.event('retention_shortcut', { marks: res.marks, scene: a.launchScene });
          this.notify(`欢迎回来！获得 ${res.marks} 羽印`);
        };
        if (fromShortcut) return claim();
        this.openDialog({
          title: '添加到我的小程序', icon: 'star', bodyHeight: 54,
          body: '点击微信右上角「···」按钮，选择「添加到我的小程序」，下次从微信下拉即可一键开球！',
          cancel: '关闭', action: '知道了',
          submit: () => this.notify('下次从微信快捷入口进入，再来领取羽印'),
        });
      }, { primary: fromShortcut, tone: fromShortcut ? undefined : 'good', size: 12 });
    }
  };
};
