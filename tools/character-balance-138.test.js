'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Y=require('./shared-game');require('../js/skill-guide');
function arena(id,kit,mode,seat=0){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet(id,kit);const m=Y.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];m.phase='rally';m.shuttle.live=false;for(const q of m.players)Object.assign(q,{x:q.side*3,y:0,z:mode==='3d'?.6:0,energy:100,stamina:100,onGround:true});return{m,p};}
function cast(m,p,id,aim){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function feed(m,p,extra={}){Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:1.8,z:p.z||0,vx:-p.dir*7,vy:-1,vz:0,live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-p.idx,selfToss:-1,isServe:false,ctl:null,shot:'drive',...extra});m.rePred();}
function hit(m,p,btn='clear'){p.swing={btn,t:Y.C.SW_SWEET,dur:.45,style:btn,kind:'over'};const rnd=Math.random;Math.random=()=>.5;try{m.doHit(p,p.swing,.15,m.reachFor(p));}finally{Math.random=rnd;}}
function advance(m,t){for(let n=0;n<Math.ceil(t/Y.C.DT);n++)m.step(Y.C.DT);}
for(const mode of ['2d','3d'])for(const seat of[0,1]){
 const tag=mode+'/'+seat;
 test(tag+' vine is a single contact trap; real short/deep outlets are legal and no player flight is involved',()=>{
  for(const deep of [false,true]){const{m,p}=arena('houzi',['dangteng','jindou'],mode,seat),start=p.x;assert.ok(cast(m,p,'dangteng'));const e=m.entOf('vineNet',seat);assert.ok(e);assert.equal(p.onGround,true);assert.equal(p.x,start);assert.equal(p.cnt.vine,undefined);
   feed(m,p,{x:e.x,y:e.y,z:e.z});m.skShuttle({...m.shuttle});assert.equal(e.n,1);e.age=.3;m._previous3D={z:e.z};assert.equal(m.skShuttle({...m.shuttle}),true);assert.equal(m.shuttle.ctl.k,'vineBow');assert.equal(e.n,0);
   const k=Y.skPack(m),remote={shuttle:{},players:[{},{}]};Y.skUnpack(remote,k,k,1);assert.equal(remote.shuttle.ctl.x,m.shuttle.ctl.x);p.energy=0;p.skillCd=0;m.inputs[seat].move=deep?-1:0;assert.ok(cast(m,p,'dangteng',deep?(mode==='3d'?{x:0,y:-1}:{x:-1,y:0}):0));assert.equal(m.shuttle.ctl,null);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>.4&&m.pred.landX*p.dir<m.halfOf(1-seat));assert.ok(deep?m.pred.landX*p.dir>5:m.pred.landX*p.dir<2);assert.equal(p.energy,1);assert.equal(m.rally,1);assert.equal(m.entOf('vineNet',seat),undefined);
  }
 });
 test(tag+' vine catches and releases a serve in its lane, ignoring own and held balls',()=>{
  const{m,p}=arena('houzi',['dangteng','jindou'],mode,seat);cast(m,p,'dangteng');const e=m.entOf('vineNet',seat);e.age=1;
  for(const extra of [{lastHitter:seat},{held:true},{ctl:{k:'freeze',o:1-seat,t:.1}},...(mode==='3d'?[{z:2.5}]:[])]){feed(m,p,{x:e.x,y:e.y,z:e.z,...extra});m._previous3D={z:m.shuttle.z};m.skShuttle({...m.shuttle});assert.equal(e.n,1);}
  feed(m,p,{x:e.x,y:e.y,z:e.z,isServe:true});m._previous3D={z:e.z};assert.ok(m.skShuttle({...m.shuttle}));for(let n=0;n<90&&m.shuttle.ctl;n++)m.skControl(Y.C.DT);assert.equal(m.shuttle.ctl,null);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>5);
 });
 for(const deep of [false,true])test(tag+' vine borrows swept incoming speed, shaping reaction time without changing '+(deep?'deep':'short')+' placement',()=>{
  const outcomes=[3,10,19,34].map(speed=>{
   const {m,p}=arena('houzi',['dangteng','jindou'],mode,seat);
   assert.ok(cast(m,p,'dangteng'));const e=m.entOf('vineNet',seat);e.age=.3;
   const base=mode==='3d'?Y.COURT3D.flightPace:1;
   const v={vx:-p.dir*speed*.8/base,vy:-speed*.6/base,vz:0};
   feed(m,p,{x:e.x,y:e.y,z:e.z,...v});
   const before={...m.shuttle,x:e.x+p.dir*.2};
   assert.ok(m.skShuttle(before));assert.equal(m.hitCount,0);
   const c=m.shuttle.ctl;assert.ok(Math.abs(c.incomingSpeed-speed)<1e-8);
   const hold=JSON.parse(JSON.stringify(Y.skPack(m))),view={shuttle:{},players:[{},{}]};
   Y.skUnpack(view,hold,hold,1);assert.equal(view.shuttle.ctl.incomingSpeed,c.incomingSpeed);
   p.energy=0;m.inputs[seat].move=deep?-1:0;
   assert.ok(cast(m,p,'dangteng',deep?(mode==='3d'?{x:0,y:-1}:{x:-1,y:0}):0));
   assert.equal(m.hitCount,1);assert.equal(m.shuttle.ctl,null);assert.equal(p.energy,1);
   const power=Y.returnPace(m.shuttle),packet=JSON.parse(JSON.stringify(Y.skPack(m)));
   Y.skUnpack(view,packet,packet,1);assert.equal(Y.returnPace(view.shuttle),power);
   const shown=m.events.findLast(e=>e.vineBoost!=null);assert.equal(shown.vineBoost,Math.round((power-1)*100));
   const target=m.pred.landX,flightTime=m.realT(m.pred.t);
   assert.ok(!m.pred.netHit&&target*p.dir>0);assert.ok(deep?target*p.dir>5:target*p.dir<2);
   let frames=0;while(m.phase==='rally'&&frames++<800)m.step(Y.C.DT);
   assert.equal(m.score[seat],1);assert.ok(Math.abs(m.landMark.x-target)<.04);
   return {power,target,flightTime,frames};
  });
  assert.equal(outcomes[0].power,1);assert.equal(outcomes.at(-1).power,1+Y.VINE_REFLECT.maxBoost);
  assert.ok(outcomes.every((a,i)=>!i||a.power>outcomes[i-1].power&&a.flightTime<outcomes[i-1].flightTime&&a.frames<outcomes[i-1].frames));
  assert.ok(outcomes.every(a=>Math.abs(a.target-outcomes[0].target)<.01));
 });
 test(tag+' cloud offers exactly one free pursuit after manual contact, no automatic smash or device credit',()=>{
  const{m,p}=arena('houzi',['jindou','dangteng'],mode,seat);cast(m,p,'jindou');assert.ok(p.cnt.cloud);assert.equal(Y.skillState(m,p,'jindou').total,1.7);feed(m,p);m.afterHit(p,{type:'clear'},.8,{device:true});assert.equal(m.entOf('cloudRest',seat),undefined);assert.ok(p.cnt.cloud);
  feed(m,p);hit(m,p);assert.equal(p.cnt.cloud,null);const e=m.entOf('cloudRest',seat);assert.ok(e);assert.equal(e.t,4);p.energy=0;assert.ok(cast(m,p,'jindou'));assert.equal(p.energy,0);assert.ok(p.cnt.cloud.second);assert.equal(m.entOf('cloudRest',seat),undefined);
  feed(m,p);hit(m,p);assert.equal(p.cnt.cloud,null);assert.equal(m.entOf('cloudRest',seat),undefined);assert.equal(cast(m,p,'jindou'),false);
 });
 test(tag+' anchor intercept picks real points, has a warmup and cannot repeatedly auto-return',()=>{
  const{m,p}=arena('xiaohong',['fanshe','zipao'],mode,seat);cast(m,p,'fanshe');const e=m.geometryNodes(p).find(e=>e.guard);assert.ok(e);assert.equal(p.x,p.side*3);cast(m,p,'zipao');m.geometryNode(p,p.side*4.9,2.5,p.z);m.geometryNode(p,p.side*.8,3,p.z);
  feed(m,p,{x:e.x,y:e.y,z:e.z});m._previous3D={z:e.z};assert.equal(m.geometryReflect({...m.shuttle}),false);e.age=.3;assert.equal(m.geometryReflect({...m.shuttle}),true);assert.equal(e.guard,0);assert.equal(m.shuttle.ctl?.k,'geoLine');assert.equal(m.shuttle.ctl.route.length,mode==='3d'?2:1);
  if(mode==='2d'){
    assert.equal(m.shuttle.ctl.route[0].y,3);
    assert.ok(m.geometryNodes(p).some(v=>v.y===2.5),'the rear point would require a detour and stays available');
  }
  const k=Y.skPack(m),remote={shuttle:{},players:[{},{}]};Y.skUnpack(remote,k,k,1);remote.shuttle.ctl.route[0].x=99;assert.notEqual(k.c.route[0].x,99);assert.notEqual(m.shuttle.ctl.route[0].x,99);
  let prev={...m.shuttle},corners=0;for(let i=0;i<120&&m.shuttle.ctl;i++){const seg=m.shuttle.ctl.segment;m.skControl(Y.C.DT);if(m.shuttle.ctl?.segment!==seg)corners++;assert.ok(Math.hypot(m.shuttle.x-prev.x,m.shuttle.y-prev.y,(m.shuttle.z||0)-(prev.z||0))<.4);prev={...m.shuttle};}
  assert.equal(m.shuttle.ctl,null);assert.ok(corners>=1);assert.ok(!m.pred.netHit);assert.ok(m.pred.landX*p.dir>.3);assert.equal(m.geometryReflect({...m.shuttle}),false);
 });
 test(tag+' wing flight is bounded with recovery; platform and two tail returns remain useful independently',()=>{
  const{m,p}=arena('bobo',['yimo','weichui'],mode,seat);cast(m,p,'yimo');let wing=m.newcomerEnt(p,'yimo');assert.equal(wing.n,2);assert.equal(wing.t,3.2);assert.equal(m.mods(p).reach,1.20);assert.equal(m.mods(p).move,1.30);assert.equal(m.mods(p).timing,1.15);
  feed(m,p);hit(m,p);assert.equal(wing.n,1);feed(m,p);hit(m,p);assert.equal(m.newcomerEnt(p,'yimo'),undefined);assert.ok(p.buff.wingRest>1.5);p.energy=100;assert.equal(cast(m,p,'yimo'),false);m.shuttle.live=false;advance(m,2.3);assert.ok(cast(m,p,'yimo'));
  cast(m,p,'weichui');const tail=m.newcomerEnt(p,'weichui');assert.equal(tail.n,2);feed(m,p);hit(m,p);assert.equal(tail.n,1);feed(m,p);hit(m,p);assert.equal(m.newcomerEnt(p,'weichui'),undefined);
  const a=arena('bobo',['jibei','yimo'],mode,seat);cast(a.m,a.p,'jibei');advance(a.m,.5);const pad=a.m.newcomerEnt(a.p,'jibei');assert.ok(pad.t>11);assert.ok(a.p.y>1.24);assert.equal(a.m.skHitQ(a.p,.2,{}),.88);cast(a.m,a.p,'yimo');assert.equal(a.m.newcomerEnt(a.p,'yimo').n,3);assert.equal(a.m.newcomerEnt(a.p,'yimo').t,4.2);
 });
 test(tag+' concealed ground movement has no cast tell; a real jump exposes the body',()=>{
  const{m,p}=arena('zhu',['jiezou','tingyixia'],mode,seat);cast(m,p,'jiezou');assert.equal(Y.teacherAlpha(m,p,1-seat),0);assert.equal(Y.teacherAlpha(m,p,seat),.27);assert.equal(m.entOf('teacherMist',seat),undefined);
  assert.ok(m.events.filter(e=>e.type==='skillProc'&&e.id==='jiezou').every(e=>e.tip));p.cooldown=0;p.land=0;m.handlePress(p,{btn:'jump'});assert.equal(p.onGround,false);assert.equal(Y.teacherAlpha(m,p,1-seat),1);
  feed(m,p,{y:p.y+1.8});hit(m,p);assert.equal(Y.teacherAlpha(m,p,1-seat),1);m.shuttle.live=false;advance(m,1.2);assert.equal(p.onGround,true);assert.equal(Y.teacherAlpha(m,p,1-seat),0);
 });
}
test('every skill has plain effect and operation text in both modes; changed roles have accurate limits',()=>{
 assert.equal(Object.keys(Y.SKILLS).length,100);
 for(const [id,s]of Object.entries(Y.SKILLS)){assert.ok(s.desc.length>18&&s.desc.length<140,id);assert.doesNotMatch(s.prose,/新版|更新了|新版本/,id);}
 assert.match(Y.SKILLS.yimo.prose,/3\.2秒/);assert.match(Y.SKILLS.weichui.prose,/两次/);assert.match(Y.SKILLS.dangteng.desc,/弹弓/);assert.match(Y.SKILLS.fanshe.desc,/反射/);assert.equal(Y.SKILLS.yimo.cost,26);
 assert.match(Y.skillDescription('sanbu','2d').prose,/62%，持续1\.25秒/);
 assert.match(Y.skillDescription('sanbu','3d').prose,/54%，持续1\.45秒/);
});

