'use strict';

const log = require('./ad-log');
const SHOW_INTERVAL = 90 * 1000;

module.exports = function createResultAd(platform, adUnitId) {
  const { wx, now } = platform;
  if (!adUnitId || typeof wx.createInterstitialAd !== 'function') return null;
  let ad;
  try {
    ad = wx.createInterstitialAd({ adUnitId });
  } catch (err) { log('interstitial', 'create-failed', err); }
  if (!ad) return null;

  let ready = !ad.onLoad, showing = false, showingSince = 0, nextShowAt = 0;
  let loading = null, lastLoadResult = null;
  const firstBreak = now() + 30000;
  function clearShowing() {
    if (!showing) return;
    showing = false; showingSince = 0;
    platform.onAdClose?.();
  }
  // The show promise resolves on display, not when the player closes the view.
  function onClose() { if(showing)log('interstitial','closed'); clearShowing(); }
  ad.onClose?.(onClose);
  function onLoad() {
    if (!ad) return;
    ready = true;
    log('interstitial','loaded');
    loading = null;
  }
  function onError(err) {
    if (!ad) return;
    ready = !ad.onLoad;
    clearShowing();
    loading = null;
    log('interstitial', 'sdk-error', err);
  }
  ad.onLoad?.(onLoad);
  ad.onError?.(onError);

  async function preload(result) {
    if (!ad || ready || showing || loading || platform.hidden() || !ad.load) return;
    if (result && result === lastLoadResult) return;
    lastLoadResult = result;
    const request = loading = {};
    try {
      log('interstitial','load-request');
      const pending = ad.load();
      if (!pending?.then && ad.onLoad) return; // Event-only SDK: wait for onLoad/onError.
      await pending;
      if (loading === request) onLoad();
    } catch (err) {
      if (loading === request) {
        loading = null;
        log('interstitial', 'load-failed', err);
      }
    }
  }

  return {
    preload,
    atRematchBreak(result) {
      if (showing && now() - showingSince > 120000) clearShowing();
      // Only use a ready creative at this exact transition. Do not stack a
      // native placement or a second interstitial on the same scorecard.
      if (!ad?.onClose || !ready || showing || platform.hidden() ||
          now() < Math.max(firstBreak, nextShowAt)) return false;
      this.show(result);
      return true;
    },
    async show(result) {
      if (!ad) return;
      if (showing && now() - showingSince > 120000) clearShowing();
      if (platform.hidden()) return log('interstitial', 'hidden');
      if (showing) return log('interstitial', 'busy');
      if (now() < Math.max(firstBreak, nextShowAt)) return log('interstitial', 'in-interval');
      if (!ready) {
        log('interstitial', 'not-ready-load');
        // A late load is inventory for a future break, never a deferred show.
        return preload(result);
      }
      ready = !ad.onLoad;
      showing = true;
      showingSince = now();
      platform.onAdShow?.();
      try {
        log('interstitial','show-request');
        await ad.show();
        if (!ad) return;
        nextShowAt = now() + SHOW_INTERVAL;
        log('interstitial', 'shown');
        // WeChat requests the next interstitial when the player closes this one.
      } catch (err) {
        clearShowing();
        if (ad) log('interstitial', 'show-failed', err);
      } finally { if (!ad?.onClose) clearShowing(); }
    },
    destroy() {
      clearShowing();
      const instance = ad;
      ad = loading = lastLoadResult = null;
      try {
        instance?.offLoad?.(onLoad);
        instance?.offClose?.(onClose);
        instance?.offError?.(onError);
        instance?.destroy?.();
      } catch (err) { log('interstitial', 'destroy-failed', err); }
    },
  };
};
