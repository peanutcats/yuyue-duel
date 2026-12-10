// Playwright CLI run-code. Uses the local Canvas preview and fabricated training positions.
async page=>{
 const errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:844,height:390});await page.goto('http://127.0.0.1:8770/');await page.waitForFunction(()=>!!window.YuyueGame?.ui);
 await page.evaluate(()=>{YY.Audio.enabled=false;YuyueGame.settings.music=false;});
 for(const width of [667,844]){
  await page.setViewportSize({width,height:390});
  await page.evaluate(()=>{const a=YuyueGame;a.show('team');a.teamPeek='pupil';a.teamFilter='技巧';a.ui.draw();});
  await page.screenshot({path:`output/playwright/pupil-gallery-${width}.png`});
 }
 for(const mode of ['2d','3d'])for(const id of ['kejian','dixia','chuanmen','huanzuo']){
  await page.evaluate(({mode,id})=>{const a=YuyueGame;a.paused=true;a.show('team');a.ui.openSkillInfo(id);Object.assign(a.ui.info,{mode,time:4.6,paused:true});a.ui.draw();},{mode,id});
  await page.screenshot({path:`output/playwright/pupil-guide-${mode}-${id}.png`});
 }
 for(const mode of ['2d','3d'])for(const effect of ['roll','visit','seat']){
  const result=await page.evaluate(({mode,effect})=>{
   const a=YuyueGame,Y=YY;Y.Profile.choose('char','pupil');Y.Profile.setKit('pupil',effect==='visit'?['dixia','chuanmen']:['dixia','huanzuo']);a.setCourtMode(mode);a.startAI('easy',{opp:'dong'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
   Object.assign(p,{x:-1.6,z:mode==='3d'?-1:0,y:0,onGround:true,vx:0,vz:0,energy:100,stamina:72});Object.assign(o,{x:3.8,z:mode==='3d'?-.8:0,y:0,energy:70,stamina:78});
   if(effect==='roll'){
    m.useSkill(p,0);Object.assign(m.shuttle,{live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,selfToss:-1,ctl:null,x:-1.1,y:1.25,z:p.z,vx:-4,vy:0,vz:0});
    const shot={type:'drop',vx:7,vy:5,vz:0},ctx={};m.skShot(p,shot,ctx);Object.assign(m.shuttle,shot);m.afterHit(p,shot,.9,ctx);
    for(let i=0;i<50;i++)m.step(Y.C.DT);
   }else if(effect==='visit'){
    m.useSkill(p,1);for(let i=0;i<45;i++)m.step(Y.C.DT);
    Object.assign(m.shuttle,{live:true,held:false,lastHitter:1,crossedNet:false,netHit:false,selfToss:-1,ctl:null,x:2.3,y:1.65,z:p.z,vx:-4,vy:0,vz:0});m.hitCount++;m.rePred();
   }else{m.useSkill(p,1);for(let i=0;i<25;i++)m.step(Y.C.DT);}
   a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
   return{mode,effect,phase:m.phase,p:p.x,roll:m.shuttle.ctl?.k,seat:!!p.cnt.school.seat,visit:p.cnt.school.visit?.phase};
  },{mode,effect});checks.push(result);
  await page.screenshot({path:`output/playwright/pupil-${mode}-${effect}.png`});
 }
 await page.evaluate(()=>{YuyueGame.paused=false;YuyueGame.show('team');});
 if(errors.length)throw Error(errors.join('\n'));return{checks,errors};
}
