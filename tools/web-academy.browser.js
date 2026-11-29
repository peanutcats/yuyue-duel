// Run with Playwright CLI against the standalone Web root in a fresh context.
async page => {
  const origin = new URL(page.url()).origin, errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const expect = (value, message) => { if (!value) throw Error(message); };
  const click = selector => page.locator(selector).click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(origin + '/');
  await page.waitForFunction(() => App.guideRun?.lesson.id === 'move' && App.practice.step === 'right');
  expect((await page.locator('#academyPrompt').textContent()).includes('D 或 →'), 'the first desktop lesson shows real movement keys');
  await page.screenshot({ path: 'output/playwright/guide-first-lesson.png', animations: 'disabled' });
  await page.keyboard.down('d');
  await page.waitForFunction(() => App.practice.step === 'left');
  await page.keyboard.up('d');
  await page.keyboard.press('Escape');
  await click('#btnHelp2');
  expect(await page.evaluate(() => App.screen === 'help' && App.paused), 'pause help keeps the lesson frozen');
  await page.keyboard.press('p');
  expect(await page.evaluate(() => App.screen === 'help' && App.paused), 'pause shortcut leaves the instructions open');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => App.screen === 'pause' && App.paused), 'Escape returns from help to the paused lesson');
  await click('#btnQuit');
  expect(await page.evaluate(() => App.screen === 'academy'), 'quit returns to the lesson directory');
  await click('#academyBack');
  await page.reload();
  await page.waitForFunction(() => App.screen === 'menu');

  await click('#scr-menu [data-go=help]');
  const help = () => page.locator('#helpBindings').innerText();
  expect((await help()).includes('主动技能一／二'), '2D solo help lists both skill slots');
  await page.locator('[data-help-court="3d"]').focus();
  await page.keyboard.press('Space');
  const depth = await help();
  expect(depth.includes('前进／后退') && depth.includes('空格') && depth.includes('小管'), 'Space operates the help switch and shows 3D keyboard instructions');
  await page.screenshot({ path: 'output/playwright/guide-keyboard-3d.png', animations: 'disabled' });
  await click('[data-help-players="duo"]');
  const duo = await help();
  expect(duo.includes('P1 红方') && duo.includes('P2 蓝方') && duo.includes('Enter') && duo.includes('小键盘 1'), '3D local controls differentiate the two seats');
  await click('[data-help-court="2d"]');
  expect(!(await help()).includes('前进／后退') && (await help()).includes('小键盘 3'), '2D local controls show the correct keys');
  await click('[data-help-device="touch"]');
  expect((await help()).includes('方向键'), 'touch instructions are separate from keyboard instructions');
  await click('#helpAcademy');
  expect(await page.locator('button[data-lesson]').count() === 11, 'all 11 lessons are present');
  await page.screenshot({ path: 'output/playwright/guide-directory.png', animations: 'disabled' });
  await click('#academyBack');
  await click('#helpBack');
  expect(await page.evaluate(() => App.screen === 'menu'), 'help and the lesson directory preserve their entry path');
  await click('#scr-menu [data-academy]');
  await click('#academyStart');
  expect(await page.evaluate(() => App.practice.step === 'left'), 'reload preserves the exact saved step');

  const result = await page.evaluate(() => {
    const dt = YY.C.DT, ids = [], keys = new Set();
    const emit = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
    const hold = code => { if (!keys.has(code)) { emit('keydown', code); keys.add(code); } };
    const release = code => { if (keys.delete(code)) emit('keyup', code); };
    const tap = (code, aim) => {
      if (aim) { hold('ShiftLeft'); hold(aim); }
      emit('keydown', code); emit('keyup', code);
      if (aim) { release(aim); release('ShiftLeft'); }
    };
    const findMove = pr => {
      const { step, phase, gate, target } = pr, distance = target - pr.player.x;
      if (phase === 'feedback') return;
      if (step === 'forward3d') return 'KeyW';
      if (step === 'across3d') return 'KeyD';
      if (step === 'right' || step === 'left') return step === 'right' ? 'KeyD' : 'KeyA';
      if (gate === 'position' && Math.abs(distance) > .105 || step === 'recover' && Math.abs(distance) > .24) return distance > 0 ? 'KeyD' : 'KeyA';
    };
    const aim = { firstGate: 'KeyA', secondGate: 'KeyD', swipe: 'KeyW', lane3d: 'KeyD' };
    App.setCourtMode('3d');
    const profile = JSON.stringify(YY.Profile.d), settings = JSON.stringify(App.trainCfg);
    for (const l of YY.CourtGuide.lessons) {
      App.startLesson(l.id);
      const pr = App.practice, m = App.match, map = App.ctrlFor[0].map;
      for (let i = 0; i < 7000 && !App.screen; i++) {
        const move = findMove(pr);
        for (const key of keys) if (move !== key) release(key);
        if (move) hold(move);
        if (pr.gate && pr.gate !== 'position') {
          if (l.id === 'serve') {
            const time = m.time;
            tap(map[pr.gate === 'clear' ? 'drop' : 'clear'][0]); App.tick(dt);
            if (m.time !== time) throw Error('incorrect serve key advances the guided ball');
          }
          if (aim[pr.step]) {
            const time = m.time;
            tap(map[pr.gate][0]); App.tick(dt);
            if (m.time !== time) throw Error('plain shot advances a step that requires aiming');
          }
          tap(map[pr.gate][0], aim[pr.step]);
        }
        if (pr.freeTiming && pr.phase === 'flight' && m.shuttle.lastHitter === 1) {
          if (pr.plan.jumpAt != null && !pr.jumpTaken && m.time >= pr.plan.jumpAt - dt) tap(map.jump[0]);
          if (!pr.player.swing && m.time >= pr.swingAt - dt) tap(map[pr.step === 'finish' ? 'smash' : 'clear'][0]);
        }
        App.tick(dt);
      }
      for (const key of keys) release(key);
      if (App.screen !== 'academyComplete') throw Error(`${l.id} timed out at ${pr.step} / ${pr.phase} / ${pr.feedback}`);
      ids.push(l.id);
    }
    return {
      ids, saved: JSON.parse(localStorage.getItem('yuyue.web.courtGuide.v2')),
      settings: settings === JSON.stringify(App.trainCfg) && App.settings.courtMode === '3d',
      profile: profile === JSON.stringify(YY.Profile.d),
    };
  });
  expect(result.ids.length === 11 && Object.keys(result.saved.done).length === 11, 'real keyboard inputs complete all 11 lessons');
  expect(result.settings && result.profile, 'lessons leave training settings and equipped character alone');
  await click('#academyNext');
  expect(await page.evaluate(() => App.screen === 'ai'), 'the final lesson leads to quick match');
  await page.evaluate(() => App.startLocal());
  await page.keyboard.press('Escape');
  await click('#btnHelp2');
  expect(await page.locator('table[aria-label="3D 同屏双人键位"]').isVisible(), 'match help opens on the live court and active player layout');
  await click('#helpBack');
  await click('#btnQuit');

  const phone = await page.context().newPage();
  phone.on('pageerror', e => errors.push(e.message));
  try {
    await phone.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
      // The offline suite runs in a disposable browser context.
      for (const key of ['yuyue.web.courtGuide.v2', 'yuyue.web.quick', 'yuyue.courtMode']) localStorage.removeItem(key);
    });
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(origin + '/');
    expect(await phone.evaluate(() => App.screen === 'menu' && !App.guideRun), 'portrait starts at the menu');
    await phone.setViewportSize({ width: 844, height: 390 });
    await phone.waitForFunction(() => App.guideRun?.lesson.id === 'move');
    expect((await phone.locator('#academyPrompt').textContent()).includes('右方向键'), 'touch lessons describe the on-screen controls');
    await phone.evaluate(() => {
      App.startLesson('rallyPlan');
      const dt = YY.C.DT, pr = App.practice, button = document.querySelector('.t-clear');
      for (let i = 0; i < 600 && !pr.gate; i++) App.tick(dt);
      const r = button.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const emit = (type, shift = 0) => button.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: 10, button: 0, clientX: x, clientY: y + shift, bubbles: true, cancelable: true,
      }));
      const time = App.match.time;
      emit('pointerdown'); emit('pointercancel', -60); App.tick(dt);
      if (App.match.time !== time) throw Error('cancelling a drag released the shot');
      emit('pointerdown'); emit('pointermove', -60); emit('pointerup', -60); App.tick(dt);
      if (App.match.time <= time || pr.gate) throw Error('an upward touch drag did not release the 2D shot');
    });
    await phone.locator('#academyLeave').click();
    await phone.setViewportSize({ width: 390, height: 844 });
    expect(await phone.locator('.academy').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the lesson directory fits a phone in portrait');
    await phone.screenshot({ path: 'output/playwright/guide-phone-directory.png', animations: 'disabled' });
  } finally { await phone.close(); }
  expect(!errors.length, 'browser exceptions: ' + errors.join('; '));
  return { passed: true, lessons: result.ids, phone: true, errors };
}
