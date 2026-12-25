'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');

// Explicit files only: never recursively archive the project, local credentials,
// the template database, node_modules, or the client package.
const sources = {
  'Dockerfile': 'deploy/Dockerfile',
  '.dockerignore': '.dockerignore',
  'package.json': 'package.json',
  'package-lock.json': 'package-lock.json',
  'server/index.js': 'server/index.js',
  'server/simulation.js': 'server/simulation.js',
  'server/usage.js': 'server/usage.js',
  'server/rank-outbox.js': 'server/rank-outbox.js',
  'server/bookings.js': 'server/bookings.js',
  'server/booking-store.js': 'server/booking-store.js',
  'server/booking-reminder.js': 'server/booking-reminder.js',
  'server/seasons.js': 'server/seasons.js',
  'server/accounts.js': 'server/accounts.js',
  'server/leaderboard.js': 'server/leaderboard.js',
  'server/account-bridge.js': 'server/account-bridge.js',
  'server/account-store.js': 'server/account-store.js',
  'js/cloud-save.js': 'js/cloud-save.js',
  'server/rooms.js': 'server/rooms.js',
  'server/matchmaking.js': 'server/matchmaking.js',
  'js/core.js': 'js/core.js',
  'js/achievements.js': 'js/achievements.js',
  'js/journey.js': 'js/journey.js',
  'js/tournament.js': 'js/tournament.js',
  'js/cup-trial.js': 'js/cup-trial.js',
  'js/cup-relics.js': 'js/cup-relics.js',
  'js/cup-evolution.js': 'js/cup-evolution.js',
  'js/cup-cards.js': 'js/cup-cards.js',
  'js/cup-loadout.js': 'js/cup-loadout.js',
  'js/cup-expedition.js': 'js/cup-expedition.js',
  'js/ai.js': 'js/ai.js',
  'minigame/src/ai-2d.js': 'minigame/src/ai-2d.js',
  'js/roster.js': 'js/roster.js',
  'js/match.js': 'js/match.js',
  'js/state.js': 'js/state.js',
  'js/emote.js': 'js/emote.js',
  'README.md': 'deploy/WECHAT_CLOUDRUN.md',
  'WECHAT_BOOKINGS.md': 'deploy/WECHAT_BOOKINGS.md',
  'CLOUDBASE_MYSQL.md': 'deploy/CLOUDBASE_MYSQL.md',
  'CLOUD_SAVE_1_25.md': 'CLOUD_SAVE_1_25.md',
  'deployment-info.json': 'deploy/cloudrun.json',
};

// This Dockerfile uses plain COPY instructions with directory destinations.
// Compare both sides before replacing the last upload ZIP.
function checkCopySources(dockerfile, files) {
  const copied = new Set();
  for (const [, args] of dockerfile.matchAll(/^\s*COPY\s+(.+)$/gmi)) {
    const parts = args.trim().split(/\s+/);
    const dest = parts.pop();
    for (const source of parts) {
      const matches = files.filter(file => source.endsWith('/') ? file.startsWith(source) : file === source);
      if (!matches.length) throw Error('Dockerfile COPY 引用了部署包中不存在的文件 ' + source);
      for (const file of matches) {
        const relative = source.endsWith('/') ? file.slice(source.length) : path.posix.basename(file);
        copied.add(path.posix.join(dest, relative));
      }
    }
  }
  const missing = files.filter(file => (file.endsWith('.js') || /^package(-lock)?\.json$/.test(file)) && !copied.has(file));
  if (missing.length) throw Error('Dockerfile 未把以下文件复制到服务运行目录 ' + missing.join(', '));
}

function buildCloudrun(outputDir = path.join(root, 'output')) {
  fs.mkdirSync(outputDir, { recursive: true });
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'yuyue-cloudrun-'));
  const archive = path.resolve(outputDir, 'yuyue-cloudrun.zip');
  try {
    const hashes = {};
    for (const [dest, source] of Object.entries(sources)) {
      const data = fs.readFileSync(path.join(root, source));
      const file = path.join(staging, dest);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      hashes[dest] = createHash('sha256').update(data).digest('hex');
    }
    checkCopySources(fs.readFileSync(path.join(staging, 'Dockerfile'), 'utf8'), Object.keys(hashes));
    fs.writeFileSync(path.join(staging, 'manifest.json'), JSON.stringify({
      clientVersion: require('../minigame/config').version, sha256: hashes,
    }, null, 2) + '\n');
    // Build a new archive, rather than updating an older ZIP that may retain files.
    const temporaryArchive = path.join(staging, 'bundle.zip');
    execFileSync('zip', ['-q', '-X', '-9', temporaryArchive, ...Object.keys(sources), 'manifest.json'], { cwd: staging });
    fs.copyFileSync(temporaryArchive, archive);
    return archive;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}
if (require.main === module) {
  const archive = buildCloudrun();
  console.log(`云托管上传包：${archive}\n大小：${(fs.statSync(archive).size / 1024).toFixed(1)} KiB\n只生成本地文件；尚未部署到云端。`);
}
module.exports = { buildCloudrun, checkCopySources };
