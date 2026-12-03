'use strict';

const roomKeys = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/;

function createSurface(emit) {
  const court = document.getElementById('web-court'), frame = document.getElementById('court-frame');
  const canvas = document.getElementById('game'), safe = document.getElementById('court-safe');
  const focusLayer = document.getElementById('court-focus'), orientation = document.getElementById('orientation-panel');
  const fullscreen = document.getElementById('fullscreen'), portraitReturn = document.getElementById('portrait-return');
  const coarse = matchMedia('(pointer: coarse)'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const activePointers = new Set(), focusButtons = new Map();
  let app, layout, forceLandscape = false, keyboard = !coarse.matches, mouse = null, focusKey = '';

  function syncLayout() {
    const portrait = coarse.matches && court.clientHeight > court.clientWidth;
    layout = portrait ? forceLandscape ? 'rotated' : 'portrait' : coarse.matches ? 'touch' : 'desktop';
    court.dataset.layout = layout;
    court.toggleAttribute('data-fullscreen', !!document.fullscreenElement);
    orientation.hidden = layout !== 'portrait';
    portraitReturn.hidden = layout !== 'rotated' || app?.screen == null;
    fullscreen.hidden = layout !== 'desktop' || !court.requestFullscreen || !!document.fullscreenElement && app?.screen == null;
    fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
  }

  function viewport() {
    const W = frame.clientWidth, H = frame.clientHeight, style = getComputedStyle(safe);
    const mobile = coarse.matches;
    const inset = side => mobile ? parseFloat(style['padding' + side]) || 0 : 0;
    return { W, H, dpr: devicePixelRatio || 1, left: inset('Left'), right: inset('Right'), top: inset('Top'), bottom: inset('Bottom') };
  }

  function localPoint(event) {
    const rect = frame.getBoundingClientRect();
    return layout === 'rotated' ? { x: event.clientY - rect.top, y: rect.right - event.clientX }
      : { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function resize() {
    const previousLayout = layout;
    syncLayout();
    const next = viewport(), prev = app?.ui?.v;
    if (prev && (layout !== previousLayout || Object.keys(next).some(key => prev[key] !== next[key]))) {
      activePointers.clear();
      mouse = null;
      emit('resize');
    }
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

  function onPointer(type, event) {
    if (type === 'pointerStart') {
      if (event.button !== 0 || layout === 'portrait') return;
      if (!activePointers.size) setKeyboard(event.pointerType === 'mouse');
      if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
      activePointers.add(event.pointerId);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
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
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !app?.ui) return;
    mouse = localPoint(event);
    const point = app.ui.point(mouse.x, mouse.y);
    app.input.steerKeyboardAim(point);
    if (event.target !== canvas) return;
    const clickable = app.ui.buttons.some(button => !button.disabled && button.h > 0 && app.ui.contains(button, point)) ||
      !app.screen && app.input.hit(point.x, point.y);
    canvas.style.cursor = app.input.keyAim ? 'crosshair' : clickable ? 'pointer' : '';
  });

  canvas.addEventListener('wheel', event => {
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
    app.ui.YY.Audio.retryMusicOnTouch();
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

  document.getElementById('landscape').addEventListener('click', () => {
    forceLandscape = true;
    resize();
  });
  portraitReturn.addEventListener('click', () => {
    forceLandscape = false;
    resize();
  });
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await court.requestFullscreen();
    } catch (_) { app.ui.P.toast('当前浏览器无法进入全屏'); }
  });
  document.addEventListener('fullscreenchange', resize);
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe(frame);
  syncLayout();

  function syncButtons(ui) {
    const playing = ui.app.screen == null, portrait = ui.isPortrait;
    portraitReturn.hidden = layout !== 'rotated' || playing;
    fullscreen.hidden = layout !== 'desktop' || !court.requestFullscreen || !!document.fullscreenElement && playing;
    const buttons = portrait ? [] : Array.from(new Map(ui.buttons
      .filter(b => !b.disabled && b.h > 0 && b.w > 0)
      .map(b => [b.id, b])).values());
    const key = JSON.stringify([ui.app.screen, ui.originX, ui.originY, ui.scale,
      buttons.map(b => [b.id, b.label, b.x, b.y, b.w, b.h])]);
    if (focusKey === key) return;
    focusKey = key;
    const ids = new Set(buttons.map(b => b.id));
    for (const [id, button] of focusButtons) {
      if (ids.has(id)) continue;
      button.remove();
      focusButtons.delete(id);
    }
    for (const b of buttons) {
      let button = focusButtons.get(b.id);
      if (!button) {
        button = document.createElement('button');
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
        focusButtons.set(b.id, button);
        focusLayer.append(button);
      }
      button.setAttribute('aria-label', b.label || b.id);
      const r = ui.screenRect(b);
      Object.assign(button.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    }
  }

  return {
    canvas, viewport, syncButtons, reducedMotion: () => reducedMotion.matches,
    usesKeyboard: () => keyboard,
    attach(value) { app = value; },
    keyboardAimPoint() {
      const p = mouse ? app.ui.point(mouse.x, mouse.y) : { x: app.ui.W / 2, y: app.ui.H / 2 };
      return { x: Math.min(app.ui.W - 14, Math.max(14, p.x)), y: Math.min(app.ui.H - 14, Math.max(14, p.y)) };
    },
  };
}

module.exports = { createSurface };
