// Isolated browser verification of the native wx canvas app, with fake login.
async page=>{
  const base='http://127.0.0.1:8793';if(new URL(page.url()).origin!==base)throw Error('Requires the local fake-WeChat preview');
  const ctx=await page.context().browser().newContext({viewport:{width:844,height:390}}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    let value;Object.defineProperty(window,'wx',{configurable:true,get:()=>value,set:wx=>{
      value=wx;wx.login=o=>o.success({code:'native-browser'});wx.getSetting=o=>o.success({authSetting:{}});wx.checkSession=o=>o.success({});wx.createImage=()=>new Image();
      wx.request=o=>fetch(o.url,{method:o.method,headers:o.header,...(o.data?{body:JSON.stringify(o.data)}:{})}).then(async r=>o.success({statusCode:r.status,data:await r.json()})).catch(o.fail);
      wx.createUserInfoButton=o=>{const b=document.createElement('button');b.textContent=o.text;b.id='nativeUserInfo';Object.assign(b.style,{position:'fixed',zIndex:1000,...Object.fromEntries(Object.entries(o.style).map(([k,v])=>[k,typeof v==='number'&&!['borderWidth'].includes(k)?v+'px':v]))});document.body.append(b);return {onTap(fn){b.onclick=()=>fn({userInfo:{nickName:'小夏'},rawData:JSON.stringify({nickName:'小夏',avatarUrl:''}),signature:'82a87673c32ea173b6592dc36970556577544bec'});},destroy(){b.remove();}};};
    }});
  });
  try{
    await p.goto(base+'/?online=1');await p.waitForFunction(()=>!!window.YuyueGame);
    const click=async id=>{const point=await p.evaluate(id=>{const a=YuyueGame,u=a.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error('Missing button '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await p.mouse.click(point.x,point.y);};
    if(await p.evaluate(()=>!!YuyueGame.account.token))throw Error('First-time player should choose login');
    await click('cloud-account');
    await p.screenshot({path:'output/playwright/cloud-account/wechat-login.png',animations:'disabled',timeout:15000});
    await click('account-login');await p.waitForFunction(()=>YuyueGame.account.status==='synced');await p.locator('#nativeUserInfo').waitFor();
    await p.locator('#nativeUserInfo').click();await p.waitForFunction(()=>YuyueGame.account.user.nickname==='小夏');
    p.once('dialog',dialog=>dialog.accept('羽跃小夏'));await click('account-nickname');await p.waitForFunction(()=>YuyueGame.account.user.nickname==='羽跃小夏'&&!YuyueGame.ui.nicknameSaving);
    await p.screenshot({path:'output/playwright/cloud-account/wechat-profile.png',animations:'disabled',timeout:15000});
    p.once('dialog',dialog=>dialog.dismiss());await click('account-nickname');await p.waitForFunction(()=>!YuyueGame.ui.accountModal);
    if(await p.evaluate(()=>YuyueGame.account.user.nickname!=='羽跃小夏'))throw Error('Cancel changed nickname');
    await p.evaluate(()=>{YY.Profile.setStars('1-1',3);YY.Profile.setGear('ranran','racket','r_silk');});await p.waitForFunction(()=>YuyueGame.account.status==='synced'&&!YuyueGame.account.dirty);
    await p.evaluate(()=>YuyueGame.show('menu'));await p.waitForFunction(()=>!document.getElementById('nativeUserInfo'));
    await p.screenshot({path:'output/playwright/cloud-account/wechat-menu.png',animations:'disabled',timeout:15000});
    await p.reload();await p.waitForFunction(()=>YuyueGame.account.status==='synced'&&YY.Profile.stars('1-1')===3&&YuyueGame.account.user.nickname==='羽跃小夏');
    await click('cloud-account');await p.setViewportSize({width:667,height:375});await p.screenshot({path:'output/playwright/cloud-account/wechat-compact.png',animations:'disabled',timeout:15000});
    const buttons=await p.evaluate(()=>{const u=YuyueGame.ui;return u.buttons.map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,inBounds:b.x>=0&&b.y>=0&&b.x+b.w<=u.W&&b.y+b.h<=u.H}));});
    if(buttons.some(b=>!b.inBounds))throw Error('Clipped buttons: '+JSON.stringify(buttons));
    await p.goto(base+'/?online=1&safe=1');await p.waitForFunction(()=>YuyueGame.account.status==='synced');await click('cloud-account');await p.screenshot({path:'output/playwright/cloud-account/wechat-safe.png',animations:'disabled',timeout:15000});
    await p.setViewportSize({width:390,height:844});await p.waitForFunction(()=>YuyueGame.ui.isPortrait&&!document.getElementById('nativeUserInfo'));
    if(errors.length)throw Error(JSON.stringify(errors));return {ok:true,errors,buttons,scenes:['tap to login','authorized profile','edit and cancel nickname','automatic save','returning login','compact','safe area','portrait cleanup']};
  }finally{await ctx.close();}
}
