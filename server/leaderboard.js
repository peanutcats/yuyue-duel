'use strict';

const SERIES=['rookie','open','masters'];
const FORMATS=['trial','eight','sixteen','groups'];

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
  // MySQL stores the full account, including eight historical saves, as LONGTEXT.
  // Extract the small subdocuments in one parse. LIMIT prevents the optimizer
  // from merging the derived table and repeating that parse for every statistic.
  const mysqlSource="(SELECT openid, JSON_EXTRACT(data,'$.user','$.save.profile.tournament','$.save.profile.sel.char') AS fields FROM "+table+" LIMIT 18446744073709551615)";
  const json=path=>dialect==='pg'?"data::json #>> '{"+path.split('.').join(',')+"}'":
    dialect==='mysql'?(path==='save.profile.sel.char'?"JSON_UNQUOTE(JSON_EXTRACT(a.fields,'$[2]'))":"JSON_UNQUOTE(JSON_EXTRACT(a.fields,'"+path.replace(/^user\./,'$[0].').replace(/^save\.profile\.tournament\./,'$[1].')+"'))")
    :"json_extract(data,'$."+path+"')";
  const num=path=>'COALESCE(CAST('+json('save.profile.tournament.'+path)+' AS '+(dialect==='mysql'?'SIGNED':'BIGINT')+'),0)';
  const sum=keys=>SERIES.flatMap(c=>keys.map(k=>num('records.'+c+'.'+k))).join('+');
  const seriesSum=c=>FORMATS.map(f=>num('records.'+c+'.crowns.'+f)).join('+');
  return 'SELECT '+json('user.id')+' AS id,'+json('user.nickname')+' AS nickname,'+
    json('user.avatarUrl')+' AS avatarUrl,'+json('save.profile.sel.char')+' AS char,'+
    'm.games,m.wins,'+sum(['played'])+' AS played,'+sum(['wins'])+' AS victories,'+
    sum(['crowns.eight','crowns.sixteen','crowns.groups','crowns.trial'])+' AS crowns,'+
    sum(['crowns.trial'])+' AS crownTrial,'+sum(['crowns.eight'])+' AS crownEight,'+
    sum(['crowns.sixteen'])+' AS crownSixteen,'+sum(['crowns.groups'])+' AS crownGroups,'+
    seriesSum('rookie')+' AS rookieCrowns,'+seriesSum('open')+' AS openCrowns,'+seriesSum('masters')+' AS mastersCrowns,'+
    num('progress.braveCrowns')+' AS brave,'+num('progress.best')+' AS best,'+num('progress.braveBest')+' AS braveBest FROM '+(dialect==='mysql'?mysqlSource:table)+' a LEFT JOIN '+
    '(SELECT player,COUNT(*) AS games,SUM(won) AS wins FROM (SELECT winner AS player,1 AS won FROM '+matches+
    ' UNION ALL SELECT loser AS player,0 AS won FROM '+matches+') scores GROUP BY player) m ON m.player=a.openid';
}
const number=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Math.min(Number(v),999999999):0;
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
      cup.push({...identity,games:played,wins:victories,crowns,formatCrowns,seriesCrowns,brave,best,braveBest,points:victories+15*crowns+20*brave+3*best});
    }
  }
  const idOrder=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
  match.sort((a,b)=>b.points-a.points||b.wins-a.wins||b.rate-a.rate||idOrder(a,b));
  cup.sort((a,b)=>b.points-a.points||b.brave-a.brave||b.crowns-a.crowns||b.wins-a.wins||idOrder(a,b));
  for(const list of [match,cup])list.forEach((row,i)=>{row.rank=i+1;});
  return {match,cup,at:Date.now()};
}
function page(snapshot,kind,userId){
  const list=snapshot[kind];
  return {kind,at:snapshot.at,total:list.length,rows:list.slice(0,50),me:userId?list.find(v=>v.id===userId)||null:null};
}
module.exports={projection,compile,page};
