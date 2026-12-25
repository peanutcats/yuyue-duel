/* 每个条目选择一种典型用法。只编排来球、站位和按键，效果由真实对局结算。 */
(function (G) {
  'use strict';
  const Y = G.YY, C = Y.C;
  const scene = (labels, play, options) => ({ labels, play, ...options });
  const hitWith = (r, id = r.id, p = r.p) => r.last('hit', e => e.p === p.idx && e.skill === id);
  const at = (r, id, aim = 0) => r.m.skillTarget(r.p, id, Y.skillVector(id, aim));
  const aimAt = (r, depth, height = 0) => r.spatial ? r.direction(depth) : { x: depth, y: height };

  function* arm(r, aim = 0, delay = .26) {
    yield* r.wait(delay);
    r.cue(1);
    r.cast(r.id, aim);
    yield;
  }
  function* recast(r, id = r.id, aim = 0) {
    yield* r.until(() => r.p.skillCd <= 0 && Y.skillRecastReady(r.m, r.p, id), 1.5);
    if (Y.skillRecastReady(r.m, r.p, id)) r.cast(id, aim);
    yield;
  }
  function prepared(labels, btn, verify, { x = -3.25, setup, feed, aim, strokeAim, ...options } = {}) {
    return scene(labels, function* (r) {
      r.place(r.p, x);
      setup?.(r);
      r.feed(r.p, { lead: .72, ...feed });
      yield* arm(r, aim?.(r));
      const hit = yield* r.stroke(r.p, btn, { aim: strokeAim?.(r) });
      yield* r.show(() => verify(r, hit));
    }, options);
  }
  function returnClip(labels, btn, verify, { x = -3.25, feed, ...options } = {}) {
    return scene(labels, function* (r) {
      r.place(r.p, x);
      r.feed(r.p, feed);
      yield* r.wait(.24);
      r.cue(1);
      const hit = yield* r.stroke(r.p, btn);
      yield* r.show(() => verify(r, hit));
    }, options);
  }
  function* pan(r) {
    yield* r.until(() => Math.hypot(r.s.x - r.p.x - .6, r.s.y - C.SHOULDER) < .95, 1.5);
    r.cast('diban');
    yield* r.until(() => !!r.s.slam, .25);
    yield* recast(r, 'diban', r.direction(-.82));
    yield* r.until(() => r.s.cookShot?.kind === 'diban' && r.s.crossedNet, 2.1);
  }
  function* pole(r) {
    r.place(r.p, -5.4);
    r.feed(r.p, { x: -2.1, height: 2.03, lead: .84 });
    yield* r.wait(.27);
    r.cue(1);
    r.cast('shensuo', r.spatial ? 0 : { x: .88, y: .23 });
    yield* r.until(() => !!hitWith(r, 'shensuo'));
  }
  function* field(r, key, skill = r.id, { delay = .22, lead = .88, height, aim = 0, warm = 0 } = {}) {
    const target = at(r, skill === 'dangteng' ? 'fanshe' : skill, aim);
    r.feed(r.p, { x: target.x, z: target.z, height: height ?? target.y, lead });
    yield* arm(r, aim, delay);
    if (warm) yield* r.wait(warm);
    return r.ent(key);
  }
  function* volleys(r, strokes) {
    const [first, ...rest] = strokes;
    r.feed();
    yield* r.stroke(r.p, first);
    for (const btn of rest) {
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, btn, { follow: true });
    }
  }
  function* rollUnderNet(r) {
    r.place(r.p, -1.85);
    r.feed(r.p, { height: 1.8, lead: .33, speed: 4 });
    yield* r.wait(.09);
    r.cue(1);
    r.cast('dixia');
    yield* r.stroke(r.p, 'drop');
    yield* r.until(() => r.s.ctl?.k === 'schoolRoll' && r.s.x > -.22, .65);
    yield* recast(r, 'dixia');
    yield* r.until(() => r.s.crossedNet && !r.s.ctl, .75);
  }
  function* cartAssist(r, id = 'tianan') {
    r.place(r.p, -3.5);
    r.feed(r.p, { x: id === 'fanlun' ? -3.16 : -2.15, height: .84, speed: 5.2, lead: .88, rise: .7 });
    yield* r.wait(.13);
    r.cue(1);
    r.cast(id, id === 'tianan' ? aimAt(r, .31) : 0);
    yield;
    if (id === 'fanlun') {
      yield* r.wait(.39);
      yield* recast(r, id);
    }
    yield* r.until(() => r.s.selfToss === 0 && r.s.tossSkill === id, 1.5);
    return yield* r.stroke(r.p, 'clear', { follow: true });
  }

  const scenes = {
    // 凌风
    yihan: scene(['来球落在身边，没能救到', '这一分失分后留下脚印', '下一分走过去拾取能量'], function* (r) {
      r.place(r.p, -2.55);
      r.feed(r.p, { height: .18, x: -4.65, lead: .64, speed: 6 });
      yield* r.until(() => !!r.ent('foot'), 1.5);
      r.cue(1);
      yield* r.wait(.68);
      const foot = r.ent('foot');
      if (foot) {
        r.cut('下一分');
        for (let i = 0; i < 145 && !r.proc()?.label.includes('拾回'); i++) {
          r.steer(r.p, foot.x, foot.z);
          yield;
        }
        r.move(r.p);
      }
      yield* r.show(() => r.proc()?.label.includes('拾回'));
    }, { energy: 45 }),
    yuyue: scene(['低球落在身前', '朝来球按鱼跃', '拍头触球自动救起'], function* (r) {
      r.place(r.p, -4.9);
      r.feed(r.p, { x: -2.65, height: .55, lead: .46, speed: 6.1 });
      yield* arm(r, 1, .27);
      yield* r.show(() => hitWith(r));
    }),
    tafeng: scene(['开启十秒踏风','先跳起，再按跳跃','借第二跳抢高点'],function* (r){
      r.cast('tafeng');yield* r.wait(.18);r.cue(1);r.press('jump');
      yield* r.wait(.25);r.press('jump');yield;
      yield* r.show(()=>r.p.cnt.airJ===1&&r.p.vy>0);
    }),
    fengkou: scene(['观察平飞来球', '在球路上布风口', '过风口后球路改变'], function* (r) {
      yield* field(r, 'wind');
      yield* r.show(() => r.ent('wind')?.used > 0);
    }),

    // 沧澜
    dishui: scene(['稳住站位接球', '回球后身后留水滴', '拾水滴恢复体力'], function* (r) {
      r.feed();
      yield* r.stroke();
      r.cue(1);
      yield* r.wait(.24);
      r.move(r.p, -.9);
      yield* r.until(() => !!r.proc(), .6);
      r.move(r.p);
      yield* r.show(() => !!r.proc());
    }),
    chaolai: scene(['短球将落在己方', '提前铺开积水', '羽球落水重新弹起'], function* (r) {
      r.place(r.p, -4);
      r.feed(r.p, { x: -2.45, height: .16, lead: .62, speed: 5.2, rise: -2 });
      yield* arm(r);
      yield* r.show(() => r.s.puddle === 1);
    }),
    tongyin: scene(['对手守在前场', '推出涌浪逼退对手', '起跳脱离浪头'], function* (r) {
      r.place(r.p,-2);r.place(r.o,1.7);
      yield* arm(r);
      yield* r.until(()=>r.o.x>2.8);
      r.press('jump',{},r.o);yield;
      yield* r.show(()=>r.o.y>0 && r.ent('surge')?.oppHit===1);
    }),
    huichao: scene(['等来球越过球网', '回潮沿原球路倒退', '再按放球落向对方'], function* (r) {
      r.flight(r.p, { x: 3.6, y: 2.45, vx: -12, vy: 1.2 });
      yield* r.until(() => r.s.crossedNet && r.s.x < -.45, 1.5);
      yield* arm(r, 0, 0);
      yield* r.until(() => r.s.ctl?.k === 'rewind' && r.s.x > .48, 1.2);
      yield* recast(r);
      yield* r.show(() => hitWith(r) && r.s.crossedNet);
    }),

    // 小红
    biaochi: returnClip(['平稳来球进入击球区', '站稳亲手回球', '击球点留下作图顶点'], 'clear',
      r => !!r.ent('geoNode')),
    fanshe: scene(['来球飞向己方中场', '沿路线放两块反射板', '球触板后连弹反击'], function* (r) {
      r.feed(r.p, { x: -2.25, height: 1.78, lead: 1.26, speed: 4, rise: 2.7 });
      yield* arm(r, aimAt(r, .28, .35), .06);
      yield* r.wait(.41);
      r.cast(r.id, aimAt(r, -.18, .1));
      yield* r.show(() => r.proc()?.label.includes('连板加速'));
    }),
    zipao: prepared(['高点已留在前场', '点按折线，亲手回球', '借最高顶点下压'], 'clear',
      r => r.spatial?r.proc()?.label.includes('转角'):r.proc()?.label.includes('下压')&&r.s.vy<0,{
        labels3d:['来球接近拍面', '备好折线再挥拍', '羽球沿顶点转角'],
        setup(r){
          if(r.spatial)return;
          r.place(r.p,-4.6);
          r.m.geometryNode(r.p,-2.85,2.05);
          r.m.geometryNode(r.p,-1.24,3.32);
        }
      }),
    pingyi: scene(['来球进入棱镜区域', '展开三角棱镜', '折射回球带上彩虹'], function* (r) {
      r.feed(r.p, { x: r.p.x, height: 1.85, lead: .92 });
      yield* arm(r, 0, .18);
      yield* r.show(() => !!r.s.rainbow);
    }),

    // 冉冉
    hudie: returnClip(['到网前判断高度', '手动搓出贴网球', '织结控网并回复'], 'drop',
      r => !!r.proc(), { x: -1.8, feed: { height: 1.8, lead: .44, speed: 3, rise: -.4 } }),
    tangqiu: scene(['短球落向网前空位', '穿花步抢到网前', '亲手搓放后折返'], function* (r) {
      r.place(r.p, -1.55 - Y.ranranRules.step.length);
      r.feed(r.p, { x: -.81, height: 1.8, lead: .55, speed: 5, rise: .7 });
      yield* arm(r, 1, .14);
      const hit = yield* r.stroke(r.p, 'drop');
      yield* r.wait(.25);
      yield* recast(r, r.id, -1);
      yield* r.show(() => !!hit && r.proc()?.label.includes('折返'));
    }),
    hongxian: scene(['低球飞到网前', '伸丝带牵回羽球', '再次按键弹放短球'], function* (r) {
      r.place(r.p, -2.8);
      r.feed(r.p, { x: -1.36, height: 1.66, lead: .57, speed: 6 });
      yield* arm(r, 0, .25);
      yield* r.until(() => r.s.ctl?.k === 'tether', .85);
      yield* r.wait(.40);
      yield* recast(r);
      yield* r.show(() => hitWith(r));
    }),
    jiewang: scene(['观察低球越过网带', '蝶域减速并托高来球', '亲手回击压到网前'], function* (r) {
      r.place(r.p, -1.75);
      r.flight(r.p, { x: 1.72, y: r.spatial ? 2.48 : 2.05, vx: -4.9, vy: 1.73 });
      yield* arm(r, 0, .12);
      const slowed = yield* r.until(() => r.proc()?.label.includes('截流'), 1.2);
      yield* r.stroke(r.p, 'drop', { reach: .30 });
      yield* r.show(() => slowed && r.proc()?.label.includes('贴网急坠'));
    }),

    // 瑞宝
    zheteng: scene(['低球进入锅台范围', '砸地出锅后接回锅', '两招衔接，借旺火再打一拍'], function* (r) {
      r.feed(r.p, { height: 1.7, lead: .67 });
      yield* r.wait(.26);
      r.cue(1);
      yield* pan(r);
      r.cast('huiguo');
      yield;
      yield* recast(r, 'huiguo');
      yield* r.until(() => r.s.selfToss === 0 && !r.s.ctl, 1.7);
      yield* r.stroke(r.p, 'smash', { follow: true });
      yield* r.show(() => r.last('skillProc', e => e.id === r.id && e.label.includes('旺火出拍')));
    }, { kit: ['diban', 'huiguo'] }),
    diban: scene(['来球到拍前', '下压砸向地板', '反弹后再按出锅'], function* (r) {
      r.feed(r.p, { height: 1.72, lead: .64 });
      yield* r.wait(.26);
      r.cue(1);
      yield* pan(r);
      yield* r.show(() => r.s.cookShot?.kind === 'diban');
    }),
    huiguo: scene(['先回一拍带回旋', '再按沿球路收回', '赶上垫球补一拍'], function* (r) {
      r.feed(r.p, { lead: .78, height: 2.18 });
      r.cast();
      yield* r.stroke();
      yield* r.wait(.35);
      r.cue(1);
      yield* recast(r);
      yield* r.until(() => r.s.selfToss === 0 && !r.s.ctl);
      yield* r.stroke(r.p, 'smash');
      yield* r.show(() => !!hitWith(r) && r.s.selfToss < 0);
    }),
    baozi: scene(['瞄准来球投出肉包', '命中减速后亲手回球', '拆包后羽球加速'], function* (r) {
      r.feed(r.p, { height: 2.2, lead: .83 });
      yield* r.wait(.31);
      r.cast();
      yield* r.until(() => !!r.s.bun,.6);
      r.cue(1);
      yield* r.stroke(r.p, 'smash');
      yield* r.wait(.40);
      yield* recast(r, r.id, r.direction(.8));
      yield* r.show(() => r.s.cookShot?.kind === 'baozi');
    }),

    // 星星
    yekong: scene(['先接一拍给羽球记星', '接到对手的下一拍', '双星回响额外回能'], function* (r) {
      r.feed();
      yield* r.stroke();
      r.cue(1);
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'drop', { follow: true });
      yield* r.show(() => !!r.proc());
    }),
    yueliang: scene(['预判来球经过的位置', '月亮捕球绕圈加速', '再次按键沿切线出球'], function* (r) {
      yield* field(r, 'moon');
      yield* r.until(() => r.s.ctl?.k === 'orbit');
      yield* r.wait(.72);
      yield* recast(r);
      yield* r.show(() => hitWith(r));
    }),
    xingmen: scene(['预判球会经过的线路', '两边各放下一扇星门', '羽球从另一扇门飞出'], function* (r) {
      r.feed(r.p, { x: r.p.x + .5, height: 1.85, lead: 1.03, speed: 8 });
      yield* arm(r, 0, .17);
      yield* r.wait(.29);
      r.cast();
      yield* r.show(() => r.proc()?.label === '双门相通' && !r.s.ctl && r.s.x > 1);
    }),
    zhongli: scene(['回球带上重力标记', '开重力让球往上飘', '关重力后恢复下落'], function* (r) {
      r.feed();
      yield* r.stroke();
      yield* r.wait(.54);
      r.cue(1);
      r.cast();
      yield* r.wait(.60);
      yield* recast(r);
      yield* r.show(() => r.proc()?.label.includes('重力恢复'));
    }),

    // 丁丁
    jixie: scene(['远球超出普通拍面', '长拍命中触发过载', '快速回收返还能量'], function* (r) {
      yield* pole(r);
      yield* r.wait(.2);
      yield* recast(r, 'shensuo');
      yield* r.show(() => r.proc()?.label.includes('回收'));
    }, { kit: ['shensuo'] }),
    shensuo: scene(['普通球拍够不到', '朝来球方向伸长拍', '远端拍头击中回球'], function* (r) {
      yield* pole(r);
      yield* r.show(() => hitWith(r));
    }),
    xuanpai: scene(['来球接近身体侧面', '转动双头旋拍', '转过来的拍面截击'], function* (r) {
      r.feed(r.p, { height: 1.85, x: -2.05, lead: .65 });
      yield* arm(r);
      yield* r.show(() => hitWith(r));
    }),
    youyou: scene(['对手准备退防', '上弦后亲手打高远球', '过网再按，收线放短'], function* (r) {
      if(!r.spatial){
        r.place(r.o,3.8);
        r.feed(r.p,{height:2.1,lead:.72});
        yield* arm(r,0,.18);
        const hit=yield* r.stroke(r.p,'clear');
        r.move(r.o,-.72);
        yield* r.until(()=>Y.skillRecastReady(r.m,r.p,r.id),1.4);
        r.move(r.o);
        yield* r.wait(.07);
        yield* recast(r);
        yield* r.show(()=>hit?.skill===r.id&&!!r.s.reel&&r.m.pred?.landX>0&&r.m.pred.landX<2.2);
        return;
      }
      r.place(r.p, -4.5);
      r.feed(r.p, { x: -2.2, height: 1.62, lead: .7 });
      yield* arm(r, r.direction(1), .38);
      yield* r.until(() => r.s.ctl?.k === 'yoyo', 1.1);
      yield* r.wait(.22);
      yield* recast(r);
      yield* r.show(() => r.proc()?.label.includes('合齿'));
    },{labels3d:['来球过网，准备飞轮截球', '飞轮锁住羽球', '合齿时再按弹射']}),

    // 猴子
    liansha: scene(['抓住空当先拿一分', '下一分继续进攻', '连得两分获得额外能量'], function* (r) {
      r.feed();
      yield* r.stroke(r.p, 'smash');
      yield* r.until(() => r.m.phase === 'point');
      yield* r.wait(.48);
      r.cue(1);
      r.cut('下一分');
      r.feed();
      yield* r.stroke(r.p, 'drop');
      yield* r.show(() => r.m.score[0] === 2 && !!r.proc());
    }),
    jindou: scene(['对手挑出高球', '驾云跟到球路高处', '亲手回球留下余云'], function* (r) {
      r.feed(r.p, { x: -3.2, height: 3.2, speed: 6.5, lead: .90, rise: 3.8 });
      yield* arm(r, r.spatial ? 0 : { x: -.13, y: .82 }, .25);
      yield* r.stroke(r.p, 'smash', { max: 4.15 });
      yield* r.show(() => !!r.ent('cloudRest'));
    }),
    dangteng: scene(['来球朝前场飞来', '放藤弓拦住来球', '再按松藤弹向网前'], function* (r) {
      yield* field(r, 'vineNet', r.id, { lead: .8 });
      yield* r.until(() => r.s.ctl?.k === 'vineBow', 1.2);
      yield* r.wait(.28);
      yield* recast(r);
      yield* r.show(() => hitWith(r));
    }),
    haomao: scene(['来球飞向预定防区', '小猴就位，再按截球', '小猴亲自打回对场'], function* (r) {
      const target = at(r, r.id);
      r.feed(r.p, { x: target.x, z: target.z, height: 1.27, lead: .77, rise: .6 });
      yield* arm(r, 0, .17);
      yield* recast(r);
      yield* r.show(() => hitWith(r));
    }),

    // 路先森
    rizhi: scene(['先稳接一次平抽', '改接不同球路', '获得编译标记'], function* (r) {
      r.feed();
      yield* r.stroke();
      yield* r.wait(.34);
      r.cue(1);
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.show(() => !!r.p.cnt.compile);
    }),
    fuzhi: scene(['网前留出守球位置', '放复制体后撤回位', '本体挥拍时复制体回球'], function* (r) {
      r.place(r.p, -2.0);
      r.feed(r.p, { x: -1.26, z: r.spatial ? 1.7 : 0, height: 1.7, lead: .79, speed: 5.2 });
      yield* arm(r, 0, .14);
      r.move(r.p, -1);
      yield* r.wait(.42);
      r.move(r.p);
      const clone = r.ent('clone');
      if (clone) yield* r.stroke(r.p, 'clear', { anchor: { ...r.p, x: clone.x, y: clone.y, z: clone.z || 0 } });
      if(!r.spatial&&r.s.cloneBy===0){
        yield* r.wait(.32);
        yield* recast(r);
        yield* r.show(() => !!clone.swapped);
      }else yield* r.show(() => r.s.cloneBy === 0);
    }),
    jieli: scene(['来球靠近本体', '接力把球垫到拍前', '手动上拍完成接力'], function* (r) {
      r.feed(r.p, { height: 1.85, lead: .68 });
      yield* r.until(() => r.m.castCheck(r.p, r.id) == null, .9);
      yield* arm(r, 0, 0);
      yield* r.until(() => r.s.selfToss === 0 && !r.s.ctl);
      const hit = yield* r.stroke(r.p, 'clear');
      yield* r.show(() => !!hit && !hit.device);
    }),
    zangshu: scene(['先打出真正的羽球', '另放一只脏数据假球', '假球落地还会弹起'], function* (r) {
      r.feed();
      yield* r.stroke(r.p, 'clear');
      yield* arm(r, 0, .15);
      yield* r.show(() => !!r.last('dirtyBounce'), 1.15);
    }),

    // 老陈
    qiandao: scene(['观察对手第一次击球', '对手再次从同一半场出拍', '两次同区建立习惯区'], function* (r) {
      r.place(r.o, 4.6);
      r.feed(r.o);
      yield* r.stroke(r.o, 'clear');
      r.cue(1);
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.show(() => r.p.cnt.habit === 0 && r.m.entsOf('sign', 0).length >= 2);
    }),
    yati: scene(['对手准备接球进攻', '提前写入替换规则', '对方出手变成甜点高球'], function* (r) {
      r.feed(r.o, { height: 2.18, lead: .74 });
      yield* arm(r);
      yield* r.stroke(r.o, 'smash');
      yield* r.show(() => r.s.replacedBy === 0 && r.s.shot === 'lift');
    }),
    yueqiu: scene(['回球将落在己方后场', '预约后场，再按截球', '投影到位代击羽球'], function* (r) {
      r.feed(r.o, { height: 2.16 });
      yield* r.stroke(r.o, 'clear');
      yield* arm(r, 0, .17);
      yield* r.until(() => r.s.crossedNet && r.s.y < 3.1 && r.s.vy < 0, 2);
      yield* recast(r);
      yield* r.show(() => hitWith(r));
    }),
    shuangji: scene(['对手在中场准备启动', '在对面铺开冰区', '折返时打滑保留惯性'], function* (r) {
      r.feed(r.o, { x: 3.8, height: 2.1, lead: 1.02, rise: 2.1, speed: 5.6 });
      yield* arm(r);
      yield* r.wait(.36);
      r.move(r.o, -1);
      yield* r.wait(.22);
      const before = r.o.vx;
      r.move(r.o, 1);
      yield* r.wait(.065);
      const skidded = r.last('iceSkid', e => e.p === 1) && r.o.vx * before > 0;
      yield* r.wait(.31);
      r.move(r.o);
      yield* r.show(skidded);
    }),

    // 果哥
    jihui: scene(['以开局金币进入回合', '稳接来球并打向空当', '赢球奖金换来第一档装备'], function* (r) {
      r.feed(r.p, { height: 2.19 });
      yield* r.wait(.21);
      r.cue(1);
      yield* r.stroke(r.p, 'smash');
      yield* r.show(() => r.m.score[0] > 0 && r.m.marketGearTier(r.p) >= 3);
    }),
    ganggan: scene(['发球前决定押这一分', '支付100金币再发球', '赢分后结算押注收益'], function* (r) {
      r.m.phase = 'serve';
      r.s.held = true;
      r.m.placeHeld();
      yield* arm(r, 0, .39);
      r.press('drop');
      yield* r.show(() => r.m.score[0] === 1 && r.p.market.coins === 800);
    }),
    jiepan: scene(['对手需要往前跟球', '红包撒到跑动路径', '踩到红包弯腰停步'], function* (r) {
      r.feed(r.p, { height: 2.0 });
      yield* r.stroke(r.p, 'drop');
      yield* arm(r, 0, .05);
      yield* r.wait(.61);
      r.move(r.o, 1);
      yield* r.until(() => r.o.buff.grab > 0, .9);
      r.move(r.o);
      yield* r.show(() => r.o.buff.grab > 0);
    }),
    qiquan: prepared(['观察对方接球站位', '投入金币给这拍加金砖', '金砖重球打出额外奖金'], 'smash',
      r => r.m.score[0] > 0 && r.p.market.coins >= 750, { feed: { height: 2.21 } }),

    // 田楚
    canying: scene(['回撤跑向接球位置', '急停转向留下折影', '下一拍兑现折影加成'], function* (r) {
      r.place(r.p, -2.45);
      r.feed(r.p, { x: -3.4, height: 1.95, lead: .89, speed: 5.5, rise: 2.2 });
      r.move(r.p, -1);
      yield* r.wait(.37);
      r.cue(1);
      r.move(r.p);
      yield* r.stroke();
      yield* r.show(() => r.proc()?.label.includes('兑现') || (r.last('hit', e => e.p === 0) && r.p.cnt.mirage?.focus === 0 && !!r.proc()));
    }),
    jingxiang: prepared(['拿到稳定回球机会', '准备真球的落点', '出拍分成一真两假'], 'clear',
      r => r.m.entsOf('fake', 0).filter(e => e.mirage).length === 2, { aim: r => aimAt(r, .76) }),
    meida: scene(['迎向落到身前的来球', '提前假拍垫起真球', '收拍后重新按键补球'], function* (r) {
      r.feed(r.p, { height: 1.98, lead: .71 });
      yield* arm(r,0,.39);
      yield* r.until(() => r.s.selfToss === 0 && r.s.tossSkill === 'meida');
      const hit = yield* r.stroke(r.p, 'drop', { limit: 1.9 });
      yield* r.show(() => !!hit && !hit.device && hit.skill === 'meida');
    }),
    shuizhong: scene(['准备水月后亲手出拍', '真球越网后点第二次', '真球改线并留下假球'], function* (r) {
      r.place(r.o, 5.7);
      r.feed();
      r.cast();
      yield* r.stroke();
      yield* r.until(() => r.s.crossedNet, 1.8);
      r.cue(1);
      yield* recast(r, r.id, aimAt(r, -.9));
      yield* r.show(() => r.m.entsOf('fake', 0).some(e => e.mirage) && !r.s.mirageMoon);
    }),

    // 静川
    kandong: scene(['先把高远球打过网', '连续交替长球和短球', '布局叠满后打出精准落子'], function* (r) {
      r.feed();
      yield* r.stroke();
      r.cue(1);
      for (const btn of ['drop', 'clear', 'drop']) {
        yield* r.until(() => r.s.crossedNet, 1.25);
        yield* r.wait(.22);
        r.cut();
        r.feed();
        yield* r.stroke(r.p, btn);
      }
      yield* r.show(() => r.proc()?.label.includes('精准落子'));
    }),
    jiezou: scene(['来球飞向角色原站位', '再按让幻象接球，本体跑位', '本体起跳重新显形'], function* (r) {
      r.feed(r.p, { height: 1.68, lead: .86, rise: 1.5, speed: 5.2 });
      yield* arm(r, 0, .14);
      r.move(r.p, -1);
      yield* recast(r);
      yield* r.until(() => r.ent('teacherEcho')?.hits > 0, .95);
      r.move(r.p);
      r.press('jump');
      yield;
      yield* r.show(() => r.ent('teacherEcho')?.hits > 0 && r.p.y > .1);
    }),
    biaozhi: scene(['对手准备上网接短球', '在对方路线摆标志桶', '地面跑动被桶挡住'], function* (r) {
      r.feed(r.p, { height: 2.04 });
      yield* r.stroke(r.p, 'drop');
      yield* arm(r, 0, .11);
      r.move(r.o, 1);
      yield* r.until(() => r.proc()?.p === 1, .9);
      r.move(r.o);
      yield* r.show(() => r.proc()?.p === 1);
    }),
    tingyixia: prepared(['看对面是守前还是守后', '准备后用轻拍送球过网', '过网读站位，再改长短'], 'drop',
      r => !!r.s.teacherTarget, { setup: r => r.place(r.o, 5.6) }),

    // 博博
    shihua: scene(['先在低位和中位接球', '再起跳接住高点来球', '集齐三层样本回能回体'], function* (r) {
      r.feed(r.p, { height: 1.15, speed: 5, lead: .44 });
      yield* r.stroke(r.p, 'clear', { max: 1.29 });
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.until(() => r.s.crossedNet, .7);
      r.elapse(0, '切到高球');
      r.feed(r.p, { x: r.p.x + .6, height: 3.0, lead: .60 });
      yield* r.wait(.19);
      r.cue(1);
      r.press('jump');
      yield* r.stroke(r.p, 'smash', { min: 2.8 });
      yield* r.show(() => !!r.proc());
    }),
    jibei: prepared(['高球越过球网', '在脚下升起骨台', '站在台上从高点扣球'], 'smash',
      (r, hit) => hit?.shot === 'smash' && r.p.y >= .9, { feed: { x: -2.68, height: 3.14, lead: .86 }, }),
    yimo: prepared(['来球飞到高处', '张开翼膜抬升站位', '回击后仍可继续猎航'], 'smash',
      (r,hit) => !!hit && r.m.newcomerEnt(r.p,'yimo')?.n===1, { feed: { x: -2.45, height: 2.94, lead: .78, speed: 6 } }),
    weichui: prepared(['收到可进攻的半高球', '准备骨尾，下压挥拍', '回球带上骨尾重击'], 'smash',
      (r, hit) => hit?.skill === 'weichui', { feed: { height: 2.18 }, aim: r => aimAt(r, -.8) }),

    // 苗苗
    dingzhou: scene(['连续滑步和折返积旋', '迎高球转体到击球点', '精准回球触发流转'], function* (r) {
      r.place(r.p, -2.85);
      r.cast('dianbu', r.direction(-1));
      yield;
      yield* r.wait(.32);
      yield* recast(r, 'dianbu', r.direction(1));
      yield* r.wait(.31);
      r.feed(r.p, { x: -1.4, height: 2.95, lead: .5, rise: .7, speed: 6 });
      yield* r.wait(.06);
      r.cue(1);
      r.cast('jieli_jump');
      yield* r.stroke(r.p, 'smash', { reach: .30 });
      yield* r.show(() => !!r.proc());
    }, { kit: ['dianbu', 'jieli_jump'] }),
    dianbu: scene(['来球指向前场空位', '滑步抢位后亲手回球', '第二段折回中场'], function* (r) {
      r.place(r.p, -4.8);
      r.feed(r.p, { x: -1.53, height: 1.97, lead: .62, speed: 5.3 });
      yield* arm(r, r.direction(1), .18);
      const hit = yield* r.stroke(r.p, 'drop');
      yield* r.wait(.23);
      yield* recast(r, r.id, r.direction(-1));
      yield* r.show(() => !!hit && r.p.cnt.nv?.slideDir < 0);
    }),
    bianpai: prepared(['预判落点留出挥拍时间', '选择燕尾的长短再出拍', '羽球过网后弧线改变'], 'clear',
      (r, hit) => hit?.skill === 'bianpai' && !!r.s.nf?.curve, { aim: r => aimAt(r, -.85) }),
    jieli_jump: scene(['高球将落到拍面附近', '转体起跳手动接高球', '再次按键定向俯冲'], function* (r) {
      r.feed(r.p, { x: -2.65, height: 3.12, lead: .60, rise: .8 });
      yield* arm(r, 0, .22);
      const hit = yield* r.stroke(r.p, 'smash');
      yield* r.wait(.13);
      yield* recast(r, r.id, r.direction(1));
      yield* r.show(() => !!hit && r.proc()?.label.includes('俯冲'));
    }),

    // 逐晨
    gongxiu: returnClip(['对手把快球打向身前', '稳接快球借力反打', '借力出球并更快收拍'], 'smash',
      (r, hit) => hit?.skill === 'gongxiu' && !!r.p.cnt.nv?.pressureRest, { feed: { height: 2.17, speed: 15 } }),
    tongqin: prepared(['等对手快球进击球区', '开启通勤，选进攻键', '借来球速度打出反击'], 'smash',
      (r, hit) => hit?.skill === 'tongqin', { feed: { height: 2.23, speed: 14 } }),
    gongwei: prepared(['先准备折纸迎来球', '手动挥拍将球折成镖', '纸镖低阻快速过网'], 'clear',
      (r, hit) => hit?.skill === 'gongwei' && r.s.crossedNet),
    jiaban: prepared(['准备折纸接下一拍', '出球过网后展开双翼', '纸翼收起，球突然下坠'], 'drop',
      (r, hit) => hit?.skill === 'jiaban' && r.s.nf?.paper?.foldAt < r.s.x),

    // 南振
    lvyue: scene(['先打一拍深球积底片', '换短球并启用镜头', '镜头回球消耗底片回复'], function* (r) {
      r.feed();
      yield* r.stroke();
      r.cue(1);
      r.cast('yipai', aimAt(r, -.8));
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'drop', { follow: true });
      yield* r.show(() => r.p.cnt.nv?.filmRefunds > 0);
    }, { kit: ['yipai'] }),
    sanbu: prepared(['来球接近网前', '开启慢镜争取时间', '看清球路后亲手回球'], 'clear',
      (r, hit) => hit?.skill === 'sanbu', { feed: { lead: .57 } }),
    yipai: prepared(['观察对方留出的前场', '预选近点再用吊球回击', '球保留类型并切向近点'], 'drop',
      (r, hit) => hit?.skill === 'yipai', { aim: r => aimAt(r, -.85) }),
    jingmo: prepared(['回球前按下快进', '羽球以正常速度起飞', '沿原来的球路加速'], 'clear',
      (r, hit) => hit?.skill === 'jingmo' && Y.editCutRate(r.s.nf, r.m.time) > 1.3),

    // 朱朱
    moyun: scene(['观察对方的来球', '释放技能积起一层墨', '对手触到附墨球时溅墨'], function* (r) {
      r.feed(r.p, { height: 2.01, lead: .72 });
      yield* r.wait(.24);
      r.cue(1);
      r.cast('luokuan');
      yield* r.stroke(r.p, 'clear');
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.show(() => !!r.p.cnt.club?.inkBurst);
    }, { kit: ['luokuan'] }),
    feibai: prepared(['先读对方接球位置', '备好藏羽再回球', '羽球短时隐去再显形'], 'clear',
      r => Y.clubVisibility(r.m, 1).hidden, { setup: r => r.place(r.o, 5.7), }),
    liubai: scene(['来球飞往滑步后的站位', '滑步自动回击，分出假球', '再次按键闪回残影处'], function* (r) {
      r.place(r.p, -4.45);
      r.feed(r.p, { x: -2.64, height: 1.91, lead: .65 });
      yield* arm(r, r.direction(1), .43);
      const hit = yield* r.until(() => !!hitWith(r), .5);
      yield* r.wait(.24);
      yield* recast(r);
      yield* r.show(() => hit && r.proc()?.label.includes('闪回'));
    }),
    luokuan: prepared(['站稳定住拍面', '选择贴网再手动回球', '朱印标出校准落点'], 'drop',
      r => r.s.clubShot?.risk?.mode === 'net', { x: -2.25, feed: { x: -1.52, height: 1.87, lead: .62, speed: 5 },
        aim: r => aimAt(r, -.72) }),

    // 腾岳
    qiuyou: scene(['先打出一拍稳球', '保持回合连续接三拍', '积成热手强化下一招'], function* (r) {
      yield* volleys(r, ['clear', 'clear', 'clear']);
      r.cue(1);
      yield* r.wait(.24);
      r.cast('kongjie');
      yield* r.show(() => r.m.clubReady(r.p, 'kongjie')?.hot === true);
    }, { kit: ['kongjie'] }),
    ouzhou: scene(['来球朝身前空位飞', '第一段切入并准备换手', '换向后打出强化回球'], function* (r) {
      r.place(r.p, -4.45);
      r.feed(r.p, { x: -3.82, height: 1.99, speed: 5.6, lead: .94, rise: 1.6 });
      yield* arm(r, r.direction(1), .16);
      yield* r.wait(.32);
      yield* recast(r, r.id, r.direction(-1));
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.show(() => r.proc()?.label.includes('突破出手'));
    }),
    gongdan: scene(['来球落向身前', '篮板把来球高高托起', '起跳接补拍完成进攻'], function* (r) {
      r.feed(r.p, { x: -2.86, height: 1.57, lead: .58, rise: -.6, speed: 4.8 });
      yield* arm(r);
      yield* r.until(() => r.s.selfToss === 0 && r.s.tossSkill === 'gongdan', 1.1);
      if (!r.spatial) {
        r.move(r.p, -.58);
        yield* r.wait(.29);
        r.move(r.p);
      }
      yield* r.wait(r.spatial ? .21 : .24);
      r.press('jump');
      yield* r.stroke(r.p, 'smash', { max: 4.3 });
      yield* r.show(() => r.proc()?.label.includes('二次进攻'));
    }),
    kongjie: scene(['启动进攻窗口', '倒计时将结束时出手', '压哨命中，羽球加速'], function* (r) {
      r.cast();
      yield* r.wait(.55);
      r.elapse(3.67, '进攻窗口将结束');
      r.feed(r.p, { height: 2.16, lead: .53 });
      r.cue(1);
      yield* r.stroke(r.p, 'smash');
      yield* r.show(() => r.proc()?.label.includes('压哨绝杀'));
    }),

    // 云衡
    guance: scene(['对手回出高点球', '起跳手动接回高球', '回收一格缓存和3点能量'], function* (r) {
      r.feed(r.p, { x: -2.62, height: 3, lead: .60, speed: 6.4 });
      yield* r.wait(.23);
      r.cue(1);
      r.press('jump');
      yield* r.stroke(r.p, 'smash', { min: 2.62 });
      yield* r.show(() => r.p.cnt.club?.cache === 1 && r.proc()?.label.includes('能量'));
    }),
    lingxin: scene(['开启10秒准备并获得两次过载', '首拍过载让对手耗体', '第二次回球继续附加过载'], function* (r) {
      r.feed(r.p, { lead: .7 });
      yield* arm(r);
      yield* r.stroke();
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.show(() => r.o.cnt.club?.overload?.n === 2 && !r.m.clubReady(r.p, 'lingxin') && r.s.clubShot?.load);
    }),
    kuorong: scene(['准备雾幕并打高远球', '越网高球藏进雾里', '降到雾线下或贴近接球者时显形'], function* (r) {
      r.feed(r.p, { lead: .7 });
      yield* arm(r);
      yield* r.stroke();
      const hidden = yield* r.until(() => Y.clubVisibility(r.m, 1).hidden, 1.8);
      yield* r.show(() => hidden && r.s.live && r.s.crossedNet && !Y.clubVisibility(r.m, 1).hidden);
    }),
    rongzai: scene(['接到对手的过载回球', '熔断清掉过载与收招', '接回过载球，提速并恢复能量'], function* (r) {
      r.o.energy = 75;
      r.feed(r.o, { lead: .72 });
      r.cast('lingxin', 0, r.o);
      yield* r.stroke(r.o, 'clear');
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.until(() => r.p.cnt.club?.overload?.n === 2, .2);
      yield* arm(r, 0, 0);
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.show(() => r.proc()?.label.includes('吸收过载') && !r.p.cnt.club?.overload);
    }, { opponent: 'dong', opponentKit: ['lingxin', null] }),

    // 小学生
    kejian: scene(['先用低球从网底得势', '接着使用换座位', '完成两招连携回能回体'], function* (r) {
      yield* rollUnderNet(r);
      yield* r.until(() => r.p.skillCd <= 0, .25);
      r.cast('huanzuo');
      yield* r.show(() => !!r.proc());
    }, { kit: ['dixia', 'huanzuo'] }),
    dixia: scene(['准备接近网带的低球', '手动一拍让球滑过网底', '再按控制弹起位置'], function* (r) {
      yield* rollUnderNet(r);
      yield* r.show(() => r.s.crossedNet && r.s.skillTag === 'dixia' && !r.s.ctl);
    }),
    chuanmen: scene(['对手即将出拍，靠近网', '钻网去对面等对手先打', '截住回球然后自动回家'], function* (r) {
      r.place(r.p, -1.75);
      r.place(r.o, 3.3);
      r.feed(r.o, { height: 2.04, lead: .68, speed: 5.3 });
      yield* arm(r, 0, .22);
      yield* r.stroke(r.o, 'drop');
      const hit = yield* r.stroke(r.p, 'clear');
      yield* r.show(() => hit?.skill === 'chuanmen' && r.p.x < -.5);
    }),
    huanzuo: scene(['短球落向对手身前', '锁定旧位并画出新座位', '对手被调离接球位置'], function* (r) {
      r.place(r.o, 2.2);
      r.feed(r.p, { height: 2 });
      yield* r.stroke(r.p, 'drop');
      yield* arm(r, 0, .06);
      yield* r.show(() => r.proc()?.label.includes('被') || r.o.cnt.school?.seatMove);
    }),

    // 霖余
    jiyao: scene(['来球飞向纸车行进线', '纸车垫球，等球落向拍前', '亲手补拍触发谢幕收益'], function* (r) {
      yield* cartAssist(r);
      yield* r.show(() => !!r.proc());
    }, { kit: ['tianan'] }),
    tianan: scene(['预判较低来球的落点', '纸车巡过来球路线', '车头垫起，角色补拍'], function* (r) {
      const hit = yield* cartAssist(r);
      yield* r.show(() => hit?.skill === r.id && !hit.device);
    }),
    jiaoyan: scene(['来球飞向武生守区', '布置武生，再按开拍', '武生截击，消耗一拍'], function* (r) {
      r.feed(r.p, { x: -1.78, height: 1.65, lead: .75, speed: 6.2 });
      yield* arm(r, 0, .15);
      yield* r.wait(.27);
      yield* recast(r);
      yield* r.show(() => hitWith(r)?.device && r.ent('paperPuppet')?.n === 1);
    }),
    fanlun: scene(['落点接近戏台', '再次按键让翻板抬球', '跟进补拍，余一次翻板'], function* (r) {
      const hit = yield* cartAssist(r, 'fanlun');
      yield* r.show(() => hit?.skill === r.id && !hit.device && r.ent('paperStage')?.n === 1);
    }),

    // 沐秋
    wuhou: scene(['接到来球，先记高远', '再记一次吊球和进攻', '三拍入谱，球型带来加成'], function* (r) {
      r.feed();
      yield* r.stroke();
      r.cue(1);
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'drop', { follow: true });
      yield* r.until(() => r.s.crossedNet, 1.1);
      r.cut();
      r.feed(r.p, { height: 2.17 });
      yield* r.stroke(r.p, 'smash');
      yield* r.show(() => r.p.cnt.garden?.notes.join('') === 'CDF');
    }),
    luchao: scene(['亲手打三拍高远球配种', '播种伞冠蒲，等到成熟', '靠近再按，借叶起跳'], function* (r) {
      yield* volleys(r, ['clear', 'clear', 'clear']);
      yield* r.until(() => r.s.crossedNet, 1.13);
      r.cut();
      yield* arm(r, 0, .11);
      yield* r.until(() => r.ent('specimen')?.stage === 2, 3.1);
      yield* recast(r);
      yield* r.show(() => r.p.buff.canopy > 0 && r.p.y > .25);
    }),
    qianhua: scene(['在己方拍前种下大嘴花', '花成熟后挥拍送过球网', '扎根后咬住靠近的对手'], function* (r) {
      r.place(r.p, -.46);
      r.place(r.o, 2.2);
      r.cast();
      yield* r.wait(.7);
      r.elapse(7.35);
      r.cue(1);
      r.press('clear');
      yield* r.until(() => r.ent('mouthFlower')?.hits > 0 && !r.ent('mouthFlower')?.flying, 3.1);
      const flower = r.ent('mouthFlower');
      if (flower?.x > 0) {
        r.elapse(2.55);
        for (let i = 0; i < 170 && !(r.o.buff.jawBind > 0); i++) {
          r.steer(r.o, flower.x, flower.z);
          yield;
        }
        r.move(r.o);
      }
      yield* r.show(() => r.o.buff.jawBind > 0);
    }),
    xingyin: scene(['高远、吊球、进攻，各记一拍', '按花谱依次挂蓝、粉、金三藤', '腾空触藤，坠足、束腕、汲力'], function* (r) {
      r.feed();
      yield* r.stroke();
      yield* r.stroke(r.o, 'clear', { follow: true });
      yield* r.stroke(r.p, 'drop', { follow: true });
      r.cut();
      r.feed(r.p, { height: 2.17 });
      yield* r.stroke(r.p, 'smash');
      r.cut('花谱集齐 · 挂藤守场');
      yield* arm(r);
      yield* recast(r);
      yield* recast(r);
      const vines = r.m.entsOf('siphonVine', r.p.idx);
      yield* r.wait(.36);
      let triggered = 0;
      for (const vine of vines) {
        if (triggered) r.cut('落地后 · 再次腾空');
        r.place(r.o, vine.x, vine.z);
        r.feed(r.o, { height: 2.68, lead: 1.05, speed: 5.2 });
        yield* r.wait(.24);
        r.press('jump', undefined, r.o);
        const reached = yield* r.until(() => r.proc()?.vineNote === vine.note, .7);
        if (!reached) break;
        if (!triggered) r.cue(2);
        triggered++;
        yield* r.wait(.86);
      }
      r.result = triggered === 3;
    }),

    // 小管
    suxieben: scene(['对手正在后撤追球', '按写生记下动作与站位', '写真留存，可接三种画技'], function* (r) {
      r.flight(r.o, { x: -1.2, y: 2.34, vx: 9.2, vy: 3.1, shot: 'clear' });
      r.move(r.o, -1);
      yield* r.wait(.37);
      r.cue(1);
      r.press('sketch');
      yield* r.wait(.52);
      r.move(r.o);
      yield* r.show(() => r.p.cnt.sketch?.heading === 'retreat');
    }),
    nuoxiang: scene(['看对手后撤时先写生', '同向窗口内再次按技能', '把对手移回写真里的位置'], function* (r) {
      r.flight(r.o, { x: -1.2, y: 2.54, vx: 9.3, vy: 3.1, shot: 'clear' });
      r.place(r.o, 2.4);
      r.move(r.o, -1);
      yield* r.wait(.27);
      r.press('sketch');
      yield* r.wait(.44);
      r.move(r.o);
      yield* arm(r, 0, 0);
      yield* r.show(() => r.proc()?.label === '换位' && Math.abs(r.o.x - r.p.cnt.sketch.x) < .3);
    }),
    gaifeng: scene(['对方正打出一拍进攻', '写生后按改锋补改', '飞行中的杀球改成吊球'], function* (r) {
      r.feed(r.o, { height: 2.21, lead: .54 });
      yield* r.stroke(r.o, 'smash');
      r.press('sketch');
      yield* r.wait(.18);
      yield* arm(r, 0, 0);
      yield* r.show(() => r.proc()?.label.includes('补改') && r.s.shot === 'drop');
    }),
    jiebi: scene(['在对手移动时留下写真', '走进己方借笔影点', '变身并用自己的能量放星门'], function* (r) {
      r.place(r.p, -1.7);
      r.place(r.o, 3.7);
      r.flight(r.p, { x: 3.2, y: 2.9, vx: -6.2, vy: 3.3, shot: 'clear' });
      r.move(r.o, -.65);
      yield* r.wait(.22);
      r.press('sketch');
      yield* r.wait(.08);
      r.move(r.o);
      const photo = r.p.cnt.sketch;
      r.cue(1);
      if (photo) {
        const target = Y.sketchTarget(photo);
        r.move(r.p, -1);
        yield* r.until(() => Math.abs(r.p.x - target.x) < .48, .9);
        r.move(r.p);
      }
      r.cast();
      yield;
      yield* r.wait(.29);
      r.cast('xingmen');
      yield* r.show(() => r.p.cnt.borrow?.identity === 'xingxing' && !!r.ent('gate'));
    }, { opponent: 'xingxing', opponentKit: ['xingmen', 'yueliang'] }),

    // 滕总
    hecai: scene(['先唤出彩球再衔接飞索', '连续衔接不同招式叠起喝彩', '提速并点亮头顶聚光灯'], function* (r) {
      r.place(r.p, -4.4);
      r.feed(r.p, { x: -2.3, height: 2.35, lead: 1.05 });
      yield* r.wait(.12);
      r.cast('caiqiu');
      yield* r.wait(.16);
      r.cue(1);
      r.cast('feisuo', aimAt(r, .65));
      yield* r.wait(.32);
      r.cue(2);
      yield* r.show(() => (r.p.cnt.circus?.encore || 0) >= 1 && !!r.proc('hecai'));
    }),
    feisuo: scene(['甩出高空飞索掠向落点', '黄金时机再按触发完美脱索空翻', '借轻盈滞空亲手完成回球'], function* (r) {
      r.place(r.p, -4.8);
      r.feed(r.p, { x: -2.05, height: 4.2, lead: .82 });
      yield* arm(r, aimAt(r, .72), .14);
      yield* r.wait(.42);
      r.cue(2);
      yield* recast(r, 'feisuo', aimAt(r, .4));
      const hover = r.p.cnt.circus?.hover > 0;
      const hit = yield* r.stroke(r.p, 'smash', { max: 5.8, reach: .48 });
      yield* r.show(() => hover && !!hit && r.s.crossedNet && !!r.proc('hecai'));
    }),
    caiqiu: scene(['唤出彩球自动踩球提速', '再按将彩球踢向低空来球', '彩球高高顶起后亲手补拍过网'], function* (r) {
      r.place(r.p, -4.2);
      r.feed(r.p, { x: -2.0, height: 1.05, speed: 5.2, lead: .92, rise: .55 });
      yield* arm(r, 0, .12);
      yield* r.wait(.22);
      r.cue(2);
      yield* recast(r, 'caiqiu', aimAt(r, .75));
      yield* r.until(() => r.s.selfToss === 0 && r.s.tossSkill === 'caiqiu', 1.4);
      const hit = yield* r.stroke(r.p, 'clear', { follow: true });
      yield* r.show(() => !!hit);
    }),
    huoquan: scene(['在身前架起燃烧的马戏火圈', '亲手挥拍让羽毛球穿圈点燃火焰', '穿圈加速并叠起喝彩'], function* (r) {
      r.place(r.p, -3.5);
      r.feed(r.p, { x: -3.2, height: 2.05, lead: .82 });
      yield* arm(r, 0, .14);
      const hit = yield* r.stroke(r.p, 'smash');
      yield* r.until(() => !!r.s.circusFlame, .8);
      yield* r.show(() => !!hit && !!r.s.circusFlame);
    }),
  };
  Y.SKILL_REPLAYS = scenes;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
