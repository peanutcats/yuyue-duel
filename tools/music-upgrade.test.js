'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const createAudio=require('../minigame/src/audio'),score=require('../js/soundtrack'),BANK=require('../minigame/src/audio-bank');
const {loadGame}=require('./wechat-test-harness');
function fixture(){
 let time=1000;const loads=[],voices=[];
 const wx={loadSubpackage(o){loads.push(o);},createInnerAudioContext(){const c={volume:0,currentTime:0,onPlay(fn){this.playing=fn;},onError(fn){this.error=fn;},onEnded(fn){this.ended=fn;},play(){this.played=true;},stop(){this.stopped=true;},destroy(){this.dead=true;},seek(){}};voices.push(c);return c;}};
 const A=createAudio(wx,{now:()=>time});
 return{A,loads,voices,tick(n=1){for(let i=0;i<n;i++){time+=100;A.updateMusic();A.update();}},async load(id){A.musicScene(id);this.tick();const request=loads.find(l=>l.name===score.TRACKS[id].root);request?.success();await Promise.resolve();this.tick();const v=voices.findLast(v=>!v.dead&&v.src===score.TRACKS[id].src);if(v){v.playing();this.tick(15);}return v;}};
}
test('long music starts without a gesture, keeps the outgoing track during loading, then crossfades',async()=>{
 const h=fixture();h.A.musicScene('menu');h.tick();assert.equal(h.loads.length,1);assert.equal(h.voices.length,0);
 const menu=await h.load('menu');assert.ok(menu.played&&menu.volume>.2);
 h.A.musicScene('bamboo');h.tick(25);assert.ok(menu.volume>.2&&!menu.dead,'no silence while package is downloading');
 h.loads.at(-1).success();await Promise.resolve();h.tick();const bamboo=h.voices.at(-1);assert.equal(bamboo.volume,0);assert.ok(menu.volume>.2,'wait for actual onPlay');
 bamboo.playing();h.tick(20);assert.ok(menu.dead);assert.ok(bamboo.volume>.2);assert.deepEqual(h.A.diagnostics().music,['bamboo']);h.A.destroy();
});
test('pause/background resume the saved cursor and mute also cancels pending chapter music',async()=>{
 const h=fixture();const arena=await h.load('arena');arena.currentTime=23.75;
 await h.load('pause');const resumed=await h.load('arena');assert.equal(resumed.startTime,23.75);
 resumed.currentTime=38.25;h.A.suspend();h.tick(20);assert.equal(h.A.diagnostics().music.length,0);h.A.resume();h.tick();assert.equal(h.voices.at(-1).startTime,38.25);
 h.A.storyTheme(4);const request=h.loads.at(-1);h.A.musicEnabled=false;request.success();await Promise.resolve();h.tick();assert.equal(h.A.diagnostics().music.length,0);assert.ok(!h.voices.some(v=>/summer-4\.(wav|mp3)$/.test(v.src||'')&&v.played));
 h.A.hit(1,true);assert.ok(h.voices.some(v=>v.src?.endsWith('power.wav')&&v.played),'music mute preserves contacts');h.A.destroy();
});
test('failed or stalled music recovers with bounded contexts; late callbacks cannot restart stopped music',async()=>{
 const h=fixture();const menu=await h.load('menu');
 h.A.musicScene('harbor');h.tick();h.loads.at(-1).fail(Error('offline'));await Promise.resolve();await Promise.resolve();h.tick(20);assert.ok(!menu.dead&&menu.volume>.2);
 h.tick(40);h.loads.at(-1).success();await Promise.resolve();h.tick();const stalled=h.voices.at(-1);h.tick(130);assert.ok(stalled.dead);assert.ok(!menu.dead);
 h.tick(60);const retry=h.voices.at(-1);retry.playing();h.tick(15);assert.ok(menu.dead);
 for(const id of ['neon','victory','menu','clutch','practice']){await h.load(id);assert.ok(h.A.diagnostics().music.length<=2);}
 h.A.destroy();for(const v of h.voices){v.playing?.();v.error?.();}h.tick();assert.equal(h.A.diagnostics().music.length,0);assert.ok(h.voices.every(v=>v.dead));
});
test('music and seven overlapping effects retain headroom during transitions',async()=>{
 const h=fixture();await h.load('menu');await h.load('bamboo');
 for(const name of ['cheer','cheer-big','skill','skill-flow','win','lose','ready'])h.A.play(name);
 h.A.hit(1,true);h.tick();let peak=0;
 for(const v of h.voices.filter(v=>v.played&&!v.dead)){const name=v.src.split('/').pop().replace(/\.(mp3|wav)$/,'');peak+=v.volume*BANK[name].peak;}
 assert.ok(peak<=.92001,`mix peak ${peak}`);h.A.destroy();
});
test('a touch retries a failed local BGM immediately and repeated touches keep the automatic backoff', async () => {
 const h = fixture();
 try {
   h.A.musicScene('menu');
   h.tick();
   h.loads[0].success();
   await Promise.resolve();
   h.voices[0].error();
   assert.equal(h.voices[0].dead, true);

   h.A.retryMusicOnTouch();
   assert.equal(h.voices.length, 2);
   assert.equal(h.voices[1].played, true);
   assert.equal(h.loads.length, 1);

   h.voices[1].error();
   h.A.retryMusicOnTouch();
   assert.equal(h.voices.length, 2);
   h.tick(50);
   assert.equal(h.voices.length, 3);
 } finally { h.A.destroy(); }
});
test('WeChat launch requests BGM and a blank tap retries a stalled track inside touch end', async () => {
 const { root, src } = score.TRACKS.menu;
 const requests = [], plays = [];
 let inTouchEnd = false;
 const h = loadGame({ wxOverrides: {
   loadSubpackage(request) {
     if (request.name === root) requests.push(request);
     else request.success();
   },
   createInnerAudioContext() {
     return {
       onPlay(callback) { this.playing = callback; },
       play() {
         if (this.src !== src) return;
         plays.push({ context: this, inTouchEnd });
         if (inTouchEnd) this.playing();
       },
       stop() {}, destroy() {},
     };
   },
 } });
 try {
   assert.equal(requests.length, 1);
   assert.equal(plays.length, 0);
   requests[0].success();
   await Promise.resolve();
   assert.equal(plays.length, 1);
   assert.equal(plays[0].inTouchEnd, false);

   h.touch('Start', [[1, 1, 1]]);
   assert.equal(plays.length, 1);
   inTouchEnd = true;
   h.touch('End', [[1, 1, 1]]);
   inTouchEnd = false;
   assert.equal(plays.length, 2);
   assert.equal(plays[1].inTouchEnd, true);
   assert.equal(plays[1].context, plays[0].context);
   assert.equal(h.app.screen, 'menu');

   h.frames(12);
   assert.ok(plays[1].context.volume > 0);
   h.touch('Start', [[2, 1, 1]]);
   h.touch('End', [[2, 1, 1]]);
   assert.equal(plays.length, 2);
 } finally { h.app.destroy(); }
});
test('the director escalates long rallies, holds through point breaks and yields immediately to key points or menus',()=>{
 const d=score.createDirector(),app={mode:'ai',screen:null,match:{phase:'rally',rally:0,score:[1,2],opt:{target:7}},R:{venueId:'harbor'}};
 assert.equal(d.update(app,.1),'harbor');app.match.rally=10;assert.equal(d.update(app,.1),'rally');
 app.match.phase='point';app.match.rally=0;for(let i=0;i<25;i++)assert.equal(d.update(app,.2),'rally');
 for(let i=0;i<20;i++)d.update(app,.2);assert.equal(d.update(app,.1),'harbor');
 app.match.phase='rally';app.match.rally=12;assert.equal(d.update(app,.1),'rally');app.match.score=[6,5];assert.equal(d.update(app,.1),'clutch');
 app.paused=true;assert.equal(d.update(app,.1),'pause');app.paused=false;app.screen='result';app.result={won:false};assert.equal(d.update(app,.1),'defeat');
 app.screen='home';assert.equal(d.update(app,.1),'menu');
 const guest={mode:'online',screen:null,isOnline:()=>true,match:{score:[0,0]},view:{score:[14,13],opt:{target:15}},R:{venueId:'bamboo'}};assert.equal(score.scene(guest),'clutch');
});
test('story ambience respects night scenes, explicit silence and the unique finale reveal',()=>{
 const app={mode:'story',screen:'dialog',story:{st:{id:'1-1'}},dlg:{i:0,lines:[['nar','test',null,null,{}]],step:{scene:'riverbank-night'}}};
 assert.equal(score.scene(app),'story-night');app.dlg.step.scene='bakery';assert.equal(score.scene(app),'story-day');
 app.dlg.lines[0][4]={silent:true};assert.equal(score.scene(app),null);app.dlg.lines[0][4]={intro:true};assert.equal(score.scene(app),null);
 app.story.st.id='11-5';app.dlg.lines[0]=['dingding','我喜欢你。'];assert.equal(score.scene(app),null);
 app.screen=null;app.match={phase:'rally',rally:0,score:[0,0]};app.R={venueId:'sunset'};assert.equal(score.scene(app),'sunset');
});
test('real 2D and 3D game orchestration selects music without mutating match state',()=>{
 const h=loadGame();try{for(const mode of ['2d','3d']){h.app.setCourtMode(mode);h.app.startAI('normal');const m=h.app.match;m.phase='rally';m.rally=11;const before=JSON.stringify(m);let wanted;h.YY.Audio.musicScene=id=>wanted=id;h.app.updateSoundscape(1/60);assert.equal(wanted,'rally');assert.equal(JSON.stringify(m),before);}}finally{h.app.destroy();}
});
test('rapid changes, slow package callbacks and story music never leave competing audible songs',async()=>{
 const h=fixture(),A=h.A;
 const audible=()=>h.voices.filter(v=>!v.dead&&v.played&&v.volume>0&&/(bgm-|summer-)/.test(v.src)).length;
 await h.load('menu');
 for(const id of ['arena','pause','arena','clutch','victory','rally','menu']){
   A.musicScene(id);h.tick();
   const req=h.loads.find(r=>r.name===score.TRACKS[id].root);
   req?.success();await Promise.resolve();
   const voice=h.voices.findLast(v=>!v.dead&&v.src===score.TRACKS[id].src);
   voice?.playing();
   for(let k=0;k<4;k++){h.tick();assert.ok(audible()<=1,id);}
 }
 A.storyTheme(4);h.loads.at(-1).success();await Promise.resolve();h.tick();
 assert.equal(audible(),1);
 assert.ok(h.voices.some(v=>/summer-4\.(wav|mp3)$/.test(v.src||'')&&!v.dead));
 A.suspend();h.tick();assert.equal(audible(),0);A.destroy();
});
test('quiet walking, shared footstep budget and impact priority',()=>{
 const h=fixture();
 const count=()=>h.voices.filter(v=>v.played&&/step|skid/.test(v.src)).length;
 for(let i=0;i<20;i++){h.A.step({p:0,v:1.9});h.A.turn({p:0,v:2});h.tick();}
 assert.equal(count(),0);
 for(let i=0;i<10;i++){h.A.step({p:0,v:6});h.A.step({p:1,v:6},.94);h.A.turn({p:0,v:6});h.tick();}
 assert.ok(count()>=1&&count()<=4);
 h.tick(8);const previous=count();h.A.hit(1,true);h.A.step({p:0,v:6});h.A.turn({p:0,v:6});assert.equal(count(),previous);h.A.destroy();
});

