'use strict';
const createClock = require('./clock');
const safeInsets = require('./safe-area');

module.exports = function createPlatform(wx, config) {
  let hidden = false;
  let storageError = null;
  const clock = createClock(wx);
  const now = clock.now;
  let lastViewport;
  function viewport(size) {
    let info = {};
    try { info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}; } catch (_) {}
    const validSize = s => s && Number.isFinite(s.windowWidth) && s.windowWidth > 0 && Number.isFinite(s.windowHeight) && s.windowHeight > 0;
    // Mini games report dimensions directly; also accept the nested preview shape.
    const dimensions = validSize(size?.size) ? size.size : validSize(size) ? size : validSize(info) ? info : null;
    if (!dimensions && lastViewport) return lastViewport;
    const W = dimensions?.windowWidth || 700, H = dimensions?.windowHeight || 380;
    const safe = safeInsets({ ...info, windowWidth:W, windowHeight:H });
    let capsule = null;
    try { capsule = wx.getMenuButtonBoundingClientRect?.(); } catch (_) {}
    const valid = capsule && [capsule.left,capsule.top,capsule.right,capsule.bottom].every(Number.isFinite)
      && capsule.left>W*.5 && capsule.right>capsule.left && capsule.right<=W+1
      && capsule.top>=0 && capsule.bottom>capsule.top && capsule.bottom<=H*.3;
    const cap = valid ? capsule : {left:W-104,right:W-12,top:12,bottom:44};
    // WeChat may add a native game button immediately left of its capsule.
    // Its hit area is not included in getMenuButtonBoundingClientRect().
    const nativeMenu = {left:Math.max(W*.5,cap.left-Math.max(44,cap.bottom-cap.top+10)-8),right:cap.right,top:cap.top,bottom:cap.bottom};
    let ratio = info.pixelRatio;
    if (!(Number.isFinite(ratio) && ratio > 0)) {
      ratio = lastViewport?.dpr;
      if (!ratio) {
        try { ratio = wx.getSystemInfoSync?.()?.pixelRatio; } catch (_) {}
      }
      if (!(Number.isFinite(ratio) && ratio > 0)) ratio = 1;
    }
    return lastViewport = { W, H, dpr: ratio, ...safe, capsule:valid?capsule:null, nativeMenu };
  }
  function reportStorageError(e) {
    storageError = e;
    console.warn('Local save failed', e?.errMsg || e?.message || e);
  }
  return {
    wx, now, viewport, clockInfo: clock.info,
    hidden: () => hidden,
    setHidden: value => { hidden = value; },
    createCanvas: () => wx.createCanvas(),
    getStorage(key) { try { const v = wx.getStorageSync(key); return v === '' || v == null ? null : String(v); } catch (e) { reportStorageError(e); return null; } },
    setStorage(key, value) { try { wx.setStorageSync(key, value); return true; } catch (e) { reportStorageError(e); return false; } },
    takeStorageError() { const error = storageError; storageError = null; return error; },
    read(key, fallback) { try { const raw = this.getStorage(key); return raw == null ? fallback : JSON.parse(raw); } catch (_) { return fallback; } },
    write(key, value) { return this.setStorage(key, JSON.stringify(value)); },
    toast(title) { wx.showToast?.({ title, icon: 'none', duration: 2200 }); },
    share(room) { wx.shareAppMessage?.({ title: room ? `羽跃对决｜房间 ${room}，等你来挑战` : config.shareTitle, query: room ? `room=${encodeURIComponent(room)}` : '', imageUrl: 'assets/images/icon.png' }); },
    vibrate(type = 'light') { wx.vibrateShort?.({ type, fail() {} }); },
    confirm(title, content, done) { wx.showModal({ title, content, confirmText: '确定', cancelText: '取消', success: r => { if (r.confirm) done(); } }); },
  };
};
