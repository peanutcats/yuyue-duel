'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Accounts}=require('../server/accounts');
const {SQLiteStore}=require('../server/account-store');
const {YY}=require('../server/rooms');
const {month}=require('../server/seasons');
const {loadGame}=require('./wechat-test-harness');
const last=Date.parse('2026-12-31T23:59:59.999+08:00');
async function setup(t,n){
  t.mock.timers.enable({apis:['Date'],now:last});
  const store=new SQLiteStore(':memory:'),ac=new Accounts({store,exchange:async code=>({openid:'private-'+code,key:'test'})});
  t.after(()=>store.close());
  const users=[];
  for(let i=0;i<n;i++){
    const login=await ac.login(String(i));
    users.push(await ac.authenticate(login.token));
  }
  return {store,ac,users};
}
test('Shanghai monthly cutoff, top three only, idempotent claiming and independent equip state',async t=>{
  const {ac,store,users}=await setup(t,5);
  assert.equal(month(),'2026-12');
  const matches=[];
  for(let i=0;i<4;i++)for(let j=0;j<5-i;j++){
    const m={id:String(matches.length).padStart(32,'0'),players:[users[i].openid,users[4].openid],winner:0};
    matches.push(m);await ac.recordRankedMatch(m);
  }
  const a=await ac.seasonPage('match',users[2].user);
  assert.equal(a.me.rank,3);assert.equal(a.award,null);
  assert.ok(!/private-|openid|session|ledger/.test(JSON.stringify(a)));
  await assert.rejects(ac.seasonReward(users[0],'claim'),{status:403});
  t.mock.timers.tick(1);
  assert.equal(month(),'2027-01');
  await ac.recordRankedMatch(matches[0]);
  const newSeason=await ac.seasonPage('match',users[2].user);
  assert.equal(newSeason.total,0);
  assert.deepEqual(newSeason.award,{month:'2026-12',kind:'match',rank:3});
  assert.equal((await ac.seasonPage('match',null)).award,null);
  for(const u of users.slice(0,3)){
    const [first,duplicate]=await Promise.all([ac.seasonReward(u,'claim'),ac.seasonReward(u,'claim')]);
    assert.equal(first.user.forge,'on');assert.deepEqual(duplicate,first);
  }
  await assert.rejects(ac.seasonReward(users[3],'claim'),{status:403});
  await assert.rejects(ac.seasonReward(users[3],'equip'),{status:403});
  const u=users[2];
  await ac.seasonReward(u,'remove');
  assert.equal((await ac.seasonReward(u,'claim')).user.forge,'off');
  await ac.seasonReward(u,'equip');
  assert.equal((await store.read(u.openid)).user.forge,'on');
  assert.equal((await ac.leaderboard('match',u.user.id)).me.games,3);
});
test('cup top 10 includes opening history and preserves the high-water mark after cloud rollback',async t=>{
  const {ac,store,users}=await setup(t,11);
  const make=wins=>{
    const save=YY.CloudSave.clean(null);
    Object.assign(save.profile.tournament.records.rookie,{played:wins,wins});
    return save;
  };
  for(const [i,u] of users.entries()){
    await ac.write(u,{baseRevision:0,save:make(150)});
    assert.equal((await store.read(u.openid)).cupLedger.months['2026-12'].rookieWins,150);
    await ac.write(u,{baseRevision:1,save:make(161-i)});
  }
  const u=users[9],board=await ac.seasonPage('cup',u.user);
  assert.equal(board.me.rank,10);assert.equal(board.me.wins,152);
  t.mock.timers.tick(1);
  await ac.write(u,{baseRevision:2,save:make(150)});
  await ac.write(u,{baseRevision:3,save:make(152)});
  assert.equal((await ac.seasonPage('cup',u.user)).total,0);
  await ac.write(u,{baseRevision:4,save:make(153)});
  const b=await ac.seasonPage('cup',u.user,true);
  assert.equal(b.me.games,1);assert.equal(b.me.wins,1);
  assert.deepEqual(b.award,{kind:'cup',rank:10,month:'2026-12'});
  assert.equal((await ac.seasonReward(u,'claim')).user.forge,'on');
  const outsider=users[10];
  await assert.rejects(ac.seasonReward(outsider,'claim'),{status:403});
  assert.ok(!(await store.read(outsider.openid)).user.forge);
});
test('announcements, skill previews, rankings, claim and outfit switch operate independently from scores',async t=>{
  for(const [width,height] of [[568,320],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,Y=h.YY,ac=a.account;t.after(()=>a.destroy());
    const user={id:'demo',nickname:'球友'},award={month:'2026-11',kind:'cup',rank:10};
    ac.user=user;ac.token='local';ac.authToken=async()=>ac.token;
    ac.request=async(path,method,data)=>path.endsWith('reward')?
      {user:{...user,forge:data.action==='remove'?'off':'on'},award}:
      {award,season:'2026-12',kind:path.split('/').pop(),rows:[],total:0,forge:ac.user.forge};
    h.click('announcement');h.click('announcement-forge');await new Promise(setImmediate);
    for(const id of ['shensuo','jixie','youyou','xuanpai']){
      h.click('forge-skill-'+id);h.frames(48);
      const m=a.ui.forgeView.replay.m;
      assert.equal(a.R.lookOf(m,0).forge,true);
      assert.equal(a.ui.forgeView.replay.id,id);
      assert.ok(!ac.user.forge);
      for(const b of a.ui.buttons)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+1&&b.y+b.h<=a.ui.H+1,b.id);
    }
    for(const [i,state] of ['on','off','on'].entries()){
      h.click('skin-card-'+(state==='on'?'forge':'classic'));
      h.click('forge-action');await new Promise(setImmediate);
      assert.equal(ac.user.forge,state);
      assert.equal(Y.forgeActive(),state==='on');
      assert.equal(!!a.ui.rewardCelebration,i===0);
      if(i===0)h.click('cel-close');
    }
    const m={players:[{},{}],looks:[Y.lookOf('dingding'),Y.lookOf('dingding')],identities:[ac.user,{}]};
    assert.ok(a.R.lookOf(m,0).forge);assert.ok(!a.R.lookOf(m,1).forge);
    h.click('back');assert.equal(a.screen,'announcement');
    h.click('back');h.click('leaderboard');await new Promise(setImmediate);
    h.click('rank-kind-cup');await new Promise(setImmediate);
    assert.equal(a.screen,'leaderboard');assert.equal(a.ui.rankPage.kind,'cup');
    h.click('rank-forge');h.click('back');assert.equal(a.screen,'leaderboard');
  }
});


