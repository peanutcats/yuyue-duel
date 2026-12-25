'use strict';
const { SQLiteStore, PostgreSQLStore } = require('./account-store');
const { createReminder } = require('./booking-reminder');

// An independent table keeps reservations out of saves, rollbacks and rankings.
// Exactly one match server owns scheduling. Compare-and-set also rejects a stale
// responder, e.g. during a rolling restart or after a lost bridge response.
function bookingStore(accounts, reminder = createReminder(accounts), now = Date.now) {
  const store = accounts.store;
  const pg = store instanceof PostgreSQLStore, sqlite = store instanceof SQLiteStore;
  const table = pg ? store.bookings : 'yy_bookings';
  async function query(sql, params = []) {
    if (sqlite) {
      const statement = store.db.prepare(sql);
      if (sql.startsWith('SELECT')) return statement.all(...params);
      return statement.run(...params).changes;
    }
    if (pg) {
      let n = 0;
      const r = await store.pool.query(sql.replace(/\?/g, () => '$' + ++n), params);
      return r.command === 'SELECT' ? r.rows : r.rowCount;
    }
    const [r] = await store.pool.execute(sql, params);
    return r.affectedRows ?? r;
  }
  let ready;
  return async function operate({ op, row, id, seat, code, playerId }) {
    await (ready ||= store.ready().then(async () => {
      await query(`CREATE TABLE IF NOT EXISTS ${table} (
        id VARCHAR(32) PRIMARY KEY, revision INTEGER NOT NULL, expires BIGINT NOT NULL, data TEXT NOT NULL
      )`);
      try {
        await query(sqlite || pg
          ? `CREATE INDEX IF NOT EXISTS yy_bookings_expires ON ${table}(expires)`
          : `CREATE INDEX yy_bookings_expires ON ${table}(expires)`);
      } catch (e) { if (e.code !== 'ER_DUP_KEYNAME') throw e; }
    }).catch(e => { ready = null; throw e; }));
    if (op === 'load') {
      await query(`DELETE FROM ${table} WHERE expires<=?`, [now()]);
      const rows = await query(`SELECT data FROM ${table}`);
      return { rows: rows.map(r => JSON.parse(r.data)), template: reminder?.template || '' };
    }
    // In split mode only the HTTP service mutates or schedules bookings.
    // Reserve pre-migration codes once and validate entry at the time of joining.
    if (op === 'reserved') {
      const rows = await query(`SELECT data FROM ${table} WHERE expires>?`, [now()]);
      return { codes: rows.map(r => JSON.parse(r.data)).filter(b => b.code && !b.cancelled && !b.code.startsWith('B')).map(b => b.code) };
    }
    if (op === 'entry') {
      if (!playerId || !/^[A-Z2-9]{4}$/.test(code) || (id != null && !/^[a-f0-9]{24}$/.test(id))) return { entry: null };
      const t = now();
      const rows = id ? await query(`SELECT data FROM ${table} WHERE id=?`, [id])
        : await query(`SELECT data FROM ${table} WHERE expires>? AND expires<=?`, [t, t + 900000]);
      for (const r of rows) {
        const b = JSON.parse(r.data);
        if (b.code !== code || b.cancelled || b.at > t || b.expires <= t || b.players.length !== 2 ||
            !b.players.some(p => p.id === playerId)) continue;
        const { id, courtMode, skills, target, expires } = b;
        return { entry: { id, code, courtMode, skills, target, expires, players: b.players.map(({id}) => ({id})) } };
      }
      return { entry: null };
    }
    if (op === 'save') {
      const data = JSON.stringify(row);
      const changed = row.revision === 1
        ? await query(`INSERT INTO ${table}(id,revision,expires,data) VALUES (?,?,?,?)`, [row.id,1,row.expires,data])
        : await query(`UPDATE ${table} SET revision=?,expires=?,data=? WHERE id=? AND revision=?`,
          [row.revision,row.expires,data,row.id,row.revision - 1]);
      if (changed !== 1) throw Error('约球已更新');
      return { ok: true };
    }
    // Accept only a persisted, due reminder. No caller-supplied message or recipient.
    if (op === 'remind' && reminder && [0,1].includes(seat)) {
      const [stored] = await query(`SELECT data FROM ${table} WHERE id=?`, [id]);
      const b = stored && JSON.parse(stored.data), p = b?.players[seat];
      if (b && !b.cancelled && b.players.length === 2 && p?.push === 'sending' &&
          p.template === reminder.template && b.at > now() && b.at <= now() + 305000) {
        // The match service already checked the deadline. Allow a few seconds
        // of clock skew across the authenticated account-service bridge.
        const receipt={};
        const sent=await reminder.send(b,p,receipt);
        return {sent,...receipt};
      }
    }
    return { sent: false };
  };
}
module.exports = { bookingStore };
