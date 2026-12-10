'use strict';
const http = require('node:http');
const { isIP } = require('node:net');
const { WebSocketServer } = require('ws');
const { Rooms, YY, ROOM_PROTOCOL } = require('./rooms');
const { Accounts } = require('./accounts');
const { MySQLStore } = require('./account-store');
const { createAccountBridge, RemoteAccounts } = require('./account-bridge');

function createServer(options = {}) {
  const remoteMode = process.env.ACCOUNT_MODE === 'remote';
  const accounts = options.accounts || (remoteMode ? new RemoteAccounts({
    origin: process.env.ACCOUNT_BRIDGE_ORIGIN,
    secret: process.env.ACCOUNT_BRIDGE_KEY,
  }) : new Accounts());
  const requireAccount = options.requireAccount ?? accounts.enabled;
  const rooms = new Rooms({ maxRooms: options.maxRooms || Number(process.env.MAX_ROOMS) || 20, maxQueue: options.maxQueue || Number(process.env.MAX_QUEUE) || 100 });
  if (accounts.enabled) rooms.features.push('account-v1', 'cloud-save-v1');
  const pendingRanks=new Map();
  function persistRank(entry){
    if(entry.writing)return entry.writing;
    entry.writing=Promise.resolve().then(()=>accounts.recordRankedMatch(entry.result)).then(()=>pendingRanks.delete(entry.result.id))
      .catch(()=>{entry.retryAt=Date.now()+10000;console.warn('排行榜结算等待重试');})
      .finally(()=>{entry.writing=null;});
    return entry.writing;
  }
  if(accounts.enabled)rooms.onRankedResult=result=>{
    const entry={result,retryAt:0};pendingRanks.set(result.id,entry);persistRank(entry);
  };
  const origins = (options.origins || process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === '1';
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = new URL(req.url, 'http://localhost').pathname; }
    catch (_) { res.writeHead(400); return res.end(); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (pathname.startsWith('/api/account/')) {
      const origin = req.headers.origin;
      let sameOrigin = false; try { sameOrigin = new URL(origin).host === req.headers.host; } catch (_) {}
      if (origin && !sameOrigin && !origins.includes(origin)) { res.writeHead(403); return res.end('Forbidden'); }
      if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
      if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.writeHead(204); return res.end(); }
      return accounts.handle(req, res, pathname);
    }
    if (pathname === '/healthz') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ ok: true, mode: 'authoritative', accounts: { enabled: accounts.enabled, required: requireAccount }, rooms: rooms.rooms.size, matchmaking: rooms.matchmaking.stats(), features: rooms.features, physicsHz: 120, snapshotHz: 30, physicsVersion: YY.PHYSICS_VERSION, roomProtocol: ROOM_PROTOCOL }));
    }
    // Match service only: do not expose the repository or the browser build.
    res.writeHead(404); res.end('Not found');
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.requestTimeout = 15000; server.headersTimeout = 15000;
  const perIP = new Map();
  server.on('upgrade', (req, socket, head) => {
    const reject = code => { socket.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`); };
    if (req.url !== '/ws') return reject('404 Not Found');
    let originOK = !req.headers.origin;
    try {
      const origin = new URL(req.headers.origin);
      originOK = origins.length ? origins.includes(origin.origin) : origin.host === req.headers.host;
    } catch (_) {}
    if (!originOK) return reject('403 Forbidden');
    // Enabled only behind our private Caddy service, which replaces this header.
    const forwarded = req.headers['x-real-ip'];
    const ip = trustProxy && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : socket.remoteAddress;
    if (wss.clients.size >= 100 || (perIP.get(ip) || 0) >= 30) return reject('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, ws => {
      perIP.set(ip, (perIP.get(ip) || 0) + 1);
      ws.on('close', () => { const n = (perIP.get(ip) || 1) - 1; if (n) perIP.set(ip, n); else perIP.delete(ip); });
      wss.emit('connection', ws, req);
    });
  });
  wss.on('connection', ws => {
    ws.alive = true; ws.tokens = 240; ws.budgetAt = ws.connectedAt = performance.now();
    const unauth = setTimeout(() => { if (!ws.slot && !ws.ticket) ws.close(1008, 'join timeout'); }, 10000);
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      const t = performance.now(); ws.tokens = Math.min(240, ws.tokens + (t - ws.budgetAt) * 0.12); ws.budgetAt = t;
      if (--ws.tokens < 0 || binary) return ws.close(1008, 'invalid traffic');
      try {
        const d = JSON.parse(data.toString());
        if (!ws.slot && ['create','join','resume','queue_join','queue_resume'].includes(d?.t) && (requireAccount || d.session)) {
          if (ws.authenticating) return;
          ws.authenticating = true;
          accounts.authenticate(d.session).then(s => {
            if (ws.readyState !== 1) return;
            ws.identity = s.user;ws.rankAccount=s.openid; rooms.message(ws, d);
          }).catch(error => {
            const unavailable = accounts instanceof RemoteAccounts && error.status !== 401;
            rooms.error(ws, unavailable ? '账号服务暂不可用，请稍后重试' : '微信登录已过期，请重新登录');
            ws.close(unavailable ? 1013 : 1008, unavailable ? 'account service unavailable' : 'authentication required');
          }).finally(() => { ws.authenticating = false; });
        } else rooms.message(ws, d);
      } catch (_) { ws.close(1008, 'invalid message'); }
    });
    ws.on('close', () => { clearTimeout(unauth); rooms.disconnected(ws); });
  });
  let previous = performance.now(), acc = 0, sendAcc = 0, overruns = 0;
  const loop = setInterval(() => {
    const t = performance.now(), elapsed = Math.max(0, (t - previous) / 1000); previous = t;
    if (elapsed > 0.25) overruns++;
    acc += Math.min(0.25, elapsed); sendAcc += elapsed;
    let n = 0;
    while (acc >= YY.C.DT && n++ < 30) { rooms.step(); acc -= YY.C.DT; }
    if (sendAcc >= 1 / 30) { sendAcc %= 1 / 30; rooms.broadcastAll(); }
  }, 4);
  const heartbeat = setInterval(() => {
    for(const entry of pendingRanks.values())if(entry.retryAt<=Date.now())persistRank(entry);
    for (const ws of wss.clients) {
      if (!ws.slot && !ws.ticket && performance.now() - ws.connectedAt >= 10000) ws.close(1008, 'join timeout');
      else if (!ws.alive) ws.terminate();
      else { ws.alive = false; ws.ping(); }
    }
    if (overruns) { console.warn('simulation scheduler delayed', { overruns, rooms: rooms.rooms.size }); overruns = 0; }
  }, 10000);
  function close() {
    clearInterval(loop); clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
    return new Promise(resolve => { wss.close(() => server.close(resolve)); })
      .then(()=>Promise.all([...pendingRanks.values()].map(persistRank))).then(() => accounts.close());
  }
  return { server, rooms, wss, accounts, close };
}
async function start() {
  const accountMode = process.env.ACCOUNT_MODE || 'local';
  if (!['local', 'remote', 'bridge'].includes(accountMode)) throw new Error('ACCOUNT_MODE 须为 local、remote 或 bridge');
  const bridgeAccounts = accountMode === 'bridge' ? new Accounts() : null;
  let app;
  try {
    if (bridgeAccounts) {
      if (!(bridgeAccounts.store instanceof MySQLStore)) throw new Error('账号服务须配置原环境的 MySQL DB_* 变量');
      if (!bridgeAccounts.secret) throw new Error('账号服务须配置 WX_APP_SECRET');
      app = createAccountBridge(bridgeAccounts, process.env.ACCOUNT_BRIDGE_KEY);
      try { await bridgeAccounts.store.ready(); }
      catch (error) { throw new Error(`账号服务连接 MySQL 失败（${error.code || error.name}）`); }
    } else {
      app = createServer();
    }
    if (accountMode === 'remote') {
      await app.accounts.ready();
    } else if (accountMode === 'local' && process.env.ACCOUNT_DB === 'postgres') {
      if (!app.accounts.secret) throw new Error('PostgreSQL 部署须配置 WX_APP_SECRET');
      await app.accounts.store.ready();
    }
    const port = Number(process.env.PORT) || 8080, host = process.env.HOST || '127.0.0.1';
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(port, host, resolve);
    });
    const service = bridgeAccounts ? 'account bridge' : 'Badminton authoritative server';
    console.log(`${service} listening on ${host}:${port}`);
    if (bridgeAccounts) {
      bridgeAccounts.refreshRankings().catch(() => {});
    }
  } catch (error) {
    if (app) await app.close();
    else await bridgeAccounts?.close();
    throw error;
  }
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => app.close().then(() => process.exit(0)));
}
if (require.main === module) start().catch(error => {
  const postgresFailure = process.env.ACCOUNT_DB === 'postgres' && !/^(PG|PostgreSQL)/.test(error.message);
  console.error('服务启动失败：', postgresFailure ? (error.code || error.name) : error.message);
  process.exitCode = 1;
});
module.exports = { createServer };
