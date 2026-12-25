'use strict';

const { lessons, openingRally, longRacket, staminaPlan } = require('./court-lessons');
const {gearLesson}=require('./court-gear');
const tour = require('./guide-tour');
const KEY = 'yuyue.courtGuide.v3';
const PREVIOUS_KEY = 'yuyue.courtGuide.v2';
const VENUE = 'arena';
const ROUTE = [
  lessons.find(lesson => lesson.id === 'move'), openingRally,
  lessons.find(lesson => lesson.id === 'energy'),
  { id: 'loadout', name: '出战搭配', icon: 'shirt', steps: ['passive', 'active'] },
  // Appending keeps every v3 checkpoint, including former graduates who
  // resume directly at the new practical.
  longRacket,
];

function validStep(lesson, step) {
  return Number.isInteger(step) && step >= 0 && step < lesson.steps.length;
}

function install(app, platform) {
  const current = platform.read(KEY, null);
  const previous = current ? null : platform.read(PREVIOUS_KEY, null);
  const saved = current || previous;
  const steps = {};
  for (const lesson of [...app.academyLessons,longRacket,staminaPlan,gearLesson]) {
    const step = saved?.steps?.[lesson.id];
    if (validStep(lesson, step)) steps[lesson.id] = step;
  }
  // Older stamina lessons started with a standalone jump and ended on a smash.
  if(steps.staminaPlan!=null&&saved?.courtPracticeVersion!==1)
    steps.staminaPlan=[0,1,2,3,0][steps.staminaPlan];
  const electiveDone={};
  for(const id of ['stamina','timing','gear'])electiveDone[id]=saved?.electiveDone?.[id]===true;
  const index = saved?.route?.stage;
  // The old three-chapter graduate enters at the new loadout visit. In the old
  // rally, the third checkpoint is where the additional strokes now begin.
  const stage = Number.isInteger(index) && index >= 0 && index <= (previous ? 3 : ROUTE.length) ? index : 0;
  const step = ROUTE[stage] && validStep(ROUTE[stage], saved?.route?.step) ? saved.route.step : 0;
  // Capture first-install status before settings, a new profile or login can
  // be written. Explicit unfinished checkpoints take precedence on relaunch.
  const tourStep = stage === ROUTE.length && Number.isInteger(saved?.tour) &&
    saved.tour >= 0 && saved.tour <= tour.steps.length ? saved.tour : 0;
  // Saves waiting at the retired quiz have already finished the entire tour.
  const finishedTour = current?.required === true && tourStep === tour.steps.length;
  const required = !platform.web && !finishedTour && (current?.required === true ||
    (!saved && !platform.read('yuyue.onboarding.v1', null) && !app.account.legacy &&
      !app.account.user && !platform.read('yuyue.settings', null)));
  app.guideState = {
    required, tour:tourStep, graduated:finishedTour || (!required && current?.graduated===true),
    skipped:!required && current?.skipped===true && tourStep<tour.steps.length,
    seen: !!saved, courtPracticeVersion:1, steps, electiveDone, last: saved?.last, route: { stage, step },
    started: !!saved?.started || stage > 0 || step > 0,
    matchComplete: stage === ROUTE.length && current?.matchComplete === true,
    movementChosen: !!current?.movementChosen || !!previous && (stage > 0 || step > 0),
  };
  const write = () => platform.write(KEY, app.guideState);
  if (finishedTour || (required && !saved)) write();
  tour.install(app, write, cue, () => finishIntro(false));
  const markSeen = () => {
    if (!app.guideState.seen) { app.guideState.seen = true; write(); }
  };
  function cue(name) {
    app.guideCue = name;
    app.requestDraw();
  }
  function fromHome(name) {
    app.show('menu');
    cue(name);
  }
  function finishIntro(skipped) {
    app.telemetry?.event('tutorial_end',{skipped,stage:app.guideState.route.stage,tour:app.guideState.tour});
    Object.assign(app.guideState, { required:false, seen:true, skipped, graduated:!skipped });
    write();
    if (app.inGame()) app.startAttract(app.onboardingVenue);
    app.leaveOnboarding();
    if (!skipped) platform.toast('新手教程已完成！');
    const invite = app.guideInvite;
    app.guideInvite = null;
    if (invite?.room) app.invite(invite.room);
    else if (invite?.booking) app.bookings.enter('mine');
  }
  app.bypassOnboardingForInvite = function () {
    if (!this.guideState.required) return;
    Object.assign(this.guideState, { required: false, seen: true, skipped: true, graduated: false });
    write();
    if (this.guideCue) this.guideCue = null;
    this.onboardingPending = false;
  };
  app.syncGuideWithSave = function (save) {
    if (!this.guideState.required) return;
    const p = save?.profile;
    const hasProgress = (p?.battles?.total > 0) ||
      Object.keys(p?.stages || {}).length > 0 ||
      Object.values(p?.tournament?.records || {}).some(r => r?.played > 0) ||
      Object.values(p?.aiChallenges?.wins || {}).some(v => Object.values(v || {}).some(n => n > 0));
    if (!hasProgress) return;
    Object.assign(this.guideState, { required: false, seen: true, graduated: true, skipped: false });
    write();
    if (this.guideCue) this.guideCue = null;
    this.onboardingPending = false;
  };
  app.requestSkipOnboarding = function () {
    if (!this.guideState.required || this.ui.activeDialog) return;
    this.ui.openDialog({
      title:'确定跳过新手教程？', icon:'book', bodyHeight:52,
      body:'建议先完成教程，练好移动、击球和技能搭配再开赛。跳过后，随时可以从大厅继续学习。',
      cancel:'继续教程', action:'确认跳过', preferCancel:true,
      submit:() => { if (this.guideState.required) finishIntro(true); },
    });
  };
  function nextGuideTab() {
    if (app.guideState.route.stage < ROUTE.length) return 'route';
    return app.guideState.required || app.guideState.skipped ? 'tour' : 'match';
  }

  app.saveGuideStep = function (id, index) {
    Object.assign(this.guideState, { seen: true, last: id });
    this.guideState.steps[id] = index;
    write();
  };
  app.clearGuideStep = function (id) {
    delete this.guideState.steps[id];
    write();
  };
  app.saveOnboardingStep = function (step) {
    this.guideState.route.step = step;
    write();
  };

  app.openOnboarding = function (back = 'menu') {
    markSeen();
    this.telemetry?.event('tutorial_open',{stage:this.guideState.route.stage,required:this.guideState.required});
    this.onboardingBack = back;
    this.guideEntryTrail = (this.pageTrail || ['menu']).slice();
    this.onboardingVenue = this.R.venueId;
    this.guideDestination = 'tournament';
    this.guideAward = '';
    this.guideOpponent=null;
    this.returnToOnboarding(nextGuideTab());
  };
  app.returnToOnboarding = function (tab = this.guideTab || 'route') {
    this.guideCue = null;
    this.guideTipExtra = false;
    this.guideTalkAt = -Infinity;
    if (this.inGame()) this.startAttract(VENUE);
    else this.R.setVenue(VENUE);
    if (this.guideState.required) tab = nextGuideTab();
    if (tab === 'tour') return this.resumeTour();
    this.guideTab = tab;
    if (tab==='match') for(const id of this.guideRivals())this.ui.YY.CharacterSprites?.load(id,['portrait']);
    if (tab==='route' && ROUTE[this.guideState.route.stage]?.id==='longRacket')this.ui.YY.CharacterSprites?.load('dingding',['portrait']);
    this.pageTrail = (this.guideEntryTrail || ['menu']).slice();
    this.show('courtGuide');
  };
  app.leaveOnboarding = function () {
    if (this.guideState.required) return this.returnToOnboarding();
    this.guideCue = null;
    if (this.onboardingVenue) this.R.setVenue(this.onboardingVenue);
    this.pageTrail = (this.guideEntryTrail || ['menu']).slice();
    this.show(this.onboardingBack || 'menu');
  };
  app.resumeOnboarding = function () {
    if (this.screen !== 'courtGuide') return;
    const { stage, step } = this.guideState.route;
    const lesson = ROUTE[stage];
    if (!lesson) return this.returnToOnboarding('match');
    if (!this.guideState.started) { this.guideState.started = true; write(); }
    if (lesson.id === 'move' && !this.guideState.movementChosen) return fromHome('settingsDoor');
    if (lesson.id === 'loadout') {
      this.teamPeek = this.myChar();
      return fromHome('teamDoor');
    }
    this.startLesson(lesson.id, step, true);
  };
  app.finishOnboardingLesson = function (awards = []) {
    const stage = this.guideState.route.stage + 1;
    this.guideState.route = { stage, step: 0 };
    this.guideAward = awards[0]?.name || '';
    write();
    if(stage===ROUTE.length)this.guideOpponent=null;
    this.returnToOnboarding(nextGuideTab());
    if (ROUTE[stage]?.id === 'loadout') this.resumeOnboarding();
  };
  app.finishGuideMatch = function () {
    if (this.guideState.route.stage !== ROUTE.length || this.guideState.matchComplete) return;
    this.guideState.matchComplete = true;
    write();
  };
  app.replayOnboarding = function () {
    this.guideState.route = { stage: 0, step: 0 };
    this.guideState.tour = 0;
    this.guideState.matchComplete = false;
    this.guideState.movementChosen = false;
    this.guideAward = '';
    this.guideTab = 'route';
    write();
    this.resumeOnboarding();
  };
  app.startGuideElective = function (id) {
    this.guideTab = 'advanced';
    if(!['stamina','timing','gear','placement'].includes(id))return;
    const key=id==='stamina'?'staminaPlan':id==='gear'?gearLesson.id:id;
    const step=this.guideState.steps[key] ?? 0;
    this.startLesson(id,step,false,true);
  };
  app.finishElective = function (id) {
    this.guideState.electiveDone[id]=true;
    write();
  };
  app.findQuickDuel = function () {
    this.leaveOnboarding();
    fromHome('battleDoor');
  };
  app.guideRivals = function () {
    const ids=['lingfeng','canglan','dingding','xingxing'].filter(id=>id!==this.myChar()).slice(0,3);
    if(this.guideOpponent && this.guideOpponent!==this.myChar() && !ids.includes(this.guideOpponent))ids[2]=this.guideOpponent;
    return ids;
  };
  app.openGuideClassroom = function () {
    const { last, steps } = this.guideState;
    const resume = this.academyLessons.find(lesson => lesson.id === last && steps[lesson.id] != null);
    const pick = resume || this.nextCoreLesson() || this.academyCore[0];
    this.academyPick = pick.id;
    this.academyTab = pick.advanced ? 'advanced' : 'core';
    this.openAcademy('courtGuide');
  };
  app.backFromGuideModule = function () {
    this.show(this.pageTrail?.at(-2) === 'courtGuide' ? 'courtGuide' : 'menu');
  };

  app.offerOnboarding = function () {
    if (!this.onboardingPending || this.screen !== 'menu' || this.ui.isPortrait) return;
    this.onboardingPending = false;
    if (!this.guideState.required && (this.guideState.seen || platform.read('yuyue.onboarding.v1', null) || this.account.legacy || this.account.user || platform.read('yuyue.settings', null))) return;
    cue('welcome');
  };
  app.endGuideCue = function () {
    if (this.guideCue === 'welcome') markSeen();
    cue(null);
  };

  // Each focus points to buttons created by the current screen. Their normal
  // handlers still own navigation, settings, inspection and profile writes.
  app.guideInstruction = function () {
    const a = this, u = a.ui, Y = u.YY;
    const next = name => () => cue(name);
    const keepKit = () => { u.closeKitPicker(); a.finishOnboardingLesson(); };
    const retain = a.guideState.required && a.guideCue !== 'saveKit' ? null : { label: '保留原搭配', act: keepKit };
    if (u.info && u.picker && ['fit', 'saveKit'].includes(a.guideCue)) {
      return { ids: ['skill-info-close'], quiet: true, title: '看完招式图鉴，点关闭回到搭配。' };
    }
    switch (a.guideCue) {
      case 'tour': return a.tourNote();
      case 'welcome':
        if (a.guideState.required) return { ids:['onboarding-open'],
          title:a.guideState.started?'接着上次练':'我是毛毛教练！',
          text:a.guideState.started?'点「继续教程」，从上次的步骤接着练。熟悉操作后再开赛，会更容易接住来球。':'先打 3 分试试手感，或点「新手教程」跟我练移动和击球。',
          footer:a.guideInvite?'邀请已保留':'进度自动保存' };
        return { ids: ['onboarding-open'], title: '初次见面，我是毛毛！', text: '右侧可参加锦标赛，左侧点球友配招。跟我点开「新手教程」练移动和击球吧！',
          loose: true, alternate: { label: '稍后再学', act: () => a.endGuideCue() } };
      case 'settingsDoor':
        return { ids: ['settings'], title: '先选一个顺手的走法', text: '点大厅上方的「设置」。以后想换移动方式，也从这里进。', after: next('movement') };
      case 'movement':
        return { ids: ['movectl-pad', 'movectl-stick'], title: '选好就上场', text: '左右方向键按住就走，松手就停。浮动摇杆轻推慢走，推远加速。点一种试试。', after: () => {
          a.guideState.movementChosen = true;
          write();
          a.startLesson('move', a.guideState.route.step, true);
        } };
      case 'teamDoor':
        return { ids: ['profile-card'], title: '回大厅，找你的球友', text: '点左侧的出战角色。每位球友都有 1 个被动技能和 3 个主动技能。', after: next(a.guideState.route.step ? 'active' : 'passive') };
      case 'passive':
        return { ids: ['passive-info'], title: '先看被动技能', text: '点角色下方的「被动」图标，查看它的触发条件。满足条件就会生效。', after: next('readPassive') };
      case 'readPassive':
        return { ids: ['skill-info-close'], quiet: true, title: '读完技能说明，点亮起的关闭键继续。', after: () => { a.saveOnboardingStep(1); cue('active'); } };
      case 'active':
        return { ids: Y.char(a.teamPeek || a.myChar()).acts.map(id => 'kit-info-' + id), title: '三种主动，最多带两个', text: '点一个主动技能，进入出战搭配。左侧可查招式和能量消耗，右侧可更换携带的技能。', after: next('fit') };
      case 'fit': {
        const p = u.picker;
        if (!p) return;
        if (!p.sel.includes(null)) return { ids: ['kit-slot-0', 'kit-slot-1'], title: '腾出一个技能位', text: '上面两格对应场上的技能键。点想换的那一格，先把它腾空。', alternate: retain };
        const available = Y.char(p.char).acts.filter(id => !p.initialKit.includes(id));
        return { ids: available.map(id => 'pick-' + id), title: '给空位装上招式', text: '点列表里的新招填入空位。左侧可看效果，也能打开「招式图鉴」。', after: next('saveKit'), alternate: retain };
      }
      case 'saveKit':
        return { ids: ['kit-ok'], title: '保存出战搭配', text: '点「保存搭配」，下次上场就能用新组合。也可以保留原搭配。', after: () => a.finishOnboardingLesson(), alternate: retain };
      case 'battleDoor':
        return { ids: ['battle'], title: '准备打一场', text: '点大厅右边的「自由对战」。训练场和羽球课堂也在这里。', after: next('quickDuel') };
      case 'quickDuel':
        return { ids: ['ai'], title: '从这里开始快速对决', text: '点「快速对决」，选好对手和难度就能开球。' };
    }
  };
}

module.exports = { install, KEY, VENUE, ROUTE };
