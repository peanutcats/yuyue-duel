'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Y=require('./shared-game');require('../js/char');require('../js/skill-replay');
const materials=require('../minigame/src/skill-materials');
const bank=require('../minigame/src/audio-bank'),createAudio=require('../minigame/src/audio');
const {loadGame}=require('./wechat-test-harness');

test('every 2D skill has a dedicated recording and a real match event that reaches its audiovisual presentation', async t=>{
  const h=loadGame(),a=h.app;
  t.after(()=>a.destroy());
  a.mode='local';
  assert.deepEqual(Object.keys(materials).sort(),Object.keys(Y.SKILLS).sort());
  for(const [id,spec] of Object.entries(materials)){
    assert.ok(bank['cast-'+id],id);
    assert.equal(bank['cast-'+id].root,spec.root);
    assert.equal(!!bank['accent-'+id],!spec.passive);
    const replay=new Y.SkillReplay(id,'2d');
    let event;
    while(!event&&!replay.ended&&replay.time<24){
      const start=replay.events.length;
      replay.step();
      event=replay.events.slice(start).map(r=>r.event).find(e=>e.p===0&&
        (e.type==='skill'&&e.id===id||spec.passive&&
          (['passiveCue','skillProc','skillMotion'].includes(e.type)&&e.id===id||e.type==='hit'&&e.skill===id)));
    }
    assert.ok(event,id+' needs an actual trigger');
    a.match=replay.m;a.R.clearFx();const sounds=[];
    h.YY.Audio.play=(name)=>{sounds.push(name);return true;};
    a.handleEvent(event,replay.m);await Promise.resolve();
    assert.ok(sounds.includes('cast-'+id),id+' plays its own cue');
    const motion=a.R.nativeMotion;
    // Concealed athletes retain their existing visibility rules.
    if(!Y.teacherConcealed(replay.m,replay.p))
      assert.ok(motion.casts[0]?.id===id||motion.passives[0]?.id===id,id+' has a motion accent');
  }
});

test('subpackages prefetch once and a cold cast cannot play late; proc and hit share one accent per player',async t=>{
  const roots=[],plays=[];
  const A=createAudio({loadSubpackage(req){roots.push(req);}});
  t.after(()=>A.destroy());
  A.play=(name,volume,options)=>{plays.push([name,options.key]);return true;};
  A.prepareSkills(['fengkou','chaolai','fengkou','wuhou']);
  assert.deepEqual(roots.map(r=>r.name),['skill-sounds-0','skill-sounds-1']);
  A.courtSkill('fengkou','cast',0);assert.deepEqual(plays.map(p=>p[0]),[Y.SKILLS.fengkou.sfx]);
  roots.forEach(r=>r.success());await Promise.resolve();
  assert.equal(plays.length,1);
  A.courtSkill('fengkou','proc',0);A.courtSkill('fengkou','cast',0);
  await Promise.resolve();assert.equal(plays.length,2);assert.equal(plays[1][0],'cast-fengkou');
  A.courtSkill('fengkou','proc',0);A.courtSkill('fengkou','contact',0);A.courtSkill('fengkou','proc',1);
  await Promise.resolve();assert.deepEqual(plays.slice(2),[['accent-fengkou','court-skill-0-fengkou'],['accent-fengkou','court-skill-1-fengkou']]);
  A.courtSkill('wuhou','proc',0);A.resetSkillCues();await Promise.resolve();assert.equal(plays.length,4);
  A.enabled=false;A.courtSkill('chaolai','cast',0);assert.equal(plays.length,4);
});

test('wind and shore beds are tied to live rally devices and do not retrigger between beats',t=>{
  const A=createAudio({}),sounds=[];
  t.after(()=>A.destroy());A.play=name=>sounds.push(name);
  const m={phase:'rally',time:1,ents:[{k:'wind',t:5,age:.2}]};
  A.updateSkillField(m);assert.equal(sounds.length,0);
  m.ents[0].age=1;A.updateSkillField(m);A.updateSkillField(m);
  m.time=2.4;m.ents=[{k:'pool',t:4,age:2}];A.updateSkillField(m);
  m.phase='point';m.time=5;A.updateSkillField(m);
  A.updateSkillField(null);
  assert.deepEqual(sounds,['field-wind','field-shore']);
});

