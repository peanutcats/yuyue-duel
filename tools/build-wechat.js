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
// A one-off production check never persists into an ordinary or shared-only build.
const preview = verifyProduction ? 'production' : rehearseMigration;
const split = process.argv.includes('--split-match');
const direct = require('./wechat-direct')(process.argv.slice(2));
const buildInfo = { version: require('../minigame/config').version, rosterV: 2,
  ...(direct && { direct }),
  ...(split && { matchService: 'yuyue-match' }),
  preview: preview === 'production' ? 'production' : preview ? 'rehearsal' : 'development' };
if (!sharedOnly) require('./gen-skill-icons')();
const shared = ['core', 'soundtrack', 'achievements', 'journey', 'tournament', 'cup-trial', 'cup-expedition', 'cup-cards', 'cup-evolution', 'cup-relics', 'cup-loadout', 'roster', 'cloud-save', 'player-identity', 'gear-looks', 'market-art', 'skill-icons', 'forge-art', 'prism-art', 'tide-art', 'luna-art', 'vibe-art', 'tempest-art', 'match', 'skill-guide', 'skill-replay-scenes', 'skill-replay', 'ai', 'practice', 'character-art', 'character-sprite-data', 'portrait-motion', 'character-sprites', 'char', 'venues', 'render', 'emote', 'skillfx', 'gameplay'];
// Remove only generated modules from retired modes when upgrading a checkout.
for(const id of ['court3d', 'court3d-skills', 'court3d-skill-info', 'court3d-ai', 'court3d-motion', 'court3d-render', 'character-model3d', 'scenes', 'campaign', 'knowledge', 'story', 'story-play', 'story-games', 'story-beats', 'story-art', 'story-rules'])fs.rmSync(path.join(out,'shared',id+'.js'),{force:true});
const hashes = {}, packagedShared = {};
write('assets/cup/dealer.jpg',fs.readFileSync(path.join(root,'assets/cup/dealer.jpg')));
// Card illustrations are now native Canvas paths. Retire the generated 3x3 sheet.
fs.rmSync(path.join(out,'assets/cup/relics.jpg'),{force:true});
const characterPackages = require('./package-character-bitmaps')({root, out, write});
function writeShared(name, source) {
  const file = name + '.js';
  // Shared modules communicate through YY and CommonJS. Only shorten local bindings.
  const { code } = minify({ [file]: source }, {
    compress: { passes: 2, keep_infinity: true },
    mangle: { properties: false },
    keep_classnames: true,
    format: { max_line_len: false },
  });
  const data = code + '\n';
  write('shared/' + file, data);
  packagedShared[name] = sha256(data);
}
for (const name of shared) {
  const data = fs.readFileSync(path.join(root, 'js', name + '.js'));
  hashes[name] = sha256(data);
  const source = data.toString('utf8');
  writeShared(name, source);
}
writeShared('net-view', require('./bundle-client').guestViewSource());
const settings = direct ? { preview, direct } : split ? { preview, matchService: buildInfo.matchService } : preview;
write('production-preview.js', `'use strict';\nmodule.exports = ${JSON.stringify(settings)};\n`);
if (split) console.log('正式环境 HTTP 连接 yuyue-prod，WebSocket 连接同环境的 yuyue-match。');
if (preview === true) console.log('此构建的体验版连接 yuyue-rehearsal，仅用于迁移演练。');
if (preview === 'production') console.log('开发版、体验版和正式版连接正式环境。测试会写入正式数据，请用测试微信账号。');
if (preview === false && (!direct || direct.release)) console.log('此构建的开发版和体验版连接 yuyue-dev。');
if (direct) console.log(direct.release?'正式环境使用直连，请核对微信合法域名。':'仅开发版和体验版使用直连。', direct.apiUrl, direct.serverUrl);
function clientBuildInfo() {
  // Full builds generate audio-bank.js, so hash the final sources immediately before writing the manifest.
  const clientFiles = ['game.js','config.js','production-preview.js',
    ...fs.readdirSync(path.join(out,'src'),{recursive:true}).filter(f=>f.endsWith('.js')).sort().map(f=>'src/'+f)];
  const files=clientFiles.map(file=>[file,sha256(fs.readFileSync(path.join(out,file)))]);
  return {...buildInfo,clientSha256:sha256(JSON.stringify({files,shared:packagedShared}))};
}
if (sharedOnly) {
  const previous = JSON.parse(fs.readFileSync(path.join(out, 'build-manifest.json'), 'utf8'));
  write('build-manifest.json', JSON.stringify({ ...previous, buildInfo:clientBuildInfo(), shared: hashes, packagedShared }, null, 2) + '\n');
  console.log('微信共享逻辑已同步');
} else {
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
// Keep the full-colour master. The share card and web icon use the same indexed PNG.
const palette = 'split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=bayer:bayer_scale=4';
write('assets/images/icon.png', execFileSync(ffmpeg, ['-v','error','-i',path.join(root,'assets/icons/yuyue-wechat-icon.png'),
  '-filter_complex',palette,'-frames:v','1','-pix_fmt','pal8','-compression_level','9','-pred','mixed','-c:v','png','-f','image2pipe','pipe:1']));
// Original layered Foley, rendered once at build time, not in the frame loop.
const sound = require('./sfx/wechat').render();
const audioHashes = {};
const effectsBank = sound.manifest();
for(const name of ['story-day','story-night','map'])fs.rmSync(path.join(out,'court-score-4','bgm-'+name+'.mp3'),{force:true});
for (const [name, effect] of Object.entries(sound.EFFECTS)) {
  if(/^(story|summer)-/.test(name)){
    delete effectsBank[name];
    for(const ext of ['wav','mp3'])fs.rmSync(path.join(out,effect.root||'assets/audio',name+'.'+ext),{force:true});
    continue;
  }
  const wav = effect.stereo ? require('./compose-score').wav(effect.stereo) : sound.wav(effect.samples);
  const dir = effect.root || 'assets/audio';
  const basePath = dir + '/' + name;
  // Compress non-contact cues, skill audio, ambience and story music (main & subpackages) to seekable MP3.
  const compact = effect.duration >= .18 && ['skill','ambience','cue','music'].includes(effect.group);
  let packaged = wav;
  if (compact) {
    const channels = effect.group === 'music' ? 2 : 1;
    const bitrate = channels === 2 ? '112k' : '96k';
    const src = basePath + '.mp3', dest = path.join(out, src), temp = dest + '.' + process.pid + '.tmp';
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    try {
      // A seekable MP3 retains the encoder delay and padding for gapless decoding.
      execFileSync(ffmpeg, ['-v','error','-y','-f','wav','-i','pipe:0','-map_metadata','-1',
        '-c:a','libmp3lame','-ar',String(sound.RATE),'-ac',String(channels),'-b:a',bitrate,'-write_xing','1','-f','mp3',temp], { input: wav });
      // The voice mixer limits simultaneous clips by their playback peaks.
      const pcm = execFileSync(ffmpeg, ['-v','error','-i',temp,'-f','f32le','pipe:1'], { maxBuffer: 16 * 1024 * 1024 });
      if (Math.abs(pcm.length / (4 * channels) - effect.samples.length) > sound.RATE * 0.005) throw Error('Encoded cue duration changed: ' + name);
      let peak = 0;
      for (let i = 0; i < pcm.length; i += 4) peak = Math.max(peak, Math.abs(pcm.readFloatLE(i)));
      effectsBank[name].peak = Math.ceil(peak * 1000) / 1000;
      packaged = fs.readFileSync(temp);
      fs.renameSync(temp, dest);
    } finally { fs.rmSync(temp, { force: true }); }
    Object.assign(effectsBank[name], { format:'mp3', channels, sampleRate:sound.RATE });
    fs.rmSync(path.join(out, basePath + '.wav'), { force: true });
  } else {
    write(basePath + '.wav', wav);
    fs.rmSync(path.join(out, basePath + '.mp3'), { force: true });
  }
  if (effect.root) {
    fs.rmSync(path.join(out, 'assets/audio/' + name + '.wav'), { force: true });
    fs.rmSync(path.join(out, 'assets/audio/' + name + '.mp3'), { force: true });
  }
  audioHashes[name] = sha256(packaged);
}
const score = require('./build-score').buildScore(out);
Object.assign(audioHashes,score.files);
const audioBank = {...effectsBank,...score.bank};
write('src/audio-bank.js', require('./wechat-audio-bank')(audioBank));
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
write('build-manifest.json',JSON.stringify({buildInfo:clientBuildInfo(),appId:require('../minigame/config').appId,shared:hashes,packagedShared,audio:{sampleRate:sound.RATE,scoreRevision:score.revision,files:audioHashes},voices:0},null,2)+'\n');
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
