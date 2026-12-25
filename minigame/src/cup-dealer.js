'use strict';
const attach=require('./cup-effects');

// A side match uses the trial engine and player's current kit, but owns no
// official toss, star plan, trial reward, boss modifier or retry slot.
module.exports=function install(app,Y,platform){
  const R=Y.CupTrial,X=R.relics,P=Y.Profile;
  const valid=(a,r)=>a.screen==='tournament'&&P.d.tournament.run===r&&!a.cupReveal&&!platform.cupRewardAd?.busy;
  app.cupMarkRefresh=function(run,n,cost,hand){
    if(!valid(this,run)||R.hand(run).join('|')!==hand||!X.refresh(P.d.tournament,run,n,cost))return false;
    this.ui.cupRewardPick=null;
    this.telemetry?.event('marks_spend',{source:'redraw',marks:cost,balance:P.d.tournament.progress.marks});
    P.save();this.requestDraw();return true;
  };
  app.cupMarketChoice=function(run,n,skip){
    if(!valid(this,run))return;
    const offer=X.offer(run);
    if(!offer||!X.begin(run,n,skip))return;
    P.save();
    if(skip){this.requestDraw();return;}
    const {opponent,level,kit}=offer,previous=this.aiSetup;
    this.startAI(level,{opp:opponent,kit},{
      hero:run.hero,target:7,skills:true,venue:'neon',firstServer:run.seed%2,
      tournament:{run,index:n,merchant:offer,round:'黑市挑战',name:'黑市商人 · 夜枭'}
    });
    this.aiSetup=previous;
    const m=this.match;
    if(m?.tournament?.merchant!==offer)return;
    const ai=this.ais[0],stage={...offer,index:n,act:Math.floor(n/3),persona:'switch',elite:true};
    attach(Y,m,run,stage);
    const {L,SL}=R.tuning(run,n);
    Object.assign(ai,{L,SL,rival:m.cupRules.rival});
    m.players[1].cupDealer=true;
    this.aiMatchBack='tournament';
    this.R.drawCupBoard=this.drawCupBoard;
    this.cupFx?.clear();
  };
  app.cupMarketTake=function(run,n,pair){
    if(!valid(this,run)||!X.take(run,n,pair,P.d.tournament.progress))return false;
    this.ui.marketPick=null;P.save();this.requestDraw();return true;
  };
};
