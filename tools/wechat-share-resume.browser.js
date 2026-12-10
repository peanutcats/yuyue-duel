// Playwright CLI: native foreground/resize events with a transient share-sheet viewport.
async page=>{
 const errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  // The preview canvas fills a real landscape window while the native API
  // below reports the temporary share sheet. This makes stretching observable.
  localStorage.setItem('wx.yuyue.courtGuide.v3','{"seen":true,"steps":{}}');
  let host;Object.defineProperty(window,'wx',{configurable:true,get:()=>host,set:v=>{
   const read=v.getWindowInfo.bind(v);
   v.getDeviceInfo=()=>({platform:'ios'});
   v.getWindowInfo=()=>({...read(),pixelRatio:3,screenWidth:innerHeight,screenHeight:innerWidth});
   host=v;
  }});
 });
 for(const [width,height]of [[844,390],[932,430]]){
  await page.setViewportSize({width,height});await page.goto('http://127.0.0.1:8766/?safe=1');await page.waitForFunction(()=>!!window.YuyueGame?.ui);
  await page.evaluate(()=>{
   const a=YuyueGame,Y=YY;Y.Audio.enabled=false;a.settings.music=false;
   window.__shareWindow=wx.getWindowInfo.bind(wx);window.__windowOverride=null;window.__shares=[];
   wx.getWindowInfo=()=>__windowOverride||__shareWindow();wx.shareAppMessage=d=>__shares.push(d);
   a.net.code='PJNR';a.net.player=0;a.net.status='connected';a.net.lastReceived=performance.now();a.net.wake=()=>{};a.net.send=()=>true;
   a.net.features=['skills','ready-room-v1','skill-kit-v2','gear-v1','court3d-v1'];
   a.serverMessage({t:'room',room:'PJNR',phase:'lobby',revision:3,rules:{skills:true,courtMode:'2d',target:7},venue:'arena',wins:[0,0],players:[{char:'zhu',kit:['jiezou','tingyixia'],gear:Y.Profile.gear('zhu'),identity:{nickname:'测试玩家',id:'YY-TEST'},ready:false,connected:true},null]});a.ui.draw();
   window.__layout=()=>{const {R,ui:u}=a;return{W:R.W,H:R.H,dpr:R.dpr,scale:u.scale,x:u.originX,y:u.originY,w:u.W,h:u.H,bw:R.cv.width,bh:R.cv.height};};window.__shareBaseline=__layout();
  });
  await page.screenshot({path:`output/playwright/share-resume-${width}-before.png`});
  const tap=async id=>{const p=await page.evaluate(id=>{const u=YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error('Missing '+id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);};
  for(let cycle=0;cycle<3;cycle++){
   if(cycle===2){
    // Returning without sharing can itself produce a portrait report that
    // lives past the old deadline, then silently corrects with no resize.
    await page.evaluate(()=>{__wx.emit('hide',{});const a=YuyueGame;
     __windowOverride={...__shareWindow(),windowWidth:innerHeight,windowHeight:innerWidth};
     a.R.cv.width=innerHeight;a.R.cv.height=innerWidth;__wx.emit('show',{});
    });
    await page.waitForTimeout(3450);
    if(!await page.evaluate(()=>JSON.stringify(__layout())===JSON.stringify(__shareBaseline)))throw Error('plain app switch retained the wrong aspect ratio');
    await page.evaluate(()=>{__windowOverride=null;});
   }
   await tap('invite');
   if(cycle===1)await page.waitForTimeout(3350);
   await page.evaluate(()=>{
    __windowOverride={...__shareWindow(),windowWidth:innerHeight,windowHeight:innerWidth,safeArea:{left:0,top:59,right:innerHeight,bottom:innerWidth-34}};
    __wx.emit('resize',{windowWidth:innerHeight,windowHeight:innerWidth});
    if(JSON.stringify(__layout())!==JSON.stringify(__shareBaseline))throw Error('Share sheet changed layout before hide');
    if(__shares.length!==2){__wx.emit('hide',{});__wx.emit('show',{query:{}});}
    __wx.emit('resize',{windowWidth:innerHeight,windowHeight:innerWidth});
    if(JSON.stringify(__layout())!==JSON.stringify(__shareBaseline))throw Error('Immediate return scale changed');
   });
   await page.waitForTimeout(cycle===0?3250:180);
   if(!await page.evaluate(()=>JSON.stringify(__layout())===JSON.stringify(__shareBaseline)))throw Error('Portrait share metrics replaced landscape');
   await page.evaluate(()=>{__windowOverride={...__shareWindow(),pixelRatio:1,safeArea:{left:34,top:59,right:innerWidth-22,bottom:innerHeight-34}};});
   await page.waitForTimeout(230);
   await page.evaluate(()=>{__windowOverride=null;});
   await page.waitForTimeout(450);
   // A native canvas buffer can be reset after onShow, without another window event.
   await page.evaluate(()=>{YuyueGame.R.cv.width=innerWidth;YuyueGame.R.cv.height=innerHeight;YuyueGame.R.cv.style.width=innerHeight+'px';});await page.waitForTimeout(230);
   const state=await page.evaluate(()=>{
    const a=YuyueGame,layout=__layout();if(JSON.stringify(layout)!==JSON.stringify(__shareBaseline))throw Error('Layout did not recover: '+JSON.stringify(layout));
    const box=a.R.cv.getBoundingClientRect();
    if(box.width!==layout.W||box.height!==layout.H)throw Error('Visible canvas is stretched');
    if(a.screen!=='lobby'||a.net.code!=='PJNR'||a.roomState.players[0].char!=='zhu')throw Error('Room configuration lost');
    return{layout,screen:a.screen,room:a.net.code,shares:__shares.length};
   });results.push({width,cycle,...state});
  }
  await page.screenshot({path:`output/playwright/share-resume-${width}-after.png`});
  await tap('room-character');await page.waitForFunction(()=>!!YuyueGame.ui.characterPicker);
 }
 if(errors.length)throw Error(errors.join('\n'));return{passed:true,cycles:results.length,results,errors};
}
