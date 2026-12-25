'use strict';
const rankings = require('./leaderboard');
const {createHash}=require('node:crypto');
// One named playtester. Match only the immutable public ID read from the
// account store. Never grant based on a client-supplied ID or save file.
const playtestDigest='efc716b170860e96e293f2361bb4b26839ac82341f37703bd16454c1a71cf10c';
function grantPlaytest(account){
  const user=account.user;
  if(user.forge||account.forgeAward||!user.id)return false;
  if(createHash('sha256').update('forge-playtest/'+user.id).digest('hex')!==playtestDigest)return false;
  user.forge='on';
  account.forgeAward={kind:'playtest',grantedAt:Date.now()};
  return true;
}
const tiers = ['rookie','open','masters'];
const formats = ['trial','eight','sixteen','groups'];
const limits = {match:3,cup:10};
const mastersSkins = {
  prism: {hero:'xiaohong',name:'小红'}, luna: {hero:'xingxing',name:'星星'},
  vibe: {hero:'ranran',name:'冉冉'}, tempest: {hero:'lingfeng',name:'凌风'},
};
const month = (now=Date.now()) => new Date(now+28800000).toISOString().slice(0,7);
const count = x => Number.isSafeInteger(x) && x>0 ? x : 0;

// The first monthly release went live in December. Its legacy rows lack a
// reliable completion time. Never derive this key from the deployment date.
const openingMonth='2026-12';

// Old saves already contain the wins recorded in the initial incremental
// ledger. Take the greatest known counter, never add the two copies together.
function openingCup(cup,state){
  const row={...state.months?.[openingMonth]};
  const progress=cup?.progress,run=cup?.run;
  const legacyBrave=count(progress?.braveCrowns)>tiers.reduce((n,id)=>n+count(progress?.series?.[id]?.braveCrowns),0);
  const keep=(key,value)=>{
    const n=Math.max(count(value),count(row[key]),count(state.high?.[key]));
    if(n)row[key]=n;
  };
  for(const id of tiers){
    const r=cup?.records?.[id],series=progress?.series?.[id];
    keep(id+'Played',r?.played);
    keep(id+'Wins',r?.wins);
    for(const f of formats)keep(id+f,r?.crowns?.[f]);
    keep(id+'BraveCrowns',series?.braveCrowns);
    if(legacyBrave&&row[id+'trial']&&Array.isArray(r?.log)){
      const brave=r.log.filter(e=>e?.f==='trial'&&e.medal===true).length;
      keep(id+'BraveCrowns',Math.min(row[id+'trial'],brave));
    }
    keep(id+'Best',series?.best);
    keep(id+'BraveBest',series?.braveBest);
    if(run?.format==='trial'&&run.series===id&&Array.isArray(run.results)){
      let best=0;
      for(const score of run.results.slice(0,9)){
        if(!Array.isArray(score)||!(score[0]>score[1]))break;
        best++;
      }
      keep(id+'Best',best);
      if(run.build?.medal)keep(id+'BraveBest',best);
    }
  }
  keep('best',progress?.best);
  keep('braveBest',progress?.braveBest);
  keep('brave',progress?.braveCrowns);
  return tiers.some(id=>row[id+'Played'])?row:null;
}

