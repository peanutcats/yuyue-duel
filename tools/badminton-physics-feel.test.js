'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('./shared-game');
const { loadGame } = require('./wechat-test-harness');
const createAudio = require('../minigame/src/audio');
const { C } = Y;

function steady(fn) {
  const saved = Math.random;
  Math.random = () => 0.25; // cos(2*pi*0.25) === 0 -> deterministic zero noise
  try { return fn(); } finally { Math.random = saved; }
}

function solveAndTrace({ side = 0, x = 4.8, y = 2.4, air = false, btn = 'clear', mod = 0, q = 1, oppX = 3.5 } = {}) {
  const m = new Y.Match();
  const p = m.players[side];
  m.phase = 'rally';
  p.x = p.side * x;
  p.y = air ? Math.max(0.25, y - 2.1) : 0;
  p.onGround = !air;
  m.players[1 - side].x = -p.side * oppX;
  m.inputs[side].move = mod;
  Object.assign(m.shuttle, { x: p.side * x, y, live: true, held: false, lastHitter: 1 - side, crossedNet: true });
  const shot = m.resolveShot(p, btn, q, false);
  const sim = Y.simulate(m.shuttle.x, m.shuttle.y, shot.vx, shot.vy, 8, true, false, m.physEnv());
  let apexPt = sim.pts[0];
  for (const pt of sim.pts) if (pt.y > apexPt.y) apexPt = pt;
  const last = sim.pts.at(-1);
  const netPt = sim.pts.find(pt => pt.x * p.dir >= 0) || last;
  const v0 = Math.hypot(shot.vx, shot.vy);
  const vx0 = shot.vx * p.dir;
  const ang0 = Math.atan2(shot.vy, vx0) * 180 / Math.PI;
  const vNet = Math.hypot(netPt.vx, netPt.vy);
  const vApex = Math.hypot(apexPt.vx, apexPt.vy);
  const vEnd = Math.hypot(last.vx, last.vy);
  const landDepth = sim.landX * p.dir;
  const apexFrac = (apexPt.x - m.shuttle.x) * p.dir / ((sim.landX - m.shuttle.x) * p.dir || 1);
  const landAngle = Math.atan2(last.vy, Math.abs(last.vx)) * 180 / Math.PI;
  return { m, p, shot, sim, v0, vx0, ang0, vNet, vApex, vEnd, landDepth, apex: sim.apex, apexFrac, landAngle };
}

test('a high clear stays in view, brakes under drag and drops steeply into the rear court', () => steady(() => {
  // Real feather shuttlecock terminal velocity ~6.7 m/s (drag length ~4.6 m).
  const vTerminal = Math.sqrt(C.G / C.DRAG);
  assert.ok(vTerminal > 6.4 && vTerminal < 7.1, `terminal velocity ${vTerminal}`);

  for (const side of [0, 1]) {
    const deep = solveAndTrace({ side, x: 5.2, y: 2.4, btn: 'clear', mod: 0, q: 1 });
    assert.equal(deep.shot.type, 'clear');
    assert.equal(deep.sim.netHit, false);
    assert.ok(deep.landDepth >= 5.95 && deep.landDepth <= C.HALF, `landDepth=${deep.landDepth}`);
    assert.ok(deep.apex >= 4.5 && deep.apex < 4.96, `high clear apex=${deep.apex}`);
    assert.ok(deep.sim.t >= 1.6 && deep.sim.t <= 1.9, `time to reposition=${deep.sim.t}`);
    assert.ok(deep.apexFrac >= 0.60, `前宽后窄 apexFrac=${deep.apexFrac}`);
    assert.ok(deep.landAngle <= -74, `steep drop landAngle=${deep.landAngle}`);
    assert.ok(deep.v0 >= 34 && deep.v0 <= 42, `fast initial climb v0=${deep.v0}`);
    assert.ok(deep.vApex < deep.v0 * 0.20, `rapid mid-air deceleration vApex=${deep.vApex} vs v0=${deep.v0}`);
    assert.ok(Math.abs(deep.vEnd - vTerminal) < 0.55, `lands near terminal velocity vEnd=${deep.vEnd}`);

    // Mid-court clear also preserves realistic Tartaglia curve and baseline depth.
    const mid = solveAndTrace({ side, x: 3.5, y: 2.4, btn: 'clear', mod: 0, q: 1 });
    assert.equal(mid.shot.type, 'clear');
    assert.equal(mid.sim.netHit, false);
    assert.ok(mid.landDepth >= 5.95 && mid.landDepth <= C.HALF);
    assert.ok(mid.apexFrac >= 0.58 && mid.landAngle <= -74);
    assert.ok(mid.ang0 > deep.ang0 && mid.v0 < deep.v0 && Math.abs(mid.apex-deep.apex)<.15);
  }
}));

