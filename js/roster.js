/* 羽跃对决 · 角色、技能、装备与存档
 * 属性均为倍率（1 = 标准）。装备效果用“加减百分比”叠加：最终值 = 1 + 角色 + 球拍 + 球线 + 磅数 + 球鞋。
 * 数值含义见 match.js 的 BASE_STATS。
 */
(function (G) {
  'use strict';
  const YY = G.YY;

  // ---------- 技能 ----------
  // 每名角色：1 个被动（常驻）+ 3 个主动，对局前选 2 个主动携带。
  // 主动技能共用一条 0~100 的能量，cost 为消耗；dur 为持续秒数（0 = 立即生效）。
  // mod：持续期间的属性修正（match.js 汇总）；ai：电脑选择发动时机的分类；pop：触发时的飘字。
  const SKILLS = {
    // 字段：passive 被动；cost 能量；recast 可再按一次（第二段 / 回收）；pre 只能在发球前使用；stealth 对手看不到释放特写；
    // sfx 音效；tip 对手（朱老师被动）看到的应对提示；desc 技能面板说明
    // —— 凌风：空中机动 ——
    yihan: { passive: true, name: '差一点，也算一步', short: '脚印', color: '#ff8a6a',
      desc: '没够到球丢分时，落点留下脚印；下一回合踩到它{+15 能量}。' },
    yuyue: { name: '鱼跃追球', short: '鱼跃', color: '#ff6a52', cost: 25, sfx: 'skill-wind', tip: '鱼跃救起的球会急坠：提前上网，并留意场上的风',
      desc: '朝移动方向飞扑{贴地救球}，救起的球{过网急坠}；场上{顺着扑向刮风} 4 秒；<扑空会趴地>。' },
    tafeng: { name: '空中踏风', short: '踏风', color: '#ffb199', cost: 20, sfx: 'skill-wind', air: true, tip: '疾风球很重：站稳在中场，接完马上回位',
      desc: '空中{再跳一次}（[按方向]横移）；之后这一拍带{疾风}：更快，{接球的人被击退}。' },
    fengkou: { name: '风口急转', short: '风口', color: '#ffd0a8', cost: 25, sfx: 'skill-wind', tip: '风口只吹一次：先打一拍把它耗掉',
      desc: '身前立风口，{把第一只穿过的球横推一把}。[后退]朝后场吹，否则朝网；<吹错会出界>。' },
    // —— 沧澜：潮水 ——
    dishui: { passive: true, name: '滴水回澜', short: '水滴', color: '#5cc8ff',
      desc: '每次回球身后留一枚水滴（最多 3 枚），跑回去吸收{+12 体力}。' },
    chaolai: { name: '潮来', short: '潮来', color: '#4aa8ff', cost: 30, sfx: 'skill-flow', tip: '看清潮水往哪边走，提前起跳；被冲到会减速',
      desc: '潮水{冲走地上的人并减速}，托起低球。[前进]推对手去底线，[后退]拖到网前；起跳可躲。' },
    tongyin: { name: '同饮一潮', short: '同饮', color: '#8fdcff', cost: 20, sfx: 'skill-flow', tip: '她体力低时别拉长回合：速战速决',
      desc: '双方剩余体力{合在一起平分}。你快没力、对手满状态时最赚。' },
    huichao: { name: '回潮', short: '回潮', color: '#2fe0ff', cost: 35, recast: true, sfx: 'skill-time', tip: '倒流的球随时会被放下：别站死',
      desc: '来球{沿原路倒流}回对面，[再按]就地松手下坠。<没过网就松手会落在自己场内>。' },
    // —— 小红：几何 ——
    biaochi: { passive: true, name: '角度标尺', short: '标尺', color: '#ff8a2a',
      desc: '来球时画出参考线：{红色宜压、蓝色宜推、绿色宜挑}。' },
    fanshe: { name: '几何反射板', short: '反射', color: '#ff6f3c', cost: 30, sfx: 'skill-power', tip: '反射板只挡一次：吊到板子后面',
      desc: '身前立反射板，{球碰上按角度反弹}。[前进]出球更平，[后退]更高；<算错会弹回脚下>。' },
    zipao: { name: '自抛自扣', short: '自抛', color: '#ffb02e', cost: 30, sfx: 'skill-power', tip: '她要自抛自扣：退后防扣杀',
      desc: '把拍前来球{垫高再自己扣杀}，允许连续触球；<第二拍失手白送一分>。' },
    pingyi: { name: '坐标平移', short: '平移', color: '#ffd23f', cost: 35, pre: true, sfx: 'skill-time', tip: '场地变短了：少打高远球',
      desc: '发球前{把网推向对手 0.8 米}（[后退]推向自己），持续这一分。' },
    // —— 冉冉：球网机关 ——
    hudie: { passive: true, name: '蝴蝶结', short: '蝴蝶结', color: '#ff8fbf',
      desc: '网前球过网后在网带留蝴蝶结（最多 2 个），{下一只擦网球会被托起}再落下。' },
    tangqiu: { name: '糖球挂网', short: '挂网', color: '#ff6fae', cost: 30, sfx: 'skill-time', tip: '看箭头：球会从那一边滑落',
      desc: '6 秒内{第一只经过网带的球粘在网上}，1 秒后滑向对面（[后退]滑向自己）。' },
    hongxian: { name: '红线牵球', short: '红线', color: '#ff4d7a', cost: 30, recast: true, sfx: 'skill-flow', tip: '红线不过网：等她放手再判断',
      desc: '丝带系住拍前来球，{牵着它绕弧线} 1.2 秒，[再按]或挥拍松开。不能拖过网。' },
    jiewang: { name: '把网借我一下', short: '借网', color: '#ffc2dc', cost: 25, sfx: 'skill-flow', tip: '网被她借走了：别打贴网的低球，挑高过网',
      desc: '6 秒内网归她：{她的贴网球被弹下压，对手的被弹高}；糖网、红线中的球{立即弹射}。' },
    // —— 王瑞：花式回球 ——
    zheteng: { passive: true, dependsOn: ['diban','huiguo','baozi'], name: '越折腾，越来劲', short: '折腾', color: '#ffb02e',
      desc: '地板球弹过网、回锅球再打出、拆包成功时{+6 能量}；每拍最多一次，<光发动不算>。' },
    diban: { name: '地板开球', short: '地板', color: '#ff9a3d', cost: 25, sfx: 'skill-power', tip: '看到地面震波就起跳，再去接弹起的球',
      desc: '拍前来球{砸地弹过网}并掀起{震波，地上的对手被定住}；[前进]低平突袭，[后退]又高又深。' },
    huiguo: { name: '回锅再炒', short: '回锅', color: '#ff6a3d', cost: 30, recast: true, sfx: 'skill-flow', tip: '主动上前截击，逼他提早决定收不收',
      desc: '给自己的球加回旋，对手碰到前[再按]{沿弧线收回己方}；<收回后得自己再打一拍>。' },
    baozi: { name: '超大肉包球', short: '肉包', color: '#ffd28a', cost: 25, recast: true, sfx: 'skill', tip: '包子大好接：主动扑，或看裂纹等它拆开',
      desc: '刚打出或{飞到己方}的球{裹成慢吞吞的大包子}；自己的包子[再按]拆包提速。' },
    // —— 星星：星门、月亮、重力 ——
    yekong: { passive: true, name: '夜空记事', short: '星点', color: '#ffe27a',
      desc: '每两次{亲手回球获得 8 能量}，与携带技能无关；<发球、自抛和装置回球不计>。' },
    yueliang: { name: '月亮抓住了球', short: '月亮', color: '#fff3a8', cost: 30, recast: true, sfx: 'skill-flow', tip: '月亮只抓一次：别把球送到月亮边',
      desc: '升起小月亮 6 秒，{靠近的球绕月旋转}，[再按]沿切线甩出。早放晚放轨迹不同。' },
    xingmen: { name: '星门对望', short: '星门', color: '#c9a8ff', cost: 30, sfx: 'skill-time', tip: '星门出口在你身后：站中场，回头看门',
      desc: '8 秒内你的下一拍{射进星门，从对手身后的星门飞出}，落在他够不着的地方。' },
    zhongli: { name: '重力换班', short: '失重', color: '#9fb4ff', cost: 30, recast: true, sfx: 'skill-time', tip: '失重时球会飘远：等它回来',
      desc: '己方半场{重力翻转} 1.5 秒，人和球一起上飘，[再按]提前恢复；<高球可能被送出界>。' },
    // —— 丁丁：机械球拍 ——
    jixie: { passive: true, dependsOn: ['shensuo','xuanpai','youyou'], name: '机械回收', short: '回收', color: '#2fd38a',
      desc: '球拍技能收招后，0.45 秒内[反向移动]{立即回收、返还 6 能量}；<每次仅一次>。' },
    shensuo: { name: '伸缩长拍', short: '长拍', color: '#4ff0a0', cost: 25, recast: true, sfx: 'skill-wind', tip: '看拍头的路线，打到它够不着的地方',
      desc: '球拍越伸越长，{拍头碰到球自动暴扣}，[再按]提前挥；<只有拍头能击球>。' },
    xuanpai: { name: '双头旋拍', short: '旋拍', color: '#7dffcf', cost: 30, sfx: 'skill-wind', tip: '高吊绕过旋转圈，或打他收招的空当',
      desc: '大号双头拍绕身转一圈（[前进]先扫身前）：{上升段挑深，下降段重扣}。' },
    youyou: { name: '悠悠球拍', short: '悠悠', color: '#b8ffde', cost: 25, recast: true, sfx: 'skill-wind', tip: '拍头离手了：打他身边',
      desc: '甩出拍头（[后退]向后）{悬停守一会}，[再按]拉回；{来回都能重击}，<离手时不能挥拍>。' },
    // —— 猴子：灵猴 · 游戏梗 ——
    liansha: { passive: true, name: '连杀播报', short: '连杀', color: '#ffb347',
      desc: '两连胜起额外{+5/+10/+15 能量}，封顶15；<连胜被终结，对手+10>。' },
    jindou: { name: '筋斗云', short: '筋斗', color: '#ff9f2f', cost: 30, sfx: 'skill-wind', tip: '他会飞到高点等杀：打低平快球或放网',
      desc: '驾云{飞到来球最高点}悬停，这一拍{质量大增、可空中暴扣}；<云只停 1.4 秒>。' },
    dangteng: { name: '荡藤飞跃', short: '荡藤', color: '#7dd35a', cost: 25, recast: true, sfx: 'skill-wind', tip: '他在藤上收不住：看他松手的方向，打另一边',
      desc: '抓藤荡起，顺着摆动[按方向]越荡越高，[再按]{带着速度飞出}；<飞出后不能转向>。' },
    haomao: { name: '毫毛小猴', short: '小猴', color: '#ffcf5a', cost: 30, sfx: 'skill', tip: '小猴来回巡逻：避开它的位置，看见香蕉皮就跳',
      desc: '大猴守场 12 秒，{前后巡逻拦球}，回球{藏起落点}；还会{往对面丢香蕉皮}。' },
    // —— 路先森：程序指令 ——
    rizhi: { passive: true, name: '错误日志', short: '日志', color: '#7fd6ff',
      desc: '每次挥空记一条提示，{下次同类来球时弹出}，帮你修正。' },
    fuzhi: { name: 'Ctrl＋C / V', short: '复制', color: '#5fb8ff', cost: 25, sfx: 'skill-time', tip: '他会原样奉还：别打连自己都接不住的球',
      desc: '复制来球的球路，8 秒内你的下一拍{原样粘贴回去}：同样的球速和落点深度。' },
    fanghuo: { name: '防火墙', short: '防火墙', color: '#4fe0ff', cost: 30, sfx: 'skill', tip: '挑高越墙',
      desc: '网上升起屏障 4 秒，{双方低平球都被拦下}；<自己也得打高>。' },
    bug: { name: '提交 Bug', short: 'Bug', color: '#bfe8ff', cost: 25, sfx: 'skill-mirage', tip: '跳起来踩扁 Bug，或者跑开别让它碰到',
      desc: '往对面放一只 Bug 追人，{碰到就卡顿 1.6 秒}；{2 秒没踩扁会复制一只}。' },
    // —— 老陈：提前安排 ——
    qiandao: { passive: true, name: '签到表', short: '签到', color: '#6fe3d0',
      desc: '对手最近三次击球的位置，在地上{标出 1、2、3}。' },
    yati: { name: '这一球，表里有', short: '押题', color: '#4fd8c0', cost: 20, sfx: 'skill-time', tip: '他在押你的线路：别连续打同一边',
      desc: '押对手下一拍：[前进]网前，[后退]后场，不按{按签到表押}。{押中冲刺、返能量、这拍更好}。' },
    yueqiu: { name: '预约击球', short: '预约', color: '#8ff0dc', cost: 25, sfx: 'skill', tip: '投影只守半个场：往另一半打',
      desc: '预约半场 8 秒（[前进]网前，否则后场）：{对手的球落进去，投影替你接}。' },
    shuangji: { name: '双机热备', short: '热备', color: '#a8fff0', cost: 30, recast: true, sfx: 'skill', tip: '热备只在原地接球：打它够不着的地方',
      desc: '原地放一名热备搭档 10 秒，{替你接两次球}，[再按]与它换位。' },
    // —— 果哥：投资 ——
    jihui: { passive: true, name: '机会价', short: '金币', color: '#ff5d8f',
      desc: '对手回球质量差时，落点出现金币；{跑到那里接到球得 12 能量}。' },
    ganggan: { name: '加杠杆', short: '杠杆', color: '#ff3f6f', cost: 25, sfx: 'skill-power', tip: '他在加杠杆：别给他能杀、能抽的球，拖到爆仓',
      desc: '2 秒加到 ×3，下一记{杀球 / 平抽更快更重，对手回球变差}；<4 秒没打就爆仓>。' },
    jiepan: { name: '谁接盘', short: '接盘', color: '#ff7aa8', cost: 25, sfx: 'skill-power', tip: '仓位快爆了：赶紧把球打回去',
      desc: '给球挂 3 秒仓位，{归零时球在谁半场谁被套}：{减速 2 秒，掉能量和体力}。' },
    qiquan: { name: '看涨期权', short: '期权', color: '#ffd23f', cost: 30, sfx: 'skill-power', tip: '他在养期权：速战速决，别陪他拉长回合',
      desc: '买入本分的期权：他每回一拍{涨一档}，{满 3 档后赢球算 2 分}；输了作废。' },
    // —— 田楚：心理欺骗 ——
    canying: { passive: true, name: '影子慢半拍', short: '残影', color: '#9ff0ff',
      desc: '急停或转向时，身后留下{继续往前跑的残影}，扰乱对手判断。' },
    jingxiang: { name: '镜花水月', short: '镜像', color: '#7fe8ff', cost: 30, sfx: 'skill-mirage', stealth: true, tip: '三只里只有一只真：等到最后一刻再扑',
      desc: '球{一分为三}，三只一模一样。[前进]真球走近线，[后退]走远线，不按走原路。' },
    meida: { name: '这一拍，没打', short: '假拍', color: '#c8f6ff', cost: 25, sfx: 'skill-mirage', stealth: true, tip: '第一只是假的：盯住她拍前那只',
      desc: '来球时{虚挥一拍}，假球飞向对手，真球垫在身前；<你得再挥一拍打过去>。' },
    shuizhong: { name: '水中月', short: '变轨', color: '#5fd0ff', cost: 30, recast: true, sfx: 'skill-mirage', stealth: true, tip: '看到水纹先别动：等它拐弯',
      desc: '球过网后泛起水纹，[再按]{突然变轨}：[前进]收网前，[后退]送后场。原落点留虚影。' },
    // —— 朱老师：练习规则 ——
    kandong: { passive: true, name: '三十年，看得懂', short: '看懂', color: '#7dffb0',
      desc: '对手第一次用某个技能时，{告诉你应对方法}。' },
    jiezou: { name: '一、二、一', short: '节拍', color: '#5fe89a', cost: 25, sfx: 'whistle', tip: '他在调动你：每拍之后先回中场',
      desc: '接下来三拍{自动打向对手最远处}、手感细腻；第三拍{再提速}。10 秒内有效。' },
    biaozhi: { name: '标志桶', short: '标志桶', color: '#ff8f3a', cost: 25, sfx: 'whistle', tip: '跳过标志桶，或提前绕到另一边',
      desc: '在对手身前摆标志桶 4.5 秒（[后退]摆身后）：{地上跑不过，只能跳}。' },
    tingyixia: { name: '停一下，看站位', short: '停', color: '#b8ffd0', cost: 25, sfx: 'whistle', tip: '他持球时别乱动：等他出手再起步',
      desc: '把拍前来球{停在拍面上} 1 秒，可走动；按击球键{精准出手}，{对手看不到落点}。' },
  };
  YY.SKILLS = SKILLS;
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
  const NEW_LOOKS = {
    xiaohong: L({
      name: '小红', hair: 'side', glasses: 'rect', shirt: '#e8364f', shirt2: '#9c1630', panel: '#1d2a4d', trim: '#ffd23f', stripe: '#e8364f',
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
      name: '王瑞', hair: 'buzz', shirt: '#ffb02e', shirt2: '#cc7a0a', panel: '#fff3d6', trim: '#ff6a3d', stripe: '#ffb02e',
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
      name: '田楚', hair: 'bangs', shirt: '#1d2236', shirt2: '#0b0e1a', panel: '#9ff0ff', trim: '#9ff0ff', stripe: '#9ff0ff',
      shorts: '#0d0f19', shorts2: '#05060c', skin: '#efc6a3', skin2: '#cf9a76',
      hairC: '#e9eef8', hairHi: '#ffffff', band: '#9ff0ff', shoe: '#11131f', sole: '#9ff0ff', grip: '#9ff0ff',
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
      eye: '#24160c', wrist: '#ffcf5a', num: 'GG', swoosh: '255,180,90',
    }),
    laochen: L({
      name: '老陈', hair: 'part', glasses: 'round', slim: true,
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
      name: '朱老师', hair: 'gray', glasses: 'round', age: true, whistle: true, shirt: '#1f8a5b', shirt2: '#0f5c3b', panel: '#ffffff', trim: '#ffffff', stripe: '#ffffff',
      shorts: '#173b2c', shorts2: '#0c2419', skin: '#ecc19b', skin2: '#c99670',
      hairC: '#b9bec8', hairHi: '#eef1f6', band: '#ffffff', sole: '#1f8a5b', racket: '#2fd38a', racket2: '#ffffff',
      eye: '#2a2018', wrist: '#ffffff', num: '50', swoosh: '140,255,190',
    }),
  };

  // ---------- 角色 ----------
  // fx：基础属性偏移；lock：解锁说明（故事关卡 id）
  const CHARS = [
    { id: 'lingfeng', look: 0, title: '追风少年', skill: 'yuyue', passive: 'yihan', acts: ['yuyue', 'tafeng', 'fengkou'], fx: {},
      bio: '刚转学到星光城的新生，捡到一只会说话的羽毛球后，被卷进了拯救老球馆的大冒险。没有短板，也没有绝活——但成长最快。' },
    { id: 'canglan', look: 1, title: '潮汐守望者', skill: 'chaolai', passive: 'dishui', acts: ['chaolai', 'tongyin', 'huichao'], fx: { regen: 0.08, stamCost: -0.05, control: 0.04, power: -0.03 },
      bio: '羽跃社的老社员，习惯第一个到、最后一个关灯。体能与防守可靠，却总把维护球馆的事揽在自己身上。她正在学习：让别人一起承担，也是一种信任。' },
    { id: 'xiaohong', look: 'xiaohong', title: '理科社长', skill: 'fanshe', passive: 'biaochi', acts: ['fanshe', 'zipao', 'pingyi'], fx: { power: 0.1, jump: 0.03, control: -0.05, stamCost: 0.04 }, lock: '0-3',
      bio: '羽跃社社长，喜欢把训练写成公式的理科生。重杀犀利，却容易急着一拍结束；他开始明白，计划也要为失误和伙伴留出位置。与星星一起走过的十二盏路灯，是一天最慢的路。' },
    { id: 'ranran', look: 'ranran', title: '甜心网前手', skill: 'tangqiu', passive: 'hudie', acts: ['tangqiu', 'hongxian', 'jiewang'], fx: { touch: 0.12, control: 0.05, power: -0.07, stamCost: 0.03 }, lock: '2-1',
      bio: '被星星拉来参观后，迷上网前轻轻一放的细腻手感。她擅长用小动作改变局面，也敢提醒社长安排休息。开放日里，她希望让新手接住自己的第一个球。' },
    { id: 'ruibao', look: 'ruibao', title: '移动城墙', skill: 'diban', passive: 'zheteng', acts: ['diban', 'huiguo', 'baozi'], fx: { reach: 0.08, defense: 0.1, move: -0.06, regen: 0.06 }, lock: '1-2',
      bio: '王瑞，朋友们叫他瑞宝。热爱包子，也珍惜每一个回合。和小红、丁丁、猴子从初中起就是一伙的。稳定防守是他的拿手好戏，可他最不想听到的一句话是“你就负责挡着”。' },
    { id: 'xingxing', look: 'xingxing', title: '追光的星星', skill: 'yueliang', passive: 'yekong', acts: ['yueliang', 'xingmen', 'zhongli'], fx: { touch: 0.08, move: 0.05, accel: 0.04, power: -0.04 }, lock: '2-4',
      bio: '文艺委员，天文社社长，笑起来眼睛弯成月牙。网前球又快又刁，像流星划过。和小红是从小学起的同桌，晚自习后总是一起走那段有路灯的小路。' },
    { id: 'dingding', look: 'dingding', title: '穿线机之子', skill: 'shensuo', passive: 'jixie', acts: ['shensuo', 'xuanpai', 'youyou'], fx: { move: 0.08, accel: 0.1, power: -0.08, handling: -0.05 }, lock: '3-2',
      bio: '家里开穿线铺，背得出每支球拍的平衡点和中杆硬度。个子小、跑得快，像只装了弹簧的松鼠。和猴子是多年的 Dota2 开黑搭档，打球和打游戏一样急：总想一波推完。' },
    { id: 'houzi', look: 'houzi', title: '乐天猿人', skill: 'jindou', passive: 'liansha', acts: ['jindou', 'dangteng', 'haomao'], fx: { handling: -0.1, defense: 0.1, reach: 0.06, touch: 0.04, power: 0.04, move: -0.03, jump: -0.06, stamCost: 0.03 }, lock: '1-4',
      bio: '肚子圆、脸小、眉骨高，长得像课本里的北京猿人，于是从初中起就叫“猴子”。性格随和，天塌下来也先说“问题不大”。手机不离手，和丁丁是 Dota2 的老搭档。跑动不多，却会驾云抢高点、荡藤换位，还能叫小猴帮忙守场。' },
    { id: 'lu', look: 'lu', title: '气氛担当', skill: 'fuzhi', passive: 'rizhi', acts: ['fuzhi', 'fanghuo', 'bug'], fx: { power: 0.06, reach: 0.06, regen: 0.04, move: -0.07, jump: -0.05 }, lock: '4-2',
      bio: '电脑社社长，随身带着胜率模型和冷笑话。和老陈好到连上厕所都要结伴。起初只相信模型，后来发现：不能被一个数字说清的人，才值得继续了解。' },
    { id: 'laochen', look: 'laochen', title: '表格里的温度', skill: 'yati', passive: 'qiandao', acts: ['yati', 'yueqiu', 'shuangji'], fx: { move: 0.06, jump: 0.06, control: 0.08, stamCost: -0.06, power: -0.1, defense: -0.04 }, lock: '4-5',
      bio: '路先森形影不离的密友，热情得像一杯随时续满的热水。最爱整理数据，签到表到他手里都会变得干干净净。瘦得像根竹竿，一顿能吃四碗饭也不长肉。他一直觉得自己只配坐在场边记数据。' },
    { id: 'guoge', look: 'guoge', title: '健身房投资人', skill: 'ganggan', passive: 'jihui', acts: ['ganggan', 'jiepan', 'qiquan'], fx: { power: 0.09, jump: 0.04, stamCost: 0.14, regen: -0.08, control: -0.08, move: -0.03 }, lock: '5-5',
      bio: '健身房常驻会员，胸肌比课本厚，能躺着绝不坐着。典型的投机主义者：哪边要赢就往哪边站，“分散投资”是口头禅。爆发力惊人，耐力却经不起三个回合的拉锯。' },
    { id: 'tianchu', look: 'tianchu', title: '镜花水月', skill: 'jingxiang', passive: 'canying', acts: ['jingxiang', 'meida', 'shuizhong'], fx: { power: 0.05, control: 0.05, jump: 0.06, touch: 0.04, stamCost: 0.05 }, lock: '7-5',
      bio: '寒星中学的王牌，冷静而神秘。同一个引拍动作能打出三种球——“你看到的，未必是真的。”' },
    { id: 'zhu', look: 'zhu', title: '球馆的老朱', skill: 'jiezou', passive: 'kandong', acts: ['jiezou', 'biaozhi', 'tingyixia'], fx: { control: 0.1, touch: 0.06, defense: 0.05, move: -0.08, jump: -0.08, regen: -0.04 }, lock: '6-5',
      bio: '教了三十年物理的朱老师，打了三十五年羽毛球。保温杯里泡着枸杞，口袋里装着哨子，每天傍晚准时出现在球馆，和学生们“切磋两拍”。跑得不快，但球总能落在你最难受的地方。' },
  ];
  const CHAR_BY = {};
  for (const c of CHARS) CHAR_BY[c.id] = c;
  YY.CHARS = CHARS;
  YY.char = (id) => CHAR_BY[id] || CHARS[0];
  /** 角色的技能组：被动 + 选中的 2 个主动（pick 不合法时用前两个） */
  YY.skillSet = function (id, pick) {
    const c = YY.char(id), acts = c.acts || [c.skill];
    const ok = Array.isArray(pick) ? [...new Set(pick.filter((k) => acts.includes(k)))] : [];
    for (const k of acts) if (ok.length < 2 && !ok.includes(k)) ok.push(k);
    return { passive: c.passive || null, act: ok.slice(0, 2) };
  };
  /** 某个主动技能属于哪个角色 */
  YY.skillOwner = (sk) => CHARS.find((c) => (c.acts || []).includes(sk) || c.passive === sk) || null;
  /** 角色外观对象 */
  YY.lookOf = function (id) {
    const c = YY.char(id);
    return typeof c.look === 'number' ? YY.LOOKS[c.look] : NEW_LOOKS[c.look];
  };
  YY.charName = (id) => YY.lookOf(id).name;
  YY.NARRATOR = { id: 'maomao', name: '毛毛', color: '#fff3c4' };

  // ---------- 装备 ----------
  const GEAR = {
    racket: [
      { id: 'r_basic', name: '青训均衡拍', spec: '4U · 均衡 · 中杆适中', fx: {},
        desc: '社团公用拍。平衡点在中间，进攻防守都不偏科——新手最该先用的一支。' },
      { id: 'r_flex', name: '柔风入门拍', spec: '5U · 均衡 · 中杆偏软', fx: { reach: 0.06, control: 0.03, power: -0.04 }, lock: '0-3',
        desc: '中杆软，挥拍慢也能“弹”出去，甜区感觉更大；但用力抽打时拍框会“软”掉一点力量。' },
      { id: 'r_silk', name: '绣羽控球拍', spec: '4U · 均衡 · 方圆拍框', fx: { touch: 0.12, control: 0.06, power: -0.03 }, lock: '2-1',
        desc: '冉冉的同款。拍框稳定、反馈细腻，搓放和推吊的落点更准。' },
      { id: 'r_heavy', name: '雷霆进攻拍', spec: '3U · 头重 · 中杆硬', fx: { power: 0.12, handling: 0.1, control: -0.04, defense: -0.06 }, lock: '3-1',
        desc: '头重让挥拍惯性更大，杀球更沉更快；代价是挥拍偏慢，被动防守时容易来不及。' },
      { id: 'r_light', name: '疾风速度拍', spec: '5U · 头轻 · 中杆适中', fx: { handling: -0.12, defense: 0.1, power: -0.06 }, lock: '3-1',
        desc: '头轻拍挥动灵活，连续平抽、接杀反应快；但扣杀的“分量”不如头重拍。' },
      { id: 'r_star', name: '星光限定拍', spec: '4U · 微头重 · 高模量碳纤维', fx: { power: 0.07, control: 0.05, handling: -0.03 }, lock: '7-5',
        desc: '星光杯冠军奖品。高模量碳纤维让拍框又轻又硬，力量和控制兼得。' },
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
      { id: 'sh_basic', name: '入门训练鞋', spec: '生胶底 · 低帮', fx: {},
        desc: '专业羽毛球鞋的基础款：生胶鞋底在木地板上抓地好，低帮方便脚踝灵活转动。' },
      { id: 'sh_run', name: '你的旧跑鞋', spec: '厚泡棉 · 高鞋跟', fx: { move: 0.02, accel: -0.12, lunge: 0.3, land: 0.2 },
        desc: '跑鞋为直线前进设计：鞋底厚而软、侧向支撑弱。在球场急停变向容易打滑甚至崴脚——试试就知道了。' },
      { id: 'sh_cushion', name: '云垫缓震鞋', spec: '全掌缓震 · 足跟稳定片', fx: { land: -0.5, stamCost: -0.08, jump: 0.03 }, lock: '1-2',
        desc: '起跳落地的冲击被吸收，落地后能更快再次启动，连续跳杀也更省力。' },
      { id: 'sh_stable', name: '磐石防侧翻鞋', spec: '宽底盘 · 侧向支撑', fx: { accel: 0.1, lunge: -0.4 }, lock: '5-3',
        desc: '宽鞋底和侧面支撑片让急停、蹬转更稳；跑动中勉强击球时，回球也不容易变形。' },
      { id: 'sh_light', name: '羽翼轻量鞋', spec: '轻量鞋面 · 薄底', fx: { move: 0.06, accel: 0.04, land: 0.2 }, lock: '6-3',
        desc: '每只轻了 40 克，脚步更快；但鞋底薄、缓震少，落地后要多缓一下。' },
    ],
  };
  YY.GEAR = GEAR;
  const GEAR_BY = {};
  for (const k in GEAR) for (const g of GEAR[k]) { g.cat = k; GEAR_BY[g.id] = g; }
  YY.gear = (id) => GEAR_BY[id];
  YY.GEAR_CATS = { racket: '球拍', string: '球线', tension: '磅数', shoe: '球鞋' };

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
    addFx(d, YY.char(sel.char).fx);
    for (const id of [sel.racket, sel.string, sel.shoe]) { const g = GEAR_BY[id]; if (g) addFx(d, g.fx); }
    addFx(d, YY.tensionFx(sel.tension || YY.TENSION.def));
    const st = {};
    for (const k of KEYS) st[k] = Math.max(0.4, 1 + d[k]);
    return st;
  };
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
  const KEY = 'yuyue.profile';
  // v1 → v2：故事扩写后插入了新章节，旧关卡编号顺延
  const STAGE_V2 = { 2: 3, 3: 5, 4: 6, 5: 7 };
  YY.migrateStageId = (id) => id.replace(/^(\d+)-/, (m, c) => (STAGE_V2[c] || c) + '-');
  const DEFAULT = () => ({
    v: 4,
    chars: ['lingfeng', 'canglan'],
    gear: ['r_basic', 's_dur', 'sh_basic', 'sh_run'],
    cards: [],
    feats: [],
    stages: {},
    seen: {},
    campaign: { choices: {}, clues: [], best: {}, checkpoint: null, difficulty: 'story', challengeStages: {}, challengeBest: {} },
    sel: { char: 'lingfeng', racket: 'r_basic', string: 's_dur', tension: 24, shoe: 'sh_basic' },
    kits: {},
  });
  const Profile = (YY.Profile = {
    d: null,
    load() {
      let d = null;
      try { d = JSON.parse(YY.platform.getStorage(KEY)); } catch (_) {}
      const def = DEFAULT();
      if (!d || typeof d !== 'object' || Array.isArray(d)) d = def;
      const clean = { ...def };
      for (const key of ['chars', 'gear', 'cards', 'feats']) {
        const values = Array.isArray(d[key]) ? d[key].filter(v => typeof v === 'string') : [];
        clean[key] = [...new Set([...def[key], ...values])];
      }
      clean.chars = clean.chars.filter(id => CHAR_BY[id]);
      clean.gear = clean.gear.filter(id => GEAR_BY[id]);
      clean.stages = {};
      const legacy = !(d.v >= 2);
      for (const [id, stars] of Object.entries(d.stages && typeof d.stages === 'object' ? d.stages : {})) {
        if (/^\d+-\d+$/.test(id) && Number.isInteger(stars) && stars >= 1 && stars <= 3) clean.stages[legacy ? YY.migrateStageId(id) : id] = stars;
      }
      clean.seen = {};
      for (const [id, value] of Object.entries(d.seen && typeof d.seen === 'object' ? d.seen : {})) if (/^card:[\w-]+$/.test(id) && value) clean.seen[id] = true;
      clean.sel = { ...def.sel, ...(d.sel && typeof d.sel === 'object' ? d.sel : {}) };
      if (!clean.chars.includes(clean.sel.char)) clean.sel.char = def.sel.char;
      for (const key of ['racket', 'string', 'shoe']) if (!clean.gear.includes(clean.sel[key]) || GEAR_BY[clean.sel[key]]?.cat !== key) clean.sel[key] = def.sel[key];
      clean.kits = {};
      for (const [id, pick] of Object.entries(d.kits && typeof d.kits === 'object' ? d.kits : {})) if (CHAR_BY[id] && Array.isArray(pick)) clean.kits[id] = YY.skillSet(id, pick).act;
      clean.sel.tension = Number.isFinite(clean.sel.tension) ? Math.max(20, Math.min(30, Math.round(clean.sel.tension))) : 24;
      // v3 重写了剧本：旧版的环节进度与选择不再对应，保留通关星级、角色与装备
      const cp = d.v >= 3 ? d.campaign : null;
      if (cp && typeof cp === 'object') {
        clean.campaign.difficulty = cp.difficulty === 'challenge' ? 'challenge' : 'story';
        for (const [id,n] of Object.entries(cp.challengeStages || {})) if (/^\d+-\d+$/.test(id) && Number.isInteger(n) && n>=1 && n<=3) clean.campaign.challengeStages[id]=n;
        for (const [id,n] of Object.entries(cp.challengeBest || {})) if (/^\d+-\d+:\d+$/.test(id) && Number.isInteger(n) && n>=1 && n<=3) clean.campaign.challengeBest[id]=n;
        for (const [key,value] of Object.entries(cp.choices || {})) if (/^[a-z]{1,24}$/.test(key) && !['constructor','prototype'].includes(key) && typeof value === 'string') clean.campaign.choices[key] = value.slice(0,120);
        clean.campaign.clues = [...new Set((Array.isArray(cp.clues)?cp.clues:[]).filter(v=>typeof v==='string' && /^[a-z-]{1,32}$/.test(v)))].slice(0,100);
        for (const [key,value] of Object.entries(cp.best || {})) if (/^\d+-\d+:\d+$/.test(key) && Number.isInteger(value) && value>=1 && value<=3) clean.campaign.best[key]=value;
        const c=cp.checkpoint;
        if(c && c.version===1 && /^\d+-\d+$/.test(c.stage) && Number.isInteger(c.index) && c.index>=0 && c.index<30) {
          clean.campaign.checkpoint={version:1,stage:c.stage,index:c.index,difficulty:c.difficulty==='challenge'||!(d.v>=4)?'challenge':'story',line:Number.isInteger(c.line)&&c.line>=0?c.line:0,
            stars:(Array.isArray(c.stars)?c.stars:[]).filter(n=>Number.isInteger(n)&&n>=1&&n<=3).slice(0,30),
            ctx:{pickOk:c.ctx?.pickOk!==false,choices:{...clean.campaign.choices},env:c.ctx?.env && typeof c.ctx.env==='object'?{wind:Math.max(-3,Math.min(3,Number(c.ctx.env.wind)||0)),adapt:Math.max(0,Math.min(1,Number(c.ctx.env.adapt)||0))}:null},
            activity:{found:(Array.isArray(c.activity?.found)?c.activity.found:[]).filter(v=>typeof v==='string').slice(0,20)}};
        }
      }
      // 旧版已完成的是原强度：保留为挑战记录，同时不重锁任何解锁内容。
      if (!(d.v>=4)) {
        clean.campaign.challengeStages = {...clean.stages,...clean.campaign.challengeStages};
        clean.campaign.challengeBest = {...clean.campaign.best,...clean.campaign.challengeBest};
      }
      d = clean;
      this.d = d;
      return d;
    },
    save() { try { YY.platform.setStorage(KEY, JSON.stringify(this.d)); } catch (_) {} },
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
    choose(field, val) {
      this.d.sel[field] = val;
      this.save();
    },
    /** 当前为该角色携带的 2 个主动技能 */
    kit(id) { return YY.skillSet(id, this.d.kits && this.d.kits[id]).act; },
    /** 切换携带：已带的点一下换成另一个未带的；未带的点一下替换掉较早选的那个 */
    toggleKit(id, sk) {
      const acts = YY.char(id).acts || [], cur = this.kit(id);
      if (!acts.includes(sk) || cur.includes(sk)) return cur;
      const next = [cur[1], sk];
      this.d.kits = this.d.kits || {}; this.d.kits[id] = YY.skillSet(id, next).act; this.save();
      return this.d.kits[id];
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
    canTune() { return this.has('feat', 'tension'); },
    stats() {
      const s = Object.assign({}, this.d.sel);
      if (!this.canTune()) s.tension = YY.TENSION.def;
      return YY.buildStats(s);
    },
    reset() { this.d = DEFAULT(); this.save(); },
  });
  Profile.load();
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
