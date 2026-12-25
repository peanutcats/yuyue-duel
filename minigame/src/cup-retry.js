'use strict';

const VIDEO_MARKS = 50;

module.exports = function install(app,Y,P) {
  const T=Y.Tournament, profile=Y.Profile;
  const track=(step,run,extra)=>app.telemetry?.event('cup_retry',{
    step,format:run?.format,series:run?.series,round:step==='unlocked'?run.retryRound:run.results.length,...extra,
  });
  const current=(run,loss)=>profile.d.tournament.run===run && run.loss===loss && T.canRetryRound(run);
  app.cupRetryAvailable=run=>T.canRetryRound(run) && !!P.cupRewardAd;

  // Reset also covers switching to a room from an invitation. A normal pause,
  // WeChat hide/show and the pre-match coin toss never forfeit the fixture.
  app.forfeitCup=function(reason){
    const data=profile.d.tournament, run=data.run;
    const market=run&&trial.relics.current(run)&&trial.relics.record(run)?.status==='fight';
    if(!T.forfeit(data))return;
    if(market){
      profile.save();P.toast('黑市弃权 · 失去'+trial.describe(trial.relics.record(run).lost,run).name);
      this.requestDraw();return;
    }
    profile.save();
    if(this.screen==='tournament'&&T.canRetryRound(run))P.prepareCupRewardAd?.();
    track('forfeit',run,{reason});
    P.toast('本轮弃权，按 0 比 '+T.targetOf(run,run.results.length-1)+' 判负');
    this.requestDraw();
  };
  const reset=app.reset;
  app.reset=function(){
    if((this.match?.tournament?.run?.inFlight||this.match?.tournament?.merchant&&
      trial.relics.record(this.match.tournament.run)?.status==='fight')&&this.match.tournament.run===profile.d.tournament.run)
      this.forfeitCup('leave');
    return reset.call(this);
  };
  app.recoverCup=function(){
    const run=profile.d.tournament.run;
    if(this.mode==='attract' && (run?.inFlight||run&&trial.relics.current(run)&&trial.relics.record(run)?.status==='fight'))this.forfeitCup('interrupted');
  };

  function reopen(run,loss,method,marks=0){
    if(!current(run,loss)||!T.retryRound(profile.d.tournament,loss))return false;
    track('unlocked',run,{method});
    if(marks)grantMarks(marks);
    profile.save();
    if(app.screen==='result')app.quit();
    app.requestDraw();
    P.toast('本轮可重试'+(marks?' · 已领取 '+marks+' 羽印':''));
    return true;
  }
  function grantMarks(amount){
    const meta=profile.d.tournament.progress;
    meta.marks+=amount;
    app.telemetry.event('marks_earned',{source:'video',marks:amount,balance:meta.marks});
  }

  const shown=new WeakSet();
  app.cupOfferShown=function(tag,reward){
    if(shown.has(tag)||reward.claimed||reward.busy)return;
    shown.add(tag);
    const r=tag.run,score=r.results[tag.index];
    track('video_visible',r,{kind:reward.retry?'retry':'marks',gap:score[1]-score[0],cards:r.build?.picks?.length||0,
      boss:r.format==='trial'&&(tag.index+1)%3===0,retry:!!tag.retry});
  };
  // One voluntary redraw in the pre-boss normal hand after all free/star
  // rolls have run out. A completed marks claim excludes the same victory.
  const trial=Y.CupTrial;
  app.cupVideoRollAvailable=function(run){
    return !!P.cupRewardAd&&profile.d.tournament.run===run&&this.screen==='tournament'&&
      trial.canVideoRoll(run);
  };
  const offered=new WeakMap();
  app.cupRedrawImpression=function(run){
    const n=run.results.length;
    if(offered.get(run)===n)return;
    offered.set(run,n);track('video_visible',run,{kind:'redraw'});
  };
  app.claimCupVideoRoll=async function(run){
    if(!this.cupVideoRollAvailable(run)||P.hidden()||P.cupRewardAd.busy)return;
    const n=run.results.length,hand=trial.hand(run).join('|'),ad=P.cupRewardAd;
    const valid=()=>this.running&&this.cupVideoRollAvailable(run)&&run.results.length===n&&trial.hand(run).join('|')===hand;
    track('video_tap',run,{kind:'redraw'});
    const playback=ad.show(valid);this.requestDraw();
    const outcome=await playback;
    track('video_'+outcome,run,{kind:'redraw'});
    if(!valid())return;
    if(outcome==='completed'&&trial.videoRoll(run)){
      this.ui.cupRewardPick=null;profile.save();track('redraw_granted',run);
      P.toast('已更换三选一 · 藏宝室不变');
    }else if(outcome!=='cancelled')P.toast(outcome==='incomplete'?'未看完，保留原手牌':'视频暂不可用，保留原手牌');
    this.requestDraw();
  };
  app.cupVideoReward=function(){
    const tag=this.match?.tournament,run=profile.d.tournament.run,ad=P.cupRewardAd;
    if(!ad||!tag||tag.merchant||tag.run!==run||this.screen!=='result'||tag.index!==run.results.length-1)return null;
    const retry=T.canRetryRound(run);
    if(!retry && !(run.format==='trial'&&tag.marks))return null;
    return {marks:run.format==='trial'&&!run.loss?.forfeit?VIDEO_MARKS:0,claimed:!!tag.rewardedMarks,busy:ad.busy,retry};
  };
  app.claimCupVideoReward=async function(hubRun){
    const hub=!!hubRun, match=this.match, run=profile.d.tournament.run, ad=P.cupRewardAd;
    if(!ad||ad.busy||P.hidden()||!run)return;
    const loss=run.loss;
    const reward=hub ? {retry:true,marks:run.format==='trial'&&!loss?.forfeit?VIDEO_MARKS:0} : this.cupVideoReward();
    const valid=()=>this.running && profile.d.tournament.run===run &&
      (hub ? this.screen==='tournament'&&hubRun===run : this.screen==='result'&&this.match===match) &&
      (!reward.retry||current(run,loss));
    if(!reward||reward.claimed||!valid())return;
    const kind=reward.retry?'retry':'marks';
    track('video_tap',run,{kind,hub});
    const playback=ad.show(valid);
    this.requestDraw();
    const outcome=await playback;
    track('video_'+outcome,run,{kind,hub});
    if(!valid())return;
    if(outcome==='completed'){
      if(reward.retry)reopen(run,loss,'video',reward.marks);
      else if(!match.tournament.rewardedMarks){
        match.tournament.rewardedMarks=reward.marks;
        if(trial.evolution.current(run)&&[5,8].includes(run.results.length)&&!run.loss)
          (run.build.videoMarks||=[]).push(run.results.length);
        grantMarks(reward.marks);
        track('marks_granted',run,{marks:reward.marks});
        profile.save();
        P.toast('已领取 '+reward.marks+' 羽印');
      }
    }else if(outcome==='incomplete')P.toast(reward.retry?'看完视频后可重试本关':'看完视频后可领取羽印');
    else if(outcome==='failed')P.toast('广告暂时无法播放，请稍后再试');
    this.requestDraw();
  };

  app.offerCupRetry=function(run){
    if(!this.cupRetryAvailable(run)||this.screen!=='tournament'||P.cupRewardAd?.busy)return;
    const loss=run.loss;
    track('video_offer',run,{kind:'retry',hub:true});
    this.ui.openDialog({title:'重试第 '+loss.round+' 轮',icon:'retry',bodyHeight:64,
      body:(loss.forfeit?'本轮已判弃权。':'')+'看完激励视频可从 0 比 0 重新开赛，保留原对手、发球权和现有构筑。每届限一次。'+(run.format==='trial'&&!loss.forfeit?'另得 50 羽印。':''),
      action:'看广告重试',cancel:'返回',
      submit:()=>{if(current(run,loss))this.claimCupVideoReward(run);}});
  };
};
