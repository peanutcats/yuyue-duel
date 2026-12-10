// Playwright CLI: actual native canvas skill pages and both visibility perspectives.
async page=>{
 const errors=[],out=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:844,height:390});await page.goto('http://127.0.0.1:8766/');await page.waitForFunction(()=>!!window.YuyueGame?.ui);
 await page.evaluate(()=>{YY.Audio.enabled=false;YuyueGame.settings.music=false;window.__zhuRender=YuyueGame.render;});
 for(const id of ['kandong','jiezou','tingyixia']){
  await page.evaluate(id=>{const a=YuyueGame;a.paused=true;a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode='2d';a.ui.info.time=id==='jiezou'?2.7:4.7;a.ui.info.paused=true;a.ui.draw();},id);
  await page.screenshot({path:'output/playwright/zhu-130-guide-'+id+'.png'});
 }
 for(const mode of['2d','3d']){
  await page.evaluate(mode=>{
   const a=YuyueGame,Y=YY;Y.Profile.choose('char','zhu');Y.Profile.setKit('zhu',['jiezou','tingyixia']);a.ui.info=null;a.setCourtMode(mode);a.startAI('easy',{opp:'lingfeng'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
   Object.assign(p,{x:-4.4,z:mode==='3d'?-1:0,y:0,onGround:true,vx:0,vz:0,energy:100,stamina:82});Object.assign(o,{x:4.8,z:mode==='3d'?1:0,energy:70,stamina:78});m.useSkill(p,0);p.skillCd=0;m.useSkill(p,1);
   const echo=m.entOf('teacherEcho',0);Object.assign(echo,{x:-2.25,z:mode==='3d'?1:0,age:.7,react:0,t:5.3});p.buff.teacherHide=5.3;p.cnt.teacher.layers=1;m.ents=m.ents.filter(e=>e.k!=='teacherMist');
   Object.assign(m.shuttle,{live:true,held:false,x:-1.1,y:2.1,z:mode==='3d'?.7:0,vx:-4,vy:-1,vz:0,crossedNet:true,lastHitter:1,netHit:false});m.rePred();a.R.clearFx();a.R.capture(m);
   a.render(0);a.ui.draw();
  },mode);
  await page.screenshot({path:'output/playwright/zhu-130-'+mode+'-owner.png'});
  const result=await page.evaluate(()=>{
   const a=YuyueGame,m=a.match,p=m.players[0],R=a.R,draw=R.drawCharAt;let body=0,echo=0;
   if(m.courtMode!=='3d')R.drawCharAt=function(g,q,...args){if(q.idx===0){if(q.cnt?.teacher)body++;else echo++;}return draw.call(this,g,q,...args);};
   R.mirror=true;R.draw(m,{labels:[null,'你'],meterFor:[1],landHint:[1]},0);R.drawCharAt=draw;
   a.render=()=>{}; // freeze this manually selected opponent view for the screenshot
   if(m.courtMode!=='3d'&&(body!==0||echo<1))throw Error('Hidden body drawn: '+body+', echo '+echo);
   return {mode:m.courtMode||'2d',hiddenAlpha:YY.teacherAlpha(m,p,1),bodyDraws:body,echoDraws:echo};
  });out.push(result);
  await page.screenshot({path:'output/playwright/zhu-130-'+mode+'-opponent.png'});
  // Restore prototype render before creating the next match.
  await page.evaluate(()=>{YuyueGame.render=window.__zhuRender;});
 }
 // Render the actual two post-net physical solutions as a compact comparison.
 await page.setViewportSize({width:1000,height:550});
 await page.evaluate(()=>{
  const a=YuyueGame,Y=YY;a.show('team');a.paused=true;a.ui.openSkillInfo('tingyixia');a.ui.info.mode='3d';a.ui.info.time=4.7;a.ui.info.paused=true;a.ui.draw();
 });await page.screenshot({path:'output/playwright/zhu-130-guide-3d.png'});
 if(errors.length)throw Error(errors.join('\n'));return{out,errors,screenshots:8};
}
