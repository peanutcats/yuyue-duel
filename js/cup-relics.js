'use strict';
// A separate draw revision keeps existing v5 hands and archived draws replayable.
const current=r=>r?.format==='trial'&&r.rulesVersion===5&&r.relics===1;
const vault=[0,2100,4600,2400,750,135,15];
const temporary={mint:32,cell:40,needle:36,smite:28};
const names={force0:'铁腕',force1:'千钧腕',speed0:'飞步',speed1:'逐电步',aim0:'准星',aim1:'一线穿心',
  tank0:'长息',tank1:'不竭之泉',stride0:'起风',stride1:'惊鸿步',springUp0:'轻身',springUp1:'云梯纵',
  recover0:'吐纳',recover1:'听潮呼吸',touchUp0:'拈羽',touchUp1:'指间流云',stretch0:'展臂',stretch1:'鹤翼长舒',
  mint:'夏日薄荷',cell:'袖珍雷云',needle:'穿心银针',smite:'霹雳一拍',jet:'御风而行',calm:'明镜止水',
  charge:'惊蛰鼓',rallyMed:'不倒翁',redBlade:'焚天双刃',hawk:'鹰击长空',current:'暗潮翻涌',pulse:'星火回路',
  ember:'余烬再燃',tide:'沧海归墟',gDrum:'凯旋战鼓',gChain:'暮鼓晨钟',gStorm:'雷池禁地',gSpring:'流动泉脉'};