// Use the same projection for inactive accounts and writers. Only a normal,
// committed save persists the opening balance, before any next-month delta.
// This keeps January uploads out of December without a bulk database rewrite.
function recordCup(a, prior, next, key=month()) {
  const state=a.cupLedger ||= {high:{},months:{}};
  let imported=false;
  if(key>=openingMonth&&!state.openingIncluded){
    const base=openingCup(prior||(key===openingMonth?next:null),state);
    if(base){
      state.months[openingMonth]=base;
      imported=true;
    }
    state.openingIncluded=true;
  }
  prior ||= next;
  const row=state.months[key] || {};
  let changed=false;
  function add(name, before, after) {
    const base=Math.max(count(before),count(state.high[name]));
    const n=Math.max(base,count(after));
    state.high[name]=n;
    if(n>base){row[name]=(row[name]||0)+n-base;changed=true;}
    return n-base;
  }
  for(const id of tiers){
    const before=prior?.records?.[id], r=next.records[id], old=prior?.progress?.series?.[id], s=next.progress.series?.[id];
    add(id+'Played',before?.played,r.played);
    const won=add(id+'Wins',before?.wins,r.wins);
    for(const f of formats)add(id+f,before?.crowns?.[f],r.crowns[f]);
    add(id+'BraveCrowns',old?.braveCrowns,s?.braveCrowns);
    if(!won)continue;
    // The all-time best must not be re-awarded in a new month.
    const run=next.run;
    if(run?.format==='trial'&&run.series===id){
      let best=0;
      for(const [l,r] of run.results){if(l<=r)break;best++;}
      row[id+'Best']=Math.max(row[id+'Best']||0,best);
      if(run.build?.medal)row[id+'BraveBest']=Math.max(row[id+'BraveBest']||0,best);
    }
    for(const field of ['best','braveBest'])if(count(s?.[field])>count(old?.[field])){
      const name=id+field[0].toUpperCase()+field.slice(1);
      row[name]=Math.max(row[name]||0,s[field]);
    }
  }
  if(key===openingMonth){
    // Refresh the cumulative trial bests too. Clearing or restoring a save
    // must not reduce the opening balance or count it as another result.
    const totals=openingCup(next,state);
    if(totals){
      for(const [name,value] of Object.entries(totals)){
        if(value>count(row[name])){row[name]=value;changed=true;}
      }
    }
  }
  if(changed)state.months[key]=row;
  return changed||imported;
}

function flatten(row){
  const result={played:0,victories:0,crowns:0,brave:0};
  for(const id of tiers){
    result.played+=row[id+'Played']||0;
    result.victories+=row[id+'Wins']||0;
    result.brave+=result[id+'BraveCrowns']=row[id+'BraveCrowns']||0;
    result[id+'Best']=row[id+'Best']||0;
    result[id+'BraveBest']=row[id+'BraveBest']||0;
    result[id+'Trial']=row[id+'trial']||0;
    result[id+'Crowns']=0;
    for(const f of formats){
      const k='crown'+f[0].toUpperCase()+f.slice(1),n=row[id+f]||0;
      result[k]=(result[k]||0)+n;
      result.crowns+=n;
      result[id+'Crowns']+=n;
    }
  }
  result.brave=Math.max(result.brave,count(row.brave));
  result.best=count(row.best);
  result.braveBest=count(row.braveBest);
  return result;
}

function seasonProjection(table,pg,mysql){
  // MySQL stores eight revisions in LONGTEXT. Materialize the small documents
  // in one pass, as in the all-time projection. Missing paths are omitted.
  const source=mysql?
    "(SELECT openid,JSON_EXTRACT(data,'$.user','$.save.profile.tournament','$.save.profile.sel','$.cupLedger') AS fields FROM "+table+" LIMIT 18446744073709551615) compact":table;
  const field=(path,...positions)=>{
    if(!mysql)return pg?"data::json #>> '{"+path.split('.').join(',')+"}'":"json_extract(data,'$."+path+"')";
    const tail=path.replace(/^(user|save\.profile\.tournament|save\.profile\.sel|cupLedger)\./,'');
    const values=positions.map(i=>"JSON_EXTRACT(fields,'$["+i+"]."+tail+"')");
    return "JSON_UNQUOTE("+(values.length>1?'COALESCE('+values.join(',')+')':values[0])+')';
  };
  const cup=path=>field('save.profile.tournament.'+path,1);
  const ledger=path=>field('cupLedger.'+path,3,2,1);
  return 'SELECT openid,'+[
    field('user.id',0)+' AS uid',field('user.nickname',0)+' AS nick',field('user.avatarUrl',0)+' AS avatar',
    field('save.profile.sel.char',2,1)+' AS hero',ledger('months')+' AS ledger',ledger('high')+' AS peak',
    ledger('openingIncluded')+' AS seeded',cup('records')+' AS resultsbyseries',cup('progress.series')+' AS progressbyseries',
    cup('progress.best')+' AS best',cup('progress.braveBest')+' AS bravebest',cup('progress.braveCrowns')+' AS brave',
    cup('run.format')+' AS runformat',cup('run.series')+' AS runseries',cup('run.results')+' AS runresults',
    cup('run.build.medal')+' AS medal',
  ].join(',')+' FROM '+source;
}
const flag=x=>x===1||x==='true'||x===true;
const parse=x=>typeof x==='string'?JSON.parse(x):x;
function openingFromRow(p,months){
  const progress={series:parse(p.progressbyseries),best:Number(p.best),braveBest:Number(p.bravebest),braveCrowns:Number(p.brave)};
  const run={format:p.runformat,series:p.runseries,results:parse(p.runresults),build:{medal:flag(p.medal)}};
  return openingCup({records:parse(p.resultsbyseries),progress,run},{months,high:parse(p.peak)});
}

