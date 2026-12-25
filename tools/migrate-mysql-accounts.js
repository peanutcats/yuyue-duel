'use strict';

const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { createInterface } = require('node:readline');
const { parseArgs } = require('node:util');
const { PostgreSQLStore, postgresConfig } = require('../server/account-store');

const header = ['openid_hex', 'data_hex', 'data_sha256'];
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function columns(line) {
  return line.split(',').map(field => field.trim().replace(/^"([^"]*)"$/, '$1'));
}

function decodeRow(fields, lineNumber) {
  const [idHex, dataHex, checksum] = fields;
  const validHex = text => /^(?:[\da-f]{2})+$/i.test(text);
  if (fields.length !== 3 || !validHex(idHex) || !validHex(dataHex) || !/^[\da-f]{64}$/i.test(checksum)) {
    throw new Error(`CSV 第 ${lineNumber} 行字段格式错误或导出内容不完整`);
  }
  try {
    const bytes = Buffer.from(dataHex, 'hex');
    if (createHash('sha256').update(bytes).digest('hex') !== checksum.toLowerCase()) throw new Error();
    const openid = utf8.decode(Buffer.from(idHex, 'hex'));
    const data = utf8.decode(bytes);
    const account = JSON.parse(data);
    if (!openid || openid.includes('\0') || [...openid].length > 128 ||
        account?.openid !== openid || typeof account.user?.id !== 'string' || !account.user.id ||
        !Number.isSafeInteger(account.revision) || account.revision < 0 || !Array.isArray(account.history)) throw new Error();
    return { openid, data };
  } catch (_) {
    throw new Error(`CSV 第 ${lineNumber} 行校验失败，检查 MySQL 导出的 JSON、OpenID 和 SHA-256`);
  }
}

async function importAccounts(store, path, { expectedRows, apply = false }) {
  if (!Number.isSafeInteger(expectedRows) || expectedRows < 0) throw new Error('须提供源库 COUNT(*) 的非负整数行数');
  await store.ready();
  const client = await store.pool.connect();
  let releaseError, source, lines;
  try {
    await client.query('BEGIN');
    await client.query('CREATE TEMP TABLE migration_accounts (openid VARCHAR(128) COLLATE "C" PRIMARY KEY, data TEXT NOT NULL) ON COMMIT DROP');
    source = createReadStream(path, { encoding: 'utf8' });
    lines = createInterface({ input: source, crlfDelay: Infinity });
    let lineNumber = 0, count = 0;
    const openids = [], data = [];
    async function stageBatch() {
      await client.query('INSERT INTO pg_temp.migration_accounts(openid,data) SELECT * FROM unnest($1::text[], $2::text[])', [openids, data]);
      openids.length = data.length = 0;
    }
    for await (const line of lines) {
      lineNumber++;
      if (lineNumber === 1) {
        if (columns(line).join(',') !== header.join(',')) throw new Error('CSV 首行须为 openid_hex,data_hex,data_sha256');
        continue;
      }
      if (!line.trim()) continue;
      const row = decodeRow(columns(line), lineNumber);
      openids.push(row.openid);
      data.push(row.data);
      count++;
      if (openids.length >= 50) await stageBatch();
    }
    if (!lineNumber) throw new Error('CSV 是空文件');
    if (count !== expectedRows) throw new Error(`导出行数 ${count} 与源库记录数 ${expectedRows} 不符`);
    if (openids.length) await stageBatch();

    // Reject a target that already has any divergent progress or extra accounts.
    await client.query(`LOCK TABLE ${store.accounts} IN SHARE ROW EXCLUSIVE MODE`);
    const { rows: [difference] } = await client.query(`
      SELECT COUNT(*)::text AS total FROM ${store.accounts} target
      LEFT JOIN pg_temp.migration_accounts source USING (openid)
      WHERE target.data IS DISTINCT FROM source.data`);
    if (difference.total !== '0') throw new Error('目标库已有不同的账号数据，本次迁移已停止');
    const result = await client.query(`
      INSERT INTO ${store.accounts}(openid,data)
      SELECT openid,data FROM pg_temp.migration_accounts
      ON CONFLICT (openid) DO NOTHING`);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return { count, inserted: result.rowCount, committed: apply };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
    throw error;
  } finally {
    lines?.close();
    source?.destroy();
    client.release(releaseError);
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    csv: { type: 'string' }, 'expect-rows': { type: 'string' }, apply: { type: 'boolean' },
  } });
  if (!values.csv || !/^\d+$/.test(values['expect-rows'] || '')) {
    throw new Error('用法：node tools/migrate-mysql-accounts.js --csv 路径 --expect-rows 数量 [--apply]');
  }
  const store = new PostgreSQLStore({ ...postgresConfig(), application_name:'yuyue-migration' }, process.env.PGACCOUNT_SCHEMA || 'yuyue');
  try {
    const result = await importAccounts(store, values.csv, { expectedRows: Number(values['expect-rows']), apply: values.apply });
    console.log(`${result.committed ? '导入成功' : '预演通过（账号写入已回滚）'}。已核对 ${result.count} 个账号，${result.committed ? '新增' : '可新增'} ${result.inserted} 个。`);
  } finally {
    await store.close();
  }
}

if (require.main === module) main().catch(error => {
  // A database error can include the rejected row, which contains player data.
  console.error(`迁移失败：${error.code || error.message}`);
  process.exitCode = 1;
});
module.exports = { importAccounts };