// Full replacement text for cards with an additional effect in this draw.
const enhanced={
  mint:'回满体力并解除减速。5 秒内移速提高 15%，体力消耗减半。',
  hawk:'后场长球后的首次跳杀提速 24%，恢复 8 点体力，接下来 2 秒移速提高 20%。每分一次。',
  current:'长球后接短球，下一记长球提速 20%。若先扣杀，则改为免去这次扣杀的基础体力消耗。每分一次。',
  pulse:'放技能后首次完美回球，获得 9 点能量，剩余冷却最长的主动卡少等 6 秒。每分一次。',
  ember:'每场前两次丢分后，下一分首次回球恢复 20 点体力，获得 8 点能量，解除减速并提速 20%，持续 2 秒。',
  charge:'立即获得 22 点能量，下一拍收拍时间减半。',
  calm:'5 秒内接球范围扩大 20%，有效击球时间延长 45%。期间首次完美回球恢复 10 点体力。',
  rallyMed:'立即解除减速，恢复 35 点体力。本分下次救球时再解除一次减速，并让这张卡立即可用。每分一次。',
  redBlade:'本分接下来两次扣杀提速 30%。首杀被接回后，再扣免基础体力消耗，也可改打过网急坠的短球。',
  tide:'在前场和后场各回一球，恢复 18 点体力，获得 8 点能量，接下来 3 秒跑动不耗体力。每分一次。',
  nova:'扣杀被接回后，下次起跳不耗体力。再扣提速 32%，改打短球则真球过网急坠，假球飞向后场。每分一次。',
  redEcho:'体力不足 30 点时回球，恢复 42 点体力、解除减速，所有主动卡立即可用。每场最多两次。',
  gStorm:'扣杀被接回后，接球点周围 1 米形成雷区，持续 2 秒。对方在圈内再接球，损失 9 点体力，0.5 秒内不能跳。每分一次。',
  gChain:'每分第 4 次回球，剩余冷却最长的主动卡立即可用。长球回 10 点体力，短球加 6 点能量，扣杀或平抽收拍快 30%。',
  gPhoenix:'体力不足 18 点且能量至少有 10 点时，救球会耗尽能量，体力恢复到 40 点并解除减速，下次起跳不耗体力。每场一次。',
  gMirror:'完美接回短球后，下一拍按吊球，真球飞回对方上次击球的位置，假球飞向后场。每分一次。',
  poise:'站稳 0.35 秒后显示预计落点，移动或起跳时消失。黑市更容易出现高品质卡。',
};
const stock=[
  ['kite','纸鸢引线',2,2,'每分第一次打短球后，移速提高 18%，持续 2 秒。'],
  ['lantern','落星灯',2,3,'每分第一次完美回球获得 6 点能量。'],
  ['clasp','回风扣',2,4,'每分第一次接回扣杀，解除减速并恢复 12 点体力。'],
  ['salt','海盐糖',2,0,'每分第一次扣杀后，剩余收拍时间缩短 35%。'],
  ['sundial','三更漏',3,3,'每分第 3 次回球，获得 8 点能量并立即收拍。'],
  ['paper','纸上春风',3,1,'每分首次在长球和短球之间切换，下一拍接球范围扩大 18%，有效击球时间延长 50%。'],
  ['jade','青玉关',3,2,'体力不足 45 点时回球，解除减速，接下来 3 秒跑动不耗体力。每分一次。'],
  ['decree','借风令',4,0,'每分第一次接回扣杀，吸取对方最多 12 点体力，并使其 0.65 秒内不能起跳。'],
  ['hourglass','倒悬沙漏',4,4,'体力比这分开始时少了至少 25 点，回球时恢复到原来的体力并立即收拍。每分一次。'],
  ['duet','双生羽契',4,1,'每分首次交替打长短球，获得与对方当前能量等量的能量，最多 12 点。下次起跳不耗体力。'],
  ['eclipse','日蚀棋局',5,1,'一分内用 3 种球路回球，令对方 1 秒内不能跳。自己移速提高 18%，有效击球时间延长 50%，持续 3 秒。'],
  ['rebirth','不死鸟之心',5,4,'体力不足 25 点时回球，回满体力并解除减速，接下来两拍击球后立即收拍。每场最多两次。']
];
const sets=[
  ['bolt','雷动九霄','force0 thunder','每分第一记扣杀提速 16%。'],
  ['mist','雾隐网前','touchUp0 leaf','每分第一次在前场打短球，球一过网就急坠。'],
  ['dew','雨后新芽','tank0 spring','比分落后时，每分第一次回球恢复 12 点体力并解除减速。'],
  ['lens','夜市行家','poise sweetSpot','黑市首张卡至少是传说。每分第一次完美回球恢复 8 点体力。'],
  ['stride','踏雪无痕','speed0 swiftSole','每分第一次接回扣杀，移速提高 18%，持续 2 秒。'],
  ['song','灯火相传','lantern coil','每分第 2 次回球获得 7 点能量。'],
  ['balance','回身燕','stride0 stretch0','每分第一次救球后，下次起跳不耗体力。'],
  ['stream','川流不息','recover0 third ironLung','每分第 3 次回球恢复 12 点体力，接下来 3 秒跑动不耗体力。'],
  ['hunter','猎空追羽','springUp0 jumpSpring hawk','每分第一次跳杀免去扣杀的基础体力消耗。球被接回后，下次起跳也不耗体力。'],
  ['frost','霜落无声','amber switch frost','每分第一次在长球后接短球，真球过网急坠，假球飞向后场。'],
  ['spark','星火燎原','battery comboSpark pulse','每分首次消耗能量放技能，所有主动卡的剩余冷却缩短 10 秒。'],
  ['torch','长夜未央','breath surge ember','丢分后，下一分首次回球让剩余冷却最长的主动卡立即可用，移速提高 18%，持续 2 秒。'],
  ['pearl','潮生明月','kite paper relayStep','每分第一次打短球后，下一记扣杀提速 26%。'],
  ['storm','天雷破阵','force0 thunder flash gStorm','扣杀被接回后，对方 1 秒内不能跳，自己下次起跳不耗体力。每分一次。'],
  ['moon','水月镜花','aim0 cut sweetSpot gMirror','每分前两记短球都会带出一只飞向后场的假球。第一次打出完美短球时恢复 16 点体力。'],
  ['orbit','万里归帆','speed0 coil relayStep tide','每分首次在长球和短球之间切换，回满体力，所有主动卡立即可用。'],
  ['phoenix','浴火重生','tank0 breath iceheart redEcho','体力不足 35 点时回球，回满体力，下次起跳不耗体力。每分一次。']
].map(([id,name,list,effect])=>({id,name,ids:list.split(' '),effect}));
function progress(owned){
  return sets.map(c=>{
    const missing=c.ids.filter(id=>!owned.has(id)),count=c.ids.length-missing.length;
    return {...c,count,missing,active:!missing.length};
  });
}
// A copy of a missing card is never added to the pool. Only the weight of
// that candidate changes. The strongest applicable recipe wins.
function weights(owned){
  const map=new Map();
  for(const c of progress(owned))if(c.count)for(const id of c.missing)
    map.set(id,Math.max(map.get(id)||1,[1,12,6,3][c.missing.length]));
  return map;
}
function draw(list,random,weight){
  let roll=random()*list.reduce((n,id)=>n+weight(id),0);
  return list.find(id=>(roll-=weight(id))<0)||list.at(-1);
}
function decorate(c){
  const id=c.id,cd=temporary[id],name=names[id]||c.name;
  const trade=cd?'冷却 '+cd+' 秒，本场结束后消失。':c.trade;
  const effect=enhanced[id]||c.effect;
  const desc=cd||enhanced[id]?effect+(trade||''):c.desc;
  return {...c,name,desc,effect,
    ...(cd?{kind:'主动·单场',cd,temporary:true,trade,verb:'单场 · '+cd+' 秒'}:{})};
}
module.exports={current,vault,temporary,stock,sets,progress,weights,draw,decorate};

