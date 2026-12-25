'use strict';

// Only fixed categories are allowed into the counters. Never log raw URLs,
// addresses, player identifiers, credentials, headers or request bodies.
const paths = new Set([
  '/api/announcement', '/api/account/login', '/api/account/save', '/api/account/logout',
  '/api/account/bookings', '/api/account/bookings/mine', '/api/account/leaderboard/match',
  '/api/account/leaderboard/cup', '/api/account/season/match', '/api/account/season/cup',
  '/internal/account-bridge/verify', '/internal/account-bridge/bookings',
  '/internal/account-bridge/ready', '/internal/account-bridge/match-result',
]);

function trackUsage(server, role, log = console.log) {
  let counts = {}, timer;
  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    log('[usage]', JSON.stringify({ role, counts }));
    counts = {};
  }
  function add(key) {
    counts[key] = (counts[key] || 0) + 1;
    if (!timer) {
      timer = setTimeout(flush, 300000);
      timer.unref?.();
    }
  }
  server.prependListener('request', (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/healthz') return;
    const action = ['GET','PUT','POST'].includes(req.method) ? req.method : 'other';
    const name = paths.has(path) ? path : 'other';
    res.once('finish', () => add(action + ' ' + name + ' ' + res.statusCode));
  });
  // A listener on HTTP-only servers would change Node's upgrade handling.
  if (server.listenerCount('upgrade')) server.prependListener('upgrade', () => add('WS attempts'));
  server.once('close', flush);
}

module.exports = { trackUsage };
