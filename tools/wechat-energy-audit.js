'use strict';
// Compare confirmed initial casts per player per point at normal starting energy.
// Fixed schedule, one match per hero and tier. Recasts have their own motion event.
const Y = require('./shared-game');
const { configureQuick } = require('../minigame/src/ai-2d');

function simulate(tier, index) {
  let seed = 611160 + index;
  const random = Math.random;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const ids = [index, (index + 7) % Y.CHARS.length].map(i => Y.CHARS[i].id);
    const m = new Y.Match({
      skills: ids.map(id => Y.skillSet(id)),
      stats: ids.map(char => Y.buildStats({ char, ...Y.recommendedGear(char) })),
    });
    const ai = ids.map((id, i) => configureQuick(new Y.AI(m, i, tier, id), tier));
    const result = { ids, points: 0, casts: 0, users: 0, hits: 0 };
    const active = new Set();
    let casts = 0, hits = 0;
    for (let i = 0; i < 40000 && m.winner < 0 && m.score[0] + m.score[1] < 8; i++) {
      for (const player of ai) player.update(Y.C.DT);
      m.step(Y.C.DT);
      for (const e of m.events.splice(0)) {
        if (e.type === 'skill') { casts++; active.add(e.p); }
        if (e.type === 'hit' && !e.serve) hits++;
        if (e.type === 'point') {
          result.points++;
          result.users += active.size;
          result.casts += casts;
          result.hits += hits;
          active.clear();
          casts = hits = 0;
        }
      }
      if (m.players.some(p => !Number.isFinite(p.energy + p.x) || p.energy < 0 || p.energy > 100)) {
        throw Error('Invalid player state in ' + ids.join(' / '));
      }
    }
    result.timedOut = m.winner < 0 && m.score[0] + m.score[1] < 8;
    return result;
  } finally {
    Math.random = random;
  }
}

for (const tier of ['hard', 'nightmare']) {
  const results = Y.CHARS.map((_, i) => simulate(tier, i));
  const sum = key => results.reduce((n, r) => n + r[key], 0);
  const points = sum('points');
  console.log(JSON.stringify({
    physics: Y.PHYSICS_VERSION, tier, matches: results.length, points, casts: sum('casts'),
    perPlayerPerPoint: sum('casts') / (2 * points), pointShare: sum('users') / (2 * points),
    hitsPerPoint: sum('hits') / points, timedOut: sum('timedOut'),
    results: process.argv.includes('--details') ? results : undefined,
  }));
}
