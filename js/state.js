/* Shared authoritative snapshot format. */
(function (G) {
  'use strict';
  const YY = G.YY;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const KIND = ['over', 'side', 'under'];
  // 当前生效的技能 / 状态（用于好友端绘制光环与特效）
  const buffOf = (p) => { const b = p.buff || {}; const k = Object.keys(b).filter((x) => b[x] > 0); return [k.join(','), k.length ? r3(Math.max(...k.map((x) => b[x]))) : 0]; };
  YY.snapshot = function (m, events, now = performance.now() / 1000) {
    return {
      d3: m.courtMode === '3d' ? { gait: 2, p:m.players.map(p=>[r3(p.z||0),r3(p.vz||0),p.aim3D||null,p.swing?.contact?.z??null,p.input3D||null,p.castPose3D||null,p.swing?.strike3D||null,...(p.scissorAt3D!=null?[r3(p.scissorAt3D)]:[])]), s:[r3(m.shuttle.z||0),r3(m.shuttle.vz||0),m.shuttle.ver??0], pace:r3(m.shuttleScale()), l:m.landMark?.z??0, pl:m.pred?.hidden?null:m.pred?.landZ??null } : null,
      rules: {target:m.opt.target, cap:m.opt.cap}, t: 'st', nt: now, ht: r3(m.time), ph: m.phase, sc: m.score.slice(), sv: m.server, st: r3(m.serveT), sg: m.serving ? 1 : 0,
      ...(typeof m.serving?.power === 'number' ? { sp: m.serving.power } : {}),
      ry: m.rally, w: m.winner, names: m.names, hc: m.hitCount, titles:YY.titleIds?YY.titleIds(m.titles):[null,null],
      p: m.players.map((p) => [
        r3(p.x), r3(p.y), r3(p.vx), r3(p.vy), p.onGround ? 1 : 0, Math.round(p.stamina),
        p.swing ? [r3(p.swing.t), KIND.indexOf(p.swing.kind), p.swing.dur, p.swing.serve ? 1 : 0,
          p.swing.contact ? [r3(p.swing.contact.x), r3(p.swing.contact.y), r3(p.swing.contact.t),...(p.swing.contact.force!=null?[r3(p.swing.contact.force)]:[])] : null, p.swing.style || 0, p.swing.fromStyle || 0, p.swing.fromDur || 0, p.swing.q ?? null,p.swing.btn||null,...(p.swing.rewritten?[1]:[])] : 0,
        r3(p.runPhase), r3(p.flash), r3(p.land),
        p.motion ? [p.motion.speed, p.motion.accel, p.motion.air, p.motion.land, p.motion.split, p.motion.lateral || 0, p.motion.bank || 0,...(p.motion.scissor!=null?[p.motion.scissor]:[])].map(r3) : null,
      ]),
      stamina: m.players.map(p=>[r3(Math.max(0,p.stamDelay)),p.shotQueue3D ? [p.shotQueue3D.btn,r3(p.shotQueue3D.until)] : null]),
      ...(m.courtMode!=='3d'&&m.phase==='rally'?{sideReady:m.players.map(p=>YY.sideContactPrompt(m,p)?1:0)}:{}),
      s: [r3(m.shuttle.x), r3(m.shuttle.y), r3(m.shuttle.vx), r3(m.shuttle.vy), m.shuttle.live ? 1 : 0, m.shuttle.held ? 1 : 0, r3(m.shuttle.speed || 0), m.shuttle.lastHitter, m.shuttle.netHit ? 1 : 0, m.shuttle.crossedNet ? 1 : 0, m.shuttle.shot || 0, m.shuttle.isServe ? 1 : 0],
      lm: m.landMark ? [r3(m.landMark.x), m.landMark.inB ? 1 : 0, r3(m.landMark.t)] : 0,
      pl: m.pred && m.shuttle.live && !m.pred.hidden ? r3(m.pred.landX) : null, // 技能藏起的落点，好友端也看不到
      fx: [m.players.map(p => [r3(p.energy || 0), ...buffOf(p)]), r3(m.slowT || 0), m.slowFor ?? -1, m.shuttle.fire ? 1 : 0, r3(m.shuttle.feint || 0), m.shuttle.meteor ? 1 : 0, m.skillsOn ? 1 : 0],
      k: YY.skPack ? YY.skPack(m) : 0,
      ev: events,
      // Full precision local-player state for visual prediction; never accepted from clients.
      pp: m.players.map(p => ({ ...p, hist: undefined, swing: p.swing ? { ...p.swing } : null })),
      hs: m.hitstop, im: m.inputs.map(i => i.move),
      rtt: 0,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
