'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { Accounts } = require('../server/accounts');
const { SQLiteStore } = require('../server/account-store');
const { createServer } = require('../server/index');
const { Rooms } = require('../server/rooms');
const { Bookings } = require('../server/bookings');
const { bookingStore } = require('../server/booking-store');
const { createReminder } = require('../server/booking-reminder');
const { loadGame } = require('./wechat-test-harness');

const MIN = 60000, start = Date.parse('2026-12-16T23:46:00+08:00');
const drain = () => new Promise(done => setImmediate(done));
function setup(t) {
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const sent = [], store = new SQLiteStore(':memory:');
  const accounts = new Accounts({ store, exchange: async code => ({ openid: 'private-' + code, key:'private' }) });
  const backend = bookingStore(accounts, { template: 'template', send: async (b,p) => { sent.push([b.id,p.id]); return true; } });
  const app = createServer({ accounts, bookings: { backend } });
  t.after(() => app.close());
  const time = at => t.mock.timers.setTime(at);
  const handler = app.server.listeners('request')[0];
  async function request(path, method, value, token) {
    const req = Readable.from(value ? [Buffer.from(JSON.stringify(value))] : []);
    Object.assign(req,{ url:path, method, socket:{remoteAddress:'127.0.0.1'},headers:{host:'localhost','content-type':'application/json',authorization:'Bearer '+token} });
    return new Promise((resolve,reject) => {
      handler(req,{ setHeader(){}, writeHead(status){this.status=status;}, end(json){
        const data = JSON.parse(json);
        if (this.status !== 200) reject(Object.assign(Error(data.message),{status:this.status,code:data.code}));
        else resolve(data);
      }});
    });
  }
  return { ...app, backend, request, time, sent };
}
const publish = (at = start+30*MIN) => ({action:'publish', at, target:15, skills:false, courtMode:'2d'});
const session = name => ({ user:{id:name,nickname:name}, openid:'private-' + name });
const host = session('Host'), guest = session('Guest'), third = session('Other');
const subscribe = id => ({action:'subscribe', id, template:'template'});

test('booking API protects participant data, serializes concurrent accepts and rejects conflicts', async t => {
  const { bookings:s, request } = setup(t);
  await assert.rejects(request('/api/account/bookings','GET'),{status:401});
  for (const at of [start+9*MIN,start+8*1440*MIN,start+15*MIN+1]) await assert.rejects(s.request(host,publish(at)),{status:400});
  await assert.rejects(s.request(host,{...publish(),target:20}),{status:400});
  const { changed:id } = await s.request(host,publish());
  await assert.rejects(s.request(host,publish(start+40*MIN)),/冲突/);
  const available = await s.request(guest);
  assert.equal(available.open[0].id,id);
  assert.equal(available.open[0].host,'Host');
  assert.doesNotMatch(JSON.stringify(available),/private|openid|code|revision|players/);
  await assert.rejects(s.request(third,{action:'cancel',id}),{status:403});
  await assert.rejects(s.request(guest,subscribe(id)),{status:403});
  const accept = {action:'accept',id};
  await assert.rejects(s.request(host,accept),/已在/);
  const results = await Promise.allSettled([guest,third].map(p=>s.request(p,accept)));
  assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
  assert.equal(results[0].value.mine[0].opponent,'Host');
  assert.equal((await s.request(host)).mine[0].opponent,'Guest');
  assert.deepEqual((await s.request(third)).open,[]);
  assert.deepEqual((await s.request(third)).mine,[]);
  assert.equal((await s.request(host,null,true)).open,undefined);
  await assert.rejects(s.request(guest,publish()),/冲突/);
  await s.request(guest,{action:'cancel',id});
  const [cancel] = (await s.request(host)).mine;
  assert.equal(cancel.status,'cancelled');assert.equal(cancel.byMe,false);
  await s.request(host,publish());
});

