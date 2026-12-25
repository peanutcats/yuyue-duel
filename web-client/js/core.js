/* 羽跃对决 · 核心常量与羽毛球物理
 * 世界坐标（米）：x 沿球场长度，网在 x=0；左方选手 x<0，右方选手 x>0；y 向上，地面 y=0。
 */
(function (G) {
  'use strict';
  const YY = (G.YY = G.YY || {});
  YY.cleanCourtMode = ()=>'2d';
  YY.createMatch = opt=>new YY.Match({...opt,courtMode:'2d'});
  YY.createAI = (m,...args)=>new YY.AI(m,...args);
  YY.skillDescription = id=>YY.SKILLS[id]||null;
  YY.courtStick = (x, y) => {
    const d = Math.hypot(x, y);
    if (!Number.isFinite(d) || d <= .14) return { x: 0, y: 0 };
    const travel=YY.clamp((d-.14)/.72,0,1);
    // Fine net steps near centre, full sideline sprint at the outer rim.
    // Remove tiny cross-axis drift on straight pushes. Radial strength is
    // preserved, so sliding onto a diagonal never adds speed.
    const straighten=v=>v*YY.clamp((Math.abs(v)/d-.055)/.105,0,1);
    x=straighten(x);y=straighten(y);
    const k=(.081+.919*travel*(.70+.30*travel))/Math.hypot(x,y);
    return { x: x * k, y: y * k };
  };
  YY.PHYSICS_VERSION = 86;
  YY.matchFrameRates = Object.freeze([60, 90, 120]);
  YY.matchFrameRate = value => YY.matchFrameRates.includes(value) ? value : 120;
  YY.nextFrameDue = (due, now, rate) => {
    const period = 1000 / rate;
    return due + (1 + Math.floor(Math.max(0, now + 1 - due) / period)) * period;
  };
  YY.starGate = Object.freeze({ minSpacing:4, netClearance:1.2, minHeight:1.3, radius:.62, rearmRadius:.76, transitTime:.4, absorbTime:.09, exitSpeed:.88 });
  YY.starGravity = Object.freeze({ active: 1.5, prepaid: .5, pulse: .65, invert: .7, ceiling: 6.6, drain: 6 });
  YY.zhuzhuRules = Object.freeze({ recall: 2, slide: .27, conceal: .26 });
  YY.yunhengRules = Object.freeze({
    cache: Object.freeze({ max: 3, energy: 3, speed: 15, high: 2.45, low: .65 }),
    fog: Object.freeze({ height: 2.35, lowered: 1.85, shortfall: 1 }),
    counter: Object.freeze({ cacheLimit: 2, stamina: 5, perCache: 5, absorbEnergy: 4 }),
  });
  YY.assistRules = Object.freeze({window:.42, interval:.9});
  YY.assistKinds = Object.freeze({jiaoyan:'paperPuppet', haomao:'mini', yueqiu:'appoint', jiezou:'teacherEcho'});
  YY.miniGuard=Object.freeze({life:12,returns:3,warm:.30,reach:1.12,vertical:1.10,lane:1.0,hop:.72,follow:.44});
  YY.sketchRules = Object.freeze({
    life: 12, cooldown: 3.2, window: 3,
    directionTolerance: 55, shift: 2.7, shiftTime: .4,
    borrow: 10, radius: 1.75, borrowShift: 2,
  });
  YY.ranranRules = Object.freeze({
    forecourt: 3.05,
    step: Object.freeze({ length: 2.2, secondLength: 2.35, duration: .23, window: 4 }),
    ribbon: Object.freeze({ length: 4.2, speed: 18, radius: .47, netRadius: .64, hold: 1.1, netHold: 1.45, follow: 2.4 }),
    domain: Object.freeze({ duration: 9, warmup: .22, width: 1.35, reinforcedWidth: 1.6,
      near: .10, far: 1.85, bottom: .12, height: 2.8, follow: 1.6 }),
    bow: Object.freeze({ energy: 4, stamina: 6 }),
  });
  YY.ribbonInPosition = (p, field, spatial) => p.side*p.x>=0 && p.side*p.x<=YY.ranranRules.forecourt &&
    (!spatial || Math.abs((p.z||0)-field.z)<=field.width);
  YY.siphonVine=Object.freeze({window:4,life:12,radius:2.85,minHeight:.16});
  YY.circusRules = Object.freeze({
    side: Object.freeze({rideMove:1.24, hoopUses:3, ballStamDrain:10, kickReach:1.02, kickWindup:.075, kickDuration:.34}),
    encore: Object.freeze({
      max: 3, movePer: .06, accelPer: .08, reachPer: .04,
      energy: 5, stamina: 6, cap: 5,
      finaleDur: 7.5, refund: 8, finaleStamina: 10, finalePace: 1.18, finaleFlamePace: 1.28,
      window: 1.8,
    }),
    trapeze: Object.freeze({
      dur: .92, span: 3.6, arcH: 1.15, reach: 1.25, timing: 1.2,
      flipSpeed: 8.8, flipUp: 5.2, sweetLo: .18, sweetHi: .78,
      sweetEnergy: 6, sweetHover: .85, hitHover: .35,
      acroPace: 1.12, acroSmashCost: .65, globeRefund: 4,
    }),
    globe: Object.freeze({
      life: 14, radius: 1.0, ballRadius: .34, rideMove: 1.30, rideAccel: 1.45, rideLift: .66, rideReach: 1.12,
      jumpBoost: 1.26, kicks: 3, kickCd: .45, kickSpeed: 11.2,
      tossRadius: 1.65, tossHeight: 2.25, guardRadius: 1.15, guardHeight: 1.55, guardUses: 2,
      burnDur: 5.5, burnSpeed: 1.25, burnRadius: 1.25, followPace: 1.10,
    }),
    hoop: Object.freeze({
      life: 12, uses: 4, moves: 2, radius: 1.48, width3D: 1.65,
      dashDur: 1.25, dashMove: 1.32, dashSwing: .72, dashCd: .75, dashStamina: 10,
      flameBladeDur: 2.5,
      ballBoost: 1.22, ballStamDrain: 12, ballRecoil: 3.4, burnSlowDur: .9, burnSlowMul: .78,
    }),
  });
  YY.mouthFlowerBite = Object.freeze({radius:.83, height:.52, bind:.65, slow:1.5, speed:.65, recoil:.18});
  YY.mouthFlowerLife = Object.freeze({sprout:.28, mature:8, rootDelay:2.5, rootLife:12, bites:3});
  YY.mouthFlowerGrowth = e => Math.min(1, Math.max(0, (e.age - YY.mouthFlowerLife.sprout) /
    (YY.mouthFlowerLife.mature - YY.mouthFlowerLife.sprout)));
  YY.mouthFlowerRootProgress = e => e.rooted ? 1 : e.rootStart == null || e.flying ? 0 :
    Math.min(1, Math.max(0, (e.age - e.rootStart) / YY.mouthFlowerLife.rootDelay));
  // Free matches use these presets; story and training retain their own goals.
  YY.SCORE_RULES = Object.freeze({7: 11, 15: 21, 21: 30});
  YY.matchFormat = value => {
    const target = [7, 15, 21].includes(Number(value)) ? Number(value) : 7;
    return {target, cap: YY.SCORE_RULES[target]};
  };
  YY.MATCH_VENUES = ['arena', 'sunset', 'neon', 'bamboo', 'harbor', 'aurora'];
  YY.HIT_QUALITY = Object.freeze({ normal: .4, perfect: .85, positionWeight: .55, timingWeight: .45 });
  YY.pointStamina = p => Math.min(YY.C.STAM_MAX, p.stamina + YY.C.STAM_POINT * p.st.regen);
  YY.hitTier = q => q >= YY.HIT_QUALITY.perfect ? 'perfect' : q < YY.HIT_QUALITY.normal ? 'strained' : 'normal';
  YY.baseContactQuality = (position, timing) => YY.clamp(
    YY.HIT_QUALITY.positionWeight * position + YY.HIT_QUALITY.timingWeight * timing, 0, 1);
  YY.staminaState = p => {
    const max = YY.C.STAM_MAX || 100, fresh = YY.C.STAM_FRESH || 45, lowT = YY.C.STAM_LOW || 22;
    const value = Math.max(0, Math.min(max, p.stamina ?? max));
    const ratio = value / max;
    const recovering = value < max - .5 && p.onGround && Math.hypot(p.vx || 0, p.vz || 0) < .6 && !p.swing && !p.shotQueue3D && (p.stamDelay || 0) <= 0;
    return {
      value, ratio, recovering, low: value < lowT, tired: value < fresh,
      color: value < lowT ? '#ff7e6b' : value < fresh ? '#ffd37a' : '#79e4bd',
      label: recovering ? '回气中' : value < lowT ? '力竭' : value < fresh ? '气喘' : '充沛',
    };
  };

  // Host services are supplied by the browser or the WeChat entry point.
  YY.platform = YY.platform || {
    createCanvas: () => G.document.createElement('canvas'),
    viewport: () => ({ W: G.innerWidth, H: G.innerHeight, dpr: G.devicePixelRatio || 1 }),
    hidden: () => !!G.document?.hidden,
    getStorage: key => G.localStorage?.getItem(key) ?? null,
    setStorage: (key, value) => G.localStorage?.setItem(key, value),
  };

  const C = (YY.C = {
    HALF: 6.7,          // 半场长度（底线到网）
    NET_H: 1.55,        // 网高
    SHUTTLE_R: 0.065,   // 球头半径：碰撞与绘制共用（羽毛裙为装饰）
    SHORT_LINE: 1.98,   // 前发球线
    LONG_LINE: 5.94,    // 双打后发球线（仅装饰）
    LINE_TOL: 0.05,     // 压线容差

    G: 9.8,
    DRAG: 1 / 4.6,      // 羽毛球真实二次阻力系数（气动特征长度 4.6 m，终端速度约 6.71 m/s）
    DT: 1 / 120,

    SHOULDER: 1.42,     // 肩高
    ARM: 0.85,          // 肩到拍面甜区距离
    REACH: 0.5,         // 甜区容差：|r-ARM| 小于该值才能击中
    REACH_FAST: 0.72,   // 接杀等快球时的扑救容差
    ANG_MIN: -88,       // 可击球方位角（以面向球网为 0°，向上为正）
    ANG_MAX: 132,

    MOVE: 5.2, ACCEL: 34, DECEL: 42, AIR_ACCEL: 9,
    JUMP_V: 4.4, JUMP_V_LOW: 2.7,
    X_NEAR: 0.45, X_FAR: 7.3,  // 离网可站位范围

    ENERGY_START: 10, ENERGY_MAX: 100, ENERGY_RETURN: 2, ENERGY_PERFECT: 1, ENERGY_SAVE: 2, ENERGY_RETURN_CAP: 10,
    ENERGY_WIN: 3, ENERGY_LOSS: 5, ENERGY_PER_STAMINA: 2, ENERGY_OVERFLOW_STAM_CAP: 10,
    ENERGY_RALLY_RATE: .5, ENERGY_RALLY_CAP: 2, ENERGY_SMASH: 1, ENERGY_FORCED_ERROR: 1,
    ENERGY_ASSIST_MULTIPLIER: .5,

    // 体力：跨分持续博弈的核心资源。单回合可承受更流畅的跑动与多拍对抗，但每分间恢复克制，
    // 逼迫玩家在抢攻爆发、拉高远回气与调度消耗对手之间做出取舍。
    // 体力低于 STAM_FRESH 进入气喘，低于 STAM_LOW 进入力竭，移动/起跳/扣杀威力显著下降。
    STAM_MAX: 100, JUMP_COST: 6.5, SMASH_COST: 10.5, STAM_REGEN: 5.5, STAM_DELAY: 0.65,
    STAM_RUN: 0.70,     // 冲刺跑动：超过慢步速度的部分，每 (m/s) 每秒消耗
    STAM_JOG: 1.85,     // 慢步/碎步调整：低于此速度移动不消耗体力
    STAM_TURN: 2.4,     // 全速急停折返一次的消耗
    STAM_LUNGE: 2.0,    // 跑动中弓步够球 / 下手救低球
    STAM_POWER: 1.1,    // 高远、挑球、推后场等发力球（后场再加一点）
    STAM_REST: 8.5,     // 回合中站稳（基本不动）每秒主动回气速率
    STAM_MOVE_REGEN: 0.9, // 碎步微调、发球准备时每秒缓慢恢复
    STAM_POINT: 14,     // 每分结束后仅小幅喘息恢复，让体力博弈贯穿多回合
    STAM_FRESH: 45,     // 高于此值处于充沛区（无疲劳惩罚）
    STAM_LOW: 22,       // 低于此值进入力竭红区（大幅衰弱）
    STAM_PERFECT_EFF: 0.70, // 完美时机击球体耗系数（节省 30%）
    STAM_STRAIN_COST: 1.4,  // 失位勉强捞球额外体耗

    SW_W0: 0.035,       // 挥拍有效窗口起点
    SW_W1: 0.205,       // 挥拍有效窗口终点
    SW_SWEET: 0.11,     // 最佳击球时刻
    SW_DUR: 0.34,        // 普通挥拍总时长（含收拍）
    SW_SMASH_DUR: 0.48, // 重杀保留完整随挥，但更快衔接回位
    SWING_COST: 1.5, SWING_POWER_COST: 2.2, SWING_MISS_COST: 1.6,
    SW_RECOVER: .05, SW_MISS_RECOVER: .14,
    SW_BUFFER: 0.09,    // 收拍将结束时，短暂保留最近一次击球按键
    JUMP_BUFFER: 0.14,  // 即将落地 / 落地缓冲期间保留一次起跳输入
    SMASH_MIN_Y: 2.45,  // 扣杀最低击球点

    SPEED_DISPLAY: 1.6, // 显示球速倍率（匹配真实气动阻力下的出球初速）
    SERVE_AUTO: 8,      // 超时自动发球
  });
  C.NET_CLEAR = C.NET_H + C.SHUTTLE_R; // 球头底部越过网带才算过网

  YY.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  YY.lerp = (a, b, t) => a + (b - a) * t;
  // Quicker first push, planting and direction changes on a dry floor.
  // Keep top speed, airborne steering, fatigue and skill restrictions intact.
  YY.courtPlant = (p,v,axis,ice) => {
    if(ice||!p.onGround||p.land>0||p.slow>0||p.drive!=null)return 1;
    if(Math.abs(axis)<.05)return 1.12;
    if(axis*v<-.4)return 1.10;
    return 1+.16*YY.clamp(1-Math.abs(v)/2.4,0,1);
  };
  // Local cork coordinates, from the pinched skirt to underhand contact.
  // The server and the drawn athlete use the same release clock.
  YY.serveCork2D = time => {
    const u = YY.clamp((time || 0) / .1, 0, 1);
    return { x: .38 + .04 * u, y: .95 - .05 * u * u };
  };
  // Distance per left/right cycle on the side-view court. Backpedals use shorter steps.
  YY.sideStride = velocity => {
    const speed=Math.abs(velocity);
    return (.56*Math.min(1,Math.sqrt(speed/.75))+.39*speed)*(velocity<0?.83:1);
  };
  YY.rand = (a, b) => a + Math.random() * (b - a);
  YY.gauss = (random = Math.random) => {
    let u = 0, v = 0;
    while (u === 0) u = random();
    while (v === 0) v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  YY.pick = (weights) => {
    // weights: {key: w}
    let sum = 0;
    for (const k in weights) sum += Math.max(0, weights[k]);
    let r = Math.random() * sum;
    for (const k in weights) {
      r -= Math.max(0, weights[k]);
      if (r <= 0) return k;
    }
    return Object.keys(weights)[0];
  };

  // 连续检测圆形球头与球网：先裁剪包围范围，再精确求网带顶端的圆形接触。
  YY.netContact = function (px, py, x, y, netH) {
    const NH = netH || C.NET_H, NC = NH + C.SHUTTLE_R;
    const dx = x - px, dy = y - py;
    let lo = 0, hi = 1;
    if (dx === 0) {
      if (Math.abs(px) > C.SHUTTLE_R) return null;
    } else {
      const a = (-C.SHUTTLE_R - px) / dx, b = (C.SHUTTLE_R - px) / dx;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    if (dy === 0) {
      if (py > NC) return null;
    } else {
      const f = (NC - py) / dy;
      if (dy < 0) lo = Math.max(lo, f);
      else hi = Math.min(hi, f);
    }
    if (lo > hi) return null;
    if (py + dy * lo <= NH) return lo; // 网面侧边
    const a = dx * dx + dy * dy;
    const b = 2 * (px * dx + (py - NH) * dy);
    const c = px * px + (py - NH) ** 2 - C.SHUTTLE_R ** 2;
    if (c <= 0) return 0;
    const disc = b * b - 4 * a * c;
    if (a === 0 || disc < 0) return null;
    const f = (-b - Math.sqrt(disc)) / (2 * a);
    return f >= 0 && f <= 1 ? f : null;
  };

  /** 推进一步羽毛球物理；返回 'net' | 'floor' | null。
   * env（可选）：{ drag: 阻力系数（高原空气稀薄更小）, wind: 水平风速 m/s（+x 吹向右场） } */
  // Rotation develops through the net. Live flight and prediction share this field.
  YY.curveWeight = function(x, curve) {
    const u = YY.clamp((x * curve.dir + .35) / 1.8, 0, 1);
    return .12 + .88 * u * u * (3 - 2 * u);
  };
  // Folded paper changes drag and lift along the real flight. Keeping the
  // stages spatial makes simulation, prediction and both camera modes agree.
  YY.paperAero = function(x,paper) {
    if(!paper)return {drag:1,gravity:1,wing:0,fold:0};
    const smooth=(a,b,v)=>{const u=YY.clamp((v-a)/(b-a),0,1);return u*u*(3-2*u);};
    const d=x*paper.dir;
    const open=paper.glide?smooth(.08,.62,d):0;
    const fold=paper.glide?smooth(paper.foldAt,paper.foldAt+.64,d):0;
    const wing=open*(1-fold);
    return {drag:(paper.dart?.37:1)*(1-.3*wing)+fold*1.65,
      gravity:1-.86*wing+.88*fold,wing,fold};
  };
  function stepFree2D(s, dt, env) {
    s.stepTime = 0;
    if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.vx) || !Number.isFinite(s.vy)) return null;
    const drag = Math.max(0, env && env.drag != null ? env.drag : C.DRAG);
    const wind = (env && env.wind) || 0;
    // 技能环境：netH 临时网高（防火墙），g 重力倍率（重力换班，负值＝向上飘）
    const netH = (env && env.netH) || C.NET_H, g0 = C.G * (env && env.g != null ? env.g : 1);
    const gFar = env && env.gFar; // 重力球：过到 gFar.side 那一侧后重力 ×gFar.m
    const ceil = env && env.ceil; // 重力翻转的球最高飘到这里，悬停等着落
    let remaining = dt, result = null, iter = 0;
    while (remaining > 1e-10 && ++iter <= 256) {
      const aero=env?.paper?YY.paperAero(s.x+s.vx*Math.min(remaining,C.DT)*.5,env.paper):null;
      // 鱼跃在过网后逐渐收速、加重。实飞与预测都在同一物理子步采样。
      const u=env?.plungeDir ? YY.clamp(((s.x+s.vx*Math.min(remaining,C.DT)*.5)*env.plungeDir-C.SHUTTLE_R)/.92,0,1) : 0;
      const plunge=u*u*(3-2*u);
      // 收线先绷紧再制动，按飞行距离渐入。只消去上升动量，下降段仍受重力和空气阻力作用。
      const reel=env?.reel;
      const v=reel?YY.clamp((s.x+s.vx*Math.min(remaining,C.DT)*.5-reel.x)*reel.dir/.36,0,1):0;
      const taut=v*v*(3-2*v);
      const g = (gFar && s.x * gFar.side > 0 ? g0 * gFar.m : g0)*(aero?.gravity??1)+C.G*(1.65*plunge+.55*taut);
      const rx = s.vx - wind, speed = Math.hypot(rx, s.vy);
      if (!Number.isFinite(speed)) break;
      // Midpoint integration preserves ballistic motion without drag and is
      // substantially less step-size dependent than the previous Euler update.
      // Small substeps also prevent strong drag from reversing the velocity.
      const air=drag*(aero?.drag??1)*(env?.cupAir?.glide&&s.x*env.cupAir.dir>0?.8:1);
      const h = Math.min(remaining, C.DT, 0.2 / Math.max(1e-9, air * speed));
      if (!(h > 0) || !Number.isFinite(h)) break;
      const spin=env?.curve ? env.curve.lift * env.curve.dir * YY.curveWeight(s.x, env.curve) : YY.clamp(Number(env?.spin)||0,-1.5,1.5);
      const k = air * speed;
      const brake=2.45*plunge+(reel?reel.brake*taut:0);
      const mx = s.vx + (-k * rx-spin*s.vy-brake*s.vx) * h / 2, my = s.vy + (-g - k * s.vy+spin*rx-6*taut*Math.max(0,s.vy)) * h / 2;
      const mk = air * Math.hypot(mx - wind, my);
      const vx = s.vx + (-mk * (mx - wind)-spin*my-brake*mx) * h, vy = s.vy + (-g - mk * my+spin*(mx-wind)-6*taut*Math.max(0,my)) * h;
      const px = s.x, py = Math.max(C.SHUTTLE_R, s.y);
      const x = px + mx * h, y = py + my * h;
      const floor = y <= C.SHUTTLE_R ? clampFraction((py - C.SHUTTLE_R) / Math.max(1e-12, py - y)) : null;
      const net = s.netHit ? null : YY.netContact(px, py, x, y, netH);
      if (floor !== null && (net === null || floor <= net)) {
        // Score at the first cork/ground contact, not the far end of a frame.
        s.x = px + (x - px) * floor; s.y = C.SHUTTLE_R;
        s.vx = YY.lerp(s.vx,vx,floor); s.vy = YY.lerp(s.vy,vy,floor);
        s.stepTime += h * floor;
        return 'floor';
      }
      if (net !== null) {
        const dir = Math.sign(mx) || (px < 0 ? 1 : -1);
        const ix = YY.lerp(s.vx,vx,net), iy = YY.lerp(s.vy,vy,net);
        s.y = py + (y - py) * net;
        const tape = s.y >= netH - .06;
        const ny = YY.clamp((s.y-netH)/C.SHUTTLE_R,0,1);
        const nx = YY.clamp(YY.lerp(px,x,net)/C.SHUTTLE_R,-1,1);
        const tangent = (ix*ny - iy*nx)*dir;
        const graze = ny > .65 && tangent*ny > 1.6;
        const force = YY.clamp((Math.abs(ix)*(.95-.45*ny) + .35*Math.abs(iy))/16,0,1);
        s.netImpact = { x:0, y:Math.min(s.y,netH), surface:tape?'tape':'mesh', dir, force, graze };
        if (graze) {
          // The upper lip sheds speed along the tangent and tips the cork over.
          s.x = 0; s.y = netH+C.SHUTTLE_R+.0002;
          s.vx = dir*tangent*ny*.54; s.vy = YY.clamp(-dir*nx*tangent*.32,.55,2.6);
        } else {
          s.x = -dir*(C.SHUTTLE_R+.0001);
          s.vx = -dir*Math.min(tape?2.3:1.35,Math.abs(ix)*(tape?.18:.085));
          s.vy = tape ? YY.clamp(iy*.30+.45,-2,1.8) : YY.clamp(iy*.23-.45,-3,.35);
          s.netHit = true; s.crossedNet = false; result = 'net';
        }
        // Integrate the rest of this substep with the outgoing velocity.
        s.stepTime += h*net; remaining -= h*net;
        continue;
      } else {
        s.vx = vx; s.vy = vy;
        s.x = x; s.y = y;
        if (ceil && s.y >= ceil - 1e-6) { s.y = Math.min(s.y, ceil); if (s.vy > 0) s.vy = 0; s.vx *= Math.max(0, 1 - 3 * h); } // 顶上悬停：横向也慢慢停住
        if (!s.netHit && ((px < C.SHUTTLE_R && x >= C.SHUTTLE_R) ||
            (px > -C.SHUTTLE_R && x <= -C.SHUTTLE_R))) s.crossedNet = true;
      }
      s.stepTime += h; remaining -= h;
    }
    return result;
  }
  // Use the same finite reversal for live play and trajectory prediction.
  YY.stepGravityFlight = function (s, dt, env, step) {
    // Short speed phases alter the flight clock and its prediction together, without shifting the target.
    const air=env?.cupAir;
    if(air?.pace && (s.x-air.until)*air.dir<0){
      const scale=air.pace;
      const result=YY.stepGravityFlight(s,dt*scale,{...env,cupAir:{...air,pace:0}},step);
      s.stepTime/=scale;
      return result;
    }
    if (!(env?.gravityPulse > 0) || !(dt > 0)) return step(s, dt, env);
    const reverse = Math.min(dt, Math.max(0, env.gravityPulse - (s.gravityElapsed || 0)));
    if (!reverse) return step(s, dt, env);
    const rules = YY.starGravity;
    const first = step(s, reverse, { ...env, g: -(env.g ?? 1) * rules.invert, ceil: rules.ceiling });
    const used = s.stepTime;
    s.gravityElapsed = (s.gravityElapsed || 0) + used;
    if (first === 'floor' || reverse === dt) return first;
    const rest = step(s, dt - reverse, env);
    s.stepTime += used;
    return rest || first;
  };
  YY.stepShuttle = (s,dt,env) => YY.stepGravityFlight(s,dt,env,stepFree2D);
  const clampFraction = value => Math.max(0, Math.min(1, value));
  /** 从给定状态模拟到落地。record=true 时返回轨迹点（相对时间） */
  YY.simulate = function (x, y, vx, vy, maxT, record, netHit, env) {
    const s = { x, y, vx, vy, netHit: !!netHit };
    const dt = C.DT;
    let t = 0, netY = null, apex = y;
    const pts = record ? [{ t: 0, x, y, vx, vy }] : null;
    maxT = maxT || 6;
    let i = 0;
    while (t < maxT - 1e-10) {
      const px = s.x, py = s.y;
      const r = YY.stepShuttle(s, Math.min(dt, maxT - t), env);
      if (!(s.stepTime > 0)) break;
      t += s.stepTime;
      i++;
      if (netY === null && (px < 0) !== (s.x < 0) && r !== 'net') {
        const f = px / (px - s.x);
        netY = py + (s.y - py) * f;
      }
      if (s.y > apex) apex = s.y;
      if (record && (i % 2 === 0 || r || t >= maxT - 1e-10)) pts.push({ t, x: s.x, y: s.y, vx: s.vx, vy: s.vy });
      if (r === 'floor') break;
    }
    return { landX: s.x, t, netHit: s.netHit, netY, apex, pts, ...(s.netImpact?{netImpact:s.netImpact}:{}) };
  };

  // 横屏高球的目标弧顶以场地米数计，两端和落点预测共用，不能依赖设备尺寸。
  // 无阻力抛体由上升、下降时间求初始斜率。按球场范围拟合二次阻力下的
  // 水平减速补偿，再由 solveSpeed 用实际积分器求落点，省去逐角度试射。
  YY.clearAngle = function (height, range, top = 4.8, env) {
    const rise = Math.max(.12, top - height);
    const drag = env?.drag ?? C.DRAG;
    const correction = 1 + drag * ((.55 - .035 * rise) * range + .23 * rise);
    const vertical = 2 * (rise + Math.sqrt(rise * (top - C.SHUTTLE_R)));
    return Math.min(72, Math.atan2(vertical, range * correction) * 180 / Math.PI);
  };

  // 匆忙拦截、低点击球或球已越过肩后时，蹬转和引拍都不能做满。
  YY.clearPreparation = function (at, height, forward) {
    const time = YY.clamp((at - C.SW_W0) / (.10 - C.SW_W0), 0, 1);
    const reach = YY.clamp((height - 1.65) / .45, 0, 1) * YY.clamp((forward + .55) / .55, 0, 1);
    return (.45 + .55 * time) * (.55 + .45 * reach);
  };

  // 贴网陡挑和拍面误差可能放大弧顶。只在出球前校验上升段，必要时收力让球落短。
  YY.clearSpeed = function (x, y, dir, angle, speed, env) {
    const r = angle * Math.PI / 180, cos = Math.cos(r) * dir, sin = Math.sin(r);
    const limit = Math.max(4.96, y + .2);
    const tooHigh = v => {
      const ball = {x, y, vx:v*cos, vy:v*sin, netHit:true};
      for (let t=0; t<1.5 && ball.vy>0; t+=C.DT) {
        YY.stepShuttle(ball, C.DT, env);
        if (ball.y > limit) return true;
      }
      return false;
    };
    if (!tooHigh(speed)) return speed;
    let lo = 0, hi = speed;
    for (let i=0; i<9; i++) {
      const mid = (lo+hi)*.5;
      if (tooHigh(mid)) hi = mid;
      else lo = mid;
    }
    return lo;
  };

  /** 固定角度，二分求初速度，使落点距离击球点 dist（沿 dir 方向） */
  YY.solveSpeed = function (x0, y0, dir, angDeg, dist, env) {
    const a = (angDeg * Math.PI) / 180;
    const ca = Math.cos(a) * dir, sa = Math.sin(a);
    const effDrag = env && env.drag != null ? env.drag : C.DRAG;
    let lo = 0.5, hi = effDrag > 0.12 ? 95 : 55;
    const range = (v) => (YY.simulate(x0, y0, v * ca, v * sa, 6, false, true, env).landX - x0) * dir;
    let rLo = range(lo), rHi = range(hi);
    while (rHi < dist && hi < 360) { lo = hi; rLo = rHi; hi *= 2; rHi = range(hi); }
    if (rHi < dist) return hi;
    if (rLo > dist) return lo;
    for (let i = 0; i < 24; i++) {
      // Safeguarded interpolation needs fewer full trajectory simulations than
      // always halving the speed range; stop once landing error is sub-millimetre.
      const u = YY.clamp((dist - rLo) / (rHi - rLo || 1), 0.1, 0.9);
      const m = lo + (hi - lo) * u, r = range(m);
      if (Math.abs(r - dist) < 0.0002) return m;
      if (r < dist) { lo = m; rLo = r; }
      else { hi = m; rHi = r; }
    }
    return (lo + hi) / 2;
  };

  /** 固定速度，在 [aLo,aHi] 内二分求角度（落点随角度增大而变远） */
  YY.solveAngle = function (x0, y0, dir, speed, dist, aLo, aHi, env) {
    const range = (deg) => {
      const a = (deg * Math.PI) / 180;
      return (YY.simulate(x0, y0, speed * Math.cos(a) * dir, speed * Math.sin(a), 6, false, true, env).landX - x0) * dir;
    };
    let lo = aLo, hi = aHi;
    let rLo = range(lo), rHi = range(hi);
    if (rLo >= dist) return lo;
    if (rHi <= dist) return hi;
    for (let i = 0; i < 22; i++) {
      const u = YY.clamp((dist - rLo) / (rHi - rLo || 1), 0.1, 0.9);
      const m = lo + (hi - lo) * u, r = range(m);
      if (Math.abs(r - dist) < 0.0002) return m;
      if (r < dist) { lo = m; rLo = r; }
      else { hi = m; rHi = r; }
    }
    return (lo + hi) / 2;
  };

  /** 计算过网高度（不考虑撞网），未到达网返回 -Infinity */
  YY.netClear = function (x0, y0, vx, vy, env) {
    const r = YY.simulate(x0, y0, vx, vy, 6, false, true, env);
    return r.netY === null ? -Infinity : r.netY;
  };

  YY.bookSwipe = function(dx,dy,forward,shared=false,spatial=false){
    const along=spatial?YY.courtAxes(dx,dy,shared).along*forward:
      Math.abs(dy)>Math.abs(dx)?dy:dx*forward;
    if(Math.hypot(dx,dy)<12||Math.abs(along)<(spatial?.27:8))return 0;
    return {x:Math.sign(along),y:0};
  };

  YY.SHOT_NAMES = {
    clear: '高远球', flatclear: '平高球', lift: '挑球', drop: '吊球', slice: '劈吊',
    net: '网前轻放', block: '放网', smash: '扣杀', drive: '平抽',
    kill: '网前扑球', halfsmash: '点杀', tumble: '搓球', push: '推后场',
    lserve: '发高远球', sserve: '发网前球', feed: '发球机',
  };
  // 归类：用于“重复球路被针对”的判断
  YY.SHOT_CAT = {
    clear: 'clear', flatclear: 'clear', lift: 'clear', lserve: 'clear',
    drop: 'drop', slice: 'drop', net: 'drop', block: 'drop', sserve: 'drop',
    smash: 'smash', drive: 'drive', kill: 'smash', halfsmash: 'smash', tumble: 'drop', push: 'clear',
  };

  if (typeof module !== 'undefined') module.exports = YY;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
