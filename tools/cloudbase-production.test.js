'use strict';

const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const config = require('../minigame/config');
const createPlatform = require('../minigame/src/platform');
const { Accounts } = require('../server/accounts');
const { createStore, postgresConfig, PostgreSQLStore } = require('../server/account-store');
const { importAccounts } = require('./migrate-mysql-accounts');

function native(version) {
  return { getAccountInfoSync: () => ({ miniProgram: { envVersion: version } }) };
}

test('ordinary builds keep develop and trial leaderboards out of production', async t => {
  const { loadGame } = require('./wechat-test-harness');
  assert.equal(config.cloud.service, 'yuyue-prod');
  for (const version of ['develop', 'trial', 'release']) {
    const calls = [];
    const h = loadGame({ firstVisit: true, wxOverrides: {
      ...native(version),
      cloud: {
        init() {},
        async callContainer({config, header, path, method}) {
          calls.push([config.env, header['X-WX-SERVICE'], method, path]);
          return {statusCode:200, data:{kind:path.split('/').pop(), rows:[], total:0}};
        },
      },
    } });
    t.after(() => h.app.destroy());
    const {app} = h;
    const [env, service] = version === 'release' ? ['useful-albatross-d6ejnj7ac8f66fb','yuyue-prod'] : ['prod-d9g91zv98490ac83f','yuyue-dev'];
    assert.equal(app.net.config.cloud.service, service, version);
    assert.equal(app.account.config.storagePrefix, version === 'release' ? undefined : 'development:');
    for (const scope of ['season','all']) for (const kind of ['match','cup']) {
      await app.ui.loadRankings(kind, scope);
      assert.equal(app.ui.rankPage.data.kind, kind);
    }
    const paths = ['season/match','season/cup','leaderboard/match','leaderboard/cup'];
    assert.deepEqual(calls, paths.map(path=>[env,service,'GET','/api/account/'+path]), version);
  }
});

test('explicit test builds isolate local progress and never redirect release traffic', () => {
  const { loadGame } = require('./wechat-test-harness');
  const storage = new Map([['yuyue.settings', '{"original":true}']]);
  const development = loadGame({ storage, wxOverrides: native('develop'), productionPreview: false });
  const production = loadGame({ storage, wxOverrides: native('release') });
  try {
    assert.equal(development.app.net.config.cloud.env, 'prod-d9g91zv98490ac83f');
    assert.equal(development.app.net.config.cloud.service, 'yuyue-dev');
    assert.equal(production.app.net.config.cloud.env, 'useful-albatross-d6ejnj7ac8f66fb');
    assert.equal(production.app.net.config.cloud.service, 'yuyue-prod');
    assert.equal(config.resolve(native('trial'), false).cloud.service, 'yuyue-dev');
    assert.equal(config.resolve(native('trial'), true).cloud.service, 'yuyue-rehearsal');
    assert.equal(config.resolve(native('trial'), 'production').cloud.service, 'yuyue-prod');
    assert.equal(config.resolve(native('develop'), 'production').cloud.service, 'yuyue-prod');
    assert.equal(config.resolve(native('develop'), 'production').storagePrefix, 'cloudbase-production-check:');
    assert.equal(config.resolve({}, false).networkTransport, 'off');
    const wx = development.wx;
    const preview = createPlatform(wx, config.resolve(native('trial'), true));
    const dev = createPlatform(wx, config.resolve(native('develop'), false));
    const live = createPlatform(wx, config.resolve(native('release'), true));
    const verification = createPlatform(wx, config.resolve(native('trial'), 'production'));
    assert.deepEqual(live.read('yuyue.settings', {}), { original: true });
    assert.deepEqual(dev.read('yuyue.settings', {}), {});
    dev.write('yuyue.settings', { version: 'dev' });
    preview.write('yuyue.settings', { version: 'preview' });
    verification.write('yuyue.settings', { version: 'verification' });
    assert.deepEqual(live.read('yuyue.settings', {}), { original: true });
    assert.deepEqual(dev.read('yuyue.settings', {}), { version: 'dev' });
    assert.deepEqual(preview.read('yuyue.settings', {}), { version: 'preview' });
    assert.deepEqual(verification.read('yuyue.settings', {}), { version: 'verification' });
  } finally {
    development.app.destroy();
    production.app.destroy();
  }
});

