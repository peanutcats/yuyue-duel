'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { minify_sync: minify } = require('terser');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'minigame');
const write = (name, data) => { const dest = path.join(out, name); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, data); };
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const sharedOnly = process.argv.includes('--shared-only');
const rehearseMigration = process.argv.includes('--rehearse-migration');
const verifyProduction = process.argv.includes('--verify-production');
const useTestServer = process.argv.includes('--use-test-server');
if ([rehearseMigration, verifyProduction, useTestServer].filter(Boolean).length > 1) {
  throw new Error('请在 --verify-production、--rehearse-migration 和 --use-test-server 中选择一个');
}
const previewFile = path.join(out, 'production-preview.js');
let preview = false;
if (verifyProduction) preview = 'production';
else if (rehearseMigration) preview = true;
else if (!useTestServer && fs.existsSync(previewFile)) {
  // Keep production verification on the phone as well as in the IDE after rebuilding.
  const previousPreview = require(previewFile);
  if (['production', 'production-local'].includes(previousPreview)) preview = 'production';
}
require('./build-story-v3');
execFileSync(process.execPath, [path.join(__dirname, 'export-story-art.js')], { stdio:'inherit' });
if (!sharedOnly) require('./gen-skill-icons')();
const shared = ['core', 'soundtrack', 'achievements', 'journey', 'tournament', 'cup-trial', 'cup-expedition', 'roster', 'cloud-save', 'player-identity', 'gear-looks', 'market-art', 'skill-icons', 'match', 'court3d', 'court3d-skills', 'court3d-skill-info', 'skill-guide', 'skill-replay-scenes', 'skill-replay', 'ai', 'court3d-ai', 'practice', 'character-art', 'character-sprite-data', 'portrait-motion', 'character-sprites', 'char', 'venues', 'render', 'court3d-motion', 'court3d-render', 'character-model3d', 'emote', 'skillfx', 'scenes', 'campaign', 'knowledge', 'story', 'story-play', 'story-games', 'story-beats', 'story-art', 'story-rules', 'gameplay'];
const hashes = {}, packagedShared = {};
const characterPackages = require('./package-character-bitmaps')({root, out, write});
function writeShared(name, source) {
  const file = name + '.js';
  // Shared modules communicate through YY and CommonJS. Only shorten local bindings.
  const { code } = minify({ [file]: source }, {
    compress: { passes: 2, keep_infinity: true },
    mangle: { properties: false },
    keep_classnames: true,
    keep_fnames: true,
    format: { max_line_len: 240 },
  });
  const data = code + '\n';
  write('shared/' + file, data);
  packagedShared[name] = sha256(data);
}
for (const name of shared) {
  const data = fs.readFileSync(path.join(root, 'js', name + '.js'));
  hashes[name] = sha256(data);
  writeShared(name, data.toString('utf8'));
}
writeShared('net-view', require('./bundle-client').guestViewSource());
write('production-preview.js', `'use strict';\nmodule.exports = ${JSON.stringify(preview)};\n`);
if (preview === true) console.log('此构建的体验版连接 yuyue-rehearsal，仅用于迁移演练。');
if (preview === 'production') console.log('此构建的开发版和体验版连接 yuyue-prod，使用正式 MySQL。请用测试微信账号。');
if (preview === false) console.log('此构建的开发版和体验版连接 yuyue-dev。');
if (sharedOnly) {
  const previous = JSON.parse(fs.readFileSync(path.join(out, 'build-manifest.json'), 'utf8'));
  write('build-manifest.json', JSON.stringify({ ...previous, shared: hashes, packagedShared }, null, 2) + '\n');
  console.log('微信共享逻辑已同步');
} else {
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
// Keep the full-colour master. The share card and web icon use the same indexed PNG.
const palette = 'split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=bayer:bayer_scale=4';
write('assets/images/icon.png', execFileSync(ffmpeg, ['-v','error','-i',path.join(root,'assets/icons/yuyue-wechat-icon.png'),
  '-filter_complex',palette,'-frames:v','1','-pix_fmt','pal8','-compression_level','9','-pred','mixed','-c:v','png','-f','image2pipe','pipe:1']));
// Original layered Foley, rendered once at build time, not in the frame loop.
const sound = require('./sound-design');
const audioHashes = {};
const effectsBank = sound.manifest();
for (const [name, effect] of Object.entries(sound.EFFECTS)) {
  const wav = sound.wav(effect.samples);
  const mainPath = 'assets/audio/' + name;
  // A 0.18 s cue (whistle) is not latency-critical; folding it into the MP3 set keeps the main package under budget.
  const compact = !effect.root && effect.duration >= .18 && ['skill','ambience','cue'].includes(effect.group);
  let packaged = wav;
  if (compact) {
    const src = mainPath + '.mp3', dest = path.join(out, src), temp = dest + '.' + process.pid + '.tmp';
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    try {
      // A seekable MP3 retains the encoder delay and padding for gapless decoding.
      execFileSync(ffmpeg, ['-v','error','-y','-f','wav','-i','pipe:0','-map_metadata','-1',
        '-c:a','libmp3lame','-b:a','112k','-write_xing','1','-f','mp3',temp], { input: wav });
      // The voice mixer limits simultaneous clips by their playback peaks.
      const pcm = execFileSync(ffmpeg, ['-v','error','-i',temp,'-f','f32le','pipe:1']);
      if (pcm.length !== effect.samples.length * 4) throw Error('Encoded cue duration changed: ' + name);
      let peak = 0;
      for (let i = 0; i < pcm.length; i += 4) peak = Math.max(peak, Math.abs(pcm.readFloatLE(i)));
      effectsBank[name].peak = Math.ceil(peak * 1000) / 1000;
      packaged = fs.readFileSync(temp);
      fs.renameSync(temp, dest);
    } finally { fs.rmSync(temp, { force: true }); }
    Object.assign(effectsBank[name], { src, format:'mp3', channels:1, sampleRate:sound.RATE });
  } else {
    write((effect.root || 'assets/audio') + '/' + name + '.wav', wav);
    fs.rmSync(path.join(out, mainPath + '.mp3'), { force: true });
  }
  if (compact || effect.root) fs.rmSync(path.join(out, mainPath + '.wav'), { force: true });
  if(name.startsWith('summer-')||['clamp','enter','intent','snap','bun','prediction','river','goose'].some(cue=>name==='story-'+cue)){const file=path.join(root,'assets/story/sixteen/audio',name+'.wav');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,wav);}
  audioHashes[name] = sha256(packaged);
}
const score = require('./build-score').buildScore(out);
Object.assign(audioHashes,score.files);
const audioBank = {...effectsBank,...score.bank};
// Long IEEE tails (0.7200000286102295) cost ~30 bytes per clip in the generated bank; four decimals is plenty.
const round4 = v => Math.round(v * 1e4) / 1e4;
const clipRows=[],skillGroups=new Map();
for(const [name,clip] of Object.entries(audioBank)){
  const { duration, peak, group, priority, gain, cooldown, ...extra } = clip;
  const fields = [round4(duration), round4(peak), group, priority, gain, cooldown];
  if (Object.keys(extra).length) fields.push(extra);
  const args=fields.map(v=>JSON.stringify(v)).join(',');
  if(clip.root?.startsWith('skill-sounds-')){
    if(!skillGroups.has(args))skillGroups.set(args,[]);
    skillGroups.get(args).push(name);
  }else clipRows.push(JSON.stringify(name)+': clip('+args+')');
}
const skillRows=[...skillGroups].map(([args,names])=>
  'for(const name of '+JSON.stringify(names)+') bank[name]=clip('+args+');');
