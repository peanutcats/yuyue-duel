'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),score=require('../js/soundtrack');
function localFiles(name){
 const html=fs.readFileSync(path.join(root,name),'utf8'),url=new URL('https://example.invalid/'+name),base=new URL(html.match(/<base href="([^"]+)"/)?.[1]||url,url);
 const files=[];
 const contents=html.replace(/<base [^>]*>/,'');
 for(const [,ref] of contents.matchAll(/(?:src|href)=["']([^"']+)["']/g)){
  if(/^(?:https?:|data:|#)/.test(ref))continue;
  const local=new URL(ref,base).pathname.replace(/^\//,'');
  assert.ok(fs.existsSync(path.join(root,local)),name+': '+local);
  files.push(local);
 }
 return files;
}

test('the updated static release includes its matching bundle, character assets and soundtrack',()=>{
 const client=path.join(root,'web-client');
 const files=localFiles('index.html');
 assert.ok(files.includes('web-client/js/web-game.bundle.js'));
 const {webBundle}=require('../web-client/tools/build-web');
 assert.equal(fs.readFileSync(path.join(client,'js/web-game.bundle.js'),'utf8'),webBundle());
 const audio=require('../web-client/minigame/src/audio-bank');
 const tracks=Object.values(audio).filter(clip=>clip.group==='music'&&clip.format==='mp3');
 assert.equal(tracks.length,18);
 for(const [id,clip] of Object.entries(audio)){
  const ext=clip.format==='mp3'?'.mp3':'.wav';
  const file=clip.src||(clip.root||'assets/audio')+'/'+id+ext;
  const data=fs.readFileSync(path.join(client,'minigame',file));
  assert.equal(data.toString('ascii',0,clip.format==='mp3'?3:4),clip.format==='mp3'?'ID3':'RIFF',file);
 }
 const art={YY:{}};
 vm.runInNewContext(fs.readFileSync(path.join(client,'js/character-sprite-data.js'),'utf8'),art);
 const spriteData=art.YY.CharacterSpriteData;
 const all={...spriteData.characters,...Object.fromEntries(['forge','prism','tide','luna','vibe','tempest'].filter(id=>spriteData[id]).map(id=>[id,spriteData[id]]))};
 for(const [id,info] of Object.entries(all)){
  for(const kind of ['avatar','portrait','rig',...['idle','expression','hair'].filter(name=>info[name])]){
   assert.ok(fs.existsSync(path.join(client,'minigame',info.package,id,kind+'.png')),id+'/'+kind);
   assert.ok(fs.existsSync(path.join(client,'assets/characters/web',id,kind+'.webp')),id+'/'+kind+' webp');
  }
 }
 const manifest=JSON.parse(fs.readFileSync(path.join(client,'manifest.webmanifest'),'utf8'));
 assert.equal(manifest.start_url,'../index.html');
 for(const icon of manifest.icons)assert.ok(fs.existsSync(path.join(client,'manifest.webmanifest','..',icon.src)),icon.src);
 assert.ok(!fs.existsSync(path.join(root,'server')));
 const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(client,'js/online-config.js'),'utf8'),context);
 assert.equal(context.window.YY.MATCH_CONFIG.enabled,false);assert.equal(context.window.YY.MATCH_CONFIG.accountEnabled,false);
});
test('the supported website has one entry and a bundled fallback contact sound',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const bundle=fs.readFileSync(path.join(root,'web-client/js/web-game.bundle.js'),'utf8');
 const contact=fs.readFileSync(path.join(root,'web-client/minigame/assets/audio/hit.wav')).toString('base64');
 assert.doesNotMatch(html,/classic\.html/);
 assert.doesNotMatch(bundle,/openClassic|classic\.html/);
 assert.ok(!fs.existsSync(path.join(root,'classic.html')));
 assert.ok(bundle.includes(contact));
});
test('the music director holds a long rally through point breaks, prioritizes clutch and respects story silence',()=>{
 const d=score.createDirector(),app={mode:'ai',screen:null,R:{venueId:'bamboo'},match:{score:[0,0],opt:{target:7},phase:'rally',rally:0}};
 assert.equal(d.update(app,.1),'bamboo');app.match.rally=10;assert.equal(d.update(app,.1),'rally');app.match.rally=0;app.match.phase='point';
 for(let i=0;i<25;i++)assert.equal(d.update(app,.2),'rally');for(let i=0;i<20;i++)d.update(app,.2);assert.equal(d.update(app,.1),'bamboo');
 app.match.score=[6,5];assert.equal(d.update(app,.1),'clutch');app.paused=true;assert.equal(d.update(app,.1),'pause');
 app.paused=false;app.mode='story';app.screen='dialog';app.dlg={i:0,lines:[['nar','silence',null,null,{silent:true}]]};assert.equal(d.update(app,.1),null);
});
