'use strict';

// Native-only choreography. Angles are racket/free arm at load, release and
// follow-through; body is lean, knee load, step and torso turn (local metres).
const clip = (label, family, source, prop, duration, arms, body) =>
  ({ label, family, source, prop, duration, arms, body });
const clips = {
  suxieben: clip('左手托本 → 右腕速写 → 翻页收笔','focus','hand','sketchbook',.58,[61,111,89,117,58,84],[.07,.07,.03,.23]),
  nuoxiang: clip('举本瞄准 → 跨步推掌 → 前指落位','place','hand','sketchbook',.57,[117,99,-34,18,54,62],[.17,.12,.17,.48]),
  gaifeng: clip('侧身引笔 → 横扫改线 → 反腕收锋','sweep','racket','ink',.54,[132,52,12,146,83,109],[.12,.09,.13,.65]),
  jiebi: clip('扶本临摹 → 提肘引拍 → 指向来球','summon','hand','sketchbook',.56,[41,130,121,61,68,100],[-.08,.08,.08,.53]),
  tianan: clip('合纸压膝 → 双手送车 → 收掌','place','hand','paper',.53,[90,108,-32,18,65,82],[.16,.13,.12,.32]),
  jiaoyan: clip('抬腕提线 → 展双色袖 → 定架','summon','hand','paper',.53,[52,69,126,157,65,82],[-.06,.045,.08,.50]),
  fanlun: clip('抱板收肩 → 俯身铺板 → 起身','place','hand','paper',.53,[110,73,-46,38,65,82],[.14,.12,.13,.42]),
  luchao: clip('合掌选种 → 指尖播种 → 展示花冠','place','hand','leaf',.58,[106,74,-16,42,68,98],[.10,.11,.08,.25]),
  qianhua: clip('捧起花苞 → 抛苗落地 → 举拍送花','reach','hand','leaf',.58,[112,88,38,135,73,91],[.06,.06,.11,.38]),
  xingyin: clip('拈藤蓄势 → 挥臂挂藤 → 收腕锁谱','sweep','hand','leaf',.44,[130,78,-26,144,86,98],[-.04,.05,.10,.50]),
  yuyue: clip('蹬地探拍 → 俯身救球 → 撑地回收','leap','racket','wind',.42,[78,110,-16,152,62,82],[.29,.12,.29,.38]),
  tafeng: clip('收膝蓄力 → 踏风挑拍 → 展臂落稳','leap','feet','wind',.47,[25,125,132,38,62,82],[-.13,.15,.20,.33]),
  fengkou: clip('反肩引拍 → 横扫送风 → 扣腕收拍','sweep','racket','wind',.53,[144,58,-6,125,62,82],[.14,.09,.19,.78]),
  chaolai: clip('沉肩蓄潮 → 低扫推水 → 提腕回身','sweep','racket','water',.48,[90,45,-26,-45,42,80],[.16,.11,.18,.65]),
  tongyin: clip('收拍合掌 → 胸前引流 → 双臂展开','focus','hand','water',.48,[95,130,55,58,25,5],[-.05,.04,.03,.18]),
  huichao: clip('伸掌接潮 → 旋腕回拉 → 托球送出','sweep','hand','water',.46,[12,-20,125,105,65,45],[-.14,.05,.10,-.62]),
  fanshe: clip('抬掌定点 → 翻腕立板 → 收拍等球','place','hand','panel',.38,[85,55,35,140,65,80],[.06,.08,.12,.22]),
  zipao: clip('举拍描线 → 翻腕折角 → 收拍待击','sweep','racket','geoLine',.42,[120,50,20,100,60,65],[-.06,.05,.10,.48]),
  pingyi: clip('指点两端 → 双臂展面 → 合起棱镜','place','hand','geoPlane',.48,[95,130,35,135,55,80],[.06,.05,.12,.30]),
  tangqiu: clip('压步收丝 → 侧滑展臂 → 弓步刹住','leap','feet','ribbon',.29,[80,70,-18,148,45,85],[.18,.12,.28,.55]),
  hongxian: clip('举腕绕丝 → 扬臂牵线 → 屈肘控球','sweep','hand','ribbon',.46,[50,145,122,28,75,62],[-.06,.03,.08,.64]),
  jiewang: clip('反手拈丝 → 前送结网 → 提腕回收','reach','hand','ribbon',.43,[110,65,20,150,55,95],[.11,.06,.17,.30]),
  diban: clip('屈膝托锅 → 转肩颠起 → 压腕接锅','sweep','racket','pan',.45,[32,80,142,118,48,55],[-.09,.13,.18,.52]),
  huiguo: clip('后引锅面 → 横身翻锅 → 顺势收腕','sweep','racket','pan',.44,[135,95,-35,55,12,20],[.18,.08,.16,.78]),
  baozi: clip('俯身取包 → 掌心抛送 → 伸指送远','place','hand','bun',.44,[-55,-65,28,38,65,88],[.12,.13,.14,.26]),
  yueliang: clip('拢掌托星 → 举手画月 → 沉腕控轨','summon','hand','star',.50,[58,40,118,150,80,105],[-.08,.05,.08,.35]),
  xingmen: clip('双腕聚星 → 振臂开门 → 掌心指向出口','summon','hand','star',.52,[142,50,42,164,20,94],[-.09,.09,.15,.61]),
  zhongli: clip('举臂聚核 → 屈膝下压 → 回掌稳场','focus','hand','star',.46,[150,145,92,98,35,25],[.10,.12,.12,.22]),
  shensuo: clip('收肘解锁 → 伸臂推杆 → 扣腕握稳','reach','racket','gear',.38,[118,70,24,82,56,42],[.13,.06,.19,.38]),
  xuanpai: clip('翻腕蓄旋 → 绕身扫拍 → 伸掌接引','sweep','racket','gear',.43,[138,85,-28,148,38,95],[.10,.06,.16,.72]),
  youyou: clip('提肘绕轮 → 弹腕放线 → 收肘回卷','reach','racket','gear',.40,[110,125,6,62,85,95],[.09,.05,.12,.40]),
  jindou: clip('蹲身攒劲 → 挺身腾云 → 展臂平衡','leap','feet','cloud',.40,[-30,65,140,148,85,100],[-.14,.15,.18,.36]),
  dangteng: clip('双手展藤 → 拉弦架弓 → 收腕候球','sweep','hand','vine',.40,[70,130,15,155,75,85],[.08,.10,.12,.38]),
  haomao: clip('抬指拔毫 → 吹掌化猴 → 展腕放行','summon','hand','cloud',.42,[-60,-45,65,40,98,92],[.13,.12,.14,.34]),
  fuzhi: clip('指尖录入 → 双臂分屏 → 推掌成像','summon','hand','panel',.46,[100,75,42,148,12,100],[-.06,.05,.12,.36]),
  jieli: clip('后引接棒 → 前伸递拍 → 扣腕确认','reach','racket','panel',.38,[135,75,28,125,62,65],[.15,.06,.18,.35]),
  zangshu: clip('俯身取数 → 低手投放 → 扫腕掩藏','place','hand','panel',.44,[55,-65,-20,30,65,75],[.18,.12,.14,.45]),
  yati: clip('抬指检索 → 划掌替换 → 落指确认','focus','hand','paper',.48,[75,150,72,95,25,50],[-.06,.04,.06,.22]),
  yueqiu: clip('低手指位 → 伸掌预约 → 扬腕投影','place','hand','panel',.42,[-80,65,-30,35,105,100],[.15,.10,.20,.36]),
  shuangji: clip('举掌划框 → 俯身按下 → 展指结冰','place','hand','paper',.44,[85,75,-65,-15,28,135],[.20,.15,.16,.24]),
  ganggan: clip('握拳攥币 → 伸手押注 → 压腕锁定','focus','hand','coin',.46,[135,55,72,42,24,85],[-.09,.08,.12,.42]),
  jiepan: clip('收掌拢包 → 扬手撒出 → 张指收势','place','hand','packet',.46,[65,25,45,138,18,78],[.08,.08,.10,.42]),
  qiquan: clip('攥币蓄力 → 翻腕镀金 → 收掌待击','focus','hand','coin',.44,[88,55,20,120,65,80],[-.05,.04,.06,.35]),
  jingxiang: clip('交腕照影 → 翻掌映射 → 展肩收势','summon','hand','geoPlane',.48,[70,130,112,62,35,105],[-.10,.05,.10,.55]),
  meida: clip('双掌否认 → 侧身抹去 → 收拍藏手','focus','hand','ribbon',.44,[115,60,60,122,12,55],[-.12,.05,.08,-.45]),
  shuizhong: clip('沉髋藏拍 → 展掌映月 → 翻腕改线','leap','feet','water',.38,[85,75,-15,132,45,65],[.20,.13,.24,.54]),
  jiezou: clip('收拍掩身 → 拂袖留影 → 探腕隐入','summon','hand','ribbon',.46,[60,100,105,55,35,95],[-.05,.05,.10,.35]),
  biaozhi: clip('探身取桶 → 前推放桶 → 伸指指路','place','hand','cone',.46,[70,50,-55,-20,22,85],[.20,.14,.18,.30]),
  tingyixia: clip('提拍诱前 → 摊掌引后 → 收腕伏招','focus','hand','panel',.42,[100,75,38,128,60,82],[-.07,.04,.06,.28]),
  jibei: clip('沉膝触地 → 双臂托骨 → 挺身登台','place','hand','bone',.44,[125,-65,-42,38,65,85],[.18,.12,.14,.45]),
  yimo: clip('屈膝拢翼 → 展臂猎航 → 提拍滑翔','leap','hand','wing',.36,[125,65,32,155,65,100],[.18,.11,.24,.48]),
  weichui: clip('转肩蓄尾 → 横身甩骨 → 扣腕收尾','sweep','racket','bone',.46,[148,85,-30,140,25,75],[.10,.07,.17,.80]),
  dianbu: clip('并步压膝 → 展翅分步 → 收脚回弹','leap','feet','wing',.29,[75,55,40,115,65,75],[.12,.13,.25,.40]),
  bianpai: clip('回肩藏拍 → 翻腕变拍 → 展翅收势','sweep','racket','wing',.40,[145,65,95,150,22,85],[-.05,.06,.13,.58]),
  jieli_jump: clip('屈膝抱翅 → 提拍起跳 → 展翅落稳','leap','feet','wing',.34,[45,120,130,65,70,110],[-.12,.13,.22,.35]),
  tongqin: clip('抬手整袖 → 前送纸页 → 压腕折回','focus','hand','paper',.42,[118,75,42,110,-12,55],[.08,.06,.12,.32]),
  gongwei: clip('收掌折纸 → 侧腕投镖 → 伸指送远','place','hand','paper',.46,[105,95,82,55,12,138],[.15,.10,.14,.32]),
  jiaban: clip('举臂抽纸 → 横身扬卷 → 落腕收纸','sweep','hand','paper',.46,[72,95,105,120,-28,166],[.08,.06,.14,.62]),
  sanbu: clip('扶镜瞄准 → 展腕拉镜 → 收掌控速','focus','hand','film',.46,[115,70,75,95,30,130],[-.07,.04,.06,.32]),
  yipai: clip('举手比框 → 横腕打板 → 收指回拍','sweep','hand','film',.43,[135,75,20,132,60,90],[.09,.05,.12,.58]),
  jingmo: clip('屈指拨轮 → 前推快进 → 弹腕收势','reach','hand','film',.48,[100,145,18,95,55,62],[-.10,.04,.08,.26]),
  dixia: clip('伏身收拍 → 低手送球 → 挺身提拍','place','racket','shuttle',.46,[55,25,-30,-45,65,95],[.23,.17,.16,.26]),
  chuanmen: clip('伏身探路 → 推掌钻门 → 收腿站稳','leap','feet','door',.34,[95,70,-45,138,65,95],[.25,.14,.25,.38]),
  huanzuo: clip('回头找座 → 双臂换向 → 侧步落座','focus','hand','door',.42,[125,65,82,145,25,95],[-.08,.08,.17,.68]),
  feibai: clip('提锋蓄笔 → 侧腕飞白 → 悬腕收锋','sweep','racket','ink',.44,[145,85,100,140,-18,65],[.09,.06,.14,.68]),
  liubai: clip('收笔侧身 → 仰身避让 → 回腰提笔','sweep','racket','ink',.30,[90,75,-35,132,45,100],[-.25,.08,.21,-.75]),
  luokuan: clip('抬腕蘸墨 → 俯身落印 → 提笔离纸','place','racket','ink',.44,[115,65,-18,82,55,115],[.20,.13,.16,.35]),
  ouzhou: clip('收球沉髋 → 交叉变向 → 跨步站定','leap','feet','ball',.29,[110,70,28,112,60,80],[.20,.14,.28,.70]),
  gongdan: clip('屈肘托球 → 双臂送板 → 展掌跟随','place','hand','ball',.42,[32,30,62,72,125,132],[-.08,.09,.14,.35]),
  kongjie: clip('沉膝看钟 → 举臂蓄势 → 挺胸待攻','focus','hand','ball',.40,[45,50,95,110,138,145],[-.14,.10,.13,.28]),
  lingxin: clip('拢指读数 → 伸掌送芯 → 收腕封装','place','hand','panel',.44,[110,65,45,128,12,90],[.10,.07,.12,.32]),
  kuorong: clip('合掌聚雾 → 双臂扬雾 → 沉腕压云','summon','hand','cloud',.48,[70,120,115,55,35,140],[-.09,.06,.10,.40]),
  rongzai: clip('沉肩卸力 → 推掌熔断 → 收臂待反','reach','hand','panel',.38,[115,65,22,112,65,85],[.16,.10,.17,.45]),
  feisuo: clip('屈膝扬索 → 腾空摆荡 → 展臂空翻','leap','hand','star',.40,[42,135,148,54,68,94],[-.11,.13,.24,.46]),
  caiqiu: clip('点步抛球 → 顺势登球 → 轻摆稳身','place','feet','ball',.42,[108,72,-28,44,62,88],[.15,.12,.16,.34]),
  huoquan: clip('振腕起环 → 挥臂燃圈 → 顺势指路','summon','hand','star',.46,[66,128,118,46,56,96],[-.07,.07,.12,.52]),
};

