async (page) => {
  await page.setViewportSize({width:844,height:390});
  await page.goto('http://127.0.0.1:8766');
  await page.waitForFunction(()=>!!window.YuyueGame?.match);
  const measured = await page.evaluate(async()=>{
    const app=YuyueGame,Y=YY;Y.Audio.enabled=false;
    const original=app.frame,frames=[],work=[];
    app.frame=function(){const start=performance.now();original.call(this);work.push(performance.now()-start)};
    const runs=[];
    const percentile=(a,p)=>{a=a.slice().sort((x,y)=>x-y);return +a[Math.floor((a.length-1)*p)].toFixed(2)};
    for(const venue of Y.VENUE_IDS){
      app.settings.venue=venue;app.startAI('hard');app.R.setVenue(venue);app.ais=[new Y.AI(app.match,0,'hard'),new Y.AI(app.match,1,'hard')];app.ctrlFor=[null,null];
      await new Promise(resolve=>{let left=40;const warm=()=>--left?requestAnimationFrame(warm):resolve();requestAnimationFrame(warm)});
      work.length=0;frames.length=0;let last;
      await new Promise(resolve=>{const sample=now=>{if(last!=null)frames.push(now-last);last=now;frames.length<180?requestAnimationFrame(sample):resolve()};requestAnimationFrame(sample)});
      runs.push({venue,hits:app.match.hitCount,fps:+(1000/(frames.reduce((a,b)=>a+b,0)/frames.length)).toFixed(1),frameP95Ms:percentile(frames,.95),workP95Ms:percentile(work,.95),workMaxMs:+Math.max(...work).toFixed(2),framesOver34ms:frames.filter(x=>x>34).length,quality:app.R.quality});
    }
    app.frame=original;app.startAI('normal');app.R.clearFx();
    return {runs,note:'Desktop Chromium, 844×390, 180 presented intervals per venue after warm-up. Not a WeChat real-device or thermal benchmark.'};
  });
  await page.screenshot({path:'output/playwright/motion-phone.png'});
  return measured;
}