write('src/audio-bank.js', "// Generated by tools/build-wechat.js.\n'use strict';\n" +
  "const clip = (duration,peak,group,priority,gain,cooldown,extra) => ({duration,peak,group,priority,gain,cooldown,...extra});\n" +
  'const bank = module.exports = {\n' + clipRows.join(',\n') + '\n};\n'+skillRows.join('\n')+'\n');
// Spoken dialogue from the previous world is deliberately absent from this build.
const scoreRoots=[...new Set(Object.values(audioBank).map(e=>e.root).filter(Boolean))];
for(const name of scoreRoots) {
  const entry = name === 'court-foley' ? '// Alternate contact Foley resource package.\n'
    : name.startsWith('skill-sounds-') ? '// Court skill Foley resource package.\n' : '// Original instrumental score resource package.\n';
  write(name+'/game.js',entry);
}
const gameConfig=JSON.parse(fs.readFileSync(path.join(out,'game.json'),'utf8'));
gameConfig.subpackages=[...scoreRoots,...characterPackages].map(name=>({name,root:name}));
write('game.json',JSON.stringify(gameConfig,null,2)+'\n');
write('build-manifest.json',JSON.stringify({appId:require('../minigame/config').appId,shared:hashes,packagedShared,story:{revision:'sixteen-v3',mainStages:59,voices:0},audio:{sampleRate:sound.RATE,scoreRevision:score.revision,files:audioHashes},voices:0},null,2)+'\n');
}
const omitted = new Set(require('../project.config.json').packOptions.ignore
  .filter(rule => rule.type === 'file' || rule.type === 'folder')
  .map(rule => path.join(out, rule.value)));
function bytes(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const file = path.join(dir, entry.name);
    if (omitted.has(file)) return sum;
    return sum + (entry.isDirectory() ? bytes(file) : fs.statSync(file).size);
  }, 0);
}
const subpackages = require('../minigame/game.json').subpackages;
const packages = Object.fromEntries(subpackages.map(({ root }) => [root, bytes(path.join(out, root))]));
const total = bytes(out);
const main = total - Object.values(packages).reduce((sum, size) => sum + size, 0);
const MiB = 1024 * 1024;
const oversized = Object.entries({ 主包: main, ...packages }).filter(([, size]) => size > 4 * MiB);
if (total > 30 * MiB) oversized.push(['总包', total]);
if (oversized.length) {
  throw new Error('微信包体超出构建预算：' + oversized.map(([name, size]) => `${name} ${size} 字节`).join('，'));
}
console.log(`微信工程已生成：${out}\nAppID: ${require('../minigame/config').appId}\n主包 ${(main/MiB).toFixed(2)} MiB（${main} 字节，余量 ${((4*MiB-main)/1024).toFixed(0)} KiB）；全部 ${(total/MiB).toFixed(2)} MiB；${subpackages.length} 个分包`);
