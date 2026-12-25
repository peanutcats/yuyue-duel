'use strict';
const { randomBytes } = require('node:crypto');
const {projection}=require('./leaderboard');
const fresh = openid => ({ openid, user:{ id:'YY'+randomBytes(8).toString('hex').toUpperCase(), nickname:'', avatarUrl:'' }, revision:0, save:null, updatedAt:null, history:[] });

// SQLite is for a persistent disk or local development.
class SQLiteStore {
  constructor(file) {
    const { DatabaseSync } = require('node:sqlite');
    if (file !== ':memory:') require('node:fs').mkdirSync(require('node:path').dirname(require('node:path').resolve(file)),{recursive:true});
    this.db = new DatabaseSync(file);
    this.db.exec('CREATE TABLE IF NOT EXISTS yy_ranked_matches (game_id TEXT PRIMARY KEY, winner TEXT NOT NULL, loser TEXT NOT NULL)');
    if(!this.db.prepare('PRAGMA table_info(yy_ranked_matches)').all().some(c=>c.name==='season'))
      this.db.exec("ALTER TABLE yy_ranked_matches ADD COLUMN season TEXT NOT NULL DEFAULT ''");
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS yy_accounts (openid TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS yy_sessions (hash TEXT PRIMARY KEY, openid TEXT NOT NULL, expires INTEGER NOT NULL, session_key TEXT NOT NULL); CREATE INDEX IF NOT EXISTS yy_sessions_expiry ON yy_sessions(expires); CREATE INDEX IF NOT EXISTS yy_ranked_season_winner ON yy_ranked_matches(season, winner); CREATE INDEX IF NOT EXISTS yy_ranked_season_loser ON yy_ranked_matches(season, loser); CREATE TABLE IF NOT EXISTS yy_leaderboard_snapshot (name TEXT PRIMARY KEY, data TEXT NOT NULL);');
  }
  async ready() {}
  async rankingRows(){return this.db.prepare(projection('sqlite','yy_accounts','yy_ranked_matches')).all();}
  async recordRankedMatch(id,winner,loser,season=require('./seasons').month()){this.db.prepare('INSERT INTO yy_ranked_matches(game_id,winner,loser,season) VALUES (?,?,?,?) ON CONFLICT(game_id) DO NOTHING').run(id,winner,loser,season);}
  async readLeaderboardSnapshot(name){const r=this.db.prepare('SELECT data FROM yy_leaderboard_snapshot WHERE name=?').get(name);return r?JSON.parse(r.data):null;}
  async writeLeaderboardSnapshot(name,value){this.db.prepare('INSERT INTO yy_leaderboard_snapshot(name,data) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data').run(name,JSON.stringify(value));}
  async read(openid) { const r=this.db.prepare('SELECT data FROM yy_accounts WHERE openid=?').get(openid);return r?JSON.parse(r.data):null; }
  async update(openid, fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const row=this.db.prepare('SELECT data FROM yy_accounts WHERE openid=?').get(openid), a=row?JSON.parse(row.data):fresh(openid), result=fn(a);
      this.db.prepare('INSERT INTO yy_accounts(openid,data) VALUES (?,?) ON CONFLICT(openid) DO UPDATE SET data=excluded.data').run(openid,JSON.stringify(a));
      this.db.exec('COMMIT');return result;
    } catch(e) {this.db.exec('ROLLBACK');throw e;}
  }
  async session(hash, value) {
    if(value){this.db.prepare('DELETE FROM yy_sessions WHERE expires<?').run(Date.now());this.db.prepare('INSERT INTO yy_sessions(hash,openid,expires,session_key) VALUES (?,?,?,?)').run(hash,value.openid,value.expires,value.key);return;}
    const r=this.db.prepare('SELECT openid,expires,session_key AS key FROM yy_sessions WHERE hash=?').get(hash);return r||null;
  }
  async removeSession(hash) {this.db.prepare('DELETE FROM yy_sessions WHERE hash=?').run(hash);}
  async close() {this.db.close();}
}

