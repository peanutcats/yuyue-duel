'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{Readable}=require('node:stream');
const { randomBytes } = require('node:crypto');
const {Accounts}=require('../server/accounts'),{MySQLStore,SQLiteStore}=require('../server/account-store');
const {bridgeHandler,RemoteAccounts}=require('../server/account-bridge'),{Rooms,YY}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
function request(handler,path,headers={},body,method=body?'POST':'GET'){
  const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);req.method=method;req.url=path;
  req.socket={remoteAddress:'127.0.0.1'};req.headers={...headers,...(body?{'content-type':'application/json'}:{})};
  return new Promise((resolve,reject)=>{let status;const res={setHeader(){},writeHead(v){status=v;},end(data){resolve({status,body:JSON.parse(data)});}};
    Promise.resolve(handler(req,res,path)).catch(reject);});
}
const mysqlSocket = process.env.YY_TEST_MYSQL_SOCKET;
async function mysqlFixture(t) {
  const config = { socketPath: mysqlSocket, user: 'root' };
  const admin = await require('mysql2/promise').createConnection(config);
  const database = 'yuyue_test_' + randomBytes(6).toString('hex');
  try { await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [database]); }
  catch (error) { await admin.end(); throw error; }
  const store = new MySQLStore({ ...config, database });
  t.after(async () => {
    try {
      await store.close();
      await admin.query('DROP DATABASE ??', [database]);
    } finally { await admin.end(); }
  });
  return store;
}

