'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Bookings: ClientBookings } = require('../minigame/src/bookings');
const { createServer } = require('../server/index');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');
const { bookingStore } = require('../server/booking-store');
const { trackUsage } = require('../server/usage');
const { loadGame } = require('./wechat-test-harness');

const start = Date.parse('2026-12-19T14:00:00+08:00');
const minute = 60000;
const drain = () => new Promise(resolve => setImmediate(resolve));
const storeAccounts = () => new Accounts({store:new SQLiteStore(':memory:'), exchange:async code => ({openid:code,key:'mock'})});
const user = name => ({openid:name,user:{id:name,nickname:name}});
const publish = {action:'publish',at:start+15*minute,courtMode:'2d',skills:true,target:15};

test('a failed hide flush stays cached without background retries and uploads on return', async t=>{
  t.mock.timers.enable({apis:['setTimeout'],now:start});
  const h=loadGame(), ac=h.app.account;
  t.after(()=>h.app.destroy());
  let writes=0;
  Object.assign(ac,{enabled:true,token:'test',user:{id:'test'},dirty:true,revision:1,
    request:async(path,method)=>{
      if(path.endsWith('/mine'))return {now:start,mine:[]};
      if(method==='PUT' && ++writes===1)throw Error('temporarily offline');
      return {user:ac.user,save:ac.capture(),revision:2};
    }});
  ac.schedule();
  h.events.Hide();await drain();
  t.mock.timers.tick(60000);await drain();
  assert.equal(writes,1);
  assert.equal(ac.dirty,true);
  assert.equal(JSON.parse(h.storage.get('yuyue.cloud.cache.test')).dirty,true);
  h.events.Show({});await drain();
  assert.equal(writes,2);assert.equal(ac.dirty,false);
});

test('home, offline play and wake keep an empty result until another authenticated session', async t => {
  const h = loadGame({timeOrigin:start}), a = h.app, paths = [];
  t.after(() => a.destroy());
  Object.assign(a.account, {enabled:true, user:{id:'local'},token:'test',
    request:async path => { paths.push(path); return {now:a.bookings.now(),mine:[]}; },
    sync:async()=>{}});
  a.drawFrame = () => {};
  async function frames(n) {
    for (let i=0;i<n;i++) { h.frames(1,15000); await drain(); }
  }
  await frames(241);
  a.startAI('normal');
  await frames(20);
  assert.deepEqual(paths,['/api/account/bookings/mine']);
  h.events.Hide(); await frames(30);
  assert.equal(paths.length,1);
  h.events.Show({}); await frames(12);
  assert.equal(paths.length,1);
  a.account.token = 'refreshed';
  await frames(12);
  assert.equal(paths.length,2);
  assert.equal(a.net.status,'closed');
});

test('an empty list waits for explicit refresh even on the booking page, late pairing is discovered', async t => {
  t.mock.timers.enable({apis:['Date'],now:start});
  let calls=0, mine=[];
  const app = {screen:'bookings', running:true, requestDraw(){}, net:{configured:()=>true},
    P:{hidden:()=>false},ui:{isPortrait:true},account:{enabled:true,token:'ok',user:{id:'me'},
      request:async()=>{calls++;return {now:Date.now(),mine};}}};
  const m = new ClientBookings(app);
  const check = async delta => {t.mock.timers.tick(delta); m.tick(); await drain();};
  await check(0);await check(15000);assert.equal(calls,1);
  await m.refresh(true);assert.equal(calls,2);
  app.screen='menu';
  await check(minute);assert.equal(calls,2);
  const at=Date.now()+minute;
  mine=[{id:'a',status:'open',at}];
  await m.refresh(true); await check(6000);
  assert.equal(calls,4);
  mine=[{id:'a',status:'ready',at,opponent:'guest',code:'B234'}];
  await check(minute); assert.equal(m.current().code,'B234');
  mine=[{id:'a',status:'cancelled',at}];
  await check(30000);await check(minute*10);
  assert.equal(calls,6);
});

