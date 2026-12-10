async page=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1100,height:550});await page.reload();await page.waitForFunction(()=>window.YuyueGame?.R?.nativeMotion);
 await page.evaluate(()=>{const a=YuyueGame;a.running=false;cancelAnimationFrame(a.raf);a.settings.sound=false;YY.Audio.enabled=false;});
 const setup=async(mode,kit,hero='xiaohong')=>page.evaluate(({mode,kit,hero})=>{
  const a=YuyueGame,Y=YY;a.reset();a.mode='ai';a.settings.courtMode=mode;a.settings.skills=true;a.screen=null;a.paused=false;a.practice=null;
  a.match=Y.createMatch({courtMode:mode,looks:[Y.lookOf(hero),Y.lookOf('lingfeng')],skills:[Y.skillSet(hero,kit),Y.skillSet('lingfeng')],firstServer:0});
  a.ctrlFor=[a.soloCtrl(true,kit),null];a.ais=[];a.input.ctrls[0].court3D=mode==='3d';a.ui.layoutControls();a.R.setVenue('homecourt');
  const m=a.match;m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;for(const p of m.players){p.x=p.side*4;p.z=p.idx?1:-.7;p.energy=100;}a.R.clearFx();a.R.draw(m,{alpha:1,noHud:false,labels:['小红','凌风']},0);a.ui.draw();
 },{mode,kit,hero});
 const step=async count=>page.evaluate(count=>{const a=YuyueGame,m=a.match;for(let i=0;i<count;i++){a.tick(YY.C.DT);a.R.draw(m,{alpha:1,noHud:false,labels:[m.looks[0].name,m.looks[1].name]},YY.C.DT);}a.ui.draw();},count);
 const press=async action=>{const xy=await page.evaluate(action=>{const a=YuyueGame,u=a.ui,b=u.controls.find(b=>b.action===action&&b.player===0);if(!b)throw Error('control '+action);return{x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale};},action);await page.mouse.click(xy.x,xy.y);await step(1);};
 const report=[];
 for(const mode of ['2d','3d']){
  await setup(mode,['fanshe','zipao']);
  if(mode==='2d'){
    const xy=await page.evaluate(()=>{const u=YuyueGame.ui,b=u.controls.find(b=>b.action==='skill'&&b.player===0);return{x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale};});
    await page.mouse.move(xy.x,xy.y);await page.mouse.down();await page.mouse.move(xy.x+45,xy.y-12,{steps:4});
    await page.evaluate(()=>{const a=YuyueGame;const aims=[...a.input.pointers.values()].filter(p=>p.aiming).map(p=>({id:p.hit.skillId,player:0,aim:p.aim}));a.R.draw(a.match,{alpha:1,noHud:false,skillAims:aims,labels:['小红','凌风']},.016);});
    await page.mouse.up();await step(1);
  }else await press('skill');
  await step(18);await page.screenshot({path:'output/playwright/xiaohong-point-'+mode+'.png'});await step(30);
  const prism=await page.evaluate(()=>{const m=YuyueGame.match,e=m.geometryNodes(m.players[0]).find(n=>n.guard);if(!e)throw Error('Missing prism');return{x:e.x,y:e.y,z:e.z};});
  report.push({mode,prism});
  await setup(mode,['fanshe','pingyi']);
  const position=depth=>page.evaluate(depth=>{const p=YuyueGame.match.players[0];p.x=-depth;p.z=0;},depth);
  const chargePips=expected=>page.evaluate(expected=>{
    const a=YuyueGame,m=a.match,p=m.players[0],charge=YY.skillState(m,p,'fanshe');
    const fills=[],captions=[],circle=a.ui.circle,text=a.ui.text;
    const board=a.ui.controls.find(b=>b.skillId==='fanshe');
    a.ui.circle=function(x,y,r,fill,...args){
      if(r<=4&&Math.abs(x-board.x)<board.r*.65&&Math.abs(y-(board.y-board.r*.75))<2)fills.push(fill);
      return circle.call(this,x,y,r,fill,...args);
    };
    a.ui.text=function(label,x,y,...args){
      if(Math.abs(x-board.x)<2&&y>board.y+board.r*.6&&y<board.y+board.r)captions.push(label);
      return text.call(this,label,x,y,...args);
    };
    try{a.ui.draw();}finally{a.ui.circle=circle;a.ui.text=text;}
    if(fills.length!==2||fills.filter(fill=>fill===board.color).length!==expected||charge.charges!==expected)
      throw Error('Reflector indicators disagree with charge count '+JSON.stringify(fills));
    if(captions.length)throw Error('Extra reflector caption '+JSON.stringify(captions));
    return {energy:p.energy,availability:charge.canAct,cost:YY.skillEnergyCost(p,'fanshe')};
  },expected);
  await page.evaluate(()=>{YuyueGame.match.players[0].energy=YY.SKILLS.fanshe.cost+YY.SKILLS.pingyi.cost;});
  await position(3.6);await press('skill2');await step(51);
  await chargePips(2);
  await position(2.6);await press('skill');await step(51);
  const free=await chargePips(1);
  if(free.energy!==0||!free.availability||free.cost!==0)throw Error('Second board is not ready at zero energy');
  await page.screenshot({path:'output/playwright/xiaohong-clean-hud-'+mode+'.png'});
  await position(6.5);await press('skill');await step(51);
  await chargePips(0);
  const cast=await page.evaluate(()=>{
    const a=YuyueGame,m=a.match,p=m.players[0],boards=m.geometryBoards(p),charge=YY.skillState(m,p,'fanshe');
    if(boards.length!==2||charge.charges!==0||charge.maxCharges!==2)throw Error('Board charge or placement mismatch');
    return {boards:boards.map(e=>e.id),charges:charge.charges,energy:p.energy};
  });
  await page.screenshot({path:'output/playwright/xiaohong-reflect-charges-'+mode+'.png'});
  await page.evaluate(()=>{
    const m=YuyueGame.match,b=m.geometryBoards(m.players[0])[0];
    Object.assign(m.shuttle,{x:b.x,y:b.y,z:b.z,vx:-5,vy:0,vz:0,live:true,held:false,netHit:false,crossedNet:true,
      lastHitter:1,isServe:false,selfToss:-1,ctl:null,shot:'drive'});m.rePred();
  });
  const combo=await page.evaluate(()=>{
    const a=YuyueGame,m=a.match,plane=m.entOf('geoPlane',0);
    for(let i=0;i<150;i++){
      a.tick(YY.C.DT);a.R.draw(m,{alpha:1,labels:['你',null]},YY.C.DT);
      if(m.shuttle.rainbow&&m.shuttle.ctl?.route.some(q=>q.prism===plane.id)&&plane.n===1){
        a.ui.draw();return {gain:m.shuttle.geoPace,prismUses:plane.n,route:m.shuttle.ctl.route.length};
      }
    }
    throw Error('The board chain did not cross the prism');
  });
  report.push({mode,...cast,...combo});
  await page.screenshot({path:'output/playwright/xiaohong-chain-'+mode+'.png'});
  await step(90);
  await page.evaluate(()=>{
    const m=YuyueGame.match;
    if(m.hitCount!==1||m.geometryBoards(m.players[0]).length||m.shuttle.ctl)throw Error('Board chain failed to complete');
  });
  await setup(mode,['pingyi','fanshe']);await position(3.6);await press('skill');await step(54);
  await position(6.4);await press('skill2');await step(54);
  await position(5.7);await press('skill2');await step(54);
  const planned=await page.evaluate(()=>{
    const m=YuyueGame.match,e=m.entOf('geoPlane',0),boards=m.geometryBoards(m.players[0]);
    if(boards.length!==2||boards.some(b=>b.t<14))throw Error('Expected two long-lived boards');
    Object.assign(m.shuttle,{x:e.x,y:1.6,z:e.z||0,vx:-5,vy:-.3,vz:0,live:true,held:false,netHit:false,crossedNet:true,
      lastHitter:1,isServe:false,selfToss:-1,ctl:null,shot:'drive'});m.rePred();
    return boards.map(e=>e.id);
  });
  await step(10);
  const sent=await page.evaluate(()=>{const m=YuyueGame.match;return m.shuttle.ctl?.route?.map(e=>e.id);});
  if(JSON.stringify(sent)!==JSON.stringify(planned))throw Error('Prism-first route missed the boards '+JSON.stringify({planned,sent}));
  await page.screenshot({path:'output/playwright/prism-board-return-'+mode+'.png'});
  await step(60);
  report.push(await page.evaluate(mode=>{
    const a=YuyueGame,m=a.match,r=a.R,opponent=m.players[1],s=m.shuttle,hue=YY.PRISM_SPECTRUM[3];
    if(s.ctl||s.geoPace!==1.32||m.hitCount!==1||!s.rainbow)throw Error('Prism-first route did not finish');
    m.time=s.rainbow.start+(7+3)*YY.PRISM_INTERVAL+.025;
    Object.assign(s,{x:opponent.x,y:1.65,z:opponent.z||0,crossedNet:true,live:true});
    m.afterHit(opponent,{type:'clear'},.8,{});
    for(const e of m.events.splice(0))a.handleEvent(e,m);
    const hud=[],g=r.ctx,fillText=g.fillText;
    g.fillText=function(label,x,y,...args){if(label===hue.notice)hud.push({x,y});return fillText.call(this,label,x,y,...args);};
    try{r.draw(m,{alpha:1},.016);a.ui.draw();}finally{g.fillText=fillText;}
    const box=r.scoreboardBounds();
    if(hud.length!==1||hud[0].x<r.W*.5||hud[0].y<box.y||hud[0].y>box.y+box.h)throw Error('Prism effect is not shown on the affected HUD side');
    return {mode,prismBoards:2,effect:hue.notice};
  },mode));
  await page.screenshot({path:'output/playwright/prism-effect-hud-'+mode+'.png'});
  await setup(mode,['dangteng','jindou'],'houzi');await press('skill');await step(54);
  await page.evaluate(()=>{
    const m=YuyueGame.match,e=m.entOf('vineNet',0);
    Object.assign(m.shuttle,{x:e.x,y:e.y,z:e.z||0,vx:-32,vy:-2,vz:0,live:true,held:false,netHit:false,crossedNet:true,
      lastHitter:1,isServe:false,selfToss:-1,ctl:null,shot:'drive'});m.rePred();
  });
  await step(13);
  await page.screenshot({path:'output/playwright/vine-catch-'+mode+'.png'});
  await press('skill');await step(6);
  report.push(await page.evaluate(mode=>{
    const a=YuyueGame,m=a.match;
    if(m.shuttle.ctl||m.shuttle.vinePace!==1.4||m.hitCount!==1||m.pred.netHit||m.pred.landX<.4||m.pred.landX>2)
      throw Error('Vine did not reflect a strong short return');
    if(a.R.skillNotices[0]?.text!=='借力反弹 · 球速 +40%')throw Error('Missing vine speed notice');
    return {mode,vineBoost:40,landing:m.pred.landX};
  },mode));
  await page.screenshot({path:'output/playwright/vine-return-'+mode+'.png'});
  await setup(mode,['pingyi','zipao']);await press('skill');await step(52);
  await page.screenshot({path:'output/playwright/xiaohong-prism-'+mode+'.png'});
  await page.evaluate(()=>{
    const a=YuyueGame,m=a.match,e=m.entOf('geoPlane',0);
    Object.assign(m.shuttle,{x:e.x,y:1.6,z:e.z||0,vx:-8,vy:-1,vz:0,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1,isServe:false,selfToss:-1,ctl:null,shot:'drive'});m.rePred();
    window.prismPainted=[];window.oldPrismBall=YY.SkillFX.rainbowBall;
    YY.SkillFX.rainbowBall=function(...args){window.prismPainted.push(args.at(-1));return window.oldPrismBall(...args);};
  });
  await step(17);
  const launch=await page.evaluate(()=>{const m=YuyueGame.match;if(m.shuttle.rainbow?.o!==0||m.shuttle.lastHitter!==0)throw Error('No prism return');return m.shuttle.rainbow.start;});
  await page.screenshot({path:'output/playwright/xiaohong-rainbow-'+mode+'.png'});
  await step(110);
  report.push(await page.evaluate(({mode,launch})=>{const colors=[...new Set(window.prismPainted)];YY.SkillFX.rainbowBall=window.oldPrismBall;if(colors.length!==7)throw Error('Drawn colours '+colors);return{mode,launch,colors};},{mode,launch}));
  report.push(await page.evaluate(mode=>{
    const a=YuyueGame,Y=YY,m=a.match,r=a.R;
    const oldGlare=Y.SkillFX.prismGlare,oldThorns=Y.SkillFX.prismThorns,glare=[];let vines=0;
    Y.SkillFX.prismGlare=(g,t,w,h,region)=>{glare.push(region);return oldGlare(g,t,w,h,region);};
    Y.SkillFX.prismThorns=(...args)=>{vines++;return oldThorns(...args);};
    try{
      m.phase='rally';m.players[1].buff.prismGlare=1.2;m.players[1].buff.prismThorns=1.9;
      r.draw(m,{alpha:1,labels:['你',null]},0);
      if(glare.length||!vines)throw Error(mode+' caster visibility or vine effect');
      r.mirror=true;r.draw(m,{alpha:1,labels:[null,'你']},0);
      if(glare.length!==1||glare[0])throw Error(mode+' receiver glare');
      r.mirror=false;r.draw(m,{alpha:1,labels:['1号','2号']},0);
      if(glare.length!==2||!glare[1]||glare[1][2]*glare[1][3]>=r.W*r.H)throw Error(mode+' shared glare');
      return {mode,glareViews:glare.length,vines};
    }finally{r.mirror=false;Y.SkillFX.prismGlare=oldGlare;Y.SkillFX.prismThorns=oldThorns;}
  },mode));
 }
 await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.id='prism-art';canvas.width=1050;canvas.height=182;
   Object.assign(canvas.style,{position:'fixed',left:'0',top:'0',width:'1050px',height:'182px',zIndex:99999});document.body.appendChild(canvas);
   const g=canvas.getContext('2d');g.fillStyle='#132535';g.fillRect(0,0,1050,182);
   const ballContext = new Proxy(g,{get(target,key){
     if(key==='fillText'||key==='strokeText')throw Error('Prism draws a label on the ball');
     const value=target[key];return typeof value==='function'?value.bind(target):value;
   },set(target,key,value){target[key]=value;return true;}});
   YY.PRISM_SPECTRUM.forEach(({effect:label},i)=>{
     const x=i*150;g.fillStyle=i%2?'#1c3344':'#172c3d';g.fillRect(x,0,150,182);
     YY.SkillFX.rainbowBall(ballContext,x+97,74,-.17,21,.39,i);
     g.fillStyle=YY.PRISM_SPECTRUM[i].color;g.fillRect(x+61,130,28,2);
     g.font='600 15px system-ui';g.textAlign='center';g.fillStyle='#ecf3f2';g.fillText(label,x+75,157);
   });
 });
 await page.locator('#prism-art').screenshot({path:'output/playwright/xiaohong-prism-spectrum.png'});
 if(errors.length)throw Error(errors.join('\n'));return {errors,report};
}
