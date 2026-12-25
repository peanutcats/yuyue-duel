'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
const ids=['bobo','miaomiao','mage','nan'];
function game(id,acts,side=0){const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[side]=Y.skillSet(id,acts);const m=new Y.Match({skills:kits});m.phase='rally';m.shuttle.live=false;m.players.forEach(p=>{p.energy=100;p.x=p.side*3;p.stamina=65;});return m;}
function use(m,p,id,aim){p.skillCd=0;return m.useSkill(p,p.kit.act.indexOf(id),{aim});}
function incoming(m,p,y=2){Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.5,y,vx:-p.dir*12,vy:0,speed:18,lastHitter:1-p.idx,crossedNet:true,netHit:false,ctl:null,selfToss:-1,nf:null});}
function hit(m,p,type='clear',height=2){incoming(m,p,height);const v=m.launchFrom(m.shuttle.x,height,p.dir,type==='clear'?48:22,type==='clear'?5:2,.2);const shot={type,vx:v[0],vy:v[1]},ctx={incomingSpeed:18};m.skShot(p,shot,ctx);m.shuttle.vx=shot.vx;m.shuttle.vy=shot.vy;m.afterHit(p,shot,.8,ctx);return shot;}
function idle(m,seconds){for(let t=0;t<seconds;t+=Y.C.DT){m.shuttle.live=false;m.step(Y.C.DT);}}
function copy(x){return JSON.parse(JSON.stringify(x));}

test('all new kits have direct mobile instructions, independent icons and marks prices',()=>{
 const h=loadGame();try{assert.equal(h.YY.CHARS.length,25);assert.equal(Object.keys(h.YY.SkillIcons.paths).length,100);for(const id of ids){const c=h.YY.char(id);assert.equal(h.YY.Profile.charStatus(id).source,'marks');assert.ok(h.YY.CHAR_PRICES[id]>0);for(const sid of[c.passive,...c.acts]){const s=h.YY.SKILLS[sid];assert.ok(h.YY.SkillIcons.paths[sid]);assert.ok(h.YY.plainText(s.desc).length<=70);assert.ok(!/触球前.*再拖|0.3 秒内蹬|静默球局|调休/.test(s.desc));}}}finally{h.app.destroy();}
});
test('high platform supports repeated elevated hits and grants the longer hunting flight',()=>{
 for(const i of[0,1]){
  const m=game('bobo',['jibei','yimo'],i),p=m.players[i];
  assert.ok(use(m,p,'jibei'));idle(m,.5);
  assert.equal(p.onGround,true);assert.ok(p.y>1.24);assert.ok(m.newcomerEnt(p,'jibei'));
  const height=p.y;
  for(let n=0;n<2;n++){hit(m,p,'clear',height+1.6);idle(m,.2);assert.ok(Math.abs(p.y-height)<.01);}
  assert.ok(use(m,p,'yimo'));assert.equal(p.onGround,false);
  assert.equal(m.newcomerEnt(p,'yimo').boost,true);
 }
});
test('bone tail stays prepared for two ordinary returns without a second skill input',()=>{
 for(const i of[0,1]){
  const m=game('bobo',['weichui','jibei'],i),p=m.players[i];
  assert.ok(use(m,p,'weichui',{x:1,y:0}));assert.equal(m.mods(p).noSwing,0);
  idle(m,4);assert.equal(m.newcomerEnt(p,'weichui').n,2);
  hit(m,p,'drop',3.3);assert.equal(m.newcomerEnt(p,'weichui').n,1);
  assert.ok(m.ents.some(e=>e.sid==='tailFx'));assert.ok(!m.pred.netHit&&-p.side*m.pred.landX>0);
  hit(m,p,'drop',3.3);assert.equal(m.newcomerEnt(p,'weichui'),undefined);
 }
});
test('all Bobo pairs combine height or wing support with the same normal attack button',()=>{
 for(const pair of[['jibei','yimo'],['jibei','weichui'],['yimo','weichui']]){const m=game('bobo',pair),p=m.players[0];for(const id of pair)use(m,p,id);idle(m,.3);const q=hit(m,p,'clear',p.y+1.8);assert.ok(Number.isFinite(q.vx+q.vy));assert.ok(!m.pred.netHit);}
});
test('slide has a six-second optional second segment, accumulates spin and combines with an automatic turning jump',()=>{
 const m=game('miaomiao',['dianbu','jieli_jump']),p=m.players[0],x=p.x;use(m,p,'dianbu',{x:1,y:0});assert.equal(p.cnt.nv.spin,1);idle(m,.9);assert.ok(p.x>x+1);assert.equal(m.newcomerEnt(p,'splitBurst'),undefined);use(m,p,'jieli_jump');assert.equal(p.onGround,false);assert.equal(p.cnt.nv.spin,2);assert.ok(p.vx*p.dir>0);const v=hit(m,p,'clear',3);assert.equal(p.cnt.nv.spin,0);assert.ok(Number.isFinite(v.vy));
 const b=game('miaomiao',['dianbu','bianpai']),q=b.players[0];use(b,q,'dianbu');idle(b,3);q.onGround=true;q.y=0;assert.ok(use(b,q,'dianbu',{x:-1,y:0}));assert.equal(b.newcomerEnt(q,'dianbu'),undefined);
});
test('curve is selected before the rally contact, keeps the ordinary shot category and gains visible curvature from either movement skill',()=>{
 for(const move of ['dianbu','jieli_jump'])for(const i of[0,1]){const m=game('miaomiao',[move,'bianpai'],i),p=m.players[i];use(m,p,'bianpai',{x:0,y:1});idle(m,2);use(m,p,move);const shot=hit(m,p,'clear',3);assert.equal(shot.type,'clear');assert.ok(Math.abs(m.shuttle.nf.spin)>.6);assert.equal(m.newcomerEnt(p,'bianpai').n,1);assert.ok(!m.pred.netHit);const straight=Y.simulate(m.shuttle.x,m.shuttle.y,shot.vx,shot.vy,6,false,false,m.env);assert.ok(Math.abs(straight.landX-m.pred.landX)>.8);assert.ok(Math.abs(straight.t-m.pred.t)>.15);}
});
test('rotating shuttle prediction agrees with actual physics, is mirrored and stops when received',()=>{
 for(const i of[0,1]){const m=game('miaomiao',['bianpai','dianbu'],i),p=m.players[i];use(m,p,'bianpai',{x:0,y:1});const shot=hit(m,p,'clear',2.7),expected=m.pred.landX,s={x:m.shuttle.x,y:m.shuttle.y,vx:shot.vx,vy:shot.vy};for(let j=0;j<1500;j++)if(Y.stepShuttle(s,Y.C.DT,m.physEnv())==='floor')break;assert.ok(Math.abs(s.x-expected)<.02);m.deviceReturn(m.players[1-i],'clear',.8,'fanshe');assert.equal(m.shuttle.nf,null);}
});
test('consumed flight modifiers reset while the remaining slide charge survives points and snapshots',()=>{
 const m=game('miaomiao',['dianbu','bianpai']),p=m.players[0];use(m,p,'dianbu');use(m,p,'bianpai');hit(m,p);const snap=copy(Y.skPack(m)),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,snap,1);assert.deepEqual(view.shuttle.nf,copy(m.shuttle.nf));assert.deepEqual(view.players[0].cnt.nv,copy(p.cnt.nv));m.resetPoint(false);assert.equal(m.shuttle.nf,null);assert.equal(m.newcomerEnt(p,'dianbu').n,1);assert.equal(m.newcomerEnt(p,'bianpai').n,1);assert.equal(p.cnt.nv?.spin||0,0);m.skillsOn=false;assert.equal(m.mods(p).move,1);assert.equal(m.shuttleScale(),1);
});
test('all pairings render in compact skill panels and retain already-owned characters without story progress',()=>{
 const h=loadGame({width:667,height:375});try{const{app,YY}=h;for(const id of ids){YY.Profile.unlock('char',id);YY.Profile.choose('char',id);for(const sk of YY.char(id).acts){app.show('team');app.ui.openSkillInfo(sk);app.ui.draw();assert.equal(app.ui.info.id,sk);app.ui.info=null;}}YY.Profile.save();}finally{h.app.destroy();}const next=loadGame({storage:h.storage});try{for(const id of ids)assert.ok(next.YY.Profile.has('char',id));}finally{next.app.destroy();}
});

