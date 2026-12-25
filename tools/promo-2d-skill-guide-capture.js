'use strict';
/*
 * 羽跃对决 · 2D 全技能释放图鉴录制器
 * ---------------------------------------------------------------------------
 * 使用游戏内「技能图鉴」面板（强制 2D 横版），为 25 位角色 × 4 个技能（1 被动 + 3 主动）
 * 逐个录制「实战回放 + 释放方式说明」。
 *
 * 每个角色录一条约 40–70 秒的连续视频；每个技能：
 *   - 打开该技能的 2D 图鉴；
 *   - 把右侧说明滚动到「释放方式 / 触发方式」卡片；
 *   - 回放以 0.5× 慢放，至少展示 1.5 轮，并在卡片内缓慢向下滚动读完释放说明。
 *
 * 输出：raw/S01_凌风_技能图鉴.webm + S01_凌风_技能图鉴.json（含每个技能的章节时间）
 * 用法：
 *   NODE_PATH=... PLAYWRIGHT_CHROMIUM_EXECUTABLE=... \
 *     node tools/promo-2d-skill-guide-capture.js --workers=2 --out=output/promo-2d-20261223/guide-raw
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
const OUT = path.resolve(ROOT, arg('out', 'output/promo-2d-20261223/guide-raw'));
const META_OUT = path.resolve(ROOT, arg('meta-out', 'output/promo-2d-20261223'));
const WORKERS = Math.max(1, Number(arg('workers', 2)));
const ONLY = arg('only', '').split(',').filter(Boolean);
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '';
const HEADLESS = arg('headless', '1') !== '0';
const NAMES = {
  lingfeng: '凌风', canglan: '沧澜', xiaohong: '小红', ranran: '冉冉', ruibao: '瑞宝',
  xingxing: '星星', dingding: '丁丁', houzi: '猴子', lu: '路先森', laochen: '老陈',
  guoge: '果哥', tianchu: '田楚', zhu: '静川', bobo: '波波', miaomiao: '苗苗',
  mage: '逐晨', nan: '老南', zhuzhu: '朱朱', sun: '孙大帅', dong: '云衡',
  pupil: '小学生', linyu: '霖余', muqiu: '沐秋', xiaoguan: '小管', tengzong: '滕总',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function readBlobBase64(page) {
  return page.evaluate(async () => {
    const blob = window.__guideRec.blob;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const step = 0x8000;
    let s = '';
    for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  });
}

async function exportSkillMetadata(browser) {
  const page = await browser.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.YY && window.YuyueGame, null, { timeout: 30000 });
  const data = await page.evaluate(() => {
    const YY = window.YY;
    const view = new YY.SkillReplayView();
    const out = [];
    for (const c of YY.CHARS) {
      const ids = [c.passive, ...c.acts];
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i], def = YY.SKILLS[id] || {}, guide = YY.skillGuide(id, '2d') || {};
        const sk = YY.skillDescription(id, '2d') || {};
        const prose = sk.prose || def.prose || '';
        const chunks = prose.split(/(?=【[^】]+】)/u);
        const sections = {};
        let core = '';
        for (const chunk of chunks) {
          const t = chunk.trim(); if (!t) continue;
          const m = t.match(/^【([^】]+)】([\s\S]*)$/);
          if (m) sections[m[1]] = m[2].trim(); else core += t;
        }
        // 计算回放时长（仅用于录制节奏；不改动游戏数据）
        let dur = null;
        try {
          const r = view.load(id, '2d'); let guard = 0;
          while (!r.ended && guard++ < 200000) r.step();
          dur = r.duration || null;
        } catch (_) {}
        out.push({
          id, name: def.name || id, short: def.short || '', ownerId: c.id, ownerName: YY.charName(c.id),
          title: c.title, kind: i === 0 ? 'passive' : 'active', slot: i, cost: def.cost ?? 0,
          preServePlacement: !!def.preServePlacement, recast: !!def.recast, aim: def.aim || null,
          color: def.color || '', type: guide.type || '', steps: guide.steps || [], tactic: guide.tactic || '',
          core: core.trim(), sections, release: sections['释放方式'] || sections['触发方式'] || '',
          prose, replayDuration: dur,
        });
      }
    }
    return out;
  });
  await page.close();
  fs.mkdirSync(META_OUT, { recursive: true });
  fs.writeFileSync(path.join(META_OUT, 'skills_2d.json'), JSON.stringify(data, null, 2));
  console.log('[meta]', data.length, 'skills ->', path.join(META_OUT, 'skills_2d.json'));
  return data;
}

async function openSkill(page, skill) {
  return page.evaluate(skill => {
    const a = window.YuyueGame, u = a.ui, YY = window.YY;
    u.info = null;
    u.openSkillInfo(skill.id, '2d');
    u.info.mode = '2d';
    u.info.focus = false;
    u.info.speed = 0.5;
    u.info.time = 0;
    u.info.paused = false;
    u.scroll['skill-info'] = 0;
    u.draw();
    const lay = u.skillProseLayouts && u.skillProseLayouts.get('skill-info');
    const card = lay && (lay.cards.find(c => c.tag === '释放方式') || lay.cards.find(c => c.tag === '触发方式') || lay.cards[0]);
    const top = card ? Math.max(0, card.top - 2) : 0;
    u.scroll['skill-info'] = top;
    u.info.time = 0;
    a.requestDraw();
    const region = u.regions.find(r => r.id === 'skill-info');
    return { top, cardH: card ? card.h : 0, max: region ? region.max : 0, perf: performance.now() };
  }, skill);
}

async function setScroll(page, value) {
  await page.evaluate(value => {
    const a = window.YuyueGame, u = a.ui;
    u.scroll['skill-info'] = Math.max(0, value);
    a.requestDraw();
  }, value);
}

async function runCharacter(browser, charInfo, index) {
  const hero = charInfo.id, name = NAMES[hero] || hero;
  const id = `S${String(index + 1).padStart(2, '0')}_${name}_2D技能图鉴`;
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.YuyueGame && window.YY, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const a = window.YuyueGame, YY = window.YY;
    if (a.bypassOnboardingForInvite) a.bypassOnboardingForInvite();
    a.guideState.required = false; a.guideState.seen = true; a.guideCue = null;
    YY.Profile.d.chars = YY.CHARS.map(c => c.id);
    YY.Profile.save();
    a.settings.courtMode = '2d';
    a.show('menu');
    window.__guide = { chapters: [], recStartPerf: 0 };
  });

  const skills = [charInfo.passive, ...charInfo.acts].map(sid => charInfo.skillMeta[sid]);
  const durations = charInfo.durations;

  // 先打开第一个技能，稳定画面后再开始录。
  const first = skills[0];
  const firstInfo = await openSkill(page, first);
  await page.waitForTimeout(350);
  const recInfo = await page.evaluate(() => {
    const c = document.getElementById('game');
    const stream = c.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm;codecs=vp8';
    const chunks = [];
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000 });
    mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    window.__guideRec = { mr, chunks, mime, blob: null, done: null };
    window.__guideRec.done = new Promise(resolve => {
      mr.onstop = () => { window.__guideRec.blob = new Blob(chunks, { type: mime }); resolve({ size: window.__guideRec.blob.size, mime }); };
    });
    mr.start(2000);
    window.__guide.recStartPerf = performance.now();
    return { mime, width: c.width, height: c.height };
  });
  const recStartPerf = await page.evaluate(() => window.__guide.recStartPerf);

  for (let i = 0; i < skills.length; i++) {
    const sk = skills[i];
    let info = i === 0 ? firstInfo : await openSkill(page, sk);
    // 每个技能至少 8 秒；长回放按 1.5 轮慢放。
    const dur = durations[sk.id] || sk.replayDuration || 4;
    const hold = Math.max(8.0, 3.0 * dur + 1.5);
    const startPerf = i === 0 ? recStartPerf : info.perf;
    const startVideoT = Math.max(0, (startPerf - recStartPerf) / 1000);
    // 先在「释放方式 / 触发方式」标题处停留 2.2 秒，再缓慢滚到卡片底部，确保长文也能读全。
    await sleep(Math.min(2200, hold * 1000 * 0.28));
    const target = Math.min(info.max, info.top + Math.max(0, info.cardH - 20));
    const scrollSteps = Math.max(4, Math.min(10, Math.round(hold)));
    const scrollBudget = Math.min(3500, hold * 1000 * 0.42);
    for (let s = 1; s <= scrollSteps; s++) {
      await sleep(scrollBudget / scrollSteps);
      const p = s / scrollSteps;
      await setScroll(page, info.top + (target - info.top) * p);
    }
    // 用页面时钟计算剩余等待，避免 Node 事件循环延迟影响章节时长。
    const nowPerf = await page.evaluate(() => performance.now());
    const remaining = hold - (nowPerf - startPerf) / 1000;
    if (remaining > 0) await sleep(remaining * 1000);
    const endPerf = await page.evaluate(() => performance.now());
    await page.evaluate(({ sk, startPerf, endPerf }) => {
      window.__guide.chapters.push({
        id: sk.id, name: sk.name, kind: sk.kind, ownerId: sk.ownerId, ownerName: sk.ownerName,
        cost: sk.cost, startPerf, endPerf,
      });
    }, { sk, startPerf, endPerf });
    console.log(`[guide] ${id} ${i + 1}/${skills.length} ${sk.name} hold=${hold.toFixed(1)}s`);
  }

  const stopInfo = await page.evaluate(async () => { window.__guideRec.mr.stop(); return await window.__guideRec.done; });
  const b64 = await readBlobBase64(page);
  const webmPath = path.join(OUT, id + '.webm');
  fs.writeFileSync(webmPath, Buffer.from(b64, 'base64'));
  const chaptersRaw = await page.evaluate(() => ({ chapters: window.__guide.chapters, recStartPerf: window.__guide.recStartPerf }));
  const chapters = chaptersRaw.chapters.map(c => ({
    ...c,
    start: +Math.max(0, (c.startPerf - chaptersRaw.recStartPerf) / 1000).toFixed(3),
    end: +Math.max(0, (c.endPerf - chaptersRaw.recStartPerf) / 1000).toFixed(3),
  }));
  const meta = {
    id, index: index + 1, hero, heroName: name, title: charInfo.title,
    file: id + '.webm', recording: recInfo, stopInfo,
    chapters, errors, generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(meta, null, 2));
  console.log(`[done] ${id}  ${chapters.map(c => `${c.name}:${(c.end - c.start).toFixed(1)}s`).join(' | ')}  errors=${errors.length}`);
  await context.close();
  return meta;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const launchOpts = { headless: HEADLESS, args: ['--autoplay-policy=no-user-gesture-required'] };
  if (EXECUTABLE) launchOpts.executablePath = EXECUTABLE;
  const browser = await chromium.launch(launchOpts);

  // 元数据导出 + 当前版本角色/技能顺序
  const allSkills = await exportSkillMetadata(browser);
  const byId = Object.fromEntries(allSkills.map(s => [s.id, s]));
  const durations = Object.fromEntries(allSkills.map(s => [s.id, s.replayDuration || 4]));
  const tmp = await browser.newPage();
  await tmp.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await tmp.waitForFunction(() => window.YY && window.YuyueGame, null, { timeout: 30000 });
  const chars = await tmp.evaluate(() => window.YY.CHARS.map(c => ({
    id: c.id, name: window.YY.charName(c.id), title: c.title, acts: c.acts.slice(), passive: c.passive,
  })));
  await tmp.close();
  for (const c of chars) {
    c.skillMeta = Object.fromEntries([c.passive, ...c.acts].map(id => [id, byId[id]]));
    c.durations = durations;
  }
  const jobs = chars.map((c, i) => ({ c, i })).filter(j => !ONLY.length || ONLY.includes(j.c.id));
  console.log(`[start] ${jobs.length} characters, workers=${WORKERS}, out=${OUT}`);
  let cursor = 0; const results = [];
  async function worker() {
    while (true) {
      const at = cursor++; if (at >= jobs.length) return;
      const job = jobs[at];
      try { results.push(await runCharacter(browser, job.c, job.i)); }
      catch (e) { console.error('[fail]', job.c.id, e.stack || e.message); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, worker));
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
  await browser.close();
  console.log('[all done]', results.length, 'characters');
})();