for (const backend of ['SQLite', 'MySQL']) test(`${backend} ranks multiplayer results once and both boards expose only public data`, {
  skip: backend === 'MySQL' && !mysqlSocket,
}, async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-17T10:00:00+08:00')});
  const store=backend==='MySQL'?await mysqlFixture(t):new SQLiteStore(':memory:');
  const ac=new Accounts({store,exchange:async code=>({openid:'private-'+code,key:'key-'+code})});
  if(backend==='SQLite')t.after(()=>ac.close());
  const a=await ac.login('alpha'),b=await ac.login('beta'),rooms=new Rooms();let tasks=[],serial=0;
  await store.update('private-beta',acc=>{acc.save={profile:{sel:{char:'pupil'}}};});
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
  assert.equal(board.me.char,'pupil');
  const session=await ac.authenticate(a.token),save=YY.CloudSave.clean(null);
  save.profile.chars.push('ranran');
  save.profile.sel.char='ranran';
  Object.assign(save.profile.tournament.records.open,{played:8,wins:6});save.profile.tournament.records.open.crowns.eight=1;
  save.profile.tournament.records.masters.played=9;save.profile.tournament.records.masters.wins=9;save.profile.tournament.records.masters.crowns.trial=1;
  save.profile.tournament.progress.best=9;save.profile.tournament.progress.braveBest=6;save.profile.tournament.progress.braveCrowns=1;
  save.profile.tournament.progress.series={open:{best:6,braveBest:0,braveCrowns:0},masters:{best:9,braveBest:6,braveCrowns:1}};
  await ac.write(session,{baseRevision:0,save:YY.CloudSave.clean(null)});
  await ac.write(session,{baseRevision:1,save});
  await store.update('private-alpha',acc=>{acc.user.avatarUrl='https://thirdwx.qlogo.cn/mmopen/alpha/132';});
  for(let i=0;i<53;i++)await store.update('other-'+i,acc=>{acc.user.nickname='选手'+i;acc.user.avatarUrl=i===0?'https://evil.example/bad.png':'';acc.save=YY.CloudSave.clean(null);Object.assign(acc.save.profile.tournament.records.rookie,{played:100,wins:100});acc.save.profile.tournament.records.rookie.crowns.sixteen=2;});
  ac.rankCache=null;board=await ac.leaderboard('cup',a.user.id,true);
  assert.equal(board.rows.length,50);assert.equal(board.total,54);assert.equal(board.me.rank,54);
  assert.equal(board.me.points,15+15+6*2+9*3+25+20);
  assert.equal(board.me.avatarUrl,'https://thirdwx.qlogo.cn/mmopen/alpha/132');
  assert.equal(board.me.char,'ranran');
  assert.deepEqual(board.me.formatCrowns,{trial:1,eight:1,sixteen:0,groups:0});
  assert.deepEqual(board.me.seriesCrowns,{rookie:0,open:1,masters:1});
  assert.equal(board.me.best,9);assert.equal(board.me.braveBest,9);assert.equal(board.me.brave,1);
  assert.equal(board.me.trialPasses,1);assert.equal(board.me.trialBest,9);assert.equal(board.me.trialBrave,1);assert.equal(board.me.trialBraveBest,9);
  assert.deepEqual(board.me.trialBySeries,{
    rookie:{best:0,passes:0,braveBest:0,bravePasses:0},
    open:{best:6,passes:0,braveBest:0,bravePasses:0},
    masters:{best:9,passes:1,braveBest:9,bravePasses:1},
  });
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
  const staleProxy=await request(remote.handle.bind(remote),'/api/account/leaderboard/match',{authorization:'Bearer '+b.token});
  assert.equal(staleProxy.status,200);assert.equal(staleProxy.body.me.games,1);
  await ac.rankRefresh;
  const proxied=await request(remote.handle.bind(remote),'/api/account/leaderboard/match',{authorization:'Bearer '+b.token});
  assert.equal(proxied.status,200);
  assert.equal(proxied.body.me.games,2);assert.equal(proxied.body.me.wins,1);
  const season=await request(remote.handle.bind(remote),'/api/account/season/cup',{authorization:'Bearer '+a.token});
  assert.equal(season.status,200);assert.equal(season.body.me.rank,54);
  assert.equal(season.body.total,54);assert.deepEqual(season.body.rows,board.rows);
  assert.equal(season.body.me.points,board.me.points);
  const denied=await request(remote.handle.bind(remote),'/api/account/season/reward',{authorization:'Bearer '+a.token},{action:'claim',rank:1});
  assert.equal(denied.status,403);
  const cup=await request(remote.handle.bind(remote),'/api/account/leaderboard/cup');
  assert.equal(cup.status,200);assert.equal(cup.body.total,54);assert.equal(cup.body.me,null);
  assert.deepEqual(cup.body.scoring,board.scoring);
  assert.equal((await request(bridge,'/internal/account-bridge/match-result',{},{})).status,403);
});

test('equal Trial results earn different points at each difficulty without counting a crown twice',async t=>{
  const store=new SQLiteStore(':memory:');t.after(()=>store.close());
  const ac=new Accounts({store,exchange:async code=>({openid:'private-'+code,key:'key-'+code})});
  const ids={};
  for(const id of ['rookie','open','masters']){
    const login=await ac.login(id),session=await ac.authenticate(login.token),save=YY.CloudSave.clean(null);
    const {records,progress}=save.profile.tournament;
    Object.assign(records[id],{played:25,wins:21});
    Object.assign(records[id].crowns,{trial:2,eight:1});
    Object.assign(progress,{best:9,braveBest:9,braveCrowns:1});
    progress.series[id]={best:9,braveBest:9,braveCrowns:1};
    await ac.write(session,{baseRevision:0,save});
    ids[id]=login.user.id;
  }
  const board=await ac.leaderboard('cup',ids.rookie);
  assert.deepEqual(board.rows.map(row=>row.id),[ids.masters,ids.open,ids.rookie]);
  assert.deepEqual(board.rows.map(row=>row.points),[21+15+2*25+9*3+20,21+15+2*20+9*2+10,21+15+2*15+9+5]);
  assert.deepEqual(board.scoring.trial,{
    rookie:{stage:1,clear:15,brave:5},open:{stage:2,clear:20,brave:10},masters:{stage:3,clear:25,brave:20},
  });
  assert.deepEqual(board.me.trialBySeries.rookie,{best:9,passes:2,braveBest:9,bravePasses:1});
  assert.deepEqual(board.me.trialBySeries.open,{best:0,passes:0,braveBest:0,bravePasses:0});
  assert.deepEqual(board.me.trialBySeries.masters,{best:0,passes:0,braveBest:0,bravePasses:0});
});