test('every two-skill pairing can finish live AI rallies with finite bounded state',()=>{
 require('../js/ai');let seed=97;const random=Math.random;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};try{for(const id of ids){const a=Y.char(id).acts;for(const pair of[[a[0],a[1]],[a[0],a[2]],[a[1],a[2]]]){const m=new Y.Match({skills:[Y.skillSet(id,pair),Y.skillSet('lingfeng')]}),ais=[new Y.AI(m,0,'hard',id),new Y.AI(m,1,'hard','lingfeng')];let used=0;for(let i=0;i<3600;i++){m.players.forEach(p=>p.energy=100);for(const ai of ais)ai.update(Y.C.DT);m.step(Y.C.DT);for(const e of m.events.splice(0))if(e.type==='skill'&&e.p===0)used++;assert.ok(m.players.every(p=>Number.isFinite(p.x+p.y+p.vx+p.vy)));assert.ok(m.ents.length<80);if(m.phase==='over')break;}assert.ok(used>0,id+pair);assert.ok(m.score[0]+m.score[1]>0||m.hitCount>=4,id+' makes progress by scoring or sustained returns');}}}finally{Math.random=random;}
});
test('all prepared next-hit skills survive a missed ordinary swing without requiring re-arming',()=>{
 for(const[id,sk]of[['bobo','weichui'],['miaomiao','bianpai'],['mage','jiaban'],['nan','yipai'],['nan','jingmo']]){const m=game(id,[sk]),p=m.players[0];use(m,p,sk);m.handlePress(p,{btn:'clear'});idle(m,.6);assert.ok(m.newcomerEnt(p,sk),sk);assert.ok(p.energy>=100-Y.SKILLS[sk].cost);}
});
