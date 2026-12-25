/* 羽跃对决 · 角色绘制：骨骼姿态（IK 腿 + 两段手臂）、分层着色、表情、发丝弹簧
 * 局部坐标：单位米，原点在脚底，+x 朝向球网，+y 向上（调用方负责 scale(f*k, -k)）。
 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, lerp } = YY;
  const D2R = Math.PI / 180;
  const RK_OFF = 0.49; // 手腕到拍面中心

  const LOOKS = [
    {
      name: '凌风', hair: 'spiky',
      shirt: '#ff4b55', shirt2: '#b9202e', panel: '#ffffff', trim: '#ffd23f',
      shorts: '#1c1f33', shorts2: '#0f111e', stripe: '#ff4b55',
      skin: '#f3c9a5', skin2: '#d9a37d', hairC: '#1d1418', hairHi: '#4a3238',
      band: '#ffffff', sock: '#ffffff', shoe: '#ffffff', sole: '#ff4b55',
      racket: '#ff3046', racket2: '#ffd23f', grip: '#222', wrist: '#ffd23f',
      outline: '#1a0f19', eye: '#2b1a12', num: '7',
    },
    {
      name: '沧澜', hair: 'ponytail',
      shirt: '#2f9bff', shirt2: '#1557b8', panel: '#0d1b3d', trim: '#7dfcff',
      shorts: '#f4f6fb', shorts2: '#c9cfdd', stripe: '#2f9bff',
      skin: '#eebd96', skin2: '#cf9670', hairC: '#151c3a', hairHi: '#3b4a85',
      band: '#ffd23f', sock: '#ffffff', shoe: '#1b2140', sole: '#7dfcff',
      racket: '#19d3ff', racket2: '#ffffff', grip: '#f4f4f4', wrist: '#ffffff',
      outline: '#0b0f22', eye: '#1b2550', num: '9',
    },
  ];
  YY.LOOKS = LOOKS;

  const smooth = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const mixPoint = (a, b, w) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w)];
  const mixAngle=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
  // 每一种球路共用发力顺序，但有独立的引拍、拍头滞后、随挥与步幅。
  // 角度均为局部坐标：0 朝网，90 朝上。肩→肘→腕→拍分别采样，不再把整条手臂当一根杆。
  const CLIPS = {
    clear:     { family: 'over', power: .88, contact: 82, follow: -60, turn: 1.02, lunge: 0 },
    flatclear: { family: 'over', power: .84, contact: 68, follow: -48, turn: .96, lunge: 0 },
    drop:      { family: 'over', power: .34, contact: 84, follow: 38, turn: .72, lunge: 0 },
    slice:     { family: 'over', power: .53, contact: 74, follow: -8, turn: .9, lunge: 0 },
    halfsmash: { family: 'over', power: .85, contact: 73, follow: -64, turn: 1, lunge: 0 },
    smash:     { family: 'over', power: 1, contact: 80, follow: -78, turn: 1.15, lunge: 0 },
    drive:     { family: 'side', power: .88, contact: 10, follow: -44, turn: .96, lunge: .24 },
    push:      { family: 'short', power: .4, contact: 15, follow: 5, turn: .25, lunge: .55 },
    kill:      { family: 'short', power: .85, contact: 28, follow: -28, turn: .4, lunge: .48 },
    net:       { family: 'short', power: .15, contact: -8, follow: 16, turn: .15, lunge: 1 },
    tumble:    { family: 'short', power: .18, contact: 4, follow: 20, turn: .2, lunge: .95 },
    block:     { family: 'short', power: .22, contact: -14, follow: 0, turn: .22, lunge: .7 },
    lift:      { family: 'under', power: .75, contact: -32, follow: 94, turn: .6, lunge: .85 },
    lserve:    { family: 'under', power: .65, contact: -32, follow: 72, turn: .65, lunge: .12 },
    sserve:    { family: 'short', power: .16, contact: -28, follow: 5, turn: .2, lunge: .08 },
  };
  YY.SWING_STYLES = Object.keys(CLIPS);
  YY.MOTION_CLIPS = CLIPS;
  function channel(keys, t) {
    if(t<=keys[0][0])return keys[0][1];
    const slope=i=>{
      if(i===0||i===keys.length-1)return 0;
      const a=(keys[i][1]-keys[i-1][1])/(keys[i][0]-keys[i-1][0]);
      const b=(keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0]);
      return a*b>0?2*a*b/(a+b):0;
    };
    for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
      const d=keys[i][0]-keys[i-1][0],u=(t-keys[i-1][0])/d,u2=u*u,u3=u2*u;
      return (2*u3-3*u2+1)*keys[i-1][1]+(u3-2*u2+u)*d*slope(i-1)+(-2*u3+3*u2)*keys[i][1]+(u3-u2)*d*slope(i);
    }
    return keys[keys.length-1][1];
  }
  YY.motionChannel = channel;
  // The cork is presented above the low racket. Both hands separate while
  // the racket makes one underhand arc, with a longer finish for deep serves.
  const serveFinish = { sserve:[.66,1.04,5], drive:[.83,1.19,14], lserve:[.76,1.46,32] };
  function serveStroke(p,sw) {
    const time=sw?.t||0, at=sw?.contact?.t??.1;
    const end=serveFinish[sw?.style]||serveFinish.sserve;
    const x=sw?.contact?(sw.contact.x-p.x)*p.dir:.42;
    const y=(sw?.contact?.y??.9)-p.y;
    const u=at>0 && time<=at ? time/at : 1+(time-at)/.085;
    const arc=(set,draw,hit,finish)=>channel([[0,set],[.42,draw],[1,hit],[2,finish]],u);
    return { target:[arc(.34,.14,x,end[0]),arc(.76,.67,y,end[1])],
      angle:arc(-46,-60,-12,end[2])*D2R, lock:1-smooth(.185,sw?.dur||.32,time) };
  }
  function motionFrame(p, identity, contactTime = C.SW_SWEET, armContactTime = contactTime, sideView = false, aim) {
    const sw = p.swing;
    if (!sw) return null;
    const style = CLIPS[sw.style] ? sw.style : sw.kind === 'under' ? 'lift' : sw.kind === 'side' ? 'drive' : 'clear';
    const c = CLIPS[style], over = c.family === 'over', under = c.family === 'under', side = c.family === 'side';
    // 收拍按球拍操控属性伸缩；有效判定窗口和引拍时间始终一致。
    const anchor=clamp(contactTime,C.DT,sw.dur-C.DT);
    const clear = sideView && style === 'clear';
    let t = sw.t <= anchor ? sw.t*(C.SW_SWEET/anchor) : C.SW_SWEET + (.3 - C.SW_SWEET) *
      clamp((sw.t-anchor)/Math.max(C.DT,sw.dur-anchor),0,1);
    if(clear) {
      // 提前按键多出的时间留给架拍。触点附近保持挥速，操控属性只拉伸后段收拍。
      if(sw.t<=anchor && anchor>C.SW_SWEET) t=sw.t-(anchor-C.SW_SWEET)*smooth(0,anchor,sw.t);
      if(sw.t>anchor) {
        const u=clamp((sw.t-anchor)/(sw.dur-anchor),0,1);
        t+=(sw.dur-anchor-(.3-C.SW_SWEET))*u*(1-u)**2;
      }
    }
    // The side-view arm can take a short interception while the torso keeps
    // its existing momentum, including when the resolved stroke changes.
    const wristAnchor=clamp(armContactTime,C.DT,sw.dur-C.DT);
    const armTime=wristAnchor===anchor?t:sw.t<=wristAnchor?sw.t*C.SW_SWEET/wristAnchor:
      C.SW_SWEET+(.3-C.SW_SWEET)*clamp((sw.t-wristAnchor)/Math.max(C.DT,sw.dur-wristAnchor),0,1);
    const weight = smooth(0, .032, t) * (1 - smooth(.205, .3, t));
    const hipDrive = smooth(.043, .103, t), chestDrive = smooth(.062, .125, t);
    const coil = smooth(0, .047, t), release = smooth(.072, .115, t);
    const ready = [-47, 35, 67];
    const backs = over ? [83+c.power*14,119+c.power*26,174+c.power*43] : under ? [-112,-68,-88] : side ? [-55,63,109]
      : style === 'kill' ? [42, 85, 108] : style === 'sserve' ? [-44, -63, -85] : [-18, -8, -32];
    const hit = [c.contact - (over ? 15 : 12), c.contact - 2, c.contact];
    // The elbow leads the wrist through impact, then folds while the racket
    // continues across the body. Keeping all three angles parallel looked rigid.
    const follow = over ? [c.follow + 24, c.follow + 44, c.follow - 9]
      : under ? [c.follow - 48, c.follow - 4, c.follow + 17]
      : [c.follow - 14, c.follow + 15, c.follow - 15];
    // 抢点只来得及做短引拍，不能把整段绕背动作挤进三四帧。
    const shortDraw=clear && wristAnchor<C.SW_SWEET && armTime<C.SW_SWEET;
    const arm = clear ? clearArm.map(keys => {
      const angle=channel(keys,armTime);
      return shortDraw ? lerp(channel(keys,C.SW_SWEET),angle,(wristAnchor/C.SW_SWEET)**1.5) : angle;
    }) :
      ready.map((v, i) => channel([[0, v], [.043 + i * .009, backs[i]], [.103 + i * .0035, hit[i]], [.168 + i * .014, follow[i]], [.3, v]], armTime));
    // 肩髋依次释放，拍头最后加速。负手先指球、再收肘帮助转体。
    const hipYaw = weight * c.turn * lerp(-.72, .5, hipDrive);
    const chestYaw = weight * c.turn * lerp(-1.06, .72, chestDrive);
    const lean = weight * (over ? lerp(-.22, .12 + c.power * .19, chestDrive) : under ? .06 : c.lunge * .2);
    const load = weight * (over ? .075 * (1 - hipDrive) - .018 * release : .025);
    const lunge = c.lunge * smooth(0, .085, t) * (1 - smooth(.16, .3, t));
    const off = over ? channel([[0,22],[.045,72],[.079,68],[.118,.5],[.16,-46],[.3,22]],t)
      : channel([[0,22],[.075,-100],[.17,-66],[.3,22]],t);
    const offBend = over ? channel([[0,.6],[.05,.2],[.1,.45],[.16,1.6],[.3,.6]],t) : .6 + .3 * weight;
    const personal=identity||YY.CharacterArt?.motionFor(p)||{coil:1,stance:1,follow:1,lean:0,wrist:0};
    const tier=sw.q==null?'normal':YY.hitTier(sw.q),after=sw.contact?smooth(sw.contact.t,sw.contact.t+.055,sw.t):0;
    const strain=tier==='strained'?after:0,perfect=tier==='perfect'?after:0;
    const frame = { tier, strain, perfect, identity:personal, style, family: c.family, overhead: over ? 1 : 0, power: c.power, t, weight, hipYaw, chestYaw, lean, load, lunge, off, offBend,
      hipX: weight * (over ? lerp(-.065, .11, hipDrive) : .1 * c.lunge), arm, armTime, scissor: chestDrive,
      shoulderLift:over?weight*smooth(.04,.104,t)*(1-smooth(.12,.19,t)):0,
      // 长随挥只属于重杀，疲劳延长普通挥拍不应变成杀球动作。
      smash: style === 'smash', face: style === 'slice' || style === 'tumble' ? .48 + .52 * Math.abs(Math.cos(t * 32)) : over ? channel([[0,1],[.055,.32],[.11,1],[.18,.45],[.3,1]],t) : 1 };
    frame.chestYaw*=personal.coil*(1+.12*perfect-.16*strain);
    frame.hipYaw*=personal.coil; frame.lean+=weight*(personal.lean+strain*.18-perfect*.035);
    frame.load+=weight*strain*.065;
    frame.lunge=(frame.lunge+strain*.28*weight)*personal.stance;
    frame.hipX+=weight*strain*.06;
    frame.off+=weight*(strain*-24+perfect*12+personal.wrist*30);
    frame.arm=frame.arm.map((v,i)=>v+weight*(personal.wrist*(i+1)*15+after*(tier==='strained'?-12:tier==='perfect'?8:0)*(i===2?personal.follow:0.4)));
    frame.clearStep = clear ? 1 : 0;
    if(clear) clearStroke(frame,p,anchor,sw.contact||aim);
    else if(sideView)sideStroke(frame,!p.onGround);
    if (sw.fromStyle && (sw.fromStyle !== style || sw.fromDur !== sw.dur) && sw.contact && sw.t < sw.contact.t + .065) {
      const from = motionFrame({ ...p, swing: { ...sw, style: sw.fromStyle, fromStyle: null, dur: sw.fromDur || sw.dur } }, identity,contactTime,armContactTime,sideView,aim);
      const blend = smooth(sw.contact.t, sw.contact.t + .065, sw.t);
      for (const key of ['weight','overhead','hipYaw','chestYaw','lean','load','lunge','off','offBend','hipX','scissor','shoulderLift','clearStep']) frame[key] = lerp(from[key],frame[key],blend);
      if(sideView)frame.pivot=lerp(from.pivot,frame.pivot,blend);
      frame.arm = from.arm.map((v,i) => lerp(v,frame.arm[i],blend));
    }
    return frame;
  }
  YY.motionFrame = motionFrame;
  // 保留供调试、旧调用方使用的总方向；最后一帧统一回到准备位。
  YY.swingAngle = p => { const m = motionFrame(p); return m ? lerp(m.arm[2], 45, smooth(.205, .3, m.t)) : null; };

  function ik(ax, ay, bx, by, l1, l2, bend) {
    let dx = bx - ax, dy = by - ay;
    let d = Math.max(1e-6, Math.hypot(dx, dy));
    const maxd = l1 + l2 - 1e-5;
    if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
    const a = Math.atan2(dy, dx), c = clamp((l1*l1 + d*d - l2*l2)/(2*l1*d), -1, 1);
    return [ax + Math.cos(a + Math.acos(c)*bend)*l1, ay + Math.sin(a + Math.acos(c)*bend)*l1];
  }
  const MOOD_LEAN = { sad: 0.28, happy: -0.06, cheer: -0.1, fist: 0.04, surprise: -0.16, shy: 0.16, think: 0.04, angry: 0.14, point: 0.05, tired: 0.34, wave: -0.04, smile: 0, talk: 0.02, rest: -0.02 };
  const MOOD_HEAD = { sad: 0.45, happy: -0.15, cheer: -0.22, fist: -0.05, surprise: -0.12, shy: 0.38, think: -0.28, angry: 0.12, point: -0.04, tired: 0.4, wave: -0.08, smile: -0.06, talk: 0, rest: -0.04 };
  YY.MOODS = Object.keys(MOOD_HEAD);

  // 支撑相脚底线性向后，摆动相抬膝前送；位移驱动步频，避免恒速“太空步”。
  function foot(phase, support) {
    const u = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    if(u<support)return [support*.5-u,0,smooth(.60,1,u/support)];
    const v=(u-support)/(1-support);
    // The swinging shoe meets the floor with the same velocity as the planted shoe.
    return [-support*.5+smooth(0,1,v)-(1-support)*v,Math.sin(Math.PI*v)**1.65,1-smooth(0,.4,v)];
  }
  // Sagittal-plane keyframes in metres. Angles run from the hip up the
  // spine, then from the shoulder along the hitting arm and racket.
  // Both courts sample the same load, extension, landing and get-up.
  const diveKeys = [
    // time   hipY pitch   lead ankle   rear ankle    upper fore shaft   free palm
    [0,       .84,   8,    .23, .01,   -.21, .02,     12,  62,  59,    .18, 1.02],
    [.065,    .65,  29,    .26, .01,   -.24, .03,    -44,  22,  42,    .36,  .78],
    [.16,     .57,  54,   -.26, .10,   -.60, .18,     -8,   8,   4,    .72,  .66],
    [.26,     .30,  76,   -.84, .30,   -.86, .54,     -7,  -4,  -5,    .68,  .16],
    [.36,     .17,  78,   -.90, .13,   -.86, .26,     -5,   4,  -8,    .53,  .045],
    [.42,     .18,  73,   -.89, .085,  -.82, .18,     -7,   5,  -8,    .50,  .045],
    [.54,     .34,  57,   -.52, .07,   -.66, .17,    -26,   0,   7,    .50,  .055],
    [.66,     .48,  40,    .22, .02,   -.54, .09,    -41,  11,  24,    .43,  .43],
    [.82,     .84,   8,    .23, .01,   -.21, .02,     12,  62,  59,    .18, 1.02],
  ];
  const diveTracks = diveKeys[0].slice(1).map((_, i) => diveKeys.map(row => [row[0], row[i+1]]));
  function diveRig(p) {
    const flight=p.buff?.dive, prone=p.buff?.prone;
    if (!(flight>0 || prone>0)) return null;
    const duration=YY.lingfengWind.diveTime, rise=p.cnt?.diveHit ? .20 : .68;
    const t=flight>0 ? Math.max(0,duration-flight) : .42+.40*(1-clamp(prone/rise,0,1));
    return sampleDive(t);
  }
  function sampleDive(t) {
    const [hipY,pitch,frontX,frontY,backX,backY,upper,fore,shaft,palmX,palmY]=diveTracks.map(track=>channel(track,t));
    const weight=smooth(0,.20,t)*(1-smooth(.58,.82,t));
    const lean=pitch*D2R, H=[0,hipY];
    const along=(a,length,angle)=>[a[0]+length*Math.cos(angle),a[1]+length*Math.sin(angle)];
    const spine=(length)=>along(H,length,Math.PI/2-lean);
    const S=spine(.50),N=spine(.59),hd=along(N,.17,Math.PI/2-lean*.72);
    const E=along(S,.29,upper*D2R),W=along(E,.27,fore*D2R),W2=[palmX,palmY];
    const F1=[frontX,frontY],F2=[backX,backY];
    const knee=f=>{const k=ik(...H,...f,.46,.46,1);k[1]=Math.max(.055,k[1]);return k;};
    const E2=ik(...S,...W2,.29,.28,-1);E2[1]=Math.max(.055,E2[1]);
    return {weight,turn:smooth(0,.20,t)*(1-smooth(.56,.82,t)),lean,Rk:shaft*D2R,
      H,H1:H,H2:H,S,S1:S,S2:S,N,hd,E,W,W2,E2,F1,F2,K1:knee(F1),K2:knee(F2),headR:along(W,.42,shaft*D2R)};
  }
  YY.diveRig=diveRig;YY.sampleDive=sampleDive;
  // A manually timed swing can coexist with the save. Keep the string bed on
  // its actual trajectory through contact, then hand the arm back to the dive.
  YY.diveArmWeight=sw=>sw ? 1-smooth(0,Math.min(.055,sw.contact?.t??.055),sw.t)*
    (1-smooth(Math.max(.16,sw.contact?.t||0),sw.dur,sw.t)) : 1;
  function applyDive2D(base,p,rig) {
    const dir=(p.cnt?.diveW||p.dir)*p.dir, arm=YY.diveArmWeight(p.swing);
    const weight=rig.weight, angle=dir>0?rig.Rk:Math.PI-rig.Rk;
    for(const key of ['H','H1','H2','K1','K2','F1','F2','S','S2','N','hd','W','E','E2','W2']){
      const u=weight*((key==='W'||key==='E')?arm:1);
      base[key]=mixPoint(base[key],[dir*rig[key][0],rig[key][1]],u);
    }
    base.lean=lerp(base.lean,dir*rig.lean,weight);
    base.ux=Math.sin(base.lean);base.uy=Math.cos(base.lean);
    base.Rk+=weight*arm*Math.atan2(Math.sin(angle-base.Rk),Math.cos(angle-base.Rk));
    base.diveWeight=weight;base.A=base.Rk;base.rs=lerp(base.rs,1,weight*arm);
    return base;
  }
  // 高远球先送肘，再伸前臂，拍头滞后从背后翻上来，穿过触点后才向下收拍。
  const clearArm = [
    [[0,94],[.044,129],[.088,25],[.122,76],[.19,-54],[.3,-47]],
    [[0,80],[.058,133],[.088,100],[.11,87],[.132,75],[.191,-23],[.3,35]],
    [[0,105],[.069,225],[.095,154],[.11,104],[.14,43],[.194,-73],[.3,67]],
  ];
  function clearStroke(f,p,at,aim) {
    const t=f.t, w=f.weight, air=!p.onGround;
    const prep=YY.clearPreparation(at,aim ? aim.y-p.y : 2.2,aim ? (aim.x-p.x)*p.dir : .45);
    const effort=prep*lerp(.76,1,smooth(1.2,5.5,Math.abs(p.x)));
    const load=smooth(0,.044,t)*(1-smooth(.048,.102,t));
    const push=smooth(.046,.1,t), turn=smooth(.066,.122,t);
    const extend=smooth(.057,.11,t)*(1-smooth(.12,.18,t));
    const follow=smooth(.11,.17,t)*(1-smooth(.19,.3,t));
    // 触球之后才使用真实冲量。切换预判和实击时，肩和拍面不会跳位。
    const force=p.swing.contact?.force ?? .65;
    const finish=follow*(.46+.79*force);
    f.hipYaw=w*f.identity.coil*lerp(-.91*effort,.77,push);
    f.chestYaw=f.identity.coil*(w*lerp(-1.32*effort,.82,turn)+.32*finish);
    f.load=(air?.26:1)*(.158*effort*load-.058*extend+.055*finish)+.06*w*f.strain;
    f.hipX=-.128*effort*load+.122*w*push+.067*finish;
    f.lean=w*(f.identity.lean-.36*effort*load-.08*extend+.12*f.strain)+.41*finish;
    f.shoulderLift=extend;
    f.pivot=w*push;
    f.scissor=smooth(.072,.154,t);
    f.off+=w*(12*load-28*extend)-24*finish;
    f.offBend+=.45*extend+.3*finish;
    f.arm[2]+=12*(effort-1)*load-32*(force-.65)*follow;
  }
  // Additional side-view mechanics, in stroke time rather than render frames.
  // Keep the shoulder chain upstream of the string-bed contact solve.
  function sideStroke(f,air) {
    const u=f.t, load=smooth(.004,.054,u)*(1-smooth(.054,.105,u));
    const snap=smooth(.068,.11,u)*(1-smooth(.11,.163,u));
    const finish=smooth(.11,.17,u)*(1-smooth(.18,.297,u));
    const drive=f.family==='side', cut=['drop','slice','tumble'].includes(f.style);
    const heavy=f.smash||f.style==='halfsmash', lever=f.power*f.weight;
    if(f.overhead){
      const extension=heavy?1:cut?.68:.83;
      f.load+=lever*(.048*load-.035*snap+.03*finish)*(air?.34:1);
      f.hipX+=lever*(.052*snap-.038*load+.021*finish);
      f.chestYaw+=f.weight*extension*(.24*finish-.14*load);
      f.lean+=lever*(.13*finish-.09*load);
      f.off+=f.weight*(13*load-18*snap-20*finish);
      f.offBend+=f.weight*.34*finish;
      f.arm[0]+=lever*(11*load-9*finish);
      f.arm[1]+=lever*(8*load-6*snap);
      f.arm[2]+=f.weight*(18*load-(heavy?14:6)*finish);
    }else if(drive){
      f.chestYaw+=lever*(.32*snap-.36*load+.12*finish);
      f.hipX+=lever*(.10*snap-.03*load+.03*finish);
      f.lean+=lever*(.11*snap+.06*finish-.05*load);
      f.arm[0]-=lever*20*load;
      f.arm[1]+=lever*(10*load-8*snap);
      f.arm[2]+=lever*(28*load-24*snap-8*finish);
      f.off-=lever*(14*snap+26*finish);
    }else{
      // Lunge first, then lead the low return with the elbow and lift the wrist.
      f.load+=f.weight*f.lunge*(.06*load+.055*snap);
      f.hipX+=f.weight*f.lunge*(.014*snap+.035*finish);
      f.arm[1]+=f.weight*(12*snap-9*load);
      f.arm[2]+=f.weight*(f.family==='under'?19*finish-12*load:7*snap);
      f.off-=f.lunge*22*snap;
    }
    if(cut)f.face*=1-.44*finish;
    f.pivot=f.weight*(f.overhead?(.65*snap+.9*finish):drive?(.82*snap+.42*finish):.55*f.lunge);
  }
  function pose(p, t, o = {}) {
    // 扫掠判定可在物理步中途命中。球还在拍线上时取子步触球姿态，保持模拟时钟不变。
    if (o.strikeFrame && p.swing?.contact && p.swing.t !== p.swing.contact.t)
      p = {...p, swing:{...p.swing,t:p.swing.contact.t}};
    const sw=p.swing,motion=p.motion||{},air=!p.onGround;
    const serving = o.serveReady || sw?.serve;
    const armAt=sw?.contact?.t??o.aim?.at??(serving ? .1 : C.SW_SWEET);
    const clear=sw?.style==='clear' && !serving;
    const shot=motionFrame(p,o.identity,clear ? armAt : C.SW_SWEET,armAt,!serving,o.aim);
    const movePose=p.cnt?.nv?.movePose,slide=(p.cnt?.ribbon?.dash?Math.sin(Math.PI*(1-p.cnt.ribbon.dash.t/.3)):0)||movePose?.w||(p.cnt?.club?.dash?Math.sin(Math.PI*clamp(1-p.cnt.club.dash.t/.27,0,1)):0),slideDir=movePose?.dir||Math.sign((p.cnt?.club?.dash?.x||p.dir)*p.dir),turn=p.cnt?.nv?.turnPose||0;
    const speed = motion.speed ?? (p.vx||0)*p.dir;
    const run = smooth(.05, 3.9, Math.abs(speed)), fwd = Math.sign(speed) || 1;
    const ph = p.runPhase || 0, mood = o.mood || 'play', play = mood === 'play';
    const fresh = YY.C?.STAM_FRESH || 45;
    const tiredK = p.stamina == null ? 0 : clamp((fresh - p.stamina)/fresh,0,1);
    const land=clamp(motion.land==null?(p.land||0)/.08:motion.land/.2,0,1);
    const landing=Math.sin(Math.PI*(1-land)**.72)*land**.3;
    const tuck=air?smooth(0,.14,motion.air??.2)*smooth(0,.29,p.y):0;
    const switched=motion.scissor||0;
    const landingStep=switched*(air?(p.vy<0?1-smooth(0,.29,p.y):0):smooth(0,1,land));
    const split = play && !sw && !air ? Math.sin(Math.PI * clamp(1-(motion.split||0)/.18,0,1)) * (1-run*.7) : 0;
    const lunge = shot && !air ? shot.lunge * (shot.style==='lift' && Math.abs(p.x)>2.8 ? .55 : 1) : 0;
    const weight = shot ? shot.weight : 0, identity=o.identity||YY.CharacterArt?.motionFor(p)||{stance:1,lean:0};
    const setUp = (o.overheadReady||0)*(1-run*.8)*(1-slide);
    const ready = setUp*(1-weight);
    const personal=identity.idle?.posture,personalWeight=(1-tuck)*(1-run)*(1-weight)*(1-slide);
    const action=!sw?o.action:null, mechanical=o.mechanical;
    const spin=mechanical?.spin,turnBeat=spin?Math.cos(spin.angle):0;
    const brake = clamp(motion.accel || 0, -1, 1);
    const breathe = Math.sin(t*(3.2+tiredK*4)+p.idx)*(.008+tiredK*.012)*(1-run);
    const recoil=Math.sin(Math.PI*clamp((p.cnt?.nv?.fossilRecoil||0)/.24,0,1));
    let hipY = .86-.065*recoil - slide*.12 + breathe - (.12+.055*switched)*landing - .055*split - tiredK*.04 - lunge*.17 - (shot ? shot.load : 0);
    if(personal)hipY+=personal[3]*personalWeight;
    hipY-=.076*ready;
    if (mood==='sad') hipY-=.04;
    if (mood==='tired') hipY-=.1;
    if (mood==='cheer') hipY+=.025;
    if(action)hipY-=action.crouch;
    if(spin)hipY-=.045+.03*turnBeat;
    const riding = !air && (p.cnt?.circus?.riding || 0) > 0;
    const rBall = YY.circusRules?.globe?.ballRadius || .34;
    const rph = p.cnt?.circus?.ridePhase || 0;
    const rideSpd = Math.abs(speed), rideDir = Math.sign(speed) || 1;
    const rideMv = riding ? smooth(.06, 1.35, rideSpd) : 0;
    let F1=[.23*identity.stance,0], F2=[-.21*identity.stance,0];
    if(personal){F1=mixPoint(F1,[personal[0],0],personalWeight);F2=mixPoint(F2,[personal[1],personal[5]],personalWeight);}
    const support=lerp(.61,fwd<0?.48:.43,run),stride=YY.sideStride(speed)*fwd;
    const moving=smooth(.02,.72,Math.abs(speed)),gaitWeight=(1-lunge*.82)*(1-slide)*(1-tuck);
    const shoes=[F1,F2],roll=[0,0];
    if (riding) {
      // 真实踩球物理：球心前移 +v 时，球顶相对人以 +v 向前滚动，
      // 因此支撑脚贴球面顺球顶方向被带走，摆动脚抬起向反方向倒踩落回球顶！
      const micro = Math.sin(t * 4.4 + p.idx) * .055;
      const thetaMax = lerp(.24, .52, smooth(.08, 4.8, rideSpd));
      const sup = .56;
      for (let i = 0; i < 2; i++) {
        const u = (((rph + i * Math.PI) / (Math.PI * 2)) % 1 + 1) % 1;
        let thetaRoll, liftRoll, rollRoll;
        if (u < sup) {
          const s = u / sup;
          thetaRoll = lerp(-rideDir * thetaMax, rideDir * thetaMax, s);
          liftRoll = 0;
          rollRoll = clamp(thetaRoll * 1.15, -.48, .55);
        } else {
          const w = (u - sup) / (1 - sup);
          thetaRoll = lerp(rideDir * thetaMax, -rideDir * thetaMax, smooth(0, 1, w));
          liftRoll = Math.sin(Math.PI * w) ** 1.45 * lerp(.055, .135, rideMv);
          rollRoll = clamp(thetaRoll * .75 - rideDir * .24 * Math.sin(Math.PI * w), -.48, .48);
        }
        const thetaIdle = (i ? -.24 : .25) + micro;
        const liftIdle = Math.max(0, (i ? -1 : 1) * Math.sin(t * 4.4 + p.idx)) * .018;
        const theta = lerp(thetaIdle, thetaRoll, rideMv);
        const lift = lerp(liftIdle, liftRoll, rideMv);
        shoes[i][0] = rBall * Math.sin(theta);
        shoes[i][1] = rBall * (Math.cos(theta) - 1) + lift;
        roll[i] = lerp(theta * .9, rollRoll, rideMv);
      }
      hipY = .81 - .042 * rideMv - .020 * Math.sin(rph * 2) ** 2 * rideMv + breathe - tiredK * .03 - (shot ? shot.load * .6 : 0);
    } else {
      for(let i=0;i<2;i++){
        const shoe=shoes[i],gait=foot(ph+i*Math.PI,support);
        shoe[0]=lerp(shoe[0],i?-.07:.07,moving*gaitWeight)+stride*gait[0]*gaitWeight;
        shoe[1]+=gait[1]*moving*gaitWeight*lerp(.065,fwd<0?.115:.19,run);
        roll[i]=gait[2]*moving*gaitWeight;
      }
      hipY-=.028*Math.sin(ph*2)**2*run*gaitWeight;
      if (!air) {
        if(shot?.pivot && !slide){
          // 前脚接住重心，后脚先以脚尖蹬转，再顺势跟步。跑动时保留原步态。
          const pivot=shot.pivot*(1-run*shot.clearStep);
          const step=pivot*smooth(.105,.177,shot.t)*shot.clearStep;
          roll[1]=Math.max(roll[1],pivot);
          F2[1]+=lerp(.052,.018,shot.clearStep)*pivot+.078*step;
          F2[0]+=lerp(.075,.041,shot.clearStep)*pivot+.16*step;
        }
        F1[0]+=.43*lunge+.05*split; F2[0]-=.12*lunge+.05*split;
        if(shot&&shot.overhead>0) {
          // 后脚承重 → 脚跟抬起 → 前脚接住重心，不是整个人僵直前倾。
          const stride=weight*shot.overhead*(1-shot.clearStep);
          F1[0]+=.09*stride; F2[0]-=.1*stride;
          F2[1]+=.1*stride*shot.scissor;
        }
      } else {
        const kick = Math.max(switched,(shot?.scissor||0)*(shot?.overhead||0)*weight);
        F1=mixPoint(F1,[lerp(-.32,.34,kick),lerp(.30,.15,kick)],tuck);
        F2=mixPoint(F2,[lerp(.23,-.28,kick),lerp(.12,.26,kick)],tuck);
        hipY+=.025*tuck;
      }
      F1[0]+=.125*landingStep;F2[0]-=.085*landingStep;
      F1[1]+=.105*landingStep;roll[0]=Math.max(roll[0],.60*landingStep);
      roll[1]=Math.max(roll[1],(1-switched)*.52*tuck);
      F1=mixPoint(F1,[.48*slideDir,.02],slide*.65);F2=mixPoint(F2,[-.4*slideDir,.04],slide*.65);
      if(spin&&!air){F1[0]+=.11;F2[0]-=.08;F2[1]+=.05*(1+turnBeat);}
      // Skill movement must change the limbs, not only translate a running sprite.
      if(action?.id==='tafeng'&&air){F1=mixPoint(F1,[.12,-.05],action.e);F2=mixPoint(F2,[-.24,.38],action.e);}
      if(p.cnt?.club?.dash?.id==='ouzhou'){
        const cross=slide*(p.cnt.club.ready?.ouzhou?.second?1:-1);
        F1[0]+=.22*cross;F2[0]-=.22*cross;F2[1]+=.13*slide;
      }
    }
    const kick=p.cnt?.circus?.kick;
    let kickLean=0;
    if(kick){
      const {kickWindup:hit,kickDuration:end}=YY.circusRules.side,age=kick.age;
      const dir=kick.dir*p.dir,side=kick.mounted?dir:Math.sign(kick.dx)||dir;
      const lift=smooth(0,hit*.52,age),strike=smooth(hit*.4,hit,age);
      const follow=smooth(hit,hit+.102,age),weight=lift*(1-smooth(hit+.085,end,age));
      const ankle=side>0?F1:F2,other=side>0?F2:F1;
      // 地面用脚背触球，踩球时用脚底沿上半球向前拨。两种触点都在球面。
      const a=kick.mounted?-.16*dir:-side*1.26;
      const tx=kick.dx+rBall*Math.sin(a),ty=rBall*(1+Math.cos(a))-(kick.mounted?YY.circusRules.globe.rideLift:0);
      const load=kick.mounted?.19:.31;
      const travel=kick.mounted?.65:clamp(.82-dir*tx,.10,.55);
      ankle[0]=lerp(ankle[0],tx-dir*load*(1-strike)+dir*follow*travel,weight);
      ankle[1]=lerp(ankle[1],ty+.17*(1-strike)+follow*(kick.mounted?.19:.23),weight);
      other[0]=lerp(other[0],-side*(kick.mounted?.12+.18*follow:.21),weight);
      other[1]=lerp(other[1],kick.mounted?.09*follow:0,weight);
      roll[side>0?0:1]=lerp(roll[side>0?0:1],dir*(.34-.54*strike),weight);
      hipY-=weight*(.085-.055*follow);
      kickLean=dir*weight*(.11-.29*strike);
    }
    const H=[riding?(shot?shot.hipX*.5:0)+brake*.04+Math.sin(t*4.4+p.idx)*.018*(1-rideMv):(shot?shot.hipX:0)+lunge*.12+brake*.025-.045*landingStep+(personal?personal[2]*personalWeight:0),hipY];
    H[0]-=.067*ready;
    // Lead foot and opposite arm travel together. Suppress the running
    // counter-rotation continuously as a stroke or jump takes over.
    const strideBeat=Math.cos(ph-.34)*run*fwd*(1-tuck)*(1-slide);
    const twist=strideBeat*(1-weight);
    const hipYaw=(shot?.hipYaw||0)+twist*.145+turn*.45+recoil*.19-.44*ready;
    const chestYaw=(shot?.chestYaw||0)-twist*.24+turn*.8+(action?.yaw||0)+(mechanical?.punch||0)*.32+turnBeat*.54+recoil*.38-.75*ready;
    const H1=[H[0]+Math.sin(hipYaw)*.055,H[1]],H2=[H[0]-Math.sin(hipYaw)*.055,H[1]-.012];
    // 跨步时压低重心，让脚踝和髋部保持在腿长可达范围。
    const reach=Math.max(Math.hypot(F1[0]-H1[0],F1[1]-H1[1]),Math.hypot(F2[0]-H2[0],F2[1]-H2[1]));
    if(reach>.925&&!air){const drop=Math.min(.16,reach-.925);H[1]-=drop;H1[1]-=drop;H2[1]-=drop;}
    // Respect the remaining horizontal reach at each ankle after hip drop.
    if(!air&&!slide&&!spin&&!riding){
      for(const [hip,sole] of [[H1,F1],[H2,F2]]){
        const dx=Math.sqrt(Math.max(0,.939**2-(hip[1]-sole[1])**2));
        sole[0]=clamp(sole[0],hip[0]-dx,hip[0]+dx);
      }
    }
    const K1=ik(...H1,...F1,.47,.47,1),K2=ik(...H2,...F2,.47,.47,1);
    let lean=riding
      ? .05+rideDir*.10*rideMv+brake*.095+Math.sin(t*4.4+p.idx)*.038*(1-rideMv)+tiredK*.06+(shot?shot.lean*.75:0)
      : .1+.12*recoil+slide*.22*slideDir+run*.12*fwd+brake*.055+lunge*.131+tiredK*.1+(shot?shot.lean:0);
    lean+=kickLean-.17*ready;
    if(play&&!riding&&!serving)lean+=(.033+.014*Math.sin(ph*2)*run)*(1-weight)*(1-slide)*(1-tuck);
    if(personal&&!riding)lean+=personal[4]*personalWeight;
    lean-=.12*tuck*(1-weight);
    lean+=((MOOD_LEAN[mood]||0)+identity.lean)*(1-weight);
    if(!sw)lean+=(action?action.lean*action.e:0)+(mechanical?.punch||0)*.16;
    const extend=shot?.shoulderLift||0;
    const ux=Math.sin(lean),uy=Math.cos(lean), shoulderTurn=Math.sin(chestYaw)*(.165-.059*lunge);
    const N=[H[0]+ux*.56,H[1]+uy*.56];
    const S=[H[0]+ux*.5+shoulderTurn*uy,H[1]+uy*.5-shoulderTurn*ux+.085*extend];
    const S2=[H[0]+ux*.5-shoulderTurn*uy-.025,H[1]+uy*.5+shoulderTurn*ux-.025-.045*extend];
    const tilt=action?.id==='liubai'?-.3*action.e:MOOD_HEAD[mood]!=null?MOOD_HEAD[mood]+Math.sin(t*2.1+p.idx)*.03:-clamp((o.gazeY||0)*.12,-.2,.35);
    const hd=[N[0]+Math.sin(lean+tilt*.5)*.16-(action?.id==='liubai'?.1*action.e:0),N[1]+Math.cos(lean+tilt*.5)*.16];

    const idle=identity.idle?.arms||[45,1.05,22,.6],sway=Math.sin(t*(identity.idle?.tempo||3)+p.idx)*2;
    // Guard with a dropped elbow and a cocked wrist. The non-racket hand
    // swings through a larger arc to balance the footwork.
    const guide=tuck*(1-switched),guard=play&&!riding&&!serving?1-guide:0;
    const readyArms=[
      lerp(idle[0]+sway-guard*(19+idle[0]*.34+strideBeat*12+run*7),103,guide),
      lerp(idle[1]+guard*(.29+.12*run),1.15,guide),
      lerp(idle[2]+guard*(-31-idle[2]*.57+strideBeat*36-run*15+sway*.54),64,guide),
      lerp(idle[3]+guard*(.35+run*.24),.28,guide)
    ];
    if(setUp) {
      readyArms[2]=lerp(readyArms[2],62,setUp);
      readyArms[3]=lerp(readyArms[3],.36,setUp);
    }
    const cock=guard*(27+(identity.wrist||0)*22+strideBeat*5)*D2R*(1-(action?.e||0));
    // Carry the racket below the waist as the free hand presents the feathers.
    if(serving){
      const set=1-smooth(.16,sw?.dur||.32,sw?.t||0);
      readyArms[0]=lerp(readyArms[0],-54,set);
      readyArms[1]=lerp(readyArms[1],.78,set);
    }
    let [A,bend,O,ob]=readyArms;
    if(riding&&!shot&&!serving&&mood==='play'){
      O=lerp(18,-36*rideDir,rideMv*.55)+Math.sin(rph)*20*rideMv+Math.sin(t*4.4+p.idx)*12*(1-rideMv);
      ob=.36;
    }
    // 自抛后的蓄势：拍举过肩、负手指球，挑球随挥直接接进扣杀引拍。
    const toss=clamp(o.tossReady||0,0,1), bob=Math.sin(t*7+p.idx)*3;
    const tossArm=[150+bob,1.45,104+bob*.6,.18];
    if(!shot&&toss>0&&mood==='play'){A=lerp(A,tossArm[0],toss);bend=lerp(bend,tossArm[1],toss);O=lerp(O,tossArm[2],toss);ob=lerp(ob,tossArm[3],toss);}
    else if(!shot){
      if(mood==='happy'){A=118+Math.sin(t*9)*12;bend=.25;O=60+Math.sin(t*9+1)*15;ob=1.4;}
      else if(mood==='sad'){A=-70;bend=.15;O=-80;}
      else if(mood==='cheer'){A=64+Math.sin(t*10)*9;bend=.24;O=112+Math.sin(t*10+1.5)*10;ob=.22;}
      else if(mood==='fist'){A=70+Math.sin(t*14)*6;bend=1.9;O=-40;ob=.9;}
      else if(mood==='surprise'){A=30;bend=.6;O=150;ob=1.8;}
      else if(mood==='shy'){A=-95;bend=.35;O=-100;ob=.5;}
      else if(mood==='think'){A=-60;bend=.4;O=70;ob=2.75;}
      else if(mood==='angry'){A=132+Math.sin(t*7)*4;bend=.2;O=-30;ob=1.6;}
      else if(mood==='point'){A=8+Math.sin(t*3)*3;bend=.05;O=-50;ob=.8;}
      else if(mood==='tired'){A=-78;bend=.1;O=-84;ob=.05;}
      else if(mood==='rest'){A=-82+Math.sin(t*1.6+p.idx)*3;bend=.3;O=-95;ob=2.2;}
      else if(mood==='wave'||mood==='smile'||mood==='talk'){A=40+Math.sin(t*3+p.idx)*4;O=mood==='wave'?125+Math.sin(t*8)*22:mood==='talk'?20+Math.sin(t*5)*18:22;ob=mood==='wave'?.35:1.3;}
    } else {O=shot.off;ob=shot.offBend;}
    if(!shot&&o.action){const ac=o.action;A=lerp(A,ac.arm[0],ac.e);bend=lerp(bend,ac.arm[1],ac.e);O=lerp(O,ac.arm[2],ac.e);ob=lerp(ob,ac.arm[3],ac.e);}
    let U=shot?shot.arm[0]*D2R:A*D2R-bend*.75;
    let Fa=shot?shot.arm[1]*D2R:A*D2R+bend*.55;
    let Rk=shot?shot.arm[2]*D2R:A*D2R+bend*.62+cock*(1-toss);
    if (shot) {
      let rest = readyArms;
      if (toss>0) rest = rest.map((v,i)=>lerp(v,tossArm[i],toss));
      // A late button press has room for a short block or wrist snap. The
      // available time determines how much of the full backswing fits.
      const windup=lerp(smooth(.04,.108,armAt),1,smooth(.012,.11,shot.armTime));
      const blend = windup*smooth(0,.025+.022*shot.clearStep,shot.armTime)*(1-smooth(.205,.3,shot.armTime));
      U=lerp(rest[0]*D2R-rest[1]*.75,U,blend);
      Fa=lerp(rest[0]*D2R+rest[1]*.55,Fa,blend);
      Rk=lerp(rest[0]*D2R+rest[1]*.62+cock*(1-toss),Rk,blend);
      O=lerp(rest[2],O,shot.weight); ob=lerp(rest[3],ob,shot.weight);
    }
    // 先将持拍肘拉到肩后，前臂朝上，避免提前架拍时手臂横过脸部。
    const raised=setUp*(shot ? 1-smooth(0,.04,shot.armTime) : 1);
    if(raised) {
      U=lerp(U,123*D2R,raised);
      Fa=lerp(Fa,76*D2R,raised);
      Rk=lerp(Rk,107*D2R,raised);
    }
    let rs=1;
    let E=[S[0]+Math.cos(U)*.29,S[1]+Math.sin(U)*.29];
    let W=[E[0]+Math.cos(Fa)*.27,E[1]+Math.sin(Fa)*.27];
    // Correct the moving racket trajectory, rather than pinning it to the ball
    // during recovery. The independent racket angle preserves a flexed elbow.
    // 来球预瞄只影响显示，不扩大甜区，不改变物理判定。
    let target=null, lock=0, reference=null;
    const hitAge=sw?.contact?sw.t-sw.contact.t:-1;
    const release=sw?Math.min(.11,Math.max(.045,sw.dur-(sw.contact?.t||0))):0;
    if(o.boneTail&&!serving){
      // 收臂转髋，留出骨尾经过前身的空间。手腕不再追踪球头。
      const snap=smooth(0,armAt,sw?.t||0)*(1-smooth(armAt,armAt+.18,sw?.t||0));
      U=-1.32-.42*snap;Fa=.26+.75*snap;Rk=-1.20;
      E=[S[0]+Math.cos(U)*.29,S[1]+Math.sin(U)*.29];
      W=[E[0]+Math.cos(Fa)*.27,E[1]+Math.sin(Fa)*.27];
    }else if(serving){
      const arc=serveStroke(p,sw);
      Rk=mixAngle(Rk,arc.angle,arc.lock);target=arc.target;lock=arc.lock;
    }else if(!o.contactFree&&sw&&(sw.contact||o.aim)&&hitAge<release){
      const aim=sw.contact||o.aim;
      target=[(aim.x-p.x)*p.dir,aim.y-p.y];
      // Solve once in the impact frame. Carry the angular correction into
      // and out of contact. Re-solving on a moving shaft can flip the elbow
      // through the chest when the cork passes close to the shoulder.
      const begin=.044*smooth(.04,.108,armAt);
      lock=smooth(begin,.11,shot.armTime)*(sw.contact?1-smooth(0,release,hitAge):
        1-smooth(C.SW_W1,C.SW_W1+.045,sw.t));
      if(lock>0)reference=pose({...p,swing:{...sw,t:armAt}},t,{...o,contactFree:true});
    }
    if(target&&lock>0){
      const authoredRk=Rk,anchor=reference?.S||S;
      if(reference)Rk=reference.Rk;
      const T=target,dx=T[0]-anchor[0],dy=T[1]-anchor[1],r=Math.hypot(dx,dy);
      // A short block points partly out of the side-view plane. Shorten
      // its projected shaft, keeping upper and lower arm lengths independent.
      // At full reach, share the extra distance with the racket.
      const stretch=clamp(r/1.095,1,1.12);
      const compact=reference?1-smooth(.18,.78,r):0;
      rs=Math.max(1-.54*compact,(r-.554*stretch)/RK_OFF);
      const shaft=RK_OFF*rs,radial=Math.atan2(dy,dx);
      const cone=arm=>Math.acos(clamp((r*r+shaft*shaft-arm*arm)/(2*Math.max(r,1e-6)*shaft),-1,1));
      const limit=cone(.558*stretch),minBend=cone(.205*stretch);
      const desired=mixAngle(Rk,lerp(-.20,1.18,smooth(-.14,.09,dy)),compact);
      const delta=Math.atan2(Math.sin(desired-radial),Math.cos(desired-radial));
      Rk=radial+(delta>=0?1:-1)*clamp(Math.abs(delta),minBend,limit);
      const wrist=[T[0]-Math.cos(Rk)*shaft,T[1]-Math.sin(Rk)*shaft];
      const close=reference&&wrist[0]<anchor[0]-.085&&dy<.36;
      const elbow=ik(...anchor,...wrist,.29*stretch,.27*stretch,close?1:-1);
      const angleOf=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
      const correct=(now,at,goal)=>now+lock*Math.atan2(Math.sin(goal-at),Math.cos(goal-at));
      const upper=correct(U,reference?angleOf(anchor,reference.E):U,angleOf(anchor,elbow));
      const fore=correct(Fa,reference?angleOf(reference.E,reference.W):Fa,angleOf(elbow,wrist));
      const length=lerp(1,stretch,lock);
      rs=lerp(1,rs,lock);
      E=[S[0]+.29*length*Math.cos(upper),S[1]+.29*length*Math.sin(upper)];
      W=[E[0]+.27*length*Math.cos(fore),E[1]+.27*length*Math.sin(fore)];
      Rk=correct(authoredRk,reference?.Rk??authoredRk,Rk);
    }
    if(spin){
      W=[(spin.grip[0]-p.x)*p.dir,spin.grip[1]-p.y];
      E=ik(...S,...W,.29,.27,-1);Rk=Math.atan2(spin.axis[1],spin.axis[0]*p.dir);rs=1;
      O=118-32*turnBeat;ob=1.3;
    }else if(mechanical&&!sw){
      const dx=(mechanical.head[0]-p.x)*p.dir-S[0],dy=mechanical.head[1]-p.y-S[1],a=Math.atan2(dy,dx),f=mechanical.punch;
      W=[S[0]+Math.cos(a)*(.43+.06*f),S[1]+Math.sin(a)*(.43+.06*f)];
      E=ik(...S,...W,.29,.27,-1);Rk=a;rs=1;
      O=70+f*30;ob=1.2;
    }
    const Or=O*D2R;
    let E2=[S2[0]+Math.cos(Or-ob*.6)*.27,S2[1]+Math.sin(Or-ob*.6)*.27];
    let W2=[E2[0]+Math.cos(Or+ob*.5)*.25,E2[1]+Math.sin(Or+ob*.5)*.25];
    const sketch=o.action?.id==='suxieben'&&o.action;
    if(sketch?.draw!=null){
      W2=mixPoint(W2,[.29,1.15],sketch.e);
      E2=ik(...S2,...W2,.27,.25,-1);
      if(!sw){
        W=mixPoint(W,[.43+.10*sketch.wave,1.43-.10*sketch.draw],sketch.e);
        E=ik(...S,...W,.29,.27,-1);
      }
    }
    if (p.buff?.vine > 0) {
      const sway=clamp((p.vx||0)*.018,-.12,.12);
      W2=[sway,1.9];E2=ik(...S2,...W2,.27,.25,-1);
    }
    if(serving) {
      const time=sw?.t||0, cork=YY.serveCork2D(Math.min(time,.025));
      const withdraw=smooth(.025,.14,time), hold=1-smooth(.14,.28,time);
      W2=mixPoint(W2,[cork.x-.032-.16*withdraw,cork.y+.074+.11*withdraw-p.y],hold);
      E2=mixPoint(E2,ik(...S2,...W2,.27,.25,-1),hold);
    }
    // Turn around the athlete's vertical axis, rather than just leaning the torso.
    // All joints share this projection; racket contact stays pinned during a real hit.
    const turnAngle=p.cnt?.nv?.turnAngle;
    if(air&&!o.contactFree&&Number.isFinite(turnAngle)){
      const c=Math.cos(turnAngle),sn=Math.sin(turnAngle),pivot=H[0];
      const front=new Set([S,E,W,H1,K1,F1]),back=new Set([S2,E2,W2,H2,K2,F2]);
      for(const point of new Set([H,H1,H2,K1,K2,F1,F2,N,S,S2,E,W,E2,W2,hd])){
        const rotated=pivot+(point[0]-pivot)*c+(front.has(point)?.12:back.has(point)?-.12:0)*sn;
        point[0]=point===W||point===E?lerp(rotated,point[0],lock):rotated;
      }
    }
    const base={H,H1,H2,K1,K2,F1,F2,N,S,S2,E,W,E2,W2,hd,lean,Rk,rs,A:Rk,ux,uy,air,run,footRoll:roll,spinAngle:air?turnAngle:undefined,
      smash:!!(shot && shot.smash),mood,ph,style:shot?.style,hipYaw,chestYaw,face:shot?.face||1,motion:shot};
    if(hitAge>=0 && hitAge<.11 && sw.contact.force)
      base.flex=sw.contact.force*Math.sin(hitAge*96)*Math.exp(-hitAge*32);
    const dive=!o.contactFree && diveRig(p);
    return dive ? applyDive2D(base,p,dive) : base;
  }
  YY.charPose=pose;

  // ---------- 绘制工具 ----------
  function capsule(ctx, a, b, r1, r2) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1e-6;
    const ang = Math.atan2(dy, dx);
    const k = (r1 - r2) / L;
    const off = Math.asin(clamp(k, -0.99, 0.99));
    ctx.beginPath();
    ctx.arc(a[0], a[1], r1, ang + Math.PI / 2 + off, ang - Math.PI / 2 - off + Math.PI * 2, false);
    ctx.arc(b[0], b[1], r2, ang - Math.PI / 2 - off, ang + Math.PI / 2 + off, false);
    ctx.closePath();
  }
  function limb(ctx, a, b, r1, r2, fill, hi, lw, outline) {
    capsule(ctx, a, b, r1, r2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) { ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.stroke(); }
    if (hi) {
      // 顶部高光：沿肢体偏上方的细线
      const nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const L = Math.hypot(nx, ny) || 1;
      const s = ny > 0 ? 1 : -1;
      const ox = (nx / L) * s * r1 * 0.45, oy = (ny / L) * s * r1 * 0.45;
      ctx.strokeStyle = hi;
      ctx.lineWidth = Math.min(r1, r2) * 0.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a[0] + ox * 0.8 + (b[0] - a[0]) * 0.12, a[1] + oy * 0.8 + (b[1] - a[1]) * 0.12);
      ctx.lineTo(b[0] + ox * 0.6 - (b[0] - a[0]) * 0.12, b[1] + oy * 0.6 - (b[1] - a[1]) * 0.12);
      ctx.stroke();
    }
  }
  const shadeCache=new Map();
  function shade(hex, f) {
    const key=hex+':'+f;if(shadeCache.has(key))return shadeCache.get(key);
    const n = parseInt(hex.slice(1), 16),rgb=hex.startsWith('rgb')?hex.match(/[\d.]+/g):null;
    let r = rgb?+rgb[0]:(n >> 16) & 255, g = rgb?+rgb[1]:(n >> 8) & 255, b = rgb?+rgb[2]:n & 255;
    if (f < 1) { r *= f; g *= f; b *= f; }
    else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
    const value=`rgb(${r | 0},${g | 0},${b | 0})`;if(shadeCache.size>768)shadeCache.clear();shadeCache.set(key,value);return value;
  }
  YY.shade = shade;
  // 给任意 #hex / rgb() 颜色加透明度；画背景叠色时统一走这里。
  function tint(color, a) {
    const m = String(color).match(/^rgb\(([\d.]+),\s*([\d.]+),\s*([\d.]+)\)$/);
    if (m) return `rgba(${m[1] | 0},${m[2] | 0},${m[3] | 0},${a})`;
    const n = parseInt(String(color).slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  YY.tint = tint;

  function shoe(ctx, F, K, look, lw, flat, pulse = 0, time = 0, air = false, frontFacing = false, roll = 0) {
    if(frontFacing&&!flat&&YY.CharacterArt?.figureShoe&&!(look.marketTier>=0)){
      ctx.save();ctx.translate(F[0],F[1]+.09);ctx.scale(.0035,-.0035);
      YY.CharacterArt.figureShoe(ctx,{ankle:[0,0],angle:clamp(Math.atan2(F[0]-K[0],K[1]-F[1])*.3,-.22,.22)},look);
      ctx.restore();return;
    }
    const a = look.shoeArt;
    const ang = Math.atan2(F[1] - K[1], F[0] - K[0]);
    const toe = clamp(ang + Math.PI / 2, -0.5, 0.6);
    const width = a?.outrigger ? 1.15 : 1, sole = a ? a.midH * .35 : .022;
    const pitch=toe*(air?.5:.15)-.38*roll;
    ctx.save(); ctx.translate(F[0], F[1] + .035+.15*Math.max(0,-Math.sin(pitch))); ctx.rotate(pitch); ctx.scale(width, 1);
    if (look.marketTier >= 3 && !flat && YY.MarketArt) { YY.MarketArt.shoe(ctx,look,time,air);ctx.restore();return; }
    if (look.marketTier === 0 || look.marketTier === 1) {
      ctx.fillStyle=flat || look.skin;ctx.strokeStyle=look.outline;ctx.lineWidth=lw;
      ctx.beginPath();ctx.ellipse(.035,.012,.15,.05,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      if(look.marketTier===1){ctx.fillStyle='#746449';ctx.fillRect(-.1,-.045,.3,.025);ctx.strokeStyle='#f7d16e';ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.005,.03);ctx.lineTo(.08,-.015);ctx.lineTo(.15,.025);ctx.stroke();}
      else {ctx.lineWidth=.006;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(.12-i*.018,.02);ctx.lineTo(.13-i*.018,-.01);ctx.stroke();}}
      ctx.restore();return;
    }
    ctx.beginPath();ctx.moveTo(-.087,-.036);
    ctx.bezierCurveTo(.04,-.033,.193,-.057,.185,.012+(a?.toe||0)*.22);
    ctx.bezierCurveTo(.166,.044,.108,.033,.037,.096);
    ctx.quadraticCurveTo(.015,.105,-.004,.078);
    ctx.quadraticCurveTo(-.037,.06,-.077,.088);
    ctx.quadraticCurveTo(-.11,.051,-.087,-.036);ctx.closePath();
    if(a&&!flat){
      const leather=ctx.createLinearGradient(.02,-.03,.05,.088);
      leather.addColorStop(0,a.upper[1]);leather.addColorStop(.72,a.upper[0]);leather.addColorStop(1,a.upper[1]);
      ctx.fillStyle=leather;
    }else ctx.fillStyle=flat||look.shoe;
    ctx.fill();ctx.lineWidth=lw*.76;ctx.strokeStyle=look.outline;ctx.stroke();
    if (!flat) {
      ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-.081,-.021);ctx.bezierCurveTo(-.01,-.03,.137,-.035,.175,-.005);
      ctx.strokeStyle=a?a.mid[1]:look.sole;ctx.lineWidth=sole;ctx.stroke();
      ctx.beginPath();ctx.moveTo(-.083,-.036);ctx.bezierCurveTo(-.01,-.037,.132,-.051,.174,-.018);
      ctx.strokeStyle=a?a.out:look.sole;ctx.lineWidth=.011;ctx.stroke();
      if(a){
        ctx.strokeStyle=a.trim;ctx.lineWidth=.009;
        ctx.beginPath();ctx.moveTo(-.076,.075);ctx.quadraticCurveTo(-.044,.045,.015,.073);ctx.lineTo(.119,.023);ctx.stroke();
        ctx.strokeStyle=a.upper[1];ctx.lineWidth=.014;
        ctx.beginPath();ctx.moveTo(-.079,-.005);ctx.lineTo(-.065,.048);ctx.stroke();
      }
      ctx.strokeStyle = a ? a.accent : look.sole; ctx.lineWidth = .025;
      ctx.beginPath();
      switch (a?.logo) {
        case 'wing':
          for (let i=0;i<3;i++) { ctx.moveTo(.09-i*.035,.02);ctx.lineTo(-.06-i*.008,.025+i*.018); } break;
        case 'cage':
          ctx.moveTo(-.07,-.02);ctx.lineTo(-.04,.06);ctx.lineTo(.01,-.02);ctx.lineTo(.06,.06);ctx.lineTo(.12,-.02); break;
        case 'cloud':
          ctx.moveTo(-.07,.015);ctx.bezierCurveTo(-.09,.06,-.03,.07,-.01,.04);ctx.bezierCurveTo(.01,.08,.06,.07,.07,.04);ctx.quadraticCurveTo(.14,.045,.12,.01); break;
        case 'butterfly':
          ctx.moveTo(.025,.005);ctx.quadraticCurveTo(-.09,.09,-.065,.01);ctx.lineTo(.025,.005);ctx.quadraticCurveTo(.11,.09,.12,.025);ctx.lineTo(.025,.005); break;
        case 'route':
          ctx.moveTo(-.07,.02);ctx.bezierCurveTo(-.02,.07,.04,-.015,.13,.04);break;
        case 'moon':
          ctx.arc(-.035,.025,.04,Math.PI*.4,Math.PI*1.6);ctx.moveTo(.015,.015);ctx.lineTo(.12,.04);break;
        default: ctx.moveTo(-.03,.01);ctx.quadraticCurveTo(.04,.045,.13,.015);
      }
      ctx.stroke();
      if (a?.fore) {ctx.fillStyle=a.fore;ctx.fillRect(.10,-.03,.065,.02);}
      if (a?.layered) {ctx.strokeStyle=a.accent;ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(-.085,-.017);ctx.lineTo(.16,-.017);ctx.stroke();}
      if (a) {ctx.strokeStyle=a.lace;ctx.lineWidth=.01;ctx.beginPath();ctx.moveTo(.045,.06);ctx.lineTo(.085,.04);ctx.moveTo(.07,.06);ctx.lineTo(.11,.04);ctx.stroke();}
      if (pulse>0 && a) {ctx.globalAlpha*=pulse;ctx.strokeStyle=a.accent;ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.11,-.05);ctx.lineTo(.19,-.05);ctx.stroke();}
    }
    ctx.restore();
  }

  function racket(ctx, P, look, lw, flat, glow, pulse = 0) {
    const art = look.racketArt;
    const rx = art ? .15 * (art.headW || 1) : .125, ry = art ? .115 : .098;
    const frame = () => {
      ctx.beginPath();
      if (!art) { ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2); return; }
      const n=2+art.sq*2.4, N=art.poly || 32;
      for(let i=0;i<=N;i++) {const t=i/N*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
        const x=rx*Math.sign(c)*Math.pow(Math.abs(c),2/n),y=ry*Math.sign(s)*Math.pow(Math.abs(s),2/n);
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      }ctx.closePath();
    };
    const k = P.rs || 1;
    const ax = Math.cos(P.Rk) * k, ay = Math.sin(P.Rk) * k;
    const W = P.W;
    const g0 = [W[0] - ax * 0.04, W[1] - ay * 0.04], g1 = [W[0] + ax * 0.12, W[1] + ay * 0.12];
    const throat=RK_OFF-rx*.96/k;
    const s1 = [W[0] + ax * throat, W[1] + ay * throat];
    const hc = YY.racketHead(P);
    ctx.lineCap = 'round';
    // 拍柄
    ctx.strokeStyle = flat || look.grip; ctx.lineWidth = 0.034;
    ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.stroke();
    // 拍杆
    ctx.strokeStyle = flat || look.shaft || '#c9ced8'; ctx.lineWidth = 0.013;
    ctx.beginPath(); ctx.moveTo(g1[0], g1[1]);
    const flex=P.flex||0;
    if(flex)ctx.quadraticCurveTo((g1[0]+s1[0])*.5-ay*flex*.075,(g1[1]+s1[1])*.5+ax*flex*.075,...s1);
    else ctx.lineTo(...s1);
    ctx.stroke();
    // 拍框
    ctx.save();
    ctx.translate(hc[0], hc[1]);
    ctx.rotate(P.Rk);
    ctx.scale(1,(P.face||1)*(1-.16*flex)); // 拍框受力回弹，中心保持在真实触点
    if (look.marketTier === 0 || look.marketTier === 1) {
      ctx.fillStyle=flat || '#bb8c51';ctx.strokeStyle='#69462a';ctx.lineWidth=.018;
      ctx.beginPath();ctx.ellipse(0,0,.155,.11,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.lineWidth=.007;ctx.beginPath();for(let i=-2;i<=2;i++){ctx.moveTo(-.1,i*.028);ctx.lineTo(.1,i*.028);}ctx.stroke();
      if(look.marketTier===0){ctx.strokeStyle='#302011';ctx.lineWidth=.015;ctx.beginPath();ctx.moveTo(-.14,-.05);ctx.lineTo(-.04,.015);ctx.lineTo(.02,-.03);ctx.lineTo(.12,.07);ctx.stroke();ctx.fillStyle='#e8d6a6';ctx.fillRect(-.025,-.1,.035,.2);}
      ctx.restore();return;
    }
    if (glow > 0 && !flat) {
      ctx.fillStyle = `rgba(255,250,210,${glow})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 0.24, 0.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = flat || look.racket;
    frame();
    if (!flat) {
      ctx.fillStyle = art ? art.accent+'38' : 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = art ? art.string : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 0.004;
      ctx.beginPath();
      for (let i = -5; i <= 5; i++) { ctx.moveTo(i * 0.03, -ry); ctx.lineTo(i * 0.03, ry); }
      for (let j = -4; j <= 4; j++) { ctx.moveTo(-rx, j * 0.028); ctx.lineTo(rx, j * 0.028); }
      ctx.stroke();
      ctx.restore();
    }
    frame();
    ctx.lineWidth = art ? .026 * art.thick : .026;
    ctx.strokeStyle = flat || look.outline;
    ctx.stroke();
    ctx.lineWidth = art ? .018 * art.thick : .016;
    if (!flat) {
      const gr = ctx.createLinearGradient(-0.12, 0, 0.12, 0);
      gr.addColorStop(0, look.racket); gr.addColorStop(0.55, look.racket2); gr.addColorStop(1, look.racket);
      ctx.strokeStyle = gr;
    }
    ctx.stroke();
    if (art && !flat) {
      // 拍框上的识别纹样与器械库共用同一外观定义；保持原拍头接触点。
      ctx.strokeStyle=art.accent;ctx.fillStyle=art.accent;ctx.lineWidth=.014;
      if (art.decal==='stars') {
        for(let i=-1;i<=1;i++){const x=i*.07,y=-ry*.9;ctx.beginPath();ctx.moveTo(x-.018,y);ctx.lineTo(x+.018,y);ctx.moveTo(x,y-.022);ctx.lineTo(x,y+.022);ctx.stroke();}
      } else if (art.decal==='facet') {
        for(const d of [-1,1]){ctx.beginPath();ctx.moveTo(-.04,d*ry);ctx.lineTo(.04,d*ry);ctx.stroke();}
        ctx.beginPath();ctx.moveTo(rx-.02,0);ctx.lineTo(rx+.02,0);ctx.moveTo(0,-.025);ctx.lineTo(0,.025);ctx.stroke();
      } else if (art.decal==='shield') {
        for(const d of [-1,1]){ctx.beginPath();ctx.moveTo(-.065,d*ry);ctx.lineTo(.025,d*ry);ctx.lineTo(.065,d*ry*.6);ctx.stroke();}
      } else if (art.decal==='petals') {
        for(const d of [-1,1]){ctx.beginPath();ctx.ellipse(.04,d*ry,.035,.016,d*.5,0,Math.PI*2);ctx.fill();}
      } else if (art.decal==='ripple') {
        for(const d of [-1,1]){ctx.beginPath();ctx.moveTo(-.07,d*ry*.9);ctx.quadraticCurveTo(0,d*ry*1.25,.07,d*ry*.9);ctx.stroke();}
      } else {
        ctx.lineWidth=art.decal==='ridge'?.025:.014;
        ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,-.75,.75);ctx.stroke();
      }
      if(pulse>0){ctx.save();ctx.globalAlpha*=pulse;ctx.lineWidth=.022;frame();ctx.stroke();ctx.restore();}
    }
    ctx.restore();
  }

  // Minimal head for standalone physics/render harnesses. Production surfaces
  // load character-art.js, whose shared artist draws all twenty identities.
  function head(ctx,P,look,o,lw){
    const [x,y]=P.hd;ctx.save();ctx.translate(x,y);ctx.fillStyle=look.skin;ctx.strokeStyle=look.outline;ctx.lineWidth=lw;
    ctx.beginPath();ctx.ellipse(0,0,.135,.15,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=look.hairC;ctx.beginPath();ctx.moveTo(-.14,0);ctx.bezierCurveTo(-.16,.21,.15,.21,.14,.02);ctx.quadraticCurveTo(.02,.10,-.14,0);ctx.fill();
    ctx.fillStyle=look.eye;for(const sign of[-1,1]){ctx.beginPath();ctx.ellipse(sign*.05,.005,.012,.022,0,0,Math.PI*2);ctx.fill();}
    ctx.strokeStyle=look.skin2;ctx.lineWidth=.008;ctx.beginPath();ctx.moveTo(-.025,-.075);ctx.quadraticCurveTo(0,-.092,.03,-.07);ctx.stroke();ctx.restore();
  }

  const smooth2 = (a, b, t) => { const u = clamp((t - a) / (b - a || 1e-6), 0, 1); return u * u * (3 - 2 * u); };
  function torso(ctx, P, look, lw, flat, f) {
    if (look.marketTier >= 4 && !flat && YY.MarketArt) { YY.MarketArt.torso(ctx,P,look);return; }
    const { H, ux, uy } = P;
    const rx = uy, ry = -ux; // 指向前方的法向量
    const silhouette=YY.CharacterArt?.profile(look),tw=silhouette?.waist||(look.slim?.78:look.buff?1.2:1);
    // 躯干宽度曲线：腰收、胸阔、肩斜。单纯从腰到肩线性放大会变成一块梯形木板。
    const shoulderW=silhouette?.shoulder||tw, bellyK=look.belly?1+.1*Math.sin(Math.PI*clamp(.3,0,1)):1;
    const widthAt=u=>{
      // u: 0 髋 → .5 胸 → .58 肩
      const waist=tw*(1-.13*smooth2(.0,.3,u));            // 髋上方先略收
      const chest=lerp(waist,shoulderW,clamp((u-.18)/.32,0,1))*(1+.05*smooth2(.25,.45,u));
      const taper=u>.5?1-.16*clamp((u-.5)/.1,0,1):1;      // 肩头向内收一点，避免方肩
      return chest*taper*bellyK;
    };
    const pt = (u, r) => {
      const yaw = lerp(P.hipYaw || 0, P.chestYaw || 0, clamp(u / .5, 0, 1));
      const width=(1-.24*Math.abs(Math.sin(yaw)))*widthAt(u);
      const turn = Math.sin(yaw) * .04 * clamp(u / .5, 0, 1);
      return [H[0] + ux * u + rx * (r * width + turn), H[1] + uy * u + ry * (r * width + turn)];
    };
    if(look.dress){
      const fill=(points,color)=>{ctx.beginPath();points.forEach((q,i)=>i?ctx.lineTo(...pt(...q)):ctx.moveTo(...pt(...q)));ctx.closePath();ctx.fillStyle=flat||color;ctx.fill();if(!flat){ctx.strokeStyle=look.outline;ctx.lineWidth=lw;ctx.stroke();}};
      fill([[0,-.13],[.36,-.2],[.52,-.14],[.6,0],[.52,.14],[.36,.2],[0,.13]],look.skin);
      fill([[-.04,-.14],[.26,-.18],[.43,-.17],[.38,0],[.43,.17],[.26,.18],[-.04,.14]],look.shirt);
      if(!flat){ctx.strokeStyle=look.shirt;ctx.lineWidth=.025;for(const side of[-1,1]){ctx.beginPath();ctx.moveTo(...pt(.43,side*.15));ctx.lineTo(...pt(.56,side*.12));ctx.stroke();}
        ctx.strokeStyle=look.trim;ctx.lineWidth=.009;ctx.beginPath();ctx.moveTo(...pt(.08,-.14));ctx.lineTo(...pt(.08,.14));ctx.stroke();
        const q=pt(.34,.05);YY.CharacterArt?.emblem(ctx,'brush',...q,.045,look.trim);
      }
      return;
    }
    const wl=pt(-.035,-.145),wr=pt(-.035,.15);
    const cl=pt(.30,-.18),cr=pt(.30,.19);
    const sl=pt(.49,-.18),sr=pt(.49,.185);
    const ql = pt(0.6, -0.1), qr = pt(0.6, 0.1);
    ctx.beginPath();
    ctx.moveTo(wl[0], wl[1]);
    ctx.quadraticCurveTo(cl[0], cl[1], sl[0], sl[1]);
    ctx.quadraticCurveTo(ql[0], ql[1], ...pt(0.58, 0));
    ctx.quadraticCurveTo(qr[0], qr[1], sr[0], sr[1]);
    ctx.quadraticCurveTo(cr[0], cr[1], wr[0], wr[1]);
    ctx.quadraticCurveTo(...pt(-0.06, 0), wl[0], wl[1]);
    ctx.closePath();
    if (flat) { ctx.fillStyle = flat; ctx.fill(); return; }
    const g = ctx.createLinearGradient(...pt(0.3, -0.18), ...pt(0.3, 0.18));
    g.addColorStop(0, look.shirt2); g.addColorStop(0.55, look.shirt); g.addColorStop(1, shade(look.shirt, 1.15));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = look.outline; ctx.stroke();
    if (look.prison) { // 囚服：黑白横条 + 胸前编号牌
      ctx.save(); ctx.clip();
      ctx.strokeStyle = look.stripe; ctx.lineWidth = 0.05;
      for (let u = -0.04; u < 0.66; u += 0.11) { ctx.beginPath(); ctx.moveTo(...pt(u, -0.3)); ctx.lineTo(...pt(u, 0.3)); ctx.stroke(); }
      ctx.restore();
      const n = pt(0.33, 0.06);
      ctx.save(); ctx.translate(n[0], n[1]); ctx.scale(f || 1, -1); ctx.rotate(P.lean * (f || 1));
      ctx.fillStyle = '#f7f1d8'; ctx.strokeStyle = '#2a2e38'; ctx.lineWidth = 0.008; ctx.fillRect(-0.075, -0.04, 0.15, 0.08); ctx.strokeRect(-0.075, -0.04, 0.15, 0.08);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c4161c';
      if (YY.platform?.wx) YY.fillLocalText(ctx, 'No.0', 0, .004, .055, 900);
      else { ctx.font = '900 0.055px "DIN Alternate","Arial Black",sans-serif'; ctx.fillText('No.0', 0, .004); }
      ctx.restore();
      return;
    }
    if (look.marketTier === 0) {
      ctx.strokeStyle=look.skin2;ctx.lineWidth=.014;
      for(const u of [.24,.37]){ctx.beginPath();ctx.moveTo(...pt(u,-.08));ctx.quadraticCurveTo(...pt(u-.025,0),...pt(u,.09));ctx.stroke();}
      return;
    }
    if (look.marketTier === 1) {
      ctx.strokeStyle=look.skin;ctx.lineWidth=.08;
      for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(...pt(.55,sign*.14));ctx.lineTo(...pt(.4,sign*.15));ctx.stroke();}
      ctx.fillStyle=look.skin;ctx.beginPath();ctx.ellipse(...pt(.55,.02),.07,.055,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#eee7cf';ctx.lineWidth=.026;
      for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(...pt(.57,sign*.1));ctx.lineTo(...pt(.38,sign*.11));ctx.stroke();}
      return;
    }
    // 侧面拼色：只是靠后侧的一条窄边，不吞掉半件衣服。
    ctx.save();
    ctx.clip();
    ctx.fillStyle = look.panel;
    ctx.beginPath();
    const a = pt(-0.04, -0.2), b = pt(0.5, -0.2), c2 = pt(0.47, -0.135), d = pt(-0.04, -0.145);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
    ctx.fill();
    // 靠前侧肩部的受光：从锁骨到腋下的一条亮带，制造圆润的胸腔。
    const lit = pt(0.5, 0.16), lit2 = pt(0.2, 0.19), lit3 = pt(0.06, 0.16);
    const lightGrad = ctx.createLinearGradient(lit[0], lit[1], lit3[0], lit3[1]);
    lightGrad.addColorStop(0, YY.tint(shade(look.shirt, 1.24), .8)); lightGrad.addColorStop(1, YY.tint(shade(look.shirt, 1.02), 0));
    ctx.fillStyle = lightGrad; ctx.beginPath();
    ctx.moveTo(...pt(0.52, 0.06)); ctx.lineTo(lit[0], lit[1]); ctx.quadraticCurveTo(lit2[0], lit2[1], lit3[0], lit3[1]);
    ctx.lineTo(...pt(0.06, 0.05)); ctx.closePath(); ctx.fill();
    if (look.plaid) {
      // 格子衫
      const ga = ctx.globalAlpha;
      ctx.strokeStyle = look.plaid; ctx.lineWidth = 0.016; ctx.globalAlpha = ga * 0.55;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) { const a = pt(-0.1, i * 0.07), b = pt(0.65, i * 0.07); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      for (let j = 0; j < 7; j++) { const a = pt(j * 0.09, -0.25), b = pt(j * 0.09, 0.25); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke(); ctx.globalAlpha = ga;
    }
    YY.CharacterArt?.uniform2D(ctx,pt,look);
    // 腰部饰条
    ctx.fillStyle = look.trim;
    const t1 = pt(0.07, -0.2), t2 = pt(0.07, 0.2), t3 = pt(0.1, 0.2), t4 = pt(0.1, -0.2);
    ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]); ctx.lineTo(t3[0], t3[1]); ctx.lineTo(t4[0], t4[1]); ctx.closePath(); ctx.fill();
    ctx.restore();
    // V 领
    const v0 = pt(0.55, -0.05), v1 = pt(0.47, 0.06), v2 = pt(0.56, 0.11);
    ctx.strokeStyle = look.trim; ctx.lineWidth = 0.018; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(v0[0], v0[1]); ctx.lineTo(v1[0], v1[1]); ctx.lineTo(v2[0], v2[1]); ctx.stroke();
    if (look.whistle) {
      // 挂在胸前的口哨
      const n0 = pt(0.56, -0.04), n1 = pt(0.38, 0.08), n2 = pt(0.56, 0.1);
      ctx.strokeStyle = '#ff5b3d'; ctx.lineWidth = 0.008;
      ctx.beginPath(); ctx.moveTo(n0[0], n0[1]); ctx.lineTo(n1[0], n1[1]); ctx.lineTo(n2[0], n2[1]); ctx.stroke();
      ctx.fillStyle = '#d8dde6'; ctx.beginPath(); ctx.arc(n1[0], n1[1] - 0.012, 0.024, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 0.008; ctx.strokeStyle = look.outline; ctx.stroke();
    }
    // 独立角色配件随躯干关节运动，头像与赛场复用。
    if(look.identity&&!flat){
      const a=pt(.35,0),x=a[0],y=a[1];ctx.save();ctx.translate(x,y);ctx.lineWidth=.012;
      if(look.identity==='fossil'){
        ctx.fillStyle='#6c5037';ctx.fillRect(-.17,-.14,.12,.19);ctx.strokeStyle='#f2d6a0';ctx.strokeRect(-.17,-.14,.12,.19);
        ctx.beginPath();ctx.arc(.08,0,.075,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(.08,0,.04,0,Math.PI*1.7);ctx.stroke();
        ctx.strokeStyle='#eee0bc';ctx.beginPath();ctx.moveTo(-.1,-.1);ctx.lineTo(-.1,.13);ctx.stroke();
      }else if(look.identity==='office'){
        ctx.fillStyle='#b36c41';ctx.beginPath();ctx.moveTo(0,.25);ctx.lineTo(.055,.15);ctx.lineTo(.035,-.2);ctx.lineTo(-.02,-.25);ctx.lineTo(-.055,-.17);ctx.lineTo(-.025,.15);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#526978';ctx.beginPath();ctx.moveTo(-.19,.25);ctx.lineTo(.2,-.25);ctx.stroke();ctx.fillStyle='#3a4b59';ctx.fillRect(.1,-.28,.19,.17);ctx.strokeStyle='#d5b17a';ctx.strokeRect(.1,-.28,.19,.17);
        ctx.fillStyle='#faf3dd';ctx.fillRect(-.17,-.04,.09,.12);ctx.fillStyle='#497187';ctx.fillRect(-.15,.02,.05,.035);
      }else if(look.identity==='athlete'){
        ctx.strokeStyle='#e9f4d8';ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.22,.25);ctx.lineTo(-.13,.07);ctx.moveTo(.12,.24);ctx.lineTo(.21,.06);ctx.stroke();
        ctx.fillStyle='#ddf1e4';ctx.beginPath();ctx.ellipse(-.11,-.05,.045,.025,.2,0,Math.PI*2);ctx.fill();
      }else{
        ctx.strokeStyle='#9eb7ce';ctx.beginPath();ctx.moveTo(-.16,.25);ctx.lineTo(-.06,.07);ctx.lineTo(-.1,-.15);ctx.moveTo(.14,.25);ctx.lineTo(.04,.07);ctx.lineTo(.08,-.15);ctx.stroke();
        ctx.fillStyle='#d4c295';ctx.beginPath();ctx.arc(-.12,.14,.026,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d2e0e9';ctx.fillRect(.09,.01,.065,.035);
      }
      ctx.restore();
    }
    // 号码
    const c = pt(0.24, 0.05);
    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.scale(f || 1, -1);
    ctx.rotate(P.lean * (f || 1));
    const size = look.num.length > 2 ? .09 : .12;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    if (YY.platform?.wx) YY.fillLocalText(ctx, look.num, 0, 0, size, 900, undefined, 'italic');
    else { ctx.font = `italic 900 ${size}px "DIN Alternate","Bahnschrift","Arial Black",sans-serif`; ctx.fillText(look.num, 0, 0); }
    ctx.restore();
  }

  /**
   * 绘制角色。o: { time, mood, gazeX, gazeY, spring:[dx,dy], flat:颜色（残影）, glow:拍面高光 }
   * 返回姿态（供拍面轨迹使用）。
   */
  function shortsPanel(g,H,K,r,color,look,lw,flat){
    const dx=K[0]-H[0],dy=K[1]-H[1],n=Math.hypot(dx,dy)||1,nx=-dy/n,ny=dx/n,end=[H[0]+dx*.49,H[1]+dy*.49];
    g.beginPath();g.moveTo(H[0]+nx*r,H[1]+ny*r);g.quadraticCurveTo(end[0]+nx*r*1.2,end[1]+ny*r*1.2,end[0]+nx*r*.82,end[1]+ny*r*.82);g.lineTo(end[0]-nx*r*.82,end[1]-ny*r*.82);g.quadraticCurveTo(end[0]-nx*r,H[1]-ny*r,H[0]-nx*r,H[1]-ny*r);g.closePath();g.fillStyle=flat||color;g.fill();if(!flat){g.strokeStyle=look.outline;g.lineWidth=lw*.8;g.stroke();g.strokeStyle=look.trim;g.lineWidth=.007;g.beginPath();g.moveTo(end[0]+nx*r*.72,end[1]+ny*r*.72);g.lineTo(end[0]-nx*r*.72,end[1]-ny*r*.72);g.stroke();}
  }
  function jointFallback(g,a,j,b,w,c,o,lw){limb(g,a,j,w[0],w[2],c,null,lw,o);limb(g,j,b,w[2],w[4],c,null,lw,o);}
  function wristband(ctx,P,look,lw){
    limb(ctx,mixPoint(P.E,P.W,.78),mixPoint(P.E,P.W,.92),.047,.045,look.wrist,null,lw,look.outline);
  }
  // Apply child stature after the common pose solve. The racket interpolates
  // to full contact height rather than jumping there when the swing starts.
  // Never modify cached joints shared with reflections or replay cameras.
  YY.pupilPose=function(base,p,serveReady,spatial=false){
    const P={...base},sw=p.swing,ground=spatial?p.y:0;
    const duck=p.cnt?.school?.visit&&p.cnt.school.visit.phase!=='visit',height=duck?.61:.87;
    const t=sw?.t||0,at=sw?.contact?.t??sw?.strike3D?.t??C.SW_SWEET;
    const hold=serveReady||sw?.serve?1-smooth(.14,.28,t):0;
    const reach=sw?smooth(0,Math.max(.001,at),t)*(1-smooth(at,sw.dur,t)):0;
    for(const key of ['H','H1','H2','K1','K2','F1','F2','S','S1','S2','E','E2','W','W2','N','hd']){
      if(!base[key])continue;
      const joint=P[key]=base[key].slice();
      joint[1]=ground+(joint[1]-ground)*height;
    }
    for(const suffix of ['','2']){
      const key='W'+suffix,send=suffix?hold:Math.max(reach,hold);
      const lift=(base[key][1]-P[key][1])*send;
      P[key][1]+=lift;P['E'+suffix][1]+=lift*.52;
    }
    if(spatial){
      P.headR=base.headR.slice();
      P.headR[1]+=P.W[1]-base.W[1];
    }
    return P;
  };
  YY.drawCharacter = function (ctx, p, look, o = {}) {
    const art=YY.CharacterArt?.profile(look);
    o={...o,art:o.art||art,identity:o.identity||YY.CharacterArt?.motionFor(p,look)};
    const base = o.pose || pose(p, o.time || 0, o);
    let P = o.pose || (o.showcase && YY.CharacterArt ? YY.CharacterArt.displayPose(p,o.time||0,look,base) : base);
    if(look.identity==='pupil')P=YY.pupilPose(P,p,o.serveReady);
    const lw = 0.0115;
    const flat = o.flat || null;
    if(!flat&&p.cupDealer){
      look={...look,skin:'#354457',skin2:'#172331',shirt:'#145468',shirt2:'#142c45',shorts:'#182033',
        trim:'#ffd28a',stripe:'#e39c44',sock:'#284151',stockings:'#213447',dress:false,skirt:false,tank:false};
    }
    if(!flat&&!p.cupDealer&&YY.CharacterSprites?.rig2D(ctx,look,P,{
      gazeX:o.gazeX,gazeY:o.gazeY,time:o.time||0,mood:o.mood,focus:!!p.swing,quality:o.quality??1,
      vx:p.vx||0,vy:p.vy||0,dir:p.dir||1,
      smash:!!P.smash||P.style==='halfsmash',strain:P.motion?.strain||0,
      tired:p.stamina==null?0:clamp((28-p.stamina)/28,0,1),
      serveReady:!!o.serveReady,spring:o.spring,idx:p.idx||0,
      courtProfile:o.courtProfile&&!o.showcase,
      back:Number.isFinite(P.spinAngle)&&Math.cos(P.spinAngle)<-.15,
      shoe:look.shoeArt||look.marketTier>=0?index=>{
        ctx.save();ctx.scale(1,-1);shoe(ctx,P[index?'F2':'F1'],P[index?'K2':'K1'],look,lw,null,o.shoePulse||0,o.time,!p.onGround,!!o.showcase,P.footRoll?.[index]);ctx.restore();
      }:null
    })){
      if(!o.hideRacket&&P.showRacket!==false&&!o.mechanical)racket(ctx,P,look,lw,null,o.glow||0,o.racketPulse||0);
      if(o.inkReady&&!o.mechanical){const h=YY.racketHead(P);ctx.save();ctx.translate(h[0],h[1]);ctx.scale(1,-1);YY.SkillFX?.inkRacket?.(ctx,0,0,1/42,o.time||0,-P.Rk);ctx.restore();}
      if((p.cnt?.circus?.flameBlade||0)>0&&!o.mechanical){const h=YY.racketHead(P);ctx.save();ctx.translate(h[0],h[1]);ctx.scale(1,-1);YY.SkillFX?.circusFlameRacket?.(ctx,0,0,1/42,o.time||0,-P.Rk,o.quality!==0);ctx.restore();}
      YY.CharacterSprites.grip2D(ctx,look,P);
      return P;
    }
    const bw = (art?.limb || (look.slim ? 0.82 : look.buff ? 1.22 : 1))*1.08;
    const hs = (YY.CharacterArt?.headScale(look)||1)*(1+((art?.head||1)-1)*.3);
    const dark = (c) => (flat ? flat : shade(c, 0.90));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if(look.identity==='pupil'&&!flat){
      const bx=P.N[0]-.28,by=P.N[1]-.43;
      ctx.fillStyle='#e7b947';ctx.strokeStyle='#815329';ctx.lineWidth=.014;
      YY.rr(ctx,bx,by,.25,.35,.065);ctx.fill();ctx.stroke();
      ctx.fillStyle='#75c6ba';YY.rr(ctx,bx+.03,by+.03,.19,.15,.035);ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff1bc';ctx.beginPath();ctx.arc(bx+.13,by+.12,.035,0,Math.PI*2);ctx.fill();
    }
    // 后腿
    if (!flat && look.marketTier >= 6) YY.MarketArt?.back(ctx,P,look,p,o);
    (YY.CharacterArt?.limb||jointFallback)(ctx,P.H2,P.K2,P.F2,[.086,.096,.054,.072,.042].map(v=>v*bw),dark(look.stockings||look.skin),flat?null:look.outline,lw);
    if (!flat) limb(ctx, [lerp(P.K2[0], P.F2[0], 0.72), lerp(P.K2[1], P.F2[1], 0.72)], P.F2, 0.05, 0.047, shade(look.sock, 0.85), null, lw, look.outline);
    shoe(ctx, P.F2, P.K2, look, lw, flat ? flat : null, o.shoePulse || 0, o.time, !p.onGround,!!o.showcase,P.footRoll?.[1]);
    // Resting hands can come in front of the shirt to actually hold a prop.
    const freeArm=()=>{
    (YY.CharacterArt?.limb||jointFallback)(ctx,P.S2,P.E2,P.W2,[.058,.068,.040,.052,.034].map(v=>v*bw),dark(look.skin),flat?null:look.outline,lw);
    if (!flat) {
      if (!look.tank) limb(ctx, P.S2, [lerp(P.S2[0], P.E2[0], 0.38), lerp(P.S2[1], P.E2[1], 0.38)], 0.066 * bw, 0.056 * bw, look.shirt2, null, lw, look.outline);
      if(look.marketTier>=4){YY.MarketArt?.limb(ctx,P.S2,P.E2,look,'shoulder');YY.MarketArt?.limb(ctx,P.E2,P.W2,look,'arm');}
      ctx.fillStyle = dark(look.skin);
      if(!P.freeFront){if(YY.CharacterArt?.hand)YY.CharacterArt.hand(ctx,P.E2,P.W2,look,P.freeGesture||false);else{ctx.beginPath();ctx.arc(P.W2[0],P.W2[1],.04,0,Math.PI*2);ctx.fill();}}
    }
    };
    if(!P.freeFront)freeArm();
    // 发尾（在头后）
    const scaleHead = (fn) => { if (hs === 1) return fn(); ctx.save(); ctx.translate(P.hd[0], P.hd[1] - 0.06); ctx.scale(hs, hs); ctx.translate(-P.hd[0], -(P.hd[1] - 0.06)); fn(); ctx.restore(); };
    // 短裤
    if(!look.skirt)shortsPanel(ctx,P.H2,P.K2,.10*bw,shade(look.shorts,.88),look,lw,flat);
    // 躯干
    torso(ctx, P, look, lw, flat, o.f);
    // 前腿
    (YY.CharacterArt?.limb||jointFallback)(ctx,P.H1,P.K1,P.F1,[.090,.101,.056,.077,.044].map(v=>v*bw),flat||look.stockings||look.skin,flat?null:look.outline,lw);
    if (!flat) limb(ctx, [lerp(P.K1[0], P.F1[0], 0.72), lerp(P.K1[1], P.F1[1], 0.72)], P.F1, 0.051, 0.048, look.sock, null, lw, look.outline);
    shoe(ctx, P.F1, P.K1, look, lw, flat ? flat : null, o.shoePulse || 0, o.time, !p.onGround,!!o.showcase,P.footRoll?.[0]);
    if(!look.skirt)shortsPanel(ctx,P.H1,P.K1,.108*bw,look.shorts,look,lw,flat);
    if (!flat && !look.skirt) {
      // 短裤侧条
      const tk = mixPoint(P.H1,P.K1,.48);
      ctx.strokeStyle = look.stripe; ctx.lineWidth = 0.022;
      ctx.beginPath(); ctx.moveTo(P.H1[0] - 0.02, P.H1[1] + 0.05); ctx.lineTo(tk[0] - 0.05, tk[1]); ctx.stroke();
      if (look.prison) YY.MarketArt?.prisonLegs(ctx, P, look, o.time || 0);
    }
    if(look.dress||look.skirt||['bow','star'].includes(art?.detail)){
      const x=P.H[0],y=P.H[1],sway=clamp(p.vx||0,-5,5)*.006,hem=look.dress?.18:.25;
      ctx.beginPath();ctx.moveTo(x-.14,y+.025);ctx.lineTo(x+.15,y+.025);ctx.quadraticCurveTo(x+.21+sway,y-.12,x+hem+.01+sway,y-.30);ctx.quadraticCurveTo(x,y-.34,x-hem+.01+sway,y-.30);ctx.closePath();const skirtColor=look.dress?look.shirt:look.shorts,skirt=ctx.createLinearGradient(x-.22,y,x+.25,y-.3);skirt.addColorStop(0,shade(skirtColor,.94));skirt.addColorStop(.38,shade(skirtColor,1.10));skirt.addColorStop(1,skirtColor);ctx.fillStyle=flat||skirt;ctx.fill();
      if(!flat){ctx.strokeStyle=look.outline;ctx.lineWidth=lw;ctx.stroke();ctx.strokeStyle=look.trim;ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(x-hem+.015+sway,y-.29);ctx.quadraticCurveTo(x,y-.325,x+hem-.005+sway,y-.29);ctx.stroke();}
    }
    // 头
    if (flat) {
      ctx.fillStyle = flat;
      ctx.beginPath(); ctx.arc(P.hd[0], P.hd[1]+(YY.CharacterArt?.style.headLift||0), YY.CharacterArt?.style.head2D||.14, 0, Math.PI * 2); ctx.fill();
    } else if(p.cupDealer&&YY.drawDealerMask){
      YY.drawDealerMask(ctx,P,p,o);
    } else {limb(ctx,P.N,[P.hd[0],P.hd[1]-.07],.046,.043,look.skin2,null,lw,look.outline);scaleHead(() => YY.CharacterArt?.head2D?YY.CharacterArt.head2D(ctx,P,look,o):head(ctx,P,look,o,lw));}
    if(!flat && look.marketTier>=3)scaleHead(()=>YY.MarketArt?.visor(ctx,P,look));
    // 持拍手（最前）
    (YY.CharacterArt?.limb||jointFallback)(ctx,P.S,P.E,P.W,[.064,.074,.043,.056,.036].map(v=>v*bw),flat||look.skin,flat?null:look.outline,lw);
    if (!flat) {
      // 护腕
      wristband(ctx,P,look,lw);
      // 袖口
      if (!look.tank) limb(ctx, P.S, [lerp(P.S[0], P.E[0], 0.35), lerp(P.S[1], P.E[1], 0.35)], 0.07 * bw, 0.06 * bw, look.shirt, null, lw, look.outline);
      if(look.marketTier>=4){YY.MarketArt?.limb(ctx,P.S,P.E,look,'shoulder');YY.MarketArt?.limb(ctx,P.E,P.W,look,'arm');}
    }
    if(P.freeFront)freeArm();
    if (!o.hideRacket && P.showRacket!==false) {
      if(!flat && look.marketTier>=5 && YY.MarketArt) YY.MarketArt.racket(ctx,P,look,o,p.buff?.rocketReady>0);
      else if(!o.mechanical)racket(ctx, P, look, lw, flat, o.glow || 0, o.racketPulse || 0);
      if(!flat&&o.inkReady&&!o.mechanical){const h=YY.racketHead(P);ctx.save();ctx.translate(h[0],h[1]);ctx.scale(1,-1);YY.SkillFX?.inkRacket?.(ctx,0,0,1/42,o.time||0,-P.Rk);ctx.restore();}
      if(!flat&&(p.cnt?.circus?.flameBlade||0)>0&&!o.mechanical){const h=YY.racketHead(P);ctx.save();ctx.translate(h[0],h[1]);ctx.scale(1,-1);YY.SkillFX?.circusFlameRacket?.(ctx,0,0,1/42,o.time||0,-P.Rk,o.quality!==0);ctx.restore();}
    }
    // Fingers close around the grip; small seams make the hand readable.
    if(!flat){ctx.strokeStyle=look.skin2;ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(P.W[0]-.026,P.W[1]-.018);ctx.lineTo(P.W[0]+.015,P.W[1]-.023);ctx.stroke();}
    if(!flat&&art?.detail==='knee'){
      ctx.save();ctx.translate(P.K1[0]+.02,P.K1[1]-.01);ctx.rotate(-.3);ctx.fillStyle='#ead5b6';YY.rr(ctx,-.045,-.025,.09,.05,.01);ctx.fill();ctx.strokeStyle='#c29d78';ctx.lineWidth=.005;ctx.stroke();ctx.restore();
    }
    if(!flat&&art?.detail==='tape')limb(ctx,mixPoint(P.S,P.E,.6),mixPoint(P.S,P.E,.76),.047,.044,'#d9e8d9',null,lw*.4,look.shirt2);
    // Props sit in the palms; the fingers overlap their lower edge.
    if(o.showcase&&!flat)YY.CharacterArt?.showcaseAccessory(ctx,P,look,o.time||0);
    if(P.freeFront&&!flat)YY.CharacterArt?.hand(ctx,P.E2,P.W2,look,P.freeGesture||false);
    // 手
    ctx.fillStyle = flat || look.skin;
    if(!flat&&YY.CharacterArt?.hand)YY.CharacterArt.hand(ctx,P.E,P.W,look,P.showRacket!==false?{gesture:'grip',angle:P.Rk}:P.handGesture||true);else{ctx.beginPath();ctx.arc(P.W[0],P.W[1],.04,0,Math.PI*2);ctx.fill();}
    if (!flat && look.prison) YY.MarketArt?.prisonCuffs(ctx, P, look, o.time || 0);
    return P;
  };

  /** 拍头中心（局部坐标） */
  YY.racketHead = (P) => [P.W[0] + Math.cos(P.Rk) * RK_OFF * (P.rs || 1), P.W[1] + Math.sin(P.Rk) * RK_OFF * (P.rs || 1)];

  /** Full-body key art shares the playable model and authored personal gesture. */
  // 立绘背景：深色底 → 角色色光晕 → 运动斜线 → 身份徽记水印 → 地平线与投影。
  // 全部由角色配色推导，20 人同一套版式、不同气质；文字与人物都压在暗背景上，
  // 不再出现整张粉色/浅蓝的平涂。
  YY.illustrationBackdrop=function(g,look,width,height){
    const W=width,H=height,tone=look.shirt,tone2=look.shirt2||shade(tone,.7),trim=look.trim||'#f3d9a4';
    const base=g.createLinearGradient(0,0,W*.35,H);
    base.addColorStop(0,shade(tone2,.42));base.addColorStop(.5,shade(tone2,.30));base.addColorStop(1,shade(tone2,.20));
    g.fillStyle=base;g.fillRect(0,0,W,H);
    // 角色色光晕，压在头肩之后。
    const glow=g.createRadialGradient(W*.52,H*.3,0,W*.52,H*.3,W*.62);
    glow.addColorStop(0,YY.tint(shade(tone,1.06),.22));glow.addColorStop(.42,YY.tint(tone,.11));glow.addColorStop(1,'#00000000');
    g.fillStyle=glow;g.fillRect(0,0,W,H);
    // 斜向运动带：三条宽窄不同的斜切色块，形成层次。
    g.save();
    for(const [u,w,a]of[[.18,.30,.05],[.58,.17,.07],[.82,.10,.05]]){
      g.fillStyle=tone;g.globalAlpha=a;g.beginPath();
      g.moveTo(W*u,H);g.lineTo(W*(u+w),H);g.lineTo(W*(u+w)+W*.42,0);g.lineTo(W*u+W*.42,0);g.closePath();g.fill();
    }
    g.restore();
    // 球路弧线：两道细弧从右下扫向中心，暗示挥拍轨迹。
    g.save();g.strokeStyle=trim;g.lineWidth=Math.max(1,W*.004);
    for(const [r,o]of[[W*.9,.10],[W*1.12,.06]]){g.globalAlpha=o;g.beginPath();g.ellipse(W*.98,H*.98,r,r*.78,0,Math.PI*1.08,Math.PI*1.52);g.stroke();}
    g.restore();
    // 身份徽记水印。
    const motif=YY.CharacterArt?.profile(look)?.motif||'wing';
    g.save();g.globalAlpha=.075;g.strokeStyle=trim;g.fillStyle=trim;
    g.translate(W*.7,H*.24);YY.CharacterArt?.emblem(g,motif,0,0,W*.3,trim);g.restore();
    // 地面：一条暗带 + 透视线，给站姿一个落脚面。
    const floor=g.createLinearGradient(0,H*.72,0,H);floor.addColorStop(0,'#00000000');floor.addColorStop(1,'#00000055');
    g.fillStyle=floor;g.fillRect(0,H*.72,W,H*.28);
    g.save();g.strokeStyle='#ffffff';g.globalAlpha=.07;g.lineWidth=1;
    for(let i=-3;i<=3;i++){g.beginPath();g.moveTo(W*.5+i*W*.1,H*.74);g.lineTo(W*.5+i*W*.34,H);g.stroke();}
    g.restore();
    // 浮尘：确定性分布的亮点，不随时间闪烁。
    g.save();
    for(let i=0;i<18;i++){const x=((i*97)%100)/100*W,y=((i*61+17)%100)/100*H*.92,r=i%5===0?W*.006:W*.0028;g.fillStyle=i%3?trim:'#ffffff';g.globalAlpha=.06+(i%4)*.05;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
    g.restore();
    // 压角：左上标题区与底部名牌区更暗，保证文字可读。
    const top=g.createLinearGradient(0,0,0,H*.24);top.addColorStop(0,'#00000066');top.addColorStop(1,'#00000000');g.fillStyle=top;g.fillRect(0,0,W,H*.24);
  };
  YY.characterIllustration=function(look,width=360,height=460){
    const c=YY.platform.createCanvas();c.width=width;c.height=height;const g=c.getContext('2d');
    YY.illustrationBackdrop(g,look,width,height);
    YY.CharacterArt.fitFigure(g,look,width*.035,height*.015,width*.93,height*.905,.4);
    // 名牌：色条 + 姓名，左下角。
    const pad=width*.075,plateH=Math.max(16,height*.058),py=height-plateH-pad*.9;
    g.save();
    g.fillStyle=YY.tint(shade(look.shirt2||"#12222e",.42),.75);YY.rr(g,pad*.7,py,width-pad*1.4,plateH,plateH*.28);g.fill();
    g.fillStyle=look.trim||'#f3d9a4';g.fillRect(pad*.7,py+plateH*.28,Math.max(2,width*.006),plateH*.44);
    g.fillStyle='#fff8e9';g.textBaseline='middle';g.font=YY.canvasFont(Math.round(plateH*.52), 700);
    g.fillText(look.name,pad*.7+plateH*.34,py+plateH*.52);
    g.restore();
    if(YY.CharacterSprites&&!YY.CharacterSprites.ready(look,'portrait'))YY.CharacterSprites.watch(look,'portrait',()=>{
      const painted=YY.characterIllustration(look,width,height);g.clearRect(0,0,width,height);g.drawImage(painted,0,0);
    });
    return c;
  };

  /** 头像：与立绘同一套头与配色，深色底 + 角色色光 + 肩线，小尺寸也能看清表情。 */
  YY.portrait = function (look, size) {
    const c=YY.platform.createCanvas();c.width=c.height=size;const g=c.getContext('2d'),a=YY.CharacterArt?.acting(look)||{tilt:0,hip:0,expression:'confident'};
    if(YY.CharacterSprites?.avatar(g,look,size))return c;
    const tone=look.shirt,tone2=look.shirt2||shade(tone,.7),trim=look.trim||'#f3d9a4';
    const bg=g.createLinearGradient(0,0,size,size);bg.addColorStop(0,shade(tone2,.46));bg.addColorStop(1,shade(tone2,.26));g.fillStyle=bg;g.fillRect(0,0,size,size);
    const glow=g.createRadialGradient(size*.5,size*.42,0,size*.5,size*.42,size*.62);
    glow.addColorStop(0,YY.tint(shade(tone,1.05),.27));glow.addColorStop(.6,YY.tint(tone,.09));glow.addColorStop(1,'#00000000');g.fillStyle=glow;g.fillRect(0,0,size,size);
    g.save();g.globalAlpha=.1;g.strokeStyle=trim;g.lineWidth=size*.012;
    for(let i=0;i<3;i++){g.beginPath();g.moveTo(size*(.1+i*.28),size);g.lineTo(size*(.34+i*.28),0);g.stroke();}g.restore();
    // 肩与领口：和立绘同一躯干色，给头像一个“半身像”的底。
    g.save();g.translate(size*.5,size*1.06);g.rotate(a.tilt*.22);g.scale(size*.58,size*.58);
    const torso=g.createLinearGradient(-.5,0,.5,0);torso.addColorStop(0,shade(tone,.72));torso.addColorStop(.45,tone);torso.addColorStop(1,shade(tone,1.12));
    g.fillStyle=look.tank?look.skin:torso;g.beginPath();g.moveTo(-1.0,.26);g.quadraticCurveTo(-1.02,-.62,-.4,-.78);g.quadraticCurveTo(0,-.55,.4,-.78);g.quadraticCurveTo(1.02,-.62,1.0,.26);g.closePath();g.fill();
    g.strokeStyle=shade(tone2,.7);g.lineWidth=.05;g.stroke();
    if(look.tank){
      YY.CharacterArt.vectorPath(g,'M-.70 -.42 Q0 -.06 .70 -.42 L.88 .26 L-.88 .26 Z',torso,look.outline,.028);
      g.strokeStyle=tone;g.lineWidth=look.dress?.065:.16;g.beginPath();g.moveTo(-.48,-.70);g.lineTo(-.53,-.30);g.moveTo(.48,-.70);g.lineTo(.53,-.30);g.stroke();
    }
    g.strokeStyle=trim;g.lineWidth=.075;g.beginPath();g.moveTo(-.42,-.74);g.quadraticCurveTo(0,-.34,.42,-.74);g.stroke();
    g.globalAlpha=.9;YY.CharacterArt?.emblem(g,YY.CharacterArt.profile(look).motif,-.62,-.34,.11,trim);g.globalAlpha=1;g.restore();
    g.save();g.translate(size*.5,size*.49);g.rotate(a.tilt*.4);g.scale(size*.294,size*.294);
    if(YY.CharacterArt)YY.CharacterArt.head(g,look,{expression:a.expression,turn:a.hip,time:.4,gaze:a.tilt*2});else{g.scale(1/.147,-1/.147);head(g,{hd:[0,0],N:[0,-.15]},look,{time:.4,mood:'focus'},.009);}
    g.restore();
    const vign=g.createRadialGradient(size*.5,size*.5,size*.34,size*.5,size*.5,size*.72);
    vign.addColorStop(0,'#00000000');vign.addColorStop(1,'#00000055');g.fillStyle=vign;g.fillRect(0,0,size,size);
    YY.CharacterSprites?.watch(look,'avatar',img=>{g.clearRect(0,0,size,size);g.drawImage(img,0,0,size,size);});
    return c;
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
