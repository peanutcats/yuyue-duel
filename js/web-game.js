'use strict';

const startGame = require('../minigame/src/start');
const defaults = require('../minigame/config');
const { createBrowserPlatform } = require('./web-platform');
const { createSurface } = require('./web-surface');
const { webAccount, migrateSettings } = require('./web-account');
const keyboard = require('./web-controls');

function startWebPreloader(app) {
  const YY = window.YY;
  const sprites = YY?.CharacterSprites;
  if (!sprites || typeof window.Image !== 'function') return;

  // 1) Immediately fetch the active hero's full portrait set at high priority.
  const hero = app.ui?.skinArtId?.(app.myChar()) || app.myChar();
  const meta = sprites.info(hero);
  if (meta) {
    const firstKinds = ['portrait', 'avatar', ...(meta.expression ? ['expression'] : []), ...(meta.idle ? ['idle'] : [])];
    sprites.load(hero, firstKinds, 'high');
  }

  // 2) After initial frame settles, warm all tiny WebP avatars (~210 KB total)
  // and gradually warm character portraits in background idle slices.
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;
  const saveData = !!conn?.saveData || /^(?:slow-2g|2g)$/.test(conn?.effectiveType || '');
  const pauseIf = () => app.inGame() && !app.screen && !app.paused;
  const allChars = (YY.CHARS || []).map(c => c.id);
  const specialSkins = ['forge', 'prism', 'tide', 'luna', 'vibe', 'tempest'];

  setTimeout(() => {
    if (!app.running) return;
    sprites.warm([...allChars, ...specialSkins], ['avatar'], { concurrency: 4, pauseIf });
  }, 150);

  if (!saveData) {
    const ordered = [
      ...(YY.Profile?.playableChars?.() || []),
      ...allChars,
    ].filter((id, i, arr) => id && arr.indexOf(id) === i);
    const delay = window.requestIdleCallback
      ? fn => window.requestIdleCallback(fn, { timeout: 1400 })
      : fn => setTimeout(fn, 900);
    delay(() => {
      if (!app.running) return;
      sprites.warm(ordered, ['portrait'], { concurrency: 2, pauseIf });
    });
  }
}

function start() {
  const selected = window.YY?.MATCH_CONFIG || {};
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const onWeb = ['https:', 'http:'].includes(location.protocol);
  const socketUrl = selected.serverUrl || (onWeb ? location.origin.replace(/^http/, 'ws') + '/ws' : '');
  const apiUrl = selected.accountApiUrl || socketUrl.replace(/^ws/, 'http').replace(/\/ws\/?$/, '');
  const mobile = matchMedia('(pointer: coarse), (hover: none)').matches;
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const lowMem = Number(nav?.deviceMemory) > 0 && nav.deviceMemory <= 3;
  const config = {
    ...defaults,
    maxPixelRatio: mobile ? (lowMem ? 1.5 : 2) : 2,
    pixelBudget: mobile ? (lowMem ? 1.05e6 : 1.55e6) : 3.2e6,
    lowPixelBudget: mobile ? .78e6 : 1.6e6,
    lowPixelRatio: mobile ? 1.25 : 1.5,
    maxLayerPixelRatio: mobile ? 1.25 : 1.5,
    lowLayerPixelRatio: mobile ? 1 : 1.25,
    networkTransport: selected.enabled === false || !socketUrl ? 'off' : 'socket',
    serverUrl: socketUrl,
    allowLocalhost: local,
    account: { enabled: onWeb && selected.accountEnabled !== false, apiUrl, required: selected.accountRequired === true },
  };
  const { platform, emit } = createBrowserPlatform(config);
  const surface = createSurface(emit);
  const query = new URLSearchParams(location.search);
  platform.viewport = surface.viewport;
  platform.web = { ...surface, ...keyboard, ...webAccount(platform, config), legacyInvite: query.has('room') && !query.has('matchRoom') };
  migrateSettings(platform);
  const app = window.YuyueGame = startGame(platform, surface.canvas, config);
  app.init();
  surface.attach(app);
  startWebPreloader(app);
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList?.add('is-ready');
    loading.hidden = true;
  }
}

start();
