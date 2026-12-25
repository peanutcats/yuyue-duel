'use strict';
// Render an offline listening sample through the actual runtime selector/mixer.
// Run after npm run build:wechat. Inspect the actual packaged audio, including MP3 padding.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { RATE, wav } = require('./sound-design');
const bank = require('../minigame/src/audio-bank');
const EFFECTS = {};
for (const [name, meta] of Object.entries(bank)) {
  if (meta.group === 'music') continue;
  const format = meta.format || 'wav';
  const file = path.resolve(__dirname, '../minigame', meta.root || 'assets/audio', name + '.' + format);
  const bytes = execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v','error','-i',file,'-f','f32le','pipe:1']);
  const samples = new Float32Array(bytes.length / 4);
  let peak=0;
  for(let i=0;i<samples.length;i++) {
    samples[i]=bytes.readFloatLE(i*4);
    peak=Math.max(peak,Math.abs(samples[i]));
  }
  assert.ok(Math.abs(samples.length/RATE-meta.duration)<.005,name+' length');
  assert.ok(peak<.95 && peak>.05 && Math.abs(peak-meta.peak)<.0012,name+' decoded peak');
  EFFECTS[name]={...meta,peak,samples,file};
}
const createAudio = require('../minigame/src/audio');
const output = path.resolve(__dirname, '../output/wechat-sfx');
fs.mkdirSync(output, { recursive: true });
let time = 0;
const voices = [];
const wx = { setInnerAudioOption() {}, createInnerAudioContext() {
  const ctx = {
    playbackRate: 1, volume: 0, onEnded(fn) { this.ended = fn; }, onError() {},
    play() { this.start = time; this.playing = true; }, stop() { this.playing = false; }, destroy() { this.playing = false; }, seek() {},
    set src(value) { this.name = path.basename(value, path.extname(value)); },
  };
  voices.push(ctx); return ctx;
} };
const A = createAudio(wx, { now: () => time * 1000 });
const timeline = [
  [.2, '轻吊', () => A.hit(.9, false, { shot: 'drop' })],
  [1.1, '凌风平抽', () => A.hit(.95, false, { shot:'drive', impactForce:.87, p:0, charId:'lingfeng', hitId:2 })],
  [2, '沧澜救球', () => A.hit(.47, false, { shot:'lift', lowSave:true, impactForce:.63, p:1, charId:'canglan', hitId:3 },1,false)],
  [2.9, '瑞宝重杀', () => A.hit(.95, true, { shot:'smash', impactForce:1, p:0, charId:'ruibao', hitId:5 })],
  [3.4, '擦切', () => A.hit(.9,false,{shot:'slice',impactForce:.44})],
  [4, '挥拍', () => A.swing('clear')], [4.12, '高远', () => A.hit(.8, false, { shot: 'clear' })],
  [4.65, '轻挥', () => A.swing('drop')], [4.77, '吊球', () => A.hit(.85, false, { shot: 'drop' })],
  [5.2, '起跳', () => A.jump()], [5.4, '重挥', () => A.swing('smash')],
  [5.52, '苗苗跳杀', () => A.hit(.96, true, { shot:'smash', highSmash:true, p:1, charId:'miaomiao', hitId:8 })], [5.72, '落地', () => A.land()],
  [5.9, '挥拍', () => A.swing('clear')], [6.01, '防守平抽', () => A.hit(.48, false, { shot: 'drive', impactForce:.86 })],
  [6.5, '挥拍', () => A.swing('smash')], [6.61, '扑球', () => A.hit(.91, true, { shot: 'kill' })],
  [7.05, '落球', () => A.floor()], [7.07, '得分', () => A.point(true)],
  [7.12, '普通掌声', () => A.crowd({type:'point',rally:3,kind:'winner'},{winner:-1})],
  [8.6, '风口急转', () => A.courtSkill('fengkou','cast',0)],
  [9.6, '冻结窗格', () => A.courtSkill('shuangji','cast',1)],
  [10.35, '回潮', () => A.courtSkill('huichao','cast',0)],
  [11.3, '脚步', () => A.step({p:0,v:6})], [11.62, '急停', () => A.turn({v:6})],
  [12.12, '挥拍', () => A.swing('clear')], [12.35, '挥空', () => A.whiff()],
  [12.9, '技能不可用', () => A.reject()],
  [13.5, '果哥扣杀', () => A.hit(.98,true,{shot:'smash',highSmash:true,p:0,charId:'guoge',hitId:10})],
  [13.52, '精彩球欢呼', () => A.crowd({type:'hit',q:.98,highSmash:true},{phase:'rally'})],
  [14.12, '落球', () => A.floor()], [14.13, '制胜分', () => A.point(true)],
  [14.15, '赛点欢呼与掌声', () => A.crowd({type:'point',rally:12},{winner:0,phase:'over'})],
  [14.76, '获胜', () => A.win()],
  ...['open','click','select','select','off','on','back','confirm','reward'].map((role,i)=>
    [16.4+i*.35,'菜单 · '+role,()=>A.menu(role)]),
];
const samples = new Float32Array(Math.ceil(20.3 * RATE));
let event = 0, peak = 0;
for (let i = 0; i < samples.length; i++) {
  time = i / RATE;
  while (event < timeline.length && timeline[event][0] <= time) timeline[event++][2]();
  if (i % 441 === 0) A.update();
  let x = 0;
  for (const voice of voices) if (voice.playing) {
    const e = EFFECTS[voice.name], j = Math.floor((time - voice.start) * RATE * voice.playbackRate);
    if (j >= e.samples.length) { voice.playing = false; voice.ended?.(); }
    else if (j >= 0) x += e.samples[j] * voice.volume;
  }
  samples[i] = x; peak = Math.max(peak, Math.abs(x));
}
fs.writeFileSync(path.join(output, 'new-sound-demo.wav'), wav(samples));
const report = { sampleRate: RATE, effects: Object.keys(EFFECTS).length, demoPeak: peak, timeline: timeline.map(([at, label]) => ({ at, label })), clips: {} };
for (const [name, effect] of Object.entries(EFFECTS)) {
  let energy = 0, mean = 0;
  for (const x of effect.samples) { energy += x * x; mean += x; }
  const attack = effect.samples.findIndex(x=>Math.abs(x)>.1)*1000/RATE;
  assert.ok(Math.abs(mean/effect.samples.length)<.004 && energy/effect.samples.length>1e-6,name+' DC or silence');
  if(effect.group==='impact')assert.ok(attack>=0 && attack<4,name+' attack');
  report.clips[name] = { attackMs:attack, seconds: effect.duration, peak: effect.peak, rms: Math.sqrt(energy / effect.samples.length), dc: mean / effect.samples.length };
}
fs.writeFileSync(path.join(output, 'audio-audit.json'), JSON.stringify(report, null, 2) + '\n');
assert.ok(peak<=.92);
require('./sfx/audition')(output, EFFECTS);
A.destroy();
console.log(`试听片段：${path.join(output, 'new-sound-demo.wav')}\n${Object.keys(EFFECTS).length} 个音效，示例长 20.3 秒，峰值 ${peak.toFixed(4)}`);
