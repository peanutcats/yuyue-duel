'use strict';

const SPIN=1.95, HOLD=.68, STEPS=15;
const VIDEO_REWARD_MARKS = 5;
const reelPosition=elapsed=>STEPS*(1-(1-Math.min(1,elapsed/SPIN))**2.4);
const attachCupEffects=require('./cup-effects');
const installCupFx=require('./cup-fx');
module.exports = function install(app,Y,platform) {
  const T=Y.Tournament, trial=Y.CupTrial, profile=Y.Profile;
  installCupFx(app,Y);
  app.cupRegistrationFormat=function(){
    return T.allFormats.find(format=>format.id===this.cupFormat)||trial.format;
  };
  app.cupRegistrationIntent=function(hero){
    if(this.cupRegistrationFormat().id!=='trial'||this.cupMedal||this.cupIntent==='free')return null;
    return trial.intents.includes(this.cupIntent)?this.cupIntent:trial.recommendIntent(hero);
  };
  app.cupEntrant=function(){
    const meta=profile.d.tournament.progress;
    const hero=[this.cupHero,this.myChar(),...trial.starters].find(id=>id&&trial.goal(meta,id).open);
    const acts=Y.char(hero).acts;
    const starter=acts.includes(this.cupStarter)?this.cupStarter:profile.kit(hero).find(id=>acts.includes(id))||acts[0];
    return {hero,starter};
  };
  app.openTournament=function(){
    this.cupSeries ||= 'rookie'; this.cupFormat ||= 'trial';
    this.show('tournament');
    this.ui.ensureCupTour?.();
  };
  app.drawTournament=function(){
    const {hero,starter}=this.cupEntrant();
    const intent=this.cupRegistrationIntent(hero);
    const run=T.enroll(profile.d.tournament,{series:this.cupSeries,format:this.cupRegistrationFormat().id,hero,starter,
      medal:!!this.cupMedal,gear:profile.gear(hero),court:this.settings.courtMode,intent});
    if(!run) return;
    profile.save();
    const f=T.view(run).current.mine, rival=f.a===run.hero?f.b:f.a;
    const rivals=run.entrants.filter(id=>id!==run.hero);
    const start=(rivals.indexOf(rival)-STEPS%rivals.length+rivals.length)%rivals.length;
    this.cupReveal={run,rival,elapsed:0,step:-1,position:0,lockTime:0,
      reel:rivals.slice(start).concat(rivals.slice(0,start))};
    this.show('tournament');
    if(platform.web?.reducedMotion?.())this.finishCupDraw();
    else if(this.settings.sound!==false)Y.Audio.play('swing',.72);
  };
  app.finishCupDraw=function(){
    if(!this.cupReveal)return;
    if(!this.cupReveal.locked && this.settings.sound!==false)Y.Audio.play('ready',.88);
    this.cupReveal=null;this.ui.buttons=[];this.ui.pointers.clear();
    this.ui.cupEntered=platform.now()/1000;this.requestDraw();
  };
  app.tickCupDraw=function(dt){
    const draw=this.cupReveal;
    if(!draw)return;
    if(this.screen!=='tournament'||profile.d.tournament.run!==draw.run){this.cupReveal=null;return;}
    if(this.ui.isPortrait||this.ui.activeDialog)return;
    draw.elapsed+=dt;
    draw.position=reelPosition(draw.elapsed);
    draw.lockTime=Math.max(0,draw.elapsed-SPIN);
    const step=Math.floor(draw.position);
    if(step>=STEPS && !draw.locked){
      draw.locked=true;
      if(this.settings.sound!==false)Y.Audio.play('ready',.88);
    }else if(step!==draw.step && step>0 && this.settings.sound!==false){
      Y.Audio.play('click',.7,{key:'cup-reel',cooldown:.045,pitch:1.26-step*.024});
    }
    draw.step=step;
    if(draw.elapsed>=SPIN+HOLD)this.finishCupDraw();
  };
  app.cupToss=function(pick){
    const run=profile.d.tournament.run, entry=run && T.toss(run,run.results.length,pick);
    if(entry) profile.save();
    return entry;
  };
  app.cupChooseServe=function(server){
    const run=profile.d.tournament.run, entry=run && T.chooseServe(run,run.results.length,server);
    if(entry) profile.save();
    return entry;
  };
  app.pickCupReward=function(run,n,id){
    const data=profile.d.tournament, prev=trial.roster(data.progress);
    if(!trial.pick(data,run,n,id)) return;
    const fresh=trial.roster(data.progress).filter(k=>!prev.includes(k));
    if(fresh.length) platform.toast('新球员 · '+fresh.map(Y.charName).join('、'));
    if(this.settings.sound!==false) Y.Audio.play('ready',.82);
    profile.save();this.requestDraw();
  };
  app.redrawCupHand=function(run,n){
    if(profile.d.tournament.run===run && trial.redraw(run,n)){
      if(this.settings.sound!==false) Y.Audio.play('swing',.7);
      profile.save();this.requestDraw();
    }
  };
  app.spendCupStars=function(run,round,kind){
    if(this.screen!=='tournament'||profile.d.tournament.run!==run||!trial.spendStars(run,round,kind))return;
    profile.save();
    platform.toast(kind==='energy'?'本关开局能量 +'+trial.starEnergy:'已用战术星打开藏宝室');
    this.requestDraw();
  };
  app.chooseCupLane=function(run,i,lane){
    if(profile.d.tournament.run===run && trial.chooseLane(run,i,lane)){
      if(this.settings.sound!==false) Y.Audio.play('click',.82);
      profile.save();this.requestDraw();
    }
  };
  app.buyCupTalent=function(id){
    const meta=profile.d.tournament.progress;
    if(!trial.buyTalent(meta,id)) return false;
    if(this.settings.sound!==false) Y.Audio.play('ready',.85);
    profile.save();this.requestDraw();
    return true;
  };
  app.claimCupMilestone=function(){
    const meta=profile.d.tournament.progress, reward=trial.claimMilestone(meta);
    if(!reward) return 0;
    if(this.settings.sound!==false) Y.Audio.play('ready',.92);
    platform.toast('秘典里程碑 · 获得 '+reward+' 羽印');
    profile.save();this.requestDraw();
    return reward;
  };
  app.cupVideoReward = function () {
    const data = profile.d.tournament, tag = this.match?.tournament, ad = platform.cupRewardAd;
    if (!ad || this.screen !== 'result' || tag?.run.format !== 'trial' ||
        !tag.marks || data.run !== tag.run) return null;
    return {marks: VIDEO_REWARD_MARKS, claimed: !!tag.rewardedMarks, busy: ad.busy, retry: T.canRetryTrial(data, this.match)};
  };
  app.claimCupVideoReward = async function () {
    const reward = this.cupVideoReward();
    if (!reward || reward.claimed || reward.busy || platform.hidden()) return;

    const match = this.match, tag = match.tournament, data = profile.d.tournament;
    const sameRun = () => profile.d.tournament === data && data.run === tag.run;
    const stillOnResult = () => this.screen === 'result' && this.match === match && sameRun();
    const playback = platform.cupRewardAd.show(stillOnResult);
    this.requestDraw();
    const outcome = await playback;
    if (outcome === 'completed' && !tag.rewardedMarks && sameRun()) {
      const retry = reward.retry && T.retryTrial(data, match);
      tag.rewardedMarks = reward.marks;
      data.progress.marks += reward.marks;
      profile.save();
      if (retry && stillOnResult()) this.quit();
      platform.toast((retry ? '本关可重试 · ' : '') + '已领取 ' + reward.marks + ' 羽印');
    } else if (stillOnResult()) {
      if (outcome === 'incomplete') platform.toast(reward.retry ? '看完视频后可重试本关' : '看完视频后可领取羽印');
      if (outcome === 'failed') platform.toast('广告暂时无法播放，请稍后再试');
    }
    if (stillOnResult()) this.requestDraw();
  };
  app.leaveTournament=function(){
    const data=profile.d.tournament, run=data.run;
    if(!run) return;
    const leave=()=>{
      if(profile.d.tournament!==data || data.run!==run) return;
      this.cupSeries=run.series;this.cupFormat=run.format;
      data.run=null;profile.save();this.openTournament();
    };
    if(T.view(run).rank) leave();
    else this.ui.openDialog({title:'退出本届锦标赛？',body:'退赛会结束本届赛程和构筑。已取得的参赛资格与比赛成绩会保留。',icon:'flag',action:'确认退赛',cancel:'继续参赛',danger:true,submit:leave});
  };
  app.playTournamentRound=function(){
    const run=profile.d.tournament.run;
    if(!run || this.cupReveal || !trial.canPlay(run)) return;
    // 每一轮开赛前的投币：猜中正反面的一方先发球。
    if(!T.tossOf(run,run.results.length)){ this.ui.openCupToss(); return; }
    this.startCupRound();
  };
  app.startCupRound=function(){
    const run=profile.d.tournament.run;
    if(!run || this.cupReveal || !trial.canPlay(run) || !T.tossOf(run,run.results.length)) return;
    const {cup,current,field}=T.view(run), f=current.mine;
    const index=run.results.length,opponent=f.a===run.hero?f.b:f.a;
    const rival=field[opponent],plan=T.activePlan(run);
    const previous=this.aiSetup;
    this.startAI(f.level,{opp:opponent,kit:f.kit},{
      hero:run.hero,courtMode:run.court,target:T.targetOf(run),skills:!!run.build||cup.skills,venue:f.venue,
      firstServer:T.serverFor(run,index),
      tournament:{run,index,round:current.name,name:rival.name,plan:plan.id,retry:run.retryRound===index+1},
    });
    this.aiSetup=previous;
    const ai=this.ais[0],style=rival.style;
    ai.style={...ai.style,...style};
    // 试炼按关次设置反应和出招节奏，再叠加本场对手的个人风格。
    const tuned=run.format==='trial'&&run.build?.version===2?trial.tuning(run,run.results.length):null;
    if(tuned){ai.L={...tuned.L,habitAfter:tuned.habitAfter};ai.SL={...tuned.SL};ai.showcase=tuned.showcase;}
    ai.L={...ai.L,react:ai.L.react*rival.tempo,longServe:style.longServe};
    // 新秀和公开试炼的跳杀偏好由 2D AI 在决定起跳时应用一次。
    if(!tuned||run.series==='masters')ai.L.smash=Math.min(.96,ai.L.smash*style.jump);
    if(run.court==='3d') ai.level3D=ai.L;
    const stage=current.stage;
    app.cupFx?.clear();
    Y.Audio.prepareCues?.(app.cupFx?.sounds);
    if(run.build) attachCupEffects(Y,this.match,run,stage);
    const player=this.match.players[0];
    if(!run.build?.medal)player.st[plan.stat]*=plan.factor;
    if(trial.hasStarBuy(run,index+1,'energy'))this.match.gainEnergy(player,trial.starEnergy);
    if(stage){
      const st=this.match.players[1].st;
      if(stage.elite) st.move*=1.08;
      if(run.build.version===2){
        for(const [key,value] of Object.entries(stage.stats||{}))st[key]*=value;
        this.match.gainEnergy(this.match.players[1],stage.energy+stage.both);
        if(stage.both)this.match.gainEnergy(this.match.players[0],stage.both);
      }else{
        if(stage.boss && stage.act===0)st.move*=1.12;
        if(stage.boss && stage.act===1)st.power*=1.16;
      }
    }
    this.aiMatchBack='tournament';
    this.R.showBanner(current.name+' · '+rival.name,(stage?.mechanic?'机制 · '+stage.mechanic+'  /  ':'')+plan.name+' · '+plan.goal,cup.color,2.4);
  };
  const event=app.handleEvent;
  app.handleEvent=function(e,m){
    const tag=m.tournament;
    if(tag && e.type==='cupProc'){
      if(app.cupFx){ app.cupFx.spawn(e,m); return; }
      const color=e.tone||(e.p===1?'#ffcf76':'#9ee4b8');
      if(m.courtMode==='3d') this.R.spatialEvent(e,m,{text:e.label,color,life:1.05,key:e.label});
      else this.R.popText(e.label,e.x,e.y,color,.72,1.05);
      return;
    }
    if(tag?.run.format==='trial' && e.type==='point'){
      const stage=T.view(tag.run).rounds[tag.index].stage, rival=m.players[1];
      if(stage.boss?.loss&&e.loser===1)m.gainEnergy(rival,stage.boss.loss);
      if(stage.boss?.winStam&&e.winner===1)rival.stamina=Math.min(Y.C.STAM_MAX,rival.stamina+stage.boss.winStam);
      if(stage.boss?.winEnergy&&e.winner===1)m.gainEnergy(rival,stage.boss.winEnergy);
      if(stage.affix?.winEnergy&&e.winner===1)m.gainEnergy(rival,stage.affix.winEnergy);
      if(stage.affix?.lossStam&&e.loser===1)rival.stamina=Math.min(Y.C.STAM_MAX,rival.stamina+stage.affix.lossStam);
      if(stage.boss?.evenEnergy&&(m.score[0]+m.score[1])%2===0&&m.winner<0)m.gainEnergy(rival,stage.boss.evenEnergy);
      if(stage.boss?.shiftLossEnergy&&tag.switched&&e.loser===1)m.gainEnergy(rival,stage.boss.shiftLossEnergy);
      if(stage.secondStyle&&!tag.switched&&Math.max(...m.score)>=8&&m.winner<0){
        tag.switched=true;
        const ai=this.ais[0],style=stage.secondStyle;
        ai.style={...ai.style,...style};ai.L.longServe=style.longServe;
        if(stage.boss.shift===2)rival.st.power*=1.15;else rival.st.move*=1.12;
        if(stage.boss.shiftHeal)rival.stamina=Math.min(Y.C.STAM_MAX,rival.stamina+stage.boss.shiftHeal);
        e={...e,banner:[e.banner,'馆主变阵 · '+style.name].filter(Boolean).join(' · ')};
      }
    }
    if(tag && e.type==='point' && !tag.goalAnnounced){
      const plan=T.plans[tag.plan], value=T.planProgress(plan,m);
      tag.goalAnnounced=value===plan.target;
      const note=tag.goalAnnounced?'战术星达成':plan.name+' '+value+'/'+plan.target;
      e={...e,banner:[e.banner,note].filter(Boolean).join(' · ')};
    }
    return event.call(this,e,m);
  };
  const record=app.recordAIResult;
  app.recordAIResult=function(m){
    if(this.mode==='ai' && this.match===m && m.tournament){
      const data=profile.d.tournament,before=trial.roster(data.progress);
      if(T.settle(data,m)){
        m.tournament.unlocked=trial.roster(data.progress).filter(id=>!before.includes(id));
        m.tournament.medals=Y.Journey.syncCups(Y.Journey.data,data.records);
        profile.save();
      }
    }
    return record.call(this,m);
  };
};