test('flat clear launches flatter with faster horizontal punch and brakes inside the baseline without going out', () => steady(() => {
  for (const side of [0, 1]) for (const x of [3.5, 4.8, 5.5]) {
    const high = solveAndTrace({ side, x, y: 2.45, btn: 'clear', mod: 0, q: 1 });
    const flat = solveAndTrace({ side, x, y: 2.45, btn: 'clear', mod: 1, q: 1 });
    assert.equal(flat.shot.type, 'flatclear');
    assert.equal(flat.sim.netHit, false);
    assert.ok(flat.landDepth >= 6.0 && flat.landDepth <= C.HALF, `in bounds landDepth=${flat.landDepth}`);
    assert.ok(flat.ang0 < high.ang0 - 7 && flat.ang0 <= 22, `lower angle ${flat.ang0} vs ${high.ang0}`);
    assert.ok(flat.apex < high.apex - .8);
    assert.ok(flat.vx0 > high.vx0, `faster horizontal launch vx0=${flat.vx0} vs ${high.vx0}`);
    assert.ok(flat.vNet > high.vNet, `faster across net vNet=${flat.vNet} vs ${high.vNet}`);
    assert.ok(flat.sim.t < high.sim.t - .22, `faster arrival t=${flat.sim.t} vs ${high.sim.t}`);
    assert.ok(flat.sim.netY >= 3.0, `clears midcourt reach netY=${flat.sim.netY}`);
    assert.ok(flat.vEnd < flat.v0 * 0.25, `rapid drag braking vEnd=${flat.vEnd} vs v0=${flat.v0}`);
  }
}));

test('all other strokes stay legal and follow realistic badminton flight characteristics on both sides', () => steady(() => {
  const cases = [
    { name: 'lift', x: 1.2, y: 0.9, btn: 'clear', mod: 0, want: 'lift' },
    { name: 'push', x: 1.5, y: 1.3, btn: 'clear', mod: 1, want: 'push' },
    { name: 'drop', x: 4.8, y: 2.45, btn: 'drop', mod: 0, want: 'drop' },
    { name: 'slice', x: 4.8, y: 2.45, btn: 'drop', mod: 1, want: 'slice' },
    { name: 'net', x: 1.1, y: 1.0, btn: 'drop', mod: -1, want: 'net' },
    { name: 'tumble', x: 1.1, y: 1.4, btn: 'drop', mod: 0, want: 'tumble' },
    { name: 'block', x: 2.8, y: 1.2, btn: 'drop', mod: 0, want: 'block' },
    { name: 'drive', x: 2.8, y: 1.7, btn: 'smash', mod: 0, want: 'drive' },
    { name: 'halfsmash', x: 3.2, y: 2.2, btn: 'smash', mod: 0, want: 'halfsmash' },
    { name: 'smash', x: 3.5, y: 3.1, air: true, btn: 'smash', mod: 0, want: 'smash' },
    { name: 'kill', x: 1.1, y: 2.0, btn: 'smash', mod: 0, want: 'kill' },
  ];
  for (const side of [0, 1]) {
    const res = {};
    for (const c of cases) {
      const r = solveAndTrace({ side, ...c });
      assert.equal(r.shot.type, c.want, c.name);
      assert.equal(r.sim.netHit, false, c.name);
      assert.ok(r.landDepth > 0.3 && r.landDepth <= C.HALF, `${c.name} land=${r.landDepth}`);
      res[c.name] = r;
    }
    // Drop & slice stay low over the net instead of popping up like a lob.
    assert.ok(res.drop.apex <= 2.8 && res.drop.landDepth <= 1.8 && res.drop.landAngle <= -58);
    assert.ok(res.slice.apex <= 2.6 && res.slice.landDepth <= 2.3 && res.slice.v0 > res.drop.v0);
    assert.ok(res.lift.apexFrac >= 0.60 && res.lift.landAngle <= -78);
    assert.ok(res.lift.apex <= 4.96 && res.lift.landDepth >= 5.9);
    // Attack hierarchy: smash > halfsmash >= drive in launch velocity & downward press.
    assert.ok(res.smash.v0 >= 50 && res.smash.v0 > res.halfsmash.v0 * 1.35);
    assert.ok(res.drive.v0 >= 28 && res.drive.sim.netY <= 2.15);
    assert.ok(res.halfsmash.ang0 < 0 && res.smash.ang0 < res.halfsmash.ang0);
  }
}));

