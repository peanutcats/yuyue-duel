async page=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:844,height:390});await page.reload();await page.waitForFunction(()=>window.YuyueGame?.achievementEntries);
  const click=async id=>{
    const p=await page.evaluate(id=>{const a=YuyueGame,u=a.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing '+id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);
    await page.mouse.click(p.x,p.y);
  };
  await page.evaluate(()=>{const a=YuyueGame;YY.Audio.enabled=false;YY.Journey.data.lessons={};a.show('menu');});
  await page.waitForTimeout(500);await page.screenshot({path:'output/playwright/wechat-navigation-home.png'});
  await click('tournament');await click('back');await click('battle');await click('drills');if(await page.evaluate(()=>YuyueGame.screen)!=='academy')throw Error('academy');
  await click('back');await click('story');if(await page.evaluate(()=>YuyueGame.screen)!=='story')throw Error('story');
  await click('back');if(await page.evaluate(()=>YuyueGame.screen)!=='battle')throw Error('story return');await click('back');
  await page.evaluate(()=>{
    const Y=YY;Y.Profile.d.battles={total:0,wins:0,characters:{},history:[]};
    const pairs=[['lingfeng','ranran'],['mage','sun'],['zhuzhu','dong'],['pupil','nan'],['canglan','xiaohong'],['bobo','houzi']];
    pairs.forEach(([char,opponentChar],i)=>Y.Profile.recordBattle({char,opponentChar,opponent:['小林同学','午后球友','晴天','球馆一号'][i%4],mode:'online',kind:'friend',court:i%2?'3d':'2d',won:i%3!==0,score:i%3===0?[4,7]:[7,3],at:1794834000000+i*90000,startedAt:1794833910000+i*90000,seconds:90,target:7,venue:'bamboo',hits:12,perfect:5,longest:8}));
  });
  await click('cloud-account');await click('profile-tabs-history');await page.waitForTimeout(350);await page.screenshot({path:'output/playwright/wechat-navigation-lineups.png'});
  await click('battle-1');await page.screenshot({path:'output/playwright/wechat-navigation-detail.png'});await click('back');
  await click('profile-tabs-characters');await click('character-history-mage');if(await page.evaluate(()=>YuyueGame.ui.accountHistoryChar)!=='mage')throw Error('character history');
  await click('profile-tabs-achievements');await click('account-track-first-win');await page.screenshot({path:'output/playwright/wechat-navigation-achievements.png'});
  await click('account-go-first-win');if(await page.evaluate(()=>YuyueGame.screen)!=='ai')throw Error('goal destination');await click('back');
  await page.evaluate(()=>{const a=YuyueGame;a.ui.accountTab='achievements';a.ui.scroll['profile-content']=1300;a.ui.draw();});
  await click('account-track-journey-first-step');await page.screenshot({path:'output/playwright/wechat-navigation-learning-goal.png'});
  await click('account-go-journey-first-step');const lesson=await page.evaluate(()=>({screen:YuyueGame.screen,id:YuyueGame.academyPick}));if(lesson.screen!=='academy'||lesson.id!=='move')throw Error('wrong lesson');
  await page.reload();await page.waitForFunction(()=>window.YuyueGame?.achievementGoal);const tracked=await page.evaluate(()=>YuyueGame.achievementGoal()?.id);if(tracked!=='journey-first-step')throw Error('tracking not restored');
  await page.evaluate(()=>{
    const a=YuyueGame,Y=YY;a.net.player=0;a.net.status='connected';a.net.features=['random-venue-v1','court3d-v1'];a.net.code='ABCD';
    a.net.send=p=>{if(p.t==='configure'){a.roomState.venueChoice=p.venue;a.roomState.rules.target=p.target;a.roomState.revision++;}return true;};
    a.roomState={phase:'lobby',revision:1,venue:'arena',venueChoice:'arena',rules:{target:7,courtMode:'2d',skills:true},players:[{char:'lingfeng',kit:Y.char('lingfeng').acts.slice(0,2),connected:true,ready:false},{char:'ranran',kit:Y.char('ranran').acts.slice(0,2),connected:true,ready:false}]};a.show('lobby');
  });
  await click('match-format');await click('map-random');await page.screenshot({path:'output/playwright/wechat-navigation-random-court.png'});await click('match-settings-confirm');
  const venue=await page.evaluate(()=>YuyueGame.roomState.venueChoice);if(venue!=='random')throw Error('venue choice');
  for(const [width,height]of[[667,375],[1024,768]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>YuyueGame.show('menu'));await page.waitForTimeout(220);await page.screenshot({path:'output/playwright/wechat-navigation-home-'+width+'.png'});
    const bounds=await page.evaluate(()=>{const u=YuyueGame.ui;u.draw();return u.buttons.filter(b=>!b.disabled&&b.w>0&&b.h>0).map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,W:u.W,H:u.H}));});
    for(const b of bounds)if(b.x<0||b.y<0||b.x+b.w>b.W+1||b.y+b.h>b.H+1)throw Error('offscreen '+b.id);
  }
  if(errors.length)throw Error(errors.join('\n'));
  return {passed:true,tracked,lesson,venue,errors};
}
