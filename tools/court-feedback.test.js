'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const Y=require('./shared-game');
require('../js/char');
require('../js/skill-replay');
require('../js/state');
const {C}=Y;
const copy=v=>JSON.parse(JSON.stringify(v));
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('both modes deliver actual active and passive replay events to their own sound, motion and material',async t=>{
  const h=loadGame(),a=h.app,R=a.R,A=h.YY.Audio;
  t.after(()=>a.destroy());
  a.mode='local';
  const sounds=[];
  A.play=name=>{sounds.push(name);return true;};
  for(const mode of ['2d','3d'])for(const c of Y.CHARS)for(const id of [c.passive,...c.acts]){
    const replay=new Y.SkillReplay(id,mode), label=mode+' '+c.id+' '+id;
    while(!replay.ended&&replay.time<24)replay.step();
    assert.ok(replay.ended&&replay.result,label);
    const events=replay.events.map(r=>r.event);
    const trigger=events.find(e=>e.p===0&&(
      e.type==='skill'&&e.id===id||id===c.passive&&
      (['skillProc','passiveCue','skillMotion'].includes(e.type)&&e.id===id||e.type==='hit'&&e.skill===id)));
    assert.ok(trigger,label+' trigger');
    for(const e of events.filter(e=>e.type==='hit')){
      assert.ok(Number.isFinite(e.x+e.y+e.vx+e.vy+e.speed),label);
      if(mode==='3d')assert.ok(Number.isFinite(e.z+e.vz+e.displaySpeed),label);
      if(e.impactForce!=null)assert.ok(e.impactForce>=0&&e.impactForce<=1,label);
    }
    a.match=replay.m;R.clearFx();sounds.length=0;
    a.handleEvent(trigger,replay.m);await Promise.resolve();
    assert.ok(sounds.includes('cast-'+id),label+' sound');
    const motion=R.nativeMotion;
    if(!Y.teacherConcealed(replay.m,replay.p))
      assert.ok(motion.casts[0]?.id===id||motion.passives[0]?.id===id,label+' motion');
  }
});

test('real 3D serves leave the open hand and make contact on both sides of the court',t=>{
  const h=loadGame(),A=h.YY;
  t.after(()=>h.app.destroy());
  for(const seat of [0,1])for(const parity of [0,1])for(const btn of ['clear','drop','smash']){
    const m=new A.Match3D({firstServer:seat,serveMeterFor:[seat]});
    m.server=seat;m.score[seat]=parity;m.resetPoint(false);
    const p=m.players[seat],s=m.shuttle;
    const f=A.courtPose3D(p,m,0,{serveReady:true});
    near(f.W2[2],s.z);near(f.W2[1],s.y+.074);near(f.W2[0]+p.dir*.032,s.x);
    assert.ok((s.z-p.z)*p.dir<-.25);
    m.handlePress(p,{btn});
    for(let i=0;i<17&&m.phase==='serve';i++)m.step(C.DT);
    const hit=m.events.find(e=>e.type==='hit');
    const pose=A.courtPose3D(p,m,m.time);
    assert.ok(hit.serve);
    near(pose.headR[0],hit.x);near(pose.headR[1],hit.y);near(pose.headR[2],hit.z);
    assert.ok(m.pred.landZ*p.z<0);
  }
});

test('hit accents use the controlled segment tangent and the actual receiver, never the final exit',()=>{
  for(const mode of ['2d','3d'])for(const id of ['fanshe','zipao','dixia']){
    const replay=new Y.SkillReplay(id,mode);
    let detected=false;
    while(!replay.ended&&!detected&&replay.time<12){
      const n=replay.events.length;replay.step();
      for(const {event:e} of replay.events.slice(n)){
        if(e.type!=='hit'||e.skill!==id)continue;
        const s=replay.s;
        assert.equal(s.ctl?.k,id==='dixia'?'schoolRoll':'geoLine');
        near(e.vx,s.vx);near(e.vy,s.vy);near(e.vz||0,s.vz||0);
        near(e.displaySpeed,Math.hypot(s.vx,s.vy,s.vz||0));
        detected=true;
      }
    }
    assert.ok(detected,mode+' '+id);
  }
});

test('3D mechanical sweeps use simultaneous closest approach in all axes and leave the owner’s swing alone',()=>{
  const m=new Y.Match3D(),s=m.shuttle,p=m.players[0];
  const e={x:-3,y:1,z:0};
  Object.assign(s,{x:-2.4,y:1,z:.6,path:[]});
  assert.equal(m.deviceContact(e,.8),false,'diagonal outside the sphere');
  s.path=[[-3,1,0,0,-1,0],[-3,1,0,0,1,0]];s.x=-3;s.z=1;
  assert.equal(m.deviceContact(e,.2),true,'crossed between steps');
  m.phase='rally';Object.assign(s,{live:true,held:false,lastHitter:1,crossedNet:true});
  p.swing={btn:'clear',t:.06,dur:.34,style:'clear'};
  m.deviceReturn(p,'clear',.85,'yueqiu',{x:-2,y:1.65,z:-1.7});
  const hit=m.events.find(e=>e.type==='hit');
  near(hit.z,-1.7);assert.equal(p.swing.contact,undefined);assert.equal(p.hitPose3D,null);
});

