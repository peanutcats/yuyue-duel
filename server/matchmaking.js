'use strict';
const { randomBytes, randomInt } = require('node:crypto');

// One process owns both the FIFO queues and their rooms. Tickets are secret,
// temporary reconnect credentials; they never appear in another player's state.
class Matchmaking {
  constructor(rooms, { maxQueue = 100, queueTimeout = 180, confirmTimeout = 60 } = {}) {
    this.rooms = rooms; this.tickets = new Map(); this.serial = 0;
    this.maxQueue = maxQueue; this.queueTimeout = queueTimeout; this.confirmTimeout = confirmTimeout;
    this.lastBroadcast = -Infinity;
  }
  waiting() { return [...this.tickets.values()].filter(e => !e.slot); }
  available(e, t = this.rooms.now()) { return e.ws?.readyState === 1 && !e.away && t - e.seen < 5; }
  join(ws, d) {
    const r = this.rooms, YY = r.YY;
    if (ws.ticket) return this.status(ws.ticket);
    if (d.physicsVersion !== YY.PHYSICS_VERSION || d.courtVersion !== 2) return r.error(ws, '暂时无法进入匹配，请退出小游戏后重新进入');
    if (d.courtMode!=='2d' || ![7, 15, 21].includes(d.target) || typeof d.skills !== 'boolean') return r.error(ws, '请选择有效的匹配规则');
    if (this.waiting().length >= this.maxQueue) return r.error(ws, '匹配队列已满，请稍后重试');
    if (ws.identity?.id && [...this.tickets.values()].some(t => t.identity?.id === ws.identity.id)) {
      return r.error(ws, '当前账号已在匹配中，请先退出当前队列');
    }
    const now = r.now(), rules = { courtMode: d.courtMode, skills: d.skills, ...YY.matchFormat(d.target) };
    const e = { token: randomBytes(24).toString('base64url'), order: ++this.serial, joined: now, expires: now + this.queueTimeout, seen: now, ws, away: d.active === false, disconnected: null, identity: ws.identity ? { ...ws.identity } : null, rules,
      fallbackAt: now + randomInt(30, 56),
      key: `${rules.courtMode}:${rules.skills}:${rules.target}`, request: { char: d.char, kit: d.kit, gear: d.gear, title: d.title, servePower: false, serveMeter: true, courtVersion: 2, ...rules } };
    this.tickets.set(e.token, e); ws.ticket = e;
    r.onActivity?.();
    this.status(e); this.pair();
  }
  resume(ws, d) {
    const e = typeof d.ticket === 'string' && this.tickets.get(d.ticket), r = this.rooms;
    if (e?.identity && e.identity.id !== ws.identity?.id) return r.error(ws, '重连账号与匹配不一致');
    if (!e || (e.disconnected != null && r.now() - e.disconnected >= 20)) return r.error(ws, '匹配凭证已失效，请重新匹配');
    // Pairing may have happened just before the welcome frame was lost.
    if (e.slot) return r.resume(ws, { room: e.slot.room.code, token: e.slot.token });
    if (r.now() >= e.expires) { this.remove(e); return r.error(ws, '匹配等待已超时，请重新匹配'); }
    if (e.ws?.readyState === 1) {
      if (e.identity && e.identity.id === ws.identity?.id) {
        const stale = e.ws; e.ws = null; stale.ticket = null;
        try { stale.close(1000, 'replaced'); } catch (_) {}
      } else {
        return r.error(ws, '该匹配已经在线');
      }
    }
    e.ws = ws; e.seen = r.now(); e.disconnected = null; e.away = d.active === false; ws.ticket = e;
    this.status(e); this.pair();
  }
  status(e) {
    if (e.slot) return;
    const t = this.rooms.now(), peers = this.waiting().filter(q => q.key === e.key && this.available(q, t));
    this.rooms.send(e.ws, { t: 'queue', ticket: e.token, rules: e.rules, elapsed: Math.floor(t - e.joined), remaining: Math.max(0, Math.ceil(e.expires - t)),
      waiting: peers.length, paused: !this.available(e, t), capacity: this.rooms.rooms.size >= this.rooms.maxRooms, reason: e.reason || '',
      features: this.rooms.features, roomProtocol: 2 });
  }
  remove(e) {
    this.tickets.delete(e.token);
    if (e.ws?.ticket === e) e.ws.ticket = null;
  }
  cancel(ws) {
    const e = ws.ticket;
    if (e && !e.slot) this.remove(e);
    this.rooms.send(ws, { t: 'queue_left' });
  }
  disconnected(ws) {
    const e = ws.ticket;
    if (!e || e.ws !== ws || e.slot) return;
    e.ws = null; e.disconnected = this.rooms.now();
  }
  ping(ws, active) {
    const e = ws.ticket;
    if (!e || e.slot || e.ws !== ws) return;
    e.seen = this.rooms.now(); if (typeof active === 'boolean') e.away = !active;
  }
  openMatch(first, second) {
    const r=this.rooms, room=r.makeRoom(first.rules);
    room.kind='matchmaking'; room.prepareSeconds=this.confirmTimeout; room.confirmAt=r.now()+this.confirmTimeout;
    for (const entry of second ? [first, second] : [first]) {
      const p=r.makePlayer(entry.ws, room, room.players.length, entry.request);
      p.ticket=entry; entry.slot=p; room.players.push(p);
    }
    if (!second) {
      const Y=r.YY, pool=Y.CHARS.filter(c=>c.id!==room.players[0].char);
      const char=pool[randomInt(pool.length)].id;
      const level=['easy','normal','hard','nightmare'][randomInt(4)];
      const p=r.makePlayer(null, room, 1, {char, kit:Y.rivalKit(char,level), gear:Y.recommendedGear(char), courtVersion:2, serveMeter:true});
      const names=['追风球友','晚场常客','网前小羽','反手挑月','底线来风','晨练搭子','羽林飞鸟','球馆阿禾'];
      p.botLevel=level;
      p.identity={id:'YY'+randomBytes(8).toString('hex').toUpperCase(), nickname:names[randomInt(names.length)], avatarUrl:''};
      p.ready=true;
      room.players.push(p);
    }
    for (const p of room.players) if (p.ws) r.attach(p.ws,p);
    r.broadcastRoom(room);
  }
  pair() {
    const r=this.rooms, now=r.now();
    const waiting=this.waiting().filter(e=>this.available(e,now)&&now<e.expires).sort((a,b)=>a.joined-b.joined||a.order-b.order);
    const pools=new Map();
    for (const e of waiting) {
      if (r.rooms.size>=r.maxRooms) return;
      const pool=pools.get(e.key)||[];
      const index=pool.findIndex(peer=>!peer.identity||peer.identity.id!==e.identity?.id);
      if (index>=0) this.openMatch(pool.splice(index,1)[0], e);
      else { pool.push(e); pools.set(e.key,pool); }
    }
    // Resolve all eligible human pairs first, even on the fallback tick.
    for (const e of waiting) {
      if (r.rooms.size>=r.maxRooms) break;
      if (!e.slot && now >= e.fallbackAt) this.openMatch(e,null);
    }
  }
  // An abandoned ready check never leaves the remaining player in an empty room.
  abandon(room, excluded, reason, onlyReady = false) {
    const r = this.rooms;
    if (!r.rooms.delete(room.code)) return;
    for (const p of room.players) {
      const e = p.ticket, ws = p.ws;
      if (ws?.slot === p) ws.slot = null;
      if (!e) continue;
      e.slot = null;
      if (p !== excluded && (!onlyReady || p.ready) && ws?.readyState === 1 && !p.away && r.now() - p.seen < 5 && r.now() < e.expires) {
        e.ws = ws; e.disconnected = null; e.seen = r.now(); e.away = false; e.reason = reason; ws.ticket = e;
        this.status(e);
      } else {
        this.remove(e);
        if (p !== excluded) { r.send(ws, { t: 'ended', message: '未能及时确认比赛，请重新匹配' }); ws?.close(1000); }
      }
    }
  }
  step() {
    const r = this.rooms, t = r.now();
    for (const e of this.waiting()) {
      if (t >= e.expires || (e.disconnected != null && t - e.disconnected >= 20)) {
        this.remove(e); r.send(e.ws, { t: 'ended', message: '本轮匹配等待已超时，请重新匹配或调整规则' }); e.ws?.close(1000);
      }
    }
    this.pair();
    if (t - this.lastBroadcast >= 1) { this.lastBroadcast = t; for (const e of this.waiting()) this.status(e); }
  }
  release(room) { for (const p of room.players) if (p.ticket) this.remove(p.ticket); }
  stats() { return { queued: this.waiting().length, confirming: [...this.rooms.rooms.values()].filter(r => r.kind === 'matchmaking' && ['lobby', 'countdown'].includes(r.phase)).length }; }
}
module.exports = Matchmaking;
