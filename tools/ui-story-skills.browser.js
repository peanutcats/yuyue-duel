async(page)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:844,height:390});await page.goto('http://127.0.0.1:8769');await page.waitForFunction(()=>!!window.YuyueGame?.ui?.buttons.length);
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const click=async id=>{await settle();const p=await page.evaluate(id=>{const u=YuyueGame.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error('Missing '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale}},id);await page.mouse.click(p.x,p.y);await settle();};
 await click('story');await page.screenshot({path:'output/playwright/story-difficulty.png'});
 await click('story-difficulty-challenge');if(await page.evaluate(()=>YY.Profile.d.campaign.difficulty)!=='challenge')throw Error('Challenge not selected');
 await click('story-difficulty-story');await click('back');await click('team');
 await page.evaluate(()=>{YY.Profile.unlock('char','xingxing');YuyueGame.teamPeek='xingxing';YY.Profile.choose('char','xingxing');});await settle();await page.screenshot({path:'output/playwright/skill-icons-team.png'});
 await page.evaluate(()=>YuyueGame.ui.openKitPicker({char:'xingxing',kit:YY.skillSet('xingxing').act}));await settle();await page.screenshot({path:'output/playwright/skill-icons-picker.png'});await click('kit-close');await click('back');
 await click('battle');await click('practice');await click('train-start');await page.screenshot({path:'output/playwright/skill-icons-controls.png'});
 const high=await page.evaluate(()=>{
   const a=YuyueGame,R=a.R;a.startAI('easy');a.running=false;cancelAnimationFrame(a.raf);a.paused=false;a.screen=null;a.R.clearFx();const m=a.match;
   m.phase='rally';m.shuttle.live=true;m.shuttle.held=false;m.shuttle.speed=6;m.shuttle.vx=4;m.shuttle.vy=-1;m.shuttle.x=-1.6;
   R.cam={z:1,px:0,py:0,kick:0,fx:0,fy:0,serve:0};R.shake=0;R.shx=R.shy=0;
   m.shuttle.y=(R.gy-34)/R.sc;R.trail=Array.from({length:8},(_,i)=>({x:m.shuttle.x-.06*(7-i),y:m.shuttle.y+.04*(7-i),v:6}));a.render(0);a.ui.draw();
   return {ball:R.screenPoint(m.shuttle.x,m.shuttle.y),hud:R.scoreboardBounds()};
 });await page.screenshot({path:'output/playwright/high-clear-hud.png'});
 await page.evaluate(()=>{const a=YuyueGame;a.match.shuttle.y=12;a.render(0);a.ui.draw()});await page.screenshot({path:'output/playwright/high-clear-offscreen.png'});
 await page.setViewportSize({width:667,height:375});await page.goto('http://127.0.0.1:8769/?safe=1');await settle();await click('story');await page.screenshot({path:'output/playwright/story-difficulty-compact.png'});
 if(errors.length)throw Error(errors.join('\n'));return {passed:true,errors,high};
}
