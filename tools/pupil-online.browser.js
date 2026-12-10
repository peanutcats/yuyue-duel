// Two isolated local SocketTask clients, actual room controls and a real server.
async page=>{
 const origin='http://127.0.0.1:8770',contexts=[],errors=[],result=[];
 const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const tap=async(p,id)=>{await frame(p);const q=await p.evaluate(id=>{const u=YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error(id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await p.mouse.click(q.x,q.y);await frame(p);};
 const make=async()=>{const c=await page.context().browser().newContext({viewport:{width:844,height:390},hasTouch:true});contexts.push(c);await c.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false});Object.defineProperty(document,'visibilityState',{get:()=>'visible'});});const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?online=1&safe=1');await p.waitForFunction(()=>!!window.YuyueGame?.ui);await p.evaluate(()=>{YY.Audio.enabled=false;YuyueGame.settings.music=false;});return p;};
 try{
  for(const mode of['2d','3d']){
   const a=await make(),b=await make();
   await a.evaluate(mode=>{const a=YuyueGame;YY.Profile.choose('char','pupil');YY.Profile.setKit('pupil',['dixia','huanzuo']);a.settings.courtMode=mode;a.settings.skills=true;return a.hostOnline();},mode);
   const code=await a.evaluate(()=>YuyueGame.net.code);await b.evaluate(code=>YuyueGame.joinOnline(code),code);
   await a.waitForFunction(()=>YuyueGame.roomState?.players.every(Boolean));await tap(a,'room-kit-1');
   if(!await a.evaluate(()=>YuyueGame.ui.picker.char==='pupil'&&YuyueGame.ui.picker.slot===1))throw Error('slot selection');
   await tap(a,'kit-slot-1');await tap(a,'pick-chuanmen');await tap(a,'kit-ok');
   for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.roomKit(0)[1]==='chuanmen');
   await a.screenshot({path:`output/playwright/pupil-room-${mode}.png`});
   await tap(b,'room-peek');if(!await b.evaluate(()=>YuyueGame.ui.picker.readOnly&&YuyueGame.ui.picker.char==='pupil'))throw Error('peer popup');
   await tap(b,'pick-info-kejian');await tap(b,'skill-info-close');await tap(b,'kit-ok');
   await tap(a,'room-ready');await tap(b,'room-ready');for(const p of[a,b])await p.waitForFunction(()=>YuyueGame.mode==='online');
   await a.waitForFunction(()=>!!YuyueGame.predictor?.state?.pp);
   const info=await a.evaluate(()=>({char:YuyueGame.onlineChars[0],power:YuyueGame.predictor.state.pp[0].st.power,kit:YuyueGame.onlineKits?.[0],mode:YuyueGame.onlineRules?.courtMode}));
   if(info.char!=='pupil'||!(info.power<1))throw Error('authority pupil stats '+JSON.stringify(info));
   result.push(info);await a.screenshot({path:`output/playwright/pupil-online-${mode}.png`});
   for(const p of[a,b])await p.evaluate(()=>YuyueGame.quit());
   for(const p of[a,b])await p.close();
  }
  if(errors.length)throw Error(errors.join('\n'));return{passed:true,result,errors};
 }finally{for(const c of contexts)await c.close();}
}
