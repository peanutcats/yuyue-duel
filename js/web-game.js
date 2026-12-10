'use strict';

const startGame = require('../minigame/src/start');
const defaults = require('../minigame/config');
const { createBrowserPlatform } = require('./web-platform');
const { createSurface } = require('./web-surface');
const { webAccount, migrateSettings } = require('./web-account');
const keyboard = require('./web-controls');

function start() {
  const selected = window.YY?.MATCH_CONFIG || {};
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const onWeb = ['https:', 'http:'].includes(location.protocol);
  const socketUrl = selected.serverUrl || (onWeb ? location.origin.replace(/^http/, 'ws') + '/ws' : '');
  const apiUrl = selected.accountApiUrl || socketUrl.replace(/^ws/, 'http').replace(/\/ws\/?$/, '');
  const mobile = matchMedia('(pointer: coarse), (hover: none)').matches;
  const config = {
    ...defaults,
    maxPixelRatio: mobile ? 1.5 : 2,
    pixelBudget: mobile ? 1.05e6 : 1.9e6,
    lowPixelBudget: mobile ? .62e6 : 1.15e6,
    lowPixelRatio: mobile ? 1.2 : 1.5,
    maxLayerPixelRatio: mobile ? 1 : 1.25,
    lowLayerPixelRatio: 1,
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
  document.getElementById('loading').hidden = true;
}

start();
