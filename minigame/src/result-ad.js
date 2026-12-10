'use strict';

const SHOW_INTERVAL = 3 * 60 * 1000;
const report = err => console.warn('微信插屏广告暂不可用', err?.errMsg || err?.message || err);

module.exports = function createResultAd(platform, adUnitId) {
  const { wx, now } = platform;
  if (!adUnitId || typeof wx.createInterstitialAd !== 'function') return null;

  let ad;
  try {
    ad = wx.createInterstitialAd({ adUnitId });
  } catch (err) { report(err); }
  if (!ad) return null;

  let ready = !ad.onLoad, busy = false, nextShowAt = 0;
  ad.onLoad?.(() => { ready = true; });
  ad.onError?.(report);
  return {
    async show() {
      if (!ad || busy || platform.hidden() || now() < nextShowAt) return;
      busy = true;
      try {
        // A late load is for a future break. Never show it over the next game.
        if (!ready) {
          if (ad.load) { await ad.load(); ready = true; }
          return;
        }
        ready = !ad.onLoad;
        await ad.show();
        nextShowAt = now() + SHOW_INTERVAL;
      } catch (err) { report(err); }
      finally { busy = false; }
    },
    destroy() {
      ad?.destroy?.();
      ad = null;
    },
  };
};
