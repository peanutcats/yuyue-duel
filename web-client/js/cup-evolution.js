'use strict';
// v5 trial rewards. Rare slots are drawn independently before choosing a
// compatible card. Keep this stream separate from opponents, gates and rolls.
module.exports=function evolution(Y,base,randomFor){
  const relic=require('./cup-relics');
  const current=r=>r?.rulesVersion===5;
  const odds=[[4900,3000,1500,530,60,9,1],[0,4900,3900,1050,127,21,2]];
  const tiers=['普通','罕见','稀有','史诗','传说','远古','神级'];
  const colors=['#e4ecf2','#70efad','#65beff','#d198ff','#ffda69','#ff706e','#7cfbff'];
  const cards=Object.create(null);
  const tags=['power','trick','endure','arcane','gambit'];
  const icons=['bolt','eye','steps','spark','shield'];
  function add(id,name,tier,tag,effect,extra={}){
    cards[id]={id,name,tier,kind:'被动',tags:[tags[tag]],price:1,icon:icons[tag],verb:'被动能力',effect,trade:'',...extra};
  }
  for(const [id,name,tag,stat,change] of [
    ['force','腕力',0,'power',5],['speed','疾跑',2,'move',5],['aim','控球',1,'control',7],
    ['tank','耐力',2,'stamCost',-6],['stride','爆发步',4,'accel',8],['springUp','弹跳',0,'jump',5],
    ['recover','呼吸法',3,'regen',9],['touchUp','巧手',1,'touch',7],['stretch','延展',4,'reach',4]
  ])for(let i=0;i<2;i++){
    const n=i?Math.round(change*1.65):change;
    add(id+i,(i?'精练·':'')+name,i,tag,({power:'击球力量',move:'移动速度',stamCost:'体力消耗',accel:'起步加速度',jump:'起跳速度',regen:'体力恢复',control:'控球精准度',reach:'接球范围',touch:'网前手感'})[stat]+(n>0?'提高 ':'减少 ')+Math.abs(n)+'%。',
      {kind:'属性',verb:'全场生效',stats:{[stat]:1+n/100}});
  }
  add('flash','闪电重杀',2,0,'每分第一次在空中打出完美扣杀，球速提高 18%。');
  add('amber','琥珀拍面',1,1,'每分第一次在长球后接短球，短球一过网就急坠。');
  add('relayStep','踏浪',1,2,'每分第一次接回扣杀，移速提高 20%，持续 1.6 秒。');
  add('forkSpark','折光电弧',2,3,'一分内用长球、短球、扣杀、平抽中的任意 3 种回球，获得最多 10 点能量。');
  add('iceheart','冰心',2,4,'比分落后时，每分第一次救球解除减速，恢复 14 点体力。');
  add('hawk','猎鹰俯冲',3,0,'在后场打长球后，下次跳杀提速 24%，恢复 8 点体力。每分一次。');
  add('current','暗流',3,1,'长球后接短球，下一记长球提速 20%。每分一次。');
  add('pulse','脉冲回路',3,3,'放技能后第一次完美回球，获得 9 点能量。每分一次。');
  add('ember','余烬',3,4,'每场前两次丢分后，下一分首次回球恢复 20 点体力，获得 8 点能量。');
  add('nova','赤霄连斩',5,0,'扣杀被接回后，下次起跳不耗体力，下一记扣杀提速 32%。每分一次。');
  add('tide','沧海回澜',5,2,'一分内在前场和后场各回一球，恢复 18 点体力，获得 8 点能量。每分一次。');
  add('redEcho','朱雀逆羽',5,4,'体力不足 30 点时回球，恢复 42 点体力并解除减速。每场最多两次。');
  add('aurora','天羽降临',6,1,'每分首次在长球和短球之间切换，回满体力，获得最多 12 点能量，下一记扣杀提速 35%。');
  add('zenith','万象归一',6,3,'每分第一次完美回球获得最多 12 点能量。之后每次换一种球路，恢复 8 点体力，球速提高 20%。');
  function active(id,name,tier,tag,cd,effect){
    add(id,name,tier,tag,effect,{cd,active:true,kind:cd?'主动·永久':'主动·一次',verb:cd?'冷却 '+cd+' 秒':'用后销毁',
      ...(!cd?{tags:[],price:0}:{}),trade:cd?'冷却 '+cd+' 秒。':'用一次后消失。'});
  }
  active('mint','薄荷水',0,2,0,'立即回满体力并解除减速，接下来 5 秒移速提高 15%。');
  active('cell','储电罐',1,3,0,'立即获得 60 点能量。');
  active('needle','定心针',1,1,0,'8 秒内接球范围扩大 35%，有效击球时间延长 80%。本分下一记扣杀提速 30%。');
  active('jet','追风步',2,2,23,'4 秒内移速提高 24%，起步加速度提高 35%。');
  active('smite','雷击',2,0,0,'立即恢复 30 点体力，本分下一记扣杀提速 50%。');
  active('calm','明镜',3,1,28,'5 秒内接球范围扩大 20%，有效击球时间延长 45%。');
  active('charge','战鼓',3,3,32,'立即获得 22 点能量。');
  active('rallyMed','不屈',4,4,34,'立即解除减速，恢复 35 点体力。');
  active('redBlade','焚天',5,0,26,'本分接下来的两记扣杀提速 30%。');
  for(const [id,name,tier,tag,effect] of relic.stock)
    add(id,name,tier,tag,effect,{relic:true,verb:'被动能力'});
  // Every native skill can specialise. A card is bound to the skill already
  // learned and never changes the global skill definition or other modes.
  const traits=[
    ['追风','用这招后，移速提高 20%，起步加速度提高 30%，持续 2 秒。',2,'yuyue tafeng chaolai tongyin tangqiu pingyi jindou chuanmen huanzuo dianbu jieli_jump liubai ouzhou nuoxiang feisuo'],
    ['借力','用这招后，本分下一记扣杀提速 20%。',0,'huichao zipao diban baozi zhongli jiepan yimo weichui bianpai jiaban yipai luokuan kongjie gaifeng'],
    ['续阵','每分第一次用这招后，下一次亲手回球恢复 14 点体力。',2,'fengkou fanshe hongxian jiewang yueliang xingmen shensuo xuanpai dangteng haomao fuzhi yueqiu qiquan jibei gongwei tianan jiaoyan fanlun qianhua xingyin caiqiu huoquan'],
    ['灵犀','用这招后，第一次完美回球获得 7 点能量。每分一次。',3,'jieli zangshu yati shuangji ganggan jingxiang meida shuizhong jiezou tingyixia biaozhi tongqin sanbu jingmo feibai lingxin kuorong rongzai luchao jiebi'],
    ['轻羽','用这招后的 2.5 秒内，有效击球时间延长 30%。',1,'huiguo youyou dixia'],
    ['打板变线','这招托球后，补一记短球会过网急坠，改用扣杀则提速 18%。',1,'gongdan']
  ];
  for(const [verb,effect,tag,list] of traits)for(const id of list.split(' ')){
    add('art:'+id,verb,2,tag,effect,{kind:'拓展',verb:'招式分支',skill:id,branch:traits.findIndex(r=>r[0]===verb)});
    add('flow:'+id,'回旋',1,3,'每分首次消耗能量用这招，恢复 6 点体力。下一拍收拍时间缩短 25%。',{kind:'拓展',verb:'招式强化',skill:id});
  }
  function tier(id){
    const k=id.split(':')[0],c=base[k==='craft'?id.split(':')[1]:k];
    return cards[id]?.tier??(k==='learn'?1:k==='craft'?3:c?.price===3?4:c?.price===2?2:
      ['leaf','switch','tuning','phantomDrop','shock','follow','thrift','echo','battery','frost','thunder','coil','netTrap','jumpSpring'].includes(k)?1:0);
  }
  function decorate(c){
    const t=tier(c.id),add=cards[c.id],bound=add?.skill;
    const kind=add?.kind||(c.id.startsWith('learn:')?'学招':c.id.includes(':')?'拓展':c.kind==='契约'?'被动·契约':'被动');
    const name=bound?Y.SKILLS[bound].short+'·'+add.name:c.name;
    const text=bound?add.effect.replace('这招','「'+Y.SKILLS[bound].name+'」'):null;
    return {...c,name,kind,price:0,tier:t,role:tiers[t],roleColor:colors[t],icon:bound||add?.icon||c.icon,
      ...(text?{effect:text,desc:text}:{})};
  }
  function drawTier(rand,vault,run){
    let n=rand()*10000;
    for(const [t,w] of (vault&&relic.current(run)?relic.vault:odds[+vault]).entries())if((n-=w)<0)return t;
    return 6;
  }
  function draft(run,n,pool,learn,skills,vault,rolls,intent,getTags){
    const modern=relic.current(run);
    const owned=new Set(run.build.picks.filter(p=>!p.lost&&!p.expired).map(p=>p.id));
    const weights=modern?relic.weights(owned):null;
    const ids=[...pool,...Object.keys(cards).filter(id=>!cards[id].skill||skills.includes(cards[id].skill))]
      .filter(id=>!owned.has(id)&&(modern||!cards[id]?.relic));
    const groups=tiers.map(()=>[]);
    for(const id of ids)groups[tier(id)].push(id);
    const count=t=>[...owned].filter(id=>getTags(id).includes(t)).length;
    let last=[];
    for(let pass=0;pass<=rolls;pass++){
      const random=modern?randomFor(run.seed,(vault?30000:10000)+pass,n):randomFor(run.seed,(vault?520:490)+pass,n),hand=[];
      // The first normal hand includes a separate learn slot, not a rarity roll.
      if(!vault&&learn.length&&(n===1||!skills.length||random()<.34)){
        const fresh=learn.filter(id=>!last.includes(id));
        const from=fresh.length?fresh:learn;
        hand.push(from[Math.floor(random()*from.length)]);
      }
      while(hand.length<3){
        const slot=hand.length,t=Math.max(modern&&n===9?4:0,drawTier(random,vault,run));
        let options=[];
        for(let j=t;j>=0&&!options.length;j--)options=groups[j].filter(id=>!hand.includes(id));
        if(!options.length)options=ids.filter(id=>!hand.includes(id)&&tier(id)<=2);
        const fresh=options.filter(id=>!last.includes(id));
        if(fresh.length)options=fresh;
        if(modern){
          // Keep all eligible cards in the roll, including an off-school
          // missing piece. Focus and recipe odds multiply within a tier.
          const focus=intent&&slot===1&&count(intent)<4;
          hand.push(relic.draw(options,random,id=>{
            const pref=focus&&getTags(id).includes(intent)?4:
              slot===0&&id.includes(':')?2:slot===2&&cards[id]?.active?3:
              slot===2&&run.build.lanes[n-1]==='elite'&&base[id]?.kind==='契约'?3:1;
            return pref*(weights.get(id)||1);
          }));
          continue;
        }
        const prefer=(fn)=>{const subset=options.filter(fn);if(subset.length)options=subset;};
        if(intent&&slot===1&&count(intent)<4)prefer(id=>getTags(id).includes(intent));
        else if(!slot&&skills.length&&random()<.48)prefer(id=>id.includes(':'));
        else if(slot===2&&random()<.52)prefer(id=>cards[id]?.active);
        else if(slot===2&&run.build.lanes[n-1]==='elite')prefer(id=>base[id]?.kind==='契约'||id.includes(':'));
        else if(slot===1)prefer(id=>getTags(id).some(t=>count(t)===1||count(t)===3));
        hand.push(options[Math.floor(random()*options.length)]);
      }
      last=hand;
    }
    return last;
  }
  return {current,tiers,colors,cards,odds,decorate,tier,draft,drawTier};
};
