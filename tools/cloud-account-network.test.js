'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events'),crypto=require('node:crypto');
const {WebSocket}=require('ws'),{createServer}=require('../server/index'),{Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
const {YY:Y}=require('../server/rooms');
async function fixture(t){
  const accounts=new Accounts({store:new SQLiteStore(':memory:'),exchange:async code=>{if(code==='bad')throw Object.assign(Error('invalid login'),{status:401,code:'WECHAT_LOGIN_FAILED'});return {openid:'PRIVATE-'+code,key:'SESSION_KEY_PRIVATE'};}}),app=createServer({accounts});t.after(()=>app.close());
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');const base='http://127.0.0.1:'+app.server.address().port;
  const request=async(url,method='GET',body,token)=>{
    const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};
  };
  const login=async code=>(await request('/api/account/login','POST',{code,openid:'FORGED'})).body;
  function socket(){
    const ws=new WebSocket(base.replace('http','ws')+'/ws'),messages=[],waiters=[];
    ws.on('message',raw=>{const d=JSON.parse(raw);messages.push(d);for(const w of [...waiters])if(w.test(d)){clearTimeout(w.timer);waiters.splice(waiters.indexOf(w),1);w.resolve(d);}});
    ws.next=predicate=>{const d=messages.find(predicate);if(d)return Promise.resolve(d);return new Promise((resolve,reject)=>{const w={test:predicate,resolve};w.timer=setTimeout(()=>reject(Error('WebSocket frame timeout')),4000);waiters.push(w);});};t.after(()=>ws.terminate());return ws;
  }
  return {app,accounts,base,request,login,socket};
}
test('real account HTTP: auth, canonical save, CORS, oversized requests and cross-account history',async t=>{
  const {request,login,base}=await fixture(t),a=await login('a'),b=await login('b');
  assert.equal((await request('/api/account/save')).status,401);assert.equal((await request('/api/account/login','POST',{code:'bad'})).status,401);
  const save=Y.CloudSave.clean(null);save.profile.stages['1-1']=3;
  const put=await request('/api/account/save','PUT',{baseRevision:0,save,openid:'PRIVATE-b'},a.token);assert.equal(put.status,200);assert.equal(put.body.revision,1);
  assert.equal((await request('/api/account/save','GET',null,b.token)).body.save,null);
  const stale=Y.CloudSave.clean(save);stale.settings.sound=false;
  const conflict=await request('/api/account/save','PUT',{baseRevision:0,save:stale},a.token);assert.equal(conflict.status,409);assert.equal(conflict.body.current.revision,1);
  assert.equal((await request('/api/account/save','PUT',{baseRevision:1,save:stale},a.token)).status,200);
  assert.equal((await request('/api/account/history','GET',null,a.token)).body.history.length,1);assert.equal((await request('/api/account/history','GET',null,b.token)).body.history.length,0);
  const denied=await fetch(base+'/api/account/save',{headers:{Origin:'https://evil.example',Authorization:'Bearer '+a.token}});assert.equal(denied.status,403);
  const tooLarge=await request('/api/account/save','PUT',{baseRevision:2,save,padding:'x'.repeat(129*1024)},a.token);assert.equal(tooLarge.status,413);
  const logout=await request('/api/account/logout','POST',{},a.token);assert.equal(logout.status,200);assert.equal((await request('/api/account/save','GET',null,a.token)).status,401);
});
test('real WebSocket: requires login, publishes server-owned identity and refuses a stolen resume seat',async t=>{
  const f=await fixture(t),a=await f.login('a'),b=await f.login('b'),attacker=await f.login('attacker');
  const anon=f.socket();await once(anon,'open');anon.send(JSON.stringify({t:'create',roomProtocol:2}));const rejected=await anon.next(d=>d.t==='error');assert.match(rejected.message,/微信登录/);
  const host=f.socket();await once(host,'open');host.send(JSON.stringify({t:'create',roomProtocol:2,session:a.token,identity:{id:'FORGED'},char:'ranran'}));const welcome=await host.next(d=>d.t==='welcome');
  const peer=f.socket();await once(peer,'open');peer.send(JSON.stringify({t:'join',roomProtocol:2,session:b.token,room:welcome.room,char:'dingding'}));await peer.next(d=>d.t==='welcome');const room=await peer.next(d=>d.t==='room'&&d.players.length===2);
  assert.equal(room.players[0].identity.id,a.user.id);assert.equal(room.players[1].identity.id,b.user.id);assert.ok(!JSON.stringify(room).includes('PRIVATE'));assert.ok(!JSON.stringify(room).includes('SESSION_KEY'));assert.ok(!JSON.stringify(room).includes(a.token));
  host.terminate();await once(host,'close');await new Promise(r=>setTimeout(r,15));
  const thief=f.socket();await once(thief,'open');thief.send(JSON.stringify({t:'resume',roomProtocol:2,session:attacker.token,room:welcome.room,token:welcome.token}));assert.match((await thief.next(d=>d.t==='error')).message,/账号与房间不一致/);
  const resume=f.socket();await once(resume,'open');resume.send(JSON.stringify({t:'resume',roomProtocol:2,session:a.token,room:welcome.room,token:welcome.token}));assert.equal((await resume.next(d=>d.t==='welcome')).player,0);
});
test('real HTTP browser link verifies a signed user profile before sharing it with the linked browser',async t=>{
  const {request,login}=await fixture(t),a=await login('a'),rawData=JSON.stringify({nickName:'羽友小夏',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/test/132'}),signature=crypto.createHash('sha1').update(rawData+'SESSION_KEY_PRIVATE').digest('hex');
  assert.equal((await request('/api/account/userinfo','POST',{rawData,signature},a.token)).status,200);
  assert.equal((await request('/api/account/userinfo','POST',{rawData,signature:'f'.repeat(40)},a.token)).status,401);
  const link=(await request('/api/account/link','POST',{})).body;assert.equal((await request('/api/account/link/confirm','POST',{code:link.code})).status,401);
  await request('/api/account/link/confirm','POST',{code:link.code},a.token);const linked=await request('/api/account/link/poll','POST',link);assert.equal(linked.body.user.nickname,'羽友小夏');assert.equal(linked.body.user.id,a.user.id);
});
test('nickname edits are authenticated, isolated and retained through WeChat profile refresh and new logins',async t=>{
  const f=await fixture(t),a=await f.login('a'),b=await f.login('b');
  assert.equal((await f.request('/api/account/profile','POST',{nickname:'匿名'})).status,401);
  for(const nickname of ['', '   ', null, {}, '羽'.repeat(25)])assert.equal((await f.request('/api/account/profile','POST',{nickname},a.token)).status,400);
  const changed=await f.request('/api/account/profile','POST',{nickname:'  羽友\u202e小夏\n ',openid:'PRIVATE-b',id:'FORGED',avatarUrl:'https://evil.example/avatar'},a.token);
  assert.equal(changed.status,200);assert.equal(changed.body.user.nickname,'羽友小夏');assert.equal(changed.body.user.id,a.user.id);assert.equal(changed.body.user.avatarUrl,'');
  assert.equal((await f.request('/api/account/save','GET',null,b.token)).body.user.nickname,b.user.nickname);
  const rawData=JSON.stringify({nickName:'微信原昵称',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/test/132'}),signature=crypto.createHash('sha1').update(rawData+'SESSION_KEY_PRIVATE').digest('hex');
  const refreshed=await f.request('/api/account/userinfo','POST',{rawData,signature},a.token);assert.equal(refreshed.body.user.nickname,'羽友小夏');assert.match(refreshed.body.user.avatarUrl,/qlogo.cn/);
  const again=await f.login('a');assert.equal(again.user.nickname,'羽友小夏');assert.equal(again.revision,0);assert.equal(again.save,null);
  const emoji='🏸'.repeat(24);assert.equal((await f.request('/api/account/profile','POST',{nickname:emoji},a.token)).body.user.nickname,emoji);
  const host=f.socket();await once(host,'open');host.send(JSON.stringify({t:'create',roomProtocol:2,session:again.token,char:'ranran'}));await host.next(d=>d.t==='welcome');
  const room=await host.next(d=>d.t==='room');assert.equal(room.players[0].identity.nickname,emoji);
  assert.ok(!JSON.stringify(changed.body).includes('nicknameCustom'));
});
test('login transport diagnostics reach the existing client through HTTP without exposing secrets',async t=>{
  const f=await fixture(t),logs=[];f.accounts.logger={error(...args){logs.push(args);}};f.accounts.secret='PRIVATE_APP_SECRET';
  f.accounts.exchange=f.accounts.exchangeWechat.bind(f.accounts);f.accounts.fetchWechat=async()=>{throw new TypeError('raw URL PRIVATE_APP_SECRET',{cause:Object.assign(Error('PRIVATE_LOGIN_CODE'),{code:'ENOTFOUND'})});};
  const response=await f.request('/api/account/login','POST',{code:'PRIVATE_LOGIN_CODE'});assert.equal(response.status,503);assert.equal(response.body.diagnostic,'WX_DNS');assert.match(response.body.message,/WX_DNS/);assert.match(response.body.requestId,/^[a-f0-9]{12}$/);
  const log=JSON.parse(logs[0][1]);assert.equal(log.requestId,response.body.requestId);assert.equal(log.diagnostic,'WX_DNS');const output=JSON.stringify({response,logs});assert.ok(!output.includes('PRIVATE_APP_SECRET'));assert.ok(!output.includes('PRIVATE_LOGIN_CODE'));
});
