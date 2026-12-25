'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadGame}=require('./wechat-test-harness');
const bank=require('../minigame/src/audio-bank');
const manifest=require('../minigame/build-manifest.json').audio;
const menu=require('./sfx/menu.json');

function events(t) {
  const h=loadGame(),log=[];
  t.after(()=>h.app.destroy());
  h.YY.Audio.play=name=>{ log.push(name); return true; };
  return {...h,log};
}
test('menu taps play one contextual cue including toggles, confirmation, validation and rewards',t=>{
  const {app,click,log}=events(t);
  const check=(id,...want)=>{click(id);assert.deepEqual(log.splice(0),want,id);};
  check('settings','menu-open');
  check('setting-haptics','menu-off');
  check('setting-haptics','menu-on');
  check('setting-sound');
  check('setting-haptics');
  check('setting-sound','menu-on');
  check('movectl-stick','menu-select');
  check('movectl-pad','menu-select-2');
  assert.ok(!app.ui.buttons.some(b=>b.id==='reset-save'));
  app.ui.openDialog({title:'测试',body:'校验',action:'确定',validate:()=> '输入错误'});
  check('dialog-submit','menu-error');
  check('dialog-cancel','menu-back');
  check('back','menu-back');
  check('retention','menu-open');
  check('retention-checkin-claim','menu-reward');
  check('back','menu-back');
  check('battle','menu-open');
  check('ai','menu-open');
  check('ai-start','menu-confirm');
  check('pause','menu-open');
  check('resume','menu-confirm');
});
test('cancelled, dragged, disabled and empty areas stay silent',t=>{
  const {app,touch,log}=events(t);
  app.show('settings');app.ui.draw();
  const b=app.ui.buttons.find(b=>b.id==='setting-haptics');
  const p=[[5,b.x+20,b.y+10]];
  touch('Start',p);touch('Cancel',p);
  touch('Start',p);touch('Move',[[5,b.x+60,b.y+10]]);touch('End',p);
  b.disabled=true;
  touch('Start',p);touch('End',p);
  touch('Start',[[6,-50,-50]]);touch('End',[[6,-50,-50]]);
  assert.deepEqual(log,[]);
});
test('own swing miss and unavailable skill are distinct from menu feedback in both courts',t=>{
  const {app,log}=events(t);
  for(const mode of ['2d','3d']){
    app.setCourtMode(mode);app.startAI('easy');log.length=0;
    for(const p of [0,1])for(const type of ['whiff','skillFail'])app.handleEvent({type,p},app.match);
    assert.deepEqual(log,['whiff','reject']);
  }
});
test('all packaged effects are unique and contacts start within 4 ms; menu variants are local',()=>{
  const names=Object.keys(bank).filter(k=>bank[k].group!=='music');
  assert.equal(new Set(names.map(k=>manifest.files[k])).size,names.length);
  for (const {id,variants=menu.variants} of menu.sounds)for(let i=1;i<=variants;i++){
    const name=(id==='click'?id:'menu-'+id)+(i>1?'-'+i:'');
    assert.ok(bank[name]&&!bank[name].root,name);
    assert.ok(bank[name].duration<=(id==='reward'?1:.18));
  }
  for(const name of names) {
    const meta=bank[name];
    assert.ok(meta.peak>0 && meta.peak<.95,name);
    if(meta.format==='mp3')continue;
    const data=fs.readFileSync(path.resolve(__dirname,'../minigame',meta.root||'assets/audio',name+'.wav'));
    const n=(data.length-44)/2;
    assert.ok(Math.abs(n/manifest.sampleRate-meta.duration)<.0001);
    let peak=0,early=0,sum=0;
    for(let i=0;i<n;i++) {
      const v=data.readInt16LE(44+i*2)/32768;
      peak=Math.max(peak,Math.abs(v));sum+=v;
      if(i<.004*manifest.sampleRate)early=peak;
    }
    assert.ok(Math.abs(peak-meta.peak)<.0002,name);
    assert.ok(Math.abs(sum/n)<.004,name);
    if(meta.group==='impact')assert.ok(early>.1 && meta.duration<.3,name);
  }
});
test('recovery plays once after exhaustion, never during point resets or in the next match',t=>{
  const {YY,log}=events(t), a=YY.Audio;
  const m={phase:'rally',players:[{stamina:YY.C.STAM_FRESH-1}]};
  a.tired(0);a.checkRecovery(m,YY.C.STAM_FRESH);
  assert.deepEqual(log,['tired']);
  m.players[0].stamina++;
  a.checkRecovery(m,YY.C.STAM_FRESH);a.checkRecovery(m,YY.C.STAM_FRESH);
  assert.deepEqual(log,['tired','recover']);
  a.tired(0);a.checkRecovery({...m,phase:'point'},YY.C.STAM_FRESH);a.checkRecovery(m,YY.C.STAM_FRESH);
  a.tired(0);a.resetSkillCues();a.checkRecovery(m,YY.C.STAM_FRESH);
  assert.deepEqual(log.slice(2),['tired','tired']);
});
test('earshot, court strikes and athlete efforts cover every non-menu game effect',()=>{
  const {createHash}=require('node:crypto');
  const {sounds}=require('./sfx/wechat');
  const index=require('./sfx/earshot.json');
  const hash=data=>createHash('sha256').update(data).digest('hex');
  const matches=Object.keys(bank).filter(k=>bank[k].group!=='music'&&!/^(click|menu-)/.test(k)).sort();
  const effort=require('./sfx/effort-takes.json');
  const calls=Object.keys(effort.counts).sort();
  assert.equal(hash(fs.readFileSync(path.join(__dirname,'sfx/effort-takes.flac'))),effort.flacSha256);
  assert.deepEqual(calls,matches.filter(k=>bank[k].group==='voice'));
  const strikes=require('./sfx/court-takes.json').strikes;
  assert.deepEqual(Object.keys(index.counts).sort(),sounds.map(s=>s.name).sort());
  assert.deepEqual([...new Set([...Object.keys(index.counts).filter(k=>!k.startsWith('story-')),...Object.keys(strikes),...calls])].sort(),matches);
  assert.deepEqual(Object.keys(strikes).sort(),matches.filter(k=>bank[k].group==='impact'));
  assert.equal(hash(JSON.stringify({sounds},null,2)+'\n'),index.specSha256);
  assert.equal(hash(fs.readFileSync(path.join(__dirname,'sfx/earshot.flac'))),index.flacSha256);
  for(const {name,recipe} of sounds) {
    assert.ok(index.counts[name]>0 && recipe.layers.some(l=>l.sound),name);
    if(name.startsWith('story-')){assert.equal(bank[name],undefined);continue;}
    if(bank[name].group==='impact') assert.ok(recipe.layers.some(l=>l.sound==='racket/hit'),name);
  }
});

