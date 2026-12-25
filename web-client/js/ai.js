/* 羽跃对决 · AI 与击球点求解（练习提示共用）
 * AI 与玩家的移动速度、跳跃、体力完全一致；难度只影响反应、判断误差、回位与球路选择。
 */
(function (G) {
  'use strict';
  const YY = G.YY;
  const C = YY.C;
  const { clamp, gauss, rand, yunhengRules } = YY;

  const JUMP_LEAD = 0.38; // 起跳到击球的时间
  const jumpH = (t, k) => C.JUMP_V * (k || 1) * t - 0.5 * C.G * t * t;

  /** 在给定肩高下，使球处于甜区圆环上所需的站位（相对球的水平偏移） */
  function standFor(px, py, dir, shoulderY) {
    const dy = clamp(py - shoulderY, -0.8, 0.82);
    const h = Math.sqrt(Math.max(0, C.ARM * C.ARM - dy * dy));
    return px - dir * Math.max(h, 0.15);
  }
  const travel = (dist, mv) => (dist < 0.08 ? 0 : dist / (C.MOVE * (mv || 1)) + 0.12);

  /**
   * 为选手 idx 寻找来球的可击球点。
   * prefs: 允许的击球段，按优先级 ['smash','over','low']
   * 返回 {band, standX, tContact(绝对时间), jumpAt, y}
   */
  YY.findContact = function (match, idx, prefs, extraErr, flightTime) {
    const p = match.players[idx];
    const s = match.shuttle;
    if (!s.live || s.netHit) return null;
    const published=match.pred;
    const usePath=published?.pts?.length&&Number.isFinite(published.t0)&&!published.hidden&&Number.isFinite(published.t);
    const horizon=published?.hidden ? .26 : 5;
    const sim=usePath?published:YY.simulate(s.x,s.y,s.vx,s.vy,horizon,true,s.netHit,match.flightEnv?.()??match.env,s);
    const elapsed=usePath?Math.max(0,match.time-published.t0):0;
    const now = match.time;
    const side = p.side, dir = p.dir;
    const st = p.st || {};
    const rt = flightTime || ((t) => (match.realT ? match.realT(t) : t)); // 缓时技能：换算真实时间
    const jv = match.jumpVelocity ? match.jumpVelocity(p) : C.JUMP_V * (st.jump || 1);
    // 疲劳会降低移动速度：判断能否赶到击球点时按当前体能计算
    const mvK = match.maxSpeed ? match.maxSpeed(p) / C.MOVE : st.move || 1;
    const jh = jv * JUMP_LEAD - 0.5 * C.G * JUMP_LEAD * JUMP_LEAD;
    const bands = {
      smash: { lo: 2.85 + (jh - jumpH(JUMP_LEAD)), hi: 3.3 + (jh - jumpH(JUMP_LEAD)), ideal: 3.08 + (jh - jumpH(JUMP_LEAD)), sh: C.SHOULDER + jh, lead: JUMP_LEAD },
      over: { lo: 1.85, hi: 2.3, ideal: 2.15, sh: C.SHOULDER, lead: 0.04 },
      low: { lo: 0.32, hi: 1.85, ideal: 99, sh: C.SHOULDER, lead: 0.04 },
    };
    for (const name of prefs) {
      if (name === 'smash' && match.costMul && p.stamina <
          C.JUMP_COST * match.costMul(p, true) + C.SMASH_COST * match.costMul(p, false)) continue;
      const b = bands[name];
      let best = null, bestScore = 1e9;
      for (const pt of sim.pts) {
        if (pt.t-elapsed < 0.05) continue;
        const dd = side * pt.x;
        if (dd < 0.3 || dd > C.X_FAR + 0.6) continue;
        if (pt.y < b.lo || pt.y > b.hi) continue;
        const sx = standFor(pt.x, pt.y, dir, b.sh);
        const sd = clamp(side * sx, C.X_NEAR, C.X_FAR);
        if (Math.abs(sd - side * sx) > 0.35) continue;
        const need = travel(Math.abs(side * sd - p.x), mvK) + b.lead;
        if (need > rt(pt.t-elapsed)) continue;
        // 高段选最接近理想高度；低段选最早（最高）可达点
        const score = b.ideal < 50 ? Math.abs(pt.y - b.ideal) : pt.t;
        if (score < bestScore) { bestScore = score; best = { pt, sx: side * sd }; }
      }
      if (best) {
        const tC = now + rt(best.pt.t-elapsed);
        return {
          band: name, standX: best.sx + (extraErr || 0), tContact: tC,
          jumpAt: name === 'smash' ? tC - JUMP_LEAD : null, y: best.pt.y, x: best.pt.x,
          landX: sim.landX, landT: now + rt(Math.max(0,sim.t-elapsed)),
        };
      }
    }
    return { band: 'none', standX: clamp(side * sim.landX, C.X_NEAR, C.X_FAR) * side, tContact: now + rt(Math.max(0,sim.t-elapsed)), jumpAt: null, landX: sim.landX, landT: now + rt(Math.max(0,sim.t-elapsed)) };
  };

  const LEVELS = {
    // brain：战术大脑（打空当、反跑、调动体能、球路变化、发球针对）的使用概率
    easy: { react: 0.36, err: 0.75, timing: 0.055, recover: 0.6, recDelay: 0.3, smash: 0.15, tactical: 0.3, read: 0, judgeOut: 0.45, serveQ: 0.5, longServe: 0.7, brain: 0, name: '简单' },
    normal: { react: 0.25, err: 0.5, timing: 0.036, recover: 0.85, recDelay: 0.16, smash: 0.62, tactical: 0.65, read: 0.45, judgeOut: 0.8, serveQ: 0.72, longServe: 0.55, brain: 0.2, name: '普通' },
    boss: { react: 0.2, err: 0.36, timing: 0.027, recover: 0.93, recDelay: 0.1, smash: 0.75, tactical: 0.8, read: 0.65, judgeOut: 0.88, serveQ: 0.8, longServe: 0.5, brain: 0.45, name: '强敌' },
    hard: { react: 0.15, err: 0.24, timing: 0.018, recover: 1, recDelay: 0.05, smash: 0.88, tactical: 0.9, read: 0.85, judgeOut: 0.95, serveQ: 0.88, longServe: 0.45, brain: 0.6, name: '困难' },
    // 噩梦：反应与手感接近极限，几乎每拍都在算你的站位、移动方向和体能
    nightmare: { react: 0.1, err: 0.13, timing: 0.011, recover: 1, recDelay: 0.02, smash: 0.9, tactical: 0.98, read: 1, judgeOut: 0.99, serveQ: 0.94, longServe: 0.4, brain: 1, name: '噩梦' },
  };
  YY.AI_LEVELS = LEVELS;
  // 决策频率、空间误差、连招与资金管理分档；不改变能量、冷却或球员速度。
  const SKILL_LEVELS = YY.AI_SKILL_LEVELS = {
    easy: { interval:.34, precision:.32, chance:.48, combo:0, reserve:0 },
    normal: { interval:.20, precision:.18, chance:.72, combo:1, reserve:12 },
    boss: { interval:.15, precision:.12, chance:.84, combo:2, reserve:16 },
    hard: { interval:.10, precision:.07, chance:.93, combo:2, reserve:20 },
    nightmare: { interval:.065, precision:.035, chance:1, combo:3, reserve:24 },
  };

  // Personalities change choices and positioning, never the player's physics.
  // Every strength leaves a readable opening; difficulty still controls execution.
  const STYLES = YY.AI_STYLES = {
    xiaoguan:{name:'写生还原',tip:'记下对手的脚步和起拍，等他重演',weakness:'换移动方向或换一种起拍',clear:1.23,drop:1.48,smash:.86,jump:.94,home:0,delay:0,read:1},
    linyu:{name:'踩点封线',tip:'踩点抢高球，架拍守另一侧',weakness:'打到步点和拦拍之间的空位',clear:1.35,drop:1.45,smash:.9,jump:.8,home:0,delay:0,read:1},
    muqiu:{name:'花谱育种',tip:'记三拍育种，拍花过网，按序挂藤',weakness:'避开成熟花株，地面回球避藤',clear:1.25,drop:1.55,smash:.75,jump:.8,home:-.25,delay:0,read:1},
    pupil:{name:'课间捣蛋',tip:'网底球读站位弹起，钻网抢拍，粉笔换座位',weakness:'起跳躲换座位，挑高越过串门的小学生',clear:1.1,drop:2,smash:.35,jump:.5,home:-1.15,delay:0,read:1},
    lingfeng: { name: '均衡变奏', tip: '高远与吊球交替，抓半场球进攻', weakness: '用连续变速打乱他的回位', clear: 1.1, drop: 1, smash: 1, jump: 1, home: 0, delay: 0, read: 1 },
    canglan: { name: '耐心拉锯', tip: '深高远过渡，体力充足才进攻', weakness: '提前上网，抢他的保守过渡球', clear: 1.9, drop: .8, smash: .6, jump: .65, home: .35, delay: .04, read: .8, reserve: 55 },
    xiaohong: { name: '几何折球', tip: '反射板连弹加速，借棱镜打彩虹球', weakness: '避开反射板，盯住最后一次转角', clear: .65, drop: .75, smash: 2.6, jump: 1.35, home: -.15, delay: .25, read: .55 },
    ranran: { name: '蝶域控网', tip: '穿花抢网，截流后搓放与扑压，挑深再压短', weakness: '高远压后场，边线绕开固定蝶域', clear: .7, drop: 2.8, smash: .35, jump: .35, home: -.65, delay: .07, read: .7 },
    ruibao: { name: '锅台连携', tip: '地板起锅选长短，回锅保馅后连续反攻', weakness: '提早截击回旋球，调动两侧，跳过地面震波', clear: 2, drop: 1.1, smash: .45, jump: .4, home: .25, delay: .05, read: .8, reserve: 35 },
    xingxing: { name: '追网抢攻', tip: '吊球后跟进，抢网前高球', weakness: '等她前压，再推挑到后场', clear: .8, drop: 2.1, smash: .85, jump: .65, home: -.45, delay: 0, read: .8 },
    dingding: { name: '快节奏调动', tip: '前后交替，偏爱平快球路', weakness: '高远拉长节奏，等他提前前压', clear: 1.3, drop: 1.4, smash: .7, jump: .75, home: -.15, delay: 0, read: .9 },
    lu: { name: '后场突袭', tip: '先高远稳住，再突然点杀', weakness: '贴网短球让他离开舒服的后场', clear: 1.5, drop: .65, smash: 1.5, jump: .8, home: .6, delay: .14, read: .65 },
    tianchu: { name: '虚实变换', tip: '避免重复球路，抓站位变化', weakness: '用深球限制选择，保持回位耐心', clear: 1.1, drop: 1.5, smash: 1.2, jump: 1, home: 0, delay: .06, read: 1.05 },
    houzi: { name: '腾云摆阵', tip: '藤弓守线选长短，驾云回球后再追一拍', weakness: '绕开藤弓，拉开两拍落点，等追云机会结束', clear: 1.2, drop: 1.2, smash: .7, jump: .45, home: .15, delay: .12, read: .9 },
    laochen: { name: '数据控球', tip: '记录你的落点，球路稳定少失误', weakness: '突然加力：他的回球偏轻，压不住重杀', clear: 1.4, drop: 1.4, smash: .45, jump: .7, home: 0, delay: .02, read: 1.15 },
    guoge: { name: '投机爆发', tip: '平时省力过渡，看到机会球就全力重扣', weakness: '多拉几个长回合，他的体能先撑不住', clear: 1.4, drop: .7, smash: 1.9, jump: 1.1, home: .3, delay: .2, read: .6, reserve: 45 },
    bobo: { name:'骨翼猎手',tip:'高台连续高点压制，猎航追球接骨尾俯冲',weakness:'调动离开高台，留意猎航剩余羽片',clear:1.3,drop:1,smash:1.2,jump:1.2,home:.2,delay:.04,read:.9 },
    miaomiao: { name:'踏风流转',tip:'空地滑步积旋，转体俯冲抢拍，精准流转换追击',weakness:'骗出空滑与俯冲，打落地空当',clear:1.2,drop:1.4,smash:1.1,jump:1,home:0,delay:0,read:1 },
    mage: { name:'折纸反击',tip:'接球借力，纸镖抢节奏，滑翔拉开长短变化',weakness:'慢吊减少借力，展翼前截击，提防收翼急落',clear:1.3,drop:1.4,smash:1.1,jump:.9,home:0,delay:0,read:1.05 },
    nan: { name:'回羽剪辑',tip:'慢镜接球，近深换位，快进抢节奏',weakness:'看到快进箭头就提前启动，尽量守住前后场中间',clear:1.3,drop:1.4,smash:.8,jump:.9,home:0,delay:.04,read:1.15 },
    zhuzhu:{name:'虚实险线',tip:'完美回球蓄墨，回眸诱导，对手回击爆墨后争角',weakness:'逼迫勉强出手，用远处装置接附墨球',clear:1.3,drop:1.8,smash:.7,jump:.7,home:0,delay:.02,read:1},
    sun:{name:'篮板压哨',tip:'欧洲步切入，篮板二次进攻，等待最后一秒',weakness:'绕开篮板，用高球拖过压哨窗口',clear:1.4,drop:1,smash:1.5,jump:1.2,home:.2,delay:.02,read:.8},
    dong:{name:'云端负载',tip:'过载消耗，迷雾藏球，熔断接重球反压',weakness:'短球卸负载，留意雾线，慢吊骗掉反压',clear:1.9,drop:1.1,smash:.6,jump:.6,home:.25,delay:.03,read:1.1},
    zhu: { name: '读球控场', tip: '观察重复球路，提前守住落点', weakness: '打破连续同类球，突然改变前后节奏', clear: 1.5, drop: 1.6, smash: .45, jump: .35, home: 0, delay: .08, read: 1.25 },
    tengzong: { name: '马戏飞人', tip: '飞索掠场空翻抢点，踩球垫球并借火圈叠喝彩', weakness: '提前识破飞索弧线并拉开他与彩球、火圈的距离', clear: 1.15, drop: 1.35, smash: 1.25, jump: 1.15, home: -.05, delay: 0, read: 1.05 },
  };

  // Read a visible skill by what it changes in the next exchange. Classification
  // supplies priorities; each skill still goes through its own legal-use predicate.
  const roles={};
  for(const [role,ids] of Object.entries({
    cover:'yihan yuyue tafeng tongyin huichao tangqiu hongxian shensuo xuanpai youyou jieli meida shuizhong dianbu jieli_jump liubai ouzhou rongzai nuoxiang feisuo',
    court:'fengkou fanshe pingyi dangteng haomao fuzhi yueqiu biaozhi jibei gongwei gongdan tianan jiaoyan fanlun qianhua xingyin caiqiu huoquan',
    attack:'jixie liansha jihui shihua dingzhou qiuyou zipao jiewang diban huiguo baozi zhongli jindou qiquan yimo weichui bianpai jiaban feibai luokuan kongjie gaifeng hecai',
    disrupt:'chaolai yueliang xingmen zangshu yati shuangji jiepan jingxiang jiezou tingyixia jingmo kuorong lingxin dixia chuanmen huanzuo',
    build:'dishui biaochi hudie zheteng yekong rizhi qiandao canying kandong gongxiu lvyue moyun guance kejian jiyao wuhou suxieben ganggan tongqin sanbu yipai luchao jiebi'
  }))for(const id of ids.split(' '))roles[id]=role;
  const skillRole=(m,id)=>id==='youyou'&&m.courtMode!=='3d'?'attack':roles[id];
  YY.aiSkillRoles=Object.freeze(roles);
  // A device's useful court coverage, in metres. Ignore cosmetic entities,
  // concealed decoys, worn-out props and anything outside the target half.
  const coverage={paperPuppet:1.45,paperCart:1.05,paperStage:1.1,mini:1.15,clone:1.25,
    geoPlane:1.3,board:.9,wind:1.05,mouthFlower:1.15,vineNet:.86,pane:.94};
  class AI {
    constructor(match, idx, level, character) {
      this.m = match;
      this.i = idx;
      this.L = LEVELS[level] || LEVELS.normal;
      this.SL = SKILL_LEVELS[level] || SKILL_LEVELS.normal;
      this.character = character || 'lingfeng';
      this.style = STYLES[this.character] || STYLES.lingfeng;
      this.seenHit = -1;
      this.plan = null;
      this.homeD = 3.1;
      this.homeAt = 0;
      this.serveWait = rand(0.7, 1.4);
      this.serveBtn = null;
      this.lastServeT = -1;
    }
    get p() { return this.m.players[this.i]; }

    // Stick with a plan for one point. A successful pattern can carry over;
    // losing with it encourages a change without prescribing the next shot.
    planPoint() {
      const m=this.m, mine=m.score[this.i], theirs=m.score[1-this.i];
      const samePoint=this.pointTotal===mine+theirs;
      if (samePoint && (m.phase!=='rally' || m.rally<this.nextVariation)) return;
      const weights={length:this.style.clear, net:this.style.drop, pace:this.style.smash};
      if (this.p.stamina < 40) weights.length *= 1.8;
      if (this.tactic) weights[this.tactic] *= !samePoint && mine>this.pointScore ? 1.5 : .32;
      this.tactic=YY.pick(weights);
      this.nextVariation=(samePoint?m.rally:0)+Math.floor(rand(5,10));
      if(samePoint)return;
      this.pointTotal=mine+theirs; this.pointScore=mine;
      this.serveBtn=null;
      this.servePowerGoal=rand(.34,.83);
    }

    chooseServe() {
      const planned=this.rival?.serve(this);
      if(planned)return this.lastServe=planned;
      const depth=Math.abs(this.opponent().x), read=this.L.read;
      const long=clamp(this.L.longServe + this.style.home*.16 + (3.1-depth)*read*.15, .18,.82);
      const w={clear:long, drop:1-long};
      if (this.m.serveMeterFor.includes(this.i) && this.L.smash>0) w.smash=.09+.18*this.L.tactical;
      if (this.tactic==='net') w.drop*=1.4;
      if (this.tactic==='length') w.clear*=1.4;
      if (this.tactic==='pace' && w.smash) w.smash*=2;
      if (this.lastServe && w[this.lastServe]) w[this.lastServe]*=.65;
      return this.lastServe=YY.pick(w);
    }

    serveStroke() {
      if (!this.serveBtn) this.serveBtn=this.chooseServe();
      const meter=this.m.serveMeter();
      const goal=this.m.serveMeterFor.includes(this.i)?this.servePowerGoal:.5;
      if (Math.abs(meter-goal) > .04+(1-this.L.serveQ)*.35 && this.m.serveT<2.4) return null;
      return this.serveBtn;
    }

    press(btn, aim) { this.m.inputs[this.i].presses.push(aim == null ? { btn } : { btn, aim }); }

    moveTo(x, tol) {
      const p = this.p;
      const dx = x - p.x;
      const t = tol || 0.06;
      const inp = this.m.inputs[this.i];
      if (Math.abs(dx) < t) inp.move = 0;
      else inp.move = clamp((dx * p.dir) / 0.35, -1, 1);
      // 标志桶挡在要去的方向上：跳过去
      const cone = this.m.ents && this.m.ents.find(e => e.k === 'cone' && e.o !== this.i);
      if (cone && p.onGround && inp.move && Math.abs(p.x - cone.x) < 0.55 && Math.sign((cone.x - p.x) * p.dir) === Math.sign(inp.move) && Math.abs(x - p.x) > Math.abs(cone.x - p.x)) this.press('jump');
    }

    clubBlind() {
      const m=this.m,p=this.p,vision=YY.clubVisibility?.(m,this.i);
      const hidden=vision?.hidden||vision?.noHint;
      if(hidden){
        if((p.cnt?.club?.inkBlind||p.buff.prismGlare>0)&&p.kit?.act.includes('rongzai')&&m.canUse(p,p.kit.act.indexOf('rongzai'))&&!m.clubReady(p,'rongzai'))this.castId('rongzai');
        if(!this.blindClub){this.blindClub=true;this.blindStand={x:Number.isFinite(this.plan?.standX)?this.plan.standX:p.side*this.homeD,z:Number.isFinite(this.plan?.standZ)?this.plan.standZ:p.z||0};}
        if(m.courtMode==='3d')this.moveTo3D(this.blindStand.x,this.blindStand.z,.65);else this.moveTo(this.blindStand.x,.2);
        return true;
      }
      if(this.blindClub){this.blindClub=false;this.plan=null;this.reactAt=m.time+this.L.react*.35;this.react3D=this.reactAt;}
      const d=this.opponent().cnt?.club?.decoy;
      if(d&&this.clubDecoyHit!==m.hitCount){this.clubDecoyHit=m.hitCount;if(Math.random()>.3+this.L.read*.5)this.clubBait={x:p.side*clamp(p.side*(d.x+d.vx*.3),.7,6.2),z:clamp(d.z+(d.vz||0)*.3,-2.5,2.5),until:m.time+.16+(.8-this.L.read)*.12};}
      if(d&&this.clubBait?.until>m.time){if(m.courtMode==='3d')this.moveTo3D(this.clubBait.x,this.clubBait.z,.85);else this.moveTo(this.clubBait.x,.15);return true;}
      return false;
    }
    opponent() { const p=this.m.players[1-this.i];return YY.teacherApparent?.(this.m,p,this.i)||p; }
    observeSkill(e) {
      const m=this.m,opponent=m.players[1-this.i];
      if(e.p!==opponent.idx||!m.skillsOn||!(e.type==='skill'||e.type==='skillProc'||e.type==='hit'&&e.skill))return;
      const id=e.id||e.skill;
      if(!roles[id]||YY.SKILLS[id]?.stealth||YY.teacherConcealed?.(m,opponent)||this.clubVisionHidden())return;
      this.tell={role:skillRole(m,id),seen:m.time,until:m.time+2.5,point:m.score.join('/')};
    }
    clubVisionHidden(){
      const m=this.m;
      return m.shuttle.hide||m.shuttle.veil>0||YY.clubVisibility?.(m,this.i).hidden;
    }
    visibleTell(){
      const t=this.tell,m=this.m;
      return t&&m.time>=t.seen+this.L.react&&m.time<t.until&&m.score.join('/')===t.point?t.role:null;
    }
    // Score two court depths (and opposite lanes in 3D) against actual cover.
    // Only plan an alternative when a visible prop or skill creates an opening.
    counterTarget(){
      const m=this.m,p=this.p;
      if(!m.skillsOn||this.L.read<=0||this.clubVisionHidden())return null;
      const o=this.opponent(),spatial=m.courtMode==='3d',tell=this.visibleTell();
      if(this.counterAt===m.time)return this.counterChoice;
      const defenders=m.ents.filter(e=>e.o===o.idx&&coverage[e.k]&&e.n!==0&&e.t>0&&e.x*o.side>0);
      if(!defenders.length&&!tell)return null;
      let best=null;
      const half=m.halfOf(o.idx);
      for(const deep of [false,true])for(const z of spatial?[-1.75,1.75]:[0]){
        const x=o.side*(deep?half-.95:1.15);
        const dist=q=>Math.hypot(x-q.x,spatial?z-(q.z||0):0);
        const anticipated={x:o.x+clamp(o.vx*.22,-.8,.8),z:(o.z||0)+clamp((o.vz||0)*.22,-.8,.8)};
        let score=dist(anticipated)*.45;
        for(const d of defenders)score-=Math.max(0,2.8-dist(d)/coverage[d.k])*1.55;
        if(tell==='attack'&&!deep)score+=.8;
        if(tell==='cover'&&deep)score+=.45;
        if(tell==='disrupt'&&deep)score+=.55;
        if(!best||score>best.score)best={x,z,deep,score};
      }
      this.counterAt=m.time;return this.counterChoice=best;
    }
    skillPriority(id,{lost,incoming,afterHit,planGap}){
      const m=this.m,role=skillRole(m,id),p=this.p,other=this.opponent();
      const urgent=incoming&&(lost||planGap>1.65||m.shuttle.speed>17);
      if(role==='cover')return urgent?3.2:p.stamina<35?1.2:-.6;
      if(role==='court')return afterHit?2.4:urgent?-1.5:1;
      if(role==='attack')return incoming&&!lost&&(m.shuttle.y>2||other.land>0)?2.5:0;
      if(role==='disrupt')return afterHit||Math.hypot(other.vx,other.vz||0)>2.2?2:0;
      return urgent?-2:afterHit?1.8:.4;
    }
    update(dt) {
      const m = this.m, p = this.p, s = m.shuttle, L = this.L;
      const inp = m.inputs[this.i];
      this.rival?.observe(this);
      this.planPoint();
      if (this.rival?.hold(this)) return;
      if(this.schoolAI(dt))return;
      this.motionQueued = false;
      if (m.phase === 'serve') {
        this.plan = null;
        if (m.skillsOn && p.kit && !m.serving) this.thinkPre();
        if (m.server === this.i) {
          inp.move = 0;
          if (m.serving) return;
          if (m.serveT < this.lastServeT) this.serveWait = rand(0.7, 1.4);
          this.lastServeT = m.serveT;
          if (m.serveT < this.serveWait) return;
          const btn=this.serveStroke();
          if (btn) this.press(btn);
        } else this.moveTo(p.side * (this.rival?.receiveDepth() ?? 2.9));
        return;
      }
      if (m.phase !== 'rally') { this.moveTo(p.side * 3); return; }

      if(this.clubBlind())return;
      this.rival?.track(this);
      const toss = s.selfToss === this.i;
      if (m.hitCount !== this.seenHit) {
        if (s.live && s.lastHitter !== this.i && m.pred && !m.pred.hidden && !this.clubVisionHidden()) (this.oppZones = (this.oppZones || []).slice(-3)).push(p.side * m.pred.landX < 3.35);
        this.seenHit = m.hitCount;
        this.plan = null;
        if (s.lastHitter !== this.i || toss) {
          this.reactAt = m.time + (toss ? 0.02 : L.react * rand(0.8, 1.25));
          this.err = toss ? 0 : gauss() * L.err;
          if (s.shot === 'tumble') this.reactAt += 0.05;
          if (m.entsOf('shadow').some(e => e.o !== this.i)) this.reactAt += 0.05; // 残影晃了一下
          this.resid = gauss() * L.err * (0.3 + Math.min(1, s.speed / 18) * 0.5);
          // 体能管理：聪明的对手只在体力富余、或对手已失位时才起跳重杀
          const o = this.opponent(), open = o.slow > 0 || !o.onGround || Math.abs(o.x) < 2.6 || o.stamina < 30;
          const reserve = Math.max(this.style.reserve || 0, L.brain * (open ? 22 : 48));
          this.wantSmash = toss || (Math.random() < clamp(L.smash * this.style.jump, 0, .95) && p.stamina >= reserve);
          if(this.rival){
            this.rival.receive(this,toss);
            if(!toss)this.wantSmash=this.rival.jump(this,this.wantSmash);
          }
        } else this.setHome();
      }

      const incoming = s.live && !s.netHit && (s.lastHitter !== this.i || toss);
      if(m.entOf('geoDash',this.i)){this.plan=null;return;}

      if (s.live && s.ctl && s.ctl.k!=='geoLine') { // 折线使用已公开的出口预测；其他控球先到附近等。
        if (m.skillsOn && p.kit) this.thinkSkill(false);
        const c = s.ctl;
        if (c.k === 'cradle' && c.o === this.i) { this.moveTo(p.side * this.homeD, 0.15); return; } // 持球：边走边看站位
        if (c.k === 'relay' && c.o === this.i) { if (c.to !== 'clone') this.moveTo(c.P[2][0] - p.dir * 0.55, 0.08); else inp.move = 0; return; } // 接力：站到落点下面等球
        if (!(c.o === this.i && c.k === 'orbit')) this.moveTo(p.side * clamp(Math.abs(s.x) + (c.k === 'stick' ? 1.0 : 0.6), 1.0, 4.5), 0.1);
        return;
      }
      if (p.fooled && !incoming) { // 假回球：被骗着往假球的落点挪了几步
        p.fooled = false;
        const f = m.ents.find(e => e.k === 'fake' && e.o !== this.i&&!YY.mirageMotionReadable(e));
        if (f && Math.random() < 0.45 - this.L.read * 0.3) this.fakeChase = { id:f.id,x: p.side * clamp(p.side * (p.x + (f.vx * p.side > 0 ? 1.2 : -1.2)), 1, 5.5), until: m.time + 0.45 };
      }
      // 试炼的救球技能需要本拍的可达点和剩余时间，不能把尚未计算的计划当作失位。
      if(this.rival && incoming && !this.plan && m.time>=this.reactAt && !p.cnt.cloud && !p.cnt.nv?.platform && !m.newcomerEnt(p,'yimo'))this.makePlan();
      if (m.skillsOn && p.kit && p.kit.act.length) this.thinkSkill(incoming);
      if (this.dirtyBait(incoming)) return;
      if (this.motionQueued) { this.plan = null; return; }
      if (p.cnt.vine) { this.plan = null; return; }
      if (p.cnt.cloud || m.newcomerEnt?.(p,'yimo') || p.cnt.nv?.platform || (p.cnt.fling != null && !p.onGround)) { this.airShot(incoming); return; }
      // 机械回收：收招那一下往回带一步，把球拍收回来（不是每次都想得起来）
      const rc = p.cnt.recall;
      if (rc && !rc.done && this.recallSeen !== rc) { this.recallSeen = rc; this.recallTry = Math.random() < 0.45 + L.tactical * 0.4; }
      if (rc && !rc.done && this.recallTry) { inp.move = -rc.ref; return; }
      // 长拍伸着、悠悠甩在外面：站定，别把拍头带偏
      const dv = m.entOf('pole', this.i) || m.entOf('yoyo', this.i);
      if (dv && dv.k === 'pole' && dv.ph < 2) { inp.move = 0; return; }
      if (!incoming) {
        if(this.fakeChase){const fake=m.ents.find(e=>e.id===this.fakeChase.id);if(!fake||YY.mirageMotionReadable(fake))this.fakeChase=null;}
        if (this.fakeChase && m.time < this.fakeChase.until) this.moveTo(this.fakeChase.x, 0.1);
        else if (m.time >= this.homeAt) this.moveTo(p.side * this.homeD, 0.12 + L.brain * 0.13); // 回位后站稳：少挪碎步，回合中才能回气
        else inp.move = 0;
        return;
      }
      if (m.time < this.reactAt) {
        // 尚未判断出来球：维持惯性
        return;
      }
      if (p.fooled) {
        p.fooled=false;this.plan=null;this.reactAt=Math.max(this.reactAt||0,m.time+this.L.react*.6);
        const fake=m.ents.find(e=>e.k==='fake'&&e.o!==this.i&&e.mirage&&!YY.mirageMotionReadable(e));
        if(fake&&Math.random()>this.L.read)this.mirrorChase={id:fake.id,until:m.time+.55-this.L.read*.25};
      }
      if(this.mirrorChase){
        const fake=m.ents.find(e=>e.id===this.mirrorChase.id);
        if(fake&&!YY.mirageMotionReadable(fake)&&m.time<this.mirrorChase.until){this.moveTo(p.side*clamp(p.side*fake.lx,.7,m.halfOf(this.i)-.3),.1);return;}
        this.mirrorChase=null;this.plan=null;
      }
      if (p.replan) { p.replan = false; if (this.plan && !this.plan.swung) this.plan.replanAt = m.time; } // 闪现后按新位置重新规划
      const cur = this.plan;
      const commit = cur && !cur.leave ? (cur.band === 'smash' ? cur.jumpAt : cur.swingAt) : 1e9;
      if (!cur || (m.time >= cur.replanAt && (m.time < commit - 0.22 || this.rival && cur.band==='none'))) this.makePlan();
      const pl = this.plan;
      if (!pl) return;
      if (pl.leave) { this.moveTo(p.side * this.homeD, 0.2); return; }
      this.moveTo(pl.standX, 0.05);
      if(this.rival && (pl.band==='none'||this.rival.waitForLift(pl)))return;
      if (pl.band === 'smash' && !pl.jumped && pl.jumpAt != null && m.time >= pl.jumpAt + pl.jumpErr) {
        if (p.onGround) this.press('jump');
        pl.jumped = true;
      }
      if (!pl.swung && m.time >= pl.swingAt) {
        pl.swung = true;
        this.shotMod = 0;
        const btn = this.decideShot(pl);
        // Only bias a shot when already in position; do not abandon a chase.
        if (Math.abs(pl.standX - p.x) < .12 && this.character === 'dingding' && btn === 'clear') this.shotMod = .6;
        if (this.shotMod && Math.abs(pl.standX - p.x) < .2) { pl.modUntil = m.time + C.SW_W1; pl.mod = this.shotMod; }
        this.press(btn,pl.aim);
      }
      // 击球瞬间的方向键：向网 = 平高 / 劈吊 / 杀短；向后 = 杀深
      if (pl.modUntil > m.time && Math.abs(pl.standX - p.x) < .5) inp.move = pl.mod;
    }

    /** 脏数据球：看上去和真球一样，读球差的对手会被它骗去挪步、挥拍（每只球每一段只上一次当） */
    dirtyBait(incoming) {
      const m = this.m, p = this.p, s = m.shuttle, d = m.ents && m.ents.find(e => e.k === 'dirty' && e.o !== this.i && p.side * e.x > 0.2 && e.vx * p.side > -0.5);
      if (!d) return false;
      const key = d.id + ':' + d.n, memo = this.dirtyMemo || (this.dirtyMemo = {});
      if (memo.k !== key) { memo.k = key; memo.bite = Math.random() < clamp(0.6 - this.L.read * 0.4, 0.12, 0.6); }
      if (!memo.bite) return false;
      const pl = this.plan;
      if (incoming && pl && !pl.swung && pl.swingAt - m.time < 0.45) return false; // 真球马上到：顾不上
      const gap = Math.hypot(d.x - (p.x + p.dir * 0.6), d.y - (p.y + C.SHOULDER));
      if (!incoming || !pl) this.moveTo(p.side * clamp(p.side * (d.lx ?? d.x) + 0.6, 0.8, m.halfOf(this.i)), 0.1);
      if (gap < 0.75 && d.vy < 0.5 && !p.swing && p.cooldown <= 0) { memo.bite = false; this.press(d.y > 2.2 ? 'smash' : d.y > 1.3 ? 'clear' : 'drop'); }
      return !incoming;
    }

    // 特殊腾空不能沿用从地面起跳的计划；预测挥拍甜点时刻的实际肩高。
    airShot(incoming) {
      const m = this.m, p = this.p, s = m.shuttle, cl = p.cnt.cloud;
      this.plan = null;
      if (!incoming) { const pad=m.newcomerEnt?.(p,'jibei'); this.moveTo(pad?.x??p.side*this.homeD,.16); return; }
      if (s.ctl || p.swing || p.cooldown > 0 || m.time < this.reactAt) { m.inputs[this.i].move=0; return; }
      const t = C.SW_SWEET, pr = YY.simulate(s.x, s.y, s.vx, s.vy, t + .03, true, s.netHit, m.physEnv());
      const k = pr.pts.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
      let x = p.x + p.vx * t, y = Math.max(0, p.y + p.vy*t - .5*C.G*t*t);
      if (cl) { const d=Math.hypot(cl.tx-p.x,cl.ty-p.y), f=Math.min(1,11*t/(d||1)); x=p.x+(cl.tx-p.x)*f; y=p.y+(cl.ty-p.y)*f; }
      else {
        const wing=m.newcomerEnt?.(p,'yimo'),pad=m.newcomerEnt?.(p,'jibei'),elapsed=m.time-(m.pred?.t0??m.time),speed=m.maxSpeed(p);
        // Aim at a reachable future contact, not the ball while it is still on the other side.
        const target=(m.pred?.pts||[]).find(q=>{const left=m.realT(q.t-elapsed),sx=q.x-p.dir*.55,inside=pad&&Math.abs(sx-pad.x)<=1.05,shoulder=inside?(pad.raised?1.25:0)+C.SHOULDER:C.SHOULDER;return left>.1&&p.side*q.x>.3&&Math.abs(sx-p.x)/speed+.08<left&&q.y>(wing?.6:shoulder-.7)&&q.y<(wing?4:shoulder+.9);});
        this.moveTo(target?target.x-p.dir*.55:(m.pred?.landX??k.x)-p.dir*.55,.12);
        if(wing)y=clamp(k.y-C.SHOULDER-.25,Math.max(.04,p.y-3.8*t),Math.min(2.1,p.y+3.5*t));else if(p.cnt.nv?.platform)y=p.y;
      }
      const gap=Math.hypot(k.x-x-p.dir*.65,k.y-y-C.SHOULDER-.35);
      if (gap < .6 && p.side*k.x > .1) this.press(k.y >= C.SMASH_MIN_Y && p.stamina > 18 ? 'smash' : 'clear');
    }

    makePlan() {
      const m = this.m, p = this.p, L = this.L;
      const old = this.plan;
      if (old) this.err = this.err * 0.5 + this.resid * 0.5;
      const canSmash = this.wantSmash && p.stamina >= C.JUMP_COST * m.costMul(p, true) + C.SMASH_COST * m.costMul(p, false);
      let prefs = canSmash ? ['smash', 'over', 'low'] : ['over', 'low'];
      if (old && old.band && old.band !== 'none') prefs = prefs.slice(Math.max(0, prefs.indexOf(old.band)));
      let c = YY.findContact(m, this.i, prefs, this.err, this.rival?.flightTime);
      if (!c) { this.plan = null; return; }
      // 判断出界：明显出界则放球
      const out = Math.abs(c.landX) > (m.halfOf ? m.halfOf(this.i) : C.HALF) + 0.25 && Math.sign(c.landX) === p.side;
      if (out && (old ? old.leave : Math.random() < L.judgeOut)) {
        this.plan = { leave: true, replanAt: m.time + 0.3 };
        return;
      }
      if(this.rival)c=this.rival.contact(this,c);
      const swingAt = c.tContact - C.SW_SWEET + gauss() * L.timing * (c.intercept ? .45 : 1);
      this.plan = {
        band: c.band, standX: c.standX, tContact: c.tContact, y: c.y, x: c.x,
        jumpAt: c.jumpAt, jumpErr: gauss() * L.timing * 0.6,
        swingAt: old && old.swung ? old.swingAt : swingAt,
        swung: old ? old.swung : false,
        jumped: old ? old.jumped : false,
        replanAt: m.time + (this.rival && c.band==='none' ? .05 : .16),
      };
      if (c.band === 'none') this.plan.swingAt = c.tContact - 0.2;
    }

    decideShot(pl) {
      const pattern=this.rival?.shot(this,pl);
      if(pattern)return pattern;
      const target=this.counterTarget();
      if(target&&Math.random()<this.L.read*.83&&!pl.leave){
        this.shotMod=target.deep?.35:-.3;return target.deep?'clear':'drop';
      }
      const m=this.m, history=m.history[this.i];
      if(m.rally>=6 && history.length>=3 && !m.sk?.netUp && pl.band!=='none'){
        const last=history.slice(-3);
        if(last.every(k=>k===last[0]) && Math.random()<.5+.3*this.L.tactical){
          if(last[0]==='clear'){
            this.shotMod=pl.y>1.5?.75:0;
            return pl.y>2 && this.p.stamina>28 && Math.random()<this.L.smash*.7?'smash':'drop';
          }
          if(last[0]==='drop'){this.shotMod=.65;return 'clear';}
        }
      }
      const smart = Math.random() < this.L.brain * .76 ? this.brainShot(pl) : null;
      if (smart) return smart;
      return this.basicShot(pl);
    }

    /**
     * 战术大脑：根据对手站位、移动方向、是否失去平衡、双方体能决定球路。
     * 返回按键（可同时设定 this.shotMod 改变球路细节）；没有明确机会时返回 null，交给常规判断。
     */
    brainShot(pl) {
      const m = this.m, p = this.p, L = this.L, o = this.opponent();
      if (m.sk && m.sk.netUp > 0.2) return 'clear';
      if (m.ents && m.ents.length) return null; // 场上有技能装置：交给原有的针对逻辑
      const oD = Math.abs(o.x), oV = o.vx * o.dir; // oV > 0：对手正在向网前移动
      const h = pl.y != null ? pl.y : m.shuttle.y, myD = Math.abs(pl.x != null ? pl.x : p.x);
      const myTired = p.stamina < (C.STAM_LOW || 22) + 8, oTired = o.stamina < (C.STAM_FRESH || 45);
      const offBalance = o.slow > 0 || !o.onGround || o.land > 0 || (o.swing && o.swing.t > C.SW_W1);
      const cost = C.SMASH_COST * m.costMul(p, false);
      const canKill = h >= 1.78 && myD < 1.9 && p.stamina >= cost * 0.35;
      // 1) 网前高球：直接扑死
      if (canKill) return 'smash';
      // 2) 起跳点：对手失位或站位靠前就重杀，并朝空当（远离对手的一侧）压
      if (pl.band === 'smash' && !p.onGround) {
        if (p.stamina >= cost && (offBalance || oD < 3.4 || oTired || Math.random() < 0.55)) {
          this.shotMod = oD < 3.4 ? -0.8 : 0.8; return 'smash';
        }
        this.shotMod = oD > 4 ? 0.7 : 0; return oD > 4 ? 'drop' : 'clear';
      }
      // 3) 反跑：对手正往前冲就打他身后，往后退就吊网前
      if (Math.abs(oV) > 1.6) {
        if (oV > 0) { if (h >= 1.7) this.shotMod = oD < 2.6 ? 0.7 : 0; return 'clear'; }
        if (h >= 1.7) this.shotMod = 0.7; return 'drop';
      }
      // 4) 自己体能吃紧：打又高又深的高远，给自己站稳回气的时间
      if (myTired && h >= 1.0) { this.shotMod = 0; return 'clear'; }
      // 5) 高点但没起跳：对手靠后就劈吊 / 点杀，靠前就平高压底线
      if (pl.band === 'over') {
        if (oD > 4.3) { if (p.stamina >= cost * 0.35 && Math.random() < 0.4) { this.shotMod = -0.7; return 'smash'; } this.shotMod = 0.7; return 'drop'; }
        if (oD < 2.7) { this.shotMod = 0.7; return 'clear'; }
        if (offBalance && p.stamina >= cost * 0.35) return 'smash';
      }
      // 6) 对手体能告急：前后对角调动，逼他折返跑
      if (oTired || L.brain >= 1) {
        const last = m.history[this.i][m.history[this.i].length - 1];
        if (oD > 3.6 || last === 'clear') { if (h >= 1.7) this.shotMod = 0.7; return 'drop'; }
        return 'clear';
      }
      // 7) 低手球：对手压在网前就推/挑后场，退在后场就放网
      if (pl.band === 'low') {
        if (myD < 2.4 && h >= 1.1 && oD < 3) { this.shotMod = 0.7; return 'clear'; } // 推后场
        return oD > 3.4 ? 'drop' : 'clear';
      }
      return null;
    }

    basicShot(pl) {
      const m = this.m, p = this.p, L = this.L;
      const opp = this.opponent();
      const oppD = Math.abs(opp.x);
      const d = Math.abs(pl.x != null ? pl.x : p.x);
      const myLast = m.history[this.i].slice(-2);
      const hist = m.history[this.i];
      // habitAfter：新秀要看连续 3 次同类才反制，公开 2 次，大师看最近 3 拍能识破套路。
      const habit = Math.max(2, Math.min(4, L.habitAfter || 2));
      const repeated = habit > 2
        ? hist.length >= habit && hist.slice(-habit).every(k => k === hist[hist.length - 1])
        : myLast.length === 2 && myLast[0] === myLast[1];
      let w;
      // 第七关的释放强度：开场前几分主动给几次可以接住的球，让玩家看见构筑兑现。
      if (this.showcaseLeft == null) this.showcaseLeft = this.showcase || 0;
      if (this.showcaseLeft > 0 && m.score[0] + m.score[1] < 4 && hist.length < 3 && Math.random() < .55) {
        this.showcaseLeft--;
        return 'clear';
      }
      const tactical = Math.random() < L.tactical;
      // 应对技能装置：防火墙升起就挑高越墙；对面立着反射板时少打平快的杀球
      if (m.sk && m.sk.netUp > 0.2 && Math.random() < 0.55 + L.read * 0.45) return 'clear';
      const board = m.ents && m.ents.some(e => e.k === 'board' && e.o !== this.i) && Math.random() < 0.5 + L.read * 0.4;
      if (pl.band === 'smash' && board) return Math.random() < 0.5 ? 'clear' : 'drop';
      if (pl.band === 'smash') {
        const attack = p.stamina >= C.SMASH_COST * m.costMul(p, false) && !p.onGround;
        w = { clear: 1, drop: 1, smash: attack ? 4 : 0 };
      } else if (pl.band === 'over') {
        if (tactical) {
          if (oppD > 4.3) w = { drop: 3, clear: 0.8, smash: 0.4 };
          else if (oppD < 2.6) w = { clear: 3, drop: 0.4, smash: 0.6 };
          else w = { clear: 1.5, drop: 1.4, smash: 0.7 };
        } else w = { clear: 0.55, drop: 0.3, smash: 0.15 };
      } else {
        const nearNet = Math.abs(p.x) < 2.3;
        if (tactical) {
          if (nearNet) w = oppD > 3.6 ? { drop: 3, clear: 1 } : { clear: 3, drop: 0.6 };
          else w = { clear: 3, drop: oppD > 4.3 ? 1.2 : 0.4 };
        } else w = { clear: 0.65, drop: 0.35 };
      }
      const style = this.style;
      for (const key of ['clear', 'drop', 'smash']) if (w[key]) w[key] *= style[key];
      if (this.tactic==='net') w.drop*=1.7;
      if (this.tactic==='length') w.clear*=1.7;
      if (this.tactic==='pace' && w.smash) w.smash*=1.6;
      const last=myLast[myLast.length-1];
      if (last && myLast.length===2 && last===myLast[0] && w[last]) w[last]*=.65;
      // A net specialist converts a loose high net ball instead of lifting it.
      if (d < 1.9 && pl.y >= 1.78 && p.stamina >= C.SMASH_COST * m.costMul(p, false) * .35) {
        w.smash = (w.smash || .2) + (this.character === 'xingxing' ? 4 : 1.2);
      }
      if (p.stamina < (style.reserve || 30)) { w.clear *= 2; w.smash = (w.smash || 0) * .2; }
      // Movement specialists alternate depth; the feint player avoids repetition.
      if (['dingding', 'tianchu','zhuzhu'].includes(this.character) && myLast.length) {
        const last = myLast[myLast.length - 1];
        if (last === 'clear') w.drop *= 1.8;
        if (last === 'drop') w.clear *= 1.8;
      }
      // 高手会避免连续同一球路
      if (L.read > 0.5 && repeated) {
        const k = myLast[0] === 'clear' ? 'clear' : myLast[0] === 'drop' ? 'drop' : null;
        if (k && w[k]) w[k] *= 0.35;
      }
      if(p.cnt?.club?.overload){w.drop*=2.5;if(w.smash)w.smash*=.25;}
      if (board && w.smash) w.smash *= 0.15;
      // 对面网前蹲着小猴：少放网前，多挑高；中场小猴：少打平快的杀球
      const mini = m.ents && m.ents.find(e => e.k === 'mini' && e.o !== this.i && !e.used);
      if (mini && Math.random() < 0.45 + L.read * 0.45) { if (mini.mid) { if (w.smash) w.smash *= 0.2; } else { if (w.drop) w.drop *= 0.15; w.clear = (w.clear || 0.5) * 1.3; w.smash = (w.smash || 0) * 1.5; } }
      if(m.courtMode!=='3d'&&m.entOf('reel',p.idx)&&w.clear)w.clear*=3.5;
      const shot=YY.pick(w);
      if (pl.y>1.5 && shot!=='smash') {
        // A forward stroke shifts a clear into a drive or a drop into a slice.
        this.shotMod=Math.random() < (this.tactic==='pace' ? .72 : .26) ? .72 : 0;
      }
      return shot;
    }

    /** 按技能 id 找到对应的按键并发动（aim：+1 向网 / -1 向后） */
    castId(id, aim) {
      const p = this.p, slot = p.kit ? p.kit.act.indexOf(id) : -1;
      const m=this.m,input=m.inputs[this.i];
      if(slot<0||p.skillCd>0||this.queuedCastAt===m.time&&input.presses.some(pr=>pr.btn==='skill'||pr.btn==='skill2'))return false;
      const recast=YY.skillRecastReady(m,p,id);
      if(recast&&id==='ouzhou'&&(!p.onGround||p.cnt.club?.dash||input.presses.some(pr=>pr.btn==='jump')))return false;
      if(!recast&&(!m.canUse(p,slot)||m.castCheck(p,id)))return false;
      if(m.courtMode==='3d'&&this.plan&&['yuyue','tangqiu','dianbu','jieli_jump','ouzhou'].includes(id)){
        const dx=(this.plan.standX-p.x)*p.dir,dz=(this.plan.standZ??p.z)-p.z,n=Math.hypot(dx,dz);
        if(n>.15){input.move=dx/n;input.strafe=dz/n;}
      }
      this.queuedCastAt=m.time;
      this.press(slot ? 'skill2' : 'skill', aim);
      if (['jindou','huiguo','meida','yimo'].includes(id)) this.motionQueued = true;
      this.lastSkill = id;
      if (this.storySkillInterval) this.storySkillAt = this.m.time + this.storySkillInterval;
      this.skillWait = null;
      return true;
    }
    /** 一分只评估一次发球准备，保留防守能量，并避开已布置的装置。 */
    thinkPre() {
      const m = this.m, p = this.p, o = this.opponent();
      if (this.storySkillInterval && m.time < (this.storySkillAt ?? this.storySkillInterval)) return;
      if (this.preDone === m.score.join()) return;
      this.preDone = m.score.join();
      if (Math.random() > 0.35 + this.L.tactical * .5) return;
      const slot = p.kit.act.indexOf('ganggan');
      if (slot >= 0 && p.market?.coins >= 240 && !p.market.bet && m.canUse(p,slot) && !m.castCheck(p,'ganggan') && (p.stamina >= 60 || p.stamina > o.stamina))return this.castId('ganggan');
      if(this.SL.combo<1)return;
      const candidates=p.kit.act.filter((id,i)=>YY.skillPlacementOpen(m,id)&&m.canUse(p,i)&&
        (!this.rival||this.rival.pre(id))&&
        !YY.skillRecastReady(m,p,id)&&!m.castCheck(p,id)&&p.energy-YY.skillEnergyCost(p,id)>=this.SL.reserve&&
        !m.ents.some(e=>e.o===p.idx&&e.sid===id&&e.t>0));
      const setupValue=id=> {
        const next=YY.aiSkillPartner[id];
        const chain=next&&p.kit.act.includes(next)&&this.SL.combo>=2&&p.energy>=YY.skillEnergyCost(p,id)+YY.skillEnergyCost(p,next);
        return (chain?2:0)+Number(roles[id]==='court');
      };
      candidates.sort((a,b)=>setupValue(b)-setupValue(a)||YY.skillEnergyCost(p,a)-YY.skillEnergyCost(p,b));
      if(candidates.length)this.castId(candidates[0],this.skillAim(candidates[0]));
    }

    /** 何时发动技能：先处理正在进行中的第二段，再按每个技能的使用时机判断 */
    thinkSkill(incoming) {
      const m = this.m, p = this.p, s = m.shuttle, pl = this.plan, o = this.opponent(), b = p.buff, c = s.ctl;
      if(incoming&&b.jifeng>0&&!p.onGround&&!p.cnt.airJ&&p.vy<.8&&s.y>p.y+2.25&&p.side*s.x>0&&Math.hypot(s.x-p.x,(s.z||0)-(p.z||0))<1.8)this.press('jump');
      if(this.rival && (this.rival.followup(this,incoming)||incoming && (pl?.leave || m.time<this.reactAt)))return;
      if(this.schoolTactics(incoming))return;
      if(!p.swing&&!p.shotQueue3D&&p.cooldown<=0&&m.jawInReach(p)&&(!incoming||m.racketGap(p,s.x,s.y)>2.3)){
        this.press('clear');return;
      }
      const has = (id) => p.kit.act.includes(id);
      // 球到对面后观察站位。守网时放长，退守底线才收线。
      if(m.courtMode!=='3d'&&has('youyou')&&p.skillCd<=0&&YY.skillRecastReady(m,p,'youyou')&&
          s.x*p.dir<1.65&&s.y>.75&&o.side*o.x>3.5&&m.pred?.landX*p.dir>3.6){
        return this.castId('youyou');
      }
      const planGap=pl?Math.hypot(pl.standX-p.x,m.courtMode==='3d'?(pl.standZ??p.z)-p.z:0):0;
      // 先准备、正常挥拍；二段移动拥有数秒窗口。
      if(p.skillCd<=0&&m.newcomerEnt){
        const pad=m.newcomerEnt(p,'jibei');if(pad&&p.cnt.nv?.platform&&incoming&&s.y<2.15&&pad.raised)return this.castId('jibei');if(pad&&p.cnt.nv?.platform&&incoming&&s.y>2.9&&!pad.raised)return this.castId('jibei');
        const n=id=>m.newcomerEnt(p,id),step=n('dianbu');
        if(!this.rival&&step&&!n('splitBurst')&&m.time>=step.cool&&incoming&&pl&&planGap>1.35)return this.castId('dianbu',{x:Math.sign((pl.standX-p.x)*p.dir),y:0});
        const turn=n('jieli_jump');if(turn&&!turn.dived&&turn.age>.22&&!p.onGround&&p.y>.45&&incoming&&s.y<p.y+1.4&&planGap<2&&this.SL.combo)return this.castId('jieli_jump',{x:Math.sign(s.x-p.x)*p.dir,y:0});
        const curve=n('bianpai');if(curve&&incoming&&curve.age>.5&&m.time>(this.curveAt||0)){const mode=o.side*o.x<3.1?1:-1;if(curve.mode!==0&&curve.mode!==mode){this.curveAt=m.time+1.4;return this.castId('bianpai');}}
        const replay=n('yipai'), depth=o.side*o.x;
        if(replay&&incoming&&this.SL.combo&&this.filmAimHit!==m.hitCount&&Math.abs(depth-3.5)>.85){
          const mode=depth<3.5?1:-1;
          if(replay.mode!==mode){this.filmAimHit=m.hitCount;return this.castId('yipai',{x:mode,y:0});}
        }
      }
      if(p.skillCd<=0&&m.clubReady){
        const r=id=>m.clubReady(p,id),step=r('ouzhou'),fog=r('kuorong'),risk=r('luokuan');
        if(!this.rival&&step?.second&&!p.cnt.club?.dash&&incoming&&planGap>.7&&p.onGround)return this.castId('ouzhou');
        if(fog&&!fog.lowered&&s.live&&!s.netHit&&!c&&s.lastHitter===p.idx&&s.x*o.side>.08&&
           s.y>yunhengRules.fog.lowered&&s.y<fog.height+.15&&m.racketGap(o,s.x,s.y)>1.1&&
           (p.cnt.club.cache>0||fog.t>1.2))return this.castId('kuorong');
        if(risk&&incoming&&this.clubRiskHit!==m.hitCount){const desired=Math.abs(o.x)>3.7?'net':'line';if(risk.mode!==desired){this.clubRiskHit=m.hitCount;return this.castId('luokuan');}}
      }
      if(p.skillCd<=0&&c?.k==='vineBow'&&!c.miniId&&c.o===this.i&&c.t<.42)return this.castId('dangteng',{x:Math.abs(o.x)<3?-1:1,y:0});
      if(p.skillCd<=0&&m.entOf('cloudRest',this.i)&&incoming&&!c&&(!pl||pl.band==='none'||pl.tContact-m.time>.35))return this.castId('jindou');
      const gateFirst = c && c.k === 'orbit' && c.t > .65 && this.SL.combo && has('xingmen') && m.entsOf('gate').length<2 && (YY.skillRecastReady(m,p,'xingmen')||m.canUse(p, p.kit.act.indexOf('xingmen')));
      if(c?.k==='orbit'&&c.o===this.i&&!c.escape&&!gateFirst&&p.skillCd<=0&&has('yueliang')){
        if(((c.spun||0)>=(this.SL.combo?5.3:2.1)||c.t<.8)&&YY.moonForecast(m,p,false).good)return this.castId('yueliang');
      }
      if (p.skillCd > 0 || m.time < (this.skillThinkAt || 0)) return;
      this.skillThinkAt = m.time + (this.rival ? this.rival.interval(this,incoming) : this.SL.interval);
      if (incoming && m.time < ((m.courtMode==='3d'?this.react3D:this.reactAt) || 0)) return;
      if(incoming&&!c&&!s.hide&&!(s.veil>0)){
        // Use the same second press as the player, leading a reachable intercept.
        const lead=.16*m.shuttleScale(),x=s.x+s.vx*lead,y=s.y+s.vy*lead,z=(s.z||0)+(s.vz||0)*lead;
        for(const id of p.kit.act){
          const kind=YY.assistKinds[id];
          if(!kind||!YY.skillRecastReady(m,p,id))continue;
          const helper=m.entOf(kind,p.idx);
          if(id==='yueqiu'&&!helper.armed)continue;
          const jump=id==='jiaoyan'&&!helper.rider&&y>helper.y+2.3;
          if(Math.hypot(x-helper.x-p.dir*.32,y-helper.y-(jump?2.6:1.35),z-(helper.z||0))<1.5)
            return this.castId(id,jump?{x:0,y:1}:0);
        }
      }
      if (b.gravOn > 0) { // 重力翻转开着：飘过对手头顶再关掉让它落在身后；对手的重球飘高后关掉给自己留时间
        const on = m.time - (this.gravAt || 0), od = o.side * o.x, bx = o.side * s.x;
        const behind = s.live && s.grav && s.lastHitter === this.i && s.crossedNet && bx > od + 0.9 && bx < m.halfOf(o.idx) - 0.6;
        const settled = s.live && s.grav && s.lastHitter !== this.i && on > 0.6 && s.y > 3.6;
        if (p.energy < YY.skillEnergyCost(p,'zhongli') || behind || settled || !s.live || s.grav?.o !== this.i) return this.castId('zhongli');
      }
      if (p.cnt.recall && this.SL.combo) {
        const e = m.ents.find(e => e.id === p.cnt.recall.e);
        if (p.cnt.recall.kind === 'spin') return this.castId('xuanpai');
        if (e && (e.used || !incoming)) return this.castId(e.k === 'pole' ? 'shensuo' : 'youyou');
      }
      const ribbon=p.cnt.ribbon;
      if(!this.rival&&has('tangqiu')&&ribbon?.window>m.time&&!ribbon.second&&!ribbon.dash&&p.onGround&&this.SL.combo&&incoming&&planGap>1.1&&Math.abs(m.inputs[this.i].move)+Math.abs(m.inputs[this.i].strafe||0)>.3)return this.castId('tangqiu');
      // —— 第二段 / 回收 ——
      if (c && c.o === this.i) {
        if (c.k === 'yoyo' && m.entOf('yoyo',this.i)?.clockwork && m.time-(m.entOf('yoyo',this.i).catchAt||0)>.16 && this.SL.combo) return this.castId('youyou');
        if (c.k === 'tether' && c.t < .65) {const deep=o.side*o.x<2.8;if(m.courtMode==='3d')m.inputs[this.i].move=deep?1:-1;return this.castId('hongxian',deep?1:-1);} // 拉到拍前就自动甩向空当
        if (c.k === 'freeze' && s.lastHitter === this.i && o.swing && !o.swing.hit && Math.random() < .5) return this.castId('shuangji'); // 对手挥空的瞬间解冻
        if (c.k === 'orbit') {
          if (c.t > .65 && this.SL.combo && (!this.storySkillInterval || m.time >= (this.storySkillAt || 0)) && has('xingmen') && m.entsOf('gate').length<2 && (YY.skillRecastReady(m,p,'xingmen')||m.canUse(p,p.kit.act.indexOf('xingmen')))) return this.castId('xingmen',o.side*o.x < 3.3 ? 1 : -1);
        }
        // 回潮：倒流过网后，对手离球远就松手
        if (c.k === 'rewind' && o.side * s.x > 0.4 && (Math.abs(o.x - s.x) > 1.8 || Math.random() < 0.02)) return this.castId('huichao');
        // 停一下：看准对手站位再出手——他靠前就打底线，靠后就放网前
        if (c.k === 'cradle' && (c.t < 0.75 - this.L.tactical * 0.3 || Math.abs(o.vx) < 0.4 && c.t < 0.85)) {
          const od = o.side * o.x; this.press(od < 3.2 ? 'clear' : 'drop', od < 3.2 ? -1 : 1); return;
        }
      }
      if (p.cnt.cloud) return; // 特殊空中击球统一由 airShot 处理，避免同帧重复挥拍。
      // 荡藤：摆到最高点、离要去的地方不远就松手
      const vine = p.cnt.vine;
      if (vine) {
        const goal = this.vineGoal ?? (m.pred?.landX != null ? m.pred.landX-p.dir*.65 : p.side*(this.homeD||3));
        if (vine.age > .16 && Math.abs(p.x-goal)<1.5 || vine.age>.35 || b.vine<.4) return this.castId('dangteng', { x:clamp((goal-p.x)*p.dir/2,-.8,.8), y:.6 });
        return;
      }
      // 水中月：过网后挑个时机变轨
      if (s.mirageMoon?.o===this.i&&s.crossedNet&&m.racketGap(o,s.x,s.y)>1.7&&s.y>.9) return this.castId('shuizhong', o.side*o.x > 3.2 ? -1 : 1);
      // Outlet choices are committed on the press, before the ball changes lane.
      const cookAim=()=>{const x=o.side*o.x>3.3?-1:1;if(m.courtMode==='3d'){m.inputs[this.i].move=x;m.inputs[this.i].strafe=clamp(((o.z||0)>0?-1.6:1.6)-(s.z||0),-1,1)*.55;}return{x,y:0};};
      if(s.slam?.o===this.i&&s.slam.n>0&&!s.slam.outlet&&has('diban'))return this.castId('diban',cookAim());
      // 回锅再炒：对手已经在落点等好、或者压上来抢截，就趁他碰到之前收回来
      if (s.wok && s.wok.o === this.i && !s.wok.used && s.lastHitter === this.i && !c) {
        const gap = m.racketGap(o, s.x, s.y), lx = m.pred ? m.pred.landX : s.x;
        const ready = Math.abs(o.x - (lx - o.dir * 0.6)) < 0.8 || (o.side * o.x < 2.2 && o.side * lx > 3.2);
        if(gap>1.7&&(gap<3.8&&ready||s.crossedNet&&this.SL.combo&&(s.bun||s.cookShot?.kind==='diban')))return this.castId('huiguo');
      }
      if(b.bunRethrow>0&&YY.skillRecastReady(m,p,'baozi')&&s.selfToss!==this.i&&m.racketGap(p,s.x,s.y)<3)
        return this.castId('baozi',0);
      // 超大肉包球：自己的球飞到对面开始下落、对手已经站定，就把吸收的动能放出去
      if (s.bun && s.bun.o === this.i && s.live) {
        if(incoming&&this.SL.combo&&has('diban')&&m.panContact(p)&&!b.panReady) return this.castId('diban');
        const gap = m.racketGap(o, s.x, s.y);
        if(s.lastHitter===this.i&&!c&&gap>1.7&&m.time-(s.hitAt||0)>.12&&(s.crossedNet||s.bun.t<2)&&m.bunFling(p))return this.castId('baozi',cookAim());
      }
      // 伸缩长拍：拍头碰到球就出手
      const pole = m.entOf('pole', this.i);
      if (pole && pole.ph === 0 && (Math.hypot(pole.x - s.x, pole.y - s.y) < 0.45 || !incoming || (s.vy < 0 && s.y < pole.y - 0.8) || (s.x - p.x) * p.dir < -0.3)) return this.castId('shensuo'); // 碰到就打；球已经过去了就赶紧收
      // 悠悠球拍：球已经从拍头和人之间穿过去，就拉回来从背后捞
      const yo = m.entOf('yoyo', this.i);
      if (yo && yo.ph < 2 && incoming && !yo.used && (s.x - yo.x) * (s.x - p.x) < 0 && Math.abs(s.y - yo.y) < 0.8) return this.castId('youyou');
      const spin=m.entOf('spin',this.i);
      if(spin && this.SL.combo && (spin.used && spin.t<.25 || !spin.used && !spin.swept && spin.age>.2 && m.racketGap(p,s.x,s.y)<1.8)) return this.castId('xuanpai',{x:(s.x-p.x)*p.dir,y:s.y-p.y-1.25});
      if(p.skillCd<=0&&incoming&&s.crossedNet){
        const cart=m.entOf('paperCart',p.idx),doll=m.entOf('paperPuppet',p.idx),stage=m.entOf('paperStage',p.idx);
        const near=(a,b,r)=>a&&b&&Math.hypot(a.x-b.x,(a.z||0)-(b.z||0))<r;
        const next={x:s.x+s.vx*.09,z:(s.z||0)+(s.vz||0)*.09};
        if(stage&&YY.skillRecastReady(m,p,'fanlun')&&((near(stage,next,1)&&s.y<1.15)||near(stage,cart,1.45)&&!cart.air&&cart.n>0||near(stage,doll,1.45)&&!doll.air&&s.y>2.2))return this.castId('fanlun');
        if(doll&&!doll.rider&&YY.skillRecastReady(m,p,'jiaoyan')&&near(doll,next,1.35)&&s.y>2.55&&s.y<4.6)
          return this.castId('jiaoyan',{x:0,y:1});
        if(cart?.rolling&&YY.skillRecastReady(m,p,'tianan')&&near(cart,next,.9)&&s.y<1.35)return this.castId('tianan');
      }
      if(p.passive==='suxieben'&&!YY.captureReason(m,p)&&(!YY.sketchPhoto(m,p)||(!p.cnt.sketch.stroke&&o.swing))){
        this.press('sketch');return;
      }
      if(p.cnt.garden&&p.skillCd<=0){
        if(has('xingyin')&&YY.skillRecastReady(m,p,'xingyin'))return this.castId('xingyin');
        if(has('luchao')&&YY.skillRecastReady(m,p,'luchao')&&this.lastPlantAction!==m.hitCount){
          const root=YY.botanyTarget(m,p);
          const gap=Math.hypot(s.x-root.x,m.courtMode==='3d'?(s.z||0)-root.z:0);
          const useWind=root.recipe!=='bellows'||incoming&&s.vy<0&&gap<3.2||
            m.ents.some(e=>e.k==='mouthFlower'&&!e.rooted&&Math.hypot(e.x-root.x,(e.z||0)-root.z)<YY.botanySpecies.bellows.radius);
          const useGate=root.recipe!=='gate'||incoming&&pl&&Math.hypot(pl.standX-p.x,(pl.standZ||0)-(p.z||0))>1.8;
          if(useWind&&useGate){this.lastPlantAction=m.hitCount;return this.castId('luchao');}
        }
      }
      // 滕总：荡索黄金窗脱索空翻；彩球穿火圈燃焰或踢出垫低球；火圈追球补燃
      const circus=p.cnt.circus;
      if(circus&&p.skillCd<=0){
        if(circus.trapeze&&has('feisuo')){
          const tr=circus.trapeze,u=1-tr.t/tr.T;
          if(u>=YY.circusRules.trapeze.sweetLo+.10&&u<=YY.circusRules.trapeze.sweetHi)return this.castId('feisuo');
        }
        if(has('caiqiu')&&YY.skillRecastReady(m,p,'caiqiu')&&(m.courtMode==='3d'||YY.nearGlobe(p,m.entOf('circusGlobe',p.idx)))){
          const g=m.entOf('circusGlobe',p.idx),h=m.entOf('circusHoop',p.idx);
          if(h&&!(g.burning>0)&&!(g.burnCd>0)&&Math.hypot(h.x-g.x,(h.z||0)-(g.z||0))>1.0&&Math.hypot(h.x-g.x,(h.z||0)-(g.z||0))<4.5){
            const dx=(h.x-g.x)*p.dir,dz=(h.z||0)-(g.z||0),n=Math.hypot(dx,dz)||1;
            return this.castId('caiqiu',m.courtMode==='3d'?{x:dz/n,y:dx/n}:{x:Math.sign(dx)||1,y:0});
          }
          if(incoming&&s.crossedNet&&s.y<2.3&&s.vy<0&&g&&Math.hypot(s.x-g.x,(s.z||0)-(g.z||0))>1.0&&Math.hypot(s.x-g.x,(s.z||0)-(g.z||0))<4.6)return this.castId('caiqiu');
        }
        if(has('huoquan')&&YY.skillRecastReady(m,p,'huoquan')&&s.live&&s.lastHitter===this.i&&!s.crossedNet&&!s.circusFlame&&Math.abs(s.x)>.65)return this.castId('huoquan');
      }
      // —— 新发动 ——
      if (this.storySkillInterval && m.time < (this.storySkillAt ?? this.storySkillInterval)) return;
      if (p.energy < m.minCost(p)) return;
      if (this.skillWait == null) this.skillWait = m.time + (this.rival ? 0 : this.SL.interval);
      if (m.time < this.skillWait) return;
      const afterHit = !incoming && s.live && s.lastHitter === this.i;
      const cat = YY.SHOT_CAT[s.shot];
      const once = (k, pr) => { // 每一拍只掷一次骰子，不按帧反复尝试
        const memo = this.onceMemo || (this.onceMemo = {});
        if (!memo[k] || memo[k].h !== m.hitCount) memo[k] = { h: m.hitCount, v: Math.random() < pr };
        return memo[k].v;
      };
      const reaction = m.courtMode==='3d' ? this.react3D : this.reactAt;
      const lost = incoming && !s.ctl && m.time >= (reaction || 0) + 0.05 && (!pl || pl.band === 'none') && p.side * s.x > -1;
      const close = (r) => Math.hypot(s.x - p.x, s.y - (p.y + 1.4), (s.z||0)-(p.z||0)) < r;
      const pred = m.pred?.hidden?null:m.pred, land = pred ? pred.landX : 0, landMine = pred && p.side * land > 0.3 && p.side * land < m.halfOf(this.i) + 0.1;
      const landingGap=Math.hypot(land-p.x,m.courtMode==='3d'?(pred?.landZ??p.z)-p.z:0);
      const want = {
        feibai:()=>afterHit||incoming&&landMine,
        liubai:()=>incoming&&planGap>.7,
        luokuan:()=>afterHit||incoming&&landMine,
        ouzhou:()=>incoming&&planGap>.9,
        gongdan:()=>incoming&&landMine&&s.y>1.3&&once('gongdan',.7),
        kongjie:()=>incoming&&pl&&pl.tContact-m.time<1.1&&once('kongjie',.65),
        lingxin:()=>incoming&&landMine,
        kuorong:()=>afterHit&&(pred?.apex??s.y)>yunhengRules.fog.height||incoming&&landMine&&once('kuorong',.65),
        rongzai:()=>incoming&&landMine&&(s.clubShot?.load||s.speed>12||p.stamina<50||p.cnt.club?.overload||p.swing?.hit)||!!p.cnt.club?.inkBlind||b.prismGlare>0,
        jibei:()=>afterHit&&once('jibei',.55),
        yimo:()=>incoming&&s.y>1&&Math.abs(s.x-p.x)<4.5&&once('yimo',.65),
        weichui:()=>afterHit&&once('weichui',.7),
        dianbu:()=>incoming&&pl&&planGap>1.6&&once('dianbu',.7),
        bianpai:()=>(afterHit||incoming&&planGap<2.8)&&once('bianpai',.65),
        jieli_jump:()=>incoming&&s.y>2.8&&Math.abs(s.x-p.x)<2.8&&once('jieli_jump',.65),
        tongqin:()=>(afterHit||incoming&&!s.ctl&&landMine)&&once('tongqin',.85),
        gongwei:()=>(afterHit||incoming&&!s.ctl&&landMine)&&once('gongwei',.8),
        jiaban:()=>(afterHit||incoming&&pl&&pl.band!=='none')&&once('jiaban',.8),
        sanbu:()=>(afterHit||incoming&&landMine&&!s.ctl)&&once('sanbu',.8),
        yipai:()=>(afterHit||incoming&&!s.ctl&&landMine)&&once('yipai',.8),
        jingmo:()=>(afterHit||incoming&&!s.ctl&&landMine&&pl?.band!=='none')&&once('jingmo',.75),
        yuyue: () => incoming && p.onGround && landMine && s.y < 2.1 && s.vy < 0 && landingGap > 1.0 && landingGap < 4.4 && (lost || (pl && planGap > 1.0 && pl.tContact - m.time < 0.5)), // 只在跑不到时才扑
        tafeng: () => (b.prone > 0 && incoming) || (incoming && s.y > 2.2 && Math.abs(s.x - p.x) < 2.4 && once('tafeng', .55)) || (incoming && !p.onGround && s.y > p.y + 2.2 && Math.abs(s.x - p.x) < 1.8),
        fengkou: () => incoming && landMine && (p.side*land>m.halfOf(this.i)-2.4||m.rally>=2&&s.y>2.6),
        chaolai: () => (incoming && lost && landMine) || (afterHit && once('chaolai', .3)),
        tongyin: () => (incoming && landMine && s.y < 2.2 && (lost || m.entsOf('drop', this.i).length >= 1)) || (afterHit && o.onGround && (m.entsOf('drop', this.i).length >= 1 || m.entOf('pool', this.i) || once('tongyin', .45))),
        huichao: () => incoming && s.crossedNet && p.side * s.x > 0.6 && (s.path || []).length > 40 && (lost || s.puddle && this.SL.combo || Math.random() < 0.01),
        pingyi: () => incoming && landMine && (lost || m.geometryNodes(p).length>=2 || pl?.band==='smash' || this.SL.combo && m.entOf('geoLineReady',this.i)) && once('pingyi', .65),
        fanshe: () => incoming && landMine && this.boardOpportunity() && once('fanshe',.65),
        zipao: () => incoming && landMine && !s.ctl && (pl && pl.band!=='none' && close(3.5) ||
          m.courtMode!=='3d' && (m.geometryBoards(p).length || m.entOf('geoPlane',this.i))) && once('zipao',.6),
        tangqiu: () => incoming && !s.ctl && p.onGround && (s.crossedNet || pl && pl.tContact-m.time<.7) && close(4.4) && (lost || planGap>.9),
        hongxian: () => incoming && s.crossedNet && (lost || this.SL.combo && once('hongxian', .3)) && p.side * s.x > .3 && close(3.4),
        jiewang: () => !(b.silkReady>0) && p.side*p.x<=YY.ranranRules.forecourt && (afterHit || incoming && close(3.5)),
        jindou: () => incoming && !s.ctl && s.vx * p.side > 0 && pred && pred.apex>2.65 && landMine && p.side*land>2.1 &&
          (lost || landingGap>1.5 || s.y>2.45 && s.vy>-.8 && p.stamina<78) && once('jindou',.8),
        // 路先森：站在前后场分界之外时留下复制体守住另一半；球到复制体身边就接力给本体；刚出手顺手注入脏数据
        fuzhi: () => !m.entOf('clone', this.i) && afterHit && m.time - (s.hitAt || 0) < 0.6 && Math.abs(p.side * p.x - 3.4) > 0.7 && once('fuzhi', .6),
        jieli: () => {
          if (s.ctl || !(incoming || s.selfToss === this.i)) return false;
          const r = YY.relayPlan(m, p, null); if (!r) return false;
          if (r.from === 'clone') return (lost || !pl || pl.band === 'none' || Math.abs(pl.standX - p.x) > 1.1) && once('jieli', .85);
          return !m.entOf('clone', this.i) && (lost ? close(1.6) : pl && pl.band === 'low' && close(1.2) && p.stamina > 35 && once('jieli', .35));
        },
        zangshu: () => afterHit && !s.crossedNet && m.time - (s.hitAt || 0) < 0.35 && once('zangshu', .6),
        diban:()=>!b.panReady&&!s.slam&&(incoming&&landMine&&close(3.5)||s.selfToss===this.i)&&once('diban',.7),
        huiguo:()=>!b.wokReady&&!s.wok&&!c&&(incoming&&landMine||afterHit&&!s.crossedNet)&&(s.bun||s.cookShot||once('huiguo',.6)),
        baozi:()=>!b.bunRethrow&&!s.bun&&!m.entOf('bunFly',this.i)&&(incoming&&landMine&&s.y>.7&&close(4)||afterHit&&!s.crossedNet&&m.racketGap(p,s.x,s.y)<2)&&once('baozi',.7),
        yueliang: () => incoming && landMine && !!this.moonAim(),
        xingmen: () => incoming && pl && pl.band !== 'none' && once('xingmen', .6),
        zhongli: () => !(b.gravOn > 0) && s.live && s.grav?.o===this.i && !s.ctl && p.energy > YY.skillEnergyCost(p,'zhongli') + 20 && (
          (incoming && s.vy < -2 && s.speed > 13 && s.y > 1.4) || // 对手的重球：翻转成飘球
          (afterHit && s.lastHitter === this.i && !s.crossedNet && o.side * o.x < 2.8 && m.time - (s.hitAt || 0) < 0.4)) && once('zhongli', .6) && (this.gravAt = m.time), // 自己的球：飘过网前的对手
        shensuo: () => incoming && (lost || this.SL.combo) && this.devReach('pole'),
        xuanpai: () => incoming && (lost || this.SL.combo) && this.devReach('spin'),
        youyou: () => m.courtMode==='3d'?incoming&&(lost||this.SL.combo)&&this.devReach('yoyo'):
          incoming&&landMine&&!lost&&!s.ctl&&pl&&pl.band!=='none'&&pl.tContact>m.time+.09,
        dangteng: () => incoming && landMine && (lost||this.boardOpportunity()) && once('vine',.65),
        haomao: () => afterHit && !m.entOf('mini', this.i) && (p.stamina < 55 || Math.abs(p.x) > 3.5 || once('haomao', .4)),
        yati: () => afterHit && (cat === 'clear' || s.y > 2.6 || (this.oppZones || []).filter(z => !z).length >= 2) && once('yati', 0.5), // 送了高球、对手要进攻时
        yueqiu: () => afterHit && once('yueqiu', 0.4),
        shuangji: () => afterHit && Math.abs(o.vx)>1.3 && once('shuangji',.65) || incoming && once('shuangji',.3),
        // 果哥：有余钱、自己占优时押注；对手站稳在地上时撒红包；拿到能压的机会球前开金砖
        nuoxiang:()=>!YY.photoReason(m,p,'nuoxiang')&&Math.abs(p.cnt.sketch.x-o.x)>.7,
        gaifeng:()=>!YY.photoReason(m,p,'gaifeng'),jiebi:()=>!YY.photoReason(m,p,'jiebi'),
        tianan:()=>!m.entOf('paperCart',p.idx)&&(afterHit||incoming&&landMine),
        jiaoyan:()=>!m.entOf('paperPuppet',p.idx)&&(afterHit||incoming&&landMine),
        fanlun:()=>!m.entOf('paperStage',p.idx)&&(afterHit||incoming&&landMine),
        luchao:()=>incoming||afterHit,
        qianhua:()=>incoming&&landMine,
        xingyin:()=>p.onGround&&(incoming&&!lost||afterHit)&&Math.abs(p.vx)<2.6,
        feisuo:()=>incoming&&landMine&&(lost||landingGap>1.5)&&once('feisuo',.72),
        caiqiu:()=>!m.entOf('circusGlobe',this.i)&&(afterHit||incoming&&landMine)&&once('caiqiu',.62),
        huoquan:()=>!m.entOf('circusHoop',this.i)&&(afterHit||incoming&&landMine)&&once('huoquan',.65),
        ganggan: () => !!p.market && !p.market.bet && afterHit && p.market.coins > 240 && o.stamina < 45 && once('ganggan', .45),
        jiepan: () => !!p.market && afterHit && o.onGround && p.market.coins >= (this.SL.combo ? 90 : 160) && once('jiepan', .45),
        qiquan: () => !!p.market && incoming && pl && (pl.band === 'smash' || s.y > 2.4 && s.crossedNet) && p.market.coins >= (this.SL.combo ? 80 : 150) && once('qiquan', .55),
        jingxiang: () => (incoming||afterHit) && !p.cnt.mirage?.ready?.jingxiang,
        meida: () => incoming && pl && (pl.band==='none'||p.stamina<45||s.speed>15) && close(3) && !c && !p.cnt.mirage?.ready?.meida,
        shuizhong: () => (incoming||afterHit) && !p.cnt.mirage?.ready?.shuizhong && !s.mirageMoon,
        jiezou: () => p.onGround && ((incoming && once('jiezou', .5)) || afterHit && once('jiezou2', .25)),
        biaozhi: () => afterHit && (cat === 'drop' || cat === 'clear') && o.onGround,
        tingyixia: () => (incoming && pl && pl.band!=='none' || afterHit) && once('tingyixia',.6),
      };
      const zs = this.oppZones || [], front = zs.filter(Boolean).length * 2 > zs.length;
      const r3 = () => [1, 0, -1][Math.floor(Math.random() * 3)];
      const aims = { jibei:{x:0,y:0},bianpai:{x:o.side*o.x<3.1?1:-1,y:0},yipai:{x:o.side*o.x<3.5?1:-1,y:0}, // 方向键：+1 向网 / -1 向后
        fengkou: {x:.75,y:.1},
        chaolai: cat === 'clear' ? -1 : 1, // 吊网前后涨潮把人冲回底线；打后场后退潮把人拖到网前
        dangteng: Math.sign((land - p.x) * p.dir), haomao: Math.random() < 0.5 ? -1 : 0,
        yati: p.side * p.x < 2.6 ? -1 : 1, yueqiu: front ? 1 : -1, jiewang: o.side * o.x < 2.6 ? 1 : -1, jingxiang: r3(), jiezou: r3(), biaozhi: cat === 'clear' ? -1 : 1,
        xingmen:o.side*o.x < 3.3 ? 1 : -1,
        jieli: p.stamina > 30 ? { x: .15, y: 1 } : { x: 1, y: .2 },
      };
      const opts = [];
      p.kit.act.forEach((id, slot) => {
        const def = YY.SKILLS[id];
        if (!def || !m.canUse(p, slot) || m.castCheck(p, id)) return;
        const choice=this.rival?.skill(this,id,{incoming,afterHit,landMine,planGap,landingGap,lost});
        if (!(choice?.use ?? want[id]?.())) return;
        const filmCombo=['sanbu','yipai','jingmo'].includes(id)&&p.kit.act.some(k=>k!==id&&m.newcomerEnt(p,k));
        const officeCombo=['tongqin','gongwei','jiaban'].includes(id)&&p.kit.act.some(k=>k!==id&&m.newcomerEnt(p,k));
        const combo = id==='jiewang'&&p.side*p.x<=YY.ranranRules.forecourt || filmCombo || officeCombo || (id==='diban' && s.bun) || (id==='huichao' && s.puddle) || (id==='pingyi' && (m.geometryBoards(p).length>0 || m.entOf('geoLineReady',this.i))) || (id==='zipao' && (m.entOf('geoPlane',this.i)||m.courtMode!=='3d'&&m.geometryNodes(p).some(e=>e.guard||e.y>2.3))) || (id==='zhongli' && m.entOf('moon',this.i)) || (['shensuo','youyou','xuanpai'].includes(id) && b.overclock > 0);
        const rescue = choice?.rescue || incoming && lost && (['sanbu','tongqin'].includes(id)&&landMine&&!s.ctl || ['yuyue','huichao','chaolai','baozi','shensuo','youyou','yueliang','hongxian','shuangji','jindou','dangteng'].includes(id));
        if (!rescue && !once('decision-'+id,this.SL.chance+(choice?.bonus||0))) return;
        const cost=YY.skillEnergyCost(p,id), other=p.kit.act[1-slot];
        let score=(rescue ? 8 : 2) + this.skillPriority(id,{lost,incoming,afterHit,planGap}) + (combo ? this.SL.combo*3 : 0) + Number(id !== this.lastSkill);
        if(this.SL.combo>=2){
          const partnerCost=other?YY.skillEnergyCost(p,other):0;
          // Bank the second cast before opening a two-skill sequence. Keep a
          // reachable defensive reply in hand against an attacking opponent.
          if(other && YY.aiSkillPartner[id]===other) score+=p.energy>=cost+partnerCost ? 2.8 : -2;
          if(other && YY.aiSkillPartner[other]===id && (m.ents.some(e=>e.o===this.i&&e.sid===other&&e.t>0) ||
             m.shuttle.ctl?.o===this.i&&this.lastSkill===other)) score+=3;
          if(!rescue&&!combo&&skillRole(m,other)==='cover'&&p.energy-cost<partnerCost &&
             (this.visibleTell()==='attack'||p.stamina<35))score-=4;
          if(afterHit && this.tactic==='net' && roles[id]==='court')score+=1.4;
          if(incoming && this.tactic==='pace' && skillRole(m,id)==='attack' && pl?.band==='smash')score+=1.6;
        }
        opts.push({ id, cost, score:score+(choice?.score||0), aim:choice?.aim??this.skillAim(id,aims[id]), rescue });
      });
      if (!opts.length) return;
      opts.sort((a,b)=>b.score-a.score);
      const pick = opts[0];
      if (pick.cost > 0 && this.SL.combo >= 2 && !lost && !(this.rival&&pick.rescue) && (pick.score<1 || pick.score < 5 && p.energy-pick.cost < this.SL.reserve)) return;
      // 攒能量：总是放同一个技能时，偶尔留着给另一个携带技能用
      const used = this.skillUse || (this.skillUse = {});
      const other = p.kit.act.find(id => id !== pick.id), oc = other && YY.SKILLS[other] ? YY.skillEnergyCost(p,other) : 0;
      if (pick.cost > 0 && !(this.rival&&pick.rescue) && other && (used[pick.id] || 0) > (used[other] || 0) + 3 && p.energy - pick.cost < oc && Math.random() < 0.5) { this.skillWait = m.time + 0.8; return; }
      if(this.rival&&!this.rival.commit(pick))return;
      if(this.castId(pick.id,pick.aim))used[pick.id]=(used[pick.id]||0)+1;
    }

    /** 反射板：点按会自动放到来球路线上；路线够得着就值得放（已有板子时更爱连成线路） */
    boardOpportunity() {
      const m=this.m,p=this.p,t=m.skillTarget(p,'fanshe',{manual:false}),el=m.time-(m.pred?.t0 || 0);
      const onPath=!!m.pred?.pts?.some(k=>k.t>el+.4 && k.t<el+1.35 && Math.hypot(k.x-t.x,k.y-t.y)<.3);
      return onPath && (m.geometryBoards(p).length>0 || Math.random()<.6);
    }
    moonAim() {
      const m=this.m,p=this.p;
      return YY.moonIntercept(m,p)?{x:0,y:0}:null;
    }
    skillAim(id, fallback) {
      const m=this.m,p=this.p,s=m.shuttle;
      if(id==='gaifeng')return m.courtMode==='3d'?{x:0,y:1}:{x:1,y:0};
      if(['tianan','jiaoyan','fanlun'].includes(id)){
        const cart=m.entOf('paperCart',p.idx),doll=m.entOf('paperPuppet',p.idx);
        const ally=id==='tianan'?doll:cart;
        const x=ally?(ally.toX??ally.x):m.pred?.landX*p.side>0?m.pred.landX:p.x+2*p.dir;
        const depth=YY.clamp(1-2*(Math.abs(x)-.45)/(m.halfOf(p.idx)-.85),-1,1);
        const lane=ally?.toZ??ally?.z??(m.pred?.landX*p.side>0?m.pred.landZ:null)??p.z??0;
        return m.courtMode==='3d'?{x:clamp(lane/2.4,-1,1),y:depth}:{x:depth,y:0};
      }
      let v=id==='yueliang'?this.moonAim():this.devAims?.[id];
      if(id==='shuangji')return undefined;
      if(id==='fanshe'||id==='dangteng')return undefined;
      if(['zipao','pingyi','hongxian','diban','baozi'].includes(id)) return undefined; // 与玩家点按相同的保底辅助，时机与连招仍按档位判断。
      if(v && typeof v==='object') {
        const a=Math.atan2(v.y,v.x)+gauss()*this.SL.precision,n=Math.hypot(v.x,v.y);
        return {x:Math.cos(a)*n,y:Math.sin(a)*n};
      }
      return v ?? fallback;
    }
    vineOpportunity() {
      const m=this.m,p=this.p,pr=m.pred;if(!pr?.pts)return false;
      const elapsed=m.time-(pr.t0??m.time);
      const k=pr.pts.find(k=>{const t=m.realT(k.t-elapsed),d=Math.abs(k.x-p.x);return t>.65&&t<1.25&&p.side*k.x>.5&&k.y>2.4&&k.y<4.5&&d>1.4&&d<3.6;});
      if(!k)return false;this.vineGoal=k.x-p.dir*.65;return true;
    }
    /** 用实际伸长速度和可选角度预测拦截；按档位加入空间误差。 */
    devReach(kind) {
      const m=this.m,p=this.p,pr=m.pred;
      if(!pr?.pts || m.shuttle.ctl)return false;
      const el=m.time-(pr.t0 ?? m.time);
      this.devAims=this.devAims || {};
      for(const k of pr.pts) {
        const dt=m.realT(k.t-el);if(dt<.08)continue;if(dt>1.1)break;
        if(p.side*k.x<.1 || k.y<.2)continue;
        const dx=(k.x-p.x)*p.dir-(kind==='pole'?.25:0),dy=k.y-p.y-(kind==='pole'?1.35:1.5),d=Math.hypot(dx,dy);
        if(d<.1)continue;
        if(kind==='spin') {if(dt<1.15 && d<2.6){this.devAims.xuanpai=dx>0?1:-1;return true;}continue;}
        if(kind==='pole' && Math.abs(d-Math.min(p.buff.overclock>0?4.2:3.8,.45+9.5*dt))<.55){this.devAims.shensuo={x:dx/d,y:dy/d};return true;}
        if(kind==='yoyo' && d>1 && d<4.9 && d<.3+15*dt+.4){const r=clamp((d-1.6)/3.2,.12,1);this.devAims.youyou={x:dx/d*r,y:dy/d*r};return true;}
      }
      return false;
    }

    setHome() {
      const m = this.m, L = this.L, p = this.p;
      const shot = p.lastShot;
      let h = 3.1;
      const cat = YY.SHOT_CAT[shot];
      if (cat === 'clear') h = 3.35;
      else if (cat === 'drop') h = 2.6;
      else if (cat === 'smash') h = shot === 'kill' ? 2.3 : 2.75;
      h += this.style.home + (this.tactic==='net' ? -.38 : this.tactic==='length' ? .25 : 0);
      if (this.character === 'xingxing' && cat === 'drop') h -= .35;
      // 读取对手习惯：对手连续两次同类球路 → 提前站位
      const oh = m.history[1 - this.i].slice(-2);
      if (oh.length === 2 && oh[0] === oh[1] && Math.random() < Math.min(.95, L.read * this.style.read)) {
        const t = oh[0];
        if (t === 'drop') h = 2.15;
        else if (t === 'clear') h = 4.2;
        else if (t === 'smash') h = 3.7;
        if (t === 'drop' || t === 'clear' || t === 'smash') m.emit({ type: 'read', p: this.i, cat: t });
      }
      // 战术大脑：按对手最近 4 拍的落点倾向预站位；自己累了就守中路少跑动
      if (Math.random() < L.brain) {
        const recent = m.history[1 - this.i].slice(-4), n = recent.length;
        if (n >= 3) {
          const front = recent.filter(c => c === 'drop').length / n, back = recent.filter(c => c === 'clear').length / n;
          h += (back - front) * 0.6;
        }
        if (p.stamina < 30) h = YY.lerp(h, 3.1, 0.6);
      }
      const market=this.opponent().market;
      if(market && market.tier>=4 && market.coins>0) h=YY.lerp(h,3.5,.35); // 对手装备好：退后一点防重杀
      if(this.character==='ranran'&&p.buff.silkReady>0&&cat==='drop')h=Math.min(h,2.3);
      h = YY.lerp(Math.abs(p.x), h, L.recover);
      if(this.rival)h=this.rival.home(h);
      this.homeD = clamp(h, 1.2, 5.5);
      this.homeAt = m.time + L.recDelay + (cat === 'smash' ? .2 + this.style.delay : this.style.delay * .3);
    }
  }

  YY.AI = AI;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);

/* 粉笔规则也能被电脑读懂；只发正常移动/挥拍/技能输入，不直接修改球和得分。 */
(function(G){
 'use strict';const Y=G.YY,P=Y.AI.prototype,{clamp}=Y;
 P.schoolTactics=function(incoming){
  const m=this.m,p=this.p,s=m.shuttle,st=p.cnt.school,o=m.players[1-this.i];
  if(p.passive!=='kejian')return false;
  if(this.rival&&s.ctl?.k!=='schoolRoll'&&!st?.visit)return false;
  if(m.phase!=='rally'||!m.skillsOn||p.skillCd>0||m.time<(this.schoolThinkAt||0))return true;
  this.schoolThinkAt=m.time+this.SL.interval;
  const can=id=>p.kit.act.includes(id)&&m.canUse(p,p.kit.act.indexOf(id))&&!m.castCheck(p,id);
  const c=s.ctl;
  if(c?.k==='schoolRoll'&&c.o===this.i&&!c.pop){
    if(Math.abs(o.x)>3.1||s.x*p.dir>Math.max(3.3,Math.abs(o.x)+.7)){m.inputs[this.i].move=Math.abs(o.x)>3.4?-1:Math.abs(o.x)<2.2?1:0;this.castId('dixia');}
    else if(can('huanzuo')&&Math.abs(o.vx)<3.5)this.castId('huanzuo',{x:-1,y:0});
    else if(can('chuanmen'))this.castId('chuanmen');
    return true;
  }
  if(st?.visit)return true;
  const saveForVisit=p.kit.act.includes('chuanmen')&&st?.last!=='chuanmen'&&p.energy<Y.skillEnergyCost(p,'chuanmen')+20;
  if(incoming&&!saveForVisit&&can('dixia')&&m.shuttle.y<3.5){this.castId('dixia');return true;}
  if(s.live&&s.lastHitter===this.i&&can('chuanmen')&&s.y<3.2){this.castId('chuanmen');return true;}
  if(!saveForVisit&&can('huanzuo')&&(o.swing||Math.abs(o.vx)<1.4)&&s.live){this.castId('huanzuo');return true;}
  return true;
 };
 P.schoolAI=function(dt){
  const m=this.m,p=this.p,s=m.shuttle,inp=m.inputs[this.i];if(!m.skillsOn||m.phase!=='rally')return false;
  const st=p.cnt.school,enemy=m.players[1-this.i].cnt.school;
  // Deliberate dodges vary by difficulty; they do not alter velocity or cancel a stroke.
  const seat=enemy?.seat;
  if(seat&&seat.t<.33&&p.onGround&&!p.swing&&Math.abs(p.x-seat.x)<seat.half&&Math.abs((p.z||0)-seat.z)<seat.width&&this.schoolDodge!==seat){
   this.schoolDodge=seat;if(Math.random()<this.L.tactical)this.press('jump');
  }
  if(st?.visit){
   inp.move=0;inp.strafe=0;this.plan=null;
   if(st.visit.phase==='visit'){
    const tx=p.dir*clamp(p.dir*(s.x+s.vx*.09)-.5,.45,4.1),tz=clamp((s.z||0)+(s.vz||0)*.09,-2.5,2.5);
    if(m.courtMode==='3d')this.moveTo3D(tx,tz,1);else this.moveTo(tx,.09);
    if(m.schoolCanSteal(p,s)&&!p.swing&&!p.shotQueue3D&&p.cooldown<=0&&m.ringError(p,s)<m.reachFor(p)+.3){
      const o=m.players[1-this.i];
      this.press(s.y>=1.75?'smash':Math.abs(o.x)>3.6?'drop':'clear');
    }
    if(p.skillCd<=0&&s.lastHitter!==this.i&&s.x*p.side>.2)this.castId('chuanmen');
   }
   return true;
  }
  if(s.ctl?.k==='schoolRoll'){
   const c=s.ctl;this.schoolTactics(s.lastHitter!==this.i);this.plan=null;inp.move=0;inp.strafe=0;
   const x=c.o===this.i?p.side*1.6:c.popX-p.dir*.65,z=c.z||0;
   if(m.courtMode==='3d')this.moveTo3D(x,z,.9);else this.moveTo(x,.09);
   return true;
  }
  if(!this.rival&&p.passive==='kejian'&&p.kit.act.includes('chuanmen')&&p.energy>=Y.skillEnergyCost(p,'chuanmen')&&s.live&&!s.netHit&&s.lastHitter===this.i){
   this.schoolTactics(false);inp.move=0;inp.strafe=0;
   if(m.courtMode==='3d')this.moveTo3D(p.side*1.6,s.z||0,1);else this.moveTo(p.side*1.6,.08);
   return true;
  }
  return false;
 };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
