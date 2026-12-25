'use strict';
const {lessons:LESSONS,openingRally,longRacket,staminaPlan,CourtLesson}=require('./court-lessons');
const {gearLesson}=require('./court-gear');
const {VENUE}=require('./onboarding');
const RECIPES={nuoxiang:{type:'drop',depth:'mid'},gaifeng:{type:'drive',depth:'mid'},jiebi:{type:'clear',depth:'back'},tianan:{type:'drop',depth:'front'},jiaoyan:{type:'drive',depth:'mid'},fanlun:{type:'drop',depth:'mid'},luchao:{type:'drop',depth:'mid'},qianhua:{type:'clear',depth:'mid'},xingyin:{type:'clear',depth:'back'},yuyue:{type:'smash',depth:'mid'},hongxian:{type:'net',depth:'front'},jiewang:{type:'net',depth:'front'},tangqiu:{type:'net',depth:'front'},dixia:{type:'net',depth:'front'},shensuo:{type:'drop',depth:'mid'},xuanpai:{type:'drive',depth:'mid'},youyou:{type:'drop',depth:'mid'},jindou:{type:'clear',depth:'mid'},tafeng:{type:'clear',depth:'mid'},jieli_jump:{type:'clear',depth:'mid'},yimo:{type:'clear',depth:'mid'}};
module.exports=function install(a,Y){
 a.academyLessons=LESSONS;
 a.academyCore=LESSONS.filter(lesson=>!lesson.advanced);
 const old={};for(const k of['reset','tick','restart','quit','startAI','cleanQuick','recordAIResult','handleEvent','finishTactics','render','isTraining'])old[k]=a[k];
 const tiers=require('./ai-2d');a.ai2dTiers=tiers.TIERS;
 a.cleanQuick=function(q){const v=old.cleanQuick.call(this,q);if(this.settings.courtMode!=='3d'&&!q)v.level='easy';return v;};
 a.reset=function(){
  this.academy=null;
  this.academyResult=null;this.suggestedLesson=null;
  this.warmup=false;
  this.academyMatch=false;
  this.academyMatchBack=null;
  this.academyMatchOpponent=null;
  this.academySpecialty=false;
  return old.reset.call(this);
 };
 a.startAI=function(level,setup,rules){old.startAI.call(this,level,setup,rules);if(this.match.courtMode==='3d'||!tiers.TIERS[this.level])return;
  Y.Journey.begin(this.match,{hero:this.match.battleMeta.chars[0],rival:this.match.battleMeta.chars[1],level:this.level,venue:this.R.venueId});
  if(this.match.tournament)return;
  this.ais.forEach(ai=>tiers.configureQuick(ai,this.level));
  const t=tiers.TIERS[this.level];this.R.showBanner(t.name,'','#ffcf4a',1.4);
 };
 a.recordAIResult=function(m){
  if(this.warmup)return null;
  const result=old.recordAIResult.call(this,m);
  if(m===this.match){
   if(result&&m.courtMode!=='3d')result.journey=Y.Journey.finish(m,result);
   if(this.academyMatchBack==='courtGuide'&&m.winner>=0)this.finishGuideMatch();
  }
  return result;
 };
 a.handleEvent=function(e,m){if(m===this.match&&this.mode==='ai'&&m.courtMode!=='3d')Y.Journey.event(m,e);return old.handleEvent.call(this,e,m);};
 a.tick=function(dt,capture=true,now){
  const run=this.academy,pr=this.practice;
  if(run&&!run.skill&&pr.gate==='position'){
    if(capture)this.R.capture(this.match);
    pr.positionPlayer(dt);
    for(const e of this.match.events.splice(0))this.handleEvent(e,this.match);
    if(pr.gate!=='position')this.ui.layoutControls();
    return;
  }
  if(run&&!run.skill&&!pr.allowTick(this.ctrlFor[0],dt))return;
  old.tick.call(this,dt*(run?.slow ? .65 : 1),capture,now);
  if(this.mode==='ai'&&this.match?.courtMode!=='3d')Y.Journey.event(this.match,{type:'flight'});
  if(run&&run===this.academy){
    if(pr.done&&!run.finished)this.finishAcademy();
    else if(!run.skill && (run.controlStep!==pr.step || pr.gate==='position')){run.controlStep=pr.step;this.ui.layoutControls();}
  }
 };
 a.render=function(dt,now){const draw=this.R.drawPracticeHUD;if(this.academy)this.R.drawPracticeHUD=()=>{};try{return old.render.call(this,dt,now);}finally{this.R.drawPracticeHUD=draw;}};
 a.startLesson=function(id,index=0,intro=false,elective=false){
  let lesson=LESSONS.find(l=>l.id===id);
  if(elective&&id==='stamina')lesson=staminaPlan;
  if(elective&&id==='gear')lesson=gearLesson;
  if(id===longRacket.id)lesson=longRacket;
  if(intro&&id===openingRally.id)lesson=openingRally;
  if(!lesson)return;
  const hero=id==='gear'?this.myChar():lesson.char||'lingfeng', partner=hero==='lingfeng'?'canglan':'lingfeng';
  startTrainingSession(this,{char:hero,skills:!!lesson.kit,freeEnergy:false,freeStamina:false,hint:true},lesson.kit,lesson.mode,partner);
  if(intro||elective)this.R.setVenue(VENUE);
  else{this.academyTab=lesson.advanced?'advanced':'core';this.academyPick=id;}
  this.academy={id,lesson,intro,elective,slow:false,shotControl:id==='rallyPlan'?'swipe':this.settings.shotControl};
  const step=Number.isInteger(index)&&index>=0&&index<lesson.steps.length?index:0;
  const checkpoint=i=>{
    if(i>=lesson.steps.length)return;
    if(intro)this.saveOnboardingStep(i);
    else this.saveGuideStep(lesson.id,lesson===gearLesson?i-i%2:i);
  };
  this.practice=new CourtLesson(this,Y,lesson,step,checkpoint);
  checkpoint(step);
  this.academy.controlStep=this.practice.step;this.ui.layoutControls();
 };
 a.startWorkshop=function(char,id){const c=Y.CHARS.find(c=>c.id===char);if(!c?.acts.includes(id))return;
  const recipe=RECIPES[id]||{type:'clear',depth:'mid'};
  startTrainingSession(this,{char,skills:true,...recipe,speed:'slow',gap:'slow',freeEnergy:true,freeStamina:true,hint:true},[id,...c.acts.filter(k=>k!==id)].slice(0,2));
  this.academyTab='heroes';
  this.academyChar=char;
  this.academySkill=id;
  const skill=Y.SKILLS[id];
  const lesson={id:'workshop',name:skill.name};
  this.academy={id:'workshop',skill:id,char,lesson,slow:false,cast:false};
  const pr=this.practice,event=pr.onEvent;pr.onEvent=function(e){event.call(this,e);const r=a.academy;if(!r)return;if(skill.portraitSkill){if(e.type==='skillProc'&&e.p===0&&e.id===id)this.done=true;return;}if(e.type==='skill'&&e.p===0&&e.id===id){r.cast=true;r.handReturn=false;}if(e.type==='hit'&&e.p===0)r.handReturn=r.cast&&!e.device&&!e.serve&&!e.dirty;if(e.type==='pland'&&r.handReturn&&e.hitter===0&&e.inB&&!e.netHit&&e.x>0){this.done=true;}};
 };
 a.finishAcademy=function(){const r=this.academy;if(!r||r.finished||!this.practice?.done)return;r.finished=true;
  const fresh=r.skill?Y.Journey.finishWorkshop(r.skill):Y.Journey.finishLesson(r.id);
  if(r.intro){Y.Audio.ready();return this.finishOnboardingLesson(fresh);}
  if(!r.skill)this.clearGuideStep(r.lesson.id);
  if(r.elective){
    if(['stamina','timing','gear'].includes(r.id))this.finishElective(r.id);
    Y.Audio.ready();return this.returnToOnboarding();
  }
  this.academyResult={id:r.id,skill:r.skill,char:r.char,name:r.lesson.name,fresh,attempts:this.practice.att||0};this.paused=true;this.show('academyComplete');
 };
 a.finishTactics=function(){if(this.academy)return this.finishAcademy();return old.finishTactics.call(this);};
 // A short practice game uses the real court without affecting ranked or career data.
 a.startWarmup=function(){
  const previous=this.aiSetup;
  this.startAI('easy',{opp:'canglan'},{courtMode:'2d',hero:'dingding',skills:true,warmup:true});
  this.aiSetup=previous;
  this.warmup=true;
  this.academyMatch=true;
  this.academyMatchBack='courtGuide';
  this.match.opt.target=this.match.opt.cap=3;
  this.R.showBanner('先得 3 分 · 热身赛','左手移动，右手点高远发球', '#ffcf4a',3);
  this.telemetry?.event('warmup_start',{});
 };
 a.startAcademyMatch=function(back='academy',opponent){
  const guide=back==='courtGuide';
  if(guide&&(!opponent||opponent===this.myChar()||!Y.CHARS.some(c=>c.id===opponent)))return this.returnToOnboarding('match');
  const previousSetup=this.aiSetup;
  this.startAI('easy',{opp:opponent||'random'},{courtMode:'2d',target:7,skills:guide||this.settings.skills});
  if(guide)this.aiSetup=previousSetup;
  this.academyMatch=true;
  this.academyMatchBack=back;
  this.academyMatchOpponent=this.match.battleMeta.chars[1];
 };
 a.startAcademySpecialty=function(id){
  this.startPractice(id);
  this.academySpecialty=true;
 };
 a.restart=function(){
  const run=this.academy;
  if(run) return run.skill?this.startWorkshop(run.char,run.skill):this.startLesson(run.id,0,run.intro,run.elective);
  if(this.warmup){
    const goal=this.rallyTarget;
    this.startWarmup();
    this.rallyTarget=goal;
    return;
  }
  if(this.academyMatch) return this.startAcademyMatch(this.academyMatchBack,this.academyMatchBack==='courtGuide'?this.academyMatchOpponent:undefined);
  if(this.academySpecialty) return this.startAcademySpecialty(this.drill);
  return old.restart.call(this);
 };
 a.quit=function(){
  if(this.academy?.intro || this.academy?.elective || this.academyMatchBack==='courtGuide')return this.returnToOnboarding();
  if(!this.academy&&!this.academyMatch&&!this.academySpecialty)return old.quit.call(this);
  const next=this.academyFollowUp(this.academyResult);
  if(next?.lesson){this.academyPick=next.lesson.id;this.academyTab=next.lesson.advanced?'advanced':'core';}
  this.startAttract();
  this.show('academy');
 };
 a.nextCoreLesson=function(){
  return this.academyCore.find(lesson=>!Y.Journey.data.lessons[lesson.id]);
 };
 a.academyFollowUp=function(result){
  if(!result||result.skill)return null;
  const i=LESSONS.findIndex(l=>l.id===result.id);if(i<0)return null;
  const next=LESSONS[i+1];
  return next?{lesson:next,label:(next.advanced&&!LESSONS[i].advanced?'进入进阶 · ':'下一课 · ')+next.name}:{label:'开始实战'};
 };
 a.nextAcademy=function(){
  const next=this.academyFollowUp(this.academyResult);
  if(next?.lesson?.advanced && this.academyResult.id===this.academyCore.at(-1).id){
    this.quit();
    this.suggestedLesson=next.lesson.id;
    return;
  }
  if(next?.lesson)return this.startLesson(next.lesson.id);
  if(next)return this.startAcademyMatch();
  this.quit();
 };
 a.openAcademy=function(back='battle'){this.academyBack=back;this.show('academy');};
 a.openCollection=function(back='battle'){this.collectionBack=back;this.show('collection');};
 const open=a.openAIChallenges;a.openAIChallenges=function(back='ai'){if(this.settings.courtMode==='3d')return open.call(this,back);this.openCollection(back);};
 a.isTraining=function(){return !this.academy&&old.isTraining.call(this);};
};
function startTrainingSession(app,cfg,kit,mode='2d',partner){
 app.startTraining(cfg,{courtMode:mode,kit,partner,transient:true});
 app.R.banner=null;
}
