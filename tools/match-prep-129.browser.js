// Playwright CLI run-code acceptance. Use the isolated local preview; identities below are visual fixtures.
async page=>{
 const origin=new URL(page.url()).origin,browser=page.context().browser(),contexts=[],errors=[],results=[];
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const make=async (path,width=844,height=390)=>{const c=await browser.newContext({viewport:{width,height},hasTouch:true});contexts.push(c);await c.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false});Object.defineProperty(document,'visibilityState',{get:()=> 'visible'});});const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+path);return p;};
 const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const tap=async(p,id)=>{await frame(p);const q=await p.evaluate(id=>{const a=YuyueGame,u=a.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Unavailable '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await p.touchscreen.tap(q.x,q.y);await frame(p);};
 const shot=(p,name)=>p.screenshot({path:`output/playwright/match-129-${name}.png`,animations:'disabled'});
 const fixture=async p=>p.evaluate(()=>{
  const a=YuyueGame,Y=YY;Y.Audio.enabled=false;a.settings.music=false;a.settings.target=7;a.settings.skills=true;
  const ids=[{id:'YY1290A1B2C3D4E5F6',nickname:'林间的风',avatarUrl:''},{id:'YY1290F6E5D4C3B2A1',nickname:'晚风来信',avatarUrl:''}];
  const onMessage=a.net.onMessage;a.net.onMessage=d=>{if(d.t==='room')d.players.forEach((p,i)=>p.identity=ids[i]);onMessage(d);};
  const onStart=a.net.onStart;a.net.onStart=d=>{d.identities=ids;onStart(d);};
 });
 try{
  const a=await make('/?online=1&safe=1'),b=await make('/?online=1&safe=1');
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>!!window.YuyueGame?.net)));
  for(const p of[a,b])await fixture(p);
  await a.evaluate(()=>YuyueGame.show('matchmaking'));await shot(a,'rules');await tap(a,'match-start');await a.waitForFunction(()=>!!YuyueGame.net.queueToken);await shot(a,'queue');
  await b.evaluate(()=>YuyueGame.startMatchmaking());
  for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.roomState?.kind==='matchmaking'&&!YuyueGame.roomConfigPending);
  await shot(a,'prepare');await tap(a,'room-character');await tap(a,'roster-filter-强攻');await shot(a,'character-picker');await tap(a,'roster-mage');await tap(a,'roster-confirm');await a.waitForFunction(()=>YuyueGame.roomState.players[YuyueGame.net.player].char==='mage'&&!YuyueGame.roomConfigPending);
  await tap(a,'room-kit');await shot(a,'skill-picker');await tap(a,'kit-close');await a.waitForFunction(()=>!YuyueGame.roomConfigPending);
  await tap(a,'room-gear');await tap(a,'gcat-racket');await shot(a,'armory');await a.waitForTimeout(300);check(await a.evaluate(()=>YuyueGame.ui.picker.tab==='racket'),'server update must preserve armory');await tap(a,'kit-close');await a.waitForFunction(()=>!YuyueGame.roomConfigPending);
  await tap(a,'match-accept');await a.waitForFunction(()=>YuyueGame.roomState.players[YuyueGame.net.player].ready);await tap(a,'match-accept');await a.waitForFunction(()=>!YuyueGame.roomState.players[YuyueGame.net.player].ready);
  await tap(a,'match-accept');await tap(b,'match-accept');for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.mode==='online');
  await a.waitForTimeout(1400);await shot(a,'hud-2d');
  await a.evaluate(()=>YuyueGame.net.disconnected('验收断线恢复'));await a.waitForFunction(()=>YuyueGame.net.status==='connected'&&!YuyueGame.net.awaitingWelcome);await b.evaluate(()=>YuyueGame.quit());await a.waitForFunction(()=>YuyueGame.screen==='result');
  const record=await a.evaluate(()=>YY.Profile.d.battles.history[0]);check(record.opponentId==='YY1290F6E5D4C3B2A1','opponent identity recorded');check(record.startedAt>0&&record.endedAt>=record.startedAt,'timestamps recorded');results.push({native2d:true,reconnect:true,record});
  await a.evaluate(()=>{YuyueGame.show('account');YuyueGame.ui.accountTab='history';});await frame(a);await shot(a,'history');await tap(a,'battle-0');await shot(a,'detail');await tap(a,'back');
  // Run another real paired game to inspect the 3D HUD with both player identities.
  for(const p of[a,b])await p.evaluate(()=>{const a=YuyueGame;a.settings.courtMode='3d';return a.startMatchmaking();});
  for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.roomState?.kind==='matchmaking'&&!YuyueGame.roomConfigPending);
  await tap(a,'match-accept');await tap(b,'match-accept');for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.mode==='online');
  await a.waitForTimeout(1400);await shot(a,'hud-3d');results.push({native3d:true});
  // Exercise both native profile and scoreboard at the smallest supported landscape size.
  await a.setViewportSize({width:667,height:375});await a.waitForTimeout(150);await shot(a,'hud-667');await a.evaluate(()=>{YuyueGame.show('account');YuyueGame.ui.accountTab='history';});await frame(a);await shot(a,'history-667');
  for(const p of[a,b])await p.evaluate(()=>YuyueGame.quit());
  const web=await make('/web',667,375),wx=await make('/?online=1',844,390);
  for(const p of[web,wx]){await p.waitForFunction(()=>!!window.YuyueGame?.net);await fixture(p);}
  await web.evaluate(()=>{YuyueGame.settings.courtMode='2d';YuyueGame.show('matchmaking');});
  await shot(web,'web-rules');await tap(web,'match-start');
  await web.waitForFunction(()=>!!YuyueGame.net.queueToken);
  await wx.evaluate(()=>YuyueGame.startMatchmaking());
  await web.waitForFunction(()=>YuyueGame.roomState?.kind==='matchmaking'&&!YuyueGame.roomConfigPending);
  await shot(web,'web-prepare');
  check(await web.evaluate(()=>{const u=YuyueGame.ui;return u.buttons.filter(b=>b.h>0&&(b.id.startsWith('match-')||b.id.startsWith('room-'))).every(b=>{const r=u.screenRect(b);return r.y>=0&&r.y+r.h<=innerHeight;});}),'web prepare actions fit');
  await tap(web,'room-gear');await frame(web);check(await web.evaluate(()=>!!YuyueGame.ui.picker),'web gear picker stays open');
  await tap(web,'kit-close');await web.waitForFunction(()=>!YuyueGame.roomConfigPending);
  await tap(web,'match-accept');await tap(wx,'match-accept');
  for(const p of[web,wx])await p.waitForFunction(()=>YuyueGame.mode==='online');
  results.push({crossPlatform:true,webPrepare:true});
  await web.evaluate(()=>YuyueGame.quit());await wx.waitForFunction(()=>YuyueGame.screen==='result');
  check(!errors.length,errors.join('\n'));return {passed:true,results,errors};
 }finally{for(const c of contexts)await c.close();}
}
