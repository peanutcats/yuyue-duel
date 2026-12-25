'use strict';

// Lobby and ticket deadlines use wall time. Only a running court needs fixed
// physics steps. Reset the time base at every transition, including cold starts.
function simulation(rooms) {
  const dt = rooms.YY.C.DT;
  let timer = null, interval = 0, previous, acc, sendAcc, overruns = 0;
  function rate(ms) {
    if (ms === interval) return;
    clearInterval(timer);
    interval = ms;
    previous = performance.now();
    acc = sendAcc = 0;
    timer = ms ? setInterval(tick, ms) : null;
  }
  function update() {
    if (!rooms.rooms.size && !rooms.matchmaking.tickets.size) return rate(0);
    for (const room of rooms.rooms.values()) {
      if (room.phase === 'playing' || room.phase === 'countdown') return rate(4);
    }
    rate(100);
  }
  function tick() {
    if (!rooms.rooms.size && !rooms.matchmaking.tickets.size) return rate(0);
    if (interval === 100) {
      rooms.step();
      rooms.broadcastAll();
    } else {
      const t = performance.now(), elapsed = Math.max(0, (t - previous) / 1000);
      previous = t;
      if (elapsed > 0.25) overruns++;
      acc += Math.min(0.25, elapsed);
      sendAcc += elapsed;
      let n = 0;
      while (acc >= dt && n++ < 30) { rooms.step(); acc -= dt; }
      if (sendAcc >= 1 / 30) { sendAcc %= 1 / 30; rooms.broadcastAll(); }
    }
    update();
  }
  rooms.onActivity = () => { if (!timer) update(); };
  return {
    get intervalMs() { return interval; },
    report() {
      if (overruns) console.warn('simulation scheduler delayed', { overruns, rooms: rooms.rooms.size });
      overruns = 0;
    },
    stop() { rooms.onActivity = null; rate(0); },
  };
}
module.exports = { simulation };