test('5 minute delivery, late consent, restart, seat privacy, room recovery, rematches and expiry', async t => {
  const { bookings:s, accounts, backend, time, sent } = setup(t);
  const {changed:id} = await s.request(host,publish());
  await s.request(host,subscribe(id));
  const accepted = await s.request(guest,{action:'accept',id});
  assert.ok(!accepted.mine[0].code);
  const at = accepted.mine[0].at;
  time(at-5*MIN-1);
  await s.tick();assert.equal(sent.length,0);
  time(at-5*MIN);
  await Promise.all([s.tick(),s.tick(),s.request(host)]);
  await s.close();
  assert.deepEqual(sent,[[id,'Host']]);
  await s.request(guest,subscribe(id));await s.close();
  assert.deepEqual(sent,[[id,'Host'],[id,'Guest']]);
  const r = new Rooms({clock:()=>Date.now()/1000}), again = new Bookings(accounts,r,{backend});
  await again.tick();await again.close();
  assert.equal(sent.length,2);
  assert.equal(r.rooms.size,0);
  time(at);await again.tick();
  assert.equal(r.rooms.size,1,'room created without a player polling');
  const {code} = (await again.request(host)).mine[0];
  assert.match(code,/^[A-Z2-9]{4}$/);
  assert.equal((await again.request(guest)).mine[0].code,code);
  assert.doesNotMatch(JSON.stringify(await again.request(third)),new RegExp(code));
  const cold = new Bookings(accounts,new Rooms(),{backend});
  assert.equal((await cold.request(host)).mine[0].code,code);
  const join = player => {
    const ws = { readyState:1, identity:player?.user, frames:[],send(d){this.frames.push(JSON.parse(d));},close(){this.readyState=3;} };
    r.message(ws,{t:'join',room:code,bookingId:id,roomProtocol:2,courtVersion:2});
    return ws;
  };
  assert.equal(join(third).frames[0].t,'error');
  assert.equal(join().frames[0].t,'error');
  const a=join(guest);
  assert.equal(a.slot.i,0);
  assert.equal(join(guest).frames[0].t,'error');
  r.leave(a.slot);
  const x=join(host), y=join(guest), room=x.slot.room;
  r.configure(x.slot,{ revision:room.revision, skills:true, courtMode:'2d', target:21 });
  assert.deepEqual(room.rules,{courtMode:'2d',target:15,cap:21,skills:false});
  for (const ws of [x,y]) r.ready(ws.slot,{revision:room.revision,ready:true});
  assert.equal(room.phase,'countdown');r.start(room);
  assert.equal(room.phase,'playing');
  room.match.phase='over';room.match.winner=1;
  r.rematch(room);assert.equal(room.phase,'lobby');assert.equal(room.wins[1],1);
  time(at+15*MIN);await again.tick();
  assert.deepEqual((await again.request(host)).mine,[]);
  assert.equal(sent.length,2);
});

test('cancelled, expired and unanswered games do not send notifications or consume capacity', async t => {
  const { bookings:s, sent, rooms:r, time } = setup(t);
  const {changed:id} = await s.request(host,publish());
  await s.request(host,subscribe(id));
  await s.request(guest,{action:'accept',id});
  await s.request(guest,{action:'cancel',id});
  const pending = await s.request(host,publish());
  await s.request(host,subscribe(pending.changed));
  time(start+25*MIN);await s.tick();await s.close();
  time(start+30*MIN);await s.tick();
  assert.equal(r.rooms.size,0);
  assert.equal(sent.length,0);
  assert.equal((await s.request(guest)).open.length,0);
  await assert.rejects(s.request(third,{action:'accept',id:pending.changed}));
  time(start+24*60*MIN);await s.tick();assert.equal(s.rows.size,0);
});

test('capacity release creates a single waiting room, and a no-show frees it', async t => {
  const { bookings:s, time, rooms:r } = setup(t);
  r.maxRooms=1;
  const other=r.makeRoom({});
  const {changed:id}=await s.request(host,publish());
  await s.request(guest,{action:'accept',id});
  time(start+30*MIN);
  assert.equal((await s.request(host)).mine[0].status,'starting');
  r.destroy(other);await s.tick();await s.tick();
  assert.equal(r.rooms.size,1);
  const room = [...r.rooms.values()][0];
  assert.equal(room.bookingId,id);
  r.now=()=>room.entryUntil;
  r.step();
  time(start+45*MIN);await s.tick();
  assert.equal(r.rooms.size,0);
});

