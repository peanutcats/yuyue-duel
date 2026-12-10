'use strict';
module.exports=function createCupTrial(Y,{randomFor,shuffle,styles}){
  const format={id:'trial',name:'羽冠试炼',size:16,fixedCourt:'2d',info:'三幕九关 · 选卡构筑 · 挑战馆主'};
  const acts=['街区开场','港湾追风','羽冠之夜'];
  const bosses=[
    {name:'网前哨兵',style:0,tip:'移速 +12%，擅长短发抢网。先打深球拉开，再放网得分。'},
    {name:'港湾重炮',style:1,tip:'力量 +16%，擅长跳杀。压低球路，用短吊逼其上网。'},
    {name:'双面馆主',style:2,tip:'前半局守底线，8 分后变阵抢网且移速 +12%。'},
  ];
  const starters=['pupil','dingding','xiaohong'];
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
    lingfeng:['routeWins',3,'通过试炼巡回场'],ranran:['polePoints',4,'丁丁用伸缩长拍直接得分'],
    houzi:['rollPoints',3,'小学生用网底球直接得分'],ruibao:['boardPoints',3,'小红用反射板直接得分'],
    canglan:['netWins',8,'亲手用短球直接得分'],lu:['castsWon',5,'发动主动技能后赢下该分'],
    laochen:['twoSkillWins',3,'携带两个主动赢下场次'],xingxing:['elites',3,'击败精英选手'],
    bobo:['riskWins',3,'携带契约赢下场次'],miaomiao:['varietyWins',3,'一场用三类球路直接得分并获胜'],
    mage:['upgrades',4,'累计选择技能强化'],nan:['bosses',4,'累计击败馆主'],
    zhuzhu:['champions',2,'不同角色通过羽冠试炼'],sun:['smashWins',10,'亲手扣杀、点杀或扑球直接得分'],
    dong:['goldWins',5,'携带金卡赢下场次'],linyu:['comeback',3,'曾落后至少两分后逆转获胜'],
    muqiu:['riskBoss',2,'携带契约击败馆主'],xiaoguan:['distinctBoss',4,'击败不同类型馆主'],
    zhu:['braveBest',3,'佩戴勇者勋章连过关数'],guoge:['braveBest',6,'佩戴勇者勋章连过关数'],tianchu:['braveBest',9,'佩戴勇者勋章连过关数'],
  };
  const talentDefs=[
    {id:'agility',name:'强体健步',icon:'steps',color:'#9ee4b8',max:3,costs:[25,55,95],desc:lv=>`移速 +${lv*2}%，体力恢复 +${lv*4}%`},
    {id:'strike',name:'重拍蓄力',icon:'bolt',color:'#ff9680',max:3,costs:[25,55,95],desc:lv=>`力量 +${lv*2}%，控球 +${lv*2}%`},
    {id:'spark',name:'先声夺人',icon:'spark',color:'#86dcff',max:3,costs:[20,50,85],desc:lv=>`每场开局 +${lv*6} 能量`},
    {id:'reroll',name:'运筹帷幄',icon:'retry',color:'#d5afff',max:3,costs:[30,65,110],desc:lv=>`每届换牌次数增至 ${1+lv} 次`},
    {id:'vault',name:'光门感召',icon:'star',color:'#ffcf76',max:3,costs:[30,65,110],desc:lv=>`藏宝室光门概率 +${lv*5}%`},
    {id:'amulet',name:'羽冠护符',icon:'shield',color:'#8ae8cf',max:3,costs:[35,75,120],desc:lv=>lv?`每场首次体力 <30 时，回 ${6+lv*8} 体、+${2+lv*4} 能`:'每场首次体力 <30 时自动回气'},
  ];
  const milestones=[{need:8,reward:30,name:'初识秘典'},{need:18,reward:50,name:'流派初成'},{need:30,reward:80,name:'百战宗师'},{need:45,reward:120,name:'羽冠全书'}];
  const count=v=>Number.isSafeInteger(v)&&v>0?Math.min(v,999999):0;
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const cleanTalents=raw=>{const t={};for(const d of talentDefs)t[d.id]=Math.max(0,Math.min(d.max,raw&&Number.isInteger(raw[d.id])?raw[d.id]:0));return t;};
  const hasAnyTalent=t=>!!t&&talentDefs.some(d=>(t[d.id]||0)>0);
  const cards={};
  const card=(id,name,kind,desc,icon,stats)=>{cards[id]={id,name,kind,desc,icon,stats};};
  card('cut','切羽','球路','回球 28% 概率干扰对手，使其接球质量 -22%。','racket');
  card('leaf','落叶切吊','球路','短球 32% 概率化为落叶急坠，过网后迅速下沉。','pin');
  card('frost','薄冰网带','球路','短球 35% 概率减速对手 0.8 秒。','pin');
  card('thunder','雷鸣重扣','球路','扣杀 38% 概率额外消耗对手 14 体力。','bolt');
  card('spring','后场泉眼','球路','长球 40% 概率回复 14 体力。','retry');
  card('coil','拍柄线圈','球路','回球 25% 概率额外 +8 能量。','spark');
  card('third','三拍一息','步法','单分每回 3 拍，回复 12 体力。','steps');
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
  card('surge','逆风发电','球路','落后或接杀时，单分首拍回 3 体、+3 能。','bolt');
  card('reserve','第二口气','珍藏','单分首次体力 <35 回球，立即回 28 体力。','retry');
  card('counter','卸力弹簧','珍藏','单分首次接杀，立即 +18 能量。','racket');
  card('relay','双拍接力','珍藏','单分交替放两招，每次切换 +12 能量。','retry');
  card('rations','局间补给','珍藏','每次得分，回 16 体力、+6 能量。','star');
  const upgrades={
    thrift:{name:'轻量改装',desc:'释放能耗降低 25%。',icon:'bolt'},
    follow:{name:'压拍追击',desc:'单分首放后，下拍使对手接球质量 -32%。',icon:'racket'},
    echo:{name:'余韵回充',desc:'释放后回 14 体力，并返还 6 能量。',icon:'retry'},
    shock:{name:'震场余威',desc:'释放后减速对手 0.55 秒，并削 10 体力。',icon:'spark'},
  };
  const signatures={
    dixia:{name:'上蜡滑道',desc:'贴地滑速 +25%，二段落点更难预判。'},
    shensuo:{name:'超频套管',desc:'每次均以满长 4.2 米伸出，拍头拦网范围大幅扩大。'},
    fanshe:{name:'快装折页',desc:'展开耗时减半至 0.14 秒，在场时间延至 20 秒。'},
  };
  const expedition=require('./cup-expedition')(Y,{randomFor,shuffle,styles},cards);
  const original=Object.values(cards);
  Object.assign(cards,expedition.additions);
  function progress(raw){
    const out={};
    for(const k of new Set(['wins','rally','perfect','smashes','best','upgrades','elites','risks','bosses','braveBest','braveCrowns',...Object.values(goals).map(v=>v[0]).filter(k=>k!=='champions')]))
      out[k]=count(raw?.[k]);
    out.best=Math.min(9,out.best);out.braveBest=Math.min(9,out.braveBest);
    out.champions=Y.CHARS.filter(c=>Array.isArray(raw?.champions)&&raw.champions.includes(c.id)).map(c=>c.id);
    out.revision=2;
    out.bossNames=Array.isArray(raw?.bossNames)?[...new Set(raw.bossNames.filter(name=>typeof name==='string'&&name.length<=10))].slice(0,8):[];
    out.distinctBoss=out.bossNames.length;
    out.inherited=Object.keys(goals).filter(id=>{
      if(raw?.revision===2)return Array.isArray(raw.inherited)&&raw.inherited.includes(id);
      const [key,need]=oldGoals[id];return (key==='champions'?out.champions.length:out[key])>=need;
    });
    out.marks=count(raw?.marks);
    out.talents=cleanTalents(raw?.talents);
    out.discovered=Array.isArray(raw?.discovered)?[...new Set(raw.discovered.filter(id=>typeof id==='string'&&own(cards,id)))].slice(0,Object.keys(cards).length):[];
    out.milestones=Math.min(milestones.length,count(raw?.milestones));
    return out;
  }
  function goal(meta,id){
    if(starters.includes(id))return {open:true,text:'初始球员'};
    const rule=own(goals,id)&&goals[id];if(!rule)return {open:false,text:'尚未获得参赛资格'};
    if(meta.inherited?.includes(id))return {open:true,text:'已获参赛资格'};
    const [key,need,label]=rule,value=key==='champions'?meta.champions.length:meta[key];
    return {open:value>=need,text:label+'  '+Math.min(value,need)+'/'+need};
  }
  const roster=meta=>starters.concat(Object.keys(goals)).filter(id=>goal(meta,id).open);
  function buyTalent(meta,id){
    const def=talentDefs.find(d=>d.id===id);if(!def||!meta?.talents)return false;
    const lv=meta.talents[id]||0;if(lv>=def.max)return false;
    const cost=def.costs[lv];if((meta.marks||0)<cost)return false;
    meta.marks-=cost;meta.talents[id]=lv+1;return true;
  }
  function nextMilestone(meta){
    const idx=meta?.milestones||0;if(idx>=milestones.length)return null;
    const m=milestones[idx],have=meta?.discovered?.length||0;return {...m,index:idx,have,ready:have>=m.need};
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
      !run.build.intentRound&&n>=3&&n<9&&run.results[n-1][0]>run.results[n-1][1];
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
  // 报名推荐：三名首发各有一句能直接照做的打法，其余球员默认自由构筑。
  const recommendIntent=hero=>hero==='xiaohong'?'trick':hero==='pupil'?'endure':hero==='dingding'?'power':null;
  function buildOf(run){
    const {starter,picks}=run.build,skills=starter?[starter]:[],cardsOwned=new Set(picks.map(p=>p.id));
    for(const id of cardsOwned)if(id.startsWith('learn:'))skills.push(id.slice(6));
    return {skills,cards:cardsOwned};
  }
  const synergies=run=>run?.build?expedition.synergiesOf(buildOf(run).cards):[];
  const maxRedraws=run=>run?.build?1+(run.build.medal?0:(run.build.talents?.reroll||0)):0;
  const usedRedraws=run=>!run?.build?[]:Array.isArray(run.build.redraws)?run.build.redraws:run.build.redraw?[run.build.redraw]:[];
  const redrawsLeft=run=>Math.max(0,maxRedraws(run)-usedRedraws(run).length);
  const wasRedrawn=(run,n)=>usedRedraws(run).includes(n);
  function describe(id,run){
    if(own(cards,id))return cards[id];
    const [type,sk]=id.split(':'),skill=Y.SKILLS[sk];
    if(type==='learn'){
      const first=run.build.picks.find(p=>p.id.startsWith('learn:')),awaken=run.build.medal&&(!first||first.id===id);
      return {id,name:skill.name,kind:'主动解锁',icon:sk,cost:skill.cost,tags:expedition.cardTags(id),desc:(awaken?'✦ 同时觉醒角色被动。':'')+(Y.skillGuide?.(sk)?.tactic||skill.desc||'')};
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
    if(!Y.Tournament.view(run).rank&&!run.build.picks.some(p=>p.round===n&&!p.gold))return 'normal';
    if(expedition.gate(run,n)?.open&&!run.build.picks.some(p=>p.round===n&&p.gold))return 'gold';
    return null;
  }
  const pending=run=>!!rewardType(run);
  const starCosts={energy:1,vault:3},starEnergy=18;
  const hasStarWallet=run=>run?.format==='trial'&&run.rewardVersion===2&&run.build?.version===2&&!run.build.medal;
  const starBalance=run=>run.stars-(run.starBuys||[]).reduce((sum,b)=>sum+starCosts[b.kind],0);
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
  const canPlay=run=>{const i=run.results.length;return !Y.Tournament.view(run).rank&&!pending(run)&&(!isFork(run,i)||!!run.build.lanes[laneIndex(run,i)]);};
  function chooseLane(run,i,lane){
    if(!isFork(run,i)||i!==run.results.length||!['club','elite'].includes(lane)||run.toss?.[i]||pending(run)||Y.Tournament.view(run).rank)return false;
    run.build.lanes[laneIndex(run,i)]=lane;return true;
  }
  function hand(run){
    if(!pending(run))return [];
    const n=run.results.length,{skills,cards:owned}=buildOf(run);
    const learn=skills.length<2?Y.char(run.hero).acts.filter(k=>!skills.includes(k)).map(k=>'learn:'+k):[];
    const craft=skills.filter(k=>own(signatures,k)).map(k=>'craft:'+k).filter(id=>!owned.has(id));
    const mods=skills.flatMap(k=>Object.keys(upgrades).map(u=>u+':'+k)).filter(id=>!owned.has(id)).concat(craft);
    if(run.build.version===2&&run.format==='trial')return expedition.draft(run,n,owned,learn.concat(mods),craft,rewardType(run)==='gold',wasRedrawn(run,n));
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
    if(rewardType(run)!=='normal'||run.results.length!==n||redrawsLeft(run)<=0||wasRedrawn(run,n))return false;
    run.build.redraw=n;
    if(maxRedraws(run)>1){const list=usedRedraws(run).slice();if(!list.includes(n))list.push(n);run.build.redraws=list;}
    return true;
  }
  function pick(data,run,n,id){
    if(data.run!==run||n!==run.results.length||!hand(run).includes(id))return false;
    const gold=rewardType(run)==='gold';
    run.build.picks.push({round:n,id,...(gold?{gold:true}:{})});
    if(gold&&n===9){const entry=data.records[run.series].log.slice(-1)[0];if(entry?.f==='trial'&&entry.hero===run.hero)entry.gold=id;}
    if(own(cards,id)&&Array.isArray(data.progress.discovered)&&!data.progress.discovered.includes(id))data.progress.discovered.push(id);
    if(cards[id]?.kind==='契约')data.progress.risks++;
    if(id.startsWith('craft:')||own(upgrades,id.split(':')[0]))data.progress.upgrades++;
    return true;
  }
  function record(meta,run,match,rank){
    const n=run.results.length,stat=match.stats?.[0]||{};
    meta.perfect=Math.max(meta.perfect,count(stat.perfect));meta.smashes=Math.max(meta.smashes,count(stat.smash));
    meta.rally=Math.max(meta.rally,count(match.longest),count(match.rally));
    const feats=match.cupEffects?.feats;
    for(const k of ['polePoints','rollPoints','boardPoints','netWins','smashWins','castsWon'])meta[k]+=Math.min(match.score[0],count(feats?.[k]));
    if(match.winner!==0){
      if(run.format==='trial'){const m=5+Math.min(6,Math.floor((match.score?.[0]||0)/2));meta.marks=(meta.marks||0)+m;if(match.tournament)match.tournament.marks=m;}
      return;
    }
    meta.wins++;if(run.format!=='trial')return;
    const stageWon=stage(run,n-1),build=buildOf(run);
    let marks=(stageWon.boss?35:stageWon.elite?20:12)+(match.score?.[1]===0?10:0);
    if(!stageWon.boss&&!stageWon.elite)meta.routeWins++;
    if(build.skills.length===2)meta.twoSkillWins++;
    if(feats?.families.size>=3)meta.varietyWins++;
    if(feats?.behind)meta.comeback++;
    if([...build.cards].some(id=>cards[id]?.kind==='契约')){meta.riskWins++;if(stageWon.boss)meta.riskBoss++;}
    if(run.build.picks.some(p=>p.gold))meta.goldWins++;
    meta.best=Math.max(meta.best,n);if(run.build.medal)meta.braveBest=Math.max(meta.braveBest,n);
    if(stageWon.boss){meta.bosses++;if(!meta.bossNames.includes(stageWon.boss.name))meta.bossNames.push(stageWon.boss.name);meta.distinctBoss=meta.bossNames.length;}
    if(stageWon.elite)meta.elites++;
    if(rank===1){
      if(!meta.champions.includes(run.hero))meta.champions=Y.CHARS.filter(c=>c.id===run.hero||meta.champions.includes(c.id)).map(c=>c.id);
      marks+=50;if(run.build.medal){meta.braveCrowns++;marks+=40;}
    }
    meta.marks=(meta.marks||0)+marks;if(match.tournament)match.tournament.marks=marks;
  }
  function loadout(run,mine){
    const {skills,cards:owned}=buildOf(run),{medal,gear,talents}=run.build;
    const stats=Y.buildStats(medal?{}:{char:run.hero,...gear});
    if(!medal&&talents){
      if(talents.agility){stats.move*=1+talents.agility*.02;stats.regen*=1+talents.agility*.04;}
      if(talents.strike){stats.power*=1+talents.strike*.02;stats.control*=1+talents.strike*.02;}
    }
    for(const id of owned)for(const [stat,factor] of Object.entries(cards[id]?.stats||{}))stats[stat]*=factor;
    const passive=medal&&!skills.length?null:Y.char(run.hero).passive;
    return {...mine,gear,stats,skill:{passive,act:[skills[0]||null,skills[1]||null]}};
  }
  return {format,acts,bosses,starters,goals,cards,upgrades,signatures,talentDefs,milestones,buyTalent,nextMilestone,claimMilestone,cleanTalents,
    archetypes:expedition.archetypes,cardTags:expedition.cardTags,synergies,halls:expedition.halls,guardians:expedition.guardians,eliteAffixes:expedition.eliteAffixes,
    intents:expedition.intents,roles:expedition.roles,roleNames:expedition.roleNames,intentNotes:expedition.intentNotes,
    tuning:expedition.tuning,canSetIntent,setIntent,recommendIntent,intentOf:expedition.intentOf,guaranteed:expedition.guaranteed,
    progress,goal,roster,newBuild,buildOf,stage,trialView,isFork,laneIndex,canPlay,chooseLane,describe,pending,rewardType,
    starCosts,starEnergy,hasStarWallet,starBalance,hasStarBuy,canSpendStars,spendStars,
    gate:expedition.gate,gateOdds:expedition.gateOdds,gateChance:expedition.gateChance,hand,redraw,maxRedraws,redrawsLeft,wasRedrawn,pick,record,loadout};
};
