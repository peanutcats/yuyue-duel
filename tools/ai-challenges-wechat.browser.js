async (page) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await page.waitForFunction(() => window.YuyueGame?.screen === 'menu');
  const click = async id => {
    const point = await page.evaluate(id => {
      const a = YuyueGame, u = a.ui; u.draw();
      const b = u.buttons.find(b => b.id === id && !b.disabled && b.h > 0);
      if (!b) throw Error('Button unavailable: ' + id);
      return { x: u.originX + (b.x + b.w / 2) * u.scale, y: u.originY + (b.y + b.h / 2) * u.scale };
    }, id);
    await page.mouse.click(point.x, point.y);
  };
  await click('battle'); await click('battle-challenges');
  await page.screenshot({ path: 'output/playwright/ai-challenges-wechat.png' });
  await click('challenge-goal-3'); await click('challenge-ranran');
  const result = await page.evaluate(() => {
    const a = YuyueGame, m = a.match; YY.Audio.enabled = false;
    if (a.level !== 'nightmare' || m.looks[1].name !== YY.charName('ranran')) throw Error('Wrong challenge match');
    m.score = [6, 3]; m.shuttle.lastHitter = 0; m.scorePoint(3);
    for (const e of m.events.splice(0)) a.handleEvent(e, m);
    m.phase = 'over'; a.showResult(m); a.ui.draw();
    return { wins: YY.AIChallenge.wins('nightmare', 'ranran'), rewards: a.result.challenge.rewards.map(t => t.name) };
  });
  if (result.wins !== 1 || !result.rewards.includes('初战告捷')) throw Error('Win not recorded');
  await page.screenshot({ path: 'output/playwright/ai-challenges-wechat-reward.png' });
  await click('result-challenges'); await click('back');
  if (await page.evaluate(() => YuyueGame.screen) !== 'result') throw Error('Results back navigation failed');
  await page.evaluate(() => {
    const c = YY.AIChallenge;
    for (const char of YY.CHARS) if (!c.wins('nightmare', char.id)) {
      const m = new YY.Match(); c.begin(m, char.id, 'nightmare'); m.phase = 'over'; m.winner = 0; m.score = [7, 3]; c.finish(m, 'ai');
    }
    const a = YuyueGame; a.challengeNeed = 1; a.openAIChallenges('battle'); a.ui.draw();
  });
  await page.screenshot({ path: 'output/playwright/ai-challenges-wechat-nightmare.png' });
  await click('challenge-collection'); await click('equip-first-win');
  await page.reload(); await page.waitForFunction(() => window.YuyueGame?.screen === 'menu');
  if (await page.evaluate(() => YY.AIChallenge.equipped()?.id) !== 'first-win') throw Error('Native title persistence failed');
  await page.evaluate(() => { YuyueGame.openAIChallenges('battle'); });
  await click('title-unequip');
  await page.reload(); await page.waitForFunction(() => window.YuyueGame?.screen === 'menu');
  if (await page.evaluate(() => YY.AIChallenge.equipped()) !== null) throw Error('Native unequip persistence failed');
  await page.evaluate(() => {
    const a = YuyueGame; YY.AIChallenge.equip('nightmare-1');
    a.startAI('nightmare', { opp: 'ranran' }); a.paused = true; a.R.titleIntro.t = .75; a.render(0); a.ui.draw();
  });
  await page.screenshot({ path: 'output/playwright/ai-challenges-wechat-intro.png' });
  if (errors.length) throw Error(errors.join('\n'));
  return { result, errors };
}
