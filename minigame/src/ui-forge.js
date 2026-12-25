'use strict';
const {skinsFor,worn,status,canClaim}=require('./skin-catalog');
const ACTION_H=41,INSET=3,FOOTER_H=ACTION_H+2*INSET;

// The announcement and ranking shortcuts deep-link into the same wardrobe.
module.exports=function install(UI,C,PAD){
  const P=UI.prototype;
  require('./ui-wardrobe-art')(UI,C);
  P.openForge=function(){this.openWardrobe('dingding','forge');};
  P.openPrism=function(){this.openWardrobe('xiaohong','prism');};
  P.openTide=function(){this.openWardrobe('canglan','tide');};
  P.openLuna=function(){this.openWardrobe('xingxing','luna');};
  P.openVibe=function(){this.openWardrobe('ranran','vibe');};
  P.openTempest=function(){this.openWardrobe('lingfeng','tempest');};
  P.openWardrobe=function(hero,preferred){
    const a=this.app;
    this.forgeState={owner:a.account.user?.id,token:a.account.token,
      mode:'2d',skill:1};
    a.showDetail('forge');
    this.browseSkins(hero,preferred);
  };
  P.browseSkins=function(hero,preferred){
    const s=this.forgeState,a=this.app;
    s.picking=false;s.picked=false;s.hero=hero;s.skins=skinsFor(hero);s.skill=1;
    this.selectSkin(s.skins.find(skin=>skin.id===preferred)||worn(s.skins,a));
    if(!s.checked&&!s.loading&&s.skins.some(skin=>skin.reward==='season'))this.loadForge();
  };
  P.selectSkin=function(skin){
    const s=this.forgeState;
    s.selected=skin;s.justClaimed=false;s.at=s.entered=this.now;
    // Retain one offscreen canvas while switching models.
    if(this.forgeView)this.forgeView.replay=null;
    this.YY.CharacterSprites.load(skin.art,skin.id==='tide'?['portrait','avatar','rig','hair','idle','expression']:skin.id==='luna'||skin.id==='vibe'?['portrait','avatar','rig','hair']:skin.id==='forge'||skin.id==='prism'||skin.id==='tempest'?['portrait','avatar','rig','idle','expression']:undefined).then(()=>this.app.requestDraw());
  };
  P.loadForge=async function(){
    const a=this.app,ac=a.account,s=this.forgeState;
    if(!s||s.loading||s.busy||!ac.token||a.forgeTest())return;
    const {owner,token}=s;
    s.loading=true;s.error=false;
    try{
      const data=await ac.request('/api/account/season/match');
      if(this.forgeState!==s||a.screen!=='forge'||ac.user?.id!==owner||ac.token!==token)return;
      s.checked=true;s.award=data.award;
      if(data.forge&&ac.user?.forge!==data.forge){
        const follow=s.hero==='dingding'&&s.selected===worn(s.skins,a)&&!s.picked;
        ac.acceptUser({...ac.user,forge:data.forge});
        if(follow)this.selectSkin(worn(s.skins,a));
      }
    }catch(e){
      if(this.forgeState!==s||ac.user?.id!==owner||token!==ac.token)return;
      if(e.status===401)ac.failed(e);
      s.error=true;
    }finally{s.loading=false;a.requestDraw();}
  };
  // Local rewards are saved immediately. Ignore replies for a previous account or outfit.
  P.syncLocalSkin=async function(skin,action){
    const a=this.app,ac=a.account,token=ac.token,owner=ac.user?.id;
    if(!token||!owner)return;
    const state=skin.state(a);
    const current=()=>ac.token===token&&ac.user?.id===owner&&skin.state(a)===state;
    try{
      await ac.flush().catch(()=>{});
      if(!current())return;
      const data=await ac.request('/api/account/season/reward','POST',{action,skin:skin.id},token);
      if(current()&&data?.user?.id===owner&&data.user[skin.id]===state)
        ac.acceptUser({...ac.user,[skin.id]:state});
    }catch(_){ /* The saved profile will sync on the next successful upload. */ }
  };
  P.applyLocalSkin=function(skin,action){
    const a=this.app,claim=action==='claim';
    if(claim&&!canClaim(skin,a)){
      if(!skin.state(a))a.P.toast(skin.reward==='checkin7'?'请先累计签到 7 天':
        `请先使用${this.YY.charName(skin.hero)}通关锦标赛大师难度`);
      return false;
    }
    if(!claim&&!skin.state(a))return false;
    if(!skin.setOutfit(a,action==='remove'?'off':'on'))return false;
    this.syncLocalSkin(skin,action);
    if(claim)this.openSkinCelebration(skin);
    return true;
  };
  P.updateForge=async function(action){
    const a=this.app,ac=a.account,s=this.forgeState;
    if(s.busy||s.owner!==ac.user?.id||s.token!==ac.token)return;
    const selected=s.selected,skin=action==='remove'?worn(s.skins,a):selected;
    if(skin.id==='classic')return;
    if(skin.setOutfit){
      if(this.applyLocalSkin(skin,action))s.justClaimed=action==='claim';
      return;
    }
    if(s.loading||action==='claim'&&!canClaim(skin,a,s.award))return;
    if(skin.id==='forge'&&a.forgeTest()&&action!=='claim'){
      a.setForgeTestOutfit(action==='equip');
      return;
    }
    s.busy=true;
    try{
      const token=await ac.authToken();
      if(this.forgeState!==s||a.screen!=='forge'||s.owner!==ac.user?.id||token!==ac.token||s.selected!==selected)return;
      const data=await ac.request('/api/account/season/reward','POST',{action,skin:skin.id},token);
      if(s.owner!==ac.user?.id||s.owner!==data.user?.id||token!==ac.token)return;
      ac.acceptUser(data.user);
      if(action==='claim'&&this.forgeState===s&&a.screen==='forge'&&s.selected===selected){
        s.justClaimed=true;
        this.openSkinCelebration?.({...skin, hero: skin.hero || s.hero});
      }
      if(this.rankPage?.user===s.owner&&this.rankPage.data)this.rankPage.data.forge=data.user.forge;
    }catch(e){
      if(this.forgeState!==s||s.owner!==ac.user?.id)return;
      if(e.status===401)ac.failed(e);
      if(e.status===403)s.award=null;
      a.P.toast(e.message||'穿戴失败，请重试');
    }finally{s.busy=false;a.requestDraw();}
  };
  P.wardrobeAction=function(s,left,bottom,width){
    const a=this.app,ac=a.account,skin=s.selected,state=status(skin,s.skins,a);
    const mastersReward=skin.reward==='masters',checkinReward=skin.reward==='checkin7';
    const localReward=mastersReward||checkinReward,ready=canClaim(skin,a,s.award);
    // Keep the full portrait stage fixed while switching between skins.
    const showGoal=state==='locked'&&skin.requirement;
    const w=showGoal?Math.min(136,Math.round(width*.38)):Math.min(194,width*.76);
    const x=showGoal?left+width-w-INSET:left+(width-w)/2,y=bottom-ACTION_H-(showGoal?INSET:0);
    if(showGoal)this.skinRequirement(skin,ready,left,bottom-FOOTER_H,width,FOOTER_H,x);
    if(state==='worn'){
      const label=s.justClaimed?'已领取并穿戴':'已穿戴',cx=x+w/2,cy=y+ACTION_H/2;
      this.rect(x,y,w,ACTION_H,'#112c38',9,'#5cbcb560');
      this.icon('check',cx-this.measure(label,15,800)/2-4,cy,17,'#81ecdc');
      this.text(label,cx+12,cy,15,'#a1efe2',800,'center');
      return;
    }
    const label=state==='owned'?'穿戴':
      mastersReward?(ready?'领取并穿戴':this.YY.Profile.canPlayChar(skin.hero)?'前往大师赛':'解锁'+this.YY.charName(skin.hero)):
      checkinReward?(ready?'领取并穿戴':'前往签到'):
      !ac.token&&!a.P.web?'登录查看':s.error?'重新加载':s.award?'领取并穿戴':'查看排行榜';
    const pending=s.busy||(!localReward&&s.loading);
    this.button('forge-action',pending?'同步中…':label,x,y,w,ACTION_H,async()=>{
      if(pending)return;
      if(state==='locked'){
        if(mastersReward){
          if(ready)return this.updateForge('claim');
          if(a.guideState.required)return a.P.toast('请先完成或跳过新手教程');
          this.forgeView=null;
          const hero=skin.hero||'xiaohong';
          const enter=()=>{
            if(!this.YY.Profile.d.tournament.run){
              a.cupSeries='masters';a.cupHero=hero;
            }else a.P.toast('请先完成当前赛事，再报名大师赛');
            a.openTournament();
          };
          if(!this.YY.Profile.canPlayChar(hero)){
            a.teamPeek=hero;a.teamFilter='全部';a.show('team');
            return this.promptUnlockCharacter(hero,{onUnlocked:enter});
          }
          return enter();
        }
        if(checkinReward){
          if(ready)return this.updateForge('claim');
          this.forgeView=null;
          return this.openRetention('checkin');
        }
        if(!ac.token&&!a.P.web){
          s.busy=true;
          try{await ac.authToken();}catch(e){a.P.toast(e.message);}
          finally{s.busy=false;a.requestDraw();}
          return;
        }
        if(s.error)return this.loadForge();
        if(!s.award){
          if(a.guideState.required)return a.P.toast('请先完成或跳过新手教程');
          this.forgeView=null;
          if(a.previousPage()==='leaderboard')return a.back();
          return this.openRankings('match');
        }
      }
      return this.updateForge(state==='locked'?'claim':s.selected.id==='classic'?'remove':'equip');
    },{primary:true,disabled:pending,size:15});
  };

  P.forge=function(){
    const a=this.app,s=this.forgeState,ac=a.account;
    if(!s||!s.hero)return;
    if(s.owner!==ac.user?.id||!s.busy&&s.token!==ac.token){
      this.forgeState={mode:s.mode,owner:ac.user?.id,token:ac.token};
      this.browseSkins(s.hero,s.owner===ac.user?.id||!s.owner?s.selected.id:undefined);
      return this.forge();
    }
    const back=()=>{
      if(s.picking){s.picking=false;return;}
      this.forgeView=null;
      const toTeam=a.previousPage()==='team';
      if(toTeam){
        a.teamPeek=s.hero;
        if(a.teamFilter&&a.teamFilter!=='全部'&&a.teamFilter!==this.YY.characterRole(s.hero))a.teamFilter='全部';
      }
      a.back();
      if(toTeam){
        const chars=this.YY.CHARS.filter(c=>!a.teamFilter||a.teamFilter==='全部'||this.YY.characterRole(c.id)===a.teamFilter);
        const row=Math.floor(chars.findIndex(c=>c.id===s.hero)/5);
        this.scroll.roster=Math.max(0,row-3)*(this.H-149)/4;
      }
    };
    this.header(s.picking?'选择角色':'角色皮肤','',back);
    const w=Math.min(1040,this.W-PAD*2),x=(this.W-w)/2,y=Math.max(58,this.capB+5);
    const h=Math.min(this.H-y-14,Math.max(490,w*.56)),top=y+(this.H-y-14-h)/2;
    if(s.picking)return this.skinRoster(s,x,top,w,h);
    this.skinHeroSwitch(s);
    const left=Math.round(w*.398),rx=x+left+14,rw=w-left-14;
    this.skinStage(s,x,top,left,h-FOOTER_H-4);
    this.wardrobeAction(s,x,top+h,left);
    const single=s.skins.length===1,cardsH=single?38:Math.min(94,Math.round(h*.21));
    const stackH=Math.min(h,cardsH+12+rw/1.85+68),startY=top+(h-stackH)/2;
    if(single){
      this.icon('shirt',rx+12,startY+19,20,C.sub);
      this.text(s.selected.name,rx+32,startY+19,19,C.text,800);
    }else this.skinCards(s,rx,startY,rw,cardsH);
    this.skinSkillPreview(s,rx,startY+cardsH+12,rw,stackH-cardsH-12);
  };
};

