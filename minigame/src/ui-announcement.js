'use strict';

// Replace the packaged image and its WeChat validity date together.
const invite = {
  name: '羽跃交流群',
  image: 'assets/images/test-group-qr.png',
  validBefore: '2026-12-12',
};
const expiresAt = Date.parse(invite.validBefore + 'T00:00:00+08:00');
const [, month, day] = invite.validBefore.split('-').map(Number);
const validity = `${month} 月 ${day} 日前有效`;

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  P.drawGroupQr = function (x, y, size) {
    const cx = x + size / 2, cy = y + size / 2;
    if (Date.now() >= expiresAt) {
      this.icon('clock', cx, cy - 23, 24, C.gold);
      this.text('群二维码已到期', cx, cy + 5, 15, C.text, 750, 'center');
      this.text('请留意后续公告', cx, cy + 27, 12, C.sub, 500, 'center');
      return;
    }
    if (!this.groupQr) {
      const img = this.P.wx.createImage?.();
      const qr = this.groupQr = { img, state: img ? 'loading' : 'error' };
      if (img) {
        const finish = state => {
          qr.state = state;
          if (this.groupQr === qr) this.app.requestDraw();
        };
        img.onload = () => finish('ready');
        img.onerror = () => finish('error');
        img.src = invite.image;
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
    this.g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in this.g) this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(qr.img, x, y, size, size);
    this.g.restore();
  };

  // Native image menus need an actual local file on some WeChat clients.
  function nativeQrFile(wx) {
    const fs = wx.getFileSystemManager?.();
    if (!fs?.copyFileSync || !wx.env?.USER_DATA_PATH) return invite.image;
    const file = wx.env.USER_DATA_PATH + '/yuyue-group-qr.png';
    try { fs.copyFileSync(invite.image, file); return file; }
    catch (_) { return invite.image; }
  }

  P.openGroupInvite = function () {
    if (Date.now() >= expiresAt) { this.app.requestDraw(); return; }
    const wx = this.P.wx;
    const fallback = error => {
      if (this.app.screen === 'announcement' && !/cancel/i.test(error?.errMsg || '')) this.app.show('groupInvite');
    };
    if (!wx.previewImage) return fallback();
    try {
      const file = nativeQrFile(wx);
      wx.previewImage({ urls: [file], current: file, showmenu: true, fail: fallback });
    } catch (error) { fallback(error); }
  };

  P.saveGroupQr = function () {
    if (Date.now() >= expiresAt) { this.app.requestDraw(); return; }
    const wx = this.P.wx;
    const failed = error => {
      if (/cancel/i.test(error?.errMsg || '')) return;
      this.notify(/auth|deny/i.test(error?.errMsg || '') ? '请在微信设置中允许保存到相册' : '保存失败，可截图后从微信扫一扫打开');
    };
    try {
      wx.saveImageToPhotosAlbum({ filePath: nativeQrFile(wx),
        success: () => this.notify('群码已保存，打开微信扫一扫，从相册选择即可'),
        fail: failed });
    } catch (error) { failed(error); }
  };

  P.announcement = function () {
    this.menu();
    this.buttons = []; this.regions = [];
    this.rect(-this.originX / this.scale, -this.originY / this.scale,
      this.v.W / this.scale, this.v.H / this.scale, 'rgba(4,11,19,.80)', 0);

    const w = Math.min(this.W - PAD * 2, 880), x = (this.W - w) / 2;
    const top = Math.max(12, this.capB + 4), h = Math.min(346, this.H - top - 10);
    const y = top + (this.H - top - 10 - h) / 2;
    const stubW = Math.min(268, Math.round(w * .34)), split = x + w - stubW;
    const inset = 22, tx = x + inset, textW = split - tx - inset;
    this.kineticBlade(x, y, w, h, { slantL: 6, accent: C.gold, top: C.panelTop, mid: '#192d43', bot: C.panelBot });
    this.rect(split, y + 2, stubW - 2, h - 4, 'rgba(6,16,28,.40)', 0);
    for (let lineY = y + 12; lineY < y + h - 12; lineY += 9) this.rect(split, lineY, 1, 4, C.line, 0);

    this.icon('sound',tx+7,y+20,14,C.gold);
    this.text('游戏公告',tx+21,y+20,13,C.goldHi,800);
    this.chip('最新版本',tx+82,y+20,C.cyan,{size:9.5,h:18});
    this.gearThumb(this.YY.gear('r_light'),split-97,y+2,72,72,{bare:true});
    this.shuttle(split-93,y+40,18);
    this.text('致各位球友',tx,y+49,26,C.text,900,'left',split-104-tx);
    this.rect(tx,y+71,textW,1,C.line,0);
    this.rect(tx,y+70,48,3,this.grad(tx,0,tx+48,0,[[0,C.goldHi],[1,C.gold]]),1);

    const by=y+h-48,checked=this.app.announcementMuted(),bodyY=y+80,bodyH=Math.max(40,by-9-bodyY);
    const greet='谢谢大家一直以来的支持和认可。看到你们来打球，还愿意和我聊聊玩得怎么样，我真的很开心。';
    const greetLines=this.lines(greet,textW,11.5,550),lh=16,greetLh=15.5,padTop=9,padBot=9,cardGap=8;
    const bodyW=Math.max(80,textW-26),bulletW=Math.max(70,textW-36);
    const notices=[
      {
        icon:'racket',accent:C.gold,titleColor:C.goldHi,badge:'玩法',featured:true,
        title:'羽冠试炼玩法更新',
        bullets:[
          '这次重新调整了各关难度。报名时可以选自己喜欢的打法，赢球后也更容易拿到适合这套打法的牌。',
          '首幕赢球摘星还有机会开藏宝室。期待大家来闯关、{冲榜}！',
        ],
      },
      {
        icon:'trophy',accent:C.cyan,titleColor:C.cyan,badge:'页面',
        title:'排行榜和个人信息页升级',
        body:'排行榜和个人信息页都做了整体调整，查排名、看战绩更方便。后续我也会根据{匹配排行榜}和{锦标赛排行榜}的名次发放奖励。',
      },
      {
        icon:'users',accent:C.green,titleColor:C.green,badge:'游戏圈',
        title:'希望大家打得开心',
        body:'有哪里不好用，或者有什么想玩的，欢迎告诉我。也欢迎{加群}或到{游戏圈}聊打法、约球。期待听到你们的想法。',
      },
    ].map(item=>{
      if(item.bullets){
        const groups=item.bullets.map(b=>this.richLines(b,bulletW,11.5,550));
        const bH=groups.reduce((s,ls,idx)=>s+ls.length*lh+(idx?4:0),0);
        return {...item,groups,h:padTop+22+bH+padBot};
      }
      const lines=this.richLines(item.body,bodyW,11.5,550);
      return {...item,lines,h:padTop+22+lines.length*lh+padBot};
    });
    const contentH=greetLines.length*greetLh+7+notices.reduce((sum,n,i)=>sum+n.h+(i?cardGap:0),0);
    this.scrollArea('announcement-body',tx,bodyY,textW,bodyH,contentH,sy=>{
      let curY=sy;
      greetLines.forEach((ln,i)=>this.text(ln,tx,curY+greetLh/2+i*greetLh,11.5,'#eee3cf',550));
      curY+=greetLines.length*greetLh+7;
      for(const item of notices){
        const fill=item.featured?this.grad(tx,curY,tx+textW,curY+item.h,[[0,'rgba(64,49,22,.46)'],[.55,'rgba(16,28,44,.72)'],[1,'rgba(8,17,29,.76)']]):'rgba(8,17,29,.60)';
        this.rect(tx,curY,textW,item.h,fill,7,this.alpha(item.accent,item.featured?.55:.24),item.featured?1.2:1);
        this.rect(tx+1,curY+6,3,item.h-12,item.accent,1.5);
        if(item.featured)this.rect(tx+6,curY+1,textW-12,1.5,this.grad(tx,0,tx+textW,0,[[0,C.goldHi],[.5,this.alpha(C.gold,.3)],[1,'rgba(255,255,255,0)']]),0);
        const titleCy=curY+padTop+9;
        this.circle(tx+18,titleCy,9.5,this.alpha(item.accent,.16),this.alpha(item.accent,.48),.9);
        this.icon(item.icon,tx+18,titleCy,11.5,item.accent);
        const bw=this.measure(item.badge,9.5,800)+12;
        this.rect(tx+textW-bw-8,titleCy-8.5,bw,17,this.alpha(item.accent,item.featured?.24:.14),4,this.alpha(item.accent,.55),.85);
        this.text(item.badge,tx+textW-bw/2-8,titleCy+.3,9.5,item.titleColor,800,'center');
        this.text(item.title,tx+33,titleCy,13.5,item.titleColor,850,'left',textW-bw-48);
        let ly=curY+padTop+24;
        if(item.groups){
          for(const ls of item.groups){
            this.circle(tx+17,ly+lh*.48,2.2,item.accent);
            this.richDraw(ls,tx+25,ly+lh/2,lh,11.5,C.sub,550);
            ly+=ls.length*lh+4;
          }
        }else{
          this.richDraw(item.lines,tx+14,ly+lh/2,lh,11.5,C.sub,550);
        }
        curY+=item.h+cardGap;
      }
    },{bleed:2});

    this.rect(tx, by - 9, textW, 1, C.line, 0);
    this.rect(tx, by + 10, 18, 18, checked ? C.gold : C.panelBot, 3, checked ? C.gold : C.dim);
    if (checked) this.icon('check', tx + 9, by + 19, 14, C.ink);
    this.text('今日不再显示', tx + 26, by + 19, 14, C.sub, 650);
    this.buttons.push({ id: 'mute-announcement', label: '今日不再显示', x: tx - 4, y: by - 2, w: 133, h: 42,
      onClick: () => this.app.toggleAnnouncementDay() });
    const closeW = 104, closeX = split - inset - closeW;
    if (!this.P.web) {
      const clubW = 106, clubX = closeX - clubW - 8;
      this.button('announcement-club', '去游戏圈', clubX, by, clubW, 38, () => this.app.openCommunity('club'),
        { icon: 'users', tone: 'good', size: 13 });
    }
    this.button('back', '知道了', closeX, by, closeW, 38, () => this.app.closeAnnouncement(), { primary: true, size: 15 });

    const cx = split + stubW / 2, size = Math.floor(Math.min(stubW - 42, h - 132, 182));
    const qy = y + (h - size - 126) / 2 + 44, qx = Math.round(cx - size / 2);
    this.text(invite.name, cx, qy - 24, 18, C.goldHi, 850, 'center');
    this.rect(qx - 6, Math.round(qy) - 6, size + 12, size + 12, 'rgba(255,255,255,.04)', 8, this.alpha(C.gold, .32), 1);
    this.drawGroupQr(qx, Math.round(qy), size);
    if (Date.now() >= expiresAt) return;
    if (this.groupQr?.state === 'ready') this.buttons.push({ id: 'expand-group-qr', label: '放大群二维码',
      x: qx, y: qy, w: size, h: size, onClick: () => this.app.show('groupInvite') });
    this.button('join-group', '加入交流群', cx - size / 2, qy + size + 8, size, 35, () => this.openGroupInvite(), { icon: 'users', size: 14 });
    this.text('打开后长按群码 · ' + validity, cx, qy + size + 59, 11, C.sub, 550, 'center', stubW - 14);
  };

  P.groupInvite = function () {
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
