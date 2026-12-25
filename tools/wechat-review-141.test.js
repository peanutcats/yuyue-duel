'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {loadGame}=require('./wechat-test-harness');
const {rankOutbox}=require('../server/rank-outbox');
const {Accounts}=require('../server/accounts');
const {SQLiteStore}=require('../server/account-store');
const {month}=require('../server/seasons');
const plain=obj=>JSON.parse(JSON.stringify(obj));
const tick=()=>new Promise(r=>setImmediate(r));
function game(t,options) {
  const h=loadGame(options);
  t.after(()=>h.app.destroy());
  return h;
}
function finish(a,won=true){
  const target=a.match.opt.target;
  Object.assign(a.match,{phase:'over',winner:won?0:1,score:won?[target,1]:[1,target]});
  a.showResult(a.match);
}

test('migration preserves owned characters and tournament qualifications without deriving ownership from story stars', t=>{
  const {YY:Y,app}=game(t);
  for(const v of [5,6]){
    const first=Y.Profile.clean({v,chars:['pupil','guoge'],sel:{char:'guoge'},stages:{'2-3':2},tournament:{progress:{wins:12}}});
    for(const id of ['pupil','guoge','linyu'])assert.ok(first.chars.includes(id),id);
    assert.equal(first.stages['2-3'],2);
    assert.ok(!first.chars.includes('xiaohong'));
    assert.equal(first.sel.char,'guoge');
    assert.deepEqual(plain(Y.Profile.clean(first)),plain(first));
    const stripped=plain(first);
    delete stripped.campaign.ending;
    assert.equal(app.account.canonicalSave({profile:first}),app.account.canonicalSave({profile:stripped}));
    stripped.stages['2-3']=3;
    assert.notEqual(app.account.canonicalSave({profile:first}),app.account.canonicalSave({profile:stripped}));
  }
});

test('1.40 round trip preserves purchases, daily progress, chest, outfit, and shortcut without granting story characters', async t=>{
  const {YY:Y,app}=game(t);
  const svc=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'mixed',key:'k'})});
  t.after(()=>svc.close());
  const session=await svc.authenticate((await svc.login('code')).token);
  const now=Date.parse('2026-12-18T01:00:00Z'),p=Y.Profile.d,R=Y.Retention;
  for(let d=6;d>=0;d--)R.claimCheckIn(p,now-d*86400000);
  for(let i=0;i<4;i++)R.recordMatch(p,{won:true,mode:'ai',skillsUsed:3},now);
  for(const q of R.state(p,now).quests)assert.ok(R.claimQuest(p,q.id,now).ok);
  assert.ok(R.claimChest(p,now).ok);
  R.claimShortcut(p);p.skins.tide='on';
  Y.Profile.buyChar('ruibao');Y.Profile.choose('char','ruibao');
  const initial=await svc.write(session,{baseRevision:0,save:app.account.capture()});
  const save=plain(initial.save),old=save.profile;
  for(const key of ['retention','skins','rosterV'])delete old[key];
  old.chars=['dingding','pupil','xiaohong'];old.sel.char='pupil';old.stages['2-3']=2;
  const out=(await svc.write(session,{baseRevision:initial.revision,save})).save.profile;
  assert.equal(out.sel.char,'ruibao');assert.ok(!out.chars.includes('xiaohong'));
  assert.equal(out.stages['2-3'],2);
  assert.ok(!out.chars.includes('pupil'));assert.equal(out.skins.tide,'on');
  assert.deepEqual(plain(out.chars),plain(initial.save.profile.chars));
  assert.deepEqual(plain(out.retention),plain(initial.save.profile.retention));
  assert.equal(out.tournament.progress.marks,initial.save.profile.tournament.progress.marks);
  assert.equal(R.claimCheckIn(out,now).ok,false);assert.equal(R.claimChest(out,now).ok,false);
  assert.equal(R.claimCheckIn(out,now+86400000).day,1);
});

test('legacy reward data cannot grant characters or refund marks on retired routes',t=>{
  const {app,YY:Y}=game(t),p=Y.Profile;
  p.d.tournament.progress.marks=150;
  assert.ok(p.buyChar('xiaohong').ok);
  // A save from the previous revision can contain a pending rebate.
  p.load({...p.d,storyRebates:['xiaohong']});
  assert.equal(p.charStatus('xiaohong').storyStage,undefined);
  assert.equal(Y.CupTrial.goal(p.d.tournament.progress,'ruibao').text,'150 羽印兑换');
  for(const screen of ['story','clear','journal']){
    app.show(screen);
    assert.equal(app.screen,'battle');
    assert.deepEqual([...p.ownedChars()],[...Y.CHAR_STARTERS,'xiaohong']);
    assert.equal(p.d.tournament.progress.marks,0);
  }
  assert.equal(p.d.storyRebates,undefined);
  p.resetStory();p.load();
  assert.ok(p.has('char','xiaohong'));
  assert.equal(p.d.tournament.progress.marks,0);
});

