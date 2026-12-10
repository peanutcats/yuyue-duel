'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{YY:Y}=require('../server/rooms');
const{loadGame}=require('./wechat-test-harness');
function arena(id,acts,spatial=false,side=0){const skills=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];skills[side]=Y.skillSet(id,acts);const m=spatial?new Y.Match3D({skills}):new Y.Match({skills});m.phase='rally';m.shuttle.live=false;for(const p of m.players){p.x=p.side*3;p.z=0;p.energy=100;p.stamina=100;}return{m,p:m.players[side]};}
function run(m,t){for(let i=0;i<Math.ceil(t/Y.C.DT);i++)m.step(Y.C.DT);}
function cast(m,p,id,aim){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function source(m,p,btn='clear'){
 Object.assign(m.shuttle,{x:p.x+p.dir*.65,y:btn==='smash'?3.7:2.5,z:.15,vz:0,vx:-p.dir*7,vy:-1,live:true,held:false,lastHitter:1-p.idx,crossedNet:true,netHit:false,ctl:null,nf:null});
 const shot=m.resolveShot(p,btn,1,false);return shot;
}
function path(m,shot,env){return m.courtMode==='3d'?Y.simulate3D({...m.shuttle,...shot,netHit:false},env):Y.simulate(m.shuttle.x,m.shuttle.y,shot.vx,shot.vy,6,true,false,env);}
function finish(m,p,shot){const ctx={};m.skShot(p,shot,ctx);Object.assign(m.shuttle,{vx:shot.vx,vy:shot.vy,vz:shot.vz||0});m.afterHit(p,shot,1,ctx);return ctx;}
for(const spatial of[false,true])for(const side of[0,1]){
 test(`${spatial?'3D':'2D'} seat ${side}: both spin modes create distinct legal flights, retain two uses and agree with physical landing`,()=>{
  for(const btn of['clear','drop','smash']){
   const results=[];
   for(const mode of[-1,1]){
    const{m,p}=arena('miaomiao',['bianpai','dianbu'],spatial,side);const shot=source(m,p,btn),type=shot.type;
    cast(m,p,'bianpai');m.newcomerEnt(p,'bianpai').mode=mode;p.cnt.nv.spin=2;finish(m,p,shot);assert.equal(shot.type,type);assert.ok(m.shuttle.nf?.curve);assert.ok(!m.pred.netHit);assert.equal(m.newcomerEnt(p,'bianpai').n,1);
    const sim={...m.shuttle},expected={...m.pred};let steps=0;while(steps++<1000)if(Y.stepShuttle(sim,Y.C.DT,m.physEnv())==='floor')break;
    assert.ok(steps<1000);assert.ok(Math.abs(sim.x-expected.landX)<.025);if(spatial)assert.ok(Math.abs(sim.z-expected.landZ)<.04);
    const uncurved=path(m,shot,m.env);if(btn==='clear'){assert.ok(Math.abs(uncurved.landX-expected.landX)>.5);if(spatial){const noSide=path(m,shot,{...m.env,curve:{...m.shuttle.nf.curve,side:0}});assert.ok(Math.abs(noSide.landZ-expected.landZ)>.35);}}
    results.push(expected);m.deviceReturn(m.players[1-side],'clear',.9,'fanshe');assert.equal(m.shuttle.nf,null);
   }
   assert.ok(pDirection(side)*(results[1].landX-results[0].landX)>1.2,btn+' meaningful long/short difference');
   if(btn==='clear')assert.ok(results[1].t-results[0].t>.25);
  }
 });
}
function pDirection(side){return side===0?1:-1;}
test('slide can reverse or blend into a directional turning jump, and the swing remains manual',()=>{
 for(const spatial of[false,true]){const{m,p}=arena('miaomiao',['dianbu','jieli_jump'],spatial);cast(m,p,'dianbu',{x:1,y:0});run(m,.12);const before=p.x;cast(m,p,'jieli_jump');assert.ok(!m.newcomerEnt(p,'splitBurst'));assert.equal(p.onGround,false);assert.equal(p.cnt.nv.spin,2);run(m,.1);assert.ok(p.x>before);assert.ok(p.y>.3);assert.equal(m.hitCount,0);assert.ok(m.mods(p).reach>=1.2);}
 const{m,p}=arena('miaomiao',['dianbu','bianpai']);cast(m,p,'dianbu',{x:1,y:0});run(m,.4);const x=p.x;cast(m,p,'dianbu',{x:-1,y:0});run(m,.4);assert.ok(p.x<x-1.8);assert.equal(m.newcomerEnt(p,'dianbu'),undefined);
});
test('spin retuning costs no extra energy; paid charges and banked resources pause without refresh at serve',()=>{
 const{m,p}=arena('miaomiao',['bianpai','dianbu']);cast(m,p,'bianpai');const energy=p.energy,e=m.newcomerEnt(p,'bianpai');cast(m,p,'bianpai');assert.equal(e.mode,1);cast(m,p,'bianpai');assert.equal(e.mode,-1);assert.equal(p.energy,energy);p.cnt.nv.spin=2;e.n=1;e.t=3.4;
 m.resetPoint(false);run(m,2);assert.equal(e.n,1);assert.equal(e.t,3.4);assert.equal(p.cnt.nv.spin,2);

});
test('routine strokes and skill procs stay visual while failed casts show the reason',()=>{
 const h=loadGame();try{const{YY,app}=h;app.startQuick();app.ais=[];const m=app.match;m.phase='rally';m.shuttle.live=false;app.R.clearFx();
 for(const e of[{type:'hit',p:0,q:1,name:'扣杀',shot:'smash',speed:30,x:-2,y:3},{type:'gear',p:0,k:'pressReady'},{type:'read',p:0},{type:'skillReady',p:0}])app.handleEvent(e,m);
 assert.equal(app.R.texts.length,0);app.handleEvent({type:'skillProc',p:0,id:'dianbu',label:'回旋滑步'},m);assert.equal(app.R.texts.length,0);app.handleEvent({type:'skillFail',p:0,id:'bianpai',label:'能量不足'},m);assert.equal(app.R.texts.length,1);assert.equal(app.R.texts[0].text,'能量不足');
 for(const e of[{type:'hit',p:0,q:1,name:'高远球'},{type:'gear',p:0,k:'counter'},{type:'read',p:0}])assert.equal(YY.matchNotice(e,{mine:true}),null);
 assert.equal(YY.matchNotice({type:'skillProc',p:1,id:'kandong',label:'secret',tip:true},{mine:false}),null);
 }finally{h.app.destroy();}
});

test('every reworked loadout completes 2D and 3D AI points with finite legal motion and real skill casts',()=>{
 require('../js/ai');require('../js/court3d-ai');
 let seed=729;const random=Math.random;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{for(const spatial of[false,true])for(const id of['mage','miaomiao']){const acts=Y.char(id).acts;for(const pair of[[acts[0],acts[1]],[acts[0],acts[2]],[acts[1],acts[2]]]){
  seed=729;
  const skills=[Y.skillSet(id,pair),Y.skillSet('lingfeng')],m=spatial?new Y.Match3D({skills,target:3,cap:5}):new Y.Match({skills,target:3,cap:5}),AI=spatial?Y.AI3D:Y.AI,ais=[new AI(m,0,'hard',id),new AI(m,1,'hard','lingfeng')];let casts=0;
  for(let i=0;i<12000&&m.phase!=='over';i++){m.players[0].energy=100;for(const ai of ais)ai.update(Y.C.DT);m.step(Y.C.DT);for(const e of m.events.splice(0))if(e.type==='skill'&&e.p===0)casts++;assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+p.vx+p.vy+(p.z||0))));assert.ok(m.ents.length<80);}
  assert.ok(casts>0,id+' '+pair+' casts');assert.ok(m.score[0]+m.score[1]>0,id+' '+pair+' scores');
 }}}finally{Math.random=random;}
});

