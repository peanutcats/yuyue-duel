'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {loadGame}=require('./wechat-test-harness'),{Rooms,YY}=require('../server/rooms');
const plain=v=>JSON.parse(JSON.stringify(v));
const overlap=(a,b)=>a.x<b.x+b.w-.5&&b.x<a.x+a.w-.5&&a.y<b.y+b.h-.5&&b.y<a.y+a.h-.5;

test('home keeps training accessible before and after learning, with legacy settings and all safe areas',()=>{
  for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app;try{
      for(const mode of ['2d','3d'])for(const completed of [false,true]){
        a.settings.courtMode=mode;h.YY.Journey.data.lessons=completed?{move:1,serve:1,receive:1}:{};a.show('menu');a.ui.draw();
        const buttons=a.ui.buttons.filter(b=>!b.disabled&&b.w>0&&b.h>0);
        for(const id of ['battle','friend','tournament','cloud-account','armory','onboarding-open','settings','share-game','game-club','profile-card'])assert.ok(buttons.some(b=>b.id===id),id);
        for(const b of buttons)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+1&&b.y+b.h<=a.ui.H+1,b.id);
        for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++)assert.ok(!overlap(buttons[i],buttons[j]),buttons[i].id+'/'+buttons[j].id);
        assert.ok(!buttons.some(b=>b.id==='academy-entry'));h.click('battle');h.click('drills');assert.equal(a.screen,'academy');h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
        h.click('battle');h.click('practice');assert.equal(a.screen,'practice');h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
        assert.ok(!buttons.some(b=>b.id==='practice'),'training stays inside the match hub');h.click('battle');h.click('practice');assert.equal(a.screen,'practice');h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
      }
    }finally{a.destroy();}
  }
});

test('battle list and details show actual hero portraits for both sides, independent of nickname, avatar and later loadout',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;try{
    for(const c of ['mage','lingfeng'])Y.Profile.recordBattle({char:c,opponent:'好友甲',opponentChar:'sun',opponentAvatar:'https://qlogo.cn/avatar',mode:'online',kind:'friend',won:true,score:[7,3],at:1700000000000,court:'2d'});
    Y.Profile.unlock('char','dong');assert.ok(Y.Profile.choose('char','dong'));const seen=[],draw=a.ui.lineupPortrait;
    a.ui.lineupPortrait=function(id,...args){seen.push(id);return draw.call(this,id,...args);};
    a.show('account');h.click('profile-tabs-history');assert.ok(seen.includes('mage'));assert.ok(seen.includes('lingfeng'));assert.ok(seen.includes('sun'));
    h.click('battle-1');seen.length=0;a.ui.draw();assert.deepEqual(seen.slice(-2),['mage','sun']);h.click('back');
    h.click('profile-tabs-characters');h.click('character-history-mage');assert.equal(a.ui.accountHistoryChar,'mage');
    assert.equal(a.ui.buttons.filter(b=>/^battle-\d+$/.test(b.id)&&b.h>0).length,1);h.click('battle-0');assert.equal(a.ui.battleDetail.char,'mage');h.click('back');h.click('history-all');assert.equal(a.ui.accountHistoryChar,null);
    Y.Profile.recordBattle({char:'mage',opponent:'旧记录',mode:'online',won:false,score:[2,7],at:1700000000001});
    a.ui.draw();h.click('battle-0');seen.length=0;a.ui.draw();assert.deepEqual(seen.slice(-2),['mage','']);assert.equal(a.myChar(),'dong');
  }finally{a.destroy();}
});

test('profile tracks incomplete goals persistently, switches one active goal and cleans unknown ids without awarding progress',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;try{
    a.show('account');h.click('profile-tabs-achievements');h.click('account-track-first-win');assert.equal(a.achievementGoal().id,'first-win');
    const save=Y.CloudSave.clean(a.account.capture());assert.equal(save.profile.aiChallenges.tracked,'first-win');
    const next=loadGame({storage:h.storage});assert.equal(next.app.achievementGoal().id,'first-win');next.app.destroy();
    assert.ok(a.trackAchievement('journey-graduate'));assert.equal(Y.AIChallenge.data.tracked,null);assert.equal(Y.Journey.data.tracked,'graduate');
    assert.equal(Y.CloudSave.clean(a.account.capture()).profile.aiChallenges.journey.tracked,'graduate');
    assert.equal(a.trackAchievement('unknown'),false);assert.equal(Y.AIChallenge.clean({tracked:'unknown'}).tracked,null);
    assert.equal(Y.AIChallenge.total(),0);assert.equal(Object.keys(Y.Journey.data.lessons).length,0);
    Y.Journey.finishLesson('move');assert.equal(a.trackAchievement('journey-first-step'),false,'earned goals cannot be tracked again');
    assert.equal(a.trackAchievement(null),true);assert.equal(a.achievementGoal(),null);
  }finally{a.destroy();}
});

