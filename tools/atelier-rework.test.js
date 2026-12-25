'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const {step,domain}=Y.ranranRules;
function arena(space=false,side=0,id='ranran',acts=['tangqiu','jiewang']){
 const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet(id,acts);
 const m=new(space?Y.Match3D:Y.Match)({skills:kits});m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
 for(const p of m.players){p.x=p.side*3;p.z=0;p.energy=100;p.stamina=100;p.vx=p.vz=0;}
 return{m,p:m.players[side],o:m.players[1-side]};
}
function cast(m,p,id,aim){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function incoming(m,p,extra={}){Object.assign(m.shuttle,{live:true,held:false,netHit:false,ctl:null,lastHitter:1-p.idx,crossedNet:true,x:p.x+p.dir*1.2,y:2,z:p.z||0,vx:-p.dir*4,vy:-.3,vz:0,selfToss:-1,path:[],...extra});m.rePred();}
function flight(m){return m.courtMode==='3d'?Y.simulate3D(m.shuttle,m.physEnv(),false):Y.simulate(m.shuttle.x,m.shuttle.y,m.shuttle.vx,m.shuttle.vy,6,false,false,m.physEnv());}
for(const space of[false,true])for(const side of[0,1]){
 const label=`${space?'3D':'2D'} side ${side}`;
 test(label+' flower step is immediate, bounded, costs once and gives one free return step without spending bows',()=>{
  const{m,p,o}=arena(space,side),x=p.x; m.inputs[side].move=1;
  assert.ok(cast(m,p,'tangqiu'));assert.equal(p.energy,100-Y.SKILLS.tangqiu.cost);
  for(let i=0;i<37;i++)m.step(Y.C.DT);
  assert.ok(Math.abs((p.x-x)*p.dir-step.length)<.18);assert.ok(p.onGround);incoming(m,p,{x:p.x+p.dir*.5});assert.equal(m.skHitQ(p,.2,{}),.92);m.shuttle.live=false;
  m.inputs[side].move=-1;const other=m.addEnt('bow',o.idx,0,Y.C.NET_H,99);
  assert.equal(Y.skillRecastReady(m,p,'tangqiu'),true,'second step is free without a bow');
  m.addEnt('bow',p.idx,0,Y.C.NET_H,99);const energy=p.energy,x1=p.x;
  assert.ok(Y.skillRecastReady(m,p,'tangqiu'));assert.ok(cast(m,p,'tangqiu'));assert.equal(p.energy,energy);assert.ok(m.ents.includes(other));
  for(let i=0;i<37;i++)m.step(Y.C.DT);
  assert.ok((x1-p.x)*p.dir>1.65);assert.equal(m.entsOf('bow',p.idx).length,1);assert.equal(Y.skillRecastReady(m,p,'tangqiu'),false);
  incoming(m,p);m.afterHit(p,{type:'drop'},.8,{});incoming(m,p);assert.ok(m.skHitQ(p,.2,{})<.84,'one enhanced personal stroke only');
  m.shuttle.lastHitter=p.idx;m.scorePoint(o.x);assert.ok(!p.cnt.ribbon?.dash);assert.ok(!p.buff.silkReady);
 });
 test(label+' butterfly domain accepts optional bow reinforcement, free mode switch, and legal fixed short/deep exits',()=>{
  for(const deep of[false,true]){
   const{m,p}=arena(space,side);p.x=p.side*1.3;
   const energy=100-Y.SKILLS.jiewang.cost;
   m.addEnt('bow',side,0,Y.C.NET_H,99);assert.ok(cast(m,p,'jiewang'));assert.equal(p.energy,energy);assert.equal(m.entsOf('bow',side).length,0);
   if(deep){assert.ok(cast(m,p,'jiewang'));assert.equal(p.energy,energy);}
   incoming(m,p,{x:p.side*.4,y:2.1,vx:p.dir*6,vy:.6,z:.7});
   const shot={type:'drop',vx:p.dir*6,vy:.6,vz:0};m.afterHit(p,shot,.9,{});assert.equal(p.buff.silkReady,domain.duration);assert.equal(m.shuttle.silkShot.deep,deep);
   const before={...m.shuttle};m.inputs[side].strafe=-1;Object.assign(m.shuttle,{x:p.dir*.02,crossedNet:true});m.skShuttle(before,null);
   assert.equal(m.shuttle.silkShot,null);const f=flight(m);assert.ok(!f.netHit);assert.ok(f.landX*p.dir>.3&&f.landX*p.dir<Y.C.HALF);
   assert.ok(deep?f.landX*p.dir>5:f.landX*p.dir<1.6,JSON.stringify(f));if(space)assert.ok(Math.abs(f.landZ-.7)<.12,'flight keeps the lane selected at actual contact');
   const velocity=[m.shuttle.vx,m.shuttle.vy,m.shuttle.vz];m.skShuttle(before,null);assert.deepEqual([m.shuttle.vx,m.shuttle.vy,m.shuttle.vz],velocity,'one transformation only');
  }
 });
 if(space)test(label+' flywheel offers a timed remote shot or a continuous hand return, with one recall refund',()=>{
  for(const sling of[false,true]){
   const{m,p}=arena(space,side,'dingding',['youyou','shensuo']);incoming(m,p);assert.ok(cast(m,p,'youyou',{x:.6,y:.3}));const e=m.entOf('yoyo',side);
   Object.assign(e,{x:p.x+p.dir*1.2,y:2,z:space?1.1:0,ph:1});incoming(m,p,{x:e.x,y:e.y,z:e.z});m.skStep(Y.C.DT);assert.equal(m.shuttle.ctl?.k,'yoyo');assert.equal(e.ph,3);
   for(let i=0;i<24;i++)m.step(Y.C.DT);assert.equal(e.ph,3,'visible clutch hold');
   if(sling){assert.ok(cast(m,p,'youyou'));assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.lastHitter,side);assert.equal(m.shuttle.selfToss,-1);assert.ok(m.events.some(e=>e.label==='咔嗒！精准合齿'));assert.ok(!flight(m).netHit);const energy=p.energy;assert.ok(cast(m,p,'youyou'));assert.ok(!m.entOf('yoyo',side));assert.equal(p.energy,energy+6);}
   else{let prev=m.shuttle.z;for(let i=0;i<180&&m.shuttle.ctl;i++){m.step(Y.C.DT);if(space)assert.ok(Math.abs(m.shuttle.z-prev)<.13,'no lane teleport');prev=m.shuttle.z;}
    assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.selfToss,side);assert.equal(m.shuttle.tossSkill,'youyou');assert.ok(p.side*m.shuttle.x>.2);if(space)assert.ok(Math.abs(m.shuttle.z-p.z)<.2);
   }
  }
 });
 test(label+' ribbon catches only legal incoming balls and short/deep exits stay playable',()=>{
  for(const deep of[false,true]){
   const{m,p}=arena(space,side,'ranran',['hongxian','tangqiu']);incoming(m,p,{z:space?1.1:0});assert.ok(cast(m,p,'hongxian'));
   for(let i=0;i<35&&!m.shuttle.ctl;i++)m.step(Y.C.DT);assert.equal(m.shuttle.ctl?.k,'tether');
   for(let i=0;i<20;i++)m.step(Y.C.DT);m.inputs[side].move=deep?1:0;
   assert.ok(cast(m,p,'hongxian',deep?{x:.7,y:0}:{x:-.7,y:0}));assert.equal(m.shuttle.ctl,null);const f=flight(m);assert.ok(!f.netHit&&f.landX*p.dir>0&&f.landX*p.dir<Y.C.HALF);
   assert.ok(deep?f.landX*p.dir>5:f.landX*p.dir<1.65);
  }
  const{m,p}=arena(space,side,'ranran',['hongxian','tangqiu']);incoming(m,p,{crossedNet:false});cast(m,p,'hongxian');m.skStep(.12);assert.equal(m.shuttle.ctl,null);
 });
}
test('spatial flower step normalizes diagonals and ribbon cannot catch a different lane',()=>{
 const{m,p}=arena(true);m.inputs[0].move=1;m.inputs[0].strafe=1;cast(m,p,'tangqiu');const d=p.cnt.ribbon.dash;assert.ok(Math.abs(Math.hypot(d.to-d.x,d.toZ-d.z)-step.length)<1e-8);
 const a=arena(true,0,'ranran',['hongxian','tangqiu']);incoming(a.m,a.p,{z:2.3});a.m.inputs[0].move=1;cast(a.m,a.p,'hongxian');a.m.skStep(.15);assert.equal(a.m.shuttle.ctl,null);assert.ok(a.m.entOf('ribbon',0).x<0);
});
test('a queued 3D flower step preserves the release direction and starts free after landing',()=>{
 const{m,p}=arena(true);const move=m.inputs[0];move.move=.8;move.strafe=.45;
 assert.ok(m.useSkill(p,0));const energy=p.energy;
 for(let i=0;i<9;i++)m.step(Y.C.DT);
 move.move=-.5;move.strafe=-.8;
 assert.ok(m.useSkill(p,0));assert.ok(p.cnt.skillBuffer);assert.equal(p.cnt.ribbon.second,false);
 move.move=0;move.strafe=.55;
 for(let i=0;i<50&&!p.cnt.ribbon.second;i++)m.step(Y.C.DT);
 const dash=p.cnt.ribbon.dash;
 assert.ok(p.cnt.ribbon.second&&dash);assert.ok(dash.dx*p.dir<0&&dash.dz<0);
 assert.equal(move.strafe,.55);assert.equal(p.energy,energy);assert.equal(p.cnt.skillBuffer,null);
});
test('3D ribbon predicts a fast diagonal arrival across the net',()=>{
 for(const side of [0,1]){
  const{m,p}=arena(true,side,'ranran',['hongxian','jiewang']);p.x=p.side*3.25;p.z=p.dir*.25;
  incoming(m,p,{x:p.dir*.8,y:2,z:0,vx:p.side*13,vy:-1,vz:-p.dir*12,crossedNet:false});
  assert.ok(m.useSkill(p,0));assert.equal(p.energy,100-Y.SKILLS.hongxian.cost);
  assert.ok(m.entOf('ribbon',side).ray3D.z*p.dir<-.25);
  for(let i=0;i<28&&!m.shuttle.ctl;i++)m.step(Y.C.DT);
  assert.equal(m.shuttle.ctl?.k,'tether');assert.ok(m.shuttle.crossedNet);
 }
});
test('new telegraphs and recast state survive snapshots, and match-point cleanup removes all transient charge',()=>{
 const{m,p}=arena(true);m.addEnt('bow',0,0,Y.C.NET_H,99);cast(m,p,'jiewang');p.cnt.ribbon.deep=true;
 m.shuttle.silkShot={o:0,deep:true,z:1};const pack=Y.skPack(m),view={players:[{},{}],shuttle:{}};Y.skUnpack(view,pack,pack,1);
 assert.deepEqual(view.shuttle.silkShot,m.shuttle.silkShot);assert.equal(view.players[0].cnt.ribbon.deep,true);assert.equal(view.players[0].buff.silkReady,domain.duration);
 assert.notEqual(view.players[0].cnt.ribbon,p.cnt.ribbon);Y.skUnpack(view,null,null,0);assert.equal(view.shuttle.silkShot,null);assert.equal(view.players[0].cnt.ribbon,undefined);
});
test('every character has distinct bounded illustration acting and the new effects do not mutate authority',()=>{
 const h=loadGame();try{const Y=h.YY,m=new Y.Match3D(),r=h.app.R,v=new Y.CourtView3D(r),g=r.ctx;const poses=new Set(),faces=new Set();
  for(const c of Y.CHARS){const look=Y.lookOf(c.id),p=m.players[0],base=Y.charPose(p,1),F=Y.CharacterArt.displayPose(p,1,look,base);poses.add(JSON.stringify([F.W,F.W2,F.Rk]));faces.add(JSON.stringify(Y.CharacterArt.acting(look)));Y.characterIllustration(look);Y.portrait(look,160);assert.ok(Math.hypot(F.W[0]-F.S[0],F.W[1]-F.S[1])<.56);}
  assert.equal(poses.size,Y.CHARS.length);assert.equal(faces.size,Y.CHARS.length);
  m.looks=[Y.lookOf('ranran'),Y.lookOf('dingding')];for(const k of ['atelier','ribbon','yoyo','bow'])for(const ph of[0,1,2,3]){const e={id:17,k,o:0,x:-2,y:1.6,z:.7,t:.5,age:.15,ph,sid:'tangqiu',charge:.6,to:-1,toZ:1.2};const before=JSON.stringify(m);v.device(g,e,m);assert.equal(JSON.stringify(m),before);}
 }finally{h.app.destroy();}
});

