async (page) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: '挑战成就', exact: true }).click();
  await page.waitForTimeout(360);
  await page.screenshot({ path: 'output/playwright/ai-challenges-web.png' });
  const initial = await page.evaluate(() => ({ level: App.challengeLevel, total: YY.AIChallenge.total(), rows: document.querySelectorAll('[data-challenge-char]').length }));
  if (initial.level !== 'nightmare' || initial.rows !== await page.evaluate(() => YY.CHARS.length)) throw Error('Missing challenge opponents');
  await page.getByRole('button', { name: '只看未完成', exact: true }).click();
  await page.locator('[data-challenge-char="ranran"]').click();
  const result = await page.evaluate(() => {
    const m = App.match; YY.Audio.enabled = false;
    if (App.level !== 'nightmare' || m.looks[1].name !== YY.charName('ranran')) throw Error('Wrong opponent');
    m.score = [6, 3]; m.shuttle.lastHitter = 0; m.scorePoint(3);
    for (const e of m.events.splice(0)) App.handleEvent(e, m);
    const saved = YY.AIChallenge.wins('nightmare', 'ranran');
    m.phase = 'over'; App.showResult(m); App.resultShown = false; App.showResult(m);
    return { saved, wins: YY.AIChallenge.wins('nightmare', 'ranran'), reward: document.getElementById('resChallengeText').textContent };
  });
  if (result.saved !== 1 || result.wins !== 1 || !result.reward.includes('初战告捷')) throw Error('Bad win settlement');
  await page.screenshot({ path: 'output/playwright/ai-challenges-reward.png' });
  await page.getByRole('button', { name: '查看挑战 ›', exact: true }).click();
  await page.evaluate(() => {
    const c = YY.AIChallenge;
    for (const char of YY.CHARS) if (!c.wins('nightmare', char.id)) {
      const m = new YY.Match(); c.begin(m, char.id, 'nightmare'); m.phase = 'over'; m.winner = 0; m.score = [7, 3]; c.finish(m, 'ai');
    }
    App.challengeMissing = false; App.challengeNeed = 1; App.renderChallenges();
  });
  const crown = await page.evaluate(() => YY.AIChallenge.equipped()?.name);
  if (crown !== '噩梦终结者') throw Error('Legendary title missing');
  await page.screenshot({ path: 'output/playwright/ai-challenges-nightmare.png' });
  await page.getByRole('button', { name: '称号陈列', exact: true }).click();
  await page.locator('[data-equip-title="first-win"]').click();
  await page.reload();
  if (await page.evaluate(() => YY.AIChallenge.equipped()?.id) !== 'first-win') throw Error('Title not persisted');
  await page.getByRole('button', { name: '挑战成就', exact: true }).click();
  await page.getByRole('button', { name: '卸下称号', exact: true }).click();
  await page.reload();
  if (await page.evaluate(() => YY.AIChallenge.equipped()) !== null) throw Error('Unequip not persisted');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: '挑战成就', exact: true }).click();
  await page.waitForTimeout(360);
  await page.screenshot({ path: 'output/playwright/ai-challenges-phone.png' });
  await page.evaluate(() => {
    const p = document.querySelector('.challenge-panel');
    if (p.getBoundingClientRect().right > innerWidth + 1 || p.scrollWidth > p.clientWidth + 2) throw Error('Challenge page overflows');
    YY.AIChallenge.equip('nightmare-1');
    App.startAI('nightmare', { opp: 'ranran' }); App.paused = true; App.pausedDrawn = false;
    App.R.titleIntro.t = .75; App.render(0);
  });
  await page.screenshot({ path: 'output/playwright/ai-challenges-title-intro.png' });
  if (errors.length) throw Error(errors.join('\n'));
  return { initial, result, crown, errors };
}
