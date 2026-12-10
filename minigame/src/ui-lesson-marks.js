'use strict';

const { T } = require('./ui-guide-theme');

const JADE = T.cyan, IVORY = T.goldHi, INK = '#081521', ROSE = T.red;
const TAU = Math.PI * 2;

function diamond(g, x, y, r) {
  g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
}

// Short corner strokes keep the middle clear for the shuttle or the thumb.
function corners(g, x, y, rx, ry, len, color) {
  g.beginPath();
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    const a = x + dx * rx, b = y + dy * ry;
    g.moveTo(a - dx * len, b); g.lineTo(a - dx * 2, b); g.lineTo(a, b - dy * 2); g.lineTo(a, b - dy * len);
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
  g.strokeStyle = color; g.lineWidth = 2.2; g.stroke();
}

function soles(g, x, y, color = IVORY) {
  g.save(); g.translate(x, y); g.scale(1, .54);
  for (const side of [-1, 1]) {
    g.save(); g.translate(side * 6, side * 1.8); g.rotate(side * .17);
    g.beginPath(); g.ellipse(0, -2, 3.3, 5, 0, 0, TAU); g.ellipse(0, 5.6, 2.8, 1.9, 0, 0, TAU);
    g.fillStyle = color; g.fill(); g.restore();
  }
  g.restore();
}

function tapFinger(g, x, y, press, color = IVORY) {
  g.save(); g.translate(x, y + press * 2); g.rotate(-.36);
  g.beginPath(); g.moveTo(-2, 4); g.lineTo(-2, -5); g.quadraticCurveTo(0, -9, 2, -5);
  g.lineTo(2, 1); g.quadraticCurveTo(4, 0, 5, 2); g.quadraticCurveTo(10, 2, 10, 6);
  g.lineTo(9, 11); g.quadraticCurveTo(7, 14, 2, 13); g.lineTo(-5, 7);
  g.quadraticCurveTo(-8, 3, -5, 3); g.closePath();
  g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke(); g.restore();
}

