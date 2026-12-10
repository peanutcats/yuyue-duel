// Run with Playwright CLI against the isolated, fake-WeChat local preview.
// Production service login is intentionally never attempted by this script.
async page=>{
  if(new URL(page.url()).origin!=='http://127.0.0.1:8793')throw Error('Requires isolated fake-account preview on port 8793');
  await page.reload();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  await page.getByRole('button',{name:'微信云存档 进度随身携带 ↗'}).click();
  await page.getByRole('button',{name:'关联微信小游戏',exact:true}).click();
  await page.waitForFunction(()=>!!App.accountPair?.code);
  const link=await page.evaluate(()=>({code:App.accountPair.code,secret:App.accountPair.secret}));
  const login=await (await page.request.post('http://127.0.0.1:8793/api/account/login',{data:{code:'browser-check'}})).json();
  const headers={Authorization:'Bearer '+login.token};
  const initial=await page.evaluate(()=>{const d=YY.CloudSave.clean(null);d.profile.stages['1-1']=3;d.profile.stages['1-2']=2;d.profile.sel.char='ranran';d.settings.sound=false;return d;});
  await page.request.put('http://127.0.0.1:8793/api/account/save',{headers,data:{baseRevision:login.revision,save:initial}});
  await page.request.post('http://127.0.0.1:8793/api/account/link/confirm',{headers,data:{code:link.code}});
  await page.waitForFunction(()=>App.account.status==='synced'&&App.account.user&&YY.Profile.d.stages['1-1']===3);
  check((await page.locator('#accountId').textContent())===login.user.id,'public player id missing');
  await page.screenshot({path:'output/playwright/cloud-account/browser-synced.png',animations:'disabled',timeout:15000});
  await page.evaluate(()=>{YY.Profile.setStars('1-3',3);App.renderAccount();});
  await page.getByRole('button',{name:'立即同步',exact:true}).click();
  await page.waitForFunction(()=>App.account.status==='synced'&&!App.account.dirty);
  const synced=await (await page.request.get('http://127.0.0.1:8793/api/account/save',{headers})).json();check(synced.save.profile.stages['1-3']===3,'browser edit not persisted');
  const remote=JSON.parse(JSON.stringify(synced.save));remote.profile.stages['1-4']=1;
  await page.request.put('http://127.0.0.1:8793/api/account/save',{headers,data:{baseRevision:synced.revision,save:remote}});
  await page.evaluate(async()=>{YY.Profile.setStars('1-5',2);try{await App.account.sync();}catch(_){}App.renderAccount();});
  await page.locator('#accountConflict').waitFor({state:'visible'});
  await page.screenshot({path:'output/playwright/cloud-account/browser-conflict.png',animations:'disabled',timeout:15000});
  await page.locator('#accountLocalChoice').click();await page.waitForFunction(()=>App.account.status==='synced'&&!App.account.dirty);
  const local=await (await page.request.get('http://127.0.0.1:8793/api/account/save',{headers})).json();check(local.save.profile.stages['1-5']===2&&!local.save.profile.stages['1-4'],'conflict resolution did not preserve local branch');
  await page.getByRole('button',{name:'历史版本',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.account-history-row').length>0);
  check(await page.locator('.account-history-row').count()>=3,'history not visible');
  await page.reload();await page.waitForFunction(()=>App.account?.status==='synced'&&YY.Profile.d.stages['1-5']===2);
  await page.getByRole('button',{name:/微信云存档/}).click();
  await page.setViewportSize({width:844,height:390});await page.screenshot({path:'output/playwright/cloud-account/browser-phone.png',animations:'disabled',timeout:15000});
  check(await page.locator('#accountSync').isVisible(),'mobile sync action missing');
  const layout=await page.evaluate(()=>{const p=document.querySelector('.account-panel'),r=p.getBoundingClientRect();return {width:innerWidth,panelRight:r.right,panelLeft:r.left};});check(layout.panelLeft>=-1&&layout.panelRight<=layout.width+1,'account panel horizontal overflow');
  await page.setViewportSize({width:1280,height:720});
  const result={ok:true,playerId:login.user.id,revision:local.revision,history:await page.locator('.account-history-row').count(),errors};check(!errors.length,JSON.stringify(errors));console.log(JSON.stringify(result));
}