test('old Trial saves recover only difficulty-specific evidence from trophies and the current run',async t=>{
  const store=new SQLiteStore(':memory:');t.after(()=>store.close());
  const ac=new Accounts({store,exchange:async ()=>({openid:'private-old',key:'key-old'})});
  const login=await ac.login('old');
  await store.update('private-old',account=>{
    account.save={profile:{tournament:{
      progress:{best:9,braveBest:9,braveCrowns:4},
      records:{
        rookie:{played:24,wins:21,crowns:{trial:2,eight:1},log:[{f:'trial',medal:true},{f:'trial'},{f:'eight',medal:true}]},
        open:{played:4,wins:3},masters:{played:3,wins:0},
      },
      run:{format:'trial',series:'open',results:[[7,2],[7,4],[15,1],[4,7]],build:{medal:true}},
    }}};
  });
  const {me}=await ac.leaderboard('cup',login.user.id);
  assert.deepEqual(me.trialBySeries,{
    rookie:{best:9,passes:2,braveBest:9,bravePasses:1},
    open:{best:3,passes:0,braveBest:3,bravePasses:0},
    masters:{best:0,passes:0,braveBest:0,bravePasses:0},
  });
  assert.equal(me.points,24+15+2*15+9+5+3*2);
});

test('an older client that uploads no per-series buckets cannot erase them',async t=>{
  const store=new SQLiteStore(':memory:');t.after(()=>store.close());
  const ac=new Accounts({store,exchange:async code=>({openid:'private-'+code,key:'key-'+code})});
  const a=await ac.login('alpha'),session=await ac.authenticate(a.token);
  const save=YY.CloudSave.clean(null);
  Object.assign(save.profile.tournament.records.masters,{played:9,wins:9});save.profile.tournament.records.masters.crowns.trial=1;
  save.profile.tournament.progress.series={rookie:{best:4,braveBest:4,braveCrowns:0},masters:{best:9,braveBest:9,braveCrowns:1}};
  const first=await ac.write(session,{baseRevision:0,save});
  // 模拟旧客户端：progress 里没有 series 字段。
  const legacy=JSON.parse(JSON.stringify(save));delete legacy.profile.tournament.progress.series;
  await ac.write(session,{baseRevision:first.revision,save:legacy});
  ac.rankCache=null;
  const board=await ac.leaderboard('cup',a.user.id);
  assert.equal(board.me.trialBest,9);assert.equal(board.me.trialBrave,1);assert.equal(board.me.trialBraveBest,9);
  assert.deepEqual(board.me.trialBySeries.rookie,{best:4,passes:0,braveBest:4,bravePasses:0});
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
  const stale=await ac.leaderboard('cup');
  assert.equal(stale.rows[0].id,'YY1');
  pending[2].resolve([]);
  await ac.rankRefresh;
  assert.deepEqual((await ac.leaderboard('cup')).rows,[]);
});

