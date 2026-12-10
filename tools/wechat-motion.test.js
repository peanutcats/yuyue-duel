'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const {clips,sample}=require('../minigame/src/motion-clips');
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const plain=v=>JSON.parse(JSON.stringify(v));
function arena(h,role='lingfeng',id='fengkou',mode='2d',seat=0) {
  const Y=h.YY,a=h.app,c=Y.char(role),kits=[Y.skillSet('lingfeng'),Y.skillSet('canglan')];
  kits[seat]=Y.skillSet(role,[id,c.acts.find(v=>v!==id)]);
  const looks=[Y.lookOf('lingfeng'),Y.lookOf('canglan')];looks[seat]=Y.lookOf(role);
  const m=new (mode==='3d'?Y.Match3D:Y.Match)({skills:kits,looks}),p=m.players[seat];
  a.R.clearFx();a.mode='local';a.match=m;a.ais=[];a.ctrlFor=[null,null];
  m.phase='rally';Object.assign(m.shuttle,{live:false,held:false});
  return {m,p,R:a.R,a,Y};
}
function frame(R,m,dt=1/60){R.draw(m,{noHud:true,alpha:1,labels:['1','2']},dt);}
function cast(a,m,id,p=0){a.handleEvent({type:'skill',id,p},m);}

test('each native role has three authored, finite, continuous release clips',()=>{
  const h=loadGame();try {
    const ids=h.YY.CHARS.flatMap(c=>c.acts);assert.equal(ids.length,h.YY.CHARS.length*3);
    ids.push('suxieben');assert.deepEqual(Object.keys(clips).sort(),[...ids].sort());
    for(const id of ids) {
      const c=clips[id],start=sample(id,0),end=sample(id,c.duration-1e-7);
      assert.equal(c.label.split(' → ').length,3,id);assert.equal(start.e,0);assert.equal(Math.abs(start.yaw),0);
      assert.ok(end.e<1e-8&&Math.abs(end.yaw)<1e-8,id+' ends at ready');
      let prev,max=0;
      for(let t=0;t<c.duration;t+=.001){const q=sample(id,t);for(const n of [...q.arm,q.e,q.crouch,q.yaw,q.reach])assert.ok(Number.isFinite(n),id);if(prev)max=Math.max(max,Math.abs(q.arm[0]-prev.arm[0]));prev=q;}
      assert.ok(max<9,id+' continuous angles');assert.equal(sample(id,c.duration),null);
    }
  } finally {h.app.destroy();}
});

test('all skills render through anticipation, release and recovery on both native courts and seats without mutating authority',()=>{
  const h=loadGame();try {
    for(const mode of ['2d','3d'])for(const seat of [0,1])for(const c of h.YY.CHARS)for(const id of c.acts) {
      const {a,m,p,R}=arena(h,c.id,id,mode,seat);frame(R,m,0);
      cast(a,m,id,seat);
      const before=plain({players:m.players,shuttle:m.shuttle,score:m.score});
      for(let i=0;i<18;i++) {
        frame(R,m,1/30);const F=R.nativeMotion.actors[seat]?.pose;assert.ok(F,id+' actor');
        for(const k of ['W','E','W2','E2','F1','F2','hd'])assert.ok(F[k].every(Number.isFinite),mode+id+k);
      }
      assert.deepEqual(plain({players:m.players,shuttle:m.shuttle,score:m.score}),before,mode+id+' authority');
      assert.equal(R.nativeMotion.action(p,m),null,id+' completed');
    }
  } finally {h.app.destroy();}
});

test('native player interpolation survives real hit boundaries while the shuttle uses the new trajectory',()=>{
  const h=loadGame();try {
    for(const mode of ['2d','3d']) {
      const {m,p,R}=arena(h,'lingfeng','fengkou',mode);p.x=-3;p.z=.1;p.motion={speed:2,accel:.2};R.capture(m);
      const before=R.previous.players[0].motion;p.x=-2.9;p.z=.2;p.motion.speed=4;m.time+=.01;m.hitCount++;
      m.shuttle.x=-2;m.shuttle.vx=9;const v=R.interpolate(m,.5);
      assert.equal(v.players[0].x,-2.95);assert.ok(Math.abs(v.players[0].z-.15)<1e-8);assert.equal(v.players[0].motion.speed,3);
      assert.equal(before.speed,2);assert.equal(v.shuttle,m.shuttle);assert.equal(p.x,-2.9);
      p.x=2;assert.equal(R.interpolate(m,.5).players[0],p,'teleports never slide through the court');
    }
  } finally {h.app.destroy();}
});

