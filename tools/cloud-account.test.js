'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store'),{YY:Y,Rooms}=require('../server/rooms');
const CloudAccount=require('../minigame/src/account');
const KEY='yuyue.sixteen.profile',clone=v=>JSON.parse(JSON.stringify(v)),key=Buffer.alloc(16,7).toString('base64');
function service(t,file=':memory:'){
  const a=new Accounts({store:new SQLiteStore(file),exchange:async code=>({openid:'private-openid-'+code,key})});t.after(()=>a.close());return a;
}
function save(stars=1){const d=Y.CloudSave.clean(null);d.profile.stages['1-1']=stars;return d;}
function client(t,a,code,storage=new Map(),gate){
  const P={wx:{login(o){o.success({code});}},getStorage:k=>storage.get(k)||null,setStorage(k,v){storage.set(k,v);return true;},read(k,fallback){try{const d=this.getStorage(k);return d==null?fallback:JSON.parse(d);}catch(_){return fallback;}}};
  const F={...Y,Profile:{d:Y.Profile.clean(P.read(KEY,null)),load(source){this.d=Y.Profile.clean(source);return this.d;},save(){P.setStorage(KEY,JSON.stringify(this.d));this.onSave?.(this.d);}}};
  const request=async(url,method,data,token)=>{
    if(gate)await gate(url,method,data);
    if(url.endsWith('/login'))return clone(await a.login(data.code));
    const s=await a.authenticate(token);
    if(url.endsWith('/save'))return clone(method==='PUT'?await a.write(s,data):await a.store.read(s.openid).then(d=>({user:s.user,save:d.save,revision:d.revision,updatedAt:d.updatedAt})));
    if(url.endsWith('/history'))return {history:clone((await a.store.read(s.openid)).history)};
    throw Error(url);
  };
  const c=new CloudAccount(F,P,{account:{enabled:true}},{request});c.canApply=()=>true;t.after(()=>c.dispose());
  return {c,Y:F,P,storage,change(n){F.Profile.d.stages['1-1']=n;F.Profile.save();}};
}
test('account survives process restart, uses a stable public ID, and never returns WeChat secrets',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yy-account-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'save.sqlite');
  const a=new Accounts({store:new SQLiteStore(file),exchange:async()=>({openid:'PRIVATE',key})}),login=await a.login('first');
  assert.match(login.user.id,/^YY[A-F0-9]{16}$/);assert.ok(!JSON.stringify(login).includes('PRIVATE'));assert.ok(!JSON.stringify(login).includes(key));
  await a.write(await a.authenticate(login.token),{baseRevision:0,save:save(3)});await a.close();
  const b=service(t,file),again=await b.store.read('PRIVATE');assert.equal(again.user.id,login.user.id);assert.equal(again.save.profile.stages['1-1'],3);
  assert.equal((await b.authenticate(login.token)).openid,'PRIVATE');
});
test('malformed and expired credentials fail closed and account saves remain isolated',async t=>{
  const a=service(t),one=await a.login('a'),two=await a.login('b'),s=await a.authenticate(one.token);
  await a.write(s,{baseRevision:0,save:save(3)});assert.equal((await a.authenticate(two.token)).user.id,two.user.id);
  assert.equal((await a.store.read('private-openid-b')).save,null);await assert.rejects(a.authenticate('forged'),e=>e.status===401);
  const hash=crypto.createHash('sha256').update(one.token).digest('hex');await a.store.removeSession(hash);await assert.rejects(a.authenticate(one.token),e=>e.status===401);
});
test('optimistic save transaction rejects stale devices, retains eight versions and makes retries idempotent',async t=>{
  const a=service(t),login=await a.login('a'),s=await a.authenticate(login.token);
  const r=await a.write(s,{baseRevision:0,save:save(1)});assert.equal(r.revision,1);
  assert.equal((await a.write(s,{baseRevision:0,save:save(1)})).revision,1);
  const results=await Promise.allSettled([a.write(s,{baseRevision:1,save:save(2)}),a.write(s,{baseRevision:1,save:save(3)})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const e=results.find(r=>r.status==='rejected').reason;assert.equal(e.status,409);assert.equal(e.current.revision,2);
  for(let i=3;i<=12;i++){const d=save(1);d.settings.music=i%2===0;d.profile.campaign.failures['1-2']=i;await a.write(s,{baseRevision:i-1,save:d});}
  const record=await a.store.read(s.openid);assert.equal(record.history.length,8);assert.equal(record.history[0].revision,11);assert.equal(record.history.at(-1).revision,4);
});
test('save validation is bounded, canonical and independent of the server profile singleton',async t=>{
  const a=service(t),before=JSON.stringify(Y.Profile.d),d=save(3);d.profile.sel.char='not-a-char';d.settings={target:999,sound:'yes',constructor:false};
  assert.throws(()=>a.cleanSave(d),e=>e.code==='INVALID_SAVE');delete d.settings.constructor;
  const result=a.cleanSave(d);assert.equal(result.profile.sel.char,'dingding');assert.equal(result.settings.target,7);assert.equal(JSON.stringify(Y.Profile.d),before);
  const poison=JSON.parse('{"v":1,"profile":{"__proto__":{"admin":true}}}');assert.throws(()=>a.cleanSave(poison),e=>e.code==='INVALID_SAVE');assert.equal({}.admin,undefined);
  assert.throws(()=>a.cleanSave({v:1,profile:{campaign:{activity:{a:Array(13000).fill(1)}}}}),e=>e.status===413);
});
test('a used trial retry survives a cloud round trip and an older client saving the same draw',async t=>{
  const a=service(t),login=await a.login('trial-retry'),session=await a.authenticate(login.token);
  const progress=save(), data=progress.profile.tournament, T=Y.Tournament;
  const options={series:'rookie',format:'trial',hero:'dingding',starter:'shensuo',court:'2d'};
  const run=T.enroll(data,options,()=>.25);
  T.toss(run,0,'head',()=>.1);
  const loss={tournament:{run,index:0,plan:T.activePlan(run).id},score:[4,7],winner:1,phase:'over'};
  assert.ok(T.settle(data,loss));
  assert.ok(T.retryTrial(data,loss));
  const first=await a.write(session,{baseRevision:0,save:progress});
  const restored=first.save.profile.tournament.run;
  assert.equal(restored.retryRound,1);
  assert.deepEqual(restored.results,[]);
  assert.deepEqual(restored.toss,run.toss);

  const older=clone(first.save);
  delete older.profile.tournament.run.retryRound;
  older.settings.music=false;
  const second=await a.write(session,{baseRevision:first.revision,save:older});
  assert.equal(second.save.profile.tournament.run.retryRound,1);
  assert.equal(second.save.settings.music,false);

  const next=clone(second.save);
  next.profile.tournament.run=null;
  T.enroll(next.profile.tournament,options,()=>.75);
  const third=await a.write(session,{baseRevision:second.revision,save:next});
  assert.equal(third.save.profile.tournament.run.retryRound,undefined);
});
test('a previous client can save the same draw without refunding stars or removing purchased gold',async t=>{
  const a=service(t),session=await a.authenticate((await a.login('star-shop')).token);
  const payload=save(),data=payload.profile.tournament,T=Y.Tournament,R=Y.CupTrial;
  const run=T.enroll(data,{series:'rookie',format:'trial',hero:'dingding',starter:'shensuo',court:'2d'});
  run.seed=5;
  for(let i=0;i<4;i++){
    if(R.isFork(run,i))R.chooseLane(run,i,'club');
    const plan=T.activePlan(run),target=T.targetOf(run);
    assert.ok(T.settle(data,{tournament:{run,index:i,plan:plan.id},score:[target,target===7?4:12],winner:0,phase:'over',
      longest:plan.target,stats:[{[plan.metric]:plan.target}]}));
    if(i===3)assert.ok(R.spendStars(run,4,'vault'));
    while(R.pending(run))assert.ok(R.pick(data,run,i+1,R.hand(run)[0]));
  }
  const first=await a.write(session,{baseRevision:0,save:payload});
  const older=clone(first.save),oldRun=older.profile.tournament.run;
  delete oldRun.starBuys;
  oldRun.build.picks=oldRun.build.picks.filter(p=>p.round!==4||!p.gold);
  older.settings.music=false;
  const next=await a.write(session,{baseRevision:first.revision,save:older});
  assert.deepEqual(next.save.profile.tournament,first.save.profile.tournament);
  assert.equal(next.save.settings.music,false);
});
test('only session-signed WeChat user info is accepted and avatar hosts are restricted',async t=>{
  const a=service(t),login=await a.login('a'),s=await a.authenticate(login.token),rawData=JSON.stringify({nickName:' 羽友\u202e小夏 ',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/avatar/132'}),signature=crypto.createHash('sha1').update(rawData+key).digest('hex');
  assert.deepEqual(a.verifyInfo(s,{rawData,signature}),{nickname:'羽友小夏',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/avatar/132'});
  assert.throws(()=>a.verifyInfo(s,{rawData,signature:'0'.repeat(40)}),e=>e.status===401);
  assert.throws(()=>a.verifyInfo(s,{userInfo:{nickName:'spoof'}}),e=>e.status===400);
  const bad=JSON.stringify({nickName:'Name',avatarUrl:'https://qlogo.cn.attacker.example/a'});assert.equal(a.verifyInfo(s,{rawData:bad,signature:crypto.createHash('sha1').update(bad+key).digest('hex')}).avatarUrl,'');
});
test('browser links require a poll secret and authenticated WeChat approval, then issue an independent session',async t=>{
  const a=service(t),link=a.createLink();assert.match(link.code,/^[A-Z2-9]{8}$/);assert.deepEqual(await a.pollLink(link),{pending:true});
  await assert.rejects(a.pollLink({...link,secret:'wrong'}),e=>e.status===404);
  const login=await a.login('a'),s=await a.authenticate(login.token);await a.confirmLink(s,{code:link.code.slice(0,4)+' '+link.code.slice(4)});
  const browser=await a.pollLink(link);assert.equal(browser.user.id,login.user.id);assert.notEqual(browser.token,login.token);assert.equal((await a.authenticate(browser.token)).openid,s.openid);
  await assert.rejects(a.confirmLink(s,link),e=>e.status===404);
  assert.equal(a.links.has(link.code),false);
  await assert.rejects(a.pollLink(link),e=>e.status===404);
  const expired=a.createLink();a.links.get(expired.code).expires=Date.now()-1;
  await assert.rejects(a.pollLink(expired),e=>e.status===404);
});
test('legacy progress migrates once and a new device restores cloud profile, settings and controls',async t=>{
  const a=service(t),storage=new Map([[KEY,JSON.stringify(save(3).profile)],['yuyue.settings',JSON.stringify({sound:false,target:21})],['yuyue.controls.v1',JSON.stringify({v:1,solo:{clear:{x:.2,y:.8}},duo:{}})]]),first=client(t,a,'a',storage);
  await first.c.login();assert.equal(first.c.status,'synced');assert.equal(first.c.revision,1);assert.equal(first.c.dirty,false);
  const second=client(t,a,'a');await second.c.login();assert.equal(second.Y.Profile.d.stages['1-1'],3);assert.equal(second.P.read('yuyue.settings').target,21);assert.equal(second.P.read('yuyue.controls.v1').solo.clear.x,.2);
  assert.equal(second.c.user.id,first.c.user.id);
});
test('offline changes survive restart and upload after reconnect without replacing the account cache',async t=>{
  const a=service(t),one=client(t,a,'a');await one.c.login();one.c.token=null;one.change(3);assert.equal(one.c.status,'offline');
  const again=client(t,a,'a',one.storage);assert.equal(again.Y.Profile.d.stages['1-1'],3);assert.equal(again.c.dirty,true);await again.c.login();
  assert.equal(again.c.status,'synced');assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],3);
});
test('two active devices stop on conflict, cloud choice archives local data, local choice backs up server data',async t=>{
  const a=service(t),one=client(t,a,'a'),two=client(t,a,'a');await one.c.login();await two.c.login();
  one.change(2);await one.c.flush();two.change(3);await assert.rejects(two.c.flush(),e=>e.status===409);
  assert.equal(two.c.status,'conflict');assert.equal(two.Y.Profile.d.stages['1-1'],3);assert.equal(two.c.conflict.save.profile.stages['1-1'],2);
  await two.c.resolve('cloud');assert.equal(two.Y.Profile.d.stages['1-1'],2);assert.equal(two.P.read('yuyue.cloud.branch.'+two.c.user.id).save.profile.stages['1-1'],3);
  one.change(3);two.change(1);await one.c.flush();await assert.rejects(two.c.flush());await two.c.resolve('local');
  assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],1);assert.equal((await two.c.history())[0].save.profile.stages['1-1'],3);
});
test('changing WeChat account never uploads the previous account progress',async t=>{
  const a=service(t),first=client(t,a,'a');await first.c.login();first.change(3);first.c.token=null;first.c.cache();
  const next=client(t,a,'b',first.storage);await next.c.login();assert.notEqual(next.c.user.id,first.c.user.id);assert.equal(next.Y.Profile.d.stages['1-1'],undefined);
  assert.equal((await a.store.read('private-openid-b')).save.profile.stages['1-1'],undefined);assert.equal(first.P.read('yuyue.cloud.cache.'+first.c.user.id).save.profile.stages['1-1'],3);
});
test('new changes during a pending upload remain dirty and reach the next revision',async t=>{
  const a=service(t);let release,delay=false;const h=client(t,a,'a',new Map(),async(url,method)=>{if(delay&&method==='PUT'){delay=false;await new Promise(r=>release=r);}});
  await h.c.login();h.change(2);delay=true;const uploading=h.c.flush();await new Promise(r=>setImmediate(r));h.change(3);release();await uploading;
  assert.equal(h.c.dirty,true);assert.equal(h.Y.Profile.d.stages['1-1'],3);await h.c.flush();assert.equal(h.c.dirty,false);assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],3);
});
test('cloud hydration waits until a safe screen and edits made while waiting become an explicit conflict',async t=>{
  const a=service(t),one=client(t,a,'a');await one.c.login();one.change(3);await one.c.flush();
  const h=client(t,a,'a');let safe=false;h.c.canApply=()=>safe;await h.c.login();assert.equal(h.c.status,'waiting');assert.equal(h.Y.Profile.d.stages['1-1'],undefined);
  h.change(1);assert.equal(h.c.status,'conflict');assert.equal(h.c.pending,null);safe=true;await h.c.resolve('cloud');assert.equal(h.Y.Profile.d.stages['1-1'],3);
});
test('foreground refresh of an unchanged cloud revision does not interrupt a running game',async t=>{
  const a=service(t),h=client(t,a,'a');await h.c.login();h.c.canApply=()=>false;await h.c.sync();
  assert.equal(h.c.status,'synced');assert.equal(h.c.pending,null);h.change(2);await h.c.flush();assert.equal(h.c.status,'synced');
});
test('native cloud transport reports an old non-JSON service clearly and keeps local progress',async t=>{
  const a=service(t),h=client(t,a,'a');h.c.options.request=null;h.c.config.networkTransport='cloud';h.c.config.cloud={env:'local-test',service:'fake-test'};
  h.c.wx.cloud={init:()=>Promise.resolve(),callContainer:()=>Promise.resolve({statusCode:404,data:'Not found'})};h.change(3);
  await assert.rejects(h.c.login(),/暂时无法同步进度/);assert.equal(h.Y.Profile.d.stages['1-1'],3);assert.equal(h.c.dirty,true);
});
test('authenticated room and queue state expose only server-owned public identity and bind reconnect to the same account',()=>{
  const rooms=new Rooms(),ws=identity=>({identity,readyState:1,messages:[],send(raw){this.messages.push(JSON.parse(raw));},close(){this.readyState=3;}}),u={id:'YYAAAA',nickname:'夏',avatarUrl:''},a=ws(u),b=ws({id:'YYBBBB',nickname:'冬',avatarUrl:''}),bad=ws({id:'YYEVIL'});
  rooms.create(a,{identity:{id:'forged'},char:'dingding'});const room=a.slot.room;rooms.join(b,{room:room.code});
  assert.equal(rooms.roomState(room).players[0].identity.id,'YYAAAA');a.readyState=3;rooms.disconnected(a);rooms.resume(bad,{room:room.code,token:a.slot.token});assert.equal(bad.slot,undefined);
  const copy=ws(u);rooms.resume(copy,{room:room.code,token:a.slot.token});assert.equal(copy.slot,room.players[0]);
  const data=JSON.stringify(rooms.roomState(room));assert.ok(!data.includes('openid'));assert.ok(!data.includes(copy.slot.token));
});

