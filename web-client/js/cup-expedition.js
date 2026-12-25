'use strict';
module.exports=function expedition(Y,{randomFor,shuffle,styles},baseCards){
  // 新规则与抽签绑定。旧存档仍按原来的牌序与路线逐关复盘。
  const current=run=>[3,4,5].includes(run?.rulesVersion)&&run.build?.version===2&&(run.format!=='trial'||run.rewardVersion===2);
  const halls=[
    {name:'竹影小馆',venue:'bamboo',style:0,rule:'对手够球 +8%，短球得分回 8 体力。',mechanic:'竹影封网',counter:'多打高远深球拉开站位，少和对手拼网前。',stats:{reach:1.08},shortWinStam:8,pool:'球路'},
    {name:'逆风栈桥',venue:'harbor',style:2,rule:'对手体耗 -15%，单分第 5 拍回 8 体力。',mechanic:'逆风耐力',counter:'少打持久拉锯，抓半场机会果断快攻。',stats:{stamCost:.85},rallyStam:8,pool:'步法'},
    {name:'霓虹夜场',venue:'neon',style:1,rule:'对手开局 +20 能量，放招后回 8 体力。',mechanic:'霓虹充能',counter:'防对手开局抢招，留体力应对爆发。',energy:20,skillStam:8,pool:'蓄能'},
    {name:'落日练习馆',venue:'sunset',style:3,rule:'双方开局 +15 能量，先放招返 6 能量。',mechanic:'落日抢先',counter:'抢先放出第一招，拿住节奏先手。',both:15,firstCastRefund:6,pool:'技能'},
    {name:'快步球馆',venue:'arena',style:0,rule:'对手启动 +15%，折返跑动极快。',mechanic:'疾步启动',counter:'长短变速调动，少打单调高远球。',stats:{accel:1.15},pool:'步法'},
    {name:'极光工坊',venue:'aurora',style:3,rule:'对手控球 +12%，每 3 拍 +8 能量。',mechanic:'极光共鸣',counter:'用重扣或技能打断对手连拍节奏。',stats:{control:1.12},rallyEnergy:8,pool:'联动'},
    {name:'雷鸣穹顶',venue:'arena',style:1,rule:'对手力量 +10%，偏爱连续跳杀。',mechanic:'雷鸣高压',counter:'压低回球弧度，少送半场高球。',stats:{power:1.10},pool:'球路'},
    {name:'镜湖静室',venue:'bamboo',style:3,rule:'对手控球 +10%、体耗 -10%，攻守均衡。',mechanic:'镜湖沉心',counter:'靠流派共鸣与技能组合打开突破口。',stats:{control:1.10,stamCost:.90},pool:'联动'},
  ];
  const eliteAffixes=[
    {id:'swift',name:'疾步突袭',desc:'移速 +8%，开局 +14 能量',extraEnergy:14},
    {id:'iron',name:'铁壁回气',desc:'移速 +8%，每次失分回 16 体力',lossStam:16},
    {id:'surge',name:'高压连击',desc:'移速 +8%，每次得分 +10 能量',winEnergy:10},
    {id:'crusher',name:'寒锋压迫',desc:'移速 +8%，力量 +10%',stats:{power:1.10}},
    {id:'phantom',name:'幻影步法',desc:'移速 +8%，体耗 -14%',stats:{stamCost:.86}},
  ];
  const guardians=[
    {name:'网前哨兵',style:0,mechanic:'封网戒备',tip:'移速 +12%，擅长短发。你连续打短球时，对手会顺势回 8 体、+8 能。',counter:'高远调后场再放网，别在网前连拼短球。',stats:{move:1.12},antiShort:true},
    {name:'港湾重炮',style:1,mechanic:'重锤蓄压',tip:'力量 +16%，偏爱跳杀。每次得分额外 +10 能量。',counter:'压低过网弧度，用短吊逼其上网。',stats:{power:1.16},winEnergy:10},
    {name:'双面馆主',style:2,mechanic:'双相切换',tip:'前期守底线，任一方到 8 分时回 25 体并变阵抢网（移速 +12%）。',counter:'前半局抢分，8 分变阵后多挑后场破抢网。',shift:0,shiftHeal:25},
    {name:'夜班技师',style:3,mechanic:'过载电路',tip:'开局 +28 能量，每次失分补 7 能量，随时反手开招。',counter:'预留救球体力，或靠汲能控场打断节奏。',energy:28,loss:7},
    {name:'铁肺守门人',style:2,mechanic:'钢铁耐力',tip:'体耗 -20%，得分回 12 体，第 6 拍再回 10 体。',counter:'别打消耗战，靠猛攻爆发尽快得分。',stats:{stamCost:.80},winStam:12,rallyHeal6:10},
    {name:'落日追身手',style:1,mechanic:'暮光反扑',tip:'任一方到 8 分后转守后场：力量 +15%，失分补 8 能量。',counter:'后半局防连续重扣，用短吊和控球稳住节奏。',shift:2,shiftLossEnergy:8},
    {name:'雷霆教官',style:1,mechanic:'暴风节拍',tip:'力量 +12%、启动 +10%，开局 +18 能，逢偶数总分 +10 能量。',counter:'抓奇数分抢攻压制，别让对手囤满能量。',stats:{power:1.12,accel:1.10},energy:18,evenEnergy:10},
    {name:'镜渊宗师',style:3,mechanic:'镜面反制',tip:'控球 +16%、够球 +10%。你每次放招，对手借势回 8 体、+6 能。',counter:'把技能留给必杀或救险关键拍，少盲目放招。',stats:{control:1.16,reach:1.10},mirrorCast:true},
  ];
  const patterns=[
    ['net','启动快 12%，每分首次网前接短球回 8 体，随即压网。','先挑深，再放短。',{stats:{accel:1.12}}],
    ['cannon','力量加 10%，每分首次跳杀得 6 能量。','压低回球，再挡到网前。',{stats:{power:1.10}}],
    ['duo','先守底线，任一方到 8 分时回 24 体，改短发抢网。','先吊前，变阵后推后场。',{shift:0,shiftHeal:24}],
    ['tech','开场加 28 能，亮招择机出手，每分首招最多返 8 能。','看到预备提示就变线，诱使他交招。',{energy:28}],
    ['wall','体耗减 12%，每分首次在中场挡杀放短回 14 体。','先调离中场，四拍后趁他前压挑深。',{stats:{stamCost:.88}}],
    ['chase','抓冲刺打身后，每分首次追身成功解减速、得 7 能。','看到追身提示，急停折返。'],
    ['storm','总分为偶数时快攻两拍，每拍回 5 体、得 4 能。','挡住两拍再反攻。'],
    ['mirror','近三分同招得分两次就预判，每分首次接回该招得 10 能。','重复起手，改用另一种球路收尾。']
  ];
  const groups={net:'ranran pupil xingxing tengzong',length:'canglan lu zhu bobo',power:'houzi sun guoge xiaohong',counter:'mage dong ruibao laochen',switch:'dingding zhuzhu tianchu lingfeng nan miaomiao',trap:'linyu muqiu xiaoguan'};
  const familyOf=Object.fromEntries(Object.entries(groups).flatMap(([type,ids])=>ids.split(' ').map(id=>[id,type])));
  // Scouting describes actual shot selection, even before a second skill is available.
  const scouting={
    net:['抢网','短发前压，近网抢扑。','挑深越顶，再放短。'],
    length:['追底','长发压后，退太深会被吊前。','提前在中场截击。'],
    power:['重炮','见半场高球就会抢跳杀。','压低球路，接杀后放短。'],
    counter:['反击','接杀后喜欢挡回网前。','首杀后跟进，准备再扑。'],
    switch:['变速','用长短交替拉开你的站位。','回中急停，别追到底线。'],
    trap:['调动','看站位调前后，拉开空当。','守住中场，先骗出落点。']
  };
  const chapterNames=[['街区开场','鹅湾初赛','竹林邀约'],['港湾追风','灯下巡回','渡口夜赛'],['羽冠之夜','山巅决胜','星场终章']];
  const cache=new WeakMap();
  function map(run){
    const old=cache.get(run);if(old?.seed===run.seed)return old;
    const rand=randomFor(run.seed,70,0),boss=shuffle(guardians,rand);
    const chapters=chapterNames.map((names,i)=>({
      name:names[Math.floor(rand()*names.length)],fork:i===0?1:rand()<.5?0:1,
      double:i>0&&rand()<.5,deck:shuffle(halls,rand),affixes:shuffle(eliteAffixes,rand),boss:boss[i],
    }));
    const result={seed:run.seed,chapters};cache.set(run,result);return result;
  }
  function room(run,i,alt){
    const act=Math.floor(i/3),pos=i%3,ch=map(run).chapters[act];let boss=pos===2?ch.boss:null;
    const v5=run.rulesVersion===5;
    if(v5&&boss){
      const [pattern,tip,counter,perks]=patterns[guardians.indexOf(boss)];
      boss={name:boss.name,mechanic:boss.mechanic,pattern,tip,counter,style:boss.style,...perks};
    }
    const fork=!boss&&(pos===ch.fork||ch.double),elite=fork&&(alt??(run.build.lanes[i]==='elite'));
    const prev=i%3===1&&run.build.lanes[i-1]==='elite';
    const hall=ch.deck[(pos===2?5:pos*2+Number(elite)+(prev?1:0))%ch.deck.length];
    const affix=elite?ch.affixes[pos%ch.affixes.length]:null;
    const rivals=run.entrants.filter(k=>k!==run.hero),opponent=rivals[act*5+(boss?4:pos*2+Number(elite))];
    let persona=familyOf[opponent];
    if(v5&&pos===1&&familyOf[rivals[act*5+Number(prev&&(ch.double||ch.fork===0))]]===persona){
      persona=({net:'switch',length:'trap',power:'counter',counter:'length',switch:'net',trap:'power'})[persona];
    }
    const scout=v5&&!boss&&scouting[persona];
    const scale=run.rulesVersion>=4?cardCurve:current(run)?circuitCurve:curve;
    const d=Math.min(.94,scale[run.series][i]+(elite ? .06 : boss ? .04 : 0));
    const level=d<.20?'easy':d<.60?'normal':d<.80?'hard':'nightmare';
    const kit=Y.rivalKit(opponent,level,randomFor(run.seed,71,i*2+Number(elite)));
    if(!act&&!boss&&!elite)kit[1]=null;
    const mergedStats={...(boss?boss.stats:hall.stats)};
    // 后两幕球员随赛程成长，补偿玩家新增的步法与追球范围。加成在对手情报中明示。
    const pace=current(run)?({rookie:[0,0,3],open:[0,3,7],masters:[0,6,10]})[run.series][act]:0;
    // The v3 pace bonus compensated for multiplicative passive movement bonuses.
    // v4 earns movement through rally actions, so retain only a small late-stage bonus.
    const footwork=run.rulesVersion>=4?Math.round(pace*.4):pace&&boss?pace+(run.series==='masters'?4:2):pace;
    // 读招只惩罚连续重复的球路。首幕留给玩家认识馆主本身的机制。
    const readAfter=!v5&&current(run)&&boss?(act===2?(run.series==='masters'?2:3):act===1&&run.series==='masters'?3:0):0;
    if(affix?.stats)for(const [k,v] of Object.entries(affix.stats))mergedStats[k]=(mergedStats[k]||1)*v;
    return {
      act,...(v5?{persona}:{}),...(run.rulesVersion>=4?{index:i}:{}),chapter:ch.name,boss,fork,elite,affix,hall,opponent,level,d,venue:hall.venue,kit,
      name:boss?.name||hall.name,target:boss?15:7,
      footwork,readAfter,tip:boss?boss.tip+(readAfter?' 每分首次连打'+readAfter+'拍同类，馆主解除减速，回12体8能。':''):affix?`${hall.rule} 精英「${affix.name}」：${affix.desc}。`:hall.rule,
      mechanic:boss?boss.mechanic:affix?affix.name:hall.mechanic,counter:boss?(readAfter?'交替球路。':'')+boss.counter:hall.counter,
      stats:mergedStats,energy:((boss||hall).energy||0)+(affix?.extraEnergy||0),both:boss?0:hall.both||0,
      ...(scout?{tip:scout[1]+hall.rule+(affix?' '+affix.desc:''),counter:scout[2],mechanic:scout[0]+'型'}:{}),
      style:styles[(boss||hall).style],pool:boss||elite?'珍藏':hall.pool,
      secondStyle:boss?.shift!=null?styles[boss.shift]:null,
    };
  }
  // 每三关逐步加压。馆主后留一场练新牌，各幕的常规场和馆主逐幕变强。
  const curve={
    rookie:[.03,.07,.12, .12,.22,.34, .29,.42,.56],
    open:[.09,.15,.21, .20,.32,.45, .37,.51,.65],
    masters:[.48,.54,.66,.52,.62,.72,.54,.68,.86],
  };
  const circuitCurve={
    rookie: [.03,.075,.125, .135,.26,.385, .355,.49,.625],
    open:   [.13,.19,.23,   .245,.435,.59, .54,.715,.855],
    masters:[.23,.30,.37,   .38,.55,.67,   .64,.79,.90],
  };
  const cardCurve={
    rookie: [.03,.075,.125, .135,.24,.36, .33,.45,.56],
    open:   [.13,.19,.23,   .245,.405,.54, .49,.625,.745],
    masters:[.23,.30,.37,   .38,.515,.61, .58,.695,.80],
  };
  const habitOf={rookie:3,open:2,masters:3};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const entry={
    shots:{react:.56,err:.84,timing:.082,recover:.54,recDelay:.42,smash:.04,tactical:.12,read:.04,judgeOut:.45,serveQ:.50,longServe:.62,brain:0},
    skills:{interval:.75,precision:.43,chance:.24},
  };
  const competitiveEntry={
    shots:{react:.30,err:.62,timing:.048,recover:.82,recDelay:.20,smash:.52,tactical:.50,read:.30,judgeOut:.70,serveQ:.62,longServe:.62,brain:.08},
    skills:{interval:.30,precision:.26,chance:.55},
  };
  const peak={
    shots:{react:.12,err:.19,timing:.015,recover:1,recDelay:.04,smash:.86,tactical:.92,read:.86,judgeOut:.96,serveQ:.90,longServe:.46,brain:.72},
    skills:{interval:.12,precision:.06,chance:.96},
  };
  const masterPeak={
    shots:{react:.095,err:.12,timing:.011,recover:1,recDelay:.02,smash:.90,tactical:.98,read:.98,judgeOut:.99,serveQ:.94,longServe:.40,brain:.98},
    skills:{interval:.07,precision:.035,chance:1},
  };
  function tuneParameters(start,end,d){
    const values={};
    for(const key of Object.keys(start))values[key]=lerp(start[key],end[key],d);
    return values;
  }
  const mastersStart={
    shots:tuneParameters(entry.shots,competitiveEntry.shots,.64),
    skills:tuneParameters(entry.skills,competitiveEntry.skills,.64),
  };
  const openPeak={
    shots:tuneParameters(peak.shots,masterPeak.shots,.5),
    skills:tuneParameters(peak.skills,masterPeak.skills,.5),
  };
  function tuning(run,i){
    const series=run.series,classic=run.format!=='trial',modern=current(run);
    const st=classic?null:room(run,i);
    // 经典杯按赛程实际长度插值，避免半决赛与决赛直接跳一整档。
    const endpoints=run.rulesVersion>=4?{rookie:[.15,.54],open:[.39,.77],masters:[.46,.86]}:
      {rookie:[.15,.56],open:[.39,.82],masters:[.46,.91]};
    const d=classic?lerp(...endpoints[series],i/(Y.Tournament.view(run).length-1)):st.d;
    const start=series==='masters'?(modern?mastersStart:competitiveEntry):entry;
    const end=modern&&series==='masters'?masterPeak:modern&&series==='open'?openPeak:peak;
    const L=tuneParameters(start.shots,end.shots,d);
    const SL=tuneParameters(start.skills,end.skills,d);
    SL.combo=d>=.6?3:d>=.28?2:d>=.12?1:0;
    SL.reserve=Math.round(lerp(8,20,d));
    if(st?.boss?.pattern){
      // Guardians recover sooner and get more consistent on difficult
      // contacts. Preserve the series-specific opening reaction window.
      L.recDelay*=.78;
      L.err*=.92;
      L.timing*=.93;
      L.recover+=.22*(1-L.recover);
      SL.precision*=.85;
      SL.chance+=.18*(1-SL.chance);
    }
    // 第七关是释放强度的一关：新秀给两次可接的展示球，公开给一次，大师只公示习惯。
    const showcase=series==='rookie'?2:series==='open'?1:0;
    return {d,L,SL,habitAfter:habitOf[series],showcase:!classic&&i===6&&!st.elite&&!st.boss?showcase:0};
  }
  const archetypes={
    power:{id:'power',name:'狂风杀阵',short:'猛攻',color:'#ff8e72',icon:'bolt',tiers:[
      {need:2,name:'破风重压',desc:'扣杀让对手掉 4 体力，你得 5 能量。先长球再扣杀，改为掉 10、得 8，对手接球质量再降 20%。'},
      {need:4,name:'雷霆万钧',desc:'每分第一次扣杀让对手接球质量降低 30%，减速 0.6 秒，额外消耗 16 体力。'},
    ]},
    trick:{id:'trick',name:'鬼手网前',short:'诡变',color:'#8ae8cf',icon:'eye',tiers:[
      {need:2,name:'织网寒丝',desc:'先打长球再打短球，对手消耗 7 体力，你获得 5 能量。'},
      {need:4,name:'镜花水月',desc:'长球后打短球，有 75% 的机会让球过网急坠，对手接球质量降低 26%。'},
    ]},
    endure:{id:'endure',name:'疾影长息',short:'续航',color:'#9ee4b8',icon:'steps',tiers:[
      {need:2,name:'气定神闲',desc:'每分第 3、6 次回球各回 10 体力、得 5 能量。首次救球再回 6 体力。'},
      {need:4,name:'永动疾风',desc:'体力高于 65 时，回球让对手掉 6 体力，你得 4 能量。首次低于 45 回 20 体力，第 4 拍回 12。'},
    ]},
    arcane:{id:'arcane',name:'灵能狂潮',short:'灵能',color:'#86dcff',icon:'spark',tiers:[
      {need:2,name:'灵流共振',desc:'放技能让对手掉 10 体力。再拿下这分，你回 12 体力、得 10 能量。'},
      {need:4,name:'万法归宗',desc:'同一分内连放技能，最多返还 14 能量。放技能后下一拍，对手接球质量降低 30%。'},
    ]},
    gambit:{id:'gambit',name:'险中求胜',short:'逆转',color:'#ffbe7d',icon:'flag',tiers:[
      {need:2,name:'破釜沉舟',desc:'落后时每次回球，对手掉 8 体力，你回 5 体力、得 5 能量。每分首次接杀也有效。'},
      {need:4,name:'背水狂澜',desc:'落后或到局点，回球有 45% 机会让对手减速 0.5 秒、接球质量降低 30%，你回 10 体力、得 8 能量。'},
    ]},
  };
  // 起手／衔接／终结：同一流派里的牌各司其职，发牌时优先补齐玩家缺的那一环。
  const originalRoles={
    power:{open:['powerCore','jumpSpring','thunder'],link:['switchGrip','stepChase'],close:['critFeather','shockWave']},
    trick:{open:['cut','sweetSpot'],link:['leaf','switch','switchGrip','frost','netCharge','stepChase'],close:['phantomDrop','netTrap','pressLine','poise','longArm']},
    endure:{open:['third','ironLung'],link:['spring','footwork','swiftSole','rescueMid','supportTap'],close:['rescue','breath','weave','rebound','deepRest','longArm','mirageStep','comboSpark']},
    arcane:{open:['coil','battery'],link:['tempoBank','siphonHit','overdriveHit','supportTap','netCharge','switch'],close:['chase','comboSpark','shockWave','rebound']},
    gambit:{open:['surge','chase','breath'],link:['rescueMid','mirageStep'],close:['rescue']},
  };
  const roles={...originalRoles,
    trick:{...originalRoles.trick,link:[...originalRoles.trick.link,'weave']},
    arcane:{...originalRoles.arcane,link:[...originalRoles.arcane.link,'surge']},
  };
  const roleNames={open:'起手',link:'衔接',close:'终结'};
  const intents=Object.keys(archetypes);
  // 报名页的一句话：让玩家不必读完整规则就知道这届该怎么打。
  const intentNotes={
    power:'先把对手调到后场，等球升高再扣杀。',
    trick:'先打远，再轻吊到网前，让对手来回跑。',
    endure:'跑回中场站稳，再用省下的体力抢高点。',
    arcane:'放招后亲手接球，攒好抵扣再放下一招。',
    gambit:'低位救险换取下一拍机会，落后也能反攻。',
  };
  const baseTags={
    cut:['trick'],leaf:['trick'],frost:['trick'],thunder:['power'],spring:['endure'],coil:['arcane'],
    third:['endure'],switch:['trick','arcane'],rescue:['endure','gambit'],poise:['trick'],footwork:['endure'],
    breath:['endure','gambit'],battery:['arcane'],glass:['power','gambit'],rush:['endure','gambit'],
    anchor:['trick','gambit'],sparkDebt:['arcane','gambit'],silk:['trick','gambit'],first:['trick'],
    surge:['gambit','arcane'],reserve:['endure','gambit'],counter:['power','endure'],relay:['arcane'],rations:['endure'],
  };
  for(const [id,tags] of Object.entries(baseTags))if(baseCards[id])baseCards[id].tags=tags;
  const additions={};
  const ability=(id,name,kind,desc,icon,stats,tags=[])=>{additions[id]={id,name,kind,desc,icon,stats,tags};};
  const addContract=(id,name,benefit,cost,icon,stats,tags=[])=>{additions[id]={id,name,kind:'契约',desc:benefit+'，'+cost+'。',benefit,cost,icon,stats,tags:[...new Set([...tags,'gambit'])]};};
  ability('weave','交错拍面','联动','连续使用不同球路回击，每次切换回 4 体力。','map',null,['trick','endure']);
  ability('tempoBank','三拍蓄势','联动','单分第 3 次回球，额外 +10 能量。','spark',null,['arcane']);
  ability('chase','回身起势','步法','失分后的下一分，首次回球 +12 能量。','steps',null,['gambit','arcane']);
  ability('netCharge','贴网拾电','蓄能','短球 +3 能量，完美短球额外再 +3 能量。','bolt',null,['trick','arcane']);
  ability('pressLine','压线借力','球路','完美长球使对手接球质量 -18%。','target',null,['trick']);
  ability('rebound','还以颜色','联动','回球后再放招，单分首次回 10 体力。','retry',null,['arcane','endure']);
  ability('switchGrip','双面拍柄','球路','先放短球再扣杀，对手接球质量降低 24%。','racket',null,['power','trick']);
  ability('deepRest','深场呼吸','步法','完美回球回复 5 体力。','steps',null,['endure']);
  addContract('tuning','紧弦调校','控球 +16%','启动 -8%','target',{control:1.16,accel:.92},['trick']);
  ability('lastCall','局点回声','珍藏','任一方达局点时，每次回球 +8 能量。','flag',null,['gambit','arcane']);
  ability('cleanArc','守线拍','珍藏','够球范围 +11%，控球 +7%。','racket',{reach:1.11,control:1.07},['trick']);
  ability('highGear','轻羽鞋钉','珍藏','启动 +16%，体耗 -8%。','steps',{accel:1.16,stamCost:.92},['endure']);
  ability('powerCore','重羽配重','基础','击球力量提高 14%。','bolt',{power:1.14},['power']);
  ability('swiftSole','风驰胶底','步法','跑速提高 10%，起步快 12%，体力消耗降低 6%。','steps',{move:1.10,accel:1.12,stamCost:.94},['endure']);
  ability('ironLung','丹田长息','步法','体力恢复 +22%，体耗 -12%。','retry',{regen:1.22,stamCost:.88},['endure']);
  ability('sweetSpot','黄金甜区','球路','控球精准度提高 16%。','target',{control:1.16},['trick']);
  ability('longArm','展翼臂展','基础','接球范围扩大 13%。','racket',{reach:1.13},['trick','endure']);
  ability('jumpSpring','腾空弹垫','基础','起跳速度提高 14%，击球力量提高 8%。','up',{jump:1.14,power:1.08},['power']);
  ability('critFeather','暴击疾羽','球路','回球有 22% 概率让对手接球质量降低 34%，多消耗 12 体力。','bolt',null,['power']);
  ability('phantomDrop','幻影急坠','球路','短球 30% 概率落叶急坠，且对手接球 -20%。','pin',null,['trick']);
  ability('shockWave','震荡拍浪','球路','扣杀 34% 概率减速对手 0.65 秒，自回 8 能量。','bolt',null,['power','arcane']);
  ability('siphonHit','汲能击球','蓄能','完美回球 45% 概率吸取对手 10 能量。','spark',null,['arcane']);
  ability('mirageStep','幻步借力','步法','救球立即回 14 体力，40% 概率使对手接球 -26%。','shield',null,['endure','gambit']);
  ability('comboSpark','连击火花','联动','每分第 2、4、6 拍，分别获得 5、8、12 能量。','spark',null,['arcane','endure']);
  ability('netTrap','织网禁区','联动','单分连续两次短球，第 2 拍减速对手 0.7 秒并回 6 体。','eye',null,['trick']);
  ability('overdriveHit','超频余韵','联动','放技能后的两次回球，每次回 6 体力、得 6 能量。','spark',null,['arcane']);
  ability('rescueMid','救球回中','步法','单分首次救球后接住下一拍，回 6 体、+4 能。','steps',null,['gambit','endure']);
  ability('stepChase','错步追身','球路','每分首次交替长短球，对手掉 6 体力，你得 5 能量。','map',null,['trick','power']);
  ability('supportTap','接应拍','联动','单分打满 2 拍时，回复 5 体力。','racket',null,['endure','arcane']);
  addContract('berserk','狂暴重锤','力量 +28%，扣杀让对手掉 10 体力','控球 -16%，扣杀多耗 6 体力','bolt',{power:1.28,control:.84},['power']);
  addContract('bloodEngine','燃体引擎','开局得 35 能量，每拍再得 7 点','体耗 +24%','spark',{stamCost:1.24},['arcane']);
  addContract('fragileEdge','玻璃利刃','控球 +26%，完美球让对手接球质量降 24%','够球 -14%，失分扣 10 体','target',{control:1.26,reach:.86},['trick']);
  addContract('heavyGuard','重甲铁壁','够球 +20%，体耗 -22%','移速 -12%，力量 -10%','shield',{reach:1.20,stamCost:.78,move:.88,power:.90},['endure']);
  addContract('gambler','孤注一掷','回球有 35% 概率让对手接球质量降 36%，你得 12 能量','失分自损 12 能量','star',null,['gambit','power']);
  ability('apexHunter','绝杀猎手','珍藏','对手体力低于 45 时，你回球得 6 能量，对手接球质量降 28%。','bolt',null,['power']);
  ability('flowMaster','行云流水','珍藏','每分从第 4 次回球起，每次回 8 体力、得 6 能量。','steps',null,['endure']);
  ability('skillVortex','灵涡共振','珍藏','每分从第 2 次放技能起，返还 10 能量，下一拍对手接球质量降 28%。','spark',null,['arcane']);
  ability('gFerry','金羽摆渡','金色','长短交替回球，回 9 体力、+5 能量。','map',null,['trick','endure']);
  ability('gStorm','雷池','金色','单分首记扣杀耗对手 18 体，并减速 0.5 秒。','bolt',null,['power']);
  ability('gSilk','金丝拍床','金色','控球 +15%，够球范围 +8%。','target',{control:1.15,reach:1.08},['trick']);
  ability('gWings','双翼步','金色','移速 +12%，启动 +12%。','steps',{move:1.12,accel:1.12},['endure']);
  ability('gClock','金表发条','金色','单分首次放招，立即返还 9 能量。','spark',null,['arcane']);
  ability('gMirror','流金镜面','金色','单分首个完美短球，对手接球质量 -40%。','eye',null,['trick']);
  ability('gNerve','破局之心','金色','每次失分，回 9 体力、+12 能量。','retry',null,['gambit']);
  ability('gDrum','胜鼓','金色','每次得分，额外 +8 能量。','star',null,['arcane','power']);
  ability('gHook','逆手钩','金色','救低球或接杀时，回 15 体并减速对手 0.4 秒。','racket',null,['endure','gambit']);
  ability('gSpring','泉脉','金色','体力恢复 +18%，体耗 -10%。','steps',{regen:1.18,stamCost:.90},['endure']);
  ability('gFlare','破晓','金色','每场开局自带 +28 能量。','bolt',null,['arcane']);
  ability('gChain','四拍鸣钟','金色','一分内每回球 4 次，回 16 体力、得 12 能量。','spark',null,['endure','arcane']);
  ability('gTitan','金羽重锤','金色','力量 +18%，起跳 +12%。扣杀有 55% 概率让对手掉 20 体力、接球质量降 30%。','bolt',{power:1.18,jump:1.12},['power']);
  ability('gPhantom','流金幻网','金色','控球 +14%；短球 45% 落叶急坠并减速对手 0.75 秒。','pin',{control:1.14},['trick']);
  ability('gDynamo','黄金反应炉','金色','开局得 24 能量。每次放技能回 16 体力、返还 8 能量。','spark',null,['arcane']);
  ability('gPhoenix','金羽涅槃','金色','每分首次在体力低于 40 时回球，回 38 体力、得 16 能量，对手接球质量降 36%。','star',null,['endure','gambit']);
  ability('gSovereign','羽冠威压','金色','力量和控球 +12%，跑速 +10%。每次得分让对手掉 12 体力、8 能量。','trophy',{power:1.12,move:1.10,control:1.12},['power','gambit']);
  ability('gChrono','时空节拍','金色','交替打长短球，回 12 体力、得 10 能量，对手接球质量降 26%。','clock',null,['trick','arcane']);
  const gateChance=([mine,other],bonus=0)=>mine<=other?0:other===0?100:Math.min(96,Math.round(12+76*(1-other/mine)**1.5)+bonus);
  function gateOdds(run,stage,score){
    const venue=stage.elite?12:stage.boss?8:0;
    const talent=run.build.medal?0:(run.build.talents?.vault||0)*5;
    const guaranteed=run.rulesVersion>=4&&([1,4,7].includes(stage.index)||run.relics===1&&stage.index===8)&&score[0]>score[1];
    return {base:gateChance(score),venue,talent,chance:guaranteed?100:gateChance(score,venue+talent)};
  }
  function naturalGate(run,n){
    const score=run.results[n-1];
    if(run.format!=='trial'||run.build?.version!==2||!score||score[0]<=score[1])return null;
    const {chance}=gateOdds(run,room(run,n-1),score);
    return {chance,open:randomFor(run.seed,73,n)()*100<chance,perfect:score[1]===0};
  }
  function gate(run,n){
    const result=naturalGate(run,n);
    if(result&&!result.perfect&&run.rulesVersion>=4&&[2,5,8].includes(n))return {...result,open:true,guaranteed:true,chance:100};
    if(result&&!result.open&&n>=4&&run.starBuys?.some(b=>b.round===n&&b.kind==='vault'))return {...result,open:true,bought:true};
    if(run.rulesVersion>=4)return result;
    if(!result||result.open||run.rewardVersion!==2||run.build.medal||n>3)return result;
    // Only the first door in act one can be earned with stars. Reuse the
    // original rolls so inspecting an earlier round never advances the draw.
    let stars=0;
    for(let round=1;round<=n;round++){
      if(round<n&&naturalGate(run,round)?.open)return result;
      if(!run.starPlans?.[round-1])continue;
      if(++stars===2)return round===n?{...result,open:true,starProgress:2}:result;
    }
    return n<3?{...result,starProgress:stars}:result;
  }
  const themes={
    '球路':['cut','leaf','frost','thunder','spring','switchGrip','pressLine','sweetSpot','powerCore','jumpSpring','critFeather','phantomDrop','shockWave','first','stepChase','gMirror','gStorm','gTitan','gPhantom'],
    '步法':['third','rescue','poise','footwork','breath','chase','deepRest','swiftSole','ironLung','longArm','mirageStep','rescueMid','gSpring','gWings','gPhoenix'],
    '蓄能':['coil','battery','sparkDebt','netCharge','tempoBank','siphonHit','surge','gClock','gFlare','gDynamo'],
    '联动':['switch','weave','rebound','switchGrip','tempoBank','comboSpark','netTrap','overdriveHit','relay','supportTap','gChain','gFerry','gChrono'],
  };
  const catalog={...baseCards,...additions};
  const cardTags=id=>catalog[id]?.tags||(/^(thrift|follow|echo|shock|craft):/.test(id)?['arcane']:[]);
  function synergiesOf(owned){
    const counts={power:0,trick:0,endure:0,arcane:0,gambit:0};
    for(const id of owned)for(const t of cardTags(id))if(counts[t]!=null)counts[t]++;
    return Object.values(archetypes).map(a=>{const c=counts[a.id]||0,lv=c>=4?2:c>=2?1:0;return {...a,count:c,level:lv,activeTier:lv?a.tiers[lv-1]:null,nextNeed:lv===0?2:lv===1?4:null};});
  }
  // 前两幕的主修保证位。新赛程会在末幕补齐尚未成形的流派。
  // 用独立随机流（78）补位，不扰动正常发牌序列，存档、云同步与重放结果一致。
  const guaranteeWins=[1,2,4,5];
  function intentOf(run,round=Infinity){
    const build=run?.build;
    const intent=round<=build?.intentRound?build.initialIntent:build?.intent;
    return intents.includes(intent)?intent:null;
  }
  function guaranteed(run,n,owned){
    const intent=intentOf(run,n);
    if(!intent||run.format!=='trial'||run.build.medal||run.build.version!==2)return null;
    // 换主修或中途分心后，末幕仍可补足四件。
    if(!guaranteeWins.includes(n)&&!(current(run)&&(n===7||n===8)))return null;
    const syn=synergiesOf(owned).find(a=>a.id===intent);
    return syn&&syn.count>=4?null:intent;
  }
  function guaranteeCard(run,n,intent,owned,normal,chosen){
    const g=randomFor(run.seed,78,n),role=(run.rewardVersion===2?roles:originalRoles)[intent];
    const pool=normal.filter(c=>c.tags?.includes(intent)&&!chosen.includes(c.id)).map(c=>c.id);
    if(!pool.length)return null;
    const has=r=>!!role[r]&&role[r].some(id=>owned.has(id));
    const order=[!has('open')&&'open',!has('link')&&'link',!has('close')&&'close','open','link','close'].filter(Boolean);
    for(const r of order){const cands=pool.filter(id=>role[r]?.includes(id));if(cands.length)return cands[Math.floor(g()*cands.length)];}
    return pool[Math.floor(g()*pool.length)];
  }
  // 优先凑到 2 / 4 件，再给第二系留入口。每个奖励位各用独立的随机序列。
  function supportCard(run,n,owned,pool,salt){
    const syn=synergiesOf(owned),intent=intentOf(run,n);
    const score=id=>Math.max(0,...cardTags(id).map(tag=>{
      const {count}=syn.find(s=>s.id===tag);
      return (count===1||count===3?4:count===2?2:count===0?1:0)+(tag===intent&&count<4?2:0);
    }));
    return shuffle(pool,randomFor(run.seed,salt,n)).sort((a,b)=>score(b)-score(a))[0];
  }
  function draft(run,n,owned,tech,craft,gold,redraw){
    const random=randomFor(run.seed,gold?75:74,n),available=Object.values(catalog).filter(c=>!owned.has(c.id));
    const stage=room(run,n-1),unlocked=Number(!!run.build.starter)+[...owned].filter(id=>id.startsWith('learn:')).length,ids=list=>list.map(c=>c.id);
    const modern=current(run);
    if(modern&&!unlocked){
      // 空技能开局不能拿到完全依赖施放主动的效果。
      for(let i=available.length-1;i>=0;i--)
        if(['rebound','overdriveHit','skillVortex','gClock','gDynamo'].includes(available[i].id))available.splice(i,1);
    }
    if(gold){
      if(modern){
        const pool=shuffle(ids(available.filter(c=>c.kind==='金色')),random);
        const intent=intentOf(run,n);
        const first=pool.find(id=>cardTags(id).includes(intent))||supportCard(run,n,owned,pool,79);
        const others=pool.filter(id=>id!==first);
        const second=supportCard(run,n,owned,others,80);
        return [first,second,others.find(id=>id!==second)].filter(Boolean);
      }
      const topTag=synergiesOf(owned).filter(s=>s.count>0).sort((a,b)=>b.count-a.count)[0]?.id;
      const golds=available.filter(c=>c.kind==='金色'),fav=topTag?golds.filter(c=>c.tags?.includes(topTag)):[];
      const rest=shuffle(ids(golds),random),out=[];
      if(fav.length&&random()<.68)out.push(shuffle(ids(fav),random)[0]);
      for(const k of rest)if(!out.includes(k)&&out.length<3)out.push(k);
      return out;
    }
    const pool=available.filter(c=>c.kind!=='金色'&&(c.id!=='relay'||unlocked>=2)),normal=pool.filter(c=>c.kind!=='珍藏'&&c.kind!=='契约');
    const learn=tech.filter(id=>id.startsWith('learn:')),mods=tech.filter(id=>!id.startsWith('learn:'));
    const technical=stage.boss&&craft.length?craft:(n===1||!unlocked)&&learn.length?learn:stage.pool==='技能'&&mods.length?mods:tech;
    const favored=themes[stage.pool]||[],synTags=new Set(synergiesOf(owned).filter(s=>s.count>0).map(s=>s.id));
    const themed=ids(normal.filter(c=>favored.includes(c.id))),linked=ids(normal.filter(c=>c.tags?.some(t=>synTags.has(t))));
    const third=stage.boss||stage.elite?ids(pool.filter(c=>c.kind==='珍藏')):ids(pool.filter(c=>c.kind==='契约'));
    const chosen=[],bias=linked.length&&(!themed.length||random()<.52)?linked:themed.length?themed:ids(normal);
    for(const options of [technical,bias,third]){
      let cands=shuffle(options,random).filter(k=>!chosen.includes(k));
      if(!cands.length)cands=shuffle(ids(normal),random).filter(k=>!chosen.includes(k));
      const picked=cands[redraw&&cands.length>1?1:0];
      if(picked)chosen.push(picked);
    }
    const intent=guaranteed(run,n,owned);
    if(intent){
      // A tagged contract, rare reward or skill upgrade cannot stand in for
      // the ordinary card. In-flight draws keep their original eligibility.
      const covered=run.rewardVersion===2?cardTags(chosen[1]).includes(intent):chosen.some(id=>cardTags(id).includes(intent));
      if(!covered)chosen[1]=guaranteeCard(run,n,intent,owned,normal,chosen)||chosen[1];
    }
    if(modern){
      const old=redraw?draft(run,n,owned,tech,craft,false,false):[];
      const ordinary=ids(normal).filter(id=>!old.includes(id)&&id!==chosen[0]&&id!==chosen[2]);
      if(intent&&old.includes(chosen[1])){
        chosen[1]=guaranteeCard(run,n,intent,owned,normal,chosen.concat(old))||chosen[1];
      }else if(!intent&&n>=2&&(stage.boss||n>=6||redraw)){
        chosen[1]=supportCard(run,n,owned,ordinary,81)||chosen[1];
      }
      // 招式进阶只有一张时，换牌应允许放弃进阶，另选可用的技能强化。
      if(old.includes(chosen[0])){
        const alt=shuffle(tech,randomFor(run.seed,82,n)).find(id=>!old.includes(id));
        chosen[0]=alt||ordinary.find(id=>!chosen.includes(id))||chosen[0];
      }
      if(old.includes(chosen[2]))chosen[2]=shuffle(third,randomFor(run.seed,83,n)).find(id=>!old.includes(id))||ordinary.find(id=>!chosen.includes(id))||chosen[2];
    }
    return chosen.filter(Boolean);
  }
  // 经典赛程更短，第二格沿着已选标签发牌，争取在决赛前形成共鸣。
  function classicDraft(run,n,owned,tech,skills,redraw){
    const excluded=redraw?classicDraft(run,n,owned,tech,skills,false):[];
    const random=randomFor(run.seed,redraw?85:84,n);
    const pool=Object.values(catalog).filter(c=>!owned.has(c.id)&&!excluded.includes(c.id)&&c.kind!=='金色'&&
      (c.id!=='relay'||skills.length===2)&&(skills.length||!['rebound','overdriveHit','skillVortex'].includes(c.id)));
    const options=kind=>shuffle(pool.filter(c=>c.kind===kind).map(c=>c.id),random);
    const normal=shuffle(pool.filter(c=>!['契约','珍藏'].includes(c.kind)).map(c=>c.id),random);
    const usable=shuffle(tech.filter(id=>!excluded.includes(id)),random);
    const first=((!skills.length||n===1)&&usable.find(id=>id.startsWith('learn:')))||usable[0]||normal.pop();
    const second=supportCard(run,n,owned,normal,redraw?87:86);
    const semi=n===Y.Tournament.view(run).length-1;
    return [first,second,options(semi?'珍藏':'契约')[0]].filter(Boolean);
  }
  return {current,classicDraft,map,room,additions,gate,gateOdds,gateChance,draft,roles,intents,roleNames,intentNotes,tuning,archetypes,cardTags,synergiesOf,guaranteed,intentOf,halls,guardians,eliteAffixes};
};
