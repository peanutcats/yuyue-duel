'use strict';
const { randomBytes } = require('node:crypto');
const { readAccountBody } = require('./accounts');
const { bookingStore } = require('./booking-store');
const MIN = 60000, DAY = 1440 * MIN, ENTRY = 15 * MIN, REMINDER = 5 * MIN;
const reject = (message, status = 409) => { throw Object.assign(Error(message), { status, code: 'BOOKING_ERROR' }); };
const member = (b, id) => b.players.find(p => p.id === id);
const byTime = (a,b) => a.at - b.at || a.id.localeCompare(b.id);

class Bookings {
  constructor(accounts, rooms, { now = Date.now, backend, onDemand = false } = {}) {
    this.accounts = accounts;
    this.rooms = rooms;
    this.now = now;
    this.onDemand = onDemand;
    this.store = backend || (accounts.bookingOperation ? data => accounts.bookingOperation(data) : bookingStore(accounts, undefined, now));
    this.rooms.reservedCodes = new Set();
    this.tail = Promise.resolve();
    this.deliveries = new Set();
    this.limits = new Map();
  }
  // All mutations, including reminder claims, share one queue. A database or
  // bridge failure invalidates the cache before the next read or retry.
  run(fn, refresh = true) {
    const task = this.tail.then(async () => {
      if (!this.rows || (refresh && this.now() >= this.reloadAt)) {
        const { rows, template } = await this.store({ op: 'load' });
        this.rows = new Map(rows.map(b => [b.id,b]));
        this.template = template;
        this.rooms.reservedCodes = new Set(rows.filter(b => b.code && !b.cancelled).map(b => b.code));
        this.reloadAt = this.now() + 60 * MIN;
      }
      return fn();
    });
    this.tail = task.then(() => this.schedule(), () => this.schedule());
    return task;
  }
  start() {
    this.running = true;
    this.wake();
  }
  wake() {
    if (!this.running) return;
    this.tick().catch(() => console.warn('[booking] 约球调度等待重试'));
  }
  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
  }
  // A single writer owns the cache. Deadlines wake only for real work.
  // Expired cache data is refreshed on the next request, never by an idle poll.
  schedule() {
    if (!this.running) return;
    clearTimeout(this.timer);
    this.timer = null;
    const now = this.now();
    let at = Infinity;
    if (!this.rows) {
      this.retry = Math.min(60000, (this.retry || 5000) * 2);
      at = now + this.retry;
    } else {
      this.retry = 0;
      for (const b of this.rows.values()) {
        at = Math.min(at, b.expires);
        if (b.cancelled || b.players.length !== 2) continue;
        if (b.at > now) {
          if (!this.onDemand) at = Math.min(at, b.at);
          if (b.players.some(p => p.push === 'pending')) at = Math.min(at, b.at - REMINDER);
        } else if (!this.onDemand && this.rooms.rooms.get(b.code)?.bookingId !== b.id) {
          at = Math.min(at, now + 1000);
        }
      }
    }
    if (Number.isFinite(at)) {
      this.timer = setTimeout(() => this.wake(), Math.max(1, at - now));
      this.timer.unref?.();
    }
  }
  async commit(b) {
    const row = { ...b, revision: (b.revision || 0) + 1 };
    try { await this.store({ op: 'save', row }); }
    catch (e) { this.rows = null; throw e; }
    this.rows.set(row.id, row);
    if (b.cancelled) this.rooms.reservedCodes.delete(b.code);
  }
  checkSlot(id, at) {
    let count = 0;
    for (const b of this.rows.values()) {
      if (b.cancelled || b.expires <= this.now() || !member(b,id)) continue;
      if (Math.abs(b.at - at) < ENTRY) reject('与已有约球冲突，请至少间隔 15 分钟');
      count++;
    }
    if (count >= 5) reject('最多同时保留 5 场约球');
  }
  async change(s, d) {
    const now = this.now(), { id, nickname } = s.user, player = { id, nickname, openid: s.openid };
    if (d.action === 'publish') {
      const { at, courtMode, skills, target } = d;
      if (!Number.isSafeInteger(at) || at % MIN || at < now + 10 * MIN || at > now + 7 * DAY)
        reject('请预约 10 分钟后、7 天内的整分钟时间', 400);
      if (courtMode!=='2d' || typeof skills !== 'boolean' || ![7,15,21].includes(target))
        reject('约球规则无效', 400);
      this.checkSlot(id, at);
      if (this.rows.size >= 1500) reject('当前约球较多，请稍后重试');
      const key = randomBytes(12).toString('hex');
      await this.commit({ id: key, at, courtMode, skills, target, players: [player], expires: at });
      return key;
    }
    const original = this.rows.get(d.id);
    if (!original || original.cancelled || original.at <= now) reject('约球已取消或已到开赛时间');
    const b = structuredClone(original), self = member(b,id);
    if (d.action === 'accept') {
      if (self) reject('你已在这场约球中');
      if (b.players.length !== 1) reject('已有球友应战，请选择另一场');
      this.checkSlot(id, b.at);
      b.players.push(player);
      b.expires = b.at + ENTRY;
      // Reserve the code now so a restart produces the same room. It stays
      // private until the room has actually been created.
      b.code = this.rooms.roomCode(this.onDemand);
      this.rooms.reservedCodes.add(b.code);
    } else if (!self) reject('只有参与者可以操作这场约球', 403);
    else if (d.action === 'cancel') {
      b.cancelled = id;
      b.expires = b.players.length === 2 ? now + DAY : now;
    } else if (d.action === 'subscribe') {
      if (!this.template || d.template !== this.template) reject('微信提醒配置已变化，请刷新后重试');
      if (self.push && self.push!=='failed') return b.id;
      delete self.pushCode;
      self.template = this.template;
      self.push = 'pending';
    } else reject('未知操作', 400);
    await this.commit(b);
    return b.id;
  }
  view(id, mineOnly = false) {
    const now = this.now(), mine = [], open = [];
    for (const b of this.rows.values()) {
      if (b.expires <= now) continue;
      const self = member(b,id), paired = b.players.length === 2;
      if (!self && (mineOnly || paired || b.cancelled)) continue;
      const { at, courtMode, skills, target } = b;
      const item = { id: b.id, at, courtMode:'2d', skills, target, host: b.players[0].nickname };
      if (!self) { open.push(item); continue; }
      if (paired) item.opponent = b.players.find(p => p !== self).nickname;
      item.status = b.cancelled ? 'cancelled' : !paired ? 'open' : at > now ? 'paired' : 'starting';
      if (b.cancelled) item.byMe = b.cancelled === id;
      if (self.push) item.push = self.push;
      if (self.pushCode) item.pushCode = self.pushCode;
      if (item.status === 'starting' && (this.onDemand || this.rooms.rooms.get(b.code)?.bookingId === b.id)) {
        item.status = 'ready';
        item.code = b.code;
      }
      mine.push(item);
    }
    mine.sort((a,b) => Number(a.status === 'cancelled') - Number(b.status === 'cancelled') || byTime(a,b));
    return { now, mine, template: this.template, ...(!mineOnly && { open: open.sort(byTime) }) };
  }
  deliver(b, seat) {
    // Do not hold the mutation queue while waiting for the WeChat API.
    const task = Promise.resolve().then(() => this.store({ op: 'remind', id: b.id, seat }))
      .catch(() => {
        console.warn('[booking] 微信提醒请求失败');
        return { sent: false };
      }).then(({ sent, code }) => this.run(async () => {
        const current = this.rows.get(b.id);
        if (!current || current.cancelled || current.players[seat].push !== 'sending') return;
        const updated = structuredClone(current);
        updated.players[seat].push = sent ? 'sent' : 'failed';
        if(!sent&&Number.isInteger(code))updated.players[seat].pushCode=code;
        await this.commit(updated);
      })).catch(() => console.warn('[booking] 提醒状态未写回')).finally(() => this.deliveries.delete(task));
    this.deliveries.add(task);
  }
  async advance() {
    const now = this.now();
    for (const b of this.rows.values()) {
      if (b.expires <= now) {
        this.rows.delete(b.id);
        if (b.code && !b.cancelled) this.rooms.reservedCodes.delete(b.code);
        continue;
      }
      if (b.cancelled || b.players.length !== 2) continue;
      if (now >= b.at) {
        if (!this.onDemand) this.rooms.openBooking(b, (b.expires - now) / 1000);
      }
      else if (b.at - now <= REMINDER && b.players.some(p => p.push === 'pending')) {
        const updated = structuredClone(b), seats = [];
        updated.players.forEach((p,i) => {
          if (p.push === 'pending') { p.push = 'sending'; seats.push(i); }
        });
        await this.commit(updated);
        for (const i of seats) this.deliver(updated, i);
      }
    }
  }
  tick() {
    if (this.ticking) return this.ticking;
    return this.ticking = this.run(() => this.advance(), false).finally(() => { this.ticking = null; });
  }
  request(s, change, mineOnly) {
    return this.run(async () => {
      const changed = change && await this.change(s, change);
      await this.advance();
      return { ...this.view(s.user.id, mineOnly), changed };
    });
  }
  async handle(req, res, path, clientAddress = req.socket.remoteAddress) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    const send = (status, data) => { res.writeHead(status); res.end(JSON.stringify(data)); };
    try {
      const mineOnly = path.endsWith('/mine');
      if (req.method !== 'GET' && (mineOnly || req.method !== 'POST')) reject('请求方式无效', 405);
      const now = this.now(), ipKey = 'ip:' + (clientAddress || 'unknown');
      if (this.limits.size >= 5000) {
        for (const [id, r] of this.limits) if (r.until <= now) this.limits.delete(id);
        if (this.limits.size >= 5000) this.limits.delete(this.limits.keys().next().value);
      }
      const ipLimit = this.limits.get(ipKey);
      if (!ipLimit || ipLimit.until <= now) this.limits.set(ipKey, { until: now + MIN, calls: 1 });
      else if (++ipLimit.calls > 180) reject('操作太频繁，请稍后重试', 429);
      const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
      const s = await this.accounts.authenticate(token);
      const key = 'u:' + s.user.id;
      if (!s.openid || !s.user.id) reject('请重新登录后再试', 401);
      const limit = this.limits.get(key);
      if (!limit || limit.until <= now) this.limits.set(key, { until: now + MIN, calls: 1 });
      else if (++limit.calls > 60) reject('操作太频繁，请稍后重试', 429);
      const data = req.method === 'POST' ? await readAccountBody(req) : null;
      return send(200, await this.request(s, data, mineOnly));
    } catch (e) {
      if (e.status) return send(e.status, { code: e.code, message: e.message });
      return send(503, { code: 'BOOKING_UNAVAILABLE', message: '约球服务暂不可用，请稍后刷新' });
    }
  }
  async close() {
    this.stop();
    await this.tail;
    await Promise.allSettled([...this.deliveries]);
  }
}
module.exports = { Bookings };
