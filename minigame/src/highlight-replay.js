'use strict';

// Match-time snapshots are independent of playback and the next live rally.
const cameras = require('./replay-camera');
const SAMPLE_DT = 1 / 60;
const BUFFER_SEC = 3.2;
const MAX_FRAMES = Math.ceil(BUFFER_SEC / SAMPLE_DT) + 12;
const LIVE_DELAY = 0.42;      // 落地后先保留 0.42s 实时反馈，再切入特写回放
const FREEZE_END = 0.48;      // 末帧定格高亮落点
const CLIP_WINDOW = 1.38;     // 回放截取的赛场实况时长（秒）
const COOLDOWN_POINTS = 2;    // 普通精彩分间隔至少 2 分，避免打断连贯节奏

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t=clamp(t,0,1);return t*t*(3-2*t); };
// Hermite interpolation with limited tangents avoids overshooting the ground,
// the net or a sudden reversal at the bounds of the court.
function position(a,b,key,u,dt){
  const delta=b[key]-a[key];
  if(!delta||dt<=0)return a[key];
  const slope=p=>clamp((p['v'+key]||0)*dt/delta,0,2);
  return lerp(a[key],b[key],smooth(u))+delta*u*(1-u)*((1-u)*slope(a)-u*slope(b));
}
function entityView(e,next,u){
  if(!next||next.id!==e.id||next.k!==e.k||next.o!==e.o||next.ph!==e.ph||
    Math.hypot((next.x||0)-(e.x||0),(next.y||0)-(e.y||0),(next.z||0)-(e.z||0))>1.4)return e;
  const out={...e};
  for(const k of ['x','y','z','age','spin','angle','charge','radius','life'])
    if(Number.isFinite(e[k])&&Number.isFinite(next[k])&&Math.abs(next[k]-e[k])<2)out[k]=lerp(e[k],next[k],u);
  return out;
}

function clonePlayer(p) {
  return {
    idx: p.idx, side: p.side, dir: p.dir,
    x: p.x, y: p.y, z: p.z || 0,
    vx: p.vx, vy: p.vy, vz: p.vz || 0,
    onGround: p.onGround, stamina: p.stamina, energy: p.energy,
    runPhase: p.runPhase, flash: p.flash, land: p.land, slow: p.slow,
    swing: p.swing ? { ...p.swing, contact:p.swing.contact && {...p.swing.contact} } : null,
    motion: p.motion ? { ...p.motion } : null,
    buff: p.buff ? { ...p.buff } : {},
    cnt: { ...(p.cnt?.borrow && {borrow:{...p.cnt.borrow}}), ...(p.cnt?.teacher && {teacher:{...p.cnt.teacher}}) },
    gear: p.gear, market: p.market, kit: p.kit, passive: p.passive, st: p.st,
  };
}

// Keep only render data. Flight histories and entity references belong to
// the live simulator and would retain prior rallies or mutable positions.
function cloneEntity(e) {
  const {path,ref,bump,ver,...copy}=e;
  for(const key of Object.keys(copy)) {
    const v=copy[key];
    if(v && typeof v==='object')copy[key]=Array.isArray(v)
      ? v.map(q=>q && typeof q==='object'?{...q}:q) : {...v};
  }
  return copy;
}

function cloneShuttle(s) {
  return {
    x: s.x, y: s.y, z: s.z || 0,
    vx: s.vx, vy: s.vy, vz: s.vz || 0,
    live: s.live, held: s.held, speed: s.speed || 0,
    shot: s.shot, isServe: s.isServe, netHit: s.netHit,
    lastHitter: s.lastHitter, hide: s.hide, veil: s.veil,
    fire: s.fire, rocket: s.rocket, gold: s.gold,
    geoPace: s.geoPace, vinePace: s.vinePace, monkey: s.monkey,
    space3D: s.space3D, ver: s.ver, rainbow:s.rainbow&&{...s.rainbow}, selfToss:s.selfToss,
  };
}

