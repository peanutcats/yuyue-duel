'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {loadGame}=require('./wechat-test-harness'),{Accounts}=require('../server/accounts'),{SQLiteStore}=require('../server/account-store');
const settle=()=>new Promise(r=>setImmediate(r));
test('native login starts on tap, edits nicknames and restores returning players without exposing session keys',async t=>{
  const a=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'PRIVATE_WECHAT',key:'PRIVATE_KEY'})});t.after(()=>a.close());let button,loginCount=0,keyboard,input,done;
  const h=loadGame({storage:new Map([['yuyue.cloud.signedOut','true']]),wxOverrides:{
    login(o){loginCount++;o.success({code:'native-code'});},
    getSetting(o){o.success({authSetting:{}});},
    showKeyboard(o){keyboard=o;},onKeyboardInput(fn){input=fn;},offKeyboardInput(){input=null;},
    onKeyboardComplete(fn){done=fn;},offKeyboardComplete(){done=null;},
    createUserInfoButton(options){button={options,destroyed:false,destroy(){this.destroyed=true;},onTap(fn){this.tap=fn;}};return button;},
    cloud:{init:()=>Promise.resolve(),async callContainer(o){try{
      let result;if(o.path.endsWith('/login'))result=await a.login(o.data.code);else{const session=await a.authenticate(o.header.Authorization.replace('Bearer ',''));
        if(o.path.endsWith('/save')){const data=await a.store.read(session.openid);result=o.method==='PUT'?await a.write(session,o.data):{user:session.user,save:data.save,revision:data.revision,updatedAt:data.updatedAt};}
        else if(o.path.endsWith('/userinfo')){const info=a.verifyInfo(session,o.data);result={user:await a.store.update(session.openid,record=>{record.user.avatarUrl=info.avatarUrl;if(!record.nicknameCustom)record.user.nickname=info.nickname;return {...record.user};})};}
        else if(o.path.endsWith('/profile'))result=await a.updateProfile(session,o.data);
      }return {statusCode:200,data:result};
    }catch(e){return {statusCode:e.status||503,data:{code:e.code,message:e.message,current:e.current}};}}},
  }});t.after(()=>h.app.destroy());
  for(let n=0;n<3;n++)await settle();const c=h.app.account;assert.equal(loginCount,0);h.events.Show({query:{}});await settle();assert.equal(loginCount,0);
  h.click('cloud-account');assert.equal(h.app.screen,'account');assert.ok(h.app.ui.buttons.some(b=>b.id==='account-login'));h.click('account-login');
  for(let n=0;n<10;n++)await settle();assert.equal(c.status,'synced');assert.equal(loginCount,1);assert.equal(c.revision,1);
  h.app.ui.g.measureText=text=>({width:[...String(text)].reduce((n,c)=>n+(/[\x00-\xff]/.test(c)?5:11),0)});h.app.ui.draw();assert.ok(h.texts.includes('ID '+c.user.id));assert.ok(button);assert.equal(button.options.withCredentials,true);assert.equal(button.destroyed,false);
  button.tap({errMsg:'deny'});assert.equal(c.user.nickname.includes('羽友'),true);
  const rawData=JSON.stringify({nickName:'小夏',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/avatar/132'}),signature=crypto.createHash('sha1').update(rawData+'PRIVATE_KEY').digest('hex');button.tap({userInfo:{nickName:'小夏'},rawData,signature});await settle();await settle();assert.equal(c.user.nickname,'小夏');
  h.click('account-nickname');assert.equal(keyboard.defaultValue,'小夏');assert.ok(button.destroyed);
  input({value:'   '});h.click('dialog-submit');assert.match(h.app.ui.activeDialog.error,/昵称/);
  done({value:'新的昵称'});assert.equal(input,null);assert.equal(c.user.nickname,'小夏');h.click('dialog-submit');
  for(let n=0;n<4;n++)await settle();assert.equal(c.user.nickname,'新的昵称');assert.equal(h.app.ui.activeDialog,null);
  h.click('account-nickname');input({value:'不保存'});h.click('dialog-cancel');await settle();assert.equal(input,null);assert.equal(c.user.nickname,'新的昵称');
  await c.updateUserInfo({rawData,signature});assert.equal(c.user.nickname,'新的昵称');assert.equal((await a.login('again')).user.nickname,'新的昵称');
  assert.ok(!JSON.stringify(h.storage.get('yuyue.cloud.cache.'+c.user.id)).includes('PRIVATE_KEY'));h.app.show('settings');assert.ok(button.destroyed);
  h.app.show('account');h.app.ui.draw();const rotatedButton=button;h.resize(390,844);assert.ok(rotatedButton.destroyed);h.resize(844,390);
  h.YY.Profile.setStars('1-1',3);h.app.settings.sound=false;h.app.saveSettings();await c.flush();assert.equal((await a.store.read('PRIVATE_WECHAT')).save.profile.stages['1-1'],3);assert.equal((await a.store.read('PRIVATE_WECHAT')).save.settings.sound,false);
  const {login,cloud,getSetting,createUserInfoButton}=h.wx;
  const returning=loadGame({storage:h.storage,wxOverrides:{login,cloud,getSetting,createUserInfoButton}});t.after(()=>returning.app.destroy());
  for(let n=0;n<10;n++)await settle();
  assert.equal(loginCount,1);assert.equal(returning.app.account.cachedUser.nickname,'新的昵称');
  assert.equal(returning.app.account.status,'offline');assert.ok(!returning.app.account.token);
  returning.click('cloud-account');returning.click('account-login');
  await settle();assert.equal(loginCount,2);assert.equal(returning.app.account.status,'synced');
});
test('native login UI stays concise and keeps conflict recovery separate from normal profile browsing',()=>{
  const h=loadGame();try{
    const a=h.app,c=a.account;h.click('cloud-account');assert.equal(a.screen,'account');assert.equal(c.status,'unavailable');h.texts.length=0;a.ui.draw();assert.ok(a.ui.buttons.find(b=>b.id==='account-login').disabled);
    assert.ok(!h.texts.some(text=>/云存档|存档版本|关联浏览器|设备缓存|已同步/.test(text)));assert.ok(!a.ui.buttons.some(b=>['account-sync','account-history','account-link'].includes(b.id)));
    c.user={id:'YY1234567890ABCDEF',nickname:'羽友',avatarUrl:''};c.conflict={revision:2,user:c.user,save:h.YY.CloudSave.clean(null)};c.status='conflict';a.ui.draw();assert.ok(a.ui.buttons.some(b=>b.id==='account-progress'));assert.ok(!a.ui.buttons.some(b=>b.id==='save-local'||b.id==='save-cloud'));h.click('account-progress');
  }finally{h.app.destroy();}
});
test('both court scoreboards render public nickname and ID for both viewing directions with avatar fallback',()=>{
  const h=loadGame();h.app.R.ctx.measureText=text=>({width:[...String(text)].reduce((n,c)=>n+(/[\x00-\xff]/.test(c)?5:11),0)});try{
    for(const courtMode of ['2d','3d'])for(const mirror of [false,true]){
      const m=h.YY.createMatch({courtMode,names:['角色一','角色二']});m.identities=[{id:'YY0000000000000001',nickname:'小夏',avatarUrl:''},{id:'YY0000000000000002',nickname:'小冬',avatarUrl:''}];
      h.app.R.mirror=mirror;const from=h.texts.length;h.app.R.draw(m,{labels:mirror?[null,'你']:['你',null]},0);const texts=h.texts.slice(from);
      for(const user of m.identities){assert.ok(texts.includes(user.nickname),courtMode+' '+mirror);assert.ok(texts.includes('ID '+user.id),courtMode+' '+mirror);}
    }
  }finally{h.app.destroy();}
});

