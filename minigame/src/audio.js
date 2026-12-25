'use strict';
const BANK = require('./audio-bank');
const VARIANTS = {
  click: ['click','click-2'], 'menu-select': ['menu-select','menu-select-2'], swing: ['swing','swing-2'],
};
// Preload the same names that the selector uses, including drive and brush.
const CONTACTS = Object.keys(BANK).filter(name => BANK[name].group === 'impact');
for (const name of CONTACTS) {
  const kind = name.replace(/-\d+$/, '');
  (VARIANTS[kind] ||= []).push(name);
}
const CORE = ['touch', 'swing', 'hit', 'power', 'perfect', 'swing-power', 'floor', 'drive', 'brush', 'kill', 'mishit'];
const MAX_CONTEXTS = 24, MAX_VOICES = 7;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Probability and volume are evaluated only after the shot clears its thresholds.
// A clean defensive save can have a low quality score from the incoming smash.
const EFFORT = {
  smash:     { suffix:'',       force:.50, quality:.55, chance:.65, level:.75 },
  kill:      { suffix:'-drive', force:.55, quality:.65, chance:.32, level:.56 },
  halfsmash: { suffix:'-drive', force:.50, quality:.62, chance:.40, level:.62 },
  drive:     { suffix:'-drive', force:.54, quality:.62, chance:.48, level:.64 },
  flatclear: { suffix:'-drive', force:.57, quality:.70, chance:.32, level:.55 },
  clear:     { suffix:'-clear', force:.58, quality:.85, chance:.22, level:.53 },
  save:      { suffix:'-save',  force:.00, quality:.00, chance:.43, level:.53 },
};

