// Start npm run preview:online, then run this function with Playwright CLI.
async page => {
  const browser = page.context().browser(), contexts = [], errors = [], results = [];
  const origin = new URL(page.url()).origin;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const shot = (p, name) => p.screenshot({ path: `output/playwright/${name}.png` });
  async function client(path, viewport) {
    const context = await browser.newContext({ viewport });
    contexts.push(context);
    await context.addInitScript(() => {
      Object.defineProperty(document, 'hidden', { get: () => false });
      for (const prefix of ['', 'wx.']) localStorage.setItem(prefix + 'yuyue.courtGuide.v2', '{"seen":true,"steps":{}}');
    });
    const p = await context.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(origin + path);
    await p.waitForFunction(() => !!window.YuyueGame?.net);
    return p;
  }
  async function tap(p, id) {
    await p.waitForFunction(id => YuyueGame.ui.buttons.some(b => b.id === id && !b.disabled && b.h > 0), id);
    const point = await p.evaluate(id => {
      const ui = YuyueGame.ui, r = document.querySelector('#game').getBoundingClientRect();
      const b = ui.screenRect(ui.buttons.find(b => b.id === id && !b.disabled));
      return { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2 };
    }, id);
    await p.mouse.click(point.x, point.y);
  }

  try {
    const web = await client('/web', { width: 1440, height: 900 });
    const wx = await client('/?online=1', { width: 844, height: 390 });
    for (const mode of ['2d', '3d']) {
      for (const p of [web, wx]) await p.evaluate(mode => {
        const a = YuyueGame;
        a.settings.music = a.settings.sound = false;
        a.settings.target = 7;
        a.settings.skills = true;
        a.setCourtMode(mode);
        a.saveSettings();
        a.show('matchmaking');
      }, mode);

      await shot(web, `web-sync-${mode}-match-rules`);
      await tap(web, 'match-start');
      await web.waitForFunction(() => !!YuyueGame.net.queueToken);
      await tap(web, 'match-cancel');
      await tap(web, 'match-start');
      await wx.waitForFunction(() => YuyueGame.screen === 'matchmaking');
      await tap(wx, 'match-start');
      for (const p of [web, wx]) await p.waitForFunction(() => YuyueGame.roomState?.players.length === 2);
      await shot(web, `web-sync-${mode}-match-prep`);
      await tap(web, 'match-accept');
      await tap(wx, 'match-accept');
      for (const p of [web, wx]) await p.waitForFunction(() => YuyueGame.mode === 'online' && !!YuyueGame.view?.players?.length);
      const state = p => p.evaluate(() => ({ id: YuyueGame.matchId, mode: YuyueGame.view.courtMode, seat: YuyueGame.playerIndex }));
      const [first, second] = await Promise.all([state(web), state(wx)]);
      check(first.id === second.id && first.seat !== second.seat && first.mode === mode && second.mode === mode, 'clients disagree about the match');
      await shot(web, `web-sync-${mode}-match`);

      await wx.evaluate(() => YuyueGame.net.disconnected('测试重连'));
      await wx.waitForFunction(() => YuyueGame.net.status === 'connected' && !YuyueGame.net.awaitingWelcome);
      await wx.evaluate(() => YuyueGame.quit());
      await web.waitForFunction(() => YuyueGame.screen === 'result');
      check(await web.evaluate(() => YuyueGame.result.won), 'wrong winner after opponent leaves');
      await tap(web, 'again');
      await web.waitForFunction(() => !!YuyueGame.net.queueToken);
      await tap(web, 'match-cancel');
      results.push({ mode, reconnection: true, result: true, retry: true });
    }
    check(!errors.length, errors.join('\n'));
    return { passed: true, results, errors };
  } finally { for (const context of contexts) await context.close(); }
}