test('WeChat template uses server time in Shanghai, refreshes an expired token and respects refusals',async()=>{
  const calls=[],responses=[{access_token:'a',expires_in:7200},{errcode:42001},{access_token:'b',expires_in:7200},{errcode:0},{errcode:43101}];
  const env={WX_BOOKING_TEMPLATE_ID:'tmpl',WX_BOOKING_FIELDS:'{"time1":"time","thing4":"title","thing6":"rules"}',WX_BOOKING_STATE:'trial'};
  const sender=createReminder({appId:'test',secret:'local',logger:{warn(){}},fetchWechat:async(url,o)=>{
    calls.push([url,JSON.parse(o.body)]);return {ok:true,json:async()=>responses.shift()};
  }},env);
  const b={...publish(),id:'abc'};
  assert.equal(await sender.send(b,host),true);
  assert.equal(calls[2][1].force_refresh,true);
  const body=calls[3][1];
  assert.equal(body.touser,host.openid);assert.equal(body.page,'index?booking=abc');
  assert.equal(body.data.time1.value,'2026-12-17 00:16');
  assert.equal(body.miniprogram_state,'trial');
  assert.equal(await sender.send(b,guest),false);
  assert.equal(calls.length,5);
  assert.equal(createReminder({secret:'local'},{}),null);
});

async function client(t, server, name, width=844, height=390) {
  const user=await server.accounts.login(Buffer.from(name).toString('hex'));
  await server.accounts.updateProfile(await server.accounts.authenticate(user.token),{nickname:name});
  const h=loadGame({width,height,safe:true,timeOrigin:start});
  const a=h.app, ac=a.account;
  t.after(()=>a.destroy());
  Object.assign(ac,{enabled:true,user:user.user,token:user.token,request:(path,method="GET",body,token=ac.token)=>server.request(path,method,body,token)});
  a.net.getSession=async()=>user.token;
  a.net.config={serverUrl:'wss://test.invalid/ws'};
  h.wx.requestSubscribeMessage=({tmplIds,success})=>success({[tmplIds[0]]:'accept'});
  h.wx.connectSocket=()=>{
    const ws=new EventEmitter(),handlers={};
    ws.readyState=1;ws.bufferedAmount=0;
    ws.send=data=>queueMicrotask(()=>handlers.message?.({data}));
    ws.close=()=>{ws.readyState=3;ws.emit('close');queueMicrotask(()=>handlers.close?.());};
    server.wss.emit('connection',ws);
    const task={onOpen:f=>handlers.open=f,onMessage:f=>handlers.message=f,onClose:f=>handlers.close=f,onError:f=>handlers.error=f,
      send({data,success}){ws.emit('message',data,false);success?.();},close(){ws.close();}};
    queueMicrotask(()=>handlers.open?.());
    return task;
  };
  h.click('friend');h.click('bookings');await drain();
  return h;
}
test('two native canvases publish, subscribe, confirm, wake, receive the same code and play PK',async t=>{
  const server=setup(t),x=await client(t,server,'晨光',667,375),a=x.app;
  x.click('booking-create');x.click('booking-delay-30');assert.ok(!a.ui.buttons.some(b=>b.id==='booking-courtMode-3d'));
  x.click('booking-target-15');x.click('booking-skills-false');x.click('booking-publish');await drain();
  assert.equal(a.ui.activeDialog?.title,'约球已发布');
  x.click('dialog-submit');await drain();
  const b=a.bookings.current();
  assert.equal(b.push,'pending');assert.equal(b.target,15);assert.equal(b.skills,false);
  x.events.Hide();
  const y=await client(t,server,'夜雨'),c=y.app;
  assert.equal(c.bookings.open[0].host,'晨光');
  y.click('accept-'+b.id);y.click('dialog-submit');await drain();
  assert.equal(c.ui.activeDialog?.title,'约球成功');
  y.click('dialog-submit');await drain();
  assert.equal(c.bookings.current().push,'pending');
  x.events.Show({});await drain();x.frames(1,550);await drain();
  assert.equal(a.ui.activeDialog?.title,'约球成功');
  x.click('dialog-cancel');
  server.time(b.at-5*MIN);
  for (const h of [x,y]) {
    await h.app.bookings.refresh(true);
    assert.equal(h.app.ui.activeDialog.title,'约球即将开始');
    h.click('dialog-cancel');await h.app.bookings.refresh(true);
    assert.equal(h.app.ui.activeDialog,null);
  }
  await server.bookings.close();assert.equal(server.sent.length,2);
  server.time(b.at);await server.bookings.tick();
  for (const h of [y,x]) {
    await h.app.bookings.refresh(true);
    assert.equal(h.app.ui.activeDialog.title,'约球房间已开放');
    h.click('dialog-submit');await drain();
    assert.equal(h.app.roomState.kind,'booking');
    h.app.ui.draw();assert.ok(!h.app.ui.buttons.some(v=>v.id==='invite'));
  }
  assert.equal(a.net.code,c.net.code);
  x.click('room-ready');await drain();y.click('room-ready');await drain();
  const room=server.rooms.rooms.get(a.net.code);assert.equal(room.phase,'countdown');
  server.rooms.start(room);await drain();
  assert.ok(a.isOnline() && c.isOnline());
  assert.equal(a.onlineRules.courtMode,'2d');assert.equal(c.onlineRules.target,15);
});

