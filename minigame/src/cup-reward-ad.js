'use strict';

const log = require('./ad-log');

module.exports = function createCupRewardAd(platform, adUnitId) {
  const {wx} = platform;
  if (!adUnitId || typeof wx.createRewardedVideoAd !== 'function') return null;

  let ad, active, fallback=false;
  function finish(attempt, outcome) {
    if (active !== attempt) return;
    const wasShowing = !!attempt.audioSuspended;
    active = null;
    if (wasShowing) platform.onAdClose?.();
    attempt.resolve(outcome);
  }
  function onLoad(res) {
    fallback=res?.useFallbackSharePage===true;
    if(fallback && active?.showing)active.fallback=true;
    if(ad)log('rewarded',fallback?'fallback-share':'loaded');
  }
  function onClose(result) {
    if (!active?.showing) return;
    if (active.left) return finish(active, 'cancelled');
    if (active.playbackError || active.fallback) return finish(active, 'failed');
    const outcome = result?.isEnded === true ? 'completed' : 'incomplete';
    log('rewarded', outcome);
    finish(active, outcome);
  }
  function onError(error) {
    log('rewarded', 'sdk-error', error);
    if (active?.showing) active.playbackError = true;
    if (active?.shown) finish(active, 'failed');
  }

  try {
    log('rewarded','create');
    ad = wx.createRewardedVideoAd({adUnitId,disableFallbackSharePage:true});
    if (typeof ad?.show !== 'function' || typeof ad.onClose !== 'function') return null;
    ad.onLoad?.(onLoad);
    ad.onClose(onClose);
    ad.onError?.(onError);
  } catch (error) {
    log('rewarded', 'create-failed', error);
    return null;
  }

  async function present(attempt, stillOnResult) {
    // Leave the result screen usable while the SDK loads. Check it again before a retry.
    const mayRetry = () => active === attempt && !attempt.noRetry && !platform.hidden() && stillOnResult();
    const show = () => {
      attempt.showing = true;
      attempt.playbackError = false;
      attempt.fallback=fallback;
      if(fallback)throw Error('需要视频广告');
      if (!attempt.audioSuspended) { attempt.audioSuspended = true; platform.onAdShow?.(); }
      log('rewarded','show-request');
      return ad.show();
    };
    try {
      try {
        await show();
      } catch (_) {
        attempt.showing = false;
        if (!mayRetry()) return finish(attempt, 'cancelled');
        log('rewarded','reload');
        await ad.load();
        if (!mayRetry()) return finish(attempt, 'cancelled');
        await show();
      }
      if (active === attempt) {
        attempt.shown = true;
        if (attempt.playbackError) finish(attempt, 'failed');
        else log('rewarded','shown');
      }
    } catch (error) {
      if (active === attempt) {
        log('rewarded', 'show-failed', error);
        finish(attempt, 'failed');
      }
    }
  }

  return {
    get busy() { return !!active; },
    cancelLoad() {
      if (active) active.noRetry = true;
      if (active && !active.showing) finish(active, 'cancelled');
    },
    leaveResult() {
      if (active) active.left = true;
      this.cancelLoad();
    },
    show(stillOnResult) {
      if (!ad || active || platform.hidden() || !stillOnResult()) return Promise.resolve('cancelled');
      return new Promise(resolve => {
        const attempt = active = {resolve};
        present(attempt, stillOnResult);
      });
    },
    destroy() {
      if (!ad) return;
      if (active) finish(active, 'cancelled');
      try {
        ad.offLoad?.(onLoad);
        ad.offClose?.(onClose);
        ad.offError?.(onError);
        ad.destroy?.();
      } catch (error) { log('rewarded', 'destroy-failed', error); }
      ad = null;
    },
  };
};
