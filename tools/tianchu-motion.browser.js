async page => {
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setViewportSize({width:900,height:540});await page.goto('http://127.0.0.1:8776/');await page.waitForFunction(()=>!!globalThis.GameGlobal?.YuyueGame);
 await page.evaluate(()=>{
  const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;Y.Profile.choose('char','lingfeng');a.setCourtMode('3d');a.startAI('easy',{opp:'tianchu'});a.ais=[];a.paused=true;
  const m=a.match,p=m.players[1],o=m.players[0];p.kit=Y.skillSet('tianchu',['jingxiang','shuizhong']);p.energy=100;Object.assign(p,{x:4.6,z:0});Object.assign(o,{x:-4.8,z:0});m.phase='rally';
  Object.assign(m.shuttle,{x:4,y:2.6,z:0,vx:-8,vy:5,vz:0,speed:9.4,live:true,held:false,lastHitter:1,crossedNet:false,netHit:false,ctl:null,selfToss:-1,isServe:false,shot:'clear'});m.rePred();m.inputs[1].move=0;m.inputs[1].strafe=0;m.useSkill(p,0,{aim:0});m.hitstop=0;
  a.R.clearFx();a.R.cutin=null;m.events.length=0;
  window.motionLabels=[];const fill=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(['真球','假球','虚影'].includes(text))window.motionLabels.push(text);return fill.call(this,text,...args);};
 });
 const samples=[];
 for(let frame=0;frame<48;frame++){
  samples.push(await page.evaluate(frame=>{const a=GameGlobal.YuyueGame,m=a.match,Y=GameGlobal.YY;if(frame)for(let i=0;i<5&&m.phase==='rally';i++)m.step(Y.C.DT);m.events.length=0;a.R.capture(m);a.R.cutin=null;a.render(0);a.ui.draw();return{frame,phase:m.phase,trueBall:{x:m.shuttle.x,y:m.shuttle.y,z:m.shuttle.z},decoys:m.entsOf('fake',1).map(e=>({x:e.x,y:e.y,z:e.z,age:e.age,pace:e.pace??1}))};},frame));
  await page.screenshot({path:`output/playwright/tianchu-motion-frames/frame-${String(frame).padStart(3,'0')}.png`});
 }
 const labels=await page.evaluate(()=>window.motionLabels);if(labels.length)throw Error('Identity marker drawn: '+labels);if(errors.length)throw Error(errors.join('\n'));
 if(!samples.some(q=>q.decoys.some(e=>e.pace<.3))||!samples.some(q=>q.decoys.some(e=>e.pace>1.5)))throw Error('Hesitation and catch-up missing');
 return{frames:samples.length,labels,errors,samples:samples.filter(q=>[0,8,16,24,32,40].includes(q.frame))};
}
