'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const createWebAudio = require('../js/web-audio');
const createAudio = require('../minigame/src/audio');

const drain = () => new Promise(resolve => setImmediate(resolve));
function browser() {
  let now = 0;
  const sources = [], downloads = [], decoded = [], waiting = new Map(), media = [];
  class AudioContext {
    constructor() { this.state = 'suspended'; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData(bytes) { const buffer = { url: bytes }; decoded.push(buffer); return Promise.resolve(buffer); }
    createGain() { return { gain: { value: 0 }, connect() {}, disconnect() {} }; }
    createBufferSource() {
      return {
        playbackRate: { value: 1 }, connect() {}, disconnect() {}, stop() {},
        start() { sources.push(this); },
      };
    }
  }
  class Audio {
    constructor() { media.push(this); this.playbackRate = 1; }
    addEventListener(name, fn) { this[name] = fn; }
    play() { this.playing?.(); return Promise.resolve(); }
    pause() {}
    load() {}
    removeAttribute(key) { delete this[key]; }
    get src() { return this.source || ''; }
    set src(value) { this.source = value; }
  }
  const host = {
    AudioContext, Audio, document: { baseURI: 'https://test.invalid/minigame/' },
    performance: { now: () => now },
    fetch(url) {
      downloads.push(url);
      const response = { ok: true, arrayBuffer: async () => url };
      return waiting.has(url) ? waiting.get(url).then(() => response) : Promise.resolve(response);
    },
  };
  const wx = createWebAudio(host), engine = createAudio(wx, { now: host.performance.now });
  const pause = path => {
    const url = new URL(path, host.document.baseURI).href;
    const { promise, resolve } = Promise.withResolvers();
    waiting.set(url, promise);
    return resolve;
  };
  return { engine, wx, sources, downloads, decoded, media, pause, advance: ms => { now += ms; } };
}

test('web audio waits for a gesture, preloads each contact once, and reuses decoded clips for rapid hits', async () => {
  const h = browser(), { engine: audio, sources, downloads, decoded, media } = h;
  audio.init();
  audio.musicScene('menu');
  audio.updateMusic();
  audio.hit(.6, false);
  assert.deepEqual(downloads, []);
  assert.deepEqual(media, []);

  audio.unlock();
  assert.equal(media.length, 1);
  audio.musicEnabled = false;
  audio.prepareContacts();
  audio.prepareContacts();
  await drain();
  assert.equal(downloads.length, 15);
  assert.equal(decoded.length, 15);
  for (let i = 0; i < 12; i++) {
    audio.hit(.7, i % 2 === 0, {}, 1.05);
    h.advance(180);
    sources.at(-1).onended();
  }
  assert.equal(sources.length, 12);
  assert.ok(sources.every(source => source.playbackRate.value === 1.05));
  assert.equal(downloads.length, 15);
  assert.equal(audio.diagnostics().voices, 0);
  audio.destroy();
});

test('undecoded contact variants use a ready hit and an interrupted voice never replays after resuming', async () => {
  const h = browser(), { engine: audio, wx, sources } = h;
  const hit = h.pause('assets/audio/hit.wav');
  const perfect = h.pause('assets/audio/perfect.wav');
  audio.musicEnabled = false;
  audio.unlock();
  wx.preloadSound('assets/audio/hit.wav');
  hit();
  await drain();

  audio.hit(.95, false);
  await drain();
  assert.equal(sources.length, 1);
  assert.ok(sources[0].buffer.url.endsWith('/hit.wav'));
  perfect();
  await drain();
  assert.equal(sources.length, 1, 'a late variant must not play a second contact');

  const swing = h.pause('assets/audio/swing.wav');
  audio.swing('clear');
  audio.suspend();
  audio.resume();
  swing();
  await drain();
  assert.equal(sources.length, 1);
  audio.hit(.7, false);
  assert.equal(sources.length, 2);
  audio.destroy();
});