test('every new arrangement has its own melody and harmony, covers whole bars, and fits the decoded package',()=>{
 const charts=require('./score/charts'),{arrangement}=require('./compose-score');
 const ids=Object.keys(score.TRACKS), digests=require('../minigame/build-manifest.json').audio.files;
 assert.deepEqual(Object.keys(charts).sort(),[...ids].sort());
 for(const key of ['tune','harmony'])assert.equal(new Set(Object.values(charts).map(c=>c[key])).size,ids.length);
 assert.equal(new Set(ids.map(id=>digests['bgm-'+id])).size,ids.length);
 for(const id of ids){
   const chart=charts[id],{track,sections,events}=arrangement(id),end=track.bars*track.beats;
   assert.equal(sections.length*4,track.bars);
   assert.equal(chart.harmony.split(' ').length,16);
   for(const cell of chart.tune.split(' ')){
     assert.match(cell,/^[vwx1-9ABCDE.-]+$/);
     assert.ok([track.beats*2,track.beats*4].includes(cell.length),id+' melody grid');
   }
   assert.ok(events.length>100);
   for(const e of events){
     assert.ok(Number.isFinite(e.at+e.gain+e.length+e.pan+e.midi),id);
     assert.ok(e.at>=0 && e.at<end && e.length>0 && e.gain>0 && Math.abs(e.pan)<=1,id);
   }
   assert.ok(Math.abs(BANK['bgm-'+id].duration-end*60/track.bpm)<.0001);
 }
});
test('menu destinations, match preparation, room settings, tournament registration and trial use their own music', t=>{
 const h=loadGame(),app=h.app,s=h.YY.Soundtrack;
 t.after(()=>app.destroy());
 for(const [id,pages] of Object.entries({menu:['menu','settings'],team:['gear','team','collection','forge'],
   prep:['battle','ai','duo'],practice:['academy','practice'],online:['friend','lobby','matchmaking','matching','bookings'],
   map:['story','journal','codex'],tournament:['tournament','cupCabinet','leaderboard'],trial:['cupBuild','cupCodex']})){
   for(const screen of pages){app.screen=screen;assert.equal(s.scene(app),id,screen);}
 }
 app.screen='matchSettings';app.matchSettingsBack='lobby';assert.equal(s.scene(app),'online');
 app.show('menu');h.click('tournament');assert.equal(s.scene(app),'tournament');
 h.click('cup-draw');assert.equal(s.scene(app),'trial');app.screen='cupBoard';assert.equal(s.scene(app),'trial');
 app.screen=null;app.mode='ai';app.match.phase='serve';
 for(const venue of h.YY.MATCH_VENUES){app.R.setVenue(venue);assert.equal(s.scene(app),venue);}
});
test('the chapter theme has eight progressively longer stereo fragments and a distinct ending',()=>{
 const {counts,melody}=require('./score/summer');
 assert.deepEqual(counts,[2,4,6,8,10,12,14,16]);assert.equal(melody.length,16);
 let previous=0;
 for(const n of counts){
  const clip=BANK['summer-'+n];
  assert.equal(clip.channels,2);assert.ok(clip.duration>previous);previous=clip.duration;
  const wav=require('node:fs').readFileSync(require('node:path').join(__dirname,'../assets/story/sixteen/audio/summer-'+n+'.wav'));
  assert.equal(wav.readUInt16LE(22),2);assert.ok(Math.abs((wav.length-44)/4/score.RATE-clip.duration)<.0001);
 }
});
