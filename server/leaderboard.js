'use strict';

const SERIES=['rookie','open','masters'];
const FORMATS=['trial','eight','sixteen','groups'];
const TRIAL_STAGES=9;
const CUP_SCORING={win:1,crown:15,trial:{
  rookie:{stage:1,clear:15,brave:5},
  open:{stage:2,clear:20,brave:10},
  masters:{stage:3,clear:25,brave:20},
}};

function cleanAvatar(value){
  if(typeof value!=='string'||!value||value==='null')return '';
  try{
    const u=new URL(value);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(qlogo\.cn|qpic\.cn)$/.test(u.hostname)&&value.length<=1024)return u.href;
  }catch(_){}
  return '';
}
const cleanChar=value=>typeof value==='string'&&value!=='null'&&/^[a-z0-9_-]{1,24}$/i.test(value)?value:'';

// Read only public identity and competition fields. Session data and account history stay in the store.
function projection(dialect,table,matches){
  const mysql = dialect==='mysql';
  // MySQL stores the full account, including eight historical saves, as LONGTEXT.
  // Extract the small subdocuments in one parse. LIMIT prevents the optimizer
  // from merging the derived table and repeating that parse for every statistic.
  const mysqlSource="(SELECT openid, JSON_EXTRACT(data,'$.user','$.save.profile.tournament','$.save.profile.sel') AS fields FROM "+table+" LIMIT 18446744073709551615)";
  const json=path=>dialect==='pg'?"data::json #>> '{"+path.split('.').join(',')+"}'":
    mysql?"JSON_UNQUOTE(JSON_EXTRACT(a.fields,'"+path.replace(/^user\./,'$[0].').replace(/^save\.profile\.tournament\./,'$[1].')+"'))"
    :"json_extract(data,'$."+path+"')";
  // MySQL skips missing paths, so sel can be the second object in older saves.
  const character=mysql?"JSON_UNQUOTE(COALESCE(JSON_EXTRACT(a.fields,'$[2].char'),JSON_EXTRACT(a.fields,'$[1].char')))":json('save.profile.sel.char');
  const cupJson=path=>json('save.profile.tournament.'+path);
  const num=path=>'COALESCE(CAST('+cupJson(path)+' AS '+(mysql?'SIGNED':'BIGINT')+'),0)';
  const sum=keys=>SERIES.flatMap(c=>keys.map(k=>num('records.'+c+'.'+k))).join('+');
  const activeTrial=field=>`CASE WHEN ${cupJson('run.format')}='trial' THEN ${cupJson('run.'+field)} END`;
  const bucketBrave=SERIES.map(id=>num(`progress.series.${id}.braveCrowns`)).join('+');
  const legacyBrave=`${num('progress.braveCrowns')}>(${bucketBrave})`;
  // Quote aliases for MySQL's CHAR keyword and PostgreSQL's case folding.
  const quote=mysql?'`':'"';
  const column=(source,name)=>`${source} AS ${quote}${name}${quote}`;
  const columns=[
    column(json('user.id'),'id'),column(json('user.nickname'),'nickname'),
    column(json('user.avatarUrl'),'avatarUrl'),column(character,'char'),
    'm.games','m.wins',column(sum(['played']),'played'),column(sum(['wins']),'victories'),
    column(sum(FORMATS.map(f=>'crowns.'+f)),'crowns'),
    column(sum(['crowns.trial']),'crownTrial'),column(sum(['crowns.eight']),'crownEight'),
    column(sum(['crowns.sixteen']),'crownSixteen'),column(sum(['crowns.groups']),'crownGroups'),
    column(num('progress.braveCrowns'),'brave'),column(num('progress.best'),'best'),column(num('progress.braveBest'),'braveBest'),
    column(activeTrial('series'),'trialRunSeries'),column(activeTrial('results'),'trialRunResults'),
    column(activeTrial('build.medal'),'trialRunMedal'),
  ];
  for(const id of SERIES){
    const record=`records.${id}`, progress=`progress.series.${id}`;
    const clears=num(`${record}.crowns.trial`);
    columns.push(
      column(FORMATS.map(f=>num(`${record}.crowns.${f}`)).join('+'),id+'Crowns'),
      column(clears,id+'Trial'),
      column(num(`${progress}.best`),id+'Best'),
      column(num(`${progress}.braveBest`),id+'BraveBest'),
      column(num(`${progress}.braveCrowns`),id+'BraveCrowns'),
      column(`CASE WHEN ${legacyBrave} AND ${clears}>0 THEN ${cupJson(record+'.log')} END`,id+'TrialLog'),
    );
  }
  return 'SELECT '+columns.join(',')+' FROM '+(mysql?mysqlSource:table)+' a LEFT JOIN '+
    '(SELECT player,COUNT(*) AS games,SUM(won) AS wins FROM (SELECT winner AS player,1 AS won FROM '+matches+
    ' UNION ALL SELECT loser AS player,0 AS won FROM '+matches+') scores GROUP BY player) m ON m.player=a.openid';
}
const number=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Math.min(Number(v),999999999):0;
function readArray(value){
  if(value==null)return [];
  try{
    const items=JSON.parse(value);
    if(Array.isArray(items))return items;
  }catch(_){}
  return [];
}
function trialStandings(row){
  let runBest=0;
  for(const score of readArray(row.trialRunResults).slice(0,TRIAL_STAGES)){
    if(!Array.isArray(score)||!(score[0]>score[1]))break;
    runBest++;
  }
  const runBrave=row.trialRunMedal===1||row.trialRunMedal==='true';
  return Object.fromEntries(SERIES.map(id=>{
    const passes=number(row[id+'Trial']);
    // Older saves can identify the difficulty through a retained trophy or the current run.
    const loggedBrave=readArray(row[id+'TrialLog']).filter(entry=>entry?.f==='trial'&&entry.medal===true).length;
    const bravePasses=Math.min(passes,Math.max(number(row[id+'BraveCrowns']),loggedBrave));
    const currentBest=row.trialRunSeries===id?runBest:0;
    const braveBest=bravePasses>0?TRIAL_STAGES:Math.min(TRIAL_STAGES,Math.max(number(row[id+'BraveBest']),runBrave?currentBest:0));
    const best=passes>0?TRIAL_STAGES:Math.min(TRIAL_STAGES,Math.max(number(row[id+'Best']),currentBest,braveBest));
    return [id,{best,passes,braveBest,bravePasses}];
  }));
}
const braveTotal=row=>SERIES.reduce((total,id)=>total+row.trialBySeries[id].bravePasses,0);
function compile(rows){
  const match=[],cup=[];
  for(const r of rows){
    const id=r.id,nickname=(String(r.nickname||'').trim()||'羽友 '+String(id).slice(-6)).slice(0,24);
    const identity={id,nickname,avatarUrl:cleanAvatar(r.avatarUrl),char:cleanChar(r.char)};
    const games=number(r.games),wins=Math.min(games,number(r.wins));
    if(games){
      const rate=Math.round(wins/games*1000)/10;
      const points=Math.round(100*(wins+2)/(games+4)*Math.log2(1+wins));
      match.push({...identity,games,wins,rate,points});
    }
    const played=number(r.played),victories=Math.min(played,number(r.victories));
    const formatCrowns={trial:number(r.crownTrial),eight:number(r.crownEight),sixteen:number(r.crownSixteen),groups:number(r.crownGroups)};
    const seriesCrowns={rookie:number(r.rookieCrowns),open:number(r.openCrowns),masters:number(r.mastersCrowns)};
    const rawCrowns=r.crowns!=null?number(r.crowns):(formatCrowns.trial+formatCrowns.eight+formatCrowns.sixteen+formatCrowns.groups);
    const crowns=Math.min(victories,rawCrowns);
    if(played){
      const brave=Math.min(crowns,number(r.brave)),best=Math.min(9,number(r.best)),braveBest=Math.min(9,Math.max(brave>0?9:0,number(r.braveBest)));
      const trialBySeries=trialStandings(r);
      const {passes:trialPasses,best:trialBest,bravePasses:trialBrave,braveBest:trialBraveBest}=trialBySeries.masters;
      let points=victories*CUP_SCORING.win+crowns*CUP_SCORING.crown, eligibleCrowns=crowns;
      for(const id of SERIES){
        const {best,passes,bravePasses}=trialBySeries[id], weights=CUP_SCORING.trial[id];
        const clears=Math.min(passes,eligibleCrowns);
        eligibleCrowns-=clears;
        // Each clear already earned the base crown points above.
        points+=best*weights.stage+clears*(weights.clear-CUP_SCORING.crown)+Math.min(clears,bravePasses)*weights.brave;
      }
      cup.push({...identity,games:played,wins:victories,crowns,formatCrowns,seriesCrowns,brave,best,braveBest,
        trialBySeries,trialPasses,trialBest,trialBrave,trialBraveBest,points});
    }
  }
  const idOrder=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
  match.sort((a,b)=>b.points-a.points||b.wins-a.wins||b.rate-a.rate||idOrder(a,b));
  cup.sort((a,b)=>b.points-a.points||braveTotal(b)-braveTotal(a)||b.crowns-a.crowns||b.wins-a.wins||idOrder(a,b));
  for(const list of [match,cup])list.forEach((row,i)=>{row.rank=i+1;});
  return {match,cup,at:Date.now()};
}
function page(snapshot,kind,userId){
  const list=snapshot[kind];
  const result={kind,at:snapshot.at,total:list.length,rows:list.slice(0,50),me:userId?list.find(v=>v.id===userId)||null:null};
  if(kind==='cup')result.scoring=CUP_SCORING;
  return result;
}
module.exports={projection,compile,page};
