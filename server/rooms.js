'use strict';
const crypto = require('node:crypto');
const Matchmaking = require('./matchmaking');
const duelAI = require('../minigame/src/ai-2d');
const YY = require('../js/core.js');
YY.platform = { getStorage: () => null, setStorage() {}, createCanvas() { throw Error('no canvas on server'); }, viewport: () => ({ W: 1, H: 1, dpr: 1 }), hidden: () => false };
require('../js/achievements.js'); require('../js/journey.js'); require('../js/tournament.js'); require('../js/roster.js'); require('../js/match.js'); require('../js/ai.js'); require('../js/state.js'); require('../js/emote.js');
const BUTTONS = new Set(['jump', 'clear', 'drop', 'smash', 'skill', 'skill2', 'sketch', 'serve']);
const STROKES = new Set(YY.SERVE_STROKES);
const direction = a => a && Number.isFinite(a.x) && Number.isFinite(a.y) && Math.hypot(a.x, a.y) <= 1.001;
const ROOM_PROTOCOL = 2, FEATURES = ['skills', 'ready-room-v1', 'skill-kit-v2', 'skill-aim-v1', 'market-v1', 'gear-v1', 'emote-v1', 'title-v1', 'match-format-v1'];
const charId = id => typeof id === 'string' && YY.CHARS.some(c => c.id === id) ? id : null;
// 携带的两个主动技能：只接受该角色自己的技能，不合法时用默认组合
const kitOf = (char, kit) => YY.skillSet(char, Array.isArray(kit) ? kit.slice(0, 3) : null).act;
// 器械搭配：只有发来搭配的客户端才计入器械加成（旧客户端保持统一基础能力）
const gearOf = g => g && typeof g === 'object' ? YY.cleanGear(g) : null;
const sameGear = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const VENUES = YY.MATCH_VENUES;
const now = () => performance.now() / 1000;
const token = () => crypto.randomBytes(24).toString('base64url');
const connected = p => !!p.botLevel || p.ws?.readyState === 1;
const unavailable = (p,t,limit) => !p.botLevel && (p.away || !connected(p) || t-p.seen>limit);