for(const courtMode of ['2d','3d'])test(courtMode+' counts only own casts, pays the 3-cast quest once and excludes failed casts and recasts',t=>{
  const now=Date.parse('2026-12-18T01:00:00Z');
  const {app:a,YY:Y}=game(t,{timeOrigin:now});
  for(const n of [2,3]){
    a.startAI('normal',{opp:'canglan'},{courtMode,skills:true});
    const m=a.match;
    for(let i=0;i<n;i++)m.emit({type:'skill',p:0,id:'shensuo'});
    for(const type of ['skillMotion','skillProc','skillFail'])m.emit({type,p:0,id:'shensuo'});
    m.emit({type:'skill',p:1,id:'shensuo'});
    assert.equal(m.stats[0].skills,n);assert.equal(m.stats[1].skills,1);
    finish(a);a.showResult(m);
    assert.equal(Y.Profile.d.retention.dailyProgress.featured,n===3?1:0);
  }
  assert.ok(Y.Retention.claimQuest(Y.Profile.d,'mode_1',now).ok);
  Y.Profile.load();assert.equal(Y.Retention.claimQuest(Y.Profile.d,'mode_1',now).ok,false);
});

test('same-screen result, telemetry and return button agree for both winners, excluding background time',t=>{
  const reports=[];
  const h=game(t,{wxOverrides:{reportEvent:(k,v)=>{if(k==='match_end')reports.push(v);}}});
  const {app:a,YY:Y}=h;
  for(const won of [false,true]){
    a.startLocal();h.frames(2);h.events.Hide();h.advance(90000);h.events.Show({query:{}});a.togglePause();
    finish(a,won);
    assert.equal(a.result.battle.seconds,0);
    assert.equal(a.result.battle.won,won);assert.equal(reports.at(-1).won,Number(won));
    assert.equal(Y.Profile.d.retention.dailyProgress.win,Number(won));
    a.ui.draw();assert.equal(a.ui.buttons.find(b=>b.id==='result-menu').label,'返回联机对决');
    h.click('result-menu');assert.equal(a.screen,'friend');
  }
});

test('all 25 hero goals lead to the correct character or its unlock route, then restore the original goal',t=>{
  const {app:a,YY:Y}=game(t);
  const goals=a.achievementEntries().filter(g=>g.hero&&!g.earned);
  assert.equal(goals.length,25);
  for(const g of goals){
    a.show('account');a.goToAchievement(g.id);
    if(Y.Profile.has('char',g.hero)){assert.equal(a.screen,'ai');assert.equal(a.myChar(),g.hero);}
    else{assert.equal(a.screen,'team');assert.equal(a.teamPeek,g.hero);assert.ok(a.ui.activeDialog);a.ui.closeDialog();}
  }
  Y.Profile.d.tournament.progress.marks=150;
  a.settings.skills=false;
  a.goToAchievement(goals.find(g=>g.hero==='xiaohong').id);
  a.ui.submitDialog();a.ui.closeCelebration?.();
  assert.equal(a.screen,'ai');assert.equal(a.myChar(),'xiaohong');assert.ok(a.settings.skills);
});

test('retry intervals back off from the first failure and reset after a committed save',async t=>{
  const {app:a}=game(t),c=a.account,delays=[];
  Object.assign(c,{token:'local',dirty:true,schedule:ms=>delays.push(ms),request:async()=>{throw Error('offline');}});
  for(let i=0;i<6;i++)await assert.rejects(c.flush());
  assert.deepEqual(delays,[5000,10000,20000,40000,60000,60000]);
  c.request=async()=>({revision:1});await c.flush();assert.equal(c.retry,0);assert.ok(!c.dirty);
});

test('a ready update waits through a game, ad, unsynced save and rechecks on confirmation',async t=>{
  let ready,modal,applied=0;
  const h=game(t,{wxOverrides:{getUpdateManager:()=>({onUpdateReady:fn=>ready=fn,applyUpdate:()=>applied++}),showModal:o=>modal=o}});
  const a=h.app;
  a.startQuick();ready();h.frames(3);assert.ok(!modal);
  finish(a);h.frames(3);assert.ok(!modal);
  a.returnFromResult();a.adActive=true;h.frames(2);assert.ok(!modal);
  a.adActive=false;Object.assign(a.account,{dirty:true,token:'local',request:async()=>({revision:1})});
  h.frames(1);assert.ok(!modal);await tick();h.advance(5000);h.frames(1);assert.ok(modal);
  a.startQuick();modal.success({confirm:true});assert.equal(applied,0);
  a.quit();h.frames(2);modal.success({confirm:true});assert.equal(applied,1);
});

