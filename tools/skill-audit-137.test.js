'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Y=require('./shared-game');require('../js/character-art');require('../js/char');
const {loadGame}=require('./wechat-test-harness');
function arena(id,act,seat=0,space=false){
 const c=Y.char(id),kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet(id,[act,c.acts.find(a=>a!==act)]);
 const m=new(space?Y.Match3D:Y.Match)({skills:kits}),p=m.players[seat];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
 Object.assign(p,{x:p.side*3,y:0,z:0,vx:0,vy:0,onGround:true,stamina:50,energy:100});return{m,p};
}
function feed(m,p,extra={}){Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:2.2,z:0,vx:-p.dir*4,vy:0,vz:0,speed:4,live:true,held:false,ctl:null,netHit:false,crossedNet:true,lastHitter:1-p.idx,selfToss:-1,shot:'clear',...extra});m.rePred();}
function advance(m,t,dt=Y.C.DT){for(let i=0;i<Math.ceil(t/dt);i++)m.step(dt);}
function hit(m,p,extra={}){m.afterHit(p,{type:'clear',vx:p.dir*6,vy:6},.9,extra);}

function readyToCast(c,id,seat=0,space=false){
 const {m,p}=arena(c.id,id,seat,space);
 if(c.id==='xiaoguan'){const o=m.players[1-seat];o.x=-p.x;o.z=0;o.vx=o.dir*2;
   o.swing={btn:'clear',style:'clear',t:.04,dur:.3,serve:false};m.handlePress(p,{btn:'sketch'});}
 if(id==='chuanmen')p.x=p.side*1.5;
 feed(m,p);
 if(id==='tafeng'){p.onGround=false;p.y=.7;}
 m.shuttle.path=Array.from({length:24},()=>[p.x+p.dir*.6,2.2,-p.dir*4,0,0,0]);
 if(p.cnt.notes){
  p.cnt.notes.own=['clear','drop','smash'];
  m.recordCourtReturn(m.players[1-seat],{type:'drive'},{});
 }
 if(p.cnt.garden)p.cnt.garden.notes=['C','D','F'];
 return {m,p};
}

for(const space of [false,true])for(const seat of [0,1]){
 test(`all active skills respect their displayed energy threshold in ${space?'3D':'2D'} seat ${seat}`,()=>{
  for(const c of Y.CHARS)for(const id of c.acts){
   const {m,p}=readyToCast(c,id,seat,space),cost=Y.skillDescription(id,space?'3d':'2d').cost;
   p.energy=cost-1;
   assert.equal(Y.skillState(m,p,id).canAct,false,id);
   assert.equal(m.useSkill(p,0),false,id);
   assert.equal(p.energy,cost-1,id);
   p.energy=cost;
   assert.equal(Y.skillState(m,p,id).canAct,true,id);
   const cast=m.cast;
   let energyAtCast;
   m.cast=function(player,...args){
    energyAtCast=player.energy;
    return cast.call(this,player,...args);
   };
   assert.equal(m.useSkill(p,0),true,id);
   assert.equal(energyAtCast,0,id+' pays exactly once before on-cast effects');
  }
 });
}