test('late acceptance reminds only eligible players and a refusal leaves in-game alerts enabled', async t => {
  const server=setup(t),x=await client(t,server,'晨光');
  const a=x.app, m=a.bookings;
  x.wx.requestSubscribeMessage=({success})=>success({template:'reject'});
  x.click('booking-create');x.click('booking-publish');await drain();
  x.click('dialog-submit');await drain();
  const b=m.current();
  assert.ok(!b.push);
  assert.match(a.ui.feedback.text,/仍会在游戏内提醒/);
  server.time(b.at - 3*MIN);
  await server.bookings.request(guest,{action:'accept',id:b.id});
  await server.bookings.request(guest,subscribe(b.id));
  await server.bookings.close();
  await m.refresh(true);
  assert.deepEqual(server.sent,[[b.id,guest.user.id]]);
  assert.equal(a.ui.activeDialog.title,'约球即将开始');
  await server.bookings.request(guest,{action:'cancel',id:b.id});
  await m.refresh(true);
  assert.equal(a.ui.activeDialog.title,'对方已取消约球');
  x.click('dialog-cancel');
  await m.refresh(true);
  assert.equal(a.ui.activeDialog,null);
});

test('overlapping writers cannot accept twice and a stale writer reloads the winning reservation',async t=>{
  const s=setup(t),a=s.bookings,b=new Bookings(s.accounts,new Rooms(),{backend:s.backend});
  const {changed:id}=await a.request(host,publish());
  assert.equal((await b.request(third)).open.length,1);
  await a.request(guest,{action:'accept',id});
  await assert.rejects(b.request(third,{action:'accept',id}),/已更新/);
  const latest=await b.request(host);
  assert.equal(latest.mine[0].opponent,'Guest');
  assert.deepEqual((await b.request(third)).mine,[]);
});

test('the date editor crosses Shanghai midnight, preserves rules, and stays inside the safe area',async t=>{
  const server=setup(t);
  for (const [width,height] of [[667,375],[844,390],[1024,768]]) {
    const h=await client(t,server,'用户'+width,width,height),a=h.app;
    const check=()=>{
      const u=a.ui;u.draw();
      const buttons=u.buttons.filter(b=>!b.disabled && b.h>0);
      for (const [i,b] of buttons.entries()) {
        assert.ok(b.y>=0 && b.y+b.h<=u.H+1 && b.x>=0 && b.x+b.w<=u.W+1,b.id);
        for (const c of buttons.slice(i+1))
          assert.ok(b.x+b.w<=c.x+.1 || c.x+c.w<=b.x+.1 || b.y+b.h<=c.y+.1 || c.y+c.h<=b.y+.1,b.id+'/'+c.id);
      }
    };
    check();
    h.click('booking-create');check();
    assert.ok(h.texts.includes('明天'));
    const initial=a.bookings.draft.at;
    h.click('booking-day-up');h.click('booking-hour-up');h.click('booking-minute-down');
    assert.equal(a.bookings.draft.at,initial+(24*60+55)*MIN);
    h.click('booking-target-21');h.click('booking-delay-15');
    assert.equal(a.bookings.draft.target,21);
    h.click('booking-publish');await drain();h.click('dialog-cancel');
    check();
    const id=a.bookings.current().id;
    h.click('cancel-'+id);h.click('dialog-submit');await drain();
    assert.equal(a.bookings.mine.length,0);
  }
});

