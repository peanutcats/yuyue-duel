'use strict';
// The native game's unified visual & motion contract:
// 「球馆幕前 · Kinetic Court」— living badminton arena + precision-angled sport blades + court-line typography.
// Character/venue art retains its own signature colors; UI chrome uses high-contrast stadium obsidian & shuttle gold.
const colors = Object.freeze({
  ink:'#101d2e', text:'#fff8ec', sub:'#d2e2f0', dim:'#a1bad0', line:'rgba(154,205,240,.24)',
  panelTop:'#243e59', panelBot:'#132438', gold:'#ffcf76', goldHi:'#ffebb3', goldLo:'#e2a03c', goldLip:'#996226',
  red:'#ff968b', cyan:'#86dcff', green:'#9ee4b8', purple:'#c8b5f8', orange:'#f9b67c',
  bg:'#0a1422', glass:'rgba(187,217,240,.05)', hair:'rgba(154,205,240,.14)', edge:'#6386a3',
  deep:'#070e18', inkPanel:'#132236',
});

const surface = {stock:colors.goldHi,accent:colors.gold,field:'#2e4b63',panel:colors.panelTop,deep:colors.panelBot};

function install(UI, PAD) {
  const P = UI.prototype, C = colors;

  P.pageStyle = function() { return surface; };
  P.titleTicket = function(title,x,y,maxWidth,size=22){
    const weight=850,w=Math.min(maxWidth,this.measure(title,size,weight)+23);
    if(w<24)return 0;
    const g=this.g;g.save();g.translate(x+3,y+16);g.rotate(.13);
    this.rect(-1.5,-11,3,22,this.grad(0,-11,0,11,[[0,C.goldHi],[1,C.goldLip]]),0);g.restore();
    this.text(title,x+12,y+16,size,C.text,weight,'left',w-18);
    return w;
  };
  // ---------- 轻量动效工具：服务反馈与空间连续性，绝不拖慢或阻塞交互 ----------
  P.easeOut = function (t) {
    const u = 1 - Math.max(0, Math.min(1, t));
    return 1 - u * u * u;
  };
  /** 屏幕切入平滑进度 (0..1)：单帧静止测试或首帧立即可读，60fps 下流畅滑入且从不偏移命中区 */
  P.enterProgress = function (delay = 0, dur = .20) {
    if (this.enterAt == null) return 1;
    const elapsed = this.now - this.enterAt;
    if (elapsed <= .001 || elapsed >= delay + dur) return 1;
    if (elapsed <= delay) return 0;
    return this.easeOut((elapsed - delay) / dur);
  };
  /** 记录一次轻触反馈脉冲（不阻塞、不挤动布局，220ms 自然消散） */
  P.emitTap = function (btn) {
    if (!btn || !(btn.w > 0 && btn.h > 0)) return;
    if (!this.tapFx) this.tapFx = [];
    this.tapFx.push({ x: btn.x, y: btn.y, w: btn.w, h: btn.h, at: this.P.now() / 1000 });
    if (this.tapFx.length > 4) this.tapFx.shift();
  };
  P.drawTapFx = function () {
    const fx = this.tapFx;
    if (!fx || !fx.length) return;
    const g = this.g, now = this.now;
    let keep = 0;
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i], age = now - f.at;
      if (age < 0 || age > .24) continue;
      fx[keep++] = f;
      const t = this.easeOut(age / .24), pad = t * 5;
      g.save();
      g.globalAlpha = (1 - t) * .42;
      this.rect(f.x - pad, f.y - pad * .55, f.w + pad * 2, f.h + pad * 1.1, null, 8 + pad * .5, C.goldHi, 1.4 - t * .6);
      g.restore();
    }
    fx.length = keep;
  };

  /** 构建斜切运动羽翼路径（用于首页与枢纽入口，打破传统圆角功能卡片） */
  P.bladePath = function (x, y, w, h, slantL = 12, slantR = 0) {
    const g = this.g;
    // slantL > 0: 顶部向左收进 slantL (即左缘斜向右上方); slantR < 0: 底部向左收进 |slantR|
    const tl = x + Math.max(0, slantL), bl = x + Math.max(0, -slantL);
    const tr = x + w - Math.max(0, slantR), br = x + w - Math.max(0, -slantR);
    g.beginPath();
    g.moveTo(tl, y);
    g.lineTo(tr, y);
    g.lineTo(br, y + h);
    g.lineTo(bl, y + h);
    g.closePath();
    return { tl, bl, tr, br };
  };

  /** 保证深色服装角色（如黑裙朱朱）在深底舞台上也有清晰可见的主题光色 */
  P.vibrantAccent = function (hex, fallback = C.gold) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return fallback;
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255;
    const lum = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
    if (lum >= 0.36) return hex;
    return this.mixHex ? this.mixHex(hex, fallback, 0.58) : fallback;
  };

  /**
   * 赛场折光斜切刃面：打破圆角功能卡片，用球场边界线与斜切光刃构建高辨识度交互入口。
   * openRight: true 时取消右缘封闭盒框，让刃面如球场光带般自然汇入背景，彻底告别卡片盒感。
   */
  P.kineticBlade = function (x, y, w, h, opt = {}) {
    const g = this.g, pressed = !!opt.pressed, accent = opt.accent || C.gold;
    const slantL = opt.slantL ?? 12, slantR = opt.slantR ?? 0, openRight = !!opt.openRight;
    const top = opt.top || 'rgba(22,42,64,.88)', mid = opt.mid || 'rgba(13,27,44,.90)', bot = opt.bot || 'rgba(8,17,30,.94)';

    // 轻触时仅微沉 1px + 边缘提亮，无任何布局位移
    const dy = pressed ? 1 : 0;
    g.save();
    // 贴地投影（开放式光带仅保留轻柔和底影）
    if (!pressed && !openRight) {
      this.bladePath(x + 2, y + 5, w, h, slantL, slantR);
      g.fillStyle = 'rgba(2,6,14,.36)';
      g.fill();
    }

    // 主体填充
    const pts = this.bladePath(x, y + dy, w, h, slantL, slantR);
    if (openRight) {
      g.fillStyle = this.grad(x, y + dy, x + w, y + dy, [
        [0, top], [.58, mid], [.88, bot], [1, 'rgba(6,13,24,.34)'],
      ]);
    } else {
      g.fillStyle = this.grad(x, y + dy, x + w * .65, y + dy + h, [[0, top], [.52, mid], [1, bot]]);
    }
    g.fill();

    // 裁剪内部绘制环境光、球场细线与流光
    g.save();
    g.clip();

    // 左侧前导色光晕（指向视觉重心）
    const leadGlow = g.createRadialGradient(pts.tl + 10, y + dy + h * .45, 0, pts.tl + 10, y + dy + h * .45, w * .62);
    leadGlow.addColorStop(0, this.alpha(accent, opt.glowAlpha ?? (pressed ? .30 : .19)));
    leadGlow.addColorStop(.55, this.alpha(accent, .04));
    leadGlow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = leadGlow;
    g.fillRect(x, y + dy, w, h);

    // 顶部细微球馆折光
    const sheenH = Math.min(h * .30, 24);
    const topSheen = g.createLinearGradient(x, y + dy, x, y + dy + sheenH);
    topSheen.addColorStop(0, 'rgba(255,255,255,.075)');
    topSheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = topSheen;
    g.fillRect(x, y + dy, w, sheenH);

    // 可选周期轻量扫光（仅用于主焦点，克制不抢眼）
    if (opt.sheen) {
      const cycle = (this.now * .24) % 1;
      if (cycle < .28) {
        const u = cycle / .28, sx = x - w * .2 + u * w * 1.45;
        const sg = g.createLinearGradient(sx - 36, y + dy, sx + 36, y + dy + h);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(.5, this.alpha(accent, .12));
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sg;
        g.beginPath();
        g.moveTo(sx - 18, y + dy);
        g.lineTo(sx + 28, y + dy);
        g.lineTo(sx - 4, y + dy + h);
        g.lineTo(sx - 50, y + dy + h);
        g.closePath();
        g.fill();
      }
    }

    if (pressed) {
      g.fillStyle = this.alpha(accent, .13);
      g.fillRect(x, y + dy, w, h);
    }
    g.restore();

    // 轮廓线条：openRight 模式仅绘上下渐隐球场边线，彻底去除封闭卡片框感
    if (openRight) {
      g.fillStyle = this.grad(pts.tl, y + dy, pts.tr, y + dy, [
        [0, this.alpha(accent, pressed ? .95 : (opt.rimAlpha ?? .72))],
        [.52, 'rgba(186,226,255,.22)'],
        [1, 'rgba(186,226,255,0)'],
      ]);
      g.fillRect(pts.tl, y + dy, Math.max(0, pts.tr - pts.tl), 1.15);
      g.fillStyle = this.grad(pts.bl, y + dy + h, pts.br, y + dy + h, [
        [0, this.alpha(accent, .42)],
        [.46, 'rgba(154,205,240,.14)'],
        [1, 'rgba(154,205,240,0)'],
      ]);
      g.fillRect(pts.bl, y + dy + h - 1, Math.max(0, pts.br - pts.bl), 1);
    } else {
      this.bladePath(x, y + dy, w, h, slantL, slantR);
      g.strokeStyle = this.grad(pts.tl, y + dy, pts.br, y + dy + h, [
        [0, this.alpha(accent, pressed ? .92 : (opt.rimAlpha ?? .62))],
        [.38, this.alpha(accent, .22)],
        [1, 'rgba(154,205,240,.14)'],
      ]);
      g.lineWidth = pressed ? 1.5 : (opt.borderWidth ?? 1.1);
      g.stroke();
      g.fillStyle = this.grad(pts.tl, y + dy, pts.tr, y + dy, [
        [0, this.alpha(accent, .55)],
        [.45, 'rgba(255,255,255,.20)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      g.fillRect(pts.tl + (opt.accentWidth ?? 3.2), y + dy + .8, Math.max(0, pts.tr - pts.tl - (opt.accentWidth ?? 3.2) - 4), 1);
    }

    // 标志性斜切前导光刃（紧贴左斜边）
    const barW = opt.accentWidth ?? 3.2;
    g.fillStyle = this.grad(pts.tl, y + dy, pts.bl, y + dy + h, [
      [0, pressed ? '#ffffff' : C.goldHi === accent ? C.goldHi : accent],
      [.65, accent],
      [1, this.alpha(accent, .38)],
    ]);
    g.beginPath();
    g.moveTo(pts.tl, y + dy);
    g.lineTo(pts.tl + barW, y + dy);
    g.lineTo(pts.bl + barW, y + dy + h);
    g.lineTo(pts.bl, y + dy + h);
    g.closePath();
    g.fill();

    g.restore();
    return pts;
  };

  // 全站通用建筑感运动表面：收窄圆角 (8px)，强调球场线锋芒与方向折光，告别臃肿圆角卡片。
  P.inkSurface = function (x, y, w, h, opt = {}) {
    const pressed = opt.pressed, primary = opt.primary, selected = opt.selected, r = opt.radius ?? 8, g = this.g;
    const style=this.pageStyle();
    const top = opt.danger ? '#48393d' : primary ? style.stock : selected ? style.field : opt.top || style.panel;
    const mid = opt.danger ? '#383034' : primary ? '#f4bc59' : selected ? style.panel : opt.mid || null;
    const bot = opt.danger ? '#2c272b' : primary ? C.goldLo : selected ? style.deep : opt.bottom || style.deep;
    if (!opt.flat) {
      this.rect(x, y + 3, w, h, 'rgba(3,10,19,.42)', r);
      this.rect(x, y + 1.5, w, h, 'rgba(3,10,19,.25)', r);
    }
    const stops = mid ? [[0, top], [.54, mid], [1, bot]] : [[0,top],[1,bot]];
    const border = opt.danger ? C.red : opt.stroke || (selected || primary ? style.accent : this.grad(x, y, x + w, y + h, [
      [0, 'rgba(206,234,255,.32)'], [.46, 'rgba(154,205,240,.14)'], [1, 'rgba(110,165,210,.08)'],
    ]));
    this.rect(x, y, w, h, this.grad(x, y, x + w * .22, y + h, stops), r, border, selected || primary ? 1.35 : 1);
    if (!opt.flat && w > 34 && h > 24) {
      g.save();
      g.beginPath();
      this.YY.rr(g, x, y, w, h, r);
      g.clip();
      const sheenH = Math.min(h * .34, 16);
      g.fillStyle = this.grad(x, y, x, y + sheenH, [
        [0, primary ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.08)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      g.fillRect(x, y, w, sheenH);
      g.fillStyle = this.grad(x, y, x + w, y, [
        [0, 'rgba(255,255,255,0)'],
        [.24, primary ? 'rgba(255,252,235,.58)' : 'rgba(230,245,255,.24)'],
        [.74, primary ? 'rgba(255,252,235,.22)' : 'rgba(230,245,255,.08)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      g.fillRect(x + r * .5, y + 1, Math.max(0, w - r), 1);
      if(primary){
        g.fillStyle='rgba(101,84,60,.22)';g.fillRect(x,y+h-1.4,w,1.4);
      }
      g.restore();
    }
    if (opt.accent) { this.rect(x + 10, y + 1, Math.min(44, w - 20), 2, opt.accent, 1); }
    if (pressed) this.rect(x, y, w, h, primary ? 'rgba(255,255,255,.16)' : 'rgba(224,244,255,.11)', r);
  };

  /** 确保子页面离屏球馆背景缓存有效（支持尺寸变化重建与内存告警释放） */
  P.ensureInkPaper = function (w, h) {
    const key=[this.W,this.H,this.scale,this.app.R.dpr].join(':');
    if(this.inkPaper?.key===key)return this.inkPaper;
    const res=Math.min(1.5,this.res?.()||1);
    const cv=this.YY.platform.createCanvas();cv.width=Math.ceil(w*res);cv.height=Math.ceil(h*res);
    const c=cv.getContext('2d');c.setTransform(res,0,0,res,0,0);
    const fill=c.createLinearGradient(0,0,w*.9,h);
    fill.addColorStop(0,'#142333');fill.addColorStop(.48,'#0e1d2f');fill.addColorStop(1,'#060c14');
    c.fillStyle=fill;c.fillRect(0,0,w,h);
    const daylight=c.createRadialGradient(w*.41,h*.17,0,w*.41,h*.17,w*.62);
    daylight.addColorStop(0,'rgba(101,144,188,.12)');daylight.addColorStop(1,'rgba(101,144,188,0)');
    c.fillStyle=daylight;c.fillRect(0,0,w,h);
    for(const [offset,width,alpha] of [[-.19,.12,.022],[.13,.18,.032],[.45,.075,.045],[.69,.15,.022]]){
      const x=offset*w, shift=w*.34;
      c.beginPath();c.moveTo(x,h);c.lineTo(x+shift,0);c.lineTo(x+shift+w*width,0);c.lineTo(x+w*width,h);c.closePath();
      c.fillStyle='rgba(137,184,222,'+alpha+')';c.fill();
    }
    c.strokeStyle='rgba(140,184,218,.045)';c.lineWidth=1;
    for(const y of [.38,.57,.80,.92]){
      c.beginPath();c.moveTo(0,h*y);c.lineTo(w,h*y);c.stroke();
    }
    // 细微材质颗粒
    c.fillStyle = '#ffffff';
    for (let i = 0; i < w * h / 3200; i++) { c.globalAlpha = .011 + (i % 3) * .004; c.fillRect((i * 73.7) % w, (i * 191.3) % h, 1, 1); }
    c.globalAlpha = 1;
    // 柔和暗角
    const vig = c.createRadialGradient(w * .48, h * .44, h * .26, w * .5, h * .5, h * 1.04);
    vig.addColorStop(0, '#00000000'); vig.addColorStop(1, '#00000042');
    c.fillStyle = vig; c.fillRect(0, 0, w, h);
    this.inkPaper = { key, cv };
    return this.inkPaper;
  };

  P.ensureHomeCurtain = function () {
    const { W: w, H: h } = this.v;
    const key = w + ':' + h;
    if (this.homeCurtain?.key === key) return this.homeCurtain.cv;
    const cv = this.YY.platform.createCanvas();
    cv.width = Math.ceil(w / 2); cv.height = Math.ceil(h / 2);
    const g = cv.getContext('2d');
    const horizontal = g.createLinearGradient(0, 0, cv.width, 0);
    horizontal.addColorStop(0, 'rgba(6,14,26,.72)');
    horizontal.addColorStop(.26, 'rgba(7,16,30,.50)');
    horizontal.addColorStop(.48, 'rgba(7,15,28,.62)');
    horizontal.addColorStop(.72, 'rgba(6,13,24,.84)');
    horizontal.addColorStop(1, 'rgba(5,11,21,.92)');
    g.fillStyle = horizontal;
    g.fillRect(0, 0, cv.width, cv.height);
    const vertical = g.createLinearGradient(0, 0, 0, cv.height);
    vertical.addColorStop(0, 'rgba(5,12,22,.82)');
    vertical.addColorStop(.20, 'rgba(6,14,26,.16)');
    vertical.addColorStop(.70, 'rgba(6,14,26,.22)');
    vertical.addColorStop(1, 'rgba(5,11,20,.88)');
    g.fillStyle = vertical;
    g.fillRect(0, 0, cv.width, cv.height);
    const wash = g.createRadialGradient(cv.width * .4, 0, 0, cv.width * .4, 0, cv.width * .68);
    wash.addColorStop(0, 'rgba(114,161,203,.12)'); wash.addColorStop(1, 'rgba(114,161,203,0)');
    g.fillStyle = wash; g.fillRect(0, 0, cv.width, cv.height);
    this.homeCurtain = { key, cv };
    return cv;
  };

  P.inkBackdrop = function (kind = 'page') {
    const g = this.g, x = -this.originX / this.scale, y = -this.originY / this.scale, w = this.v.W / this.scale, h = this.v.H / this.scale;
    if (kind === 'dialog') {
      g.fillStyle = this.grad(0, y, 0, y + h, [[0, '#08122066'], [.5, '#08122014'], [1, '#081220cc']]);
      g.fillRect(x, y, w, h);
      return;
    }
    if (kind === 'menu') {
      g.drawImage(this.ensureHomeCurtain(), x, y, w, h);
      return;
    }

    const paper = this.ensureInkPaper(w, h);
    g.drawImage(paper.cv, x, y, w, h);
    if (this.app.screen !== 'pause' && this.app.screen !== 'menu') {
      // 顶部球网拉绳分隔线（与主页一脉相承）
      this.rect(PAD, 53, this.W - PAD * 2, 1, this.grad(PAD, 0, this.W - PAD, 0, [
        [0, this.pageStyle().accent], [.38, 'rgba(158,208,239,.36)'], [.82, 'rgba(134,220,255,.08)'], [1, 'rgba(134,220,255,0)'],
      ]), 0);
    }
  };
}

module.exports = { colors, install };
