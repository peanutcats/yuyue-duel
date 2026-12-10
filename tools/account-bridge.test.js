'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { Readable } = require('node:stream');
const test = require('node:test');
const { Accounts } = require('../server/accounts');
const { createAccountBridge, RemoteAccounts, bridgeHandler } = require('../server/account-bridge');
const { SQLiteStore } = require('../server/account-store');
const { createServer } = require('../server/index');

const origin = 'https://account-bridge.example';
const secret = 'a'.repeat(64);

function request(handler, url, { method = 'GET', headers = {}, body } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]);
  req.url = url;
  req.method = method;
  req.headers = Object.fromEntries(new Headers(headers));
  req.socket = { remoteAddress: '192.0.2.3' };
  return new Promise((resolve, reject) => {
    const response = new Headers();
    let status = 200;
    const res = {
      setHeader: (key, value) => response.set(key, value),
      writeHead: value => { status = value; },
      end: body => resolve(new Response(body, { status, headers: response })),
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

function fixture(t) {
  const accounts = new Accounts({
    store: new SQLiteStore(':memory:'),
    exchange: async () => ({ openid: 'existing-private-openid', key: 'existing-private-session-key' }),
  });
  const bridge = createAccountBridge(accounts, secret);
  t.after(() => bridge.close());
  const handler = bridge.server.listeners('request')[0];
  const calls = [];
  const fetchAccount = async (url, options) => {
    assert.equal(url.origin, origin);
    assert.equal(options.redirect, 'error');
    calls.push(url.pathname);
    return request(handler, url.pathname, options);
  };
  return { accounts, bridge, handler, calls, fetchAccount, remote: new RemoteAccounts({ origin, secret, fetchAccount }) };
}

test('old account service requires the bridge key and serves only account routes', async t => {
  const { bridge, handler, fetchAccount, remote } = fixture(t);
  const health = await request(handler, '/healthz');
  assert.deepEqual(await health.json(), { ok: true, mode: 'account-bridge' });
  assert.equal(bridge.server.listenerCount('upgrade'), 0);
  assert.equal((await request(handler, '/api/account/save')).status, 403);
  assert.equal((await request(handler, '/internal/account-bridge/ready')).status, 403);
  const headers = { 'X-Yuyue-Bridge-Key': secret };
  for (const path of ['/ws', '/api/count', '/api/account/other']) {
    assert.equal((await request(handler, path, { headers })).status, 404);
  }
  const wrongKey = new RemoteAccounts({ origin, secret: 'b'.repeat(64), fetchAccount });
  await assert.rejects(wrongKey.ready(), /密钥不匹配/);
  await remote.ready();
});

test('new game entry uses the original account and save, passes conflicts and verifies a room session once', async t => {
  const { accounts, calls, remote } = fixture(t);
  const oldLogin = await accounts.login('first');
  await accounts.write(await accounts.authenticate(oldLogin.token), {
    baseRevision: 0,
    save: { v: 1, profile: {}, settings: { sound: false } },
  });

  const app = createServer({ accounts: remote });
  t.after(() => app.close());
  const handler = app.server.listeners('request')[0];
  const health = await (await request(handler, '/healthz')).json();
  assert.deepEqual(health.accounts, { enabled: true, required: true });
  const api = async (path, method, data, token) => {
    const response = await request(handler, '/api/account/' + path, {
      method,
      headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: data && JSON.stringify(data),
    });
    return { status: response.status, body: await response.json() };
  };
  const login = await api('login', 'POST', { code: 'new-code' });
  assert.equal(login.status, 200);
  const { user, token, save, revision } = login.body;
  assert.deepEqual(user, oldLogin.user);
  assert.equal(revision, 1);
  assert.equal(save.settings.sound, false);
  assert.doesNotMatch(JSON.stringify(login.body), /existing-private|a{64}/);
  assert.equal((await api('save', 'GET', undefined, oldLogin.token)).body.revision, 1);

  const nextSave = { ...save, settings: { ...save.settings, sound: true } };
  const conflict = await api('save', 'PUT', { baseRevision: 0, save: nextSave }, token);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.current.revision, 1);
  assert.equal((await api('save', 'PUT', { baseRevision: 1, save: nextSave }, token)).body.revision, 2);
  assert.equal((await accounts.store.read('existing-private-openid')).revision, 2);

  const ws = new EventEmitter();
  ws.readyState = 1;
  ws.send = raw => { const frame = JSON.parse(raw); ws.emit(frame.t, frame); };
  ws.close = () => { ws.readyState = 3; ws.emit('close'); };
  app.wss.emit('connection', ws);
  t.after(() => ws.close());
  const welcome = once(ws, 'welcome');
  ws.emit('message', JSON.stringify({ t: 'create', roomProtocol: 2, session: token, identity: { id: 'forged' } }), false);
  await welcome;
  assert.deepEqual(ws.identity, user);
  const countAfterJoin = calls.length;
  assert.equal(calls.at(-1), '/internal/account-bridge/verify');
  ws.emit('message', JSON.stringify({ t: 'ready', ready: true }), false);
  app.rooms.broadcastAll();
  assert.equal(calls.length, countAfterJoin);

  assert.equal((await api('logout', 'POST', undefined, token)).status, 200);
  await assert.rejects(remote.authenticate(token), { status: 401 });
  assert.equal((await api('save', 'GET', undefined, token)).status, 401);
});

test('account forwarding preserves safe WeChat diagnostics and handles invalid upstream responses', async t => {
  const { accounts, calls, remote } = fixture(t);
  accounts.exchange = async () => {
    throw Object.assign(new Error('微信登录暂不可用（WX_DNS）'), {
      status: 503, code: 'WECHAT_UNAVAILABLE', diagnostic: 'WX_DNS', requestId: 'abcdef123456',
    });
  };
  const accountRequest = req => (incoming, res) => req.handle(incoming, res, '/api/account/login');
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"code":"valid"}' };
  const failure = await request(accountRequest(remote), '/api/account/login', options);
  assert.equal(failure.status, 503);
  assert.equal((await failure.json()).diagnostic, 'WX_DNS');
  const tooLarge = await request(accountRequest(remote), '/api/account/login', {
    ...options, body: JSON.stringify({ code: 'x'.repeat(129 * 1024) }),
  });
  assert.equal(tooLarge.status, 413);
  assert.equal(calls.length, 1);

  const invalid = new RemoteAccounts({ origin, secret, fetchAccount: async () => new Response('<html>502</html>', { status: 502 }) });
  const response = await request(accountRequest(invalid), '/api/account/login', options);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'ACCOUNT_SERVICE_UNAVAILABLE');
  assert.throws(() => new RemoteAccounts({ origin: 'http://untrusted.example', secret }), /HTTPS 根地址/);
  assert.throws(() => new RemoteAccounts({ origin: origin + '/other', secret }), /HTTPS 根地址/);
  assert.throws(() => bridgeHandler(accounts, 'short'), /64 位/);
});