test('WeChat clears leave room overhead and stay below the top indicator across phone layouts', t => {
  const { app, YY } = loadGame();
  t.after(() => app.destroy());
  const views = [[568,320],[844,390],[932,430],[960,400],[1024,768]].map(([w,h])=>YY.geometry(w,h,true));
  const check = path => {
    assert.ok(!path.netHit && path.netY>C.NET_CLEAR);
    assert.ok(path.apex>3.6 && path.apex<=4.96);
    for (const v of views) assert.ok(v.gy-v.sc*path.apex>10, `top indicator on ${v.W}x${v.H}`);
  };
  for (const side of [0,1]) {
    const m=new YY.Match({random:()=>.25}), p=m.players[side], s=m.shuttle;
    const flight=shot=>YY.simulate(s.x,s.y,shot.vx,shot.vy,6,false,false);
    for (const x of [.65,3.5,5.2,6.5]) for (const y of [1.75,2.3,3.4]) {
      p.x=p.side*(x+.55);p.y=Math.max(0,y-2.25);p.onGround=!p.y;
      Object.assign(s,{x:p.side*x,y});
      const depths=[];
      for (const aim of [-1,0,1]) {
        p.swing={t:C.SW_SWEET,style:'clear',aim:{x:0,y:aim}};
        const path=flight(m.resolveShot(p,'clear',.92,false));
        check(path);depths.push(path.landX*p.dir);
      }
      assert.ok(depths[0]<depths[1] && depths[1]<depths[2] && depths[2]<=C.HALF);
    }
    p.swing=null;p.y=0;p.onGround=true;
    for (const x of [1.56,3,6.28]) {
      Object.assign(s,{x:p.side*x,y:.9});
      check(flight(m.resolveShot(p,'lserve',1,true)));
      check(flight(m.resolvePowerServe(p,'lserve',6.4)));
    }
    Object.assign(s,{x:p.side*.5,y:.65});
    const save=flight(m.resolveShot(p,'clear',1,false));
    check(save);
    assert.ok(Math.abs(save.landX)<5.5,'tight low lift sacrifices distance for net clearance');
  }
  for(const type of ['clear','lift']) for(const depth of [3,5.4,6.1]){
    const peaks=['low','mid','high'].map(setting=>{
      const f=YY.feedShot(type,depth,setting,'mid',null);
      const path=YY.simulate(f.x,f.y,f.vx,f.vy,6,false,false);
      assert.ok(!path.netHit && Math.abs(path.landX+depth)<.04);
      return path.apex;
    });
    assert.ok(peaks[0]<peaks[1] && peaks[1]<peaks[2] && peaks[2]<=4.96);
  }
});

