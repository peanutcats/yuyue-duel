'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { buildCloudrun } = require('./build-cloudrun');
const { checkCloudrun } = require('./check-cloudrun');

test('cloud upload ZIP builds a complete Docker COPY runtime and starts two-client matches in both modes', async t => {
  const output = path.resolve(__dirname, '../output'); fs.mkdirSync(output, { recursive: true });
  const dir = fs.mkdtempSync(path.join(output, 'cloudrun-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = buildCloudrun(dir);
  const files = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(files.sort(), [
    '.dockerignore', 'Dockerfile', 'README.md', 'CLOUD_SAVE_1_25.md', 'CLOUDBASE_MYSQL.md', 'deployment-info.json', 'manifest.json',
    'package.json', 'package-lock.json', 'server/index.js', 'server/accounts.js', 'server/account-store.js', 'server/account-bridge.js', 'js/cloud-save.js', 'server/rooms.js', 'server/matchmaking.js',
    'js/core.js', 'js/court3d.js', 'js/court3d-skills.js', 'js/achievements.js', 'js/journey.js', 'js/roster.js', 'js/match.js', 'js/state.js', 'js/emote.js',
    'js/ai.js','js/court3d-ai.js','js/tournament.js','js/cup-trial.js','js/cup-expedition.js','server/leaderboard.js','minigame/src/ai-2d.js',
  ].sort());
  const extracted = path.join(dir, 'extracted');
  execFileSync('unzip', ['-q', archive, '-d', extracted]);
  const manifest = JSON.parse(fs.readFileSync(path.join(extracted, 'manifest.json')));
  for (const [name, hash] of Object.entries(manifest.sha256)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(extracted, name))).digest('hex'), hash);
  }
  // Only files actually selected by Docker COPY may reach the runtime. Testing
  // the whole extracted ZIP missed files present in the ZIP but absent in /app.
  const runtime = path.join(dir, 'runtime'); fs.mkdirSync(runtime);
  const dockerfile = fs.readFileSync(path.join(extracted, 'Dockerfile'), 'utf8');
  for (const [, args] of dockerfile.matchAll(/^COPY (.+)$/gm)) {
    const parts = args.trim().split(/\s+/), destination = parts.pop();
    assert.ok(destination.endsWith('/'), 'this Dockerfile uses directory destinations');
    const dest = path.join(runtime, destination); fs.mkdirSync(dest, { recursive: true });
    for (const source of parts) {
      assert.ok(!source.startsWith('--'), 'extend the test before introducing COPY flags');
      const file = path.join(extracted, source);
      fs.cpSync(file, fs.statSync(file).isDirectory() ? dest : path.join(dest, path.basename(source)), { recursive: true });
    }
  }
  const smoke = dockerfile.match(/^RUN node -e "(.+)"$/m)?.[1];
  assert.ok(smoke, 'image build must check its actual Node entrypoint dependencies');
  execFileSync(process.execPath, ['-e', smoke], { cwd: runtime });
  // Prove the build check catches the exact regression instead of falling back
  // to modules from the ZIP or workspace.
  const spatialFile = path.join(runtime, 'js/court3d.js'), spatialSource = fs.readFileSync(spatialFile);
  fs.unlinkSync(spatialFile);
  assert.throws(() => execFileSync(process.execPath, ['-e', smoke], { cwd: runtime, stdio: 'pipe' }), /Cannot find module.*court3d/);
  fs.writeFileSync(spatialFile, spatialSource);
  const config = JSON.parse(fs.readFileSync(path.join(extracted, 'deployment-info.json')));
  const app = require(path.join(runtime, 'server/index.js')).createServer({ origins: config.environmentVariables.ALLOWED_ORIGINS });
  try {
    app.server.listen(0, '127.0.0.1'); await once(app.server, 'listening');
    const result = await checkCloudrun(`http://127.0.0.1:${app.server.address().port}`);
    assert.equal(result.ok, true); assert.ok(result.checks.includes('shared match'));
    assert.equal(app.rooms.rooms.size, 0, 'smoke check must remove its temporary room');
    const sdkOriginResult = await checkCloudrun(`http://127.0.0.1:${app.server.address().port}`, { origin: config.sdkOrigin, courtMode: '3d' });
    assert.equal(sdkOriginResult.ok, true, 'configured cloud SDK origin must be accepted without opening arbitrary origins');
    assert.ok(sdkOriginResult.checks.includes('3D direction snapshots'));
    assert.equal(app.rooms.rooms.size, 0);
  } finally { await app.close(); }
});

test('cloud check refuses an Express template without opening any WebSocket or mutating its counter', async t => {
  const paths = []; let upgrades = 0;
  const server = http.createServer((req, res) => { paths.push([req.method, req.url]); res.writeHead(404); res.end('Cannot GET /healthz'); });
  server.on('upgrade', (_req, socket) => { upgrades++; socket.destroy(); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await assert.rejects(checkCloudrun(`http://127.0.0.1:${server.address().port}`), /404/);
  assert.deepEqual(paths, [['GET', '/healthz']]); assert.equal(upgrades, 0);
});

test('cloud check identifies an older physics server before creating a test room', async t => {
  let upgrades = 0;
  const server = http.createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, mode: 'authoritative', rooms: 0, physicsHz: 120, snapshotHz: 30 }));
  });
  server.on('upgrade', (_req, socket) => { upgrades++; socket.destroy(); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await assert.rejects(checkCloudrun(`http://127.0.0.1:${server.address().port}`), /物理版本尚未更新/);
  assert.equal(upgrades, 0);
});
