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

test('booking API passes only public data across the game entry and survives a remote service restart', async t => {
  const { accounts, remote, handler } = fixture(t);
  accounts.exchange = async code => ({ openid: 'private-' + code, key: 'private-key' });
  const alice = await accounts.login('alice'), bob = await accounts.login('bob');
  const start = Date.now();
  let now = start;
  const app = createServer({ accounts:remote, bookings:{now:()=>now} });
  t.after(() => app.close());
  const api = async (server, token, action) => {
    const response = await request(server.server.listeners('request')[0], '/api/account/bookings', {
      method:action?'POST':'GET', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:action && JSON.stringify(action),
    });
    assert.equal(response.status,200);
    const body = await response.json();
    assert.doesNotMatch(JSON.stringify(body),/private-|openid|session|player[s]|revision/);
    return body;
  };
  const at = Math.ceil(start/60000)*60000+20*60000;
  const {changed:id} = await api(app,alice.token,{action:'publish',at,courtMode:'2d',skills:true,target:7});
  assert.equal((await api(app,bob.token)).open[0].id,id);
  assert.equal((await api(app,bob.token,{action:'accept',id})).mine[0].code,undefined);
  const restarted = createServer({accounts:remote, bookings:{now:()=>now}});
  t.after(() => restarted.close());
  now = at;
  await restarted.bookings.tick();
  const code = (await api(restarted,alice.token)).mine[0].code;
  assert.match(code,/^[A-Z2-9]{4}$/);
  assert.equal((await api(restarted,bob.token)).mine[0].code,code);
  assert.equal(restarted.rooms.rooms.get(code).bookingId,id);
  assert.equal((await request(handler,'/internal/account-bridge/bookings',{method:'POST'})).status,403);
  assert.equal((await request(restarted.server.listeners('request')[0],'/internal/account-bridge/bookings',{method:'POST'})).status,404);
});

test('split API owns appointments and opens no court, authorized WS entry wakes a match after restart', {timeout:10000}, async t=>{
  const WebSocket=require('ws');
  const now=Date.parse('2026-12-20T12:00:00+08:00'), at=now+20*60000;
  t.mock.timers.enable({apis:['Date'],now});
  const {accounts,remote}=fixture(t);
  accounts.exchange=async code=>({openid:'private-'+code,key:'mock'});
  const [host,guest,other]=await Promise.all(['host','guest','other'].map(code=>accounts.login(code)));
  const api=createServer({accounts:remote,role:'api'});
  const match=createServer({accounts:remote,role:'match'});
  const clients=[];
  t.after(async()=>{clients.forEach(ws=>ws.terminate());await match.close();await api.close();});
  const listen=async app=>{
    app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
    return '127.0.0.1:'+app.server.address().port;
  };
  const address=await listen(api);
  const page=async (account,data)=>{
    const res=await fetch('http://'+address+'/api/account/bookings',{
      method:data?'POST':'GET',body:JSON.stringify(data),
      headers:{Authorization:'Bearer '+account.token,'content-type':'application/json'}});
    assert.equal(res.status,200);
    return res.json();
  };
  assert.equal(api.engine,null);
  const denied=new WebSocket('ws://'+address+'/ws');
  await assert.rejects(once(denied,'open'),/404/);
  const {changed:id}=await page(host,{action:'publish',at,courtMode:'3d',target:15,skills:false});
  assert.equal((await page(guest,{action:'accept',id})).mine[0].code,undefined);
  const code=api.bookings.rows.get(id).code;
  assert.match(code,/^B[A-Z2-9]{3}$/);
  assert.equal((await remote.bookingOperation({op:'entry',id,code,playerId:guest.user.id})).entry,null);
  t.mock.timers.setTime(at);
  assert.equal((await page(host)).mine[0].code,code);
  assert.equal(api.rooms.rooms.size,0);
  await api.close();
  const dest=await listen(match);
  assert.equal(match.bookings,null);
  assert.equal((await fetch('http://'+dest+'/api/account/save')).status,404);
  const join=async (account,bookingId)=>{
    const ws=new WebSocket('ws://'+dest+'/ws');clients.push(ws);await once(ws,'open');
    const received=once(ws,'message');
    ws.send(JSON.stringify({t:'join',session:account.token,room:code,bookingId,roomProtocol:2,courtVersion:2}));
    return JSON.parse((await received)[0]);
  };
  assert.equal((await join(other,id)).t,'error');
  assert.equal((await join(guest,'f'.repeat(24))).t,'error');
  assert.equal(match.rooms.rooms.size,0);
  assert.equal((await join(host)).kind,'booking');
  assert.equal((await join(guest,id)).room,code);
  const room=match.rooms.rooms.get(code);
  assert.equal(room.players.length,2);assert.equal(room.rules.target,15);assert.equal(room.rules.skills,false);
  assert.equal(match.engine.intervalMs,100);
  assert.equal(match.rooms.rooms.size,1);
  t.mock.timers.setTime(at+15*60000);
  assert.equal((await remote.bookingOperation({op:'entry',id,code,playerId:guest.user.id})).entry,null);
});