test('friend lobby keeps both selected characters visible beside independent player identities for either seat',()=>{
  const h=loadGame();try{
    const {app:a,YY:Y}=h,portraits=[],avatars=[],drawPortrait=a.ui.roundPortrait;
    a.ui.roundPortrait=function(id,...args){portraits.push(id);return drawPortrait.call(this,id,...args);};
    a.ui.playerAvatar=user=>avatars.push(user?.id);
    a.net.status='connected';a.net.code='ABCD';a.net.features=['gear-v1','court3d-v1'];a.net.reconnectRemaining=()=>null;
    a.roomState={phase:'lobby',revision:1,venue:'neon',wins:[0,0],rules:{skills:true,target:7,courtMode:'2d'},players:[
      {char:'ranran',connected:true,identity:{id:'YY0000000000000001',nickname:'玩家甲'}},
      {char:'miaomiao',connected:true,identity:{id:'YY0000000000000002',nickname:'玩家乙'}},
    ]};
    for(const seat of [0,1])for(const skills of [true,false]){
      a.net.player=seat;a.roomState.rules.skills=skills;a.show('lobby');h.texts.length=0;portraits.length=0;avatars.length=0;a.ui.draw();
      assert.deepEqual(portraits,seat?['miaomiao','ranran']:['ranran','miaomiao']);
      assert.deepEqual(avatars,seat?['YY0000000000000002','YY0000000000000001']:['YY0000000000000001','YY0000000000000002']);
      for(const p of a.roomState.players){assert.ok(h.texts.includes(p.identity.nickname));assert.ok(h.texts.includes(Y.charName(p.char)));}
      const rules=a.ui.buttons.find(b=>b.id==='room-rules');assert.equal(rules.disabled,seat===1);assert.ok(rules.w<a.ui.W*.25);
      const modes=a.ui.buttons.filter(b=>b.id.startsWith('court-mode-'));assert.ok(modes.every(b=>b.y>250),'mode controls stay out of the room header');
    }
  }finally{h.app.destroy();}
});

