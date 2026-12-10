// Real-browser checks for incompatible pools, ready-check expiry and cancellation.
async page => {
  const origin = new URL(page.url()).origin, browser = page.context().browser(), contexts = [], errors = [];
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const actionsFit = p => p.evaluate(() => {
    const ui = YuyueGame.ui;
    return ui.buttons.filter(b => b.id.startsWith('match-') && b.h > 0).every(b => {
      const r = ui.screenRect(b);
      return r.y >= 0 && r.y + r.h <= innerHeight;
    });
  }).then(fits => check(fits, 'mobile queue and confirmation actions must fit'));
  const tap = async (p, id) => {
    await p.waitForFunction(id => YuyueGame.ui.buttons.some(b => b.id === id && !b.disabled && b.h > 0), id);
    const { x, y } = await p.evaluate(id => {
      const u = YuyueGame.ui, r = u.screenRect(u.buttons.find(b => b.id === id && !b.disabled));
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }, id);
    await p.touchscreen.tap(x, y);
  };
  const open = async (path, width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true }); contexts.push(context);
    await context.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false }); });
    const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(origin + path); return p;
  };
  try {
    const web = await open('/web', 667, 375), wx = await open('/?online=1', 844, 390);
    await web.waitForFunction(() => !!window.YuyueGame?.net); await wx.waitForFunction(() => !!window.YuyueGame?.net);
    await web.evaluate(() => { YY.Audio.enabled = false; YuyueGame.settings.music = false; YuyueGame.settings.courtMode = '2d'; YuyueGame.settings.target = 7; YuyueGame.settings.skills = true; return YuyueGame.startMatchmaking(); });
    await wx.evaluate(() => { YY.Audio.enabled = false; YuyueGame.settings.music = false; YuyueGame.settings.courtMode = '2d'; YuyueGame.settings.target = 15; YuyueGame.settings.skills = true; return YuyueGame.startMatchmaking(); });
    await web.waitForFunction(() => YuyueGame.net.queueState?.elapsed >= 2);
    check(await web.evaluate(() => !!YuyueGame.net.queueToken && !YuyueGame.net.code), '7-point player must remain queued');
    check(await wx.evaluate(() => !!YuyueGame.net.queueToken && !YuyueGame.net.code), '15-point player must remain in a different pool');
    await wx.evaluate(() => { YuyueGame.cancelMatchmaking(); YuyueGame.settings.target = 7; return YuyueGame.startMatchmaking(); });
    await web.waitForFunction(() => YuyueGame.roomState?.kind === 'matchmaking');
    await actionsFit(web);
    await web.screenshot({ path: 'output/playwright/matchmaking-phone-confirm.png', animations: 'disabled' });
    await wx.screenshot({ path: 'output/playwright/matchmaking-wechat-confirm.png', animations: 'disabled' });
    await tap(web, 'match-accept');
    await web.waitForFunction(() => !!YuyueGame.net.queueToken && !YuyueGame.roomState, null, { timeout: 65000 });
    await wx.waitForFunction(() => YuyueGame.screen === 'message');
    check(await web.evaluate(() => YuyueGame.net.queueState.elapsed >= 60 && /未及时确认/.test(YuyueGame.net.queueState.reason)), 'accepting player keeps queue age after expiry');
    await actionsFit(web);
    await web.screenshot({ path: 'output/playwright/matchmaking-phone-requeued.png', animations: 'disabled' });
    await wx.evaluate(() => YuyueGame.startMatchmaking());
    await web.waitForFunction(() => YuyueGame.roomState?.kind === 'matchmaking');
    await tap(web, 'match-cancel');
    await wx.waitForFunction(() => !!YuyueGame.net.queueToken && !YuyueGame.roomState);
    check(await wx.evaluate(() => /对手已离开/.test(YuyueGame.net.queueState.reason)), 'cancellation after pairing requeues the remaining player');
    await wx.screenshot({ path: 'output/playwright/matchmaking-wechat-requeued.png', animations: 'disabled' });
    await wx.evaluate(() => YuyueGame.cancelMatchmaking());
    check(!errors.length, errors.join('\n'));
    return { passed: true, incompatiblePools: true, confirmationTimeout: true, queueAgeRetained: true, pairedCancellation: true, errors };
  } finally { for (const context of contexts) await context.close(); }
}
