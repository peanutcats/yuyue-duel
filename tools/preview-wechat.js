'use strict';
// Development-only wx shim. This file is outside minigameRoot and is never uploaded.
const fs = require('node:fs'), path = require('node:path');
const { gzip } = require('node:zlib');
const { createServer } = require('../server/index');
const root = path.resolve(__dirname, '..');
const { bundleClient } = require('./bundle-client');
const { webBundle } = require('./build-web');
function bundle() {
  return bundleClient('minigame/game.js', {
    before: `const params = new URLSearchParams(location.search);
    if (params.has('online')) Object.assign(run('minigame/config.js'), {
      networkTransport: 'socket', serverUrl: 'ws://' + location.host + '/ws', allowLocalhost: true,
    });`,
    after: `if (params.has('stage')) {
      const app = GameGlobal.YuyueGame, YY = GameGlobal.YY, id = params.get('stage'), stage = YY.stage(id);
      if (stage) {
        YY.STAGES.slice(0, YY.STAGES.indexOf(stage) + 1).forEach(s => YY.Profile.setStars(s.id, 1));
        app.startStage(id);
        const step = Number(params.get('step') || 0);
        if (Number.isInteger(step) && step >= 0 && step < stage.steps.length) {
          app.story.i = step; app.story.resume = null; app.runStep();
        }
      }
    }`,
  });
}
const previewHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><base href="/minigame/"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>羽跃对决 · 微信运行环境预览</title><style>html,body{margin:0;background:#080e22;overflow:hidden;width:100%;height:100%;touch-action:none}canvas{display:block;touch-action:none}#capsule{position:fixed;top:12px;right:12px;border:1px solid #ffffff44;border-radius:20px;background:#0004;color:#fff9;width:82px;height:27px;display:grid;place-items:center;font:18px sans-serif;pointer-events:none}</style></head><body><div id="capsule">··· │ ◉</div><script src="/__wx.js"></script><script src="/__game.js"></script></body></html>`;
function createPreview(options = {}) {
const app = createServer(options), apiHandler = app.server.listeners('request')[0]; app.server.removeAllListeners('request');
let webJavaScript;
app.server.on('request', (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  res.setHeader('Cache-Control', 'no-store');
  if (pathname.startsWith('/api/account/')) return apiHandler(req, res);
  if (pathname === '/classic.html') {
    res.writeHead(302, { Location: '/web' + new URL(req.url, 'http://localhost').search });
    return res.end();
  }
  if (pathname === '/' || pathname === '/wechat') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(previewHtml); }
  if (pathname === '/__game.js') { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); return res.end(bundle()); }
  if (pathname === '/js/web-game.bundle.js') {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');
    const source = webBundle();
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return res.end(source);
    if (source !== webJavaScript?.source) webJavaScript = {
      source,
      compressed: new Promise(resolve => gzip(source, (error, buffer) => resolve(error ? null : buffer))),
    };
    return webJavaScript.compressed.then(buffer => {
      if (buffer) res.setHeader('Content-Encoding', 'gzip');
      return res.end(buffer || source);
    });
  }
  if (pathname === '/__wx.js') { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); return res.end(fs.readFileSync(path.join(__dirname, 'wechat-preview-wx.js'))); }
  if (pathname === '/healthz') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ ok: true, preview: true, rooms: app.rooms.rooms.size, matchmaking: app.rooms.matchmaking.stats(), features: app.rooms.features })); }
  // Browser and wx preview share this server/queue; allow only public assets.
  if (pathname === '/web' || pathname === '/index.html' || pathname === '/tools/character-lab.html' || pathname === '/tools/zhuzhu-portrait-preview.html' || /^\/(?:js|css|assets)\/[a-zA-Z0-9/_.-]+$/.test(pathname) || /^\/minigame\/src\/(?:network|prediction|account)\.js$/.test(pathname)) {
    const publicPath = pathname === '/web' ? '/index.html' : pathname;
    if (publicPath.split('/').includes('..')) { res.writeHead(403); return res.end(); }
    const file = path.resolve(root, '.' + publicPath);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    return fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404); return res.end(); }
      const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(data);
    });
  }
  if (!/^\/minigame\/(?:assets|summer-score|court-foley|court-score-[0-4]|characters-[0-3]|skill-sounds-[01])\/[a-zA-Z0-9/_.-]+$/.test(pathname)) { res.writeHead(404); return res.end(); }
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(path.join(root, 'minigame') + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (error, data) => { if (error) { res.writeHead(404); return res.end(); } res.setHeader('Content-Type', file.endsWith('.wav') ? 'audio/wav' : file.endsWith('.mp3') ? 'audio/mpeg' : file.endsWith('.js') ? 'text/javascript' : 'image/png'); res.end(data); });
});
return app;
}
if (require.main === module) {
const app = createPreview();
const port = Number(process.env.PREVIEW_PORT) || 8766;
app.server.listen(port, '127.0.0.1', () => console.log(`微信适配预览 http://127.0.0.1:${port}\n联机预览 http://127.0.0.1:${port}/?online=1\n网页预览 http://127.0.0.1:${port}/web\n两端共用本机匹配队列。仅用于开发验收，不代替微信真机测试。`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.close().then(() => process.exit(0)));
}
module.exports = { createPreview, bundle };