test('a previously granted skin survives real monthly qualification, reclaims, retries and an unequipped state',async t=>{
  const {ac,store,users:[u,other]}=await setup(t,2);
  const grant={kind:'playtest',grantedAt:last};
  await store.update(u.openid,a=>{a.user.forge='on';a.forgeAward=grant;});
  await ac.recordRankedMatch({id:'d'.repeat(32),players:[u.openid,other.openid],winner:0});
  t.mock.timers.tick(1);
  const page=await ac.seasonPage('match',(await store.read(u.openid)).user);
  assert.deepEqual(page.award,{month:'2026-12',kind:'match',rank:1});
  assert.equal(page.forge,'on');
  const retry=()=>ac.seasonReward(u,'claim','forge');
  assert.equal((await retry()).user.forge,'on');
  await ac.seasonReward(u,'remove','forge');
  const before=await store.read(u.openid);
  ac.invalidateSeason();
  const results=await Promise.all([retry(),retry(),retry()]);
  assert.ok(results.every(r=>r.user.forge==='off'&&!JSON.stringify(r).includes('playtest')));
  assert.deepEqual((await store.read(u.openid)).forgeAward,grant);
  assert.deepEqual(await store.read(u.openid),before);
  await assert.rejects(ac.seasonReward(u,'claim','unknown'),{status:400});
});


