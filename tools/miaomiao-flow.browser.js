// Local Canvas visual acceptance, both projections and finite shared effects.
async page=>{
 const errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:844,height:390});await page.goto('http://127.0.0.1:8771/');await page.waitForFunction(()=>!!window.YuyueGame?.ui);
 await page.evaluate(()=>{YY.Audio.enabled=false;YuyueGame.settings.music=false;});
 for(const mode of ['2d','3d'])for(const id of ['dingzhou','dianbu','bianpai','jieli_jump']){
  await page.evaluate(({mode,id})=>{const a=YuyueGame;a.show('team');a.ui.openSkillInfo(id);Object.assign(a.ui.info,{mode,time:4.6,paused:true});a.ui.draw();},{mode,id});
  await page.screenshot({path:`output/playwright/miao-guide-${mode}-${id}.png`});
 }
 for(const mode of ['2d','3d'])for(const effect of ['dash','turn','flow']){
  const result=await page.evaluate(({mode,effect})=>{
   const a=YuyueGame,Y=YY;Y.Profile.choose('char','miaomiao');Y.Profile.setKit('miaomiao',effect==='turn'?['dianbu','jieli_jump']:['dianbu','bianpai']);a.setCourtMode(mode);a.startAI('easy',{opp:'pupil'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;p.x=-4;p.z=0;p.energy=100;p.stamina=85;
   m.useSkill(p,0,{aim:{x:1,y:0}});for(let i=0;i<14;i++)m.step(Y.C.DT);
   if(effect==='turn'){p.skillCd=0;m.useSkill(p,1);for(let i=0;i<30;i++)m.step(Y.C.DT);}
   if(effect==='flow'){
    for(let i=0;i<26;i++)m.step(Y.C.DT);
    p.skillCd=0;m.useSkill(p,1);p.cnt.nv.spin=3;
    Object.assign(m.shuttle,{live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,selfToss:-1,ctl:null,x:p.x+.62,y:2.75,z:0,vx:-4,vy:0,vz:0});
    p.swing={t:Y.C.SW_SWEET,dur:.5,btn:'clear',hit:false};m.doHit(p,p.swing,0,m.reachFor(p));
    for(let i=0;i<16;i++)m.step(Y.C.DT);
    if(!m.shuttle.nf?.swallow)throw Error('flow failed');
   }
   a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
   return{mode,effect,spin:p.cnt.nv.spin,flow:!!m.shuttle.nf?.swallow,charges:m.newcomerEnt(p,'dianbu')?.n};
  },{mode,effect});checks.push(result);await page.screenshot({path:`output/playwright/miao-${mode}-${effect}.png`});
 }
 await page.setViewportSize({width:667,height:375});await page.evaluate(()=>{const a=YuyueGame;a.show('team');a.ui.openSkillInfo('jieli_jump');a.ui.draw();});await page.screenshot({path:'output/playwright/miao-guide-667.png'});
 if(errors.length)throw Error(errors.join('\n'));return{checks,errors};
}