function progressFixture(t,dimensions={}){
  let modalCalls=0,writes=0,opened=0,failWrite=false;
  const h=loadGame({...dimensions,wxOverrides:{showModal(o){modalCalls++;if([...o.confirmText||''].length>4){o.fail?.({errMsg:'showModal:fail confirmText length should not exceed 4'});return;}throw Error('progress resolution must not depend on native modals');}}});t.after(()=>h.app.destroy());
  const a=h.app,c=a.account,Y=h.YY;c.enabled=true;c.token='test-session';c.user={id:'YY1234567890ABCDEF',nickname:'羽友',avatarUrl:''};c.revision=1;c.dirty=true;
  Y.Profile.d.stages['1-1']=3;let remote={user:c.user,revision:2,updatedAt:'2026-11-17T10:00:00.000Z',save:Y.CloudSave.clean(null)};remote.save.profile.stages['1-1']=1;remote.save.profile.stages['1-2']=2;c.setConflict(remote);
  c.request=async(path,method='GET',data)=>{
    assert.equal(path,'/api/account/save');
    if(method==='PUT'){writes++;if(failWrite)throw Error('网络暂不可用，请重试');remote={...remote,save:data.save,revision:remote.revision+1};}
    return remote;
  };
  a.net.getSession=async()=>{const token=await c.authToken();if(a.net.request&&['create','join'].includes(a.net.request.t))Object.assign(a.net.request,{char:a.myChar(),kit:Y.Profile.kit(a.myChar()),gear:Y.Profile.gear(a.myChar())});return token;};
  a.net.open=function(){opened++;this.status='connected';this.features=['ready-room-v1','court3d-stick-v2'];this.resolve?.('ABCD');this.resolve=this.reject=null;};
  return {...h,a,c,remote,get modalCalls(){return modalCalls;},get writes(){return writes;},get opened(){return opened;},failWrites(value){failWrite=value;}};
}
for(const [width,height,safe]of [[667,375,true],[844,390,true],[1024,768,false]])test(`progress choice opens through real canvas touch without a native dialog at ${width} × ${height}`,t=>{
 const h=progressFixture(t,{width,height,safe}),{a,c}=h;a.show('account');const before=JSON.stringify(c.capture()),remote=JSON.stringify(c.conflict);
 h.click('account-progress');assert.ok(a.ui.progressChoice);assert.equal(h.modalCalls,0);assert.equal(a.ui.progressChoice.selected,null);assert.ok(a.ui.buttons.find(b=>b.id==='progress-confirm').disabled);
 for(const id of ['progress-local','progress-cloud','progress-confirm','progress-cancel']){const b=a.ui.buttons.find(b=>b.id===id);assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W&&b.y+b.h<=a.ui.H,id);}
 h.click('progress-cloud');assert.equal(a.ui.progressChoice.selected,'cloud');assert.equal(JSON.stringify(c.capture()),before);assert.equal(JSON.stringify(c.conflict),remote);
 h.click('progress-cancel');assert.equal(a.ui.progressChoice,null);assert.ok(c.conflict);assert.equal(h.writes,0);assert.equal(JSON.stringify(c.capture()),before);
});
for(const operation of ['create','join','queue'])for(const selection of ['local','cloud'])test(`${operation} automatically opens progress choice and resumes only after explicit ${selection} confirmation`,async t=>{
 const h=progressFixture(t),{a,c}=h;
 if(operation==='create')await a.hostOnline();else if(operation==='join')await a.joinOnline('ABCD');else await a.startMatchmaking();
 assert.equal(a.screen,'account');assert.ok(a.ui.progressChoice);assert.equal(h.opened,0);assert.ok(c.token,'login remains valid');
 h.click('progress-'+selection);assert.equal(h.opened,0);h.click('progress-confirm');for(let i=0;i<10;i++)await settle();
 assert.equal(c.conflict,null);assert.equal(c.status,'synced');assert.equal(h.opened,1);assert.equal(a.screen,operation==='queue'?'matching':'lobby');assert.equal(c.capture().profile.stages['1-1'],selection==='local'?3:1);assert.equal(h.modalCalls,0);
 const branch=JSON.parse(h.storage.get('yuyue.cloud.branch.'+c.user.id));assert.equal(branch.save.profile.stages['1-1'],3,'previous local save is backed up');
});
test('progress confirmation handles upload failure visibly, retains both choices, and retries once',async t=>{
 const h=progressFixture(t),{a,c}=h;await a.hostOnline();h.failWrites(true);h.click('progress-local');h.click('progress-confirm');for(let i=0;i<5;i++)await settle();
 assert.ok(c.conflict);assert.equal(c.capture().profile.stages['1-1'],3);assert.equal(c.conflict.save.profile.stages['1-1'],1);assert.match(a.ui.progressChoice.error,/网络/);assert.equal(a.ui.progressChoice.busy,false);assert.equal(h.opened,0);
 h.failWrites(false);h.click('progress-confirm');for(let i=0;i<10;i++)await settle();assert.equal(h.opened,1);assert.equal(c.conflict,null);
});
test('progress confirmation cannot double-submit or resume a cancelled room attempt',async t=>{
 const h=progressFixture(t),{a,c}=h;await a.hostOnline();h.click('progress-local');const request=c.request;let release;c.request=async(...args)=>{if(args[1]==='PUT')await new Promise(r=>release=r);return request(...args);};
 const first=a.ui.confirmProgressChoice();await a.ui.confirmProgressChoice();assert.equal(a.ui.progressChoice.busy,true);a.show('friend');release();await first;assert.equal(h.writes,1);assert.equal(h.opened,0);assert.equal(a.screen,'friend');
});
test('a refreshed conflict requires reviewing the new cloud progress before any write',async t=>{
 const h=progressFixture(t),{a,c}=h;await a.hostOnline();h.click('progress-cloud');c.setConflict({...c.conflict,revision:3});await a.ui.confirmProgressChoice();assert.equal(a.ui.progressChoice.selected,null);assert.match(a.ui.progressChoice.error,/重新查看/);assert.equal(h.writes,0);assert.equal(h.opened,0);
});