test('repeated draw exceptions keep a single recovery action and heartbeat, then resume',t=>{
  let modal,logs=0,beats=0;
  const h=game(t,{wxOverrides:{showModal:o=>modal=o}}),a=h.app,draw=a.drawFrame;
  h.context.console={...console,error:()=>logs++};
  a.drawFrame=()=>{throw Error('draw failure');};h.frames(12);
  assert.ok(modal);assert.ok(a.R.reducedEffects);
  a.net.status='connected';a.net.update=()=>beats++;h.frames(30);
  assert.ok(beats>0);assert.equal(logs,1);
  a.net.status='closed';a.drawFrame=draw;modal.success({confirm:true});h.frames(4);
  assert.equal(a.frameErrors,0);assert.ok(a.raf!=null);
});

test('disk-backed ranked results resume after restart, coalesce retries and keep their original month',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yuyue-outbox-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'rank.sqlite'),row={id:'round-one',winner:1,players:['left','right']};
  const attempts=[];
  const before=rankOutbox({async recordRankedMatch(r){attempts.push(r.season);throw Error('offline');}},file);
  await Promise.all([before.enqueue(row),before.enqueue(row)]);
  assert.equal(attempts.length,1);assert.equal(before.stats().pending,1);
  assert.equal(attempts[0],month());await before.close();
  const received=[];
  const accounts={async recordRankedMatch(r){received.push(r);}};
  const after=rankOutbox(accounts,file);
  assert.equal(after.stats().pending,1);
  after.retry();after.retry();await after.close();
  assert.deepEqual(received,[{...row,season:attempts[0]}]);
  const final=rankOutbox(accounts,file);
  assert.equal(final.stats().pending,0);await final.close();
});

test('first visit three-point warmup supports a rematch without touching career, rewards or guide progress',t=>{
  const h=game(t,{firstVisit:true}),a=h.app,p=h.YY.Profile;
  const before=plain(p.d);
  h.click('onboarding-open');h.click('guide-warmup');
  for(let i=0;i<2;i++){
    assert.ok(a.warmup);assert.equal(a.match.opt.target,3);assert.equal(a.match.opt.cap,3);
    assert.equal(a.match.battleMeta.chars[0],'dingding');
    finish(a);assert.ok(!a.result.battle);assert.ok(!a.eligibleResultAd());
    h.click(i?'result-menu':'again');
  }
  assert.equal(a.screen,'courtGuide');assert.ok(a.guideState.required);
  assert.deepEqual(plain(p.d),before);
});

test('personal rally invitations require a share tap and explicit start, with no change to the normal match settings',t=>{
  let shared;
  const sender=game(t,{wxOverrides:{shareAppMessage:o=>shared=o}});
  const a=sender.app;
  a.startQuick();a.match.longest=18;finish(a);assert.ok(!shared);sender.click('share-rally');
  assert.equal(shared.query,'rally=18');
  const h=game(t,{wxOverrides:{getLaunchOptionsSync:()=>({query:{rally:'18'}})}});
  const b=h.app;
  h.frames(2);assert.ok(!b.inGame());assert.match(b.ui.activeDialog.title,/回合挑战/);
  h.click('dialog-submit');assert.equal(b.rallyTarget,18);
  b.match.longest=19;finish(b);assert.match(b.result.note,/挑战成功/);
  h.click('again');assert.equal(b.rallyTarget,18);
  b.quit();b.startQuick();assert.equal(b.rallyTarget,null);
});

test('two similar errors offer a targeted lesson from the result page',t=>{
  const h=game(t),a=h.app;
  a.startAI('easy');
  for(let i=0;i<2;i++)a.handleEvent({type:'point',winner:1,loser:0,reason:'出界',kind:'error',pts:1},a.match);
  finish(a,false);h.click('result-practice');assert.equal(a.academy.id,'shots');assert.equal(a.practice.step,'drop');
});

test('an already requested native ad excludes an interstitial even after first match and 90 seconds',async t=>{
  let native=0,full=0;
  const h=game(t,{wxOverrides:{
    createCustomAd:({style})=>({style,show(){native++;},hide(){},destroy(){}}),
    createInterstitialAd:()=>({show(){full++;},destroy(){}}),
  }}),a=h.app;
  for(let i=0;i<2;i++){
    a.startQuick();h.advance(95000);finish(a);h.frames(4);await tick();
    assert.equal(a.result.allowInterstitial,i===1);
    assert.ok(a.result.nativeRequested);h.click('result-menu');await tick();
  }
  assert.equal(native,2);assert.equal(full,0);
});

