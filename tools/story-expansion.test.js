'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {loadGame}=require('./wechat-test-harness');
const root=path.resolve(__dirname,'..');
function unlock(h,id){for(const st of h.YY.STAGES){h.YY.Profile.setStars(st.id,1);if(st.id===id)break;}}
function go(h,id,type,ordinal=0){
 unlock(h,id);const a=h.app,st=h.YY.stage(id);a.startStage(id);
 const steps=st.steps.map((step,i)=>({step,i})).filter(v=>v.step.t===type),at=steps[ordinal];assert.ok(at,id+' '+type);
 a.story.i=at.i;a.story.resume=null;a.runStep();return at.step;
}
function point(a,winner){a.match.score[winner]++;a.match.emit({type:'point',winner,loser:1-winner,kind:'winner',inB:true});}
function completeMinigame(a){
 const v=a.storyGame;v.start();
 if(v.game==='stringing'){for(let i=0;i<v.pulls;i++){v.action('thread');v.action('pull',true);v.update(((v.step.tension||24)-18)/(v.step.pressure?5.5:4.6));v.action('pull',false);}v.action('pull',true);v.update(.6);v.action('pull',false);}
 if(v.game==='sorting')for(let i=0;i<100&&!v.done;i++)v.action(v.feather.type);
 if(v.game==='baozi')for(let i=0;i<5000&&!v.done;i++){if(v.ball){const target=[255,480,705][v.ball.lane];if(v.x<target-100)v.action('right');if(v.x>target+100)v.action('left');if(v.ball.t<-.2)v.action('jump');}v.update(.05);}
 if(v.game==='stealth'){v.action('ruibao');v.action('houzi');for(let i=0;i<4000&&!v.done;i++){if(!v.target)v.pointer('up',{x:866,y:112});v.update(.02);}}
 assert.ok(v.done,v.game+' completes');a.storyGameAction('done');
}

test('screenplay compiles all 59 stages, 24 cards, choices and all original scene/CG masters',()=>{
 const h=loadGame(),Y=h.YY;assert.equal(Y.STORY.length,12);assert.equal(Y.STAGES.length,59);assert.equal(Y.CARDS.length,24);
 assert.equal(new Set(Y.STAGES.map(s=>s.id)).size,59);
 assert.equal(Y.STORY_SOURCE_HASH,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'STORY_SCRIPT_V3.md'))).digest('hex'));
 const used=new Set();let lines=0;
 for(const st of Y.STAGES){assert.ok(st.steps.length>=2);for(const id of [...st.knowledge,...st.rewards.cards])assert.ok(Y.card(id));
  for(const step of st.steps){if(step.scene)assert.ok(Y.SCENES[step.scene],step.scene);for(const line of step.lines||[]){lines++;assert.ok(line[1].length);if(line[4]?.cg){used.add(line[4].cg);assert.ok(Y.STORY_CGS[line[4].cg]);}}}
 }
 assert.ok(lines>1400);assert.equal(Object.keys(Y.STORY_CGS).length,12);assert.equal(used.size,12);
 for(const [id,art]of Object.entries({...Y.STORY_ART,...Y.STORY_CGS})){
  assert.ok(art.shapes.length>20,id);assert.ok(fs.existsSync(path.join(root,'assets/story/sixteen',id+'.svg')),id);
 }
 for(const c of Y.CARDS)assert.ok(Y.STAGES.some(s=>s.rewards.cards.includes(c.id)),c.id);
 assert.deepEqual([...Y.Profile.d.chars],['dingding','zhuzhu','sun','dong','pupil','linyu','muqiu','xiaoguan']);h.app.destroy();
});

test('four tactile games have winnable goals, penalize errors and preserve completed snapshots',()=>{
 const h=loadGame(),Y=h.YY,a=h.app;
 for(const [stage,kind]of [['0-1','stringing'],['1-1','baozi'],['6-3','sorting'],['5-1','stealth']]){
  go(h,stage,'minigame');assert.equal(a.storyGame.game,kind);const game=a.storyGame;completeMinigame(a);assert.equal(a.stepRes.win,true);
  const restored=new Y.StoryGame(game.step,game.snapshot());assert.equal(restored.done,true);assert.equal(restored.started,true);
 }
 const string=new Y.StoryGame({game:'stringing',tension:24});string.start();string.action('thread');string.action('pull',true);string.update(3);string.action('pull',false);assert.equal(string.n,0);assert.equal(string.errors,1);
 const sort=new Y.StoryGame({game:'sorting'});sort.start();sort.action('waste');assert.equal(sort.n,0);assert.equal(sort.errors,1);sort.action('left');assert.equal(sort.n,1);
 h.app.destroy();
});

