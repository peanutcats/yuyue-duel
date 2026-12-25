'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadGame}=require('./wechat-test-harness');
function unlock(Y,id){for(const st of Y.STAGES){Y.Profile.setStars(st.id,1);if(st.id===id)break;}}
function matchStep(h,id,mode){const Y=h.YY;unlock(Y,id);h.app.setStoryDifficulty(mode);h.app.startStage(id);h.app.story.i=Y.stage(id).steps.findIndex(s=>s.t==='match');h.app.story.resume=null;h.app.runStep();}

test('story gentles competitive matches; challenge preserves full AI while authored memories retain their direction',()=>{
 const h=loadGame(),Y=h.YY,a=h.app;assert.equal(Y.Profile.d.campaign.difficulty,'story');
 const cases=Y.STAGES.flatMap(st=>st.steps.filter(s=>s.t==='match'&&s.as!=='choose').map(step=>({st,step})));
 for(const {st,step}of cases){
  unlock(Y,st.id);a.setStoryDifficulty('story');a.startStage(st.id);a.story.i=st.steps.indexOf(step);a.startChallenge(step);
  const stats=JSON.stringify(a.match.players.map(p=>p.st)),score=[...a.match.score];assert.equal(a.ais[0].L.brain,0);
  if(!step.stable&&!step.gentle)assert.ok(a.ais[0].L.react>Y.AI_LEVELS[step.level].react,st.id);
  a.story.difficulty='challenge';a.startChallenge(step);
  if(!step.gentle&&!step.stable){assert.equal(a.ais[0].L,Y.AI_LEVELS[step.level]);assert.equal(a.ais[0].storySkillInterval,0);}
  if(step.gentle)assert.equal(a.ais[0].storySkillInterval,9999);
  assert.equal(JSON.stringify(a.match.players.map(p=>p.st)),stats);assert.deepEqual([...a.match.score],score);
 }assert.ok(cases.length>20);a.destroy();
});

test('difficulty checkpoints and final stage stars persist independently in the new profile',()=>{
 const h=loadGame(),Y=h.YY,a=h.app;matchStep(h,'0-3','story');const index=a.story.i;a.bestStoryStep(3);a.saveStoryCheckpoint();
 a.setStoryDifficulty('challenge');a.startStage('0-3');assert.equal(a.story.i,0);a.story.i=index;a.bestStoryStep(1);a.saveStoryCheckpoint();
 assert.equal(Y.Profile.d.campaign.best['0-3:'+index],3);assert.equal(Y.Profile.d.campaign.challengeBest['0-3:'+index],1);
 const storage=h.storage;a.destroy();const r=loadGame({storage});r.app.startStage('0-3');assert.equal(r.app.story.i,index);assert.equal(r.app.story.difficulty,'challenge');r.app.completeStorySave();assert.equal(r.YY.Profile.storyStars('0-3','challenge'),1);r.app.destroy();
 const fresh=loadGame();fresh.app.setStoryDifficulty('challenge');fresh.app.startStage('0-1');fresh.app.finishStage();assert.equal(fresh.YY.Profile.stars('0-1'),0);assert.equal(fresh.YY.Profile.storyStars('0-1','challenge'),3);assert.ok(fresh.YY.stageOpen('0-2'));fresh.app.destroy();
});

test('new story skill pacing spaces fresh casts without locking the release of an active skill',()=>{
 const h=loadGame(),Y=h.YY,m=new Y.Match({skills:[Y.skillSet('canglan'),Y.skillSet('xingxing')]}),ai=new Y.AI(m,1,'hard','xingxing');
 ai.storySkillInterval=8;m.phase='rally';m.players[1].energy=100;m.time=1;ai.thinkSkill(true);assert.equal(m.inputs[1].presses.length,0);
 m.time=9;m.shuttle.ctl={k:'orbit',o:1,t:.1,a:1.53,w:4,spun:5,cx:1.72,cy:2.32,r:.57};Object.assign(m.shuttle,Y.moonOrbitPoint(m.shuttle.ctl));ai.storySkillAt=30;ai.thinkSkill(true);assert.ok(m.inputs[1].presses.some(p=>p.btn==='skill'),'already active orbit can release');h.app.destroy();
});

