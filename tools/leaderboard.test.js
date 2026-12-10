'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{Readable}=require('node:stream');
const {Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
const {bridgeHandler,RemoteAccounts}=require('../server/account-bridge'),{Rooms,YY}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
function request(handler,path,headers={},body,method=body?'POST':'GET'){
  const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);req.method=method;req.url=path;
  req.socket={remoteAddress:'127.0.0.1'};req.headers={...headers,...(body?{'content-type':'application/json'}:{})};
  return new Promise((resolve,reject)=>{let status;const res={setHeader(){},writeHead(v){status=v;},end(data){resolve({status,body:JSON.parse(data)});}};
    Promise.resolve(handler(req,res,path)).catch(reject);});
}
test('real multiplayer result is written once, survives refreshes and ranks every account across pages with no private fields',async t=>{
  const store=new SQLiteStore(':memory:'),ac=new Accounts({store,exchange:async code=>({openid:'private-'+code,key:'key-'+code})});
  t.after(()=>ac.close());
  const a=await ac.login('alpha'),b=await ac.login('beta'),rooms=new Rooms();let tasks=[],serial=0;
  rooms.onRankedResult=r=>tasks.push(ac.recordRankedMatch(r));
  function finish(kind,bot=false){
    const room=rooms.makeRoom({});room.id=(++serial).toString(16).padStart(32,'a');room.kind=kind;
    room.chars=['pupil','dingding'];room.match={phase:'over',score:[7,1],winner:0};
    room.players=[{rankAccount:'private-alpha'},{rankAccount:'private-beta',botLevel:bot?'normal':null}];rooms.broadcastRoom=()=>{};
    rooms.recordResult(room);rooms.recordResult(room);return room.id;
  }
  finish('friend');finish('matchmaking',true);assert.equal(tasks.length,0);
  const id=finish('matchmaking');await Promise.all(tasks);
  await Promise.all(Array.from({length:3},()=>ac.recordRankedMatch({id,players:['private-alpha','private-beta'],winner:0})));
  let board=await ac.leaderboard('match',b.user.id);assert.equal(board.total,2);assert.equal(board.me.rank,2);assert.equal(board.rows[0].games,1);
  const session=await ac.authenticate(a.token),save=YY.CloudSave.clean(null);
  save.profile.sel.char='ranran';
  Object.assign(save.profile.tournament.records.open,{played:8,wins:6});save.profile.tournament.records.open.crowns.eight=1;
  save.profile.tournament.records.masters.played=9;save.profile.tournament.records.masters.wins=9;save.profile.tournament.records.masters.crowns.trial=1;
  save.profile.tournament.progress.best=9;save.profile.tournament.progress.braveBest=6;save.profile.tournament.progress.braveCrowns=1;
  await ac.write(session,{baseRevision:0,save});
  await store.update('private-alpha',acc=>{acc.user.avatarUrl='https://thirdwx.qlogo.cn/mmopen/alpha/132';});
  for(let i=0;i<53;i++)await store.update('other-'+i,acc=>{acc.user.nickname='选手'+i;acc.user.avatarUrl=i===0?'https://evil.example/bad.png':'';acc.save=YY.CloudSave.clean(null);Object.assign(acc.save.profile.tournament.records.rookie,{played:100,wins:100});acc.save.profile.tournament.records.rookie.crowns.sixteen=2;});
  ac.rankCache=null;board=await ac.leaderboard('cup',a.user.id);
  assert.equal(board.rows.length,50);assert.equal(board.total,54);assert.equal(board.me.rank,54);
  assert.equal(board.me.points,15+15*2+20*1+3*9);
  assert.equal(board.me.avatarUrl,'https://thirdwx.qlogo.cn/mmopen/alpha/132');
  assert.equal(board.me.char,'ranran');
  assert.deepEqual(board.me.formatCrowns,{trial:1,eight:1,sixteen:0,groups:0});
  assert.deepEqual(board.me.seriesCrowns,{rookie:0,open:1,masters:1});
  assert.equal(board.me.best,9);assert.equal(board.me.braveBest,9);assert.equal(board.me.brave,1);
  assert.equal(board.rows[0].avatarUrl,'','unsafe avatar host is stripped');
  const wire=JSON.stringify(board);assert.ok(!/openid|private-alpha|session|history|evil\.example/.test(wire));
  const handler=ac.handle.bind(ac);
  const guest=await request(handler,'/api/account/leaderboard/cup');assert.equal(guest.body.me,null);
  const member=await request(handler,'/api/account/leaderboard/match',{authorization:'Bearer '+a.token});
  assert.equal(member.body.me.rank,1);assert.equal((await request(handler,'/api/account/leaderboard/match',{authorization:'Bearer expired'})).status,401);
  const secret='a'.repeat(64),bridge=bridgeHandler(ac,secret),remote=new RemoteAccounts({origin:'https://bridge.example',secret,fetchAccount:async(u,opt)=>{
    const out=await request(bridge,u.pathname,Object.fromEntries(new Headers(opt.headers)),opt.body&&JSON.parse(opt.body),opt.method);
    return new Response(JSON.stringify(out.body),{status:out.status,headers:{'Content-Type':'application/json'}});
  }});
  assert.equal((await remote.authenticate(a.token)).openid,'private-alpha');
  await remote.recordRankedMatch({id:'b'.repeat(32),winner:1,players:['private-alpha','private-beta']});
  const proxied=await request(remote.handle.bind(remote),'/api/account/leaderboard/match',{authorization:'Bearer '+b.token});
  assert.equal(proxied.body.me.games,2);assert.equal(proxied.body.me.wins,1);
  assert.equal((await request(bridge,'/internal/account-bridge/match-result',{},{})).status,403);
});