test('native touch can hold and release tension across redraws; progress and completion resume after reload',()=>{
 const h=loadGame(),a=h.app;go(h,'0-1','minigame');h.frames();h.click('storygame-start');h.click('storygame-thread');
 a.ui.draw();const b=a.ui.buttons.find(b=>b.id==='storygame-pull'),p=[b.x+b.w/2,b.y+b.h/2];
 h.touch('Start',[[81,...p]]);h.frames(78);h.touch('End',[[81,...p]]);h.frames();assert.equal(a.storyGame.n,1);assert.equal(a.storyGame.holding,false);
 const storage=h.storage;a.destroy();const r=loadGame({storage});r.app.startStage('0-1');assert.equal(r.app.screen,'minigame');assert.equal(r.app.storyGame.n,1);
 const v=r.app.storyGame;v.start();for(let i=1;i<v.pulls;i++){v.key('Space',true);v.key('Space',false);v.key('Space',true);v.update(6/4.6);v.key('Space',false);}v.key('Space',true);v.update(.6);v.key('Space',false);r.app.updateStoryGame(0);assert.equal(v.done,true);
 r.app.destroy();const done=loadGame({storage});done.app.startStage('0-1');assert.ok(done.app.storyGame.done);done.click('storygame-done');assert.equal(done.app.screen,'step');done.app.destroy();
});

test('stealth light sends an exposed player back to cover; the exit requires both teammates',()=>{
 const h=loadGame(),v=new h.YY.StoryGame({game:'stealth'});v.start();v.lastCover={x:91,y:389};
 v.player={x:660,y:365};v.t=0;v.update(.01);assert.equal(v.errors,1);assert.deepEqual({...v.player},{x:91,y:389});
 v.player={x:866,y:112};v.update(.01);assert.equal(v.done,false);v.action('ruibao');v.action('houzi');v.player={x:866,y:112};v.update(.01);assert.equal(v.done,true);h.app.destroy();
});

test('exploration requires every clue and resumes discovered objects after a reload',()=>{
 const h=loadGame(),a=h.app,step=go(h,'1-4','inspect');a.finishInspect();assert.equal(a.screen,'inspect');a.inspectItem(step.items[0].id);a.inspectItem(step.items[0].id);assert.equal(a.activity.found.length,1);
 const storage=h.storage;a.destroy();const r=loadGame({storage});r.app.startStage('1-4');assert.equal(r.app.screen,'inspect');assert.deepEqual([...r.app.activity.found],[step.items[0].id]);
 for(const item of step.items)r.app.inspectItem(item.id);r.app.finishInspect();assert.equal(r.app.stepRes.stars,3);r.app.destroy();
});

test('dialogue line, personal choices and chosen equipment persist; later branches use the actual choice',()=>{
 const h=loadGame(),Y=h.YY,a=h.app;Y.Profile.unlock('char','xiaohong');Y.Profile.choose('char','xiaohong');Y.Profile.setGear('xiaohong','racket','r_heavy');
 go(h,'2-1','pick');a.quizAnswer(0);a.quizNext();assert.equal(Y.Profile.d.campaign.choices.bow,'white');assert.equal(a.dlg.lines[0][0],'ranran');
 a.dlg.progress=1000;a.dlgAdvance();const index=a.dlg.i,storage=h.storage;a.destroy();
 const r=loadGame({storage});r.app.startStage('2-1');assert.equal(r.app.dlg.i,index);assert.equal(r.YY.Profile.sel.char,'xiaohong');assert.equal(r.YY.Profile.gear('xiaohong').racket,'r_heavy');
 const final=r.YY.stage('11-3').steps.filter(s=>s.when?.choice==='bow');assert.ok(final.length);assert.ok(final.some(s=>r.YY.storyCondition(s.when,r.app.story.ctx)));r.app.destroy();
});

