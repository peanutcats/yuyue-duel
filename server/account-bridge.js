'use strict';

const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');
const { readAccountBody, validToken } = require('./accounts');

const secretHeader = 'x-yuyue-bridge-key';
const clientHeader = 'x-yuyue-client-ip';
const verifyPath = '/internal/account-bridge/verify';
const readyPath = '/internal/account-bridge/ready';
const bookingPath = '/internal/account-bridge/bookings';
const resultPath='/internal/account-bridge/match-result';
const accountRoutes = new Set([
  'GET /api/account/season/match','GET /api/account/season/cup','POST /api/account/season/reward',
  'GET /api/account/leaderboard/match','GET /api/account/leaderboard/cup',
  'POST /api/account/login', 'GET /api/account/save', 'PUT /api/account/save',
  'POST /api/account/profile', 'POST /api/account/userinfo', 'GET /api/account/history',
  'POST /api/account/logout', 'POST /api/account/link', 'POST /api/account/link/confirm',
  'POST /api/account/link/poll',
]);
const upstreamUnavailable = { code: 'ACCOUNT_SERVICE_UNAVAILABLE', message: '云存档服务暂不可用，进度已保留在设备上' };

function bridgeKey(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error('ACCOUNT_BRIDGE_KEY 须为 64 位十六进制密钥');
  }
  return value;
}

function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.writeHead(status);
  res.end(JSON.stringify(data));
}

function bridgeHandler(accounts, secret) {
  const expected = Buffer.from(bridgeKey(secret));
  const bookings = require('./booking-store').bookingStore(accounts);
  return async (req, res) => {
    if (req.method === 'GET' && req.url === '/healthz') return send(res, 200, { ok: true, mode: 'account-bridge' });
    const key = req.headers[secretHeader];
    const supplied = typeof key === 'string' ? Buffer.from(key) : Buffer.alloc(0);
    if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
      return send(res, 403, { code: 'BRIDGE_FORBIDDEN', message: '账号服务拒绝访问' });
    }
    if (req.method === 'GET' && req.url === readyPath) {
      return send(res, 200, { ok: true, mode: 'account-bridge' });
    }
    if (req.method === 'POST' && req.url === verifyPath) {
      try {
        const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
        const { user, openid, unlockedTitles } = await accounts.authenticate(token);
        return send(res, 200, { user, openid, ...(unlockedTitles ? { unlockedTitles: [...unlockedTitles] } : {}) });
      } catch (error) {
        if (error.status === 401) return send(res, 401, { code: error.code, message: error.message });
        return send(res, 503, upstreamUnavailable);
      }
    }
    if (req.method === 'POST' && req.url === bookingPath) {
      try { return send(res, 200, await bookings(await readAccountBody(req))); }
      catch (_) { return send(res, 503, upstreamUnavailable); }
    }
    if(req.method==='POST'&&req.url===resultPath){
      try{await accounts.recordRankedMatch(await readAccountBody(req));return send(res,200,{ok:true});}
      catch(error){return send(res,error.status||503,error.status?{code:error.code,message:error.message}:upstreamUnavailable);}
    }
    if (!accountRoutes.has(`${req.method} ${req.url}`)) return send(res, 404, { code: 'NOT_FOUND', message: '接口不存在' });
    const address = req.headers[clientHeader];
    return accounts.handle(req, res, req.url, typeof address === 'string' && isIP(address) ? address : req.socket.remoteAddress);
  };
}

function createAccountBridge(accounts, secret) {
  const server = http.createServer(bridgeHandler(accounts, secret));
  server.requestTimeout = 15000;
  server.headersTimeout = 15000;
  return {
    server,
    async close() {
      server.closeIdleConnections?.();
      await new Promise(resolve => server.close(resolve));
      await accounts.close();
    },
  };
}

class RemoteAccounts {
  constructor({ origin, secret, fetchAccount = globalThis.fetch }) {
    const url = URL.parse(origin);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('ACCOUNT_BRIDGE_ORIGIN 须为账号服务的 HTTPS 根地址');
    }
    this.origin = url.origin;
    this.secret = bridgeKey(secret);
    this.fetchAccount = fetchAccount;
    this.enabled = true;
  }
  async call(path, { method = 'GET', authorization, data, address, timeout = 11000 } = {}) {
    const headers = { [secretHeader]: this.secret, Accept: 'application/json' };
    if (authorization) headers.Authorization = authorization;
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    if (address && isIP(address)) headers[clientHeader] = address;
    const response = await this.fetchAccount(new URL(path, this.origin), {
      method, headers, body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(timeout), redirect: 'error',
    });
    if (!/^application\/json(?:;|$)/i.test(response.headers.get('content-type') || '')) {
      await response.body?.cancel();
      throw new Error('Invalid account service response');
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 2 * 1024 * 1024) throw new Error('Account service response too large');
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Malformed account service response');
    if (response.status >= 400 && (typeof body.code !== 'string' || typeof body.message !== 'string')) {
      throw new Error('Malformed account service error');
    }
    if (response.status === 403 && body.code === 'BRIDGE_FORBIDDEN') throw new Error('Invalid account service credentials');
    return { status: response.status, body };
  }
  async ready() {
    try {
      const { status, body } = await this.call(readyPath, { timeout: 5000 });
      if (status !== 200 || body.mode !== 'account-bridge') throw new Error();
    } catch (_) {
      throw new Error('账号服务不可达或跨环境密钥不匹配，请检查 ACCOUNT_BRIDGE_ORIGIN 和 ACCOUNT_BRIDGE_KEY');
    }
  }
  async authenticate(token) {
    if (!validToken(token)) throw Object.assign(new Error('请先使用微信登录'), { status: 401 });
    const { status, body } = await this.call(verifyPath, { method: 'POST', authorization: 'Bearer ' + token, timeout: 5000 });
    if (status === 401 && ['SESSION_EXPIRED', 'UNAUTHORIZED'].includes(body.code)) {
      throw Object.assign(new Error('登录已过期，请重新登录'), { status: 401 });
    }
    if (status !== 200 || typeof body.user?.id !== 'string') throw new Error('Account service verification failed');
    return { user: body.user, openid: body.openid, unlockedTitles: Array.isArray(body.unlockedTitles) ? new Set(body.unlockedTitles) : null };
  }
  async bookingOperation(data) {
    const { status, body } = await this.call(bookingPath, { method: 'POST', data, timeout: 16000 });
    if (status !== 200) throw Error('约球服务暂不可用');
    return body;
  }
  async recordRankedMatch(result){
    const {status}=await this.call(resultPath,{method:'POST',data:result});
    if(status!==200)throw Error('排行榜结算暂未保存');
  }
  async handle(req, res, pathname, clientAddress = req.socket.remoteAddress) {
    if (!accountRoutes.has(`${req.method} ${pathname}`)) return send(res, 404, { code: 'NOT_FOUND', message: '接口不存在' });
    try {
      const data = req.method === 'GET' || pathname === '/api/account/logout' ? undefined : await readAccountBody(req);
      const { status, body } = await this.call(pathname, {
        method: req.method, data, authorization: req.headers.authorization, address: clientAddress,
      });
      return send(res, status, body);
    } catch (error) {
      if (error.status) return send(res, error.status, { code: error.code, message: error.message });
      return send(res, 503, upstreamUnavailable);
    }
  }
  async close() {}
}

module.exports = { createAccountBridge, RemoteAccounts, bridgeHandler };
