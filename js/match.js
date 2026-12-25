/* 羽跃对决 · 比赛逻辑：选手、挥拍判定、球路、体力、计分 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, gauss, lerp, ranranRules } = YY;
  const rocketPace = { thrust:1.24, overdrive:1.32, jet:1.12 };
  YY.returnPace = s => s.circusFlame?.pace || s.circusPace || s.vinePace || rocketPace[s.rocket] || s.gust?.pace || s.geoPace || 1;

  const WIND=YY.lingfengWind=Object.freeze({diveSpeed:8.8,diveTime:.42,readyTime:10,fieldLife:8,charges:2,radius:1.08});
  // Ease into the push-off and slide to a stop. The mean factor over
  // the clip is one, preserving the original open-court rescue distance.
  function diveSpeed(remaining, dt) {
    const u=clamp((WIND.diveTime-remaining+dt*.5)/WIND.diveTime,0,1);
    const ease=x=>x*x*(3-2*x);
    return WIND.diveSpeed*(.18+.82*ease(Math.min(1,u/.19))*ease(Math.min(1,(1-u)/.36)))/.7745;
  }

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
  const PLACED_ATTACK = new Set(['smash', 'halfsmash', 'kill', 'drive']);

  // 收短不是一味压低拍面：先尊重球头碰撞，再取当前高度/速度能打到的最近落点。
  // 只用于手动定点的正常质量回球；勉强触球与技能改变的飞行仍保留原有风险。
  function fitManualAttack(x, y, dir, angle, speed, half, env) {
    const sample = (a, v) => {
      const rad = a * Math.PI / 180;
      return YY.simulate(x, y, Math.cos(rad) * v * dir, Math.sin(rad) * v, 6, false, false, env);
    };
    const clears = r => !r.netHit && r.netY !== null && r.netY >= C.NET_CLEAR + .045 && dir * r.landX > 0 && dir * r.landX <= half;
    if (clears(sample(angle, speed))) return [angle, speed];
    const original = [angle, speed], dist = half - .3 - dir * x;
    let upper, end;
    // 在界内找一个过网端点；必要时收力，避免抬角后又把球送出底线。
    for (let i = 0; i <= 20; i++) {
      upper = YY.solveAngle(x, y, dir, speed, dist, -70, 30, env);
      end = sample(upper, speed);
      if (clears(end)) break;
      if (i === 20) return original;
      speed *= .88;
    }
    let lower = Math.min(angle, upper);
    for (let i = 0; i < 12; i++) {
      const mid = (lower + upper) / 2;
      if (clears(sample(mid, speed))) upper = mid;
      else lower = mid;
    }
    return [upper, speed];
  }

  // 技能修正的默认值：倍率类为 1，加成类为 0，开关类为 0
  const BASE_MOD = { move: 1, accel: 1, reach: 1, reachFast: 1, netReach: 1, jump: 1, smash: 1, kill: 1, shot: 1, qAdd: 0, qMin: 0,
    free: 0, jumpFree: 0, regen: 1, noSmashSlow: 0, timing: 1, hide: 0, saveFree: 0, swing: 1, drain: 0, smashCost: 1, oppQSmash: 1,
    noSwing: 0, noJump: 0, fix: 0, sideMove: 1 };
  const MOD_ADD = { qAdd: 1, drain: 1 }, MOD_MAX = { qMin: 1, free: 1, jumpFree: 1, noSmashSlow: 1, hide: 1, saveFree: 1, noSwing: 1, noJump: 1, fix: 1 };
  // 对手施加的负面状态与被动产生的短暂状态（不是技能本身，不显示光环）
  // 技能状态（buff 计时器）：move/jump 倍率；noSwing 不能挥拍；noJump 不能起跳；fix 站位固定
  const STATUS = {
    dive: { noSwing: 1, noJump: 1 }, prone: { move: 0, noSwing: 1, noJump: 1 },
    shensuo: { move: 0.9, noSwing: 1 }, xuanpai: { move: 1.20, noSwing: 1 }, shoushi: { move: 0.85 }, youyou: {},
    overclock: { accel: 1.15 }, vineStrike: { reach: 1.12, qAdd: .1 }, tailwind: { accel:1.38, move:1.16 }, tideSave: { move:1.14, accel:1.22, smashCost:.8 },
    jifeng: { move: 1.25 }, jetBurst: { move: 1.18, accel: 1.55 }, jetHover: {}, seatDaze: { move: .75, accel: .75 },
    vine: { noJump: 1 }, margin: { move: 0.3, noSwing: 1, noJump: 1 }, lag: { move: 0.6 },
    hold: { noSwing: 1 }, tripped: {},
    // v4：击退、湿身、震麻、滑倒、卡顿、持球、驾云
    knock: { noJump: 1 }, soaked: { move: 0.72, accel: 0.7 }, stun: { move: 0, noJump: 1 }, slip: { noSwing: 1, noJump: 1 },
    bugged: { accel: 0.55 }, cradle: { move: 0.7, noJump: 1 },
    // 果哥：押注时全力以赴；对手弯腰捡红包
    grab: { move: 0, noJump: 1 },
    prismBurn:{move:.70}, prismDizzy:{sideMove:-1}, prismThorns:{noJump:1}, prismFrost:{move:.30},
  };
  // 场内持续性技能：回合结束不消失，倒计时只在回合进行中走（装置种类 / 状态计时）
  const PERSIST = { paperCart:1, paperPuppet:1, paperStage:1, specimen:1, mouthFlower:1, siphonVine:1, vineNet:1, circusGlobe:1, circusHoop:1, geoNode:1, geoLineReady:1, geoPlane:1, board: 1, wind: 1, moon: 1, mini: 1, peel: 1, pane: 1, cone: 1, appoint: 1, gale: 1, pool: 1, guide: 1, geometryPrep: 1, replace: 1, clone: 1,
    packet: 1, gate: 1, dirty: 1, teacherEcho: 1, teacherPlan: 1 };
  // 持续准备与场上装置跨小分；本球慢放、位移动作和短特效不跨分。
  const NEW_PERSIST = new Set(['jibei','yimo','weichui','dianbu','bianpai','tongqin','gongwei','jiaban','sanbu','yipai','jingmo']);
  const newPersistent = e => e.k === 'newskill' && NEW_PERSIST.has(e.sid);
  const persistent = e => !!PERSIST[e.k] || newPersistent(e) || ['drop','bow','sign','star','foot'].includes(e.k);
  // 查找替换（老陈）：会被替换掉的进攻球路
  const ATTACK = { smash: 1, halfsmash: 1, kill: 1, drive: 1, flatclear: 1, push: 1 };
  const gravity = YY.starGravity;
  // gravLeft 是距强制关闭的时间。只有末段按秒计费，换分和联机同步沿用同一计时器。
  const gravityMetered = gravity.active - gravity.prepaid;
  YY.gravityTimeLeft = function(p, credit = 0) {
    if (!(p?.buff?.gravOn > 0)) return 0;
    const left = p.cnt?.gravLeft ?? gravity.active;
    const prepaid = Math.max(0, left - gravityMetered);
    return Math.min(left, prepaid + ((p.energy ?? 0) + credit) / gravity.drain);
  };
  const BUN_G = 7; // 肉包飞行的重力（比真实轻一点，好瞄）
  YY.GRAV_CEIL = gravity.ceiling;
  const PERSIST_BUFF = { wingRest:1, tangqiu:1, jiewang:1, teacherHide:1, jifeng:1, tideSave:1, gold:1, rocketReady:1,
    bunSteam:1, panReady:1, wokReady:1, wokFollow:1, cookFire:1, cookChain:1, vineStrike:1, overclock:1, tailwind:1, silkReady:1, gravOn:1, gravRest:1,
    soaked:1, bugged:1, lag:1, packetSafe:1, stun:1, grab:1, slip:1, knock:1, jetBurst:1, seatDaze:1 };
  YY.SKILL_PERSIST = PERSIST;
  YY.SKILL_PERSIST_BUFF = PERSIST_BUFF;
  YY.skillPersistent = persistent;
  YY.SKILL_STATUS = STATUS;
  const NET_ZONE = { net: 1, tumble: 1, drop: 1, block: 1, slice: 1 };
  const FAST_IN = { smash: 1, halfsmash: 1, kill: 1, drive: 1 };
  // ---------- 器械特性（球拍 / 球鞋的 trait.k，见 roster.js） ----------
  const SMASHY = { smash: 1, halfsmash: 1, kill: 1 }; // “扣杀”类来球
  /** 星轨·变奏的三类球路：高远／挑球、吊球／网前球、平抽／扣杀 */
  const CAT3 = { clear: 'A', flatclear: 'A', lift: 'A', push: 'A', drop: 'B', slice: 'B', net: 'B', tumble: 'B', block: 'B', drive: 'C', smash: 'C', halfsmash: 'C', kill: 'C' };
  const traitOf = (id) => (id && YY.gearTrait ? YY.gearTrait(id) : null);
  /** 选手的球拍 / 球鞋特性 */
  const rTrait = (p) => (p.gear ? traitOf(p.gear.r) : null);
  const sTrait = (p) => (p.gear ? traitOf(p.gear.s) : null);
  const freshGT = () => ({ bt: 0, bk: 0, cd: {}, cats: [], tideN: 0, tideGain: 0, press: 0, calm: 0, calmOn: 0, run: 0, runDir: 0, home: 0, back: 0, moonW: 0, jumped: 0, reboundW: 0, hq: null });
  /** 技能组：字符串 = 单个主动（旧接口），数组 = 主动列表，对象 = { passive, act } */
  function normKit(k) {
    if (!k) return null;
    if (typeof k === 'string') return { passive: null, act: [k] };
    if (Array.isArray(k)) return { passive: null, act: k.slice(0, 2) };
    return { passive: k.passive || null, act: (k.act || []).slice(0, 2) };
  }
  YY.normKit = normKit;

  function makePlayer(idx, side, st, skill, gear) {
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
      market: kit && kit.passive === 'jihui' ? { coins:500, tier:2, bet:null, delta:0, flash:0 } : null,
      hist: [], still: 0, push: 0, drive: null,
      gear: gear && (gear.racket || gear.shoe) ? { r: gear.racket || null, s: gear.shoe || null } : null, // 外观与特性只看球拍、球鞋
      gt: freshGT(),
    };
  }
  function newStats() {
    return { hits: 0, perfect: 0, smash: 0, smashWin: 0, winners: 0, errors: 0, saves: 0, skills: 0 };
  }
  YY.blankInput = () => ({ move: 0, presses: [] });

  // 三角波 0→1→0
  const tri = (u) => 1 - Math.abs((u % 2) - 1);
  const serveDepth = { weak: .10, medium: .47, strong: .79 };
  const serveStrokes = {
    drop: { type: 'sserve', near: .09, far: .25, angle: 28, angle3D: 19 },
    clear: { type: 'lserve', near: .54, far: .94, angle3D: 46 },
    smash: { type: 'drive', near: .32, far: .72, angle: 12, angle3D: 12 },
  };
  YY.SERVE_POWERS = Object.freeze(Object.keys(serveDepth));
  YY.SERVE_STROKES = Object.freeze(Object.keys(serveStrokes));
  YY.isMeterServer = (m, seat) => m?.phase === 'serve' && m.server === seat && !!m.serveMeterFor?.includes(seat);
  YY.isPowerServer = (m, seat) => (m?.phase === 'serve' && m.server === seat && !!m.servePowerFor?.includes(seat)) || YY.isMeterServer(m, seat);
  YY.serveJumpLocked = (m, seat) => m?.phase === 'serve' && (m.server === seat || !!m.serveMeterFor?.length);

  // 只供动作预瞄，实际击球仍由 checkSweptContact 判定。瞄准甜区前缘，
  // 让晚按时的短引拍和提前按键时的蓄势都在来球抵达时完成蹬转。
  YY.clearAim = function (p, s, rate, env) {
    const sw=p.swing, ball={x:s.x,y:s.y,vx:s.vx,vy:s.vy,netHit:true};
    const swingRate=p.buff?.prismThorns>0 ? .6 : 1;
    let best=null, error=Infinity;
    for(let at=sw.t; at<=C.SW_W1+C.DT*.5; at+=C.DT*swingRate) {
      const dt=(at-sw.t)/swingRate;
      if(dt>0)YY.stepShuttle(ball,C.DT*rate,env);
      if(at<C.SW_W0 || p.side*ball.x<=C.SHUTTLE_R)continue;
      const dx=ball.x-p.x-p.vx*dt;
      const dy=ball.y-p.y-C.SHOULDER-(p.onGround?0:p.vy*dt-.5*C.G*dt*dt);
      const gap=Math.abs(Math.hypot(dx,dy)-C.ARM);
      if(gap>=error)break;
      error=gap;
      best={x:ball.x,y:ball.y,at:Math.min(at,C.SW_W1)};
      if(gap<.07)break;
    }
    return error<.65 ? best : null;
  };

  YY.strokeSelection = function (m,p,btn,ball,mod,q) {
    const d=Math.abs(ball.x), h=ball.y;
    let type, reason=null;
    if (btn === 'smash') {
      const air = !p.onGround || (m.skillsOn && (p.cnt?.nv?.platform > 0 || p.cnt?.circus?.riding > 0));
      const cost = C.SMASH_COST * (m.costMul?.(p,false) ?? 1);
      if (d <= 1.9 && h >= 1.78 && p.stamina >= cost * 0.35 && !(air && h >= C.SMASH_MIN_Y && d > 1.2)) type = 'kill'; // 网前高点：扑球
      else if (air && h >= C.SMASH_MIN_Y && p.stamina >= cost) type = 'smash';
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
    return {type,reason};
  };

  class Match {
    constructor(opt) {
      this.opt = Object.assign({ target: 7, cap: 11, names: ['你', '对手'], firstServer: 0 }, opt || {});
      const o = this.opt;
      this.players = [0, 1].map((i) => makePlayer(i, i ? 1 : -1, o.stats && o.stats[i], o.skills && o.skills[i], o.gear && o.gear[i]));
      this.skillsOn = this.players.some((p) => p.kit && (p.kit.act.length || p.kit.passive));
      this.env = o.env || null;
      this.slowT = 0; this.slowFor = -1;
      this.looks = o.looks || null;
      this.titles=YY.titleIds?YY.titleIds(o.titles):[null,null];
      this.inputs = [YY.blankInput(), YY.blankInput()];
      this.score = [0, 0];
      this.server = this.opt.firstServer;
      this.servePowerFor = o.servePowerFor || [];
      this.serveMeterFor = o.serveMeterFor || [];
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
      // Only forecasts of this flight copy the private score. A new launch
      // solved from {...shuttle, ...velocity} starts a fresh trajectory.
      this.practice = !!this.opt.practice;
      if (this.skillsOn && !this.practice) {
        for (const p of this.players) {
          if (p.kit && (p.kit.act.length || p.passive)) p.energy = C.ENERGY_START;
        }
      }
      this.ents = []; this.eid = 0; // 场上的技能装置、标记、假球（真实计分的羽毛球始终只有 this.shuttle 一只）
      this.sk = { half: [C.HALF, C.HALF], netUp: 0, shift: 0, option: null, potato: null, beat: null, used: [{}, {}], seen: [{}, {}] };
      this.resetPoint(true);
    }

    get names() { return this.opt.names; }

    random() { return (this.opt.random || Math.random)(); }

    emit(e) {
      // Count committed casts at their source. Motion, passive procs and replay never emit a new cast.
      if (e.type === 'skill' && this.stats[e.p]) this.stats[e.p].skills++;
      this.events.push(e);
      if(this.cupRules&&['hit','skillProc','skillMotion'].includes(e.type))this.cupRules.event(e);
      if(this.cupEffects && (e.type==='serveReady'||e.type==='skill'||e.type==='point')) this.cupEffects.event(e);
    }

    // Controlled routes start on a different tangent from their eventual
    // free-flight exit. Finish the same event before the step is consumed.
    routeContact(event, skill, ctx) {
      if (!event) return;
      const s=this.shuttle, speed=Math.hypot(s.vx,s.vy,s.vz||0);
      Object.assign(event,{skill,vx:s.vx,vy:s.vy,speed,displaySpeed:speed});
      if(s.space3D){event.vz=s.vz||0;event.pace=1;}
      if(ctx?.incoming){
        const [x,y,z]=ctx.incoming;
        event.impactForce=clamp(Math.hypot(s.vx-x,s.vy-y,(s.vz||0)-z)/36,0,1);
        const contact=this.players[event.p].swing?.contact;
        if(contact)contact.force=event.impactForce;
      }
    }

    serveMeter(time = this.serveT) { return tri(time * 1.15); }

    resetPoint(first) {
      this.phase = 'serve';
      for (const p of this.players) { p.fooled = false; p.replan = false; }
      this.serveT = 0;
      this.serving = null;
      this.rally = 0;
      this.rallyFlightTime = 0;
      this.returnEnergy = [0, 0];
      this.pred = null;
      for (const p of this.players) {
        const isSrv = p.idx === this.server;
        p.x = p.side * (isSrv ? 2.3 : 2.8);
        p.y = 0; p.vx = 0; p.vy = 0; p.onGround = true;
        p.swing = null; p.cooldown = 0; p.slow = 0; p.land = 0;
        p.bufferedShot = null; p.bufferT = 0; p.jumpBuffer = 0;
        p.motion = { speed: 0, accel: 0, air: 0, land: 0, split: 0 };
        // 体力不再每分回满：一分结束只喘口气，长回合的消耗会带到下一分
        p.stamina = first || this.practice ? C.STAM_MAX : YY.pointStamina(p);
        p.stamDelay = 0; p.stack = 0; p.peakV = 0; p.runSgn = 0;
        p.hist.length = 0; p.still = 0; p.push = 0; p.drive = null;
        p.gt = freshGT();
      }
      const s = this.shuttle;
      s.live = false; s.held = true; s.netHit = false; s.netImpact = null; s.crossedNet = false; s.lastHitter = -1; s.shot = null;
      s.smashEnergy = false; s.pressuredBy = -1; s.assistSetup = -1; s.assistCredit = -1;
      s.vx = 0; s.vy = 0; s.speed = 0; s.fire = false; s.feint = 0; s.meteor = false;
      s.cupFlight=null;s.monkey=0;
      s.crawl = false; s.hide = false; s.veil = 0; s.wobble = false; s.oppQ = 1;
      s.ctl = null; s.selfToss = -1; s.cloneBy = null; s.relayQ = 0; s.ver = (s.ver || 0) + 1; s.path = []; s.vinePace = null; s.circusFlame = null; s.circusPace = null;
      s.rocket = null; s.gust = null; s.gold = null;
      s.warpedBy=null;s.plunge=null;s.skillTag=null;s.reel=null;
      this.slowT = 0;
      if (this.skReset) this.skReset(!!first);
      this.placeHeld();
      this.emit({ type: 'serveReady', server: this.server, first: !!first });
    }

    placeHeld() {
      const p = this.players[this.server];
      const cork = YY.serveCork2D(this.serving?.t);
      this.shuttle.x = p.x + p.dir * cork.x;
      this.shuttle.y = cork.y;
    }

    step(dt) {
      if (this.hitstop > 0) { this.hitstop -= dt; return; }
      this.time += dt;
      for(const p of this.players)if(p.passive==='suxieben'){
        if(this.phase==='rally')resumeSketch(p,this.time-dt);
        if(p.cnt.sketch&&!photoOf(this,p))delete p.cnt.sketch;
        if(p.cnt.seenStroke?.until<=this.time)delete p.cnt.seenStroke;
        if(p.cnt.borrow?.until<=this.time)finishBorrow(this,p);
      }
      const s = this.shuttle;
      if (this.slowT > 0) this.slowT -= dt;
      if (s.feint > 0) s.feint -= dt;
      if (s.veil > 0) { s.veil -= dt; if (this.pred) this.pred.hidden = this.hintHidden(); }

      if (this.phase === 'serve') {
        this.serveT += dt;
        if (!this.serving && this.serveT > C.SERVE_AUTO && !this.practice && !YY.isPowerServer(this, this.server)) {
          this.startServe(this.players[this.server], 'clear', 0.45);
        }
      }

      this.cupRules?.tick(dt);
      const previous = s.live ? { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, netHit: s.netHit,
        players: this.players.map(p => ({ x: p.x, y: p.y, z: p.z })) } : null;
      for (const p of this.players) {
        this.updatePlayer(p, dt);
        if(p.buff.jawBind>0)holdJawBite(p);
      }
      for(const p of this.players)if(p.cnt.portraitShift)stepPortraitShift(this,p,dt);
      for (const p of this.players) {
        if (p.onGround) delete p.cnt.vineCaught;
        else if (this.skillsOn && this.phase === 'rally' && s.live && this.ents.length) triggerVine(this, p);
      }

      if (this.phase === 'serve') {
        if (this.serving) {
          this.serving.t += dt;
          if (this.serving.t >= 0.1) this.launchServe();
          else this.placeHeld();
        } else this.placeHeld();
      } else if (s.live && s.ctl) {
        this.skControl(dt); // 挂网、绕月、牵引、哨停、倒流：球由技能控制，暂停物理
        if (this.phase === 'rally' && s.ctl && (s.ctl.k === 'tether' || s.ctl.k === 'orbit')) for (const p of this.players) if (this.checkContact(p, dt, null)) break;
      } else if (s.live) {
        this.startGravityPulse();
        const lastImpact = s.netImpact;
        const pred = this.pred, scale = this.shuttleScale(dt), r = YY.stepShuttle(s, dt * scale, this.flightEnv());
        if(s.gravityElapsed>0){
          s.gravPulse=Math.max(0,s.gravPulse-s.gravityElapsed);
          s.gravityElapsed=0;
        }
        const flightTime = s.stepTime / scale;
        if (this.phase === 'rally' && this.rally > 0 && !s.held && !previous?.netHit) this.chargeRally(flightTime);
        // Prediction samples use simulated time; advance their clock by the exact step taken.
        if (Number.isFinite(pred?.t0) && scale !== 1) pred.t0 += dt * (1 - scale);
        s.speed = s.space3D ? Math.hypot(s.vx,s.vy,s.vz) : Math.hypot(s.vx,s.vy);
        const netNow = !previous?.netHit && s.netHit;
        const impact = s.netImpact !== lastImpact && s.netImpact;
        if (impact) {
          this.emit({ type:'net', ...impact, p:s.lastHitter });
          if (this.skNet(previous)) {
            s.speed=Math.hypot(s.vx,s.vy);
            this.rePred(); // A bow or sling redirects even a glancing tape contact.
          }
        } else if (netNow && !this.skNet(previous)) this.emit({ type:'net', x:s.x, y:s.y });
        this.cupRules?.flight(previous);
        const dev = this.cupRules?.paused ? this.cupRules.intercept(previous,r) : this.skShuttle(previous,r);
        let hit = false;
        if (!dev && this.phase === 'rally' && !s.netHit) for (const p of this.players) {
          if (this.checkContact(p, dt, previous, flightTime)) { hit = true; break; }
        }
        if (!hit && !dev && this.phase === 'rally' && !s.netHit) hit = this.clubSlideContact(previous, dt, flightTime);
        if (!hit && !dev && this.phase === 'rally' && !s.netHit && this.ents.length) hit = this.cloneContact(dt, previous, flightTime); // 复制体：同一拍也能替本体接球
        if (r === 'floor' && !hit && !dev && s.live) this.onLand(s.x);
      }
      this.skStep(dt);
      this.gearStep();
      for(const p of this.players)if(p.buff.jawBind>0)holdJawBite(p);
      if(this.phase==='rally')for(const p of this.players)if(p.cnt.sketch)trackSketchWindows(this,p);

      if (this.phase === 'point') {
        this.pointTimer -= dt;
        if (this.pointTimer <= 0) {
          if (this.winner >= 0) { this.phase = 'over'; this.emit({ type: 'over', winner: this.winner }); }
          else if (this.practice) this.phase = 'idle';
          else this.resetPoint(false);
        }
      }
    }

    /** 供击球和路径求解使用的风、空气和网高。反转仅影响已经发出的那一拍。 */
    physEnv() {
      const base = this.env, sk = this.sk, s = this.shuttle;
      const gale = this.ents.length ? this.ents.find(e => e.k === 'gale') : null; // 鱼跃挂起的风
      const rocketDrop = s.rocket === 'dive' && !s.ctl && s.lastHitter >= 0;
      const leafDrop=s.cupLeaf && s.lastHitter===0 && s.ver===s.cupLeaf && !s.ctl;
      const flight=this.cupRules&&s.cupAir?.ver===s.ver&&!s.ctl?s.cupAir:null;
      if (!(sk.netUp > 0) && !gale && !rocketDrop && !leafDrop && !flight) return base;
      const e = Object.assign({}, base || {});
      if (sk.netUp > 0) e.netH = C.NET_H + 0.9;
      if (gale) e.wind = (e.wind || 0) + gale.w;
      if(flight){
        e.cupAir=flight;
        if(flight.leaf)e.gFar={side:this.players[1].side,m:1.25};
      }
      if (leafDrop) e.gFar={side:this.players[1].side,m:1.65};
      if (rocketDrop) e.gFar = {side:-this.players[s.lastHitter].side,m:2.1};
      return e;
    }
    flightEnv() {
      const env=this.physEnv(),s=this.shuttle;
      const flight=s.gravPulse>0&&!s.ctl?{...env,gravityPulse:s.gravPulse}:env;
      if(s.reel&&!s.ctl&&!s.netHit)return {...flight,reel:s.reel};
      return this.courtMode!=='3d'&&s.skillTag==='yuyue'&&s.lastHitter>=0&&!s.netHit&&!s.ctl
        ?{...flight,plungeDir:this.players[s.lastHitter].dir}:flight;
    }
    startGravityPulse() {
      const s=this.shuttle, owner=s.grav&&this.players[s.grav.o], hitter=this.players[s.lastHitter];
      if(this.phase!=='rally'||!this.skillsOn||!owner||!hitter||!s.live||s.held||s.netHit||
        s.ctl||!s.crossedNet||s.x*hitter.dir<=C.SHUTTLE_R||s.gravTried||!(owner.buff.gravOn>0))return false;
      s.gravTried=true;
      const seconds=YY.gravityTimeLeft(owner);
      s.gravPulse=safeGravityPulse(this,s,this.physEnv(),seconds*this.shuttleScale());
      if(!s.gravPulse)return false;
      this.rePred(); this.players[1-hitter.idx].replan=true;
      this.proc(owner,'zhongli','重力反转 · 球路上飘');
      return true;
    }
    /** 选手 i 所在半场的长度（坐标平移、短场练习会改变） */
    halfOf(i) { return this.sk.half[i]; }
    // 归属半场不变；仅串门期间允许身体在对方半场移动。
    playerSide(p) { return p.side; }
    serveMovementLocked(p) {
      return this.phase === 'serve' && p.idx === this.server && (!!this.serving || !YY.isPowerServer(this, p.idx));
    }
    contactAllowed(p, ball, toss = false) {
      const s=this.shuttle;
      const gateReturn=s.tossSkill==='xingmen'&&s.selfToss===p.idx;
      return !s.netHit && (s.crossedNet || toss || gateReturn) && p.side * ball.x > C.SHUTTLE_R;
    }

    advanceFootsteps(p, phaseDelta, speed) {
      p.runPhase += phaseDelta;
      const foot = Math.floor(p.runPhase / Math.PI);
      if (p.onGround && speed > 1.6 && foot !== p.footBeat && p.footBeat != null && !(p.cnt?.circus?.riding > 0))
        this.emit({type:'step',p:p.idx,x:p.x,z:p.z,v:speed,foot:foot%2});
      p.footBeat = foot;
    }
    updatePlayer(p, dt) {
      const oldV = p.vx, oldX = p.x, wasGround = p.onGround;
      p.jumpBuffer = Math.max(0, (p.jumpBuffer || 0) - dt);
      if (this.phase !== 'rally' && this.phase !== 'idle') p.jumpBuffer = 0;
      p.bufferT = Math.max(0, (p.bufferT || 0) - dt);
      if (!p.bufferT || this.phase !== 'rally') p.bufferedShot = null;
      const inp = this.inputs[p.idx];
      for (const pr of inp.presses) {
        const btn = YY.prismShotButton(p.buff, pr.btn);
        this.handlePress(p, btn === pr.btn ? pr : { ...pr, btn });
      }
      inp.presses.length = 0;

      const powerServer = YY.isPowerServer(this, p.idx);
      const frozen = this.phase === 'over';
      let mv = this.serveMovementLocked(p) || frozen ? 0 : clamp(inp.move, -1, 1);
      const st = p.st, b = p.buff, M = this.mods(p), sh = this.shuttle;
      if (p.land > 0) mv *= 1 - .4 * clamp(p.land / (.08 * st.land), 0, 1);
      if (this.courtMode!=='3d') mv*=M.sideMove;
      mv = this.skMove(p, mv, dt, M);
      const vig = this.vigor(p,M);
      const maxV = this.maxSpeed(p, M) * (p.slow > 0 ? 1 - .4 * clamp(p.slow / .22, 0, 1) : 1);
      const targetV = mv * p.dir * maxV * (this.courtMode === '3d' ? YY.courtMoveScale(p,p.input3D) : 1);
      const gm = this.gearMove(p, mv, dt); // 球鞋特性：起动加成
      if (p.drive != null) { p.vx = p.drive; p.drive = null; } // 鱼跃、弹射等技能直接给定水平速度
      else if (p.onGround) {
        // 疲劳时起动和急停都变慢：折返跑更吃力
        const ice = this.iceAt(p), grip = ice ? (Math.abs(mv) < .05 || mv*p.dir*p.vx < 0 ? .14 : .32) : 1;
        const plant=YY.courtPlant(p,p.vx,mv*p.dir,ice);
        const a = (Math.abs(mv) > 0.05 ? C.ACCEL * gm * (mv * p.dir * p.vx < -.4 ? 1.12 : 1) : C.DECEL) * st.accel * M.accel * (0.6 + 0.4 * vig) * grip * plant;
        const dv = targetV - p.vx;
        p.vx += clamp(dv, -a * dt, a * dt);
      } else {
        const dv = targetV - p.vx;
        p.vx += clamp(dv, -C.AIR_ACCEL * dt, C.AIR_ACCEL * dt);
      }
      p.x += p.vx * dt + p.push * dt; p.push = 0; // push：潮水等外力
      this.runCost(p, dt);
      const physicalSide = this.playerSide(p), half = this.halfOf(p.idx);
      const dist = powerServer
        ? clamp(physicalSide * p.x, Math.min(C.SHORT_LINE, half), half)
        : clamp(physicalSide * p.x, C.X_NEAR, Math.min(C.X_FAR, half + 0.6));
      if (dist !== physicalSide * p.x) p.vx = 0;
      p.x = physicalSide * dist;

      if (!p.onGround) {
        if(p.buff.canopy>0)p.vy=Math.max(-.7,p.vy);
        const g = b.jetHover > 0 && p.vy < 0 ? C.G * 0.42 : C.G;
        p.y += p.vy * dt - 0.5 * g * dt * dt;
        p.vy -= g * dt;
        if(b.canopy>0)p.vy=Math.max(-.7,p.vy);
        if (p.y <= 0) {
          p.y = 0; p.vy = 0; p.onGround = true; p.land = 0.08 * st.land;
          this.emit({ type: 'land', p: p.idx });
          this.skLanded(p);
          this.gearLanded(p);
        }
      }
      if (this.courtMode !== '3d' && p.onGround && wasGround) {
        const travel=(p.x-oldX)*p.dir, velocity=travel/dt;
        if(travel && Math.abs(velocity)<16)
          this.advanceFootsteps(p,2*Math.PI*Math.abs(travel)/YY.sideStride(velocity),Math.abs(velocity));
      }

      if (p.swing) {
        p.swing.stepDt = b.prismThorns > 0 ? dt * .6 : dt;
        p.swing.t += p.swing.stepDt;
        if (p.swing.t >= p.swing.dur) {
          const missed = !p.swing.hit && !p.swing.serve;
          if (missed) this.cupRules?.miss(p);
          if (missed) this.spend(p, C.SWING_MISS_COST * this.costMul(p, true));
          p.swing = null; p.cooldown = missed ? C.SW_MISS_RECOVER : C.SW_RECOVER;
        }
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
      if(motion.scissor!=null && (p.onGround?p.motion.land>0:!wasGround))
        p.motion.scissor=Math.min(1,motion.scissor+dt/.14);
      if (p.bufferedShot && !p.swing && p.cooldown <= 0) {
        const btn = p.bufferedShot; p.bufferedShot = null; p.bufferT = 0;
        this.handlePress(p, { btn, aim: p.bufferedAim, strokeAim: p.bufferedStrokeAim });
        p.bufferedAim = p.bufferedStrokeAim = null;
      }
      p.stamDelay -= dt;
      for (const k in b) if (k !== 'rocketReady' && b[k] > 0 && (this.phase === 'rally' || !PERSIST_BUFF[k])) b[k] -= dt;
      // 回合中站稳才能真正喘过气来；碎步调整、发球准备时缓慢恢复；冲刺和腾空时不恢复
      const movingSpeed = Math.hypot(p.vx, p.vz || 0);
      const still = p.onGround && movingSpeed < 0.6 && !p.swing && !p.shotQueue3D;
      const rate = this.phase === 'rally' ? (still ? C.STAM_REST : movingSpeed < C.STAM_JOG && p.onGround && !p.swing && !p.shotQueue3D ? C.STAM_MOVE_REGEN : 0)
        : this.phase === 'serve' ? C.STAM_MOVE_REGEN : C.STAM_REGEN;
      const regen = (this.cupRules?.regen(p,rate)??rate) * st.regen * M.regen * this.gearRegen(p, dt);
      if (p.stamDelay <= 0 || M.regen >= 2) p.stamina = Math.min(C.STAM_MAX, p.stamina + regen * dt);
      this.skPlayer(p, dt);
      this.cupRules?.moved(p,dt);
    }

    /** 当前生效的技能 / 状态修正汇总 */
    mods(p) {
      const M = Object.assign({}, BASE_MOD), b = p.buff, SK = YY.SKILLS || {};
      for (const k in b) {
        if (!(b[k] > 0)) continue;
        if (PERSIST_BUFF[k] && this.phase !== 'rally') continue;
        const mod = (SK[k] && SK[k].mod) || STATUS[k];
        if (!mod) continue;
        for (const f in mod) {
          if (MOD_ADD[f]) M[f] += mod[f];
          else if (MOD_MAX[f]) M[f] = Math.max(M[f], mod[f]);
          else M[f] *= mod[f];
        }
      }
      if (p.market && !p.cnt.borrow?.market && YY.MARKET_TIERS) {
        const t = YY.marketStyle(p.market);
        M.move *= t.move; M.accel *= t.accel || t.move;
        M.timing *= t.timing || 1; M.swing *= t.swing || 1; M.smashCost *= t.smashCost || 1; M.jump *= t.jump; M.reach *= t.reach;
        M.smash *= t.power; M.kill *= t.power; M.shot *= 1 + (t.power - 1) * .35;
        M.regen *= 1 + (t.move - 1) * .5;
      }

      if(this.skillsOn && this.phase==='rally'){
        const notes=p.cnt.borrow?null:p.cnt.garden?.notes;
        if(notes)for(const key of notes)if(key==='D')M.move+=.06;
        if(notes||b.vineWrist>0)M.shot*=YY.botanyPower(p);
        if(b.jawBind>0){M.fix=M.noSwing=M.noJump=1;M.move=0;}
        if(b.burrSlow>0){M.move*=.55;M.jump*=.80;}
        else if(b.jawSlow>0)M.move*=YY.mouthFlowerBite.speed;
        if(p.onGround){
          if(b.carpetSlow>0)M.move*=.5;
          else if(b.carpetPollen>0)M.move*=.8;
          if(b.podStagger>0)M.accel*=.5;
        }
        if(b.lotusReach>0)M.reach*=1.2;
        else if(b.rollReach>0)M.reach*=1.15;
        if(b.vineWeight>0)M.jump*=.65;
        if(b.canopy>0&&!p.onGround)M.move*=1.50;
        if(b.rollForm>0){M.move*=1.9;M.accel*=2.4;M.noJump=M.noSwing=1;}
      }
      this.cupRules?.mods(p,M);
      return M;
    }

    /** 体力消耗倍率（free：完全不耗；jumpFree：起跳不耗；smashCost：扣杀消耗倍率） */
    costMul(p, jump) {
      const M = this.mods(p);
      if (M.free || (jump && M.jumpFree)) return 0;
      return p.st.stamCost * (M.cupCost ?? 1) * (jump ? 1 : M.smashCost);
    }

    /** 体能状态 0（力竭）~ 1（充沛）：高于 STAM_FRESH 满状态，低于 STAM_LOW 衰减加速 */
    vigor(p, M = this.mods(p)) {
      if (M.free) return 1;
      const st = p.stamina, fresh = C.STAM_FRESH, low = C.STAM_LOW || 22;
      if (st >= fresh) return 1;
      if (st >= low) return 0.48 + 0.52 * (st - low) / Math.max(1, fresh - low);
      return clamp(0.48 * st / Math.max(1, low), 0, 0.48);
    }
    /** 当前最大移动速度：力竭时降到约 71%，充沛与疲惫的节奏差清晰可感 */
    maxSpeed(p, M = this.mods(p)) {
      return C.MOVE * p.st.move * M.move * (0.71 + 0.29 * this.vigor(p,M));
    }
    /** 扣除体力（已乘装备 / 技能倍率）；delay=true 时短暂停止恢复 */
    spend(p, n, delay = true) {
      if (!(n > 0)) return;
      const was = p.stamina;
      p.stamina = Math.max(0, p.stamina - n);
      p.spent = (p.spent || 0) + (was - p.stamina);
      if (delay) p.stamDelay = Math.max(p.stamDelay, C.STAM_DELAY);
      const low = C.STAM_LOW || 22;
      if (was >= low && p.stamina < low) this.emit({ type: 'tired', p: p.idx, low: true });
    }
    /** 跑动消耗：冲刺持续耗体力；高速时急停反向（折返跑）一次性扣一笔 */
    runCost(p, dt) {
      if (this.phase !== 'rally' || !p.onGround) { p.peakV = 0; p.runSgn = 0; return; }
      const mul = this.costMul(p, true) * (this.cupRules?.runFactor?.(p) ?? 1);
      const sp = Math.abs(p.vx);
      if (sp > C.STAM_JOG) this.spend(p, (sp - C.STAM_JOG) * C.STAM_RUN * dt * mul, false);
      const sgn = sp > 0.4 ? Math.sign(p.vx) : 0;
      if (sgn && p.runSgn && sgn !== p.runSgn && p.peakV > 2.2) {
        this.turnStep(p,sgn,mul);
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
      const pace = YY.returnPace(s);
      if (s.bun) return BUN_SCALE * pace;
      if (s.rush > 0) return RUSH_SCALE * pace;
      return (this.slowT > 0 && s.lastHitter !== this.slowFor ? SLOW_SCALE : 1) * pace;
    }
    /** 把“模拟时间”换算成真实时间（缓时期间球飞得慢，AI 与提示据此修正时机） */
    realT(tau) {
      const ts = this.shuttleScale();
      const pace = YY.returnPace(this.shuttle);
      if (ts === pace || this.shuttle.bun) return tau / ts;
      const R = Math.max(0, this.slowT);
      return tau <= R * ts ? tau / ts : R + (tau - R * ts) / pace;
    }

    /** 当前携带技能里最便宜的消耗（用于“可以发动”的提示） */
    minCost(p) {
      const SK = YY.SKILLS || {};
      let c = Infinity;
      for (const id of (p.kit && p.kit.act) || []) if (SK[id]) c = Math.min(c, YY.skillEnergyCost(p, id, this.courtMode));
      return c;
    }

    gainEnergy(p, n) {
      if (!this.skillsOn || !p.kit || !Number.isFinite(n)) return;
      if(this.cupRules&&p.idx===0&&n>0)n=this.cupRules.repay(n);
      const was = p.energy;
      const total = was + n;
      p.energy = clamp(total, 0, C.ENERGY_MAX);
      if (total > C.ENERGY_MAX) {
        const overflow = total - C.ENERGY_MAX;
        const recovery = Math.min(C.ENERGY_OVERFLOW_STAM_CAP, overflow / C.ENERGY_PER_STAMINA);
        p.stamina = Math.min(C.STAM_MAX, p.stamina + recovery);
      }
      // The two buttons can light up at different balances.
      if (p.kit.act.some(id => {
        if (!id) return false;
        const need = YY.skillEnergyCost(p,id,this.courtMode);
        return was < need && p.energy >= need;
      })) this.emit({ type: 'skillReady', p: p.idx });
    }

    chargeRally(dt) {
      if (!this.skillsOn || this.practice) return;
      const limit = C.ENERGY_RALLY_CAP / C.ENERGY_RALLY_RATE;
      if (this.rallyFlightTime >= limit) return;
      const before = Math.floor(this.rallyFlightTime * C.ENERGY_RALLY_RATE + 1e-9);
      this.rallyFlightTime = Math.min(limit, this.rallyFlightTime + dt);
      const earned = Math.floor(this.rallyFlightTime * C.ENERGY_RALLY_RATE + 1e-9) - before;
      if (earned > 0) for (const p of this.players) {
        if (p.kit && (p.kit.act.length || p.passive)) this.gainEnergy(p, earned);
      }
    }

    creditSmash() {
      const s = this.shuttle;
      if (!s.smashEnergy) return;
      s.smashEnergy = false;
      this.gainEnergy(this.players[s.lastHitter], C.ENERGY_SMASH);
    }

    accountReturn(p, type, q, ctx) {
      const s = this.shuttle;
      const opponentBall = !ctx.serve && !ctx.ownSide && this.phase === 'rally' && s.live && !s.held && !s.netHit &&
        s.lastHitter === 1 - p.idx && s.selfToss !== p.idx && (s.crossedNet || ctx.schoolSteal);
      const fromSetup = !ctx.serve && s.assistSetup === p.idx;
      const actualReturn = opponentBall || fromSetup;
      const alreadyCredited = !opponentBall && !ctx.serve && s.assistCredit === p.idx;
      const assisted = !!ctx.device || !!this.cloneHitting;
      if (opponentBall) this.creditSmash();
      s.smashEnergy = false;
      s.pressuredBy = -1;
      s.assistSetup = ctx.setup && actualReturn ? p.idx : -1;
      s.assistCredit = alreadyCredited ? p.idx : -1;
      if (ctx.serve || ctx.setup || ctx.ownSide || alreadyCredited || (assisted && !actualReturn)) return false;

      if (actualReturn) {
        if (assisted || fromSetup) s.assistCredit = p.idx;
        s.smashEnergy = !!SMASHY[type];
        // Credit pressure only if the very next defensive stroke fails.
        if (opponentBall && !s.isServe && !assisted && (ctx.save || ctx.lowSave ||
          (q < YY.HIT_QUALITY.normal && (ctx.stretch || ctx.incomingDebuff || ATTACK[s.shot])))) s.pressuredBy = s.lastHitter;
        if(this.cupRules)this.cupRules.returned(p,type,q,ctx,assisted,fromSetup);
        else if (this.cupEffects && p.idx === 0) this.cupEffects.hit(type, q, ctx, assisted || fromSetup);
      }
      const energy = C.ENERGY_RETURN + (YY.hitTier(q) === 'perfect' ? C.ENERGY_PERFECT : 0) +
        (ctx.save || ctx.lowSave ? C.ENERGY_SAVE : 0);
      const reward = assisted ? Math.ceil(energy * C.ENERGY_ASSIST_MULTIPLIER) : energy;
      const credit = this.practice ? reward : Math.min(reward, C.ENERGY_RETURN_CAP - this.returnEnergy[p.idx]);
      this.returnEnergy[p.idx] += credit;
      if (credit > 0) this.gainEnergy(p, credit);
      this.rally++;
      return true;
    }

    handlePress(p, pr) {
      if(p.buff.jawBind>0 && this.phase==='rally')return;
      if (this.phase === 'over' || this.phase === 'point') return;
      if(this.cupRules?.press(p,pr))return;
      if(pr.btn==='sketch'){captureSketch(this,p);return;}
      if (pr.btn === 'skill' || pr.btn === 'skill2') { this.useSkill(p, pr.btn === 'skill2' ? 1 : 0, pr); return; }
      if (pr.btn === 'serve') {
        if (this.phase === 'serve' && p.idx === this.server && !this.serving &&
            this.servePowerFor?.includes(p.idx) && YY.SERVE_POWERS.includes(pr.power)) {
          this.startServe(p, pr.power === 'weak' ? 'drop' : 'clear', null, pr.power);
        }
        return;
      }
      const M = this.mods(p);
      if (pr.btn === 'jump') {
        if (M.noJump || YY.serveJumpLocked(this, p.idx)) return;
        if (!p.onGround || p.land > 0) {
          if (!p.onGround && this.phase==='rally' && p.buff.jifeng>0 && !p.cnt.airJ && !p.cnt.rocketAirJ && !(p.buff.prone>0) && !(p.buff.dive>0)) {
            p.cnt.airJ=1;p.jumpBuffer=0;p.vy=this.jumpVelocity(p)*.92;
            this.spend(p,C.JUMP_COST*this.costMul(p,true));
            if(this.skillsOn)this.addEnt('whirl',p.idx,p.x,p.y,.48,{z:p.z||0,w:p.dir});
            this.emit({type:'jump',p:p.idx});return;
          }
          if (!p.onGround && this.phase === 'rally' && !p.cnt.airJ && !p.cnt.rocketAirJ && this.marketGearTier(p) >= 6) {
            p.cnt.rocketAirJ = 1;
            const v = this.jumpVelocity(p);
            this.spend(p, 6 * this.costMul(p, true));
            p.vy = v * 0.92; p.buff.jetHover = 0.36;
            const mv = clamp(this.inputs[p.idx].move || 0, -1, 1);
            if (Math.abs(mv) > 0.25) p.drive = mv * p.dir * 4.8;
            this.addEnt('jetBoost', p.idx, p.x, p.y + 0.4, 0.45);
            this.proc(p, 'jihui', '火箭喷射器 · 二段升空');
            this.emit({ type: 'jump', p: p.idx });
            return;
          }
          if (this.phase === 'rally' && ((p.onGround && p.land > 0) || (p.vy < -1 && p.y < .18))) p.jumpBuffer = C.JUMP_BUFFER;
          return;
        }
        const jump=this.cupRules?.jump(p);
        const v = this.jumpVelocity(p)*(jump?.scale||1);
        const cost = jump?.free?0:C.JUMP_COST * this.costMul(p, true) * this.gearJump(p);
        if (p.stamina < cost) this.emit({ type: 'tired', p: p.idx });
        this.spend(p, cost);
        p.vy = v; p.onGround = false; p.jumpBuffer = 0;
        if (this.phase === 'rally' && this.marketGearTier(p) >= 3) {
          const ex = this.marketGearState(p);
          if (ex.jetCd <= 0) { ex.jetCd = 1.6; p.buff.jetBurst = 0.35; this.addEnt('jetStep', p.idx, p.x, 0.08, 0.32, { dir: Math.sign(p.vx) || p.dir }); }
        }
        this.emit({ type: 'jump', p: p.idx });
        return;
      }
      if (!YY.SERVE_STROKES.includes(pr.btn)) return;
      if (this.phase === 'rally' && this.skSwingBlocked(p, pr.btn, M)) return; // 鱼跃、翻滚、守门、卧推、哨停……此时挥不了拍
      if (this.phase === 'serve') {
        if (p.idx !== this.server || this.serving) return;
        if (YY.isMeterServer(this, p.idx)) {
          // A guest sees an interpolated clock. Accept its recent displayed time.
          const at = pr.serveAt;
          const time = Number.isFinite(at) && at >= 0 && at >= this.serveT - .18 && at <= this.serveT ? at : this.serveT;
          this.startServe(p, pr.btn, null, this.serveMeter(time));
        } else if (!YY.isPowerServer(this, p.idx)) this.startServe(p, pr.btn, null);
        return;
      }
      // One early change of racket face per swing: a readable feint, with no recovery cancel.
      if(this.courtMode!=='3d' && p.swing && !p.swing.rewritten && !p.swing.hit && !p.swing.serve && p.swing.t<.085 && !p.swing.feinted && p.swing.btn!==pr.btn){
        if(pr.btn==='smash'&&p.swing.btn!=='smash')this.spend(p,Math.max(0,C.SWING_POWER_COST-C.SWING_COST)*this.costMul(p,true));
        p.swing.btn=pr.btn;p.swing.feinted=true;p.swing.aim=YY.cleanSkillAim(pr.aim);p.swing.style=this.swingStyle(p,pr.btn);
        for(const e of this.ents)if(e.k==='clone'&&e.o===p.idx&&e.ref===p.swing&&e.sw&&!e.sw.hit){
          Object.assign(e.sw,{btn:p.swing.btn,aim:p.swing.aim,style:p.swing.style,feinted:true});
        }
        return;
      }
      if (p.swing || p.cooldown > 0) {
        const remaining = p.swing ? (p.swing.dur - p.swing.t)/(p.buff.prismThorns>0?.6:1) + (p.swing.hit ? C.SW_RECOVER : C.SW_MISS_RECOVER) : p.cooldown;
        // Keep one chosen stroke through a clean follow-through. Repeated
        // presses only replace that choice and never shorten the recovery.
        const buffer=this.courtMode!=='3d'&&p.swing?.hit&&!p.swing.serve?C.SW_BUFFER+.045:C.SW_BUFFER;
        if (this.phase === 'rally' && remaining <= buffer) {
          p.bufferedShot = pr.btn; p.bufferedAim = YY.cleanSkillAim(pr.aim);
          p.bufferedStrokeAim = YY.cleanSkillAim(pr.strokeAim); p.bufferT = buffer+C.DT;
        }
        return;
      }
      p.bufferedShot = null; p.bufferT = 0;
      this.beginSwing(p, pr.btn, pr.lead, !!pr.paid3D, YY.cleanSkillAim(pr.aim), YY.cleanSkillAim(pr.strokeAim));
    }

    beginSwing(p, btn, lead = 0, paid3D = false, aim = 0, strokeAim = 0) {
      if (p.swing || p.cooldown > 0) return;
      if (!paid3D) this.spend(p, (btn === 'smash' ? C.SWING_POWER_COST : C.SWING_COST) * this.costMul(p, true));
      const s = this.shuttle;
      const vy = s.y - (p.y + C.SHOULDER);
      const kind = vy > 0.25 ? 'over' : vy < -0.4 ? 'under' : 'side';
      // A compact defensive block skips at most two ticks of backswing.
      // It still has to intersect the moving cork inside the legal window.
      if(this.courtMode!=='3d'&&!lead&&this.phase==='rally'&&s.live&&!s.held&&!s.ctl&&
          s.lastHitter!==p.idx&&s.crossedNet&&!s.netHit&&s.speed>10.5&&!s.hide&&!(s.veil>0)&&
          !this.pred?.hidden&&!YY.clubHintHidden?.(this,p.idx)&&!this.ents.some(e=>e.k==='fake'||e.k==='dirty')&&
          this.contactAllowed(p,s)&&this.ringError(p,s)<this.reachFor(p)){
        lead=2*C.DT;
      }
      p.swing = {
        t: clamp(lead || 0, 0, 0.08), btn, kind, dur: Math.max(C.SW_W1 + C.DT, C.SW_DUR * p.st.handling),
        hit: false, prevE: 99, judged: false, serve: false, aim,
      };
      if (strokeAim) p.swing.strokeAim = strokeAim;
      // 疲劳让收拍变慢：下一拍准备不及（击球窗口本身不变，保证判定公平）
      p.swing.dur = Math.max(C.SW_W1 + C.DT, p.swing.dur * this.mods(p).swing * (1 + 0.32 * (1 - this.vigor(p))));
      p.swing.style = this.swingStyle(p, btn);
      this.cupRules?.begin(p,p.swing);
      if (this.ents.length) this.cloneSwing(p, false); // 复制体同步挥拍（可以击球）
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
        const aim = this.courtMode!=='3d' && p.swing && s.live && !s.held && !s.ctl && !s.hide && !(s.veil>0)
          ? YY.clearAim(p,s,this.shuttleScale(),this.env) : null;
        const height=aim?.y ?? h;
        if (height >= 1.7) return mod > 0.5 ? 'flatclear' : 'clear';
        if (d <= 2.6 && height >= 1.1 && mod > 0.5) return 'push';
        return 'lift';
      }
      if (d <= 2.3 && h < 1.95) return h >= 1.2 && mod >= -0.5 ? 'tumble' : 'net';
      if (h >= 1.7) return mod > 0.5 ? 'slice' : 'drop';
      return 'block';
    }

    startServe(p, btn, forceQ, power) {
      const profile = typeof power === 'number' ? serveStrokes[btn] : null;
      const q = power != null ? .7 : forceQ ?? clamp(1 - Math.abs(this.serveMeter() - 0.5) * 2, 0, 1);
      const type = profile?.type || (btn === 'drop' ? 'sserve' : 'lserve');
      this.serving = { t: 0, btn: type, q };
      if (power != null) {
        this.serving.power = power;
        if (profile) this.serving.profile = profile;
        p.vx = 0;
        if (this.courtMode === '3d') p.vz = 0;
      }
      p.swing = { t: 0, btn, kind: 'under', dur: 0.32, hit: true, prevE: 99, judged: true, serve: true, style: this.serving.btn };
    }

    resolvePowerServe(p, type, depth, profile) {
      const s = this.shuttle, env = this.physEnv();
      const clearance = (env?.netH ?? C.NET_H) + C.SHUTTLE_R + .10;
      let vx, vy;
      const start = type === 'lserve' ? YY.clearAngle(s.y, depth - p.dir * s.x, 4.66, env) : profile?.angle ?? 26;
      for (let angle = start; angle <= 76; angle += 4) {
        const speed = YY.solveSpeed(s.x, s.y, p.dir, angle, depth - p.dir * s.x, env);
        const radians = angle * Math.PI / 180;
        vx = Math.cos(radians) * speed * p.dir;
        vy = Math.sin(radians) * speed;
        if (YY.netClear(s.x, s.y, vx, vy, env) >= clearance) break;
      }
      return { type, vx, vy };
    }

    launchServe() {
      const p = this.players[this.server];
      const s = this.shuttle;
      const { btn, q, power, profile } = this.serving;
      s.held = false; s.live = true; s.netHit = false;
      const cork = YY.serveCork2D(.1);
      s.x = p.x + p.dir * cork.x; s.y = cork.y;
      const depth = profile ? lerp(profile.near, profile.far, power) : serveDepth[power];
      const shot = power == null ? this.resolveShot(p, btn, q, true) :
        this.resolvePowerServe(p, btn, lerp(C.SHORT_LINE, this.halfOf(1 - p.idx), depth), profile);
      s.vx = shot.vx; s.vy = shot.vy;
      this.afterHit(p, shot, q, { serve: true, servePower: power });
      this.phase = 'rally';
      for(const artist of this.players)resumeSketch(artist,this.time);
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
      if (s.ctl && s.ctl.k !== 'tether' && !(s.ctl.k === 'orbit' && s.ctl.o === p.idx)) return; // 月亮里绕圈的球：星星自己可以直接挥拍打走
      if (previous && !s.netHit && (!toss || s.tossSkill==='xingmen')) return this.checkSweptContact(p, dt, previous, flightTime);
      if (sw.t < C.SW_W0-(sw.cupEarly||0)) return;
      if (sw.t > C.SW_W1) {
        if (!sw.judged) { sw.judged = true; this.judgeWhiff(p); }
        return;
      }
      // 必须实际越过球网且球头完全进入己方半场；扑救容差不能越网或救回下网球。
      if (!this.contactAllowed(p, s, toss)) { sw.prevE = 99; return; }
      const e = this.ringError(p, s);
      const reach = this.reachFor(p);
      if (e < reach && (e > sw.prevE + 1e-4 || e < 0.07 || sw.t + (sw.stepDt ?? dt) > C.SW_W1)) {
        this.doHit(p, sw, e, reach);
        return true;
      }
      sw.prevE = e;
    }

    // The real contact solver can wait several ticks for closest approach.
    // During that interval a reachable prop must leave the same swing available.
    reserveShuttleSwing(p) {
      const s = this.shuttle, toss = s.selfToss === p.idx;
      if (this.phase !== 'rally' || !s.live || s.held ||
          s.y <= C.SHUTTLE_R || (s.lastHitter === p.idx && !toss)) return false;
      if (s.ctl && s.ctl.k !== 'tether' && !(s.ctl.k === 'orbit' && s.ctl.o === p.idx)) return false;
      return this.contactAllowed(p,s,toss) && this.ringError(p,s) < this.reachFor(p);
    }

    checkSweptContact(p, dt, previous, flightTime) {
      const sw = p.swing, s = this.shuttle, swingDt = sw.stepDt ?? dt, startT = sw.t - swingDt;
      const duration = Math.max(1e-12, flightTime), endU = Math.min(1, flightTime / dt);
      const lo = Math.max(0, (C.SW_W0 - (sw.cupEarly||0) - startT) / swingDt), hi = Math.min(endU, (C.SW_W1 - startT) / swingDt);
      const old = previous.players[p.idx], end = { x: s.x, y: s.y };
      let best = null, lastE = 99;
      if (hi >= lo) {
        const relative = Math.hypot(end.x - previous.x - (p.x - old.x), end.y - previous.y - (p.y - old.y));
        const n = Math.max(2, Math.min(96, Math.ceil(relative / 0.025)));
        for (let i = 0; i <= n; i++) {
          const u = lo + (hi - lo) * i / n, f = Math.min(1, u * dt / duration);
          const q = { x: YY.lerp(previous.x, end.x, f), y: YY.lerp(previous.y, end.y, f) };
          if (!this.contactAllowed(p, q) || q.y <= C.SHUTTLE_R + 1e-8) continue;
          const player = { dir: p.dir, cnt:p.cnt, x: YY.lerp(old.x, p.x, u), y: YY.lerp(old.y, p.y, u) };
          const e = this.ringError(player, q); lastE = e;
          if (!best || e < best.e) best = { e, u, q, player };
        }
      }
      const reach = this.reachFor(p);
      if (best && best.e < reach && (best.e < 0.07 || lastE > best.e + 1e-4 ||
          best.e > sw.prevE + 1e-4 || sw.t + (sw.stepDt ?? dt) > C.SW_W1)) {
        const pose = { x: p.x, y: p.y, onGround: p.onGround }, time = sw.t;
        s.x = best.q.x; s.y = best.q.y;
        p.x = best.player.x; p.y = best.player.y; p.onGround = p.y <= 0;
        sw.t = startT + best.u * swingDt;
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
      const s = this.shuttle, st = p.st, M = this.mods(p), fast = s.speed > 10.5;
      let reach = fast ? C.REACH_FAST * st.defense * M.reachFast : C.REACH * st.reach;
      if (fast && (s.shot === 'drive' || s.shot === 'halfsmash')) reach *= 1.12;
      if (s.lever > 1 && s.lastHitter !== p.idx) reach *= 1 - 0.08 * (s.lever - 1); // 加了杠杆的杀球更难接
      else if (fast && s.shot === 'smash') reach *= 0.9;
      if (M.netReach !== 1 && Math.abs(p.x) < 2.5) reach *= M.netReach;
      if (s.selfToss === p.idx && s.tossSkill!=='xingmen') reach *= 1.25; // 自抛的球就在头顶：好找点
      if (s.bun && s.lastHitter !== p.idx) reach *= 1.25; // 大肉包：体积大，好接
      if (s.replacedBy === p.idx && s.lastHitter !== p.idx) reach *= 1.12; // 查找替换后的机会球更好够到
      const value=reach * M.reach * (0.9 + 0.1 * this.vigor(p));
      return this.cupRules?.reach(p,value)??value; // 累了够球范围变小
    }

    judgeWhiff(p) {
      const s = this.shuttle;
      if (!s.live || s.netHit || s.lastHitter === p.idx) return;
      const dx = s.x - p.x, dy = s.y - (p.y + C.SHOULDER);
      const dz=this.courtMode==='3d'?s.z-p.z:0;
      const r = Math.hypot(dx, dy,dz);
      const approaching = dx*(s.vx-p.vx)+dy*(s.vy-p.vy)+dz*((s.vz||0)-(p.vz||0)) < 0;
      if (r > 4.5) {
        this.emit({ type: 'whiff', p: p.idx, label: '挥空：球还远' });
        this.skWhiff(p,approaching,dy);
        return;
      }
      let label;
      if (r > C.ARM + C.REACH + 0.9) label = approaching ? '挥拍太早' : '没够到';
      else label = approaching ? '挥拍太早' : '挥拍太晚';
      this.emit({ type: 'whiff', p: p.idx, label });
      this.skWhiff(p, approaching, dy);
    }

    doHit(p, sw, e, reach) {
      const s = this.shuttle;
      const artist=this.players[1-p.idx];
      const observed=artist.passive==='suxieben'&&this.phase==='rally'&&!this.cloneHitting&&!sw.serve&&
        s.lastHitter===artist.idx&&s.crossedNet&&s.selfToss!==p.idx&&!YY.teacherConcealed?.(this,p);
      if(observed)triggerPreparedRewrite(this,artist,p,sw);
      if(this.cupRules?.hold(p,sw,e,reach))return;
      sw.hit = true;
      const M = this.mods(p), b = p.buff;
      const repTiming = s.replacedBy === p.idx && s.lastHitter !== p.idx ? 1.2 : 1;
      let tq = clamp(1 - Math.abs(sw.t - C.SW_SWEET) / (0.1 * M.timing * repTiming * (this.cupRules?.timing(p,e,reach)??1)), 0, 1);
      const pq = clamp(1 - e / (reach || C.REACH), 0, 1);
      const rt = rTrait(p), gt = p.gt || (p.gt = freshGT()), gfx = [];
      if (rt && rt.k === 'steady' && tq < 1) { if (tq < 0.8) gfx.push('steady'); tq = 1 - (1 - tq) * (1 - rt.v); } // 柔风·初晴：时机误差的损失减少
      let q = YY.baseContactQuality(pq, tq);
      const inSpeed = s.speed, inShot = s.shot;
      const ctx = { save: false, lowSave: false, incomingSpeed: inSpeed };
      if (inSpeed > 11 && inShot === 'smash') { q *= 1 - 0.38; ctx.save = true; } // 接跳杀：回球质量明显下降
      if (s.y < 0.45) { q *= 1 - 0.15; ctx.lowSave = true; }
      if ((ctx.save || ctx.lowSave) && this.marketGearTier(p) >= 4) { q = Math.min(1, q + 0.16); } // 动力战衣：接杀/救险稳拍
      // 跑动中勉强击球：速度越快，回球质量越差（防侧翻鞋可减轻）
      const lunge = clamp((Math.hypot(p.vx, p.vz || 0) - 2.2) / 3, 0, 1) * p.st.lunge;
      if (lunge > 0 && !this.cupRules?.steady(p)) { q *= 1 - 0.3 * Math.min(1, lunge); ctx.stretch = true; }
      const oq = s.oppQ == null ? 1 : s.oppQ;
      if (oq < 1) { q *= oq; ctx.incomingDebuff = true; }
      if (inShot === 'tumble') ctx.tumbled = true;
      if (b.tripped > 0) { q *= 0.7; ctx.tripped = true; } // 被弹线绊了一下：接球姿态变形
      // 体能不足：拍面控制变差（力竭时质量约打八五折）
      const vig = this.vigor(p);
      if (vig < 1) { q *= 0.85 + 0.15 * vig; if (vig < 0.35) ctx.tired = true; }
      q = clamp(q + M.qAdd, 0, 1);
      if (M.qMin) q = Math.max(q, M.qMin);
      if (s.selfToss === p.idx) {
        if(s.tossSkill!=='xingmen')q = Math.max(q, s.tossSkill === 'huiguo' ? 0.85 : s.tossSkill === 'jieli' ? (s.relayQ || 0.75) : s.tossSkill==='youyou'?.82:0.7);
        ctx.skill = s.tossSkill || 'zipao';
      }
      if(this.cupRules)q=this.cupRules.quality(p,sw,q,ctx,e,reach);
      q = this.skHitQ(p, q, ctx); // 控球与下一拍准备
      if(sw.strike3D?.receive){
        const step=sw.strike3D.step,low=clamp((1.40-(s.y-p.y))/.95,0,1);
        q*=1-.22*low;
        if(step){q=Math.min(.82,q*(1-.30*step.length));ctx.stretch=true;}
      }
      if (sw.clubSlide) {
        q = Math.min(q, .82);
        ctx.clubQ = q;
        ctx.skill = 'liubai';
      }
      if (ctx.circusFloor) q = Math.max(q, ctx.circusFloor);
      // 器械特性要用的触球情况（resolveShot 只读取，不改状态）
      gt.hq = { pq, tq, counter: !!SMASHY[inShot] && s.lastHitter !== p.idx && p.onGround && Math.abs(p.vx) < 1.2 && pq >= 0.7 };
      const prevHitter = s.lastHitter;
      if(s.cupLeaf) delete s.cupLeaf;
      if(s.cupAir)delete s.cupAir;
      s.rocket = null; // Solve the outgoing stroke in its own air, after receiving the incoming rocket.
      const shot = this.resolveShot(p, sw.btn, q, false);
      gt.hq = null;
      if (shot.gtk) gfx.push(...shot.gtk);
      if (!this.replaceShot(p, shot, ctx)) this.skShot(p, shot, ctx);
      this.cupRules?.shot(p,shot,q,ctx,sw);
      const deltaZ=s.space3D?(shot.vz??s.vz)-s.vz:0;
      if(ctx.geoLine||p.cnt.school?.ready>0){
        const pace=s.space3D?YY.COURT3D.flightPace:1;
        ctx.incoming=[s.vx*pace,s.vy*pace,(s.vz||0)*pace];
      }
      ctx.impactForce=clamp(Math.hypot(shot.vx-s.vx,shot.vy-s.vy,deltaZ)*(s.space3D?YY.COURT3D.flightPace:1)/56,0,1);
      s.vx = shot.vx; s.vy = shot.vy;
      sw.kind = s.y > p.y + C.SHOULDER + 0.25 ? 'over' : s.y < p.y + C.SHOULDER - 0.4 ? 'under' : 'side';
      if (sw.style !== shot.type || shot.type === 'smash') { sw.fromStyle = sw.style; sw.fromDur = sw.dur; }
      sw.style = shot.type; // 从预判球路平滑过渡到实际球路的随挥
      s.oppQ = shot.type === 'tumble' ? 0.82 : 1;
      const back = Math.abs(p.x);
      // 完美甜区击球动作放松省力（额外省 30% 体力）并立刻恢复回气；勉强失位捞球额外吃力
      const timingEff = q >= .85 ? (C.STAM_PERFECT_EFF || .70) : 1;
      if (shot.type === 'smash') {
        sw.dur = C.SW_SMASH_DUR * p.st.handling * this.mods(p).swing * (1 + 0.32 * (1 - vig));
        p.slow = 0.22;
        if(!ctx.cupFreeSmash)this.spend(p, C.SMASH_COST * timingEff * this.costMul(p, false) * (ctx.replacedCounter ? 0.5 : 1));
        this.hitstop = 2 * C.DT;
      } else if (shot.type === 'kill' || shot.type === 'halfsmash') {
        if(!ctx.cupFreeSmash)this.spend(p, C.SMASH_COST * 0.35 * timingEff * this.costMul(p, false) * (ctx.replacedCounter ? 0.5 : 1));
        this.hitstop = (shot.type === 'kill' ? 2 : 1.5) * C.DT;
      } else if (shot.type === 'drive' && q >= .4 && ctx.impactForce >= .35) {
        this.hitstop = (q >= .85 ? 1.5 : 1) * C.DT;
      } else if (!s.space3D && shot.type === 'clear' && q >= .85 && ctx.impactForce >= .58) {
        // 后场扎实击中时给触球画面多一个物理步，普通过渡球不停顿。
        this.hitstop = C.DT;
      }
      if(ctx.skill==='weichui'&&this.courtMode!=='3d')this.hitstop=4*C.DT;
      // 发力球：高远、挑球、推后场要全身发力，后场起跳点越深越累
      if (shot.type === 'clear' || shot.type === 'lift' || shot.type === 'flatclear' || shot.type === 'push')
        this.spend(p, C.STAM_POWER * timingEff * (back > 5 ? 1.5 : 1) * this.costMul(p, true), false);
      // 跑动中弓步够球、下手救低球：腿部负荷大；失位勉强捞球再多耗体并拉长回气延迟
      if (ctx.stretch || ctx.lowSave) this.spend(p, C.STAM_LUNGE * timingEff * this.costMul(p, true), false);
      if (q < .4 && !ctx.serve && !ctx.device) {
        this.spend(p, (C.STAM_STRAIN_COST || 1.4) * this.costMul(p, true), false);
        p.stamDelay = Math.max(p.stamDelay, C.STAM_DELAY * 1.25);
      } else if (q >= .85 && !SMASHY[shot.type] && !ctx.serve && !ctx.device) {
        p.stamDelay = 0;
      }
      // 雷霆·赤脊：自己的高远球被对手在后场接到 → 对手下一拍跳杀加速的机会属于“我”
      const other = this.players[1 - p.idx], ot = rTrait(other);
      if (ot && ot.k === 'press' && prevHitter === other.idx && (inShot === 'clear' || inShot === 'flatclear') && Math.abs(s.x) >= 4.4 && !other.gt.press) {
        other.gt.press = 1; this.emit({ type: 'gear', p: other.idx, k: 'pressReady', x: other.x, y: other.y + 2 });
      }
      if (rt && rt.k === 'press' && gt.press && !shot.gtk?.includes('press')) gt.press = 0; // 改打其他球路：这次机会用掉了
      this.afterHit(p, shot, q, ctx);
      if(observed){
        const until=this.time+sketchRules.window;
        artist.cnt.seenStroke={btn:sw.btn,hit:this.hitCount,until,used:!!sw.rewritten};
        const photo=artist.cnt.sketch;
        if(photo?.until>this.time&&photo.stroke===sw.btn&&!sw.rewritten)photo.gaifengUntil=until;
      }
      // 疾风·切羽：接住扣杀，本次剩余收拍时间缩短
      if (rt && rt.k === 'quick' && SMASHY[inShot] && prevHitter !== p.idx && p.swing === sw) { sw.dur -= Math.max(0, sw.dur - sw.t) * rt.v; gfx.push('quick'); }
      for (const k of gfx) this.emit({ type: 'gear', p: p.idx, k, x: s.x, y: s.y, z:s.z??0, vx:s.vx, vy:s.vy, vz:s.vz??0 });
    }

    afterHit(p, shot, q, ctx) {
      const s = this.shuttle;
      this.accountReturn(p, shot.type, q, ctx);
      // Capture the incoming ownership before afterHit overwrites it. A personal
      // follow-up still consumes its skill, but is not a second passive reward.
      if(this.courtMode!=='3d'||p.market||p.cnt.garden)ctx.manualReturn=!ctx.serve&&!ctx.device&&!ctx.ownSide&&!this.cloneHitting&&s.lastHitter===1-p.idx&&s.crossedNet&&s.selfToss!==p.idx;
      s.reel=null;
      if(this.courtMode!=='3d'&&ctx.manualReturn&&s.live&&!s.held&&!s.netHit){
        const spool=this.entOf('reel',p.idx);
        if(spool&&spool.t>0&&spool.stroke==null){
          // 只给这次亲手回球挂线，保留挥拍解算的初速度与落点。
          spool.stroke=this.hitCount+1;spool.t=SKD('youyou').dur;
          ctx.skill='youyou';
          if(this.hasPassive(p,'jixie'))p.buff.overclock=3;
        }
      }

      if(this.hasPassive(p,'jiyao')&&p.swing&&!this.cloneHitting&&!ctx.serve&&!ctx.device&&
        s.selfToss===p.idx&&(s.tossSkill==='tianan'||s.tossSkill==='fanlun')){
        this.gainEnergy(p,9);p.stamina=Math.min(C.STAM_MAX,p.stamina+8);
        this.proc(p,'jiyao','谢幕 · +9能 +8体');
        paperBurst(this,{o:p.idx,x:p.x,y:p.y+1.1,z:p.z,sid:'jiyao',dir:p.dir},'bow');
      }
      if(ctx.manualReturn && p.swing && p.cnt.garden) markBotanyHit(this,p,p.swing);
      ctx.incomingType = s.shot; ctx.incomingSkill = s.skillTag;
      if(s.ctl?.k==='orbit'){
        const moon=this.entOf('moon',s.ctl.o);
        if(moon)this.dropEnt(moon);
      }
      if(this.cupEffects)s.cupDevice=!!ctx.device||!!this.cloneHitting||!!ctx.ownSide;
      s.skillTag = ctx.skill || null; s.cloneBy = this.cloneHitting && this.cloneHitting.o === p.idx ? p.idx : null; // 复制体打出的球：落在己方半场可弹起一次
      s.warpedBy=null;
      s.lastHitter = p.idx;
      s.rocket = ctx.rocketShot || null;
      s.netImpact = null;
      s.netHit = false;
      s.crossedNet = false;
      s.shot = shot.type;
      s.isServe = !!ctx.serve;
      if(this.skillsOn&&this.gravKit(p))s.grav={o:p.idx};
      else if(ctx.serve)s.grav=null;
      s.gravPulse=0;s.gravTried=false;
      s.speed = s.space3D ? Math.hypot(s.vx,s.vy,s.vz) : Math.hypot(s.vx,s.vy);
      s.hitX = s.x;
      // 绘制和联机快照使用实际接触点，发球也遵循同一条路径。
      if (p.swing && !ctx.device) {
        p.swing.contact = { x:s.x,y:s.y,t:p.swing.t,...(s.space3D?{z:s.z}:{}) };
        p.swing.q=q;p.swing.tier=YY.hitTier(q);
        if(ctx.impactForce!=null)p.swing.contact.force=ctx.impactForce;
      }
      if(this.courtMode!=='3d' && (shot.type==='smash'||shot.type==='clear') && !p.onGround && p.swing?.contact && !ctx.device && !this.cloneHitting)
        p.motion.scissor=0;
      p.lastShot = shot.type;
      p.flash = 0.15;
      const receiver = this.players[1 - p.idx];
      if (receiver.onGround) receiver.motion = { ...receiver.motion, split: .18 };
      s.selfToss = -1; s.relayQ = 0; s.ctl = null; s.ver = (s.ver || 0) + 1; s.path = [];
      if(ctx.cupLeaf) s.cupLeaf=s.ver;
      if(ctx.cupAir)s.cupAir={...ctx.cupAir,ver:s.ver};
      if(s.tossSkill==='xingmen'||s.tossSkill==='yueliang')s.tossSkill=null;
      this.hitCount++;
      if (ctx.serve) { s.fire = false; s.feint = 0; s.meteor = false; s.crawl = false; s.wobble = false; s.oppQ = 1; }
      s.hide = false; s.veil = 0;
      const st = this.stats[p.idx];
      st.hits++;
      if (q >= 0.85) st.perfect++;
      if (shot.type === 'smash' || shot.type === 'halfsmash') st.smash++;
      if (ctx.save || ctx.lowSave) st.saves++;
      this.history[p.idx].push(YY.SHOT_CAT[shot.type] || shot.type);
      if (this.history[p.idx].length > 6) this.history[p.idx].shift();
      if(s.space3D)this.rePred();
      else{
        this.pred=YY.simulate(s.x,s.y,s.vx,s.vy,6,true,false,this.physEnv(),s);
        this.pred.t0=this.time;this.pred.hidden=this.hintHidden();
      }
      this.skAfterHit(p, shot, q, ctx);
      this.cupRules?.launched(p,ctx);
      if (!ctx.serve) this.gearAfterHit(p, shot);
      const tier = YY.hitTier(q);
      const label = ctx.servePower != null ? '发球' : tier === 'perfect' ? '完美' : tier === 'normal' ? '正常' : '勉强';
      ctx.hitEvent={
        type: 'hit', p: p.idx, shot: shot.type, name: ctx.serve && shot.type === 'drive' ? '发抽球' : YY.SHOT_NAMES[shot.type], q, label,
        ...(!ctx.device&&!this.cloneHitting&&p.swing?.btn?{btn:p.swing.btn}:{}),
        ...(ctx.servePower != null ? { servePower: ctx.servePower } : {}),
        ...(ctx.impactForce != null ? { impactForce:ctx.impactForce } : {}),
        speed: s.speed, x: s.x, y: s.y, vx: s.vx, vy: s.vy, reason: shot.reason || null,
        save: ctx.save, lowSave: ctx.lowSave, serve: !!ctx.serve, weak: q < .4, highSmash: shot.type === 'smash' && s.y >= 2.9 && q >= .6,
        skill: ctx.skill || null, ...(ctx.rocketShot?{rocket:ctx.rocketShot,displaySpeed:s.speed*this.shuttleScale()*C.SPEED_DISPLAY}:{}), ...(ctx.edit ? { edit:ctx.edit } : {}), ...(ctx.office?{office:ctx.office}:{}), burned: !!ctx.burned, fire: !!s.fire, meteor: !!s.meteor || !!s.crawl, tumbled: !!ctx.tumbled, hurt: !!ctx.meteor,
        cursed: !!ctx.cursed, guard: ctx.guard || null, device: !!ctx.device, big: !!ctx.big, gust: !!ctx.gust,
      };
      this.emit(ctx.hitEvent);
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
      const swipe = this.courtMode==='3d' && !opt?.device && p.swing?.strokeAim;
      const mod = clamp(swipe ? swipe.y : this.inputs[p.idx].move, -1, 1); // +1 = 向网，-1 = 向后
      const st = p.st, fire = false, pro = false;
      const M = isServe ? BASE_MOD : this.mods(p);
      const atk = M.shot;
      // 对手半场被缩短（坐标平移、短场练习）：深球按比例收进来，但击球质量越差越容易出界
      const oh = this.halfOf(1 - p.idx), short = oh < C.HALF - 0.05;
      const fit = (t) => !short || t <= oh - 0.6 ? t : (oh - 0.6) + (t - (oh - 0.6)) * 0.3 + (1 - q) * 0.9;
      const lowReceive=!isServe&&!opt?.device&&p.swing?.strike3D?.receive&&s.y-p.y<.90;
      const {type,reason}=isServe ? {type:btn,reason:null} : lowReceive ? {type:'lift',reason:'低位救球'} : YY.strokeSelection(this,p,btn,s,mod,q);

      // 器械特性：落点误差（细针落点、精确解、第三种答案）与出球加速（压后再杀、借势反抽）
      const gk = isServe ? null : this.gearShotMods(p, type);
      if (this.courtMode === '3d') return this.spatialShot(p,type,q,isServe,opt,gk,reason);
      const ek = gk ? gk.err : 1, boost = gk ? gk.spd : 1;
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
      let ang, speed, target, top;
      const prep = type === 'clear' && !opt?.device
        ? YY.clearPreparation(p.swing?.t ?? C.SW_SWEET, h - p.y, (s.x - p.x) * dir) : 1;
      const tNoise = gauss(this.opt.random) * miss * 0.45 * ek;
      const solveUp = (a0, tgt, margin) => {
        // 固定角度求速度；若过网高度不足则小步抬高角度，保持贴合真实弧线
        const power=isServe||opt?.device?1:YY.botanyPower(p);
        if(power!==1)tgt=clamp(tgt*power,.45,oh-.1);
        // 划动控深浅也要重算仰角，否则打得越远，弧顶越容易飞出画面。
        let a = (top == null ? a0 : YY.clearAngle(h, tgt + back, top, senv)) - (power-1)*16, v = 0;
        // 低位救球按球头先碰到的网带近沿抬拍，避免中心线已过网却撞到网面。
        if (type === 'lift' && h < C.NET_CLEAR && back > C.SHUTTLE_R) {
          const near = Math.atan2(C.NET_CLEAR + .06 - h, back - C.SHUTTLE_R);
          a = Math.max(a, Math.min(78, near * 180 / Math.PI));
        }
        for (let k = 0; k < 22; k++) {
          v = YY.solveSpeed(s.x, s.y, dir, a, tgt + back, senv);
          const rad = (a * Math.PI) / 180;
          const ny = YY.netClear(s.x, s.y, v * Math.cos(rad) * dir, v * Math.sin(rad), senv);
          if (ny >= C.NET_CLEAR + margin) break;
          if (a >= 72 || k === 21) break;
          a = Math.min(72, a + 3);
        }
        return [a, v];
      };

      switch (type) {
        case 'clear':
          // 充分蹬转才能压到底线。靠近球网时不强求在网口就达到弧顶。
          top = 4.8 - .48 * miss - .32 * weak - .38 * (1 - prep);
          target = fit(Math.min(6.36, 6.08 - miss * 1.95 + tNoise + deep - .65 * (1 - prep)));
          [ang, speed] = solveUp(null, target, .10);
          break;
        case 'flatclear':
          // 平高球：角度更低、水平初速更猛，靠强空气阻力急减速压进底线界内
          target = fit(Math.min(6.38, 6.32 - miss * 1.75 + tNoise + deep * 0.7));
          [ang, speed] = solveUp(h > 2.6 ? 12 : 15, target, 1.4);
          break;
        case 'lift':
          target = fit(Math.min(6.32, 6.10 - miss * 2.2 + tNoise + deep));
          top = 4.68 - .4 * miss - .45 * weak;
          [ang, speed] = solveUp(null, target, .12);
          break;
        case 'drop':
          target = 1.45 - miss * 0.35 + tNoise * 0.55 + (d > 5.3 ? 0.2 : 0);
          [ang, speed] = solveUp(h > 2.6 ? -2 : 4, Math.max(0.5, target), 0.12);
          break;
        case 'slice':
          target = 2.05 - miss * 0.35 + tNoise * 0.55;
          [ang, speed] = solveUp(h > 2.6 ? -6 : -1, Math.max(0.6, target), 0.09);
          break;
        case 'net':
          target = 0.70 + miss * 0.65 + Math.abs(tNoise) * 0.45;
          [ang, speed] = solveUp(h > 1.5 ? 32 : 58, target, 0.05);
          break;
        case 'tumble':
          // 搓球：贴着网带翻滚过网，落点极近
          target = 0.52 + miss * 0.48 + Math.abs(tNoise) * 0.32;
          [ang, speed] = solveUp(h > 1.5 ? 24 : 48, target, 0.03);
          break;
        case 'push':
          target = fit(Math.min(6.15, 5.75 - miss * 1.65 + tNoise + deep * 0.5));
          [ang, speed] = solveUp(h > 1.45 ? 18 : 22, target, 0.24);
          break;
        case 'kill': {
          speed = (24 + 10 * q) * st.power * (fire ? 1.22 : 1) * atk * M.kill * pace;
          target = clamp(oppD + (oppD < 3 ? 1.6 : -0.9), 1.4, 3.4) + tNoise * 0.4;
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -70, 0, senv);
          for (let k = 0; k < 18; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.05) break;
            ang += 2;
          }
          break;
        }
        case 'halfsmash': {
          // 点杀：不起跳、出手快，球速和下压明显强于平抽，但弱于重跳杀
          speed = (28 + 10 * q) * st.power * (fire ? 1.22 : 1) * atk * pace;
          target = fit(clamp(oppD < 3.4 ? oppD + 1.3 : oppD - 1.0, 2.0, 4.7) + tNoise);
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -42, 8, senv);
          for (let k = 0; k < 18; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.08) break;
            ang += 2;
          }
          break;
        }
        case 'block':
          target = 1.45 + tNoise * 0.55;
          [ang, speed] = solveUp(h > 1.5 ? 18 : 36, Math.max(0.6, target), 0.18);
          break;
        case 'smash': {
          // 跳杀：全场初速最爆裂的一拍，离网越近下压越凶
          speed = (42 + 16 * q) * (1 + clamp((h - C.SMASH_MIN_Y) / 1.5, 0, 1) * .20 * q) * (d < 3.6 ? 1.08 : d > 5.2 ? 0.92 : 1) * st.power * atk * M.smash * pace * boost;
          // 自动瞄向对手站位的空当一侧；偏离距离取决于击球质量
          const off = 1.0 + 0.9 * q + (d < 3.6 ? 0.4 : 0);
          let deep = oppD < 3.4;
          if (mod > 0.5) deep = false;
          else if (mod < -0.5) deep = true;
          target = clamp(oppD + (deep ? off : -off), 1.7, 5.7);
          target = fit(Math.min(target + tNoise, 6.3));
          ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -55, 8, senv);
          // 过网检查
          for (let k = 0; k < 18; k++) {
            const rad = (ang * Math.PI) / 180;
            if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.08) break;
            ang += 2;
          }
          break;
        }
        case 'drive':
          // 平抽：低平凌厉的快速抽击，贴网穿透、后段随空气阻力急减速压进界内
          speed = (27 + 11 * q) * st.power * atk * pace * boost;
          target = fit((oppD < 3.3 ? 4.9 : 3.8) + tNoise);
          // 击球点低或强力反抽时自动微调，保证平抽高速贴网又压在界内
          for (let tries = 0; tries < 10; tries++) {
            ang = YY.solveAngle(s.x, s.y, dir, speed, target + back, -18, 26, senv);
            for (let k = 0; k < 18; k++) {
              const rad = (ang * Math.PI) / 180;
              if (YY.netClear(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), senv) >= C.NET_CLEAR + 0.09) break;
              ang += 2;
            }
            const rad = (ang * Math.PI) / 180, land = YY.simulate(s.x, s.y, speed * Math.cos(rad) * dir, speed * Math.sin(rad), 6, false, false, senv).landX;
            if (land * dir <= oh - 0.30) break;
            speed *= 0.92;
          }
          break;
        case 'lserve':
          target = fit(Math.min(6.25, 5.95 - miss * 2.1 + tNoise * 0.55));
          top = 4.66 - .42 * miss;
          [ang, speed] = solveUp(null, target, .10);
          break;
        case 'sserve':
          target = 2.38 + tNoise * 0.38;
          [ang, speed] = solveUp(28, target, 0.10);
          break;
        default:
          [ang, speed] = solveUp(44, 4, 0.5);
      }

      // Explicit 2D racket-face control. Preserve the selected shot family and its risks.
      // Up-swipe drives deeper; down-swipe plays shorter. Solvers use the same physics as play.
      const face=this.courtMode!=='3d'&&!isServe&&!opt?.device?p.swing?.aim:null;
      let manualAttack = false;
      if(face&&typeof face==='object'&&Math.abs(face.y)>.18&&Number.isFinite(target)){
        const a=ang,v=speed;
        if (PLACED_ATTACK.has(type)) {
          // 默认球路可能已为过网抬角：以修正后的真实落点为基准，避免下划越过安全边界。
          const rad = ang * Math.PI / 180;
          const base = YY.simulate(s.x, s.y, Math.cos(rad)*speed*dir, Math.sin(rad)*speed, 6, false, true, senv);
          const depth = clamp(clamp(dir*base.landX,.45,oh-.3)+face.y*1.35,.45,oh-.3);
          if (type !== 'drive') speed *= 1 + Math.min(0,face.y)*.18; // 收短适当收力，低点平抽保留穿越速度。
          ang = YY.solveAngle(s.x,s.y,dir,speed,depth+back,type==='drive'?-20:-70,type==='drive'?30:8,senv);
          manualAttack = Number.isFinite(ang+speed);
        } else {
          const depth=clamp(target+face.y*(TOUCHY[type]?.8:1.35),.45,oh-.3);
          [ang,speed]=solveUp(ang,depth,top != null ? .10 : .06);
        }
        if(!Number.isFinite(ang+speed)||!manualAttack&&speed>115){ang=a;speed=v;manualAttack=false;}
      }
      // 击球误差：质量越低，角度与力度越不稳定
      const sa = miss * (type === 'net' || type === 'drop' || type === 'sserve' ? 5.5 : 4) * ek;
      const ss = miss * 0.09 * ek;
      ang += gauss(this.opt.random) * sa;
      speed *= 1 + gauss(this.opt.random) * ss;
      if (q < 0.2) speed *= 0.86;
      if (top != null) {
        // 限制的是击球瞬间能传给球的速度。贴网陡挑宁可落短，飞行途中不改速度或位置。
        const ceiling = (type === 'lift' ? 54 : 31 + 36 * prep) * st.power * pace;
        speed = YY.clearSpeed(s.x, h, dir, ang, Math.min(speed, ceiling), senv);
      }
      // 在最终角度/速度上检查，防止收短重算或普通击球误差覆盖过网修正。
      if (manualAttack && q >= .4) [ang,speed] = fitManualAttack(s.x,s.y,dir,ang,speed,oh,senv);
      const rad = (ang * Math.PI) / 180;
      const attack = type === 'smash' || type === 'kill' || type === 'halfsmash';
      return { type, reason, attack, vx: Math.cos(rad) * speed * dir, vy: Math.sin(rad) * speed, gtk: gk && gk.keys.length ? gk.keys : null };
    }

    // ================= 器械特性 =================
    /** 本拍的落点误差倍率与出球速度倍率（纯计算：只读 p.gt.hq 等状态） */
    gearShotMods(p, type) {
      const gt = p.gt, hq = gt && gt.hq, rt = rTrait(p);
      const out = { err: 1, spd: 1, keys: [] };
      if (!rt || !hq) return out;
      if (rt.k === 'needle' && (type === 'tumble' || type === 'net') && hq.pq >= 0.7) { out.err *= 1 - rt.v; out.keys.push('needle'); }
      if (rt.k === 'precise' && hq.pq >= 0.7 && hq.tq >= 0.85) { out.err *= 1 - rt.v; out.keys.push('precise'); }
      if (rt.k === 'third') {
        const c = CAT3[type], h = gt.cats, a = h[h.length - 1], b = h[h.length - 2];
        if (c && a && b && c !== a && c !== b && a !== b) { out.err *= 1 - rt.v; out.keys.push('third'); }
      }
      if (rt.k === 'press' && gt.press && type === 'smash') { out.spd *= 1 + rt.v; out.keys.push('press'); }
      if (rt.k === 'counter' && hq.counter && type === 'drive') { out.spd *= 1 + rt.v; out.keys.push('counter'); }
      return out;
    }
    /** 亲手回球（非发球）之后：记录球路、布置球鞋特性的触发条件 */
    gearAfterHit(p, shot) {
      const gt = p.gt, s = this.shuttle, st = sTrait(p), rt = rTrait(p);
      gt.pend = s.ver;
      if (rt && rt.k === 'third') { gt.cats.push(CAT3[shot.type] || '?'); if (gt.cats.length > 3) gt.cats.shift(); }
      if (rt && rt.k === 'press' && shot.type === 'smash') gt.press = 0;
      if (st) {
        if (st.k === 'home' && !(gt.cd.home > 0)) gt.home = 1;
        if (st.k === 'retreat' && !(gt.cd.retreat > 0) && Math.abs(s.hitX) <= 2.3) gt.back = 1;
        if (st.k === 'calm' && SMASHY[shot.type]) { gt.calm = 0; gt.calmOn = 0; }
      }
      const o = this.players[1 - p.idx], os = sTrait(o); // 逐月·后撤：对手真实回球后的 0.6 秒
      if (os && os.k === 'moon') o.gt.moonW = os.w;
    }
    /** 每个物理步：球成功过网时结算“过网后”的特性 */
    gearStep() {
      const s = this.shuttle;
      if (this.phase !== 'rally' || !s.live || !s.crossedNet || s.netHit || s.lastHitter < 0 || this.gtOver === s.ver) return;
      this.gtOver = s.ver;
      const p = this.players[s.lastHitter], gt = p.gt, rt = rTrait(p);
      if (!gt || gt.pend !== s.ver) return;
      if (rt && rt.k === 'tide') { // 潮汐·长歌：每 3 次成功过网恢复体力
        gt.tideN++;
        if (gt.tideN % 3 === 0 && gt.tideGain < 9) {
          const allowance = Math.min(rt.v, 9 - gt.tideGain);
          gt.tideGain += allowance;
          const n = Math.min(allowance, C.STAM_MAX - p.stamina);
          if(n>0){
            p.stamina+=n;
            this.emit({ type: 'gear', p: p.idx, k: 'tide', n, x: p.x, y: p.y + 1 });
          }
        }
      }
    }
    /** 球鞋的启动加成：返回加速度倍率（归位、后撤、刹停转身） */
    gearMove(p, mv, dt) {
      const gt = p.gt, st = sTrait(p);
      if (!gt || !st) return 1;
      for (const k in gt.cd) if (gt.cd[k] > 0) gt.cd[k] -= dt;
      if (gt.bt > 0) gt.bt -= dt;
      if (gt.moonW > 0) gt.moonW -= dt;
      const w = Math.abs(mv) > 0.05 && p.onGround ? Math.sign(mv * p.dir) : 0, rally = this.phase === 'rally';
      const boost = (k, v, t) => { gt.bk = gt.bt > 0 ? Math.max(gt.bk, v) : v; gt.bt = Math.max(gt.bt, t); this.emit({ type: 'gear', p: p.idx, k, x: p.x, y: 0, w }); };
      if (st.k === 'pivot') { // 磐石·定轴：持续跑动后急停反向
        if (Math.abs(p.vx) > 1.5 && Math.sign(p.vx) === Math.sign(mv * p.dir)) { gt.run += dt; gt.runDir = Math.sign(p.vx); }
        else if (!(w && w === -gt.runDir)) gt.run = Math.max(0, gt.run - dt * 2);
        if (rally && w && w === -gt.runDir && gt.run >= 0.3 && !(gt.cd.pivot > 0)) { gt.run = 0; gt.cd.pivot = st.cd; boost('pivot', st.v, st.t); }
      }
      if (rally && w) {
        if (st.k === 'home' && gt.home) { // 羽翼·流步：回球后首次朝己方半场中心移动
          const cx = p.side * C.HALF * 0.5;
          if (Math.abs(cx - p.x) > 0.35 && Math.sign(cx - p.x) === w) { gt.home = 0; gt.cd.home = st.cd; boost('home', st.v, st.t); }
        }
        if (st.k === 'retreat' && gt.back && w === p.side) { gt.back = 0; gt.cd.retreat = st.cd; boost('retreat', st.v, st.t); } // 蝶步·探网
        if (st.k === 'moon' && gt.moonW > 0 && w === p.side) { gt.moonW = 0; boost('moon', st.v, st.t); } // 逐月·后撤
      }
      return gt.bt > 0 ? 1 + gt.bk : 1;
    }
    /** 巡航·悠行：回合中 3 秒不起跳、不扣杀，恢复更快 */
    gearRegen(p, dt) {
      const gt = p.gt, st = sTrait(p);
      if (!gt || !st || st.k !== 'calm' || this.phase !== 'rally') return 1;
      gt.calm += dt;
      if (gt.calm < st.t) return 1;
      if (!gt.calmOn) { gt.calmOn = 1; this.emit({ type: 'gear', p: p.idx, k: 'calm', x: p.x, y: 0 }); }
      return 1 + st.v;
    }
    /** 云垫·回弹：落地后 2 秒内再次普通起跳更省体力 */
    gearJump(p) {
      const gt = p.gt, st = sTrait(p);
      if (!gt || !st) return 1;
      if (st.k === 'calm') { gt.calm = 0; gt.calmOn = 0; }
      if (st.k !== 'rebound') return 1;
      gt.jumped = 1;
      if (gt.reboundW > this.time && !(gt.rbCd > this.time)) {
        gt.reboundW = 0; gt.rbCd = this.time + st.cd; // 冷却按比赛时间记
        this.emit({ type: 'gear', p: p.idx, k: 'rebound', x: p.x, y: 0 });
        return 1 - st.v;
      }
      return 1;
    }
    gearLanded(p) {
      const gt = p.gt, st = sTrait(p);
      if (!gt || !st || st.k !== 'rebound' || !gt.jumped) return;
      gt.jumped = 0; gt.reboundW = this.time + st.t;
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
      for(const p of this.players){pauseSketch(p,this.time);delete p.cnt.portraitShift;}
      this.pointTimer = this.practice ? 1.0 : 1.9;
      const H = this.halfOf(x < 0 ? 0 : 1);
      const inB = Math.abs(x) <= H + C.LINE_TOL && (this.courtMode !== '3d' || Math.abs(s.z || 0) <= 2.59 + C.LINE_TOL);
      const nearLine = inB && (Math.abs(x) > H - 0.12 || this.courtMode === '3d' && Math.abs(s.z || 0) > 2.47);
      this.landMark = { x, inB, t: this.time };
      const hitter = s.lastHitter;
      this.longest = Math.max(this.longest, this.rally);

      if (this.practice) {
        if (inB && !s.netHit && x * this.players[hitter]?.dir > 0) this.creditSmash();
        s.smashEnergy = false; s.assistSetup = -1; s.assistCredit = -1;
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
      const pts = this.skPts(x, winner, kind); // 每球一分；金币不改变比赛计分
      this.score[winner] += pts;
      const W = this.players[winner], Lp = this.players[loser];
      if (kind === 'winner') this.creditSmash();
      const pressureEnergy = kind === 'error' && !s.isServe && s.pressuredBy === winner && this.skillsOn && W.kit
        ? C.ENERGY_FORCED_ERROR : 0;
      this.gainEnergy(Lp, C.ENERGY_LOSS);
      this.gainEnergy(W, C.ENERGY_WIN + pressureEnergy);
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
        if (a === this.opt.cap-1 && b === this.opt.cap-1) banner = a+':'+b+' · 下一分定胜负';
      }
      this.emit({ type: 'point', winner, loser, reason, kind, x, inB, nearLine, shot: s.shot, banner, rally: this.rally, pts,
        ...(pressureEnergy ? { pressureEnergy } : {}),
        ...(this.cupEffects?{finisher:kind==='winner'&&s.lastHitter===winner&&!s.isServe?s.skillTag||null:null}: {}) });
    }
  }

  // ============================ 技能引擎 ============================
  // 场上只有一只真实计分的羽毛球（this.shuttle）。假球、投影、分身都只是 this.ents 里的干扰物。
  // 装置：都有可见的绘制、倒计时和对应的破解办法；特殊回球一律重新走击球流程、必须过网。
  const SKD = (id) => (YY.SKILLS || {})[id];
  YY.serveFlight = m=>m.phase==='serve'||m.phase==='rally'&&m.shuttle?.live&&m.shuttle.isServe;
  // Devices use their normal rally appearance during service, including the aiming phase.
  YY.serveDeviceOpacity = () => 1;
  YY.skillPlacementOpen = (m, id) => !!SKD(id)?.preServePlacement && !m.serving &&
    (m.phase === 'serve' || (m.practice && m.phase === 'idle'));
  YY.skillEnergyCost = (p,id,mode=p?.input3D?'3d':'2d')=>{
    if(id==='suxieben'||id==='fanshe'&&p?.cnt?.reflectorFreeBoard) return 0;
    const def=SKD(id),cost=(mode==='3d'?def?.cost3d:null)??def?.cost??100;
    if(p?.cupCost)return p.cupCost(id,cost);
    return p?.cupThrift?.includes(id)?Math.ceil(cost*.75):cost;
  };
  YY.moonRules = Object.freeze({life:8,hold:3.2,radius:1.12,chargedRadius:1.40,refund:4,maxBoost:.24,entry:.20,orbitRadius:.57,
    initialSpeed:5.4,speedPerTurn:1.65,maxSpeed:10.4});
  YY.moonCaptureRadius = function(m, owner, moon) {
    const enhanced = moon?.charged || owner?.buff?.gravOn>0 ||
      // Both seats' gates form one shared network.
      m?.ents?.some(e=>e.k==='gate' && e.t>0);
    return enhanced ? YY.moonRules.chargedRadius : YY.moonRules.radius;
  };
  YY.moonNetHeight=m=>C.NET_H+(m.sk?.netUp>0?.9:0);
  YY.moonCanCatch = function(m, owner) {
    const s=m.shuttle;
    return m.phase==='rally' && s.live && !s.held && !s.ctl && !s.netHit && s.crossedNet &&
      s.lastHitter===1-owner && m.players[owner].side*s.x>=C.SHUTTLE_R;
  };
  const poleReach=boost=>boost?4.2:3.8;
  const flywheelReach=v=>v.manual?1.6+3.2*v.r:4.2;
  function sampleIncoming(m,p,horizon,choose){
    const s=m.shuttle;
    if(!s.live||s.held||s.netHit||s.ctl||s.lastHitter!==1-p.idx||s.hide||s.veil>0||m.pred?.hidden)return null;
    const space=m.courtMode==='3d',env=m.flightEnv?m.flightEnv():m.env;
    const pace=m.shuttleScale?.()||s.flightScale||(space?YY.COURT3D.flightPace:1), dt=3*C.DT;
    const ball={x:s.x,y:s.y,z:space?s.z||0:0,vx:s.vx,vy:s.vy,vz:space?s.vz||0:0,space3D:space,crossedNet:s.crossedNet};
    const gravityOwner=s.grav&&m.players[s.grav.o];
    const gravityTime=!s.crossedNet&&!s.gravTried?YY.gravityTimeLeft(gravityOwner):0;
    let air=env,tried=false;
    for(let t=0;t<=horizon;t+=dt){
      if(ball.crossedNet&&p.side*ball.x>=C.SHUTTLE_R&&ball.y>C.SHUTTLE_R){
        const aim=choose(ball,t);
        if(aim)return aim;
        if(!tried&&gravityTime>t){
          tried=true;
          const pulse=safeGravityPulse(m,ball,env,(gravityTime-t)*pace);
          if(pulse)air={...env,gravityPulse:pulse};
        }
      }
      if(YY.stepShuttle(ball,dt*pace,air))break;
    }
    return null;
  }
  YY.moonIntercept = function(m,p){
    const radius=YY.moonCaptureRadius(m,p);
    const width=m.courtMode==='3d'?YY.COURT3D.halfWidth:0;
    let immediate=null;
    const ahead=sampleIncoming(m,p,1.25,(ball,t)=>{
      const x=p.side*clamp(ball.x*p.side,.65,m.halfOf(p.idx)-.3), y=clamp(ball.y,.85,4.9), z=clamp(ball.z,-width,width);
      if(Math.hypot(x-ball.x,y-ball.y,z-ball.z)>radius-.08)return null;
      const at={x,y,z};
      if(t>=.15)return at;
      immediate=at;
      return null;
    });
    return ahead||immediate;
  };
  function starFlight(m,ball,env){
    return m.courtMode==='3d'?YY.simulate3D(ball,env,false,6):YY.simulate(ball.x,ball.y,ball.vx,ball.vy,6,false,false,env);
  }
  function starLandingInside(m,flight,margin=0){
    const {landX:x,landZ:z,netHit,t}=flight;
    const half=m.halfOf(x<0?0:1);
    return !netHit&&t<6&&Math.abs(x)<=half+C.LINE_TOL-margin&&
      (m.courtMode!=='3d'||Math.abs(z)<=YY.COURT3D.halfWidth+C.LINE_TOL-margin);
  }
  function safeGravityPulse(m,ball,env,maxTime){
    const limit=Math.min(gravity.pulse,maxTime);
    if(limit<.08||!starLandingInside(m,starFlight(m,ball,env)))return 0;
    // Keep the landing in bounds even if the player closes the switch mid-lift.
    let safe=0;
    for(const portion of [.25,.5,.75,1]){
      const duration=limit*portion;
      if(!starLandingInside(m,starFlight(m,ball,{...env,gravityPulse:duration}),.045))break;
      safe=duration;
    }
    return safe>=.08?safe:0;
  }
  function gateExitFlight(m,c){
    const rate=YY.starGate.exitSpeed,space=m.courtMode==='3d',env=m.physEnv();
    const ball={x:c.x,y:c.y,z:c.z,vx:c.vx*rate,vy:c.vy*rate,vz:(c.vz||0)*rate};
    const raw=starFlight(m,ball,env);
    if(starLandingInside(m,raw))return ball;
    const side=raw.netHit?Math.sign(ball.vx)||Math.sign(ball.x):Math.sign(raw.landX)||Math.sign(ball.x);
    const half=m.halfOf(side<0?0:1),x=side*clamp(Math.abs(raw.landX),.85,half-.32);
    const width=space?YY.COURT3D.halfWidth-.28:0,z=clamp(raw.landZ||0,-width,width);
    for(const scale of [.78,.55]){
      const slower={...ball,vx:ball.vx*scale,vz:ball.vz*scale};
      const flight=starFlight(m,slower,env);
      if(Math.sign(flight.landX)===side&&starLandingInside(m,flight,.12))return slower;
    }
    const candidate=(toX,toZ,angle)=>{
      if(space)return {...ball,...YY.solveShot3D(ball,{x:toX,z:toZ},'lift',1,env,angle)};
      const dir=Math.sign(toX-ball.x)||-Math.sign(ball.x);
      const speed=YY.solveSpeed(ball.x,ball.y,dir,angle,Math.abs(toX-ball.x),env), radians=angle*Math.PI/180;
      return {...ball,vx:dir*speed*Math.cos(radians),vy:speed*Math.sin(radians)};
    };
    for(const angle of [20,42,63]){
      const corrected=candidate(x,z,angle),flight=starFlight(m,corrected,env);
      if(Math.sign(flight.landX)===side&&starLandingInside(m,flight,.08))return corrected;
    }
    const local=candidate(Math.sign(ball.x)*Math.min(2.6,m.halfOf(ball.x<0?0:1)-.45),0,40);
    return starLandingInside(m,starFlight(m,local,env))?local:ball;
  }
  const moonCharge=YY.moonCharge=c=>clamp((c.spun||0)/(Math.PI*3),0,1);
  YY.moonOrbitPoint=function(c,a=c.a){
    return {x:c.cx+c.r*Math.cos(a),y:c.cy+c.r*Math.sin(a),z:(c.cz||0)+(c.tilt||0)*Math.sin(a)};
  };
  function moonOrbitMotion(c){
    const at=YY.moonOrbitPoint(c);
    const u=c.start?clamp((YY.moonRules.hold-c.t)/YY.moonRules.entry,0,1):1;
    const w=c.w,dx=-c.r*Math.sin(c.a)*w,dy=c.r*Math.cos(c.a)*w,dz=(c.tilt||0)*Math.cos(c.a)*w;
    if(u>=1)return {...at,vx:dx,vy:dy,vz:dz};
    const easing=u*u*(3-2*u),rate=6*u*(1-u)/YY.moonRules.entry;
    return {x:YY.lerp(c.start.x,at.x,easing),y:YY.lerp(c.start.y,at.y,easing),z:YY.lerp(c.start.z,at.z,easing),
      vx:dx*easing+(at.x-c.start.x)*rate,vy:dy*easing+(at.y-c.start.y)*rate,vz:dz*easing+(at.z-c.start.z)*rate};
  }
  YY.moonTangent=function(m,c=m.shuttle.ctl,speed){
    const baseSpeed=m.courtMode==='3d'?17:11.6;
    const launchSpeed=speed??c.escape?.speed??baseSpeed*(1+YY.moonRules.maxBoost*moonCharge(c));
    let {vx,vy,vz}=moonOrbitMotion(c);
    if(Math.hypot(vx,vy,vz)<1e-6)({vx,vy,vz}=moonOrbitMotion({...c,start:null,w:c.w||1}));
    const scale=launchSpeed/(Math.hypot(vx,vy,vz)||1);
    return {vx:vx*scale,vy:vy*scale,vz:vz*scale};
  };
  function moonFlightEnv(m){
    const env={...m.env};
    if(m.sk?.netUp>0)env.netH=YY.moonNetHeight(m);
    const gale=m.ents?.find(e=>e.k==='gale');
    if(gale)env.wind=(env.wind||0)+gale.w;
    return m.courtMode==='3d'?YY.aero3D(env):env;
  }
  function moonFlight(m,p,from,velocity,env,record,gravityTime=0){
    const spatial=m.courtMode==='3d',ball={...from,...velocity,space3D:spatial,netHit:false,crossedNet:false};
    const path=[];let air=env,tried=false;
    let landed=false;
    for(let i=0;i<6/C.DT;i++){
      if(record&&i%3===0)path.push({x:ball.x,y:ball.y,z:ball.z});
      if(!tried&&ball.crossedNet&&ball.x*p.dir>C.SHUTTLE_R){
        tried=true;
        const pulse=safeGravityPulse(m,ball,env,gravityTime-i*C.DT);
        if(pulse)air={...env,gravityPulse:pulse};
      }
      const result=YY.stepShuttle(ball,C.DT,air);
      if(result==='floor'){landed=true;break;}
      if(result==='net')break;
    }
    if(record)path.push({x:ball.x,y:ball.y,z:ball.z});
    const depth=p.dir*ball.x,half=m.halfOf(1-p.idx),inLane=!spatial||Math.abs(ball.z)<=YY.COURT3D.halfWidth+C.LINE_TOL;
    const good=landed&&ball.crossedNet&&depth>=C.SHUTTLE_R&&depth<=half+C.LINE_TOL&&inLane;
    const label=ball.netHit?'切线撞网':!landed?'球还在空中':depth<=0?'落回己方':good?'切线落在界内':'切线出界';
    return {path,mark:{x:ball.x,y:landed?.04:ball.y,z:ball.z},good,label};
  }
  YY.moonForecast=function(m,p,record=true){
    const c=m.shuttle.ctl;
    if(c?.k!=='orbit'||c.o!==p.idx)return null;
    const velocity=YY.moonTangent(m,c),env=moonFlightEnv(m),base=m.courtMode==='3d'?YY.COURT3D.flightPace:1;
    // 手动切线按完美装置回球结算，捕获时的返能已计入余额。
    const reward=Math.ceil((C.ENERGY_RETURN+C.ENERGY_PERFECT)*C.ENERGY_ASSIST_MULTIPLIER);
    const credit=m.practice?reward:Math.min(reward,C.ENERGY_RETURN_CAP-(m.returnEnergy?.[p.idx]||0));
    const flip=YY.gravityTimeLeft(p,credit)*base;
    return {...moonFlight(m,p,{x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z||0},velocity,env,record,flip),velocity};
  };
  function moonEscape(m,p,c){
    const env=moonFlightEnv(m),half=m.halfOf(1-p.idx),spin=Math.sign(c.w)||1,spatial=m.courtMode==='3d';
    let alternative;
    // Keep the orbit moving until the next useful tangent. Only its speed is solved.
    for(let i=0;i<72;i++){
      const a=c.a+spin*i*Math.PI/36,orbit={...c,a,start:null},at=YY.moonOrbitPoint(orbit);
      const tangent=YY.moonTangent(m,orbit,1);
      const along=tangent.vx*p.dir;
      if(along<.32||tangent.vy<.28)continue;
      const flat=Math.hypot(tangent.vx,tangent.vz),angle=Math.atan2(tangent.vy,flat)*180/Math.PI;
      const plane={...env,wind:(env.wind||0)*tangent.vx/flat+(env.windZ||0)*tangent.vz/flat};
      const distance=(Math.max(.7,half-1)-at.x*p.dir)*flat/along;
      const speed=YY.solveSpeed(0,at.y,1,angle,distance,plane);
      const shot={vx:tangent.vx*speed,vy:tangent.vy*speed,vz:tangent.vz*speed};
      const result=moonFlight(m,p,at,shot,env,false);
      if(!result.good)continue;
      const depth=result.mark.x*p.dir;
      if(depth>half*.66&&depth<half-.32&&(!spatial||Math.abs(result.mark.z)<YY.COURT3D.halfWidth-.13))return {a,speed};
      alternative??={a,speed};
    }
    // Standard courts always provide a legal tangent. Keep a bounded exit for custom courts.
    const up=Math.atan2(-spin*p.dir,spin);
    const turn=((up-c.a)*spin%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
    return alternative||{a:c.a+spin*turn};
  }
  const KEEP = { foot: 1, star: 1, drop: 1, bow: 1, sign: 1 }; // 回合之间保留的被动标记
  const STREAK = { 2: '双杀！', 3: '三杀！', 4: '四杀！', 5: '五杀！' };
  const KILLS = { smash: 1, halfsmash: 1, kill: 1 };
  const strokeNote = {drop:'D',clear:'C',smash:'F'};
  function gardenOf(p){
    const garden=p.cnt.garden ||= {notes:[]};
    if(!Array.isArray(garden.notes))garden.notes=[];
    return garden;
  }
  const rootDistance = (m,a,b) => Math.hypot(a.x-b.x,m.courtMode==='3d'?(a.z||0)-(b.z||0):0);
  const specimenPosition=YY.specimenPosition=function(m,p,v,r=gardenRecipe(p)){
    const space=m.courtMode==='3d';
    if(!r)return null;
    const move=m._skillAim3D?.y ?? (v?.manual?v.x*v.r:m.inputs?.[p.idx]?.move||0);
    const across=space?(m._skillAim3D?.x||0):0;
    const side=r.away?-p.side:p.side,half=m.halfOf(r.away?1-p.idx:p.idx);
    return {x:side*clamp(Math.abs(p.x)-move*2,.75,half-.4),y:0,z:clamp((p.z||0)+across*2.6,-2.4,2.4)};
  };
  const gardenPlants = (m,p) => (m.ents||[]).filter(e=>e.o===p.idx&&e.k==='specimen'&&e.t>0);
  const gardenRecipe = p => YY.botanyRecipe(p.cnt?.garden?.notes);
  // A planted follow-up owns the button even while the notebook is rolling.
  // A full pitcher takes temporary priority so a held rally ball can always be released.
  YY.botanyTarget = (m,p) => {
    const roots=gardenPlants(m,p),ctl=m.shuttle?.ctl;
    const held=ctl?.k==='botanyCup'&&ctl.o===p.idx&&roots.find(e=>e.id===ctl.e);
    if(held)return held;
    const bound=roots.find(e=>e.followUp);
    if(bound)return bound;
    const species=gardenRecipe(p)?.species;
    return roots.find(e=>e.recipe===species);
  };
  YY.botanyButtonRecipe=(m,p)=>YY.botanySpecies[YY.botanyTarget(m,p)?.recipe]||gardenRecipe(p);
  function plantAction(m,p,e){
    if(!e||e.stage!==2||m.phase!=='rally'||p.buff?.jawBind>0)return false;
    const gap=rootDistance(m,p,e),radius=YY.botanySpecies[e.recipe].radius;
    switch(e.recipe){
      case 'glider':{
        if(p.buff.canopy>0)return true;
        if(gap>=radius)return false;
        return !p.onGround || !(p.land>0 || p.buff.rollForm>0 || Object.keys(p.buff).some(id=>p.buff[id]>0&&STATUS[id]?.noJump));
      }
      case 'gate':return p.onGround && (gap<radius||rootDistance(m,p,{x:e.toX,z:e.toZ})<radius);
      case 'roller':return p.onGround&&(gap<radius||p.buff.rollForm>0);
      case 'pitcher':return m.shuttle.ctl?.k==='botanyCup'&&m.shuttle.ctl.e===e.id;
      default:return ['cannon','belt','bellows','graft'].includes(e.recipe);
    }
  }
  function placeSpecimen(m,p,r,v){
    const plants=gardenPlants(m,p);
    if(plants.length>=2)m.dropEnt(plants[0]);
    const {x,z}=specimenPosition(m,p,v,r),side=Math.sign(x),half=m.halfOf(r.away?1-p.idx:p.idx);
    return m.addEnt('specimen',p.idx,x,0,18,{sid:'luchao',recipe:r.species,...(r.species==='graft'?{scion:p.cnt.garden.notes[0]}:{}),z,stage:0,n:r.uses||0,
      followUp:!['burr','carpet'].includes(r.species),dir:p.dir,toX:side*(Math.abs(x)>half/2?1.2:half-1),toZ:-z,cd:0});
  }
  YY.botanyPower = p => {
    let power=1;
    if(!p.cnt?.borrow)for(const n of p.cnt?.garden?.notes||[])if(n==='C')power+=.06;
    if(p.buff.vineWrist>0)power*=.7;
    return power;
  };
  function markBotanyHit(m,p,sw){
    const note=strokeNote[sw?.btn];if(!note||!m.hasPassive(p,'wuhou')&&!(p.cnt.borrow&&p.kit.act.some(k=>['luchao','xingyin'].includes(k))))return;
    const g=gardenOf(p);
    if(!g.vines){g.notes.push(note);if(g.notes.length>3)g.notes.shift();}
    const energy=p.cnt.borrow?0:g.notes.filter(n=>n==='F').length*2;
    if(energy)m.gainEnergy(p,energy);
    if((!g.vines||energy)&&p.passive==='wuhou')m.passiveCue(p);
  }
  const {window:vineWindow,life:vineLife,radius:vineRange}=YY.siphonVine;
  // Aim components are relative to the player. The side view uses height,
  // while the spatial view maps the two axes onto the court surface.
  YY.placementTarget=function(m,p,id,v){
    const spatial=m.courtMode==='3d',extent=Math.max(Math.abs(v.x),Math.abs(v.y))||1;
    const across=(spatial?v.y:v.x)*v.r/extent,other=(spatial?v.x:v.y)*v.r/extent;
    const vine=id==='xingyin',index=p.cnt?.garden?.vines?.placed||0;
    const half=i=>m.sk?.half?.[i]||C.HALF;
    if(paperKind[id]){
      const depth=v.manual ? (1-across)/2 : null;
      const x=depth==null?p.x+p.dir*(id==='tianan'?3.4:id==='jiaoyan'?1.15:0):p.side*(.45+depth*(half(p.idx)-.85));
      return {x:r2(p.side*clamp(x*p.side,.45,half(p.idx)-.4)),y:0,z:r2(spatial?(v.manual?other*2.4:p.z||0):0)};
    }
    if(vine){
      if(!v.manual)return {x:p.dir*(1.7+index*1.55),y:3.5,z:spatial?(index-1)*1.15:0};
      return {x:p.dir*(.42+(across+1)*.5*(half(1-p.idx)-.84)),y:3.5,z:spatial?other*2.5:0};
    }
    const first=(m.ents||[]).find(e=>e.k==='gate'&&e.t>0);
    const requested=v.manual?p.dir*across*(half(across>=0?1-p.idx:p.idx)-.3):
      first?-Math.sign(first.x)*3.5:p.x+p.dir*.5;
    const side=Math.sign(requested)||p.side;
    const x=side*clamp(Math.abs(requested),YY.starGate.netClearance,half(side<0?0:1)-.3);
    const y=v.manual&&!spatial?clamp(2+other*1.65,YY.starGate.minHeight,3.65):1.85;
    const z=spatial?(v.manual?other*2.5:p.z||0):0;
    // Gate previews on guests use the same centimetre grid as entity snapshots.
    return {x:r2(x),y:r2(y),z:r2(z)};
  };
  function gatesTooClose(m,at){
    const minCm=YY.starGate.minSpacing*100;
    return (m.ents||[]).some(e=>{
      if(e.k!=='gate'||e.t<=0)return false;
      const dx=Math.round((at.x-e.x)*100),dy=Math.round((at.y-e.y)*100);
      const dz=m.courtMode==='3d'?Math.round((at.z-(e.z||0))*100):0;
      return dx*dx+dy*dy+dz*dz<minCm*minCm;
    });
  }
  function placeGate(m,p,v){
    const gates=m.entsOf('gate'),at=YY.placementTarget(m,p,'xingmen',v);
    if(gates.length>=2||gatesTooClose(m,at))return false;
    const gateLife=YY.SKILLS.xingmen.dur;
    if(gates.length)gates[0].t=gateLife;
    m.addEnt('gate',p.idx,at.x,at.y,gateLife,{sid:'xingmen',pair:gates.length,z:at.z});
    p.skillCd=.17;
    return true;
  }
  function deployVine(m,p,v){
    const g=gardenOf(p);
    const at=YY.placementTarget(m,p,'xingyin',v);
    if(!g.vines)g.vines={order:g.notes.slice(),placed:0,spent:0,batch:m.eid+1};
    const bank=g.vines, index=bank.placed++, left=3-bank.placed;
    bank.window=left?vineWindow:0;
    m.addEnt('siphonVine',p.idx,at.x,at.y,vineLife,{z:at.z,sid:'xingyin',note:bank.order[index],index,batch:bank.batch,castAt:m.time});
    p.skillCd=.17;
  }
  function triggerVine(m,p){
    if(p.cnt.vineCaught||p.cnt.nv?.platform||p.y<YY.siphonVine.minHeight||p.x*p.side<=0)return;
    const owner=m.players[1-p.idx],bank=owner.cnt.garden?.vines;
    const vine=m.ents.find(e=>e.k==='siphonVine'&&e.o===owner.idx&&e.t>0&&rootDistance(m,p,e)<=vineRange);
    if(!vine)return;
    p.cnt.vineCaught=true;
    if(vine.note==='C'){p.buff.vineWeight=2.6;if(p.vy>0)p.vy*=.55;}
    else if(vine.note==='D')p.buff.vineWrist=2.3;
    else m.spend(p,18);
    m.addEnt('vineSnare',owner.idx,p.x,p.y+1.15,1.05,{z:p.z||0,sid:'xingyin',note:vine.note,target:p.idx,fromX:vine.x,fromY:vine.y,fromZ:vine.z});
    m.proc(owner,'xingyin',YY.BOTANY_NOTES[vine.note].effect,{target:p.idx,vineNote:vine.note});m.dropEnt(vine);
    if(bank&&bank.batch===vine.batch&&++bank.spent===3)delete owner.cnt.garden.vines;
    return true;
  }
  function gardenBurst(m,e,recipe,size){
    m.addEnt('gardenBloom',e.o,e.x,e.y||.08,.48,{sid:e.sid,recipe,z:e.z||0,size});
  }
  // The mouth and bulb art share these world heights with the actual capture path.
  YY.pitcherMotion={hold:.65,entry:.22,mouth:.99,belly:.57};
  function drawIntoPitcher(s,c){
    const cup=YY.pitcherMotion,age=cup.hold-c.t;
    const u=clamp(age/cup.entry,0,1),ease=u*u*(3-2*u);
    s.x=c.fromX+(c.cx-c.fromX)*ease;
    s.z=c.fromZ+(c.cz-c.fromZ)*ease;
    const up=clamp(u/.6,0,1),down=clamp((u-.6)/.4,0,1);
    s.y=c.fromY+(cup.mouth-c.fromY)*up*(2-up)-down*down*(cup.mouth-cup.belly);
  }
  function popPitcher(m,manual=false){
    const s=m.shuttle;if(s.ctl?.k!=='botanyCup')return;
    const c=s.ctl,cup=m.ents.find(e=>e.id===c.e&&e.k==='specimen');
    if(cup){
      cup.followUp=false;cup.spitAt=cup.age;delete cup.feedAt;
      if(cup.n===0){gardenBurst(m,cup,'pitcher',.46);m.dropEnt(cup);}
    }
    s.x=c.cx;s.z=c.cz;s.y=YY.pitcherMotion.mouth;
    s.ctl=null;s.vx=s.vz=0;s.vy=manual?6.6:5.8;
    if(manual){
      const p=m.players[c.o],target=p.side*clamp(p.side*(p.x+p.dir*.45),.65,m.halfOf(p.idx));
      const dx=target-s.x,dz=m.courtMode==='3d'?(p.z||0)-s.z:0;
      // Aim for the receiving lane, limiting drift so a front-court pop remains playable at home.
      const factor=Math.min(1.25,3/Math.max(.01,Math.hypot(dx,dz)),dx*p.side<0?(Math.abs(s.x)-.25)/(Math.abs(dx)*1.6):Infinity);
      s.vx=dx*factor;s.vz=dz*factor;
    }
    s.ver++;s.speed=Math.hypot(s.vx,s.vy,s.vz);m.rePred();
  }
  function liftWithGust(m,gust,p){
    const s=m.shuttle,radius=YY.botanySpecies.bellows.radius;
    if(!gust.lifted&&s.live&&!s.held&&!s.netHit&&!s.ctl&&s.selfToss!==p.idx&&
       s.crossedNet&&s.lastHitter===1-p.idx&&s.x*p.side>C.SHUTTLE_R&&s.vy<0&&s.y<2.65&&rootDistance(m,gust,s)<radius){
      gust.lifted=true;s.y=Math.max(.18,s.y);s.vy=6.25;s.vx*=.38;if(s.space3D)s.vz*=.38;
      s.speed=Math.hypot(s.vx,s.vy,s.vz||0);s.ver++;m.rePred();
      gardenBurst(m,{...gust,x:s.x,y:s.y,z:s.z||0},'bellows',.46);
    }
    const flowers=gust.flowers||=[];
    for(const jaw of m.ents){
      if(jaw.k!=='mouthFlower'||jaw.rooted||jaw.y>2.65||rootDistance(m,gust,jaw)>=radius||flowers.includes(jaw.id))continue;
      flowers.push(jaw.id);jaw.flying=true;jaw.rootStart=null;
      jaw.vy=5.9-2.4*YY.mouthFlowerGrowth(jaw);jaw.vx=p.dir*2.5;jaw.netHit=false;
    }
  }
  function usePlant(m,p,e){
    switch(e.recipe){
      case 'glider': case 'roller':{
        const glide=e.recipe==='glider',key=glide?'canopy':'rollForm',duration=glide?2.3:1.6;
        if(glide&&!(p.buff.canopy>0)&&p.onGround){
          m.handlePress(p,{btn:'jump'});if(p.onGround)return false;
          p.vy*=1.12;
        }
        p.buff[key]=p.buff[key]>0?0:duration;
        e.formOpen=p.buff[key]>0;e.followUp=e.formOpen;e.cueAt=e.age;
        gardenBurst(m,{...e,x:p.x,y:p.y+(glide?1.8:.48),z:p.z||0},e.recipe,.62);
        const form=m.entOf('gardenForm',p.idx);if(form)m.dropEnt(form);
        if(glide&&p.buff.canopy>0)m.addEnt('gardenForm',p.idx,p.x,p.y+2.1,duration,{z:p.z||0,recipe:e.recipe,sid:'luchao'});
        if(!glide&&!p.buff.rollForm)p.vx=p.vz=0;
        if(!glide&&p.buff.rollForm>0){p.swing=null;p.shotQueue3D=null;p.bufferedShot=null;p.jumpBuffer=0;}
        break;
      }
      case 'gate':{
        const fromFirst=rootDistance(m,p,e)<YY.botanySpecies.gate.radius;
        m.addEnt('gardenShift',p.idx,p.x,.25,.36,{sid:'luchao',recipe:e.recipe,z:p.z||0,toX:fromFirst?e.toX:e.x,toZ:fromFirst?e.toZ:e.z});
        p.x=fromFirst?e.toX:e.x;if(m.courtMode==='3d')p.z=fromFirst?e.toZ:e.z;
        p.vx=p.vz=0;p.replan=true;p.buff.lotusReach=.8;break;
      }
      case 'belt':e.dir=-e.dir;e.followUp=false;e.cueAt=e.age;e.surge=.8;break;
      case 'cannon':{
        const target=m.players[1-p.idx],speed=10;e.cueAt=e.age;
        m.addEnt('gardenPod',p.idx,e.x,.46,2,{sid:'luchao',recipe:e.recipe,z:e.z,vx:p.dir*speed,vz:clamp(((target.z||0)-e.z)*speed/Math.max(1,Math.abs(target.x-e.x)),-3,3)});
        break;
      }
      case 'bellows':{
        e.cueAt=e.age;
        const gust=m.addEnt('gardenGust',p.idx,e.x,.2,.65,{z:e.z,recipe:e.recipe,sid:'luchao',flowers:[]});
        liftWithGust(m,gust,p);
        break;
      }
      case 'pitcher':popPitcher(m,true);break;
      case 'graft':{
        const recipe=YY.BOTANY_RECIPES[(e.scion||p.cnt.garden.notes[0]).repeat(3)];
        m.gainEnergy(p,6);
        for(const other of gardenPlants(m,p)){
          if(other===e)continue;
          other.stage=2;other.age=Math.max(YY.botanyGrowth.mature,other.age);other.t=Math.min(18,other.t+4);
          p.stamina=Math.min(C.STAM_MAX,p.stamina+8);
          gardenBurst(m,other,'graft',.55);
        }
        m.dropEnt(e);const newRoot=placeSpecimen(m,p,recipe);
        newRoot.x=Math.abs(e.x)*(recipe.away?-p.side:p.side);newRoot.z=e.z;
        newRoot.stage=2;newRoot.age=YY.botanyGrowth.mature;newRoot.grafted=true;
        gardenBurst(m,newRoot,'graft',1);
        m.proc(p,'luchao','嫁接 · '+recipe.name+' +6能量');return;
      }
    }
    if(['gate','cannon','bellows'].includes(e.recipe)&&--e.n<=0)m.dropEnt(e);
  }
  function holdJawBite(p){
    const anchor=p.cnt.jawAnchor;if(!anchor)return;
    p.x=anchor.x;if(p.z!=null)p.z=anchor.z;
    p.y=p.vx=p.vy=p.vz=0;p.onGround=true;p.swing=null;
  }
  function jawReach(m,p,e){
    if(e.rooted||e.t<=0||p.side*e.x<0||e.flying&&e.last===p.idx)return false;
    const ground=!e.flying||e.y<.58;
    return rootDistance(m,p,e)<(ground?.98:1.16) && (ground?p.y<.42:Math.abs(e.y-p.y-C.SHOULDER)<1.02);
  }
  function swatJaw(m,p,e){
    const sw=p.swing;
    if(!sw||sw.hit||sw.serve||sw.t<C.SW_W0||sw.t>C.SW_W1||!jawReach(m,p,e)||p.buff.jawBind>0)return false;
    if(m.reserveShuttleSwing(p))return false;
    const note=sw.btn,strong=p.passive==='wuhou';
    const power=(strong?1.23:1)*(1-.28*YY.mouthFlowerGrowth(e)), depth=note==='smash'?4.7:note==='clear'?3.8:2.0;
    const env=m.physEnv(),scoop=!e.flying&&Math.abs(e.x)<1.9;
    const height=scoop?Math.max(e.y,(env?.netH||C.NET_H)+.32):Math.max(.35,e.y);
    if(scoop)e.scoop={from:e.y,to:height,at:e.age};
    // Solve for the opposite court using the same drag/net model as the cork.
    const angle=note==='clear'?52:note==='smash'?32:44;
    const targetZ=m.courtMode==='3d'?clamp(e.z+(m.inputs[p.idx].strafe||0)*2,-2.35,2.35):0;
    let v;
    if(m.courtMode==='3d')v=YY.solveShot3D({...e,y:height},{x:p.dir*depth,z:targetZ},'lift',1,env,angle);
    else {const [vx,vy]=m.launchFrom(e.x,height,p.dir,angle,depth,.2,env);v={vx,vy,vz:0};}
    Object.assign(e,{x:e.x,y:height,vx:v.vx*power,vy:v.vy*power,vz:(v.vz||0)*power,flying:true,netHit:false,last:p.idx});
    e.rootStart=null;e.swatAt=e.age;e.hits++;
    if(scoop)e.y=e.scoop.from;
    sw.hit=true;sw.contact={x:e.x,y:e.y,z:e.z||0,t:sw.t};sw.style=note;
    m.proc(p,'qianhua','传花 '+e.hits);
    return true;
  }
  function constrainFlight(m,e,margin){
    const x=clamp(e.x,-m.halfOf(0)+margin,m.halfOf(1)-margin);
    if(x!==e.x){e.x=x;e.vx=0;}
    if(m.courtMode==='3d'){
      const limit=YY.COURT3D.halfWidth-margin,z=clamp(e.z,-limit,limit);
      if(z!==e.z){e.z=z;e.vz=0;}
    }
  }
  function flyFlower(m,e,dt,paused){
    let flightDt=dt;
    if(e.scoop){
      const scoop=e.scoop;
      if(paused)scoop.pause=(scoop.pause||0)+dt;
      const elapsed=e.age-scoop.at+(scoop.pause||0),u=clamp(elapsed/.17,0,1);
      e.y=lerp(scoop.from,scoop.to,u*(2-u));
      if(u<1)return null;
      flightDt=Math.min(dt,elapsed-.17);delete e.scoop;
    }
    const env=m.physEnv();
    const result=YY.stepShuttle(e,flightDt,paused&&env?.g<0?{...env,g:Math.abs(env.g)}:env);
    if(paused||result==='floor')constrainFlight(m,e,.15);
    if(result!=='floor')return null;
    Object.assign(e,{flying:false,vx:0,vy:0,vz:0,y:.12});
    return dt-flightDt+e.stepTime;
  }
  function stepPeel(e,dt){
    e.toX??=e.x;e.z0??=e.z||0;e.toZ??=e.z||0;
    e.fly=Math.max(0,e.fly-dt);
    const u=1-e.fly/.7;
    e.x=lerp(e.x0,e.toX,u);e.z=lerp(e.z0,e.toZ,u);
    e.y=1.6*(1-u)+4*u*(1-u)*1.15;
  }
  function settleBetweenPoints(m,e,dt){
    switch(e.k){
      case 'dirty':{
        if(e.y<=C.SHUTTLE_R&&e.vy===0)return;
        e.netHit=true;
        const landed=YY.stepShuttle(e,dt,m.env)==='floor';
        constrainFlight(m,e,.12);
        if(landed)e.vx=e.vy=e.vz=0;
        break;
      }
      case 'mouthFlower':if(e.flying)flyFlower(m,e,dt,true);break;
      case 'peel':if(e.fly>0)stepPeel(e,dt);break;
      case 'packet':e.fallPause=Math.min(Math.max(0,e.fall-e.age),(e.fallPause||0)+dt);break;
      case 'clone':e.y=m.players[e.o].y;break;
      case 'appoint':e.y=Math.max(0,e.y-7.5*dt);break;
      case 'mini':{
        if(!(e.y>0||e.climb||e.hopAt!=null))return;
        const hop=YY.miniGuard.hop;
        if(e.settleVy==null)e.settleVy=e.fall?-2*e.fall.y*clamp((e.age-e.fall.at)/.4,0,1)/.4:
          e.hopAt!=null&&!e.climb?4*(e.hopHeight||0)*(1-2*clamp((e.age-e.hopAt)/hop,0,1))/hop:0;
        delete e.fall;delete e.hopAt;delete e.climb;
        e.x+=e.vx*dt;e.z+=(e.vz||0)*dt;constrainFlight(m,e,.3);
        e.x=m.players[e.o].side*clamp(e.x*m.players[e.o].side,.35,m.halfOf(e.o)-.3);
        e.y=Math.max(0,e.y+e.settleVy*dt-8*dt*dt);e.settleVy-=16*dt;
        if(!e.y){delete e.settleVy;e.vx=e.vz=0;e.nextHop=e.age+.55;}
        break;
      }
    }
  }
  function stepMouthFlower(m,e,owner,dt){
    const life=YY.mouthFlowerLife,bite=YY.mouthFlowerBite;
    if(!e.rooted){
      e.stage=e.age>=life.mature?2:e.age>=life.sprout?1:0;
      if(e.stage>0)for(const hitter of m.players)if(swatJaw(m,hitter,e))break;
      let groundedAt=e.age-dt;
      if(e.flying){
        e.rootStart=null;
        const contact=flyFlower(m,e,dt,false);
        if(contact==null)return;
        groundedAt+=contact;
      }
      if(e.stage<2)return;
      if(e.rootStart==null)e.rootStart=Math.max(life.mature,groundedAt);
      const rootAt=e.rootStart+life.rootDelay;
      if(e.age+1e-9<rootAt)return;
      e.rooted=true;e.rootAt=rootAt;e.bites=[false,false];
      e.t=life.rootLife-Math.max(0,e.age-rootAt);
      gardenBurst(m,e,'root',.8);
    }
    if(e.t<=1e-9){e.t=0;gardenBurst(m,e,'jaw',.62);return;}
    if(e.strikes&&e.strikes.every(hit=>!hit||e.age-hit.at>=bite.bind+bite.recoil))delete e.strikes;
    for(const visitor of m.players){
      const gap=rootDistance(m,e,visitor);
      if(gap>1.02||visitor.y>.72)e.bites[visitor.idx]=false;
      if(e.bites[visitor.idx]||visitor.y>=bite.height||gap>=bite.radius)continue;
      e.bites[visitor.idx]=true;e.biteCount++;
      (e.strikes||=[null,null])[visitor.idx]={at:e.age,x:visitor.x,z:visitor.z||0};
      visitor.cnt.jawAnchor={x:visitor.x,z:visitor.z||0};
      visitor.buff.jawBind=bite.bind;visitor.buff.jawSlow=bite.bind+bite.slow;
      visitor.vx=visitor.vz=0;visitor.swing=null;visitor.shotQueue3D=null;visitor.bufferedShot=null;visitor.jumpBuffer=0;
      m.proc(owner,'qianhua','大嘴花咬住了'+(visitor===owner?'自己':'对手'));
      if(e.biteCount>=life.bites){
        // Retire the trap immediately. Its final bite can still finish on screen.
        e.k='mouthFlowerFade';e.t=bite.bind+bite.recoil;return;
      }
    }
  }
  function stepGarden(m,e,p,dt){
    if(m.phase!=='rally')return;
    const opponent=m.players[1-e.o];
    if(e.k==='siphonVine'){
      const bank=p.cnt.garden?.vines;
      if(e.t<=0&&bank&&bank.batch===e.batch&&++bank.spent===3)delete p.cnt.garden.vines;
      return;
    }
    if(e.k==='gardenForm'){
      e.x=p.x;e.z=p.z||0;e.y=p.y+2.1;
      if(e.recipe==='glider'&&p.onGround){e.t=0;p.buff.canopy=0;}return;
    }
    if(e.k==='vineSnare'){const target=m.players[e.target];e.x=target.x;e.y=target.y+.95;e.z=target.z||0;return;}
    if(e.k==='mouthFlower'){stepMouthFlower(m,e,p,dt);return;}
    if(e.k==='gardenGust'){if(e.t>0)liftWithGust(m,e,p);return;}
    if(e.k==='gardenPod'){
      e.x+=e.vx*dt;e.z+=e.vz*dt;
      for(const jaw of m.ents)if(jaw.k==='mouthFlower'&&!jaw.flying&&!jaw.rooted&&rootDistance(m,e,jaw)<.62){
        gardenBurst(m,e,'cannon',.52);jaw.x=clamp(jaw.x+1.6*p.dir,-C.HALF+.2,C.HALF-.2);
        jaw.rootStart=null;e.t=0;return;
      }
      if(opponent.y<.58&&rootDistance(m,e,opponent)<.56){gardenBurst(m,e,'cannon',.52);m.spend(opponent,12);opponent.buff.podStagger=.55;e.t=0;}
      return;
    }
    if(e.k==='gardenBurr'){
      if(e.age>=.35&&opponent.onGround&&opponent.y<.4&&rootDistance(m,e,opponent)<.62){gardenBurst(m,e,'burr',.7);opponent.buff.burrSlow=1.6;e.t=0;}
      return;
    }
    if(e.k!=='specimen')return;
    if(e.formOpen&&!(p.buff[e.recipe==='glider'?'canopy':'rollForm']>0)){e.formOpen=false;e.followUp=false;}
    e.stage=e.age>=YY.botanyGrowth.mature?2:e.age>=YY.botanyGrowth.sprout?1:0;
    if(e.stage<2)return;
    e.cd=Math.max(0,e.cd-dt);
    const radius=YY.botanySpecies[e.recipe].radius;
    if(e.recipe==='carpet'){
      const folded=opponent.onGround&&opponent.y<.3&&rootDistance(m,opponent,e)<radius;
      if(folded){opponent.buff.carpetSlow=.04;opponent.buff.carpetPollen=.45;}
      e.fold=clamp((e.fold||0)+(folded?5:-3)*dt,0,1);
    }
    if(e.recipe==='belt'){
      const pulse=Math.min(dt,e.surge||0);
      const travel=4.8*pulse+3.1*(dt-pulse);
      e.surge=Math.max(0,(e.surge||0)-dt);
      const side=opponent.side,half=m.halfOf(opponent.idx);
      if(opponent.onGround&&opponent.y<.3&&opponent.x*side>0&&rootDistance(m,opponent,e)<radius){
        opponent.x=side*clamp(side*(opponent.x+e.dir*travel*.5),C.X_NEAR,Math.min(C.X_FAR,half+.6));
      }
      for(const flower of m.ents)if(flower.k==='mouthFlower'&&!flower.flying&&!flower.rooted&&flower.x*side>0&&rootDistance(m,flower,e)<radius){
        flower.x=side*clamp(side*(flower.x+e.dir*travel),.35,half);
      }
    }
    if(e.recipe==='burr'&&e.cd===0&&opponent.onGround&&opponent.y<.3&&rootDistance(m,e,opponent)<radius){
      const vz=m.courtMode==='3d'?opponent.vz||0:0,speed=Math.hypot(opponent.vx,vz);
      if(speed>.65){
        e.cueAt=e.age;e.cd=.95;
        m.addEnt('gardenBurr',p.idx,opponent.x-.7*opponent.vx/speed,.08,3.2,{sid:'luchao',recipe:e.recipe,z:(opponent.z||0)-.7*vz/speed});
      }
    }
  }
  // Both courts pose the hand and test the two sweeping faces from the same crank angle.
  YY.spinRacketFrame=function(p,e,spatial,age=e.age){
    const angle=e.ph0+e.w*age,c=Math.cos(angle),s=Math.sin(angle);
    const grip=[p.x+p.dir*(.32+.10*c),p.y+1.28+.11*s,(p.z||0)+(spatial?p.dir*(.23+.08*s):0)];
    const axis=[p.dir*c,s*(spatial?.4:.7),spatial?p.dir*s*Math.sqrt(.84):0];
    const radius=e.swept&&age-e.sweepAt<.18?e.r+.2:e.r;
    return {angle,grip,axis,heads:[1,-1].map(sign=>grip.map((x,i)=>x+sign*axis[i]*radius))};
  };
  const sketchRules=YY.sketchRules;
  const sketchDirectionDot=Math.cos(sketchRules.directionTolerance*Math.PI/180);
  const sketchNames=YY.sketchNames={advance:'向网',retreat:'后撤',left:'左移',right:'右移',stand:'站定',rise:'上升',fall:'下落',air:'腾空',clear:'高远',drop:'吊球',smash:'扣杀'};
  const strokeKeys=['clear','drop','smash'];
  function liveStroke(p){
    const sw=p.swing;
    if(sw&&!sw.serve&&!sw.hit&&!sw.contact&&sw.t<=C.SW_W1&&strokeKeys.includes(sw.btn))return sw.btn;
    return null;
  }
  function sketchDirection(p){
    const vx=p.vx||0,vz=p.vz||0,length=Math.hypot(vx,vz);
    if(length<.45){
      const label=p.onGround?'stand':p.vy>.18?'rise':p.vy<-.18?'fall':'air';
      return {x:0,z:0,label};
    }
    return {x:vx/length,z:vz/length,label:Math.abs(vz)>Math.abs(vx)?(vz*-p.dir>0?'right':'left'):(vx*p.dir>0?'advance':'retreat')};
  }
  const sketchEnd=YY.sketchEnd=a=>Math.max(a.until,a.nuoxiangUntil||0,a.jiebiUntil||0,a.gaifengUntil||0);
  const sketchRemaining=YY.sketchRemaining=(m,a)=>Math.max(0,a.pausedLeft??(sketchEnd(a)-m.time));
  const photoOf=YY.sketchPhoto=(m,p)=>{const a=p?.cnt?.sketch;return a&&sketchRemaining(m,a)>0?a:null;};
  function pauseSketch(p,time){
    const a=p.cnt.sketch;if(!a)return;
    a.pausedLeft??=Math.max(0,a.until-time);
    delete a.nuoxiangUntil;delete a.jiebiUntil;delete a.gaifengUntil;delete a.rewrite;
  }
  function resumeSketch(p,time){
    const a=p.cnt.sketch;
    if(a?.pausedLeft!=null){a.until=time+a.pausedLeft;delete a.pausedLeft;}
  }
  const photoTarget=YY.sketchTarget=photo=>{
    // A visiting opponent may already be standing in the painter's half.
    const sameHalf=photo.x*photo.dir>0;
    return sameHalf?{x:photo.x,z:photo.z}:{x:-photo.x,z:-photo.z};
  };
  function currentIdentity(m,p){
    return p.cnt?.borrow?.identity||m.charIds?.[p.idx]||YY.skillOwner(p.passive)?.id||
      YY.skillOwner(p.kit?.act?.[0])?.id||YY.CHARS.find(c=>YY.lookOf(c.id).name===m.looks?.[p.idx]?.name)?.id||null;
  }
  function recentReturn(m,p){
    const seen=p.cnt?.seenStroke,s=m.shuttle;
    if(!seen||seen.until<=m.time||seen.hit!==m.hitCount||s.lastHitter!==1-p.idx)return null;
    return s.live&&!s.held&&!s.netHit&&!s.ctl&&!s.hide&&!(s.veil>0)&&!YY.clubHintHidden?.(m,p.idx)?seen:null;
  }
  const sampledStroke=(m,p)=>liveStroke(m.players[1-p.idx])||recentReturn(m,p)?.btn||null;
  function captureReason(m,p){
    if(!m.skillsOn||p.passive!=='suxieben'||m.phase!=='rally')return '回合中写生';
    if(p.buff?.jawBind>0)return '暂时无法写生';
    if(p.cnt.drawReady>m.time)return '冷却 '+Math.ceil(p.cnt.drawReady-m.time)+'秒';
    const o=m.players[1-p.idx];
    if(YY.teacherConcealed?.(m,o))return '等待对手现身';
    return sampledStroke(m,p)||!o.onGround||sketchDirection(o).label!=='stand'?null:'等对手移动或挥拍';
  }
  YY.captureReason=captureReason;
  function captureSketch(m,p){
    if(captureReason(m,p))return false;
    const o=m.players[1-p.idx],move=sketchDirection(o),stroke=sampledStroke(m,p),s=m.shuttle;
    const swing=o.swing;
    const visible=s.live&&!s.hide&&!s.veil&&!YY.clubHintHidden?.(m,p.idx);
    p.cnt.sketch={x:o.x,y:o.y,z:o.z||0,dir:o.dir,mx:move.x,mz:move.z,heading:move.label,
      air:!o.onGround,vy:o.vy||0,vx:o.vx||0,vz:o.vz||0,stroke,style:o.swing?.style||null,kind:o.swing?.kind,
      swingT:o.swing?.t||0,swingDur:o.swing?.dur||C.SW_DUR,stillTime:m.time,phase:o.runPhase||0,identity:currentIdentity(m,o),
      motion:{...o.motion},gear:o.gear&&{...o.gear},
      pose:swing&&{btn:swing.btn,style:swing.style,kind:swing.kind,t:swing.t,dur:swing.dur,hand:swing.hand,q:swing.q,
        contact:swing.contact?.x!=null?{...swing.contact}:null,strike3D:swing.strike3D&&{...swing.strike3D}},
      ball:visible?{x:s.x,y:s.y,z:s.z||0,vx:s.vx,vy:s.vy,vz:s.vz||0}:null,
      until:m.time+sketchRules.life};
    p.cnt.drawReady=m.time+sketchRules.cooldown;
    trackSketchWindows(m,p);
    m.addEnt('sketchDrawing',p.idx,p.x,p.y,.62,{z:p.z||0});
    m.emit({type:'skillMotion',id:'suxieben',p:p.idx,stage:'draw'});
    return true;
  }
  function sketchTrigger(m,p,id,photo,o){
    if(id==='jiebi'){
      const mark=photoTarget(photo);
      return Math.hypot(p.x-mark.x,m.courtMode==='3d'?(p.z||0)-mark.z:0)<=sketchRules.radius?null:'靠近己方影点';
    }
    const dir=sketchDirection(o);
    if(!photo.mx&&!photo.mz){
      if(!photo.air)return '需移动写真';
      return dir.label===photo.heading?null:'等相同腾空方向';
    }
    if(dir.x*photo.mx+dir.z*photo.mz<sketchDirectionDot)return '等移动同向';
    return null;
  }
  function trackSketchWindows(m,p){
    const a=p.cnt.sketch,o=m.players[1-p.idx];
    if(a.until<=m.time)return;
    for(const id of p.kit?.act||[]){
      if(id==='jiebi'){
        if(p.cnt.borrow||!o.kit?.act?.length||!currentIdentity(m,o))continue;
      }else if(id!=='nuoxiang'||YY.teacherConcealed?.(m,o))continue;
      if(!sketchTrigger(m,p,id,a,o))a[id+'Until']=m.time+sketchRules.window;
    }
  }
  function photoReason(m,p,id){
    const a=photoOf(m,p),o=m.players[1-p.idx];
    if(m.phase!=='rally')return '等回合开始';
    if(!a)return '先按写生';
    if(id==='jiebi'){
      if(p.cnt.borrow)return '已在借笔';
      if(!o.kit?.act?.length||!currentIdentity(m,o))return '对手没有主动技能';
    }else if(YY.teacherConcealed?.(m,o))return '等对手现身';
    if(id==='gaifeng'){
      if(a.until<=m.time&&!(a.gaifengUntil>m.time))return '先按写生';
      if(!a.stroke)return '需挥拍写真';
      const stage=rewriteStage(m,p,a);
      if(stage==='armed')return '已预写·'+sketchNames[a.rewrite];
      if(stage==='spent')return '本拍已改锋';
      if(stage==='flight'&&a.gaifengUntil===recentReturn(m,p).until)return null;
      return a.until>m.time?null:'先按写生';
    }
    if(a[id+'Until']>m.time)return null;
    if(a.until<=m.time)return '先按写生';
    return sketchTrigger(m,p,id,a,o);
  }
  YY.photoReason=photoReason;
  function sketchFlash(m,p,id,from,to,extra){
    m.addEnt('sketchFlash',p.idx,from.x,from.y||.08,.9,{sid:id,z:from.z||0,
      dx:to.x-from.x,dz:(to.z||0)-(from.z||0),toY:to.y||.08,space3D:m.courtMode==='3d',...extra});
  }
  const originalKits=new WeakMap();
  function finishBorrow(m,p){
    const form=p.cnt.borrow;
    if(!form)return;
    const original=originalKits.get(p);
    if(original){p.kit=original;p.skill=original.act[0];originalKits.delete(p);}
    delete p.cnt.borrow;delete p.cnt.skillBuffer;
    if(form.market)p.market=null;
    if(form.act.some(id=>['luchao','xingyin','qianhua'].includes(id))&&p.cnt.garden){
      if(p.cnt.garden.vines)p.cnt.garden.notes=[];
      else delete p.cnt.garden;
    }
    sketchFlash(m,p,'jiebi',p,p,{restore:true});
  }
  function rewriteKey(old,back){
    const pair={drop:['clear','smash'],clear:['drop','smash'],smash:['drop','clear']};
    return pair[old][back?1:0];
  }
  function rewriteStage(m,p,photo){
    if(photo.rewrite&&photo.until>m.time)return 'armed';
    const o=m.players[1-p.idx],windup=liveStroke(o);
    if(windup===photo.stroke&&!o.swing?.rewritten)return 'windup';
    const seen=recentReturn(m,p);
    if(seen?.used||o.swing?.rewritten&&!o.swing.hit&&!o.swing.contact)return 'spent';
    return seen?.btn===photo.stroke?'flight':'prepare';
  }
  YY.rewriteStage=rewriteStage;
  function rewriteSwing(m,p,o,sw,next){
    const before=sw.btn;
    sw.btn=next;sw.fromStyle=sw.style;sw.style=m.swingStyle(o,next);sw.feinted=true;sw.rewritten=true;
    m.emit({type:'swing',p:o.idx,btn:next,style:sw.style});
    sketchFlash(m,p,'gaifeng',{x:o.x,y:o.y+1.35,z:o.z},o,{before,after:next});
    m.proc(p,'gaifeng',sketchNames[before]+' → '+sketchNames[next]);
  }
  function triggerPreparedRewrite(m,p,o,sw){
    const a=p.cnt.sketch;
    if(!a?.rewrite||a.until<=m.time||a.stroke!==sw.btn||sw.rewritten)return;
    const slot=p.kit?.act.indexOf('gaifeng'),cost=YY.skillEnergyCost(p,'gaifeng');
    if(!m.skillsOn||slot==null||slot<0||p.buff.jawBind>0||p.energy<cost)return;
    const next=a.rewrite;delete a.rewrite;
    m.cupRules?.pay(p,"gaifeng",cost);
    p.energy-=cost;p.skillCd=Math.max(p.skillCd,.4);
    rewriteSwing(m,p,o,sw,next);
    m.emit({type:'skill',p:p.idx,id:'gaifeng',name:SKD('gaifeng').name,slot,...(m.cupEffects?{paid:cost}:{})});
  }
  function rewriteFlight(m,p,o,seen,next){
    const s=m.shuttle,dir=o.dir,env=m.physEnv();
    const type=next==='smash'&&s.y<1.8?'drive':next;
    const angle={drop:12,clear:56,smash:-14,drive:4}[type];
    // After crossing, a drop can shorten its remaining travel without reversing the shuttle.
    const desired=next==='drop'?1.3:next==='clear'?m.halfOf(p.idx)-.55:m.halfOf(p.idx)*.68;
    const depth=Math.max(s.x*dir+.35,desired);
    if(m.courtMode==='3d'){
      const z=clamp(m.pred?.landZ??s.z,-YY.COURT3D.halfWidth,YY.COURT3D.halfWidth);
      Object.assign(s,YY.solveShot3D(s,{x:dir*depth,z},type,1,env,angle));
    }else if(dir*s.x<0){
      [s.vx,s.vy]=m.launchFrom(s.x,s.y,dir,angle,depth,.16,env);
    }else{
      const speed=YY.solveSpeed(s.x,s.y,dir,angle,depth-s.x*dir,env),rad=angle*Math.PI/180;
      s.vx=dir*speed*Math.cos(rad);s.vy=speed*Math.sin(rad);
    }
    if(s.shot==='tumble'&&s.oppQ===.82)s.oppQ=1;
    s.shot=type;s.speed=Math.hypot(s.vx,s.vy,s.vz||0);s.ver++;
    m.rePred();p.replan=true;seen.used=true;
    sketchFlash(m,p,'gaifeng',s,s,{before:seen.btn,after:next});
    m.proc(p,'gaifeng','补改 · '+sketchNames[seen.btn]+' → '+sketchNames[next]);
  }
  function portraitDestination(m,p,id,v){
    const o=m.players[1-p.idx],a=photoOf(m,p),spatial=m.courtMode==='3d';
    const side=m.playerSide?.(o)??(o.cnt?.school?.visit?.phase==='visit'?-o.side:o.side);
    const half=m.sk?.half?.[side<0?0:1]??C.HALF;
    const travel=(id==='nuoxiang'?sketchRules.shift:sketchRules.borrowShift)*v.r;
    const x=v.manual?o.x+p.dir*(spatial?v.y:v.x)*travel:id==='nuoxiang'&&a?side*Math.abs(a.x):o.x;
    const z=v.manual?(o.z||0)+(spatial?v.x*travel:0):id==='nuoxiang'&&a?a.z:o.z||0;
    return {x:side*clamp(side*x,C.X_NEAR,Math.min(C.X_FAR,half+.6)),
      y:!v.manual&&id==='nuoxiang'&&a?a.y:o.y,z:spatial?clamp(z,-YY.COURT3D.moveLimit,YY.COURT3D.moveLimit):0};
  }
  function stepPortraitShift(m,o,dt){
    const d=o.cnt.portraitShift,side=m.playerSide(o);
    if(m.phase!=='rally'||side!==d.side||o.buff.jawBind>0){delete o.cnt.portraitShift;return;}
    d.elapsed+=dt;
    const u=clamp(d.elapsed/sketchRules.shiftTime,0,1),ease=u*u*(3-2*u);
    o.x=side*clamp(side*lerp(d.x,d.toX,ease),C.X_NEAR,Math.min(C.X_FAR,m.halfOf(side<0?0:1)+.6));
    o.vx=0;
    if(m.courtMode==='3d'){o.z=lerp(d.z,d.toZ,ease);o.vz=0;}
    if(u>=1)delete o.cnt.portraitShift;
  }
  function castPortrait(m,p,id,aim){
    const photo=photoOf(m,p),o=m.players[1-p.idx];
    if(id==='nuoxiang'||id==='jiebi'&&aim.manual){
      const from={x:o.x,y:o.y,z:o.z||0};
      const to=portraitDestination(m,p,id,aim);
      if(id==='nuoxiang'&&aim.manual){
        o.cnt.portraitShift={side:m.playerSide(o),elapsed:0,x:o.x,z:o.z||0,toX:to.x,toZ:to.z};
      }else{
        delete o.cnt.portraitShift;o.x=to.x;if(m.courtMode==='3d')o.z=to.z;
      }
      if(!aim.manual){o.y=photo.y;o.onGround=!photo.air;o.vy=photo.air?photo.vy:0;}
      o.hist.length=0;o.replan=true;
      sketchFlash(m,p,'nuoxiang',from,to,{action:photo.stroke||photo.heading,dragged:aim.manual});
    }
    delete photo[id+'Until'];
    if(id==='gaifeng'){
      const next=rewriteKey(photo.stroke,aim.manual&&(m.courtMode==='3d'?aim.y:aim.x)<-.25);
      if(rewriteStage(m,p,photo)==='flight')rewriteFlight(m,p,o,recentReturn(m,p),next);
      else rewriteSwing(m,p,o,o.swing,next);
      return;
    }else if(id==='jiebi'){
      const acts=o.kit.act.slice(),identity=currentIdentity(m,o);
      // Copy equipped buttons only. The lender retains its counters, devices and energy.
      originalKits.set(p,p.kit);
      p.cnt.borrow={identity,act:acts,until:m.time+sketchRules.borrow,market:!p.market&&acts.some(k=>['ganggan','jiepan','qiquan'].includes(k))};
      p.kit={passive:p.passive,act:acts};p.skill=acts[0];p.skillCd=.14;
      if(p.cnt.borrow.market)m.initMarket(p);
      if(acts.some(k=>['luchao','xingyin','qianhua'].includes(k))){
        const g=gardenOf(p);g.notes=(o.cnt.garden?.notes||[]).slice();
      }
      sketchFlash(m,p,id,p,p,{identity});
    }
    m.proc(p,id,id==='nuoxiang'?'换位':'借笔变身');
  }
  // Deployment only moves a helper into position. Each press opens one short
  // racket window. Use the entity's own clock so pauses and snapshots agree.
  const helperFor=(m,p,id)=>(m.ents||[]).find(e=>e.o===p.idx&&e.k===YY.assistKinds[id]&&e.t>0);
  const guardReady=(m,e)=>m.phase==='rally'&&!!e&&e.t>0&&(e.n??1)>0&&!e.climb&&
    !(e.warm>0)&&!(e.guardReset>e.age)&&!(e.cool>0)&&!(e.cd>0);
  function openGuard(e){
    e.guardUntil=e.age+YY.assistRules.window;
    e.guardReset=e.age+YY.assistRules.interval;
  }
  YY.bunVelocity=(m,p,v)=>{
    const launch=v?.manual&&m.courtMode!=='3d'?{vx:v.x*(7+7*v.r),vy:v.y*(7+7*v.r)}:
      Match.prototype.bunAuto.call(m,p);
    return {...launch,vx:launch.vx*p.dir,vz:launch.vz||0};
  };
  const paperKind={tianan:'paperCart',jiaoyan:'paperPuppet',fanlun:'paperStage'};
  const paperOn=(m,p,id)=>(m.ents||[]).find(e=>e.k===paperKind[id]&&e.o===p.idx&&e.t>0);
  const paperGap=(m,a,b)=>Math.hypot(a.x-b.x,m.courtMode==='3d'?(a.z||0)-(b.z||0):0);
  const puppetRadius=e=>e.boosted?1.48:e.rider?1.3:1.08;
  // Lead the racket into the near edge of the same swept sphere used at contact.
  function preparePuppet(m,p,e,dt){
    const s=m.shuttle;
    let load=0;
    if(e.n>0&&s.live&&!s.held&&!s.netHit&&!s.ctl&&!s.hide&&!(s.veil>0)&&s.lastHitter===1-p.idx){
      const dx=e.x+p.dir*.32-s.x,dy=e.y+1.3-s.y,dz=m.courtMode==='3d'?e.z-s.z:0;
      const vz=m.courtMode==='3d'?s.vz:0,speed=Math.hypot(s.vx,s.vy,vz)||1;
      const along=(dx*s.vx+dy*s.vy+dz*vz)/speed;
      const offSq=dx*dx+dy*dy+dz*dz-along*along,r=puppetRadius(e);
      if(along>0&&offSq<=r*r){
        const lead=Math.max(0,along-Math.sqrt(r*r-offSq))/speed;
        load=clamp(1-lead/(.25*m.shuttleScale()),0,1);
        if(load>0){e.aimX=s.x+s.vx*lead;e.aimY=s.y+s.vy*lead;e.aimZ=(s.z||0)+vz*lead;}
      }
    }
    e.poise=lerp(e.poise||0,load,1-Math.exp(-32*dt));
  }
  function paperCommand(m,e,v){
    if(e.k==='paperCart')return v?.manual||!e.rolling?'reroute':'brake';
    if(e.k==='paperStage')return 'flip';
    if(e.rider&&v?.manual&&(m.courtMode==='3d'?v.y:v.x)<-.4)return 'off';
    return !e.rider&&v?.manual&&v.y>.4?'jump':'guard';
  }
  const paperLabels={brake:'就地刹车',reroute:'改道巡台',flip:'翻起戏台',off:'翻身下车',jump:'跳起截高',guard:'开拍拦截'};
  function paperReady(m,e){
    if(m.phase!=='rally'||!e||e.t<=0)return false;
    if(e.k==='paperCart')return !e.air;
    if(e.k==='paperStage')return e.n>0&&(e.flipAt==null||e.age-e.flipAt>=.75);
    return guardReady(m,e)&&!e.air&&!(e.rest>0);
  }
  function castPaper(m,p,id,v){
    const at=YY.placementTarget(m,p,id,v),common={sid:id,z:at.z,dir:p.dir,n:2};
    if(id==='tianan'){
      m.addEnt('paperCart',p.idx,p.x,0,14,{...common,z:p.z||0,toX:at.x,toZ:at.z,rolling:true,travel:0});
    }else m.addEnt(paperKind[id],p.idx,at.x,0,id==='jiaoyan'?16:14,common);
    p.skillCd=.2;
  }
  function paperBurst(m,e,kind){
    m.addEnt('paperBurst',e.o,e.x,e.y+.15,.42,{z:e.z||0,sid:e.sid,kind,dir:e.dir});
  }
  function paperIncoming(m,p){
    const s=m.shuttle;
    return m.phase==='rally'&&s.live&&!s.held&&!s.netHit&&!s.ctl&&s.crossedNet&&
      s.lastHitter===1-p.idx&&!(s.selfToss>=0)&&s.x*p.side>C.SHUTTLE_R;
  }
  function liftPaperBall(m,p,e){
    const s=m.shuttle;
    // Lead towards the owner's racket; keep even a far-away toss on the home side.
    const targetX=p.side*clamp((p.x+p.dir*.55)*p.side,.65,m.halfOf(p.idx)-.25);
    s.vx=clamp((targetX-s.x)*.92,-3,3);
    s.vz=m.courtMode==='3d'?clamp(((p.z||0)-s.z)*.92,-2.5,2.5):0;
    s.vy=8;s.y=Math.max(.18,s.y);
    m.touchShuttle(p,'lift','纸机关垫球',e.sid,.75,true,{setup:true});
    s.selfToss=p.idx;s.tossSkill=e.sid;m.rePred();paperBurst(m,e,'lift');
  }
  function flipPaper(m,p,stage){
    stage.flipAt=stage.age;stage.used=false;stage.n--;
    if(!stage.n)stage.t=.48;
    paperBurst(m,stage,'flip');
    const cart=paperOn(m,p,'tianan'),doll=paperOn(m,p,'jiaoyan');
    if(cart&&!cart.air&&paperGap(m,cart,stage)<=1.5){
      cart.air=true;cart.vy=8;cart.rolling=true;cart.t=Math.max(cart.t,1.6);cart.y=.02;
    }
    if(doll&&!doll.rider&&!doll.air&&paperGap(m,doll,stage)<=1.5){
      openGuard(doll);doll.air=true;doll.boosted=true;doll.vy=8.5;doll.y=.02;
    }
    if(p.onGround&&paperGap(m,p,stage)<=1.5&&!(p.buff.prismThorns>0||p.buff.jawBind>0)){
      p.onGround=false;p.vy=m.jumpVelocity(p)*1.17;p.jumpBuffer=0;m.emit({type:'jump',p:p.idx});
    }
  }
  function recastPaper(m,p,e,v){
    if(!paperReady(m,e))return false;
    const cmd=paperCommand(m,e,v);
    if(cmd==='flip')flipPaper(m,p,e);
    else if(cmd==='brake'){e.rolling=false;paperBurst(m,e,'brake');}
    else if(cmd==='reroute'){
      const at=YY.placementTarget(m,p,'tianan',v);
      e.toX=at.x;e.toZ=at.z;e.rolling=true;
    }else if(cmd==='off'){
      e.rider=0;e.detachFrom=paperOn(m,p,'tianan')?.id;e.air=true;e.vy=2.6;e.offAt=e.age;e.rest=.18;
    }else{
      openGuard(e);
      if(cmd==='jump'){e.air=true;e.vy=6.4;e.y=.02;e.rest=.45;}
    }
    return cmd;
  }
  function stepPaper(m,p,dt,paused){
    const cart=paperOn(m,p,'tianan'),doll=paperOn(m,p,'jiaoyan');
    if(cart){
      cart.travelDir=0;
      if(cart.rolling&&(!paused||cart.air)){
        const dx=cart.toX-cart.x,dz=cart.toZ-cart.z,len=Math.hypot(dx,dz);
        const move=Math.min(len,(cart.air?5.0:3.55)*dt);
        if(move>0)cart.travelDir=Math.sign(dx*p.dir);
        if(len>0){cart.x+=dx*move/len;cart.z+=dz*move/len;cart.travel+=move;}
        if(len<=move)cart.rolling=false;
      }
      if(cart.air){
        cart.y+=cart.vy*dt;cart.vy-=16*dt;
        if(cart.y<=0){
          cart.y=cart.vy=0;cart.air=false;
          if(!paused){
            if(cart.n===0){cart.t=0;paperBurst(m,cart,'break');}
            else paperBurst(m,cart,'brake');
          }
        }
      }
    }
    if(!doll)return;
    if(!paused)doll.rest=Math.max(0,(doll.rest||0)-dt);
    if(doll.rider&&(!cart||cart.t<=0)){doll.rider=0;doll.air=true;doll.vy=0;}
    if(doll.air){
      doll.y+=doll.vy*dt;doll.vy-=16*dt;
      if(doll.y<=0){doll.y=0;doll.air=false;doll.boosted=false;doll.landAt=doll.age;}
    }
    if(paused){
      if(doll.rider&&cart){
        doll.mountPause=Math.min(.21,(doll.mountPause||0)+dt);
        positionRider(doll,cart);
      }
      return;
    }
    if(doll.detachFrom&&(!cart||cart.id!==doll.detachFrom||paperGap(m,doll,cart)>1.15))delete doll.detachFrom;
    if(cart&&cart.t>0&&!cart.air&&!doll.air&&!doll.detachFrom&&!doll.rider&&doll.n>0&&paperGap(m,doll,cart)<1.0){
      doll.rider=cart.id;doll.boardAt=doll.age;doll.mountPause=0;doll.fromX=doll.x;doll.fromZ=doll.z;cart.loadAt=cart.age;
    }
    if(doll.rider)positionRider(doll,cart);
    preparePuppet(m,p,doll,dt);
  }
  function positionRider(doll,cart){
    const t=clamp((doll.age-doll.boardAt+(doll.mountPause||0))/.21,0,1),mount=t*t*(3-2*t);
    doll.x=lerp(doll.fromX,cart.x,mount);doll.z=lerp(doll.fromZ,cart.z,mount);
    doll.y=cart.y+.48*mount+.28*Math.sin(Math.PI*mount);
  }
  // Sweep the cork through the actual contact volume, also across 3D lanes.
  function paperContact(m,prev,e,x,y,radius){
    const s=m.shuttle,dx=s.x-prev.x,dy=s.y-prev.y,z0=prev.z||0,dz=m.courtMode==='3d'?(s.z||0)-z0:0;
    const rz=m.courtMode==='3d'?(e.z||0)-z0:0;
    const u=clamp(((x-prev.x)*dx+(y-prev.y)*dy+rz*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
    const hx=prev.x+u*dx,hy=prev.y+u*dy;
    if(hx*m.players[e.o].side<=C.SHUTTLE_R||Math.hypot(hx-x,hy-y,u*dz-rz)>radius)return false;
    s.x=hx;s.y=hy;if(m.courtMode==='3d')s.z=z0+u*dz;return true;
  }
  function courtReturnFlight(m,p,type,depth,angle){
    const s=m.shuttle,env=m.physEnv();
    let velocity;
    // Brush upward under the tape instead of sending a deep shot into the mesh.
    const rise=(env?.netH||C.NET_H)+C.SHUTTLE_R+.24-s.y;
    const edge=s.x*p.side-C.SHUTTLE_R;
    if(rise>0&&edge<.9){
      const vy=Math.max(9,2.4*Math.sqrt(2*C.G*rise));
      velocity={vx:p.dir*clamp(.82*edge*vy/(rise+.36),.015,4.2),vy,vz:0};
      type='net';
    }else if(m.courtMode==='3d'){
      const opponent=m.players[1-p.idx],lane=opponent.z>=0?-1.8:1.8;
      velocity=YY.solveShot3D(s,{x:p.dir*depth,z:lane},type,1.05,env);
    }else{
      const [vx,vy]=m.launchFrom(s.x,s.y,p.dir,angle,depth,.10,env);
      velocity={vx,vy,vz:0};
    }
    return {...velocity,type};
  }
  // 从真实触球点打向指定落区。平抽优先尝试低弧线，过不了网就降速抬角。
  // 挑球按距离调节仰角，避免后场挑球过高、近网挑球过平。
  YY.sideReturn2D=sideReturn;
  function sideReturn(m,p,env,depth,speed,minTime=0,s=m.shuttle){
    const range=depth-s.x*p.dir,net=(env?.netH||C.NET_H)+C.SHUTTLE_R;
    const high=clamp(69-1.6*range-1.4*(s.y-1.5),44,60);
    for(const v of speed?[speed,speed*.82,speed*.65,speed*.51,12]:[0]){
      let vx,vy;
      if(v){
        const a=YY.solveAngle(s.x,s.y,p.dir,v,range,-78,32,env)*Math.PI/180;
        vx=p.dir*v*Math.cos(a);vy=v*Math.sin(a);
      }else{
        [vx,vy]=m.launchFrom(s.x,s.y,p.dir,high,depth,.13,env);
      }
      const path=YY.simulate(s.x,s.y,vx,vy,5,false,false,env);
      if(!path.netHit&&path.netY>=net+.055&&path.t>=minTime&&Math.abs(p.dir*path.landX-depth)<.08)
        return {vx,vy,vz:0};
    }
    return null;
  }
  // Test the outgoing cork with the match integrator. A low touch next to
  // the tape may only support a short brush, especially into a headwind.
  function puppetFlight(m,p,type,depth,angle,travelDir){
    const s=m.shuttle,spatial=m.courtMode==='3d',env={...m.physEnv()},half=m.halfOf(1-p.idx);
    // These modifiers belong to the incoming stroke and expire on device contact.
    if(s.nf){delete env.paper;delete env.curve;delete env.spin;}
    if(s.rocket==='dive')delete env.gFar;
    if(!spatial&&travelDir){
      const forward=travelDir>0;
      const v=sideReturn(m,p,env,half-(forward?.65:.32),forward?38:0,.28);
      if(v)return {...v,type:forward?'drive':'clear'};
    }
    const tape=env?.netH||C.NET_H,edge=p.side*s.x-C.SHUTTLE_R;
    const lane=spatial?clamp((s.z||0)*.55-(m.players[1-p.idx].z||0)*.35,-1.9,1.9):0;
    const from={x:s.x,y:s.y,z:s.z||0,space3D:spatial,netHit:false,crossedNet:false};
    const accepts=v=>{
      const path=spatial?YY.simulate3D({...from,...v},env,false):
        YY.simulate(s.x,s.y,v.vx,v.vy,5,false,false,env);
      const land=p.dir*path.landX;
      return !path.netHit && land>C.SHUTTLE_R && land<=half-.04 &&
        (!spatial||Math.abs(path.landZ)<=YY.COURT3D.halfWidth-.04) &&
        path.apex<=Math.max(s.y+.55,tape+2.75);
    };
    if(s.y>tape+.12||edge>1.3){
      const target=Math.min(depth,type==='clear'?half-.95:half-.22);
      const flat=type==='clear'?28:angle;
      const [vx,vy]=spatial?[0,0]:m.launchFrom(s.x,s.y,p.dir,flat,target,.13,env);
      const v=spatial?YY.solveShot3D(s,{x:p.dir*target,z:lane},type,1,env):{vx,vy,vz:0};
      if(accepts(v))return {...v,type};
    }
    const rise=Math.max(.15,tape+C.SHUTTLE_R+.16-s.y);
    const lateral=spatial?clamp((lane-from.z)*.55,-1.3,1.3):0;
    for(const vy of [Math.max(4.4,Math.sqrt(2*C.G*rise)*1.46),8.4,10.2]){
      const forward=clamp(edge*vy/(rise+.14),.08,9);
      for(const fraction of [.84,.62,1.02,.40]){
        const v={vx:p.dir*forward*fraction,vy,vz:lateral};
        if(accepts(v))return {...v,type:'net'};
      }
    }
    return null;
  }
  function paperReturn(m,p,e,type,depth,angle,travelDir){
    const shot=e.sid==='jiaoyan'?puppetFlight(m,p,type,depth,angle,travelDir):courtReturnFlight(m,p,type,depth,angle);
    if(!shot)return null;
    Object.assign(m.shuttle,shot);m.afterHit(p,shot,.94,{skill:e.sid,device:true,big:shot.type==='smash'?1:0});
    return shot;
  }
  function paperIntercept(m,p,prev){
    const doll=paperOn(m,p,'jiaoyan'),s=m.shuttle,deep=m.halfOf(1-p.idx)-.55;
    const cart=paperOn(m,p,'tianan'),stage=paperOn(m,p,'fanlun');
    const travelDir=m.courtMode!=='3d'&&cart&&doll?.rider===cart.id?cart.travelDir:0;
    const airborne=m.courtMode!=='3d'&&doll?.air&&doll.boosted;
    if(doll&&doll.n>0&&(doll.guardUntil>doll.age||travelDir||airborne)){
      const radius=puppetRadius(doll);
      const endX=s.x,endY=s.y,endZ=s.z;
      if((doll.missVersion!==s.ver || m.time>=doll.retryAt) && paperContact(m,prev,doll,doll.x+p.dir*.32,doll.y+1.3,radius)){
        const high=s.y>=1.95,short=doll.rider&&!high&&Math.abs(m.players[1-p.idx].x)>3.4;
        const type=high?'smash':short?'drop':'clear';
        const angle=high?(doll.boosted?-23:-14):short?30:48;
        const contact={x:s.x,y:s.y,z:s.z||0};
        const shot=paperReturn(m,p,doll,type,short?1.35:deep,angle,travelDir);
        if(!shot){
          s.x=endX;s.y=endY;if(m.courtMode==='3d')s.z=endZ;
          doll.missVersion=s.ver;doll.retryAt=m.time+.10;
        }else{
          delete doll.guardUntil;doll.n--;doll.strikeAt=doll.age;
          if(!doll.n)doll.t=.46;
          const speed=Math.hypot(shot.vx,shot.vy,shot.vz||0)||1;
          doll.strike={...contact,type:shot.type,dx:shot.vx/speed,dy:shot.vy/speed,dz:(shot.vz||0)/speed};
          m.addEnt('paperBurst',doll.o,contact.x,contact.y,.34,{z:contact.z,sid:'jiaoyan',kind:'contact',dir:p.dir,strike:doll.strike});
          m.proc(p,'jiaoyan',(doll.boosted?'登台截高':doll.rider?'随车截击':'武生截击')+' · 余'+doll.n+'拍');
          return true;
        }
      }
    }
    // A launched cart owns an overlapping contact with its launch board.
    if(cart?.air&&cart.n>0&&paperContact(m,prev,cart,cart.x+p.dir*.27,cart.y+.55,1.12)){
      cart.n--;paperBurst(m,{...cart,x:s.x,y:s.y,z:s.z},'aerial');
      const high=s.y>=1.95;
      paperReturn(m,p,cart,high?'smash':'drive',deep,high?-18:16);
      m.proc(p,'tianan','飞车反击');return true;
    }
    if(stage&&stage.flipAt!=null&&!stage.used&&stage.age-stage.flipAt<.40&&
      paperContact(m,prev,stage,stage.x,.55,1.00)){
      stage.used=true;liftPaperBall(m,p,stage);return true;
    }
    if(cart&&cart.n>0&&paperContact(m,prev,cart,cart.x+p.dir*.27,cart.y+.52,.86)){
      cart.n--;liftPaperBall(m,p,cart);return true;
    }
    return false;
  }
  YY.courtResourceLabel=(p,m)=>{
    if(p.cnt?.garden){
      const g=p.cnt.garden;
      return (g.vines?'锁谱 ':'花谱 ')+(YY.botanyNotation(g.notes)||'—')+(g.vines?' · 已用 '+g.vines.spent+'/3':'');
    }
    return '';
  };
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  /** 线段 p1→p2 与线段 q1→q2 的交点参数（无交点返回 null） */
  /** 二次贝塞尔曲线上的点 */
  function bez(P, u) {
    const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1]];
  }
  /** 线段 p1→p2 到点 (cx, cy) 的最近距离 */
  function segDist(p1x, p1y, p2x, p2y, cx, cy) {
    const dx = p2x - p1x, dy = p2y - p1y, L = dx * dx + dy * dy;
    const t = L ? clamp(((cx - p1x) * dx + (cy - p1y) * dy) / L, 0, 1) : 0;
    return Math.hypot(p1x + dx * t - cx, p1y + dy * t - cy);
  }
  function segHit(p1x, p1y, p2x, p2y, q1x, q1y, q2x, q2y) {
    const rx = p2x - p1x, ry = p2y - p1y, sx = q2x - q1x, sy = q2y - q1y, den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((q1x - p1x) * sy - (q1y - p1y) * sx) / den, u = ((q1x - p1x) * ry - (q1y - p1y) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
  }

  Object.assign(Match.prototype, {
    initMarket(p) {
      return p.market || (p.market = { coins:500, tier:2, bet:null, delta:0, flash:0 });
    },
    marketGearTier(p) {
      if (!this.skillsOn || !p?.market || p.cnt.borrow?.market || YY.marketDebt(p.market)) return -1;
      return YY.marketTier(p.market);
    },
    marketGearState(p) {
      return p.cnt.gearEx || (p.cnt.gearEx = { shield: 0, shieldHits: 0, jetCd: 0 });
    },
    jawInReach(p){return this.ents.some(e=>e.k==='mouthFlower'&&jawReach(this,p,e));},
    turnStep(p, dir, cost) {
      if(this.cupRules?.turn(p))cost=0;
      if (this.marketGearTier(p) >= 3) {
        const gear = this.marketGearState(p);
        if (gear.jetCd <= 0) {
          gear.jetCd = 1.8; p.buff.jetBurst = .45;
          this.addEnt('jetStep',p.idx,p.x,.08,.35,{dir});
          this.proc(p,'jihui','喷射跑鞋 · 急转加速');
        }
      } else this.spend(p,C.STAM_TURN*clamp(p.peakV/C.MOVE,0,1.2)*cost);
      this.emit({type:'turn',p:p.idx,v:p.peakV});
    },
    consumeMarketShield(p, reason = '控制') {
      if (this.marketGearTier(p) < 4) return false;
      const ex = this.marketGearState(p);
      if (!(ex.shield > 0)) return false;
      ex.shield = 0; ex.shieldHits = 0;
      p.stamina = Math.min(C.STAM_MAX, p.stamina + 10);
      this.addEnt('suitShield', p.idx, p.x, p.y + 1.0, 0.55);
      this.proc(p, 'jihui', '动力战衣 · 抵消' + reason + ' +10体');
      return true;
    },
    /** 金币增减：决定装备档；≤ 0 负债入狱（囚服、手铐脚镣），赚回来才出狱 */
    marketGain(p, amount, reason) {
      const a = this.initMarket(p), old = a.tier, wasDebt = YY.marketDebt(a.coins);
      const next = clamp(Math.round(a.coins + amount), YY.MARKET_MIN, 9999);
      const equipped=a.equipCoins??a.coins;
      a.delta = next - a.coins; a.coins = next;
      if(p.cnt.borrow?.market)return a.delta;
      const floor=YY.MARKET_TIERS[old].min;
      a.equipCoins = next<=0 || wasDebt || YY.marketTier(next)>old || next<floor-60 ? next : equipped;
      a.tier = YY.marketTier(a); a.flash = 1;
      if (old >= 5 && a.tier < 5) { p.buff.rocketReady = 0; p.cnt.rocketCharge = 0; }
      if (a.tier === 6 && old < 6 && p.cnt.rocketCharge >= YY.marketRocketCapacity(a)) {
        p.cnt.rocketCharge = 0; p.buff.rocketReady = 1;
      }
      if (a.tier >= 4 && old < 4) this.marketGearState(p).shield = 1;
      if (a.tier < 4 && p.cnt.gearEx) { p.cnt.gearEx.shield = 0; p.cnt.gearEx.shieldHits = 0; }
      const debt = YY.marketDebt(next);
      if (debt !== wasDebt) {
        this.proc(p, 'jihui', debt ? '负债入狱！' : '还清债务 · 出狱');
        this.addEnt(debt ? 'jail' : 'coins', p.idx, p.x, p.y + 1.4, debt ? 1.2 : .9);
      } else if (!debt && a.tier !== old) {
        this.proc(p, 'jihui', (a.tier > old ? '购入 · ' : '变卖 · ') + YY.MARKET_TIERS[a.tier].name);
        this.addEnt('coins', p.idx, p.x, p.y + 1.4, .9);
      }
      if (reason && amount) this.proc(p, 'jihui', reason + ' ' + (amount > 0 ? '+' : '') + Math.round(amount));
      return a.delta;
    },
    /** 预览与释放共用放置计算，所有装置都留在合法半场。 */
    skillTarget(p, id, v) {
      const depth=this._skillAim3D?.y ?? (v.manual?v.x:v.scalar||0);
      if(id==='haomao')return {x:p.side*(depth<-.3?3:.8),y:0};
      if(id==='yueqiu')return {x:p.side*(depth>.3?1.7:4.4),y:0};
      if(id==='biaozhi'){
        const o=this.players[1-p.idx];
        return {x:o.side*clamp(o.side*o.x+(depth>.3?1:-1),.7,this.halfOf(o.idx)-.3),y:0};
      }
      if(id==='jibei')return {x:v.manual?p.side*clamp(p.side*p.x-depth*v.r*2.4,.8,this.halfOf(p.idx)-.7):p.x,y:0};
      if (id === 'fanshe') { // 反射板：拖动放到指定位置；点按自动放在来球路线上，否则叠在身前组成弹射线路
        const H = this.halfOf(p.idx), at = (d, y) => ({ x:p.side * clamp(d, .6, H - .4), y:clamp(y, .7, 4.2) });
        if (v.manual) return at(p.side * p.x - v.x * 3.3 * v.r, p.y + 1.35 + v.y * 3.3 * v.r);
        const boards = this.ents?.filter(e => e.o === p.idx && (e.k === 'board' || e.k === 'geoNode' && e.guard)) || [];
        const free = (x, y) => !boards.some(e => dist(e.x, e.y, x, y) < .9);
        const s = this.shuttle, pr = this.pred;
        if (s && pr && pr.pts && s.live && s.lastHitter !== p.idx) {
          const el = this.time - (pr.t0 ?? this.time);
          for (const k of pr.pts) if (k.t > el + .5 && k.t < el + 1.35 && p.side * k.x > .6 && p.side * k.x < H - .4 && k.y > .8 && k.y < 3.6 && free(k.x, k.y)) return { x:k.x, y:k.y };
        }
        let d = p.side * p.x - 1.3, y = 1.45;
        for (let i = 0; i < 3 && !free(at(d, y).x, at(d, y).y); i++) { d -= .8; y += 1.0; }
        return at(d, y);
      }
      if (id === 'shuangji') {
        const o=this.players[1-p.idx], H=this.halfOf(o.idx), half=1.4;
        const offset=this._skillAim3D?depth*2.7:v.manual?depth*2.7*v.r:0;
        const x=o.side*clamp(o.side*o.x+offset,half+.25,H-half-.2);
        const known=p.cnt.habit!=null&&(-p.side*x<3.35)===!!p.cnt.habit;
        const radius=known?1.65:half;
        return {x:o.side*clamp(o.side*x,radius+.2,H-radius-.2),y:.025,half:radius,width:1.05,known};
      }
      if(id==='yueliang'&&!v.manual){
        const at=YY.moonIntercept(this,p);
        if(at)return at;
      }
      const r = v.manual ? 3.3 * v.r : 1.75;
      return { x:p.side * clamp(p.side * (p.x + p.dir * v.x * r), .95, this.halfOf(p.idx) - .35), y:clamp(p.y + 1.35 + v.y * r, .85, 5.3) };
    },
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
    // A small presentation cue for passive state changes with no HUD message.
    passiveCue(p) { this.emit({type:'passiveCue',p:p.idx,id:p.passive}); },
    iceAt(p) {
      if((!this.skillsOn&&!this.predictGround)||this.phase!=='rally'||!p.onGround||p.y>.2)return null;
      return this.ents.find(e=>e.k==='pane'&&e.ground&&e.o!==p.idx&&e.t>0&&e.age>=(e.warm??.35)&&
        Math.abs(p.x-e.x)<=e.half&&(this.courtMode!=='3d'||Math.abs((p.z||0)-(e.z||0))<=e.width))||null;
    },
    replaceShot(p,shot,ctx={}) {
      const e=this.entOf('replace',1-p.idx),s=this.shuttle;
      if(!e||e.n<=0||e.age<(e.warm??.18)||this.phase!=='rally'||ctx.serve||ctx.device||ctx.ownSide||
        !s.live||s.held||s.ctl||s.netHit||s.lastHitter!==1-p.idx||!s.crossedNet||s.selfToss===p.idx)return false;
      const owner=this.players[e.o],H=this.halfOf(owner.idx),type=e.mode?'drop':'lift';
      const target=e.mode?clamp(1.65,1.1,H-.5):clamp(H-2.6,3.3,Math.min(4.3,H-.9));
      const origType=shot.type,from=YY.SHOT_NAMES[origType]||'回球',wasAtk=!!ATTACK[origType];
      if(this.courtMode==='3d'){
        const z=clamp(shot.direction3D?.z??this.pred?.landZ??0,-2.2,2.2);
        Object.assign(shot,YY.solveShot3D(s,{x:p.dir*target,z},type,1,this.physEnv()));
      }else [shot.vx,shot.vy]=this.launchFrom(s.x,s.y,p.dir,e.mode?42:62,target,.24);
      shot.type=type;shot.reason=null;ctx.replaced=1;ctx.replacedBy=e.o;ctx.replacedAtk=wasAtk;ctx.skill='yati';ctx.newcomerSolved=true;
      if(--e.n<=0)this.dropEnt(e);
      if(wasAtk)p.slow=Math.max(p.slow||0,.25);
      const gain=Math.min(e.refundLeft,wasAtk?10:6);
      e.refundLeft-=gain;
      this.addEnt('replaceHit',e.o,s.x,s.y+.65,.95,{from,to:e.mode?'网前机会球':'甜点高球',n:e.n,z:s.z||0});
      this.proc(owner,'yati',(wasAtk?'拦截强攻 · ':'Ctrl+H ')+from+' → '+(e.mode?'网前':'高球')+(gain?' +'+gain+'能':' · 返能已满')+' · 余 '+e.n+' 次');
      if(gain>0)this.gainEnergy(owner,gain);
      return true;
    },
    /** 来球离拍面的距离（以肩前一臂为甜区） */
    racketGap(p, x, y) { return dist(x, y, p.x + p.dir * 0.6, p.y + C.SHOULDER); },
    incomingTo(p) { const s = this.shuttle; return s.live && !s.held && !s.netHit && s.lastHitter !== p.idx; },

    /** 每一分开始：回合规则复原、回合装置清空；被动标记按规则保留 */
    skReset(first) {
      const sk = this.sk;
      sk.half = [C.HALF, C.HALF]; sk.shift = 0; sk.option = null; sk.potato = null; sk.beat = null;
      if (first) { this.ents = []; sk.netUp = 0; }
      else this.ents = this.ents.filter(e => {
        delete e.guardUntil;delete e.guardReset;
        if (newPersistent(e)) return e.t > 0;
        if((e.k==='paperStage'||e.k==='paperPuppet')&&e.n===0)return false;
        if(e.k==='paperStage'){delete e.flipAt;e.used=false;}
        if(e.k==='paperCart'&&e.n===0)return false;
        if(e.k==='paperPuppet'){e.rest=0;e.poise=0;delete e.strike;delete e.strikeAt;delete e.offAt;delete e.landAt;}
        if (PERSIST[e.k]) { // 场内持续性技能：保留到下一回合，倒计时暂停（见 skStep）
          // Charges, warm-up and activation state keep their exact remaining values.
          if (e.k === 'appoint' && e.home != null) e.x = e.home;
          if(e.k==='gate')e.blocked=false;
          if(e.k==='mini'){if(e.n<=0)return false;settleBetweenPoints(this,e,0);e.turnAt=e.age;delete e.strike;}
          if(e.k==='vineNet'&&e.n===0)return false;
          if(e.k==='mouthFlower'&&e.rooted){delete e.strikes;e.bites=[false,false];}
          if(e.k==='specimen'&&e.recipe==='pitcher'&&e.n===0)return false;
          if(e.k==='specimen'&&(e.formOpen||e.feedAt!=null)){e.followUp=false;e.formOpen=false;delete e.feedAt;}
          return e.t > 0;
        }
        if (!KEEP[e.k]) return false;
        if (e.k === 'foot') { e.n = (e.n || 0) + 1; return e.n < 2; } // 遗憾脚印只等一个回合
        return true;
      });
      for (const p of this.players) {
        for (const k in p.buff) if (first || !PERSIST_BUFF[k]) p.buff[k] = 0;
        const c = p.cnt;
        const keep = { log: c.log || null, streak: c.streak || 0, starCount:first?0:c.starCount||0, dirtySeed: c.dirtySeed };
        if(!first){for(const key of ['sketch','drawReady','borrow'])if(c[key])keep[key]=c[key];}
        if(keep.sketch)pauseSketch(p,this.time);
        const standalone=p.passive&&!c.borrow?[]:p.kit?.act||[];
        if(p.passive==='wuhou'||standalone.some(id=>['luchao','qianhua','xingyin'].includes(id))){
          keep.garden=first?{notes:[]}:gardenOf(p);
        }
        if (!first) { // 持续性的“下一拍”效果跟着状态计时一起保留
          if (p.buff.jiewang > 0) keep.slings = c.slings;
          if (p.buff.tangqiu > 0) keep.sugarBack = c.sugarBack;
          if (p.buff.gravOn > 0) keep.gravLeft = c.gravLeft;
          if(c.ribbon&&(p.buff.silkReady>0||c.ribbon.window>this.time||c.ribbon.stepUntil>this.time))keep.ribbon={...c.ribbon,dash:undefined};
          if(c.cook)keep.cook={last:c.cook.last,panAim:c.cook.panAim};
          if(p.buff.knock>0)keep.kbV=c.kbV;if(p.buff.slip>0)keep.slipV=c.slipV;
          for(const key of ['rocketCharge','calibrate','compile','habit','zones'])if(c[key]!=null)keep[key]=c[key];
          if(c.gearEx)keep.gearEx={...c.gearEx,jetCd:0};
        }
        p.cnt = keep;
        if (p.market) {
          if (first) Object.assign(p.market, { coins:500, equipCoins:500, tier:2, delta:0, flash:0 });
          p.market.bet = null;
          if (!YY.marketDebt(p.market) && YY.marketTier(p.market) >= 4) this.marketGearState(p).shield = 1;
        }
      }
    },

    /** 能否发动第 slot 个主动技能（只看能量与比赛阶段；具体条件见 castCheck） */
    canUse(p, slot = 0) {
      const id = p.kit && p.kit.act[slot], def = id && SKD(id);
      if (!this.skillsOn || !def || def.passive) return false;
      if (this.phase === 'over' || this.phase === 'point' || p.skillCd > 0) return false;
      return p.energy >= YY.skillEnergyCost(p, id, this.courtMode);
    },
    /** 发动条件不满足时返回提示文字 */
    castCheck(p, id) {
      const s = this.shuttle, def = SKD(id), sk = this.sk, o = this.players[1 - p.idx];
      const mine = s.live && s.lastHitter === p.idx && !s.ctl && !s.netHit && s.selfToss !== p.idx;
      if (def.pre) {
        if ((this.phase !== 'serve' && !(this.practice && this.phase === 'idle')) || this.serving) return '发球前才能用';
        return null;
      }
      if (['ganggan','jiepan','qiquan'].includes(id)) {
        const a = this.initMarket(p);
        if (id === 'ganggan') return a.bet ? '这一分已经押过了' : this.phase === 'serve' && this.serving ? '球已经发出去了' : null;
        if (this.phase !== 'rally') return '发球后才能用';
        if (id === 'jiepan') return this.entOf('packet', p.idx) ? '红包还没捡完' : a.coins < 60 ? '至少需要 60 金币' : null;
        return p.buff.gold > 0 ? '金砖球已经备好' : a.coins < 50 ? '至少需要 50 金币' : null;
      }
      if (this.phase !== 'rally' && !YY.skillPlacementOpen(this, id)) return '发球后才能用';
      switch (id) {
        case 'nuoxiang': case 'gaifeng': case 'jiebi': return photoReason(this,p,id);
        case 'tianan': case 'jiaoyan': case 'fanlun': return paperOn(this,p,id)?'纸机关仍在场上':null;
        case 'luchao': return !gardenRecipe(p)?'先亲手完成三次回球':YY.botanyTarget(this,p)?'等植株就绪后再按':null;
        case 'qianhua': return this.entOf('mouthFlower',p.idx)?'大嘴花还在场上':null;
        case 'xingyin': return p.cnt.garden?.vines?'藤蔓仍在守场':!gardenRecipe(p)?'先亲手完成三次回球':null;
        case 'yuyue': return p.onGround ? null : '落地才能用';
        case 'diban': return p.buff.panReady>0?'锅台已备好':s.slam?.o===p.idx?'反弹后再按出锅':null;
        case 'huiguo': return p.buff.wokReady>0?'回锅已备好':s.wok?.o===p.idx||s.ctl?.k==='wok'&&s.ctl.o===p.idx?'回锅尚未结束':null;
        case 'baozi': return s.bun?'球已经包在肉包里':this.entOf('bunFly',p.idx)?'肉包还在飞':null;
        case 'shensuo': case 'xuanpai': case 'youyou':
          if(id==='youyou'&&this.entOf('reel',p.idx))return '飞轮已上弦';
          return this.entOf('pole', p.idx) || this.entOf('spin', p.idx) || this.entOf('yoyo', p.idx) ? '球拍还没收回' : null;
        case 'tafeng': return p.buff.jifeng>0 ? '踏风仍在持续' : null;
        case 'fanshe': case 'zipao': case 'pingyi': return this.geometryCheck(p,id);
        case 'hongxian': return this.entOf('ribbon', p.idx) || (s.ctl && s.ctl.k === 'tether' && s.ctl.o === p.idx) ? '丝带还没收回' : null;
        case 'chaolai': return this.entOf('pool', p.idx) ? '积水还在' : null;
        case 'tongyin': return this.entOf('surge', p.idx) ? '涌浪仍在推进' : null;
        case 'huichao':
          if(this.courtMode!=='3d'){if(s.ctl)return '球正在被控制';if(!this.incomingTo(p)||!s.crossedNet||p.side*s.x<=.15)return '等来球过网';if((s.path||[]).length<=12)return '飞行轨迹还不足';return null;}
          return this.incomingTo(p) && !s.ctl && s.crossedNet && p.side * s.x > .15 && (s.path || []).length > 12 ? null : '球不在己方半场';
        case 'xingmen': return this.entsOf('gate').length>=2?'两扇星门均已布置':null;
        case 'zhongli': return p.buff.gravRest > 0 ? '重力正在稳定' : null;
        case 'yueliang': return this.entOf('moon', p.idx) ? '月亮已经在场' : null;
        case 'haomao': return this.entOf('mini', p.idx) ? '猴子还在守场' : null;
        case 'fengkou': return this.entOf('wind', p.idx) ? '风口还在场' : null;
        case 'jindou': return p.cnt.cloud ? '已经在云上' : this.entOf('cloudRest',p.idx)?'再按追第二球':null;
        case 'fuzhi': return this.entOf('clone', p.idx) ? '复制体还在场上' : null;
        case 'jieli': return s.ctl ? '球正在被控制' : YY.relayPlan(this, p, { x: 0, y: 1, r: .62, manual: false }) ? null : '球不在本体或复制体身边';
        case 'zangshu': return this.entsOf('dirty', p.idx).length ? '脏数据球还在场上' : null;
        case 'yueqiu': return this.entOf('appoint', p.idx) ? '已经有预约' : null;
        case 'shuangji': return this.entOf('pane', p.idx) ? '冻结窗格还在' : null;
        case 'tingyixia': return this.entOf('teacherPlan',p.idx) ? '请君入瓮 · 仍有待用回球' : null;
        case 'yati': return this.entOf('replace', p.idx) ? '替换规则已经生效' : null;
        case 'dangteng': return p.buff.vine > 0 ? '已经在藤上' : null;
        case 'jiezou': return p.buff.teacherHide > 0 ? '老谋深算仍在持续' : p.onGround ? null : '落地后留下幻象';
        case 'tangqiu': return p.buff.tangqiu > 0 ? '已经在等球' : null;
      }
      return null;
    },

    /** 发动技能：slot 0 / 1 对应携带的两个主动技能；可再按的技能先处理第二段 */
    useSkill(p, slot = 0, pr) {
      const id = p.kit && p.kit.act[slot], def = id && SKD(id);
      if (!this.skillsOn || !def || def.passive || p.buff.jawBind>0) return false;

      if (p.buff.prismThorns > 0 && ['yuyue','jindou','jieli_jump','yimo'].includes(id) && !(['yimo','jieli_jump'].includes(id) && this.newcomerEnt(p,id))) {
        this.emit({type:'skillFail',p:p.idx,id,label:'荆棘缠身，暂时无法起跳'}); return false;
      }
      let raw = YY.cleanSkillAim(pr && pr.aim);
      if((paperKind[id]||SKD(id)?.portraitSkill)&&this.courtMode!=='3d'&&pr?.aim==null){
        const move=this.inputs[p.idx].move||0;
        raw=id==='jiaoyan'&&paperOn(this,p,id)?0:{x:move,y:0};
      }
      if(this.courtMode!=='3d'&&['tangqiu','dianbu','jieli_jump','ouzhou','liubai'].includes(id)&&typeof raw==='number'&&raw)raw={x:raw,y:0};
      if(YY.DEPTH_SKILLS.has(id)){
        const tether=this.shuttle.ctl?.k==='tether'&&this.shuttle.ctl.o===p.idx;
        if(pr?.aim==null&&(id!=='hongxian'||tether)&&(id!=='baozi'||this.shuttle.bun))raw=clamp(this.inputs[p.idx].move||0,-1,1);
        if(typeof raw==='number'&&raw)raw={x:raw,y:0};
      }
      // 鱼跃、踏风：不拖动技能键，按住的移动方向就是释放方向（+1 向网 / −1 向后）
      if (def.moveAim) { const mv = clamp(this.inputs[p.idx].move || 0, -1, 1); raw = typeof raw === 'number' && raw ? raw : Math.abs(mv) > 0.25 ? Math.sign(mv) : 0; }
      const vector = YY.skillVector(id, raw);
      if(id==='caiqiu'&&this.courtMode!=='3d'&&this.phase==='rally'){
        const globe=this.entOf('circusGlobe',p.idx);
        if(globe&&!YY.globeRecall(vector)&&!YY.nearGlobe(p,globe)){
          this.emit({type:'skillFail',p:p.idx,id,label:'靠近彩球才能踢，后拖可召回'});
          return false;
        }
      }
      const aim = typeof raw === 'object' ? this.courtMode==='3d'&&id==='fengkou'?raw.y:raw.x : raw;
      if(id==='jingxiang')vector.mirageAim=pr?.mirageAim||this.mirageAim(p,aim);
      if (this.phase !== 'rally' && this.phase !== 'serve' && !(this.practice && this.phase === 'idle')) return false;
      if(id==='xingmen'&&this.entsOf('gate').length===1&&gatesTooClose(this,YY.placementTarget(this,p,id,vector))){
        this.emit({type:'skillFail',p:p.idx,id,label:'两扇星门至少相距'+YY.starGate.minSpacing+'米'});return false;
      }
      if(this.phase!=='rally'&&def.recast&&YY.skillRecastReady(this,p,id)&&!(['xingyin','xingmen'].includes(id)&&YY.skillPlacementOpen(this,id)))return false;
      const stageTiming=this.courtMode!=='3d'||id==='tangqiu';
      const wait=stageTiming?Math.max(p.skillCd||0,YY.skillStageWait?.(this,p,id)||0):p.skillCd;
      // Buffer only an existing second stage. Keep the selected direction and
      // identity; a queued press must never become a new paid cast next point.
      if (def.recast && wait > 0 && wait <= (id==='tangqiu'?ranranRules.step.duration:stageTiming?.22:.1) && YY.skillRecastReady(this, p, id)) {
        const input=this.inputs[p.idx];
        p.cnt.skillBuffer = { id, slot, ...(id==='luchao'?{plant:YY.botanyTarget(this,p)?.id}:{}), aim: raw, move:input.move||0,
          ...(id==='tangqiu'&&this.courtMode==='3d'?{strafe:input.strafe||0}:{}), until: this.time + (stageTiming?.26:.12),
          ...(id==='jingxiang'?{mirageAim:{...vector.mirageAim}}:{}),...(['diban','baozi'].includes(id)?{cookTarget:this.cookTarget(p,vector)}:{}) };
        return true;
      }
      if(stageTiming&&wait>0&&YY.skillRecastReady(this,p,id))return false;
      if(pr?.cookTarget)vector.cookTarget=pr.cookTarget;
      if(def.recast&&p.skillCd<=0){
        const input=this.inputs[p.idx],savedMove=input.move,savedStrafe=input.strafe;let applied;
        if(stageTiming&&Number.isFinite(pr?.bufferMove))input.move=pr.bufferMove;
        if(id==='tangqiu'&&Number.isFinite(pr?.bufferStrafe))input.strafe=pr.bufferStrafe;
        try{applied=this.recast(p,id,aim,vector);}finally{input.move=savedMove;input.strafe=savedStrafe;}
        if(applied){p.skillCd=Math.max(p.skillCd,.16);if(id!=='shensuo')this.emit({type:'skillMotion',p:p.idx,id,stage:paperKind[id]?applied:'recast'});return true;}
      }
      if(YY.assistKinds[id]&&helperFor(this,p,id))return false;
      if(id==='baozi'&&this.entOf('bunFly',p.idx))return false;
      if(id==='luchao'&&YY.botanyTarget(this,p))return false;
      const cost = YY.skillEnergyCost(p, id, this.courtMode);
      if (!this.canUse(p, slot)) {
        if (p.energy < cost && this.time >= (p.cnt.energyHintAt ?? -1)) {
          p.cnt.energyHintAt = this.time + .65;
          this.emit({ type: 'skillFail', p: p.idx, id, label: '能量不足 · ' + Math.floor(p.energy) + '/' + cost });
        }
        return false;
      }
      const why=this.castCheck(p,id);
      if(why&&def.portraitSkill)return false; // Availability hints are private to the painter.
      if (why) { p.skillCd = 0.3; this.emit({ type: 'skillFail', p: p.idx, id, label: why }); return false; }
      if(id==='gaifeng'&&rewriteStage(this,p,p.cnt.sketch)==='prepare'){
        const back=vector.manual&&(this.courtMode==='3d'?vector.y:vector.x)<-.25;
        p.cnt.sketch.rewrite=rewriteKey(p.cnt.sketch.stroke,back);
        return true;
      }
      this.cupRules?.pay(p,id,cost,pr);
      p.energy -= cost; p.skillCd = 0.4;
      this.cast(p, id, aim, vector);
      this.cupRules?.placed(p,id,pr);
      // 反射板施放会切换免费状态，试炼按扣款时的能耗判定返还。
      this.emit({ type: 'skill', p: p.idx, id, name: def.name, slot, ...(this.cupEffects?{paid:cost}:{}) });
      return true;
    },

    cast(p, id, aim = 0, vector) {
      const s = this.shuttle, o = this.players[1 - p.idx], b = p.buff, sk = this.sk;
      const v = vector || YY.skillVector(id, aim);
      const own = (d, lo, hi) => p.side * clamp(d, lo, hi); // 己方半场内、离网 d 米的位置
      const back = aim < -0.3, fwd = aim > 0.3;
      if(SKD(id)?.portraitSkill){castPortrait(this,p,id,v);return;}
      if(paperKind[id]){castPaper(this,p,id,v);return;}
      if(id==='luchao'){placeSpecimen(this,p,gardenRecipe(p),v);return;}
      if(id==='qianhua'){
        this.addEnt('mouthFlower',p.idx,p.x+p.dir*.30,.12,YY.mouthFlowerLife.rootLife,{z:p.z||0,sid:id,stage:0,hits:0,last:-1,
          vx:0,vy:0,vz:0,flying:false,rootStart:null,rooted:false,biteCount:0,space3D:this.courtMode==='3d'});
        return;
      }
      if(id==='xingyin'){deployVine(this,p,v);return;}
      switch (id) {
        // —— 凌风 ——
        case 'yuyue': {
          let w;
          if (Math.abs(aim) > 0.2) w = aim > 0 ? p.dir : p.side;
          else { const tx = this.pred && s.live && s.lastHitter !== p.idx ? this.pred.landX : s.x; w = Math.sign(tx - p.x) || p.dir; }
          p.cnt.diveW = w; p.cnt.diving = 1; p.cnt.diveHit = 0; b.dive = WIND.diveTime; p.skillCd=.22; p.vy = 0.9; p.onGround = false;
          this.addEnt('whirl', p.idx, p.x, 0, 0.75, { w, big: 1 }); // 旋风：卷着她扑出去
          // 顺着扑出去的方向挂起一阵风：影响场上所有球的下落弧线
          const old = this.entOf('gale'); if (old) this.dropEnt(old);
          this.addEnt('gale', p.idx, p.x, 0, 5, { w: w * 1.5 });
          break;
        }
        case 'tafeng': {
          const recovering=b.dive>0||b.prone>0;
          if(recovering){b.dive=b.prone=0;p.cnt.diving=0;}
          b.jifeng=WIND.readyTime;
          const gale=this.entOf('gale',p.idx);
          const wind=this.ents.find(e=>e.k==='wind'&&e.o===p.idx&&(b.tailwind>0||Math.hypot(e.x-p.x,(e.z||0)-(p.z||0))<2.35));
          this.addEnt('whirl',p.idx,p.x,p.y,.48,{z:p.z||0,w:p.dir});
          if (wind) {
            wind.used = 0; wind.t = Math.min(10, wind.t + 2);
            this.gainEnergy(p, 6);
            this.proc(p, id, recovering ? '踏风翻身 · 乘风刷新 +6能' : '踏风 · 风口刷新 +6能');
          } else if (gale) {
            gale.t = Math.min(6, gale.t + 2);
            this.gainEnergy(p, 5);
            this.proc(p, id, recovering ? '踏风翻身 · 借顺风 +5能' : '踏风 · 借顺风 +5能');
          } else if (recovering) {
            this.proc(p, id, '踏风翻身！');
          }
          break;
        }
        case 'fengkou': {
          const t = this.skillTarget(p, 'fengkou', v);
          this.addEnt('wind', p.idx, t.x, t.y, WIND.fieldLife, { z:t.z||0,push:(back ? p.side : p.dir)*3.3, lift:v.manual?v.y*1.8:.65, used:0 });
          break;
        }
        // —— 沧澜 ——
        case 'chaolai': { // 潮来：己方半场漫起一层积水，8 秒内每只来球第一次落水会弹起
          this.addEnt('pool', p.idx, p.side * this.halfOf(p.idx) / 2, 0, 8, { hits: 0, n:2 });
          this.addEnt('splash', p.idx, p.x, 0.2, 0.6);
          this.proc(p, id, '潮来 · 两次托球');
          break;
        }
        case 'tongyin': { // 涌浪推潮：向前推出涌浪，吸纳水滴增势，托球/加压，冲湿落地对手
          const pool = this.entOf('pool', p.idx);
          let power = 0;
          if (pool) { power = 1; pool.t = Math.min(8, pool.t + 2.5); }
          const surge = this.addEnt('surge', p.idx, p.x, 0, 2.35, { dir: p.dir, speed: 6.4, power, ballHit: 0, oppHit: 0, z: p.z || 0 });
          b.tideSave = 3.5;
          this.addEnt('splash', p.idx, p.x, 0.25, 0.55);
          this.proc(p, id, pool ? '涌浪引潮 · 积水延长' : '涌浪推潮！');
          break;
        }
        case 'huichao': { // 沿原路倒流：再按一次在当前位置松手；积水上弹起的球卷起潮涌，倒流更快
          const path = s.path.slice(), tide = !!s.puddle && !!this.entOf('pool', p.idx);
          s.ctl = { k: 'rewind', o: p.idx, path, i: path.length - 1, f: 0, t: 6, tide: tide ? 1 : 0 }; s.ver++;
          this.addEnt('rewind', p.idx, s.x, s.y, 6, { pts: path.filter((_, k) => k % 6 === 0).map(q => [q[0], q[1]]), tide: tide ? 1 : 0 });
          if (tide) { this.addEnt('splash', p.idx, s.x, Math.max(0.2, s.y), 0.6); this.proc(p, id, '潮涌倒流'); }
          break;
        }
        // —— 小红：点、线、面共用场上的作图顶点 ——
        case 'fanshe': case 'zipao': case 'pingyi': this.geometryCast(p,id,v);break;
        // —— 冉冉 ——
        case 'tangqiu': b.tangqiu = 6; p.cnt.sugarBack = back; break;
        case 'hongxian': { // 红丝带朝拖动方向射出，缠住球就拉回拍前
          const spatial=this.courtMode==='3d', aim3D=this._skillAim3D;
          const d=spatial&&aim3D?{x:aim3D.y*3,y:.45,z:aim3D.x*3}:
            !spatial&&v.manual?{x:v.x,y:v.y,z:0}:this.ribbonAuto(p);
          const n=Math.hypot(d.x,d.y,d.z)||1, dx=d.x/n, dy=d.y/n;
          const e=this.addEnt('ribbon',p.idx,p.x,p.y+1.45,1.4,{dx,dy,L:0,ph:0,got:0,
            ...(spatial?{z:p.z,oz:p.z,ray3D:{x:dx*p.dir,y:dy,z:d.z/n}}:{})});
          this.ribbonHead(p, e);
          break;
        }
        // —— 瑞宝 ——
        case 'diban': {
          if(this.panContact(p))this.startSlam(p,v);
          else {b.panReady=8;this.cookState(p).panAim={...v};this.proc(p,id,'锅台备好 · 下一拍砸地');}
          p.skillCd=.16;break;
        }
        case 'huiguo': {
          if(s.live&&!s.held&&!s.ctl&&!s.netHit&&s.lastHitter===p.idx&&s.selfToss!==p.idx&&this.racketGap(o,s.x,s.y)>=1.6){s.wok={o:p.idx,used:0};s.ver++;this.proc(p,id,'回旋上身 · 再按收回');}
          else {b.wokReady=8;this.proc(p,id,'回锅备好 · 下一拍挂回旋');}
          p.skillCd=.16;break;
        }
        case 'baozi': this.throwBun(p,v);p.skillCd=.16;break;
        // —— 星星 ——
        case 'yueliang': {
          const target = this.skillTarget(p, id, v);
          this.addEnt('moon',p.idx,target.x,target.y,YY.moonRules.life,{z:target.z||0,used:0,charged:b.gravOn>0});
          break;
        }
        case 'xingmen': placeGate(this,p,v);break;
        case 'zhongli': {
          b.gravOn=99; p.cnt.gravLeft=gravity.active; p.skillCd=gravity.prepaid;
          const moon = this.entOf('moon', p.idx); if (moon) moon.charged = 1;
          if(s.grav?.o===p.idx)s.gravTried=false;
          if(!this.startGravityPulse())this.proc(p,id,'重力反转 · 待命');
          break;
        }
        // —— 丁丁 ——
        case 'shensuo': { // 拍杆沿身前斜上方越伸越长；再按一次拍头就地击球
          b.shensuo = 3; const e = this.addEnt('pole', p.idx, p.x, p.y + 1.35, 3, { L: 0.45, ph: 0, a: Math.atan2(v.y, v.x), sw: 0, used: 0, boost:b.overclock > 0 || p.cupSignature==='shensuo', ref:v.x < 0 ? -1 : 1 });
          this.poleHead(p, e);
          break;
        }
        case 'xuanpai': // 双头拍绕身一圈：向网先扫身前，后退先扫身后
          b.xuanpai = SKD('xuanpai').dur;
          this.addEnt('spin', p.idx, p.x, p.y + 1.25, b.xuanpai, { ph0: Math.PI / 2, w: (back ? 1 : -1) * Math.PI * 2 / 0.6, r:b.overclock > 0 ? 1.95 : 1.7, boost:b.overclock > 0, used:0, ref:back ? -1 : 1 });
          break;
        case 'youyou': {
          if(this.courtMode!=='3d'){
            this.addEnt('reel',p.idx,p.x,p.y+C.SHOULDER,SKD(id).dur,{sid:id});
            p.skillCd=.12;
            this.proc(p,id,'回线变速 · 下拍挂线');
            break;
          }
          // 纵深场仍使用远端接球器。
          b.youyou = 4; const e = this.addEnt('yoyo', p.idx, p.x, p.y + 1.5, 4, { ax:p.x, ay:p.y+1.5, dx:p.dir*v.x, dy:v.y, d:0.3, max:flywheelReach(v), ph:0, hang:0, used:0, boost:b.overclock > 0 });
          this.yoyoHead(p, e);
          break;
        }
        // —— 猴子 ——
        case 'jindou': { // 筋斗云：飞到来球的最高点悬停，等着空中暴扣
          if (p.cnt.vine) this.releaseVine(p);
          p.cnt.fling = null;
          const t = this.cloudTarget(p);
          p.cnt.cloud = { tx: t.x, ty: t.y, t: 1.4, hi: t.hi }; p.onGround = false; p.vy = 0; p.replan = true;
          this.addEnt('afterimg', p.idx, p.x, p.y, 0.5);
          this.proc(p, id, t.hi ? '筋斗云 → 高点' : '筋斗云');
          break;
        }
        case 'dangteng': { // 抓住头顶的藤蔓：单摆
          let w = Math.abs(aim) > 0.3 ? (fwd ? p.dir : p.side) : 0;
          if (!w) { const tx = this.interceptX(p); w = tx != null ? Math.sign(tx - p.x) || p.dir : p.dir; }
          const L = 2.6, ay = Math.max(4.9, p.y + 4.5), ax = own(p.side * p.x, 1.4, this.halfOf(p.idx) - 1.0);
          p.cnt.vine = { ax, ay, L, th: Math.asin(clamp((p.x - ax) / L, -0.9, 0.9)), w: w * 2.4 + p.vx / L, steer:w, startY:p.y, age:0 };
          b.vine = 2.4; p.onGround = false; p.vy = 0; p.cnt.fling = null;
          this.addEnt('vine', p.idx, ax, ay, 2.4);
          break;
        }
        case 'haomao': { // 毫毛小猴：在己方前后巡逻拦球，还会往对面丢香蕉皮
          const old = this.entOf('mini', p.idx); if (old) this.dropEnt(old);
          const at=this.skillTarget(p,id,v);
          const mini=this.addEnt('mini',p.idx,at.x,0,YY.miniGuard.life,{
            z:at.z||0,sid:id,n:YY.miniGuard.returns,warm:YY.miniGuard.warm,seed:Math.floor(this.random()*4294967296),
            throwT:2.1,peels:1,vx:0,vz:0,turnAt:0});
          mini.nextHop=.74+this.entRand(mini)*.85;mini.airChoice=Math.floor(this.entRand(mini)*3);
          break;
        }
        // —— 路先森 ——
        case 'fuzhi': { // 复制体：留在原地，同步跳跃、挥拍与技能
          const long = this.takeCompile(p), T = long ? 11 : 8;
          this.addEnt('clone', p.idx, p.x, p.y, T, { T, sw: null, hits: 0, warm: 0.3, long: long ? 1 : 0 });
          this.addEnt('cloneFx', p.idx, p.x, p.y, 0.6);
          this.proc(p, id, long ? '复制体 · 编译加长 ' + T + ' 秒' : '复制体已部署');
          break;
        }
        case 'jieli': { // 接力协议：离球近的一端把球垫给另一端（没有复制体时自垫）
          const plan = YY.relayPlan(this, p, v); if (!plan) break;
          const clone=this.entOf('clone',p.idx),z0=s.z||0,toZ=(plan.to==='clone'?clone?.z:p.z)??0;
          s.vx=2*(plan.P[1][0]-s.x)/plan.T;s.vy=2*(plan.P[1][1]-s.y)/plan.T;
          if(s.space3D)s.vz=(toZ-z0)/plan.T;
          const event=this.touchShuttle(p, 'lift', plan.name, id, 0.7, true, {setup:true}); this.pred.hidden = true;
          // This first touch only sets the ball up. The eventual manual
          // return owns the skill attribution, quality and scoring feedback.
          this.routeContact(event,null);
          s.ctl = { k: 'relay', o: p.idx, P: plan.P, z0,toZ,f: 0, T: plan.T, t: plan.T + 0.3, to: plan.to, from: plan.from, high: plan.high ? 1 : 0, q: this.takeCompile(p) ? 0.9 : 0 };
          if (plan.from === 'clone') s.cloneBy = p.idx;
          // 传球动作：本体和复制体一起做（复制体在 skStep 里跟着本体的挥拍）
          p.swing = { t:C.SW_SWEET, btn:'clear', kind:'under', dur:.3, hit:true, prevE:99, judged:true, style:'lift', toss:1, relay:1 };
          if(clone)this.cloneSwing(p,true);
          const striker=plan.from==='clone'?clone.sw:p.swing;
          const actor=plan.from==='clone'?clone:p,ax=actor.x,ay=p.y+C.SHOULDER,az=actor.z||0;
          const reach=Math.hypot(s.x-ax,s.y-ay,z0-az),u=reach>1.06?1.06/reach:1;
          // The relay field extends beyond arm length. A short light link
          // covers that distance without stretching the athlete's elbow.
          const origin={x:ax+(s.x-ax)*u,y:ay+(s.y-ay)*u,z:az+(z0-az)*u};
          striker.contact={t:striker.t,...origin};
          this.addEnt('relayArc', p.idx, plan.tx, plan.ty, plan.T + 0.45, { z:z0,toZ,link:u<1?origin:null,
            pts: Array.from({length:11},(_,i)=>bez(plan.P,i/10)), to: plan.to, high: plan.high ? 1 : 0, T: plan.T });
          this.proc(p, id, plan.label);
          break;
        }
        case 'zangshu': { // 脏数据：从拍前（和复制体拍前）各发一只假装成真球的脏数据球
          const H = this.halfOf(o.idx), od = o.side * o.x, rnd = this.dirtyRand(p);
          const mine = s.live && !s.netHit && s.lastHitter === p.idx && this.pred;
          const real = mine ? o.side * this.pred.landX : null;
          const d1 = real != null ? (real > 3.3 ? 1.5 + rnd() * .6 : H - .7 - rnd() * .6) : (od < 3.3 ? H - .7 - rnd() * .5 : 1.4 + rnd() * .6);
          const launch = (x, y, depth, from) => {
            const deep = depth > 3.3, v2 = this.launchFrom(x, y, p.dir, deep ? 30 + rnd() * 12 : 14 + rnd() * 10, depth, deep ? .35 : .12);
            const lx = YY.simulate(x, y, v2[0], v2[1], 6, false, true, this.env).landX;
            this.addEnt('dirty', p.idx, x, y, 16, { vx: v2[0], vy: v2[1], n: 0, lx, kind: deep ? 'clear' : 'drop', from, seed: Math.floor(rnd() * 1e9) });
          };
          if (!p.swing) p.swing = { t: 0.05, btn: 'clear', kind: 'side', dur: 0.3, hit: true, prevE: 99, judged: true, style: d1 > 3.3 ? 'clear' : 'drop', dirty: 1 };
          launch(p.x + p.dir * 0.6, p.y + C.SHOULDER + 0.25, d1, 'body');
          const cl = this.entOf('clone', p.idx);
          if (cl) launch(cl.x + p.dir * 0.6, (cl.y || 0) + C.SHOULDER + 0.25, clamp(d1 > 3.3 ? 2.0 + rnd() * .8 : H - 1.5 - rnd() * .8, 1.2, H - .4), 'clone');
          this.proc(p, id, cl ? '脏数据 ×2 已注入' : '脏数据已注入', { tip: true });
          break;
        }
        // —— 老陈 ——
        case 'yati': { // 两次（习惯区三次）真实手动触球执行替换，挥空、发球和装置不消耗规则。
          const n = p.cnt.habit != null ? 3 : 2;
          this.addEnt('replace', p.idx, o.x, o.y + 2.6, 12, { mode:back?1:0, n, maxN:n, warm:.18, refundLeft:SKD(id).refundCap });
          this.proc(p, id, (n > 2 ? '习惯区匹配 · ' : '') + '批量替换 ×' + n + ' → ' + (back ? '网前机会球' : '甜点高球'));
          break;
        }
        case 'yueqiu': { // 预约半场：投影持续盯防预约半场，最多代击 2 球
          const at=this.skillTarget(p,id,v),home=at.x,front=Math.abs(home)<3.35;
          const habit = p.cnt.habit != null && !!p.cnt.habit === front;
          const dur = habit ? 12 : 10;
          const ap = this.addEnt('appoint', p.idx, home, 0, dur, { z:at.z||0,zone:front?1:0,home,tx:home,ty:0,n:2,maxT:dur,cd:0,habit:habit?1:0,btn:front?'drop':'clear' });
          this.appointArm(ap, p);
          this.proc(p, id, (habit ? '习惯区预约 · ' : '预约：') + (front ? '前场' : '后场') + ' ×2');
          break;
        }
        case 'shuangji': { // 对手地面冰区：减弱抓地、保留惯性，不控制羽毛球。
          const t = this.skillTarget(p, id, v);
          this.addEnt('pane',p.idx,t.x,t.y,10,{z:t.z||0,ground:1,half:t.half,width:t.width,warm:.35});
          this.proc(p,id,t.known?'习惯区结冰 · 范围扩大':'冻结对方地面 · 小心打滑');
          break;
        }
        // —— 果哥 ——
        case 'ganggan': { // 押这一分：发球前押赔率更高；钱不够也照押（可能借成负债）
          const a = this.initMarket(p), odds = this.phase === 'serve' ? 3 : 2;
          a.bet = { stake: 100, odds }; b.bet = 30;
          this.marketGain(p, -100, '押注');
          this.addEnt('chips', p.idx, p.x, p.y + 2.2, 1.0, { odds });
          this.proc(p, id, '押这一分 · 赢回 ×' + odds); break;
        }
        case 'jiepan': { // 红包雨：撒在对手脚前、身后和来球落点附近
          this.marketGain(p, -60, '撒红包');
          const H = this.halfOf(o.idx), od = o.side * o.x, spots = [od - 1.1, od + 1.1];
          const land = this.pred && s.live && s.lastHitter === p.idx ? o.side * this.pred.landX : od;
          spots.push(Math.abs(land - od) < .6 ? od + (od < H / 2 ? 2 : -2) : land);
          spots.map(d => clamp(d, .6, H - .35)).sort((u, w) => u - w).forEach((d, i, all) => {
            if (i && d - all[i - 1] < .7) d = all[i] = Math.min(H - .35, all[i - 1] + .7);
            this.addEnt('packet', p.idx, o.side * d, 0, 5, { ph: i * 1.7, fall: .45 + i * .12 });
          });
          this.proc(p, id, '红包雨！'); break;
        }
        case 'qiquan': this.marketGain(p, -50, '一掷千金'); b.gold = 6; this.proc(p, id, '金砖球备好了'); break;
        // —— 静川 ——
        case 'jiezou': this.teacherCast(p); break;
        case 'biaozhi': {
          const at=this.skillTarget(p,id,v);
          this.addEnt('cone',p.idx,at.x,0,4.5,{z:at.z||0});
          break;
        }
        case 'tingyixia':
          this.addEnt('teacherPlan',p.idx,p.x,0,10,{z:p.z||0,n:2});
          this.proc(p,id,'请君入瓮 · 两拍设局');
          break;
      }
    },

    /** 再按一次：第二段、提前结束或回收。没有可处理的状态时返回 false（会当作新发动） */
    recast(p, id, aim, vector) {
      const s = this.shuttle, b = p.buff, c = s.ctl;
      if(id==='fuzhi'&&YY.skillRecastReady(this,p,id)){
        const clone=this.entOf('clone',p.idx);
        [p.x,clone.x]=[clone.x,p.x];
        clone.swapped=true;
        p.replan=true;
        for(const x of [p.x,clone.x])this.addEnt('cloneFx',p.idx,x,p.y,.35,{hit:1});
        this.proc(p,id,'复制体换位');
        return true;
      }
      if(paperKind[id])return recastPaper(this,p,paperOn(this,p,id),vector);
      if(YY.assistKinds[id]){
        const e=helperFor(this,p,id);
        if(!guardReady(this,e))return false;
        openGuard(e);
        return true;
      }
      if(this.phase!=='rally'&&id==='luchao')return false;
      if(id==='luchao'){
        const plant=YY.botanyTarget(this,p);
        if(!plantAction(this,p,plant))return false;
        return usePlant(this,p,plant)!==false;
      }
      if(id==='xingyin'&&p.cnt.garden?.vines?.placed<3 && (this.phase==='rally'||YY.skillPlacementOpen(this,id))){deployVine(this,p,vector);return true;}
      if(id==='xingmen'&&this.entsOf('gate').length===1&&this.entOf('gate',p.idx))return placeGate(this,p,vector);
      switch (id) {
        case 'hongxian': {
          if (c && c.k === 'tether' && c.o === p.idx) { this.ribbonFling(p, vector); return true; }
          return !!this.entOf('ribbon', p.idx); // 丝带还在飞：这一下不算新发动
        }
        case 'yueliang': if (c?.k==='orbit' && c.o===p.idx && !c.escape) { this.releaseOrbit(); return true; } return false;
        case 'huichao': if (c && c.k === 'rewind' && c.o === p.idx) { this.releaseRewind(); return true; } return false;
        case 'dangteng': if (p.cnt.vine) { this.releaseVine(p, vector); return true; } return false;
        case 'zhongli': if (b.gravOn > 0) { this.endGravity(p); return true; } return false;
        case 'diban': {
          if(p.buff.panReady>0)return true;
          const c=s.slam;if(!c||c.o!==p.idx||!s.live||s.netHit||s.lastHitter!==p.idx)return false;
          c.outlet=this.cookTarget(p,vector);this.slamOutlet(p);return true;
        }
        case 'huiguo': {
          if(p.buff.wokReady>0||s.ctl?.k==='wok'&&s.ctl.o===p.idx)return true;
          const w = s.wok; if (!w || w.o !== p.idx) return false;
          if (w.used) return true;
          if (!s.live || s.lastHitter !== p.idx || s.ctl || s.netHit) { s.wok = null; return false; }
          if (this.racketGap(this.players[1 - p.idx], s.x, s.y) < 1.6) { this.emit({ type: 'skillFail', p: p.idx, id, label: '来不及收了' }); return true; }
          this.recallWok(p); return true;
        }
        case 'baozi': {
          if(p.buff.bunRethrow>0&&!s.bun&&s.live&&!s.held&&!s.ctl&&!s.netHit){
            this.throwBun(p,vector);return true;
          }
          if (this.entOf('bunFly', p.idx)) return false;
          const bz = s.bun; if (!bz || bz.o !== p.idx || !s.live) return false;
          this.bunRelease(p,vector); return true;
        }
        case 'shensuo': {
          const e = this.entOf('pole', p.idx); if (!e) return false;
          if (e.ph === 0) { if(vector?.manual){e.a=Math.atan2(vector.y,vector.x);this.poleHead(p,e);}this.poleSwing(p, e); }
          else if (e.ph === 2) this.quickRecall(p, e);
          return true;
        }
        case 'youyou': {
          const e = this.entOf('yoyo', p.idx); if (!e) return false;
          if (e.ph === 3) return true; // 正在带球返回，不能删除接力球
          if (e.ph < 2) this.yoyoBack(p, e);
          else this.quickRecall(p, e);
          return true;
        }
        case 'xuanpai': {
          const e = this.entOf('spin', p.idx);
          if (e) { this.spinSweep(p, e, vector); return true; }
          if (p.cnt.recall?.kind === 'spin' && p.buff.shoushi > 0) { this.quickRecall(p, null); return true; }
          return false;
        }
        case 'shuangji': {
          if (c && c.k === 'freeze' && c.o === p.idx) {
            if (!c.thaw) { c.thaw = 1; c.t = Math.min(c.t, .16); this.proc(p, id, '即将解冻'); }
            return true;
          }
          return false;
        }
      }
      return false;
    },

    /** 技能触球：球的归属改为 p，重新开始一段飞行（不经过挥拍，但同样必须过网） */
    touchShuttle(p, shotType, name, id, q, quiet, { setup = false, vinePace = null } = {}) {
      const s = this.shuttle;
      s.oppQ = 1;
      const ctx = { device: true, setup };
      if (this.accountReturn(p, shotType, q, ctx)) {
        const st = this.stats[p.idx];
        st.hits++;
        if (shotType === 'smash' || shotType === 'halfsmash') st.smash++;
      }
      s.warpedBy=null;s.reel=null;
      s.lastHitter = p.idx; s.netHit = false; s.crossedNet = false; s.shot = shotType; s.isServe = false;
      if(this.cupEffects)s.cupDevice=true;
      s.skillTag = id; s.monkey=0; s.cloneBy = null; s.relayQ = 0;
      s.vinePace = vinePace; s.rocket = null; s.gust = null; s.gold = null;
      s.speed = Math.hypot(s.vx, s.vy, s.vz || 0); s.hitX = s.x; s.selfToss = -1; s.ver++; s.path = [];
      if (ctx.cupLeaf) s.cupLeaf = s.ver;
      s.wok = null; s.floorBy = null; s.rush = 0; s.hitAt = this.time; s.slam = null; s.puddle = 0; s.prism = null;s.cookShot=null;
      if(this.skillsOn&&this.gravKit(p))s.grav={o:p.idx};
      s.gravPulse=0;s.gravTried=false;
      this.hitCount++;
      this.pred = YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()); this.pred.t0 = this.time; this.pred.hidden = false;
      const event={ type: 'hit', p: p.idx, shot: shotType, name, q: q ?? 0.6, label: name, speed: s.speed, x: s.x, y: s.y, vx: s.vx, vy: s.vy,
        reason: null, save: false, lowSave: false, serve: false, weak: false, skill: quiet ? null : id, device: true,
        ...(vinePace ? {displaySpeed:s.speed*this.shuttleScale()} : {}) };
      this.emit(event);return event;
    },
    /** 装置代替挥拍完成一次回球：按正常球路求解（会过网），记为 p 的击球 */
    deviceReturn(p, btn, q, id, at, big) {
      const s = this.shuttle;
      if (at) { s.x = at.x; s.y = at.y; if(s.space3D&&Number.isFinite(at.z))s.z=at.z; }
      s.y = Math.max(0.25, s.y); s.ctl = null;
      const shot = this.resolveShot(p, btn, q, false, {device:true});
      s.vx = shot.vx; s.vy = shot.vy; s.live = true; s.held = false; s.netHit = false;
      if (big) this.hitstop = Math.max(this.hitstop, 0.07); // 装置打中的重击：顿帧 + 震屏
      this.afterHit(p, shot, q, { skill: id, device: true, big: big ? 1 : 0 });
    },
    /** 牵引中直接挥拍：先松开丝带，球停在拍前给她打 */
    releaseTether() {
      const s=this.shuttle, owner=s.ctl.o;
      s.ctl=null; s.vx=s.vz=0; s.vy=1.3; s.ver++;
      const e=this.entOf('ribbon',owner); if(e)e.ph=2;
      this.rePred(false);
    },
    /** 红丝带的起点（拍前）与头部 */
    ribbonHead(p, e) {
      e.px = e.x; e.py = e.y;
      const ox = p.x + p.dir * 0.3, oy = p.y + 1.45;
      e.ox = ox; e.oy = oy;
      e.x = ox + e.dx * p.dir * e.L; e.y = Math.max(0.15, oy + e.dy * e.L);
      if (p.side * e.x < 0.12) { e.x = p.side * 0.12; e.L=Math.min(e.L,Math.hypot(e.x-ox,e.y-oy)); } // 丝带过不了网
    },
    /** 点按瞄准丝带伸展时能碰到的来球位置。 */
    ribbonAuto(p) {
      const ribbon=ranranRules.ribbon, spatial=this.courtMode==='3d';
      return sampleIncoming(this,p,.65,(ball,t)=>{
        if(p.side*ball.x<.12)return null;
        const x=(ball.x-p.x)*p.dir-.3, y=ball.y-p.y-1.45, z=spatial?ball.z-p.z:0;
        return Math.hypot(x,y,z)<=Math.min(ribbon.length,t*ribbon.speed)+ribbon.radius?{x,y,z}:null;
      })||{x:Math.cos(.6),y:Math.sin(.6),z:0};
    },
    /** 丝带牵住的球：按拖动的角度与力度随拍击出；点按自动打向对手空当 */
    ribbonFling(p, v) {
      const s = this.shuttle, o = this.players[1 - p.idx];
      const deep=this.courtMode==='3d'?(this.inputs[p.idx].move||0)>.25:!!v?.manual&&v.x>.25;
      const depth=deep?this.halfOf(o.idx)-.55:p.side*p.x<=ranranRules.forecourt?.75+clamp(1.15-s.y,0,.9)*.35:1.2,type=deep||s.y<1.55?'lift':'drop';
      const flight=this.ribbonFlight(p,{depth,z:this.courtMode==='3d'?clamp(this.shotTarget(p,type).z,-2.15,2.15):0,minAngle:deep?52:-35});
      if(!flight)return false;
      if(p.cnt.ribbon)p.cnt.ribbon.catchUntil=0;
      s.ctl=null;
      Object.assign(s,flight);
      const e=this.entOf('ribbon',p.idx);if(e){e.ph=2;e.t=Math.min(e.t,.35);}
      p.swing={t:.08,btn:deep?'clear':'drop',kind:'side',dur:.3,hit:true,prevE:99,judged:true,style:deep?'lift':'push',ribbon:1,contact:{t:.08,x:s.x,y:s.y,z:s.z||0}};
      this.hitstop=Math.max(this.hitstop,.035);this.afterHit(p,{type},.88,{skill:'hongxian',device:true});
      this.addEnt('atelier',p.idx,s.x,s.y,.55,{sid:'hongxian',burst:1,z:s.z||0});
      this.proc(p,'hongxian',deep?'回旋挑长':'回旋压短');
      o.replan = true;
    },
    /** 冻结窗格：解冻后按原速度继续飞 */
    unfreeze(label) {
      const s = this.shuttle, c = s.ctl;
      s.ctl = null; s.vx = c.vx; s.vy = c.vy; s.ver++;
      this.rePred();
      const e = this.ents.find(q => q.k === 'pane' && q.id === c.e); if (e) e.t = Math.min(e.t, 0.3);
      this.addEnt('iceShard', c.o, s.x, s.y, 0.6);
      this.proc(c.o, 'shuangji', label || '解冻');
    },
    cookState(p) { return p.cnt.cook||(p.cnt.cook={}); },
    panContact(p) {
      const s=this.shuttle;return s.live&&!s.held&&!s.netHit&&!s.ctl&&(this.incomingTo(p)&&s.crossedNet||s.selfToss===p.idx)&&p.side*s.x>.2&&s.y>.25&&this.racketGap(p,s.x,s.y)<2.4;
    },
    cookTarget(p,v) {
      if(v?.cookTarget)return{deep:v.cookTarget.deep!==false,z:clamp(Number(v.cookTarget.z)||0,-2.2,2.2)};
      const s=this.shuttle,space=this.courtMode==='3d',input=this.inputs[p.idx]||{},a=space?(input.move||0):(v?.manual?v.x:0);
      return {deep:a>=-.25,z:space?clamp((s.z||0)+(input.strafe||0)*3.6,-2.2,2.2):0};
    },
    startSlam(p,v,manualHit=false) {
      const s=this.shuttle,heldWok=s.wok?.o===p.idx?s.wok:null;
      const pressure=s.bun?.o===p.idx?s.bun.st||0:0,steam=pressure>0||p.buff.bunSteam>0;
      const d=v?.manual&&this.courtMode!=='3d'?v:this.slamAuto(p,s.x,s.y,steam),n=Math.hypot(d.x,d.y)||1,sp=steam?24:20;
      s.vx=d.x/n*sp*p.dir;s.vy=d.y/n*sp;if(this.courtMode==='3d')s.vz=0;
      if(steam){s.bun=null;p.buff.bunSteam=0;this.proc(p,'baozi','爆馅锅台 · 蓄力入锅');this.zheteng(p,'肉包入锅','baozi');}
      if(!manualHit)this.touchShuttle(p,'smash','地板开球','diban',.82);
      s.slam={o:p.idx,floor:1,n:0,steam:steam?1:0,pressure};s.floorBy=p.idx;s.cookShot={o:p.idx,kind:'diban',heat:0,steam:steam?1:0};
      if(heldWok)s.wok=heldWok;
      for(const e of this.entsOf('wall',p.idx))this.dropEnt(e);
      for(const w of YY.slamWalls(p,this.halfOf(p.idx)))this.addEnt('wall',p.idx,w.x,w.y,2.4,{...w,z:s.z||0});
      if(!manualHit)p.swing={t:.068,btn:'smash',kind:'over',dur:.34,hit:true,prevE:99,judged:true,style:'smash',slam:1,contact:{t:C.SW_SWEET,x:s.x,y:s.y,z:s.z||0}};
      this.hitstop=Math.max(this.hitstop,.04);s.speed=Math.hypot(s.vx,s.vy,s.vz||0);this.rePred(false);
    },
    slamOutlet(p) {
      const s=this.shuttle,c=s.slam;if(!c||!c.outlet||c.n<1||s.y<.85||s.netHit||s.lastHitter!==p.idx)return false;
      const f=YY.cookFlight(this,p,{...c.outlet,cap:Math.min(38,27+c.n*2+(c.steam?5:0))});if(!f)return false;
      Object.assign(s,{vx:f.vx,vy:f.vy,...(this.courtMode==='3d'?{vz:f.vz}:{}),rush:0});
      s.cookShot={o:p.idx,kind:'diban',heat:c.n,steam:c.steam};s.slam=null;s.ver++;s.speed=Math.hypot(s.vx,s.vy,s.vz||0);
      for(const w of this.entsOf('wall',p.idx))w.t=Math.min(w.t,.15);
      this.addEnt('steam',p.idx,s.x,s.y,.7,{big:1,z:s.z||0});this.rePred();
      this.proc(p,'diban',(c.steam?'爆馅':'起锅')+(c.outlet.deep?' · 追身长球':' · 贴网短球'));return true;
    },
    cookAfterHit(p,shot,ctx) {
      if(ctx.serve||ctx.device||ctx.ownSide)return;
      const s=this.shuttle,b=p.buff,st=this.cookState(p);
      if(ctx.cookBoost){if(p.swing)p.swing.dur=Math.max(p.swing.t+.08,p.swing.dur*.78);p.slow*=.75;}
      if(b.panReady>0){b.panReady=0;const v=st.panAim;delete st.panAim;this.startSlam(p,v,true);ctx.skill='diban';}
      if(b.wokReady>0){b.wokReady=0;s.wok={o:p.idx,used:0};s.ver++;this.proc(p,'huiguo','回旋挂上 · 再按收回');}
    },
    /** 地板开球点按：在一圈角度里挑一条能过网、落在对手最远处的反弹线路 */
    slamAuto(p, x, y, steam) {
      const o = this.players[1 - p.idx], H = this.halfOf(o.idx), od = o.side * o.x, walls = YY.slamWalls(p, this.halfOf(p.idx));
      let best = null;
      for (let deg = -88; deg <= 268; deg += 4) {
        const a = deg * Math.PI / 180, d = { x: Math.cos(a), y: Math.sin(a) }, sp = steam ? 24 : 20;
        const r = YY.slamPath(x, y, d.x * sp * p.dir, d.y * sp, { side: p.side, walls, boost: steam ? 1.25 : 1.18, env: this.physEnv() });
        const land = o.side * r.landX;
        if (r.netHit || !r.crossed || land < 0.4 || land > H - 0.15) continue;
        const score = Math.abs(land - od) + r.n * 0.35 - (land > H - 0.4 ? 0.6 : 0);
        if (!best || score > best.score) best = { score, d };
      }
      return best ? best.d : { x: Math.cos(-0.7), y: Math.sin(-0.7) };
    },
    throwBun(p,v){
      const cook=this.cookState(p),charge=p.buff.bunRethrow>0?cook.filling?.st||0:0;
      delete cook.filling;p.buff.bunRethrow=0;
      const velocity=YY.bunVelocity(this,p,v);
      this.addEnt('bunFly',p.idx,p.x+p.dir*.35,p.y+1.7,1.8,{...velocity,z:p.z||0,charge});
      p.swing={t:0,btn:'clear',kind:'side',dur:.28,hit:true,prevE:99,judged:true,style:'push',throw:1};
      this.proc(p,'baozi',charge?'回锅保馅 · 再投':'大肉包 · 飞！');
    },
    /** 点按只预判眼前半秒的交会点，离手后不能追踪。 */
    bunAuto(p) {
      const s = this.shuttle, pr = this.pred, ox = p.x + p.dir * 0.35, oy = p.y + 1.7;
      if (s.live && !s.held && pr && pr.pts) {
        const el = this.time - (pr.t0 ?? this.time);
        for (const k of pr.pts) {
          if (k.t < el + .18) continue;
          if (k.t > el + .55) break;
          const T=k.t-el,dx=(k.x-ox)*p.dir,dy=k.y-oy,vx=dx/T,vy=dy/T+.5*BUN_G*T,vz=this.courtMode==='3d'?((k.z||0)-(p.z||0))/T:0;
          if(Math.hypot(vx,vy,vz)<16)return {vx,vy,vz};
        }
      }
      return { vx: 7.5, vy: 6 };
    },
    /** The owner must hit first; release chooses a legal near/deep landing,
     * not a narrow search around the deliberately softened incoming angle. */
    bunFling(p,v) {
      const s=this.shuttle,bz=s.bun;
      if(!bz||bz.o!==p.idx||s.lastHitter!==p.idx||!s.live||s.held||s.ctl||s.netHit||s.selfToss===p.idx||(bz.st||0)<3)return null;
      const target=this.cookTarget(p,v);return YY.cookFlight(this,p,{...target,cap:Math.min(34,24+bz.st*.4)});
    },
    bunRelease(p,v) {
      const s=this.shuttle,bz=s.bun,f=this.bunFling(p,v);
      if(!f){this.proc(p,'baozi',s.lastHitter!==p.idx?'先亲手回球，再拆包':'已到球尾 · 保留肉包');return false;}
      s.vx=f.vx;s.vy=f.vy;if(this.courtMode==='3d')s.vz=f.vz;s.bun=null;s.rush=0;s.ver++;s.speed=Math.hypot(s.vx,s.vy,s.vz||0);
      s.cookShot={o:p.idx,kind:'baozi',heat:1,steam:1};
      this.addEnt('crumbs',p.idx,s.x,s.y,.7,{z:s.z||0});this.addEnt('steam',p.idx,s.x,s.y,.8,{big:1,z:s.z||0});
      s.lever=Math.max(s.lever||0,1+Math.min(1.2,(bz.st||0)/18));this.hitstop=Math.max(this.hitstop,.04);this.rePred();
      this.proc(p,'baozi',f.deep?'爆馅 · 加速追后场':'漏馅 · 急落网前');this.zheteng(p,'拆包','baozi');return true;
    },
    /** 积水落点：对手的球第一次落在她半场的积水上，弹起一次 */
    poolBounce(x) {
      const s = this.shuttle;
      if (s.netHit || s.puddle) return false;
      for (const e of this.ents) {
        if (e.k !== 'pool' || (e.n ?? 2) <= 0) continue;
        const p = this.players[e.o], d = p.side * x;
        if (s.lastHitter === p.idx || d <= 0.05 || d > this.halfOf(p.idx) + C.LINE_TOL) continue;
        s.puddle = 1; s.y = C.SHUTTLE_R + 0.02; s.vx *= 0.3; s.vy = 4.2; s.ver++;
        e.hits = (e.hits || 0) + 1;
        e.n = (e.n ?? 2) - 1;
        if(s.space3D)s.vz*=.3;
        this.addEnt('splash', p.idx, x, 0.2, 0.6,{z:s.z||0}); this.addEnt('ripplePool', p.idx, x, 0, 0.8,{z:s.z||0});
        this.rePred(false);
        this.proc(p, 'chaolai', '积水托球 · 剩余 ' + e.n);
        this.emit({ type: 'splash', p: p.idx, x,z:s.z||0 });
        return true;
      }
      return false;
    },
    /** 地板开球：第一次砸到自己地板反弹（豁免一次） */
    slamFloor(x) {
      const s = this.shuttle, c = s.slam;
      if (!c || !c.floor || s.lastHitter !== c.o || s.crossedNet || s.netHit) return false;
      const p = this.players[c.o];
      if (p.side * x <= 0) return false;
      c.floor = 0; s.y = C.SHUTTLE_R + 0.02; s.vy = Math.abs(s.vy);
      this.slamBoost(p, x, 0.1, '地板');
      this.addEnt('quake', p.idx, x, 0, 1.6, { v: p.dir * 10, hit: 0,z:s.z||0 }); // 震波沿地面冲向对面
      this.emit({ type: 'quake', p: p.idx, x,z:s.z||0 });
      return true;
    },
    slamBoost(p, x, y, where) {
      const s = this.shuttle, c = s.slam, k = c.steam ? 1.25 : 1.18;
      const sp = Math.hypot(s.vx, s.vy), nsp = Math.min(32, sp * k);
      if (sp > 0.1) { s.vx *= nsp / sp; s.vy *= nsp / sp; }
      c.n++;if(s.cookShot)s.cookShot.heat=c.n;s.ver++;s.rush=.5;
      this.hitstop = Math.max(this.hitstop, 0.04);
      this.addEnt('steam', p.idx, x, y, 0.8, { n: c.n,z:s.z||0 });
      this.pred = Object.assign(YY.slamPath(s.x, s.y, s.vx, s.vy, { side: p.side, walls: this.wallsOf(p.idx), boost: k, floor: c.floor, env: this.physEnv() }), { t0: this.time, hidden: false });
      this.proc(p, 'diban', where + '反弹 · 加速 ×' + c.n);
    },
    wallsOf(o) { return this.entsOf('wall', o).filter(w => !w.used); },
    /** 反射板只处理对方来球、自抛或板间接力。出口为提前标出的固定区域。 */
    boardBounce(e, p) {
      const s=this.shuttle,incoming=s.lastHitter!==p.idx;
      const chain=s.prism&&s.prism.o===p.idx&&!incoming?s.prism:{o:p.idx,n:0,used:[]};
      chain.n=Math.min(3,chain.n+1);chain.used.push(e.id);e.n--;e.cool=this.time+.35;e.hitT=this.time;
      s.x=e.x;s.y=e.y;
      const rest=this.entsOf('board',p.idx).filter(b=>b!==e&&!chain.used.includes(b.id)&&b.n>0&&b.age>=(b.warm??.45)&&!(b.slide>0));
      const next=rest.find(b=>b.id>e.id)||rest[0];
      this.boardLaunch(p,e,next);
      if(!next){
        s.selfToss=-1;
        s.lever=0;s.oppQ=1;s.rush=0;
      }
      if(incoming)this.afterHit(p,{type:'lift'},.7,{skill:'fanshe',device:true});
      s.prism=chain;s.ver++;this.rePred();this.addEnt('shards',e.o,e.x,e.y,.45,{n:chain.n,z:e.z||0});
      if(e.n<=0)e.t=Math.min(e.t,.25);
      this.proc(p,'fanshe',next?'折射 → 下一块':'定点回球');return true;
    },
    boardLaunch(p,e,next){
      if(next)this.aimAt(next.x,next.y,11);
      else [this.shuttle.vx,this.shuttle.vy]=this.boardExit(p,e);
    },
    boardExit(p,e) {
      const target=e.target??4.2;
      for(const angle of [32,44,56,68]) {
        const v=this.launchFrom(e.x,e.y,p.dir,angle,target,.28);
        if(Math.hypot(...v)<=18)return v;
      }
      return this.launchFrom(e.x,e.y,p.dir,68,target,.28);
    },
    /** 把球从当前位置射向 (tx, ty)：按真实空气阻力迭代修正出手速度 */
    aimAt(tx, ty, sp) {
      const s = this.shuttle, env = this.physEnv(), d = dist(s.x, s.y, tx, ty) || 1;
      let vx = (tx - s.x) / d * sp, vy = (ty - s.y) / d * sp;
      for (let k = 0; k < 4; k++) {
        const r = YY.simulate(s.x, s.y, vx, vy, 1.5, true, false, env);
        let best = r.pts[0], bd = 99;
        for (const q of r.pts) { const dd = dist(q.x, q.y, tx, ty); if (dd < bd) { bd = dd; best = q; } }
        if (bd < .12) break;
        const T = Math.max(.08, best.t);
        vx += (tx - best.x) / T; vy += (ty - best.y) / T;
      }
      s.vx = vx; s.vy = vy;
    },
    releaseOrbit(automatic=false) {
      const s=this.shuttle,c=s.ctl,p=this.players[c.o],velocity=YY.moonTangent(this,c);
      const type=automatic||velocity.vy>2?'lift':velocity.vy<-2?'drop':'drive';
      Object.assign(s,velocity,{ctl:null,oppQ:1,grav:null,nf:null,bun:null});
      this.afterHit(p,{...velocity,type},automatic?.72:.86,{skill:'yueliang',device:true});
      if(automatic)s.grav=null;
      else{s.selfToss=p.idx;s.tossSkill='yueliang';}
      const moon=this.entOf('moon',p.idx);
      if(moon)this.dropEnt(moon);
      const charge=automatic?0:moonCharge(c);
      this.addEnt('moonFlash',p.idx,s.x,s.y,.52,{z:s.z||0,stage:'release',vx:s.vx,vy:s.vy,vz:s.vz||0,charge});
      this.rePred();
      this.proc(p,'yueliang',automatic?'自动切线解围':charge>=.95?'满蓄力 · 切线出球':'切线出球');
    },
    /** 回潮松手：球从当前位置自然下坠，记为她的一次触球 */
    releaseRewind() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      const q = c.path[clamp(c.i, 0, c.path.length - 1)] || [s.x, s.y, 0, 0];
      s.ctl = null; s.y = Math.max(0.3, s.y);
      s.vx = -q[2] * 0.12; s.vy = 0.6;
      const crossed = p.side * s.x < 0, setup = this.courtMode !== '3d' && !crossed;
      this.touchShuttle(p, 'drop', '回潮', 'huichao', 0.6, false, {setup});
      s.crossedNet = crossed;
      // Releasing on our side is a setup, not an unreturnable double touch.
      if(setup){s.selfToss=p.idx;s.tossSkill='huichao';s.vy=1.8;s.speed=Math.hypot(s.vx,s.vy);this.rePred();}
      if (c.tide) { s.oppQ = 0.8; s.tide = p.idx; this.addEnt('splash', p.idx, s.x, s.y, 0.6); } // 浪涌球：湿重难接
      const e = this.entOf('rewind', p.idx); if (e) e.t = Math.min(e.t, 0.5);
      this.proc(p, 'huichao', c.tide ? (s.crossedNet ? '浪涌球！' : '浪涌…还没过网') : s.crossedNet ? '放！' : '还没过网……');
    },
    /** 荡藤松手：保持当时的速度飞出去，落地前收不住 */
    releaseVine(p, v) {
      const c = p.cnt; c.vine = null; p.buff.vine = 0;
      if (v?.manual) { p.vx = p.dir * v.x * 7; p.vy = clamp(v.y * 6, -2, 5.2); }
      else { p.vx = clamp(p.vx, -7.5, 7.5); p.vy = Math.max(2.1, Math.min(5.2, p.vy)); }
      c.fling = p.vx; p.buff.vineStrike = 1.6; p.onGround = false; p.replan = true;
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
    /** 携带重力换班：她打过的球都是重力球 */
    gravKit(p) { return !!(p.kit && p.kit.act && p.kit.act.includes('zhongli')); },
    rePred(hidden) {
      const s = this.shuttle;
      if(s.ctl?.k==='botanyCup'||s.ctl?.k==='warp'||s.ctl?.miniId!=null){this.pred=null;return;}
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, s.netHit, this.flightEnv(),s), { t0: this.time, hidden: hidden != null ? hidden : this.hintHidden() });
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
      s.hide = false; if (this.pred) this.pred.hidden = false;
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
    launchFrom(x, y, dir, a0, tgt, margin, env = this.env) {
      const back = -dir * x; let a = a0, v = 0;
      for (let k = 0; k < 12; k++) {
        v = YY.solveSpeed(x, y, dir, a, tgt + back, env);
        const r = a * Math.PI / 180, ny = YY.netClear(x, y, v * Math.cos(r) * dir, v * Math.sin(r), env);
        const clear = (env?.netH || C.NET_H) + C.SHUTTLE_R;
        if (ny >= clear + margin || a >= 76) break;
        a = Math.min(76, a + 4);
      }
      const r = a * Math.PI / 180;
      return [v * Math.cos(r) * dir, v * Math.sin(r)];
    },
    /** 回锅再炒：沿弧线折返己方，落到瑞宝头顶前方，等他自己再打一拍 */
    recallWok(p) {
      const s = this.shuttle; s.wok.used = 1;
      const ex = p.side * clamp(p.side * p.x - 0.4, 1.4, this.halfOf(p.idx) - 0.6), ey = 2.7;
      const top = Math.max(s.y, ey) + 1.5, P = [[s.x, s.y], [(s.x + ex) / 2, top], [ex, ey]];
      const T=clamp(Math.hypot(s.x-ex,this.courtMode==='3d'?(s.z||0)-(p.z||0):0)/8,.42,.85);
      s.ctl={k:'wok',o:p.idx,P,f:0,T,toZ:p.z||0,steam:s.bun?.o===p.idx,filling:s.bun?.o===p.idx?{...s.bun}:null,pan:s.cookShot?.o===p.idx&&s.cookShot.kind==='diban'};
      for(const w of this.entsOf('wall',p.idx))w.t=Math.min(w.t,.15);s.slam=null; s.ver++;
      this.addEnt('wokArc', p.idx, s.x, s.y, T + 0.2, { pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map(u => bez(P, u)),z:s.z||0,toZ:p.z||0 });
      this.proc(p, 'huiguo', '收回来！');
    },
    releaseWok() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o];
      if(c.filling||s.bun?.o===p.idx){this.cookState(p).filling={...(c.filling||s.bun),t:6};p.buff.bunRethrow=4;p.buff.bunSteam=4;s.bun=null;this.proc(p,'baozi','回锅保馅 · 4秒内免费再投');}
      p.buff.wokFollow=4;if(c.pan)p.buff.cookFire=6;p.cooldown=Math.min(p.cooldown,.04);p.skillCd=Math.min(p.skillCd,.12);
      s.ctl = null; s.wok = null; s.vx = p.side * 0.35; s.vy = 2.2; s.ver++;
      s.selfToss = p.idx; s.tossSkill = 'huiguo'; s.crossedNet = false; s.netHit = false;
      this.hitCount++;
      this.rePred();
    },
    /** 球拍装置能否碰到这只球（对手打来的、在己方这边、没被控住） */
    devHit(p) {
      const s = this.shuttle;
      return s.live && !s.ctl && !s.held && !s.netHit && s.lastHitter !== p.idx && p.side * s.x > 0.05;
    },
    poleHead(p, e) {
      e.px = e.x; e.py = e.y;
      e.x = p.side * clamp(p.side * (p.x + p.dir * (.25 + e.L * Math.cos(e.a))), .18, this.halfOf(p.idx) + .45);
      e.y = Math.max(.25, p.y + 1.35 + e.L * Math.sin(e.a));
    },
    poleSwing(p, e) { e.ph = 1; e.sw = 0.18; e.strokeAt = this.time; this.emit({type:'skillMotion',p:p.idx,id:'shensuo',stage:'strike'}); this.poleTry(p, e); },
    /** 拍头碰到球：伸长途中自动出手（半径更大），挥出去的那一下也能打 */
    poleTry(p, e) {
      const s = this.shuttle;
      if (e.used || !this.devHit(p) || !s.crossedNet || !this.deviceContact(e, e.boost ? .94 : .8)) return;
      if (e.ph === 0) { e.ph = 1; e.strokeAt = this.time; this.emit({type:'skillMotion',p:p.idx,id:'shensuo',stage:'strike'}); }
      e.used = 1; e.sw = .13; e.impactAt = this.time; e.impact = {x:s.x,y:s.y,z:s.z??0,t:this.time};
      const smash = e.y >= 1.9 && s.vy < 1.5;
      this.mechanicalReturn(p, e, 'shensuo', smash);
      this.proc(p, 'shensuo', smash ? '长拍暴扣！' : '长拍够到了！');
    },
    yoyoHead(p, e) {
      e.px = e.x; e.py = e.y;
      let x = (e.ax ?? p.x) + e.dx * e.d;
      x = p.side * clamp(p.side * x, 0.25, this.halfOf(p.idx) + 0.6);
      e.x = x; e.y = Math.max(.25, (e.ay ?? p.y+1.5) + (e.dy || 0) * e.d);
    },
    yoyoBack(p,e) { if(e.ph>=2)return;e.ph=2;this.startRecall(p,e.dx*p.dir>=0?1:-1,e); },
    yoyoCatch(p,e) {
      const s=this.shuttle;e.used=1;e.ph=3;e.x=s.x;e.y=s.y;e.px=s.x;e.py=s.y;
      if(this.courtMode==='3d')e.z=s.z;
      p.cnt.recall=null;p.buff.shoushi=0;
      s.vx=0;s.vy=0;this.touchShuttle(p,'lift','飞轮锁球','youyou',.7,false,{setup:true});
      s.ctl={k:'yoyo',o:p.idx,e:e.id,t:1.2};s.ver++;this.pred=null;
      this.proc(p,'youyou','接住了 · 收回拍前');
      if(this.hasPassive(p,'jixie'))p.buff.overclock=3;
    },
    yoyoRelease(p,e) {
      const s=this.shuttle;
      if(s.ctl?.k!=='yoyo'||s.ctl.e!==e.id)return;
      s.ctl=null;s.x=e.x;s.y=Math.max(1.65,e.y);s.vx=p.dir*.7;s.vy=3.8;
      s.selfToss=p.idx;s.tossSkill='youyou';s.crossedNet=false;s.netHit=false;s.held=false;s.ver++;
      this.rePred();this.startRecall(p,e.dx*p.dir>=0?1:-1,e);e.ph=2;e.released=1;
      this.proc(p,'youyou','到手 · 自己选下一拍');
    },
    deviceContact(e, radius) {
      const s = this.shuttle, old = s.path?.[s.path.length - 2];
      const ax = (old ? old[0] : s.x) - (e.px ?? e.x), ay = (old ? old[1] : s.y) - (e.py ?? e.y);
      const bx = s.x-e.x, by = s.y-e.y, dx = bx-ax, dy = by-ay;
      const az=s.space3D?(old?.[4]??s.z)-(e.pz??e.z??0):0;
      const dz=s.space3D?s.z-(e.z??0)-az:0;
      const u = clamp(-(ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz || 1), 0, 1);
      return Math.hypot(ax+dx*u, ay+dy*u, az+dz*u) <= radius;
    },
    mechanicalReturn(p, e, id, smash) {
      const s = this.shuttle, o = this.players[1-p.idx], deep = o.side*o.x < 3.2;
      const target = deep ? this.halfOf(o.idx)-.65 : 1.4;
      const angle = smash ? -15 : s.y > 1.6 ? 18 : 50;
      [s.vx,s.vy] = this.launchFrom(s.x, s.y, p.dir, angle, target, .15);
      s.ctl = null;
      this.hitstop = Math.max(this.hitstop, .045);
      this.afterHit(p, { type:smash ? 'smash' : 'drive' }, .92, { skill:id, device:true, big:1 });
      if (this.hasPassive(p, 'jixie')) p.buff.overclock = 3;
    },
    quickRecall(p, e) {
      const r = p.cnt.recall;
      if (r && !r.done && r.t > 0) { r.done = 1; this.gainEnergy(p, 6); this.proc(p, 'jixie', '回收 +6'); }
      if (e) { this.dropEnt(e); p.buff[e.k === 'pole' ? 'shensuo' : e.k === 'spin' ? 'xuanpai' : 'youyou'] = 0; }
      p.buff.shoushi = 0; p.cnt.recall = null;
    },
    spinSweep(p, e, v) {
      if (e.used) { this.startRecall(p, e.ref, e); this.quickRecall(p, e); return; }
      if (e.swept) return;
      e.swept = 1; e.sweepAt=e.age;
      e.ph0 = (v?.manual ? Math.atan2(v.y, v.x) : .35) - e.w * e.age;
      p.buff.xuanpai = e.t;
      this.proc(p, 'xuanpai', '定向扫回');
    },
    takeCompile(p) {
      if (!(p.cnt.compile > 0)) return 0;
      p.cnt.compile = 0; this.proc(p,'rizhi','编译标记已使用'); return 1;
    },
    // 同时借网时由本次击球方优先；对称规则不依赖玩家数组顺序。
    netBorrower() {
      const hitter = this.players[this.shuttle.lastHitter];
      return hitter?.buff.jiewang > 0 ? hitter : this.players.find(p=>p.buff.jiewang>0);
    },
    // ---------- 路先森：复制体 / 接力 / 脏数据 ----------
    /** 复制体跟着本体挥拍：armed=true 是正常挥拍（可以击球），false 只做动作 */
    cloneSwing(p, anim) {
      const sw = p.swing; if (!sw) return;
      for (const e of this.ents) if (e.k === 'clone' && e.o === p.idx) {
        e.ref = sw;
        e.sw = { t: sw.t, btn: sw.btn, kind: sw.kind, dur: sw.dur, style: sw.style, hit: !!anim || e.warm > 0, prevE: 99, judged: true, serve: !!sw.serve,
          toss: sw.toss ? 1 : 0, relay: sw.relay ? 1 : 0, aim:sw.aim||0, feinted:!!sw.feinted };
      }
    },
    /** 复制体拍前的球：临时让本体站到复制体的位置走一遍正常的击球判定 */
    cloneContact(dt, previous, flightTime) {
      for (const e of this.ents) {
        if (e.k !== 'clone' || !e.sw || e.sw.hit || e.warm > 0) continue;
        const p = this.players[e.o], keep = { x: p.x, z: p.z, vx: p.vx, swing: p.swing, slow: p.slow, flash: p.flash };
        if (e.ref && e.ref === p.swing) e.sw.t = p.swing.t; // 和本体同一帧挥拍
        e.y = p.y; // 跳跃同步：高度始终和本体一致
        const prev = previous && Object.assign({}, previous, { players: previous.players.map((q, i) => i === p.idx ? { x: e.x, y: q.y, z:e.z } : q) });
        p.x = e.x; if(this.courtMode==='3d')p.z=e.z||0; p.vx = 0; p.swing = e.sw;
        this.cloneHitting = e;
        let hit = false;
        try { hit = !!this.checkContact(p, dt, prev, flightTime); }
        finally { this.cloneHitting = null; Object.assign(p, keep); }
        if (hit) { e.hits++; this.addEnt('cloneFx', p.idx, e.x, e.y, 0.35, { hit: 1 }); this.proc(p, 'fuzhi', '复制体击球'); return true; }
      }
      return false;
    },
    /** 复制体打出（或接力垫出）的球落在己方半场：弹起一次，本体或复制体还能再打 */
    cloneBounce(x) {
      const s = this.shuttle, i = s.cloneBy;
      if (i == null || s.lastHitter !== i) return false;
      const p = this.players[i]; if (p.side * x <= 0.05) return false;
      s.cloneBy = null; s.x = x; s.y = C.SHUTTLE_R + 0.02; s.vx *= 0.25; s.vy = 4.4; s.netHit = false; s.crossedNet = false;
      s.selfToss = p.idx; s.tossSkill = 'fuzhi'; s.ver++;
      this.rePred(false);
      this.addEnt('cloneHop', p.idx, x, 0, 0.7);
      this.proc(p, 'fuzhi', '复制体托底 · 弹起一次');
      return true;
    },
    /** 接力到位：球停在接球端头顶，按击球键才出手 */
    releaseRelay() {
      const s = this.shuttle, c = s.ctl, p = this.players[c.o], P = c.P;
      s.ctl = null; s.x = P[2][0]; s.y = P[2][1];
      s.vx = 2 * (P[2][0] - P[1][0]) / c.T * 0.22; s.vy = Math.min(0.3, 2 * (P[2][1] - P[1][1]) / c.T * 0.22); s.ver++;
      s.selfToss = p.idx; s.tossSkill = 'jieli'; s.relayQ = c.q || 0; s.crossedNet = false; s.netHit = false;
      this.pred = Object.assign(YY.simulate(s.x, s.y, s.vx, s.vy, 6, true, false, this.physEnv()), { t0: this.time, hidden: false });
    },
    /** 脏数据的随机数：只用自己的种子，不碰比赛的随机序列 */
    dirtyRand(p) {
      const c = p.cnt; let x = (c.dirtySeed ?? ((this.hitCount * 2654435761 + p.idx * 97 + 12345) >>> 0)) >>> 0;
      return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; c.dirtySeed = x; return x / 4294967296; };
    },
    entRand(e) { e.seed = (Math.imul(e.seed >>> 0, 1664525) + 1013904223) >>> 0; return e.seed / 4294967296; },
    /** 脏数据球：自己的物理，穿过球网；落地乱弹，被击打或弹回 5 次后消失 */
    dirtyStep(e, dt) {
      e.px=e.x;e.py=e.y;e.netHit=true;
      const r=YY.stepShuttle(e,dt,this.env);
      e.t=Math.max(e.t,.5);
      const o = this.players[1 - e.o];
      if (o.side * e.x > C.SHUTTLE_R && this.dirtyHit(o, e)) return;
      if (r === 'floor') this.dirtyBounce(e);
      if (e.age > 15) this.dirtyGone(e);
    },
    dirtyGone(e) { e.t = 0; this.addEnt('dirtyPop', e.o, e.x, Math.max(0.15, e.y), 0.7, e.z == null ? undefined : { z: e.z }); },
    /** 对手挥拍碰到脏数据球：这一下挥拍就用掉了，球照常被打回去 */
    dirtyHit(o, e) {
      const sw = o.swing;
      if (!sw || sw.hit || sw.serve || sw.t < C.SW_W0 || sw.t > C.SW_W1) return false;
      const err = this.ringError(o, e), reach = C.REACH * o.st.reach * this.mods(o).reach;
      if (err >= reach || this.reserveShuttleSwing(o)) return false;
      sw.hit = true; sw.judged = true; sw.contact = { x: e.x, y: e.y, t: sw.t, ...(e.space3D?{z:e.z}:{}) };
      const q = clamp(1 - err / reach, 0, 1) * 0.6 + 0.35, me = this.players[e.o], H = this.halfOf(me.idx), rnd = () => this.entRand(e);
      const type = sw.btn === 'smash' ? (e.y > 2.2 ? 'smash' : 'drive') : sw.btn === 'drop' ? 'drop' : 'clear';
      const depth = type === 'drop' ? 1.3 + rnd() * .8 : type === 'clear' ? H - .6 - rnd() * 1.2 : 2.6 + rnd() * 2.4;
      const ang = { smash: -12, drive: 4, drop: 16, clear: 42 }[type];
      if(e.space3D){
        const lane=YY.courtShotTarget(o,type,e.z,H,this.inputs[o.idx],false,sw.strokeAim).z;
        Object.assign(e,YY.solveShot3D(e,{x:o.dir*depth,z:lane},type,1,this.env));
        const pred=YY.simulate3D(e,this.env,false);e.lx=pred.landX;e.lz=pred.landZ;
      }else{
        [e.vx, e.vy] = this.launchFrom(e.x, e.y, o.dir, ang, depth, type === 'drop' ? .1 : .3);
        e.lx = YY.simulate(e.x, e.y, e.vx, e.vy, 6, false, true, this.env).landX;
      }
      sw.style = type;
      e.n++; e.hitBy = o.idx; e.kind = type;
      this.emit({ type: 'hit', p: o.idx, shot: type, name: YY.SHOT_NAMES[type], q, label: q >= .85 ? '完美' : q >= .6 ? '好球' : '一般',
        speed: Math.hypot(e.vx, e.vy,e.vz||0), x: e.x, y: e.y, vx: e.vx, vy: e.vy, ...(e.space3D?{z:e.z,vz:e.vz}:{}), reason: null, save: false, lowSave: false, serve: false, weak: false, skill: null, dirty: e.id });
      this.proc(me, 'zangshu', '对手打中了脏数据 ' + e.n + '/5', { tip: true });
      if (e.n >= 5) this.dirtyGone(e);
      return true;
    },
    /** 落地：沿随机角度弹回另一边的场地 */
    dirtyBounce(e) {
      e.n++;
      if (e.n >= 5) { this.dirtyGone(e); return; }
      const land = Math.sign(e.x) || 1, dir = -land, toIdx = dir < 0 ? 0 : 1, H = this.halfOf(toIdx), rnd = () => this.entRand(e);
      const depth = 1.2 + rnd() * (H - 1.9), ang = 28 + rnd() * 36;
      e.x=land*Math.max(.5,Math.abs(e.x));e.y=.12;e.kind=ang>45?'clear':'drop';
      if(e.space3D){
        Object.assign(e,YY.solveShot3D(e,{x:dir*depth,z:(rnd()*2-1)*2.05},e.kind,1,this.env,ang));
        const pred=YY.simulate3D(e,this.env,false);e.lx=pred.landX;e.lz=pred.landZ;
      }else{
        [e.vx,e.vy]=this.launchFrom(e.x,e.y,dir,ang,depth,.3);
        e.lx=YY.simulate(e.x,e.y,e.vx,e.vy,6,false,true,this.env).landX;
      }
      const lane = e.z == null ? undefined : { z: e.z };
      this.addEnt('dirtyHop', e.o, e.x, 0, 0.6, lane);
      this.emit({ type: 'dirtyBounce', p: e.o, x: e.x, n: e.n, ...lane });
    },
    endGravity(p, lastSeconds = 0) {
      p.buff.gravOn = 0; p.buff.gravRest = 1; p.skillCd = .5;
      const s=this.shuttle;
      if(s.grav?.o===p.idx&&s.gravPulse>0){
        // 先更新球员再推进羽毛球。到时自动关闭须让球飞完本帧已付费的部分，手动关闭则立刻停止。
        s.gravPulse=Math.min(s.gravPulse,lastSeconds*this.shuttleScale());
        this.rePred();
        const receiver=this.players[1-s.lastHitter];
        if(receiver)receiver.replan=true;
      }
      this.proc(p, 'zhongli', '重力恢复 · 稳定 1 秒');
    },
    /** 机械回收：收招时反向移动，球拍瞬间收回并返还能量 */
    startRecall(p, ref, e) {
      if (!this.hasPassive(p, 'jixie')) return;
      if (e?.recallStarted) return;
      if(e)e.recallStarted=1;
      p.cnt.recall = { t: 0.45, ref, done: 0, e: e ? e.id : 0, kind:e?.k||'spin' };
    },
    /** 越折腾，越来劲：完成一次特殊操作，每拍最多一次 */
    zheteng(p,label,id='huiguo') {
      if(!this.hasPassive(p,'zheteng'))return;
      const st=this.cookState(p),seen=st.seen||(st.seen={});if(seen[id]===this.hitCount)return;seen[id]=this.hitCount;
      const gain=Math.min(6,24-(p.cnt.ztGain||0));
      if(gain>0){p.cnt.ztGain=(p.cnt.ztGain||0)+gain;this.gainEnergy(p,gain);p.stamina=Math.min(C.STAM_MAX,p.stamina+8);}
      const combo=st.last&&st.last!==id&&p.buff.cookChain>0;st.last=id;p.buff.cookChain=8;
      if(combo)p.buff.cookFire=6;
      this.proc(p,'zheteng',combo?'连携旺火 · 下一拍强化':label+(gain?' +6 能量 / +8 体力':' · 续火'));
    },

    // ---------- 选手 ----------
    skMove(p, mv, dt, M = this.mods(p)) {
      if (p.buff.dive>0 && (this.phase==='point'||this.phase==='rally') && !M.fix) {
        const speed=diveSpeed(p.buff.dive,dt);
        p.drive=(p.cnt.diveAxis?.x??p.cnt.diveW??p.dir)*speed;
        if (this.courtMode==='3d') p.vz=(p.cnt.diveAxis?.z||0)*speed;
        return 0;
      }
      if (p.buff.prone>0 && this.phase==='point') return 0;
      if(this.phase!=='rally')return mv;
      const b = p.buff, c = p.cnt;
      if (c.vine) return 0; // 藤上：方向键用来荡
      if (c.fling != null && !p.onGround) { c.fling = YY.lerp(c.fling, mv * p.dir * this.maxSpeed(p), Math.min(1, dt * 2.8)); p.drive = c.fling; return 0; }
      if (M.fix) { p.vx = 0; return 0; }
      if (b.prone > 0) { p.vx *= 0.8; return 0; }
      if (c.cloud) return 0; // 驾云：云带着走
      if (b.knock > 0) { p.drive = (c.kbV || 0) * clamp(b.knock / 0.32, 0.3, 1); return 0; } // 疾风球太重：被击退
      if (b.slip > 0) { p.drive = (c.slipV || 0) * clamp(b.slip / 0.5, 0.2, 1); return 0; } // 香蕉皮：滑出去
      return mv;
    },
    skLanded(p) {
      p.cnt.airJ = 0; p.cnt.fling = null; p.cnt.rocketAirJ = 0; p.buff.jetHover = 0;
      if (p.cnt.diving) { p.y = 0; }
    },
    skPlayer(p, dt) {
      const b = p.buff, c = p.cnt;
      if (c.gearEx && c.gearEx.jetCd > 0) c.gearEx.jetCd = Math.max(0, c.gearEx.jetCd - dt);
      if (c.skillBuffer) {
        const q = c.skillBuffer;
        const stageTiming=this.courtMode!=='3d'||q.id==='tangqiu';
        if (this.time > q.until || q.plant!=null&&q.plant!==YY.botanyTarget(this,p)?.id || stageTiming&&((this.phase!=='rally'&&!(['xingyin','xingmen'].includes(q.id)&&YY.skillPlacementOpen(this,q.id)))||q.id!==p.kit?.act[q.slot]||!YY.skillRecastReady(this,p,q.id))) c.skillBuffer = null;
        else if (p.skillCd <= 0 && (!stageTiming||!(YY.skillStageWait?.(this,p,q.id)>0))) {
          c.skillBuffer=null;
          if(YY.skillRecastReady(this,p,p.kit?.act[q.slot]))this.useSkill(p,q.slot,{aim:q.aim,bufferMove:q.move,bufferStrafe:q.strafe,
            ...(q.mirageAim?{mirageAim:q.mirageAim}:{}),...(q.cookTarget?{cookTarget:q.cookTarget}:{})});
        }
      }
      p.hist.push({ t: this.time, x: p.x }); while (p.hist.length && p.hist[0].t < this.time - 1.1) p.hist.shift();
      p.still = p.onGround && Math.abs(p.vx) < 0.15 ? p.still + dt : 0;
      // A point can end in mid-flight. Finish landing on the match clock,
      // including point settlement, but never score a second return there.
      if (c.diving && !(b.dive > 0)) {
        c.diving = 0;
        b.prone = c.diveHit ? .20 : .68;
        p.vx *= .3;
        if (!c.diveHit && this.phase === 'rally') this.emit({ type: 'whiff', p: p.idx, label: '扑空' });
      }
      if(this.phase!=='rally')return;
      const ice=this.iceAt(p),speed=Math.hypot(p.vx,p.vz||0);
      if(this.skillsOn&&ice&&speed>1.2&&this.time>=(c.iceCue||0)){
        c.iceCue=this.time+.22;this.addEnt('iceSkid',p.idx,p.x,.035,.4,{z:p.z||0,vx:p.vx,vz:p.vz||0});
        this.emit({type:'iceSkid',p:p.idx,x:p.x,z:p.z||0});
      }
      // 标志桶：在地上跑不过去，起跳才能越过
      for (const e of this.ents) {
        if (e.k !== 'cone' || e.o === p.idx || p.y > 0.35 || (YY.spatialNear && !YY.spatialNear(this,p,e,.42))) continue;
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
      if (this.phase==='rally'&&this.ents.some(e=>e.k==='wind'&&e.o===p.idx&&Math.hypot(e.x-p.x,(e.z||0)-(p.z||0))<1.15&&Math.abs(e.y-(p.y+.8))<1.8)) b.tailwind=.85;
      const live = this.phase === 'rally' || this.phase === 'serve';
      // 鱼跃结束：碰到球很快起身，扑空就趴一会儿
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
          const v = c.vine, mv = v.steer;
          v.age += dt;
          let a = -(C.G / v.L) * Math.sin(v.th);
          if (Math.abs(mv) > 0.3 && Math.sign(mv) === Math.sign(v.w)) a += 1.8 * Math.sign(v.w);
          v.w += a * dt; v.th = clamp(v.th + v.w * dt, -1.3, 1.3);
          let hx = v.ax + v.L * Math.sin(v.th);
          const lo = C.X_NEAR + 0.1, hi = Math.min(C.X_FAR, this.halfOf(p.idx) + 0.4);
          if (p.side * hx < lo || p.side * hx > hi) { hx = p.side * clamp(p.side * hx, lo, hi); v.th = Math.asin(clamp((hx - v.ax) / v.L, -1, 1)); v.w *= -0.3; }
          p.x = hx; p.y = YY.lerp(v.startY, Math.max(0.3, v.ay - v.L * Math.cos(v.th) - 1.9), clamp(v.age / .16, 0, 1));
          p.vx = v.L * v.w * Math.cos(v.th); p.vy = v.L * v.w * Math.sin(v.th); p.onGround = false;
        }
      }
      // 筋斗云：飞向目的地后悬停，时间到或打完这一拍就散
      if (c.cloud) {
        const cl = c.cloud; cl.t -= dt;
        const dx = cl.tx - p.x, dy = cl.ty - p.y, d = Math.hypot(dx, dy), step = Math.min(d, 11 * dt);
        const nx = d > 1e-6 ? p.x + dx / d * step : p.x, ny = d > 1e-6 ? p.y + dy / d * step : p.y;
        p.vx = (nx - p.x) / dt; p.vy = 0; p.x = nx; p.y = Math.max(0.05, ny); p.onGround = false;if(this.courtMode==='3d'){p.z+=(cl.tz-(p.z||0))*Math.min(1,dt*10);p.vz=0;}
        if (cl.t <= 0 || this.phase !== 'rally') { c.cloud = null; p.vy = -0.5; }
      }
      if (b.gravOn > 0) {
        b.gravOn = 99;
        const left = c.gravLeft ?? gravity.active;
        const available = YY.gravityTimeLeft(p);
        let next = left - dt;
        // 消除固定步长的舍入误差，只结算本帧落在计费区间内的部分。
        if (Math.abs(next - gravityMetered) < 1e-9) next = gravityMetered;
        if (next < 1e-9) next = 0;
        const billed = Math.min(left, gravityMetered) - Math.min(next, gravityMetered);
        const balance = Math.max(0, p.energy - billed * gravity.drain);
        const whole = Math.round(balance);
        p.energy = Math.abs(balance - whole) < 1e-9 ? whole : balance;
        c.gravLeft = next;
        if (!next || (next <= gravityMetered && !p.energy)) this.endGravity(p, Math.min(dt, available));
      }
      if (b.tripped > 0 && p.onGround && b.tripped < 0.2) b.tripped = 0;
      // 对手的香蕉皮、红包：只在地上才会中招
      if (this.phase === 'rally' && p.onGround) for (const e of this.ents) {
        if (e.o === p.idx || Math.abs(e.x - p.x) > 0.3) continue;
        if (e.k === 'peel' && (!YY.spatialNear || YY.spatialNear(this,p,e,.45)) && !(e.fly > 0) && Math.abs(p.vx) > 1.4 && !(b.slip > 0)) {
          this.dropEnt(e);
          if (!this.consumeMarketShield(p, '滑倒')) {
            b.slip = 0.5; c.slipV = p.vx * 1.35; p.swing = null;
            this.proc(p, 'haomao', '踩到香蕉皮！'); this.emit({ type: 'slip', p: p.idx });
          }
          break;
        }
        if (e.k === 'packet' && (!YY.spatialNear || YY.spatialNear(this,p,e,.5)) && p.onGround && e.age+(e.fallPause||0) >= e.fall && !(b.packetSafe > 0)) {
          this.dropEnt(e); b.packetSafe=1;
          if (p.market) this.marketGain(p, 20, '捡到红包');
          if (!this.consumeMarketShield(p, '弯腰')) {
            b.grab = .4; p.vx *= .2; p.swing = p.swing && p.swing.hit ? p.swing : null;
            this.proc(p, 'jiepan', '弯腰捡红包'); this.emit({ type: 'grab', p: p.idx, x: e.x });
          }
          break;
        }
      }
      // 被动
      for (const e of this.ents) {
        if (e.o!==p.idx||!p.onGround)continue;
        if(e.k==='foot'?Math.hypot(e.x-p.x,(e.z||0)-(p.z||0))>.8:Math.abs(e.x-p.x)>.45)continue;
        if (e.k === 'drop' && (this.courtMode!=='3d' || YY.spatialNear(this,p,e,SKD('dishui').pickupWidth))) {
          this.dropEnt(e); p.stamina = Math.min(C.STAM_MAX, p.stamina + 12); this.proc(p, 'dishui', '+12 体力'); break;
        }
        if (e.k === 'foot' && e.n >= 1) { this.dropEnt(e); this.gainEnergy(p,18);this.proc(p,'yihan','拾回脚印 +18能量'); break; }
        if (e.k === 'coin' && !e.got) { e.got = 1; this.proc(p, 'jihui', '捡到机会'); }
      }
      this.mirageMove(p, dt);
      c.pvx = p.vx;
    },
    /** 鱼跃：球拍贴地划过，碰到低球就挑起来 */
    diveCatch(p) {
      const s=this.shuttle,axis=p.cnt.diveAxis||{x:p.cnt.diveW,z:0};
      if(this.phase!=='rally'||!this.incomingTo(p)||s.ctl||!s.crossedNet||s.y>1.48||s.x*p.side<C.SHUTTLE_R)return;
      const dx=s.x-p.x,dz=(s.z||0)-(p.z||0);
      const along=dx*axis.x+dz*axis.z,across=dz*axis.x-dx*axis.z;
      // The save opens as the player pushes off. The fully extended racket
      // covers the original two metres, while the loading pose cannot return
      // a distant drop before the body has moved.
      const elapsed=WIND.diveTime-(p.buff.dive||0);
      if(!(p.buff.dive>0)||elapsed<.055)return;
      const extension=clamp((elapsed-.055)/.10,0,1);
      if(along<-.20||along>.60+1.40*extension||Math.abs(across)>.90)return;
      p.cnt.diveHit=1;p.skillCd=Math.min(p.skillCd,.05);
      const shot=courtReturnFlight(this,p,'clear',this.halfOf(1-p.idx)-.75,48);
      Object.assign(s,shot);this.afterHit(p,shot,.88,{skill:'yuyue',device:true,big:1});
      s.plunge=p.idx;
      if(this.courtMode!=='3d')this.rePred();
      this.addEnt('gust',p.idx,s.x,s.y,.38,{z:s.z||0,push:p.dir});

    },
    /** 此刻按下击球键是否被技能状态挡住；牵引中的球直接挥拍等于松手出球 */
    skSwingBlocked(p, btn, M) {
      if(p.buff.rollForm>0&&!(p.buff.jawBind>0)){
        p.buff.rollForm=0;p.vx=p.vz=0;
        const root=gardenPlants(this,p).find(e=>e.recipe==='roller'&&e.formOpen);
        if(root){root.formOpen=root.followUp=false;gardenBurst(this,{...root,x:p.x,y:p.y+.48,z:p.z||0},'roller',.62);}
        M=this.mods(p);
        if(!M.noSwing)p.buff.rollReach=.35;
      }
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
      if(rally||YY.skillPlacementOpen(this,'xingyin'))for(const p of this.players){
        const garden=p.cnt.garden,bank=garden?.vines;
        if(bank?.placed<3&&(bank.window=Math.max(0,bank.window-dt))<1e-8)delete garden.vines;
      }
      if((rally||this.phase==='point'||this.phase==='serve')&&this.ents.some(e=>e.k==='paperCart'||e.k==='paperPuppet'))for(const p of this.players)stepPaper(this,p,dt,!rally);
      if (sk.netUp > 0 && rally) sk.netUp -= dt; // 防火墙：回合间暂停
      for (const p of this.players) if (p.market && p.market.flash > 0) p.market.flash = Math.max(0, p.market.flash - dt);
      // 侧视球路已在 flightEnv 连续积分。过网只播放一次提示。
      if (s.plunge != null && s.live && !s.ctl) {
        if (s.lastHitter !== s.plunge || s.netHit) s.plunge = null;
        else if (s.crossedNet) {
          s.plunge = null;
          if(this.courtMode==='3d'){
            s.vx*=.40;s.vz*=.40;s.vy=Math.min(s.vy,0)-4;s.ver++;this.rePred();
          }
          this.addEnt('gust', s.lastHitter, s.x, s.y, 0.5, { push: 0 });
          this.proc(s.lastHitter, 'yuyue', '急坠！');
        }
      }
      if (s.live && !s.ctl && !s.held) { (s.path = s.path || []).push([s.x, s.y, s.vx, s.vy]); if (s.path.length > 480) s.path.shift(); }
      for (const p of this.players) {
        // 水中月：球一过网就起水纹，0.6 秒后（或再按一次）变轨
      }
      for(const p of this.players)if(p.cnt.cook){if(!(p.buff.bunRethrow>0))delete p.cnt.cook.filling;if(!(p.buff.panReady>0))delete p.cnt.cook.panAim;}
      // 瑞宝的球：地板球弹过网、肉包裂开、回旋失效
      if(!s.live){s.bun=null;s.wok=null;s.floorBy=null;s.cookShot=null;}
      if(s.slam?.outlet&&s.live&&!s.ctl)this.slamOutlet(this.players[s.slam.o]);
      if(s.cookShot&&s.lastHitter!==s.cookShot.o)s.cookShot=null;
      if (s.rush > 0) s.rush -= dt;
      if (s.floorBy != null && s.crossedNet && !s.netHit) { this.zheteng(this.players[s.floorBy],'地板球过网','diban'); s.floorBy = null; }
      if(s.bun&&s.live&&rally&&s.ctl?.k!=='wok'){ // 回锅途中保留馅料，普通飞行计时
        s.bun.t -= dt;
        if (s.bun.t <= 0) { const o = s.bun.o; s.bun = null; s.ver++; this.addEnt('crumbs', o, s.x, s.y, 0.7); this.proc(o, 'baozi', '肉包凉了'); }
      }
      // 地板开球：球一过网，两面墙就消失
      if (s.slam && (s.crossedNet || !s.live || s.lastHitter !== s.slam.o)) {
        for (const w of this.entsOf('wall', s.slam.o)) w.t = Math.min(w.t, 0.25);
        s.slam = null;
      }
      // 蝴蝶结：她的网前球一过网，网带上多一个结
      if (s.bowBy != null && s.live && s.crossedNet && !s.netHit) {
        const owner=this.players[s.bowBy];
        if(owner&&s.lastHitter===owner.idx&&s.x*owner.dir>0)this.ribbonEarn(owner,s.z||0);
        s.bowBy = null;
      }
      for (let i = this.ents.length - 1; i >= 0; i--) {
        const e = this.ents[i]; if (!e) continue;
        if (persistent(e) && !rally) {
          if(this.phase==='point'||this.phase==='serve')settleBetweenPoints(this,e,dt);
          continue;
        }
        if(e.cupPaused>this.time)continue;
        e.age += dt;
        if(e.k!=='mouthFlower'||e.rooted)e.t-=dt;
        const p = this.players[e.o];
        switch (e.k) {
          case 'specimen': case 'mouthFlower': case 'siphonVine': case 'vineSnare': case 'gardenForm': case 'gardenPod': case 'gardenBurr': case 'gardenGust':
            stepGarden(this,e,p,dt);break;
          case 'board': if(e.slide>0){e.slide=Math.max(0,e.slide-dt);const u=clamp(1-e.slide/e.warm,0,1),q=u*u*(3-2*u);e.x=u===1?e.toX:e.fromX+(e.toX-e.fromX)*q;e.y=u===1?e.toY:e.fromY+(e.toY-e.fromY)*q;if(this.courtMode==='3d')e.z=u===1?e.toZ:e.fromZ+(e.toZ-e.fromZ)*q;}break;
          case 'ribbon': this.ribbonStep(e, p, dt); break;
          case 'bunFly': this.bunFlyStep(e, p, dt); break;
          case 'geometryPrep': case 'guide': e.x = p.x; e.y = p.y + C.SHOULDER; if(this.courtMode==='3d')e.z=p.z; break; // 辅助线跟着她的拍子
          case 'replace': { const o = this.players[1 - e.o]; e.x = o.x; e.y = o.y + 2.6; break; } // Ctrl+H 标签挂在对手头顶
          case 'shadow': e.x += e.v * dt * 0.7; e.z=(e.z||0)+(e.vz||0)*dt*.7; break;
          case 'appoint': this.appointStep(e, p, dt); break;
          case 'surge': this.surgeStep(e, p, dt); break;
          case 'whirl':if(e.big&&p.buff.dive>0){e.toX=p.x;e.toZ=p.z||0;}break;
          case 'peel': if(e.fly>0)stepPeel(e,dt);break;
          case 'clone': { // 复制体：原地不动，同步本体的跳跃与挥拍
            e.y = p.y; if (e.warm > 0) e.warm -= dt;
            if (p.swing && e.ref !== p.swing) this.cloneSwing(p, true); // 技能动作：只同步姿势
            if (!p.swing) e.ref = null;
            if (e.sw) { if (e.ref && e.ref === p.swing) e.sw.t = p.swing.t; else e.sw.t += dt; if (e.sw.t >= e.sw.dur) e.sw = null; }
            if (e.t <= 0) this.addEnt('cloneFx', e.o, e.x, e.y, 0.5, { out: 1 });
            break;
          }
          case 'dirty': this.dirtyStep(e, dt); break;
          case 'quake': { // 地板开球的震波：沿地面跑过对面，踩在地上的人被定住
            e.x += e.v * dt;
            const o = this.players[1 - e.o];
            if (!e.hit && o.onGround && Math.abs(o.x - e.x) < 0.5 && (!YY.spatialNear || YY.spatialNear(this,o,e,1.1))) { e.hit = 1; if (!this.consumeMarketShield(o, '震麻')) { o.buff.stun = 0.5; this.proc(o, 'diban', '震麻了！'); } }
            if (Math.abs(e.x) > C.HALF + 0.5) e.t = 0;
            break;
          }
          case 'pole': { // 伸缩长拍：伸长 → 拍头击球 → 缩回
            if (e.ph === 0) { e.L = Math.min(poleReach(e.boost), e.L + 9.5 * dt); this.poleHead(p, e); this.poleTry(p, e); if (e.ph === 0 && e.age > 1.1) this.poleSwing(p, e); }
            else if (e.ph === 1) { e.a -= dt * 2 * (e.ref || 1); this.poleHead(p, e); this.poleTry(p, e); e.sw -= dt; if (e.sw <= 0) { e.ph = 2; this.startRecall(p, e.ref || 1, e); } }
            else { e.L -= (e.fast ? 30 : e.cupRetract || 6) * dt; this.poleHead(p, e); if (e.L <= 0.3) { e.t = 0; p.buff.shensuo = 0; break; } }
            e.t = Math.max(e.t, 0.1); p.buff.shensuo = Math.max(p.buff.shensuo, 0.1);
            break;
          }
          case 'spin': {
            e.x=p.x;e.y=p.y+1.28;e.z=p.z||0;
            // Complete the contact follow-through before intercepting a new return at the net.
            const recovered=!e.hit||e.age-e.hit.age>=SKD('xuanpai').impactTime;
            if(rally&&e.t>0&&recovered&&this.devHit(p)&&s.crossedNet){
              const spatial=this.courtMode==='3d',frame=YY.spinRacketFrame(p,e,spatial);
              for(const [k,head] of frame.heads.entries()){
                const shaft=head.map((v,i)=>v-frame.grip[i]);
                const dx=s.x-frame.grip[0],dy=s.y-frame.grip[1],dz=spatial?s.z-frame.grip[2]:0;
                const along=(dx*shaft[0]+dy*shaft[1]+dz*shaft[2])/(shaft[0]**2+shaft[1]**2+shaft[2]**2);
                const u=clamp(along,.48,1);
                if(along<.12||Math.hypot(dx-u*shaft[0],dy-u*shaft[1],dz-u*shaft[2])>1)continue;
                const rising=e.w*Math.cos(frame.angle+k*Math.PI)>0;
                e.used++;e.hit={k,age:e.age,x:s.x,y:s.y,z:s.z||0};
                this.addEnt('spinImpact',p.idx,s.x,s.y,.36,{z:s.z||0});
                this.deviceReturn(p,rising?'clear':s.y>1.4?'smash':'drop',.9,'xuanpai',null,true);
                if(this.hasPassive(p,'jixie'))p.buff.overclock=3;
                this.proc(p,'xuanpai',rising?'挑！':'压！');
                break;
              }
            }
            if (e.t <= 0) { p.buff.xuanpai = 0; p.buff.shoushi = 0.4; this.startRecall(p, e.ref, null); }
            break;
          }
          case 'reel': {
            if(e.stroke==null){e.x=p.x;e.y=p.y+C.SHOULDER;break;}
            if(e.t<=0||!rally||!s.live||s.ctl||s.held||s.netHit||s.lastHitter!==e.o||e.stroke!==this.hitCount){
              e.t=0;
              if(s.reel?.stroke===e.stroke)s.reel=null;
              break;
            }
            e.x=s.x;e.y=s.y;
            if(!e.open&&s.crossedNet&&s.x*p.dir>C.SHUTTLE_R){
              e.open=true;
              this.proc(p,'youyou','再按收线');
            }
            break;
          }
          case 'yoyo': { // 远端拦截 → 带球回收 → 垫到拍前；不自动打向对手
            if(e.ph===3) {e.px=e.x;e.py=e.y;break;} // 控球步骤统一推进，避免同一帧重复移动
            if(e.ph===0){e.d+=15*dt;if(e.d>=(e.max||4.2)){e.d=e.max||4.2;e.ph=1;}this.yoyoHead(p,e);}
            else if(e.ph===1){e.px=e.x;e.py=e.y;e.hang+=dt;if(e.hang>(e.boost?1.5:1.1))this.yoyoBack(p,e);}
            else{e.px=e.x;e.py=e.y;const dx=p.x+p.dir*.35-e.x,dy=p.y+1.5-e.y,dz=this.courtMode==='3d'?(p.z||0)-(e.z||0):0,d=Math.hypot(dx,dy,dz),u=Math.min(1,16*dt/(d||1));e.x+=dx*u;e.y+=dy*u;if(this.courtMode==='3d')e.z=(e.z||0)+dz*u;if(d<.3){e.t=0;p.buff.youyou=0;break;}}
            if(!e.used&&this.devHit(p)&&s.crossedNet&&this.deviceContact(e,e.boost?.86:.72)){this.yoyoCatch(p,e);break;}
            e.t=Math.max(e.t,.1);p.buff.youyou=Math.max(p.buff.youyou,.1);break;
          }
          case 'fake': {
            if(e.cupFake&&e.x*p.dir>0&&!e.crossed){e.crossed=true;e.t=Math.min(e.t,.35);}
            const f = { x: e.x, y: e.y, vx: e.vx, vy: e.vy, netHit: true };
            const r = e.mirage?YY.stepMirage(e,dt,this.env,this.shuttleScale()):YY.stepShuttle(f, dt, this.env);
            if(!e.mirage){e.x = f.x; e.y = f.y; e.vx = f.vx; e.vy = f.vy;}
            if (r === 'floor' || (e.vy < 0 && e.y < (e.mirage?.65:1.0))) { e.t = 0; this.addEnt('splash', e.o, e.x, Math.max(0.2, e.y), 0.6,{z:e.z||0}); } // 碎成水花
            break;
          }
          case 'ripple': if (s.live) { e.x = s.x; e.y = s.y; } if (e.t <= 0 && s.live && s.lastHitter === e.o) this.wobble(e.o, p.cnt.wobAim); break;
          case 'mini': this.miniStep(e, p, dt, rally); break;
        }
        if (e.t <= 0) this.dropEnt(e);
      }
    },
    /** 红丝带：伸出 → 碰到球就缠住拉回 → 没碰到就收回 */
    ribbonStep(e, p, dt) {
      const s=this.shuttle, {forecourt,ribbon}=ranranRules;
      if (e.ph === 0) {
        e.L=Math.min(ribbon.length,e.L+ribbon.speed*dt); this.ribbonHead(p,e);
        if (s.live && !s.ctl && !s.held && !s.netHit && s.lastHitter !== p.idx && s.crossedNet && p.side * s.x > 0.05 && this.phase === 'rally') {
          const net=p.side*p.x<=forecourt&&p.side*s.x<=forecourt, radius=net?ribbon.netRadius:ribbon.radius;
          const hit=this.ribbonContact?this.ribbonContact(e,radius):segDist(e.ox,e.oy,e.x,e.y,s.x,s.y)<radius;
          if (hit) {
            e.ph = 1; e.got = 1; e.t = Math.max(e.t, 2.2);
            if(net){const st=p.cnt.ribbon||(p.cnt.ribbon={});st.catchUntil=this.time+ribbon.follow;}
            const hold=net?ribbon.netHold:ribbon.hold;
            p.skillCd=Math.min(p.skillCd,.06);s.ctl={k:'tether',o:p.idx,t:hold,T:hold};s.vx=s.vy=s.vz=0;s.ver++;
            this.hitstop = Math.max(this.hitstop, 0.04);
            this.proc(p, 'hongxian', '牵住了 · 前推挑深／后推压浅');
            return;
          }
        }
        if (e.L >= ribbon.length) e.ph = 2;
      } else if (e.ph === 1) { // 牵着球：丝带头跟着球
        e.ox = p.x + p.dir * 0.3; e.oy = p.y + 1.45; e.x = s.x; e.y = s.y;
        const d = Math.hypot(e.x - e.ox, e.y - e.oy) || 1; e.dx = (e.x - e.ox) * p.dir / d; e.dy = (e.y - e.oy) / d; e.L = d;
        if (!(s.ctl && s.ctl.k === 'tether' && s.ctl.o === p.idx)) e.ph = 2;
        e.t = Math.max(e.t, 0.4);
      } else { // 收回
        e.L = Math.max(0, Math.min(e.L, Math.hypot(e.x - (p.x + p.dir * 0.3), e.y - p.y - 1.45)) - 18 * dt); this.ribbonHead(p, e);
        if (e.L <= 0.05) e.t = 0;
      }
    },
    /** 飞行中的肉包：碰到羽毛球就裹住它；落地就摔扁 */
    bunFlyStep(e, p, dt) {
      const s = this.shuttle, px = e.x, py = e.y;
      e.vy-=BUN_G*dt;e.x+=e.vx*dt;e.y+=e.vy*dt;if(this.courtMode==='3d')e.z=(e.z||0)+(e.vz||0)*dt;
      if (s.live && !s.held && !s.ctl && !s.netHit && !s.bun && segDist(px, py, e.x, e.y, s.x, s.y) < 0.5 && (!YY.spatialNear || YY.spatialNear(this,e,s,.6))) {
        const sp=Math.hypot(s.vx,s.vy,s.vz||0),k=.45;
        s.vx*=k;s.vy=s.vy*k+.6;if(this.courtMode==='3d')s.vz*=k;s.bun={o:e.o,st:Math.max(8,e.charge||0,Math.min(30,sp*(1-k)*.6)),t:6};s.ver++;
        e.t = 0; this.addEnt('crumbs', e.o, s.x, s.y, 0.5);
        this.rePred();
        this.proc(p, 'baozi', s.lastHitter===p.idx?'命中 · 再按爆馅':'包住了！回球后选长短爆馅');
        return;
      }
      if (e.y <= 0.1) { e.t = 0; this.addEnt('crumbs', e.o, e.x, 0.15, 0.6); }
    },
    /** 涌浪推潮（沧澜）：向前推进浪峰，沿途吸收水滴，托起来球或加压己球，冲中落地对手令其湿身减速 */
    surgeStep(e, p, dt) {
      const s = this.shuttle, o = this.players[1 - e.o];
      const px = e.x;
      e.x += e.dir * e.speed * dt;
      if (Math.abs(e.x) > C.HALF + 0.45) { e.t = 0; return; }
      // 1. 吸收己方水滴增势并回体回能
      for (const d of this.entsOf('drop', p.idx)) {
        if (Math.abs(d.x - e.x) < 0.75 && (this.courtMode!=='3d' || YY.spatialNear(this,e,d,SKD('tongyin').pickupWidth))) {
          this.dropEnt(d);
          e.power = Math.min(3, (e.power || 0) + 1);
          p.stamina = Math.min(C.STAM_MAX, p.stamina + 10);
          this.gainEnergy(p, 3);
          this.addEnt('splash', p.idx, d.x, 0.2, 0.45,{z:d.z||0});
          this.proc(p, 'tongyin', '吸纳水滴 · 潮势 ' + e.power + ' (+10体 +3能)');
        }
      }
      // 2. 与飞行中的球互动（最多一次）
      if (!e.ballHit && s.live && !s.ctl && !s.held && !s.netHit && s.y < 2.25 &&
        ((px - s.x) * (e.x - s.x) <= 0 || Math.abs(s.x - e.x) < 0.68) &&
        (!YY.spatialNear || YY.spatialNear(this, e, s, 1.0))) {
        e.ballHit = 1;
        const pw = e.power || 0;
        if (s.lastHitter !== p.idx && p.side * s.x > 0.05) {
          // 来球：浪峰稳稳托高缓落，并附带积水标记可衔接回潮加速倒流
          s.vx *= 0.28; s.vy = 4.6 + pw * 0.25; s.puddle = 1; s.ver++;
          p.stamina = Math.min(C.STAM_MAX, p.stamina + 10);
          this.addEnt('splash', p.idx, s.x, Math.max(0.2, s.y), 0.6,{z:s.z||0});
          this.rePred(false);
          this.proc(p, 'tongyin', '涌浪托球 · +10体');
        } else if (s.lastHitter === p.idx) {
          // 己方出球：顺浪加压提速并压低对手回球质量
          const mult = 1.08 + pw * 0.03;
          s.vx *= mult;
          if (s.vy < 1.5) s.vy -= 0.45 + pw * 0.15;
          s.tide = p.idx;
          s.oppQ = Math.min(s.oppQ == null ? 1 : s.oppQ, 0.86 - pw * 0.03);
          s.ver++;
          this.addEnt('splash', p.idx, s.x, Math.max(0.2, s.y), 0.55,{z:s.z||0});
          this.rePred(false);
          this.proc(p, 'tongyin', '顺浪加压 · 水压球');
        }
      }
      // The crest carries grounded players. Jump input is processed before this contact.
      const riding=o.onGround && o.y<.42 && o.side*e.x>.1 &&
        o.x>=Math.min(px,e.x)-.75 && o.x<=Math.max(px,e.x)+.75 &&
        (!YY.spatialNear || YY.spatialNear(this,e,o,.95));
      if(!riding||e.oppHit<0)return;
      if(!e.oppHit){
        if(this.consumeMarketShield(o,'湿身')){e.oppHit=-1;return;}
        e.oppHit=1;e.pushLeft=.7;e.speed=7.2+.45*e.power;
        o.buff.soaked=Math.max(o.buff.soaked||0,2.2+e.power*.4);
        this.addEnt('splash',p.idx,o.x,.25,.45,{z:o.z||0});
        this.proc(o,'tongyin','浪头推退 · 起跳脱身');
      }
      const push=Math.min(dt,e.pushLeft||0);
      if(push>0){
        const side=this.playerSide(o);
        o.x=side*clamp(side*(o.x+e.dir*e.speed*push),C.X_NEAR,Math.min(C.X_FAR,this.halfOf(o.idx)+.6));
        e.pushLeft-=push;
      }
    },
    /** 预约击球：持续计算来球是否落入预约半场并更新投影拦截点（含放技时已在空中的球与发球） */
    appointArm(e, p) {
      const s = this.shuttle;
      if (!e || e.go || (e.n ?? 1) <= 0 || (e.cd || 0) > 0 || !this.incomingTo(p) || s.ctl || s.held || s.netHit) {
        if (e) { e.armed = 0; e.ty = 0; }
        return false;
      }
      const H = this.halfOf(p.idx), pr = this.pred;
      let inZone = false, depth = null;
      if (pr && !pr.netHit && Number.isFinite(pr.landX)) {
        depth = p.side * pr.landX;
        inZone = e.zone ? (depth > 0.05 && depth < 3.45) : (depth >= 3.25 && depth <= H + 0.45);
      }
      if (!inZone && p.side * s.x > 0.12 && s.vx * p.side > -0.6) {
        const sd = p.side * s.x;
        inZone = e.zone ? (sd > 0.08 && sd < 3.45) : (sd >= 3.25 && sd <= H + 0.45);
      }
      if (!inZone) { e.armed = 0; e.ty = 0; return false; }
      const el = pr ? Math.max(0, this.time - (pr.t0 ?? this.time)) : 0;
      let best = null, bestScore = 1e9;
      if (pr && pr.pts) {
        for (const k of pr.pts) {
          if (k.t < el - 0.04) continue;
          const kd = p.side * k.x;
          if (kd < 0.18 || kd > H + 0.15) continue;
          if (k.y < 0.22 || k.y > 3.0) continue;
          const sc = Math.abs(k.y - 1.65) + (k.vy > 0 && k.y > 2.2 ? 0.6 : 0);
          if (sc < bestScore) { bestScore = sc; best = k; }
        }
      }
      const pt = best || (pr && Number.isFinite(pr.landX) && p.side * pr.landX > 0.1 ? { x: pr.landX, y: 1.0 } : { x: s.x, y: s.y });
      e.armed = 1;
      e.tx = p.side * clamp(p.side * (pt.x - p.dir * 0.5), C.X_NEAR, H - 0.1);
      e.ty = clamp((pt.y || 1.5) - 1.55, 0, 1.25);
      return true;
    },
    /** 预约击球：持续盯防预约半场，到位起跳/低救并智能回击（最多 2 球） */
    appointStep(e, p, dt) {
      const s = this.shuttle, o = this.players[1 - e.o];
      e.cd = Math.max(0, (e.cd || 0) - dt);
      const prevX = e.prevSX ?? s.x, prevY = e.prevSY ?? s.y;
      e.prevSX = s.x; e.prevSY = s.y;
      if (e.go || (e.n ?? 1) <= 0) { e.armed = 0; return; }
      this.appointArm(e, p);
      if (!e.armed) {
        e.x += clamp(e.home - e.x, -5.5 * dt, 5.5 * dt);
        e.y = Math.max(0, (e.y || 0) - 6 * dt);
        return;
      }
      const isHabit = e.habit || (p.cnt.habit != null && !!p.cnt.habit === !!e.zone);
      const speed = isHabit ? 13.5 : 10.5;
      e.x += clamp(e.tx - e.x, -speed * dt, speed * dt);
      e.y = (e.y || 0) + clamp((e.ty || 0) - (e.y || 0), -7.5 * dt, 7.5 * dt);
      const hx = e.x + p.dir * 0.55, hy = (e.y || 0) + C.SHOULDER + 0.2;
      const onMySide = p.side * s.x > 0.08;
      const gap = Math.min(dist(s.x, s.y, hx, hy), segDist(prevX, prevY, s.x, s.y, hx, hy));
      const boxHit = Math.abs(s.x - hx) <= 0.95 && s.y >= 0.12 && s.y <= (e.y || 0) + 2.65;
      if (e.guardUntil>e.age && s.crossedNet && onMySide && (gap < 1.05 || boxHit) && (!YY.spatialNear || YY.spatialNear(this, e, s, 1.0))) {
        let shotBtn;
        if (s.y >= 2.15) shotBtn = 'smash';
        else if (e.zone) shotBtn = o.side * o.x > 3.2 ? 'drop' : 'clear';
        else shotBtn = o.side * o.x < 3.0 ? 'clear' : 'drop';
        const q = isHabit ? 0.95 : 0.88;
        this.addEnt('appointGo', e.o, e.x, e.y || 0, 0.35);
        this.deviceReturn(p, shotBtn, q, 'yueqiu', { x: e.x, y: (e.y || 0) + 1.5,z:e.z }, true);
        delete e.guardUntil;
        this.gainEnergy(p, 3);
        e.n = (e.n ?? 1) - 1;
        e.cd = 0.45; e.armed = 0;
        if (e.n <= 0) {
          e.t = Math.min(e.t, 0.35); e.go = 1;
          this.proc(p, 'yueqiu', '预约履约完成 · +3能量');
        } else {
          this.proc(p, 'yueqiu', '预约代击 +3能量 · 余 ' + e.n + ' 次');
        }
      }
    },
    miniStep(e,p,dt,rally){
      if(!rally||e.t<=0)return;
      if(e.settleVy!=null){settleBetweenPoints(this,e,dt);return;}
      const guard=YY.miniGuard,s=this.shuttle;
      e.warm=Math.max(0,e.warm-dt);
      if(e.strike&&e.age-e.strike.at>=guard.follow)delete e.strike;
      if(e.climb){
        if(s.ctl?.miniId===e.id)return;
        e.fall={at:e.age,y:e.y};delete e.climb;
      }
      if(e.fall){
        const u=clamp((e.age-e.fall.at)/.40,0,1);e.y=e.fall.y*(1-u*u);
        if(u<1)return;
        delete e.fall;e.nextHop=e.age+.55;
      }
      if(e.warm>0||e.n<=0)return;
      const H=this.halfOf(p.idx),spatial=this.courtMode==='3d';
      if(e.age>=e.turnAt){
        let depth=.65+this.entRand(e)*Math.max(.1,H-1.15);
        if(Math.abs(depth-e.x*p.side)<.95)depth=clamp(depth+(depth<H/2?1.35:-1.35),.55,H-.35);
        e.targetX=p.side*depth;
        e.targetZ=spatial?(this.entRand(e)*2-1)*2.25:0;
        e.turnAt=e.age+1.0+1.35*this.entRand(e);
      }
      const tracking=s.live&&!s.held&&!s.ctl&&!s.netHit&&s.lastHitter===1-p.idx&&s.x*p.side>0&&
        Math.hypot(s.x-e.x,spatial?(s.z||0)-e.z:0)<2.5&&s.y<3.45;
      const x=tracking?s.x+s.vx*.09:e.targetX,z=tracking?(s.z||0)+(s.vz||0)*.09:e.targetZ;
      const dx=x-e.x,dz=spatial?z-e.z:0,dist=Math.hypot(dx,dz),gain=Math.min(4,(tracking?3.9:2.55)/(dist||1));
      const turn=1-Math.exp(-dt*8);
      e.vx=lerp(e.vx,dx*gain,turn);e.vz=lerp(e.vz,dz*gain,turn);
      e.x=p.side*clamp(e.x*p.side+p.side*e.vx*dt,.35,H-.28);
      if(spatial)e.z=clamp(e.z+e.vz*dt,-2.4,2.4);
      e.ready=tracking;
      if(e.age>=e.nextHop){
        e.hopAt=e.age;e.hopHeight=.55+.42*this.entRand(e);
        e.nextHop=e.age+guard.hop+.48+this.entRand(e)*1.25;
      }
      const u=e.hopAt==null?1:clamp((e.age-e.hopAt)/guard.hop,0,1);
      e.y=4*u*(1-u)*(e.hopHeight||0);
      e.throwT-=dt;
      if(e.throwT<=0&&e.peels>0&&this.entsOf('peel',p.idx).length<2){
        e.peels--;
        const o=this.players[1-p.idx],tx=o.side*clamp(o.side*o.x+(this.entRand(e)-.5)*2.4,.9,this.halfOf(o.idx)-.4);
        this.addEnt('peel',p.idx,e.x,1.6,4,{fly:.7,x0:e.x,toX:tx,z:e.z||0,z0:e.z||0,toZ:o.z||0});this.proc(p,'haomao','香蕉皮！');
      }
    },
    miniContact(e,p,previous){
      const s=this.shuttle,guard=YY.miniGuard;
      if(this.phase!=='rally'||!s.live||s.held||s.ctl||s.netHit||s.lastHitter!==1-p.idx||
         !s.crossedNet||s.x*p.side<=C.SHUTTLE_R||e.n<=0||e.warm>0||e.climb||e.t<=0||!(e.guardUntil>e.age))return false;
      // Sweep this physics step against the racket's 3D reach, including vertical returns.
      const z0=previous.z??s.z??0,spatial=this.courtMode==='3d';
      const dx=(s.x-previous.x)/guard.reach,dy=(s.y-previous.y)/guard.vertical,dz=spatial?((s.z||0)-z0)/guard.lane:0;
      const ax=(previous.x-e.x)/guard.reach,ay=(previous.y-e.y-1.02)/guard.vertical,az=spatial?(z0-e.z)/guard.lane:0;
      const u=clamp(-(ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
      if(Math.hypot(ax+dx*u,ay+dy*u,az+dz*u)>1)return false;
      const x=lerp(previous.x,s.x,u),y=lerp(previous.y,s.y,u);
      if(x*p.side<=C.SHUTTLE_R||y<=C.SHUTTLE_R)return false;
      Object.assign(s,{x,y,z:spatial?lerp(z0,s.z,u):0});
      this.miniReturn(e,p,false);return true;
    },
    miniReturn(e,p,climbing){
      const s=this.shuttle,guard=YY.miniGuard,airborne=e.y>.1;
      const profiles={clear:[5.1,47,'毫毛高远'],lift:[5.7,54,'跃挑后场'],drive:[3.9,10,'腾空平抽'],drop:[1.45,29,'空中轻吊'],smash:[5.3,-16,'缘藤扣杀']};
      let type=climbing?'smash':airborne?['lift','drive','drop'][e.airChoice]:'clear';
      if(airborne&&!climbing)e.airChoice=(e.airChoice+1)%3;
      const [depth,angle,label]=profiles[type],target=clamp(depth,.85,this.halfOf(1-p.idx)-.42);
      const lane=clamp((s.z||0)*.33+(airborne?2.05:.65)*(2*this.entRand(e)-1),-2.18,2.18);
      let shot;
      if(this.courtMode==='3d')shot=YY.solveShot3D(s,{x:p.dir*target,z:lane},type,1,this.physEnv(),climbing?undefined:angle);
      else{const [vx,vy]=this.launchFrom(s.x,s.y,p.dir,angle,target,.12,this.physEnv());shot={vx,vy,vz:0};}
      // Very low shots beside the tape need a steep brush upwards. A flatter
      // solution can reach the requested depth mathematically but hit the mesh.
      const netH=this.physEnv()?.netH||C.NET_H;
      if(Math.abs(s.x)<.72&&s.y<netH+.10){
        const edge=Math.abs(s.x)-C.SHUTTLE_R,rise=netH+C.SHUTTLE_R+.18-s.y;
        const vy=Math.max(8,2*Math.sqrt(2*C.G*rise));
        const brush={vx:p.dir*clamp(.93*edge*vy/(rise+.35),.04,3.65),vy,vz:0};
        const env=this.physEnv(),path=this.courtMode==='3d'?YY.simulate3D({...s,...brush,netHit:false},env,false):
          YY.simulate(s.x,s.y,brush.vx,vy,5,false,false,env);
        if(!path.netHit&&path.landX*p.dir>0&&path.landX*p.dir<this.halfOf(1-p.idx)){shot=brush;type='net';}
      }
      const style=climbing?3:airborne?2:1;
      delete e.guardUntil;e.strike={at:e.age,x:s.x,y:s.y,z:s.z||0,style};e.n--;
      if(!e.n){
        e.t=Math.min(e.t,guard.follow);
        if(airborne&&!e.fall)e.fall={at:e.age,y:e.y};
      }
      e.ready=false;
      Object.assign(s,shot,{ctl:null});
      this.afterHit(p,{...shot,type},climbing?.93:.76,{skill:'haomao',device:true,big:climbing?1:0});
      s.monkey=style;this.proc(p,'haomao',(type==='net'?'贴网轻挑':label)+' · 余'+e.n+'次');
    },
    /** 球与装置的碰撞（反射板、挡板、风口、月亮、星门、卧推、挂网、弹线）。返回 true 表示这一帧球被装置接管 */
    skShuttle(previous, r) {
      const s = this.shuttle;
      if((s.tossSkill==='xingmen'||s.tossSkill==='yueliang')&&s.crossedNet){s.selfToss=-1;s.tossSkill=null;}
      if (!previous || !this.ents.length && !this.players.some(p => p.buff.tangqiu > 0 || p.buff.jiewang > 0)) return false;
      const px = previous.x, py = previous.y;
      if(this.phase==='rally' && s.live && !s.held && !s.netHit && !s.ctl && s.crossedNet && s.selfToss<0){
        const defender=this.players[1-s.lastHitter];
        if(defender && s.x*defender.side>C.SHUTTLE_R){
          if(paperIncoming(this,defender)&&paperIntercept(this,defender,previous))return true;
          const gust=this.ents.find(e=>e.k==='gardenGust'&&e.o===defender.idx&&!e.lifted&&e.t>0&&
            s.vy<0&&rootDistance(this,e,s)<YY.botanySpecies.bellows.radius);
          if(gust){liftWithGust(this,gust,defender);if(gust.lifted)return true;}
          const cup=this.ents.find(e=>e.k==='specimen'&&e.recipe==='pitcher'&&e.o===defender.idx&&e.stage===2&&
            e.n>0&&e.cd<=0&&s.vy<0&&s.y<1.45&&rootDistance(this,e,s)<YY.botanySpecies.pitcher.radius&&s.cupFlight!==this.hitCount);
          if(cup){
            const hold=YY.pitcherMotion.hold;
            s.cupFlight=this.hitCount;s.ctl={k:'botanyCup',o:defender.idx,e:cup.id,t:hold,
              fromX:s.x,fromY:s.y,fromZ:s.z||0,cx:cup.x,cz:cup.z||0};
            cup.n--;cup.feedAt=cup.age;cup.cd=1.2;cup.t=Math.max(cup.t,hold+C.DT*2);
            s.speed=0;
            s.vx=s.vy=s.vz=0;s.ver++;this.pred=null;return true;
          }
        }
      }
      for (const p of this.players) {
        const b = p.buff;
        // 糖球挂网：经过网带附近的球被粘住
        if (b.tangqiu > 0 && !s.netHit && Math.abs(s.x) < 0.35 && s.y > C.NET_H - 0.05 && s.y < C.NET_H + 0.6) {
          b.tangqiu = 0;
          const hitSide = this.players[s.lastHitter] ? this.players[s.lastHitter].side : -p.side;
          const side = p.cnt.sugarBack ? p.side : -hitSide;
          s.ctl = { k: 'stick', o: p.idx, t: 1.0, side }; s.x = 0; s.y = C.NET_H + 0.1; s.vx = 0; s.vy = 0; s.ver++;
          this.proc(p, 'tangqiu', '粘住了！');
          return true;
        }
        // 把网借我一下：贴网过来的球被网绳弹一下——她的往下压，对手的往上弹
        if (b.jiewang > 0 && this.netBorrower() === p && !s.netHit && !s.ctl && (px < 0) !== (s.x < 0) && s.y < C.NET_H + 0.55) {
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
        if (e.k!=='gate'&&e.k!=='mini'&&e.k!=='moon'&&e.k!=='wind'&&YY.spatialNear && !YY.spatialNear(this,e,s,.72)) continue;
        switch (e.k) {
          case 'board': { // 球穿过反射板就被弹射：有下一块板就射向它，最后一块把储的能量全打出去
            if (s.netHit || e.n<=0 || e.slide>0 || e.age<(e.warm??.45) || e.cool > this.time || segDist(px, py, s.x, s.y, e.x, e.y) > (e.radius??.45)) break;
            if(s.lastHitter===e.o && s.selfToss!==e.o && !(s.prism?.o===e.o))break; // 不拦截己方发球和普通出球
            if (s.lastHitter !== e.o && !s.crossedNet) break;
            if (s.lastHitter === e.o && s.prism && s.prism.o === e.o && s.prism.used.includes(e.id)) break; // 同一条线路不重复弹
            return this.boardBounce(e, p);
          }
          case 'wind': {
            if(e.used>=WIND.charges||e.lastFlight===this.hitCount||s.netHit||s.held||s.ctl)break;
            const dx=s.x-px,dy=s.y-py,pz=previous.z||0,dz=(s.z||0)-pz;
            const u=clamp(((e.x-px)*dx+(e.y-py)*dy+((e.z||0)-pz)*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
            if(Math.hypot(e.x-px-dx*u,e.y-py-dy*u,(e.z||0)-pz-dz*u)<WIND.radius){
              s.vx+=e.push;s.vy+=e.lift||0;s.ver++;e.used++;e.lastFlight=this.hitCount;
              this.addEnt('gust',e.o,s.x,s.y,.45,{push:e.push,z:s.z||0});
              this.proc(e.o,'fengkou','变向 · 余'+(WIND.charges-e.used)+'次');
              this.rePred();return false;
            }
            break;
          }
          case 'moon': {
            if(e.used||e.t<=0||!YY.moonCanCatch(this,e.o))break;
            const spatial=this.courtMode==='3d',ez=spatial?e.z||0:0,pz=spatial?previous.z||0:0;
            const dx=s.x-px,dy=s.y-py,dz=spatial?(s.z||0)-pz:0;
            // Clip to the receiving half before looking for the closest point.
            const begin=p.side*px<C.SHUTTLE_R?(p.side*C.SHUTTLE_R-px)/dx:0;
            const floor=C.SHUTTLE_R+1e-6;
            const end=s.y<=floor?(py>floor?(floor-py)/dy:0):1;
            if(begin>end||s.y<=floor&&py<=floor)break;
            const u=clamp(((e.x-px)*dx+(e.y-py)*dy+(ez-pz)*dz)/(dx*dx+dy*dy+dz*dz||1),begin,end);
            const x=px+dx*u,y=py+dy*u,z=pz+dz*u;
            const rules=YY.moonRules,range=YY.moonCaptureRadius(this,p,e);
            if(Math.hypot(x-e.x,y-e.y,z-ez)>range)break;
            const r=rules.orbitRadius,cx=p.side*Math.max(r+.14,p.side*e.x),cy=Math.max(YY.moonNetHeight(this)+.14,e.y);
            const cz=spatial?clamp(ez,-2.40,2.40):0,tilt=spatial?(Math.abs(cz)>.18?-Math.sign(cz):p.side)*.15:0;
            const a=Math.atan2(y-cy,x-cx),cr=(x-cx)*s.vy-(y-cy)*s.vx;
            e.used=1;e.t=rules.hold+.12;
            s.ctl={k:'orbit',o:e.o,cx,cy,cz,r,a,tilt,w:(cr>=0?1:-1)*rules.initialSpeed,t:rules.hold,spun:0,start:{x,y,z}};
            Object.assign(s,{x,y,z,vx:0,vy:0,vz:0,speed:0,ver:(s.ver||0)+1});
            this.pred=null;
            p.skillCd=Math.min(p.skillCd,.08);
            this.gainEnergy(p,rules.refund);
            this.addEnt('moonFlash',e.o,e.x,e.y,.48,{z:ez,stage:'catch'});
            this.proc(e.o,'yueliang','锁球 · 等切线 +'+rules.refund+'能量');
            return true;
          }
          case 'gate': {
            if(this.phase!=='rally'||!s.live||s.held||s.netHit||s.ctl||e.t<=0)break;
            const z0=previous.z||0,dx=s.x-px,dy=s.y-py,dz=(s.z||0)-z0;
            const gap=(x,y,z)=>Math.hypot(x-e.x,y-e.y,this.courtMode==='3d'?z-e.z:0);
            // Rearm only after the cork has physically cleared the aperture.
            if(e.blocked){if(gap(s.x,s.y,s.z||0)>YY.starGate.rearmRadius)e.blocked=false;break;}
            // 飞行中变速、反向或经过另一扇门均不算新的一拍。
            if(this.courtMode!=='3d'&&s.warpedBy===s.lastHitter)break;
            const u=clamp(((e.x-px)*dx+(e.y-py)*dy+((e.z||0)-z0)*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
            if(gap(px+u*dx,py+u*dy,z0+u*dz)>YY.starGate.radius)break;
            const exit=this.ents.find(g=>g.k==='gate'&&g!==e&&g.t>0)||e;
            s.ctl={k:'warp',o:e.o,t:YY.starGate.transitTime,x:exit.x,y:exit.y,z:exit.z||0,
              ax:e.x,ay:e.y,az:e.z||0,fromX:s.x,fromY:s.y,fromZ:s.z||0,vx:s.vx,vy:s.vy,vz:s.vz||0};
            e.blocked=exit.blocked=true;e.pulse=e.age;exit.pulse=exit.age;
            s.vx=s.vy=s.vz=s.speed=0;s.ver++;this.pred=null;
            this.proc(e.o,'xingmen',exit===e?'星门吞吐':'双门相通');return true;
          }
          case 'wall': { // 地板开球的临时墙：她自己的地板球撞上去就反弹加速，用一次就消失
            const c = s.slam; if (!c || c.o !== e.o || e.used || s.lastHitter !== e.o || s.crossedNet) break;
            let hit = false;
            if (e.v && (px - e.x) * (s.x - e.x) <= 0 && px !== s.x && s.y < e.y1) { s.x = e.x - Math.sign(s.x - px) * 0.03; s.vx = -s.vx; hit = true; }
            else if (!e.v && (py - e.y) * (s.y - e.y) <= 0 && py !== s.y && (s.x - e.x0) * (s.x - e.x1) <= 0) { s.y = e.y - Math.sign(s.y - py) * 0.03; s.vy = -s.vy; hit = true; }
            if (!hit) break;
            e.used = 1; e.t = Math.min(e.t, 0.3); e.hitT = this.time;
            this.slamBoost(p, s.x, s.y, e.v ? '后墙' : '顶墙');
            return false;
          }
          case 'mini': if(this.miniContact(e,p,previous))return true;break;
        }
      }
      return false;
    },
    /** 球刚撞网：借网弹弓、蝴蝶结。返回 true 表示球被救起，不算撞网 */
    skNet(previous) {
      const s = this.shuttle, d = Math.sign(previous ? previous.vx : 0) || 1;
      const sling = this.netBorrower();
      if (sling) { // 撞网也算借网：她的球被弹过去往下压，对手的球被弹高送到她那边
        const mine = s.lastHitter === sling.idx;
        s.netHit = false; s.crossedNet = false; s.x = -d * 0.08; s.y = C.NET_H + 0.12; s.ver++;
        if (mine) { s.vx = d * 4.6; s.vy = 2.6; } else { s.vx = d * 1.8; s.vy = 6.8; }
        if ((sling.cnt.slings = (sling.cnt.slings || 1) - 1) <= 0) sling.buff.jiewang = 0;
        this.addEnt('netTwang', sling.idx, 0, C.NET_H, 0.5);
        this.proc(sling, 'jiewang', mine ? '借网过去！' : '弹起来了！');
        return true;
      }
      const bows = this.entsOf('bow',s.lastHitter);
      if (bows.length && !s.crossedNet && (previous?.y??s.y)>C.NET_H-.4) {
        this.dropEnt(bows[0]);
        s.netHit = false; s.crossedNet = false; s.x = -d * 0.07; s.y = C.NET_H + 0.1; s.vx = d * 0.45; s.vy = 3.4; s.ver++;
        this.proc(bows[0].o, 'hudie', '蝴蝶结托了一下');
        return true;
      }
      return false;
    },
    /** 被技能控制的球：挂网、绕月、牵引、哨停、卧推 */
    skControl(dt) {
      if(this.shuttle.ctl?.k==='cupSilk')return;
      if(this.shuttle.ctl?.k==='botanyCup'){
        const s=this.shuttle,c=s.ctl;
        c.t=Math.max(0,c.t-dt);
        if(c.t===0)popPitcher(this);else drawIntoPitcher(s,c);
        return;
      }
      const s = this.shuttle, c = s.ctl;
      c.t -= dt;
      switch (c.k) {
        case 'yoyo': {
          const p=this.players[c.o],e=this.ents.find(e=>e.id===c.e&&e.k==='yoyo');
          if(!e){s.ctl=null;s.selfToss=p.idx;s.tossSkill='youyou';s.vy=3.8;s.ver++;this.rePred();break;}
          const tx=p.side*clamp(p.side*(p.x+p.dir*.55),.4,this.halfOf(p.idx)-.25),ty=p.y+1.95,dx=tx-e.x,dy=ty-e.y,dz=this.courtMode==='3d'?(p.z||0)-(e.z||0):0,d=Math.hypot(dx,dy,dz),u=Math.min(1,9*dt/(d||1));
          e.x+=dx*u;e.y+=dy*u;if(this.courtMode==='3d'){e.z=(e.z||0)+dz*u;s.z=e.z;}s.x=e.x;s.y=e.y;s.vx=0;s.vy=0;s.speed=0;
          e.t=Math.max(e.t,.2);p.buff.youyou=Math.max(p.buff.youyou,.2);
          if(d<.2||c.t<=0)this.yoyoRelease(p,e);break;
        }
        case 'stick': s.x = 0; s.y = C.NET_H + 0.1; s.vx = 0; s.vy = 0; if (c.t <= 0) this.slideOff(); break;
        case 'orbit': {
          const moon=this.entOf('moon',c.o),spin=Math.sign(c.w)||1;
          const rules=YY.moonRules,turns=(c.spun||0)/(2*Math.PI);
          c.w=spin*Math.min(rules.maxSpeed,rules.initialSpeed+turns*rules.speedPerTurn);
          const next=c.a+c.w*dt;
          const ready=c.escape&&(c.escape.a-next)*spin<=0;
          c.spun=(c.spun||0)+Math.abs((ready?c.escape.a:next)-c.a);
          c.a=ready?c.escape.a:next;
          Object.assign(s,moonOrbitMotion(c));
          s.speed=Math.hypot(s.vx,s.vy,s.vz);
          if(ready){this.releaseOrbit(true);break;}
          if(c.t<=0&&!c.escape){
            c.escape=moonEscape(this,this.players[c.o],c);
            if(moon)moon.t=Math.max(moon.t,Math.abs((c.escape.a-c.a)/c.w)+.15);
            if(c.escape.a===c.a)this.releaseOrbit(true);
          }
          break;
        }
        case 'tether': { // 红丝带把球拉回拍前，悬在那里等她出手
          const p = this.players[c.o], tx = p.x + p.dir * 0.7, ty = clamp(p.y + C.SHOULDER + 0.45, 1.0, 2.8);
          const gx = tx - s.x, gy = ty - s.y, L = Math.hypot(gx, gy), step = Math.min(L, 11 * dt);
          let nx = L > 1e-6 ? s.x + gx / L * step : s.x, ny = L > 1e-6 ? s.y + gy / L * step : s.y;
          if (L < 0.12) { nx = tx + Math.cos(this.time * 7) * 0.05; ny = ty + Math.sin(this.time * 9) * 0.05; }
          nx = p.side * Math.max(0.3, p.side * nx); // 丝带拉不过网
          s.vx = (nx - s.x) / dt; s.vy = (ny - s.y) / dt; s.x = nx; s.y = ny;
          if (c.t <= 0 && this.ribbonFling(p, null)===false) this.releaseTether(); // 无可行球路也不能无限持球
          break;
        }
        case 'cradle': { // 兼容旧受控球快照：拍面持球，时间到后自动挑出
          const p = this.players[c.o];
          s.x = p.x + p.dir * 0.55; s.y = p.y + C.SHOULDER + 0.3 + Math.sin(this.time * 12) * 0.03; s.vx = 0; s.vy = 0;
          if (p.side * s.x < 1.3) s.x = p.side * 1.3; // 贴网太近不好出手：球停在离网 1.3 米处
          if (c.t <= 0) this.releaseCradle(p, 'clear');
          break;
        }
        case 'warp': {
          const u=clamp((YY.starGate.transitTime-c.t)/YY.starGate.absorbTime,0,1);
          s.x=lerp(c.fromX,c.ax,u);s.y=lerp(c.fromY,c.ay,u);s.z=lerp(c.fromZ,c.az,u);
          if(c.t<=0){
            const {vx,vy,vz}=gateExitFlight(this,c);
            if(this.courtMode!=='3d')s.warpedBy=s.lastHitter;
            Object.assign(s,{ctl:null,x:c.x,y:c.y,z:c.z,vx,vy,vz,speed:Math.hypot(vx,vy,vz),selfToss:-1,tossSkill:null,gravPulse:0});
            const receiver=c.x<0?0:1;
            s.crossedNet=receiver!==s.lastHitter;
            if(receiver===s.lastHitter){s.selfToss=receiver;s.tossSkill='xingmen';}
            this.players[receiver].replan=true;
            for(const gate of this.ents)if(gate.k==='gate')gate.blocked=Math.hypot(c.x-gate.x,c.y-gate.y,c.z-(gate.z||0))<=YY.starGate.rearmRadius;
            s.ver++;this.rePred();this.addEnt('gateFlash',c.o,s.x,s.y,.42,{z:c.z,vx,vy,vz});
          }
          break;
        }
        case 'freeze': { // 冻结窗格：球被冻在冰窗里
          s.vx = 0; s.vy = 0; s.speed = 0;
          if (c.t <= 0) this.unfreeze();
          break;
        }
        case 'relay': { // 接力协议：沿弧线送到接球端（本体 / 复制体 / 自己头顶）
          c.f += dt; const u = Math.min(1, c.f / c.T), [x, y] = bez(c.P, u), [x2, y2] = bez(c.P, Math.min(1, u + 0.02));
          s.vx = (x2 - x) / (0.02 * c.T); s.vy = (y2 - y) / (0.02 * c.T); s.x = x; s.y = y; s.speed = Math.hypot(s.vx, s.vy);
          if (u >= 1) this.releaseRelay();
          break;
        }
        case 'wok': { // 回锅再炒：沿弧线折返（弧顶高过球网）
          c.f += dt; const u = Math.min(1, c.f / c.T), [x, y] = bez(c.P, u), [x2, y2] = bez(c.P, Math.min(1, u + 0.02));
          s.vx = (x2 - x) / (0.02 * c.T); s.vy = (y2 - y) / (0.02 * c.T); s.x = x; s.y = y;
          if (u >= 1) this.releaseWok();
          break;
        }
        case 'rewind': { // 回潮：沿原路倒流，1.6 倍速（潮涌 2.4 倍速）
          c.f += (c.tide ? 2.4 : 1.6) * dt / C.DT;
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

    /** 落地前：技能接管落地——地板开球的第一次砸地、潮来积水上的第一次落水 */
    skLand(x) { return this.skillsOn && this.phase === 'rally' && (this.slamFloor(x) || this.poolBounce(x) || this.cloneBounce(x)); },
    /** 每次击球（含装置回球）之后：注单结算、被动标记 */
    skAfterHit(p, shot, q, ctx) {
      const s = this.shuttle, o = this.players[1 - p.idx], sk = this.sk;
      const gust = s.gust, bun = s.bun, gold = s.gold;
      if (ctx.skill !== 'fanshe') s.prism = null;
      s.bowBy = null; s.lever = ctx.lever || 0; s.hitAt = this.time; s.gust = null; s.plunge = null; s.monkey = 0;
      s.wok=null;s.floorBy=null;s.rush=0;s.puddle=0;s.slam=null;s.tide=null;s.cookShot=null;
      s.replacedBy = ctx.replaced ? ctx.replacedBy : null;
      if (!this.skillsOn || ctx.serve) { s.bun = null; s.gold = null; return; }
      if(ctx.wokReturn||ctx.skill==='huiguo')this.zheteng(p,'回锅再打','huiguo');
      { const mn = this.entOf('moon', p.idx); if (mn && mn.used && !ctx.device) this.dropEnt(mn); } // 直接打走月亮里的球
      if (bun) this.bunAbsorb(p, bun);
      // 火箭重击震退亲手接球的对手。
      if (gust && gust.o !== p.idx && !(gust.rocket && ctx.device)) {
        if (!this.consumeMarketShield(p, '击退')) { p.buff.knock = 0.36; p.cnt.kbV = p.side * 5.6; this.proc(p, gust.rocket ? 'jihui' : 'tafeng', gust.rocket ? '被火箭重击震退' : '被疾风击退'); }
      }
      if (ctx.gust) { s.gust = ctx.rocketShot ? { o: p.idx, rocket: 1 } : { o: p.idx,pace:ctx.windPace }; s.oppQ = Math.min(s.oppQ == null ? 1 : s.oppQ, ctx.rocketShot ? 0.85 : 0.88); }
      // 预约击球：对手的球会落进预约的半场，投影就去接
      const ap = this.entOf('appoint', o.idx);
      if (ap && !ctx.ownSide) this.appointArm(ap, o);
      if (ctx.lever > 1) s.oppQ = Math.min(s.oppQ == null ? 1 : s.oppQ, 1 - 0.12 * (ctx.lever - 1)); // 杠杆球很重：接的人回球变差
      if (this.hasPassive(p, 'dishui') && !ctx.device && ctx.manualReturn!==false) {
        const drops = this.entsOf('drop', p.idx); if (drops.length >= 3) this.dropEnt(drops[0]);
        this.addEnt('drop', p.idx, p.side * clamp(p.side * p.x + 0.6, C.X_NEAR, this.halfOf(p.idx) - 0.1), 0, 99);
      }
      if (this.hasPassive(p, 'yekong') && !ctx.device && !ctx.ownSide && ctx.manualReturn!==false && !['zipao','meida','huiguo'].includes(ctx.skill)) {
        const st = this.entsOf('star', p.idx); if (st.length >= 2) this.dropEnt(st[0]);
        this.addEnt('star', p.idx, s.x, s.y, 99);
        p.cnt.starCount=(p.cnt.starCount||0)+1;
        if(p.cnt.starCount>=2){p.cnt.starCount=0;const n=Math.min(6,18-(p.cnt.starGain||0));if(n>0){p.cnt.starGain=(p.cnt.starGain||0)+n;this.gainEnergy(p,n);this.proc(p,'yekong','双星回响 +'+n);}}
      }
      const manual=!ctx.device&&!ctx.ownSide&&ctx.manualReturn!==false&&!['zipao','meida'].includes(ctx.skill);
      if(manual)this.practicePassive(p,shot,q,ctx);
      if(this.hasPassive(p,'yihan')&&!p.cnt.savedBonus&&(ctx.skill==='yuyue'||manual&&(ctx.save||ctx.lowSave))){
        p.cnt.savedBonus=1;this.gainEnergy(p,8);p.stamina=Math.min(C.STAM_MAX,p.stamina+6);
        this.proc(p,'yihan','追到了！+8能量 +6体力');
      }
      if (this.hasPassive(p, 'hudie') && ctx.ribbonNet && { net: 1, tumble: 1, block: 1, drop: 1, slice:1 }[shot.type]) s.bowBy = p.idx;
      if (p.market && !p.cnt.borrow?.market && !ctx.device && !ctx.ownSide && ctx.manualReturn!==false && !['zipao','meida'].includes(ctx.skill)) this.marketGain(p, 15 + (q >= .85 ? 15 : 0));
      // 一掷千金：接金砖球的人被震退；这一拍是自己的金砖球就记下来，直接得分另有奖励
      if (gold && gold.o !== p.idx && !gust?.rocket) {
        if (!this.consumeMarketShield(p, '金砖震退')) { p.buff.knock = 0.28; p.cnt.kbV = p.side * 4; this.proc(p, 'qiquan', '被金砖震退'); }
      }
      s.gold = ctx.gold ? { o: p.idx } : null;
      if (this.hasPassive(o, 'qiandao') && ctx.manualReturn!==false) {
        const marks = this.entsOf('sign', o.idx); if (marks.length >= 3) this.dropEnt(marks[0]);
        this.addEnt('sign', o.idx, s.hitX, 0, 99, { cat: YY.SHOT_CAT[shot.type] || shot.type });
        this.passiveCue(o);
        this.entsOf('sign', o.idx).forEach((e, i, a) => { e.n = a.length - i; });
        const recent=this.entsOf('sign',o.idx), front=recent.filter(e=>p.side*e.x<3.35).length;
        o.cnt.habit=recent.length>=2 && front>=2 ? 1 : recent.length>=2 && recent.length-front>=2 ? 0 : null;
      }
      if (this.hasPassive(o, 'rizhi') && ctx.manualReturn!==false && o.cnt.log && o.cnt.log.cat === (YY.SHOT_CAT[shot.type] || shot.type)) {
        o.cnt.fixCat=o.cnt.log.cat; this.proc(o, 'rizhi', '日志：上次' + o.cnt.log.label, { tip: true }); o.cnt.log = null;
      }
      if(p.passive==='zheteng'||p.buff.panReady>0||p.buff.wokReady>0)this.cookAfterHit(p,shot,ctx);
    },
    /** 提示型被动以真实的亲手回球取得有限收益，不奖励故意挥空。 */
    practicePassive(p,shot,q,ctx) {
      const c=p.cnt, s=this.shuttle, cat=YY.SHOT_CAT[ctx.incomingType]||ctx.incomingType;
      if (this.hasPassive(p,'rizhi') && q>=.7 && cat && !c.compile && (c.compileEarn||0)<2) {
        const corrected=c.fixCat===cat; c.debugCats=Array.from(new Set([...(c.debugCats||[]),cat]));
        if(corrected||c.debugCats.length>=2){c.compile=1;c.compileEarn=(c.compileEarn||0)+1;c.debugCats=[];c.fixCat=null;this.proc(p,'rizhi','调试完成 · 获得编译标记');}
      }

      const mTier = this.marketGearTier(p);
      if (mTier >= 4) {
        const ex = this.marketGearState(p);
        if (!ex.shield) { ex.shieldHits = (ex.shieldHits || 0) + 1; if (ex.shieldHits >= 4) { ex.shieldHits = 0; ex.shield = 1; this.proc(p, 'jihui', '动力战衣 · 护盾就绪'); } }
      }
      if (mTier >= 5 && !(p.buff.rocketReady > 0) && (!ctx.rocketShot || ctx.rocketShot==='jet')) {
        const need = YY.marketRocketCapacity(p.market);
        c.rocketCharge = (c.rocketCharge || 0) + (q >= .85 ? 2 : 1);
        if (c.rocketCharge >= need) { c.rocketCharge = 0; p.buff.rocketReady = 1; this.proc(p, 'jihui', '火箭球拍 · 点火就绪', {tip:true}); }
      }
    },
    /** 肉包吸收击球动能：这一拍改成慢悠悠的高弧线飞到原来的落点，差出来的速度存进肉包 */
    bunAbsorb(p, bun) {
      const s=this.shuttle,sp0=Math.hypot(s.vx,s.vy,s.vz||0),env=this.physEnv();
      const space=this.courtMode==='3d',path=space?YY.simulate3D(s,env,false):YY.simulate(s.x,s.y,s.vx,s.vy,6,false,true,env),o=this.players[1-p.idx];
      const depth=clamp(o.side*path.landX,1.2,this.halfOf(o.idx)-.5);
      const v=space?YY.solveShot3D(s,{x:p.dir*depth,z:clamp(path.landZ,-2.2,2.2)},'clear',.9,env):(()=>{const[vx,vy]=this.launchFrom(s.x,s.y,p.dir,52,depth,.35);return{vx,vy};})();
      if(Math.hypot(v.vx,v.vy,v.vz||0)<sp0)Object.assign(s,v);
      const got=Math.max(0,sp0-Math.hypot(s.vx,s.vy,s.vz||0))*.8;
      bun.st = Math.min(30, (bun.st || 0) + got); s.bun = bun; s.ver++;
      this.rePred();
      if (got > 1) this.proc(bun.o, 'baozi', '肉包吸收 +' + Math.round(got * 3.6) + ' km/h');
    },
    /** 一分结束：遗憾脚印、注单作废 */
    skPointEnd(x, winner, loser, kind) {
      const Lp = this.players[loser], W = this.players[winner];
      const gold = this.shuttle.gold;
      for (const p of this.players) if (p.market) {
        const a = p.market, won = p.idx === winner;
        if(!p.cnt.borrow?.market)this.marketGain(p, won ? 100 : -120, won ? '赢球奖金' : '丢分罚款');
        const payout=(won&&a.bet?a.bet.stake*a.bet.odds:0)+(won&&gold?.o===p.idx?200:0);
        if(payout) this.marketGain(p,Math.min(350,payout),'押注／金砖结算（封顶350）');
        if(a.bet&&!won)this.proc(p,'ganggan','押注落空');a.bet=null;
      }
      this.shuttle.reel=null;
      for(const p of this.players){
        const reel=this.entOf('reel',p.idx);
        if(reel)this.dropEnt(reel);
      }
      this.shuttle.gold = null; this.shuttle.bun = null; this.shuttle.slam = null; this.shuttle.grav = null; this.shuttle.tide = null;
      this.shuttle.ctl = null;
      for (const q of this.players) if (q.cnt.vine) this.releaseVine(q);
      if (kind === 'winner' && this.hasPassive(Lp, 'yihan') && Lp.side * x > 0 && Math.hypot(Lp.x-x,(Lp.z||0)-(this.shuttle.z||0))<=3) {
        const old = this.entOf('foot', Lp.idx); if (old) this.dropEnt(old);
        this.addEnt('foot', Lp.idx, x, 0, 99, { n: 0,z:this.shuttle.z||0 });
        this.proc(Lp, 'yihan', '差一点……');
      }
      // 连杀播报：终结 2 连以上的猴子，对手拿赏金
      if (this.hasPassive(Lp, 'liansha')) {
        if ((Lp.cnt.streak || 0) >= 2) { this.gainEnergy(W, 10); this.proc(W, 'liansha', '终结！+10 赏金'); }
        Lp.cnt.streak = 0;
      }
      if (this.hasPassive(W, 'liansha')) {
        const n = W.cnt.streak = (W.cnt.streak || 0) + 1;
        if (n >= 2) { const bonus = [0,0,3,5,8][Math.min(4,n)]; this.gainEnergy(W, bonus); this.proc(W, 'liansha', (STREAK[n] || '超神！') + ' +' + bonus); }
      }
    },
    /** 每球一分，经济收益独立结算。 */
    skPts(x, winner, kind) {
      return 1;
    },
    /** 挥拍击球的质量修正：驾云、控球、防守包子、疾风、查找替换反击 */
    skHitQ(p, q, ctx) {
      if (!this.skillsOn) return q;
      const c = p.cnt, b = p.buff, s = this.shuttle;
      if (c.cloud) { q += 0.2; ctx.cloud = 1; }
      if(!ctx.serve&&!ctx.device&&!ctx.ownSide){
        if (s.replacedBy === p.idx && s.lastHitter !== p.idx) { q = Math.max(q, 0.92); ctx.replacedCounter = 1; }
      }
      if(!ctx.serve&&!ctx.device&&!ctx.ownSide){
        ctx.wokReturn=s.selfToss===p.idx&&s.tossSkill==='huiguo';
        if(b.cookFire>0||b.wokFollow>0||ctx.wokReturn)q=Math.max(q,.92);
        if(b.bunSteam>0)q=Math.max(q,.95);
      }
      return clamp(q, 0, 1);
    },
    /** 球路定下之后：控球布局、疾风、查找替换反击、火箭推进、杠杆 */
    skShot(p, shot, ctx) {
      if (!this.skillsOn) return;
      const b = p.buff, c = p.cnt;
      if(!ctx.serve&&!ctx.device&&!ctx.ownSide&&(b.cookFire>0||b.wokFollow>0||b.bunSteam>0)){
        ctx.cookBoost=1;
        if(PLACED_ATTACK.has(shot.type)){
          const s=this.shuttle,space=this.courtMode==='3d',pr=space?YY.simulate3D({...s,...shot,netHit:false},this.physEnv(),false):YY.simulate(s.x,s.y,shot.vx,shot.vy,6,false,false,this.physEnv());
          const f=YY.cookFlight(this,p,{depth:clamp(p.dir*pr.landX,1.3,this.halfOf(1-p.idx)-.5),z:pr.landZ||0,cap:b.wokFollow>0?38:34});
          if(f){shot.vx=f.vx;shot.vy=f.vy;if(space)shot.vz=f.vz;ctx.newcomerSolved=true;shot.reason=null;}
        }
        b.cookFire=0;b.wokFollow=0;b.bunSteam=0;this.proc(p,'zheteng','旺火出拍 · 快速收招');
      }
      if (ctx.replacedCounter && !ctx.serve && !ctx.device && !ctx.ownSide) {
        if (KILLS[shot.type] || shot.type === 'drive' || shot.type === 'push') { shot.vx *= 1.12; shot.vy *= 1.12; }
        p.stamina = Math.min(C.STAM_MAX, p.stamina + 12);
        ctx.big = 1;
        this.proc(p, 'yati', '按表反击 · +12体力');
      }
      if (b.vineStrike > 0) {
        const id = 'dangteng';
        if (KILLS[shot.type] || shot.type === 'drive') { shot.vx *= 1.12; shot.vy *= 1.12; }
        ctx.skill = id; ctx.big = 1;
        b.bunSteam = 0; b.vineStrike = 0;
      }
      if (p.market && !ctx.serve && !ctx.device && !ctx.ownSide && !this.cloneHitting && this.shuttle.selfToss !== p.idx) {
        const tier = this.marketGearTier(p), powered = tier >= 5 && b.rocketReady > 0;
        const jet = tier >= 6 && b.jetHover > 0 && KILLS[shot.type];
        const attack = KILLS[shot.type] || shot.type === 'drive' || shot.type === 'push';
        if (jet || (powered && (attack || NET_ZONE[shot.type]))) {
          ctx.rocketShot = jet ? (powered ? 'overdrive' : 'jet') : attack ? 'thrust' : 'dive';
          ctx.big = 1;
          if (powered) { b.rocketReady = 0; if (attack) ctx.gust = 1; }
          this.proc(p,'jihui',jet?'空中喷射重杀':attack?'火箭推进重击':'火箭吊球 · 过网急坠',{tip:true});
        }
      }
      if (b.gold > 0) { // 一掷千金：金砖球更重——接的人够球范围变小、回球变差
        b.gold = 0; ctx.gold = 1; ctx.lever = 1.8; ctx.skill = 'qiquan'; ctx.big = 1;
        this.proc(p, 'qiquan', '金砖球！');
      }
      if (c.cloud) c.cloud.t = Math.min(c.cloud.t, 0.15); // 打完这一拍，云就散了
    },

  });
  YY.mechanicalPlacement=function(m,p,id,v){
    const pole=id==='shensuo',live=m.entOf(pole?'pole':'yoyo',p.idx);
    if(live&&(!pole||live.ph!==0))return null;
    const at=pole?{L:live?.L??poleReach(p.buff.overclock>0||p.cupSignature==='shensuo'),a:v.manual||!live?Math.atan2(v.y,v.x):live.a}:
      {d:flywheelReach(v),dx:p.dir*v.x,dy:v.y};
    if(pole)m.poleHead(p,at);else m.yoyoHead(p,at);
    return {mark:{x:at.x,y:at.y,z:0},line:[[p.x,p.y+(pole?1.35:1.5),0],[at.x,at.y,0]]};
  };

  // ---------- 联机同步：技能装置 / 规则 / 受控球 / 状态（房主打包，好友端还原） ----------
  const r2 = (v) => Math.round(v * 100) / 100;
  const packVal = (v) => typeof v === 'number' ? r2(v) : Array.isArray(v) ? v.map(packVal) : v;
  const ENT_SKIP = { ver: 1, path: 1, bump: 1, ref: 1 };
  YY.skPack = function (m) {
    if (!m.skillsOn) return 0;
    const sk = m.sk, s = m.shuttle;
    return {
      returnEnergy: m.returnEnergy.slice(),
      e: m.ents.map((e) => { const o = {}; for (const k in e) if (!ENT_SKIP[k]) o[k] = e.k==='geometryPrep'&&k==='aim'?{...e.aim}:e.k==='geoRoute'&&k==='route'?e.route.map(q=>({...q})):packVal(e[k]); return o; }),
      r: [sk.half.map(r2), r2(sk.netUp || 0), sk.option ? [sk.option.o, sk.option.n || 0] : 0,
        sk.potato ? [sk.potato.o, r2(sk.potato.t)] : 0, 0],
      c: s.ctl ? { k: s.ctl.k, o: s.ctl.o, t: r2(s.ctl.t || 0), r: r2(s.ctl.r || 0), side: s.ctl.side || 0, e:s.ctl.e, thaw:s.ctl.thaw||0, to:s.ctl.to||0, high:s.ctl.high||0,
        ...(s.ctl.k==='warp'?{x:s.ctl.x,y:s.ctl.y,z:s.ctl.z,ax:s.ctl.ax,ay:s.ctl.ay,az:s.ctl.az}:{}),
        ...(s.ctl.k==='orbit'?{...s.ctl}:s.ctl.k==='tether'&&s.ctl.T?{T:s.ctl.T}:{}) } : 0,
      nf:s.nf ? {...s.nf} : null, silk:s.silkShot?{...s.silkShot}:null, cook:s.cookShot?{...s.cookShot}:null, pan:s.slam?{...s.slam,outlet:s.slam.outlet?{...s.slam.outlet}:null}:null,
      toss:[s.selfToss??-1,s.tossSkill||null],
      l: r2(s.lever || 0), g: s.gust ? s.gust.o + 1 : 0, rk:s.rocket||null,wp:s.gust?.pace, mk: s.monkey || 0,
      gd: s.gold ? s.gold.o + 1 : 0, rp: s.replacedBy != null ? s.replacedBy + 1 : 0,
      b: s.bun ? [s.bun.o, r2(s.bun.st || 0), r2(s.bun.t || 0)] : 0, sl: s.slam ? s.slam.o + 1 : 0, gv: s.grav ? s.grav.o + 1 : 0,
      gp: r2(s.gravPulse || 0), td: s.tide != null ? s.tide + 1 : 0, w: s.wok ? [s.wok.o, s.wok.used ? 1 : 0] : 0,
      p: m.players.map((p) => {
        const b = {}; for (const k in p.buff) if (p.buff[k] > 0) b[k] = r2(p.buff[k]);
        const c = p.cnt || {};
        return [b, p.passive || 0, c.bun || 0, r2(c.charge || 0), c.diveW || p.dir, c.streak || 0, c.guess ? (c.guess.front ? 2 : 1) : 0,
          0, c.combo || 0, c.cloud ? 1 : 0, p.market ? { ...p.market, bet: p.market.bet ? { ...p.market.bet } : null } : null, c.recall ? { ...c.recall } : null,
          { ...(c.diveAxis?{diveAxis:{...c.diveAxis}}:{}),...(c.diveHit && b.prone ? {diveHit:1} : {}),...(c.savedBonus?{savedBonus:1}:{}),...(c.seenStroke?{seenStroke:{...c.seenStroke}}:{}),...(c.sketch?{sketch:{...c.sketch}}:{}),...(c.drawReady?{drawReady:c.drawReady}:{}),...(c.borrow?{borrow:{...c.borrow,act:[...c.borrow.act]}}:{}),...(c.notes?{notes:JSON.parse(JSON.stringify(c.notes))}:{}),...(c.garden?{garden:{notes:c.garden.notes.slice(),...(c.garden.vines?{vines:{...c.garden.vines,order:c.garden.vines.order.slice()}}:{})}}:{}),...(c.gravLeft?{gravLeft:r2(c.gravLeft)}:{}),cook:c.cook?JSON.parse(JSON.stringify(c.cook)):null, ribbon:c.ribbon?JSON.parse(JSON.stringify(c.ribbon)):null,club:c.club ? JSON.parse(JSON.stringify(c.club)) : null,nv:c.nv ? JSON.parse(JSON.stringify(c.nv)) : null,gearEx:c.gearEx?{...c.gearEx}:null,calibrate:c.calibrate||0,calRally:c.calRally||0,calEarn:c.calEarn||0,compile:c.compile||0,habit:c.habit,kbV:c.kbV||0,slipV:c.slipV||0,rocketCharge:c.rocketCharge||0 },r2(p.skillCd||0),p.kit?.act?.slice()||[]];
      }),
    };
  };
  /** 好友端：把打包数据挂到视图上（a/b 两帧之间按 u 插值装置位置） */
  YY.skUnpack = function (v, ka, kb, u) {
    const k = kb ?? ka;
    v.returnEnergy=k?.returnEnergy?.slice()||[0,0];
    if (!k) {
      v.ents=[];v.sk=null;v.shuttle.rocket=null;
      Object.assign(v.shuttle,{ctl:null,nf:null,silkShot:null,cookShot:null,gold:null,gust:null,monkey:0,bun:null,slam:0,grav:null,gravPulse:0,tide:null,wok:null,lever:0,selfToss:-1,tossSkill:null});
      for(const p of v.players)Object.assign(p,{buff:{},passive:null,kit:null,cnt:{},market:null,skillCd:0});
      return;
    }
    const prev = {}; if (ka && ka !== k) for (const e of ka.e) prev[e.id] = e;
    v.ents = k.e.map((entry) => { const e=entry.k==='geometryPrep'?{...entry,aim:{...entry.aim}}:entry.k==='geoRoute'?{...entry,route:(entry.route||[]).map(q=>({...q}))}:entry; const p = prev[e.id]; return p ? Object.assign({}, e, { x: p.x + (e.x - p.x) * u, y: p.y + (e.y - p.y) * u, ...(Number.isFinite(e.z)&&Number.isFinite(p.z)?{z:p.z+(e.z-p.z)*u}:{}),...(e.k==='spin'&&p.ph0===e.ph0?{age:YY.lerp(p.age,e.age,u)}:{}) }) : e; });
    const r = k.r;
    v.sk = { half: r[0], netUp: r[1], option: r[2] ? { o: r[2][0], n: r[2][1] || 0 } : null, potato: r[3] ? { o: r[3][0], t: r[3][1] } : null, beat: null };
    v.shuttle.silkShot=k.silk?{...k.silk}:null;v.shuttle.cookShot=k.cook?{...k.cook}:null;
    v.shuttle.nf=k.nf ? {...k.nf} : null;
    v.shuttle.gold = k.gd ? { o: k.gd - 1 } : null;
    v.shuttle.replacedBy = k.rp ? k.rp - 1 : null;
    v.shuttle.ctl = k.c || null;
    v.shuttle.selfToss=k.toss?.[0]??-1;v.shuttle.tossSkill=k.toss?.[1]||null;
    v.shuttle.lever = k.l || 0;
    v.shuttle.rocket = k.rk || null;
    v.shuttle.gust = k.g ? { o: k.g - 1, ...(k.rk?{rocket:1}:{pace:k.wp}) } : null; v.shuttle.monkey = k.mk || 0;
    v.shuttle.bun = k.b ? { o: k.b[0], st: k.b[1], t: k.b[2] } : null;
    v.shuttle.slam=k.pan?{...k.pan,outlet:k.pan.outlet?{...k.pan.outlet}:null}:k.sl?{o:k.sl-1}:null; v.shuttle.grav = k.gv ? { o: k.gv - 1 } : null; v.shuttle.tide = k.td ? k.td - 1 : null;
    v.shuttle.gravPulse=k.gp||0;
    v.shuttle.wok = k.w ? { o: k.w[0], used: k.w[1] } : null;
    k.p.forEach((q, i) => {
      const p = v.players[i];
      p.buff = q[0]; p.passive = q[1] || null; p.kit = p.passive ? { passive: p.passive, act: (q[14]||v.kits?.[i]||[]).slice() } : null;
      p.cnt = { bun: q[2], charge: q[3], diveW: q[4], streak: q[5] || 0, guess: q[6] ? { front: q[6] === 2 ? 1 : 0 } : null,
        combo: q[8] || 0, cloud: q[9] ? {} : null, recall:q[11] ? { ...q[11] } : null };
      Object.assign(p.cnt,q[12]||{});for(const key of ['cook','ribbon','notes','garden'])if(q[12]?.[key])p.cnt[key]=JSON.parse(JSON.stringify(q[12][key]));p.skillCd=q[13]||0;
      p.market = q[10] ? { ...q[10] } : null;
    });
  };

  // ---------- 拖动瞄准：几何计算（对局与“拖动预览”共用，好友端的视图对象也能用） ----------
  /** 自抛自扣：拖动方向 = 垫球角度（只能朝上），拖动长度 = 力度；vx 以“朝网”为正 */
  YY.tossVel = function (v) {
    const manual = !!(v && v.manual), sp = manual ? 4.5 + 4.8 * v.r : 6.6;
    const a = clamp(manual ? Math.atan2(v.y, v.x) : Math.atan2(6.6, 0.45), 0.3, Math.PI - 0.3);
    return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, sp, a };
  };
  /** Fixed landing, actual net clearance, and a minimum reaction window.
   * The chosen lane is sampled once; neither outlet homes onto an opponent. */
  YY.cookFlight=function(m,p,opt={}){
    const s=m.shuttle,space=m.courtMode==='3d',H=m.halfOf?m.halfOf(1-p.idx):m.sk?.half?.[1-p.idx]||C.HALF;
    if(!s||s.netHit||s.y<=C.SHUTTLE_R||p.dir*s.x>H-.65)return null;
    const deep=opt.deep!==false,depth=clamp(Math.max(opt.depth??(deep?H-.65:1.15),p.dir*s.x+.55),.8,H-.35);
    const z=space?clamp(opt.z??s.z??0,-2.2,2.2):0,dx=p.dir*depth-s.x,dz=space?z-(s.z||0):0,range=Math.hypot(dx,dz);
    const env=m.physEnv?m.physEnv():m.env,dragScale=!space&&(env?.drag??C.DRAG)>.12?1.85:1,cap=(opt.cap||(space?48:34))*dragScale;let best=null;
    for(let angle=-42;angle<=74;angle+=4){
      const speed=YY.solveSpeed(0,s.y,1,angle,range,env);if(!Number.isFinite(speed)||speed>cap||speed<=0)continue;
      const a=angle*Math.PI/180,vx=Math.cos(a)*speed*dx/range,vy=Math.sin(a)*speed,vz=Math.cos(a)*speed*dz/range;
      const pr=space?YY.simulate3D({...s,vx,vy,vz,netHit:false},env,false):YY.simulate(s.x,s.y,vx,vy,6,false,false,env);
      if(pr.netHit||pr.t<.36||p.dir*pr.landX<.55||p.dir*pr.landX>H-.15||Math.abs(pr.landX-p.dir*depth)>.2||space&&Math.abs(pr.landZ-z)>.15)continue;
      if(!best||pr.t<best.t)best={vx,vy,vz,t:pr.t,land:pr.landX,z,deep};
    }
    return best;
  };
  /** 地板开球的两面临时墙：身后一面竖墙、头顶一面横墙 */
  YY.slamWalls = function (p, H) {
    const bx = p.side * clamp(p.side * p.x + 1.7, 1.6, (H || C.HALF) + 1.0), top = clamp(p.y + C.SHOULDER + 2.1, 3.3, 4.6);
    return [{ v: 1, x: bx, y: 0, y1: 4.8 }, { v: 0, x: (bx + p.side * 0.35) / 2, y: top, x0: p.side * 0.35, x1: bx }];
  };
  /** 地板开球的完整线路：地板（豁免一次）+ 两面墙，各反弹一次并加速 */
  YY.slamPath = function (x, y, vx, vy, o) {
    const s = { x, y, vx, vy, netHit: false, crossedNet: false }, walls = (o.walls || []).map(w => Object.assign({}, w));
    const k = o.boost || 1.18, boost = () => { const sp = Math.hypot(s.vx, s.vy), n = Math.min(58, sp * k); if (sp > .1) { s.vx *= n / sp; s.vy *= n / sp; } };
    let floor = o.floor == null ? 1 : o.floor, n = 0, t = 0;
    const pts = [{ t: 0, x, y, vx, vy }], hits = [];
    for (let i = 0; i < 300 && t < 4; i++) {
      const px = s.x, py = s.y, r = YY.stepShuttle(s, C.DT, o.env); t += C.DT;
      if (!s.crossedNet && !s.netHit) for (const w of walls) {
        if (w.used) continue;
        if (w.v && (px - w.x) * (s.x - w.x) <= 0 && px !== s.x && s.y < w.y1) { s.x = w.x - Math.sign(s.x - px) * 0.03; s.vx = -s.vx; }
        else if (!w.v && (py - w.y) * (s.y - w.y) <= 0 && py !== s.y && (s.x - w.x0) * (s.x - w.x1) <= 0) { s.y = w.y - Math.sign(s.y - py) * 0.03; s.vy = -s.vy; }
        else continue;
        w.used = 1; boost(); n++; hits.push({ x: s.x, y: s.y, w: w.v ? 'back' : 'top' });
      }
      if (r === 'floor') {
        if (floor && o.side * s.x > 0 && !s.crossedNet && !s.netHit) { floor = 0; s.y = C.SHUTTLE_R + 0.02; s.vy = Math.abs(s.vy); boost(); n++; hits.push({ x: s.x, y: 0, w: 'floor' }); }
        else { pts.push({ t, x: s.x, y: s.y, vx: s.vx, vy: s.vy }); break; }
      }
      if (i % 2 === 0) pts.push({ t, x: s.x, y: s.y, vx: s.vx, vy: s.vy });
    }
    return { landX: s.x, pts, netHit: s.netHit, crossed: s.crossedNet, n, t, hits };
  };
  /** 红丝带甩出：拖动 = 角度 + 力度；点按 = 自动打向对手离得远的那块空当 */
  YY.ribbonVel = function (m, p, v, x, y) {
    if (v && v.manual) {
      const a = clamp(Math.atan2(v.y, v.x), -0.7, 1.25), sp = 9 + 13 * v.r;
      return { vx: Math.cos(a) * sp * p.dir, vy: Math.sin(a) * sp, sp, a };
    }
    const o = m.players[1 - p.idx], H = m.sk && m.sk.half ? m.sk.half[o.idx] : C.HALF, od = o.side * o.x;
    const [vx, vy] = Match.prototype.launchFrom.call({ env: m.env }, x, y, p.dir, od < 3.2 ? 14 : 22, od < 3.2 ? H - 0.6 : 1.5, 0.15);
    return { vx, vy, sp: Math.hypot(vx, vy), a: Math.atan2(vy, vx * p.dir) };
  };
  /** 接力协议：离球近的一端（本体 / 复制体）把球垫给另一端；没有复制体时自垫。
   * 球必须在己方、离某一端拍面 RELAY_R 以内。返回二次贝塞尔路线与到达点（预览、对局、AI 共用）。 */
  const RELAY_R = 1.9;
  YY.relayPlan = function (m, p, v) {
    const s = m.shuttle;
    if (!s || !s.live || s.held || s.netHit || s.ctl) return null;
    const mine = s.selfToss === p.idx, incoming = s.lastHitter !== p.idx && s.crossedNet;
    if ((!mine && !incoming) || p.side * s.x < 0.2 || s.y < 0.3) return null;
    const H = m.sk && m.sk.half ? m.sk.half[p.idx] : C.HALF;
    const clone = (m.ents || []).find(e => e.k === 'clone' && e.o === p.idx);
    const gap = (x,z) => Math.hypot(s.x - (x + p.dir * 0.6), s.y - (p.y + C.SHOULDER), m.courtMode === '3d' ? (s.z||0)-(z||0) : 0);
    const dB = gap(p.x,p.z), dC = clone ? gap(clone.x,clone.z) : Infinity;
    if (Math.min(dB, dC) > RELAY_R) return null;
    const from = dC < dB ? 'clone' : 'body', to = !clone ? 'self' : from === 'clone' ? 'body' : 'clone';
    const manual = !!(v && v.manual), r = manual ? clamp(v.r, 0, 1) : 0.62;
    const own = (d) => p.side * clamp(d, 1.0, H - 0.35); // 离网 d 米，留在己方界内
    let tx, ty, T, top, high, name, label;
    if (to === 'self') { // 自垫：拖动的高低决定垫多高（击球时机），左右决定前后挪一点
      const fx = manual ? v.x * r * 0.9 : 0, up = manual ? clamp(v.y, 0.15, 1) : 0.6;
      tx = own(p.side * (p.x + p.dir * (0.55 + fx))); ty = 2.1 + 1.5 * r * up;
      T = 0.36 + 0.22 * (ty - 2.1); top = Math.max(s.y, ty) + 0.35; high = ty > 2.8;
      name = '自垫'; label = '自垫 · 高 ' + ty.toFixed(1) + ' 米 · ' + T.toFixed(2) + ' 秒';
    } else {
      const rx = to === 'body' ? p.x : clone.x;
      tx = own(p.side * (rx + p.dir * 0.55));
      high = !manual || v.y >= 0.55; // 向上拖 = 高传，平拖 = 快传
      if (high) { ty = 3.0 + 0.8 * r; T = 0.85 + 0.3 * r; top = Math.max(s.y, ty) + 0.75; }
      else { ty = 2.05; T = 0.62 - 0.3 * r; top = Math.max(s.y, ty) + 0.15 + 0.35 * (1 - r); }
      name = high ? '高传' : '快传';
      label = name + ' → ' + (to === 'body' ? '本体' : '复制体') + (high ? ' · 高 ' + ty.toFixed(1) + ' 米' : ' · ' + T.toFixed(2) + ' 秒');
    }
    return { from, to, tx, ty, T, P: [[s.x, s.y], [(s.x + tx) / 2, top], [tx, ty]], high, name, label };
  };
  /** 拖动技能键时的预览（本机玩家看）：轨迹点 + 落点 + 文字 */
  YY.skillPreview = function (m, p, id, v) {
    const s = m.shuttle || {}, env = m.physEnv ? m.physEnv() : m.env, H = (i) => (m.sk && m.sk.half ? m.sk.half[i] : C.HALF);
    const o = m.players[1 - p.idx], deg = (a) => Math.round(a * 180 / Math.PI) + '°';
    const landOk = (r) => !r.netHit && o.side * r.landX > 0 && o.side * r.landX <= H(o.idx) + C.LINE_TOL;
    const near = s.live && !s.held && Math.hypot(s.x - p.x - p.dir * 0.6, s.y - p.y - C.SHOULDER) < 2.4;
    const bx = near ? s.x : p.x + p.dir * 0.6, by = near ? s.y : p.y + C.SHOULDER + 0.2;
    switch (id) {
      case 'xingmen': case 'xingyin': {
        const at=YY.placementTarget(m,p,id,v);
        const blocked=id==='xingmen'&&gatesTooClose(m,at);
        return {mark:at,label:blocked?'两门至少相距'+YY.starGate.minSpacing+'米':id==='xingmen'?'星门位置':'吸取藤位置',good:!blocked};
      }
      case 'nuoxiang': case 'jiebi': {
        const mark=portraitDestination(m,p,id,v),why=photoReason(m,p,id);
        return {mark,line:[[o.x,o.y+.1,o.z||0],[mark.x,mark.y+.1,mark.z]],
          label:why||(v.manual?'移动 '+Math.hypot(mark.x-o.x,mark.z-(o.z||0)).toFixed(1)+' 米':id==='jiebi'?'借用双招':'回到画中位置'),good:!why};
      }
      case 'gaifeng': {
        const o=m.players[1-p.idx],photo=photoOf(m,p);
        const why=photoReason(m,p,id),stage=!why&&rewriteStage(m,p,photo);
        const at=stage==='flight'?s:o;
        const next=!why&&rewriteKey(photo.stroke,v.manual&&(m.courtMode==='3d'?v.y:v.x)<-.25);
        return {mark:{x:at.x,y:at.y+(at===s?.2:1.55),z:at.z||0},label:why||((stage==='prepare'?'预写':stage==='flight'?'补改':'改为')+sketchNames[next]),good:!why};
      }
      case 'tianan': case 'jiaoyan': case 'fanlun': {
        const e=paperOn(m,p,id),cmd=e&&paperCommand(m,e,v);
        const placing=!e||cmd==='reroute',mark=placing?YY.placementTarget(m,p,id,v):{x:e.x,y:e.y,z:e.z||0};
        const label=e?paperLabels[cmd]:{tianan:'纸车巡线终点',jiaoyan:'武生落位',fanlun:'戏台落位'}[id];
        return {mark,line:placing&&id==='tianan'?[[e?.x??p.x,.08,e?.z??p.z??0],[mark.x,.08,mark.z]]:undefined,label,good:!e||paperReady(m,e)};
      }
      case 'fengkou': {
        const t=Match.prototype.skillTarget.call({halfOf:H},p,id,v);
        return {rect:{x:t.x,y:t.y,h:YY.lingfengWind.radius},line:[[t.x,t.y],[t.x+p.dir*(v.x<-.25?-.7:.7),t.y+v.y*.4]],label:'风道助跑 · 两拍变向',good:true};
      }
      case 'xuanpai': return {line:[[p.x,p.y+1.25],[p.x+p.dir*v.x*1.5,p.y+1.25+v.y*1.5]],label:'二段定向扫回',good:true};
      case 'diban': {
        if(s.slam?.o===p.idx){
          const target={deep:!v.manual||v.x>=-.25,z:s.z||0},f=YY.cookFlight(m,p,{...target,cap:Math.min(38,27+(s.slam.n||0)*2+(s.slam.steam?5:0))});
          if(!f||s.y<.85)return {label:'已预选 · 等反弹升高后出锅',good:true};
          const pr=YY.simulate(s.x,s.y,f.vx,f.vy,6,true,false,env);return{pts:pr.pts,land:pr.landX,good:true,label:target.deep?'起锅 · 追身长球':'起锅 · 贴网短球'};
        }
        if(!near)return {mark:{x:p.x,y:p.y+1.4},label:'准备8秒 · 下一次手动回球砸地',good:true};
        if (!v.manual) return { label: '自动选反弹线路' };
        const n = Math.hypot(v.x, v.y) || 1, r = YY.slamPath(bx, by, v.x / n * 20 * p.dir, v.y / n * 20, { side: p.side, walls: YY.slamWalls(p, H(p.idx)), env });
        const good = r.crossed && landOk(r);
        return { pts: r.pts, land: r.landX, hits: r.hits, walls: YY.slamWalls(p, H(p.idx)), good, label: (good ? '能过网 · ' : '会丢分 · ') + '反弹 ' + r.n + ' 次' };
      }
      case 'hongxian': {
        const c = s.ctl;
        if (c && c.k === 'tether' && c.o === p.idx) {
          const f = YY.ribbonVel(m, p, v, s.x, s.y), r = YY.simulate(s.x, s.y, f.vx, f.vy, 4, true, false, env), good = landOk(r);
          return { pts: r.pts, land: r.landX, good, label: (v.manual ? '甩出 ' + deg(f.a) + ' · ' + Math.round(f.sp * 3.6) + ' km/h' : '自动甩向空当') + (good ? '' : ' · 会丢分') };
        }
        const d = v.manual ? v : Match.prototype.ribbonAuto.call(m,p), nn = Math.hypot(d.x, d.y) || 1, ox = p.x + p.dir * 0.3, oy = p.y + 1.45;
        let ex = ox + d.x / nn * ranranRules.ribbon.length * p.dir; const ey = Math.max(0.15, oy + d.y / nn * ranranRules.ribbon.length);
        if (p.side * ex < 0.12) ex = p.side * 0.12;
        return { line: [[ox, oy], [ex, ey]], label: v.manual ? '丝带 ' + deg(Math.atan2(d.y, d.x)) : '丝带自动瞄球', good: true };
      }
      case 'baozi': {
        if(s.bun?.o===p.idx){
          const f=s.lastHitter===p.idx&&!s.ctl&&!s.netHit&&(s.bun.st||0)>=3?YY.cookFlight(m,p,{deep:!v.manual||v.x>=-.25,z:s.z||0,cap:Math.min(34,24+s.bun.st*.4)}):null;
          if(!f)return {label:s.lastHitter!==p.idx?'先亲手回球，再拆包':'已到球尾 · 保留肉包',good:false};
          const r=YY.simulate(s.x,s.y,f.vx,f.vy,6,true,false,env);
          return {pts:r.pts,land:r.landX,good:true,label:f.deep?'爆馅 · 加速追后场':'漏馅 · 急落网前'};
        }
        const {vx,vy}=YY.bunVelocity(m,p,v),pts=[];
        let x = p.x + p.dir * 0.35, y = p.y + 1.7, wy = vy;
        for (let t = 0; t < 1.8 && y > 0.1; t += 0.05) { pts.push({ x, y }); x += vx * 0.05; wy -= BUN_G * 0.05; y += wy * 0.05; }
        return { pts, label: v.manual ? '掷出肉包 ' + deg(Math.atan2(v.y, v.x)) : '投掷肉包', good: true, bun: 1 };
      }
      case 'youyou': {
        if(m.courtMode!=='3d')return {label:'下一拍过网后再按收线',good:true};
        const distance=v.manual?1.6+3.2*v.r:4.2,tx=p.side*clamp(p.side*(p.x+p.dir*v.x*distance),.25,H(p.idx)+.4),ty=Math.max(.25,p.y+1.5+v.y*distance);
        return {line:[[p.x,p.y+1.5],[tx,ty]],mark:{x:tx,y:ty},label:'接住来球 → 收回拍前 → 自己回击',good:true};
      }
      case 'jieli': {
        const plan = YY.relayPlan(m, p, v);
        if (!plan) return { label: '球不在本体或复制体身边', good: false };
        const pts = []; for (let i = 0; i <= 16; i++) { const [x, y] = bez(plan.P, i / 16); pts.push({ x, y }); }
        return { pts, mark: { x: plan.tx, y: plan.ty }, label: plan.label + (plan.high && plan.to !== 'self' ? ' · 起跳扣杀' : ''), good: true };
      }
      case 'tingyixia': return {rect:{x:p.x,y:.05,h:.2},label:'请君入瓮 · 手动轻巧回球 ×2',good:true};
      case 'shuangji': {
        const t=Match.prototype.skillTarget.call({halfOf:H,players:m.players},p,id,v);
        return {line:[[t.x-1.4,.04],[t.x+1.4,.04]],mark:t,label:'对方地面结冰 · 急停转向打滑 · 10秒',good:true};
      }
    }
    return null;
  };
  YY.matchViewForSeat=function(state,seat){
    const hidden=1-seat,source=state.k?.p?.[hidden];
    const hasNotes=!!(source?.[12]&&(source[12].notes||source[12].sketch||source[12].seenStroke));
    const hasIm=Array.isArray(state.im)&&state.im[hidden]!==0;
    const opp=state.pp?.[hidden];
    const hasBuffered=!!(opp&&(opp.bufferedShot||opp.bufferedAim||opp.shotQueue3D));
    if(!hasNotes&&!hasIm&&!hasBuffered)return state;
    const view={...state};
    if(hasNotes){
      const k={...state.k,p:state.k.p.slice()},row=source.slice();
      row[12]={...row[12]};delete row[12].notes;delete row[12].sketch;delete row[12].seenStroke;k.p[hidden]=row;
      if(k.phase2d){k.phase2d=k.phase2d.slice();k.phase2d[hidden]=[0,...k.phase2d[hidden].slice(1)];}
      view.k=k;
    }
    if(hasIm){view.im=state.im.slice();view.im[hidden]=0;}
    if(state.pp&&(hasNotes||hasBuffered)){
      view.pp=state.pp.slice();
      const old=view.pp[hidden],next={...old};
      if(hasNotes){const cnt={...old.cnt};delete cnt.notes;delete cnt.sketch;delete cnt.seenStroke;next.cnt=cnt;}
      if(hasBuffered){delete next.bufferedShot;delete next.bufferedAim;delete next.shotQueue3D;}
      view.pp[hidden]=next;
    }
    return view;
  };
  YY.Match = Match;
  // Listen to the same flight and reach model as a stroke. This advisory
  // light never commits input, and cannot identify a hidden ball or decoy.
  YY.sideContactPrompt=(m,p)=>{
    const s=m.shuttle;
    if(m.phase!=='rally'||!s?.live||s.held||s.netHit||s.ctl||s.hide||s.veil>0||m.pred?.hidden||
      p.swing||p.cooldown>0||p.buff?.jawBind>0||
      (s.lastHitter===p.idx&&s.selfToss!==p.idx)||YY.clubHintHidden?.(m,p.idx)||
      Math.abs(s.x-p.x)>4||m.ents?.some(e=>e.k==='fake'||e.k==='dirty'))return false;
    if(!m.reachFor)return !!p.sideReady;
    if(m.mods(p).noSwing)return false;
    const reach=m.reachFor(p),pace=m.shuttleScale(),env=m.flightEnv(),q={...s};
    let from=0;
    for(const t of [C.SW_W0,C.SW_SWEET,C.SW_W1-.02]){
      if(YY.stepShuttle(q,(t-from)*pace,env)||q.netHit)return false;
      from=t;
      const at={dir:p.dir,cnt:p.cnt,x:p.x+p.vx*t,y:p.onGround?p.y:Math.max(0,p.y+p.vy*t-C.G*t*t*.5)};
      if(m.contactAllowed(p,q,s.selfToss===p.idx)&&m.ringError(at,q)<reach)return true;
    }
    return false;
  };
  YY.skillRecastReady = function(m,p,id) {
    const c = m.shuttle?.ctl, own = c?.o === p.idx, ents = m.ents || [];
    if(id==='youyou'&&m.courtMode!=='3d'){
      const s=m.shuttle;
      return m.phase==='rally'&&!!s?.live&&!s.held&&!s.netHit&&!s.ctl&&s.crossedNet&&
        s.lastHitter===p.idx&&s.x*p.dir>C.SHUTTLE_R&&ents.some(e=>e.k==='reel'&&e.o===p.idx&&e.t>0&&
          e.stroke!=null&&e.stroke===m.hitCount&&e.pulledAt==null);
    }
    if(id==='fuzhi')return m.courtMode!=='3d'&&m.phase==='rally'&&ents.some(e=>e.k==='clone'&&e.o===p.idx&&e.t>0&&!e.swapped);
    if(id==='luchao')return plantAction(m,p,YY.botanyTarget(m,p));
    if(id==='xingmen')return (m.phase==='rally'||YY.skillPlacementOpen(m,id))&&(m.ents||[]).filter(e=>e.k==='gate'&&e.t>0).length===1&&(m.ents||[]).some(e=>e.k==='gate'&&e.o===p.idx&&e.t>0);
    if(id==='xingyin')return (m.phase==='rally'||YY.skillPlacementOpen(m,id))&&p.cnt.garden?.vines?.placed<3;
    if(paperKind[id])return paperReady(m,paperOn(m,p,id));
    if(YY.assistKinds[id])return guardReady(m,helperFor(m,p,id));
    if (id === 'yueliang') return own && c.k === 'orbit' && !c.escape;
    if (id === 'hongxian') return own && c.k === 'tether';
    if (id === 'huichao') return own && c.k === 'rewind';
    if (id === 'dangteng') return p.buff?.vine > 0;
    if (id === 'zhongli') return p.buff?.gravOn > 0;
    if (id === 'shuangji') return false;
    if(id==='diban')return m.shuttle?.slam?.o===p.idx;
    if (id === 'baozi') {
      const s=m.shuttle;
      return s?.bun?.o===p.idx||!!(p.buff?.bunRethrow>0&&!s?.bun&&s?.live&&!s.held&&!s.netHit&&!s.ctl);
    }
    if (id === 'huiguo') return m.shuttle?.wok?.o === p.idx;
    if (id === 'xuanpai' && p.cnt?.recall?.kind === 'spin' && p.buff?.shoushi > 0) return true;
    const k = { shensuo:'pole', xuanpai:'spin', youyou:'yoyo', shuizhong:'ripple' }[id];
    return !!k && ents.some(e=>e.k===k && e.o===p.idx);
  };

  // 新角色：所有击球型技能都可提前准备，成功普通触球才消耗。
  const N_IDS=new Set(['jibei','yimo','weichui','dianbu','bianpai','jieli_jump','tongqin','gongwei','jiaban','sanbu','yipai','jingmo']);
  const ns=p=>p.cnt.nv||(p.cnt.nv={});
  const ent=(m,p,id)=>p&&m?.ents?.find(e=>e.k==='newskill'&&e.o===p.idx&&e.sid===id&&e.t>0);
  const add=(m,p,id,t,data={})=>m.addEnt('newskill',p.idx,p.x,p.y,t,{sid:id,T:t,...data});
  const mode=v=>!v?.manual?0:v.y>.35?1:-1;
  const spinUp=p=>{ns(p).spin=Math.min(3,(ns(p).spin||0)+1);};
  const old={};
  for(const k of ['castCheck','cast','recast','mods','updatePlayer','handlePress','beginSwing','doHit','skShot','skAfterHit','skStep','skReset','touchShuttle','physEnv','shuttleScale','realT','skHitQ','skPointEnd','useSkill'])old[k]=Match.prototype[k];
  function onFossil(m,p,e){return !!e&&Math.abs(p.x-e.x)<=1.15&&(!YY.spatialNear||YY.spatialNear(m,p,e,.9));}
  function fossilHeight(e){return e?clamp((e.height??0),0,1.25):0;}
  // Keep climbing or descending after an early press until the cork is at racket height.
  YY.atWingSmashHeight = (playerY, shuttleY) => Math.abs(shuttleY - playerY - C.SHOULDER) <= C.ARM;
  // Select the fastest legal, physically continuous attack toward the chosen landing zone.
  // This changes the launch angle rather than speeding up a ball after it has left the racket.
  function boboDive(m,p,shot,tail,originalShot){
    const s=m.shuttle;if(s.y<2.6||!['smash','halfsmash','kill','drive'].includes(shot.type))return false;
    const seed=originalShot||shot,env=m.physEnv(),space=m.courtMode==='3d';
    const base = pathOf(m, seed, env), minTime = tail ? .26 : .40;
    if (base.t <= minTime) return false;
    const half = m.halfOf(1-p.idx);
    const depth = clamp(-p.side * base.landX, 1.25, half - .45);
    const targetZ = space ? clamp(base.landZ, -2.25, 2.25) : 0;
    const dx = p.dir * depth - s.x, dz = space ? targetZ - (s.z || 0) : 0;
    const range = Math.hypot(dx, dz), baseSpeed = Math.hypot(seed.vx, seed.vy, seed.vz || 0);
    const cap = tail ? clamp(baseSpeed * 1.30, 52, 92)
                     : clamp(baseSpeed * 1.05, 42, 74);
    // On the low arc to a fixed landing point, a steeper shot needs more speed,
    // crosses the net lower and lands sooner. Bisect the original half-degree grid.
    let low = -65 * 2, high = 14 * 2, best = null;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2), angle = mid / 2;
      const speed = YY.solveSpeed(0, s.y, 1, angle, range, env);
      if (!Number.isFinite(speed) || speed > cap) {
        low = mid + 1;
        continue;
      }
      const a = angle * Math.PI / 180, horizontal = Math.cos(a) * speed;
      const velocity = {vx: horizontal * dx / range, vy: Math.sin(a) * speed, vz: horizontal * dz / range};
      const flight = pathOf(m, velocity, env);
      if (flight.netHit || flight.t < minTime || -p.side * flight.landX < .6) {
        low = mid + 1;
        continue;
      }
      high = mid - 1;
      if (Math.abs(flight.landX) <= half - .15 && (!space || Math.abs(flight.landZ) <= 2.4) && flight.t < (best?.t ?? base.t)) {
        best = {...velocity, t: flight.t};
      }
    }
    if(!best)return false;
    shot.vx=best.vx;shot.vy=best.vy;if(space)shot.vz=best.vz;shot.reason=null;return true;
  }
  const MOVE_IDS=['splitBurst'];
  function moveVector(m,p,v){
    const raw=m._skillAim3D,inp=m.inputs[p.idx];
    let x,z=0;
    if(raw){x=raw.y*p.dir;z=raw.x;}
    else if(v?.manual)x=v.x*p.dir;
    else if(Math.hypot(inp.move||0,inp.strafe||0)>.15){x=inp.move*p.dir;z=inp.strafe||0;}
    else if(m.shuttle.live&&m.shuttle.lastHitter!==p.idx&&m.pred){x=m.pred.landX-p.dir*.55-p.x;z=(m.pred.landZ??p.z??0)-(p.z||0);}
    else x=p.side*p.x<1.5?-p.dir:p.dir;
    const n=Math.hypot(x,z)||1;return{x:x/n,z:z/n};
  }
  function startMove(m,p,id,toX,toZ,T,hop=0){
    for(const sid of MOVE_IDS){const e=ent(m,p,sid);if(e)m.dropEnt(e);}
    p.dash3D=null;
    return add(m,p,id,T,{from:p.x,to:p.side*clamp(p.side*toX,C.X_NEAR,m.halfOf(p.idx)+.2),fromZ:p.z||0,toZ:clamp(toZ||0,-2.55,2.55),y0:p.y,air:!p.onGround,v0:p.vx||0,vz0:p.vz||0,endV:(m.inputs[p.idx].move||0)*p.dir*m.maxSpeed(p),endZ:(m.inputs[p.idx].strafe||0)*m.maxSpeed(p),hop});
  }
  function slide(m,p,e,v){
    const d=moveVector(m,p,v),air=!p.onGround,length=air?2.15:2.65;
    startMove(m,p,'splitBurst',p.x+d.x*length,(p.z||0)+d.z*length,air?.23:.28);
    const st=ns(p);st.slideUntil=m.time+2;st.slideDir=d.x;st.slideZ=d.z;st.spinTurn=Math.sign(d.z)||st.spinTurn||1;
    st.flowUntil=m.time+.62;st.flowKind='step';st.stepBank={t:Math.max(e.t,1),refunded:!!e.refunded};
    // Only a completed stroke can be cancelled: movement never erases a fresh hitbox.
    if(p.swing?.hit){p.swing=null;p.cooldown=0;}p.slow=0;
    if(air)p.vy=Math.max(p.vy,-.75);
    spinUp(p);e.n--;e.cool=m.time+.18;if(e.n<=0)m.dropEnt(e);
  }
  // Hermite travel preserves the entry velocity and eases into braking. No teleport.
  function travel(e,u,a,b,v,end=0){
    const h=u*u,h3=h*u;
    return{p:(2*h3-3*h+1)*a+(h3-2*h+u)*e.T*v+(-2*h3+3*h)*b+(h3-h)*e.T*end,
      v:((6*h-6*u)*a+(3*h-4*u+1)*e.T*v+(-6*h+6*u)*b+(3*h-2*u)*e.T*end)/e.T};
  }
  function pathOf(m,shot,env,ignoreNet=false){
    const s=m.shuttle;
    return m.courtMode==='3d'?YY.simulate3D({...s,...shot,netHit:ignoreNet},env,false):YY.simulate(s.x,s.y,shot.vx,shot.vy,6,false,ignoreNet,env);
  }
  // Solve a real curved flight, including diagonal net clearance. Newton's two
  // launch variables compensate sideways curvature without changing the landing lane.
  function arcAt(m,p,target,angle,env,cap=96){
    const s=m.shuttle,rad=angle*Math.PI/180,dx=target.x-s.x,dz=(target.z||0)-(s.z||0),spatial=m.courtMode==='3d';
    let speed=YY.solveSpeed(s.x,s.y,p.dir,angle,Math.abs(dx),env),yaw=Math.atan2(dz,Math.abs(dx));
    if(!Number.isFinite(speed)||speed>cap)return null;
    const at=(v,a)=>({vx:p.dir*v*Math.cos(rad)*Math.cos(a),vy:v*Math.sin(rad),...(spatial?{vz:v*Math.cos(rad)*Math.sin(a)}:{})});
    if(spatial){
      for(let i=0;i<6;i++){
        const r=pathOf(m,at(speed,yaw),env,true),ex=target.x-r.landX,ez=target.z-r.landZ;
        if(Math.hypot(ex,ez)<.025)break;
        const ds=.12,da=.012,rv=pathOf(m,at(speed+ds,yaw),env,true),ra=pathOf(m,at(speed,yaw+da),env,true);
        const xx=(rv.landX-r.landX)/ds,xz=(ra.landX-r.landX)/da,zx=(rv.landZ-r.landZ)/ds,zz=(ra.landZ-r.landZ)/da,det=xx*zz-xz*zx;
        if(Math.abs(det)<1e-6)break;
        speed=clamp(speed+clamp((ex*zz-ez*xz)/det,-8,8),1,cap);yaw=clamp(yaw+clamp((ez*xx-ex*zx)/det,-.35,.35),-1.12,1.12);
      }
    }
    const shot=at(speed,yaw),r=pathOf(m,shot,env);
    return !r.netHit&&p.dir*r.landX>.4&&p.dir*r.landX<m.halfOf(1-p.idx)-.12&&(!spatial||Math.abs(r.landZ)<2.45)&&Math.hypot(r.landX-target.x,spatial?r.landZ-target.z:0)<.3?shot:null;
  }
  function rotateShot(m,p,shot,power,setting,turn=0,flow=false){
    const env={...old.physEnv.call(m)},base=pathOf(m,shot,env),a=Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz||0))*180/Math.PI;
    const up=setting||(['clear','flatclear','lift'].includes(shot.type)?1:-1),n=clamp(power/2,0,1),depth=clamp(p.dir*base.landX+(up>0?.85+.35*n:-.85-.45*n),.85,m.halfOf(1-p.idx)-.4);
    const target={x:p.dir*depth,z:clamp(base.landZ||0,-2.1,2.1)};
    for(const strength of[1,.72]){
      const curve={dir:p.dir,lift:up*(.9+.48*n)*(flow?1.18:1)*strength,side:(m.courtMode==='3d'?(turn||Math.sign(shot.vz)||1)*(.38+.18*n)*(flow?1.25:1)*p.dir:0)*strength};
      const curved={...env,curve};
      if(flow){
        let best=null;
        for(const angle of[-22,-10,0,10,20,32,44,56]){
          const v=arcAt(m,p,target,angle,curved,88);if(!v)continue;
          const flight=pathOf(m,v,curved);
          if(flight.t>=.32&&(!best||flight.t<best.t))best={v,t:flight.t};
        }
        if(best){Object.assign(shot,best.v,{reason:null});return curve;}
      }
      for(const delta of[up>0?-14:-10,up>0?-3:2,up>0?8:14]){
        const v=arcAt(m,p,target,clamp(a+delta-(flow?7:0),-32,72),curved,Math.min(flow?88:78,Math.max(28,Math.hypot(shot.vx,shot.vy,shot.vz||0)*(flow?1.45:1.18))));
        if(v){Object.assign(shot,v,{reason:null});return curve;}
      }
    }
    return null;
  }
  // 逐晨：手动接球当拍借力；折纸改变空气阻力与升力，沿同一物理轨迹飞行。
  const OFFICE=YY.OFFICE_FLIGHT=Object.freeze({pressure:1,return:2,dart:4,glide:8});
  function pressureAt(m,p,ctx){
    if(!m.hasPassive(p,'gongxiu')||!filmReturn(m,p,ctx))return null;
    const v=Math.hypot(m.shuttle.vx,m.shuttle.vy,m.shuttle.vz||0);
    return {speed:v,power:clamp((v-5)/22,0,1)};
  }
  function dispatchShot(m,p,shot,base,env,pressure,back,dart,glide){
    const s=m.shuttle,soft=!!NET_ZONE[shot.type],attack=!!ATTACK[shot.type]&&shot.type!=='flatclear';
    const valid=legalEditPath(m,p.dir,base),family=soft?'short':attack?'attack':'deep';
    let depth=valid?p.dir*base.landX:(shot.direction3D?.x??(soft?1.4:attack?3.7:5.6));
    if(soft&&back)depth-=.4+.22*pressure.power;
    if(glide)depth+=soft?-.35:attack?-.35:.45;
    depth=clamp(depth,soft?(glide?.85:.62):attack?1.12:2.7,m.halfOf(1-p.idx)-(glide?.20:.32));
    const target={x:p.dir*depth,z:clamp(shot.direction3D?.z??base.landZ??s.z??0,-2.4,2.4)};
    const paper=dart||glide?{dir:p.dir,dart:!!dart,glide:!!glide,foldAt:Math.max(.28,depth*(soft?.34:attack?.43:.62))}:null;
    const air=paper?{...env,paper}:env;
    const original=Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz||0))*180/Math.PI;
    let angles,cap=88;
    if(attack){
      const seed=Math.hypot(shot.vx,shot.vy,shot.vz||0);
      cap=Math.min(104,seed*(1.08+.18*pressure.power+(back?.24:0)+(dart?.14:0))+(back?Math.max(0,pressure.speed-seed)*.16:0));
      angles=[1,.87].map(r=>YY.solveAngle(s.x,s.y,p.dir,cap*r,Math.abs(target.x-s.x),-68,38,air));
      angles.push(original,original+12,original+25,30,45);
    }else{
      const flatten=soft?(back?7:0):(dart?23:6)+(back?5:0)+(glide?5:0);
      const a=clamp(original-flatten,soft?-22:dart&&m.courtMode==='3d'?2:12,68);
      angles=[a,a+8,a+17,a+29,65];
    }
    for(const a of angles){
      const v=arcAt(m,p,target,clamp(a,-68,74),air,cap*1.06);
      if(v){Object.assign(shot,v,{reason:null});return {paper,family};}
    }
    return null;
  }
  function officeShot(m,p,shot,ctx){
    const s=m.shuttle,pressure=pressureAt(m,p,ctx);if(!pressure)return;
    ctx.pressureReturn=true;ctx.pressurePower=pressure.power;
    const back=ent(m,p,'tongqin'),dart=ent(m,p,'gongwei'),glide=ent(m,p,'jiaban');
    const baseAir=old.physEnv.call(m),env=m.courtMode==='3d'?YY.aero3D(baseAir):baseAir,base=pathOf(m,shot,env);
    const solution=dispatchShot(m,p,shot,base,env,pressure,back,dart,glide);
    if(!solution)return;
    const bits=OFFICE.pressure|(back?OFFICE.return:0)|(dart?OFFICE.dart:0)|(glide?OFFICE.glide:0);
    ctx.office=bits;ctx.officePaper=solution.paper;ctx.newcomerSolved=true;
    ctx.skill=glide?'jiaban':dart?'gongwei':back?'tongqin':'gongxiu';
    ctx.big=!!(bits&~OFFICE.pressure);
    for(const e of [back,dart,glide])if(e&&--e.n<=0)m.dropEnt(e);
    if(back)add(m,p,'returnSeal',.55,{power:pressure.power,combo:!!(dart||glide)});
    if(dart||glide)m.addEnt('officeFold',p.idx,s.x,s.y,.48,{z:s.z||0,dir:p.dir,dart:!!dart,glide:!!glide,power:pressure.power});
  }
  // 老南：慢镜、复映、快进共享取景状态，但飞行始终使用原有碰撞与轨迹。
  const { lens:LENS,replay:REPLAY,cut:CUT }=YY.FILM_EDIT=Object.freeze({lens:1,replay:2,cut:4});
  const LENS_RATE=.54, LENS_TIME=1.45, CUT_LEAD=.14, CUT_RAMP=.12;
  const lensRate=m=>m.courtMode==='3d'?LENS_RATE:.62;
  const editFamily=type=>NET_ZONE[type]?'short':ATTACK[type]&&type!=='flatclear'&&type!=='push'?'attack':'deep';
  const editAngle={clear:44,flatclear:16,lift:56,push:22,drop:6,slice:2,net:32,tumble:30,block:34,smash:-20,halfsmash:-10,drive:4,kill:-18};
  function freeEditBall(m){
    const s=m.shuttle;
    return m.skillsOn&&m.phase==='rally'&&s.live&&!s.held&&!s.ctl&&!s.bun&&!s.netHit;
  }
  function activeLens(m,p){
    if(!freeEditBall(m))return null;
    return m.ents.find(e=>e.sid==='sanbu'&&e.active&&e.hit===m.hitCount&&e.until>m.time&&e.t>0&&(!p||e.o===p.idx));
  }
  function clearLens(m,e){
    e.active=false;delete e.until;
    if(!e.n)m.dropEnt(e);
  }
  function legalEditPath(m,side,path){
    const depth=side*path.landX;
    return !path.netHit&&depth>.2&&depth<=m.halfOf(side<0?0:1)+C.LINE_TOL&&
      (m.courtMode!=='3d'||Math.abs(path.landZ)<=2.59+C.LINE_TOL);
  }
  function takeLens(m,p,e){
    const s=m.shuttle;
    if(!freeEditBall(m)||!e.n||e.active||e.hit===m.hitCount||m.courtMode!=='3d'&&ns(p).lensHit===m.hitCount||s.lastHitter===p.idx||s.lastHitter<0||
        s.selfToss===p.idx||s.x*p.side< -1.35||(!s.crossedNet&&s.vx*p.side<=0))return;
    const route=m.pred&& (m.courtMode!=='3d'||m.pred.landZ!=null)?m.pred:pathOf(m,s,m.physEnv());
    if(!legalEditPath(m,p.side,route))return;
    e.active=true;e.hit=m.hitCount;e.n--;e.until=m.time+Math.min(e.t,m.courtMode==='3d'?LENS_TIME:1.25);
    if(m.courtMode!=='3d')ns(p).lensHit=m.hitCount;
    p.replan=true;
    m.proc(p,'sanbu','慢镜取景');
  }
  function editMode(m,v){
    const aim=m._skillAim3D?.y??(v?.manual?(Math.abs(v.x)>.27?v.x:v.y):0);
    return Math.abs(aim)>.27?Math.sign(aim):0;
  }
  function filmReturn(m,p,ctx){
    const s=m.shuttle;
    return s.live&&!s.held&&!s.ctl&&!s.bun&&!s.netHit&&s.crossedNet&&s.lastHitter>=0&&s.lastHitter!==p.idx&&s.selfToss!==p.idx&&
      !ctx.serve&&!ctx.device&&!ctx.ownSide&&!m.cloneHitting;
  }
  function replayShot(m,p,shot,e,slow,env,base){
    const s=m.shuttle, family=editFamily(shot.type), original=Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz||0))*180/Math.PI;
    const nominal=editAngle[shot.type]??35,clip=ns(p).film?.[family];
    const profile=clip?clamp((clip.angle-nominal)*.5,-10,10):0;
    const depth=legalEditPath(m,p.dir,base)?p.dir*base.landX:(shot.direction3D?.x??(family==='short'?1.6:family==='attack'?3.8:5.6));
    const z=clamp(shot.direction3D?.z??base.landZ??s.z??0,-2.42,2.42);
    const direction=e.mode||(family==='short'?-1:1);
    const shift=direction*((family==='short'?.94:1.22)+(slow?.32:0));
    const min=family==='short'?.65:family==='attack'?1.08:2.65, max=Math.max(min,m.halfOf(1-p.idx)-.20);
    for(const weight of [1,.54]){
      const target={x:p.dir*clamp(depth+shift*weight,min,max),z};
      if(family==='attack'){
        const seed=Math.hypot(shot.vx,shot.vy,shot.vz||0),recorded=clip?clamp((clip.speed-seed)*.15,-1.2,2.2):0;
        const distance=Math.hypot(target.x-s.x,z-(s.z||0));
        const cap=clamp(seed*(slow?1.22:1.13)+recorded,seed,Math.max(seed,92));
        for(const ratio of [1,.89]){
          const a=YY.solveAngle(0,s.y,1,cap*ratio,distance,-66,25,env);
          const v=arcAt(m,p,target,a,env,cap*1.07);
          if(v){Object.assign(shot,v);return true;}
        }
      }else{
        const aim=clamp(original+profile+(family==='deep'?-7:direction>0?-5:0),-16,68);
        for(const a of [aim,aim+9,aim+19,nominal+17]){
          const v=arcAt(m,p,target,clamp(a,-18,74),env,86);
          if(v){Object.assign(shot,v);return true;}
        }
      }
    }
    return false;
  }
  function playEdit(m,p,shot,ctx){
    if(!m.hasPassive(p,'lvyue')||!filmReturn(m,p,ctx))return;
    ctx.filmReturn=true;
    const slow=activeLens(m,p), replay=ent(m,p,'yipai'), fast=ent(m,p,'jingmo');
    let edit=slow?LENS:0;
    const baseAir=old.physEnv.call(m), env=m.courtMode==='3d'?YY.aero3D(baseAir):baseAir;
    let path;
    if(replay){
      const base=pathOf(m,shot,env);
      if(legalEditPath(m,p.dir,base)){
        ctx.filmSeed={angle:Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz||0))*180/Math.PI,speed:Math.hypot(shot.vx,shot.vy,shot.vz||0)};
      }
      if(replayShot(m,p,shot,replay,!!slow,env,base)){
        ctx.newcomerSolved=true;edit|=REPLAY;
        if(--replay.n<=0)m.dropEnt(replay);
      }else path=base;
    }
    if(fast){
      path??=pathOf(m,shot,env);
      if(legalEditPath(m,p.dir,path)){
        edit|=CUT;
        // High contact attacks already fly quickly. Give slower placement shots a larger cut.
        const pace=m.courtMode==='3d'?YY.COURT3D.flightPace:1;
        const attack=editFamily(shot.type)==='attack',shortTime=path.t/pace<.45;
        ctx.editSpeed=(attack?(shortTime?1.36:1.52):1.72)+(slow?.13:(edit&REPLAY)?.10:0);
        if(--fast.n<=0)m.dropEnt(fast);
      }
    }
    ctx.edit=edit;
    if(edit){
      ctx.skill=edit&REPLAY?'yipai':edit&CUT?'jingmo':'sanbu';
      ctx.big=!!(edit&(edit-1));
    }
  }
  function archiveEdit(m,p,shot,ctx){
    if(!ctx.filmReturn)return;
    const s=m.shuttle,path=m.courtMode==='3d'&&m.pred?.landZ==null?pathOf(m,shot,m.physEnv()):m.pred;
    if(!path||!legalEditPath(m,p.dir,path))return;
    const st=ns(p),family=editFamily(shot.type);
    const oldFrames=st.frames||0,oldRefunds=st.filmRefunds||0;
    if(!(ctx.edit&REPLAY)){
      const speed=Math.hypot(s.vx,s.vy,s.vz||0),angle=Math.atan2(s.vy,Math.hypot(s.vx,s.vz||0))*180/Math.PI;
      (st.film??={})[family]={angle,speed};
    }else if(ctx.filmSeed)(st.film??={})[family]=ctx.filmSeed;
    if(ctx.edit&&st.frames>0&&(st.filmRefunds||0)<3){
      st.frames--;st.filmRefunds=(st.filmRefunds||0)+1;m.gainEnergy(p,5);p.stamina=Math.min(C.STAM_MAX,p.stamina+4);
      st.filmFlash=m.time+.38;
    }
    if(st.lastFilm!==family)st.frames=Math.min(2,(st.frames||0)+1);
    st.lastFilm=family;
    if((st.frames||0)!==oldFrames||(st.filmRefunds||0)!==oldRefunds)m.passiveCue(p);
  }
  // A cut ramps on the same physical path. The primitive gives the exact
  // average scale per physics tick, and the inverse below also drives AI/hints.
  const cutAge=(f,at)=>at-f.cutAt-CUT_LEAD;
  function cutRate(f,at){
    return f?.fast>1?1+(f.fast-1)*clamp(cutAge(f,at)/CUT_RAMP,0,1):1;
  }
  function cutIntegral(f,at){
    const u=Math.max(0,cutAge(f,at));
    return (f.fast-1)*(u<CUT_RAMP?u*u/(2*CUT_RAMP):u-CUT_RAMP/2);
  }
  YY.editCutRate=cutRate;
  function filmRealT(m,tau,pace){
    if(!freeEditBall(m))return null;
    const s=m.shuttle,f=s.nf?.fast>1?s.nf:null,lens=activeLens(m);
    if(!lens&&!f)return null;
    if(!(tau>0))return 0;
    const slow=Math.max(0,lens?lens.until-m.time:0);
    const rush=Math.max(0,s.rush||0),legacy=s.lastHitter!==m.slowFor?Math.max(0,m.slowT):0;
    const edges=[slow,rush,legacy];
    if(f)edges.push(f.cutAt+CUT_LEAD-m.time,f.cutAt+CUT_LEAD+CUT_RAMP-m.time);
    let t=0;
    for(const end of edges.filter(x=>x>0).sort((a,b)=>a-b).concat(Infinity)){
      if(end===t)continue;
      const base=pace*(t<rush?RUSH_SCALE:t<legacy?SLOW_SCALE:1);
      const rate=base*(t<slow?lensRate(m):cutRate(f,m.time+t));
      const length=end-t;
      if(!Number.isFinite(length))return t+tau/rate;
      const slope=t<slow?0:(base*cutRate(f,m.time+end)-rate)/length;
      const covered=length*(rate+slope*length/2);
      if(tau<=covered)return t+2*tau/(rate+Math.sqrt(Math.max(0,rate*rate+2*slope*tau)));
      tau-=covered;t=end;
    }
    return t;
  }
  // 同一落区求解不同发射角和旋转；不偷换玩家选择的击球类别。
  function shape(m,p,shot,delta,spin=0,depthGain=0,record=null){
    const s=m.shuttle,env={...old.physEnv.call(m)};delete env.spin;
    const seed=record?{vx:record.vx*p.dir,vy:record.vy}:shot;
    const initial=YY.simulate(s.x,s.y,seed.vx,seed.vy,6,false,false,env);
    const depth=clamp(-p.side*initial.landX+depthGain,1.1,m.halfOf(1-p.idx)-.45);
    const a0=clamp(Math.atan2(seed.vy,Math.abs(seed.vx))*180/Math.PI+delta,-18,72);
    const target=-p.side*depth,dist=Math.abs(target-s.x),curved={...env,spin};
    for(const a of [a0,Math.max(18,a0),Math.max(36,a0)]){
      const speed=YY.solveSpeed(s.x,s.y,p.dir,a,dist,curved);if(!Number.isFinite(speed)||speed>92)continue;
      const rad=a*Math.PI/180,vx=p.dir*speed*Math.cos(rad),vy=speed*Math.sin(rad),pr=YY.simulate(s.x,s.y,vx,vy,6,false,false,curved);
      if(!pr.netHit&&-p.side*pr.landX>.5&&Math.abs(pr.landX)<m.halfOf(1-p.idx)-.1){shot.vx=vx;shot.vy=vy;shot.reason=null;return spin;}
    }
    return 0;
  }
  Object.assign(Match.prototype,{
    newcomerEnt(p,id){return ent(this,p,id);},
    useSkill(p,slot=0,pr){
      if(this.skillsOn&&YY.skillPrepared(this,p,p.kit?.act[slot])&&!YY.skillRecastReady(this,p,p.kit?.act[slot]))return false;
      return old.useSkill.call(this,p,slot,pr);
    },
    castCheck(p,id){
      if(!N_IDS.has(id))return old.castCheck.call(this,p,id);
      if(this.phase!=='rally'&&!YY.skillPlacementOpen(this,id))return '发球后才能用';
      if(ent(this,p,id))return '技能已经准备好';
      if(id==='yimo'&&p.buff.wingRest>0)return '收翼恢复中';
      if(id==='jieli_jump'&&!p.onGround&&p.cnt.nv?.airTurn)return '这一跳已转体，落地后再起势';
      if(['dianbu','jieli_jump'].includes(id)&&(p.buff.prone>0||p.buff.slip>0||this.mods(p).fix||this.mods(p).noSwing))return '恢复站姿后再连招';
      if(['yimo','jieli_jump'].includes(id)&&this.mods(p).noJump)return '当前不能起跳';
      if(['yimo','jieli_jump'].includes(id)&&this.shuttle.ctl?.o===p.idx)return '先打出手里的球';
      return null;
    },
    cast(p,id,aim=0,v){
      if(!N_IDS.has(id))return old.cast.call(this,p,id,aim,v);
      v=v||YY.skillVector(id,aim);
      const e=add(this,p,id,id==='dianbu'?6:id==='yimo'?3.2:id==='jibei'?12:id==='jieli_jump'?3.5:8,{mode:mode(v)});
      if(id==='jibei'){Object.assign(e,this.skillTarget(p,id,v),{height:0,raised:true});}
      if(id==='weichui'){e.n=2;e.t=e.T=8;if(this.courtMode!=='3d')e.mode=editMode(this,v);}
      if(id==='yimo'){
        const pad=ent(this,p,'jibei'),boost=onFossil(this,p,pad)&&pad.raised&&ns(p).platform===pad.id&&p.onGround&&pad.height>0;
        e.n=boost?3:2;e.boost=boost;e.targetY=clamp(p.y+.5,.55,2.1);if(boost)e.t=e.T=4.2;p.buff.wingRest=e.t+1.6;
        p.onGround=false;p.land=0;p.vy=4.8;p.y=Math.max(.04,p.y);p.replan=true;
        ns(p).platform=0;this.addEnt('newskill',p.idx,p.x,p.y,.6,{sid:'wingBurst',boost});
      }
      if(id==='dianbu'){e.n=2;slide(this,p,e,v);}
      if(id==='bianpai'){e.mode=editMode(this,v);e.n=2;e.t=e.T=10;e.turn=Math.sign(this._skillAim3D?.x)||ns(p).spinTurn||1;}
      if(id==='jieli_jump'){
        const air=!p.onGround;p.land=0;
        if(air){p.vy=Math.max(p.vy,3.6);this.spend(p,5);}
        else old.handlePress.call(this,p,{btn:'jump'});
        if(!p.onGround){p.vy*=air?1:1.28;spinUp(p);e.hang=0;e.dived=false;ns(p).airTurn=true;const burst=ent(this,p,'splitBurst');
          if(burst||ns(p).slideUntil>this.time){p.vx=(ns(p).slideDir||p.dir)*6.5;p.vz=(ns(p).slideZ||0)*6.5;e.driftX=p.vx;e.driftZ=p.vz;ns(p).slideUntil=0;if(burst)this.dropEnt(burst);}
        }
      }
      if(['tongqin','gongwei','jiaban'].includes(id)){e.n=2;e.t=e.T=12;}
      if(id==='sanbu'){e.n=2;e.t=e.T=9;takeLens(this,p,e);}
      if(id==='yipai'){e.n=2;e.mode=editMode(this,v);}
      if(id==='jingmo')e.n=2;
      if(['dianbu','bianpai','tongqin','gongwei','jieli_jump','jiaban','sanbu','yipai','jingmo'].includes(id))p.skillCd=Math.min(p.skillCd,.12);
      this.proc(p,id,YY.SKILLS[id].name+' · 就绪');
    },
    recast(p,id,aim,v){
      if(!N_IDS.has(id))return old.recast.call(this,p,id,aim,v);
      const e=ent(this,p,id);if(!e)return false;
      if(this.phase!=='rally')return true; // 分间与发球准备只保留，禁止触发移动或升降。
      v=v||YY.skillVector(id,aim);
      if(id==='yimo'){this.dropEnt(e);p.buff.wingRest=1.6;p.vy=-2;return true;}
      if(id==='jibei'){e.raised=!e.raised;this.proc(p,id,e.raised?'高台升起':'降台接低球');return true;}
      if(id==='yipai'){e.mode=editMode(this,v)||(e.mode<0?1:-1);this.proc(p,id,e.mode<0?'复映 · 切近':'复映 · 切深');return true;}
      if(id==='bianpai'){e.mode=editMode(this,v)||(e.mode>0?-1:1);e.turn=Math.sign(this._skillAim3D?.x)||e.turn;this.proc(p,id,e.mode>0?'燕尾 · 漂长':'燕尾 · 急坠');return true;}
      if(id==='dianbu'){
        if(this.mods(p).fix||this.mods(p).noSwing||p.buff.slip>0||ent(this,p,'splitBurst')||this.time<e.cool){return false;}
        slide(this,p,e,v);return true;
      }
      if(id==='jieli_jump'){
        if(p.onGround||e.dived||e.age<.16||this.mods(p).fix||this.mods(p).noSwing)return false;
        const d=moveVector(this,p,v);e.dived=true;e.hang=1;e.driftX=d.x*7.8;e.driftZ=d.z*7.8;p.vy=-4.2;
        const burst=ent(this,p,'splitBurst');if(burst)this.dropEnt(burst);
        ns(p).flowUntil=this.time+.5;ns(p).flowKind='dive';spinUp(p);this.proc(p,id,'折翼俯冲 · 手动抢拍');return true;
      }
      return false;
    },
    mods(p){const M=old.mods.call(this,p);if(!this.skillsOn||this.phase!=='rally')return M;
      if(!this.ents?.length)return M;
      if(ent(this,p,'yimo')){M.noJump=1;M.move*=1.30;M.accel*=1.65;M.reach*=1.20;M.timing*=1.15;}
      if(ent(this,p,'weichui')){M.reach*=1.18;M.timing*=1.12;}
      const pad=ent(this,p,'jibei');if(onFossil(this,p,pad)&&ns(p).platform===pad.id){M.reach*=1.12;M.timing*=1.18;}
      if(ent(this,p,'jieli_jump')){M.reach*=1.28;M.timing*=1.16;}
      if(this.hasPassive(p,'lvyue')&&activeLens(this,p)){M.move*=1.16;M.accel*=1.26;M.reach*=1.19;}
      if(this.hasPassive(p,'gongxiu')&&ent(this,p,'tongqin')){M.reach*=this.courtMode==='3d'?1.25:1.18;M.timing*=this.courtMode==='3d'?1.3:1.2;}
      if(MOVE_IDS.some(id=>ent(this,p,id))){M.reach*=1.12;M.timing*=1.12;}
      return M;
    },
    updatePlayer(p,dt){
      const from={x:p.x,y:p.y,z:p.z||0};old.updatePlayer.call(this,p,dt);
      if(this.courtMode!=='3d')this.newcomerMove(p,dt,from);
    },
    newcomerMove(p,dt,from){
      if(!this.skillsOn||this.phase!=='rally')return;
      const before=from.x,beforeY=from.y,st=ns(p),movement=MOVE_IDS.map(id=>ent(this,p,id)).find(Boolean);
      if(st.fossilRecoil>0)st.fossilRecoil=Math.max(0,st.fossilRecoil-dt);
      if(movement){
        const u=clamp((movement.age+dt)/movement.T,0,1),x=travel(movement,u,movement.from,movement.to,movement.v0,movement.endV),z=travel(movement,u,movement.fromZ,movement.toZ,movement.vz0,movement.endZ);
        p.x=x.p;p.vx=x.v;if(this.courtMode==='3d'){p.z=z.p;p.vz=z.v;}
        if(!movement.air){const lift=travel(movement,u,movement.y0,0,0);
          p.y=Math.max(0,lift.p+movement.hop*Math.sin(Math.PI*u)**2);p.vy=p.y>0?lift.v+movement.hop*Math.PI*Math.sin(2*Math.PI*u)/movement.T:0;p.onGround=p.y<.025;p.land=0;
        }
        st.movePose={kind:movement.sid,w:Math.sin(Math.PI*u),dir:Math.sign(movement.to-movement.from)*p.dir};
        if(u>=1){if(!movement.air){p.y=0;p.vy=0;p.onGround=true;}this.dropEnt(movement);
        }
      }else if(st.movePose){st.movePose.w*=Math.exp(-22*dt);if(st.movePose.w<.01)delete st.movePose;}
      p.x=this.playerSide(p)*clamp(this.playerSide(p)*p.x,C.X_NEAR,Math.min(C.X_FAR,this.halfOf(p.idx)+.6));
      const glide=ent(this,p,'yimo'),pad=ent(this,p,'jibei'),st0=ns(p);
      const height=fossilHeight(pad),near=onFossil(this,p,pad);
      if(glide){
        const s=this.shuttle,incoming=s.live&&!s.held&&!s.netHit&&s.lastHitter!==p.idx&&p.side*s.x>-.5;
        const striking = p.swing?.btn === 'smash' && !p.swing.hit && p.swing.t <= C.SW_W1;
        const holdHeight = incoming && striking && YY.atWingSmashHeight(beforeY, s.y);
        if (incoming && !holdHeight) {
          const elapsed = this.time - (this.pred?.t0 ?? this.time);
          const pt = this.pred?.pts?.find(q => q.t >= elapsed + .18 && p.side * q.x > .15);
          glide.targetY = clamp((pt?.y ?? s.y) - C.SHOULDER - .25, .12, 2.1);
        }
        const delta = holdHeight ? 0 : clamp((glide.targetY ?? 1) - beforeY, -3.8*dt, 3.5*dt);
        p.y=clamp(beforeY+delta,.04,2.1);p.vy=delta/dt;p.onGround=false;p.land=0;
        const steering=this.courtMode==='3d'?1:this.mods(p).sideMove;
        const mv=clamp(this.inputs[p.idx].move||0,-1,1),vx=mv*steering*p.dir*this.maxSpeed(p);
        p.vx=YY.lerp(p.vx,vx,1-Math.exp(-16*dt));p.x=p.side*clamp(p.side*(before+p.vx*dt),C.X_NEAR,this.halfOf(p.idx)+.3);
        st0.platform=0;
      }else if(near&&(p.onGround||st0.platform===pad.id||p.vy<=0&&beforeY>=height&&p.y<=height)){
        p.y=height;p.vy=0;p.onGround=true;p.land=0;st0.platform=pad.id;
      }else if(st0.platform){st0.platform=0;p.onGround=false;p.vy=Math.min(0,p.vy);}
      const roll=ent(this,p,'jieli_jump');if(roll){
        st.turnPose=Math.sin(Math.PI*clamp(roll.age/1.15,0,1));
        st.turnAngle=Math.PI*2*clamp(roll.age/.78,0,1);
        if(p.onGround&&roll.age>.2){this.dropEnt(roll);delete st.turnPose;delete st.turnAngle;}
        else{if(p.vy<0&&roll.hang<.42){p.vy=Math.max(p.vy,-.65);roll.hang+=dt;}
          if(roll.driftX!=null&&!movement){const mix=1-Math.exp(-3*dt);roll.driftX=YY.lerp(roll.driftX,(this.inputs[p.idx].move||0)*(this.courtMode==='3d'?1:this.mods(p).sideMove)*p.dir*this.maxSpeed(p),mix);p.x=before+roll.driftX*dt;p.vx=roll.driftX;
            if(this.courtMode==='3d'){roll.driftZ=YY.lerp(roll.driftZ,(this.inputs[p.idx].strafe||0)*this.mods(p).sideMove*this.maxSpeed(p),mix);p.z=clamp(from.z+roll.driftZ*dt,-2.65,2.65);p.vz=roll.driftZ;}}
        }
      }else {delete st.turnPose;delete st.turnAngle;}
      if(p.onGround&&!roll)st.airTurn=false;
      p.x=this.playerSide(p)*clamp(this.playerSide(p)*p.x,C.X_NEAR,Math.min(C.X_FAR,this.halfOf(p.idx)+.6));
      const dx=Math.hypot(p.x-before,this.courtMode==='3d'?p.z-from.z:0);
      if(this.hasPassive(p,'dingzhou')&&st.travelUntil>this.time){st.travel=(st.travel||0)+dx;if(st.travel>=1.15){spinUp(p);st.travelUntil=0;if((st.recoveries||0)<3){st.recoveries=(st.recoveries||0)+1;p.stamina=Math.min(C.STAM_MAX,p.stamina+4);}}}
      for(const e of this.ents)if(e.k==='newskill'&&e.o===p.idx&&e.sid!=='jibei'){e.x=p.x;e.y=p.y;}
    },
    handlePress(p,pr){
      const ground=p.onGround,platform=ns(p).platform;
      if(pr.btn==='jump'&&ground){const moving=MOVE_IDS.map(id=>ent(this,p,id)).find(Boolean);if(moving)this.dropEnt(moving);}
      old.handlePress.call(this,p,pr);
      if(this.skillsOn&&pr.btn==='jump'&&ground&&!p.onGround&&platform){p.vy*=1.2;ns(p).platform=0;ns(p).fossilAir=this.time+3;add(this,p,'fossilFx',.5);}
    },
    beginSwing(p,...args){return old.beginSwing.call(this,p,...args);},
    skHitQ(p,q,ctx){
      q=old.skHitQ.call(this,p,q,ctx);if(!this.skillsOn)return q;
      if(this.hasPassive(p,'dingzhou'))ctx.miaoQuality=q;
      if(ent(this,p,'yimo'))q=Math.max(q,.82);
      const pad=ent(this,p,'jibei');if(onFossil(this,p,pad)&&ns(p).platform===pad.id)q=Math.max(q,.88);
      if(ent(this,p,'weichui'))q=Math.max(q,this.courtMode==='3d'?.86:.92);
      if(this.hasPassive(p,'lvyue')&&activeLens(this,p)&&filmReturn(this,p,ctx))return Math.max(q,.83);
      const pressure=pressureAt(this,p,ctx);if(pressure)return Math.max(q,ent(this,p,'tongqin')?(this.courtMode==='3d'?.95:.90):.72+.14*pressure.power);
      return q;
    },
    doHit(p,...args){this.shuttle.nf=null;return old.doHit.call(this,p,...args);},
    skShot(p,shot,ctx){
      old.skShot.call(this,p,shot,ctx);if(!this.skillsOn||ctx.serve||ctx.device||ctx.ownSide)return;
      const st=ns(p),tail=!this.cloneHitting&&ent(this,p,'weichui'),curve=ent(this,p,'bianpai');
      const originalShot={...shot};let sp=0,rotation=null;const wing=ent(this,p,'yimo');
      const sideTail=tail&&this.courtMode!=='3d';
      if(tail){
        const charge=clamp(tail.age/.6,.25,1),s=this.shuttle;
        const up=tail.mode||(['clear','lift'].includes(shot.type)||sideTail&&shot.type==='flatclear'?1:-1);
        if(sideTail){
          const env=this.physEnv(),half=this.halfOf(1-p.idx);
          if(up>0){
            const v=sideReturn(this,p,env,half-.24,0);
            if(v)Object.assign(shot,v,{reason:null});
          }else if(FAST_IN[shot.type]||tail.mode<0){
            const base=pathOf(this,shot,env);
            // 半高球多借一段纵深，避免一味加速压低导致擦网。
            const depth=clamp(p.dir*base.landX,s.y<2.55?half-.7:2.2,half-.3);
            const speed=clamp(Math.hypot(shot.vx,shot.vy)*1.45,32,52);
            const v=sideReturn(this,p,env,depth,speed,.235);
            if(v&&(tail.mode<0||base.netHit||pathOf(this,v,env).t<base.t)){
              Object.assign(shot,v,{reason:null});
              ctx.boboDive=v.vy<0;
            }
          }else sp=shape(this,p,shot,-10*charge,0,-.15);
          const previous=ent(this,p,'tailFx');
          if(previous)this.dropEnt(previous);
          add(this,p,'tailFx',.42,{up,hx:s.x,hy:s.y,last:tail.n===1});
        }else{
          sp=shape(this,p,shot,up*(s.y>2.6?14:10)*charge,0,up>0?.25:-.15);
          add(this,p,'tailFx',.65,{charge,dx:1,dy:up*.6});
        }
        ctx.skill='weichui';ctx.big=1;
        if(--tail.n<=0)this.dropEnt(tail);
      }
      const pad=ent(this,p,'jibei'),highPlatform=pad?.raised&&st.platform===pad.id&&onFossil(this,p,pad);
      if(!sideTail&&(wing||tail||highPlatform)&&boboDive(this,p,shot,!!tail,originalShot)){ctx.skill=tail?'weichui':wing?'yimo':'jibei';ctx.big=1;ctx.boboDive=true;add(this,p,'diveFx',.65,{tail:!!tail});}
      else if(!sideTail&&tail&&this.shuttle.y>=2.6&&FAST_IN[originalShot.type]){Object.assign(shot,originalShot);sp=0;} // 没有更快的安全俯冲轨迹时，保留玩家原本的进攻。
      if(curve||(st.spin||0)>0){
        const n=st.spin||0,setting=curve?.mode||0;
        const roll=ent(this,p,'jieli_jump'),timed=st.flowUntil>this.time||roll&&!p.onGround&&Math.abs(p.vy)<1.2;
        const manual=this.shuttle.lastHitter===1-p.idx&&this.shuttle.selfToss!==p.idx&&!this.cloneHitting;
        const flow=this.hasPassive(p,'dingzhou')&&manual&&(ctx.miaoQuality||0)>=.82&&n>=2&&(timed||n>=3);
        rotation=rotateShot(this,p,shot,curve?n:n*.65,setting,curve?.turn||st.spinTurn,flow);
        if(rotation){ctx.newcomerSolved=true;sp=rotation.lift*p.dir;ctx.skill=curve?'bianpai':'dingzhou';ctx.big=flow;ctx.miaoFlow=flow;ctx.miaoSpin=n;
          st.spin=0;if(curve&&--curve.n<=0)this.dropEnt(curve);add(this,p,'curveFx',.65,{mode:Math.sign(rotation.lift),power:n,flow});}
      }
      officeShot(this,p,shot,ctx);
      playEdit(this,p,shot,ctx);
      if((tail||wing||highPlatform)&&!this.cloneHitting){
        st.fossilRecoil=.24;
        const s=this.shuttle;
        this.addEnt('fossilImpact',p.idx,s.x,s.y,.32,{z:s.z||0,dx:shot.vx,dy:shot.vy,dz:shot.vz||0,tail:!!tail});
      }
      if(sp||rotation||tail||ctx.boboDive||ctx.edit||ctx.office)ctx.nFlight={spin:sp,curve:rotation,
        fast:ctx.editSpeed||1,owner:p.idx,dive:ctx.boboDive?(tail?2:1):0,
        ...(ctx.miaoFlow?{swallow:true}:{}),
        ...(ctx.edit?{edit:ctx.edit,cutAt:this.time}:{}),
        ...(ctx.office?{office:ctx.office,power:ctx.pressurePower,paper:ctx.officePaper}:{}),
      };
    },
    skAfterHit(p,shot,q,ctx){
      for(const e of this.ents.slice())if(e.sid==='sanbu'&&e.active)clearLens(this,e);
      this.shuttle.nf=null;old.skAfterHit.call(this,p,shot,q,ctx);if(!this.skillsOn||ctx.serve)return;
      // Any return ends the preceding flight's optical modifiers, including devices.
      if(ctx.nFlight){this.shuttle.nf={...ctx.nFlight};this.rePred();}
      if(ctx.device||ctx.ownSide||['zipao','meida','huiguo'].includes(ctx.skill))return;
      if(ctx.pressureReturn){
        const state=ns(p);state.pressure=ctx.pressurePower;state.dispatchAt=this.time;state.dispatchBits=ctx.office||OFFICE.pressure;
        if(p.swing)p.swing.dur=Math.max(p.swing.t+.085,p.swing.dur*.70);
        p.slow*=.78;
        if((state.pressureRest||0)<6){state.pressureRest=(state.pressureRest||0)+1;p.stamina=Math.min(C.STAM_MAX,p.stamina+2);}
      }
      const st=ns(p),wing=ent(this,p,'yimo');if(wing&&!this.cloneHitting&&ctx.manualReturn!==false){wing.n--;add(this,p,'wingBurst',.45,{boost:wing.boost});if(wing.n<=0){this.dropEnt(wing);p.buff.wingRest=1.6;p.vy=-1;this.proc(p,'yimo','猎航结束');}else this.proc(p,'yimo','猎航余 '+wing.n+' 拍');}
      if(ctx.miaoFlow){
        if(p.swing)p.swing.dur=p.swing.t+Math.max(.055,(p.swing.dur-p.swing.t)*.45);p.slow=0;
        st.flowFx=.7;st.flowUntil=0;
        if((st.flowRewards||0)<3){st.flowRewards=(st.flowRewards||0)+1;this.gainEnergy(p,6);p.stamina=Math.min(C.STAM_MAX,p.stamina+6);}
        const step=ent(this,p,'dianbu'),bank=st.stepBank;
        if(bank&&!bank.refunded){
          const next=step||add(this,p,'dianbu',Math.min(6,bank.t),{n:0,mode:0});next.n=Math.min(2,next.n+1);next.refunded=true;next.cool=this.time+.12;bank.refunded=true;
        }
        this.proc(p,'dingzhou','流转！ · 追击快收');
      }
      if(this.hasPassive(p,'shihua')&&ctx.manualReturn!==false&&(st.fossilCount||0)<2){const band=this.shuttle.y<1.3?0:this.shuttle.y<2.8?1:2;st.samples=(st.samples||0)|(1<<band);if(st.samples===7){st.samples=0;st.fossilCount=(st.fossilCount||0)+1;this.gainEnergy(p,8);p.stamina=Math.min(C.STAM_MAX,p.stamina+10);this.proc(p,'shihua','三层采样 +8 能量 / +10 体力');}}
      if(this.hasPassive(p,'dingzhou')){st.travelUntil=this.time+8;st.travel=0;}
      archiveEdit(this,p,shot,ctx);
    },
    touchShuttle(...args){this.shuttle.nf=null;return old.touchShuttle.call(this,...args);},
    physEnv(){const env=old.physEnv.call(this),nf=this.shuttle.nf;if(!this.skillsOn||!nf)return env;return {...env,...(nf.curve?{curve:nf.curve}:nf.spin?{spin:nf.spin}:{}),...(nf.paper?{paper:nf.paper}:{})};},
    shuttleScale(dt=0){
      const base=old.shuttleScale.call(this);if(!freeEditBall(this))return base;
      if(activeLens(this))return base*lensRate(this); // the receiver's slow cut takes priority over a fast cut
      const f=this.shuttle.nf;
      return base*(f?.fast>1&&dt>0?1+(cutIntegral(f,this.time)-cutIntegral(f,this.time-dt))/dt:cutRate(f,this.time));
    },
    editRealT(tau,pace=1){return filmRealT(this,tau,pace);},
    realT(tau){return this.editRealT(tau,YY.returnPace(this.shuttle))??old.realT.call(this,tau);},
    skStep(dt){
      if(this.phase!=='rally'){
        for(const e of this.ents)if(newPersistent(e)){
          if(Number.isFinite(e.cool))e.cool+=dt;
          if(e.sid!=='jibei'){const p=this.players[e.o];e.x=p.x;e.y=p.y;if(p.z!=null)e.z=p.z;}
        }
      }
      if(this.skillsOn&&this.phase==='rally')for(const e of this.ents)if(e.k==='newskill'&&e.sid==='jibei'){const target=e.raised?1.25:0;e.height=(e.height||0)+clamp(target-(e.height||0),-6*dt,4.2*dt);}
      old.skStep.call(this,dt);if(!this.skillsOn||this.phase!=='rally')return;
      for(const p of this.players){const st=p.cnt.nv;if(st){if(st.flowFx>0)st.flowFx=Math.max(0,st.flowFx-dt);if(st.stepBank){st.stepBank.t-=dt;if(st.stepBank.t<=0)delete st.stepBank;}}}
      const s=this.shuttle;
      for(const e of this.ents.slice())if(e.sid==='sanbu'){
        if(e.active&&(!freeEditBall(this)||e.hit!==this.hitCount||e.until<=this.time)){
          clearLens(this,e);this.players[e.o].replan=true;
        }else if(!e.active)takeLens(this,this.players[e.o],e);
      }
      if(s.nf&&(!s.live||s.netHit||s.ctl))s.nf=null;
    },
    skPointEnd(...args){
      old.skPointEnd.call(this,...args);
      for(const e of this.ents.slice())if(e.sid==='sanbu'&&e.active)clearLens(this,e);
      this.ents=this.ents.filter(e=>e.k!=='newskill'||newPersistent(e));
      for(const p of this.players)if(p.cnt.nv){delete p.cnt.nv.movePose;delete p.cnt.nv.turnPose;delete p.cnt.nv.turnAngle;}
      this.shuttle.nf=null;
    },
    skReset(first){
      if(!first)for(const e of this.ents.slice())if(e.sid==='sanbu'&&e.active)clearLens(this,e);
      const carry=this.players.map(p=>{
        const st=p.cnt.nv||{},saved={};
        if(st.spin){saved.spin=st.spin;saved.spinTurn=st.spinTurn;}
        if(st.film)saved.film=st.film;
        if(st.frames)saved.frames=st.frames;
        if(st.lastFilm)saved.lastFilm=st.lastFilm;
        return saved;
      });
      old.skReset.call(this,first);this.shuttle.nf=null;
      if(!first)this.players.forEach((p,i)=>{if(Object.keys(carry[i]).length)p.cnt.nv=carry[i];});
    },
  });
  const ready=YY.skillRecastReady;
  YY.skillRecastReady=(m,p,id)=>id==='jieli_jump'?!!ent(m,p,id)&&!ent(m,p,id).dived&&!p.onGround:N_IDS.has(id)?!!YY.SKILLS[id]?.recast&&!!ent(m,p,id):ready(m,p,id);
  YY.skillPrepared=(m,p,id)=>id==='fuzhi'&&m.courtMode!=='3d'?(m.ents||[]).some(e=>e.k==='clone'&&e.o===p.idx&&e.t>0):
    ({diban:'panReady',huiguo:'wokReady'}[id]?p.buff?.[{diban:'panReady',huiguo:'wokReady'}[id]]>0:['tongqin','gongwei','jiaban','sanbu','jingmo'].includes(id)&&!!ent(m,p,id));
  YY.skillRecastWait=(m,p,id)=>Math.max(0,(ent(m,p,id)?.cool||0)-m.time);
  YY.skillRecastText=(m,p,id)=>{
    if(id==='youyou'&&m.courtMode!=='3d'&&YY.skillRecastReady(m,p,id))return '收线';
    if(id==='fuzhi'&&YY.skillRecastReady(m,p,id))return '换位';
    if(paperKind[id]){const e=paperOn(m,p,id);return e?paperLabels[paperCommand(m,e)]:null;}
    if(YY.assistKinds[id]&&YY.skillRecastReady(m,p,id))return '按键截击';
    if(id==='luchao'){
      const e=YY.botanyTarget(m,p);if(!e)return null;
      return {pitcher:'吐球',gate:'换位',cannon:'发射',bellows:'鼓风',belt:'反转',graft:'嫁接',
        glider:p.buff?.canopy>0?'收翼':p.onGround?'借叶起跳':'展翼',roller:p.buff?.rollForm>0?'刹停':'卷起'}[e.recipe]||null;
    }
    if(id==='xingmen')return '布置第二门';
    if(id==='xingyin')return '再放一藤';
    if(['diban','huiguo','baozi'].includes(id)){
      const b=p.buff||{},s=m.shuttle||{};if(b[{diban:'panReady',huiguo:'wokReady'}[id]]>0)return '下一拍';
      if(id==='diban'&&s.slam?.o===p.idx)return s.slam.outlet?'出锅就绪':s.slam.n?'出锅 ×'+s.slam.n:'预选出锅';
      if(id==='huiguo'&&s.wok?.o===p.idx)return s.wok.used?'回锅中':'收回补拍';
      if(id==='baozi'&&b.bunRethrow>0)return '免费再投';
      if(id==='baozi'&&s.bun?.o===p.idx)return s.lastHitter===p.idx?'爆馅长短':'先回球';
    }
    const e=ent(m,p,id);if(!e)return null;
    const wait=YY.skillRecastWait(m,p,id);if(wait>.05)return wait.toFixed(1)+'s';
    if(['tongqin','gongwei','jiaban','jingmo'].includes(id))return '余 '+e.n+' 拍';
    if(id==='sanbu')return e.active?'取景中':'余 '+e.n+' 球';
    if(id==='yipai')return(e.mode<0?'近剪':e.mode>0?'深剪':'自动')+' '+e.n;
    if(id==='dianbu')return '滑步 '+e.n;
    if(id==='bianpai')return(e.mode>0?'漂长':e.mode<0?'急坠':'双旋')+' '+e.n;
    if(id==='jieli_jump')return e.dived?'俯冲中':'再按俯冲';
    return null;
  };
  const preview=YY.skillPreview;
  YY.skillPreview=(m,p,id,v)=>{
    if(id==='jibei'){const x=p.side*clamp(p.side*p.x-v.x*v.r*2.4,.8,(m.halfOf?m.halfOf(p.idx):C.HALF)-.7);return{mark:{x,y:0},line:[[x-1,0],[x+1,0]],good:true,label:id==='jibei'?'高点阵地 · 再按升降':'通勤滑行 · 再按换向'};}
    if(['tongqin','gongwei','jiaban'].includes(id))return{mark:{x:p.x,y:p.y+1.4},good:true,label:YY.SKILLS[id].name+' · 两拍 · 普通击球触发'};
    if(id==='bianpai')return{line:[[p.x,p.y+1.4],[p.x+p.dir*2,p.y+1.7],[p.x+p.dir*3,p.y+(editMode(m,v)>0?2.1:.5)]],good:true,label:editMode(m,v)>0?'燕尾漂长 · 两拍 · 再按切换':'燕尾急坠 · 两拍 · 再按切换'};
    if(id==='yipai'){const select=editMode(m,v);return{mark:{x:p.dir*(select<0?1.2:select>0?5.9:3.5),y:0},good:true,label:select<0?'复映 · 切近':select>0?'复映 · 切深':'复映 · 按球路构图'};}
      if(id==='weichui'){const up=m.courtMode==='3d'?mode(v):editMode(m,v),a=up>0?.8:.15;return{line:[[p.x,p.y+1.4],[p.x+p.dir*1.8,p.y+1.4+a*1.8]],good:true,label:(up>0?'预选高弧':up<0?'预选压低':'随击球变化')+' · 8 秒内普通击球自动触发'};}
    if(id==='dianbu')return{line:[[p.x,p.y+.1],[p.x+(v.x<0?-1:1)*p.dir*2.65,p.y+.1]],good:true,label:'空地双滑 · 精准流转可返还一段'};
    return preview(m,p,id,v);
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);

/* 三位球友重制：视线博弈、篮板二次进攻、过载与熔断。仅模拟层改状态。 */
(function(G){
  'use strict';
  const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp,lerp}=Y;
  const IDS=['feibai','liubai','luokuan','ouzhou','gongdan','kongjie','lingxin','kuorong','rongzai'],ids=new Set(IDS);
  const persist=new Set(IDS);
  const old={};for(const k of ['castCheck','cast','recast','mods','skHitQ','skShot','skAfterHit','skStep','skReset','skShuttle','afterHit','updatePlayer','scorePoint','touchShuttle'])old[k]=P[k];
  const state=p=>p.cnt.club||(p.cnt.club={ready:{}});
  const ready=(p,id)=>{const e=p?.cnt?.club?.ready?.[id];return e?.t>0?e:null;};
  const short=t=>['drop','slice','net','tumble','block'].includes(t);
  const manual=(m,p,c)=>m.skillsOn&&!c?.serve&&!c?.device&&!c?.ownSide&&m.shuttle.live&&!m.shuttle.held&&!m.shuttle.ctl&&!m.shuttle.netHit&&((m.shuttle.lastHitter===1-p.idx&&m.shuttle.crossedNet)||(m.shuttle.selfToss===p.idx&&m.shuttle.tossSkill==='gongdan'))&&p.side*m.shuttle.x>0;
  const opponentReturn=(m,p)=>m.phase==='rally'&&!m.cloneHitting&&m.shuttle.selfToss!==p.idx;
  const path=(m,shot)=>m.courtMode==='3d'?Y.simulate3D({...m.shuttle,...shot,netHit:false},m.physEnv(),false):Y.simulate(m.shuttle.x,m.shuttle.y,shot.vx,shot.vy,6,false,false,m.physEnv());
  const legal=(m,p,r)=>r&&!r.netHit&&Number.isFinite(r.landX)&&r.landX*p.dir>.18&&r.landX*p.dir<=m.halfOf(1-p.idx)+C.LINE_TOL&&(m.courtMode!=='3d'||Number.isFinite(r.landZ)&&Math.abs(r.landZ)<=2.59+C.LINE_TOL);
  const consume=(p,id)=>{const e=ready(p,id);if(e&&e.n>0&&--e.n<=0)delete state(p).ready[id];};
  const effect=(m,p,id,label)=>{state(p).fx={id,t:.65};m.proc(p,id,label);};
  const INK=Y.INK_SURGE=Object.freeze({perfect:2,radius:1.8,blind:.85,burst:.42});
  const rules = Y.zhuzhuRules;
  const dong = Y.yunhengRules;
  function recoverLoad(m,p,label){
    if(!m.hasPassive(p,'guance'))return;
    const st=state(p);
    if((st.cache||0)>=dong.cache.max)return;
    st.cache=(st.cache||0)+1;
    m.gainEnergy(p,dong.cache.energy);
    effect(m,p,'guance',label+' · 缓存 +1 / 能量 +'+dong.cache.energy);
  }
  Y.clubInkCharges = p => p.cnt?.club?.inkReady ? 1 + (p.cnt.club.inkReserve || 0) : 0;
  function grantInk(p) {
    const st = state(p);
    if (st.inkReady) st.inkReserve = (st.inkReserve || 0) + 1;
    st.inkReady = true;
  }
  const SUN=Y.SUN_STYLE=Object.freeze({step:1,air:2,rhythm:4});
  const clockWindow=e=>e?.hot?2:1.4;
  Y.sunClockWindow=clockWindow;
  // Search true, finite trajectories. Only a verified shot replaces the input.
  function riskShot(m,p,shot,mode){
    const s=m.shuttle,space=m.courtMode==='3d',H=m.halfOf(1-p.idx),base=path(m,shot);
    let z=space?clamp(Number.isFinite(base.landZ)?base.landZ:s.z||0,-2.4,2.4):0;
    let depth=mode==='line'?H-.025:Math.min(1.25,H-.5);
    if(space&&mode==='line'){
      const dir=Y.courtDirection(m.inputs[p.idx]);
      if(Math.abs(dir.strafe)>.25){z=Math.sign(dir.strafe)*2.565;depth=clamp(Number.isFinite(base.landX)?base.landX*p.dir:4,1.3,H-.2);}
    }
    const dx=p.dir*depth-s.x,dz=space?z-s.z:0,range=Math.hypot(dx,dz),env={...m.physEnv()};
    // Flight plane is rotated into the selected lane; test the real net afterwards.
    const pe={...env,wind:0};delete pe.curve;delete pe.paper;
    const candidate=a=>{const speed=Y.solveSpeed(space?0:s.x,s.y,space?1:p.dir,a,space?range:Math.abs(p.x)+depth+(s.x-p.x)*-p.dir,space?pe:env),rad=a*Math.PI/180;
      if(!Number.isFinite(speed)||speed>(space?64:44)||speed<.3)return null;
      const v={vx:Math.cos(rad)*speed*(space?dx/range:p.dir),vy:Math.sin(rad)*speed,...(space?{vz:Math.cos(rad)*speed*dz/range}:{})},r=path(m,v);
      if(!legal(m,p,r)||Math.abs(r.landX-p.dir*depth)>.045||(space&&Math.abs(r.landZ-z)>.045))return null;
      return{...v,r};};
    if(mode==='line'){
      for(const a of [shot.type==='smash'?-14:short(shot.type)?24:46,16,32,48,60,70]){const c=candidate(a);if(c)return{vx:c.vx,vy:c.vy,...(space?{vz:c.vz}:{}),target:{x:p.dir*depth,z},mode,net:c.r.netY};}
      return null;
    }
    const clear=(env.netH||C.NET_H)+C.SHUTTLE_R+.045;
    let best=null,lo=-38,hi=74;
    for(let n=0;n<15;n++){
      const a=(lo+hi)/2,c=candidate(a);
      if(c&&Number.isFinite(c.r.netY)&&c.r.netY>=clear){best=c;hi=a;}else lo=a;
    }
    if(best&&best.r.netY<clear+.14)return{vx:best.vx,vy:best.vy,...(space?{vz:best.vz}:{}),target:{x:p.dir*depth,z},mode,net:best.r.netY};
    return null;
  }
  Y.clubRiskShot=riskShot;
  function direction(m,p,reverse=false,v){
    const input=m.inputs[p.idx],d=m.courtMode==='3d'?Y.courtDirection(input):{move:clamp(v?.manual?v.x:input.move||0,-1,1),strafe:0};
    let x=d.move*p.dir,z=d.strafe,n=Math.hypot(x,z);
    if(n<.1){x=(reverse?-1:1)*p.dir;z=0;n=1;}return{x:x/n,z:z/n};
  }
  function dash(m,p,id,amount,reverse=false,v){
    const d=direction(m,p,reverse,v),st=state(p),time=id==='liubai'?rules.slide:.27;
    st.dash={x:d.x,z:d.z,t:time,T:time,d:amount,id};p.replan=true;
  }
  // Visibility is per observer, never changes hit physics. Shared-screen mode
  // uses the receiver as observer, so a single canvas cannot expose the answer.
  Y.clubInkBlind=function(m,viewer){
    if(!m.skillsOn||m.phase!=='rally')return null;
    const affected=viewer==null?m.players:m.players.filter(p=>p.idx===viewer);
    return affected.map(p=>p.cnt?.club?.inkBlind).find(e=>e?.t>0)||null;
  };
  Y.clubVisibility=function(m,viewer){
    const s=m.shuttle,result={hidden:false,ghost:false,reason:null};
    if(Y.clubInkBlind(m,viewer))result.noHint=true;
    if(m.skillsOn&&m.phase==='rally'){
      if(viewer!=null){
        const glare=m.players[viewer]?.buff?.prismGlare;
        if(glare>0){result.glare=glare;result.noHint=true;}
      }else{
        // Shared screen keeps the shuttle visible and dims only the affected side.
        const [a,b]=m.players,left=a.buff?.prismGlare||0,right=b.buff?.prismGlare||0;
        if(left>0||right>0){
          const side=left>0&&right>0?0:left>0?a.side:b.side;
          result.glare=Math.max(left,right);result.glareSide=side;
          if(!side||s.x*side>=0)result.noHint=true;
        }
      }
    }
    if(!m.skillsOn||!s.live||s.held||s.netHit||s.ctl||m.phase!=='rally')return result;
    const owner=s.lastHitter;if(owner!==0&&owner!==1)return result;
    const receiving=1-owner,observer=viewer==null?receiving:viewer,f=s.clubShot,age=f?m.time-f.at:99;
    const p=m.players[receiving],near=Math.hypot(s.x-p.x,(s.z||0)-(p.z||0),s.y-p.y-C.SHOULDER)<1.1;
    const vanish=f?.owner===owner&&f.hide&&age>=f.delay&&age<f.delay+f.hide&&!near&&s.y>1.05&&Math.hypot(s.x-p.x,(s.z||0)-(p.z||0))>1.65;
    const fog=ready(m.players[owner],'kuorong'),inFog=fog&&!near&&s.x*p.side>.08&&s.y>fog.height;
    if(vanish||inFog){result.reason=vanish?'藏羽':'天空迷雾';result.hidden=observer!==owner;result.ghost=observer===owner;}
    return result;
  };
  Y.clubHintHidden=(m,i)=>{
    const v=Y.clubVisibility(m,i);
    return !!(v.hidden||v.noHint||m.shuttle.hide||m.shuttle.veil>0);
  };
  Y.clubInkReady=(m,p)=>!!(m.skillsOn&&m.phase==='rally'&&p.kit?.passive==='moyun'&&p.cnt?.club?.inkReady&&m.shuttle.selfToss!==p.idx);
  P.clubReady=function(p,id){return ready(p,id);};
  // Simulation-owned cue: clients render the same sampled contact window.
  // It never changes hit quality, presses a button or reads concealed paths.
  P.clubTiming=function(p){
    const s=this.shuttle,st=state(p);
    if(!this.skillsOn||!this.hasPassive(p,'moyun')||this.phase!=='rally'||!s.live||s.held||s.netHit||s.ctl||s.lastHitter===p.idx||Y.clubHintHidden(this,p.idx)||p.swing?.hit||p.cooldown>0){delete st.timing;return;}
    if(st.timing&&st.timing.ver===s.ver&&this.time<(st.timingSample||0))return;
    st.timingSample=this.time+.04;
    const pr=this.pred,pts=pr?.pts;if(!pts?.length){delete st.timing;return;}
    const elapsed=this.time-(pr.t0??this.time),reach=this.reachFor(p),speed=Math.hypot(p.vx,p.vz||0);
    let best=null,last=null;
    const threshold=this.courtMode==='3d'?.095:.065;
    for(const q of pts){
      const t=this.realT(Math.max(0,q.t-elapsed));
      if(q.t<elapsed||t<.025||t>.55||q.x*p.side<=C.SHUTTLE_R||q.y<=.25)continue;
      const predicted={...p,x:p.x+p.vx*Math.min(t,.14),z:(p.z||0)+(p.vz||0)*Math.min(t,.14),y:p.onGround?p.y:Math.max(0,p.y+p.vy*t-.5*C.G*t*t)};
      const e=this.ringError(predicted,q),value=e+Math.abs(t-C.SW_SWEET)*.06;
      if(e<threshold){
        // The swept hit test contacts on entering its sweet ring, before the
        // radial-error minimum. Interpolate that entry instead of aiming late.
        const u=last&&last.e>threshold?clamp((last.e-threshold)/(last.e-e),0,1):1;
        best={value,e:threshold,t:last?lerp(last.t,t,u):t,x:last?lerp(last.x,q.x,u):q.x,y:last?lerp(last.y,q.y,u):q.y,z:last?lerp(last.z,q.z||0,u):q.z||0};break;
      }
      if(e<reach*.45&&(!best||value<best.value))best={value,e,t,x:q.x,y:q.y,z:q.z||0};
      last={e,t,x:q.x,y:q.y,z:q.z||0};
    }
    if(!best){delete st.timing;return;}
    const pressAt=this.time+best.t-C.SW_SWEET;
    st.timing={ver:s.ver,pressAt,hitAt:this.time+best.t,x:best.x,y:best.y,z:best.z,stable:speed<1.5&&best.e<reach*.28};
  };
  P.clubStyle=function(p,c,shot){
    if(!this.hasPassive(p,'qiuyou'))return;
    const st=state(p),s=this.shuttle,cat=short(shot.type)?'short':'long',last=st.styleLast;
    const bits=st.styleBits||0,travel=last?Math.hypot(p.x-last.x,(p.z||0)-last.z):0;
    const candidates=[c.clubHoop||!p.onGround&&s.y>=2.4?SUN.air:0,c.clubBuzzer||last&&cat!==last.cat?SUN.rhythm:0,travel>=1.3||this.time-(st.stepAt??-99)<1.5?SUN.step:0];
    const badge=candidates.find(n=>n&&!(bits&n));
    if(!st.hot){
      st.possessions=(st.possessions||0)+1;
      st.styleBits=bits|(badge||0);
      if((st.styleBits&(st.styleBits-1))!==0||st.possessions>=3){st.hot=true;st.styleBits=0;st.possessions=0;this.gainEnergy(p,6);p.stamina=Math.min(C.STAM_MAX,p.stamina+6);effect(this,p,'qiuyou','热手就绪 · +6 能量 / 体力');}
      else if(badge)effect(this,p,'qiuyou',badge===SUN.air?'空接 · 集另一种花式':badge===SUN.rhythm?'节奏 · 集另一种花式':'突破 · 集另一种花式');
    }
    st.styleLast={cat,x:p.x,z:p.z||0};delete st.stepAt;
  };
  P.castCheck=function(p,id){
    if(!ids.has(id))return old.castCheck.call(this,p,id);
    if(this.phase!=='rally'&&!Y.skillPlacementOpen(this,id))return '发球后才能用';
    if(ready(p,id)||id==='liubai'&&p.cnt.club?.silhouette?.t>0)return '技能已就绪 · 按提示衔接';
    if(['liubai','ouzhou'].includes(id)&&(!p.onGround||p.buff.prone>0||this.mods(p).fix))return '落地站稳后使用';
    if(id==='rongzai'&&(p.buff.prone>0||this.mods(p).fix))return '先恢复站姿再反压';
    return null;
  };
  P.cast=function(p,id,...args){
    if(!ids.has(id))return old.cast.call(this,p,id,...args);
    const def=Y.SKILLS[id],st=state(p),e=st.ready[id]={t:def.dur,n:def.charges||0};
    p.skillCd=.18;p.replan=true;st.fx={id,t:.65};
    if(this.hasPassive(p,'moyun'))grantInk(p);
    if(this.hasPassive(p,'qiuyou')&&st.hot&&['ouzhou','gongdan','kongjie'].includes(id)){e.hot=true;st.hot=false;effect(this,p,'qiuyou','热手强化 · '+def.short);}
    if(id==='luokuan')e.mode=(args[0]||0)<-.25?'net':'line';
    if(id==='liubai'){
      st.silhouette={x:p.x,y:p.y,z:p.z||0,t:rules.recall};
      p.skillCd=.09;
      dash(this,p,id,1.15,true,args[1]);
    }
    if(id==='ouzhou'){e.second=true;e.steps=e.hot?2:1;e.first=direction(this,p,false,args[1]);dash(this,p,id,1.65,false,args[1]);st.drive={t:2.4};p.cooldown=Math.min(p.cooldown,.05);}
    if(id==='gongdan'){
      const predicted=!Y.clubVisibility(this,p.idx).hidden&&this.pred?.pts?.find((q,i,a)=>i>0&&q.y<a[i-1].y&&q.y>1.1&&q.y<2.4&&q.x*p.side>.55&&q.t-(this.time-(this.pred.t0||0))>.16);
      e.x=p.side*clamp(predicted?p.side*predicted.x:Math.abs(p.x)-.65,.65,this.halfOf(p.idx)-.3);e.z=clamp(predicted?.z??p.z??0,-2.5,2.5);e.y=clamp(predicted?.y??1.5,1.2,2);e.warm=.12;e.n=e.hot?2:1;e.radius=e.hot?1.25:1.1;if(e.hot)e.t=9;
    }
    if(id==='kongjie'&&e.hot)e.t=6;
    if(id==='kuorong'){e.height=dong.fog.height;e.lowered=false;e.at=this.time;}
    if(id==='rongzai'){
      delete st.overload;delete st.inkBlind;p.cooldown=0;p.slow=0;
      for(const key of ['prismGlare','prismFrost','soaked'])delete p.buff[key];
      if(p.swing&&(p.swing.hit||p.swing.t>=(this.courtMode==='3d'?C.SW_W1:p.swing.dur)))p.swing=null;
      st.counterFx={t:.55,T:.55};
    }
  };
  P.recast=function(p,id,...args){
    if(!ids.has(id))return old.recast.call(this,p,id,...args);
    const e=ready(p,id),st=state(p);
    if(this.phase!=='rally')return false;
    if(id==='liubai'){
      const mark=st.silhouette;
      if(!(mark?.t>0)||this.mods(p).fix||p.buff.prone>0)return false;
      Object.assign(p,{x:mark.x,y:mark.y,z:mark.z,vx:0,vy:0,vz:0,onGround:mark.y<=0,replan:true});
      delete st.dash;
      delete st.silhouette;
      st.recallAt=this.time;
      if(this.hasPassive(p,'moyun'))grantInk(p);
      effect(this,p,id,'回眸 · 闪回残影');
      return true;
    }
    if(!e)return false;
    if(id==='luokuan'){const a=args[0]||0;e.mode=a>.25?'line':a<-.25?'net':e.mode==='line'?'net':'line';effect(this,p,id,e.mode==='line'?'落款 · 压线':'落款 · 贴网');return true;}
    if(id==='kuorong'&&!e.lowered){
      e.lowered=true;e.height=dong.fog.lowered;
      if(st.cache>0)st.cache--;
      else e.t=Math.max(Math.min(.2,e.t),e.t-dong.fog.shortfall);
      effect(this,p,id,'雾幕下沉 · '+e.height+' 米');
      return true;
    }
    if(id==='ouzhou'&&e.second&&p.onGround&&!st.dash){e.steps=Math.max(0,(e.steps??1)-1);e.second=e.steps>0;e.t=e.second?1.8:.45;dash(this,p,id,e.hot&&!e.second?1.4:1.9,false,args[1]);st.drive={t:2.4};p.cooldown=Math.min(p.cooldown,.05);effect(this,p,id,e.hot&&!e.second?'热手 · 第三步':'换手切入 · 突破回球');return true;}
    return false;
  };
  P.mods=function(p){
    const M=old.mods.call(this,p);if(!this.skillsOn||this.phase!=='rally')return M;
    const debt=p.cnt.club?.overload;if(debt?.n>0&&debt.t>0)M.swing*=1.28;
    if(ready(p,'rongzai')){M.reach*=1.16;M.reachFast*=1.13;M.timing*=1.26;}
    if(p.cnt.club?.drive?.t>0){M.reach*=1.14;M.timing*=1.2;}
    if(p.cnt.club?.rebound?.t>0){M.jump*=1.16;M.reach*=1.16;M.timing*=1.25;}
    return M;
  };
  P.skHitQ=function(p,q,c){
    q=old.skHitQ.call(this,p,q,c);
    if(manual(this,p,c)){
      const st=state(p),clock=ready(p,'kongjie');
      if(opponentReturn(this,p)){
        if(st.overload?.n>0&&st.overload.t>0)q=clamp(q-.16,0,1);
        if(ready(p,'rongzai'))q=Math.max(q,.90);
      }
      if(st.drive?.t>0)q=Math.max(q,.86);
      if(this.shuttle.selfToss===p.idx&&this.shuttle.tossSkill==='gongdan')q=Math.max(q,.94);
      if(clock)q=Math.max(q,clock.t<=clockWindow(clock)?.96:.88);
    }
    c.clubQ=q;return q;
  };
  P.skShot=function(p,shot,c){
    const eligible=manual(this,p,c),s=this.shuttle,oldFlight=s.clubShot;
    const handReturn=eligible&&opponentReturn(this,p);
    old.skShot.call(this,p,shot,c);if(!eligible)return;
    c.clubReturn=true;c.clubUsed=[];c.clubIncoming=oldFlight?.owner===1-p.idx?{...oldFlight}:null;
    c.clubOpponentReturn=handReturn;
    const st=state(p),risk=ready(p,'luokuan'),clock=ready(p,'kongjie'),q=c.clubQ??p.swing?.q??.7;
    const buzzer=clock&&clock.t<=clockWindow(clock);c.clubBuzzer=!!buzzer;
    c.clubDrive=st.drive?.t>0;c.clubFinish=!!clock;
    if(c.clubOpponentReturn&&ready(p,'rongzai')){
      c.clubUsed.push('rongzai');
      const cache=Math.min(st.cache||0,dong.counter.cacheLimit);
      c.clubCounter={cache,rush:Math.min(.92,.42+Math.max(0,(c.incomingSpeed||0)-10)*.022+cache*.12)};
    }
    // Read the already-earned charge before this hit earns perfect progress.
    c.clubInkEligible=this.hasPassive(p,'moyun')&&s.selfToss!==p.idx;
    c.clubInk=c.clubInkEligible&&!!st.inkReady;
    if(risk||buzzer){
      const mode=risk?.mode||(short(shot.type)?'net':'line');
      const v=q>=.55?riskShot(this,p,shot,mode):null;
      if(v){Object.assign(shot,{vx:v.vx,vy:v.vy,...(this.courtMode==='3d'?{vz:v.vz}:{}),reason:null});c.clubRisk=v;c.newcomerSolved=true;}
      if(risk)this.spend(p,q>=.85?0:8*this.costMul(p,true));
      if(risk){c.clubUsed.push('luokuan');c.cinnabar=true;}if(buzzer)c.clubUsed.push('kongjie');
      if(!v)effect(this,p,risk?'luokuan':'kongjie','险球失准 · 保留原球路');
    }
    if(ready(p,'feibai')){c.clubUsed.push('feibai');c.clubHide=rules.conceal;}
    if(ready(p,'liubai')){c.clubUsed.push('liubai');c.clubDecoy=.6;}
    if(c.clubOpponentReturn&&ready(p,'lingxin')){c.clubUsed.push('lingxin');c.clubLoad=true;}
    c.clubHoop=s.tossSkill==='gongdan'&&s.selfToss===p.idx;
    if(clock&&!c.clubUsed.includes('kongjie'))c.clubUsed.push('kongjie');
    if(c.clubUsed.length)c.skill=c.clubUsed.at(-1);
  };
  P.touchShuttle=function(p,...args){
    const ink=this.clubInkContact(p);this.shuttle.clubShot=null;
    const result=old.touchShuttle.call(this,p,...args);if(ink)this.clubInkBurst(p,ink);return result;
  };
  P.afterHit=function(p,shot,q,c){
    const incoming=this.shuttle.clubShot;
    if(!c.clubIncoming&&incoming?.owner===1-p.idx)c.clubIncoming={...incoming};
    const ink=this.clubInkContact(p,c);
    this.shuttle.clubShot=null;
    old.afterHit.call(this,p,shot,q,c);
    if(ink)this.clubInkBurst(p,ink);
  };
  P.skAfterHit=function(p,shot,q,c){
    old.skAfterHit.call(this,p,shot,q,c);
    if(!this.skillsOn||!c.clubReturn)return;
    const st=state(p),s=this.shuttle;
    // Receiving this ball applies a new debt AFTER this stroke. The next two
    // successful manual returns are slower/weaker; empty swings do not pay it off.
    if(c.clubOpponentReturn&&st.overload?.n>0&&st.overload.t>0){
      this.spend(p,(short(shot.type)?2:4)*this.costMul(p,true));
      if(--st.overload.n<=0){delete st.overload;effect(this,p,'lingxin','负载清空');}
    }
    const incomingLoad=c.clubOpponentReturn&&c.clubIncoming?.load;
    if(incomingLoad){
      if(c.clubCounter){
        c.clubCounter.rush=Math.min(.92,c.clubCounter.rush+.12);
        this.gainEnergy(p,dong.counter.absorbEnergy);
      }else{
        this.spend(p,14*this.costMul(p,true));st.overload={n:2,t:10,owner:c.clubIncoming.owner};
        effect(this,p,'lingxin','过载 · 接下来两拍迟缓');
      }
      recoverLoad(this,this.players[c.clubIncoming.owner],'过载回收');
    }
    for(const id of c.clubUsed||[])consume(p,id);
    if(c.clubHide||c.clubLoad||c.clubRisk||c.clubInk||c.clubCounter)s.clubShot={owner:p.idx,at:this.time,delay:.16,hide:c.clubHide||0,load:!!c.clubLoad,ink:!!c.clubInk,counter:!!c.clubCounter,risk:c.clubRisk?{mode:c.clubRisk.mode,...c.clubRisk.target}:null};
    if(c.cinnabar&&c.clubRisk)this.addEnt('cinnabarMark',p.idx,c.clubRisk.target.x,.06,1.15,{z:c.clubRisk.target.z,mode:c.clubRisk.mode});
    if(c.clubDrive||c.clubHoop||c.clubFinish){
      s.rush=Math.max(s.rush||0,c.clubBuzzer?.6:c.clubHoop?.42:c.clubFinish?.3:.24);
      if(c.clubDrive){delete st.drive;p.stamina=Math.min(C.STAM_MAX,p.stamina+4);}
      if(c.clubHoop){delete st.rebound;p.stamina=Math.min(C.STAM_MAX,p.stamina+5);}
      if(p.swing)p.swing.dur=Math.max(p.swing.t+.08,p.swing.dur*.78);
      effect(this,p,c.clubFinish?'kongjie':c.clubHoop?'gongdan':'ouzhou',c.clubBuzzer?'压哨绝杀！':c.clubHoop?'篮板补扣 · 二次进攻':c.clubFinish?'强投命中 · 加速回球':'突破出手 · 快速收拍');
    }
    if(c.clubCounter){
      st.cache=(st.cache||0)-c.clubCounter.cache;
      delete st.overload;delete st.inkBlind;s.rush=Math.max(s.rush||0,c.clubCounter.rush);
      p.stamina=Math.min(C.STAM_MAX,p.stamina+dong.counter.stamina+c.clubCounter.cache*dong.counter.perCache);
      if(p.swing)p.swing.dur-=Math.max(0,p.swing.dur-p.swing.t)*.32;
      st.counterFx={t:.55,T:.55};
    }
    if(c.clubDecoy){
      const target=short(shot.type)?this.halfOf(1-p.idx)-.7:1.3,angle=short(shot.type)?48:22;
      const v=this.courtMode==='3d'?Y.solveShot3D(s,{x:p.dir*target,z:clamp(-(this.pred?.landZ??p.z??0),-2.2,2.2)},short(shot.type)?'clear':'drop',1,this.physEnv()):(()=>{const[vx,vy]=this.launchFrom(s.x,s.y,p.dir,angle,target,.12);return{vx,vy};})();
      st.decoy={x:s.x,y:s.y,z:s.z||0,...v,space3D:this.courtMode==='3d',live:true,t:c.clubDecoy,life:c.clubDecoy,age:0,o:p.idx};this.players[1-p.idx].fooled=true;effect(this,p,'liubai','回眸 · 虚实双线');
    }
    if(c.clubUsed.length)st.fx={id:c.clubUsed.at(-1),t:.65};
    if(c.clubInkEligible){
      if(c.clubInk){
        if(st.inkReserve>0)st.inkReserve--;
        else st.inkReady=false;
        effect(this,p,'moyun','墨涌 · 此球附墨');
      }
      if(q>=.85){
        st.inkCount=Math.min(INK.perfect,(st.inkCount||0)+1);
        if(st.inkCount===INK.perfect){st.inkCount=0;grantInk(p);effect(this,p,'moyun','墨涌蓄满 · 下一拍附墨');}
      }
    }
    if(c.clubOpponentReturn&&(c.incomingSpeed>=dong.cache.speed||s.y>=dong.cache.high||s.y<=dong.cache.low))recoverLoad(this,p,'接球回收');
    if(c.clubCounter)effect(this,p,'rongzai',incomingLoad?'吸收过载 · 快回一拍 / 能量 +'+dong.counter.absorbEnergy:'熔断反压 · 快回一拍');
    this.clubStyle(p,c,shot);delete st.timing;
  };
  P.updatePlayer=function(p,dt){
    old.updatePlayer.call(this,p,dt);
    const d=p.cnt.club?.dash;if(!this.skillsOn||this.phase!=='rally'||!d)return;
    if(d.t<=0||!p.onGround||this.mods(p).fix||p.buff.prone>0){delete p.cnt.club.dash;return;}
    const before=d.t/T(d),after=clamp((d.t-dt)/T(d),0,1),ease=u=>u*u*(3-2*u),distance=(ease(before)-ease(after))*d.d;
    p.x=p.side*clamp(p.side*(p.x+d.x*distance),C.X_NEAR,this.halfOf(p.idx)+.3);
    if(this.courtMode==='3d')p.z=clamp((p.z||0)+d.z*distance,-3.05,3.05);
    d.t-=dt;
    if(d.t<=0&&d.id==='ouzhou'){
      p.cnt.club.stepAt=this.time;
      delete p.cnt.club.dash;
    }
  };
  function T(d){return d.T||.27;}
  P.clubSlideContact = function(previous, dt, flightTime) {
    const s = this.shuttle;
    if (!this.skillsOn || !previous || !s.live || s.held || s.ctl || s.netHit || !s.crossedNet) return false;
    const p = this.players[1 - s.lastHitter], dash = p?.cnt.club?.dash;
    if (dash?.id !== 'liubai' || dash.hit || s.selfToss === p.idx || this.mods(p).noSwing) return false;

    const start = previous.players[p.idx], reach = this.reachFor(p);
    const pose = { x:p.x, y:p.y, z:p.z, dir:p.dir, cnt:p.cnt };
    const ratio = clamp(flightTime / dt, 0, 1);
    const travel = Math.hypot(s.x-previous.x, s.y-previous.y, (s.z||0)-(previous.z||0)) +
      Math.hypot(p.x-start.x, (p.z||0)-(start.z||0));
    const samples = clamp(Math.ceil(travel / .035), 2, 96);
    for (let i = 0; i <= samples; i++) {
      const f = i / samples, u = f * ratio;
      const ball = { x:lerp(previous.x,s.x,f), y:lerp(previous.y,s.y,f), z:lerp(previous.z||0,s.z||0,f) };
      if (ball.y <= C.SHUTTLE_R || !this.contactAllowed(p,ball)) continue;
      const at = { ...pose, x:lerp(start.x,p.x,u), y:lerp(start.y,p.y,u), z:lerp(start.z||0,p.z||0,u) };
      const error = this.ringError(at,ball);
      if (error >= reach) continue;

      dash.hit = true;
      s.x=ball.x; s.y=ball.y;
      p.x=at.x; p.y=at.y;
      if (s.space3D) { s.z=ball.z; p.z=at.z; }
      const pending = p.shotQueue3D;
      if (!p.swing || p.swing.hit || p.swing.serve) {
        const btn = pending?.btn || p.bufferedShot || (Math.abs(ball.x)<2.1&&ball.y>=1.7?'drop':'clear');
        p.swing = null;
        p.cooldown = 0;
        this.beginSwing(p,btn,0,!!pending?.paid3D,p.bufferedAim,pending?.strokeAim||p.bufferedStrokeAim);
      }
      const sw = p.swing;
      p.shotQueue3D = p.bufferedShot = null;
      p.bufferT = 0;
      sw.strike3D = null;
      sw.clubSlide = true;
      sw.t = C.SW_SWEET - .04;
      this.doHit(p,sw,error,reach);
      p.x=pose.x; p.y=pose.y;
      if (s.space3D) p.z=pose.z;
      return true;
    }
    return false;
  };
  // Capture at a confirmed opposing hit, before ownership and shot tags change.
  // Release after the return is resolved so blindness cannot alter that stroke.
  P.clubInkContact=function(p,c={}){
    const s=this.shuttle,f=s.clubShot;
    if(!this.skillsOn||this.phase!=='rally'||!f?.ink||f.owner!==1-p.idx||f.owner!==s.lastHitter||!s.live||s.held||s.netHit||c.serve||c.ownSide||s.selfToss===p.idx||s.x*p.side<=0)return null;
    f.ink=false;
    return{owner:f.owner,x:s.x,y:s.y,z:this.courtMode==='3d'?s.z||0:0};
  };
  P.clubInkBurst=function(p,{owner:idx,x,y,z}){
    const owner=this.players[idx];
    state(owner).inkBurst={x,y,z,t:INK.burst,T:INK.burst,r:INK.radius};
    const hit=Math.hypot(p.x-x,p.y+1-y,this.courtMode==='3d'?(p.z||0)-z:0)<=INK.radius;
    if(hit)state(p).inkBlind={t:INK.blind,T:INK.blind,owner:idx};
    this.proc(owner,'moyun',hit?'墨涌 · 落点提示暂停':'墨涌 · 溅墨',{inkBurst:true,x,y,z});
  };
  P.skShuttle=function(previous,result){
    const handled=old.skShuttle.call(this,previous,result);if(handled||!this.skillsOn)return handled;
    const s=this.shuttle;if(!s.live||s.held||s.netHit||s.ctl||!s.crossedNet)return false;
    for(const p of this.players){const e=ready(p,'gongdan');if(!e||e.warm>0||s.lastHitter===p.idx||s.x*p.side<=.1||s.vy>=0)continue;
      const a={x:previous?.x??s.x,y:previous?.y??s.y,z:previous?.z??this._previous3D?.z??s.z??0},b={x:s.x,y:s.y,z:s.z||0},delta=[b.x-a.x,b.y-a.y,b.z-a.z];
      const n=delta.reduce((sum,v)=>sum+v*v,0)||1,u=clamp(((e.x-a.x)*delta[0]+(e.y-a.y)*delta[1]+(e.z-a.z)*delta[2])/n,0,1);
      const x=lerp(a.x,b.x,u),y=lerp(a.y,b.y,u),z=lerp(a.z,b.z,u);
      if(Math.hypot(x-e.x,(y-e.y)*.7,z-e.z)>(e.radius||1.1))continue;
      const ink=this.clubInkContact(p);
      this.accountReturn(p,'lift',.8,{device:true,setup:true});
      Object.assign(s,{x,y:Math.max(.85,y),z,vx:clamp((p.x+p.dir*.35-x)*2.5,-4.8,4.8),vy:8.6,vz:clamp(((p.z||0)-z)*1.6,-3,3),netHit:false,crossedNet:false,ctl:null,lastHitter:p.idx,isServe:false,selfToss:p.idx,tossSkill:'gongdan',clubShot:null});
      state(p).rebound={t:2.4};p.cooldown=0;p.slow=0;if(p.swing?.hit)p.swing=null;
      s.speed=Math.hypot(s.vx,s.vy,s.vz);s.skillTag='gongdan';s.path=[];
      s.ver++;this.hitCount++;if(--e.n<=0)delete state(p).ready.gongdan;else e.warm=.45;this.rePred();
      this.emit({type:'hit',p:p.idx,shot:'lift',name:'篮板空接',q:.8,x:s.x,y:s.y,z:s.z,vx:s.vx,vy:s.vy,vz:s.vz,speed:s.speed,skill:'gongdan',device:true});effect(this,p,'gongdan','篮板托起 · 自己起跳扣下');if(ink)this.clubInkBurst(p,ink);return true;
    }return false;
  };
  P.skStep=function(dt){
    old.skStep.call(this,dt);if(!this.skillsOn||this.phase!=='rally')return;
    for(const p of this.players){const st=p.cnt.club;if(!st)continue;
      for(const[id,e]of Object.entries(st.ready)){e.t=Math.max(0,e.t-dt);if(e.warm>0)e.warm-=dt;if(!e.t){if(id==='kongjie')effect(this,p,id,'压哨结束');delete st.ready[id];}}
      for(const key of ['fx','overload','silhouette','inkBlind','inkBurst','counterFx','drive','rebound'])if(st[key]&&(st[key].t-=dt)<=0)delete st[key];
      if(st.decoy){const d=st.decoy;d.t-=dt;d.age+=dt;const r=Y.stepShuttle(d,dt*this.shuttleScale(),this.physEnv());if(r==='floor'||r==='net'||d.t<=0)delete st.decoy;}
      this.clubTiming(p);
    }
  };
  P.skReset=function(first){
    const carry=this.players.map(p=>Object.fromEntries(Object.entries(p.cnt.club?.ready||{}).filter(([id])=>persist.has(id))));
    const ink=this.players.map(p=>({inkCount:p.cnt.club?.inkCount||0,inkReady:!!p.cnt.club?.inkReady,inkReserve:p.cnt.club?.inkReserve||0}));
    const heat=this.players.map(p=>!!p.cnt.club?.hot);
    const timed=this.players.map(p=>Object.fromEntries(['overload','inkBlind','cache','styleBits','possessions','drive'].filter(k=>p.cnt.club?.[k]!=null).map(k=>[k,p.cnt.club[k]])));
    old.skReset.call(this,first);this.shuttle.clubShot=null;
    this.players.forEach((p,i)=>{p.cnt.club={ready:first?{}:carry[i],...(!first?{...ink[i],hot:heat[i],...timed[i]}:{})};});
  };
  P.scorePoint=function(...args){const value=old.scorePoint.apply(this,args);this.shuttle.clubShot=null;for(const p of this.players){const st=p.cnt.club;if(st){for(const key of ['dash','silhouette','recallAt','decoy','inkBurst','styleLast','stepAt','timing','counterFx','rebound'])delete st[key];for(const id of Object.keys(st.ready))if(!persist.has(id))delete st.ready[id];}}return value;};
  const prepared=Y.skillPrepared,recastReady=Y.skillRecastReady,text=Y.skillRecastText;
  Y.skillPrepared=(m,p,id)=>id==='fanshe'?false:ids.has(id)?!!ready(p,id):prepared(m,p,id);
  Y.skillRecastReady=(m,p,id)=>{
    if(!ids.has(id))return recastReady(m,p,id);
    if(m.phase!=='rally')return false;
    if(id==='liubai')return p.cnt.club?.silhouette?.t>0;
    const e=ready(p,id);
    return !!e&&(id==='luokuan'||id==='kuorong'&&!e.lowered||id==='ouzhou'&&e.second);
  };
  Y.skillRecastText=(m,p,id)=>{const mark=p.cnt.club?.silhouette;if(id==='liubai'&&mark?.t>0)return '闪回 · '+mark.t.toFixed(1)+'秒';const e=ready(p,id);if(!e)return text(m,p,id);if(id==='luokuan')return e.mode==='line'?'压线 · 再按贴网':'贴网 · 再按压线';if(id==='kuorong')return e.height+'m · '+Math.ceil(e.t)+'s';if(id==='rongzai')return '手动接球反压';if(id==='lingxin')return '过载余'+e.n+'拍';if(id==='ouzhou')return e.second?'再按换手'+(e.steps>1?' ×'+e.steps:''):'换手完成';if(id==='kongjie')return e.t<=clockWindow(e)?'压哨！':e.t.toFixed(1)+'s';if(id==='gongdan')return '篮板余 '+e.n+' 次';return id==='feibai'?'藏羽余'+e.n+'拍':'下一拍';};
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){const out=pack(m);if(out)out.cf=m.shuttle.clubShot?{...m.shuttle.clubShot}:null;return out;};
  Y.skUnpack=function(v,...args){unpack(v,...args);const k=args[1]??args[0];v.shuttle.clubShot=k?.cf?{...k.cf}:null;};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* Ribbon atelier and clockwork clutch. State is shared by authority and guests. */
(function(G){
  'use strict';
  const Y=G.YY,P=Y.Match.prototype,{clamp,lerp}=Y,C=Y.C;
  const {forecourt,step,domain,bow:bowReward}=Y.ranranRules;
  const old={};for(const k of ['castCheck','cast','recast','mods','updatePlayer','skHitQ','skShot','afterHit','skAfterHit','skShuttle','skStep','skReset','scorePoint','yoyoCatch','yoyoRelease','skControl'])old[k]=P[k];
  const ownBow=(m,p)=>(m.ents||[]).find(e=>e.k==='bow'&&e.o===p.idx&&e.t>0),state=p=>p.cnt.ribbon||(p.cnt.ribbon={});
  const fx=(m,p,id,x=p.x,y=p.y+.3,extra={})=>m.addEnt('atelier',p.idx,x,y,.65,{sid:id,z:p.z||0,...extra});
  const manual=c=>!c.serve&&!c.device&&!c.ownSide;
  const netShots=new Set(['net','tumble','block','drop','slice','drive','push','kill','halfsmash']);
  const front=p=>p.side*p.x<=forecourt;
  const incoming=(m,p,c)=>m.skillsOn&&m.phase==='rally'&&manual(c)&&!m.cloneHitting&&m.shuttle.live&&!m.shuttle.held&&!m.shuttle.netHit&&!m.shuttle.ctl&&m.shuttle.lastHitter===1-p.idx&&m.shuttle.crossedNet&&m.shuttle.selfToss!==p.idx&&p.side*m.shuttle.x>0;
  const netContact=(m,p)=>front(p)&&p.side*m.shuttle.x>0&&p.side*m.shuttle.x<=forecourt&&m.shuttle.y<=3.35;
  // Solve after ordinary stroke error, against the same cork/net and wind physics
  // used by live play. Low contacts need a higher arc, not a collision exemption.
  P.ribbonFlight=function(p,{depth,z=0,minAngle=-35,curve}){
    const s=this.shuttle,spatial=this.courtMode==='3d',env={...this.physEnv()};
    // Incoming aerodynamic effects end at contact; persistent gravity does not.
    if(s.nf){delete env.curve;delete env.paper;delete env.spin;}
    if(curve)env.curve=curve;
    if((env.g??1)<=0||s.y<=C.SHUTTLE_R+.05)return null;
    const target={x:p.dir*clamp(depth,.55,this.halfOf(1-p.idx)-.3),z:clamp(z,-2.4,2.4)};
    const dx=target.x-s.x,dz=spatial?target.z-(s.z||0):0,range=Math.hypot(dx,dz);
    if(dx*p.dir<=.05)return null;
    const plane={...env,wind:0,windZ:0},clear=(env.netH||C.NET_H)+C.SHUTTLE_R+.1;
    const path=(v,ignore=false)=>spatial?Y.simulate3D({...s,...v,netHit:ignore},env,false):Y.simulate(s.x,s.y,v.vx,v.vy,6,false,ignore,env);
    const cap=120;
    const fit=v=>{
      // Correct the two landing coordinates independently. Keeping the lift
      // fixed avoids trading away net clearance while steering into the wind.
      if(spatial&&(env.wind||env.windZ||env.gFar||curve))for(let i=0;i<8;i++){
        const r=path(v,true),ex=target.x-r.landX,ez=target.z-r.landZ;
        if(Math.hypot(ex,ez)<.012)break;
        const rx=path({...v,vx:v.vx+.1},true),rz=path({...v,vz:v.vz+.1},true);
        const xx=(rx.landX-r.landX)/.1,xz=(rz.landX-r.landX)/.1,zx=(rx.landZ-r.landZ)/.1,zz=(rz.landZ-r.landZ)/.1,det=xx*zz-xz*zx;
        if(Math.abs(det)<1e-7)break;
        v.vx+=clamp((ex*zz-ez*xz)/det,-6,6);
        v.vz+=clamp((ez*xx-ex*zx)/det,-6,6);
      }
      if(spatial&&Math.hypot(v.vx,v.vy,v.vz)>cap)return null;
      const r=path(v);
      if(r.netHit||r.t>=5.5||Math.hypot(r.landX-target.x,spatial?r.landZ-target.z:0)>.04)return null;
      if(s.x*p.side>0&&(!Number.isFinite(r.netY)||r.netY<clear))return null;
      return v;
    };
    if(curve){
      for(const vy of [8,12,16,20,24,28,32]){
        const v=fit({vx:dx,vy,vz:dz});if(v)return v;
      }
      return null;
    }
    const candidate=angle=>{
      const rad=angle*Math.PI/180,yaw=Math.atan2(dz,Math.abs(dx));
      const speed=Y.solveSpeed(spatial?0:s.x,s.y,spatial?1:p.dir,angle,spatial?range:Math.abs(dx),spatial?plane:env);
      if(!Number.isFinite(speed)||speed>cap)return null;
      return fit({vx:p.dir*speed*Math.cos(rad)*Math.cos(yaw),vy:speed*Math.sin(rad),...(spatial?{vz:speed*Math.cos(rad)*Math.sin(yaw)}:{})});
    };
    let lo=minAngle,best=candidate(lo);if(best)return best;
    for(const upper of[45,65,74,78,80,82,84,86,88]){
      if(upper<=lo)continue;best=candidate(upper);
      if(!best){lo=upper;continue;}
      let hi=upper;for(let i=0;i<9;i++){const a=(lo+hi)/2,v=candidate(a);if(v){best=v;hi=a;}else lo=a;}
      return best;
    }
    if (spatial && minAngle>0 && s.y<clear) {
      // Near the tape a steep lift may have less than one degree between
      // clearing the net and exhausting the available launch speed.
      const toNet=range*Math.max(.01,Math.abs(s.x)-C.SHUTTLE_R)/Math.abs(dx);
      const tangent=Math.atan2(clear-s.y,toNet)*180/Math.PI;
      for(let angle=Math.max(minAngle,tangent-3);angle<=Math.min(87,tangent+5);angle+=.2){
        const v=candidate(angle);if(v)return v;
      }
    }
    return null;
  };
  P.skShot=function(p,shot,c){
    old.skShot.call(this,p,shot,c);
    if(!incoming(this,p,c)||!netContact(this,p)||!this.hasPassive(p,'hudie')||!['net','tumble','block','drop','slice'].includes(shot.type))return;
    const st=p.cnt.ribbon,linked=st?.stepUntil>this.time||st?.catchUntil>this.time,s=this.shuttle,spatial=this.courtMode==='3d';
    const aim=spatial?this.shotTarget(p,shot.type):null,move=aim?.move??p.swing?.aim?.y??this.inputs[p.idx].move??0;
    const depth=clamp((linked?.7:.95)+clamp(move,-1,1)*.3+clamp(1.15-s.y,0,.9)*.35,.55,1.55);
    const target={depth,z:aim?.z||0};
    let flight=this.ribbonFlight(p,target);
    if(!flight&&spatial&&s.y<C.NET_H&&s.x*p.side<1){
      // A tumbling lift drops more steeply after the tape. Use the existing
      // rotation physics for both the solver and the outgoing shuttle.
      const curve={dir:p.dir,side:0,lift:-2.4};
      // Prioritise clearing the tape over the requested length on a low save.
      target.depth=Math.min(target.depth,.95);
      flight=this.ribbonFlight(p,{...target,curve});
      if(flight)c.nFlight={...c.nFlight,owner:p.idx,curve};
    }
    if(!flight)return;
    Object.assign(shot,flight);c.newcomerSolved=true;
    if(shot.direction3D)shot.direction3D={...shot.direction3D,x:target.depth,z:target.z};
  };
  P.mods=function(p){
    const M=old.mods.call(this,p);if(!this.skillsOn||this.phase!=='rally'||!front(p))return M;
    if(this.hasPassive(p,'hudie')&&netContact(this,p)){M.reach*=1.16;M.timing*=1.2;}
    const f=p.cnt.ribbon?.field;
    if(p.buff.silkReady>0&&f&&f.warm<=0&&Y.ribbonInPosition(p,f,this.courtMode==='3d')){M.move*=1.16;M.accel*=1.25;}
    return M;
  };
  P.ribbonEarn=function(p,z){
    const bows=this.entsOf('bow',p.idx),st=state(p);if(bows.length>=3)this.dropEnt(bows[0]);
    this.addEnt('bow',p.idx,0,C.NET_H,99,{z:this.courtMode==='3d'?z:(bows.length%3-1)*.65});
    if((st.rewards||0)<4){
      st.rewards=(st.rewards||0)+1;
      this.gainEnergy(p,bowReward.energy);p.stamina=Math.min(100,p.stamina+bowReward.stamina);
      this.proc(p,'hudie',`织结控网 · +${bowReward.energy}能量 +${bowReward.stamina}体力`);
    }
  };
  P.afterHit=function(p,shot,q,c){
    c.ribbonReturn=incoming(this,p,c);c.ribbonNet=c.ribbonReturn&&netContact(this,p);
    return old.afterHit.call(this,p,shot,q,c);
  };
  function direction(m,p,v){
    const i=m.inputs?.[p.idx]||{},spatial=m.courtMode==='3d';
    let x=spatial?(i.move||0)*p.dir:(v?.manual?v.x:i.move||0)*p.dir,z=spatial?(i.strafe||0):0;
    if(Math.hypot(x,z)<.15){const s=m.shuttle,incoming=(m.incomingTo?m.incomingTo(p):s.live&&s.lastHitter!==p.idx)&&!s.ctl;x=incoming?s.x-p.x-p.dir*.6:p.dir;z=spatial&&incoming?(s.z||0)-(p.z||0):0;}
    const n=Math.hypot(x,z)||1;return{x:x/n,z:z/n};
  }
  P.ribbonDash=function(p,v,second=false){
    const st=state(p),d=direction(this,p,v),length=second?step.secondLength:step.length;
    st.dash={t:step.duration,T:step.duration,x:p.x,z:p.z||0,to:p.side*clamp(p.side*(p.x+d.x*length),C.X_NEAR,this.halfOf(p.idx)+.15),toZ:clamp((p.z||0)+d.z*length,-2.85,2.85),dx:d.x,dz:d.z};
    st.stepUntil=this.time+step.window;st.window=this.time+step.window;st.second=second;p.skillCd=.14;p.land=0;p.cooldown=Math.min(p.cooldown,.035);
    fx(this,p,'tangqiu',p.x,.12,{to:st.dash.to,toZ:st.dash.toZ,second});this.proc(p,'tangqiu',second?'折返穿花 · 稳住网前':`穿花抢网 · ${step.window}秒内免费折返`);
  };
  P.castCheck=function(p,id){
    if(this.phase!=='rally'&&!Y.skillPlacementOpen(this,id))return old.castCheck.call(this,p,id);
    if(id==='tangqiu')return !p.onGround?'落地后才能穿花':p.cnt.ribbon?.dash?'正在穿花':this.mods(p).fix||p.buff.prone>0?'站稳后才能穿花':null;
    if(id==='jiewang')return p.buff.silkReady>0?'蝶域正在展开':null;
    return old.castCheck.call(this,p,id);
  };
  P.cast=function(p,id,aim,v){
    v=v||Y.skillVector(id,aim);
    if(id==='tangqiu'){this.ribbonDash(p,v);return;}
    if(id==='jiewang'){
      const bow=ownBow(this,p),st=state(p);if(bow)this.dropEnt(bow);
      p.skillCd=.14;p.buff.silkReady=domain.duration;st.deep=(aim||0)>.25;st.shots=bow?3:2;
      st.field={z:clamp(p.z||0,-2.2,2.2),width:bow?domain.reinforcedWidth:domain.width,guards:bow?2:1,warm:domain.warmup,seen:-1};
      fx(this,p,id,p.side*.55,C.NET_H,{z:st.field.z,deep:st.deep});
      this.proc(p,id,bow?'蝶域织网 · 三拍两截':'蝶域织网 · 两拍一截');return;
    }
    old.cast.call(this,p,id,aim,v);
    if(id==='hongxian')fx(this,p,id,p.x,p.y+1.2);
    if(id==='youyou'&&this.courtMode==='3d'){const e=this.entOf('yoyo',p.idx);if(e){e.clockwork=1;e.spin=0;}fx(this,p,id,p.x,p.y+1.45);}
  };
  P.recast=function(p,id,aim,v){
    if(id==='tangqiu'){const st=state(p);if(st.window>this.time&&!st.second){if(st.dash||!p.onGround)return true;this.ribbonDash(p,v,true);return true;}return false;}
    if(id==='jiewang'&&p.buff.silkReady>0){const st=state(p);st.deep=Math.abs(aim||0)>.25?aim>0:!st.deep;this.proc(p,id,st.deep?'蝶域 · 挑后场':'蝶域 · 压网前');return true;}
    if(id==='youyou'&&this.courtMode!=='3d'){
      if(!Y.skillRecastReady(this,p,id))return false;
      const e=this.entOf('reel',p.idx),s=this.shuttle;
      e.pulledAt=e.age;
      s.reel={x:s.x,dir:p.dir,stroke:e.stroke,brake:clamp(Math.abs(s.vx)/1.05,5,26)};
      // 这还是同一拍。变速不移动球头、不重复判击球，也不清除原有的球路标记。
      this.rePred();this.players[1-p.idx].replan=true;
      this.proc(p,id,'收线 · 急停短坠');
      return true;
    }
    if(id==='youyou'){const e=this.entOf('yoyo',p.idx);if(e?.ph===3&&e.clockwork){this.yoyoSling(p,e,v);return true;}}
    return old.recast.call(this,p,id,aim,v);
  };
  P.ribbonMove=function(p,dt){
    const st=p.cnt.ribbon,d=st?.dash;if(!d||!this.skillsOn||this.phase!=='rally')return;
    if(this.mods(p).fix||p.buff.prone>0){delete st.dash;return;}
    d.t=Math.max(0,d.t-dt);const u=1-d.t/d.T,e=u*u*(3-2*u),v=6*u*(1-u)/d.T;
    p.x=lerp(d.x,d.to,e);p.vx=(d.to-d.x)*v;if(this.courtMode==='3d'){p.z=lerp(d.z,d.toZ,e);p.vz=(d.toZ-d.z)*v;}
    p.y=.13*Math.sin(Math.PI*u)**2;p.vy=.13*Math.PI*Math.sin(2*Math.PI*u)/d.T;p.onGround=u>=1;p.land=0;
    if(!d.t){p.y=0;p.vy=0;p.onGround=true;delete st.dash;}
  };
  P.updatePlayer=function(p,dt){old.updatePlayer.call(this,p,dt);if(this.courtMode!=='3d')this.ribbonMove(p,dt);};
  P.skHitQ=function(p,q,c){
    q=old.skHitQ.call(this,p,q,c);if(!incoming(this,p,c))return q;
    const st=p.cnt.ribbon,net=netContact(this,p);
    if(this.hasPassive(p,'hudie')&&net)q=Math.max(q,.86);
    if(st?.stepUntil>this.time)q=Math.max(q,net?.92:.84);
    if(st?.catchUntil>this.time&&net)q=Math.max(q,.96);
    return q;
  };
  P.skAfterHit=function(p,shot,q,c){
    old.skAfterHit.call(this,p,shot,q,c);const s=this.shuttle;s.silkShot=null;if(!this.skillsOn||!c.ribbonReturn)return;
    const st=p.cnt.ribbon||(this.hasPassive(p,'hudie')?state(p):null);if(!st)return;
    if(st.stepUntil>this.time){st.stepUntil=0;fx(this,p,'tangqiu',s.x,s.y,{z:s.z||0});}
    if(c.ribbonNet&&this.hasPassive(p,'hudie')){
      p.slow=Math.min(p.slow,.08);p.cooldown=Math.min(p.cooldown,.08);
      if(p.swing)p.swing.dur=p.swing.t+Math.max(0,p.swing.dur-p.swing.t)*.7;
    }
    st.catchUntil=0;
    if(p.buff.silkReady>0&&st.shots>0&&c.ribbonNet&&netShots.has(shot.type)){
      s.silkShot={o:p.idx,deep:!!st.deep,z:this.courtMode==='3d'?clamp(this.shotTarget(p,'drop').z,-2.1,2.1):0};
      fx(this,p,'jiewang',s.x,s.y,{z:s.z||0,deep:st.deep});this.proc(p,'jiewang',st.deep?'织网出拍 · 过网挑长':'织网出拍 · 过网压短');
    }
  };
  // Intersect all axes over the same portion of the cork's flight segment.
  // A diagonal can enter through a side face after crossing the front edge.
  function ribbonContact(a,b,side,field,spatial){
    let enter=0,exit=1;
    function clip(start,end,min,max){
      if(start===end)return start>=min&&start<=max;
      const t0=(min-start)/(end-start),t1=(max-start)/(end-start);
      enter=Math.max(enter,Math.min(t0,t1));exit=Math.min(exit,Math.max(t0,t1));
      return enter<=exit;
    }
    if(!clip(side*a.x,side*b.x,domain.near,domain.far) ||
       !clip(a.y,b.y,domain.bottom,domain.height) ||
       spatial&&!clip(a.z,b.z,field.z-field.width,field.z+field.width))return null;
    // Keep an endpoint already inside the field. On a fast fly-through, use
    // the last airborne point inside it, before any ground contact this tick.
    return exit;
  }
  P.ribbonIntercept=function(previous){
    const s=this.shuttle,p=this.players[1-s.lastHitter],st=p?.cnt.ribbon,f=st?.field;
    if(!previous||!f||!(p.buff.silkReady>0)||f.guards<=0||f.warm>0||f.seen===this.hitCount||
       !s.live||s.held||s.ctl||s.netHit||!s.crossedNet||s.selfToss>=0||s.vx*p.side<=0)return false;
    const spatial=this.courtMode==='3d';
    if(!Y.ribbonInPosition(p,f,spatial))return false;
    const u=ribbonContact(previous,s,p.side,f,spatial);if(u===null)return false;
    s.x=lerp(previous.x,s.x,u);s.y=lerp(previous.y,s.y,u);
    if(spatial)s.z=lerp(previous.z,s.z,u);
    // Lift steeper for a late, low catch. Keep the landing in the forecourt
    // and enough rise for a manual follow-up even close to the back edge.
    const distance=Math.max(.65,2.15-s.x*p.side);
    const rise=Math.max(.95,2.55-s.y);
    const angle=clamp(Math.atan2(4*rise,distance)*180/Math.PI,50,87);
    const speed=Y.solveSpeed(s.x,s.y,p.side,angle,distance,this.physEnv()),rad=angle*Math.PI/180;
    s.vx=p.side*speed*Math.cos(rad);s.vy=speed*Math.sin(rad);if(spatial)s.vz=0;
    f.guards--;f.seen=this.hitCount;st.catchUntil=Math.max(st.catchUntil||0,this.time+domain.follow);
    s.ver++;s.speed=speed;this.rePred();p.replan=true;
    fx(this,p,'jiewang',s.x,s.y,{z:s.z||0,lift:true});this.proc(p,'jiewang','蝶域截流 · 下一拍接球强化');
    return true;
  };
  P.skShuttle=function(previous,result){
    const s=this.shuttle,f=s.silkShot,handled=old.skShuttle.call(this,previous,result);
    if(handled||!this.skillsOn||this.phase!=='rally')return handled;
    if(this.ribbonIntercept(previous))return true;
    if(!f||!s.live||s.ctl||s.netHit||f.o!==s.lastHitter)return handled;
    const p=this.players[f.o],st=state(p);if(previous&&previous.x*p.side>=0&&s.x*p.side<0){
      s.silkShot=null;if(s.y>C.NET_H+1.8||!(p.buff.silkReady>0)||!(st.shots>0))return handled;
      const flight=this.ribbonFlight(p,{depth:f.deep?this.halfOf(1-p.idx)-.55:.65,z:f.z,minAngle:f.deep?62:-35});
      if(!flight)return handled;Object.assign(s,flight);
      st.shots--;s.ver++;s.speed=Math.hypot(s.vx,s.vy,s.vz||0);this.rePred();fx(this,p,'jiewang',s.x,s.y,{z:s.z||0,burst:1,deep:f.deep});this.proc(p,'jiewang',f.deep?'蝶域 · 越顶压后场':'蝶域 · 贴网急坠');
    }return handled;
  };
  P.yoyoCatch=function(p,e){old.yoyoCatch.call(this,p,e);if(e.clockwork){p.skillCd=Math.min(p.skillCd,.06);e.catchAt=this.time;e.charge=0;this.shuttle.ctl.t=1.35;fx(this,p,'youyou',e.x,e.y,{z:e.z||0,burst:1});this.proc(p,'youyou','棘轮锁球 · 再按张弦弹射');}};
  P.yoyoSling=function(p,e,v){
    const s=this.shuttle;if(s.ctl?.k!=='yoyo'||s.ctl.e!==e.id)return;
    const age=this.time-e.catchAt,perfect=age>=.12&&age<=.42,deep=this.courtMode==='3d'?(this.inputs[p.idx]?.move||0)>.25:v?.manual?v.x>.25:(this.inputs[p.idx]?.move||0)>.25;
    const target=deep?this.halfOf(1-p.idx)-.65:1.25,shot=deep?(perfect?'flatclear':'lift'):s.y>1.8?(perfect?'drive':'drop'):'lift';
    s.ctl=null;s.x=e.x;s.y=e.y;if(this.courtMode==='3d')s.z=e.z??s.z;
    if(this.courtMode==='3d')Object.assign(s,Y.solveShot3D(s,{x:p.dir*target,z:clamp(this.shotTarget(p,shot).z,-2.2,2.2)},shot,perfect?1.12:1,this.physEnv()));else [s.vx,s.vy]=this.launchFrom(s.x,s.y,p.dir,deep?(perfect?38:56):s.y>1.8?(perfect?2:15):48,target,.15);
    this.afterHit(p,{type:shot},perfect?.94:.8,{skill:'youyou',device:true,big:perfect?1:0});e.ph=2;e.released=1;this.startRecall(p,e.dx*p.dir>=0?1:-1,e);
    if(this.hasPassive(p,'jixie'))p.buff.overclock=3;fx(this,p,'youyou',s.x,s.y,{z:s.z||0,burst:1,perfect});this.emit({type:'skillMotion',p:p.idx,id:'youyou',stage:'clutch'});this.proc(p,'youyou',perfect?'咔嗒！精准合齿':'飞轮弹射');
  };
  P.yoyoRelease=function(p,e){if(this.courtMode==='3d'&&e.z!=null)this.shuttle.z=e.z;old.yoyoRelease.call(this,p,e);};
  P.skControl=function(dt){
    const c=this.shuttle.ctl,e=c?.k==='yoyo'?this.ents.find(e=>e.id===c.e):null;
    if(e?.clockwork&&e.ph===3){e.charge=clamp((this.time-e.catchAt)/.42,0,1);if(this.time-e.catchAt<.46){c.t-=dt;this.shuttle.x=e.x;this.shuttle.y=e.y;if(this.courtMode==='3d')this.shuttle.z=e.z||0;return;}}
    old.skControl.call(this,dt);
  };
  P.skStep=function(dt){
    old.skStep.call(this,dt);
    for(const p of this.players){const st=p.cnt.ribbon;if(!st)continue;
      if(this.phase!=='rally'){for(const key of ['window','stepUntil','catchUntil'])if(st[key]>this.time-dt)st[key]+=dt;continue;}
      if(p.buff.silkReady>0&&st.field)st.field.warm=Math.max(0,st.field.warm-dt);
      else {delete st.field;st.shots=0;}
    }
    if(this.phase!=='rally')return;
    if(this.shuttle.silkShot&&(!this.shuttle.live||this.shuttle.netHit||this.shuttle.ctl||this.shuttle.lastHitter!==this.shuttle.silkShot.o))this.shuttle.silkShot=null;
    for(const e of this.ents)if(e.k==='yoyo'&&e.clockwork)e.spin=(e.spin||0)+dt*(e.ph===3?24:14);
  };
  P.skReset=function(...a){old.skReset.apply(this,a);this.shuttle.silkShot=null;for(const p of this.players)if(p.cnt.ribbon){delete p.cnt.ribbon.dash;p.cnt.ribbon.rewards=0;p.cnt.ribbon.catchUntil=0;if(p.cnt.ribbon.field)p.cnt.ribbon.field.seen=-1;}};
  P.scorePoint=function(...a){const r=old.scorePoint.apply(this,a);this.shuttle.silkShot=null;for(const p of this.players)if(p.cnt.ribbon){delete p.cnt.ribbon.dash;p.cnt.ribbon.catchUntil=0;}return r;};
  const ready=Y.skillRecastReady,text=Y.skillRecastText,prepared=Y.skillPrepared,preview=Y.skillPreview;
  Y.skillRecastReady=(m,p,id)=>id==='tangqiu'?!!(p.cnt.ribbon?.window>m.time&&!p.cnt.ribbon.second):id==='jiewang'?p.buff.silkReady>0:ready(m,p,id);
  Y.skillPrepared=(m,p,id)=>id==='youyou'&&m.courtMode!=='3d'?(m.ents||[]).some(e=>e.k==='reel'&&e.o===p.idx&&e.t>0):
    id==='jiewang'?p.buff.silkReady>0:prepared(m,p,id);
  Y.skillRecastText=(m,p,id)=>id==='tangqiu'&&Y.skillRecastReady(m,p,id)?'免费折返':id==='jiewang'&&p.buff.silkReady>0?(p.cnt.ribbon?.deep?'挑深':'压浅')+' · '+(p.cnt.ribbon?.shots||0)+'拍':id==='youyou'&&(m.ents||[]).find(e=>e.k==='yoyo'&&e.o===p.idx)?.ph===3?'张弦弹射':text(m,p,id);
  Y.skillPreview=function(m,p,id,v){
    if(id==='tangqiu'){
      const d=direction(m,p,v), length=Y.skillRecastReady(m,p,id)?step.secondLength:step.length;
      const x=p.side*clamp(p.side*(p.x+d.x*length),C.X_NEAR,m.halfOf(p.idx)+.15);
      return {line:[[p.x,.1],[x,.1]],mark:{x,y:.1},label:`穿花抢网 · ${step.window}秒内免费折返`,good:true};
    }
    if(id==='jiewang')return {mark:{x:p.side*.55,y:C.NET_H},label:`${domain.duration}秒蝶域 · 网前两拍一截 · 有结强化`,good:true};
    if(id==='hongxian'&&m.shuttle.ctl?.k==='tether'&&m.shuttle.ctl.o===p.idx){
      const deep=v.manual&&v.x>.25,depth=deep?m.halfOf(1-p.idx)-.55:front(p)?.75+clamp(1.15-m.shuttle.y,0,.9)*.35:1.2;
      return {mark:{x:p.dir*depth,y:0},label:deep?'回旋挑长':'回旋压短',good:true};
    }
    return preview(m,p,id,v);
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 静川 · 长短布局与 AI 幻象。权威比赛、Web 与小游戏共用，计时只在回合中推进。 */
(function(G){
  'use strict';
  const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp}=Y;
  const gentle=new Set(['clear','lift','flatclear','push','drop','slice','net','tumble','block']);
  const long=new Set(['clear','lift','flatclear','push']);
  const state=p=>p.cnt.teacher||(p.cnt.teacher={layers:0,last:null,show:0});
  const manual=(m,p,c)=>m.phase==='rally'&&!c.device&&!c.serve&&!c.ownSide&&!m.cloneHitting&&m.shuttle.selfToss!==p.idx&&m.shuttle.lastHitter===1-p.idx&&m.shuttle.crossedNet;
  const old={};for(const k of ['updatePlayer','handlePress','skHitQ','skShot','afterHit','touchShuttle','skStep','skShuttle','cloneContact','skReset'])old[k]=P[k];
  Y.teacherConcealed=(m,p)=>!!(p&&p.onGround&&m.phase==='rally'&&p.buff?.teacherHide>0&&(p.cnt?.teacher?.show||0)<=0);
  // null is a shared-screen/spectator view: both local humans can locate their own body.
  Y.teacherAlpha=(m,p,viewer)=>Y.teacherConcealed(m,p)?viewer==null||viewer===p.idx?.27:0:1;
  Y.teacherApparent=(m,p,viewer)=>{if(!Y.teacherConcealed(m,p)||viewer===p.idx)return p;const e=m.ents?.find(e=>e.k==='teacherEcho'&&e.o===p.idx&&e.t>0);return {...p,...(e||{x:p.side*3.3,y:0,z:0,vx:0,vz:0}),idx:p.idx,onGround:true,swing:e?.sw||null,buff:{},cnt:{},stamina:70};};
  Y.teacherHudPlayer=(m,p,viewer)=>{
    if(!Y.teacherConcealed(m,p)||viewer==null||viewer===p.idx)return p;
    const e=m.ents?.find(e=>e.k==='teacherEcho'&&e.o===p.idx&&e.t>0);
    return e?{...p,energy:e.energy??p.energy,stamina:e.stamina??p.stamina,buff:e.displayBuff||{},cnt:{}}:p;
  };
  P.teacherCast=function(p){
    const st=state(p),displayBuff={...p.buff};delete displayBuff.teacherHide;st.show=0;st.reply=false;p.buff.teacherHide=6;
    p.bufferedShot=null;p.bufferT=0;
    this.addEnt('teacherEcho',p.idx,p.x,0,6,{z:p.z||0,vx:0,vz:0,runPhase:p.runPhase||0,tx:p.x,tz:p.z||0,react:.28,cool:0,think:0,hits:0,seen:-1,stamina:p.stamina,energy:Math.min(100,p.energy+Y.SKILLS.jiezou.cost),displayBuff,sw:p.swing?JSON.parse(JSON.stringify(p.swing)):null});
    // No world-space cast effect: only the owner receives a private notice.
    this.proc(p,'jiezou','幻象协防 · 错位接应',{tip:true});
  };
  P.teacherReveal=function(p){if(p.buff.teacherHide>0)state(p).show=.8;};
  P.handlePress=function(p,pr){const ground=p.onGround;old.handlePress.call(this,p,pr);if(pr.btn==='jump'&&ground&&!p.onGround)this.teacherReveal(p);};
  P.updatePlayer=function(p,dt){
    old.updatePlayer.call(this,p,dt);
    if(this.phase==='rally'&&p.cnt.teacher?.show>0)p.cnt.teacher.show=Math.max(0,p.cnt.teacher.show-dt);
  };
  P.skHitQ=function(p,q,ctx){
    q=old.skHitQ.call(this,p,q,ctx);
    const s=this.shuttle;
    // The echo sets up exactly one follow-up. Only a legal manual contact
    // spends it, so an early swing, serve or automatic return cannot steal it.
    if(p.cnt.teacher?.reply && p.buff.teacherHide>0 && manual(this,p,ctx) && s.live && !s.held && !s.ctl){
      ctx.teacherReply=true;
      q=Math.max(q,.96);
    }
    if(this.hasPassive(p,'kandong')&&state(p).layers>=2&&p.swing?.btn!=='smash'&&manual(this,p,ctx)&&s.live&&!s.held&&!s.ctl&&s.lastHitter===1-p.idx&&s.crossedNet&&s.selfToss!==p.idx){ctx.teacherReady=true;q=Math.max(q,.94);}
    return q;
  };
  // Normal, conservative trajectories: never use a smash/drive for an echo or a trap.
  P.teacherSolve=function(p,shot,depth,z,type){
    const s=this.shuttle,env=this.physEnv();depth=clamp(depth,.85,this.halfOf(1-p.idx)-.5);
    if(this.courtMode==='3d'){
      Object.assign(shot,Y.solveShot3D(s,{x:p.dir*depth,z:clamp(z||0,-2.15,2.15)},type,.88,env));
      shot.direction3D={x:depth,z:clamp(z||0,-2.15,2.15)};
    }else{
      let angle=type==='lift'?56:s.y>2.2?10:42,speed=0;
      for(let i=0;i<13;i++){
        speed=Y.solveSpeed(s.x,s.y,p.dir,angle,depth-p.dir*s.x,env);
        const r=angle*Math.PI/180,ny=Y.netClear(s.x,s.y,Math.cos(r)*speed*p.dir,Math.sin(r)*speed,env);
        if(p.dir*s.x>C.SHUTTLE_R||ny>=C.NET_CLEAR+.18||angle>=76)break;
        angle=Math.min(76,angle+4);
      }
      const r=angle*Math.PI/180;shot.vx=Math.cos(r)*speed*p.dir;shot.vy=Math.sin(r)*speed;
    }
    shot.type=type;shot.reason=null;return shot;
  };
  P.skShot=function(p,shot,ctx){
    old.skShot.call(this,p,shot,ctx);
    if(ctx.teacherReply && p.cnt.teacher?.reply && manual(this,p,ctx)){
      p.cnt.teacher.reply=false;
      p.stamina=Math.min(C.STAM_MAX,p.stamina+8);
      this.proc(p,'jiezou','接应反击 · 体力 +8',{tip:true});
    }
    if(!manual(this,p,ctx)||!gentle.has(shot.type)||p.swing?.btn==='smash')return;
    const st=state(p);
    if(ctx.teacherReady&&this.hasPassive(p,'kandong')){
      st.layers=0;ctx.skill=ctx.skill||'kandong';ctx.teacherPrecision=true;
      this.gainEnergy(p,6);p.stamina=Math.min(C.STAM_MAX,p.stamina+5);
      this.proc(p,'kandong','长短有章 · 精准落子 +6能量');
    }
    const plan=this.entOf('teacherPlan',p.idx);
    if(plan?.n>0){
      // Show an honest high arc until crossing. The second decision is made there,
      // so moving the opponent before the net matters more than raw launch speed.
      this.teacherSolve(p,shot,3.35,this.courtMode==='3d'?clamp(shot.direction3D?.z??0,-1.3,1.3):0,'lift');
      ctx.skill='tingyixia';ctx.teacherTrap=true;ctx.newcomerSolved=true;
      if(--plan.n<=0)this.dropEnt(plan);
      this.proc(p,'tingyixia','舒缓过网 · 待对手落位');
    }
  };
  P.afterHit=function(p,shot,q,ctx={}){
    // Clear a previous flight's decision even when the new contact is an enemy device.
    const s=this.shuttle;s.teacherTrap=null;s.teacherMark=null;s.teacherTarget=null;
    const hand=manual(this,p,ctx);
    if(!ctx.device&&!this.cloneHitting)this.teacherReveal(p);
    if(hand){if(this.hasPassive(p,'kandong')&&gentle.has(shot.type)&&p.swing?.btn!=='smash')s.teacherMark={o:p.idx,cat:long.has(shot.type)?'long':'short'};}
    old.afterHit.call(this,p,shot,q,ctx);
    if(ctx.teacherTrap)s.teacherTrap={o:p.idx};
  };
  P.touchShuttle=function(...args){this.shuttle.teacherTrap=null;this.shuttle.teacherMark=null;this.shuttle.teacherTarget=null;const r=old.touchShuttle.apply(this,args);if(this.courtMode==='3d'){this.shuttle.speed=Math.hypot(this.shuttle.vx,this.shuttle.vy,this.shuttle.vz||0);this.rePred();}return r;};
  P.teacherCommit=function(){
    const s=this.shuttle,mark=s.teacherMark;if(!mark)return;
    if(!s.live||s.netHit||s.ctl||s.lastHitter!==mark.o){s.teacherMark=null;return;}
    if(!s.crossedNet)return;
    s.teacherMark=null;const p=this.players[mark.o],st=state(p);
    if(!this.hasPassive(p,'kandong'))return;
    if(st.last&&st.last!==mark.cat){st.layers=Math.min(2,(st.layers||0)+1);this.proc(p,'kandong',st.layers===2?'布局已成 · 下一拍精准':'长短调动 · 布局 '+st.layers+'/2');}
    st.last=mark.cat;
  };
  P.skShuttle=function(previous,r){
    const result=old.skShuttle.call(this,previous,r),s=this.shuttle,trap=s.teacherTrap;
    if(trap){
      if(!s.live||s.netHit||s.ctl||s.lastHitter!==trap.o)s.teacherTrap=null;
      else if(s.crossedNet){
        s.teacherTrap=null;
        // Fast interceptions and another device can legitimately stop this setup.
        if(!result&&s.y>C.NET_CLEAR+.03&&Math.abs(s.x)<.85){
          const p=this.players[trap.o],o=this.players[1-trap.o],predicted=clamp(o.side*(o.x+o.vx*.24),.6,this.halfOf(o.idx)-.4);
          const deep=predicted<3.35,depth=deep?this.halfOf(o.idx)-.65:1.05;
          const lateral=(o.z||0)+(o.vz||0)*.24,z=this.courtMode==='3d'?(lateral>=0?-2.05:2.05):0,shot={};
          this.teacherSolve(p,shot,depth,z,deep?'lift':'drop');Object.assign(s,{vx:shot.vx,vy:shot.vy,...(this.courtMode==='3d'?{vz:shot.vz}:{}),shot:shot.type});
          s.speed=Math.hypot(s.vx,s.vy,s.vz||0);s.ver++;s.teacherTarget={o:p.idx,x:p.dir*depth,z,deep};
          if(s.teacherMark)s.teacherMark.cat=deep?'long':'short';
          this.addEnt('teacherTurn',p.idx,s.x,s.y,.65,{z:s.z||0,tx:p.dir*depth,tz:z,deep});
          this.proc(p,'tingyixia',deep?'请君入瓮 · 压前挑后':'请君入瓮 · 守后放前');this.rePred();
        }
      }
    }
    this.teacherCommit();return result;
  };
  P.teacherEchoStep=function(e,p,dt){
    if(!(p.buff.teacherHide>0)){this.dropEnt(e);return;}
    e.cool=Math.max(0,e.cool-dt);e.react=Math.max(0,e.react-dt);e.think-=dt;
    if(e.sw){e.sw.t+=dt;if(e.sw.t>=e.sw.dur)e.sw=null;}
    const s=this.shuttle,incoming=this.incomingTo(p)&&!s.ctl&&s.selfToss!==p.idx;
    if(e.seen!==this.hitCount){e.seen=this.hitCount;e.react=incoming?.13:.26;e.think=0;}
    if(e.think<=0&&e.react<=0){
      e.think=.105;
      if(incoming){
        const pred=this.pred,elapsed=this.time-(pred?.t0??this.time);
        const aim=(pred?.pts||[]).find(k=>{
          const t=this.realT(Math.max(0,k.t-elapsed));
          return t>.08&&p.side*k.x>.45&&k.y>.80&&k.y<2.10&&Math.hypot(k.x-p.dir*.45-e.x,this.courtMode==='3d'?(k.z||0)-(e.z||0):0)/4.35+.095<t;
        });
        e.tx=p.side*clamp(p.side*((aim?.x??pred?.landX??s.x)-p.dir*.45),.55,this.halfOf(p.idx)-.2);
        e.tz=this.courtMode==='3d'?clamp(aim?.z??pred?.landZ??s.z??0,-2.3,2.3):0;
      }else{
        // Split the court with the hidden body, ready for the next return.
        e.tx=p.side*clamp(6.6-p.side*p.x,1.65,5.15);
        e.tz=this.courtMode==='3d'?clamp(-(p.z||0),-1.55,1.55):0;
      }
    }
    const dx=e.tx-e.x,dz=(e.tz||0)-(e.z||0),distance=Math.hypot(dx,dz)||1;
    const pace=e.react>0||e.cool>.33?0:Math.min(4.35,distance*6.5),a=17*dt;
    e.vx+=clamp(dx/distance*pace-e.vx,-a,a);e.vz+=clamp(dz/distance*pace-e.vz,-a,a);
    e.x=p.side*clamp(p.side*(e.x+e.vx*dt),.55,this.halfOf(p.idx)-.2);e.z=clamp((e.z||0)+e.vz*dt,-2.3,2.3);e.runPhase+=Math.hypot(e.vx,e.vz)*dt*2.6;
  };
  P.teacherEchoContact=function(dt,previous){
    const s=this.shuttle;if(!s.live||s.netHit||s.held||s.ctl||this.phase!=='rally')return false;
    for(const e of this.ents){
      const p=this.players[e.o];if(e.k!=='teacherEcho'||!(e.guardUntil>e.age)||!(p.buff.teacherHide>0)||e.t<=0||e.age<.18||e.react>0||e.cool>0||!this.incomingTo(p)||!s.crossedNet||s.selfToss===p.idx||p.side*s.x<.16)continue;
      // A finite racket volume and reaction delay: quick body shots / low wide
      // returns pass the echo. No teleport, jumping, automatic smash or self-feed.
      const prev=previous||s,space=this.courtMode==='3d',head={x:e.x+p.dir*.43,y:1.43,z:e.z||0};
      const dx=s.x-prev.x,dy=s.y-prev.y,dz=space?(s.z||0)-(prev.z??s.z??0):0,n=dx*dx+dy*dy+dz*dz;
      const u=n?clamp(((head.x-prev.x)*dx+(head.y-prev.y)*dy+(space?(head.z-(prev.z??s.z??0))*dz:0))/n,0,1):1;
      const x=prev.x+dx*u,y=prev.y+dy*u,z=space?(prev.z??s.z??0)+dz*u:0;
      // Give an active human swing at the shuttle priority over the helper.
      if(p.swing&&!p.swing.hit&&p.swing.t<=C.SW_W1&&Math.hypot(x-p.x,y-p.y-C.SHOULDER,space?z-p.z:0)<1.32)continue;
      const radius=s.speed>12?.49:.83;
      if(y<.45||y>2.45||p.side*x<C.SHUTTLE_R||Math.hypot(x-head.x,y-head.y,space?z-head.z:0)>radius)continue;
      const o=this.players[1-p.idx],deep=Math.abs(o.x)<3.2,type=deep?'lift':'drop';
      s.x=x;s.y=y;if(space)s.z=z;
      const shot={};this.teacherSolve(p,shot,deep?this.halfOf(o.idx)-1.1:1.65,space?clamp(-(o.z||0)*.55,-1.4,1.4):0,type);
      Object.assign(s,{vx:shot.vx,vy:shot.vy,...(space?{vz:shot.vz}:{})});
      e.sw={btn:deep?'clear':'drop',style:type,kind:y>1.65?'over':y<1.1?'under':'side',t:.11,dur:.46,hit:true,contact:{x,y,z,t:.11},q:.58};
      delete e.guardUntil;e.hits++;e.cool=.56;e.think=.12;
      if(e.hits===1){
        state(p).reply=true;
        this.proc(p,'jiezou','接应就绪 · 下一拍精准',{tip:true});
      }
      this.touchShuttle(p,type,Y.SHOT_NAMES[type],null,.58,true);return true;
    }
    return false;
  };
  P.cloneContact=function(dt,previous,flightTime){return old.cloneContact.call(this,dt,previous,flightTime)||this.teacherEchoContact(dt,previous);};
  P.skStep=function(dt){
    old.skStep.call(this,dt);if(this.phase!=='rally')return;
    for(const e of [...this.ents])if(e.k==='teacherEcho')this.teacherEchoStep(e,this.players[e.o],dt);
    this.teacherCommit();
    const s=this.shuttle;if(!s.live||s.netHit||s.ctl){s.teacherTrap=null;s.teacherMark=null;s.teacherTarget=null;}
  };
  P.skReset=function(first){
    const kept=this.players.map(p=>p.cnt.teacher?{...p.cnt.teacher}:null);
    old.skReset.call(this,first);this.shuttle.teacherTrap=null;this.shuttle.teacherMark=null;this.shuttle.teacherTarget=null;
    if(!first)this.players.forEach((p,i)=>{if(kept[i])p.cnt.teacher={...kept[i],reply:!!p.buff.teacherHide&&kept[i].reply};});
  };
  const prepared=Y.skillPrepared,text=Y.skillRecastText;
  Y.skillPrepared=(m,p,id)=>id==='jiezou'?p.buff.teacherHide>0:id==='tingyixia'?!!m.ents?.some(e=>e.k==='teacherPlan'&&e.o===p.idx&&e.n>0):prepared(m,p,id);
  Y.skillRecastText=(m,p,id)=>id==='jiezou'&&p.buff.teacherHide>0?(p.cnt?.teacher?.reply?'反击 ':'虚实 ')+Math.ceil(p.buff.teacherHide)+'s':id==='tingyixia'&&Y.skillPrepared(m,p,id)?'设局余 '+m.ents.find(e=>e.k==='teacherPlan'&&e.o===p.idx).n+' 拍':text(m,p,id);
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){const k=pack(m);if(!k)return k;k.teacher=m.players.map(p=>p.cnt.teacher?{...p.cnt.teacher}:null);k.teacherFlight={trap:m.shuttle.teacherTrap?{...m.shuttle.teacherTrap}:null,target:m.shuttle.teacherTarget?{...m.shuttle.teacherTarget}:null};return k;};
  Y.skUnpack=function(v,a,b,u){unpack(v,a,b,u);const k=b??a;v.players.forEach((p,i)=>{if(k?.teacher?.[i])p.cnt.teacher={...k.teacher[i]};else if(p.cnt)delete p.cnt.teacher;});v.shuttle.teacherTrap=k?.teacherFlight?.trap?{...k.teacherFlight.trap}:null;v.shuttle.teacherTarget=k?.teacherFlight?.target?{...k.teacherFlight.target}:null;};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 小学生：有限的规则例外。球权与得分半场不变；移动、接球、二段均由服务器结算。 */
(function(G){
  'use strict';
  const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp,lerp}=Y;
  const ids=new Set(['dixia','chuanmen','huanzuo']);
  const state=p=>p.cnt.school||(p.cnt.school={ready:0,excited:0,last:null,rewards:0,quick:0});
  const manual=(m,p,c)=>m.skillsOn&&m.phase==='rally'&&!c.serve&&!c.device&&!c.ownSide&&!m.cloneHitting&&m.shuttle.lastHitter!==p.idx&&m.shuttle.selfToss!==p.idx;
  const old={};for(const name of ['castCheck','cast','recast','playerSide','contactAllowed','ringError','skHitQ','skShot','afterHit','updatePlayer','newcomerMove','skControl','rePred','skStep','skReset','scorePoint','mods'])old[name]=P[name];
  P.schoolSuccess=function(p,id){
    if(!this.hasPassive(p,'kejian'))return;
    const st=state(p);
    if(st.excited>0&&st.last===id)return;
    if(st.excited>0&&st.last&&st.rewards<3){st.rewards++;this.gainEnergy(p,6);p.stamina=Math.min(C.STAM_MAX,p.stamina+8);st.quick=8;this.proc(p,'kejian','课间连招 · +6能量 +8体力');}
    st.last=id;st.excited=10;
  };
  P.schoolSeatTarget=function(p,v={}){
    const o=this.players[1-p.idx],raw=this._skillAim3D,manual=raw||v.manual;
    const direction=raw?raw.y:v.x;
    let depth;
    if(manual&&Math.abs(direction)>.2)depth=direction>0?5.25:1.35;
    else if(this.shuttle?.live&&this.pred&&Number.isFinite(this.pred.landX)&&o.side*this.pred.landX>.2)depth=o.side*this.pred.landX<3.2?5.25:1.35;
    else depth=Math.abs(o.x)<3.2?5.25:1.35;
    return{x:o.side*clamp(depth,.8,(this.halfOf?.(o.idx)||this.sk?.half?.[o.idx]||C.HALF)-.4),z:clamp((o.z||0)+(raw?raw.x*2.8:0),-2.25,2.25)};
  };
  P.castCheck=function(p,id){
    if(!ids.has(id))return old.castCheck.call(this,p,id);
    const st=p.cnt.school||{},s=this.shuttle;
    if(this.phase!=='rally')return '发球后才能用';
    if(id==='dixia')return st.ready>0?'网底球已备好':s.ctl?.k==='schoolRoll'&&s.ctl.o===p.idx?'球还在滑行':null;
    if(id==='chuanmen'){
      if(st.visit)return '正在串门，或按技能返回';
      if(st.seatMove||!p.onGround||p.buff.prone>0||p.buff.slip>0||this.mods(p).fix)return '落地站稳后再串门';
      return p.x*p.side>.15&&p.x*p.side<=3.0?null:'走到距网3米内再钻网';
    }
    const o=this.players[1-p.idx];
    return st.seat||o.cnt.school?.seatMove?'座位还在调整':o.cnt.school?.visit?'等对方串门回去再安排座位':null;
  };
  P.cast=function(p,id,aim,v){
    if(!ids.has(id))return old.cast.call(this,p,id,aim,v);
    const st=state(p);
    if(id==='dixia'){st.ready=8;this.proc(p,id,'网底球待命 · 手动接低中球');}
    if(id==='chuanmen'){
      st.visit={phase:'enter',t:.20,T:.20,from:p.x,to:p.dir*1.15,z:p.z||0,hitAt:this.hitCount};
      p.vx=0;p.vz=0;p.drive=null;p.replan=true;
      this.proc(p,id,'我要串门啦 · 等对手触球');
    }
    if(id==='huanzuo'){
      const o=this.players[1-p.idx],target=this.schoolSeatTarget(p,v);
      st.seat={t:.60,T:.60,x:o.x,z:o.z||0,to:target.x,toZ:target.z,half:.95,width:.95};
      this.proc(p,id,'换座位 · 走出或起跳可躲');
    }
  };
  P.schoolReturn=function(p,instant=false){
    const st=state(p),v=st.visit;if(!v)return;
    if(instant){p.x=p.side*1.1;p.z=v.z;p.vx=0;p.vz=0;p.y=0;p.vy=0;p.onGround=true;delete st.visit;}
    else if(v.phase!=='return'){Object.assign(v,{phase:'return',from:p.x,to:p.side*1.1,t:.18,T:.18,fromZ:p.z||0});p.replan=true;}
  };
  P.recast=function(p,id,...args){
    const st=p.cnt.school,c=this.shuttle.ctl;
    if(id==='dixia'&&c?.k==='schoolRoll'&&c.o===p.idx){if(!c.pop){
      c.pop=true;
      if(p.cupCraft==='dixia'){
        c.popMode=-1;c.popX=c.dir*Math.max(.65,c.dir*this.shuttle.x);this.rePred();
      }else this.schoolPlanPop(c);
    }return true;}
    if(id==='chuanmen'&&st?.visit){this.schoolReturn(p);return true;}
    return old.recast.call(this,p,id,...args);
  };
  P.mods=function(p){
    const m=old.mods.call(this,p),st=p.cnt.school,v=st?.visit;
    if(this.skillsOn&&st){
      if(st.excited>0&&this.hasPassive(p,'kejian')){m.move*=1.08;m.accel*=1.12;}
      if(st.quick>0)m.reach*=1.1;
      if(v){
        if(v.phase!=='visit'){m.noSwing=1;m.noJump=1;}
        else{m.move*=1.15;m.accel*=1.2;m.jump*=1.12;m.reach*=1.14;}
      }
    }
    return m;
  };
  P.playerSide=function(p){const v=p.cnt.school?.visit;return v&&v.phase==='visit'?-p.side:old.playerSide.call(this,p);};
  P.schoolCanSteal=function(p,ball){
    const s=this.shuttle,v=p.cnt.school?.visit;
    return !!(this.skillsOn&&v?.phase==='visit'&&!v.done&&this.hitCount>v.hitAt&&s.lastHitter===1-p.idx&&!s.netHit&&!s.ctl&&ball.x*p.dir>C.SHUTTLE_R);
  };
  P.contactAllowed=function(p,ball,toss){
    if(p.cnt.school?.visit)return this.schoolCanSteal(p,ball);
    return old.contactAllowed.call(this,p,ball,toss);
  };
  // 串门的前后手均可触球，仍用真实距离和挥拍窗口，不自动吸球。
  P.ringError=function(p,s){
    if(p.cnt?.school?.visit?.phase==='visit')return Math.abs(Math.hypot(s.x-p.x,s.y-p.y-C.SHOULDER,(s.z||0)-(p.z||0))-C.ARM);
    return old.ringError.call(this,p,s);
  };
  P.skHitQ=function(p,q,ctx){
    q=old.skHitQ.call(this,p,q,ctx);
    const st=p.cnt.school;
    if(st&&manual(this,p,ctx)){
      if(st.quick>0)q=Math.max(q,.88);
      if(this.schoolCanSteal(p,this.shuttle))q=Math.max(q,.92);
    }
    return clamp(q,0,1);
  };
  P.skShot=function(p,shot,ctx){
    old.skShot.call(this,p,shot,ctx);
    if(!manual(this,p,ctx)||!this.schoolCanSteal(p,this.shuttle))return;
    const s=this.shuttle,o=this.players[1-p.idx],inp=this.inputs[p.idx],btn=p.swing?.btn||'clear';
    const isDrop=btn==='drop'||inp.move<-.25,isKill=(btn==='smash'||s.y>=1.75)&&!isDrop;
    const depth=isDrop?.95:isKill?clamp(o.side*o.x+(o.side*o.x<3.2?2.1:-1.6),1.6,5.2):5.4;
    const target={x:p.dir*depth,z:clamp((s.z||0)+(inp.strafe||0)*3,-2.2,2.2)};
    const direction=Math.sign(target.x-s.x)||p.dir;
    shot.type=isDrop?'drop':isKill?'kill':'push';
    if(this.courtMode==='3d')Object.assign(shot,Y.solveShot3D(s,target,shot.type,1,this.physEnv()));
    else{
      const deg=isDrop?34:isKill?(s.y>=1.7?-12:14):22;
      const speed=Y.solveSpeed(s.x,s.y,direction,deg,Math.max(.25,Math.abs(target.x-s.x)),this.physEnv()),r=deg*Math.PI/180;
      shot.vx=direction*Math.cos(r)*speed*(isKill?1.12:1.05);shot.vy=Math.sin(r)*speed*(isKill?1.08:1.0);
    }
    ctx.schoolSteal=true;ctx.skill='chuanmen';ctx.big=isKill?1:0;ctx.newcomerSolved=true;
  };
  P.afterHit=function(p,shot,q,ctx={}){
    const st=p.cnt.school,s=this.shuttle,ok=manual(this,p,ctx),roll=ok&&st?.ready>0&&!st.visit&&s.y<=2.25&&p.side*s.x>C.SHUTTLE_R;
    const quick=ok&&st?.quick>0;
    old.afterHit.call(this,p,shot,q,ctx);
    if(quick){st.quick=0;if(p.swing)p.swing.dur=p.swing.t+Math.max(0,p.swing.dur-p.swing.t)*.62;}
    if(ctx.schoolSteal){
      s.crossedNet=true;st.visit.done=true;
      this.gainEnergy(p,5);p.stamina=Math.min(C.STAM_MAX,p.stamina+10);
      this.schoolSuccess(p,'chuanmen');this.proc(p,'chuanmen','抢答成功 · +5能 +10体 回家！');
    }
    if(roll){
      st.ready=0;
      Object.assign(s,{netHit:false,crossedNet:false,skillTag:'dixia',isServe:false,bun:null,slam:null,nf:null,clubShot:null,silkShot:null,cookShot:null,teacherTrap:null,grav:null,wok:null,gust:null,gold:null,monkey:false,hide:false,veil:0});
      const speed=p.cupSignature==='dixia'?11.25:9;
      s.ctl={k:'schoolRoll',o:p.idx,t:2.4,age:0,startX:s.x,startY:s.y,z:s.z||0,dir:p.dir,pop:false,popMode:0,popX:p.dir*(p.cupCraft==='dixia'?4.25:3.8),speed};
      s.vx=p.dir*speed;s.vy=0;s.vz=0;s.speed=speed;this.routeContact(ctx.hitEvent,'dixia',ctx);this.rePred();
    }
  };
  P.schoolPlanPop=function(c){
    const p=this.players[c.o],mv=clamp(this.inputs[p.idx]?.move||0,-1,1),d=Math.max(.95,c.dir*this.shuttle.x+.52);
    c.popMode=mv<-.25?-1:mv>.25?1:0;
    c.popX=c.dir*Math.min(d,this.halfOf(1-p.idx)-.65);this.rePred();
  };
  P.schoolPopVel=function(c){
    if(c.popMode<0)return{vx:c.dir*.35,vy:4.5};
    if(c.popMode>0)return{vx:c.dir*4.2,vy:5.4};
    return{vx:c.dir*1.15,vy:5.2};
  };
  P.schoolPop=function(c){
    const s=this.shuttle,p=this.players[c.o],pv=this.schoolPopVel(c);
    Object.assign(s,{ctl:null,y:.14,vx:pv.vx,vy:pv.vy,vz:0,speed:Math.hypot(pv.vx,pv.vy),oppQ:.88,netHit:false,crossedNet:true,schoolBounce:{o:c.o,t:.75,x:s.x,z:s.z||0},ver:(s.ver||0)+1});
    this.rePred(false);this.proc(p,'dixia',c.popMode<0?'贴网短弹！':c.popMode>0?'疾窜深弹！':'微旋弹起！');
  };
  P.schoolPrediction=function(){
    const s=this.shuttle,c=s.ctl;if(c?.k!=='schoolRoll')return;
    const pv=this.schoolPopVel(c);
    const delay=Math.max(0,.14-c.age)+Math.max(0,(c.popX-s.x)*c.dir/c.speed),ball={...s,x:c.popX,y:.14,vx:pv.vx,vy:pv.vy,vz:0,ctl:null,netHit:false,crossedNet:true};
    const path=this.courtMode==='3d'?Y.simulate3D(ball,this.physEnv()):Y.simulate(ball.x,ball.y,ball.vx,ball.vy,6,true,false,this.physEnv());
    this.pred={...path,t:delay+path.t,pts:path.pts.map(q=>({...q,t:q.t+delay,...(this.courtMode==='3d'?{z:c.z,vz:0}:{})})),t0:this.time,hidden:false,schoolRoll:true};
  };
  P.rePred=function(...args){if(this.shuttle.ctl?.k==='schoolRoll')return this.schoolPrediction();return old.rePred.apply(this,args);};
  P.skControl=function(dt){
    const s=this.shuttle,c=s.ctl;if(c?.k!=='schoolRoll')return old.skControl.call(this,dt);
    c.age+=dt;c.t-=dt;const before=s.x;
    s.x+=c.dir*c.speed*Math.min(dt,Math.max(0,c.age-.14));s.y=lerp(c.startY,.14,clamp(c.age/.14,0,1));s.z=c.z;s.vx=c.dir*c.speed;s.vy=0;s.vz=0;
    if(!c.crossed&&s.x*c.dir>C.SHUTTLE_R){c.crossed=true;s.crossedNet=true;this.schoolSuccess(this.players[c.o],'dixia');}
    if(s.x*c.dir>=c.popX*c.dir||c.t<=0){s.x=c.popX;this.schoolPop(c);}
    else if(before*c.dir<.1&&s.x*c.dir>=.1)this.rePred();
  };
  P.schoolMove=function(p,dt){
    const st=p.cnt.school;if(!st||this.phase!=='rally'||!this.skillsOn)return;
    const v=st.visit;
    if(v){
      if(v.phase==='visit'){p.x=p.dir*clamp(p.x*p.dir,.35,4.4);v.t-=dt;if(v.done||v.t<=0)this.schoolReturn(p);}
      else{
        v.t-=dt;const u=clamp(1-v.t/v.T,0,1),smooth=u*u*(3-2*u);
        p.x=lerp(v.from,v.to,smooth);p.vx=0;p.vz=0;p.y=0;p.vy=0;p.onGround=true;
        if(v.phase==='return')p.z=lerp(v.fromZ,v.z,smooth);
        if(v.t<=0){if(v.phase==='enter'){v.phase='visit';v.t=2.05;v.T=2.05;}else delete st.visit;}
      }
    }
    const move=st.seatMove;
    if(move){
      move.t-=dt;const u=clamp(1-move.t/.25,0,1),f=u*u*(3-2*u);
      p.x=lerp(move.from,move.to,f);p.z=lerp(move.fromZ,move.toZ,f);p.vx=0;p.vz=0;
      if(move.t<=0)delete st.seatMove;
    }
  };
  P.newcomerMove=function(p,dt,from){old.newcomerMove.call(this,p,dt,from);this.schoolMove(p,dt);};
  P.skStep=function(dt){
    old.skStep.call(this,dt);if(!this.skillsOn||this.phase!=='rally')return;
    for(const p of this.players){
      const st=p.cnt.school;if(!st)continue;
      for(const key of ['ready','excited','quick'])st[key]=Math.max(0,(st[key]||0)-dt);
      if(st.visit?.done)this.schoolReturn(p);
      const e=st.seat;if(!e)continue;
      e.t-=dt;
      if(e.t<=0){
        const o=this.players[1-p.idx];
        if(o.onGround&&o.y<=.05&&!o.cnt.school?.visit&&Math.abs(o.x-e.x)<=e.half&&(this.courtMode!=='3d'||Math.abs((o.z||0)-e.z)<=e.width)){
          if(Math.hypot(e.to-o.x,e.toZ-(o.z||0))<.2){delete st.seat;continue;}
          state(o).seatMove={t:.25,from:o.x,fromZ:o.z||0,to:e.to,toZ:e.toZ};o.buff.seatDaze=.55;o.replan=true;
          this.schoolSuccess(p,'huanzuo');this.proc(p,'huanzuo','换座位成功 · 立足未稳');
        }else {this.gainEnergy(p,6);this.proc(p,'huanzuo','躲开了换座位 · 记名返还 +6能');}
        delete st.seat;
      }
    }
    if(this.shuttle.schoolBounce){this.shuttle.schoolBounce.t-=dt;if(this.shuttle.schoolBounce.t<=0)delete this.shuttle.schoolBounce;}
  };
  P.skReset=function(first){
    const kept=this.players.map(p=>p.cnt.school?{ready:p.cnt.school.ready,excited:p.cnt.school.excited,last:p.cnt.school.last,quick:p.cnt.school.quick}:null);
    old.skReset.call(this,first);delete this.shuttle.schoolBounce;
    this.players.forEach((p,i)=>{if(p.passive==='kejian'||kept[i])p.cnt.school={ready:0,excited:0,last:null,quick:0,...(!first?kept[i]:{}),rewards:0};});
  };
  P.scorePoint=function(...args){
    const result=old.scorePoint.apply(this,args);delete this.shuttle.schoolBounce;
    for(const p of this.players)if(p.cnt.school){this.schoolReturn(p,true);delete p.cnt.school.seat;delete p.cnt.school.seatMove;}
    return result;
  };
  const prepared=Y.skillPrepared,recast=Y.skillRecastReady,label=Y.skillRecastText,preview=Y.skillPreview;
  Y.skillPrepared=(m,p,id)=>id==='dixia'?p.cnt?.school?.ready>0:id==='chuanmen'?!!p.cnt?.school?.visit:id==='huanzuo'?!!p.cnt?.school?.seat:prepared(m,p,id);
  Y.skillRecastReady=(m,p,id)=>id==='dixia'?m.shuttle.ctl?.k==='schoolRoll'&&m.shuttle.ctl.o===p.idx&&!m.shuttle.ctl.pop:id==='chuanmen'?!!p.cnt?.school?.visit&&p.cnt.school.visit.phase!=='return':recast(m,p,id);
  Y.skillRecastText=(m,p,id)=>id==='dixia'?(m.shuttle.ctl?.k==='schoolRoll'&&m.shuttle.ctl.o===p.idx?(m.shuttle.ctl.pop?'即将弹起':'再按弹起'):p.cnt?.school?.ready>0?'低球待命':null):id==='chuanmen'&&p.cnt?.school?.visit?(p.cnt.school.visit.phase==='visit'?'返回 '+p.cnt.school.visit.t.toFixed(1)+'s':'钻网中'):id==='huanzuo'&&p.cnt?.school?.seat?'换座 '+p.cnt.school.seat.t.toFixed(1)+'s':label(m,p,id);
  Y.skillPreview=function(m,p,id,v){if(id==='huanzuo'){const o=m.players[1-p.idx],to=P.schoolSeatTarget.call(m,p,v);return{line:[[o.x,.05],[to.x,.05]],mark:{x:to.x,y:.05},label:'旧座位 → 新座位 · 跳起可躲',good:!p.cnt?.school?.seat};}return preview(m,p,id,v);};
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){const k=pack(m);if(k){k.school=m.players.map(p=>p.cnt.school?JSON.parse(JSON.stringify(p.cnt.school)):null);k.schoolRoll=m.shuttle.ctl?.k==='schoolRoll'?{...m.shuttle.ctl}:null;k.schoolBounce=m.shuttle.schoolBounce?{...m.shuttle.schoolBounce}:null;}return k;};
  Y.skUnpack=function(v,a,b,u){unpack(v,a,b,u);const k=b??a;v.players.forEach((p,i)=>{if(k?.school?.[i])p.cnt.school=JSON.parse(JSON.stringify(k.school[i]));else if(p.cnt)delete p.cnt.school;});if(k?.schoolRoll)v.shuttle.ctl={...k.schoolRoll};v.shuttle.schoolBounce=k?.schoolBounce?{...k.schoolBounce}:null;};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 田楚：折影蓄势、双拍镜像、假拍续攻、主动水月。 */
(function(G){
  'use strict';const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp}=Y;
  const ids=new Set(['jingxiang','meida','shuizhong']),state=p=>p.cnt.mirage||(p.cnt.mirage={ready:{},focus:0});
  const ready=(p,id)=>p.cnt?.mirage?.ready?.[id];
  const old={};for(const k of ['castCheck','cast','recast','mods','skHitQ','skShot','afterHit','touchShuttle','skShuttle','skStep','skReset','scorePoint'])old[k]=P[k];
  const manual=(m,p,c)=>m.skillsOn&&m.phase==='rally'&&!c.serve&&!c.device&&!c.ownSide&&m.shuttle.live&&!m.shuttle.held&&!m.shuttle.ctl&&!m.shuttle.netHit&&m.shuttle.x*p.side>0&&((m.shuttle.lastHitter===1-p.idx&&m.shuttle.crossedNet)||(m.shuttle.selfToss===p.idx&&m.shuttle.tossSkill==='meida'));
  const following=(m,p)=>p.cnt.mirage?.follow>0&&m.shuttle.live&&!m.shuttle.held&&!m.shuttle.netHit&&!m.shuttle.ctl&&m.shuttle.lastHitter===p.idx&&m.shuttle.selfToss===p.idx&&m.shuttle.tossSkill==='meida';
  const outgoing=(m,p)=>m.shuttle.live&&!m.shuttle.held&&!m.shuttle.netHit&&!m.shuttle.ctl&&m.shuttle.lastHitter===p.idx&&m.shuttle.selfToss!==p.idx&&m.shuttle.y>.75;
  const consume=(p,id)=>{const e=ready(p,id);if(e&&--e.n<=0)delete state(p).ready[id];};
  const AIM_DEAD=.25;
  Y.MIRAGE_MOTION=Object.freeze({onset:.18,lead:.6,brake:.12,hold:.14,recover:.2,slow:.22,fast:1.55});
  // A decoy traverses its continuous flight with a visible hesitation and
  // catch-up. No visual identity, opacity change or true-ball marker is used.
  Y.miragePace=function(e,age=e.age||0){
    if(!e.mirage)return 1;
    const c=Y.MIRAGE_MOTION,u=age-(e.feintAt??c.onset),ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
    if(u<=0)return 1;
    if(u<c.brake)return 1+(c.slow-1)*ease(u/c.brake);
    if(u<c.brake+c.hold)return c.slow;
    return c.slow+(c.fast-c.slow)*ease((u-c.brake-c.hold)/c.recover);
  };
  // AI may recognize only the motion that has already been displayed.
  Y.mirageMotionReadable=e=>!!(e?.k==='fake'&&e.mirage&&(e.age||0)>=(e.feintAt??Y.MIRAGE_MOTION.onset)+Y.MIRAGE_MOTION.brake);
  Y.stepMirage=function(e,dt,env,baseScale=1){
    const pace=Y.miragePace(e,Math.max(0,(e.age||0)-dt*.5));
    const ball={x:e.x,y:e.y,z:e.z||0,vx:e.vx,vy:e.vy,vz:e.vz||0,space3D:!!e.space3D,netHit:true};
    const result=Y.stepShuttle(ball,dt*pace*baseScale,env);
    Object.assign(e,{x:ball.x,y:ball.y,z:ball.z||0,vx:ball.vx,vy:ball.vy,vz:ball.vz||0,pace});return result;
  };
  Y.mirageAimLabel=a=>!a||!a.depth&&!a.lane?'随击球':(a.depth>0?'深场':a.depth<0?'浅场':'原深度')+(a.lane<0?'·左':a.lane>0?'·右':'');
  P.mirageAim=function(p,aim=0){
    const d=this.courtMode==='3d'?Y.courtDirection(this.inputs[p.idx]):{move:aim,strafe:0};
    return{depth:Math.abs(d.move)>AIM_DEAD?Math.sign(d.move):0,lane:Math.abs(d.strafe)>AIM_DEAD?Math.sign(d.strafe):0};
  };
  P.mirageAimShot=function(p,shot,aim){
    if(!aim||!aim.depth&&!aim.lane)return true;
    const s=this.shuttle,spatial=this.courtMode==='3d',env=this.physEnv();
    const base=spatial?Y.simulate3D({...s,...shot,netHit:false},env,false):Y.simulate(s.x,s.y,shot.vx,shot.vy,6,false,false,env);
    const depth=aim.depth<0?1.35:aim.depth>0?this.halfOf(1-p.idx)-.55:clamp(Math.abs(base.landX),1.35,this.halfOf(1-p.idx)-.55);
    const z=aim.lane?aim.lane*2.05:clamp(base.landZ??s.z??0,-2.3,2.3),type=aim.depth<0?'drop':aim.depth>0?'clear':shot.type||shot.shot||'clear';
    const v=this.mirageVelocity(p,depth,z,type);
    if(!v||Math.abs(v.lx-p.dir*depth)>.18||spatial&&Math.abs(v.lz-z)>.18)return false;
    Object.assign(shot,{vx:v.vx,vy:v.vy,...(spatial?{vz:v.vz}:{}),type,reason:null,...(spatial?{direction3D:{x:depth,z}}:{})});return true;
  };
  P.mirageMotion=function(){
    const s=this.shuttle;if(!this.skillsOn||this.phase!=='rally')return;
    const pending=this.ents.filter(e=>e.k==='fake'&&e.mirage&&(e.age||0)<(e.feintAt??Y.MIRAGE_MOTION.onset));if(!pending.length)return;
    const o=this.players[1-s.lastHitter],elapsed=this.time-(this.pred?.t0??this.time);
    // Fast/low arrivals begin the same physical hesitation earlier, so the
    // receiving player can observe it before needing to commit a swing.
    const contact=o&&this.pred?.pts?.find(q=>q.t>=elapsed&&q.x*o.side>.2&&q.y>.45&&q.y<=3.2);
    const urgent=!!o&&(Math.hypot(s.x-o.x,s.y-o.y-C.SHOULDER,(s.z||0)-(o.z||0))<2.8||contact&&this.realT(contact.t-elapsed)<=Y.MIRAGE_MOTION.lead);
    if(urgent)for(const e of pending)e.feintAt=Math.min(e.feintAt??Y.MIRAGE_MOTION.onset,e.age||0);
  };
  P.mirageClear=function(){for(const e of this.entsOf('fake'))if(e.mirage)this.dropEnt(e);};
  P.mirageMove=function(p,dt){
    if(!this.skillsOn||this.phase!=='rally'||!this.hasPassive(p,'canying'))return;
    const st=state(p),vx=p.vx||0,vz=this.courtMode==='3d'?p.vz||0:0,speed=Math.hypot(vx,vz),last=st.heading;
    const point={x:p.x,z:this.courtMode==='3d'?p.z||0:0},before=st.runPoint;
    const moved=before?Math.hypot(point.x-before.x,point.z-before.z):0;
    st.runPoint=point;st.turnCd=Math.max(0,(st.turnCd||0)-dt);
    // Count real ground travel, not a changed velocity, forced knockback or teleport.
    if(!p.onGround||p.buff.prone>0||p.buff.stun>0||p.buff.knock>0||moved>.65){delete st.heading;return;}
    const turn=last&&(speed<.9||vx*last.x+vz*last.z<-.1);
    if(turn){
      delete st.heading;
      if(st.turnCd<=0&&st.focus<2&&(last.distance||0)>=.8){
        this.addEnt('shadow',p.idx,p.x,p.y,.8,{v:last.x,vz:last.z,z:p.z||0,mirage:true});
        st.focus++;st.turnCd=1.8;st.flow=.6;
        this.proc(p,'canying','折影 '+st.focus+'/2 · 下拍稳准');return;
      }
    }
    if(speed>2.6&&(!last||turn))st.heading={x:vx,z:vz,distance:0};
    else if(last&&!turn)st.heading={x:last.x,z:last.z,distance:Math.min(2,(last.distance||0)+moved)};
  };
  // Every replacement is simulated before committing. No teleport or hidden score.
  P.mirageVelocity=function(p,depth,z=0,type='clear',origin=this.shuttle){
    const spatial=this.courtMode==='3d',target=p.dir*clamp(depth,.85,this.halfOf(1-p.idx)-.35),env=this.physEnv();
    let candidates=[];
    if(spatial)candidates=[Y.solveShot3D(origin,{x:target,z:clamp(z,-2.3,2.3)},type,1,env)];
    else for(const angle of type==='drop'?[18,30,46,62]:[42,56,68]){
      const dir=Math.sign(target-origin.x)||p.dir,speed=Y.solveSpeed(origin.x,origin.y,dir,angle,Math.abs(target-origin.x),env),rad=angle*Math.PI/180;
      if(Number.isFinite(speed)&&speed<44)candidates.push({vx:Math.cos(rad)*speed*dir,vy:Math.sin(rad)*speed,vz:0});
    }
    for(const v of candidates){
      const r=spatial?Y.simulate3D({...origin,...v,netHit:false},env,false):Y.simulate(origin.x,origin.y,v.vx,v.vy,6,false,false,env);
      if(!r.netHit&&Number.isFinite(r.landX)&&r.landX*p.dir>.45&&r.landX*p.dir<this.halfOf(1-p.idx)-.1&&(!spatial||Number.isFinite(r.landZ)&&Math.abs(r.landZ)<2.45))return{...v,lx:r.landX,lz:r.landZ||0};
    }return null;
  };
  P.mirageFake=function(p,depth,z,type='clear',origin=this.shuttle){
    const v=this.mirageVelocity(p,depth,z,type,origin);if(!v)return null;
    const e=this.addEnt('fake',p.idx,origin.x,origin.y,4,{...v,z:origin.z||0,kind:type,mirage:true,feintAt:Y.MIRAGE_MOTION.onset,space3D:this.courtMode==='3d'});this.mirageMotion();return e;
  };
  P.mirageSplit=function(p,count=2){
    for(const e of this.entsOf('fake',p.idx))if(e.mirage)this.dropEnt(e);
    const s=this.shuttle,H=this.halfOf(1-p.idx),near=clamp(Math.max(1.3,s.x*p.dir+.6),1.3,H-.6);
    const depth=Math.abs(this.pred?.landX||H-.6),lane=this.pred?.landZ||0,spatial=this.courtMode==='3d';
    const targets=[{depth,lane}],choices=[near,(near+H-.55)/2,H-.55].flatMap(depth=>(spatial?[-2.05,0,2.05]:[0]).map(lane=>({depth,lane})));
    for(let i=0;i<count;i++){
      choices.sort((a,b)=>Math.min(...targets.map(t=>Math.hypot(b.depth-t.depth,b.lane-t.lane)))-Math.min(...targets.map(t=>Math.hypot(a.depth-t.depth,a.lane-t.lane))));
      const q=choices.shift();targets.push(q);this.mirageFake(p,q.depth,q.lane,q.depth<3?'drop':'clear');
    }
    const o=this.players[1-p.idx];o.fooled=true;o.cnt.fakeT=this.time;o.replan=true;
    this.proc(p,'jingxiang',count>1?'镜花水月 · 一真两假':'折影回击 · 虚实双线');
  };
  P.mirageMoon=function(p){
    this.shuttle.mirageMoon={o:p.idx};consume(p,'shuizhong');this.proc(p,'shuizhong','水月已附 · 过网再按变线');
  };
  P.castCheck=function(p,id){
    if(!ids.has(id))return old.castCheck.call(this,p,id);
    if(this.phase!=='rally')return '发球后才能用';
    if(id==='meida'){
      const s=this.shuttle;
      if(!s.live||s.held||s.netHit||s.ctl||s.lastHitter!==1-p.idx||s.selfToss>=0)return '等对方来球';
    }
    if(ready(p,id)||id==='shuizhong'&&this.shuttle.mirageMoon?.o===p.idx)return '技能已准备 · 按提示衔接';
    return null;
  };
  P.cast=function(p,id,aim=0,...args){
    if(!ids.has(id))return old.cast.call(this,p,id,aim,...args);
    const st=state(p),def=Y.SKILLS[id];st.ready[id]={t:def.dur,n:id==='jingxiang'?2:1,...(id==='meida'?{warm:def.warm,shot:this.hitCount}:{})};p.skillCd=.18;
    if(id==='jingxiang')st.ready[id].aim={...(args[0]?.mirageAim||this.mirageAim(p,aim))};
    this.proc(p,id,id==='jingxiang'?'镜像就绪 · 两拍分化':id==='meida'?'假拍起手 · 贴近来球':'水月就绪 · 下一拍附水纹');
    if(id==='jingxiang'&&outgoing(this,p)){
      const s=this.shuttle,o=this.players[1-p.idx];
      if(!s.crossedNet&&this.racketGap(o,s.x,s.y)>2.8){const shot={vx:s.vx,vy:s.vy,vz:s.vz||0,type:s.shot};if(this.mirageAimShot(p,shot,st.ready[id].aim)){Object.assign(s,{vx:shot.vx,vy:shot.vy,vz:shot.vz||0,shot:shot.type});s.speed=Math.hypot(s.vx,s.vy,s.vz);s.ver++;this.rePred();}else this.proc(p,id,'无安全选线 · 保留原球路');}
      else if(st.ready[id].aim.depth||st.ready[id].aim.lane)this.proc(p,id,'球已近对手 · 选线用于下一拍');
      this.mirageSplit(p);consume(p,id);
    }
    if(id==='shuizhong'&&outgoing(this,p))this.mirageMoon(p);
  };
  P.recast=function(p,id,aim,...args){
    if(id==='jingxiang'&&ready(p,id)&&this.phase==='rally'){ready(p,id).aim={...(args[0]?.mirageAim||this.mirageAim(p,aim))};this.proc(p,id,'镜像瞄准已调整 · 下一拍生效');return true;}
    if(id!=='shuizhong')return old.recast.call(this,p,id,aim,...args);
    if(this.phase!=='rally')return false;
    if(this.shuttle.mirageMoon?.o===p.idx){this.wobble(p.idx,aim);return true;}
    if(ready(p,id)){this.proc(p,id,'先手动回球 · 过网后变线');return true;}
    return false;
  };
  P.wobble=function(owner,aim=0){
    const s=this.shuttle,p=this.players[owner],o=this.players[1-owner];
    if(!this.skillsOn||this.phase!=='rally'||s.mirageMoon?.o!==owner||!outgoing(this,p))return false;
    if(!s.crossedNet){this.proc(p,'shuizhong','过网后再按变线');return false;}
    if(this.racketGap(o,s.x,s.y)<1.6||s.y<.8||this.pred&&this.realT(this.pred.t-(this.time-this.pred.t0))<.25){this.proc(p,'shuizhong','来球已近 · 保持原线');return false;}
    const spatial=this.courtMode==='3d',d=spatial?Y.courtDirection(this.inputs[owner]):{move:aim||0,strafe:0};
    const near=d.move<-.25?true:d.move>.25?false:Math.abs(o.x)>3.4,H=this.halfOf(o.idx);
    const depth=near?clamp(Math.max(1.25,s.x*p.dir+.65),1.25,H-.45):H-.45,z=spatial?(Math.abs(d.strafe)>.2?Math.sign(d.strafe)*2.1:-Math.sign(o.z||1)*2.1):0;
    const v=this.mirageVelocity(p,depth,z,near?'drop':'clear');if(!v){this.proc(p,'shuizhong','无安全变线 · 保留原线');return false;}
    const ghost={...s},target={x:this.pred?.landX??s.x,z:this.pred?.landZ??s.z??0};
    this.mirageClear();this.addEnt('fake',owner,s.x,s.y,2,{vx:s.vx,vy:s.vy,vz:s.vz||0,z:s.z||0,lx:target.x,lz:target.z,kind:s.shot,mirage:true,feintAt:Y.MIRAGE_MOTION.onset,space3D:spatial});
    Object.assign(s,{vx:v.vx,vy:v.vy,vz:v.vz||0,mirageMoon:null,shot:near?'drop':'clear'});s.ver++;
    s.speed=Math.hypot(s.vx,s.vy,s.vz);this.rePred();o.fooled=true;o.replan=true;o.cnt.fakeT=this.time;
    this.mirageMotion();this.addEnt('splash',owner,ghost.x,ghost.y,.5,{z:ghost.z||0});this.proc(p,'shuizhong',near?'水月折返 · 压短':'水月换线 · 送深');return true;
  };
  P.mods=function(p){const M=old.mods.call(this,p);if(this.skillsOn&&this.phase==='rally'){const st=p.cnt.mirage;if(st?.flow>0){M.accel*=1.15;M.move*=1.08;}if(following(this,p)){M.reach*=1.08;M.timing*=1.1;}}return M;};
  P.skHitQ=function(p,q,c){
    q=old.skHitQ.call(this,p,q,c);if(!manual(this,p,c))return q;
    const st=p.cnt.mirage;if(!st)return q;
    const feint=this.shuttle.selfToss===p.idx&&this.shuttle.tossSkill==='meida';
    c.mirageFocus=feint?0:st.focus||0; // Own toss followups cannot also cash the passive.
    if(c.mirageFocus)q=Math.max(q,c.mirageFocus===2?.9:.84);
    if(ready(p,'jingxiang'))q=Math.max(q,.9);
    if(feint){if(following(this,p))q=Math.max(q,.88);c.mirageFollow=true;}
    return q;
  };
  P.skShot=function(p,shot,c){
    const hand=manual(this,p,c);old.skShot.call(this,p,shot,c);if(!hand||!p.cnt.mirage)return;
    c.mirageReturn=true;const e=ready(p,'jingxiang');
    if(e&&(e.aim?.depth||e.aim?.lane)){if(this.mirageAimShot(p,shot,e.aim))c.newcomerSolved=true;else this.proc(p,'jingxiang','无安全选线 · 保留原球路');}
  };
  P.afterHit=function(p,shot,q,c={}){
    this.mirageClear();this.shuttle.mirageMoon=null;old.afterHit.call(this,p,shot,q,c);
    if(!this.skillsOn||!c.mirageReturn||!p.cnt.mirage)return;
    const st=state(p),s=this.shuttle,focus=c.mirageFocus||0;
    if(focus){st.focus=0;const reward=focus===2?3:2;this.gainEnergy(p,reward);p.stamina=Math.min(C.STAM_MAX,p.stamina+reward);this.proc(p,'canying','折影兑现 · 稳准回球');}
    if(c.mirageFollow){st.follow=0;this.proc(p,'meida','假拍成真 · 亲手回击');}
    if(ready(p,'jingxiang')){this.mirageSplit(p);consume(p,'jingxiang');}else if(focus===2)this.mirageSplit(p,1);
    if(ready(p,'shuizhong'))this.mirageMoon(p);
  };
  P.touchShuttle=function(...args){this.mirageClear();this.shuttle.mirageMoon=null;return old.touchShuttle.apply(this,args);};
  P.mirageCatch=function(){
    const s=this.shuttle;if(!this.skillsOn||this.phase!=='rally'||!s.live||s.held||s.netHit||s.ctl||!s.crossedNet)return false;
    for(const p of this.players){
      const prep=ready(p,'meida');
      if(!prep||prep.t<=0||prep.warm>0||prep.shot!==this.hitCount||s.lastHitter!==1-p.idx||s.selfToss>=0||
        s.x*p.side<.2||s.y<.45||(s.x-p.x)*p.dir<0||this.racketGap(p,s.x,s.y)>Y.SKILLS.meida.radius||p.buff.prone>0||p.buff.stun>0||this.mods(p).fix)continue;
      const o=this.players[1-p.idx],source={...s},deep=Math.abs(o.x)<3.4;consume(p,'meida');
      Object.assign(s,{vx:clamp((p.x+p.dir*.45-s.x)*1.8,-2.2,2.2),vy:6.4,vz:clamp(((p.z||0)-(s.z||0))*1.8,-2,2),ctl:null});
      this.touchShuttle(p,'lift','假拍接引','meida',.8,true,{setup:true});s.selfToss=p.idx;s.tossSkill='meida';s.crossedNet=false;s.speed=Math.hypot(s.vx,s.vy,s.vz||0);
      // Preserve recovery and movement slowdown; queued pre-catch strokes must not hit the toss automatically.
      if(p.swing){p.cooldown=Math.max(p.cooldown,Math.max(0,p.swing.dur-p.swing.t)+(p.swing.hit?C.SW_RECOVER:C.SW_MISS_RECOVER));p.swing=null;}
      p.bufferedShot=null;p.bufferT=0;p.shotQueue3D=null;state(p).follow=1.6;
      this.mirageFake(p,deep?this.halfOf(o.idx)-.55:1.35,-Math.sign(o.z||1)*2,'clear',source);
      o.fooled=true;o.replan=true;o.cnt.fakeT=this.time;this.rePred();this.proc(p,'meida','假球先行 · 真球亲手回击');return true;
    }return false;
  };
  P.skShuttle=function(...args){if(this.mirageCatch())return true;return old.skShuttle.apply(this,args);};
  P.skStep=function(dt){
    old.skStep.call(this,dt);if(!this.skillsOn||this.phase!=='rally')return;
    for(const p of this.players){const st=p.cnt.mirage;if(!st)continue;for(const[id,e]of Object.entries(st.ready)){e.t-=dt;if(e.warm>0)e.warm=Math.max(0,e.warm-dt);if(e.t<=1e-9||id==='meida'&&e.shot!==this.hitCount)delete st.ready[id];}st.flow=Math.max(0,(st.flow||0)-dt);st.follow=following(this,p)?Math.max(0,(st.follow||0)-dt):0;}
    const s=this.shuttle;if(s.mirageMoon&&(!s.live||s.netHit||s.ctl||s.lastHitter!==s.mirageMoon.o))s.mirageMoon=null;
    this.mirageMotion();
  };
  P.skReset=function(first){const carry=this.players.map(p=>p.cnt.mirage);old.skReset.call(this,first);this.shuttle.mirageMoon=null;this.players.forEach((p,i)=>{if(!first&&carry[i]){delete carry[i].ready.meida;p.cnt.mirage={ready:carry[i].ready,focus:carry[i].focus,turnCd:carry[i].turnCd||0,flow:carry[i].flow||0};}});};
  P.scorePoint=function(...args){const r=old.scorePoint.apply(this,args);this.mirageClear();this.shuttle.mirageMoon=null;for(const p of this.players)if(p.cnt.mirage){delete p.cnt.mirage.heading;delete p.cnt.mirage.runPoint;p.cnt.mirage.follow=0;}return r;};
  const prepared=Y.skillPrepared,recast=Y.skillRecastReady,label=Y.skillRecastText;
  Y.skillPrepared=(m,p,id)=>id==='fanshe'?false:ids.has(id)?!!ready(p,id)||id==='shuizhong'&&m.shuttle.mirageMoon?.o===p.idx:prepared(m,p,id);
  Y.skillRecastReady=(m,p,id)=>id==='jingxiang'?m.phase==='rally'&&!!ready(p,id):id==='shuizhong'?m.phase==='rally'&&m.shuttle.mirageMoon?.o===p.idx&&m.shuttle.crossedNet:recast(m,p,id);
  Y.skillRecastText=(m,p,id)=>ids.has(id)?id==='shuizhong'&&m.shuttle.mirageMoon?.o===p.idx?(m.shuttle.crossedNet?'再按变线':'过网后变线'):ready(p,id)?id==='jingxiang'?Y.mirageAimLabel(ready(p,id).aim)+' · 余'+ready(p,id).n+'拍':id==='meida'?(ready(p,id).warm>0?'假拍准备中':'接引中'):'下一拍附水月':null:label(m,p,id);
  const preview=Y.skillPreview;
  Y.skillPreview=function(m,p,id,v){if(id==='jingxiang'){const aim=P.mirageAim.call(m,p,v?.manual?v.x:0),x=p.dir*(aim.depth>0?1.35:aim.depth<0?m.halfOf(1-p.idx)-.55:3.35);return{mark:{x,y:.03},line:[[p.x,p.y+1.4],[x,.03]],label:'真球 · '+Y.mirageAimLabel(aim),good:true};}return preview(m,p,id,v);};
  const pack=Y.skPack,unpack=Y.skUnpack,copy=v=>v?JSON.parse(JSON.stringify(v)):null;
  Y.skPack=function(m){const k=pack(m);if(k){k.mirage=m.players.map(p=>copy(p.cnt.mirage));k.mirageMoon=copy(m.shuttle.mirageMoon);}return k;};
  Y.skUnpack=function(v,a,b,u){unpack(v,a,b,u);const k=b??a;v.players.forEach((p,i)=>{if(k?.mirage?.[i])p.cnt.mirage=copy(k.mirage[i]);else if(p.cnt)delete p.cnt.mirage;});v.shuttle.mirageMoon=copy(k?.mirageMoon);};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 2D skill phases: one read-only model for controls, animation and snapshots.
 * Simulation owns timers. Rendering must neither create counters nor spend them. */
(function(G){
  'use strict';const Y=G.YY,P=Y.Match.prototype,{clamp}=Y;
  const entity=(m,p,k)=>(m.ents||[]).find(e=>e.o===p.idx&&(e.k===k||e.k==='newskill'&&e.sid===k)&&e.t>0);
  Y.skillStageWait=function(m,p,id){
    const c=p.cnt||{};
    let wait=Y.skillRecastWait?.(m,p,id)||0;
    if(id==='tangqiu')return Math.max(wait,c.ribbon?.dash?.t||0,!p.onGround&&!c.ribbon?.dash?Infinity:0);
    if(id==='baozi'&&m.shuttle.bun&&(m.shuttle.lastHitter!==p.idx||m.shuttle.ctl||m.shuttle.selfToss===p.idx))return Infinity;
    if(m.courtMode==='3d')return wait;
    const e=entity(m,p,id);
    if(id==='ouzhou')wait=Math.max(wait,c.club?.dash?.t||0,!p.onGround&&!c.club?.dash?.t?Infinity:0);
    if(id==='dianbu')wait=Math.max(wait,entity(m,p,'splitBurst')?.t||0);
    if(id==='jieli_jump')wait=Math.max(wait,.16-(e?.age||0));
    const pole=entity(m,p,'pole'),spin=entity(m,p,'spin');
    if(id==='shensuo'&&pole?.ph===1)wait=Math.max(wait,pole.sw||0);
    if(id==='xuanpai'&&spin?.swept&&!spin.used)wait=Math.max(wait,spin.t);
    if(id==='huiguo'&&(m.shuttle.wok?.used||m.shuttle.ctl))wait=Infinity;
    return Math.max(0,wait);
  };
  const devices={tianan:'paperCart',jiaoyan:'paperPuppet',fanlun:'paperStage',fengkou:'wind',chaolai:'pool',tongyin:'surge',fanshe:'geoDash',zipao:'geoLineReady',pingyi:'geoPlane',hongxian:'ribbon',yueliang:'moon',shensuo:'pole',xuanpai:'spin',youyou:'yoyo',haomao:'mini',fuzhi:'clone',zangshu:'dirty',yati:'replace',yueqiu:'appoint',shuangji:'pane',jiepan:'packet',biaozhi:'cone',tingyixia:'teacherPlan'};
  const buffs={yuyue:'dive',tafeng:'jifeng',tongyin:'tideSave',dangteng:'vine',qiquan:'gold',jiezou:'teacherHide',diban:'panReady',huiguo:'wokReady'};
  const buffTime={yuyue:Y.lingfengWind.diveTime,tafeng:Y.lingfengWind.readyTime,tongyin:3.5,dangteng:2.4,qiquan:6,jiezou:6,diban:8,huiguo:8};
  const control={orbit:'yueliang',tether:'hongxian',rewind:'huichao',relay:'jieli',wok:'huiguo',yoyo:'youyou',schoolRoll:'dixia'};
  Y.skillState=function(m,p,id){
    if(!m||!p||!Y.SKILLS[id]||Y.SKILLS[id].passive)return null;
    const d=Y.SKILLS[id],c=p.cnt||{},b=p.buff||{},s=m.shuttle||{},r=c.ribbon||{},t=m.time||0,cost=Y.skillEnergyCost(p,id,m.courtMode);
    const recast=!!Y.skillRecastReady?.(m,p,id),prepared=!!Y.skillPrepared?.(m,p,id);
    const e=entity(m,p,devices[id]||id),club=c.club?.ready?.[id],mirage=c.mirage?.ready?.[id];
    const out={id,phase:'ready',label:String(cost),remaining:0,total:0,charges:null,ratio:cost?clamp((p.energy||0)/cost,0,1):1,recast,active:false,canAct:false,wait:0};
    function set(phase,label,left=0,total=left,charges=null){Object.assign(out,{phase,label,remaining:Math.max(0,left),total:Math.max(0,total),charges,active:true});}
    if(e){
      const n=e.n??null;set('active','生效中',e.t,e.T||d.dur||e.t+(e.age||0),n);
      if(['guide','teacherPlan','geometryPrep','replace','moon','clone'].includes(e.k))out.label={guide:'手动回球',teacherPlan:'手动回球',geometryPrep:'等球接引',replace:'等待改写',moon:'等待入轨',clone:recast?'换位':e.swapped?'已换位':'固定协防'}[e.k];
      if(e.k==='board'){const boards=(m.ents||[]).filter(q=>q.k==='board'&&q.o===p.idx&&q.t>0);out.charges=boards.reduce((n,q)=>n+Math.max(0,q.n||0),0);out.label='反射待命';if(!out.charges){out.phase='spent';out.label='已耗尽';}else if(boards.every(q=>q.age<q.warm)){out.phase='warm';out.label='展开中';out.remaining=Math.max(...boards.map(q=>q.warm-q.age));out.total=Math.max(...boards.map(q=>q.warm));}}
      else if(e.k==='replace'){
        if(e.age<e.warm)set('warm','准备中',e.warm-e.age,e.warm,n);
        else if(e.refundLeft===0)out.label='仅改写';
      }
      else if(e.warm>0){out.phase='warm';out.label='准备中';out.remaining=e.warm;out.total=e.warm;}
      if(e.k==='pool')out.label='托起补拍';
      if(e.k==='surge')out.label='涌浪推进';
      if(e.k==='wind'){out.charges=Math.max(0,Y.lingfengWind.charges-e.used);out.label=out.charges?'变向余'+out.charges+'次':'借风移动';}
      if(e.k==='mini'){out.total=Y.miniGuard.life;out.label=e.warm>0?'准备巡场':e.climb?'拉藤扣杀':e.n>0?'协防余'+e.n+'次':'收拍退场';}
      if(e.k==='appoint')out.label=e.go?'已回击':e.armed?'追球中':'预约待命';
      if(['pole','spin','yoyo'].includes(e.k)){out.label=e.ph===2?'回收':e.ph===3?'弹射':e.ph===1?'扫击':'伸拍';if(e.ph===2)out.phase='recover';}
      if(e.k==='spin')out.label=e.used?'连扫 · 可回收':e.swept?'扫击中':'追加扫击';
      if(e.k==='newskill'){
        out.label={jibei:e.raised?'降台':'升台',yimo:'收翼',weichui:e.mode>0?'上挑待命':e.mode<0?'下压待命':'骨尾待命',dianbu:'换向滑步',bianpai:e.mode>0?'漂长':'急坠',jieli_jump:e.dived?'俯冲中':'俯冲',tongqin:'手动回球',gongwei:'手动回球',jiaban:'手动回球',sanbu:e.active?'取景中':'等待来球',yipai:e.mode<0?'切近':'切深',jingmo:'手动回球'}[id]||out.label;
        if(id==='sanbu'&&e.active){out.remaining=Math.max(0,e.until-t);out.total=m.courtMode==='3d'?1.45:1.25;}
      }
      if(n===0&&!['board','newskill','wind'].includes(e.k)){out.phase='spent';out.label='已耗尽';}
    }
    if(b[buffs[id]]>0)set('prepared',id==='tafeng'?'踏风加速':id==='tongyin'?'踏浪提速':id==='jiezou'?'隐身中':id==='yuyue'?'扑救中':id==='dangteng'?'松藤跃出':'手动回球',b[buffs[id]],buffTime[id]||d.dur||b[buffs[id]]);
    if(club?.t>0){set('prepared','手动回球',club.t,d.dur||club.t,club.n||null);
      if(id==='luokuan')out.label=club.mode==='line'?'压线':'贴网';
      if(id==='ouzhou'){out.label=club.second?'换手':'突破一拍';out.charges=club.steps||0;}
      if(id==='feibai')out.label='藏羽余'+club.n+'拍';
      if(id==='gongdan'){out.label=club.warm>0?'篮板预热':'等球托起';if(club.warm>0)out.phase='warm';}
      if(id==='kongjie'){out.label=club.t<=Y.sunClockWindow(club)?'压哨':'进攻窗口';out.total=club.hot?6:5;}
      if(id==='lingxin'){out.label='过载余'+club.n+'拍';out.maxCharges=d.charges;}
      if(id==='kuorong')out.label=club.lowered?'低雾生效':'下沉';
      if(id==='rongzai')out.label='接球反压';
    }
    if(id==='liubai'&&c.club?.silhouette?.t>0)set('holding','闪回',c.club.silhouette.t,Y.zhuzhuRules.recall);
    if(mirage?.t>0){set(mirage.warm>0?'warm':'prepared',id==='jingxiang'?(mirage.aim?.depth>0?'选深':'选浅'):id==='meida'?(mirage.warm>0?'起手':'接引中'):'手动回球',mirage.t,d.dur||mirage.t,mirage.n||null);if(id==='jingxiang'&&!mirage.aim?.depth)out.label='随击球';}
    if(id==='tangqiu'&&r.window>t){set(r.dash?'moving':'prepared',r.dash?'穿花中':r.second?'接球强化':'免费折返',r.window-t,Y.ranranRules.step.window,r.second?0:1);}
    if(id==='jiewang'&&b.silkReady>0){set(r.field?.warm>0?'warm':'prepared',r.field?.warm>0?'织网中':(r.deep?'深':'浅')+'·截'+(r.field?.guards||0),b.silkReady,Y.ranranRules.domain.duration,r.shots||0);}
    if(id==='jindou'&&c.cloud)set('holding','云上手动',c.cloud.t||0,1.7);
    if(id==='zhongli'){
      if(b.gravOn>0)set('holding','关闭重力',Y.gravityTimeLeft(p),Y.starGravity.active);
      else if(m.phase==='rally'&&(!s.live||s.held||s.netHit||s.ctl||s.grav?.o!==p.idx)){
        const moon=entity(m,p,'moon');
        out.label=moon&&!moon.used&&!moon.charged?'强化月亮':'等标记球';
      }
    }
    if(id==='ganggan'&&p.market?.bet)set('prepared','已押本分');
    if(s.ctl?.o===p.idx&&control[s.ctl.k]===id)set('holding',{orbit:s.ctl.escape?'自动等角度':'再按沿切线',tether:'松手击球',rewind:'放开',relay:'接力中',wok:'回锅中',yoyo:'弹射',schoolRoll:s.ctl.pop?'即将弹起':'弹起'}[s.ctl.k],s.ctl.t||0,{orbit:Y.moonRules.hold,tether:s.ctl.T||Y.ranranRules.ribbon.netHold,rewind:6,yoyo:.46}[s.ctl.k]||s.ctl.t);
    if(id==='youyou'&&e?.ph===3&&e.clockwork&&s.ctl?.k==='yoyo'&&s.ctl.o===p.idx){const age=t-e.catchAt;set('holding',age>=.12&&age<=.42?'精准弹射':'弹射',.46-age,.46);}
    if(id==='youyou'&&m.courtMode!=='3d'){
      const spool=entity(m,p,'reel');
      if(spool){
        if(spool.stroke==null)set('prepared','下拍挂线',spool.t,d.dur);
        else if(spool.pulledAt!=null)set('spent','已收线');
        else set('follow',recast?'收线':'等过网');
      }
    }
    if(id==='diban'&&s.slam?.o===p.idx)set('holding',s.slam.outlet?'出锅待命':s.slam.n?'二段出锅':'预选出锅',0,0,s.slam.n||0);
    if(id==='huiguo'&&s.wok?.o===p.idx)set('holding',s.wok.used?'回锅中':'收回补拍');
    if(id==='baozi'){
      const bun=entity(m,p,'bunFly');
      if(bun)set('active','投掷中',bun.t,1.8);
      else if(s.bun?.o===p.idx)set('holding',s.lastHitter===p.idx?'爆馅':'先回球',s.bun.t||0,6);
      else if(b.bunRethrow>0)set('follow','免费再投',b.bunRethrow,4);
    }
    if(id==='shuizhong'&&s.mirageMoon?.o===p.idx)set('holding',s.crossedNet?'变线':'过网后变线');
    const school=c.school||{};
    if(id==='dixia'&&school.ready>0)set('prepared','低球待命',school.ready,8);
    if(id==='chuanmen'&&school.visit)set('moving',school.visit.phase==='visit'?'抢拍·返回':'钻网中',school.visit.t||0,2.05);
    if(id==='huanzuo'&&school.seat)set('warm','换座预警',school.seat.t||0,.6);
    if(s.selfToss===p.idx&&s.tossSkill===id)set('follow','手动补拍',c.mirage?.follow||0,c.mirage?.follow>0?1.6:0);
    if(e?.k==='paperCart')set('active',e.air?'飞车':e.rolling?'刹车／改道':'再按发车',e.t,14,e.n);
    if(e?.k==='paperPuppet'){
      const travel=m.courtMode!=='3d'&&e.rider&&entity(m,p,'paperCart')?.travelDir;
      set(e.n?'active':'spent',!e.n?'谢场':travel?travel>0?'随车快抽':'随车挑深':e.rider?'乘车待命':e.air?'腾空':'待命',e.t,16,e.n);
    }
    if(e?.k==='paperStage')set('active',e.flipAt!=null&&e.age-e.flipAt<.48?'翻板中':'再按翻板',e.t,14,e.n);
    if(e?.k==='paperCart'||e?.k==='paperPuppet'||e?.k==='paperStage')out.maxCharges=2;
    if(id==='luchao'){
      const r=Y.botanyButtonRecipe(m,p),plant=Y.botanyTarget(m,p);
      if(plant){
        const cues={pitcher:'等吞球',gate:'靠近地莲',roller:'靠近卷柏',glider:'伞下起跳'};
        set('active',plant.stage===2?(recast?Y.skillRecastText(m,p,id):cues[plant.recipe]||'已成熟'):plant.stage?'幼苗':'种子',plant.t,18,Y.botanySpecies[plant.recipe].uses?plant.n:null);
        if(plant.recipe==='pitcher')out.maxCharges=Y.botanySpecies.pitcher.uses;
      }
      if(!r)out.label='集齐三拍';
    }
    if(id==='xingmen'){
      const gates=(m.ents||[]).filter(e=>e.k==='gate'&&e.o===p.idx&&e.t>0);
      if(gates.length){const free=2-m.ents.filter(e=>e.k==='gate'&&e.t>0).length;set('active',free?'布置第二门':'双门连通',gates[0].t,Y.SKILLS.xingmen.dur,free);}
    }
    if(id==='xingyin'&&!Y.botanyRecipe(c.garden?.notes))out.label='集齐三拍';
    if(id==='xingyin'&&c.garden?.vines){
      const bank=c.garden.vines;const next=(m.ents||[]).find(e=>e.k==='siphonVine'&&e.o===p.idx);
      set('active',bank.placed<3?'余'+(3-bank.placed)+'根':'守候腾空',bank.placed<3?bank.window:next?.t||0,bank.placed<3?Y.siphonVine.window:Y.siphonVine.life,3-bank.placed);
    }
    if(id==='qianhua'){
      const jaw=(m.ents||[]).find(e=>e.k==='mouthFlower'&&e.o===p.idx);
      if(jaw){
        const life=Y.mouthFlowerLife;
        if(jaw.rooted)set('active','可咬'+(life.bites-jaw.biteCount)+'次',jaw.t,life.rootLife,life.bites-jaw.biteCount);
        else if(jaw.rootStart!=null)set('active','扎根中',Math.max(0,life.rootDelay-(jaw.age-jaw.rootStart)),life.rootDelay);
        else if(jaw.stage===2)set('active','成熟',0,0);
        else set('active','生长中',life.mature-jaw.age,life.mature);
      }
    }
    const helper=Y.assistKinds[id]&&entity(m,p,Y.assistKinds[id]);
    if(helper&&helper.t>0&&(helper.n??1)>0&&!helper.climb){
      if(helper.guardUntil>helper.age)set('active','截击中',helper.guardUntil-helper.age,Y.assistRules.window,out.charges);
      else if(helper.guardReset>helper.age)out.label='收拍中';
      else if(recast)out.label=id==='jiezou'&&c.teacher?.reply?'反击就绪':'按键截击';
    }
    if(out.active)out.ratio=out.total>0?clamp(out.remaining/out.total,0,1):1;
    const placementOpen=Y.skillPlacementOpen(m,id);
    if(recast){
      const buffer=id==='tangqiu'?Y.ranranRules.step.duration:m.courtMode==='3d'?.1:.22;
      out.wait=Math.max(p.skillCd||0,Y.skillStageWait(m,p,id));
      out.canAct=(m.phase==='rally'||['xingyin','xingmen'].includes(id)&&placementOpen)&&out.wait<=buffer;
      if(out.wait>0){
        out.phase='waiting';
        if(out.wait!==Infinity)out.label=out.canAct?'可提前按':'等待衔接';
      }
    }
    else if(!out.active||id==='fanshe'||placementOpen){
      const ground=['yuyue','liubai','ouzhou','jiezou','tangqiu','chuanmen'].includes(id);
      out.canAct=!!m.skillsOn&&(m.phase==='rally'||placementOpen||m.phase==='serve'&&!m.serving&&id==='ganggan')&&(p.skillCd||0)<=0&&(p.energy||0)>=cost&&(!ground||p.onGround);
    }
    if(prepared&&!recast)out.canAct=false;
    if(out.canAct&&!recast){
      if(['ganggan','jiepan','qiquan'].includes(id))out.canAct=id==='ganggan'?!p.market?.bet:!!p.market&&(id==='jiepan'?p.market.coins>=60&&!entity(m,p,'packet'):p.market.coins>=50&&!b.gold);
      else {const check=m.castCheck?m:Object.setPrototypeOf({...m,inputs:m.inputs||m.players.map(()=>Y.blankInput())},P);out.canAct=!check.castCheck(p,id);}
    }
    if(d.portraitSkill){
      const why=Y.photoReason(m,p,id),left=(c.sketch?.[id+'Until']||0)-t;
      out.label=why||(left>0?'可用 '+Math.min(Y.sketchRules.window,left).toFixed(1)+'秒':'可施放');
      if(id==='gaifeng'&&!why){
        const stage=Y.rewriteStage(m,p,c.sketch);
        if(stage==='flight'){
          const remaining=c.seenStroke.until-t;
          set('follow','补改 '+Math.max(.1,remaining).toFixed(1)+'秒',remaining,Y.sketchRules.window);
          out.ratio=clamp(remaining/Y.sketchRules.window,0,1);
        }else out.label=stage==='prepare'?'可预写':'立即改拍';
      }
      out.canAct=!why&&!!m.skillsOn&&p.energy>=cost&&p.skillCd<=0&&!p.buff?.jawBind;
    }
    if(id==='fanshe'&&out.active&&out.canAct)out.label='增设 '+(d.cost||100);
    if(m.phase!=='rally'&&out.active&&!out.canAct)out.label='待发球';
    if(m.cupRules&&p.idx===0&&!recast&&!prepared){
      if(m.phase==='serve'&&m.cupRules.opening(id)&&!m.serving){
        out.canAct=true;out.label=m.cupRules.q.preselect===id?'已预选':'发球预选';
      }else if(m.cupRules.q.adjust?.id===id)out.label='再按改向';
      else if(out.canAct){
        const bill=m.cupRules.quote(id);
        if(bill.source)out.label=({battery:'电池',bloodEngine:'燃体',sparkDebt:'借能'})[bill.source]+' '+Math.ceil(cost);
      }
    }
    if(p.buff?.jawBind>0||!m.skillsOn)out.canAct=false;
    return out;
  };
  // Shared by both control surfaces, including the other seat's network view.
  Y.skillFollowUpAvailable=function(m,p,id,phase){
    if(!m?.skillsOn||!p||p.buff?.jawBind>0)return false;
    if(!Y.SKILLS[id]?.recast&&!(id==='fanshe'&&p.cnt?.reflectorFreeBoard))return false;
    const state=phase||Y.skillState(m,p,id);
    if(!state?.canAct)return false;
    if(id==='fanshe')return !!p.cnt?.reflectorFreeBoard;
    if(!state.recast||!Y.skillRecastReady(m,p,id))return false;
    const buffer=m.courtMode==='3d'?.10:.22;
    return (p.skillCd||0)<=buffer&&state.wait<=buffer;
  };
  const meters={yihan:['险救',1],dishui:['水滴',3],biaochi:['顶点',3],hudie:['蝶结',3],zheteng:['旺火',1],yekong:['双星',2],jixie:['过载',3],liansha:['连胜',0],rizhi:['编译',1],qiandao:['习惯',3],jihui:['金币',0],canying:['折影',2],kandong:['布局',2],shihua:['采样',3],dingzhou:['旋力',3],gongxiu:['回体',6],lvyue:['底片',2],moyun:['积墨',2],qiuyou:['热手',3],guance:['缓存',Y.yunhengRules.cache.max],kejian:['兴奋',10],hecai:['喝彩',Y.circusRules.encore.max]};
  Y.skillPassiveState=function(m,p){
    if(p?.passive==='suxieben')return {label:'写生',value:Math.max(0,Math.ceil((p.cnt.drawReady||0)-m.time)),max:0};
    if(p?.passive==='jiyao')return {label:'谢幕',value:m.shuttle?.selfToss===p.idx&&['tianan','fanlun'].includes(m.shuttle.tossSkill)?1:0,max:1};
    if(p?.passive==='moyun'&&Y.clubInkCharges(p)>0)return {label:'墨涌',value:Y.clubInkCharges(p),max:0};
    if(p?.cnt?.garden)return {label:p.cnt.garden.vines?'锁谱':'花谱',value:Y.botanyNotation(p.cnt.garden.notes)||'—',max:0};
    const spec=meters[p?.passive];if(!spec)return null;
    const c=p.cnt||{},n=c.nv||{},b=p.buff||{},cl=c.club||{},count=k=>(m.ents||[]).filter(e=>e.o===p.idx&&e.k===k&&e.t>0).length;
    let value=c.passiveMeter;
    if(value==null)value=({yihan:c.savedBonus||0,dishui:count('drop'),biaochi:count('geoNode'),hudie:count('bow'),zheteng:b.cookFire>0?1:0,yekong:c.starCount||0,jixie:Math.ceil(b.overclock||0),liansha:c.streak||0,rizhi:c.compile||0,qiandao:count('sign'),jihui:p.market?.coins||0,canying:c.mirage?.focus||0,kandong:c.teacher?.layers||0,shihua:[1,2,4].filter(bit=>(n.samples||0)&bit).length,dingzhou:n.spin||0,gongxiu:Math.max(0,6-(n.pressureRest||0)),lvyue:n.frames||0,moyun:cl.inkReady?2:cl.inkCount||0,qiuyou:cl.hot?3:cl.possessions||0,guance:cl.cache||0,kejian:Math.ceil(c.school?.excited||0),hecai:c.circus?.encore||0})[p.passive]||0;
    return {label:spec[0],value,max:spec[1]};
  };
  // A few numbers per player; no duplicate histories, trajectories or UI text.
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){const k=pack(m);if(k&&m.courtMode!=='3d')k.phase2d=m.players.map(p=>[Y.skillPassiveState(m,p)?.value||0,Math.round((p.cnt.gravLeft||0)*100)/100,Math.round((p.cnt.cloud?.t||0)*100)/100]);return k;};
  Y.skUnpack=function(v,a,b,u){unpack(v,a,b,u);const k=b??a;v.players.forEach((p,i)=>{delete p.cnt.passiveMeter;if(k?.phase2d?.[i]){const q=k.phase2d[i];p.cnt.passiveMeter=q[0];p.cnt.gravLeft=q[1];if(p.cnt.cloud)p.cnt.cloud.t=q[2];}});};
  const point=P.scorePoint;
  P.scorePoint=function(...args){const result=point.apply(this,args);if(this.courtMode!=='3d'&&this.phase!=='rally')for(const p of this.players)p.cnt.skillBuffer=null;return result;};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 小红 · 作图：顶点是公共材料，点守线、线变角、面色散。 */
(function(G){
  'use strict';const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp}=Y,ids=new Set(['fanshe','zipao','pingyi']);
  const old={};for(const k of ['mods','skHitQ','skShot','afterHit','skControl','skShuttle','skStep','skReset','rePred','touchShuttle'])old[k]=P[k];
  const xyz=(x,y,z=0)=>({x,y,z}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
  const reflector=Y.REFLECTOR;
  const bouncePace=.16, prismLinePace=.15, lineSpeed=18, prismRange=4.8;
  const pos=(q)=>xyz(q.x,q.y,q.z||0);
  const between=(a,b,u)=>xyz(Y.lerp(a.x,b.x,u),Y.lerp(a.y,b.y,u),Y.lerp(a.z||0,b.z||0,u));
  const readyPrism=(m,owner)=>m.ents.find(e=>e.k==='geoPlane'&&e.o===owner&&e.t>0&&e.age>=e.warm);
  const chargeTime=(p)=>p.cnt?.reflectorChargeTime||0;
  Y.reflectorCharges=(p)=>Math.max(0,reflector.charges-Math.ceil(Math.max(0,chargeTime(p)-1e-9)/reflector.recharge));
  Y.geometryInside=function(m,e,q){
    if(q.y<.15||q.y>3.8)return false;
    const spatial=m.courtMode==='3d',v=spatial?(q.z||0):q.y,ay=spatial?e.az:e.ay,by=spatial?e.bz:e.by,cy=spatial?e.cz:e.cy;
    const den=(by-cy)*(e.ax-e.cx)+(e.cx-e.bx)*(ay-cy);if(Math.abs(den)<.05)return false;
    const a=((by-cy)*(q.x-e.cx)+(e.cx-e.bx)*(v-cy))/den,b=((cy-ay)*(q.x-e.cx)+(e.ax-e.cx)*(v-cy))/den;
    return a>=-.015&&b>=-.015&&a+b<=1.015;
  };
  Y.geometryEntry=function(m,e,from,to){
    const spatial=m.courtMode==='3d',v=q=>spatial?(q.z||0):q.y,ay=spatial?e.az:e.ay,by=spatial?e.bz:e.by,cy=spatial?e.cz:e.cy;
    const den=(by-cy)*(e.ax-e.cx)+(e.cx-e.bx)*(ay-cy);if(Math.abs(den)<.05)return null;
    const weights=q=>{const a=((by-cy)*(q.x-e.cx)+(e.cx-e.bx)*(v(q)-cy))/den,b=((cy-ay)*(q.x-e.cx)+(e.ax-e.cx)*(v(q)-cy))/den;return[a,b,1-a-b,q.y-.15,3.8-q.y];};
    const a=weights(from),b=weights(to);let lo=0,hi=1;
    for(let i=0;i<a.length;i++){const d=b[i]-a[i];if(Math.abs(d)<1e-9){if(a[i]<0)return null;continue;}const t=-a[i]/d;if(d>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null;}
    return xyz(Y.lerp(from.x,to.x,lo),Y.lerp(from.y,to.y,lo),Y.lerp(from.z||0,to.z||0,lo));
  };
  P.geometryNodes=function(p){return this.entsOf('geoNode',p.idx).filter(e=>e.t>0);};
  P.geometryBoards=function(p){return this.geometryNodes(p).filter(e=>e.guard>0);};
  P.geometrySteady=function(p){return this.skillsOn&&this.phase==='rally'&&this.hasPassive(p,'biaochi')&&Math.hypot(p.vx,p.vz||0)<2.5&&this.geometryNodes(p).some(e=>distance(e,xyz(p.x+p.dir*.6,p.y+C.SHOULDER,p.z||0))<1.05);};
  P.mods=function(p){const M=old.mods.call(this,p);if(this.geometrySteady(p)){M.timing*=1.18;M.reach*=1.08;}return M;};
  P.skHitQ=function(p,q,ctx){q=old.skHitQ.call(this,p,q,ctx);const s=this.shuttle;if(!ctx.serve&&!ctx.device&&!ctx.ownSide&&s.lastHitter!==p.idx&&s.crossedNet&&this.geometrySteady(p))q=Math.max(q,.84);return q;};
  P.geometryNode=function(p,x,y,z=0){
    const q=xyz(p.side*clamp(p.side*x,.55,this.halfOf(p.idx)-.4),clamp(y,.75,3.5),clamp(z,-2.35,2.35));
    const nodes=this.geometryNodes(p).filter(e=>!e.guard);
    const near=nodes.find(e=>distance(e,q)<.75);
    if(near){Object.assign(near,q,{t:10,age:0});return near;}
    if(nodes.length>=3)this.dropEnt(nodes[0]);
    return this.addEnt('geoNode',p.idx,q.x,q.y,10,{z:q.z});
  };
  P.geometryCheck=function(p,id){
    if(id==='fanshe'){
      if(Y.reflectorCharges(p)<=0)return '反射板充能中';
      if(this.geometryBoards(p).length>=reflector.maxBoards)return '场上已有三块反射板';
      return null;
    }
    if(id==='zipao')return this.entOf('geoLineReady',p.idx)?'折线已备好':this.shuttle.ctl?.k==='geoLine'&&this.shuttle.ctl.o===p.idx?'折线出球中':null;
    return this.entOf('geoPlane',p.idx)?'三角区仍在':null;
  };
  function boardPosition(m,p,v){
    const at=m.skillTarget(p,'fanshe',v),space=m.courtMode==='3d',z=space?(at.z??p.z??0):0;
    const boards=m.geometryBoards(p),offsets=[[0,0,0],[p.dir,0,0],[-p.dir,0,0],[0,1,0],[0,-1,0]];
    if(space)offsets.push([0,0,1],[0,0,-1]);
    const points=offsets.map(([dx,dy,dz])=>xyz(p.side*clamp(p.side*(at.x+dx),.65,m.halfOf(p.idx)-.4),clamp(at.y+dy,.75,3.5),clamp(z+dz,-2.35,2.35)));
    return points.find(q=>!boards.some(e=>distance(e,q)<.8))||points[0];
  }
  P.reflectorPosition=function(p,v){return boardPosition(this,p,v);};
  P.geometryTriangle=function(p){
    const spatial=this.courtMode==='3d',nodes=this.geometryNodes(p).filter(e=>Math.hypot(e.x-p.x,spatial?e.z-(p.z||0):e.y-1.7)<3.4).slice(-2);
    let a=xyz(p.x,spatial?.1:.45,p.z||0),b=nodes[0]?xyz(nodes[0].x,nodes[0].y,nodes[0].z):null,c=nodes[1]?xyz(nodes[1].x,nodes[1].y,nodes[1].z):null;
    const center=nodes.length?{x:(p.x+nodes.reduce((n,e)=>n+e.x,0))/(nodes.length+1),z:((p.z||0)+nodes.reduce((n,e)=>n+e.z,0))/(nodes.length+1)}:{x:p.x,z:p.z||0};
    const radius=(spatial?1.65:1.05)+nodes.length*.35,area=b&&c?Math.abs((b.x-a.x)*((spatial?c.z:c.y)-(spatial?a.z:a.y))-(c.x-a.x)*((spatial?b.z:b.y)-(spatial?a.z:a.y))):0;
    if(area<1.1){
      a=xyz(center.x-radius,.3,center.z-(spatial?radius*.7:0));b=xyz(center.x+radius,.3,center.z-(spatial?radius*.7:0));c=xyz(center.x,3.1+nodes.length*.25,center.z+(spatial?radius*.85:0));
    }
    for(const q of [a,b,c]){q.x=p.side*clamp(p.side*q.x,.4,this.halfOf(p.idx)-.25);q.z=clamp(q.z,-2.5,2.5);q.y=clamp(q.y,.3,3.6);}
    // At a sideline, clipping cannot collapse the field into a line.
    const area2=Math.abs((b.x-a.x)*((spatial?c.z:c.y)-(spatial?a.z:a.y))-(c.x-a.x)*((spatial?b.z:b.y)-(spatial?a.z:a.y)));
    if(area2<.5){const x=p.side*clamp(p.side*center.x,1.6,this.halfOf(p.idx)-1.5),z=clamp(center.z,-1.2,1.2);a=xyz(x-1,.3,z-.8);b=xyz(x+1,.3,z-.8);c=xyz(x,3.3,z+.9);}
    return {a,b,c,nodes};
  };
  P.geometryCast=function(p,id,v){
    if(id==='fanshe'){
      const at=boardPosition(this,p,v);
      const fast=p.cupSignature==='fanshe';
      this.addEnt('geoNode',p.idx,at.x,at.y,reflector.duration+(fast?4:0),{
        ...(p.cupCraft==='fanshe'&&p.cnt.reflectorFreeBoard&&(this.inputs[p.idx].move<-.25||v.x<-.25)?{cupPass:true}:{}),
        z:at.z,guard:1,warm:reflector.warmup*(fast?.5:1),depth:clamp(this.halfOf(1-p.idx)-p.side*at.x,1,5.8),
        lane:this.courtMode==='3d'?this.shotTarget(p,'clear').z:0
      });
      p.cnt.reflectorChargeTime=chargeTime(p)+reflector.recharge;
      // The paid placement reserves exactly one free placement, even across points.
      p.cnt.reflectorFreeBoard=!p.cnt.reflectorFreeBoard;
      this.proc(p,id,'反射板 ×'+this.geometryBoards(p).length);
    }else if(id==='zipao'){
      this.addEnt('geoLineReady',p.idx,p.x,p.y+1.7,Y.SKILLS.zipao.dur,{z:p.z||0,n:1});this.proc(p,id,this.courtMode==='3d'?'线 · 下一拍经顶点折向':'折点抢攻 · 下一拍');
    }else{
      const {a,b,c,nodes}=this.geometryTriangle(p);for(const e of nodes)if(!e.guard)this.dropEnt(e);
      this.addEnt('geoPlane',p.idx,(a.x+b.x+c.x)/3,1.5,7,{z:(a.z+b.z+c.z)/3,ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z,cx:c.x,cy:c.y,cz:c.z,warm:.35,n:nodes.length===2?2:1,max:nodes.length===2?2:1,vertices:nodes.length});
      this.proc(p,id,'三角棱镜 · 可折射'+(nodes.length===2?'两次':'一次'));
    }
  };
  const shortShot=type=>['drop','net','tumble','block','slice'].includes(type);
  function traceExit(m,from,{vx,vy,vz},env,record=false){
    return m.courtMode==='3d'?Y.simulate3D({...from,vx,vy,vz,netHit:false},env,record):
      Y.simulate(from.x,from.y,vx,vy,6,record,false,env);
  }
  function geometryExit(m,p,from,target,targetZ,type,bend=false){
    const space=m.courtMode==='3d',env={...m.physEnv()};
    if(m.shuttle.nf){delete env.spin;delete env.curve;delete env.paper;}
    if(m.shuttle.grav?.o!==p.idx&&env.g<0){env.g=m.env.g||1;delete env.ceil;}
    const angle=shortShot(type)?(bend?20:28):type==='lift'?54:['smash','halfsmash','drive','kill'].includes(type)?14:bend?26:44;
    const flightType=bend&&type==='clear'?'flatclear':type;
    const v=space?Y.solveShot3D(from,{x:target,z:targetZ},flightType,.88,env):
      (()=>{const [vx,vy]=m.launchFrom(from.x,from.y,p.dir,angle,Math.abs(target),.13,env);return {vx,vy,vz:0};})();
    if(!Number.isFinite(v.vx+v.vy+v.vz)||Math.hypot(v.vx,v.vy,v.vz)>(space?58:88))return null;
    const flight=traceExit(m,from,v,env);
    if(flight.netHit||flight.landX*p.dir<.3||flight.landX*p.dir>m.halfOf(1-p.idx)-.1||space&&Math.abs(flight.landZ)>2.5)return null;
    return v;
  }
  function prismCorner(m,e,from,to){
    const space=m.courtMode==='3d';
    const center=xyz(e.x,space?clamp(from.y+.3,.8,3.3):(e.ay+e.by+e.cy)/3,e.z||0);
    const vertices=[xyz(e.ax,space?center.y:e.ay,e.az),xyz(e.bx,space?center.y:e.by,e.bz),xyz(e.cx,space?center.y:e.cy,e.cz)];
    const span=Math.max(distance(from,to),.001);
    // Pick an interior point off the incoming line so the prism adds a visible corner.
    const offPath=q=>(distance(from,q)+distance(q,to)-span);
    return vertices.map(v=>between(center,v,.38)).reduce((best,q)=>offPath(q)>offPath(best)?q:best,center);
  }
  // 侧视场只在己方折转。抽球和下压都用真实的过网高度与落点校验。
  function foldRoute(m,p,from,intercept){
    const plane=readyPrism(m,p.idx),candidates=[];
    for(const e of m.geometryNodes(p)){
      if(e===intercept||e.hitT===m.time||distance(e,from)<.24)continue;
      if(e.guard&&(e.cupPass||e.age<e.warm))continue;
      candidates.push({...pos(e),id:e.id,...(e.guard?{board:1}:{})});
    }
    // 已展开的镜面也能提供高点。由两个旧顶点架镜后仍可直接接折线。
    if(plane){
      const top=[xyz(plane.ax,plane.ay),xyz(plane.bx,plane.by),xyz(plane.cx,plane.cy)]
        .sort((a,b)=>b.y-a.y||distance(a,from)-distance(b,from))[0];
      if(distance(top,from)>.08&&plane.t>distance(top,from)/22+.05)
        candidates.push({...top,prism:plane.id});
    }
    candidates.sort((a,b)=>b.y-a.y||distance(a,from)-distance(b,from));
    const peak=candidates.shift(),route=[];
    if(peak){
      if(intercept?.guard&&from.y>peak.y)return route;
      if(intercept?.guard&&candidates.some(q=>q.board)){
        // 连板仍逐块触发，首板已完成截击，只访问其余板一次。
        route.push(...candidates.filter(q=>q.board).reverse());
      }else{
        // 只借顺路的一折，避免为了连点反向绕场。能借镜时优先染色。
        const via=candidates.find(q=>q.prism&&distance(q,peak)>.12)||
          candidates.find(q=>distance(q,peak)>.35&&distance(from,q)+distance(q,peak)<distance(from,peak)+.5);
        if(via)route.push(via);
      }
      route.push(peak);
    }
    return route;
  }
  function foldAttack(m,p,from,intercept){
    const route=foldRoute(m,p,from,intercept);
    const end=route.at(-1)||from,attack=!!(route.length||intercept),half=m.halfOf(1-p.idx);
    const depth=clamp(attack?5.6-(end.y-1.9)*2.2+(p.side*end.x-2.2)*.35:5.45,2.25,half-.42);
    const env={...m.physEnv()};
    if(m.shuttle.nf){delete env.spin;delete env.curve;delete env.paper;}
    const target=p.dir*depth;
    const v=Y.sideReturn2D(m,p,env,depth,attack?38:30,.28,end)||
      geometryExit(m,p,end,target,0,'drive')||geometryExit(m,p,end,target,0,'lift');
    if(!v)return null;
    return {...v,route,target,targetZ:0,attack:true,type:attack&&v.vy<-.5?'halfsmash':'drive'};
  }
  P.geometryLinePlan=function(p,shot,from=pos(this.shuttle),boardRoute=[]){
    if(this.courtMode!=='3d')return foldAttack(this,p,from);
    const start=boardRoute.at(-1)||from;
    const flight=traceExit(this,start,shot,this.physEnv());
    const short=shortShot(shot.type);
    const target=p.dir*clamp(flight.landX*p.dir+(short?-.35:.35),short?.72:1.2,this.halfOf(1-p.idx)-.35);
    const targetZ=clamp(flight.landZ??0,-2.35,2.35);
    const nodes=this.geometryNodes(p).filter(e=>!e.guard&&e.hitT!==this.time&&distance(e,start)>.75&&distance(e,start)<prismRange)
      .sort((a,b)=>p.side*b.x-p.side*a.x||a.id-b.id).slice(0,2);
    const route=nodes.map(e=>({...pos(e),id:e.id}));
    if(!route.length)route.push(xyz(p.side*clamp(p.side*(start.x+p.dir*1.1),.6,this.halfOf(p.idx)-.4),clamp(start.y+.65,1.5,3.5),start.z));
    const last=route.at(-1),plane=readyPrism(this,p.idx);
    if(plane){
      const corner=prismCorner(this,plane,last,xyz(target,1.4,targetZ)),gap=distance(last,corner);
      const path=[...boardRoute,...route,corner],length=path.reduce((n,q,i)=>n+distance(q,path[i-1]||from),0);
      if(gap>.16&&gap<=prismRange&&plane.t>length/14+.06){
        const v=geometryExit(this,p,corner,target,targetZ,shot.type,true);
        if(v)return {...v,route:[...route,{...corner,prism:plane.id}],target,targetZ};
      }
    }
    const v=geometryExit(this,p,last,target,targetZ,shot.type);
    return v?{...v,route,target,targetZ}:null;
  };
  P.skShot=function(p,shot,ctx){
    old.skShot.call(this,p,shot,ctx);const s=this.shuttle;
    if(!this.skillsOn||this.phase!=='rally'||ctx.serve||ctx.device||ctx.ownSide||this.cloneHitting||s.lastHitter!==1-p.idx||!s.crossedNet||s.x*p.side<.25||s.selfToss===p.idx||!this.entOf('geoLineReady',p.idx))return;
    const plan=this.geometryLinePlan(p,shot);
    if(!plan)return;
    if(plan.attack)Object.assign(shot,{type:plan.type,vx:plan.vx,vy:plan.vy,reason:null});
    ctx.geoLine=plan;ctx.skill='zipao';ctx.newcomerSolved=true;
  };
  const nextShot={clear:'drop',drop:'smash',smash:'clear'};
  const previousShot={clear:'smash',smash:'drop',drop:'clear'};
  // Resolve the physical key once, before a stroke is buffered or a 3D auto-jump is chosen.
  Y.prismShotButton=function(buff,btn){
    if(buff.prismScrambleA>0)return nextShot[btn]||btn;
    if(buff.prismScrambleB>0)return previousShot[btn]||btn;
    return btn;
  };
  function applySpectrum(m,receiver,index){
    const hue=Y.PRISM_SPECTRUM[index],b=receiver.buff;
    switch(hue.effect){
      case '灼烧': m.spend(receiver,hue.loss); b.prismBurn=hue.duration; break;
      case '眩晕': b.prismDizzy=hue.duration; break;
      case '耀眼': b.prismGlare=hue.duration; break;
      case '荆棘': b.prismThorns=hue.duration; receiver.jumpBuffer=0; break;
      case '错乱':
        b.prismScrambleA=0; b.prismScrambleB=0;
        b[m.random()<.5?'prismScrambleA':'prismScrambleB']=hue.duration;
        break;
      case '冰冻': b.prismFrost=hue.duration; break;
      case '除魔': receiver.energy=Math.max(0,receiver.energy-hue.loss); break;
    }
    m.proc(receiver,'pingyi',hue.notice,{spectrum:index});
  }
  function paintRainbow(m,plane,entry){
    m.shuttle.rainbow={o:plane.o,start:m.time,hit:m.hitCount};
    plane.hitT=m.time;
    m.addEnt('geoPulse',plane.o,entry.x,entry.y,.32,{z:entry.z,prism:1});
  }
  function hitReflector(m,p,board,contact,count){
    const nodes=m.geometryNodes(p).filter(e=>!e.guard);
    const replaced=nodes.find(e=>distance(e,board)<.75)||(nodes.length>=3?nodes[0]:null);
    if(replaced)m.dropEnt(replaced);
    board.guard=0;board.hitT=m.time;board.t=Math.min(board.t,10);
    m.addEnt('geoShards',p.idx,contact.x,contact.y,.45,{z:contact.z,bounces:count});
    m.proc(p,'fanshe',count===1?'反射回球':'连板加速 ×'+count);
  }
  const distanceRate=.025,distanceCap=.32;
  const distanceBoost=metres=>Math.min(distanceCap,metres*distanceRate);
  // Carry the distance earned on the relay into free flight. Both use metres in court space.
  function startGeoFlight(s,metres,bounces,prism){
    s.geoBase=1+bouncePace*bounces+(prism?prismLinePace:0);
    s.geoPace=s.geoBase+distanceBoost(metres);
  }
  function routeSpeed(m,c,bounces){
    if(c.attack)return 23+3*bounces;
    if(!bounces&&!c.route.some(q=>q.board))return lineSpeed;
    const outletSpeed=Math.hypot(c.vx,c.vy,c.vz)*(m.courtMode==='3d'?Y.COURT3D.flightPace:1);
    return Math.min(12+4*bounces,outletSpeed)*(1+bouncePace*(bounces-1));
  }
  function setGeometrySegment(s,c){
    const next=c.route[c.segment];
    c.x0=s.x;c.y0=s.y;c.z0=s.z||0;
    c.x=next.x;c.y=next.y;c.z=next.z;
    c.t=c.T=next.duration;
    s.vx=(c.x-c.x0)/c.T;s.vy=(c.y-c.y0)/c.T;s.vz=(c.z-c.z0)/c.T;
    s.speed=Math.hypot(s.vx,s.vy,s.vz);
  }
  function timeGeometryRoute(m,c){
    let origin=pos(m.shuttle),bounces=c.bounces,prism=!!m.shuttle.rainbow,metres=c.travel,total=0;
    for(let i=c.segment;i<c.route.length;i++){
      const q=c.route[i];
      const length=distance(origin,q);metres+=length;
      const bonus=bounces||prism?distanceBoost(metres):0;
      const speed=routeSpeed(m,c,bounces),base=q.board||q.prism?speed:Math.max(lineSpeed,speed);
      q.duration=Math.max(C.DT,length/(base*(1+bonus)));
      q.metres=metres;prism||=!!q.prism;
      total+=q.duration;
      if(q.board){
        const board=m.ents.find(e=>e.id===q.id);
        // A board selected at interception remains present until the ball reaches it.
        if(board)board.t=Math.max(board.t,total+2*C.DT);
        bounces++;
      }
      origin=q;
    }
    const fx=m.ents.find(e=>e.id===c.fx);
    if(fx)fx.t=Math.max(fx.t,total+.45);
    setGeometrySegment(m.shuttle,c);
  }
  function finishFold(m,p,c){
    const s=m.shuttle;
    const kind=s.rainbow?'借镜':c.bounces?'借板':c.route.length?'折点':'';
    const action=s.vy<-.5&&kind?'下压':'快抽';
    m.proc(p,'zipao',kind+action+' · 出球');
    m.addEnt('geoPulse',p.idx,s.x,s.y,.24,{attack:1,prism:s.rainbow?1:0,vx:s.vx,vy:s.vy});
  }
  function startGeometryRoute(m,p,plan,line,boards=[],ctx){
    const s=m.shuttle,from=pos(s),route=[...boards,...plan.route];
    if(line){
      const spent=new Set(plan.route.filter(q=>q.id&&!q.board).map(q=>q.id));
      for(const e of m.geometryNodes(p))if(!e.guard&&spent.has(e.id))m.dropEnt(e);
      m.dropEnt(line);
    }
    if(!route.length){
      // 没有可用折点就从实际触球位置直接出球。
      if(ctx.hitEvent?.device)ctx.hitEvent.displaySpeed=s.speed*m.shuttleScale()*C.SPEED_DISPLAY;
      finishFold(m,p,{route,bounces:s.geoReflect?1:0});
      return;
    }
    const first=route[0];
    const fx=m.addEnt('geoRoute',p.idx,from.x,from.y,.85,{
      z:from.z,ax:from.x,ay:from.y,az:from.z,bx:first.x,by:first.y,bz:first.z,
      cx:plan.target,cy:.08,cz:plan.targetZ,route,prism:s.rainbow?1:0
    });
    s.ctl={k:'geoLine',o:p.idx,route,segment:0,bounces:s.geoReflect?1:0,travel:0,
      vx:plan.vx,vy:plan.vy,vz:plan.vz,fx:fx.id,...(plan.attack?{attack:1}:{})};
    timeGeometryRoute(m,s.ctl);
    m.routeContact(ctx.hitEvent,ctx.hitEvent?.skill,ctx);
    s.ver++;m.rePred();
    if(plan.attack){
      // 用真实的自由飞行轨迹画出球方向，低点抬球时提示线也会越过网带。
      const pts=m.pred.pts;
      fx.arc=[.2,.4,.6,.8].map(t=>{const v=pts[Math.floor(t*(pts.length-1))];return [v.x,v.y,0];});
      fx.t=Math.max(.46,m.pred.t0-m.time+.28);
    }else if(line)m.proc(p,'zipao',route.some(q=>q.prism)?'借棱镜转角':'折线转角');
  }
  P.afterHit=function(p,shot,q,ctx){
    const s=this.shuttle,manual=this.skillsOn&&this.phase==='rally'&&!ctx.serve&&!ctx.device&&!ctx.ownSide&&!this.cloneHitting&&s.lastHitter===1-p.idx&&s.crossedNet&&s.selfToss!==p.idx,from=pos(s);
    const rainbow=s.rainbow;
    const trigger=manual&&rainbow?.o===1-p.idx&&rainbow.hit===this.hitCount;
    s.rainbow=null;s.geoReflect=null;s.geoPace=1;s.vinePace=null;
    old.afterHit.call(this,p,shot,q,ctx);
    if(trigger)applySpectrum(this,p,Y.prismIndex(rainbow.start,this.time));
    if(manual&&ctx.geoLine)startGeometryRoute(this,p,ctx.geoLine,this.entOf('geoLineReady',p.idx),[],ctx);
    if(manual&&q>=.55&&this.hasPassive(p,'biaochi')){
      this.geometryNode(p,from.x,from.y,from.z);this.passiveCue(p);
    }
  };
  P.geometryPrediction=function(){
    const s=this.shuttle,c=s.ctl;
    if(c?.k!=='geoLine')return;
    const timeToExit=c.route.slice(c.segment+1).reduce((t,q)=>t+q.duration,c.t);
    this.pred={...traceExit(this,c.route.at(-1),c,this.physEnv(),true),t0:this.time+timeToExit,hidden:false};
  };
  P.rePred=function(...args){if(this.shuttle.ctl?.k==='geoLine')return this.geometryPrediction();return old.rePred.apply(this,args);};
  P.skControl=function(dt){
    const s=this.shuttle,c=s.ctl;
    if(c?.k!=='geoLine')return old.skControl.call(this,dt);
    const p=this.players[c.o];
    let left=dt;
    while(left>1e-9&&s.ctl===c){
      const q=c.route[c.segment],travel=Math.min(left,c.t),from=pos(s);
      const to=between(xyz(c.x0,c.y0,c.z0),q,1-(c.t-travel)/c.T);
      const plane=!s.rainbow&&readyPrism(this,c.o);
      const entry=plane&&Y.geometryEntry(this,plane,from,to);
      if(entry){
        paintRainbow(this,plane,entry);
        if(c.bounces>0&&!c.attack){
          const inside=prismCorner(this,plane,entry,q);
          const bend=between(entry,inside,Math.min(1,.75/Math.max(distance(entry,inside),.01)));
          if(distance(bend,entry)>.08&&distance(bend,q)>.08){
            left-=travel*clamp(distance(from,entry)/Math.max(distance(from,to),1e-9),0,1);
            c.travel+=distance(xyz(c.x0,c.y0,c.z0),entry);
            Object.assign(s,entry);
            c.route.splice(c.segment,0,{...bend,prism:plane.id});
            timeGeometryRoute(this,c);s.ver++;this.rePred();
            continue;
          }
        }
      }
      Object.assign(s,to);
      c.t-=travel;left-=travel;
      if(c.t>1e-9)break;
      if(c.attack&&q.prism&&!s.rainbow&&plane?.id===q.prism)paintRainbow(this,plane,to);
      if(q.board){
        const board=this.ents.find(e=>e.id===q.id);
        c.bounces++;
        if(board)hitReflector(this,p,board,to,c.bounces);
      }else if(!c.attack||c.segment+1<c.route.length)this.addEnt('geoPulse',c.o,s.x,s.y,.27,{z:s.z,prism:q.prism?1:0});
      c.travel=q.metres;
      if(++c.segment<c.route.length){setGeometrySegment(s,c);continue;}
      if(c.bounces||s.rainbow){
        startGeoFlight(s,c.travel,c.bounces,!!s.rainbow);
      }
      Object.assign(s,{ctl:null,vx:c.vx,vy:c.vy,vz:c.vz});
      s.speed=Math.hypot(s.vx,s.vy,s.vz);s.ver++;this.rePred();
      if(c.attack)finishFold(this,p,c);
    }
  };
  function geometryInPlay(m){
    const s=m.shuttle;
    return m.skillsOn&&m.phase==='rally'&&s.live&&!s.held&&!s.ctl&&!s.netHit&&!(s.selfToss>=0);
  }
  function priorPosition(m,previous){
    if(!previous)return pos(m.shuttle);
    return xyz(previous.x,previous.y,m.courtMode==='3d'?(previous.z??m._previous3D?.z??m.shuttle.z):0);
  }
  function firstReflector(m,p,from,to){
    // Solve the swept cork contact. A board cannot reach through the net.
    const minDepth=C.SHUTTLE_R+.01;
    if(to.x*p.side<minDepth)return null;
    if(from.x*p.side<minDepth)from=between(from,to,(p.side*minDepth-from.x)/(to.x-from.x));
    const dx=to.x-from.x,dy=to.y-from.y,dz=m.courtMode==='3d'?to.z-from.z:0;
    const length=dx*dx+dy*dy+dz*dz;
    let first=null;
    for(const board of m.geometryBoards(p)){
      if(board.cupPass||board.age<board.warm)continue;
      const x=from.x-board.x,y=from.y-board.y,z=m.courtMode==='3d'?from.z-board.z:0;
      const outside=x*x+y*y+z*z-reflector.radius**2;
      let u=0;
      if(outside>0){
        const approach=x*dx+y*dy+z*dz,discriminant=approach*approach-length*outside;
        if(approach>=0||discriminant<0||length<=0)continue;
        u=(-approach-Math.sqrt(discriminant))/length;
      }
      if(u>1||first&&u>=first.u)continue;
      const point=between(from,to,u);
      if(point.y>.2)first={board,point,u};
    }
    return first;
  }
  function reflectorCorners(boards){
    return boards.map(e=>({...pos(e),board:1,id:e.id}));
  }
  function reflectorExit(m,p,outlet,from){
    const target=p.dir*outlet.depth,targetZ=outlet.lane||0;
    const type=outlet.depth<2?'drop':'clear';
    const v=geometryExit(m,p,from,target,targetZ,type)||geometryExit(m,p,from,target,targetZ,'lift');
    return v&&{...v,target,targetZ,type};
  }
  P.geometryReflect=function(previous,contact){
    const s=this.shuttle,p=this.players[1-s.lastHitter];
    if(!geometryInPlay(this)||!s.crossedNet||!p||!this.players[s.lastHitter])return false;
    const hit=contact||firstReflector(this,p,priorPosition(this,previous),pos(s));
    if(!hit)return false;
    const {board,point}=hit;
    const otherBoards=this.geometryBoards(p).filter(e=>!e.cupPass&&e!==board&&e.age>=e.warm);
    const route=reflectorCorners(otherBoards);
    const outlet=otherBoards.at(-1)||board,from=route.at(-1)||point;
    const ready=this.entOf('geoLineReady',p.idx),spatial=this.courtMode==='3d';
    const attack=ready&&!spatial&&foldAttack(this,p,point,board);
    const exit=attack||reflectorExit(this,p,outlet,from);
    if(!exit)return false;
    const line=attack||(ready&&spatial&&this.geometryLinePlan(p,exit,point,route));
    const plan=line||{...exit,route:[]};
    Object.assign(s,point,{vx:exit.vx,vy:exit.vy,vz:exit.vz});
    s.grav=null;s.fire=false;s.meteor=false;s.hide=false;s.veil=0;
    const event=this.touchShuttle(p,exit.type,'反射折球','fanshe',.78);
    s.geoReflect={target:plan.target,targetZ:plan.targetZ,...(attack?{attack:1}:{})};
    startGeoFlight(s,0,1,false);
    hitReflector(this,p,board,point,1);
    if(attack||plan.route.length||route.length)startGeometryRoute(this,p,plan,line?ready:null,attack?[]:route,{hitEvent:event});
    else {event.displaySpeed=s.speed*this.shuttleScale()*(s.space3D?1:C.SPEED_DISPLAY);this.rePred();}
    return true;
  };
  function prismReturn(m,p,plane,entry){
    const boards=m.geometryBoards(p).filter(e=>!e.cupPass&&e.age>=e.warm);
    const outlet=boards.at(-1),target=p.dir*Math.min(4.8,m.halfOf(1-p.idx)-.6),targetZ=-entry.z*.75;
    const ready=m.courtMode!=='3d'&&m.entOf('geoLineReady',p.idx);
    const attack=ready&&foldAttack(m,p,entry,plane);
    const viaBoards=!attack&&outlet&&reflectorExit(m,p,outlet,pos(outlet));
    const v=attack||viaBoards||geometryExit(m,p,entry,target,targetZ,'lift');
    if(!v)return false;
    const s=m.shuttle;
    Object.assign(s,entry,{vx:v.vx,vy:v.vy,vz:v.vz,grav:null,fire:false,meteor:false,hide:false,veil:0});
    const event=m.touchShuttle(p,v.type||'lift','棱镜折射','pingyi',.78);
    plane.n--;
    paintRainbow(m,plane,entry);
    if(attack){
      startGeoFlight(s,0,0,true);
      startGeometryRoute(m,p,attack,ready,[],{hitEvent:event});
    }
    m.geometryNode(p,entry.x,entry.y,entry.z);
    if(attack)return true;
    if(viaBoards)startGeometryRoute(m,p,{...viaBoards,route:[]},null,reflectorCorners(boards),{hitEvent:event});
    else {startGeoFlight(s,0,0,true);event.displaySpeed=s.speed*m.shuttleScale()*(s.space3D?1:C.SPEED_DISPLAY);m.rePred();}
    return true;
  }
  P.skShuttle=function(previous,r){
    const s=this.shuttle,owner=this.players[s.lastHitter];
    if(!geometryInPlay(this)||!owner)return old.skShuttle.call(this,previous,r);
    const from=priorPosition(this,previous),to=pos(s);
    const ownPlane=!s.rainbow&&from.x*owner.side>0&&readyPrism(this,owner.idx);
    const outgoing=ownPlane&&Y.geometryEntry(this,ownPlane,from,to);
    if(s.geoPace>1)s.geoPace=Math.min(s.geoBase+distanceCap,s.geoPace+distance(from,outgoing||to)*distanceRate);
    if(outgoing){
      paintRainbow(this,ownPlane,outgoing);
      if(s.geoReflect&&!s.geoReflect.attack){
        s.geoPace+=prismLinePace;s.geoBase+=prismLinePace;
        const {target,targetZ}=s.geoReflect;
        const v=geometryExit(this,owner,outgoing,target,targetZ,s.shot,true);
        if(v){
          Object.assign(s,outgoing,v,{crossedNet:false});
          s.speed=Math.hypot(s.vx,s.vy,s.vz);s.ver++;this.rePred();
          return true;
        }
      }else {
        startGeoFlight(s,0,0,true);
        s.ver++;this.rePred();
      }
    }
    if(s.crossedNet){
      const receiver=this.players[1-owner.idx],plane=readyPrism(this,receiver.idx);
      const entry=plane?.n>0&&Y.geometryEntry(this,plane,from,to);
      const board=firstReflector(this,receiver,from,to);
      const boardFirst=board&&(!entry||distance(from,board.point)<=distance(from,entry)+1e-8);
      if(boardFirst&&this.geometryReflect(previous,board))return true;
      if(entry&&prismReturn(this,receiver,plane,entry))return true;
      if(board&&!boardFirst&&this.geometryReflect(previous,board))return true;
    }
    return old.skShuttle.call(this,previous,r);
  };
  P.skStep=function(dt){
    old.skStep.call(this,dt);
    if(this.phase==='rally')for(const p of this.players)if(chargeTime(p)>0)p.cnt.reflectorChargeTime=Math.max(0,chargeTime(p)-dt);
    const s=this.shuttle;
    if(!s.live||s.held||s.netHit||s.ctl&&s.ctl.k!=='geoLine'){
      s.rainbow=null;s.geoReflect=null;s.geoPace=1;
    }else if(s.rainbow?.hit!==this.hitCount)s.rainbow=null;
    for(const e of this.entsOf('geoLineReady',0).concat(this.entsOf('geoLineReady',1))){
      const p=this.players[e.o];e.x=p.x;e.y=p.y+1.7;e.z=p.z||0;
      if(this.courtMode!=='3d'){
        const peak=foldRoute(this,p,s).at(-1);
        e.peakX=peak?.x;e.peakY=peak?.y;e.prism=peak?.prism;
      }
    }
  };
  P.touchShuttle=function(...args){
    Object.assign(this.shuttle,{rainbow:null,geoReflect:null,geoPace:1});
    return old.touchShuttle.apply(this,args);
  };
  P.skReset=function(first){
    const pending=this.players.map(p=>({time:chargeTime(p),free:p.cnt.reflectorFreeBoard}));
    old.skReset.call(this,first);
    if(!first)this.players.forEach((p,i)=>{
      if(pending[i].time>0)p.cnt.reflectorChargeTime=pending[i].time;
      if(pending[i].free)p.cnt.reflectorFreeBoard=true;
    });
    Object.assign(this.shuttle,{rainbow:null,geoReflect:null,geoPace:1});
  };
  const prepared=Y.skillPrepared,text=Y.skillRecastText,preview=Y.skillPreview,state=Y.skillState;
  Y.skillPrepared=(m,p,id)=>id==='fanshe'?false:ids.has(id)?(m.ents||[]).some(e=>e.o===p.idx&&e.k===(id==='zipao'?'geoLineReady':'geoPlane')&&e.t>0):prepared(m,p,id);
  Y.skillRecastText=(m,p,id)=>ids.has(id)&&Y.skillPrepared(m,p,id)?{zipao:m.courtMode==='3d'?'下一拍折向':'折点抢攻',pingyi:'三角区生效'}[id]:text(m,p,id);
  Y.skillPreview=function(m,p,id,v){
    if(id==='fanshe')return {mark:m.skillTarget?.(p,id,v)||{x:p.x+p.dir,y:1.7},label:'来球触板 · 连板加速',good:Y.reflectorCharges(p)>0};
    if(id==='zipao')return {mark:{x:p.x,y:p.y+1.7},label:m.courtMode==='3d'?'沿顶点折向 · 可借三角棱镜':'高点下压 · 无点快抽',good:true};
    if(id==='pingyi')return {mark:{x:p.x,y:1.4},label:'接来球 · 为己方出球染色',good:true};
    return preview(m,p,id,v);
  };
  Y.skillState=function(m,p,id){
    const out=state(m,p,id);if(!out||!ids.has(id))return out;
    if(id==='fanshe'){
      const charges=Y.reflectorCharges(p),maxCharges=reflector.charges;
      const full=(m.ents||[]).filter(e=>e.o===p.idx&&e.k==='geoNode'&&e.guard&&e.t>0).length>=reflector.maxBoards;
      const remaining=charges===maxCharges?0:Math.max(0,chargeTime(p)-(maxCharges-charges-1)*reflector.recharge);
      Object.assign(out,{active:true,charges,maxCharges,remaining,total:reflector.recharge,canAct:out.canAct&&charges>0&&!full,
        phase:charges?'ready':'recover',label:'',
        ratio:charges?out.ratio:clamp(1-remaining/reflector.recharge,0,1)});
      return out;
    }
    const e=(m.ents||[]).find(e=>e.o===p.idx&&e.k===(id==='zipao'?'geoLineReady':'geoPlane')&&e.t>0);
    const ctl=id==='zipao'&&m.shuttle?.ctl?.k==='geoLine'&&m.shuttle.ctl.o===p.idx?m.shuttle.ctl:null;
    if(e||ctl){
      const left=e?.t??ctl.t,total=e?(id==='zipao'?Y.SKILLS.zipao.dur:7):ctl.T;
      const label=id==='pingyi'&&e?'余 '+e.n+' 次':id==='zipao'&&m.courtMode!=='3d'?
        (ctl?.attack?'抢攻中':e?e.peakX!=null?'高点抢攻':'快抽待命':''):'';
      Object.assign(out,{active:true,phase:e?.age<e?.warm?'warm':ctl?'holding':'active',label,remaining:left,total,
        ratio:clamp(left/total,0,1),charges:e?.n??null,maxCharges:id==='pingyi'?e.max:undefined,canAct:false});
    }
    return out;
  };
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){
    const k=pack(m),s=m.shuttle;if(!k)return k;
    const pending=m.players.map(chargeTime);
    if(pending.some(t=>t>0))k.reflectorCharge=pending;
    const free=m.players.map(p=>!!p.cnt.reflectorFreeBoard);
    if(free.some(Boolean))k.reflectorFree=free;
    if(s.rainbow&&s.live&&s.rainbow.hit===m.hitCount)k.rainbow={...s.rainbow};
    if(s.geoPace>1)k.geoPace=s.geoPace;
    if(s.ctl?.k==='geoLine')k.c=JSON.parse(JSON.stringify(s.ctl));
    return k;
  };
  Y.skUnpack=function(v,a,b,u){
    unpack(v,a,b,u);const k=b??a;
    v.players.forEach((p,i)=>{
      const pending=k?.reflectorCharge?.[i];
      if(pending>0)p.cnt.reflectorChargeTime=pending;
      if(k?.reflectorFree?.[i])p.cnt.reflectorFreeBoard=true;
    });
    v.shuttle.rainbow=k?.rainbow?{...k.rainbow}:null;v.shuttle.geoPace=k?.geoPace||1;
    if(k?.c?.k==='geoLine')v.shuttle.ctl=JSON.parse(JSON.stringify(k.c));
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/* 猴子：藤弓守线，筋斗云两次起落；两种技能不再同时承担悬空移动。 */
(function(G){
 'use strict';const Y=G.YY,P=Y.Match.prototype,{clamp,lerp}=Y,C=Y.C;
 const old={};for(const k of ['cast','castCheck','recast','skShuttle','skControl','skStep','skAfterHit'])old[k]=P[k];
 const vine=Y.VINE_REFLECT;
 Y.vineStrength=speed=>clamp(((speed||0)-vine.slowSpeed)/(vine.fullSpeed-vine.slowSpeed),0,1);
 P.monkeyCloud=function(p,v,second=false){
  const t=this.cloudTarget(p),raw=this._skillAim3D;
  if(raw){t.x=p.side*clamp(p.side*(p.x+p.dir*raw.y*3.4),.55,this.halfOf(p.idx)-.25);t.z=clamp((p.z||0)+raw.x*3.4,-2.4,2.4);t.y=Math.abs(raw.y)<.2?.25:t.y;}
  else if(v?.manual){t.x=p.side*clamp(p.side*(p.x+p.dir*v.x*v.r*3.4),.55,this.halfOf(p.idx)-.25);t.y=clamp(.65+v.y*v.r*1.3,.15,2.1);}
  if(t.z==null)t.z=this.courtMode==='3d'?clamp(this.pred?.landZ??p.z??0,-2.4,2.4):0;
  p.cnt.fling=null;p.cnt.cloud={tx:t.x,ty:t.y,tz:t.z,t:1.7,hi:t.hi,second};p.onGround=false;p.vy=0;p.replan=true;
  this.addEnt('afterimg',p.idx,p.x,p.y,.35,{z:p.z||0});this.proc(p,'jindou',second?'回云追球 · 第二次起落':'驾云抢位 · 击球后可再追一次');
 };
 P.castCheck=function(p,id){
  if(id==='dangteng')return this.phase!=='rally'&&!Y.skillPlacementOpen(this,id)?'发球后才能用':this.entOf('vineNet',p.idx)?'藤弓还在场':this.shuttle.ctl?.k==='vineBow'&&this.shuttle.ctl.o===p.idx?'藤弓已经接球':null;
  if(id==='jindou'&&(p.buff.stun>0||p.buff.prone>0||this.mods(p).fix))return '恢复姿态后再驾云';
  return old.castCheck.call(this,p,id);
 };
 P.cast=function(p,id,aim,v){
  if(id==='jindou'){this.monkeyCloud(p,v);return;}
  if(id==='dangteng'){
   const at=this.skillTarget(p,'fanshe',v||Y.skillVector(id,aim));
   this.addEnt('vineNet',p.idx,at.x,at.y,6,{z:at.z||0,warm:.28,n:1,radius:.85});this.proc(p,id,'藤弓展开 · 接住后再按选长短');return;
  }return old.cast.call(this,p,id,aim,v);
 };
 P.recast=function(p,id,aim,v){
  if(id==='jindou'){
   const e=this.entOf('cloudRest',p.idx);if(e&&this.phase==='rally'&&!(p.buff.stun>0||p.buff.prone>0||this.mods(p).fix)){this.dropEnt(e);this.monkeyCloud(p,v,true);return true;}
   return false;
  }
  if(id==='dangteng'&&this.shuttle.ctl?.k==='vineBow'&&this.shuttle.ctl.o===p.idx&&!this.shuttle.ctl.miniId){
   const space=this.courtMode==='3d',depth=v?.manual?(space?v.y:v.x):this.inputs[p.idx].move||0;
   this.monkeyFling(p,depth<-.15,space&&v?.manual?v.x:undefined);return true;
  }
  return old.recast.call(this,p,id,aim,v);
 };
 P.monkeyFling=function(p,deep=true,steer){
  const s=this.shuttle,c=s.ctl;if(c?.k!=='vineBow'||c.o!==p.idx)return;
  const depth=deep?this.halfOf(1-p.idx)-.6:1.15;
  const type=deep?'lift':'drop';
  const lane=this.courtMode==='3d'?clamp((s.z||0)+(steer??this.inputs[p.idx].strafe??0)*2,-2.15,2.15):0;
  const strength=Y.vineStrength(c.incomingSpeed),bonus=strength*vine.maxBoost;
  // Apply momentum as a flight multiplier so the chosen short/deep landing stays legal.
  s.ctl=null;
  const shot=this.teacherSolve(p,{},depth,lane,type);
  Object.assign(s,{vx:shot.vx,vy:shot.vy,vz:shot.vz||0});
  this.touchShuttle(p,type,'藤弓弹射','dangteng',.76,false,{vinePace:bonus>0?1+bonus:null});
  this.rePred();
  const e=this.ents.find(e=>e.id===c.e);if(e)this.dropEnt(e);
  this.addEnt('vineSnap',p.idx,s.x,s.y,.45,{z:s.z||0,deep,strength});
  this.proc(p,'dangteng',deep?'松藤挑后场':'松藤落网前',{vineBoost:Math.round(100*bonus)});
 };
 P.skShuttle=function(previous,r){
  const s=this.shuttle;
  if(this.skillsOn&&this.phase==='rally'&&s.live&&!s.held&&!s.netHit&&!s.ctl&&s.crossedNet&&s.selfToss<0&&this.players[s.lastHitter]){
   for(const e of this.ents){if(e.k!=='vineNet'||e.o===s.lastHitter||e.n<=0||e.age<e.warm)continue;
    const mini=this.entOf('mini',e.o);
    const climbTime=mini ? .46+.19*clamp(Math.hypot(mini.x-e.x,(mini.z||0)-(e.z||0))/5,0,1) : 0;
    const canClimb=mini&&mini.guardUntil>mini.age&&mini.n>0&&mini.warm<=0&&!mini.climb&&mini.t>=climbTime+C.DT;
    const a=previous||s,z0=this.courtMode==='3d'?(a.z??this._previous3D?.z??s.z??0):0;
    const dx=s.x-a.x,dy=s.y-a.y,dz=this.courtMode==='3d'?(s.z||0)-z0:0;
    const n=dx*dx+dy*dy+dz*dz,u=n?clamp(((e.x-a.x)*dx+(e.y-a.y)*dy+((e.z||0)-z0)*dz)/n,0,1):1;
    const x=a.x+dx*u,y=a.y+dy*u,z=z0+dz*u;
    if(x*this.players[e.o].side<=C.SHUTTLE_R||Math.hypot(x-e.x,y-e.y,z-(e.z||0))>e.radius+(canClimb?.38:0))continue;
    const incomingSpeed=Math.hypot(Y.lerp(a.vx??s.vx,s.vx,u),Y.lerp(a.vy??s.vy,s.vy,u),Y.lerp(a.vz??s.vz??0,s.vz||0,u))*this.shuttleScale();
    e.n=0;e.t=1;
    Object.assign(s,{x,y,z,vx:0,vy:0,vz:0,speed:0,nf:null,bun:null,grav:null,plunge:null,fire:false,meteor:false,hide:false,veil:0,geoPace:1,vinePace:null});
    s.ctl={k:'vineBow',o:e.o,e:e.id,t:.65,x,y,z,incomingSpeed};
    if(canClimb){
      const owner=this.players[e.o],H=this.halfOf(e.o),contactX=owner.side*clamp(owner.side*e.x,.45,H-.18);
      const T=climbTime;
      const peak=Math.max(e.y+.95,(this.physEnv()?.netH||C.NET_H)+1.45+.23*Math.abs(contactX));
      mini.climb={at:mini.age,T,fromX:mini.x,fromY:mini.y,fromZ:mini.z||0,
        toX:owner.side*clamp(owner.side*contactX+.40,.38,H-.16),toY:peak-1.03,toZ:e.z||0,
        gripX:e.x,gripY:e.y+.45,gripZ:e.z||0};
      mini.vx=mini.vz=0;delete mini.fall;delete mini.hopAt;mini.ready=false;
      Object.assign(s.ctl,{miniId:mini.id,t:T,T,toX:contactX,toY:peak,toZ:e.z||0});
    }
    s.monkey=0;s.ver++;this.rePred();this.proc(e.o,'dangteng',canClimb?'小猴攀藤':'再按放短 · 后拉挑长');return true;
   }
  }return old.skShuttle.call(this,previous,r);
 };
 P.skControl=function(dt){
  const s=this.shuttle,c=s.ctl;if(c?.k!=='vineBow')return old.skControl.call(this,dt);
  c.t-=dt;
  if(c.miniId!=null){
    const mini=this.ents.find(e=>e.id===c.miniId),climb=mini?.climb;
    if(!climb||mini.t<=0||mini.n<=0){delete c.miniId;this.monkeyFling(this.players[c.o],true);return;}
    const u=clamp(1-c.t/c.T,0,1),rise=clamp((u-.16)/.80,0,1),ease=rise*rise*(3-2*rise);
    const lift=clamp((u-.42)/.55,0,1),ball=lift*lift*(3-2*lift);
    mini.x=lerp(climb.fromX,climb.toX,ease);mini.z=lerp(climb.fromZ,climb.toZ,ease);
    mini.y=lerp(climb.fromY,climb.toY,ease)+.27*Math.sin(Math.PI*rise);
    s.x=lerp(c.x,c.toX,ball);s.z=lerp(c.z,c.toZ,ball);s.y=lerp(c.y,c.toY,ball)-.20*Math.sin(Math.PI*clamp(u/.6,0,1));
    if(c.t<=1e-9){
      mini.fall={at:mini.age,y:mini.y};delete mini.climb;
      const bow=this.ents.find(e=>e.id===c.e);if(bow)this.dropEnt(bow);
      this.addEnt('vineSnap',c.o,s.x,s.y,.45,{z:s.z,deep:true,strength:1});
      this.miniReturn(mini,this.players[c.o],true);
    }
    return;
  }
  const pull=(.15+.12*Y.vineStrength(c.incomingSpeed))*Math.sin(Math.PI*clamp(1-c.t/.65,0,1));
  s.x=c.x;s.y=Math.max(C.SHUTTLE_R,c.y-pull);if(this.courtMode==='3d')s.z=c.z;
  s.vx=s.vy=s.vz=0;
  if(c.t<=0)this.monkeyFling(this.players[c.o],true);
 };
 P.skStep=function(dt){
  old.skStep.call(this,dt);
  const s=this.shuttle;
  if(s.vinePace&&(!s.live||s.held||s.netHit||s.ctl))s.vinePace=null;
  if(s.rocket&&(!s.live||s.held||s.netHit||s.ctl)){
    s.rocket=null;if(s.gust?.rocket)s.gust=null;
  }
 };
 P.skAfterHit=function(p,shot,q,ctx){
  const cloud=p.cnt.cloud;old.skAfterHit.call(this,p,shot,q,ctx);
  if(cloud&&!ctx.serve&&!ctx.device&&!ctx.ownSide&&ctx.cloud){p.cnt.cloud=null;p.vy=-1;if(!cloud.second)this.addEnt('cloudRest',p.idx,p.x,.1,4,{z:p.z||0});}
 };
 const ready=Y.skillRecastReady,prepared=Y.skillPrepared,label=Y.skillRecastText,state=Y.skillState,preview=Y.skillPreview;
 Y.skillRecastReady=(m,p,id)=>id==='dangteng'?m.shuttle?.ctl?.k==='vineBow'&&m.shuttle.ctl.o===p.idx&&!m.shuttle.ctl.miniId:id==='jindou'?(m.ents||[]).some(e=>e.k==='cloudRest'&&e.o===p.idx&&e.t>0):ready(m,p,id);
 Y.skillPrepared=(m,p,id)=>id==='dangteng'?(m.ents||[]).some(e=>e.k==='vineNet'&&e.o===p.idx):id==='jindou'?!!p.cnt.cloud||Y.skillRecastReady(m,p,id):prepared(m,p,id);
 Y.skillRecastText=(m,p,id)=>id==='dangteng'&&Y.skillRecastReady(m,p,id)?'松藤选长短':id==='jindou'&&Y.skillRecastReady(m,p,id)?'再追一次':label(m,p,id);
 Y.skillState=function(m,p,id){const s=state(m,p,id);if(!s)return s;const e=m.ents?.find(e=>e.o===p.idx&&e.k===(id==='dangteng'?'vineNet':id==='jindou'?'cloudRest':'none')),hold=id==='dangteng'&&m.shuttle?.ctl?.k==='vineBow'&&m.shuttle.ctl.o===p.idx;
  if(hold&&m.shuttle.ctl.miniId){const c=m.shuttle.ctl;return {...s,active:true,phase:'holding',label:'小猴攀藤',remaining:c.t,total:c.T,ratio:clamp(c.t/c.T,0,1),recast:false,canAct:false};}
  if(e||hold){const recast=!!hold||id==='jindou',left=hold?m.shuttle.ctl.t:e.t,total=hold?.65:id==='jindou'?4:6;Object.assign(s,{active:true,phase:hold?'holding':recast?'prepared':'active',label:hold?'松藤选长短':recast?'再追一次':'藤弓守线',remaining:left,total,ratio:clamp(left/total,0,1),recast,canAct:recast&&m.phase==='rally'&&(p.skillCd||0)<=.22});}return s;};
 Y.skillPreview=function(m,p,id,v){if(id==='dangteng')return{mark:m.skillTarget?m.skillTarget(p,'fanshe',v):{x:p.x+p.dir,y:1.7},label:'藤弓拦来球 · 再按压短 / 后拉挑长',good:true};if(id==='jindou')return{mark:{x:p.x,y:p.y+1.7},label:'驾云亲手回球 · 四秒内再按追第二球',good:true};return preview(m,p,id,v);};
 const pack=Y.skPack,unpack=Y.skUnpack;
 Y.skPack=function(m){const k=pack(m);if(k){k.monkey=m.players.map(p=>p.cnt.cloud?{...p.cnt.cloud}:null);if(m.shuttle.ctl?.k==='vineBow')k.c={...m.shuttle.ctl};if(m.shuttle.vinePace)k.vinePace=m.shuttle.vinePace;}return k;};
 Y.skUnpack=function(v,a,b,u){unpack(v,a,b,u);const k=b??a;v.players.forEach((p,i)=>{if(k?.monkey?.[i])p.cnt.cloud={...k.monkey[i]};});if(k?.c?.k==='vineBow')v.shuttle.ctl={...k.c};v.shuttle.vinePace=k?.vinePace||null;};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/** 滕总 · 马戏团演员：飞索秋千、杂技彩球、穿火戏圈与喝彩聚光（全联动强化版）。 */
(function(G){
  'use strict';
  const Y=G.YY,P=Y.Match.prototype,C=Y.C,{clamp,lerp}=Y,R=Y.circusRules;
  const ids=new Set(['feisuo','caiqiu','huoquan']);
  const old={};
  for(const k of ['castCheck','cast','recast','mods','skHitQ','afterHit','skPlayer','handlePress','skShuttle','skStep','skReset','touchShuttle'])old[k]=P[k];
  const cs=p=>(p.cnt.circus||={
    encore:0,finale:0,rewards:0,lastSkill:'',lastSkillAt:-9,acroUntil:-1,
    dash:0,hoopCd:0,trapeze:null,hover:0,riding:0,flameBlade:0,acroShot:0,
    airFromTrapeze:false,freeHoopUsed:false,insideHoop:0,
    ridePhase:0,hoopBurst:0,
  });
  function rollGlobe(g,dx,dz){
    const d=Math.hypot(dx,dz);
    if(!(d>1e-6)||d>1.6)return 0;
    const r=R.globe.ballRadius||.34,ang=d/r,half=ang*.5;
    g.spin=(g.spin||0)+dx/r;
    g.spinZ=(g.spinZ||0)+dz/r;
    const s=Math.sin(half),c=Math.cos(half),ax=dz/d,az=-dx/d;
    const q=g.q||[1,0,0,0];
    const qx=ax*s,qz=az*s;
    const nw=c*q[0]-qx*q[1]-qz*q[3];
    const nx=c*q[1]+qx*q[0]-qz*q[2];
    const ny=c*q[2]-qx*q[3]+qz*q[1];
    const nz=c*q[3]+qx*q[2]+qz*q[0];
    const inv=1/(Math.hypot(nw,nx,ny,nz)||1);
    g.q=[nw*inv,nx*inv,ny*inv,nz*inv];
    return d;
  }
  const dist=(a,b,sp)=>Math.hypot(a.x-b.x,a.y-b.y,sp?(a.z||0)-(b.z||0):0);
  const distXZ=(a,b,sp)=>Math.hypot(a.x-b.x,sp?(a.z||0)-(b.z||0):0);
  const nearGlobe=Y.nearGlobe=(p,g)=>p.cnt?.circus?.riding===g.id||
    (p.onGround&&Math.abs(p.x-g.x)<=R.side.kickReach&&Math.abs(p.y)<.18);
  Y.globeRecall=v=>(v?.manual?v.x*v.r:v?.scalar||0)<-.25;
  function stepKick(m,p,g,st,dt){
    const kick=st.kick;
    if(!kick)return;
    kick.age+=dt;
    if(!g||kick.id!==g.id||kick.age>=R.side.kickDuration){delete st.kick;return;}
    if(kick.hit)return;
    if(!nearGlobe(p,g)||!p.onGround||st.trapeze){delete st.kick;return;}
    kick.dx=(g.x-p.x)*p.dir;
    if(kick.age+1e-8<R.side.kickWindup)return;
    kick.hit=true;
    if(st.riding===g.id){
      st.riding=0;
      p.onGround=false;p.vy=0; // 离球后自然落地，保留接触帧的脚底高度。
    }
    g.vx=kick.dir*R.globe.kickSpeed*(g.burning>0?R.globe.burnSpeed:1);
    g.tossing=1.5;g.kicks--;g.kickCd=R.globe.kickCd;
    st.acroUntil=Math.max(st.acroUntil,m.time+R.encore.window);
    m.addEnt('circusPop',p.idx,g.x,g.y,.22,{kind:'kick'});
    m.proc(p,'caiqiu','踢球滚出 · 垫起低球');
  }
  function personalReturn(m,p,ctx){
    const s=m.shuttle;
    return m.skillsOn&&m.phase==='rally'&&s.live&&!s.held&&!s.netHit&&!ctx.serve&&!ctx.device&&!ctx.ownSide&&!m.cloneHitting&&
      ((s.lastHitter===1-p.idx&&s.crossedNet&&s.selfToss!==p.idx)||(s.selfToss===p.idx&&s.tossSkill==='caiqiu'));
  }
  function clearFlame(s){
    if(s.circusFlame)s.fire=false;
    s.circusFlame=null;
    s.circusPace=null;
  }
  function clearCircusShot(s){
    clearFlame(s);
    s.circusReturn=null;
    if(s.tossSkill==='caiqiu')s.tossSkill=null;
  }
  function segClosest(a,b,c,sp){
    const dx=b.x-a.x,dy=b.y-a.y,dz=sp?(b.z||0)-(a.z||0):0;
    const n=dx*dx+dy*dy+dz*dz;
    const u=n>1e-9?clamp(((c.x-a.x)*dx+(c.y-a.y)*dy+(sp?((c.z||0)-(a.z||0))*dz:0))/n,0,1):1;
    return {x:a.x+dx*u,y:a.y+dy*u,z:sp?(a.z||0)+dz*u:0};
  }
  function hoopCatchesBall(from,to,h,sp){
    const q=segClosest(from,to,h,sp);
    if(sp)return Math.hypot(q.x-h.x,q.y-h.y)<=R.hoop.radius&&Math.abs(q.z-(h.z||0))<=R.hoop.width3D;
    return Math.hypot(q.x-h.x,q.y-h.y)<=R.hoop.radius;
  }
  Y.circusArcPoint=function(tr,u){
    const s=.5-.5*Math.cos(Math.PI*u);
    const arcH=tr.arcH??R.trapeze.arcH,ty=tr.ty??1.08;
    return {x:lerp(tr.sx,tr.tx,s),z:lerp(tr.sz||0,tr.tz||0,s),
      y:lerp(tr.sy,ty,s)+Math.sin(Math.PI*u)*arcH*(1-.3*Math.abs(u-.5))};
  };

  function addEncore(m,p,reason,reward){
    if(!m.skillsOn||!m.hasPassive(p,'hecai'))return;
    const st=cs(p);
    if(reward&&st.rewards<R.encore.cap){
      st.rewards++;
      m.gainEnergy(p,R.encore.energy);
      p.stamina=Math.min(C.STAM_MAX,p.stamina+R.encore.stamina);
    }
    if(st.encore>=R.encore.max)return;
    st.encore++;
    m.passiveCue(p);
    if(st.encore>=R.encore.max&&st.finale<=0){
      st.finale=R.encore.finaleDur;
      m.proc(p,'hecai','满堂喝彩 · 压轴返场！');
    }else if(reason){
      m.proc(p,'hecai',reason+' · 喝彩 '+st.encore+'/'+R.encore.max);
    }
  }
  function spendFinale(m,p,onHit){
    const st=cs(p);
    if(!(st.finale>0))return false;
    st.finale=0;st.encore=0;
    m.gainEnergy(p,R.encore.refund);
    p.stamina=Math.min(C.STAM_MAX,p.stamina+R.encore.finaleStamina);
    if(onHit&&p.swing)p.swing.dur=Math.max(.18,p.swing.dur*.72);
    m.addEnt('circusFinale',p.idx,p.x,p.y+1.4,.55,{z:p.z||0});
    m.proc(p,'hecai','压轴一击！ +'+R.encore.refund+'能');
    return true;
  }
  function igniteGlobe(m,p,g,h){
    g.burning=R.globe.burnDur;
    g.burnCd=1.8;
    g.kicks=Math.min(R.globe.kicks,g.kicks+1);
    g.vx=(g.vx||0)*R.globe.burnSpeed;
    if(m.courtMode==='3d')g.vz=(g.vz||0)*R.globe.burnSpeed;
    if(h){h.t=Math.min(R.hoop.life,h.t+2);h.flash=.55;h.flashKind='globe';}
    m.addEnt('circusCombo',p.idx,g.x,g.y+.4,.6,{z:g.z||0,kind:'globe',dx:g.vx||p.dir,dy:.25,dz:g.vz||0});
    addEncore(m,p,'烈焰彩球',false);
    m.proc(p,'caiqiu','联动 · 烈焰彩球！ +1踢次');
  }
  function igniteShuttle(m,owner,pace,label,at){
    const s=m.shuttle;
    const from=at?{x:at.x,y:at.y,z:at.z||0}:{x:s.x,y:s.y,z:s.z||0};
    s.circusFlame={o:owner.idx,hit:m.hitCount,pace:Math.max(pace,s.circusFlame?.pace||0),from,at:m.time};
    s.fire=true;s.ver++;m.rePred();
    const spd=Math.hypot(s.vx||0,s.vy||0,s.vz||0)||1;
    const dx=(s.vx||owner.dir)/spd,dy=(s.vy||0)/spd,dz=(s.vz||0)/spd;
    if(at&&at.k==='circusHoop'){at.flash=.58;at.flashKind='shuttle';at.flashDir={x:dx,y:dy,z:dz};}
    if(at)m.addEnt('circusRingBurst',owner.idx,at.x,at.y,.62,{z:at.z||0,kind:'shuttle',dx,dy,dz});
    if(label)m.proc(owner,'huoquan',label);
  }

  P.circusTrapezeTarget=function(p,v){
    const sp=this.courtMode==='3d',H=this.halfOf(p.idx);
    const raw=this._skillAim3D||(sp&&v?.manual?{x:v.x*v.r,y:v.y*v.r}:null);
    let tx=p.x+p.dir*2.55,tz=p.z||0,arcH=R.trapeze.arcH,ty=1.08;
    if(sp&&raw&&(Math.abs(raw.x)>.08||Math.abs(raw.y)>.08)){
      tx=p.x+p.dir*raw.y*R.trapeze.span;
      tz=(p.z||0)+raw.x*2.65;
    }else if(!sp&&v?.manual){
      tx=p.x+p.dir*v.x*v.r*R.trapeze.span;
    }else{
      const pr=this.pred,incoming=this.shuttle.live&&this.shuttle.lastHitter!==p.idx;
      let picked=null;
      if(incoming&&pr&&!pr.hidden&&Array.isArray(pr.pts)){
        const el=this.time-(pr.t0??this.time);
        for(const pt of pr.pts){
          const dt=this.realT(pt.t-el);
          if(dt<.18||dt>1.15)continue;
          if(p.side*pt.x<.45||p.side*pt.x>H-.2)continue;
          if(pt.y>=.9&&pt.y<=3.05){picked=pt;break;}
        }
      }
      if(picked){
        tx=picked.x-p.dir*.38;
        if(sp&&Number.isFinite(picked.z))tz=picked.z;
        arcH=clamp(picked.y-.85,.72,1.25);
        ty=clamp(picked.y-.75,.75,1.3);
      }else if(incoming&&pr&&!pr.hidden&&pr.landX*p.side>.2){
        tx=pr.landX-p.dir*.42;
        if(sp&&Number.isFinite(pr.landZ))tz=pr.landZ;
      }else if(Math.abs(p.x)<2.2){
        tx=p.side*3.9;
      }
    }
    tx=p.side*clamp(p.side*tx,.42,H-.28);
    tz=sp?clamp(tz,-2.5,2.5):0;
    return {x:tx,y:ty,z:tz,arcH};
  };

  P.circusGlobeTarget=function(p,v){
    const sp=this.courtMode==='3d',H=this.halfOf(p.idx),rBall=R.globe.ballRadius||.34;
    if(v?.manual||this._skillAim3D){
      const at=this.skillTarget(p,'fanshe',v);
      return {x:p.side*clamp(p.side*at.x,.5,H-.35),y:rBall,z:sp?clamp(at.z??p.z??0,-2.35,2.35):0};
    }
    return {x:p.side*clamp(p.side*(p.x+p.dir*.35),.5,H-.35),y:rBall,z:sp?clamp(p.z||0,-2.35,2.35):0};
  };

  P.circusHoopTarget=function(p,v){
    const sp=this.courtMode==='3d',H=this.halfOf(p.idx);
    if(v?.manual||this._skillAim3D){
      const at=this.skillTarget(p,'fanshe',v);
      return {x:p.side*clamp(p.side*at.x,.55,H-.4),y:clamp(at.y,1.0,3.1),z:sp?clamp(at.z??p.z??0,-2.3,2.3):0};
    }
    return {x:p.side*clamp(p.side*(p.x+p.dir*1.55),.75,H-.5),y:1.95,z:sp?clamp(p.z||0,-2.3,2.3):0};
  };

  P.castCheck=function(p,id){
    if(!ids.has(id))return old.castCheck.call(this,p,id);
    const st=p.cnt?.circus;
    if(id==='feisuo'){
      if(this.phase!=='rally')return '发球后才能荡索';
      if(st?.trapeze)return '正在荡索中';
      if(p.buff.prone>0||p.buff.slip>0||p.buff.stun>0||this.mods(p).fix||this.mods(p).noJump)return '当前无法荡索';
      return null;
    }
    if(id==='caiqiu'){
      if(this.phase!=='rally'&&!Y.skillPlacementOpen(this,id))return '发球后才能唤球';
      if(this.entOf('circusGlobe',p.idx))return '彩球已在场';
      return null;
    }
    if(id==='huoquan'){
      if(this.phase!=='rally'&&!Y.skillPlacementOpen(this,id))return '发球后才能架圈';
      if(this.entOf('circusHoop',p.idx))return '火圈已在场';
      return null;
    }
    return old.castCheck.call(this,p,id);
  };

  P.cast=function(p,id,aim,v){
    if(!ids.has(id))return old.cast.call(this,p,id,aim,v);
    const st=cs(p),vec=v||Y.skillVector(id,aim),sp=this.courtMode==='3d';
    if(st.lastSkill&&st.lastSkill!==id&&this.time-st.lastSkillAt<=10)addEncore(this,p,'连招衔接',false);
    st.lastSkill=id;st.lastSkillAt=this.time;
    if(id==='feisuo'){
      const to=this.circusTrapezeTarget(p,vec);
      const ax=(p.x+to.x)/2,az=((p.z||0)+to.z)/2,ay=Math.max(p.y+2.5,3.85);
      const mounted=st.riding?this.ents.find(e=>e.id===st.riding&&e.k==='circusGlobe'):null;
      st.riding=0;st.airFromTrapeze=true;st.freeHoopUsed=false;
      st.trapeze={ax,ay,az,sx:p.x,sy:Math.max(p.y,.32),sz:p.z||0,tx:to.x,tz:to.z,ty:to.y,arcH:to.arcH,t:R.trapeze.dur,T:R.trapeze.dur};
      st.acroShot=Math.max(st.acroShot,1.6);
      p.onGround=false;p.vy=0;p.replan=true;p.skillCd=Math.min(p.skillCd,.12);
      this.addEnt('afterimg',p.idx,p.x,p.y,.32,{z:p.z||0});
      if(mounted){
        // 联动：踩球起索 -> 免费将彩球踢向前场垫球，并返还 4 能量 + 叠喝彩！
        const targetX=this.pred&&!this.pred.hidden&&this.pred.landX*p.side>.2&&this.shuttle.lastHitter!==p.idx
          ?this.pred.landX:p.side*clamp(p.side*(mounted.x+p.dir*2.6),.45,this.halfOf(p.idx)-.35);
        const targetZ=sp?(this.pred?.landZ??mounted.z??0):0;
        const dx=targetX-mounted.x,dz=sp?(targetZ-(mounted.z||0)):0,d=Math.hypot(dx,dz)||1;
        const spd=R.globe.kickSpeed*(mounted.burning>0?R.globe.burnSpeed:1);
        mounted.vx=dx/d*spd;mounted.vz=sp?dz/d*spd:0;mounted.tossing=1.45;mounted.recalling=false;
        this.gainEnergy(p,R.trapeze.globeRefund);
        if(mounted.burning>0)st.flameBlade=Math.max(st.flameBlade,R.hoop.flameBladeDur);
        this.addEnt('circusCombo',p.idx,mounted.x,.55,.45,{z:mounted.z||0,kind:'trapezeGlobe'});
        addEncore(this,p,'借球起索',false);
        this.proc(p,id,'联动 · 借球起索！ +'+R.trapeze.globeRefund+'能');
      }else{
        this.proc(p,id,'飞索荡起 · 再按空翻脱索');
      }
      return;
    }
    if(id==='caiqiu'){
      const at=this.circusGlobeTarget(p,vec);
      this.addEnt('circusGlobe',p.idx,at.x,at.y,R.globe.life,{
        z:at.z,vx:0,vz:0,kicks:R.globe.kicks,kickCd:0,spin:0,spinZ:0,q:[1,0,0,0],tossing:0,
        guardLeft:R.globe.guardUses,burning:0,burnCd:0,
      });
      p.skillCd=Math.min(p.skillCd,.12);
      this.proc(p,id,'杂技彩球登场 · 踩球加速 / 自动垫救');
      return;
    }
    const at=this.circusHoopTarget(p,vec);
    const uses=sp?R.hoop.uses:R.side.hoopUses;
    this.addEnt('circusHoop',p.idx,at.x,at.y,R.hoop.life,{
      z:at.z,n:uses,max:uses,moves:R.hoop.moves,warm:.14,spin:0,flash:0,
    });
    p.skillCd=Math.min(p.skillCd,.12);
    this.proc(p,id,'火圈燃起 · 人球双穿 (余'+uses+'次)');
  };

  P.recast=function(p,id,aim,v){
    if(!ids.has(id))return old.recast.call(this,p,id,aim,v);
    const st=cs(p),sp=this.courtMode==='3d',vec=v||Y.skillVector(id,aim);
    if(id==='feisuo'&&st.trapeze&&this.phase==='rally'){
      const tr=st.trapeze,u=clamp(1-tr.t/tr.T,0,1),sweet=u>=R.trapeze.sweetLo&&u<=R.trapeze.sweetHi;
      const inp=this.inputs[p.idx]||{},raw=this._skillAim3D;
      let dx=sp&&raw?raw.y*p.dir:!sp&&vec?.manual?vec.x*p.dir:(inp.move||0)*p.dir;
      let dz=sp?(raw?.x??inp.strafe??0):0;
      if(Math.hypot(dx,dz)<.08){
        dx=tr.tx-tr.sx;dz=sp?tr.tz-tr.sz:0;
        if(!dx&&!dz)dx=p.dir;
      }
      const n=Math.hypot(dx,dz)||1;dx/=n;dz/=n;
      st.trapeze=null;
      p.vx=dx*R.trapeze.flipSpeed;
      if(sp)p.vz=dz*R.trapeze.flipSpeed*.85;
      p.vy=R.trapeze.flipUp+(sweet?.95:0);
      p.onGround=false;
      st.acroUntil=Math.max(st.acroUntil,this.time+R.encore.window);
      st.acroShot=Math.max(st.acroShot,1.6);
      this.addEnt('circusFlip',p.idx,p.x,p.y+.9,.45,{z:p.z||0,sweet:sweet?1:0});
      if(sweet){
        this.gainEnergy(p,R.trapeze.sweetEnergy);
        st.hover=Math.max(st.hover,R.trapeze.sweetHover);
        this.proc(p,id,'完美脱索空翻！ +'+R.trapeze.sweetEnergy+'能');
      }else{
        st.hover=Math.max(st.hover,.35);
        this.proc(p,id,'脱索空翻');
      }
      return true;
    }
    if(id==='caiqiu'){
      const g=this.entOf('circusGlobe',p.idx);
      if(!g||g.kicks<=0||g.kickCd>0||st.kick||this.phase!=='rally')return false;
      const raw=this._skillAim3D,recall=sp?(raw?.y??0)<-.25:Y.globeRecall(vec);
      if(!sp&&!recall&&!nearGlobe(p,g))return false;
      let tx,tz;
      if(recall){tx=p.x;tz=p.z||0;}
      else if(sp&&raw&&Math.hypot(raw.x,raw.y)>.15){
        tx=p.side*clamp(p.side*(g.x+p.dir*raw.y*3.6),.45,this.halfOf(p.idx)-.35);
        tz=clamp((g.z||0)+raw.x*2.6,-2.4,2.4);
      }else if(this.pred&&!this.pred.hidden&&this.pred.landX*p.side>.2&&this.shuttle.lastHitter!==p.idx){
        tx=this.pred.landX;tz=sp?(this.pred.landZ??g.z??0):0;
      }else{
        tx=p.side*clamp(p.side*(g.x+p.dir*3.2),.45,this.halfOf(p.idx)-.35);
        tz=g.z||0;
      }
      const dx=tx-g.x,dz=sp?(tz-(g.z||0)):0,d=Math.hypot(dx,dz)||1;
      if(!sp&&!recall){
        st.kick={id:g.id,age:0,dir:Math.sign(dx)||p.dir,dx:(g.x-p.x)*p.dir,mounted:st.riding===g.id};
        g.vx=g.vz=g.tossing=0;g.recalling=false;
        return true;
      }
      const spd=R.globe.kickSpeed*(g.burning>0?R.globe.burnSpeed:1);
      g.vx=dx/d*spd;g.vz=sp?dz/d*spd:0;
      g.kicks--;g.kickCd=R.globe.kickCd;g.tossing=recall?0:1.5;g.recalling=recall;
      if(st.riding===g.id&&p.onGround)p.y=0;
      st.riding=0;st.acroUntil=Math.max(st.acroUntil,this.time+R.encore.window);
      this.addEnt('circusPop',p.idx,g.x,.42,.3,{z:g.z||0});
      this.proc(p,id,recall?'勾球召回':'踢球滚出 · 垫起低球');
      return true;
    }
    if(id==='huoquan'){
      const h=this.entOf('circusHoop',p.idx);
      if(!h||!(h.moves>0)||this.phase!=='rally')return false;
      const at=this.circusHoopTarget(p,vec);
      let fastSnap=false;
      if(!vec?.manual&&!this._skillAim3D){
        const s=this.shuttle;
        if(this.phase==='rally'&&s.live&&s.lastHitter===p.idx&&!s.crossedNet&&s.x*p.side>.22){
          const lead=.14;
          at.x=p.side*clamp(p.side*(s.x+s.vx*lead),.45,this.halfOf(p.idx)-.35);
          at.y=clamp(s.y+s.vy*lead-.5*C.G*lead*lead,1.0,3.1);
          if(sp)at.z=clamp((s.z||0)+(s.vz||0)*lead,-2.35,2.35);
          fastSnap=true;
        }else{
          at.x=p.side*clamp(p.side*(p.x+p.dir*1.45),.65,this.halfOf(p.idx)-.45);
          at.y=clamp(p.y+1.65,1.15,2.75);
          if(sp)at.z=clamp(p.z||0,-2.3,2.3);
        }
      }
      h.moves--;h.moveFrom={x:h.x,y:h.y,z:h.z||0};h.moveTo=at;
      h.moveT=h.moveD=fastSnap?.14:.22;
      this.proc(p,id,fastSnap?'火圈追球补燃！':'火圈移位 (余'+h.moves+'次)');
      return true;
    }
    return old.recast.call(this,p,id,aim,v);
  };

  P.mods=function(p){
    const M=old.mods.call(this,p);
    if(!this.skillsOn)return M;
    if((p.cnt?.circusScorch||0)>0)M.move*=R.hoop.burnSlowMul;
    const st=p.cnt?.circus;
    if(!st)return M;
    if(this.hasPassive(p,'hecai')&&st.encore>0){
      M.move*=1+st.encore*R.encore.movePer;
      M.accel*=1+st.encore*R.encore.accelPer;
      M.reach*=1+st.encore*R.encore.reachPer;
    }
    if(st.trapeze){M.reach*=R.trapeze.reach;M.timing*=R.trapeze.timing;}
    if(st.hover>0){M.reach*=1.22;M.timing*=1.16;}
    if(st.acroShot>0){M.smashCost*=R.trapeze.acroSmashCost;M.swing*=.82;}
    if(st.riding){M.move*=this.courtMode==='3d'?R.globe.rideMove:R.side.rideMove;M.accel*=R.globe.rideAccel;M.reach*=R.globe.rideReach;}
    if(st.dash>0){M.move*=R.hoop.dashMove;M.swing*=R.hoop.dashSwing;}
    return M;
  };

  P.skHitQ=function(p,q,ctx){
    q=old.skHitQ.call(this,p,q,ctx);
    const st=p.cnt?.circus;
    if(st?.finale>0&&personalReturn(this,p,ctx)){
      ctx.circusFloor=.95;
      q=Math.max(q,ctx.circusFloor);
    }
    return q;
  };

  P.afterHit=function(p,shot,q,ctx){
    const s=this.shuttle,flame=s.circusFlame;
    const manual=personalReturn(this,p,ctx),follow=manual&&s.selfToss===p.idx;
    const hitFlame=manual&&flame?.o===1-p.idx&&flame.hit===this.hitCount;
    clearCircusShot(s);
    old.afterHit.call(this,p,shot,q,ctx);
    if(hitFlame){
      p.vx-=p.dir*R.hoop.ballRecoil;
      const drain=this.courtMode==='3d'?R.hoop.ballStamDrain:R.side.ballStamDrain;
      this.spend(p,drain);
      p.cnt.circusScorch=R.hoop.burnSlowDur;
      this.addEnt('circusRingBurst',flame.o,p.x,p.y+1.1,.56,{z:p.z||0,kind:'impact',dx:-p.dir,dy:.25,dz:0});
      this.proc(p,'huoquan','烈焰震退 · -'+drain+'体 / 减速');
    }
    const st=p.cnt?.circus;
    if(!st||!manual)return;
    const fromTrapeze=!!st.trapeze;
    if(fromTrapeze){
      // 荡索途中挥拍命中：立刻顺势松手并给短时滞空，避免被索拖离球场！
      st.trapeze=null;
      st.hover=Math.max(st.hover,R.trapeze.hitHover);
      p.vx*=.45;if(this.courtMode==='3d')p.vz*=.45;p.vy=Math.max(p.vy,1.2);
    }
    const finale=spendFinale(this,p,true);
    const hadBlade=st.flameBlade>0;
    const hadAcro=fromTrapeze||st.hover>0||st.acroShot>0;
    if(hadBlade){
      st.flameBlade=0;
      const pace=finale?R.encore.finaleFlamePace:R.hoop.ballBoost;
      igniteShuttle(this,p,pace,finale?'压轴烈焰一击！ 提速28%':'烈焰拍刃出球！ 提速22%',{x:s.x,y:s.y,z:s.z||0});
    }else if(finale){
      s.circusPace=R.encore.finalePace;s.ver++;this.rePred();
    }else if(hadAcro){
      st.acroShot=0;
      s.circusPace=R.trapeze.acroPace;s.ver++;this.rePred();
    }else if(follow){
      s.circusPace=R.globe.followPace;s.ver++;this.rePred();
    }
    const acro=follow||fromTrapeze||st.hover>0||st.riding>0||st.dash>0||this.time<=st.acroUntil||q>=Y.HIT_QUALITY.perfect;
    s.circusReturn={o:p.idx,hit:this.hitCount,acro:acro&&!finale,finale};
  };

  P.handlePress=function(p,pr){
    const st=p.cnt?.circus,riding=st?.riding||0,ground=p.onGround;
    old.handlePress.call(this,p,pr);
    if(this.skillsOn&&pr.btn==='jump'&&riding&&ground&&!p.onGround){
      p.vy*=R.globe.jumpBoost;
      st.riding=0;st.acroUntil=Math.max(st.acroUntil,this.time+R.encore.window);
      st.acroShot=Math.max(st.acroShot,1.4);
      const g=this.ents.find(e=>e.id===riding);
      if(g){
        g.vx=p.dir*5.6;g.tossing=Math.max(g.tossing,.95);
        if(g.burning>0){
          st.flameBlade=Math.max(st.flameBlade,R.hoop.flameBladeDur);
          this.addEnt('circusCombo',p.idx,p.x,.6,.45,{z:p.z||0,kind:'flameVault'});
          this.proc(p,'caiqiu','烈焰蹬球高跃 · 拍刃燃焰！');
        }else{
          this.addEnt('circusPop',p.idx,p.x,.42,.3,{z:p.z||0});
          this.proc(p,'caiqiu','蹬球高跃！');
        }
      }
    }
  };

  P.skPlayer=function(p,dt){
    old.skPlayer.call(this,p,dt);
    if((p.cnt?.circusScorch||0)>0){p.cnt.circusScorch=Math.max(0,p.cnt.circusScorch-dt);if(p.cnt.circusScorch<=0)delete p.cnt.circusScorch;}
    const st=p.cnt?.circus;if(!st||!this.skillsOn)return;
    const sp=this.courtMode==='3d',H=this.halfOf(p.idx);
    if(st.finale>0&&this.phase==='rally'){st.finale=Math.max(0,st.finale-dt);if(st.finale<=0)st.encore=0;}
    if(st.dash>0)st.dash=Math.max(0,st.dash-dt);
    if(st.hoopBurst>0)st.hoopBurst=Math.max(0,st.hoopBurst-dt);
    if(st.flameBlade>0)st.flameBlade=Math.max(0,st.flameBlade-dt);
    if(st.acroShot>0)st.acroShot=Math.max(0,st.acroShot-dt);
    if(st.hover>0){
      st.hover=Math.max(0,st.hover-dt);
      if(!p.onGround&&p.vy<-1.8)p.vy=-1.8;
      if(p.onGround)st.hover=0;
    }
    if(p.onGround&&!st.trapeze&&!st.riding)st.airFromTrapeze=false;
    // 1. Trapeze pendulum swing
    if(st.trapeze){
      if(this.phase!=='rally'||p.buff.stun>0||p.buff.jawBind>0){st.trapeze=null;}
      else{
        const tr=st.trapeze,prev=Y.circusArcPoint(tr,1-tr.t/tr.T);
        tr.t=Math.max(0,tr.t-dt);
        const next=Y.circusArcPoint(tr,1-tr.t/tr.T);
        if(dt>1e-5){
          p.vx=(next.x-prev.x)/dt;p.vy=(next.y-prev.y)/dt;
          if(sp)p.vz=tr.t>1e-9?(next.z-prev.z)/dt:0;
        }
        p.x=p.side*clamp(p.side*next.x,.35,H-.25);p.y=next.y;
        if(sp)p.z=clamp(next.z,-2.65,2.65);
        p.onGround=false;
        if(tr.t<=1e-9){st.trapeze=null;p.vy=Math.max(p.vy,1.1);st.acroUntil=Math.max(st.acroUntil,this.time+R.encore.window);}
      }
    }
    // 2. Riding circus globe
    const globe=this.phase==='rally'&&this.entOf('circusGlobe',p.idx);
    if(globe&&!st.trapeze){
      const kicking=globe.tossing>0;
      if(st.riding===globe.id){
        if(!p.onGround||kicking){st.riding=0;if(p.onGround)p.y=0;}
        else{
          const dx=p.x-globe.x,dz=sp?(p.z||0)-(globe.z||0):0;
          globe.x=p.x;if(sp)globe.z=p.z||0;
          const ds=rollGlobe(globe,dx,dz);
          if(ds>0)st.ridePhase=(st.ridePhase||0)+Math.PI*2*ds/.48;
          p.y=R.globe.rideLift;
          st.acroUntil=this.time+R.encore.window;
        }
      }else if(!kicking&&!st.kick&&(p.onGround||(p.y<=.88&&p.vy<=0))&&distXZ(p,globe,sp)<=R.globe.radius){
        st.riding=globe.id;p.onGround=true;p.y=R.globe.rideLift;p.vy=0;
        globe.x=p.x;if(sp)globe.z=p.z||0;
        globe.vx=globe.vz=0;globe.recalling=false;
        st.acroUntil=this.time+R.encore.window;
        if(st.airFromTrapeze){
          // 联动：飞索落球 -> 叠喝彩 + 补踢次 + 短暂蓄势！
          st.airFromTrapeze=false;
          globe.kicks=Math.min(R.globe.kicks,globe.kicks+1);
          st.acroShot=Math.max(st.acroShot,1.4);
          this.addEnt('circusCombo',p.idx,globe.x,.55,.45,{z:globe.z||0,kind:'landGlobe'});
          addEncore(this,p,'飞索落球',false);
          this.proc(p,'caiqiu','联动 · 飞索落球！ +1踢次');
        }
      }
    }else if(st.riding){
      st.riding=0;if(p.onGround)p.y=0;
    }
    if(!sp)stepKick(this,p,globe,st,dt);
    // 3. Player dashing / swinging / riding through own circus fire hoop
    const hoop=this.entOf('circusHoop',p.idx);
    if(hoop&&this.phase==='rally'&&hoop.n>0&&hoop.age>=hoop.warm){
      const aerialNow=!!st.trapeze||st.hover>0;
      const py=p.y+1.0;
      const inside=Math.abs(p.x-hoop.x)<(aerialNow?1.15:.95)&&Math.abs(py-hoop.y)<(aerialNow?1.65:1.35)&&(!sp||Math.abs((p.z||0)-(hoop.z||0))<(aerialNow?1.35:1.2));
      const entered=inside&&st.insideHoop!==hoop.id;
      st.insideHoop=inside?hoop.id:0;
      if(entered&&this.time>=st.hoopCd){
        const aerial=!!st.trapeze||st.hover>0;
        const freePass=aerial&&!st.freeHoopUsed;
        if(freePass)st.freeHoopUsed=true;
        else hoop.n--;
        st.hoopCd=this.time+R.hoop.dashCd;
        st.dash=R.hoop.dashDur;
        st.hoopBurst=.58;
        st.flameBlade=Math.max(st.flameBlade,R.hoop.flameBladeDur);
        st.acroUntil=Math.max(st.acroUntil,this.time+R.encore.window);
        p.stamina=Math.min(C.STAM_MAX,p.stamina+R.hoop.dashStamina);
        if(p.onGround&&Math.abs(p.vx)>.2)p.vx+=Math.sign(p.vx)*2.4;
        const pSpd=Math.hypot(p.vx||0,p.vy||0,sp?(p.vz||0):0);
        const pdx=pSpd>.25?(p.vx||0)/pSpd:p.dir,pdy=pSpd>.25?(p.vy||0)/pSpd:(aerial?.2:.08),pdz=sp&&pSpd>.25?(p.vz||0)/pSpd:0;
        hoop.flash=.58;hoop.flashKind=aerial?'aerial':'player';hoop.flashDir={x:pdx,y:pdy,z:pdz};
        if(aerial){
          st.hover=Math.max(st.hover+.45,.65);
          this.addEnt('circusCombo',p.idx,hoop.x,hoop.y,.66,{z:hoop.z||0,kind:'aerialHoop',dx:pdx,dy:pdy,dz:pdz});
          addEncore(this,p,'烈焰飞人',false);
          this.proc(p,'huoquan','联动 · 烈焰飞人！ 拍刃燃焰');
        }else{
          this.addEnt('circusRingBurst',p.idx,hoop.x,hoop.y,.62,{z:hoop.z||0,kind:'player',dx:pdx,dy:pdy,dz:pdz});
          addEncore(this,p,'飞身钻圈',false);
          this.proc(p,'huoquan','钻圈冲刺！ 拍刃燃焰 +'+R.hoop.dashStamina+'体');
        }
        // If riding globe through hoop, ignite the globe too!
        if(globe&&st.riding===globe.id&&!(globe.burnCd>0))igniteGlobe(this,p,globe,hoop);
        if(hoop.n<=0)this.dropEnt(hoop);
      }
    }
  };

  P.skShuttle=function(previous,r){
    const s=this.shuttle,sp=this.courtMode==='3d';
    if(this.skillsOn&&this.phase==='rally'&&s.live&&!s.held&&!s.netHit&&!s.ctl){
      const ret=s.circusReturn;
      if(ret&&ret.hit===this.hitCount&&ret.o===s.lastHitter&&s.selfToss<0&&!s.isServe){
        const owner=this.players[ret.o];
        if(s.crossedNet){
          s.circusReturn=null;
          if(ret.acro||s.circusFlame)addEncore(this,owner,s.circusFlame?'穿圈烈焰球':'绝活补拍',true);
        }else if(!s.circusFlame){
          const h=this.entOf('circusHoop',owner.idx);
          const from=previous?{x:previous.x,y:previous.y,z:sp?(previous.z??this._previous3D?.z??s.z??0):0}:s;
          if(h&&h.n>0&&h.age>=h.warm&&hoopCatchesBall(from,s,h,sp)){
            h.n--;
            const pace=ret.finale?R.encore.finaleFlamePace:R.hoop.ballBoost;
            igniteShuttle(this,owner,pace,ret.finale?'压轴穿圈烈焰！ 提速28%':'穿圈烈焰球！ 提速22%',h);
            if(h.n<=0)this.dropEnt(h);
          }
        }
      }
      // B. Circus globe tossing a low/mid falling incoming shuttle (kicked OR stationary guard bounce!)
      if(s.crossedNet&&s.selfToss<0&&this.players[s.lastHitter]){
        const rec=this.players[1-s.lastHitter],g=rec&&this.entOf('circusGlobe',rec.idx);
        const ridden=g&&rec.cnt?.circus?.riding===g.id;
        if(g&&!ridden&&s.x*rec.side>.15&&s.vy<0){
          const activeKick=g.tossing>0;
          const burning=g.burning>0;
          const mul=burning?R.globe.burnRadius:1;
          const rad=(activeKick?R.globe.tossRadius:R.globe.guardRadius)*mul;
          const maxH=activeKick?R.globe.tossHeight:R.globe.guardHeight;
          const canCatch=activeKick||(g.guardLeft>0);
          if(canCatch&&s.y<=maxH&&dist(s,{x:g.x,y:.48,z:g.z||0},sp)<=rad){
            const tx=rec.side*clamp(rec.side*lerp(g.x,rec.x+rec.dir*.45,.72),.55,this.halfOf(rec.idx)-.45);
            const tz=sp?clamp(lerp(g.z||0,rec.z||0,.72),-2.3,2.3):0;
            const T=.56;
            s.vx=(tx-s.x)/T;s.vz=sp?(tz-(s.z||0))/T:0;s.vy=(2.45-s.y+.5*C.G*T*T)/T;
            this.touchShuttle(rec,'lift',burning?'烈焰彩球顶起':'彩球顶起','caiqiu',.78,true,{setup:true});
            s.selfToss=rec.idx;s.tossSkill='caiqiu';
            if(activeKick){g.tossing=0;g.vx*=.25;g.vz*=.25;}
            else g.guardLeft=Math.max(0,(g.guardLeft||1)-1);
            const st=cs(rec);
            st.acroShot=Math.max(st.acroShot,1.4);
            if(burning)st.flameBlade=Math.max(st.flameBlade,R.hoop.flameBladeDur);
            this.rePred();
            this.addEnt(burning?'circusCombo':'circusPop',rec.idx,g.x,.55,.4,{z:g.z||0,kind:'globeToss'});
            this.proc(rec,'caiqiu',burning?'烈焰顶起 · 下拍必燃焰！':'彩球顶起 · 亲手补拍！');
            return true;
          }
        }
      }
    }
    return old.skShuttle.call(this,previous,r);
  };

  P.skStep=function(dt){
    old.skStep.call(this,dt);
    const sp=this.courtMode==='3d',s=this.shuttle;
    if(s.circusFlame&&(!s.live||s.held||s.netHit||s.ctl||s.circusFlame.hit!==this.hitCount))clearFlame(s);
    if(s.circusPace&&(!s.live||s.held||s.netHit||s.ctl))s.circusPace=null;
    if(s.circusReturn&&(!s.live||s.held||s.netHit||s.ctl||s.circusReturn.hit!==this.hitCount))s.circusReturn=null;
    if(this.phase!=='rally')return;
    for(const e of this.ents){
      if(e.k==='circusGlobe'){
        if(e.kickCd>0)e.kickCd=Math.max(0,e.kickCd-dt);
        if(e.tossing>0)e.tossing=Math.max(0,e.tossing-dt);
        if(e.burning>0)e.burning=Math.max(0,e.burning-dt);
        if(e.burnCd>0)e.burnCd=Math.max(0,e.burnCd-dt);
        const owner=this.players[e.o],riding=owner?.cnt?.circus?.riding===e.id;
        // 触球帧保留球心位置，下一物理步才开始滚动。
        const kick=owner?.cnt?.circus?.kick;
        if(kick?.hit&&kick.id===e.id&&kick.age<R.side.kickWindup+dt-1e-8)continue;
        if(e.recalling&&!riding){
          const spd=R.globe.kickSpeed*(e.burning>0?R.globe.burnSpeed:1);
          const d=distXZ(e,owner,sp);
          if(d<=spd*dt){
            e.vx=e.vz=0;e.x=owner.x;if(sp)e.z=owner.z;e.recalling=false;
          }else{
            e.vx=(owner.x-e.x)*spd/d;e.vz=sp?(owner.z-e.z)*spd/d:0;
          }
        }
        // Subtle homing when kicked toward an incoming falling shuttle
        if(!riding&&e.tossing>0&&!e.recalling&&s.live&&s.lastHitter!==e.o&&this.pred&&!this.pred.hidden&&this.pred.landX*owner.side>.2){
          const tx=this.pred.landX,tz=sp?(this.pred.landZ??e.z??0):0;
          const dx=tx-e.x,dz=sp?(tz-(e.z||0)):0,d=Math.hypot(dx,dz);
          if(d>.25&&d<4.2){
            const pull=5.5*dt;
            e.vx+=dx/d*pull;if(sp)e.vz=(e.vz||0)+dz/d*pull;
          }
        }
        const prevGX=e.x,prevGZ=e.z||0;
        if(!riding&&(Math.abs(e.vx||0)>.05||Math.abs(e.vz||0)>.05)){
          const H=this.halfOf(e.o);
          e.x+=e.vx*dt;if(sp)e.z=(e.z||0)+(e.vz||0)*dt;
          const ax=owner.side*e.x;
          if(ax<.42){e.x=owner.side*.42;e.vx=-e.vx*.55;}
          else if(ax>H-.35){e.x=owner.side*(H-.35);e.vx=-e.vx*.55;}
          if(sp&&Math.abs(e.z)>2.45){e.z=clamp(e.z,-2.45,2.45);e.vz=-(e.vz||0)*.55;}
          const damp=Math.exp(-2.2*dt);
          e.vx*=damp;if(sp)e.vz=(e.vz||0)*damp;
          rollGlobe(e,e.x-prevGX,sp?(e.z||0)-prevGZ:0);
        }
        // 联动：滚动彩球穿过己方火圈 -> 烈焰彩球！
        if(!riding&&!(e.burnCd>0)&&Math.hypot(e.vx||0,e.vz||0)>.8){
          const h=this.entOf('circusHoop',e.o);
          if(h&&h.n>0&&h.age>=h.warm&&(Math.abs(e.x-h.x)<=.68||(prevGX-h.x)*(e.x-h.x)<=0)&&(!sp||Math.abs((e.z||0)-(h.z||0))<=1.25))igniteGlobe(this,owner,e,h);
        }
      }else if(e.k==='circusHoop'){
        e.spin=(e.spin||0)+dt*2.8;
        if(e.flash>0)e.flash=Math.max(0,e.flash-dt);
        if(e.moveT>0&&e.moveTo){
          e.moveT=Math.max(0,e.moveT-dt);
          const u=1-e.moveT/(e.moveD||.22),ez=u*u*(3-2*u);
          e.x=lerp(e.moveFrom.x,e.moveTo.x,ez);
          e.y=lerp(e.moveFrom.y,e.moveTo.y,ez);
          e.z=lerp(e.moveFrom.z||0,e.moveTo.z||0,ez);
        }
      }
    }
  };

  P.touchShuttle=function(...args){
    clearCircusShot(this.shuttle);
    return old.touchShuttle.apply(this,args);
  };

  P.skReset=function(first){
    old.skReset.call(this,first);
    clearCircusShot(this.shuttle);
    for(const p of this.players)if(p.cnt&&'circusScorch' in p.cnt)delete p.cnt.circusScorch;
    for(const e of this.ents){
      if(e.k==='circusGlobe'||e.k==='circusHoop')cs(this.players[e.o]);
    }
  };

  const ready=Y.skillRecastReady,prepared=Y.skillPrepared,label=Y.skillRecastText,state=Y.skillState,preview=Y.skillPreview;
  Y.skillRecastReady=(m,p,id)=>{
    if(id==='feisuo')return !!p.cnt?.circus?.trapeze&&m.phase==='rally';
    if(id==='caiqiu'){const g=(m.ents||[]).find(e=>e.k==='circusGlobe'&&e.o===p.idx&&e.t>0);return !!g&&g.kicks>0&&!p.cnt?.circus?.kick&&!(g.kickCd>0)&&m.phase==='rally';}
    if(id==='huoquan'){const h=(m.ents||[]).find(e=>e.k==='circusHoop'&&e.o===p.idx&&e.t>0);return !!h&&(h.moves>0)&&m.phase==='rally';}
    return ready(m,p,id);
  };
  Y.skillPrepared=(m,p,id)=>{
    if(id==='feisuo')return !!p.cnt?.circus?.trapeze;
    if(id==='caiqiu')return (m.ents||[]).some(e=>e.k==='circusGlobe'&&e.o===p.idx&&e.t>0);
    if(id==='huoquan')return (m.ents||[]).some(e=>e.k==='circusHoop'&&e.o===p.idx&&e.t>0);
    return prepared(m,p,id);
  };
  Y.skillRecastText=(m,p,id)=>{
    if(id==='feisuo'&&p.cnt?.circus?.trapeze)return '脱索空翻';
    if(id==='caiqiu'){const g=(m.ents||[]).find(e=>e.k==='circusGlobe'&&e.o===p.idx&&e.t>0);if(g)return g.kicks>0?(m.courtMode!=='3d'&&!nearGlobe(p,g)?'后拖召回':'踢球 ×'+g.kicks):'彩球守场';}
    if(id==='huoquan'){const h=(m.ents||[]).find(e=>e.k==='circusHoop'&&e.o===p.idx&&e.t>0);if(h)return h.moves>0?'移圈 '+h.moves:'火圈 ×'+h.n;}
    return label(m,p,id);
  };
  Y.skillState=function(m,p,id){
    const s=state(m,p,id);if(!s||!ids.has(id))return s;
    const st=p.cnt?.circus;
    const canAct=s.canAct&&s.recast&&s.wait<=(m.courtMode==='3d'?.10:.22);
    if(id==='feisuo'&&st?.trapeze){
      const tr=st.trapeze;
      return {...s,active:true,phase:'moving',label:'脱索空翻',remaining:tr.t,total:tr.T,ratio:clamp(tr.t/tr.T,0,1),canAct};
    }
    if(id==='caiqiu'){
      const g=(m.ents||[]).find(e=>e.k==='circusGlobe'&&e.o===p.idx&&e.t>0);
      if(g){
        const lbl=m.phase!=='rally'?'待发球':st?.kick?'踢球中':g.kicks>0?(m.courtMode!=='3d'&&!nearGlobe(p,g)?'后拖召回':'踢球 '+g.kicks):'彩球滚行';
        return {...s,active:true,phase:g.kicks>0?'prepared':'active',label:lbl,remaining:g.t,total:R.globe.life,ratio:clamp(g.t/R.globe.life,0,1),charges:g.kicks,maxCharges:R.globe.kicks,canAct};
      }
    }
    if(id==='huoquan'){
      const h=(m.ents||[]).find(e=>e.k==='circusHoop'&&e.o===p.idx&&e.t>0);
      if(h){
        const lbl=m.phase!=='rally'?'待发球':h.moves>0?'移圈 '+h.moves:'火圈 '+h.n;
        return {...s,active:true,phase:h.moves>0?'prepared':'active',label:lbl,remaining:h.t,total:R.hoop.life,ratio:clamp(h.t/R.hoop.life,0,1),charges:h.n,maxCharges:h.max,canAct};
      }
    }
    return s;
  };
  Y.skillPreview=function(m,p,id,v){
    if(id==='feisuo'){
      const to=P.circusTrapezeTarget.call(m,p,v);
      const tr={sx:p.x,sy:Math.max(p.y,.32),sz:p.z,tx:to.x,tz:to.z,ty:to.y,arcH:to.arcH};
      const pts=Array.from({length:15},(_,i)=>Y.circusArcPoint(tr,i/14));
      return {pts,mark:to,label:'荡索抢点 · 再按空翻滞空',good:true};
    }
    if(id==='caiqiu'){
      const g=m.courtMode!=='3d'&&(m.ents||[]).find(e=>e.k==='circusGlobe'&&e.o===p.idx&&e.t>0);
      if(g){
        const recall=Y.globeRecall(v),near=nearGlobe(p,g);
        return {mark:{x:recall?p.x:g.x,y:g.y},label:recall?'召回脚边':near?'踢向落区':'靠近彩球或后拖召回',good:recall||near};
      }
      const at=P.circusGlobeTarget.call(m,p,v);
      return {mark:at,label:'踩球提速高跃 · 自动垫救低球',good:true};
    }
    if(id==='huoquan'){
      const at=P.circusHoopTarget.call(m,p,v);
      return {mark:at,label:'人穿燃刃 · 球穿烈焰加速',good:true};
    }
    return preview(m,p,id,v);
  };
  const pack=Y.skPack,unpack=Y.skUnpack;
  Y.skPack=function(m){
    const k=pack(m);if(!k)return k;
    const circus=m.players.map(p=>p.cnt?.circus?JSON.parse(JSON.stringify(p.cnt.circus)):null);
    if(circus.some(Boolean))k.circus=circus;
    const scorch=m.players.map(p=>p.cnt?.circusScorch||0);
    if(scorch.some(v=>v>0))k.circusScorch=scorch;
    if(m.shuttle.circusFlame)k.circusFlame={...m.shuttle.circusFlame};
    if(m.shuttle.circusPace)k.circusPace=m.shuttle.circusPace;
    return k;
  };
  Y.skUnpack=function(v,a,b,u){
    unpack(v,a,b,u);const k=b??a;
    v.players.forEach((p,i)=>{
      if(k?.circus?.[i])p.cnt.circus=JSON.parse(JSON.stringify(k.circus[i]));
      if(k?.circusScorch?.[i]>0)p.cnt.circusScorch=k.circusScorch[i];else delete p.cnt.circusScorch;
    });
    v.shuttle.circusFlame=k?.circusFlame?{...k.circusFlame}:null;
    v.shuttle.circusPace=k?.circusPace||null;
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);

/** Read the same target calculations used by a cast without touching the match. */
(function(G){
  'use strict';
  const Y=G.YY;
  Y.skillPlacementPreview=function(m,p,id,aim){
    const spatial=m.courtMode==='3d';
    if(spatial?!Y.positionedSkills.has(id):!Y.deviceGhost(id))return null;
    if(id==='yueliang'&&(m.ents?.some(e=>e.k==='moon'&&e.o===p.idx)||
      m.shuttle.ctl?.k==='orbit'&&m.shuttle.ctl.o===p.idx))return null;
    const raw=spatial?Y.spatialSkillAim(m,p,id,aim):Y.cleanSkillAim(aim);
    const v=Y.skillVector(id,raw);
    if(id==='dangteng'&&m.shuttle.ctl?.k==='vineBow'&&m.shuttle.ctl.o===p.idx){
      const depth=spatial?v.y:v.x,deep=v.manual&&depth<-.15,mark={x:p.dir*(deep?m.halfOf(1-p.idx)-.6:1.15),y:.04,
        z:spatial?clamp((m.shuttle.z||0)+(v.manual?v.x:m.inputs?.[p.idx]?.strafe||0)*2,-2.15,2.15):0};
      return {mark,label:deep?'送往后场':'放到网前',line:[[m.shuttle.x,m.shuttle.y,m.shuttle.z||0],[mark.x,mark.y,mark.z]],good:true};
    }
    const proto=spatial?Y.Match3D.prototype:Y.Match.prototype;
    const view=Object.create(m instanceof Y.Match?m:proto);
    if(!(m instanceof Y.Match)){
      for(const key of ['sk','players','shuttle','time','phase','skillsOn','serving','practice','courtMode','ents','pred','inputs'])view[key]=m[key];
      view.sk||={half:[Y.C.HALF,Y.C.HALF]};view.env=m.env||{};
    }
    view._skillAim3D=spatial&&v.manual?raw:null;
    if(id!=='yueliang'&&!view.pred?.pts&&view.shuttle.live&&!view.shuttle.ctl&&!view.shuttle.hide&&!view.shuttle.veil&&!view.pred?.hidden&&!v.manual){
      const s=view.shuttle,env=view.physEnv();
      const flight=spatial?Y.simulate3D(s,env):Y.simulate(s.x,s.y,s.vx,s.vy,2,true,s.netHit,env);
      view.pred={...flight,t0:m.time};
    }
    let mark,shape,line,outline,detail={};
    if(id==='shensuo'||id==='youyou'){
      const at=Y.mechanicalPlacement(view,p,id,v);if(!at)return null;
      mark=at.mark;line=at.line;
    }else if(['xingmen','xingyin','tianan','jiaoyan','fanlun'].includes(id)){
      const preview=Y.skillPreview(view,p,id,v);
      mark=preview.mark;line=preview.line;detail=preview;
      if(id==='xingyin'){
        const garden=p.cnt?.garden;
        const index=garden?.vines?.placed||0;
        shape={k:'siphonVine',index,note:(garden?.vines?.order||garden?.notes)?.[index]||'C'};
      }else if(id==='tianan'||id==='jiaoyan'||id==='fanlun'){
        const kind={tianan:'paperCart',jiaoyan:'paperPuppet',fanlun:'paperStage'}[id];
        const live=view.entOf(kind,p.idx);
        if(live&&id!=='tianan')mark={x:live.x,y:live.y,z:live.z};
        if(id==='tianan'){
          if(live?.rolling&&!v.manual)mark={x:live.x,y:live.y,z:live.z};
          line=[[live?.x??p.x,.04,live?.z??p.z??0],[mark.x,.04,mark.z]];
        }
        shape={k:kind,rider:live?.rider,n:live?.n??2};
      }
    }else if(id==='fanshe')mark=view.reflectorPosition(p,v);
    else if(id==='dangteng')mark=view.skillTarget(p,'fanshe',v);
    else if(id==='luchao'){
      const live=Y.botanyTarget(view,p);
      if(live)return null;
      mark=Y.specimenPosition(view,p,v);
      if(!mark)return null;
      shape={k:'specimen',recipe:Y.botanyRecipe(p.cnt?.garden?.notes).species,stage:2};
    }else if(id==='jibei'){
      const live=(m.ents||[]).find(e=>e.k==='newskill'&&e.sid===id&&e.o===p.idx&&e.t>0);
      mark=live?{x:live.x,y:0,z:live.z||0}:view.skillTarget(p,id,v);
      shape={height:live?.raised?0:1.25};
    }else if(id==='huanzuo'){
      mark={...view.schoolSeatTarget(p,v),y:.025};
      const o=m.players[1-p.idx];
      line=[[o.x,.05,o.z||0],[mark.x,.05,mark.z]];
    }else if(id==='caiqiu'){
      detail=Y.skillPreview(view,p,id,v);mark=detail.mark;
    }else if(id==='huoquan'){
      mark=Y.Match.prototype.circusHoopTarget.call(view,p,v);
    }else mark=view.skillTarget(p,id,v);
    if(!mark)return null;
    const state=Y.skillState(view,p,id),good=detail.good!==false&&state?.canAct===true;
    if(id==='yueliang'&&!good)return null;
    if(id==='shuangji')outline={x:mark.half,z:mark.width};
    if(id==='huanzuo')outline={x:.95,z:.95};
    return {id,mark:{z:0,...mark},shape,line,outline,good,label:detail.good===false?detail.label:Y.SKILLS[id].short};
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