test('one-tap WeChat login binds WeChat nickname and avatar by default without overriding custom nicknames',async t=>{
  const a=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'WX_AUTO_NICK',key:'SESSION_AUTO_KEY'})});t.after(()=>a.close());
  let button,authorized=false;
  const wxProfile={nickName:'微信球友小飞',avatarUrl:'https://thirdwx.qlogo.cn/mmopen/auto/132'};
  const rawData=JSON.stringify(wxProfile),signature=crypto.createHash('sha1').update(rawData+'SESSION_AUTO_KEY').digest('hex');
  const h=loadGame({storage:new Map([['yuyue.cloud.signedOut','true']]),wxOverrides:{
    login(o){o.success({code:'auto-code'});},
    getSetting(o){o.success({authSetting:authorized?{'scope.userInfo':true}:{}});},
    getUserInfo(o){o.success({userInfo:wxProfile,rawData,signature});},
    createUserInfoButton(options){button={options,destroyed:false,destroy(){this.destroyed=true;},onTap(fn){this.tap=fn;}};return button;},
    cloud:{init:()=>Promise.resolve(),async callContainer(o){try{
      let result;
      if(o.path.endsWith('/login'))result=await a.login(o.data.code);
      else{
        const session=await a.authenticate(o.header.Authorization.replace('Bearer ',''));
        if(o.path.endsWith('/save')){const data=await a.store.read(session.openid);result=o.method==='PUT'?await a.write(session,o.data):{user:session.user,save:data.save,revision:data.revision,updatedAt:data.updatedAt};}
        else if(o.path.endsWith('/userinfo')){const info=a.verifyInfo(session,o.data);result={user:await a.store.update(session.openid,r=>{if(info.avatarUrl)r.user.avatarUrl=info.avatarUrl;if(!r.nicknameCustom&&info.nickname)r.user.nickname=info.nickname;return {...r.user};})};}
        else if(o.path.endsWith('/profile'))result=await a.updateProfile(session,o.data);
      }
      return {statusCode:200,data:result};
    }catch(e){return {statusCode:e.status||503,data:{code:e.code,message:e.message,current:e.current}};}}},
  }});t.after(()=>h.app.destroy());
  h.click('cloud-account');assert.equal(h.app.screen,'account');assert.ok(button,'login overlay userInfoButton is mounted before login');
  authorized=true;
  button.tap({userInfo:wxProfile,rawData,signature});
  for(let n=0;n<12;n++)await settle();
  assert.equal(h.app.account.status,'synced');
  assert.equal(h.app.account.user.nickname,'微信球友小飞');
  assert.equal(h.app.account.user.avatarUrl,'https://thirdwx.qlogo.cn/mmopen/auto/132');
  // Custom nickname is preserved even after defaultOnly or WeChat profile refresh.
  await h.app.account.updateNickname('专属球名');
  assert.equal(h.app.account.user.nickname,'专属球名');
  await h.app.account.updateNickname('不应覆盖',{defaultOnly:true});
  assert.equal(h.app.account.user.nickname,'专属球名');
  await h.app.account.refreshUserInfo(true);
  assert.equal(h.app.account.user.nickname,'专属球名');
});

test('redesigned profile page renders all tabs and keeps controls in bounds on compact and wide screens',()=>{
  for(const [width,height]of [[667,375],[844,390]]){
    const h=loadGame({width,height,safe:true});
    try{
      const {app:a,YY:Y}=h;
      Y.Profile.recordBattle({char:'ranran',opponent:'对手甲',opponentChar:'dingding',mode:'ai',court:'2d',won:true,score:[7,3],at:1700000000000,seconds:45,target:7,venue:'bamboo',perfect:3,hits:12,longest:6});
      a.show('account');
      for(const tab of ['overview','history','characters','achievements']){
        h.click('profile-tabs-'+tab);h.frames();
        for(const b of a.ui.buttons)if(b.h>0)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+1&&b.y+b.h<=a.ui.H+1,`${width} ${tab}: ${b.id}`);
      }
      h.click('profile-tabs-overview');h.frames();
      h.click('account-cup-peek');assert.equal(a.screen,'cupCabinet');
    }finally{h.app.destroy();}
  }
});