test('skill-to-stroke blending preserves exact racket contact, including the moving free hand',()=>{
  const h=loadGame();try {
    for(const mode of ['2d','3d'])for(const seat of [0,1])for(const style of ['clear','drive','net','smash','lift']) {
      const {a,m,p,R,Y}=arena(h,'lingfeng','fengkou',mode,seat);
      cast(a,m,'fengkou',seat);for(let i=0;i<6;i++)frame(R,m,.016);
      const old=R.nativeMotion.actors[seat].pose;
      p.swing={t:0,dur:.35,style,kind:'over'};frame(R,m,0);
      assert.ok(dist(old.W,R.nativeMotion.actors[seat].pose.W)<1e-8,'continuous stroke entry');
      p.swing.t=.11;p.swing.contact={t:.11,x:p.x+p.dir*.55,y:p.y+1.95,z:(p.z||0)+.1};frame(R,m,.016);
      const F=R.nativeMotion.actors[seat].pose,head=mode==='3d'?F.headR:Y.racketHead(F);
      assert.ok(dist(head,mode==='3d'?[p.swing.contact.x,p.swing.contact.y,p.swing.contact.z]:[.55,1.95])<1e-7,mode+seat+style+' exact contact');
    }
  } finally {h.app.destroy();}
});

test('3D running, braking, reversing and landing give the same rendered joints at 30, 60 and 120 Hz',()=>{
 const samples=[];
 for(const hz of [30,60,120]){
  const h=loadGame();try{
   const {m,p,R,Y}=arena(h,'lingfeng','fengkou','3d'),input=m.inputs[0],frames=[];
   p.x=-4;p.z=-1.6;
   for(let tick=0;tick<180;tick++){
    input.strafe=tick<62?.85:tick<122?-.7:0;input.move=tick<70?.38:0;
    if(tick===87)input.presses.push({btn:'jump'});
    R.capture(m);m.step(Y.C.DT);
    if((tick+1)%(120/hz)===0){
     frame(R,m,1/hz);
     if((tick+1)%12===0)frames.push(plain(R.nativeMotion.actors[0].pose));
    }
   }
   samples.push(frames);
  }finally{h.app.destroy();}
 }
 for(let i=0;i<samples[0].length;i++)for(const key of ['F1','F2','K1','K2','hd','W','W2']){
  for(const frames of samples.slice(1))assert.ok(dist(frames[i][key],samples[0][i][key])<.00001,'frame-dependent '+key);
 }
});

test('guest interpolates fast velocity changes, restores older gait, and snaps through a lane teleport',()=>{
 const {YY:Y}=require('../server/rooms'),h=loadGame();try{
  for(const legacy of [false,true]){
   const m=new Y.Match3D(),v=new h.YY.GuestView(),p=m.players[0];m.phase='rally';
   const snap=(t,x,z,vx,vz,phase)=>{
    m.time=t;Object.assign(p,{x,z,vx,vz,runPhase:phase});
    Object.assign(p.motion,{speed:vx,lateral:vz,bank:0,accel:0});
    const frame=Y.snapshot(m,[],t);if(legacy)delete frame.d3.gait;v.push(frame,t);
    assert.equal(frame.p[0][7],phase);
   };
   snap(1,-3,0,2,4,2);snap(1.04,-2.92,.08,0,0,2.8);
   v.clockOff=0;v.update(1.02+v.delay);
   const q=v.players[0];
   assert.ok(Math.abs(q.vx-1)<1e-8 && Math.abs(q.vz-2)<1e-8);
   assert.ok(Math.abs(q.motion.speed-1)<1e-8 && Math.abs(q.motion.lateral-2)<1e-8);
   const phase=legacy?h.YY.courtStepPhase(.08,.08,.04,1)/2:2.4;
   assert.ok(Math.abs(q.runPhase-phase)<1e-8);
   snap(1.08,-2.92,2.6,0,0,3);v.update(1.06+v.delay);assert.equal(q.z,.08);
  }
 }finally{h.app.destroy();}
});

