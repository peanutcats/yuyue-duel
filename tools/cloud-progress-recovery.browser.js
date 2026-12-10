async page=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:844,height:390});await page.reload();await page.waitForFunction(()=>window.YuyueGame?.ui);
 await page.evaluate(()=>{const a=YuyueGame;a.running=false;cancelAnimationFrame(a.raf);a.settings.sound=false;YY.Audio.enabled=false;wx.showModal=()=>{throw Error('Native modal unavailable');};
  const c=a.account,Y=YY;c.enabled=true;c.token='preview-session';c.user={id:'YY1234567890ABCDEF',nickname:'球友小夏',avatarUrl:''};c.revision=1;c.dirty=true;
  Y.Profile.d.stages['1-1']=3;let remote={user:c.user,revision:2,save:Y.CloudSave.clean(null)};remote.save.profile.stages['1-1']=1;remote.save.profile.stages['1-2']=3;c.setConflict(remote);
  c.request=async(path,method='GET',data)=>{if(method==='PUT')remote={...remote,save:data.save,revision:remote.revision+1};return remote;};
  a.net.getSession=()=>c.authToken();a.net.open=function(){this.status='connected';this.code='ABCD';this.player=0;this.features=['ready-room-v1','court3d-stick-v2'];a.roomState={phase:'lobby',revision:1,venue:'arena',venueChoice:'random',rules:{target:7,courtMode:'2d',skills:true},players:[{char:'dingding',ready:false,connected:true,identity:c.user},null]};this.resolve?.('ABCD');this.resolve=this.reject=null;};
  a.show('account');a.ui.draw();
 });
 const click=async id=>{const p=await page.evaluate(id=>{const u=YuyueGame.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error(id);return{x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);await page.evaluate(()=>YuyueGame.ui.draw());};
 await click('account-progress');await page.screenshot({path:'output/playwright/cloud-progress-choice.png'});
 const visible=await page.evaluate(()=>{const u=YuyueGame.ui;return {selected:u.progressChoice.selected,confirmDisabled:u.buttons.find(b=>b.id==='progress-confirm').disabled};});if(visible.selected!==null||!visible.confirmDisabled)throw Error('default resolution is not allowed');
 await click('progress-cancel');await page.evaluate(async()=>{await YuyueGame.hostOnline();YuyueGame.ui.draw();});await click('progress-local');await page.screenshot({path:'output/playwright/cloud-progress-selected.png'});
 await click('progress-confirm');await page.waitForFunction(()=>YuyueGame.screen==='lobby');await page.evaluate(()=>YuyueGame.ui.draw());await page.screenshot({path:'output/playwright/cloud-progress-room.png'});
 const result=await page.evaluate(()=>({screen:YuyueGame.screen,conflict:!!YuyueGame.account.conflict,status:YuyueGame.account.status,stars:YY.Profile.d.stages['1-1']}));if(result.conflict||result.stars!==3)throw Error('wrong progress');
 if(errors.length)throw Error(errors.join('\n'));return {errors,visible,result};
}