// The database returns public identities, monthly counters and aggregate match
// results only. Resolve internal identifiers before returning any board.
async function readBoards(store,key) {
  await store.ready();
  const pg=!!store.accounts, mysql=!pg&&!store.db;
  const table=store.accounts||'yy_accounts', games=store.matches||'yy_ranked_matches';
  async function rows(sql){
    if(store.db)return store.db.prepare(sql).all();
    const r=await store.pool.query(sql);
    return pg?r.rows:r[0];
  }
  const [people,scores]=await Promise.all([
    rows(seasonProjection(table,pg,mysql)),
    rows("SELECT periodkey,player,COUNT(*) AS played,SUM(won) AS wins FROM ("+
      "SELECT COALESCE(NULLIF(season,''),'"+openingMonth+"') AS periodkey,winner AS player,1 AS won FROM "+games+
      " UNION ALL SELECT COALESCE(NULLIF(season,''),'"+openingMonth+"'),loser AS player,0 AS won FROM "+games+
      ") results GROUP BY periodkey,player")
  ]);
  const identities=new Map(),months=new Map(),awards=new Map();
  function get(k,p){
    if(!months.has(k))months.set(k,new Map());
    const group=months.get(k);
    if(!group.has(p.id))group.set(p.id,{...p});
    return group.get(p.id);
  }
  for(const p of people){
    const identity={id:p.uid,nickname:p.nick,avatarUrl:p.avatar,char:p.hero};
    identities.set(p.openid,identity);
    const entries=parse(p.ledger)||{};
    if(key>=openingMonth&&!flag(p.seeded)){
      const opening=openingFromRow(p,entries);
      if(opening)entries[openingMonth]=opening;
    }
    for(const [k,row] of Object.entries(entries))Object.assign(get(k,identity),flatten(row));
  }
  for(const s of scores){
    const p=identities.get(s.player);
    if(p)Object.assign(get(s.periodkey,p),{games:s.played,wins:s.wins});
  }
  let active;
  for(const k of [...months.keys()].sort()){
    if(k>key)continue;
    const board=rankings.compile(months.get(k).values());
    if(k===key){active=board;continue;}
    for(const [kind,n] of Object.entries(limits)){
      for(const row of board[kind].slice(0,n))awards.set(row.id,{month:k,kind,rank:row.rank});
    }
  }
  return {key,active:active||rankings.compile([]),awards};
}

