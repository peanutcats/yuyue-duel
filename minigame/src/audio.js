'use strict';
const BANK = require('./audio-bank');
const VARIANTS = { hit: ['hit', 'hit-2', 'hit-3'], perfect: ['perfect', 'perfect-2', 'perfect-3'], power: ['power', 'power-2', 'power-3'], touch: ['touch', 'touch-2'], kill: ['kill', 'kill-2'], mishit: ['mishit', 'mishit-2'], swing: ['swing', 'swing-2'] };
// 技能音效取自 YY.SKILLS[id].sfx（skill / skill-power / skill-flow / skill-time / skill-wind / skill-mirage / whistle）
const CORE = ['touch', 'swing', 'hit', 'power', 'perfect', 'swing-power', 'floor'];
const CONTACTS = ['touch', 'hit', 'power', 'perfect', 'kill', 'mishit'];
const MAX_CONTEXTS = 24, MAX_VOICES = 7;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// InnerAudio's WebAudio driver caches short local clips and allows overlap.
// A bounded voice allocator gives contact sounds precedence over UI/ambience.
module.exports = function createAudio(wx, options = {}) {
  const now = options.now || (() => Date.now());
  const clipPath = name => BANK[name].src || (BANK[name].root || 'assets/audio') + '/' + name + '.wav';
  let audioReady = !wx.unlockAudio;
  const slots = [], counters = {}, lastPlayed = new Map();
  let enabled = true, warmed = false, disposed = false, webAudio = true, impactUntil = 0, level = .86, hidden = false, scoreEpoch=0;
  let courtWarmIndex = 0, lowMemory = false;
  function remove(slot) {
    if (slot.dead) return;
    slot.dead = true; const i = slots.indexOf(slot); if (i >= 0) slots.splice(i, 1);
    try { slot.ctx.stop(); } catch (_) {}
    try { slot.ctx.destroy?.(); } catch (_) {}
  }
  function releaseIdle() {
    for (let i = slots.length - 1; i >= 0; i--) if (!slots[i].busy) remove(slots[i]);
    courtWarmIndex = 0;
  }
  function applyMix(t = now()) {
    const ducking = t < impactUntil;
    let peakSum = 0;
    for (const slot of slots) {
      if (!slot.busy) continue;
      const duck = ducking && (slot.group === 'cue' || slot.group === 'ambience' || slot.group === 'skill') ? .38 : 1;
      slot.mix = clamp(slot.volume * level * duck, 0, 1);
      peakSum += slot.mix * slot.peak;
    }
    // Conservative headroom even if every transient lands on the same sample.
    const limit = .92 - music.reduce((sum,v)=>sum+v.level*v.peak,0);
    const headroom = peakSum > limit ? limit / peakSum : 1;
    for (const slot of slots) {
      if (!slot.busy) continue;
      const value = slot.mix * headroom;
      if (value !== slot.applied) { try { slot.ctx.volume = value; slot.applied = value; } catch (_) {} }
    }
  }
  function create(name) {
    if (disposed || typeof wx.createInnerAudioContext !== 'function') return null;
    if (slots.length >= MAX_CONTEXTS) {
      const idle = slots.filter(s => !s.busy).sort((a, b) => a.used - b.used)[0];
      if (!idle) return null; remove(idle);
    }
    let ctx, enhanced = webAudio;
    try { ctx = wx.createInnerAudioContext({ useWebAudioImplement: enhanced }, BANK[name]); }
    catch (_) { webAudio = enhanced = false; try { ctx = wx.createInnerAudioContext(); } catch (_) { return null; } }
    if (!ctx) return null;
    const slot = { ctx, name, busy: false, dead: false, used: now(), ...BANK[name] };
    slots.push(slot);
    const end = () => {
      if (slot.dead || !slot.busy) return;
      // Ignore a delayed completion from the preceding play of a reused voice.
      if (!ctx.exactEnded && now() - slot.started < slot.duration * 500) return;
      slot.busy = false; slot.used = now();
    };
    try {
      ctx.onEnded?.(end);
      ctx.onError?.(() => { if (slot.dead) return; if (enhanced) webAudio = false; remove(slot); });
      ctx.obeyMuteSwitch = true; ctx.loop = false; ctx.autoplay = false;
      ctx.src = clipPath(name);
    } catch (_) { if (enhanced) webAudio = false; remove(slot); return null; }
    return slot.dead ? null : slot;
  }
  const loaded=new Set(),pending=new Map();
  const skillAccents=new Map();
  let fieldBeat=null;
  function loadBank(root){
    if(!root||loaded.has(root)||!wx.loadSubpackage)return null;
    let request=pending.get(root);
    if(!request){
      request=new Promise((resolve,reject)=>wx.loadSubpackage({name:root,success(){loaded.add(root);resolve();},fail:reject}));
      pending.set(root,request);
      request.finally(()=>pending.delete(root)).catch(()=>{});
    }
    return request;
  }
  const music = [], positions = new Map();
  let musicWanted=null, musicEpoch=0, musicLast=now(), musicRequest=null, musicRetry=0, musicEnabled=true;
  let musicTouchRetried = false;
  function removeMusic(v, remember=true) {
    const i=music.indexOf(v); if(i<0)return;
    if(remember && v.ready) {
      const cursor=Number.isFinite(v.ctx.currentTime)?v.ctx.currentTime:v.offset+(now()-v.started)/1000;
      positions.set(v.id, Math.max(0,cursor)%v.duration);
    }
    music.splice(i,1);
    try{v.ctx.stop();}catch(_){}try{v.ctx.destroy?.();}catch(_){}
  }
  function stopMusic() {
    musicEpoch++;
    musicRequest = null;
    musicRetry = 0;
    musicTouchRetried = false;
    for (const voice of [...music]) removeMusic(voice);
  }
  function wantedMusic() {
    return audioReady && enabled && musicEnabled && !hidden && !disposed ? musicWanted : null;
  }
  function requestMusic(wanted, fromTouch = false) {
    if (musicRequest === wanted || typeof wx.createInnerAudioContext !== 'function') return;
    const name = 'bgm-' + wanted;
    const meta = BANK[name], root = meta.root;
    const needsPackage = root && !loaded.has(root) && wx.loadSubpackage;
    // The frame loop handles downloads. A touch retry must call play in the gesture.
    if (fromTouch && needsPackage) return;

    const epoch = musicEpoch;
    musicRequest = wanted;
    const retryLater = () => {
      if (epoch !== musicEpoch) return;
      musicRequest = null;
      musicRetry = now() + 5000;
    };
    const start = () => {
      if (epoch !== musicEpoch || wanted !== wantedMusic()) {
        if (epoch === musicEpoch) musicRequest = null;
        return;
      }
      musicTouchRetried = fromTouch;
      if (music.length >= 2) removeMusic([...music].sort((a, b) => a.level - b.level)[0]);
      let ctx, voice;
      const fail = () => {
        if (voice && !music.includes(voice)) return;
        if (voice) removeMusic(voice, false);
        else try { ctx?.destroy?.(); } catch (_) {}
        retryLater();
      };
      try {
        ctx = wx.createInnerAudioContext();
        if (!ctx) { fail(); return; }
        const offset = ['victory', 'defeat'].includes(wanted) ? 0 : (positions.get(wanted) || 0);
        voice = {
          id: wanted, ctx, level: 0, applied: 0, peak: meta.peak, gain: meta.gain, duration: meta.duration,
          offset, started: now(), ready: !ctx.onPlay,
          play() {
            voice.started = now();
            try { ctx.play(); } catch (_) { fail(); }
          },
        };
        music.push(voice);
        ctx.onError?.(fail);
        ctx.onPlay?.(() => {
          if (!music.includes(voice)) return;
          voice.ready = true;
          voice.started = now();
        });
        ctx.loop = true;
        ctx.autoplay = false;
        ctx.obeyMuteSwitch = true;
        ctx.volume = 0;
        ctx.startTime = offset;
        ctx.src = meta.src || (root + '/' + name + '.wav');
        if (music.includes(voice)) voice.play();
      } catch (_) { fail(); }
      if (epoch === musicEpoch) musicRequest = null;
    };
    if (!needsPackage) { start(); return; }

    const request = loadBank(root);
    request.then(start).catch(retryLater);
  }
  function updateMusic(){
    const t=now(),dt=Math.min(.1,Math.max(0,(t-musicLast)/1000));musicLast=t;
    const wanted = wantedMusic();
    if (!wanted && !music.length) return;
    if (wanted && t >= musicRetry && !music.some(v => v.id === wanted)) requestMusic(wanted);
    // Keep the outgoing song alive until its replacement actually plays.
    let audible = music.find(v => v.id === wanted && v.ready);
    if (!audible && wanted) for (const v of music) if (v.ready && (!audible || v.level > audible.level)) audible = v;
    const duck=t<impactUntil?.48:1;
    for (let i = music.length - 1; i >= 0; i--) {
      const v = music[i];
      if(!v.ready&&t-v.started>12000){removeMusic(v,false);musicRetry=t+5000;continue;}
      const target=v===audible?v.gain*level*duck:0;
      v.level+=clamp(target-v.level,-dt*(t<impactUntil?1.5:.32),dt*.25);
      if (v.applied !== v.level) {
        try { v.ctx.volume = v.level; v.applied = v.level; } catch (_) {}
      }
      if(v!==audible&&v.id!==wanted&&v.level<.001)removeMusic(v);
    }
    applyMix(t);
  }
  const A = {
    get musicEnabled(){return musicEnabled;},
    set musicEnabled(value){
      value = !!value;
      if (musicEnabled === value) return;
      musicEnabled = value;
      if (!value) { stopMusic(); scoreEpoch++; for (const s of [...slots]) if (s.group === 'music') remove(s); }
    },
    unlock() {
      audioReady = wx.unlockAudio?.() !== false;
      this.init();
      this.retryMusicOnTouch();
    },
    retryMusicOnTouch() {
      const wanted = wantedMusic();
      if (!wanted || musicTouchRetried) return;
      const voice = music.find(v => v.id === wanted);
      if (!voice) requestMusic(wanted, true);
      else if (!voice.ready) {
        musicTouchRetried = true;
        voice.play();
      }
    },
    musicScene(id) {
      id = BANK['bgm-' + id] ? id : null;
      if (id === musicWanted) return;
      musicEpoch++;
      musicRequest = null;
      musicRetry = 0;
      musicTouchRetried = false;
      musicWanted = id;
    },
    updateMusic(){updateMusic();},
    get enabled() { return enabled; },
    set enabled(value) {
      value = !!value;
      if (enabled === value) return;
      enabled = value;
      if (!enabled) { this.stop(); this.stopVoice(); releaseIdle(); }
    },
    get volume() { return level; },
    set volume(value) { if (Number.isFinite(value)) { level = clamp(value, 0, 1); this.update(); } },
    init() {
      if (!audioReady || disposed || warmed || hidden || !enabled) return;
      warmed = true;
      try { wx.setInnerAudioOption?.({ obeyMuteSwitch: true, mixWithOther: true, success() {}, fail() {} }); } catch (_) {}
      create('click');
    },
    prewarmCourt() {
      if (!audioReady || disposed || hidden || !enabled || lowMemory || courtWarmIndex >= CORE.length) return;
      const name = CORE[courtWarmIndex++];
      if (!slots.some(slot => slot.name === name)) create(name);
    },
    prepareContacts() {
      if (!enabled || hidden || disposed) return;
      for (const kind of CONTACTS) for (const name of VARIANTS[kind]) {
        const ready = loadBank(BANK[name].root);
        if (!wx.preloadSound) continue;
        if (ready) {
          ready.then(() => {
            if (enabled && !hidden && !disposed) wx.preloadSound(clipPath(name));
          }).catch(() => {});
        } else wx.preloadSound(clipPath(name));
      }
    },
    prepareSkills(ids) {
      if(!enabled||hidden||disposed)return;
      for(const id of ids)loadBank(BANK['cast-'+id]?.root);
    },
    /** 预热一组非主包音效所在的分包（例如试炼触发音）。 */
    prepareCues(names) {
      if(!enabled||hidden||disposed)return;
      for(const name of names||[])loadBank(BANK[name]?.root);
    },
    resetSkillCues() { skillAccents.clear();this.updateSkillField(null); },
    updateSkillField(m) {
      // One quiet breath of air or shore wash per beat. Both layers yield
      // their voice immediately to a real impact when the mixer is busy.
      const fields=m?.phase==='rally'&&m.courtMode!=='3d'&&enabled&&!hidden&&!disposed?
        m.ents?.filter(e=>(e.k==='wind'||e.k==='pool')&&e.t>.1):null;
      if(!fields?.length){
        if(fieldBeat!==null)for(const slot of [...slots])if(slot.busy&&slot.name.startsWith('field-'))remove(slot);
        fieldBeat=null;return;
      }
      const beat=Math.floor(m.time/2.3),field=fields[beat%fields.length];
      if(field.age<.75||fieldBeat===beat)return;
      fieldBeat=beat;
      const name=field.k==='wind'?'field-wind':'field-shore';
      if(!loadBank(BANK[name].root))this.play(name,.67,{pitch:beat%2?.96:1.04,key:'court-field'});
    },
    courtSkill(id,phase,seat) {
      const cast='cast-'+id, accent='accent-'+id;
      if(!BANK[cast]||!audioReady||!enabled||hidden||disposed)return;
      const key='court-skill-'+seat+'-'+id, secondary=phase==='proc'||phase==='contact';
      const playCue=()=>{
        const name=(phase==='cast'||!BANK[accent])?cast:accent;
        // On a cold installation give an on-time cue and warm the bank.
        // Delayed downloads must not play a backlog in the next rally.
        const cold=loadBank(BANK[name].root);
        let clip=name;
        if(cold){
          const sk=(typeof GameGlobal!=='undefined'?GameGlobal:globalThis).YY?.SKILLS?.[id];
          clip=BANK[sk?.sfx]&&!BANK[sk.sfx].root?sk.sfx:'skill';
        }
        this.play(clip,secondary?.78:1,{key,cooldown:secondary?.29:.085,
          priority:secondary?2:4,pitch:phase==='recast'?1.07:1});
      };
      if(!secondary){skillAccents.delete(key);playCue();return;}
      if(skillAccents.has(key))return;
      // The engine may emit a proc before its matching cast, or a hit and
      // proc together. Give the cast first choice within this event batch.
      skillAccents.set(key,playCue);
      Promise.resolve().then(()=>{
        if(skillAccents.get(key)!==playCue)return;
        skillAccents.delete(key);playCue();
      });
    },
    update() {
      const t = now();
      for (let i = slots.length - 1; i >= 0; i--) {
        const slot = slots[i];
        if (slot.busy && t >= slot.deadline) remove(slot); // Missing ended/error callback cannot exhaust voices.
      }
      applyMix(t);
    },
    play(name, volume = 1, opts = {}) {
      if (!audioReady || !enabled || disposed || hidden || !BANK[name] || (BANK[name].group==='music'&&!musicEnabled) || !Number.isFinite(volume) || volume <= 0) return false;
      const audioRoot=BANK[name].root;
      if(audioRoot&&!loaded.has(audioRoot)&&wx.loadSubpackage){
        const epoch=scoreEpoch,wait=loadBank(audioRoot);
        wait.then(()=>{if(epoch===scoreEpoch&&enabled&&!hidden&&!disposed)this.play(name,volume,opts);}).catch(()=>{});return false;
      }
      this.init(); this.update();
      const meta = BANK[name], t = now(), group = opts.group || meta.group, priority = opts.priority ?? meta.priority;
      const key = opts.key || name, cooldown = opts.cooldown ?? meta.cooldown;
      if (lastPlayed.has(key) && t - lastPlayed.get(key) < cooldown * 1000) return false;
      const active = slots.filter(s => s.busy);
      if (active.length >= MAX_VOICES) {
        const victim = active.filter(s => s.priority < priority).sort((a, b) => a.priority - b.priority || a.started - b.started)[0];
        if (!victim) return false; remove(victim);
      }
      let slot = slots.find(s => s.name === name && !s.busy);
      if (!slot) slot = create(name);
      if (!slot) return false;
      slot.group = group; slot.priority = priority; slot.volume = clamp(volume, 0, 1) * meta.gain;
      let rate=1;
      if('playbackRate' in slot.ctx){
        try { slot.ctx.playbackRate=opts.pitch||1;rate=slot.ctx.playbackRate||1; } catch (_) {}
      }
      slot.started = slot.used = t; slot.deadline = t + meta.duration * 1000 / rate + 350; slot.busy = true;
      if (group === 'impact') impactUntil = t + 120;
      applyMix();
      try {
        // New buffers start at zero. Seek only when replaying an ended clip.
        if (slot.played) slot.ctx.seek(0);
        slot.played = true; slot.ctx.play(); lastPlayed.set(key, t); return true;
      } catch (_) { remove(slot); return false; }
    },
    variant(kind, volume = 1, opts = {}) {
      const names = VARIANTS[kind] || [kind], i = counters[kind] || 0;
      counters[kind] = i + 1;
      const name = names[i % names.length], root = BANK[name]?.root;
      // Play the local contact at impact time while its variations are downloading.
      const clip = root && wx.loadSubpackage && !loaded.has(root) ? names[0] : name;
      return this.play(clip, volume, { ...opts, key: kind });
    },
    hit(q, power, event = {}, pitch=1) {
      q = Number.isFinite(q) ? clamp(q, 0, 1) : .5;
      const shot = event.shot;
      const soft = ['drop', 'slice', 'net', 'tumble', 'block'].includes(shot);
      let kind = event.feed || event.serve ? 'touch' : q < .4 ? 'mishit' : shot === 'kill' ? 'kill' : power ? 'power' : soft ? 'touch' : q >= .85 ? 'perfect' : 'hit';
      let strength = event.feed ? .48 : event.serve ? .60+.18*(event.servePower??.5) : shot === 'halfsmash' ? .82 : 1;
      if(Number.isFinite(event.impactForce)){
        const force=clamp(event.impactForce,0,1);
        if(q>=.4 && ['drive','flatclear'].includes(shot))kind='drive';
        if(q>=.4 && ['slice','tumble'].includes(shot))kind='brush';
        strength*=.64+.36*force;
        pitch*=.90+.13*force+.04*q;
      }
      const extension=event.jumpPower3D||0;
      const highBoost=event.highSmash?1.08:1;
      const finalVol=clamp((.75 + q * .25) * strength * highBoost, 0, 1);
      this.variant(kind, finalVol,{pitch:pitch*(1+.085*extension)*(event.highSmash?1.03:1)});
    },
    swing(btn) { if (btn === 'smash') this.play('swing-power', 1); else this.variant('swing', btn === 'drop' ? .65 : 1); },
    replayCue() { this.play(BANK['replay-in'] ? 'replay-in' : 'ready', .62); },
    step(event,pitch=1) { this.play(({bamboo:'step-wood',sunset:'step-deck',harbor:'step-deck',aurora:'step-snow'})[this.venue]||'step', .55,{pitch}); },
    net(e={}) {
      const force=clamp(e.force??.6,0,1);
      this.play(e.surface==='tape'?'net-tape':'net',.50+.50*force,{pitch:.88+.22*force,key:'net'});
    },
    floor() { this.play('floor'); }, jump() { this.play('jump'); }, land() { this.play('land'); },
    point(won) { this.play(won ? 'point' : 'point-lost'); }, success() { this.play('success'); },
    whistle() { this.play('whistle', .6); }, cheer(big) { this.play(big ? 'cheer-big' : 'cheer'); },
    click() { this.play('click'); },
    skill(id) {
      const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis, sk = G.YY && G.YY.SKILLS && G.YY.SKILLS[id];
      const mapped = ['shensuo', 'xuanpai', 'youyou'].includes(id) ? 'skill-mechanical'
        : id === 'shuangji' ? 'skill-ice'
        : ['fanshe', 'zipao', 'pingyi'].includes(id) ? 'skill-prism'
        : ['tangqiu', 'hongxian', 'jiewang'].includes(id) ? 'skill-silk'
        : ['feibai', 'liubai', 'luokuan', 'moyun'].includes(id) ? 'skill-ink'
        : (sk && sk.sfx) || 'skill';
      this.play(BANK[mapped] ? mapped : 'skill');
    },
    ready() { this.play('ready'); },
    tired(){this.play('tired');},
    blip() { this.play('blip'); }, win() { this.play('win'); }, lose() { this.play('lose'); },
    stop() {
      // Destroy active voices instead of recycling stop callbacks into a new hit.
      stopMusic();scoreEpoch++;for (const s of [...slots]) if (s.busy) remove(s);
      lastPlayed.clear(); skillAccents.clear(); impactUntil = 0;
    },
    stopVoice() {},
    storyAction(action) { this.play(({page:'story-paper',rustle:'story-paper',cheer:'cheer'})[action] || ('story-'+action)); },
    storyTheme(count) { this.storySilence();if(!musicEnabled)return;this.play('summer-'+Math.max(2,Math.min(16,Math.ceil(count/2)*2)),.7); },
    storySilence() { scoreEpoch++;for(const slot of [...slots])if(slot.group==='music'||slot.group==='ambience')remove(slot); },
    suspend() { hidden = true; this.stop(); this.stopVoice(); releaseIdle(); }, resume() { hidden = false; },
    releaseCache() { lowMemory = true; releaseIdle(); },
    destroy() { this.stop(); for (const s of [...slots]) remove(s); disposed = true; },
    diagnostics() { return { contexts: slots.length, voices: slots.filter(s => s.busy).length, webAudio, enabled, hidden, warmed, music:music.map(v=>v.id) }; },
  };
  return A;
};