// First two seals inherit the defeated guardian's speciality. The last one
// pays out on the podium itself, since there is no tenth fixture.
const blessing={rookie:6,open:8,masters:10};
const badges={
  net:['燕归','起步加速度','accel'],cannon:['破阵','力量','power'],duo:['双鱼','控球','control'],
  tech:['流火','体力恢复速度','regen'],wall:['磐石','体力消耗','stamCost'],chase:['逐影','移速','move'],
  storm:['雷纹','跳跃','jump'],mirror:['映月','网前手感','touch']
};
function seals(run,stage){
  if(!current(run))return [];
  const list=[];
  for(const round of [3,6,9]){
    const result=run.results[round-1];
    if(!result||result[0]<=result[1])continue;
    const boss=stage(run,round-1).boss;
    const [name,label,stat]=badges[boss.pattern];
    const pct=({rookie:3,open:4,masters:5})[run.series]+(round===6?1:0);
    const delta=stat==='stamCost'?-pct:pct;
    list.push({round,name:name+'章',source:boss.name,stats:round===9?{}:{[stat]:1+delta/100},
      effect:round===9?'冠军宝室保底传说，下届同难度首关 +'+blessing[run.series]+' 点能量':'本届剩余比赛，'+label+(delta>0?'提高 ':'减少 ')+pct+'%。'});
  }
  return list;
}

