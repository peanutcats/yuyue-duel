'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Rooms,YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const createAudio=require('../minigame/src/audio'),BANK=require('../minigame/src/audio-bank');
const score=require('../js/soundtrack');
const socket=()=>({readyState:1,messages:[],send(s){this.messages.push(JSON.parse(s));},close(){}});

test('all three formats enforce deuce and their cap in 2D and 3D, including match-point banners',()=>{
  for(const mode of ['2d','3d'])for(const target of [7,15,21]){
    const rules=Y.matchFormat(target),m=Y.createMatch({...rules,courtMode:mode});
    function point(a,b){m.score=[a,b];m.winner=-1;m.phase='rally';m.shuttle.live=true;m.shuttle.held=false;m.shuttle.lastHitter=0;m.shuttle.x=3;m.shuttle.z=0;m.scorePoint(3);}
    point(target-1,target-1);assert.equal(m.winner,-1);assert.equal(m.score[0],target);
    point(target,target-1);assert.equal(m.winner,0);
    point(rules.cap-1,rules.cap-1);assert.equal(m.winner,0);assert.equal(m.score[0],rules.cap);
    point(rules.cap-2,rules.cap-1);assert.ok(m.events.at(-1).banner.includes('下一分'));
    if(target>7){point(9,10);assert.notEqual(m.events.at(-1).banner,'10:10 · 下一分定胜负');}
  }
  assert.deepEqual(Y.matchFormat(999),{target:7,cap:11});
});

test('room formats and maps are host-only, invalidate readiness and survive start and snapshots',()=>{
  const rooms=new Rooms(),a=socket(),b=socket();rooms.create(a,{target:21,venue:'bamboo'});
  const room=a.slot.room;rooms.join(b,{room:room.code});
  assert.equal(room.rules.target,21);assert.equal(room.rules.cap,30);
  rooms.configure(b.slot,{revision:room.revision,target:7,venue:'aurora'});
  assert.equal(room.rules.target,21);assert.equal(room.venue,'bamboo');
  a.slot.ready=b.slot.ready=true;room.phase='countdown';
  rooms.configure(a.slot,{revision:room.revision,target:15,venue:'harbor'});
  assert.equal(room.rules.target,15);assert.equal(room.rules.cap,21);assert.equal(room.venue,'harbor');assert.equal(rooms.roomState(room).venue,'harbor');assert.equal(b.messages.at(-1).venue,'harbor');
  assert.equal(a.slot.ready,false);assert.equal(b.slot.ready,false);assert.equal(room.phase,'lobby');
  a.slot.ready=b.slot.ready=true;room.phase='countdown';rooms.start(room);assert.equal(room.match.opt.target,15);
  assert.deepEqual(Y.snapshot(room.match,[],0).rules,{target:15,cap:21});
  rooms.configure(a.slot,{revision:room.revision,target:7});assert.equal(room.match.opt.target,15);
});

test('native format/map choices persist, start both match modes, and fit small safe-area screens',()=>{
  for(const [width,height]of [[667,375],[844,390],[1024,768]]){
    const h=loadGame({width,height,safe:true});try{
      const a=h.app;a.show('ai');h.click('match-format');
      h.click('format-15');h.click('map-aurora');
      for(const b of a.ui.buttons){assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+.1&&b.y+b.h<=a.ui.H+.1,b.id);}
      assert.equal(a.settings.target,7);h.click('match-settings-confirm');
      assert.equal(a.settings.target,15);assert.equal(a.settings.venue,'aurora');
      for(const mode of ['2d','3d']){a.setCourtMode(mode);a.startAI('normal',{opp:'miaomiao'});assert.equal(a.match.opt.target,15);assert.equal(a.match.opt.cap,21);assert.equal(a.R.venueId,'aurora');a.startLocal();assert.equal(a.match.opt.target,15);}
      const again=loadGame({storage:h.storage});try{assert.equal(again.app.settings.target,15);assert.equal(again.app.settings.venue,'aurora');}finally{again.app.destroy();}
    }finally{h.app.destroy();}
  }
});

