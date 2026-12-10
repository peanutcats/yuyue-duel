'use strict';
// 微信小游戏官方「评价与推荐」组件管理（支持预加载、事件监听与低版本基础库兼容）
const DEFAULT_OPENLINK = 'TWFRCqV5WeM2AkMXhKwJ03MhfPOieJfAsvXKUbWvQFQtLyyA5etMPabBehga950uzfZcH3Vi3QeEh41xRGEVFw';
const STORAGE_KEY = 'yuyue.recommend.state';

// pageManager.on 自基础库 3.8.6 起支持，低版本安全降级
function bindEvent(page, event, handler) {
  if (typeof page?.on !== 'function') return;
  try { page.on(event, handler); } catch (_) {}
}

function createRecommend(platform, openlink = DEFAULT_OPENLINK, hooks = {}) {
  const { wx } = platform, link = openlink || DEFAULT_OPENLINK;
  const isDevTools = () => !!hooks.isDevTools?.();
  const formatError = hooks.formatError || (() => '暂时无法打开推荐评价，请稍后重试');
  const saved = platform.read?.(STORAGE_KEY, null);
  let state = { recommended: saved?.recommended === true, updatedAt: Number.isFinite(saved?.updatedAt) ? saved.updatedAt : 0 };
  let current = null, loading = null, loaded = false, ready = false, opening = false, destroyed = false, showToken = 0;

  function persistState(recommended) {
    const previous = state.recommended;
    state = { recommended: !!recommended, updatedAt: Date.now() };
    platform.write?.(STORAGE_KEY, state);
    hooks.onStateChange?.(state.recommended, { previous, changed: previous !== state.recommended });
  }
  function reset(dispose = true) {
    const page = current;
    current = loading = null; loaded = ready = false;
    if (dispose && page) { try { page.destroy?.(); } catch (_) {} }
  }
  function attach(page) {
    bindEvent(page, 'ready', () => { if (current === page) ready = true; hooks.onReady?.(); });
    bindEvent(page, 'show', () => hooks.onShow?.());
    bindEvent(page, 'destroy', res => {
      if (current === page) reset(false);
      if (res && typeof res.isRecommended === 'boolean') persistState(res.isRecommended);
      hooks.onDestroy?.(res);
    });
    bindEvent(page, 'error', res => {
      console.warn('[微信推荐评价] error', res?.errCode, res?.errMsg || res);
      if (current === page && !opening) reset(true);
      hooks.onError?.(res);
    });
  }
  function ensureLoaded() {
    if (current && loaded) return Promise.resolve(current);
    if (loading) return loading;
    let page;
    try { page = wx.createPageManager(); } catch (error) { return Promise.reject({ __stage: 'createPageManager', error }); }
    if (!page) return Promise.reject({ __stage: 'createPageManager', error: { errCode: -2, errMsg: 'empty pageManager' } });
    current = page; loaded = ready = false;
    attach(page);
    let loadPromise;
    try { loadPromise = Promise.resolve(page.load({ openlink: link })); }
    catch (error) { if (current === page) reset(true); return Promise.reject({ __stage: 'load', error }); }
    loading = loadPromise.then(() => {
      if (destroyed || current !== page) return page;
      loaded = ready = true; loading = null;
      return page;
    }, error => {
      if (current === page) reset(true);
      throw { __stage: 'load', error };
    });
    return loading;
  }

  return {
    openlink: link,
    isSupported: () => typeof wx.createPageManager === 'function',
    isRecommended: () => state.recommended === true,
    isReady: () => ready,
    isOpening: () => opening,
    preload() {
      if (destroyed || !link || typeof wx.createPageManager !== 'function' || platform.hidden?.() || isDevTools()) return Promise.resolve(false);
      if (current && loaded) return Promise.resolve(true);
      return ensureLoaded().then(() => !destroyed && !!current && loaded, w => {
        const err = w?.__stage ? w.error : w;
        if (!isDevTools()) console.warn('[微信推荐评价] preload', err?.errCode, err?.errMsg || err?.message || err);
        return false;
      });
    },
    async show() {
      if (destroyed || opening || !link) return false;
      const inDevTools = isDevTools();
      if (typeof wx.createPageManager !== 'function') {
        platform.toast?.(formatError({ errCode: inDevTools ? -3 : -2 }, inDevTools));
        return false;
      }
      opening = true;
      const token = ++showToken;
      let stage = 'load';
      try {
        const page = await ensureLoaded();
        if (destroyed || token !== showToken || current !== page || platform.hidden?.() || hooks.shouldAbort?.()) return false;
        hooks.beforeShow?.();
        stage = 'show';
        await page.show({ openlink: link });
        return true;
      } catch (w) {
        const failedStage = w?.__stage || stage, error = w?.__stage ? w.error : w;
        if (destroyed || token !== showToken) return false;
        reset(true);
        if (/cancel/i.test(error?.errMsg || error?.message || '')) return false;
        console.warn('[微信推荐评价]', failedStage, error?.errCode, error?.errMsg || error?.message || error, error?.errInfo);
        platform.toast?.(formatError(error, inDevTools));
        return false;
      } finally {
        if (token === showToken) opening = false;
      }
    },
    cancel() { showToken++; opening = false; },
    destroy() { destroyed = true; showToken++; opening = false; reset(true); },
  };
}

createRecommend.DEFAULT_OPENLINK = DEFAULT_OPENLINK;
createRecommend.STORAGE_KEY = STORAGE_KEY;
module.exports = createRecommend;
