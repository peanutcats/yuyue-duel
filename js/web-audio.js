'use strict';

function mediaVoice(host) {
  const audio = new host.Audio();
  audio.preload = 'none';
  let source, startAt = 0, destroyed = false, onError;
  return {
    set src(value) { source = new URL(value, host.document.baseURI).href; },
    get currentTime() { return audio.currentTime; },
    set startTime(value) { startAt = value; },
    set volume(value) { audio.volume = value; },
    set loop(value) { audio.loop = value; },
    set playbackRate(value) { audio.playbackRate = value; },
    get playbackRate() { return audio.playbackRate; },
    seek(time) {
      if (audio.readyState === 0) { startAt = time; return; }
      try { audio.currentTime = time; } catch (_) { startAt = time; }
    },
    play() {
      if (audio.src !== source) audio.src = source;
      if (startAt) {
        const target = startAt;
        startAt = 0;
        const applySeek = () => { if (!destroyed) try { audio.currentTime = target; } catch (_) {} };
        if (audio.readyState === 0) audio.addEventListener('loadedmetadata', applySeek, { once: true });
        else applySeek();
      }
      audio.play().catch(error => { if (!destroyed && error.name !== 'AbortError') onError?.(error); });
    },
    stop() { audio.pause(); audio.currentTime = 0; },
    onPlay: fn => audio.addEventListener('playing', fn),
    onEnded: fn => audio.addEventListener('ended', fn),
    onError(fn) { onError = fn; audio.addEventListener('error', fn); },
    destroy() { destroyed = true; audio.pause(); audio.removeAttribute('src'); audio.load(); },
  };
}

function bufferedVoice(bus, group) {
  const impact = group === 'impact';
  const latestStart = group === 'voice' ? 65 : impact ? 300 : 180;
  let source, gain, url, offset = 0, volume = 1, rate = 1, revision = 0, destroyed = false;
  let ended, failed;
  function stop() {
    revision++;
    offset = 0;
    if (!source) return;
    const playing = source;
    source = null;
    playing.onended = null;
    playing.disconnect();
    gain.disconnect();
    gain = null;
    try { playing.stop(); } catch (_) {}
  }
  return {
    exactEnded: true,
    set src(value) { url = value; },
    set volume(value) { volume = value; if (gain) gain.gain.value = value; },
    get playbackRate() { return rate; },
    set playbackRate(value) { rate = value; if (source) source.playbackRate.value = rate; },
    seek(time) { offset = time; },
    stop,
    destroy() { destroyed = true; stop(); },
    onEnded(fn) { ended = fn; },
    onError(fn) { failed = fn; },
    play() {
      const at = offset;
      stop();
      const turn = revision, start = bus.now();
      const valid = () => !destroyed && revision === turn;
      const begin = (context, buffer) => {
        if (!valid()) return;
        if (bus.now() - start > latestStart || context.state !== 'running') { ended?.(); return; }
        gain = context.createGain();
        gain.gain.value = volume;
        source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        gain.connect(context.destination);
        source.connect(gain);
        source.onended = () => { stop(); ended?.(); };
        source.start(0, at);
      };
      bus.play(url, impact, begin).catch(() => { if (valid()) failed?.(); });
    },
  };
}

function createWebAudio(host = window) {
  const MAX_CACHED_CLIPS = 48;
  // Browsers can play local media files even when their fetch API blocks them.
  const AudioContext = host.location?.protocol === 'file:' ? null : host.AudioContext || host.webkitAudioContext;
  const ready = new Map(), pending = new Map();
  const resolveURL = value => new URL(value, host.document.baseURI).href;
  const contact = resolveURL('assets/audio/hit.wav');
  let context, resumed;

  function cached(url) {
    if (!ready.has(url)) return;
    const buffer = ready.get(url);
    ready.delete(url);
    ready.set(url, buffer);
    return buffer;
  }

  function load(value) {
    const url = resolveURL(value);
    const buffer = cached(url);
    if (buffer) return Promise.resolve(buffer);
    if (!pending.has(url)) {
      const bytes = url === contact && createWebAudio.contactSample
        ? Promise.resolve(Uint8Array.from(host.atob(createWebAudio.contactSample), c => c.charCodeAt(0)).buffer)
        : host.fetch(url).then(response => {
          if (!response.ok) throw new Error('Audio ' + response.status);
          return response.arrayBuffer();
        });
      const request = bytes.then(data => context.decodeAudioData(data)).then(buffer => {
        ready.set(url, buffer);
        if (ready.size > MAX_CACHED_CLIPS) {
          for (const oldest of ready.keys()) {
            if (oldest !== contact) { ready.delete(oldest); break; }
          }
        }
        return buffer;
      }).finally(() => pending.delete(url));
      pending.set(url, request);
    }
    return pending.get(url);
  }

  const bus = {
    now: () => host.performance.now(),
    async play(value, impact, begin) {
      const url = resolveURL(value);
      const buffer = cached(url);
      if (context.state === 'running' && buffer) { begin(context, buffer); return; }
      const actual = load(url);
      const decoded = !impact || url === contact ? actual : Promise.any([actual, load(contact)]);
      const [sample] = await Promise.all([decoded, resumed]);
      begin(context, sample);
    },
  };

  return {
    unlockAudio() {
      if (!context && AudioContext) {
        try { context = new AudioContext(); } catch (_) { return; }
        if (createWebAudio.contactSample) load(contact).catch(() => {});
      }
      if (context && context.state !== 'running' && !resumed) {
        resumed = Promise.resolve(context.resume()).catch(() => {}).finally(() => { resumed = null; });
      }
    },
    preloadSound(url) {
      if (context && !ready.has(resolveURL(url))) load(url).catch(() => {});
    },
    createInnerAudioContext(_, clip) {
      if (!context || !clip || clip.group === 'music' || clip.duration > 2) return mediaVoice(host);
      return bufferedVoice(bus, clip.group);
    },
  };
}

module.exports = createWebAudio;