test('both online views retain exact paper and curve parameters, prepared counts and resources from authority',()=>{
 const h=loadGame();try{
  for(const side of[0,1])for(const id of['mage','miaomiao']){const{m,p}=arena(id,id==='mage'?['tongqin','gongwei']:['dianbu','bianpai'],true,side);
   if(id==='mage'){cast(m,p,'tongqin');cast(m,p,'gongwei');const shot=source(m,p,'clear');finish(m,p,shot);}
   else{const shot=source(m,p,'clear');cast(m,p,'bianpai');p.cnt.nv.spin=2;finish(m,p,shot);}
   for(let observer=0;observer<2;observer++){const snap=JSON.parse(JSON.stringify(Y.snapshot(m,[],10))),view=new h.YY.GuestView();view.push(snap,10);view.update(10.1);assert.equal(view.courtMode,'3d');assert.deepEqual(JSON.parse(JSON.stringify(view.shuttle.nf)),JSON.parse(JSON.stringify(m.shuttle.nf||null)));assert.deepEqual(JSON.parse(JSON.stringify(view.players[side].cnt.nv)),JSON.parse(JSON.stringify(p.cnt.nv)));
    for(const sid of['gongwei','tongqin','bianpai']){const original=m.newcomerEnt(p,sid),copy=view.ents.find(e=>e.o===side&&e.sid===sid);assert.equal(!!copy,!!original);if(original){assert.equal(copy.n,original.n);if(sid==='deskRide'){assert.ok(Math.abs(copy.fromZ-original.fromZ)<.01);assert.ok(Math.abs(copy.toZ-original.toZ)<.01);}}}
   }
  }
 }finally{h.app.destroy();}
});

