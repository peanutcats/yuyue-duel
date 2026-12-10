async page => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766');await page.waitForFunction(()=>window.GameGlobal?.YuyueGame?.ui);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const click=async id=>{await frame();const p=await page.evaluate(id=>{const u=GameGlobal.YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);await frame();};
  await page.setViewportSize({width:844,height:390});await frame();
  await page.evaluate(()=>GameGlobal.YuyueGame.show('team'));
  const ids=await page.evaluate(()=>GameGlobal.YY.CHARS.map(c=>c.id));
  for(const id of ids){await click('char-'+id);await page.screenshot({path:'output/playwright/gallery-'+id+'.png'});}
  await click('char-xingxing');await click('kit-info-yueliang');await page.screenshot({path:'output/playwright/gallery-skill.png'});await click('skill-info-close');
  await click('tab-gear');await page.screenshot({path:'output/playwright/gallery-equipment.png'});await click('skill-info-close');
  await click('tab-stats');await page.screenshot({path:'output/playwright/gallery-stats.png'});await click('skill-info-close');
  for(const [width,height]of[[667,375],[932,430],[1024,768]]){await page.setViewportSize({width,height});await frame();await page.screenshot({path:'output/playwright/gallery-'+width+'.png'});}
  if(errors.length)throw Error(errors.join('\n'));
  return {characters:ids.length,screenshots:26,errors};
}
