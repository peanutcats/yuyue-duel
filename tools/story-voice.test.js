'use strict';
// The new summer intentionally has subtitles and an instrumental score, no speech.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const createAudio=require('../minigame/src/audio');
const {loadGame}=require('./wechat-test-harness');
function fixture(){
 const requests=[],contexts=[];const wx={loadSubpackage(o){requests.push(o);},createInnerAudioContext(){const c={plays:0,destroyed:false,play(){this.plays++;},stop(){},destroy(){this.destroyed=true;},onEnded(fn){this.end=fn;},onError(fn){this.error=fn;}};contexts.push(c);return c;}};
 return{A:createAudio(wx,{now:()=>1000}),requests,contexts};
}
const flush=async()=>{await Promise.resolve();await Promise.resolve();};

test('retired speech files, manifests and voice packages have no runtime or build references',()=>{
 const root=path.resolve(__dirname,'..'),game=require('../minigame/game.json'),manifest=require('../minigame/build-manifest.json');
 for(const name of ['voice-bank.js','story-voice.js'])assert.ok(!fs.existsSync(path.join(root,'minigame/src',name)));
 for(const name of ['voices','voice-script.json','voice-manifest.json'])assert.ok(!fs.existsSync(path.join(root,'assets/story',name)));
 assert.ok(game.subpackages.every(p=>!p.root.startsWith('voice-')));assert.equal(manifest.voices,0);
 for(const file of ['minigame/game.js','minigame/src/audio.js','js/story-web.js','index.html','tools/build-wechat.js']){
  const text=fs.readFileSync(path.join(root,file),'utf8');assert.ok(!/voice-bank|speechSynthesis|voice-manifest|src\/story-voice/.test(text),file);
 }
});

test('score phrases share one subpackage; an old load cannot play after a newer chapter phrase',async()=>{
 const h=fixture();h.A.storyTheme(2);h.A.storyTheme(6);assert.equal(h.requests.length,1);h.requests[0].success();await flush();
 const played=h.contexts.filter(c=>c.plays);assert.equal(played.length,1);assert.ok(played[0].src.endsWith('summer-6.wav'));h.A.destroy();
});

test('silence, mute and backgrounding cancel pending music; a failed package may be retried',async()=>{
 for(const action of ['storySilence','mute','suspend']){
  const h=fixture();h.A.storyTheme(2);if(action==='mute')h.A.enabled=false;else h.A[action]();h.requests[0].success();await flush();assert.equal(h.contexts.filter(c=>c.plays).length,0);h.A.destroy();
 }
 const h=fixture();h.A.storyTheme(2);h.requests[0].fail(Error('offline'));await flush();await flush();h.A.storyTheme(2);assert.equal(h.requests.length,2);h.requests[1].success();await flush();assert.ok(h.contexts.some(c=>c.plays));h.A.destroy();
});

test('the full sixteen-note phrase first plays when Dingding says the final line',()=>{
 const h=loadGame(),a=h.app,Y=h.YY,calls=[];Y.Audio.storyTheme=count=>calls.push(count);
 for(const st of Y.STAGES)Y.Profile.setStars(st.id,1);a.startStage('11-5');assert.ok(calls.every(n=>n<16));
 const index=Y.stage('11-5').steps.findIndex(s=>(s.lines||[]).some(l=>l[0]==='dingding'&&l[1]==='我喜欢你。'));assert.ok(index>=0);a.story.i=index;a.runStep();
 const line=a.dlg.lines.findIndex(l=>l[1]==='我喜欢你。');a.dlg.i=line;a.storyLine();assert.equal(calls.at(-1),16);a.destroy();
});
