'use strict';

const roomKeys = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/;

function createSurface(emit) {
  const court = document.getElementById('web-court'), frame = document.getElementById('court-frame');
  const canvas = document.getElementById('game'), safe = document.getElementById('court-safe');
  const focusLayer = document.getElementById('court-focus'), orientation = document.getElementById('orientation-panel');
  const fullscreen = document.getElementById('fullscreen'), portraitReturn = document.getElementById('portrait-return');
  const coarse = matchMedia('(pointer: coarse)'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const activePointers = new Set(), focusButtons = new Map();
  const requestFullscreen = court.requestFullscreen || court.webkitRequestFullscreen;
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fullScreenAllowed = requestFullscreen && (document.fullscreenEnabled !== false || court.webkitRequestFullscreen);
  let app, layout, forceLandscape = false, keyboard = !coarse.matches;
  let metrics, bounds, resizeFrame = 0, autoFullscreen = true;

  function syncLayout() {
    const portrait = coarse.matches && court.clientHeight > court.clientWidth;
    layout = portrait ? forceLandscape ? 'rotated' : 'portrait' : coarse.matches ? 'touch' : 'desktop';
    if (court.dataset.layout !== layout) court.dataset.layout = layout;
    orientation.hidden = layout !== 'portrait';
  }

  function measure() {
    const style = getComputedStyle(safe);
    const inset = side => parseFloat(style['padding' + side]) || 0;
    bounds = frame.getBoundingClientRect();
    return { W: frame.clientWidth, H: frame.clientHeight, dpr: devicePixelRatio || 1, left: inset('Left'), right: inset('Right'), top: inset('Top'), bottom: inset('Bottom') };
  }

  function viewport() { return metrics ||= measure(); }
  function refreshViewport() {
    cancelAnimationFrame(resizeFrame);resizeFrame=0;
    activePointers.clear();syncLayout();
    return metrics=measure();
  }

  function localPoint(event) {
    return layout === 'rotated' ? { x: event.clientY - bounds.top, y: bounds.right - event.clientX }
      : { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function resize() {
    resizeFrame = 0;
    const previousLayout = layout;
    syncLayout();
    const next = metrics = measure(), prev = app?.ui?.v;
    if (prev && (layout !== previousLayout || Object.keys(next).some(key => prev[key] !== next[key]))) {
      activePointers.clear();
      emit('resize', next);
    }
    if (app) syncTools(app.ui);
  }

  function queueResize() {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(resize);
  }

  function setKeyboard(value) {
    if (keyboard === value) return;
    keyboard = value;
    if (!app?.input) return;
    app.input.releaseAll();
    app.R.touch = !value;
    app.R.resize();
    app.ui.layoutControls();
    app.requestDraw();
  }

  function syncViewport() {
    if (!resizeFrame) return;
    cancelAnimationFrame(resizeFrame);
    resize();
  }

  function onPointer(type, event) {
    if (!app?.input || layout === 'portrait') return;
    if (type === 'pointerStart') {
      if (event.button !== 0) return;
      syncViewport();
      if (!activePointers.size) setKeyboard(event.pointerType === 'mouse');
      if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
      activePointers.add(event.pointerId);
      if (focusLayer.contains(document.activeElement)) document.activeElement.blur();
    } else if (!activePointers.has(event.pointerId)) return;
    if (type === 'pointerEnd' || type === 'pointerCancel') activePointers.delete(event.pointerId);
    const point = localPoint(event);
    if (event.cancelable) event.preventDefault();
    emit(type, { changedTouches: [{ identifier: event.pointerId, clientX: point.x, clientY: point.y }] });
  }

  canvas.addEventListener('pointerdown', event => onPointer('pointerStart', event));
  canvas.addEventListener('pointermove', event => onPointer('pointerMove', event));
  canvas.addEventListener('pointerup', event => onPointer('pointerEnd', event));
  canvas.addEventListener('pointercancel', event => onPointer('pointerCancel', event));
  canvas.addEventListener('lostpointercapture', event => onPointer('pointerCancel', event));
  court.addEventListener('contextmenu', event => { if (event.target.closest('#court-shell, #orientation-panel')) event.preventDefault(); });

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !app?.ui) return;
    const local = localPoint(event), point = app.ui.point(local.x, local.y);
    const clickable = app.ui.buttons.some(button => !button.disabled && button.h > 0 && app.ui.contains(button, point)) ||
      !app.screen && app.input.hit(point.x, point.y);
    canvas.style.cursor = clickable ? 'pointer' : '';
  });

  canvas.addEventListener('wheel', event => {
    if (!app?.ui) return;
    const ui = app.ui, local = localPoint(event), point = ui.point(local.x, local.y);
    const region = ui.regions.findLast(item => item.max && ui.contains(item, point));
    if (!region) return;
    event.preventDefault();
    const step = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? region.h : 1 / ui.scale;
    ui.scroll[region.id] = Math.max(0, Math.min(region.max, (ui.scroll[region.id] || 0) + event.deltaY * step));
    app.requestDraw();
  }, { passive: false });

  function joinKey(event) {
    const current = app.roomInput || '', char = event.key.toUpperCase();
    if (event.key === 'Enter' && roomKeys.test(current)) app.joinOnline(current);
    else if (event.key === 'Backspace') app.roomInput = current.slice(0, -1);
    else if (/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]$/.test(char)) app.roomInput = (current + char).slice(0, 4);
    else return false;
    app.requestDraw();
    return true;
  }

  window.addEventListener('keydown', event => {
    if (!app?.input || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest?.('dialog, input, textarea, select, [contenteditable="true"]')) return;
    if (['Enter', 'Space'].includes(event.code) && event.target instanceof HTMLButtonElement) return;
    if (app.screen === 'join' && !event.repeat && joinKey(event)) return event.preventDefault();
    if (app.inGame() && !app.screen && !activePointers.size && /^(?:Key|Arrow|Space|Numpad)/.test(event.code)) setKeyboard(true);
    if (emit('keyDown', event)) event.preventDefault();
  });

  window.addEventListener('keyup', event => {
    if (app?.input && emit('keyUp', event) && event.cancelable) event.preventDefault();
  });
  window.addEventListener('paste', event => {
    if (app?.screen !== 'join') return;
    const value = event.clipboardData?.getData('text').replace(/[ -]/g, '').trim().toUpperCase();
    if (roomKeys.test(value)) {
      event.preventDefault();
      app.roomInput = value;
      app.requestDraw();
    }
  });
  window.addEventListener('blur', () => {
    activePointers.clear();
    app?.input.releaseAll();
  });

  function enterFullscreen() {
    autoFullscreen = false;
    if (!fullScreenAllowed || fullscreenElement()) return Promise.resolve();
    try { return Promise.resolve(requestFullscreen.call(court, { navigationUI: 'hide' })); }
    catch (error) { return Promise.reject(error); }
  }
  function activate(event) {
    if (!app?.input || !event.isTrusted || event.target.closest?.('dialog')) return;
    if (event.type === 'keydown' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Escape')) return;
    app.ui.YY.Audio.unlock();
    // Let the click finish against the original viewport before fullscreen resizes it.
    if (event.type !== 'pointerdown' && autoFullscreen && layout !== 'portrait' && (event.type === 'keydown' || court.contains(event.target)) &&
        !event.target.closest?.('#court-tools') && navigator.userActivation?.isActive !== false) {
      enterFullscreen().catch(() => {});
    }
  }
  window.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse' && event.button === 0) activate(event); }, true);
  window.addEventListener('pointerup', event => { if (event.button === 0) activate(event); }, true);
  window.addEventListener('keydown', activate, true);
  court.addEventListener('click', activate, true);

  document.getElementById('landscape').addEventListener('click', () => {
    forceLandscape = true;
    resize();
    if (autoFullscreen) enterFullscreen().catch(() => {});
  });
  portraitReturn.addEventListener('click', () => {
    forceLandscape = false;
    resize();
  });
  fullscreen.addEventListener('click', async () => {
    try {
      if (fullscreenElement()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await enterFullscreen();
    } catch (_) { app.ui.P.toast('当前浏览器无法进入全屏'); }
  });
  document.addEventListener('fullscreenchange', queueResize);
  document.addEventListener('webkitfullscreenchange', queueResize);
  window.addEventListener('resize', queueResize);
  coarse.addEventListener?.('change', queueResize);
  new ResizeObserver(queueResize).observe(frame);
  syncLayout();

  function syncTools(ui) {
    const playing = !ui.app.screen, full = !!fullscreenElement();
    portraitReturn.hidden = layout !== 'rotated' || playing;
    fullscreen.hidden = layout === 'portrait' || playing || !fullScreenAllowed;
    const title = full ? '退出全屏' : '全屏';
    if (fullscreen.textContent !== title) fullscreen.textContent = title;
  }

  function syncButtons(ui) {
    syncTools(ui);
    if (!keyboard || ui.isPortrait) {
      if (focusButtons.size) { focusLayer.replaceChildren(); focusButtons.clear(); }
      return;
    }
    for (const entry of focusButtons.values()) entry.visible = false;
    for (const b of ui.buttons) {
      if (b.disabled || b.h <= 0 || b.w <= 0) continue;
      let entry = focusButtons.get(b.id);
      if (!entry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'court-focus-button';
        button.dataset.control = b.id;
        button.addEventListener('click', () => {
          const current = app.ui.buttons.findLast(item => item.id === b.id && !item.disabled);
          if (!current) return;
          ui.emitTap?.(current);
          ui.YY.Audio.click();
          current.onClick();
          app.requestDraw();
        });
        entry = { button };
        focusButtons.set(b.id, entry);
        focusLayer.append(button);
      }
      entry.visible = true;
      const label = b.label || b.id, r = ui.screenRect(b);
      const { button } = entry;
      if (entry.label !== label) { entry.label = label; button.setAttribute('aria-label', label); }
      if (!entry.rect || ['x', 'y', 'w', 'h'].some(k => r[k] !== entry.rect[k])) {
        entry.rect = r;
        Object.assign(button.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      }
    }
    for (const [id, entry] of focusButtons) {
      if (entry.visible) continue;
      entry.button.remove();
      focusButtons.delete(id);
    }
  }

  return {
    canvas, viewport, refreshViewport, syncButtons, reducedMotion: () => reducedMotion.matches,
    usesKeyboard: () => keyboard,
    attach(value) { app = value; syncButtons(app.ui); },
  };
}

module.exports = { createSurface };