test('opposing stealth skills and their secondary cues stay private; attract mode stays silent',async t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());a.startAI('normal');
  const m=a.match,ids=[];h.YY.Audio.courtSkill=id=>ids.push(id);
  for(const type of ['skill','skillMotion','skillProc'])a.handleEvent({type,id:'jiezou',p:1},m);
  a.attractEvent({type:'skill',id:'fengkou',p:0},m);
  assert.deepEqual(ids,[]);
});


test('moon placement uses its cast and both capture and tangent release use the original accent',async t=>{
  const h=loadGame(),a=h.app;t.after(()=>a.destroy());a.mode='local';
  const m=h.YY.createMatch({skills:[0,1].map(()=>h.YY.skillSet('xingxing',['yueliang','xingmen']))});
  a.match=m;m.phase='rally';const p=m.players[0],s=m.shuttle;p.energy=100;
  const sounds=[];h.YY.Audio.play=name=>{sounds.push(name);return true;};
  let racketHits=0;h.YY.Audio.hit=()=>{racketHits++;};
  const flush=async()=>{for(const e of m.events.splice(0))a.handleEvent(e,m);await Promise.resolve();};
  assert.ok(m.useSkill(p,0,{aim:{x:.3,y:.4}}));await flush();
  const e=m.entOf('moon',0);
  Object.assign(s,{x:e.x,y:e.y,z:0,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1,vx:-7,vy:0});
  assert.ok(m.skShuttle({...s,x:e.x+.1}));await flush();
  p.skillCd=0;assert.ok(m.useSkill(p,0));await flush();
  assert.equal(racketHits,1);
  a.handleEvent({type:'hit',p:0,q:.8,shot:'drive',x:s.x,y:s.y,skill:'yueliang',device:false},m);
  await Promise.resolve();assert.equal(racketHits,2);
  assert.deepEqual(sounds.filter(n=>n.endsWith('yueliang')),['cast-yueliang','accent-yueliang','accent-yueliang','accent-yueliang']);
});

test('live 2D moon and placement ghost draw the capture radius through a gate expiry on either camera',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {YY}=h,fx=YY.SkillFX;
  const m=YY.createMatch({skills:[0,1].map(()=>YY.skillSet('xingxing'))});
  const g=h.app.R.ctx, k=48,moon=m.addEnt('moon',0,-.75,.95,8,{z:0}),gate=m.addEnt('gate',1,4,2,4,{z:0});
  let dashed=false,ring=null,rect=null,ellipseRadius=null;
  g.setLineDash=v=>{dashed=v.length>0;};
  g.beginPath=()=>{ellipseRadius=null;};
  g.ellipse=(x,y,rx,ry)=>{ellipseRadius=Math.abs(rx-ry)<1e-5?rx:null;};
  g.stroke=()=>{if(ellipseRadius&&(dashed||g.strokeStyle==='#ffe6a9'))ring={radius:ellipseRadius,dashed};};
  g.rect=(...args)=>{rect=args;};
  m.phase='rally';Object.assign(m.shuttle,{live:true,held:false,x:-2,lastHitter:1});
  for(const facing of [-1,1])for(const life of [4,0])for(const ghost of [false,true])for(const crossed of [false,true]){
    m.shuttle.crossedNet=crossed;
    gate.t=life;ring=null;rect=null;
    const project=(x,y)=>({x:300+facing*x*k,y:190-y*k,k});
    if(ghost)fx.positionGhost(g,{id:'yueliang',good:true,mark:moon,shape:{}},m.players[0],m,project,.3,false);
    else fx.moonArt(g,project(moon.x,moon.y),moon,.3,null,{m,project});
    assert.deepEqual(ring,{radius:(life?1.40:1.12)*k,dashed:!crossed});
    const center=project(moon.x,moon.y),limit=project(-YY.C.SHUTTLE_R,YY.C.SHUTTLE_R);
    const [left,top,width,height]=rect;
    assert.ok(Math.abs((facing<0?left:left+width)+center.x-limit.x)<1e-6);
    assert.ok(Math.abs(top+height+center.y-limit.y)<1e-6);
  }
});