test('every unfinished profile achievement opens an eligible destination with the right course, difficulty, hero or court',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;try{
    for(const t of a.achievementEntries()){
      a.settings.courtMode='3d';a.show('account');a.ui.accountTab='achievements';assert.equal(a.goToAchievement(t.id),true,t.id);
      assert.equal(a.achievementGoal().id,t.id);assert.equal(a.achievementGoal().earned,false);
      if(t.metric?.startsWith('cup-')){
        assert.equal(a.screen,'tournament');assert.equal(a.settings.courtMode,'3d');
        if(t.metric!=='cup-formats')assert.equal(a.cupSeries,t.metric.slice(4));
        continue;
      }
      if(t.badge)assert.equal(a.settings.courtMode,'2d',t.id);
      if(t.level){assert.equal(a.screen,'challenges');assert.equal(a.challengeLevel,t.level);assert.equal(a.challengeNeed,t.need);}
      else if(['move','core','lessons'].includes(t.metric)){assert.equal(a.screen,'academy');assert.equal(a.academyTab,'core');}
      else if(t.metric==='workshops'){assert.equal(a.screen,'academy');assert.equal(a.academyTab,'heroes');}
      else if(t.metric==='venues'){assert.equal(a.screen,'matchSettings');assert.ok(Y.MATCH_VENUES.includes(a.matchSettingsDraft.venue));}
      else if(t.hero&&!Y.Profile.has('char',t.hero)){
        assert.equal(a.screen,'team');assert.equal(a.teamPeek,t.hero);assert.ok(a.ui.activeDialog);a.ui.closeDialog();
        Y.Profile.unlock('char',t.hero);a.goToAchievement(t.id);
        assert.equal(a.screen,'ai');assert.equal(a.myChar(),t.hero);assert.equal(a.settings.skills,true);
      }
      else{assert.equal(a.screen,'ai',t.id);if(t.hero)assert.equal(a.myChar(),t.hero);if(/^(easy|normal|hard|nightmare)Wins$/.test(t.metric))assert.equal(a.quick.level,t.metric.slice(0,-4));}
      assert.equal(a.match.phase==='over',false,'navigation does not finish a match');
    }
    Y.Journey.finishLesson('move');Y.Journey.finishLesson('serve');a.goToAchievement('journey-first-rally');assert.equal(a.academyPick,'shots');
    Y.Journey.data.rivals=Y.CHARS.filter(c=>c.id===a.myChar()?false:true).map(c=>c.id);
    const missing=a.myChar();a.goToAchievement('journey-all-rivals');assert.equal(a.quick.opp,missing);assert.notEqual(a.myChar(),missing);
    a.goToAchievement('journey-first-step');assert.equal(a.screen,'account','completed goal returns to its achievement page');
  }finally{a.destroy();}
});

test('friend random venue is one authoritative draw per round, survives reconnect, and only the host can change it',t=>{
  const random=crypto.randomInt;let chosen=1;
  t.mock.method(crypto,'randomInt',n=>n===YY.MATCH_VENUES.length?chosen:random(n));
  const ws=()=>({readyState:1,messages:[],send(s){this.messages.push(JSON.parse(s));}}),r=new Rooms(),a=ws(),b=ws();
  r.create(a,{venue:'arena',courtVersion:2});r.join(b,{room:a.slot.room.code,courtVersion:2});const room=a.slot.room;
  const config=(p,venue,revision=room.revision)=>r.configure(p,{revision,venue});
  config(b.slot,'random');assert.equal(room.venueChoice,'arena');
  for(const p of room.players)r.ready(p,{ready:true,revision:room.revision});assert.equal(room.phase,'countdown');
  const stale=room.revision;config(a.slot,'random');assert.equal(room.phase,'lobby');assert.ok(room.players.every(p=>!p.ready));
  config(a.slot,'sunset',stale);assert.equal(room.venueChoice,'random');
  const start=()=>{for(const p of room.players)r.ready(p,{ready:true,revision:room.revision});r.start(room);};start();
  const first=YY.MATCH_VENUES[1];assert.equal(room.venue,first);
  assert.equal(a.messages.findLast(m=>m.t==='start').venue,first);assert.equal(b.messages.findLast(m=>m.t==='start').venue,first);assert.equal(r.matchInfo(room).venue,first);
  chosen=2;const token=a.slot.token;a.readyState=3;r.disconnected(a);const resumed=ws();r.resume(resumed,{room:room.code,token});assert.equal(resumed.messages.findLast(m=>m.t==='start').venue,first);
  room.match.phase='over';room.match.winner=0;room.match.score=[7,2];r.rematch(room);assert.equal(r.roomState(room).venueChoice,'random');start();assert.equal(room.venue,YY.MATCH_VENUES[2]);
  room.match.phase='over';room.match.winner=0;room.match.score=[7,2];r.rematch(room);config(resumed.slot,'harbor');chosen=0;start();assert.equal(room.venue,'harbor');
});