test('each of the 100 skills owns a distinct SVG; native rendering uses the same finite vector paths',()=>{
 const h=loadGame(),Y=h.YY,icons=Y.SkillIcons,ids=[...new Set(Y.CHARS.flatMap(c=>[c.passive,...c.acts]))];assert.equal(ids.length,100);assert.equal(Object.keys(icons.paths).length,ids.length);
 assert.equal(new Set(ids.map(id=>JSON.stringify(icons.paths[id]))).size,ids.length);
 const calls=[],g=new Proxy({},{get:(_,k)=>(...args)=>{calls.push(k);for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n));},set:()=>true});
 for(const id of ids){const svg=icons.svg(id);assert.match(svg,/<svg.*viewBox="0 0 32 32"/);assert.ok(!/script|image|http(?!:\/\/www.w3.org)|foreignObject/.test(svg));
  assert.equal(fs.readFileSync(path.join(__dirname,'../assets/skills',id+'.svg'),'utf8'),svg+'\n');
  assert.ok(icons.draw(g,id,20,20,24));assert.ok(Y.skillOwner(id));
 }
 assert.ok(calls.includes('bezierCurveTo')&&calls.includes('stroke'));
 for(const c of Y.CHARS){h.app.teamPeek=c.id;h.app.show('team');h.frames();h.app.ui.openKitPicker({char:c.id,kit:Y.skillSet(c.id).act});h.frames();h.app.ui.closeKitPicker();}
 h.app.destroy();
});

test('high shuttle and offscreen indicator are drawn after HUD with camera/mirror coordinates and no physical mutation',()=>{
 const h=loadGame(),R=h.app.R,m=h.app.match,Y=h.YY;
 Object.assign(m.shuttle,{live:true,held:false,hide:false,veil:0,x:0,y:6});m.phase='rally';
 R.cam={z:1.08,px:400,py:100,kick:0,fx:0,fy:0,serve:0};R.shx=3;R.shy=-2;
 const pt=R.screenPoint(1,5);assert.ok(Math.abs(pt.x-(R.sx(1)*1.08+400*(-.08)+3))<1e-8);
 const events=[],g=R.ctx,oldHud=R.drawScoreboard,oldBall=R.drawShuttle,oldText=g.fillText;
 R.drawScoreboard=function(...args){events.push('hud');return oldHud.apply(this,args)};
 R.drawShuttle=function(...args){events.push('ball');return oldBall.apply(this,args)};
 g.fillText=function(text,...args){if(String(text).endsWith('米'))events.push('indicator');return oldText.call(this,text,...args)};
 for(const mirror of [false,true])for(const y of [5.7,12]){R.mirror=mirror;m.shuttle.y=y;const before=JSON.stringify(m.shuttle);events.length=0;R.draw(m,{},0);
  assert.equal(JSON.stringify(m.shuttle),before);assert.ok(events.indexOf('hud')>=0);assert.ok(Math.max(events.lastIndexOf('ball'),events.lastIndexOf('indicator'))>events.indexOf('hud'));
 }
 // 隐身及停电模式不能被顶部补画泄露。
 events.length=0;m.shuttle.hide=true;R.drawHighShuttle(g,m);assert.equal(events.length,0);
 h.app.destroy();
});

function arena(Y,id,act){const m=new Y.Match({skills:[{passive:Y.char(id).passive,act},Y.skillSet('lingfeng')]}),p=m.players[0];m.phase='rally';p.energy=0;m.shuttle.live=false;m.events.length=0;return {m,p,o:m.players[1]};}
function hit(m,p,type='clear',q=.8,ctx={}){Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,selfToss:-1,netHit:false,x:p.x+p.dir*.6,y:2,vx:p.dir*8,vy:4,lastHitter:1-p.idx});m.afterHit(p,{type,vx:p.dir*8,vy:4},q,ctx);}

