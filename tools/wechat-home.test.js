'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{loadGame}=require('./wechat-test-harness');
test('home leads with the tournament and places story and training in free battle',()=>{
  for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,u=a.ui;try{
      for(const mode of ['2d','3d'])for(const done of [false,true]){
        a.settings.courtMode=mode;h.YY.Journey.data.lessons=done?{move:1,serve:1,receive:1}:{};a.show('menu');
        const before=JSON.stringify(h.YY.Profile.d);h.texts.length=0;u.draw();const buttons=u.buttons;
        for(const id of ['tournament','battle','friend','armory','onboarding-open','settings','share-game','game-club','profile-card','cloud-account'])assert.ok(buttons.some(b=>b.id===id),id);
        assert.ok(!buttons.some(b=>['story','academy-entry','practice','home-more','team','journal','codex','help'].includes(b.id)));
        const feature=buttons.find(b=>b.id==='tournament');
        for(const other of buttons.filter(b=>['battle','friend','armory'].includes(b.id))){
          assert.ok(feature.y+feature.h<=other.y && feature.w*feature.h>other.w*other.h);
        }
        assert.ok(!h.texts.some(t=>t==='入门教学'||t==='开始学习'||t==='继续学习'));
        assert.equal(JSON.stringify(h.YY.Profile.d),before,'drawing never changes selection or save');
        h.click('tournament');h.click('back');assert.equal(a.screen,'menu');
        h.click('battle');assert.ok(!u.buttons.some(b=>b.id==='tournament'));
        h.click('story');assert.equal(a.screen,'story');
        h.click('story-journal');assert.equal(a.screen,'journal');h.click('back');assert.equal(a.screen,'story');
        h.click('story-codex');assert.equal(a.screen,'codex');h.click('back');assert.equal(a.screen,'story');
        h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
        h.click('settings');h.click('help');assert.equal(a.screen,'help');h.click('back');assert.equal(a.screen,'settings');h.click('back');assert.equal(a.screen,'menu');
        h.click('battle');h.click('drills');assert.equal(a.screen,'academy');assert.equal(a.academyBack,'battle');
        h.click('back');assert.equal(a.screen,'battle');h.click('practice');assert.equal(a.screen,'practice');
        h.click('back');h.click('back');assert.equal(a.screen,'menu');
      }
    }finally{a.destroy();}
  }
});
test('every hero has an authored fallback when its portrait is unavailable, including after memory pressure',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;try{
    const draw=Y.CharacterArt.drawFigure,seen=[];
    Y.CharacterArt.drawFigure=function(g,look,...args){seen.push(look.name);return draw(g,look,...args);};
    for(const c of Y.CHARS){Y.Profile.choose('char',c.id);a.ui.draw();assert.equal(a.ui.homeFigureState,'vector');assert.equal(seen.at(-1),Y.lookOf(c.id).name);}
    h.events.MemoryWarning();h.frames();assert.equal(a.ui.homeFigureState,'vector');assert.ok(a.ui.buttons.find(b=>b.id==='battle'));
  }finally{a.destroy();}
});

test('opening the game shows the announcement, remembers a reversible choice until Shanghai midnight and preserves onboarding', t => {
  const storage=new Map(), midnight=Date.parse('2026-12-08T00:00:00+08:00');
  const start=(extra={})=>{
    const h=loadGame({storage,showAnnouncement:true,timeOrigin:midnight-60000,...extra});
    t.after(()=>h.app.destroy());return h;
  };
  const first=start({firstVisit:true});
  assert.equal(first.app.screen,'announcement');assert.ok(!first.app.guideCue);
  assert.ok(!first.app.ui.buttons.some(b=>b.id==='battle'));
  first.click('back');assert.equal(first.app.guideCue,'welcome');
  const h=start();assert.equal(h.app.screen,'announcement');
  h.click('back');h.events.Show({});assert.equal(h.app.screen,'menu');
  h.events.Hide();h.events.Show({});assert.equal(h.app.screen,'announcement');
  h.click('mute-announcement');h.click('back');
  h.events.Hide();h.events.Show({});assert.equal(h.app.screen,'menu');
  const sameDay=start();assert.equal(sameDay.app.screen,'menu');
  sameDay.click('announcement');assert.equal(sameDay.app.announcementMuted(),true);
  sameDay.click('mute-announcement');sameDay.click('back');assert.equal(start().app.screen,'announcement');
  sameDay.click('announcement');sameDay.click('mute-announcement');sameDay.click('back');
  const tomorrow=start({timeOrigin:midnight});assert.equal(tomorrow.app.screen,'announcement');
  assert.equal(tomorrow.app.announcementMuted(),false);
  const invited=start({timeOrigin:midnight,wxOverrides:{getLaunchOptionsSync:()=>({query:{room:'QXRX'}})}});
  assert.equal(invited.app.screen,'lobby');
  h.app.show('matching');h.events.Hide();h.events.Show({});assert.equal(h.app.screen,'matching');
});

