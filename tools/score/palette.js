'use strict';
// Regenerate the build-time instrument bank with earshot 1.0.0. The client
// only needs the mixed MP3s. No outside samples or prerecorded music.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {execFileSync}=require('node:child_process');
const bank=path.join(__dirname,'palette.gz');
const instruments={
  piano:['grand_piano',48,55,60,67,72,79], felt:['felt_piano',55,60,67,72,79],
  rhodes:['electric_piano',52,60,67,74], reed:['reed_piano',55,62,69],
  harp:['harp',48,55,60,67,72,79], cello:['pizzicato',36,43,50,57,64,71],
  nylon:['nylon_guitar',48,55,60,67,72], guitar:['steel_guitar',48,55,62,69],
  mute:['muted_guitar',48,55,62], koto:['koto',55,62,69,76],
  marimba:['marimba',55,62,69,76], vibes:['vibraphone',60,67,74],
  box:['music_box',72,79], pan:['steel_drum',60,67,74],kalimba:['kalimba',62,69,76],
  upright:['upright_bass',33,40,45], prism:['glass_pluck',67,74,81],
};
const percussion={
  kick:'kick/punch',soft:'kick/soft',deep:'kick/deep',club:'kick/electro',
  snare:'snare/tight',fat:'snare/fat',brush:'snare/brush',snap:'snare/electro',
  rim:'rim/click',stick:'rim/shot',hat:'hat/closed',open:'hat/open',pedal:'hat/pedal',
  tick:'hat/electro',ride:'ride/ping',crash:'crash/dark',shaker:'shaker/tick',tamb:'tambourine/hit',
  clap:'clap/group',clave:'clave/click',conga:'conga/open',bongo:'bongo/high',cajon:'cajon/bass',
  tom:'tom/floor',high:'tom/high',frame:'frame_drum/deep',
};
const rate=24000;
function spec() {
  const sounds=[];
  for(const [voice,[source,...keys]] of Object.entries(instruments)){
    for(const key of keys) sounds.push({name:voice+key,sound:'note/'+source,pitch:440*2**((key-69)/12),seed:0});
  }
  for(const [name,sound] of Object.entries(percussion))sounds.push({name,sound,seed:0});
  return {mono:true,sounds};
}
function writeBank(dir){
  const rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))).sounds;
  const sizes={},buffers=[];
  for (const {name} of spec().sounds) {
    const row=rows.find(r=>r.name===name);
    if(!row?.ok) throw Error('Check earshot take: '+name);
    const buf=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',path.join(dir,row.file),'-t','3.8','-ac','1','-ar',String(rate),'-f','s16le','pipe:1']);
    sizes[name]=buf.length; buffers.push(buf);
  }
  fs.writeFileSync(bank,zlib.gzipSync(Buffer.concat([Buffer.from(JSON.stringify(sizes)+'\n'),...buffers]),{level:9}));
}
let cached;
function load() {
  if(cached)return cached;
  const bytes=zlib.gunzipSync(fs.readFileSync(bank));
  let cursor=bytes.indexOf(10)+1;
  const sizes=JSON.parse(bytes.subarray(0,cursor-1)),sources={};
  for(const [name,size] of Object.entries(sizes)){
    const samples=Float32Array.from({length:size/2},(_,i)=>bytes.readInt16LE(cursor+2*i)/32768);
    cursor+=size;
    let peak=0;
    for(const v of samples)peak=Math.max(peak,Math.abs(v));
    const start=Math.max(0,samples.findIndex(v=>Math.abs(v)>peak*.064)-16);
    if(peak<.001)throw Error('Silent instrument: '+name);
    for(let i=start;i<samples.length;i++)samples[i]*=Math.min(1,(i-start)/18)/peak;
    sources[name]=samples.subarray(start);
  }
  cached=sources;
  return cached;
}
if(require.main===module){
  const out=path.join(__dirname,'../../output/court-music'),dir=path.join(out,'instruments');
  fs.mkdirSync(out,{recursive:true});
  const file=path.join(out,'instruments.json');
  fs.writeFileSync(file,JSON.stringify(spec(),null,2));
  execFileSync(process.env.EARSHOT||'earshot',['make','--spec',file,'--mono','-o',dir],{stdio:'inherit'});
  writeBank(dir);
}
module.exports={rate,load,instruments,percussion};