test('each shipped contact is a single gain-scaled recording with a known source',()=>{
  const {execFileSync}=require('node:child_process');
  const recordings=require('./sfx/recordings.json');
  const {counts,strikes}=require('./sfx/court-takes.json');
  const pcm=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',
    path.join(__dirname,'sfx/court-takes.flac'),'-f','s16le','pipe:1']);
  let at=0;
  for(const [name,n] of Object.entries(counts)){
    const start=at;
    at+=2*n;
    if(!strikes[name])continue;
    const meta=bank[name],ref=strikes[name];
    assert.equal(meta.strike,ref.take);
    assert.equal(recordings[ref.recording].license,'CC0 1.0');
    assert.ok(ref.start>0 && Number.isInteger(ref.channel));
    const data=fs.readFileSync(path.resolve(__dirname,'../minigame',meta.root||'assets/audio',name+'.wav'));
    let peak=0,residual=0;
    for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(pcm.readInt16LE(start+i*2)));
    for(let i=0;i<n;i++){
      const expected=pcm.readInt16LE(start+i*2)/peak*meta.peak*32767;
      residual=Math.max(residual,Math.abs(expected-data.readInt16LE(44+i*2)));
    }
    assert.ok(residual<1,name+' changed after the recording master');
  }
  assert.equal(at,pcm.length);
});

test('racket variants keep distinct sources and consistent energy through the room decay',()=>{
  const {strikes,rate}=require('./sfx/court-takes.json');
  const groups=new Map(), mainTakes=new Set();
  for(const [name,ref] of Object.entries(strikes)){
    const kind=name.replace(/-\d+$/,'');
    const data=fs.readFileSync(path.resolve(__dirname,'../minigame',bank[name].root||'assets/audio',name+'.wav'));
    const energy=(start,end)=>{
      let sum=0;
      for(let i=Math.round(start*rate);i<Math.round(end*rate)&&44+2*i<data.length;i++){
        const x=data.readInt16LE(44+i*2)/32768;
        sum+=x*x;
      }
      return sum;
    };
    const direct=energy(0,.004)/.004, room=energy(.055,.090)/.035;
    assert.ok(room>direct*.002 && room<direct*.075,name+' room level');
    if(!groups.has(kind))groups.set(kind,new Map());
    const variants=groups.get(kind), source=ref.recording+'/'+ref.start;
    assert.ok(!variants.has(source),name+' repeats a take');
    variants.set(source,10*Math.log10(energy(0,.2)));
    if(!bank[name].root)mainTakes.add(source);
  }
  assert.equal(mainTakes.size,groups.size);
  for(const [kind,variants] of groups){
    const levels=[...variants.values()];
    assert.ok(Math.max(...levels)-Math.min(...levels)<1.5,kind+' changes level between takes');
  }
});

test('edited recordings cover physical actions and the contact peak leads the ring',()=>{
  const index=require('./sfx/court-takes.json');
  const names=Object.keys(bank).filter(k=>['impact','motion','court'].includes(bank[k].group));
  assert.deepEqual(Object.keys(index.counts).sort(),names.sort());
  assert.equal(index.rate,manifest.sampleRate);
  const bytes=fs.readFileSync(path.join(__dirname,'sfx/court-takes.flac'));
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),index.flacSha256);
  for(const name of names) {
    const meta=bank[name];
    const wav=fs.readFileSync(path.resolve(__dirname,'../minigame',meta.root||'assets/audio',name+'.wav'));
    assert.equal((wav.length-44)/2,index.counts[name],name);
    let peak=0, ms=0, attack=0, tail=0;
    for(let i=0;i<index.counts[name];i++) {
      const t=i*1000/index.rate, value=wav.readInt16LE(44+2*i)/32768;
      if(Math.abs(value)>peak){peak=Math.abs(value);ms=t;}
      if(t<4)attack+=value*value;
      if(t>=40&&t<44)tail+=value*value;
    }
    if(meta.group==='impact'){
      assert.ok(ms<4,name+' reaches its peak at '+ms+'ms');
      assert.ok(attack>tail*3,name+' has a distinct strike before its release');
    }
    if(name.startsWith('swing'))assert.ok(ms>45&&ms<110,name+' crests before the sweet spot');
  }
});
