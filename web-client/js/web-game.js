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
  const config = {
    ...defaults,
    networkTransport: selected.enabled === false || !socketUrl ? 'off' : 'socket',
    serverUrl: socketUrl,
    allowLocalhost: local,
    account: { enabled: onWeb && selected.accountEnabled !== false, apiUrl, required: selected.accountRequired === true },
  };
  const { platform, emit } = createBrowserPlatform(config, document.getElementById('game'));
  const surface = createSurface(emit);
  platform.viewport = surface.viewport;
  platform.web = {
    ...surface, ...keyboard, ...webAccount(platform, config),
    openClassic() { location.assign(new URL('classic.html?screen=friend', location.href)); },
  };
  migrateSettings(platform);
  const app = window.YuyueGame = startGame(platform, surface.canvas, config);
  surface.attach(app);
  app.init();
  document.getElementById('loading').hidden = true;
}

const params = new URLSearchParams(location.search);
if (!params.has('matchRoom') && (params.has('room') || params.has('loopback'))) {
  location.replace(new URL('classic.html' + location.search, location.href));
} else start();