test('silent failures stop after a bounded retry, a stale background read cannot override foreground data', async t => {
  t.mock.timers.enable({apis:['Date'],now:start});
  let calls=0, finish;
  const app = {screen:'menu',running:true,requestDraw(){},net:{configured:()=>true},
    P:{hidden:()=>false},ui:{isPortrait:true},account:{enabled:true,token:'ok',user:{id:'me'},
      request:async()=>{calls++;throw Error('offline');}}};
  const m=new ClientBookings(app);
  for(let i=0;i<20;i++){m.tick();await drain();t.mock.timers.tick(minute);}
  assert.equal(calls,3);
  app.account.request=()=>new Promise(resolve=>{finish=resolve;});
  m.wake();m.tick();
  app.account.request=async()=>({now:Date.now(),mine:[]});
  m.wake();m.tick();await drain();
  finish({now:Date.now(),mine:[{status:'open',at:Date.now()+minute}]});await drain();
  assert.equal(m.mine.length,0); assert.equal(m.error,'');
});

test('empty server stops timers, queue and rooms wake the scheduler and can go idle again', async t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout','Date'],now:start});
  const app=createServer({accounts:storeAccounts()});
  t.after(()=>app.close());
  const {rooms,engine,bookings}=app;
  const count=t.mock.method(rooms,'step');
  const load=t.mock.method(bookings,'store');
  bookings.start();await drain();
  t.mock.timers.tick(2*60*minute);await drain();
  assert.equal(count.mock.callCount(),0);
  assert.equal(load.mock.callCount(),1);
  assert.equal(bookings.timer,null);
  const ws={readyState:1,send(){},close(){}};
  rooms.matchmaking.join(ws,{...publish,physicsVersion:rooms.YY.PHYSICS_VERSION,courtVersion:2});
  assert.equal(engine.intervalMs,100);
  t.mock.timers.tick(100);
  assert.equal(count.mock.callCount(),1);
  rooms.matchmaking.cancel(ws);
  t.mock.timers.tick(100);assert.equal(engine.intervalMs,0);
  const room=rooms.makeRoom({});
  room.phase='countdown';room.countdownAt=Infinity;
  t.mock.timers.tick(100);assert.equal(engine.intervalMs,4);
  rooms.destroy(room,'end');
  t.mock.timers.tick(4);assert.equal(engine.intervalMs,0);
  t.mock.timers.tick(60000);assert.equal(count.mock.callCount(),2);
});

test('deadline scheduling sends once at five minutes, creates a room at start, and stops after expiry',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:start});
  const accounts=storeAccounts(),sent=[];
  const backend=bookingStore(accounts,{template:'notify',send:async(b,p)=>{sent.push(p.id);return true;}});
  const app=createServer({accounts,bookings:{backend}});
  t.after(()=>app.close());
  const b=app.bookings;
  b.start();await drain();
  const {changed:id}=await b.request(user('host'),publish);
  await b.request(user('host'),{action:'subscribe',id,template:'notify'});
  await b.request(user('guest'),{action:'accept',id});
  const advance=async ms=>{t.mock.timers.tick(ms);await drain();};
  await advance(10*minute-1);assert.deepEqual(sent,[]);
  await advance(1);assert.deepEqual(sent,['host']);
  await advance(5*minute);assert.equal(app.rooms.rooms.size,1);
  await advance(15*minute);assert.deepEqual(sent,['host']);
  assert.equal(b.timer,null);assert.equal(b.rows.size,0);
});

test('anonymous counters exclude health probes and never retain raw identifiers; save reads once', async t=>{
  const accounts=storeAccounts(), app=createServer({accounts});
  t.after(()=>app.close());
  const records=[];
  trackUsage(app.server,'combined',(_,json)=>records.push(JSON.parse(json)));
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port;
  const login=await accounts.login('local');
  const read=t.mock.method(accounts.store,'read');
  const res=await fetch(base+'/api/account/save',{headers:{authorization:'Bearer '+login.token}});
  assert.equal((await res.json()).user.id,login.user.id);
  assert.equal(read.mock.callCount(),1);
  await fetch(base+'/healthz');await fetch(base+'/private-name?a=123');
  await app.close();
  assert.deepEqual(records,[{role:'combined',counts:{'GET /api/account/save 200':1,'GET other 404':1}}]);
});
