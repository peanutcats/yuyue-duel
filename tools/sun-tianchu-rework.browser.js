async page => {
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setViewportSize({width:1100,height:660});await page.goto('http://127.0.0.1:8776/');await page.waitForFunction(()=>!!globalThis.GameGlobal?.YuyueGame);
 for(const mode of ['2d','3d'])for(const char of ['sun','tianchu']){
  await page.evaluate(({mode,char})=>{
   const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;a.paused=true;a.ui.info=null;Y.Profile.choose('char',char);Y.Profile.setKit(char,char==='sun'?['gongdan','kongjie']:['jingxiang','shuizhong']);a.setCourtMode(mode);a.startAI('easy',{opp:'lingfeng'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;Object.assign(p,{x:-3,z:mode==='3d'?-.6:0,energy:100,stamina:80});Object.assign(o,{x:4,z:1,energy:100});m.useSkill(p,0);p.skillCd=0;m.useSkill(p,1);
   if(char==='sun'){m.clubReady(p,'kongjie').t=1.1;m.clubReady(p,'gongdan').warm=0;p.cnt.club.styleBits=1;p.cnt.club.possessions=2;p.cnt.club.rebound={t:1.8};}
   else{p.cnt.mirage.focus=2;p.cnt.mirage.flow=.8;Object.assign(m.shuttle,{x:-2.5,y:2.3,z:p.z||0,vx:-12,vy:-1,vz:0,speed:12,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,ctl:null,selfToss:-1,isServe:false});p.swing={btn:'clear',style:'clear',t:Y.C.SW_SWEET,dur:.45};m.doHit(p,p.swing,.12,m.reachFor(p));p.swing=null;m.hitstop=0;for(let i=0;i<32;i++)m.step(Y.C.DT);m.addEnt('shadow',0,-3.6,0,.8,{v:-4,vz:-2,z:p.z+.6,mirage:true});}
   a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
  },{mode,char});
  await page.screenshot({path:`output/playwright/rework-${char}-${mode}.png`});
 }
 for(const id of ['qiuyou','canying','kongjie','meida','shuizhong']){
  await page.evaluate(id=>{const a=GameGlobal.YuyueGame;a.show('team');a.ui.openSkillInfo(id);a.ui.info.time=2.6;a.ui.info.paused=true;a.ui.draw();},id);
  await page.screenshot({path:`output/playwright/rework-guide-${id}.png`});
 }
 const results=await page.evaluate(()=>{const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;let draws=0;for(const id of['qiuyou','ouzhou','gongdan','kongjie','canying','jingxiang','meida','shuizhong'])for(const mode of['2d','3d'])for(const t of[.1,2.5,4.8]){a.ui.openSkillInfo(id);a.ui.info.mode=mode;a.ui.info.time=t;a.ui.draw();draws++;}return{draws,costs:['ouzhou','gongdan','kongjie','jingxiang','meida','shuizhong'].map(id=>[id,Y.SKILLS[id].cost])};});
 if(errors.length)throw Error(errors.join('\n'));return{...results,errors,screenshots:9};
}
