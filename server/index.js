'use strict';
const http = require('node:http');
const { isIP } = require('node:net');
const { WebSocketServer } = require('ws');
const { Rooms, YY, ROOM_PROTOCOL } = require('./rooms');
const { Bookings } = require('./bookings');
const { bookingStore } = require('./booking-store');
const { simulation } = require('./simulation');
const { Accounts } = require('./accounts');
const { MySQLStore } = require('./account-store');
const { createAccountBridge, RemoteAccounts } = require('./account-bridge');

function createServer(options = {}) {
  const role = options.role ?? process.env.GAME_ROLE ?? 'combined';
  if (!['combined', 'api', 'match'].includes(role)) throw Error('GAME_ROLE 须为 combined、api 或 match');
  const remoteMode = process.env.ACCOUNT_MODE === 'remote';
  const accounts = options.accounts || (remoteMode ? new RemoteAccounts({
    origin: process.env.ACCOUNT_BRIDGE_ORIGIN,
    secret: process.env.ACCOUNT_BRIDGE_KEY,
  }) : new Accounts());
  const requireAccount = options.requireAccount ?? accounts.enabled;
  const rooms = new Rooms({ maxRooms: options.maxRooms || Number(process.env.MAX_ROOMS) || 20, maxQueue: options.maxQueue || Number(process.env.MAX_QUEUE) || 100 });
  const engine = role === 'api' ? null : simulation(rooms);
  const splitMatch = role === 'match';
  rooms.splitMatch = splitMatch;
  if (role !== 'combined' && (!requireAccount || !accounts.enabled || !(accounts.store || accounts.bookingOperation))) {
    throw Error('分离服务必须配置同一套账号存储并启用登录验证');
  }
  if (accounts.enabled) rooms.features.push('account-v1', 'cloud-save-v1');
  const bookings = !splitMatch && accounts.enabled && (accounts.store || accounts.bookingOperation)
    ? new Bookings(accounts, rooms, { ...options.bookings, onDemand: role === 'api' }) : null;
  if (bookings || splitMatch) rooms.features.push('bookings-v1');
  if (bookings) rooms.onBookingVacancy = () => bookings.schedule();
  const lookup = splitMatch && (accounts.bookingOperation ? data => accounts.bookingOperation(data) : bookingStore(accounts));
  let reserving;
  function restoreCodes() {
    return reserving ||= lookup({ op: 'reserved' }).then(({ codes }) => {
      if (!Array.isArray(codes)) throw Error('请先更新约球账号服务');
      rooms.reservedCodes = new Set(codes);
    }).catch(error => { reserving = null; throw error; });
  }
  async function prepareEntry(ws, d, user) {
    // All newly accepted split reservations use Bxxx. Older codes survive cutover.
    await restoreCodes();
    if (d.t !== 'join' || d.roomProtocol !== ROOM_PROTOCOL) return true;
    const code = String(d.room || '').toUpperCase();
    if (rooms.rooms.has(code) || (!code.startsWith('B') && !rooms.reservedCodes.has(code))) return true;
    const { entry } = await lookup({ op:'entry', id:d.bookingId, code, playerId:user.id });
    if (ws.readyState !== 1 || draining) return false;
    if (!entry) return rooms.error(ws, '约球未开放或已结束，请检查房间码和参与账号');
    if (!rooms.openBooking(entry, (entry.expires - Date.now()) / 1000))
      return rooms.error(ws, '暂时无法进入约球房间，请稍后重试');
    return true;
  }
  const ranks=require('./rank-outbox').rankOutbox(accounts,role !== 'api' && accounts.enabled && options.rankOutboxFile);
  if(accounts.enabled && engine)rooms.onRankedResult=result => { ensureHeartbeat(); return ranks.enqueue(result); };
  let draining=false;
  const origins = (options.origins || process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === '1';
  const isPrivateAddr = addr => typeof addr === 'string' && /^(::ffff:)?(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$)/.test(addr);
  const clientIP = req => {
    const remote = req.socket?.remoteAddress || '';
    const wxIp = req.headers?.['x-wx-clientip'];
    if (typeof wxIp === 'string' && isIP(wxIp.trim())) return wxIp.trim();
    if (trustProxy) {
      const realIp = req.headers?.['x-real-ip'];
      if (typeof realIp === 'string' && isIP(realIp.trim())) return realIp.trim();
    }
    if (trustProxy || isPrivateAddr(remote)) {
      const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
      if (fwd && isIP(fwd)) return fwd;
    }
    return remote;
  };
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = new URL(req.url, 'http://localhost').pathname; }
    catch (_) { res.writeHead(400); return res.end(); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (splitMatch && pathname !== '/healthz') { res.writeHead(404); return res.end('Not found'); }
    if (pathname.startsWith('/api/account/')) {
      const origin = req.headers.origin;
      let sameOrigin = false; try { sameOrigin = new URL(origin).host === req.headers.host; } catch (_) {}
      if (origin && !sameOrigin && !origins.includes(origin)) { res.writeHead(403); return res.end('Forbidden'); }
      if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
      if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.writeHead(204); return res.end(); }
      const ip = clientIP(req);
      if (bookings && ['/api/account/bookings', '/api/account/bookings/mine'].includes(pathname))
        return bookings.handle(req, res, pathname, ip);
      return accounts.handle(req, res, pathname, ip);
    }
    if (pathname === '/api/announcement' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60');
      let payload = { ok: true, notices: null, invite: null };
      if (process.env.ANNOUNCEMENT_JSON) {
        try {
          const parsed = JSON.parse(process.env.ANNOUNCEMENT_JSON);
          if (parsed && typeof parsed === 'object') payload = { ok: true, notices: Array.isArray(parsed.notices) ? parsed.notices : null, invite: parsed.invite && typeof parsed.invite === 'object' ? parsed.invite : null };
        } catch (_) {}
      }
      return res.end(JSON.stringify(payload));
    }
    if (pathname === '/healthz') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ ok: true, mode: role === 'api' ? 'api' : 'authoritative', role, draining,
        simulationIntervalMs: engine?.intervalMs || 0, ranks:ranks.stats(), accounts: { enabled: accounts.enabled, required: requireAccount }, rooms: rooms.rooms.size,
        ...(bookings && { bookings: { ready: !!bookings.rows, scheduled: !!bookings.timer, wechatReminder: !!bookings.template } }),
        matchmaking: rooms.matchmaking.stats(), features: rooms.features, roster: YY.CHARS.map(c => c.id),
        physicsHz: 120, snapshotHz: 30, physicsVersion: YY.PHYSICS_VERSION, roomProtocol: ROOM_PROTOCOL }));
    }
    // Match service only: do not expose the repository or the browser build.
    res.writeHead(404); res.end('Not found');
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.requestTimeout = 15000; server.headersTimeout = 15000;
  const perIP = new Map();
  server.on('upgrade', (req, socket, head) => {
    const reject = code => { socket.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`); };
    if (role === 'api' || req.url !== '/ws') return reject('404 Not Found');
    let originOK = !req.headers.origin;
    try {
      const origin = new URL(req.headers.origin);
      originOK = origins.length ? origins.includes(origin.origin) : origin.host === req.headers.host;
    } catch (_) {}
    if (!originOK) return reject('403 Forbidden');
    // Extract real client IP across Caddy / CloudRun / WeChat gateway hops.
    const ip = clientIP(req);
    const sharedGateway = !trustProxy && ip === socket.remoteAddress && isPrivateAddr(ip) && !/^(::ffff:)?127\.|^::1$/.test(ip);
    if (wss.clients.size >= 100 || (!sharedGateway && (perIP.get(ip) || 0) >= 30)) return reject('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, ws => {
      perIP.set(ip, (perIP.get(ip) || 0) + 1);
      ws.on('close', () => { const n = (perIP.get(ip) || 1) - 1; if (n) perIP.set(ip, n); else perIP.delete(ip); });
      wss.emit('connection', ws, req);
    });
  });
  wss.on('connection', ws => {
    ensureHeartbeat();
    ws.alive = true; ws.tokens = 240; ws.budgetAt = ws.connectedAt = performance.now();
    const unauth = setTimeout(() => { if (!ws.slot && !ws.ticket) ws.close(1008, 'join timeout'); }, 10000);
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      const t = performance.now(); ws.tokens = Math.min(240, ws.tokens + (t - ws.budgetAt) * 0.12); ws.budgetAt = t;
      if (--ws.tokens < 0 || binary) return ws.close(1008, 'invalid traffic');
      try {
        const d = JSON.parse(data.toString());
        if(draining && ['create','join','queue_join','rematch','ready'].includes(d?.t))
          return rooms.error(ws,'比赛服务维护中，请稍后开赛');
        if (!ws.slot && ['create','join','resume','queue_join','queue_resume'].includes(d?.t) && (requireAccount || d.session)) {
          if (ws.authenticating) return;
          ws.authenticating = true;
          accounts.authenticate(d.session).then(async s => {
            if (ws.readyState !== 1) return;
            if (splitMatch) {
              try { if (!await prepareEntry(ws, d, s.user)) return; }
              catch (_) { return rooms.error(ws, '约球服务暂不可用，请稍后重试'); }
            }
            if (ws.readyState !== 1) return;
            if(draining && ['create','join','queue_join'].includes(d.t))
              return rooms.error(ws,'比赛服务维护中，请稍后开赛');
            ws.identity = s.user; ws.rankAccount = s.openid; ws.unlockedTitles = s.unlockedTitles || null; rooms.message(ws, d);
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
  let heartbeat;
  function ensureHeartbeat() {
    if (!heartbeat && !closing) heartbeat = setInterval(checkConnections, 10000);
  }
  function checkConnections() {
    ranks.retry();
    for (const ws of wss.clients) {
      if (!ws.slot && !ws.ticket && performance.now() - ws.connectedAt >= 10000) ws.close(1008, 'join timeout');
      else if (!ws.alive) ws.terminate();
      else { ws.alive = false; ws.ping(); }
    }
    engine?.report();
    if (!wss.clients.size && !ranks.stats().pending) {
      clearInterval(heartbeat); heartbeat = null;
    }
  }
  server.once('listening', () => {
    if (ranks.stats().pending) { ranks.retry(); ensureHeartbeat(); }
    bookings?.start();
  });
  let closing = null;
  function close() {
    if (closing) return closing;
    draining=true;
    bookings?.stop();
    engine?.stop(); clearInterval(heartbeat);
    for (const ws of wss.clients) {
      try { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ended', message: '服务器维护更新，请稍后重试' })); } catch (_) {}
      try { ws.close(1001, 'server shutdown'); } catch (_) {}
      try { ws.terminate(); } catch (_) {}
    }
    server.closeIdleConnections?.();
    closing = new Promise(resolve => { wss.close(() => server.close(resolve)); })
      .then(() => ranks.close())
      .then(() => bookings?.close())
      .then(() => accounts.close());
    return closing;
  }
  async function drain(ms){
    draining=rooms.draining=true;
    bookings?.stop();
    const until=Date.now()+ms;
    while(Date.now()<until && [...rooms.rooms.values()].some(r=>r.phase==='playing'||r.phase==='countdown'))
      await new Promise(resolve=>setTimeout(resolve,200));
    return close();
  }
  return { server, rooms, wss, accounts, bookings, ranks, engine, role, drain, close,
    prepare: splitMatch ? restoreCodes : null };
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
      const defaultFile=process.env.ACCOUNT_DB_FILE && process.env.ACCOUNT_DB_FILE!==':memory:'
        ? process.env.ACCOUNT_DB_FILE+'.ranks.sqlite'
        : require('node:path').join(require('node:os').homedir(),'.yuyue',accountMode+'-ranks.sqlite');
      app = createServer({rankOutboxFile:process.env.RANK_OUTBOX_FILE||defaultFile});
    }
    if (accountMode === 'remote') {
      await app.accounts.ready();
    } else if (accountMode === 'local' && process.env.ACCOUNT_DB === 'postgres') {
      if (!app.accounts.secret) throw new Error('PostgreSQL 部署须配置 WX_APP_SECRET');
      await app.accounts.store.ready();
    }
    await app.prepare?.();
    if (process.env.USAGE_LOG === '1') require('./usage').trackUsage(app.server, app.role || 'bridge');
    const port = Number(process.env.PORT) || 8080, host = process.env.HOST || '127.0.0.1';
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(port, host, resolve);
    });
    const service = bridgeAccounts ? 'account bridge' : 'Badminton authoritative server';
    const storage = bridgeAccounts ? 'MySQLStore' : app.accounts.store?.constructor.name || (accountMode === 'remote' ? 'remote' : 'none');
    console.log(`${service} listening on ${host}:${port}`, { role: app.role || 'bridge', storage });
  } catch (error) {
    if (app) await app.close();
    else await bridgeAccounts?.close();
    throw error;
  }
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
    const grace=Math.max(0,Number(process.env.MATCH_DRAIN_MS??5000)||0);
    const force = setTimeout(() => process.exit(1), grace+10000);
    force.unref?.();
    (app.drain?app.drain(grace):app.close()).then(() => process.exit(0), () => process.exit(1));
  });
}
if (require.main === module) start().catch(error => {
  const postgresFailure = process.env.ACCOUNT_DB === 'postgres' && !/^(PG|PostgreSQL)/.test(error.message);
  console.error('服务启动失败：', postgresFailure ? (error.code || error.name) : error.message);
  process.exitCode = 1;
});
module.exports = { createServer };
