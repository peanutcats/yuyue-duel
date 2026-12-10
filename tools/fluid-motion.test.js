'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{loadGame}=require('./wechat-test-harness');
const dist=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const diff=(a,b)=>a.map((v,i)=>v-b[i]);
const joints=['H1','H2','S1','S2','K1','K2','F1','F2','E','W','E2','W2','hd','headR'];

test('3D cadence follows court distance and the supporting foot stays planted through sustained travel',()=>{
 const h=loadGame();try{
  const Y=h.YY,dt=Y.C.DT;
  for(const seat of [0,1])for(const [move,strafe] of [[0,1],[0,.12],[0,.24],[1,0],[-1,0],[.65,.65]]){
   const m=new Y.Match3D(),p=m.players[seat];m.phase='rally';
   p.x=p.side*(move>0?6.8:1);p.z=-2.6;
   Object.assign(m.inputs[seat],{move,strafe});
   let old,phase,slide=0,support=0,minHip=Infinity,maxHip=-Infinity;
   for(let i=0;i<100;i++){
    m.step(dt);const f=Y.courtPose3D(p,m,m.time);
    if(i===30)phase=p.runPhase;
    if(i>30){
     const hip=(f.H1[1]+f.H2[1])/2;
     minHip=Math.min(minHip,hip);maxHip=Math.max(maxHip,hip);
     for(const key of ['F1','F2'])if(old[key][1]<.002&&f[key][1]<.002){
      support+=dt;slide+=dist(old[key],f[key]);
     }
    }
    old=f;
   }
   const cadence=(p.runPhase-phase)/(69*dt*Math.PI);
   assert.ok(cadence>2&&cadence<5.4, 'footfalls per second '+cadence);
   assert.ok(support>.25&&slide/support<.15,'support foot speed '+slide/support);
   assert.ok(maxHip-minHip>.015 && maxHip-minHip<.09);
  }
  const m=new Y.Match3D(),p=m.players[0];m.phase='rally';p.z=Y.COURT3D.moveLimit;
  m.inputs[0].strafe=1;const phase=p.runPhase;
  for(let i=0;i<120;i++)m.step(dt);
  assert.equal(p.runPhase,phase);assert.ok(!m.events.some(e=>e.type==='step'));
 }finally{h.app.destroy();}
});

test('a buffered 3D return raises the racket immediately and eases the elbow into preparation',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D(),p=m.players[0];m.phase='rally';
  Object.assign(m.shuttle,{live:true,held:false,lastHitter:1});
  const pose=()=>Y.courtPose3D(p,m,0),ready=pose();
  m.handlePress(p,{btn:'clear'});assert.ok(p.shotQueue3D);
  let old=ready;
  for(let i=0;i<=10;i++){
   m.time=i/120;const f=pose();
   for(const key of ['headR','W','E']){
    assert.ok(dist(f[key],old[key])<.06,key+' jumps at start of preparation');
    if(!i)assert.ok(dist(f[key],ready[key])<1e-8);
   }
   old=f;
  }
  assert.ok(dist(old.headR,ready.headR)>.10);
 }finally{h.app.destroy();}
});

test('3D dives load, land and stand up continuously while a diving racket can still meet the cork',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D(),p=m.players[0];p.cnt.diveW=-1;
  const pose=()=>Y.courtPose3D(p,m,0),rest=pose();
  let old=rest;
  for(let tick=0;tick<140;tick++){
   const elapsed=tick/120;
   p.buff.dive=Math.max(0,.42-elapsed);
   p.buff.prone=elapsed<.42?0:Math.max(0,1.10-elapsed);
   const f=pose();
   for(const key of joints)assert.ok(dist(old[key],f[key])<.19,key+' pops during dive at '+elapsed);
   if(tick===32)assert.ok(f.hd[1]<rest.hd[1]*.5);
   old=f;
  }
  assert.ok(dist(old.hd,rest.hd)<1e-8);
  p.buff.dive=.24;
  p.swing={btn:'drop',style:'block',t:.11,dur:.3,contact:{x:p.x+.48,y:.68,z:p.z+.16,t:.11}};
  assert.ok(dist(pose().headR,[p.x+.48,.68,p.z+.16])<1e-8);
 }finally{h.app.destroy();}
});

