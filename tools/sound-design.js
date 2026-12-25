'use strict';
// Original procedural Foley: contact, string resonance, air and court reflections.
// This build-time renderer never runs in a match, and never uses gameplay RNG.
const RATE = 44100, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function random(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1); }
function seedOf(name) { let s = 2166136261; for (const c of name) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return s >>> 0; }
function filter(input, low, high) {
  const a = 1 - Math.exp(-TAU * low / RATE), b = 1 - Math.exp(-TAU * high / RATE);
  let lp = 0, hp = 0; const out = new Float64Array(input.length);
  for (let i = 0; i < input.length; i++) { lp += b * (input[i] - lp); hp += a * (lp - hp); out[i] = lp - hp; }
  return out;
}
function sound(duration, seed) {
  const n = Math.ceil(duration * RATE), rng = random(seed), noise = Float64Array.from({ length: n }, rng);
  const x = new Float64Array(n), bands = new Map();
  const band = (lo, hi) => { const k = lo + ':' + hi; if (!bands.has(k)) bands.set(k, filter(noise, lo, hi)); return bands.get(k); };
  function burst(at, amp, decay, lo, hi, attack = .0007) {
    const start = Math.floor(at * RATE), src = band(lo, hi);
    for (let i = start; i < n; i++) { const t = (i - start) / RATE; x[i] += amp * src[i] * (1 - Math.exp(-t / attack)) * Math.exp(-t / decay); }
  }
  function tone(at, amp, decay, freq, end = freq, attack = .001) {
    const start = Math.floor(at * RATE); let phase = 0;
    for (let i = start; i < n; i++) {
      const t = (i - start) / RATE, f = end + (freq - end) * Math.exp(-t / .012);
      phase += TAU * f / RATE;
      x[i] += amp * Math.sin(phase) * (1 - Math.exp(-t / attack)) * Math.exp(-t / decay);
    }
  }
  function air(at, length, amp, lo, hi) {
    const src = band(lo, hi), start = Math.floor(at * RATE), end = Math.min(n, start + Math.ceil(length * RATE));
    for (let i = start; i < end; i++) { const u = (i - start) / (end - start); x[i] += src[i] * amp * Math.pow(Math.sin(Math.PI * u), 2.2); }
  }
  function reflections(amount) {
    const dry = x.slice();
    // 5-tap diffused early reflections with gentle high-frequency air damping
    let damp = 0;
    const damped = new Float64Array(n);
    for (let i = 0; i < n; i++) { damp += .38 * (dry[i] - damp); damped[i] = damp; }
    for (const [delay, gain, soft] of [[.011, .46, false], [.019, -.34, false], [.031, .24, true], [.047, -.16, true], [.067, .11, true]]) {
      const offset = Math.floor(delay * RATE), src = soft ? damped : dry;
      for (let i = offset; i < n; i++) x[i] += src[i - offset] * amount * gain;
    }
  }
  // 2-pole resonant State-Variable Filter bandpass sweep for lush silky air,
  // ocean surf, brush strokes, silk swishes, and velocity whooshes.
  function whoosh(at, length, amp, from, to, q = 2.2) {
    const first = Math.floor(at * RATE), count = Math.max(1, Math.floor(length * RATE));
    let low = 0, band = 0;
    const damp = 1 / Math.max(.7, q);
    for (let j = 0; j < count && first + j < n; j++) {
      const u = j / count, freq = clamp(from * (to / Math.max(20, from)) ** u, 40, RATE * .38);
      const f = Math.min(.75, 2 * Math.sin(Math.PI * freq / RATE));
      const inp = noise[first + j];
      low += f * band;
      const high = inp - low - damp * band;
      band += f * high;
      x[first + j] += band * amp * Math.pow(Math.sin(Math.PI * u), 1.35);
    }
  }
  // Harmonic tone with configurable pitch-glide, warm overtones, and chorus shimmer.
  function richTone(at, amp, decay, freq, end = freq, opts = {}) {
    const start = Math.floor(at * RATE), attack = opts.attack ?? .0015, glide = opts.glide ?? .028;
    const h2 = opts.h2 ?? .24, h3 = opts.h3 ?? .08, shimmer = opts.shimmer ?? 0;
    let p1 = 0, p2 = 0;
    for (let i = start; i < n; i++) {
      const t = (i - start) / RATE;
      const env = (1 - Math.exp(-t / attack)) * Math.exp(-t / decay);
      if (env < 1e-4 && t > attack * 4) break;
      const f = end + (freq - end) * Math.exp(-t / glide);
      p1 += TAU * f / RATE;
      let sample = Math.sin(p1);
      if (h2) sample += h2 * Math.sin(p1 * 2) * Math.exp(-t / (decay * .62));
      if (h3) sample += h3 * Math.sin(p1 * 3) * Math.exp(-t / (decay * .42));
      if (shimmer) {
        p2 += TAU * f * (1 + shimmer) / RATE;
        sample = sample * .72 + Math.sin(p2) * .32;
      }
      x[i] += amp * sample * env;
    }
  }
  // Modal resonator for crystal, ice, metal, bell, coin, star, glass, and wood.
  function modal(at, amp, decay, freq, ratios = [1, 2.01, 3.03], shimmer = .0035) {
    ratios.forEach((r, idx) => {
      const f = freq * r;
      if (f > RATE * .42) return;
      const a = amp / (1 + idx * 1.45), d = decay / (1 + idx * .52);
      richTone(at, a, d, f, f, { attack: .0008, h2: idx === 0 ? .16 : 0, h3: 0, shimmer: idx > 0 ? shimmer : shimmer * .5 });
    });
  }
  // Tight low-mid impact body with phone-speaker-audible harmonic warmth.
  function punch(at, amp, decay = .075, startF = 210, endF = 68) {
    richTone(at, amp, decay, startF, endF, { attack: .0007, glide: .018, h2: .34, h3: .10 });
  }
  // Continuously move a band of noise through the gesture. Gusts open up
  // into a whistle, while the returning tide loses its high-frequency foam.
  function sweep(at,length,amp,from,to){
    whoosh(at, length, amp * .82, from, to, 1.8);
  }
  return { x, burst, tone, air, reflections, sweep, whoosh, richTone, modal, punch };
}
function finish(x, peak) {
  // Remove subsonic DC; apply a short fade so even incidental tails end cleanly.
  let previous = 0, dc = 0, max = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]; dc = v - previous + .996 * dc; previous = v;
    const inFade = Math.min(1, i / 12), outFade = Math.min(1, (x.length - 1 - i) / (RATE * .012));
    x[i] = Math.tanh(dc * .85) * inFade * outFade; max = Math.max(max, Math.abs(x[i]));
  }
  return Float32Array.from(x, v => max ? v / max * peak : 0);
}
const Foley = require('../js/foley');
function contact(kind, variation) { return Foley.render(kind, variation); }
const EFFECTS = {};
function add(name, samples, group, priority, gain, cooldown = 0) {
  let peak = 0; for (const value of samples) peak = Math.max(peak, Math.abs(value));
  EFFECTS[name] = { samples, duration: samples.length / RATE, peak, group, priority, gain, cooldown };
}
for (const [kind, variants] of [['hit', 3], ['perfect', 3], ['power', 3], ['touch', 2], ['kill', 2], ['mishit', 2]]) {
  for (let i = 0; i < variants; i++) {
    const name = i ? `${kind}-${i + 1}` : kind;
    add(name, contact(kind, i, seedOf(name)), 'impact', 5, .82);
    if (i) EFFECTS[name].root = 'court-foley';
  }
}
for(const kind of ['drive','brush'])add(kind,contact(kind,0),'impact',5,.82);
add('net-tape',Foley.render('net-tape'),'court',3,.65,.07);
add('skid',Foley.render('skid'),'motion',2,.39,.19);
for (const [name, kind, v] of [['swing','swing',0],['swing-2','swing',1],['swing-power','swing-power',0]])
  add(name,Foley.render(kind,v),'motion',2,.38,.045);