test('at equal accuracy a rushed, tired or behind-the-shoulder clear cannot carry as far as a prepared one', () => {
  const m=new Y.Match({random:()=>.25}), p=m.players[0], s=m.shuttle;
  Object.assign(s,{x:-5.15,y:2.12});
  const play=(at, stamina=100, forward=.6)=>{
    p.x=s.x-forward;
    p.stamina=stamina;
    p.swing={style:'clear',t:at};
    const {vx,vy}=m.resolveShot(p,'clear',1,false);
    return {...Y.simulate(s.x,s.y,vx,vy,6,false,false),speed:Math.hypot(vx,vy)};
  };
  const full=play(C.SW_SWEET);
  for(const other of [play(C.SW_W0),play(C.SW_SWEET,10),play(C.SW_SWEET,100,-.55)]){
    assert.ok(!other.netHit && other.landX<full.landX-.25);
    assert.ok(other.speed<full.speed && other.apex<full.apex);
  }
});

test('the rear foot loads, hips open first and the racket accelerates up and forward into early and late clears', t => {
  const { app, YY }=loadGame();
  t.after(()=>app.destroy());
  for(const p of new YY.Match().players) {
    p.x=p.side*5.75;
    const shot=at=>{
      p.swing={style:'clear',dur:C.SW_DUR,contact:{t:at,x:p.x+p.dir*.6,y:2.12,force:.7}};
      const pose=time=>{p.swing.t=time;return YY.charPose(p,0);};
      const load=pose(at*.44),turn=pose(at*.72),hit=pose(at);
      assert.ok(load.H[0]<0 && load.H[1]<hit.H[1]-.09 && load.chestYaw<-.4);
      assert.ok(turn.hipYaw>turn.chestYaw && turn.chestYaw<0);
      assert.ok(hit.chestYaw>.3 && hit.H[0]>.08 && hit.footRoll[1]>.7);
      assert.ok(Math.abs(load.F1[0]-hit.F1[0])<.01 && hit.F1[1]===0);
      const [x,y]=YY.racketHead(hit), before=YY.racketHead(pose(at-.005));
      assert.ok(Math.hypot(x-.6,y-2.12)<1e-7);
      assert.ok(before[0]<x && before[1]<y,'racket is still rising at impact');
      const speed=Math.hypot(x-before[0],y-before[1])/.005;
      assert.ok(speed>15 && speed<55,'avoid squeezing the full windup into a late interception');
      const finish=pose(at+.065);
      assert.ok(finish.lean>hit.lean && finish.F2[0]>hit.F2[0]);
      return load;
    };
    const quick=shot(.045), full=shot(.11);
    assert.ok(full.H[1]<quick.H[1]-.04 && full.chestYaw<quick.chestYaw);
    shot(.18);
  }
});

test('a native clear meets the cork on the confirmed frame and lands at the predicted mark', t => {
  const { app, YY }=loadGame();
  t.after(()=>app.destroy());
  app.startLocal();
  const m=app.match,R=app.R;
  for (const p of m.players) {
    m.resetPoint(false);m.phase='rally';m.events=[];m.opt.random=()=>.25;
    p.x=p.side*5.75;R.mirror=!!p.idx;R.clearFx();
    const s=m.shuttle;
    Object.assign(s,{x:p.side*4.97,y:2.68,vx:p.side*2,vy:-5,speed:5.4,shot:'clear',
      live:true,held:false,lastHitter:1-p.idx,crossedNet:true});
    m.rePred();
    const draw=()=>{R.draw(m,{noHud:true},C.DT);return R.nativeMotion.actors[p.idx].pose;};
    s.hide=true;assert.ok(Math.abs(draw().chestYaw)<.1);
    s.hide=false;assert.ok(draw().chestYaw<-.4,'raises the racket before the button press');
    m.handlePress(p,{btn:'clear'});
    let pose;
    for(let i=0;i<26 && !p.swing.contact;i++){m.step(C.DT);pose=draw();}
    const hit=m.events.find(e=>e.type==='hit'),head=YY.racketHead(pose);
    assert.equal(hit.shot,'clear');
    assert.ok(Math.hypot(p.x+p.dir*head[0]-hit.x,p.y+head[1]-hit.y)<1e-7);
    assert.equal(p.swing.contact.force,hit.impactForce);
    assert.equal(m.hitstop,C.DT);
    const forecast=m.pred;
    R.hitFx(hit);
    for(let i=0;i<260 && m.phase==='rally';i++){
      m.step(C.DT);R.updateCam(m,C.DT,{});
      assert.ok(R.screenPoint(s.x,s.y).y>10);
    }
    assert.equal(m.phase,'point');
    assert.ok(Math.abs(m.landMark.x-forecast.landX)<1e-6 && m.landMark.inB);
  }
});