test('failed local conflict resolution preserves both branches and remains blocked until retry succeeds',async t=>{
 const a=service(t);let fail=false;const one=client(t,a,'a'),two=client(t,a,'a',new Map(),async(url,method)=>{if(fail&&method==='PUT')throw Error('test network outage');});
 await one.c.login();await two.c.login();one.change(2);await one.c.flush();two.change(3);await assert.rejects(two.c.flush());const conflict=two.c.conflict;
 fail=true;await assert.rejects(two.c.resolve('local'),/outage/);assert.equal(two.c.conflict,conflict);assert.equal(two.c.status,'conflict');assert.equal(two.Y.Profile.d.stages['1-1'],3);assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],2);await assert.rejects(two.c.authToken(),/选择游戏进度/);
 fail=false;await two.c.resolve('local');assert.ok(await two.c.authToken());assert.equal(two.c.conflict,null);assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],3);
});
test('a failed local backup or invalid selection never overwrites either progress branch',async t=>{
 const a=service(t),one=client(t,a,'a'),two=client(t,a,'a');await one.c.login();await two.c.login();one.change(2);await one.c.flush();two.change(3);await assert.rejects(two.c.flush());const remote=two.c.conflict;
 await assert.rejects(two.c.resolve('invalid'),/请选择/);const write=two.c.rawSet;two.c.rawSet=(key,value)=>key.startsWith('yuyue.cloud.branch.')?false:write(key,value);
 await assert.rejects(two.c.resolve('cloud'),/备份失败/);assert.equal(two.c.conflict,remote);assert.equal(two.Y.Profile.d.stages['1-1'],3);assert.equal((await a.store.read('private-openid-a')).save.profile.stages['1-1'],2);
});

