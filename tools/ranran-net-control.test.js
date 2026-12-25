'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');require('../js/ai');require('../js/court3d-ai');
const {loadGame}=require('./wechat-test-harness');
const {bow,domain,ribbon}=Y.ranranRules;
const copy=v=>JSON.parse(JSON.stringify(v)),dt=Y.C.DT;
function arena(space=false,seat=0,pair=['tangqiu','jiewang']){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet('ranran',pair);const m=new(space?Y.Match3D:Y.Match)({skills:kits}),p=m.players[seat];m.phase='rally';m.shuttle.live=false;for(const q of m.players)Object.assign(q,{x:q.side*1.6,z:0,energy:100,stamina:50});return{m,p,o:m.players[1-seat]};}
function use(m,p,id,aim=0){p.skillCd=0;m.inputs[p.idx].move=aim;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function feed(m,p,extra={}){Object.assign(m.shuttle,{live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-p.idx,selfToss:-1,ctl:null,x:p.x+p.dir*.5,y:1.9,z:p.z||0,vx:-p.dir*6,vy:-.5,vz:0,shot:'drop',isServe:false,...extra});m.rePred();}
function hit(m,p,btn='drop'){const sw=p.swing={btn,style:btn,t:Y.C.SW_SWEET,dur:.45};const rand=Math.random;Math.random=()=>.5;try{m.doHit(p,sw,.4,m.reachFor(p));}finally{Math.random=rand;}return m.events.findLast(e=>e.type==='hit'&&e.p===p.idx);}
function crossing(m,p,extra={}){feed(m,p,{x:p.side*.58,y:2,vx:p.side*12,...extra});const before={...m.shuttle,x:p.side*.48};m.skShuttle(before,null);}
for(const space of[false,true])for(const seat of[0,1]){
 const tag=(space?'3D':'2D')+' '+seat;
 test(tag+' forecourt touch quality and recovery reward actual manual net play only',()=>{
  const{m,p}=arena(space,seat);feed(m,p);assert.ok(m.mods(p).reach>=1.16);assert.ok(m.mods(p).timing>=1.2);const e=hit(m,p);assert.ok(e.q>=.86);assert.ok(p.swing.dur<.44);assert.equal(m.shuttle.bowBy,seat);
  const energy=p.energy,stam=p.stamina;m.shuttle.x=p.dir*.1;m.shuttle.crossedNet=true;m.skStep(dt);
  const overflow = Math.max(energy+bow.energy-Y.C.ENERGY_MAX,0) / Y.C.ENERGY_PER_STAMINA;
  assert.equal(m.entsOf('bow',seat).length,1);assert.equal(p.energy,Math.min(100,energy+bow.energy));assert.equal(p.stamina,Math.min(100,stam+bow.stamina+overflow));
  for(const ctx of[{device:true},{serve:true},{ownSide:true}]){feed(m,p);m.afterHit(p,{type:'drop'},.9,ctx);assert.equal(m.shuttle.bowBy,null);}
  for(const extra of[{selfToss:seat},{crossedNet:false},{lastHitter:seat}]){feed(m,p,extra);assert.ok(m.skHitQ(p,.2,{})<.86);m.afterHit(p,{type:'net'},.9,{});assert.equal(m.shuttle.bowBy,null);}
  p.x=p.side*4;feed(m,p);assert.ok(m.skHitQ(p,.2,{})<.86);m.afterHit(p,{type:'drop'},.9,{});assert.equal(m.shuttle.bowBy,null);
  p.x=p.side*1.6;feed(m,p);m.skillsOn=false;assert.ok(m.skHitQ(p,.2,{})<.86);
 });
 test(tag+' each player owns up to three bows; only their own light net miss is rescued',()=>{
  const{m,p,o}=arena(space,seat);m.addEnt('bow',o.idx,0,Y.C.NET_H,99);p.energy=0;p.stamina=20;
  for(let i=0;i<6;i++){feed(m,p);m.afterHit(p,{type:'net'},.6,{});Object.assign(m.shuttle,{x:p.dir*.1,crossedNet:true});m.skStep(dt);}
  assert.equal(m.entsOf('bow',p.idx).length,3);assert.equal(m.entsOf('bow',o.idx).length,1);assert.equal(p.cnt.ribbon.rewards,4);assert.equal(p.stamina,20+4*bow.stamina);assert.equal(p.energy,Y.C.ENERGY_RETURN_CAP+4*bow.energy);
  m.dropEnt(m.entsOf('bow',o.idx)[0]);Object.assign(m.shuttle,{lastHitter:o.idx,netHit:true,crossedNet:false,isServe:false});assert.equal(m.skNet({vx:o.dir*4,y:1.5}),false);assert.equal(m.entsOf('bow',p.idx).length,3);
  m.shuttle.lastHitter=p.idx;assert.equal(m.skNet({vx:p.dir*4,y:.7}),false);assert.equal(m.skNet({vx:p.dir*4,y:1.5}),true);assert.equal(m.entsOf('bow',p.idx).length,2);assert.ok(m.shuttle.vx*p.dir>0);
 });
 test(tag+' local domain slows and lifts once without teleport, auto return or changing owner',()=>{
  const{m,p}=arena(space,seat);assert.ok(use(m,p,'jiewang'));const f=p.cnt.ribbon.field;assert.equal(p.energy,100-Y.SKILLS.jiewang.cost);crossing(m,p);assert.equal(f.guards,1,'warmup is readable');f.warm=0;assert.ok(m.mods(p).move>=1.16);assert.ok(m.mods(p).accel>=1.25);
  crossing(m,p,{isServe:true});assert.equal(f.guards,0);assert.equal(m.shuttle.lastHitter,1-seat);assert.equal(m.shuttle.selfToss,-1);assert.equal(m.shuttle.x,p.side*.58);assert.equal(m.shuttle.y,2);assert.equal(m.shuttle.z,0);assert.ok(m.shuttle.vx*p.side>0&&Math.abs(m.shuttle.vx)<12);assert.ok(m.shuttle.vy>0);assert.ok(p.replan);
  assert.ok(Math.abs(m.pred.landX-p.side*2.15)<.15);assert.ok(m.pred.t>.45);assert.ok(!m.pred.netHit);
  crossing(m,p);assert.equal(m.shuttle.vx,p.side*12,'no repeat interception');
  assert.equal(p.cnt.ribbon.catchUntil,m.time+domain.follow);
  assert.ok(hit(m,p).q>=.96,'a manual follow-up uses the interception window');
  assert.equal(p.cnt.ribbon.catchUntil,0);
 });
 test(tag+' high balls, wide lanes, retreating player and outgoing balls bypass the domain',()=>{
  for(const mode of['high','wide','back','outside','mine','controlled','net','disabled']){
   const{m,p}=arena(space,seat);use(m,p,'jiewang');const f=p.cnt.ribbon.field;f.warm=0;
   if(mode==='back')p.x=p.side*4;if(mode==='outside')p.z=2.5;if(mode==='disabled')m.skillsOn=false;
   const extra=mode==='high'?{y:3}:mode==='wide'?{z:2.5}:mode==='mine'?{lastHitter:seat}:mode==='controlled'?{ctl:{k:'test'}}:mode==='net'?{netHit:true}:{};
   crossing(m,p,extra);if(!space&&['wide','outside'].includes(mode))assert.equal(f.guards,0);else assert.equal(f.guards,1,mode);
  }
 });
 test(tag+' legal low drives are lifted even when the weave finishes after they pass the old gate',()=>{
  for(const vx of [5,9,16,24])for(const height of [1.69,1.78,1.93,2.1])for(const vy of [-.8,-2.4,-4])for(const warm of [0,.06]){
   const {m,p}=arena(space,seat);use(m,p,'jiewang');
   const f=p.cnt.ribbon.field;f.warm=warm;m.hitstop=0;
   feed(m,p,{x:-p.side*.32,y:height,vx:p.side*vx,vy,crossedNet:false,shot:'drive'});
   const legal=!m.pred.netHit;
   for(let n=0;n<180&&m.phase==='rally'&&f.guards;n++)m.step(dt);
   assert.equal(f.guards,legal?0:1,JSON.stringify({vx,vy,height,warm,legal}));
   if(legal){
    assert.ok(m.shuttle.vy>0&&m.pred.t>.45&&m.pred.apex>=1.65,'time and height to play the lift');
    assert.equal(m.shuttle.lastHitter,1-seat);
   }
  }
 });
 test(tag+' a reinforced field can lift a second flight, and never scores a saved floor tick',()=>{
  const {m,p}=arena(space,seat);m.addEnt('bow',seat,0,Y.C.NET_H,99);use(m,p,'jiewang');
  const f=p.cnt.ribbon.field;f.warm=0;m.hitstop=0;
  feed(m,p,{x:p.side*1.4,y:.14,vx:p.side*4,vy:-17});
  m.step(dt);assert.equal(m.phase,'rally');assert.ok(m.shuttle.y>Y.C.SHUTTLE_R&&m.shuttle.vy>0);
  assert.ok(m.pred.apex>1.65);assert.equal(f.guards,1);
  for(let n=0;n<10;n++)m.step(dt);
  assert.equal(f.guards,1);assert.equal(m.ents.filter(e=>e.lift).length,1);
  m.hitCount++;feed(m,p,{x:p.side*1.3,y:1.1});m.step(dt);
  assert.equal(f.guards,0);assert.equal(p.cnt.ribbon.shots,3);
  const packed=Y.skPack(m),guest={players:[{},{}],shuttle:{}};Y.skUnpack(guest,null,packed,1);
  assert.equal(guest.ents.filter(e=>e.lift).length,2);
  assert.equal(guest.players[seat].cnt.ribbon.field.guards,0);
 });
 test(tag+' two short/deep manual attacks stay legal; high shots and failed crossings do not burn charges',()=>{
  for(const deep of[false,true]){
   const{m,p}=arena(space,seat);p.x=p.side*1.1;p.z=.7;use(m,p,'jiewang',deep?1:-1);m.inputs[seat].move=0;m.inputs[seat].strafe=0;
   feed(m,p);m.afterHit(p,{type:'clear'},.9,{});assert.equal(m.shuttle.silkShot,null);assert.equal(p.cnt.ribbon.shots,2);
   for(let n=2;n>0;n--){feed(m,p);hit(m,p);assert.ok(m.shuttle.silkShot);const targetZ=m.shuttle.silkShot.z;
    let transformed=false;for(let t=0;t<220&&m.phase==='rally';t++){m.step(dt);if(p.cnt.ribbon.shots===n-1){transformed=true;break;}}
    assert.ok(transformed);assert.ok(!m.pred.netHit);assert.ok(deep?m.pred.landX*p.dir>5.8:m.pred.landX*p.dir<1.3);assert.ok(m.pred.t>.2);if(space)assert.ok(Math.abs(m.pred.landZ-targetZ)<.15);
    const predicted=copy(m.pred);for(let t=0;t<700&&m.phase==='rally';t++)m.step(dt);assert.equal(m.phase,'point');assert.ok(m.landMark.inB);assert.ok(Math.abs(m.landMark.x-predicted.landX)<.1);m.phase='rally';p.swing=null;
   }assert.equal(p.cnt.ribbon.shots,0);feed(m,p);hit(m,p);assert.equal(m.shuttle.silkShot,null);
  }
 });
 test(tag+' bow reinforcement does not gate any kit, and snapshots preserve independent field state',()=>{
  for(const pair of[['tangqiu','jiewang'],['hongxian','jiewang'],['tangqiu','hongxian']]){
   const{m,p}=arena(space,seat,pair);m.addEnt('bow',seat,0,Y.C.NET_H,99);
   for(const id of pair)use(m,p,id);
   if(pair.includes('jiewang')){assert.equal(p.cnt.ribbon.shots,3);assert.equal(p.cnt.ribbon.field.guards,2);assert.equal(p.cnt.ribbon.field.width,domain.reinforcedWidth);}
   const k=Y.skPack(m),v={players:[{},{}],shuttle:{}};Y.skUnpack(v,null,k,1);assert.deepEqual(v.players[seat].cnt.ribbon,p.cnt.ribbon);if(v.players[seat].cnt.ribbon.field){v.players[seat].cnt.ribbon.field.guards=99;assert.equal(k.p[seat][12].ribbon.field.guards,2);assert.equal(p.cnt.ribbon.field.guards,2);}
   const left=p.buff.silkReady;m.phase='point';m.skStep(.5);assert.equal(p.buff.silkReady,left);m.resetPoint(false);if(left){assert.equal(p.buff.silkReady,left);assert.equal(p.cnt.ribbon.field.guards,2);}m.resetPoint(true);assert.equal(p.cnt.ribbon,undefined);
  }
 });
 test(tag+' forecourt ribbon grants a larger catch and rewards a manual follow-up, not the device',()=>{
  const{m,p}=arena(space,seat,['hongxian','tangqiu']);feed(m,p,{x:p.x+p.dir*.7});use(m,p,'hongxian');for(let i=0;i<50&&!m.shuttle.ctl;i++)m.step(dt);
  assert.equal(m.shuttle.ctl?.k,'tether');assert.equal(m.shuttle.ctl.T,ribbon.netHold);assert.ok(p.cnt.ribbon.catchUntil>m.time);
  for(let i=0;i<20;i++)m.step(dt);feed(m,p);const e=hit(m,p);assert.ok(e.q>=.96);
  const a=arena(space,seat,['hongxian','tangqiu']);feed(a.m,a.p);a.p.cnt.ribbon={catchUntil:2};a.m.shuttle.ctl={k:'tether',o:seat,t:1};a.m.ribbonFling(a.p,Y.skillVector('hongxian',-1));assert.equal(a.p.cnt.ribbon.catchUntil,0);assert.equal(a.m.shuttle.bowBy,null);
 });
}
test('3D oblique flight must overlap the lane, height and depth at the same instant',()=>{
 for(const seat of [0,1])for(const edge of [-1,1])for(const expected of [true,false]){
  const {m,p}=arena(true,seat);use(m,p,'jiewang');
  const f=p.cnt.ribbon.field;f.warm=0;
  const startX=p.side*(domain.far-(expected?.24:.06));
  feed(m,p,{x:startX+p.side*.30,y:1.1,z:edge*(f.width-.12),vx:p.side*18,vz:-edge*15});
  const previous={...m.shuttle,x:startX,z:edge*(f.width+.12)};
  m.skShuttle(previous,null);
  assert.equal(f.guards,expected?0:1);
  if(expected)assert.ok(Math.abs(m.shuttle.z)<=f.width&&m.shuttle.x*p.side<=domain.far+.000001);
 }
});
test('the butterfly field uses a brief follow-up cue and keeps the remaining counts on the skill control',t=>{
 const h=loadGame(),Y=h.YY,g=h.app.R.ctx,labels=[],fillText=g.fillText;
 t.after(()=>h.app.destroy());
 g.fillText=(label,...args)=>{labels.push(label);fillText.call(g,label,...args);};
 for(const spatial of [false,true]){
  const m=new(spatial?Y.Match3D:Y.Match)({skills:[Y.skillSet('ranran',['tangqiu','jiewang']),Y.skillSet('lingfeng')]}),p=m.players[0];
  m.phase='rally';p.x=-1.6;p.energy=100;use(m,p,'jiewang');
  const state=p.cnt.ribbon,field=state.field;
  function draw(){
   labels.length=0;const before=JSON.stringify(m);
   h.app.R.draw(m,{labels:['冉冉','对手']},0);
   assert.equal(JSON.stringify(m),before);
   assert.ok(!labels.some(s=>/拍\/\d+截|已托起|蝶域 · (挑长|压短)/.test(s)));
   return labels.filter(s=>s==='补拍').length;
  }
  assert.equal(draw(),0);
  field.warm=0;crossing(m,p);
  assert.equal(field.guards,0);assert.equal(state.shots,2);
  assert.equal(draw(),1);m.time+=.65;assert.equal(draw(),0);
  m.time-=.50;state.catchUntil=0;assert.equal(draw(),0);
 }
});

test('AI can rebuild an expired domain and prefers net control when already in position',()=>{
 for(const space of[false,true]){
  const {m,p}=arena(space,0,['hongxian','jiewang']),ai=Y.createAI(m,0,'hard','ranran');m.time=10;
  p.buff.silkReady=-.001;feed(m,p,{x:p.side*.2});m.inputs[0].presses=[];
  ai.skillWait=0;ai.reactAt=0;ai.skillThinkAt=0;ai.plan={standX:p.x,standZ:0,band:'over',tContact:10.5,y:1.9};ai.SL={...ai.SL,chance:1,combo:2};
  ai.thinkSkill(true);const press=m.inputs[0].presses.find(q=>q.btn==='skill2');assert.ok(press);m.handlePress(p,press);assert.equal(p.buff.silkReady,domain.duration);
 }
});

test('field attacks are charged on a successful low crossing, and expire without a phantom transformation',()=>{
 for(const space of[false,true]){
  for(const fail of['high','net','expiry']){
   const {m,p}=arena(space);use(m,p,'jiewang');feed(m,p);hit(m,p);assert.ok(m.shuttle.silkShot);const before={...m.shuttle};
   Object.assign(m.shuttle,{x:p.dir*.02,crossedNet:true,y:fail==='high'?4:2,netHit:fail==='net'});if(fail==='expiry')p.buff.silkReady=0;
   const velocity=[m.shuttle.vx,m.shuttle.vy,m.shuttle.vz];m.skShuttle(before,null);assert.equal(p.cnt.ribbon.shots,2);assert.deepEqual([m.shuttle.vx,m.shuttle.vy,m.shuttle.vz],velocity);
  }
 }
});