test('lateral and forward motion have the same stamina cost and fatigue response; diagonal speed is bounded',()=>{
  function run(move,strafe,stamina=100,free=false){
    const m=new Y.Match3D({skills:free?[Y.skillSet('xingxing'),null]:null}),p=m.players[0];
    m.phase='rally';m.shuttle.live=false;p.x=-4;p.z=-1.7;p.stamina=stamina;
    if(free){const mods=m.mods.bind(m);m.mods=q=>({...mods(q),free:1});}
    m.inputs[0].move=move;m.inputs[0].strafe=strafe;
    for(let i=0;i<45;i++)m.updatePlayer(p,Y.C.DT);
    return {p,m};
  }
  const x=run(1,0),z=run(0,1),diagonal=run(1,1);
  assert.ok(Math.abs(x.p.stamina-z.p.stamina)<.02);assert.ok(Math.abs(x.p.vx-z.p.vz)<.02);
  assert.ok(Math.hypot(diagonal.p.vx,diagonal.p.vz)<=Y.C.MOVE+.001);
  const tiredX=run(1,0,20),tiredZ=run(0,1,20);assert.ok(Math.abs(tiredX.p.vx-tiredZ.p.vz)<.02);
  const free=run(0,1,100,true);assert.equal(free.p.stamina,100);
  const m=z.m,p=z.p;m.inputs[0].strafe=-1;
  for(let i=0;i<45;i++)m.updatePlayer(p,Y.C.DT);
  assert.ok(m.events.some(e=>e.type==='turn'));
  p.vx=p.vz=0;p.stamDelay=0;p.stamina=40;m.inputs[0].strafe=0;
  const before=p.stamina;m.updatePlayer(p,.1);assert.ok(p.stamina>before);
});

test('all character styles and three contact grades differ while impact remains exact in both rigs',()=>{
  const h=loadGame();try{
    const Y=h.YY,m=new Y.Match3D(),p=m.players[0],styles=new Set();
    p.x=-3;p.z=0;m.shuttle.live=false;
    for(const c of Y.CHARS){
      const look=Y.lookOf(c.id),identity=Y.CharacterArt.motionFor(p,look);
      p.swing={t:.19,dur:.38,style:'clear',q:.7,contact:{x:-2.4,y:2.2,z:.1,t:.11}};
      const pose=Y.charPose(p,1,{identity});styles.add([pose.lean,pose.W[0],pose.F1[0]].join(','));
      const grades=[];
      for(const q of [.2,.65,.95]){
        p.swing.q=q;p.swing.t=.19;grades.push(Y.charPose(p,1,{identity}).lean);
        p.swing.t=.11;const rig=Y.courtPose3D(p,m,1,{look,art:Y.CharacterArt.profile(look)});
        assert.ok(Math.hypot(rig.headR[0]+2.4,rig.headR[1]-2.2,rig.headR[2]-.1)<1e-7);
        const flat=Y.charPose(p,1,{identity}),head=Y.racketHead(flat);
        assert.ok(Math.hypot(head[0]-.6,head[1]-2.2)<1e-6);
      }
      assert.equal(new Set(grades).size,3,c.id);
    }
    assert.equal(styles.size,Y.CHARS.length);
  }finally{h.app.destroy();}
});

test('every active skill has finite phased gestures; long racket hands track the shaft and only hit once',()=>{
  const h=loadGame();try{
    const Y=h.YY;
    for(const c of Y.CHARS)for(const id of c.acts){
      const frames=[.02,.10,.23,.48,.61].map(t=>Y.CharacterArt.action(id,t));
      assert.ok(frames.every(f=>f&&f.arm.every(Number.isFinite)),id);
      assert.ok(new Set(frames.map(f=>f.arm[0])).size>2,id);assert.equal(Y.CharacterArt.action(id,.7),null);
    }
    for(const mode of ['2d','3d']){
      const m=Y.createMatch({courtMode:mode,skills:[Y.skillSet('dingding',['shensuo','youyou']),null]}),p=m.players[0];
      m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,0);const e=m.entOf('pole',0);e.L=1.6;m.poleHead(p,e);
      Object.assign(m.shuttle,{x:e.x,y:e.y,z:e.z||0,vx:-2,vy:-1,vz:0,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false});
      m.poleTry(p,e);const count=m.hitCount;m.poleTry(p,e);assert.equal(m.hitCount,count);assert.equal(e.used,1);
      assert.ok(m.events.some(e=>e.type==='skillMotion'&&e.id==='shensuo'));
      const mech=Y.CharacterArt.mechanical(m,p);assert.ok(mech);assert.ok(Math.hypot(mech.head[0]-m.shuttle.x,mech.head[1]-m.shuttle.y,mech.head[2]-(m.shuttle.z||0))<1e-8);
      const pose=Y.charPose(p,1,{mechanical:mech});assert.ok(pose.W.every(Number.isFinite));
      m.time+=.12;assert.ok(Y.CharacterArt.mechanical(m,p).punch>.5);
    }
  }finally{h.app.destroy();}
});

