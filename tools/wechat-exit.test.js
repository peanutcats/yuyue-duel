'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('settings exit persists locally and invokes native exit in the tap without waiting for cloud sync',()=>{
  const storage=new Map();let calls=0,options,h;
  h=loadGame({storage,wxOverrides:{exitMiniProgram(o){calls++;options=o;assert.ok(storage.get('yuyue.sixteen.profile'));assert.ok(storage.get('yuyue.settings'));}}});
  try{
    let flush=0;h.app.account.flush=()=>{flush++;return new Promise(()=>{});};
    h.click('settings');assert.equal(calls,0);h.click('exit-game');assert.equal(calls,1);assert.equal(flush,1);assert.equal(h.app.exitPending,true);
    h.app.exitMiniGame();assert.equal(calls,1,'repeated tap cannot invoke native exit again');
    options.complete();assert.equal(h.app.exitPending,false);
    h.app.show('settings');h.frames();h.click('exit-game');assert.equal(calls,2);assert.equal(h.app.screen,'settings');options.complete();
  }finally{h.app.destroy();}
});

test('native exit failure or exception clears pending state and leaves the current game usable',()=>{
  for(const throwing of[false,true]){
    let options,calls=0;
    const h=loadGame({wxOverrides:{exitMiniProgram(o){calls++;options=o;if(throwing)throw Error('native failure');}}});
    try{
      h.click('settings');h.click('exit-game');if(!throwing){options.fail({errMsg:'exitMiniProgram:fail'});options.complete();}
      assert.equal(h.app.exitPending,false);assert.match(h.app.ui.feedback.text,/暂时无法退出/);assert.equal(h.app.screen,'settings');
      h.click('exit-game');assert.equal(calls,2);
    }finally{h.app.destroy();}
  }
});

test('unsupported native exit gives a useful close instruction and keeps menu navigation working',()=>{
  const h=loadGame();
  try{h.click('settings');h.click('exit-game');assert.match(h.app.ui.feedback.text,/右上角关闭按钮/);assert.equal(h.app.screen,'settings');assert.ok(!h.app.exitPending);h.click('back');assert.equal(h.app.screen,'menu');}
  finally{h.app.destroy();}
});

test('home shares a game card independently of rooms, preloads recommend and opens community club on demand',async t=>{
  const config=require('../minigame/config'),shares=[],links=[],resolvers=[];
  let shown=0,destroyed=0;
  const h=loadGame({wxOverrides:{
    shareAppMessage:card=>shares.push(card),exitMiniProgram:()=>assert.fail('unexpected exit'),
    createPageManager:()=>({load({openlink}){links.push(openlink);return new Promise(resolve=>{resolvers.push(resolve);});},show(){shown++;},destroy(){destroyed++;}}),
  }});t.after(()=>h.app.destroy());
  const a=h.app;a.net.code='ABCD';h.click('share-game');a.net.code=null;
  assert.equal(shares[0].query,'');assert.equal(shares[0].title,config.shareTitle);
  assert.deepEqual(links,[config.communityLinks.recommend]);
  resolvers.shift()();await new Promise(setImmediate);
  h.click('game-club');h.click('game-club');
  assert.deepEqual(links,[config.communityLinks.recommend,config.communityLinks.club]);
  resolvers.shift()();await new Promise(setImmediate);
  h.click('tournament');h.click('cup-draw');h.click('cup-skip');h.click('cup-play');h.click('cup-toss-head');h.frames(140);
  if(a.ui.cupToss.phase==='won')h.click('cup-toss-serve');
  h.click('cup-toss-go');
  const m=a.match;m.score=[15,9];m.winner=0;m.phase='over';a.showResult(m);
  h.click('recommend-game');assert.deepEqual(links,[config.communityLinks.recommend,config.communityLinks.club]);
  await new Promise(setImmediate);assert.equal(a.screen,'result');assert.equal(shown,2);assert.equal(destroyed,1);
});
test('an unsupported or failed community page leaves the lobby usable and permits retry',async t=>{
  const h=loadGame();t.after(()=>h.app.destroy());h.click('game-club');
  assert.match(h.app.ui.feedback.text,/升级微信/);
  let calls=0;h.wx.createPageManager=()=>({load(){calls++;return Promise.reject(Error('failed'));},destroy(){}});
  await h.app.openCommunity('club');assert.match(h.app.ui.feedback.text,/稍后重试/);
  await h.app.openCommunity('club');assert.equal(calls,2);assert.equal(h.app.screen,'menu');
});

test('leaving the lobby during a slow native load cancels presentation',async t=>{
  let loaded,shown=0,destroyed=0;
  const h=loadGame({wxOverrides:{createPageManager:()=>({load:()=>new Promise(r=>{loaded=r;}),show(){shown++;},destroy(){destroyed++;}})}});
  t.after(()=>h.app.destroy());
  const task=h.app.openCommunity('club');h.click('tournament');loaded();await task;
  assert.equal(destroyed,1);assert.equal(shown,0);assert.equal(h.app.screen,'tournament');
});

test('community errors distinguish the simulator, an unsupported device and openlink version mismatches',async t=>{
  let error,failAt='load';
  const warnings=[];
  for(const platform of ['devtools','ios']){
    const h=loadGame({wxOverrides:{getDeviceInfo:()=>({platform}),createPageManager:()=>({
      load(){if(failAt==='load')throw error;},show(){if(failAt==='show')throw error;},destroy(){},
    })}});
    t.after(()=>h.app.destroy());
    h.context.console={...console,warn:(...parts)=>warnings.push(parts)};
    for(const [stage,reason,hint] of [
      ['load',{errCode:-3,errMsg:'Device unsupported'},platform==='devtools'?/预览.*手机微信扫码打开游戏圈/:/当前设备.*-3/],
      ['load',{errCode:-1},/链接无效.*-1/],
      ['load',{errCode:-8},/当前小游戏版本不匹配.*-8/],
      ['show',{errCode:-6},/检查网络.*-6/],
      ['show',{errCode:-4,errInfo:'channel error'},/稍后重试.*-4/],
    ]){
      failAt=stage;error=reason;await h.app.openCommunity('club');
      assert.match(h.app.ui.feedback.text,hint);
      const log=warnings.at(-1);assert.equal(log[2],stage);assert.equal(log[3],reason.errCode);assert.equal(log[5],reason.errInfo);
      assert.equal(h.app.communityPage,null);assert.equal(h.app.openingCommunity,false);
    }
  }
});