function install(accounts){
  let cache,loading,revision=0,retryAt=0;
  accounts.invalidateSeason=()=>{revision++;};
  function restore(raw,key){
    if(!raw||raw.key!==key||!raw.active||!Array.isArray(raw.active.match)||!Array.isArray(raw.active.cup)||
       !Number.isFinite(raw.active.at)||!Array.isArray(raw.awards))return null;
    return {key,active:raw.active,awards:new Map(raw.awards)};
  }
  function persist(result){
    const snapshot={key:result.key,active:result.active,awards:[...result.awards]};
    try{Promise.resolve(accounts.store?.writeLeaderboardSnapshot?.('season',snapshot)).catch(()=>{});}catch(_){}
  }
  function refresh(key,rev){
    if(!loading){
      const start=Date.now();
      loading=readBoards(accounts.store,key).then(result=>{
        retryAt=0;
        if(Date.now()-start>=4000)accounts.logger?.warn?.('[season] slow refresh ms',Date.now()-start);
        cache={...result,rev};
        persist(cache);
        return cache;
      }).catch(e=>{
        retryAt=Date.now()+5000;
        accounts.logger?.warn?.('[season] refresh failed',e.code||e.name);
        throw e;
      }).finally(()=>{loading=null;});
    }
    return loading;
  }
  async function restoreCache(key){
    if(cache?.key===key)return cache;
    let raw;
    try{raw=await accounts.store?.readLeaderboardSnapshot?.('season');}catch(_){raw=null;}
    const restored=restore(raw,key);
    if(!restored)return null;
    // A snapshot loaded from the store has no local revision; treat it as stale
    // so the next read still refreshes it in the background.
    cache={...restored,rev:-1};
    return cache;
  }
  async function load({fresh=false}={}){
    const key=month(),rev=revision;
    const snapshot=await restoreCache(key);
    if(snapshot){
      const age=Date.now()-snapshot.active.at;
      if(snapshot.rev===rev&&age<120000){
        if(age>=15000&&Date.now()>=retryAt)refresh(key,rev).catch(()=>{});
        return snapshot;
      }
      // Stale-while-revalidate: page reads use the last completed snapshot and
      // refresh in the background. Reward claims pass fresh=true and wait.
      if(!fresh){if(Date.now()>=retryAt)refresh(key,rev).catch(()=>{});return snapshot;}
    }
    const result=await refresh(key,rev);
    if(result.key!==month()||result.rev!==rev)return load({fresh});
    return result;
  }
  accounts.seasonPage=async(kind,user,fresh=false)=>{
    const {key,active,awards}=await load({fresh});
    return {...rankings.page(active,kind,user?.id),season:key,limits,
      award:user?awards.get(user.id)||null:null,forge:user?.forge||null};
  };
  const receipt=a=>({
    user:{...a.user,nickname:a.user.nickname||'羽友 '+a.user.id.slice(-6)},
    award:a.forgeAward?.month?a.forgeAward:null,
  });
  accounts.seasonReward=async(s,action,skin='forge')=>{
    const masters=typeof skin==='string'&&Object.hasOwn(mastersSkins,skin)&&mastersSkins[skin];
    if((!masters&&skin!=='forge'&&skin!=='tide')||!['claim','equip','remove'].includes(action))
      throw Object.assign(Error('操作无效'),{status:400});
    if(skin!=='forge'){
      const {YY}=require('./rooms');
      return accounts.store.update(s.openid,a=>{
        const profile=a.save?.profile;
        const owned=a.user[skin]||profile?.skins?.[skin];
        const qualified=owned||(masters?YY.Tournament.hasMastersClear(profile?.tournament,masters.hero):YY.Retention.hasSevenDayClear(profile));
        if(!qualified){
          const reason=masters?`请先使用${masters.name}通关锦标赛大师难度`:'请先完成七日签到满 7 天';
          throw Object.assign(Error(reason),{status:403,code:'NOT_QUALIFIED'});
        }
        // Retrying a claim after switching to Classic must not re-equip the reward.
        const next=action==='claim'&&owned?owned:action==='remove'?'off':'on';
        a.user[skin]=next;
        if(profile)profile.skins={...profile.skins,[skin]:next};
        return receipt(a);
      });
    }
    // An existing entitlement (including an unequipped one) is a successful
    // claim. Do not depend on leaderboards or rewrite the original grant.
    let award;
    if(action==='claim'){
      const saved=await accounts.store.read(s.openid);
      if(saved?.user.forge)return receipt(saved);
      award=(await load({fresh:true})).awards.get(s.user.id);
    }
    return accounts.store.update(s.openid,a=>{
      // Check under the row lock too, in case another request just claimed it.
      if(!a.user.forge){
        if(!award)throw Object.assign(Error('暂不可领取'),{status:403,code:'NOT_QUALIFIED'});
        a.forgeAward=award;
        a.user.forge='on';
      }else if(action!=='claim')a.user.forge=action==='equip'?'on':'off';
      return receipt(a);
    });
  };
}
module.exports={install,month,openingMonth,recordCup,grantPlaytest};
