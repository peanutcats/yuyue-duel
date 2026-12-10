async page => {
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setViewportSize({width:1100,height:660});await page.goto('http://127.0.0.1:8776/');await page.waitForFunction(()=>!!globalThis.GameGlobal?.YuyueGame);
 const scenes=[];
 for(const mode of['2d','3d']){
  const scene=await page.evaluate(mode=>{
   const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;Y.Profile.choose('char','ranran');Y.Profile.setKit('ranran',['tangqiu','jiewang']);a.setCourtMode(mode);a.startAI('hard',{opp:'mage'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0],o=m.players[1];Object.assign(p,{x:-1.65,z:0,energy:100});Object.assign(o,{x:3.5,z:.8});m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
   m.addEnt('bow',0,0,Y.C.NET_H,99,{z:0});m.inputs[0].move=0;m.useSkill(p,1);m.hitstop=0;for(let i=0;i<40;i++)m.step(Y.C.DT);
   Object.assign(m.shuttle,{x:1.2,y:2.25,z:.4,vx:-7,vy:-.3,vz:0,live:true,held:false,netHit:false,crossedNet:false,lastHitter:1,selfToss:-1,shot:'drop',isServe:false,ctl:null});m.rePred();
   m.events.length=0;a.R.clearFx();a.R.cutin=null;a.R.capture(m);a.render(0);a.ui.draw();return{mode,field:p.cnt.ribbon.field,shots:p.cnt.ribbon.shots};
  },mode);scenes.push(scene);
  await page.screenshot({path:`output/playwright/ranran-domain-${mode}.png`});
  const motion=await page.evaluate(()=>{const a=GameGlobal.YuyueGame,m=a.match,Y=GameGlobal.YY,p=m.players[0],before=p.cnt.ribbon.field.guards;for(let i=0;i<85&&p.cnt.ribbon.field.guards===before;i++)m.step(Y.C.DT);m.events.length=0;a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();return{left:p.cnt.ribbon.field.guards,x:m.shuttle.x,y:m.shuttle.y,vy:m.shuttle.vy,owner:m.shuttle.lastHitter};});
  if(motion.left!==1||motion.owner!==1||motion.vy<=0)throw Error('Interception failed '+JSON.stringify(motion));
  await page.screenshot({path:`output/playwright/ranran-intercept-${mode}.png`});
 }
 for(const id of['hudie','tangqiu','hongxian','jiewang']){
  await page.evaluate(id=>{const a=GameGlobal.YuyueGame;a.show('team');a.ui.openSkillInfo(id);a.ui.info.mode='3d';a.ui.info.time=2.8;a.ui.info.paused=true;a.ui.draw();},id);
  await page.screenshot({path:`output/playwright/ranran-guide-${id}.png`});
 }
 if(errors.length)throw Error(errors.join('\n'));return{scenes,errors,screenshots:8};
}
