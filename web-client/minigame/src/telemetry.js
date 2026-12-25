'use strict';

// Lightweight WeChat analytics (wx.reportEvent) and RealtimeLogManager wrapper.
// Safe no-op in Web, DevTools, or test harnesses.
module.exports = function createTelemetry(wx) {
  let rtLog = null;
  try { rtLog = typeof wx?.getRealtimeLogManager === 'function' ? wx.getRealtimeLogManager() : null; } catch (_) {}
  function clean(data) {
    const out = {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v == null) continue;
      out[k] = typeof v === 'string' ? v.slice(0, 120) : typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'boolean' ? Number(v) : String(v).slice(0, 120);
    }
    return out;
  }
  return {
    event(id, data) {
      if (!id || typeof wx?.reportEvent !== 'function') return;
      try { wx.reportEvent(String(id), clean(data)); } catch (_) {}
    },
    info(tag, data) {
      try { rtLog?.info?.(tag, clean(data)); } catch (_) {}
    },
    warn(tag, data) {
      try { rtLog?.warn?.(tag, clean(data)); } catch (_) {}
    },
    error(tag, message) {
      try { rtLog?.error?.(tag, String(message || '').slice(0, 300)); } catch (_) {}
    },
  };
};