class MySQLStore {
  constructor(config) {
    this.pool = require('mysql2/promise').createPool({...config,waitForConnections:true,connectionLimit:5,queueLimit:40,connectTimeout:8000,charset:'utf8mb4'});
  }
  ready() {
    return this.init ||= (async()=>{
      await this.pool.query('CREATE TABLE IF NOT EXISTS yy_accounts (openid VARCHAR(128) COLLATE utf8mb4_bin PRIMARY KEY, data LONGTEXT NOT NULL) ENGINE=InnoDB');
      await this.pool.query('CREATE TABLE IF NOT EXISTS yy_ranked_matches (game_id CHAR(32) COLLATE utf8mb4_bin PRIMARY KEY,winner VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,loser VARCHAR(128) COLLATE utf8mb4_bin NOT NULL) ENGINE=InnoDB');
      const [fields]=await this.pool.query("SHOW COLUMNS FROM yy_ranked_matches LIKE 'season'");
      if(!fields.length)try{await this.pool.query("ALTER TABLE yy_ranked_matches ADD COLUMN season CHAR(7) NOT NULL DEFAULT ''");}
      catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e;}
      await this.pool.query('CREATE TABLE IF NOT EXISTS yy_sessions (hash CHAR(64) COLLATE utf8mb4_bin PRIMARY KEY, openid VARCHAR(128) COLLATE utf8mb4_bin NOT NULL, expires BIGINT NOT NULL, session_key VARCHAR(128) NOT NULL, INDEX(expires)) ENGINE=InnoDB');
      await this.pool.query('CREATE TABLE IF NOT EXISTS yy_leaderboard_snapshot (name VARCHAR(32) COLLATE utf8mb4_bin PRIMARY KEY, data LONGTEXT NOT NULL) ENGINE=InnoDB');
      for (const ddl of [
        'CREATE INDEX yy_ranked_season_winner ON yy_ranked_matches(season, winner)',
        'CREATE INDEX yy_ranked_season_loser ON yy_ranked_matches(season, loser)',
      ]) { try { await this.pool.query(ddl); } catch (e) { if (e.code !== 'ER_DUP_KEYNAME') throw e; } }
    })().catch(e=>{this.init=null;throw e;});
  }
  async read(openid) {await this.ready();const [r]=await this.pool.execute('SELECT data FROM yy_accounts WHERE openid=?',[openid]);return r[0]?JSON.parse(r[0].data):null;}
  async rankingRows(){await this.ready();const [rows]=await this.pool.query(projection('mysql','yy_accounts','yy_ranked_matches'));return rows;}
  async recordRankedMatch(id,winner,loser,season=require('./seasons').month()){await this.ready();await this.pool.execute('INSERT INTO yy_ranked_matches(game_id,winner,loser,season) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE game_id=yy_ranked_matches.game_id',[id,winner,loser,season]);}
  async readLeaderboardSnapshot(name){await this.ready();const [r]=await this.pool.execute('SELECT data FROM yy_leaderboard_snapshot WHERE name=?',[name]);return r[0]?JSON.parse(r[0].data):null;}
  async writeLeaderboardSnapshot(name,value){await this.ready();await this.pool.execute('INSERT INTO yy_leaderboard_snapshot(name,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)',[name,JSON.stringify(value)]);}
  async update(openid,fn) {
    await this.ready();const c=await this.pool.getConnection();
    try {
      await c.beginTransaction();await c.execute('INSERT IGNORE INTO yy_accounts(openid,data) VALUES (?,?)',[openid,JSON.stringify(fresh(openid))]);
      const [r]=await c.execute('SELECT data FROM yy_accounts WHERE openid=? FOR UPDATE',[openid]);const a=JSON.parse(r[0].data),result=fn(a);
      await c.execute('UPDATE yy_accounts SET data=? WHERE openid=?',[JSON.stringify(a),openid]);await c.commit();return result;
    } catch(e){await c.rollback();throw e;}finally{c.release();}
  }
  async session(hash,value) {
    await this.ready();
    if(value){await this.pool.execute('DELETE FROM yy_sessions WHERE expires<?',[Date.now()]);await this.pool.execute('INSERT INTO yy_sessions(hash,openid,expires,session_key) VALUES (?,?,?,?)',[hash,value.openid,value.expires,value.key]);return;}
    const [r]=await this.pool.execute('SELECT openid,expires,session_key AS `key` FROM yy_sessions WHERE hash=?',[hash]);return r[0]||null;
  }
  async removeSession(hash){await this.ready();await this.pool.execute('DELETE FROM yy_sessions WHERE hash=?',[hash]);}
  async close(){await this.pool.end();}
}

