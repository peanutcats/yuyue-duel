'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('the full roster has personal footwork and a bent, lowered guard on both courts',t=>{
  const {YY:Y,app}=loadGame();t.after(()=>app.destroy());
  const m=new Y.Match3D(),p=m.players[0];m.shuttle.live=false;
  for(const {id} of Y.CHARS){
    const look=Y.lookOf(id),identity=Y.CharacterArt.motionFor(p,look);
    assert.ok(identity.idle?.posture,id);
    const side=Y.charPose(p,.7,{identity}),court=Y.courtPose3D(p,m,.7,{look,art:Y.CharacterArt.profile(look)});
    for(const f of [side,court]){
      const shoulder=f.S||f.S1;
      assert.ok(f.E[1]<shoulder[1]-.075,id+' relaxed shoulder');
      assert.ok(f.W[1]>f.E[1],id+' racket carried above elbow');
      assert.ok(distance(shoulder,f.W)<.57,id+' room for extension');
    }
  }
});

test('known returns approach and leave impact continuously on either half, including close blocks',t=>{
  const {YY:Y,app}=loadGame();t.after(()=>app.destroy());
  const m=new Y.Match();
  for(const {id} of Y.CHARS)for(const p of m.players)for(const style of Y.SWING_STYLES){
    const look=Y.lookOf(id),identity=Y.CharacterArt.motionFor(p,look);
    const family=Y.MOTION_CLIPS[style].family;
    const at=p.idx?.085:.126;
    const x=family==='over'?.65:.54,y=family==='over'?2.18:family==='side'?1.49:.95;
    p.swing={style,t:at,dur:.36,contact:{t:at,x:p.x+p.dir*x,y}};
    const frames=[-.00001,0,.00001].map(delta=>{
      p.swing.t=at+delta;
      const pose=Y.charPose(p,.65,{identity});
      assert.ok(Math.abs(distance(pose.S,pose.E)-.29)<.00001,id+' '+style);
      assert.ok(Math.abs(distance(pose.E,pose.W)-.27)<.00001,id+' '+style);
      return id==='pupil'?Y.pupilPose(pose,p,false):pose;
    });
    const hit=Y.racketHead(frames[1]);
    assert.ok(distance(hit,[x,y])<1e-7,id+' '+style+' hits the cork');
    for(const f of [frames[0],frames[2]]){
      assert.ok(distance(hit,Y.racketHead(f))<.002,id+' '+style+' racket continuity');
      assert.ok(distance(frames[1].E,f.E)<.001,id+' '+style+' elbow continuity');
    }
  }
});

test('child proportions preserve the grip and never rescale a shared pose in place',t=>{
  const {YY:Y,app}=loadGame();t.after(()=>app.destroy());
  const m=new Y.Match3D(),p=m.players[0],look=Y.lookOf('pupil');
  const opt={look,art:Y.CharacterArt.profile(look)};
  m.shuttle.live=false;
  const fit=()=>{
    const full=Y.courtPose3D(p,m,.7,opt),before=JSON.stringify(full);
    const small=Y.pupilPose(full,p,false,true);
    assert.equal(JSON.stringify(full),before);
    assert.ok(small.N[1]<full.N[1]);
    assert.ok(Math.abs(distance(small.W,small.headR)-distance(full.W,full.headR))<1e-8);
    return small;
  };
  const ready=fit(),contact={x:p.x+.67,y:2.08,z:p.z+.27,t:.11};
  for(const time of [0,.11,.36]){
    p.swing={style:'clear',dur:.36,t:time,contact};
    const f=fit();
    if(time===contact.t)assert.ok(distance(f.headR,[contact.x,contact.y,contact.z])<1e-7);
    else for(const key of ['headR','W','E'])assert.ok(distance(f[key],ready[key])<1e-7,key);
  }
});

test('3D service begins with a low racket and finishes back in the guard',t=>{
  const {YY:Y,app}=loadGame();t.after(()=>app.destroy());
  const m=new Y.Match3D();m.shuttle.live=false;
  for(const p of m.players){
    const ready=Y.courtPose3D(p,m,.4),set=Y.courtPose3D(p,m,.4,{serveReady:true});
    assert.ok(set.headR[1]<set.W[1]);
    for(const time of [0,.34]){
      p.swing={style:'sserve',serve:true,dur:.34,t:time};
      const f=Y.courtPose3D(p,m,.4);
      for(const key of ['headR','W','E','W2'])assert.ok(distance(f[key],(time?ready:set)[key])<1e-7,key);
    }
  }
});