test('3D fake contacts preserve the real flight, lane, confirmed pose and displayed speed independently',()=>{
  for(const seat of [0,1]){
    const m=new Y.Match3D(),s=m.shuttle,p=m.players[seat];
    m.phase='rally';p.z=1.4;p.swing={btn:'clear',t:.1,dur:.34,style:'clear'};
    Object.assign(s,{lastHitter:1-seat,held:false,live:true,x:p.x,y:1,z:-1.9,vx:5,vy:2,vz:-9});
    const dirty={id:77,o:1-seat,space3D:true,x:p.x+p.dir*C.ARM,y:C.SHOULDER,z:1.4,vx:1,vy:2,vz:0,n:0,seed:923};
    const before=copy(s);
    assert.ok(m.dirtyHit(p,dirty));
    const hit=m.events.find(e=>e.type==='hit');
    near(hit.z,dirty.z);near(hit.vz,dirty.vz);near(hit.speed,Math.hypot(dirty.vx,dirty.vy,dirty.vz));
    near(p.swing.contact.z,dirty.z);assert.deepEqual(copy(s),before);
    assert.equal(m.hitCount,0);
  }
});

test('a 2D defensive block saves only the wind-up. Hints never select a decoy or hidden shot',()=>{
  for(const seat of [0,1])for(const kind of ['open','fake','dirty','hidden','net']){
    const m=new Y.Match(),p=m.players[seat],s=m.shuttle;
    m.phase='rally';p.x=p.side*3;
    Object.assign(s,{live:true,held:false,speed:13,vx:-13*p.dir,vy:0,x:p.x+p.dir*(C.ARM+.26),y:C.SHOULDER,
      lastHitter:1-seat,crossedNet:true,hide:kind==='hidden',netHit:kind==='net'});
    if(['dirty','fake'].includes(kind))m.addEnt(kind,1-seat,s.x,s.y,2);
    const before=JSON.stringify(m);
    assert.equal(Y.sideContactPrompt(m,p),kind==='open',kind);
    assert.equal(JSON.stringify(m),before);
    m.handlePress(p,{btn:'drop'});
    near(p.swing.t,kind==='open'?2*C.DT:0);assert.equal(m.hitCount,0);
  }
});

test('buffered follow-through changes one stroke without cancelling the first. New starts never inherit it',()=>{
  const m=new Y.Match(),p=m.players[0];m.phase='rally';m.shuttle.live=false;
  p.swing={t:.27,dur:.34,hit:true,btn:'clear'};
  m.handlePress(p,{btn:'drop'});m.handlePress(p,{btn:'smash',aim:{x:0,y:.85}});
  assert.equal(p.swing.btn,'clear');assert.equal(p.bufferedShot,'smash');
  for(let i=0;i<20;i++)m.step(C.DT);
  assert.equal(m.events.filter(e=>e.type==='swing').length,1);
  assert.equal(p.swing.btn,'smash');near(p.swing.aim.y,.85);
  m.resetPoint(false);assert.equal(p.bufferedShot,null);
});

test('high angle selection persists and projects both sidelines, including inverse touch coordinates',t=>{
  const h=loadGame(),a=h.app;
  t.after(()=>a.destroy());a.setCourtMode('3d');a.startAI('normal');
  a.settings.courtCamera='wide';a.toggleCourtCamera();a.render(.016);
  assert.equal(h.YY.CloudSave.settings(a.settings).courtCamera,'high');
  const view=a.R.court3D;assert.equal(view.cameraName,'high');
  for(const mirror of [false,true])for(const [W,H] of [[568,320],[932,430],[1024,768]]){
    Object.assign(a.R,{W,H,mirror});view.fitCamera();
    for(const x of [-C.HALF,C.HALF])for(const z of [-3.05,3.05]){
      const q=view.project(x,0,z),ground=view.groundAt(q.x,q.y);
      assert.ok(q.x>0&&q.x<W&&q.y>0&&q.y<H);
      near(ground.x,x);near(ground.z,z);
    }
  }
  a.toggleCourtCamera();assert.equal(a.settings.courtCamera,'follow');
});

