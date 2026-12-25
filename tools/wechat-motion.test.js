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
  const m=new Y.Match({skills:kits,looks}),p=m.players[seat];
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

test('all skills render through anticipation, release and recovery for both seats without mutating authority',()=>{
  const h=loadGame();try {
    for(const mode of ['2d'])for(const seat of [0,1])for(const c of h.YY.CHARS)for(const id of c.acts) {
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
    for(const mode of ['2d']) {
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
    for(const mode of ['2d'])for(const seat of [0,1])for(const style of ['clear','drive','net','smash','lift']) {
      const {a,m,p,R,Y}=arena(h,'lingfeng','fengkou',mode,seat);
      cast(a,m,'fengkou',seat);for(let i=0;i<6;i++)frame(R,m,.016);
      const old=R.nativeMotion.actors[seat].pose;
      p.swing={t:0,dur:.35,style,kind:'over'};frame(R,m,0);
      assert.ok(dist(old.W,R.nativeMotion.actors[seat].pose.W)<1e-8,'continuous stroke entry');
      p.swing.t=.11;p.swing.contact={t:.11,x:p.x+p.dir*.55,y:p.y+1.95,z:(p.z||0)+.1};frame(R,m,.016);
      const F=R.nativeMotion.actors[seat].pose,head=Y.racketHead(F);
      assert.ok(dist(head,[.55,1.95])<1e-7,mode+seat+style+' exact contact');
    }
  } finally {h.app.destroy();}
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

test('all passive procs use the owner’s skill mark and ease back into the live pose on the side court',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {YY:Y}=h;
  for(const mode of ['2d'])for(const c of Y.CHARS){
    const {a,m,p,R}=arena(h,c.id,c.acts[0],mode);
    frame(R,m,0);a.handleEvent({type:'skillProc',p:0,id:c.passive},m);frame(R,m,.1);
    assert.equal(R.nativeMotion.action(p,m).id,c.passive);
    for(const key of ['hd','F1','W','E2'])assert.ok(R.nativeMotion.actors[0].pose[key].every(Number.isFinite));
    assert.ok(Y.SkillIcons.paths[c.passive]);frame(R,m,.35);assert.ok(!R.nativeMotion.action(p,m)?.passive);
  }
});

test('native skill contacts use the real court position and retain bounded fragments on low graphics',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  for(const mode of ['2d']){
    const {a,m,p,R}=arena(h,'linyu','jiaoyan',mode);R.quality=0;
    const event={type:'hit',p:0,shot:'clear',skill:'jiaoyan',device:true,x:p.x+.3,y:1.35,z:-1.6,vx:8,vy:3,vz:-2,speed:9,q:.85};
    a.handleEvent(event,m);const marks=R.parts.filter(q=>q.type==='skillMaterial');
    assert.equal(marks.length,3);assert.ok(marks.every(q=>q.form==='fold'&&q.x===event.x&&q.z===event.z&&q.y===event.y));
    const before=plain(marks);R.drawParts(R.ctx,0);assert.deepEqual(plain(marks),before);
    for(let i=0;i<30;i++)R.drawParts(R.ctx,1/60);assert.ok(!R.parts.some(q=>q.type==='skillMaterial'));
  }
});

test('2D shuttle ribbons reset on returns, stop during pause and span comparable flight times at 30 and 60 Hz',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  const lengths=[];
  for(const fps of [30,60]){
    const {m,R}=arena(h);
    const s=m.shuttle;Object.assign(s,{x:-5,y:2,live:true,shot:'smash',lastHitter:0,speed:19});
    for(let i=0;i<fps/2;i++){
      s.x+=19/fps;frame(R,m,1/fps);
    }
    lengths.push(R.trail.at(-1).x-R.trail[0].x);
    assert.ok(lengths.at(-1)>1.8&&lengths.at(-1)<3.15);
    const before=plain(R.trail);frame(R,m,0);assert.deepEqual(plain(R.trail),before);
    m.hitCount++;s.lastHitter=1;frame(R,m,1/fps);assert.equal(R.trail.length,1);
    s.hide=true;frame(R,m,1/fps);assert.equal(R.trail.length,0);
  }
  assert.ok(Math.abs(lengths[0]-lengths[1])<.65);
});