// InnerAudio's WebAudio driver caches short local clips and allows overlap.
// A bounded voice allocator gives contact sounds precedence over UI/ambience.
module.exports = function createAudio(wx, options = {}) {
  const now = options.now || (() => Date.now());
  const clipPath = name => BANK[name].src || (BANK[name].root || 'assets/audio') + '/' + name + (BANK[name].format === 'mp3' ? '.mp3' : '.wav');
  let audioReady = !wx.unlockAudio;
  const slots = [], counters = {}, lastPlayed = new Map();
  // Small variations for single-take actions. Separate from match randomness
  // and the contact variant counters, so replays keep their shot order.
  const repetitions = new Map();
  const footwork = [];
  const lastSmash = new Map();
  let lastEffort = -Infinity, effortIndex = 0;
  function playFootwork(name, volume, opts) {
    // Both players share four cues per second. A hard turn may follow a
    // plant closely, without turning repeated direction inputs into chatter.
    const t=now();
    while (footwork.length && t-footwork[0]>=1000) footwork.shift();
    if (footwork.length<4 && A.play(name,volume,opts)) footwork.push(t);
  }
  function inflection(name) {
    const i = repetitions.get(name) || 0;
    repetitions.set(name, (i+1)%4);
    return [1, .967, 1.021, .986][i];
  }
  let enabled = true, warmed = false, disposed = false, webAudio = true, webAudioFails = 0, impactUntil = 0, level = .86, hidden = false, interrupted = false, scoreEpoch=0;
  let courtWarmIndex = 0, lowMemory = false, menuCount = 0;
  let duckDepth=0, musicDuck=1, lastStrike=null;
  try { wx.setInnerAudioOption?.({ obeyMuteSwitch: true, mixWithOther: true, success() {}, fail() {} }); } catch (_) {}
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
    // Let the room return smoothly behind the last syllable of a shout.
    const crowdGain = .48 + .52 * clamp((t - lastEffort - 95) / 160, 0, 1);
    let peakSum = 0, contactSum=0;
    for (const slot of slots) {
      if (!slot.busy) continue;
      const duck = !ducking ? 1 : slot.group === 'motion' ? .46 :
        slot.group === 'cue' || slot.group === 'ambience' || slot.group === 'skill' ? .38 : 1;
      // Far-side contact loses more direct sound than diffuse hall sound.
      // Change the balance within the same voice, before reserving headroom.
      const distance = slot.distant ? .78 + .19 * clamp((t-slot.started-12)/48,0,1) : 1;
      const room = slot.name === 'cheer' || slot.name === 'cheer-big' ? crowdGain : 1;
      slot.mix = clamp(slot.volume * level * duck * distance * room, 0, 1);
      if(slot.group === 'impact' || slot.group === 'voice')contactSum+=slot.mix*slot.peak;
      else peakSum+=slot.mix*slot.peak;
    }
    // Conservative headroom even if every transient lands on the same sample.
    const limit = .92 - music.reduce((sum,v)=>sum+v.level*v.peak,0);
    // Reserve a little headroom for the remaining ensemble if several long
    // voices are still present, even before the first impact voice ends.
    const contactLimit=Math.min(contactSum,limit*(ducking?.81:.46));
    const headroom=peakSum>0?Math.min(1,(limit-contactLimit)/peakSum):1;
    const contactGain=contactSum>0?Math.min(1,(limit-peakSum*headroom)/contactSum):1;
    for (const slot of slots) {
      if (!slot.busy) continue;
      const value = slot.mix * (slot.group === 'impact' || slot.group === 'voice'?contactGain:headroom);
      if (value !== slot.applied) { try { slot.ctx.volume = value; slot.applied = value; } catch (_) {} }
    }
  }
  function create(name) {
    if (disposed || typeof wx.createInnerAudioContext !== 'function') return null;
    const cap = webAudio ? MAX_CONTEXTS : 8;
    if (slots.length >= cap) {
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
      ctx.onError?.(() => {
        if (slot.dead) return;
        if (enhanced && ++webAudioFails >= 3) webAudio = false;
        remove(slot);
      });
      ctx.obeyMuteSwitch = true; ctx.loop = false; ctx.autoplay = false;
      ctx.src = clipPath(name);
    } catch (_) { if (enhanced && ++webAudioFails >= 3) webAudio = false; remove(slot); return null; }
    return slot.dead ? null : slot;
  }
  const loaded=new Set(),pending=new Map();
  const skillAccents=new Map(), fatigued=new Set();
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
  let musicWanted=null, musicEpoch=0, musicLast=now(), musicRequest=null, musicRetry=0, musicFails=0, musicEnabled=true;
  let musicTouchRetried = false;
  function removeMusic(v, remember=true) {
    const i=music.indexOf(v); if(i<0)return;
    if(remember && v.ready) {
      const cursor=Number.isFinite(v.ctx.currentTime)?v.ctx.currentTime:v.offset+(now()-v.started)/1000;
      positions.set(v.id, Math.max(0,cursor)%v.duration);
    }
    music.splice(i,1);
    try{v.ctx.volume=0;v.ctx.loop=false;}catch(_){}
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
    return audioReady && enabled && musicEnabled && !hidden && !interrupted && !disposed && !slots.some(s=>s.busy&&s.group==='music') ? musicWanted : null;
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
      musicRetry = now() + Math.min(40000, 5000 * 2 ** Math.min(3, Math.max(0, musicFails++ - 1)));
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
          id: wanted, ctx, level: 0, fade:0, applied: 0, peak: meta.peak, gain: meta.gain, duration: meta.duration,
          offset, started: now(), ready: !ctx.onPlay,
          play() {
            voice.started = now();
            try { ctx.play(); } catch (_) { fail(); }
          },
        };
        music.push(voice);
        ctx.onError?.(fail);
        ctx.onPlay?.(() => {
          if (!music.includes(voice)) { try{ctx.stop();}catch(_){} return; }
          voice.ready = true;
          voice.started = now();
          musicFails = 0;
        });
        ctx.loop = true;
        ctx.autoplay = false;
        ctx.obeyMuteSwitch = true;
        ctx.volume = 0;
        ctx.startTime = offset;
        ctx.src = meta.src || (root + '/' + name + '.wav');
        ctx.volume = 0; // Some native backends reset gain when assigning src.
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
    // Stage the handoff: keep loading silent, then fade out before fading
    // in. Two simultaneous rhythms are especially distracting during play.
    const outgoing=music.some(v=>v!==audible&&v.fade>0);
    const duck=t<impactUntil?1-duckDepth:1;
    musicDuck+=(duck-musicDuck)*(1-Math.exp(-dt/(duck<musicDuck?.018:.18)));
    for (let i = music.length - 1; i >= 0; i--) {
      const v = music[i];
      if(!v.ready&&t-v.started>12000){removeMusic(v,false);musicRetry=t+5000;continue;}
      v.fade=clamp(v.fade+(v===audible&&!outgoing?dt/.35:-dt/.18),0,1);
      v.level=Math.sin(v.fade*Math.PI/2)*v.gain*level*musicDuck;
      if (v.applied !== v.level) {
        try { v.ctx.volume = v.level; v.applied = v.level; } catch (_) {}
      }
      if(v!==audible&&v.id!==wanted&&v.fade===0)removeMusic(v);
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
      for(const v of [...music])if(v.id!==id&&!v.fade)removeMusic(v);
      if(id)this.stopScore();
    },
    updateMusic(){updateMusic();},
    get enabled() { return enabled; },
    set enabled(value) {
      value = !!value;
      if (enabled === value) return;
      enabled = value;
      if (!enabled) { this.stop(); releaseIdle(); }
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
    prepareContacts(players = []) {
      if (!enabled || hidden || disposed) return;
      // WeChat loads one court package. WebAudio decodes just the two athletes.
      const names = new Set(CONTACTS);
      if (wx.preloadSound && !lowMemory) for (const id of players) {
        for (const suffix of ['', '-drive', '-save', '-clear', '-jump']) {
          const name = 'voice-' + id + suffix;
          if (BANK[name]) names.add(name);
        }
      }
      for (const name of names) {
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
    resetSkillCues() { fatigued.clear(); skillAccents.clear();this.updateSkillField(null); },
    updateSkillField(m) {
      // One quiet breath of air or shore wash per beat. Both layers yield
      // their voice immediately to a real impact when the mixer is busy.
      const fields=m?.phase==='rally'&&enabled&&!hidden&&!disposed?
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
        this.play(clip,secondary?.84:1,{key,cooldown:secondary?.29:.085,
          priority:secondary?2:4,pitch:phase==='recast'?1.09:phase==='contact'?1.04:1});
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
        const epoch=scoreEpoch, startedAt=now(), wait=loadBank(audioRoot);
        wait.then(()=>{
          if(epoch!==scoreEpoch||!enabled||hidden||disposed)return;
          if(BANK[name].group!=='music'&&now()-startedAt>450)return;
          this.play(name,volume,opts);
        }).catch(()=>{});return false;
      }
      if(BANK[name].group==='music'){
        stopMusic();
        for(const s of [...slots])if(s.group==='music')remove(s);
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
      slot.swingSeat = opts.swingSeat;
      slot.distant = (group === 'impact' || group === 'voice') && opts.distant;
      slot.started = slot.used = t;
      slot.expectedEnd = t + meta.duration * 1000 / rate;
      slot.deadline = slot.expectedEnd + 350;
      slot.busy = true;
      if (group === 'impact') {
        // A rapid return can overlap the previous hall tail. Keep the new
        // attack at the front instead of sharing headroom equally with it.
        for (const other of active) {
          if (!other.dead && (other.group === 'impact' || other.group === 'voice') && t-other.started > 45 && t < other.expectedEnd)
            other.volume *= .16;
          // A fast defensive contact can arrive before the swing sample
          // crests. Keep that swish down through its entire follow-through.
          if (!other.dead && other.name.startsWith('swing') && other.swingSeat === opts.seat)
            other.volume *= .24;
        }
        const depth=opts.duck??.45;
        duckDepth=Math.max(t<impactUntil?duckDepth:0,depth);
        impactUntil=Math.max(impactUntil,t+58+depth*105);
      }
      applyMix();
      try {
        // New buffers start at zero. Seek only when replaying an ended clip.
        if (slot.played) slot.ctx.seek(0);
        slot.played = true; slot.ctx.play(); webAudioFails = 0; lastPlayed.set(key, t); return true;
      } catch (_) { remove(slot); return false; }
    },
    variant(kind, volume = 1, opts = {}) {
      const names = VARIANTS[kind] || [kind];
      let i = counters[kind] || 0;
      // Two shot types may use the same close-mic take. Prefer another
      // performance on consecutive returns when the subpackage is ready.
      if (lastStrike && BANK[names[i % names.length]]?.strike === lastStrike && names.length > 1) i++;
      counters[kind] = i + 1;
      const name = names[i % names.length], root = BANK[name]?.root;
      const clip = root && wx.loadSubpackage && !loaded.has(root) ? names[0] : name;
      const played = this.play(clip, volume, { ...opts, key: kind });
      if (played && BANK[clip].strike) lastStrike = BANK[clip].strike;
      return played;
    },
    hit(q, power, event = {}, pitch=1, near=true) {
      q = Number.isFinite(q) ? clamp(q, 0, 1) : .5;
      const shot = event.shot;
      const soft = ['drop','net','block'].includes(shot);
      // Saves are penalised in the quality calculation even with clean
      // contact. They still hit the strings, often at high incoming speed.
      let kind;
      if (event.feed || event.serve) kind = 'touch';
      else if (q < .4 && !event.save && !event.lowSave) kind = 'mishit';
      else if (shot === 'kill') kind = 'kill';
      else if (['drive','flatclear','push'].includes(shot)) kind = 'drive';
      else if (shot === 'slice' || shot === 'tumble') kind = 'brush';
      else if (soft) kind = 'touch';
      else if (power) kind = 'power';
      else kind = q >= .85 ? 'perfect' : 'hit';

      // Force changes level and space in the mix, never the pitch or
      // length of a racket. Honour an explicit caller playback rate.
      let strength = event.feed ? .48 : event.serve ? .60+.18*(event.servePower??.5) : shot === 'halfsmash' ? .82 : 1;
      if (Number.isFinite(event.impactForce)) strength *= .76 + .24 * clamp(event.impactForce,0,1);
      const driveHit = shot === 'drive' && !event.serve;
      const boost = event.highSmash ? 1.08 : driveHit ? 1.06 : 1 + .05 * clamp(event.jumpPower3D || 0,0,1);
      const volume = clamp((.82 + q * .18) * strength * boost,0,1);
      const duck = event.feed || event.serve ? .14 : kind === 'mishit' ? .26 :
        kind === 'touch' || kind === 'brush' ? .22 : power ? .58 : driveHit ? .48 : .36;
      this.variant(kind,volume,{duck,pitch,seat:event.p,distant:!near});
      this.effort(event, q, near);
    },
    effort(event, q, near = true) {
      const { charId, p, shot, rally = 0 } = event;
      if (!charId || event.feed || event.serve || event.device || event.dirty ||
          !audioReady || !enabled || hidden || disposed || interrupted) return false;
      const save = event.save || event.lowSave;
      const rule = EFFORT[save ? 'save' : shot];
      if (!rule || q < rule.quality || (shot === 'clear' && !save && rally < 4)) return false;
      const force = clamp(event.impactForce ?? q, 0, 1);
      const t = now();
      if (force < rule.force || t - lastEffort < 420) return false;
      const smash = !save && shot === 'smash';
      // Lead with the open take on a high contact. Subsequent shouted smashes
      // alternate performances, independent of muted, skipped and cold hits.
      let suffix = rule.suffix;
      if (smash) {
        const previous = lastSmash.get(p);
        if (previous === '' || (previous == null && event.highSmash)) suffix = '-jump';
      }
      const name = 'voice-' + charId + suffix, clip = BANK[name];
      if (!clip) return false;
      // Never queue a late exclamation behind a cold subpackage download.
      if (wx.loadSubpackage && !loaded.has(clip.root)) {
        loadBank(clip.root);
        return false;
      }
      // Keep the choice local and reproducible, outside the match RNG.
      const n = event.hitId ?? ++effortIndex;
      const hash = Math.imul((n + 1) ^ ((p + 1) * 131), 0x9e3779b1) >>> 0;
      const chance = rule.chance + clip.expression + (force - .75) * .3 + (rally >= 7 ? .08 : 0) +
        (event.highSmash || event.lowSave ? .10 : 0);
      if (hash / 0x100000000 >= chance) return false;
      const volume = rule.level * (.64 + .36 * force) * (event.highSmash ? 1.07 : 1);
      const played = this.play(name, volume, { key:'effort-' + p, cooldown:1.3,
        pitch:1 + (inflection(name)-1)*.65 + (force-.75)*.045, distant:!near });
      if (played) {
        lastEffort = t;
        if (smash) lastSmash.set(p, suffix);
      }
      return played;
    },
    swing(btn, style, swingSeat) {
      if (['kill','drive','block','push','net','tumble'].includes(style)) {
        const soft = ['block','net','tumble'].includes(style);
        this.variant('swing', soft ? .36 : style === 'drive' ? .82 : .69, {swingSeat,pitch:soft ? 1.12 : style === 'drive' ? 1.24 : 1.2});
      } else if (btn === 'smash' && style !== 'lift') {
        const half = style === 'halfsmash';
        this.play('swing-power', half ? .70 : .82, {swingSeat,pitch:inflection('swing-power')*(half ? 1.08 : 1)});
      } else this.variant('swing', btn === 'drop' ? .50 : .80, {swingSeat});
    },
    replayCue() { this.play(BANK['replay-in'] ? 'replay-in' : 'ready', .62); },
    step(event={},pitch=1) {
      const speed=clamp((event.v??4)/6,0,1);
      if(speed<.46||now()<impactUntil||now()-(footwork[footwork.length-1]??-Infinity)<215)return;
      playFootwork(({bamboo:'step-wood',sunset:'step-deck',harbor:'step-deck',aurora:'step-snow'})[this.venue]||'step',
        (.17+.43*speed)*(pitch<1?.53:1)*(event.foot?.90:1),
        {pitch:pitch*(.88+.11*speed+(event.foot?.065:0)),key:'foot-'+event.p,cooldown:pitch<1?.58:.30});
    },
    turn(e, local=true) {
      if(e.v<3.4||now()<impactUntil)return;
      const speed=clamp((e.v||0)/6,0,1);
      const planted=now()-(footwork[footwork.length-1]??-Infinity)<200;
      if(planted&&speed<.83)return;
      playFootwork('skid',(.23+.51*speed)*(planted?.62:1)*(local?1:.65),
        {pitch:(.83+.19*speed)*inflection('skid'),key:'skid',cooldown:.68});
    },
    reject() { this.play('reject'); },
    whiff() { this.play('whiff',1,{pitch:inflection('whiff')}); },
    net(e={}) {
      const force=clamp(e.force??.6,0,1);
      this.play(e.surface==='tape'?'net-tape':'net',.50+.50*force,{pitch:.88+.22*force,key:'net'});
    },
    floor() { this.play('floor'); },
    jump(local=true) { this.play('jump',local?1:.70,{pitch:inflection('jump')}); },
    land(local=true) { this.play('land',local?1:.70,{pitch:inflection('land')}); },
    point(won) { this.play(won ? 'point' : 'point-lost'); }, success() { this.play('success'); },
    whistle() { this.play('whistle', .6); }, cheer(big) { this.play(big ? 'cheer-big' : 'cheer'); },
    crowd(e,m) {
      if(!audioReady||!enabled||disposed||hidden||m.practice||e.feed||e.serve||e.device)return;
      if(e.type==='hit'){
        const save=e.save||e.lowSave;
        const perfect=e.tier==='perfect'||e.q>=.85;
        if(!save&&!e.highSmash&&!e.big&&!perfect)return;
        if(!lowMemory)loadBank(BANK['cheer-big'].root);
        // Space out reactions during rallies and leave the finish independent.
        this.play('cheer',(save||e.highSmash) ? .84 : .58,{key:'crowd-hit',cooldown:1.8,pitch:save?1.09:.98});
      }else if(e.type==='point'){
        const final=m.winner>=0||m.phase==='over';
        const big=final||!!e.banner||e.rally>=8||e.kind==='winner'&&e.rally>=5;
        const name=big&&!loadBank(BANK['cheer-big'].root)?'cheer-big':'applause';
        this.play(name,big?1:e.kind==='winner'?.82:.54,{key:'crowd-point',cooldown:.65,pitch:final?.97:1});
      }
    },
    // Explicit results (e.g. a reward) take the place of a tap on the same gesture.
    get menuCount() { return menuCount; },
    menu(role = 'click', volume = 1) {
      menuCount++;
      const name = role === 'click' ? role : 'menu-' + role;
      return this.variant(name, volume);
    },
    click() { return this.menu(); },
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
    tired(seat) {
      if (enabled && !hidden && Number.isInteger(seat)) fatigued.add(seat);
      this.play('tired');
    },
    checkRecovery(match, fresh) {
      if (!fatigued.size) return;
      // Don't chime for the automatic stamina refill between points.
      if (match?.phase !== 'rally') { fatigued.clear(); return; }
      for (const seat of fatigued) {
        if (match.players?.[seat]?.stamina >= fresh) {
          fatigued.delete(seat);
          this.play('recover');
        }
      }
    },
    blip() { this.play('blip'); }, win() { this.play('win'); }, lose() { this.play('lose'); },
    stop() {
      // Destroy active voices instead of recycling stop callbacks into a new hit.
      stopMusic();scoreEpoch++;for (const s of [...slots]) if (s.busy) remove(s);
      lastPlayed.clear(); repetitions.clear(); footwork.length=0; lastStrike=null;
      this.stopVoice();
      fatigued.clear(); skillAccents.clear(); impactUntil = duckDepth = 0; musicDuck=1;
    },
    stopVoice() {
      lastSmash.clear(); lastEffort = -Infinity; effortIndex = 0;
      lastPlayed.delete('effort-0'); lastPlayed.delete('effort-1');
      for (const slot of [...slots]) if (slot.busy && slot.group === 'voice') remove(slot);
    },
    stopScore() { scoreEpoch++;for(const slot of [...slots])if(slot.group==='music'||slot.group==='ambience')remove(slot); },
    suspend() { hidden = true; this.stop(); releaseIdle(); }, resume() { hidden = false; interrupted = false; },
    releaseCache() { lowMemory = true; releaseIdle(); },
    destroy() {
      wx.offAudioInterruptionBegin?.(onInterruptBegin);
      wx.offAudioInterruptionEnd?.(onInterruptEnd);
      this.stop(); for (const s of [...slots]) remove(s); disposed = true;
    },
    diagnostics() { return { contexts: slots.length, voices: slots.filter(s => s.busy).length, webAudio, enabled, hidden, interrupted, warmed, music:music.map(v=>v.id) }; },
  };
  const onInterruptBegin = () => {
    if (disposed) return;
    interrupted = true;
    A.stop();
  };
  const onInterruptEnd = () => {
    if (disposed) return;
    interrupted = false;
    if (hidden) return;
    for (const v of [...music]) if (v.ready && v.ctx.paused) {
      try { v.ctx.play(); } catch (_) { removeMusic(v, false); }
    }
    musicRetry = 0;
  };
  wx.onAudioInterruptionBegin?.(onInterruptBegin);
  wx.onAudioInterruptionEnd?.(onInterruptEnd);
  return A;
};
