'use strict';

// Non-blocking housekeeping. A pending update must never interrupt a game,
// an ad, or a progress choice. Recheck the screen after asynchronous work.
module.exports = function sessionHealth(app, platform, version) {
  const {wx}=platform, account=app.account;
  let manager, ready=false, prompting=false, nextCheck=0, recovering=false, dialogOpen=false;
  const idle=()=>app.running && !platform.hidden() && !app.inGame() && !app.story &&
    ['menu','battle','ai','friend','tournament','settings'].includes(app.screen) &&
    !app.guideCue && !app.cupReveal && !app.ui.activeDialog && !app.ui.picker &&
    !app.ui.characterPicker && !app.nativeViewport?.interrupted && !app.adActive &&
    !platform.cupRewardAd?.busy && app.net.status==='closed' &&
    !account.pending && !account.conflict && !account.logging && !account.writing;
  function checkUpdate(now) {
    if (!ready || prompting || now<nextCheck || !idle()) return;
    if (account.dirty && (account.token || account.user)) {
      if(!account.token || account.timer)return;
      nextCheck=now+5000;
      account.flush().catch(()=>{});
      return;
    }
    if (account.cacheError || app.storageFailed) return;
    prompting=true;
    const end=()=>{prompting=false;};
    try {
      wx.showModal({
        title:'发现新版本',content:'进度已保存，是否重启更新？',
        confirmText:'立即重启',cancelText:'稍后',
        success:res=>{
          end();
          if (!res?.confirm) {ready=false;return;}
          if (!idle() || account.dirty && (account.token || account.user) || account.cacheError || app.storageFailed) return;
          ready=false;
          manager.applyUpdate();
        },
        fail:()=>{end();nextCheck=now+60000;},
      });
    } catch (_) {end();ready=false;}
  }
  if (!platform.web && wx.getUpdateManager && wx.showModal) {
    try {
      manager=wx.getUpdateManager();
      manager?.onUpdateReady?.(()=>{ready=true;});
    } catch (_) {}
  }

  function recover(err) {
    // If draw failed after advancing its deadline, the next RAF would skip
    // rendering and incorrectly count as a successful recovery.
    app.requestDraw();
    const n=++app.frameErrors;
    if (n===1) {
      const message=String(err?.message||err).slice(0,200);
      app.telemetry.error('frame_error',message);
      app.telemetry.event('frame_error',{version,mode:app.mode,screen:app.screen||'court'});
      console.error('[yuyue:frame]',message);
    }
    if (n===3) {
      try {app.releaseCaches();app.R.reducedEffects=true;} catch (_) {}
    }
    if(n<10 || recovering)return;
    recovering=true;
    try {app.input.releaseAll();} catch (_) {}
    const retry=()=>{
      if(!app.running)return;
      app.frameErrors=0;
      app.last=platform.now();
      app.acc=0;
      app.requestDraw();
    };
    // If the system dialog is unavailable, retry at a low rate. Keep the
    // network heartbeat alive even when the failing renderer is suspended.
    try {
      if(!wx.showModal)return;
      dialogOpen=true;
      wx.showModal({title:'画面加载异常',content:'已降低画质。可重试当前画面，或返回大厅。联机中离开将按退赛处理。',
        confirmText:'重试',cancelText:'回大厅',
        fail:()=>{dialogOpen=false;},
        success:r=>{
          dialogOpen=false;
          if(!app.running)return;
          if(r?.cancel){app.quit();app.show('menu');}
          retry();
        }});
    }catch(_){dialogOpen=false;}
  }
  let retryAt=0;
  function throttled(now){
    if(app.frameErrors<10)return false;
    if(!dialogOpen && now>=retryAt){
      retryAt=now+Math.min(5000,250*2**Math.min(5,app.frameErrors-10));
      return false;
    }
    if(app.net.status!=='closed' && now>=(app.nextNetworkAt||0)){
      app.nextNetworkAt=now+100;
      try{app.net.update();}catch(_){}
    }
    return true;
  }
  return {checkUpdate,recover,throttled,healthy(){app.frameErrors=0;recovering=false;retryAt=0;}};
};
