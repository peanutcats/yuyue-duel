// Run against tools/preview-wechat.js with the Playwright CLI. All play is local.
async page=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:932,height:430});
  await page.reload();
  await page.waitForFunction(()=>window.YuyueGame?.R?.nativeMotion);
  const shot=name=>page.screenshot({path:'output/playwright/feel-'+name+'.png'});
  // Fresh preview profile. Bypass the tutorial in memory only.
  const start=mode=>page.evaluate(mode=>{
    const a=YuyueGame;
    a.guideState.required=false;a.settings.hint=true;a.settings.courtCamera='follow';
    a.startAI('normal',{opp:'xiaohong'},{courtMode:mode,venue:'arena',hero:'lingfeng',skills:true});
  },mode);
  const control=action=>page.evaluate(action=>{
    const u=YuyueGame.ui,b=u.controls.find(b=>b.action===action);
    return [u.originX+b.x*u.scale,u.originY+b.y*u.scale];
  },action);
  for(const mode of ['2d','3d']){
    await start(mode);await page.waitForTimeout(650);await shot(mode+'-serve');
    await page.mouse.click(...await control('clear'));
    await page.waitForFunction(()=>YuyueGame.match.phase==='rally');
    await page.waitForTimeout(300);await shot(mode+'-play');
    if(mode==='2d'){
      await page.evaluate(()=>{const a=YuyueGame;a.settings.shotControl='swipe';a.ui.layoutControls();});
      const [x,y]=await control('drop');
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+3,y-48);
      await page.waitForTimeout(70);await shot('2d-swipe');await page.mouse.up();
    }
  }
  await page.evaluate(()=>{const a=YuyueGame;a.running=false;cancelAnimationFrame(a.raf);YY.Audio.enabled=false;});
  const samples=[];
  for(const [id,mode,offset,venue] of [['fanshe','3d',.05,'arena'],['hongxian','3d',-.04,'sunset'],['yuyue','3d',.03,'bamboo'],['bianpai','2d',.05,'arena'],['jieli','3d',.08,'neon']]){
    const report=await page.evaluate(({id,mode,offset,venue})=>{
      const a=YuyueGame,Y=YY,R=a.R,replay=new Y.SkillReplay(id,mode);
      const end=replay.cueTime(2)+offset;
      replay.reset();a.match=replay.m; a.practice=null;a.mode='ai';a.screen=null;a.paused=false;
      a.ctrlFor[0]=a.soloCtrl(true,replay.p.kit.act);
      a.settings.courtMode=mode;a.setupCourtControls();a.ui.layoutControls();
      R.clearFx();R.setVenue(venue);
      let sent=0;
      while(!replay.ended&&replay.time<end){
        replay.step();
        while(sent<replay.events.length)a.handleEvent(replay.events[sent++].event,replay.m);
        if(replay.tick%4===0)R.draw(a.match,{labels:['你',null],landHint:[0]},1/30);
      }
      return {id,mode,tick:replay.tick,events:sent};
    },{id,mode,offset,venue});
    samples.push(report);
    await page.waitForTimeout(140);
    for(const camera of mode==='3d'&&id==='fanshe'?['follow','wide','high']:['follow']){
      await page.evaluate(camera=>{
        const a=YuyueGame;a.settings.courtCamera=camera;
        a.R.draw(a.match,{labels:['你',null],landHint:[0],courtCamera:camera},0);a.ui.draw();
      },camera);
      await shot(id+'-'+camera);
    }
  }
  if(errors.length)throw Error(errors.join('\n'));
  return {samples,errors};
}