const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => { v=clamp(v); return v*v*(3-2*v); };
const mix = (a,b,u) => a+(b-a)*u;
// Load through the legs, then lead with the free hand. The racket wrist
// arrives last on a sweep, and stays quiet through traps and placements.
const timing={
  sweep:[.19,.39,.63,.058],reach:[.14,.34,.57,.038],leap:[.22,.39,.57,.045],
  summon:[.21,.48,.65,.064],place:[.24,.48,.64,.035],focus:[.24,.52,.69,.026]
};
const passiveProps={
  yihan:'wind',dishui:'water',biaochi:'geoPoint',hudie:'ribbon',zheteng:'pan',yekong:'star',
  jixie:'gear',liansha:'cloud',rizhi:'panel',qiandao:'clock',jihui:'coin',canying:'water',
  kandong:'quote',shihua:'bone',dingzhou:'wing',gongxiu:'paper',lvyue:'film',moyun:'ink',
  qiuyou:'ball',guance:'panel',kejian:'door',jiyao:'paper',wuhou:'leaf',suxieben:'sketchbook',hecai:'star'
};
// A passive is a small accent around play: point at a reading, set a guarded
// base, flick the wrist, or open the free palm. Keep the hitting chain available.
const beats={};
for(const [ids,shape] of [
  ['yihan hudie dingzhou kejian hecai',[58,120,.075,.095,-.16]],
  ['jixie liansha shihua qiuyou',[82,62,.08,.065,.24]],
  ['dishui yekong wuhou canying',[48,135,-.065,.03,-.24]],
  ['rizhi qiandao guance suxieben',[26,94,.04,.025,.17]],
  ['kandong lvyue moyun jiyao',[78,113,-.035,.045,.28]],
  ['jihui zheteng gongxiu biaochi',[102,74,.04,.055,-.18]]
])for(const id of ids.split(' '))beats[id]=shape;
function passiveBeat(id,age){
  if(!passiveProps[id]||age<0||age>=.41)return null;
  const u=age/.41,e=smooth(u/.24)*(1-smooth((u-.32)/.68)),rise=smooth(u/.46);
  const [arm,free,lean,load,turn]=beats[id];
  return {id,passive:true,family:'focus',u,age,e:e*.52,release:rise,recover:1-e,variant:0,
    arm:[mix(46,arm,rise),.92,mix(77,free,rise),.95],lean,crouch:load*e,yaw:turn*e,
    reach:0,step:0,source:'hand',prop:passiveProps[id]};
}
function sample(id, age, stage, gestures) {
  const c=clips[id]; if(!c || age<0)return null;
  const duration=c.duration*(stage && stage!=='cast'?.78:1),u=age/duration;
  if(u>=1-1e-9)return null;
  const [loadAt,contactAt,settleAt,lag]=timing[c.family];
  const weight=smooth(u/Math.min(loadAt,.14))*(1-smooth((u-settleAt)/(1-settleAt)));
  const hip=smooth((u-loadAt+.07)/(contactAt-loadAt));
  const release=smooth((u-loadAt)/(contactAt-loadAt));
  const wrist=smooth((u-loadAt-lag)/(contactAt-loadAt)),lead=smooth((u-loadAt+.055)/(contactAt-loadAt));
  const follow=smooth((u-contactAt)/(settleAt-contactAt)),recover=smooth((u-settleAt)/(1-settleAt));
  // Let the hand finish its arc before the forearm settles back in guard.
  // Use the shortest turn when a clip crosses the -180 / +180 seam.
  const recoil=Math.sin(Math.PI*follow)*weight;
  const wristFollow=smooth((u-contactAt-lag*.5)/(settleAt-contactAt));
  const arc=(a,b,t)=>a+Math.atan2(Math.sin((b-a)*Math.PI/180),Math.cos((b-a)*Math.PI/180))*180/Math.PI*t;
  const second=stage&&stage!=='cast'&&{tianan:[28,32,115,98,65,82],jiaoyan:[120,62,21,153,65,82],fanlun:[-45,-22,139,88,65,82]}[id];
  const puppetCue=id==='jiaoyan'&&(stage==='off'?[35,135,148,32,65,82]:stage==='jump'?[36,48,145,126,65,82]:null);
  const [r0,h0,r1,h1,r2,h2]=puppetCue||second||c.arms, bend=gestures?.[id];
  return {id, family:c.family, age,u,e:weight,release,recover,variant:c.body[3]*.3,
    arm:[arc(arc(r0,r1,wrist),r2,wristFollow)+recoil*c.body[3]*9,mix(1.35,bend?.[2]??.6,release),
      arc(arc(h0,h1,lead),h2,follow),mix(1.1,bend?.[4]??.7,release)],
    lean:c.body[0]*mix(-.35,1,release),crouch:c.body[1]*weight*(1-.76*hip+.29*recoil),
    yaw:c.body[3]*weight*(mix(-.72,.60,hip)-recoil*.19),reach:c.body[2]*weight*release,
    step:c.body[2]*weight*hip,heel:c.body[1]*weight*recoil,source:c.source,prop:c.prop};
}
module.exports={clips,sample,smooth,passiveProps,passiveBeat};
