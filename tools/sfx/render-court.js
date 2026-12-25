'use strict';
// Render game events through the shipping sound engine, including voice limits,
// ducking, pitch variation, and release on ended. No device latency is modeled.
const path = require('node:path');
const createAudio = require('../../minigame/src/audio');
const { RATE } = require('../sound-design');
module.exports = function render(effects, duration, scene) {
  let time = 0;
  const voices = [], played = [];
  const wx = { setInnerAudioOption() {}, createInnerAudioContext() {
    const ctx = {
      playbackRate: 1, volume: 0, onEnded(fn) { this.ended = fn; }, onError() {},
      play() { this.start = time; this.playing = true; played.push({at:time,name:this.name}); }, stop() { this.playing = false; }, destroy() { this.playing = false; }, seek() {},
      set src(value) { this.name = path.basename(value, path.extname(value)); },
    };
    voices.push(ctx); return ctx;
  } };
  const A = createAudio(wx, { now: () => time * 1000 });
  const timeline = scene(A);
  const samples = new Float32Array(Math.ceil(duration * RATE));
  let event = 0, peak = 0;
  for (let i = 0; i < samples.length; i++) {
    time = i / RATE;
    while (event < timeline.length && timeline[event][0] <= time) timeline[event++][2]();
    if (i % 441 === 0) A.update();
    let x = 0;
    for (const voice of voices) if (voice.playing) {
      const e = effects[voice.name], j = Math.floor((time - voice.start) * RATE * voice.playbackRate);
      if (j >= e.samples.length) { voice.playing = false; voice.ended?.(); }
      else if (j >= 0) x += e.samples[j] * voice.volume;
    }
    samples[i] = x; peak = Math.max(peak, Math.abs(x));
  }
  A.destroy();
  return {samples, peak, played, timeline};
};