for(const [name,group,gain] of [['floor','court',.5],['net','court',.6],['jump','motion',.35],['land','motion',.42],['step','motion',.30]])
  add(name,Foley.render(name),group,name==='net'?3:1,gain,name==='step'?.14:.07);
for(const name of ['office-return','paper-fold','paper-glide'])
  add(name,Foley.render(name),'skill',4,.46,.12);
for(const name of ['step-wood','step-deck','step-snow'])add(name,Foley.render(name),'motion',1,.30,.14);
// Crowd reactions start behind the racket transient. Offset small groups of
// clappers and pitched voices so the swell has depth, without runtime synthesis.
for (const [name, length, people, voices] of [
  ['cheer', .72, 4, 28], ['applause', 1.04, 17, 0], ['cheer-big', 1.64, 25, 48],
]) {
  const s=sound(length,seedOf(name)), r=random(seedOf(name)), unit=()=>.5+.5*r();
  for(let i=0;i<people;i++){
    const period=.18+.122*unit(), strength=.20+.23*unit();
    for(let at=.09+.24*unit();at<length-.12;at+=period+.028*r()){
      const amp=strength*(.8+.2*r())*Math.min(1,(length-at)*2);
      s.burst(at,amp,.008,1400,9300);
      s.burst(at+.002,amp*.9,.023,400,1850);
      s.tone(at,amp*.07,.009,970+170*r(),620);
    }
  }
  if(voices){
    s.air(.06,length*.88,.38,320,2800);
    for(let i=0;i<voices;i++){
      const at=.075+unit()*length*.22, dur=(length-at)*(.53+.44*unit());
      const base=195+unit()*230, lift=.16+.35*unit(), amp=.011+.013*unit();
      let phase=unit()*TAU;
      for(let j=0;j<dur*RATE;j++){
        const t=j/RATE,u=t/dur;
        phase+=TAU*base*(1+lift*Math.sin(3.4*u)+.013*Math.sin(34*t))/RATE;
        const vowel=Math.sin(phase)+.68*Math.sin(2*phase)+.32*Math.sin(3*phase)+.12*Math.sin(5*phase);
        s.x[Math.floor(at*RATE)+j]+=amp*vowel*Math.sin(Math.PI*u)**1.4;
      }
    }
  }
  s.reflections(.74);
  add(name, finish(s.x,name==='cheer-big'?.54:.45), 'ambience', 0, .48, .75);
}
function pluck(s, at, f, amp = .24, decay = .05) { s.tone(at, amp, decay, f); s.tone(at, amp * .22, decay * .55, f * 2.01); s.burst(at, amp * .22, .003, 1300, 4200); }
for (const name of ['click', 'blip', 'ready', 'point', 'point-lost', 'success', 'win', 'lose', 'whistle', 'replay-in']) {
  const duration = { click: .045, blip: .035, ready: .26, point: .30, 'point-lost': .24, success: .23, win: .85, lose: .58, whistle: .18, 'replay-in': .28 }[name];
  const s = sound(duration, seedOf(name));
  if (name === 'click') { s.burst(0, .25, .004, 850, 4200); pluck(s, 0, 760, .16, .009); }
  if (name === 'blip') pluck(s, 0, 920, .1, .007);
  if (name === 'ready') [988, 1319].forEach((f, i) => pluck(s, i * .075, f, .25, .045));
  if (name === 'point') [660, 880].forEach((f, i) => pluck(s, .06 + i * .055, f, .20, .045));
  if (name === 'point-lost') pluck(s, .06, 440, .16, .045);
  if (name === 'success') [784, 988].forEach((f, i) => pluck(s, .025 + i * .055, f, .15, .04));
  if (name === 'win') [523, 659, 784, 1046].forEach((f, i) => pluck(s, .035 + i * .12, f, .26, .13));
  if (name === 'lose') [392, 330, 262].forEach((f, i) => pluck(s, .035 + i * .12, f, .19, .09));
  if (name === 'whistle') { s.tone(0, .14, .055, 2300, 2420, .009); s.tone(0, .035, .042, 2630, 2560, .009); s.air(0, .12, .045, 2000, 4000); }
  if (name === 'replay-in') { s.sweep(0, .22, .26, 420, 2600); [784, 1175].forEach((f, i) => pluck(s, .03 + i * .055, f, .16, .065)); }
  const soft = ['click', 'blip', 'success', 'point-lost', 'replay-in'].includes(name);
  add(name, finish(s.x, soft ? .25 : .48), 'cue', name === 'win' || name === 'lose' ? 4 : 1, name === 'blip' ? .23 : .48, name === 'blip' ? .075 : .08);
}
for (const [name, kind] of [
  ['skill', 'focus'], ['skill-power', 'power'], ['skill-flow', 'flow'], ['skill-time', 'time'],
  ['skill-wind', 'wind'], ['skill-mirage', 'mirage'], ['skill-ice', 'ice'], ['skill-prism', 'prism'],
  ['skill-silk', 'silk'], ['skill-ink', 'ink'],
]) {
  const s = sound(kind === 'ice' || kind === 'prism' || kind === 'silk' || kind === 'ink' ? .38 : .43, seedOf(name));
  if (kind === 'power') {
    // 爆发强攻：紧实胸腔低频冲击 + 炽烈破空爆鸣 + 上扬强力五度和声
    s.punch(0, .44, .085, 225, 76);
    s.burst(0, .52, .026, 480, 5600);
    s.whoosh(.008, .22, .38, 420, 4400, 2.2);
    [330, 494, 659, 988].forEach((f, i) => s.modal(.02 + i * .032, .16, .11, f, [1, 2.0, 3.01], .004));
  }
  if (kind === 'flow') {
    // 流水/水月：丝滑潮涌扫频 + 晶莹水珠模态琶音 + 柔润泛音
    s.whoosh(0, .34, .34, 340, 2600, 2.4);
    s.whoosh(.12, .26, .22, 2400, 720, 1.9);
    [659, 880, 1175, 1319].forEach((f, i) => s.modal(i * .048, .18, .12, f, [1, 1.99, 2.98], .005));
    s.richTone(.02, .14, .22, 440, 659, { glide: .09, h2: .22, shimmer: .004 });
  }
  if (kind === 'time') {
    // 时间/慢镜：下行晶钟减速 + 空灵低频下潜 + 空间折光尾韵
    s.whoosh(0, .30, .28, 3600, 380, 2.8);
    s.richTone(.01, .22, .26, 580, 245, { glide: .11, h2: .25, shimmer: .006 });
    [1319, 988, 784, 587].forEach((f, i) => s.modal(i * .064, .18, .13, f, [1, 2.38, 3.82], .005));
  }
  if (kind === 'wind') {
    // 疾风/轻功：清脆高速破风呼啸 + 轻盈风铃高音三和弦
    s.whoosh(0, .26, .52, 680, 6200, 2.6);
    s.whoosh(.09, .24, .28, 4600, 1100, 2.0);
    s.richTone(.01, .16, .15, 440, 1175, { glide: .065, h2: .18 });
    [880, 1175, 1319, 1760].forEach((f, i) => s.modal(.025 + i * .038, .15, .095, f, [1, 2.01], .004));
  }
  if (kind === 'mirage') {
    // 幻影/折影：空灵双声失谐折射 + 玻璃星光微颤尾韵
    s.whoosh(.01, .32, .26, 1200, 5400, 3.0);
    [1046, 1397, 1175, 1568].forEach((f, i) => s.modal(i * .052, .18, .13, f, [1, 1.012, 2.52], .007));
    s.richTone(.03, .13, .24, 1046, 1062, { glide: .12, shimmer: .008 });
  }
  if (kind === 'focus') {
    // 专注/战术：清脆起势微冲击 + 明亮质感五度泛音和弦
    s.punch(0, .20, .055, 240, 115);
    s.burst(0, .26, .016, 850, 5600);
    s.whoosh(.01, .22, .24, 650, 3400, 2.0);
    [523, 784, 1046, 1568].forEach((f, i) => s.modal(i * .04, .18, .11, f, [1, 2.0, 3.02], .0035));
  }
  if (kind === 'ice') {
    // 霜结/冰区：高频冰晶清脆炸裂 + 寒霜玻璃泛音星芒
    s.burst(0, .44, .014, 2800, 10500);
    s.burst(.022, .28, .018, 3600, 9600);
    s.whoosh(.015, .24, .24, 5200, 1800, 3.2);
    [1568, 2093, 2637, 3136].forEach((f, i) => s.modal(.01 + i * .036, .16, .11, f, [1, 1.58, 2.94], .005));
  }
  if (kind === 'prism') {
    // 棱镜/反射板：清透水晶折光击响 + 渐升彩光泛音列
    s.burst(0, .30, .010, 2200, 9200);
    s.whoosh(.01, .20, .22, 1400, 6200, 3.0);
    [880, 1109, 1319, 1760].forEach((f, i) => s.modal(i * .042, .19, .12, f, [1, 2.66, 4.10], .0045));
  }
  if (kind === 'silk') {
    // 丝带/蝶域：柔韧丝绸拂风 + 轻盈古筝/竖琴泛音滑拨
    s.whoosh(0, .26, .38, 1200, 5800, 2.5);
    s.whoosh(.11, .22, .22, 4200, 1400, 2.2);
    s.richTone(.01, .16, .16, 659, 1319, { glide: .075, h2: .26, shimmer: .005 });
    [988, 1319, 1568, 1976].forEach((f, i) => s.modal(.025 + i * .04, .16, .11, f, [1, 2.01], .004));
  }
  if (kind === 'ink') {
    // 墨韵/藏羽：沉稳笔锋破纸扫墨 + 古韵五声余响
    s.punch(0, .24, .065, 195, 88);
    s.whoosh(0, .22, .44, 540, 3600, 2.1);
    s.burst(.018, .28, .016, 520, 3200);
    [587, 880, 1046, 1319].forEach((f, i) => s.modal(.02 + i * .044, .18, .13, f, [1, 2.02, 3.05], .003));
  }
  s.reflections(.26); add(name, finish(s.x, .60), 'skill', 4, .60, .12);
}
for (const [name,duration] of [['door',.48],['paper',.34],['steps',.52],['keyboard',.32],['rain',.85],['switch',.08],['bus',.7]]) {
  const s=sound(duration,seedOf('story-'+name));
  if(name==='door'){s.burst(0,.4,.04,150,1500);s.tone(.03,.12,.13,370,260);s.burst(.28,.25,.022,200,1800);}
  if(name==='paper'){s.air(0,.16,.55,1200,7000);s.air(.16,.16,.33,1600,6000);}
  if(name==='steps')for(const at of [0,.22,.42]){s.burst(at,.3,.014,250,1800);s.tone(at,.1,.025,270,150);}
  if(name==='keyboard')for(const at of [0,.045,.10,.18,.245]){s.burst(at,.18,.006,1600,4200);s.tone(at,.08,.007,1100,700);}
  if(name==='rain'){s.air(0,.82,.35,900,7000);for(const at of [.12,.28,.36,.57])s.burst(at,.06,.02,1200,5000);}
  if(name==='switch'){s.burst(0,.5,.006,1200,5000);s.tone(0,.06,.01,700,400);}
  if(name==='bus'){s.air(0,.67,.5,120,700);s.tone(.03,.1,.22,130,96);}
  add('story-'+name,finish(s.x,name==='rain'?.25:.4),'cue',1,.46,.08);
  if(['rain','bus','door','paper','steps','keyboard'].includes(name))EFFECTS['story-'+name].root='summer-score';
}
function wav(samples, rate = RATE) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(clamp(v, -1, 1) * 32767), 44 + i * 2)); return data;
}
function manifest() { return Object.fromEntries(Object.entries(EFFECTS).map(([name, { samples, ...meta }]) => [name, meta])); }
// 互动表情：轻快的小音效（音量低于击球，不抢比赛声音）
for (const [name, duration] of [['emote-pop', .16], ['emote-sparkle', .34], ['emote-bonk', .26], ['emote-slip', .42], ['emote-sip', .3]]) {
  const s = sound(duration, seedOf(name));
  if (name === 'emote-pop') { s.tone(0, .3, .03, 520, 880, .002); pluck(s, .05, 1175, .14, .03); }
  if (name === 'emote-sparkle') [1319, 1568, 2093, 2637].forEach((f, i) => pluck(s, i * .055, f, .14, .06));
  if (name === 'emote-bonk') { s.tone(0, .45, .05, 260, 150); s.burst(0, .35, .012, 300, 2400); pluck(s, .07, 1760, .12, .05); pluck(s, .12, 2093, .1, .05); }
  if (name === 'emote-slip') { s.tone(0, .26, .3, 1400, 380, .004); s.air(0, .2, .12, 1500, 4500); s.tone(.3, .2, .04, 300, 200); }
  if (name === 'emote-sip') for (const at of [0, .07, .13, .2]) { s.tone(at, .16, .025, 700 + at * 900, 1100 + at * 900); }
  add(name, finish(s.x, .34), 'cue', 1, .4, .1);
}

