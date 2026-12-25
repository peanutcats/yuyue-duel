/* 纵深对战 · 三维比赛核心。x 沿场长，y 为高度，z 沿场宽；2D 核心保持独立。 */
(function (G) {
  'use strict';
  const Y = G.YY, C = Y.C, { clamp, lerp } = Y;
  const WIDTH = 2.59, LIMIT = 3.05;
  const finite = (n, d = 0) => Number.isFinite(n) ? n : d;
  // Cohen et al., The physics of badminton (2015), measured aerodynamic length 4.6 m.
  Y.COURT3D = Object.freeze({ halfWidth: WIDTH, moveLimit: LIMIT, netWidth: 3.05,
    flightPace: .74, drag: 1 / 4.6, strikeHalfWindow: .047, shotBuffer: .58, inputDeadzone: .14, sharedYaw: .70 });
  Y.aero3D = env => env?.aero3D ? env : { ...env, drag: (env?.drag != null ? env.drag / C.DRAG : 1) * Y.COURT3D.drag, aero3D: true };
  Y.spatialSkillAim = function(m,p,id,aim) {
    const explicit=Y.cleanSkillAim(aim);
    if(typeof explicit==='object'||aim===0)return explicit;
    // A tap commands the deployed puppet even while the owner is running.
    if(id==='jiaoyan'&&m.ents?.some(e=>e.k==='paperPuppet'&&e.o===p.idx&&e.t>0))return 0;
    if(['yueliang','xingmen','xingyin'].includes(id))return explicit;
    const d=Y.courtDirection(m.inputs?.[p.idx]||p.input3D);
    if(Math.hypot(d.move,d.strafe)>.12)return {x:d.strafe,y:d.move};
    return explicit;
  };
  Y.cleanCourtMode = mode => mode === '3d' ? '3d' : '2d';
  Y.cleanCourtAim = a => a && Number.isFinite(a.x) && Number.isFinite(a.z)
    ? { x: clamp(a.x, .55, C.HALF - .12), z: clamp(a.z, -WIDTH, WIDTH) } : null;
  Y.spatialNear = (m, a, b, radius = .85) => m.courtMode !== '3d' || Math.abs(finite(a.z) - finite(b.z)) <= radius;

  // Radial deadzone and saturation keep diagonals at the same speed as straight running.
  Y.courtStick = (x, y) => {
    const d = Math.hypot(x, y);
    if (!Number.isFinite(d) || d <= Y.COURT3D.inputDeadzone) return { x: 0, y: 0 };
    const travel=clamp((d-Y.COURT3D.inputDeadzone)/.72,0,1);
    // Fine net steps near centre, full sideline sprint at the outer rim.
    // Remove tiny cross-axis drift on straight pushes. Radial strength is
    // preserved, so sliding onto a diagonal never adds speed.
    const straighten=v=>v*clamp((Math.abs(v)/d-.055)/.105,0,1);
    x=straighten(x);y=straighten(y);
    const k=(.081+.919*travel*(.70+.30*travel))/Math.hypot(x,y);
    return { x: x * k, y: y * k };
  };
  Y.courtDirection = (input) => {
    let move = clamp(finite(input?.move), -1, 1), strafe = clamp(finite(input?.strafe), -1, 1);
    const n = Math.hypot(move, strafe);
    if (n < .08) return { move: 0, strafe: 0 };
    if (n > 1) { move /= n; strafe /= n; }
    return { move, strafe };
  };
  Y.courtAxes = (x, y, shared) => {
    const d = Math.max(1, Math.hypot(x, y)); x /= d; y /= d;
    if (!shared) return { along: y, across: x };
    const cos = Math.cos(Y.COURT3D.sharedYaw), sin = Math.sin(Y.COURT3D.sharedYaw);
    return { along: y * cos + x * sin, across: x * cos - y * sin };
  };
  Y.courtSwipe = (dx, dy, screenSign = 1, depthSign = 1, shared = false) => {
    const d = Math.hypot(dx, dy);
    if (d <= 10) return 0;
    const strength = clamp((d - 10) / 52, 0, 1) / d;
    const axes = Y.courtAxes(dx * strength, dy * strength, shared);
    return { x: axes.across * screenSign, y: axes.along * depthSign };
  };
  const strokeDepth = { net:.93, tumble:.78, slice:1.8, kill:2.65, drive:4.3, sserve:2.35 };
  Y.courtShotTarget = (p, type, lane, half, input, isServe, aim) => {
    const direction = Y.courtDirection(input);
    const near = ['drop', 'slice', 'net', 'tumble', 'block', 'sserve'].includes(type);
    const attack = ['smash', 'halfsmash', 'kill', 'drive'].includes(type);
    const steer = aim || { x: direction.strafe, y: direction.move };
    const depthRange = aim ? near ? 1 : 1.7 : attack ? 1.65 : .6;
    const base = strokeDepth[type] ?? (near ? 1.45 : attack ? 3.7 : 5.6);
    let x = clamp(base + steer.y * depthRange, .7, half - .25);
    let z = Math.abs(steer.x) < .08 ? lane : clamp(lane + steer.x * 4.1, -2.4, 2.4);
    if (isServe) { x = clamp(x, C.SHORT_LINE + .25, C.HALF - .35); z = -Math.sign(p.z || 1) * clamp(Math.abs(z), .35, WIDTH - .2); }
    return { x, z, move: steer.y, strafe: steer.x };
  };
  Y.courtFlightScale = m => m.shuttleScale?.() ?? m.shuttle.flightScale ?? Y.COURT3D.flightPace;
  // The forecast can enter the receiving half before the live shuttle crosses.
  // On a school visit only a fresh rival return is eligible in that half.
  const onStrikeSide = (m, p, ball) => p.cnt?.school?.visit
    ? Y.Match.prototype.schoolCanSteal.call(m, p, ball) : p.side * ball.x > C.SHUTTLE_R;
  Y.courtContactPrompt = (m, p) => {
    const s = m?.shuttle;
    if (!p || m.phase !== 'rally' || !s?.live || s.held || s.netHit || s.hide || s.veil > 0 || s.ctl ||
        (s.lastHitter === p.idx && s.selfToss !== p.idx) || p.swing || p.cooldown > .10 || Y.clubHintHidden?.(m, p.idx) ||
        m.ents?.some(e=>e.k==='fake'||e.k==='dirty')||p.buff?.jawBind>0||m.mods?.(p).noSwing) return false;
    const radius=Y.courtReceiveRadius(m,p);
    const near = (ball, ahead) => {
      const dx = (ball.x - p.x - p.vx * ahead) * p.dir;
      const height = p.onGround ? p.y : Math.max(0, p.y + p.vy * ahead - C.G * ahead * ahead / 2);
      return onStrikeSide(m,p,ball) && legalHeight(ball.y-height) &&
        Math.hypot(dx,ball.z-p.z-p.vz*ahead)<=radius+(p.onGround?Math.min(.82,ahead*4):0);
    };
    if (near(s, 0)) return true;
    if (!m.pred || m.pred.hidden) return false;
    const pace = Y.courtFlightScale(m);
    if (Math.abs(s.x - p.x) > radius + .82 + .24 * (Math.abs(s.vx) * pace + Math.abs(p.vx))) return false;
    const next = { ...s }, env = m.flightEnv ? m.flightEnv() : m.physEnv?.() ?? (m.sk ? Y.Match.prototype.physEnv.call(m) : m.env);
    for (let i = 1; i <= 2; i++) {
      if (Y.stepShuttle(next, .12 * pace, env)) break;
      if (near(next, .12 * i)) return true;
    }
    return false;
  };

  // The cork travels in world metres. Both prediction and play use this midpoint
  // step, including lateral wind, feather drag and continuous net/floor contacts.
  const step2D = Y.stepShuttle;
  Y.stepShuttle = function (s, dt, env) {
    if (!s.space3D) return step2D(s, dt, env);
    return Y.stepGravityFlight(s,dt,env,stepFree3D);
  };
  function stepFree3D(s, dt, env) {
    s.stepTime = 0;
    if (!(dt > 0) || !Number.isFinite(dt) || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z) || !Number.isFinite(s.vx) || !Number.isFinite(s.vy) || !Number.isFinite(s.vz)) return null;
    const air = Y.aero3D(env), wind = finite(air.wind), windZ = finite(air.windZ);
    let remaining = dt, result = null, iter = 0;
    while (remaining > 1e-10 && ++iter <= 256) {
      const px = s.x, py = Math.max(C.SHUTTLE_R, s.y), pz = s.z;
      const rx = s.vx - wind, ry = s.vy, rz = s.vz - windZ;
      const midX = px + s.vx * Math.min(remaining, C.DT) * .5;
      const paper = air.paper && Y.paperAero(midX, air.paper);
      const drag = Math.max(0, air.drag) * (paper?.drag ?? 1) * (air.cupAir?.glide && midX*air.cupAir.dir>0?.8:1);
      const g = C.G * (air.g ?? 1) * (air.gFar && midX * air.gFar.side > 0 ? air.gFar.m : 1) * (paper?.gravity ?? 1);
      const weight = air.curve ? Y.curveWeight(midX, air.curve) : 0;
      const side = air.curve ? air.curve.side * weight : clamp(finite(air.spin), -1.5, 1.5);
      const lift = air.curve ? air.curve.lift * weight : 0;
      const speed3 = Math.hypot(rx, ry, rz);
      if (!Number.isFinite(speed3)) break;
      const k = drag * speed3, h = Math.min(remaining, C.DT, .2 / Math.max(k, 1e-9));
      if (!(h > 0) || !Number.isFinite(h)) break;
      const along = Math.hypot(rx, rz), tilt = along ? lift * ry / along : 0;
      const mx = rx - ((k + tilt) * rx + side * rz) * h / 2;
      const my = ry + (-g - k * ry + lift * along) * h / 2;
      const mz = rz + (side * rx - (k + tilt) * rz) * h / 2;
      const mk = drag * Math.hypot(mx, my, mz), mh = Math.hypot(mx, mz), mt = mh ? lift * my / mh : 0;
      const x = px + (mx + wind) * h, y = py + my * h, z = pz + (mz + windZ) * h;
      const floor = y <= C.SHUTTLE_R ? clamp((py - C.SHUTTLE_R) / Math.max(1e-12, py - y), 0, 1) : 1;
      let net = null;
      if (!s.netHit && Math.min(px,x) <= C.SHUTTLE_R && Math.max(px,x) >= -C.SHUTTLE_R) {
        const width = Y.COURT3D.netWidth + C.SHUTTLE_R;
        if (Math.abs(pz) <= width && Math.abs(z) <= width) net = Y.netContact(px,py,x,y,air.netH);
        else if (pz !== z) {
          const a=(-width-pz)/(z-pz), b=(width-pz)/(z-pz);
          const entry=Math.max(0,Math.min(a,b)), exit=Math.min(1,Math.max(a,b));
          if (entry<=exit) {
            const at=Y.netContact(lerp(px,x,entry),lerp(py,y,entry),lerp(px,x,exit),lerp(py,y,exit),air.netH);
            if (at!==null) net=lerp(entry,exit,at);
          }
        }
      }
      const fraction = net !== null && net < floor ? net : floor, used = h * fraction;
      s.vx -= ((mk + mt) * mx + side * mz) * used;
      s.vy += (-g - mk * my + lift * mh) * used;
      s.vz += (side * mx - (mk + mt) * mz) * used;
      s.x = lerp(px,x,fraction); s.y = lerp(py,y,fraction); s.z = lerp(pz,z,fraction);
      s.stepTime += used; remaining -= used;
      if (y <= C.SHUTTLE_R && floor <= (net ?? 1)) { s.y = C.SHUTTLE_R; return 'floor'; }
      if (net !== null) {
        const top=air.netH??C.NET_H,dir=Math.sign(s.vx)||1;
        s.netImpact={x:0,y:Math.min(s.y,top),z:s.z,dir,surface:s.y>=top-.06?'tape':'mesh',
          force:clamp((Math.abs(s.vx)*.95+.35*Math.abs(s.vy))/16,0,1),graze:false};
        s.x = (px < 0 || px === 0 && s.vx > 0 ? -1 : 1) * (C.SHUTTLE_R + .0001);
        s.vx *= -.06; s.vz *= .12; s.vy = Math.min(s.vy, 0) * .3 - .5;
        s.netHit = true; s.crossedNet = false; result = 'net';
      } else if (!s.netHit && ((px < C.SHUTTLE_R && x >= C.SHUTTLE_R) || (px > -C.SHUTTLE_R && x <= -C.SHUTTLE_R))) {
        s.crossedNet = true;
      }
      if (air.ceil && s.y >= air.ceil) {
        s.y = air.ceil; s.vy = Math.min(0,s.vy);
        const brake = Math.max(0,1 - 3 * used); s.vx *= brake; s.vz *= brake;
      }
    }
    return result;
  }
  Y.simulate3D = function (ball, env, record = true, maxT = 7) {
    const s = { ...ball, space3D: true, z: finite(ball.z), vz: finite(ball.vz), gravityElapsed: 0 };
    const pts = record ? [{ t: 0, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz }] : null;
    env = Y.aero3D(env);
    let t = 0, i = 0, apex = s.y, netY = null;
    while (t < maxT - 1e-9) {
      const x = s.x, y = s.y, r = Y.stepShuttle(s,Math.min(C.DT,maxT-t),env);
      if (!(s.stepTime > 0)) break;
      t += s.stepTime; apex = Math.max(apex, s.y);
      if (netY === null && Math.sign(x) !== Math.sign(s.x)) netY = lerp(y, s.y, x / (x - s.x));
      if (record && (++i % 3 === 0 || r)) pts.push({ t, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
      if (r === 'floor') break;
    }
    return { landX: s.x, landZ: s.z, t, apex, netY, netHit: !!s.netHit, pts };
  };

  // Shot solution in the actual diagonal flight plane. Net clearance is checked
  // at the real net, not halfway between the two endpoints.
  Y.solveShot3D = function (s, target, type, power = 1, env, launchAngle) {
    const dx = target.x - s.x, dz = target.z - s.z, distance = Math.max(.05, Math.hypot(dx, dz));
    const ux = dx / distance, uz = dz / distance;
    const angles = { clear: 24, flatclear: 18, lift: 33, lserve: 34, sserve: 14,
      drop: 5, slice: 1, net: 20, tumble: 22, block: 24, push: 13, drive: 2, smash: -16, halfsmash: -9, kill: -18 };
    let angle = launchAngle ?? (angles[type] ?? 26) - (['smash','halfsmash','drive'].includes(type) ? (power-1)*24 : 0), speed = 0, solution;
    if ((type === 'drop' || type === 'slice') && s.y > 2.25) angle -= clamp((s.y - 2.25) * 4, 0, 3);
    // Gravity changes act on the flying shuttle; aim against normal gravity so
    // gravity skills retain their effect instead of the solver cancelling them.
    const solveEnv = { drag: Y.aero3D(env).drag, aero3D: true, netH: env?.netH };
    const attacks = { smash: 43, halfsmash: 29, drive: 21, kill: 26 };
    if (attacks[type] && launchAngle == null) {
      // A short attacking stroke has less room to accelerate. Scale its launch
      // before solving the angle so it still carries to the requested spot.
      const short = type === 'smash' ? .44 : .68;
      const lengthFactor = lerp(short, 1, clamp((distance - 4.5) / 4, 0, 1));
      let attack = attacks[type] * power * lengthFactor;
      if (type === 'smash') attack *= 1 + clamp((s.y-C.SMASH_MIN_Y)/1.5,0,1)*.16;
      for (let n=0;n<10;n++,attack*=.92) {
        const a=Y.solveAngle(0,s.y,1,attack,distance,-75,35,solveEnv)*Math.PI/180;
        const v={vx:Math.cos(a)*attack*ux,vy:Math.sin(a)*attack,vz:Math.cos(a)*attack*uz};
        const path=Y.simulate3D({...s,...v,netHit:false},solveEnv,false);
        if(!path.netHit&&Math.hypot(path.landX-target.x,path.landZ-target.z)<.04)return v;
      }
    }
    for (let n = 0; n < 22; n++) {
      speed = Y.solveSpeed(0, s.y, 1, angle, distance, solveEnv);
      const rad = angle * Math.PI / 180;
      solution = { vx: Math.cos(rad) * speed * ux, vy: Math.sin(rad) * speed, vz: Math.cos(rad) * speed * uz };
      const path = Y.simulate3D({ ...s, ...solution, netHit: false }, solveEnv, false);
      if (!path.netHit && Math.hypot(path.landX-target.x,path.landZ-target.z)<.03) break;
      angle += 2.5;
    }
    return solution;
  };

  // Authority and rig sample the same string path in the player's frame.
  const {strikeHalfWindow} = Y.COURT3D;
  // Backpedalling and loaded follow-throughs leave less speed for court coverage.
  Y.courtMoveScale = (p, d) => {
    const length = Math.hypot(d.move,d.strafe);
    if (!length) return 1;
    const loading = p.swing?.contact && p.onGround ? clamp(1-(p.swing.t-p.swing.contact.t)/.16,0,1) : 0;
    return (1 - .17*Math.max(0,-d.move)/length) * (1-.17*loading);
  };
  // Metres per full left/right cycle: running lengthens the stride, while
  // shuffling and backpedalling use shorter steps at the same travel speed.
  Y.courtStrideLength = (speed, forward, across) =>
    (.54 * Math.min(1, Math.sqrt(speed / .85)) + .40 * speed) *
    (1 - .16 * across * across - .09 * Math.max(0, -forward));
  Y.courtStepPhase = (dx,dz,dt,dir) => {
    const distance=Math.hypot(dx,dz);
    if (!distance || dt<=0 || distance>dt*16) return 0;
    const stride=Y.courtStrideLength(distance/dt,dx*dir/distance,dz/distance);
    return Math.PI*2*distance/stride;
  };
  Y.courtRacketAt = (p, plan, t) => {
    const age = t - plan.t;
    if(plan.pocket&&age<0){
      // Lift the dropped racket into contact, then turn it over the cork.
      // Match the outgoing tangent at impact so the wrist keeps its speed.
      const u=clamp(1+age/strikeHalfWindow,0,1),blend=u*u*(3-2*u);
      const tangent=u*u*(u-1)*strikeHalfWindow,from=plan.pocket;
      return [p.x+p.dir*(lerp(from[0],plan.x,blend)+plan.dx*tangent),
        p.y+lerp(from[1],plan.y,blend)+plan.dy*tangent,
        p.z+p.dir*(lerp(from[2],plan.z,blend)+plan.dz*tangent)];
    }
    return [p.x + p.dir * (plan.x + plan.dx * age), p.y + plan.y + plan.dy * age,
      p.z + p.dir * (plan.z + plan.dz * age)];
  };
  const stringRadius = reach => .16 + C.SHUTTLE_R + .18 * reach;
  Y.courtPrepWeight=(remaining)=>{
    const ease=n=>{const u=clamp(n,0,1);return u*u*(3-2*u);};
    return ease((Y.COURT3D.shotBuffer-remaining)/.095)*ease(remaining/.105);
  };
  // Horizontal reach and height are independent. The outer band requires
  // a paid, grounded approach step before the strings can reach the cork.
  Y.courtReceiveRadius=(m,p)=>clamp(.99+.55*((m.reachFor?.(p)??C.REACH)-C.REACH),.78,1.24);
  const legalHeight=h=>h>=.14&&h<=2.48;
  // Find a high contact in the paid input window. Test the jumper and the cork
  // at the same future instant, in their respective real/flight clocks.
  function jumpOpportunity(m,p,until) {
    const s=m.shuttle;
    if(!m.incomingTo(p)||s.y<2.55||s.ctl||s.hide||s.veil>0||m.pred?.hidden||
      Y.clubHintHidden?.(m,p.idx)||m.ents.some(e=>e.k==='fake'||e.k==='dirty'))return null;
    const grounded=p.onGround, mods=m.mods(p);
    if(mods.noSwing||grounded&&(mods.noJump||p.land>0||p.stamina<C.SMASH_COST*m.costMul(p,false)))return null;
    const v=grounded?m.jumpVelocity(p):p.vy;
    const apex=Math.max(0,v/C.G), pace=m.shuttleScale(), ball={...s}, env=m.flightEnv();
    const limit=Math.min(.55,until-m.time), radius=Y.courtReceiveRadius(m,p);
    let best=null, last=0;
    for(let t=C.SW_SWEET;t<=limit;t+=.035){
      if(Y.stepShuttle(ball,(t-last)*pace,env)||ball.netHit)break;
      last=t;
      if(!onStrikeSide(m,p,ball)||ball.y<2.52)continue;
      const x=(ball.x-p.x-p.vx*t)*p.dir,z=(ball.z-p.z-p.vz*t)*p.dir;
      if(x<-.26||Math.hypot(x,z)>radius)continue;
      // With time to spare, load the legs before takeoff. A late tap may
      // still catch the cork on the rise, and an explicit jump is never delayed.
      const load=grounded?clamp(Math.max(t-apex,(t-.22)*.26),0,.12):0;
      const air=t-load, rise=p.y+v*air-.5*C.G*air*air, rel=ball.y-rise;
      if(rise<.17||rel<1.72||rel>2.38)continue;
      const cost=Math.abs(rel-2.15)*1.3+Math.hypot(x-.35,z-.16)*.75+Math.abs(air-apex)*1.6;
      if(!best||cost<best.cost)best={cost,takeoff:m.time+load,contact:m.time+t,ver:s.ver};
    }
    return best;
  }
  function jumpPower(p,s,q) {
    const front=(s.x-p.x)*p.dir;
    return p.onGround?0:clamp(p.y/.68,0,1)*clamp(1-Math.abs(p.vy)/3,0,1)*
      clamp((s.y-p.y-1.60)/.48,0,1)*clamp((front+.22)/.35,0,1)*clamp((q-.45)/.45,0,1);
  }
  function receiveStep(m,p,x,z,t,radius){
    const distance=Math.hypot(x,z),gap=distance-radius;
    if(gap<=0)return null;
    if(m.shuttle.hide||m.shuttle.veil>0||m.pred?.hidden||Y.clubHintHidden?.(m,p.idx)||
      m.ents.some(e=>e.k==='fake'||e.k==='dirty'))return null;
    const limit=.52+.45*m.vigor(p),mods=m.mods(p);
    if(!p.onGround||gap>limit||p.dash3D||p.cnt.vine||p.cnt.school?.visit||
      p.cnt.ribbon?.dash||p.cnt.club?.dash||p.buff.dive>0||mods.move<=0||mods.fix||mods.noSwing)return null;
    const length=Math.min(limit,distance-.71);
    if(length>t*8.5)return null;
    const dx=x/distance*length*p.dir,dz=z/distance*length*p.dir;
    const tx=p.x+dx,tz=p.z+dz;
    if(tx*p.side<C.X_NEAR||tx*p.side>C.X_FAR||Math.abs(tz)>LIMIT)return null;
    return {dx,dz,length};
  }
  function prepareStrike(m, p, sw, waitForReach = false) {
    const ball = { ...m.shuttle }, env = m.flightEnv(), pace = m.shuttleScale();
    const reach = m.reachFor(p), maxArm = 1.06 + Math.max(0, reach - C.REACH) * .55;
    const holdHeight = p.onGround || (sw.btn === 'smash' && ball.lastHitter !== p.idx && p.side * ball.x > -.5 &&
      Y.atWingSmashHeight(p.y, ball.y) && m.newcomerEnt(p, 'yimo'));
    const radius=Y.courtReceiveRadius(m,p);
    let best, elapsed = 0;
    // A late input can meet the shuttle early in the swing. A well-positioned
    // player prefers the sweet frame. Once committed the head cannot chase it.
    for (const t of [C.SW_W0, .075, C.SW_SWEET, .15, .18]) {
      if (t < sw.t) continue;
      const ahead = (t - sw.t) / (p.buff.prismThorns > 0 ? .6 : 1);
      const stop = Y.stepShuttle(ball, Math.max(0,ahead - elapsed) * pace, env);
      elapsed = ahead;
      if (stop === 'floor' || ball.netHit) break;
      const height = holdHeight ? p.y : Math.max(0, p.y + p.vy * ahead - C.G * ahead * ahead / 2);
      const x = (ball.x - p.x - p.vx * ahead) * p.dir, y = ball.y - height;
      const z = (ball.z - p.z - p.vz * ahead) * p.dir;
      const dx = Math.max(-.28, x) - .09, dy = y - C.SHOULDER, dz = z - .15;
      const arm = Math.hypot(dx, dy, dz), scale = Math.min(1, maxArm / Math.max(.001, arm));
      const error = Math.hypot(x - (.09 + dx * scale), dy * (1-scale), dz * (1-scale));
      if(waitForReach&&!onStrikeSide(m,p,ball))continue;
      const inVolume=legalHeight(y)&&Math.hypot(x,z)<=radius;
      let step=null, guided=false;
      if(waitForReach && error>stringRadius(reach)*.82){
        if(!legalHeight(y))continue;
        if(!inVolume && !(step=receiveStep(m,p,x,z,ahead,radius)))continue;
        guided=true;
      }
      const cost=(guided?.21+(step?.length||0)*.45:error)+Math.abs(t-C.SW_SWEET)*2.7;
      if(!best||cost<best.cost)best={cost,t,x:guided?x-(step?.dx||0)*p.dir:.09+dx*scale,
        y:guided?y:C.SHOULDER+dy*scale,z:guided?z-(step?.dz||0)*p.dir:.15+dz*scale,step};
    }
    if (!best && waitForReach) return null;
    if (!best) best = { t:C.SW_SWEET, x:.62, y:1.5, z:.32 };
    const {t,x,y,z} = best, high = y > 1.76, low = y < 1.18;
    const attack = sw.btn === 'smash', soft = sw.btn === 'drop';
    const drive = attack ? 8.2 : soft ? 3.2 : 6.2;
    const forehand=clamp((z+.36)/.44,0,1);
    const pocket=high?[lerp(.10,-.23,forehand),1.50,lerp(-.35,.43,forehand)]:null;
    return { t,x,y,z,...(pocket?{pocket}:{}), ...(best.step?{step:{...best.step,start:sw.t}}:{}), dx:drive, dy:low ? 3.8 : high ? (attack ? -6 : soft ? -1.4 : 1.6) : .6,
      dz:(z < 0 ? 1 : -1) * drive * .26 };
  }

  // Keep the cork outside the torso silhouette, in the non-racket hand.
  // The same lateral coordinate anchors the actual serve and the pose.
  Y.serveLane3D=p=>{
    const z=finite(p.z),side=Math.sign(z)||p.dir;
    return side*clamp(side*(z-p.dir*.32),.055,WIDTH);
  };
  class Match3D extends Y.Match {
    constructor(opt) {
      super({ ...opt, courtMode: '3d' });
      this.courtMode = '3d';
    }
    serviceSide(p) { return (this.score[this.server] % 2 ? -1 : 1) * p.dir; }
    resetPoint(first) {
      super.resetPoint(first);
      this.courtMode = '3d';
      const lane = this.serviceSide(this.players[this.server]);
      for (const p of this.players) {
        p.z = (p.idx === this.server ? lane : -lane) * 1.05;
        p.vz = 0; p.aim3D = null; p.input3D = {move:0,strafe:0}; p.hitPose3D = null; p.scissorAt3D=null; p.dash3D = null; p.shotQueue3D = null;
      }
      this.shuttle.space3D = true; this.shuttle.z = this.players[this.server].z; this.shuttle.vz = 0;
      this._ctl3D = null;
      this.placeHeld();
    }
    placeHeld() { super.placeHeld(); this.shuttle.z=Y.serveLane3D(this.players[this.server]); this.shuttle.vz = 0; }
    emit(e) {
      if(e.type==='jump')this.players[e.p].scissorAt3D=null;
      if(e.type==='hit'&&e.shot==='smash'&&!e.device&&!e.feed&&!e.serve)
        e.jumpPower3D=jumpPower(this.players[e.p],this.shuttle,e.q);
      if (e.z == null) e.z = finite(e.p != null ? this.players?.[e.p]?.z : this.shuttle?.z);
      if (e.type === 'hit') {
        const ball=e.dirty?e:this.shuttle;
        e.z=finite(ball.z);e.vz=finite(ball.vz);
        e.vx=finite(e.vx,finite(ball.vx));e.vy=finite(e.vy,finite(ball.vy));
        e.speed=Math.hypot(e.vx,e.vy,e.vz);
        e.pace=e.dirty?1:Y.COURT3D.flightPace;
        e.displaySpeed=e.speed*(e.dirty?1:this.shuttleScale());
      }
      super.emit(e);
    }
    step(dt) {
      this._previous3D = { z: this.shuttle.z, players: this.players.map(p => p.z) };
      const ver = this.shuttle.ver, previousPrediction = this.pred;
      super.step(dt);
      const s = this.shuttle;
      if (s.live && !s.ctl) {
        s.speed = Math.hypot(s.vx, s.vy, s.vz);
        if ((s.ver !== ver && this.pred === previousPrediction) || this.pred?.landZ == null) this.rePred();
      }
      for (const p of this.players) {
        if (!(p.buff.jawBind>0) && p.cnt.cloud && s.live && p.cnt.cloud.tz==null) p.z = lerp(p.z, finite(this.pred?.landZ, s.z), Math.min(1, dt * 3));
      }
    }
    updatePlayer(p, dt) {
      const inp = this.inputs[p.idx], x = p.x, z = finite(p.z), oldVz = finite(p.vz), oldMotion=p.motion||{};
      p.input3D = Y.courtDirection(inp);
      if(p.shotQueue3D && p.shotQueue3D.until < this.time){
        this.cupRules?.miss(p);
        p.shotQueue3D=null;this.spend(p,C.SWING_MISS_COST*this.costMul(p,true));p.cooldown=Math.max(p.cooldown,C.SW_MISS_RECOVER);
        this.emit({type:'whiff',p:p.idx,label:'挥空 · 准备过早，收拍后再试'});
      }
      const d = p.input3D, M0=this.mods(p), vig=this.vigor(p,M0);
      let lateral=d.strafe*M0.sideMove;
      if (p.land > 0) lateral *= 1-.4*clamp(p.land/(.08*p.st.land),0,1);
      const locked = M0.fix || p.buff.prone > 0 || p.cnt.vine || ['over','point'].includes(this.phase) || this.serveMovementLocked(p);
      if(locked)lateral=0;
      const ice=this.iceAt(p),grip=ice?(Math.abs(lateral)<.05||lateral*oldVz<0?.14:.32):1;
      const accel=grip*(p.onGround?(lateral?C.ACCEL*(lateral*oldVz<-.4?1.12:1):C.DECEL):C.AIR_ACCEL)*p.st.accel*M0.accel*(.6+.4*vig)*Y.courtPlant(p,oldVz,lateral,ice);
      const slow=p.slow>0?1-.4*clamp(p.slow/.22,0,1):1;
      p.vz=locked?0:oldVz+clamp(lateral*this.maxSpeed(p,M0)*Y.courtMoveScale(p,d)*slow-oldVz,-accel*dt,accel*dt);
      const geometryMoving=!!this.entOf('geoDash',p.idx),move=inp.move;inp.move=d.move;
      super.updatePlayer(p,dt);inp.move=move;
      const M=this.mods(p),lock=M.fix||p.buff.prone>0||p.cnt.vine||this.serveMovementLocked(p);
      if(lock)p.vz=0;
      if(p.dash3D?.t>0&&!lock){p.vz=p.dash3D.v;if(p.dash3D.x!=null){p.x+=(p.dash3D.x-p.vx)*dt;p.vx=p.dash3D.x;p.x=p.side*clamp(p.side*p.x,C.X_NEAR,C.X_FAR);}p.dash3D.t-=dt;}
      const nextZ = finite(p.z,z) + (geometryMoving || this.entOf('geoDash',p.idx) || p.cnt.circus?.trapeze ? 0 : p.vz * dt);
      if (Y.isPowerServer(this, p.idx)) {
        const side = this.serviceSide(p);
        p.z = side * clamp(side * nextZ, .12, WIDTH);
        if (p.z !== nextZ) p.vz = 0;
      } else {
        p.z = clamp(nextZ, -LIMIT, LIMIT);
        if (Math.abs(p.z) === LIMIT) p.vz = 0;
      }
      const sw=p.swing,step=sw?.strike3D?.step;
      if(step&&this.phase==='rally'&&p.onGround&&!lock&&!M.noSwing){
        const progress=t=>{const u=clamp((t-step.start)/Math.max(C.DT,sw.strike3D.t-step.start),0,1);return u*u*(3-2*u);};
        const du=progress(sw.t)-progress(sw.t-(sw.stepDt??dt));
        p.x=p.side*clamp((p.x+step.dx*du)*p.side,C.X_NEAR,C.X_FAR);
        p.z=clamp(p.z+step.dz*du,-LIMIT,LIMIT);
      }
      const dx = p.x - x, dz = p.z - z;
      // Sample after both axes have been clipped to the court. A blink is not
      // distance covered by footsteps, and pushing against a line is stationary.
      const phase=Y.courtStepPhase(dx,dz,dt,p.dir);
      if (phase) this.advanceFootsteps(p, phase, Math.hypot(dx,dz)/dt);
      p.motion.lateral=lerp(oldMotion.lateral||0,p.vz*p.dir,1-Math.exp(-26*dt));
      p.motion.bank=lerp(oldMotion.bank||0,clamp((p.vz-oldVz)/(C.ACCEL*dt),-1,1),1-Math.exp(-22*dt));
      if(p.onGround&&!p.motion.land)p.scissorAt3D=null;
      if(Math.abs(p.vz)>.6)p.still=0;
    }
    runCost(p,dt) {
      if(this.phase!=='rally'||!p.onGround){p.peakV=0;p.runHeading=null;return;}
      const speed=Math.hypot(p.vx,p.vz||0),mul=this.costMul(p,true);
      if(speed>C.STAM_JOG)this.spend(p,(speed-C.STAM_JOG)*C.STAM_RUN*dt*mul,false);
      if(speed>.6){
        const heading=[p.vx/speed,(p.vz||0)/speed],old=p.runHeading;
        if(old&&old[0]*heading[0]+old[1]*heading[1]<-.15&&p.peakV>2.2){
          this.turnStep(p,Math.sign(p.vx)||p.dir,mul);p.peakV=0;
        }
        // Preserve the loaded direction while decelerating, until direction changes.
        if(!old||speed>1.8||old[0]*heading[0]+old[1]*heading[1]<0)p.runHeading=heading;
      }
      p.peakV=Math.max(p.peakV*Math.exp(-dt*1.5),speed);
    }
    handlePress(p, pr) {
      if (this.phase === 'serve' && p.idx === this.server && !this.serving && !Y.isPowerServer(this, p.idx) && Y.SERVE_STROKES.includes(pr.btn)) {
        super.handlePress(p, pr);
        if (this.serving) this.serving.strokeAim = Y.cleanSkillAim(pr.strokeAim);
        return;
      }
      // Smash is a single mobile action: jump first, keep the stroke in a short
      // anticipation buffer until the shuttle enters reach. Other strokes use it too.
      if (['clear', 'drop', 'smash'].includes(pr.btn) && this.phase === 'rally' && !pr.ready3D && !this.shuttle.ctl) {
        if(this.skSwingBlocked(p,pr.btn,this.mods(p)))return;
        if(p.swing||p.cooldown>0)return super.handlePress(p,pr);
        if(!p.shotQueue3D && this.jawInReach(p) && (!this.shuttle.live || this.shuttle.lastHitter===p.idx ||
          Math.hypot(this.shuttle.x-p.x,this.shuttle.y-p.y-C.SHOULDER,this.shuttle.z-p.z)>1.35))
          return super.handlePress(p,{...pr,ready3D:true});
        // During anticipation a swipe can correct placement; a different
        // stroke can replace the call once, before the racket commits.
        const queue=p.shotQueue3D;
        if(queue){
          if(queue.btn!==pr.btn){
            if(queue.changed)return;
            if(pr.btn==='smash'&&!queue.powerPaid){
              this.spend(p,(C.SWING_POWER_COST-C.SWING_COST)*this.costMul(p,true));
              queue.powerPaid=true;
            }
            queue.btn=pr.btn;queue.changed=true;delete queue.leap;delete queue.scanAt;
          }
          if(pr.strokeAim)queue.strokeAim=Y.cleanSkillAim(pr.strokeAim);
          return;
        }
        this.spend(p,(pr.btn==='smash'?C.SWING_POWER_COST:C.SWING_COST)*this.costMul(p,true));
        p.shotQueue3D = { btn:pr.btn, lead:pr.lead, strokeAim:Y.cleanSkillAim(pr.strokeAim), powerPaid:pr.btn==='smash', paid3D:true, ready3D: true, until: this.time + Y.COURT3D.shotBuffer };
        return;
      }
      super.handlePress(p, pr);
    }
    beginSwing(p, ...args) {
      const old = p.swing;
      super.beginSwing(p, ...args);
      if (!old && p.swing && this.phase === 'rally' && this.shuttle.live && !this.shuttle.ctl) {
        const queued=p.shotQueue3D;
        p.swing.strike3D = queued?.strike3D ?? prepareStrike(this, p, p.swing);
        if(queued){
          const plan=p.swing.strike3D;
          plan.prep=Y.courtPrepWeight(queued.until-this.time);
          plan.receive=true;
          if(plan.step)this.spend(p,(1.0+2.8*plan.step.length)*this.costMul(p,true));
        }
      }
    }
    checkContact(p, dt, previous, flightTime = dt) {
      const s = this.shuttle;
      if (p.shotQueue3D) {
        const q = p.shotQueue3D;
        if (q.until < this.time || this.phase !== 'rally') p.shotQueue3D = null;
        else if (!p.swing && p.cooldown <= 0 && (s.lastHitter !== p.idx || s.selfToss === p.idx)) {
          if(q.btn==='smash'&&s.y>=2.55&&this.incomingTo(p)){
            if(q.leap?.ver!==s.ver)delete q.leap;
            if(!q.leap&&this.time>=(q.scanAt||0)){
              q.leap=jumpOpportunity(this,p,q.until);
              q.scanAt=this.time+.05;
            }
            if(q.leap){
              if(p.onGround&&!q.jumped&&this.time>=q.leap.takeoff){
                super.handlePress(p,{btn:'jump'});q.jumped=!p.onGround;
                if(!q.jumped)delete q.leap;
              }
              if(q.leap&&this.time+C.SW_SWEET-(q.lead||0)<q.leap.contact)return;
            }
          }
          const lead = C.SW_SWEET * this.shuttleScale();
          const forecast = {x:s.x+s.vx*lead, y:s.y+s.vy*lead-C.G*lead*lead*.5, z:s.z+s.vz*lead};
          const gap = Math.min(this.ringError(p,s), this.ringError(p,forecast));
          const radius=Y.courtReceiveRadius(this,p), maxRange=radius+.98;
          if(gap>=this.reachFor(p)+.6 && Math.min(Math.hypot(s.x-p.x,s.z-p.z),Math.hypot(forecast.x-p.x,forecast.z-p.z))>maxRange)return;
          q.strike3D = prepareStrike(this, p, { btn: q.btn, t: clamp(q.lead || 0, 0, .08) }, true);
          // For a last-moment tap beside the shoulder, still play the attempted
          // stroke. The swept string test decides whether it actually connects.
          const passing = (forecast.x - p.x) * p.dir <= .12 && onStrikeSide(this, p, s) &&
            this.ringError(p, s) <= this.reachFor(p) + .22;
          const inNow=onStrikeSide(this,p,s)&&legalHeight(s.y-p.y)&&Math.hypot(s.x-p.x,s.z-p.z)<=radius;
          if(!q.strike3D && !passing && !inNow)return;
          // Late finger input on a dropping cork gets the first active frame.
          if(inNow && (!q.strike3D || s.vy<0 && s.y+s.vy*.07*this.shuttleScale()<.18)){
            q.lead=C.SW_W0;q.strike3D={emergency:true,t:C.SW_W0,x:(s.x-p.x)*p.dir,y:s.y-p.y,z:(s.z-p.z)*p.dir,dx:3.2,dy:3.8,dz:0};
          }
          super.handlePress(p, q);
          p.shotQueue3D = null;
        }
      }
      if (!previous) return super.checkContact(p, dt, null, flightTime);
      // Parent contact logic dispatches to the spatial swept test below.
      previous.z ??= this._previous3D?.z ?? s.z;
      previous.players.forEach((v, i) => { v.z = this.cloneHitting?.o===i ? this.cloneHitting.z : this._previous3D?.players[i] ?? this.players[i].z; });
      return super.checkContact(p, dt, previous, flightTime);
    }
    ringError(p, s) {
      if(p.cnt?.school?.visit?.phase==='visit')return Math.abs(Math.hypot(s.x-p.x,s.y-p.y-C.SHOULDER,finite(s.z)-finite(p.z))-C.ARM);
      const dx = (s.x-p.x)*p.dir, dy = s.y-p.y-C.SHOULDER, dz = finite(s.z)-finite(p.z);
      return Math.abs(Math.hypot(dx,dy,dz)-C.ARM) + Math.max(0, -dx-.5)*.7;
    }
    checkSweptContact(p, dt, prev, flightTime) {
      const sw = p.swing, s = this.shuttle, reach = this.reachFor(p), old = prev.players[p.idx];
      const swingDt = sw.stepDt ?? dt, start = sw.t-swingDt;
      const plan = sw.strike3D;
      if (plan && flightTime > 0 && swingDt > 0) {
        // Relative motion is linear within this 1/120 s step. Closest approach
        // catches a smash crossing the entire string bed between two frames.
        const lo = Math.max(0, (Math.max(C.SW_W0, plan.t-strikeHalfWindow)-(sw.cupEarly||0)-start)/swingDt);
        const hi = Math.min(1, flightTime/dt, (Math.min(C.SW_W1, plan.t+strikeHalfWindow)-start)/swingDt);
        if (lo <= hi) {
          const head = Y.courtRacketAt({...old,dir:p.dir},plan,start);
          const end = Y.courtRacketAt(p,plan,sw.t);
          const delta = [s.x-prev.x, s.y-prev.y, s.z-prev.z];
          const offset = [prev.x-head[0],prev.y-head[1],prev.z-head[2]];
          const relative = delta.map((v,i) => v*dt/flightTime - (end[i]-head[i]));
          const rr = relative.reduce((n,v) => n+v*v,0);
          const closest = -relative.reduce((n,v,i) => n+v*offset[i],0)/Math.max(1e-12,rr);
          const u = clamp(closest,lo,hi), f = u*dt/flightTime;
          const error = Math.hypot(...relative.map((v,i) => offset[i]+u*v));
          const stretch=p.idx===0&&this.cupRules?this.cupRules.extension():0;
          const radius = stringRadius(reach-stretch)+stretch;
          const ball = {x:prev.x+delta[0]*f,y:prev.y+delta[1]*f,z:prev.z+delta[2]*f};
          if (error < radius && this.contactAllowed(p,ball) && ball.y > C.SHUTTLE_R &&
              (closest <= hi || error < .085 || hi < 1)) {
            const pose = { x:p.x,y:p.y,z:p.z,onGround:p.onGround }, time = sw.t;
            p.x=lerp(old.x,p.x,u); p.y=lerp(old.y,p.y,u); p.z=lerp(old.z,p.z,u); p.onGround=p.y<=0;
            sw.t=start+u*swingDt; Object.assign(s,ball);
            s.vx=lerp(prev.vx??s.vx,s.vx,f); s.vy=lerp(prev.vy??s.vy,s.vy,f); s.vz=lerp(prev.vz??s.vz,s.vz,f);
            s.speed=Math.hypot(s.vx,s.vy,s.vz);
            this.doHit(p,sw,error,radius); Object.assign(p,pose); sw.t=time;
            return true;
          }
        }
        // Give the planned string contact priority. Cylinder forgiveness
        // catches the trailing edge only after a clean sweet spot has passed.
        const graceTime=plan.emergency?plan.t:plan.t+.018;
        if(plan.receive && start<=graceTime && sw.t>=graceTime && !this.mods(p).noSwing){
          const u=clamp((graceTime-start)/swingDt,0,Math.min(1,flightTime/dt)),f=u*dt/flightTime;
          const ball={x:lerp(prev.x,s.x,f),y:lerp(prev.y,s.y,f),z:lerp(prev.z,s.z,f)};
          const px=lerp(old.x,p.x,u),py=lerp(old.y,p.y,u),pz=lerp(old.z,p.z,u);
          const stretch=p.idx===0&&this.cupRules?this.cupRules.extension():0;
          const radius=Y.courtReceiveRadius(this,p)+stretch*.45,d=Math.hypot(ball.x-px,ball.z-pz);
          if(this.contactAllowed(p,ball)&&legalHeight(ball.y-py)&&d<=radius){
            const time=sw.t;sw.t=start+u*swingDt;Object.assign(s,ball);
            if(stretch&&d>radius-stretch)sw.cupReach=true;
            this.doHit(p,sw,.24+.27*d/radius,1);sw.t=time;return true;
          }
        }
        if (sw.t > C.SW_W1 && !sw.judged) { sw.judged=true; this.judgeWhiff(p); }
        return false;
      }
      // Independent clone/skill swings can be armed without a manual preparation.
      const lo = Math.max(0,(C.SW_W0-start)/swingDt), hi = Math.min(1,flightTime/dt,(C.SW_W1-start)/swingDt);
      let best = null;
      if (hi >= lo) for (let j=0;j<=8;j++) {
        const u=lerp(lo,hi,j/8), f=clamp(u*dt/Math.max(1e-9,flightTime),0,1);
        const ball={x:lerp(prev.x,s.x,f),y:lerp(prev.y,s.y,f),z:lerp(prev.z,s.z,f)};
        if (!this.contactAllowed(p,ball) || ball.y <= C.SHUTTLE_R) continue;
        const pose={x:lerp(old.x,p.x,u),y:lerp(old.y,p.y,u),z:lerp(old.z,p.z,u),dir:p.dir,cnt:p.cnt};
        const e=this.ringError(pose,ball);
        if (!best || e<best.e) best={u,e,ball,pose};
      }
      if (best && best.e<reach && (best.e<.1 || best.e>sw.prevE+1e-4 || sw.t+swingDt>C.SW_W1)) {
        const pose={x:p.x,y:p.y,z:p.z,onGround:p.onGround}, time=sw.t;
        Object.assign(s,best.ball); Object.assign(p,best.pose); p.onGround=p.y<=0; sw.t=start+best.u*swingDt;
        this.doHit(p,sw,best.e,reach); Object.assign(p,pose); sw.t=time; return true;
      }
      sw.prevE=best?.e??99;
      if(sw.t>C.SW_W1 && !sw.judged){sw.judged=true;this.judgeWhiff(p);}
      return false;
    }
    shotTarget(p, type, isServe = false, aim) {
      return Y.courtShotTarget(p, type, finite(isServe?p.z:this.shuttle.z), this.halfOf(1-p.idx), this.inputs[p.idx], isServe, aim);
    }
    resolvePowerServe(p, type, depth, profile) {
      const { z } = this.shotTarget(p, type, true, { x: 0, y: 0 });
      return { type, ...Y.solveShot3D(this.shuttle, { x: p.dir * depth, z }, type, 1, this.physEnv(), profile?.angle3D) };
    }
    spatialShot(p, type, q, isServe, opt, gear, reason) {
      const s = this.shuttle, mod = this.mods(p), plan=p.swing?.strike3D;
      const ordinary=!isServe&&!opt?.device&&plan?.receive;
      const manual = !opt?.device && (isServe ? this.serving?.strokeAim : p.swing?.strokeAim);
      const aim = this.shotTarget(p,type,isServe,manual && typeof manual === 'object' ? manual : null);
      const soft = ['drop','slice','net','tumble','block','sserve'].includes(type);
      const attack = ['smash','halfsmash','kill'].includes(type);
      const miss = (1-q) * (gear?.err ?? 1) / (soft ? p.st.touch : p.st.control);
      const fatigue = isServe ? 0 : 1-this.vigor(p);
      const depthLoss = soft ? -.42*miss : (1.25*miss + fatigue*.85);
      const placementPower=isServe||opt?.device||attack||type==='drive'?1:Y.botanyPower(p);
      const depth = clamp((aim.x-depthLoss+Y.gauss(this.opt.random)*miss*.28)*placementPower, isServe?C.SHORT_LINE+.1:.45, this.halfOf(1-p.idx)-.08);
      const scramble=ordinary?clamp((plan.step?.length||0)+Math.hypot(p.vx,p.vz)/10+.35*(1-this.vigor(p)),0,1):0;
      const drift=scramble>.13?Y.gauss(this.opt.random)*miss*scramble*.72:0;
      const spread = aim.z + drift + (Math.abs(aim.strafe) >= .08 ? Y.gauss(this.opt.random)*miss*.23 : 0);
      const lane = isServe ? Math.sign(aim.z)*clamp(Math.abs(spread),.12,WIDTH-.12) : clamp(spread,-WIDTH-.38*scramble,WIDTH+.38*scramble);
      const extension=type==='smash'&&!isServe&&!opt?.device?jumpPower(p,s,q):0;
      const power = clamp(p.st.power * (.78+.22*q) * (1+.085*extension) * (1-fatigue*.18) * (gear?.spd ?? 1) *
        (isServe ? 1 : mod.shot * (type==='smash' ? mod.smash : type==='kill' ? mod.kill : 1)),.60,1.5);
      const velocity = Y.solveShot3D(s,{x:p.dir*depth,z:lane},type,power,this.physEnv());
      if(scramble>.13){
        const pace=1-.12*scramble*(.45+.55*miss);
        velocity.vx*=pace;velocity.vz*=pace;
        velocity.vy*=1-.045*scramble;
      }
      if (plan && !isServe && !opt?.device && q < .45) {
        // A rushed contact loses shuttle speed and opens/closes the face.
        // Apply this after solving so a mistimed low return can hit the tape.
        const strain=(.45-q)/.45, pace=1-.15*strain;
        const yaw=p.dir*Math.sign(p.swing.t-plan.t)*.09*strain;
        const vx=velocity.vx,vz=velocity.vz;
        velocity.vx=(vx*Math.cos(yaw)-vz*Math.sin(yaw))*pace;
        velocity.vz=(vx*Math.sin(yaw)+vz*Math.cos(yaw))*pace;
        velocity.vy=velocity.vy*pace-.7*strain;
      }
      return {type,reason,attack,...velocity,direction3D:aim,gtk:gear?.keys?.length ? gear.keys : null};
    }
    physEnv() { return Y.aero3D(super.physEnv()); }
    shuttleScale(dt) { return super.shuttleScale(dt) * Y.COURT3D.flightPace; }
    realT(tau) {
      if (!(tau>0)) return 0;
      const normal=Y.COURT3D.flightPace*Y.returnPace(this.shuttle);
      const edit=this.editRealT(tau,normal);if(edit!=null)return edit;
      const now=this.shuttleScale();
      if(this.shuttle.bun)return tau/now;
      const until=this.shuttle.rush>0?this.shuttle.rush:Math.max(0,this.slowT);
      return until>0 && tau>until*now ? until+(tau-until*now)/normal : tau/now;
    }
    afterHit(p,shot,q,ctx) {
      const s=this.shuttle;
      s.vz=finite(shot.vz,s.vz); s.space3D=true;
      super.afterHit(p,shot,q,ctx);
      if(ctx.device){this.rePred();return;}
      if(p.swing?.contact){p.swing.contact.z=s.z;p.swing.hand3D=(s.z-p.z)*p.dir<-.12?'backhand':'forehand';}
      p.aim3D=shot.direction3D?{x:shot.direction3D.x,z:shot.direction3D.z}:null;
      if(!ctx.device&&p.swing?.contact&&shot.type==='smash'&&!p.onGround)p.scissorAt3D=this.time;
      p.hitPose3D={x:s.x,y:s.y,z:s.z,t:this.time,hand:(s.z-p.z)*p.dir<-.12?-1:1,type:shot.type};
      this.rePred();
    }
    rePred(hidden) {
      const s=this.shuttle, ctl=s.ctl;
      if(ctl?.k==='botanyCup'||ctl?.k==='warp'||ctl?.miniId!=null){this.pred=null;return;}
      if(ctl?.k==='geoLine')return this.geometryPrediction();
      if(ctl?.k==='schoolRoll')return this.schoolPrediction();
      if(s.slam&&!s.crossedNet&&!s.netHit&&!ctl){
        const c=s.slam,p=this.players[c.o],path=Y.slamPath(s.x,s.y,s.vx,s.vy,{side:p.side,walls:this.wallsOf(c.o),boost:c.steam?1.25:1.18,floor:c.floor,env:this.physEnv()});
        this.pred={...path,landZ:s.z,pts:path.pts.map(q=>({...q,z:s.z,vz:0})),t0:this.time,hidden:hidden??false};return;
      }
      const src=ctl&&['freeze','warp'].includes(ctl.k)?{...s,vx:ctl.vx,vy:ctl.vy,vz:finite(ctl.vz,s.vz)}:s;
      this.pred={...Y.simulate3D(src,this.flightEnv()),t0:this.time+(ctl?.t||0),hidden:hidden??this.hintHidden()};
    }
    scorePoint(x) { super.scorePoint(x); this.shuttle.vz=0; this.landMark.z=this.shuttle.z; for(const p of this.players)p.shotQueue3D=null; }
    racketGap(p,x,y) { return Math.hypot(x-p.x-p.dir*.6,y-p.y-C.SHOULDER,this.shuttle.z-p.z); }
    addEnt(k,o,x,y,t,extra) {
      const p=this.players[o], s=this.shuttle;
      const offensive=['cone','packet','peel','quake','sign'].includes(k);
      let z=offensive?this.players[1-o]?.z:p?.z;
      if(['board','pane','moon','wind','appoint','mini'].includes(k))z=this._skillZ3D ?? (s.live && s.lastHitter!==o ? finite(this.pred?.landZ,s.z) : p?.z);
      if(k==='gate'&&extra?.pair)z=p?.aim3D?.z??-finite(p?.z);
      return super.addEnt(k,o,x,y,t,{z:clamp(finite(z),-WIDTH,WIDTH),...extra});
    }
    useSkill(p,slot=0,pr={}) {
      const id=p.kit?.act[slot], before=p.energy, x=p.x, z=p.z, old=this.eid;
      const d=Y.courtDirection(this.inputs[p.idx]);
      const manual=Math.hypot(d.move,d.strafe)>.12;
      const replayAim=['yipai','bianpai'].includes(id)&&typeof pr?.aim==='object'?Y.cleanSkillAim(pr.aim):null;const replayDepth=replayAim?(Math.abs(replayAim.x)>.27?replayAim.x:replayAim.y):null;
      const raw={x:d.strafe,y:replayDepth??d.move};
      const drag=Y.spatialSkillDrag(id);
      const castAim=drag?Y.spatialSkillAim(this,p,id,pr?.aim):null;
      this._skillAim3D=drag?(typeof castAim==='object'&&Math.hypot(castAim.x,castAim.y)>.08?castAim:null):manual||replayDepth?raw:null;
      this._skillZ3D=this._skillAim3D?clamp(p.z+this._skillAim3D.x*2.6,-WIDTH,WIDTH):null;
      const baseAim=manual?Y.cleanSkillAim({x:raw.y,y:['weichui','bianpai','yipai'].includes(id)?raw.y*.55:.3}):0;
      if(Y.SKILLS[id]?.portraitSkill){this._skillZ3D=this._skillAim3D=null;return super.useSkill(p,slot,{...pr,aim:castAim});}
      const result=super.useSkill(p,slot,{...pr,aim:drag?castAim:baseAim});
      if(result || before!==p.energy || this.eid!==old) {
        const mobility=['jindou','shihua'];
        if(mobility.includes(id)) {
          const target=manual?this._skillZ3D:(this.shuttle.live?finite(this.pred?.landZ,this.shuttle.z):p.z);
          if(Math.abs(p.x-x)>1.2)p.z=clamp(target,-LIMIT,LIMIT);
          else p.dash3D={v:clamp((target-p.z)*4,-6.8,6.8),t:.38};
        }
        if(id==='yuyue'){
          const dx=manual?d.move*p.dir:(this.pred?.landX??this.shuttle.x)-x;
          const dz=manual?d.strafe:(this.pred?.landZ??this.shuttle.z)-z,n=Math.hypot(dx,dz);
          p.cnt.diveAxis={x:n?dx/n:p.dir,z:n?dz/n:0};p.dash3D=null;
        }
        p.castPose3D={id,t:this.time};this.emit({type:'spatialSkill',p:p.idx,id,x:p.x,y:p.y,z:p.z});
      }
      this._skillZ3D=null; this._skillAim3D=null; return result;
    }
    skillTarget(p,id,v) {
      const at=super.skillTarget(p,id,v),raw=this._skillAim3D;
      const other=this.players[1-p.idx],s=this.shuttle,incoming=s.live&&s.lastHitter!==p.idx;
      if(id==='shuangji')return {...at,z:clamp((other.z||0)+(raw?.x||0)*2.5,-WIDTH+at.width,WIDTH-at.width)};
      if(id==='biaozhi')return {...at,z:clamp((other.z||0)+(raw?.x||0)*2.5,-WIDTH,WIDTH)};
      const lane=clamp(raw?(p.z||0)+raw.x*2.6:p.z||0,-WIDTH,WIDTH);
      if(id==='jibei')return {...at,z:lane};
      if(id==='yueqiu'||id==='haomao')return {...at,z:raw?lane:clamp(incoming?(this.pred?.landZ??s.z??p.z):p.z,-WIDTH,WIDTH)};
      if(id==='yueliang'&&!raw)return {...at,z:at.z??lane};
      if(raw)return {
        x:p.side*clamp(p.side*p.x-raw.y*3.5,.65,this.halfOf(p.idx)-.35),
        y:clamp(p.y+(id==='yueliang'?2.45:1.65),.85,4.2),z:lane
      };
      if(incoming&&!this.pred?.hidden){
        const boards=id==='fanshe'?this.geometryBoards(p):[];
        const q=this.pred?.pts?.find(q=>q.t>this.time-(this.pred.t0||0)+.25&&q.x*p.side>.6&&q.y>.8&&q.y<3.8&&
          !boards.some(e=>Math.hypot(q.x-e.x,q.y-e.y,q.z-e.z)<.9));
        if(q)return {x:q.x,y:q.y,z:clamp(q.z,-WIDTH,WIDTH)};
      }
      return {...at,z:lane};
    }
    skControl(dt) {
      const s=this.shuttle,c=s.ctl;
      if(!c)return;
      if(c.k==='geoLine'||c.k==='botanyCup'||c.k==='warp'||c.k==='vineBow'||c.k==='orbit')return super.skControl(dt);
      if(this._ctl3D!==c){this._ctl3D=c;c.z0=s.z;c.vz=finite(c.vz,s.vz);if(c.k==='relay'){const cl=this.entOf('clone',c.o);c.toZ??=c.to==='clone'?finite(cl?.z):finite(this.players[c.o]?.z);}if(c.k==='wok')c.toZ??=finite(this.players[c.o]?.z);}
      const p=this.players[c.o];
      super.skControl(dt);
      if(s.ctl===c){
        if(['cradle','tether'].includes(c.k)&&p)s.z=lerp(s.z,p.z,Math.min(1,dt*9));
        else if(c.k==='rewind'&&c.path?.[c.i])s.z=c.path[c.i][4]??c.z0;
        else if(c.k==='relay'||c.k==='wok')s.z=lerp(c.z0,c.toZ,clamp(c.f/c.T,0,1));
        else if(c.k==='warp')s.z=c.z??c.z0;
        s.vz=c.k==='relay'?(c.toZ-c.z0)/c.T:0;
        if(c.k==='relay')s.speed=Math.hypot(s.vx,s.vy,s.vz);
      }else if(!s.ctl){if(['freeze','warp'].includes(c.k))s.vz=finite(c.vz);else if(['relay','wok','cradle','yoyo'].includes(c.k)){if(c.toZ!=null)s.z=c.toZ;s.vz=0;}this.rePred();}
    }
    skShuttle(previous,r) {
      // Local devices occupy lanes. Keep non-contact entities available to the
      // original skill code (paired portals, counters and return chains).
      return super.skShuttle(previous,r);
    }
  }
  Y.Match3D=Match3D;
  Y.createMatch=opt=>new (opt?.courtMode==='3d'?Y.Match3D:Y.Match)(opt);
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
