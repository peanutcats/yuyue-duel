'use strict';
const { Input, HumanCtrl } = require('./input');
const UI = require('./ui');
const Network = require('./network');
const createPrediction = require('./prediction');
const {NativeViewport}=require('./native-viewport');
const CloudAccount = require('./account');
const createRecommend = require('./recommend');
const createHighlightReplay = require('./highlight-replay');
const PAGE_FPS = 30, IDLE_FPS = 15;
const INPUT_HEARTBEAT = 250, AUDIO_INTERVAL = 1000 / 30, NETWORK_INTERVAL = 100;
const STATIC_SCREENS = new Set(['settings', 'message', 'pause', 'help', 'result', 'announcement', 'groupInvite']);
const SCENE_SCREENS = new Set([null, 'menu', 'courtGuide', 'controlEditor', 'dialog', 'inspect']);
const ONLINE_NAMES = ['红方', '蓝方'];
const AI_3D_LEVEL_NAMES = { easy: '轻松', normal: '认真', hard: '高手', nightmare: '噩梦' };
const NOTICE_DAY_KEY = 'yuyue.announcement.mutedDay';
const noticeDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const inviteCode = room => {
  const code = String(room || '').toUpperCase();
  return /^[A-Z2-9]{4}$/.test(code) ? code : null;
};

function communityErrorHint(name, error, inDevTools) {
  const code=Number(error?.errCode);
  if(code===-3 && (inDevTools || /developer tools/i.test(error?.errMsg)))
    return '请点开发者工具「预览」，用手机微信扫码打开'+name;
  switch(code){
    case -1: return name+'链接无效（-1）';
    case -2: return '请升级微信后再打开'+name+'（-2）';
    case -3: return '当前设备暂不支持'+name+'（-3）';
    case -6: return '网络连接失败，请检查网络后重试（-6）';
    case -7: return '打开过于频繁，请稍后重试（-7）';
    case -8: return name+'链接与当前小游戏版本不匹配（-8）';
    default: return '暂时无法打开'+name+'，请稍后重试'+(code<0?'（'+code+'）':'');
  }
}

