'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const directOptions=require('./wechat-direct');
const wait=()=>new Promise(done=>setImmediate(done));
const start=Date.parse('2026-12-21T09:00:00+08:00');
const player={id:'YY0000000000000001',nickname:'星河'};
const minute=60000;

function fixture(t,{linked=false,dirty=false,signedOut=false,active=false}={}){
  const seed=loadGame({timeOrigin:start});
  const save=seed.app.account.capture();
  seed.app.destroy();
  const storage=new Map(), calls=[];
  if(linked){
    storage.set('yuyue.cloud.current',JSON.stringify(player.id));
    storage.set('yuyue.cloud.cache.'+player.id,JSON.stringify({user:player,save,revision:7,dirty}));
  }
  if(signedOut)storage.set('yuyue.cloud.signedOut','true');
  if(active)storage.set('yuyue.booking.until.'+player.id,String(start+30*minute));
  const state={storage,calls,save,revision:7,visits:0,login:0,initializations:0,mine:[]};
  const wxOverrides={
    login({success}){state.login++;success({code:'mock'});},
    cloud:{
      init(){state.initializations++;},
      async callContainer({path,method,data,header}){
        calls.push(method+' '+path);
        if(path==='/api/announcement'){
          assert.ok(!header.Authorization);
          if(state.offline)throw Error('offline');
          return {statusCode:200,data:{ok:true,notices:[{title:'新公告',body:'赛程安排'}]}};
        }
        if(path.includes('/bookings'))return {statusCode:200,data:{now:start,mine:state.mine,open:[]}};
        if(path.includes('/season/')){
          state.rankAuth=header.Authorization;
          return {statusCode:200,data:{kind:'match',rows:[],total:0}};
        }
        if(path.endsWith('/save')&&method==='PUT'){
          assert.equal(data.baseRevision,state.revision);
          state.save=data.save;state.revision++;
        }
        return {statusCode:200,data:{token:'mock',user:player,revision:state.revision,save:state.save}};
      },
    },
  };
  state.load=(options={})=>{
    const h=loadGame({storage,wxOverrides,timeOrigin:start,...options});
    t.after(()=>h.app.destroy());
    return h;
  };
  return state;
}

test('guests play, save locally, relaunch and resume without wx.login or CloudBase',async t=>{
  const s=fixture(t),h=s.load({showAnnouncement:true});
  await wait();assert.equal(h.app.screen,'announcement');
  h.click('back');h.app.startAI('normal');
  h.YY.Profile.setStars('1-1',3);h.events.Hide();h.events.Show({});await wait();
  const again=s.load();
  assert.equal(again.YY.Profile.d.stages['1-1'],3);
  assert.equal(s.login,0);assert.equal(s.initializations,0);assert.deepEqual(s.calls,[]);
});

test('a guest can link locally earned progress after a restart, without an empty first upload',async t=>{
  const s=fixture(t),h=s.load();
  s.save=null;s.revision=0;
  h.YY.Profile.setStars('1-1',3);h.events.Hide();h.app.destroy();
  const next=s.load();await wait();
  assert.deepEqual(s.calls,[]);
  await next.app.account.login();
  assert.deepEqual(s.calls,['POST /api/account/login','PUT /api/account/save']);
  assert.equal(s.save.profile.stages['1-1'],3);
  assert.equal(next.app.account.dirty,false);
});

test('first login on an empty device restores the remote game without a save write',async t=>{
  const s=fixture(t),h=s.load();
  s.save.profile.stages['1-1']=3;
  h.click('cloud-account');h.click('account-login');await wait();
  assert.equal(h.YY.Profile.d.stages['1-1'],3);
  assert.equal(h.app.account.revision,7);
  assert.deepEqual(s.calls,['POST /api/account/login']);
});

test('a backup already acknowledged on another device avoids a second write and clears the dirty flag',async t=>{
  const s=fixture(t,{linked:true,dirty:true});
  s.revision=8;
  const h=s.load();await wait();
  assert.equal(h.app.account.revision,8);
  assert.equal(h.app.account.dirty,false);
  assert.deepEqual(s.calls,['POST /api/account/login']);
  s.load();await wait();
  assert.equal(s.login,1);
});

