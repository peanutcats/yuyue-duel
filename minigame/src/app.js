'use strict';
const { Input, HumanCtrl } = require('./input');
const UI = require('./ui');
const Network = require('./network');
const createPrediction = require('./prediction');
const {NativeViewport}=require('./native-viewport');
const CloudAccount = require('./account');
const { Bookings } = require('./bookings');
const createRecommend = require('./recommend');
const createHighlightReplay = require('./highlight-replay');
const PAGE_FPS = 30, IDLE_FPS = 15;
const INPUT_HEARTBEAT = 250, AUDIO_INTERVAL = 1000 / 30, NETWORK_INTERVAL = 100;
const STATIC_SCREENS = new Set(['settings', 'message', 'pause', 'help', 'result', 'announcement', 'groupInvite']);
const SCENE_SCREENS = new Set([null, 'menu', 'courtGuide', 'controlEditor', 'dialog', 'inspect']);
const ONLINE_NAMES = ['红方', '蓝方'];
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
    trialActive: YY.charTrialActive(YY.CHAR_TRIAL.id),
    refreshCharTrial() {
      const id = YY.CHAR_TRIAL.id, active = YY.charTrialActive(id);
      if (active === this.trialActive) return;
      this.trialActive = active;
      // Never replace the players in an ongoing match or a registered tournament.
      if (!active && !YY.Profile.has('char', id)) {
        if (YY.Profile.sel.char === id) YY.Profile.choose('char', YY.CHAR_STARTERS[0]);
        if (this.cupHero === id) this.cupHero = null;
        this.quickFix();
        if (this.roomState?.phase === 'lobby' && this.roomState.players[this.net.player]?.char === id) {
          this.roomSetCharacter(this.myChar());
        }
      }
      this.requestDraw();
    },
    serveMeterFor: [0],
    mode: 'attract', screen: 'menu', match: null, practice: null,
    ais: [], ctrlFor: [null, null], paused: false, epoch: 0, elapsed: 0,
    deferred: [], acc: 0, tickN: 0, resultShown: false, level: 'normal', drill: 'receive',
    settings: Object.assign({ target: 7, music: true, courtMode: '2d', sound: true, voice: false, hint: true, skills: true, haptics: true, highlightReplay: true, venue: 'random', moveCtrl: 'pad' }, P.read('yuyue.settings', {})),
    init() {
      this.settings.courtMode='2d';delete this.settings.courtCamera;
      this.settings.matchFps = P.web && this.settings.matchFps == null ? (P.web.usesKeyboard() ? 120 : 60) : YY.matchFrameRate(this.settings.matchFps);
      account.getSettings = () => this.settings;
      if(account.user)account.localState=JSON.stringify(account.capture());
      if(!P.web){
        this.nativeViewport=new NativeViewport(P);
        P.viewport=()=>this.nativeViewport.current;
      }
      const viewport=this.nativeViewport?.current||P.viewport();
      this.R = new YY.Renderer(canvas, { ...viewport, touch: !P.web?.usesKeyboard() }, config);
      this.R.hudK = 1.3; this.R.autoQuality = false;
      if (YY.CharacterSprites) YY.CharacterSprites.onLoad = () => this.requestDraw();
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
        overlayKey: (e,down) => {
          const code=e.code||e.key;
          if(down&&!e.repeat&&this.highlight?.isPlaying()){this.highlight.skip(this);return true;}
          if(this.ui.activeDialog){
            if(down&&!e.repeat&&code==='Escape')this.ui.closeDialog();
            return true;
          }
          if((code==='KeyQ'||code==='KeyE')&&!this.screen&&!this.paused&&this.match?.cupRules?.powers){
            if(down&&!e.repeat)this.playCupCard(code==='KeyE');
            return true;
          }
          return false;
        },
        uiFirst: p => this.ui.courtOverlayHit(p) || this.ui.academyOverlayHit?.(p),
        actionAllowed: (player, action) => this.courtActionAllowed(player, action),
        tapStroke: player => this.serveControlPlayer() === player,
        serveAt: (player, action) => this.serveInputTime(player, action),
        start: (id, p) => { if (this.highlight?.isPlaying()) { this.highlight.skip(this); return; } this.ui.touchStart(id, p); }, move: (id, p) => this.ui.touchMove(id, p), end: (id, p, cancelled) => this.ui.touchEnd(id, p, cancelled), cancel: () => this.ui.cancel(),
      });
      YY.Input = this.input;
      this.net = new Network(P, config);
      this.bookings = new Bookings(this);
      if (account.enabled) this.net.getSession = async () => {
        const token = await (P.web ? P.web.session(account) : account.authToken()), request = this.net.request;
        if (request && ['create','join'].includes(request.t)) Object.assign(request, { char:this.myChar(), kit:YY.Profile.kit(this.myChar()), gear:YY.Profile.gear(this.myChar()), title:YY.AIChallenge?.equipped()?.id||null });
        return token;
      };
      this.Prediction = createPrediction(YY, this.net);
      this.net.onStart = d => this.startOnline(d);
      this.net.onMessage = d => this.serverMessage(d);
      this.net.onStatus = message => { this.lobbyStatus = message; this.requestDraw(); };
      this.net.onEnd = message => { const back = this.screen === 'matching' || this.roomState?.kind === 'matchmaking' ? 'matchmaking' : this.roomState?.kind === 'booking' ? 'bookings' : 'friend'; this.roomState = null; this.startAttract(); this.message('连接已结束', message, back); };
      A.enabled = this.settings.sound !== false;
      A.musicEnabled = this.settings.music !== false;
      A.init();
      this.trainCfg = YY.cleanTrain(this.settings.train || { char: this.myChar() });
      this.quick = this.cleanQuick(this.settings.quick);
      account.canApply = () => this.mode === 'attract';
      account.onUserChange = () => { this.ui?.syncUserInfoButton?.(); this.requestDraw(); };
      P.onAdShow = () => {this.adActive=true;A.suspend();};
      P.onAdClose = () => { this.adActive=false; if (!P.hidden()) A.resume(); };
      account.onApply = save => {
        this.settings = { ...save.settings }; this.trainCfg = YY.cleanTrain(this.settings.train || { char: this.myChar() }); this.quick = this.cleanQuick(this.settings.quick);
        A.enabled = this.settings.sound !== false; A.musicEnabled = this.settings.music !== false;
        this.ui.savedControls = require('./control-layout').clean(save.controls); this.ui.layoutControls();
        this.teamPeek = null;
        this.syncGuideWithSave?.(save);
        if(this.screen==='tournament' && YY.Tournament.canRetryRound(YY.Profile.d.tournament.run))P.prepareCupRewardAd?.();
        this.requestDraw();
      };
      this.startAttract(); this.show('menu');
      this.frameErrors = 0;
      this.telemetry = require('./telemetry')(P.wx);
      account.telemetry=this.telemetry;
      require('./ad-log').setTelemetry(this.telemetry);
      this.completedMatches=0;
      this.onGlobalError = err => {
        const msg = String(err?.message || err || '').slice(0, 300);
        this.telemetry?.error('global_error', msg);
        console.error('[yuyue:error]', msg);
      };
      this.onGlobalRejection = ev => {
        const msg = String(ev?.reason?.message || ev?.reason || '').slice(0, 300);
        this.telemetry?.error('unhandled_rejection', msg);
        console.error('[yuyue:rejection]', msg);
      };
      P.wx.onError?.(this.onGlobalError);
      P.wx.onUnhandledRejection?.(this.onGlobalRejection);
      this.health = require('./session-health')(this, P, config.version);
      P.wx.onHide(() => this.hide());
      P.wx.onShow(options => this.wake(options));
      P.wx.onWindowResize?.(event => this.resizeWindow(event));
      this.onOrientation=()=>{if(this.running&&!P.hidden())this.nativeViewport?.mark('orientation',P.now());};
      if(this.nativeViewport)P.wx.onDeviceOrientationChange?.(this.onOrientation);
      P.wx.onMemoryWarning?.(() => {this.telemetry.event('memory_warning',{mode:this.mode});this.releaseCaches();});
      P.wx.onNetworkStatusChange?.(event => { if (!event.isConnected && this.isOnline()) this.lobbyStatus = '网络已断开，正在等待恢复'; });
      P.wx.showShareMenu?.({ menus: ['shareAppMessage', 'shareTimeline'] });
      P.wx.onShareAppMessage?.(() => { this.beginShare(); const code = ['matchmaking','booking'].includes(this.net.roomKind) ? null : this.net.code; return { title: code ? `羽跃对决｜房间 ${code}，等你来挑战` : config.shareTitle, query: code ? `room=${code}` : '', imageUrl: 'assets/images/icon.png' }; });
      P.wx.onShareTimeline?.(() => ({ title: config.shareTitle, query: '', imageUrl: 'assets/images/icon.png' }));
      this.last = P.now();
      const launch = P.wx.getLaunchOptionsSync?.();
      this.launchScene = launch?.scene || 0;
      this.recoverCup();
      this.telemetry.event('game_launch', {version:config.version,first:this.guideState.required, mode:this.settings.courtMode, scene:this.launchScene,
        entry:launch?.query?.room?'room':launch?.query?.booking?'booking':launch?.query?.from==='cup'?'cup':launch?.query?.rally?'rally':'normal'});
      this.mutedAnnouncementDay = P.getStorage(NOTICE_DAY_KEY);
      this.onboardingPending = !this.invite(launch?.query?.room);
      if(this.onboardingPending && !launch?.query?.booking) this.receiveRally(launch?.query?.rally,launch?.query?.from);
      if (launch?.query?.booking && this.onboardingPending) {
        if (this.guideState.required) this.bypassOnboardingForInvite?.();
        this.onboardingPending = false;
        this.bookings.enter('mine');
      }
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
      account.foreground(this.bookings.hasReminder());
      this.frame();
      this.telemetry.event('game_ready',{ms:Math.round(P.now()),page:this.screen,first:this.guideState.required});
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
      if (this.highlight?.play?.scene) {
        const s = this.highlight.play.scene;
        for (const cv of [s.background, s.netSprite, this.highlight.cutLayer]) if (cv) { try { cv.width = 0; cv.height = 0; } catch (_) {} }
        s.background = s.netSprite = null;
        this.highlight.cutLayer = null;
      }
      this.ui.releaseCaches();
      YY.PlayerIdentity?.clear();
      YY.CharacterSprites?.clear();
      A.releaseCache();
      this.requestDraw();
    },
    syncHudBounds(){this.R.hudSafe=this.ui.originX;this.R.hudRight=this.ui.originX+this.ui.capL*this.ui.scale;this.R.hudTop=Math.max(8,this.ui.originY+5);},
    show(screen, localBulletin = false) {
      if(['story','journal','codex','dialog','inspect','quiz','minigame','clear','step'].includes(screen))screen='battle';
      if(this.screen==='tournament' && screen!=='tournament')P.cupRewardAd?.leaveResult();
      if (this.screen === 'result' && screen !== 'result') {
        P.resultNativeAd?.hide();
        P.cupRewardAd?.leaveResult();
      }
      if(this.communityPage && screen!==this.screen)this.closeCommunity();
      if(screen!==this.screen)this.recommend?.cancel();
      if(screen==='result'||screen==='clear')this.recommend?.preload();
      if(screen!=='tournament')this.cupReveal=null;
      else if(YY.Tournament.canRetryRound(YY.Profile.d.tournament.run)||YY.CupTrial.canVideoRoll(YY.Profile.d.tournament.run))P.prepareCupRewardAd?.();
      if (this.guideCue && screen !== this.screen) this.endGuideCue();
      if(screen!=='account'&&this.ui)this.ui.progressChoice=null;
      // Remember the actual route into browsing pages, including nested details.
      const pages = ['menu','announcement','groupInvite','retention','forge','courtGuide','settings','account','battle','tournament','leaderboard','cupBoard','cupCabinet','cupSkins','cupBuild','cupStarterSkill','cupCodex','ai','practice','drills','academy','collection','team','gear','help','friend','bookings','bookingCreate','duo','join','matchmaking','challenges','controlsGuide','matchSettings','message'];
      if (pages.includes(screen)) {
        const trail = this.pageTrail || (this.pageTrail = []), at = trail.indexOf(screen);
        if (screen === 'menu') this.pageTrail = ['menu'];
        else if (at >= 0) trail.splice(at + 1);
        else trail.push(screen);
      }
      if(screen!=='dialog') A.stopVoice?.();
      this.input?.releaseAll(); this.screen = screen; this.ui?.reset();
      if (this.running && screen === 'menu' && this.guideState.required) this.guideCue = 'welcome';
      if (screen !== 'controlEditor' && this.ui) this.ui.editor = null;
      if (screen === 'team') {
        this.teamPeek = this.teamPeek || YY.Profile.sel.char;
        const index = YY.CHARS.findIndex(c => c.id === this.teamPeek);
        const forgePeek = this.teamPeek === 'dingding' && YY.forgeActive();
        const prismPeek = this.teamPeek === 'xiaohong' && YY.prismActive?.();
        const tidePeek = this.teamPeek === 'canglan' && YY.tideActive?.();
        const lunaPeek = this.teamPeek === 'xingxing' && YY.lunaActive?.();
        const vibePeek = this.teamPeek === 'ranran' && YY.vibeActive?.();
        const tempestPeek = this.teamPeek === 'lingfeng' && YY.tempestActive?.();
        const peekArt = forgePeek ? 'forge' : prismPeek ? 'prism' : tidePeek ? 'tide' : lunaPeek ? 'luna' : vibePeek ? 'vibe' : tempestPeek ? 'tempest' : this.teamPeek;
        YY.CharacterSprites?.load(peekArt, (P.web || forgePeek || prismPeek || tidePeek || tempestPeek) ? ['portrait', 'idle', 'expression'] : ['portrait'], 'high');
        YY.CharacterSprites?.load(YY.CHARS[(index + 1) % YY.CHARS.length].id, ['portrait']);
        if (P.web) {
          for (const step of [-1, 2, 3]) {
            const neighbor = YY.CHARS[(index + step + YY.CHARS.length) % YY.CHARS.length];
            YY.CharacterSprites?.load(neighbor.id, ['portrait', 'avatar']);
          }
        }
      }
      if (P.web && ['battle', 'ai', 'duo'].includes(screen)) {
        const ids = [this.myChar()];
        if (screen === 'ai' && this.quick?.opp && this.quick.opp !== 'random') ids.push(this.quick.opp);
        if (screen === 'duo') ids.push(...this.duoChars().pick);
        for (const cid of ids) YY.CharacterSprites?.load(this.ui?.skinArtId?.(cid) || cid, ['portrait', 'avatar', 'idle', 'expression'], 'high');
      }
      if (screen === 'codex') this.codexSel = this.codexSel || YY.Profile.d.cards[0];
      if (screen === 'practice') { this.trainDraft = { ...this.trainCfg }; this.trainCourt = YY.cleanCourtMode(this.settings.courtMode); }
      if (screen === 'ai') this.quickFix();
      if (screen === 'announcement') require('./announcement').refresh(this, localBulletin);
      if (screen === 'bookings') this.bookings.next = 0;
      this.ui?.syncUserInfoButton?.();
      account.applyPending();
    },
    // A new preview replaces its old instance while keeping the page that opened it.
    // Returning to a page still uses show() to pop the trail.
    showDetail(screen) {
      const at = this.pageTrail?.indexOf(screen);
      if (at >= 0) this.pageTrail.splice(at, 1);
      this.show(screen);
    },
    previousPage(fallback = 'menu') {
      const trail = this.pageTrail || [], at = trail.lastIndexOf(this.screen);
      return at > 0 ? trail[at - 1] : fallback;
    },
    back(fallback = 'menu') { this.show(this.previousPage(fallback)); },
    offerAnnouncement() {
      if (!this.pendingRally && !P.web && !this.guideState.required && this.screen === 'menu' && !this.guideCue && !this.ui.activeDialog && !this.announcementMuted()) this.show('announcement', true);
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
    quickOwned() { return YY.Profile.playableChars(); },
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
      const name = this.ai2dTiers[level]?.name;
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
      if (this.inGame()) A.prepareContacts([this.courtCharId(0), this.courtCharId(1)]);
      this.requestDraw();
    },
    /** 移动操作方案：'pad' 左右方向键 / 'stick' 浮动摇杆 */
    setMoveCtrl(v) {
      this.settings.moveCtrl = v === 'stick' ? 'stick' : 'pad'; this.saveSettings();
      this.input.releaseAll(); this.ui.layoutControls(); if (this.ui.editor) this.ui.refreshControlEditor();
    },
    setCourtMode(mode) { this.settings.courtMode = YY.cleanCourtMode(mode); this.saveSettings(); },
    toggleCourtCamera() {
      const camera=this.settings.courtCamera;
      this.settings.courtCamera=camera==='wide'?(this.mode==='local'?'follow':'high'):
        camera==='high'&&this.mode!=='local'?'follow':'wide';
      this.saveSettings();
    },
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
      if(this.courtKind&&!this.resultShown&&['ai','tournament','local','warmup'].includes(this.courtKind)){
        this.telemetry.event('court_exit',{mode:this.courtKind,seconds:Math.round(this.match?.time||0),
          served:!!this.firstShots?.first_serve,returned:!!this.firstShots?.first_return});
      }
      this.courtKind=null;
      A.stopVoice();
      A.resetSkillCues();
      this.epoch++; this.deferred = []; this.acc = 0; this.elapsed = 0;
      this.ais = []; this.ctrlFor = [null, null]; this.practice = null; this.view = null;
      this.paused = false; this.resultShown = false; this.result = null;
      this.rematchForAd = false; this.adPrepared = false;
      this.emotePanel = null; this.emoteLog = [[], []];
      this.aiSticker={pending:null,last:-20};
      this.aiMatchBack = null;
      this.skillTrial=null;this.trialKitDraft=null;
      this.R.mirror = false; this.R.clearFx(); this.input.setCtrls([]);
      this.highlight?.reset();
      this.last = P.now();
    },
    enterGame(venue,kind) {
      const spatial = (this.isOnline() ? this.onlineRules?.courtMode : this.match?.courtMode) === '3d';
      const looks = this.isOnline() ? this.onlineChars : this.match?.looks;
      for (const look of looks || []) {
        const kinds = YY.CharacterSprites?.info(look)?.hair ? ['rig', 'avatar', 'hair'] : ['rig', 'avatar'];
        YY.CharacterSprites?.load(look, kinds);
      }
      if(YY.forgeActive()||this.onlineIdentities?.some(i=>i?.forge==='on'))YY.CharacterSprites?.load('forge',['rig','avatar']);
      if(YY.prismActive?.()||this.onlineIdentities?.some(i=>i?.prism==='on'))YY.CharacterSprites?.load('prism',['rig','avatar']);
      if(YY.tideActive?.()||this.onlineIdentities?.some(i=>i?.tide==='on'))YY.CharacterSprites?.load('tide',spatial?['rig','avatar','hair']:['rig','avatar']);
      if(YY.lunaActive?.()||this.onlineIdentities?.some(i=>i?.luna==='on'))YY.CharacterSprites?.load('luna',spatial?['rig','avatar','hair']:['rig','avatar']);
      if(YY.vibeActive?.()||this.onlineIdentities?.some(i=>i?.vibe==='on'))YY.CharacterSprites?.load('vibe',spatial?['rig','avatar','hair']:['rig','avatar']);
      if(YY.tempestActive?.()||this.onlineIdentities?.some(i=>i?.tempest==='on'))YY.CharacterSprites?.load('tempest',['rig','avatar']);
      this.show(null); this.R.setVenue(venue || this.pickVenue());
      this.setupCourtControls(); this.started = P.now(); this.startedAt=Date.now(); this.ui.layoutControls();
      this.firstShots = {};this.lastMistake=null;this.practiceTip=null;this.rallyTarget=null;
      this.frameSample={count:0,slow:0,buckets:new Uint32Array(101)};
      this.courtKind=this.isOnline()?this.net.roomKind:this.match?.tournament?'tournament':
        kind||this.mode;
      this.telemetry?.event('court_enter',{mode:this.courtKind,court:spatial?'3d':'2d',ms:Math.round(this.started),completed:this.completedMatches});
      A.prepareContacts([this.courtCharId(0), this.courtCharId(1)]);
      if (this.mode !== 'practice') A.prepareCues(['cheer-big']);
      if(this.isOnline()?this.onlineSkills():this.match?.skillsOn){
        const kits=this.isOnline()?this.onlineChars.map(id=>{const c=YY.char(id);return [c.passive,...c.acts];}):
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
      const owned = YY.Profile.playableChars();
      // 选角弹窗跨帧保留确认回调，重绘时要继续使用同一份阵容。
      const pick = this.duoPick ||= [];
      if (!owned.includes(pick[0])) pick[0] = this.myChar();
      if (!owned.includes(pick[1]) || pick[1] === pick[0]) pick[1] = owned.find(id => id !== pick[0]) || pick[0];
      return { owned, pick };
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
    adStats() { return require('./ad-log').stats(); },
    eligibleResultAd() {
      return this.screen === 'result' && this.result?.battle && !this.result.breakAd && !this.academyMatch && !this.cupVideoReward();
    },
    returnFromResult() {
      const result = this.eligibleResultAd() && this.result.allowInterstitial && !this.result.nativeRequested ? this.result : null;
      this.quit();
      if (result) P.resultAd?.show(result);
    },
    exitDestination() {
      if (this.mode === 'practice') return this.drill === 'train' ? 'practice' : 'drills';
      if (this.mode === 'ai') return this.aiMatchBack || 'battle';
      return this.mode === 'local' || this.mode === 'online' ? 'friend' : 'menu';
    },
    quit() {
      if (this.skillTrial) return this.returnSkillGuide();
      A.stopScore?.();
      const back = this.exitDestination();
      this.net.close(); this.roomState = null;
      const court = this.match?.courtMode;
      this.startAttract(); this.show(back);
      if (back === 'practice') this.trainCourt = YY.cleanCourtMode(court);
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
        if (!this.resultShown) return;
        const {run,index}=this.match.tournament;
        if (index!==run.results.length || YY.Tournament.view(run).rank) return this.quit();
        return this.playTournamentRound();
      }
      if (this.isOnline() && this.net.roomKind === 'matchmaking') return this.startMatchmaking();
      if (this.isOnline()) { this.net.send({ t: 'rematch' }); if (this.result) this.result.note = '正在返回房间，换好角色后双方重新准备'; return; }
      const rematching = this.eligibleResultAd();
      if (this.mode === 'local') {
        this.startLocal();
        this.rematchForAd = rematching;
        return;
      }
      if (this.mode === 'practice') {
        if (this.skillTrial) return this.startSkillTrial(this.skillTrial, this.practice.cfg);
        return this.drill === 'train' ? this.startTraining(undefined, { courtMode: this.match?.courtMode }) : this.startPractice(this.drill);
      }
      const back = this.aiMatchBack, goal=this.rallyTarget;
      this.startAI(this.level);
      this.rallyTarget=goal;
      this.rematchForAd = rematching;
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
    shareCupResult() {
      const tag=this.match?.tournament,r=this.result;
      if(!tag||!r||this.screen!=='result'||(!P.wx.shareAppMessage&&!P.shareText))return;
      const goal=Number.isInteger(r.longest)&&r.longest>=2&&r.longest<=9999?r.longest:3;
      const cup=YY.Tournament.view(tag.run).cup.name;
      const title=cup+'第 '+(tag.index+1)+' 轮，我打了 '+r.score.join(' 比 ')+'，来挑战 '+goal+' 拍回合！';
      this.beginShare();
      if(P.web&&P.shareText){
        P.shareText({title,query:'from=cup&rally='+goal});
        return;
      }
      try {
        P.wx.shareAppMessage({title,query:'from=cup&rally='+goal,imageUrl:'assets/images/icon.png'});
        this.telemetry.event('rally_share',{goal,source:'cup'});
      } catch (_) { P.toast('暂时无法分享，请稍后重试'); }
    },
    shareRally() {
      const goal=this.result?.longest;
      if ((!P.wx.shareAppMessage&&!P.shareText) || !Number.isInteger(goal) || goal<2 || goal>9999) return;
      this.beginShare();
      if(P.web&&P.shareText){
        P.shareText({title:'我的最长回合有 '+goal+' 拍，你能接住吗？',query:'rally='+goal});
        return;
      }
      try {
        P.wx.shareAppMessage({title:'我的最长回合有 '+goal+' 拍，你能接住吗？',query:'rally='+goal,imageUrl:'assets/images/icon.png'});
        this.telemetry.event('rally_share',{goal,source:'quick'});
      } catch (_) { P.toast('暂时无法分享，请稍后重试'); }
    },
    receiveRally(raw,from) {
      if (!/^\d{1,4}$/.test(raw) || Number(raw)<2)return;
      this.pendingRally=Number(raw);
      this.pendingRallySource=from==='cup'?'cup':'quick';
    },
    offerRally() {
      if (this.screen!=='menu' || this.inGame() || (this.guideCue&&this.guideCue!=='welcome') ||
          this.ui.activeDialog || this.ui.isPortrait || this.net.status!=='closed' || this.adActive) return;
      const goal=this.pendingRally,source=this.pendingRallySource,first=this.guideState.required;
      this.pendingRally=null;
      this.telemetry.event('rally_open',{source,goal,first});
      const hint=first?'先打 3 分热身赛，不计战绩。':'使用你的快速对决设置，不限胜负。';
      this.ui.openDialog({title:'好友回合挑战',body:'单回合打到 '+goal+' 拍即可达标。'+hint,bodyHeight:60,
        action:'接受挑战',cancel:'稍后再说',icon:'racket',submit:()=>{
          if(first)this.startWarmup();else this.startQuick();
          this.telemetry.event('rally_start',{source,goal,first});
          this.rallyTarget=goal;
          this.rallySource=source;
          this.R.showBanner('好友挑战','单回合打到 '+goal+' 拍','#ffcf4a',2.5);
        }});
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
      P.resultNativeAd?.hide();
      this.closeCommunity();
      return this.recommend.show();
    },
    async openCommunity(kind) {
      if (kind === 'recommend' && this.recommend) return this.openRecommend();
      if(this.openingCommunity || !config.communityLinks?.[kind]) return;
      P.resultNativeAd?.hide();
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
      if (this.net.roomKind === 'booking') return P.toast('此房间仅限约球双方进入');
      if (!P.web) this.beginShare();
      P.share(this.net.code);
    },
    hide() {
      P.resultNativeAd?.hide();
      P.cupRewardAd?.cancelLoad();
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
      if (options?.scene) this.launchScene = options.scene;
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
      const reminder = this.bookings.hasReminder();
      if (reopened) account.foreground(reminder);
      this.ui.syncUserInfoButton?.();
      if (this.net.code && !this.isOnline()) { this.net.active = true; this.net.ping(); }
      if (reopened && (reminder || this.screen === 'bookings' || this.bookings.loading || P.web)) {
        this.nextBookingCheck = 0; this.bookings.wake();
      }
      if (invited) this.invite(invited);
      else if (options?.query?.booking && !this.inGame() && this.net.status === 'closed' && !this.ui.activeDialog) {
        if (this.guideState.required) this.bypassOnboardingForInvite?.();
        this.bookings.enter('mine');
      }
      else if (options?.query?.rally && !this.inGame()) this.receiveRally(options.query.rally,options.query.from);
      else if (reopened) this.offerAnnouncement();
      if (this.running && this.raf == null) this.frame();
    },
    resize(viewport, rebind=false) {
      if(!viewport)viewport=this.nativeViewport
        ? this.nativeViewport.sample(P.now())||this.nativeViewport.current : P.viewport();
      if (this.screen === 'result') P.resultNativeAd?.hide();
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
      if (display.interrupted) P.resultNativeAd?.hide();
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
      if (this.guideState.required) this.bypassOnboardingForInvite?.();
      const enter = () => { this.joinOnline(room); };
      if (this.inGame()) this.ui.openDialog({title:'加入好友房间？',body:(this.match?.tournament?.run.inFlight?'接受邀请将判本轮弃权，':'接受邀请后将离开当前对局，')+'进入房间 '+room+'。',action:'加入房间',cancel:'留在本局',icon:'users',submit:enter}); else enter();
      return true;
    },
    showResult(m) {
      if (this.mode === 'ai' && m !== this.match) return;
      if (this.resultShown || !this.inGame()) return;
      if (this.highlight?.isActive()) {
        this.highlight.onDone = () => { if ((this.mode !== 'ai' || this.match === m) && !this.resultShown && this.inGame()) this.showResult(m); };
        return;
      }
      const fromRematch = this.rematchForAd;
      this.rematchForAd = false;
      this.resultShown = true; const me = this.isOnline() ? this.playerIndex : 0;
      const order = this.isOnline() && me === 1 ? [1, 0] : [0, 1];
      const won = m.winner === me;
      this.result = { title: this.mode === 'local' ? m.names[m.winner] + ' 获胜' : won ? '胜利！' : '惜败', won, score: order.map(i => m.score[i]), names: order.map(i => this.playerName(i, m)), stats: order.map(i => m.stats?.[i] || {}), longest: m.longest, seconds: Math.round(this.isOnline() ? (P.now() - this.started) / 1000 : m.time || 0), note: this.tip(m.stats?.[me], m.stats?.[1 - me] || {}) };
      if(this.warmup){
        this.result.note='热身完成 · 返回教程练习步法、回球和长拍，本场不计战绩。';
        this.telemetry?.event('warmup_end',{won,hits:m.stats[0].hits});
      } else if(['ai','online','local'].includes(this.mode) || this.isOnline()) {
        const online=this.isOnline(),info=online?this.onlineInfo:null;
        const record=YY.battleRecord(m,{me,mode:online?'online':this.mode,kind:online?this.net.roomKind:m.tournament?'tournament':this.mode,chars:online?this.onlineChars:null,identities:online?this.onlineIdentities:null,
          info,startedAt:this.startedAt,seconds:this.result.seconds,target:online?this.onlineRules?.target:m.opt?.target,venue:this.R.venueId,level:online?'':this.level,opponent:this.playerName(1-me,m),endReason:online?this.matchEndReason:''});
        if(!m.battleRecorded&&(!online||this.battleRecordedId!==this.matchId)){
          YY.Profile.recordBattle(record);m.battleRecorded=true;if(online)this.battleRecordedId=this.matchId;
          const retDelta = YY.Retention?.recordMatch(YY.Profile.d, {
            won, skillsUsed: m.stats?.[me]?.skills || 0, mode: online ? 'online' : this.mode, kind: record.kind,
          }, Date.now());
          this.completedMatches++;
          const sample=this.frameSample;
          let p95=0,seen=0;
          if(sample?.count)for(;p95<100;p95++){
            seen+=sample.buckets[p95];
            if(seen>=sample.count*.95)break;
          }
          this.telemetry?.event('match_end', {mode:record.kind,won,academy:!!this.academyMatch,court:record.court,seconds:record.seconds,
            games:this.completedMatches,frames:sample?.count,slow:sample?.slow,p95,skills:m.stats?.[me]?.skills});
          if (retDelta?.newlyReady > 0) {
            if(!m.tournament&&!online&&!this.rallyTarget)this.result.dailyReady=true;
            else this.ui?.notify('每日任务已达成！回大厅「每日福利」领羽印');
          }
        }
        this.result.seconds=record.seconds;this.result.battle=record;
      }
      if (this.rallyTarget) {
        const reached=m.longest>=this.rallyTarget;
        this.result.note=(reached?'挑战成功！':'再接再厉！')+' 目标 '+this.rallyTarget+' 拍，本场最长 '+(m.longest||0)+' 拍。';
        this.telemetry.event('rally_end',{goal:this.rallyTarget,reached,source:this.rallySource});
      }
      this.result.challenge = this.recordAIResult(m);
      if (won || this.mode === 'local') A.win(); else A.lose(); this.paused = !this.isOnline(); this.show('result');
      const offer=this.cupVideoReward();
      if(offer)this.telemetry.event('cup_retry',{step:'video_offer',kind:offer.retry?'retry':'marks',format:m.tournament.run.format,round:m.tournament.index+1,hub:false});
      if (this.eligibleResultAd() && P.resultAd) {
        this.result.allowInterstitial = !!this.hadAdBreak;
        this.telemetry.event('ad_opportunity',{mode:this.result.battle.kind,first:!this.hadAdBreak,rematch:!!fromRematch});
        this.hadAdBreak = true;
        if (this.result.allowInterstitial && fromRematch && !this.ui.activeDialog && !this.nativeViewport?.interrupted)
          this.result.breakAd = P.resultAd.atRematchBreak(this.result);
        if (!this.result.breakAd) P.resultAd.preload(this.result);
      }
    },
    myChar() { const id = YY.Profile.sel.char; return YY.Profile.canPlayChar(id) ? id : YY.CHAR_STARTERS[0]; },
    async startMatchmaking() {
      if (!this.net.configured()) return this.message('在线匹配暂未开放', '比赛服务暂不可用，请稍后再试。', 'matchmaking');
      const request = { t: 'queue_join', roomProtocol: 2, physicsVersion: YY.PHYSICS_VERSION, courtVersion: 2, serveMeter: true,
        courtMode: this.settings.courtMode, target: YY.matchFormat(this.settings.target).target, skills: this.settings.skills !== false };
      this.queueStarted=P.now();
      this.telemetry?.event('queue_start',{court:request.courtMode,target:request.target,skills:request.skills});
      this.matchPreparedId = null; this.roomConfigPending=null;
      this.net.close(); this.roomState = null; this.onlineRules = null;
      this.startAttract(); this.show('matching'); const epoch = this.epoch;
      try { await this.net.connect(request); }
      catch (e) { if (this.epoch === epoch && this.screen === 'matching') { if(account.conflict)this.ui.openProgressChoice(()=>this.startMatchmaking());else this.message('匹配连接失败', e.message, 'matchmaking'); } }
    },
    cancelMatchmaking() { this.telemetry?.event('queue_cancel',{ms:Math.round(P.now()-(this.queueStarted??P.now())),paired:!!this.roomState}); this.net.close(); this.roomState = null; this.startAttract(); this.show('matchmaking'); },
    async hostOnline() { return this.connectOnline({ t: 'create', target:YY.matchFormat(this.settings.target).target, courtMode:this.settings.courtMode, venue: 'random', char: this.myChar(), kit: YY.Profile.kit(this.myChar()), gear: YY.Profile.gear(this.myChar()), skills: this.settings.skills }); },
    async joinOnline(room, bookingId) { if (!/^[A-Z2-9]{4}$/.test(room)) return P.toast('请输入 4 位房间码'); return this.connectOnline({ t: 'join', room, bookingId, char: this.myChar(), kit: YY.Profile.kit(this.myChar()), gear: YY.Profile.gear(this.myChar()) }); },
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
      if(!me||me.char===id||!YY.Profile.canPlayChar(id))return;
      this.roomConfigure({char:id,kit:YY.Profile.kit(id),...(this.roomGearOn()?{gear:YY.Profile.gear(id)}:{})});
    },
    roomCycle(direction) {
      const room = this.roomState, me = room?.players[this.net.player]; if (!me) return;
      const ids = YY.Profile.playableChars(), at = Math.max(0, ids.indexOf(me.char)), next = ids[(at + direction + ids.length) % ids.length];
      this.roomConfigure({ char: next, kit: YY.Profile.kit(next), ...(this.roomGearOn() ? { gear: YY.Profile.gear(next) } : {}) }); // 换角色时带上该角色的器械搭配
    },
    roomReady() {
      const room = this.roomState, me = room?.players[this.net.player]; if (!me) return;
      if (!me.ready && me.char === YY.CHAR_TRIAL.id && !YY.Profile.canPlayChar(me.char)) {
        this.roomSetCharacter(this.myChar());
        return P.toast('滕总限免已结束，请确认出战角色后再准备');
      }
      this.net.send({ t: 'ready', matchId: this.net.matchId, revision: room.revision, ready: !me.ready });
    },
    roomScore() {
      if (this.net.roomKind === 'matchmaking') return this.roomState?.endReason || '在线匹配';
      const wins = this.roomState?.wins || [0, 0], me = this.net.player || 0;
      return `本房间胜场 · 你 ${wins[me]} : ${wins[1 - me]} ${this.net.roomKind === 'booking' ? '对手' : '好友'}`;
    },
    async connectOnline(request) {
      if (!this.net.configured()) return this.message('在线对战暂未开放', '可选择同屏对战，与好友共用一台设备。', 'friend');
      request={...request,courtVersion:2,serveMeter:true,title:YY.AIChallenge?.equipped()?.id||null};
      this.net.close(); this.roomState = null; this.onlineRules = null; this.startAttract(); this.show('lobby');
      this.lobbyStatus = '正在连接房间…'; const epoch = this.epoch;
      try { await this.net.connect(request); if (!this.net.features.includes('ready-room-v1')) return this.net.fail('在线对战暂不可用，请稍后再试'); if (this.screen === 'lobby') this.lobbyStatus = '确认角色和规则，双方准备后开始'; }
      catch (e) { if (this.epoch === epoch && this.screen === 'lobby') { if(account.conflict)this.ui.openProgressChoice(()=>this.connectOnline(request));else this.message('连接失败', e.message, request.bookingId ? 'bookings' : 'friend'); } }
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
      if (resume) {this.ui.layoutControls();this.telemetry?.event('match_resumed',{mode:this.net.roomKind});}
      if (!resume) this.R.showBanner('第 ' + (d.round || 1) + ' 局 · 开始', '', '#ffd23f', 1.2);
      this.predictor = new this.Prediction(this.playerIndex);
      this.lastEventId = resume ? this.lastEventId : 0; this.serverWait = null;
      this.nextInputAt = 0; this.lastMove = null; this.net.active = !this.paused; this.sendInput();
      if (this.paused) this.net.send({ t: 'away' });
    },
    serverMessage(d) {
      if(d.rules?.courtMode==='3d'){
        this.net.close();this.roomState=null;this.startAttract();this.message('房间版本不同','请重新创建横版房间。','friend');return;
      }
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
              this.telemetry?.event('queue_paired',{ms:Math.round(P.now()-(this.queueStarted??P.now()))});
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
          else if (e.type === 'point') {
            this.highlight?.evaluatePoint(e, m, this);
            if (P.resultAd && !this.adPrepared && !m.tournament && !this.academyMatch &&
                (this.mode === 'ai' || this.mode === 'local')) {
              this.adPrepared = true;
              P.resultAd.preload();
            }
          }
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
      m.identities = this.roomIdentities?.map((id, seat) => this.localSkinIdentity(id, seat));
      if (visible && !this.paused && !this.resultShown) this.predictor?.apply(m, dt);
      if (m.events.length) for (const e of m.events.splice(0)) this.handleEvent(e, m);
      if (m.phase === 'over' && m.stats && !this.resultShown && !this.deferred.some(t => t.result)) {
        this.defer(() => this.showResult(m), 1000);
        this.deferred[this.deferred.length - 1].result = true;
      }
    },
    render(dt, now = P.now()) {
      const m = this.isOnline() ? this.view : this.match; if (!m) return;
      if (this.isOnline()) this.updateOnlineView(now, dt, true);
      if (!this.isOnline() && this.highlight?.isPlaying()) {
        const sample = this.highlight.sampleView(m);
        if (sample) {
          this.highlight.drawScene(sample,this.R);
          this.highlight.drawOverlay(this.R.ctx, this.R);
          return;
        }
      }
      const me = this.isOnline() ? this.playerIndex : 0;
      const localNick = P.web ? P.getStorage?.('yuyue.web.nickname') : '';
      if(!this.isOnline()&&['ai','local','practice'].includes(this.mode))m.identities=[this.localSkinIdentity(this.account.user||{nickname:this.mode==='local'?'1号玩家':(localNick||'你')},0), {nickname:m.tournament?.name || (this.mode==='ai'?'电脑 AI':this.mode==='local'?'2号玩家':'训练陪练')}];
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
        if(this.academy && this.practice.serveAction)o.meterFor=[0];
        else { if(!this.practice.partner || m.courtMode==='3d')o.hintIdx = 0; o.meterFor = m.sparring&&m.players[0].passive==='suxieben'?[0]:[]; }
      }
      if (this.isOnline()) o.waitText = this.net.reconnectRemaining() != null ? this.net.connectionText() : this.serverWait;
      else o.alpha = this.paused ? 1 : this.acc / YY.C.DT;
      this.R.draw(m, o, this.paused || this.screen === 'controlEditor' ? 0 : dt);
    },
    matchDrawRate() { return this.settings.matchFps; },
    drawFrame(now) {
      const screen = this.screen, u = this.ui, portrait = u.isPortrait;
      const playing = this.inGame() && !screen && !portrait && !this.paused;
      const home = webHome(this);
      const staticPage = !portrait && !this.isOnline() && !this.guideCue && !u.info && !u.galleryPanel && STATIC_SCREENS.has(screen);
      const entryTime=screen==='result'&&this.match?.tournament&&!P.web?.reducedMotion?.()?3.4:.32;
      if(screen==='result' && this.result?.dailyReady && now/1000-u.enterAt>=2.2){
        this.result.dailyReady=false;
        this.requestDraw();
      }
      const dialogEntering=u.activeDialog && now/1000-u.activeDialog.openedAt<.18;
      const scrolling = !!u.scrollVel && Object.values(u.scrollVel).some(v => Math.abs(v) > 1);
      const animating = !!u.feedback || !!u.rewardCelebration || dialogEntering || scrolling || u.pointers.size > 0 || u.tapFx.length > 0 || now / 1000 - u.enterAt < entryTime || now / 1000 < (u.cupShowUntil || 0);
      const idle = staticPage && !animating;
      const targetFps = this.matchDrawRate();
      // Keep WeChat battery caps intact, while letting Web UI/home run at silky 60 FPS when active.
      const rate = playing ? targetFps : P.web ? (portrait || idle ? IDLE_FPS : 60) : (portrait || idle || home ? IDLE_FPS : PAGE_FPS);
      const rateChanged = rate !== this.frameRate;
      if (rateChanged) {
        this.frameRate = rate;
        this.nextDrawAt = now;
        try { P.wx.setPreferredFramesPerSecond?.(Math.min(60,rate)); } catch (_) {}
      }
      if (idle && !rateChanged && this.nextDrawAt != null) return;
      const due = this.nextDrawAt ?? now;
      const uncappedWeb = !!P.web && playing && rate >= 120;
      const tolerance = P.web ? 2.5 : 1;
      if (!uncappedWeb && now + tolerance < due) return;
      this.nextDrawAt = uncappedWeb ? now : YY.nextFrameDue(due,now,rate);
      const raw = (now - (this.lastDraw ?? now)) / 1000;
      this.lastDraw = now;
      if(playing && raw>0 && this.frameSample){
        const sample=this.frameSample;
        sample.count++;
        if(raw>.05)sample.slow++;
        sample.buckets[Math.min(100,Math.round(raw*1000))]++;
      }
      // Trim secondary effects before reducing the display resolution.
      if (playing && raw > 0 && (this.R.quality || this.canRestoreDensity)) {
        const sample = Math.min(raw, .1);
        this.frameAvg = (this.frameAvg ?? 1 / targetFps) * .9 + sample * .1;
        this.slowDrawTime = this.frameAvg > .024 ? (this.slowDrawTime || 0) + sample : 0;
        if(this.slowDrawTime>.85)this.R.reducedEffects=true;
        this.severeTime=this.frameAvg>.027?(this.severeTime||0)+sample:0;
        this.smoothTime=this.frameAvg<.019?(this.smoothTime||0)+sample:0;
        if(this.R.quality){
          if(this.smoothTime>8)this.R.reducedEffects=false;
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
      if(this.highlight?.outro){
        if(!screen&&!portrait)this.highlight.drawOutro(this.R,Math.min(.05,raw));
        else this.highlight.outro=null;
      }
      u.draw(now);
      P.web?.syncButtons(u);
    },
    frame() {
      this.raf = null;
      if (!this.running || P.hidden()) return;
      try {
        const now = P.now();
        if(this.health.throttled(now))return;
        this.reconcileViewport(now); this.rawDt = Math.max(0, (now - this.last) / 1000); this.last = now;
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
        if (this.net.status !== 'closed' && now >= (this.nextNetworkAt ?? now)) {
          this.nextNetworkAt = now + NETWORK_INTERVAL;
          this.net.update();
        }
        if (now >= (this.nextBookingCheck ?? 0)) {
          this.nextBookingCheck = now + 500;
          this.refreshCharTrial();
          this.bookings.tick();
        }
        if (this.qrExpiresAt && Date.now() >= this.qrExpiresAt) {
          this.qrExpiresAt = null;
          if (['announcement', 'groupInvite'].includes(this.screen)) this.requestDraw();
        }
        this.drawFrame(now);
        if (now + 1 >= (this.nextAudioAt ?? now)) {
          const audioDt = Math.min(.1, (now - (this.lastAudio ?? now)) / 1000);
          this.nextAudioAt = now + AUDIO_INTERVAL;
          this.lastAudio = now;
          this.updateSoundscape(audioDt);
          const onCourt=!this.screen&&!this.paused&&this.inGame()&&!this.ui.isPortrait;
          if (onCourt) A.prewarmCourt();
          const audibleMatch = onCourt ? (this.isOnline() ? this.view : this.match) : null;
          A.updateSkillField(audibleMatch);
          A.checkRecovery(audibleMatch, YY.C.STAM_FRESH);
          A.update();
        }
        if (this.storageFailed && !this.inGame() && now>=this.retryWriteAt && P.retryWrites) {
          this.retryWriteAt=now+30000;
          if (P.retryWrites()) {
            this.storageFailed=false;
            account.cacheError=false;
            this.telemetry.event('storage_recovered',{});
          }
        }
        if (P.takeStorageError() && !this.storageFailed) {
          this.storageFailed=true;
          this.retryWriteAt=now+10000;
          this.telemetry.event('storage_error',{mode:this.mode});
          P.toast('进度保存失败，请检查设备存储空间');
        }
        if (this.mode==='attract'&&YY.Profile.d.tournament.run)this.recoverCup();
        if (this.pendingRally) this.offerRally();
        this.health.checkUpdate(now);
        this.health.healthy();
      } catch (err) {
        this.health.recover(err);
      } finally {
        if (this.running && !P.hidden() && this.raf==null) this.raf = requestAnimationFrame(this.onFrame);
      }
    },
    destroy() { P.wx.offError?.(this.onGlobalError); P.wx.offUnhandledRejection?.(this.onGlobalRejection); if(this.nativeViewport)P.wx.offDeviceOrientationChange?.(this.onOrientation); this.closeCommunity(); this.recommend?.destroy(); P.resultNativeAd?.destroy(); P.resultAd?.destroy(); P.cupRewardAd?.destroy(); account.dispose(); this.ui.closeDialog(); this.ui.hideUserInfoButton?.(); this.running = false; if (this.raf != null) cancelAnimationFrame(this.raf); this.raf = null; this.net.close(); this.input.releaseAll(); A.destroy(); },
  };
  Object.assign(app, YY.createGameplay((fn, ms) => app.defer(fn, ms)));
  const handleEvent=app.handleEvent;
  app.handleEvent=function(e,m){
    if(this.firstShots && this.mode!=='attract' && e.type==='hit' && !e.feed && !e.device && !e.dirty && e.p===(this.isOnline()?this.playerIndex:0)){
      const name=e.serve?'first_serve':'first_return';
      if(!this.firstShots[name]){
        this.firstShots[name]=true;
        this.telemetry?.event(name,{mode:this.courtKind||this.mode,ms:Math.round(P.now()-this.started),launchMs:Math.round(P.now()),court:m.courtMode||'2d'});
      }
    }
    if(this.mode==='ai' && !m.tournament && m===this.match){
      if(e.type==='point' && e.loser===0 && (this.warmup || this.level==='easy')){
        const tip=e.reason==='出界'?'下一拍试试吊球，缩短落点':e.kind==='error'?'早点到位，用高远把球挑过网':'先向落点移动，球到肩前再点高远';
        if(this.lastMistake===tip && m.courtMode!=='3d')
          this.practiceTip=e.reason==='出界'?'shots':e.kind==='error'?'timing':'return';
        this.lastMistake=tip;
        e={...e,reason:tip};
      }
      if(this.warmup && e.type==='serveReady' && !e.first){
        const hint=m.players[0].energy>=YY.SKILLS.shensuo.cost?'长拍已就绪，来球时点长拍':e.server===0?'点高远发球，松手回中':'看落点移动，球到肩前点高远';
        this.R.showBanner('毛毛教练',hint,'#ffcf4a',1.8);
      }
    }
    return handleEvent.call(this,e,m);
  };
  require('./academy')(app, YY);
  require('./onboarding').install(app, P);
  require('./achievement-goals')(app, YY);
  require('./tournament-play')(app,YY,P);
  // Block direct entry too (e.g. invites and delayed matchmaking callbacks).
  for (const name of ['startAI','startLocal','startMatchmaking','connectOnline','playTournamentRound','startPractice','startTraining','startAcademyMatch']) {
    const start = app[name];
    app[name] = function (...args) {
      if (this.guideState.required && !(name==='startTraining' && args[1]?.transient) && !(name==='startAI' && args[2]?.warmup)) return P.toast('请先完成或跳过新手教程');
      return start.apply(this,args);
    };
  }
  require('./forge-preview')(app);
  app.prismQualified=()=>!!(YY.Profile.d?.skins?.prism||account.user?.prism||YY.Tournament?.hasMastersClear?.(YY.Profile.d?.tournament,'xiaohong'));
  app.prismOutfit=()=>{
    const local=YY.Profile.d?.skins?.prism;
    if(local==='on'||local==='off')return local;
    const remote=account.user?.prism;
    return remote==='on'||remote==='off'?remote:undefined;
  };
  app.setPrismOutfit=state=>{
    if(!['on','off'].includes(state))return false;
    if(!app.prismQualified())return false;
    YY.Profile.d.skins={...(YY.Profile.d.skins||{}),prism:state};
    YY.Profile.save();
    if(account.user)account.acceptUser({...account.user,prism:state});
    app.requestDraw();
    return true;
  };
  app.tideQualified=()=>!!(YY.Profile.d?.skins?.tide||account.user?.tide||YY.Retention?.hasSevenDayClear?.(YY.Profile.d));
  app.tideOutfit=()=>{
    const local=YY.Profile.d?.skins?.tide;
    if(local==='on'||local==='off')return local;
    const remote=account.user?.tide;
    return remote==='on'||remote==='off'?remote:undefined;
  };
  app.setTideOutfit=state=>{
    if(!['on','off'].includes(state))return false;
    if(!app.tideQualified())return false;
    YY.Profile.d.skins={...(YY.Profile.d.skins||{}),tide:state};
    YY.Profile.save();
    if(account.user)account.acceptUser({...account.user,tide:state});
    app.requestDraw();
    return true;
  };
  app.lunaQualified=()=>!!(YY.Profile.d?.skins?.luna||account.user?.luna||YY.Tournament?.hasMastersClear?.(YY.Profile.d?.tournament,'xingxing'));
  app.lunaOutfit=()=>{
    const local=YY.Profile.d?.skins?.luna;
    if(local==='on'||local==='off')return local;
    const remote=account.user?.luna;
    return remote==='on'||remote==='off'?remote:undefined;
  };
  app.setLunaOutfit=state=>{
    if(!['on','off'].includes(state))return false;
    if(!app.lunaQualified())return false;
    YY.Profile.d.skins={...(YY.Profile.d.skins||{}),luna:state};
    YY.Profile.save();
    if(account.user)account.acceptUser({...account.user,luna:state});
    app.requestDraw();
    return true;
  };
  app.vibeQualified=()=>!!(YY.Profile.d?.skins?.vibe||account.user?.vibe||YY.Tournament?.hasMastersClear?.(YY.Profile.d?.tournament,'ranran'));
  app.vibeOutfit=()=>{
    const local=YY.Profile.d?.skins?.vibe;
    if(local==='on'||local==='off')return local;
    const remote=account.user?.vibe;
    return remote==='on'||remote==='off'?remote:undefined;
  };
  app.setVibeOutfit=state=>{
    if(!['on','off'].includes(state))return false;
    if(!app.vibeQualified())return false;
    YY.Profile.d.skins={...(YY.Profile.d.skins||{}),vibe:state};
    YY.Profile.save();
    if(account.user)account.acceptUser({...account.user,vibe:state});
    app.requestDraw();
    return true;
  };
  app.tempestQualified=()=>!!(YY.Profile.d?.skins?.tempest||account.user?.tempest||YY.Tournament?.hasMastersClear?.(YY.Profile.d?.tournament,'lingfeng'));
  app.tempestOutfit=()=>{
    const local=YY.Profile.d?.skins?.tempest;
    if(local==='on'||local==='off')return local;
    const remote=account.user?.tempest;
    return remote==='on'||remote==='off'?remote:undefined;
  };
  app.setTempestOutfit=state=>{
    if(!['on','off'].includes(state))return false;
    if(!app.tempestQualified())return false;
    YY.Profile.d.skins={...(YY.Profile.d.skins||{}),tempest:state};
    YY.Profile.save();
    if(account.user)account.acceptUser({...account.user,tempest:state});
    app.requestDraw();
    return true;
  };
  const localSkins=require('./skin-catalog').allSpecialSkins().filter(skin=>skin.setOutfit);
  app.localSkinIdentity=(user,seat)=>{
    let next=app.forgeIdentity(user,seat);
    if(seat!==(app.isOnline()?app.playerIndex:0))return next;
    // Respect switching back to Classic even if the last room snapshot still has the outfit on.
    for(const skin of localSkins){
      const state=skin.state(app);
      if(state&&state!==next?.[skin.id])next={...next,[skin.id]:state};
    }
    return next;
  };
  YY.forgeActive=()=>app.forgeOutfit()==='on';
  YY.prismActive=()=>app.prismOutfit()==='on';
  YY.tideActive=()=>app.tideOutfit()==='on';
  YY.lunaActive=()=>app.lunaOutfit()==='on';
  YY.vibeActive=()=>app.vibeOutfit()==='on';
  YY.tempestActive=()=>app.tempestOutfit()==='on';
  YY.isTouch = () => true;
  return app;
};
