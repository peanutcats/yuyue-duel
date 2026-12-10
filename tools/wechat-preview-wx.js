/* Browser preview only; excluded from the WeChat package. */
(function () {
  const listeners = new Map(), emit = (name, value) => { for (const fn of listeners.get(name) || []) fn(value); };
  const on = name => fn => { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); };
  let screen;
  window.GameGlobal = window;
  window.__wx = { emit };
  window.wx = {
    createImage: () => new Image(),
    createCanvas() { const c = document.createElement('canvas'); if (!screen) { screen = c; c.id = 'game'; document.body.prepend(c); } return c; },
    getWindowInfo() {
      const mode = new URLSearchParams(location.search).get('safe'), safe = mode != null;
      const safeArea = mode === 'portrait' && innerWidth > innerHeight ?
        { left: 0, top: 59, right: innerHeight, bottom: innerWidth - 34 } :
        { left: safe ? 34 : 0, top: 0, right: innerWidth - (safe ? 22 : 0), bottom: innerHeight - (safe ? 14 : 0) };
      return { windowWidth: innerWidth, windowHeight: innerHeight, pixelRatio: devicePixelRatio, safeArea };
    },
    getSystemInfoSync() { return this.getWindowInfo(); },
    getMenuButtonBoundingClientRect: () => ({ left: innerWidth - 94, right: innerWidth - 12, top: 12, bottom: 39, width: 82, height: 27 }),
    getPerformance: () => performance,
    getStorageSync: key => localStorage.getItem('wx.' + key) || '',
    setStorageSync: (key, value) => localStorage.setItem('wx.' + key, value),
    getLaunchOptionsSync: () => ({ query: Object.fromEntries(new URLSearchParams(location.search)) }),
    onTouchStart: on('touchstart'), onTouchMove: on('touchmove'), onTouchEnd: on('touchend'), onTouchCancel: on('touchcancel'),
    onKeyDown: on('keydown'), onKeyUp: on('keyup'), onHide: on('hide'), onShow: on('show'), onWindowResize: on('resize'), onMemoryWarning: on('memory'), onNetworkStatusChange: on('network'),
    onShareAppMessage(fn) { this.shareProvider = fn; }, showShareMenu() {},
    shareAppMessage(data) { window.__lastShare = data; console.info('分享预览', data); },
    showToast({ title }) { console.info('提示：' + title); },
    onKeyboardInput:on('text'),offKeyboardInput:fn=>listeners.get('text')?.delete(fn),
    onKeyboardComplete:on('textdone'),offKeyboardComplete:fn=>listeners.get('textdone')?.delete(fn),
    showKeyboard({defaultValue,maxLength}){
      this.hideKeyboard();const el=this.textField=document.createElement('input');
      el.value=defaultValue;el.maxLength=maxLength;el.setAttribute('aria-label','编辑游戏文本');
      el.style.cssText='position:fixed;left:50%;top:50%;width:1px;opacity:0;pointer-events:none;font-size:16px';
      document.body.append(el);
      el.oninput=()=>emit('text',{value:el.value});
      el.onblur=()=>{const value=el.value;this.hideKeyboard();emit('textdone',{value});};
      el.onkeydown=e=>{e.stopPropagation();if(!e.isComposing&&(e.key==='Enter'||e.key==='Escape'))el.blur();};
      el.focus({preventScroll:true});el.select();
    },
    hideKeyboard(){if(this.textField){this.textField.onblur=null;this.textField.remove();this.textField=null;}},
    vibrateShort() {}, setInnerAudioOption() {}, loadSubpackage({success}) { queueMicrotask(()=>success?.()); return {}; },
    createInnerAudioContext() {
      const audio = new Audio(); let offset=0;
      return { set src(value) { audio.src = '/minigame/' + value; }, set volume(value) { audio.volume = value; }, get currentTime(){return audio.currentTime;}, get playbackRate(){return audio.playbackRate;}, set playbackRate(value){audio.playbackRate=value;}, set startTime(value){offset=value;}, set obeyMuteSwitch(_) {}, set loop(value) { audio.loop=!!value; }, get loop() { return audio.loop; }, set autoplay(value) { audio.autoplay=!!value; }, play() { if(offset){const seek=()=>{audio.currentTime=offset;offset=0;};if(audio.readyState)seek();else audio.addEventListener('loadedmetadata',seek,{once:true});} audio.play().catch(() => {}); }, stop() { audio.pause(); audio.currentTime = 0; }, seek(t) { if (audio.readyState) audio.currentTime = t; }, onPlay: fn => audio.addEventListener('playing', fn), onEnded: fn => audio.addEventListener('ended', fn), onStop() {}, onError: fn => audio.addEventListener('error', fn), destroy() { audio.pause(); audio.src = ''; } };
    },
    connectSocket({ url }) {
      const socket = new WebSocket(url);
      return { onOpen: fn => socket.addEventListener('open', fn), onMessage: fn => socket.addEventListener('message', e => fn({ data: e.data })), onClose: fn => socket.addEventListener('close', fn), onError: fn => socket.addEventListener('error', fn),
        send({ data, success, fail }) { try { socket.send(data); queueMicrotask(() => success?.()); } catch (error) { fail?.(error); } },
        close({ code = 1000 } = {}) { socket.close(code); } };
    },
  };
  for (const [browser, native] of [['pointerdown', 'touchstart'], ['pointermove', 'touchmove'], ['pointerup', 'touchend'], ['pointercancel', 'touchcancel']]) window.addEventListener(browser, e => {
    if (e.target !== screen && browser === 'pointerdown') return;
    e.preventDefault(); if (browser === 'pointerdown') { try { screen.setPointerCapture(e.pointerId); } catch (_) {} }
    emit(native, { changedTouches: [{ identifier: e.pointerId, clientX: e.clientX, clientY: e.clientY }] });
  }, { passive: false });
  for (const name of ['keydown', 'keyup']) window.addEventListener(name, e => { if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(e.code)) e.preventDefault(); emit(name, { code: e.code, repeat: e.repeat }); });
  window.addEventListener('resize', () => emit('resize', {}));
  document.addEventListener('visibilitychange', () => emit(document.hidden ? 'hide' : 'show', { query: {} }));
})();
