'use strict';

const { lessons, openingRally } = require('./court-lessons');
const KEY = 'yuyue.courtGuide.v2';
const VENUE = 'arena';
const ROUTE = [lessons.find(lesson => lesson.id === 'move'), openingRally, lessons.find(lesson => lesson.id === 'energy')];

function validStep(lesson, step) {
  return Number.isInteger(step) && step >= 0 && step < lesson.steps.length;
}

function install(app, platform) {
  const saved = platform.read(KEY, null);
  const steps = {};
  for (const lesson of app.academyLessons) {
    const step = saved?.steps?.[lesson.id];
    if (validStep(lesson, step)) steps[lesson.id] = step;
  }
  const index = saved?.route?.stage;
  const stage = Number.isInteger(index) && index >= 0 && index <= ROUTE.length ? index : 0;
  const step = ROUTE[stage] && validStep(ROUTE[stage], saved?.route?.step) ? saved.route.step : 0;
  app.guideState = { seen: !!saved, steps, last: saved?.last, route: { stage, step } };
  const write = () => platform.write(KEY, app.guideState);

  app.saveGuideStep = function (id, index) {
    Object.assign(this.guideState, { seen: true, last: id });
    this.guideState.steps[id] = index;
    write();
  };
  app.clearGuideStep = function (id) {
    delete this.guideState.steps[id];
    write();
  };

  app.openOnboarding = function (back = 'menu') {
    if (!this.guideState.seen) {
      this.guideState.seen = true;
      write();
    }
    this.onboardingBack = back;
    this.onboardingVenue = this.R.venueId;
    this.guideDestination = 'battle';
    this.guideAward = '';
    this.returnToOnboarding();
  };
  app.returnToOnboarding = function () {
    if (this.inGame()) this.startAttract(VENUE);
    else this.R.setVenue(VENUE);
    this.guideLine = 0;
    this.guideSpokeAt = -Infinity;
    this.show('courtGuide');
  };
  app.leaveOnboarding = function () {
    if (this.onboardingVenue) this.R.setVenue(this.onboardingVenue);
    this.show(this.onboardingBack || 'menu');
  };
  app.resumeOnboarding = function () {
    if (this.screen !== 'courtGuide') return;
    const { stage, step } = this.guideState.route;
    if (!ROUTE[stage]) return this.startAcademyMatch('courtGuide');
    this.startLesson(ROUTE[stage].id, step, true);
  };
  app.saveOnboardingStep = function (step) {
    this.guideState.route.step = step;
    write();
  };
  app.finishOnboardingLesson = function (awards) {
    this.guideState.route = { stage: this.guideState.route.stage + 1, step: 0 };
    write();
    this.guideAward = awards[0]?.name || '';
    this.returnToOnboarding();
  };
  app.replayOnboarding = function () {
    this.guideState.route = { stage: 0, step: 0 };
    write();
    this.guideAward = '';
    this.resumeOnboarding();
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
    if (this.guideState.seen || platform.read('yuyue.onboarding.v1', null) || this.account.legacy || this.account.user || platform.read('yuyue.settings', null)) return;
    this.openOnboarding();
  };
}

module.exports = { install, KEY, VENUE, ROUTE };
