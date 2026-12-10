'use strict';
// Dev helper: one large character illustration + portrait, for close review.
const { chromium } = require('/Users/dingyiwen/.npm/_npx/31e32ef8478fbf80/node_modules/playwright-core');
const path = require('node:path'), fs = require('node:fs');
const root = path.resolve(__dirname, '..'), outDir = path.join(root, 'output/playwright');
const port = process.env.PREVIEW_PORT || 8790;
const ids = (process.env.CHARS || 'lingfeng,ranran,zhu,sun').split(',');
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Users/dingyiwen/Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.GameGlobal?.YuyueGame?.ui, null, { timeout: 20000 });
  const prefix = process.env.SHOOT_PREFIX || 'char';
  for (const id of ids) {
    const url = await page.evaluate(id => {
      const Y = GameGlobal.YY, look = Y.lookOf(id), cv = document.createElement('canvas');
      const W = 620, H = 760; cv.width = W * 2; cv.height = H * 2; const g = cv.getContext('2d'); g.scale(2, 2);
      g.fillStyle = '#101a29'; g.fillRect(0, 0, W, H);
      const pic = Y.characterIllustration(look, 320, 430); g.drawImage(pic, 10, 10, 320, 430);
      const pt = Y.portrait(look, 160); g.drawImage(pt, 350, 10, 160, 160);
      // Bone overlay at large scale: draw the same rig at 2x into the right side.
      const fake = { idx: 0, dir: 1, vx: 0, vy: 0, onGround: true, swing: null, runPhase: 0, land: 0, x: 0, y: 0, buff: {} };
      const t = 0.4, P = Y.CharacterArt.displayPose(fake, t, look, Y.charPose(fake, t));
      g.save(); g.translate(370, 190); g.scale(300, -300);
      Y.drawCharacter(g, fake, { ...look, headScale: (look.headScale || 1) * 1.1 }, { pose: P, time: t, showcase: true, quality: 1 });
      g.restore();
      return cv.toDataURL('image/png');
    }, id);
    fs.writeFileSync(path.join(outDir, `${prefix}-big-${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(JSON.stringify({ errors, count: ids.length }));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