test('a clean linked profile is available locally, real edits are batched into a single backup',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const s=fixture(t,{linked:true}),h=s.load();
  assert.equal(h.app.account.cachedUser.nickname,player.nickname);
  h.YY.Profile.save();h.app.saveSettings();
  t.mock.timers.tick(6000);await wait();
  assert.deepEqual(s.calls,[]);assert.equal(s.initializations,0);
  h.YY.Profile.setStars('1-1',1);h.YY.Profile.setStars('1-1',3);
  t.mock.timers.tick(4999);await wait();
  assert.equal(s.login,0);
  t.mock.timers.tick(1);await wait();
  assert.equal(s.save.profile.stages['1-1'],3);
  assert.deepEqual(s.calls,['POST /api/account/login','PUT /api/account/save']);
  assert.equal(h.app.account.dirty,false);
  h.YY.Profile.save();t.mock.timers.tick(6000);await wait();
  assert.equal(s.calls.length,2);
});

test('interrupted local edits survive a cold launch, explicit logout prevents automatic authentication',async t=>{
  const s=fixture(t,{linked:true}),h=s.load();
  h.YY.Profile.setStars('1-1',3);h.events.Hide();h.app.destroy();
  assert.equal(s.login,0);
  const next=s.load();await wait();
  assert.equal(next.app.account.status,'synced');
  assert.equal(s.save.profile.stages['1-1'],3);assert.equal(s.login,1);
  const off=fixture(t,{linked:true,dirty:true,signedOut:true,active:true});
  const local=off.load();local.events.Hide();local.events.Show({});await wait();
  assert.equal(off.login,0);assert.equal(off.initializations,0);assert.equal(local.app.account.cachedUser,null);
});

test('two devices with different saves never silently overwrite each other on delayed login',async t=>{
  const s=fixture(t,{linked:true}),h=s.load();
  s.revision=8;s.save.profile.stages['1-1']=2;
  h.YY.Profile.setStars('1-1',3);
  h.click('cloud-account');h.click('account-login');await wait();
  assert.equal(h.app.ui.progressChoice.remote.revision,8);
  assert.equal(h.YY.Profile.d.stages['1-1'],3);
  assert.deepEqual(s.calls,['POST /api/account/login']);
  h.click('progress-cloud');h.click('progress-confirm');await wait();
  assert.equal(h.YY.Profile.d.stages['1-1'],2);
  assert.equal(JSON.parse(s.storage.get('yuyue.cloud.branch.'+player.id)).save.profile.stages['1-1'],3);
});

test('manual sync pulls newer progress, concurrent sync and immediate authorization coalesce',async t=>{
  const s=fixture(t,{linked:true}),h=s.load(),c=h.app.account;
  await Promise.all([c.authToken(),c.authToken(),c.sync()]);
  assert.deepEqual(s.calls,['POST /api/account/login']);
  await c.authToken();assert.equal(s.calls.length,1);
  s.revision=8;s.save.profile.stages['1-1']=3;
  h.click('cloud-account');h.click('account-sync');await wait();
  assert.equal(h.YY.Profile.d.stages['1-1'],3);
  assert.equal(s.calls.filter(p=>p==='GET /api/account/save').length,1);
  assert.equal(s.initializations,1);
});

test('a late save read cannot replace a change made after the request started',async t=>{
  const s=fixture(t,{linked:true}),h=s.load(),c=h.app.account;
  await c.login();
  let finish;
  c.request=()=>new Promise(resolve=>{finish=resolve;});
  const pending=c.sync();await wait();
  h.YY.Profile.setStars('1-1',2);
  finish({user:player,revision:9,save:s.save});await pending;
  assert.equal(h.YY.Profile.d.stages['1-1'],2);
  assert.equal(c.dirty,true);assert.equal(c.revision,7);
});

test('only active booking deadlines wake a cached player and are cleared by an empty list',async t=>{
  const s=fixture(t,{linked:true,active:true}),h=s.load();
  s.mine=[{id:'appointment',status:'open',at:start+15*minute}];
  await wait();h.frames(1,550);await wait();
  assert.equal(s.login,1);assert.ok(h.app.bookings.current());
  const key='yuyue.booking.until.'+player.id;
  assert.match(s.storage.get(key),/^\d+$/);
  s.mine=[];h.events.Hide();h.events.Show({});await wait();h.frames(1,550);await wait();
  assert.equal(s.storage.get(key),'');
  s.load();await wait();assert.equal(s.login,1);
});

