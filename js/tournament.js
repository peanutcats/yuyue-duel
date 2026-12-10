/* Club circuit. Persist the draw and the player's official scores. All other
 * fixtures replay from the draw seed, including after a restart or cloud sync. */
(function (G) {
  'use strict';
  const Y = G.YY;
  // 锦标赛统一 15 分制。series[].target 只为旧存档兜底：老届次没有 run.target，
  // 仍然按当年该系列的分制校验与完赛，新抽签一律写 target: 15。
  const TARGET = 15;
  const FACES = ['head', 'tail'];
  const series = [
    { id:'rookie', name:'街区新秀杯', target:7, rank:1, skills:false, levels:['easy','normal'], color:'#9ee4b8' },
    { id:'open', name:'城市公开赛', target:15, rank:2, skills:true, levels:['normal','hard'], color:'#86dcff' },
    { id:'masters', name:'羽冠大师赛', target:21, rank:3, skills:true, levels:['hard','nightmare'], color:'#ffcf76' },
  ];
  const formats = [
    {id:'eight', name:'八强淘汰', size:8, info:'八位选手单败淘汰，连赢三场夺冠。'},
    {id:'sixteen', name:'十六强淘汰', size:16, info:'十六位选手单败淘汰，连赢四场夺冠。'},
    {id:'groups', name:'小组出线', size:8, info:'两组各四人，组内循环三场。各组前两名交叉进入半决赛。'},
  ];
  const roundNames = {16:'十六强赛',8:'四分之一决赛',4:'半决赛',2:'决赛'};
  const groupPairs = [[[0,3],[1,2]], [[0,2],[3,1]], [[0,1],[2,3]]];
  const cache = new WeakMap();
  // A draw has its own field of players, independent of the characters they use.
  const surnames = [...'林许陆沈陈叶周韩顾苏温秦夏程江方梁黎季唐齐俞'];
  const givenNames = '知遥 泽川 景行 书禾 明澈 星野 清和 望舒 映雪 子衿 亦安 千帆 溪亭 向晴 听澜 行舟 栖云 远山'.split(' ');
  const styles = [
    {name:'贴网抢点',scout:'站位靠前，挑后场逼对手回追',clear:.7,drop:2.3,smash:.85,jump:.8,home:-.85,longServe:.28},
    {name:'后场重炮',scout:'爱等高球，用短吊引对手上网',clear:1.1,drop:.65,smash:2.25,jump:1.4,home:.65,longServe:.72},
    {name:'底线拉锯',scout:'高远球多，抢前点打破节奏',clear:2.4,drop:.85,smash:.6,jump:.7,home:.85,longServe:.8},
    {name:'长短变奏',scout:'高远接短吊，回球后先回中',clear:1.6,drop:1.8,smash:.75,jump:.85,home:-.15,longServe:.45},
  ];
  const plans = {
    attack:{id:'attack',name:'高点抢攻',effect:'力量 +8%',stat:'power',factor:1.08,goal:'扣杀 2 次',metric:'smash',target:2},
    rally:{id:'rally',name:'多拍相持',effect:'体耗 −12%',stat:'stamCost',factor:.88,goal:'单回合打到 4 拍',metric:'longest',target:4},
    tempo:{id:'tempo',name:'快步抢位',effect:'移速 +8%',stat:'move',factor:1.08,goal:'累计击球 6 次',metric:'hits',target:6},
    control:{id:'control',name:'甜区控球',effect:'控制 +10%',stat:'control',factor:1.10,goal:'完美击球 2 次',metric:'perfect',target:2},
  };
  const planPairs = Object.keys(plans).flatMap((a,i,ids)=>ids.slice(i+1).map(b=>[a,b]));
  const cupOf = run => {
    const cup=series.find(s=>s.id===run.series);
    return cup && run.build && !cup.skills ? {...cup,skills:true} : cup;
  };
  const trial = require('./cup-trial')(Y,{randomFor:fixtureRandom,shuffle:shuffled,styles});
  const allFormats = [trial.format,...formats];
  const formatOf = run => allFormats.find(f=>f.id===run.format);
  const count = n => Number.isSafeInteger(n) && n>0 ? Math.min(n,999999) : 0;
  const targetOf = (run,index=run.results?.length||0) => run.format==='trial' ? (Math.min(index,8)%3===2?15:7)
    : [7,15,21].includes(run.target) ? run.target : cupOf(run).target;
  const blankRecord = () => ({played:0,wins:0,best:0,bestStars:0,crowns:{eight:0,sixteen:0,groups:0,trial:0},log:[]});
  const empty = () => ({run:null, progress:trial.progress(), records:Object.fromEntries(series.map(s=>[s.id,blankRecord()]))});
  const cleanName = value => typeof value==='string' && value.length>0 && value.length<=12 ? value : '';
  const cleanToss = (raw,max) => Array.isArray(raw) ? raw.slice(0,max).map(e =>
    e && FACES.includes(e.pick) && FACES.includes(e.face) && (e.server===0||e.server===1) ? {pick:e.pick,face:e.face,server:e.server} : null) : [];
  const cleanLog = raw => Array.isArray(raw) ? raw.slice(-12).map(e => {
    if (!e || !allFormats.some(f=>f.id===e.f) || !Array.isArray(e.path)) return null;
    const max=e.f==='trial'?9:5;
    const path=e.path.slice(0,max).map(row=>Array.isArray(row)&&cleanName(row[0])&&Number.isInteger(row[1])&&row[1]>=0&&Number.isInteger(row[2])&&row[2]>=0
      ? [row[0],row[1],row[2]] : null).filter(Boolean);
    return path.length ? {f:e.f, at:Number.isSafeInteger(e.at)&&e.at>0?e.at:0, stars:Math.min(max,count(e.stars)), hero:Y.CHARS.some(c=>c.id===e.hero)?e.hero:'', path,...(e.medal===true?{medal:true}:{}),...(trial.cards[e.gold]?.kind==='金色'?{gold:e.gold}:{})} : null;
  }).filter(Boolean) : [];
  // 投币：猜中正反面的一方先发球（猜中后仍可改选接发）。
  const tossOf = (run, index) => (index>=0 && index<(run.format==='trial'?9:5) ? run.toss?.[index] : null) || null;
  const toss = (run, index, pick, random=Math.random) => {
    if (!run || index!==run.results.length || !trial.canPlay(run) || !FACES.includes(pick) || tossOf(run, index)) return null;
    const face = random() < .5 ? 'head' : 'tail', entry = {pick, face, server: pick===face ? 0 : 1};
    (run.toss ||= [])[index] = entry;
    return entry;
  };
  const chooseServe = (run, index, server) => {
    const entry = tossOf(run, index);
    if (entry && entry.pick===entry.face && (server===0||server===1)) entry.server = server;
    return entry;
  };
  const serverFor = (run, index) => tossOf(run, index)?.server ?? (run.seed + index) % 2;

  function official(score,target) {
    if (!Array.isArray(score)||score.length!==2||!score.every(n=>Number.isInteger(n)&&n>=0)) return false;
    const high=Math.max(...score), lead=high-Math.min(...score), cap=Y.matchFormat(target).cap;
    return high===target && lead>=2 || high>target && high<=cap && (lead===2 || high===cap && lead===1);
  }
  function shuffled(list, random) {
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
    return copy;
  }
  function draw(seriesId,formatId,hero,court,random=Math.random) {
    const format=allFormats.find(f=>f.id===formatId);
    if(!format || !series.some(s=>s.id===seriesId) || !Y.CHARS.some(c=>c.id===hero)) return null;
    const rivals=shuffled(Y.CHARS.map(c=>c.id).filter(id=>id!==hero),random).slice(0,format.size-1);
    const run={series:seriesId,format:formatId,hero,court:format.fixedCourt||Y.cleanCourtMode(court),seed:Math.floor(random()*4294967296),
      entrants:shuffled([hero,...rivals],random),results:[],stars:0,plan:null,toss:[]};
    if(formatId==='trial'){
      run.build=trial.newBuild(Y.char(hero).acts[0],false,null);
      run.rewardVersion=2;
      run.starPlans=[];
    }else run.target=TARGET;
    return run;
  }
  function enroll(data,{series,format,hero,court,starter,medal,gear,intent},random=Math.random) {
    if(data.run || !trial.goal(data.progress,hero).open || (medal!==true && !Y.char(hero).acts.includes(starter))) return null;
    const run=draw(series,format,hero,court,random);
    if(run){run.build=trial.newBuild(starter,medal===true,gear,2,data.progress?.talents,format==='trial'?intent:null);data.run=run;}
    return run;
  }

  function fixtureRandom(seed, round, seat) {
    let state=(seed ^ Math.imul(round+1,0x9e3779b1) ^ Math.imul(seat+1,0x85ebca6b))>>>0;
    return () => {
      state=(state+0x6d2b79f5)>>>0;
      let x=Math.imul(state ^ state>>>15, state|1);
      x^=x+Math.imul(x ^ x>>>7,x|61);
      return ((x ^ x>>>14)>>>0)/4294967296;
    };
  }
  function fieldLevel(cup, depth, rating, final) {
    return cup.levels[Number(final || depth + rating*.34 >= .79)];
  }
  function scoutField(run) {
    const random=fixtureRandom(run.seed,40,0);
    const family=shuffled(surnames,random), given=shuffled(givenNames,random);
    const rivals=run.entrants.filter(id=>id!==run.hero), field={};
    let group;
    rivals.forEach((id,i)=>{
      if(i%styles.length===0) group=shuffled(styles,random);
      field[id]={name:family[i]+given[i],style:group[i%styles.length],tempo:.87+random()*.26};
    });
    return field;
  }
  function playerName(run,id) {
    return id===run.hero ? Y.charName(id) : view(run).field[id].name;
  }
  function activePlan(run) {
    const options=view(run).current.plans;
    return plans[options.includes(run.plan)?run.plan:options[0]];
  }
  function planProgress(plan,match) {
    const value=plan.metric==='longest'?Math.max(match.longest||0,match.rally||0):match.stats?.[0]?.[plan.metric];
    return Math.min(plan.target,count(value));
  }
  function build(run) {
    if(run.format==='trial') return trial.trialView(run,cupOf(run),scoutField(run));
    const cup=cupOf(run), grouped=run.format==='groups', field=run.entrants, target=targetOf(run);
    const length=grouped?5:Math.log2(field.length);
    const stages=Array.from({length},(_,i)=>grouped&&i<3?'小组赛 · 第'+(i+1)+'轮':roundNames[2**(length-i)]);
    const schedule=shuffled(planPairs,fixtureRandom(run.seed,41,0));
    const ratings=Object.fromEntries(field.map((id,i)=>[id,fixtureRandom(run.seed,8,i)()]));
    const tables=grouped?[field.slice(0,4),field.slice(4)].map(ids=>ids.map((id,seed)=>({id,seed,wins:0,delta:0,points:0}))):[];
    const rankGroup = group => group.slice().sort((a,b)=>b.wins-a.wins || b.delta-a.delta || b.points-a.points || a.seed-b.seed);
    let remaining=field, rank=0;
    const rounds=[],afterElimination=[];
    for(let i=0;i<length;i++){
      const inGroup=grouped && i<3, aiOnly=rank>0, pairs=[];
      if(inGroup){
        for(const group of tables) for(const [a,b] of groupPairs[i]) pairs.push([group[a].id,group[b].id]);
      }else{
        for(let j=0;j<remaining.length;j+=2) pairs.push([remaining[j],remaining[j+1]]);
      }
      const final=i===length-1;
      const round={name:stages[i], inGroup, fixtures:[],plans:schedule[i]};
      (aiOnly?afterElimination:rounds).push(round);
      const advanced=[];
      pairs.forEach(([a,b],j)=>{
        const random=fixtureRandom(run.seed,i,j), human=a===run.hero||b===run.hero;
        const opp=a===run.hero?b:a;
        const level=fieldLevel(cup,i/(length-1),ratings[opp],final);
        const venue=Y.MATCH_VENUES[Math.floor(random()*Y.MATCH_VENUES.length)];
        const kit=Y.rivalKit(opp,level,fixtureRandom(run.seed,i+16,j));
        if(run.build && i===0) kit[1]=null;
        const fixture={a,b,level,venue,kit,score:null};
        round.fixtures.push(fixture);
        if(human) round.mine=fixture;
        // A live round waits for the player's result. Remaining AI courts
        // complete from their original fixture seed after the player is out.
        const result=run.results[i];
        if(!result && !aiOnly) return;
        if(human) fixture.score=a===run.hero?result.slice():[result[1],result[0]];
        else {
          const aWon=random()<.5+(ratings[a]-ratings[b])*.35;
          const loser=Math.floor(target*(.25+random()*.8));
          const high=Math.min(Y.matchFormat(target).cap,Math.max(target,loser+2));
          fixture.score=aWon?[high,loser]:[loser,high];
        }
        const [sa,sb]=fixture.score, winner=sa>sb?a:b;
        advanced.push(winner);
        if(inGroup){
          const group=tables[Math.floor(j/2)];
          for(const p of group){
            if(p.id===winner) p.wins++;
            if(p.id===a || p.id===b){p.delta+=p.id===a?sa-sb:sb-sa;p.points+=p.id===a?sa:sb;}
          }
        }else if(human && (winner!==run.hero || final)) rank=winner===run.hero?1:pairs.length*2;
      });
      if(inGroup) round.tables=tables.map(group=>rankGroup(group).map(row=>({...row})));
      if(!run.results[i] && !aiOnly) break;
      if(inGroup && i===2){
        const [a,b]=tables.map(rankGroup);
        remaining=[a[0].id,b[1].id,b[0].id,a[1].id];
        if(!remaining.includes(run.hero))rank=8;
      }else if(!inGroup) remaining=advanced;
    }
    return {cup,stages,rounds,afterElimination,current:rounds[rounds.length-1],tables:tables.map(rankGroup),rank,length,field:scoutField(run)};
  }
  function view(run) {
    const cached=cache.get(run), lanes=run.build?.lanes.join();
    if(cached && cached.n===run.results.length && cached.lanes===lanes) return cached.value;
    const value=build(run);
    cache.set(run,{n:run.results.length,lanes,value});
    return value;
  }
  function clean(raw) {
    const data=empty();
    data.progress=trial.progress(raw?.progress);
    for(const cup of series){
      const r=raw?.records?.[cup.id], out=data.records[cup.id];
      out.played=count(r?.played);out.wins=Math.min(out.played,count(r?.wins));
      out.best=[1,2,4,8,16].includes(r?.best)?r.best:0;
      out.bestStars=Math.min(9,count(r?.bestStars));
      for(const f of allFormats) out.crowns[f.id]=count(r?.crowns?.[f.id]);
      out.log=cleanLog(r?.log);
    }
    const r=raw?.run;
    const format=r&&formatOf(r);
    if(!r || !cupOf(r) || !format || !['2d','3d'].includes(r.court) || !Number.isInteger(r.seed) || r.seed<0 || r.seed>0xffffffff) return data;
    const fieldSize=r.format==='trial' && r.build?.version!==2?13:format.size;
    if(!Array.isArray(r.entrants) || r.entrants.length!==fieldSize || new Set(r.entrants).size!==r.entrants.length ||
       !r.entrants.includes(r.hero) || !r.entrants.every(id=>Y.CHARS.some(c=>c.id===id)) || !Array.isArray(r.results)) return data;
    const b=r.build;
    if(r.format==='trial'&&!b) return data;
    if(b&&(typeof b.medal!=='boolean'||!b.medal&&!Y.char(r.hero).acts.includes(b.starter))) return data;
    const switchRound=r.format==='trial'&&b.version===2&&!b.medal&&Number.isInteger(b.intentRound)&&
      b.intentRound>=3&&b.intentRound<9&&b.intentRound<=r.results.length?b.intentRound:0;
    let restored=replayRun(r,format,switchRound,switchRound?b.initialIntent:b?.intent);
    // Older switched builds stored only the final intent. Recover an opening
    // intent only if it reproduces more of the player's actual, legal choices.
    if(switchRound&&r.rewardVersion!==2&&b.initialIntent===undefined&&Array.isArray(b.picks)){
      for(const intent of trial.intents){
        if(restored.results.length===r.results.length&&restored.build.picks.length===b.picks.length)break;
        const candidate=replayRun(r,format,switchRound,intent);
        if(candidate.results.length>restored.results.length||candidate.results.length===restored.results.length&&candidate.build.picks.length>restored.build.picks.length)restored=candidate;
      }
    }
    data.run=restored;
    return data;
  }
  function replayRun(r,format,switchRound,initialIntent){
    const run={seed:r.seed,series:r.series,format:r.format,hero:r.hero,court:format.fixedCourt||r.court,entrants:r.entrants.slice(),results:[],stars:0,plan:null};
    if([7,15,21].includes(r.target)) run.target=r.target;
    const max=r.format==='trial'?9:5,b=r.build;
    if(b)run.build=trial.newBuild(b.starter,b.medal,b.gear,b.version===2?2:1,b.talents,initialIntent);
    if(r.format==='trial'&&b.version===2&&r.rewardVersion===2){run.rewardVersion=2;run.starPlans=[];}
    // Replay the saved choices against the hand that was legal at that round.
    // This also restores an unclaimed hand without granting it twice.
    const savedRedraws=Array.isArray(b?.redraws)?b.redraws:b?.redraw?[b.redraw]:[];
    const buys=Array.isArray(r.starBuys)?r.starBuys.slice(0,18):[];
    for(let i=0;i<=Math.min(r.results.length,max);i++){
      if(switchRound&&i===switchRound)trial.setIntent(run,b.intent??'free');
      if(buys.some(b=>b?.round===i&&b.kind==='vault'))trial.spendStars(run,i,'vault');
      while(trial.pending(run)){
        const gold=trial.rewardType(run)==='gold';
        if(!gold&&savedRedraws.includes(i)&&!trial.wasRedrawn(run,i)) trial.redraw(run,i);
        const choice=Array.isArray(b.picks)&&b.picks.slice(0,max*2).find(p=>p?.round===i&&!!p.gold===gold);
        if(!choice || !trial.hand(run).includes(choice.id)) break;
        run.build.picks.push({round:i,id:choice.id,...(gold?{gold:true}:{})});
      }
      if(view(run).rank||trial.pending(run))break;
      if(buys.some(b=>b?.round===i+1&&b.kind==='energy'))trial.spendStars(run,i+1,'energy');
      if(trial.isFork(run,i)){
        const lane=b.lanes?.[trial.laneIndex(run,i)];
        if(!trial.chooseLane(run,i,lane)) break;
      }
      const score=r.results[i];
      if(!official(score,targetOf(run,i))) break;
      if(run.starPlans){
        const plan=Array.isArray(r.starPlans)?r.starPlans[i]:null;
        const earned=view(run).current.plans.includes(plan);
        run.starPlans.push(earned?plan:null);
        if(earned)run.stars++;
      }
      run.results.push(score.slice());
    }
    const allowedToss=run.results.length+(trial.canPlay(run)?1:0);
    run.toss=cleanToss(r.toss,Math.min(max,allowedToss));
    run.stars=run.starPlans?run.starPlans.filter(Boolean).length:Math.min(run.results.length,count(r.stars));
    if(run.format==='trial'&&!run.build.medal&&Number.isInteger(r.retryRound)&&r.retryRound>=1&&r.retryRound<=max){
      run.retryRound=r.retryRound;
    }
    const state=view(run);
    if(!state.rank && state.current.plans.includes(r.plan)) run.plan=r.plan;
    return run;
  }
  function canRetryTrial(data,match) {
    const run=data.run, tag=match?.tournament;
    return !!(run?.format==='trial'&&!run.build.medal&&!run.retryRound&&tag?.run===run&&tag.trialLoss&&
      tag.index===run.results.length-1&&view(run).rank===-1);
  }
  function retryTrial(data,match) {
    if(!canRetryTrial(data,match)) return false;
    const {run,index,trialLoss}=match.tournament;
    run.retryRound=index+1;
    // The attempted match stays in career stats. Only its place on the trial route is reopened.
    run.results.pop();
    run.starPlans?.pop();
    if(trialLoss.earnedStar) run.stars--;
    run.plan=trialLoss.plan;
    return true;
  }
  // The match keeps the draw and round it actually started. Repeated result
  // events, a stale match or an account switch cannot advance a second round.
  function crownEntry(run, state) {
    const path=run.results.map((score,i)=>{
      const f=state.rounds[i]?.mine;
      if(!f) return null;
      return [playerName(run,f.a===run.hero?f.b:f.a), score[0], score[1]];
    }).filter(Boolean);
    return {f:run.format, at:Date.now(), stars:run.stars, hero:run.hero, path,...(run.build?.medal?{medal:true}:{})};
  }
  function settle(data,match) {
    const tag=match.tournament, run=data.run;
    if(!run || !tag || tag.run!==run || tag.index!==run.results.length ||
       !['point','over'].includes(match.phase) || !official(match.score,targetOf(run))) return false;
    if((tag.retry===true)!==(run.retryRound===tag.index+1)) return false;
    const won=match.score[0]>match.score[1];
    if(match.winner!==(won?0:1) || !trial.canPlay(run)) return false;
    const plan=activePlan(run);
    const earnedStar=tag.plan===plan.id&&planProgress(plan,match)===plan.target;
    if(earnedStar)run.stars++;
    if(run.starPlans)run.starPlans.push(earnedStar?plan.id:null);
    run.plan=null;
    run.results.push(match.score.slice());
    if(run.format==='trial'&&!won) tag.trialLoss={plan:plan.id,earnedStar};
    const {rank}=view(run), record=data.records[run.series];
    if(run.build) trial.record(data.progress,run,match,rank);
    record.played++;if(won)record.wins++;
    record.bestStars=Math.max(record.bestStars,run.stars);
    if(rank>0 && (!record.best||rank<record.best)) record.best=rank;
    if(rank===1){
      record.crowns[run.format]++;
      record.log.push(crownEntry(run,view(run)));
      if(record.log.length>12) record.log.shift();
    }
    return true;
  }
  Y.CupTrial=trial;
  Y.Tournament={series,formats,allFormats,plans,activePlan,planProgress,playerName,empty,draw,enroll,view,clean,settle,
    canRetryTrial,retryTrial,targetOf,tossOf,toss,chooseServe,serverFor,TARGET};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
