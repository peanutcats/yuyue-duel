// Playwright CLI --filename acceptance against a local preview, never production.
async page=>{
 const origin=new URL(page.url()).origin,errors=[],results=[];
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
   window.__musicMedia=[];const Original=window.Audio;
   window.Audio=new Proxy(Original,{construct(target,args){const a=new target(...args);window.__musicMedia.push(a);return a;}});
 });
 for(const web of [false,true]){
   await page.goto(origin+(web?'/web':'/'));
   await page.waitForFunction(()=>!!window.YuyueGame);
   await page.evaluate(()=>{YuyueGame.settings.music=true;YY.Audio.enabled=true;});
   const court=await page.locator('#game').boundingBox();
   await page.mouse.click(court.x+8,court.y+8);
   await page.waitForFunction(()=>window.__musicMedia.some(a=>/bgm-menu\.mp3/.test(a.src)&&!a.paused&&a.currentTime>0),{},{timeout:15000});
   // After checking the real gesture/startup path, drive the music bus directly.
   await page.evaluate(()=>{YuyueGame.updateSoundscape=dt=>YY.Audio.updateMusic(dt);});
   const ids=await page.evaluate(()=>Object.keys(YY.Soundtrack.TRACKS));
   for(const id of ids){
     await page.evaluate(id=>YY.Audio.musicScene(id),id);
     await page.waitForFunction(id=>window.__musicMedia.some(a=>a.src.endsWith('/bgm-'+id+'.mp3')&&!a.paused&&a.currentTime>0),id,{timeout:15000});
     await page.waitForTimeout(1100);
     const data=await page.evaluate(id=>{const a=window.__musicMedia.findLast(a=>a.src.endsWith('/bgm-'+id+'.mp3')&&!a.paused);return {duration:a.duration,time:a.currentTime,error:a.error?.message,active:window.__musicMedia.filter(a=>/bgm-.*\.mp3/.test(a.src)&&!a.paused).length};},id);
     check(!data.error&&data.duration>30&&data.active<=2,(web?'web ':'wx ')+id+JSON.stringify(data));
     results.push({platform:web?'web':'wechat-preview',id,...data});
   }
   await page.evaluate(()=>{YY.Audio.musicEnabled=false;});
   await page.waitForTimeout(100);
   check(await page.evaluate(()=>window.__musicMedia.filter(a=>/bgm-.*\.mp3/.test(a.src)&&!a.paused).length===0),'mute leaves music active');
   await page.evaluate(()=>YY.Audio.destroy());
 }
 check(!errors.length,errors.join('\n'));
 return {passed:true,tracks:results.length,results,errors};
}