class Rooms {
  constructor({ maxRooms = 20, clock = now, ...matchmaking } = {}) {
    this.rooms = new Map(); this.maxRooms = maxRooms; this.now = clock; this.YY = YY;
    this.features = [...FEATURES, 'matchmaking-v1', 'match-bot-v1', 'match-prep-v2', 'random-venue-v1', 'serve-power-v1', 'serve-meter-v1']; this.matchmaking = new Matchmaking(this, matchmaking);
  }
  send(ws, msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }
  error(ws, message) { this.send(ws, { t: 'error', message }); }
  notice(ws, message) { this.send(ws, { t: 'notice', message }); }
  slot(ws, room, i) {
    return { emotes: [], ws, room, i, identity: ws?.identity ? { ...ws.identity } : null, unlockedTitles: ws?.unlockedTitles || null, configRevision:0, char: i ? 'canglan' : 'lingfeng', kit: kitOf(i ? 'canglan' : 'lingfeng'), gear: null, title:null, ready: false, token: token(), seq: 0, ack: 0, action: 0, move: 0, queue: [], seen: this.now(), away: false, disconnected: null, pauseUsed: 0, events: [], lastSent: this.now() };
  }
  verifiedTitle(ws, raw) {
    const id = YY.titleId(raw);
    if (!id) return null;
    if (ws?.unlockedTitles && !ws.unlockedTitles.has(id)) return null;
    return id;
  }
  attach(ws, p) {
    p.ws = ws; ws.slot = p; p.disconnected = null; p.seen = this.now(); p.away = false;
    p.lastSent = this.now(); p.move = 0; p.strafe = 0; p.target = null; p.queue = []; p.events = [];
    if (p.room.match) { p.room.match.inputs[p.i] = YY.blankInput(); p.ack = p.seq; }
    if (p.ticket) { p.ticket.ws = ws; p.ticket.disconnected = null; ws.ticket = p.ticket; }
    this.send(ws, { t: 'welcome', room: p.room.code, kind: p.room.kind || 'friend', player: p.i, token: p.token, matchId: p.room.id, seq: p.seq, action: p.action, features: this.features, roomProtocol: ROOM_PROTOCOL });
  }
  roomCode(booking = false) {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let code;
    // Split services use separate code ranges, still on the native keypad.
    do {
      code = (booking ? 'B' : '') + Array.from({ length: booking ? 3 : 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
    } while ((this.splitMatch && !booking && code.startsWith('B')) || this.rooms.has(code) || this.reservedCodes?.has(code));
    return code;
  }
  makeRoom(d, code = this.roomCode()) {
    const room = { code, id: token(), phase: 'lobby', revision: 1, rules: { courtMode: YY.cleanCourtMode(d.courtMode), skills: d.skills !== false, ...YY.matchFormat(d.target) }, wins: [0, 0], round: 0, players: [], match: null, tick: 0, eventId: 0, created: this.now(), activity: this.now(), venue: VENUES.includes(d.venue) ? d.venue : VENUES[crypto.randomInt(VENUES.length)] };
    // Keep the selected rule separate from the resolved venue sent in a match.
    room.venueChoice = d.venue === 'random' ? 'random' : room.venue;
    this.rooms.set(code, room);
    this.onActivity?.();
    return room;
  }
  openBooking(b, seconds) {
    const existing = this.rooms.get(b.code);
    if (existing) return existing.bookingId === b.id;
    if (this.rooms.size >= this.maxRooms || seconds <= 0) return false;
    const room = this.makeRoom({ ...b, venue: 'random' }, b.code);
    room.kind = 'booking';
    room.bookingId = b.id;
    room.members = b.players.map(p => p.id);
    room.entryUntil = this.now() + seconds;
    return true;
  }
  makePlayer(ws, room, i, d) {
    const p = this.slot(ws, room, i);p.rankAccount=ws?.rankAccount; p.courtVersion = d.courtVersion === 2 ? 2 : 0;
    p.serveMeter = room.kind === 'matchmaking' ? true : d.serveMeter === true;
    p.servePower = room.kind === 'matchmaking' ? false : (!p.serveMeter && d.servePower === true);
    p.char = charId(d.char) || p.char; p.kit = kitOf(p.char, d.kit); p.gear = gearOf(d.gear); p.title = this.verifiedTitle(ws, d.title); return p;
  }
  create(ws, d) {
    if (this.rooms.size >= this.maxRooms) return this.error(ws, '房间已满，请稍后再试');
    if (ws.identity?.id && [...this.rooms.values()].some(r => r.kind !== 'booking' && r.players.some(p => p.identity?.id === ws.identity.id))) {
      return this.error(ws, '你已有进行中的房间，请先退出后再创建');
    }
    if(d.courtMode==='3d')return this.error(ws,'请更新游戏后创建横版房间');
    const room = this.makeRoom({...d, venue: VENUES.includes(d.venue) ? d.venue : 'random'}), p = this.makePlayer(ws, room, 0, d);
    room.players.push(p); this.attach(ws, p); this.broadcastRoom(room);
  }
  join(ws, d) {
    const room = this.rooms.get(String(d.room || '').toUpperCase());
    if (!room) return this.error(ws, '房间不存在或已经结束');
    if (room.kind === 'matchmaking') return this.error(ws, '匹配比赛不支持邀请码加入，请使用在线匹配');
    if (room.kind === 'booking') {
      if (!room.members.includes(ws.identity?.id)) return this.error(ws, '仅限本次约球的双方进入');
      if (this.now() >= room.entryUntil) return this.error(ws, '约球入场时间已过');
      if (d.bookingId && d.bookingId !== room.bookingId) return this.error(ws, '本次约球已结束');
    } else if (d.bookingId) return this.error(ws, '本次约球已结束');
    if (ws.identity && room.players.some(p => p.identity?.id === ws.identity.id)) return this.error(ws, '同一微信账号不能同时加入比赛双方');
    if (room.players.length >= 2 || (!room.players.length && room.kind !== 'booking') || room.phase !== 'lobby') return this.error(ws, '房间已满');
    const p = this.makePlayer(ws, room, room.players.length, d); room.players.push(p); this.attach(ws, p);
    this.invalidate(room); this.broadcastRoom(room);
  }
  resume(ws, d) {
    const room = this.rooms.get(String(d.room || ''));
    const p = room?.players.find(p => !p.botLevel && typeof d.token === 'string' && p.token === d.token);
    if (p?.identity && p.identity.id !== ws.identity?.id) return this.error(ws, '重连账号与房间不一致');
    if (!p || (p.disconnected != null && this.now() - p.disconnected >= 20)) return this.error(ws, '重连凭证已失效，请重新创建房间');
    if (p.ws?.readyState === 1) {
      if (p.identity && p.identity.id === ws.identity?.id) {
        const stale = p.ws; p.ws = null; stale.slot = null;
        try { stale.close(1000, 'replaced'); } catch (_) {}
      } else {
        return this.error(ws, '该玩家已经在线');
      }
    }
    this.attach(ws, p); this.broadcastRoom(room);
    if (room.match) this.send(ws, this.startMessage(room));
    this.broadcast(room);
  }
  invalidate(room) {
    room.revision++; room.countdownAt = null; room.phase = 'lobby'; room.activity = this.now();
    for (const p of room.players) p.ready = false;
  }
  configure(p, d) {
    const room = p.room, matching = room.kind === 'matchmaking';
    const ack=()=>this.send(p.ws,{t:'configure_ack',matchId:room.id,requestId:d.requestId});
    if (matching && (d.matchId !== room.id || this.now() >= room.confirmAt)) { ack();return this.notice(p.ws, '本次准备已结束'); }
    if (!['lobby', 'countdown'].includes(room.phase)) { if(matching)ack();return this.notice(p.ws, '请在赛后返回房间再调整角色和规则'); }
    if (matching ? d.configRevision !== p.configRevision : d.revision !== room.revision) { ack();return this.notice(p.ws, '阵容已变化，请重新确认设置'); }
    let changed = false;
    const id = charId(d.char);
    if (d.char != null && !id) {
      ack();
      return this.notice(p.ws, '当前比赛服务尚未支持该角色，请稍后再试');
    }
    if (id && id !== p.char) { p.char = id; p.kit = kitOf(id, d.kit); changed = true; }
    else if (Array.isArray(d.kit)) { const kit = kitOf(p.char, d.kit); if (kit.join() !== p.kit.join()) { p.kit = kit; changed = true; } }
    if (d.gear && typeof d.gear === 'object') { const g = gearOf(d.gear); if (!sameGear(g, p.gear)) { p.gear = g; changed = true; } }
    if(Object.hasOwn(d,'title')){const id=this.verifiedTitle(p.ws || p,d.title);if(id!==p.title){p.title=id;changed=true;}}
    if (room.kind === 'booking') {
      if (changed) { this.invalidate(room); this.broadcastRoom(room); }
      return;
    }
    if (!matching && p.i === 0 && typeof d.skills === 'boolean' && d.skills !== room.rules.skills) { room.rules.skills = d.skills; changed = true; }
    if (!matching && p.i === 0 && [7,15,21].includes(d.target) && room.rules.target !== d.target) { Object.assign(room.rules, YY.matchFormat(d.target)); changed = true; }
    if (!matching && p.i === 0 && (d.venue === 'random' || VENUES.includes(d.venue)) && (room.venueChoice || room.venue) !== d.venue) {
      room.venueChoice = d.venue;
      if(d.venue !== 'random')room.venue = d.venue;
      changed = true;
    }
    if (changed) {
      if (matching) { p.configRevision++; room.revision++; room.phase = 'lobby'; room.countdownAt = null; room.activity = this.now(); p.ready = false; }
      else this.invalidate(room);
      this.broadcastRoom(room);
    }
    if(matching)ack();
  }
  ready(p, d) {
    const room = p.room;
    if (room.kind === 'matchmaking' && d.matchId !== room.id) return;
    if (!['lobby', 'countdown'].includes(room.phase)) return;
    if (d.revision !== room.revision) return this.notice(p.ws, '角色或规则已变化，请重新确认');
    if (typeof d.ready !== 'boolean' || p.away || p.ws?.readyState !== 1) return;
    if (room.kind === 'matchmaking' && this.now() >= room.confirmAt && room.phase === 'lobby') return;
    p.ready = d.ready; p.seen = this.now(); room.activity = this.now();
    if (!p.ready) { room.phase = 'lobby'; room.countdownAt = null; }
    else if (room.phase === 'lobby' && room.players.length === 2 && room.players.every(q => q.ready && connected(q) && !q.away)) {
      room.phase = 'countdown'; room.countdownAt = this.now() + 3;
    }
    this.broadcastRoom(room);
  }
  matchInfo(room) { return { startedAt:room.startedAt || null, endedAt:room.endedAt || null, seconds:room.startedAt ? Math.max(0,Math.round((room.ended ?? this.now()) - room.started)) : 0, venue:room.venue, kind:room.kind || 'friend' }; }
  startMessage(room) { return { t: 'start', matchId: room.id, info:this.matchInfo(room), venue: room.venue, chars: room.chars, identities: room.players.map(p => p.identity), kits: room.kits, gears: room.gears, titles:room.titles, rules: { ...room.rules }, servePowerFor: room.match.servePowerFor, serveMeterFor: room.match.serveMeterFor, wins: [...room.wins], round: room.round }; }
  start(room) {
    if (room.phase !== 'countdown' || !room.players.every(p => p.ready && connected(p) && !p.away)) return;
    if(room.venueChoice === 'random')room.venue = VENUES[crypto.randomInt(VENUES.length)];
    room.id = token(); room.tick = 0; room.eventId = 0; room.ended = null; room.endedAt = null; room.started = this.now(); room.startedAt = Date.now(); room.endReason = null; room.phase = 'playing'; room.countdownAt = null; room.round++;
    room.chars = room.players.map(p => p.char); room.kits = room.players.map(p => kitOf(p.char, p.kit));
    room.gears = room.players.map(p => p.gear);room.titles=room.players.map(p=>p.title);
    const stats = room.players.map((p,i)=>YY.duelStats(p.char,room.gears[i]));
    const servePowerFor = room.players.filter(p => p.servePower).map(p => p.i);
    const serveMeterFor = room.players.filter(p => p.serveMeter).map(p => p.i);
    room.match = YY.createMatch({ courtMode:room.rules.courtMode, names: ['红方', '蓝方'], titles:room.titles, firstServer: crypto.randomInt(2), servePowerFor, serveMeterFor, stats, gear: room.gears, skills: room.rules.skills ? room.players.map((p, i) => YY.skillSet(p.char, room.kits[i])) : null, target: room.rules.target, cap: room.rules.cap });
    room.match.charIds=room.chars.slice();
    const bot=room.players[1];
    if(bot.botLevel) room.ai=duelAI.configure(YY.createAI(room.match,1,bot.botLevel,bot.char),bot.botLevel);
    this.broadcastRoom(room);
    for (const p of room.players) {
      p.lastSent = p.seen = this.now(); p.move = 0; p.strafe = 0; p.target = null; p.queue = []; p.events = []; p.ack = p.seq; p.pauseUsed = 0;
      this.send(p.ws, this.startMessage(room));
    }
    this.collect(room); this.broadcast(room);
  }
  recordResult(room) {
    if (!room.match || room.match.phase !== 'over' || room.recordedId === room.id) return;
    const winner = room.match.winner;
    if (winner !== 0 && winner !== 1) return;
    room.recordedId = room.id; room.wins[winner]++; room.phase = 'over'; room.ended = this.now(); room.endedAt = Date.now();
    room.lastResult = { score: [...room.match.score], winner, chars: [...room.chars], round: room.round };
    if(room.kind==='matchmaking'&&room.players.every(p=>!p.botLevel&&p.rankAccount))
      this.onRankedResult?.({id:room.id,winner,players:room.players.map(p=>p.rankAccount)});
    this.broadcastRoom(room);
  }
  rematch(room) {
    if (room.kind === 'matchmaking') return;
    this.recordResult(room);
    if (room.phase !== 'over') return;
    room.match = null; room.ended = null;
    for (const p of room.players) { p.move = 0; p.strafe = 0; p.target = null; p.queue = []; p.events = []; }
    this.invalidate(room); this.broadcastRoom(room);
  }
  input(p, d) {
    if (p.room.phase !== 'playing' || d.matchId !== p.room.id) return;
    if (!Number.isSafeInteger(d.seq) || d.seq <= p.seq || d.seq > p.seq + 10000 || !Number.isFinite(d.move) || Math.abs(d.move) > 1 || !Array.isArray(d.presses) || d.presses.length > 8) return;
    if (d.strafe != null && (!Number.isFinite(d.strafe) || Math.abs(d.strafe)>1)) return;
    if (d.target != null) return;
    let last = p.action; const accepted = [];
    for (const a of d.presses) {
      if (!a || !Number.isSafeInteger(a.id) || a.id < 1 || !BUTTONS.has(a.btn)) return;
      if (a.id <= last) continue;
      if (a.id > last + 64) return;
      if (a.btn === 'serve' && (!p.servePower || !YY.SERVE_POWERS.includes(a.power))) return;
      if (a.serveAt != null && (!p.serveMeter || !STROKES.has(a.btn) || !Number.isFinite(a.serveAt) || a.serveAt < 0)) return;
      if (a.aim != null && !(typeof a.aim === 'number' ? Number.isFinite(a.aim) && Math.abs(a.aim) <= 1 : direction(a.aim))) return;
      if (a.strokeAim != null && (p.room.rules.courtMode !== '3d' || !STROKES.has(a.btn) || !direction(a.strokeAim))) return;
      if(a.target != null) return;
      if(a.sketch!=null)return;
      last = a.id;
      if (a.serveAt != null && (!YY.isMeterServer(p.room.match, p.i) || p.room.match.serving)) continue;
      if (!['skill','skill2','sketch'].includes(a.btn) || p.room.rules.skills) accepted.push({
        btn: a.btn, ...(a.btn === 'serve' ? { power: a.power } : {}), ...(a.serveAt != null ? { serveAt: a.serveAt } : {}),
        ...(a.aim == null ? {} : { aim: YY.cleanSkillAim(a.aim) }),
        ...(a.strokeAim ? { strokeAim: YY.cleanSkillAim(a.strokeAim) } : {}), 
      });
    }
    if (p.queue.length + accepted.length > 32) return;
    p.strafe = d.strafe || 0; p.target = null;
    p.seq = d.seq; p.action = last; p.move = d.move; p.seen = this.now(); p.away = false; p.queue.push(...accepted);
  }
  message(ws, d) {
    if (!d || typeof d !== 'object') return;
    const p = ws.slot;
    if (d.t === 'ping') {
      this.matchmaking.ping(ws, d.active);
      if (p && p.ws === ws && p.room.phase !== 'playing') { p.seen = this.now(); if (typeof d.active === 'boolean') p.away = !d.active; }
      return this.send(ws, { t: 'pong', ts: d.ts, nt: this.now() });
    }
    if (!p) {
      if (['create', 'join', 'resume', 'queue_join', 'queue_resume'].includes(d.t) && d.roomProtocol !== ROOM_PROTOCOL) return this.error(ws, '暂时无法连接比赛，请退出小游戏后重新进入');
      if (d.t === 'queue_cancel' || d.t === 'leave') return this.matchmaking.cancel(ws);
      if (ws.ticket) {
        if (d.t === 'away') this.matchmaking.ping(ws, false);
        else if (d.t === 'queue_join') this.matchmaking.status(ws.ticket);
        else this.notice(ws, '请先取消当前匹配');
        return;
      }
      if (d.t === 'queue_join') return this.matchmaking.join(ws, d);
      if (d.t === 'queue_resume') return this.matchmaking.resume(ws, d);
      if (d.t === 'create') this.create(ws, d);
      else if (d.t === 'join') this.join(ws, d);
      else if (d.t === 'resume') this.resume(ws, d);
      return;
    }
    if (p.ws !== ws) return;
    if (d.t === 'in') this.input(p, d);
    else if (d.t === 'configure') this.configure(p, d);
    else if (d.t === 'ready') this.ready(p, d);
    else if (d.t === 'away') {
      p.away = true; p.move = 0; p.strafe = 0; p.target = null; p.queue = [];
      if (['lobby', 'countdown'].includes(p.room.phase)) {
        if (p.room.kind === 'matchmaking') { p.ready = false; p.room.phase = 'lobby'; p.room.countdownAt = null; }
        else this.invalidate(p.room);
        this.broadcastRoom(p.room);
      }
    } else if (d.t === 'leave') this.leave(p);
    else if (d.t === 'queue_cancel' && p.room.kind === 'matchmaking' && ['lobby', 'countdown'].includes(p.room.phase)) { this.leave(p); this.send(ws, { t: 'queue_left' }); }
    else if (d.t === 'rematch') this.rematch(p.room);
    else if (d.t === 'emote') this.emote(p, d);
  }
  /** 互动表情：只转发给对手；校验表情编号并限制频率（与客户端同一规则） */
  emote(p, d) {
    const room = p.room, e = YY.emote(d.e), t = this.now();
    if (!e || room.players.length < 2 || !['playing', 'over'].includes(room.phase)) return;
    if (!YY.emoteAllowed(p.emotes, t)) return;
    p.emotes = p.emotes.filter(x => t - x < YY.EMOTE_LIMIT.window).concat(t);
    const other = room.players[1 - p.i];
    if (other && !(other.ws?.bufferedAmount > 32768)) this.send(other.ws, { t: 'emote', p: p.i, e: e.id });
  }
  disconnected(ws) {
    this.matchmaking.disconnected(ws);
    const p = ws.slot; if (!p || p.ws !== ws) return;
    p.ws = null; p.disconnected = this.now(); p.move = 0; p.strafe = 0; p.target = null; p.queue = [];
    if (['lobby', 'countdown'].includes(p.room.phase)) {
      if (p.room.kind === 'matchmaking') { p.ready = false; p.room.phase = 'lobby'; p.room.countdownAt = null; }
      else this.invalidate(p.room);
    }
    this.broadcastRoom(p.room);
  }
  remaining(p, t = this.now()) { return p.disconnected == null ? null : Math.max(0, Math.ceil(20 - (t - p.disconnected))); }
  waiting(room, t = this.now()) {
    if (room.players.length < 2) return '等待好友加入…';
    const who = room.kind === 'matchmaking' ? '对手' : '好友';
    const gone = room.players.find(p => p.disconnected != null);
    if (gone) {
      if (room.kind === 'matchmaking' && gone.pauseUsed >= 20) return null;
      return `${who}连接中断，等待重连（剩余 ${this.remaining(gone, t)} 秒）`;
    }
    // Ranked matchmaking never freezes physics on client-sent 'away' to prevent pause-stall griefing.
    if (room.kind === 'matchmaking') return null;
    if (room.players.some(p => unavailable(p, t, 1.2) && p.pauseUsed < 60)) return `${who}暂时离开或网络不稳定，比赛已暂停…`;
    return null;
  }
  roomState(room) {
    const t = this.now();
    return { t: 'room', room: room.code, matchId:room.id, kind: room.kind || 'friend', prepareSeconds:room.prepareSeconds || null, confirmRemaining: room.kind === 'matchmaking' && room.phase === 'lobby' ? Math.max(0, Math.ceil(room.confirmAt - t)) : null, endReason: room.endReason || null, venue:room.venue, venueChoice:room.venueChoice || room.venue, phase: room.phase, revision: room.revision, rules: { ...room.rules }, wins: [...room.wins], round: room.round, lastResult: room.lastResult || null, countdown: room.phase === 'countdown' ? Math.max(0, Math.ceil(room.countdownAt - t)) : null,
      players: room.players.map(p => ({ identity: p.identity, configRevision:p.configRevision, char: p.char, kit: p.kit, gear: p.gear, title:p.title, ready: p.ready, connected: connected(p), away: p.away, reconnect: this.remaining(p, t) })) };
  }
  broadcastRoom(room) {
    const state = this.roomState(room); room.lastRoomSent = this.now();
    for (const p of room.players) if (!(p.ws?.bufferedAmount > 32768)) this.send(p.ws, state);
  }
  collect(room) {
    // Gameplay uses id for skills; the wire protocol uses id for deduplication.
    // Preserve the skill separately before assigning the transport sequence.
    const emitted=room.match.events.splice(0);
    if(room.ai) for(const e of emitted) room.ai.observeSkill(e);
    const events = emitted.map(e => ({ ...e, ...(typeof e.id === 'string' ? { skillId: e.id } : {}), id: ++room.eventId }));
    for (const p of room.players) if(!p.botLevel) { p.events.push(...events); if (p.events.length > 256) p.events = p.events.slice(-256); }
  }
  step() {
    const t = this.now();
    if(!this.draining && this.matchmaking.tickets.size)this.matchmaking.step();
    for (const room of this.rooms.values()) {
      if (room.kind === 'matchmaking' && ['lobby', 'countdown'].includes(room.phase) && t >= room.confirmAt && room.phase !== 'countdown') {
        this.matchmaking.abandon(room, null, '对手未及时确认，已保留排队时间继续匹配', true); continue;
      }
      const gone = room.players.find(p => p.disconnected != null && t - p.disconnected >= 20);
      if (room.kind === 'matchmaking' && room.phase === 'playing') {
        const idle = room.players.filter(p => !p.botLevel && t - p.seen >= 20);
        if (idle.length === 2) { this.destroy(room, '双方长时间无响应，比赛已结束'); continue; }
        if (gone) this.forfeit(gone, '一方断线超时');
        else if (idle.length === 1) this.forfeit(idle[0], '一方长时间无响应');
      }
      const expired = room.kind === 'booking' && !room.round
        ? t >= room.entryUntil && (room.players.length < 2 || t - room.activity > 600)
        : !room.match && t - room.activity > 600;
      const endedTTL = room.kind === 'matchmaking' ? 25 : 120;
      if ((gone && room.kind !== 'matchmaking') || expired || t - room.created > 7200 || (room.ended != null && t - room.ended > endedTTL)) {
        this.destroy(room, '房间已结束，请重新创建'); continue;
      }
      if (room.phase === 'countdown') {
        if (room.players.some(p => unavailable(p,t,3))) {
          if (room.kind === 'matchmaking') { room.phase = 'lobby'; room.countdownAt = null; for (const p of room.players) if (unavailable(p,t,3)) p.ready = false; }
          else this.invalidate(room);
          this.broadcastRoom(room);
        }
        else if (t >= room.countdownAt) this.start(room);
      }
      if (!room.match || room.phase !== 'playing') continue;
      const wait = this.waiting(room, t);
      if (wait) {
        for (const p of room.players) {
          if (!p.botLevel && (p.disconnected != null || unavailable(p, t, 1.2))) p.pauseUsed = (p.pauseUsed || 0) + YY.C.DT;
        }
      }
      for (const p of room.players) {
        if (p.botLevel) { if (!wait) room.ai.update(YY.C.DT); continue; }
        room.match.inputs[p.i].move = wait ? 0 : p.move;
        if (!wait) room.match.inputs[p.i].presses.push(...p.queue); else room.match.inputs[p.i].presses.length = 0;
        p.queue = []; if (wait) p.ack = p.seq;
      }
      if (!wait) { room.match.step(YY.C.DT); room.tick++; this.collect(room); for (const p of room.players) if (!room.match.inputs[p.i].presses.length) p.ack = p.seq; }
      this.recordResult(room);
    }
  }
  broadcast(room) {
    const t = this.now();
    if (room.phase !== 'playing' && t - (room.lastRoomSent ?? -1) >= .2) this.broadcastRoom(room);
    if (!room.match) return;
    const state = { ...YY.snapshot(room.match, [], t), matchId: room.id, info:this.matchInfo(room), endReason: room.endReason || null, tick: room.tick, ack: room.players.map(p => p.ack), wait: room.phase === 'over' ? null : this.waiting(room, t), vn: room.venue, ch: room.chars, wins: [...room.wins], round: room.round, reconnect: room.players.map(p => this.remaining(p, t)), stats: room.match.stats, longest: room.match.longest };
    for (const p of room.players) {
      const ws = p.ws; if (ws?.readyState !== 1) continue;
      if (ws.bufferedAmount > 262144 || t - p.lastSent > 5) { ws.close(1013, 'slow connection'); continue; }
      if (ws.bufferedAmount > 32768) continue;
      this.send(ws, { ...YY.matchViewForSeat(state,p.i), ev: p.events }); p.events = []; p.lastSent = t;
    }
  }
  broadcastAll() { for (const r of this.rooms.values()) this.broadcast(r); }
  forfeit(p, reason) {
    const room = p.room;
    if (room.phase !== 'playing') return;
    room.match.phase = 'over'; room.match.winner = 1 - p.i; room.endReason = reason;
    room.match.emit({ type: 'over', winner: room.match.winner }); this.collect(room);
    this.recordResult(room); this.broadcast(room);
  }
  leave(p) {
    const room = p.room, ws = p.ws;
    if (room.kind === 'booking' && room.players.length === 1) {
      room.players.pop(); ws.slot = null; p.ws = null; this.invalidate(room); return;
    }
    if (room.kind !== 'matchmaking') return this.destroy(room, '好友已离开房间');
    if (['lobby', 'countdown'].includes(room.phase)) this.matchmaking.abandon(room, p, '对手已离开，已保留排队时间继续匹配');
    else {
      this.forfeit(p, '一方主动退出');
      if (p.ticket) this.matchmaking.remove(p.ticket);
      if (ws) ws.slot = null; p.ws = null; p.disconnected = this.now();
      if (room.players.every(q => !q.ws)) this.destroy(room, '比赛已结束');
    }
  }
  destroy(room, reason) {
    if (!this.rooms.delete(room.code)) return;
    if (room.kind === 'booking') this.onBookingVacancy?.();
    this.matchmaking.release(room);
    for (const p of room.players) { this.send(p.ws, { t: 'ended', message: reason }); if (p.ws) p.ws.slot = null; p.ws?.close(1000); }
  }
}
module.exports = { Rooms, YY, ROOM_PROTOCOL };
