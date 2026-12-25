'use strict';
const createClock = require('./clock');
const safeInsets = require('./safe-area');
const {isWindow,sameSize}=require('./native-viewport');

module.exports = function createPlatform(wx, config) {
  const storagePrefix = config.storagePrefix || '';
  let hidden = false;
  let storageError = null;
  // Keep only the latest failed write per key. A later successful save wins.
  const pendingWrites = new Map();
  function setStorage(key, value) {
    try {
      wx.setStorageSync(storagePrefix + key, value);
      pendingWrites.delete(key);
      return true;
    } catch (error) {
      pendingWrites.set(key,value);
      reportStorageError(error);
      return false;
    }
  }
  const clock = createClock(wx);
  const now = clock.now;
  let host;
  const windowSize = info => isWindow(info?.windowWidth,info?.windowHeight)
    ? {W:info.windowWidth,H:info.windowHeight} : null;
  function measureWindow(event) {
    let info,legacy;
    try { info=wx.getWindowInfo?.(); } catch (_) {}
    if(!windowSize(info)){
      try { legacy=wx.getSystemInfoSync?.();if(windowSize(legacy))info=legacy; } catch (_) {}
    }
    info ||= {};
    if(host===undefined){
      try { host=wx.getDeviceInfo?.()?.platform||info.platform; } catch (_) {}
      if(!host){try{legacy||=wx.getSystemInfoSync?.();host=legacy?.platform;}catch(_){}}
      host ||= '';
    }
    if(!(Number.isFinite(info.pixelRatio)&&info.pixelRatio>0)){
      try{legacy||=wx.getSystemInfoSync?.();}catch(_){}
      if(legacy?.pixelRatio>0)info={...info,pixelRatio:legacy.pixelRatio};
    }
    let cap;
    try { cap=wx.getMenuButtonBoundingClientRect?.(); } catch (_) {}
    // screenWidth/Height may be in upright portrait order. They bound a
    // landscape *window*, which can be smaller on tablets and foldables.
    const long=Math.max(info.screenWidth,info.screenHeight),short=Math.min(info.screenWidth,info.screenHeight);
    const offered=event?.size||event;
    const sizeEvent=offered!=null && (offered.windowWidth!==undefined||offered.windowHeight!==undefined);
    return {window:windowSize(info),event:windowSize(offered),sizeEvent,info,cap,host,
      screen:isWindow(long,short)?{W:long,H:short}:null};
  }
  function windowLayout(sample,size,previous){
    const {W,H}=size,coherent=sameSize(size,sample.window);
    const sameOrientation=previous && (previous.W>previous.H)===(W>H);
    const previousInsets=sameOrientation?{left:previous.left,right:previous.right,top:previous.top,bottom:previous.bottom}:null;
    let safe=safeInsets({windowWidth:W,windowHeight:H,safeArea:coherent?sample.info.safeArea:null});
    if(safe.safeAreaSource==='fallback'&&previousInsets &&
        Object.values(previousInsets).every(n=>n<=Math.min(W,H)*.25)){
      safe={...previousInsets,safeAreaSource:'previous'};
    }
    const cap=sample.cap;
    const valid=coherent && cap && [cap.left,cap.right,cap.top,cap.bottom].every(Number.isFinite)
      && cap.left>W*.5 && cap.right>cap.left && cap.right<=W+1 && cap.top>=0 && cap.bottom>cap.top && cap.bottom<=H*.3;
    let capsule=valid?{left:cap.left,right:cap.right,top:cap.top,bottom:cap.bottom}:null;
    if(!capsule&&sameOrientation&&previous.capsule){
      const old=previous.capsule,dx=W-previous.W;
      capsule={left:old.left+dx,right:old.right+dx,top:old.top,bottom:old.bottom};
      if(capsule.left<=W*.5||capsule.bottom>H*.3)capsule=null;
    }
    const menu=capsule||{left:W-104,right:W-12,top:12,bottom:44};
    const nativeMenu={left:Math.max(W*.5,menu.left-Math.max(44,menu.bottom-menu.top+10)-8),
      right:menu.right,top:menu.top,bottom:menu.bottom};
    const ratio=(coherent||!previous)&&sample.info.pixelRatio;
    const dpr=Number.isFinite(ratio)&&ratio>0?ratio:previous?.dpr||1;
    return {W,H,dpr,...safe,capsule,nativeMenu};
  }
  function reportStorageError(e) {
    storageError = e;
    console.warn('Local save failed', e?.errMsg || e?.message || e);
  }
  return {
    wx, now, measureWindow, windowLayout, storagePrefix, clockInfo: clock.info,
    hidden: () => hidden,
    setHidden: value => { hidden = value; },
    createCanvas: () => wx.createCanvas(),
    getStorage(key) { try { const v = wx.getStorageSync(storagePrefix + key); return v === '' || v == null ? null : String(v); } catch (e) { reportStorageError(e); return null; } },
    setStorage,
    retryWrites() {
      for(const [key,value] of pendingWrites) if(!setStorage(key,value)) return false;
      return true;
    },
    removeStorage(key) {
      pendingWrites.delete(key);
      wx.removeStorageSync?.(storagePrefix+key);
    },
    takeStorageError() { const error = storageError; storageError = null; return error; },
    read(key, fallback) { try { const raw = this.getStorage(key); return raw == null ? fallback : JSON.parse(raw); } catch (_) { return fallback; } },
    write(key, value) { return this.setStorage(key, JSON.stringify(value)); },
    share(room) {
      if(!wx.shareAppMessage)return this.toast('请使用微信右上角菜单分享');
      try { wx.shareAppMessage({ title: room ? `羽跃对决｜房间 ${room}，等你来挑战` : config.shareTitle, query: room ? `room=${encodeURIComponent(room)}` : '', imageUrl: 'assets/images/icon.png' }); }
      catch (_) { this.toast('暂时无法分享，请稍后重试'); }
    },
    shareReward(opt = {}) {
      const title = opt.title || config.shareTitle;
      const query = opt.query || '';
      const imageUrl = opt.imageUrl || 'assets/images/icon.png';
      if (!wx.shareAppMessage) return this.toast('已生成分享文案，请使用微信右上角菜单分享');
      try {
        wx.shareAppMessage({ title, query, imageUrl });
      } catch (_) {
        this.toast('暂时无法分享，请稍后重试');
      }
    },
    vibrate(type = 'light') { wx.vibrateShort?.({ type, fail() {} }); },
  };
};
