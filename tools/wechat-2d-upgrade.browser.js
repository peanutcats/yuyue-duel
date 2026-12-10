async page=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:844,height:390});await page.reload();await page.waitForFunction(()=>!!window.YuyueGame?.ui);
 await page.evaluate(()=>{YuyueGame.startAttract();YY.Journey.data.lessons={};YY.Journey.data.unlocked={};YY.Journey.data.equipped=null;YY.Journey.data.tracked=null;YY.Profile.save();YuyueGame.show('menu');});
 const click=async id=>{const p=await page.evaluate(id=>{const a=YuyueGame,u=a.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing '+id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);};
 await page.screenshot({path:'output/playwright/wechat-2d-welcome.png'});await click('battle');await click('drills');await page.screenshot({path:'output/playwright/wechat-2d-academy.png'});
 await click('academy-start');await page.screenshot({path:'output/playwright/wechat-2d-coach.png'});
 // Real touch/pointer controls move and stop; no direct position/score edits.
 for(const [key,step] of [['right','right'],['left','left']]){
  await page.waitForFunction(s=>YuyueGame.practice.step===s && YuyueGame.practice.phase!=='feedback',step);
  const pt=await page.evaluate(id=>{const u=YuyueGame.ui,b=u.controls.find(b=>b.id===id);return [u.originX+b.x*u.scale,u.originY+b.y*u.scale];},key);
  await page.mouse.move(...pt);await page.mouse.down();await page.waitForFunction(()=>YuyueGame.practice.phase==='feedback');await page.mouse.up();
 }
 await page.waitForFunction(()=>YuyueGame.screen==='academyComplete');
 const passedMove=await page.evaluate(()=>!!YY.Journey.data.lessons.move);if(!passedMove)throw Error('Touch movement lesson did not finish');await page.screenshot({path:'output/playwright/wechat-2d-lesson-complete.png'});
 await click('academy-back');await click('academy-tab-heroes');await page.screenshot({path:'output/playwright/wechat-2d-workshops.png'});
 await page.evaluate(()=>{YuyueGame.startAttract();YuyueGame.openCollection('battle');});await page.screenshot({path:'output/playwright/wechat-2d-collection.png'});await click('badge-first-step');await click('collection-equip');await click('collection-group-rival');await click('badge-nightmare-win');await click('collection-track');
 await page.reload();await page.waitForFunction(()=>window.YuyueGame?.screen==='menu');const saved=await page.evaluate(()=>({lesson:!!YY.Journey.data.lessons.move,title:YY.AIChallenge.equipped()?.id,tracked:YY.Journey.data.tracked}));if(!saved.lesson||saved.title!=='journey-first-step'||saved.tracked!=='nightmare-win')throw Error(JSON.stringify(saved));
 await page.evaluate(()=>YuyueGame.show('ai'));await click('level-easy');await page.screenshot({path:'output/playwright/wechat-2d-levels.png'});await click('ai-start');const tier=await page.evaluate(()=>({tier:YuyueGame.ais[0].nativeTier.name,react:YuyueGame.ais[0].L.react}));if(tier.tier!=='简单')throw Error('Wrong AI tier');
 await page.evaluate(()=>{YuyueGame.quit();YuyueGame.openCollection('battle');});await page.setViewportSize({width:667,height:375});await page.waitForTimeout(250);await page.screenshot({path:'output/playwright/wechat-2d-collection-small.png'});
 if(errors.length)throw Error(errors.join('\n'));return{passed:true,saved,tier,errors};
}