test('a new process reuses the persisted all-time snapshot before refreshing',async t=>{
  const store=new SQLiteStore(':memory:');t.after(()=>store.close());
  const exchange=async code=>({openid:'private-'+code,key:'key-'+code});
  const ac=new Accounts({store,exchange});
  const a=await ac.login('alpha');
  await ac.login('beta');
  await store.recordRankedMatch('1'.repeat(32),'private-alpha','private-beta');
  const first=await ac.leaderboard('match',a.user.id);
  assert.equal(first.me.games,1);
  assert.ok(await store.readLeaderboardSnapshot('all'));
  await store.recordRankedMatch('2'.repeat(32),'private-alpha','private-beta');
  const other=new Accounts({store,exchange});
  const restored=await other.leaderboard('match',a.user.id);
  assert.equal(restored.me.games,1);
  const fresh=await other.leaderboard('match',a.user.id,true);
  assert.equal(fresh.me.games,2);
  assert.equal((await other.leaderboard('match',a.user.id)).me.games,2);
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

test('leaderboard renders trophies and aligned nine-stage Trial cards across landscape sizes',async t=>{
  for(const [width,height]of [[568,320],[667,375],[844,390],[1024,768]]){
    const h=loadGame({width,height,safe:true});t.after(()=>h.app.destroy());
    const a=h.app,u=a.ui,drawn=[],trophyColors=[],segments=[];
    u.g.fillText=(value,x,y)=>{drawn.push({value,x,y});h.texts.push(value);};
    u.g.measureText=text=>{
      const size=Number(u.g.font?.match(/([\d.]+)px/)?.[1]||12);
      return {width:[...String(text)].reduce((n,c)=>n+size*(/[\x00-\xff]/.test(c)?.55:1),0)};
    };
    const grad=u.grad.bind(u),rect=u.rect.bind(u);
    u.grad=(x,y,endX,endY,stops)=>{
      // The enamel cup now has seven stops. Read the light band, not the sheen.
      if(x===-28&&y===-22&&endX===30&&endY===14)trophyColors.push(stops[3][1]);
      return grad(x,y,endX,endY,stops);
    };
    u.rect=(x,y,w,h,fill,radius,...rest)=>{
      if(radius===1.35&&(h===3.6||h===5))segments.push({x,y:y+h/2,h,lit:typeof fill==='object'||fill==='#ffebb3'});
      return rect(x,y,w,h,fill,radius,...rest);
    };
    const matchData={kind:'match',total:2,me:{id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/me/132',char:'ranran',games:10,wins:6,rate:60,points:180},rows:[
      {id:'YY1',rank:1,nickname:'冠军球王',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/top/132',char:'tianchu',games:20,wins:17,rate:85,points:360},
      {id:'YYME',rank:2,nickname:'球友小星',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/me/132',char:'ranran',games:10,wins:6,rate:60,points:180},
    ]};
    const me={id:'YYME',rank:52,nickname:'球友小星',avatarUrl:'',char:'ranran',wins:12,crowns:1,points:50,
      seriesCrowns:{rookie:0,open:1,masters:0},trialBySeries:{
        rookie:{best:4,passes:0},open:{best:9,passes:1},masters:{best:2,passes:0},
      }};
    const hero={id:'YY1',rank:1,nickname:'羽冠大满贯',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/cup/132',char:'tianchu',wins:53,crowns:7,points:240,
      seriesCrowns:{rookie:2,open:2,masters:3},trialBySeries:{
        rookie:{best:9,passes:2},open:{best:6,passes:0,braveBest:5},masters:{best:9,passes:3,braveBest:9,bravePasses:2},
      }};
    const legacy={...me,id:'YY3',rank:3,nickname:'旧版球友',trialBySeries:undefined};
    const cupData={kind:'cup',total:52,me,rows:[hero,{...me,id:'YY2',rank:2,nickname:'小羽'},legacy],scoring:{win:1,crown:15,trial:{
      rookie:{stage:1,clear:15,brave:5},open:{stage:2,clear:20,brave:10},masters:{stage:3,clear:25,brave:20},
    }}};
    a.account.request=async path=>path.endsWith('/cup')?cupData:matchData;
    h.click('leaderboard');await new Promise(setImmediate);u.draw();
    assert.ok(h.texts.includes('冠军球王'));
    for(const b of u.buttons)if(b.h>0)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);
    h.click('rank-kind-cup');await new Promise(setImmediate);
    h.texts.length=drawn.length=segments.length=trophyColors.length=0;u.draw();
    assert.ok(h.texts.includes('羽冠大满贯'));
    const trialTitle=drawn.find(t=>t.value==='羽冠试炼');
    assert.ok(trialTitle);
    const firstRow=u.buttons.find(b=>b.id==='rank-row-0');
    const oldRow=u.buttons.find(b=>b.id==='rank-row-2');
    const inside=(t,row)=>t.x>=row.x&&t.y>row.y&&t.y<row.y+row.h;
    const stat=t=>/^(通关|最佳) /.test(t.value);
    const trialStats=['通关 ×2','最佳 9/9','通关 ×0','最佳 6/9','通关 ×3','最佳 9/9'];
    // Small highlight cards use one combined label. Verify both values
    // in all three columns and keep the expanded row assertions below.
    const headline=drawn.filter(t=>t.x<firstRow.x&&t.y>trialTitle.y&&t.y<u.H-48);
    const summary=headline.filter(t=>/^\d+\/9 · ×\d+$/.test(t.value));
    if(summary.length)assert.deepEqual(summary.map(t=>t.value),['9/9 · ×2','6/9 · ×0','9/9 · ×3']);
    else assert.deepEqual(headline.filter(stat).map(t=>t.value),trialStats);
    assert.deepEqual(drawn.filter(t=>stat(t)&&inside(t,firstRow)).map(t=>t.value),trialStats);
    assert.deepEqual(drawn.filter(t=>stat(t)&&inside(t,oldRow)).map(t=>t.value),['通关 —','最佳 —','通关 —','最佳 —','通关 —','最佳 —']);
    const awardColors=['rookie','open','masters'].map(id=>require('../minigame/src/cup-art').styles[id].light);
    assert.deepEqual(trophyColors.slice(3,6),awardColors);
    assert.deepEqual(trophyColors.slice(6,9),awardColors,'empty award badges retain the trophy colors');
    assert.deepEqual(drawn.filter(t=>inside(t,firstRow)&&/^×\d+$/.test(t.value)).map(t=>t.value),['×2','×2','×3']);
    assert.ok(!h.texts.some(value=>/^[新公大]\d/.test(value)));
    const rail=segments.filter(segment=>inside(segment,firstRow));
    assert.equal(rail.length,27);
    assert.ok(rail.every(segment=>Math.abs(segment.y-rail[0].y)<.01));
    for(const [index,cleared] of [9,6,9].entries()){
      const stages=rail.slice(index*9,(index+1)*9);
      assert.deepEqual(stages.map(s=>s.h),[3.6,3.6,5,3.6,3.6,5,3.6,3.6,5]);
      assert.deepEqual(stages.map(s=>s.lit),Array.from({length:9},(_,stage)=>stage<cleared));
    }
    assert.equal(segments.filter(segment=>inside(segment,oldRow)&&!segment.lit).length,27);
    for(const value of ['新秀','公开','大师','勇者×2','勇者 5/9','我的排名 #52','4/9 · ×0','9/9 · ×1','2/9 · ×0']){
      assert.ok(h.texts.includes(value),`${width}×${height}: ${value}`);
    }
    h.click('rank-row-1');u.draw();assert.equal(u.rankPage.selectedId,'YY2');
    h.click('rank-top');u.draw();assert.equal(u.rankPage.selectedId,null);
    for(const b of u.buttons)if(b.h>0)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,b.id);
    h.click('rank-rules');h.texts.length=0;u.draw();
    for(const [label,points] of [['新秀',15],['公开',20],['大师',25]]){
      assert.ok(h.texts.some(s=>s.startsWith(label)&&s.includes(`每次通关 ${points} 分`)));
    }
  }
});

for(const backend of ['SQLite','MySQL'])test(backend+' reward endpoint accepts repeat monthly claims after a grant and keeps classic equipped',{
  skip:backend==='MySQL'&&!mysqlSocket,
},async t=>{
  const store=backend==='MySQL'?await mysqlFixture(t):new SQLiteStore(':memory:');
  const ac=new Accounts({store,exchange:async code=>({openid:code,key:'fixture'})});
  if(backend==='SQLite')t.after(()=>ac.close());
  const user=await ac.login('owner');
  await ac.login('opponent');
  const headers={authorization:'Bearer '+user.token},handle=ac.handle.bind(ac);
  const reward=body=>request(handle,'/api/account/season/reward',headers,body);
  const grant={kind:'playtest',grantedAt:Date.now()};
  await store.update('owner',row=>{row.user.forge='on';row.forgeAward=grant;});
  await store.recordRankedMatch('f'.repeat(32),'owner','opponent','2025-01');
  const board=await request(handle,'/api/account/season/match',headers);
  assert.equal(board.status,200);
  assert.deepEqual(board.body.award,{month:'2025-01',kind:'match',rank:1});
  assert.equal((await reward({action:'remove',skin:'forge'})).status,200);
  const saved=await store.read('owner');
  const receipts=await Promise.all([reward({action:'claim'}),reward({action:'claim',skin:'forge'})]);
  for(const r of receipts){
    assert.equal(r.status,200);
    assert.equal(r.body.user.forge,'off');
    assert.ok(!JSON.stringify(r.body).includes('playtest'));
  }
  assert.deepEqual(await store.read('owner'),saved);
  assert.deepEqual(saved.forgeAward,grant);
  assert.equal((await reward({action:'equip',skin:'forge'})).body.user.forge,'on');
});


for(const backend of ['SQLite','MySQL'])test(backend+' opening month includes inactive accounts and untagged games exactly once across rollover',{
  skip:backend==='MySQL'&&!mysqlSocket,
},async t=>{
  const store=backend==='MySQL'?await mysqlFixture(t):new SQLiteStore(':memory:');
  if(backend==='SQLite')t.after(()=>store.close());
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T23:59:59.999+08:00')});
  const create=()=>new Accounts({store,exchange:async code=>({openid:code,key:'fixture'})});
  const ac=create();
  const save=YY.CloudSave.clean(null);
  const cup=save.profile.tournament;
  Object.assign(cup.records.open,{played:20,wins:16});
  Object.assign(cup.records.open.crowns,{trial:1,eight:2});
  cup.progress.series.open={best:9,braveBest:9,braveCrowns:1};
  Object.assign(cup.progress,{braveCrowns:1,best:9,braveBest:9});
  // Pre-patch records: an inactive account and one with December increments
  // already represented by the cumulative save. Neither player logs in.
  await store.update('old',a=>{a.save=save;a.revision=7;});
  await store.update('active',a=>{
    a.save=save;a.revision=4;
    a.cupLedger={high:{openPlayed:20,openWins:16},months:{'2026-12':{openPlayed:2,openWins:2,openeight:1}}};
  });
  const old=await store.read('old'),active=await store.read('active');
  await store.recordRankedMatch('1'.repeat(32),'old','active','');
  await store.recordRankedMatch('2'.repeat(32),'active','old','2026-12');
  await store.recordRankedMatch('1'.repeat(32),'old','active','2026-12');
  for(const kind of ['match','cup']){
    const total=await ac.leaderboard(kind,old.user.id);
    for(const service of [ac,create()]){
      const d=await service.seasonPage(kind,old.user);
      assert.equal(d.season,'2026-12');
      assert.equal(d.award,null);
      assert.deepEqual(d.rows,total.rows);
      assert.deepEqual(d.me,total.me);
      assert.equal(d.total,2);
    }
  }
  assert.deepEqual(await store.read('old'),old);
  assert.deepEqual(await store.read('active'),active);
  save.profile.tournament.records.open.played++;
  save.profile.tournament.records.open.wins++;
  const session={openid:'active',user:active.user};
  await ac.write(session,{baseRevision:4,save});
  await ac.write(session,{baseRevision:4,save});
  let d=await ac.seasonPage('cup',active.user,true);
  assert.equal(d.me.games,21);assert.equal(d.me.wins,17);assert.equal(d.me.crowns,3);
  assert.equal(d.me.rank,1);
  t.mock.timers.tick(1);
  for(const kind of ['cup','match']){
    d=await ac.seasonPage(kind,old.user);
    assert.equal(d.total,0);
    assert.equal(d.award.month,'2026-12');
  }
  // First-ever write by the idle player is in January. It freezes the old
  // balance before recording that player's new result.
  await ac.write({openid:'old',user:old.user},{baseRevision:7,save});
  d=await create().seasonPage('cup',old.user,true);
  assert.equal(d.me.games,1);assert.equal(d.me.wins,1);
  assert.equal(d.me.crowns,0);assert.equal(d.me.points,1);
  assert.deepEqual(d.award,{month:'2026-12',kind:'cup',rank:2});
  assert.deepEqual((await create().seasonPage('cup',active.user)).award,{month:'2026-12',kind:'cup',rank:1});
  await store.recordRankedMatch('3'.repeat(32),'active','old','2027-01');
  assert.equal((await create().seasonPage('match',active.user,true)).me.games,1);
  assert.equal((await create().leaderboard('match',active.user.id,true)).me.games,3);
});


test('rank period selection keeps career stats separate from seasonal eligibility and ignores late replies',async t=>{
  for(const [width,height] of [[568,320],[844,390],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,u=a.ui;t.after(()=>a.destroy());
    const paths=[],wait=()=>new Promise(setImmediate);
    const result={kind:'cup',total:1,rows:[{id:'career',nickname:'总榜球员',rank:1,games:1,wins:1,points:1}]};
    let delayed,fail=false;
    a.account.request=async path=>{
      paths.push(path);
      if(fail)throw Error('offline');
      if(path==='/api/account/season/match')return new Promise(resolve=>{delayed=resolve;});
      return path==='/api/account/leaderboard/cup'?result:{kind:path.split('/').pop(),rows:[],total:0};
    };
    h.click('leaderboard');h.click('rank-scope-all');h.click('rank-kind-cup');await wait();
    delayed({kind:'match',total:0,rows:[]});await wait();u.draw();
    assert.deepEqual(paths,['/api/account/season/match','/api/account/leaderboard/match','/api/account/leaderboard/cup']);
    assert.equal(u.rankPage.data.rows[0].id,'career');
    // Both boards link to the wardrobe. Career rank alone must not enable claiming.
    assert.ok(u.buttons.some(b=>b.id==='rank-forge'));
    assert.ok(h.texts.includes('月赛限定'));
    assert.ok(!h.texts.includes('立即领取'));
    assert.ok(!u.rankPage.data.award);
    const tabs=u.buttons.filter(b=>b.id.startsWith('rank-kind-')||b.id.startsWith('rank-scope-')||b.id==='rank-refresh');
    assert.equal(tabs.length,5);
    for(const [i,b]of tabs.entries()){
      assert.ok(b.w>=36&&b.x+b.w<=u.capL+.01,b.id);
      if(i)assert.ok(b.x>=tabs[i-1].x+tabs[i-1].w);
    }
    fail=true;h.click('rank-refresh');await wait();
    assert.equal(u.rankPage.data.rows[0].id,'career');
    h.click('rank-scope-season');await wait();
    assert.ok(!u.rankPage.data);
    fail=false;h.click('rank-refresh');await wait();u.draw();
    assert.ok(u.buttons.some(b=>b.id==='rank-forge'));
    assert.equal(paths.at(-1),'/api/account/season/cup');
    assert.equal(u.rankPage.data.total,0);
  }
});