test('guest HUD supports rearmed bows and carried flywheels without simulation methods',()=>{
 const m={time:2,ents:[{k:'bow',o:0,t:9}],players:[],shuttle:{},halfOf:()=>Y.C.HALF},p={idx:0,side:-1,dir:1,x:-2,y:0,buff:{},cnt:{ribbon:{window:3,second:false}}};
 assert.equal(Y.skillRecastReady(m,p,'tangqiu'),true);assert.equal(Y.skillRecastText(m,p,'tangqiu'),'免费折返');assert.ok(Y.skillPreview(m,p,'tangqiu',Y.skillVector('tangqiu',0)));
 m.ents.push({k:'yoyo',o:0,ph:3});assert.equal(Y.skillRecastText(m,p,'youyou'),'张弦弹射');
});

test('authoritative room snapshots render both new kits on native guest views without Match helpers',()=>{
 const {Rooms}=require('../server/rooms');let now=10;
 const socket=()=>({readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw));},close(){this.readyState=3;}});
 const rooms=new Rooms({clock:()=>now}),a=socket(),b=socket();rooms.create(a,{courtMode:'3d',courtVersion:2,char:'ranran',kit:['tangqiu','jiewang']});const room=a.slot.room;rooms.join(b,{room:room.code,courtVersion:2,char:'dingding',kit:['youyou','shensuo']});room.players.forEach(p=>p.ready=true);room.phase='countdown';rooms.start(room);
 const m=room.match;m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;for(const p of m.players){p.energy=100;p.skillCd=0;p.x=p.side*3;p.z=0;}
 m.addEnt('bow',0,0,Y.C.NET_H,99);m.inputs[0].move=1;assert.ok(m.useSkill(m.players[0],0));for(let i=0;i<40;i++)m.step(Y.C.DT);m.players[0].skillCd=0;assert.ok(m.useSkill(m.players[0],1));
 const p=m.players[1];incoming(m,p,{x:p.x+p.dir,y:2,z:.5});assert.ok(m.useSkill(p,0));const e=m.entOf('yoyo',1);m.yoyoCatch(p,e);m.time+=.2;m.skControl(.01);
 const sn=JSON.parse(JSON.stringify(Y.snapshot(m,[],now)));
 for(const viewer of[0,1]){const h=loadGame();try{
  const A=h.app;A.startAI('normal');A.mode='online';A.playerIndex=viewer;A.onlineChars=['ranran','dingding'];A.onlineKit=viewer?['youyou','shensuo']:['tangqiu','jiewang'];A.onlineRules={courtMode:'3d',skills:true};A.net.features=['skills','skill-kit-v2','court3d-stick-v2'];A.view=new h.YY.GuestView();A.view.push(JSON.parse(JSON.stringify(sn)),now);A.view.update(now+.1);A.R.mirror=!!viewer;A.ui.layoutControls();A.ui.draw();A.R.draw(A.view,{labels:['你','好友'],landHint:[viewer]},0);
  assert.equal(A.view.courtMode,'3d');assert.ok(h.YY.skillRecastReady(A.view,A.view.players[0],'tangqiu'));assert.equal(h.YY.skillRecastText(A.view,A.view.players[1],'youyou'),'张弦弹射');assert.equal(A.view.ents.find(e=>e.k==='yoyo').ph,3);
 }finally{h.app.destroy();}}
});
