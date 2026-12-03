/* 羽跃对决 · 角色、技能、装备与存档
 * 属性均为倍率（1 = 标准）。装备效果用“加减百分比”叠加：最终值 = 1 + 角色 + 球拍 + 球线 + 磅数 + 球鞋。
 * 数值含义见 match.js 的 BASE_STATS。
 */
(function (G) {
  'use strict';
  const YY = G.YY, {sketchRules} = YY;

  // ---------- 技能 ----------
  // 每名角色：1 个被动（常驻）+ 3 个主动，对局前选 2 个主动携带。
  // 主动技能共用一条 0~100 的能量，cost 为消耗；dur 为持续秒数（0 = 立即生效）。
  // mod：持续期间的属性修正（match.js 汇总）；ai：电脑选择发动时机的分类；pop：触发时的飘字。
  const SKILLS = {
    // 字段：passive 被动；cost 能量；recast 可再按一次（第二段 / 回收）；pre 只能在发球前使用；stealth 对手看不到释放特写；
    // sfx 音效；tip 对手（静川被动）看到的应对提示；desc 技能面板说明
    // —— 凌风：空中机动 ——
    yihan: { passive: true, name: '差一点，也算一步', short: '脚印', color: '#ff8a6a',
      },
    yuyue: { name: '鱼跃追球', short: '鱼跃', color: '#ff6a52', cost: 18, sfx: 'skill-wind',
      },
    tafeng: { name: '空中踏风', short: '踏风', color: '#ffb199', cost: 20, sfx: 'skill-wind',
      },
    fengkou: { name: '风口急转', short: '风口', color: '#ffd0a8', cost: 18, sfx: 'skill-wind',
      },
    // —— 沧澜：潮水 ——
    dishui: { passive: true, name: '滴水回澜', short: '水滴', color: '#5cc8ff',
      },
    chaolai: { name: '潮来', short: '潮来', color: '#4aa8ff', cost: 25, sfx: 'skill-flow',
      },
    tongyin: { name: '涌浪推潮', short: '涌浪', color: '#5ce4ff', cost: 22, sfx: 'skill-flow',
      },
    huichao: { name: '回潮', short: '回潮', color: '#2fe0ff', cost: 24, recast: true, sfx: 'skill-time',
      },
    // —— 小红：几何 ——
    biaochi: { passive: true, name: '落点成图', short: '构图', color: '#ff8a2a',
      },
    fanshe: { name: '几何反射板', short: '反射', color: '#ffad64', cost: 22, sfx: 'skill-power',
      },
    zipao: { name: '折线回击', short: '折线', color: '#ffdf8e', cost: 16, sfx: 'skill-power',
      },
    pingyi: { name: '三角棱镜', short: '棱镜', color: '#70dbc5', cost: 28, sfx: 'skill-power',
      },
    // —— 冉冉：抢网、织结与蝶域掌控 ——
    hudie: { passive: true, name: '蝶结巧手', short: '蝴蝶结', color: '#ff8fbf',
      },
    tangqiu: { name: '穿花步', short: '穿花', color: '#ff6fae', cost: 20, recast:true, moveAim:true, sfx: 'skill-flow',
      },
    hongxian: { name: '牵丝回旋', short: '牵丝', color: '#ff4d7a', cost: 22, recast: true, sfx: 'skill-flow',
      },
    jiewang: { name: '蝶域织网', short: '蝶域', color: '#ffc2dc', cost: 25, recast:true, sfx: 'skill-flow',
      },
    // —— 瑞宝：锅台反弹、回锅保馅与火候连携 ——
    zheteng: { passive: true, dependsOn: ['diban','huiguo','baozi'], name: '越折腾，越来劲', short: '折腾', color: '#ffb02e',
      },
    diban: { name: '地板开球', short: '地板', color: '#ff9a3d', cost: 22, recast:true, sfx: 'skill-power',
      },
    huiguo: { name: '回锅再炒', short: '回锅', color: '#ff6a3d', cost: 20, recast: true, sfx: 'skill-flow',
      },
    baozi: { name: '超大肉包球', short: '肉包', color: '#ffd28a', cost: 22, recast: true, sfx: 'skill',
      },
    // —— 星星：星门、月亮、重力 ——
    yekong: { passive: true, name: '夜空记事', short: '星点', color: '#ffe27a',
      },
    yueliang: { name: '月亮抓住了球', short: '月亮', color: '#fff3a8', cost: 22, recast: true, sfx: 'skill-flow',
      },
    xingmen: { name: '星门对望', short: '星门', color: '#c9a8ff', cost: 24, dur:12, recast: true, sfx: 'skill-time',
      },
    zhongli: { name: '重力换班', short: '重力', color: '#9fb4ff', cost: 10, recast: true, sfx: 'skill-time',
      },
    // —— 丁丁：机械球拍 ——
    jixie: { passive: true, dependsOn: ['shensuo','xuanpai','youyou'], name: '机械回收', short: '回收', color: '#2fd38a',
      },
    shensuo: { name: '伸缩长拍', short: '长拍', color: '#4ff0a0', cost: 22, recast: true, sfx: 'skill-wind',
      },
    xuanpai: { name: '双头旋拍', short: '旋拍', color: '#7dffcf', cost: 25, dur: 2.4, impactTime: .12, recast: true, sfx: 'skill-wind',
      },
    youyou: { name: '棘轮悠悠', short: '飞轮', color: '#b8ffde', cost: 25, recast: true, sfx: 'skill-mechanical',
      },
    // —— 猴子：灵猴 · 游戏梗 ——
    liansha: { passive: true, name: '连杀播报', short: '连杀', color: '#ffb347',
      },
    jindou: { name: '筋斗云', short: '筋斗', color: '#ff9f2f', cost: 28, recast:true, sfx: 'skill-wind',
      },
    dangteng: { name: '藤结弹弓', short: '藤弓', color: '#7dd35a', cost: 18, recast: true, sfx: 'skill-wind',
      },
    haomao: { name: '毫毛小猴', short: '小猴', color: '#ffcf5a', cost: 30, sfx: 'skill',
      },
    // —— 路先森：程序指令 ——
    rizhi: { passive: true, name: '错误日志', short: '日志', color: '#7fd6ff',
      },
    fuzhi: { name: '复制体', short: '复制体', color: '#5fb8ff', cost: 30, sfx: 'skill-time',
      },
    jieli: { name: '接力协议', short: '接力', color: '#4fe0ff', cost: 18, sfx: 'skill',
      },
    zangshu: { name: '脏数据', short: '脏数据', color: '#9dff7a', cost: 22, sfx: 'skill-mirage', stealth: true,
      },
    // —— 老陈：提前安排 ——
    qiandao: { passive: true, name: '签到表', short: '签到', color: '#6fe3d0',
      },
    yati: { name: '查找替换', short: '替换', color: '#4fd8c0', cost: 28, sfx: 'skill-time',
      },
    yueqiu: { name: '预约击球', short: '预约', color: '#8ff0dc', cost: 28, sfx: 'skill',
      },
    shuangji: { name: '冻结窗格', short: '冻结', color: '#a8e8ff', cost: 25, sfx: 'skill',
      },
    // —— 果哥：投资 ——
    jihui: { passive: true, name: '装备交易所', short: '资产', color: '#ffd23f',
      },
    ganggan: { name: '押这一分', short: '押注', color: '#ff3f6f', cost: 18, sfx: 'skill-power',
      },
    jiepan: { name: '红包雨', short: '红包', color: '#ff5a4a', cost: 25, sfx: 'skill-flow',
      },
    qiquan: { name: '一掷千金', short: '千金', color: '#ffd23f', cost: 25, sfx: 'skill-power',
      },
    // —— 田楚：心理欺骗 ——
    canying: { passive: true, name: '折影游身', short: '折影', color: '#9ff0ff',
      },
    jingxiang: { name: '镜花水月', short: '镜像', color: '#7fe8ff', cost: 24, dur: 8, recast: true, sfx: 'skill-mirage', stealth: true,
      },
    meida: { name: '虚拍藏真', short: '假拍', color: '#c8f6ff', cost: 22, dur: 4.5, sfx: 'skill-mirage', stealth: true,
      },
    shuizhong: { name: '水中月', short: '变轨', color: '#5fd0ff', cost: 24, dur: 8, recast: true, sfx: 'skill-mirage', stealth: true,
      },
    // —— 静川：长短布局、虚实调动（沿用技能 ID，已保存的搭配直接生效） ——
    kandong: { passive: true, name: '长短有章', short: '布局', color: '#b4edbe',
      },
    jiezou: { name: '老谋深算', short: '虚实', color: '#75d9b8', cost: 30, sfx: 'skill-mirage', stealth: true,

      },
    biaozhi: { name: '标志桶', short: '标志桶', color: '#ff8f3a', cost: 18, sfx: 'whistle',
      },
    tingyixia: { name: '请君入瓮', short: '设局', color: '#ecd18e', cost: 25, sfx: 'whistle',

      },
  };
  // 详情页的完整说明（{关键效果} [操作] <代价 / 风险>；\n 分段）
  // 手机优先：先准备再击球；二段提供宽裕窗口，普通击球自动完成连携。
  SKILLS.shihua = {"name":"化石采样","short":"采样","color":"#e9b866","detail":"","passive":true};
  SKILLS.jibei = {"name":"脊骨高台","short":"高台","color":"#e9b866","detail":"","cost":22,"sfx":"skill-power","aim":"vector","recast":true};
  SKILLS.yimo = {"name":"始祖鸟猎航","short":"猎航","color":"#ffc87b","detail":"","cost":24,"sfx":"skill-wind","recast":true};
  SKILLS.weichui = {"name":"骨尾甩击","short":"骨尾","color":"#d99649","detail":"","cost":26,"sfx":"skill-power","aim":"vector"};
  SKILLS.dingzhou = {"name":"顺势旋力","short":"旋力","color":"#77ded3","detail":"","passive":true};
  SKILLS.dianbu = {"name":"回旋滑步","short":"滑步","color":"#64d7c6","detail":"","cost":20,"sfx":"skill-wind","recast":true,"aim":"vector"};
  SKILLS.bianpai = {"name":"燕尾双旋","short":"燕尾","color":"#a7f4df","detail":"","cost":25,"sfx":"skill-wind","recast":true,"aim":"vector"};
  SKILLS.jieli_jump = {"name":"腾身转体","short":"转体","color":"#37b6b1","detail":"","cost":22,"recast":true,"aim":"vector","sfx":"skill-wind",};
  SKILLS.gongxiu = {"name":"压力转接","short":"借力","color":"#dfad76","detail":"","passive":true};
  SKILLS.tongqin = {"name":"当场退回","short":"退回","color":"#f09881","detail":"","cost":25,"sfx":"office-return",};
  SKILLS.gongwei = {"name":"纸镖加急","short":"纸镖","color":"#9fdedd","detail":"","cost":23,"sfx":"paper-fold",};
  SKILLS.jiaban = {"name":"周报滑翔","short":"滑翔","color":"#f0d7a0","detail":"","cost":23,"sfx":"paper-glide",};
  SKILLS.lvyue = {"name":"读羽留影","short":"留影","color":"#c8d9ef","detail":"","passive":true};
  SKILLS.sanbu = {"name":"慢镜取景","short":"慢镜","color":"#9bb8e5","detail":"","cost":16,"sfx":"skill-time",};
  SKILLS.yipai = {"name":"轨迹复映","short":"复映","color":"#d8e3f5","detail":"","cost":20,"sfx":"skill-time","aim":"vector","recast":true};
  SKILLS.jingmo = {"name":"快进一拍","short":"快进","color":"#7798c5","detail":"","cost":25,"sfx":"skill-time",};
  // 三位球友重制：保留技能 ID 和已保存搭配，全面更换机制。
  Object.assign(SKILLS, {
  "moyun": {
    "passive": true,
    "name": "墨涌",
    "short": "墨涌",
    "color": "#bec5df",
    "sfx": "skill-flow",

    "detail": ""
  },
  "feibai": {
    "name": "飞白藏羽",
    "short": "藏羽",
    "color": "#e1ced4",
    "cost": 22,
    "club": true,
    "dur": 8,
    "charges": 2,
    "sfx": "skill-mirage",

    "detail": "",
    },
  "liubai": {
    "name": "妩媚回眸",
    "short": "回眸",
    "color": "#dc91ad",
    "cost": 20,
    "club": true,
    "dur": 4,
    "charges": 1,
    "sfx": "skill-mirage",

    "detail": "",
    },
  "luokuan": {
    "name": "朱砂险线",
    "short": "险线",
    "color": "#e36777",
    "cost": 18,
    "club": true,
    "dur": 8,
    "charges": 1,
    "recast": true,
    "sfx": "skill-flow",

    "detail": "",
    },
  "qiuyou": {
    "passive": true,
    "name": "三威胁热手",
    "short": "热手",
    "color": "#ffc078",

    "detail": ""
  },
  "ouzhou": {
    "name": "欧洲步换手",
    "short": "换手",
    "color": "#f0a055",
    "cost": 18,
    "club": true,
    "dur": 1.8,
    "recast": true,
    "sfx": "skill-wind",

    "detail": "",
    },
  "gongdan": {
    "name": "篮板空接",
    "short": "篮板",
    "color": "#f3bc74",
    "cost": 24,
    "club": true,
    "dur": 7,
    "sfx": "skill-power",

    "detail": "",
    },
  "kongjie": {
    "name": "压哨绝杀",
    "short": "压哨",
    "color": "#ffd76e",
    "cost": 16,
    "club": true,
    "dur": 5,
    "charges": 1,
    "sfx": "skill-time",

    "detail": "",
    },
  "guance": {
    "passive": true,
    "name": "负载回收",
    "short": "缓存",
    "color": "#8de0cf",

    "detail": ""
  },
  "lingxin": {
    "name": "过载投递",
    "short": "过载",
    "color": "#efa568",
    "cost": 18,
    "club": true,
    "dur": 8,
    "charges": 1,
    "sfx": "skill-power",

    "detail": "",
    },
  "kuorong": {
    "name": "天空迷雾",
    "short": "迷雾",
    "color": "#9fc7db",
    "cost": 27,
    "club": true,
    "dur": 6,
    "recast": true,
    "sfx": "skill-flow",

    "detail": "",
    },
  "rongzai": {
    "name": "熔断反压",
    "short": "反压",
    "color": "#9ee0cf",
    "cost": 20,
    "club": true,
    "dur": 5,
    "sfx": "skill-power",

    "detail": "",

    "charges": 1
  }
});
  Object.assign(SKILLS, {
    suxieben:{passive:true,name:'写生本',short:'写生',color:'#dab985'},
    nuoxiang:{name:'挪像',short:'挪像',aim:'vector',color:'#ecaa65',cost:12,portraitSkill:true,sfx:'paper-fold'},
    gaifeng:{name:'改锋',short:'改锋',color:'#7abfc9',cost:12,aim:'vector',portraitSkill:true,sfx:'skill-ink'},
    jiebi:{name:'借笔',short:'借笔',aim:'vector',color:'#a5a5e5',cost:11,portraitSkill:true,sfx:'office-return'},
    jiyao:{passive:true,dependsOn:['tianan','fanlun'],name:'谢幕',short:'谢幕',color:'#ffce82'},
    tianan:{name:'巡台纸车',short:'纸车',color:'#65d1b3',aim:'vector',recast:true,cost:18,sfx:'paper-glide'},
    jiaoyan:{name:'武生纸偶',short:'武生',color:'#ef987c',aim:'vector',recast:true,cost:24,sfx:'paper-fold'},
    fanlun:{name:'翻板戏台',short:'翻板',color:'#ecc579',aim:'vector',recast:true,cost:16,sfx:'office-return'},
    wuhou:{passive:true,name:'植物学家',short:'图谱',color:'#9cd281'},
    luchao:{name:'三拍育种',short:'育种',color:'#80dcc8',recast:true,cost:22,sfx:'skill-flow'},
    qianhua:{name:'击鼓传花',short:'传花',color:'#e78e84',recast:false,cost:22,sfx:'skill-wind'},
    xingyin:{name:'藤蔓吸取',short:'垂藤',color:'#e8bd65',recast:true,cost:22,sfx:'skill-wind'},
    kejian:{passive:true,dependsOn:['dixia','chuanmen','huanzuo'],name:'课间十分钟',short:'课间',color:'#ffd367',},
    dixia:{name:'从下面过去',short:'网底球',color:'#ffcf62',cost:20,recast:true,sfx:'skill-flow',},
    chuanmen:{name:'我去你那边打！',short:'串门',color:'#69dfd2',cost:24,recast:true,sfx:'skill-wind',},
    huanzuo:{name:'老师让你换座位',short:'换座位',color:'#ff9c89',cost:22,aim:true,sfx:'whistle',},
  });
  // The recipe is unordered; the notebook itself always stays in stroke order.
  YY.BOTANY_NOTES = {
    D:{name:'吊',color:'#ffb8d2',effect:'束腕',detail:'束腕 · 击球力量 −30%'},
    C:{name:'高',color:'#84d9ff',effect:'坠足',detail:'坠足 · 跳跃降低'},
    F:{name:'抽',color:'#ffc766',effect:'汲力',detail:'汲力 · 体力 −18'},
  };
  YY.botanyGrowth={sprout:.8,mature:2.6};
  YY.BOTANY_RECIPES = {
    DDD:{name:'含羞绒毯', species:'carpet',color:'#ed8eaf',away:true, radius:1.85,text:'在对方场地铺开半径1.85米的绒毯。地面移速减半，走出后花粉再减速20%，持续0.45秒。起跳可越过。'},
    CCC:{name:'伞冠蒲',species:'glider',color:'#84d8ed',radius:2.5,text:'在伞冠2.5米内再按可借叶起跳，空中也可展翼。滑翔最多2.3秒，空中移速增加50%，保留完整击球力量。再按提前收翼。'},
    FFF:{name:'连珠凤仙',species:'cannon',color:'#ff987c',uses:3,text:'成熟后可连按发射三枚高速贴地弹荚。每枚命中扣12体力，地面加速度减半0.55秒。击中落地的大嘴花会将它向前推1.6米。跳起能避开。'},
    CDD:{name:'并蒂地莲',species:'gate',color:'#b69df0',radius:1.3,uses:2,text:'两朵莲连通己方前后场。进入任一端1.3米内再按换位，出莲后0.8秒触球范围增加20%，可立刻补拍。共两次。'},
    CCD:{name:'风箱竹',species:'bellows',color:'#94dfb6',radius:1.95,uses:2,text:'再按打开0.65秒的风口，可提前等球。风柱会托高第一颗进入范围的下降来球，也能托起大嘴花。共两次，仍需亲手补拍。'},
    DDF:{name:'走马苔',species:'belt',color:'#cbd764',away:true,radius:1.65,text:'在对方场地铺开苔带，带动地面选手和落地的小花。再按反转方向，前0.8秒输送加速到每秒4.8米。起跳可避开。'},
    CCF:{name:'瓶囊草',species:'pitcher',color:'#61cac4',radius:1.25,text:'可吞下1.25米内的低空下降来球。手动再按会沿沐秋当前站位抛出更高的接球机会。等满0.65秒则在瓶口原地向上吐球。两种都要亲手接。'},
    DFF:{name:'追影刺果',species:'burr',color:'#d09464',away:true,radius:2.0,text:'对手跑过时在脚后掉刺，横移同样会留下刺果。0.35秒后张开，踩中减速45%并降低起跳初速20%，持续1.6秒。可跳过。'},
    CFF:{name:'轱辘卷柏',species:'roller',color:'#81b66a',radius:1.8,text:'靠近植株再按，卷成草团快速追球，最多1.6秒。按任一击球键会立即刹住并挥出对应一拍，也可按技能键只刹停。'},
    CDF:{name:'嫁接昙兰',species:'graft',color:'#efd9fc',text:'再按一次，按播种时的第一拍长成成熟的绒毯、伞冠蒲或凤仙，同时返还6能量。若另有植株，它会立即成熟、延长4秒（最多18秒），沐秋也恢复8体力。'}
  };
  YY.botanySpecies=Object.fromEntries(Object.values(YY.BOTANY_RECIPES).map(r=>[r.species,r]));
  YY.botanyRecipe = notes => notes?.length===3 ? YY.BOTANY_RECIPES[[...notes].sort().join('')] : null;
  YY.botanyNotation = notes => (notes||[]).map(note=>YY.BOTANY_NOTES[note]?.name||'·').join('·');
  YY.SKILLS = SKILLS;
  // These first casts place a lasting object or area on the court.
  for (const id of ['fanshe','pingyi','fengkou','chaolai','yueliang','shuangji','biaozhi','jibei',
    'jiewang','dangteng','haomao','fuzhi','yueqiu','gongdan','kuorong','luchao','qianhua','xingyin','xingmen','tianan','jiaoyan','fanlun']) {
    SKILLS[id].preServePlacement = true;
  }
  // 技能瞄准使用独立坐标：x 正数向网，y 正数向上；与移动输入无关。
  // 鱼跃、踏风不拖动：按住移动方向再按技能（moveAim），不按方向时自动判断。
  for (const id of ['jieli','fengkou','fanshe','zipao','pingyi','tangqiu','hongxian','jiewang','diban','baozi','yueliang','xingmen','shensuo','xuanpai','youyou','dangteng','haomao','yati','yueqiu','shuangji','jingxiang','shuizhong','biaozhi']) SKILLS[id].aim = ['jieli','fengkou','xuanpai','fanshe','zipao','pingyi','hongxian','diban','baozi','yueliang','shensuo','youyou','dangteng','shuangji'].includes(id) ? 'vector' : 'choice';
  SKILLS.luokuan.aim='choice';
  SKILLS.xingyin.aim=SKILLS.xingmen.aim='vector';
  const placementSkills = ['fanshe','fengkou','yueliang','xingmen','xingyin','tianan','jiaoyan','fanlun',
    'dangteng','shuangji','haomao','yueqiu','biaozhi','huanzuo','jibei','luchao'];
  YY.positionedSkills = new Set(placementSkills);
  YY.deviceGhost = id => YY.positionedSkills.has(id) || id === 'shensuo' || id === 'youyou';
  YY.spatialSkillDrag = id => YY.positionedSkills.has(id) || !!SKILLS[id]?.portraitSkill;
  for (const id of placementSkills) SKILLS[id].aim ||= 'vector';
  for (const id of ['yuyue','tafeng']) SKILLS[id].moveAim = true;
  const SKILL_COUNTERS = {
    suxieben:'看见小管画画，就换走位或出拍。',nuoxiang:`大幅改变移动方向，留意挪像仍有${sketchRules.window}秒可用。`,gaifeng:'交替使用长短球，避开写真记录的拍法。',jiebi:'用短球与前后场调动阻止他走到影点。',
    jiyao:'调开霖余的位置，让他赶不上机关垫起的一球。',tianan:'看车轮行进方向，打车身后的空位。',fanlun:'两次翻板之间有空隙，打向板外或相邻球道。',jiaoyan:'避开武生守区，或用两拍消耗它的冠珠，再进攻空位。',
    wuhou:'留意她最近三次出拍，能预判她能种什么。',luchao:'看清花冠，趁幼苗还未长成调整站位。',qianhua:'看到扎根进度条，可以抢在读满前把花拍走。扎根后绕开花头。',xingyin:'在藤蔓范围外起跳，或站在地上回球。',
    "yuyue": "挑高球可越过飞扑范围；扑空后他会趴地，及时打向空当。",
    "tafeng": "他地面和空中都能踏风，且强化持续4.5秒；低位快球变线可压制他的高点重杀。",
    "fengkou": "两片风翼分别代表一次变向。留意亮着的风翼，绕开风道落球。",
    "chaolai": "托球机会最多两次；球弹起来后继续防守，不要提前停手。",
    "tongyin": "看准涌浪推过来的时机起跳越过即可避免湿身减速；别让她的水滴攒满3颗。",
    "huichao": "盯住倒退球的位置，准备接放开后的慢球，别按原到达时间挥拍。",
    "fanshe": "绕开最先接球的那一块。看到连弹后，盯住最后一块板的出球方向。",
    "zipao": "折线的转角与落区都会亮出，盯住折点重新判断击球时机；它不能连续转角。",
    "pingyi": "绕开棱镜，或用高球越过上沿。彩虹球按触球时的颜色结算，可提前抢接或稍等一拍。",
    "tangqiu": "免费折返只有一次；用深球逼退她，再调动两侧空当。",
    "hongxian": "网前抓球最多持有1.25秒；观察出球方向，守住长短转换。",
    "jiewang": "蝶域固定且截流次数有限；高远球压退她，边线球绕开粉色范围。",
    "diban": "反弹后他能选长短；守住中场，并跳过地面的震波。",
    "huiguo": "在回收前尽早接近球；球进入你的拍前范围后就无法收回。",
    "baozi": "包球减速时仍要正常接球；他亲手回球后才可释放储能变线。",
    "yueliang": "看清月晕的抓球范围，改打另一条球路。球被抓住后，看它绕月的方向，准备接沿切线飞出的一拍。",
    "xingmen": "出口会亮起并停球0.4秒，利用这段时间向出口附近移动。",
    "zhongli": "只有带她标记的球受翻转影响；看关闭时机，准备恢复下落后的接球。",
    "shensuo": "打向拍头覆盖以外的位置；等长拍收回时再加快进攻。",
    "xuanpai": "旋拍持续期间可连续接球，用高远球或变线调开丁丁。",
    "youyou": "抓球后可能直接弹射，也可能带回补拍；别把带回过程当成球已出手。",
    "jindou": "他仍须手动击球，低球和前后变线能减少驾云高点优势。",
    "dangteng": "观察松藤后的真实飞行方向，把下一球送向另一边。",
    "haomao": "小猴最多接三拍。留意它的起跳和藤弓位置，调动空出的球道，香蕉皮可以跳过。",
    "fuzhi": "复制体不会移动追球，把球打到本体和复制体都够不到的位置。",
    "jieli": "接力后还要手动补拍，盯住接应端的触球位置和击球动作。",
    "zangshu": "假球可以骗走一次挥拍，但不计分；优先追踪原本的真实球路。",
    "yati": "看头顶显示的高球或网前标记；尽量用慢调或装置代接避开被老陈借机重反击。",
    "yueqiu": "投影紧盯预约半场最多接2球，优先把球打向未预约的另一半场。",
    "shuangji": "提前减速或起跳离开冰区；3D可从侧面绕开。",
    "ganggan": "押注只影响金币，稳住这一分；他输分就拿不回押金。",
    "jiepan": "看红包落地位置，跳过或绕行；腾空经过不会停下来捡钱。",
    "qiquan": "提前站稳准备接重球，接完被震退后尽快回位。",
    "jingxiang": "观察球的减速是否连续：假球会明显滞速、短暂悬停再追落，真球沿正常物理弧线继续飞行。",
    "meida": "假拍有0.18秒准备，只接近身1.3米来球；可调动远处空当，观察假球滞速与真球补拍。",
    "shuizhong": "原线路假球会滞速后追落；观察正常连续飞行的新球路。提前近身可压缩水月改线机会。",
    "jiezou": "幻象不会跳或扣杀，快球和连续变线能逼本体现身接球。",
    "biaozhi": "标志桶只挡地面，起跳越过；3D也可横向绕开。",
    "tingyixia": "球过网时才选长短，保持中场观察；也可抢在变线前合法截击。",
    "jibei": "高台固定，打低球或两边空当，迫使他降台或离开。",
    "yimo": "猎航有时间和次数限制，调动落点并在收翼后继续进攻。",
    "weichui": "高点进攻更强，低球能减少骨尾下压的优势。",
    "dianbu": "观察剩余滑步，迫使她交完位移再打远处；滑步本身不会接球。",
    "bianpai": "看漂长或急坠标记，尽早截击，减少过网后弯线带来的跑动。",
    "jieli_jump": "她落地前只能转体和俯冲各一次，诱使她提前用掉，再打落地空当。",
    "tongqin": "慢吊减少借速收益；仍需防她主动选择短球回击。",
    "gongwei": "纸镖减速较慢，提前回位，不要等球明显慢下来才启动。",
    "jiaban": "看纸翼展开和收起，尽量在收翼急落前抢到触球位置。",
    "sanbu": "慢镜不改变落点；利用减速时间回位，准备迎接下一拍。",
    "yipai": "看近或深的准备标记，别太早押前后场。",
    "jingmo": "快进沿原线路加速，提前向预计落区移动。",
    "feibai": "记住隐去前的方向；接近身体或降到低位时球会重新显形。",
    "liubai": "长短两球只有一只计分，别只看侧滑和人影就提前起跑。",
    "luokuan": "调动她勉强够球会降低质量，使压线或贴网校准更难成功。",
    "ouzhou": "先观察是否还有第二段或热手第三段，再把球送向其身后。",
    "gongdan": "绕开篮板的局部范围；球被托起后仍需防本体手动补拍。",
    "kongjie": "提前出手也有强化；快球逼他早交，或拖过倒计时避开最后的压哨校准。",
    "lingxin": "用短球减少额外体力支出，装置代接或熔断反压也能避开负担。",
    "kuorong": "按入雾前的方向判断，球降到雾线以下会显形；平低球较少被遮住。",
    "rongzai": "用较慢的吊球减少反击借速收益，拉开落点并观察护罩是否消失。",
    "dixia": "贴地滑行时不能击球，留心他弹起前的前后拉动，防短弹也防深窜。",
    "chuanmen": "串门后仍须等你新触球；挑高远或打向他身后，避免送到他的抢扑范围。",
    "huanzuo": "看旧框和新座位，0.6秒内起跳或大步走出旧框即可躲开。"
};
  YY.REFLECTOR={charges:2,recharge:6,maxBoards:3,duration:16,warmup:.28,radius:.65};
  YY.VINE_REFLECT=Object.freeze({slowSpeed:4,fullSpeed:20,maxBoost:.4});
  YY.PRISM_INTERVAL=.16;
  YY.PRISM_SPECTRUM=[
    {name:'红',color:'#ff685e',effect:'灼烧',notice:'灼烧 · 体力 −40 / 减速',detail:'失去40点体力，移动速度降低30%，持续1.4秒',duration:1.4,loss:40},
    {name:'橙',color:'#ffa044',effect:'眩晕',notice:'眩晕 · 左右反转',detail:'左右移动方向反转1.2秒',duration:1.2},
    {name:'黄',color:'#ffe55d',effect:'耀眼',notice:'耀眼 · 暂时看不见球',detail:'强光遮住球场，1.6秒内看不见球和落点提示',duration:1.6},
    {name:'绿',color:'#75e781',effect:'荆棘',notice:'荆棘 · 禁跳 / 挥拍变慢',detail:'被藤刺缠住2.2秒，无法起跳，挥拍速度降低40%',duration:2.2},
    {name:'青',color:'#58dfdc',effect:'错乱',notice:'错乱 · 击球键换位',detail:'高远球、吊球、扣球三键随机换位，2.8秒后复原',duration:2.8},
    {name:'蓝',color:'#639bff',effect:'冰冻',notice:'冰冻 · 移速 −70%',detail:'移动速度降低70%，持续1.8秒',duration:1.8},
    {name:'紫',color:'#c78afa',effect:'除魔',notice:'除魔 · 能量 −20',detail:'失去20点能量，最低降至0',loss:20}
  ];
  YY.prismIndex=(start,now)=>Math.floor(Math.max(0,now-start)/YY.PRISM_INTERVAL+1e-8)%YY.PRISM_SPECTRUM.length;
  // 首句也会用于赛前预览。只在操作或效果确有区别时生成两种模式的说明。
  const SKILL_COPY = {
    // 凌风
    yihan: '对手的球在你身边3米内落地得分时会留下{脚印}，下一分落地走近可拾取并恢复18点能量。每分第一次亲手救险或鱼跃救球，额外恢复8点能量和6点体力。场上最多留一个脚印。',
    yuyue: '落地时[按住移动方向再点按]飞扑，拍头碰到低球会{自动救球}，回球过网后急坠。松开方向会朝来球落区扑，出招也会吹起一阵可供空中踏风借力的顺风。可扑救1.48米以下的来球，救起后仅需0.2秒起身，扑空需0.68秒。',
    tafeng: '按住方向点按，{踏风跃起}，空中可再踏一次，鱼跃扑倒时也能立刻翻身。接下来的4.5秒内接球范围扩大。亲手打中的下一拍沿瞄准球路加速24%，对手回击时受到击退。借鱼跃吹出的顺风或身边的风口起跳，强化球提速至34%，还能返还能量并延长风势。',
    fengkou: d => `${d ? '推住摇杆再点按' : '拖动技能键并松手'}，放出持续8秒的{风道}，最多让两拍穿过的球变向。直接点按会自动选位，自己穿过风道时起步和跑动都会加快。`,

    // 沧澜
    dishui: '亲手回球后，身后会留下一滴{水珠}，落地走近即可拾取并恢复12点体力。场上最多留三滴，新的水珠会替换最早的一滴。',
    chaolai: '点按让己方半场积水8秒，{托起落在界内的对方来球}，给你一次补拍机会。积水最多救两拍，同一拍第二次落地会照常判分。已经撞网的球和界外球也会照常判分。',
    tongyin: '点按向球网推出一道{涌浪}，托高对方来球，或为己方出球提速。浪头卷走水滴会增势并恢复体力和能量，经过「潮来」还会延长积水。涌浪冲到对手脚下会推退并减速，起跳可越过浪头。',
    huichao: '等对方来球过网后点按，让它{沿来路倒流}，退到合适位置时再按即可放球，退到起点也会自动放开。球在松开时减速，留在己方可亲手补拍。来球若刚被「潮来」托起，倒流会更快，送过网也会让对手更难接。',

    // 小红
    biaochi: '亲手稳稳接回对方来球时，触球位置会留下一个{顶点}，最多保留三个。靠着顶点站稳，下一次接球更容易打准。走到不同位置回球可以铺开顶点，留给折线回击或三角棱镜使用。',
    fanshe: d => `点按自动布一块{反射板}，拖动技能键可看准虚影再松手放置${d ? '，也可推杆选位再按' : ''}。第一块花22能量，再按可免费布第二块。每块用一格充能，回合中每6秒恢复一格。来球触板后按布置顺序连弹，每弹一次提速16%并留下顶点，途经棱镜还会转角染色。每块板持续16秒，场上最多三块。`,
    zipao: d => `点按准备，6秒内亲手回球或让{反射板}接球，球会借附近的顶点折向落区${d ? '，亲手挥拍时可用摇杆选长短和左右' : ''}。最多消耗两个顶点，附近没点时会补一个临时折点。最后一折靠近棱镜时会借镜再转一次，带色出球并提速15%。`,
    pingyi: d => `点按在脚下架起持续7秒的{三角棱镜}，把入镜的来球折成彩虹球并串联场上的反射板${d ? '，可拦镜面上方3.8米内的来球' : ''}。普通棱镜拦一球，借两个顶点架镜可拦两球。己方回球、反射板连弹和折线回击也能借镜染色，并保留拦截次数。球尾每0.16秒换色，按对手亲手接球时的颜色结算。红色扣40体力，1.4秒内移速降低30%。橙色反转左右移动1.2秒，黄色遮住球和落点提示1.6秒，绿色在2.2秒内禁跳并让挥拍慢40%。青色打乱三个击球键2.8秒，蓝色在1.8秒内减速70%，紫色扣20能量。`,

    // 冉冉
    hudie: d => `上网亲手接球时，够球更远、收拍更快，{搓放更贴网}。${d ? '贴网低球难以沿原线路越网时，会尝试搓高过带，落向所选球道的近网区。' : ''}短球成功过网会织出蝴蝶结，每分前四次织结会补充能量和体力。场上最多留三个结，既能救己方的轻擦网球，也能强化蝶域织网。`,
    tangqiu: '落地时按住移动方向点按，{轻跃抢位}，落地后3秒内可以换方向再按一次免费折返。每次轻跃后亲手接球更稳，顺势在网前搓放会让落点更贴网。',
    hongxian: d => `${d ? '推住摇杆再点按，向选定球道' : '拖动技能键并松手，朝选定方向'}{甩出丝带}，点按则会自动瞄准过网来球。丝带碰到球会将它拉到拍前，${d ? '再点按放短，前推再按挑深，左右推杆选出球球道' : '再点按放短，向网拖动释放则挑深'}。也可以自己挥拍，网前牵球时可持球1.25秒，接续搓放更贴网，超时会自动放球。`,
    jiewang: d => `在网前点按，展开{8秒蝶域}，守在域内可托起一次低来球，再由你挥拍补击。接下来两次网前轻球可改线，${d ? '向网推杆再按选挑深，向后推选放短，触球时还可选左右' : '向网拖技能键选挑深，向后拖选放短'}，直接再按也可切换。手里有蝴蝶结时自动消耗一个，蝶域扩大，可托两次并改线三拍。`,

    // 瑞宝
    zheteng: '地板球过网、回锅后补拍或成功拆包，都会{恢复6点能量与8点体力}，每分最多四次。8秒内接上另一道锅台招式就会点起旺火，让下一次亲手回球更稳、收拍更快。',
    diban: d => `点按在拍前{砸球反弹}，来球较远时会准备下一拍砸地。球在己方地面弹起后再按出球，${d ? '向网推杆打深，向后推打短，左右推选球道' : '向网拖技能键打深，向后拖打短'}。落地震波会绊住地面上的对手，包着肉包时弹射更强。地板只替这只球抵掉一次己方落地。`,
    huiguo: '点按标记刚打出的球，也可以提前为下一拍准备{回锅}。球还没有飞到对手拍前时再按，将球收回拍前，接着自己挥拍打出更稳的补球。回收地板球可点燃旺火，包着的肉包也会保留蓄力。',
    baozi: d => `点按准备下一拍{包球减速}，近处有来球时可直接投出肉包，${d ? '推杆后再点按也会自动瞄准投包' : '拖动技能键可手动投包'}。亲手把包球打出去后再按拆包，${d ? '向网推杆打深，向后推打短，左右选球道' : '向网拖打深，向后拖打短'}。拆包会释放蓄住的速度，球已飞过网前目标区时便来不及放短。`,

    // 星星
    yekong: '每亲手接回两次对手来球，{回补能量}。用正常回球就能攒星点，自动代打、自垫和回锅补拍跳过计数。',
    yueliang: d => `点按在来球路线上放下{月亮}，也可拖动技能键看虚影选位${d ? '，或推杆再按' : ''}。月亮最多留8秒，抓住1.12米内已过网的来球，返还4能量。重力强化时捕球半径为1.4米。锁球后3.2秒内，看准绿色球路再按，球沿{当前位置的切线}飞出。绕行圈数越多，转得越快，出球最多提速24%。球若还在己方，可以亲手补拍。超时后，月亮会等到合适的切线角度自动挑球解围。`,
    xingmen: '拖动选择{星门位置}，点按会放在默认位置。首门消耗24能量，可免费放第二扇。两门可放在任一半场，门心至少相距4米，离网至少1.2米，离地至少1.3米。单门原地吐球，双门从另一扇出球。发球直接穿过星门。来球进入距门心0.62米的范围后被吸入。0.4秒后，球沿原方向以入门速度的88%飞出。出口所在半场的球员可以接这一拍，包括上一拍的击球者。每扇持续12秒，放下第二扇会刷新第一扇。',
    zhongli: '点按暂时翻转重力，让{自己打过的球向上飘}，月亮也能从更远处抓球。开启后每秒另耗6能量，最多持续1.5秒。再按可提前关闭，关掉1秒后可重新开启。',

    // 丁丁
    jixie: '机械装置接中球后进入{3秒过载}，起步加快，期间新开的机械招式拦得更远。出现回收提示时，再按刚才的技能键即可提前收回装置并恢复6点能量。',
    shensuo: d => `${d ? '推住摇杆再点按' : '拖动技能键并松手'}，朝所选方向伸出{机械长拍}拦球。点按${d ? '会朝来球伸拍' : '会朝斜上方伸拍'}，伸拍中再按可在拍头扫击，看到回收提示再按即可收回。收拍后才能换另一种机械招式。`,
    xuanpai: d => `点按让{双头拍绕身环扫}，持续${SKILLS.xuanpai.dur}秒，环扫半径1.7米，期间移速提高20%，每次对方回球过网都能再接。第一圈没碰到球时，${d ? '带方向再按可补一次短扫，出球读取摇杆方向' : '再拖一次技能键可选方向补扫'}，接到球后再按可快速回收。过载时环扫范围更大。`,
    youyou: d => `${d ? '推住摇杆再点按' : '拖动技能键并松手'}投出{飞轮截球}，也可直接点按自动瞄准。抓到球后再按弹射，卡准金色合齿更快更稳，${d ? '向网推杆打深，直接点按打浅，左右推选球道' : '向网拖技能键打深，直接点按打浅'}。等飞轮带球回来也能自己补拍，尚未抓球时再按会提前回收。`,

    // 猴子
    liansha: '连续赢下小分会{加送能量}，连得第2分加3点，第3分加5点，第4分起每分加8点。连赢至少两分后被对手终结，对手会获得10点能量。',
    jindou: d => `点按驾云追向来球的{合适击球点}，${d ? '也可以推摇杆选移动方向，' : ''}追上后自己挥拍。第一段成功回球并落地后，4秒内再按可以免费驾一次云。每段最多1.7秒，可用第一段抢高点、第二段追对手的放短。`,
    dangteng: d => `拖动技能键布下{藤结弹弓}${d ? '，也可推杆选位再按' : ''}，拦回一只已过网的非发球来球，来球越快，弹射提速越大，最高40%。抓到后点按放短，朝底线拖技能键挑深${d ? '，左右拖选球道，也可推杆再按' : ''}，0.65秒内未出手就自动挑向后场。弹弓最多留6秒。`,
    haomao: d => `召出{毫毛小猴}，在己方半场巡逻12秒，最多替你回击三拍。${d?'点按从前场出发，后推摇杆选后场，横推选球道':'点按从前场出发，向后拖动技能键选后场'}。小猴会随机换向、蹦跳，地面挑高远，跳击可变平抽、轻吊或后场高球。己方藤结弹弓接到附近来球时，小猴会拉藤攀高，借弓扣杀。这次配合消耗一拍和一张藤弓。巡逻期间还会丢一次香蕉皮。`,

    // 路先森
    rizhi: '漏接时记下对手的球型，接回这类球或稳稳接住两种不同来球，就能获得{编译标记}。下一次复制体会多留3秒，或让接力后的补拍更稳。一次最多存一枚，每分最多获得两次。',
    fuzhi: d => `${d ? '左右推杆再点按，在身侧球道放下' : '点按在原地留下'}{复制体}，它会留在原位跟着你跳跃和挥拍。复制体持续8秒，消耗编译标记可延长至11秒。它打出的球落在己方界内时还可弹起一次，留给你补拍。`,
    jieli: d => `来球靠近你或复制体时点按，离球近的一端会{垫球给另一端}，场上没有复制体时就垫给自己。${d ? '点按默认高传，前后推杆再按可以快传' : '点按或向上拖可高传，横向拖技能键可快传'}。球到拍前后要亲手补拍，带着编译标记接力时补拍更稳。`,
    zangshu: '点按放出一只会{落地反弹的假球}，有复制体时也会从它的位置放出一只。可以在真球刚飞出时释放，诱使对手先挥向假球。打中假球会用掉这次挥拍，分数仍按真球结算。',

    // 老陈
    qiandao: '记下对手最近三次击球位置，两次落在同一前场或后场就将它标成{习惯区}。预约对应的半场时投影跑得更快、守得更久，在对方习惯区铺的冰面也更宽。',
    yati: d => `点按为对手挂上{替换规则}，让接下来两次亲手回球变成机会高球，${d ? '向后推杆再按可改成网前机会球，向前推可选后场高球' : '向底线拖技能键可改成网前机会球'}。已有习惯区时多改写一拍。每改写一记普通回球返还6能量，改写进攻球返还10能量，亲手反击替换球还会提速、恢复体力并降低扣杀体耗。`,
    yueqiu: d => `${d ? '向网推杆再点按' : '向网拖技能键并松手'}预约前场，点按预约后场，放出{投影代打}。投影会在指定半场追来球落点，每次代打返还5点能量，最多两球。${d ? '左右推杆可指定投影所在球道。' : ''}投影通常留10秒，预约习惯区时可留12秒，跑得也更快。`,
    shuangji: d => `点按从对手脚下开始{结冰}，冰面短暂铺开后持续10秒。${d ? '向网推杆再按铺到对方后场，向后推选网前，左右也可调整位置。' : '拖动技能键可调整前后位置。'}对手在冰上急停或转向时会打滑，跳起或走出冰面即可恢复。在习惯区铺冰，前后覆盖更宽。`,

    // 果哥
    jihui: '开局带500金币，亲手回球和赢分就能攒钱，余额到600、900、1200、1600金会依次购入{喷射跑鞋、动力战衣、火箭球拍、火箭喷射器}。跑鞋强化折返，战衣提供护盾，球拍蓄满后能用扣杀、平抽或推球点火，吊球则会过网急坠。装上喷射器后，空中再按跳跃可二段升空。金币掉过保护线会降档，归零就会入狱。',
    ganggan: '在发球前或回合中点按，花100金币{押这一分}，每分可押一次。赢分时，发球前押返300金币，开打后押返200金币，输了会扣掉本金。押注返还与金砖球奖金每分合计最多350金币。',
    jiepan: '点按花60金币，朝对手跑动路线撒出{三个红包}，持续5秒。对手落地踩中会停下来弯腰捡，起跳或绕行可以避开。等这一批红包都被捡走或消失，就能再撒一批。',
    qiquan: '点按花50金币准备{金砖球}，6秒内亲手挥拍打出。接球者更难控制回球并会被震退。这只金砖球直接得分可多赚200金币，与押注返还每分合计最多350金币。',

    // 田楚
    canying: '快速跑动至少0.8米后急停或转向，攒一层{折影}，最多两层。亲手接回对方来球时用掉折影，回球更稳，同时恢复少量能量和体力。满两层回球还会带出假球，虚拍藏真后的补拍会把折影留给后续。',
    jingxiang: d => `点按准备{两拍镜像球}，亲手回球时每拍分出一真两假。${d ? '向网推杆再按选真球打深，向后推选打短，左右可选球道' : '向网拖技能键选真球打深，向后拖选打短'}。准备期间可再按选线，直接点按则沿正常击球的方向。假球和真球外观相同，会慢下来短暂停住再追向落点，得分由真球决定。`,
    meida: '点按准备{虚拍}，0.18秒后可引接一次拍前1.3米内的对方来球。假球先飞向对面，真球轻垫在身前。等正常收拍结束，再按击球键亲手补拍，短时间内补拍会更稳，已存的折影留给后续回球。',
    shuizhong: d => `点按准备下一拍{水月球}，也可标记刚打出的球。球过网后再按，真球会换线，原线路留下一只滞速后追落的假球。${d ? '向网推杆再按打深，向后推打短，左右可选球道' : '向网拖技能键打深，向后拖打短'}，点按自动挑对手空当。每球只改一次，球太低、快要落地或已到对手拍前时会保留原线路。`,

    // 静川
    kandong: '亲手交替打过网的长球和短球，积满两层{布局}后，下一次高远或吊球会更准，并恢复6点能量和5点体力。比如用高远、吊球、高远攒满，下一拍用高远或吊球兑现，扣杀可把布局留给后续。',
    jiezou: '落地时点按，留下会帮忙接球的幻象，本体{隐身6秒}。地面跑动保持隐身，亲手击球会显形0.8秒，起跳到落地期间始终可见。落地且显形结束后会恢复剩余隐身。幻象只能普通回球，起跳和扣杀要由本体完成。',
    tingyixia: '点按设局，接下来两次亲手打出的高远或吊球会在过网时{按对手站位变线}。对手压网就把球挑向底线，退守后场就放短。发球和扣杀会照常飞行，保留设局次数。',
    biaozhi: d => `点按在对手身前放下{标志桶}，挡住地面跑动。${d ? '向网推杆再按可放到对手身后，后推放得更靠网。' : '向网拖技能键可放到对手身后。'}球照常飞行，对手可${d ? '从侧面绕过或' : ''}起跳越过。`,

    // 波波
    shihua: '亲手从低、中、高三个高度各接回一次球，就完成一轮{化石采样}并恢复体力和能量。采样按触球点的高度记录，每分最多领取两轮奖励。',
    jibei: d => `点按在脚下升起{骨台}，拖动技能键可选放置位置${d ? '，也可推杆再按' : ''}。持续12秒，最高可升到1.25米。站台挥拍时够球更远、接球更稳，再按技能键可升降。站在升起的台上发动始祖鸟猎航，飞得更久，还能多接一拍。`,
    yimo: '点按{展翼猎航}，用移动方向追球，翅膀会自动调整飞行高度，到位后由你挥拍。普通起飞3.2秒，可接一拍，从升起的骨台起飞能在4.2秒内接两拍。再按可提前收翼，收翼1.6秒后可再次起飞。',
    weichui: d => `点按准备{骨尾甩击}，8秒内强化两次亲手回球。${d ? '向网推杆再按选上挑，向后推选下压' : '向网拖技能键选上挑，向后拖选下压'}，点按则随击球类型决定。上挑把球送得更深，下压可让高点扣杀俯冲，较难够到的来球也更容易打稳。`,

    // 苗苗
    dingzhou: '亲手回球后移动、滑步或转体可积{旋力}，最多三层。在时机合适时用两层或满三层旋力打准下一拍，可触发「流转」，加快收拍并回复体力和能量。回旋滑步期间触发还可返还一段滑步，每次起势最多返还一次。',
    dianbu: '在地面或空中按住方向点按，{滑步抢位}并积旋力，上一段结束后可换方向再滑一步。滑到位后自己挥拍，若打出「流转」回球，还可免费追加一段。每次起势最多滑三段。',
    bianpai: d => `点按准备{两拍燕尾旋转}，亲手回球过网后会漂向底线或急坠网前。${d ? '向网推杆再按选漂长，后推选急坠，左右可选侧旋方向' : '向网拖技能键选漂长，向后拖选急坠'}，准备期间直接再按也能切换长短。旋力越足、触球越准，过网后的变线越明显。`,
    jieli_jump: '点按{转体腾身}，可从地面起跳，也可在普通起跳后补升一次，空中够球更远。转体后按住方向再按同键可俯冲抢点，到位后亲手挥拍。一次腾空可转体和俯冲各一次，空中补升多耗5点体力。',

    // 逐晨
    gongxiu: '亲手接回对手的快球时会{借力反击}，来球越快，进攻回球越猛、收拍越快，还能回复少量体力。仍可用吊球借势放短，或选择扣杀把力量送回去。',
    tongqin: d => `点按准备两次{借力回球}，接下来亲手接到对方来球时，够球范围增加${d ? '25%、时机宽容度增加30%，回球质量至少95%' : '18%、时机宽容度增加20%，回球质量至少90%'}。可以用扣杀反抽，也能用吊球收短。这两拍可同时附上纸镖或纸翼。`,
    gongwei: '点按后亲手回球，将接下来两拍折成{纸镖}。纸镖在空中减速较慢，过网后仍保有冲劲，平快球尤其明显。准备可与「当场退回」或「周报滑翔」同时生效。',
    jiaban: '点按后亲手回球，为接下来两拍加上{纸翼}。球过网后先滑翔一段，再收翼下坠，改变对手起拍的时机。若同时附上纸镖，出球更快，过网后的节奏变化也更明显。',

    // 老南
    lvyue: '亲手交替打出短球、进攻球或深场球，只要落在界内就能攒{底片}。借镜头招式稳稳打回界内时会消耗一格底片，恢复能量和体力，每分最多回复三次。',
    sanbu: d => `点按开启{慢镜取景}，对手的界内来球接近时，飞行节奏降到${d ? '54%，持续1.45秒' : '62%，持续1.25秒'}。可以趁机走到落点，自己挥拍接回，球原本的落区不会改变。最多取景两次，每段来球只会触发一次。`,
    yipai: d => `点按准备{两拍复映}，下一次亲手回球会保留高远、吊球或扣杀的特点，并改向更近或更深的落区。${d ? '向网推杆再按选打深，向后推选打近' : '向网拖技能键选打深，向后拖选打近'}，准备后直接再按可切换。能形成界内球路才会改线并扣一次机会。`,
    jingmo: '点按准备{两拍快进}，接下来亲手回球时，球先按原节奏飞出，临过网再沿原路加速。可以搭配慢镜取景接球，或叠加轨迹复映改落区。对方取景生效时，优先按慢镜的速度飞行。',

    // 朱朱
    moyun: '累计两次{完美回球}后拍头蓄墨，下一拍会带墨飞向对面。对手靠近击球时墨团会爆开，短暂遮住周围视野。回球质量达到85%才会积墨，爆墨从对手触球后开始生效。',
    feibai: '点按准备{藏羽}，接下来两次亲手回球会在途中隐去球影，靠近对手或落到低位才重新显形。自己仍能看到淡淡的球影，球的实际轨迹和触球时机照常。',
    liubai: '落地后按住方向点按，{滑步换位}，接下来亲手回球时带出一只长短相反的假球。真球打深，假球就落网前，真球放短，假球就奔底线。对手若跟错第一步，便会错过真球。',
    luokuan: d => `点按准备{朱砂压线}，再点按可切换到贴网模式。${d ? '向网推杆再按可直接选压线，向后推选贴网' : '向网拖技能键可直接选压线，向后拖选贴网'}。下一次亲手稳接会把球校准到边线或网前${d ? '，压线时触球左右推杆可选侧边线，松开则压底线' : ''}。勉强够到的球会沿原路飞出，仍会用掉这次准备并多耗体力。`,

    // 孙大帅
    qiuyou: '交替完成两种不同的花式，或连续亲手接回三球，即可攒满{热手}并恢复能量和体力。热手保留到下一次花式发动，让跨步多一段、篮板多一次托球机会，或让压哨进攻更强。',
    ouzhou: '落地后按住方向点按，{大步切入}，再按同键可换方向跨第二步，带着热手还能跨第三步。每一步都刷新下一次突破回球的强化，让亲手回击更稳，出球也更容易攻到空当。',
    gongdan: '点按布下{篮板}，把落入覆盖范围的对手下降球托到高处。走到球旁亲手补拍会更准，也可起跳抢高点。带着热手时篮板拦得更宽，还能再托一只新来球。',
    kongjie: '点按开启5秒{进攻倒计时}，强化下一次亲手回球。来球急可以提前出拍，回球照样更稳更快。越接近最后的压哨时机，球速和落点校准越强，倒数结束后准备消失。',

    // 云衡
    guance: '亲手接回高速或高点来球，或让对手亲手接到{过载球}，就能攒一格缓存。同一拍同时满足多个触球条件也只记一格，缓存可留给天空迷雾下沉或熔断反压使用。',
    lingxin: '点按为下一次亲手回球附上{过载}，对手接中时会多耗体力，之后两次回球也会更慢、更弱。对手挥空时这两次负担会保留，装置代接可以避开过载，熔断反压可以解除它。',
    kuorong: '点按在对面布下{高空迷雾}，球高于雾线时从对手视野中消失，落到雾线下会再次显形。再按一次可压低雾线，藏住更低的球，有缓存可保留剩余时间，缓存用完时下沉会缩短雾的持续时间。',
    rongzai: '站立时点按，立即{结束收拍}，清除迟缓、过载和墨盲。接下来亲手回击一拍，来球越快、存下的缓存越多，反击越强。正在引拍还没碰到球时会先完成挥拍，倒地或被固定时无法发动。',

    // 小学生
    kejian: '完成一招进入{课间兴奋}并提速，10秒内接上另一招，就能恢复能量与体力，下一拍打得更稳更远、收拍也更快。每分最多触发三次，重复同一招会沿用原计时。',
    dixia: '点按准备，亲手接到2.25米以下的来球后，让球{沿地面快速钻过网底}。滑行时再按同键可让球弹起，按住前进会弹向后场，按住后退会在网前短弹，松开方向则打出微旋弹。高球、发球和串门抢拍会保留这次准备。',
    chuanmen: '距网3米内落地时点按，{钻进对方半场}抢位。等对手打出新的一拍后，可以按扣杀截杀、按吊球放短，或按高远快推，成功后恢复能量和体力。抢完一拍就会返回，也可再按技能键提前回来。',
    huanzuo: d => `点按在对手脚下画出{粉笔框}，把0.6秒后仍落地站在框内的人搬到新座位并短暂失衡。${d ? '向网推杆再按选对方深场，后推选浅场，左右调整横向站位' : '拖动技能键可自选新座位的深浅'}，点按自动选位。对手若跳起或跑出框，返还你6点能量。`,

    // 小管
    suxieben: '发球后，趁对手跑动、腾空、挥拍或刚回球，按[写生]把这一刻{存成写真}。' +
      `写真记下对手的位置、高度和移动方向。对手挥拍时，或亲手回球后{${sketchRules.window} 秒}内趁球仍在飞行写生，还会记下高远、吊球或扣杀。` +
      `顶部计分栏的缩略图会保留写生时的画面，{只有自己看得见}。双方都能看到小管落笔。技能图标亮黄时就能用。写真保留{${sketchRules.life} 秒}，得分后暂停计时，下次发球出手后接着计时，同一张画可以多次用来出招。` +
      `写生免费，成功写生后{${sketchRules.cooldown} 秒}可重画，新画覆盖旧画。键盘按 [U] 写生。`,
    nuoxiang: '回合中，趁写真还在，对手{朝画里的方向移动}时，[点按挪像]把他拉回画中的位置和高度。' +
      `3D 中，偏离画中走向最多{${sketchRules.directionTolerance}°}仍算同向。方向匹配后，{${sketchRules.window} 秒内}都能出招。` +
      `[拖动技能键]可以从对手当前位置沿拖动方向挪动，拖得越远，位移越大，{${sketchRules.shiftTime} 秒}内最多移动{${sketchRules.shift} 米}。` +
      '如果画下的是原地跳跃，就等对手再次原地起跳，到了画上标记的「上升」「腾空」或「下落」阶段再按。',
    gaifeng: `写生记下拍法后，可[提前预写]或在对手回球后{${sketchRules.window} 秒内改写球路}。预写在本回合写真有效期间等待，遇到同类亲手回球就自动改写。预写需有{${SKILLS.gaifeng.cost} 能量}，命中才扣费。` +
      '也可以在对手起拍时立即改写。看到球离拍再补按，只要这拍球仍在飞行，就从球的当前位置变线。' +
      '[点按]把高远或扣杀改成{吊球}，把吊球改成{高远}。[向己方底线拖动]把高远或吊球改成{扣杀}，把扣杀改成{高远}。低球会依高度调整出球。',
    jiebi: '回合中，趁写真还在，走进己方的紫色「借笔影点」再[点按借笔]，就能{变成对手}。' +
      `紫圈半径{${sketchRules.radius} 米}，离开后仍有{${sketchRules.window} 秒}可以借笔。[拖动技能键]松手时，还能沿拖动方向挪开对手，最多{${sketchRules.borrowShift} 米}。若画下他时他已在你这侧，紫圈就落在画里的原位。` +
      `变身持续{${sketchRules.borrow} 秒}，技能键换成对手此刻装备的两个主动技能，你可以用自己的能量按原本的条件施放。时间一到，外观和技能键都会恢复。`,
    // 霖余
    jiyao:'纸车或戏台垫起来球后，{亲手补回同一球}恢复9能量和8体力。每次垫球最多触发一次。',
    tianan:d=>(d?'拖动技能键选球道和前后深度':'沿球场前后拖动技能键')+'，松手确定{纸车巡线终点}。行驶中点按刹车，再拖可免费改道，停稳后也可重新发车。车头最多接两拍，地面把球垫向你，借戏台腾空则直接打过网。还有次数就落地续巡，纸车可留14秒。',
    jiaoyan:'拖动选择{武生落位}，附近的过网来球会自动截击，最多成功回击两拍，冠珠显示余次。点按默认放在身前，落地再按可主动跳起守高球。纸车经过会载它扩大守区，乘车遇低球看对手站位放短或打深。乘车点按或向底线拖键可下车分守，分开后纸车折返能再次接它。戏台弹高时守区最大，高球自动下压，最多留16秒。',
    fanlun:'拖动布置{翻板戏台}，点按默认放在脚边。14秒内可免费翻板两次，间隔0.75秒；每次弹起1.5米内己方地面上的人或纸机关，也能把板前一只低球垫向本人。纸车腾空直接反击，武生腾空自动截高，同一只武生仍共用两拍。',
    wuhou: '亲手回球会记下最近三拍，给自己叠加{移速、力量和能量回复}。吊球键每格移速加6%，高远键每格力量加6%，抽杀键每格使亲手回球多回2能量。同类可叠加，按键决定记录，挥空、发球、代打和打大嘴花都不记。记录换分保留。',
    luchao: '集满三拍后，按技能键依照三格记录{种出对应植物}，共十种，同样的三拍换顺序仍是同种。种子0.8秒出苗，2.6秒成熟，持续18秒，最多同时留两株。需要再按的植株从播种起占用育种键，回球换谱仍操作原株。黄圈亮起时可再按。次数用尽、操作结束或植株消失后，新配方接回按键。'+Object.entries(YY.BOTANY_RECIPES).map(([key,r])=>'【'+YY.botanyNotation([...key])+'】'+r.name+'：'+r.text).join(' '),
    qianhua: '种下一株{能用球拍打过网、会在落地后扎根的大嘴花}。花头随回合时间逐渐长大、变重，8秒成熟。双方都能挑起地上的花或在空中回击。高远键打高，抽杀键打快，沐秋拍花更有力。成熟的花在地上连续停留2.5秒就会扎根，期间拍走可打断进度。只有扎根后才会咬人，双方都可能被咬住0.65秒，松口后移速降低35%，持续1.5秒。扎根满12秒或咬人累计3次，花便消失。',
    xingyin: '集满三拍后，在对方半场{依序放置吸取藤}。拖动选点，点按依次放在前、中、后场。首根消耗22能量，后两根免费。每放一根，4秒黄圈重新计时。超时失去剩余次数并解锁花谱，已放下的藤继续守场。每根藤守场12秒。回合中，对手{腾空进入藤下2.85米范围}就会被捕捉，每次腾空最多触发一根。范围重合时，先放的藤优先。蓝藤削弱起跳2.6秒，粉藤使击球力量降低30%持续2.3秒，金藤抽走18体力。',
  };

  const firstSentence = text => text.slice(0, text.indexOf('。') + 1);
  for (const [id, copy] of Object.entries(SKILL_COPY)) {
    const skill = SKILLS[id];
    skill.prose = typeof copy === 'function' ? copy(false) : copy;
    skill.desc = firstSentence(skill.prose);
    if (typeof copy === 'function') {
      skill.prose3d = copy(true);
      skill.desc3d = firstSentence(skill.prose3d);
    }
    if (SKILL_COUNTERS[id]) skill.tip = SKILL_COUNTERS[id];
  }
  SKILLS.fanshe.tip='击球时避开反射板。遇到连弹，盯住最后一次转角，尽早往出球方向移动。';
  SKILLS.dangteng.tip='重杀被藤弓接住会更快弹回。试着用轻球绕过藤弓，再判断对手会放短还是挑长。';
  SKILLS.jindou.tip='第一拍后还可再追一次，先看余云是否还在；两次起落结束后再调动远端。';
  SKILLS.jiezou.tip='施法没有提示；本体一起跳就会显形，提前看起跳位置防扣杀，别只盯着地面幻象。';
  SKILLS.yimo.tip='普通起飞只有一拍，调动来球高度与两侧；收翼后的恢复期是反击机会。';
  YY.DEPTH_SKILLS=new Set(['jingxiang','shuizhong','diban','baozi','hongxian','jiewang','youyou','yati','bianpai','yipai','huanzuo','luokuan','biaozhi']);
  YY.cleanSkillAim = function (a) {
    if (typeof a === 'number') return Number.isFinite(a) ? Math.max(-1, Math.min(1, a)) : 0;
    if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return 0;
    const n = Math.hypot(a.x, a.y), k = Math.max(1, n);
    return { x: a.x / k, y: a.y / k };
  };
  YY.skillVector = function (id, raw) {
    const a = YY.cleanSkillAim(raw), manual = typeof a === 'object' && Math.hypot(a.x, a.y) > .08;
    const angle = id === 'fanshe' ? (a > .3 ? 18 : a < -.3 ? 55 : 35) * Math.PI / 180 : id === 'shensuo' ? .72 : id === 'yueliang' ? .72 : id === 'dangteng' ? .55 : .12;
    const n = manual ? Math.hypot(a.x, a.y) : 1;
    return { x: manual ? a.x / n : (a < -.3 && id !== 'fanshe' ? -1 : 1) * Math.cos(angle), y: manual ? a.y / n : Math.sin(angle), r: manual ? Math.min(1, n) : .62, manual, ...(typeof a==='number'&&a?{scalar:a}:{}) };
  };
  YY.MARKET_TIERS = [
    { max:99, name:'破产求生', racket:'破烂木拍', shoe:'光脚', color:'#b79072', move:.9, power:.82, reach:.94, jump:.92 },
    { max:299, name:'变卖装备', racket:'木拍', shoe:'拖鞋', color:'#d6ad75', move:.95, power:.92, reach:.96, jump:.95 },
    { max:599, name:'标准装备', racket:'合金球拍', shoe:'运动鞋', color:'#ffcf5a', move:1, power:1, reach:1, jump:1 },
    { max:899, name:'喷射跑鞋', racket:'合金球拍', shoe:'喷射跑鞋', color:'#4ecbff', move:1.05, power:1.04, reach:1.02, jump:1.04 },
    { max:1199, name:'动力战衣', racket:'合金球拍', shoe:'喷射跑鞋', color:'#52e3a8', move:1.08, power:1.09, reach:1.04, jump:1.06 },
    { max:1599, name:'火箭球拍', racket:'火箭球拍', shoe:'喷射跑鞋', color:'#ff9e44', move:1.11, power:1.15, reach:1.07, jump:1.08 },
    { max:9999, name:'火箭喷射器', racket:'火箭球拍', shoe:'喷射跑鞋', color:'#ff6e48', move:1.14, power:1.22, reach:1.1, jump:1.12 },
  ];
  [{accel:.86},{accel:.92},{accel:1},{accel:1.28},{accel:1.32,smashCost:.85},
   {accel:1.36,swing:.92,smashCost:.85,timing:1.1},{accel:1.4,swing:.9,smashCost:.82,timing:1.12}]
    .forEach((v,i)=>Object.assign(YY.MARKET_TIERS[i],v));
  // 比赛与形态图鉴共用同一组档位。
  ['赤脚持破木拍，移动变慢、起跳和扣杀变弱，救边线球时需要更早到位。',
   '换上拖鞋和木拍，跑动与扣杀比赤脚时有所恢复，触球范围仍小于标准装备。',
   '开局携带500金币，以常规移动、起跳和击球能力出场。亲手接回对方来球就能攒钱升档。',
   '高速折返免除急停体耗。喷口就绪时，折返加速0.45秒，或在起跳时加速0.35秒。两种动作共用冷却，分别为1.8秒和1.6秒。',
   '入档和每分开始时获得护盾。可抵消一次击退、打滑、捡红包等控制，并恢复10点体力。盾破后亲手回球4次可补盾。接杀和救低球更稳，扣杀体耗降低15%。',
   '亲手回球蓄1格，完美回球蓄2格，满3格后点火就绪。扣杀、平抽或推球会消耗点火，球速提高24%并震退接球者。吊球或网前球会过网急坠。高远和挑球保留点火，可留到下一分。',
   '火箭球拍改为2格点火。腾空后再按一次起跳，可二段喷射并滞空0.36秒，每次腾空限用一次。喷射滞空期间扣杀提速12%，点火就绪时提高到32%。'].forEach((perk, i) => { YY.MARKET_TIERS[i].perk = perk; YY.MARKET_TIERS[i].min = i ? YY.MARKET_TIERS[i - 1].max + 1 : 1; });
  // 负债（金币 ≤ 0）：囚服、手铐、脚镣，整体变慢
  YY.MARKET_DEBT = { name:'负债入狱', racket:'铐着手的旧木拍', shoe:'脚镣布鞋', color:'#ff7a45', move:.9, power:.76, reach:.9, jump:.85, max:0, min:-999,
    perk:'余额降到0金或以下立即入狱。脚镣限制移动、起跳和触球范围，扣杀也会变弱。余额恢复为正数后立即出狱，按当时余额重新配装。' };
  YY.MARKET_MIN = -999;
  YY.marketValue = value => typeof value === 'object' ? (value.equipCoins ?? value.coins) : value;
  YY.marketTier = value => Math.max(0, YY.MARKET_TIERS.findIndex(t => YY.marketValue(value) <= t.max));
  YY.marketDebt = value => YY.marketValue(value) <= 0;
  YY.marketRocketCapacity = market => {
    const tier = YY.marketTier(market);
    return tier >= 6 ? 2 : tier === 5 ? 3 : 0;
  };
  /** 金币对应的装备档：负债时返回 MARKET_DEBT */
  YY.marketStyle = coins => YY.marketDebt(coins) ? YY.MARKET_DEBT : YY.MARKET_TIERS[YY.marketTier(coins)];
  // 技能说明里的标记：{关键效果}  [操作 / 方向键]  <代价 / 风险>
  const RICH = { '{': ['key', '}'], '[': ['op', ']'], '<': ['risk', '>'] };
  /** 拆成带类型的文字段：[{ t, k: null | 'key' | 'op' | 'risk' }] */
  YY.richText = function (text) {
    const out = [], s = String(text == null ? '' : text);
    let buf = '', kind = null, close = null;
    const flush = () => { if (buf) out.push({ t: buf, k: kind }); buf = ''; };
    for (const c of s) {
      if (!kind && RICH[c]) { flush(); kind = RICH[c][0]; close = RICH[c][1]; }
      else if (kind && c === close) { flush(); kind = null; close = null; }
      else buf += c;
    }
    flush();
    return out;
  };
  /** 去掉标记的纯文字（弹窗、文档、日志用） */
  YY.plainText = (text) => YY.richText(text).map((x) => x.t).join('');

  // ---------- 角色外观（凌风、沧澜使用 char.js 的默认两套） ----------
  const L = (o) => Object.assign({
    panel: '#ffffff', shorts: '#1c1f33', shorts2: '#0f111e', sock: '#ffffff', shoe: '#ffffff', grip: '#222',
    skin: '#f3c9a5', skin2: '#d9a37d', outline: '#1a0f19', eye: '#2b1a12', band: '#ffffff', wrist: '#ffffff',
  }, o);
  delete SKILLS.tangqiu.aim;
  const NEW_LOOKS = {
    xiaoguan:L({name:'小管',identity:'painter',gender:'male',ageYears:28,shortHair:true,hair:'part',glasses:'round',frame:'#58402d',shirt:'#f5e8c7',shirt2:'#d46739',panel:'#344d9b',trim:'#d77d40',stripe:'#4359a9',hairC:'#29252a',hairHi:'#51444a',shorts:'#354b98',shorts2:'#233261',sole:'#bc6336',racket:'#34498a',racket2:'#ffc17d',wrist:'#d7974d',num:'',swoosh:'117,168,227'}),
    linyu:L({name:'霖余',identity:'analyst',gender:'male',shortHair:true,hair:'side',glasses:'rect',frame:'#996428',shirt:'#226c72',shirt2:'#134549',panel:'#faf0cf',trim:'#df9251',stripe:'#e8c278',hairC:'#37282a',hairHi:'#755047',shorts:'#1a434a',shorts2:'#163238',sole:'#ca7748',racket:'#6bcdc0',racket2:'#fed9a4',wrist:'#d58d55',num:'',swoosh:'103,215,195'}),
    muqiu:L({name:'沐秋',identity:'botanist',gender:'female',hair:'bun',hairpin:'ginkgo',skirt:true,stockings:'#f0f0eb',sock:'#f0f0eb',shoe:'#f4f4ea',shirt:'#ece9cc',shirt2:'#64775a',panel:'#427557',trim:'#d9ae56',stripe:'#a5bb75',hairC:'#56382d',hairHi:'#9b6a4b',shorts:'#457256',shorts2:'#284e3e',sole:'#52795f',racket:'#759969',racket2:'#f4cf79',wrist:'#dfa955',num:'',swoosh:'170,216,125'}),
    pupil:L({name:'小学生',identity:'pupil',hair:'bowl',shirt:'#f4e9c8',shirt2:'#b8c5b9',panel:'#2f667e',trim:'#ef614e',stripe:'#39798c',shorts:'#245064',shorts2:'#153345',skin:'#f5ceab',skin2:'#d69f79',hairC:'#292025',hairHi:'#685344',shoe:'#fff0cb',sole:'#e7aa47',racket:'#f5ca60',racket2:'#68cfc6',wrist:'#f2c766',num:'',swoosh:'255,207,98',headScale:1.12}),
    xiaohong: L({
      name: '小红', hair: 'side', shortHair: true, gender: 'male', glasses: 'rect', shirt: '#e8364f', shirt2: '#9c1630', panel: '#1d2a4d', trim: '#ffd23f', stripe: '#e8364f',
      shorts: '#1d2a4d', shorts2: '#111a33', skin: '#f2c6a0', skin2: '#d49d77',
      hairC: '#1b1418', hairHi: '#4b3640', band: '#ffd23f', sole: '#e8364f', racket: '#ff3d6b', racket2: '#ffd23f',
      wrist: '#1d2a4d', num: '1', swoosh: '255,120,140',
    }),
    ranran: L({
      name: '冉冉', hair: 'twin', shirt: '#ff8fbf', shirt2: '#d9508b', panel: '#fff3f8', trim: '#ffffff', stripe: '#ff8fbf',
      shorts: '#ffffff', shorts2: '#f0d7e3', skin: '#f8d6bb', skin2: '#e0b090',
      hairC: '#4a2a24', hairHi: '#86564a', band: '#ffffff', sole: '#ff8fbf', racket: '#ff9ec7', racket2: '#ffffff',
      eye: '#3a2020', wrist: '#ffd6e8', num: '3', swoosh: '255,160,200', blush: 0.4,
    }),
    ruibao: L({
      name: '瑞宝', hair: 'buzz', shirt: '#ffb02e', shirt2: '#cc7a0a', panel: '#fff3d6', trim: '#ff6a3d', stripe: '#ffb02e',
      shorts: '#2b3a67', shorts2: '#1a2546', skin: '#f1c39b', skin2: '#d39b72', chubby: true,
      hairC: '#2a1a10', hairHi: '#5a3a24', sole: '#ff6a3d', racket: '#ff8c1a', racket2: '#fff3d6',
      wrist: '#ff6a3d', num: '8', swoosh: '255,200,90',
    }),
    dingding: L({
      name: '丁丁', hair: 'bowl', glasses: true, shirt: '#2fd38a', shirt2: '#11905a', panel: '#0f2a22', trim: '#c6ff5c', stripe: '#2fd38a',
      shorts: '#1b2433', shorts2: '#0e141f', hairC: '#3b2a1c', hairHi: '#6b4f35', band: '#c6ff5c', sole: '#c6ff5c',
      racket: '#22e28f', racket2: '#c6ff5c', shoe: '#e9fff4', num: '5', swoosh: '120,255,180',
    }),
    tianchu: L({
      name: '田楚', hair: 'part', glasses: 'rect', gender: 'male', ageYears: 29, shirt: '#263d58', shirt2: '#142439', panel: '#b4e3e8', trim: '#9fd9df', stripe: '#9fd9df',
      shorts: '#0d0f19', shorts2: '#05060c', skin: '#efc6a3', skin2: '#cf9a76',
      hairC: '#242a32', hairHi: '#505e6b', band: '#9fd9df', shoe: '#172633', sole: '#9fd9df', grip: '#9fd9df',
      racket: '#c9f6ff', racket2: '#5b6cff', wrist: '#9ff0ff', outline: '#05060c', eye: '#3a6a88', num: '0', swoosh: '160,240,255',
    }),
    xingxing: L({
      name: '星星', hair: 'long', shirt: '#3a4bd8', shirt2: '#1f2a8a', panel: '#ffe27a', trim: '#ffe27a', stripe: '#3a4bd8',
      shorts: '#ffffff', shorts2: '#dcdff2', skin: '#f6d0b0', skin2: '#dcab88',
      hairC: '#3b2418', hairHi: '#7a5038', band: '#ffe27a', sole: '#ffe27a', racket: '#ffe27a', racket2: '#6c7cff',
      eye: '#2a1f3d', wrist: '#ffe27a', num: '6', swoosh: '255,226,122', blush: 0.3,
    }),
    lu: L({
      name: '路先森', hair: 'mess', glasses: 'rect', chubby: true, plaid: '#2a4f9a', shirt: '#4f86e0', shirt2: '#2c5bb0', panel: '#4f86e0', trim: '#ffffff', stripe: '#ffffff',
      shorts: '#3b3f4f', shorts2: '#262935', skin: '#f0c49c', skin2: '#d29b72',
      hairC: '#231a14', hairHi: '#54402f', sole: '#4f86e0', racket: '#3fa9ff', racket2: '#ffffff',
      wrist: '#ffffff', num: '404', swoosh: '120,200,255',
    }),
    houzi: L({
      name: '猴子', hair: 'crew', brow: true, muzzle: true, bigEars: true, belly: 1.25, headScale: 0.84,
      shirt: '#d9822b', shirt2: '#9c5416', panel: '#2b1d14', trim: '#ffcf5a', stripe: '#d9822b',
      shorts: '#3b2a1f', shorts2: '#24180f', skin: '#e8b78e', skin2: '#c98f65',
      hairC: '#22170f', hairHi: '#4a3524', band: '#ffcf5a', sole: '#ffcf5a', racket: '#ff9d2e', racket2: '#2b1d14',
      eye: '#24160c', wrist: '#ffcf5a', num: '果', swoosh: '255,180,90',
    }),
    laochen: L({
      name: '老陈', hair: 'part', glasses: 'round', mature: true, slim: true,
      shirt: '#2fb5a8', shirt2: '#17786f', panel: '#e9fbf7', trim: '#ffffff', stripe: '#2fb5a8',
      shorts: '#2b3340', shorts2: '#1a2029', skin: '#f2cfae', skin2: '#d6a882',
      hairC: '#1c1a1a', hairHi: '#4a4444', sole: '#6fe3d0', racket: '#6fe3d0', racket2: '#ffffff',
      wrist: '#6fe3d0', num: '01', swoosh: '110,227,208',
    }),
    guoge: L({
      name: '果哥', hair: 'quiff', buff: true, tank: true, headband: true,
      shirt: '#2a2a33', shirt2: '#141418', panel: '#ff3d6b', trim: '#ff3d6b', stripe: '#ff3d6b',
      shorts: '#18181f', shorts2: '#0c0c11', skin: '#e2a679', skin2: '#c0835a',
      hairC: '#17110d', hairHi: '#5a4433', band: '#ff3d6b', sole: '#ff3d6b', shoe: '#22222b', racket: '#ff3d6b', racket2: '#1d1d24',
      wrist: '#ff3d6b', num: '99', swoosh: '255,90,140',
    }),
    zhu: L({
      name: '静川', hair: 'gray', glasses: 'round', age: true, whistle: true, shirt: '#1f8a5b', shirt2: '#0f5c3b', panel: '#ffffff', trim: '#ffffff', stripe: '#ffffff',
      shorts: '#173b2c', shorts2: '#0c2419', skin: '#ecc19b', skin2: '#c99670',
      hairC: '#b9bec8', hairHi: '#eef1f6', band: '#ffffff', sole: '#1f8a5b', racket: '#2fd38a', racket2: '#ffffff',
      eye: '#2a2018', wrist: '#ffffff', num: '50', swoosh: '140,255,190',
    }),
    bobo: L({name:'波波',hair:'mess',glasses:'round',shirt:'#c5a166',shirt2:'#745238',panel:'#eee0b7',trim:'#5b7256',stripe:'#9d7548',shorts:'#485543',shorts2:'#2a382a',hairC:'#45382c',hairHi:'#80694d',num:'',racket:'#e3b764',racket2:'#f5e7bd',sole:'#ab8050',swoosh:'233,184,102',identity:'fossil'}),
    miaomiao: L({name:'苗苗',hair:'ponytail',buff:true,shirt:'#277f7d',shirt2:'#13534f',panel:'#e9f3e8',trim:'#9cdec7',stripe:'#eaf2dd',shorts:'#1f4d4c',shorts2:'#123738',hairC:'#142f37',hairHi:'#33535b',num:'16',racket:'#75d7c5',racket2:'#f3f2d7',sole:'#c0e4ce',swoosh:'100,215,198',identity:'athlete'}),
    mage: L({name:'逐晨',hair:'part',glasses:'rect',shirt:'#e1ddd1',shirt2:'#9c9b93',panel:'#faf3dd',trim:'#d68d52',stripe:'#ded7c7',shorts:'#353e4a',shorts2:'#202831',hairC:'#272a2d',hairHi:'#52575b',num:'',racket:'#dfae68',racket2:'#f7dfb4',sole:'#81979f',swoosh:'245,185,87',identity:'office'}),
    nan: L({name:'老南',hair:'gray',age:true,shirt:'#263e64',shirt2:'#12243e',panel:'#39587f',trim:'#c6d5df',stripe:'#718ea9',shorts:'#1c2c45',shorts2:'#0e1b2c',hairC:'#c2c8ce',hairHi:'#f3efdf',num:'',racket:'#a4c3da',racket2:'#e8e5cf',sole:'#91a7bd',swoosh:'155,184,229',identity:'contract'}),
    zhuzhu: L({name:'朱朱',hair:'long',tank:true,dress:true,stockings:'#34303c',lip:'#a83955',hairpin:true,shirt:'#28232f',shirt2:'#15131d',panel:'#38303e',trim:'#d4b27e',stripe:'#d4b27e',shorts:'#27212d',shorts2:'#17141f',sock:'#34303c',shoe:'#80364e',sole:'#bd7990',skin:'#f1c8b4',skin2:'#ce9d8c',hairC:'#171420',hairHi:'#55404c',num:'',racket:'#c4899a',racket2:'#e8c88d',wrist:'#25202e',swoosh:'221,179,190',identity:'calligraphy'}),
    sun: L({name:'孙大帅',hair:'crew',chubby:true,belly:1.03,tank:true,headband:true,shirt:'#de8543',shirt2:'#9c482c',panel:'#293e4e',trim:'#ffe0a5',stripe:'#ffe0a5',shorts:'#283e50',shorts2:'#192b3b',hairC:'#211c1b',hairHi:'#675047',band:'#f5dbb2',num:'23',racket:'#edac62',racket2:'#fff0cd',sole:'#e5a055',shoe:'#f3e4ca',wrist:'#f4d9b1',swoosh:'255,183,105',identity:'basketball'}),
    dong: L({name:'云衡',hair:'receding',age:true,glasses:'rect',brow:true,shirt:'#173d43',shirt2:'#10272f',panel:'#234d51',trim:'#83dcc3',stripe:'#75b2b9',shorts:'#1b2b39',shorts2:'#111e2c',hairC:'#62656a',hairHi:'#afb1ad',num:'',racket:'#76d9bc',racket2:'#cbefdf',shoe:'#263b49',sole:'#8ed6c7',wrist:'#172b35',swoosh:'127,225,200',identity:'architect'}),


  };

  // ---------- 角色 ----------
  // fx：基础属性偏移；lock：解锁说明（故事关卡 id）
  const CHARS = [
    { id: 'lingfeng', look: 0, title: '追风少年', skill: 'yuyue', passive: 'yihan', acts: ['yuyue', 'tafeng', 'fengkou'], fx: {}, lock: '4-3',
      bio: '15 岁，周六课最小的学生。膝盖贴满创可贴，什么球都扑。南岸画像说他“低价值”，他却一次次从脚印上爬起来：扑空了，也算一步。' },
    { id: 'canglan', look: 1, title: '潮汐守望者', skill: 'chaolai', passive: 'dishui', acts: ['chaolai', 'tongyin', 'huichao'], fx: { regen: 0.08, stamCost: -0.05, control: 0.04, power: -0.03 }, lock: '4-2',
      bio: '22 岁，鹅湾渡口的撑船人，田楚当年的混双搭档。四年没问出口的告别，和一只密封保存的决赛旧球，被她一起带在身边。' },
    { id: 'xiaohong', look: 'xiaohong', title: '三十七页计划', skill: 'fanshe', passive: 'biaochi', acts: ['fanshe', 'zipao', 'pingyi'], fx: { power: 0.1, jump: 0.03, control: -0.05, stamCost: 0.04 }, lock: '2-3',
      bio: '18 岁的男生，丁丁高中三年的同桌，理科第一。侧分黑发、方框眼镜和红色球衣，随身带着计划板。喜欢把角度都算好，也喜欢星星。37 页的计划书里，有一页始终不知道怎么写。' },
    { id: 'ranran', look: 'ranran', title: '甜心网前手', skill: 'tangqiu', passive: 'hudie', acts: ['tangqiu', 'hongxian', 'jiewang'], fx: { touch: 0.12, control: 0.05, power: -0.07, stamCost: 0.03 }, lock: '2-2',
      bio: '18 岁，在鹅湾夜市做蝴蝶结发饰。网前手感极好，说话直接，爱笑。她的球、她的去向和她喜欢的人，都要由她自己选择。' },
    { id: 'ruibao', look: 'ruibao', title: '移动城墙', skill: 'diban', passive: 'zheteng', acts: ['diban', 'huiguo', 'baozi'], fx: { reach: 0.08, defense: 0.1, move: -0.06, regen: 0.06 }, lock: '1-2',
      bio: '18 岁，王记包子铺的儿子，丁丁从小的兄弟。嗓门比蒸笼汽还响，最爱说“挺好的”。他心里的两面墙，藏着一张没交的志愿确认单。' },
    { id: 'xingxing', look: 'xingxing', title: '追光的星星', skill: 'yueliang', passive: 'yekong', acts: ['yueliang', 'xingmen', 'zhongli'], fx: { touch: 0.08, move: 0.05, accel: 0.04, power: -0.04 }, lock: '2-4',
      bio: '18 岁，天文爱好者，冉冉最好的朋友。考去了两千三百公里外的高原，怕让别人等。她的计划只有一行：如果下雨，就算了，直接说。' },
    { id: 'dingding', look: 'dingding', title: '听球机的制造者', skill: 'shensuo', passive: 'jixie', acts: ['shensuo', 'xuanpai', 'youyou'], fx: { move: 0.08, accel: 0.1, power: -0.08, handling: -0.05 }, lock: '0-4',
      bio: '18 岁，丁记穿线铺的儿子。四年没打球，却修好了和师兄小时候画过的听球机。他什么都想够到、修好，只差一句不再等以后的话。' },
    { id: 'houzi', look: 'houzi', title: '乐天猿人', skill: 'jindou', passive: 'liansha', acts: ['jindou', 'dangteng', 'haomao'], fx: { handling: -0.1, defense: 0.1, reach: 0.06, touch: 0.04, power: 0.04, move: -0.03, jump: -0.06, stamCost: 0.03 }, lock: '1-3',
      bio: '18 岁，丁丁的 Dota2 搭档。飞鹅网吧二楼的主播，常驻观众七个。口头禅“问题不大”，全剧最没有秘密的人，只是怕大家都走了。' },
    { id: 'lu', look: 'lu', title: '气氛担当', skill: 'fuzhi', passive: 'rizhi', acts: ['fuzhi', 'jieli', 'zangshu'], fx: { power: 0.06, reach: 0.06, regen: 0.04, move: -0.07, jump: -0.05 }, lock: '5-2',
      bio: '20 岁，南岸暑期实习生，鹅湾杯胜率模型的作者。格子衫、眼镜和冷笑话。预测被打破时，嘴上说不可能，心里却在笑。' },
    { id: 'laochen', look: 'laochen', title: '表格里的温度', skill: 'yati', passive: 'qiandao', acts: ['yati', 'yueqiu', 'shuangji'], fx: { move: 0.06, jump: 0.06, control: 0.08, stamCost: -0.06, power: -0.1, defense: -0.04 }, lock: '5-3',
      bio: '20 岁，南岸暑期实习生，负责给旧球贴标签、填签到表。看到十五岁的凌风被写成“低价值”，他决定不再只替别人记分。' },
    { id: 'guoge', look: 'guoge', title: '健身房投资人', skill: 'ganggan', passive: 'jihui', acts: ['ganggan', 'jiepan', 'qiquan'], fx: { power: 0.09, jump: 0.04, stamCost: 0.14, regen: -0.08, control: -0.08, move: -0.03 }, lock: '6-2',
      bio: '31 岁，“果然健身”老板，鹅湾杯本地赞助人。竞猜的单位是王记包子。哪边要赢就站哪边，直到这一次，押了小概率。' },
    { id: 'tianchu', look: 'tianchu', title: '镜花水月', skill: 'jingxiang', passive: 'canying', acts: ['jingxiang', 'meida', 'shuizhong'], fx: { power: 0.04, control: 0.09, jump: 0.06, touch: 0.07, move: 0.04, accel: 0.06 }, lock: '9-5',
      bio: '29 岁，戴眼镜的青年教练，丁丁的师兄，南岸青训总监兼首席读羽师。短黑发、深蓝运动外套，神情沉静。替师弟扛了一次断线，恨了四年，也累了四年。他从不撒谎，只是不说全部。' },
    { id: 'zhu', look: 'zhu', title: '周六课的守望者', skill: 'jiezou', passive: 'kandong', acts: ['jiezou', 'tingyixia', 'biaozhi'], fx: { control: 0.1, touch: 0.06, defense: 0.05, move: -0.08, jump: -0.08, regen: -0.04 }, lock: '3-2',
      bio: '60 岁，教物理三十年，周六免费课也开了三十年。1996 年省赛冠军。擦网得分总举手道歉，唯独自己的最后一球，他一直没敢看。' },
    {"id": "bobo", "look": "bobo", "title": "古生物研究学者", "skill": "jibei", "passive": "shihua", "acts": ["jibei", "yimo", "weichui"], "lock": "1-4", "fx": {"jump": 0.04, "reach": 0.03, "move": -0.04}, "bio": "随身带着野外笔记与化石刷。他相信羽毛的故事远早于飞翔，用骨骼、翼膜和地层重新理解每一次起跳。"},
    {"id": "miaomiao", "look": "miaomiao", "title": "踏风流转的双燕", "skill": "dianbu", "passive": "dingzhou", "acts": ["dianbu", "bianpai", "jieli_jump"], "lock": "8-2", "fx": {"control": 0.06, "defense": 0.05, "power": 0.02, "move": 0.03, "accel": 0.06}, "bio": "鹅场长大的南岸王牌。六年训练化成空地折返与腾身转体，青金双燕掠过球网。真正的自由，是在最短的窗口里，亲手接住下一拍。"},
    {"id": "mage", "look": "mage", "title": "都市牛马", "skill": "tongqin", "passive": "gongxiu", "acts": ["tongqin", "gongwei", "jiaban"], "lock": "5-4", "fx": {"regen": 0.07, "accel": 0.05, "power": 0.02, "control": 0.03}, "bio": "挎着电脑包赶最后一班地铁的球友。白天处理工单，晚上处理来球。周报折成纸飞机，压力在拍上当场退回。"},
    {"id": "nan", "look": "nan", "title": "回羽剪辑师", "skill": "sanbu", "passive": "lvyue", "acts": ["sanbu", "yipai", "jingmo"], "lock": "11-1", "fx": {"control": 0.07, "touch": 0.04, "move": -0.05, "jump": -0.03}, "bio": "南振，南岸体育创始人。看过太多人的意图之后，他学着把慢镜、留影和快进交还给球场，让每个人亲手接住自己的下一拍。"},
    {id:'zhuzhu',look:'zhuzhu',title:'墨韵御姐',skill:'feibai',passive:'moyun',acts:['feibai','liubai','luokuan'],fx:{control:.09,touch:.08,power:-.06,move:.02},bio:'28 岁，艺术策展人与书法爱好者。黑色吊带短裙、黑丝与一枚金色发簪，气场从容而明艳。爱看展，也爱临帖；她说挥拍如运笔，留白要有分寸，落款要有态度。'},
    {id:'sun',look:'sun',title:'篮板节奏王',skill:'ouzhou',passive:'qiuyou',acts:['ouzhou','gongdan','kongjie'],fx:{reach:.08,power:.09,jump:.08,move:-.01,control:.02},bio:'30 岁，笑起来很亲切的小胖子，篮球场上的灵活内线。深研 OA 流程引擎，从会签、回退到并发节点都讲得明白；和工程师一起排障、加班，也一起约球。把每一次配合都当作最顺畅的流程。'},
    {id:'dong',look:'dong',title:'球场架构师',skill:'lingxin',passive:'guance',acts:['lingxin','kuorong','rongzai'],fx:{defense:.10,control:.07,regen:.04,power:-.05,move:-.03},bio:'52 岁，资深系统架构师。头顶稀疏、两鬓花白，戴细框眼镜；在球场上总能把危机接成反击。让对手背上负载，再把高远球送进云雾，关键时刻按下熔断。'},
    {id:'pupil',look:'pupil',title:'课间规则发明家',skill:'dixia',passive:'kejian',acts:['dixia','chuanmen','huanzuo'],fx:{power:-.18,reach:-.06,jump:-.08,move:.08,accel:.14,touch:.06},bio:'九岁，背着大书包来球馆等放学的捣蛋鬼。扣杀没什么力气，鬼点子却用不完：球网下面也能过，去对面也能打，粉笔一画还能给大人换座位。“老师没说这样不行！”'},
    {id:'linyu',look:'linyu',title:'球场研讨员',skill:'tianan',passive:'jiyao',acts:['tianan','jiaoyan','fanlun'],fx:{control:.07,handling:-.03,power:-.04},bio:'做金融研究的霖余，最爱笑着问一句：“换个角度呢？”他把研讨笔记折成巡台纸车，让武生搭车截高，自己守住下一拍。'},
    {id:'muqiu',look:'muqiu',title:'球场物候观察员',skill:'luchao',passive:'wuhou',acts:['luchao','qianhua','xingyin'],fx:{touch:.08,regen:.05,power:-.07},bio:'沐秋总说花也能当双打搭档。她用三次挥拍配种，把一朵会咬人的花拍过球网。'},
    {id:'xiaoguan',look:'xiaoguan',title:'球馆写生人',skill:'nuoxiang',passive:'suxieben',acts:['nuoxiang','jiebi','gaifeng'],fx:{control:.08,touch:.05,power:-.05},bio:'28 岁的水粉画家。小管戴着圆眼镜，背上画箱就去球馆写生。他画的是对手后撤的那一步、起跳的那个瞬间。等这一幕再现，他只改一笔。'},
  ];
  const CHAR_BY = Object.create(null);
  for (const c of CHARS) CHAR_BY[c.id] = c;
  YY.CHARS = CHARS;
  YY.char = (id) => CHAR_BY[id] || (Object.prototype.hasOwnProperty.call(YY.STORY_NPCS || {}, id) ? YY.STORY_NPCS[id] : null) || CHARS[0];
  /** 角色的技能组：被动 + 选中的 2 个主动（pick 不合法时用前两个） */
  YY.skillSet = function (id, pick) {
    const c = YY.char(id), acts = c.acts || [c.skill];
    if(id==='xiaoguan'&&Array.isArray(pick))pick=pick.map(k=>({tiaose:'nuoxiang',huajia:'jiebi',tuobi:'gaifeng'})[k]||k);
    // Old saves and unspecified lineups receive the usual defaults. Only an
    // explicit null means that the player deliberately removed this slot.
    if (Array.isArray(pick) && pick.length === 2 && pick.includes(null) &&
        pick.every(k => k === null || acts.includes(k))) {
      return {passive:c.passive || null, act:pick.slice()};
    }
    const ok = Array.isArray(pick) ? [...new Set(pick.filter(k => acts.includes(k)))] : [];
    for (const k of acts) if (ok.length < 2 && !ok.includes(k)) ok.push(k);
    return {passive:c.passive || null, act:ok.slice(0, 2)};
  };
  YY.kitNames = (kit,short=false) => kit.map(id => id ? (short ? SKILLS[id]?.short : SKILLS[id]?.name) : null).filter(Boolean).join(' / ') || '未装配主动技能';
  /** 某个主动技能属于哪个角色 */
  YY.skillOwner = (sk) => CHARS.find((c) => (c.acts || []).includes(sk) || c.passive === sk) || null;
  /** 角色外观对象 */
  YY.lookOf = function (id) {
    const c = YY.char(id);
    return c.portrait || (typeof c.look === 'number' ? YY.LOOKS[c.look] : NEW_LOOKS[c.look]);
  };
  YY.charName = (id) => YY.lookOf(id).name;
  YY.NARRATOR = { id: 'narrator', name: '旁白', color: '#e9ddbd' };

  // ---------- 装备 ----------
  const GEAR = {
    racket: [
      { id: 'r_basic', name: '青训均衡拍', spec: '4U · 均衡 · 中杆适中', fx: {}, style: '标准',
        desc: '社团公用拍。平衡点在中间，进攻防守都不偏科——各项数值都以它为基准。' },
      { id: 'r_flex', name: '柔风·初晴', style: '容错型', spec: '轻量 · 均衡 · 中杆偏软', fx: { reach: 0.08, control: 0.05, power: -0.06 }, lock: '0-3',
        trait: { k: 'steady', name: '稳稳接住', v: 0.2, desc: '成功碰到球时，因击球过早或过晚造成的质量损失减少 20%。' },
        cost: '直接终结能力较弱：力量 −6%。', fits: ['lingfeng', 'canglan'],
        desc: '奶白色圆润拍框、薄荷绿中杆，拍框下沿绘着一片展开的羽毛。适合学习击球时机，也适合把回合打长。' },
      { id: 'r_heavy', name: '雷霆·赤脊', style: '后场强攻', spec: '头重 · 中杆硬', fx: { power: 0.10, handling: 0.06, touch: -0.05 }, lock: '3-1',
        trait: { k: 'press', name: '压后再杀', v: 0.06, desc: '高远球被对手在后场接到后，下一次回球若为跳杀，出球速度额外 +6%；改打其他球路则消耗这次机会。' },
        cost: '挥拍耗时 +6%，被贴身快球追打时较难转拍；网前控制 −5%。', fits: ['xiaohong', 'guoge', 'houzi'],
        desc: '哑光黑拍框配熔岩红内沿，中杆有一道贯穿到握把的红色脊线。“高远压底线—等短球—跳杀”的进攻顺序。' },
      { id: 'r_light', name: '疾风·切羽', style: '快速衔接', spec: '头轻 · 中杆适中 · 薄刃拍框', fx: { handling: -0.10, defense: 0.05, power: -0.08 }, lock: '3-1',
        trait: { k: 'quick', name: '接杀快收', v: 0.12, desc: '亲手接住对手扣杀并成功过网后，本次剩余收拍时间缩短 12%，方便立即回位。' },
        cost: '后场一拍制胜能力偏弱：力量 −8%。', fits: ['dingding', 'lingfeng', 'tianchu', 'guoge'],
        desc: '银白色薄刃拍框，青蓝色细线沿外缘延伸。挥拍留下短而利落的青色弧线，连续操作轻快。' },
      { id: 'r_silk', name: '绣羽·细雨', style: '网前控制', spec: '均衡 · 反馈细腻 · 方圆拍框', fx: { touch: 0.10, control: 0.06, power: -0.08 }, lock: '2-2',
        trait: { k: 'needle', name: '细针落点', v: 0.2, desc: '在网前用甜区完成搓球或轻放时，落点随机误差额外减少 20%。' },
        cost: '力量 −8%：被压到底线后，需要更主动地寻找回位机会。', fits: ['ranran', 'xingxing', 'zhu'],
        desc: '珍珠白方圆拍框，淡粉色包边，两侧点缀细小花瓣纹。触球时溅起一点短促细碎的粉白光。' },
      { id: 'r_tide', name: '潮汐·长歌', style: '持续拉吊', spec: '均衡 · 击球稳定', fx: { defense: 0.08, control: 0.05, power: -0.07 }, lock: '1-5',
        trait: { k: 'tide', name: '长回合呼吸', v: 3, desc: '同一回合内，每完成 3 次亲手回球并成功过网，恢复 3 点体力；每回合最多恢复 9 点。' },
        cost: '爆发收益较低：力量 −7%。', fits: ['canglan', 'ruibao', 'zhu', 'guoge'],
        desc: '深海蓝拍框，内圈浅青色波纹，中杆由蓝渐变为银白。适合耐心调动、拉长回合。' },
      { id: 'r_prism', name: '棱镜·定点', style: '精准击球', spec: '微头重 · 中杆偏硬 · 六棱拍框', fx: { control: 0.08, power: 0.05, reach: -0.08 }, lock: '4-2',
        trait: { k: 'precise', name: '精确解', v: 0.25, desc: '同时满足甜区命中和最佳击球时机时，本拍落点随机误差额外减少 25%。' },
        cost: '甜区 −8%：被调动到极限位置时会放大失误风险。', fits: ['xiaohong', 'laochen', 'zhu'],
        desc: '石墨灰六棱切面拍框，荧光橙刻度分布在四角，白色中杆带细网格纹。准确命中时闪现一个极小的十字光点。' },
      { id: 'r_star', name: '星轨·变奏', style: '球路变化', spec: '均衡 · 中杆适中', fx: { control: 0.05, touch: 0.04, power: -0.05 }, lock: '9-1',
        trait: { k: 'third', name: '第三种答案', v: 0.2, desc: '回球分为高远／挑球、吊球／网前球、平抽／扣杀三类。本拍与前两次回球分属三个不同类别时，落点误差减少 20%。' },
        cost: '反复使用同一种球路时收益较少；力量 −5%。', fits: ['xingxing', 'tianchu', 'laochen'],
        desc: '深紫色拍框嵌着金色星点，银色中杆饰有三条长短不一的轨道线。连续变换深浅与速度时，三颗星依次点亮。' },
      { id: 'r_shield', name: '磐盾·折返', style: '防守反击', spec: '拍面稳定 · 略厚重 · 宽肩拍框', fx: { defense: 0.10, reach: 0.05, power: -0.06, handling: 0.04 }, lock: '6-2',
        trait: { k: 'counter', name: '借势反抽', v: 0.08, desc: '站稳后以甜区接住对手扣杀，并选择平抽回击时，该次反抽球速额外 +8%。' },
        cost: '主动进攻和连续抢网相对吃力：力量 −6%、挥拍耗时 +4%。', fits: ['ruibao', 'lu', 'canglan'],
        desc: '枪灰色宽肩拍框，深绿色内沿，两侧有盾形护片纹。擅长把对手的强攻转成反击机会。' },
    ],
    string: [
      { id: 's_dur', name: '耐打线', spec: '0.70 mm · 单芯尼龙', fx: { control: 0.02, power: -0.02 },
        desc: '线径粗、最耐打，适合天天练球的新手。弹性一般，击球声偏闷。' },
      { id: 's_ctrl', name: '控球线', spec: '0.68 mm · 磨砂涂层', fx: { touch: 0.06, control: 0.04, power: -0.02 }, lock: '3-3',
        desc: '表面涂层增加“咬球”时间，网前搓放、劈吊更好控制落点。' },
      { id: 's_crisp', name: '清脆线', spec: '0.62 mm · 多股编织', fx: { power: 0.04, touch: 0.02, reach: -0.02 }, lock: '3-2',
        desc: '超细线径，击球声“砰砰”清脆，弹性好；缺点是很容易断，甜区也略窄。' },
      { id: 's_rep', name: '高弹线', spec: '0.66 mm · 高弹复合芯', fx: { power: 0.06, control: -0.02 }, lock: '6-3',
        desc: '弹性好、回弹快，同样的挥速能把球打得更快更远，适合进攻型打法。' },
    ],
    shoe: [
      { id: 'sh_basic', name: '入门训练鞋', spec: '生胶底 · 低帮', fx: {}, style: '标准',
        desc: '专业羽毛球鞋的基础款：生胶鞋底在木地板上抓地好，低帮方便脚踝灵活转动。各项数值以它为基准。' },
      { id: 'sh_run', name: '你的旧跑鞋', style: '不适合球场', spec: '厚泡棉 · 高鞋跟', fx: { move: 0.02, accel: -0.12, lunge: 0.3, land: 0.2 },
        cost: '侧向支撑弱：急停变向容易打滑。',
        desc: '跑鞋为直线前进设计：鞋底厚而软、侧向支撑弱。在球场急停变向容易打滑甚至崴脚——试试就知道了。' },
      { id: 'sh_light', name: '羽翼·流步', style: '全场移动', spec: '轻薄鞋面 · 生胶前掌', fx: { move: 0.06, accel: 0.06, land: 0.10 }, lock: '1-2',
        trait: { k: 'home', name: '归位第一步', v: 0.10, t: 0.35, cd: 3, desc: '亲手回球后，首次朝己方半场中心移动时，前 0.35 秒启动能力额外 +10%（冷却 3 秒）。' },
        cost: '落地恢复耗时 +10%：连续跳杀后的衔接较弱。', fits: ['lingfeng', 'dingding', 'xingxing', 'ruibao', 'lu'],
        desc: '象牙白轻薄鞋面，青色羽翼状侧片，浅蓝生胶前掌。跑动时鞋跟只留下一道很短的浅青光痕。' },
      { id: 'sh_stable', name: '磐石·定轴', style: '急停转向', spec: '宽底盘 · 侧向支撑片 · 人字纹底', fx: { accel: 0.08, lunge: -0.18, move: -0.04 }, lock: '3-2',
        trait: { k: 'pivot', name: '刹停转身', v: 0.15, t: 0.2, cd: 1.5, desc: '持续跑动至少 0.3 秒后反向移动，反向启动能力在 0.2 秒内额外 +15%（冷却 1.5 秒）。' },
        cost: '最高移动速度 −4%：长距离追球稍慢。', fits: ['tianchu', 'ruibao', 'zhu'],
        desc: '深灰鞋面配橙黄色侧向支撑片，宽底盘深色人字纹鞋底，鞋跟一个清晰的六边形稳定标记。应对假动作和前后调动。' },
      { id: 'sh_cushion', name: '云垫·回弹', style: '跳杀衔接', spec: '分层中底 · 云朵后跟 · 弹簧纹前掌', fx: { land: -0.20, jump: 0.04, move: -0.03 }, lock: '6-3',
        trait: { k: 'rebound', name: '落地再起', v: 0.15, t: 2, cd: 6, desc: '普通起跳落地后 2 秒内再次起跳，该次起跳体力消耗减少 15%（冷却 6 秒）。' },
        cost: '移动速度 −3%：平地追逐能力一般。', fits: ['xiaohong', 'guoge', 'houzi', 'lingfeng'],
        desc: '白色鞋面搭配淡紫色分层中底，后跟是云朵轮廓，前掌鞋底有弹簧状弧线纹。跳杀后继续压迫。' },
      { id: 'sh_butterfly', name: '蝶步·探网', style: '上网回收', spec: '低帮 · 前掌支撑片 · 上扬鞋头', fx: { accel: 0.06, lunge: -0.20, jump: -0.05 }, lock: '2-4',
        trait: { k: 'retreat', name: '探身即回', v: 0.15, t: 0.3, cd: 3, desc: '在己方前场亲手回球并成功过网后，首次后撤的前 0.3 秒启动能力额外 +15%（冷却 3 秒）。' },
        cost: '弹跳 −5%：高点强攻能力稍弱。', fits: ['ranran', 'xingxing', 'zhu'],
        desc: '白色低帮鞋面，浅粉蝶翼侧纹，薄荷色前掌支撑片，鞋头微微上扬。上网搓放后迅速撤回。' },
      { id: 'sh_cruise', name: '巡航·悠行', style: '体能管理', spec: '厚实鞋面 · 稳定中底', fx: { regen: 0.10, land: -0.10, move: -0.04 }, lock: '3-5',
        trait: { k: 'calm', name: '稳住呼吸', v: 0.15, t: 3, desc: '回合进行中连续 3 秒没有起跳或扣杀，体力恢复速度额外 +15%；再次起跳或扣杀后结束。' },
        cost: '移动速度 −4%：短时间连续爆发的收益有限。', fits: ['canglan', 'zhu', 'ruibao', 'guoge'],
        desc: '米白色厚实鞋面，海盐蓝鞋带与后跟，侧面绘有连续起伏的路线纹。视觉稳重，不做夸张发光。' },
      { id: 'sh_moon', name: '逐月·后撤', style: '后场覆盖', spec: '前后分区底 · 箭形支撑片 · 月牙后跟', fx: { move: 0.04, lunge: -0.08, jump: -0.04 }, lock: '4-3',
        trait: { k: 'moon', name: '退半步看全场', v: 0.15, t: 0.35, w: 0.6, desc: '对手亲手击球后 0.6 秒内，首次向己方底线后撤时，前 0.35 秒启动能力额外 +15%（对手每次回球最多一次）。' },
        cost: '弹跳 −4%：抢高点扣杀略逊。', fits: ['lu', 'laochen', 'xingxing', 'ranran'],
        desc: '藏蓝色鞋面，银色月牙后跟，外侧支撑片是向后延伸的箭形。提前退到球后方组织回球。' },
    ],
  };
  YY.GEAR = GEAR;
  const GEAR_BY = Object.create(null);
  for (const k in GEAR) for (const g of GEAR[k]) { g.cat = k; GEAR_BY[g.id] = g; }
  YY.gear = (id) => GEAR_BY[id];
  YY.GEAR_CATS = { racket: '球拍', string: '球线', tension: '磅数', shoe: '球鞋' };
  /** 每位角色的默认推荐组合（球拍 + 球鞋 + 打法）；玩家可以随时自由更换 */
  YY.GEAR_RECOMMEND = {
    xiaoguan:['r_silk','sh_light','先写生留下参照，再用挪像控位或走到己方影点借招。'],
    linyu:['r_prism','sh_stable','先看回球习惯，在预计接球处画步点，再滑过去抢高点。'],muqiu:['r_silk','sh_light','留意三拍图谱，借成熟的风箱竹挑起大嘴花，再用抽杀键送过网。'],
    pupil:['r_basic','sh_light','网底球读站位弹起，串门抢拍，换座位逼出空当；不同招式接续回复'],
    zhuzhu: ['r_silk','sh_moon','回眸真假球，藏羽错节奏，险线争边角'],
    sun: ['r_heavy','sh_basic','突破接球蓄热手，篮板续攻接压哨'],
    dong: ['r_shield','sh_run','过载消耗体能，迷雾藏高球，熔断接重球反压'],
    bobo: ['r_star','sh_cushion','高台建立高点阵地，猎航主动追球接骨尾俯冲'],
    miaomiao: ['r_prism','sh_stable','空地折返积旋，转体俯冲抢拍；精准流转换来快收与滑步追击'],
    mage: ['r_shield','sh_stable','接球当拍借力，纸镖穿场，滑翔长短调动'],
    nan: ['r_silk','sh_moon','慢镜寻找新击球高度，复映球路后快进出手'],
    lingfeng: ['r_light', 'sh_light', '快速救球、回位，再寻找空中进攻机会'],
    canglan: ['r_tide', 'sh_cruise', '拉长回合，配合水滴恢复持续调动'],
    xiaohong: ['r_heavy', 'sh_cushion', '连板加速，沿顶点折向，借棱镜打出彩虹球'],
    ranran: ['r_silk', 'sh_butterfly', '穿花抢网接细搓，蝶域贴网压短或越顶挑长'],
    ruibao: ['r_shield', 'sh_light', '保留防守优势，补足移动短板'],
    xingxing: ['r_star', 'sh_moon', '连续变化球路，稳定完成回球积累星点'],
    dingding: ['r_light', 'sh_light', '装置收回后迅速接上普通回球与跑位'],
    houzi: ['r_heavy', 'sh_cushion', '藤弓守住一侧，驾云回球后再追下一拍'],
    lu: ['r_shield', 'sh_moon', '提前站位防守，抓接杀反抽机会'],
    laochen: ['r_prism', 'sh_moon', '根据预判到位，以准确落点调动对手'],
    guoge: ['r_heavy', 'sh_cruise', '保留爆发，通过拉吊间隙恢复体力'],
    tianchu: ['r_star', 'sh_stable', '球路变化结合急停转向，形成连续迷惑'],
    zhu: ['r_silk', 'sh_butterfly', '控制前场节奏，用落点弥补运动能力'],
  };
  /** 角色的推荐搭配（球线、磅数用标准值） */
  YY.recommendedGear = function (id) {
    const r = YY.GEAR_RECOMMEND[id];
    return r ? { racket: r[0], string: 's_dur', tension: 24, shoe: r[1] } : { racket: 'r_basic', string: 's_dur', tension: 24, shoe: 'sh_basic' };
  };
  /** 击球 / 移动特性：球拍、球鞋的 trait.k → 器械 id（比赛逻辑按特性判断） */
  YY.gearTrait = (id) => (GEAR_BY[id] && GEAR_BY[id].trait) || null;

  // 磅数：低磅弹性大、甜区大但控制差；高磅控制准、甜区小、更吃力量
  YY.TENSION = { min: 20, max: 30, def: 24 };
  YY.tensionFx = function (lbs) {
    const t = (lbs - 24) / 6;
    return { control: 0.07 * t, touch: 0.05 * t, reach: -0.07 * t, power: -0.03 * t, stamCost: 0.06 * Math.max(0, t) };
  };
  YY.tensionNote = function (lbs) {
    if (lbs <= 22) return '低磅：弹性大、甜区大、省力，但落点不够准。适合力量较小的初学者。';
    if (lbs <= 25) return '中磅：弹性与控制平衡，大多数业余球友的选择。';
    if (lbs <= 27) return '中高磅：控球更精准、手感更“脆”，需要更快的挥速和正确发力。';
    return '高磅：极致控制，甜区小、对发力要求很高，也更容易断线、伤拍。专业选手常用。';
  };

  // ---------- 属性汇总 ----------
  const KEYS = ['move', 'accel', 'jump', 'power', 'control', 'touch', 'reach', 'defense', 'stamCost', 'regen', 'handling', 'land', 'lunge'];
  function addFx(st, fx) { if (fx) for (const k in fx) st[k] = (st[k] || 0) + fx[k]; }
  /** 角色 + 装备 → 属性倍率 */
  YY.buildStats = function (sel) {
    const d = {};
    for (const k of KEYS) d[k] = 0;
    if (sel.char) addFx(d, YY.char(sel.char).fx); // 不带角色时只算器械（好友对决：角色基础能力相同）
    for (const id of [sel.racket, sel.string, sel.shoe]) { const g = GEAR_BY[id]; if (g) addFx(d, g.fx); }
    addFx(d, YY.tensionFx(sel.tension || YY.TENSION.def));
    const st = {};
    for (const k of KEYS) st[k] = Math.max(0.4, 1 + d[k]);
    return st;
  };
  /** 一套器械搭配：球拍 + 球线 + 磅数 + 球鞋 */
  YY.GEAR_DEFAULT = { racket: 'r_basic', string: 's_dur', tension: 24, shoe: 'sh_basic' };
  /** 校验外部传入的器械搭配（存档、联机消息），非法项回落到入门款 */
  YY.cleanGear = function (g) {
    const out = Object.assign({}, YY.GEAR_DEFAULT);
    if (!g || typeof g !== 'object') return out;
    for (const cat of ['racket', 'string', 'shoe']) { const it = typeof g[cat] === 'string' && GEAR_BY[g[cat]]; if (it && it.cat === cat) out[cat] = it.id; }
    const t = Number(g.tension);
    if (Number.isFinite(t)) out.tension = Math.max(YY.TENSION.min, Math.min(YY.TENSION.max, Math.round(t)));
    return out;
  };
  /** 只看器械（不含角色加成）的属性 */
  YY.gearStats = (g) => YY.buildStats(YY.cleanGear(g));
  // 传统好友对战保留器械平衡；小学生的低力量/短够球是该角色规则的一部分。
  YY.duelStats = (id,g) => ['pupil','linyu','muqiu','xiaoguan'].includes(id) ? YY.buildStats({char:id,...(g?YY.cleanGear(g):{})}) : g?YY.gearStats(g):null;
  /** 界面展示的 8 项能力（100 = 标准） */
  YY.STAT_VIEW = [
    ['速度', (s) => (s.move + s.accel) / 2],
    ['力量', (s) => s.power],
    ['控制', (s) => s.control],
    ['网前', (s) => s.touch],
    ['防守', (s) => (s.reach + s.defense) / 2],
    ['弹跳', (s) => s.jump],
    ['体能', (s) => (2 - s.stamCost + s.regen) / 2],
    ['挥速', (s) => 2 - s.handling],
    ['稳定', (s) => (2 - s.land * 0.5 - s.lunge * 0.5)],
  ];
  YY.fxTags = function (fx) {
    const names = { move: '移动', accel: '启动', jump: '弹跳', power: '力量', control: '控制', touch: '网前', reach: '甜区', defense: '防守', stamCost: '体力消耗', regen: '体力恢复', handling: '挥拍耗时', land: '落地硬直', lunge: '跑动击球变形' };
    const lowerBetter = { stamCost: 1, handling: 1, land: 1, lunge: 1 };
    const out = [];
    for (const k in fx || {}) {
      const v = fx[k];
      if (Math.abs(v) < 0.005) continue;
      const good = lowerBetter[k] ? v < 0 : v > 0;
      out.push({ text: names[k] + (v > 0 ? ' +' : ' ') + Math.round(v * 100) + '%', good });
    }
    return out;
  };

  // ---------- 存档 ----------
  const originalKey = 'yuyue.sixteen.profile';
  const classic = G.document?.documentElement.dataset.edition === 'classic';
  const KEY = classic ? 'yuyue.classic.sixteen.profile' : originalKey;
  // v1 → v2：故事扩写后插入了新章节，旧关卡编号顺延
  const STAGE_V2 = { 2: 3, 3: 5, 4: 6, 5: 7 };
  YY.migrateStageId = (id) => id.replace(/^(\d+)-/, (m, c) => (STAGE_V2[c] || c) + '-');
  // Personal battle ledger: bounded history plus lifetime totals; travels with cloud saves.
  const count = n => Number.isSafeInteger(n) && n >= 0 ? Math.min(n, 999999999) : 0;
  const battleText = (s,n=40) => typeof s==='string'?s.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,n):'';
  const battleStamp = n => Number.isSafeInteger(n)&&n>0&&n<=8640000000000000?n:0;
  YY.battleTime = at => {
    if(!battleStamp(at))return '时间未记录';
    const d=new Date(at),z=n=>String(n).padStart(2,'0');
    return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
  };
  YY.battleDuration = seconds => `${Math.floor(count(seconds)/60)}分${String(count(seconds)%60).padStart(2,'0')}秒`;
  YY.battleMode = r => ({matchmaking:'在线匹配',friend:'好友对战',ai:'AI 对战',local:'同屏对战'}[r.kind||r.mode]||'联机对战');
  // Capture the identities and lineup used in this game, independent of later menu choices.
  YY.battleRecord = (m,o={}) => {
    const me=o.me===1?1:0,peer=1-me,mode=o.mode||'ai',identity=o.identities?.[peer]||m.identities?.[peer];
    const charAt=i=>o.chars?.[i]||m.battleMeta?.chars?.[i]||YY.CHARS.find(c=>YY.lookOf(c.id).name===m.looks?.[i]?.name)?.id;
    const info=o.info||{},endedAt=info.endedAt||o.at||Date.now(),seconds=Number.isSafeInteger(info.seconds)?info.seconds:count(o.seconds);
    return {char:charAt(me)||o.char||YY.Profile.sel.char,opponent:identity?.nickname||o.opponent||m.names?.[peer]||'对手',opponentId:identity?.id||'',opponentChar:charAt(peer)||'',
      opponentAvatar:identity?.avatarUrl||'',mode,kind:info.kind||o.kind||mode,court:m.courtMode||'2d',won:m.winner===me,score:[m.score[me],m.score[peer]],at:endedAt,
      startedAt:info.startedAt||o.startedAt||endedAt-seconds*1000,endedAt,seconds,target:m.opt?.target||o.target,venue:info.venue||o.venue||'',level:m.battleMeta?.level||o.level||'',endReason:o.endReason||'',
      perfect:m.stats?.[me]?.perfect||0,hits:m.stats?.[me]?.hits||0,longest:m.longest||0};
  };
  function cleanBattles(raw) {
    const out={total:0,wins:0,seconds:0,characters:{},history:[]};
    for(const id of Object.keys(CHAR_BY)){const v=raw?.characters?.[id];if(v){const total=count(v.total);out.characters[id]={total,wins:Math.min(total,count(v.wins))};}}
    out.total=Object.values(out.characters).reduce((n,v)=>n+v.total,0);
    out.wins=Object.values(out.characters).reduce((n,v)=>n+v.wins,0);out.seconds=count(raw?.seconds);
    for(const r of (Array.isArray(raw?.history)?raw.history:[]).slice(0,80)){
      if(!r||!CHAR_BY[r.char]||!['ai','online','local'].includes(r.mode)||typeof r.won!=='boolean'||!Array.isArray(r.score)||r.score.length!==2||!r.score.every(n=>Number.isInteger(n)&&n>=0&&n<=999))continue;
      out.history.push({char:r.char,opponent:battleText(r.opponent)||'对手',opponentId:battleText(r.opponentId,48),opponentChar:CHAR_BY[r.opponentChar]?r.opponentChar:'',
        opponentAvatar:typeof r.opponentAvatar==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:qlogo\.cn|qpic\.cn)\//i.test(r.opponentAvatar)?r.opponentAvatar.slice(0,256):'',
        mode:r.mode,kind:['matchmaking','friend','ai','local','online'].includes(r.kind)?r.kind:r.mode,court:r.court==='3d'?'3d':'2d',won:r.won,score:r.score.slice(),at:battleStamp(r.at),
        startedAt:battleStamp(r.startedAt),endedAt:battleStamp(r.endedAt)||battleStamp(r.at),seconds:count(r.seconds),target:[7,15,21].includes(r.target)?r.target:0,venue:YY.MATCH_VENUES.includes(r.venue)?r.venue:'',
        level:r.mode==='ai'&&['easy','normal','hard','nightmare'].includes(r.level)?r.level:'',endReason:battleText(r.endReason,64),perfect:count(r.perfect),hits:count(r.hits),longest:count(r.longest)});
    }return out;
  }
  const DEFAULT = () => ({
    v: 6,
    battles: cleanBattles(null),
    chars: ['dingding', 'zhuzhu', 'sun', 'dong', 'pupil','linyu','muqiu','xiaoguan'],
    gear: ['r_basic', 's_dur', 'sh_basic', 'sh_run'],
    cards: [],
    feats: [],
    stages: {},
    seen: {},
    campaign: { revision: 'sixteen-v3', choices: {}, clues: [], best: {}, checkpoint: null, difficulty: 'story', challengeStages: {}, challengeBest: {}, feathers: [], gallery: [], failures: {}, relay: [] },
    sel: { char: 'dingding', racket: 'r_light', string: 's_dur', tension: 24, shoe: 'sh_light' },
    kits: {},
    aiChallenges: YY.AIChallenge ? YY.AIChallenge.empty() : { wins: {}, unlocked: {}, equipped: null },
    loadouts: {}, // 每位角色单独的器械搭配；没有记录的角色使用推荐组合
  });
  const Profile = (YY.Profile = {
    d: null,
    load(source) {
      let d = source;
      if (!arguments.length) try {
        const stored = YY.platform.getStorage(KEY) ?? (classic ? YY.platform.getStorage(originalKey) : null);
        d = JSON.parse(stored);
      } catch (_) {}
      const def = DEFAULT();
      if(d==null && !arguments.length){
        // Start the screenplay afresh while retaining independently earned battle records.
        let battle=null;try{battle=JSON.parse(YY.platform.getStorage('yuyue.profile'));}catch(_){}
        if(battle&&typeof battle==='object'&&!Array.isArray(battle))d={...def,loadouts:battle.loadouts,kits:battle.kits,aiChallenges:battle.aiChallenges};
      }
      if (!d || typeof d !== 'object' || Array.isArray(d)) d = def;
      const clean = { ...def };
      for (const key of ['chars', 'gear', 'cards', 'feats']) {
        const values = Array.isArray(d[key]) ? d[key].filter(v => typeof v === 'string') : [];
        clean[key] = [...new Set([...def[key], ...values])];
      }
      clean.chars = clean.chars.filter(id => CHAR_BY[id]);
      clean.gear = clean.gear.filter(id => GEAR_BY[id]);
      clean.stages = {};
      const legacy = !(d.v >= 6);
      for (const [id, stars] of Object.entries(d.stages && typeof d.stages === 'object' ? d.stages : {})) {
        if (/^\d+-\d+$/.test(id) && Number.isInteger(stars) && stars >= 1 && stars <= 3) clean.stages[id] = stars;
      }
      if(d.v>=6&&d.campaign?.revision==='sixteen-v3')for(const id of ['bobo','miaomiao','mage','nan']){const c=CHAR_BY[id];if(clean.stages[c.lock]&&!clean.chars.includes(id))clean.chars.push(id);}
      clean.seen = {};
      for (const [id, value] of Object.entries(d.seen && typeof d.seen === 'object' ? d.seen : {})) if (/^card:[\w-]+$/.test(id) && value) clean.seen[id] = true;
      clean.sel = { ...def.sel, ...(d.sel && typeof d.sel === 'object' ? d.sel : {}) };
      if (!CHAR_BY[clean.sel.char]) clean.sel.char = def.sel.char; // 自由训练保留全部合法角色，故事解锁记录独立
      // 器械可自由搭配（未解锁的也能选，故事模式里由 storyGear 换成入门款），这里只校验 id 与分类
      for (const key of ['racket', 'string', 'shoe']) if (GEAR_BY[clean.sel[key]]?.cat !== key) clean.sel[key] = def.sel[key];
      // v5：器械按角色分别保存。旧存档只有一套搭配：若玩家改过（不是入门款），就记到当时的出战角色上
      clean.loadouts = {};
      for (const [id, g] of Object.entries(d.loadouts && typeof d.loadouts === 'object' ? d.loadouts : {})) if (CHAR_BY[id]) clean.loadouts[id] = YY.cleanGear(g);
      if (!(d.v >= 5) && d.sel && typeof d.sel === 'object') {
        const old = YY.cleanGear(d.sel);
        if (old.racket !== 'r_basic' || old.shoe !== 'sh_basic' || old.string !== 's_dur' || old.tension !== 24) clean.loadouts[clean.sel.char] = old;
      }
      clean.battles = cleanBattles(d.battles);
      clean.kits = {};
      if (YY.AIChallenge) clean.aiChallenges = YY.AIChallenge.clean(d.aiChallenges);
      for (const [id, pick] of Object.entries(d.kits && typeof d.kits === 'object' ? d.kits : {})) if (CHAR_BY[id] && Array.isArray(pick)) clean.kits[id] = YY.skillSet(id, pick).act;
      clean.sel.tension = Number.isFinite(clean.sel.tension) ? Math.max(20, Math.min(30, Math.round(clean.sel.tension))) : 24;
      // v3 重写了剧本：旧版的环节进度与选择不再对应，保留通关星级、角色与装备
      const cp = d.v >= 6 && d.campaign?.revision === 'sixteen-v3' ? d.campaign : null;
      if (cp && typeof cp === 'object') {
        for (const key of ['feathers','gallery','relay']) clean.campaign[key] = [...new Set((Array.isArray(cp[key])?cp[key]:[]).filter(v=>typeof v==='string').slice(0,64))];
        for (const [id,n] of Object.entries(cp.failures||{})) if (/^\d+-\d+$/.test(id)&&Number.isInteger(n)&&n>=0) clean.campaign.failures[id]=Math.min(n,999);
        clean.campaign.ending=cp.ending===true;
        clean.campaign.difficulty = cp.difficulty === 'challenge' ? 'challenge' : 'story';
        for (const [id,n] of Object.entries(cp.challengeStages || {})) if (/^\d+-\d+$/.test(id) && Number.isInteger(n) && n>=1 && n<=3) clean.campaign.challengeStages[id]=n;
        for (const [id,n] of Object.entries(cp.challengeBest || {})) if (/^\d+-\d+:\d+$/.test(id) && Number.isInteger(n) && n>=1 && n<=3) clean.campaign.challengeBest[id]=n;
        for (const [key,value] of Object.entries(cp.choices || {})) if (/^[a-z]{1,24}$/.test(key) && !['constructor','prototype'].includes(key) && typeof value === 'string') clean.campaign.choices[key] = value.slice(0,120);
        clean.campaign.clues = [...new Set((Array.isArray(cp.clues)?cp.clues:[]).filter(v=>typeof v==='string' && /^[a-z-]{1,32}$/.test(v)))].slice(0,100);
        for (const [key,value] of Object.entries(cp.best || {})) if (/^\d+-\d+:\d+$/.test(key) && Number.isInteger(value) && value>=1 && value<=3) clean.campaign.best[key]=value;
        const c=cp.checkpoint;
        if(c && c.version===1 && /^\d+-\d+$/.test(c.stage) && Number.isInteger(c.index) && c.index>=0 && c.index<160) {
          clean.campaign.checkpoint={version:1,stage:c.stage,index:c.index,difficulty:c.difficulty==='challenge'||!(d.v>=6)?'challenge':'story',line:Number.isInteger(c.line)&&c.line>=0?c.line:0,
            stars:(Array.isArray(c.stars)?c.stars:[]).filter(n=>Number.isInteger(n)&&n>=1&&n<=3).slice(0,160),
            ctx:{lastWin:c.ctx?.lastWin,pickOk:c.ctx?.pickOk!==false,choices:{...clean.campaign.choices},env:c.ctx?.env && typeof c.ctx.env==='object'?{wind:Math.max(-3,Math.min(3,Number(c.ctx.env.wind)||0)),adapt:Math.max(0,Math.min(1,Number(c.ctx.env.adapt)||0))}:null},
            activity:{game:c.activity?.game&&typeof c.activity.game==='object'?c.activity.game:null,found:(Array.isArray(c.activity?.found)?c.activity.found:[]).filter(v=>typeof v==='string').slice(0,20)}};
        }
      }
      // 旧版已完成的是原强度：保留为挑战记录，同时不重锁任何解锁内容。
      if (!(d.v>=6)) {
        clean.campaign.challengeStages = {...clean.stages,...clean.campaign.challengeStages};
        clean.campaign.challengeBest = {...clean.campaign.best,...clean.campaign.challengeBest};
      }
      d = clean;
      this.d = d;
      Object.assign(d.sel, this.loadout(d.sel.char)); // sel 里的器械字段始终镜像出战角色的搭配（网页版界面直接读 sel）
      return d;
    },
    clean(source) { return this.load.call({ d: null, loadout: this.loadout }, source); },
    save() { try { YY.platform.setStorage(KEY, JSON.stringify(this.d)); } catch (_) {} this.onSave?.(this.d); },
    get sel() { return this.d.sel; },
    has(kind, id) {
      const list = { char: this.d.chars, gear: this.d.gear, card: this.d.cards, feat: this.d.feats }[kind];
      return !!list && list.includes(id);
    },
    /** 解锁；返回是否为新获得 */
    unlock(kind, id) {
      const list = { char: this.d.chars, gear: this.d.gear, card: this.d.cards, feat: this.d.feats }[kind];
      if (!list || list.includes(id)) return false;
      list.push(id);
      this.save();
      return true;
    },
    stars(id) { return this.d.stages[id] || 0; },
    storyStars(id, difficulty=this.d.campaign.difficulty) { return difficulty==='challenge' ? this.d.campaign.challengeStages[id]||0 : this.stars(id); },
    setStars(id, n) { if (n > (this.d.stages[id] || 0)) { this.d.stages[id] = n; this.save(); } },
    /** 选择出战角色，或为出战角色更换某件器械 */
    choose(field, val) {
      if (field === 'char') { this.d.sel.char = val; Object.assign(this.d.sel, this.loadout(val)); }
      else if (YY.GEAR_DEFAULT[field] != null) return this.setGear(this.d.sel.char, field, val);
      else this.d.sel[field] = val;
      this.save();
    },
    /** 角色 id 的器械搭配（没有单独保存过时为推荐组合） */
    loadout(id = this.d.sel.char) {
      const g = this.d.loadouts && this.d.loadouts[id];
      return YY.cleanGear(g || YY.recommendedGear(id));
    },
    /** 为角色 id 更换一件器械（或磅数） */
    setGear(id, field, val) {
      if (!CHAR_BY[id] || YY.GEAR_DEFAULT[field] == null) return;
      const next = YY.cleanGear(Object.assign(this.loadout(id), { [field]: val }));
      this.d.loadouts = this.d.loadouts || {}; this.d.loadouts[id] = next;
      if (id === this.d.sel.char) Object.assign(this.d.sel, next);
      this.save();
    },
    /** 恢复角色的推荐组合 */
    resetGear(id) {
      if (this.d.loadouts) delete this.d.loadouts[id];
      if (id === this.d.sel.char) Object.assign(this.d.sel, this.loadout(id));
      this.save();
    },
    /** 当前为该角色携带的 2 个主动技能 */
    kit(id) { return YY.skillSet(id, this.d.kits && this.d.kits[id]).act; },
    /** Tap an equipped skill to remove it; equipping a full kit needs an explicit replacement slot. */
    toggleKit(id, sk, replaceSlot) {
      const cur=this.kit(id), equipped=cur.indexOf(sk);
      if(!YY.char(id).acts.includes(sk))return cur;
      if(equipped>=0)cur[equipped]=null;
      else {
        const empty=cur.indexOf(null),slot=empty>=0?empty:replaceSlot;
        if(slot!==0&&slot!==1)return cur;
        cur[slot]=sk;
      }
      return this.setKit(id,cur);
    },
    /** 直接设定携带的两个主动技能（选择面板确认时调用），非法输入回落到默认组合 */
    setKit(id, kit) {
      const next = YY.skillSet(id, kit).act;
      this.d.kits = this.d.kits || {}; this.d.kits[id] = next; this.save();
      return next;
    },
    /** 依次切换三种携带组合：一+二 → 一+三 → 二+三 */
    cycleKit(id) {
      const acts = YY.char(id).acts || [], cur = this.kit(id).join();
      const combos = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => [acts[i], acts[j]]).filter((c) => c[0] && c[1]);
      const k = combos.findIndex((c) => c.join() === cur), next = combos[(k + 1) % combos.length] || cur.split(',');
      this.d.kits = this.d.kits || {}; this.d.kits[id] = next; this.save();
      return next;
    },
    recordBattle(record) {
      if(!CHAR_BY[record.char])return;
      const b=this.d.battles||(this.d.battles=cleanBattles(null)),v=b.characters[record.char]||(b.characters[record.char]={total:0,wins:0});
      v.total++;if(record.won)v.wins++;b.total++;if(record.won)b.wins++;b.seconds+=count(record.seconds);
      b.history.unshift(record);b.history=b.history.slice(0,80);this.d.battles=cleanBattles(b);this.save();
    },
    canTune() { return this.has('feat', 'tension'); },
    /** 角色的器械搭配（自由对战、训练场、好友对决：全部器械与 20–30 磅都可自由搭配） */
    gear(id) { return this.loadout(id); },
    /** 故事模式里实际能用的搭配：未解锁的器械以入门款代替，学会磅数前固定 24 磅 */
    storyGear(id) {
      const g = this.gear(id);
      for (const cat of ['racket', 'string', 'shoe']) if (GEAR_BY[g[cat]].lock && !this.has('gear', g[cat])) g[cat] = YY.GEAR_DEFAULT[cat];
      if (!this.canTune()) g.tension = YY.TENSION.def;
      return g;
    },
    /** 能力值；free 为真时按自由搭配计算（非故事模式） */
    stats(free, id = this.d.sel.char) { return YY.buildStats(Object.assign({ char: id }, free ? this.gear(id) : this.storyGear(id))); },
    reset() { this.d = DEFAULT(); this.save(); },
    resetStory() { const challenges = this.d.aiChallenges, battles=this.d.battles; this.d = DEFAULT(); this.d.aiChallenges = challenges; this.d.battles=battles; this.save(); },
  });
  Profile.load();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
