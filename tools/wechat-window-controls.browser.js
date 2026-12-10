// Playwright CLI run-code: simulate the native companion button visible in the reported phone screenshot.
async page=>{
 const errors=[],sizes=[[811,374],[667,375],[932,430],[1024,768]],result=[];
 page.on('pageerror',e=>errors.push(e.message));
 const origin=new URL(page.url()).origin;
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const tap=async id=>{
  await frame();const q=await page.evaluate(id=>{const u=YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error('Unavailable '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);
  await page.mouse.click(q.x,q.y);await frame();
 };
 const safe=()=>page.evaluate(()=>{
  const u=YuyueGame.ui,n=YY.platform.viewport().nativeMenu;
  const bad=u.buttons.filter(b=>b.h>0&&!b.disabled&&b.id!=='modal-block').filter(b=>{const x=u.originX+b.x*u.scale,y=u.originY+b.y*u.scale;return x+b.w*u.scale>n.left&&x<n.right&&y+b.h*u.scale>n.top&&y<n.bottom;}).map(b=>b.id);
  if(bad.length)throw Error('Native overlap: '+bad.join(', '));
 });
 for(const [width,height]of sizes){
  await page.setViewportSize({width,height});await page.goto(origin+'/?safe=1');await page.waitForFunction(()=>!!window.YuyueGame?.ui);
  await page.evaluate(()=>{
   YY.Audio.enabled=false;YuyueGame.settings.music=false;
   YuyueGame.endGuideCue();YuyueGame.show('menu');
   const c=document.createElement('div');c.id='native-companion';c.style='position:fixed;top:10px;right:102px;width:38px;height:34px;border-radius:13px;display:grid;place-items:center;background:#0d1728;border:1px solid #c5d1e359;color:white;z-index:99;pointer-events:auto';
   c.innerHTML='<svg viewBox="0 0 30 24" width="25" height="22" aria-label="原生按钮模拟"><path d="M8 5h14l5 13c-2 6-6-1-7-2H10c-1 1-5 8-7 2L8 5zM8 9v6M5 12h6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="21" cy="9" r="1.4" fill="currentColor"/><circle cx="24" cy="12" r="1.4" fill="currentColor"/></svg>';
   document.body.append(c);window.__exitCalls=0;wx.exitMiniProgram=o=>{__exitCalls++;o.success?.({errMsg:'exitMiniProgram:ok'});o.complete?.({errMsg:'exitMiniProgram:ok'});};
  });
  await frame();await safe();if(width===811)await page.screenshot({path:'output/playwright/close-1291-home.png'});
  await tap('share-game');if(!await page.evaluate(()=>window.__lastShare?.title && __lastShare.query==='' && !__exitCalls))throw Error('Home share did not open the game card');
  await tap('settings');await safe();if(width===811)await page.screenshot({path:'output/playwright/close-1291-settings.png'});
  await tap('exit-game');if(await page.evaluate(()=>__exitCalls)!==1)throw Error('Settings exit did not invoke native API');
  await page.evaluate(()=>{const a=YuyueGame;a.show('ai');a.ui.openKitPicker({char:'zhu',kit:YY.Profile.kit('zhu')});});await frame();await safe();
  if(width===811)await page.screenshot({path:'output/playwright/close-1291-kit.png'});
  await tap('pick-info-jiezou');await tap('skill-info-mode-3d');await safe();
  await page.screenshot({path:`output/playwright/close-1291-skill-${width}.png`});
  await tap('skill-info-close');if(!await page.evaluate(()=>!YuyueGame.ui.info&&!!YuyueGame.ui.picker))throw Error('Close must return to underlying picker');
  await tap('kit-close');if(!await page.evaluate(()=>!YuyueGame.ui.picker&&YuyueGame.screen==='ai'))throw Error('Picker close failed');
  result.push({width,height,close:true,exitCalls:await page.evaluate(()=>__exitCalls)});
 }
 if(errors.length)throw Error(errors.join('\n'));return {passed:true,result,errors};
}
