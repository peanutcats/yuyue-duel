/* 图鉴回放在独立的比赛实例上运行。走位、挥拍、技能和判分都经过比赛的固定物理步。 */
(function (G) {
  'use strict';
  const Y = G.YY, { C, clamp } = Y;
  const frames = seconds => Math.max(0, Math.round(seconds / C.DT));
  const seeded = () => {
    let seed = 8123;
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 1) / 4294967297;
  };

  class SkillReplay {
    constructor(id, mode) {
      this.id = id;
      this.mode = Y.cleanCourtMode(mode);
      this.spatial = this.mode === '3d';
      this.scene = Y.SKILL_REPLAYS[id];
      this.owner = Y.skillOwner(id);
      this.cues = [0];
      this.reset();
    }
    reset() {
      const { owner, scene, id } = this;
      const opponent = scene.opponent || (owner.id === 'lingfeng' ? 'canglan' : 'lingfeng');
      const roster = [owner.id, opponent], primary = Y.SKILLS[id].passive ? scene.kit || owner.acts : [id, ...(scene.kit || [])];
      this.m = Y.createMatch({
        courtMode: this.mode, names: roster.map(Y.charName), looks: roster.map(Y.lookOf),
        skills: [Y.skillSet(owner.id, primary), Y.skillSet(opponent, scene.opponentKit ?? [null, null])],
        stats: roster.map(char => Y.buildStats({ char, ...Y.GEAR_DEFAULT })), random: seeded(),
      });
      [this.p, this.o] = this.m.players;
      this.s = this.m.shuttle;
      this.p.energy = scene.energy ?? 78;
      this.p.stamina = 72;
      this.place(this.p, -3.25);
      this.place(this.o, 3.25);
      this.m.phase = 'rally';
      this.s.held = false;
      this.tick = 0;
      this.stage = 0;
      this.result = false;
      this.clip = 0;
      this.cutNote = '';
      this.cutTick = -Infinity;
      this.aimInputs = new Map();
      this.events = [];
      this.script = scene.play(this);
      this.advanceScript();
    }
    get time() { return this.tick * C.DT; }
    get labels() { return this.scene.labels; }
    advanceScript() {
      this.ended = this.script.next().done;
      if (this.ended) this.duration = this.time;
      for (const event of this.m.events.splice(0)) this.events.push({ event, tick: this.tick, clip: this.clip });
    }
    step() {
      if (this.ended) return;
      this.tick++;
      this.m.step(C.DT);
      for (const [seat, previous] of this.aimInputs) Object.assign(this.m.inputs[seat], previous);
      this.aimInputs.clear();
      this.advanceScript();
    }
    seek(seconds) {
      const frame = frames(seconds);
      const target = this.duration ? frame % frames(this.duration) : Math.min(frame, frames(24));
      if (target < this.tick) this.reset();
      while (!this.ended && this.tick < target) this.step();
      if (this.ended && this.tick > 0) {
        const loop = frame % this.tick;
        this.reset();
        while (!this.ended && this.tick < loop) this.step();
      }
    }
    cueTime(stage) {
      while (this.cues[stage] == null && !this.ended) this.step();
      return this.cues[stage] ?? this.time;
    }
    cue(stage) {
      this.stage = stage;
      this.cues[stage] = this.time;
    }
    *wait(seconds) {
      for (let i = frames(seconds); i > 0; i--) yield;
    }
    *until(check, limit = 2.8) {
      const end = this.tick + frames(limit);
      while (!check() && this.tick < end) yield;
      return !!check();
    }
    *show(check, hold = 1.45) {
      this.result = typeof check === 'function' ? yield* this.until(check) : !!check;
      if (this.result) this.cue(2);
      yield* this.wait(hold);
    }
    press(btn, props, p = this.p) {
      this.m.inputs[p.idx].presses.push({ btn, ...props });
    }
    cast(id = this.id, aim = 0, p = this.p) {
      const slot = p.kit.act.indexOf(id);
      if (slot < 0) return;
      if (this.spatial && typeof aim === 'object' && !Y.spatialSkillDrag(id)) {
        const { move, strafe } = this.m.inputs[p.idx];
        this.aimInputs.set(p.idx, { move, strafe });
        this.move(p, aim.y, aim.x);
      }
      this.press(slot ? 'skill2' : 'skill', { aim }, p);
    }
    direction(depth, lane = 0) { return this.spatial ? { x: lane, y: depth } : { x: depth, y: 0 }; }
    move(p, depth = 0, lane = 0) {
      Object.assign(this.m.inputs[p.idx], { move: depth, strafe: this.spatial ? lane : 0 });
    }
    steer(p, x, z = 0) {
      this.move(p, clamp((x - p.x - p.vx * .08) * p.dir * 2.5, -1, 1),
        clamp((z - (p.z || 0) - (p.vz || 0) * .08) * 2.5, -1, 1));
    }
    place(p, x, z = 0) {
      Object.assign(p, { x, z: this.spatial ? z : 0, y: 0, vx: 0, vy: 0, vz: 0, onGround: true });
    }
    // 起点可以选在一拍中途。换到另一拍的起点时，播放器会明确切镜。
    cut(note = '下一拍') {
      this.elapse(0, note);
      this.m.resetPoint(false);
      for (const p of this.m.players) this.move(p);
      this.m.phase = 'rally';
      this.s.held = false;
    }
    elapse(seconds, note = '一段时间后') {
      this.clip++;
      this.cutNote = note;
      this.cutTick = this.tick;
      for (let i = frames(seconds); i > 0; i--) this.m.step(C.DT);
    }
    flight(p, { x, y, z = p.z, vx, vy = 0, vz = 0, shot = 'drive' }) {
      const m = this.m, s = this.s;
      Object.assign(s, { x, y, z: this.spatial ? z : 0, vx, vy, vz: this.spatial ? vz : 0,
        live: true, held: false, crossedNet: x * p.side > C.SHUTTLE_R, netHit: false,
        lastHitter: 1 - p.idx, selfToss: -1, tossSkill: null, skillTag: null, ctl: null,
        isServe: false, shot, speed: Math.hypot(vx, vy, this.spatial ? vz : 0),
        path: [], ver: s.ver + 1 });
      m.hitCount++;
      m.rePred();
    }
    // 求出一段正常飞行的来球起点，使球在约 lead 秒后经过指定击球点。
    feed(p = this.p, { height = 1.98, x, z = p.z, speed = 9, rise = .7, lead = .52, shot = 'drive' } = {}) {
      x ??= p.x + p.dir * Math.sqrt(Math.max(.21, C.ARM ** 2 - (height - p.y - C.SHOULDER) ** 2));
      const startX = p.side * 20, startY = 12;
      const path = { x: startX, y: startY, z, vx: p.side * speed, vy: rise, vz: 0, space3D: this.spatial };
      for (let i = frames(lead); i > 0; i--)
        Y.stepShuttle(path, C.DT * (this.spatial ? Y.COURT3D.flightPace : 1), this.m.env);
      this.flight(p, { x: x - (path.x - startX), y: height - (path.y - startY), z, vx: p.side * speed, vy: rise, shot });
    }
    prediction(p, horizon) {
      const { m, s } = this;
      const point = { ...s };
      if (s.ctl) return point;
      for (let i = frames(horizon); i > 0; i--) {
        if (Y.stepShuttle(point, C.DT * m.shuttleScale(), m.flightEnv())) return null;
      }
      if (point.y <= C.SHUTTLE_R ||
          !point.crossedNet && s.selfToss !== p.idx && !m.schoolCanSteal(p, point)) return null;
      return point;
    }
    last(type, check = () => true) {
      const pending = this.m.events;
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].type === type && check(pending[i])) return pending[i];
      }
      for (let i = this.events.length - 1; i >= 0; i--) {
        const { event } = this.events[i];
        if (event.type === type && check(event)) return event;
      }
    }
    proc(id = this.id) { return this.last('skillProc', e => e.id === id); }
    ent(kind, p = this.p) { return this.m.entOf(kind, p.idx); }
    *stroke(p = this.p, btn = 'clear', { follow = false, aim, min = .32, max = 3.3, limit = 3.25,
      anchor = p, exact = false, reach = .22 } = {}) {
      const { m, s } = this, start = m.hitCount, end = this.tick + frames(limit);
      let sent = false;
      while (m.phase === 'rally' && s.live && this.tick < end && m.hitCount === start) {
        if (s.lastHitter === p.idx && s.selfToss !== p.idx) break;
        if (follow && !sent && !s.ctl && m.pred?.pts) {
          const elapsed = m.time - m.pred.t0;
          const height = btn === 'drop' ? 1.75 : 2.1;
          const point = m.pred.pts.find(q => {
            const t = m.realT(q.t - elapsed);
            const dx = q.x - p.dir * .56 - p.x, dz = (q.z || 0) - p.z;
            return t > .10 && p.side * q.x > .25 && p.side * q.x < C.X_FAR - .6 &&
              q.y > height - .21 && q.y < height + .17 && Math.hypot(dx, dz) < (t - .07) * m.maxSpeed(p);
          });
          if (point) this.steer(p, point.x - p.dir * .56, point.z);
        }
        if (!sent && !p.swing && p.cooldown <= 0 &&
            Math.hypot(s.x - anchor.x, (s.z || 0) - (anchor.z || 0)) < 2.7) {
          const point = this.prediction(p, C.SW_SWEET + (this.spatial ? .012 : C.DT));
          const timing = p.cnt.club?.timing;
          const onCue = exact && !this.spatial && timing?.stable && m.time >= timing.pressAt;
          const withinReach = point && point.y >= min && point.y <= max && m.ringError(anchor, point) < reach;
          if ((exact && !this.spatial ? onCue : withinReach) || s.ctl?.k === 'tether') {
            this.move(p);
            this.press(btn, { aim, strokeAim: aim, ready3D: anchor !== p }, p);
            sent = true;
          }
        }
        yield;
      }
      if (follow) this.move(p);
      return m.hitCount > start && s.lastHitter === p.idx
        ? this.last('hit', e => e.p === p.idx) : null;
    }
  }
  class SkillReplayView {
    get aspect() { return this.replay?.spatial ? 1.85 : 2.15; }
    load(id, mode) {
      if (this.replay?.id !== id || this.replay.mode !== mode) this.replay = new SkillReplay(id, mode);
      return this.replay;
    }
    draw(g, x, y, w, h, time, pixelRatio = 1) {
      const replay = this.replay;
      if (!replay || w <= 0 || h <= 0) return;
      // 机位按球场取景，较高的画框仅在上下留边。
      const fieldH = Math.min(h, w / this.aspect), fieldY = y + (h - fieldH) / 2;
      if (fieldH < h) {
        g.fillStyle = '#080e19';
        g.fillRect(x, y, w, h);
      }
      const width = Math.max(640, Math.round(w));
      const height = Math.max(120, Math.round(fieldH * width / w));
      const dpr = clamp(w * pixelRatio / width, .7, 2);
      const viewport = { W: width, H: height, dpr, touch: true, replay: true };
      let resized = false;
      if (!this.renderer) {
        this.renderer = new Y.Renderer(Y.platform.createCanvas(), viewport);
        resized = true;
      } else if (this.renderer.W !== width || this.renderer.H !== height || this.renderer.hostViewport.dpr !== dpr) {
        this.renderer.resize(viewport);
        resized = true;
      }
      const R = this.renderer;
      replay.seek(time);
      const { m, tick, clip } = replay;
      const reset = this.match !== m || this.clip !== clip || tick - this.tick > frames(.12);
      const dt = reset ? 0 : (tick - this.tick) * C.DT;
      if (reset || resized || dt > 0) {
        const since = reset ? Math.max(-1, tick - frames(.32)) : this.tick;
        if (reset) {
          const oldCourt = R.court3D;
          R.clearFx();
          R.time = m.time;
          R.netWob = 0;
          if (oldCourt && replay.spatial) {
            const court = R.court3D = new Y.CourtView3D(R);
            court.key = oldCourt.key;
            court.background = oldCourt.background;
          }
        }
        for (const row of replay.events) if (row.tick > since && row.clip === clip) this.event(row.event, replay);
        const sketchReplay = replay.p.passive === 'suxieben';
        const options = { noHud: true, fixedCamera: true, sharedCourt: true, courtCamera: 'replay',
          labels: m.names, sketchReplay, ...(sketchReplay ? { meterFor: [0] } : {}) };
        R.draw(m, options, dt);
        this.markShuttle(replay);
        if (R.sketchFrame) Y.SkillFX.sketchPage(R, R.ctx, m, options, 12, 8, 132, 32);
        this.match = m;
        this.clip = clip;
        this.tick = tick;
      }
      g.drawImage(R.cv, x, fieldY, w, fieldH);
    }
    markShuttle({ m, s, spatial }) {
      if (!s.live || s.ctl || s.hide || s.veil > 0) return;
      if (m.ents.some(e => e.k === 'fake' || e.k === 'dirty') || m.players.some(p => p.cnt?.club?.decoy)) return;
      const vision = Y.clubVisibility?.(m, null);
      if (vision?.hidden || vision?.ghost) return;
      const R = this.renderer, g = R.ctx;
      const point = spatial ? R.court3D.project(s.x, s.y, s.z) : R.screenPoint(s.x, s.y);
      const radius = clamp(R.W * .013, 8, 13);
      if (point.x < radius || point.x > R.W - radius || point.y < radius || point.y > R.H - radius) return;
      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      g.beginPath();
      g.arc(point.x, point.y, radius, 0, Math.PI * 2);
      g.lineWidth = 3.5;
      g.strokeStyle = '#091321bb';
      g.stroke();
      g.lineWidth = 1.5;
      g.strokeStyle = '#ffe1a3f2';
      g.stroke();
      g.restore();
    }
    event(e, replay) {
      const { renderer: R } = this, { m, spatial } = replay;
      const sk = Y.SKILLS[e.id];
      if (spatial) R.spatialEvent(e, m);
      R.effectZ = spatial ? e.z || 0 : null;
      if (e.type === 'hit' && !spatial) R.hitFx(e);
      else if (e.type === 'net' && !spatial) R.netFx(e);
      else if (e.type === 'point') R.landFx(e.x, e.inB);
      else if (e.type === 'skill' || e.type === 'skillMotion') R.characterSkill(e);
      else if (e.type === 'skillProc' && e.id === replay.id && e.label && e.id !== 'xingyin') {
        const p = m.players[e.p];
        R.popText(e.label, p.x, p.y + 2.28, sk.color, .72, 1.05);
      }
      R.effectZ = null;
    }
  }

  Y.SkillReplay = SkillReplay;
  Y.SkillReplayView = SkillReplayView;
  Y.skillReplayReadout = function (r) {
    const { m, p, id } = r;
    const meter = Y.skillPassiveState(m, p);
    const extra = p.market ? p.market.coins + ' 金币'
      : meter && (id === p.passive || p.cnt.garden) && meter.value
        ? meter.label + ' ' + meter.value + (meter.max ? '/' + meter.max : '') : '';
    return {
      score: m.score.join(' : '),
      resources: ['能量 ' + Math.floor(p.energy), '体力 ' + Math.round(p.stamina), extra].filter(Boolean).join(' · '),
      note: r.tick - r.cutTick < frames(.55) ? r.cutNote : '',
      effect: id === 'xingyin' && r.stage === 2 ? Y.BOTANY_NOTES[r.proc()?.vineNote]?.detail : undefined,
    };
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
