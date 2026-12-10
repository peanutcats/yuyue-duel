async page => {
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/\/characters-\d\/[^/]+\/portrait\.png$/.test(r.url()))requests.push(r.url());});
  await page.route('**/characters-*/**/portrait.png',async route=>{
    await new Promise(resolve=>setTimeout(resolve,450));
    await route.continue();
  });
  await page.setViewportSize({width:844,height:390});
  await page.goto('http://127.0.0.1:8799/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.GameGlobal?.YuyueGame?.ui);
  const cold=await page.evaluate(()=>{
    const a=GameGlobal.YuyueGame,Y=GameGlobal.YY,u=a.ui;
    window.__portraitFrames=[];
    const original=u.galleryFigure;
    u.galleryFigure=function(...args){
      original.apply(this,args);
      window.__portraitFrames.push({selected:a.teamPeek,id:this.galleryFigureBounds.id,...this.galleryFigureBounds.pose});
    };
    a.show('team');a.teamPeek='zhuzhu';u.draw();
    const first={...u.galleryFigureBounds.pose};
    // Use the same roster button callbacks as touch selection, including
    // a rapid switch before either character's delayed PNG has decoded.
    u.buttons.find(b=>b.id==='char-tianchu').onClick();u.draw();
    return{first,second:{...u.galleryFigureBounds.pose}};
  });
  if(!cold.first.loading||!cold.second.loading)throw Error('Cold-load case was not exercised');
  if(cold.first.authored||cold.second.authored)throw Error('Old vector art flashed');
  await page.screenshot({path:'output/playwright/portrait-loading-cold.png'});
  const visits=await page.evaluate(async()=>{
    const a=GameGlobal.YuyueGame,Y=GameGlobal.YY,u=a.ui,results=[];
    for(const c of Y.CHARS){
      u.draw();u.buttons.find(b=>b.id==='char-'+c.id).onClick();
      await Y.CharacterSprites.load(c.id,['portrait']);
      u.draw();
      results.push({id:c.id,...u.galleryFigureBounds.pose,cached:Y.CharacterSprites.stats().byKind.portrait});
    }
    return results;
  });
  if(visits.some(v=>v.loading||!v.painted||v.cached>8))throw Error('A loaded character did not display or exceeded the portrait budget');
  const before=requests.length;
  const revisits=await page.evaluate(()=>{
    const a=GameGlobal.YuyueGame,Y=GameGlobal.YY,u=a.ui;
    return Y.CHARS.slice(-8).reverse().map(c=>{
      u.draw();u.buttons.find(b=>b.id==='char-'+c.id).onClick();u.draw();
      return u.galleryFigureBounds.pose;
    });
  });
  if(revisits.some(v=>v.loading||!v.painted))throw Error('A recent portrait did not display immediately');
  if(requests.length!==before)throw Error('Revisiting a character reloaded its portrait');
  const frames=await page.evaluate(()=>window.__portraitFrames);
  if(frames.some(f=>f.authored||f.selected!==f.id))throw Error('Wrong or legacy character displayed');
  await page.screenshot({path:'output/playwright/portrait-loading-warm.png'});
  await page.setViewportSize({width:667,height:375});
  await page.screenshot({path:'output/playwright/portrait-loading-667.png'});
  await page.unroute('**/characters-*/**/portrait.png');
  if(errors.length)throw Error(errors.join('\n'));
  return{coldLoadingVerified:true,loadedSelections:visits.length,immediateRevisits:revisits.length,portraitRequests:before,repeatRequests:requests.length-before,legacyFrames:0,errors};
}