test('3D moon shows the catchable disc at the cork depth in play and while aiming',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  const {YY}=h,g=h.app.R.ctx,view=new YY.CourtView3D(h.app.R);
  let path=[],ring=null;
  g.beginPath=()=>{path=[];};
  g.moveTo=g.lineTo=(x,y)=>path.push([x,y]);
  g.stroke=()=>{if(g.strokeStyle==='#ffe6a9')ring=path.slice();};
  function contains(points,x,y){
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [ax,ay]=points[i],[bx,by]=points[j];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    }
    return inside;
  }
  for(const seat of [0,1])for(const charged of [false,true]){
    const m=YY.createMatch({courtMode:'3d',skills:[0,1].map(()=>YY.skillSet('xingxing'))});
    const p=m.players[seat],s=m.shuttle;m.phase='rally';
    const moon=m.addEnt('moon',seat,p.side*3,.95,8,{charged,z:.3});
    const range=YY.moonCaptureRadius(m,p,moon);
    Object.assign(s,{live:true,held:false,lastHitter:1-seat,netHit:false,crossedNet:true});
    h.app.R.mirror=seat===1;view.setCamera(seat?'sideline':'baseline');
    const project=(x,y,z)=>view.project(x,y,z),center=project(moon.x,moon.y,moon.z);
    const draw=ghost=>{
      ring=null;
      if(ghost)YY.SkillFX.positionGhost(g,{id:'yueliang',mark:moon,shape:{charged},good:true,label:'月亮'},p,m,project,.3,true);
      else view.device(g,moon,m);
      return ring;
    };
    for(const dx of [0,range*.8]){
      s.x=moon.x+dx*p.side;
      const section=Math.sqrt(range**2-dx**2),live=draw(false);
      assert.ok(live?.length>3);
      assert.deepEqual(draw(true),live);
      for(const margin of [-.012,.012]){
        s.y=moon.y+(section+margin)*.6;s.z=moon.z+(section+margin)*.8;
        const at=project(s.x,s.y,s.z);
        const drawn=contains(live,at.x-center.x,at.y-center.y);
        assert.equal(drawn,margin<0);
        assert.equal(!!m.skShuttle({...s}),drawn);
        if(drawn){s.ctl=null;moon.used=0;}
      }
      const below=project(s.x,YY.C.SHUTTLE_R-.01,moon.z);
      assert.ok(!contains(live,below.x-center.x,below.y-center.y));
    }
    // Same screen pixel as the moon, at a depth beyond the sphere.
    s.x=moon.x+p.side*(range+.15);
    const camera=view.camera,sign=h.app.R.mirror?-1:1;
    const eyeX=(-camera.back*camera.cy+camera.offset*camera.sy)*sign;
    const eyeZ=(camera.back*camera.sy+camera.offset*camera.cy)*sign;
    const ratio=(s.x-eyeX)/(moon.x-eyeX);
    s.y=camera.height+(moon.y-camera.height)*ratio;s.z=eyeZ+(moon.z-eyeZ)*ratio;
    const at=project(s.x,s.y,s.z);
    assert.ok(Math.hypot(at.x-center.x,at.y-center.y)<1e-8);
    assert.equal(draw(false),null);assert.equal(draw(true),null);
    assert.ok(!m.skShuttle({...s}));
    Object.assign(s,{x:moon.x,y:moon.y,z:moon.z,crossedNet:false});
    assert.equal(draw(false),null);
    s.crossedNet=true;s.hide=1;assert.equal(draw(false),null);
    s.hide=0;s.lastHitter=seat;assert.equal(draw(false),null);
  }
});