test('all passives remain usable with every legal pair of current active skills',()=>{
 const h=loadGame(),Y=h.YY;
 for(const c of Y.CHARS)for(const act of [[c.acts[0],c.acts[1]],[c.acts[0],c.acts[2]],[c.acts[1],c.acts[2]]]){
  const {m,p,o}=arena(Y,c.id,act);const passive=c.passive;
  switch(passive){
   case 'suxieben':{
     p.energy=0;o.vx=-o.dir*2;m.handlePress(p,{btn:'sketch'});
     assert.equal(p.cnt.sketch.heading,'retreat');assert.equal(p.energy,0);break;
   }
   case 'jiyao':{
    const id=act.includes('tianan')?'tianan':'fanlun';
    Object.assign(m.shuttle,{live:true,held:false,selfToss:0,tossSkill:id,lastHitter:0,vx:4,vy:6});
    p.swing={btn:'drop',t:Y.C.SW_SWEET};m.afterHit(p,{type:'drop'},.8,{});
    assert.ok(m.events.some(e=>e.type==='skillProc'&&e.id==='jiyao'));break;
   }
   case 'wuhou':p.swing={btn:'clear',t:Y.C.SW_SWEET};hit(m,p);assert.deepEqual([...p.cnt.garden.notes],['C']);assert.ok(m.mods(p).shot>1);break;
   case 'kejian':m.schoolSuccess(p,act[0]);m.schoolSuccess(p,act[1]);assert.equal(p.energy,6);assert.equal(p.cnt.school.rewards,1);break;
   case 'yihan':m.skPointEnd(p.x,1,0,'winner');assert.ok(m.entOf('foot',0));break;
   case 'dishui':hit(m,p);assert.equal(m.entsOf('drop',0).length,1);break;
   case 'biaochi':{const snap=Y.skPack(m);assert.ok(JSON.stringify(snap).includes('biaochi'));assert.ok(Y.SkillIcons.paths.biaochi);break;}
   case 'hudie':p.x=-1.5;m.shuttle.crossedNet=true;hit(m,p,'net');m.shuttle.x=.1;m.shuttle.crossedNet=true;m.skStep(Y.C.DT);assert.ok(m.entOf('bow',0));break;
   case 'zheteng':{const before=p.energy;m.zheteng(p,'完成回球');m.zheteng(p,'重复');assert.equal(p.energy,before+6);break;}
   case 'yekong':{hit(m,p);hit(m,p);assert.equal(m.events.filter(e=>e.type==='skillProc'&&e.id==='yekong').length,1);assert.equal(p.cnt.starCount,0);break;}
   case 'jixie':{const k=act.includes('youyou')?'yoyo':'pole',e=m.addEnt(k,0,-3,1,4,{ph:2});p.buff[k==='pole'?'shensuo':'youyou']=1;m.startRecall(p,1,e);m.inputs[0].move=-1;m.updatePlayer(p,Y.C.DT);assert.equal(p.energy,6);assert.ok(!m.entOf(k,0));break;}
   case 'liansha':m.skPointEnd(o.x,0,1,'winner');m.skPointEnd(o.x,0,1,'winner');assert.equal(p.energy,3);break;
   case 'rizhi':Object.assign(m.shuttle,{live:true,lastHitter:1,x:4,y:4,vx:-6,vy:0,shot:'clear'});m.judgeWhiff(p);assert.ok(p.cnt.log);hit(m,o,'clear');assert.ok(m.events.some(e=>e.tip&&e.id==='rizhi'));break;
   case 'qiandao':hit(m,o);assert.equal(m.entsOf('sign',0).length,1);break;
   case 'jihui':{assert.equal(p.market.coins,500);hit(m,p);assert.ok(p.market.coins>500);m.marketGain(p,800-p.market.coins);assert.equal(p.market.tier,3);assert.ok(m.events.some(e=>e.id==='jihui'));break;}
   case 'canying':m.shuttle.live=false;m.inputs[0].move=1;for(let i=0;i<24;i++)m.updatePlayer(p,Y.C.DT);m.inputs[0].move=0;for(let i=0;i<24;i++)m.updatePlayer(p,Y.C.DT);assert.ok(m.entOf('shadow',0),'normal deceleration must leave a shadow');break;
   case 'kandong':for(const type of ['clear','drop','clear']){Object.assign(m.shuttle,{live:true,held:false,lastHitter:1,crossedNet:true,selfToss:-1,netHit:false});m.afterHit(p,{type},.8,{});m.shuttle.crossedNet=true;m.teacherCommit();}assert.equal(p.cnt.teacher.layers,2);break;
   case 'shihua':for(const y of [1,2,3]){Object.assign(m.shuttle,{y});m.skAfterHit(p,{type:'clear'},.8,{});}assert.equal(p.cnt.nv.fossilCount,1);break;
   case 'dingzhou':hit(m,p);m.inputs[0].move=1;for(let i=0;i<100;i++)m.updatePlayer(p,Y.C.DT);assert.ok(p.cnt.nv.spin>=1);break;
   case 'gongxiu':{
     p.stamina=30;
     Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.6,y:2.2,vx:-p.dir*18,vy:-1,lastHitter:1,crossedNet:true,netHit:false,ctl:null,selfToss:-1});
     p.swing={btn:'clear',t:Y.C.SW_SWEET,style:'clear',dur:.45};
     m.doHit(p,p.swing,.03,m.reachFor(p));assert.equal(p.cnt.nv.pressureRest,1);assert.ok(p.cnt.nv.pressure>.5);assert.ok(p.swing.dur<.45);break;
   }
   case 'lvyue':{
     p.x=-3;
     const play=()=>{Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.6,y:2.2,vx:-p.dir*3.4,vy:.7,lastHitter:1,crossedNet:true,netHit:false,ctl:null,selfToss:-1});m.hitCount++;m.rePred();m.skStep(Y.C.DT);
       p.swing={btn:'clear',t:Y.C.SW_SWEET,style:'clear',dur:.4};m.doHit(p,p.swing,0,m.reachFor(p));p.swing=null;};
     play();assert.equal(p.cnt.nv.frames,1);assert.ok(p.cnt.nv.film.deep.speed>0);
     m.cast(p,act[0]);play();assert.equal(p.cnt.nv.filmRefunds,1);assert.equal(p.cnt.nv.frames,0);break;
   }
   case 'qiuyou': {
     const play=type=>{Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1,lastHitter:1,x:p.x+p.dir*.6,y:2.2,vx:-p.dir*10,vy:0,speed:10});const shot={type,vx:p.dir*10,vy:8},ctx={incomingSpeed:10};m.skShot(p,shot,ctx);Object.assign(m.shuttle,shot);m.afterHit(p,shot,.9,ctx);};
     play('clear');p.x-=p.dir*1.5;play('clear');play('drop');assert.equal(p.cnt.club.hot,true);break;
   }
   case 'moyun': case 'guance': {
     const target=passive==='guance'?1:3;
     for(let n=0;n<target;n++){
       Object.assign(m.shuttle,{live:true,held:false,crossedNet:true,netHit:false,ctl:null,selfToss:-1,lastHitter:1,x:p.x+p.dir*.6,y:passive==='qiuyou'?(n===0?1.2:3.2):2.2,vx:-p.dir*20,vy:0,speed:20});
       const shot={type:passive==='moyun'&&n%2?'drop':passive==='qiuyou'&&n>0?'smash':'clear',vx:p.dir*10,vy:8},ctx={incomingSpeed:20};m.skShot(p,shot,ctx);Object.assign(m.shuttle,shot);m.afterHit(p,shot,.9,ctx);
     }
     assert.ok(m.events.some(e=>e.type==='skillProc'&&e.id===passive));break;
   }
   case 'hecai': {
     m.cast(p,act[0]);m.cast(p,act[1]);
     assert.ok((p.cnt.circus?.encore||0)>=1);assert.ok(m.events.some(e=>e.type==='skillProc'&&e.id==='hecai'));break;
   }
   default:assert.fail('Unverified passive '+passive);
  }
 }
 h.app.destroy();
});

