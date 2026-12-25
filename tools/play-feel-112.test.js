'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y}=require('../server/rooms'),{loadGame}=require('./wechat-test-harness');
const Foley=require('../js/foley'),{EFFECTS}=require('./sound-design');
test('fresh save limits player selection to 3 starters, rejects unowned equip, and unlocks characters persistently',()=>{
 const storage=new Map(),h=loadGame({storage});
 try{const a=h.app,P=h.YY.Profile;
  assert.deepEqual([...a.quickOwned()],['dingding','canglan','lingfeng']);
  assert.equal(P.choose('char','bobo'),false);assert.equal(a.myChar(),'dingding');
  for(const c of h.YY.CHARS){
    if(!P.has('char',c.id))P.unlock('char',c.id);
    assert.equal(P.choose('char',c.id),true);assert.equal(a.myChar(),c.id);
    a.settings.courtMode='2d';a.startQuick();assert.equal(a.myLoadout().id,c.id);assert.equal(a.match.players[0].kit.passive,c.passive);
    a.startPractice('clear');assert.equal(a.myLoadout().id,c.id);
  }
  assert.equal(a.quickOwned().length,h.YY.CHARS.length);
  P.choose('char','bobo');a.settings.courtMode='3d';a.startQuick();assert.equal(a.match.players[0].kit.passive,'shihua');assert.equal(a.match.courtMode,'3d');
 }finally{h.app.destroy();}
 const reloaded=loadGame({storage});try{assert.equal(reloaded.YY.Profile.sel.char,'bobo');assert.equal(reloaded.app.myChar(),'bobo');}finally{reloaded.app.destroy();}
});
test('insufficient energy emits a specific throttled message; a free recast still works at zero energy',()=>{
 for(const mode of ['2d','3d']){
  const m=Y.createMatch({courtMode:mode,skills:[Y.skillSet('dingding',['shensuo','youyou']),null]}),p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=3;
  for(let i=0;i<10;i++)assert.equal(m.useSkill(p,0),false);
  const fail=m.events.filter(e=>e.type==='skillFail');assert.equal(fail.length,1);assert.equal(fail[0].label,'能量不足 · 3/'+Y.SKILLS.shensuo.cost);assert.equal(p.energy,3);
  p.energy=100;assert.ok(m.useSkill(p,0));p.skillCd=0;p.energy=0;assert.ok(Y.skillRecastReady(m,p,'shensuo'));assert.ok(m.useSkill(p,0));assert.equal(p.energy,0);
 }
});
test('mashing cannot reset a swing and each accepted whiff costs stamina plus recovery',()=>{
 for(const mode of ['2d','3d']){
  const m=Y.createMatch({courtMode:mode}),p=m.players[0];m.phase='rally';m.shuttle.live=false;
  m.beginSwing(p,'clear');const swing=p.swing,after=p.stamina;m.beginSwing(p,'smash');assert.equal(p.swing,swing);assert.equal(p.stamina,after);
  for(let i=0;i<1200;i++){m.inputs[0].presses.push({btn:'clear'});m.step(Y.C.DT);}
  assert.ok(m.events.filter(e=>e.type==='swing').length<=23);assert.ok(p.stamina<60);
  const rest=Y.createMatch({courtMode:mode}),q=rest.players[0];rest.phase='rally';q.stamina=40;
  for(let i=0;i<120;i++)rest.updatePlayer(q,Y.C.DT);assert.ok(q.stamina>48.4&&q.stamina<48.6);
 }
});
test('higher contact creates a faster legal downward smash in both court modes',()=>{
 for(const mode of ['2d','3d']){
  const shoot=h=>{const m=Y.createMatch({courtMode:mode}),p=m.players[0];p.x=-3.6;p.y=h-2.2;p.onGround=false;Object.assign(m.shuttle,{x:-3,y:h,z:.2});const shot=m.resolveShot(p,'smash',1,false);return {shot,path:mode==='3d'?Y.simulate3D({...m.shuttle,...shot,netHit:false},null,false):Y.simulate(-3,h,shot.vx,shot.vy,6,true)};};
  const low=shoot(2.5),high=shoot(3.8),speed=s=>Math.hypot(s.vx,s.vy,s.vz||0);
  assert.equal(high.shot.type,'smash');assert.ok(speed(high.shot)>speed(low.shot)*1.1);assert.ok(high.shot.vy<0);assert.ok(!high.path.netHit);assert.ok(high.path.landX>0&&high.path.landX<6.7);
 }
});
test('browser Foley and native impact samples match and have bounded peaks without gameplay RNG',()=>{
 const old=Math.random;Math.random=()=>{throw Error('audio touched gameplay RNG');};
 try{for(const kind of ['touch','hit','perfect','power','kill','mishit']){
  const data=Foley.render(kind,0);assert.deepEqual(data,EFFECTS[kind].samples);assert.ok(Math.max(...data)<.91);assert.ok(data[0]===0);assert.ok(data.at(-1)===0);
 }}finally{Math.random=old;}
});