test('server snapshot preserves impact strength and incoming hint without running a guest collision',t=>{
  const h=loadGame(),A=h.YY;t.after(()=>h.app.destroy());
  const m=new Y.Match(),s=m.shuttle,p=m.players[0];
  m.phase='rally';Object.assign(s,{x:p.x+C.ARM,y:C.SHOULDER,vx:-1,vy:0,live:true,held:false,lastHitter:1,crossedNet:true});
  m.players[1].swing={t:.12,kind:'over',style:'smash',dur:.3,contact:{x:2,y:2.8,t:.11,force:.812}};
  const v=new A.GuestView(),packet=copy(Y.snapshot(m,[],1));
  v.push(packet,1);v.update(1.1);
  near(v.players[1].swing.contact.force,.812);
  assert.equal(A.sideContactPrompt(v,v.players[0]),true);
  delete packet.sideReady;packet.p[1][6][4].pop();const old=new A.GuestView();old.push(packet,1);old.update(1.1);
  assert.equal(old.players[1].swing.contact.force,undefined);assert.equal(A.sideContactPrompt(old,old.players[0]),false);
});

test('water, wall and mesh reactions retain the cork lane through the next prediction',()=>{
  const m=new Y.Match3D({skills:[Y.skillSet('canglan'),Y.skillSet('ruibao')]}),s=m.shuttle;
  m.phase='rally';m.players[0].z=-2;
  Object.assign(s,{x:-3,y:C.SHUTTLE_R,z:1.52,vx:-3,vy:-5,vz:3.4,live:true,held:false,lastHitter:1,crossedNet:true});
  m.addEnt('pool',0,-3,0,5);
  assert.ok(m.poolBounce(s.x));
  near(m.entOf('splash',0).z,s.z);near(m.entOf('ripplePool',0).z,s.z);
  near(m.pred.landZ,Y.simulate3D(s,m.flightEnv()).landZ);
  const board=m.addEnt('board',0,-2,1.75,3,{n:1,warm:0,z:-.8});
  m.boardBounce(board,m.players[0]);
  const hit=m.events.find(e=>e.type==='hit');
  near(s.vz,hit.vz);near(s.vx,hit.vx);near(s.vy,hit.vy);near(hit.z,board.z);
  for(const [height,surface] of [[1.05,'mesh'],[C.NET_H-.01,'tape']]){
    const ball={x:-.10,y:height,z:-1.6,vx:18,vy:0,vz:-.4,space3D:true};
    assert.equal(Y.stepShuttle(ball,C.DT),'net');assert.equal(ball.netImpact.surface,surface);
    assert.ok(ball.netImpact.z< -1.6&&ball.netImpact.force>0);
  }
});

test('skill materials launch at the actual hit. Concealed opponents cannot leak motion or sound',async t=>{
  const h=loadGame(),a=h.app,R=a.R,A=h.YY.Audio;
  t.after(()=>a.destroy());a.mode='ai';
  const cues=[];A.courtSkill=(id,phase)=>cues.push([id,phase]);
  for(const mode of ['2d','3d']){
    const replay=new Y.SkillReplay('fanshe',mode);
    let hit;
    while(!replay.ended&&!hit&&replay.time<10){replay.step();hit=replay.last('hit',e=>e.skill==='fanshe');}
    a.match=replay.m;R.clearFx();cues.length=0;a.handleEvent(hit,replay.m);
    const material=R.parts.filter(q=>q.type==='skillMaterial');
    assert.ok(material.length>=3);
    for(const q of material){
      assert.ok(q.material);near(q.x,hit.x);near(q.y,hit.y);near(q.z,hit.z||0);
    }
    assert.deepEqual(cues,[['fanshe','contact']]);
    for(const type of ['skill','skillMotion','skillProc','passiveCue'])
      a.handleEvent({type,id:'jiezou',p:1},replay.m);
    assert.equal(cues.length,1);assert.equal(R.nativeMotion.casts[1],undefined);
  }
});

test('baseline jump headroom shares the cached floor and net projection, then settles on landing',t=>{
  const h=loadGame({width:932,height:430}),a=h.app;
  t.after(()=>a.destroy());a.setCourtMode('3d');a.startAI('normal');
  const m=a.match,p=m.players[0],R=a.R;
  m.phase='rally';Object.assign(p,{x:-3.25,z:0});Object.assign(m.shuttle,{held:false,live:true,y:3.8,x:-3,z:0});
  const render=()=>R.draw(m,{labels:['你',null],courtCamera:'follow'},1/60);
  render();const view=R.court3D,net=view.netSprite,bg=view.background;
  assert.equal(view.panY,0);
  Object.assign(p,{y:1.35,onGround:false,vy:0});
  for(let i=0;i<20;i++) render();
  assert.ok(view.panY>0&&view.panY<=R.H*.19);
  assert.ok(view.project(-3,3.8,0).y>view.ballTop);
  const projected=view.project(-3,0,1.6),ground=view.groundAt(projected.x,projected.y);
  near(ground.x,-3);near(ground.z,1.6);
  assert.equal(view.background,bg);assert.equal(view.netSprite,net);
  Object.assign(p,{y:0,onGround:true});for(let i=0;i<80;i++)render();
  assert.equal(view.panY,0);
});