// Goose Bay chapter fragments share the score's acoustic palette.
const summer=require('./score/summer');
for(const count of summer.counts){
  const {mono,pair}=summer.theme(count,RATE), name='summer-'+count;
  add(name,mono,'music',0,.46,2);
  EFFECTS[name].root='summer-score';
  // Keep the mono reference for waveform tests, omit raw audio from the runtime metadata.
  Object.defineProperty(EFFECTS[name],'stereo',{value:pair});
}
for(const name of ['clamp','enter','intent','snap','bun','prediction','river','goose']){
 const s=sound(name==='river'?1.5:name==='enter'?.85:name==='prediction'?.7:.3,seedOf('sixteen-'+name));
 if(name==='clamp'){s.burst(0,.6,.006,900,4800);pluck(s,.04,530,.18,.08);}
 if(name==='enter'){s.air(0,.62,.45,800,6800);[784,1175,1568].forEach((f,i)=>pluck(s,.13+i*.15,f,.1,.2));}
 if(name==='intent')pluck(s,0,1319,.22,.14);
 if(name==='snap'){s.burst(0,.9,.013,1500,8800);s.tone(.01,.17,.09,410,180);}
 if(name==='bun'){pluck(s,0,494,.18,.06);pluck(s,.09,659,.15,.05);}
 if(name==='prediction')[392,523,659,784].forEach((f,i)=>pluck(s,i*.12,f,.2,.18));
 if(name==='river'){s.air(0,1.45,.45,160,1500);s.air(.2,1.2,.13,1600,3700);}
 if(name==='goose'){s.tone(0,.22,.13,495,380,.005);s.tone(.02,.1,.1,987,754,.005);}
 add('story-'+name,finish(s.x,name==='snap'?.45:.24),'cue',name==='snap'?4:1,.4,.13);
 if(name==='river')EFFECTS['story-'+name].root='summer-score';
}
// Long-form stereo music is built separately; Foley stays tiny and uncompressed.
// Breath and a restrained frame rattle make low stamina/strained contact audible.
for(const [name,kind]of [['tired','breath'],['recover','chime'],['skill-mechanical','ratchet']]){
  const s=sound(.35,seedOf(name));
  if(kind==='breath')s.air(0,.30,.3,400,2400);
  if(kind==='chime'){pluck(s,0,660,.15,.06);pluck(s,.08,880,.12,.07);}
  if(kind==='ratchet'){
    s.punch(0,.22,.055,260,120);
    for(const [idx,at] of [0,.038,.078,.12].entries()){
      s.burst(at,.34,.006,900+idx*350,5600);
      s.modal(at,.18,.045,520+idx*165,[1,2.14,3.72],.003);
    }
    s.whoosh(.07,.22,.28,1100,5200,2.4);
    s.reflections(.22);
  }
  add(name,finish(s.x,kind==='ratchet'?.54:.28),kind==='ratchet'?'skill':'cue',kind==='ratchet'?4:1,kind==='ratchet'?.56:.36,name==='tired'?4:kind==='ratchet'?.12:1);
}
// Story-only & optional emote cues live with the existing story score so the main package stays comfortably under 4 MiB.
for(const name of ['story-enter','story-prediction','story-steps','story-door','story-goose','story-bun','story-clamp','story-intent','story-snap','story-switch','emote-slip','emote-sparkle','emote-sip','emote-bonk','emote-pop','paper-fold'])if(EFFECTS[name])EFFECTS[name].root='summer-score';
EFFECTS['cheer-big'].root='summer-score';
// The result and its two cues share the score package instead of the main bundle.
const endingPackage = require('../js/soundtrack').TRACKS.victory.root;
for (const name of ['win', 'lose']) EFFECTS[name].root = endingPackage;