test('ordinary league losses continue through their authored loss branch; critical duels require retries',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;go(h,'8-3','match');a.stepDone({win:false});assert.equal(a.stepRes.canContinue,true);assert.equal(a.story.ctx.lastWin,false);a.stepContinue();
 const text=[];while(a.story){if(a.screen==='dialog'){text.push(...a.dlg.lines.map(l=>l[1]));a.dlgFinish();}else if(a.screen==='knowledge')a.finishKnowledge();else throw Error(a.screen);}
 assert.ok(text.some(t=>t.includes('成绩作废')));assert.ok(!text.some(t=>t.includes('押你那一百包赢了')));
 go(h,'9-4','match');const index=a.story.i;for(let i=0;i<3;i++){a.stepDone({win:false});assert.equal(a.stepRes.canContinue,false);a.stepContinue();assert.equal(a.story.i,index);a.stepRetry();}
 assert.equal(a.match.story.assist,true);assert.equal(Y.Profile.d.campaign.failures['9-4'],3);h.app.destroy();
});

test('exhibition can advance at three points while its hidden victory remains playable',()=>{
 const h=loadGame(),a=h.app;go(h,'3-4','match');const runtime=a.match.story;
 for(let i=0;i<3;i++)point(a,0);assert.equal(runtime.progressReady,true);assert.equal(runtime.done,false);a.continueStoryExhibition();assert.equal(a.stepRes.canContinue,true);assert.equal(a.story.ctx.lastWin,false);
 a.stepRetry();for(let i=0;i<7;i++)point(a,0);assert.equal(a.match.story.done,false);a.stepDone({win:true});assert.equal(a.story.ctx.lastWin,true);assert.match(a.stepRes.main,/预测被打破/);h.app.destroy();
});

test('string durability forces the 6:6 break; the 1996 memory locks smash and reaches 14:14',()=>{
 const h=loadGame(),a=h.app;go(h,'8-4','match');const m=a.match,s=m.story;
 for(let i=0;i<8;i++)m.emit({type:'hit',p:0,shot:'smash'});assert.equal(s.snap,true);assert.deepEqual([...m.score],[6,6]);assert.equal(a.stepRes.win,true);
 go(h,'10-5','match');const old=a.match,p=old.players[0];assert.equal(old.skillsOn,false);assert.deepEqual([...old.score],[13,4]);old.phase='rally';old.emit({type:'hit',p:0,shot:'clear'});old.emit({type:'hit',p:0,shot:'clear'});old.handlePress(p,{btn:'smash'});assert.equal(p.swing,null);old.handlePress(p,{btn:'clear'});assert.ok(p.swing);
 for(let i=0;i<5;i++)point(a,1);assert.deepEqual([...old.score],[14,14]);assert.equal(old.story.done,true);assert.equal(a.stepRes.win,true);h.app.destroy();
});

test('relay changes on lost points, locks Tianchu skills at 5:6 and hands the last point to Dingding',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;for(const c of Y.CHARS)Y.Profile.unlock('char',c.id);go(h,'10-4','relay');
 a.storySetup.lineup=['ruibao','houzi','xiaohong','xingxing','ranran','canglan'];a.finishStorySetup();const m=a.match,s=m.story;
 assert.equal(s.actors[0],'ruibao');point(a,0);assert.equal(s.actors[0],'ruibao');point(a,1);assert.equal(s.actors[0],'houzi');assert.deepEqual([...a.ui.controls.filter(b=>b.skillId).map(b=>b.skillId)],[...Y.Profile.kit('houzi')]);
 for(let i=0;i<4;i++){point(a,0);if(i<3)point(a,1);}
 assert.equal(s.relayPhase,'truth');assert.deepEqual([...m.score],[5,6]);assert.equal(s.actors[0],'tianchu');assert.equal(m.players[0].kit.act.length,0);assert.ok(a.ui.controls.some(b=>b.skillId==='jingxiang'));
 point(a,0);assert.equal(s.relayPhase,'last');assert.deepEqual([...m.score],[6,6]);assert.equal(s.actors[0],'dingding');assert.equal(m.players[0].kit.act.length,2);
 point(a,0);a.stepDone({win:true});assert.equal(a.stepRes.win,true);assert.ok(a.stepRes.goals.slice(1).every(g=>g.ok));h.app.destroy();
});

test('story boss uses the selectable lens kit while the authored truth rally remains intact',()=>{
 const h=loadGame(),a=h.app;go(h,'10-4','relay');a.finishStorySetup();const m=a.match,s=m.story,p=m.players[1];m.phase='rally';s.preview=0;
 assert.equal(p.kit.passive,'lvyue');assert.ok(p.kit.act.includes('sanbu'));p.energy=100;m.useSkill(p,p.kit.act.indexOf('sanbu'));
 const e=m.newcomerEnt(p,'sanbu');assert.equal(e.sid,'sanbu');assert.equal(e.active,undefined);s.relayPhase='truth';s.boss(.01);assert.equal(p.x,5.7);h.app.destroy();
});

