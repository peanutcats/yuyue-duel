async page=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:844,height:390});await page.goto('http://127.0.0.1:8766');await page.waitForFunction(()=>window.GameGlobal?.YuyueGame);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const snap=async name=>{await frame();await page.screenshot({path:'output/playwright/vivid-'+name+'.png'});};
  for(const screen of ['menu','team','settings','practice','account','friend']){await page.evaluate(s=>GameGlobal.YuyueGame.show(s),screen);await snap(screen);}
  await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.show('ai');a.ui.openMatchSettings('ai');});await snap('formats');
  for(const mode of ['2d','3d'])for(const venue of ['arena','sunset','neon','bamboo','harbor','aurora']){
    await page.evaluate(({mode,venue})=>{const a=GameGlobal.YuyueGame;a.quit();a.settings.courtMode=mode;a.settings.venue=venue;a.startQuick();a.R.banner=null;a.match.players[0].energy=100;},{mode,venue});
    await snap(mode+'-'+venue);
  }
  for(const [width,height] of [[667,375],[1024,768]]){
    await page.setViewportSize({width,height});await frame();
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.quit();a.settings.courtMode='2d';a.settings.venue='neon';a.startQuick();a.R.banner=null;a.match.players[0].energy=100;});await snap(width+'-controls');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.quit();a.show('ai');a.ui.openMatchSettings('ai');});await snap(width+'-formats');
  }
  if(errors.length)throw Error(errors.join('\n'));return {errors,screenshots:23};
}