function interpPlayer(a, b, u, dt) {
  if (!b || Math.hypot(b.x - a.x, b.y - a.y) > 1.2) return a;
  const out = {
    ...a,
    x: position(a,b,'x',u,dt), y: position(a,b,'y',u,dt), z: position(a,b,'z',u,dt),
    vx: lerp(a.vx, b.vx, u), vy: lerp(a.vy, b.vy, u), vz: lerp(a.vz, b.vz, u),
    runPhase: lerp(a.runPhase || 0, b.runPhase || 0, u),
    onGround: u < 0.5 ? a.onGround : b.onGround,
  };
  for(const k of ['flash','land','slow','stamina','energy'])if(Number.isFinite(a[k]+b[k]))out[k]=lerp(a[k],b[k],u);
  if (a.motion && b.motion) {
    out.motion = {};
    for (const k of Object.keys(a.motion)) out.motion[k] = lerp(a.motion[k] || 0, b.motion[k] || 0, u);
  }
  if (a.swing && b.swing && a.swing.style === b.swing.style && b.swing.t >= a.swing.t) {
    out.swing = { ...a.swing, t: lerp(a.swing.t, b.swing.t, u) };
  }
  return out;
}

function interpShuttle(a, b, u, dt) {
  if (!b || a.live !== b.live || a.ver !== b.ver || Math.hypot(b.x - a.x, b.y - a.y) > 2.2) return a;
  return {
    ...a,
    x: position(a,b,'x',u,dt), y: position(a,b,'y',u,dt), z: position(a,b,'z',u,dt),
    vx: lerp(a.vx, b.vx, u), vy: lerp(a.vy, b.vy, u), vz: lerp(a.vz, b.vz, u),
    speed: lerp(a.speed || 0, b.speed || 0, u),
  };
}