test('drive strokes deliver enhanced hitstop, visual punch, crisp swing mechanics, audio presence and haptics', t => {
  const h = loadGame();
  t.after(() => h.app.destroy());
  const { app, YY } = h;
  app.startLocal();
  const m = app.match, p = m.players[0], R = app.R;

  // Real forceful drive triggers crisp hitstop (<= 2 ticks) and high impactForce.
  m.phase = 'rally';
  p.x = -3.2; p.y = 0; p.onGround = true;
  Object.assign(m.shuttle, { x: -2.45, y: 1.7, vx: -14, vy: -0.5, speed: 14, live: true, held: false, lastHitter: 1, crossedNet: true, shot: 'drive' });
  p.swing = { t: C.SW_SWEET, btn: 'smash', kind: 'side', style: 'drive', dur: C.SW_DUR, hit: false, prevE: 99 };
  steady(() => m.doHit(p, p.swing, 0.02, C.REACH));
  const hit = m.events.findLast(e => e.type === 'hit');
  assert.equal(hit.shot, 'drive');
  assert.ok(hit.speed >= 28, `drive speed=${hit.speed}`);
  assert.ok(hit.impactForce >= 0.75, `drive impactForce=${hit.impactForce}`);
  assert.ok(m.hitstop > 0 && m.hitstop <= 2 * C.DT, `drive hitstop=${m.hitstop}`);

  // Visual impact feedback: cyan speed lines, shock cone, double ring, glow, shake & camera kick.
  R.clearFx();
  R.hitFx(hit);
  assert.ok(R.lines.length >= 1 && R.lines[0].color === '126,232,255');
  assert.ok(R.parts.some(q => q.type === 'cone' && q.size >= 0.22));
  assert.ok(R.parts.filter(q => q.type === 'ring').length >= 2);
  assert.ok(R.parts.some(q => q.type === 'glow'));
  assert.ok(R.shake >= 0.55 && R.cam.kick >= 0.45);
  assert.ok(R.flash > 0);

  // Haptics: ordinary drive stays medium; sweet-spot explosive drive elevates to heavy.
  assert.equal(YY.hitWeight({ shot: 'drive', q: 0.75, impactForce: 0.60 }), 'medium');
  assert.equal(YY.hitWeight({ shot: 'drive', q: 0.95, impactForce: 0.85 }), 'heavy');

  // Character drive clip has committed power while preserving exact contact alignment.
  assert.ok(YY.MOTION_CLIPS.drive.power >= 0.85);
  const pose = YY.charPose(p, 0, {});
  const head = YY.racketHead(pose);
  assert.ok(Math.hypot(p.x + p.dir * head[0] - hit.x, p.y + head[1] - hit.y) < 1e-6);

  // Native WeChat audio: drive plays dedicated drive clip with stronger presence than ordinary clear.
  let now = 1000;
  const plays = [];
  const wx = {
    setInnerAudioOption() {},
    createInnerAudioContext() {
      const ctx = { volume: 0, onEnded() {}, onError() {}, play() { plays.push({ name: this.src, vol: this.volume }); }, stop() {}, destroy() {}, seek() {} };
      return ctx;
    },
  };
  const A = createAudio(wx, { now: () => now });
  A.hit(0.75, false, { shot: 'clear', impactForce: 0.55 });
  const clearVol = plays.at(-1).vol;
  now += 700; A.update();
  A.hit(0.75, false, { shot: 'drive', impactForce: 0.55 });
  const driveVol = plays.at(-1).vol;
  assert.ok(plays.at(-1).name.includes('drive'));
  assert.ok(driveVol > clearVol, `driveVol ${driveVol} > clearVol ${clearVol}`);
  A.destroy();
});
