'use strict';

// Native navigation, with progress owned by the existing saved achievement data.
module.exports=function(app,Y) {
  const A=Y.AIChallenge,J=Y.Journey;
  app.achievementEntries=function(){
    return [
      ...A.titles.map(t=>({...t,description:A.description(t),progress:A.progress(t),earned:A.has(t.id),titleId:t.id})),
      ...J.catalog().map(b=>({...b,id:'journey-'+b.id,badge:b.id,description:b.desc,progress:J.progress(b),earned:J.has(b.id),
        color:J.groups.find(g=>g.id===b.group).color,titleId:b.title?'journey-'+b.id:null})),
    ];
  };
  app.achievementGoal=function(){
    const id=J.data.tracked?'journey-'+J.data.tracked:A.data.tracked;
    return this.achievementEntries().find(t=>t.id===id)||null;
  };
  app.trackAchievement=function(id){
    const t=this.achievementEntries().find(t=>t.id===id);
    if(id!==null&&(!t||t.earned))return false;
    A.data.tracked=t&&!t.badge?t.id:null;J.data.tracked=t?.badge||null;
    if(this.ui)this.ui.scroll['profile-content']=0;
    Y.Profile.save();return true;
  };
  app.goToAchievement=function(id){
    const t=this.achievementEntries().find(t=>t.id===id);if(!t)return false;
    if(t.earned){this.ui.accountTab='achievements';this.show('account');return false;}
    this.trackAchievement(id);
    if(t.metric?.startsWith('cup-')){
      if(t.metric!=='cup-formats')this.cupSeries=t.metric.slice(4);
      this.openTournament();return true;
    }
    if(!t.badge&&t.level){
      this.challengeLevel=t.level;this.challengeNeed=t.need;this.challengeMissing=true;this.challengeBack='account';this.ui.scroll['challenge-roster']=0;this.show('challenges');return true;
    }
    if(t.badge){
      // These rewards are earned in native 2D sessions, so the destination must
      // not accidentally leave the player in the unrelated 3D challenge mode.
      this.setCourtMode('2d');
      const lessons={move:['move'],core:['serve','shots'],lessons:J.lessons};
      if(lessons[t.metric]){
        this.academyTab='core';this.academyPick=lessons[t.metric].find(k=>!J.data.lessons[k])||'move';
        if(this.academyLessons.find(l=>l.id===this.academyPick)?.advanced)this.academyTab='advanced';
        this.openAcademy('account');return true;
      }
      if(t.metric==='workshops'){
        const chars=[Y.char(this.myChar()),...Y.CHARS.filter(c=>c.id!==this.myChar())];
        const c=chars.find(c=>c.acts.some(k=>!J.data.workshops[k]));
        this.academyTab='heroes';this.academyChar=c?.id||this.myChar();this.openAcademy('account');return true;
      }
    }
    const level=t.metric?.match(/^(easy|normal|hard|nightmare)Wins$/)?.[1]||'easy';
    let hero=t.hero;
    const owned=Y.Profile.playableChars();
    if(t.metric==='heroes')hero=owned.find(k=>!J.data.heroes[k]?.games)||Y.CHARS.find(c=>!J.data.heroes[c.id]?.games)?.id;
    if(hero&&!Y.Profile.choose('char',hero)){
      this.teamPeek=hero;
      this.teamFilter='全部';
      this.show('team');
      this.ui.promptUnlockCharacter(hero,{onUnlocked:()=>this.goToAchievement(id)});
      return true;
    }
    let opp='random';
    if(t.metric==='rivals'){
      opp=Y.CHARS.find(c=>!J.data.rivals.includes(c.id)&&c.id!==this.myChar())?.id||Y.CHARS.find(c=>!J.data.rivals.includes(c.id))?.id||'random';
      if(opp===this.myChar())Y.Profile.choose('char',owned.find(k=>k!==opp));
    }
    this.quick={level,opp,kit:null};
    if(['seal','linked','dual'].includes(t.metric))this.settings.skills=true;
    this.saveQuick();this.show('ai');
    if(t.metric==='venues'){
      this.ui.openMatchSettings('ai');this.matchSettingsDraft.venue=Y.MATCH_VENUES.find(v=>!J.data.venues.includes(v))||'random';
    }
    return true;
  };
};