// 羽冠试炼增益触发音：每个「效果家族」一个可辨识的短促动机，音量压在击球之下，
// 让「回气 / 充能 / 削质 / 抽体 / 迟滞 / 急坠 / 暴击 / 共鸣 / 金卡 / 技强 / 对手 / 护体」听得出区别。
const CUE = [
  // 回气：两声上行钟音 + 一口轻气
  ['cue-heal', .36, s => { pluck(s, 0, 660, .17, .07); pluck(s, .07, 880, .15, .085); s.air(0, .26, .11, 600, 3600); }, .30, 2, .46, .16],
  // 充能：电流上扬 + 三连上行拨音
  ['cue-charge', .30, s => { s.air(0, .2, .20, 1800, 7200); s.tone(0, .10, .10, 420, 1240, .004); [523, 784, 1046].forEach((f, i) => pluck(s, i * .045, f, .15, .05)); }, .32, 2, .46, .14],
  // 削质：闷响 + 下滑音，接球质量被压低
  ['cue-weaken', .30, s => { s.burst(0, .34, .020, 300, 2200); s.tone(.01, .20, .12, 520, 260, .004); pluck(s, .03, 392, .12, .06); }, .34, 3, .48, .16],
  // 抽体：低频虹吸 + 收尾的短促抽气
  ['cue-drain', .32, s => { s.air(0, .24, .28, 200, 1600); s.tone(.02, .22, .16, 180, 92, .010); s.burst(.17, .20, .020, 500, 3000); }, .34, 3, .50, .18],
  // 迟滞：冰晶碎裂 + 低沉拖尾
  ['cue-slow', .32, s => { s.burst(0, .30, .020, 2600, 9000); s.tone(0, .16, .20, 300, 180, .006); pluck(s, .05, 1568, .10, .07); }, .32, 2, .46, .18],
  // 急坠：下坠哨音
  ['cue-leaf', .30, s => { s.tone(0, .20, .20, 1500, 600, .005); s.air(0, .24, .15, 1500, 6000); pluck(s, .02, 1175, .10, .06); }, .30, 2, .44, .16],
  // 暴击：尖锐爆裂 + 明亮三和弦
  ['cue-crit', .28, s => { s.burst(0, .60, .014, 1200, 8000); s.tone(0, .30, .07, 220, 110, .001); [784, 1175, 1568].forEach((f, i) => pluck(s, .01 + i * .03, f, .16, .07)); }, .42, 4, .52, .20],
  // 共鸣：四音和声渐起 + 空间尾韵
  ['cue-synergy', .40, s => { [523, 659, 784, 1046].forEach((f, i) => pluck(s, i * .05, f, .16, .14)); s.tone(.02, .12, .26, 262, 524, .020); s.air(.04, .30, .10, 900, 5000); }, .40, 4, .50, .24],
  // 金卡：高频闪烁琶音
  ['cue-gold', .36, s => { [1319, 1568, 2093, 2637].forEach((f, i) => pluck(s, i * .045, f, .14, .08)); s.air(.02, .26, .10, 3000, 9000); }, .34, 3, .48, .22],
  // 技强：干脆起势 + 五度和音
  ['cue-cast', .28, s => { s.burst(0, .22, .020, 600, 5000); [587, 880, 1175].forEach((f, i) => pluck(s, i * .04, f, .17, .08)); }, .32, 2, .46, .14],
  // 对手触发：低沉两声警示
  ['cue-rival', .32, s => { s.tone(0, .26, .12, 196, 147, .006); s.burst(0, .20, .030, 200, 1400); pluck(s, .08, 294, .14, .08); }, .34, 3, .48, .22],
  // 护体：盾钟 + 低频托底
  ['cue-guard', .36, s => { pluck(s, 0, 494, .20, .12); pluck(s, .06, 740, .16, .12); s.tone(0, .14, .16, 220, 220, .010); s.air(.02, .24, .08, 1200, 4200); }, .34, 3, .48, .22],
];
for (const [name, duration, paint, peak, priority, gain, cooldown] of CUE) {
  const s = sound(duration, seedOf(name));
  paint(s);
  s.reflections(.18);
  add(name, finish(s.x, peak), 'cue', priority, gain, cooldown);
  // 主包已经贴着 4 MiB 上限：试炼触发音随球场技能音效分包下发，主包只保留元数据。
  EFFECTS[name].root = 'skill-sounds-0';
}
require('./skill-foley')({sound,finish,seedOf,add,effects:EFFECTS});
module.exports = { RATE, EFFECTS, wav, manifest, sound, seedOf, random, finish };
