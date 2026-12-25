'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness'),{YY:Y}=require('../server/rooms');
const plain=v=>JSON.parse(JSON.stringify(v));
test('completed battle records actual character, score and statistics once and survives story reset and cloud cleaning',()=>{
 const h=loadGame();try{const {app:a,YY}=h;YY.Profile.unlock('char','miaomiao');assert.ok(YY.Profile.choose('char','miaomiao'));a.startQuick();const m=a.match;m.phase='over';m.winner=0;m.score=[7,3];m.stats[0].hits=12;m.stats[0].perfect=5;
 a.showResult(m);a.showResult(m);let b=YY.Profile.d.battles;assert.equal(b.total,1);assert.equal(b.wins,1);assert.equal(b.characters.miaomiao.wins,1);assert.equal(b.history[0].perfect,5);assert.ok(b.history[0].at>1700000000000);assert.deepEqual(plain(b.history[0].score),[7,3]);
 const save=YY.CloudSave.clean(a.account.capture());assert.deepEqual(plain(save.profile.battles),plain(b));YY.Profile.resetStory();assert.equal(YY.Profile.d.battles.total,1);
 a.mode='practice';a.resultShown=false;a.showResult(m);assert.equal(YY.Profile.d.battles.total,1);
 }finally{h.app.destroy();}
});
test('battle history is bounded without losing lifetime character win rates, invalid records are discarded',()=>{
 const h=loadGame();try{const p=h.YY.Profile;for(let i=0;i<95;i++)p.recordBattle({char:i%2?'miaomiao':'dingding',opponent:'对手',mode:'ai',court:'2d',won:i%2===1,score:[i%2?7:2,i%2?2:7],at:1700000000000+i,seconds:60,perfect:3,hits:8,longest:9});
 assert.equal(p.d.battles.total,95);assert.equal(p.d.battles.history.length,80);assert.equal(p.d.battles.characters.miaomiao.wins,47);assert.equal(p.d.battles.characters.dingding.wins,0);
 const raw=plain(p.d);raw.battles.history.unshift({char:'invalid',score:[NaN,0]});raw.battles.characters.dingding={total:4,wins:999};const clean=p.clean(raw).battles;assert.equal(clean.characters.dingding.wins,4);assert.equal(clean.history.length,79);
 }finally{h.app.destroy();}
});
for(const side of[0,1])for(const btn of['clear','drop','smash'])test(`2D seat ${side}: ${btn} manual face control changes real landing while preserving shot family`,()=>{
 const m=new Y.Match(),p=m.players[side];m.phase='rally';p.x=p.side*3;p.y=1;p.onGround=false;Object.assign(m.shuttle,{x:p.x+p.dir*.4,y:3.1,live:true,held:false,lastHitter:1-side});
 const lands=[];let type;
 for(const aim of[-1,1]){p.swing=null;p.cooldown=0;m.handlePress(p,{btn,aim:{x:0,y:aim}});const shot=m.resolveShot(p,btn,1,false);if(type)assert.equal(shot.type,type);type=shot.type;const sim=Y.simulate(m.shuttle.x,m.shuttle.y,shot.vx,shot.vy,6,false,false,m.physEnv());assert.ok(!sim.netHit);assert.ok(Number.isFinite(sim.landX));lands.push(p.dir*sim.landX);}
 assert.ok(lands[1]-lands[0]>.4,`${lands}`);
});
test('2D early feint changes one racket face without resetting swing clock or cancelling recovery',()=>{
 const m=new Y.Match(),p=m.players[0];m.phase='rally';m.handlePress(p,{btn:'clear'});p.swing.t=.035;const spent=p.spent;
 m.handlePress(p,{btn:'smash'});assert.equal(p.swing.btn,'smash');assert.equal(p.swing.t,.035);assert.equal(p.swing.feinted,true);assert.ok(p.spent>=spent);
 m.handlePress(p,{btn:'drop'});assert.equal(p.swing.btn,'smash');p.swing.hit=true;m.handlePress(p,{btn:'drop'});assert.equal(p.swing.btn,'smash');
});
test('clone mirrors manual depth and early feint, while device returns ignore the held racket face',()=>{
 const m=new Y.Match({skills:[Y.skillSet('lu',['fuzhi','jieli']),null]}),p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;
 m.useSkill(p,p.kit.act.indexOf('fuzhi'));const clone=m.entOf('clone',0);clone.warm=0;
 m.handlePress(p,{btn:'clear',aim:{x:0,y:1}});assert.equal(clone.sw.aim.y,1);
 p.swing.t=.035;m.handlePress(p,{btn:'drop',aim:{x:0,y:-1}});assert.equal(clone.sw.btn,'drop');assert.equal(clone.sw.aim.y,-1);assert.equal(clone.sw.feinted,true);
 const resolve=m.resolveShot;let options;m.resolveShot=function(...args){options=args[4];return resolve.apply(this,args);};
 Object.assign(m.shuttle,{x:-2.5,y:2.6,live:true,held:false,lastHitter:1});m.deviceReturn(p,'clear',1,'fanshe');assert.equal(options.device,true);
});
test('native tap stays immediate, swipe mode releases chosen depth once and cancels safely',()=>{
 const h=loadGame();try{const a=h.app;a.startQuick();a.ais=[];a.match.phase='rally';a.match.shuttle.live=false;
 a.settings.shotControl='swipe';a.ui.layoutControls();const c=a.ui.controls.find(b=>b.action==='clear');h.touch('Start',[[91,c.x,c.y]]);assert.equal(a.input.ctrls[0].queue.length,0);h.touch('Move',[[91,c.x,c.y-50]]);h.touch('End',[[91,c.x,c.y-50]]);const q=a.input.ctrls[0].drain();assert.equal(q.length,1);assert.ok(q[0].aim.y>.5);
 h.touch('Start',[[92,c.x,c.y]]);h.touch('Cancel',[[92,c.x,c.y]]);assert.equal(a.input.ctrls[0].queue.length,0);
 a.settings.shotControl='tap';a.ui.layoutControls();const tap=a.ui.controls.find(b=>b.action==='clear');h.touch('Start',[[93,tap.x,tap.y]]);assert.equal(a.input.ctrls[0].queue.length,1);
 assert.equal(h.YY.CloudSave.settings({shotControl:'swipe'}).shotControl,'swipe');
 }finally{h.app.destroy();}
});
test('turning jump rotates the actual skeleton, keeps hand contact exact, and clears on landing',()=>{
 const h=loadGame();try{const Y=h.YY,m=new Y.Match({skills:[Y.skillSet('miaomiao',['jieli_jump','dianbu']),null]}),p=m.players[0];m.phase='rally';m.shuttle.live=false;p.energy=100;m.useSkill(p,p.kit.act.indexOf('jieli_jump'));for(let i=0;i<48;i++)m.step(Y.C.DT);
 assert.ok(p.cnt.nv.turnAngle>2);const turned=Y.charPose(p,.3),base=Y.charPose({...p,cnt:{}},.3);assert.ok(Math.abs(turned.F1[0]-base.F1[0])>.4);
 const sn=JSON.parse(JSON.stringify(require('../server/rooms').YY.snapshot(m,[],1))),v=new Y.GuestView();v.push(sn,1);v.update(1.1);assert.equal(v.players[0].cnt.nv.turnAngle,p.cnt.nv.turnAngle);
 p.swing={t:.11,btn:'clear',kind:'over',dur:.3,hit:true,style:'clear',contact:{x:p.x+.5,y:p.y+1.8,t:.11}};const head=Y.racketHead(Y.charPose(p,.4));const hit=[p.x+p.dir*head[0],p.y+head[1]];assert.ok(Math.hypot(hit[0]-p.swing.contact.x,hit[1]-p.swing.contact.y)<.001);
 for(let i=0;i<320;i++)m.step(Y.C.DT);assert.equal(p.cnt.nv.turnAngle,undefined);
 }finally{h.app.destroy();}
});
test('profile tabs and all concise skill pages render for guest and logged player without counterplay text',()=>{
 const h=loadGame();try{const a=h.app;a.show('account');for(const tab of['overview','history','characters']){a.ui.accountTab=tab;a.ui.draw();}a.account.token='test';a.account.user={id:'YY1234567890ABCDEF',nickname:'测试玩家'};a.ui.draw();
 for(const mode of['2d','3d'])for(const id of Object.keys(h.YY.SKILLS)){const s=h.YY.skillDescription(id,mode);assert.ok(s.desc.length>10);assert.equal(s.detail||'','');a.ui.openSkillInfo(id);a.ui.info.mode=mode;h.texts.length=0;a.ui.draw();assert.ok(!h.texts.some(t=>/对手应对：|^应对$|破解：/.test(t)));}
 }finally{h.app.destroy();}
});