test('announcement cache rejects partial QR replacement and removes a valid remote code on Beijing midnight',async t=>{
  const calls=[],preview=[],url='https://example.com/new.png';
  const h=game(t,{showAnnouncement:true,timeOrigin:Date.parse('2026-12-23T23:59:58+08:00'),wxOverrides:{
    cloud:{init(){},async callContainer(o){calls.push(o);return {statusCode:200,data:{ok:true,notices:[null,{title:'赛季',bullets:['领取奖励',22]}],
      invite:{name:'新群',image:url,validBefore:'2026-12-24'}}};}},
    previewImage:o=>preview.push(o.current),
  }});
  const a=h.app;
  await tick();assert.equal(calls.length,0,'the automatic bulletin uses local data');
  a.show('menu');a.show('announcement');
  await tick();h.frames(3);assert.equal(calls[0].path,'/api/announcement');assert.ok(!calls[0].header.Authorization);
  assert.deepEqual(plain(a.remoteAnnouncement.notices[0].bullets),['领取奖励']);
  a.ui.openGroupInvite();assert.deepEqual(preview,[url]);
  a.show('menu');a.show('announcement');assert.equal(calls.length,1);
  h.advance(3000);h.frames(2);
  assert.ok(!a.ui.buttons.some(b=>b.id==='join-group'));a.ui.openGroupInvite();assert.equal(preview.length,1);
  const {normalize}=require('../minigame/src/announcement');
  assert.equal(normalize({invite:{validBefore:'2029-01-01'}}).invite,null);
  assert.equal(normalize({invite:{image:url,validBefore:'2027-02-30'}}).invite,null);
});

test('offline announcement retains the packaged bulletin and removes expired QR actions',async t=>{
  const h=game(t,{showAnnouncement:true,timeOrigin:Date.parse('2026-12-30T00:00:00+08:00'),
    wxOverrides:{cloud:{init(){},async callContainer(){throw Error('offline');}}}});
  await tick();h.frames(2);
  assert.ok(h.app.ui.buttons.some(b=>b.id==='announcement-tide'));
  assert.ok(!h.app.ui.buttons.some(b=>b.id==='join-group'));
});

test('compact cup setup keeps the guide and skins accessible without a court selector',t=>{
  const h=game(t);
  for(const [w,height] of [[568,320],[667,375],[844,390],[1024,768]]){
    h.resize(w,height);h.frames(20);const a=h.app;
    a.openTournament();a.ui.closeCupTour();h.click('cup-format-eight');h.click('cup-masters');
    a.ui.draw();
    for(const id of ['cup-masters-skin','cup-guide']){
      const b=a.ui.buttons.find(x=>x.id===id);
      assert.ok(b&&b.w>=40&&b.y+b.h<=a.ui.H&&b.x+b.w<=a.ui.W,id);
    }
    assert.ok(!a.ui.buttons.some(b=>b.id.startsWith('court-mode-')));
    h.click('cup-format-trial');a.ui.draw();assert.ok(!a.ui.buttons.some(b=>b.id==='court-mode-3d'));
  }
});

test('failing static page draw does not count a skipped RAF as recovery', t=>{
  let modal;
  const h=game(t,{wxOverrides:{showModal:o=>modal=o}}),a=h.app;
  h.context.console={...console,error:()=>{}};
  a.show('settings');h.frames(35);
  const draw=a.ui.draw;
  a.ui.draw=()=>{throw Error('injected UI error');};a.requestDraw();
  h.frames(15);
  assert.match(modal.title,/画面/);a.ui.draw=draw;modal.success({confirm:true});
  h.frames(2);assert.equal(a.frameErrors,0);assert.equal(a.screen,'settings');
});

test('only the latest failed write is recovered and a stale save never replaces a later success',t=>{
  const h=game(t),a=h.app;
  const set=h.wx.setStorageSync;
  h.context.console={...console,warn:()=>{}};
  h.wx.setStorageSync=()=>{throw Error('storage full');};
  a.P.write('test-save',1);a.P.write('test-save',2);a.P.write('test-other',1);
  h.frames(2);assert.ok(a.storageFailed);
  h.wx.setStorageSync=set;a.P.write('test-other',3);
  h.advance(11000);h.frames(2);
  assert.equal(a.storageFailed,false);
  assert.equal(a.P.read('test-save'),2);assert.equal(a.P.read('test-other'),3);
});

test('masters skin entry offers only the marks shop before selecting a locked hero',t=>{
  const h=game(t),a=h.app;
  h.YY.Profile.d.tournament.progress.marks=150;
  a.ui.openPrism();h.click('forge-action');
  assert.equal(a.screen,'team');assert.match(a.ui.activeDialog.body,/150 羽印/);
  assert.doesNotMatch(a.ui.activeDialog.body,/故事|剧情|返还/);
  a.ui.submitDialog();a.ui.closeCelebration?.();
  assert.equal(a.screen,'tournament');assert.equal(a.cupSeries,'masters');
  assert.equal(a.cupEntrant().hero,'xiaohong');
});
