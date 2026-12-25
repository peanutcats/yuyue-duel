'use strict';
module.exports=function createCupTrial(Y,{randomFor,shuffle,styles}){
  const format={id:'trial',name:'羽冠试炼',size:16,fixedCourt:'2d',info:'三幕九关 · 选卡构筑 · 挑战馆主'};
  const acts=['街区开场','港湾追风','羽冠之夜'];
  const bosses=[
    {name:'网前哨兵',style:0,tip:'移速 +12%，擅长短发抢网。先打深球拉开，再放网得分。'},
    {name:'港湾重炮',style:1,tip:'力量 +16%，擅长跳杀。压低球路，用短吊逼其上网。'},
    {name:'双面馆主',style:2,tip:'前半局守底线，8 分后变阵抢网且移速 +12%。'},
  ];
  const starters=Y.CHAR_STARTERS?[...Y.CHAR_STARTERS]:['dingding','canglan','lingfeng'];
  const oldGoals={
    lingfeng:['wins',1,'赢下锦标赛对局'],ruibao:['rally',6,'单回合连续拍数'],ranran:['perfect',3,'单场完美击球'],
    houzi:['smashes',2,'单场扣杀'],canglan:['best',3,'羽冠试炼连过关数'],lu:['upgrades',1,'累计选择专属技能强化'],
    laochen:['wins',5,'赢下锦标赛对局'],xingxing:['elites',1,'击败精英选手'],bobo:['risks',1,'累计选择契约卡'],
    miaomiao:['best',4,'羽冠试炼连过关数'],mage:['upgrades',3,'累计选择专属技能强化'],nan:['best',6,'羽冠试炼连过关数'],
    zhuzhu:['best',9,'羽冠试炼连过关数'],sun:['elites',3,'击败精英选手'],dong:['bosses',5,'累计击败馆主'],
    linyu:['wins',12,'赢下锦标赛对局'],muqiu:['risks',3,'累计选择契约卡'],xiaoguan:['champions',2,'用不同角色通过羽冠试炼'],
    zhu:['braveBest',3,'佩戴勇者勋章连过关数'],guoge:['braveBest',6,'佩戴勇者勋章连过关数'],tianchu:['braveBest',9,'佩戴勇者勋章连过关数'],
  };
  const goals={
    muqiu:['riskBoss',3,'携带契约卡在试炼击败馆主'],
    linyu:['champions',3,'用 3 位不同角色通关羽冠试炼'],
    xiaoguan:['distinctBoss',4,'公开/大师赛通试炼且击败4类馆主'],
    tianchu:['braveBest',9,'佩戴勇者勋章通关羽冠试炼'],
  };
  const statKeys=['wins','rally','perfect','smashes','best','upgrades','elites','risks','bosses','braveBest','braveCrowns',
    'routeWins','polePoints','rollPoints','boardPoints','netWins','smashWins','castsWon','twoSkillWins','riskWins',
    'varietyWins','comeback','riskBoss','goldWins','distinctBoss'];
  const talentDefs=[
    {id:'agility',name:'强体健步',icon:'steps',color:'#9ee4b8',max:6,costs:[20,40,65,95,130,175],desc:lv=>`移速 +${lv*2}%，体回 +${lv*4}%`+(lv>=6?' · 启动+6% · 够球+6%':lv>=3?' · 启动+6%':'')},
    {id:'strike',name:'重拍蓄力',icon:'bolt',color:'#ff9680',max:6,costs:[20,40,65,95,130,175],desc:lv=>`力量 +${lv*2+(lv>=6?5:0)}%，控球 +${lv*2}%`+(lv>=3?' · 体耗-5%':'')},
    {id:'spark',name:'先声夺人',icon:'spark',color:'#86dcff',max:6,costs:[18,36,60,90,125,165],desc:lv=>`开局 +${lv*5+(lv>=6?10:0)} 能量`+(lv>=3?' · 体回+6%':'')},
    {id:'reroll',name:'运筹帷幄',icon:'retry',color:'#d5afff',max:6,costs:[25,50,80,115,155,200],desc:lv=>`每届换牌 ${1+lv} 次`+(lv>=6?' · 控球+4% · 移速+4%':lv>=3?' · 控球+4%':'')},
    {id:'vault',name:'光门感召',icon:'star',color:'#ffcf76',max:6,costs:[25,50,80,115,155,200],desc:lv=>`光门概率 +${lv*5}%`+(lv>=6?' · 够球+4% · 力量+4%':lv>=3?' · 够球+4%':'')},
    {id:'amulet',name:'羽冠护符',icon:'shield',color:'#8ae8cf',max:6,costs:[28,55,88,125,168,220],desc:lv=>lv?`体力<${lv>=6?40:30}回 ${6+lv*6} 体 +${3+lv*3} 能`+(lv>=3?' · 体耗-4%':''):'每场首次体力 <30 时自动回气'},
  ];
  const milestones=[{need:8,reward:30,name:'初识秘典'},{need:18,reward:50,name:'流派初成'},{need:30,reward:80,name:'百战宗师'},{need:45,reward:120,name:'羽冠全书'}];
  const count=v=>Number.isSafeInteger(v)&&v>0?Math.min(v,999999):0;
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  // 试炼进度按系列赛分桶记录。全局 best / braveBest / braveCrowns 仍保留，
  // 它们继续驱动球员解锁条件，排行榜分别读取各系列的进度。
  const seriesIds=['rookie','open','masters'];
  const seriesBucket=raw=>{const out={};for(const id of seriesIds){const s=raw&&own(raw,id)?raw[id]:null;
    out[id]={best:Math.min(9,count(s?.best)),braveBest:Math.min(9,count(s?.braveBest)),braveCrowns:count(s?.braveCrowns)};}return out;};
  const cleanTalents=raw=>{const t={};for(const d of talentDefs)t[d.id]=Math.max(0,Math.min(d.max,raw&&Number.isInteger(raw[d.id])?raw[d.id]:0));return t;};
  const hasAnyTalent=t=>!!t&&talentDefs.some(d=>(t[d.id]||0)>0);
  const cards={};
  const card=(id,name,kind,desc,icon,stats)=>{cards[id]={id,name,kind,desc,icon,stats};};
  card('cut','切羽','球路','回球 28% 概率干扰对手，使其接球质量 -22%。','racket');
  card('leaf','落叶切吊','球路','打短球时，有 32% 的机会让球刚过网就急速下坠。','pin');
  card('frost','薄冰网带','球路','短球 35% 概率减速对手 0.8 秒。','pin');
  card('thunder','雷鸣重扣','球路','扣杀 38% 概率额外消耗对手 14 体力。','bolt');
  card('spring','后场泉眼','球路','长球 40% 概率回复 14 体力。','retry');
  card('coil','拍柄线圈','球路','回球 25% 概率额外 +8 能量。','spark');
  card('third','三拍一息','步法','同一分内每接回 3 球，恢复 12 体力。','steps');
  card('switch','长短交织','球路','长短球交替回击，每次 +6 能量。','map');
  card('rescue','绝境托球','步法','接杀或救低球时，回 8 体力、+4 能量。','racket');
  card('poise','稳握拍柄','步法','控球 +10%，够球范围 +6%。','target',{control:1.10,reach:1.06});
  card('footwork','交叉步','步法','移速 +8%，启动 +10%。','steps',{move:1.08,accel:1.10});
  card('breath','场边呼吸','步法','每次失分，额外回复 14 体力。','retry');
  card('battery','热身电池','蓄能','每场开局额外 +20 能量。','bolt');
  const contract=(id,name,benefit,cost,icon,stats)=>{card(id,name,'契约',benefit+'，'+cost+'。',icon,stats);Object.assign(cards[id],{benefit,cost});};
  contract('glass','薄刃重拍','力量 +23%','够球范围 -12%','bolt',{power:1.23,reach:.88});
  contract('rush','抢网赌约','移速 +18%','体耗 +22%','steps',{move:1.18,stamCost:1.22});
  contract('anchor','定海钉','够球范围 +17%','移速 -10%','pin',{reach:1.17,move:.90});
  contract('sparkDebt','透支发条','每拍额外 +5 能量','每拍多耗 5 体力','spark');
  contract('silk','丝线拍床','控球 +22%','力量 -12%','target',{control:1.22,power:.88});
  card('first','听风截拍','珍藏','单分首个完美回球，对手接球质量 -36%。','eye');
  card('surge','逆风发电','球路','落后或接杀时，每分首次回球恢复 3 体力、获得 3 能量。','bolt');
  card('reserve','第二口气','珍藏','每分首次在体力低于 35 时回球，立即恢复 28 体力。','retry');
  card('counter','卸力弹簧','珍藏','单分首次接杀，立即 +18 能量。','racket');
  card('relay','双拍接力','珍藏','同一分内交替使用两个技能，每次切换获得 12 能量。','retry');
  card('rations','局间补给','珍藏','每次得分，回 16 体力、+6 能量。','star');
  const upgrades={
    thrift:{name:'轻量改装',desc:'释放能耗降低 25%。',icon:'bolt'},
    follow:{name:'压拍追击',desc:'每分首次放技能后，下一拍让对手接球质量降低 32%。',icon:'racket'},
    echo:{name:'余韵回充',desc:'释放后回 14 体力，并返还 6 能量。',icon:'retry'},
    shock:{name:'震场余威',desc:'释放后减速对手 0.55 秒，并削 10 体力。',icon:'spark'},
  };
  const signatures={
    dixia:{name:'上蜡滑道',desc:'贴地滑行速度提高 25%。'},
    shensuo:{name:'超频套管',desc:'每次都伸到 4.2 米，扩大拍头拦网范围。'},
    fanshe:{name:'快装折页',desc:'展开耗时减半至 0.14 秒，在场时间延至 20 秒。'},
  };
  const expedition=require('./cup-expedition')(Y,{randomFor,shuffle,styles},cards);
  const original=Object.values(cards);
  Object.assign(cards,expedition.additions);
  const kit=require('./cup-loadout')(Y,expedition,cards,randomFor,shuffle);
  const evolution=kit.evolution;
  const relics=require('./cup-relics').install(Y,randomFor,kit,stage,run=>pending(run));
  function progress(raw){
    const out={};
    for(const k of statKeys)
      out[k]=count(raw?.[k]);
    out.best=Math.min(9,out.best);out.braveBest=Math.min(9,out.braveBest);
    out.series=seriesBucket(raw?.series);
    out.champions=Y.CHARS.filter(c=>Array.isArray(raw?.champions)&&raw.champions.includes(c.id)).map(c=>c.id);
    out.revision=2;
    out.bossNames=Array.isArray(raw?.bossNames)?[...new Set(raw.bossNames.filter(name=>typeof name==='string'&&name.length<=10))].slice(0,8):[];
    out.distinctBoss=out.bossNames.length;
    out.inherited=Object.keys(oldGoals).filter(id=>{
      if(raw?.revision===2)return Array.isArray(raw.inherited)&&raw.inherited.includes(id);
      const [key,need]=oldGoals[id];return (key==='champions'?out.champions.length:out[key])>=need;
    });
    out.marks=count(raw?.marks);
    if(Array.isArray(raw?.blessings))out.blessings=[...new Set(raw.blessings.filter(id=>Object.hasOwn(relics.blessing,id)))];
    out.found=Array.isArray(raw?.found)?[...new Set(raw.found.filter(id=>evolution.cards[id]))].slice(0,220):[];
    out.mastery=Object.fromEntries(expedition.intents.map(id=>[id,count(raw?.mastery?.[id])]));
    out.talents=cleanTalents(raw?.talents);
    out.discovered=Array.isArray(raw?.discovered)?[...new Set(raw.discovered.filter(id=>typeof id==='string'&&own(cards,id)))].slice(0,Object.keys(cards).length):[];
    out.milestones=Math.min(milestones.length,count(raw?.milestones));
    return out;
  }
  function goal(meta,id,profile){
    if(starters.includes(id))return {open:true,source:'starter',text:'初始角色',shortText:'初始'};
    const p=profile||(Y.Profile?.d?.tournament?.progress===meta?Y.Profile.d:null);
    if(Y.CHAR_CUP_UNLOCKS?.[id]){
      const res=Y.cupCharGoal(meta,id);
      const open=!!(res.open||p?.chars?.includes(id));
      return {...res,open,text:open?'锦标赛限定 · 已解锁':res.text};
    }
    const price=Y.CHAR_PRICES?.[id]||0;
    const open=p?p.chars?.includes(id):!!meta?.inherited?.includes(id);
    const marks=meta?.marks||0;
    if(!open&&Y.charTrialActive(id))return Y.Profile.charStatus(id,p||{tournament:{progress:meta}});
    return {
      open:!!open,source:'marks',price,marks,canAfford:!open&&price>0&&marks>=price,
      text:open?'已解锁':`${price} 羽印兑换`,shortText:open?'已解锁':`${price} 羽印`,
    };
  }
  const orderedIds=()=>[...Y.characterOrder()];
  const roster=(meta,profile)=>orderedIds().filter(id=>goal(meta,id,profile).open);
  function nextCupTarget(meta,profile){
    const locked=(Y.CHAR_CUP_IDS||Object.keys(goals)).map(id=>({id,goal:goal(meta,id,profile)})).filter(x=>!x.goal.open);
    if(!locked.length)return null;
    locked.sort((a,b)=>(b.goal.ratio||0)-(a.goal.ratio||0));
    return locked[0];
  }
  function buyTalent(meta,id){
    const def=talentDefs.find(d=>d.id===id);if(!def||!meta?.talents)return false;
    const lv=meta.talents[id]||0;if(lv>=def.max)return false;
    const cost=def.costs[lv];if((meta.marks||0)<cost)return false;
    meta.marks-=cost;meta.talents[id]=lv+1;return true;
  }
  function nextMilestone(meta){
    const idx=meta?.milestones||0;if(idx>=milestones.length)return null;
    const m=milestones[idx],have=(meta?.discovered?.length||0)+(meta?.found?.length||0);return {...m,index:idx,have,ready:have>=m.need};
  }
  function claimMilestone(meta){
    const m=nextMilestone(meta);if(!m||!m.ready)return 0;
    meta.milestones=m.index+1;meta.marks=(meta.marks||0)+m.reward;return m.reward;
  }
  function newBuild(starter,medal,gear,version=2,talents=null,intent=null){
    const t=!medal&&hasAnyTalent(talents)?cleanTalents(talents):null;
    const it=version===2&&!medal&&expedition.intents.includes(intent)?intent:null;
    return {starter:medal?null:starter,medal,gear:medal?null:Y.cleanGear(gear),picks:[],lanes:Array(version===2?9:3).fill(null),redraw:0,...(version===2?{version}:{}),...(t?{talents:t}:{}),...(it?{intent:it,intentRound:0}:{})};
  }
  // 首位馆主后可改一次主修：新方向只影响之后的保证位，不拆旧牌。
  function canSetIntent(run){
    const n=run?.results?.length;
    return run?.format==='trial'&&run.build?.version===2&&!run.build.medal&&
      !run.toss?.[n]&&!run.build.intentRound&&n>=3&&n<9&&run.results[n-1][0]>run.results[n-1][1];
  }
  function setIntent(run,intent){
    if(!canSetIntent(run))return false;
    const next=intent==='free'?null:intent;
    if(next!=null&&!expedition.intents.includes(next))return false;
    const current=expedition.intentOf(run);
    if(current===(next??null))return false;
    run.build.initialIntent=current;
    run.build.intentRound=run.results.length;
    if(next)run.build.intent=next;
    else delete run.build.intent;
    return true;
  }
  // 报名推荐：三名初始首发各有一句能直接照做的打法，其余球员默认自由构筑。
  const recommendIntent=hero=>hero==='dingding'?'power':hero==='canglan'?'endure':hero==='lingfeng'?'trick':null;
  function buildOf(run){
    const {starter,picks}=run.build,skills=starter?[starter]:[],cardsOwned=new Set(picks.filter(p=>!p.lost&&!p.expired).map(p=>p.id));
    for(const id of cardsOwned)if(id.startsWith('learn:'))skills.push(id.slice(6));
    if(kit.current(run)){
      const deck=run.build.equipped||{};
      const active=kit.valid(run,deck)?Object.keys(deck):[];
      if(evolution.current(run))for(const id of cardsOwned){
        const c=evolution.cards[id];
        if(c?.active&&!c.cd&&!run.build.spent?.includes(id)&&run.build.picks.some(p=>p.id===id&&p.round!==9&&!p.expired))active.push(id);
      }
      return {skills,cards:new Set(active),owned:cardsOwned,tactic:kit.status(run).active};
    }
    return {skills,cards:cardsOwned};
  }
  const synergies=run=>kit.current(run)?kit.synergies(run):run?.build&&(run.format==='trial'||expedition.current(run))?expedition.synergiesOf(buildOf(run).cards):[];

  // 试招只认本人在不同分打出的球。主修影响抽牌，试招可以按下一名对手单独选。
  const forms={
    power:{name:'追身重扣',goal:'打出完美扣杀，或高远后接扣杀',effect:'对手接球质量 −34%'},
    trick:{name:'虚实换位',goal:'高远和吊球连续各打 1 拍',effect:'对手减速 0.55 秒'},
    endure:{name:'百折不回',goal:'同一分内连续回球 3 拍',effect:'回复 14 体力，获得 5 能量'},
    arcane:{name:'借势引流',goal:'放 1 次技能后再回 1 拍',effect:'吸取对手最多 8 能量'},
    gambit:{name:'险中抢拍',goal:'救低球、接扣杀，或丢分后回球',effect:'回复 10 体力，对手接球质量 −25%'},
  };
  const ranks=[{wins:1,name:'入门',marks:8},{wins:4,name:'精通',marks:16},{wins:9,name:'宗师',marks:28}];
  function mastery(meta,id){
    const wins=count(meta.mastery?.[id]),level=ranks.filter(r=>wins>=r.wins).length;
    return {wins,level,title:ranks[level-1]?.name||'未入门',next:ranks[level]||null};
  }
  function practice(run,id,index=run.results?.length||0){
    if(!expedition.current(run))return null;
    const syn=synergies(run),canCast=buildOf(run).skills.length>0;
    const available=tag=>expedition.intents.includes(tag)&&(tag!=='arcane'||canCast);
    const best=syn.filter(s=>s.count&&available(s.id)).sort((a,b)=>b.count-a.count)[0];
    const selected=[id,run.discipline,expedition.intentOf(run),best?.id,recommendIntent(run.hero),'endure'].find(available);
    const focus=syn.find(s=>s.id===selected);
    const pair=focus.level>0&&syn.some(s=>s.id!==selected&&s.level>0);
    const target=Y.Tournament.targetOf(run,index)===7?2:3;
    return {...forms[selected],id:selected,target,marks:target*2,ready:!kit.current(run)&&(focus.level===2||pair),dual:!kit.current(run)&&pair&&focus.level<2};
  }
  function setPractice(run,id){
    if(!expedition.current(run)||Y.Tournament.tossOf(run,run.results.length)||pending(run)||
       Y.Tournament.view(run).rank||practice(run,id).id!==id)return false;
    run.discipline=id;
    return true;
  }
  function recordPractice(meta,run,match){
    const track=match.cupEffects?.practice;
    if(!track||!expedition.current(run))return 0;
    const form=practice(run,null,run.results.length-1);
    if(form.id!==track.id||track.target!==form.target)return 0;
    const done=Math.min(track.target,count(track.done)),won=match.winner===0&&done===track.target;
    const next=mastery(meta,track.id).next;
    let bonus=0,promotion=null;
    if(won){
      meta.mastery[track.id]=count(meta.mastery[track.id]+1);
      if(next&&meta.mastery[track.id]===next.wins)promotion=next;
      bonus=track.target*2+(promotion?.marks||0);
    }
    match.tournament.practice={id:track.id,done,target:track.target,won,promotion,bonus};
    return bonus;
  }
  // 三档难度只给胜场加成，连续败局不放大补贴。
  function prize(run,stage,rank=0){
    const trial=run.format==='trial';
    const base=trial?(stage.boss?35:stage.elite?20:12):10;
    const scale=expedition.current(run)?({rookie:1,open:1.2,masters:1.4})[run.series]:1;
    const crown=rank===1?(trial?50:20)+(run.build.medal?(trial?40:15):0):0;
    return Math.round((base+crown)*scale);
  }
  const maxRedraws=run=>run?.build?1+(run.build.medal?0:(run.build.talents?.reroll||0)):0;
  const usedRedraws=run=>!run?.build?[]:kit.current(run)?(run.build.rolls||[]).map(r=>r.round):Array.isArray(run.build.redraws)?run.build.redraws:run.build.redraw?[run.build.redraw]:[];
  const redrawsLeft=run=>Math.max(0,maxRedraws(run)-(kit.current(run)?(run.build.rolls||[]).filter(r=>!r.marks).length:usedRedraws(run).length));
  const wasRedrawn=(run,n)=>usedRedraws(run).includes(n);
  const skillCards={
    yuyue:'朝低球飞扑，拍头碰到球就自动救起，回球过网后急坠。',
    tafeng:'10 秒内移速提高 25%。在空中再按跳跃可多跳一次，落地后重置。',
    fengkou:'布下持续 8 秒的风道。来球穿过时变向，你穿过时加速。',
    chaolai:'己方场地积水 8 秒，落在界内的来球会弹起，让你再补一拍。',
    tongyin:'向网前推出一道浪，托高来球、加速出球，击退并减速碰到浪的对手。',
    huichao:'让已过网的来球原路倒飞，再按一次让球慢下来，方便补拍。',
    fanshe:'放下反射板，让碰到的球沿已展开的板依次弹射加速。第二块板不耗能量。',
    zipao:'下一拍从最高的折点向下压球。没有折点时，改打快速平抽。',
    pingyi:'在脚下架起棱镜，持续 7 秒。穿过棱镜的来球变成彩虹球。',
    tangqiu:'向前轻跳抢位。4 秒内再按一次，可免费追球或折返。',
    hongxian:'甩出丝带把球拉到拍前。再按一次放短球，向前推则挑到后场。',
    jiewang:'在网前织出持续 9 秒的蝶网，托起低球，并改变接下来两拍轻球的路线。',
    diban:'把球砸向地面，弹起时震出冲击波。再按一次可选择打长球或短球。',
    huiguo:'标记刚打出的球，在球被接回前再按一次，把球收回拍前重新打。',
    baozi:'投出肉包，裹住羽球让它减速。回球后再按一次，肉包炸开，球随之变线。',
    yueliang:'放下一轮月亮，8 秒内可抓住来球。再按一次，球就沿月亮边缘高速飞出。',
    xingmen:'放下相通的两扇星门。球进入一扇门，0.4 秒后从另一扇门减速飞出。',
    zhongli:'让带有重力标记的球过网后短暂上飘，并扩大月亮的捕球范围。再按一次关闭。',
    shensuo:'朝选定方向伸出长拍拦球。伸出后再按一次，可扫击或收回。',
    xuanpai:'双头球拍绕身旋转 2.4 秒，持续拦截过网的来球，同时提高移速。',
    youyou:'下一次回球会带上飞轮。球过网后再按一次，收线把球拉到网前。',
    jindou:'驾云追到击球点。回球后 4 秒内，再按一次可以免费追球。',
    dangteng:'布下持续 6 秒的藤弓。来球越快，弹回越快。点按放短，后拉再按挑深。',
    haomao:'召出小猴巡场 12 秒。再按一次让它挥拍，最多代接 3 球。',
    fuzhi:'留下跟你一起跳跃和挥拍的复制体。再按一次可与它换位。',
    jieli:'让离球更近的一方把球垫给另一方。没有复制体时，把球垫给自己。',
    zangshu:'放出一只落地会反弹的假球，掩护真球。',
    yati:'把对方接下来的两次回球改成方便你进攻的高球。点按送到中后场，后推送到网前。',
    yueqiu:'派出投影到选定半场追球。到位后再按一次截球，最多代接两拍。',
    shuangji:'在对方场地铺冰 10 秒，使踩在冰面上急停或转向的球员打滑。',
    ganggan:'花 100 金币押这一分。赢下这分最多拿回 300 金币，输掉则不返还。',
    jiepan:'花 60 金币撒出 3 个红包。踩到红包的球员会停下捡钱。',
    qiquan:'花 50 金币打出金砖球，震退接球者。这一拍直接得分再赚 200 金币。',
    jingxiang:'接下来两次亲手回球时，每次都会同时飞出一只真球和两只假球。',
    meida:'先做假动作，接住来球后打出假球，把真球轻轻垫在身前等你补拍。',
    shuizhong:'让已过网的球中途变线，同时放出一只沿原路线飞行的假球。',
    jiezou:'隐身 6 秒，召出幻象守场。幻象第一次救球后，你的下一拍更准并恢复 8 点体力。',
    tingyixia:'接下来两拍，高远球或吊球过网后会绕开对方站位，飞向空当。',
    biaozhi:'在对面场地放下标志桶，挡住地面跑动的球员。',
    jibei:'脚下升起高台，持续 12 秒。站在台上击球更稳、打得更远，猎航时可多接一球。',
    yimo:'展翼升空，自动调整高度追球。能在空中回球两次，从高台起飞时可回球 3 次。',
    weichui:'8 秒内，接下来两次亲手回球都能用骨尾把球挑高或向下压。',
    dianbu:'在地面或空中滑步抢位，积攒旋力。滑步可连续变向，触发流转还能多滑一步。',
    bianpai:'接下来两拍，球过网后会突然飘向底线，或在网前急坠。',
    jieli_jump:'转身跳高，在空中能接到更高的球。再按一次可俯冲抢球。',
    tongqin:'接下来两拍扩大接球范围，让回球更稳。按击球键可选择扣杀、放短或挑高。',
    gongwei:'把接下来两拍折成纸镖，让球在空中减速更慢，过网后仍能快速前冲。',
    jiaban:'给接下来两拍装上纸翼。球过网后先滑翔，再收翼下坠。',
    sanbu:'预计落在己方界内的来球靠近时会减速，给你更多时间跑到击球点。',
    yipai:'调整接下来两拍的落点深浅，保留原来的高远、吊球或扣杀拍法。',
    jingmo:'接下来两拍，球刚飞出时速度正常，快过网时突然沿原路线加速。',
    feibai:'接下来两次回球，球在飞行途中会隐身，最长 0.26 秒。',
    liubai:'滑步追球并留下残影，够到球时自动回击并放出假球。2 秒内再按可免费闪回原位。',
    luokuan:'下次稳稳接住球时，把落点压到边线附近或紧贴球网。',
    ouzhou:'落地后连续大步切入。每走一步，下一拍都能更稳地打向空当。',
    gongdan:'放下持续 7 秒的篮板。落向篮板的球会高高弹起，让你再补一拍。',
    kongjie:'开启 5 秒倒计时。越接近倒计时结束时击球，球速越快，落点越准。',
    lingxin:'接下来两次亲手回球都附带过载，消耗对方体力，让对方回球变慢。',
    kuorong:'在对面场地放出迷雾，持续 8 秒。你打过网的高球会藏进雾里。',
    rongzai:'立即结束收拍，解除部分不利状态。下一次亲手回球时，接球范围扩大。',
    dixia:'让低球贴地滑过网底。滑行中再按一次，球会朝所选方向弹起。',
    chuanmen:'距网 3 米内落地时钻到对方半场。抢打一拍后自动回到己方半场。',
    huanzuo:'在对方脚下画出粉笔框。0.6 秒后，把还在框里的人移到新位置。',
    tianan:'前后拖动技能键选择终点。松手放出纸车，沿途垫起低球。',
    jiaoyan:'放下纸偶。纸偶乘车移动或被翻板弹起时会自动截球，最多两拍。',
    fanlun:'放下能翻动两次的戏台，弹起己方球员或机关，把低球垫给你。',
    luchao:'打满 3 拍后，按花谱种出 10 种植物中的一种。相同拍法换顺序也能种出同一种植物。',
    qianhua:'种下一株大嘴花。用球拍把它打过网，落地后它会扎根并咬住靠近的球员。',
    xingyin:'打满 3 拍后，在对方场地依次放下 3 根藤蔓，抓住飞进范围的球员。',
    nuoxiang:'对方朝画像移动时，把人拉回画中的位置。也能拖动技能键直接挪动对方。',
    jiebi:'走到己方紫色影点后点按，变成对方球员，借用其已装备的主动技能。',
    gaifeng:'写生记下拍法后，可提前指定或在球飞行时改写对方回球的拍法和路线。',
    feisuo:'攀上飞索荡向来球。途中松开飞索可空翻，在空中停留更久并强化下一拍。',
    caiqiu:'召出彩球 14 秒。踩上去能跑得更快、跳得更高。彩球会垫起低球，也能踢进火圈点燃。',
    huoquan:'架起火圈。穿圈时带火冲刺，穿圈的球也会加速。火圈可免费移动两次。',
  };
  const skillText=id=>skillCards[id]||Y.SKILLS[id]?.desc?.replace(/[{}]/g,'')||'';
  function describe(id,run){
    if(!id||typeof id!=='string')return {id:'',name:'待选增益',kind:'基础',icon:'spark',tags:[],desc:''};
    if(kit.current(run)&&kit.spec(id)){
      const c=evolution.current(run)?evolution.decorate(kit.describe(id)):kit.describe(id);
      return relics.current(run)?relics.decorate(c):c;
    }
    if(own(cards,id))return cards[id];
    const [type,sk]=id.split(':'),skill=Y.SKILLS[sk];
    if(!skill)return {id,name:'待选增益',kind:'基础',icon:'spark',tags:[],desc:''};
    if(type==='learn'){
      const first=run.build.picks.find(p=>p.id.startsWith('learn:')),awaken=run.build.medal&&(!first||first.id===id);
      const learned={id,price:0,name:skill.name,kind:'主动解锁',icon:sk,cost:skill.cost,tags:expedition.cardTags(id),desc:(awaken?'同时解锁角色被动。':'')+skillText(sk)};
      return evolution.current(run)?evolution.decorate(learned):learned;
    }
    const up=type==='craft'?signatures[sk]:upgrades[type];
    return {id,name:up.name,kind:type==='craft'?'招式进阶':'技能强化',icon:sk,tags:expedition.cardTags(id),desc:'「'+skill.name+'」'+up.desc};
  }
  const tierNames=['easy','normal','hard','nightmare'];
  const levels={rookie:[0,0,1,1,1,1,1,2,2],open:[1,1,2,1,2,2,2,2,3],masters:[2,2,2,2,2,3,2,3,3]};
  function stage(run,i,elite){
    if(run.build?.version===2)return expedition.room(run,i,elite);
    elite??=run.build?.lanes[Math.floor(i/3)]==='elite';
    const act=Math.floor(i/3),pos=i%3,boss=pos===2?bosses[act]:null,fork=pos===1,hardRoute=fork&&elite;
    const rivals=run.entrants.filter(id=>id!==run.hero),opponent=rivals[act*4+(hardRoute?2:pos===2?3:pos)];
    const level=tierNames[Math.min(3,levels[run.series][i]+Number(hardRoute))],rand=randomFor(run.seed,52,i);
    const venue=Y.MATCH_VENUES[(Math.floor(rand()*2)+act*2)%Y.MATCH_VENUES.length];
    const name=boss?boss.name:hardRoute?'精英挑战':fork?'常规球场':'巡回揭幕';
    const kit=Y.rivalKit(opponent,level,randomFor(run.seed,53,act*4+(hardRoute?2:pos)));
    if(!act&&!boss&&!hardRoute)kit[1]=null;
    return {act,boss,fork,elite:hardRoute,opponent,level,venue,kit,name,secondStyle:boss&&act===2?styles[0]:null,target:boss?15:7,tip:boss?.tip||(hardRoute?'精英移速提高 8%，胜后出现珍藏卡。':'')};
  }
  function trialView(run,cup,field){
    const stages=[],rounds=[];
    for(let i=0;i<9;i++){
      const s=stage(run,i),title=(s.chapter||acts[s.act])+' · '+s.name;stages.push(title);
      if(i>run.results.length||(i>0&&run.results[i-1][0]<run.results[i-1][1]))continue;
      if(s.style||s.boss)field[s.opponent].style=s.style||styles[s.boss.style];
      const mine={a:run.hero,b:s.opponent,level:s.level,venue:s.venue,kit:s.kit,score:run.results[i]||null};
      rounds.push({name:title,mine,fixtures:[mine],plans:shuffle(['attack','control','rally','tempo'],randomFor(run.seed,54,i)).slice(0,2),stage:s});
    }
    const last=run.results[run.results.length-1],rank=last&&last[0]<last[1]?-1:run.results.length===9?1:0;
    return {cup,stages,rounds,current:rounds[rounds.length-1],length:9,rank,field,tables:[],afterElimination:[]};
  }
  const isFork=(run,i)=>run.format==='trial'&&i<9&&(run.build.version===2?stage(run,i).fork:i%3===1);
  const laneIndex=(run,i)=>run.build.version===2?i:Math.floor(i/3);
  function rewardType(run){
    const n=run.results.length,last=run.results[n-1];
    if(!run.build||!last||last[0]<=last[1])return null;
    if(!Y.Tournament.view(run).rank&&!run.build.picks.some(p=>p.round===n&&!p.gold&&!p.market))return 'normal';
    if(expedition.gate(run,n)?.open&&!run.build.picks.some(p=>p.round===n&&p.gold))return 'gold';
    return null;
  }
  const pending=run=>!!rewardType(run);
  const starCosts={energy:1,vault:3},starEnergy=18;
  function openingBonus(run){
    const {cards}=buildOf(run);
    const sparkLv=run.build.medal?0:(run.build.talents?.spark||0);
    let bonus=sparkLv*5+(sparkLv>=6?10:0);
    if(relics.current(run)&&run.blessed&&!run.build.medal&&!run.results.length)bonus+=relics.blessing[run.series];
    if(kit.current(run))return bonus;
    for(const [id,n] of Object.entries({battery:20,gFlare:28,bloodEngine:35,gDynamo:24}))if(cards.has(id))bonus+=n;
    return bonus;
  }
  function starGain(run){
    const both=Y.Tournament.view(run).current.stage?.both||0;
    return Math.max(0,Math.min(starEnergy,Y.C.ENERGY_MAX-Y.C.ENERGY_START-openingBonus(run)-both));
  }
  const hasStarWallet=run=>run?.format==='trial'&&run.rewardVersion===2&&run.build?.version===2&&!run.build.medal;
  const starBalance=run=>run.stars-(run.starBuys||[]).reduce((sum,b)=>sum+starCosts[b.kind],0)-
    (kit.current(run)?(run.build.rolls||[]).filter(r=>r.star).length+2*run.build.picks.filter(p=>p.extra).length:0);
  const rollCount=(run,n,gold)=>(run.build.rolls||[]).filter(r=>r.round===n&&!!r.gold===gold).length;
  const cardWallet=run=>kit.current(run)&&!run.build.medal;
  const canExtra=run=>cardWallet(run)&&rewardType(run)==='normal'&&starBalance(run)>=2&&!run.build.picks.some(p=>p.extra);
  const canRoll=run=>pending(run)&&(redrawsLeft(run)>0||cardWallet(run)&&starBalance(run)>=1);
  const canVideoRoll=run=>evolution.current(run)&&run.format==='trial'&&!run.build.medal&&[5,8].includes(run.results.length)&&
    !run.build.videoMarks?.includes(run.results.length)&&
    rewardType(run)==='normal'&&!canRoll(run)&&!(run.build.rolls||[]).some(r=>r.video);
  function videoRoll(run){
    if(!canVideoRoll(run))return false;
    run.build.rolls.push({round:run.results.length,gold:false,star:false,video:true});
    return true;
  }
  const hasStarBuy=(run,round,kind)=>!!run.starBuys?.some(b=>b.kind===kind&&b.round===round);
  function canSpendStars(run,round,kind){
    if(!hasStarWallet(run)||!own(starCosts,kind)||starBalance(run)<starCosts[kind]||hasStarBuy(run,round,kind))return false;
    const n=run.results.length;
    if(kind==='energy')return round===n+1&&round<=9&&!pending(run)&&!Y.Tournament.view(run).rank;
    if(round!==n||n<4||n>9||run.build.picks.some(p=>p.round===n))return false;
    const gate=expedition.gate(run,n);
    return !!gate&&!gate.open;
  }
  function spendStars(run,round,kind){
    if(!canSpendStars(run,round,kind))return false;
    (run.starBuys||=[]).push({round,kind});
    return true;
  }
  const canPlay=run=>{const i=run.results.length;return !relics.unsettled(run)&&!Y.Tournament.view(run).rank&&!pending(run)&&(!isFork(run,i)||!!run.build.lanes[laneIndex(run,i)]);};
  function chooseLane(run,i,lane){
    if(!isFork(run,i)||i!==run.results.length||!['club','elite'].includes(lane)||run.toss?.[i]||pending(run)||Y.Tournament.view(run).rank)return false;
    run.build.lanes[laneIndex(run,i)]=lane;return true;
  }
  function hand(run){
    if(!pending(run))return [];
    const n=run.results.length,build=buildOf(run),{skills}=build,owned=build.owned||build.cards;
    const learn=skills.length<2?Y.char(run.hero).acts.filter(k=>!skills.includes(k)).map(k=>'learn:'+k):[];
    const craft=skills.filter(k=>own(signatures,k)).map(k=>'craft:'+k).filter(id=>!owned.has(id));
    const mods=skills.flatMap(k=>Object.keys(upgrades).map(u=>u+':'+k)).filter(id=>!owned.has(id)).concat(craft);
    if(kit.current(run)){
      const gold=rewardType(run)==='gold';
      return kit.draft(run,n,owned,learn,mods,craft,gold,rollCount(run,n,gold));
    }
    if(run.build.version===2&&run.format==='trial')return expedition.draft(run,n,owned,learn.concat(mods),craft,rewardType(run)==='gold',wasRedrawn(run,n));
    if(expedition.current(run))return expedition.classicDraft(run,n,owned,learn.concat(mods),skills,wasRedrawn(run,n));
    const available=original.filter(c=>!owned.has(c.id)),basics=available.filter(c=>!['珍藏','契约'].includes(c.kind)).map(c=>c.id);
    const rare=run.format==='trial'&&(n%3===0||isFork(run,n-1)&&run.build.lanes[Math.floor((n-1)/3)]==='elite');
    const special=available.filter(c=>c.kind===(rare?'珍藏':'契约')&&(c.id!=='relay'||skills.length===2)).map(c=>c.id);
    let tech=learn.length&&(!skills.length||n===1||rare)?learn:learn.concat(mods);
    if(run.format==='trial'&&n%3===0&&craft.length)tech=craft;
    const random=randomFor(run.seed,rare?56:55,n),drawn=[];
    for(const pool of [tech,basics,special]){
      const options=shuffle(pool.length?pool:basics,random).filter(k=>!drawn.includes(k));
      drawn.push(options[wasRedrawn(run,n)&&options.length>1?1:0]);
    }
    return drawn;
  }
  function redraw(run,n){
    if(kit.current(run)){
      if(n!==run.results.length||!canRoll(run))return false;
      const star=!redrawsLeft(run),gold=rewardType(run)==='gold';
      (run.build.rolls||=[]).push({round:n,gold,star});
      return true;
    }
    if(rewardType(run)!=='normal'||run.results.length!==n||redrawsLeft(run)<=0||wasRedrawn(run,n))return false;
    run.build.redraw=n;
    if(maxRedraws(run)>1){const list=usedRedraws(run).slice();if(!list.includes(n))list.push(n);run.build.redraws=list;}
    return true;
  }
  function pick(data,run,n,id,extra=null){
    if(data.run!==run||n!==run.results.length||!hand(run).includes(id))return false;
    const gold=rewardType(run)==='gold';
    if(extra&&(!canExtra(run)||id===extra||!hand(run).includes(extra)))return false;
    for(const key of extra?[id,extra]:[id]){
      award(data,run,n,key,gold,key===extra);
    }
    return true;
  }
  function award(data,run,n,id,gold,extra){
    run.build.picks.push({round:n,id,...(gold?{gold:true}:{}),...(extra?{extra:true}:{})});
    if(kit.current(run)&&n!==9)kit.receive(run,id);
    if(evolution.current(run)&&evolution.cards[id]&&!data.progress.found.includes(id))data.progress.found.push(id);
    if(gold&&n===9){const entry=data.records[run.series].log.slice(-1)[0];if(entry?.f==='trial'&&entry.hero===run.hero)entry.gold=id;}
    if(own(cards,id)&&Array.isArray(data.progress.discovered)&&!data.progress.discovered.includes(id))data.progress.discovered.push(id);
    if(cards[id]?.kind==='契约')data.progress.risks++;
    if(evolution.cards[id]?.skill||id.startsWith('craft:')||own(upgrades,id.split(':')[0]))data.progress.upgrades++;
    return true;
  }
  function record(meta,run,match,rank){
    const n=run.results.length,stat=match.stats?.[0]||{};
    meta.perfect=Math.max(meta.perfect,count(stat.perfect));meta.smashes=Math.max(meta.smashes,count(stat.smash));
    meta.rally=Math.max(meta.rally,count(match.longest),count(match.rally));
    const feats=match.cupEffects?.feats;
    for(const k of ['polePoints','rollPoints','boardPoints','netWins','smashWins','castsWon'])meta[k]+=Math.min(match.score[0],count(feats?.[k]));
    const bonus=recordPractice(meta,run,match);
    const trial=run.format==='trial',won=match.winner===0;
    const stageWon=trial&&won?stage(run,n-1):null;
    if(trial||expedition.current(run)){
      const marks=won?prize(run,stageWon,rank)+bonus+(match.score[1]===0?10:0)
        :trial?5+Math.min(6,Math.floor(match.score[0]/2)):4;
      meta.marks=count(meta.marks+marks);
      match.tournament.marks=marks;
    }
    if(!won)return;
    meta.wins++;if(!trial)return;
    const bucket=meta.series&&own(meta.series,run.series)?meta.series[run.series]:null;
    const build=buildOf(run);
    if(!stageWon.boss&&!stageWon.elite)meta.routeWins++;
    if(build.skills.length===2)meta.twoSkillWins++;
    if(feats?.families.size>=3)meta.varietyWins++;
    if(feats?.behind)meta.comeback++;
    if([...build.cards].some(id=>cards[id]?.kind==='契约')){meta.riskWins++;if(stageWon.boss)meta.riskBoss++;}
    if(run.build.picks.some(p=>(evolution.current(run)?evolution.tier(p.id)>=4:p.gold)&&(!kit.current(run)||build.cards.has(p.id))))meta.goldWins++;
    meta.best=Math.max(meta.best,n);if(run.build.medal)meta.braveBest=Math.max(meta.braveBest,n);
    if(bucket){bucket.best=Math.max(bucket.best,n);if(run.build.medal)bucket.braveBest=Math.max(bucket.braveBest,n);}
    if(stageWon.boss){meta.bosses++;if(!meta.bossNames.includes(stageWon.boss.name))meta.bossNames.push(stageWon.boss.name);meta.distinctBoss=meta.bossNames.length;}
    if(stageWon.elite)meta.elites++;
    if(rank===1){
      if(relics.current(run)&&!meta.blessings?.includes(run.series))(meta.blessings||=[]).push(run.series);
      if(!meta.champions.includes(run.hero))meta.champions=Y.CHARS.filter(c=>c.id===run.hero||meta.champions.includes(c.id)).map(c=>c.id);
      if(run.build.medal){meta.braveCrowns++;if(bucket)bucket.braveCrowns++;}
    }
  }
  // 只有叠加的构筑增益递减。保留球员与器械差异，契约代价和临场战术按原值结算。
  const thresholds={power:.30,control:.30,reach:.20,move:.20,jump:.20,accel:.25,regen:.30,stamCost:.22};
  function loadout(run,mine){
    const {skills,cards:owned}=buildOf(run),{medal,gear,talents}=run.build;
    const stats=Y.buildStats(medal?{}:{char:run.hero,...gear});
    const base={...stats};
    if(!medal&&talents){
      if(talents.agility){stats.move*=1+talents.agility*.02;stats.regen*=1+talents.agility*.04;if(talents.agility>=3)stats.accel*=1.06;if(talents.agility>=6)stats.reach*=1.06;}
      if(talents.strike){stats.power*=1+talents.strike*.02+(talents.strike>=6?.05:0);stats.control*=1+talents.strike*.02;if(talents.strike>=3)stats.stamCost*=.95;}
      if(talents.spark>=3)stats.regen*=1.06;
      if(talents.reroll>=3){stats.control*=1.04;if(talents.reroll>=6)stats.move*=1.04;}
      if(talents.vault>=3){stats.reach*=1.04;if(talents.vault>=6)stats.power*=1.04;}
      if(talents.amulet>=3)stats.stamCost*=.96;
    }
    if(evolution.current(run))for(const id of owned){
      for(const [k,v] of Object.entries(evolution.cards[id]?.stats||{}))stats[k]*=v;
    }
    for(const seal of relics.seals(run))for(const [k,v] of Object.entries(seal.stats))stats[k]*=v;
    const costs={};
    if(!kit.current(run))for(const id of owned)for(const [stat,factor] of Object.entries(cards[id]?.stats||{})){
      if(expedition.current(run)&&(stat==='stamCost'?factor>1:factor<1))costs[stat]=(costs[stat]||1)*factor;
      else stats[stat]*=factor;
    }
    if(expedition.current(run))for(const [stat,t] of Object.entries(thresholds)){
      const sign=stat==='stamCost'?-1:1,delta=(stats[stat]/base[stat]-1)*sign;
      if(delta>t){
        // 阈值外的部分逐渐趋近半个阈值。
        const extra=delta-t;
        stats[stat]=base[stat]*(1+sign*(t+extra/(1+2*extra/t)));
      }
      stats[stat]*=costs[stat]||1;
    }
    const passive=medal&&!skills.length?null:Y.char(run.hero).passive;
    return {...mine,gear,stats,skill:{passive,act:[skills[0]||null,skills[1]||null]}};
  }
  function guaranteed(run,n,owned){
    if(evolution.current(run))return null;
    if(!kit.current(run))return expedition.guaranteed(run,n,owned);
    const intent=expedition.intentOf(run,n);
    return run.format==='trial'&&intent&&[1,2,4,5,7,8].includes(n)&&
      kit.inventory(run).filter(id=>kit.tags(id).includes(intent)).length<4?intent:null;
  }
  return {kit,evolution,relics,skillText,canVideoRoll,videoRoll,cardWallet,canExtra,canRoll,rollCount,format,acts,bosses,starters,goals,cards,upgrades,signatures,talentDefs,milestones,buyTalent,nextMilestone,claimMilestone,cleanTalents,
    current:expedition.current,forms,ranks,mastery,practice,setPractice,prize,thresholds,
    archetypes:expedition.archetypes,cardTags:expedition.cardTags,synergies,halls:expedition.halls,guardians:expedition.guardians,eliteAffixes:expedition.eliteAffixes,
    intents:expedition.intents,roles:expedition.roles,roleNames:expedition.roleNames,intentNotes:expedition.intentNotes,
    tuning:expedition.tuning,canSetIntent,setIntent,recommendIntent,intentOf:expedition.intentOf,guaranteed,
    progress,goal,roster,nextCupTarget,orderedIds,newBuild,buildOf,stage,trialView,isFork,laneIndex,canPlay,chooseLane,describe,pending,rewardType,
    openingBonus,starGain,starCosts,starEnergy,hasStarWallet,starBalance,hasStarBuy,canSpendStars,spendStars,
    gate:expedition.gate,gateOdds:expedition.gateOdds,gateChance:expedition.gateChance,hand,redraw,maxRedraws,redrawsLeft,wasRedrawn,pick,record,loadout};
};
