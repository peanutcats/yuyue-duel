'use strict';

const log = require('./ad-log');

module.exports = function createResultNativeAd(platform, adUnitId) {
  if (!adUnitId || typeof platform.wx.createCustomAd !== 'function') return null;
  let redraw;
  let entry = null, result = null, slot = null, unavailableFor = null, destroyed = false;

  function dispose() {
    const old = entry;
    if(old?.timer)clearTimeout(old.timer);
    entry = null; // SDK callbacks can fire synchronously during destroy.
    try { old?.ad.destroy(); } catch (err) { log('result-native', 'destroy-failed', err); }
  }
  function skip(reason, error) {
    unavailableFor = result;
    result = slot = null;
    dispose();
    log('result-native', reason, error);
    redraw?.();
  }
  function fits(item) {
    // Some templates choose their own size. Use measured dimensions when exposed.
    const style = item.ad.style || {};
    const width = item.size?.width || style.realWidth || style.width;
    const height = item.size?.height || style.realHeight || style.height;
    return !(width > slot.width || height > slot.height);
  }
  async function present(item) {
    if (entry !== item || !slot || !item.loaded || item.state !== 'idle' || platform.hidden()) return;
    if (!fits(item)) return skip('size-mismatch');
    item.state = 'showing';
    // Reserve the entire scorecard, including while the SDK promise is in flight.
    result.nativeRequested = true;
    log('result-native','show-request');
    try {
      await item.ad.show();
      if (entry !== item) return;
      item.state = 'visible';
      log('result-native', 'shown');
    } catch (err) { if (entry === item) skip('show-failed', err); }
  }
  function hide() {
    result = slot = null;
    const item = entry;
    if (!item) return;
    // An uncancellable, pending show must never surface on the next screen.
    if (item.state === 'showing') return dispose();
    if (item.state !== 'visible') return;
    item.state = 'hiding';
    try {
      Promise.resolve(item.ad.hide()).then(() => {
        if (entry !== item) return;
        item.state = 'idle';
        if (item.ad.isShow?.()) dispose();
      }).catch(err => {
        if (entry === item) { dispose(); log('result-native', 'hide-failed', err); }
      });
    } catch (err) { dispose(); log('result-native', 'hide-failed', err); }
  }
  return {
    hide,
    noSpace(scorecard) {
      if(!scorecard.nativeNoSpace && unavailableFor!==scorecard && !scorecard.nativeRequested){
        scorecard.nativeNoSpace=true;
        log('result-native','no-space');
      }
      hide();
    },
    available(nextResult) { return !destroyed && unavailableFor !== nextResult; },
    place(nextResult, bounds, onUnavailable) {
      redraw = onUnavailable;
      if (destroyed || platform.hidden() || unavailableFor === nextResult) return hide();
      if (slot && result === nextResult && ['left','top','width','height'].every(k => slot[k] === bounds[k])) return;
      result = nextResult;
      slot = bounds;
      const {left, top, width} = bounds;
      try {
        if (entry?.state === 'hiding') dispose();
        if (entry) {
          // Position is mutable. Reuse a loaded view across result screens.
          Object.assign(entry.ad.style, {left, top});
          if (!fits(entry)) return skip('size-mismatch');
        } else {
          log('result-native','create');
          const ad = platform.wx.createCustomAd({adUnitId, adIntervals:90, style: {left, top, width, fixed:false}});
          const item = entry = {ad, loaded: !ad.onLoad, state: 'idle'};
          // A silent SDK must not leave an empty side panel on this and all future scorecards.
          if(!item.loaded){
            item.timer=setTimeout(()=>{
              if(entry===item&&!item.loaded)skip('load-timeout');
            },5000);
            item.timer?.unref?.();
          }
          ad.onLoad?.(() => {
            if (entry !== item) return;
            if(item.timer)clearTimeout(item.timer);
            item.loaded = true;
            log('result-native','loaded');
            if (slot && !fits(item)) return skip('size-mismatch');
            present(item);
          });
          ad.onResize?.(size => {
            if (entry !== item) return;
            item.size = size;
            if (slot && !fits(item)) skip('size-mismatch');
          });
          ad.onError?.(err => { if (entry === item) skip('sdk-error', err); });
          ad.onClose?.(() => { if (entry === item && result) skip('closed'); });
        }
        if (entry) present(entry);
      } catch (err) { skip('placement-failed', err); }
    },
    destroy() {
      destroyed = true;
      redraw = null;
      result = slot = unavailableFor = null;
      dispose();
    },
  };
};
