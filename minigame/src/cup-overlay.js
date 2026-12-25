'use strict';
// Read-only presentation. It must never sample a random shot or advance a card clock.
module.exports = function drawCupOverlay(Y, r, ctx, m, project, hints) {
  const c = m?.cupRules;
  if (!c || !['serve', 'rally'].includes(m.phase)) return;
  const { bank, q, tactic } = c, K = Y.CupTrial.kit, s = m.shuttle, t = m.time, now = m.phase === 'rally';
  const visible = hints && !m.pred?.hidden && !s.hide && !(s.veil > 0) && !Y.clubHintHidden?.(m, 0);
  const at = (x, y, z) => project ? project(x, y, z || 0) : { x: r.sx(x), y: r.sy(y) };
  const scale = Math.max(.85, Math.min(1.55, (r.H || 390) / 390));
  const TAU = Math.PI * 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = Y.canvasFont(11 * scale, 800);

  function tag(text, x, y, tone, isHud = false) {
    const padX = (isHud ? 12 : 9) * scale;
    const w = ctx.measureText(text).width + padX * 2 + (isHud ? 6 * scale : 0);
    const h = (isHud ? 23 : 20) * scale;
    const rad = (isHud ? 11.5 : 6.5) * scale;
    x = Math.max(w / 2 + 4, Math.min((r.W || 844) - w / 2 - 4, x));
    const bx = x - w / 2, by = y - h / 2;
    // Soft drop shadow
    ctx.fillStyle = 'rgba(2,6,14,.46)';
    Y.rr(ctx, bx, by + 2 * scale, w, h, rad);
    ctx.fill();
    // Glass gradient body
    const bg = ctx.createLinearGradient(bx, by, bx, by + h);
    bg.addColorStop(0, 'rgba(18,34,54,.92)');
    bg.addColorStop(1, 'rgba(6,14,26,.95)');
    ctx.fillStyle = bg;
    Y.rr(ctx, bx, by, w, h, rad);
    ctx.fill();
    // Crisp colored border
    ctx.strokeStyle = tone + (isHud ? '96' : '78');
    ctx.lineWidth = (isHud ? 1.25 : 1.05) * scale;
    ctx.stroke();
    // Left luminous pip on bottom tactical HUD ribbon
    if (isHud) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.arc(bx + 9 * scale, y, 2.8 * scale, 0, TAU);
      ctx.fill();
      ctx.fillStyle = tone;
      ctx.fillText(text, x + 3 * scale, y + .3 * scale);
    } else {
      ctx.fillStyle = tone;
      ctx.fillText(text, x, y + .3 * scale);
    }
  }

  function mark(obj, radius, color, name) {
    if (!obj || obj.until <= t || !Number.isFinite(obj.x)) return;
    const a = at(obj.x, .04, obj.z), b = at(obj.x + radius, .04, obj.z);
    const width = Math.max(10, project ? Math.abs(at(obj.x, .04, (obj.z || 0) + radius).x - a.x) : Math.abs(b.x - a.x));
    const height = Math.max(4.5, project ? Math.abs(a.y - b.y) : 6.5 * scale);
    const pulse = .5 + .5 * Math.sin(t * 5.2);

    ctx.save();
    // Soft radial floor glow
    const grad = ctx.createRadialGradient(a.x, a.y, width * .1, a.x, a.y, width);
    grad.addColorStop(0, color + '44');
    grad.addColorStop(.7, color + '22');
    grad.addColorStop(1, color + '00');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(a.x, a.y, width * (1.06 + pulse * .06), height * (1.06 + pulse * .06), 0, 0, TAU);
    ctx.fill();

    // Solid outer tactical boundary ring
    ctx.beginPath();
    ctx.ellipse(a.x, a.y, width, height, 0, 0, TAU);
    ctx.lineWidth = (1.6 + pulse * .35) * scale;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Animated dashed inner resonance ring
    ctx.setLineDash([4 * scale, 4 * scale]);
    ctx.lineDashOffset = -t * 16 * scale;
    ctx.beginPath();
    ctx.ellipse(a.x, a.y, width * .68, height * .68, 0, 0, TAU);
    ctx.lineWidth = 1.1 * scale;
    ctx.strokeStyle = color + 'aa';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (name) tag(name, a.x, a.y - Math.max(16 * scale, height + 8 * scale), color, false);
  }

  if (now) {
    mark(q.storm, 1, '#ffbf57', '雷池');
    mark(q.ice, .8, '#98dfff', '薄冰');
    mark(q.spring, .65, '#85f1d1', '泉眼');
    mark(q.bead, .42, '#8dd9ff', '回体');
    mark(q.mark, .9, '#ffe194', '威压');
    if (visible) {
      const pred = c.preview();
      if (pred && !pred.netHit) mark({ x: pred.landX, z: pred.landZ }, .45, '#a7e7ff', '预计落区');
      if (c.line && m.pred && s.lastHitter === 1 && !s.ctl && !s.netHit && s.live) {
        const d = Math.min(m.halfOf(0) - Math.abs(m.pred.landX), project ? Y.COURT3D.halfWidth - Math.abs(m.pred.landZ || 0) : Infinity);
        const left = m.realT(m.pred.t - (t - m.pred.t0));
        if (Math.abs(d) <= .4 && left > 0 && left <= .35 && m.pred.landX < 0) {
          const a = at(m.pred.landX, .45, m.pred.landZ);
          tag(d >= -Y.C.LINE_TOL ? '界内' : '界外', a.x, a.y, '#e1f9ff', false);
        }
      }
    }
  }
  const prompt = q.hold ? '高远挑深 · 吊球放短' : q.adjust ? '再按改向' : q.queue ? '已预按' : q.preselect ? '等发球结束' :
    q.hunt > t && visible ? '急停前' + q.huntDir : visible && q.openSide?.until > t ? q.openSide.text :
    q.chain ? '跳起 / 平抽' : q.energyJump ? '起跳可付4能' : q.freeJump ? '下次起跳免体' : q.power ? '扣杀 +8%' :
    q.swap || q.switchCast || q.alternations >= 2 && tactic === '变变' ? '可改拍' : q.freeRun ? '起跳反扑' : q.returnSafe ? '回中站稳' :
    q.ferry ? '后退滑行' : q.chargeWait ? '等回能 / 启动' : q.flow ? '回位加速' : q.buffer ? '可以预按' : '';
  const move = tactic && K.tactics[tactic], done = q.used.has('tactic');
  const pr = c.practice;
  const prText = pr ? (pr.done >= pr.target ? '试招完成 ✓' : '试招 ' + pr.done + '/' + pr.target + ' · ' + pr.goal) : '';
  const info = [move && move.name + (done ? ' ✓' : ''), prompt || prText, bank.debt ? '欠 ' + Number(bank.debt.toFixed(1)) + ' 能' :
    bank.heat ? '炉热 ' + bank.heat + '/2' : q.spark ? '抵扣 ' + q.spark + ' 能' : bank.escrow ? '封存 ' + bank.escrow + ' 能' : ''].filter(Boolean);
  if (info.length) tag(info.join('  ·  '), r.W / 2, r.H - 18 * scale, done || (pr && pr.done >= pr.target) ? '#95ddbc' : '#ffe3a1', true);
  ctx.restore();
};
