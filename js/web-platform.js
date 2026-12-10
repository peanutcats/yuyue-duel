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

  const host = {
    createCanvas: () => document.createElement('canvas'),
    getStorageSync, setStorageSync,
    getLaunchOptionsSync: () => ({ query: { room: new URLSearchParams(location.search).get('matchRoom') } }),
    onTouchStart: on('pointerStart'), onTouchMove: on('pointerMove'), onTouchEnd: on('pointerEnd'), onTouchCancel: on('pointerCancel'),
    onKeyDown: on('keyDown'), onKeyUp: on('keyUp'),
    onHide: on('hide'), onShow: on('show'), onWindowResize: on('resize'), onNetworkStatusChange: on('network'),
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
    vibrateShort: () => navigator.vibrate?.(12),
    ...audio,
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
  return { platform, emit };
}

module.exports = { createBrowserPlatform, showDialog, action, paragraph };
