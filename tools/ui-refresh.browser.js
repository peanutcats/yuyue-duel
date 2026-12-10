async page => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766');
  await page.waitForFunction(()=>window.GameGlobal?.YuyueGame?.ui);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const click=async id=>{await frame();const p=await page.evaluate(id=>{const u=GameGlobal.YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);await frame();};
  const show=async s=>{await page.evaluate(s=>GameGlobal.YuyueGame.show(s),s);await frame();};
  await page.setViewportSize({width:811,height:375});await frame();
  await page.evaluate(()=>{
    const Y=GameGlobal.YY,a=GameGlobal.YuyueGame;
    Y.Profile.choose('char','xingxing');a.quick.opp='nan';
    a.account.user={id:'YY2203E3791791E7F3',nickname:'腐丁花生',avatarUrl:''};a.account.token='preview-only';
    Y.AIChallenge.data.unlocked['first-win']=1;Y.AIChallenge.equip('first-win');
    Y.Profile.d.battles={total:20,wins:12,characters:{xingxing:{total:20,wins:12}},history:Array.from({length:20},(_,i)=>({won:i%3!==0,score:i%3!==0?[7,3]:[5,7],opponent:'球友 · 老南',opponentChar:'nan',char:'xingxing',court:'3d',mode:'ai',seconds:93+i,at:Date.now()-i*3600000,target:7,level:'hard',perfect:4,hits:29,longest:12}))};
  });
  for(const s of ['settings','ai','practice','team','friend','journal']){await show(s);await page.screenshot({path:'output/playwright/ui-refresh-'+s+'.png'});}
  await show('account');
  for(const tab of ['overview','history','characters','achievements']){await click('profile-tabs-'+tab);await page.screenshot({path:'output/playwright/ui-refresh-profile-'+tab+'.png'});}
  await click('account-equip-first-win');await click('account-equip-first-win');
  await click('back');
  for(const width of [667,932,1024]){
    await page.setViewportSize({width,height:width===1024?768:width===667?375:430});await frame();
    for(const s of ['settings','ai','practice','team','account']){await show(s);await page.screenshot({path:'output/playwright/ui-refresh-'+width+'-'+s+'.png'});}
  }
  if(errors.length)throw Error(errors.join('\n'));
  console.log(JSON.stringify({errors,screenshots:25}));
}