function install(Y,randomFor,K,stage,pending){
  const picked=r=>r.build.picks.filter(p=>!p.lost&&!p.expired&&p.round!==9);
  const owned=r=>new Set(picked(r).map(p=>p.id));
  const combos=r=>current(r)?progress(owned(r)):[];
  const price=r=>5*(1+(r.build.rolls||[]).filter(x=>x.round===r.results.length&&x.marks).length);
  function paidRoll(r,cost){
    if(!current(r)||!pending(r)||price(r)!==cost)return false;
    (r.build.rolls||=[]).push({round:r.results.length,gold:Y.CupTrial.rewardType(r)==='gold',star:false,marks:cost});
    return true;
  }
  function refresh(data,r,n,cost){
    if(data.run!==r||n!==r.results.length||!(data.progress.marks>=cost)||!paidRoll(r,cost))return false;
    data.progress.marks-=cost;
    return true;
  }
  // Three independent streams for the encounter, merchandise and stake.
  // Reopening a screen or previewing several pairs never rerolls a loss.
  const record=r=>r.build.trades?.find(t=>t.round===r.results.length);
  const unsettled=r=>current(r)&&['fight','prize'].includes(record(r)?.status);
  function offer(r){
    if(!current(r))return null;
    const n=r.results.length,last=r.results[n-1],event=record(r);
    if(n<2||n>8||last[0]<=last[1]||r.toss?.[n]||r.inFlight||pending(r)||event&&!unsettled(r))return null;
    const random=randomFor(r.seed,831,n);
    if(random()>=.32||r.build.trades?.some(t=>t.round===n-1&&t.status!=='skip'))return null;
    const stakes=K.inventory(r);
    if(!stakes.length)return null;
    const roster=Y.CHARS.filter(c=>c.id!==r.hero);
    const opp=roster[Math.floor(random()*roster.length)],level={rookie:'normal',open:'hard',masters:'nightmare'}[r.series];
    const kit=Y.rivalKit(opp.id,level,random);
    const bag=owned(r),boost=weights(bag),roll=randomFor(r.seed,832,n);
    const expert=bag.has('poise'),guarantee=expert&&bag.has('sweetSpot');
    const pool=stock.map(c=>c[0]).filter(id=>!bag.has(id));
    if(pool.length<3)return null;
    const hand=[];
    while(hand.length<3){
      const v=roll()-(expert?.08:0);
      const tier=v<.04?5:v<.24||(!hand.length&&guarantee)?4:v<.67||!hand.length?3:2;
      let options=pool.filter(id=>K.spec(id).tier===tier);
      if(!options.length)options=pool.filter(id=>K.spec(id).tier>tier);
      if(!options.length)options=pool;
      const pick=draw(options,roll,id=>boost.get(id)||1);
      hand.push(pick);pool.splice(pool.indexOf(pick),1);
    }
    return {round:n,opponent:opp.id,level,kit,hand,expert,guarantee,stakes,status:event?.status||'offer'};
  }
  function begin(r,n,skip=false){
    if(r.results.length!==n||record(r)||!offer(r))return false;
    (r.build.trades||=[]).push({round:n,status:skip?'skip':'fight'});
    return true;
  }
  function finish(r,n,score){
    const t=record(r);
    if(!t||t.round!==n||t.status!=='fight')return false;
    const info=offer(r);
    if(!info)return false;
    t.score=score.slice();
    if(score[0]>score[1])t.status='prize';
    else{
      t.status='lost';
      const stakes=info.stakes;
      const id=stakes[Math.floor(randomFor(r.seed,833,n)()*stakes.length)];
      t.lost=id;
      picked(r).find(p=>p.id===id).lost=true;
      const deck={...r.build.equipped};delete deck[id];
      r.build.equipped=deck;r.build.tactic=K.status(r).active;
    }
    return true;
  }
  function take(r,n,pair,meta){
    const t=record(r);
    if(t?.status!=='prize'||t.round!==n||!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1])return false;
    const info=offer(r);
    if(!info||!pair.every(id=>info.hand.includes(id)))return false;
    t.status='taken';t.pair=pair.slice();
    for(const id of pair){
      r.build.picks.push({id,round:n,market:true});
      K.receive(r,id);
      if(meta&&!meta.found.includes(id))meta.found.push(id);
    }
    return true;
  }
  function replay(r,row,official){
    if(!row||!['skip','fight','lost','prize','taken'].includes(row.status))return;
    if(row.status!=='skip'&&row.status!=='fight'&&(!official(row.score,7)||(row.score[0]<row.score[1])!==(row.status==='lost')))return;
    if(!begin(r,row.round,row.status==='skip'))return;
    if(row.status==='skip'||row.status==='fight')return;
    if(finish(r,row.round,row.score)&&row.status==='taken')take(r,row.round,row.pair);
  }
  function expire(r,n){
    if(!current(r))return;
    for(const p of r.build.picks)if(p.round===n&&temporary[p.id])p.expired=true;
  }
  return {...module.exports,blessing,combos,seals:r=>seals(r,stage),picked,owned,price,paidRoll,refresh,
    record,offer,unsettled,begin,finish,take,replay,expire};
}
module.exports.install=install;