test('stars charge independently of the gate and cannot be farmed with serve, self toss or device returns',()=>{
 const h=loadGame(),Y=h.YY,{m,p}=arena(Y,'xingxing',['yueliang','zhongli']);
 for(const ctx of [{serve:true},{device:true},{ownSide:true},{skill:'zipao'},{skill:'meida'},{skill:'huiguo'}])hit(m,p,'clear',.8,ctx);
 assert.equal(p.cnt.starCount||0,0);assert.equal(m.events.filter(e=>e.id==='yekong').length,0);
 hit(m,p);m.resetPoint(false);m.phase='rally';hit(m,p);assert.equal(m.events.filter(e=>e.id==='yekong').length,1);h.app.destroy();
});

test('mechanical return expires with its actual device and cannot be reset or rewarded twice',()=>{
 const h=loadGame(),Y=h.YY,{m,p}=arena(Y,'dingding',['youyou','shensuo']);
 const e=m.addEnt('yoyo',0,-3,1,4,{ph:1,dx:p.dir});m.yoyoBack(p,e);const pending=p.cnt.recall;m.yoyoBack(p,e);assert.equal(p.cnt.recall,pending);
 m.dropEnt(e);m.inputs[0].move=-1;m.updatePlayer(p,Y.C.DT);assert.equal(p.energy,0);assert.equal(p.cnt.recall,null);
 const e2=m.addEnt('pole',0,-3,1,4,{ph:2});p.buff.shensuo=1;m.startRecall(p,1,e2);m.updatePlayer(p,Y.C.DT);m.startRecall(p,1,e2);m.updatePlayer(p,Y.C.DT);assert.equal(p.energy,6);h.app.destroy();
});

