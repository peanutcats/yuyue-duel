// Playwright CLI: open the local WeChat preview first, then run this file.
async page=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:844,height:390});await page.reload();
 await page.waitForFunction(()=>!!window.GameGlobal?.YuyueGame?.ui);
 await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.settings.music=false;GameGlobal.YY.Audio.enabled=false;});
 for(const mode of['2d','3d'])for(const id of['zheteng','diban','huiguo','baozi']){
  await page.evaluate(({mode,id})=>{const a=GameGlobal.YuyueGame;a.paused=true;a.show('team');a.teamPeek='ruibao';a.ui.openSkillInfo(id);a.ui.info.mode=mode;a.ui.info.time=4.6;a.ui.info.paused=true;a.ui.draw();},{mode,id});
  await page.screenshot({path:'output/playwright/ruibao-guide-'+mode+'-'+id+'.png'});
 }
 for(const mode of['2d','3d'])for(const kind of['floor','bun','wok']){
  const state=await page.evaluate(({mode,kind})=>{
   const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;Y.Profile.choose('char','ruibao');Y.Profile.setKit('ruibao',kind==='floor'?['diban','baozi']:['huiguo','baozi']);a.ui.info=null;a.setCourtMode(mode);a.startAI('easy',{opp:'lingfeng'});a.ais=[];a.paused=true;
   const m=a.match,p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
   Object.assign(p,{x:-3.3,z:mode==='3d'?-.5:0,y:0,onGround:true,vx:0,vz:0,energy:100,stamina:80});Object.assign(o,{x:5.4,z:mode==='3d'?1.2:0,energy:70,stamina:80});
   const use=id=>{p.skillCd=0;m.useSkill(p,p.kit.act.indexOf(id));};
   if(kind!=='floor'){use('huiguo');use('baozi');}
   Object.assign(m.shuttle,{live:true,held:false,x:-2.7,y:kind==='floor'?1.7:2.4,z:p.z,vx:-13,vy:-1,vz:0,crossedNet:true,lastHitter:1,netHit:false,ctl:null,selfToss:-1,shot:'drive'});m.rePred();
   if(kind==='floor'){
    m.shuttle.bun={o:0,st:18,t:6};use('diban');for(let i=0;i<180&&m.shuttle.slam?.n<1;i++)m.step(Y.C.DT);
    for(let i=0;i<5;i++)m.step(Y.C.DT);
   }else{
    p.swing={btn:'clear',t:Y.C.SW_SWEET,dur:.4,style:'clear'};const random=Math.random;Math.random=()=>.42;try{m.doHit(p,p.swing,.04,m.reachFor(p));}finally{Math.random=random;}
    for(let i=0;i<30;i++)m.step(Y.C.DT);
    if(kind==='wok'){use('huiguo');for(let i=0;i<20&&m.shuttle.ctl;i++)m.step(Y.C.DT);}
   }
   m.hitstop=0;a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
   if(kind==='floor'&&!m.shuttle.slam)throw Error('Missing floor state');if(kind==='bun'&&!m.shuttle.bun)throw Error('Missing bun');if(kind==='wok'&&m.shuttle.ctl?.k!=='wok')throw Error('Missing recall');
   return{mode,kind,bun:m.shuttle.bun?.st,wall:m.entsOf('wall',0).length,ctl:m.shuttle.ctl?.k};
  },{mode,kind});
  await page.screenshot({path:'output/playwright/ruibao-play-'+mode+'-'+kind+'.png'});
 }
 if(errors.length)throw Error(errors.join('\n'));return{screenshots:14,errors};
}