test('both 3D players keep hip, knee and ankle in the correct leg lane through every movement direction',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D();m.shuttle.live=false;
  for(const p of m.players)for(const yaw of[0,.3,1.2,2.5,3.8,5.1])for(const style of[null,...Y.SWING_STYLES]){
   Object.assign(p,{x:p.side*3,z:0,onGround:true,vx:Math.cos(yaw)*4.8,vz:Math.sin(yaw)*4.8});
   for(let i=0;i<48;i++){
    p.runPhase=i/48*Math.PI*2;p.swing=style?{t:i/48*.44,dur:.44,style,kind:'over',btn:'clear'}:null;
    const F=Y.courtPose3D(p,m,i/120);
    for(const key of joints)assert.ok(F[key].every(Number.isFinite),key);
    const lane=dot(diff(F.F1,F.F2),F.stanceAcross),hip=dot(diff(F.H1,F.H2),F.stanceAcross),knee=dot(diff(F.K1,F.K2),F.stanceAcross);
    assert.ok(lane>=.299,`feet crossed for side ${p.side}, ${style}: ${lane}`);
    assert.ok(hip>.25,`hips reversed for side ${p.side}`);
    assert.ok(knee>.13,`knees crossed for side ${p.side}, ${style}: ${knee}`);
   }
  }
 }finally{h.app.destroy();}
});
test('near and far character rigs are rotational mirrors, including backhand strokes and jump scissors',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D();m.shuttle.live=false;
  for(const airborne of[false,true])for(const style of Y.SWING_STYLES)for(const t of[0,.04,.075,.11,.18,.29,.44]){
   const poses=m.players.map(p=>{
    Object.assign(p,{x:p.side*3,z:p.side*.4,y:airborne?.5:0,vy:0,onGround:!airborne,vx:p.dir*2.1,vz:p.dir*1.4,runPhase:1.3,idx:0});
    p.swing={t,dur:.44,style,kind:'over',contact:{x:p.x+p.dir*.55,y:p.y+2.1,z:p.z-p.dir*.4,t:.11}};
    return Y.courtPose3D(p,m,1);
   });
   for(const k of joints){assert.ok(Math.abs(poses[0][k][0]+poses[1][k][0])<1e-8,k+' x');assert.ok(Math.abs(poses[0][k][2]+poses[1][k][2])<1e-8,k+' z');assert.ok(Math.abs(poses[0][k][1]-poses[1][k][1])<1e-8,k+' y');}
  }
 }finally{h.app.destroy();}
});
test('all stroke families blend into and out of the 3D ready stance without popping a joint',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D();m.shuttle.live=false;
  for(const p of m.players)for(const airborne of[false,true])for(const moving of[false,true])for(const style of Y.SWING_STYLES){
   Object.assign(p,{onGround:!airborne,y:airborne?.5:0,vy:0,vx:moving?2.8:0,vz:moving?-1.5:0,runPhase:.4,motion:{air:.2,speed:0,land:0,split:0}});
   p.swing=null;const ready=Y.courtPose3D(p,m,1);
   for(const t of[0,.44]){
    p.swing={t,dur:.44,style,kind:'over',btn:'clear'};const F=Y.courtPose3D(p,m,1);
    for(const key of joints)assert.ok(dist(F[key],ready[key])<1e-7,`${p.side} ${style} ${t} ${key}: ${dist(F[key],ready[key])}`);
   }
  }
 }finally{h.app.destroy();}
});
test('3D racket, wrist and elbow articulate independently while exact impact and arm lengths remain valid',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D();m.shuttle.live=false;
  for(const p of m.players)for(const style of Y.SWING_STYLES){
   Object.assign(p,{x:p.side*3,z:0,vx:0,vz:0,onGround:true});
   const target=[p.x+p.dir*.53,style==='lift'?.95:1.95,-p.dir*.25];
   p.swing={t:0,dur:.44,style,kind:'over',contact:{x:target[0],y:target[1],z:target[2],t:.11}};
   let prev,max=0,bend=0;
   for(let i=0;i<=220;i++){
    p.swing.t=i*.002;const F=Y.courtPose3D(p,m,1);if(prev)for(const key of joints)max=Math.max(max,dist(F[key],prev[key]));prev=F;
    assert.ok(Math.abs(dist(F.S1,F.E)-.31*F.armStretch)<.001);assert.ok(Math.abs(dist(F.E,F.W)-.29*F.armStretch)<.001);
    const fore=diff(F.W,F.E),racket=diff(F.headR,F.W);bend=Math.max(bend,Math.acos(Math.max(-1,Math.min(1,dot(fore,racket)/(Math.hypot(...fore)*Math.hypot(...racket))))));
   }
   assert.ok(max<.14,`${style} joint snapped ${max}`);assert.ok(bend>.65,`${style} arm and racket move like one rod`);
   p.swing.t=.11;const F=Y.courtPose3D(p,m,1);assert.ok(dist(F.headR,target)<1e-8);
   p.swing.t=.14;assert.ok(dist(Y.courtPose3D(p,m,1).headR,target)>.01);
   if(['clear','smash'].includes(style)){
    p.swing.t=.11*.57;const loaded=Y.courtPose3D(p,m,1);
    assert.ok(loaded.W[1]>loaded.headR[1]+.015,`${style} did not drop the racket behind the raised wrist`);
   }
  }
 }finally{h.app.destroy();}
});
test('early and late real contacts keep exact timing and continuous racket velocity through impact',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D();m.shuttle.live=false;
  for(const p of m.players)for(const style of['clear','drop','drive','lift','smash'])for(const at of[.04,.07,.11,.18,.275]){
   p.swing={t:at,dur:.3,style,kind:'over',contact:{x:p.x+p.dir*.55,y:style==='lift'?.9:2.12,z:p.z+p.dir*.2,t:at}};
   const F=Y.courtPose3D(p,m,1),target=[p.swing.contact.x,p.swing.contact.y,p.swing.contact.z];assert.ok(dist(F.headR,target)<1e-8,`${style} contact was re-timed`);
   const eps=.00001;p.swing.t=at-eps;const before=Y.courtPose3D(p,m,1).headR;p.swing.t=at+eps;const after=Y.courtPose3D(p,m,1).headR;
   const left=diff(F.headR,before).map(n=>n/eps),right=diff(after,F.headR).map(n=>n/eps);assert.ok(dist(left,right)<.3,`${style} impact trajectory has a corner`);
  }
 }finally{h.app.destroy();}
});
test('2D moving contact correction remains exact when a jump stroke becomes a drive or a net shot',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match();
  for(const p of m.players)for(const [from,style]of[['smash','drive'],['clear','lift'],['drop','net'],['smash','smash']]){
   p.swing={t:.18,dur:style==='smash'?.44:.3,fromDur:.3,fromStyle:from,style,kind:'over',contact:{x:p.x+p.dir*.56,y:1.95,t:.18}};
   const F=Y.charPose(p,1),head=Y.racketHead(F);assert.ok(dist(head,[.56,1.95])<1e-8,`${from} to ${style} lost contact`);
   p.swing.t=.2;assert.ok(dist(Y.racketHead(Y.charPose(p,1)),head)>.005,'racket remained pinned after changing stroke');
  }
 }finally{h.app.destroy();}
});