function postgresConfig(env = process.env) {
  for (const name of ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']) {
    if (!env[name]) throw new Error(`PostgreSQL 缺少环境变量 ${name}`);
  }
  const port = Number(env.PGPORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PGPORT 无效');
  const sslMode = env.PGSSLMODE || 'verify-full';
  if (!['disable', 'verify-full'].includes(sslMode)) throw new Error('PGSSLMODE 须为 disable 或 verify-full');
  const ssl = sslMode === 'disable' ? false : { rejectUnauthorized: true };
  if (ssl && env.PGSSLROOTCERT) ssl.ca = require('node:fs').readFileSync(env.PGSSLROOTCERT, 'utf8');
  return { host: env.PGHOST, port, database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD, ssl };
}

class PostgreSQLStore {
  constructor(config, schema = 'yuyue') {
    if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema) || schema.startsWith('pg_') || schema === 'public' || schema === 'information_schema') {
      throw new Error('PGACCOUNT_SCHEMA 须指定专用业务 schema，例如 yuyue');
    }
    this.accounts = `"${schema}".yy_accounts`;
    this.sessions = `"${schema}".yy_sessions`;
    this.bookings = `"${schema}".yy_bookings`;
    this.matches = `"${schema}".yy_ranked_matches`;
    this.snapshots = `"${schema}".yy_leaderboard_snapshot`;
    const { Pool } = require('pg');
    this.pool = new Pool({ application_name: 'yuyue-game', ...config, min: 0, max: 5,
      idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000, statement_timeout: 10000 });
    this.pool.on('error', error => console.error('[account-postgres] idle connection error', error.code || error.name));
  }
  ready() {
    return this.init ||= (async () => {
      // TEXT preserves the JSON used for save equality and revision checks.
      await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.accounts} (openid VARCHAR(128) COLLATE "C" PRIMARY KEY, data TEXT NOT NULL)`);
      await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.matches} (game_id VARCHAR(32) PRIMARY KEY,winner VARCHAR(128) COLLATE "C" NOT NULL,loser VARCHAR(128) COLLATE "C" NOT NULL)`);
      await this.pool.query(`ALTER TABLE ${this.matches} ADD COLUMN IF NOT EXISTS season VARCHAR(7) NOT NULL DEFAULT ''`);
      await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.sessions} (hash VARCHAR(64) COLLATE "C" PRIMARY KEY, openid VARCHAR(128) COLLATE "C" NOT NULL, expires BIGINT NOT NULL, session_key VARCHAR(128) NOT NULL)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS yy_sessions_expiry ON ${this.sessions}(expires)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS yy_ranked_season_winner ON ${this.matches}(season, winner)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS yy_ranked_season_loser ON ${this.matches}(season, loser)`);
      await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.snapshots} (name VARCHAR(32) COLLATE "C" PRIMARY KEY, data TEXT NOT NULL)`);
    })().catch(error => { this.init = null; throw error; });
  }
  async read(openid) {
    await this.ready();
    const { rows } = await this.pool.query(`SELECT data FROM ${this.accounts} WHERE openid=$1`, [openid]);
    return rows.length ? JSON.parse(rows[0].data) : null;
  }
  async rankingRows(){await this.ready();return (await this.pool.query(projection('pg',this.accounts,this.matches))).rows;}
  async recordRankedMatch(id,winner,loser,season=require('./seasons').month()){await this.ready();await this.pool.query(`INSERT INTO ${this.matches}(game_id,winner,loser,season) VALUES ($1,$2,$3,$4) ON CONFLICT(game_id) DO NOTHING`,[id,winner,loser,season]);}
  async readLeaderboardSnapshot(name){await this.ready();const {rows}=await this.pool.query(`SELECT data FROM ${this.snapshots} WHERE name=$1`,[name]);return rows.length?JSON.parse(rows[0].data):null;}
  async writeLeaderboardSnapshot(name,value){await this.ready();await this.pool.query(`INSERT INTO ${this.snapshots}(name,data) VALUES ($1,$2) ON CONFLICT(name) DO UPDATE SET data=EXCLUDED.data`,[name,JSON.stringify(value)]);}
  async update(openid, fn) {
    await this.ready();
    const client = await this.pool.connect();
    let releaseError;
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO ${this.accounts}(openid,data) VALUES ($1,$2) ON CONFLICT (openid) DO NOTHING`, [openid, JSON.stringify(fresh(openid))]);
      const { rows } = await client.query(`SELECT data FROM ${this.accounts} WHERE openid=$1 FOR UPDATE`, [openid]);
      const account = JSON.parse(rows[0].data);
      const result = fn(account);
      await client.query(`UPDATE ${this.accounts} SET data=$1 WHERE openid=$2`, [JSON.stringify(account), openid]);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
      throw error;
    } finally {
      client.release(releaseError);
    }
  }
  async session(hash, value) {
    await this.ready();
    if (value) {
      await this.pool.query(`DELETE FROM ${this.sessions} WHERE expires<$1`, [Date.now()]);
      await this.pool.query(`INSERT INTO ${this.sessions}(hash,openid,expires,session_key) VALUES ($1,$2,$3,$4)`, [hash, value.openid, value.expires, value.key]);
      return;
    }
    const { rows: [row] } = await this.pool.query(`SELECT openid, expires, session_key AS key FROM ${this.sessions} WHERE hash=$1`, [hash]);
    return row ? { ...row, expires: Number(row.expires) } : null;
  }
  async removeSession(hash) {
    await this.ready();
    await this.pool.query(`DELETE FROM ${this.sessions} WHERE hash=$1`, [hash]);
  }
  async close() { await this.pool.end(); }
}

function createStore(env=process.env) {
  if (env.ACCOUNT_DB === 'postgres') return new PostgreSQLStore(postgresConfig(env), env.PGACCOUNT_SCHEMA || 'yuyue');
  if(env.ACCOUNT_DB_FILE) return new SQLiteStore(env.ACCOUNT_DB_FILE);
  if(env.DB_HOST&&env.DB_USER&&env.DB_NAME) return new MySQLStore({host:env.DB_HOST,port:Number(env.DB_PORT)||3306,user:env.DB_USER,password:env.DB_PASSWORD||'',database:env.DB_NAME,...(env.DB_SSL==='1'?{ssl:{rejectUnauthorized:true}}:{})});
  return null;
}
module.exports={SQLiteStore,MySQLStore,PostgreSQLStore,postgresConfig,createStore};