for (const [version, productionPreview, env, service, wsService, prefix] of [
  ['trial', undefined, 'prod-d9g91zv98490ac83f', 'yuyue-dev', 'yuyue-dev', 'development:'],
  ['trial', 'production', 'useful-albatross-d6ejnj7ac8f66fb', 'yuyue-prod', 'yuyue-prod', 'cloudbase-production-check:'],
  ['release', {preview:false,matchService:'yuyue-match'}, 'useful-albatross-d6ejnj7ac8f66fb', 'yuyue-prod', 'yuyue-match', ''],
  ['develop', {preview:false,matchService:'yuyue-match'}, 'prod-d9g91zv98490ac83f', 'yuyue-dev', 'yuyue-dev', 'development:'],
]) test(`${version} sends login to ${service} and matchmaking to ${wsService}`, async t => {
  const { loadGame } = require('./wechat-test-harness');
  const calls = [];
  let onMessage, inits=0;
  const game = loadGame({
    productionPreview, showAnnouncement: true,
    storage: new Map([[prefix+'yuyue.courtGuide.v3', '{"seen":true,"required":false}']]),
    wxOverrides: {
    ...native(version),
    login({ success }) { success({ code: 'test-code' }); },
    cloud: {
      init() { inits++; },
      async callContainer({ config, header, path }) {
        calls.push([config.env, header['X-WX-SERVICE'], path]);
        if (path === '/api/announcement') return {statusCode:200,data:{ok:true}};
        return { statusCode: 200, data: {
          token: 'test-session', user: { id: 'YYTEST', nickname: '验收账号' },
          revision: 1, save: game.YY.CloudSave.clean(null),
        } };
      },
      async connectContainer({ config, service, path }) {
        calls.push([config.env, service, path]);
        return { socketTask: {
          onOpen(handler) { queueMicrotask(handler); },
          onMessage(handler) { onMessage = handler; },
          onError() {}, onClose() {}, close() {},
          send({ data, success }) {
            const request = JSON.parse(data);
            if (request.t === 'queue_join') {
              assert.equal(request.session, 'test-session');
              queueMicrotask(() => onMessage({ data: JSON.stringify({ t: 'queue', ticket: 'test-ticket' }) }));
            }
            success();
          },
        } };
      },
    },
  } });
  t.after(() => game.app.destroy());
  assert.equal(inits,0);
  await game.app.startMatchmaking();
  assert.equal(inits,1,'HTTP and WebSocket share the CloudBase initialization');
  assert.equal(game.app.net.queueToken, 'test-ticket');
  assert.deepEqual(calls, [
    [env, service, '/api/account/login'],
    [env, wsService, '/ws'],
  ]);
});

test('PostgreSQL is explicit and cannot silently use the MySQL or SQLite configuration', () => {
  assert.throws(() => createStore({ ACCOUNT_DB: 'postgres', ACCOUNT_DB_FILE: ':memory:' }), /PGHOST/);
  const fields = { PGHOST: 'localhost', PGUSER: 'test', PGDATABASE: 'test', PGPASSWORD: 'test' };
  assert.deepEqual(postgresConfig(fields).ssl, { rejectUnauthorized: true });
  assert.equal(postgresConfig({ ...fields, PGSSLMODE: 'disable' }).ssl, false);
  assert.throws(() => postgresConfig({ ...fields, PGSSLMODE: 'require' }), /PGSSLMODE/);
  assert.throws(() => createStore({ ...fields, ACCOUNT_DB: 'postgres', PGACCOUNT_SCHEMA: 'public' }), /PGACCOUNT_SCHEMA/);
});

test('migration rejects bad exports and checks the target before committing account rows', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'yuyue-export-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const csv = path.join(dir, 'mysql.csv');
  const account = { openid: 'test', user: { id: 'YY123' }, revision: 5, history: [] };
  const data = Buffer.from(JSON.stringify(account));
  const digest = createHash('sha256').update(data).digest('hex');
  const header = 'openid_hex,data_hex,data_sha256\n';
  const row = `"${Buffer.from(account.openid).toString('hex')}","${data.toString('hex')}","${digest}"\n`;
  let difference = '0';
  const statements = [];
  const client = {
    async query(sql, params) {
      const statement = sql.trim();
      statements.push(statement);
      if (statement.startsWith('INSERT INTO pg_temp.migration_accounts')) {
        assert.deepEqual(params, [[account.openid], [data.toString()]]);
      }
      if (statement.startsWith('SELECT COUNT')) return { rows: [{ total: difference }] };
      if (statement.startsWith('INSERT INTO "yuyue".yy_accounts')) return { rowCount: 1 };
    },
    release() {},
  };
  const store = { ready: async () => {}, accounts: '"yuyue".yy_accounts', pool: { connect: async () => client } };
  await fs.writeFile(csv, header + row.replace(digest, '0'.repeat(64)));
  await assert.rejects(importAccounts(store, csv, { expectedRows: 1, apply: true }), /校验失败/);
  assert.equal(statements.at(-1), 'ROLLBACK');
  await fs.writeFile(csv, header + row);
  await assert.rejects(importAccounts(store, csv, { expectedRows: 2, apply: true }), /记录数/);
  assert.deepEqual(await importAccounts(store, csv, { expectedRows: 1 }), { count: 1, inserted: 1, committed: false });
  assert.equal(statements.at(-1), 'ROLLBACK');
  difference = '1';
  await assert.rejects(importAccounts(store, csv, { expectedRows: 1, apply: true }), /已有不同/);
  assert.equal(statements.at(-1), 'ROLLBACK');
  difference = '0';
  assert.equal((await importAccounts(store, csv, { expectedRows: 1, apply: true })).committed, true);
  assert.equal(statements.at(-1), 'COMMIT');
});

