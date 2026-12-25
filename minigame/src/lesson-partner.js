'use strict';

// A controlled multishuttle drill. The partner steps into position and winds
// up with the match swing. Release the shuttle from that racket at contact.
class LessonPartner {
  constructor(match, Y) {
    this.m = match;
    this.Y = Y;
    this.player = match.players[1];
  }

  footwork(target) {
    const p = this.player, error = target - p.x;
    this.m.inputs[1].move = Math.abs(error) < .12 ? 0 : this.Y.clamp(error * p.dir / .6, -.65, .65);
  }

  follow() {
    const m = this.m, p = m.players[0], ball = m.shuttle;
    const target = ball.live && ball.lastHitter === 0 && m.pred?.landX > 0
      ? m.pred.landX + .55 : 3.05 - (p.x + 3.3) * .45;
    this.footwork(this.Y.clamp(target, .95, 5.9));
  }

  toss(height) {
    const p = this.player, s = this.m.shuttle;
    const t = this.Y.clamp((p.swing?.t || 0) / this.Y.C.SW_SWEET, 0, 1);
    s.held = true;
    s.x = p.x + p.dir * (.4 + .25 * t);
    s.y = p.y + 1.08 + (height - 1.08) * t;
    if (this.m.courtMode === '3d') s.z = p.z;
  }

  stroke(dt, depth, angle, style, height = 1.8) {
    const m = this.m, p = this.player, s = m.shuttle;
    this.toss(height);
    if (!p.swing) {
      m.phase = 'rally';
      m.beginSwing(p, style === 'drop' ? 'drop' : 'clear');
      if (p.swing) p.swing.style = style;
    }
    if (!p.swing || p.swing.hit || p.swing.t + dt / 2 < this.Y.C.SW_SWEET) return false;
    const env = m.physEnv();
    if (m.courtMode === '3d') {
      Object.assign(s, this.Y.solveShot3D(s, {x:-depth,z:m.players[0].z}, style, 1, env, angle));
    } else {
      if (style === 'clear') angle = Math.min(angle, this.Y.clearAngle(s.y, depth + s.x, 4.8, env));
      [s.vx, s.vy] = m.launchFrom(s.x, s.y, p.dir, angle, depth, .15, env);
    }
    s.held = false;
    s.live = true;
    p.swing.hit = true;
    m.afterHit(p, {type:style,vx:s.vx,vy:s.vy,vz:s.vz}, .92, {});
    return true;
  }
}
module.exports = LessonPartner;