test('native casts are stable at 30/60/120 fps, including pause, low quality and recasts',()=>{
  const h=loadGame();try {
    const poses=[];
    for(const fps of [30,60,120]) {
      const {a,m,R}=arena(h);R.time=0;R.quality=0;cast(a,m,'fengkou');
      for(let i=0;i<fps/5;i++)frame(R,m,1/fps);
      poses.push(plain(R.nativeMotion.actors[0].pose));
      const before=plain(R.nativeMotion.actors[0].pose),time=R.time;
      for(let i=0;i<20;i++)frame(R,m,0);
      assert.equal(R.time,time);assert.deepEqual(plain(R.nativeMotion.actors[0].pose),before);
      a.handleEvent({type:'skillMotion',id:'fengkou',p:0,stage:'recast'},m);frame(R,m,0);
      assert.ok(dist(before.W,R.nativeMotion.actors[0].pose.W)<1e-8,'recast has no pop');
      frame(R,m,.04);assert.equal(R.nativeMotion.casts[0].stage,'recast');
      a.handleEvent({type:'point',winner:0,loser:1,rally:2},m);assert.equal(R.nativeMotion.casts.length,0);
      R.clearFx();assert.equal(R.nativeMotion.actors.length,0);assert.equal(R.previous,null);
    }
    for(const F of poses)for(const key of ['W','E','W2','F1','F2','hd'])assert.ok(dist(F[key],poses[0][key])<1e-8,key+' independent of refresh rate');
  } finally {h.app.destroy();}
});

test('an articulated native dive still meets the exact shuttle point for both seats and mirrored cameras',()=>{
  const h=loadGame();try {
    for(const seat of [0,1])for(const mirror of [false,true]) {
      const {a,m,p,R,Y}=arena(h,'lingfeng','yuyue','2d',seat);R.mirror=mirror;
      cast(a,m,'yuyue',seat);p.buff.dive=.25;p.cnt.diveW=p.dir;
      p.swing={t:.11,dur:.3,style:'block',kind:'under',contact:{t:.11,x:p.x+p.dir*.7,y:.42}};
      frame(R,m,.016);
      const F=R.nativeMotion.actors[seat]?.pose;assert.ok(F,'dive receives native choreography');
      const pt=Y.racketHead(F),contact=[p.x+p.dir*pt[0],p.y+pt[1]];
      assert.ok(dist(contact,[p.swing.contact.x,p.swing.contact.y])<1e-7,seat+' mirrored '+mirror+' dive contact');
    }
  } finally {h.app.destroy();}
});

test('hidden opponent casts never produce native tells and footsteps/trails remain bounded',()=>{
  const h=loadGame();try {
    const {a,m,R}=arena(h,'tianchu','jingxiang','2d',1);a.mode='ai';
    cast(a,m,'jingxiang',1);assert.equal(R.nativeMotion.casts[1],undefined);
    for(let i=0;i<100;i++)a.handleEvent({type:'step',p:0},m);
    assert.equal(R.nativeMotion.feet.length,16);frame(R,m,.3);frame(R,m,0);assert.equal(R.nativeMotion.feet.length,0);
    a.handleEvent({type:'skillFail',p:0,id:'fengkou'},m);assert.equal(R.nativeMotion.casts[0],undefined);
  } finally {h.app.destroy();}
});

test('all passive procs use the owner’s skill mark and ease back into the live pose on both courts',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {YY:Y}=h;
  for(const mode of ['2d','3d'])for(const c of Y.CHARS){
    const {a,m,p,R}=arena(h,c.id,c.acts[0],mode);
    frame(R,m,0);a.handleEvent({type:'skillProc',p:0,id:c.passive},m);frame(R,m,.1);
    assert.equal(R.nativeMotion.action(p,m).id,c.passive);
    for(const key of ['hd','F1','W','E2'])assert.ok(R.nativeMotion.actors[0].pose[key].every(Number.isFinite));
    assert.ok(Y.SkillIcons.paths[c.passive]);frame(R,m,.35);assert.ok(!R.nativeMotion.action(p,m)?.passive);
  }
});

test('native skill contacts use the real court position and retain bounded fragments on low graphics',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  for(const mode of ['2d','3d']){
    const {a,m,p,R}=arena(h,'linyu','jiaoyan',mode);R.quality=0;
    const event={type:'hit',p:0,shot:'clear',skill:'jiaoyan',device:true,x:p.x+.3,y:1.35,z:-1.6,vx:8,vy:3,vz:-2,speed:9,q:.85};
    a.handleEvent(event,m);const marks=R.parts.filter(q=>q.type==='skillMaterial');
    assert.equal(marks.length,3);assert.ok(marks.every(q=>q.form==='fold'&&q.x===event.x&&q.z===event.z&&q.y===event.y));
    const before=plain(marks);R.drawParts(R.ctx,0);assert.deepEqual(plain(marks),before);
    for(let i=0;i<30;i++)R.drawParts(R.ctx,1/60);assert.ok(!R.parts.some(q=>q.type==='skillMaterial'));
  }
});
