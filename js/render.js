/* 羽跃对决 · 渲染器：镜头、分层场景、角色、羽毛球、粒子特效与 HUD */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, lerp } = YY;
  const { canvasFont, NUMF } = YY;
  const rr = YY.rr;
  const HIT_NOTICES = {
    perfect: { label: '完美击球', color: '#ffdf91' },
    normal: { label: '稳健击球', color: '#bcebdc' },
    strained: { label: '勉强击球', color: '#ffc4a9' },
  };
  const HIT_NOTICE_TIME = 1.12;

  // 实际施加的效果和可操作提示才进入 HUD。
  YY.matchNotice=function(e,{mine=false,practice=false}={}){
    if(e.type==='skillProc'){
      const hue=e.id==='pingyi'&&Number.isInteger(e.spectrum)&&YY.PRISM_SPECTRUM[e.spectrum];
      if(hue){
        const sub=hue.notice.includes(' · ')?hue.notice.split(' · ')[1]:hue.detail;
        return {text:hue.notice,title:hue.name+'光 · '+hue.effect,sub,color:hue.color,spectrum:e.spectrum,life:Math.max(1.8,hue.duration||1.6),hud:true,toast:true};
      }
      if(e.id==='dangteng'&&e.vineBoost>0)return {text:'借力反弹 · 球速 +'+e.vineBoost+'%',color:'#a9eb85',life:1.45,hud:true};
      if(mine&&e.tip&&e.label)return {text:e.label,color:YY.SKILLS[e.id]?.color||'#ffd23f',life:1.5,hud:true};
    }
    if(!mine)return null;
    const text=e.type==='skillFail'?e.label:practice&&e.type==='whiff'?e.label:null;
    return text?{text,color:'#ff9b7b',life:1.05,key:e.type+':'+(e.id||text)}:null;
  };

  /** 跑动时的日常步伐痕迹（很淡）：[类型, 颜色] */
  /** 果哥各档装备的特效颜色：c 主色，hot 高光（-1 负债入狱） */
  const MARKET_FX = {
    '-1': { c: '176,182,194', hot: '255,176,96' },
    0: { c: '176,126,80', hot: '235,205,160' }, 1: { c: '214,173,117', hot: '255,236,190' }, 2: { c: '255,207,90', hot: '255,246,214' },
    3: { c: '78,203,255', hot: '223,247,255' }, 4: { c: '82,227,168', hot: '216,255,238' }, 5: { c: '255,158,68', hot: '255,241,204' }, 6: { c: '255,110,72', hot: '255,232,184' },
  };
  const MARKET_SOLID = new Set(['chip', 'print', 'sweat', 'smoke', 'flame', 'iron']);
  const SMASH_SHOTS = new Set(['smash', 'halfsmash', 'kill']);
  const rotV = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];

  class Renderer {
    constructor(canvas, viewport, options = {}) {
      this.gearPulse=[{},{}];this.gearLooks = new WeakMap(); this.marketFxState = [{},{}]; this.marketSeed = 1907;
      this.cv = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false }); // 不透明画布：合成时省去与页面的混合
      this.mirror = false;
      this.touch = viewport?.touch ?? false;
      this.hudK = 1; // HUD 文字倍率：网页 1，微信小游戏手机横屏放大
      this.time = 0;
      this.quality = 1;
      this.maxPixelRatio = options.maxPixelRatio ?? 2;
      this.pixelBudget = options.pixelBudget ?? 2.4e6;
      this.lowPixelBudget = options.lowPixelBudget ?? 1.15e6;
      this.maxLayerPixelRatio = options.maxLayerPixelRatio ?? Infinity;
      this.venueId = 'arena';
      this.trail = [];
      this.parts = [];
      this.texts = [];
      this.lines = [];
      this.banner = null;
      this.shake = 0;
      this.flash = 0;
      this.flashCol = '255,240,220';
      this.netWob = 0;
      this.shx = 0; this.shy = 0;
      this.cam = { z: 1, px: 0, py: 0, kick: 0, fx: 0, fy: 0, serve: 0 };
      this.springs = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }];
      this.ghosts = [[], []];
      this.ghostT = [0, 0];
      this.scoreSeen = null;
      this.scorePop = [-9, -9];
      this.lastWinner = -1;
      this.columns = [];
      this.frameAvg = 0.016;
      this.poseCache = new Map();
      this.portraitCache = new Map();
      this.cutin = null;
      this.skillNotices = [];
      this.hitNotices = [];
      this.hudSafe = 0; // 屏幕左右的安全区（刘海）宽度，由宿主设置
      this.hudAvoid = null; // () => [{x,y,w,h}]：技能播报卡要让开的屏幕区域（触屏按键）
      this.windLines = [];
      this.resize(viewport);
    }

    // ---------- 尺寸与缓存 ----------
    syncCanvas(W,H,dpr,rebind=false) {
      const cv=this.cv,width=Math.round(W*dpr),height=Math.round(H*dpr);
      const buffer=!!(rebind||cv.width!==width||cv.height!==height);
      if(buffer){
        // Set an explicit pair on native resume, including when only the
        // underlying drawable (not the JS Canvas properties) was recreated.
        if(rebind||cv.width!==width)cv.width=width;
        if(rebind||cv.height!==height)cv.height=height;
      }
      const style=cv.style;
      if(style){
        if(rebind||style.width!==W+'px')style.width=W+'px';
        if(rebind||style.height!==H+'px')style.height=H+'px';
      }
      return buffer;
    }
    resize(viewport,rebind=false) {
      // The native host measures once for the canvas, UI and touch transform.
      // Quality changes reuse that measurement while a share sheet is closing.
      if (viewport) this.hostViewport = viewport;
      const vp = this.hostViewport || (YY.viewport ? YY.viewport() : YY.platform.viewport());
      const W = Math.max(vp.W, 160), H = Math.max(vp.H, 120); // 隐藏 / 零尺寸窗口下也能初始化
      // 像素预算：渲染开销与画布像素数成正比（高分屏 / Windows 缩放下画布可达 800 万像素）
      const budget = this.quality ? this.pixelBudget : this.lowPixelBudget;
      const dpr = Math.min(vp.dpr || 1, this.maxPixelRatio, Math.sqrt(budget / (W * H)));
      const layerDpr = Math.min(dpr, this.maxLayerPixelRatio);
      this.syncCanvas(W,H,dpr,rebind);
      if (this.W === W && this.H === H && this.dpr === dpr && this.V?.dpr === layerDpr && this.layoutTouch === this.touch && this.layoutReplay === vp.replay) return;
      this.W = W; this.H = H; this.dpr = dpr;
      this.layoutTouch = this.touch;
      this.layoutReplay = vp.replay;
      const V = YY.geometry(W, H, this.touch, vp.replay);
      // Static court layers and crowd strips have their own backing resolution.
      // Players, racket strings and HUD are drawn directly to the display canvas.
      V.dpr = layerDpr;
      this.V = V;
      this.sc = V.sc; this.gy = V.gy; this.cx = V.cx; this.ox = V.ox; this.oy = V.oy;
      this.cam.px = this.cx; this.cam.py = this.gy - 2 * this.sc;
      this.releaseSceneCaches();
    }
    disposeCanvas(cv) {
      if (cv && typeof cv === 'object') { try { cv.width = 0; cv.height = 0; } catch (_) {} }
    }
    setVenue(id) {
      if (!YY.VENUES[id]) id = 'arena';
      if (id === this.venueId) return;
      this.venueId = id;
      this.disposeCanvas(this.far); this.disposeCanvas(this.farCrowd); this.disposeCanvas(this.near);
      this.far = this.farCrowd = this.near = this.vst = null;
    }
    releaseSceneCaches() {
      this.disposeCanvas(this.far); this.disposeCanvas(this.farCrowd); this.disposeCanvas(this.near);
      this.disposeCanvas(this.storyShotCanvas); this.disposeCanvas(this.darkCv);
      this.disposeCanvas(this.flatNet); this.disposeCanvas(this.reflections);
      this.disposeCanvas(this.sketchFrame?.image);
      this.far = this.farCrowd = this.near = this.vst = null;
      this.storyShotCanvas = this.darkCv = this.flatNet = this.reflections = this.sketchFrame = null;
      if (this.court3D) {
        this.disposeCanvas(this.court3D.background); this.disposeCanvas(this.court3D.netSprite);
        this.court3D.background = this.court3D.netSprite = null;
      }
      if (this.portraitCache?.size) {
        for (const cv of this.portraitCache.values()) this.disposeCanvas(cv);
        this.portraitCache.clear();
      }
    }
    get venue() { return YY.VENUES[this.venueId]; }
    layer(paint, top = 0) {
      const c = YY.platform.createCanvas();
      const dpr = this.V.dpr, offset = Math.round(top * dpr);
      c.width = Math.round(this.W * dpr);
      c.height = Math.max(1, Math.round(this.H * dpr) - offset);
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, -offset);
      paint(g);
      return c;
    }
    /** 静态内容全部预先烘焙进缓存层：每帧只需两次贴图，不再逐帧画光柱、暗角、整片观众 */
    buildLayers() {
      const v = this.venue, V = this.V, W = this.W, H = this.H;
      const vignette = (g, atop) => {
        const gr = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.78);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.55)');
        g.save();
        if (atop) g.globalCompositeOperation = 'source-atop';
        if (v.tint) v.tint(g, V);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.restore();
      };
      this.far = this.layer((g) => { v.paintFar(g, V); if (v.bakeFar) v.bakeFar(g, V); });
      this.vst = v.init(V, this);
      const strips = this.vst.strips;
      // 观众静止时直接用烘焙好的整片观众；只有欢呼时才逐排绘制做波浪
      this.farCrowd = strips ? this.layer((g) => {
        g.drawImage(this.far, 0, 0, W, H);
        for (const st of strips) g.drawImage(st.c, 0, st.y, W, st.h);
        if (v.afterCrowd) v.afterCrowd(g, V);
        vignette(g);
      }) : null;
      vignette(this.far.getContext('2d'));
      this.nearTop = clamp(Math.floor(v.nearTop ? v.nearTop(V) : V.adTop - 0.8 * V.sc), 0, H);
      this.near = this.layer((g) => { v.paintNear(g, V); this.courtLighting(g); vignette(g, true); }, this.nearTop);
    }
    courtLighting(g) {
      // Bake bounced venue light and timber reflections in the near layer.
      const { W, H, gy, sc }=this;
      const tint=({arena:'#9ce5ff',sunset:'#ffb469',neon:'#ffd6a4',bamboo:'#b8f2b6',harbor:'#a8eeff',aurora:'#99ffda'})[this.venueId]||'#c1e3ff';
      g.save();g.globalCompositeOperation='source-atop';
      const floor=g.createLinearGradient(0,gy-sc*1.5,0,gy+sc*1.5);
      floor.addColorStop(0,'#06122300');floor.addColorStop(.26,'#0612233d');
      floor.addColorStop(.52,tint+'12');floor.addColorStop(1,'#06112168');
      g.fillStyle=floor;g.fillRect(0,gy-sc*1.5,W,H-gy+sc*1.5);
      for(const x of [.14,.38,.62,.86]){
        const light=g.createRadialGradient(W*x,gy,0,W*x,gy,sc*2.45);
        light.addColorStop(0,tint+'34');light.addColorStop(.55,tint+'10');light.addColorStop(1,tint+'00');
        g.fillStyle=light;g.fillRect(W*x-sc*2.45,gy-sc*1.35,sc*4.9,sc*2.7);
      }
      g.restore();
    }
    courtAtmosphere(g,time) {
      const {W,gy,sc}=this;
      const vid=this.venueId, outside=['harbor','bamboo','sunset','aurora'].includes(vid);
      const warm=vid==='sunset'||vid==='neon';
      g.save();
      g.fillStyle=warm?'#ffe0a8':vid==='bamboo'?'#d4f4b4':vid==='aurora'?'#cafff2':'#c4ebff';
      // Two depth bands drift behind the playing plane; no random work per frame.
      for(let i=0;i<28;i++){
        const t=time*(.34+(i%5)*.08)+i*2.4;
        const x=(((i*.618+time*(outside?.013:.0025))%1)*1.12-.06)*W;
        const y=gy-sc*(.55+(i*13%23)*.22+.24*Math.sin(t));
        const a=.08+.12*(1+Math.sin(t*.85));
        g.globalAlpha=a;
        const rx=vid==='bamboo'?(1.4+(i%3)*.6):.75+(i%3)*.38;
        const ry=vid==='bamboo'?.52:outside?.82:.58;
        g.beginPath();g.ellipse(x,y,rx,ry,Math.cos(t),0,Math.PI*2);g.fill();
        if(i%6===0){
          g.globalAlpha=a*.38;
          g.beginPath();g.arc(x,y,rx*2.2,0,Math.PI*2);g.fill();
        }
      }
      g.restore();
    }
    drawBackdrop() {
      if (!this.far) this.buildLayers();
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.drawImage(this.farCrowd || this.far, 0, 0, this.W, this.H);
      const top = Math.round(this.nearTop * this.V.dpr) / this.V.dpr;
      ctx.drawImage(this.near, 0, top, this.W, this.H - top);
    }
    /** 本场比赛中选手 i 的外观（故事模式、角色选择可替换） */
    lookOf(m, i) {
      const p=m?.players?.[i],look=(p?.cnt?.borrow?YY.lookOf(p.cnt.borrow.identity):m?.looks?.[i])||YY.LOOKS[i],g=p?.gear;
      if(look?.name==='丁丁' && m.identities?.[i]?.forge==='on'){
        if(!this.forgeLook)this.forgeLook={...look,forge:true,shirt:'#24405a',shirt2:'#152037',trim:'#f7b95d',panel:'#683b24',
          racket:'#ffbc61',racket2:'#4bf7ee',grip:'#754731',shaft:'#edb970',wrist:'#29d6d7',sole:'#4bf7ee',swoosh:'87,232,223'};
        return this.forgeLook;
      }
      if(look?.name==='小红' && m.identities?.[i]?.prism==='on'){
        if(!this.prismLook)this.prismLook={...look,prism:true,shirt:'#182a56',shirt2:'#0c1532',trim:'#f7cf73',panel:'#c91e44',
          shorts:'#0f1d3e',shorts2:'#081126',racket:'#6ef7ee',racket2:'#f7cf73',grip:'#18223e',shaft:'#f7cf73',wrist:'#182a56',sole:'#6ef7ee',swoosh:'110,247,238'};
        return this.prismLook;
      }
      if(look?.name==='沧澜' && m.identities?.[i]?.tide==='on'){
        if(!this.tideLook)this.tideLook={...look,tide:true,shirt:'#136c86',shirt2:'#083049',trim:'#f6d178',panel:'#76f8ff',
          shorts:'#f2ffff',shorts2:'#bfeef6',racket:'#76f8ff',racket2:'#f6d178',grip:'#0a364e',shaft:'#f6d178',wrist:'#0a3a52',sole:'#76f8ff',swoosh:'118,248,255'};
        return this.tideLook;
      }
      if(look?.name==='星星' && m.identities?.[i]?.luna==='on'){
        if(!this.lunaLook)this.lunaLook={...look,luna:true,shirt:'#c9bcff',shirt2:'#8e7fd6',trim:'#ffe9a8',panel:'#fff3c8',
          shorts:'#f1edff',shorts2:'#c9c0ee',racket:'#cfc4ff',racket2:'#ffe9a8',grip:'#6c5ca8',shaft:'#ffe9a8',wrist:'#b9a6ff',sole:'#b9a6ff',swoosh:'190,175,255'};
        return this.lunaLook;
      }
      if(look?.name==='冉冉' && m.identities?.[i]?.vibe==='on'){
        if(!this.vibeLook)this.vibeLook={...look,vibe:true,shirt:'#171326',shirt2:'#0d0a18',trim:'#5ef2ff',panel:'#ff4fd8',
          shorts:'#1b1530',shorts2:'#2b2147',racket:'#1b1530',racket2:'#5ef2ff',grip:'#ff4fd8',shaft:'#e6fbff',wrist:'#ff4fd8',sole:'#5ef2ff',swoosh:'94,242,255'};
        return this.vibeLook;
      }
      if(look?.name==='凌风' && m.identities?.[i]?.tempest==='on'){
        if(!this.tempestLook)this.tempestLook={...look,tempest:true,shirt:'#132640',shirt2:'#091426',trim:'#ffd966',panel:'#dcf2ff',
          shorts:'#0c182a',shorts2:'#060d18',racket:'#102238',racket2:'#38f3ea',grip:'#0a1626',shaft:'#ffd966',wrist:'#38f3ea',sole:'#38f3ea',swoosh:'56,243,234'};
        return this.tempestLook;
      }
      if ((!g && !p?.market) || !look || !YY.GEAR_ART) return look;
      const debt = !!p.market && YY.marketDebt(p.market.coins), tier = p.market ? (debt ? -2 : YY.marketTier(p.market)) : -1, market = tier >= 0 ? YY.MARKET_TIERS[tier] : null;
      const racket = YY.GEAR_ART.racket[tier >= 3 ? ['r_light','r_prism','r_star','r_heavy'][tier-3] : g?.r], shoe = YY.GEAR_ART.shoe[tier >= 3 ? ['sh_light','sh_stable','sh_moon','sh_cushion'][tier-3] : g?.s];
      if (debt) return this.prisonLook(look);
      if (!racket && !shoe && !market) return look;
      let by = this.gearLooks.get(look); if (!by) { by = new Map(); this.gearLooks.set(look, by); }
      const key = g?.r + '|' + g?.s + '|' + tier; let lk = by.get(key);
      if (!lk) {
        lk = { ...look, racketArt: racket, shoeArt: shoe };
        if (racket) Object.assign(lk, { racket: racket.frame[0], racket2: racket.accent, grip: racket.grip, shaft: racket.shaft[0] });
        if (shoe) Object.assign(lk, { shoe: shoe.upper[0], sole: shoe.out });
        if (market) {
          Object.assign(lk, { marketTier:tier, marketColor:market.color, tank:tier<2, num:tier<2?'':look.num });
          if(tier<2) Object.assign(lk,{racketArt:null,shoeArt:null,racket:'#986338',racket2:'#d1aa70',shaft:'#946137',grip:'#785132',sock:look.skin,shoe:look.skin,sole:'#795736',shirt:tier===0?look.skin:'#f7efd5',shirt2:tier===0?look.skin2:'#bdb38f',panel:tier===0?look.skin:'#f7efd5',trim:tier===0?look.skin2:'#605947'});
          else if(tier===3) Object.assign(lk,{shoe:'#4ecbff',swoosh:'78,203,255'});
          else if(tier===4) Object.assign(lk,{shirt:'#1d3240',shirt2:'#12222d',panel:'#52e3a8',trim:'#52e3a8',shorts:'#152530',stripe:'#52e3a8',shoe:'#4ecbff',swoosh:'82,227,168'});
          else if(tier>=5) Object.assign(lk,{shirt:'#1d3240',shirt2:'#12222d',panel:'#52e3a8',trim:'#52e3a8',shorts:'#152530',stripe:'#52e3a8',shoe:'#4ecbff',racket:market.color,racket2:'#fff2d0',swoosh:YY.MarketArt?.themes[tier].rgb});
        }
        by.set(key, lk);
      }
      return lk;
    }
    /** 负债入狱：黑白条纹囚服、编号牌，手铐脚镣（char.js / market-art.js 画） */
    prisonLook(look) {
      let by = this.gearLooks.get(look); if (!by) { by = new Map(); this.gearLooks.set(look, by); }
      let lk = by.get('prison');
      if (!lk) by.set('prison', lk = { ...look, prison: true, marketTier: undefined, racketArt: null, shoeArt: null, tank: false, headband: false,
        shirt: '#eef0f3', shirt2: '#c3c8d1', panel: '#eef0f3', trim: '#2a2e38', stripe: '#2a2e38', shorts: '#5a606c', shorts2: '#3f444e', num: '',
        racket: '#8a6440', racket2: '#c9a173', shaft: '#7d5a38', grip: '#5b4027', sock: '#d9dce2', shoe: '#5d636e', sole: '#33373f', wrist: '#9aa1ad' });
      return lk;
    }
    portraitOf(look) {
      const key = look ? [look.name || '', look.forge ? 'F' : '', look.prism ? 'R' : '', look.tide ? 'T' : '', look.luna ? 'L' : '', look.vibe ? 'V' : '', look.tempest ? 'H' : '', look.prison ? 'P' : '', look.shirt || '', look.marketTier ?? ''].join('|') : '';
      let c = this.portraitCache.get(key);
      if (c) {
        this.portraitCache.delete(key);
        this.portraitCache.set(key, c);
        return c;
      }
      c = YY.portrait(look, 96);
      if (this.portraitCache.size >= 24) {
        const oldest = this.portraitCache.keys().next().value;
        this.disposeCanvas(this.portraitCache.get(oldest));
        this.portraitCache.delete(oldest);
      }
      this.portraitCache.set(key, c);
      return c;
    }
    /** 在施放者一侧短暂显示技能图标。 */
    skillCutIn(id, left) {
      this.cutin = { t: 0, life: 0.85, id, color: YY.SKILLS[id].color, left };
    }
    venueEvent(type, d) { if (this.vst) this.venue.event?.(this.vst, type, d || {}); }

    // netOff：坐标平移时球网在画面上移动的距离（物理里网始终在 x=0，两侧半场长度不同）
    sx(x) { x += this.netOff || 0; return this.cx + (this.mirror ? -x : x) * this.sc; }
    sy(y) { return this.gy - y * this.sc; }
    P(x, y, z) { x += this.netOff || 0; const k = this.V && this.V.depth ? this.V.depth(z) : 1; return [this.cx + (this.mirror ? -x : x) * this.sc * k + z * this.ox, this.gy - y * this.sc * k + z * this.oy]; }

    clearFx() { this.netWob=0;this.netStrike=null;this.reflections=null;this.sketchFrame=null; this.staminaDisplay=[]; this.noticeAt={}; this.skillNotices=[]; this.hitNotices=[]; this.speedTag=null; this.effectToast=null; this.prismBursts=[]; this.court3D = null; this.cutin = null; this.titleIntro = null; this.emotes = []; this.emoteMood = [null, null]; this.gearPulse = [{}, {}]; this.marketFxState = [{},{}]; this.marketSeed = 1907; this.trail = []; this.parts = []; this.texts = []; this.characterCasts = []; this.banner = null; this.lines = []; this.columns = []; this.ghosts = [[], []]; this.lastWinner = -1; this.scoreSeen = null; }

    /** 固定物理步之间只插值显示；绝不把绘制坐标写回比赛。 */
    capture(m) {
      const previous = this.previous ||= { players: [{}, {}], shuttle: {} };
      previous.source = m; previous.time = m.time; previous.phase = m.phase; previous.hits = m.hitCount;
      for (let i = 0; i < m.players.length; i++) {
        const p = m.players[i], a = previous.players[i];
        a.x = p.x; a.y = p.y; a.z = p.z; a.vx = p.vx; a.vy = p.vy; a.vz = p.vz; a.runPhase = p.runPhase;
        a.motion = p.motion ? { ...p.motion } : null;
        a.swingTime = p.swing?.t; a.swingStyle = p.swing?.style; a.contact = p.swing?.contact;
      }
      const s = m.shuttle, a = previous.shuttle;
      a.x = s.x; a.y = s.y; a.z = s.z; a.live = s.live; a.held = s.held; a.ver = s.ver; a.netHit = s.netHit;
    }
    interpolate(m, alpha) {
      const old = this.previous;
      if (alpha == null || !old || old.source !== m || old.phase !== m.phase || old.hits !== m.hitCount || old.time >= m.time) return m;
      const u = clamp(alpha, 0, 1), view = Object.create(m);
      view.players = m.players.map((p, i) => {
        const a = old.players[i];
        if (Math.hypot(p.x-a.x,p.y-a.y) > .6) return p; // 闪现、换位等技能不用插值穿场
        const q = { ...p, x: lerp(a.x,p.x,u), y: lerp(a.y,p.y,u), z: lerp(a.z||0,p.z||0,u), vx: lerp(a.vx,p.vx,u), vy: lerp(a.vy,p.vy,u), runPhase: lerp(a.runPhase,p.runPhase,u) };
        if (p.motion && a.motion) { q.motion = {}; for (const key of Object.keys(p.motion)) q.motion[key] = lerp(a.motion[key] || 0, p.motion[key], u); }
        if (p.swing && p.swing.t >= a.swingTime && p.swing.style === a.swingStyle && p.swing.contact === a.contact)
          q.swing = { ...p.swing, t: lerp(a.swingTime,p.swing.t,u) };
        return q;
      });
      const s = m.shuttle, a = old.shuttle;
      if (s.live === a.live && s.held === a.held && s.ver === a.ver && s.netHit === a.netHit && !s.ctl && Math.hypot(s.x-a.x,s.y-a.y) < 1.5)
        view.shuttle = { ...s, x: lerp(a.x,s.x,u), y: lerp(a.y,s.y,u), z: lerp(a.z||0,s.z||0,u) };
      return view;
    }

    // ---------- 特效接口 ----------
    add(p) {
      if (this.parts.length >= (this.quality ? 420 : 180)) return;
      if (Number.isFinite(this.effectZ) && p.z == null) {
        p.z = this.effectZ;
        if (['spark', 'dust', 'petal', 'confetti', 'feather'].includes(p.type)) p.vz = (Math.random() - .5) * (Math.min(5, Math.abs(p.vx || 0)) + .5);
      }
      this.parts.push(p);
    }
    burst(x, y, n, color, spd, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.9);
        this.add({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.3, t: 0, color, size: size || 0.03, g: 4, drag: 3 });
      }
    }
    dust(x, n, big) {
      for (let i = 0; i < n; i++) {
        this.add({ type: 'dust', x: x + (Math.random() - 0.5) * 0.4, y: 0.03, vx: (Math.random() - 0.5) * (big ? 3 : 1.6), vy: Math.random() * (big ? 1.2 : 0.6), life: 0.5 + Math.random() * 0.4, t: 0, size: (big ? 0.12 : 0.07) + Math.random() * 0.06, g: 0.6, drag: 2.5 });
      }
    }
    feathers(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.add({ type: 'feather', x, y, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, life: 1.2 + Math.random() * 0.8, t: 0, size: 0.07 + Math.random() * 0.04, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, g: 1.2, drag: 3.5 });
      }
    }
    confetti(x, y, n, cols) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
        const v = 4 + Math.random() * 5;
        this.add({ type: 'confetti', x: x + (Math.random() - 0.5) * 1.5, y, vx: Math.cos(a) * v * 0.6, vy: -Math.sin(a) * v, life: 1.8 + Math.random() * 1.2, t: 0, size: 0.06 + Math.random() * 0.05, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, g: 4, drag: 1.6, color: cols[i % cols.length] });
      }
    }
    /** 沿出球方向喷射的火花（击球反馈：让人“看见”力量的方向） */
    jet(x, y, vx, vy, n, color, spd, spread) {
      const L = Math.hypot(vx, vy) || 1, a0 = Math.atan2(vy, vx);
      for (let i = 0; i < n; i++) {
        const a = a0 + (Math.random() - 0.5) * (spread || 0.9), v = spd * (0.5 + Math.random() * 0.8);
        this.add({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.18 + Math.random() * 0.22, t: 0, color, size: 0.035, g: 2, drag: 5 });
      }
      return L;
    }
    impact(x, y, color, size, life) { this.add({ type: 'star', x, y, life: life || 0.22, t: 0, size, color, vx: 0, vy: 0, g: 0, rot: Math.random() * 0.8 }); }
    ring(x, y, color, size, life, floor) { this.add({ type: floor ? 'fring' : 'ring', x, y, life, t: 0, size, color, vx: 0, vy: 0, g: 0 }); }
    glow(x, y, color, size, life) { this.add({ type: 'glow', x, y, life, t: 0, size, color, vx: 0, vy: 0, g: 0 }); }
    matchNotice(e,m,opt) {
      const p=m.players[e.p],n=YY.matchNotice(e,opt);
      if (this.uiTheme && e.type === 'serveReady') this.hitNotices.length = 0;
      if (p && this.uiTheme && e.type === 'hit' && !e.serve && !e.feed && !e.device && !e.dirty &&
          Number.isFinite(e.q) && Number.isFinite(e.x) && Number.isFinite(e.y)) {
        this.hitNotices[e.p] = { tier: YY.hitTier(e.q), x: e.x, y: e.y, z: e.z ?? 0, at: this.time };
      }
      if(!p||!n)return;
      if(n.hud){
        this.skillNotices[e.p]={...n,until:this.time+n.life};
        if(n.toast){
          this.effectToast={title:n.title||n.text,sub:n.sub||'',color:n.color,until:this.time+n.life,life:n.life,player:e.p};
          this.prismBursts=this.prismBursts||[];
          this.prismBursts.push({x:p.x,y:p.y+1.05,z:p.z||0,color:n.color,t:0,life:.52});
          if(this.prismBursts.length>6)this.prismBursts.shift();
          this.burst(p.x,p.y+1.1,n.color,14,4.8,0,Math.PI*2);
          if(m.courtMode!=='3d'){
            this.popText(n.title||n.text,p.x,p.y+2.38,n.color,.88,1.35);
          }else{
            return {text:n.title||n.text,color:n.color,life:1.35,key:'prism:'+e.spectrum};
          }
        }
        return;
      }
      if(YY.teacherAlpha?.(m,p,this.mirror?1:0)===0)return;
      if(m.courtMode==='3d')return n;
      this.noticeAt=this.noticeAt||{};const key=e.p+':'+n.key;
      if(m.time-(this.noticeAt[key]??-99)<.85)return;
      this.noticeAt[key]=m.time;this.texts=this.texts.filter(t=>t.owner!==e.p);
      this.popText(n.text,p.x,p.y+2.25,n.color,.7,n.life);
      this.texts[this.texts.length-1].owner=e.p;
    }
    popText(text, x, y, color, size, life) {
      this.texts.push({ text, x, y, z: this.effectZ, color: color || '#fff', size: size || 1, life: life || 1.1, t: 0 });
      if (this.texts.length > 8) this.texts.shift();
    }
    showBanner(text, sub, color, life) { this.banner = { text, sub: sub || '', color: color || '#ffffff', t: 0, life: life || 1.7 }; }
    showTitleIntro(title,name){this.titleIntro={title,name,t:0,life:1.8};}
    drawTitleIntro(ctx,dt){if(this.titleIntro){this.titleIntro.t+=dt;if(this.titleIntro.t>=this.titleIntro.life)this.titleIntro=null;}}
    /** 荣誉放在比分牌两翼，字号和徽记随屏幕缩放，不遮挡比赛中心。 */
    drawMatchTitles(ctx,m,bx,by,bw,bh,centerWidth,u){
      const room=(bw-centerWidth)/2-14,h=clamp(u*.72,17,23),size=clamp(h*.5,9,12),order=this.mirror?[1,0]:[0,1];
      if(room<65)return;this.titleBounds=[];
      for(let j=0;j<2;j++){
        const i=order[j],title=YY.AIChallenge?.title(m.titles?.[i]);if(!title)continue;
        ctx.save();ctx.font=canvasFont(size, 700);const w=Math.min(room,150,ctx.measureText(title.name).width+h+13),x=j?bx+bw-w-3:bx+3,y=by+bh+7;
        this.titleBounds.push({player:i,x,y,w,h});ctx.fillStyle=this.hudTheme()?.panelBot||'#101b31dd';rr(ctx,x,y,w,h,this.uiTheme?3:7);ctx.fill();
        ctx.strokeStyle=title.color+'66';ctx.lineWidth=.8;ctx.stroke();
        const cx=x+h*.52,cy=y+h*.5,r=h*.23;
        ctx.strokeStyle=title.color;ctx.fillStyle=title.color;ctx.lineWidth=1.3;
        ctx.beginPath();ctx.moveTo(cx-r,cy-r*.5);ctx.lineTo(cx-r*.65,cy+r*.6);ctx.lineTo(cx+r*.65,cy+r*.6);ctx.lineTo(cx+r,cy-r*.5);ctx.lineTo(cx+r*.36,cy-r*.13);ctx.lineTo(cx,cy-r);ctx.lineTo(cx-r*.36,cy-r*.13);ctx.closePath();ctx.fill();
        ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(title.name,x+h,y+h*.5+.3,w-h-8);
        if(title.legend&&m.phase!=='rally'){ctx.globalAlpha=.25+.35*Math.sin(this.time*1.8)**2;ctx.fillStyle='#fff1ce';ctx.fillRect(x+w-5,y+4,1.5,1.5);}
        if(this.titleIntro&&i===0){const alpha=Math.sin(Math.PI*Math.min(1,this.titleIntro.t/this.titleIntro.life))*.55;ctx.globalAlpha=alpha;ctx.strokeStyle=title.color;rr(ctx,x-1,y-1,w+2,h+2,8);ctx.stroke();}
        ctx.restore();
      }
    }
    kick(amount, x, y) {
      this.cam.kick = Math.max(this.cam.kick, amount);
      this.cam.fx = this.sx(x); this.cam.fy = this.sy(y);
    }

    /** 击球特效：力度越大，闪光、气浪、火花与镜头冲击越强；不同球路各有质感与力量层次 */
    hitFx(e,material=false) {
      const smash = e.shot === 'smash';
      if (e.feed) { this.burst(e.x, e.y, 5, '255,255,255', 2.5); return; }
      if(e.serve){
        this.impact(e.x,e.y,'248,244,221',.20,.085);
        this.jet(e.x,e.y,e.vx||0,e.vy||0,3,'246,241,216',2.3,.09);
        return;
      }
      if(!e.serve&&e.q<.4){this.burst(e.x,e.y,4,'255,169,128',2.4,.024);this.impact(e.x,e.y,'255,176,137',.32,.14);this.feathers(e.x,e.y,2);return;}
      const vx = e.vx || 0, vy = e.vy || 0;
      const force = clamp(e.impactForce??.7,0,1);
      const ang = Math.atan2(vy, vx || 1);
      if(material){
        // Fragments already carry the skill colour. Keep the string flash,
        // directional impulse and camera response of the physical shot.
        const strong=SMASH_SHOTS.has(e.shot),drive=e.shot==='drive',soft=['drop','net','tumble','slice','block'].includes(e.shot);
        this.impact(e.x,e.y,drive?'222,250,255':'255,248,221',soft?.24:drive?.32+.26*force:.26+.26*force,.12);
        if(!soft){
          this.jet(e.x,e.y,vx,vy,this.quality?(drive?7:5):2,drive?'204,248,255':'254,246,219',(drive?5.5:4)+7*force,.18);
          this.kick((strong?.65:drive?.46:.28)*force,e.x,e.y);
          if(strong)this.shake=Math.max(this.shake,.32+.4*force);
          else if(drive)this.shake=Math.max(this.shake,.24+.30*force);
        }
        this.venueEvent(strong?'smash':'hit');return;
      }
      if (smash || e.shot === 'kill') {
        const col = e.fire ? '255,130,36' : e.shot === 'kill' ? '255,96,92' : '255,196,94';
        const heavy = !!e.highSmash || force >= .78;
        this.burst(e.x,e.y,this.quality?(heavy?14:10):5,col,heavy?5.6:4.8,.030);
        this.jet(e.x,e.y,vx,vy,this.quality?(heavy?16:12):6,'255,246,216',heavy?14.5:12.5,.26);
        this.impact(e.x,e.y,'255,244,200',e.highSmash?.56:smash?.46:.40,.135);
        this.glow(e.x,e.y,'255,204,118',heavy?.62:.48,.13);
        this.ring(e.x,e.y,col,.10,.16);
        this.ring(e.x,e.y,'255,250,232',.06,.10);
        if (vx || vy) {
          this.add({ type: 'cone', x: e.x, y: e.y, ang, life: heavy ? .20 : .16, t: 0, size: heavy ? .34 : .25, color: col, vx: 0, vy: 0, g: 0 });
          this.lines.push({ x: e.x, y: e.y, vx, vy, t: 0, life: heavy ? .17 : .13, heavy });
        }
        this.feathers(e.x,e.y,heavy?3:2);
        this.shake=(e.shot==='kill'?.62:e.highSmash?.94:.80)*(.42+.58*force);
        this.flash=(e.highSmash?.072:.048)*(.45+.55*force);this.flashCol='255,240,214';
        this.kick(.30+.58*force,e.x,e.y);
        const kmh = Math.round((e.displaySpeed ?? (e.speed || 0) * C.SPEED_DISPLAY) * 3.6);
        if (kmh >= 150 && !e.device) this.speedTag = { text: kmh + ' km/h', x: e.x, y: Math.min(4.5, e.y + .42), color: e.highSmash ? '#ffe17d' : '#ffcf86', heavy, t: 0, life: .78 };
        this.venueEvent('smash');
      } else if (e.shot === 'halfsmash') {
        this.jet(e.x,e.y,vx,vy,this.quality?10:5,'255,214,138',8.2+4.4*force,.22);
        this.impact(e.x,e.y,'255,232,168',.26+.18*force,.12);
        this.ring(e.x,e.y,'255,208,132',.12,.16);
        if (vx || vy) this.add({ type: 'cone', x: e.x, y: e.y, ang, life: .15, t: 0, size: .20, color: '255,208,132', vx: 0, vy: 0, g: 0 });
        this.shake=.24+.34*force; this.kick(.22+.42*force,e.x,e.y);
      } else if (e.shot === 'tumble') {
        // 搓球：紫色小旋涡
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; this.add({ type: 'spark', x: e.x + Math.cos(a) * 0.12, y: e.y + Math.sin(a) * 0.12, vx: -Math.sin(a) * 2.4, vy: Math.cos(a) * 2.4, life: 0.36, t: 0, color: '205,168,255', size: 0.032, g: 0, drag: 2 }); }
        this.impact(e.x, e.y, '224,196,255', 0.56, 0.22);
      } else if (e.shot === 'drive') {
        // 平抽：凌厉爆脆的青白穿透冲击波 + 方向速度线 + 镜头回冲与微闪，强化抽球力量感与手感
        const crisp = e.q >= .85 || force >= .75;
        this.burst(e.x, e.y, this.quality ? (crisp ? 11 : 7) : 4, '158,238,255', 4.2 + 1.8 * force, .026);
        this.jet(e.x, e.y, vx, vy, this.quality ? (crisp ? 15 : 11) : 5, '212,248,255', 9.5 + 5.5 * force, .22);
        this.impact(e.x, e.y, '228,252,255', .36 + .24 * force, .14);
        this.glow(e.x, e.y, '132,228,255', crisp ? .52 : .38, .12);
        this.ring(e.x, e.y, '118,228,255', .13, .20);
        this.ring(e.x, e.y, '240,252,255', .065, .11);
        if (vx || vy) {
          this.add({ type: 'cone', x: e.x, y: e.y, ang, life: crisp ? .18 : .15, t: 0, size: crisp ? .28 : .22, color: '132,235,255', vx: 0, vy: 0, g: 0 });
          this.lines.push({ x: e.x, y: e.y, vx, vy, t: 0, life: crisp ? .14 : .11, heavy: false, color: '126,232,255', core: '238,252,255' });
        }
        if (crisp) {
          this.feathers(e.x, e.y, force >= .85 ? 2 : 1);
          this.flash = Math.max(this.flash, .032 * (.5 + .5 * force)); this.flashCol = '214,248,255';
        }
        this.shake = Math.max(this.shake, (.34 + .38 * force) * (crisp ? 1.12 : 1));
        this.kick((.26 + .38 * force) * (crisp ? 1.1 : 1), e.x, e.y);
        const kmh = Math.round((e.displaySpeed ?? (e.speed || 0) * C.SPEED_DISPLAY) * 3.6);
        if (crisp && kmh >= 165 && !e.device) this.speedTag = { text: kmh + ' km/h', x: e.x, y: Math.min(4.5, e.y + .38), color: '#9cf0ff', heavy: false, t: 0, life: .66 };
      } else if (e.shot === 'push' || e.shot === 'flatclear') {
        const crisp = e.shot === 'flatclear' || e.q >= .85;
        this.jet(e.x, e.y, vx, vy, this.quality ? (crisp ? 12 : 9) : 5, '166,238,255', 7 + 6.5 * force, .20);
        this.impact(e.x, e.y, '204,246,255', .32 + .28 * force, .14);
        this.ring(e.x, e.y, '142,232,255', .16, .22);
        if (crisp && (vx || vy)) this.add({ type: 'cone', x: e.x, y: e.y, ang, life: .15, t: 0, size: .20, color: '142,232,255', vx: 0, vy: 0, g: 0 });
        if (e.shot === 'flatclear') { this.shake = Math.max(this.shake, .12 + .18 * force); this.kick(.18 + .24 * force, e.x, e.y); }
      } else if (e.shot === 'net' || e.shot === 'drop' || e.shot === 'block' || e.shot === 'slice') {
        // 轻球：柔和气浪 + 细腻羽毛，不遮挡网前视线
        this.impact(e.x, e.y, '235,246,255', e.shot === 'slice' ? 0.44 : 0.34, 0.16);
        this.burst(e.x, e.y, 6, '255,255,255', 1.7, 0.022);
        if (e.shot === 'slice') this.jet(e.x, e.y, vx, vy, 7, '204,242,255', 5.2, 0.24);
        if (e.q >= 0.85) this.ring(e.x, e.y, '170,255,214', 0.20, 0.32);
      } else if ((e.shot === 'clear' || e.shot === 'lift' || e.shot === 'lserve') && e.q >= 0.4) {
        // 光点沿真实出球方向离开拍面，留出看清拍头和球头的空间。
        const perfect = e.q >= 0.85;
        this.jet(e.x, e.y, vx, vy, this.quality ? (perfect ? 7 : 4) : 2, '255,244,210', 5 + 7 * force, .26);
        this.impact(e.x, e.y, '255,240,184', .14 + .16 * force, .095);
        if (perfect) {
          this.ring(e.x, e.y, '255,216,96', .085 + .048 * force, .145);
          this.shake = Math.max(this.shake, .14 + .18 * force);
        }
        this.kick((perfect ? .42 : .24) * (.45 + .55 * force), e.x, e.y);
      } else if (e.q >= 0.85) {
        this.burst(e.x, e.y, 14, '255,228,128', 5.4, 0.036);
        this.jet(e.x, e.y, vx, vy, 9, '255,244,188', 7.6, 0.56);
        this.impact(e.x, e.y, '255,234,148', 0.82, 0.24);
        this.ring(e.x, e.y, '255,216,96', 0.28, 0.36);
        this.ring(e.x, e.y, '255,252,235', 0.15, 0.20);
        this.glow(e.x, e.y, '255,222,126', 0.88, 0.26);
        this.kick(0.32, e.x, e.y);
      } else {
        this.burst(e.x, e.y, 8, '255,255,255', 3.5, 0.028);
        this.impact(e.x, e.y, '255,255,255', 0.45, 0.16);
        this.glow(e.x, e.y, '255,255,255', 0.5, 0.18);
      }
      if (e.meteor) { this.jet(e.x, e.y, vx, vy, 16, '255,226,122', 10, 0.4); this.impact(e.x, e.y, '255,226,122', 1, 0.3); }
      if (e.save || e.lowSave) { this.ring(e.x, e.y, '120,240,255', 0.3, 0.45); this.kick(0.5, e.x, e.y); }
      this.venueEvent('hit');
    }
    // Only the match can confirm a trait. Readiness, ordinary strokes and
    // movement never start this envelope. Keep one independent cue per slot.
    gearFx(e,m) {
      const p=m.players[e.p], style=YY.gearFeedback?.traits[e.k];
      if (!p || !style || YY.teacherConcealed?.(m,p)) return;
      const slot=YY.gearTrait(p.gear?.r)?.k===e.k ? 'racket'
        : YY.gearTrait(p.gear?.s)?.k===e.k ? 'shoe' : null;
      if (!slot) return;
      const shoe=slot==='shoe', ball=m.shuttle;
      const dx=shoe ? e.w || p.vx || p.dir : e.vx ?? ball.vx;
      const dy=shoe || e.k==='tide' ? 0 : e.vy ?? ball.vy;
      const dz=shoe ? p.vz || 0 : e.vz ?? ball.vz ?? 0;
      const length=Math.hypot(dx,dy,dz)||1;
      const cue={key:e.k, start:this.time, until:this.time+style.life,
        x:e.x??p.x, y:shoe ? .025 : e.y??p.y+1, z:e.z??p.z??0,
        dx:dx/length, dy:dy/length, dz:dz/length};
      if(shoe){
        // Center the load on the lower foot at the actual event position.
        if(m.courtMode==='3d' && YY.courtPose3D){
          const rig=YY.courtPose3D(p,m,this.time), foot=rig.F1[1]<rig.F2[1]?rig.F1:rig.F2;
          cue.x+=foot[0]-p.x;cue.z+=foot[2]-p.z;
        }else{
          const pose=YY.charPose(p,this.time), foot=pose.F1[1]<pose.F2[1]?pose.F1:pose.F2;
          cue.x+=foot[0]*p.dir;
        }
      }
      this.gearPulse[e.p][slot]=cue;
    }
    drawGearTraits(ctx,m,slot,project) {
      const floor=slot==='shoe';
      for(const p of m.players){
        const cue=this.gearPulse[p.idx]?.[slot];
        if(!cue)continue;
        if(this.time>=cue.until || YY.teacherConcealed?.(m,p) || YY.gearTrait(p.gear?.[floor?'s':'r'])?.k!==cue.key){
          delete this.gearPulse[p.idx][slot];continue;
        }
        const style=YY.gearFeedback.traits[cue.key],u=clamp((this.time-cue.start)/style.life,0,1);
        const from=project?.(cue.x,cue.y,cue.z),x=from?.x??this.sx(cue.x),y=from?.y??this.sy(cue.y),k=from?.k??this.sc;
        const unit=clamp(this.H/390,.82,1.35),r=clamp(k*style.radius,18*unit,38*unit);
        ctx.save();ctx.translate(x,y);
        if(project && floor){
          const a=project(cue.x+cue.dx*.2,cue.y,cue.z+cue.dz*.2),b=project(cue.x-cue.dz*.2,cue.y,cue.z+cue.dx*.2);
          const step=k*.2,ax=(a.x-x)/step,ay=(a.y-y)/step,bx=(b.x-x)/step,by=(b.y-y)/step;
          const depth=Math.abs(ax*by-ay*bx)/Math.max(.01,Math.hypot(ax,bx));
          const lift=Math.max(1,.40/Math.max(.08,depth));
          ctx.transform(ax,ay*lift,bx,by*lift,0,0);
        }else if(floor)ctx.scale((this.mirror?-1:1)*(Math.sign(cue.dx)||1),.45);
        else if(cue.key!=='tide'){
          const tip=project?.(cue.x+cue.dx,cue.y+cue.dy,cue.z+cue.dz);
          ctx.rotate(tip?Math.atan2(tip.y-y,tip.x-x):Math.atan2(-cue.dy,cue.dx*(this.mirror?-1:1)));
        }
        const scale=r*(.82+.18*Math.min(1,u*5));ctx.scale(scale,scale);
        ctx.globalAlpha*=Math.min(1,.28+u*8)*(1-clamp((u-.38)/.62,0,1)**1.45);
        YY.gearFeedback.drawTrait(ctx,cue.key,u,!!this.quality);
        ctx.restore();
      }
    }
    /** 果哥粒子独立随机序列，画面帧率与画质不改变行情或击球的随机结果。 */
    marketRandom() { this.marketSeed=(Math.imul(this.marketSeed,1664525)+1013904223)>>>0;return this.marketSeed/4294967296; }
    /** 果哥当前的特效档：-1 负债入狱，0–6 对应装备档；不是果哥返回 null */
    marketKey(p) { return p?.market ? (YY.marketDebt(p.market.coins) ? -1 : YY.marketTier(p.market)) : null; }
    marketParticle(p,form,x,y,vx,vy,size,life,extra) {
      const key=this.marketKey(p),fx=MARKET_FX[key];if(!fx)return;
      if(this.parts.length>=(this.quality?300:110))return; // 给球、击球和得分粒子预留空间
      let count=0;for(const q of this.parts)if(q.marketOwner!=null)count++;
      if(count>=(this.quality?130:40))return;
      this.add({type:'market',form,x,y,vx,vy,size,life,t:0,g:0,drag:1,color:fx.c,marketOwner:p.idx,marketTier:key,rot:this.marketRandom()*6.28,vr:2,...extra});
    }
    /** 击球：每一档装备都有自己的“手感”——木屑、电弧、刀光、粒子坍缩、火焰 */
    marketHit(p,e) {
      const key=this.marketKey(p),F=MARKET_FX[key];if(!F)return false;
      if(key===2 && p.gear?.r && YY.GEAR_ART?.racket[p.gear.r])return false; // 标准档用的是自己带的器械拍
      const rnd=()=>this.marketRandom(),hq=!!this.quality,n=(lo,hi)=>hq?hi:lo;
      const x=e.x,y=e.y,vx=e.vx||0,vy=e.vy||0,a=Math.atan2(vy,vx||p.dir),smash=SMASH_SHOTS.has(e.shot);
      const P=(form,xx,yy,ux,uy,size,life,extra)=>this.marketParticle(p,form,xx,yy,ux,uy,size,life,extra);
      const spray=(form,count,spread,v0,v1,size,life,extra)=>{
        for(let i=0;i<count;i++){const an=a+(rnd()-.5)*spread,v=v0+rnd()*(v1-v0);P(form,x,y,Math.cos(an)*v,Math.sin(an)*v,size*(.7+rnd()*.6),life*(.75+rnd()*.5),extra);}
      };
      switch(key){
        case -1: // 铐着的旧木拍：铁链“哐”一声，溅出几粒铁屑
          P('clank',x,y,0,0,.2,.26,{vr:0,color:'215,220,230'});
          spray('iron',n(3,6),2.6,1.5,4.5,.03,.4,{g:6,drag:2,color:'255,176,96'});
          break;
        case 0: // 破烂木拍：木屑乱飞，拍面“噗”地冒一口灰
          spray('chip',n(4,smash?11:7),2.8,1.5,smash?6.5:4.5,.05,.7,{g:7,drag:1.4,vr:16});
          this.add({type:'puff',x,y,vx:0,vy:.15,life:.45,t:0,size:.09,color:'214,196,166',g:0,drag:2});
          break;
        case 1: // 木拍：几片小木屑 + 一圈暖黄的拍响
          spray('chip',n(2,smash?7:4),2.2,1.5,4.5,.036,.55,{g:7,drag:1.5,vr:13});
          this.ring(x,y,F.c,.13,.26);
          break;
        case 2: // 合金拍：一道干净的金色挥拍弧
          this.add({type:'arc',x,y,ang:a,life:.24,t:0,size:smash?.42:.32,color:F.c,vx:0,vy:0,g:0,twin:smash});
          this.add({type:'star',x,y,life:.18,t:0,size:smash?.7:.42,color:F.hot,vx:0,vy:0,g:0,rot:rnd()*.8});
          break;
        case 3: // 喷射跑鞋：沿用简洁挥拍弧，不浮夸
        case 4: { // 动力战衣：稳健翠青微弧
          this.add({type:'arc',x,y,ang:a,life:.22,t:0,size:smash?.40:.30,color:F.c,vx:0,vy:0,g:0,twin:smash});
          this.add({type:'star',x,y,life:.16,t:0,size:smash?.62:.38,color:F.hot,vx:0,vy:0,g:0,rot:rnd()*.8});
          break;
        }
        case 5: // 火箭球拍：干净的暖橙金焰挥拍弧 + 少量火星
        case 6: { // 火箭喷射器：延续火箭拍手感，重杀触发利落尾焰
          const big=smash?1.25:1;
          this.add({type:'arc',x,y,ang:a,life:.24,t:0,size:smash?.46:.34,color:F.c,vx:0,vy:0,g:0,twin:smash});
          this.add({type:'star',x,y,life:.18,t:0,size:smash?.72:.44,color:F.hot,vx:0,vy:0,g:0,rot:rnd()*.8});
          if(e.rocket){
            P('shock',x,y,0,0,e.rocket==='overdrive'?.30:.22,.22,{ang:a,vr:0,color:'139,227,255'});
            spray('flame',n(2,5),0.8,1.2,4.2*big,.09,.28,{drag:3.2,g:-1.2});
            spray('ember',n(3,6),1.6,1.6,5.8,.024,.42,{g:4.5,drag:1.6});
            this.ring(x,y,'255,180,90',.22,.28);
          }else{
            spray('ember',n(1,3),1.2,1.2,3.8,.02,.32,{g:4,drag:1.8});
          }
          break;
        }
      }
      return true;
    }
    /** 果哥飞行中的球：仅火箭球拍/推进重击拖出克制的细密尾迹 */
    marketBall(m,dt) {
      const s=m.shuttle,p=s.live&&!s.held&&s.lastHitter>=0?m.players[s.lastHitter]:null,key=p?this.marketKey(p):null;
      this.ballFx=s.rocket && key>=5 ? key : null;
      if(this.ballFx==null || !(dt>0) || m.phase==='over')return;
      this.marketBallT=(this.marketBallT||0)+Math.min(dt,.05);
      const iv=this.quality?.065:.12;if(this.marketBallT<iv)return;this.marketBallT=0;
      const rnd=()=>this.marketRandom(),x=s.x,y=s.y,bx=-(s.vx||0)*.08,by=-(s.vy||0)*.08;
      const P=(form,xx,yy,ux,uy,size,life,extra)=>this.marketParticle(p,form,xx,yy,ux,uy,size,life,extra);
      if(s.gust?.rocket){
        P('flame',x,y,bx*.8,by*.8+.2,.055,.22,{drag:2.6,g:-1.2});
        P('ember',x,y,bx+(rnd()-.5)*1.2,by+rnd(),.02,.35,{g:3.5,drag:1.5});
      }else if(rnd()<.45){
        P('ember',x,y,bx*.7,by*.7,.018,.28,{g:2.5,drag:1.8});
      }
    }
    /** 移动：脚印、汗珠、拖鞋、急停、离子光痕、磁悬浮、反重力、火箭喷射 */
    marketFx(m,dt) {
      for(const p of m.players){
        if(YY.teacherConcealed?.(m,p))continue;
        const key=this.marketKey(p),state=this.marketFxState[p.idx];
        if(state.tier!==key){
          this.parts=this.parts.filter(q=>q.marketOwner!==p.idx);
          if(dt>0 && state.tier!=null && key!=null && key>state.tier && key>=3){
            this.marketParticle(p,'ascend',p.x,p.y+.9,0,0,.35,.65,{vr:0});
            for(let i=0;i<(this.quality?16:6);i++){const a=i*Math.PI*2/(this.quality?16:6);this.marketParticle(p,'shard',p.x+Math.cos(a)*.3,p.y+.8+Math.sin(a)*.6,Math.cos(a)*1.3,1.1+Math.sin(a)*1.2,.04,.65,{drag:2});}
          }
          Object.assign(state,{tier:key,timer:0,seq:0,step:0,sweat:0,foot:0,peak:0,sv:0,air:!p.onGround});
        }
        if(key==null || !(dt>0) || m.phase==='over' || m.practice && !m.tutorial && !m.sparring && p.idx===1)continue;
        const h=Math.min(dt,.05),vx=p.vx||0,speed=Math.abs(vx),air=!p.onGround,moving=speed>1.4,active=moving||air,d=p.dir,sv=Math.sign(vx);
        const lift=air&&!state.air,land=!air&&state.air;
        // 急停 / 急转：从高速里猛地刹住，或者跑着跑着突然掉头
        const skid=!air && state.peak>3 && (speed<state.peak*.4 || speed>1 && state.sv && sv!==state.sv);
        if(skid)state.peak=speed;else state.peak=Math.max(state.peak*Math.exp(-2.5*h),air?0:speed);
        state.air=air;if(speed>1)state.sv=sv;
        let pose=null;const P0=()=>pose||(pose=YY.charPose(p,this.time,{mood:'play'}));
        const at=(pt,ox=0,oy=0)=>[p.x+d*(pt[0]+ox),p.y+pt[1]+oy];
        const rnd=()=>this.marketRandom(),hq=!!this.quality,P=(form,x,y,ux,uy,size,life,extra)=>this.marketParticle(p,form,x,y,ux,uy,size,life,extra);
        const back=sv||-d; // 往身后喷：跑动时朝跑动反方向
        state.step+=h;state.sweat+=h;
        if(key<=2){
          if(key===-1){
            // 拖着铁球跑：地上刮出火星和灰
            if(!air && speed>1.2 && state.step>.1){
              state.step=0;const Q=P0(),bx=p.x+d*(Math.min(Q.F1[0],Q.F2[0])-.3);
              P('iron',bx,.04,-sv*(1+rnd()*2.2),.7+rnd()*1.6,.024,.32,{g:6,drag:1.5,color:'255,176,96'});
              this.add({type:'dust',x:bx,y:.03,vx:-sv*.5,vy:.25,life:.5,t:0,size:.06,g:.6,drag:2.5});
            }
          }else if(key===0){
            // 光脚：每一步一个脚印
            if(!air && speed>1.2 && state.step>.24){
              state.step=0;state.foot^=1;const Q=P0(),f=at(state.foot?Q.F1:Q.F2);
              P('print',f[0],.012,0,0,.08,1.8,{w:sv||d,vr:0,drag:0,color:'96,64,40'});
            }
          }else if(key===1){
            // 人字拖：啪嗒啪嗒，鞋跟扬起小灰
            if(!air && speed>1.2 && state.step>.22){
              state.step=0;state.foot^=1;const Q=P0(),f=at(state.foot?Q.F1:Q.F2,-.08);
              this.add({type:'puff',x:f[0],y:.05,vx:-sv*.45,vy:.16,life:.36,t:0,size:.045,color:'228,206,166',g:0,drag:2.5});
            }
            if(skid){for(let i=0;i<3;i++)this.add({type:'dust',x:p.x-state.sv*.1*i,y:.03,vx:-state.sv*(.6+rnd()),vy:.2+rnd()*.4,life:.55,t:0,size:.07,g:.6,drag:2.5});this.add({type:'streak',x:p.x,y:.02,w:-state.sv,life:.4,t:0,size:.45,color:'214,173,117',vx:0,vy:0,g:0,soft:true});}
          }else if(key===2 && !p.gear?.s && skid){
            // 运动鞋急停：一道白色刹车痕 + 两粒灰
            this.add({type:'streak',x:p.x,y:.02,w:-state.sv,life:.32,t:0,size:.5,color:'255,255,255',vx:0,vy:0,g:0});
            for(let i=0;i<2;i++)this.add({type:'dust',x:p.x,y:.03,vx:-state.sv*(.4+rnd()),vy:.2+rnd()*.3,life:.45,t:0,size:.06,g:.6,drag:2.5});
          }
          // 破产 / 入狱：跑起来汗如雨下
          if((key===0||key===-1) && (speed>2.6||air) && state.sweat>.38){
            state.sweat=0;const Q=P0(),hd=at(Q.hd,-.04,.05);
            for(let i=0;i<(hq?2:1);i++)P('sweat',hd[0],hd[1],-(sv||d)*(.8+rnd()*1.2)+(rnd()-.5),1+rnd()*1.2,.032,.75,{g:6,drag:.6,vr:0,color:'170,218,255'});
          }
          if(land && key<=1)for(let i=0;i<3;i++)this.add({type:'dust',x:p.x+(i-1)*.15,y:.03,vx:(i-1)*.8,vy:.2,life:.5,t:0,size:.07,g:.6,drag:2.5});
          continue;
        }
        const interval=hq?.09:.16;
        state.timer+=h;
        // 起跳瞬间：喷射跑鞋轻巧青白气圈；火箭喷射器短促暖橙尾焰
        if(lift){
          this.ring(p.x,.02,MARKET_FX[3].c,.14,.26,true);
          if(key>=6){
            for(let i=0;i<(hq?4:2);i++){const s=i%2?1:-1;P('flame',p.x+s*.08,.12,s*(1.1+rnd()*1.4),-.4,.055,.22,{drag:3,g:-.8});}
          }
        }
        if(skid && key>=3){
          this.add({type:'streak',x:p.x,y:.02,w:-state.sv,life:.26,t:0,size:.42,color:MARKET_FX[3].c,vx:0,vy:0,g:0,soft:true});
        }
        if(state.timer<interval)continue;state.timer-=interval;state.seq++;
        const Q=P0(),foot=state.seq%2?Q.F1:Q.F2,fw=at(foot,0,.03);
        // 喷射跑鞋：仅在高速冲刺或急转加速时留一缕干净气痕
        if((p.buff?.jetBurst>0 || speed>3.8) && !air){
          this.add({type:'streak',x:fw[0],y:fw[1]+.02,w:sv||d,life:.18,t:0,size:.32,color:MARKET_FX[3].c,vx:0,vy:0,g:0,soft:true});
        }
        // 火箭喷射器：仅在腾空/二段滞空时从紧凑双喷口吐出克制尾焰
        if(key>=6 && air){
          const bx=p.x-d*.16,by=p.y+Q.H[1]+.12;
          P('flame',bx,by,-vx*.2,-(p.buff?.jetHover>0?2.6:1.6),.055,.2,{drag:2.4,g:-.6});
          if(hq && p.buff?.jetHover>0)P('ember',bx,by,(rnd()-.5)*1.2,-1.8,.02,.28,{g:3,drag:1.6});
        }
      }
    }
    /** 装备粒子的形状。不发光的（木屑、脚印、汗珠、黑烟）正常叠加，其余用 lighter 发光 */
    drawMarketPart(ctx,q,X,Y,u,a,k) {
      const r=q.size*k,mx=this.mirror?-1:1,f=q.form,TAU=Math.PI*2;
      ctx.save();ctx.translate(X,Y);
      if(!MARKET_SOLID.has(f))ctx.globalCompositeOperation='lighter';
      ctx.strokeStyle=`rgb(${q.color})`;ctx.fillStyle=`rgb(${q.color})`;ctx.lineWidth=Math.max(1,r*.25);ctx.lineCap='round';ctx.lineJoin='round';
      switch(f){
        case 'chip': { // 木屑：翻滚着落地的细木条
          if(q.y<.02){q.y=.02;q.vy=0;q.vx*=.75;q.vr*=.7;}
          ctx.rotate(q.rot);ctx.globalAlpha=Math.min(1,a*2.5);
          ctx.fillRect(-r,-r*.22,r*2,r*.44);ctx.fillStyle='rgba(70,42,20,.6)';ctx.fillRect(-r,r*.04,r*2,r*.18);
          break;
        }
        case 'print': { // 光脚脚印：脚掌 + 四个脚趾，慢慢淡掉
          ctx.scale((q.w>0?1:-1)*mx,1);ctx.globalAlpha=.5*Math.min(1,a*1.8);
          ctx.beginPath();ctx.ellipse(0,0,r,r*.26,0,0,TAU);ctx.fill();
          for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(r*(1.12+i*.03),-r*.16+i*r*.1,r*(.13-i*.015),0,TAU);ctx.fill();}
          break;
        }
        case 'sweat': { // 汗珠：沿速度方向拉长的水滴，落地就没
          if(q.y<.03)q.life=Math.min(q.life,q.t+.04);
          ctx.rotate(Math.atan2(-q.vy,mx*q.vx));ctx.globalAlpha=Math.min(1,a*2);
          ctx.fillStyle=`rgba(${q.color},.9)`;ctx.beginPath();ctx.moveTo(-r*2.2,0);ctx.quadraticCurveTo(0,-r,r,0);ctx.quadraticCurveTo(0,r,-r*2.2,0);ctx.fill();
          ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.arc(r*.15,-r*.28,r*.26,0,TAU);ctx.fill();
          break;
        }
        case 'smoke': { // 黑烟：越飘越大、越淡
          const rr=r*(1+u*2.4),g=ctx.createRadialGradient(0,0,0,0,0,rr);
          ctx.globalAlpha=.5*a*Math.min(1,u*5+.25);
          g.addColorStop(0,`rgba(${q.color},.85)`);g.addColorStop(.6,`rgba(${q.color},.45)`);g.addColorStop(1,`rgba(${q.color},0)`);
          ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rr,0,TAU);ctx.fill();
          break;
        }
        case 'clank': { // 铁链一响：灰白的短促闪光
          ctx.globalAlpha=a;ctx.rotate(q.rot);
          for(let j=0;j<4;j++){const an=j*Math.PI/2;ctx.beginPath();ctx.moveTo(Math.cos(an)*r*.3,Math.sin(an)*r*.3);ctx.lineTo(Math.cos(an)*r*(.8+u*.6),Math.sin(an)*r*(.8+u*.6));ctx.stroke();}
          ctx.beginPath();ctx.arc(0,0,r*(.4+u*.9),0,TAU);ctx.stroke();
          break;
        }
        case 'iron': case 'ember': { // 铁屑火星 / 火箭火星：拖着短尾的亮点，越飞越红
          const col=f==='ember'?(u<.35?'255,236,170':u<.7?'255,150,50':'230,70,30'):q.color;
          const dx=mx*q.vx*k*.03,dy=-q.vy*k*.03;
          ctx.globalAlpha=a;ctx.strokeStyle=`rgb(${col})`;ctx.lineWidth=Math.max(1,r*.7);
          ctx.beginPath();ctx.moveTo(-dx,-dy);ctx.lineTo(0,0);ctx.stroke();
          ctx.fillStyle='rgba(255,250,225,.95)';ctx.beginPath();ctx.arc(0,0,Math.max(.8,r*.45),0,TAU);ctx.fill();
          break;
        }
        case 'flame': { // 火焰：白黄的芯 → 橙 → 暗红，顺着速度拖出火舌
          const flick=1+Math.sin(this.time*41+q.rot*9)*.12,grow=u<.22?.55+u*2:1-(u-.22)*.55,rr=r*grow*flick;
          const col=u<.2?'255,214,110':u<.55?'255,128,36':'214,54,22';
          ctx.rotate(Math.atan2(-q.vy,mx*q.vx));
          // 火身用正常叠加保住橙红色（绿地板上不会被 lighter 染成黄绿），只有白热的芯发光
          const g=ctx.createRadialGradient(rr*.3,0,0,0,0,rr*1.8);g.addColorStop(0,`rgba(${col},${.95*a})`);g.addColorStop(.7,`rgba(${col},${.5*a})`);g.addColorStop(1,`rgba(${col},0)`);
          ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(rr*1.15,0);ctx.quadraticCurveTo(rr*.25,-rr,-rr*1.9,0);ctx.quadraticCurveTo(rr*.25,rr,rr*1.15,0);ctx.fill();
          if(u<.5){ctx.globalCompositeOperation='lighter';ctx.fillStyle=`rgba(255,240,200,${a*(1-u*2)})`;ctx.beginPath();ctx.ellipse(rr*.3,0,rr*.55,rr*.32,0,0,TAU);ctx.fill();}
          break;
        }
        case 'bolt': { // 电弧：每帧重新折一次，带一根小分叉
          let s=(q.seed+Math.floor(q.t*30)*977)>>>0;const R=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)/4294967296;
          const L=r*(.55+u*.6),cx=mx*Math.cos(q.ang),cy=-Math.sin(q.ang),pts=[[0,0]];
          for(let i=1;i<=6;i++){const t=i/6,off=(R()-.5)*L*.4*(i<6?1:.3);pts.push([cx*L*t-cy*off,cy*L*t+cx*off]);}
          const br=pts[3],ba=Math.atan2(cy,cx)+(R()>.5?.7:-.7),fork=[br,[br[0]+Math.cos(ba)*L*.25,br[1]+Math.sin(ba)*L*.25],[br[0]+Math.cos(ba)*L*.42+(R()-.5)*L*.1,br[1]+Math.sin(ba)*L*.42]];
          ctx.globalAlpha=a*(R()>.18?1:.35);
          for(const [w,c] of [[r*.11,`rgb(${q.color})`],[r*.04,'rgb(240,255,255)']]){
            ctx.lineWidth=Math.max(1,w);ctx.strokeStyle=c;
            for(const line of [pts,fork]){ctx.beginPath();line.forEach((pt,i)=>i?ctx.lineTo(pt[0],pt[1]):ctx.moveTo(pt[0],pt[1]));ctx.stroke();}
          }
          break;
        }
        case 'slash': { // 纳米光刃：朝出球方向鼓起的新月刀光
          ctx.rotate(Math.atan2(-Math.sin(q.ang),mx*Math.cos(q.ang)));
          const R1=r*(.75+u*.55),sw=1.2,th=r*.32*(1-u*.65),c=-R1*.55;
          ctx.globalAlpha=a;
          const g=ctx.createLinearGradient(c,0,c+R1,0);g.addColorStop(0,`rgba(${q.color},0)`);g.addColorStop(.7,`rgba(${q.color},.85)`);g.addColorStop(1,'rgba(245,255,240,1)');
          ctx.fillStyle=g;ctx.beginPath();ctx.arc(c,0,R1,-sw,sw);ctx.arc(c-th,0,R1-th*.25,sw,-sw,true);ctx.closePath();ctx.fill();
          ctx.strokeStyle='rgba(245,255,240,.95)';ctx.lineWidth=Math.max(1,r*.05);ctx.beginPath();ctx.arc(c,0,R1,-sw*.8,sw*.8);ctx.stroke();
          break;
        }
        case 'magring': { // 磁悬浮：地面上一圈慢慢扩开的磁场，带六颗磁极点
          const rr=r*(1+u*.9),ry=rr*.22;ctx.globalAlpha=.6*a;ctx.lineWidth=Math.max(1,r*.06);
          ctx.beginPath();ctx.ellipse(0,0,rr,ry,0,0,TAU);ctx.stroke();
          ctx.globalAlpha=.3*a;ctx.beginPath();ctx.ellipse(0,0,rr*.62,ry*.62,0,0,TAU);ctx.stroke();
          ctx.globalAlpha=.8*a;for(let j=0;j<6;j++){const an=j*TAU/6+this.time*1.6;ctx.fillRect(Math.cos(an)*rr-1.5,Math.sin(an)*ry-1.5,3,3);}
          break;
        }
        case 'orbit': { // 粒子加速环：环越收越紧，最后在中心闪一下
          const rr=r*(1.25-u*.95),spin=this.time*14;ctx.globalAlpha=a;ctx.lineWidth=Math.max(1,r*.07);
          ctx.beginPath();ctx.ellipse(0,0,rr,rr*.42,-.35,0,TAU);ctx.stroke();
          ctx.fillStyle=`rgb(${MARKET_FX[5].hot})`;
          for(let j=0;j<5;j++){const an=spin+j*TAU/5,px=Math.cos(an)*rr,py=Math.sin(an)*rr*.42,c=Math.cos(-.35),s=Math.sin(-.35);ctx.beginPath();ctx.arc(px*c-py*s,px*s+py*c,Math.max(1.2,r*.07),0,TAU);ctx.fill();}
          if(u>.6){ctx.globalAlpha=(1-u)*2.5;ctx.fillStyle='rgb(245,235,255)';ctx.beginPath();ctx.arc(0,0,r*(u-.6)*1.8,0,TAU);ctx.fill();}
          break;
        }
        case 'glitch': { // 量子错位：几条品红 / 青色的错位横条，闪烁
          let s=(q.seed+Math.floor(q.t*26)*613)>>>0;const R=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)/4294967296;
          for(let j=0;j<4;j++){
            ctx.globalAlpha=a*(.5+R()*.5);ctx.fillStyle=j%2?'rgb(90,240,255)':'rgb(255,96,220)';
            ctx.fillRect((R()-.6)*r*1.6,(R()-.5)*r*1.4,r*(.6+R()*1.2),Math.max(1.5,r*.1));
          }
          break;
        }
        case 'shock': {
          ctx.globalAlpha=a*a;ctx.rotate(Math.atan2(-Math.sin(q.ang),mx*Math.cos(q.ang)));
          ctx.beginPath();ctx.ellipse(0,0,r*(.35+u*1.7),r*(1+u*3),0,0,TAU);ctx.stroke();
          ctx.strokeStyle='#f2fcff';ctx.beginPath();ctx.moveTo(-r*.2,0);ctx.lineTo(r*(1+u*3),0);ctx.stroke();
          break;
        }
        case 'ascend': {
          ctx.globalAlpha=a*a;
          ctx.beginPath();ctx.ellipse(0,-u*k*.45,r*(1+u*1.7),r*.3,0,0,TAU);ctx.stroke();
          ctx.globalAlpha*=.4;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*r*.45,k*.5);ctx.lineTo(i*r*.45,-k*(.2+u));ctx.stroke();}
          break;
        }
        case 'plasma': {
          ctx.globalAlpha=a*a;ctx.rotate(Math.atan2(-q.vy,mx*q.vx));
          ctx.beginPath();ctx.ellipse(0,0,r*(2.4-u),r*(1-u*.4),0,0,TAU);ctx.fill();
          ctx.fillStyle='#d6fcff';ctx.beginPath();ctx.ellipse(-r*.2,0,r*1.25,r*.4,0,0,TAU);ctx.fill();
          break;
        }
        case 'ion': {
          ctx.globalAlpha=a*a;const dx=mx*q.vx*k*.045,dy=-q.vy*k*.045;
          ctx.beginPath();ctx.moveTo(-dx,-dy);ctx.lineTo(dx,dy);ctx.stroke();ctx.fillStyle='#efffff';ctx.fillRect(-r*.35,-r*.35,r*.7,r*.7);
          break;
        }
        default: { // hex 纳米六角 / shard 量子碎片
          ctx.globalAlpha=a*a;ctx.rotate(q.rot);ctx.beginPath();const n=f==='hex'?6:4;
          for(let j=0;j<n;j++){const an=j*TAU/n;ctx.lineTo(Math.cos(an)*r,Math.sin(an)*r*(n===4?1.7:1));}ctx.closePath();ctx.stroke();
          if(n===4){ctx.globalAlpha*=.55;ctx.fill();}
        }
      }
      ctx.restore();
    }
    drawMarketAura(ctx,p) {
      const tier=p.market?YY.marketTier(p.market):-1;if(tier<4 || YY.marketDebt(p.market.coins))return;
      if(!(p.cnt?.gearEx?.shield>0))return;
      // 动力战衣护盾就绪：仅画一圈轻透克制的翠青护盾细环，便于双方识别
      const k=this.sc,x=this.sx(p.x),y=this.sy(p.y+.95),pulse=.5+.5*Math.sin(this.time*4);
      ctx.save();
      ctx.strokeStyle=`rgba(82,227,168,${.28+.12*pulse})`;
      ctx.lineWidth=Math.max(1.2,k*.014);
      ctx.beginPath();ctx.ellipse(x,y,k*.44,k*.72,0,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    }
    // ---------- 互动表情 ----------
    /** 收到 / 发出一个表情：self 在头顶冒泡；throw 飞过网落到对手身上 */
    emote(ev) {
      const e = YY.emote && YY.emote(ev.id); if (!e || !(ev.p === 0 || ev.p === 1)) return;
      if (!this.emotes) this.emotes = [];
      // 同一人连发时替换头顶的旧贴纸，避免叠成一摞
      if (e.kind === 'self') this.emotes = this.emotes.filter((x) => !(x.kind === 'self' && x.p === ev.p));
      this.emotes.push({ id: e.id, e, p: ev.p, kind: e.kind, t: 0, flight: e.kind === 'throw' ? 0.8 : 0, life: e.kind === 'throw' ? 2.3 : 2.4, hit: false });
      if (this.emotes.length > 6) this.emotes.shift();
      this.emoteMood = this.emoteMood || [null, null];
      if (e.mood) this.emoteMood[ev.p] = { mood: e.mood, t: 1.6 };
    }
    /** 贴纸半径：随球场缩放，手机上约 18–30 像素，始终小巧 */
    emoteSize() { return clamp(this.sc * 0.32, 15, 30) * (this.hudK > 1 ? 1.05 : 1); }
    headOf(p) { return { x: p.x, y: p.y + 2.05, z: p.z ?? 0 }; }
    /** 气泡落点：优先头顶，碰到触屏按键就依次试 偏向球网 / 偏向底线 / 更高 */
    emoteSpot(X, Y, r, inward, board) {
      const avoid = this.hudAvoid?.() || [], rects = board ? [...avoid, board] : avoid;
      if (!rects.length) return [X, Y];
      const hit = (x, y) => rects.some((b) => x + r > b.x && x - r < b.x + b.w && y + r * 1.7 > b.y && y - r * 1.7 < b.y + b.h);
      const d = r * 2.6;
      for (const [dx, dy] of [[0, 0], [inward * d, 0], [-inward * d, 0], [0, -d * .8], [inward * d, -d * .8], [-inward * d, -d * .8]]) {
        const x = clamp(X + dx, r, this.W - r), y = clamp(Y + dy, r * 1.8, this.H - r * 1.4);
        if (!hit(x, y)) return [x, y];
      }
      return [X, Y];
    }
    drawEmoteBubble(ctx, x, y, s, id, t, label, color, alpha) {
      const pop = YY.emotePop(t / 0.3), r = s * 1.28 * pop;
      if (r <= 0.5) return;
      ctx.save(); ctx.globalAlpha *= alpha;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(x, y + 3, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r * .28, y + r * .82); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x + r * .28, y + r * .82); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r - 1, 0, Math.PI * 2); ctx.stroke();
      YY.drawEmote(ctx, id, x, y, s * .82 * pop, t);
      if (label && pop > .5) {
        const fs = Math.round(clamp(s * .62, 10, 15)); ctx.font = canvasFont(fs, 900);
        const tw = ctx.measureText(label).width, ly = y - r - fs * .75;
        ctx.fillStyle = 'rgba(12,18,38,.82)'; rr(ctx, x - tw / 2 - 7, ly - fs * .62, tw + 14, fs * 1.3, fs * .65); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, ly + 1);
      }
      ctx.restore();
    }
    /** 头顶转圈的小星星（羽球敲头） */
    drawDizzy(ctx, x, y, s, t, alpha) {
      ctx.save(); ctx.globalAlpha *= alpha;
      for (let i = 0; i < 3; i++) {
        const a = t * 6 + i * Math.PI * 2 / 3, px = x + Math.cos(a) * s * 1.1, py = y + Math.sin(a) * s * .35;
        ctx.fillStyle = i % 2 ? '#ffffff' : '#ffd84a'; ctx.beginPath();
        for (let j = 0; j < 10; j++) { const an = -Math.PI / 2 + j * Math.PI / 5, q = j % 2 ? s * .14 : s * .32; ctx.lineTo(px + Math.cos(an) * q, py + Math.sin(an) * q); }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    drawEmotes(ctx, m, dt, project) {
      const list = this.emotes; if (this.emoteMood) for (const em of this.emoteMood) if (em) em.t -= dt;
      if (!list || !list.length || !m.players || !YY.drawEmote) return;
      const s = this.emoteSize(), sh = m.shuttle, board = project ? this.scoreboardLayout() : null;
      const screen = project || ((x, y) => ({ x: this.sx(x), y: this.sy(y) }));
      const mid = screen(0, 0, 0).x;
      for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i]; q.t += dt;
        if (q.t >= q.life) { list.splice(i, 1); continue; }
        const from = m.players[q.p], to = m.players[1 - q.p]; if (!from || !to) continue;
        const fade = Math.min(1, (q.life - q.t) / 0.35);
        // 球飞过贴纸附近时变淡，不挡球
        const near = (x, y, z) => (sh?.live && Math.hypot(sh.x - x, sh.y - y, project ? (sh.z ?? 0) - z : 0) < 1.3 ? 0.3 : 1);
        if (q.kind === 'self') {
          const h = this.headOf(from), wy = h.y + 0.75, { x: X0, y: Y0 } = screen(h.x, wy, h.z);
          if (!q.off || project) { const sp = this.emoteSpot(X0, Y0, s * 1.3, Math.sign(mid - X0) || 1, board); q.off = [sp[0] - X0, sp[1] - Y0]; }
          const X = X0 + q.off[0], Y = Y0 + q.off[1];
          this.drawEmoteBubble(ctx, X, Y, s, q.id, q.t, q.t < 1.6 ? q.e.name : '', q.e.color, fade * near(h.x, wy, h.z));
          continue;
        }
        // —— 投掷类：飞行 ——
        const floor = q.e.floor, a = { x: from.x + from.dir * (floor ? .3 : .35), y: floor ? .08 : from.y + 1.55, z: from.z ?? 0 };
        const b = floor ? { x: to.x - to.dir * .05, y: .08, z: to.z ?? 0 } : this.headOf(to);
        if (q.t < q.flight) {
          const u = q.t / q.flight, k = 1 - Math.pow(1 - u, 1.6);
          const x = a.x + (b.x - a.x) * k, y = floor ? 0.1 + Math.abs(Math.sin(u * Math.PI * 3)) * 0.12 * (1 - u) : a.y + (b.y - a.y) * k + Math.sin(u * Math.PI) * (2.2 + Math.abs(b.x - a.x) * 0.08);
          const { x: X, y: Y } = screen(x, y, lerp(a.z, b.z, k));
          const direction = Math.sign(screen(b.x, b.y, b.z).x - screen(a.x, a.y, a.z).x) || 1;
          ctx.save(); ctx.translate(X, Y); ctx.rotate((floor ? 2 : 1.2) * Math.PI * u * direction);
          YY.drawEmote(ctx, q.id, 0, 0, s * (floor ? 0.62 : 0.72), q.t); ctx.restore();
          // 一道淡淡的拖尾
          ctx.fillStyle = `rgba(255,255,255,${0.25 * (1 - u)})`; ctx.beginPath(); ctx.arc(X, Y, s * 0.3, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        // —— 命中：一次性效果 ——
        const ht = q.t - q.flight;
        if (!q.hit) {
          q.hit = true; this.emoteMood = this.emoteMood || [null, null];
          if (q.e.hitMood) this.emoteMood[1 - q.p] = { mood: q.e.hitMood, t: 1.6 };
          const savedZ = this.effectZ; this.effectZ = project ? b.z : null;
          if (q.id === 'flower') for (let j = 0; j < 7; j++) this.add({ type: 'petal', x: b.x + (Math.random() - 0.5) * 0.5, y: b.y + 0.2, vx: (Math.random() - 0.5) * 1.6, vy: 0.6 + Math.random() * 0.8, life: 1.1, t: 0, size: 0.05, color: j % 2 ? '#ff9cc2' : '#ffd1e3', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, g: 1.2, drag: 2 });
          else if (q.id === 'milktea') for (let j = 0; j < 5; j++) this.add({ type: 'gstar', x: b.x + (j - 2) * 0.18, y: b.y + 0.3, vx: 0, vy: 0.9, life: 0.9, t: 0, delay: j * 0.06, size: 0.06, color: '255,170,200', on: true, g: 0 });
          else if (q.id === 'bonk') { this.add({ type: 'cross', x: b.x, y: b.y + 0.15, life: 0.2, t: 0, size: 0.35, color: '255,240,180', vx: 0, vy: 0, g: 0 }); }
          else if (q.id === 'banana') this.dust(b.x, 4, false);
          this.effectZ = savedZ;
        }
        const base = screen(b.x, b.y, b.z), alpha = fade;
        if (q.id === 'bonk') { // 球从头顶弹开，星星绕头转
          const h = this.headOf(to), bx = h.x + to.dir * -ht * 1.4, by = h.y + 0.25 + ht * 2.2 - ht * ht * 6;
          if (by > 0.1) { const p = screen(bx, by, h.z); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ht * 10); YY.drawEmote(ctx, 'bonk', 0, 0, s * 0.62, q.t); ctx.restore(); }
          const p = screen(h.x, h.y + .25, h.z); this.drawDizzy(ctx, p.x, p.y, s, q.t, alpha);
        } else if (q.id === 'banana') { // 香蕉皮停在脚边，对手头上冒汗
          ctx.save(); ctx.globalAlpha *= alpha; YY.drawEmote(ctx, 'banana', base.x + Math.sin(ht * 20) * 2, base.y, s * .62, q.t); ctx.restore();
        }
        // 收到的反应气泡偏向球网一侧，不和对方自己头顶的表情叠在一起
        const h = this.headOf(to), wy = h.y + 0.6, rx = h.x - (to.side || Math.sign(to.x) || 1) * 0.95, { x: RX, y: RY } = screen(rx, wy, h.z);
        if (!q.roff || project) { const sp = this.emoteSpot(RX, RY, s * 1.2, Math.sign(mid - RX) || 1, board); q.roff = [sp[0] - RX, sp[1] - RY]; }
        this.drawEmoteBubble(ctx, RX + q.roff[0], RY + q.roff[1], s * 0.9, q.id, ht, q.e.hit, q.e.color, alpha * near(rx, wy, h.z) * (q.id === 'bonk' || q.id === 'banana' ? 0 : 1));
        if (q.id === 'bonk' || q.id === 'banana') { // 只有一句短短的反应字
          const fs = Math.round(clamp(s * .8, 12, 20)), at = screen(h.x, wy - .1, h.z), Y = at.y - ht * 10;
          ctx.save(); ctx.globalAlpha *= alpha; ctx.font = canvasFont(fs, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,18,38,.85)'; ctx.strokeText(q.e.hit, at.x, Y); ctx.fillStyle = q.id === 'bonk' ? '#ffe066' : '#ffffff'; ctx.fillText(q.e.hit, at.x, Y);
          if (q.id === 'banana') { ctx.fillStyle = '#7fd6ff'; ctx.beginPath(); ctx.ellipse(at.x + fs, screen(h.x, h.y + .2, h.z).y, fs * .18, fs * .28, 0, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
      }
    }
    /** 急停折返：脚下擦出一道地板尘 */
    skid(p, v) {
      if (!p) return;
      const n = Math.round(clamp((v || 3) / 1.2, 2, 6));
      for (let i = 0; i < n; i++) this.add({ type: 'dust', x: p.x - Math.sign(p.vx || 1) * 0.1, y: 0.03, vx: -Math.sign(p.vx || 1) * (0.6 + Math.random() * 1.4), vy: 0.3 + Math.random() * 0.6, life: 0.32 + Math.random() * 0.2, t: 0, size: 0.06 + Math.random() * 0.05, color: '220,220,230', g: 2.2, drag: 3 });
    }
    netFx(e) {
      this.netWob = 1;
      this.netStrike = { time:this.time, y:e.y, dir:e.dir||1, force:e.force??.5 };
      this.trail.length = 0;
      this.burst(e.x,e.y,e.surface==='tape'?4:2,'225,236,249',.6+this.netStrike.force,.014);
    }
    landFx(x, inB) {
      this.dust(x, 12, true);
      this.ring(x, 0, inB ? '120,255,170' : '255,110,110', 0.25, 0.7, true);
      this.columns.push({ x, z: this.effectZ, inB, t: 0, life: 1.4 });
    }
    pointFx(winner, m, label) {
      this.lastWinner = winner; this.pointSeq = (this.pointSeq || 0) + 1;
      const look = this.lookOf(m, winner);
      const p = m.players[winner];
      this.confetti(p.x, 2.6, 26, [look.shirt, look.trim, '#ffffff', look.racket]);
      this.venueEvent('point', { text: label || '得分！', color: look.shirt });
      this.kick(0.45, m.landMark ? m.landMark.x : 0, 0.6);
    }
    victoryFx(winner, m, text) {
      this.lastWinner = winner;
      const look = this.lookOf(m, winner);
      for (let i = 0; i < 4; i++) this.confetti(-6 + i * 4, 6.5, 30, [look.shirt, look.trim, '#ffffff', '#ffd23f', look.racket]);
      this.venueEvent('over', { text: text || '胜利', color: look.shirt });
      this.flash = 0.3; this.flashCol = '255,255,255';
    }

    // ---------- 镜头 ----------
    updateCam(m, dt, o) {
      const c = this.cam;
      if (o?.replayCam) {
        const rc = o.replayCam;
        const tx = clamp(this.sx(rc.x), this.W * .16, this.W * .84);
        const ty = clamp(this.sy(rc.y), this.H * .22, this.H * .82);
        const k = rc.snap ? 1 : 1 - Math.exp(-9 * dt);
        c.px += (tx - c.px) * k;
        c.py += (ty - c.py) * k;
        c.z += ((rc.z || 1.32) - c.z) * (rc.snap ? 1 : 1 - Math.exp(-7 * dt));
        this.shake = Math.max(0, this.shake - dt * 4);
        const sh = this.shake * this.shake * Math.min(5, this.sc * .10);
        this.shx = Math.sin(this.time * 72) * sh;
        this.shy = Math.sin(this.time * 91 + .7) * sh * .45;
        if (rc.track && m.shuttle) {
          // Keep high lobs and shots near the baseline in frame on short displays.
          const q = this.screenPoint(m.shuttle.x, m.shuttle.y);
          this.shx += clamp(q.x, .08 * this.W, .92 * this.W) - q.x;
          this.shy += clamp(q.y, .13 * this.H, .88 * this.H) - q.y;
        }
        return;
      }
      c.kick = Math.max(0, c.kick - dt * 3.8);
      const serving = m.phase === 'serve' ? 1 : 0;
      c.serve += (serving - c.serve) * (1 - Math.exp(-2.5 * dt));
      let tx = this.cx, ty = this.gy - 2 * this.sc;
      if (c.serve > 0.05 && m.players) { const sp = m.players[m.server]; tx = lerp(tx, this.sx(sp.x * 0.7), c.serve); ty = lerp(ty, this.gy - 1.2 * this.sc, c.serve); }
      if (c.kick > 0.02) { tx = lerp(tx, c.fx, Math.min(1, c.kick * 1.45)); ty = lerp(ty, c.fy, Math.min(1, c.kick * 1.45)); }
      const k = 1 - Math.exp(-6.5 * dt);
      c.px += (tx - c.px) * k; c.py += (ty - c.py) * k;
      const tz = 1 + c.serve * 0.04 + c.kick * 0.075;
      c.z += (tz - c.z) * (1 - Math.exp(-(tz>c.z?22:10) * dt));
      this.shake = Math.max(0, this.shake - dt * 3.4);
      const sh = this.shake * this.shake * Math.min(7.5, this.sc * .14);
      this.shx = Math.sin(this.time * 78) * sh;
      this.shy = Math.sin(this.time * 97 + .7) * sh * .48;
    }
    applyCam(par) {
      const c = this.cam, d = this.dpr;
      const z = 1 + (c.z - 1) * par;
      this.ctx.setTransform(d * z, 0, 0, d * z, d * (c.px * (1 - z) + this.shx * par), d * (c.py * (1 - z) + this.shy * par));
    }

    screenPoint(x, y) {
      const c = this.cam;
      return { x: this.sx(x) * c.z + c.px * (1-c.z) + this.shx,
        y: this.sy(y) * c.z + c.py * (1-c.z) + this.shy };
    }
    scoreboardBounds() {
      const b=this.scoreboardLayout();
      return {x:b.x,y:b.y,w:b.w,h:b.side?b.h:b.h+54};
    }
    /** 顶部高球优先于 HUD；仅重绘顶部区域，不改变球的位置与碰撞半径。 */
    drawHighShuttle(ctx, m, s=m.shuttle, trail=this.trail) {
      if (!s.live || s.held || s.hide || s.veil > 0) return;
      const pt = this.screenPoint(s.x,s.y), bounds = this.scoreboardBounds();
      if (pt.y > bounds.y + bounds.h + 22) return;
      ctx.save();
      ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      if (pt.y < 10) {
        const x = clamp(pt.x, 22, this.W-22), y = bounds.y+bounds.h+14;
        ctx.fillStyle = 'rgba(7,15,29,.9)'; rr(ctx,x-25,y-10,50,42,12); ctx.fill();
        if(s.rainbow) YY.SkillFX.rainbowBall(ctx,x,y+.5,-Math.PI/2,3.6,m.time,YY.prismIndex(s.rainbow.start,m.time));
        else {ctx.fillStyle='#fff2ac';ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x-7,y+5);ctx.lineTo(x+7,y+5);ctx.closePath();ctx.fill();}
        ctx.fillStyle='#fff2ac';ctx.font = canvasFont(Math.round(11*this.hudK), 'bold'); ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.y.toFixed(1)+'米',x,y+20);
      } else {
        ctx.beginPath();ctx.rect(0,0,this.W,bounds.y+bounds.h+30);ctx.clip();
        this.applyCam(1);
        this.drawTrail(ctx,trail.slice(-7),s.shot,false);
        this.drawShuttle(ctx,s,m.time,m);
      }
      ctx.restore();
    }

    // ---------- 场景元素 ----------
    netTile(points,dpr,paint) {
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const x=Math.floor(Math.min(...xs)-8),y=Math.floor(Math.min(...ys)-8);
      const w=Math.ceil(Math.max(...xs)+8-x),h=Math.ceil(Math.max(...ys)+8-y);
      const cv=YY.platform.createCanvas();cv.width=Math.ceil(w*dpr);cv.height=Math.ceil(h*dpr);
      const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,-x*dpr,-y*dpr);paint(g);
      return {cv,x,y,w:cv.width/dpr,h:cv.height/dpr};
    }
    drawNet(ctx) {
      if(this.netWob||this.netOff||ctx!==this.ctx)return this.paintNet(ctx);
      let tile=this.flatNet;
      if(!tile||tile.mirror!==this.mirror){
        const points=[];
        for(const z of [-3.05,3.05])for(const y of [0,C.NET_H+.06])points.push(this.P(0,y,z));
        tile=this.flatNet=this.netTile(points,this.dpr*1.15,g=>this.paintNet(g));
        tile.mirror=this.mirror;
      }
      ctx.drawImage(tile.cv,tile.x,tile.y,tile.w,tile.h);
    }
    paintNet(ctx) {
      const HW = 3.05;
      const strike=this.netStrike, wob=strike?this.netWob:0, segments=wob?12:1;
      const age = Math.max(0,this.time-(strike?.time??this.time));
      // The impulse travels from the contact out to the fixed posts.
      const point = (z,y) => {
        let dx=0;
        if(wob){
          const distance=Math.hypot(z,(y-clamp(strike?.y??C.NET_H,.79,C.NET_H))*1.5);
          const phase=age-distance*.050;
          if(phase>=0)dx=(strike?.dir||1)*(.11+.30*(strike?.force??.5))*wob*
            (1-(z/HW)**2)*Math.exp(-distance*.75-6*phase)*Math.sin(phase*33);
        }
        return this.P(dx,y,z);
      };
      const top = z => point(z,C.NET_H);
      const bot = z => point(z,.79);
      const t0 = top(-HW), b1 = bot(HW);
      ctx.beginPath();
      ctx.moveTo(t0[0], t0[1]);
      for (let i = 1; i <= segments; i++) { const p = top(-HW + (i / segments) * HW * 2); ctx.lineTo(p[0], p[1]); }
      ctx.lineTo(b1[0], b1[1]);
      for(let i=segments-1;i>=0;i--){const b=bot(-HW+i/segments*HW*2);ctx.lineTo(b[0],b[1]);}
      ctx.closePath();
      ctx.fillStyle = 'rgba(15,15,25,0.3)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(235,235,250,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const z = -HW + (i / 18) * HW * 2, rows=wob?7:1;
        for(let j=0;j<=rows;j++){const p=point(z,lerp(.79,C.NET_H,j/rows));j?ctx.lineTo(...p):ctx.moveTo(...p);}
      }
      for (let j = 1; j < 7; j++) {
        const y = 0.79 + (j / 7) * (C.NET_H - 0.79);
        for (let i = 0; i <= segments; i++) { const z = -HW + (i / segments) * HW * 2; const p = point(z,y); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
      }
      ctx.stroke();
      // 网带：向下填充 6cm，上沿即物理网高（带织物受光高光与底缘折影）
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(...t0);
      for(let i=1;i<=segments;i++)ctx.lineTo(...top(-HW+i/segments*HW*2));
      for(let i=segments;i>=0;i--)ctx.lineTo(...point(-HW+i/segments*HW*2,C.NET_H-.06));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(130,150,185,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for(let i=0;i<=segments;i++){const q=point(-HW+i/segments*HW*2,C.NET_H-.06);i?ctx.lineTo(...q):ctx.moveTo(...q);}
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1.2, this.sc * 0.018);
      ctx.beginPath();
      for(let i=0;i<=segments;i++){const q=top(-HW+i/segments*HW*2);i?ctx.lineTo(...q):ctx.moveTo(...q);}
      ctx.stroke();
      for (const z of [-HW, HW]) {
        const a = this.P(0, 0, z), b = this.P(0, C.NET_H + 0.06, z);
        const w = Math.max(3.2, this.sc * 0.078);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.ellipse(a[0] + w * 0.35, a[1] + 1, w * 1.85, w * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createLinearGradient(a[0] - w, 0, a[0] + w, 0);
        g.addColorStop(0, '#6a748e'); g.addColorStop(0.4, '#eef3ff'); g.addColorStop(0.68, '#ffffff'); g.addColorStop(1, '#5d667e');
        ctx.strokeStyle = g; ctx.lineWidth = w; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.fillStyle = '#252c44';
        ctx.beginPath(); ctx.ellipse(a[0], a[1], w * 1.45, w * 0.52, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#dce6fa';
        ctx.beginPath(); ctx.ellipse(b[0], b[1], w * 0.62, w * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    updateSpring(p, dt) {
      const s = this.springs[p.idx];
      const tx = clamp(-p.vx * p.dir * 0.03, -0.12, 0.12), ty = clamp(-p.vy * 0.025, -0.1, 0.1) + Math.sin(this.time * 6 + p.idx) * 0.01;
      s.vx += ((tx - s.x) * 90 - s.vx * 9) * dt;
      s.vy += ((ty - s.y) * 90 - s.vy * 9) * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
    }

    moodOf(p, m) {
      if (m.practice) return 'play';
      // 互动表情：死球间隙做个小动作（回合进行中不打断击球动作）
      const em = this.emoteMood && this.emoteMood[p.idx];
      if (em && em.t > 0 && m.phase !== 'rally' && !p.swing) return em.mood;
      if ((m.phase === 'point' || m.phase === 'over') && this.lastWinner >= 0) {
        const n = (this.pointSeq || 0) + p.idx * 2;
        if (p.idx === this.lastWinner) return m.phase === 'over' ? 'cheer' : ['happy', 'fist', 'cheer', 'point'][n % 4];
        return m.phase === 'over' ? 'tired' : ['sad', 'tired', 'sad', 'angry'][n % 4];
      }
      if (p.buff && (p.buff.prone > 0 || p.buff.tripped > 0)) return 'sad';
      // 体能透支：死球间隙弯腰喘气
      if (m.phase === 'serve' && p.idx !== m.server && !p.swing && p.stamina != null && p.stamina < 22) return 'tired';
      return 'play';
    }

    characterSkill(e) {
      const casts=this.characterCasts||(this.characterCasts=[]);
      casts[e.p]={id:e.id,start:this.time,stage:e.stage};
    }
    charOpts(p, m, extra) {
      const cast=this.characterCasts?.[p.idx];
      const sketch=m.players[p.idx]===p&&YY.CharacterArt?.sketchAction(m,p);
      let action=sketch||YY.CharacterArt?.matchAction?.(m,p,cast?.id==='suxieben'?null:cast,this.time);
      if(m.courtMode!=='3d'){
        const holds=this.skillHolds||(this.skillHolds=[]),old=holds[p.idx];
        if(action?.holding)holds[p.idx]={pose:action,time:this.time};
        else if(old&&!action&&!p.swing&&m.phase==='rally'&&this.time-old.time<.14)action={...old.pose,e:old.pose.e*(1-(this.time-old.time)/.14)};
        else holds[p.idx]=null;
      }
      const art=YY.CharacterArt?.profile(this.lookOf(m,p.idx));
      const pulse = this.gearPulse && this.gearPulse[p.idx];
      const shoePulse = clamp(((pulse?.shoe?.until || 0)-this.time)/.45,0,1), racketPulse = clamp(((pulse?.racket?.until || 0)-this.time)/.45,0,1);
      const s = m.shuttle;
      const unseen=YY.clubHintHidden?.(m,p.idx),gx = unseen?1:(s.x - p.x) * p.dir, gyv = unseen?0:s.y - (p.y + 1.6);
      const L = Math.hypot(gx, gyv) || 1;
      const o = Object.assign({ identity:YY.CharacterArt?.motionFor(p,this.lookOf(m,p.idx)), mechanical:YY.CharacterArt?.mechanical(m,p), shoePulse, racketPulse, action, art, quality:this.quality, time: this.time, mood: this.moodOf(p, m), gazeX: gx / L, gazeY: gyv / L, spring: [this.springs[p.idx].x, this.springs[p.idx].y], f: (this.mirror ? -1 : 1) * p.dir, glow: Math.max(0, p.flash || 0) * 4 }, extra || {});
      o.inkReady=YY.clubInkReady?.(m,p);
      o.serveReady = m.phase === 'serve' && m.server === p.idx && s.held;
      if(m.phase==='rally'&&!p.swing?.serve&&m.ents?.some(e=>e.o===p.idx&&e.t>0&&(e.sid==='weichui'||e.sid==='tailFx'))){
        o.boneTail=true;o.hideRacket=true;
      }
      if(sketch?.e>.22&&!p.swing)o.hideRacket=true;
      const incoming = !unseen && !s.hide && !(s.veil>0) && s.live && !s.held && !s.netHit && s.lastHitter !== p.idx && !s.ctl;
      const contact=p.swing?.contact;
      if (contact && p.swing.style==='clear' && s.lastHitter===p.idx && s.x===contact.x && s.y===contact.y)
        o.strikeFrame=true;
      // 只读可见来球。球落向身前时先架拍，压缩按键后必须完成的动作量。
      if (incoming && !action && !o.mechanical && p.onGround && s.crossedNet && s.vy < 0 &&
          !p.swing?.contact && !m.ents?.some(e=>e.k==='fake'||e.k==='dirty')) {
        const lead = clamp((s.y - 2.15) / Math.max(1, -s.vy), 0, .32);
        const offset = gx + (s.vx - p.vx) * p.dir * lead;
        o.overheadReady = clamp((s.y-1.8)/.65,0,1) * clamp((4.05-s.y)/.85,0,1)
          * clamp((1.15-Math.abs(offset-.35))/.65,0,1) * clamp(-s.vy/3,0,1);
      }
      if (incoming && p.swing?.style==='clear' && !contact)
        o.aim=YY.clearAim(p,s,m.shuttleScale?.()??1,m.env);
      if (incoming && p.swing && !contact && !o.aim) {
        const sw=p.swing,rate=m.shuttleScale?.()??1,dx=s.x-p.x,dy=s.y-p.y-C.SHOULDER;
        const radius=Math.hypot(dx,dy);
        const radialSpeed=(dx*(s.vx*rate-p.vx)+dy*(s.vy*rate-p.vy))/Math.max(.01,radius);
        const until=Math.abs(radialSpeed)>.4?(C.ARM-radius)/radialSpeed:C.SW_SWEET-sw.t;
        const at=clamp(sw.t+until,C.SW_W0,C.SW_W1);
        const lead=clamp(at-sw.t,0,.12)*rate;
        const x=s.x+s.vx*lead,y=s.y+s.vy*lead-.5*C.G*lead*lead;
        if(p.side*x>C.SHUTTLE_R && Math.hypot(x-p.x,y-p.y-C.SHOULDER)<1.5)o.aim={x,y,at};
      }
      // 自抛的球还在头顶：缓入/缓出蓄势举拍姿态。
      { const want = s.live && s.selfToss === p.idx && s.y > p.y + 0.9 ? 1 : 0;
        const k = this.tossK || (this.tossK = [0, 0]), last = this.tossT || (this.tossT = [this.time, this.time]);
        const dt = clamp(this.time - last[p.idx], 0, 0.1); last[p.idx] = this.time;
        k[p.idx] += clamp(want - k[p.idx], -dt * 5, dt * 6); o.tossReady = k[p.idx]; }
      // 同一帧人物与地板倒影共用骨骼，避免重复求解。
      if (this.poseCache && !extra?.mood) {
        let pose = this.poseCache.get(p);
        if (!pose) { pose = YY.charPose(p, this.time, o); this.poseCache.set(p, pose); }
        o.pose = pose;
      }
      return o;
    }

    drawCharAt(ctx, p, look, o) {
      const k = this.sc;
      const f = (this.mirror ? -1 : 1) * p.dir;
      ctx.save();
      ctx.translate(this.sx(p.x), this.sy(p.y));
      ctx.scale(f * k, -k);
      // Only the side court needs a net-facing head. Story scenes and UI
      // illustrations use drawCharacter directly with the portrait artwork.
      const pose=YY.drawCharacter(ctx,p,look,{...o,courtProfile:true});
      ctx.restore();
      if(o?.mechanical?.spin&&!o.flat){
        const wrist=[p.x+p.dir*pose.W[0],p.y+pose.W[1],0];
        YY.SkillFX.spinRacket(ctx,p,o.mechanical.entity,wrist,(x,y)=>({x:this.sx(x),y:this.sy(y),k}),false,look?.forge,
          {x:this.sx(p.x+p.dir*pose.hd[0]),y:this.sy(p.y+pose.hd[1]),k},this.quality&&!this.reducedEffects);
      }
      if(o?.action?.id==='suxieben'&&!o.flat){
        const hand=v=>({x:this.sx(p.x)+f*k*v[0],y:this.sy(p.y)-k*v[1],k});
        YY.SkillFX.sketchHands(ctx,hand(pose.W2),hand(pose.W),o.action,!p.swing);
      }
    }

    /** 绘制单个选手（不依赖比赛对象，回归测试使用） */
    drawPlayer(ctx, p, look) {
      const sp = this.springs ? this.springs[p.idx] : null;
      this.drawCharAt(ctx, p, look, { time: this.time || 0, mood: 'play', f: (this.mirror ? -1 : 1) * p.dir, spring: sp ? [sp.x, sp.y] : [0, 0] });
    }

    drawReflection(ctx,p,m,alpha) {
      const look=this.lookOf(m,p.idx);
      const paint=g=>{
        if(!YY.SkillFX?.pose(this,g,p,look,m))this.drawCharAt(g,p,look,this.charOpts(p,m));
      };
      // Running feet still follow the player every frame. Only the faint reflected pose is sampled.
      if(!this.nativeMotion||p.swing||!p.onGround||p.market||p.buff?.dive>0||p.buff?.prone>0||
          p!==m.players[p.idx]||this.time-(this.characterCasts?.[p.idx]?.start??-10)<1){
        paint(ctx);return;
      }
      const tiles=this.reflections ||= [];
      const unit=this.sc,x=this.sx(p.x),y=this.sy(p.y);
      let tile=tiles[p.idx];
      if(!tile){
        const cv=YY.platform.createCanvas();cv.width=Math.ceil(unit*5.6);cv.height=Math.ceil(unit*4.4);
        tile=tiles[p.idx]={cv,g:cv.getContext('2d'),at:-1};
      }
      const half=tile.cv.width/2,top=tile.cv.height-unit*.7;
      if(this.time-tile.at>=1/24||tile.look!==look||tile.mirror!==this.mirror||tile.alpha!==alpha){
        const g=tile.g;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,tile.cv.width,tile.cv.height);
        g.translate(half-x,top-y);g.globalAlpha=alpha;paint(g);
        tile.at=this.time;tile.look=look;tile.mirror=this.mirror;tile.alpha=alpha;
      }
      ctx.save();ctx.globalAlpha=1;ctx.drawImage(tile.cv,x-half,y-top);ctx.restore();
    }
    drawShadow(ctx, p) {
      const sh = this.venue.shadow;
      const X = this.sx(p.x), Y = this.sy(0), k = this.sc;
      const a = clamp(1 - p.y / 1.6, 0.25, 1);
      const len = sh.len, sk = sh.skew * k * 0.25;
      const R = k * 0.52 * len;
      const g = ctx.createRadialGradient(X + sk, Y, 0, X + sk, Y, R);
      g.addColorStop(0, `rgba(4,10,22,${sh.alpha * 1.15 * a})`);
      g.addColorStop(0.55, `rgba(4,10,22,${sh.alpha * 0.52 * a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(X + sk, Y);
      ctx.scale(1, 0.22 / len);
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.restore();
      ctx.fill();
    }

    /** 技能生效中的光环：地面共鸣阵环 + 上升轻盈光柱与细芒 */
    drawAura(ctx, p, color, dt) {
      const k = this.sc, X = this.sx(p.x), Y = this.sy(0), t = this.time;
      const pulse = 1 + Math.sin(t * 9) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // 1) 地面径向发光底晕
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, k * 0.82 * pulse);
      g.addColorStop(0, color + 'bb'); g.addColorStop(0.55, color + '44'); g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(X, Y); ctx.scale(1, 0.30); ctx.translate(-X, -Y);
      ctx.fillRect(X - k, Y - k, k * 2, k * 2);
      ctx.restore();
      // 2) 旋转细刻共鸣双环
      ctx.strokeStyle = color + 'cc'; ctx.lineWidth = Math.max(1.4, k * 0.025);
      ctx.beginPath(); ctx.ellipse(X, Y, k * 0.62 * pulse, k * 0.17 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,252,235,0.68)'; ctx.lineWidth = Math.max(1, k * 0.016);
      ctx.setLineDash([Math.max(4, k * 0.11), Math.max(4, k * 0.09)]);
      ctx.lineDashOffset = -t * 28;
      ctx.beginPath(); ctx.ellipse(X, Y, k * 0.45, k * 0.125, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // 3) 柔边上扬能量光柱 + 上升光丝
      const g2 = ctx.createLinearGradient(0, Y, 0, Y - k * 2.35);
      g2.addColorStop(0, color + '5c'); g2.addColorStop(0.55, color + '22'); g2.addColorStop(1, color + '00');
      ctx.fillStyle = g2; ctx.fillRect(X - k * 0.38, Y - k * 2.35, k * 0.76, k * 2.35);
      if (this.quality && !this.reducedEffects) {
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const u = (t * 1.15 + i / 3) % 1;
          const fx = X + Math.sin(i * 2.1 + t * 2.4) * k * 0.34;
          const fy = Y - u * k * 1.9;
          ctx.strokeStyle = i === 1 ? `rgba(255,252,232,${0.62 * Math.sin(Math.PI * u)})` : color + 'aa';
          ctx.globalAlpha = Math.sin(Math.PI * u) * 0.75;
          ctx.lineWidth = Math.max(1, k * 0.02);
          ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy + k * 0.32); ctx.stroke();
        }
      }
      ctx.restore();
      this.auraT = (this.auraT || 0) - dt;
      if (this.auraT <= 0 && this.parts.length < 300) {
        this.auraT = 0.045;
        const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(',');
        this.add({ type: 'spark', x: p.x + (Math.random() - 0.5) * 0.65, y: p.y + Math.random() * 1.7, vx: 0, vy: 1.45, life: 0.52, t: 0, color: rgb, size: 0.038, g: -1.1, drag: 1 });
      }
    }

    drawSwoosh(ctx, p, look) {
      const sw = p.swing;
      if (!sw || sw.t < 0.02 || sw.t > 0.24) return;
      const k = this.sc, f = (this.mirror ? -1 : 1) * p.dir;
      const pts = [];
      for (let i = 0; i < (this.quality ? 5 : 3); i++) {
        const tt = sw.t - i * .012;
        if (tt < 0) break;
        const q = Object.assign({}, p, { swing: Object.assign({}, sw, { t: tt }) });
        pts.push(YY.racketHead(YY.charPose(q, this.time, { mood: 'play', identity:YY.CharacterArt?.motionFor(p,look) })));
      }
      if (pts.length < 3) return;
      ctx.save();
      ctx.translate(this.sx(p.x), this.sy(p.y));
      ctx.scale(f * k, -k);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const fiery = (p.cnt?.circus?.flameBlade || 0) > 0 || (p.cnt?.circus?.dash || 0) > 0;
      const smash = sw.style === 'smash' || (!sw.style && sw.dur > 0.4);
      // 拍风按技术动作区分：重杀橙色宽弧，平抽青色短平，吊/搓/放网细而淡；拍刃燃焰时呈炽烈火弧
      const st = sw.style, soft = st === 'net' || st === 'tumble' || st === 'block' || st === 'drop';
      const col = fiery ? '255,118,36' : sw.q!=null&&sw.q<.4 ? '255,170,133' : sw.q>=.85 ? '190,255,218' : smash || st === 'kill' || st === 'halfsmash' ? '255,170,70' : st === 'drive' || st === 'push' ? '140,230,255' : st === 'tumble' ? '210,180,255' : look.swoosh || (look.hair === 'spiky' ? '255,130,130' : '120,220,255');
      const width = fiery ? 0.28 : smash ? 0.25 : st === 'drive' ? 0.20 : st === 'kill' || st === 'halfsmash' || st === 'clear' || st === 'lift' ? 0.18 : soft ? 0.07 : 0.13;
      for (let i = 1; i < pts.length; i++) {
        const u = 1 - i / pts.length;
        const alpha=(fiery ? .86 : soft ? .35 : smash || st === 'kill' ? .70 : st === 'drive' ? .66 : .55)*u;
        ctx.strokeStyle = `rgba(${col},${alpha})`;
        ctx.lineWidth = width * u;
        ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
        if (fiery || smash || st === 'kill' || st === 'drive') {
          ctx.strokeStyle = fiery ? `rgba(255,248,188,${.85 * u})` : st === 'drive' ? `rgba(235,252,255,${.62 * u})` : `rgba(255,250,232,${.58 * u})`;
          ctx.lineWidth = width * (fiery ? .44 : st === 'drive' ? .32 : .34) * u;
          ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawServeShuttle(ctx,m) {
      const p=m.players[m.server], time=p.swing?.serve?p.swing.t:0;
      const cork=YY.serveCork2D(time), wrist=this.charOpts(p,m).pose?.W2;
      // A predicted player's drawing can lead the server snapshot. While
      // pinched, attach the cork to the wrist actually drawn this frame.
      const pinched=time<=.025 && wrist;
      const x=p.x+p.dir*(pinched?wrist[0]+.032:cork.x);
      const y=pinched?p.y+wrist[1]-.074:cork.y;
      this.drawShuttle(ctx,{...m.shuttle,x,y,serveDir:p.dir},m.time,m);
      if(pinched){
        const look=this.lookOf(m,p.idx), dir=(this.mirror?-1:1)*p.dir;
        ctx.save();ctx.translate(this.sx(x),this.sy(y));ctx.scale(dir*this.sc,-this.sc);
        ctx.strokeStyle=look.skin;ctx.lineWidth=.022;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(-.032,.078);ctx.quadraticCurveTo(-.012,.091,.004,.074);ctx.stroke();
        ctx.restore();
      }
    }

    drawShuttle(ctx, s, matchTime, m) {
      if(s.hide||s.veil>0)return;
      const k = this.sc;
      const X = this.sx(s.x), Y = this.sy(s.y);
      if(s.ctl?.k==='warp'){const u=clamp(1-(YY.starGate.transitTime-s.ctl.t)/YY.starGate.absorbTime,0,1);if(u>0){ctx.save();ctx.beginPath();ctx.arc(X,Y,Math.max(.1,k*.108*u),0,Math.PI*2);ctx.fillStyle='#fff3d5';ctx.fill();ctx.restore();}return;}
      if(s.ctl?.k==='botanyCup'){YY.SkillFX.pitcherCork(ctx,X,Y,k,s.ctl.t);return;}
      const spd = s.speed || 0;
      if (s.y > 0.02) {
        const a = clamp(0.4 - s.y * 0.04, 0.08, 0.4);
        ctx.fillStyle = `rgba(0,0,0,${a})`;
        ctx.beginPath(); ctx.ellipse(X, this.sy(0), 0.09 * k, 0.025 * k, 0, 0, Math.PI * 2); ctx.fill();
      }
      let ang;
      if (s.held) ang = Math.PI / 2 - .18*(s.serveDir||0)*(this.mirror?-1:1);
      else if (!s.live) ang = 0.25;
      else ang = Math.atan2(-s.vy, this.mirror ? -s.vx : s.vx);
      if(s.live&&s.geoPace>1&&!s.ctl){
        const hitter=m&&Number.isInteger(s.lastHitter)?this.lookOf(m,s.lastHitter):null;
        if(hitter?.prism&&YY.PrismArt)YY.PrismArt.wake(ctx,X,Y,k,ang,s.geoPace,s.rainbow);
        else YY.SkillFX.geometryWake(ctx,X,Y,k,ang,s.geoPace,s.rainbow);
      }
      if(s.live&&s.monkey&&!s.ctl)YY.SkillFX.miniWake(ctx,X,Y,k,ang,this.time,s.monkey);
      if (s.rocket || s.gold) YY.MarketArt.shuttleWake(ctx,s,X,Y,ang,k,this.time);
      if (s.live && s.shot === 'tumble' && Math.abs(s.x) < 1.2) ang += this.time * 28; // 搓球：翻着跟头过网
      // Ease from hand scale to the gameplay collision radius on serve launch.
      const launch = s.isServe && s.vy>0 ? clamp((s.y-.9)/.38,0,1) : 1;
      const R = k * lerp(.019,C.SHUTTLE_R,s.held?0:launch);
      if(s.live&&s.nf?.paper&&YY.SkillFX?.paperBody){
        const state=YY.paperAero(s.x,s.nf.paper);
        YY.SkillFX.paperBody(ctx,X,Y,ang,clamp(k*.17,5.2,10),state,s.nf);
        return;
      }
      if(s.live&&s.rainbow&&Number.isFinite(matchTime)){
        const idx=YY.prismIndex(s.rainbow.start,matchTime);
        YY.SkillFX.rainbowBall(ctx,X,Y,ang,clamp(k*.15,6.5,12),matchTime,idx);
        YY.SkillFX.rainbowTag?.(ctx,X,Y,idx,matchTime);
        return;
      }
      const sz = R / (s.held ? 3 : 3+.65*launch);
      if (s.live && !s.circusFlame && (spd > 14 || s.fire || (s.shot === 'drive' && spd > 10.5))) {
        const fiery = !!s.fire, driveGlow = !fiery && s.shot === 'drive';
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(X, Y, 0, X, Y, sz * (fiery ? 26 : driveGlow ? 19 : 16));
        gr.addColorStop(0, fiery ? 'rgba(255,248,185,0.88)' : driveGlow ? 'rgba(225,252,255,0.72)' : 'rgba(255,200,120,0.55)');
        if (fiery) gr.addColorStop(.45, 'rgba(255,112,32,0.55)');
        else if (driveGlow) gr.addColorStop(.45, 'rgba(96,216,255,0.42)');
        gr.addColorStop(1, driveGlow ? 'rgba(40,160,255,0)' : 'rgba(255,60,20,0)');
        const r = sz * (fiery ? 26 : driveGlow ? 19 : 16);
        ctx.fillStyle = gr; ctx.fillRect(X - r, Y - r, r * 2, r * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.save();
      ctx.translate(X, Y);
      ctx.rotate(ang);
      const wob = s.live ? Math.sin(this.time * 40) * sz * 0.6 : 0;
      if(s.live&&s.circusFlame)YY.SkillFX?.shuttleEmbers?.(ctx,sz,this.time,false);
      const sk = ctx.createLinearGradient(-14 * sz, 0, -2 * sz, 0);
      sk.addColorStop(0, 'rgba(232,238,250,0.95)'); sk.addColorStop(1, '#ffffff');
      ctx.fillStyle = sk;
      ctx.strokeStyle = 'rgba(140,150,175,0.9)';
      ctx.lineWidth = clamp(R*.36,.45,.95);
      ctx.beginPath();
      ctx.moveTo(-2 * sz, -2.3 * sz);
      ctx.lineTo(-14 * sz, -6.4 * sz - wob);
      ctx.quadraticCurveTo(-15.5 * sz, 0, -14 * sz, 6.4 * sz + wob);
      ctx.lineTo(-2 * sz, 2.3 * sz);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,160,185,0.65)';
      ctx.beginPath();
      for (const yy of [-3.6, -1.2, 1.2, 3.6]) { ctx.moveTo(-2.5 * sz, yy * 0.45 * sz); ctx.lineTo(-14 * sz, yy * sz * 1.6); }
      ctx.moveTo(-8.5 * sz, -4.3 * sz); ctx.lineTo(-8.5 * sz, 4.3 * sz);
      ctx.stroke();
      ctx.fillStyle = '#f7e9cf';
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(R * 0.3, -R * 0.3, R * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e04848';
      ctx.fillRect(-2.4 * sz, -2.6 * sz, 1.3 * sz, 5.2 * sz);
      if(s.live&&s.circusFlame)YY.SkillFX?.shuttleEmbers?.(ctx,sz,this.time,true);
      ctx.restore();
    }

    drawTrail(ctx, tr = this.trail, kind = this.trailKind, fire = this.trailFire) {
      if (tr.length < 3) return;
      const pts = tr.map((p) => [this.sx(p.x), this.sy(p.y), p.v]);
      const smashTrail = kind === 'smash' || kind === 'kill';
      const driveTrail = kind === 'drive';
      const fast = fire || smashTrail || (driveTrail && pts[pts.length - 1][2] > 9) || kind === 'geoBoost' || kind === 'vineBoost' || pts[pts.length - 1][2] > 15;
      const n = pts.length;
      const wMax = Math.min(fire ? 11 : 6.5, (kind === 'rocket' ? .085 : fire ? .22 : smashTrail ? .105 : driveTrail ? .096 : fast ? .09 : .064) * this.sc);
      const left = [], right = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0];
        const L = Math.hypot(nx, ny) || 1;
        nx /= L; ny /= L;
        const w = wMax * (i / (n - 1)) ** 1.4;
        left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
        right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha *= fast ? .68 : .78;
      const head = pts[n - 1], tail = pts[0];
      const gr = ctx.createLinearGradient(tail[0], tail[1], head[0], head[1]);
      if (fire) { gr.addColorStop(0, 'rgba(255,30,0,0)'); gr.addColorStop(0.5, 'rgba(255,90,20,0.75)'); gr.addColorStop(1, 'rgba(255,230,120,1)'); }
      else if (kind === 'geoBoost') { gr.addColorStop(0, '#ffd06700'); gr.addColorStop(.58, '#ffc47588'); gr.addColorStop(1, '#fff4c5'); }
      else if (kind === 'vineBoost') { gr.addColorStop(0, '#82be5300'); gr.addColorStop(.58, '#9ed87588'); gr.addColorStop(1, '#e4ffd1'); }
      else if (kind === 'meteor') { gr.addColorStop(0, 'rgba(255,200,60,0)'); gr.addColorStop(0.5, 'rgba(255,226,122,0.7)'); gr.addColorStop(1, 'rgba(255,255,230,1)'); }
      else if (kind === 'rocket') { gr.addColorStop(0,'#ff843300'); gr.addColorStop(.58,'#ff954658'); gr.addColorStop(1,'#ffdcaaad'); }
      else if (kind === 'tumble') { gr.addColorStop(0, 'rgba(160,110,255,0)'); gr.addColorStop(1, 'rgba(210,180,255,0.75)'); }
      else if (kind === 'drive') { gr.addColorStop(0, 'rgba(40,185,255,0)'); gr.addColorStop(0.55, 'rgba(115,228,255,0.72)'); gr.addColorStop(1, 'rgba(235,252,255,0.96)'); }
      else if (kind === 'push' || kind === 'flatclear') { gr.addColorStop(0, 'rgba(80,200,255,0)'); gr.addColorStop(1, 'rgba(170,235,255,0.78)'); }
      else if (fast) { gr.addColorStop(0, 'rgba(255,60,40,0)'); gr.addColorStop(0.6, 'rgba(255,140,60,0.55)'); gr.addColorStop(1, 'rgba(255,240,200,0.95)'); }
      else { gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(220,240,255,0.55)'); }
      ctx.fillStyle = gr;
      ctx.beginPath();
      left.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();
      if (fast && this.quality && !this.reducedEffects) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= fire ? 0.78 : 0.45;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(3, wMax * (fire ? 1.85 : 1.35));
        ctx.strokeStyle = gr;
        ctx.beginPath(); pts.slice(fire ? -16 : -10).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        ctx.restore();
      }
      if (fast) {
        ctx.strokeStyle = fire ? 'rgba(255,252,212,0.96)' : smashTrail ? 'rgba(255,253,236,0.92)' : driveTrail ? 'rgba(236,252,255,0.88)' : 'rgba(255,255,255,0.68)'; ctx.lineWidth = fire ? 3.2 : smashTrail ? 2.4 : driveTrail ? 2.0 : 1.6;
        ctx.beginPath(); pts.slice(fire ? -14 : smashTrail ? -11 : driveTrail ? -10 : -8).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      }
      ctx.restore();
    }

    drawColumns(ctx, dt, project) {
      for (let i = this.columns.length - 1; i >= 0; i--) {
        const c = this.columns[i];
        c.t += dt;
        if (c.t > c.life) { this.columns.splice(i, 1); continue; }
        const a = Math.sin(Math.min(1, c.t / c.life) * Math.PI) * 0.6;
        const p = project?.(c.x, 0, c.z ?? 0), k = p?.k ?? this.sc;
        const X = p?.x ?? this.sx(c.x), Y = p?.y ?? this.sy(0), w = k * .22, h = k * (p ? 1.35 : 2.4);
        const col = c.inB ? '90,255,160' : '255,90,90';
        const g = ctx.createLinearGradient(0, Y, 0, Y - h);
        g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g; ctx.fillRect(X - w, Y - h, w * 2, h);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    drawLandMark(ctx, lm, now) {
      const age = now - lm.t;
      if (age > 2.6) return;
      const a = this.P(lm.x, 0, 0);
      const col = lm.inB ? '#5cff9d' : '#ff5d5d';
      ctx.globalAlpha = clamp(1.8 - age * 0.7, 0, 1);
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      const r = 0.24 * this.sc;
      ctx.beginPath(); ctx.ellipse(a[0], a[1], r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(a[0], a[1], r * 0.45, r * 0.13, 0, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      const fs = Math.round(Math.max(13, 0.26 * this.sc) * Math.min(this.hudK, 1.15));
      ctx.font = canvasFont(fs, 900);
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const label = lm.inB ? '界内' : '出界';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      rr(ctx, a[0] - tw / 2 - 8, a[1] + 0.13 * this.sc, tw + 16, fs + 8, (fs + 8) / 2); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(label, a[0], a[1] + 0.13 * this.sc + 4);
      ctx.globalAlpha = 1;
    }

    drawHint(ctx, m, idx, h, full) {
      if(this.clubVision?.hidden||YY.clubHintHidden?.(m,idx))return;
      const k = this.sc;
      if (h.landX != null && Math.sign(h.landX) === m.players[idx].side) {
        const a = this.P(h.landX, 0, 0);
        const pulse = 1 + Math.sin(this.time * 10) * 0.12;
        const out = Math.abs(h.landX) > (m.halfOf ? m.halfOf(idx) : C.HALF) + C.LINE_TOL;
        const col = out ? '255,110,110' : '255,214,63';
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, a[1], 0, a[1] - k * 0.9);
        g.addColorStop(0, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.fillRect(a[0] - k * 0.12, a[1] - k * 0.9, k * 0.24, k * 0.9);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(a[0], a[1], 0.22 * k * pulse, 0.065 * k * pulse, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(${col},0.35)`;
        ctx.beginPath(); ctx.ellipse(a[0], a[1], 0.1 * k, 0.03 * k, 0, 0, Math.PI * 2); ctx.fill();
        if (out) {
          ctx.fillStyle = '#ff8b8b';
          ctx.font = canvasFont(Math.round(Math.max(11, 0.2 * k) * this.hudK), 900);
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.fillText('会出界', a[0], a[1] + 0.1 * k);
        }
      }
      if (!full) return;
      if (h.standX != null) {
        const a = this.P(h.standX, 0, 0);
        ctx.fillStyle = 'rgba(80,230,255,0.22)';
        ctx.beginPath(); ctx.ellipse(a[0], a[1], 0.32 * k, 0.08 * k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(120,240,255,0.85)';
        for (const dx of [-0.11, 0.11]) { ctx.beginPath(); ctx.ellipse(a[0] + dx * k, a[1], 0.05 * k, 0.025 * k, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = 'rgba(80,230,255,0.6)'; ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], a[1] - 1.8 * k); ctx.stroke();
        ctx.setLineDash([]);
      }
      const p = m.players[idx];
      const t = m.time;
      let cue = null, col = '#fff';
      if (h.jumpAt != null && t > h.jumpAt - 0.12 && t < h.jumpAt + 0.06 && p.onGround) { cue = '起跳！'; col = '#ffd23f'; }
      else if (t > h.swingAt - 0.1 && t < h.swingAt + 0.05) { cue = '挥拍！'; col = '#5cff9d'; }
      else if (t < h.swingAt - 0.1 && h.swingAt - t < 0.6) {
        const u = clamp((h.swingAt - t) / 0.6, 0, 1);
        const X = this.sx(p.x), Y = this.sy(p.y + C.SHOULDER);
        ctx.strokeStyle = `rgba(92,255,157,${0.9 - u * 0.5})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(X, Y, (0.3 + u * 1.0) * k, 0, Math.PI * 2); ctx.stroke();
      }
      if (cue) this.drawCue(ctx, cue, this.sx(p.x), this.sy(p.y + 2.35), col);
    }
    drawCue(ctx, text, X, Y, col) {
      const fs = Math.max(18, Math.round(0.42 * this.sc));
      ctx.font = canvasFont(fs, 900, undefined, 'italic');
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineJoin = 'round';
      ctx.strokeText(text, X, Y);
      ctx.fillStyle = col; ctx.fillText(text, X, Y);
    }

    drawZone(ctx, zone, side) {
      const a = this.P(side * zone[0], 0, -2.59), b = this.P(side * zone[1], 0, -2.59), c = this.P(side * zone[1], 0, 2.59), d = this.P(side * zone[0], 0, 2.59);
      ctx.fillStyle = `rgba(255,210,63,${0.16 + Math.sin(this.time * 4) * 0.06})`;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,63,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
    }

    drawMachine(ctx, p) {
      const k = this.sc;
      const X = this.sx(p.x), Y = this.sy(0);
      const f = this.mirror ? 1 : -1;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(X, Y, 0.55 * k, 0.09 * k, 0, 0, Math.PI * 2); ctx.fill();
      const body = ctx.createLinearGradient(X - 0.4 * k, 0, X + 0.4 * k, 0);
      body.addColorStop(0, '#3a4262'); body.addColorStop(0.5, '#69739a'); body.addColorStop(1, '#2c3350');
      ctx.fillStyle = body; rr(ctx, X - 0.38 * k, Y - 0.95 * k, 0.76 * k, 0.8 * k, 0.12 * k); ctx.fill();
      ctx.fillStyle = '#1b2036'; rr(ctx, X - 0.26 * k, Y - 0.78 * k, 0.52 * k, 0.22 * k, 0.05 * k); ctx.fill();
      ctx.fillStyle = '#5cff9d'; ctx.font = canvasFont(Math.round(0.13 * k), 'bold', NUMF); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('发球机', X, Y - 0.67 * k);
      const tube = ctx.createLinearGradient(0, Y - 1.8 * k, 0, Y - 0.95 * k);
      tube.addColorStop(0, 'rgba(220,235,255,0.5)'); tube.addColorStop(1, 'rgba(160,180,220,0.35)');
      ctx.fillStyle = tube; rr(ctx, X - 0.14 * k, Y - 1.85 * k, 0.28 * k, 0.9 * k, 0.1 * k); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(X, Y - (1.05 + i * 0.15) * k, 0.06 * k, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.rect(Math.min(X + f * 0.05 * k, X + f * 0.5 * k), Y - 1.25 * k, 0.45 * k, 0.16 * k); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 0.05 * k;
      ctx.beginPath(); ctx.moveTo(X - 0.3 * k, Y - 0.15 * k); ctx.lineTo(X - 0.3 * k, Y); ctx.moveTo(X + 0.3 * k, Y - 0.15 * k); ctx.lineTo(X + 0.3 * k, Y); ctx.stroke();
    }

    drawServePower(ctx, x, y, w, h, power, locked) {
      const left = x - w / 2, marker = left + w * power;
      const track = ctx.createLinearGradient(left, 0, left + w, 0);
      track.addColorStop(0, '#68d2bb'); track.addColorStop(1, '#ffd27b');
      ctx.save();
      ctx.fillStyle = this.hudTheme()?.panelBot || '#102033';
      rr(ctx, left - 5, y - h / 2 - 4, w + 10, h + 8, (h + 8) / 2); ctx.fill();
      ctx.strokeStyle = '#cde5ed66'; ctx.lineWidth = 1; ctx.stroke();
      rr(ctx, left, y - h / 2, w, h, h / 2); ctx.clip();
      ctx.fillStyle = '#0a1a26'; ctx.fillRect(left, y - h / 2, w, h);
      ctx.globalAlpha *= .33;
      ctx.fillStyle = track; ctx.fillRect(left, y - h / 2, w, h);
      ctx.restore();
      ctx.save();
      rr(ctx, left, y - h / 2, w, h, h / 2); ctx.clip();
      ctx.fillStyle = track; ctx.fillRect(left, y - h / 2, w * power, h);
      ctx.fillStyle = '#0a1a2680';
      for (const tick of [.25, .50, .75]) ctx.fillRect(left + w * tick, y - h / 2, 1, h);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = locked ? '#ffce73' : '#fff7e7';
      ctx.strokeStyle = '#162531'; ctx.lineWidth = 1;
      rr(ctx, marker - 2, y - h / 2 - 3, 4, h + 6, 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    drawServeStatus(ctx, m, label, showLabels) {
      const p = m.players[m.server];
      const power = YY.isMeterServer(m, m.server);
      const meter = !YY.isPowerServer(m, m.server);
      if (!meter && !power && !p.market) return;
      const k = this.sc;
      const cam = this.cam, offset = cam.px * (1 - cam.z) + (this.shx || 0);
      const left = (8 - offset) / cam.z, right = (this.W - 8 - offset) / cam.z;
      const w = power ? clamp(1.55 * k, 58, 105) : 1.8 * k;
      const h = power ? Math.max(7, .12 * k) : Math.max(10, .17 * k);
      const X = power ? clamp(this.sx(p.x), left + w / 2 + 4, right - w / 2 - 4) : this.sx(p.x);
      const Y = this.sy(power ? showLabels ? 3.02 : 2.55 : 2.6);
      if (power) {
        label = '力度';
        this.drawServePower(ctx, X, Y, w, h, m.serving?.power ?? m.serveMeter(), !!m.serving);
      }
      if (meter) {
        ctx.fillStyle = this.hudTheme()?.panelBot||'rgba(6,8,24,0.7)';
        rr(ctx, X - w / 2 - 5, Y - h / 2 - 5, w + 10, h + 10, (h + 10) / 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
        const g = ctx.createLinearGradient(X - w / 2, 0, X + w / 2, 0);
        g.addColorStop(0, '#ff4d5e'); g.addColorStop(0.28, '#ffc94d'); g.addColorStop(0.5, '#4dffa0'); g.addColorStop(0.72, '#ffc94d'); g.addColorStop(1, '#ff4d5e');
        ctx.fillStyle = g; rr(ctx, X - w / 2, Y - h / 2, w, h, h / 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; rr(ctx, X - w / 2 + 2, Y - h / 2 + 1, w - 4, h * 0.38, h * 0.19); ctx.fill();
        const mx = X - w / 2 + m.serveMeter() * w;
        ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createRadialGradient(mx, Y, 0, mx, Y, h * 1.4);
        gl.addColorStop(0, 'rgba(255,255,255,0.8)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gl; ctx.fillRect(mx - h * 1.4, Y - h * 1.4, h * 2.8, h * 2.8);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#fff'; rr(ctx, mx - 2.5, Y - h / 2 - 6, 5, h + 12, 2.5); ctx.fill();
      }
      if (p.market) {
        const fs = Math.round(Math.max(11, .18 * k) * this.hudK);
        YY.MarketArt.serveCaption(ctx, p, meter ? label || '发球' : power ? label : '',
          X, meter || power ? Y - h / 2 - fs / 2 - 13 : Y, fs, left, right);
      } else if (label) {
        const fs = Math.round(Math.max(11, 0.18 * k) * this.hudK);
        ctx.font = canvasFont(fs, 'bold');
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = this.hudTheme()?.panelBot||'rgba(6,8,24,0.75)'; rr(ctx, X - tw / 2 - 10, Y - h / 2 - fs - 18, tw + 20, fs + 10, (fs + 10) / 2); ctx.fill();
        ctx.fillStyle = this.hudTheme()?.text||'#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, X, Y - h / 2 - fs / 2 - 13);
      }
    }

    // ---------- 粒子 ----------
    drawParts(ctx, dt, project) {
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const q = this.parts[i];
        q.t += dt;
        if (q.t >= q.life) { this.parts.splice(i, 1); continue; }
        const dr = Math.exp(-(q.drag || 0) * dt);
        q.vx = (q.vx ?? 0) * dr; q.vy = (q.vy ?? 0) * dr - (q.g ?? 0) * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.vz) { q.vz *= dr; q.z += q.vz * dt; }
        if (q.rot != null) q.rot += (q.vr ?? 0) * dt;
        if (q.delay && q.t < q.delay) continue;
        const u = q.delay ? (q.t - q.delay) / Math.max(0.01, q.life - q.delay) : q.t / q.life, a = 1 - u;
        const p = project?.(q.x, q.y, q.z ?? 0), X = p?.x ?? this.sx(q.x), Y = p?.y ?? this.sy(q.y), k = p?.k ?? this.sc;
        switch (q.type) {
          case 'skillMaterial':
            this.nativeMotion?.drawFragment(ctx,q,X,Y,k,u);
            break;
          case 'market': this.drawMarketPart(ctx,q,X,Y,u,a,k); break;
          case 'arc': case 'zig': { // 疾风的青色弧线 / 磐盾的银绿折线
            const dx = Math.cos(q.ang), dy = Math.sin(q.ang), tip = project?.(q.x + dx, q.y + dy, q.z ?? 0);
            const ang = tip ? Math.atan2(tip.y - Y, tip.x - X) : Math.atan2(-dy, this.sx(q.x + dx) - X), r = q.size * k * (0.8 + u * 0.5);
            ctx.save(); ctx.translate(X, Y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.strokeStyle = `rgba(${q.color},${a * 0.9})`;
            if (q.type === 'arc') {
              for (const o of q.twin ? [0, 0.18] : [0]) { ctx.lineWidth = Math.max(1, 0.045 * k * a); ctx.beginPath(); ctx.arc(-r * (0.55 + o), 0, r, -0.85, 0.85); ctx.stroke(); }
            } else {
              ctx.lineWidth = Math.max(1, 0.035 * k * a); ctx.beginPath(); ctx.moveTo(-r * 0.2, 0);
              for (let j = 1; j <= 4; j++) ctx.lineTo(r * (j / 4) * 0.9, (j % 2 ? -1 : 1) * r * 0.16); ctx.stroke();
            }
            ctx.restore(); ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'cross': { // 棱镜：细十字光点
            const r = q.size * k * (0.6 + u * 0.5);
            ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(${q.color},${a})`; ctx.lineWidth = Math.max(1, 0.02 * k * a);
            ctx.beginPath(); ctx.moveTo(X - r, Y); ctx.lineTo(X + r, Y); ctx.moveTo(X, Y - r); ctx.lineTo(X, Y + r); ctx.stroke();
            ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`; ctx.beginPath(); ctx.moveTo(X - r * 0.3, Y - r * 0.3); ctx.lineTo(X + r * 0.3, Y + r * 0.3); ctx.moveTo(X + r * 0.3, Y - r * 0.3); ctx.lineTo(X - r * 0.3, Y + r * 0.3); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'gstar': { // 星轨的小星
            const r = q.size * k * (u < 0.2 ? 0.6 + u * 2 : 1), al = Math.min(1, a * 2.2) * (q.on ? 1 : 0.45);
            ctx.save(); ctx.translate(X, Y); ctx.rotate(this.time * 0.6);
            ctx.fillStyle = `rgba(${q.color},${al})`; ctx.beginPath();
            for (let j = 0; j < 10; j++) { const an = -Math.PI / 2 + j * Math.PI / 5, rr2 = j % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(an) * rr2, Math.sin(an) * rr2); }
            ctx.closePath(); ctx.fill(); ctx.restore();
            break;
          }
          case 'wave': { // 潮汐 / 巡航：很淡的水纹或呼吸涟漪
            const r = q.size * k * (1 + u * 2.4), al = (q.soft ? 0.32 : 0.6) * a;
            ctx.strokeStyle = `rgba(${q.color},${al})`; ctx.lineWidth = Math.max(1, 2 * a);
            ctx.beginPath(); ctx.ellipse(X, Y, r, q.floor ? r * 0.26 : r, 0, 0, Math.PI * 2); ctx.stroke();
            if (!q.soft) { ctx.strokeStyle = `rgba(${q.color},${al * 0.5})`; ctx.beginPath(); ctx.ellipse(X, Y, r * 0.65, (q.floor ? r * 0.26 : r) * 0.65, 0, 0, Math.PI * 2); ctx.stroke(); }
            break;
          }
          case 'petal': { // 蝶步 / 绣羽：粉色花瓣
            if (q.y < 0.02) { q.y = 0.02; q.vy = 0; q.vx *= 0.9; }
            ctx.save(); ctx.translate(X, Y); ctx.rotate(q.rot); ctx.globalAlpha = Math.min(1, a * 2);
            ctx.fillStyle = q.color; ctx.beginPath(); ctx.ellipse(0, 0, q.size * k, q.size * k * 0.55, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore(); ctx.globalAlpha = 1;
            break;
          }
          case 'puff': { // 云垫：淡紫色云团
            const r = q.size * k * (1 + u * 1.6);
            ctx.fillStyle = `rgba(${q.color},${0.45 * a})`; ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill();
            break;
          }
          case 'streak': { // 羽翼：鞋跟一道很短的浅青光痕
            const ahead = project?.(q.x + q.w, q.y, q.z ?? 0);
            const len = q.size * k * (0.6 + u * 0.4), d = Math.sign((ahead?.x ?? this.sx(q.x + q.w)) - X) || 1, al = (q.soft ? 0.35 : 0.75) * a;
            const g = ctx.createLinearGradient(X, Y, X - d * len, Y); g.addColorStop(0, `rgba(${q.color},${al})`); g.addColorStop(1, `rgba(${q.color},0)`);
            ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, 0.035 * k); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - d * len, Y); ctx.stroke();
            break;
          }
          case 'hexf': { // 磐石：地板上的六边形稳定标记
            const r = q.size * k * (1 + u * 0.4);
            ctx.strokeStyle = `rgba(${q.color},${0.8 * a})`; ctx.lineWidth = Math.max(1, 2.2 * a); ctx.beginPath();
            for (let j = 0; j <= 6; j++) { const an = j * Math.PI / 3; ctx.lineTo(X + Math.cos(an) * r, Y + Math.sin(an) * r * 0.28); }
            ctx.stroke();
            break;
          }
          case 'crescent': { // 逐月：身后地板上的银色月牙
            const ahead = project?.(q.x + q.w, q.y, q.z ?? 0);
            const r = q.size * k * (1 + u * 0.3), d = Math.sign((ahead?.x ?? this.sx(q.x + q.w)) - X) || 1, al = (q.soft ? 0.3 : 0.7) * a;
            ctx.save(); ctx.translate(X - d * r * 0.3, Y); ctx.scale(d, 0.3);
            ctx.fillStyle = `rgba(${q.color},${al})`; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(r * 0.35, 0, r * 0.82, Math.PI * 1.5, Math.PI * 0.5, true); ctx.fill();
            ctx.restore();
            break;
          }
          case 'spark': {
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(${q.color},${a})`;
            ctx.lineWidth = Math.max(1, q.size * k * a);
            const vx = this.mirror ? -q.vx : q.vx;
            const tip = project?.(q.x - q.vx * .035, q.y - q.vy * .035, (q.z ?? 0) - (q.vz ?? 0) * .035);
            ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(tip?.x ?? X - vx * .035 * k, tip?.y ?? Y + q.vy * .035 * k); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'dust': {
            const r = q.size * k * (1 + u * 1.5);
            ctx.fillStyle = `rgba(225,215,200,${0.35 * a})`;
            ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill();
            break;
          }
          case 'feather': {
            q.vx += Math.sin(this.time * 5 + i) * dt * 2;
            if (q.y < 0.02) { q.y = 0.02; q.vy = 0; q.vx *= 0.9; }
            ctx.save(); ctx.translate(X, Y); ctx.rotate(q.rot);
            ctx.globalAlpha = Math.min(1, a * 2);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.ellipse(0, 0, q.size * k, q.size * k * 0.32, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(150,160,190,0.8)'; ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.moveTo(-q.size * k, 0); ctx.lineTo(q.size * k * 1.2, 0); ctx.stroke();
            ctx.restore(); ctx.globalAlpha = 1;
            break;
          }
          case 'confetti': {
            if (q.y < 0.02) { q.y = 0.02; q.vy = 0; q.vx = 0; q.vr = 0; }
            ctx.save(); ctx.translate(X, Y); ctx.rotate(q.rot);
            ctx.globalAlpha = Math.min(1, a * 3);
            ctx.fillStyle = q.color;
            const s = q.size * k, c = Math.abs(Math.cos(q.rot * 1.7));
            ctx.fillRect(-s, -s * 0.35 * c, s * 2, s * 0.7 * c + 1);
            ctx.restore(); ctx.globalAlpha = 1;
            break;
          }
          case 'cone': {
            // 沿出球方向的音爆压缩环 + 锐利中心穿透芒（凸显重杀/抽球爆发方向感）
            const mx = this.mirror ? -1 : 1;
            const ang = Math.atan2(-Math.sin(q.ang || 0), mx * Math.cos(q.ang || 0));
            const r = q.size * k;
            ctx.save(); ctx.translate(X, Y); ctx.rotate(ang);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(${q.color},${a * .92})`;
            ctx.lineWidth = Math.max(1.4, 3.2 * a);
            ctx.beginPath(); ctx.ellipse(r * (.22 + u * .55), 0, r * (.24 + u * .45), r * (.68 + u * 1.9), 0, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = `rgba(255,252,235,${a * .95})`;
            ctx.lineWidth = Math.max(1.2, 2.2 * a);
            ctx.beginPath(); ctx.moveTo(-r * .15, 0); ctx.lineTo(r * (1.2 + u * 2.1), 0); ctx.stroke();
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'ring': {
            const r = q.size * k * (1 + u * 5);
            ctx.strokeStyle = `rgba(${q.color},${a})`; ctx.lineWidth = Math.max(1, 4 * a);
            ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.stroke();
            break;
          }
          case 'fring': {
            const r = q.size * k * (1 + u * 4);
            ctx.strokeStyle = `rgba(${q.color},${a})`; ctx.lineWidth = Math.max(1, 3 * a);
            ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
            break;
          }
          case 'star': {
            // 四角星形的击球闪光
            ctx.globalCompositeOperation = 'lighter';
            const r = q.size * k * (0.7 + u * 0.9), w = r * 0.16 * a;
            ctx.save(); ctx.translate(X, Y); ctx.rotate(q.rot);
            ctx.fillStyle = `rgba(${q.color},${a})`;
            ctx.beginPath();
            for (let j = 0; j < 4; j++) { const an = j * Math.PI / 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); ctx.lineTo(Math.cos(an + Math.PI / 4) * w, Math.sin(an + Math.PI / 4) * w); }
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
          case 'glow': {
            ctx.globalCompositeOperation = 'lighter';
            const r = q.size * k * (0.6 + u * 0.8);
            const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
            g.addColorStop(0, `rgba(${q.color},${a * 0.9})`); g.addColorStop(1, `rgba(${q.color},0)`);
            ctx.fillStyle = g; ctx.fillRect(X - r, Y - r, r * 2, r * 2);
            ctx.globalCompositeOperation = 'source-over';
            break;
          }
        }
      }
    }

    drawTexts(ctx, dt, project) {
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.t += dt;
        if (t.t >= t.life) { this.texts.splice(i, 1); continue; }
        const u = t.t / t.life;
        const y = t.y + u * .55, point = project?.(t.x, y, t.z ?? 0);
        const X = point?.x ?? this.sx(t.x), Y = point?.y ?? this.sy(y);
        const pop = u < 0.12 ? 0.5 + (u / 0.12) * 0.7 : u < 0.2 ? 1.2 - ((u - 0.12) / 0.08) * 0.2 : 1;
        const sz = Math.max(13, Math.round(0.3 * (point?.k ?? this.sc) * t.size)) * pop;
        ctx.globalAlpha = u > 0.72 ? (1 - u) / 0.28 : 1;
        ctx.font = canvasFont(Math.round(sz), 900, undefined, 'italic');
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, sz * 0.18); ctx.strokeStyle = 'rgba(8,6,20,0.75)';
        ctx.strokeText(t.text, X, Y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, X, Y);
      }
      ctx.globalAlpha = 1;
    }

    /** 触球点随镜头投影，字样轻轻浮开，给球和触屏按键留出空间。 */
    drawHitNotices(ctx, m, o, vision, project = (x, y) => this.screenPoint(x, y)) {
      if (!this.hitNotices.some(Boolean) || m.phase === 'serve' || m.phase === 'over') return;
      const size = clamp(Math.round(this.H * .039), 12, 18), halfH = size * .63;
      const { left = 0, right = 0, top = 0, bottom = 0, nativeMenu } = this.hostViewport || {};
      const board = o.noHud ? null : this.scoreboardLayout();
      const reserved = [];
      if (board) {
        reserved.push(board);
        if (!board.side) reserved.push({ x: board.cx - board.center / 2, y: board.y + board.h, w: board.center, h: m.rally >= 3 ? 48 : 25 });
      }
      if (nativeMenu) reserved.push({ x: nativeMenu.left, y: nativeMenu.top, w: nativeMenu.right - nativeMenu.left, h: nativeMenu.bottom - nativeMenu.top });
      const controls = this.hudAvoid?.() || [];
      ctx.save();
      ctx.font = canvasFont(size, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const [player, notice] of this.hitNotices.entries()) {
        if (!notice) continue;
        const age = this.time - notice.at;
        if (age >= HIT_NOTICE_TIME) { this.hitNotices[player] = null; continue; }
        if (vision.hidden || YY.teacherAlpha?.(m, m.players[player], this.teacherViewer) === 0) continue;
        const { x, y } = project(notice.x, notice.y, notice.z);
        const { label, color } = HIT_NOTICES[notice.tier];
        const halfW = ctx.measureText(label).width / 2 + 11, drift = age / HIT_NOTICE_TIME * 10;
        const gap = size + 8 + drift, side = x < this.W / 2 ? 1 : -1;
        const slots = [[0, -gap], [0, gap], [side * (halfW + 10), -drift], [-side * (halfW + 10), -drift]];
        const positions = slots.map(([dx, dy], slot) => ({
          x: clamp(x + dx, left + halfW + 4, this.W - right - halfW - 4),
          y: clamp(y + dy, top + halfH + 4, this.H - bottom - halfH - 4), slot,
        })).filter(p => Math.abs(p.y - y) > halfH + 6 || Math.abs(p.x - x) > halfW + 6);
        const overlaps = (p, b) => p.x + halfW > b.x && p.x - halfW < b.x + b.w &&
          p.y + halfH > b.y && p.y - halfH < b.y + b.h;
        const nearby = positions.filter(p => !reserved.some(b => overlaps(p, b)));
        const free = nearby.filter(p => !controls.some(b => overlaps(p, b)));
        const coversBall=spot=>this.nativeMotion?.shuttles.some(s=>{
          const dx=Math.max(0,Math.abs(s.x-spot.x)-halfW),dy=Math.max(0,Math.abs(s.y-spot.y)-halfH);
          return Math.hypot(dx,dy)<Math.min(10,s.r*.48);
        });
        // Choose a readable position once. The grade should not cover the
        // striker's face, nor jump between sides as the shuttle flies on.
        const actor=m.players[player],head=project(actor.x,actor.y+1.59,actor.z||0);
        const radius=(head.k||this.sc*this.cam.z)*.26;
        const face={x:head.x-radius,y:head.y-radius,w:2*radius,h:2*radius};
        const spot = free.find(p=>p.slot===notice.slot) ||
          free.find(p=>!coversBall(p)&&!overlaps(p,face)) || free.find(p=>!coversBall(p)) || free[0] || nearby[0];
        if (!spot) continue;
        notice.slot = spot.slot;
        const shuttleNear=coversBall(spot);
        const alpha = Math.min(1, .82 + age * 6, (HIT_NOTICE_TIME - age) / .24);
        ctx.globalAlpha = alpha * (shuttleNear ? .58 : 1);
        if(!shuttleNear){
          ctx.fillStyle='#091b2db5';rr(ctx,spot.x-halfW,spot.y-halfH,2*halfW,2*halfH,halfH*.6);ctx.fill();
        }
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#081526ed';
        ctx.fillStyle = color;
        ctx.strokeText(label, spot.x + 7, spot.y);
        ctx.fillText(label, spot.x + 7, spot.y);
        const icon = spot.x - halfW + 7, r = size * .27;
        const strained = notice.tier === 'strained';
        ctx.beginPath();
        ctx.moveTo(icon, spot.y - r);
        ctx.lineTo(icon + r, spot.y + (strained ? r * .7 : 0));
        if (!strained) ctx.lineTo(icon, spot.y + r);
        ctx.lineTo(icon - r, spot.y + (strained ? r * .7 : 0));
        ctx.closePath();
        ctx.stroke();
        if (notice.tier === 'perfect') ctx.fill();
        else { ctx.lineWidth = 1.2; ctx.strokeStyle = color; ctx.stroke(); }
        reserved.push({ x: spot.x - halfW, y: spot.y - halfH, w: halfW * 2, h: halfH * 2 });
      }
      ctx.restore();
    }

    // ---------- HUD ----------
    hudTheme(){
      if(!this.uiTheme)return null;
      if(this.hudThemeKey!==this.venueId||this.hudThemeBase!==this.uiTheme){this.hudThemeKey=this.venueId;this.hudThemeBase=this.uiTheme;this.hudThemeValue={...this.uiTheme,...YY.VENUE_UI?.[this.venueId]};}
      return this.hudThemeValue;
    }
    scoreboardLayout(spatial = !!this.court3D) {
      let u = spatial ? clamp(Math.round(this.H * .035 * this.hudK), 14, 23) : clamp(Math.round(this.H * .043 * this.hudK), 15, 28);
      const y=Math.max(8,this.hudTop||0);
      if (spatial && !this.court3D?.practiceHud) {
        const w = Math.min(this.W * .20, u * 8.4);
        const extra = (this.court3D?.scoreRows || []).reduce((sum, row) => sum + row.lines.length * .78 + (row.sketch ? 1.55 : 0), 0);
        const h = Math.ceil(u * (5.3 + extra));
        const safe = this.hostViewport || {};
        const controls = this.hudSideAvoid?.() || this.hudHeaderAvoid?.() || [];
        const menu = safe.nativeMenu;
        const avoid = menu ? controls.concat({x:menu.left,y:menu.top,w:menu.right-menu.left,h:menu.bottom-menu.top}) : controls;
        const edges = [Math.max(8, this.hudSafe || safe.left || 0), this.W - Math.max(8, safe.right || 0) - w];
        let best;
        for (const x of edges) {
          const lane = avoid.filter(r => r.x < x + w + 4 && r.x + r.w > x - 4).sort((a,b) => a.y - b.y);
          let top = y;
          for (const r of lane) if (top < r.y + r.h + 5 && top + h > r.y - 5) top = r.y + r.h + 5;
          const box = {x,y:top,w,h,u,cx:x+w/2,side:true};
          if (top + h <= this.H * .66) return box;
          if (!best || top < best.y) best = box;
        }
        best.y = clamp(best.y, y, Math.max(y, this.H - (safe.bottom || 0) - h - 4));
        return best;
      }
      let left=Math.max(14,this.hudSafe||0),right=Math.min(this.W-left,this.hudRight||this.W-left);
      for(const r of this.hudHeaderAvoid?.() || []){
        if(r.y+r.h<=y||r.y>=y+u*2.65+10)continue;
        if(r.x+r.w/2<this.W/2)left=Math.max(left,r.x+r.w+8);
        else right=Math.min(right,r.x-8);
      }
      const w=Math.max(1,Math.min(right-left,this.W*(spatial ? .75 : .84),spatial ? 680 : 880)),x=(left+right-w)/2;
      u=Math.min(u,Math.max(12,w*.066));
      return {x,y,w,h:u*2.65+10,u,cx:x+w/2,center:Math.min(120,w*.21)};
    }
    drawSkillNotice(ctx, player, x, y, size, width, align) {
      const note=this.skillNotices[player],left=note&&note.until-this.time;
      if(!(left>0)||width<=0)return;
      ctx.save();
      ctx.globalAlpha*=Math.min(1,left/.22);
      ctx.font=canvasFont(size, 800);
      ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=note.color;
      ctx.fillText(note.text,x,y,width);
      ctx.restore();
    }
    drawScoreboard(ctx, m, o={}, b) {
      if (!b) {
        if (this.court3D && !this.court3D.practiceHud) this.court3D.scoreRows=this.sideScoreRows(m,o);
        b=this.scoreboardLayout();
      }
      const skin=this.hudTheme(), radius=skin?5:13;
      const {x:bx,y:by,w:bw,h:bh,u,cx,center}=b,order=this.mirror?[1,0]:[0,1];
      if(!this.scoreSeen)this.scoreSeen=m.score.slice();
      for(let i=0;i<2;i++)if(m.score[i]!==this.scoreSeen[i]){this.scoreSeen[i]=m.score[i];this.scorePop[i]=this.time;}
      const point=i=>m.score[i]+1>=m.opt.cap||(m.score[i]+1>=m.opt.target&&m.score[i]+1-m.score[1-i]>=2);
      const isPoint=m.phase!=='over'&&!(m.winner>=0)&&(point(0)||point(1));
      const chip=isPoint?(m.score.every(s=>s===m.opt.cap-1)?'决胜分':'赛点'):m.opt.target+' 分制';
      if (b.side) return this.drawSideScoreboard(ctx,m,o,b,order,chip,isPoint);
      const side=(bw-center)/2,fit=(text,x,y,size,max,color,weight=700,align='left')=>{
        ctx.font=canvasFont(Math.round(size), weight);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
        let value=String(text);if(ctx.measureText(value).width>max){while(value.length>1&&ctx.measureText(value+'…').width>max)value=value.slice(0,-1);value+='…';}
        ctx.fillText(value,x,y);
      };
      ctx.save();
      // 柔和悬浮投影，让计分条与比赛场地层次清晰分离
      ctx.fillStyle='rgba(3,9,18,0.42)';rr(ctx,bx+2,by+4,bw-4,bh+1,radius);ctx.fill();
      ctx.fillStyle=(skin?.bg||'#061425ed');rr(ctx,bx,by,bw,bh,radius);ctx.fill();
      ctx.save();rr(ctx,bx,by,bw,bh,radius);ctx.clip();
      for(let j=0;j<2;j++){
        const i=order[j],left=j===0,look=this.lookOf(m,i),sx=left?bx:cx+center/2;
        const g=ctx.createLinearGradient(sx,by,sx+side,by+bh);
        g.addColorStop(0,skin?.panelTop||YY.shade(look.shirt,left?.37:.12));
        g.addColorStop(1,skin?.panelBot||YY.shade(look.shirt,left?.12:.37));
        ctx.fillStyle=g;ctx.fillRect(sx,by,side,bh);
        // 选手侧斜向微光与边缘角色色脊条
        const tint=ctx.createLinearGradient(left?bx:bx+bw,by,left?bx+side*.58:bx+bw-side*.58,by+bh);
        tint.addColorStop(0,look.shirt+'44');tint.addColorStop(1,look.shirt+'00');
        ctx.fillStyle=tint;ctx.fillRect(sx,by,side,bh);
        ctx.fillStyle=look.shirt;
        ctx.fillRect(left?bx:bx+bw-3.5,by,3.5,bh);
        if(skin){ctx.fillStyle=look.shirt;ctx.fillRect(left?bx+8:bx+bw-42,by,34,2.2);}
      }
      // The mini-game uses a cream score ticket between the two venue-colored player panels.
      const coreX=cx-center/2,coreSkew=5;
      const coreG=ctx.createLinearGradient(0,by,0,by+bh);
      coreG.addColorStop(0,skin?'#fff1d4':'rgba(8,18,32,0.92)');coreG.addColorStop(1,skin?'#e6d2ae':'rgba(4,10,20,0.97)');
      ctx.fillStyle=coreG;
      ctx.beginPath();
      ctx.moveTo(coreX+coreSkew,by);ctx.lineTo(coreX+center+coreSkew,by);
      ctx.lineTo(coreX+center-coreSkew,by+bh);ctx.lineTo(coreX-coreSkew,by+bh);
      ctx.closePath();ctx.fill();
      // 顶部天光细反射线与中央比分舱金丝边
      const topSpec=ctx.createLinearGradient(bx,by,bx+bw,by);
      topSpec.addColorStop(0,'rgba(255,255,255,0.06)');topSpec.addColorStop(.5,'rgba(255,232,175,0.34)');topSpec.addColorStop(1,'rgba(255,255,255,0.06)');
      ctx.fillStyle=topSpec;ctx.fillRect(bx,by,bw,1.2);
      ctx.strokeStyle=(skin?.gold||'#e8c47a')+'55';ctx.lineWidth=1;
      ctx.beginPath();
      ctx.moveTo(coreX+coreSkew,by);ctx.lineTo(coreX-coreSkew,by+bh);
      ctx.moveTo(coreX+center+coreSkew,by);ctx.lineTo(coreX+center-coreSkew,by+bh);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle=(skin?.line||'#8ecbe138');ctx.lineWidth=1;rr(ctx,bx,by,bw,bh,radius);ctx.stroke();
      if(skin){ctx.strokeStyle=skin.hair;rr(ctx,bx+3,by+3,bw-6,bh-6,2.5);ctx.stroke();}
      for(let j=0;j<2;j++){
        const i=order[j],left=j===0,p=YY.teacherHudPlayer?.(m,m.players[i],this.teacherViewer)??m.players[i],look=this.lookOf(m,i),identity=m.identities?.[i],ar=Math.min(u*.87,side*.15),edge=left?bx+12:bx+bw-12;
        const ax=edge+(left?ar:-ar),ay=by+bh*.35,align=left?'left':'right',nx=ax+(left?ar+12:-ar-12),tw=side-ar*2-35;
        // 头像背后柔和光晕
        const pg=ctx.createRadialGradient(ax,ay,ar*.4,ax,ay,ar*1.45);
        pg.addColorStop(0,look.shirt+'44');pg.addColorStop(1,look.shirt+'00');
        ctx.fillStyle=pg;ctx.beginPath();ctx.arc(ax,ay,ar*1.45,0,Math.PI*2);ctx.fill();
        ctx.save();ctx.beginPath();ctx.arc(ax,ay,ar,0,Math.PI*2);ctx.clip();if(p.cupDealer&&YY.drawDealerAvatar)YY.drawDealerAvatar(ctx,ax,ay,ar);else ctx.drawImage(this.portraitOf(look),ax-ar,ay-ar,ar*2,ar*2);ctx.restore();
        ctx.lineWidth=1.6;ctx.strokeStyle=look.shirt;ctx.beginPath();ctx.arc(ax,ay,ar,0,Math.PI*2);ctx.stroke();
        const energySkill=p.kit?.act ? p.kit.act.find(Boolean) : p.skill;
        if(m.skillsOn&&energySkill)this.drawEnergy(ctx,p,ax,ay,ar,energySkill);
        const slot=Math.min(128,side*.37),inset=cx+(left?-1:1)*(center/2+7);
        const used=o.meterFor?.length===1&&o.meterFor[0]===i
          ? YY.SkillFX?.sketchPage(this,ctx,m,o,left?inset-slot:inset,by+3,slot,bh*.55)||0 : 0;
        fit(o.scoreboardNames?.[i]||identity?.nickname||m.names[i],nx,by+bh*.2,u*.58,tw-used,(skin?.text||'#f4faff'),800,align);
        const state=YY.staminaState(p);
        fit((p.cupDealer?'':look.name+' · ')+'体力 '+Math.round(p.stamina??100)+(state.low?' !':''),nx,by+bh*.43,u*.44,tw-used,state.low?'#ff9885':(skin?.sub||'#b9d4e1'),state.low?800:600,align);
        // 只在有真实玩家身份时显示第三行，避免本机/AI 对局把昵称重复两遍。
        const metaY=by+bh*.73,identitySize=Math.max(9,u*.42);
        const note=m.phase==='rally'&&this.skillNotices[i]?.until>this.time;
        const noteSize=Math.max(10,Math.round(u*.5)), noteWidth=Math.min(side*.56,17*noteSize);
        if(identity?.id)fit('ID '+identity.id,edge,metaY,identitySize,side-24-(note?noteWidth+6:0),(skin?.dim||'#83b5c8'),500,align);
        if(note)this.drawSkillNotice(ctx,i,inset,metaY,noteSize,identity?.id?noteWidth:side-22,left?'right':'left');
        const sw=side-25,sh=5.5,sy=by+bh-10.5,sx=left?bx+12:bx+bw-12-sw,r=state.ratio;
        ctx.fillStyle='rgba(4,10,18,0.78)';rr(ctx,sx,sy,sw,sh,2.5);ctx.fill();
        const history=this.staminaDisplay||(this.staminaDisplay=[]),last=history[i]||{value:r,t:this.time},ghost=Math.max(r,last.value-Math.max(0,this.time-last.t)*.36);history[i]={value:ghost,t:this.time};
        ctx.fillStyle='#ffe8c16b';rr(ctx,left?sx:sx+sw-sw*ghost,sy,Math.max(0,sw*ghost),sh,2.5);ctx.fill();
        if(r>.01){
          const fillX=left?sx:sx+sw-sw*r,fillW=sw*r;
          ctx.fillStyle=state.color;rr(ctx,fillX,sy,fillW,sh,2.5);ctx.fill();
          ctx.fillStyle='rgba(255,255,255,0.45)';ctx.fillRect(fillX,sy,fillW,1.2);
          if(state.recovering){
            const sweep=(this.time*1.35)%1,hx=fillX+fillW*sweep,hw=Math.min(22,fillW*.35);
            const g=ctx.createLinearGradient(hx-hw,0,hx+hw,0);
            g.addColorStop(0,'rgba(210,255,235,0)');g.addColorStop(.5,'rgba(210,255,235,0.58)');g.addColorStop(1,'rgba(210,255,235,0)');
            ctx.fillStyle=g;ctx.fillRect(Math.max(fillX,hx-hw),sy,Math.min(fillX+fillW,hx+hw)-Math.max(fillX,hx-hw),sh);
          }
        }
        if(state.low){
          const pulse=.35+.45*Math.sin(this.time*9)**2;
          ctx.strokeStyle=`rgba(255,112,96,${pulse})`;ctx.lineWidth=1.2;rr(ctx,sx-.5,sy-.5,sw+1,sh+1,3);ctx.stroke();
        }
        const lowMark=(C.STAM_LOW||22)/C.STAM_MAX,freshMark=C.STAM_FRESH/C.STAM_MAX;
        ctx.fillStyle='#ffb8a8cc';ctx.fillRect(left?sx+sw*lowMark:sx+sw-sw*lowMark,sy-1,1.1,sh+2);
        ctx.fillStyle='#ecfff8dd';ctx.fillRect(left?sx+sw*freshMark:sx+sw-sw*freshMark,sy-1.4,1.3,sh+2.8);
        const px=cx+(left?-1:1)*center*.265,age=this.time-this.scorePop[i],pop=age<.5?1+Math.sin(age/.5*Math.PI)*.2:1;
        ctx.save();ctx.translate(px,by+bh*.46);ctx.scale(pop,pop);
        ctx.font=canvasFont(Math.round(u*1.28), 900, NUMF);ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle=skin?'#fff6e0':'rgba(0,0,0,0.42)';ctx.fillText(String(m.score[i]),0,1.5);
        ctx.fillStyle=skin?'#27343b':m.server===i&&['serve','rally'].includes(m.phase)?'#fffaf0':'#fff';
        ctx.fillText(String(m.score[i]),0,0);ctx.restore();
        if(m.server===i&&['serve','rally'].includes(m.phase)){
          if(skin){ctx.fillStyle='#42565b';ctx.beginPath();ctx.arc(px,by+bh*.83,u*.32,0,Math.PI*2);ctx.fill();}
          this.shuttleIcon(ctx,px,by+bh*.83,u*.22);
        }
      }
      fit(':',cx,by+bh*.43,u*.85,18,skin?'#89634c':'#e8c47a',800,'center');
      const chipCol=isPoint?'#ffe495':(skin?.sub||'#c4dce8'),chipBg=isPoint?'rgba(54,39,14,0.94)':(skin?.panelBot||'#09182be6'),chipLine=isPoint?'rgba(255,214,112,0.75)':(skin?.line||'rgba(142,203,225,0.28)');
      const fs=Math.max(10,Math.round(u*.42));ctx.font=canvasFont(fs, 700);const cw=ctx.measureText(chip).width+24,cy=by+bh+6;
      ctx.fillStyle=chipBg;
      ctx.beginPath();ctx.moveTo(cx-cw/2+4,cy);ctx.lineTo(cx+cw/2,cy);ctx.lineTo(cx+cw/2-4,cy+19);ctx.lineTo(cx-cw/2,cy+19);ctx.closePath();ctx.fill();
      ctx.strokeStyle=chipLine;ctx.lineWidth=isPoint?1.2:0.9;ctx.stroke();
      fit(chip,cx,cy+9.5,fs,cw-14,chipCol,isPoint?800:700,'center');
      this.drawMatchTitles(ctx,m,bx,by,bw,bh,cw+16,u);
      if(m.skillsOn&&m.phase!=='over')for(const [j,i] of order.entries()){
        const reader=m.players[i],notes=reader.cnt?.notes&&this.teacherViewer===i;
        const garden=reader.cnt?.garden&&m.phase==='rally'&&(this.teacherViewer===i||this.teacherViewer==null);
        if(!notes&&!garden)continue;
        const text=YY.courtResourceLabel(reader,m),fontSize=Math.max(10,u*.45);
        ctx.font=canvasFont(fontSize, 700);
        const width=Math.min(bw*.37,ctx.measureText(text).width+18),x=j?bx+bw-width-9:bx+9;
        const title=this.titleBounds?.find(q=>q.player===i),y=title?title.y+title.h+3:cy;
        ctx.fillStyle=garden?'#172d23eb':'#0c2830eb';rr(ctx,x,y,width,18,7);ctx.fill();ctx.strokeStyle=garden?'#a5cc8983':'#79d8c883';ctx.lineWidth=1;ctx.stroke();
        fit(text,x+width/2,y+9,fontSize,width-9,garden?'#daedba':'#c2f3e8',700,'center');
      }
      if(m.rally>=3&&m.phase==='rally'){
        const rTxt='回合 '+m.rally;ctx.font=canvasFont(fs+1, 800);const rw=ctx.measureText(rTxt).width+22;
        ctx.fillStyle='rgba(8,18,32,0.82)';rr(ctx,cx-rw/2,cy+23,rw,18,9);ctx.fill();
        ctx.strokeStyle='rgba(255,217,134,0.48)';ctx.lineWidth=1;ctx.stroke();
        fit(rTxt,cx,cy+32,fs+1,rw-10,'#ffe194',800,'center');
      }
      this.drawEffectToast(ctx,m,cx,cy+(m.rally>=3&&m.phase==='rally'?48:28),u);
      ctx.restore();
    }
    sideScoreRows(m,o) {
      return m.players.map((p,i) => {
        const lines = [], identity = m.identities?.[i], title = YY.AIChallenge?.title(m.titles?.[i]);
        if (identity?.id) lines.push({text:'ID '+identity.id});
        if (title) lines.push({text:title.name,color:title.color});
        const notes = p.cnt?.notes && this.teacherViewer === i;
        const garden = p.cnt?.garden && m.phase === 'rally' && (this.teacherViewer === i || this.teacherViewer == null);
        if (m.skillsOn && m.phase !== 'over' && (notes || garden)) lines.push({text:YY.courtResourceLabel(p,m),color:notes?'#b3eee3':'#d1e7ab'});
        const sketch = o.meterFor?.length === 1 && o.meterFor[0] === i && !o.sharedCourt && p.passive === 'suxieben' && (!this.touch || YY.sketchPhoto(m,p));
        return {lines,sketch};
      });
    }
    drawSideScoreboard(ctx,m,o,b,order,chip,isPoint) {
      const {x,y,w,h,u} = b, skin = this.hudTheme(), gold = skin?.gold || '#ffcf76';
      const label = (text,px,py,size,color,room,align='left',weight=600) => {
        ctx.font=canvasFont(Math.round(size),weight); ctx.fillStyle=color; ctx.textAlign=align;
        ctx.fillText(text,px,py,room);
      };
      ctx.save();
      // Fade with distance when a visible shuttle or a decoy crosses the card.
      let opacity = 1;
      for (const s of this.nativeMotion?.shuttles || []) {
        const distance = Math.hypot(s.x-clamp(s.x,x,x+w),s.y-clamp(s.y,y,y+h));
        opacity = Math.min(opacity,.18+.82*clamp((distance-s.r)/18,0,1));
      }
      ctx.globalAlpha *= opacity;
      ctx.textBaseline='middle';
      rr(ctx,x,y,w,h,5); ctx.fillStyle=skin?.bg || '#0c1c2a'; ctx.fill(); ctx.save(); ctx.clip();
      const rows=this.court3D?.scoreRows??this.sideScoreRows(m,o);
      let top=y;
      for (const i of order) {
        const p=YY.teacherHudPlayer?.(m,m.players[i],this.teacherViewer) ?? m.players[i], look=this.lookOf(m,i);
        const {lines,sketch}=rows[i], rowH=u*(2.1+lines.length*.78+(sketch?1.55:0));
        const tint=ctx.createLinearGradient(x,0,x+w,0);
        tint.addColorStop(0,skin?.panelTop || '#294454'); tint.addColorStop(1,skin?.panelBot || '#172a39');
        ctx.fillStyle=tint; ctx.fillRect(x,top,w,rowH);
        ctx.fillStyle=look.shirt; ctx.fillRect(x,top,3,rowH-1);
        const ax=x+u*.98, ay=top+u*.99, ar=u*.50;
        ctx.save(); ctx.beginPath(); ctx.arc(ax,ay,ar,0,Math.PI*2); ctx.clip();
        if(p.cupDealer&&YY.drawDealerAvatar)YY.drawDealerAvatar(ctx,ax,ay,ar);else ctx.drawImage(this.portraitOf(look),ax-ar,ay-ar,ar*2,ar*2); ctx.restore();
        const skill=p.kit?.act?.find(Boolean) || p.skill;
        if (m.skillsOn && skill) this.drawEnergy(ctx,p,ax,ay,ar,skill);
        const nameX=x+u*1.91, scoreX=x+w-u*1.05, room=Math.max(12,scoreX-u*.99-nameX);
        label(o.scoreboardNames?.[i] || m.identities?.[i]?.nickname || m.names[i],nameX,top+.62*u,u*.73,skin?.text || '#fff8ec',room,'left',800);
        const sState=YY.staminaState(p);
        if (m.phase==='rally' && this.skillNotices[i]?.until>this.time)
          this.drawSkillNotice(ctx,i,nameX,top+1.36*u,Math.max(9,u*.55),room,'left');
        else label((p.cupDealer?'':look.name+' · ')+'体力 '+Math.round(p.stamina??100)+(sState.low?' !':''),nameX,top+1.36*u,Math.max(9,u*.52),sState.low?'#ff9885':(skin?.sub || '#bfd2df'),room,'left',sState.low?800:600);
        const age=this.time-this.scorePop[i], pop=age<.5?1+Math.sin(age/.5*Math.PI)*.18:1;
        ctx.save(); ctx.translate(scoreX,top+u*.83); ctx.scale(pop,pop);
        ctx.font=canvasFont(Math.round(u*1.28),900,NUMF); ctx.textAlign='center'; ctx.fillStyle='#fff6dc';
        ctx.fillText(String(m.score[i]),0,0,u*1.78); ctx.restore();
        if (m.server===i && (m.phase==='serve' || m.phase==='rally')) this.shuttleIcon(ctx,scoreX,top+u*1.65,u*.23);
        const barW=w-u*2.2-(nameX-x), barY=top+u*1.73, barH=3.5;
        ctx.fillStyle='#071321'; ctx.fillRect(nameX,barY,barW,barH);
        ctx.fillStyle=sState.color; ctx.fillRect(nameX,barY,barW*sState.ratio,barH);
        ctx.fillStyle='#ffb8a8cc'; ctx.fillRect(nameX+barW*(C.STAM_LOW||22)/C.STAM_MAX,barY-.5,1,barH+1);
        ctx.fillStyle='#ecfff8dd'; ctx.fillRect(nameX+barW*C.STAM_FRESH/C.STAM_MAX,barY-.8,1.1,barH+1.6);
        let detailY=top+u*2.1;
        for (const line of lines) {
          label(line.text,x+8,detailY+u*.34,Math.max(9,u*.55),line.color || skin?.dim || '#a9bfce',w-16);
          detailY+=u*.78;
        }
        if (sketch) YY.SkillFX.sketchPage(this,ctx,m,o,x+8,detailY,w-16,u*1.5);
        top+=rowH;
        ctx.fillStyle=skin?.line || '#627787'; ctx.fillRect(x,top-1,w,1);
      }
      const footerY=(top+y+h)/2;
      label(chip,x+8,footerY,Math.max(10,u*.61),isPoint?'#ffe495':skin?.sub || '#c4dce8',w*.51,'left',700);
      if (m.phase==='rally' && m.rally>=3) label('回合 '+m.rally,x+w-8,footerY,Math.max(10,u*.61),gold,w*.42,'right',700);
      ctx.restore(); ctx.strokeStyle=skin?.line || '#8197a5'; ctx.lineWidth=1; rr(ctx,x,y,w,h,5); ctx.stroke();
      this.drawEffectToast(ctx,m,b.cx,y+h+4,u,w);
      ctx.restore();
    }
    drawEffectToast(ctx,m,cx,topY,u,maxWidth=this.W*.72){
      const toast=this.effectToast;
      if(!toast||m.phase!=='rally')return;
      const left=toast.until-this.time;
      if(!(left>0)){this.effectToast=null;return;}
      const age=toast.life-left,enter=clamp(age/.14,0,1),exit=clamp(left/.24,0,1),alpha=enter*exit;
      const who=m.names?.[toast.player]||'';
      const title=(who?who+' · ':'')+toast.title,sub=toast.sub;
      const fs=clamp(Math.round(u*.56),11,15),sfs=clamp(Math.round(u*.44),9.5,12);
      ctx.save();ctx.globalAlpha*=alpha;
      ctx.font=canvasFont(fs, 800);const w1=ctx.measureText(title).width;
      ctx.font=canvasFont(sfs, 600);const w2=sub?ctx.measureText(sub).width:0;
      const pw=Math.min(maxWidth,Math.max(w1,w2)+34),ph=sub?fs+sfs+14:fs+14;
      const x=cx-pw/2,y=topY+(1-enter)*-6;
      ctx.fillStyle='rgba(8,19,34,.90)';rr(ctx,x,y,pw,ph,9);ctx.fill();
      ctx.strokeStyle=toast.color;ctx.lineWidth=1.4;ctx.stroke();
      ctx.fillStyle=toast.color;rr(ctx,x+2,y+5,3.5,ph-10,2);ctx.fill();
      ctx.fillStyle=toast.color;ctx.beginPath();ctx.arc(x+15,y+(sub?fs*.72+4:ph/2),3.6,0,Math.PI*2);ctx.fill();
      ctx.textAlign='left';ctx.textBaseline='middle';
      ctx.font=canvasFont(fs, 800);ctx.fillStyle='#fff9ef';ctx.fillText(title,x+24,y+(sub?fs*.72+4:ph/2),pw-32);
      if(sub){ctx.font=canvasFont(sfs, 600);ctx.fillStyle=toast.color;ctx.fillText(sub,x+24,y+fs+sfs*.65+6,pw-32);}
      const barW=Math.max(0,(pw-12)*clamp(left/toast.life,0,1));
      ctx.fillStyle=toast.color+'99';ctx.fillRect(x+6,y+ph-2.5,barW,2);
      ctx.restore();
    }
    /** 头像外圈的技能能量环；充满后彩色流转 */
    drawEnergy(ctx, p, ax, ay, ar, skillId) {
      const sk = YY.SKILLS[skillId] || { color: '#ffd23f' };
      const e = clamp(p.energy / 100, 0, 1), full = e >= 1;
      const R = ar + 4;
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(ax, ay, R, 0, Math.PI * 2); ctx.stroke();
      if (e > 0.01) {
        ctx.strokeStyle = full ? (this.hudTheme()?.gold || `hsl(${(this.time * 260) % 360},100%,66%)`) : sk.color;
        ctx.beginPath(); ctx.arc(ax, ay, R, -Math.PI / 2, -Math.PI / 2 + e * Math.PI * 2); ctx.stroke();
      }
      const active = Object.keys(p.buff || {}).some((k) => p.buff[k] > 0);
      if (full || active) {
        ctx.globalCompositeOperation = 'lighter';
        const a = full ? 0.45 + Math.sin(this.time * 8) * 0.25 : 0.35;
        const g = ctx.createRadialGradient(ax, ay, ar * 0.8, ax, ay, ar * 1.9);
        g.addColorStop(0, `rgba(255,255,255,${a * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(ax - ar * 2, ay - ar * 2, ar * 4, ar * 4);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.lineCap = 'butt';
    }
    /** 技能图标贴在施放者一侧，跟记分牌和触屏按钮错开。 */
    cutInBounds(c) {
      const bar = this.scoreboardLayout(), h = clamp(Math.round(this.H * 0.08 * this.hudK), 28, 42), w = h;
      const side = Math.max(12, this.hudSafe || 0), y0 = bar.y + bar.h + 6, edge = c.left ? side : this.W - side - w;
      const avoid = (typeof this.hudAvoid === 'function' ? this.hudAvoid() : []).concat(this.windRect && this.time - this.windRect.t < 0.3 ? [this.windRect] : []);
      const hitAt = (x, y) => avoid.find(r => x < r.x + r.w + 3 && x + w > r.x - 3 && y < r.y + r.h + 3 && y + h > r.y - 3);
      // ① 贴着记分牌下沿，从屏幕边向内让（不越过中线）
      for (let x = edge, i = 0; i < 6; i++) {
        const hit = hitAt(x, y0); if (!hit) return { x, y: y0, w, h };
        x = c.left ? hit.x + hit.w + 6 : hit.x - w - 6;
        if (c.left ? x + w > this.W / 2 : x < this.W / 2) break;
      }
      // ② 贴着屏幕边往下让（不超过上半屏）
      for (let y = y0, i = 0; i < 6; i++) {
        const hit = hitAt(edge, y); if (!hit) return { x: edge, y, w, h };
        y = hit.y + hit.h + 6;
        if (y + h > this.H * 0.48) break;
      }
      return { x: edge, y: y0, w, h };
    }
    drawCutIn(ctx, dt, m) {
      const c = this.cutin;
      if (!c) return;
      c.t += dt;
      if (c.t > c.life) { this.cutin = null; return; }
      const { x, y, w, h } = this.cutInBounds(c);
      const opacity = Math.min(1, c.t / .1, (c.life - c.t) / .22);
      // 球或选手经过图标附近时降低透明度。
      let veil = 1;
      if (m) {
        const pts = [m.shuttle, ...(m.ents || []).filter(q => q.k === 'fake')].filter(q => q && q.live !== false).map(q => this.screenPoint(q.x, q.y));
        for (const p of m.players || []) pts.push(this.screenPoint(p.x, p.y + 1.8));
        if (pts.some(pt => pt.x > x - 30 && pt.x < x + w + 30 && pt.y > y - 30 && pt.y < y + h + 40)) veil = 0.22;
      }
      c.veil = c.veil == null ? veil : c.veil + (veil - c.veil) * Math.min(1, dt * 14);
      ctx.save();
      const enter = clamp(c.t / .16, 0, 1), ease = 1 - (1 - enter) ** 3, pop = 1 + (1 - ease) * .26;
      const cx = x + w / 2, cy = y + h / 2, rad = h / 2;
      const dir = c.left ? 1 : -1;
      const shortName = YY.SKILLS?.[c.id]?.short || '';
      ctx.globalAlpha = opacity * c.veil;
      // 入场斜切流光尾迹 + 扩散能量环
      if (enter < 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= (1 - enter) * .78;
        ctx.strokeStyle = c.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, rad * (1 + enter * .85), 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff9e6'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(cx, cy, rad * (.85 + enter * .5), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      // 技能名称轻盈流光丝带（向内延展，不抢视线）
      if (shortName) {
        const fs = clamp(Math.round(h * 0.34), 10, 14);
        ctx.font = canvasFont(fs, 800);
        const tw = ctx.measureText(shortName).width;
        const rw = (tw + 20) * ease, rx = c.left ? x + w - 4 : x + 4 - rw;
        const rg = ctx.createLinearGradient(c.left ? rx : rx + rw, cy, c.left ? rx + rw : rx, cy);
        rg.addColorStop(0, 'rgba(8,18,34,0.88)'); rg.addColorStop(0.75, 'rgba(12,26,46,0.72)'); rg.addColorStop(1, 'rgba(12,26,46,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx + 4, y + h * 0.16); ctx.lineTo(rx + rw, y + h * 0.16);
        ctx.lineTo(rx + rw - 4, y + h * 0.84); ctx.lineTo(rx, y + h * 0.84); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c.color;
        ctx.fillRect(rx + 2, y + h * 0.16, Math.max(0, rw - 6), 1.4);
        ctx.fillRect(rx, y + h * 0.84 - 1.2, Math.max(0, rw - 6), 1.2);
        if (ease > 0.35) {
          ctx.save(); ctx.globalAlpha *= clamp((ease - 0.35) / 0.4, 0, 1);
          ctx.fillStyle = '#fff9ef'; ctx.textAlign = c.left ? 'left' : 'right'; ctx.textBaseline = 'middle';
          ctx.fillText(shortName, c.left ? x + w + 6 : x - 6, cy + 0.5);
          ctx.restore();
        }
      }
      ctx.translate(cx + dir * (1 - ease) * -10, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy);
      // 锐利切角菱徽底 + 角色技色径向辉光 + 扫光高光
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad * 1.15);
      g.addColorStop(0, 'rgba(28,50,76,0.94)'); g.addColorStop(0.72, 'rgba(9,19,36,0.92)'); g.addColorStop(1, 'rgba(4,10,22,0.94)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x + 5, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 5, y + h); ctx.lineTo(x, y + h); ctx.closePath();
      ctx.fill();
      ctx.save(); ctx.clip();
      const swx = x + ((c.t * 2.4) % 1.4 - 0.2) * w;
      const sg = ctx.createLinearGradient(swx - 8, y, swx + 8, y + h);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,250,225,0.28)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(x, y, w, h);
      ctx.restore();
      ctx.strokeStyle = c.color; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,252,238,0.45)'; ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 2); ctx.lineTo(x + w - 2.5, y + 2); ctx.lineTo(x + w - 7, y + h - 2); ctx.lineTo(x + 2.5, y + h - 2); ctx.closePath();
      ctx.stroke();
      YY.SkillIcons?.draw(ctx,c.id,cx,cy,h*.60,c.color,m?this.lookOf(m,c.left!==this.mirror?0:1):undefined);
      ctx.restore();
    }
    /** 风向标（右上角）与风的流线 */
    drawWind(ctx, w, dt) {
      const W = this.W, H = this.H;
      const sw = this.mirror ? -w : w;
      // 流线
      const L = this.windLines;
      while (L.length < 14) L.push({ x: Math.random() * W, y: H * (0.15 + Math.random() * 0.65), len: 30 + Math.random() * 60, a: 0.08 + Math.random() * 0.12 });
      ctx.strokeStyle = 'rgba(255,255,255,1)'; ctx.lineWidth = 1.2;
      for (const l of L) {
        l.x += sw * (90 + l.len) * dt;
        if (l.x > W + 80) l.x = -80; else if (l.x < -80) l.x = W + 80;
        ctx.globalAlpha = l.a * Math.min(1, Math.abs(w) / 1.2);
        ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x - Math.sign(sw) * l.len, l.y + Math.sin(this.time * 2 + l.y) * 3); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 风向牌
      const fs = clamp(Math.round(H * 0.03 * this.hudK), 12, 18);
      ctx.font = canvasFont(fs, 900);
      const label = `${(Math.sign(sw) || 1) > 0 ? '向右' : '向左'}风 ${Math.abs(w).toFixed(1)} m/s`;
      const bh = fs * 2, bw = bh * 1.5 + ctx.measureText(label).width + fs, bx = W - bw - 14, by = clamp(Math.round(H * 0.043 * this.hudK), 15, 30) * 2.15 + 18;
      this.windRect = { x: bx, y: by, w: bw, h: bh, t: this.time };
      ctx.fillStyle = 'rgba(8,10,28,0.78)'; rr(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
      ctx.strokeStyle = 'rgba(160,220,255,0.5)'; ctx.lineWidth = 1; rr(ctx, bx, by, bw, bh, bh / 2); ctx.stroke();
      const ax = bx + bh * 0.75, ay = by + bh / 2, d = Math.sign(sw) || 1;
      ctx.strokeStyle = '#9fdcff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const wob = Math.sin(this.time * 9) * 2;
      ctx.beginPath(); ctx.moveTo(ax - d * bh * 0.4, ay + wob * 0.3); ctx.lineTo(ax + d * bh * 0.4, ay - wob * 0.3);
      ctx.moveTo(ax + d * bh * 0.4, ay); ctx.lineTo(ax + d * bh * 0.12, ay - bh * 0.25);
      ctx.moveTo(ax + d * bh * 0.4, ay); ctx.lineTo(ax + d * bh * 0.12, ay + bh * 0.25); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.font = canvasFont(fs, 900); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(label, bx + bh * 1.5, ay);
    }
    /** 停电：低分辨率遮罩，只在球和选手周围留光 */
    drawDark(ctx, m, dark) {
      const W = this.W, H = this.H;
      const sc = 6;
      if (!this.darkCv) { this.darkCv = YY.platform.createCanvas(); }
      const cv = this.darkCv, w = Math.ceil(W / sc), h = Math.ceil(H / sc);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const g = cv.getContext('2d');
      const bolt = dark.flash > 0 ? dark.flash : 0;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      g.fillStyle = `rgba(2,3,10,${0.93 * (1 - bolt)})`;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      const hole = (x, y, r0, r1, a) => {
        const X = x / sc, Y = y / sc;
        const gr = g.createRadialGradient(X, Y, r0 / sc, X, Y, r1 / sc);
        gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(X - r1 / sc, Y - r1 / sc, (r1 * 2) / sc, (r1 * 2) / sc);
      };
      const s = m.shuttle, k = this.sc;
      if(!this.clubVision?.hidden&&!s.hide&&!(s.veil>0))hole(this.sx(s.x), this.sy(s.y), k * 0.25, k * (s.live ? 1.9 : 1.2), 1);
      for (const p of m.players) hole(this.sx(p.x), this.sy(p.y + 1), k * 0.3, k * 1.25, 0.75);
      g.globalCompositeOperation = 'source-over';
      ctx.drawImage(cv, 0, 0, w, h, 0, 0, w * sc, h * sc);
    }
    /** 步法训练的地面标记 */
    drawMarks(ctx, marks) {
      const k = this.sc;
      for (const mk of marks) {
        const a = this.P(mk.x, 0, 0);
        const u = clamp(mk.t / mk.life, 0, 1);
        const col = mk.done ? '92,255,157' : mk.kind === 'jump' ? '255,210,63' : mk.kind === 'swing' ? '255,140,110' : '120,220,255';
        const pulse = 1 + Math.sin(this.time * 9) * 0.08;
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, a[1], 0, a[1] - k * 1.3);
        g.addColorStop(0, `rgba(${col},0.45)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.fillRect(a[0] - k * 0.28, a[1] - k * 1.3, k * 0.56, k * 1.3);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 3; ctx.strokeStyle = `rgb(${col})`;
        ctx.beginPath(); ctx.ellipse(a[0], a[1], 0.34 * k * pulse, 0.1 * k * pulse, 0, 0, Math.PI * 2); ctx.stroke();
        if (!mk.done) {
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(a[0], a[1], 0.44 * k, 0.13 * k, 0, -Math.PI / 2, -Math.PI / 2 + (1 - u) * Math.PI * 2); ctx.stroke();
        }
        const fs = Math.max(14, Math.round(0.3 * k));
        ctx.font = canvasFont(fs, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = `rgb(${col})`;
        ctx.fillText(mk.done ? '✓' : mk.label, a[0], a[1] - 0.18 * k);
      }
    }
    shuttleIcon(ctx, x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.2); ctx.lineTo(-s * 1.4, -s * 0.6); ctx.lineTo(-s * 1.4, s * 0.6); ctx.lineTo(-s * 0.3, s * 0.2); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawPracticeHUD(ctx, pr, m, o={}) {
      const W = this.W,skin=this.hudTheme(),radius=skin?5:14;
      const u = clamp(Math.round(this.H * 0.04 * this.hudK), 14, 26);
      const bounds = this.scoreboardLayout();
      const bw = Math.min(bounds.w, W * .68, 620), bh = u * 2.7;
      const bx = bounds.cx - bw / 2, by = bounds.y;
      ctx.save();
      ctx.fillStyle = 'rgba(3,9,18,0.40)'; rr(ctx, bx + 2, by + 4, bw - 4, bh + 1, radius); ctx.fill();
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, (skin?.panelTop||'rgba(24,28,62,0.94)')); bg.addColorStop(1, (skin?.panelBot||'rgba(8,10,28,0.94)'));
      ctx.fillStyle = bg; rr(ctx, bx, by, bw, bh, radius); ctx.fill();
      // 顶部微光细线与左侧金色切角脊条
      ctx.fillStyle = 'rgba(255,236,184,0.24)'; ctx.fillRect(bx + 6, by, bw - 12, 1.2);
      ctx.fillStyle = (skin?.gold||'#ffd23f');
      ctx.beginPath(); ctx.moveTo(bx, by + 4); ctx.lineTo(bx + 5, by + 4); ctx.lineTo(bx + 3.5, by + bh - 4); ctx.lineTo(bx, by + bh - 4); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = (skin?.line||'rgba(255,255,255,0.18)'); ctx.lineWidth = 1; rr(ctx, bx, by, bw, bh, radius); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = canvasFont(Math.round(u * 0.78), 900);
      ctx.fillStyle = (skin?.gold||'#ffd23f');
      const used=m?YY.SkillFX?.sketchPage(this,ctx,m,o,bx+10,by+2,Math.min(105,bw*.22),bh*.54)||0:0;
      ctx.fillText(pr.def.name, bx + 16+used, by + bh * 0.32, Math.max(18,bw * .47-used));
      ctx.textAlign = 'right';
      const g = pr.goal;
      const score = pr.tutorial ? `${pr.completed} / 3` : g ? `${pr.ok} / ${g.need}` : `${pr.ok} / ${pr.att}`;
      ctx.font = canvasFont(Math.round(u * 0.85), 900, NUMF);
      ctx.fillStyle = g && pr.ok >= g.need ? '#7dffb0' : (skin?.text||'#fff');
      ctx.fillText(score, bx + bw - 16, by + bh * 0.32);
      const tw = ctx.measureText(score).width;
      ctx.font = canvasFont(Math.round(u * 0.48), 'bold');
      ctx.fillStyle = 'rgba(220,238,248,0.68)';
      const sub = pr.progressText || (g ? `剩余 ${Math.max(0, g.total - pr.att)} ${g.unit || '球'} · 连续 ${pr.streak} · 目标` : `连续 ${pr.streak} · 最佳 ${pr.best} · 成功`);
      ctx.fillText(sub, bx + bw - 24 - tw, by + bh * 0.33, Math.max(24, bw * .45 - tw));
      // 训练进度底线
      const ratio = pr.tutorial ? clamp(pr.completed / 3, 0, 1) : g ? clamp(pr.ok / Math.max(1, g.need), 0, 1) : 0;
      if (pr.tutorial || g) {
        const px = bx + 14, py = by + bh - 4.5, pw = bw - 28;
        ctx.fillStyle = 'rgba(4,10,18,0.65)'; rr(ctx, px, py, pw, 2.5, 1.2); ctx.fill();
        if (ratio > 0) { ctx.fillStyle = ratio >= 1 ? '#7dffb0' : (skin?.gold || '#ffd23f'); rr(ctx, px, py, pw * ratio, 2.5, 1.2); ctx.fill(); }
      }
      ctx.textAlign = 'center';
      ctx.font = canvasFont(Math.round(u * 0.6));
      ctx.fillStyle = pr.msgColor;
      ctx.fillText(pr.msg, bounds.cx, by + bh * 0.71, bw - 26);
      for(let i=0;i<2;i++){
        const x=bx+bw*((i===0)!==this.mirror?.25:.75);
        this.drawSkillNotice(ctx,i,x,by+bh+12,Math.max(10,Math.round(u*.5)),bw*.46,'center');
      }
    }

    drawBanner(ctx, dt) {
      const b = this.banner;
      if (!b) return;
      b.t += dt;
      if (b.t >= b.life) { this.banner = null; return; }
      if(this.uiTheme){
        const skin=this.hudTheme(),fs=clamp(Math.round(this.H*.07),25,48),w=Math.min(this.W*.76,680),h=fs*(b.sub?2.32:1.82),x=(this.W-w)/2,y=this.H*.34-h/2;
        const enter=clamp(b.t/.18,0,1),exit=clamp((b.life-b.t)/.24,0,1),fade=Math.min(enter,exit),ease=1-(1-enter)**3,skew=12;
        const accent=/^#[0-9a-f]{6}$/i.test(b.color)?b.color:(skin.gold||'#e8c47a');
        ctx.save();ctx.globalAlpha=fade;ctx.translate((1-ease)*-18,0);
        // 球馆幕前斜切转播横幅
        ctx.fillStyle='rgba(2,7,15,0.44)';
        ctx.beginPath();ctx.moveTo(x+skew+3,y+6);ctx.lineTo(x+w+3,y+6);ctx.lineTo(x+w-skew+3,y+h+6);ctx.lineTo(x+3,y+h+6);ctx.closePath();ctx.fill();
        const bg=ctx.createLinearGradient(x,y,x,y+h);
        bg.addColorStop(0,skin.panelTop||'rgba(20,30,48,0.95)');bg.addColorStop(1,skin.panelBot||'rgba(7,13,24,0.96)');
        ctx.fillStyle=bg;
        ctx.beginPath();ctx.moveTo(x+skew,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-skew,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();
        ctx.save();ctx.clip();
        // 斜向流光扫过
        const swx=x+((b.t*1.55)%1.5-.25)*w;
        const sg=ctx.createLinearGradient(swx-55,y,swx+55,y+h);
        sg.addColorStop(0,'rgba(255,255,255,0)');sg.addColorStop(.5,'rgba(255,244,212,0.16)');sg.addColorStop(1,'rgba(255,255,255,0)');
        ctx.fillStyle=sg;ctx.fillRect(x,y,w,h);
        // 左右两侧斜向亮色刃边
        ctx.fillStyle=accent;
        ctx.beginPath();ctx.moveTo(x+skew,y);ctx.lineTo(x+skew+6,y);ctx.lineTo(x+6,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();
        ctx.beginPath();ctx.moveTo(x+w-6,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-skew,y+h);ctx.lineTo(x+w-skew-6,y+h);ctx.closePath();ctx.fill();
        ctx.restore();
        ctx.strokeStyle=accent+'cc';ctx.lineWidth=1.3;
        ctx.beginPath();ctx.moveTo(x+skew,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-skew,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.stroke();
        ctx.font=canvasFont(fs, 800);ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle='rgba(0,0,0,0.45)';ctx.fillText(b.text,this.W/2,y+h*(b.sub?.39:.5)+2,w-54);
        ctx.fillStyle=skin.text||'#fff9ef';ctx.fillText(b.text,this.W/2,y+h*(b.sub?.39:.5),w-54);
        if(b.sub){ctx.font=canvasFont(Math.round(fs*.38), 600);ctx.fillStyle=skin.gold||'#ffd479';ctx.fillText(b.sub,this.W/2,y+h*.75,w-42);}
        ctx.restore();return;
      }
      const u = b.t / b.life;
      const inK = Math.min(1, b.t / 0.22), outK = u > 0.82 ? (u - 0.82) / 0.18 : 0;
      const e = 1 - (1 - inK) ** 3;
      const fs = clamp(Math.round(this.H * 0.085), 28, 70);
      const Y = this.H * 0.37;
      const h = fs * (b.sub ? 2.1 : 1.55);
      const W = this.W;
      const base = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#ffd23f';
      ctx.save();
      ctx.globalAlpha = 1 - outK;
      ctx.translate((1 - e) * -W + outK * W * 0.4, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.moveTo(-20, Y - h / 2 + 8); ctx.lineTo(W + 20, Y - h / 2 + 4); ctx.lineTo(W + 20, Y + h / 2 + 8); ctx.lineTo(-20, Y + h / 2 + 12); ctx.closePath(); ctx.fill();
      const g = ctx.createLinearGradient(0, Y - h / 2, 0, Y + h / 2);
      g.addColorStop(0, YY.shade(base, 1.08)); g.addColorStop(1, YY.shade(base, 0.5));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-20, Y - h / 2); ctx.lineTo(W + 20, Y - h / 2 - 4); ctx.lineTo(W + 20, Y + h / 2); ctx.lineTo(-20, Y + h / 2 + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(-20, Y - h / 2 - 6, W + 40, 2); ctx.fillRect(-20, Y + h / 2 + 5, W + 40, 2);
      const sx = ((b.t * 1.6) % 1.6 - 0.3) * W;
      const sg = ctx.createLinearGradient(sx - 80, 0, sx + 80, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.3)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - 80, Y - h / 2 - 4, 160, h + 8);
      ctx.font = canvasFont(fs, 900, undefined, 'italic');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = fs * 0.12; ctx.strokeStyle = 'rgba(10,5,20,0.5)';
      const ty = b.sub ? Y - fs * 0.28 : Y;
      ctx.strokeText(b.text, W / 2, ty);
      ctx.fillStyle = '#ffffff'; ctx.fillText(b.text, W / 2, ty);
      if (b.sub) {
        ctx.font = canvasFont(Math.round(fs * 0.36), 'bold');
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.fillText(b.sub, W / 2, Y + fs * 0.6);
      }
      ctx.restore();
    }

    drawSpeedLines(ctx, dt) {
      for (let i = this.lines.length - 1; i >= 0; i--) {
        const L = this.lines[i];
        L.t += dt;
        if (L.t > L.life) { this.lines.splice(i, 1); continue; }
        const a = 1 - L.t / L.life;
        const x=this.sx(L.x),y=this.sy(L.y);
        const angle=Math.atan2(-L.vy,this.mirror?-L.vx:L.vx),k=this.sc;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const rays = L.heavy ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
        const edgeCol = L.color || '255,214,132', coreCol = L.core || '255,250,224';
        for(const side of rays){
          const ang=angle+side*(L.heavy?.13:.17),cs=Math.cos(ang),sn=Math.sin(ang);
          const start=(.10+L.t*4.6)*k,end=start+(side===0?(L.heavy?.92:.70):Math.abs(side)===1?.48:.32)*a*k;
          ctx.strokeStyle=side===0?`rgba(${coreCol},${.88*a})`:`rgba(${edgeCol},${.65*a})`;
          ctx.lineWidth=Math.max(1.1,k*(side===0?.038:.022)*a);
          ctx.beginPath();ctx.moveTo(x+cs*start,y+sn*start);ctx.lineTo(x+cs*end,y+sn*end);ctx.stroke();
        }
        if (L.heavy && a > .35) {
          const vg = ctx.createRadialGradient(this.W/2, this.H/2, Math.min(this.W, this.H) * .34, this.W/2, this.H/2, Math.max(this.W, this.H) * .72);
          vg.addColorStop(0, 'rgba(255,190,80,0)');
          vg.addColorStop(1, `rgba(255,168,64,${.16 * (a - .35) / .65})`);
          ctx.fillStyle = vg; ctx.fillRect(0, 0, this.W, this.H);
        }
        ctx.restore();
      }
      if (this.speedTag) {
        const st = this.speedTag;
        st.t += dt;
        if (st.t >= st.life) { this.speedTag = null; }
        else {
          const u = st.t / st.life, pt = this.screenPoint(st.x, st.y + u * .35);
          const pop = u < .14 ? .65 + (u / .14) * .45 : 1, alpha = u > .68 ? (1 - u) / .32 : 1;
          const sz = Math.round(clamp(this.H * (st.heavy ? .038 : .032), 12, 18) * pop);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = canvasFont(sz, 900, NUMF, 'italic');
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,14,28,0.82)';
          const tx = clamp(pt.x, 44, this.W - 44), ty = clamp(pt.y, 46, this.H - 36);
          ctx.strokeText(st.text, tx, ty);
          ctx.fillStyle = st.color;
          ctx.fillText(st.text, tx, ty);
          ctx.restore();
        }
      }
    }

    // ---------- 主绘制 ----------
    draw(m, o, dt) {
      o = o || {};
      m = this.interpolate(m, o.alpha);
      this.teacherViewer=o.labels?.[0]&&o.labels?.[1]?null:this.mirror?1:0;
      this.clubVision=YY.clubVisibility?.(m,o.practice?.tutorial?0:this.teacherViewer)||{};
      if (this.texts.length) this.texts=this.texts.filter(t=>t.owner==null||YY.teacherAlpha?.(m,m.players[t.owner],this.teacherViewer)!==0);
      this.poseCache.clear();
      this.time += dt;
      // 自动画质：只统计正常帧（后台节流 / 卡顿帧不算），持续偏慢才降级，恢复流畅后再升回
      const raw = o.rawDt != null ? o.rawDt : dt;
      if (this.autoQuality !== false && !o.fixedCamera && dt > 0 && raw < 0.12 && !YY.platform.hidden()) {
        this.frameAvg = this.frameAvg * 0.98 + raw * 0.02;
        this.slowT = this.frameAvg > 0.028 ? (this.slowT || 0) + raw : 0;
        this.fastT = this.frameAvg < 0.019 ? (this.fastT || 0) + raw : 0;
        if (this.quality && this.slowT > 4) { this.quality = 0; this.slowT = 0; this.fastT = 0; this.resize(); }
        else if (!this.quality && this.fastT > 8 && !this.downgradedTwice) { this.quality = 1; this.fastT = 0; this.downgradedTwice = this.everDowngraded; this.everDowngraded = true; this.resize(); }
      }
      if (!this.far) this.buildLayers();
      const ctx = this.ctx;
      const v = this.venue;
      const half = m.sk && m.sk.half, offT = half && Math.abs(half[0] + half[1] - 2 * C.HALF) < 0.01 ? (half[0] - half[1]) / 2 : 0;
      this.netOff = (this.netOff || 0) + (offT - (this.netOff || 0)) * Math.min(1, dt * 6);
      if (Math.abs(this.netOff - offT) < 0.002) this.netOff = offT;
      if (!o.fixedCamera || o.replayCam) this.updateCam(m, dt, o);

      this.applyCam(0.45);
      const st = this.vst;
      const effects = this.quality && !this.reducedEffects && !o.decorative;
      st.liveCrowd = !!(effects && this.farCrowd && st.cheer > 0.02);
      ctx.drawImage(st.liveCrowd || !this.farCrowd ? this.far : this.farCrowd, 0, 0, this.W, this.H);
      if (!o.decorative && v.drawFar) v.drawFar(ctx, this, this.time, this.vst, dt);

      this.applyCam(1);
      const nearTop = Math.round(this.nearTop * this.V.dpr) / this.V.dpr;
      ctx.drawImage(this.near, 0, nearTop, this.W, this.H - nearTop);
      if (v.drawNear) v.drawNear(ctx, this, this.time, this.vst, dt);
      if(effects)this.courtAtmosphere(ctx,this.time);
      YY.SkillFX?.sketchStill(this,m,o);

      if (o.zone) this.drawZone(ctx, o.zone, 1);
      if (o.marks) this.drawMarks(ctx, o.marks);
      if (m.landMark && (m.phase === 'point' || m.phase === 'over' || m.phase === 'idle')) this.drawLandMark(ctx, m.landMark, m.time);
      if (o.hintIdx != null && m.hint) this.drawHint(ctx, m, o.hintIdx, m.hint, true);
      else if (o.landHint && m.pred && m.shuttle.live && !m.pred.hidden) {
        for (const i of o.landHint) if (m.shuttle.lastHitter !== i || m.shuttle.selfToss === i && m.shuttle.tossSkill === 'xingmen') this.drawHint(ctx, m, i, { landX: m.pred.landX }, false);
      }
      this.mirageViewer=o.labels?.[0]&&o.labels?.[1]?null:this.mirror?1:0;
      // All decoys keep ordinary landing hints; motion alone supplies the tell.
      if (o.landHint && m.ents) for (const e of m.ents) if (e.k === 'fake' && e.lx != null) for (const i of o.landHint) if (e.o !== i) this.drawHint(ctx, m, i, { landX: e.lx }, false);
      // 脏数据球也带着和真球一样的落点圈（只给被骗的一方；朝自己半场飞来时才画）
      if (o.landHint && m.ents) for (const e of m.ents) if (e.k === 'dirty' && e.lx != null) for (const i of o.landHint) if (e.o !== i && m.players[i] && Math.sign(e.lx) === m.players[i].side) this.drawHint(ctx, m, i, { landX: e.lx }, false);

      const humans = m.players.filter((p) => !(m.practice && !m.tutorial && !m.sparring && p.idx === 1));
      const echoes=(m.ents||[]).filter(e=>e.k==='teacherEcho').map(e=>({...m.players[e.o],x:e.x,y:0,z:e.z||0,vx:e.vx,vy:0,runPhase:e.runPhase,onGround:true,swing:e.sw||null,buff:{},cnt:{},market:null,motion:{speed:e.vx*m.players[e.o].dir,accel:0,air:0,land:0,split:0}}));
      const solidHumans=humans.filter(p=>!YY.teacherConcealed?.(m,p)).concat(echoes);
      for (const p of humans) {
        if(YY.teacherConcealed?.(m,p)){this.ghosts[p.idx]=[];continue;}
        this.updateSpring(p, dt);
        const fast = (p.swing && (p.swing.style === 'smash' || (!p.swing.style && p.swing.dur > 0.4)) && p.swing.t < 0.3) || (!p.onGround && Math.abs(p.vy) > 1.5);
        this.ghostT[p.idx] -= dt;
        if (effects && fast && this.ghostT[p.idx] <= 0) {
          this.ghostT[p.idx] = 0.04;
          this.ghosts[p.idx].push({ p: Object.assign({}, p, { swing: p.swing ? Object.assign({}, p.swing) : null }), t: 0 });
          if (this.ghosts[p.idx].length > 4) this.ghosts[p.idx].shift();
        }
      }

      // 地板倒影
      if (effects && v.glossy > 0) {
        ctx.save();
        ctx.beginPath(); ctx.rect(-50, this.gy, this.W + 100, this.H); ctx.clip();
        ctx.translate(0, 2 * this.gy); ctx.scale(1, -1);
        ctx.globalAlpha = v.glossy;
        for(const p of solidHumans)this.drawReflection(ctx,p,m,v.glossy);
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      if (YY.SkillFX && m.ents) YY.SkillFX.ground(this, ctx, m, o, dt);
      const ribbon=overlay=>YY.SkillFX?.ribbonCourt?.(ctx,m,(x,y,z)=>this.P(x,y,z),clamp(this.sc/45,.75,1.1),overlay);
      ribbon(false);
      this.marketFx(m,dt);
      if(!this.clubVision.hidden)this.marketBall(m,dt);
      for(const p of solidHumans)this.drawMarketAura(ctx,p);
      for (const p of solidHumans) {
        this.drawShadow(ctx, p);
        if(effects&&p.onGround&&p===m.players[p.idx]){
          const pose=this.charOpts(p,m).pose;
          if(pose)for(const f of [pose.F1,pose.F2]){
            const load=clamp(1-f[1]/.125,0,1);
            if(!load)continue;
            ctx.save();ctx.globalAlpha*=load*.35;ctx.fillStyle='#051725';
            ctx.beginPath();ctx.ellipse(this.sx(p.x+p.dir*(f[0]+.036)),this.gy+.5,this.sc*.153,this.sc*.031,0,0,Math.PI*2);ctx.fill();ctx.restore();
          }
        }
        if (m.phase === 'rally' && p.stamina != null) {
          const st = YY.staminaState(p);
          if (st.low || st.recovering) {
            const X = this.sx(p.x), Y = this.sy(0), k = this.sc;
            ctx.save();
            ctx.strokeStyle = st.color;
            ctx.globalAlpha = st.recovering ? .48 : (.24 + .18 * Math.sin(this.time * 8) ** 2);
            ctx.lineWidth = Math.max(1.5, k * .028);
            ctx.beginPath();
            ctx.ellipse(X, Y, k * .46, k * .11, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * st.ratio);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      this.drawGearTraits(ctx,m,'shoe');
      this.drawColumns(ctx, dt);
      YY.SkillFX?.clubCourt?.(ctx,m,(x,y)=>({x:this.sx(x),y:this.sy(y),k:this.sc}),false);
      if (o.sketchReplay) YY.SkillFX.sketchShadow(ctx, m, o, (x,y) => ({ x: this.sx(x), y: this.sy(y), k: this.sc }), false);
      this.drawNet(ctx);
      if (YY.SkillFX && m.ents) YY.SkillFX.net(this, ctx, m, o, dt);
      this.netWob = Math.max(0, this.netWob - dt * 1.8);

      const s = m.shuttle;
      if(this.clubVision.hidden || s.hide || s.veil>0) this.trail.length=0;
      else if(dt>0 && s.live) {
        // Start a fresh ribbon on every contact, including device returns.
        // Bound its duration in seconds so 30 Hz and 60 Hz show the same arc.
        const last=this.trail.at(-1);
        if(last && (last.hit!==m.hitCount || (last.ver!==s.ver && !(s.circusFlame && last.owner===s.lastHitter)) || last.owner!==s.lastHitter ||
          Math.hypot(s.x-last.x,s.y-last.y)>2.4))this.trail.length=0;
        const t=this.time;
        this.trail.push({x:s.x,y:s.y,v:s.speed||0,t,hit:m.hitCount,ver:s.ver,owner:s.lastHitter});
        const life=this.reducedEffects?.12:s.speed>15?.155:.20;
        while(this.trail.length>22 || t-this.trail[0].t>life)this.trail.shift();
      } else if(dt>0 && this.trail.length) this.trail.splice(0, 2);

      for (const p of m.players) {
        if (m.practice && !m.tutorial && !m.sparring && p.idx === 1) { if (!m.hideOpp) this.drawMachine(ctx, p); continue; }
        const bodyAlpha=YY.teacherAlpha?.(m,p,this.teacherViewer)??1;
        if(!bodyAlpha){this.ghosts[p.idx]=[];continue;}
        ctx.save();ctx.globalAlpha=bodyAlpha;
        const look = this.lookOf(m, p.idx);
        const gs = this.ghosts[p.idx];
        const bk = p.buff ? Object.keys(p.buff).find((k) => p.buff[k] > 0 && YY.SKILLS && YY.SKILLS[k]) : null;
        if (bk) this.drawAura(ctx, p, YY.SKILLS[bk].color, dt);
        for (let i = gs.length - 1; i >= 0; i--) {
          const gh = gs[i];
          gh.t += dt;
          if (gh.t > 0.2) { gs.splice(i, 1); continue; }
          ctx.globalAlpha = bodyAlpha * 0.15 * (1 - gh.t / 0.2) * ((i + 1) / gs.length);
          this.drawCharAt(ctx, gh.p, look, this.charOpts(gh.p, m, { flat: gh.tint || look.shirt }));
        }
        ctx.globalAlpha = bodyAlpha;
        const customPose=YY.SkillFX?.pose(this,ctx,p,look,m);
        const options=customPose?null:this.charOpts(p,m);
        if(!customPose)this.drawCharAt(ctx,p,look,options);
        if(m.phase==='rally'&&p.buff?.jawSlow>0)YY.SkillFX?.jawStatus(ctx,this.sx(p.x),this.sy(p.y),this.sc,p.buff,m.time);
        if(p.buff&&YY.SkillFX?.prismStatus)YY.SkillFX.prismStatus(ctx,this.sx(p.x),this.sy(p.y),this.sc,p.buff,m.time);
        if(!options?.boneTail)this.drawSwoosh(ctx, p, look);
        if (o.labels && o.labels[p.idx]) {
          const X = this.sx(p.x), Y = this.sy(p.y + 2.2);
          const fs = Math.round(Math.max(11, 0.19 * this.sc) * this.hudK);
          ctx.font = canvasFont(fs, 900);
          const tw = ctx.measureText(o.labels[p.idx]).width;
          ctx.fillStyle = look.shirt; rr(ctx, X - tw / 2 - 7, Y - fs - 6, tw + 14, fs + 6, (fs + 6) / 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(X - 4, Y); ctx.lineTo(X + 4, Y); ctx.lineTo(X, Y + 5); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(o.labels[p.idx], X, Y - fs / 2 - 3);
        }
        ctx.restore();
      }
      this.trailFire = !!(s.live && s.fire && !s.circusFlame);
      this.trailKind = s.live ? s.geoPace>1?'geoBoost':s.vinePace>1?'vineBoost':s.shot : null;
      if (this.ballFx && s.rocket!=='dive') this.trailKind = 'rocket';
      if(!this.clubVision.hidden){ctx.save();if(this.clubVision.ghost)ctx.globalAlpha*=.24;this.drawTrail(ctx);ctx.restore();}
      if (YY.SkillFX && m.ents) YY.SkillFX.air(this, ctx, m, o, dt);
      if(!this.clubVision.hidden){
        ctx.save();if(this.clubVision.ghost)ctx.globalAlpha*=.24;
        if(m.phase==='serve'&&s.held&&!(m.practice&&!m.tutorial&&!m.sparring&&m.server===1))this.drawServeShuttle(ctx,m);
        else this.drawShuttle(ctx,s,m.time,m);
        ctx.restore();
      }
      if (YY.SkillFX && m.ents) YY.SkillFX.top(this, ctx, m, o, dt);
      ribbon(true);
      this.drawParts(ctx,dt);
      this.drawGearTraits(ctx,m,'racket');
      if(this.prismBursts?.length){
        for(const b of this.prismBursts){b.t+=dt;YY.SkillFX?.prismTrigger?.(ctx,this.sx(b.x),this.sy(b.y),this.sc,b.t/b.life,b.color);}
        this.prismBursts=this.prismBursts.filter(b=>b.t<b.life);
      }
      if (m.phase === 'serve' && o.meterFor?.includes(m.server) && (!m.serving || YY.isMeterServer(m, m.server))) {
        this.drawServeStatus(ctx, m, o.serveLabel, !!o.labels?.[m.server]);
      }
      this.drawEmotes(ctx, m, dt);
      this.drawTexts(ctx, dt);

      // 屏幕空间
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.drawHitNotices(ctx, m, o, this.clubVision);
      if (o.dark) this.drawDark(ctx, m, o.dark);
      if (YY.SkillFX && m.ents) YY.SkillFX.screen(this, ctx, m, o, dt);
      if (m.env && m.env.wind) this.drawWind(ctx, m.env.wind, dt);
      if (v.drawFront && effects) v.drawFront(ctx, this, this.time, this.vst, dt);
      this.drawSpeedLines(ctx, dt);
      if(this.clubVision.glare>0){
        const side=this.clubVision.glareSide,net=this.screenPoint(0,0).x;
        const left=side?(this.mirror?-side:side)<0:false;
        const clip=side?(left?[0,0,net,this.H]:[net,0,this.W-net,this.H]):null;
        YY.SkillFX.prismGlare(ctx,this.clubVision.glare,this.W,this.H,clip);
      }
      YY.SkillFX?.clubScreen?.(ctx,m,o.labels?.[0]&&o.labels?.[1]?null:this.mirror?1:0,this.W,this.H);
      YY.SkillFX?.gateTimers(this,ctx,m);
      if (!o.noHud) {
        ctx.save();
        const hb = this.scoreboardBounds(), high = [s,...(m.ents||[]).filter(e=>e.k==='fake'||e.k==='dirty')].some(q=>{
          const pt=this.screenPoint(q.x,q.y);
          return pt.x>hb.x-22 && pt.x<hb.x+hb.w+22 && pt.y>0 && pt.y<hb.y+hb.h+22;
        });
        if (!this.clubVision.hidden && !o.dark && s.live && !s.hide && !(s.veil>0) && high) ctx.globalAlpha=.28;
        if (o.practice) this.drawPracticeHUD(ctx, o.practice, m, o);
        else this.drawScoreboard(ctx, m, o);
        ctx.restore();
      }
      if (this.titleIntro) {
        if (this.banner) this.banner.t += dt;
        this.drawTitleIntro(ctx, dt);
      } else this.drawBanner(ctx, dt);
      this.drawCutIn(ctx, dt, m);
      if (o.waitText) {
        const fs = clamp(Math.round(this.H * 0.032), 14, 24);
        const Y = this.H * 0.5;
        ctx.fillStyle = 'rgba(6,8,24,0.78)';
        ctx.fillRect(0, Y - fs * 1.6, this.W, fs * 3.2);
        ctx.font = canvasFont(fs, 'bold');
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd23f';
        const dots = '.'.repeat(1 + (Math.floor(this.time * 2) % 3));
        ctx.fillText(o.waitText.replace(/…$/, dots), this.W / 2, Y);
      }
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(${this.flashCol},${this.flash})`;
        ctx.fillRect(0, 0, this.W, this.H);
        this.flash = Math.max(0, this.flash - dt * 3);
      }
      if (o.overlayText) {
        const fs = Math.round(Math.max(12, this.H * 0.022) * this.hudK);
        ctx.font = canvasFont(fs, 'bold');
        const tw = ctx.measureText(o.overlayText).width;
        const y = this.H - (this.touch ? this.H * 0.21 : 12) - fs - 10;
        ctx.fillStyle = 'rgba(6,8,24,0.6)'; rr(ctx, this.W / 2 - tw / 2 - 14, y, tw + 28, fs + 12, (fs + 12) / 2); ctx.fill();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(o.overlayText, this.W / 2, y + (fs + 12) / 2);
      }
      if (!o.dark) {
        if(!this.clubVision.hidden){ctx.save();if(this.clubVision.ghost)ctx.globalAlpha*=.24;this.drawHighShuttle(ctx,m);ctx.restore();}
        // 镜像假球同样优先显示，不能用 HUD 遮挡泄露哪只是真球。
        for(const e of m.ents||[]) if(e.k==='fake'||e.k==='dirty') this.drawHighShuttle(ctx,m,
          {...e,live:true,held:false,shot:e.kind||s.shot,speed:Math.hypot(e.vx,e.vy)},this.fakeTrails?.[e.id]||[]);
      }
    }
  }

  /** 击球震动强度：重杀 / 扑球最重，发力球与平抽中等，吊、搓、放网只轻点一下 */
  YY.hitWeight = (e) => {
    if (!e || e.feed) return null;
    if(e.impactForce!=null){
      if(e.q<.4||e.dirty)return 'light';
      if(e.impactForce>=.65&&['smash','kill','halfsmash'].includes(e.shot))return 'heavy';
      if(e.shot==='drive'&&e.impactForce>=.80&&e.q>=.85)return 'heavy';
      if(['drop','slice','net','tumble','block'].includes(e.shot))return 'light';
      return e.impactForce>=.35?'medium':'light';
    }
    if(e.serve||e.dirty)return 'light';
    if(e.jumpPower3D!=null&&e.q<.60)return e.q<.4?'light':'medium';
    if (e.shot === 'smash' || e.shot === 'kill') return 'heavy';
    if (e.shot === 'halfsmash' || e.shot === 'drive' || e.shot === 'push' || e.q >= 0.85) return 'medium';
    return 'light';
  };
  YY.Renderer = Renderer;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