test('manual announcements persist across launches, age out and fall back without authenticating',async t=>{
  const s=fixture(t),h=s.load({showAnnouncement:true});
  assert.equal(s.initializations,0);
  h.click('back');h.click('announcement');await wait();
  assert.equal(h.app.remoteAnnouncement.notices[0].title,'新公告');
  const again=s.load({timeOrigin:start+10*minute,showAnnouncement:true});
  assert.equal(again.app.remoteAnnouncement.notices[0].title,'新公告');
  again.click('back');again.click('announcement');await wait();
  assert.equal(s.calls.length,1);
  s.offline=true;
  const stale=s.load({timeOrigin:start+31*minute,showAnnouncement:true});
  assert.equal(s.calls.length,1);stale.click('back');stale.click('announcement');await wait();
  assert.equal(stale.app.remoteAnnouncement.notices[0].title,'新公告');
  const expired=s.load({timeOrigin:start+25*60*minute,showAnnouncement:true});
  assert.equal(expired.app.remoteAnnouncement,null);assert.equal(s.calls.length,2);
  assert.equal(s.login,0);
});

test('rankings reauthenticate a linked player on demand and keep an anonymous visitor anonymous',async t=>{
  for(const linked of [true,false]){
    const s=fixture(t,{linked}),h=s.load();
    await h.app.ui.loadRankings('match');
    assert.equal(s.rankAuth,linked?'Bearer mock':undefined);
    assert.equal(s.login,Number(linked));
  }
});

const flags=['--direct-api=https://api.example.com','--direct-ws=wss://play.example.com/ws'];
test('SDK initialization can recover after failure and is shared by account requests and match sockets',async t=>{
  const s=fixture(t,{linked:true}),h=s.load();
  const cloud=h.wx.cloud;
  let attempts=0,connections=0;
  cloud.init=async()=>{if(++attempts===1)throw Error('offline');};
  cloud.connectContainer=async()=>{
    connections++;
    let receive;
    return {socketTask:{
      onOpen(fn){queueMicrotask(fn);},onMessage(fn){receive=fn;},onClose(){},onError(){},close(){},
      send({data,success}){
        success?.();
        if(JSON.parse(data).t==='create')queueMicrotask(()=>receive({data:JSON.stringify({t:'welcome',room:'ABCD',player:0,token:'local'})}));
      }
    }};
  };
  await assert.rejects(h.app.account.authToken(),/offline/);
  await Promise.all([h.app.account.request('/api/announcement'),h.app.net.connect({t:'create'})]);
  assert.equal(attempts,2);
  assert.equal(connections,1);
});

test('direct routes are explicit, bound to a build and isolated from production by default',async t=>{
  const direct=directOptions(flags);
  assert.equal(directOptions([]),null);
  for(const args of [[flags[0]],['--direct-release'],[...flags,'--verify-production'],[...flags,'--split-match'],
    [flags[0],'--direct-ws=ws://play.example.com/ws'],[flags[0],'--direct-ws=wss://play.example.com/ws?extra=1'],
    ['--direct-api=https://invalid@example.com',flags[1]]])assert.throws(()=>directOptions(args));
  for(const version of ['develop','trial','release','unknown']){
    const calls=[];
    const h=loadGame({productionPreview:{preview:false,direct},wxOverrides:{
      getAccountInfoSync:()=>({miniProgram:{envVersion:version}}),
      cloud:{init(){calls.push('unexpected cloud init');}},
      login({success}){success({code:'mock'});},
      request({url,success}){calls.push(url);success({statusCode:200,data:{user:player,token:'mock',revision:7,save:h.app.account.capture()}});},
      connectSocket({url}){
        calls.push(url);let receive;
        return {onOpen(fn){queueMicrotask(fn);},onClose(){},onError(){},onMessage(fn){receive=fn;},close(){},
          send({data,success}){success?.();if(JSON.parse(data).t==='create')queueMicrotask(()=>receive({data:JSON.stringify({t:'welcome',room:'ABCD',player:0,token:'local'})}));}};
      }
    }});
    t.after(()=>h.app.destroy());
    const cfg=h.app.account.config;
    if(version==='release'||version==='unknown'){
      assert.equal(cfg.networkTransport,version==='release'?'cloud':'off');assert.equal(cfg.serverUrl,undefined);continue;
    }
    assert.equal(cfg.storagePrefix,'direct-test:');
    await h.app.net.connect({t:'create'});
    assert.deepEqual(calls,['https://api.example.com/api/account/login','wss://play.example.com/ws']);
  }
});