module.exports = function install(UI) {
  const P = UI.prototype;

  P.lessonCourtMarks = function (pr, prompt) {
    const a = this.app, m = a.match, g = this.g;
    if (!pr.partner || m.courtMode === '3d' || pr.phase === 'feedback') return;
    const project = (x, y) => { const pt = a.R.screenPoint(x, y); return this.point(pt.x, pt.y); };
    const hint = m.hint, pulse = .5 + .5 * Math.sin(this.now * 3.6);
    g.save();
    if(pr.gearDrill?.pair.cat==='tension'&&pr.gate==='clear'){
      const p=pr.player,C=this.YY.C;
      const dx=(m.shuttle.x-p.x)*p.dir,dy=m.shuttle.y-p.y-C.SHOULDER;
      const angle=Math.atan2(dy,dx),range=m.reachFor(p);
      const pointAt=r=>project(p.x+p.dir*r*Math.cos(angle),p.y+C.SHOULDER+r*Math.sin(angle));
      const from=pointAt(C.ARM-range),to=pointAt(C.ARM+range),sweet=pointAt(C.ARM);
      g.beginPath();g.moveTo(from.x,from.y);g.lineTo(to.x,to.y);g.lineWidth=7;g.strokeStyle='#86dcff99';g.stroke();
      diamond(g,sweet.x,sweet.y,4);g.fillStyle=IVORY;g.fill();
    }
    if (Number.isFinite(hint?.standX)) {
      // 站位：透视地板贴 + 呼吸外环，脚下目标在满屏观众里也要一眼可见
      const at = project(hint.standX, 0);
      g.beginPath(); g.moveTo(at.x - 24, at.y + 3); g.lineTo(at.x - 14, at.y - 5); g.lineTo(at.x + 23, at.y - 5);
      g.lineTo(at.x + 13, at.y + 4); g.closePath();
      g.fillStyle = 'rgba(18,52,80,.78)'; g.fill();
      g.lineWidth = 1.6; g.strokeStyle = JADE; g.stroke();
      g.beginPath(); g.ellipse(at.x, at.y, 26 + pulse * 3, (26 + pulse * 3) * .3, 0, 0, TAU);
      g.strokeStyle = `rgba(134,220,255,${.22 + pulse * .26})`; g.lineWidth = 1.3; g.stroke();
      soles(g, at.x, at.y, IVORY);
    }
    if (Number.isFinite(hint?.landX)) {
      // 落点：菱形标 + 向内收拢的涟漪，指示「球会落在这里」
      const at = project(hint.landX, 0);
      g.beginPath(); g.ellipse(at.x, at.y, 12 - pulse * 4, (12 - pulse * 4) * .34, 0, 0, TAU);
      g.strokeStyle = `rgba(255,235,179,${.3 + pulse * .4})`; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = 'rgba(255,248,236,.85)'; diamond(g, at.x, at.y, 3.4); g.fill();
    }
    if (pr.poleTarget && pr.gate === 'skill') {
      const at = project(pr.poleTarget.x, pr.poleTarget.y), p = pr.player, base = project(p.x, p.y + 1.35);
      const color = prompt.aligned ? IVORY : JADE;
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(186,240,218,.62)'; g.setLineDash([3, 7]);
      g.beginPath(); g.moveTo(base.x, base.y); g.lineTo(at.x, at.y); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(at.x, at.y, 14 + pulse * 2, 0, TAU);
      g.strokeStyle = `rgba(134,220,255,${.18 + pulse * .22})`; g.lineWidth = 1.3; g.stroke();
      corners(g, at.x, at.y, 11, 11, 5, color);
      diamond(g, at.x, at.y, 4); g.fillStyle = color; g.fill();
      const header = this.academyHudLayout(), y = at.y < header.y + header.h + 30 ? at.y + 18 : at.y - 35;
      const x = this.YY.clamp(at.x - 29, 3, this.W - 61);
      this.rect(x + 1, y + 2, 58, 19, 'rgba(2,6,14,.4)', 4);
      this.rect(x, y, 58, 19, 'rgba(10,26,44,.94)', 4, color, 1.2);
      this.text(prompt.aligned ? '已对准' : '拦截位', x + 29, y + 9.5, 10.5, color, 800, 'center');
    } else if (m.shuttle.live && pr.gate && pr.gate !== 'position') {
      const b = project(m.shuttle.x, m.shuttle.y);
      corners(g, b.x, b.y, 10, 8, 4, '#ccf6e3');
    }
    g.restore();
  };

  P.lessonKeyCue = function (b, pr, prompt, hud, ball) {
    const g = this.g, Y = this.YY, gesture = pr.gesture;
    const x = b.stick ? b.x + (prompt.direction || 0) * b.r * .53 : b.x, y = b.y - (prompt.axis ? b.r * .45 : 0);
    const r = b.stick ? b.r * .48 : b.r;
    const color = prompt.cancelled ? ROSE : prompt.aligned ? IVORY : JADE;
    const pulse = .5 + .5 * Math.sin(this.now * 4);
    g.save();
    // 目标键外圈：呼吸光环，不改变按键本身的命中区
    g.beginPath(); g.arc(b.x, b.y, b.r + 3 + pulse * 3, 0, TAU);
    g.strokeStyle = `rgba(134,220,255,${.2 + pulse * .3})`; g.lineWidth = 1.6; g.stroke();
    if (b.dir || b.stick) {
      // The thumb target can overlap the player; a small directional keycap
      // stays readable without framing the character as the target.
      const d = prompt.direction || 0;
      this.rect(x - 17, y - 12, 34, 24, '#12283fee', 8, JADE, 1.3);
      this.icon(prompt.axis ? 'up' : d > 0 ? 'right' : 'left', x + 1, y, 13, IVORY);
      if (b.stick) this.circle(x - (d || 1) * 9, y + 4, 2.5, JADE);
    } else {
      g.beginPath(); g.moveTo(x - r * .96, y - r * .22); g.lineTo(x - r * .86, y - r * .53); g.lineTo(x - r * .53, y - r * .87);
      g.moveTo(x + r * .96, y + r * .22); g.lineTo(x + r * .86, y + r * .53); g.lineTo(x + r * .53, y + r * .87);
      g.lineWidth = 5.4; g.strokeStyle = INK; g.lineCap = 'round'; g.stroke();
      g.lineWidth = 2.7; g.strokeStyle = color; g.stroke();
      if (!gesture) tapFinger(g, x - r * .75, y - r * .61, .5 + .5 * Math.sin(this.now * 4));
    }
    const held = this.app.input.aimRecords().find(rec => rec.hit.id === b.id);
    if (gesture) {
      // The demonstration follows the screen-space gesture. The live preview
      // on the court is computed separately by the actual skill.
      const x0 = held?.startX ?? x, y0 = held?.startY ?? y;
      const dx = gesture.dx, dy = gesture.dy, dist = Math.min(48, r + 16);
      const x1 = Y.clamp(x0 + dx * dist, 5, this.W - 5), y1 = Y.clamp(y0 + dy * dist, 4, this.H - 4);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = 6.4; g.strokeStyle = 'rgba(8,21,33,.78)'; g.stroke();
      g.lineWidth = 2.2; g.strokeStyle = color; g.stroke();
      g.save(); g.translate(x1, y1); g.rotate(Math.atan2(dy, dx));
      g.beginPath(); g.moveTo(-7, -4); g.lineTo(0, 0); g.lineTo(-7, 4); g.stroke(); g.restore();
      const t = (this.now * .95) % 1, px = held && !held.keyboard ? held.x : x0 + (x1 - x0) * t, py = held && !held.keyboard ? held.y : y0 + (y1 - y0) * t;
      diamond(g, px, py, 4.8); g.fillStyle = IVORY; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.1; g.stroke();
    }
    const label = prompt.cancelled ? '松手取消' : prompt.aligned ? (pr.poleTarget ? '松手伸拍' : '松手放置') : gesture ? (pr.poleTarget ? (pr.step === 'poleHigh' ? '斜上拖动' : '向右平拖') : '按住拖动')
      : b.stick ? (prompt.axis ? '向前推杆' : prompt.direction > 0 ? '向右推杆' : '向左推杆') : b.dir ? (b.dir > 0 ? '按住右箭头' : '按住左箭头')
      : b.action === 'jump' ? '点按跃起' : '点按' + b.label;
    const w = Math.max(58, this.measure(label, 12, 750) + 22), h = 23;
    const candidates = [[x, y + r + 17], [x, y - r - 17], [x - r - w / 2 - 8, y], [x + r + w / 2 + 8, y]];
    const legal = ([cx, cy]) => {
      if (cx - w / 2 < 2 || cx + w / 2 > this.W - 2 || cy - h / 2 < 2 || cy + h / 2 > this.H - 2) return false;
      if (cx + w / 2 > this.capL && cy - h / 2 < this.capB || this.contains(hud, { x: cx, y: cy }, h / 2)) return false;
      if (ball && Math.abs(cx - ball.x) < w / 2 + 5 && Math.abs(cy - ball.y) < h / 2 + 5) return false;
      return !this.controls.some(c => c !== b && Math.abs(cx - c.x) < w / 2 + c.r * .79 && Math.abs(cy - c.y) < h / 2 + c.r * .79);
    };
    const pos = candidates.find(legal);
    if (pos) {
      const [cx, cy] = pos, tx = cx - w / 2, ty = cy - h / 2;
      this.rect(tx + 1, ty + 3, w, h, 'rgba(2,6,14,.42)', 6);
      this.rect(tx, ty, w, h, 'rgba(10,26,44,.96)', 6, color, 1.2);
      this.rect(tx + 3.5, ty + 6, 2.2, h - 12, color, 1.1);
      this.text(label, cx + 1.5, cy + .5, 12, color, 800, 'center');
    }
    g.restore();
  };
};
