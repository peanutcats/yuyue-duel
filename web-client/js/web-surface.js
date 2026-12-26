'use strict';

const roomKeys = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/;

function createSurface(emit) {
  const court = document.getElementById('web-court'), frame = document.getElementById('court-frame');
  const canvas = document.getElementById('game'), safe = document.getElementById('court-safe');
  const focusLayer = document.getElementById('court-focus'), orientation = document.getElementById('orientation-panel');
  const tools = document.getElementById('court-tools');
  const fullscreen = document.getElementById('fullscreen'), portraitReturn = document.getElementById('portrait-return');
  const coarse = matchMedia('(pointer: coarse)'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const activePointers = new Set(), focusButtons = new Map();
  const requestFullscreen = court.requestFullscreen || court.webkitRequestFullscreen;
  const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fullScreenAllowed = requestFullscreen && (document.fullscreenEnabled !== false || court.webkitRequestFullscreen);
  let app, layout, forceLandscape = false, keyboard = !coarse.matches;
  let metrics, bounds, resizeFrame = 0, lastCursor = '', lastToolsVisible = false;
  let lastButtonsSignature = '';

  function syncVisualViewport() {
    const vv = window.visualViewport;
    if (!vv || !court?.style) return;
    if (vv.width > 0 && vv.height > 0) {
      court.style.setProperty?.('--vv-w', Math.round(vv.width) + 'px');
      court.style.setProperty?.('--vv-h', Math.round(vv.height) + 'px');
    }
  }

  function syncLayout() {
    syncVisualViewport();
    const w = court.clientWidth || window.innerWidth || 960;
    const h = court.clientHeight || window.innerHeight || 540;
    if (w >= h && forceLandscape) forceLandscape = false;
    const portrait = coarse.matches && h > w;
    layout = portrait ? (forceLandscape ? 'rotated' : 'portrait') : (coarse.matches ? 'touch' : 'desktop');
    if (court.dataset.layout !== layout) court.dataset.layout = layout;
    if (orientation) orientation.hidden = layout !== 'portrait';
  }

  function measureToolsCapsule(frameW, frameH) {
    if (!tools || !bounds) return null;
    const anyVisible = (fullscreen && !fullscreen.hidden) || (portraitReturn && !portraitReturn.hidden);
    if (!anyVisible || typeof tools.getBoundingClientRect !== 'function') return null;
    const tr = tools.getBoundingClientRect();
    if (!(tr.width > 8 && tr.height > 8)) return null;
    let left, right, top, bottom;
    if (layout === 'rotated') {
      left = tr.top - bounds.top;
      right = tr.bottom - bounds.top;
      top = bounds.right - tr.right;
      bottom = bounds.right - tr.left;
    } else {
      left = tr.left - bounds.left;
      right = tr.right - bounds.left;
      top = tr.top - bounds.top;
      bottom = tr.bottom - bounds.top;
    }
    if (right - left > frameW * 0.45 || bottom - top > frameH * 0.25 || left <= frameW * 0.5) return null;
    return {
      left: Math.max(frameW * 0.5, left),
      right: Math.min(frameW, right),
      top: Math.max(0, top),
      bottom: Math.min(frameH * 0.3, bottom),
    };
  }

  function measure() {
    const style = getComputedStyle(safe);
    const inset = side => parseFloat(style['padding' + side]) || 0;
    bounds = frame.getBoundingClientRect();
    const W = frame.clientWidth || Math.round(bounds.width) || 960;
    const H = frame.clientHeight || Math.round(bounds.height) || 540;
    const capsule = measureToolsCapsule(W, H);
    return { W, H, dpr: devicePixelRatio || 1, left: inset('Left'), right: inset('Right'), top: inset('Top'), bottom: inset('Bottom'), capsule };
  }

  function viewport() { return metrics ||= measure(); }
  function refreshViewport() {
    cancelAnimationFrame(resizeFrame); resizeFrame = 0;
    activePointers.clear(); syncLayout();
    return metrics = measure();
  }

  function ensureBounds() {
    if (!bounds || !(bounds.width > 0 && bounds.height > 0)) bounds = frame.getBoundingClientRect();
  }

  function localPoint(event) {
    ensureBounds();
    return layout === 'rotated'
      ? { x: event.clientY - bounds.top, y: bounds.right - event.clientX }
      : { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function sameCapsule(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.right - b.right) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.bottom - b.bottom) < 1;
  }

  function resize() {
    resizeFrame = 0;
    const previousLayout = layout;
    syncLayout();
    if (app) syncTools(app.ui, false);
    const next = metrics = measure(), prev = app?.ui?.v;
    const changed = prev && (
      layout !== previousLayout ||
      ['W', 'H', 'dpr', 'left', 'right', 'top', 'bottom'].some(key => prev[key] !== next[key]) ||
      !sameCapsule(prev.capsule, next.capsule)
    );
    if (changed) {
      activePointers.clear();
      emit('resize', next);
    }
  }

  function queueResize() {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(resize);
  }

  function setKeyboard(value) {
    if (keyboard === value) return;
    keyboard = value;
    if (!app?.input) return;
    if (!value && app.ui?.hoveredId) app.ui.hoveredId = null;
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
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      syncViewport();
      bounds = frame.getBoundingClientRect();
      if (!activePointers.size) setKeyboard(event.pointerType === 'mouse');
      if (event.isTrusted) try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
      activePointers.add(event.pointerId);
      if (focusLayer?.contains?.(document.activeElement)) document.activeElement.blur();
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
  court.addEventListener('contextmenu', event => { if (event.target.closest?.('#court-shell, #orientation-panel')) event.preventDefault(); });

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !app?.ui || layout === 'portrait') return;
    const ui = app.ui, local = localPoint(event), point = ui.point(local.x, local.y);
    let hovered = null;
    for (let i = ui.buttons.length - 1; i >= 0; i--) {
      const b = ui.buttons[i];
      if (!b.disabled && b.h > 0 && b.w > 0 && (!b.clipRegion || ui.contains(b.clipRegion, point)) && ui.contains(b, point)) {
        hovered = b;
        break;
      }
    }
    const clickable = !!hovered || (!app.screen && !!app.input.hit(point.x, point.y));
    const cursor = clickable ? 'pointer' : '';
    if (cursor !== lastCursor) {
      lastCursor = cursor;
      canvas.style.cursor = cursor;
    }
    const nextHover = hovered && !/-(block|scrim)$/.test(hovered.id) ? hovered.id : null;
    if (ui.hoveredId !== nextHover) {
      ui.hoveredId = nextHover;
      if (app.screen) app.requestDraw();
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (lastCursor) { lastCursor = ''; canvas.style.cursor = ''; }
    if (app?.ui?.hoveredId) {
      app.ui.hoveredId = null;
      if (app.screen) app.requestDraw();
    }
  });

  canvas.addEventListener('wheel', event => {
    if (!app?.ui || layout === 'portrait') return;
    const ui = app.ui, local = localPoint(event), point = ui.point(local.x, local.y);
    const region = ui.regions.findLast(item => item.max && ui.contains(item, point));
    if (!region) return;
    event.preventDefault();
    if (ui.scrollVel) ui.scrollVel[region.id] = 0;
    const step = event.deltaMode === 1 ? 22 : event.deltaMode === 2 ? region.h * 0.85 : 1 / ui.scale;
    const next = Math.max(0, Math.min(region.max, (ui.scroll[region.id] || 0) + event.deltaY * step));
    if (next !== (ui.scroll[region.id] || 0)) {
      ui.scroll[region.id] = next;
      app.requestDraw();
    }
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

  function handleMenuKey(event) {
    const ui = app.ui;
    if (!app.screen) return false;
    if (event.code === 'Escape') {
      if (ui.rewardCelebration) { ui.closeCelebration(); return true; }
      if (ui.activeDialog) { ui.closeDialog(); return true; }
      if (ui.info) { ui.info = null; app.requestDraw(); return true; }
      if (ui.characterPicker) { ui.characterPicker = null; app.requestDraw(); return true; }
      if (ui.picker) { ui.closeKitPicker(); return true; }
      if (ui.battleDetail) { ui.battleDetail = null; app.requestDraw(); return true; }
      if (ui.galleryPanel) { ui.galleryPanel = null; app.requestDraw(); return true; }
      if (ui.cupInfo) { ui.cupInfo = null; app.requestDraw(); return true; }
      if (ui.cupIntentOpen) { ui.cupIntentOpen = null; app.requestDraw(); return true; }
      if (ui.cupTrialScout) { ui.cupTrialScout = false; app.requestDraw(); return true; }
      if (app.screen === 'announcement') { ui.announcementTab = 'news'; app.closeAnnouncement(); return true; }
      if (app.screen === 'pause' || app.screen === 'trainer') { app.togglePause(); return true; }
      if (app.screen === 'help' && app.inGame()) { app.show('pause'); return true; }
      if (app.screen === 'controlEditor') { ui.closeControlEditor(false); return true; }
      if (app.screen === 'courtGuide' && !app.guideState?.required) { app.leaveOnboarding(); return true; }
      if (app.screen === 'result') { app.returnFromResult(); return true; }
      if (app.screen === 'menu') return false;
      const backBtn = ui.buttons.find(b => !b.disabled && (b.id === 'back' || b.id === 'skill-info-close'));
      if (backBtn) { ui.activateButton(backBtn); app.requestDraw(); return true; }
      app.back();
      return true;
    }
    if (event.code === 'Enter' && !event.repeat && ui.activeDialog && !ui.activeDialog.input) {
      ui.submitDialog(ui.activeDialog);
      return true;
    }
    const modalOpen = !!(ui.rewardCelebration || ui.activeDialog || ui.info || ui.characterPicker || ui.picker || ui.battleDetail || ui.galleryPanel);
    if (!modalOpen && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
      const step = event.code === 'ArrowRight' ? 1 : -1;
      if (app.screen === 'team') {
        const ordered = app.ui.YY.characterOrder();
        const cur = app.teamPeek || app.myChar();
        const idx = Math.max(0, ordered.indexOf(cur));
        const next = ordered[(idx + step + ordered.length) % ordered.length];
        app.teamPeek = next;
        ui.galleryEnter = ui.now;
        app.ui.YY.CharacterSprites?.load(ui.skinArtId(next), ['portrait', 'idle', 'expression'], 'high');
        app.requestDraw();
        return true;
      }
      if (app.screen === 'forge' && ui.forgeState && !ui.forgeState.picking) {
        const chars = app.ui.YY.CHARS;
        const idx = Math.max(0, chars.findIndex(c => c.id === ui.forgeState.hero));
        ui.browseSkins(chars[(idx + step + chars.length) % chars.length].id);
        app.requestDraw();
        return true;
      }
    }
    return false;
  }

  window.addEventListener('keydown', event => {
    if (!app?.input || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest?.('dialog, input, textarea, select, [contenteditable="true"]')) return;
    if (['Enter', 'Space'].includes(event.code) && event.target instanceof HTMLButtonElement) return;
    if (app.screen === 'join' && !event.repeat && joinKey(event)) return event.preventDefault();
    if (app.screen && !event.repeat && handleMenuKey(event)) return event.preventDefault();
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

  async function enterFullscreen() {
    if (!fullScreenAllowed || fullscreenElement()) return;
    try { await Promise.resolve(requestFullscreen.call(court, { navigationUI: 'hide' })); }
    catch (_) {}
  }

  function unlockAudioGesture(event) {
    if (!app?.input || !event.isTrusted || event.target.closest?.('dialog')) return;
    if (event.type === 'keydown' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Escape')) return;
    app.ui.YY.Audio.unlock();
  }
  window.addEventListener('touchstart', unlockAudioGesture, { capture: true, passive: true });
  window.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse' && event.button === 0) unlockAudioGesture(event); }, true);
  window.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse' || event.button === 0) unlockAudioGesture(event); }, true);
  window.addEventListener('keydown', unlockAudioGesture, true);
  court.addEventListener('click', unlockAudioGesture, true);

  document.getElementById('landscape')?.addEventListener('click', async () => {
    forceLandscape = true;
    resize();
    if (app?.ui) app.ui.YY.Audio.unlock();
    await enterFullscreen();
    try { await (typeof screen !== 'undefined' ? screen.orientation?.lock?.('landscape') : undefined); } catch (_) {}
    queueResize();
  });
  portraitReturn?.addEventListener('click', async () => {
    forceLandscape = false;
    try { if (typeof screen !== 'undefined') screen.orientation?.unlock?.(); } catch (_) {}
    if (fullscreenElement()) {
      try { await (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } catch (_) {}
    }
    resize();
  });
  fullscreen?.addEventListener('click', async () => {
    try {
      if (fullscreenElement()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await enterFullscreen();
    } catch (_) { app?.ui?.P?.toast('当前浏览器无法切换全屏'); }
  });
  document.addEventListener('fullscreenchange', queueResize);
  document.addEventListener('webkitfullscreenchange', queueResize);
  window.addEventListener('resize', queueResize);
  window.addEventListener('orientationchange', queueResize);
  window.visualViewport?.addEventListener('resize', queueResize);
  window.visualViewport?.addEventListener('scroll', queueResize);
  coarse.addEventListener?.('change', queueResize);
  new ResizeObserver(queueResize).observe(frame);
  syncLayout();

  function syncTools(ui, scheduleResize = true) {
    const playing = !ui.app.screen, full = !!fullscreenElement();
    if (portraitReturn) portraitReturn.hidden = layout !== 'rotated' || playing;
    if (fullscreen) {
      fullscreen.hidden = layout === 'portrait' || playing || !fullScreenAllowed;
      const title = full ? '退出全屏' : '全屏';
      if (fullscreen.textContent !== title) fullscreen.textContent = title;
      fullscreen.setAttribute?.('aria-pressed', full ? 'true' : 'false');
    }
    const visible = !!(fullscreen && !fullscreen.hidden) || !!(portraitReturn && !portraitReturn.hidden);
    if (visible !== lastToolsVisible) {
      lastToolsVisible = visible;
      if (scheduleResize) queueResize();
    }
  }

  function syncButtons(ui) {
    syncTools(ui);
    if (!keyboard || ui.isPortrait) {
      if (focusButtons.size) { focusLayer.replaceChildren(); focusButtons.clear(); lastButtonsSignature = ''; }
      return;
    }
    // Avoid DOM style thrashing during active drag/scroll momentum frames.
    const scrolling = ui.pointers.size > 0 || (ui.scrollVel && Object.values(ui.scrollVel).some(v => Math.abs(v) > 2));
    if (scrolling) return;

    let sig = '';
    const active = [];
    for (const b of ui.buttons) {
      if (b.disabled || b.h <= 0 || b.w <= 0 || /-(block|scrim)$/.test(b.id)) continue;
      const r = ui.screenRect(b);
      const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
      const label = b.label || b.id;
      sig += `${b.id}:${label}:${x},${y},${w},${h};`;
      active.push({ b, label, x, y, w, h });
    }
    if (sig === lastButtonsSignature) return;
    lastButtonsSignature = sig;

    for (const entry of focusButtons.values()) entry.visible = false;
    for (const { b, label, x, y, w, h } of active) {
      let entry = focusButtons.get(b.id);
      if (!entry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'court-focus-button';
        button.dataset.control = b.id;
        button.addEventListener('click', () => {
          const current = app.ui.buttons.findLast(item => item.id === b.id && !item.disabled);
          if (!current) return;
          ui.activateButton ? ui.activateButton(current) : (ui.emitTap?.(current), ui.YY.Audio.click(), current.onClick());
          app.requestDraw();
        });
        entry = { button };
        focusButtons.set(b.id, entry);
        focusLayer.append(button);
      }
      entry.visible = true;
      const { button } = entry;
      if (entry.label !== label) { entry.label = label; button.setAttribute('aria-label', label); }
      if (!entry.rect || entry.rect.x !== x || entry.rect.y !== y || entry.rect.w !== w || entry.rect.h !== h) {
        entry.rect = { x, y, w, h };
        button.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        button.style.width = w + 'px';
        button.style.height = h + 'px';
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
    attach(value) { app = value; syncTools(app.ui); resize(); syncButtons(app.ui); },
  };
}

module.exports = { createSurface };