test('native room settings offer random choice, preserve read-only guests and disable disconnected or unsupported confirmation',async()=>{
  const h=loadGame(),a=h.app,Y=h.YY,sent=[];try{
    a.net.status='connected';a.net.player=0;a.net.features=['random-venue-v1','court3d-v1'];a.net.send=p=>{sent.push(plain(p));return true;};
    a.roomState={phase:'lobby',revision:4,venue:'arena',venueChoice:'random',rules:{target:7,courtMode:'2d',skills:true},players:[{char:'lingfeng',ready:false},{char:'canglan',ready:false}]};
    a.show('lobby');h.click('match-format');assert.equal(a.matchSettingsDraft.venue,'random');h.click('map-harbor');h.click('map-random');h.click('match-settings-confirm');assert.equal(sent.at(-1).venue,'random');
    a.net.player=1;h.click('match-format');assert.ok(a.ui.buttons.find(b=>b.id==='map-random').disabled);assert.ok(a.ui.buttons.find(b=>b.id==='map-arena').disabled);h.click('match-settings-confirm');
    a.net.player=0;a.net.features=[];h.click('match-format');assert.ok(a.ui.buttons.find(b=>b.id==='map-random').disabled);
    a.net.status='reconnecting';a.ui.draw();assert.ok(a.ui.buttons.find(b=>b.id==='match-settings-confirm').disabled);
    let create;a.connectOnline=async p=>{create=p;};a.settings.venue='random';await a.hostOnline();assert.equal(create.venue,'random');a.settings.venue='harbor';await a.hostOnline();assert.equal(create.venue,'random');assert.equal(a.settings.venue,'harbor');
  }finally{a.destroy();}
});

test('two native friends receive the same random court through real protocol messages and keep it after return to the room',async t=>{
  const a=loadGame(),b=loadGame(),r=new Rooms({clock:()=>a.app.net.P.now()/1000}),drain=()=>new Promise(resolve=>setImmediate(resolve));
  t.after(()=>{a.app.destroy();b.app.destroy();});
  for(const h of [a,b]){
    const n=h.app.net;n.config={serverUrl:'wss://test.invalid/ws'};
    n.P.wx.connectSocket=()=>{
      const handlers={},ws={readyState:1,bufferedAmount:0,send(data){queueMicrotask(()=>handlers.message?.({data}));},close(){this.readyState=3;r.disconnected(this);queueMicrotask(()=>handlers.close?.());}};
      const task={onOpen:fn=>handlers.open=fn,onMessage:fn=>handlers.message=fn,onClose:fn=>handlers.close=fn,onError:fn=>handlers.error=fn,send({data,success}){r.message(ws,JSON.parse(data));success?.();},close(){ws.close();}};
      queueMicrotask(()=>handlers.open?.());return task;
    };
  }
  a.app.settings.venue='harbor';await a.app.hostOnline();await drain();await b.app.joinOnline(a.app.net.code);await drain();
  assert.equal(a.app.roomState.venueChoice,'random');assert.equal(b.app.roomState.venueChoice,'random');
  a.click('match-format');a.click('map-harbor');a.click('match-settings-confirm');await drain();assert.equal(b.app.roomState.venueChoice,'harbor');
  a.click('match-format');a.click('map-random');a.click('match-settings-confirm');await drain();
  a.click('room-ready');await drain();b.click('room-ready');await drain();const room=r.rooms.get(a.app.net.code);r.start(room);await drain();
  assert.ok(YY.MATCH_VENUES.includes(room.venue));assert.equal(a.app.R.venueId,room.venue);assert.equal(b.app.R.venueId,room.venue);
  room.match.phase='over';room.match.winner=0;room.match.score=[7,2];r.recordResult(room);r.rematch(room);await drain();
  assert.equal(a.app.roomState.venueChoice,'random');assert.equal(b.app.roomState.venueChoice,'random');assert.equal(r.roomState(room).venue,room.venue);
});

test('player-facing achievement and entry copy contains no release announcements',()=>{
  const h=loadGame(),a=h.app;try{
    const forbidden=/新版|新版本|本次更新|更新内容|更新游戏|更新客户端|更新微信/;
    for(const t of a.achievementEntries())assert.ok(!forbidden.test(t.description),t.id);
    for(const screen of ['menu','account','academy','collection','battle','friend','settings']){a.show(screen);h.texts.length=0;a.ui.draw();assert.ok(!h.texts.some(t=>forbidden.test(t)),screen);}
  }finally{a.destroy();}
});
