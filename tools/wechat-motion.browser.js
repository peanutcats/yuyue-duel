async page=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1000,height:500});
  await page.reload();await page.waitForFunction(()=>window.YuyueGame?.R?.nativeMotion);
  // Canvas controls have no DOM nodes; exercise the real touch hit rectangles.
  const click=async id=>{
    const b=await page.evaluate(id=>{const a=YuyueGame,u=a.ui;u.draw();const b=u.buttons.find(v=>v.id===id&&!v.disabled);if(!b)throw Error(id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);
    await page.mouse.click(b.x,b.y);
  };
  await page.evaluate(()=>YuyueGame.show('ai'));await click('ai-start');
  const serve=await page.evaluate(()=>{const a=YuyueGame,u=a.ui,b=u.controls.find(b=>b.action==='clear');return{x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale};});
  await page.mouse.click(serve.x,serve.y);await page.waitForFunction(()=>YuyueGame.match.phase==='rally');
  const input=await page.evaluate(()=>{const a=YuyueGame,u=a.ui,b=u.controls.find(b=>b.dir===1);return{x:u.originX+b.x*u.scale,y:u.originY+b.y*u.scale,start:a.match.players[0].x};});
  await page.mouse.move(input.x,input.y);await page.mouse.down();await page.waitForTimeout(280);await page.mouse.up();
  const moved=await page.evaluate(()=>YuyueGame.match.players[0].x);if(moved<=input.start+.1)throw Error('Movement input stalled');
  await page.evaluate(()=>{const a=YuyueGame;a.running=false;cancelAnimationFrame(a.raf);a.screen=null;a.settings.sound=false;YY.Audio.enabled=false;});
  // Use the authoritative cast path, then draw the native release sequence.
  const audit=await page.evaluate(()=>{
    const a=YuyueGame,Y=YY,R=a.R,report=[];
    for(const mode of ['2d','3d'])for(const c of Y.CHARS)for(const id of c.acts){
      const m=new (mode==='3d'?Y.Match3D:Y.Match)({looks:[Y.lookOf(c.id),Y.lookOf('lingfeng')],skills:[Y.skillSet(c.id,[id,c.acts.find(v=>v!==id)]),Y.skillSet('lingfeng')]});
      a.mode='local';a.match=m;a.practice=null;a.screen=null;a.paused=false;R.clearFx();R.time=0;
      const p=m.players[0];m.phase='rally';Object.assign(p,{x:-3,y:0,z:0,vx:0,vy:0,onGround:true,energy:100});
      if(id==='chuanmen')p.x=-1.5;if(id==='tafeng'){p.y=.7;p.onGround=false;}
      Object.assign(m.shuttle,{x:p.x+.6,y:2.2,z:0,vx:-4,vy:0,vz:0,speed:4,live:true,held:false,ctl:null,netHit:false,crossedNet:true,lastHitter:1,selfToss:-1,shot:'clear'});
      m.shuttle.path=Array.from({length:24},()=>[p.x+.6,2.2,-4,0]);m.events=[];
      const ok=m.useSkill(p,0,{aim:0});for(const e of m.events.splice(0))a.handleEvent(e,m);
      if(!ok)throw Error(mode+' failed '+id);
      for(let i=0;i<12;i++){m.step(Y.C.DT);for(const e of m.events.splice(0))a.handleEvent(e,m);R.draw(m,{noHud:true,alpha:1,labels:['1','2']},1/60);}
      report.push({mode,char:c.id,id,cast:R.nativeMotion.casts[0]?.id,pose:!!R.nativeMotion.actors[0]?.pose});
    }
    return report;
  });
  for(const mode of ['2d','3d']){
    await page.evaluate(mode=>{
      const a=YuyueGame,Y=YY,R=a.R,m=new (mode==='3d'?Y.Match3D:Y.Match)({looks:[Y.lookOf('xiaohong'),Y.lookOf('ranran')],skills:[Y.skillSet('xiaohong',['fanshe','zipao']),Y.skillSet('ranran',['hongxian','jiewang'])]});
      a.mode='local';a.match=m;a.practice=null;a.screen=null;R.clearFx();R.time=0;m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
      for(const p of m.players)p.energy=100;m.events=[];m.useSkill(m.players[0],0);m.useSkill(m.players[1],1);
      for(const e of m.events.splice(0))a.handleEvent(e,m);
      for(let i=0;i<7;i++)R.draw(m,{alpha:1,noHud:false,labels:['1号','2号']},1/60);
      a.ui.draw();
    },mode);
    await page.waitForTimeout(450);
    await page.evaluate(()=>{const a=YuyueGame;a.R.draw(a.match,{alpha:1,noHud:false,labels:['1号','2号']},0);a.ui.draw();});
    await page.screenshot({path:'output/playwright/wechat-motion-'+mode+'.png'});
  }
  // A reviewable contact sheet: each skill's load, release and follow-through.
  await page.evaluate(()=>{
    const a=YuyueGame,Y=YY,R=a.R,cv=document.createElement('canvas');cv.id='motion-atlas';cv.width=1440;cv.height=Y.CHARS.length*260;
    const g=cv.getContext('2d');g.fillStyle='#102525';g.fillRect(0,0,cv.width,cv.height);
    for(let row=0;row<Y.CHARS.length;row++){
      const c=Y.CHARS[row],m=new Y.Match({looks:[Y.lookOf(c.id),Y.lookOf('lingfeng')],skills:[Y.skillSet(c.id),Y.skillSet('lingfeng')]});m.phase='rally';m.shuttle.live=false;const p=m.players[0];
      for(let col=0;col<3;col++){
        const id=c.acts[col],clip=R.nativeMotion.clips[id],x=col*480,y=row*260;
        g.fillStyle=row%2?'#173333':'#142e2e';g.fillRect(x+2,y+2,476,256);
        g.fillStyle='#cbe8dc';g.font='bold 18px sans-serif';g.fillText(Y.lookOf(c.id).name+' · '+Y.SKILLS[id].name,x+18,y+26);
        g.font='12px sans-serif';g.fillStyle='#90b3ac';g.fillText(clip.label,x+18,y+49);
        for(let k=0;k<3;k++){
          R.clearFx();R.time=clip.duration*[.16,.34,.62][k];const n=R.nativeMotion;n.source=m;n.rendering=true;n.frame++;n.casts[0]={id,start:0,serial:1,stage:'cast',targets:[]};R.poseCache=new Map();
          const o=R.charOpts(p,m);g.save();g.translate(x+80+k*155,y+236);g.scale(80,-80);Y.drawCharacter(g,p,m.looks[0],o);g.restore();n.rendering=false;
        }
      }
    }
    cv.style.cssText='position:absolute;left:0;top:0;z-index:100;width:1440px;height:'+cv.height+'px';document.body.appendChild(cv);
  });
  await page.waitForTimeout(500);
  await page.locator('#motion-atlas').screenshot({path:'output/playwright/wechat-motion-all-skills.png'});
  await page.evaluate(()=>document.getElementById('motion-atlas').remove());
  if(errors.length)throw Error(errors.join('\n'));
  return {passed:true,casts:audit.length,roles:new Set(audit.map(r=>r.char)).size,moved:moved-input.start,errors};
}