test('both boards share a slow refresh and keep the last completed standings through a transient read failure',async t=>{
  const pending=[];
  const store={rankingRows:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))};
  const ac=new Accounts({store,logger:{warn(){}}});
  t.mock.timers.enable({apis:['Date'],now:1000});
  const first=ac.leaderboard('cup');
  t.mock.timers.tick(20000);
  const second=ac.leaderboard('match');
  assert.equal(pending.length,1);
  pending[0].resolve([{id:'YY1',nickname:'测试',games:2,wins:1,played:1,victories:1}]);
  assert.equal((await first).total,1);
  assert.equal((await second).rows[0].wins,1);
  t.mock.timers.tick(16000);
  assert.equal((await ac.leaderboard('match')).total,1);
  assert.equal((await ac.leaderboard('cup')).total,1);
  assert.equal(pending.length,2);
  pending[1].reject(Error('temporary'));
  await assert.rejects(ac.rankRefresh);
  assert.equal((await ac.leaderboard('cup')).rows[0].id,'YY1');
  assert.equal(pending.length,2);
  t.mock.timers.tick(120000);
  const recovered=ac.leaderboard('cup');
  pending[2].resolve([]);
  assert.deepEqual((await recovered).rows,[]);
});

test('compact leaderboard safely switches tabs, handles a late response, refresh failures and empty boards',async t=>{
  const h=loadGame({width:667,height:375,safe:true});t.after(()=>h.app.destroy());
  const a=h.app,u=a.ui,requests=[];
  a.account.request=(path)=>new Promise((resolve,reject)=>requests.push({path,resolve,reject}));
  h.click('leaderboard');assert.equal(a.screen,'leaderboard');
  h.click('rank-kind-cup');assert.match(requests[1].path,/cup$/);
  requests[1].resolve({kind:'cup',rows:[],total:0,me:null});await new Promise(setImmediate);u.draw();
  requests[0].resolve({kind:'match',rows:[],total:0,me:null});await new Promise(setImmediate);assert.equal(u.rankPage.data.kind,'cup');
  h.click('rank-refresh');requests[2].reject(Error('offline'));await new Promise(setImmediate);u.draw();assert.ok(u.rankPage.error);
  for(const b of u.buttons){assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);}
  h.click('rank-rules');h.click('dialog-submit');assert.equal(u.activeDialog,null);assert.equal(a.screen,'leaderboard');
  h.click('back');assert.equal(a.screen,'menu');
});

test('redesigned match and tournament leaderboards render avatars, per-format crowns, trial progress and interactive spotlight within bounds',async t=>{
  for(const [width,height]of [[667,375],[844,390]]){
    const h=loadGame({width,height,safe:true});t.after(()=>h.app.destroy());
    const a=h.app,u=a.ui;
    u.g.measureText=text=>({width:[...String(text)].reduce((n,c)=>n+(/[\x00-\xff]/.test(c)?5.5:10),0)});
    const matchData={kind:'match',total:2,me:{id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/me/132',char:'ranran',games:10,wins:6,rate:60,points:180},rows:[
      {id:'YY1',rank:1,nickname:'冠军球王',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/top/132',char:'tianchu',games:20,wins:17,rate:85,points:360},
      {id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/me/132',char:'ranran',games:10,wins:6,rate:60,points:180},
    ]};
    const cupData={kind:'cup',total:2,me:{id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'',char:'ranran',games:12,wins:10,crowns:2,formatCrowns:{trial:1,eight:1,sixteen:0,groups:0},seriesCrowns:{rookie:1,open:1,masters:0},brave:0,best:9,braveBest:5,points:67},rows:[
      {id:'YY1',rank:1,nickname:'羽冠大满贯',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/cup/132',char:'masters',games:40,wins:36,crowns:7,formatCrowns:{trial:2,eight:2,sixteen:1,groups:2},seriesCrowns:{rookie:2,open:2,masters:3},brave:2,best:9,braveBest:9,points:208},
      {id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'',char:'ranran',games:12,wins:10,crowns:2,formatCrowns:{trial:1,eight:1,sixteen:0,groups:0},seriesCrowns:{rookie:1,open:1,masters:0},brave:0,best:9,braveBest:5,points:67},
    ]};
    a.account.request=async path=>path.endsWith('/cup')?cupData:matchData;
    h.click('leaderboard');await new Promise(setImmediate);u.draw();
    assert.ok(h.texts.includes('冠军球王'));
    for(const b of u.buttons)if(b.h>0)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);
    h.click('rank-kind-cup');await new Promise(setImmediate);h.texts.length=0;u.draw();
    assert.ok(h.texts.includes('羽冠大满贯'));
    assert.ok(h.texts.includes('羽跃试炼'));
    assert.ok(h.texts.some(t=>/试炼 9\/9/.test(t)));
    assert.ok(h.texts.some(t=>/勇者通关 ×2/.test(t)));
    assert.ok(h.texts.some(t=>/八强 2/.test(t)));
    assert.ok(h.texts.some(t=>/小组 2/.test(t)));
    h.click('rank-row-1');u.draw();assert.equal(u.rankPage.selectedId,'YYME');
    h.click('rank-top');u.draw();assert.equal(u.rankPage.selectedId,null);
    for(const b of u.buttons)if(b.h>0)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);
  }
});
