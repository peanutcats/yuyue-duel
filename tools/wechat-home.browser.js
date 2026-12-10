async page=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:844,height:390});await page.reload();await page.waitForFunction(()=>window.YuyueGame?.ui.homeFigure);
  const click=async id=>{
    const p=await page.evaluate(id=>{const a=YuyueGame,u=a.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error(id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);
    await page.mouse.click(p.x,p.y);
  };
  await page.evaluate(()=>{const a=YuyueGame;YY.Audio.enabled=false;YY.Profile.choose('char','sun');a.show('menu');});
  await page.waitForTimeout(700);await page.screenshot({path:'output/playwright/wechat-home-lobby.png'});
  const home=await page.evaluate(()=>YuyueGame.ui.buttons.map(b=>b.id));
  if(!home.includes('tournament')||home.some(id=>['story','academy-entry','practice','home-more'].includes(id)))throw Error('wrong home entries '+home);
  await click('tournament');await click('back');
  await click('battle');await click('practice');await click('back');await click('back');
  await click('battle');await click('drills');await page.screenshot({path:'output/playwright/wechat-home-academy.png'});await click('back');await page.screenshot({path:'output/playwright/wechat-home-battle.png'});
  await click('story');await click('story-journal');await click('back');await click('story-codex');await click('back');await click('back');
  if(await page.evaluate(()=>YuyueGame.screen)!=='battle')throw Error('story should return to free battle');
  await click('back');
  await click('friend');await click('back');await click('cloud-account');await click('back');
  await click('profile-card');await click('back');
  await click('settings');await click('help');await click('back');await click('back');
  for(const id of ['armory','settings']){
    await click(id);await click('back');
    if(await page.evaluate(()=>YuyueGame.screen)!=='menu')throw Error('wrong return '+id);
  }
  await page.route('**/characters-*/**/portrait.png',route=>route.abort());
  await page.evaluate(()=>{YY.CharacterSprites.clear();YY.Profile.choose('char','canglan');YuyueGame.show('menu');});
  await page.waitForTimeout(300);
  if(await page.evaluate(()=>YuyueGame.ui.homeFigureState)!=='vector')throw Error('missing vector fallback');
  await page.screenshot({path:'output/playwright/wechat-home-art-fallback.png'});
  await page.unroute('**/characters-*/**/portrait.png');
  await page.evaluate(()=>{YY.CharacterSprites.clear();YY.Profile.choose('char','sun');YuyueGame.show('menu');});
  for(const [width,height]of[[667,375],[1622,748],[1024,768]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(300);await page.screenshot({path:'output/playwright/wechat-home-'+width+'.png'});
    const layout=await page.evaluate(()=>{const u=YuyueGame.ui;u.draw();return{W:u.W,H:u.H,buttons:u.buttons.map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h}))};});
    for(const b of layout.buttons)if(b.x<0||b.y<0||b.x+b.w>layout.W+1||b.y+b.h>layout.H+1)throw Error('bounds '+b.id);
  }
  if(errors.length)throw Error(errors.join('\n'));
  return {passed:true,home,artFallback:true,errors};
}