test('repeat board placement spends independent charges and leaves both boards active',()=>{
 const{m,p}=arena('xiaohong',['fanshe','zipao'],'2d');assert.ok(cast(m,p,'fanshe'));assert.equal(Y.skillState(m,p,'fanshe').charges,1);
 p.x=-5;assert.ok(cast(m,p,'fanshe'));assert.equal(m.geometryBoards(p).length,2);assert.equal(Y.skillState(m,p,'fanshe').charges,0);
});
test('native opponent receives no cast, sound or footprint tell from concealed teacher, but hears a real contact',()=>{
 const{loadGame}=require('./wechat-test-harness');const h=loadGame();try{const{app:a,YY:Y}=h;
 for(const mode of ['2d','3d']){a.mode='ai';a.R.mirror=false;const m=Y.createMatch({courtMode:mode,looks:[Y.lookOf('lingfeng'),Y.lookOf('zhu')],skills:[Y.skillSet('lingfeng'),Y.skillSet('zhu',['jiezou','tingyixia'])]});a.match=m;m.phase='rally';m.shuttle.live=false;const p=m.players[1];p.energy=100;a.R.clearFx();m.events=[];
 const sounds=[];for(const k of ['skill','ready','step','jump','land','swing','hit'])Y.Audio[k]=()=>sounds.push(k);
 assert.ok(m.useSkill(p,0));for(const e of m.events.splice(0))a.handleEvent(e,m);
 for(const type of ['step','turn','swing'])a.handleEvent({type,p:1,btn:'clear'},m);
 assert.deepEqual(sounds,[]);assert.equal(a.R.nativeMotion.casts[1],undefined);assert.equal(a.R.nativeMotion.feet.length,0);
 p.stamina=38;const drawn=[],drawEnergy=a.R.drawEnergy;a.R.drawEnergy=function(g,q,...args){if(q.idx===1)drawn.push({energy:q.energy,stamina:q.stamina,hidden:q.buff.teacherHide});return drawEnergy.call(this,g,q,...args);};
 a.R.draw(m,{alpha:1,labels:['你',null]},0);a.R.drawEnergy=drawEnergy;assert.equal(drawn.length,1);assert.equal(drawn[0].energy,100);assert.equal(drawn[0].stamina,100);assert.equal(drawn[0].hidden,undefined);assert.equal(p.energy,78);
 const packet=Y.skPack(m),remote={phase:'rally',shuttle:{},players:[{idx:0,onGround:true},{idx:1,onGround:true}]};Y.skUnpack(remote,packet,packet,1);assert.equal(Y.teacherHudPlayer(remote,remote.players[1],0).energy,100);
 m.events=[];p.land=0;m.handlePress(p,{btn:'jump'});for(const e of m.events.splice(0))a.handleEvent(e,m);assert.equal(Y.teacherAlpha(m,p,0),1);assert.ok(sounds.includes('jump'));assert.ok(a.R.nativeMotion.feet.some(e=>e.p===1&&e.kind==='jump'));
 m.teacherReveal(p);assert.equal(Y.teacherHudPlayer(m,p,0),p);a.handleEvent({type:'hit',p:1,shot:'clear',q:.8,x:p.x,y:1.8,vx:-6,vy:4},m);assert.ok(sounds.includes('hit'));
 }
 }finally{h.app.destroy();}
});