test('accounts that first sync after December do not enter the closed opening season',async t=>{
  const {ac,users:[u]}=await setup(t,1);
  t.mock.timers.tick(1);
  const save=YY.CloudSave.clean(null);
  Object.assign(save.profile.tournament.records.rookie,{played:300,wins:280});
  await ac.write(u,{baseRevision:0,save});
  let cup=await ac.seasonPage('cup',u.user);
  assert.equal(cup.award,null);assert.equal(cup.me,null);
  Object.assign(save.profile.tournament.records.rookie,{played:301,wins:281});
  await ac.write(u,{baseRevision:1,save});
  cup=await ac.seasonPage('cup',u.user,true);
  assert.equal(cup.award,null);assert.equal(cup.me.games,1);assert.equal(cup.me.wins,1);
  await assert.rejects(ac.seasonReward(u,'claim'),{status:403});
});


test('season page serves the last snapshot while refreshing after a score change',async t=>{
  const {ac,users:[u]}=await setup(t,1);
  const save=YY.CloudSave.clean(null);
  Object.assign(save.profile.tournament.records.rookie,{played:1,wins:1});
  await ac.write(u,{baseRevision:0,save});
  const first=await ac.seasonPage('cup',u.user);
  assert.equal(first.me.games,1);
  Object.assign(save.profile.tournament.records.rookie,{played:2,wins:2});
  await ac.write(u,{baseRevision:1,save});
  const stale=await ac.seasonPage('cup',u.user);
  assert.equal(stale.me.games,1);
  const fresh=await ac.seasonPage('cup',u.user,true);
  assert.equal(fresh.me.games,2);
  assert.equal((await ac.seasonPage('cup',u.user)).me.games,2);
});


test('a new process restores the persisted season snapshot before refreshing',async t=>{
  const {ac,store,users:[u]}=await setup(t,1);
  const save=YY.CloudSave.clean(null);
  Object.assign(save.profile.tournament.records.rookie,{played:1,wins:1});
  await ac.write(u,{baseRevision:0,save});
  assert.equal((await ac.seasonPage('cup',u.user)).me.games,1);
  const snapshot=await store.readLeaderboardSnapshot('season');
  assert.equal(snapshot.key,'2026-12');
  // Change the stored ledger without invalidating the old Accounts instance.
  await store.update(u.openid,a=>{a.cupLedger.months['2026-12'].rookiePlayed=9;});
  const other=new Accounts({store,exchange:async()=>({openid:'other',key:'other'})});
  const restored=await other.seasonPage('cup',u.user);
  assert.equal(restored.me.games,1);
  const fresh=await other.seasonPage('cup',u.user,true);
  assert.equal(fresh.me.games,9);
});

test('repeated tournament and check-in claims preserve an unequipped outfit in both account and save',async t=>{
  const {ac,store,users:[user]}=await setup(t,1);
  const save=YY.CloudSave.clean(null);
  const skins=['prism','luna','vibe','tempest','tide'];
  save.profile.retention.checkInDays=7;
  Object.assign(save.profile.tournament.records.masters,{played:12,wins:12,best:1,
    heroes:['xiaohong','xingxing','ranran','lingfeng'],crowns:{eight:4}});
  await ac.write(user,{baseRevision:0,save});
  for(const skin of skins){
    assert.equal((await ac.seasonReward(user,'claim',skin)).user[skin],'on',skin);
    await ac.seasonReward(user,'remove',skin);
    assert.equal((await ac.seasonReward(user,'claim',skin)).user[skin],'off',skin);
    assert.equal((await store.read(user.openid)).save.profile.skins[skin],'off',skin);
    assert.equal((await ac.seasonReward(user,'equip',skin)).user[skin],'on',skin);
  }
});
