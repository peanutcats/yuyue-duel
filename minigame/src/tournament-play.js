'use strict';

const SPIN=1.95, HOLD=.68, STEPS=15;
const reelPosition=elapsed=>STEPS*(1-(1-Math.min(1,elapsed/SPIN))**2.4);
const attachCupEffects=require('./cup-effects');
const installCupFx=require('./cup-fx');
module.exports = function install(app,Y,platform) {
  const T=Y.Tournament, trial=Y.CupTrial, profile=Y.Profile;
  installCupFx(app,Y);
  require('./cup-dealer')(app,Y,platform);
  app.activeCupFormat = () => profile.d.tournament.run?.format;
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
    this.recoverCup();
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
    else if(this.settings.sound!==false)Y.Audio.menu('open');
  };
  app.finishCupDraw=function(){
    if(!this.cupReveal)return;
    if(!this.cupReveal.locked && this.settings.sound!==false)Y.Audio.menu('confirm');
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
      if(this.settings.sound!==false)Y.Audio.menu('confirm');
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
  app.playCupCard=function(cycle,id){
    const m=this.match,powers=m?.cupRules?.powers,run=m?.tournament?.run;
    if(!powers||!run||this.screen||this.paused||this.highlight?.isPlaying()||platform.hidden?.()||
      profile.d.tournament.run!==run||(!m.tournament.merchant&&run.inFlight!==m.tournament.index+1)||this.ui.activeDialog)return;
    if(cycle)powers.cycle();
    else{
      id??=powers.selected;
      if(!id||!powers.available().includes(id))return;
      powers.selected=id;
      if(!powers.use(id)){platform.toast?.(powers.left(id)?'卡牌冷却中':'当前无需使用或效果仍在生效');return;}
      this.telemetry?.event('cup_card_cast',{id,round:run.inFlight});
    }
    this.requestDraw();
  };
  app.pickCupReward=function(run,n,id,extra=null){
    const data=profile.d.tournament, prev=trial.roster(data.progress);
    if(!trial.pick(data,run,n,id,extra)) return;
    if(trial.evolution.current(run))this.telemetry?.event('cup_card_pick',{round:n,id,tier:trial.evolution.tier(id),extra:extra||'',vault:!!run.build.picks.at(-1).gold});
    const fresh=trial.roster(data.progress).filter(k=>!prev.includes(k));
    if(fresh.length) platform.toast('新球员 · '+fresh.map(Y.charName).join('、'));
    if(this.settings.sound!==false) Y.Audio.menu('reward');
    profile.save();this.requestDraw();
  };
  app.redrawCupHand=function(run,n){
    if(profile.d.tournament.run===run && trial.redraw(run,n)){
      if(this.settings.sound!==false) Y.Audio.menu('open');
      profile.save();this.requestDraw();
    }
  };
  app.spendCupStars=function(run,round,kind){
    if(this.screen!=='tournament'||profile.d.tournament.run!==run)return;
    const gain=kind==='energy'?trial.starGain(run):null;
    if(gain===0||!trial.spendStars(run,round,kind))return;
    profile.save();
    platform.toast(kind==='energy'?'本关开局能量 +'+gain:'已用战术星打开藏宝室');
    this.requestDraw();
  };
  app.chooseCupLane=function(run,i,lane){
    if(profile.d.tournament.run===run && trial.chooseLane(run,i,lane)){
      if(this.settings.sound!==false) Y.Audio.menu('select');
      profile.save();this.requestDraw();
    }
  };
  app.chooseCupPractice=function(run,id){
    if(this.screen!=='tournament'||profile.d.tournament.run!==run||!trial.setPractice(run,id))return false;
    profile.save();this.requestDraw();
    return true;
  };
  app.buyCupTalent=function(id){
    const meta=profile.d.tournament.progress;
    const before=meta.marks;
    if(!trial.buyTalent(meta,id)) return false;
    this.telemetry?.event('marks_spend',{source:'talent',id,marks:before-meta.marks,balance:meta.marks});
    if(this.settings.sound!==false) Y.Audio.menu('confirm');
    profile.save();this.requestDraw();
    return true;
  };
  app.claimCupMilestone=function(){
    const meta=profile.d.tournament.progress, reward=trial.claimMilestone(meta);
    if(!reward) return 0;
    this.telemetry?.event('marks_earned',{source:'milestone',marks:reward,balance:meta.marks});
    if(this.settings.sound!==false) Y.Audio.menu('reward');
    platform.toast('秘典里程碑 · 获得 '+reward+' 羽印');
    profile.save();this.requestDraw();
    return reward;
  };
  require('./cup-retry')(app,Y,platform);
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
  app.quickCupRound=function(run,index){
    if(this.screen!=='tournament'||profile.d.tournament.run!==run||!trial.current(run)||platform.cupRewardAd?.busy||this.cupReveal||
       this.ui.cupToss||index<1||index!==run.results.length||T.tossOf(run,index)||!trial.canPlay(run))return;
    // 快捷开赛固定猜正面，命中就先发。与手动投币共用同一个持久化入口。
    const toss=this.cupToss('head');
    if(toss)this.startCupRound();
  };
  app.playTournamentRound=function(){
    const run=profile.d.tournament.run;
    if(this.screen!=='tournament'||!run||run.inFlight||platform.cupRewardAd?.busy||this.cupReveal||!trial.canPlay(run)) return;
    // 每一轮开赛前的投币：猜中正反面的一方先发球。
    if(!T.tossOf(run,run.results.length)){ this.ui.openCupToss(); return; }
    this.startCupRound();
  };
  app.startCupRound=function(){
    const run=profile.d.tournament.run;
    if(this.screen!=='tournament'||!run||run.inFlight||platform.cupRewardAd?.busy||this.cupReveal||!trial.canPlay(run) || !T.tossOf(run,run.results.length)) return;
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
    if(this.match?.tournament?.run!==run)return;
    run.inFlight=index+1;
    profile.save();
    if(run.format==='trial'||(!run.build?.medal&&!run.retryRound))platform.prepareCupRewardAd?.();
    this.telemetry.event('cup_start',{format:run.format,series:run.series,round:index+1,retry:this.match.tournament.retry});
    const ai=this.ais[0],style=rival.style;
    if(trial.evolution.current(run)&&current.stage&&!current.stage.boss){
      const personal=ai.style;
      ai.style={...personal};
      for(const k of ['clear','drop','smash','jump','home'])ai.style[k]=personal[k]*.78+style[k]*.22;
    }else ai.style={...ai.style,...style};
    // 试炼按关次设置反应和出招节奏，再叠加本场对手的个人风格。
    const modern=trial.current(run);
    const tuned=(modern||run.format==='trial'&&run.build?.version===2)?trial.tuning(run,index):null;
    if(tuned){ai.L={...tuned.L,habitAfter:tuned.habitAfter};ai.SL={...tuned.SL};ai.showcase=tuned.showcase;}
    // 将签表的个人节奏限制在小幅波动内，避免同关不同对手跨越整档难度。
    const tempo=modern?1+(rival.tempo-1)*.45:rival.tempo;
    ai.L={...ai.L,react:ai.L.react*tempo,longServe:style.longServe};
    // 2D 决策起跳时已乘风格系数，切换打法后由新风格即时接管。
    if(!modern&&(!tuned||run.series==='masters'))ai.L.smash=Math.min(.96,ai.L.smash*style.jump);
    const stage=current.stage;
    if(this.R)this.R.drawCupBoard=this.drawCupBoard;
    app.cupFx?.clear();
    Y.Audio.prepareCues?.(app.cupFx?.sounds);
    if(run.build) attachCupEffects(Y,this.match,run,stage);
    ai.rival=this.match.cupRules?.rival;
    const player=this.match.players[0];
    if(ai.rival&&stage?.boss?.pattern==='storm')this.match.cupRules.rival.event({type:'serveReady'});
    if(!run.build?.medal)player.st[plan.stat]*=plan.factor;
    if(trial.hasStarBuy(run,index+1,'energy'))this.match.gainEnergy(player,trial.starEnergy);
    if(stage){
      const st=this.match.players[1].st;
      if(stage.elite) st.move*=1.08;
      if(run.build.version===2){
        for(const [key,value] of Object.entries(stage.stats||{}))st[key]*=value;
        if(stage.footwork){
          st.move*=1+stage.footwork/100;st.accel*=1+stage.footwork/100;
        }
        this.match.gainEnergy(this.match.players[1],stage.energy+stage.both);
        if(stage.both)this.match.gainEnergy(this.match.players[0],stage.both);
      }else{
        if(stage.boss && stage.act===0)st.move*=1.12;
        if(stage.boss && stage.act===1)st.power*=1.16;
      }
    }
    this.aiMatchBack='tournament';
    const practice=this.match.cupEffects?.practice;
    const move=trial.kit.current(run)&&trial.kit.status(run).move;
    const goal=ai.rival&&stage.boss?stage.tip:move?'战术 · '+move.name:practice?'试招 · '+practice.goal:(stage?.mechanic?'机制 · '+stage.mechanic:'');
    this.R.showBanner(current.name+' · '+rival.name,[plan.goal,goal].filter(Boolean).join('  /  '),cup.color,2.4);
  };
  const event=app.handleEvent;
  app.handleEvent=function(e,m){
    const tag=m.tournament;
    if(tag && e.type==='cupProc'){
      if(app.cupFx){ app.cupFx.spawn(e,m); return; }
      const color=e.tone||(e.p===1?'#ffcf76':'#9ee4b8');
      this.R.popText(e.label,e.x,e.y,color,.72,1.05);
      return;
    }
    if(tag?.merchant)return event.call(this,e,m);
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
        if(!ai.rival){
          if(stage.boss.shift===2)rival.st.power*=1.15;else rival.st.move*=1.12;
        }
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
      const balance=data.progress.marks;
      if(m.tournament.merchant){
        if(T.settle(data,m)){
          profile.save();
          this.telemetry?.event('cup_market',{round:m.tournament.index,won:m.winner===0});
        }
        return null;
      }
      if(T.settle(data,m)){
        if(m.cupRules?.powers){
          const tally=m.cupRules.powers.calls;
          const best=[...tally].sort((a,b)=>b[1]-a[1])[0];
          if(best)m.tournament.topCard=trial.describe(best[0],data.run).name+' · 触发 '+best[1]+' 次';
          this.telemetry?.event('cup_card_result',{round:m.tournament.index+1,won:m.winner===0,hero:data.run.hero,
            tactic:m.cupRules.tactic,seen:tally.size,most:best?.[0],count:best?.[1]});
        }
        this.telemetry.event('cup_end',{format:data.run.format,round:m.tournament.index+1,won:m.winner===0,retry:T.canRetryRound(data.run)});
        this.telemetry?.event('marks_earned',{source:'cup',marks:data.progress.marks-balance,balance:data.progress.marks});
        m.tournament.unlocked=trial.roster(data.progress).filter(id=>!before.includes(id));
        m.tournament.medals=Y.Journey.syncCups(Y.Journey.data,data.records);
        profile.save();
      }
    }
    return record.call(this,m);
  };
};