module.exports = function createApp(YY, platform, canvas, config) {
  const P = platform, A = YY.Audio;
  const webHome = app => P.web && app.screen === 'menu' && !app.inGame();
  const account = new CloudAccount(YY, P, config, P.web?.accountOptions);
  P.web?.prepareAccount(account);
  const app = {
    account,
    P,
    serveMeterFor: [0],
    mode: 'attract', screen: 'menu', match: null, practice: null, story: null,
    ais: [], ctrlFor: [null, null], paused: false, epoch: 0, elapsed: 0,
    deferred: [], acc: 0, tickN: 0, resultShown: false, level: 'normal', drill: 'receive',
    settings: Object.assign({ target: 7, music: true, courtMode: '2d', sound: true, voice: false, hint: true, skills: true, haptics: true, highlightReplay: true, venue: 'random', moveCtrl: 'pad' }, P.read('yuyue.settings', {})),
    init() {
      this.settings.matchFps = P.web && this.settings.matchFps == null ? 60 : YY.matchFrameRate(this.settings.matchFps);
      account.getSettings = () => this.settings;
      if(!P.web){
        this.nativeViewport=new NativeViewport(P);
        P.viewport=()=>this.nativeViewport.current;
      }
      const viewport=this.nativeViewport?.current||P.viewport();
      this.R = new YY.Renderer(canvas, { ...viewport, touch: !P.web?.usesKeyboard() }, config);
      this.R.hudK = 1.3; this.R.autoQuality = false;
      if (P.web && this.R.touch) this.R.reducedEffects = true;
      require('./motion')(YY, this);
      this.ui = new UI(YY, this, P); this.syncHudBounds();
      P.toast=message=>this.ui.notify(message);
      this.R.hudAvoid = () => this.ui.controlRects();
      this.R.hudHeaderAvoid = () => this.ui.headerControlRects();
      this.R.hudSideAvoid = () => this.ui.courtControlRects();
      this.highlight = createHighlightReplay(YY);
      this.input = new Input(P.wx, {
        point: (x, y) => this.ui.point(x, y), playing: () => this.inGame() && !this.screen && !this.ui.activeDialog && !this.paused && !P.hidden() && !this.ui.isPortrait && !this.highlight?.isPlaying(),
        changed: () => { if (this.isOnline() && !this.screen && !P.hidden()) this.sendInput(); },
        gesture: () => { A.init(); A.retryMusicOnTouch(); }, feedback: action => {
          const stroke = ['clear','drop','smash'].includes(action);
          if (this.settings.haptics && !stroke) P.vibrate();
        },
        pause: () => this.togglePause(),
        bookSwipe:YY.bookSwipe, courtSwipe: YY.courtSwipe,
        courtStick: YY.courtStick,
        keyBinding: P.web?.keyBinding, keyAimDirection: P.web?.keyAimDirection, now: P.now,
        storyKey: (e,down) => {
          const code=e.code||e.key;
          if(down&&!e.repeat&&this.highlight?.isPlaying()){this.highlight.skip(this);return true;}
          if(this.ui.activeDialog){
            if(down&&!e.repeat&&code==='Escape')this.ui.closeDialog();
            return true;
          }
          if(this.screen==='minigame')return this.storyGame?.key(code,down);
          if(!down||this.screen!=='dialog')return false;
          const actions={Enter:'dlgAdvance',Space:'dlgAdvance',ArrowLeft:'dlgBack',Escape:'quit'};
          const action=actions[code];if(!action)return false;
          if(!e.repeat)this[action]();return true;
        },
        uiFirst: p => this.ui.courtOverlayHit(p) || this.ui.storyOverlayHit?.(p) || this.ui.academyOverlayHit?.(p),
        actionAllowed: (player, action) => this.courtActionAllowed(player, action),
        tapStroke: player => this.serveControlPlayer() === player,
        serveAt: (player, action) => this.serveInputTime(player, action),
        start: (id, p) => { if (this.highlight?.isPlaying()) { this.highlight.skip(this); return; } this.ui.touchStart(id, p); }, move: (id, p) => this.ui.touchMove(id, p), end: (id, p, cancelled) => this.ui.touchEnd(id, p, cancelled), cancel: () => this.ui.cancel(),
      });
      YY.Input = this.input;
      this.net = new Network(P, config);
      if (account.enabled) this.net.getSession = async () => {
        const token = await (P.web ? P.web.session(account) : account.authToken()), request = this.net.request;
        if (request && ['create','join'].includes(request.t)) Object.assign(request, { char:this.myChar(), kit:YY.Profile.kit(this.myChar()), gear:YY.Profile.gear(this.myChar()), title:YY.AIChallenge?.equipped()?.id||null });
        return token;
      };
      this.Prediction = createPrediction(YY, this.net);
      this.net.onStart = d => this.startOnline(d);
      this.net.onMessage = d => this.serverMessage(d);
      this.net.onStatus = message => { this.lobbyStatus = message; this.requestDraw(); };
      this.net.onEnd = message => { const back = this.screen === 'matching' || this.roomState?.kind === 'matchmaking' ? 'matchmaking' : 'friend'; this.roomState = null; this.startAttract(); this.message('连接已结束', message, back); };
      A.enabled = this.settings.sound !== false;
      A.musicEnabled = this.settings.music !== false;
      A.init();
      this.trainCfg = YY.cleanTrain(this.settings.train || { char: this.myChar() });
      this.quick = this.cleanQuick(this.settings.quick);
      account.canApply = () => this.mode === 'attract' && !this.story;
      account.onUserChange = () => { this.ui?.syncUserInfoButton?.(); this.requestDraw(); };
      account.onApply = save => {
        this.settings = { ...save.settings }; this.trainCfg = YY.cleanTrain(this.settings.train || { char: this.myChar() }); this.quick = this.cleanQuick(this.settings.quick);
        A.enabled = this.settings.sound; this.ui.savedControls = require('./control-layout').clean(save.controls); this.ui.layoutControls();
        this.storyChap = this.teamPeek = this.codexSel = null;
        this.requestDraw();
      };
      this.startAttract(); this.show('menu');
      P.wx.onHide(() => this.hide());
      P.wx.onShow(options => this.wake(options));
      P.wx.onWindowResize?.(event => this.resizeWindow(event));
      this.onOrientation=()=>{if(this.running&&!P.hidden())this.nativeViewport?.mark('orientation',P.now());};
      if(this.nativeViewport)P.wx.onDeviceOrientationChange?.(this.onOrientation);
      P.wx.onMemoryWarning?.(() => this.releaseCaches());
      P.wx.onNetworkStatusChange?.(event => { if (!event.isConnected && this.isOnline()) this.lobbyStatus = '网络已断开，正在等待恢复'; });
      P.wx.showShareMenu?.({ menus: ['shareAppMessage'] });
      P.wx.onShareAppMessage?.(() => { this.beginShare(); const code = this.net.roomKind === 'matchmaking' ? null : this.net.code; return { title: code ? `羽跃对决｜房间 ${code}，等你来挑战` : config.shareTitle, query: code ? `room=${code}` : '', imageUrl: 'assets/images/icon.png' }; });
      this.last = P.now();
      const launch = P.wx.getLaunchOptionsSync?.();
      if (!P.web) this.mutedAnnouncementDay = P.getStorage(NOTICE_DAY_KEY);
      this.onboardingPending = !this.invite(launch?.query?.room);
      if (P.web?.legacyInvite) this.message('请使用新邀请链接', '请让好友在「联机对决」重新创建房间并发送邀请。', 'friend');
      else {
        this.offerAnnouncement();
        this.offerOnboarding();
      }
      this.running = true;
      this.onFrame = () => this.frame();
      if (!P.web) {
        this.recommend = createRecommend(P, config.communityLinks?.recommend, {
          isDevTools: () => this.nativeViewport?.host === 'devtools',
          formatError: (err, dev) => communityErrorHint('推荐评价', err, dev),
          beforeShow: () => this.beginShare(),
          shouldAbort: () => !this.running,
          onStateChange: (recommended, { changed }) => {
            if (recommended && changed) P.toast('感谢你的推荐与支持！');
            this.requestDraw();
          },
        });
        this.recommend.preload();
      }
      if (account.enabled && (P.web ? account.token : account.user)) account.sync().catch(() => {});
      this.frame();
      return this;
    },
    defer(fn, ms) { this.deferred.push({ fn, at: this.elapsed + ms / 1000, epoch: this.epoch }); },
    requestDraw() { this.nextDrawAt = null; },
    lowerQuality(allowRetry = false) {
      this.canRestoreDensity=allowRetry&&!this.densityRetried&&!this.memoryLimited;
      this.smoothTime=0;
      if (!this.R.quality) return;
      this.R.quality = 0;
      this.R.reducedEffects = true;
      this.R.maxPixelRatio = config.lowPixelRatio;
      this.R.maxLayerPixelRatio = config.lowLayerPixelRatio;
      if (!P.hidden()) this.R.resize();
    },
    releaseCaches() {
      this.memoryLimited=true;
      this.lowerQuality();
      this.R.releaseSceneCaches();
      this.R.portraitCache.clear();
      this.ui.releaseCaches();
      YY.PlayerIdentity?.clear();
      YY.CharacterSprites?.clear();
      A.releaseCache();
      this.requestDraw();
    },
    syncHudBounds(){this.R.hudSafe=this.ui.originX;this.R.hudRight=this.ui.originX+this.ui.capL*this.ui.scale;this.R.hudTop=Math.max(8,this.ui.originY+5);},
    show(screen) {
      if(this.communityPage && screen!==this.screen)this.closeCommunity();
      if(screen!==this.screen)this.recommend?.cancel();
      if(screen==='result'||screen==='clear')this.recommend?.preload();
      if(screen!=='tournament')this.cupReveal=null;
      if (this.guideCue && screen !== this.screen) this.endGuideCue();
      if(screen!=='account'&&this.ui)this.ui.progressChoice=null;
      // Remember the actual route into browsing pages, including nested details.
      const pages = ['menu','announcement','groupInvite','courtGuide','settings','account','journal','story','battle','tournament','leaderboard','cupBoard','cupCabinet','cupBuild','cupStarterSkill','cupCodex','ai','practice','drills','academy','collection','team','gear','codex','help','friend','duo','join','matchmaking','challenges','controlsGuide','matchSettings','message'];
      if (pages.includes(screen)) {
        const trail = this.pageTrail || (this.pageTrail = []), at = trail.indexOf(screen);
        if (screen === 'menu') this.pageTrail = ['menu'];
        else if (at >= 0) trail.splice(at + 1);
        else trail.push(screen);
      }
      if(screen!=='dialog') A.stopVoice?.();
      this.input?.releaseAll(); this.screen = screen; this.ui?.reset();
      if (screen !== 'controlEditor' && this.ui) this.ui.editor = null;
      if (screen === 'story' && !this.storyChap) this.storyChap=this.storyMapChapter().id;
      if (screen === 'team') {
        this.teamPeek = this.teamPeek || YY.Profile.sel.char;
        const index = YY.CHARS.findIndex(c => c.id === this.teamPeek);
        YY.CharacterSprites?.load(this.teamPeek, ['portrait']);
        YY.CharacterSprites?.load(YY.CHARS[(index + 1) % YY.CHARS.length].id, ['portrait']);
      }
      if (screen === 'codex') this.codexSel = this.codexSel || YY.Profile.d.cards[0];
      if (screen === 'practice') { this.trainDraft = { ...this.trainCfg }; this.trainCourt = YY.cleanCourtMode(this.settings.courtMode); }
      if (screen === 'ai') this.quickFix();
      this.ui?.syncUserInfoButton?.();
      account.applyPending();
    },
    back(fallback = 'menu') {
      const trail = this.pageTrail || [], at = trail.lastIndexOf(this.screen);
      this.show(at > 0 ? trail[at - 1] : fallback);
    },
    offerAnnouncement() {
      if (!P.web && this.screen === 'menu' && !this.guideCue && !this.ui.activeDialog && !this.announcementMuted()) this.show('announcement');
    },
    announcementMuted() { return this.mutedAnnouncementDay === noticeDay(); },
    toggleAnnouncementDay() {
      const day = this.announcementMuted() ? '' : noticeDay();
      if (P.setStorage(NOTICE_DAY_KEY, day)) this.mutedAnnouncementDay = day;
      this.requestDraw();
    },
    closeAnnouncement() {
      this.back();
      this.offerOnboarding();
    },
    // ---------- 训练场 ----------
    saveTrain(cfg) { this.trainCfg = YY.cleanTrain(cfg); this.settings.train = this.trainCfg; this.saveSettings(); return this.trainCfg; },
    /** 训练场设置的改动：开训前直接保存；对局中先记在草稿里，点「应用」才生效 */
    setTrain(key, value) {
      const d = this.trainDraft || (this.trainDraft = { ...this.trainCfg }); d[key] = value;
      if (this.screen === 'practice') this.saveTrain(d);
    },
    trainCycle(direction) {
      const ids = YY.CHARS.map(c => c.id), d = this.trainDraft || this.trainCfg, at = Math.max(0, ids.indexOf(d.char));
      this.setTrain('char', ids[(at + direction + ids.length) % ids.length]);
    },
    openSpatialTraining() { this.show('practice'); this.trainCourt = '3d'; },
    startTrainingFromSetup() { this.startTraining(this.saveTrain(this.trainDraft || this.trainCfg), { courtMode: this.trainCourt }); },
    canTrySkill() {
      return !this.inGame() && !['lobby', 'matching'].includes(this.screen)
        && !(this.screen === 'matchSettings' && this.matchSettingsBack === 'lobby');
    },
    trySkill(id, mode, returnTo, recipeKey) {
      if (!this.canTrySkill() || !YY.SKILLS[id]) return;
      mode = YY.cleanCourtMode(mode);
      const guide = YY.skillGuide(id);
      if (!guide) return;
      const c = YY.char(guide.owner), kit = YY.SKILLS[id].passive ? YY.Profile.kit(c.id) : [id, ...c.acts.filter(k => k !== id)].slice(0, 2);
      const back = returnTo || this.screen || 'practice';
      const browse = { scroll: { ...this.ui.scroll }, picker: this.ui.picker,
        characterPicker: this.ui.characterPicker, galleryPanel: this.ui.galleryPanel };
      this.startSkillTrial({ id, mode, back, browse, char: c.id, kit, ...(id==='luchao'&&YY.BOTANY_RECIPES[recipeKey]?{recipeKey}:{}) },
        { char: c.id, type: 'clear', depth: 'mid', lane: 'body', speed: 'slow', gap: 'slow', skills: true, freeEnergy: true, freeStamina: true, hint: true });
      this.R.showBanner('技能研习 · ' + YY.SKILLS[id].name, YY.plainText(YY.skillDescription(id, mode).desc), '#5fd4ff', 4);
    },
    startSkillTrial(trial, cfg) {
      this.startTraining(cfg, { kit: trial.kit, courtMode: trial.mode, transient: true });
      this.skillTrial = trial;
      if(trial.recipeKey)this.match.players[0].cnt.garden.notes=[...trial.recipeKey];
    },
    returnSkillGuide() {
      const trial = this.skillTrial;
      if (!trial) return;
      this.startAttract(); this.show(trial.back);
      Object.assign(this.ui, trial.browse);
      this.ui.openSkillInfo(trial.id); this.ui.info.mode = trial.mode;
      if(trial.recipeKey)Object.assign(this.ui.info,{tab:'botany',recipeKey:trial.recipeKey});
    },
    isTraining() { return this.mode === 'practice' && this.practice instanceof YY.Training; },
    openTrainer() {
      if (!this.isTraining() || (this.screen && this.screen !== 'pause')) return;
      this.input.releaseAll(); this.paused = true; this.trainDraft = { ...this.practice.cfg };
      this.trialKitDraft = this.skillTrial ? { char: this.skillTrial.char, kit: this.skillTrial.kit.slice() } : null;
      this.show('trainer');
    },
    closeTrainer() { if (this.screen !== 'trainer') return; this.paused = false; this.show(null); this.last = P.now(); this.acc = 0; },
    /** 应用训练设置：换角色、换技能或开关技能需要重新入场，其余（发球机、能量体力、提示）即时生效 */
    applyTrainer() {
      const d = YY.cleanTrain(this.trainDraft), cur = this.practice?.cfg, p = this.match?.players[0];
      const trial = this.skillTrial, kit = trial ? this.trainKit(d.char) : YY.Profile.kit(d.char);
      const kitNow = p?.kit ? p.kit.act.join() : '', kitWant = d.skills ? kit.join() : '';
      if (!trial) this.saveTrain(d);
      if (!this.isTraining() || !cur || d.char !== cur.char || d.skills !== cur.skills || kitNow !== kitWant) {
        if (trial) this.startSkillTrial({ ...trial, char: d.char, kit }, d);
        else this.startTraining(d, { courtMode: this.match?.courtMode });
        return;
      }
      this.practice.setCfg(d); this.closeTrainer(); P.toast(trial ? '本次试招设置已应用' : '发球机设置已保存');
    },
    trainKit(char) {
      if (this.trialKitDraft?.char === char) return this.trialKitDraft.kit;
      return this.skillTrial?.char === char ? this.skillTrial.kit : YY.Profile.kit(char);
    },
    // ---------- 快速对战：自选双方角色与技能 ----------
    cleanQuick(q) {
      q = q && typeof q === 'object' ? q : {};
      const opp = YY.CHARS.some(c => c.id === q.opp) ? q.opp : 'random';
      const kit = opp !== 'random' && Array.isArray(q.kit) ? YY.skillSet(opp, q.kit).act : null;
      return { level: YY.AI_LEVELS[q.level] ? q.level : 'normal', opp, kit };
    },
    saveQuick() { this.quick = this.cleanQuick(this.quick); this.settings.quick = this.quick; this.saveSettings(); },
    /** 对手不能与自己同一角色 */
    quickFix() { if (this.quick.opp === this.myChar()) { this.quick.opp = 'random'; this.quick.kit = null; } },
    quickOwned() { return YY.CHARS.map(c => c.id); },
    quickCycleMe(direction) {
      const owned = this.quickOwned(), at = Math.max(0, owned.indexOf(this.myChar()));
      YY.Profile.choose('char', owned[(at + direction + owned.length) % owned.length]);
      this.quickFix(); this.saveQuick();
    },
    quickCycleOpp(direction) {
      const ids = ['random', ...YY.CHARS.map(c => c.id).filter(id => id !== this.myChar())];
      const at = Math.max(0, ids.indexOf(this.quick.opp));
      this.quick.opp = ids[(at + direction + ids.length) % ids.length]; this.quick.kit = null; this.saveQuick();
    },
    startQuick() {
      this.saveQuick();
      this.startAI(this.quick.level, { opp: this.quick.opp, kit: this.quick.kit });
      this.aiMatchBack = 'ai';
    },
    aiLevelName(level, courtMode) {
      const name = courtMode === '3d' ? AI_3D_LEVEL_NAMES[level] : this.ai2dTiers[level]?.name;
      return name || YY.AI_LEVELS[level]?.name;
    },
    hitHaptic(type) { if (type && this.settings.haptics) P.vibrate(type); },
    /** 打开器械库：cat 为要定位的分类（球拍/球线/磅数/球鞋），back 为返回页，char 为要搭配的角色（默认出战角色） */
    openArmory(cat, back = 'menu', char = null) {
      if (['lobby','matching'].includes(back)) return this.ui.chooseRoomSkill(this.net.player,0,cat||'racket');
      this.gearCat = cat || (this.gearCat==='skill'?'racket':this.gearCat) || 'racket';
      this.gearBack = back;
      this.gearChar = YY.CHARS.some(c=>c.id===char) ? char : this.myChar();
      this.gearPick = {};
      this.show('gear');
    },
    gearCycleChar(d) {
      const ids=YY.CHARS.map(c=>c.id), at=ids.indexOf(this.gearChar||this.myChar());
      this.gearChar=ids[(at+d+ids.length)%ids.length];
      this.gearPick = {};
      this.ui.scroll.glist = this.ui.scroll['gear-description'] = this.ui.scroll['gear-trait'] = 0;
    },
    roomGearOn() { return (this.net.features || []).includes('gear-v1'); },
    message(title, text, back = 'menu') { this.messageData = { title, text, back }; this.show('message'); },
    saveSettings() {
      P.write('yuyue.settings', this.settings);
      A.enabled = this.settings.sound !== false;
      A.musicEnabled = this.settings.music !== false;
      if (this.inGame()) A.prepareContacts();
      this.requestDraw();
    },
    /** 移动操作方案：'pad' 左右方向键 / 'stick' 浮动摇杆 */
    setMoveCtrl(v) {
      this.settings.moveCtrl = v === 'stick' ? 'stick' : 'pad'; this.saveSettings();
      this.input.releaseAll(); this.ui.layoutControls(); if (this.ui.editor) this.ui.refreshControlEditor();
    },
    setCourtMode(mode) { this.settings.courtMode = YY.cleanCourtMode(mode); this.saveSettings(); },
    toggleCourtCamera() { this.settings.courtCamera = this.settings.courtCamera === 'wide' ? 'follow' : 'wide'; this.saveSettings(); },
    spatialSwipe() { return !this.isOnline() || this.net.features.includes('court3d-swipe-v1'); },
    setupCourtControls() {
      const spatial = (this.isOnline() ? this.onlineRules?.courtMode : this.match?.courtMode) === '3d';
      const mirror = this.isOnline() && this.playerIndex === 1;
      this.input.ctrls.forEach((c, i) => {
        const idx = this.isOnline() ? this.playerIndex : i;
        c.court3D = spatial; c.screenSign = mirror ? -1 : 1; c.depthSign = (idx ? -1 : 1) * c.screenSign;
        c.sharedCourt = this.mode === 'local'; c.courtAxes = YY.courtAxes; c.touchY = 0;
      });
    },
    setVenueSetting(id) { this.settings.venue = id; this.saveSettings(); if (YY.VENUES[id]) this.R.setVenue(id); },
    pickVenue() { const ids = YY.VENUE_IDS; return YY.VENUES[this.settings.venue] ? this.settings.venue : ids[Math.floor(Math.random() * ids.length)]; },
    inGame() { return this.mode !== 'attract'; },
    isOnline() { return this.mode === 'online'; },
    isMe(i) { return this.mode === 'local' || i === (this.isOnline() ? this.playerIndex : 0); },
    serveControlPlayer() {
      if (!this.inGame()) return null;
      const online = this.isOnline(), m = online ? this.view : this.match;
      if (online && !this.predictor?.state) return null;
      const seat = online ? this.playerIndex : this.mode === 'local' ? m?.server : 0;
      return YY.isMeterServer(m, seat) ? (online ? 0 : seat) : null;
    },
    courtActionAllowed(player, action) {
      const online = this.isOnline(), m = online ? this.view : this.match;
      const seat = online ? this.playerIndex : player;
      if (action === 'jump') return !YY.serveJumpLocked(m, seat);
      if (!YY.SERVE_STROKES.includes(action) || this.serveControlPlayer() !== player) return true;
      if (!online) return !m.serving;
      const state = this.predictor.state;
      return state.ph === 'serve' && state.sv === seat && !state.sg && !state.wait && this.net.reconnectRemaining() == null;
    },
    serveInputTime(player, action) {
      if (YY.SERVE_STROKES.includes(action) && this.serveControlPlayer() === player) {
        return (this.isOnline() ? this.view : this.match).serveT;
      }
    },
    playerName(i, m) { return this.isOnline() ? (i === this.playerIndex ? '你' : this.onlineIdentities?.[i]?.nickname || (this.net.roomKind === 'matchmaking' ? '对手' : '好友')) : m.names[i]; },
    reset() {
      A.resetSkillCues();
      this.epoch++; this.deferred = []; this.acc = 0; this.elapsed = 0;
      this.ais = []; this.ctrlFor = [null, null]; this.practice = null; this.view = null;
      this.paused = false; this.resultShown = false; this.result = null; this.storyDark = null;
      this.emotePanel = null; this.emoteLog = [[], []];
      this.aiSticker={pending:null,last:-20};
      this.aiMatchBack = null;
      this.skillTrial=null;this.trialKitDraft=null;
      this.R.mirror = false; this.R.clearFx(); this.input.setCtrls([]);
      this.highlight?.reset();
      this.last = P.now();
    },
    enterGame(venue) {
      const spatial = (this.isOnline() ? this.onlineRules?.courtMode : this.match?.courtMode) === '3d';
      const looks = this.isOnline() ? this.onlineChars : this.match?.looks;
      for (const look of looks || []) {
        const kinds = spatial && YY.CharacterSprites?.info(look)?.hair ? ['rig', 'avatar', 'hair'] : ['rig', 'avatar'];
        YY.CharacterSprites?.load(look, kinds);
      }
      this.show(null); this.R.setVenue(venue || this.pickVenue());
      this.setupCourtControls(); this.started = P.now(); this.startedAt=Date.now(); this.ui.layoutControls();
      A.prepareContacts();
      if(!spatial&&(this.isOnline()?this.onlineSkills():this.match?.skillsOn)){
        const kits=this.isOnline()?this.onlineChars.map(id=>YY.char(id).acts):
          this.match?.players.map(p=>[p.passive,...(p.kit?.act||[])])||[];
        A.prepareSkills(kits.flat());
      }
    },
    startAttract(venue) {
      this.reset(); this.mode = 'attract';
      this.match = new YY.Match({ names: YY.LOOKS.map(l => l.name), firstServer: 0 });
      this.ais = [new YY.AI(this.match, 0, 'hard'), new YY.AI(this.match, 1, 'normal')];
      this.R.setVenue(venue || this.pickVenue());
    },
    soloCtrl(netRight, skill) {
      const c = new HumanCtrl(netRight); this.input.setCtrls([c], 'solo', skill); return c;
    },
    /** 同屏对战的两名角色：默认 P1 用当前出战角色，P2 用另一名已解锁角色 */
    duoChars() {
      const owned = YY.CHARS.map(c => c.id);
      let [a, b] = this.duoPick || [];
      if (!owned.includes(a)) a = owned.includes(YY.Profile.sel.char) ? YY.Profile.sel.char : owned[0];
      if (!owned.includes(b) || b === a) b = owned.find(id => id !== a) || a;
      this.duoPick = [a, b]; return { owned, pick: this.duoPick };
    },
    duoCycle(i, d) {
      const { owned, pick } = this.duoChars();
      let k = owned.indexOf(pick[i]);
      do { k = (k + d + owned.length) % owned.length; } while (owned.length > 2 && owned[k] === pick[1 - i]);
      pick[i] = owned[k];
    },
    startLocal() {
      const { pick } = this.duoChars(), skills = this.settings.skills;
      this.reset(); this.mode = 'local';
      const looks = pick.map(id => YY.lookOf(id));
      const kits = pick.map(id => YY.skillSet(id, YY.Profile.kit(id)));
      const gears = pick.map(id => YY.Profile.gear(id)), stats = gears.map((g,i) => YY.duelStats(pick[i],g));
      this.match = YY.createMatch({ ...YY.matchFormat(this.settings.target), courtMode: this.settings.courtMode, serveMeterFor: [0, 1], names: ['1号 ' + looks[0].name, '2号 ' + looks[1].name], titles:[YY.AIChallenge?.equipped()?.id,null], firstServer: 0, looks, stats, gear: gears, skills: skills ? kits : null });
      this.ctrlFor = [new HumanCtrl(true), new HumanCtrl(false)];
      this.input.setCtrls(this.ctrlFor, 'duo', skills ? kits.map(k => k.act) : null); this.enterGame();
      this.R.showBanner(looks[0].name + ' 对战 ' + looks[1].name, '', '#ffd23f', 2.5);
    },
    quit() {
      if (this.skillTrial) return this.returnSkillGuide();
      const showInterstitial = this.screen === 'result' && this.result?.battle && !this.academyMatch && !this.cupVideoReward();
      A.storySilence?.();
      this.net.close(); this.roomState = null; const story = !!this.story || this.mode === 'story';
      const back = story ? 'story' : this.mode === 'practice' ? (this.drill === 'train' ? 'practice' : 'drills')
        : this.mode === 'ai' ? (this.aiMatchBack || 'battle') : this.mode === 'local' || this.mode === 'online' ? 'friend' : 'menu';
      const court = this.match?.courtMode;
      this.story = null; this.dlg = null; this.quiz = null;
      this.storyGame?.cancel();this.storyGame=null;this.activity=null;
      this.startAttract(); this.show(back);
      if (back === 'practice') this.trainCourt = YY.cleanCourtMode(court);
      if (showInterstitial) P.resultAd?.show();
    },
    exitMiniGame() {
      if(this.exitPending)return;
      if(typeof P.wx.exitMiniProgram!=='function')return P.toast('当前环境不支持退出，请使用右上角关闭按钮');
      // Keep the native exit call in the user's tap handler; never await network I/O.
      this.exitPending=true; this.requestDraw();
      const end=()=>{this.exitPending=false;this.requestDraw();};
      const failed=()=>{end();P.toast('暂时无法退出，请使用右上角关闭按钮');};
      try{
        this.input.releaseAll();YY.Profile.save();this.saveSettings();account.flush().catch(()=>{});
        P.wx.exitMiniProgram({fail:failed,complete:end});
      }catch(_){failed();}
    },
    restart() {
      if (this.match?.tournament && this.mode==='ai') {
        const {run,index}=this.match.tournament;
        if (index!==run.results.length || YY.Tournament.view(run).rank) return this.quit();
        return this.playTournamentRound();
      }
      if (this.isOnline() && this.net.roomKind === 'matchmaking') return this.startMatchmaking();
      if (this.isOnline()) { this.net.send({ t: 'rematch' }); if (this.result) this.result.note = '正在返回房间，换好角色后双方重新准备'; return; }
      if (this.mode === 'story') return this.stepRetry();
      if (this.mode === 'local') return this.startLocal();
      if (this.mode === 'practice') {
        if (this.skillTrial) return this.startSkillTrial(this.skillTrial, this.practice.cfg);
        return this.drill === 'train' ? this.startTraining(undefined, { courtMode: this.match?.courtMode }) : this.startPractice(this.drill);
      }
      const back = this.aiMatchBack;
      this.startAI(this.level);
      this.aiMatchBack = back;
    },
    // ---------- 对局互动表情（好友对局：在线房间、同屏对战） ----------
    /** 本局能否发表情：在线需服务器支持 emote-v1 */
    emoteOn() { return this.mode === 'ai' || this.mode === 'local' || (this.isOnline() && (this.net.features || []).includes('emote-v1') && !!this.view); },
    /** 发表情的一方：在线固定是自己，同屏按按钮所在的一侧 */
    emoteReady(who) { return YY.emoteAllowed(this.emoteLog[who] || [], P.now() / 1000); },
    toggleEmotes(who) {
      if (this.emotePanel?.who === who) { this.emotePanel = null; return; }
      const button = this.ui.emoteButtons().find(b => b.who === who);
      if (!button || !this.ui.emotePanelRect(button)) { P.toast('当前键位空间不足，调整键位后可发表情'); return; }
      this.emotePanel = { who, t: P.now() / 1000 };
    },
    sendEmote(id, who = this.isOnline() ? this.playerIndex : 0) {
      const e = YY.emote(id), t = P.now() / 1000; if (!e || !this.emoteOn()) return false;
      const log = this.emoteLog[who] = (this.emoteLog[who] || []).filter(x => t - x < YY.EMOTE_LIMIT.window);
      if (!YY.emoteAllowed(log, t)) { P.toast('表情发得太快啦，歇一下'); return false; }
      if(this.mode==='ai'&&who!==0)return false;
      log.push(t); this.emotePanel = null;
      if (this.isOnline()) this.net.send({ t: 'emote', e: id });
      this.showEmote(who, id);
      if(this.mode==='ai'){
        const replies={nice:'heart',haha:'haha',again:'again',oops:'again',tired:'milktea',cool:'nice',
          heart:'heart',shock:'cool',flower:'heart',milktea:'flower',bonk:'shock',banana:'haha'};
        this.queueAISticker(replies[id],true);
      }
      return true;
    },
    queueAISticker(id,reply=false){
      if(this.mode!=='ai'||!this.match||this.settings.emoteMute||!YY.emote(id))return;
      const social=this.aiSticker,time=this.match.time;
      if(!reply&&(social.pending||time-social.last<8))return;
      if(reply&&social.pending?.reply)return;
      const at=Math.max(time+(reply?.85:.42),social.last+(reply?2.8:8));
      social.pending={id,at,until:time+(reply?4:2),reply};
    },
    updateAISticker(m){
      const social=this.aiSticker,q=social?.pending;
      if(!q)return;
      if(this.mode!=='ai'||this.settings.emoteMute||m.time>q.until){social.pending=null;return;}
      if(m.time<q.at||this.screen||this.paused||!this.emoteReady(1))return;
      const t=P.now()/1000;
      this.emoteLog[1]=this.emoteLog[1].filter(at=>t-at<YY.EMOTE_LIMIT.window);
      this.emoteLog[1].push(t);social.last=m.time;social.pending=null;this.showEmote(1,q.id);
    },
    showEmote(who, id) {
      const e = YY.emote(id); if (!e) return;
      this.R.emote?.({ p: who, id }); A.play?.(e.sfx || 'emote-pop', .7);
    },
    toggleEmoteMute() { this.settings.emoteMute = !this.settings.emoteMute; if(this.settings.emoteMute&&this.aiSticker)this.aiSticker.pending=null; this.saveSettings(); P.toast(this.settings.emoteMute ? '已屏蔽对方表情' : '已显示对方表情'); },
    togglePause() {
      if (this.screen === 'trainer') return this.closeTrainer();
      if (!this.inGame() || (this.screen && this.screen !== 'pause' && this.screen !== 'help')) return;
      this.paused = !this.paused;
      this.show(this.paused ? 'pause' : null);
      if (this.isOnline()) {
        this.net.active = !this.paused;
        if (this.paused) this.net.send({ t: 'away' });
        else { this.nextInputAt = 0; this.sendInput(); }
      }
      this.last = P.now(); this.acc = 0;
    },
    beginShare() {
      this.nativeViewport?.mark('share',P.now());
    },
    shareGame() {
      this.beginShare();
      P.share();
    },
    closeCommunity() {
      const page=this.communityPage;
      this.communityPage=null;
      this.openingCommunity=false;
      try { page?.destroy(); } catch (_) {}
    },
    isRecommended() {
      return !!this.recommend?.isRecommended();
    },
    async openRecommend() {
      if (!this.recommend) return false;
      this.closeCommunity();
      return this.recommend.show();
    },
    async openCommunity(kind) {
      if (kind === 'recommend' && this.recommend) return this.openRecommend();
      if(this.openingCommunity || !config.communityLinks?.[kind]) return;
      const name=kind==='club'?'游戏圈':'游戏推荐', inDevTools=this.nativeViewport?.host==='devtools';
      if(!P.wx.createPageManager) return P.toast(communityErrorHint(name,{errCode:inDevTools?-3:-2},inDevTools));
      this.closeCommunity();
      let page, stage='createPageManager';
      try {
        page=P.wx.createPageManager();
        this.communityPage=page;
        this.openingCommunity=true;
        page.on?.('destroy',()=>{
          if(this.communityPage===page){this.communityPage=null;this.openingCommunity=false;}
        });
        stage='load';
        await page.load({openlink:config.communityLinks[kind]});
        if(this.communityPage!==page)return;
        if(P.hidden())return this.closeCommunity();
        this.beginShare();
        stage='show';
        await page.show();
      } catch(error) {
        if(page && this.communityPage!==page)return;
        this.closeCommunity();
        if(!this.running || /cancel/i.test(error?.errMsg||error?.message||''))return;
        console.warn('[微信开放页面]',name,stage,error?.errCode,error?.errMsg||error?.message||error,error?.errInfo);
        P.toast(communityErrorHint(name,error,inDevTools));
      } finally {
        if(this.communityPage===page)this.openingCommunity=false;
      }
    },
    shareRoom() {
      if (!P.web) this.beginShare();
      P.share(this.net.code);
    },
    hide() {
      this.recommend?.cancel();
      this.ui.stopDialogKeyboard();
      account.flush().catch(() => {}); this.ui.hideUserInfoButton?.();
      P.setHidden(true); this.input.releaseAll(); A.suspend(); this.acc = 0;
      if (this.raf != null) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.net.active = false; if (this.net.code || this.net.queueToken) this.net.send({ t: 'away' });
      if (this.inGame() && !this.screen) { this.paused = true; this.show('pause'); }
    },
    wake(options) {
      const reopened = P.hidden();
      const invited = inviteCode(options?.query?.room);
      if (invited) this.onboardingPending = false;
      P.setHidden(false); A.resume(); this.last = P.now(); this.acc = 0;
      this.lastDraw = this.lastAudio = this.nextAudioAt = this.nextNetworkAt = null;
      if(this.nativeViewport){
        const display=this.nativeViewport;
        display.mark('show',this.last);
        // Some clients recreate the native presentation surface but keep the
        // old JS width/height. Rebind both axes once, even when equal.
        const measured=display.sample(this.last);
        this.resize(measured||display.current,true);
        display.rebind=false;
      }else this.resize(P.web?.refreshViewport?.()||P.viewport());
      this.net.active = !this.paused; this.net.wake();
      if (account.user || account.token) account.sync().catch(() => {}); this.ui.syncUserInfoButton?.();
      if (this.net.code && !this.isOnline()) { this.net.active = true; this.net.ping(); }
      if (invited) this.invite(invited);
      else if (reopened) this.offerAnnouncement();
      if (this.running && this.raf == null) this.frame();
    },
    resize(viewport, rebind=false) {
      if(!viewport)viewport=this.nativeViewport
        ? this.nativeViewport.sample(P.now())||this.nativeViewport.current : P.viewport();
      this.input.releaseAll(); this.R.resize(viewport,rebind); this.ui.resize(viewport); this.syncHudBounds(); this.ui.layoutControls(); this.last = P.now(); this.acc = 0;
      this.nextDrawAt = null;
      this.ui.syncUserInfoButton?.();
      if (this.ui.isPortrait && this.inGame() && !this.screen && !this.paused) this.togglePause();
      this.offerOnboarding();
    },
    resizeWindow(event) {
      if(P.hidden()||!this.running)return;
      if(!this.nativeViewport)return this.resize();
      this.input.releaseAll();
      this.applyNativeViewport(P.now(),event);
    },
    applyNativeViewport(now,event){
      const display=this.nativeViewport,next=display.sample(now,event);
      if(next)this.resize(next,display.rebind);
      else if(display.rebind){
        this.R.syncCanvas(this.R.W,this.R.H,this.R.dpr,true);this.requestDraw();
      }
      display.rebind=false;
    },
    reconcileViewport(now) {
      const display=this.nativeViewport;
      if(display&&now>=display.next)this.applyNativeViewport(now);
      // Check the inexpensive Canvas properties separately from native window
      // queries. A host-side buffer reset can arrive without a resize event.
      if(now<(this.nextCanvasCheck||0))return;
      this.nextCanvasCheck=now+100;
      const r=this.R;
      if(r.syncCanvas(r.W,r.H,r.dpr))this.requestDraw();
    },
    invite(room) {
      room = inviteCode(room);
      if (!room || room === this.net.code) return false;
      const enter = () => { this.story = null; this.joinOnline(room); };
      if (this.inGame()) this.ui.openDialog({title:'加入好友房间？',body:'接受邀请后将离开当前对局，进入房间 '+room+'。',action:'加入房间',cancel:'留在本局',icon:'users',submit:enter}); else enter();
      return true;
    },
    storyDialogueLines(lines) {
      return lines.map(line => line[4]?.title === '教学·发球'
        ? [line[0], '发球前可以走位。看头顶力度条，按「吊球」发短球、「高远」发长球，或按「抽球」发平快球。指针越靠右，球发得越深。', ...line.slice(2)]
        : line);
    },
    playQuiz(step) { this.quiz = { step, i: 0, right: 0, answered: false }; this.show('quiz'); },
    playPick(step) {
      this.quiz = { step: { qs: [{ q: step.q, o: step.o.map(o => o.label), a: step.o.findIndex(o => o.ok), exp: step.exp }], need: 0 }, i: 0, right: 0, answered: false, pick: step };
      this.show('quiz');
    },
    quizAnswer(index) {
      const q = this.quiz; if (!q || q.answered) return;
      const question = q.step.qs[q.i]; if (!question.o[index]) return;
      q.selected = index; q.answered = true; q.correct = index === question.a;
      if (q.correct) { q.right++; A.ready(); } else A.lose();
      if (q.pick) { const choice = q.pick.o[index]; this.story.ctx.pickOk = !!choice.ok; this.story.ctx.env = choice.env ? { ...choice.env } : null; this.rememberChoice(q.pick,index); }
      this.ui.reset();
    },
    quizNext() {
      const q = this.quiz; if (!q?.answered) return;
      if (q.pick) { this.quiz = null; return this.nextStep(); }
      if (q.i + 1 < q.step.qs.length) { q.i++; q.answered = false; this.ui.reset(); return; }
      const total = q.step.qs.length, win = q.right >= q.step.need;
      this.quiz = null;
      this.showStepResult({ win, stars: !win ? 0 : q.right === total ? 3 : q.right === total - 1 ? 2 : 1, main: `答对 ${q.right} / ${total} 题`, goals: [{ text: `答对 ${q.step.need} 题过关`, ok: win }, { text: '全部答对', ok: q.right === total }] });
    },
    showStepResult(result) { this.stepRes = result; this.paused = true; this.show('step'); },
    finishStage() {
      const s = this.story, p = YY.Profile;
      const stars = this.storyStageStars(); this.completeStorySave();
      if(s.difficulty!=='challenge')p.setStars(s.st.id, stars);
      const rewards = [];
      for (const [plural, kind] of [['chars', 'char'], ['gear', 'gear'], ['cards', 'card'], ['feats', 'feat']]) for (const id of s.st.rewards?.[plural] || []) {
        rewards.push({ kind, id, isNew: p.unlock(kind, id), name: kind === 'char' ? YY.charName(id) : kind === 'gear' ? YY.gear(id).name : kind === 'card' ? '图鉴 · ' + YY.card(id).title : '自定义磅数' });
      }
      const next = YY.STAGES[YY.STAGES.indexOf(s.st) + 1];
      this.clearNextId = next?.id; this.storyChap = next?.chapter.id || s.st.chapter.id;
      this.storyStagePick = next?.id || s.st.id;
      this.clearResult = { title: s.st.title, scene: s.st.chapter.scene, difficulty:s.difficulty||'story', stars, rewards };
      this.story = null; this.startAttract(s.st.chapter.venue); A.win(); this.show('clear');
    },
    showResult(m) {
      if (this.mode === 'ai' && m !== this.match) return;
      if (this.resultShown || !this.inGame()) return;
      if (this.highlight?.isActive()) {
        this.highlight.onDone = () => { if ((this.mode !== 'ai' || this.match === m) && !this.resultShown && this.inGame()) this.showResult(m); };
        return;
      }
      this.resultShown = true; const me = this.isOnline() ? this.playerIndex : 0;
      const order = this.isOnline() && me === 1 ? [1, 0] : [0, 1];
      const won = this.mode === 'local' || m.winner === me;
      this.result = { title: this.mode === 'local' ? m.names[m.winner] + ' 获胜' : won ? '胜利！' : '惜败', won, score: order.map(i => m.score[i]), names: order.map(i => this.playerName(i, m)), stats: order.map(i => m.stats?.[i] || {}), longest: m.longest, seconds: Math.round((P.now() - this.started) / 1000), note: this.tip(m.stats?.[me], m.stats?.[1 - me] || {}) };
      if(['ai','online','local'].includes(this.mode) || this.isOnline()) {
        const online=this.isOnline(),info=online?this.onlineInfo:null;
        const record=YY.battleRecord(m,{me,mode:online?'online':this.mode,kind:online?this.net.roomKind:m.tournament?'tournament':this.mode,chars:online?this.onlineChars:null,identities:online?this.onlineIdentities:null,
          info,startedAt:this.startedAt,seconds:this.result.seconds,target:online?this.onlineRules?.target:m.opt?.target,venue:this.R.venueId,level:online?'':this.level,opponent:this.playerName(1-me,m),endReason:online?this.matchEndReason:''});
        if(!m.battleRecorded&&(!online||this.battleRecordedId!==this.matchId)){
          YY.Profile.recordBattle(record);m.battleRecorded=true;if(online)this.battleRecordedId=this.matchId;
        }
        this.result.seconds=record.seconds;this.result.battle=record;
      }
      this.result.challenge = this.recordAIResult(m);
      if (won) A.win(); else A.lose(); this.paused = !this.isOnline(); this.show('result');
    },
    myChar() { const id = YY.Profile.sel.char; return YY.CHARS.some(c=>c.id===id) ? id : 'dingding'; },
    async startMatchmaking() {
      if (!this.net.configured()) return this.message('在线匹配暂未开放', '比赛服务暂不可用，请稍后再试。', 'matchmaking');
      const request = { t: 'queue_join', roomProtocol: 2, physicsVersion: YY.PHYSICS_VERSION, courtVersion: 2, serveMeter: true,
        courtMode: this.settings.courtMode, target: YY.matchFormat(this.settings.target).target, skills: this.settings.skills !== false };
      this.matchPreparedId = null; this.roomConfigPending=null;
      this.net.close(); this.roomState = null; this.onlineRules = null; this.story = null;
      this.startAttract(); this.show('matching'); const epoch = this.epoch;
      try { await this.net.connect(request); }
      catch (e) { if (this.epoch === epoch && this.screen === 'matching') { if(account.conflict)this.ui.openProgressChoice(()=>this.startMatchmaking());else this.message('匹配连接失败', e.message, 'matchmaking'); } }
    },
    cancelMatchmaking() { this.net.close(); this.roomState = null; this.startAttract(); this.show('matchmaking'); },
    async hostOnline() { return this.connectOnline({ t: 'create', target:YY.matchFormat(this.settings.target).target, courtMode:this.settings.courtMode, venue: 'random', char: this.myChar(), kit: YY.Profile.kit(this.myChar()), gear: YY.Profile.gear(this.myChar()), skills: this.settings.skills }); },
    async joinOnline(room) { if (!/^[A-Z2-9]{4}$/.test(room)) return P.toast('请输入 4 位房间码'); return this.connectOnline({ t: 'join', room, char: this.myChar(), kit: YY.Profile.kit(this.myChar()), gear: YY.Profile.gear(this.myChar()) }); },
    /** 房间里自己携带的技能：服务器确认的优先，否则用本机为该角色保存的组合 */
    roomKit(i) { const p = this.roomState?.players[i]; return p ? YY.skillSet(p.char, p.kit || (i === this.net.player ? YY.Profile.kit(p.char) : null)).act : []; },
    roomSaveLoadout(char, kit, gearChanges) {
      if (!this.ui.roomSelectionAvailable(char)) return;
      const change = {};
      if (kit && this.roomState.rules.skills) change.kit = YY.Profile.setKit(char, kit);
      if (gearChanges.length && this.roomGearOn()) {
        const confirmed = this.roomState.players[this.net.player].gear || YY.Profile.gear(char);
        change.gear = YY.cleanGear({...confirmed, ...Object.fromEntries(gearChanges)});
        for (const [field,value] of gearChanges) YY.Profile.setGear(char,field,value);
      }
      if (Object.keys(change).length) this.roomConfigure(change);
    },
    onlineSkills() { return !!this.onlineRules?.skills; },
    roomConfigure(change) {
      if(!this.roomState)return;
      const matching=this.roomState.kind==='matchmaking',requestId=(this.roomConfigSerial||0)+1;this.roomConfigSerial=requestId;
      if(matching)this.roomConfigPending=requestId;
      if(matching)this.roomConfigGeneration=this.net.generation;
      if(!this.net.send({t:'configure',requestId,matchId:this.net.matchId,configRevision:this.roomState.players[this.net.player]?.configRevision,revision:this.roomState.revision,...change}))this.roomConfigPending=null;
    },
    roomSetCharacter(id) {
      const me=this.roomState?.players[this.net.player];
      if(!me||me.char===id||!YY.CHARS.some(c=>c.id===id))return;
      this.roomConfigure({char:id,kit:YY.Profile.kit(id),...(this.roomGearOn()?{gear:YY.Profile.gear(id)}:{})});
    },
    roomCycle(direction) {
      const room = this.roomState, me = room?.players[this.net.player]; if (!me) return;
      // Friendly rooms lend everyone the same roster; story unlocks remain local.
      const ids = YY.CHARS.map(c => c.id), at = ids.indexOf(me.char), next = ids[(at + direction + ids.length) % ids.length];
      this.roomConfigure({ char: next, kit: YY.Profile.kit(next), ...(this.roomGearOn() ? { gear: YY.Profile.gear(next) } : {}) }); // 换角色时带上该角色的器械搭配
    },
    roomReady() {
      const room = this.roomState, me = room?.players[this.net.player]; if (!me) return;
      this.net.send({ t: 'ready', matchId: this.net.matchId, revision: room.revision, ready: !me.ready });
    },
    roomScore() {
      if (this.net.roomKind === 'matchmaking') return this.roomState?.endReason || '在线匹配';
      const wins = this.roomState?.wins || [0, 0], me = this.net.player || 0;
      return `本房间胜场 · 你 ${wins[me]} : ${wins[1 - me]} 好友`;
    },
    async connectOnline(request) {
      if (!this.net.configured()) return this.message('在线对战暂未开放', '可选择同屏对战，与好友共用一台设备。', 'friend');
      request={...request,courtVersion:2,serveMeter:true,title:YY.AIChallenge?.equipped()?.id||null};
      this.net.close(); this.roomState = null; this.onlineRules = null; this.story = null; this.startAttract(); this.show('lobby');
      this.lobbyStatus = '正在连接房间…'; const epoch = this.epoch;
      try { await this.net.connect(request); if(request.courtMode==='3d'&&!this.net.features.includes('court3d-stick-v2')){this.net.close();this.message('3D 联机暂不可用','暂时无法开始 3D 联机，可选择 2D 在线对战。','friend');return;} if (!this.net.features.includes('ready-room-v1')) return this.net.fail('在线对战暂不可用，请稍后再试'); if (this.screen === 'lobby') this.lobbyStatus = '确认角色和规则，双方准备后开始'; }
      catch (e) { if (this.epoch === epoch && this.screen === 'lobby') { if(account.conflict)this.ui.openProgressChoice(()=>this.connectOnline(request));else this.message('连接失败', e.message, 'friend'); } }
    },
    startOnline(d) {
      if (!this.net.features.includes('ready-room-v1')) return this.net.fail('在线对战暂不可用，请稍后再试');
      const resume = this.isOnline() && this.matchId === d.matchId;
      this.onlineRules = d.rules || { skills: false };
      this.onlineIdentities = d.identities || null;
      this.onlineInfo = d.info || null;
      this.onlineChars = d.chars || this.roomState?.players.map(p => p.char) || ['lingfeng', 'canglan'];
      if (!resume) {
        this.reset(); this.mode = 'online'; this.match = null;
        this.playerIndex = this.net.player; this.matchId = d.matchId;
        const kit = d.kits?.[this.playerIndex] || YY.skillSet(this.onlineChars[this.playerIndex], YY.Profile.kit(this.onlineChars[this.playerIndex])).act;
        this.onlineKit = kit.slice(0, this.net.features.includes('skill-kit-v2') ? 2 : 1);
        this.ctrlFor[this.playerIndex] = this.soloCtrl(true, this.onlineSkills() ? this.onlineKit : null); this.enterGame(d.venue);
        this.R.mirror = this.playerIndex === 1;
      }
      this.view = new YY.GuestView(); this.view.names = ['红方', '蓝方'];this.view.titles=YY.titleIds(d.titles);
      this.view.kits = d.kits;
      this.view.servePowerFor = Array.isArray(d.servePowerFor) ? d.servePowerFor : [];
      this.view.serveMeterFor = Array.isArray(d.serveMeterFor) ? d.serveMeterFor : [];
      if (resume) this.ui.layoutControls();
      if (!resume) this.R.showBanner('第 ' + (d.round || 1) + ' 局 · 开始', '', '#ffd23f', 1.2);
      this.predictor = new this.Prediction(this.playerIndex);
      this.lastEventId = resume ? this.lastEventId : 0; this.serverWait = null;
      this.nextInputAt = 0; this.lastMove = null; this.net.active = !this.paused; this.sendInput();
      if (this.paused) this.net.send({ t: 'away' });
    },
    serverMessage(d) {
      if(d.t==='configure_ack'){if(d.matchId===this.net.matchId&&d.requestId===this.roomConfigPending)this.roomConfigPending=null;return;}
      if (d.t === 'queue') {
        this.roomState = null; this.matchPreparedId = null;this.roomConfigPending=null;
        if (this.isOnline()) this.startAttract();
        this.requestDraw();
        if (this.screen !== 'matching') this.show('matching'); return;
      }
      if (d.t === 'room' && d.room === this.net.code) {
        this.roomState = d;
        this.requestDraw();
        if(this.roomConfigPending&&this.roomConfigGeneration!==this.net.generation)this.roomConfigPending=null;
        if (['lobby', 'countdown'].includes(d.phase)) {
          if (this.isOnline()) { this.startAttract(); this.net.active = true; this.net.ping(); }
          if (d.kind === 'matchmaking') {
            if (!this.net.features.includes('match-prep-v2')) return this.net.fail('暂时无法进入赛前准备，请稍后重试');
            if (this.matchPreparedId !== this.net.matchId) {
              this.matchPreparedId = this.net.matchId;
              // Restore the saved loadout only after pairing. Never repeat on reconnect.
              const id=this.myChar(); this.roomConfigure({char:id,kit:YY.Profile.kit(id),gear:YY.Profile.gear(id),title:YY.AIChallenge?.equipped()?.id||null});
            }
            if (this.screen !== 'matching') this.show('matching');
          }
          else if (this.screen !== 'lobby' && !(this.screen==='matchSettings'&&this.matchSettingsBack==='lobby')) this.show('lobby');
        }
        return;
      }
      if (d.t === 'notice') { if (this.result) this.result.note = d.message; else P.toast(d.message); return; }
      if (d.t === 'emote') { if (this.isOnline() && this.view && (d.p === 0 || d.p === 1) && d.p !== this.playerIndex && !this.settings.emoteMute) this.showEmote(d.p, d.e); return; }
      if (!this.isOnline() || d.t !== 'st' || d.matchId !== this.matchId) return;
      this.serverWait = d.wait;
      this.onlineInfo=d.info||this.onlineInfo;this.matchEndReason=d.endReason||null;
      if (this.roomState && d.wins) this.roomState.wins = d.wins;
      const events = [];
      for (const e of d.ev || []) {
        if (!Number.isSafeInteger(e.id) || e.id <= this.lastEventId) continue;
        this.lastEventId = e.id;
        if (e.skillId != null) events.push({ ...e, id: e.skillId }); // 还原技能编号（线上 id 用于去重）
        else if (e.type === 'skill' || e.type === 'skillProc') {
          // Older servers lost it; fall back to the character's signature skill.
          events.push({ ...e, id: YY.CHARS.find(c => c.id === this.onlineChars[e.p])?.skill });
        } else events.push(e);
      }
      d.ev = events;
      this.view.push(d, P.now() / 1000); this.view.stats = d.stats; this.view.longest = d.longest;
      this.predictor.snapshot(d);
    },
    sendInput(now = P.now()) {
      if (!this.isOnline() || !this.net.active || P.hidden() || this.paused || this.resultShown) return;
      const c = this.ctrlFor[this.playerIndex]; if (!c) return;
      const kit2 = this.net.features.includes('skill-kit-v2');
      const presses = [];
      if (c.queue.length) for (const input of c.drain()) {
        const a = typeof input === 'string' ? { btn: input } : input;
        if ((a.btn === 'skill' || a.btn === 'skill2') && !(this.onlineSkills() && (a.btn === 'skill' || kit2))) continue;
        presses.push({ ...a, id: ++this.net.action });
      }
      const move = this.screen ? 0 : c.move();
      const strafe = this.screen ? 0 : c.strafe();
      if (presses.length || move !== this.lastMove || strafe !== this.lastStrafe || now >= this.nextInputAt) {
        const packet = { t: 'in', matchId: this.matchId, seq: ++this.net.seq, move, presses, ...(c.court3D ? {strafe}: {}) };
        if (this.net.send(packet)) this.predictor?.input(packet);
        this.lastMove = move; this.lastStrafe = strafe; this.nextInputAt = now + INPUT_HEARTBEAT;
      }
    },
    tick(dt, capture = true, now) {
      this.tickN++;
      if (this.isOnline()) {
        const time = now ?? P.now();
        if (time >= this.nextInputAt) this.sendInput(time);
        return;
      }
      const m = this.match; if (!m) return;
      if (this.highlight?.isPlaying()) return;
      for (let i = 0; i < 2; i++) if (this.ctrlFor[i]) { m.inputs[i].move = this.ctrlFor[i].move(); if(m.courtMode==='3d'){m.inputs[i].strafe=this.ctrlFor[i].strafe();} for (const a of this.ctrlFor[i].drain()) m.inputs[i].presses.push(typeof a === 'string' ? { btn:a } : a); }
      if(this.academy && !this.academy.skill && !this.practice.moveEnabled){m.inputs[0].move=0;m.inputs[0].strafe=0;}
      this.ais.forEach(ai => ai.update(dt)); this.practice?.update(dt);
      if (capture) this.R.capture(m);
      m.step(dt);
      if(this.mode==='ai'){
        for(const e of m.events){
          if(e.type==='point')this.queueAISticker(e.rally>=8?'nice':e.winner===0?'again':m.players[1].stamina<32?'tired':'cool');
          else if(e.type==='hit'&&e.p===0&&!e.device&&e.q>=.9&&m.rally>=4)this.queueAISticker('nice');
        }
        this.updateAISticker(m);
      }
      if (m.events.length) for (const e of m.events.splice(0)) {
        this.practice?.onEvent(e);
        if (this.mode === 'attract') this.attractEvent(e, m);
        else {
          if (e.type === 'serveReady') this.highlight?.clearRally();
          else if (e.type === 'hit') this.highlight?.onHit(e, m);
          else if (e.type === 'point') this.highlight?.evaluatePoint(e, m, this);
          this.handleEvent(e, m);
        }
      }
      this.highlight?.record(m, dt, this);
      if (this.mode === 'attract' && m.phase === 'over') this.startAttract(this.screen === 'courtGuide' ? this.R.venueId : undefined);
    },
    updateOnlineView(now, dt, visible) {
      const m = this.view;
      if (!m) return;
      m.update(now / 1000);
      if (m.displayLooks !== m.looks) {
        m.displayLooks = m.looks;
        m.displayNames = m.looks?.map(l => l.name);
      }
      m.names = m.displayNames || ONLINE_NAMES;
      if (this.displayRoom !== this.roomState || this.displayOnlineIdentities !== this.onlineIdentities) {
        this.displayRoom = this.roomState;
        this.displayOnlineIdentities = this.onlineIdentities;
        this.roomIdentities = this.roomState?.players.map(p => p?.identity) || this.onlineIdentities;
      }
      m.identities = this.roomIdentities;
      if (visible && !this.paused && !this.resultShown) this.predictor?.apply(m, dt);
      if (m.events.length) for (const e of m.events.splice(0)) this.handleEvent(e, m);
      if (m.phase === 'over' && m.stats && !this.resultShown && !this.deferred.some(t => t.result)) {
        this.defer(() => this.showResult(m), 1000);
        this.deferred[this.deferred.length - 1].result = true;
      }
    },
    render(dt, now = P.now()) {
      if(this.screen==='inspect'&&this.activity){this.R.drawStory({scene:this.activity.step.scene,cast:[],talking:false,mm:false},dt);return;}
      if (this.screen === 'dialog' && this.dlg) {
        const view = this.storyView(this.dlg);
        if (view) { this.R.drawStory({ ...view, reducedMotion:P.web?.reducedMotion?.() },dt); return; }
      }
      const m = this.isOnline() ? this.view : this.match; if (!m) return;
      if (this.isOnline()) this.updateOnlineView(now, dt, true);
      if (!this.isOnline() && this.highlight?.isPlaying()) {
        const sample = this.highlight.sampleView(m);
        if (sample) {
          const ro = { rawDt: this.rawDt, noHud: true, labels: null, landHint: null, meterFor: [], alpha: 1, sharedCourt: this.mode === 'local' };
          if (m.courtMode === '3d') ro.courtCamera = 'replay';
          else { ro.replayCam = sample.replayCam; this.R.trail = sample.trail; }
          this.R.draw(sample.view, ro, this.paused || this.screen === 'controlEditor' ? 0 : dt);
          this.highlight.drawOverlay(this.R.ctx, this.R);
          return;
        }
      }
      const me = this.isOnline() ? this.playerIndex : 0;
      if(!this.isOnline()&&['ai','local','practice'].includes(this.mode))m.identities=[this.account.user||{nickname:this.mode==='local'?'1号玩家':'你'}, {nickname:m.tournament?.name || (this.mode==='ai'?'电脑 AI':this.mode==='local'?'2号玩家':'训练陪练')}];
      const o = { rawDt: this.rawDt, padLeft: 56, labels: me === 1 ? [null, '你'] : ['你', null], meterFor: [me], serveLabel: '发球', landHint: this.settings.hint ? [me] : null,
        courtCamera: this.settings.courtCamera, sharedCourt: this.mode === 'local' };
      if (this.mode === 'ai' && !m.tournament) {
        const difficulty = this.aiLevelName(m.battleMeta?.level, m.courtMode);
        if (difficulty) o.scoreboardNames = [null, `AI · ${difficulty}`];
      }
      if (!this.screen && !this.paused) for (const p of this.input.aimRecords()) {
        const player = this.isOnline() ? me : p.hit.player;
        if (p.hit.skillId) (o.skillAims ||= []).push({ id: p.hit.skillId, player, aim: p.aim, cancelled: p.cancelled });
        if (p.hit.aim === 'court-shot' && p.aim && !p.cancelled) (o.shotAims ||= []).push({ btn: p.hit.action, player, aim: p.aim });
      }
      if (P.web?.usesKeyboard()) {
        o.externalControls = true;
        if (!this.academy) o.serveLabel = P.web.serveLabel(this, this.serveControlPlayer()) || o.serveLabel;
      }
      if (this.mode === 'attract') { o.decorative = true; o.noHud = true; o.meterFor = []; o.labels = null; o.landHint = null; }
      if (this.mode === 'local') { o.labels = ['1号', '2号']; o.meterFor = [0, 1]; o.landHint = this.settings.hint ? [0, 1] : null; }
      if (this.practice) {
        o.practice = this.practice; o.zone = this.practice.def.zone;
        o.landHint = m.courtMode === '3d' && this.practice.cfg?.hint ? [0] : null;
        if (this.practice.tutorial) o.labels = ['你', '战术陪练'];
        if (this.practice.partner) o.labels = ['你', m.names[1]];
        if (this.practice instanceof YY.Footwork) { o.marks = this.practice.marks; o.meterFor = []; }
        else if (this.practice instanceof YY.ServeDrill) o.serveLabel = '网前发球';
        else if(this.academy && this.practice.serveAction)o.meterFor=[0];
        else { if(!this.practice.partner || m.courtMode==='3d')o.hintIdx = 0; o.meterFor = m.sparring&&m.players[0].passive==='suxieben'?[0]:[]; }
      }
      if (this.storyDark) { const d = this.storyDark; if (!this.paused) { d.t -= dt; if (d.t <= 0) { d.flash = 1; d.t = 4 + Math.random() * 5; } d.flash = Math.max(0, d.flash - dt * 3.2); } o.dark = d; }
      if (this.isOnline()) o.waitText = this.net.reconnectRemaining() != null ? this.net.connectionText() : this.serverWait;
      else o.alpha = this.paused ? 1 : this.acc / YY.C.DT;
      this.R.draw(m, o, this.paused || this.screen === 'controlEditor' ? 0 : dt);
    },
    matchDrawRate() { return P.web && !P.web.usesKeyboard() ? 60 : this.settings.matchFps; },
    drawFrame(now) {
      const screen = this.screen, u = this.ui, portrait = u.isPortrait;
      const playing = this.inGame() && !screen && !portrait && !this.paused;
      const home = webHome(this);
      const staticPage = !portrait && !this.isOnline() && !this.guideCue && !u.info && !u.galleryPanel && STATIC_SCREENS.has(screen);
      const entryTime=screen==='result'&&this.match?.tournament&&!P.web?.reducedMotion?.()?3.4:.32;
      const dialogEntering=u.activeDialog && now/1000-u.activeDialog.openedAt<.18;
      const animating = !!u.feedback || dialogEntering || u.pointers.size > 0 || u.tapFx.length > 0 || now / 1000 - u.enterAt < entryTime || now / 1000 < (u.cupShowUntil || 0);
      const idle = staticPage && !animating;
      const targetFps = this.matchDrawRate();
      const rate = playing ? targetFps : portrait || idle || home ? IDLE_FPS : PAGE_FPS;
      const rateChanged = rate !== this.frameRate;
      if (rateChanged) {
        this.frameRate = rate;
        this.nextDrawAt = now;
        try { P.wx.setPreferredFramesPerSecond?.(Math.min(60,rate)); } catch (_) {}
      }
      if (idle && !rateChanged && this.nextDrawAt != null) return;
      const due = this.nextDrawAt ?? now;
      if (now + 1 < due) return;
      this.nextDrawAt = YY.nextFrameDue(due,now,rate);
      const raw = (now - (this.lastDraw ?? now)) / 1000;
      this.lastDraw = now;
      // Trim secondary effects before reducing the display resolution.
      if (playing && raw > 0 && (this.R.quality || this.canRestoreDensity)) {
        const sample = Math.min(raw, .1);
        this.frameAvg = (this.frameAvg ?? 1 / targetFps) * .9 + sample * .1;
        this.slowDrawTime = this.frameAvg > .024 ? (this.slowDrawTime || 0) + sample : 0;
        if(this.slowDrawTime>.85)this.R.reducedEffects=true;
        this.severeTime=this.frameAvg>.027?(this.severeTime||0)+sample:0;
        this.smoothTime=this.frameAvg<.019?(this.smoothTime||0)+sample:0;
        if(this.R.quality){
          if(this.smoothTime>8 && !(P.web && this.R.touch))this.R.reducedEffects=false;
          if(this.severeTime>2.6||this.slowDrawTime>10)this.lowerQuality(true);
        }else if(this.smoothTime>25&&(this.isOnline()?this.view:this.match)?.phase!=='rally'){
          // Try the full-size display once, between rallies. Keep the cheaper effects initially.
          this.canRestoreDensity=false;this.densityRetried=true;this.smoothTime=0;
          this.R.quality=1;this.R.maxPixelRatio=config.maxPixelRatio;
          this.R.maxLayerPixelRatio=config.maxLayerPixelRatio;this.R.resize();
        }
      } else {
        this.frameAvg = 1 / targetFps;
        this.slowDrawTime = this.severeTime = this.smoothTime = 0;
      }
      const world = !portrait && SCENE_SCREENS.has(screen);
      if (world && home) this.R.drawBackdrop();
      else if (world) this.render(Math.min(.05, raw), now);
      else if (this.isOnline() && !this.resultShown) this.updateOnlineView(now, 0, false);
      u.draw(now);
      P.web?.syncButtons(u);
    },
    frame() {
      this.raf = null;
      if (!this.running || P.hidden()) return;
      const now = P.now(); this.reconcileViewport(now); this.rawDt = Math.max(0, (now - this.last) / 1000); this.last = now;
      const dt = Math.min(.05, this.rawDt);
      if(this.cupReveal)this.tickCupDraw(dt);
      const localDialog=this.ui.activeDialog && this.inGame() && !this.isOnline();
      if (!this.paused && !localDialog) {
        this.input.advanceKeyboardAim(now);
        this.elapsed += dt;
        const step = YY.C.DT;
        const demo = this.screen === 'courtGuide' || this.screen === 'menu' && !P.web;
        const simulate = !this.ui.isPortrait && (!this.screen || !this.inGame() && demo);
        if (simulate && this.highlight?.isActive()) this.highlight.update(dt, this);
        if (this.highlight?.isPlaying()) this.acc = 0;
        else if (simulate && this.isOnline()) this.tick(dt, false, now);
        else if (simulate) this.acc += dt;
        else this.acc = 0;
        const steps = Math.min(12, Math.floor(this.acc / step));
        const drawDue = this.nextDrawAt == null || now + 1 >= this.nextDrawAt;
        for (let i = 0; i < steps && !this.paused; i++) {
          this.acc -= step;
          const epoch = this.epoch;
          this.tick(step, drawDue && i === steps - 1);
          if (this.epoch !== epoch) break;
        }
        if (this.deferred.some(t => t.at <= this.elapsed)) {
          const due = this.deferred.filter(t => t.at <= this.elapsed);
          this.deferred = this.deferred.filter(t => t.at > this.elapsed);
          for (const timer of due) if (timer.epoch === this.epoch) timer.fn();
        }
      }
      if (!this.ui.isPortrait && !localDialog) { this.updateStoryDialogue(dt);this.updateStoryGame(dt); }
      if (this.net.status !== 'closed' && now >= (this.nextNetworkAt ?? now)) {
        this.nextNetworkAt = now + NETWORK_INTERVAL;
        this.net.update();
      }
      this.drawFrame(now);
      if (now + 1 >= (this.nextAudioAt ?? now)) {
        const audioDt = Math.min(.1, (now - (this.lastAudio ?? now)) / 1000);
        this.nextAudioAt = now + AUDIO_INTERVAL;
        this.lastAudio = now;
        this.updateSoundscape(audioDt);
        const onCourt=!this.screen&&!this.paused&&this.inGame()&&!this.ui.isPortrait;
        if (onCourt) A.prewarmCourt();
        A.updateSkillField(onCourt?(this.isOnline()?this.view:this.match):null);
        A.update();
      }
      if (P.takeStorageError()) P.toast('进度保存失败，请检查设备存储空间');
      this.raf = requestAnimationFrame(this.onFrame);
    },
    destroy() { if(this.nativeViewport)P.wx.offDeviceOrientationChange?.(this.onOrientation); this.closeCommunity(); this.recommend?.destroy(); P.resultAd?.destroy(); P.cupRewardAd?.destroy(); account.dispose(); this.ui.closeDialog(); this.ui.hideUserInfoButton?.(); this.running = false; if (this.raf != null) cancelAnimationFrame(this.raf); this.raf = null; this.net.close(); this.input.releaseAll(); A.destroy(); },
  };
  Object.assign(app, YY.createGameplay((fn, ms) => app.defer(fn, ms)));
  const startStage = app.startStage;
  app.startStage = function (id) { if (YY.stage(id) && YY.stageOpen(id)) { this.net.close(); startStage.call(this, id); } };
  const stepContinue = app.stepContinue;
  app.stepContinue = function () { if (this.stepRes?.win || this.stepRes?.canContinue) stepContinue.call(this); };
  const stepDone = app.stepDone;
  if (stepDone) app.stepDone = function (res) {
    if (this.highlight?.isActive()) {
      const story = this.story, m = this.match;
      this.highlight.onDone = () => { if (this.mode === 'story' && this.story === story && this.match === m) stepDone.call(this, res); };
      return;
    }
    stepDone.call(this, res);
  };
  require('./academy')(app, YY);
  require('./onboarding').install(app, P);
  require('./achievement-goals')(app, YY);
  require('./tournament-play')(app,YY,P);
  YY.isTouch = () => true;
  return app;
};