test('last rally freezes above the floor; the final feather stays blank and the ending is saved',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;go(h,'10-5','match',1);a.match.rally=16;a.match.emit({type:'hit',p:0,shot:'drop'});assert.equal(a.match.story.frozen,true);assert.equal(a.match.shuttle.live,false);assert.ok(a.match.shuttle.y>Y.C.SHUTTLE_R&&a.match.shuttle.y<.2);
 unlock(h,'11-5');a.startStage('11-5');a.story.i=Y.stage('11-5').steps.length;a.runStep();assert.equal(Y.Profile.d.campaign.ending,true);assert.ok(!Y.Profile.d.campaign.feathers.includes('dingding'));assert.equal(Y.FEATHER_PEOPLE.length,16);h.app.destroy();
});

test('invalid checkpoints and malformed minigame snapshots recover without blocking the new profile',()=>{
 const h=loadGame(),d=JSON.parse(JSON.stringify(h.YY.Profile.d));h.app.destroy();d.campaign.checkpoint={version:1,stage:'99-99',index:1};
 const storage=new Map([['yuyue.sixteen.profile',JSON.stringify(d)]]),r=loadGame({storage});assert.equal(r.YY.Profile.d.campaign.checkpoint,null);
 const game=new r.YY.StoryGame({game:'sorting'},{game:'sorting',n:'bad',errors:-9,bins:{left:'bad',right:-40},player:{x:Infinity,y:-1}});assert.equal(game.n,0);assert.equal(game.errors,0);assert.ok(Number.isFinite(game.player.x));r.app.destroy();
});

test('all new screens and every notebook tab render within phone and tablet safe areas',()=>{
 for(const [width,height]of [[667,375],[844,390],[1024,768]]){
  const h=loadGame({width,height,safe:true}),a=h.app;
  for(const [id,type]of [['0-1','minigame'],['1-4','inspect'],['2-1','pick'],['6-4','match'],['10-4','relay']]){
   go(h,id,type);h.frames();assert.ok(a.ui.buttons.length);for(const b of a.ui.buttons)if(!b.disabled&&b.id!=='dialogue')assert.ok(b.x>=0&&b.x+b.w<=a.ui.W+1,width+' '+b.id);
  }
  for(const tab of ['feathers','clues','gallery']){a.journalTab=tab;a.show('journal');h.frames();assert.ok(a.ui.buttons.some(b=>b.id==='journal-return'));}a.destroy();
 }
});

test('held keyboard repeats neither restart the tension gauge nor sort more than one feather',()=>{
 const h=loadGame(),Y=h.YY,v=new Y.StoryGame({game:'stringing',tension:24});v.start();v.key('Space',true);v.key('Space',true);assert.equal(v.holding,false);v.key('Space',false);v.key('Space',true);v.update(.7);v.key('Space',true);v.update(6/4.6-.7);v.key('Space',false);assert.equal(v.n,1);
 const sort=new Y.StoryGame({game:'sorting'});sort.start();sort.key('KeyA',true);sort.key('KeyA',true);assert.equal(sort.n,1);assert.equal(sort.errors,0);h.app.destroy();
});

test('a fresh screenplay retains old free-battle loadouts and earned titles without importing story progress',()=>{
 const h=loadGame(),Y=h.YY,battle=Y.AIChallenge.empty();battle.wins.normal.canglan=3;
 const old={v:5,chars:['canglan','lingfeng'],stages:{'0-1':3,'9-4':3},cards:['old-card'],loadouts:{canglan:{racket:'r_heavy',string:'s_dur',shoe:'sh_basic',tension:27}},kits:{canglan:['tongyin','huichao']},aiChallenges:battle};h.app.destroy();
 const storage=new Map([['yuyue.profile',JSON.stringify(old)]]),r=loadGame({storage}),p=r.YY.Profile;
 assert.equal(p.stars('0-1'),0);assert.deepEqual([...p.d.chars],['dingding','zhuzhu','sun','dong','pupil','linyu','muqiu','xiaoguan']);assert.equal(p.gear('canglan').racket,'r_heavy');assert.equal(p.gear('canglan').tension,27);assert.deepEqual([...p.kit('canglan')],['tongyin','huichao']);
 assert.equal(r.YY.AIChallenge.wins('normal','canglan'),3);assert.ok(r.YY.AIChallenge.has('first-win'));assert.equal(storage.get('yuyue.profile'),JSON.stringify(old));p.save();r.app.destroy();
 const again=loadGame({storage});assert.equal(again.YY.AIChallenge.wins('normal','canglan'),3);assert.equal(again.YY.Profile.stars('9-4'),0);again.app.destroy();
});

