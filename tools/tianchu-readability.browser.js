async page => {
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setViewportSize({width:1100,height:660});await page.goto('http://127.0.0.1:8776/');await page.waitForFunction(()=>!!globalThis.GameGlobal?.YuyueGame);
 // Real pointer drag -> native control -> Match.useSkill, with simulation paused.
 const button=await page.evaluate(()=>{const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;Y.Profile.choose('char','tianchu');Y.Profile.setKit('tianchu',['jingxiang','shuizhong']);a.setCourtMode('2d');a.startAI('easy',{opp:'lingfeng'});a.ais=[];a.paused=true;const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;a.ui.draw();a.paused=false;const b=a.ui.controls.find(b=>b.id==='skill');return{x:a.ui.originX+b.x*a.ui.scale,y:a.ui.originY+b.y*a.ui.scale};});
 await page.mouse.move(button.x,button.y);await page.mouse.down();await page.mouse.move(button.x+65,button.y,{steps:5});await page.mouse.up();
 await page.waitForFunction(()=>GameGlobal.YuyueGame.match.players[0].cnt.mirage?.ready?.jingxiang?.aim?.depth===1,null,{timeout:5000});
 const first=await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.paused=true;const p=a.match.players[0];p.skillCd=0;return {energy:p.energy,charges:p.cnt.mirage.ready.jingxiang.n};});
 await page.evaluate(()=>{GameGlobal.YuyueGame.paused=false;});
 await page.mouse.move(button.x,button.y);await page.mouse.down();await page.mouse.move(button.x-65,button.y,{steps:5});await page.mouse.up();
 await page.waitForFunction(()=>GameGlobal.YuyueGame.match.players[0].cnt.mirage?.ready?.jingxiang?.aim?.depth===-1,null,{timeout:5000});
 const second=await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.paused=true;const p=a.match.players[0];return{energy:p.energy,charges:p.cnt.mirage.ready.jingxiang.n,depth:p.cnt.mirage.ready.jingxiang.aim.depth};});
 if(first.energy!==second.energy||first.charges!==second.charges)throw Error('Re-aim charged resources');
 await page.screenshot({path:'output/playwright/tianchu-selected-shallow.png'});
 const reads=[];
 for(const mode of ['2d','3d']){
  const before=await page.evaluate(mode=>{
   const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;a.ui.info=null;Y.Profile.choose('char','lingfeng');a.setCourtMode(mode);a.startAI('easy',{opp:'tianchu'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[1],o=m.players[0];p.kit=Y.skillSet('tianchu',['jingxiang','shuizhong']);p.passive='canying';p.energy=100;Object.assign(p,{x:4.5,z:0});Object.assign(o,{x:-5.8,z:0});m.phase='rally';m.shuttle.live=false;m.inputs[1].move=1;m.inputs[1].strafe=mode==='3d'?1:0;m.useSkill(p,0,{aim:1});m.inputs[1].move=0;m.inputs[1].strafe=0;
   Object.assign(m.shuttle,{x:4,y:3.2,z:0,vx:12,vy:-1,vz:0,speed:12,live:true,held:false,lastHitter:0,crossedNet:true,netHit:false,ctl:null,selfToss:-1,isServe:false,shot:'drive'});p.swing={btn:'clear',style:'clear',t:Y.C.SW_SWEET,dur:.45};m.doHit(p,p.swing,.1,m.reachFor(p));p.swing=null;m.hitstop=0;
   for(let i=0;i<17;i++)m.step(Y.C.DT);
   a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
   return m.entsOf('fake',1).map(e=>({age:e.age,pace:e.pace,readable:Y.mirageMotionReadable(e),x:e.x,y:e.y,z:e.z||0}));
  },mode);
  if(before.length!==2||before.some(e=>e.readable||Math.abs(e.pace-1)>.01))throw Error('Initial motion must be normal '+mode);
  await page.screenshot({path:`output/playwright/tianchu-opponent-tell-${mode}.png`});
  const after=await page.evaluate(()=>{const a=GameGlobal.YuyueGame,m=a.match,Y=GameGlobal.YY;for(let i=0;i<25;i++)m.step(Y.C.DT);a.R.capture(m);a.render(0);a.ui.draw();return m.entsOf('fake',1).map(e=>({age:e.age,pace:e.pace,readable:Y.mirageMotionReadable(e),x:e.x,y:e.y,z:e.z||0}));});
  if(after.length!==2||after.some(e=>!e.readable||e.pace>.3||e.y<.8))throw Error('Missing observable hesitation '+mode);
  await page.screenshot({path:`output/playwright/tianchu-opponent-hesitate-${mode}.png`});reads.push({mode,before,after});
 }
 for(const mode of ['2d','3d']){await page.evaluate(mode=>{const a=GameGlobal.YuyueGame;a.show('team');a.ui.openSkillInfo('jingxiang');a.ui.info.mode=mode;a.ui.info.time=4.8;a.ui.info.paused=true;a.ui.draw();},mode);await page.screenshot({path:`output/playwright/tianchu-mirror-guide-${mode}.png`});}
 if(errors.length)throw Error(errors.join('\n'));return{pointerSelection:{first,second},reads,errors,screenshots:7};
}
