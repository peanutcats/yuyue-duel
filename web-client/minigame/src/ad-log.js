'use strict';

// Keep SDK diagnostics separate from player, match and account data.
const totals = {};
let reporter = null;
module.exports = function adLog(slot, reason, error) {
  const counts = totals[slot] ||= {};
  counts[reason] = (counts[reason] || 0) + 1;
  if (Number(error?.errCode) === 1004) counts.noFill = (counts.noFill || 0) + 1;
  const event = { slot, reason, timestamp: Date.now() };
  reporter?.event('ad_event', { slot, reason, errCode: error?.errCode ?? 0 });
  if (error) {
    event.errCode = error.errCode;
    event.errMsg = error.errMsg || error.message;
    console.warn('[微信广告]', event);
  } else {
    console.info('[微信广告]', event);
  }
};
module.exports.stats = () => JSON.parse(JSON.stringify(totals));
module.exports.setTelemetry = t => { reporter = t || null; };
