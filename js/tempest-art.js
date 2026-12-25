/* 飓风之子 · shared portrait, court-model & hurricane VFX art for Lingfeng's limited 'tempest' skin.
 * Pure visual decoration; never touches simulation state or RNG. */
(function (G) {
  'use strict';
  const Y = G.YY, TAU = Math.PI * 2;
  const cyan = '#38f3ea', cyanHi = '#b8fffd', gold = '#ffd966', goldHi = '#fff9db',
        silver = '#dcf2ff', obsidian = '#0e1d33', deep = '#0a4c6e', ink = '#091322';
  const TEMPEST_RGB = ['56,243,234', '220,242,255', '255,217,102'];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = u => 1 - (1 - u) * (1 - u);
  const hash = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

  /** Razor-curved aerodynamic crescent wind-blade. */
  function blade(g, x, y, r, rot = 0, col = cyan) {
    if (!(r > 0)) return;
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = col;
    g.beginPath();
    g.moveTo(-r, 0);
    g.quadraticCurveTo(0, -r * .62, r, -r * .14);
    g.quadraticCurveTo(r * .18, -r * .12, -r, 0);
    g.closePath(); g.fill();
    g.restore();
  }

  /** Four-point electric storm spark / glint. */
  function glint(g, x, y, r, col = goldHi) {
    if (!(r > 0)) return;
    g.fillStyle = col; g.beginPath();
    g.moveTo(x - r, y); g.lineTo(x - r * .22, y - r * .22); g.lineTo(x, y - r * 1.35); g.lineTo(x + r * .22, y - r * .22);
    g.lineTo(x + r, y); g.lineTo(x + r * .22, y + r * .22); g.lineTo(x, y + r * 1.35); g.lineTo(x - r * .22, y + r * .22);
    g.closePath(); g.fill();
  }

  /** Three-arm spinning hurricane eye vortex emblem. */
  function vortex(g, x, y, r, rot = 0, col1 = cyan, col2 = gold) {
    if (!(r > 0)) return;
    g.save(); g.translate(x, y); g.rotate(rot); g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3;
      g.save(); g.rotate(a);
      g.strokeStyle = i === 1 ? col2 : col1;
      g.lineWidth = Math.max(1.2, r * .17);
      g.beginPath();
      g.moveTo(0, -r * .26);
      g.bezierCurveTo(r * .58, -r * .78, r * 1.05, -r * .18, r * .72, r * .46);
      g.stroke();
      g.restore();
    }
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(0, 0, r * .22, 0, TAU); g.fill();
    g.restore();
  }

  function stormRibbon(g, rgb, alpha, width, x0, x1, pts) {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, `rgba(${rgb},0)`);
    gr.addColorStop(.26, `rgba(${rgb},${alpha})`);
    gr.addColorStop(.78, `rgba(${rgb},${alpha * .9})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.strokeStyle = gr; g.lineWidth = width;
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    g.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    g.stroke();
  }

  function stormSpiral(g, cx, cy, r0, r1, angle0, sweep, color, width) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = angle0 + sweep * u, r = lerp(r0, r1, u);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .62;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }

  /** Dynamic hurricane aura, rotating core ring & flowing wind glints over the 548x820 portrait. */
  function portraitSparkle(g, fx, fy, k, time) {
    const p1 = .5 + .5 * Math.cos(time * 2.9), p2 = .5 + .5 * Math.sin(time * 3.4 + 1.1), p3 = .5 + .5 * Math.sin(time * 2.4 + .6);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [cx, cy, rad, c0, c1] of [
      [274, 97, 16 + 5 * p1, 'rgba(56,243,234,0.40)', 'rgba(255,217,102,0)'],    // headband hurricane crest
      [265, 292, 30 + 10 * p2, 'rgba(56,243,234,0.44)', 'rgba(14,29,51,0)'],     // chest hurricane eye core
      [446, 115, 34 + 10 * p1, 'rgba(56,243,234,0.28)', 'rgba(255,217,102,0)'],  // hurricane racket rim
      [88, 206, 20 + 6 * p3, 'rgba(255,217,102,0.28)', 'rgba(56,243,234,0)'],    // shuttlecock swirl
      [178, 588, 18 + 5 * p2, 'rgba(56,243,234,0.28)', 'rgba(14,29,51,0)'],      // aero knee guard
      [252, 792, 26 + 7 * p3, 'rgba(56,243,234,0.24)', 'rgba(255,217,102,0)'],   // aero sneakers
    ]) {
      const halo = g.createRadialGradient(fx + cx * k, fy + cy * k, 0, fx + cx * k, fy + cy * k, rad * k);
      halo.addColorStop(0, c0); halo.addColorStop(1, c1);
      g.fillStyle = halo; g.beginPath(); g.arc(fx + cx * k, fy + cy * k, rad * k, 0, TAU); g.fill();
    }
    // Rotating supersonic energy arcs around chest core
    g.save();
    g.translate(fx + 265 * k, fy + 292 * k);
    g.strokeStyle = `rgba(56,243,234,${.34 + .18 * p2})`; g.lineWidth = Math.max(1.1, 1.7 * k); g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, 23 * k, time * 2.4, time * 2.4 + 2.1); g.stroke();
    g.strokeStyle = `rgba(255,217,102,${.28 + .16 * p1})`; g.lineWidth = Math.max(.9, 1.3 * k);
    g.beginPath(); g.arc(0, 0, 28 * k, -time * 1.9, -time * 1.9 + 1.8); g.stroke();
    g.restore();

    // Gently flowing live supersonic wind arc orbiting lower torso/legs
    const wf = (time * .55) % 1;
    g.save();
    g.globalAlpha = Math.sin(Math.PI * wf) * .52;
    g.strokeStyle = cyan; g.lineWidth = Math.max(1.2, 2.2 * k); g.lineCap = 'round';
    g.beginPath();
    g.moveTo(fx + (120 + wf * 40) * k, fy + (596 - wf * 38) * k);
    g.quadraticCurveTo(fx + 258 * k, fy + (656 - wf * 26) * k, fx + (370 + wf * 24) * k, fy + (580 - wf * 44) * k);
    g.stroke();
    g.restore();

    for (const [px, py, ph, sz, col, kind] of [
      [482, 168, 0.0, 8.2, cyan, 'blade'], [394, 72, 1.0, 5.8, goldHi, 'glint'],
      [152, 184, 1.8, 7.2, gold, 'blade'], [98, 356, 2.6, 8.0, cyan, 'blade'],
      [388, 444, 3.4, 6.0, goldHi, 'glint'], [126, 504, 4.1, 6.8, cyanHi, 'glint'],
      [348, 594, 4.9, 7.6, cyan, 'blade'], [216, 672, 5.6, 5.4, gold, 'glint'],
      [88, 224, 2.2, 5.2, cyanHi, 'glint'],
    ]) {
      const p = .42 + .58 * Math.max(0, Math.sin(time * 3.1 + ph));
      g.globalAlpha = p * .90;
      const sx = fx + (px + Math.cos(time * 2.1 + ph) * 4.0) * k;
      const sy = fy + (py + Math.sin(time * 2.3 + ph) * 4.8) * k;
      if (kind === 'blade') blade(g, sx, sy, sz * k * (.85 + .3 * p), time * 2.6 + ph, col);
      else glint(g, sx, sy, sz * k * (.75 + .35 * p), col);
    }
    g.restore();
  }

  /** Hurricane Eye & Twin Aero-Wing crest for wardrobe skin card backdrop. */
  function crest(g, x, y, r, rot = 0) {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.strokeStyle = 'rgba(56,243,234,.68)'; g.lineWidth = Math.max(1.3, r * .045);
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,217,102,.56)'; g.lineWidth = Math.max(1.1, r * .032);
    g.beginPath(); g.arc(0, 0, r * .76, 0, TAU); g.stroke();
    // Swept aero-wing blades flanking the hurricane eye
    for (const s of [-1, 1]) {
      g.fillStyle = 'rgba(56,243,234,.55)';
      g.beginPath();
      g.moveTo(s * r * .24, 0);
      g.lineTo(s * r * .88, -r * .36);
      g.lineTo(s * r * .68, -r * .04);
      g.lineTo(s * r * .82, r * .10);
      g.lineTo(s * r * .30, r * .20);
      g.closePath(); g.fill();
    }
    vortex(g, 0, 0, r * .44, -.25, 'rgba(56,243,234,.92)', 'rgba(255,217,102,.92)');
    glint(g, r * .44, -r * .42, r * .13, goldHi);
    glint(g, -r * .42, r * .38, r * .11, cyanHi);
    g.restore();
  }

  /** Dynamic flowing dual-layer hurricane scarf/tail attached to Lingfeng's collar on court (2D & 3D).
   *  CRITICAL: All dimensions & lineWidths MUST scale purely by `unit` (2D uses unit = 1 meter, 3D uses pixels!). */
  function scarf(g, anchor, unit, time, vx = 0, vy = 0, side = true, dir = 1) {
    if (!anchor || !(unit > 0)) return;
    const flutter = Math.sin(time * 10.5) * .045 + Math.cos(time * 15.8) * .018;
    const speed = clamp(Math.hypot(vx, vy) / 8, 0, 1);
    const trail = side ? -1 : -dir * .52;
    const len = unit * (.32 + .18 * speed);
    const lift = unit * (.10 + clamp(vy * .025, -.14, .16) + flutter);
    g.save();
    g.translate(anchor.x, anchor.y + unit * .03);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // Sleek tapered obsidian-to-cyan hurricane scarf tail
    const p1x = trail * len * .42, p1y = lift * .55 + unit * .02;
    const p2x = trail * len * .82, p2y = lift * 1.10 + Math.sin(time * 12) * unit * .045;
    const ex = trail * len * 1.12, ey = lift * 1.20 + Math.cos(time * 11) * unit * .055;
    const gr = g.createLinearGradient(0, 0, ex, ey);
    gr.addColorStop(0, obsidian); gr.addColorStop(.60, deep); gr.addColorStop(1, 'rgba(56,243,234,0.88)');
    g.fillStyle = gr; g.strokeStyle = ink; g.lineWidth = unit * .011;
    g.beginPath();
    g.moveTo(0, -unit * .022);
    g.bezierCurveTo(p1x, p1y - unit * .044, p2x, p2y - unit * .034, ex, ey);
    g.bezierCurveTo(p2x, p2y + unit * .042, p1x, p1y + unit * .052, 0, unit * .028);
    g.closePath(); g.fill(); g.stroke();
    // Crisp proportional electric-cyan center seam & champagne-gold lower piping
    g.strokeStyle = cyan; g.lineWidth = unit * .014;
    g.beginPath(); g.moveTo(trail * len * .08, 0); g.bezierCurveTo(p1x, p1y, p2x, p2y, ex * .96, ey); g.stroke();
    g.strokeStyle = gold; g.lineWidth = unit * .010;
    g.beginPath();
    g.moveTo(trail * len * .14, unit * .026);
    g.bezierCurveTo(p1x, p1y + unit * .046, p2x * .92, p2y + unit * .036, ex * .94, ey + unit * .012);
    g.stroke();
    // Slender secondary storm ribbon streamer
    const sEx = trail * len * .82, sEy = lift * .75 + unit * .12 + Math.sin(time * 14 + 1.4) * unit * .035;
    g.strokeStyle = 'rgba(184,255,253,0.72)'; g.lineWidth = unit * .011;
    g.beginPath();
    g.moveTo(0, unit * .018);
    g.quadraticCurveTo(trail * len * .40, unit * .085 + Math.cos(time * 13) * unit * .03, sEx, sEy);
    g.stroke();
    g.restore();
  }

  /** 空中踏风持续滞空环：脚下旋转青金飓风风环与翼刃。 */
  function tafengAura(g, q, time, fine = true) {
    const k = q.k;
    g.save(); g.translate(q.x, q.y); g.lineCap = 'round';
    g.save(); g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, k * .48);
    glow.addColorStop(0, 'rgba(56,243,234,0.34)');
    glow.addColorStop(.6, 'rgba(255,217,102,0.16)');
    glow.addColorStop(1, 'rgba(56,243,234,0)');
    g.fillStyle = glow; g.beginPath(); g.ellipse(0, 0, k * .48, k * .16, 0, 0, TAU); g.fill();
    g.restore();
    for (let i = 0; i < 2; i++) {
      const a = time * (i ? -7.2 : 8.5) + i * Math.PI;
      g.strokeStyle = i ? 'rgba(255,217,102,0.84)' : 'rgba(56,243,234,0.92)';
      g.lineWidth = Math.max(1.4, k * (i ? .022 : .030));
      g.beginPath(); g.ellipse(0, 0, k * (.36 + i * .12), k * (.11 + i * .035), 0, a, a + 3.8); g.stroke();
    }
    if (fine) {
      for (let i = 0; i < 2; i++) {
        const a = time * 6.5 + i * Math.PI;
        blade(g, Math.cos(a) * k * .42, Math.sin(a) * k * .13, k * .08, a + 1.2, i ? gold : cyanHi);
      }
    }
    g.restore();
  }

  /** 风口急转（飓风之子）：超级飓风眼力场 + 三层青金旋臂 + 音爆边界 + 鎏金双风翼计数器 */
  function windField(g, q, angle, e, time, streamers = 0) {
    const left = Math.max(0, (Y.lingfengWind?.charges || 2) - (e.used || 0)), live = left > 0;
    const lift = (e.lift || 0) * Math.cos(angle) * .13;
    g.save(); g.translate(q.x, q.y); g.rotate(angle); g.scale(q.k, q.k);
    g.globalAlpha *= clamp(e.t / .35, 0, 1) * clamp(e.age / .22, 0, 1);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const fine = streamers > 2;

    // 1. Storm-obsidian & electric-cyan hurricane eye pressure field
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1.32);
    glow.addColorStop(0, `rgba(${TEMPEST_RGB[live ? 0 : 1]},${live ? .36 : .12})`);
    glow.addColorStop(.42, `rgba(14,54,88,${live ? .24 : .08})`);
    glow.addColorStop(.78, `rgba(${TEMPEST_RGB[2]},${live ? .12 : .03})`);
    glow.addColorStop(1, 'rgba(14,29,51,0)');
    g.fillStyle = glow; g.beginPath(); g.ellipse(0, 0, 1.32, .86, 0, 0, TAU); g.fill();

    // Dual counter-rotating supersonic Mach boundary rings
    g.save(); g.setLineDash([.11, .06]); g.lineDashOffset = -time * 1.1;
    g.strokeStyle = `rgba(${TEMPEST_RGB[0]},${live ? .62 : .20})`; g.lineWidth = .018;
    g.beginPath(); g.ellipse(0, 0, 1.08, .72, 0, 0, TAU); g.stroke();
    g.setLineDash([.05, .10]); g.lineDashOffset = time * .85;
    g.strokeStyle = `rgba(${TEMPEST_RGB[2]},${live ? .48 : .14})`; g.lineWidth = .012;
    g.beginPath(); g.ellipse(0, 0, .90, .60, 0, 0, TAU); g.stroke();
    g.restore();

    // 2. High-velocity multi-layer hurricane spiral arms
    const spin = time * (live ? 4.2 : 1.4);
    const arms = fine ? 4 : 3;
    for (let i = 0; i < arms; i++) {
      const a = spin + i * TAU / arms;
      stormSpiral(g, 0, 0, .11, .98, a, 2.55,
        `rgba(${TEMPEST_RGB[i % 3]},${live ? .62 - i * .06 : .18})`, .042 - i * .005);
    }

    // 3. Blazing white-cyan hurricane eye core + golden compass ring
    const core = g.createRadialGradient(0, 0, 0, 0, 0, .28);
    core.addColorStop(0, `rgba(255,255,255,${live ? .98 : .38})`);
    core.addColorStop(.45, `rgba(${TEMPEST_RGB[0]},${live ? .72 : .22})`);
    core.addColorStop(1, 'rgba(56,243,234,0)');
    g.fillStyle = core; g.beginPath(); g.ellipse(0, 0, .28, .20, 0, 0, TAU); g.fill();
    if (live) {
      g.strokeStyle = 'rgba(255,217,102,0.78)'; g.lineWidth = .016;
      g.beginPath(); g.ellipse(0, 0, .21, .14, 0, spin, spin + 4.4); g.stroke();
    }

    // 4. Supersonic streaming cyan-gold wind ribbons across the field
    const bands = fine ? 5 : 3;
    for (let i = 0; i < bands; i++) {
      const u = (time * (.88 + .09 * i) + i * .37) % 1, side = i % 2 ? 1 : -1;
      const x = -1.12 + 2.08 * u, y = side * (.34 + .14 * Math.sin(u * TAU + i));
      g.save(); g.globalAlpha *= Math.sin(Math.PI * u) * (live ? .96 : .28);
      stormRibbon(g, TEMPEST_RGB[i % 3], .92, .034 - i * .003, x - .52, x + .34,
        [[x - .52, y + .09], [x - .22, y + .16], [x + .12, y - lift], [x + .34, y - lift - .04]]);
      g.restore();
    }

    // 5. Orbiting crescent storm blades & glints
    if (fine) {
      for (let i = 0; i < 6; i++) {
        const u = (time * (.58 + .07 * i) + hash(e.id || 1, i)) % 1, side = i % 2 ? 1 : -1;
        const x = -1.1 + 2.15 * u, y = side * (.18 + .52 * hash(i, (e.id || 1) + 7)) + .05 * Math.sin(u * 10 + i);
        g.save(); g.globalAlpha *= Math.sin(Math.PI * u) * (live ? .92 : .3);
        blade(g, x, y - lift * u, .075 + .03 * hash(i, 3), u * 6 + i, i % 2 ? cyan : gold);
        g.restore();
      }
    }

    // 6. Twin sculpted metallic champagne-gold & cyan aero-wing charge indicators
    for (const sign of [-1, 1]) {
      const active = left >= (sign < 0 ? 1 : 2), breathe = active ? 1 + .06 * Math.sin(time * 5 + sign) : 1;
      g.save(); g.translate(0, sign * .70); g.scale(breathe, breathe);
      g.strokeStyle = active ? ink : '#334452'; g.lineWidth = .065; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(-.46, 0);
      g.quadraticCurveTo(-.22, sign * .26, .22, sign * .14);
      g.lineTo(.02, sign * .03);
      g.lineTo(.14, -sign * .03);
      g.closePath();
      g.stroke();
      g.fillStyle = active ? (sign < 0 ? cyan : gold) : '#5b6f7c';
      g.fill();
      if (active) {
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = .020;
        g.beginPath(); g.moveTo(-.36, sign * .02); g.quadraticCurveTo(-.18, sign * .19, .14, sign * .11); g.stroke();
        glint(g, -.14, sign * .10, .055, goldHi);
      }
      g.restore();
    }
    g.restore();
  }

  /** 差一点，也算一步（飓风之子）：曜黑鎏金罗盘脚印 + 蓄能满后双螺旋青金龙卷气旋 */
  function windFoot(g, q, dir, ready, time) {
    g.save(); g.translate(q.x, q.y); g.scale(q.k * dir, q.k);
    const pulse = .5 + .5 * Math.sin(time * 5.0);
    g.globalAlpha *= ready ? .92 + .08 * pulse : .66;

    // Ground storm-eye glow + compass ring
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, .68);
    halo.addColorStop(0, `rgba(${TEMPEST_RGB[ready ? 0 : 1]},${ready ? .42 : .14})`);
    halo.addColorStop(.55, `rgba(${TEMPEST_RGB[2]},${ready ? .18 : .04})`);
    halo.addColorStop(1, 'rgba(56,243,234,0)');
    g.fillStyle = halo; g.beginPath(); g.ellipse(0, 0, .68, .22, 0, 0, TAU); g.fill();
    if (ready) {
      g.strokeStyle = 'rgba(255,217,102,0.72)'; g.lineWidth = .018;
      g.beginPath(); g.ellipse(0, 0, .42 + .06 * pulse, .13 + .02 * pulse, 0, 0, TAU); g.stroke();
    }

    // Obsidian & champagne-gold aero shoe prints with cyan chevrons
    for (const side of [-1, 1]) {
      g.save(); g.translate(.15 * side, .045 * side); g.rotate(side * .22 - .10);
      g.fillStyle = ready ? obsidian : '#253445';
      g.strokeStyle = ready ? gold : '#728c9c'; g.lineWidth = .024;
      g.beginPath(); g.ellipse(-.03, 0, .108, .052, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(.096, 0, .046, .037, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = ready ? cyan : '#587485'; g.fillRect(-.115, -.026, .04, .052);
      for (const x of [-.02, .04]) {
        g.strokeStyle = ready ? cyanHi : '#9cb4c2'; g.lineWidth = .018;
        g.beginPath(); g.moveTo(x - .022, -.026); g.lineTo(x + .016, 0); g.lineTo(x - .022, .028); g.stroke();
      }
      g.restore();
    }

    if (ready) {
      // Twin-helix rising hurricane cyclone + spinning wind blades & golden storm sparks
      g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const u = (time * 1.15 + i / 4) % 1, r = .16 + .22 * u;
        g.strokeStyle = `rgba(${TEMPEST_RGB[i % 3]},${.86 * (1 - u)})`;
        g.lineWidth = .028 * (1 - u * .35);
        g.beginPath(); g.ellipse(0, -.26 - u * .56, r, r * .28, 0, time * 4.8 + i * 1.6, time * 4.8 + i * 1.6 + 3.9); g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const u = (time * .85 + hash(i, 11)) % 1, ang = hash(i, 5) * TAU + time * 2.6, r = .12 + .18 * hash(i, 9);
        const sx = Math.cos(ang) * r, sy = -.22 - u * .78;
        g.save(); g.globalAlpha *= Math.sin(Math.PI * u) * .95;
        if (i % 2 === 0) blade(g, sx, sy, .062 * (1 - u * .35), ang + 1.2, cyan);
        else glint(g, sx, sy, .038 * (1 - u * .3), goldHi);
        g.restore();
      }
    }
    g.restore();
  }

  /** 鱼跃追球 & 空中踏风（飓风之子）：超音速音爆锥破空斩风 / 飓风眼青金龙卷风柱 */
  function windCast(g, e, p, project) {
    const start = project(e.x, e.y + .09, e.z || 0);
    const end = project(e.toX ?? p.x, e.big ? .27 : e.y + .09, e.toZ ?? p.z ?? 0);
    const unit = start.k, u = clamp(e.age / (e.T || (e.big ? .75 : .65)), 0, 1);
    const fade = Math.sin(Math.PI * Math.sqrt(u));
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha *= fade;

    if (e.big) {
      // 鱼跃追球：超音速音爆锥 + 三层青银金高速风带 + 飓风双翼斩刃
      const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
      g.translate(end.x, end.y); g.rotate(Math.atan2(dy, dx)); g.scale(unit, unit);
      const reach = easeOut(clamp(u * 1.55, 0, 1)), trail = Math.min(2.45, length / unit) * (.38 + .62 * reach);

      // Volume slipstream wake
      const under = g.createLinearGradient(-trail, 0, .1, 0);
      under.addColorStop(0, 'rgba(56,243,234,0)');
      under.addColorStop(.55, 'rgba(14,76,110,0.28)');
      under.addColorStop(1, 'rgba(56,243,234,0.34)');
      g.fillStyle = under;
      g.beginPath(); g.moveTo(-trail, -.34 * (1 - u * .45)); g.quadraticCurveTo(-trail * .4, -.48, .12, 0);
      g.quadraticCurveTo(-trail * .4, .48, -trail, .34 * (1 - u * .45)); g.closePath(); g.fill();

      // Triple supersonic wind ribbons (cyan, silver-white, champagne-gold)
      for (const [i, offset] of [-.18, 0, .16].entries()) {
        const y = offset * (1 + .75 * u), span = trail * (1 - i * .12);
        stormRibbon(g, TEMPEST_RGB[i], .98, i === 1 ? .078 : .054, -span, .04,
          [[-span, y], [-span * .62, y - .26], [-span * .32, y + .09], [-.02, y]]);
      }

      // Dual supersonic Mach shockwave cones (cyan outer + gold inner)
      for (const [idx, s] of [-1, 1].entries()) {
        g.strokeStyle = `rgba(56,243,234,${.94 * (1 - u * .7)})`; g.lineWidth = .044;
        g.beginPath(); g.moveTo(.10, 0); g.quadraticCurveTo(-.14, s * (.24 + u * .14), -.48 - u * .34, s * (.46 + u * .24)); g.stroke();
        g.strokeStyle = `rgba(255,217,102,${.88 * (1 - u * .75)})`; g.lineWidth = .026;
        g.beginPath(); g.moveTo(.06, 0); g.quadraticCurveTo(-.10, s * (.15 + u * .10), -.32 - u * .24, s * (.30 + u * .18)); g.stroke();
        if (idx === 0) {
          g.strokeStyle = `rgba(255,255,255,${.92 * (1 - u)})`; g.lineWidth = .034;
          g.beginPath(); g.moveTo(.06, 0); g.lineTo(.38 + u * .28, 0); g.stroke();
        }
      }

      // Blazing hurricane nose core
      const core = g.createRadialGradient(.04, 0, 0, .04, 0, .36);
      core.addColorStop(0, `rgba(255,255,255,${.98 * (1 - u * .7)})`);
      core.addColorStop(.45, `rgba(56,243,234,${.75 * (1 - u * .7)})`);
      core.addColorStop(1, 'rgba(56,243,234,0)');
      g.fillStyle = core; g.beginPath(); g.arc(.04, 0, .36, 0, TAU); g.fill();

      // Sweeping storm blades & golden sparks in the slipstream
      for (let i = 0; i < 9; i++) {
        const uu = (u * 1.7 + hash(e.id || 1, i)) % 1, x = -trail * uu, y = (hash(i, e.id || 1) - .5) * .48 * (1 - uu * .45);
        g.save(); g.globalAlpha *= (1 - uu) * .95;
        if (i % 3 === 0) glint(g, x, y, .052, goldHi);
        else blade(g, x, y, .078 + .035 * hash(i, 2), u * 8 + i, i % 2 ? cyan : gold);
        g.restore();
      }
    } else {
      // 空中踏风：飓风眼青金龙卷风柱 + 双层涡环 + 冠顶暴风眼 + 地面音爆环
      g.translate(start.x, start.y); g.scale(unit, unit);
      const grow = .62 + .42 * easeOut(u * .92), top = 1.20 * grow, lean = .28 * u, spin = e.age * 10.5;

      // Sculpted storm funnel body
      const body = g.createLinearGradient(0, 0, 0, -top);
      body.addColorStop(0, 'rgba(14,56,92,0.22)');
      body.addColorStop(.45, 'rgba(56,243,234,0.34)');
      body.addColorStop(.82, 'rgba(220,242,255,0.42)');
      body.addColorStop(1, 'rgba(255,217,102,0.46)');
      g.fillStyle = body; g.beginPath();
      g.moveTo(-.08, 0); g.bezierCurveTo(-.18, -top * .34, -.46 * grow, -top * .68, -.58 * grow + lean, -top);
      g.lineTo(.58 * grow + lean, -top); g.bezierCurveTo(.46 * grow, -top * .68, .18, -top * .34, .08, 0);
      g.closePath(); g.fill();

      // 6 ascending alternating cyan/white/gold tornado helix rings
      for (let i = 0; i < 6; i++) {
        const v = i / 5, y = -top * v * .96, w = lerp(.12, .58, v) * grow, hgt = lerp(.038, .155, v) * grow, ph = spin + i * 1.15;
        g.strokeStyle = `rgba(${TEMPEST_RGB[i % 3]},${.96 - .09 * i})`;
        g.lineWidth = lerp(.032, .056, v);
        g.beginPath(); g.ellipse(lean * v, y, w, hgt, 0, ph, ph + 4.7); g.stroke();
      }

      // Summit blazing hurricane eye crown
      const eye = g.createRadialGradient(lean, -top, 0, lean, -top, .34 * grow);
      eye.addColorStop(0, `rgba(255,255,255,${.98 * (1 - u * .6)})`);
      eye.addColorStop(.45, `rgba(56,243,234,${.68 * (1 - u * .5)})`);
      eye.addColorStop(.78, `rgba(255,217,102,${.34 * (1 - u * .6)})`);
      eye.addColorStop(1, 'rgba(56,243,234,0)');
      g.fillStyle = eye; g.beginPath(); g.ellipse(lean, -top, .34 * grow, .13 * grow, 0, 0, TAU); g.fill();

      // Orbiting crescent wind blades & sparks around funnel
      for (let i = 0; i < 8; i++) {
        const v = hash(i, e.id || 1), a = spin * 1.15 + i * TAU / 8, r = lerp(.16, .62, v) * grow;
        const bx = lean * v + Math.cos(a) * r, by = -top * v * .92 + Math.sin(a) * r * .30;
        if (i % 3 === 0) glint(g, bx, by, .048, goldHi);
        else blade(g, bx, by, .068 + .028 * hash(i, 2), a + 1.3, i % 2 ? cyan : gold);
      }

      // Ground double shockwave rings
      g.strokeStyle = `rgba(56,243,234,${.78 * (1 - u)})`; g.lineWidth = .028;
      g.beginPath(); g.ellipse(0, 0, .32 + .62 * u, .10 + .18 * u, 0, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(255,217,102,${.64 * (1 - u)})`; g.lineWidth = .018;
      g.beginPath(); g.ellipse(0, 0, .22 + .46 * u, .07 + .13 * u, 0, 0, TAU); g.stroke();
    }
    g.restore();
  }

  /** 穿风口高速球尾迹：三层青银金超音速螺旋风带 + 风刃星芒 */
  function windWake(g, x, y, k, angle, time) {
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(k, k); g.lineCap = 'round';
    for (const [i, sign] of [[0, -1], [1, 1], [2, 0]].entries()) {
      const flick = Math.sin(time * 22 + i) * .045, len = i === 2 ? 1.48 : 1.05;
      const pts = sign
        ? [[-len, sign * (.14 + flick)], [-len * .62, sign * .32], [-len * .30, -sign * .05], [-.08, 0]]
        : [[-len, 0], [-len * .58, -.12], [-len * .28, .08], [-.05, 0]];
      stormRibbon(g, TEMPEST_RGB[i], i === 2 ? .72 : .96, i === 2 ? .026 : .052, -len, 0, pts);
    }
    // Supersonic nose cone ring behind shuttle
    g.strokeStyle = 'rgba(184,255,253,0.85)'; g.lineWidth = .022;
    g.beginPath(); g.arc(-.12, 0, .18, -1.1, 1.1); g.stroke();
    blade(g, -.42, Math.sin(time * 18) * .12, .08, time * 9, gold);
    glint(g, -.24, Math.cos(time * 16) * .09, .04, goldHi);
    g.restore();
  }

  /** 飓风音爆冲击（穿风口 / 扑救触球）：暴风眼强闪 + 青金双冲击环 + 8道破空风刃 */
  function windImpact(g, q, e) {
    const u = clamp(e.age / (e.T || .5), 0, 1), spread = easeOut(u);
    g.save(); g.translate(q.x, q.y); g.scale(q.k, q.k); g.globalAlpha *= 1 - u * u; g.lineCap = 'round';
    const flash = g.createRadialGradient(0, 0, 0, 0, 0, .64 * (1 - u * .35));
    flash.addColorStop(0, 'rgba(255,255,255,.98)');
    flash.addColorStop(.36, 'rgba(56,243,234,.74)');
    flash.addColorStop(.72, 'rgba(255,217,102,.34)');
    flash.addColorStop(1, 'rgba(56,243,234,0)');
    g.fillStyle = flash; g.beginPath(); g.arc(0, 0, .64 * (1 - u * .35), 0, TAU); g.fill();

    for (let i = 0; i < 2; i++) {
      const uu = clamp(u * 1.38 - i * .20, 0, 1); if (uu <= 0) continue;
      g.strokeStyle = `rgba(${TEMPEST_RGB[i ? 2 : 0]},${(1 - uu) * .92})`;
      g.lineWidth = .052 * (1 - uu * .55);
      g.beginPath(); g.ellipse(0, 0, .22 + uu * .82, .14 + uu * .52, 0, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + .25 + u * .5, r0 = .16 + spread * .26, r1 = .36 + spread * .68;
      g.strokeStyle = `rgba(${TEMPEST_RGB[i % 3]},${(1 - u) * .92})`;
      g.lineWidth = .028 * (1 - u * .4);
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * .7); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * .7); g.stroke();
      blade(g, Math.cos(a) * (r1 + .05), Math.sin(a) * (r1 + .05) * .7, .072 * (1 - u * .35), a + 1.1, i % 2 ? cyan : gold);
    }
    g.restore();
  }

  /** 鱼跃全场飓风流线（2D & 3D 共享）：高速青银金飓风流线 + 旋转破风刃 */
  function gale(ctx, project, e, t, fine, halfZ = 2.4, spanX = 14) {
    const u = clamp(e.t / .6, 0, 1) * clamp(e.age / .3, 0, 1), d = Math.sign(e.w) || 1;
    const count = fine ? 15 : 7, halfX = spanX / 2;
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const y = .45 + ((i * .613) % 1) * 4.0, z = -halfZ + ((i * 1.137) % 1) * halfZ * 2;
      const len = 1.25 + 1.45 * hash(i, 5), speed = 4.6 + 2.6 * hash(i, 9);
      const x = -halfX + (((t * speed * d + i * 1.93) % spanX) + spanX) % spanX;
      const a = project(x, y, z), b = project(x - d * len, y + Math.sin(t * 3.4 + i) * .11, z);
      const rgb = TEMPEST_RGB[i % 3];
      const fade = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      fade.addColorStop(0, `rgba(${rgb},${.78 * u})`);
      fade.addColorStop(.55, `rgba(${rgb},${.40 * u})`);
      fade.addColorStop(1, `rgba(${rgb},0)`);
      ctx.strokeStyle = fade;
      ctx.lineWidth = Math.max(1.5, a.k * .025 * (.75 + .6 * hash(i, 3)));
      ctx.beginPath(); ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - a.k * .055 * Math.sin(t * 3.8 + i), b.x, b.y);
      ctx.stroke();
    }
    if (fine) {
      for (let i = 0; i < 9; i++) {
        const y = .55 + hash(i, 21) * 3.6, z = -halfZ + hash(i, 31) * halfZ * 2;
        const x = -halfX + (((t * (3.6 + 2.2 * hash(i, 41)) * d + i * 2.37) % spanX) + spanX) % spanX;
        const q = project(x, y + Math.sin(t * 2.6 + i) * .12, z);
        ctx.save(); ctx.globalAlpha *= .78 * u;
        if (i % 3 === 0) glint(ctx, q.x, q.y, q.k * .045, goldHi);
        else blade(ctx, q.x, q.y, q.k * (.068 + .032 * hash(i, 51)), t * 4.5 + i, i % 2 ? cyan : gold);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  Y.TempestArt = {
    portraitSparkle, crest, blade, glint, vortex, scarf, tafengAura,
    windField, windFoot, windCast, windWake, windImpact, gale,
    palette: { cyan, cyanHi, gold, goldHi, silver, obsidian, deep, ink, rgb: TEMPEST_RGB },
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
