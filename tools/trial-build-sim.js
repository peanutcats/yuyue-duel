'use strict';
// Deterministic comparison of selection policies. Synthetic wins only.
// The same character, starter, fixture seeds and policy seeds are used for every group.
const assert = require('node:assert/strict');
const { YY: Y } = require('../server/rooms');
const { Tournament: T, CupTrial: R } = Y;
const K = R.kit;
const N = Number(process.argv[2] || 1000);
const rng = seed => () => {
  let z = seed = (seed + 0x6d2b79f5) >>> 0;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
};
const snapshot = r => {
  const { skills, cards } = R.buildOf(r);
  return JSON.stringify([skills, [...cards]]);
};
function simulate(policy) {
  const timeline = [2,5,8].map(round => ({round, resonance:0, tactic:0, powerSolo:0, unchanged:0}));
  const appearances = Array(7).fill(0);
  for (let seed = 0; seed < N; seed++) {
    const pick = rng(923741 + seed), data = T.empty(), seen = new Set();
    data.progress.inherited = ['sun'];
    const run = T.enroll(data, {hero:'sun', series:'open', starter:'gongdan', format:'trial',
      intent:policy==='free-random'?null:'power', gear:Y.recommendedGear('sun')}, rng(71279 + seed));
    assert.equal(run.hero, 'sun');
    assert.equal(run.rulesVersion, 5);
    for (let i = 0; i < 8; i++) {
      if (R.isFork(run,i)) assert.ok(R.chooseLane(run,i,'club'));
      assert.ok(T.toss(run,i,'head'));
      const goal = T.targetOf(run);
      assert.ok(T.settle(data,{tournament:{run,index:i},score:[goal,goal===7?4:11],phase:'over',winner:0}));
      const before = snapshot(run);
      while (R.pending(run)) {
        const hand = R.hand(run);
        assert.equal(new Set(hand).size, 3);
        for (const id of hand) if (!id.startsWith('learn:')) seen.add(R.evolution.tier(id));
        const random = hand[Math.floor(pick()*hand.length)];
        const id = (policy==='power-priority' && hand.find(x=>K.tags(x).includes('power'))) || random;
        assert.ok(R.pick(data,run,i+1,id));
      }
      const entry = timeline.find(row => row.round===i+1);
      if (!entry) continue;
      const s = K.status(run);
      assert.equal(s.reserve.length, 0);
      if (Object.values(s.counts).some(n => n>=2)) entry.resonance++;
      if (s.active) entry.tactic++;
      if (s.active==='攻攻') entry.powerSolo++;
      if (snapshot(run)===before) entry.unchanged++;
    }
    for (const tier of seen) appearances[tier]++;
  }
  return { policy, N, timeline, appearances };
}
console.log(JSON.stringify(['free-random','power-random','power-priority'].map(simulate),null,2));