test('all six venues render in both cameras and quality modes without mutating match state',()=>{
  const h=loadGame();try{
    const Y=h.YY,r=h.app.R;assert.equal(Y.VENUE_IDS.length,6);
    for(const id of Y.VENUE_IDS)for(const quality of [0,1])for(const mode of ['2d','3d']){
      const m=Y.createMatch({courtMode:mode});r.setVenue(id);r.quality=quality;
      const before=JSON.stringify(m);r.draw(m,{noHud:true},1/60);assert.equal(JSON.stringify(m),before,id);
      const thumb=Y.venueThumb(id,240,135);assert.equal(thumb.width,240);
    }
  }finally{h.app.destroy();}
});

function audioFixture(){
  let time=1000;const voices=[],loads=[];
  const wx={loadSubpackage(o){loads.push(o);},createInnerAudioContext(){const c={volume:0,stop(){this.stopped=true;},destroy(){this.dead=true;},play(){this.played=true;},onError(fn){this.error=fn;}};voices.push(c);return c;}};
  const A=createAudio(wx,{now:()=>time});
  return {A,voices,loads,advance(ms=100){time+=ms;A.updateMusic();A.update();}};
}
test('music loads selected scenes on demand, crossfades at most two loops and suspends safely',async()=>{
  const h=audioFixture(),{A}=h;
  A.musicScene('bamboo');h.advance();assert.equal(h.loads.length,1);assert.equal(h.voices.length,0);
  A.musicScene('aurora');h.advance();assert.equal(h.loads.length,2);
  h.loads[0].success();await Promise.resolve();assert.equal(h.voices.length,0,'stale scene must not start');
  h.loads[1].success();await Promise.resolve();h.advance();assert.equal(A.diagnostics().music[0],'aurora');
  for(let i=0;i<20;i++){A.musicScene('aurora');h.advance();}assert.equal(h.voices.length,1);
  const playing=h.voices[0];assert.ok(playing.loop&&playing.volume>0);
  A.hit(1,true,{shot:'smash'});h.advance(16);assert.ok(playing.volume<.28*A.volume,'impact ducks music');
  const mixed=h.voices.filter(v=>v.played&&!v.dead).reduce((sum,v)=>sum+v.volume*BANK[v.src.split('/').pop().replace(/\.(wav|mp3)$/,'')].peak,0);assert.ok(mixed<=.92001);
  A.musicEnabled=false;for(let i=0;i<10;i++)h.advance();assert.equal(A.diagnostics().music.length,0);
  A.musicEnabled=true;h.advance();assert.equal(A.diagnostics().music.length,1);
  A.suspend();assert.equal(A.diagnostics().music.length,0);h.advance();assert.equal(A.diagnostics().music.length,0);
  A.resume();h.advance();assert.equal(A.diagnostics().music.length,1);A.destroy();assert.ok(h.voices.every(v=>v.dead));
});

test('soundtrack covers game states and uses bounded clean loops with distinct arrangements',()=>{
  assert.equal(Object.keys(score.TRACKS).length,15);
  for(const id of Object.keys(score.TRACKS)){assert.ok(BANK['bgm-'+id]);assert.ok(BANK['bgm-'+id].duration>30&&BANK['bgm-'+id].duration<90);assert.equal(BANK['bgm-'+id].channels,2);}
  assert.notEqual(score.TRACKS.bamboo.ensemble,score.TRACKS.neon.ensemble);
  const app={mode:'ai',screen:null,match:{score:[14,13],opt:{target:15}},R:{venueId:'harbor'}};
  assert.equal(score.scene(app),'clutch');app.match.score=[0,0];assert.equal(score.scene(app),'harbor');app.paused=true;assert.equal(score.scene(app),'pause');app.mode='story';assert.equal(score.scene(app),'pause');
});

test('every current roster member can start an AI match in either court mode',()=>{const h=loadGame();try{for(const c of h.YY.CHARS)for(const mode of ['2d','3d']){h.app.setCourtMode(mode);h.app.startAI('normal',{opp:c.id});assert.ok(h.app.match&&h.app.ais.length===1,c.id);}}finally{h.app.destroy();}});
