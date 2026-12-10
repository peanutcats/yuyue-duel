'use strict';

const report = error => console.warn('微信激励视频暂不可用', error?.errMsg || error?.message || error);

module.exports = function createCupRewardAd(platform, adUnitId) {
  const {wx} = platform;
  if (!adUnitId || typeof wx.createRewardedVideoAd !== 'function') return null;

  let ad, active;
  function finish(attempt, outcome) {
    if (active !== attempt) return;
    active = null;
    attempt.resolve(outcome);
  }
  function onClose(result) {
    if (active?.showing) finish(active, result?.isEnded === true ? 'completed' : 'incomplete');
  }
  function onError(error) {
    report(error);
    if (active?.shown) finish(active, 'failed');
  }

  try {
    ad = wx.createRewardedVideoAd({adUnitId});
    if (typeof ad?.show !== 'function' || typeof ad.onClose !== 'function') return null;
    ad.onClose(onClose);
    ad.onError?.(onError);
  } catch (error) {
    report(error);
    return null;
  }

  async function present(attempt, stillOnResult) {
    // Leave the result screen usable while the SDK loads. Check it again before a retry.
    const mayRetry = () => active === attempt && !platform.hidden() && stillOnResult();
    const show = () => {
      attempt.showing = true;
      return ad.show();
    };
    try {
      try {
        await show();
      } catch (_) {
        attempt.showing = false;
        if (!mayRetry()) return finish(attempt, 'cancelled');
        await ad.load();
        if (!mayRetry()) return finish(attempt, 'cancelled');
        await show();
      }
      attempt.shown = true;
    } catch (error) {
      if (active === attempt) {
        report(error);
        finish(attempt, 'failed');
      }
    }
  }

  return {
    get busy() { return !!active; },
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
        ad.offClose?.(onClose);
        ad.offError?.(onError);
        ad.destroy?.();
      } catch (error) { report(error); }
      ad = null;
    },
  };
};