test('passive dependencies reference only the owner’s current skills and cover all three loadouts',()=>{
 const h=loadGame(),Y=h.YY;
 for(const c of Y.CHARS){const deps=Y.SKILLS[c.passive].dependsOn||[];
  for(const id of deps){assert.ok(c.acts.includes(id),c.id+' obsolete '+id);assert.ok(Y.SKILLS[id]&&!Y.SKILLS[id].passive);}
  if(deps.length)for(let omit=0;omit<3;omit++)assert.ok(c.acts.filter((_,i)=>i!==omit).some(id=>deps.includes(id)));
 }
 assert.equal(Y.SKILLS.yekong.dependsOn,undefined);h.app.destroy();
});

test('the sign-in passive and automatic prediction use the same three recorded shots',()=>{
 const h=loadGame(),Y=h.YY,{m,p,o}=arena(Y,'laochen',['yati','yueqiu']);
 m.history[1]=['clear','clear','clear'];m.addEnt('sign',0,3,0,99,{cat:'drop'});m.addEnt('sign',0,4,0,99,{cat:'drop'});m.addEnt('sign',0,2,0,99,{cat:'clear'});
 assert.equal(m.habitFront(o),1);h.app.destroy();
});

test('fake shuttles retain identical visibility over the scoreboard',()=>{
 const h=loadGame(),a=h.app,Y=h.YY,m=a.match,R=a.R;
 m.phase='rally';Object.assign(m.shuttle,{live:true,held:false,x:2,y:6,vx:-2,vy:1});m.addEnt('fake',0,-2,6,1,{vx:2,vy:1,kind:'clear'});
 const seen=[],original=R.drawHighShuttle;R.drawHighShuttle=function(ctx,match,s=match.shuttle,...args){seen.push(s.x);return original.call(this,ctx,match,s,...args)};
 R.draw(m,{},0);assert.ok(seen.includes(2)&&seen.includes(-2));h.app.destroy();
});

test('continue from the journal restores the checkpoint difficulty rather than restarting in the selected mode',()=>{
 const h=loadGame();matchStep(h,'0-3','challenge');h.app.saveStoryCheckpoint();h.app.setStoryDifficulty('story');h.app.resumeStoryCheckpoint();
 assert.equal(h.app.story.difficulty,'challenge');assert.equal(h.app.story.i,h.YY.stage('0-3').steps.findIndex(s=>s.t==='match'));assert.equal(h.YY.Profile.d.campaign.difficulty,'challenge');h.app.destroy();
});