function createHighlightReplay(YY) {
  const C = YY.C;

  return {
    frames: [],
    hits: [],
    sampleAcc: 0,
    pointsSince: COOLDOWN_POINTS, // 允许首局首个精彩分直接触发
    state: 'idle', // 'idle' | 'pending' | 'playing'
    pending: null,
    play: null,
    onDone: null,

    reset() {
      this.outro=null;
      this.frames = [];
      this.hits = [];
      this.sampleAcc = 0;
      this.pointsSince = COOLDOWN_POINTS;
      this.state = 'idle';
      this.pending = null;
      this.play = null;
      this.onDone = null;
    },

    clearRally() {
      if (this.state === 'playing') return;
      this.frames = [];
      this.hits = [];
      this.sampleAcc = 0;
    },

    isPending() { return this.state === 'pending'; },
    isPlaying() { return this.state === 'playing'; },
    isActive() { return this.state !== 'idle'; },

    /** 仅在本地单机/双人对局的活跃回合与落点瞬间采样 */
    canRecord(app, m) {
      if (!m || !app || m.practice || app.academyMatch) return false;
      if (!['ai', 'local', 'story'].includes(app.mode)) return false;
      if (app.settings?.highlightReplay === false) return false;
      return m.phase === 'rally' || this.state === 'pending';
    },

    record(m, dt, app) {
      if (this.state === 'playing' || this.state === 'pending' && this.frames.at(-1)?.landMark) return;
      if (!this.canRecord(app, m)) return;
      this.sampleAcc += dt;
      if (this.frames.length && this.sampleAcc < SAMPLE_DT) return;
      this.sampleAcc = Math.max(0,this.sampleAcc-SAMPLE_DT)%SAMPLE_DT;
      if(this.frames.at(-1)?.t===m.time)this.frames.pop();
      this.frames.push({
        t: m.time,
        phase: m.phase,
        rally: m.rally,
        server: m.server,
        hitCount: m.hitCount,
        score: m.score.slice(),
        shuttle: cloneShuttle(m.shuttle),
        players: m.players.map(clonePlayer),
        entities: m.ents?.map(cloneEntity) || [],
        netUp: m.sk?.netUp || 0,
        landMark: m.landMark ? { ...m.landMark } : null,
      });
      if (this.frames.length > MAX_FRAMES) this.frames.shift();
      // 丢弃超过缓冲窗口的旧击球记录
      const cutoff = m.time - BUFFER_SEC - 0.5;
      while (this.hits.length && this.hits[0].t < cutoff) this.hits.shift();
    },

    onHit(e, m) {
      if (this.state === 'playing' || !e || e.feed || e.serve) return;
      const kmh = Math.round((e.displaySpeed ?? (e.speed || 0) * C.SPEED_DISPLAY) * 3.6);
      this.sampleAcc=SAMPLE_DT;
      this.hits.push({
        t: m.time,
        p: e.p,
        shot: e.shot,
        name: e.name || '',
        x: e.x, y: e.y, z: e.z ?? m.shuttle.z ?? 0,
        vx: e.vx || 0, vy: e.vy || 0, vz: e.vz ?? m.shuttle.vz ?? 0,
        q: e.q ?? 0.7,
        highSmash: !!e.highSmash,
        impactForce: e.impactForce ?? 0.75,
        fire: !!e.fire,
        save: !!e.save,
        lowSave: !!e.lowSave,
        device: !!e.device,
        kmh,
      });
      if (this.hits.length > 16) this.hits.shift();
    },

    /** 评估该分是否够格触发特写回放；够格时进入短暂延迟，先让玩家看清即时得分 */
    evaluatePoint(e, m, app) {
      if (this.state !== 'idle' || !e || !m || !app) return false;
      if (m.practice || app.academyMatch || !['ai', 'local', 'story'].includes(app.mode)) return false;
      if (app.settings?.highlightReplay === false) return false;
      if (app.P?.web?.reducedMotion?.()) return false;

      const isMatchWin = m.winner >= 0;
      const humanWin = app.mode === 'local' || app.isMe(e.winner);
      if (e.kind !== 'winner' || !humanWin || m.shuttle?.isServe) {
        this.pointsSince++;
        return false;
      }
      if (this.frames.length < 18) {
        this.pointsSince++;
        return false;
      }
      if (!isMatchWin && this.pointsSince < COOLDOWN_POINTS) {
        this.pointsSince++;
        return false;
      }

      // 查找制胜一拍（得分者最后一次击球）
      let strike = null;
      for (let i = this.hits.length - 1; i >= 0; i--) {
        if (this.hits[i].p === e.winner) { strike = this.hits[i]; break; }
      }
      if (!strike || strike.t < this.frames[0].t) {
        this.pointsSince++;
        return false;
      }
      const hadSave = this.hits.some(h => h.p === e.winner && (h.save || h.lowSave) && m.time - h.t <= 2.3);
      const shot = strike?.shot || e.shot || '';
      const isSmash = shot === 'smash';
      const isKill = shot === 'kill';
      const isHeavyHalf = shot === 'halfsmash' && (strike?.q ?? 0) >= 0.85;

      let tag = '';
      let priority = 0;
      if (isMatchWin) { tag = '赛点绝杀'; priority = 5; }
      else if (isSmash && strike?.highSmash) { tag = '腾空暴扣'; priority = 4; }
      else if (isSmash) { tag = '重杀制胜'; priority = 4; }
      else if (isKill) { tag = '网前扑杀'; priority = 4; }
      else if (hadSave) { tag = '绝境反杀'; priority = 3; }
      else if (e.nearLine) { tag = '极限压线'; priority = 3; }
      else if ((e.rally || 0) >= 8) { tag = e.rally + ' 拍决胜'; priority = 2; }
      else if (isHeavyHalf) { tag = '凌厉点杀'; priority = 2; }

      if (!tag) {
        this.pointsSince++;
        return false;
      }

      // 记录当前落点帧，确保缓冲里有落地瞬间
      this.state = 'pending';
      this.sampleAcc = SAMPLE_DT;
      this.record(m, SAMPLE_DT, app);

      this.pointsSince = 0;
      this.pending = {
        timer: LIVE_DELAY,
        winner: e.winner,
        tag,
        priority,
        kmh: strike && (isSmash || isKill || isHeavyHalf || (strike.kmh >= 165)) ? strike.kmh : 0,
        rally: e.rally || 0,
        strike,
        landX: e.x ?? m.landMark?.x ?? 0,
        landZ: m.landMark?.z ?? m.shuttle?.z ?? 0,
        isMatchWin,
        match: m,
      };
      return true;
    },

    startPlayback(app) {
      const p = this.pending;
      if (!p || this.frames.length < 10) {
        this.finish(app);
        return;
      }
      const clip = this.frames.slice();
      const endT = clip[clip.length - 1].t;
      const strikeT = p.strike ? clamp(p.strike.t, clip[0].t, endT) : Math.max(clip[0].t, endT - 0.55);
      const startT = Math.max(clip[0].t, Math.min(strikeT - 0.52, endT - CLIP_WINDOW));
      const trimmed = clip.filter(f => f.t >= startT - 0.04);
      if (trimmed.length < 6) {
        this.finish(app);
        return;
      }
      this.state = 'playing';
      this.pending = null;
      this.play = {
        frames: trimmed,
        startT: trimmed[0].t,
        endT: trimmed[trimmed.length - 1].t,
        strikeT,
        simT: trimmed[0].t,
        wallT: 0,
        freezeT: 0,
        speed: 0.72,
        fxFired: false,
        winner: p.winner,
        tag: p.tag,
        kmh: p.kmh,
        rally: p.rally,
        strike: p.strike,
        landX: p.landX,
        landZ: p.landZ,
        isMatchWin: p.isMatchWin,
        match: p.match,

      };
      app.input?.releaseAll();
      app.R.trail = [];
      app.R.banner = null;
      YY.Audio?.replayCue?.();
    },

    update(dt, app) {
      if (this.state === 'pending') {
        if (!this.pending) { this.state = 'idle'; return; }
        this.pending.timer -= dt;
        if (this.pending.timer <= 0) this.startPlayback(app);
        return;
      }
      if (this.state !== 'playing' || !this.play) return;
      const pl = this.play;
      pl.wallT += dt;

      if (pl.simT < pl.endT) {
        // 动态变速曲线：起跳蓄力 0.72x -> 击球瞬间 0.24x 子弹时间 -> 球路飞行 0.50x
        const dist = pl.simT - pl.strikeT;
        const rate=(.72-.48*smooth((dist+.31)/.23)+.28*smooth((dist-.09)/.27))*
          (.63+.37*smooth((pl.endT-pl.simT)/.115));
        pl.speed = rate;
        const prevT = pl.simT;
        pl.simT = Math.min(pl.endT, pl.simT + Math.min(dt,.066) * rate);

        if (!pl.fxFired && pl.strike && prevT <= pl.strikeT && pl.simT >= pl.strikeT) {
          pl.fxFired = true;
          pl.simT=pl.strikeT; // Always present an exact string-to-cork frame.
        }
      } else {
        pl.speed = 0;
        pl.freezeT += dt;
        if (pl.freezeT >= FREEZE_END) {
          const layer=app?.R&&cameras.capture(YY,app.R,pl.scene);
          if(layer)this.outro={layer,age:0};
          this.finish(app);
        }
      }
    },

    /** 任意点击 / 按键立即跳过回放，丝滑切回对局 */
    skip(app) {
      if (this.state === 'idle') return false;
      this.finish(app);
      return true;
    },

    finish(app) {
      const cb = this.onDone;
      this.state = 'idle';
      this.pending = null;
      this.play = null;
      this.onDone = null;
      this.frames = [];
      this.hits = [];
      if (app?.R) {
        app.R.trail = [];
        app.R.lines = [];
      }
      if (typeof cb === 'function') cb();
    },

    /** 生成当前回放时刻的插值比赛视图与动态特写镜头参数 */
    sampleView(m) {
      const pl = this.play;
      if (!pl || !pl.frames.length) return null;
      const fs = pl.frames, t = pl.simT;
      let idx = 0;
      for (let i = 0; i < fs.length - 1; i++) {
        if (fs[i + 1].t >= t) { idx = i; break; }
        idx = i;
      }
      if(fs[idx+1]?.t===t)idx++;
      const a = fs[idx], b = fs[Math.min(fs.length - 1, idx + 1)];
      const span = b.t - a.t;
      const u = span > 1e-5 ? clamp((t - a.t) / span, 0, 1) : 0;

      const view = Object.create(m);
      view.replaySource=m;
      view.ents=a.entities.map((e,i)=>entityView(e,b.entities[i],u));
      view.sk={...m.sk,netUp:a.netUp};
      view.pred=null;
      view.hint=null;
      view.time = t;
      view.phase = u < 0.5 ? a.phase : b.phase;
      view.rally = a.rally;
      view.server = a.server;
      view.hitCount = a.hitCount;
      view.score = a.score;
      view.shuttle = interpShuttle(a.shuttle, b.shuttle, u, span);
      view.players = a.players.map((pa, i) => interpPlayer(pa, b.players[i], u, span));
      view.landMark = a.landMark;
      if(pl.strike && !pl.strike.device){
        const sw=view.players[pl.winner].swing;
        if(sw && !sw.contact && t<pl.strikeT && pl.strikeT-t<.2) {
          view.players[pl.winner]={...view.players[pl.winner],swing:{...sw,
            contact:{x:pl.strike.x,y:pl.strike.y,z:pl.strike.z,t:sw.t+pl.strikeT-t}}};
        }
        if(t===pl.strikeT)view.shuttle={...view.shuttle,x:pl.strike.x,y:pl.strike.y,z:pl.strike.z};
      }

      const angle=cameras.angleFor(pl),snap=pl.lastAngle!==angle;
      pl.lastAngle=angle;
      return {view,angle,cut:snap};
    },

    drawOutro(R,dt) {
      const frame=this.outro;
      if(!frame)return;
      frame.age+=dt;
      if(frame.age>=.145){this.outro=null;return;}
      const g=R.ctx;
      g.save();g.setTransform(R.dpr,0,0,R.dpr,0,0);
      g.globalAlpha=1-smooth(frame.age/.145);
      g.drawImage(frame.layer,0,0,R.W,R.H);g.restore();
    },

    drawScene(sample, R) {
      if(this.play)cameras.draw(YY,this.play,sample,R);
    },

    /** 赛事转播级特写回放遮罩：纤细上下电影黑边 + 左上角标 + 底部进度条与跳过提示 */
    drawOverlay(ctx, R) {
      const pl = this.play;
      if (this.state !== 'playing' || !pl) return;
      const W = R.W, H = R.H, rr = YY.rr, font = YY.canvasFont;
      const barH = clamp(Math.round(H * 0.068), 22, 34);
      const enter = clamp(pl.wallT / 0.16, 0, 1);
      const curBar = barH * enter;
      const safeL = Math.max(14, R.hudSafe || 0);
      const safeR = Math.max(14, W - (R.hudRight || W - 14));

      ctx.save();
      ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);

      // 电影上下遮幅 + 金色细边线
      ctx.fillStyle = 'rgba(6,12,24,0.88)';
      ctx.fillRect(0, 0, W, curBar);
      ctx.fillRect(0, H - curBar, W, curBar);
      ctx.fillStyle = 'rgba(255,214,116,0.48)';
      ctx.fillRect(0, curBar - 1, W, 1);
      ctx.fillRect(0, H - curBar, W, 1);

      // 慢镜子弹时间微暖边角光晕
      if (pl.speed > 0 && pl.speed <= 0.30) {
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.68);
        g.addColorStop(0, 'rgba(255,210,110,0)');
        g.addColorStop(1, 'rgba(255,176,72,0.14)');
        ctx.fillStyle = g;
        ctx.fillRect(0, curBar, W, H - curBar * 2);
      }

      // 左上转播徽标：脉冲红点 + 精彩特写 + 标签 + 球速
      const fs = clamp(Math.round(H * 0.032), 11, 15);
      const badgeY = curBar + 10;
      const badgeH = fs + 14;
      const speedLabel = pl.kmh ? ' · ' + pl.kmh + ' km/h' : '';
      const slowLabel = pl.speed > 0 && pl.speed <= 0.30 ? ' · 慢镜' : '';
      const mainTxt = '精彩回放';
      const angle = cameras.angleFor(pl);
      const cameraName = angle==='strike' && pl.strike?.device ? '技能特写' : cameras.names[angle];
      const subTxt = cameraName + ' · ' + pl.tag + speedLabel + slowLabel;

      ctx.font = font(fs, 900);
      const wMain = ctx.measureText(mainTxt).width;
      ctx.font = font(Math.round(fs * 0.9), 700);
      const wSub = ctx.measureText(subTxt).width;
      const bw = wMain + wSub + 46;

      ctx.globalAlpha = enter;
      ctx.fillStyle = 'rgba(8,18,34,0.84)';
      rr(ctx, safeL, badgeY, bw, badgeH, badgeH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,116,0.58)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 脉冲指示灯
      const pulse = 0.5 + 0.5 * Math.sin(pl.wallT * 8);
      ctx.fillStyle = `rgba(255,98,88,${0.55 + 0.45 * pulse})`;
      ctx.beginPath();
      ctx.arc(safeL + 14, badgeY + badgeH / 2, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = font(fs, 900);
      ctx.fillStyle = '#ffe296';
      ctx.fillText(mainTxt, safeL + 24, badgeY + badgeH / 2 + 0.5);

      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(safeL + 24 + wMain + 7, badgeY + 6, 1, badgeH - 12);

      ctx.font = font(Math.round(fs * 0.9), 700);
      ctx.fillStyle = '#f4faff';
      ctx.fillText(subTxt, safeL + 24 + wMain + 14, badgeY + badgeH / 2 + 0.5);

      // 底部细进度条 + 击球时刻金菱标
      const total = Math.max(0.05, pl.endT - pl.startT);
      const prog = clamp((pl.simT - pl.startT) / total, 0, 1);
      const strikeU = clamp((pl.strikeT - pl.startT) / total, 0.08, 0.92);
      const skipTxt = '轻触跳过 ›';
      const sfs = clamp(Math.round(H * 0.029), 11, 14);
      ctx.font = font(sfs, 700);
      const skipW = ctx.measureText(skipTxt).width + 24;
      const trackL = safeL;
      const trackR = Math.max(trackL + 60, W - safeR - skipW - 14);
      const trackY = H - curBar / 2;

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      rr(ctx, trackL, trackY - 2, trackR - trackL, 4, 2);
      ctx.fill();
      ctx.fillStyle = '#ffd670';
      rr(ctx, trackL, trackY - 2, Math.max(4, (trackR - trackL) * prog), 4, 2);
      ctx.fill();

      // 击球关键帧标记
      const sx = trackL + (trackR - trackL) * strikeU;
      ctx.fillStyle = '#fff5d1';
      ctx.beginPath();
      ctx.moveTo(sx, trackY - 5);
      ctx.lineTo(sx + 4, trackY);
      ctx.lineTo(sx, trackY + 5);
      ctx.lineTo(sx - 4, trackY);
      ctx.closePath();
      ctx.fill();

      // 右下跳过提示胶囊
      const pillH = Math.max(1,Math.min(curBar - 4, sfs + 10));
      const pillX = W - safeR - skipW;
      const pillY = H - curBar / 2 - pillH / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      rr(ctx, pillX, pillY, skipW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,232,175,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4d6';
      ctx.fillText(skipTxt, pillX + skipW / 2, trackY + 0.5);

      ctx.restore();
    },
  };
}

module.exports = createHighlightReplay;
