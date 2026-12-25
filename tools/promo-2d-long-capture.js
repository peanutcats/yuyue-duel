'use strict';
/*
 * 羽跃对决 · 2D 长镜头实机素材录制器
 * ---------------------------------------------------------------------------
 * 目标：为 25 位角色各录一条 3.5 分钟左右的 2D 实机长镜头，作为可剪辑的原始素材。
 *
 * 每条长镜头里：
 *   - 模式固定为 2D 横版；
 *   - 玩家 0 由游戏内 AI 接管（与 1 号位 AI 对打），不改变物理、判定和计分；
 *   - 把 3 个主动技能分成 3 组（1+2 / 2+3 / 1+3），每段约 70 秒轮换，保证 3 个技能都有机会展示；
 *   - 能量低于 50 时回满、体力低于 60 时回满、玩家 0 的 skillCd 保持很短，让技能可以连续释放。
 *     这些是拍摄场设置（类似训练场的无限能量），会在成片/说明中明确标注，不代表正常开局数值。
 *
 * 用法：
 *   NODE_PATH=<playwright node_modules> PLAYWRIGHT_CHROMIUM_EXECUTABLE=<chromium> \
 *     node tools/promo-2d-long-capture.js --duration=210 --workers=3 \
 *     --out=output/promo-2d-20261223/raw
 *
 *   # 先试录一个角色：
 *   node tools/promo-2d-long-capture.js --only=lingfeng --duration=30 --workers=1
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const arg = (name, fallback) => {
  const hit = process.argv.find(a => a.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const PORT = Number(arg('port', process.env.PREVIEW_PORT || 8766));
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = path.resolve(ROOT, arg('out', 'output/promo-2d-20261223/raw'));
const DURATION = Number(arg('duration', 210));
const WORKERS = Math.max(1, Number(arg('workers', 3)));
const ONLY = arg('only', '').split(',').filter(Boolean);
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '';
const HEADLESS = arg('headless', '1') !== '0';
const VENUES = ['arena', 'sunset', 'neon', 'bamboo', 'harbor', 'aurora'];

const NAMES = {
  lingfeng: '凌风', canglan: '沧澜', xiaohong: '小红', ranran: '冉冉', ruibao: '瑞宝',
  xingxing: '星星', dingding: '丁丁', houzi: '猴子', lu: '路先森', laochen: '老陈',
  guoge: '果哥', tianchu: '田楚', zhu: '静川', bobo: '波波', miaomiao: '苗苗',
  mage: '逐晨', nan: '老南', zhuzhu: '朱朱', sun: '孙大帅', dong: '云衡',
  pupil: '小学生', linyu: '霖余', muqiu: '沐秋', xiaoguan: '小管', tengzong: '滕总',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function pickEvents(events) {
  const keep = new Set(['skill', 'skillMotion', 'skillProc', 'skillFail', 'skillReady', 'hit', 'point', 'over', 'serveReady', 'passiveCue']);
  return events.filter(e => keep.has(e.type));
}

async function readBlobBase64(page) {
  return page.evaluate(async () => {
    const blob = window.__promoRec.blob;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const step = 0x8000;
    let s = '';
    for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  });
}

async function runTake(browser, charInfo, index, allChars) {
  const hero = charInfo.id;
  const name = NAMES[hero] || hero;
  const oppInfo = allChars[(index + 1) % allChars.length];
  const opp = oppInfo.id;
  const venue = VENUES[index % VENUES.length];
  const phases = [
    [charInfo.acts[0], charInfo.acts[1]],
    [charInfo.acts[1], charInfo.acts[2]],
    [charInfo.acts[0], charInfo.acts[2]],
  ];
  const id = `T${String(index + 1).padStart(2, '0')}_${name}`;
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.YuyueGame && window.YY, null, { timeout: 30000 });
  await page.waitForTimeout(450);

  await page.evaluate(({ hero, opp, venue, phases }) => {
    const a = window.YuyueGame, YY = window.YY;
    if (a.bypassOnboardingForInvite) a.bypassOnboardingForInvite();
    a.guideState.required = false; a.guideState.seen = true; a.guideCue = null;
    YY.Profile.d.chars = YY.CHARS.map(c => c.id);
    YY.Profile.save();
    YY.Profile.setKit(hero, phases[0]);
    a.settings.courtMode = '2d';
    a.settings.highlightReplay = false;
    a.settings.venue = venue;
    a.show('menu');
    window.__promo = { hero, opp, venue, events: [], kitSwaps: [], startedAt: 0, startMatchTime: 0, recStartPerf: 0, phases };
    const original = a.handleEvent.bind(a);
    a.handleEvent = function (e, m) {
      const rec = { perf: performance.now(), t: m && Number.isFinite(m.time) ? m.time : null, type: e.type };
      for (const k of ['id', 'p', 'shot', 'kind', 'winner', 'rally', 'big', 'pts', 'name', 'reason', 'q', 'speed', 'serve']) {
        if (e[k] !== undefined && e[k] !== null) rec[k] = e[k];
      }
      window.__promo.events.push(rec);
      return original(e, m);
    };
    a.startAI('hard', { opp }, { courtMode: '2d', target: 21, hero, skills: true, venue });
    // 延长赛制，避免 3.5 分钟长镜头中途进入结算。
    a.match.opt.target = 51; a.match.opt.cap = 99;
    const p = a.match.players[0];
    p.energy = 100; p.stamina = 100;
    const ai = new YY.AI(a.match, 0, 'hard', hero);
    ai.SL = { ...ai.SL, interval: .04, precision: .02, chance: 1, reserve: 0, combo: 3 };
    a.ais.push(ai);
    a.input.skill = p.kit.act.slice();
    a.ui.layoutControls();
    window.__promo.startedAt = performance.now();
    window.__promo.startMatchTime = a.match.time;
    a.requestDraw();
  }, { hero, opp, venue, phases });

  await page.waitForFunction(() => window.YuyueGame.match && window.YuyueGame.match.time > 0.3, null, { timeout: 15000 });
  await page.waitForTimeout(200);

  const recInfo = await page.evaluate(() => {
    const c = document.getElementById('game');
    const stream = c.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm;codecs=vp8';
    const chunks = [];
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
    mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    window.__promoRec = { mr, chunks, mime, blob: null, done: null };
    window.__promoRec.done = new Promise(resolve => {
      mr.onstop = () => { window.__promoRec.blob = new Blob(chunks, { type: mime }); resolve({ size: window.__promoRec.blob.size, mime }); };
    });
    mr.start(2000);
    window.__promo.recStartPerf = performance.now();
    return { mime, width: c.width, height: c.height };
  });

  const started = Date.now();
  const timeline = [];
  const swapTimes = [DURATION / 3, DURATION * 2 / 3];
  let nextSwap = 0;
  let stoppedEarly = false;

  while (Date.now() - started < DURATION * 1000) {
    await sleep(300);
    let snap;
    try {
      snap = await page.evaluate(() => {
        const a = window.YuyueGame, m = a.match;
        for (const pl of m.players) {
          if (pl.energy < 50) pl.energy = 100;
          if (pl.stamina < 60) pl.stamina = 100;
        }
        if (m.players[0]) m.players[0].skillCd = Math.min(m.players[0].skillCd || 0, .02);
        return {
          perf: performance.now(), t: m.time, phase: m.phase, score: m.score.slice(), rally: m.rally,
          energy: m.players.map(p => Math.round(p.energy)), stamina: m.players.map(p => Math.round(p.stamina)),
          kit: (m.players[0].kit && m.players[0].kit.act || []).slice(), screen: a.screen || '',
        };
      });
    } catch (_) { break; }
    timeline.push(snap);
    const elapsed = (Date.now() - started) / 1000;
    if (nextSwap < swapTimes.length && elapsed >= swapTimes[nextSwap]) {
      const kit = phases[nextSwap + 1];
      await page.evaluate(kit => {
        const a = window.YuyueGame, p = a.match.players[0];
        p.kit = window.YY.skillSet(window.__promo.hero, kit);
        p.skill = p.kit.act[0];
        p.skillCd = 0;
        a.input.skill = p.kit.act.slice();
        a.ui.layoutControls();
        window.__promo.kitSwaps.push({ perf: performance.now(), t: a.match.time, kit: kit.slice() });
      }, kit);
      nextSwap++;
      console.log(`[swap] ${id} -> ${kit.join('+')} at ${elapsed.toFixed(1)}s`);
    }
    if (snap.phase === 'over' || snap.screen === 'result') { stoppedEarly = true; break; }
  }
  if (stoppedEarly) await sleep(700);

  const stopInfo = await page.evaluate(async () => { window.__promoRec.mr.stop(); return await window.__promoRec.done; });
  const b64 = await readBlobBase64(page);
  const webmPath = path.join(OUT, id + '.webm');
  fs.writeFileSync(webmPath, Buffer.from(b64, 'base64'));

  const payload = await page.evaluate(() => ({
    events: window.__promo.events,
    kitSwaps: window.__promo.kitSwaps,
    recStartPerf: window.__promo.recStartPerf,
    startedAt: window.__promo.startedAt,
    startMatchTime: window.__promo.startMatchTime,
    match: window.YuyueGame.match ? {
      score: window.YuyueGame.match.score, time: window.YuyueGame.match.time,
      courtMode: window.YuyueGame.match.courtMode, venue: window.YuyueGame.R?.venueId,
      names: window.YuyueGame.match.names, chars: window.YuyueGame.match.battleMeta?.chars,
      finalKit: window.YuyueGame.match.players[0]?.kit?.act?.slice() || [],
    } : null,
  }));
  const recStartPerf = payload.recStartPerf;
  const events = pickEvents(payload.events).map(e => ({ ...e, videoT: +((e.perf - recStartPerf) / 1000).toFixed(3) }));
  const kitSwaps = payload.kitSwaps.map(s => ({ ...s, videoT: +((s.perf - recStartPerf) / 1000).toFixed(3) }));
  const timelineOut = timeline.map(s => ({ ...s, videoT: +((s.perf - recStartPerf) / 1000).toFixed(3) }));
  const skillCounts = {};
  for (const act of charInfo.acts) skillCounts[act] = 0;
  for (const e of events) if (e.type === 'skill' && e.p === 0 && e.id in skillCounts) skillCounts[e.id]++;
  const meta = {
    id, index: index + 1, hero, heroName: name, title: charInfo.title, opp, oppName: oppInfo.name || opp,
    venue, duration: DURATION, phases, kitSwaps,
    file: id + '.webm', recording: recInfo, stopInfo,
    match: payload.match, videoSeconds: +((Date.now() - started) / 1000).toFixed(2),
    recStartPerf, startedAt: payload.startedAt, startMatchTime: payload.startMatchTime,
    skillCounts, events, timeline: timelineOut, errors,
  };
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(meta, null, 2));
  fs.writeFileSync(path.join(OUT, id + '.events.json'), JSON.stringify({ id, hero, heroName: name, skillCounts, kitSwaps, events, timeline: timelineOut }, null, 2));
  console.log(`[done] ${id}  ${meta.videoSeconds}s  ${(stopInfo.size / 1e6).toFixed(1)} MB  score=${(payload.match?.score || []).join(':')}  skills=${JSON.stringify(skillCounts)}  events=${events.length}  errors=${errors.length}`);
  if (errors.length) console.log('  errors:', errors.slice(0, 3));
  await context.close();
  return meta;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const launchOpts = { headless: HEADLESS, args: ['--autoplay-policy=no-user-gesture-required'] };
  if (EXECUTABLE) launchOpts.executablePath = EXECUTABLE;
  const browser = await chromium.launch(launchOpts);

  // 用一个临时页读取当前版本的角色表（顺序、技能、称号），避免把技能表写死在脚本里。
  const tmp = await browser.newPage();
  await tmp.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await tmp.waitForFunction(() => window.YY && window.YuyueGame, null, { timeout: 30000 });
  const allChars = await tmp.evaluate(() => window.YY.CHARS.map(c => ({
    id: c.id, name: window.YY.charName(c.id), title: c.title, acts: c.acts.slice(), passive: c.passive,
  })));
  await tmp.close();

  const jobs = allChars.map((c, i) => ({ c, i })).filter(j => !ONLY.length || ONLY.includes(j.c.id));
  console.log(`[start] ${jobs.length} characters, ${DURATION}s each, workers=${WORKERS}, out=${OUT}`);
  let cursor = 0; const results = [];
  async function worker() {
    while (true) {
      const at = cursor++;
      if (at >= jobs.length) return;
      const job = jobs[at];
      try { results.push(await runTake(browser, job.c, job.i, allChars)); }
      catch (e) { console.error('[fail]', job.c.id, e.stack || e.message); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, worker));
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ generatedAt: new Date().toISOString(), duration: DURATION, results }, null, 2));
  await browser.close();
  console.log('[all done]', results.length, 'takes');
})();