test('real PostgreSQL preserves revision transactions and migrates account snapshots safely', {
  skip: process.env.YY_TEST_POSTGRES !== '1',
}, async t => {
  const settings = postgresConfig();
  const schema = 'yuyue_test_' + randomBytes(6).toString('hex');
  const store = new PostgreSQLStore(settings, schema);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'yuyue-accounts-test-'));
  t.after(async () => {
    try { await store.pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
    finally { await store.close(); await fs.rm(dir, { recursive: true, force: true }); }
  });
  await store.pool.query(`CREATE SCHEMA "${schema}"`);
  const openid = 'case-Sensitive';
  const account = {
    openid, user: { id: 'YYEXISTING', nickname: '小羽，"原存档"', avatarUrl: 'https://thirdwx.qlogo.cn/mmopen/test/132' },
    revision: 12, save: { v: 1, profile: {
      sel: { char: 'pupil' },
      tournament: { records: { rookie: { played: 9, wins: 9, crowns: { trial: 1 } } }, progress: { best: 9, braveBest: 5 } },
    } }, updatedAt: '2026-12-06T10:00:00.000Z',
    history: [{ revision: 11, save: { v: 1, profile: {} } }],
  };
  const data = Buffer.from(JSON.stringify(account));
  const digest = createHash('sha256').update(data).digest('hex');
  const csv = path.join(dir, 'mysql.csv');
  const csvHeader = '\uFEFF"openid_hex","data_hex","data_sha256"\r\n';
  const row = `"${Buffer.from(openid).toString('hex')}","${data.toString('hex')}","${digest}"\r\n`;
  await fs.writeFile(csv, csvHeader + row.replace(digest, '0'.repeat(64)));
  await assert.rejects(importAccounts(store, csv, { expectedRows: 1, apply: true }), /校验失败/);
  await fs.writeFile(csv, csvHeader + row + row);
  await assert.rejects(importAccounts(store, csv, { expectedRows: 2, apply: true }), { code: '23505' });
  await fs.writeFile(csv, csvHeader + row);
  await assert.rejects(importAccounts(store, csv, { expectedRows: 2, apply: true }), /记录数/);
  assert.deepEqual(await importAccounts(store, csv, { expectedRows: 1 }), { count: 1, inserted: 1, committed: false });
  assert.equal(await store.read(openid), null);
  assert.deepEqual(await importAccounts(store, csv, { expectedRows: 1, apply: true }), { count: 1, inserted: 1, committed: true });
  assert.deepEqual(await store.read(openid), account);
  assert.equal(await store.read(openid.toLowerCase()), null);
  assert.equal((await importAccounts(store, csv, { expectedRows: 1, apply: true })).inserted, 0);

  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-17T10:00:00+08:00')});
  const accounts = new Accounts({ store, exchange: async () => ({ openid, key: 'test-session' }) });
  const login = await accounts.login('test-code');
  assert.equal(login.user.id, account.user.id);
  await store.recordRankedMatch('a'.repeat(32),openid,'opponent');
  await store.recordRankedMatch('a'.repeat(32),openid,'opponent');
  const standings=await accounts.leaderboard('match',login.user.id);
  assert.equal(standings.me.wins,1);assert.equal(standings.me.games,1);
  assert.equal(standings.me.avatarUrl, account.user.avatarUrl);
  assert.equal(standings.me.char, 'pupil');
  assert.equal((await accounts.seasonPage('match',login.user)).me.wins,1);
  const cup = (await accounts.leaderboard('cup', login.user.id)).me;
  assert.deepEqual((await accounts.seasonPage('cup',login.user)).me,cup);
  assert.equal(cup.formatCrowns.trial, 1);
  assert.equal(cup.seriesCrowns.rookie, 1);
  assert.equal(cup.braveBest, 5);
  assert.deepEqual(cup.trialBySeries.rookie, { best: 9, passes: 1, braveBest: 0, bravePasses: 0 });
  assert.deepEqual(cup.trialBySeries.open, { best: 0, passes: 0, braveBest: 0, bravePasses: 0 });
  assert.equal(cup.points, 9 + 9 + 15);
  assert.equal(login.revision, 12);
  assert.equal((await accounts.authenticate(login.token)).openid, openid);
  const results = await Promise.allSettled([1, 2].map(bgm => accounts.write({ openid }, {
    baseRevision: 12, save: { v: 1, profile: {}, settings: { sound: bgm === 1 } },
  })));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.code, 'SAVE_CONFLICT');
  assert.equal((await store.read(openid)).revision, 13);
  await assert.rejects(importAccounts(store, csv, { expectedRows: 1, apply: true }), /已有不同/);
  assert.equal((await store.read(openid)).revision, 13);
});
