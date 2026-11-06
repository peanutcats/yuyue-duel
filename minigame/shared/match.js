/* 羽跃对决 · 比赛逻辑：选手、挥拍判定、球路、体力、计分 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, gauss } = YY;

  // 选手属性倍率（1 = 标准）。stamCost / handling / land / lunge 越小越好。
  const BASE_STATS = {
    move: 1, accel: 1, jump: 1, power: 1, control: 1, touch: 1, reach: 1, defense: 1,
    stamCost: 1, regen: 1, handling: 1, land: 1, lunge: 1,
  };
  YY.BASE_STATS = BASE_STATS;
  const SLOW_SCALE = 0.45; // 缓时技能下来球的速度倍率
  const BUN_SCALE = 0.6; // 超大肉包球：包着的球飞得慢
  const RUSH_SCALE = 1.3; // 刚拆包的一小段：比平常还快
  const TOUCHY = { net: 1, drop: 1, slice: 1, block: 1, sserve: 1, tumble: 1 }; // 受“网前手感”影响的球路

  // 技能修正的默认值：倍率类为 1，加成类为 0，开关类为 0
  const BASE_MOD = { move: 1, accel: 1, reach: 1, reachFast: 1, netReach: 1, jump: 1, smash: 1, kill: 1, shot: 1, qAdd: 0, qMin: 0,
    free: 0, jumpFree: 0, regen: 1, noSmashSlow: 0, timing: 1, hide: 0, saveFree: 0, swing: 1, drain: 0, smashCost: 1, oppQSmash: 1,
    noSwing: 0, noJump: 0, fix: 0 };
  const MOD_ADD = { qAdd: 1, drain: 1 }, MOD_MAX = { qMin: 1, free: 1, jumpFree: 1, noSmashSlow: 1, hide: 1, saveFree: 1, noSwing: 1, noJump: 1, fix: 1 };
  // 对手施加的负面状态与被动产生的短暂状态（不是技能本身，不显示光环）
  // 技能状态（buff 计时器）：move/jump 倍率；noSwing 不能挥拍；noJump 不能起跳；fix 站位固定
  const STATUS = {
    dive: { noSwing: 1, noJump: 1 }, prone: { move: 0, noSwing: 1, noJump: 1 },
    shensuo: { move: 0.7, noSwing: 1, noJump: 1 }, xuanpai: { move: 0.5, noSwing: 1 }, shoushi: { move: 0.55, noSwing: 1 }, youyou: { noSwing: 1 },
    vine: { noJump: 1 }, margin: { move: 0.3, noSwing: 1, noJump: 1 }, lag: { move: 0.6 },
    yati: { move: 1.6, accel: 2.2 },
    hold: { noSwing: 1 }, tripped: {},
    // v4：击退、湿身、震麻、滑倒、卡顿、持球、驾云
    knock: { noJump: 1 }, soaked: { move: 0.72, accel: 0.7 }, stun: { move: 0, noJump: 1 }, slip: { noSwing: 1, noJump: 1 },
    bugged: { move: 0.6, accel: 0.7, swing: 1.3 }, cradle: { move: 0.7, noJump: 1 }, taolao: { move: 0.5, noJump: 1, swing: 1.3 },
  };
  // 场内持续性技能：回合结束不消失，倒计时只在回合进行中走（装置种类 / 状态计时）
  const PERSIST = { board: 1, wind: 1, moon: 1, mini: 1, peel: 1, partner: 1, cone: 1, appoint: 1, gale: 1, bug: 1 };
  const PERSIST_BUFF = { tangqiu: 1, jiewang: 1, xingmen: 1, clip: 1, jiezou: 1 };
  YY.SKILL_PERSIST = PERSIST;
  YY.SKILL_STATUS = STATUS;
  const NET_ZONE = { net: 1, tumble: 1, drop: 1, block: 1, slice: 1 };
  const FAST_IN = { smash: 1, halfsmash: 1, kill: 1, drive: 1 };
  /** 技能组：字符串 = 单个主动（旧接口），数组 = 主动列表，对象 = { passive, act } */
  function normKit(k) {
    if (!k) return null;
    if (typeof k === 'string') return { passive: null, act: [k] };
    if (Array.isArray(k)) return { passive: null, act: k.filter(Boolean).slice(0, 2) };
    return { passive: k.passive || null, act: (k.act || []).filter(Boolean).slice(0, 2) };
  }
  YY.normKit = normKit;

  function makePlayer(idx, side, st, skill) {
    const kit = normKit(skill);
    return {
      idx, side, dir: -side,
      x: side * 3, y: 0, vx: 0, vy: 0, onGround: true,
      stamina: C.STAM_MAX, stamDelay: 0, peakV: 0, runSgn: 0, spent: 0,
      swing: null, cooldown: 0, slow: 0, land: 0,
      bufferedShot: null, bufferT: 0, jumpBuffer: 0,
      motion: { speed: 0, accel: 0, air: 0, land: 0, split: 0 },
      runPhase: 0, lastShot: null, flash: 0,
      st: Object.assign({}, BASE_STATS, st || {}),
      kit, skill: kit && kit.act[0] || null, passive: kit && kit.passive || null,
      energy: 0, buff: {}, cnt: {}, stack: 0, skillCd: 0,
      hist: [], still: 0, push: 0, drive: null,
    };
  }
  function newStats() {
    return { hits: 0, perfect: 0, smash: 0, smashWin: 0, winners: 0, errors: 0, saves: 0 };
  }
  YY.blankInput = () => ({ move: 0, presses: [] });

  // 三角波 0→1→0
  const tri = (u) => 1 - Math.abs((u % 2) - 1);

  class Match {
    constructor(opt) {
      this.opt = Object.assign({ target: 7, cap: 11, names: ['你', '对手'], firstServer: 0 }, opt || {});
      const o = this.opt;
      this.players = [0, 1].map((i) => makePlayer(i, i ? 1 : -1, o.stats && o.stats[i], o.skills && o.skills[i]));
      this.skillsOn = this.players.some((p) => p.kit && (p.kit.act.length || p.kit.passive));
      this.env = o.env || null;
      this.slowT = 0; this.slowFor = -1;
      this.looks = o.looks || null;
      this.inputs = [YY.blankInput(), YY.blankInput()];
      this.score = [0, 0];
      this.server = this.opt.firstServer;
      this.events = [];
      this.time = 0;
      this.hitstop = 0;
      this.hitCount = 0;
      this.stats = [newStats(), newStats()];
      this.history = [[], []];
      this.rally = 0;
      this.longest = 0;
      this.winner = -1;
      this.pred = null;
      this.landMark = null;
      this.shuttle = { x: 0, y: 1, vx: 0, vy: 0, live: false, held: true, netHit: false, crossedNet: false, lastHitter: -1, shot: null, speed: 0 };
      this.practice = !!this.opt.practice;
      this.ents = []; this.eid = 0; // 场上的技能装置、标记、假球（真实计分的羽毛球始终只有 this.shuttle 一只）
      this.sk = { half: [C.HALF, C.HALF], netUp: 0, shift: 0, option: null, potato: null, beat: null, used: [{}, {}], seen: [{}, {}] };
      this.resetPoint(true);
    }

    get names() { return this.opt.names; }

    emit(e) { this.events.push(e); }

    serveMeter() { return tri(this.serveT * 1.15); }

    resetPoint(first) {
      this.phase = 'serve';
      for (const p of this.players) { p.fooled = false; p.replan = false; }
      this.serveT = 0;
      this.serving = null;
      this.rally = 0;
      this.pred = null;
      for (const p of this.players) {
        const isSrv = p.idx === this.server;
        p.x = p.side * (isSrv ? 2.3 : 2.8);
        p.y = 0; p.vx = 0; p.vy = 0; p.onGround = true;
        p.swing = null; p.cooldown = 0; p.slow = 0; p.land = 0;
        p.bufferedShot = null; p.bufferT = 0; p.jumpBuffer = 0;
        p.motion = { speed: 0, accel: 0, air: 0, land: 0, split: 0 };
        // 体力不再每分回满：一分结束只喘口气，长回合的消耗会带到下一分
        p.stamina = first || this.practice ? C.STAM_MAX : Math.min(C.STAM_MAX, p.stamina + C.STAM_POINT * p.st.regen);
        p.stamDelay = 0; p.stack = 0; p.peakV = 0; p.runSgn = 0;
        p.hist.length = 0; p.still = 0; p.push = 0; p.drive = null;
      }
      const s = this.shuttle;
      s.live = false; s.held = true; s.netHit = false; s.crossedNet = false; s.lastHitter = -1; s.shot = null;
      s.vx = 0; s.vy = 0; s.speed = 0; s.fire = false; s.feint = 0; s.meteor = false;
      s.crawl = false; s.hide = false; s.veil = 0; s.wobble = false; s.oppQ = 1;
      s.ctl = null; s.selfToss = -1; s.ver = (s.ver || 0) + 1; s.path = [];
      this.slowT = 0;
      if (this.skReset) this.skReset(!!first);
      this.placeHeld();
      this.emit({ type: 'serveReady', server: this.server, first: !!first });
    }

    placeHeld() {
      const p = this.players[this.server];
      this.shuttle.x = p.x + p.dir * 0.38;
      this.shuttle.y = 0.95;
    }

    step(dt) {
      if (this.hitstop > 0) { this.hitstop -= dt; return; }
      this.time += dt;
      const s = this.shuttle;
      if (this.slowT > 0) this.slowT -= dt;
      if (s.feint > 0) s.feint -= dt;
      if (s.veil > 0) { s.veil -= dt; if (this.pred) this.pred.hidden = this.hintHidden(); }

      if (this.phase === 'serve') {
        this.serveT += dt;
        if (!this.serving && this.serveT > C.SERVE_AUTO && !this.practice) {
          this.startServe(this.players[this.server], 'clear', 0.45);
        }
      }

      const previous = s.live ? { x: s.x, y: s.y, vx: s.vx, vy: s.vy, netHit: s.netHit,
        players: this.players.map(p => ({ x: p.x, y: p.y })) } : null;
      for (const p of this.players) this.updatePlayer(p, dt);

      if (this.phase === 'serve') {
        if (this.serving) {
          this.serving.t += dt;
          if (this.serving.t >= 0.1) this.launchServe();
          else this.placeHeld();
        } else this.placeHeld();
      } else if (s.live && s.ctl) {
        this.skControl(dt); // 挂网、绕月、牵引、哨停、倒流：球由技能控制，暂停物理
        if (this.phase === 'rally' && s.ctl && s.ctl.k === 'tether') for (const p of this.players) if (this.checkContact(p, dt, null)) break;
      } else if (s.live) {
        const scale = this.shuttleScale(), r = YY.stepShuttle(s, dt * scale, this.physEnv());
        s.speed = Math.hypot(s.vx, s.vy);
        const netNow = !previous?.netHit && s.netHit;
        if (netNow && this.skNet(previous)) { /* 蝴蝶结、借网、挂网：撞网的球被技能接管 */ }
        else if (netNow) this.emit({ type: 'net', x: s.x, y: s.y });
        const dev = this.skShuttle(previous, r);
        let hit = false;
        if (!dev && this.phase === 'rally' && !s.netHit) for (const p of this.players) {
          if (this.checkContact(p, dt, previous, s.stepTime / scale)) { hit = true; break; }
        }
        if (r === 'floor' && !hit && !dev && s.live) this.onLand(s.x);
      }
      this.skStep(dt);

      if (this.phase === 'point') {
        this.pointTimer -= dt;
        if (this.pointTimer <= 0) {
          if (this.winner >= 0) { this.phase = 'over'; this.emit({ type: 'over', winner: this.winner }); }
          else if (this.practice) this.phase = 'idle';
          else this.resetPoint(false);
        }
      }
    }

    /** 当前的物理环境：场馆风 / 空气，加上技能（防火墙抬高网、重力换班） */
    physEnv() {
      const base = this.env, sk = this.sk, s = this.shuttle;
      const zl = this.players.find(p => p.buff.zhongli > 0 && p.side * s.x > 0);
      const gale = this.ents.length ? this.ents.find(e => e.k === 'gale') : null; // 鱼跃挂起的风
      if (!(sk.netUp > 0) && !zl && !gale) return base;
      const e = Object.assign({}, base || {});
      if (sk.netUp > 0) e.netH = C.NET_H + 0.9;
      if (zl) e.g = -0.35;
      if (gale) e.wind = (e.wind || 0) + gale.w;
      return e;
    }
    /** 选手 i 所在半场的长度（坐标平移、短场练习会改变） */
    halfOf(i) { return this.sk.half[i]; }

    updatePlayer(p, dt) {
      const oldV = p.vx, wasGround = p.onGround;
      p.jumpBuffer = Math.max(0, (p.jumpBuffer || 0) - dt);
      if (this.phase !== 'rally' && this.phase !== 'idle') p.jumpBuffer = 0;
      p.bufferT = Math.max(0, (p.bufferT || 0) - dt);
      if (!p.bufferT || this.phase !== 'rally') p.bufferedShot = null;
      const inp = this.inputs[p.idx];
      for (const pr of inp.presses) this.handlePress(p, pr);
      inp.presses.length = 0;

      const lockedServer = this.phase === 'serve' && p.idx === this.server;
      const frozen = this.phase === 'over';
      let mv = lockedServer || frozen ? 0 : clamp(inp.move, -1, 1);
      const st = p.st, b = p.buff, M = this.mods(p), sh = this.shuttle;
      if (p.land > 0) mv *= 1 - .4 * clamp(p.land / (.08 * st.land), 0, 1);
      mv = this.skMove(p, mv, dt);
      const vig = this.vigor(p);
      const maxV = this.maxSpeed(p, M) * (p.slow > 0 ? 1 - .4 * clamp(p.slow / .22, 0, 1) : 1);
      const targetV = mv * p.dir * maxV;
      if (p.drive != null) { p.vx = p.drive; p.drive = null; } // 鱼跃、弹射等技能直接给定水平速度
      else if (p.onGround) {
        // 疲劳时起动和急停都变慢：折返跑更吃力
        const a = (Math.abs(mv) > 0.05 ? C.ACCEL : C.DECEL) * st.accel * M.accel * (0.6 + 0.4 * vig);
        const dv = targetV - p.vx;
        p.vx += clamp(dv, -a * dt, a * dt);
      } else {
        const dv = targetV - p.vx;
        p.vx += clamp(dv, -C.AIR_ACCEL * dt, C.AIR_ACCEL * dt);
      }
      p.x += p.vx * dt + p.push * dt; p.push = 0; // push：潮水等外力
      this.runCost(p, dt);
      const dist = clamp(p.side * p.x, C.X_NEAR, Math.min(C.X_FAR, this.halfOf(p.idx) + 0.6));
      if (dist !== p.side * p.x) p.vx = 0;
      p.x = p.side * dist;

      if (!p.onGround) {
        const g = C.G * (p.buff.zhongli > 0 ? -0.35 : 1);
        p.y += p.vy * dt - 0.5 * g * dt * dt;
        p.vy -= g * dt;
        if (p.y > 3.2 && p.vy > 0) { p.y = 3.2; p.vy = 0; } // 失重飘到顶
        if (p.y <= 0) {
          p.y = 0; p.vy = 0; p.onGround = true; p.land = 0.08 * st.land;
          this.emit({ type: 'land', p: p.idx });
          this.skLanded(p);
        }
      }
      p.runPhase += Math.abs(p.vx) * dt * 2.6;
      if (p.swing) {
        p.swing.t += dt;
        if (p.swing.t >= p.swing.dur) { p.swing = null; p.cooldown = 0.025; }
      }
      p.cooldown -= dt; p.slow -= dt; p.land -= dt; p.flash -= dt; p.skillCd -= dt;
      if (p.jumpBuffer > 0 && p.onGround && p.land <= 0) {
        p.jumpBuffer = 0; this.handlePress(p, { btn: 'jump' });
      }
      const motion = p.motion || { speed: 0, accel: 0, air: 0, land: 0, split: 0 };
      p.motion = {
        speed: YY.lerp(motion.speed, p.vx * p.dir, 1 - Math.exp(-26 * dt)),
        accel: YY.lerp(motion.accel, clamp((p.vx - oldV) * p.dir / (C.ACCEL * dt), -1, 1), 1 - Math.exp(-22 * dt)),
        air: p.onGround ? 0 : (wasGround ? 0 : motion.air) + dt,
        land: !wasGround && p.onGround ? .2 : Math.max(0, motion.land - dt),
        split: Math.max(0, motion.split - dt),
      };
      if (p.bufferedShot && !p.swing && p.cooldown <= 0) {
        const btn = p.bufferedShot; p.bufferedShot = null; p.bufferT = 0;
        this.handlePress(p, { btn });
      }
      p.stamDelay -= dt;
      for (const k in b) if (b[k] > 0 && (this.phase === 'rally' || !PERSIST_BUFF[k])) b[k] -= dt; // 持续性技能：回合间暂停倒计时
      // 回合中站稳才能真正喘过气来；碎步调整、发球准备时缓慢恢复；冲刺和腾空时不恢复
      const still = p.onGround && Math.abs(p.vx) < 0.6 && !p.swing;
      const rate = this.phase === 'rally' ? (still ? C.STAM_REST : Math.abs(p.vx) < C.STAM_JOG && p.onGround ? C.STAM_MOVE_REGEN : 0)
        : this.phase === 'serve' ? C.STAM_MOVE_REGEN : C.STAM_REGEN;
      const regen = rate * st.regen * M.regen;
      if (p.stamDelay <= 0 || M.regen >= 2) p.stamina = Math.min(C.STAM_MAX, p.stamina + regen * dt);
      this.skPlayer(p, dt);
    }

    /** 当前生效的技能 / 状态修正汇总 */
    mods(p) {
      const M = Object.assign({}, BASE_MOD), b = p.buff, SK = YY.SKILLS || {};
      for (const k in b) {
        if (!(b[k] > 0)) continue;
        const mod = (SK[k] && SK[k].mod) || STATUS[k];
        if (!mod) continue;
        for (const f in mod) {
          if (MOD_ADD[f]) M[f] += mod[f];
          else if (MOD_MAX[f]) M[f] = Math.max(M[f], mod[f]);
          else M[f] *= mod[f];
        }
      }
      return M;
    }

    /** 体力消耗倍率（free：完全不耗；jumpFree：起跳不耗；smashCost：扣杀消耗倍率） */
    costMul(p, jump) {
      const M = this.mods(p);
      if (M.free || (jump && M.jumpFree)) return 0;
      return p.st.stamCost * (jump ? 1 : M.smashCost);
    }

    /** 体能状态 0（力竭）~ 1（充沛）：高于 STAM_FRESH 没有惩罚 */
    vigor(p) {
      if (this.mods(p).free) return 1;
      return clamp(p.stamina / C.STAM_FRESH, 0, 1);
    }
    /** 当前最大移动速度：力竭时降到约 72% */
    maxSpeed(p, M) {
      return C.MOVE * p.st.move * (M || this.mods(p)).move * (0.72 + 0.28 * this.vigor(p));
    }
    /** 扣除体力（已乘装备 / 技能倍率）；delay=true 时短暂停止恢复 */
    spend(p, n, delay = true) {
      if (!(n > 0)) return;
      const was = p.stamina;
      p.stamina = Math.max(0, p.stamina - n);
      p.spent = (p.spent || 0) + (was - p.stamina);
      if (delay) p.stamDelay = Math.max(p.stamDelay, C.STAM_DELAY);
      if (was >= C.STAM_FRESH * 0.5 && p.stamina < C.STAM_FRESH * 0.5) this.emit({ type: 'tired', p: p.idx, low: true });
    }
    /** 跑动消耗：冲刺持续耗体力；高速时急停反向（折返跑）一次性扣一笔 */
    runCost(p, dt) {
      if (this.phase !== 'rally' || !p.onGround) { p.peakV = 0; p.runSgn = 0; return; }
      const mul = this.costMul(p, true);
      const sp = Math.abs(p.vx);
      if (sp > C.STAM_JOG) this.spend(p, (sp - C.STAM_JOG) * C.STAM_RUN * dt * mul, false);
      const sgn = sp > 0.4 ? Math.sign(p.vx) : 0;
      if (sgn && p.runSgn && sgn !== p.runSgn && p.peakV > 2.2) {
        this.spend(p, C.STAM_TURN * clamp(p.peakV / C.MOVE, 0, 1.2) * mul);
        this.emit({ type: 'turn', p: p.idx, v: p.peakV });
        p.peakV = 0;
      }
      if (sgn) { if (sgn !== p.runSgn) p.peakV = 0; p.runSgn = sgn; }
      p.peakV = Math.max(p.peakV * Math.exp(-dt * 1.5), sp);
    }

    /** 落点提示是否隐藏 */
    hintHidden() {
      const s = this.shuttle;
      return !!(s.hide || s.veil > 0 || s.ctl);
    }

    /** 当前来球的时间倍率（缓时技能只放慢飞向技能方的球） */
    shuttleScale() {
      const s = this.shuttle;
      if (s.bun) return BUN_SCALE;
      if (s.rush > 0) return RUSH_SCALE;
      return this.slowT > 0 && s.lastHitter !== this.slowFor ? SLOW_SCALE : 1;
    }
    /** 把“模拟时间”换算成真实时间（缓时期间球飞得慢，AI 与提示据此修正时机） */
    realT(tau) {
      const ts = this.shuttleScale();
      if (ts === 1) return tau;
      if (this.shuttle.bun) return tau / ts;
      const R = Math.max(0, this.slowT);
      return tau <= R * ts ? tau / ts : R + (tau - R * ts);
    }

    /** 当前携带技能里最便宜的消耗（用于“可以发动”的提示） */
    minCost(p) {
      const SK = YY.SKILLS || {};
      let c = Infinity;
      for (const id of (p.kit && p.kit.act) || []) if (SK[id]) c = Math.min(c, SK[id].cost || 100);
      return c;
    }

    gainEnergy(p, n) {
      if (!this.skillsOn || !p.kit) return;
      const was = p.energy;
      p.energy = clamp(p.energy + n, 0, 100);
      const need = this.minCost(p);
      if (was < need && p.energy >= need) this.emit({ type: 'skillReady', p: p.idx });
    }

    handlePress(p, pr) {
      if (this.phase === 'over' || this.phase === 'point') return;
      if (pr.btn === 'skill' || pr.btn === 'skill2') { this.useSkill(p, pr.btn === 'skill2' ? 1 : 0, pr); return; }
      const M = this.mods(p);
      if (pr.btn === 'jump') {
        if (M.noJump) return;
        if (this.phase === 'serve' && p.idx === this.server) return;
        if (!p.onGround || p.land > 0) {
          if (this.phase === 'rally' && ((p.onGround && p.land > 0) || (p.vy < -1 && p.y < .18))) p.jumpBuffer = C.JUMP_BUFFER;
          return;
        }
        const v = this.jumpVelocity(p);
        const cost = C.JUMP_COST * this.costMul(p, true);
        if (p.stamina < cost) this.emit({ type: 'tired', p: p.idx });
        this.spend(p, cost);
        p.vy = v; p.onGround = false; p.jumpBuffer = 0;
        this.emit({ type: 'jump', p: p.idx });
        return;
      }
      if (!['clear', 'drop', 'smash'].includes(pr.btn)) return;
      if (this.phase === 'rally' && this.skSwingBlocked(p, pr.btn, M)) return; // 鱼跃、翻滚、守门、卧推、哨停……此时挥不了拍
      if (this.phase === 'serve') {
        if (p.idx === this.server && !this.serving) this.startServe(p, pr.btn, null);
        return;
      }
      if (p.swing || p.cooldown > 0) {
        if (this.phase === 'rally') { p.bufferedShot = pr.btn; p.bufferT = C.SW_BUFFER; }
        return;
      }
      p.bufferedShot = null; p.bufferT = 0;
      this.beginSwing(p, pr.btn, pr.lead);
    }

    beginSwing(p, btn, lead = 0) {
      const s = this.shuttle;
      const vy = s.y - (p.y + C.SHOULDER);
      const kind = vy > 0.25 ? 'over' : vy < -0.4 ? 'under' : 'side';
      p.swing = {
        t: clamp(lead || 0, 0, 0.08), btn, kind, dur: Math.max(C.SW_W1 + C.DT, C.SW_DUR * p.st.handling),
        hit: false, prevE: 99, judged: false, serve: false,
      };
      // 疲劳让收拍变慢：下一拍准备不及（击球窗口本身不变，保证判定公平）
      p.swing.dur = Math.max(C.SW_W1 + C.DT, p.swing.dur * this.mods(p).swing * (1 + 0.32 * (1 - this.vigor(p))));
      p.swing.style = this.swingStyle(p, btn);
      this.emit({ type: 'swing', p: p.idx, btn, style: p.swing.style });
    }

    /** 起跳初速：体力越少跳得越低（力竭时只剩“垫一下”） */
    jumpVelocity(p) {
      const f = this.vigor(p);
      const base = C.JUMP_V_LOW + (C.JUMP_V - C.JUMP_V_LOW) * Math.sqrt(f);
      return base * p.st.jump * this.mods(p).jump;
    }

    /** 挥拍动作风格：起拍时按击球点预判（真正击中后改为实际球路），供动画与好友端使用 */
    swingStyle(p, btn) {
      const s = this.shuttle;
      if (this.phase !== 'rally') return btn === 'drop' ? 'sserve' : 'lserve';
      // 估计约 0.1 秒后球在身前的高度（起拍到击球的典型间隔）
      const h = Math.max(0.1, s.y + s.vy * 0.1 - 0.05), d = Math.abs(p.x), mod = clamp(this.inputs[p.idx].move, -1, 1);
      if (btn === 'smash') {
        if (d <= 1.9 && h >= 1.6) return 'kill';
        if (!p.onGround) return 'smash';
        return h >= 1.95 ? 'halfsmash' : h >= 1.3 ? 'drive' : 'lift';
      }
      if (btn === 'clear') {
        if (h >= 1.7) return mod > 0.5 ? 'flatclear' : 'clear';
        if (d <= 2.6 && h >= 1.1 && mod > 0.5) return 'push';
        return 'lift';
      }
      if (d <= 2.3 && h < 1.95) return h >= 1.2 && mod >= -0.5 ? 'tumble' : 'net';
      if (h >= 1.7) return mod > 0.5 ? 'slice' : 'drop';
      return 'block';
    }

    startServe(p, btn, forceQ) {
      const m = this.serveMeter();
      const q = forceQ != null ? forceQ : clamp(1 - Math.abs(m - 0.5) * 2, 0, 1);
      this.serving = { t: 0, btn: btn === 'drop' ? 'sserve' : 'lserve', q };
      p.swing = { t: 0, btn, kind: 'under', dur: 0.32, hit: true, prevE: 99, judged: true, serve: true, style: this.serving.btn };
    }

    launchServe() {
      const p = this.players[this.server];
      const s = this.shuttle;
      const q = this.serving.q;
      s.held = false; s.live = true; s.netHit = false;
      s.x = p.x + p.dir * 0.42; s.y = 0.9;
      const shot = this.resolveShot(p, this.serving.btn, q, true);
      s.vx = shot.vx; s.vy = shot.vy;
      this.afterHit(p, shot, q, { serve: true });
      this.phase = 'rally';
      this.serving = null;
    }

    /** 拍面误差：距离甜区圆环的偏差 + 角度越界惩罚 */
    ringError(p, s) {
      const sx = (s.x - p.x) * p.dir;
      const sy = s.y - (p.y + C.SHOULDER);
      const r = Math.hypot(sx, sy);
      const ang = (Math.atan2(sy, sx) * 180) / Math.PI;
      let pen = 0;
      if (ang > C.ANG_MAX) pen = (ang - C.ANG_MAX) * 0.02;
      else if (ang < C.ANG_MIN) pen = (C.ANG_MIN - ang) * 0.02;
      return Math.abs(r - C.ARM) + pen;
    }

    checkContact(p, dt, previous, flightTime = dt) {
      const sw = p.swing;
      const s = this.shuttle;
      if (!sw || sw.hit || sw.serve) return;
      const toss = s.selfToss === p.idx; // 自抛自扣：允许这一次连续触球
      if (!s.live || s.held || (s.lastHitter === p.idx && !toss)) return;
      if (s.ctl && s.ctl.k !== 'tether') return;
      if (previous && !s.netHit && s.crossedNet && !toss) return this.checkSweptContact(p, dt, previous, flightTime);
      if (sw.t < C.SW_W0) return;
      if (sw.t > C.SW_W1) {
        if (!sw.judged) { sw.judged = true; this.judgeWhiff(p); }
        return;
      }
      // 必须实际越过球网且球头完全进入己方半场；扑救容差不能越网或救回下网球。
      if (s.netHit || (!s.crossedNet && !toss) || p.side * s.x <= C.SHUTTLE_R) { sw.prevE = 99; return; }
      const e = this.ringError(p, s);
      const reach = this.reachFor(p);
      if (e < reach && (e > sw.prevE + 1e-4 || e < 0.07 || sw.t + dt > C.SW_W1)) {
        this.doHit(p, sw, e, reach);
        return true;
      }
      sw.prevE = e;
    }

    checkSweptContact(p, dt, previous, flightTime) {
      const sw = p.swing, s = this.shuttle, startT = sw.t - dt;
      const duration = Math.max(1e-12, flightTime), endU = Math.min(1, flightTime / dt);
      const lo = Math.max(0, (C.SW_W0 - startT) / dt), hi = Math.min(endU, (C.SW_W1 - startT) / dt);
      const old = previous.players[p.idx], end = { x: s.x, y: s.y };
      let best = null, lastE = 99;
      if (hi >= lo) {
        const relative = Math.hypot(end.x - previous.x - (p.x - old.x), end.y - previous.y - (p.y - old.y));
        const n = Math.max(2, Math.min(96, Math.ceil(relative / 0.025)));
        for (let i = 0; i <= n; i++) {
          const u = lo + (hi - lo) * i / n, f = Math.min(1, u * dt / duration);
          const q = { x: YY.lerp(previous.x, end.x, f), y: YY.lerp(previous.y, end.y, f) };
          if (p.side * q.x <= C.SHUTTLE_R || q.y <= C.SHUTTLE_R + 1e-8) continue;
          const player = { dir: p.dir, x: YY.lerp(old.x, p.x, u), y: YY.lerp(old.y, p.y, u) };
          const e = this.ringError(player, q); lastE = e;
          if (!best || e < best.e) best = { e, u, q, player };
        }
      }
      const reach = this.reachFor(p);
      if (best && best.e < reach && (best.e < 0.07 || lastE > best.e + 1e-4 ||
          best.e > sw.prevE + 1e-4 || sw.t + dt > C.SW_W1)) {
        const pose = { x: p.x, y: p.y, onGround: p.onGround }, time = sw.t;
        s.x = best.q.x; s.y = best.q.y;
        p.x = best.player.x; p.y = best.player.y; p.onGround = p.y <= 0;
        sw.t = startT + best.u * dt;
        this.doHit(p, sw, best.e, reach);
        Object.assign(p, pose); sw.t = time;
        return true;
      }
      sw.prevE = lastE;
      if (sw.t > C.SW_W1 && !sw.judged) { sw.judged = true; this.judgeWhiff(p); }
      return false;
    }

    /** 当前来球的击球判定容差：快球允许扑救；平抽、点杀更宽容，跳杀更苛刻 */
    reachFor(p) {
      const s = this.shuttle, st = p.st, M = this.mods(p), fast = s.speed > 12;
      let reach = fast ? C.REACH_FAST * st.defense * M.reachFast : C.REACH * st.reach;
      if (fast && (s.shot === 'drive' || s.shot === 'halfsmash')) reach *= 1.12;
      if (s.lever > 1 && s.lastHitter !== p.idx) reach *= 1 - 0.08 * (s.lever - 1); // 加了杠杆的杀球更难接
      else if (fast && s.shot === 'smash') reach *= 0.9;
      if (M.netReach !== 1 && Math.abs(p.x) < 2.5) reach *= M.netReach;
      if (s.selfToss === p.idx) reach *= 1.25; // 自抛的球就在头顶：好找点
      if (s.bun && s.lastHitter !== p.idx) reach *= 1.25; // 大肉包：体积大，好接
      return reach * M.reach * (0.9 + 0.1 * this.vigor(p)); // 累了够球范围变小
    }

    judgeWhiff(p) {
      const s = this.shuttle;
      if (!s.live || s.netHit || s.lastHitter === p.idx) return;
      const dx = s.x - p.x, dy = s.y - (p.y + C.SHOULDER);
      const r = Math.hypot(dx, dy);
      if (r > 4.5) {
        this.emit({ type: 'whiff', p: p.idx, label: '挥空：球还远' });
        this.skWhiff(p,dx*s.vx+dy*s.vy<0,dy);
        return;
      }
      const approaching = dx * s.vx + dy * s.vy < 0;
      let label;
      if (r > C.ARM + C.REACH + 0.9) label = approaching ? '挥拍太早' : '没够到';
      else label = approaching ? '挥拍太早' : '挥拍太晚';
      this.emit({ type: 'whiff', p: p.idx, label });
      this.skWhiff(p, approaching, dy);
    }

    doHit(p, sw, e, reach) {
      const s = this.shuttle;
      sw.hit = true;
      const M = this.mods(p), b = p.buff;
      const tq = clamp(1 - Math.abs(sw.t - C.SW_SWEET) / (0.1 * M.timing), 0, 1);
      const pq = clamp(1 - e / (reach || C.REACH), 0, 1);
      let q = clamp(0.55 * pq + 0.45 * tq, 0, 1);
      const inSpeed = s.speed, inShot = s.shot;
      const ctx = { save: false, lowSave: false };
      if (inSpeed > 15 && inShot === 'smash') { q *= 1 - 0.38; ctx.save = true; } // 接跳杀：回球质量明显下降
      if (s.y < 0.45) { q *= 1 - 0.15; ctx.lowSave = true; }
      // 跑动中勉强击球：速度越快，回球质量越差（防侧翻鞋可减轻）
      const lunge = clamp((Math.abs(p.vx) - 2.2) / 3, 0, 1) * p.st.lunge;
      if (lunge > 0) { q *= 1 - 0.3 * Math.min(1, lunge); ctx.stretch = true; }
      const oq = s.oppQ == null ? 1 : s.oppQ;
      if (oq < 1) q *= oq;
      if (inShot === 'tumble') ctx.tumbled = true;
      if (b.tripped > 0) { q *= 0.7; ctx.tripped = true; } // 被弹线绊了一下：接球姿态变形
      // 体能不足：拍面控制变差（力竭时质量约打八五折）
      const vig = this.vigor(p);
      if (vig < 1) { q *= 0.85 + 0.15 * vig; if (vig < 0.35) ctx.tired = true; }
      q = clamp(q + M.qAdd, 0, 1);
      if (M.qMin) q = Math.max(q, M.qMin);
      if (s.selfToss === p.idx) { q = Math.max(q, s.tossSkill === 'huiguo' ? 0.85 : 0.7); ctx.skill = s.tossSkill || 'zipao'; } // 自抛自扣 / 假拍的第二段
      q = this.skHitQ(p, q, ctx); // 节拍、闪现、押题
      const shot = this.resolveShot(p, sw.btn, q, false);
      this.skShot(p, shot, ctx); // 杠杆
      s.vx = shot.vx; s.vy = shot.vy;
      sw.kind = s.y > p.y + C.SHOULDER + 0.25 ? 'over' : s.y < p.y + C.SHOULDER - 0.4 ? 'under' : 'side';
      if (sw.style !== shot.type || shot.type === 'smash') { sw.fromStyle = sw.style; sw.fromDur = sw.dur; }
      sw.style = shot.type; // 从预判球路平滑过渡到实际球路的随挥
      s.oppQ = shot.type === 'tumble' ? 0.82 : 1;
      const back = Math.abs(p.x);
      if (shot.type === 'smash') {
        sw.dur = C.SW_SMASH_DUR * p.st.handling * (1 + 0.32 * (1 - vig));
        p.slow = 0.22;
        this.spend(p, C.SMASH_COST * this.costMul(p, false));
        this.hitstop = 2 * C.DT;
      } else if (shot.type === 'kill' || shot.type === 'halfsmash') {
        this.spend(p, C.SMASH_COST * 0.35 * this.costMul(p, false));
        this.hitstop = C.DT;
      } // 普通回球不冻结模拟；力量感由短拍风、接触闪光与音效提供。
      // 发力球：高远、挑球、推后场要全身发力，后场起跳点越深越累
      if (shot.type === 'clear' || shot.type === 'lift' || shot.type === 'flatclear' || shot.type === 'push')
        this.spend(p, C.STAM_POWER * (back > 5 ? 1.5 : 1) * this.costMul(p, true), false);
      // 跑动中弓步够球、下手救低球：腿部负荷大
      if (ctx.stretch || ctx.lowSave) this.spend(p, C.STAM_LUNGE * this.costMul(p, true), false);
      this.afterHit(p, shot, q, ctx);
    }

    afterHit(p, shot, q, ctx) {
      const s = this.shuttle;
      s.lastHitter = p.idx;
      s.netHit = false;
      s.crossedNet = false;
      s.shot = shot.type;
      s.isServe = !!ctx.serve;
      s.speed = Math.hypot(s.vx, s.vy);
      s.hitX = s.x;
      // 绘制和联机快照使用实际接触点，发球也遵循同一条路径。
      if (p.swing) p.swing.contact = { x: s.x, y: s.y, t: p.swing.t };
      p.lastShot = shot.type;
      p.flash = 0.15;
      const receiver = this.players[1 - p.idx];
      if (receiver.onGround) receiver.motion = { ...receiver.motion, split: .18 };
      s.selfToss = -1; s.ctl = null; s.ver = (s.ver || 0) + 1; s.path = [];
      this.hitCount++;
      if (!ctx.serve) this.rally++;
      if (ctx.serve) { s.fire = false; s.feint = 0; s.meteor = false; s.crawl = false; s.wobble = false; s.oppQ = 1; }
      else this.gainEnergy(p, 3 + (q >= 0.85 ? 2 : 0) + (ctx.save || ctx.lowSave ? 3 : 0));
      s.hide = false; s.veil = 0;
      const st = this.stats[p.idx];
      st.hits++;
      if (q >= 0.85) st.perfect++;
      if (shot.type === 'smash' || shot.type === 'halfsmash') st.smash++;
      if (ctx.save || ctx.lowSave) st.saves++;
      this.history[p.idx].push(YY.SHOT_CAT[shot.type] || shot.type);
      if (this.history[p.idx].length > 6) this.history[p.idx].shift();
      this.pred = YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv());
      this.pred.t0 = this.time;
      this.pred.hidden = this.hintHidden();
      this.skAfterHit(p, shot, q, ctx);
      const label = q >= 0.85 ? '完美' : q >= 0.6 ? '好球' : q >= 0.35 ? '一般' : '勉强';
      this.emit({
        type: 'hit', p: p.idx, shot: shot.type, name: YY.SHOT_NAMES[shot.type], q, label,
        speed: s.speed, x: s.x, y: s.y, vx: s.vx, vy: s.vy, reason: shot.reason || null,
        save: ctx.save, lowSave: ctx.lowSave, serve: !!ctx.serve, weak: q < 0.35,
        skill: ctx.skill || null, burned: !!ctx.burned, fire: !!s.fire, meteor: !!s.meteor || !!s.crawl, tumbled: !!ctx.tumbled, hurt: !!ctx.meteor,
        cursed: !!ctx.cursed, guard: ctx.guard || null, device: !!ctx.device, big: !!ctx.big, gust: !!ctx.gust,
      });
    }

    /** 根据按键、击球点与质量决定球路与初速度 */
    resolveShot(p, btn, q, isServe, opt) {
      const s = this.shuttle;
      const dir = p.dir;
      const d = Math.abs(s.x);
      const back = -dir * s.x; // 击球点在己方离网距离（可为负：已过网）
      const h = s.y;
      const opp = this.players[1 - p.idx];
      const oppD = Math.abs(opp.x);
      const mod = clamp(this.inputs[p.idx].move, -1, 1); // +1 = 向网，-1 = 向后
      const st = p.st, fire = false, pro = false;
      const M = isServe ? BASE_MOD : this.mods(p);
      const atk = M.shot;
      // 对手半场被缩短（坐标平移、短场练习）：深球按比例收进来，但击球质量越差越容易出界
      const oh = this.halfOf(1 - p.idx), short = oh < C.HALF - 0.05;
      const fit = (t) => !short || t <= oh - 0.6 ? t : (oh - 0.6) + (t - (oh - 0.6)) * 0.3 + (1 - q) * 0.9;
      let type, reason = null;

      if (isServe) type = btn;
      else if (btn === 'smash') {
        const air = !p.onGround;
        const cost = C.SMASH_COST * this.costMul(p, false);
        if (d <= 1.9 && h >= 1.78 && p.stamina >= cost * 0.35 && !(air && h >= C.SMASH_MIN_Y && d > 1.2)) type = 'kill'; // 网前高点：扑球
        else if (air && h >= C.SMASH_MIN_Y - (fire ? 0.3 : 0) && p.stamina >= cost) type = 'smash';
        else if (h >= 2.0 && p.stamina >= cost * 0.35) type = 'halfsmash'; // 不起跳的点杀：快、准、省体力
        else {
          reason = p.stamina < cost * 0.35 ? '体力不足' : '击球点太低';
          type = h >= 1.45 ? 'drive' : 'lift';
        }
      } else if (btn === 'clear') {
        if (h >= 1.7) type = mod > 0.5 ? 'flatclear' : 'clear';
        else if (d <= 2.6 && h >= 1.1 && mod > 0.5) type = 'push'; // 网前推后场：又平又快
        else type = 'lift';
      } else {
        if (d <= 2.3 && h < 1.95) type = h >= 1.2 && q >= 0.6 && mod >= -0.5 ? 'tumble' : 'net';
        else if (h >= 1.7) type = mod > 0.5 ? 'slice' : 'drop';
        else type = 'block';
      }

      // 控制 / 网前手感越好，同样的击球质量误差越小
      const prec = TOUCHY[type] ? st.touch : st.control;
      const miss = clamp((1 - q) / prec, 0, 1) * (pro ? 0.5 : 1);
      // 体能：力竭时发力球打不到底线、挑球不够高，杀球与平抽球速下降
      const vig = isServe ? 1 : this.vigor(p), weak = 1 - vig;
      const deep = (st.power - 1) * 1.2 - weak * 1.15; // 力量让高远球更深；疲劳让它变浅
      const pace = 0.86 + 0.14 * vig;
      // 选手按“平常的手感”出球：特殊环境（风、高原）只被部分适应
      const E = this.env, ad = E ? (E.adapt != null ? E.adapt : 0.5) : 0;
      const senv = E ? { drag: C.DRAG + ((E.drag != null ? E.drag : C.DRAG) - C.DRAG) * ad, wind: (E.wind || 0) * ad } : undefined;
      let ang, speed, target;
      const tNoise = gauss() * miss * 0.45;
      const solveUp = (a0, tgt, margin) => {
        // 固定角度求速度；若过网高度不足则抬高角度
        let a = a0, v = 0;
        for (let k = 0; k < 10; k++) {
          v = YY.solveSpeed(s.x, s.y, dir, a, tgt + back, senv);
          const rad = (a * Math.PI) / 180;
          const ny = YY.netClear(s.x, s.y, v * Math.cos(rad) * dir, v * Math.sin(rad), senv);
          if (ny >= C.NET_CLEAR + margin) break;
          if (a >= 72 || k === 9) break;
          a = Math.min(72, a + 6);
        }
        return [a, v];
      };

      switch (type) {
        case 'clear':
          target = fit(Math.min(6.2, 5.95 - miss * 2.6 + tNoise + deep));
          [ang, speed] = solveUp(h > 2.6 ? 46 : 50, target, 1.6);
          break;
        case 'flatclear':
          target = fit(5.75 - miss * 2.2 + tNoise - weak * 0.9);
          [ang, speed] = solveUp(30, target, 0.7);
          break;
        case 'lift':
          target = fit(Math.min(6.1, 5.7 - miss * 2.7 + tNoise + deep));
          [ang, speed] = solveUp(d < 1.5 ? 66 : 60, target, 1.6 - weak * 0.6);
          break;
        case 'drop':
          target = 1.55 - miss * 0.45 + tNoise * 0.6 + (d > 5.3 ? 0.25 : 0);
          [ang, speed] = solveUp(h > 2.6 ? 0 : 7, Math.max(0.5, target), 0.14);
          break;
        case 'slice':
          target = 2.35 - miss * 0.4 + tNoise * 0.6;
          [ang, speed] = solveUp(-6, Math.max(0.6, target), 0.12);
          break;
        case 'net':
          target = 0.72 + miss * 0.7 + Math.abs(tNoise) * 0.5;
          [ang, speed] = solveUp(h > 1.5 ? 35 : 62, target, 0.05);
          break;
        case 'tumble':
          // 搓球：贴着网带翻滚过网，落点极近
          target = 0.55 + miss * 0.5 + Math.abs(tNoise) * 0.35;
          [ang, speed] = solveUp(h > 1.5 ? 28 : 50, target, 0.03);
          break;
        case 'push':
          target = fit(Math.min(6.0, 5.2 - miss * 1.8 + tNoise - weak * 0.8));
          [ang, speed] = solveUp(14, target, 0.35);
          break;
        case 'kill': {
          speed = (15 + 4.5 * q) * st.power * (fire ? 1.22 : 1) * atk * M.kill * pace;
          target = clamp(oppD + (oppD < 3 ? 1.6 : -0.9), 1.4, 3.4) + tNoise * 0.4;
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -70, 0, senv);
          for (let k = 0; k < 12; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.05) break;
            ang += 3;
          }
          break;
        }
        case 'halfsmash': {
          // 点杀：不起跳、出手快，但球速明显低于跳杀，给接球方留出反应时间
          speed = (13.8 + 3.6 * q) * st.power * (fire ? 1.22 : 1) * atk * pace;
          target = fit(clamp(oppD < 3.4 ? oppD + 1.2 : oppD - 1.0, 2.0, 4.6) + tNoise);
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -40, 8, senv);
          for (let k = 0; k < 12; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.1) break;
            ang += 2.5;
          }
          break;
        }
        case 'block':
          target = 1.5 + tNoise * 0.6;
          [ang, speed] = solveUp(40, Math.max(0.6, target), 0.25);
          break;
        case 'smash': {
          // 跳杀：全场最快的球，越靠近网越凶
          speed = (21 + 6.5 * q) * (d < 3.6 ? 1.1 : d > 5.2 ? 0.9 : 1) * st.power * atk * M.smash * pace;
          // 自动瞄向对手站位的空当一侧；偏离距离取决于击球质量
          const off = 1.0 + 0.9 * q + (d < 3.6 ? 0.4 : 0);
          let deep = oppD < 3.4;
          if (mod > 0.5) deep = false;
          else if (mod < -0.5) deep = true;
          target = clamp(oppD + (deep ? off : -off), 1.7, 5.7);
          target = fit(Math.min(target + tNoise, 6.3));
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -50, 8, senv);
          // 过网检查
          for (let k = 0; k < 12; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.08) break;
            ang += 2.5;
          }
          break;
        }
        case 'drive':
          // 平抽：又平又快，但比杀球慢，能看清再挡
          speed = (12.6 + 3.4 * q) * st.power * atk * pace;
          target = fit((oppD < 3.3 ? 4.6 : 3.4) + tNoise);
          // 击球点低时又快又平的球很难压进界内：自动收力，保证技能强化的平抽不会白白出界
          for (let tries = 0; tries < 8; tries++) {
            ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -20, 30, senv);
            for (let k = 0; k < 12; k++) {
              const rad = (ang * Math.PI) / 180;
              if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.12) break;
              ang += 3;
            }
            if (!short) break;
            const rad = (ang * Math.PI) / 180, land = YY.simulate(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), 6, false, false, senv).landX;
            if (land * dir <= oh - 0.35) break;
            speed *= 0.9;
          }
          break;
        case 'lserve':
          target = fit(5.55 - miss * 2.3 + tNoise * 0.6);
          [ang, speed] = solveUp(64, target, 1.2);
          break;
        case 'sserve':
          target = 2.45 + tNoise * 0.4;
          [ang, speed] = solveUp(26, target, 0.12);
          break;
        default:
          [ang, speed] = solveUp(45, 4, 0.5);
      }

      // 击球误差：质量越低，角度与力度越不稳定
      const sa = miss * (type === 'net' || type === 'drop' || type === 'sserve' ? 5.5 : 4);
      const ss = miss * 0.09;
      ang += gauss() * sa;
      speed *= 1 + gauss() * ss;
      if (q < 0.2) speed *= 0.86;
      const rad = (ang * Math.PI) / 180;
      const attack = type === 'smash' || type === 'kill' || type === 'halfsmash';
      return { type, reason, attack, vx: Math.cos(rad) * speed * dir, vy: Math.sin(rad) * speed };
    }

    onLand(x) {
      if (this.skLand(x)) return; // 技能接管落地（目前没有）
      this.scorePoint(x);
    }

    scorePoint(x) {
      const s = this.shuttle;
      s.live = false; s.ctl = null;
      s.vx = 0; s.vy = 0; s.speed = 0;
      for (const p of this.players) { p.bufferedShot = null; p.bufferT = 0; p.jumpBuffer = 0; }
      this.phase = 'point';
      this.pointTimer = this.practice ? 1.0 : 1.9;
      const H = this.halfOf(x < 0 ? 0 : 1);
      const inB = Math.abs(x) <= H + C.LINE_TOL;
      const nearLine = inB && Math.abs(x) > H - 0.12;
      this.landMark = { x, inB, t: this.time };
      const hitter = s.lastHitter;
      this.longest = Math.max(this.longest, this.rally);

      if (this.practice) {
        this.emit({ type: 'pland', x, inB, nearLine, hitter, netHit: s.netHit, shot: s.shot });
        return;
      }

      let loser, reason, kind;
      const landIdx = x < 0 ? 0 : 1;
      if (!inB || s.netHit) {
        loser = hitter; reason = s.netHit ? '下网' : '出界'; kind = 'error';
      } else if (landIdx === hitter) {
        loser = hitter; reason = s.netHit ? '下网' : '未过网'; kind = 'error';
      } else {
        loser = landIdx; kind = 'winner';
        reason = nearLine ? '压线好球！' : (YY.SHOT_NAMES[s.shot] || '') + '得分';
        if (s.shot === 'smash' || s.shot === 'halfsmash' || s.shot === 'kill') this.stats[hitter].smashWin++;
        this.stats[hitter].winners++;
      }
      if (kind === 'error') {
        this.stats[hitter].errors++;
        if (s.isServe) reason = '发球失误 · ' + reason;
      }
      const winner = 1 - loser;
      const pts = this.skPts(x, winner, kind); // 看涨期权：落进金区的致胜球值两分
      this.score[winner] += pts;
      const W = this.players[winner], Lp = this.players[loser];
      this.gainEnergy(Lp, 13);
      this.gainEnergy(W, 4);
      this.skPointEnd(x, winner, loser, kind);
      s.fire = false; s.feint = 0; s.meteor = false; s.crawl = false; s.wobble = false; s.hide = false; s.veil = 0;
      this.server = winner;
      const [a, b] = this.score;
      const wins = (i) => {
        const me = this.score[i], ot = this.score[1 - i];
        return me >= this.opt.cap || (me >= this.opt.target && me - ot >= 2);
      };
      if (wins(0)) this.winner = 0;
      else if (wins(1)) this.winner = 1;
      if (this.winner >= 0) this.pointTimer = 2.2;
      let banner = null;
      if (this.winner < 0) {
        const gp = (i) => {
          const me = this.score[i] + 1, ot = this.score[1 - i];
          return me >= this.opt.cap || (me >= this.opt.target && me - ot >= 2);
        };
        if (gp(0) || gp(1)) banner = '赛点';
        if (a === 10 && b === 10) banner = '10:10 · 下一分定胜负';
      }
      this.emit({ type: 'point', winner, loser, reason, kind, x, inB, nearLine, shot: s.shot, banner, rally: this.rally, pts });
    }
  }

  // ============================ 技能引擎 ============================
  // 场上只有一只真实计分的羽毛球（this.shuttle）。假球、投影、分身都只是 this.ents 里的干扰物。
  // 装置：都有可见的绘制、倒计时和对应的破解办法；特殊回球一律重新走击球流程、必须过网。
  const SKD = (id) => (YY.SKILLS || {})[id];
  const KEEP = { foot: 1, star: 1, drop: 1, bow: 1, sign: 1 }; // 回合之间保留的被动标记
  const STREAK = { 2: '双杀！', 3: '三杀！', 4: '四杀！', 5: '五杀！' };
  const KILLS = { smash: 1, halfsmash: 1, kill: 1 };
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  /** 线段 p1→p2 与线段 q1→q2 的交点参数（无交点返回 null） */
  /** 二次贝塞尔曲线上的点 */
  function bez(P, u) {
    const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1]];
  }
  function segHit(p1x, p1y, p2x, p2y, q1x, q1y, q2x, q2y) {
    const rx = p2x - p1x, ry = p2y - p1y, sx = q2x - q1x, sy = q2y - q1y, den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((q1x - p1x) * sy - (q1y - p1y) * sx) / den, u = ((q1x - p1x) * ry - (q1y - p1y) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
  }

  Object.assign(Match.prototype, {
    addEnt(k, o, x, y, t, extra) {
      const e = Object.assign({ id: ++this.eid, k, o, x, y: y || 0, t: t == null ? 99 : t, age: 0 }, extra || {});
      this.ents.push(e); return e;
    },
    entOf(k, o) { return this.ents.find(e => e.k === k && (o == null || e.o === o)); },
    entsOf(k, o) { return this.ents.filter(e => e.k === k && (o == null || e.o === o)); },
    dropEnt(e) { const i = this.ents.indexOf(e); if (i >= 0) this.ents.splice(i, 1); },
    hasSkill(p, id) { return !!(this.skillsOn && p.kit && (p.passive === id || p.kit.act.includes(id))); },
    hasPassive(p, id) { return !!(this.skillsOn && p.kit && p.passive === id); },
    proc(p, id, label, extra) { this.emit(Object.assign({ type: 'skillProc', p: typeof p === 'number' ? p : p.idx, id, label }, extra || {})); },
    /** 来球离拍面的距离（以肩前一臂为甜区） */
    racketGap(p, x, y) { return dist(x, y, p.x + p.dir * 0.6, p.y + C.SHOULDER); },
    incomingTo(p) { const s = this.shuttle; return s.live && !s.held && !s.netHit && s.lastHitter !== p.idx; },

    /** 每一分开始：回合规则复原、回合装置清空；被动标记按规则保留 */
    skReset(first) {
      const sk = this.sk;
      sk.half = [C.HALF, C.HALF]; sk.shift = 0; sk.option = null; sk.potato = null; sk.beat = null;
      if (first) { this.ents = []; sk.netUp = 0; }
      else this.ents = this.ents.filter(e => {
        if (PERSIST[e.k]) { // 场内持续性技能：保留到下一回合，倒计时暂停（见 skStep）
          e.hop = 0; e.armed = 0; e.used = e.k === 'moon' ? 0 : e.used;
          if (e.k === 'appoint' && e.home != null) e.x = e.home;
          return e.t > 0;
        }
        if (!KEEP[e.k]) return false;
        if (e.k === 'foot') { e.n = (e.n || 0) + 1; return e.n < 2; } // 遗憾脚印只等一个回合
        return true;
      });
      for (const p of this.players) {
        for (const k in p.buff) if (first || !PERSIST_BUFF[k]) p.buff[k] = 0;
        const c = p.cnt;
        const keep = { log: c.log || null, streak: c.streak || 0, starCount:first?0:c.starCount||0 };
        if (!first) { // 持续性的“下一拍”效果跟着状态计时一起保留
          if (p.buff.clip > 0) keep.clip = c.clip;
          if (p.buff.jiezou > 0) keep.combo = c.combo;
          if (p.buff.jiewang > 0) keep.slings = c.slings;
        }
        p.cnt = keep;
      }
    },

    /** 能否发动第 slot 个主动技能（只看能量与比赛阶段；具体条件见 castCheck） */
    canUse(p, slot = 0) {
      const id = p.kit && p.kit.act[slot], def = id && SKD(id);
      if (!this.skillsOn || !def || def.passive) return false;
      if (this.phase === 'over' || this.phase === 'point' || p.skillCd > 0) return false;
      return p.energy >= (def.cost || 100);
    },
    /** 发动条件不满足时返回提示文字 */
    castCheck(p, id) {
      const s = this.shuttle, def = SKD(id), sk = this.sk, o = this.players[1 - p.idx];
      const mine = s.live && s.lastHitter === p.idx && !s.ctl && !s.netHit && s.selfToss !== p.idx;
      if (def.pre) {
        if ((this.phase !== 'serve' && !(this.practice && this.phase === 'idle')) || this.serving) return '发球前才能用';
        if (id === 'pingyi' && sk.shift) return '这一分的场地已经改过了';
        return null;
      }
      if (id === 'qiquan') return sk.option ? '这一分已经买过期权' : this.phase === 'serve' || this.phase === 'rally' ? null : '现在不能买';
      if (this.phase !== 'rally') return '发球后才能用';
      switch (id) {
        case 'yuyue': return p.onGround ? null : '落地才能用';
        case 'diban': return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > 0.2 && s.y > 0.25 && this.racketGap(p, s.x, s.y) < 1.9 ? null : '球不在拍前';
        case 'huiguo': return mine ? (s.wok ? '已经加了回旋' : this.racketGap(o, s.x, s.y) < 1.8 ? '球已经到对手身前' : null) : '先把球打出去';
        case 'baozi': { // 刚打出去的球（进攻），或者对手打到己方半场的球（防守）
          if (s.bun) return '已经包好了';
          if (mine && !s.crossedNet && this.time - (s.hitAt || 0) < 0.5) return null;
          return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > 0.1 && s.y > 0.5 ? null : '击球后或球到己方半场时用';
        }
        case 'shensuo': case 'xuanpai': case 'youyou': return this.entOf('pole', p.idx) || this.entOf('spin', p.idx) || this.entOf('yoyo', p.idx) ? '球拍还没收回' : null;
        case 'tafeng': return p.onGround ? '在空中才能踏风' : p.cnt.airJ ? '这一跳已经踏过风' : null;
        case 'zipao': return this.incomingTo(p) && !s.ctl && p.side * s.x > 0.2 && this.racketGap(p, s.x, s.y) < 1.5 ? null : '球不在拍前';
        case 'hongxian': return this.incomingTo(p) && !s.ctl && p.side * s.x > 0.2 && dist(s.x, s.y, p.x, p.y + 1.4) < 1.9 ? null : '够不着球';
        case 'huichao': return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > 0.15 && (s.path || []).length > 12 ? null : '球不在己方半场';
        case 'xingmen': return p.buff.xingmen > 0 ? '星门已经开着' : null;
        case 'jindou': return p.cnt.cloud ? '已经在云上' : null;
        case 'fuzhi': return this.incomingTo(p) && !s.ctl ? (p.buff.clip > 0 ? '剪贴板里已经有球路' : null) : '没有可以复制的来球';
        case 'bug': return this.entsOf('bug', p.idx).length >= 3 ? 'Bug 已经够多了' : null;
        case 'yueqiu': return this.entOf('appoint', p.idx) ? '已经有预约' : null;
        case 'meida': return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > 0.2 && this.racketGap(p, s.x, s.y) < 1.6 ? null : '球不在拍前';
        case 'jingxiang':
          if (!(s.live && s.lastHitter === p.idx && !s.netHit && !s.ctl && s.selfToss !== p.idx)) return '先把球打出去';
          return this.entsOf('fake', p.idx).length ? '镜像还没散' : s.y < 1.0 && s.vy < 0 ? '球太低了' : null;
        case 'shuizhong': return s.live && s.lastHitter === p.idx && !s.netHit ? (p.cnt.wob ? '水纹已经布下' : null) : '先把球打出去';
        case 'tingyixia': return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > 0.2 && s.y > 0.35 && this.racketGap(p, s.x, s.y) < 1.7 ? null : '球不在拍前';
        case 'yati': return p.cnt.guess ? '已经押过了' : null;
        case 'ganggan': return p.buff.ganggan > 0 ? '杠杆已经加上了' : null;
        case 'jiepan': return s.live ? (sk.potato ? '球上已经有仓位' : null) : '没有在飞的球';
        case 'dangteng': return p.buff.vine > 0 ? '已经在藤上' : null;
        case 'jiezou': return p.buff.jiezou > 0 ? '节拍还在' : null;
        case 'jiewang': return s.ctl && ((s.ctl.k === 'stick') || (s.ctl.k === 'tether' && s.ctl.o === p.idx)) ? null : p.buff.jiewang > 0 ? '网已经借到了' : null;
        case 'tangqiu': return p.buff.tangqiu > 0 ? '已经在等球' : null;
      }
      return null;
    },

    /** 发动技能：slot 0 / 1 对应携带的两个主动技能；可再按的技能先处理第二段 */
    useSkill(p, slot = 0, pr) {
      const id = p.kit && p.kit.act[slot], def = id && SKD(id);
      if (!this.skillsOn || !def || def.passive) return false;
      const aimOf = () => pr && pr.aim != null ? pr.aim : clamp(this.inputs[p.idx].move, -1, 1); // +1 向网 / -1 向后
      if (def.recast && p.skillCd <= 0 && this.recast(p, id, aimOf())) { p.skillCd = 0.25; return true; }
      if (!this.canUse(p, slot)) return false;
      const why = this.castCheck(p, id);
      if (why) { p.skillCd = 0.3; this.emit({ type: 'skillFail', p: p.idx, id, label: why }); return false; }
      p.energy -= def.cost || 100; p.skillCd = 0.4;
      this.cast(p, id, aimOf());
      this.emit({ type: 'skill', p: p.idx, id, name: def.name, slot });
      // 三十年，看得懂：对手第一次用某个技能时给出应对提示
      const o = this.players[1 - p.idx], seen = this.sk.seen[o.idx];
      if (this.hasPassive(o, 'kandong') && !seen[id] && def.tip) { seen[id] = 1; this.proc(o, 'kandong', def.tip, { tip: true }); }
      return true;
    },

    cast(p, id, aim) {
      const s = this.shuttle, o = this.players[1 - p.idx], b = p.buff, sk = this.sk;
      const own = (d, lo, hi) => p.side * clamp(d, lo, hi); // 己方半场内、离网 d 米的位置
      const back = aim < -0.3, fwd = aim > 0.3;
      switch (id) {
        // —— 凌风 ——
        case 'yuyue': {
          let w;
          if (Math.abs(aim) > 0.2) w = aim > 0 ? p.dir : p.side;
          else { const tx = this.pred && s.live && s.lastHitter !== p.idx ? this.pred.landX : s.x; w = Math.sign(tx - p.x) || p.dir; }
          p.cnt.diveW = w; p.cnt.diving = 1; p.cnt.diveHit = 0; b.dive = 0.42; p.vy = 0.9; p.onGround = false;
          // 顺着扑出去的方向挂起一阵风：影响场上所有球的下落弧线
          const old = this.entOf('gale'); if (old) this.dropEnt(old);
          this.addEnt('gale', p.idx, p.x, 0, 4, { w: w * 1.5 });
          break;
        }
        case 'tafeng': {
          const v = this.jumpVelocity(p);
          if (Math.abs(aim) > 0.3) { p.drive = aim * p.dir * 5.2; p.vy = v * 0.8; } else p.vy = v * 1.05;
          p.cnt.airJ = 1; b.jifeng = 1.8; // 之后这一拍带疾风
          this.addEnt('ring', p.idx, p.x, p.y + 0.1, 0.45);
          break;
        }
        case 'fengkou': {
          const x = own(p.side * p.x - 1.2, 0.5, this.halfOf(p.idx) - 0.3);
          this.addEnt('wind', p.idx, x, 1.6, 7, { push: (back ? p.side : p.dir) * 4.2 });
          break;
        }
        // —— 沧澜 ——
        case 'chaolai': { // 涨潮：己方底线 → 对面；退潮：对面底线 → 己方
          const ebb = back;
          this.addEnt('wave', p.idx, ebb ? o.side * this.halfOf(o.idx) : p.side * this.halfOf(p.idx), 0, 6, { v: (ebb ? p.side : p.dir) * 6.5, lift: 1, ebb: ebb ? 1 : 0, wet: [0, 0] });
          this.proc(p, id, ebb ? '退潮！' : '涨潮！');
          break;
        }
        case 'tongyin': {
          const avg = (p.stamina + o.stamina) / 2;
          this.proc(p, id, '体力 ' + Math.round(p.stamina) + ' → ' + Math.round(avg));
          p.stamina = o.stamina = avg;
          break;
        }
        case 'huichao': { // 沿原路倒流：再按一次在当前位置松手
          const path = s.path.slice();
          s.ctl = { k: 'rewind', o: p.idx, path, i: path.length - 1, f: 0, t: 6 }; s.ver++;
          this.addEnt('rewind', p.idx, s.x, s.y, 6, { pts: path.filter((_, k) => k % 6 === 0).map(q => [q[0], q[1]]) });
          break;
        }
        // —— 小红 ——
        case 'fanshe': {
          const th = (fwd ? 18 : back ? 55 : 35) * Math.PI / 180;
          const x = own(p.side * p.x - 1.3, 0.6, this.halfOf(p.idx) - 0.4);
          this.addEnt('board', p.idx, x, 1.45, 8, { nx: p.dir * Math.cos(th), ny: Math.sin(th) });
          break;
        }
        case 'zipao': {
          s.vx = p.dir * 0.45; s.vy = 6.6; s.ctl = null;
          this.touchShuttle(p, 'lift', '自抛', id, 0.6);
          s.selfToss = p.idx; s.tossSkill = id;
          break;
        }
        case 'pingyi': {
          const d = back ? -0.8 : 0.8;
          sk.half[p.idx] = C.HALF + d; sk.half[o.idx] = C.HALF - d; sk.shift = 1;
          for (const q of this.players) q.x = q.side * Math.min(q.side * q.x, this.halfOf(q.idx) - 0.3);
          this.placeHeld();
          this.proc(p, id, d > 0 ? '球网 → 对面' : '球网 → 自己这边');
          break;
        }
        // —— 冉冉 ——
        case 'tangqiu': b.tangqiu = 6; break;
        case 'hongxian': s.ctl = { k: 'tether', o: p.idx, t: 1.2 }; s.ver++; break;
        case 'jiewang': { // 挂在糖网上 / 红线牵着的球：立即弹射；否则这 6 秒网归她
          const c = s.ctl;
          if (c && (c.k === 'stick' || (c.k === 'tether' && c.o === p.idx))) { this.sling(p, aim); break; }
          b.jiewang = 6; p.cnt.slings = 2;
          break;
        }
        // —— 王瑞 ——
        case 'diban': { // 砸向己方地面，再借一次反弹送过网（这次落地有豁免）
          const d = fwd ? 2.3 : back ? clamp(p.side * p.x - 0.5, 2.6, this.halfOf(p.idx) - 0.6) : 3.1, bx = p.side * d;
          const T = clamp(dist(s.x, s.y, bx, 0.1) / 16, 0.1, 0.3);
          s.vx = (bx - s.x) / T; s.vy = (0.1 - s.y) / T;
          this.touchShuttle(p, 'smash', '地板开球', id, 0.7);
          s.ctl = { k: 'floor', o: p.idx, x0: s.x, y0: s.y, x1: bx, f: 0, T, mode: fwd ? 1 : back ? -1 : 0 }; s.ver++;
          this.addEnt('bounce', p.idx, bx, 0, 1.0, { mode: fwd ? 1 : back ? -1 : 0 });
          break;
        }
        case 'huiguo': s.wok = { o: p.idx, used: 0 }; s.ver++; this.proc(p, id, '回旋上身'); break;
        case 'baozi': { // 自己的球：慢吞吞飞过去；对手的球：裹住了慢慢落，给自己争取时间
          const def = s.lastHitter !== p.idx ? 1 : 0;
          s.bun = { o: p.idx, crack: 0, def }; s.ver++;
          this.proc(p, id, def ? '包住了，慢点来' : '大肉包！');
          break;
        }
        // —— 星星 ——
        case 'yueliang': this.addEnt('moon', p.idx, own(p.side * p.x - 1.3, 1.3, 5.5), 2.5, 6, { used: 0 }); break;
        case 'xingmen': { // 下一拍射进星门，从对手身后飞出
          b.xingmen = 8;
          break;
        }
        case 'zhongli': b.zhongli = 1.5; if (p.onGround) { p.onGround = false; p.vy = 1.2; } break;
        // —— 丁丁 ——
        case 'shensuo': { // 拍杆沿身前斜上方越伸越长；再按一次拍头就地击球
          b.shensuo = 9; const e = this.addEnt('pole', p.idx, p.x, p.y + 1.35, 9, { L: 0.45, ph: 0, a: 0.72, sw: 0, used: 0 });
          this.poleHead(p, e);
          break;
        }
        case 'xuanpai': // 双头拍绕身一圈：向网先扫身前，后退先扫身后
          b.xuanpai = 0.65;
          this.addEnt('spin', p.idx, p.x, p.y + 1.25, 0.65, { ph0: Math.PI / 2, w: (back ? 1 : -1) * Math.PI * 2 / 0.6, r: 1.35, used: 0, ref: back ? -1 : 1 });
          break;
        case 'youyou': { // 拍头连着球线甩出去，再按一次拉回
          b.youyou = 9; const e = this.addEnt('yoyo', p.idx, p.x, p.y + 1.5, 9, { dx: back ? p.side : p.dir, d: 0.3, ph: 0, hang: 0, used: 0 });
          this.yoyoHead(p, e);
          break;
        }
        // —— 猴子 ——
        case 'jindou': { // 筋斗云：飞到来球的最高点悬停，等着空中暴扣
          const t = this.cloudTarget(p);
          p.cnt.cloud = { tx: t.x, ty: t.y, t: 1.4, hi: t.hi }; p.onGround = false; p.vy = 0; p.replan = true;
          this.addEnt('afterimg', p.idx, p.x, p.y, 0.5);
          this.proc(p, id, t.hi ? '筋斗云 → 高点' : '筋斗云');
          break;
        }
        case 'dangteng': { // 抓住头顶的藤蔓：单摆
          let w = Math.abs(aim) > 0.3 ? (fwd ? p.dir : p.side) : 0;
          if (!w) { const tx = this.interceptX(p); w = tx != null ? Math.sign(tx - p.x) || p.dir : p.dir; }
          const L = 2.6, ay = 4.9, ax = own(p.side * p.x, 1.4, this.halfOf(p.idx) - 1.0);
          p.cnt.vine = { ax, ay, L, th: Math.asin(clamp((p.x - ax) / L, -0.9, 0.9)), w: w * 2.4 + p.vx / L };
          b.vine = 2.4; p.onGround = false; p.vy = 0; p.cnt.fling = null;
          this.addEnt('vine', p.idx, ax, ay, 2.4);
          break;
        }
        case 'haomao': { // 毫毛小猴：在己方前后巡逻拦球，还会往对面丢香蕉皮
          const old = this.entOf('mini', p.idx); if (old) this.dropEnt(old);
          this.addEnt('mini', p.idx, p.side * (back ? 3.0 : 0.8), 0, 12, { n: 2, ph: back ? Math.PI : 0, throwT: 1.2 + Math.random() * 1.2 });
          break;
        }
        // —— 路先森 ——
        case 'fuzhi': { // Ctrl+C：记下来球的出手速度、角度和落点深度
          const q0 = (s.path && s.path[0]) || [s.x, s.y, s.vx, s.vy];
          const type = { lserve: 'clear', sserve: 'drop', feed: 'clear' }[s.shot] || s.shot || 'clear';
          const land = this.pred ? p.side * this.pred.landX : 3.5;
          p.cnt.clip = { type, speed: Math.max(6, Math.hypot(q0[2], q0[3])), ang: Math.atan2(q0[3], Math.abs(q0[2]) || 1e-6) * 180 / Math.PI,
            depth: clamp(land, 0.9, C.HALF - 0.3) };
          b.clip = 8;
          this.proc(p, id, '已复制：' + (YY.SHOT_NAMES[type] || type));
          break;
        }
        case 'fanghuo': sk.netUp = 4; break;
        case 'bug': this.addEnt('bug', p.idx, o.side * 0.6, 0, 6, { ra: 0 }); this.proc(p, id, 'git push'); break;
        // —— 老陈 ——
        case 'yati': { // 押题：对手只看得到“？”；不按方向时按签到表押对手最常去的区域
          const front = fwd ? 1 : back ? 0 : this.habitFront(o);
          p.cnt.guess = { front, auto: !fwd && !back ? 1 : 0 };
          break;
        }
        case 'yueqiu': { // 预约半场：投影在半场中间等着，对手的球落进来就替你接
          const home = p.side * (fwd ? 1.7 : 4.4);
          this.addEnt('appoint', p.idx, home, 0, 8, { zone: fwd ? 1 : 0, home, tx: home, btn: fwd ? 'drop' : 'clear' });
          break;
        }
        case 'shuangji': { const old = this.entOf('partner', p.idx); if (old) this.dropEnt(old); this.addEnt('partner', p.idx, p.x, 0, 10, { n: 2 }); break; }
        // —— 果哥 ——
        case 'ganggan': b.ganggan = 4; p.cnt.levOn = 1; break;
        case 'jiepan': sk.potato = { o: p.idx, t: 3.0 }; break;
        case 'qiquan': sk.option = { o: p.idx, n: 0 }; this.proc(p, id, '买入期权'); break; // 每回一拍涨一档
        // —— 田楚 ——
        case 'jingxiang': { // 一分为三：近 / 中 / 远，方向键决定真球走哪条
          const H = this.halfOf(o.idx), cur = this.landOf(1), want = [Math.max(1.1, cur - 1.9), Math.min(H - 0.3, cur + 1.9)];
          const ks = [1, this.solveVx(want[0]), this.solveVx(want[1])], pick = fwd ? 1 : back ? 2 : 0, vx0 = s.vx;
          ks.forEach((k, i) => { if (i !== pick) this.addFake(p, s.x, s.y, vx0 * k, s.vy, s.shot); });
          s.vx = vx0 * ks[pick]; s.ver++;
          if (this.pred) this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time, hidden: this.pred.hidden });
          o.fooled = true; o.cnt.fakeT = this.time;
          break;
        }
        case 'meida': { // 虚挥一拍：假回球飞向对手，真球被垫起留在身前
          const tx = o.side * clamp(o.side * o.x > 3.4 ? 1.7 : 5.3, 1.2, this.halfOf(o.idx) - 0.5);
          const vx0 = s.x, vy0 = clamp(s.y, 0.8, 2.6), a = Math.abs(tx) > 3 ? 48 : 20;
          const v = YY.solveSpeed(vx0, vy0, p.dir, a, Math.abs(tx - vx0), this.env), r = a * Math.PI / 180;
          s.vx = p.dir * 0.35; s.vy = 4.4; s.ctl = null;
          p.swing = { t: 0, btn: 'clear', kind: 'side', dur: 0.26, hit: true, prevE: 99, judged: true }; // 虚挥：动作是真的
          this.touchShuttle(p, 'lift', '假拍', id, 0.5, true); // 不弹字：假回球要看起来像真的
          s.selfToss = p.idx; s.tossSkill = id;
          this.addFake(p, vx0, vy0, Math.cos(r) * v * p.dir, Math.sin(r) * v, Math.abs(tx) > 3 ? 'clear' : 'drop');
          o.fooled = true; o.cnt.fakeT = this.time;
          break;
        }
        case 'shuizhong': p.cnt.wob = 1; break; // 过网后起水纹，再按一次（或 0.6 秒后）变轨
        // —— 朱老师 ——
        case 'jiezou': b.jiezou = 10; p.cnt.combo = 3; break; // 接下来三拍自动调动
        case 'biaozhi': this.addEnt('cone', p.idx, o.side * clamp(o.side * o.x + (back ? 1.0 : -1.0), 0.7, this.halfOf(o.idx) - 0.3), 0, 4.5); break;
        case 'tingyixia': // 把球停在拍面上：可以走动、看站位，按击球键再出手
          s.ctl = { k: 'cradle', o: p.idx, t: 1.0 }; s.vx = 0; s.vy = 0; s.ver++;
          b.cradle = 1.0;
          break;
      }
    },

    /** 再按一次：第二段、提前结束或回收。没有可处理的状态时返回 false（会当作新发动） */
    recast(p, id, aim) {
      const s = this.shuttle, b = p.buff, c = s.ctl;
      switch (id) {
        case 'hongxian': if (c && c.k === 'tether' && c.o === p.idx) { this.releaseTether(); return true; } return false;
        case 'yueliang': if (c && c.k === 'orbit' && c.o === p.idx) { this.releaseOrbit(); return true; } return false;
        case 'huichao': if (c && c.k === 'rewind' && c.o === p.idx) { this.releaseRewind(); return true; } return false;
        case 'dangteng': if (p.cnt.vine) { this.releaseVine(p); return true; } return false;
        case 'shuizhong': {
          const r = this.entOf('ripple', p.idx);
          if (r) { this.dropEnt(r); this.wobble(p.idx, aim); return true; }
          if (p.cnt.wob) { this.emit({ type: 'skillFail', p: p.idx, id, label: '过网后才能变轨' }); return true; }
          return false;
        }
        case 'zhongli': if (b.zhongli > 0) { b.zhongli = 0; return true; } return false;
        case 'huiguo': {
          const w = s.wok; if (!w || w.o !== p.idx) return false;
          if (w.used) return true;
          if (!s.live || s.lastHitter !== p.idx || s.ctl || s.netHit) { s.wok = null; return false; }
          if (this.racketGap(this.players[1 - p.idx], s.x, s.y) < 1.6) { this.emit({ type: 'skillFail', p: p.idx, id, label: '来不及收了' }); return true; }
          this.recallWok(p); return true;
        }
        case 'baozi': {
          const bz = s.bun; if (!bz || bz.o !== p.idx) return false;
          if (bz.crack > 0 || bz.def) return true; // 防守包子不拆：接到时自然破开
          const o = this.players[1 - p.idx];
          if (p.side * s.x < 0 && (this.racketGap(o, s.x, s.y) < 2.4 || s.y < 0.9)) { this.emit({ type: 'skillFail', p: p.idx, id, label: '太近了，拆不开' }); return true; }
          bz.crack = 0.3; s.ver++; this.proc(p, id, '裂开了……'); return true;
        }
        case 'shensuo': {
          const e = this.entOf('pole', p.idx); if (!e) return false;
          if (e.ph === 0) this.poleSwing(p, e);
          return true;
        }
        case 'youyou': {
          const e = this.entOf('yoyo', p.idx); if (!e) return false;
          if (e.ph < 2) this.yoyoBack(p, e);
          return true;
        }
        case 'shuangji': {
          const e = this.entOf('partner', p.idx); if (!e) return false;
          const from = p.x; p.x = e.x; e.x = from; p.vx = 0;
          this.emit({ type: 'blink', p: p.idx, from, to: p.x, swap: true });
          return true;
        }
      }
      return false;
    },

    /** 技能触球：球的归属改为 p，重新开始一段飞行（不经过挥拍，但同样必须过网） */
    touchShuttle(p, shotType, name, id, q, quiet) {
      const s = this.shuttle;
      s.lastHitter = p.idx; s.netHit = false; s.crossedNet = false; s.shot = shotType; s.isServe = false;
      s.speed = Math.hypot(s.vx, s.vy); s.hitX = s.x; s.selfToss = -1; s.ver++; s.path = []; s.oppQ = 1;
      s.bun = null; s.wok = null; s.floorBy = null; s.rush = 0; s.hitAt = this.time;
      this.hitCount++;
      this.pred = YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()); this.pred.t0 = this.time; this.pred.hidden = false;
      this.emit({ type: 'hit', p: p.idx, shot: shotType, name, q: q || 0.6, label: name, speed: s.speed, x: s.x, y: s.y, vx: s.vx, vy: s.vy,
        reason: null, save: false, lowSave: false, serve: false, weak: false, skill: quiet ? null : id, device: true });
    },
    /** 装置代替挥拍完成一次回球：按正常球路求解（会过网），记为 p 的击球 */
    deviceReturn(p, btn, q, id, at, big) {
      const s = this.shuttle;
      if (at) { s.x = at.x; s.y = at.y; }
      s.y = Math.max(0.25, s.y); s.ctl = null;
      const shot = this.resolveShot(p, btn, q, false);
      s.vx = shot.vx; s.vy = shot.vy; s.live = true; s.held = false; s.netHit = false;
      if (big) this.hitstop = Math.max(this.hitstop, 0.07); // 装置打中的重击：顿帧 + 震屏
      this.afterHit(p, shot, q, { skill: id, device: true, big: big ? 1 : 0 });
    },
    releaseTether() {
      const s = this.shuttle; s.ctl = null; s.vx = 0; s.vy = 1.3; s.ver++;
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time });
    },
    releaseOrbit() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      const tx = -Math.sin(c.a) * Math.sign(c.w), ty = Math.cos(c.a) * Math.sign(c.w);
      s.ctl = null; s.vx = tx * 10.5; s.vy = ty * 10.5;
      this.afterHit(p, { type: ty > 0.4 ? 'clear' : 'drive' }, 0.7, { skill: 'yueliang', device: true });
      const m = this.entOf('moon', p.idx); if (m) this.dropEnt(m);
    },
    /** 回潮松手：球从当前位置自然下坠，记为她的一次触球 */
    releaseRewind() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      const q = c.path[clamp(c.i, 0, c.path.length - 1)] || [s.x, s.y, 0, 0];
      s.ctl = null; s.y = Math.max(0.3, s.y);
      s.vx = -q[2] * 0.12; s.vy = 0.6;
      this.touchShuttle(p, 'drop', '回潮', 'huichao', 0.6);
      s.crossedNet = p.side * s.x < 0;
      const e = this.entOf('rewind', p.idx); if (e) e.t = Math.min(e.t, 0.5);
      this.proc(p, 'huichao', s.crossedNet ? '放！' : '还没过网……');
    },
    /** 荡藤松手：保持当时的速度飞出去，落地前收不住 */
    releaseVine(p) {
      const c = p.cnt; c.vine = null; p.buff.vine = 0; c.fling = p.vx; p.onGround = false;
      const e = this.entOf('vine', p.idx); if (e) { e.t = Math.min(e.t, 0.35); e.cut = 1; }
      this.proc(p, 'dangteng', '飞！');
    },
    /** 来球在 p 身前合适高度的接球站位（闪现、荡藤用） */
    interceptX(p) {
      const s = this.shuttle, pr = this.pred;
      if (!this.incomingTo(p) || !pr || !pr.pts || s.ctl) return null;
      const el = this.time - (pr.t0 == null ? this.time : pr.t0);
      let pt = null, last = null;
      for (const k of pr.pts) {
        if (p.side * k.x < 0.4 || k.vy >= 0 || k.y > 2.3 || k.y < 1.0) continue;
        last = k; if (k.t >= el + 0.12) { pt = k; break; }
      }
      pt = pt || last;
      return pt ? pt.x - p.dir * 0.65 : pr.landX - p.dir * 0.6;
    },
    /** 筋斗云的目的地：来球第一个够高的点（头顶前方），没有高点就去接球点，没有来球就回中场 */
    cloudTarget(p) {
      const s = this.shuttle, pr = this.pred;
      const lo = C.X_NEAR + 0.2, hi = Math.min(C.X_FAR, this.halfOf(p.idx) + 0.3), fix = (x) => p.side * clamp(p.side * x, lo, hi);
      if (this.incomingTo(p) && pr && pr.pts && !s.ctl) {
        const el = this.time - (pr.t0 == null ? this.time : pr.t0);
        for (const k of pr.pts) {
          if (k.t < el + 0.2 || k.t > el + 1.3 || p.side * k.x < 0.5) continue;
          if (k.y >= 2.55 && k.y <= 4.2) return { x: fix(k.x - p.dir * 0.3), y: clamp(k.y - C.SHOULDER - 0.8, 0.25, 2.3), hi: 1 };
        }
        const ix = this.interceptX(p);
        if (ix != null) return { x: fix(ix), y: 0.35, hi: 0 };
      }
      return { x: fix(p.side * 3), y: 0.8, hi: 0 };
    },
    /** 签到表：对手最近三拍里吊网前多，就押网前 */
    habitFront(o) {
      const reader = this.players[1-o.idx], marks = this.hasPassive(reader,'qiandao') ? this.entsOf('sign',reader.idx).slice(-3) : [];
      const h = marks.length ? marks.map(e=>e.cat) : this.history[o.idx].slice(-3);
      return h.length && h.filter(c => c === 'drop').length * 2 > h.length ? 1 : 0;
    },
    /** 重新预测落点（技能改了球路之后） */
    rePred(hidden) {
      const s = this.shuttle;
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, s.netHit, this.physEnv()), { t0: this.time, hidden: hidden != null ? hidden : this.hintHidden() });
    },
    /** 借网弹射：挂在糖网上 / 红线牵着的球被网绳弹出去，记为冉冉的一拍 */
    sling(p, aim) {
      const s = this.shuttle, c = s.ctl, o = this.players[1 - p.idx], H = this.halfOf(o.idx);
      if (c && c.k === 'stick') { s.x = o.side * 0.12; s.y = C.NET_H + 0.18; }
      s.ctl = null; s.y = Math.max(s.y, 0.8);
      if (p.side * s.x > 0) s.x = p.side * Math.max(0.3, p.side * s.x);
      const kill = aim > 0.3 || (c && c.k === 'stick' && aim > -0.3);
      const tgt = kill ? clamp(o.side * o.x < 2.6 ? 3.4 : 1.3, 1.2, H - 0.5) : H - 0.6;
      if (p.side * s.x < 0) { // 已经在网那边：直接朝落点射出，不用再判过网
        const a = kill ? -18 : 6, v = YY.solveSpeed(s.x, s.y, p.dir, a, tgt - Math.abs(s.x), this.physEnv()), r = a * Math.PI / 180;
        s.vx = Math.cos(r) * v * p.dir; s.vy = Math.sin(r) * v; s.crossedNet = true;
      } else [s.vx, s.vy] = this.launchFrom(s.x, s.y, p.dir, kill ? -12 : 8, tgt, 0.12);
      const over = p.side * s.x < 0;
      this.hitstop = Math.max(this.hitstop, 0.06);
      this.afterHit(p, { type: kill ? 'kill' : 'drive' }, 0.85, { skill: 'jiewang', device: true, big: 1 });
      if (over) s.crossedNet = true; // 从网带另一侧弹出：已经过网
      this.proc(p, 'jiewang', '弹弓！');
    },
    /** 停一下：按下击球键，从拍面上精准出手（落点不给对手看） */
    releaseCradle(p, btn) {
      const s = this.shuttle;
      s.ctl = null; p.buff.cradle = 0;
      s.x = p.x + p.dir * 0.55; s.y = p.y + C.SHOULDER + 0.3;
      if (p.side * s.x < 1.3) s.x = p.side * 1.3; // 贴网太近不好出手：球停在离网 1.3 米处
      p.swing = { t: C.SW_SWEET, btn, kind: 'side', dur: 0.3, hit: true, prevE: 99, judged: true, serve: false, style: btn === 'drop' ? 'net' : btn === 'smash' ? 'drive' : 'lift' };
      const shot = this.resolveShot(p, btn, 1, false); // 手感细腻：没有出手误差
      s.vx = shot.vx; s.vy = shot.vy; s.live = true; s.held = false; s.netHit = false;
      this.afterHit(p, shot, 1, { skill: 'tingyixia' });
      s.hide = true; if (this.pred) this.pred.hidden = true;
      this.proc(p, 'tingyixia', '——走！');
    },
    /** 当前球的横向速度乘 k 后，落点离网多远（不计球网） */
    landOf(k) {
      const s = this.shuttle, hitter = this.players[s.lastHitter];
      return -hitter.side * YY.simulate(s.x, s.y, s.vx * k, s.vy, 6, false, true, this.physEnv()).landX;
    },
    solveVx(want) {
      let lo = 0.3, hi = 2.2;
      for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (this.landOf(mid) < want) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    },
    /** 假球：样子、拖尾、落点提示都和真球一样；下落到 1 米高时碎掉 */
    addFake(p, x, y, vx, vy, kind) {
      const lx = YY.simulate(x, y, vx, vy, 6, false, true, this.env).landX;
      return this.addEnt('fake', p.idx, x, y, 5, { vx, vy, lx, kind: kind || null });
    },
    /** 从 (x, y) 朝 dir 出球：固定角度求速度，过网高度不够就抬角度（地板反弹用） */
    launchFrom(x, y, dir, a0, tgt, margin) {
      const back = -dir * x; let a = a0, v = 0;
      for (let k = 0; k < 12; k++) {
        v = YY.solveSpeed(x, y, dir, a, tgt + back, this.env);
        const r = a * Math.PI / 180, ny = YY.netClear(x, y, v * Math.cos(r) * dir, v * Math.sin(r), this.env);
        if (ny >= C.NET_CLEAR + margin || a >= 76) break;
        a = Math.min(76, a + 4);
      }
      const r = a * Math.PI / 180;
      return [v * Math.cos(r) * dir, v * Math.sin(r)];
    },
    /** 地板开球：球砸到反弹点，获得一次豁免后弹向对面 */
    floorBounce() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      s.ctl = null; s.x = c.x1; s.y = 0.12;
      const [a0, tgt, margin] = c.mode > 0 ? [14, 3.3, 0.15] : c.mode < 0 ? [58, 5.9, 1.3] : [34, 4.3, 0.45];
      [s.vx, s.vy] = this.launchFrom(s.x, s.y, p.dir, a0, tgt, margin);
      s.speed = Math.hypot(s.vx, s.vy); s.floorBy = p.idx; s.crossedNet = false; s.netHit = false; s.ver++;
      this.hitCount++; // 对手要按反弹后的球路重新判断
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time });
      this.addEnt('splash', p.idx, s.x, 0.15, 0.5);
      this.addEnt('quake', p.idx, s.x, 0, 1.6, { v: p.dir * 10, hit: 0 }); // 震波沿地面冲向对面
      this.hitstop = Math.max(this.hitstop, 0.06);
      this.emit({ type: 'quake', p: p.idx, x: s.x });
      this.proc(p, 'diban', c.mode > 0 ? '贴地突袭！' : c.mode < 0 ? '弹高了！' : '弹！');
    },
    /** 回锅再炒：沿弧线折返己方，落到王瑞头顶前方，等他自己再打一拍 */
    recallWok(p) {
      const s = this.shuttle; s.wok.used = 1;
      const ex = p.side * clamp(p.side * p.x - 0.4, 1.4, this.halfOf(p.idx) - 0.6), ey = 2.7;
      const top = Math.max(s.y, ey) + 1.5, P = [[s.x, s.y], [(s.x + ex) / 2, top], [ex, ey]];
      const T = clamp(Math.abs(s.x - ex) / 6, 0.55, 1.0);
      s.ctl = { k: 'wok', o: p.idx, P, f: 0, T }; s.ver++;
      this.addEnt('wokArc', p.idx, s.x, s.y, T + 0.2, { pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map(u => bez(P, u)) });
      this.proc(p, 'huiguo', '收回来！');
    },
    releaseWok() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      s.ctl = null; s.wok = null; s.vx = p.side * 0.5; s.vy = 0.6; s.ver++;
      s.selfToss = p.idx; s.tossSkill = 'huiguo'; s.crossedNet = false; s.netHit = false;
      this.hitCount++;
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time });
    },
    /** 球拍装置能否碰到这只球（对手打来的、在己方这边、没被控住） */
    devHit(p) {
      const s = this.shuttle;
      return s.live && !s.ctl && !s.held && !s.netHit && s.lastHitter !== p.idx && p.side * s.x > 0.05;
    },
    poleHead(p, e) {
      e.x = p.x + p.dir * (0.25 + e.L * Math.cos(e.a)); e.y = p.y + 1.35 + e.L * Math.sin(e.a);
    },
    poleSwing(p, e) { e.ph = 1; e.sw = 0.14; this.poleTry(p, e); },
    /** 拍头碰到球：伸长途中自动出手（半径更大），挥出去的那一下也能打 */
    poleTry(p, e) {
      const s = this.shuttle;
      if (e.used || !this.devHit(p) || dist(s.x, s.y, e.x, e.y) > (e.ph === 0 ? 0.8 : 0.75)) return;
      if (e.ph === 0) e.ph = 1;
      e.used = 1; e.sw = Math.min(e.sw || 0.05, 0.05);
      const smash = e.y >= 1.9 && s.vy < 1.5;
      this.deviceReturn(p, smash ? 'smash' : 'clear', 0.88, 'shensuo', null, true);
      this.proc(p, 'shensuo', smash ? '长拍暴扣！' : '长拍够到了！');
    },
    yoyoHead(p, e) {
      let x = p.x + e.dx * e.d;
      x = p.side * clamp(p.side * x, 0.25, this.halfOf(p.idx) + 0.6);
      e.x = x; e.y = p.y + 1.5 + 0.35 * Math.sin(Math.PI * clamp(e.d / 4.2, 0, 1));
    },
    yoyoBack(p, e) { if(e.ph===2)return; e.ph = 2; this.startRecall(p, e.dx === p.dir ? 1 : -1, e); },
    /** 机械回收：收招时反向移动，球拍瞬间收回并返还能量 */
    startRecall(p, ref, e) {
      if (!this.hasPassive(p, 'jixie')) return;
      if (e?.recallStarted) return;
      if(e)e.recallStarted=1;
      p.cnt.recall = { t: 0.45, ref, done: 0, e: e ? e.id : 0, kind:e?.k||'spin' };
    },
    /** 越折腾，越来劲：完成一次特殊操作，每拍最多一次 */
    zheteng(p, label) {
      if (!this.hasPassive(p, 'zheteng') || p.cnt.ztAt === this.hitCount) return;
      p.cnt.ztAt = this.hitCount; this.gainEnergy(p, 6); this.proc(p, 'zheteng', label + ' +6');
    },

    // ---------- 选手 ----------
    skMove(p, mv, dt) {
      const b = p.buff, M = this.mods(p), c = p.cnt;
      if (c.vine) return 0; // 藤上：方向键用来荡
      if (c.fling != null && !p.onGround) { p.drive = c.fling; return 0; } // 松手飞出去：落地前收不住
      if (M.fix) { p.vx = 0; return 0; }
      if (b.prone > 0) { p.vx *= 0.8; return 0; }
      if (b.dive > 0) { p.drive = p.cnt.diveW * 7.2; return 0; }
      if (c.cloud) return 0; // 驾云：云带着走
      if (b.knock > 0) { p.drive = (c.kbV || 0) * clamp(b.knock / 0.32, 0.3, 1); return 0; } // 疾风球太重：被击退
      if (b.slip > 0) { p.drive = (c.slipV || 0) * clamp(b.slip / 0.5, 0.2, 1); return 0; } // 香蕉皮：滑出去
      for (const e of this.ents) {
        if (e.k !== 'wave' || !p.onGround || Math.abs(p.x - e.x) > 0.6) continue;
        p.push += e.v * 0.75; // 潮来：站在地上被冲走（潮头经过时冲出约两米）
        if (e.o !== p.idx && e.wet && !e.wet[p.idx]) { e.wet[p.idx] = 1; b.soaked = 2.2; this.proc(p, 'chaolai', '湿身 · 减速'); }
      }
      return mv;
    },
    skLanded(p) {
      p.cnt.airJ = 0; p.cnt.fling = null;
      if (p.cnt.diving) { p.y = 0; }
      // 跳起来落下踩扁 Bug
      for (const e of this.entsOf('bug')) if (e.o !== p.idx && Math.abs(e.x - p.x) < 0.45) { this.dropEnt(e); this.addEnt('splash', e.o, e.x, 0.15, 0.5); this.proc(p, 'bug', '踩扁了 Bug'); }
    },
    skPlayer(p, dt) {
      const b = p.buff, c = p.cnt;
      p.hist.push({ t: this.time, x: p.x }); while (p.hist.length && p.hist[0].t < this.time - 1.1) p.hist.shift();
      p.still = p.onGround && Math.abs(p.vx) < 0.15 ? p.still + dt : 0;
      // 标志桶：在地上跑不过去，起跳才能越过
      for (const e of this.ents) {
        if (e.k !== 'cone' || e.o === p.idx || p.y > 0.35) continue;
        const pv = c.px != null ? c.px : p.x;
        if (Math.abs(pv - p.x) > 0.6) continue; // 闪现、换位之类的瞬移不算跑过去
        if ((pv - e.x) * (p.x - e.x) < 0 || Math.abs(p.x - e.x) < 0.22) {
          const sg = Math.sign(pv - e.x) || Math.sign(p.x - e.x) || p.dir;
          p.x = e.x + sg * 0.23; p.vx = 0; p.drive = null;
          if (!e.bump || this.time - e.bump > 0.8) { e.bump = this.time; this.proc(p, 'biaozhi', '被标志桶挡住'); }
        }
      }
      c.px = p.x;
      if (!this.skillsOn || !p.kit) return;
      const live = this.phase === 'rally' || this.phase === 'serve';
      // 鱼跃结束：碰到球很快起身，扑空就趴一会儿
      if (c.diving && !(b.dive > 0)) { c.diving = 0; b.prone = c.diveHit ? 0.4 : 0.95; p.vx *= 0.3; if (!c.diveHit) this.emit({ type: 'whiff', p: p.idx, label: '扑空' }); }
      if (b.dive > 0 && !c.diveHit) this.diveCatch(p);
      // 机械回收：收招时反向移动，球拍瞬间收回、返还能量（每次技能一次）
      if (c.recall) {
        const r = c.recall; r.t -= dt;
        const e = this.ents.find(q=>q.id===r.e && q.o===p.idx);
        const recovering = e ? e.ph===2 : r.kind==='spin' && b.shoushi>0;
        if (r.t>0 && recovering && !r.done && clamp(this.inputs[p.idx].move, -1, 1) * r.ref < -0.3) {
          r.done = 1; this.gainEnergy(p, 6); this.proc(p, 'jixie', '回收 +6');
          if(e){this.dropEnt(e);b[e.k==='pole'?'shensuo':'youyou']=0;}
          b.shoushi = 0;
        }
        if (r.t <= 0 || !recovering) c.recall = null;
      }
      // 荡藤：单摆，顺着摆动方向按方向键越荡越高
      if (c.vine) {
        if (!(b.vine > 0)) this.releaseVine(p);
        else {
          const v = c.vine, mv = clamp(this.inputs[p.idx].move, -1, 1) * p.dir;
          let a = -(C.G / v.L) * Math.sin(v.th);
          if (Math.abs(mv) > 0.3 && Math.sign(mv) === Math.sign(v.w)) a += 1.8 * Math.sign(v.w);
          v.w += a * dt; v.th = clamp(v.th + v.w * dt, -1.3, 1.3);
          let hx = v.ax + v.L * Math.sin(v.th);
          const lo = C.X_NEAR + 0.1, hi = Math.min(C.X_FAR, this.halfOf(p.idx) + 0.4);
          if (p.side * hx < lo || p.side * hx > hi) { hx = p.side * clamp(p.side * hx, lo, hi); v.th = Math.asin(clamp((hx - v.ax) / v.L, -1, 1)); v.w *= -0.3; }
          p.x = hx; p.y = Math.max(0.3, v.ay - v.L * Math.cos(v.th) - 1.9);
          p.vx = v.L * v.w * Math.cos(v.th); p.vy = v.L * v.w * Math.sin(v.th); p.onGround = false;
        }
      }
      // 筋斗云：飞向目的地后悬停，时间到或打完这一拍就散
      if (c.cloud) {
        const cl = c.cloud; cl.t -= dt;
        const dx = cl.tx - p.x, dy = cl.ty - p.y, d = Math.hypot(dx, dy), step = Math.min(d, 11 * dt);
        const nx = d > 1e-6 ? p.x + dx / d * step : p.x, ny = d > 1e-6 ? p.y + dy / d * step : p.y;
        p.vx = (nx - p.x) / dt; p.vy = 0; p.x = nx; p.y = Math.max(0.05, ny); p.onGround = false;
        if (cl.t <= 0 || this.phase !== 'rally') { c.cloud = null; p.vy = -0.5; }
      }
      // 加杠杆：4 秒内没打出杀球 / 平抽就爆仓
      if (c.levOn && !(b.ganggan > 0)) { c.levOn = 0; b.margin = 0.6; this.proc(p, 'ganggan', '爆仓！'); }
      if (b.zhongli > 0 && p.onGround) { p.onGround = false; p.vy = 0.8; }
      if (b.tripped > 0 && p.onGround && b.tripped < 0.2) b.tripped = 0;
      // 对手的香蕉皮、Bug：只在地上才会中招
      if (this.phase === 'rally' && p.onGround) for (const e of this.ents) {
        if (e.o === p.idx || Math.abs(e.x - p.x) > (e.k === 'bug' ? 0.35 : 0.3)) continue;
        if (e.k === 'peel' && !(e.fly > 0) && Math.abs(p.vx) > 1.4 && !(b.slip > 0)) {
          b.slip = 0.5; c.slipV = p.vx * 1.35; this.dropEnt(e); p.swing = null;
          this.proc(p, 'haomao', '踩到香蕉皮！'); this.emit({ type: 'slip', p: p.idx }); break;
        }
        if (e.k === 'bug') { this.dropEnt(e); b.bugged = 1.6; this.proc(p, 'bug', 'BUG 发作 · 卡顿'); break; }
      }
      // 被动
      for (const e of this.ents) {
        if (e.o !== p.idx || Math.abs(e.x - p.x) > 0.45 || !p.onGround) continue;
        if (e.k === 'drop') { this.dropEnt(e); p.stamina = Math.min(C.STAM_MAX, p.stamina + 12); this.proc(p, 'dishui', '+12 体力'); break; }
        if (e.k === 'foot' && e.n >= 1) { this.dropEnt(e); this.gainEnergy(p, 15); this.proc(p, 'yihan', '补上了 +15 能量'); break; }
        if (e.k === 'coin' && !e.got) { e.got = 1; this.proc(p, 'jihui', '捡到机会'); }
      }
      // 影子慢半拍：急停 / 转向时留下残影
      c.shCd = (c.shCd || 0) - dt;
      if(Math.abs(p.vx)>3 && (!c.shadowV || Math.sign(c.shadowV)===Math.sign(p.vx))) c.shadowV=p.vx;
      if (this.hasPassive(p, 'canying') && this.phase==='rally' && c.shCd <= 0 && Math.abs(c.shadowV || 0) > 3 && (Math.sign(p.vx) !== Math.sign(c.shadowV) || Math.abs(p.vx) < 0.8)) {
        this.addEnt('shadow', p.idx, p.x, p.y, 0.55, { v: c.shadowV }); c.shCd = 0.5; c.shadowV=0;
      }
      c.pvx = p.vx;
    },
    /** 鱼跃：球拍贴地划过，碰到低球就挑起来 */
    diveCatch(p) {
      const s = this.shuttle, rx = p.x + p.cnt.diveW * 0.95;
      if (!this.incomingTo(p) || s.ctl || s.y > 1.1 || Math.abs(s.x - rx) > 0.65 || p.side * s.x < 0.1) return;
      p.cnt.diveHit = 1;
      this.deviceReturn(p, 'clear', 0.7, 'yuyue', null, true);
      this.shuttle.plunge = p.idx; // 过网急坠
    },
    /** 此刻按下击球键是否被技能状态挡住；牵引中的球直接挥拍等于松手出球 */
    skSwingBlocked(p, btn, M) {
      const c = this.shuttle.ctl;
      if (c && c.k === 'tether' && c.o === p.idx) { this.releaseTether(); return false; }
      if (c && c.k === 'cradle' && c.o === p.idx) { this.releaseCradle(p, btn); return true; } // 持球中：这一下就是出手
      return !!M.noSwing;
    },
    /** 错误日志：记下挥空的原因 */
    skWhiff(p, approaching, dy) {
      if (!this.hasPassive(p, 'rizhi')) return;
      const s = this.shuttle, label = dy > C.ARM + 0.25 ? '高度不够' : approaching ? '早了' : '球已过身';
      p.cnt.log = { cat: YY.SHOT_CAT[s.shot] || s.shot, label };
      this.proc(p, 'rizhi', '记录：' + label);
    },

    // ---------- 每帧：装置与标记 ----------
    skStep(dt) {
      const s = this.shuttle, sk = this.sk, rally = this.phase === 'rally';
      if (sk.netUp > 0 && rally) sk.netUp -= dt; // 防火墙：回合间暂停
      // 鱼跃救起的球：一过网就急坠
      if (s.plunge != null && s.live && !s.ctl) {
        if (s.lastHitter !== s.plunge || s.netHit) s.plunge = null;
        else if (s.crossedNet) {
          s.vx *= 0.32; s.vy = Math.min(s.vy, 0) - 3.2; s.plunge = null; s.ver++;
          this.rePred(); this.addEnt('gust', s.lastHitter, s.x, s.y, 0.5, { push: 0 });
          this.proc(s.lastHitter, 'yuyue', '急坠！');
        }
      }
      if (s.live && !s.ctl && !s.held) { (s.path = s.path || []).push([s.x, s.y, s.vx, s.vy]); if (s.path.length > 480) s.path.shift(); }
      for (const p of this.players) {
        // 水中月：球一过网就起水纹，0.6 秒后（或再按一次）变轨
        if (p.cnt.wob && s.live && s.lastHitter === p.idx && s.crossedNet && !s.netHit && !s.ctl && !this.entOf('ripple', p.idx)) this.addEnt('ripple', p.idx, s.x, s.y, 0.6);
        if (p.cnt.wob && (!s.live || s.lastHitter !== p.idx || s.netHit)) { p.cnt.wob = 0; const r = this.entOf('ripple', p.idx); if (r) this.dropEnt(r); }
      }
      // 王瑞的球：地板球弹过网、肉包裂开、回旋失效
      if (!s.live) { s.bun = null; s.wok = null; s.floorBy = null; }
      if (s.rush > 0) s.rush -= dt;
      if (s.floorBy != null && s.crossedNet && !s.netHit) { this.zheteng(this.players[s.floorBy], '地板球过网'); s.floorBy = null; }
      if (s.bun && s.bun.crack > 0) {
        s.bun.crack -= dt;
        if (s.bun.crack <= 0) {
          const p = this.players[s.bun.o]; s.bun = null; s.rush = 0.6; s.ver++;
          this.addEnt('crumbs', p.idx, s.x, s.y, 0.7);
          this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, s.netHit, this.physEnv()), { t0: this.time });
          this.proc(p, 'baozi', '拆包！');
          this.zheteng(p, '拆包');
        }
      }
      // 谁接盘：倒计时归零时球在谁的半场，谁被套牢
      if (sk.potato && s.live && this.phase === 'rally') {
        sk.potato.t -= dt;
        if (sk.potato.t <= 0) {
          const owner = this.players[sk.potato.o], v = this.players.find(q => q.side * s.x > 0) || this.players[1 - s.lastHitter];
          sk.potato = null;
          v.buff.taolao = 2.0; this.spend(v, 12, true);
          const lost = Math.min(15, v.energy || 0); v.energy -= lost;
          if (v !== owner) this.gainEnergy(owner, lost);
          this.addEnt('coins', owner.idx, s.x, s.y, 0.9);
          this.proc(v, 'jiepan', v === owner ? '自己接盘了……' : '被套牢！');
        }
      }
      // 蝴蝶结：她的网前球一过网，网带上多一个结
      if (s.bowBy != null && s.live && s.crossedNet && !s.netHit) {
        const bows = this.entsOf('bow');
        if (bows.length >= 2) this.dropEnt(bows[0]);
        this.addEnt('bow', s.bowBy, 0, C.NET_H, 99, { z: (Math.random() - 0.5) * 3 }); s.bowBy = null;
      }
      for (let i = this.ents.length - 1; i >= 0; i--) {
        const e = this.ents[i]; if (!e) continue;
        e.age += dt; if (!PERSIST[e.k] || rally) e.t -= dt; // 持续性装置：回合之间暂停倒计时
        const p = this.players[e.o];
        switch (e.k) {
          case 'wave': {
            e.x += e.v * dt; if (Math.abs(e.x) > C.HALF + 1 && Math.sign(e.x) === Math.sign(e.v)) e.t = 0;
            // 潮头托起一只贴地的低球
            if (e.lift && s.live && !s.ctl && !s.held && s.y < 0.6 && s.vy < 0 && Math.abs(s.x - e.x) < 0.5) {
              e.lift = 0; s.vy = 4.2; s.vx *= 0.5; s.ver++;
              this.addEnt('splash', e.o, s.x, 0.3, 0.6);
              this.proc(e.o, 'chaolai', '浪花托球！');
              if (this.pred) this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, s.netHit, this.physEnv()), { t0: this.time });
            }
            break;
          }
          case 'shadow': e.x += e.v * dt * 0.7; break;
          case 'appoint': this.appointStep(e, p, dt); break;
          case 'partner': if (e.n <= 0) e.t = Math.min(e.t, 0.4); break;
          case 'peel': if (e.fly > 0) { e.fly -= dt; e.y = Math.max(0, Math.sin(clamp(e.fly / 0.55, 0, 1) * Math.PI) * 1.6); } else e.y = 0; break;
          case 'bug': if (rally) this.bugStep(e, dt); break;
          case 'quake': { // 地板开球的震波：沿地面跑过对面，踩在地上的人被定住
            e.x += e.v * dt;
            const o = this.players[1 - e.o];
            if (!e.hit && o.onGround && Math.abs(o.x - e.x) < 0.5) { e.hit = 1; o.buff.stun = 0.5; this.proc(o, 'diban', '震麻了！'); }
            if (Math.abs(e.x) > C.HALF + 0.5) e.t = 0;
            break;
          }
          case 'pole': { // 伸缩长拍：伸长 → 拍头击球 → 缩回
            if (e.ph === 0) { e.L = Math.min(3.4, e.L + 3.0 * dt); this.poleHead(p, e); this.poleTry(p, e); if (e.ph === 0 && e.age > 2.0) this.poleSwing(p, e); }
            else if (e.ph === 1) { this.poleHead(p, e); this.poleTry(p, e); e.sw -= dt; if (e.sw <= 0) { e.ph = 2; this.startRecall(p, 1, e); } }
            else { e.L -= (e.fast ? 30 : 6) * dt; this.poleHead(p, e); if (e.L <= 0.3) { e.t = 0; p.buff.shensuo = 0; break; } }
            e.t = Math.max(e.t, 0.1); p.buff.shensuo = Math.max(p.buff.shensuo, 0.1);
            break;
          }
          case 'spin': { // 双头旋拍：两只拍头绕身转一圈，碰到球的那一头决定挑还是压
            e.x = p.x; e.y = p.y + 1.25;
            if (!e.used && this.devHit(p)) for (let k = 0; k < 2; k++) {
              const ph = e.ph0 + e.w * e.age + k * Math.PI, hx = p.x + p.dir * e.r * Math.cos(ph), hy = e.y + e.r * Math.sin(ph);
              if (dist(s.x, s.y, hx, hy) > 0.75) continue;
              const rising = e.w * Math.cos(ph) > 0;
              e.used = 1; e.hit = { k, rising };
              this.deviceReturn(p, rising ? 'clear' : s.y > 1.4 ? 'smash' : 'drop', 0.9, 'xuanpai', null, true);
              this.proc(p, 'xuanpai', rising ? '挑！' : '压！');
              break;
            }
            if (e.t <= 0) { p.buff.xuanpai = 0; p.buff.shoushi = 0.4; this.startRecall(p, e.ref, null); }
            break;
          }
          case 'yoyo': { // 悠悠球拍：飞出 → 停一下 → 收回；途中碰到球就回击
            if (e.ph === 0) { e.d += 11 * dt; if (e.d >= 4.2) { e.d = 4.2; e.ph = 1; } }
            else if (e.ph === 1) { e.hang += dt; if (e.hang > 0.9) this.yoyoBack(p, e); } // 甩到头悬停一会儿：守住那片空间
            else { e.d -= (e.fast ? 40 : 13) * dt; if (e.d <= 0.3) { e.t = 0; p.buff.youyou = 0; break; } }
            this.yoyoHead(p, e);
            if (!e.used && this.devHit(p) && dist(s.x, s.y, e.x, e.y) < 0.85) {
              e.used = 1; this.deviceReturn(p, e.y > 2.1 && s.vy < 0.5 ? 'smash' : 'clear', 0.85, 'youyou', null, true);
              this.proc(p, 'youyou', '悠悠回击！');
              if (e.ph < 2) this.yoyoBack(p, e);
            }
            e.t = Math.max(e.t, 0.1); p.buff.youyou = Math.max(p.buff.youyou, 0.1);
            break;
          }
          case 'fake': {
            const f = { x: e.x, y: e.y, vx: e.vx, vy: e.vy, netHit: true };
            const r = YY.stepShuttle(f, dt, this.env);
            e.x = f.x; e.y = f.y; e.vx = f.vx; e.vy = f.vy;
            if (r === 'floor' || (e.vy < 0 && e.y < 1.0)) { e.t = 0; this.addEnt('splash', e.o, e.x, Math.max(0.2, e.y), 0.6); } // 碎成水花
            break;
          }
          case 'ripple': if (s.live) { e.x = s.x; e.y = s.y; } if (e.t <= 0 && s.live && s.lastHitter === e.o) this.wobble(e.o); break;
          case 'mini': this.miniStep(e, p, dt, rally); break;
        }
        if (e.t <= 0) this.dropEnt(e);
      }
    },
    /** 预约击球：对手出手后，球会落进预约的半场就滑到接球点，球到拍前自动回击 */
    appointStep(e, p, dt) {
      const s = this.shuttle;
      if (!e.armed) { e.x += clamp(e.home - e.x, -4 * dt, 4 * dt); return; }
      e.x += clamp(e.tx - e.x, -9 * dt, 9 * dt);
      if (!s.live || s.ctl || s.lastHitter === e.o || s.netHit) { e.armed = 0; return; }
      const hx = e.x + p.dir * 0.6, hy = C.SHOULDER + 0.25;
      if (p.side * s.x > 0.1 && dist(s.x, s.y, hx, hy) < 0.8) {
        e.armed = 0; e.t = Math.min(e.t, 0.35); e.go = 1;
        this.addEnt('appointGo', e.o, e.x, 0, 0.35);
        this.deviceReturn(p, s.y > 2.3 ? 'smash' : e.btn, 0.85, 'yueqiu', null, true);
      }
    },
    /** 毫毛小猴：前后巡逻；隔一会儿往对面丢一块香蕉皮 */
    miniStep(e, p, dt, rally) {
      if (!rally) return;
      const H = this.halfOf(p.idx);
      e.ph = (e.ph || 0) + dt * Math.PI * 2 / 3.4;
      if (!(e.hop > 0)) e.x = p.side * (0.8 + Math.min(2.4, H - 1.2) * (0.5 - 0.5 * Math.cos(e.ph)));
      if (e.hop > 0) e.hop -= dt;
      e.throwT -= dt;
      if (e.throwT <= 0 && e.n > 0) {
        e.throwT = 2.6 + Math.random() * 1.8;
        const o = this.players[1 - p.idx], Ho = this.halfOf(o.idx);
        if (this.entsOf('peel', p.idx).length < 2) {
          const tx = o.side * clamp(o.side * o.x + (Math.random() - 0.5) * 2.4, 0.9, Ho - 0.4);
          this.addEnt('peel', p.idx, tx, 1.6, 9, { fly: 0.55, x0: e.x });
          this.proc(p, 'haomao', '香蕉皮！');
        }
      }
    },
    /** Bug：贴地爬向对手；2 秒没被踩扁就复制一只（最多 3 只） */
    bugStep(e, dt) {
      const o = this.players[1 - e.o];
      e.ra += dt;
      e.x += clamp(o.x - e.x, -2.6 * dt, 2.6 * dt);
      e.x = o.side * Math.max(0.3, o.side * e.x);
      if (e.ra > 2 && !e.split && this.entsOf('bug', e.o).length < 3) {
        e.split = 1;
        const away = o.x > e.x ? -1 : 1, nx = e.x + away * 0.9; // 复制体落在本体身后，绕着对手两侧包抄
        this.addEnt('bug', e.o, o.side * clamp(o.side * nx, 0.3, 6.4), 0, Math.min(5, e.t + 1), { ra: 0, split: 1 });
        this.proc(e.o, 'bug', 'Ctrl+V：Bug ×2');
      }
    },
    /** 水中月：横向变轨，落点留下虚影 */
    wobble(o, aim) {
      const s = this.shuttle, opp = this.players[1 - o];
      const cur = this.landOf(1), H = this.halfOf(opp.idx);
      if (aim == null) aim = clamp(this.inputs[o].move, -1, 1);
      const short = aim > 0.3 ? true : aim < -0.3 ? false : cur > 3.6;
      const want = short ? Math.max(1.3, cur - 2.3) : Math.min(H - 0.4, cur + 2.4);
      this.players[o].cnt.wob = 0;
      this.addEnt('ghost', o, opp.side * cur, 0, 1.6);
      s.vx *= this.solveVx(want); s.ver++;
      opp.fooled = true;
      if (this.pred) this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time, hidden: this.pred.hidden });
      this.proc(o, 'shuizhong', '变轨！');
    },

    /** 球与装置的碰撞（反射板、挡板、风口、月亮、星门、卧推、挂网、弹线）。返回 true 表示这一帧球被装置接管 */
    skShuttle(previous, r) {
      const s = this.shuttle;
      if (!previous || !this.ents.length && !this.players.some(p => p.buff.tangqiu > 0 || p.buff.jiewang > 0)) return false;
      const px = previous.x, py = previous.y;
      for (const p of this.players) {
        const b = p.buff;
        // 糖球挂网：经过网带附近的球被粘住
        if (b.tangqiu > 0 && !s.netHit && Math.abs(s.x) < 0.35 && s.y > C.NET_H - 0.05 && s.y < C.NET_H + 0.6) {
          b.tangqiu = 0;
          const hitSide = this.players[s.lastHitter] ? this.players[s.lastHitter].side : -p.side;
          const side = this.inputs[p.idx].move < -0.3 ? p.side : -hitSide;
          s.ctl = { k: 'stick', o: p.idx, t: 1.0, side }; s.x = 0; s.y = C.NET_H + 0.1; s.vx = 0; s.vy = 0; s.ver++;
          this.proc(p, 'tangqiu', '粘住了！');
          return true;
        }
        // 把网借我一下：贴网过来的球被网绳弹一下——她的往下压，对手的往上弹
        if (b.jiewang > 0 && !s.netHit && !s.ctl && (px < 0) !== (s.x < 0) && s.y < C.NET_H + 0.55) {
          const mine = s.lastHitter === p.idx, d = Math.sign(s.x) || 1;
          if (mine) { s.vx = d * Math.max(5.5, Math.abs(s.vx)); s.vy = Math.min(s.vy, 0) - 3.4; this.proc(p, 'jiewang', '弹网下压！'); }
          else { s.vx = d * 1.5; s.vy = 6.4; this.proc(p, 'jiewang', '网把球弹高了'); }
          s.ver++; this.rePred(); this.addEnt('netTwang', p.idx, 0, C.NET_H, 0.5);
          if ((p.cnt.slings = (p.cnt.slings || 1) - 1) <= 0) b.jiewang = 0;
          return false;
        }
      }
      for (const e of this.ents) {
        const p = this.players[e.o];
        switch (e.k) {
          case 'board': {
            const tx = -e.ny * 0.6, ty = e.nx * 0.6;
            const t = segHit(px, py, s.x, s.y, e.x - tx, e.y - ty, e.x + tx, e.y + ty);
            if (t == null) break;
            const dot = s.vx * e.nx + s.vy * e.ny;
            if (dot >= 0) break; // 从背面穿过不反射
            s.x = px + (s.x - px) * t + e.nx * 0.04; s.y = py + (s.y - py) * t + e.ny * 0.04;
            let vx = (s.vx - 2 * dot * e.nx) * 0.88, vy = (s.vy - 2 * dot * e.ny) * 0.88;
            const sp = Math.hypot(vx, vy); if (sp < 9) { vx *= 9 / sp; vy *= 9 / sp; }
            s.vx = vx; s.vy = vy; this.dropEnt(e);
            this.afterHit(p, { type: 'drive' }, 0.65, { skill: 'fanshe', device: true });
            this.addEnt('shards', e.o, s.x, s.y, 0.6);
            return true;
          }
          case 'wind': {
            if ((px - e.x) * (s.x - e.x) <= 0 && px !== s.x && s.y < 6) {
              s.vx += e.push; s.ver++; this.dropEnt(e);
              this.addEnt('gust', e.o, e.x, s.y, 0.5, { push: e.push });
              this.proc(e.o, 'fengkou', '起风了');
              if (this.pred) this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time, hidden: this.pred.hidden });
              return false;
            }
            break;
          }
          case 'moon': {
            if (e.used || s.ctl || dist(s.x, s.y, e.x, e.y) > 0.75) break;
            const a = Math.atan2(s.y - e.y, s.x - e.x), cr = (s.x - e.x) * s.vy - (s.y - e.y) * s.vx;
            e.used = 1; e.t = 3;
            s.ctl = { k: 'orbit', o: e.o, cx: e.x, cy: e.y, r: Math.max(0.45, dist(s.x, s.y, e.x, e.y)), a, w: (cr >= 0 ? 1 : -1) * 5.5, t: 2.2 };
            s.vx = 0; s.vy = 0; s.ver++;
            this.proc(e.o, 'yueliang', '月亮抓住了球');
            return true;
          }
          case 'gate': { // 星门：她的球射进入口，从对手身后的出口朝他够不着的地方飞出
            if (e.pair || e.used || e.age < 0.04 || s.lastHitter !== e.o || s.ctl || dist(s.x, s.y, e.x, e.y) > 0.6) break;
            const other = this.ents.find(g => g.k === 'gate' && g.o === e.o && g.pair === 1);
            if (!other) break;
            const o = this.players[1 - e.o], wd = o.side * Math.sign(other.L - Math.abs(other.x)) || o.dir;
            const v = YY.solveSpeed(other.x, other.y, wd, other.a, Math.abs(other.L - Math.abs(other.x)), this.physEnv()), r = other.a * Math.PI / 180;
            s.x = other.x; s.y = other.y; s.vx = Math.cos(r) * v * wd; s.vy = Math.sin(r) * v; s.ver++;
            s.crossedNet = true; s.netHit = false;
            e.t = Math.min(e.t, 0.4); other.t = Math.min(other.t, 0.6); e.used = other.used = 1;
            this.addEnt('gateFlash', e.o, other.x, other.y, 0.5); this.addEnt('gateFlash', e.o, e.x, e.y, 0.5);
            this.proc(e.o, 'xingmen', '星门穿越！'); o.fooled = true; o.replan = true;
            this.rePred();
            return true;
          }
          case 'partner': { // 双机热备：搭档原地替你接两次球（你自己离得更近就让给你）
            if (!(e.n > 0) || s.lastHitter === e.o || s.ctl || s.netHit || !s.crossedNet || p.side * s.x < 0.1) break;
            const hx = e.x + p.dir * 0.6;
            if (Math.abs(s.x - hx) > 0.55 || s.y < 0.35 || s.y > 2.5 || this.racketGap(p, s.x, s.y) < dist(s.x, s.y, hx, C.SHOULDER)) break;
            e.n--; e.swingT = 0.3;
            this.deviceReturn(p, s.y > 2.2 ? 'smash' : 'clear', 0.72, 'shuangji', { x: s.x, y: s.y });
            return true;
          }
          case 'mini': { // 毫毛小猴：球从它身边飞过就跳起来拦，回出去的“猴毛球”藏起落点
            if (!(e.n > 0) || e.hop > 0 || s.lastHitter === e.o || s.ctl || s.netHit || !s.crossedNet || p.side * s.x < 0.1) break;
            if (!((px - e.x) * (s.x - e.x) <= 0 || Math.abs(s.x - e.x) < 0.3) || s.y < 0.2 || s.y > 2.4) break;
            e.n--; e.hop = 0.6;
            const kill = s.y > 1.1 && p.side * e.x < 1.9;
            this.deviceReturn(p, kill ? 'smash' : 'clear', 0.78, 'haomao', { x: e.x, y: Math.max(kill ? C.NET_H + 0.45 : 1.6, s.y) }, true);
            s.hide = true; if (this.pred) this.pred.hidden = true; s.monkey = 1;
            this.proc(p, 'haomao', '猴毛球：看不到落点');
            if (e.n <= 0) e.t = Math.min(e.t, 0.8);
            return true;
          }
        }
      }
      return false;
    },
    /** 球刚撞网：借网弹弓、蝴蝶结。返回 true 表示球被救起，不算撞网 */
    skNet(previous) {
      const s = this.shuttle, d = Math.sign(previous ? previous.vx : 0) || 1;
      const sling = this.players.find(p => p.buff.jiewang > 0);
      if (sling) { // 撞网也算借网：她的球被弹过去往下压，对手的球被弹高送到她那边
        const mine = s.lastHitter === sling.idx;
        s.netHit = false; s.crossedNet = false; s.x = -d * 0.08; s.y = C.NET_H + 0.12; s.ver++;
        if (mine) { s.vx = d * 4.6; s.vy = 2.6; } else { s.vx = d * 1.8; s.vy = 6.8; }
        if ((sling.cnt.slings = (sling.cnt.slings || 1) - 1) <= 0) sling.buff.jiewang = 0;
        this.addEnt('netTwang', sling.idx, 0, C.NET_H, 0.5);
        this.proc(sling, 'jiewang', mine ? '借网过去！' : '弹起来了！');
        return true;
      }
      const bows = this.entsOf('bow');
      if (bows.length) {
        this.dropEnt(bows[0]);
        s.netHit = false; s.crossedNet = false; s.x = -d * 0.07; s.y = C.NET_H + 0.1; s.vx = d * 0.45; s.vy = 3.4; s.ver++;
        this.proc(bows[0].o, 'hudie', '蝴蝶结托了一下');
        return true;
      }
      return false;
    },
    /** 被技能控制的球：挂网、绕月、牵引、哨停、卧推 */
    skControl(dt) {
      const s = this.shuttle, c = s.ctl;
      c.t -= dt;
      switch (c.k) {
        case 'stick': s.x = 0; s.y = C.NET_H + 0.1; s.vx = 0; s.vy = 0; if (c.t <= 0) this.slideOff(); break;
        case 'orbit': {
          c.a += c.w * dt;
          const nx = c.cx + Math.cos(c.a) * c.r, ny = c.cy + Math.sin(c.a) * c.r;
          s.vx = (nx - s.x) / dt; s.vy = (ny - s.y) / dt; s.x = nx; s.y = ny; s.speed = Math.hypot(s.vx, s.vy);
          if (c.t <= 0) this.releaseOrbit();
          break;
        }
        case 'tether': {
          const p = this.players[c.o], tx = p.x + p.dir * 0.6, ty = clamp(p.y + C.SHOULDER + 0.5, 1.0, 2.8), k = Math.min(1, dt * 8);
          let nx = s.x + (tx - s.x) * k, ny = s.y + (ty - s.y) * k;
          const gx = nx - tx, gy = ny - ty, L = Math.hypot(gx, gy);
          if (L > 0.35) { nx = tx + gx / L * 0.35; ny = ty + gy / L * 0.35; } // 丝带只有这么长
          nx = p.side * Math.max(0.3, p.side * nx); // 丝带拉不过网
          s.vx = (nx - s.x) / dt; s.vy = (ny - s.y) / dt; s.x = nx; s.y = ny;
          if (c.t <= 0) this.releaseTether();
          break;
        }
        case 'cradle': { // 停一下：球停在朱老师的拍面上，跟着他走；时间到自动挑出去
          const p = this.players[c.o];
          s.x = p.x + p.dir * 0.55; s.y = p.y + C.SHOULDER + 0.3 + Math.sin(this.time * 12) * 0.03; s.vx = 0; s.vy = 0;
          if (p.side * s.x < 1.3) s.x = p.side * 1.3; // 贴网太近不好出手：球停在离网 1.3 米处
          if (c.t <= 0) this.releaseCradle(p, 'clear');
          break;
        }
        case 'floor': { // 地板开球：砸向反弹点
          c.f += dt; const u = Math.min(1, c.f / c.T);
          s.x = c.x0 + (c.x1 - c.x0) * u; s.y = c.y0 + (0.1 - c.y0) * u;
          if (u >= 1) this.floorBounce();
          break;
        }
        case 'wok': { // 回锅再炒：沿弧线折返（弧顶高过球网）
          c.f += dt; const u = Math.min(1, c.f / c.T), [x, y] = bez(c.P, u), [x2, y2] = bez(c.P, Math.min(1, u + 0.02));
          s.vx = (x2 - x) / (0.02 * c.T); s.vy = (y2 - y) / (0.02 * c.T); s.x = x; s.y = y;
          if (u >= 1) this.releaseWok();
          break;
        }
        case 'rewind': { // 回潮：沿原路倒流，1.6 倍速
          c.f += 1.6 * dt / C.DT;
          const i = c.path.length - 1 - Math.floor(c.f);
          if (i <= 0) { const q = c.path[0]; if (q) { s.x = q[0]; s.y = q[1]; } c.i = 0; this.releaseRewind(); break; }
          const q = c.path[i]; c.i = i;
          s.x = q[0]; s.y = q[1]; s.vx = -q[2] * 1.6; s.vy = -q[3] * 1.6; s.speed = Math.hypot(s.vx, s.vy);
          break;
        }
      }
    },
    /** 糖球挂网：倒计时结束，从箭头一侧滑落 */
    slideOff() {
      const s = this.shuttle, c = s.ctl, hitter = this.players[s.lastHitter];
      s.ctl = null; s.x = c.side * 0.12; s.y = C.NET_H + 0.05; s.vx = c.side * 0.6; s.vy = 0.3; s.ver++;
      s.crossedNet = !hitter || c.side !== hitter.side; // 滑到击球方自己那边＝没过网
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, true, this.env), { t0: this.time });
    },

    /** 落地前：技能接管落地的钩子（地板开球的豁免在控球阶段完成） */
    skLand(x) { return false; },
    /** 每次击球（含装置回球）之后：注单结算、被动标记 */
    skAfterHit(p, shot, q, ctx) {
      const s = this.shuttle, o = this.players[1 - p.idx], sk = this.sk;
      const gust = s.gust, bun = s.bun;
      s.bowBy = null; s.lever = ctx.lever || 0; s.hitAt = this.time; s.gust = null; s.plunge = null; s.monkey = 0;
      if (bun) this.addEnt('crumbs', bun.o, s.x, s.y, 0.7); // 接到包子：外壳自然破开
      s.bun = null; s.wok = null; s.floorBy = null; s.rush = 0;
      if (!this.skillsOn || ctx.serve) return;
      if (ctx.skill === 'huiguo') this.zheteng(p, '回锅再打');
      if (bun && bun.def && bun.o === p.idx) this.zheteng(p, '包子回敬');
      // 疾风球：接下来的人被击退；踏风后的这一拍自己也带上疾风
      if (gust && gust.o !== p.idx) { p.buff.knock = 0.32; p.cnt.kbV = p.side * 5; this.proc(p, 'tafeng', '被疾风击退'); }
      if (ctx.gust) s.gust = { o: p.idx };
      // 看涨期权：持仓的人每回一拍涨一档
      if (sk.option && sk.option.o === p.idx && sk.option.n < 6) { sk.option.n++; if (sk.option.n === 3) this.proc(p, 'qiquan', '期权涨满 · 赢球 ×2'); }
      // 星门对望：她的这一拍射进身前的入口，出口开在对手身后
      if (p.buff.xingmen > 0 && !ctx.device && this.phase === 'rally') {
        p.buff.xingmen = 0;
        const sp = Math.hypot(s.vx, s.vy) || 1, H = this.halfOf(o.idx), od = o.side * o.x;
        const back = od < 3.6, ex = back ? H - 0.4 : 0.6, L = back ? clamp(od + 1.5, 2.6, H - 1.3) : clamp(od - 1.8, 1.1, 2.8);
        this.addEnt('gate', p.idx, s.x + s.vx / sp * 0.55, s.y + s.vy / sp * 0.55, 1.6, { pair: 0 });
        this.addEnt('gate', p.idx, o.side * ex, back ? 2.4 : 2.7, 1.6, { pair: 1, L, a: back ? 10 : 18 });
      }
      // 预约击球：对手的球会落进预约的半场，投影就去接
      const ap = this.entOf('appoint', o.idx);
      if (ap && this.pred && !ctx.ownSide) {
        const depth = o.side * this.pred.landX, inZone = ap.zone ? depth > 0 && depth < 3.3 : depth >= 3.3;
        const pt = inZone && (this.pred.pts || []).find(k => k.t > 0.25 && o.side * k.x > 0.3 && k.y > 1.1 && k.y < 2.3 && (k.vy < 0 || k.y < 1.8));
        if (pt) { ap.armed = 1; ap.tx = o.side * clamp(o.side * (pt.x - o.dir * 0.6), C.X_NEAR, this.halfOf(o.idx)); }
        else ap.armed = 0;
      }
      // 这一球，表里有：对手出手的瞬间揭晓押题
      const g = o.cnt.guess;
      if (g) {
        o.cnt.guess = null;
        const land = this.pred ? this.pred.landX : s.x, front = o.side * land < 3.35;
        if (o.side * land > 0 && front === !!g.front) { // 起步冲刺、返还能量，这一拍质量更好
          o.buff.yati = 0.8; o.cnt.yq = 1; this.gainEnergy(o, 8); this.proc(o, 'yati', (g.auto ? '签到表押中！' : '押中了！') + ' +8');
        } else { o.buff.lag = 0.2; this.proc(o, 'yati', '押错了'); }
      }
      if (ctx.lever > 1) s.oppQ = Math.min(s.oppQ == null ? 1 : s.oppQ, 1 - 0.12 * (ctx.lever - 1)); // 杠杆球很重：接的人回球变差
      if (this.hasPassive(p, 'dishui') && !ctx.device) {
        const drops = this.entsOf('drop', p.idx); if (drops.length >= 3) this.dropEnt(drops[0]);
        this.addEnt('drop', p.idx, p.side * clamp(p.side * p.x + 0.6, C.X_NEAR, this.halfOf(p.idx) - 0.1), 0, 99);
      }
      if (this.hasPassive(p, 'yekong') && !ctx.device && !ctx.ownSide && !['zipao','meida','huiguo'].includes(ctx.skill)) {
        const st = this.entsOf('star', p.idx); if (st.length >= 2) this.dropEnt(st[0]);
        this.addEnt('star', p.idx, s.x, s.y, 99);
        p.cnt.starCount=(p.cnt.starCount||0)+1;
        if(p.cnt.starCount>=2){p.cnt.starCount=0;this.gainEnergy(p,8);this.proc(p,'yekong','双星回响 +8');}
      }
      if (this.hasPassive(p, 'hudie') && { net: 1, tumble: 1, block: 1, drop: 1 }[shot.type]) s.bowBy = p.idx;
      // 机会价：捡到的金币在成功回球后兑现
      if (this.hasPassive(p, 'jihui')) {
        const coin = this.entOf('coin', p.idx);
        if (coin && coin.got) { this.dropEnt(coin); this.gainEnergy(p, 12); this.proc(p, 'jihui', '机会兑现 +12'); }
      }
      if (this.hasPassive(o, 'jihui') && q < 0.45 && this.pred && o.side * this.pred.landX > 0.3) {
        const old = this.entOf('coin', o.idx); if (old) this.dropEnt(old);
        this.addEnt('coin', o.idx, o.side * clamp(o.side * this.pred.landX, 0.6, this.halfOf(o.idx) - 0.3), 0, 6, { got: 0 });
      }
      if (this.hasPassive(o, 'qiandao')) {
        const marks = this.entsOf('sign', o.idx); if (marks.length >= 3) this.dropEnt(marks[0]);
        this.addEnt('sign', o.idx, s.hitX, 0, 99, { cat: YY.SHOT_CAT[shot.type] || shot.type });
        this.entsOf('sign', o.idx).forEach((e, i, a) => { e.n = a.length - i; });
      }
      if (this.hasPassive(o, 'rizhi') && o.cnt.log && o.cnt.log.cat === (YY.SHOT_CAT[shot.type] || shot.type)) {
        this.proc(o, 'rizhi', '日志：上次' + o.cnt.log.label, { tip: true }); o.cnt.log = null;
      }
    },
    /** 一分结束：遗憾脚印、注单作废 */
    skPointEnd(x, winner, loser, kind) {
      const Lp = this.players[loser], W = this.players[winner];
      this.shuttle.ctl = null;
      for (const q of this.players) if (q.cnt.vine) this.releaseVine(q);
      if (kind === 'winner' && this.hasPassive(Lp, 'yihan') && Lp.side * x > 0 && Math.abs(Lp.x - x) < 2.4) {
        const old = this.entOf('foot', Lp.idx); if (old) this.dropEnt(old);
        this.addEnt('foot', Lp.idx, x, 0, 99, { n: 0 });
        this.proc(Lp, 'yihan', '差一点……');
      }
      const op = this.sk.option;
      if (op) {
        if (op.o === winner) { this.gainEnergy(W, Math.min(12, op.n * 2)); if (op.n >= 3) this.proc(winner, 'qiquan', '行权！+2 分'); }
        else this.proc(op.o, 'qiquan', '期权作废');
      }
      // 连杀播报：终结 2 连以上的猴子，对手拿赏金
      if (this.hasPassive(Lp, 'liansha')) {
        if ((Lp.cnt.streak || 0) >= 2) { this.gainEnergy(W, 10); this.proc(W, 'liansha', '终结！+10 赏金'); }
        Lp.cnt.streak = 0;
      }
      if (this.hasPassive(W, 'liansha')) {
        const n = W.cnt.streak = (W.cnt.streak || 0) + 1;
        if (n >= 2) { const bonus = Math.min(15, (n - 1) * 5); this.gainEnergy(W, bonus); this.proc(W, 'liansha', (STREAK[n] || '超神！') + ' +' + bonus); }
      }
    },
    /** 这一分值几分：看涨期权的金区 */
    skPts(x, winner, kind) {
      const op = this.sk.option;
      return op && op.o === winner && op.n >= 3 ? 2 : 1; // 看涨期权：持仓满 3 档后赢下这一分
    },
    /** 挥拍击球的质量修正：驾云、押中、防守包子、节拍连招、粘贴 */
    skHitQ(p, q, ctx) {
      if (!this.skillsOn) return q;
      const c = p.cnt, b = p.buff, s = this.shuttle;
      if (c.cloud) { q += 0.2; ctx.cloud = 1; }
      if (c.yq) { q += 0.3; c.yq = 0; }
      if (s.bun && s.bun.def && s.bun.o === p.idx) q += 0.15;
      if (b.jiezou > 0 && c.combo > 0) q = Math.max(q, 0.82) + 0.08;
      if (b.clip > 0 && c.clip) q = Math.max(q, 0.85);
      return clamp(q, 0, 1);
    },
    /** 球路定下之后：粘贴、节拍调动、疾风、杠杆 */
    skShot(p, shot, ctx) {
      if (!this.skillsOn) return;
      const b = p.buff, c = p.cnt;
      if (b.clip > 0 && c.clip) { this.pasteShot(p, shot, c.clip); b.clip = 0; c.clip = null; ctx.skill = 'fuzhi'; }
      else if (b.jiezou > 0 && c.combo > 0) { this.comboShot(p, shot, c.combo); c.combo--; ctx.skill = 'jiezou'; if (!c.combo) b.jiezou = 0; }
      if (b.jifeng > 0) {
        b.jifeng = 0; ctx.gust = 1;
        if (KILLS[shot.type] || shot.type === 'drive') { shot.vx *= 1.22; shot.vy *= 1.22; }
        this.proc(p, 'tafeng', '疾风！');
      }
      if (b.ganggan > 0 && (KILLS[shot.type] || shot.type === 'drive')) {
        const L = this.levOf(p), k = 1 + 0.14 * (L - 1);
        shot.vx *= k; shot.vy *= k; ctx.lever = L;
        b.ganggan = 0; c.levOn = 0;
        this.proc(p, 'ganggan', '×' + L + ' 杠杆！');
      }
      if (c.cloud) c.cloud.t = Math.min(c.cloud.t, 0.15); // 打完这一拍，云就散了
    },
    levOf(p) { const t = p.buff.ganggan; return t > 0 ? Math.min(3, 1 + Math.floor((4 - t) / 0.5) * 0.5) : 0; },
    /** Ctrl+V：用复制下来的球速、出手角度，打回同样的落点深度（必须过网） */
    pasteShot(p, shot, clip) {
      const s = this.shuttle, o = this.players[1 - p.idx], env = this.physEnv();
      const tgt = clamp(clip.depth, 0.9, this.halfOf(o.idx) - 0.3), back = -p.dir * s.x;
      let v = null;
      if ({ smash: 1, halfsmash: 1, kill: 1, drive: 1 }[clip.type]) { // 快球：保持球速，解出落到同样深度的角度
        const a = YY.solveAngle(s.x, s.y, p.dir, clip.speed, tgt + back, -40, 25, env), r = a * Math.PI / 180;
        v = [Math.cos(r) * clip.speed * p.dir, Math.sin(r) * clip.speed];
        if (YY.netClear(s.x, s.y, v[0], v[1], env) < C.NET_CLEAR + 0.08) v = null;
      }
      if (!v) v = this.launchFrom(s.x, s.y, p.dir, clamp(clip.ang, -15, 70), tgt, { drop: 1, net: 1, tumble: 1, block: 1, slice: 1 }[clip.type] ? 0.1 : 0.4);
      shot.vx = v[0]; shot.vy = v[1]; shot.type = clip.type; shot.reason = null;
      this.proc(p, 'fuzhi', 'Ctrl+V：' + (YY.SHOT_NAMES[clip.type] || clip.type));
    },
    /** 一、二、一：每一拍都打向离对手最远的地方（他在前就送底线，在后就收网前），第三拍更快 */
    comboShot(p, shot, n) {
      const s = this.shuttle, o = this.players[1 - p.idx], H = this.halfOf(o.idx), od = o.side * o.x;
      const deep = od < 3.3, last = n === 1, high = s.y > 2.3;
      const tgt = deep ? H - 0.45 : 1.05;
      let a0, type;
      if (deep) { a0 = high ? (last ? 8 : 14) : 46; type = high ? (last ? 'drive' : 'flatclear') : 'lift'; }
      else { a0 = high ? (last ? -14 : -6) : 18; type = high ? (last ? 'smash' : 'drop') : 'net'; }
      const v = this.launchFrom(s.x, s.y, p.dir, a0, tgt, deep ? 0.35 : 0.1);
      shot.vx = v[0]; shot.vy = v[1]; shot.type = type; shot.reason = null;
      this.proc(p, 'jiezou', ['一！', '二！', '一！'][3 - n] + (deep ? '底线' : '网前'));
    },
  });

  // ---------- 联机同步：技能装置 / 规则 / 受控球 / 状态（房主打包，好友端还原） ----------
  const r2 = (v) => Math.round(v * 100) / 100;
  const packVal = (v) => typeof v === 'number' ? r2(v) : Array.isArray(v) ? v.map(packVal) : v;
  const ENT_SKIP = { ver: 1, path: 1, bump: 1 };
  YY.skPack = function (m) {
    if (!m.skillsOn) return 0;
    const sk = m.sk, s = m.shuttle;
    return {
      e: m.ents.map((e) => { const o = {}; for (const k in e) if (!ENT_SKIP[k]) o[k] = packVal(e[k]); return o; }),
      r: [sk.half.map(r2), r2(sk.netUp || 0), sk.option ? [sk.option.o, sk.option.n || 0] : 0,
        sk.potato ? [sk.potato.o, r2(sk.potato.t)] : 0, 0],
      c: s.ctl ? { k: s.ctl.k, o: s.ctl.o, t: r2(s.ctl.t || 0), r: r2(s.ctl.r || 0), side: s.ctl.side || 0 } : 0,
      l: r2(s.lever || 0), g: s.gust ? s.gust.o + 1 : 0, mk: s.monkey ? 1 : 0,
      b: s.bun ? [s.bun.o, r2(s.bun.crack)] : 0, w: s.wok ? [s.wok.o, s.wok.used ? 1 : 0] : 0,
      p: m.players.map((p) => {
        const b = {}; for (const k in p.buff) if (p.buff[k] > 0) b[k] = r2(p.buff[k]);
        const c = p.cnt || {};
        return [b, p.passive || 0, c.bun || 0, r2(c.charge || 0), c.diveW || p.dir, c.streak || 0, c.guess ? (c.guess.front ? 2 : 1) : 0,
          c.clip ? c.clip.type : 0, c.combo || 0, c.cloud ? 1 : 0];
      }),
    };
  };
  /** 好友端：把打包数据挂到视图上（a/b 两帧之间按 u 插值装置位置） */
  YY.skUnpack = function (v, ka, kb, u) {
    const k = kb || ka;
    if (!k) { v.ents = []; v.sk = null; v.shuttle.ctl = null; return; }
    const prev = {}; if (ka && ka !== k) for (const e of ka.e) prev[e.id] = e;
    v.ents = k.e.map((e) => { const p = prev[e.id]; return p ? Object.assign({}, e, { x: p.x + (e.x - p.x) * u, y: p.y + (e.y - p.y) * u }) : e; });
    const r = k.r;
    v.sk = { half: r[0], netUp: r[1], option: r[2] ? { o: r[2][0], n: r[2][1] || 0 } : null, potato: r[3] ? { o: r[3][0], t: r[3][1] } : null, beat: null };
    v.shuttle.ctl = k.c || null;
    v.shuttle.lever = k.l || 0;
    v.shuttle.gust = k.g ? { o: k.g - 1 } : null; v.shuttle.monkey = k.mk || 0;
    v.shuttle.bun = k.b ? { o: k.b[0], crack: k.b[1] } : null;
    v.shuttle.wok = k.w ? { o: k.w[0], used: k.w[1] } : null;
    k.p.forEach((q, i) => {
      const p = v.players[i];
      p.buff = q[0]; p.passive = q[1] || null; p.kit = p.passive ? { passive: p.passive, act: [] } : null;
      p.cnt = { bun: q[2], charge: q[3], diveW: q[4], streak: q[5] || 0, guess: q[6] ? { front: q[6] === 2 ? 1 : 0 } : null,
        clip: q[7] ? { type: q[7] } : null, combo: q[8] || 0, cloud: q[9] ? {} : null };
    });
  };

  YY.Match = Match;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