test('classic cup interruption, loss and used retry survive the cloud and same-fixture legacy writes',async t=>{
  const a=service(t), session=await a.authenticate((await a.login('classic-retry')).token);
  const progress=save(), T=Y.Tournament;
  const run=T.enroll(progress.profile.tournament,{series:'rookie',format:'eight',hero:'dingding',starter:'shensuo',court:'2d'});
  T.toss(run,0,'head');run.inFlight=1;
  let r=await a.write(session,{baseRevision:0,save:progress});
  async function change(fn){
    const next=clone(r.save);
    fn(next.profile.tournament);
    next.settings.music=!next.settings.music;
    r=await a.write(session,{baseRevision:r.revision,save:next});
    return r.save.profile.tournament.run;
  }
  const active=await change(data=>delete data.run.inFlight);
  assert.equal(active.inFlight,1);
  const lost=await change(data=>assert.ok(T.forfeit(data)));
  assert.ok(T.canRetryRound(lost));assert.deepEqual(lost.results,[[0,15]]);
  const again=await change(data=>delete data.run.loss);
  assert.equal(again.loss.forfeit,true);
  const reopened=await change(data=>assert.ok(T.retryRound(data,data.run.loss)));
  assert.equal(reopened.retryRound,1);assert.deepEqual(reopened.results,[]);
  const older=await change(data=>delete data.run.retryRound);
  assert.equal(older.retryRound,1);
  assert.deepEqual(older.toss,run.toss);
});
