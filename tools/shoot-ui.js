'use strict';
// Dev helper: capture the running preview at a few screens so art changes can be reviewed.
const { chromium } = require('/Users/dingyiwen/.npm/_npx/31e32ef8478fbf80/node_modules/playwright-core');
const path = require('node:path'), fs = require('node:fs');
const root = path.resolve(__dirname, '..'), outDir = path.join(root, 'output/playwright');
const port = process.env.PREVIEW_PORT || 8790;
const screens = (process.env.SHOOT_SCREENS || 'menu').split(',');
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Users/dingyiwen/Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.GameGlobal?.YuyueGame?.ui, null, { timeout: 20000 });
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await frame();
  const prefix = process.env.SHOOT_PREFIX || 'now';
  for (const s of screens) {
    if (s.startsWith('char:')) {
      const id = s.slice(5);
      await page.evaluate(id => { const a = GameGlobal.YuyueGame; a.myChar = () => id; a.show('menu'); }, id);
      await frame(); await frame();
      await page.screenshot({ path: path.join(outDir, `${prefix}-char-${id}.png`) });
      continue;
    }
    await page.evaluate(s => GameGlobal.YuyueGame.show(s), s);
    await frame(); await frame();
    await page.screenshot({ path: path.join(outDir, `${prefix}-${s}.png`) });
  }
  // Contact sheet of all twenty portraits + full bodies, drawn offscreen.
  const sheet = await page.evaluate(() => {
    const Y = GameGlobal.YY, cols = 5, cw = 240, ch = 300, cv = document.createElement('canvas');
    cv.width = cols * cw; cv.height = Math.ceil(Y.CHARS.length / cols) * ch; const g = cv.getContext('2d');
    g.fillStyle = '#0f1a2b'; g.fillRect(0, 0, cv.width, cv.height);
    Y.CHARS.forEach((c, i) => {
      const look = Y.lookOf(c.id), x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      const pic = Y.characterIllustration(look, 240, 260); g.drawImage(pic, x, y);
      const pt = Y.portrait(look, 120); g.drawImage(pt, x + 4, y + ch - 46, 44, 44);
      g.fillStyle = '#fff8e9'; g.font = '700 13px sans-serif'; g.fillText(c.id + ' · ' + c.title, x + 54, y + ch - 22);
    });
    return cv.toDataURL('image/png');
  });
  fs.writeFileSync(path.join(outDir, `${prefix}-character-sheet.png`), Buffer.from(sheet.split(',')[1], 'base64'));
  console.log(JSON.stringify({ errors, screens: screens.length + 1 }));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
