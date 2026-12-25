'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Rooms,YY}=require('../server/rooms'),{loadGame}=require('./wechat-test-harness');
const plain=x=>JSON.parse(JSON.stringify(x)),drain=()=>new Promise(r=>setImmediate(r));
function fixture(){
  let now=0;const r=new Rooms({clock:()=>now});
  const add=id=>{const ws={readyState:1,bufferedAmount:0,messages:[],identity:{id,nickname:id==='P129A'?'球友甲':'球友乙',avatarUrl:''},send(s){this.messages.push(JSON.parse(s));},close(){this.readyState=3;}};
    r.message(ws,{t:'queue_join',roomProtocol:2,courtVersion:2,physicsVersion:YY.PHYSICS_VERSION,courtMode:'2d',target:7,skills:true});return ws;};
  const a=add('P129A'),b=add('P129B'),room=a.slot.room;
  const ready=ws=>r.message(ws,{t:'ready',ready:true,matchId:room.id,revision:room.revision});
  const config=(ws,d={})=>r.message(ws,{t:'configure',requestId:1,matchId:room.id,revision:room.revision,configRevision:ws.slot.configRevision,...d});
  const advance=n=>{now+=n;for(const ws of[a,b])if(ws.readyState===1)r.message(ws,{t:'ping',active:true});r.step();};
  return {r,a,b,room,ready,config,advance};
}
test('post-pair preparation has 60 seconds and independent edits, fixed rules and an absolute deadline',()=>{
  const h=fixture(),{r,a,b,room}=h,initial=room.revision,deadline=room.confirmAt;
  assert.equal(r.roomState(room).confirmRemaining,60);assert.ok(r.features.includes('match-prep-v2'));
  // Both players submit from the same received room revision.
  for(const [ws,char] of[[a,'mage'],[b,'laochen']])r.message(ws,{t:'configure',requestId:3,matchId:room.id,revision:initial,configRevision:0,char,kit:YY.char(char).acts.slice(1),gear:YY.cleanGear({racket:'r_light',string:'s_dur',tension:26,shoe:'sh_light'}),target:21,courtMode:'3d',skills:false,venue:'harbor'});
  assert.equal(a.slot.char,'mage');assert.equal(b.slot.char,'laochen');assert.equal(room.rules.target,7);assert.equal(room.rules.skills,true);assert.equal(room.rules.courtMode,'2d');assert.equal(room.confirmAt,deadline);
  assert.equal(a.slot.configRevision,1);assert.equal(b.slot.configRevision,1);assert.equal(a.messages.findLast(m=>m.t==='configure_ack').requestId,3);
  h.ready(b);h.config(a,{char:'zhuzhu'});assert.equal(a.slot.ready,false);assert.equal(b.slot.ready,true);
  h.ready(a);assert.equal(room.phase,'countdown');h.config(a,{char:'dong'});assert.equal(room.phase,'lobby');assert.equal(b.slot.ready,true);
  const before=a.slot.char;r.message(a,{t:'configure',matchId:'old-match',configRevision:a.slot.configRevision,char:'sun'});assert.equal(a.slot.char,before);
  r.message(a,{t:'configure',matchId:room.id,configRevision:0,char:'sun'});assert.equal(a.slot.char,before);
  h.advance(59);h.config(a,{char:'lu'});assert.equal(r.roomState(room).confirmRemaining,1);assert.equal(room.confirmAt,deadline);
  h.advance(1);assert.equal(r.rooms.size,0);assert.ok(b.ticket);assert.equal(a.ticket,null);
});
function connect(h,r,identity){
 const n=h.app.net;n.config={serverUrl:'wss://test.invalid/ws'};
 n.P.wx.connectSocket=()=>{const handlers={},ws={identity,readyState:1,bufferedAmount:0,send(data){queueMicrotask(()=>handlers.message?.({data}));},close(){if(this.readyState===3)return;this.readyState=3;r.disconnected(this);queueMicrotask(()=>handlers.close?.());}};
 const task={onOpen:fn=>handlers.open=fn,onMessage:fn=>handlers.message=fn,onClose:fn=>handlers.close=fn,onError:fn=>handlers.error=fn,send({data,success,fail}){if(ws.readyState!==1)return fail?.();r.message(ws,JSON.parse(data));success?.();},close(){ws.close();}};queueMicrotask(()=>handlers.open?.());return task;};
}
for(const mode of['2d','3d'])test(`native ${mode}: pair first, edit through real pickers, retain reconnect lineup and record authenticated opponent for both seats`,async t=>{
 const a=loadGame(),b=loadGame(),r=new Rooms({clock:()=>a.app.net.P.now()/1000});t.after(()=>{a.app.destroy();b.app.destroy();});
 a.YY.Profile.unlock('char','mage');b.YY.Profile.unlock('char','mage');
 const identities=[{id:'YY129A',nickname:'甲号球友',avatarUrl:''},{id:'YY129B',nickname:'乙号球友',avatarUrl:''}];
 for(const [i,h]of[a,b].entries()){connect(h,r,identities[i]);h.app.settings.courtMode=mode;h.app.settings.target=15;}
 await a.app.startMatchmaking();assert.equal('char' in a.app.net.request,false);await b.app.startMatchmaking();await drain();
 assert.ok(a.app.roomState.confirmRemaining>=59);assert.equal(a.app.roomConfigPending,null);
 const room=r.rooms.get(a.app.net.code);
 a.click('room-character');a.click('roster-filter-强攻');a.click('roster-mage');a.click('roster-confirm');await drain();
 assert.equal(room.players[0].char,'mage');assert.equal(a.app.screen,'matching');
 a.click('room-kit');const wants=a.YY.char('mage').acts.slice(1);a.click('kit-slot-0');a.click('kit-slot-1');a.click('pick-'+wants[0]);a.click('pick-'+wants[1]);a.click('kit-ok');await drain();assert.deepEqual(plain(room.players[0].kit),plain(wants));
 // The gear page remains open when the server broadcasts preparation updates.
 a.click('room-gear');a.click('gcat-tension');r.broadcastAll();await drain();assert.equal(a.app.ui.picker.tab,'tension');a.click('kit-edit');a.click('tpre-26');a.click('tension-plus');a.click('kit-ok');await drain();assert.equal(room.players[0].gear.tension,27);
 const chosen=room.players[0].char;a.app.roomConfigPending=999;a.app.roomConfigGeneration=a.app.net.generation;a.app.net.disconnected();a.advance(800);a.frames();await drain();assert.equal(room.players[0].char,chosen);assert.equal(a.app.roomState.players[0].char,chosen);assert.equal(a.app.roomConfigPending,null);
 a.click('match-accept');await drain();assert.equal(room.players[0].ready,true);a.click('match-accept');await drain();assert.equal(room.players[0].ready,false);
 a.click('match-accept');b.click('match-accept');await drain();
 for(let i=0;i<195;i++){a.frames();b.frames();r.step();r.step();r.broadcastAll();await drain();}
 assert.equal(a.app.mode,'online');assert.equal(b.app.mode,'online');assert.deepEqual(plain(a.app.onlineChars),plain(room.chars));
 room.match.phase='over';room.match.winner=1;room.match.score=[9,15];r.recordResult(room);r.broadcast(room);await drain();
 for(let i=0;i<80;i++){a.frames();b.frames();r.step();r.broadcastAll();await drain();}
 for(const [i,h]of[a,b].entries()){
   const history=h.YY.Profile.d.battles.history;assert.equal(history.length,1);const row=history[0];assert.equal(row.opponentId,identities[1-i].id);assert.equal(row.opponent,identities[1-i].nickname);assert.equal(row.char,room.chars[i]);assert.equal(row.opponentChar,room.chars[1-i]);assert.equal(row.kind,'matchmaking');assert.equal(row.court,mode);assert.equal(row.won,i===1);assert.deepEqual(plain(row.score),i===0?[9,15]:[15,9]);assert.equal(row.startedAt,room.startedAt);assert.equal(row.endedAt,room.endedAt);assert.equal(row.seconds,r.matchInfo(room).seconds);
   const save=h.YY.CloudSave.clean(h.app.account.capture());assert.deepEqual(plain(save.profile.battles.history[0]),plain(row));h.app.resultShown=false;h.app.showResult(h.app.view);assert.equal(h.YY.Profile.d.battles.history.length,1);
 }
});
test('battle records clean legacy data and keep bounded identity snapshots through cloud cleaning',()=>{
 const h=loadGame();try{const {YY:Y}=h;const legacy={char:'dingding',mode:'online',won:true,score:[7,2],at:1700000000000,opponent:'好友',seconds:70};Y.Profile.recordBattle(legacy);
 const old=Y.Profile.d.battles.history[0];assert.equal(old.opponentId,'');assert.equal(old.opponentChar,'');assert.match(Y.battleTime(old.at),/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
 const raw=plain(Y.Profile.d);Object.assign(raw.battles.history[0],{opponentId:'X\n'.repeat(80),opponentAvatar:'https://evil.invalid/avatar.png',startedAt:Infinity});const clean=Y.Profile.clean(raw).battles.history[0];assert.equal(clean.opponentId.length,48);assert.ok(!clean.opponentId.includes('\n'));assert.equal(clean.opponentAvatar,'');assert.equal(clean.startedAt,0);
 }finally{h.app.destroy();}
});
test('profile history and detail show complete opponent identity and timestamp on narrow landscape screens',()=>{
 for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
  const h=loadGame({width,height,safe:true});h.app.R.ctx.measureText=text=>({width:[...String(text)].reduce((n,c)=>n+(/[\x00-\xff]/.test(c)?5:11),0)});try{const {app:a,YY:Y}=h;Y.Profile.recordBattle({char:'mage',opponent:'这是对手的昵称',opponentId:'YY129OPPONENT',opponentChar:'laochen',mode:'online',kind:'matchmaking',court:'3d',won:false,score:[12,15],at:1700000090000,startedAt:1700000000000,endedAt:1700000090000,seconds:90,target:15,venue:'harbor',perfect:6,hits:20,longest:9});a.show('account');a.ui.accountTab='history';h.frames();assert.ok(h.texts.includes(Y.battleTime(1700000090000)));h.click('battle-0');h.frames();assert.ok(h.texts.includes('ID YY129OPPONENT'));assert.ok(h.texts.includes('对局详情'));assert.ok(h.texts.includes('1分30秒'));assert.ok(h.texts.includes(Y.battleTime(1700000000000)));
  for(const btn of a.ui.buttons.filter(x=>!x.disabled))assert.ok(btn.x>=0&&btn.y>=0&&btn.x+btn.w<=a.ui.W+1&&btn.y+btn.h<=a.ui.H+1,`${width}: ${btn.id}`);
  }finally{h.app.destroy();}
 }
});
test('broadcast HUD always draws character portraits, preserves IDs while mirrored and clears device controls',()=>{
 for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
  const h=loadGame({width,height,safe:true});h.app.R.ctx.measureText=text=>({width:[...String(text)].reduce((n,c)=>n+(/[\x00-\xff]/.test(c)?5:11),0)});try{const {app:a}=h;a.startQuick();a.match.identities=[{id:'YY-LEFT',nickname:'二十四个字的昵称'.repeat(4),avatarUrl:'https://qlogo.cn/fake'},{id:'YY-RIGHT',nickname:'右侧玩家'}];
  const seen=[];a.R.portraitOf=look=>{seen.push(look.name);return h.canvases[0];};h.texts.length=0;
  for(const mirror of[false,true]){a.R.mirror=mirror;a.R.drawScoreboard(a.R.ctx,a.match);const b=a.R.scoreboardLayout();assert.ok(b.x>=0&&b.x+b.w<=width&&b.y+b.h<height*.4);assert.ok(b.x+b.w<=a.ui.v.capsule.left-7);for(const control of a.ui.controlRects().filter(c=>c.y<45&&c.h<70))assert.ok(b.x>=control.x+control.w||b.x+b.w<=control.x||b.y>=control.y+control.h);}
  assert.ok(seen.includes(a.match.looks[0].name));assert.ok(seen.includes(a.match.looks[1].name));assert.ok(h.texts.includes('ID YY-LEFT'));assert.ok(h.texts.includes('ID YY-RIGHT'));
  }finally{h.app.destroy();}
 }
});