test('loading a notification goes to my bookings, with no app secret or appointment owner in the query', async t => {
  const h=loadGame({showAnnouncement:true,wxOverrides:{
    getLaunchOptionsSync:()=>({query:{booking:'example'}}),
    login({success}){success({code:'demo'});},
    cloud:{init(){},async callContainer({path}){
      if(path.endsWith('/login'))return {statusCode:200,data:{user:{id:'test',nickname:'小雨'},token:'local',revision:1,save:h.YY.CloudSave.clean(null)}};
      return {statusCode:200,data:{now:start,template:'',mine:[],open:[]}};
    }},
  }});
  t.after(()=>h.app.destroy());
  await drain();
  assert.equal(h.app.screen,'bookings');
  assert.equal(h.app.bookings.tab,'mine');
  assert.ok(h.app.bookings.loaded);
  assert.equal(h.app.bookings.template,'');
  h.click('back');assert.equal(h.app.screen,'friend');
  h.events.Show({query:{booking:'example'}});
  assert.equal(h.app.screen,'bookings');
});

test('booking results remain labelled in the cloud history and the share menu omits a private room', t => {
  let share;
  const h=loadGame({wxOverrides:{onShareAppMessage(fn){share=fn;}}});
  t.after(()=>h.app.destroy());
  const a=h.app,Y=h.YY;
  a.net.code='ABCD';a.net.roomKind='booking';
  assert.equal(share().query,'');
  a.net.roomKind='friend';assert.equal(share().query,'room=ABCD');
  Y.Profile.recordBattle({char:'lingfeng',opponent:'晓雨',mode:'online',kind:'booking',won:true,score:[7,2],at:start,court:'2d'});
  const battle=Y.CloudSave.clean(a.account.capture()).profile.battles.history[0];
  assert.equal(Y.battleMode(battle),'在线约球');
});

test('paired inside the five-minute window can directly subscribe, failed send can be reauthorized',async t=>{
  const server=setup(t),{bookings:s,time}=server,x=await client(t,server,'晚风');
  x.click('booking-create');x.click('booking-publish');await drain();
  x.click('dialog-cancel');const m=x.app.bookings,b=m.current();
  time(b.at-2*MIN);await s.request(guest,{action:'accept',id:b.id});
  await m.refresh(true);
  assert.equal(x.app.ui.activeDialog.action,'订阅微信提醒');
  const original=s.store;let failed=false;
  s.store=async data=>{
    if(data.op==='remind'&&!failed){failed=true;return{sent:false,code:43101};}
    return original(data);
  };
  x.click('dialog-submit');await drain();await s.close();await m.refresh(true);
  assert.equal(m.current().push,'failed');assert.equal(m.current().pushCode,43101);
  assert.ok(m.canSubscribe(m.current()));assert.equal(server.sent.length,0);
  x.click('subscribe-'+b.id);await drain();await s.close();await m.refresh(true);
  assert.equal(m.current().push,'sent');assert.ok(!m.canSubscribe(m.current()));
  assert.equal(server.sent.length,1);
  await s.tick();await s.close();assert.equal(server.sent.length,1);
});
test('WeChat explicit invalid page is retried without the link, other rejections keep the diagnostic',async()=>{
  const requests=[],results=[{access_token:'stub',expires_in:7200},{errcode:41030},{errcode:0},{errcode:47003}];
  const sender=createReminder({appId:'test',secret:'stub',logger:{warn(){}},fetchWechat:async(_,o)=>{
    requests.push(JSON.parse(o.body));return {ok:true,json:async()=>results.shift()};
  }},{WX_BOOKING_TEMPLATE_ID:'template'});
  const receipt={};
  assert.ok(await sender.send({...publish(),id:'abc'},host,receipt));
  assert.ok(requests[1].page);assert.ok(!requests[2].page);
  assert.equal(await sender.send({...publish(),id:'abc'},guest,receipt),false);
  assert.equal(receipt.code,47003);assert.equal(requests.length,4);
});
