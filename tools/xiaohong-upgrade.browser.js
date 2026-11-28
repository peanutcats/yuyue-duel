// Playwright CLI run-code, against the local Web root.
async page=>{
 const errors=[],missing=[],checks=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(new URL(page.url()).origin))missing.push(r.url());});
 await page.route('**/*',r=>r.continue());await page.reload();await page.waitForFunction(()=>window.App?.screen==='menu');await page.setViewportSize({width:1100,height:720});
 await page.evaluate(()=>{YY.Profile.choose('char','xiaohong');App.show('team');});
 await page.locator('[data-web-skill=zipao]').click();await page.waitForTimeout(400);
 for(const mode of['2d','3d']){
  await page.locator('[data-web-skill-mode="'+mode+'"]').click();await page.locator('[data-web-stage="1"]').click();
  await page.screenshot({path:'output/playwright/xiaohong-guide-'+mode+'.png',animations:'disabled'});
  const state=await page.evaluate(mode=>{
   const a=App,Y=YY;a.startTraining({char:'xiaohong',skills:true,freeEnergy:false},{courtMode:mode,kit:['zipao','pingyi']});a.paused=true;a.ais=[];const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.x=-3;p.z=0;p.energy=100;
   m.useSkill(p,0);p.skillCd=0;m.useSkill(p,1);a.R.clearFx();a.pausedDrawn=false;a.R.capture(m);a.render(0);
   return {prepared:Y.skillPrepared(m,p,'zipao'),prism:m.entOf('geoPlane',0)?.n,energy:p.energy};
  },mode);
  if(!state.prepared||state.prism!==1||state.energy!==56)throw Error(mode+' preparation');checks.push({mode,...state});
  await page.screenshot({path:'output/playwright/xiaohong-ready-'+mode+'.png'});
  await page.evaluate(()=>App.quit());
  await page.locator('[data-web-skill="zipao"]').click();
  await page.locator('[data-web-stage="2"]').click();
  if((await page.locator('#skillCaption').textContent())!=='羽球沿顶点转角')throw Error(mode+' line replay');
  await page.screenshot({path:'output/playwright/xiaohong-line-'+mode+'.png'});
 }
 const draws=await page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=760;cv.height=380;const g=cv.getContext('2d'),view=new YY.SkillReplayView();let n=0;for(const id of['biaochi','fanshe','zipao','pingyi'])for(const mode of['2d','3d']){const replay=view.load(id,mode);for(const stage of[0,1,2]){view.draw(g,0,0,cv.width,cv.height,replay.cueTime(stage));n++;}}return n;});
 if(errors.length||missing.length)throw Error(JSON.stringify({errors,missing}));await page.evaluate(()=>App.show('team'));return{passed:true,checks,draws,errors,missing};
}