test('the group action opens the native long-press menu and falls back to saving the original QR', t => {
  const copies=[],previews=[],saves=[];
  const wxOverrides={env:{USER_DATA_PATH:'wxfile://usr'},getFileSystemManager:()=>({copyFileSync:(...args)=>copies.push(args)}),
    previewImage:opts=>previews.push(opts),saveImageToPhotosAlbum:opts=>saves.push(opts)};
  const h=loadGame({showAnnouncement:true,wxOverrides});t.after(()=>h.app.destroy());
  h.click('join-group');
  assert.equal(previews[0].showmenu,true);assert.equal(previews[0].current,previews[0].urls[0]);
  assert.deepEqual(copies[0],['assets/images/test-group-qr.png',previews[0].current]);
  previews[0].fail({errMsg:'previewImage:fail cancel'});assert.equal(h.app.screen,'announcement');
  h.click('join-group');previews[1].fail({errMsg:'previewImage:fail unsupported'});assert.equal(h.app.screen,'groupInvite');
  h.click('save-group-qr');assert.equal(saves[0].filePath,previews[0].current);
  saves[0].success();assert.match(h.app.ui.feedback.text,/群码已保存/);
  h.click('back');assert.equal(h.app.screen,'announcement');
  h.context.Date.now=()=>Date.parse('2026-12-12T00:00:00+08:00');h.app.ui.draw();
  assert.ok(!h.app.ui.buttons.some(b=>b.id==='join-group'));
});

test('the test group invite loads on demand, retries, enlarges and retires at its Shanghai expiry', t => {
  const images = [];
  const h = loadGame({ wxOverrides: { createImage() {
    const image = {};
    images.push(image);
    return image;
  } } });
  t.after(() => h.app.destroy());
  const groupImages = () => images.filter(image => image.src === 'assets/images/test-group-qr.png');
  const deadline = Date.parse('2026-12-12T00:00:00+08:00');
  h.context.Date.now = () => deadline - 1;
  assert.equal(groupImages().length, 0);
  h.click('announcement');
  assert.equal(h.app.screen, 'announcement');
  groupImages()[0].onerror();
  h.click('retry-group-qr');
  assert.equal(groupImages().length, 2);
  groupImages()[1].onload();
  h.click('expand-group-qr');
  assert.equal(h.app.screen, 'groupInvite');
  h.click('back');
  assert.equal(h.app.screen, 'announcement');
  assert.equal(groupImages().length, 2);
  h.context.Date.now = () => deadline;
  h.texts.length = 0;
  h.app.ui.draw();
  assert.ok(h.texts.includes('群二维码已到期'));
  assert.ok(!h.app.ui.buttons.some(b => b.id === 'expand-group-qr'));
  h.click('back');
  assert.equal(h.app.screen, 'menu');
});

test('iPhone landscape title uses fixed artwork and the story route previews locked pages and resumes a checkpoint',t=>{
  const h=loadGame({width:844,height:390,windowInfo:{safeArea:{left:0,top:59,right:390,bottom:810}}});
  t.after(()=>h.app.destroy());
  const a=h.app, u=a.ui, Y=h.YY, drawn=[], draw=a.R.ctx.drawImage;
  a.R.ctx.drawImage=function(asset,x,y,w,height){
    if(asset===u.homeWordmark)drawn.push({x,y,w,height});
    return draw.call(this,asset,x,y,w,height);
  };
  u.draw();
  const logo=drawn.at(-1), utility=u.buttons.find(b=>b.id==='onboarding-open');
  assert.equal(u.v.safeAreaSource,'rotated');
  assert.ok(logo.height*u.scale>=30);
  assert.ok(logo.x+logo.w<utility.x);
  h.click('battle');h.click('story');h.click('stage-0-2');
  assert.equal(a.storyStagePick,'0-2');
  assert.ok(u.buttons.find(b=>b.id==='story-stage-start').disabled);
  Y.Profile.setStars('0-1',1);
  Y.Profile.d.campaign.checkpoint={stage:'0-2',index:1,difficulty:'story',stars:[],ctx:{choices:{}}};
  h.click('story-stage-start');
  assert.equal(a.story.st.id,'0-2');
  assert.equal(a.story.i,1);
});
