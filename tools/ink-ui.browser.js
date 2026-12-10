async page => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766');await page.waitForFunction(()=>window.GameGlobal?.YuyueGame?.ui);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const snap=async name=>{await frame();await page.screenshot({path:'output/playwright/ink-'+name+'.png'});};
  const show=async screen=>{await page.evaluate(screen=>GameGlobal.YuyueGame.show(screen),screen);await frame();};
  const click=async id=>{await frame();const p=await page.evaluate(id=>{const u=GameGlobal.YuyueGame.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(p.x,p.y);await frame();};
  for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
    await page.setViewportSize({width,height});await page.reload();await page.waitForFunction(()=>window.GameGlobal?.YuyueGame?.ui);await frame();
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.startAttract();a.teamPeek='xingxing';a.quick.opp='nan';});
    for(const s of ['menu','battle','ai','practice','drills','friend','duo','join','matchmaking','account','settings','help','story','journal','codex','gear','team','challenges']){await show(s);await snap(width+'-'+s);}
    await show('ai');await click('me-choose');await snap(width+'-roster');await click('roster-filter-技巧');await click('roster-bobo');await snap(width+'-roster-filter');await click('roster-cancel');
    await click('loadout');await snap(width+'-kit');await click('kit-cancel');
    await page.evaluate(()=>{const u=GameGlobal.YuyueGame.ui;u.openSkillInfo('yueliang');});await snap(width+'-skill');await click('skill-info-close');
    await click('match-format');await snap(width+'-format');await click('back');
    await show('account');await click('profile-tabs-history');await snap(width+'-history');await click('profile-tabs-achievements');await snap(width+'-honors');
    await show('gear');await click('gcat-tension');await snap(width+'-tension');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;a.net.player=0;a.net.status='connected';a.net.features=['gear-v1'];a.net.code='1234';a.roomState={phase:'lobby',revision:1,venue:'arena',rules:{...Y.matchFormat(7),skills:true},players:[{char:'xingxing',connected:true,identity:{nickname:'羽友',id:'YY123456'},gear:Y.Profile.gear('xingxing')},{char:'nan',connected:true,identity:{nickname:'球馆常客',id:'YY987654'},gear:Y.Profile.gear('nan')}]};a.show('lobby');});await snap(width+'-lobby');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.roomState.kind='matchmaking';a.roomState.confirmRemaining=48;a.show('matching');});await snap(width+'-ready');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.roomState=null;a.net.status='idle';a.net.roomKind=null;a.settings.courtMode='2d';a.startQuick();a.R.banner=null;});await snap(width+'-match-2d');
    await page.evaluate(()=>GameGlobal.YuyueGame.togglePause());await snap(width+'-pause');await click('layout-pause');await snap(width+'-controls');await click('back');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.quit();a.settings.courtMode='3d';a.startQuick();a.R.banner=null;});await snap(width+'-match-3d');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.result={title:'对局胜利',won:true,score:[7,3],names:['星星','老南'],stats:[{hits:29,perfect:8,smash:12,winners:7,errors:3},{hits:28,perfect:4,smash:7,winners:3,errors:7}],note:'下一场，继续挥拍。',seconds:90,longest:12};a.show('result');});await snap(width+'-result');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.quit();a.settings.courtMode='2d';a.startTraining();a.R.banner=null;});await snap(width+'-training-hud');
    await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.quit();a.startStage('0-1');if(a.dlg?.step?.intro)a.dlgFinish();if(a.dlg)a.dlg.progress=999;});await snap(width+'-dialog');
    await page.evaluate(()=>GameGlobal.YuyueGame.quit());
  }
  if(errors.length)throw Error(errors.join('\n'));
  return {viewports:4,errors};
}