for(const seat of[0,1])for(const fps of[30,60])for(const [role,id]of[['ranran','tangqiu'],['sun','ouzhou'],['miaomiao','dianbu'],['miaomiao','jieli_jump']]){
 test(`${role} ${fps}fps seat ${seat}: early second input executes once with its chosen direction`,()=>{
  const{m,p}=arena(role,id,seat);assert.ok(m.useSkill(p,0,{aim:1}));const spent=p.energy;advance(m,.1,1/fps);
  assert.ok(m.useSkill(p,0,{aim:-1}));assert.ok(p.cnt.skillBuffer,'press is retained during the real movement phase');
  m.inputs[seat].move=1;advance(m,.48,1/fps);
  assert.equal(p.cnt.skillBuffer,null);assert.equal(p.energy,spent);assert.equal(m.events.filter(e=>e.type==='skillMotion'&&e.stage==='recast').length,1);
  if(id==='tangqiu')assert.ok(p.cnt.ribbon.second);if(id==='ouzhou')assert.equal(p.cnt.club.ready.ouzhou.second,false);
  if(id==='jieli_jump')assert.ok(m.events.some(e=>/折翼俯冲/.test(e.label||'')));
 });
}
test('second-stage buffers cannot survive scoring, changed loadout or an expired stage',()=>{
 for(const cause of['point','kit','expired']){
  const{m,p}=arena('ranran','tangqiu');m.useSkill(p,0,{aim:1});advance(m,.1);m.useSkill(p,0,{aim:-1});assert.ok(p.cnt.skillBuffer);
  if(cause==='point'){feed(m,p);m.scorePoint(p.x);}
  if(cause==='kit')p.kit.act[0]='jiewang';if(cause==='expired')p.cnt.ribbon.window=m.time-.1;
  advance(m,.35);assert.equal(p.cnt.skillBuffer,null);assert.equal(m.events.filter(e=>e.type==='skill').length,1);
 }
});
test('a queued reverse flower step keeps its direction after the movement input changes',()=>{
 for(const aim of[-1,{x:-1,y:0},0])for(const [role,id]of[['ranran','tangqiu'],['sun','ouzhou'],['miaomiao','dianbu']]){
  const{m,p}=arena(role,id);m.useSkill(p,0,{aim:1});const energy=p.energy;advance(m,.1);m.inputs[0].move=-1;m.useSkill(p,0,{aim});m.inputs[0].move=1;advance(m,.19);
  const d=id==='tangqiu'?p.cnt.ribbon.dash:id==='ouzhou'?p.cnt.club.dash:m.newcomerEnt(p,'splitBurst');
  assert.equal(id==='tangqiu'?d.dx:id==='ouzhou'?d.x:Math.sign(d.to-d.from),-p.dir,id+' preserved '+JSON.stringify(aim));assert.equal(p.energy,energy);assert.equal(m.inputs[0].move,1);
 }
});
test('all active and passive skills expose pure, bounded phases before and after casting',()=>{
 let casts=0;
 for(const c of Y.CHARS)for(const id of c.acts){
  const{m,p}=readyToCast(c,id);
  const before=JSON.stringify(Y.skPack(m));const initial=Y.skillState(m,p,id);assert.ok(initial,id);assert.ok(Y.skillPassiveState(m,p),c.id);
  assert.equal(JSON.stringify(Y.skPack(m)),before,'reading phases is not simulation');
  const view={...m,names:['you','opponent'],players:m.players.map(p=>JSON.parse(JSON.stringify(p))),shuttle:{...m.shuttle}};Y.skUnpack(view,Y.skPack(m),Y.skPack(m),1);
  assert.equal(Y.skillState(view,view.players[0],id).canAct,initial.canAct,id+' online availability');
  const ok=m.useSkill(p,0,{aim:0});if(ok)casts++;else assert.fail(id+': '+JSON.stringify(m.events.filter(e=>e.type==='skillFail')));
  const packet=JSON.stringify(Y.skPack(m));for(let i=0;i<3;i++){
   const status=Y.skillState(m,p,id);assert.ok(status.label.length<=8,id+': '+status.label);assert.ok(Number.isFinite(status.ratio)&&status.ratio>=0&&status.ratio<=1,id);assert.ok(status.remaining>=0,id);
   Y.skillPassiveState(m,p);Y.CharacterArt.matchAction(m,p,{id,start:m.time},m.time+.2);
  }assert.equal(JSON.stringify(Y.skPack(m)),packet,id+' rendering mutated state');
 }assert.equal(casts,Y.CHARS.length*3);
});
test('self tosses and devices cannot farm water, stars, calibration, samples or opponent habit logs',()=>{
 for(const id of['canglan','xingxing','xiaohong','bobo','lu'])for(const kind of['self','device']){
  const{m,p}=arena(id,Y.char(id).acts[0]);const o=m.players[1];o.passive='qiandao';
  for(let i=0;i<8;i++){feed(m,p,{y:[.8,2,3.5][i%3]});if(kind==='self'){m.shuttle.selfToss=p.idx;m.shuttle.lastHitter=p.idx;m.shuttle.tossSkill='youyou';}hit(m,p,{device:kind==='device'});}
  assert.equal(m.entsOf('drop',p.idx).length,0);assert.equal(p.cnt.starCount||0,0);assert.equal(p.cnt.calEarn||0,0);assert.equal(p.cnt.nv?.samples||0,0);assert.equal(p.cnt.compileEarn||0,0);assert.equal(m.entsOf('sign',o.idx).length,0);
  feed(m,p);hit(m,p);assert.equal(m.entsOf('sign',o.idx).length,1,'a real manual return is still recorded');
 }
});
test('a successful dive recovers quickly in both modes and a miss still leaves an opening',()=>{
 for(const space of[false,true])for(const success of[false,true]){
  const{m,p}=arena('lingfeng','yuyue',0,space);p.cnt.diving=1;p.cnt.diveHit=success?1:0;p.buff.dive=0;m.skPlayer(p,0);
  assert.equal(p.buff.prone,success?.20:.68);
 }
});
test('rewind released at home allows exactly one manual follow-up at the same position',()=>{
 for(const seat of[0,1]){const{m,p}=arena('canglan','huichao',seat);feed(m,p);const s=m.shuttle,x=s.x,y=s.y;
  s.ctl={k:'rewind',o:seat,path:[[x,y,-p.dir*5,-2]],i:0,t:1};m.releaseRewind();
  assert.equal(s.x,x);assert.equal(s.y,y);assert.equal(s.selfToss,seat);assert.equal(s.tossSkill,'huichao');assert.equal(s.crossedNet,false);
  const sw={btn:'clear',t:Y.C.SW_SWEET,kind:'over',dur:.4};p.swing=sw;m.doHit(p,sw,0,m.reachFor(p));assert.ok(sw.hit);assert.equal(s.selfToss,-1);assert.equal(m.entsOf('drop',seat).length,0);
 }
});
test('counter clears completed recovery but retains an unfinished late swing',()=>{
 for(const done of[false,true]){const{m,p}=arena('dong','rongzai');const swing=p.swing={t:Y.C.SW_W1+.01,dur:.5,hit:done};
  p.cnt.club.overload={n:2,t:5};m.useSkill(p,0);assert.equal(p.cnt.club.overload,undefined);assert.equal(p.swing,done?null:swing);
 }
});
test('slow lens has a bounded wall-clock duration and cannot be restarted on the same flight',()=>{
 const{m,p}=arena('nan','sanbu');feed(m,p,{x:p.dir*.9,y:2.7,vx:-p.dir*12,crossedNet:false});m.hitCount=7;m.cast(p,'sanbu');const first=m.newcomerEnt(p,'sanbu');
 assert.equal(first.active,true);assert.equal(first.until-m.time,1.25);assert.equal(m.shuttleScale(),.62);
 m.time+=1.3;m.skStep(0);assert.equal(first.active,false);m.dropEnt(first);m.cast(p,'sanbu');const next=m.newcomerEnt(p,'sanbu');assert.ok(!next.active);assert.equal(next.n,2);
 m.hitCount++;m.skStep(0);assert.equal(next.active,true);
});
test('return tuning reduces stacked forgiveness in 2D and preserves 3D values',()=>{
 for(const space of[false,true]){const{m,p}=arena('mage','tongqin',0,space);feed(m,p,{speed:30,vx:-p.dir*30});const base=m.mods(p);m.cast(p,'tongqin');const enhanced=m.mods(p);
  assert.equal(m.skHitQ(p,.1,{}),space?.95:.90);assert.ok(Math.abs(enhanced.reach/base.reach-(space?1.25:1.18))<1e-9);assert.ok(Math.abs(enhanced.timing/base.timing-(space?1.3:1.2))<1e-9);
 }
});
test('phase snapshots preserve orbit tangent and all passive meters without sending histories',()=>{
 for(const c of Y.CHARS){const{m,p}=arena(c.id,c.acts[0]);p.cnt.starCount=1;p.cnt.gravLeft=.9;m.shuttle.ctl={k:'orbit',o:0,t:2,r:.7,a:1.3,w:-5.5,spun:2.7,cx:-2,cy:3};
  const packed=Y.skPack(m),v={players:[{cnt:{}},{cnt:{}}],shuttle:{},time:m.time,skillsOn:true,phase:'rally',courtMode:'2d'};
  Y.skUnpack(v,packed,packed,1);assert.deepEqual(Y.skillPassiveState(v,v.players[0]),Y.skillPassiveState(m,p));assert.equal(v.shuttle.ctl.a,1.3);assert.equal(v.shuttle.ctl.w,-5.5);assert.equal(v.shuttle.ctl.spun,2.7);assert.equal(packed.c.path,undefined);
 }
});
test('holding pose follows the real tether and yields immediately to a manual swing',()=>{
 const{m,p}=arena('ranran','hongxian');const cast={id:'hongxian',start:0};m.time=2;m.shuttle.ctl={k:'tether',o:0,t:.3};
 assert.equal(Y.CharacterArt.matchAction(m,p,cast,2).holding,true);p.swing={t:0};assert.equal(Y.CharacterArt.matchAction(m,p,cast,2),null);p.swing=null;m.shuttle.ctl=null;assert.equal(Y.CharacterArt.matchAction(m,p,cast,2),null);
});
test('display timers follow actual buff duration and the flywheel clutch window',()=>{
 const{m,p}=arena('dingding','youyou',0,true);const e=m.addEnt('yoyo',0,-2,2,4,{ph:3,clockwork:1,catchAt:0});m.shuttle.ctl={k:'yoyo',o:0,t:1.2};
 for(const [time,label]of[[.11,'弹射'],[.12,'精准弹射'],[.42,'精准弹射'],[.43,'弹射']]){m.time=time;const status=Y.skillState(m,p,'youyou');assert.equal(status.label,label);assert.ok(Math.abs(status.remaining-(.46-time))<1e-9);}
 m.dropEnt(e);m.shuttle.ctl=null;p.buff.tideSave=1.75;assert.equal(Y.skillState(m,p,'tongyin').ratio,.5);p.cnt.cloud={t:.85};assert.equal(Y.skillState(m,p,'jindou').ratio,.5);
});
test('native controls show short functional phases, counts and no prepared-button false glow',()=>{
 const h=loadGame({width:667,height:375});try{const a=h.app;a.startWorkshop('ranran','tangqiu');h.frames(4);const m=a.match,p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;
  m.useSkill(p,0,{aim:1});for(let i=0;i<15;i++)m.step(h.YY.C.DT);a.ui.drawControls();assert.ok(h.YY.skillState(m,p,'tangqiu').active);
  const state=h.YY.skillState(m,p,'jiewang');assert.ok(state);assert.ok(h.texts.some(t=>String(t.text||t).includes('能量')));
 }finally{h.app.destroy();}
});
