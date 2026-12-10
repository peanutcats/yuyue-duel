// Actual WeChat canvas controls plus deterministic incoming flights for visual QA.
async page=>{
 const errors=[],report=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1100,height:550});await page.reload();await page.waitForFunction(()=>window.YuyueGame?.R?.nativeMotion);
 await page.evaluate(()=>{const a=YuyueGame;a.running=false;cancelAnimationFrame(a.raf);a.settings.sound=false;YY.Audio.enabled=false;});
 const setup=async(mode,char,kit)=>page.evaluate(({mode,char,kit})=>{
  const a=YuyueGame,Y=YY;a.reset();a.mode='ai';a.settings.courtMode=mode;a.settings.skills=true;a.screen=null;a.paused=false;a.practice=null;
  a.match=Y.createMatch({courtMode:mode,looks:[Y.lookOf(char),Y.lookOf('lingfeng')],skills:[Y.skillSet(char,kit),Y.skillSet('lingfeng')],firstServer:0});
  a.ctrlFor=[a.soloCtrl(true,kit),null];a.ais=[];a.input.ctrls[0].court3D=mode==='3d';a.ui.layoutControls();a.R.setVenue('homecourt');a.R.mirror=false;
  const m=a.match;m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;for(const p of m.players){p.x=p.side*3.3;p.z=0;p.energy=100;}a.R.clearFx();a.R.draw(m,{alpha:1,labels:['你',null]},0);a.ui.draw();
 },{mode,char,kit});
 const step=async n=>page.evaluate(n=>{const a=YuyueGame;for(let i=0;i<n;i++){a.tick(YY.C.DT);a.R.draw(a.match,{alpha:1,labels:['你',null]},YY.C.DT);}a.ui.draw();},n);
 const press=async action=>{const b=await page.evaluate(action=>{const a=YuyueGame,u=a.ui,b=u.controls.find(b=>b.action===action&&b.player===0);if(!b)throw Error(action);return{x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale};},action);await page.mouse.click(b.x,b.y);await step(1);};
 const shot=async name=>{await page.evaluate(()=>{const a=YuyueGame;a.R.draw(a.match,{alpha:1,labels:['你',null]},0);a.ui.draw();});await page.screenshot({path:'output/playwright/balance-138-'+name+'.png'});};
 for(const mode of ['2d','3d']){
  await setup(mode,'houzi',['dangteng','jindou']);await press('skill');await step(40);
  report.push(await page.evaluate(()=>{const a=YuyueGame,m=a.match,p=m.players[0],e=m.entOf('vineNet',0);if(!e)throw Error('No vine');Object.assign(m.shuttle,{x:e.x,y:e.y,z:e.z||0,vx:-4,vy:0,vz:0,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,isServe:false,ctl:null,selfToss:-1});m._previous3D={z:e.z||0};m.skShuttle({...m.shuttle});for(const e of m.events.splice(0))a.handleEvent(e,m);if(m.shuttle.ctl?.k!=='vineBow')throw Error('Vine missed');return{mode:m.courtMode||'2d',vine:m.shuttle.ctl.k};}));
  await shot('vine-'+mode);await press('skill');await step(14);await page.evaluate(()=>{if(YuyueGame.match.shuttle.ctl)throw Error('Vine recast failed');YuyueGame.match.players[0].skillCd=0;});await press('skill2');await step(24);await shot('cloud-'+mode);
  await setup(mode,'xiaohong',['fanshe','zipao']);await press('skill');await step(40);await page.evaluate(()=>YuyueGame.match.players[0].skillCd=0);await press('skill2');await step(25);
  report.push(await page.evaluate(()=>{const a=YuyueGame,m=a.match,p=m.players[0],e=m.geometryNodes(p).find(n=>n.guard);if(!e)throw Error('No anchor');m.geometryNode(p,-5,2.5,0);m.geometryNode(p,-.8,3,0);Object.assign(m.shuttle,{x:e.x,y:e.y,z:e.z||0,vx:-4,vy:0,vz:0,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,isServe:false,ctl:null,selfToss:-1});m._previous3D={z:e.z||0};m.skShuttle({...m.shuttle});for(const e of m.events.splice(0))a.handleEvent(e,m);if(m.shuttle.ctl?.route?.length!==2)throw Error('No two-corner route');return{mode:m.courtMode||'2d',corners:m.shuttle.ctl.route.length};}));await step(5);await shot('reflect-'+mode);
  await setup(mode,'bobo',['jibei','weichui']);await press('skill');await step(50);await page.evaluate(()=>YuyueGame.match.players[0].skillCd=0);await press('skill2');await step(15);await shot('platform-tail-'+mode);
  await page.evaluate(()=>{const m=YuyueGame.match,p=m.players[0];if(p.y<1.2||m.newcomerEnt(p,'weichui')?.n!==2)throw Error('Platform/tail absent');});
  await setup(mode,'zhu',['jiezou','tingyixia']);await press('skill');await step(16);await page.evaluate(()=>{const m=YuyueGame.match;m.players[0].x=-5.1;const e=m.entOf('teacherEcho',0);e.x=-2.5;});await shot('stealth-owner-'+mode);
  const result=await page.evaluate(()=>{const a=YuyueGame,m=a.match,R=a.R;R.mirror=true;R.clearFx();let body=0,echo=0,alpha=null,flat=null;const draw=R.drawCharAt;
   if(m.courtMode!=='3d')R.drawCharAt=function(g,p,look,o){if(p.idx===0){if(p.cnt?.teacher)body++;else{echo++;alpha=g.globalAlpha;flat=o.flat??null;}}return draw.call(this,g,p,look,o);};
   R.draw(m,{alpha:1,labels:[null,'你']},0);R.drawCharAt=draw;
   if(YY.teacherAlpha(m,m.players[0],1)!==0||body)throw Error('Hidden body leaked');if(m.courtMode!=='3d'&&(echo!==1||alpha!==1||flat))throw Error('Decoy distinguishable');return{mode:m.courtMode||'2d',body,echo,alpha,flat};});report.push(result);await page.screenshot({path:'output/playwright/balance-138-stealth-opponent-'+mode+'.png'});
 }
 await page.evaluate(()=>{const a=YuyueGame;a.R.mirror=false;a.show('team');a.ui.openSkillInfo('fanshe');a.ui.info.mode='2d';a.ui.info.paused=true;a.ui.info.time=2;a.ui.draw();});await page.screenshot({path:'output/playwright/balance-138-skill-guide.png'});
 if(errors.length)throw Error(errors.join('\n'));return{passed:true,report,errors};
}
