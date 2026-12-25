'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const sourceRoot = path.join(root, 'assets/characters/painted');
const outRoot = path.join(root, 'assets/characters/web');

function hasCwebp() {
  try {
    execFileSync('cwebp', ['-version'], { stdio: 'ignore' });
    return true;
  } catch (_) {
    return false;
  }
}

function encodeWebp(src, dest, kind, size) {
  const tmpA = dest + '.lossy.tmp';
  const tmpB = dest + '.lossless.tmp';
  try {
    const preferLossy = kind === 'avatar' || size > 130 * 1024;
    if (preferLossy) {
      execFileSync('cwebp', ['-quiet', '-q', kind === 'avatar' ? '82' : '84', '-alpha_q', '92', '-m', '6', src, '-o', tmpA]);
      fs.renameSync(tmpA, dest);
      return;
    }
    execFileSync('cwebp', ['-quiet', '-lossless', '-z', '7', src, '-o', tmpB]);
    execFileSync('cwebp', ['-quiet', '-q', '84', '-alpha_q', '92', '-m', '6', src, '-o', tmpA]);
    const pick = fs.statSync(tmpB).size <= fs.statSync(tmpA).size * 1.05 ? tmpB : tmpA;
    fs.renameSync(pick, dest);
  } finally {
    fs.rmSync(tmpA, { force: true });
    fs.rmSync(tmpB, { force: true });
  }
}

function buildWebArt({ force = false, silent = false } = {}) {
  const manifestPath = path.join(sourceRoot, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return { built: 0, skipped: 0, totalSrc: 0, totalOut: 0 };
  const cwebp = hasCwebp();
  if (!cwebp) {
    if (!silent) console.warn('[build-web-art] cwebp 未安装，跳过 WebP 转换，网页版将回退使用 PNG');
    return { built: 0, skipped: 0, totalSrc: 0, totalOut: 0 };
  }
  const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = [];
  for (const [id, entry] of Object.entries(data.characters || {})) {
    for (const kind of ['portrait', 'avatar', 'rig', ...(entry.hair ? ['hair'] : []), ...(entry.expression ? ['expression'] : []), ...(entry.idle ? ['idle'] : [])]) {
      entries.push({ id, kind, src: path.join(sourceRoot, id, kind + '.png') });
    }
  }
  for (const skin of ['forge', 'prism', 'tide', 'luna', 'vibe', 'tempest']) {
    for (const kind of ['portrait', 'avatar', 'rig', 'hair', 'expression', 'idle']) {
      const src = path.join(sourceRoot, skin, kind + '.png');
      if (fs.existsSync(src)) entries.push({ id: skin, kind, src });
    }
  }

  let built = 0, skipped = 0, totalSrc = 0, totalOut = 0;
  const expected = new Set();
  for (const { id, kind, src } of entries) {
    if (!fs.existsSync(src)) continue;
    const srcStat = fs.statSync(src);
    totalSrc += srcStat.size;
    const dir = path.join(outRoot, id);
    const dest = path.join(dir, kind + '.webp');
    expected.add(dest);
    fs.mkdirSync(dir, { recursive: true });
    const fresh = !force && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= srcStat.mtimeMs && fs.statSync(dest).size > 0;
    if (fresh) {
      skipped++;
    } else {
      encodeWebp(src, dest, kind, srcStat.size);
      built++;
    }
    totalOut += fs.statSync(dest).size;
  }

  // Clean stale files if any
  if (fs.existsSync(outRoot)) {
    for (const dirent of fs.readdirSync(outRoot, { withFileTypes: true })) {
      if (!dirent.isDirectory()) continue;
      const sub = path.join(outRoot, dirent.name);
      for (const file of fs.readdirSync(sub)) {
        const full = path.join(sub, file);
        if (!expected.has(full)) fs.rmSync(full, { force: true });
      }
    }
  }

  if (!silent) {
    const pct = totalSrc ? ((1 - totalOut / totalSrc) * 100).toFixed(1) : '0.0';
    console.log(`网页角色立绘 WebP 已同步：新增/更新 ${built} 张，跳过 ${skipped} 张；${(totalSrc / 1024 / 1024).toFixed(2)} MiB → ${(totalOut / 1024 / 1024).toFixed(2)} MiB（节省 ${pct}%）`);
  }
  return { built, skipped, totalSrc, totalOut };
}

if (require.main === module) {
  buildWebArt({ force: process.argv.includes('--force') });
}

module.exports = { buildWebArt };
