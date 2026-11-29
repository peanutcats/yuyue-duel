/* 网页教程复用比赛和课程判定，进度独立保存在浏览器。 */
(function (G) {
  'use strict';
  const Y = G.YY, A = G.App, { lessons, titles, CourtLesson } = Y.CourtGuide;
  const $ = id => document.getElementById(id);
  const storageKey = 'yuyue.web.courtGuide.v2';
  const read = key => { try { return Y.platform.getStorage(key); } catch (_) { return null; } };
  let raw;
  try { raw = JSON.parse(read(storageKey)); } catch (_) {}
  const state = { seen: raw?.seen === true, last: null, steps: {}, done: {} };
  for (const lesson of lessons) {
    const step = raw?.steps?.[lesson.id];
    if (Number.isInteger(step) && step >= 0 && step < lesson.steps.length) state.steps[lesson.id] = step;
    if (raw?.done?.[lesson.id] === true) state.done[lesson.id] = true;
    if (raw?.last === lesson.id) state.last = lesson.id;
  }
  const pastPlay = ['yuyue.sixteen.profile', 'yuyue.web.quick', 'yuyue.courtMode', 'yuyue.onboarding.v1'].some(key => read(key) != null);
  const save = () => { try { Y.platform.setStorage(storageKey, JSON.stringify(state)); } catch (_) {} };
  let firstVisit = !state.seen && !pastPlay && !new URLSearchParams(G.location.search).has('room');
  let initialized = false;
  let selected = lessons[0];
  A.academyBack = 'menu';
  const hud = $('academyHud'), touch = $('touch'), coach = $('academyCoach'), slow = $('academySlow');
  const stepProgress = $('academyStepProgress');
  const promptNode = $('academyPrompt'), stepNode = $('academyStep'), resourceNode = $('academyResource');
  const start = $('academyStart'), leave = $('academyLeave'), quitButton = $('btnQuit');
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const find = id => lessons.find(lesson => lesson.id === id);

  function lessonControls(app, player) {
    const isTouch = () => app.guideRun.input === 'touch';
    const stroke = direction => player.map[direction].slice(0, 2).map(Y.keyName).join(' 或 ');
    const gestureKeys = {
      firstGate: ['left', 'skill2', '放第一扇星门'], secondGate: ['right', 'skill2', '放第二扇星门'],
      swipe: ['up', 'clear', '把高远球打深'], lane3d: ['right', 'clear', '打向右侧边线'],
    };
    return {
      move(direction) {
        if (!isTouch()) return '按住 ' + stroke(direction);
        const glyph = { left: '左', right: '右', forward: '上' }[direction];
        return player.court3D ? '向' + glyph + '推左侧摇杆' : '按住' + glyph + '方向键';
      },
      press(action, name) {
        return isTouch() ? '点「' + name + '」' : '按 ' + Y.keyName(player.map[action][0]) + '（' + name + '）';
      },
      aim(step, touchHint) {
        if (isTouch()) return touchHint;
        const [dir, action, goal] = gestureKeys[step];
        const key = dir === 'up' ? 'W' : Y.keyName(player.map[dir][0]);
        return '按住 Shift + ' + key + '，再按 ' + Y.keyName(player.map[action][0]) + '，' + goal + '。';
      },
    };
  }

  function renderDirectory() {
    setText($('academyLesson'), selected.name);
    setText($('academyGoal'), selected.goal);
    setText($('academyTrack'), (selected.advanced ? '进阶课' : '基础课') + ' · ' + (selected.mode === '3d' ? '3D 纵深' : '2D 横版'));
    const checkpoint = state.steps[selected.id];
    $('academySequence').innerHTML = selected.steps.map((step, i) => {
      const done = checkpoint == null ? state.done[selected.id] : i < checkpoint;
      return `<li${done ? ' class="complete"' : checkpoint === i ? ' aria-current="step"' : ''}>${titles[step]}</li>`;
    }).join('');
    setText(start, checkpoint != null ? '继续练习' : state.done[selected.id] ? '重新练习' : '开始练习');
    for (const [advanced, list, count] of [[false, 'academyCore', 'academyCoreCount'], [true, 'academyAdvanced', 'academyAdvancedCount']]) {
      const series = lessons.filter(lesson => !!lesson.advanced === advanced);
      setText($(count), series.filter(lesson => state.done[lesson.id]).length + ' / ' + series.length);
      $(list).innerHTML = series.map(l => {
        const status = state.done[l.id] ? '已完成' : state.steps[l.id] != null ? '进行中' : '';
        return `<li><button type="button" data-lesson="${l.id}" aria-pressed="${l === selected}"><b>${l.name}</b><span>${status}</span></button></li>`;
      }).join('');
    }
  }

  function updateHud(app) {
    const run = app.guideRun, pr = app.practice;
    const visible = run && !app.screen;
    hud.classList.toggle('hidden', !visible);
    if (!visible) return;
    const prompt = pr.prompt();
    const phase = pr.phase === 'feedback' ? pr.retry ? 'retry' : 'done' : pr.gate || pr.phase === 'assist' ? 'ready' : 'watch';
    hud.dataset.phase = phase;
    setText(stepNode, `${pr.ok + 1} / ${run.lesson.steps.length} · ${pr.title}`);
    setText(promptNode, pr.coachFor > 0 ? pr.coachTip : prompt.text);
    const id = run.lesson.id, metric = ['stamina', 'footwork'].includes(id) ? 'stamina' : ['energy', 'placement'].includes(id) ? 'energy' : null;
    setText(resourceNode, metric ? (metric === 'stamina' ? '体力 ' : '能量 ') + Math.floor(pr.player[metric]) : '');
    if (stepProgress.max !== run.lesson.steps.length) stepProgress.max = run.lesson.steps.length;
    const progress = pr.ok + (phase === 'done' ? 1 : 0);
    if (stepProgress.value !== progress) stepProgress.value = progress;
    setText(coach, pr.freeTiming ? '跟练' : '提示');
    coach.disabled = pr.phase === 'feedback';
    setText(slow, run.slow ? '0.65×' : '1×');
    if (slow.getAttribute('aria-pressed') !== String(run.slow)) slow.setAttribute('aria-pressed', String(run.slow));
    const actions = pr.actions;
    for (const el of run.touchButtons) {
      const action = el.dataset.action;
      el.classList.toggle('hidden', !actions.includes(action));
      el.classList.toggle('lesson-cue', prompt.key === action);
    }
    if (run.movePad) {
      run.movePad.classList.toggle('hidden', !pr.moveEnabled);
      run.movePad.classList.toggle('lesson-cue', pr.moveEnabled && !!(prompt.direction || prompt.axis));
    }
  }

  A.openAcademy = function () {
    if (this.inGame()) return;
    this.academyBack = this.screen || 'menu';
    const resume = find(state.last);
    selected = resume && state.steps[resume.id] != null ? resume : lessons.find(lesson => !state.done[lesson.id]) || lessons[0];
    this.show('academy');
  };
  A.startLesson = function (id, checkpoint = 0) {
    const lesson = find(id);
    if (!lesson) return;
    const mode = lesson.mode || '2d';
    const step = Number.isInteger(checkpoint) && checkpoint >= 0 && checkpoint < lesson.steps.length ? checkpoint : 0;
    this.webUI.trial = null;
    this.startTraining({ char: lesson.char || 'lingfeng', skills: !!lesson.kit, hint: true }, { courtMode: mode, kit: lesson.kit, transient: true });
    this.R.banner = null;
    this.R.setVenue('arena');
    const player = this.ctrlFor[0];
    if (Y.isTouch() && id === 'rallyPlan') {
      Y.Input.setCtrls([player]);
      Y.buildTouch(touch, [player], 'solo', { courtSwipe: true });
    }
    selected = lesson;
    this.guideRun = { lesson, slow: false, input: Y.isTouch() ? 'touch' : 'keyboard',
      touchButtons: [...touch.querySelectorAll('[data-action]')], movePad: touch.querySelector('.move-pad') };
    this.practice = new CourtLesson(this, Y, lesson, step, index => {
      if (index < lesson.steps.length) { state.steps[id] = index; save(); }
    }, lessonControls(this, player));
    const practice = this.practice, move = player.move.bind(player), strafe = player.strafe.bind(player);
    player.move = () => practice.moveEnabled ? move() : 0;
    player.strafe = () => practice.moveEnabled ? strafe() : 0;
    state.seen = true;
    state.last = id;
    state.steps[id] = step;
    save();
    updateHud(this);
  };

  const tick = A.tick;
  A.tick = function (dt) {
    const practice = this.practice, run = this.guideRun;
    if (!run) return tick.call(this, dt);
    if (practice.gate === 'position') {
      this.R.capture(this.match);
      practice.positionPlayer(dt);
      for (const e of this.match.events.splice(0)) this.handleEvent(e, this.match);
      return;
    }
    if (!practice.allowTick(this.ctrlFor[0], dt)) return;
    tick.call(this, dt * (run.slow ? .65 : 1));
    if (!practice.done) return;
    const id = run.lesson.id, next = lessons[lessons.indexOf(run.lesson) + 1];
    state.done[id] = true;
    delete state.steps[id];
    save();
    this.paused = true;
    Y.Input.releaseAll();
    setText($('academyCompleteName'), run.lesson.name);
    setText($('academyNext'), next ? '下一课 · ' + next.name : '前往快速对战');
    this.show('academyComplete');
  };

  const reset = A.reset, draw = A.render, quit = A.quit, restart = A.restart, show = A.show;
  A.reset = function () { this.guideRun = null; hud.classList.add('hidden'); reset.call(this); };
  A.render = function (dt) { draw.call(this, dt); if (this.guideRun && !this.screen) updateHud(this); };
  A.quit = function () {
    if (!this.guideRun) return quit.call(this);
    this.startAttract();
    this.show('academy');
  };
  A.restart = function () { if (this.guideRun) this.startLesson(this.guideRun.lesson.id); else restart.call(this); };
  A.show = function (name) {
    if (initialized && name !== 'menu') firstVisit = false;
    if (name === 'academy') renderDirectory();
    if (name === 'pause') setText(quitButton, this.guideRun ? '返回课程目录' : '退出比赛');
    const resuming = name == null && this.screen === 'pause' && !!this.guideRun;
    show.call(this, name);
    if (resuming) document.activeElement?.blur();
    if (this.guideRun) updateHud(this);
  };

  function offer(app) {
    if (!initialized || !firstVisit || app.screen !== 'menu' || Y.isTouch() && G.innerHeight > G.innerWidth) return;
    firstVisit = false;
    app.startLesson('move');
  }
  const init = A.init, resize = A.applyViewport;
  A.init = function () { init.call(this); initialized = true; offer(this); };
  A.applyViewport = function () { resize.call(this); offer(this); };

  document.querySelectorAll('[data-academy]').forEach(button => button.addEventListener('click', () => A.openAcademy()));
  $('scr-academy').addEventListener('click', e => {
    const button = e.target.closest('[data-lesson]');
    if (!button) return;
    selected = find(button.dataset.lesson);
    renderDirectory();
    $('scr-academy').querySelector('[data-lesson="' + selected.id + '"]').focus({ preventScroll: true });
  });
  $('academyBack').onclick = () => A.show(A.academyBack);
  start.onclick = () => A.startLesson(selected.id, state.steps[selected.id]);
  $('academyNext').onclick = () => {
    const next = lessons[lessons.indexOf(selected) + 1];
    if (next) A.startLesson(next.id, state.steps[next.id]);
    else { A.startAttract(); A.show('ai'); }
  };
  $('academyRetry').onclick = () => A.restart();
  $('academyCompleteBack').onclick = leave.onclick = () => A.quit();
  coach.onclick = e => { A.practice?.askCoach(); if (e.detail) coach.blur(); };
  slow.onclick = e => { A.guideRun.slow = !A.guideRun.slow; if (e.detail) slow.blur(); };
  touch.addEventListener('pointerdown', () => { if (A.guideRun) A.guideRun.input = 'touch'; }, true);
  G.addEventListener('keydown', e => {
    if (e.code === 'Escape' && A.screen === 'academy') {
      $('academyBack').click();
      e.preventDefault();
    } else if (A.guideRun && !A.screen && Object.values(A.ctrlFor[0].map).some(codes => codes.includes(e.code))) {
      A.guideRun.input = 'keyboard';
    }
  }, true);
})(window);
