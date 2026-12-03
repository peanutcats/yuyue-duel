'use strict';

const createPlatform = require('../minigame/src/platform');

function showDialog(title) {
  const dialog = document.getElementById('court-dialog');
  if (dialog.open) throw new Error('请先完成当前操作');
  const body = document.getElementById('dialog-body'), actions = document.getElementById('dialog-actions');
  document.getElementById('dialog-title').textContent = title;
  body.replaceChildren();
  actions.replaceChildren();
  dialog.returnValue = '';
  dialog.showModal();
  return {
    body, actions,
    close: value => dialog.close(value),
    closed: new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true })),
  };
}

function action(label, onClick, primary = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (primary) button.className = 'court-primary';
  button.addEventListener('click', onClick);
  return button;
}

function paragraph(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

function modal({ title, content, editable, placeholderText, confirmText, cancelText, success, complete }) {
  const panel = showDialog(title);
  let field;
  if (editable) {
    field = document.createElement('input');
    field.value = content || '';
    field.placeholder = placeholderText || '';
    field.setAttribute('aria-label', placeholderText || title);
    field.autocomplete = 'off';
    panel.body.append(field);
  } else panel.body.append(paragraph(content));
  panel.actions.append(action(cancelText || '取消', () => panel.close('cancel')));
  const submit = document.createElement('button');
  submit.className = 'court-primary';
  submit.value = 'confirm';
  submit.textContent = confirmText || '确定';
  panel.actions.append(submit);
  field?.focus();
  panel.closed.then(value => {
    const result = { confirm: value === 'confirm', cancel: value !== 'confirm', content: field?.value || '' };
    try { success?.(result); } finally { complete?.(result); }
  });
}

function audioContext() {
  const audio = new Audio();
  audio.preload = 'auto';
  let startAt = 0, destroyed = false, onError;
  return {
    set src(value) { audio.src = new URL(value, document.baseURI).href; },
    get currentTime() { return audio.currentTime; },
    set startTime(value) { startAt = value; },
    set volume(value) { audio.volume = value; },
    set loop(value) { audio.loop = Boolean(value); },
    set playbackRate(value) { audio.playbackRate = value; },
    get playbackRate() { return audio.playbackRate; },
    seek(time) { audio.currentTime = time; },
    play() {
      if (startAt) { audio.currentTime = startAt; startAt = 0; }
      audio.play().catch(error => { if (!destroyed && error.name !== 'AbortError') onError?.(error); });
    },
    stop() { audio.pause(); audio.currentTime = 0; },
    onPlay: fn => audio.addEventListener('playing', fn),
    onEnded: fn => audio.addEventListener('ended', fn),
    onError(fn) { onError = fn; audio.addEventListener('error', fn); },
    destroy() { destroyed = true; audio.pause(); audio.removeAttribute('src'); audio.load(); },
  };
}

function socketTask(url) {
  const socket = new WebSocket(url);
  return {
    onOpen: fn => socket.addEventListener('open', fn),
    onMessage: fn => socket.addEventListener('message', fn),
    onClose: fn => socket.addEventListener('close', fn),
    onError: fn => socket.addEventListener('error', fn),
    send({ data, success, fail }) {
      if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 262144) return fail?.();
      try { socket.send(data); queueMicrotask(() => success?.()); } catch (error) { fail?.(error); }
    },
    close({ code = 1000 } = {}) { if (socket.readyState < WebSocket.CLOSING) socket.close(code); },
  };
}

function createBrowserPlatform(config, canvas) {
  const listeners = new Map();
  const emit = (name, value) => listeners.get(name)?.(value);
  const on = name => fn => listeners.set(name, fn);
  const toastEl = document.getElementById('court-toast');
  let toastTimer;
  const toast = title => {
    toastEl.textContent = title;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  };
  const getStorageSync = key => localStorage.getItem(key) ?? '';
  const setStorageSync = (key, value) => localStorage.setItem(key, value);

  const host = {
    createCanvas: () => document.createElement('canvas'),
    getStorageSync, setStorageSync,
    getLaunchOptionsSync: () => ({ query: { room: new URLSearchParams(location.search).get('matchRoom') } }),
    onTouchStart: on('pointerStart'), onTouchMove: on('pointerMove'), onTouchEnd: on('pointerEnd'), onTouchCancel: on('pointerCancel'),
    onKeyDown: on('keyDown'), onKeyUp: on('keyUp'),
    onHide: on('hide'), onShow: on('show'), onWindowResize: on('resize'), onNetworkStatusChange: on('network'),
    showModal: modal,
    showToast: ({ title }) => toast(title),
    vibrateShort: () => navigator.vibrate?.(12),
    createInnerAudioContext: audioContext,
    connectSocket: ({ url }) => socketTask(url),
  };

  const platform = createPlatform(host, config);
  platform.now = () => performance.now();
  platform.clockInfo = () => ({ unit: 'milliseconds', source: 'performance.now' });
  platform.share = async room => {
    const link = new URL(location.href);
    link.search = '';
    link.hash = '';
    if (room) link.searchParams.set('matchRoom', room);
    try {
      await navigator.clipboard.writeText(link.href);
      toast('邀请链接已复制');
    } catch (_) {
      const panel = showDialog('邀请好友');
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = link.href;
      input.setAttribute('aria-label', '邀请链接');
      panel.body.append(paragraph(room ? '房间码 ' + room + '。复制链接发给好友。' : '复制链接发给好友。'), input);
      panel.actions.append(action('完成', () => panel.close(), true));
      input.select();
    }
  };

  document.addEventListener('visibilitychange', () => emit(document.hidden ? 'hide' : 'show'));
  window.addEventListener('pagehide', () => { if (!platform.hidden()) emit('hide'); });
  window.addEventListener('pageshow', () => { if (platform.hidden() && !document.hidden) emit('show'); });
  window.addEventListener('offline', () => emit('network', { isConnected: false }));
  window.addEventListener('online', () => emit('network', { isConnected: true }));
  const unlock = () => {
    window.YY.Audio.init();
    window.YY.Audio.retryMusicOnTouch();
  };
  canvas.addEventListener('pointerdown', unlock);
  canvas.addEventListener('pointerup', unlock);
  return { platform, emit };
}

module.exports = { createBrowserPlatform, showDialog, action, paragraph };
