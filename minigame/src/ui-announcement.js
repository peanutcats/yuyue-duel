'use strict';
const releaseNotes = require('./release-notes');

// Replace the packaged image and its WeChat validity date together.
const invite = {
  name: '羽跃交流群',
  image: 'assets/images/test-group-qr.png',
  validBefore: '2026-12-30',
};
const expiresAt = Date.parse(invite.validBefore + 'T00:00:00+08:00');

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;
  function currentInvite(app) {
    const remote = app?.remoteAnnouncement?.invite;
    const cfg = remote && typeof remote.validBefore === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(remote.validBefore)
      ? { name: String(remote.name || invite.name), image: String(remote.image || invite.image), validBefore: remote.validBefore }
      : invite;
    const exp = Date.parse(cfg.validBefore + 'T00:00:00+08:00');
    const [, m, d] = cfg.validBefore.split('-').map(Number);
    return { ...cfg, expiresAt: Number.isFinite(exp) ? exp : expiresAt, validity: `${m} 月 ${d} 日前有效` };
  }

  P.drawGroupQr = function (x, y, size) {
    const cur = currentInvite(this.app);
    const cx = x + size / 2, cy = y + size / 2;
    if (Date.now() >= cur.expiresAt) {
      this.icon('clock', cx, cy - 23, 24, C.gold);
      this.text('群二维码已到期', cx, cy + 5, 15, C.text, 750, 'center');
      this.text('请留意后续公告', cx, cy + 27, 12, C.sub, 500, 'center');
      return;
    }
    this.app.qrExpiresAt = cur.expiresAt;
    if (!this.groupQr || this.groupQr.src !== cur.image) {
      const img = this.P.wx.createImage?.();
      const qr = this.groupQr = { img, src: cur.image, state: img ? 'loading' : 'error' };
      if (img) {
        const finish = state => {
          qr.state = state;
          if (this.groupQr === qr) this.app.requestDraw();
        };
        img.onload = () => finish('ready');
        img.onerror = () => finish('error');
        img.src = cur.image;
      }
    }
    const qr = this.groupQr;
    if (qr.state === 'error') {
      this.button('retry-group-qr', '重新加载群码', cx - 70, cy - 20, 140, 40,
        () => { this.groupQr = null; this.app.requestDraw(); }, { icon: 'retry', size: 13 });
      return;
    }
    if (qr.state === 'loading') {
      this.text('正在加载群码…', cx, cy, 13, C.sub, 600, 'center');
      return;
    }
    this.g.save();
    this.YY.rr(this.g, x, y, size, size, 6);
    this.g.clip();
    this.g.fillStyle = '#ffffff';
    this.g.fillRect(x, y, size, size);
    this.g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in this.g) this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(qr.img, x, y, size, size);
    this.g.restore();
  };

  // Native image menus need an actual local file on some WeChat clients.
  function nativeQrFile(wx, invite) {
    if (/^https:\/\//.test(invite.image)) return invite.image;
    const fs = wx.getFileSystemManager?.();
    if (!fs?.copyFileSync || !wx.env?.USER_DATA_PATH) return invite.image;
    const file = wx.env.USER_DATA_PATH + '/yuyue-group-' + invite.validBefore + '.png';
    try { fs.copyFileSync(invite.image, file); return file; }
    catch (_) { return invite.image; }
  }

  P.openGroupInvite = function () {
    const invite = currentInvite(this.app);
    if (Date.now() >= invite.expiresAt) { this.app.requestDraw(); return; }
    const wx = this.P.wx;
    const fallback = error => {
      if (this.app.screen === 'announcement' && !/cancel/i.test(error?.errMsg || '')) this.app.show('groupInvite');
    };
    if (!wx.previewImage) return fallback();
    try {
      const file = nativeQrFile(wx,invite);
      wx.previewImage({ urls: [file], current: file, showmenu: true, fail: fallback });
    } catch (error) { fallback(error); }
  };

  P.saveGroupQr = function () {
    const invite = currentInvite(this.app);
    if (Date.now() >= invite.expiresAt) { this.app.requestDraw(); return; }
    const wx = this.P.wx;
    const failed = error => {
      if (/cancel/i.test(error?.errMsg || '')) return;
      this.notify(/auth|deny/i.test(error?.errMsg || '') ? '请在微信设置中允许保存到相册' : '保存失败，可截图后从微信扫一扫打开');
    };
    try {
      const save = filePath => wx.saveImageToPhotosAlbum({ filePath,
        success: () => this.notify('群码已保存，打开微信扫一扫，从相册选择即可'), fail: failed });
      const file = nativeQrFile(wx,invite);
      if (/^https:\/\//.test(file)) wx.downloadFile({url:file,success:r=>{
        if (r.statusCode===200 && r.tempFilePath && Date.now()<invite.expiresAt) save(r.tempFilePath);
        else failed();
      },fail:failed});
      else save(file);
    } catch (error) { failed(error); }
  };

  P.announcementSkins = function (tx, stripY, textW) {
    const Y = this.YY, g = this.g;
    // Preload skin avatars & portraits once
    const art = Y.CharacterSprites;
    if (!this.forgeCover) {
      this.forgeCover = true;
      for (const id of ['tide', 'prism', 'forge', 'luna', 'vibe', 'tempest']) {
        art.watch(id, 'avatar', () => this.app.requestDraw());
        art.watch(id, 'portrait', () => this.app.requestDraw());
      }
    }

    const stripH = 68, sGap = textW < 460 ? 4 : 5;
    const skinCards = [
      { id: 'announcement-tide', art: 'tide', hero: 'canglan', heroName: '沧澜', name: '月澜汐影', sub: '签到 7 天', accent: '#6ceff6', onClick: () => this.openTide() },
      { id: 'announcement-prism', art: 'prism', hero: 'xiaohong', heroName: '小红', name: '星轨棱镜', sub: '大师赛通关', accent: '#98b4ff', onClick: () => this.openPrism() },
      { id: 'announcement-forge', art: 'forge', hero: 'dingding', heroName: '丁丁', name: '齿轮之心', sub: '月度排行', accent: C.gold, onClick: () => this.openForge() },
      { id: 'announcement-luna', art: 'luna', hero: 'xingxing', heroName: '星星', name: '月下美少女', sub: '大师赛通关', accent: '#b9a6ff', onClick: () => this.openLuna() },
      { id: 'announcement-vibe', art: 'vibe', hero: 'ranran', heroName: '冉冉', name: '酷甜电波', sub: '大师赛通关', accent: '#ff4fd8', onClick: () => this.openVibe() },
      { id: 'announcement-tempest', art: 'tempest', hero: 'lingfeng', heroName: '凌风', name: '飓风之子', sub: '大师赛通关', accent: '#38f3ea', fresh: true, onClick: () => this.openTempest() },
    ];
    const sW = (textW - sGap * (skinCards.length - 1)) / skinCards.length;
    skinCards.forEach((sc, idx) => {
      const cx0 = tx + idx * (sW + sGap), pressed = this.isPressed(sc.id);
      const fill = sc.fresh
        ? this.grad(cx0, stripY, cx0 + sW, stripY + stripH, [[0, pressed ? '#1d5b6e' : '#144156'], [1, '#091b2e']])
        : this.grad(cx0, stripY, cx0 + sW, stripY + stripH, [[0, pressed ? '#213852' : '#14273d'], [1, '#0b1829']]);
      this.rect(cx0, stripY, sW, stripH, fill, 8, this.alpha(sc.accent, sc.fresh ? .88 : .36), sc.fresh ? 1.45 : 1);
      // Top highlight accent strip for fresh showcase, subtle left bar for others
      if (sc.fresh) this.rect(cx0 + 10, stripY + 1, sW - 20, 2.2, sc.accent, 1.1);
      else this.rect(cx0 + 1, stripY + 12, 2.2, stripH - 24, this.alpha(sc.accent, .75), 1.2);
      const avS = Math.min(35, Math.max(24, Math.floor(sW - 14))), avX = cx0 + (sW - avS) / 2, avY = stripY + 5.5;
      const avImg = art.image(sc.art, 'avatar');
      g.save();
      Y.rr(g, avX, avY, avS, avS, 8); g.clip();
      g.fillStyle = '#0b1e30'; g.fillRect(avX, avY, avS, avS);
      if (avImg) g.drawImage(avImg, avX, avY, avS, avS);
      else this.portrait(sc.hero, avX, avY, avS);
      g.restore();
      this.rect(avX, avY, avS, avS, null, 8, this.alpha(sc.accent, sc.fresh ? .90 : .65), sc.fresh ? 1.3 : 1);
      const nameSize = Math.min(11, Math.max(8.5, (sW - 6) / Math.max(4, sc.name.length)));
      this.text(sc.name, cx0 + sW / 2, stripY + 49, nameSize, sc.fresh ? C.goldHi : C.text, 850, 'center', sW - 6);
      this.text(sc.sub, cx0 + sW / 2, stripY + 59.5, 8.0, sc.fresh ? '#9efcf6' : C.sub, 650, 'center', sW - 6);
      if (sc.fresh) {
        const bw = 15, bx = cx0 + sW - bw - 3, byy = stripY + 3.5;
        this.rect(bx, byy, bw, bw, sc.accent, 4.5);
        this.text('新', bx + bw / 2, byy + bw / 2 + .3, 8.2, '#061a24', 900, 'center');
      }
      this.buttons.push({ id: sc.id, label: sc.heroName + ' · ' + sc.name, x: cx0, y: stripY, w: sW, h: stripH, onClick: sc.onClick });
    });
    return stripY + stripH;
  };

  P.announcement = function () {
    this.menu();
    this.buttons = []; this.regions = [];
    this.rect(-this.originX / this.scale, -this.originY / this.scale,
      this.v.W / this.scale, this.v.H / this.scale, 'rgba(4,10,18,.84)', 0);

    const g = this.g, Y = this.YY, web = !!this.P.web;
    const w = Math.min(this.W - PAD * 2, web ? 720 : 860), x = (this.W - w) / 2;
    const top = Math.max(10, this.capB + 4), maxH = this.H - top - 10;
    const h = Math.min(Math.max(348, Math.min(448, maxH)), maxH);
    const stubW = web ? 0 : Math.min(214, Math.max(188, Math.round(w * .27))), split = x + w - stubW;
    const y = top + (maxH - h) / 2;
    const inset = 20, tx = x + inset, textW = split - tx - inset;

    // Outer container: refined dark navy blade with subtle gold top accent & clean right stub
    this.kineticBlade(x, y, w, h, { slantL: 6, accent: C.gold, top: '#132438', mid: '#102033', bot: '#0b1726' });
    if (stubW > 0) {
      this.rect(split, y + 2, stubW - 2, h - 4, 'rgba(5,13,24,.46)', 0);
      // Subtle vertical divider with soft top/bottom fade
      const divGrad = this.grad(split, y + 14, split, y + h - 14, [
        [0, 'rgba(155,205,240,0)'], [.15, 'rgba(155,205,240,.22)'],
        [.85, 'rgba(155,205,240,.22)'], [1, 'rgba(155,205,240,0)'],
      ]);
      this.rect(split, y + 14, 1, h - 28, divGrad, 0);
    }

    const tab = this.announcementTab || 'news', hdrY = y + 22;
    const scrollId = tab === 'news' ? 'announcement-body' : 'announcement-' + tab;
    this.circle(tx + 11, hdrY, 11, this.alpha(C.gold, .15), this.alpha(C.gold, .52), 1);
    this.icon('sound', tx + 11, hdrY, 12.5, C.goldHi);
    this.text('更新公告', tx + 29, hdrY + .5, 17, C.goldHi, 900);
    this.chip('v' + this.app.account.config.version, tx + 104, hdrY, '#38f3ea', { size: 10, h: 18 });
    const tabsW = Math.min(284, textW - 180);
    this.seg('announcement-tab', tx + textW - tabsW, y + 5, tabsW, 34,
      [['news','版本亮点'], ['skills','角色技能'], ['fixes','问题修复']], tab, value => {
        if (this.scrollVel) this.scrollVel[scrollId] = 0;
        this.announcementTab = value;
        this.app.requestDraw();
      }, { size: 12, color: C.goldHi });

    const divY = tab === 'news' ? this.announcementSkins(tx, y + 46, textW) + 8 : y + 46;
    this.rect(tx, divY, textW, 1, 'rgba(155,205,240,.16)', 0);
    this.rect(tx, divY - .5, 52, 2, this.grad(tx, 0, tx + 52, 0, [[0, '#38f3ea'], [1, C.gold]]), 1);

    // Keep time-sensitive notices first without hiding the installed version's highlights.
    const footerH = 46, by = y + h - footerH, checked = this.app.announcementMuted();
    const bodyY = divY + 8, bodyH = Math.max(48, by - 9 - bodyY);
    const compact = bodyH < 195;
    const lh = compact ? 16.5 : 18.5, padTop = compact ? 9 : 11, padBot = compact ? 9 : 11, cardGap = compact ? 8 : 10;
    const bodyW = Math.max(80, textW - 36), bulletW = Math.max(70, textW - 46);
    const remote = this.app.remoteAnnouncement?.notices;
    const rawNotices = tab === 'news' && remote?.length
      ? [...remote, ...releaseNotes.news.filter(note => !remote.some(item => item.title === note.title))]
      : releaseNotes[tab];
    const showTrial = tab === 'news' && Y.charTrialActive(Y.CHAR_TRIAL.id);
    const items = showTrial ? [{
      icon:'racket', accent:C.cyan, badge:'全员限免', featured:true,
      title:'新球友滕总 · 免费出战三天',
      body:`北京时间 ${Y.CHAR_TRIAL.dates}，所有玩家都能直接选用滕总。限免结束后可用 ${Y.CHAR_PRICES.tengzong} 羽印永久解锁。`,
    }, ...rawNotices] : rawNotices;
    const notices = items.map(item => {
      const normalized = { icon: item.icon || 'spark', accent: item.accent || C.gold, titleColor: item.titleColor || C.goldHi, badge: item.badge || '公告', ...item };
      if (normalized.bullets) {
        // Hide WeChat rewarded-video ad notes on the web build.
        const filtered = web ? normalized.bullets.filter(b => !b.includes('视频奖励') && !b.includes('广告奖励')) : normalized.bullets;
        const groups = filtered.map(b => this.richLines(b, bulletW, 11.8, 550));
        const bH = groups.reduce((s, ls, idx) => s + ls.length * lh + (idx ? 6 : 0), 0);
        return { ...normalized, groups, h: padTop + 28 + bH + padBot };
      }
      const lines = this.richLines(normalized.body, bodyW, 11.8, 550);
      return { ...normalized, lines, h: padTop + 28 + lines.length * lh + padBot };
    });
    const contentH = notices.reduce((sum, n, i) => sum + n.h + (i ? cardGap : 0), 0);
    const listW = contentH > bodyH ? textW - 9 : textW;
    const vCenter = contentH < bodyH ? Math.floor((bodyH - contentH) / 2) : 0;
    this.scrollArea(scrollId, tx, bodyY, textW, bodyH, contentH, sy => {
      let curY = sy + vCenter;
      for (const item of notices) {
        const fill = item.featured
          ? this.grad(tx, curY, tx + listW, curY + item.h, [[0, this.alpha(item.accent, .16)], [.52, 'rgba(15,31,50,.88)'], [1, 'rgba(9,19,32,.92)']])
          : this.grad(tx, curY, tx + listW, curY + item.h, [[0, this.alpha(item.accent, .09)], [.55, 'rgba(13,26,42,.80)'], [1, 'rgba(8,17,30,.86)']]);
        this.rect(tx, curY, listW, item.h, fill, 9, this.alpha(item.accent, item.featured ? .54 : .26), item.featured ? 1.15 : 1);
        this.rect(tx + 1, curY + 9, 3, item.h - 18, item.accent, 1.5);
        const titleCy = curY + padTop + 9;
        this.circle(tx + 19, titleCy, 9.5, this.alpha(item.accent, .18), this.alpha(item.accent, .50), .9);
        this.icon(item.icon, tx + 19, titleCy, 11, item.accent);
        const bw = this.measure(item.badge, 9.5, 800) + 14;
        this.rect(tx + listW - bw - 10, titleCy - 8.5, bw, 17, this.alpha(item.accent, item.featured ? .24 : .15), 4.5, this.alpha(item.accent, .52), .85);
        this.text(item.badge, tx + listW - bw / 2 - 10, titleCy + .3, 9.5, item.titleColor, 800, 'center');
        this.text(item.title, tx + 35, titleCy + .3, 13.5, item.titleColor, 850, 'left', listW - bw - 54);
        // Subtle rule separating card title from update bullets
        this.rect(tx + 14, curY + padTop + 22, listW - 28, 1, this.alpha(item.accent, .14), 0);
        let ly = curY + padTop + 28;
        if (item.groups) {
          for (const ls of item.groups) {
            this.circle(tx + 18, ly + lh * .48, 2.3, item.accent);
            this.richDraw(ls, tx + 27, ly + lh / 2, lh, 11.8, '#cde0f0', 550);
            ly += ls.length * lh + 6;
          }
        } else {
          this.richDraw(item.lines, tx + 15, ly + lh / 2, lh, 11.8, '#cde0f0', 550);
        }
        curY += item.h + cardGap;
      }
    }, { bleed: 2 });

    // scrollArea already fades the edge while more content remains.
    const more = contentH - bodyH - this.scroll[scrollId] > 2;
    if (more) {
      const mid = tx + (textW + 128 - (this.P.web ? 106 : 216)) / 2;
      this.icon('up', mid - 28, by + 20, 11, C.cyan);
      this.text('上滑查看更多', mid + 9, by + 20, 10, C.cyan, 650, 'center');
    }
    this.rect(tx, by - 7, textW, 1, 'rgba(155,205,240,.16)', 0);
    const cbY = by + 11;
    this.rect(tx, cbY, 17, 17, checked ? C.gold : '#0c1a2a', 4, checked ? C.gold : 'rgba(165,205,235,.45)', 1.2);
    if (checked) this.icon('check', tx + 8.5, cbY + 8.5, 13, C.ink);
    this.text('今日不再显示', tx + 24, cbY + 8.5, 13, C.sub, 650);
    this.buttons.push({ id: 'mute-announcement', label: '今日不再显示', x: tx - 4, y: by, w: 128, h: 38,
      onClick: () => this.app.toggleAnnouncementDay() });
    const closeW = 106, closeX = split - inset - closeW;
    if (!this.P.web) {
      const clubW = 102, clubX = closeX - clubW - 8;
      this.button('announcement-club', '去游戏圈', clubX, by + 2, clubW, 35, () => this.app.openCommunity('club'),
        { icon: 'users', tone: 'good', size: 12.5 });
    }
    this.button('back', '知道了', closeX, by + 2, closeW, 35, () => {
      this.announcementTab = 'news';
      this.app.closeAnnouncement();
    }, { primary: true, size: 14 });

    // ============ 5. RIGHT COMMUNITY CARD (WeChat Group QR - WeChat only) ============
    if (!stubW) return;
    const invite = currentInvite(this.app), { expiresAt, validity } = invite;
    const current = Date.now() < expiresAt;
    const cx = split + stubW / 2, padS = 18;
    const qrSize = Math.floor(Math.min(stubW - padS * 2 - 12, h - 156, 174));
    const blockH = 26 + 22 + qrSize + 14 + 34 + 22;
    const sy0 = Math.round(y + Math.max(16, (h - blockH) / 2));

    // Title centered cleanly on row 1, status pill centered cleanly on row 2 (never collides!)
    this.text(invite.name, cx, sy0 + 10, 17, C.goldHi, 900, 'center', stubW - 20);
    if (current) {
      this.chip('群码已更新', cx, sy0 + 32, C.green, { size: 9.5, h: 18, align: 'center' });
    } else {
      this.chip('敬请留意更新', cx, sy0 + 32, C.sub, { size: 9.5, h: 18, align: 'center' });
    }
    const qy = sy0 + 50, qx = Math.round(cx - qrSize / 2);
    // Crisp framed QR card
    this.rect(qx - 7, qy - 7, qrSize + 14, qrSize + 14, 'rgba(255,255,255,.045)', 10, this.alpha(C.gold, .34), 1.1);
    this.drawGroupQr(qx, qy, qrSize);
    if (Date.now() >= expiresAt) return;
    if (this.groupQr?.state === 'ready') this.buttons.push({ id: 'expand-group-qr', label: '放大群二维码',
      x: qx, y: qy, w: qrSize, h: qrSize, onClick: () => this.app.show('groupInvite') });
    const btnW = Math.min(stubW - padS * 2, qrSize + 14);
    this.button('join-group', '加入交流群', cx - btnW / 2, qy + qrSize + 14, btnW, 34, () => this.openGroupInvite(), { icon: 'users', size: 13 });
    this.text('长按群码 · ' + validity, cx, qy + qrSize + 62, 10.5, C.sub, 550, 'center', stubW - 16);
  };

  P.groupInvite = function () {
    const invite=currentInvite(this.app), {expiresAt}=invite;
    this.header(invite.name);
    const top = Math.max(50, this.capB + 4), wx = this.P.wx;
    const size = Math.floor(Math.min(this.H - top - 77, this.W - PAD * 2, 424));
    const y = Math.round((this.H - top - 77 - size) / 2 + top);
    this.drawGroupQr(Math.round((this.W - size) / 2), y, size);
    if (Date.now() >= expiresAt) return;
    if (wx.saveImageToPhotosAlbum) {
      this.button('save-group-qr', '保存群码到相册', this.W / 2 - 93, y + size + 6, 186, 35,
        () => this.saveGroupQr(), { size: 14 });
      this.text('在微信扫一扫中，从相册选择群码进群。', this.W / 2, y + size + 56, 13, C.sub, 600, 'center');
    } else {
      this.text('截图后，打开微信扫一扫，从相册选择群码进群。', this.W / 2, y + size + 29, 14, C.sub, 600, 'center');
    }
  };
};
