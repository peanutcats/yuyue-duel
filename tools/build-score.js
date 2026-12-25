'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { TRACKS, RATE, REVISION } = require('../js/soundtrack');
const composer = require('./compose-score');
const root = path.resolve(__dirname, '..');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
function buildScore(out = path.join(root,'minigame')) {
  const encoder = 'libmp3lame-96k-stereo-v1';
  const sourceHash = hash(Buffer.concat([fs.readFileSync(__filename),
    ...['compose-score.js','score/charts.js','score/arrange.js','score/voices.js','score/palette.js','score/palette.gz']
      .map(file=>fs.readFileSync(path.join(__dirname,file))),fs.readFileSync(path.join(root,'js/soundtrack.js')),Buffer.from(encoder)]));
  const cacheFile = path.join(root,'output/music-upgrade/build-cache.json');
  let previous = {}; try { previous = JSON.parse(fs.readFileSync(cacheFile,'utf8')); } catch (_) {}
  const bank = {}, files = {}, report = {};
  for (const [id,tr] of Object.entries(TRACKS)) {
    const name = 'bgm-'+id, dest = path.join(out,tr.src);
    const cached = previous.sourceHash===sourceHash && fs.existsSync(dest) && hash(fs.readFileSync(dest))===previous.files?.[name];
    if (!cached) {
      const score = composer.render(id), input = composer.wav(score.channels);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      const result = spawnSync(process.env.FFMPEG || 'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','wav','-i','pipe:0','-map_metadata','-1','-codec:a','libmp3lame','-b:a','96k','-ar',String(RATE),'-ac','2','-write_xing','1',dest],{input,maxBuffer:2*1024*1024});
      if (result.error || result.status!==0) throw Error('Music encoding requires ffmpeg with libmp3lame: '+(result.error?.message || result.stderr.toString()));
      console.log(`配乐 ${id}: ${tr.duration.toFixed(1)} 秒 / ${tr.bars} 小节`);
    }
    // Remove only the obsolete generated WAV for this exact track.
    fs.rmSync(path.join(out,tr.root,name+'.wav'),{force:true});
    files[name] = hash(fs.readFileSync(dest));
    bank[name] = {duration:tr.duration,peak:.72,group:'music',priority:0,gain:tr.gain,cooldown:0,root:tr.root,src:tr.src,format:'mp3',sampleRate:RATE,channels:2};
    report[id] = {title:tr.title,bpm:tr.bpm,bars:tr.bars,meter:tr.meter,seconds:tr.duration,bytes:fs.statSync(dest).size,sections:composer.arrangement(id).sections};
  }
  fs.mkdirSync(path.dirname(cacheFile),{recursive:true});
  fs.writeFileSync(cacheFile,JSON.stringify({sourceHash,files,report},null,2)+'\n');
  return {bank,files,revision:REVISION};
}
module.exports = {buildScore};
if (require.main===module) buildScore();
