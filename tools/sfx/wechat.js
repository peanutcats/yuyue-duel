'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const base = require('../sound-design');
const { recipe } = require('./recipes');
const { design, physical } = require('./court');
const { RATE, wav, seedOf } = base;
const menu = require('./menu.json');

// The short game sounds and the menu share a mixer, but have independent masters.
// Keep the original story WAVs used on the web and the score phrases unchanged.
const clips = {
  ...base.EFFECTS,
  reject: {duration:.148, peak:.35, group:'cue', priority:2, gain:.48, cooldown:.32},
  whiff: {duration:.114, peak:.32, group:'motion', priority:1, gain:.42, cooldown:.22},
};
delete clips.click;
const sounds = Object.entries(clips).filter(([,clip])=>clip.group!=='music')
  .map(([name,clip])=>recipe(name,clip,seedOf('court-v2/'+name)));

function decode(file) {
  const bytes=execFileSync(process.env.FFMPEG||'ffmpeg',[
    '-v','error','-i',file,'-ac','1','-ar',String(RATE),'-f','f32le','pipe:1'
  ],{maxBuffer:32*1024*1024});
  const samples=new Float32Array(bytes.length/4);
  let peak=0;
  for(let i=0;i<samples.length;i++){
    samples[i]=bytes.readFloatLE(i*4);
    peak=Math.max(peak,Math.abs(samples[i]));
  }
  if(!Number.isFinite(peak)||peak<.0001)throw Error('Invalid audio: '+file);
  return {samples,peak:Math.ceil(peak*10000)/10000,duration:samples.length/RATE};
}
// Keep the official mono takes outside the game in a single lossless archive.
// Builds decode once. A recipe edit or a partial export must never silently
// replace a sound with the older procedural bank.
const archive=path.join(__dirname,'earshot.flac');
const indexFile=path.join(__dirname,'earshot.json');
const sha256=data=>createHash('sha256').update(data).digest('hex');
const spec=JSON.stringify({sounds},null,2)+'\n';
const work=path.resolve(__dirname,'../../output/wechat-sfx');
function pack(dir) {
  const rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).sounds;
  const byName=new Map(rows.map(row=>[row.name,row]));
  const counts={}, buffers=[];
  for(const entry of sounds) {
    const {name,recipe}=entry, row=byName.get(name);
    if(!row?.ok||row.sound!=='recipe/'+recipe.name||row.file!==name+'.wav')
      throw Error('Missing or failed earshot take: '+name);
    const {samples,peak}=decode(path.join(dir,row.file));
    if(peak>=1||Math.abs(samples.length/RATE-row.dur_s)>.001)throw Error('Bad earshot take: '+name);
    counts[name]=samples.length;
    buffers.push(Buffer.from(samples.buffer));
  }
  const flac=execFileSync(process.env.FFMPEG||'ffmpeg',[
    '-v','error','-f','f32le','-ar',String(RATE),'-ac','1','-i','pipe:0',
    '-c:a','flac','-sample_fmt','s16','-f','flac','pipe:1'
  ],{input:Buffer.concat(buffers),maxBuffer:32*1024*1024});
  const index={renderer:'earshot',rate:RATE,specSha256:sha256(spec),flacSha256:sha256(flac),counts};
  fs.writeFileSync(archive,flac);
  fs.writeFileSync(indexFile,JSON.stringify(index,null,2)+'\n');
  console.log('Packed '+rows.length+' earshot takes into '+archive);
}
function readTakes(kind) {
  const file=path.join(__dirname,kind+'-takes.flac');
  const index=JSON.parse(fs.readFileSync(path.join(__dirname,kind+'-takes.json'),'utf8'));
  if(index.rate!==RATE || index.flacSha256!==sha256(fs.readFileSync(file)))
    throw Error('Damaged '+kind+' archive');
  if(kind==='effort' && index.castSha256!==sha256(fs.readFileSync(path.join(__dirname,'effort-cast.json'))))
    throw Error('Rebuild the effort archive after editing the voice cast');
  const pcm=decode(file).samples, takes=new Map();
  let offset=0;
  for(const [name,count] of Object.entries(index.counts)) {
    if(!Number.isInteger(count)||count<=0||offset+count>pcm.length)
      throw Error('Invalid '+kind+' recording: '+name);
    takes.set(name,pcm.subarray(offset,offset+count));
    offset+=count;
  }
  if(offset!==pcm.length)throw Error('Unexpected samples in '+kind+' archive');
  return {takes,strikes:index.strikes};
}
function render() {
  const EFFECTS = {...clips};
  // Short, edited performances stay lossless in the court subpackage.
  const voices=readTakes('effort').takes;
  const cast=require('./effort-cast.json');
  for(const {id} of require('../shared-game').CHARS) {
    const expression=cast[id]?.expression;
    if(!Number.isFinite(expression))throw Error('Missing effort profile: '+id);
    for(const suffix of ['', '-drive', '-save', '-clear', '-jump']) {
      const name='voice-'+id+suffix, samples=voices.get(name);
      if(!samples)throw Error('Missing effort voice: '+name);
      let peak=0;
      for(const x of samples)peak=Math.max(peak,Math.abs(x));
      if(!(peak>.1 && peak<.7))throw Error('Invalid effort peak: '+name);
      EFFECTS[name]={samples,duration:samples.length/RATE,peak:Math.ceil(peak*10000)/10000,
        group:'voice',priority:3,gain:.68,cooldown:0,root:'court-foley',expression};
      voices.delete(name);
    }
  }
  if(voices.size)throw Error('Unexpected effort voices: '+[...voices.keys()]);
  const index=JSON.parse(fs.readFileSync(indexFile,'utf8'));
  if(index.specSha256!==sha256(spec)||index.rate!==RATE||index.flacSha256!==sha256(fs.readFileSync(archive)))
    throw Error('Refresh the earshot bank with node tools/sfx/wechat.js --render');
  const pcm=decode(archive).samples, {takes,strikes}=readTakes('court');
  let offset=0;
  for(const entry of sounds) {
    const clip=clips[entry.name], length=index.counts[entry.name];
    if(!Number.isInteger(length)||length<=0||offset+length>pcm.length)throw Error('Invalid stem: '+entry.name);
    const take=pcm.subarray(offset,offset+length);
    offset+=length;
    // The original impact recipes remain in the reference archive. Only
    // the live recordings below are shipped for string contacts.
    if(clip.group==='impact') {
      if(!strikes[entry.name]) throw Error('Missing strike: '+entry.name);
      continue;
    }
    if(clip.group==='motion'||clip.group==='court') {
      const recording=takes.get(entry.name);
      if(!recording||Math.abs(recording.length-clip.duration*RATE)>2)
        throw Error('Missing or mistimed court recording: '+entry.name);
      EFFECTS[entry.name]=physical(entry.name,clip,take,recording);
      takes.delete(entry.name);
      continue;
    }
    const samples=design(entry,clip,take);
    EFFECTS[entry.name]={...clip,samples,duration:samples.length/RATE};
  }
  for(const [name,{take}] of Object.entries(strikes)) {
    const base=clips[name.replace(/-\d+$/,'')];
    const recording=takes.get(name);
    if(!take || base?.group!=='impact' || !recording || Math.abs(recording.length-base.duration*RATE)>2)
      throw Error('Missing or mistimed racket recording: '+name);
    const clip=clips[name] || {...base,root:'court-foley'};
    EFFECTS[name]={...physical(name,clip,null,recording),strike:take};
    takes.delete(name);
  }
  if(offset!==pcm.length||takes.size)throw Error('Unused audio in court or earshot archive');
  for(const {id,variants=menu.variants} of menu.sounds) {
    for(let i=1;i<=variants;i++) {
      const master=path.join(__dirname,'menu',id+'_'+String(i).padStart(2,'0')+'.wav');
      const name=(id==='click'?id:'menu-'+id)+(i===1?'':'-'+i);
      const clip=decode(master);
      const reward=id==='reward';
      EFFECTS[name]={...clip,group:'cue',priority:reward?3:1,gain:.47,cooldown:reward?.38:.045};
    }
  }
  const manifest=()=>Object.fromEntries(Object.entries(EFFECTS).map(([k,{samples,...meta}])=>[k,meta]));
  return {EFFECTS,RATE,wav,manifest};
}
if(require.main===module) {
  const dest=path.join(work,'earshot.json');
  fs.mkdirSync(work,{recursive:true});
  fs.writeFileSync(dest,spec);
  console.log(sounds.length+' earshot recipes: '+dest);
  if(process.argv.includes('--render')) {
    const dir=path.join(work,'official');
    execFileSync(process.env.EARSHOT || 'earshot',['make','--spec',dest,'--mono','--format','wav',
      '-o',dir,'--out',path.join(work,'official-report.json')],{stdio:'inherit'});
    pack(dir);
  }
}
module.exports={render,sounds,pack};