test('autoplay stops at an interactive line, keeps its checkpoint on review, and resumes the rhythm activity',()=>{
 const h=loadGame(),a=h.app,Y=h.YY;
 h.click('battle');h.click('story');h.click('story-stage-start');
 assert.equal(a.dlg.step.intro,true);
 a.updateStoryDialogue(a.dlg.hold);assert.equal(a.dlg.step.intro,undefined);
 a.updateStoryDialogue(a.dlg.hold);
 const anchor=a.dlg.i;
 assert.equal(a.storyDialogueBeat().game,'rhythm');
 a.updateStoryDialogue(60);assert.equal(a.dlg.i,anchor);
 a.dlgBack();assert.equal(a.storyAutoEnabled(),false);assert.equal(Y.Profile.d.campaign.checkpoint.line,anchor);
 h.click('skip');assert.equal(a.dlg.i,anchor);
 h.click('advance');assert.equal(a.screen,'minigame');
 const v=a.storyGame;
 v.update(v.step.intervals[0]*v.clock.target);a.storyGameAction('beat');
 assert.equal(v.n,1);
 const storage=h.storage;a.quit();a.destroy();
 const r=loadGame({storage});
 r.app.resumeStoryCheckpoint();
 assert.equal(r.app.screen,'minigame');assert.equal(r.app.dlg.i,anchor);assert.equal(r.app.storyGame.n,1);
 const beat=r.app.storyGame;
 beat.update(beat.step.intervals[1]*beat.clock.target);r.app.storyGameAction('beat');
 r.click('storygame-done');
 assert.equal(r.app.screen,'dialog');assert.equal(r.app.dlg.i,anchor+1);
 r.app.dlgBack();assert.equal(r.app.storyDialogueBeat(),null,'review does not replay a completed activity');
 r.app.destroy();
});

test('embedded activities support dragging and reading court coverage with retry feedback',()=>{
 const h=loadGame(),Y=h.YY;
 const activity=id=>Y.stage(id).steps.flatMap(step=>step.lines||[]).find(line=>line[4]?.play)[4].play;
 const trace=new Y.StoryBeat(activity('8-1'));
 const points=trace.step.marks.map(([x,y])=>({x:x*960,y:y*480}));
 trace.pointer('down',points[2]);assert.equal(trace.n,0);
 trace.pointer('down',points[0]);trace.pointer('move',points[1]);trace.pointer('up',points[2]);
 assert.equal(trace.done,true);
 const court=new Y.StoryBeat(activity('2-3'));
 assert.deepEqual(Array.from(Y.storyGameControls(court),b=>b.id),['lane0','lane1','lane2']);
 Y.drawStoryGame(h.app.R.ctx,court,0,0,960,480);
 court.action('lane0');assert.equal(court.errors,1);
 court.update(.81);assert.equal(court.n,0);
 for(const stand of court.step.lanes){
  court.action(stand===0?'lane2':'lane0');court.update(.81);
 }
 assert.equal(court.done,true);h.app.destroy();
});

test('dialogue direction changes the camera and actor cue, and character CGs embed the painted assets',()=>{
 const h=loadGame(),Y=h.YY;
 const first=Y.stage('0-1').steps[1];
 assert.equal(Y.storyShot(first,0,'0-1').framing,'blank');
 assert.equal(Y.storyShot(first,1,'0-1').framing,'wide');
 const drawer=Y.stage('4-4').steps.find(step=>step.lines?.[0][1].startsWith('穿线铺后屋'));
 assert.equal(Y.storyShot(drawer,0,'4-4').framing,'detail');
 const arrival=Y.storyShot(first,2,'0-1');
 assert.equal(arrival.focus,'ruibao');assert.equal(arrival.gesture,'startle');
 const rain=Y.stage('7-2').steps[1];
 assert.equal(Y.storyShot(rain,0,'7-2').scene,'rooftop');
 assert.equal(Y.storyShot(rain,8,'7-2').scene,'rooftop-rain');
 for(const cg of ['cg-entry','cg-return','cg-hand','cg-flour']){
  const svg=fs.readFileSync(path.join(root,'assets/story/sixteen',cg+'.svg'),'utf8');
  assert.match(svg,/data:image\/png;base64,/);
 }
 h.app.destroy();
});
