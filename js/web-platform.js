'use strict';

const createPlatform = require('../minigame/src/platform');
const createWebAudio = require('./web-audio');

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

function createBrowserPlatform(config) {
  const listeners = new Map();
  const emit = (name, value) => listeners.get(name)?.(value);
  const on = name => fn => listeners.set(name, fn);
  const audio = createWebAudio();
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
  const removeStorageSync = key => localStorage.removeItem?.(key);
  const queryParams = () => {
    const q = new URLSearchParams(location.search);
    return {
      room: q.get('matchRoom') || q.get('room') || undefined,
      rally: q.get('rally') || undefined,
      from: q.get('from') || undefined,
      booking: q.get('booking') || undefined,
    };
  };

  const host = {
    createCanvas: () => document.createElement('canvas'),
    createImage: () => (typeof Image === 'function' ? new Image() : null),
    getStorageSync, setStorageSync, removeStorageSync,
    getLaunchOptionsSync: () => ({ query: queryParams() }),
    onTouchStart: on('pointerStart'), onTouchMove: on('pointerMove'), onTouchEnd: on('pointerEnd'), onTouchCancel: on('pointerCancel'),
    onKeyDown: on('keyDown'), onKeyUp: on('keyUp'),
    onHide: on('hide'), onShow: on('show'), onWindowResize: on('resize'), onNetworkStatusChange: on('network'),
    onError: on('globalError'), offError: () => listeners.delete('globalError'),
    onUnhandledRejection: on('globalRejection'), offUnhandledRejection: () => listeners.delete('globalRejection'),
    onKeyboardInput:on('textInput'),offKeyboardInput:()=>listeners.delete('textInput'),
    onKeyboardComplete:on('textDone'),offKeyboardComplete:()=>listeners.delete('textDone'),
    showKeyboard({defaultValue,maxLength}){
      this.hideKeyboard();
      const input=this.textField=document.createElement('input');
      input.value=defaultValue;input.maxLength=maxLength;input.setAttribute('aria-label','编辑游戏文本');
      input.style.cssText='position:fixed;left:50%;top:50%;width:1px;opacity:0;pointer-events:none;font-size:16px';
      // Keep the field inside the court while the first gesture enters fullscreen.
      (document.getElementById('web-court')||document.body).append(input);
      input.oninput=()=>emit('textInput',{value:input.value});
      input.onblur=()=>{const value=input.value;this.hideKeyboard();emit('textDone',{value});};
      input.onkeydown=e=>{e.stopPropagation();if(!e.isComposing&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();input.blur();}};
      input.focus({preventScroll:true});input.select();
    },
    hideKeyboard(){if(this.textField){this.textField.onblur=null;this.textField.remove();this.textField=null;}},
    showToast: ({ title }) => toast(title),
    vibrateShort: () => (typeof navigator !== 'undefined' ? navigator.vibrate?.(12) : undefined),
    ...audio,
    connectSocket: ({ url }) => socketTask(url),
  };

  const platform = createPlatform(host, config);
  platform.now = () => performance.now();
  platform.clockInfo = () => ({ unit: 'milliseconds', source: 'performance.now' });

  async function shareLink({ title, text, params, dialogTitle, toastText }) {
    const link = new URL(location.href);
    link.search = '';
    link.hash = '';
    for (const [k, v] of Object.entries(params || {})) {
      if (v != null && v !== '') link.searchParams.set(k, String(v));
    }
    const shareBody = text ? `${text} ${link.href}` : link.href;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (coarse && typeof nav?.share === 'function') {
      try {
        await nav.share({ title: title || config.shareTitle || '羽跃对决', text: text || title || '', url: link.href });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await nav.clipboard.writeText(shareBody);
      toast(toastText || '链接已复制，快发给好友吧');
    } catch (_) {
      const panel = showDialog(dialogTitle || '分享给好友');
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = shareBody;
      input.setAttribute('aria-label', dialogTitle || '分享链接');
      panel.body.append(paragraph(text || '复制下方链接发给好友即可一起游玩。'), input);
      panel.actions.append(action('完成', () => panel.close(), true));
      input.select();
    }
  }

  platform.share = room => shareLink({
    title: room ? `羽跃对决｜房间 ${room}，等你来挑战` : config.shareTitle,
    text: room ? `羽跃对决好友房间 ${room}，点链接直接开打：` : '',
    params: room ? { matchRoom: room } : null,
    dialogTitle: '邀请好友',
    toastText: room ? `房间 ${room} 邀请链接已复制` : '游戏链接已复制',
  });

  platform.shareText = ({ title, query } = {}) => {
    const parsed = new URLSearchParams(query || '');
    const params = Object.fromEntries(parsed.entries());
    return shareLink({
      title: title || config.shareTitle,
      text: title || '',
      params,
      dialogTitle: '挑战好友',
      toastText: '挑战链接已复制，发给好友即可应战',
    });
  };

  platform.shareReward = (opt = {}) => shareLink({
    title: opt.title || config.shareTitle,
    text: opt.title || '我在《羽跃对决》达成了新成就，一起来打球！',
    params: null,
    dialogTitle: '炫耀分享',
    toastText: '分享文案与链接已复制',
  });

  window.addEventListener('error', e => emit('globalError', e?.error || e?.message || e));
  window.addEventListener('unhandledrejection', e => emit('globalRejection', e));
  document.addEventListener('visibilitychange', () => emit(document.hidden ? 'hide' : 'show'));
  window.addEventListener('pagehide', () => { if (!platform.hidden()) emit('hide'); });
  window.addEventListener('pageshow', () => { if (platform.hidden() && !document.hidden) emit('show'); });
  window.addEventListener('offline', () => emit('network', { isConnected: false }));
  window.addEventListener('online', () => emit('network', { isConnected: true }));
  return { platform, emit };
}

module.exports = { createBrowserPlatform, showDialog, action, paragraph };
