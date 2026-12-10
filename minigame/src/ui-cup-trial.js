'use strict';
const { TRIAL_STYLE, PLAN } = require('./ui-cup-cards');
const STAT_ROWS=[['力量','power',false],['移速','move',false],['启动','accel',false],['控球','control',false],['够球','reach',false],['体耗','stamCost',true]];
const STAT_NAME={power:'力量',move:'移速',accel:'启动',control:'控球',reach:'够球',jump:'起跳',stamCost:'体耗',regen:'恢复'};
const ACT_TONE=['#9ee4b8','#86dcff','#ffcf76'];
/** 场馆/馆主给对手的属性加成，压成「启动 +15%」小胶囊 */
function rivalPills(stats){
  const out=[];
  for(const [k,v] of Object.entries(stats||{})){
    if(!STAT_NAME[k]||v===1)continue;
    const pct=Math.round((v-1)*100);
    out.push(STAT_NAME[k]+(pct>0?' +':' ')+pct+'%');
  }
  return out;
}
module.exports=function install(UI,C,PAD,layout){
  const P=UI.prototype;
  P.cupVaultPurchase=function(run,round,x,y,w){
    const R=this.YY.CupTrial,cost=R.starCosts.vault;
    this.button('cup-star-vault',cost+'星开门 · 余'+R.starBalance(run),x,y,w,41,
      ()=>this.app.spendCupStars(run,round,'vault'),{size:12,color:C.goldHi,disabled:!R.canSpendStars(run,round,'vault')});
  };
  function synergyCountsOf(R,run){
    if(!R.synergies)return {};
    return Object.fromEntries(R.synergies(run).map(s=>[s.id,s.count]));
  }
  function boostTagsFor(R,counts,cardId){
    const out=new Set();if(!R.cardTags)return out;
    const tags=R.cardTags(cardId);if(!tags.length)return out;
    for(const t of tags){const n=counts[t]||0;if(n===1||n===3)out.add(t);}
    return out;
  }
  P.drawTrialScout=function(run,stage,player){
    const a=this.app,Y=this.YY,tone=stage.boss?C.gold:stage.elite?C.orange:C.cyan;
    const box=this.cupModal(520,312,{accent:tone,at:this.cupScoutAt??(this.cupScoutAt=this.now),onScrim:()=>{this.cupTrialScout=false;a.requestDraw();}});
    const {x,y,w,h}=box,tx=x+20,tw=w-40;
    this.text(stage.boss?'馆主情报':stage.elite?'精英情报':'对手情报',tx,y+24,18.5,tone,850,'left',tw-54);
    this.button('cup-scout-close','',x+w-44,y+8,34,32,()=>{this.cupTrialScout=false;a.requestDraw();},{icon:'cross',iconSize:15,radius:6,flat:true,ariaLabel:'关闭'});
    this.rect(tx,y+42,tw,1,C.line,0);
    const top=y+52;
    this.roundPortrait(stage.opponent,tx+22,top+22,22,tone,1.8);
    const mechW=stage.mechanic?this.measure(stage.mechanic,11,750)+32:0;
    this.text(player.name+' · '+Y.charName(stage.opponent),tx+54,top+12,15.5,C.text,850,'left',Math.max(90,tw-60-mechW));
    const pills=rivalPills(stage.stats);
    const subInfo=stage.name+' · '+stage.target+' 分'+(pills.length?' · '+pills.slice(0,2).join('  '):'');
    this.text(subInfo,tx+54,top+31,11,C.sub,650,'left',Math.max(90,tw-60-mechW));
    if(stage.mechanic)this.chip(stage.mechanic,tx+tw,top+21,tone,{align:'right',size:11,h:22,icon:stage.boss?'trophy':'bolt'});
    const mY=top+52;
    this.inkInset(tx,mY,tw,54,{color:tone,radius:7});
    this.text('机制',tx+12,mY+13,11,tone,800);
    this.fitWrap(stage.tip||player.style.scout,tx+50,mY+13,tw-60,38,C.text,{size:12,min:10,weight:650,lead:1.32});
    const cY=mY+61;
    this.inkInset(tx,cY,tw,44,{color:C.green,radius:7});
    this.text('应对',tx+12,cY+13,11,C.green,800);
    this.fitWrap(stage.counter||player.style.scout,tx+50,cY+13,tw-60,28,'#c8f5dc',{size:11.5,min:10,weight:650,lead:1.28});
    const kit=stage.kit.filter(Boolean),kY=cY+53;
    this.text('携带技能',tx,kY+8,11.5,C.dim,750);
    if(!kit.length)this.text('仅使用基础球路',tx+64,kY+8,12,C.sub,650);
    else{
      const kw=(tw-8*(kit.length-1))/kit.length,ky2=kY+21,kh=Math.max(48,y+h-ky2-12);
      kit.forEach((id,i)=>{
        const sk=Y.SKILLS[id],bx=tx+i*(kw+8),col=sk?.color||C.cyan;
        this.rect(bx,ky2,kw,kh,'rgba(8,17,30,.58)',6,this.alpha(col,.38),1);
        this.rect(bx+1,ky2+6,2.6,kh-12,col,1.3);
        this.skillIconTile(id,bx+24,ky2+kh/2,28);
        this.text(sk?.name||id,bx+46,ky2+kh*.34,13,C.text,850,'left',kw-54);
        this.text('消耗 '+(sk?.cost||0)+' 能量',bx+46,ky2+kh*.68,10.5,col,750,'left',kw-54);
      });
    }
  };
  P.cupStarterSkill=function(){
    const a=this.app,Y=this.YY,{hero,starter}=a.cupEntrant(),{x,y,w,h,foot}=layout(this,PAD);
    const format=a.cupRegistrationFormat(),trial=format.id==='trial';
    this.header('首发技能',Y.charName(hero)+(trial?' · 选招与流派偏好':' · 首发主动'),()=>a.back('tournament'));
    const key='starter:'+hero;
    if(this.cupStarterKey!==key){this.cupStarterKey=key;this.cupStarterDealAt=this.now;this.cupStarterPickAt=null;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.75);}
    const actsH=trial?Math.max(146,h-84):h,acts=Y.char(hero).acts,cw=(w-24)/3;
    const court=format.fixedCourt||a.settings.courtMode;
    acts.forEach((id,i)=>{
      const skill=Y.skillDescription(id,court),bx=x+i*(cw+12),sel=starter===id;
      const card={id:'learn:'+id,name:skill.name,kind:'主动解锁',icon:id,cost:Y.SKILLS[id]?.cost||0,desc:Y.skillGuide(id)?.tactic||skill.desc};
      this.cupTrialCard(card,bx,y,cw,actsH,{selected:sel,dim:!sel,pressed:this.isPressed('cup-start-'+id),dealAt:this.cupStarterDealAt,delay:i*.07,index:i,pickAt:sel?this.cupStarterPickAt:null});
      this.buttons.push({id:'cup-start-'+id,label:skill.name,x:bx,y,w:cw,h:actsH,onClick:()=>{if(a.cupStarter!==id){this.cupStarterPickAt=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.45);}a.cupStarter=id;}});
    });
    if(trial)this.cupStarterIntents(hero,x,y+actsH+11,w);
    this.text('角色被动 · '+Y.SKILLS[Y.char(hero).passive].name,x+2,foot+20,13,C.sub,700);
    const bw=Math.min(230,w*.34);
    this.button('cup-starter-done','带上'+Y.SKILLS[starter].short,x+w-bw,foot,bw,41,()=>a.back('tournament'),{primary:true,icon:'check',size:15});
  };
  P.cupStarterIntents=function(hero,x,iy,w){
    const a=this.app,Y=this.YY,R=Y.CupTrial,picked=a.cupRegistrationIntent(hero)||'free';
    const gap=6,chipW=(w-gap*5)/6,chipH=27,cy=iy+15;
    this.text(a.cupMedal?'勇者模式 · 随机发牌':'流派偏好 · 提高所选流派卡牌出现率',x+2,iy+4,10.5,a.cupMedal?C.dim:C.goldHi,800,'left',w-4);
    const opts=R.intents.concat(['free']);
    opts.forEach((id,i)=>{
      const ar=id==='free'?null:R.archetypes[id],col=ar?ar.color:C.cyan,sel=picked===id,bx=x+i*(chipW+gap);
      this.rect(bx,cy,chipW,chipH,sel?this.alpha(col,.26):'rgba(10,22,34,.74)',6,sel?C.goldHi:this.alpha(col,a.cupMedal?.2:.42),sel?1.6:1);
      if(sel)this.rect(bx+2,cy+1,chipW-4,2,col,1);
      const label=id==='free'?(w>560?'自由构筑':'自由'):ar.short;
      const showIcon=ar&&chipW>=76;
      if(showIcon){
        const tw=this.measure(label,11.5,850),ix=bx+chipW/2-tw/2-6;
        this.icon(ar.icon,ix,cy+chipH/2,11.5,sel?C.goldHi:this.alpha(col,a.cupMedal?.4:1));
        this.text(label,ix+9,cy+chipH/2+.5,11.5,sel?C.goldHi:this.alpha(col,a.cupMedal?.4:1),850,'left');
      }else{
        this.text(label,bx+chipW/2,cy+chipH/2+.5,11.5,sel?C.goldHi:this.alpha(col,a.cupMedal?.4:1),850,'center',chipW-6);
      }
      this.buttons.push({id:'cup-intent-'+id,label:id==='free'?'自由构筑':ar.name,x:bx,y:cy,w:chipW,h:chipH,disabled:!!a.cupMedal,onClick:()=>{
        if(a.cupMedal||picked===id)return;a.cupIntent=id;
        if(a.settings.sound!==false)Y.Audio.play('click',.72);
        this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.35);
      }});
    });
    const note=a.cupMedal?'勇者模式下将随机发牌，体验纯净挑战。'
      :picked==='free'?'自由构筑 · 按场馆主题与已持有卡牌发牌。'
      :R.archetypes[picked].name+' · '+R.intentNotes[picked];
    this.fitWrap(note,x+2,cy+chipH+7,w-4,26,a.cupMedal?C.sub:picked==='free'?C.sub:R.archetypes[picked].color,{size:10,min:8.5,weight:650,lead:1.25});
  };
  P.cupRewards=function(run,b){
    const a=this.app,Y=this.YY,R=Y.CupTrial,n=run.results.length,hand=R.hand(run),gold=R.rewardType(run)==='gold';
    const {x,y,w,h,foot}=b,cw=(w-24)/3,top=y+42,ch=h-44;
    const handKey=run.seed+':'+n+':'+(gold?'g':'n')+':'+hand.join(',');
    if(this.cupHandKey!==handKey){this.cupHandKey=handKey;this.cupHandDealAt=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+(gold?1.1:.85));}
    const dealAge=this.now-(this.cupHandDealAt||0),selected=this.cupRewardPick;
    const id=selected?.run===run&&selected.n===n&&hand.includes(selected.id)?selected.id:null;
    if(gold)this.cupVaultBackdrop(x-6,y-4,w+12,h+10,dealAge);
    if(gold){
      this.cupCrownEmblem(x+14,y+15,24,C.goldHi);
      this.text('藏宝室 · 遴选金卡',x+32,y+15,20,C.goldHi,900,'left',w*.54);
    }else{
      this.rect(x+2,y+6,3.2,17,C.cyan,1.6);
      this.text('第 '+n+' 场胜利 · 三选一',x+12,y+15,19.5,C.text,850,'left',w*.52);
    }
    const counts=synergyCountsOf(R,run);
    const activeSyn=R.synergies?R.synergies(run).filter(s=>s.level>0):[];
    const intent=run.format==='trial'?R.intentOf(run,n):null,owned=R.buildOf(run).cards;
    const guarantee=!gold&&R.guaranteed(run,n,owned);
    const rightChips=[];
    if(guarantee)rightChips.push({label:'偏好 · '+R.archetypes[guarantee].short,color:R.archetypes[guarantee].color,icon:R.archetypes[guarantee].icon});
    for(const s of activeSyn)rightChips.push({label:s.short+' '+s.count+'/'+(s.nextNeed||4),color:s.color,icon:s.icon});
    if(rightChips.length){
      let sx=x+w-2;
      for(const ch0 of rightChips.slice(0,2))sx-=this.chip(ch0.label,sx,y+15,ch0.color,{align:'right',size:10.5,h:21,icon:ch0.icon})+6;
    }else{
      const skText='主动 '+R.buildOf(run).skills.length+'/2 · '+Y.kitNames(R.buildOf(run).skills,true);
      this.text(skText,x+w-2,y+15,12,C.cyan,700,'right',w*.42);
    }
    hand.forEach((key,i)=>{
      const bx=x+i*(cw+12),card={...R.describe(key,run)},isSel=id===key;
      if(intent){
        const role=R.roles[intent]||{};
        for(const r of ['open','link','close'])if((role[r]||[]).includes(key)){card.role=R.roleNames[r];card.roleColor=R.archetypes[intent].color;break;}
      }
      this.cupTrialCard(card,bx,top,cw,ch,{
        selected:isSel,dim:!!id&&!isSel,pressed:this.isPressed('cup-reward-'+i),
        dealAt:this.cupHandDealAt,delay:(gold?.18:.04)+i*.08,index:i,spin:(i-1)*.04,
        pickAt:isSel?selected?.at:null,synergyBoost:boostTagsFor(R,counts,key),synergyCounts:counts,
      });
      this.buttons.push({id:'cup-reward-'+i,label:card.name,x:bx,y:top,w:cw,h:ch,onClick:()=>{
        this.cupRewardPick={run,n,id:key,idx:i,at:this.now};this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.45);
        if(a.settings.sound!==false)Y.Audio.play('click',.72);
      }});
    });
    this.button('cup-withdraw','退赛',x,foot,56,41,()=>a.leaveTournament(),{size:12.5});
    const offerVault=!gold&&n>=4&&R.hasStarWallet(run)&&!R.gate(run,n)?.open;
    const kitX=x+62,kitW=Math.round(w*(offerVault ? .15 : .22));
    this.button('cup-kit',(offerVault?'构筑':'本届构筑')+' · '+run.build.picks.length,kitX,foot,kitW,41,()=>a.show('cupBuild'),{icon:'cards',size:12.5});
    const leftRedraw=R.redrawsLeft?R.redrawsLeft(run):(run.build.redraw?0:1),usedHere=R.wasRedrawn?R.wasRedrawn(run,n):run.build.redraw===n;
    const midX=kitX+kitW+8,midW=Math.round(w*(offerVault ? .19 : .26)),vaultX=midX+midW+8,vaultW=Math.round(w*.17);
    const takeX=offerVault?vaultX+vaultW+8:vaultX,takeW=x+w-takeX;
    if(offerVault)this.cupVaultPurchase(run,n,vaultX,foot,vaultW);
    if(gold)this.text(n===9?'冠军金卡 · 刻入奖杯':'金门赐福 · 本届生效',midX+midW/2,foot+20,12,C.goldHi,750,'center',midW);
    else this.button('cup-redraw',usedHere?'本轮已换':leftRedraw>0?'换牌 · '+leftRedraw+'次':'换牌已用',midX,foot,midW,41,()=>{
      this.cupRewardPick=null;this.cupHandKey=null;a.redrawCupHand(run,n);
    },{icon:'retry',size:12.5,disabled:leftRedraw<=0||usedHere});
    const chosenCard=id?R.describe(id,run):null;
    this.button('cup-take',chosenCard?'收下 · '+chosenCard.name:'选一张加入构筑',takeX,foot,takeW,41,()=>{
      if(chosenCard&&selected){
        const st=TRIAL_STYLE[chosenCard.kind]||TRIAL_STYLE['球路'],bx=x+(selected.idx??1)*(cw+12);
        this.cupFlyFx={x0:bx+cw/2,y0:top+ch*.45,x1:kitX+kitW/2,y1:foot+20,color:st.ink,icon:chosenCard.icon,at:this.now};
        this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.52);
      }
      this.cupRewardPick=null;a.pickCupReward(run,n,id);
    },{icon:'check',size:15,primary:true,disabled:!id});
    if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
  };
  P.cupTrialStage=function(run,b){
    const a=this.app,Y=this.YY,R=Y.CupTrial,T=Y.Tournament,view=T.view(run),n=run.results.length,rank=view.rank;
    const {x,y,w,h,left,right,rx,foot}=b,idx=rank?n-1:n,s=view.current.stage;
    const player=view.field[s.opponent],tone=s.boss?C.gold:s.elite?C.orange:C.cyan,by=y+36,bh=h-36;
    const still=!!this.P.web?.reducedMotion?.();
    const actTitle=s.chapter||R.acts[s.act];
    this.text(actTitle,x+2,y+14,19,C.text,850);
    const actW=this.measure(actTitle,19,850);
    this.text('第 '+(idx+1)+' / 9 关',x+actW+12,y+14,12.5,tone,800);
    const activeSyn=R.synergies?R.synergies(run).filter(sy=>sy.level>0):[];
    const progW=Math.min(220,right*.72),progX=x+w-progW;
    if(activeSyn.length&&w>640){
      const chipX=x+actW+84;
      if(chipX+130<progX)this.chip(activeSyn[0].short+' · '+activeSyn[0].activeTier.name,chipX,y+14,activeSyn[0].color,{size:10.5,h:20,icon:activeSyn[0].icon});
    }
    this.cupProgress(progX,y+14,progW,9,n,rank?-1:n,C.gold);
    this.cupStadium(s.venue,x,by,left,bh,tone,{left:.52});
    const title=rank?(rank===1?(run.build.medal?'勇者通关':'九关夺冠'):'止步第 '+n+' 关'):s.name;
    if(rank===1){
      this.cupRays(x+left*.74,by+bh*.46,Math.min(left,bh)*.62,.24,still?0:this.now*.18,C.goldHi);
      this.cupAward(run.series,x+left*.74,by+bh*.47,Math.min(left*.46,bh*.77),true);
    }else{
      const figLift=still?0:Math.sin(this.now*1.8)*2;
      this.homeFigure(s.opponent,x+left*.50,by+bh*.035+figLift,left*.49,bh*.81);
    }
    const tx=x+18,tw=left*.54;
    this.text(rank?'本届成绩':(s.boss?'馆主':s.elite?'精英':'常规')+' · '+s.target+' 分',tx,by+bh*.15,12,tone,800,'left',tw);
    this.text(title,tx,by+bh*.33,Math.min(28,tw/5.4),C.text,900,'left',tw);
    this.text(player.name+' · '+Y.charName(s.opponent),tx,by+bh*.49,13,C.sub,700,'left',tw);
    if(!rank){
      // 左侧展示对手关键属性胶囊（不与右侧机制重复），一眼看出威胁维度
      const pills=rivalPills(s.stats);
      if(pills.length){
        let px0=tx;const py0=by+bh*.64;
        for(const p of pills.slice(0,2)){
          const pw0=this.measure(p,10,800)+12;
          if(px0+pw0>tx+tw+16)break;
          this.rect(px0,py0-9,pw0,18,this.alpha(tone,.16),4,this.alpha(tone,.55),.9);
          this.text(p,px0+pw0/2,py0+.4,10,tone,800,'center');
          px0+=pw0+5;
        }
      }else if(s.energy||s.both){
        const tag=s.both?'双方开局 +'+s.both+'能':'对手开局 +'+s.energy+'能';
        this.chip(tag,tx,by+bh*.64,tone,{size:10,h:19,icon:'bolt'});
      }else if(s.mechanic){
        this.chip(s.mechanic,tx,by+bh*.64,tone,{size:10,h:19,icon:s.boss?'trophy':'bolt'});
      }
    }
    this.rect(tx,by+bh-44,left-36,1,C.line,0);
    const metaMarks=Y.Profile.d.tournament.progress.marks||0;
    if(rank){
      this.text(run.build.medal?'勇者勋章 · 纯净通关记录':'出战 · '+Y.charName(run.hero)+'  ·  ✦ '+metaMarks+' 羽印',tx,by+bh-21,12,C.goldHi,750,'left',left-36);
    }else{
      const plan=T.activePlan(run),pSt=PLAN[plan.id]||PLAN.attack;
      const balance=R.hasStarWallet(run)?' · 余'+R.starBalance(run)+'星':'';
      const planLabel='战术 · '+plan.name+balance;
      this.button('cup-plan-detail',planLabel,tx,by+bh-38,left-36,32,()=>{this.cupInfo='plan';a.requestDraw();},
        {icon:'cards',size:12,accent:pSt.color,color:C.text});
    }
    const pad=14,px=rx+pad,pw=right-2*pad;
    this.kineticBlade(rx,by,right,bh,{slantL:4,accent:tone,accentWidth:2.4,top:'#233f54',bot:'#0f2131'});
    if(rank){
      this.text(rank===1?'羽冠已入柜':'试炼战绩总结',px,by+bh*.13,20,rank===1?C.goldHi:C.text,850);
      const kpiY=by+bh*.26,kpiW=(pw-12)/3,kpiH=44;
      const kpis=[
        ['胜场',run.results.filter(v=>v[0]>v[1]).length+'/9',C.cyan],
        ['战术星',String(run.stars),C.goldHi],
        ['卡牌',run.build.picks.length+'张',C.green],
      ];
      kpis.forEach(([k,v,col],i)=>{
        const kx=px+i*(kpiW+6);
        this.rect(kx,kpiY,kpiW,kpiH,'rgba(8,17,30,.56)',6,this.alpha(col,.32),.9);
        this.text(v,kx+kpiW/2,kpiY+16,15,col,850,'center',kpiW-8);
        this.text(k,kx+kpiW/2,kpiY+34,10,C.dim,700,'center',kpiW-8);
      });
      if(activeSyn.length){
        let sx=px,sy=kpiY+kpiH+18;
        for(const s0 of activeSyn){
          const lb=s0.short+'·'+s0.count,cw0=this.measure(lb,10.5,700)+28;
          if(sx+cw0>px+pw){sx=px;sy+=24;}
          sx+=this.chip(lb,sx,sy,s0.color,{size:10.5,h:20,icon:s0.icon})+6;
        }
      }else{
        const topSyn=R.synergies?R.synergies(run).filter(s0=>s0.count>0).sort((a1,b1)=>b1.count-a1.count)[0]:null;
        this.text(topSyn?'最高进度 · '+topSyn.name+' '+topSyn.count+'/2':'暂无激活流派共鸣',px,kpiY+kpiH+20,12,C.dim,700,'left',pw);
      }
      const prog=Y.Profile.d.tournament.progress;
      this.text('最佳 '+prog.best+'/9  ·  勇者通关 '+prog.braveCrowns+' 次  ·  ✦ '+(prog.marks||0)+' 羽印',px,by+bh-18,11.5,C.sub,650,'left',pw);
      const vault=rank===1&&R.hasStarWallet(run)&&!R.gate(run,n)?.open;
      const kitW=vault?Math.floor((left-8)/2):left;
      this.button('cup-kit','回看构筑',x,foot,kitW,41,()=>a.show('cupBuild'),{icon:'cards',size:14});
      if(vault)this.cupVaultPurchase(run,n,x+kitW+8,foot,left-kitW-8);
      this.button('cup-new','报名下一届',rx,foot,right,41,()=>a.leaveTournament(),{primary:true,icon:'next',size:15});
      if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
      return;
    }
    if(s.fork){
      const lane=run.build.lanes[R.laneIndex(run,n)],locked=!!T.tossOf(run,n);
      this.text('抉择路线',px,by+16,15.5,C.text,850);
      this.text(locked?'已锁定':'点选对比后开赛',px+pw,by+16,11,C.dim,650,'right');
      const rh=(bh-34)/2;
      for(const [i,key] of ['club','elite'].entries()){
        const elite=key==='elite',alt=R.stage(run,n,elite),yy=by+29+i*rh,cardH=rh-6,ink=elite?C.orange:C.green,sel=key===lane;
        this.rect(px,yy,pw,cardH,sel?this.alpha(ink,.18):'rgba(10,22,35,.80)',7,sel?ink:this.alpha(ink,.32),sel?1.8:1);
        this.rect(px+1,yy+6,3,cardH-12,ink,1.5);
        this.roundPortrait(alt.opponent,px+26,yy+cardH*.40,Math.min(16,cardH*.24),ink,sel?2:1.3);
        this.text(Y.charName(alt.opponent),px+26,yy+cardH-10,9.5,C.sub,700,'center',44);
        const infoX=px+52,infoW=pw-60;
        const rewardTag=elite?'珍藏 · 金门+12%':'契约卡';
        const rTagW=this.measure(rewardTag,9.5,800)+10,checkSpace=sel?18:0;
        const titleW=Math.max(54,infoW-rTagW-checkSpace-6);
        this.text((elite?'精英 · ':'常规 · ')+alt.name,infoX,yy+15,12,sel?C.goldHi:C.text,850,'left',titleW);
        const rbx=px+pw-checkSpace-rTagW-4;
        this.rect(rbx,yy+7,rTagW,16,this.alpha(elite?C.gold:C.cyan,.16),4,this.alpha(elite?C.gold:C.cyan,.55),.85);
        this.text(rewardTag,rbx+rTagW/2,yy+15.4,9.5,elite?C.goldHi:C.cyan,800,'center');
        if(sel)this.icon('check',px+pw-12,yy+15,12,C.goldHi);
        const summary=alt.affix?'['+alt.affix.name+'] '+alt.affix.desc:(alt.mechanic?'['+alt.mechanic+'] ':'')+(alt.tip||player.style.scout);
        this.fitWrap(summary,infoX,yy+30,infoW,Math.max(24,cardH-31),C.sub,{size:10.5,min:8.5,weight:600,lead:1.26});
        this.buttons.push({id:'cup-lane-'+key,label:elite?'挑战精英':'常规球场',x:px,y:yy,w:pw,h:cardH,disabled:locked,onClick:()=>a.chooseCupLane(run,n,key)});
      }
    }else{
      this.text(s.boss?'馆主情报':'对手情报',px,by+17,15.5,tone,850,'left',pw-74);
      this.button('cup-scout-detail','详细剖析',px+pw-70,by+6,70,23,()=>{this.cupTrialScout=true;this.cupScoutAt=this.now;a.requestDraw();},{size:10.5,radius:5,flat:true,color:tone});
      const tipBoxY=by+33,tipBoxH=Math.max(56,Math.round(bh*.31));
      this.inkInset(px,tipBoxY,pw,tipBoxH,{color:tone,radius:6});
      if(s.mechanic)this.text('机制 · '+s.mechanic,px+10,tipBoxY+11,11,tone,850,'left',pw-20);
      this.fitWrap(s.tip||player.style.scout,px+10,tipBoxY+(s.mechanic?24:11),pw-18,tipBoxH-(s.mechanic?26:12),C.text,{size:11.5,min:9.5,weight:650,lead:1.3});
      const counterY=tipBoxY+tipBoxH+6,counterH=Math.max(36,Math.round(bh*.19));
      this.inkInset(px,counterY,pw,counterH,{color:C.green,radius:6});
      this.text('应对',px+10,counterY+11,10.5,C.green,850);
      this.fitWrap(s.counter||player.style.scout,px+40,counterY+11,pw-48,counterH-8,'#c8f5dc',{size:11,min:9.5,weight:650,lead:1.25});
      // 对手招式：用实际技能图标徽章呈现，更直观
      const kit=s.kit.filter(Boolean),sy=counterY+counterH+16;
      this.text('招式',px,sy,11,C.dim,750);
      if(!kit.length){
        this.text('基础球路',px+34,sy,11.5,C.cyan,750);
      }else{
        let kx=px+34;
        for(const sid of kit){
          const sk=Y.SKILLS[sid],sn=sk?.short||sk?.name||sid,col=sk?.color||C.cyan;
          const sw0=22+this.measure(sn,10.5,750)+10;
          if(kx+sw0>px+pw+2)break;
          this.rect(kx,sy-11,sw0,22,'rgba(8,17,30,.64)',5,this.alpha(col,.42),.9);
          this.skillIconTile(sid,kx+11,sy,16);
          this.text(sn,kx+22,sy+.3,10.5,col,750,'left');
          kx+=sw0+6;
        }
      }
      const plan=T.activePlan(run),fY=by+bh-14;
      this.rect(px,fY-14,pw,1,C.line,0);
      this.icon('star',px+8,fY,13,C.gold);
      const buffText=!run.build?.medal?plan.effect:'',buffW=buffText?this.measure(buffText,10,800)+12:0;
      this.text('目标 · '+plan.goal,px+21,fY,11.5,C.goldHi,750,'left',Math.max(80,pw-24-buffW));
      if(buffText){
        const pSt=PLAN[plan.id]||PLAN.attack;
        this.rect(px+pw-buffW,fY-8.5,buffW,17,this.alpha(pSt.color,.16),4,this.alpha(pSt.color,.5),.85);
        this.text(buffText,px+pw-buffW/2,fY+.4,10,pSt.hi,800,'center');
      }
    }
    this.button('cup-withdraw','退赛',x,foot,67,41,()=>a.leaveTournament(),{size:13});
    this.button('cup-kit','本届构筑 · '+run.build.picks.length+' 张',x+74,foot,left-74,41,()=>a.show('cupBuild'),{icon:'cards',size:14});
    const ready=R.canPlay(run),toss=T.tossOf(run,n);
    const label=!ready?'先选择路线':!toss?'投币开赛':run.retryRound===n+1?'开始重试':'开始本关';
    this.button('cup-play',label,rx,foot,right,41,()=>a.playTournamentRound(),{primary:true,disabled:!ready,icon:'play',size:16});
    if(this.cupTrialScout)this.drawTrialScout(run,s,player);
    if(this.cupInfo==='plan')this.drawCupInfo(run,view.current,view.current.mine,s.opponent,player);
    else this.cupInfoShown=null;
    if(this.cupToss)this.drawCupToss();
    if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
  };
  P.cupBuild=function(){
    const a=this.app,Y=this.YY,R=Y.CupTrial,run=Y.Profile.d.tournament.run;
    this.header('本届构筑','',()=>a.back('tournament'));if(!run?.build)return;
    const {x,y,left,rx,right,h}=layout(this,PAD),{skills}=R.buildOf(run),picks=run.build.picks;
    this.cupStadium('arena',x,y,left,h,C.cyan,{left:.54});
    this.homeFigure(run.hero,x+left*.48,y+4,left*.50,h*.74);
    const tx=x+15,tw=left*.54;
    this.text(Y.charName(run.hero),tx,y+22,21,C.text,900,'left',tw);
    this.text(run.build.medal?'勇者勋章 · 纯净挑战':'常规构筑',tx,y+43,11.5,C.gold,750,'left',tw);
    // 主动技能实体槽位（2 格）
    const slotW=(tw-6)/2,slotH=28,slotY=y+54;
    for(let i=0;i<2;i++){
      const sid=skills[i],sx=tx+i*(slotW+6),sk=sid?Y.SKILLS[sid]:null,col=sk?.color||C.dim;
      this.rect(sx,slotY,slotW,slotH,sid?'rgba(8,20,34,.74)':'rgba(8,17,30,.42)',5,this.alpha(col,sid?.52:.22),sid?1.1:.9);
      if(sid){
        this.skillIconTile(sid,sx+14,slotY+slotH/2,18);
        this.text(sk.short||sk.name,sx+27,slotY+slotH/2+.3,11,col,800,'left',slotW-31);
      }else{
        this.text('空技槽',sx+slotW/2,slotY+slotH/2+.3,10,C.dim,650,'center',slotW-8);
      }
    }
    const curStats=R.loadout(run,{}).stats,baseStats=Y.buildStats(run.build.medal?{}:{char:run.hero,...run.build.gear});
    const statY=slotY+slotH+9,colW=(tw-6)/2,rowH=24;
    STAT_ROWS.forEach(([label,key,inv],i)=>{
      const bx=tx+(i%2)*(colW+6),by=statY+Math.floor(i/2)*(rowH+4);
      const delta=Math.round(((curStats[key]||1)/(baseStats[key]||1)-1)*100),good=inv?delta<0:delta>0;
      const valCol=delta===0?C.sub:good?C.green:C.red;
      this.rect(bx,by,colW,rowH,'rgba(8,17,30,.66)',5,this.alpha(valCol,delta?.48:.18),.9);
      this.text(label,bx+7,by+rowH/2,10.5,C.dim,700,'left');
      this.text(delta===0?'基准':(delta>0?'+':'')+delta+'%',bx+colW-7,by+rowH/2,11,valCol,850,'right');
    });
    const gear=run.build.gear;
    this.text(gear?Y.gear(gear.racket).name+' · '+Y.gear(gear.shoe).name:'装备与试炼天赋封存',tx,y+h-16,11,C.sub,650,'left',left-30);
    const canSwitch=R.canSetIntent(run);
    if(run.format==='trial'&&run.build.version===2){
      const intent=R.intentOf(run),swY=statY+3*(rowH+4)+7,switchW=108;
      const labelW=left-30-(canSwitch?switchW+8:0);
      this.text(intent?'流派偏好 · '+R.archetypes[intent].name:'流派偏好 · 自由构筑',tx,swY+2,12,intent?R.archetypes[intent].color:C.cyan,800,'left',labelW);
      this.text(intent?'优先出现同流派卡牌':'按场馆与持牌发牌',tx,swY+17,10,C.dim,650,'left',labelW);
      if(canSwitch)this.button('cup-intent-switch','切换偏好',x+left-15-switchW,swY-3,switchW,28,()=>{this.cupIntentOpen=run;this.cupIntentAt=this.now;a.requestDraw();},{icon:'retry',size:11,radius:5});
    }
    const syns=R.synergies?R.synergies(run):[],active=syns.filter(s=>s.level>0);
    this.text('流派共鸣',rx+2,y+11,14.5,C.goldHi,850);
    this.text('已收 '+picks.length+' 张',rx+right-2,y+11,12,C.sub,700,'right');
    const sw=(right-16)/5,syY=y+25,syH=36;
    const curIntent=R.intentOf(run);
    const focusSyn=syns.find(s=>s.id===this.cupBuildSyn)
      ||[...active].sort((a1,b1)=>b1.level-a1.level||b1.count-a1.count)[0]
      ||syns.find(s=>s.count>0)
      ||syns.find(s=>s.id===curIntent)
      ||syns[0]||null;
    syns.forEach((s,i)=>{
      const bx=rx+i*(sw+4),lit=s.level>0,sel=focusSyn?.id===s.id;
      this.rect(bx,syY,sw,syH,sel?this.alpha(s.color,.26):lit?this.alpha(s.color,.15):'rgba(12,24,36,.74)',5,sel?C.goldHi:lit?s.color:'rgba(154,205,240,.16)',sel?1.6:lit?1.3:.9);
      this.text(s.short,bx+sw/2,syY+11,11,sel||lit?s.color:C.dim,800,'center');
      const ratio=Math.min(1,s.count/4),bw0=sw-14;
      this.rect(bx+7,syY+22,bw0,3,'rgba(154,205,240,.16)',1.5);
      if(ratio>0)this.rect(bx+7,syY+22,Math.max(4,bw0*ratio),3,s.color,1.5);
      this.text(s.count+'/'+(s.nextNeed||4),bx+sw/2,syY+31,9.5,lit?C.goldHi:C.dim,750,'center');
      this.buttons.push({id:'cup-syn-'+s.id,label:s.name,x:bx,y:syY,w:sw,h:syH,onClick:()=>{this.cupBuildSyn=s.id;a.requestDraw();}});
    });
    const descY=syY+syH+6,descH=52;
    if(focusSyn){
      const tier=focusSyn.activeTier||focusSyn.tiers[0];
      const nextTier=focusSyn.level===1?focusSyn.tiers[1]:null;
      this.inkInset(rx,descY,right,descH,{color:focusSyn.color,radius:6});
      this.text(focusSyn.name+' · '+tier.need+'件「'+tier.name+'」',rx+10,descY+11,11,focusSyn.color,850,'left',right-82);
      const stLabel=focusSyn.level>=2?'满阶激活':focusSyn.level===1?'已激活 · 差'+(4-focusSyn.count)+'满阶':'差 '+(tier.need-focusSyn.count)+' 张';
      this.text(stLabel,rx+right-10,descY+11,9.5,focusSyn.level>0?C.goldHi:C.dim,750,'right',76);
      this.fitWrap(tier.desc,rx+10,descY+24,right-20,descH-22,C.text,{size:10.5,min:9,weight:600,lead:1.24});
      if(nextTier&&descH>54)this.text('4件：'+nextTier.name,rx+right-10,descY+descH-8,9,C.dim,650,'right');
    }
    const listY=descY+descH+6,listH=y+h-listY;
    if(!picks.length){this.wrap('赢得对局后，在三选一中选择强化卡牌加入构筑。',rx+3,listY+24,right-15,13.5,C.sub,20);return;}
    const rows=picks.map(p=>{const c=R.describe(p.id,run),lines=this.lines(c.desc,right-58,11,600);return {p,c,lines,height:Math.max(48,28+lines.length*14.5)};});
    this.scrollArea('cup-build-list',rx,listY,right,listH,rows.reduce((s,v)=>s+v.height+5,0),yy=>{
      for(const {p,c,lines,height} of rows){
        const st=TRIAL_STYLE[c.kind]||TRIAL_STYLE['球路'],ink=st.ink;
        this.rect(rx,yy,right,height,c.kind==='金色'?'#2c2416':'#132637',6,this.alpha(ink,.46),1);
        this.rect(rx+1,yy+5,2.8,height-10,ink,1.4);
        this.circle(rx+22,yy+height/2,13,this.alpha(ink,.16),this.alpha(ink,.5),1);
        if(Y.SKILLS?.[c.icon])this.skillIconTile(c.icon,rx+22,yy+height/2,18);
        else this.icon(c.icon||'spark',rx+22,yy+height/2,13,ink);
        this.text(c.name,rx+42,yy+13,13,ink,850,'left',right-118);
        this.text('第'+p.round+'关 · '+c.kind,rx+right-10,yy+13,10,this.alpha(ink,.85),750,'right',74);
        lines.forEach((line,i)=>this.text(line,rx+42,yy+30+i*14.5,11,C.sub,600,'left',right-52));
        yy+=height+5;
      }
    });
    if(canSwitch&&this.cupIntentOpen===run)this.drawCupIntentSwitch(run);
  };
  /** 幕间切换流派偏好：影响后续发牌方向，已获得卡牌全部保留 */
  P.drawCupIntentSwitch=function(run){
    const a=this.app,Y=this.YY,R=Y.CupTrial;
    const box=this.cupModal(540,296,{at:this.cupIntentAt??(this.cupIntentAt=this.now),accent:C.gold,onScrim:()=>{this.cupIntentOpen=false;a.requestDraw();}});
    const {x,y,w}=box,tx=x+20,tw=w-40,gap=8,cw2=(tw-gap*2)/3,ch2=64;
    this.text('切换流派偏好',tx,y+26,19.5,C.goldHi,850,'left',tw);
    this.text('后续发牌将向新流派倾斜，已获得的卡牌全部保留。',tx,y+45,11.5,C.sub,650,'left',tw);
    const opts=R.intents.concat(['free']),cur=R.intentOf(run)||'free';
    opts.forEach((id,i)=>{
      const free=id==='free',ar=free?null:R.archetypes[id],col=free?C.cyan:ar.color,sel=cur===id;
      const bx=tx+(i%3)*(cw2+gap),by=y+60+Math.floor(i/3)*(ch2+8);
      this.rect(bx,by,cw2,ch2,sel?this.alpha(col,.22):'rgba(10,22,34,.74)',6,sel?C.goldHi:this.alpha(col,.42),sel?1.6:1);
      this.text(free?'自由构筑':ar.name,bx+cw2/2,by+17,12.5,sel?C.goldHi:col,850,'center',cw2-8);
      this.fitWrap(free?'按场馆与已持有卡牌自由发牌。':R.intentNotes[id],bx+8,by+24,cw2-16,ch2-28,sel?C.text:C.sub,{size:9.5,min:8.5,weight:600,lead:1.2});
      this.buttons.push({id:'cup-intent-pick-'+id,label:free?'自由构筑':ar.name,x:bx,y:by,w:cw2,h:ch2,disabled:sel,onClick:()=>{
        if(!R.setIntent(run,id))return;
        Y.Profile.save();this.cupIntentOpen=false;
        if(a.settings.sound!==false)Y.Audio.play('ready',.86);
        a.requestDraw();
      }});
    });
    const by2=y+60+2*(ch2+8);
    this.text('本届仅有一次切换机会',tx,by2+16,11,C.dim,650,'left',tw-116);
    this.button('cup-intent-cancel','保持现状',tx+tw-104,by2+2,104,30,()=>{this.cupIntentOpen=false;a.requestDraw();},{radius:5,size:12.5});
  };
  /** 试炼路线：三幕山径 + 右侧情报台 */
  P.cupTrialMap=function(run){
    const a=this.app,Y=this.YY,R=Y.CupTrial,n=run.results.length,rank=Y.Tournament.view(run).rank;
    const top=Math.max(55,this.capB+5),foot=this.H-53,w=Math.min(1060,this.W-2*PAD),x=(this.W-w)/2,y=top,h=Math.min(400,foot-top-4);
    const g=this.g,still=!!this.P.web?.reducedMotion?.();
    if(still)this.cupMapAt=this.now-9;
    else if(!(this.now-(this.cupMapSeen??-9)<.25))this.cupMapAt=this.now;
    this.cupMapSeen=this.now;
    const age=this.now-this.cupMapAt,inspectIdx=this.cupMapInspect!=null?this.cupMapInspect:Math.min(8,n);
    this.header('试炼路线',Y.charName(run.hero)+(run.build.medal?' · 勇者勋章':''),()=>a.back('tournament'));
    const wins=run.results.filter(v=>v[0]>v[1]).length;
    this.text('胜场 '+wins+' / 9'+(run.stars?'　战术星 '+run.stars:''),Math.min(this.capL,x+w)-2,28,12,C.goldHi,750,'right');

    const gap=12,leftW=Math.round((w-gap)*.635),rightW=w-leftW-gap,rx=x+leftW+gap;
    const rowGap=9,rowH=(h-rowGap*2)/3;
    const gateW=Math.max(56,Math.min(62,Math.round(leftW*.13)));
    const lead=Math.max(6,Math.min(9,Math.round(leftW*.02))),conn=Math.max(8,Math.min(13,Math.round(leftW*.022)));
    const nodeW=(leftW-gateW-lead-conn*2)/3;
    const pr=Math.min(13,rowH*.16),txOff=8+pr*2+5,tw=nodeW-txOff-6;
    const nameSize=Math.min(12.5,Math.floor(tw/6*2)/2),subSize=Math.min(10,Math.floor(tw/5.8*2)/2);
    const gateLabel=Math.min(10.5,(gateW-10)/3.2),gateChapter=Math.min(10,(gateW-10)/4.5);
    const nodeX=j=>x+gateW+lead+j*(nodeW+conn);

    for(let k=0;k<3;k++){
      const col=ACT_TONE[k],gy=y+k*(rowH+rowGap),cy=gy+rowH/2;
      const rowAge=age-k*.07,re=still?1:this.easeOut(Math.max(0,rowAge)/.34);
      const actDone=n>=(k+1)*3,actLive=!rank&&n>=k*3&&n<(k+1)*3;
      g.save();g.globalAlpha*=.18+re*.82;g.translate(0,(1-re)*10);
      this.rect(x-5,gy-4,leftW+10,rowH+8,'rgba(7,16,27,.30)',10,'rgba(154,205,240,.07)',1);
      if(k){const py0=gy-rowGap;g.strokeStyle=this.alpha(ACT_TONE[k-1],n>=k*3?.85:.32);g.lineWidth=1.6;g.beginPath();g.moveTo(x+gateW/2+2,py0+1);g.lineTo(x+gateW/2+2,gy-1);g.stroke();this.circle(x+gateW/2+2,gy-rowGap/2,2.2,this.alpha(ACT_TONE[k-1],n>=k*3?.95:.5));}
      // 幕门
      this.rect(x+1,gy+4,gateW,rowH,'rgba(2,6,14,.38)',6);
      this.rect(x,gy,gateW,rowH,this.grad(x,gy,x+gateW*.7,gy+rowH,[[0,actLive?this.mixHex('#22384c',col,.20):'#1a2c3f'],[1,'#0c1928']]),6,this.alpha(col,actLive?.9:actDone?.55:.26),actLive?1.5:1);
      this.rect(x+1,gy+7,2.6,rowH-14,col,1.3);
      const gcx=x+gateW/2+2;
      this.text('第 '+(k+1)+' 幕',gcx,gy+14,gateLabel,col,800,'center',gateW-10);
      if(actDone){const sy=gy+rowH*.52,sr=Math.min(13,rowH*.17);this.circle(gcx,sy,sr,this.grad(gcx-sr,sy-sr,gcx+sr,sy+sr,[[0,C.goldHi],[1,C.goldLo]]),'rgba(58,42,16,.55)',1);this.icon('check',gcx,sy+.5,sr*1.25,'#3a2a10');}
      else this.text(String(k+1),gcx,gy+rowH*.52,Math.min(30,rowH*.36),this.alpha(col,actLive?.96:.42),900,'center');
      this.text(R.stage(run,k*3).chapter||R.acts[k],gcx,gy+rowH-15,gateChapter,actLive?C.text:C.sub,700,'center',gateW-10);
      // 轨道（修复：使用全局关次 i 而非幕内索引 j）
      for(let j=0;j<3;j++){
        const i=k*3+j,x0=j?nodeX(j-1)+nodeW:x+gateW,x1=nodeX(j),lit=i<=n,flow=!still&&i===n&&!rank;
        const forked=!lit&&R.stage(run,i).fork&&!run.build.lanes[R.laneIndex(run,i)];
        this.rect(x0,cy-1,Math.max(1,x1-x0),2,'rgba(154,205,240,.16)',1);
        if(lit)this.rect(x0,cy-1,Math.max(1,x1-x0),2,this.grad(x0,0,x1,0,[[0,this.alpha(C.gold,.35)],[1,flow?col:C.gold]]),1);
        if(flow||forked){g.save();g.strokeStyle=flow?this.alpha(C.goldHi,.95):this.alpha(col,.6);g.lineWidth=2;g.setLineDash([4,4]);if(flow)g.lineDashOffset=-this.now*22;g.beginPath();g.moveTo(x0,cy);g.lineTo(x1,cy);g.stroke();g.restore();}
        if(forked){g.save();g.translate(x1,cy);g.rotate(Math.PI/4);this.rect(-3,-3,6,6,'#0d1a29',1,col,1.2);g.restore();}
        else this.circle(x1,cy,lit?2.6:2,lit?C.goldHi:'rgba(154,205,240,.3)',null);
      }
      for(let j=0;j<3;j++){
        const i=k*3+j,s=R.stage(run,i),score=run.results[i],xx=nodeX(j),yy=gy;
        const done=!!score,won=done&&score[0]>score[1],cur=i===n&&!rank,chosen=inspectIdx===i,reached=done||cur||rank===1;
        const tone=s.boss?C.gold:s.elite?C.orange:col;
        const ne=still?1:this.easeOut(Math.max(0,rowAge-j*.05)/.34);
        g.save();g.globalAlpha*=(.2+ne*.8)*(reached?1:.62);g.translate(0,(1-ne)*12);
        this.rect(xx+1,yy+4,nodeW,rowH,'rgba(2,6,14,.44)',7);
        g.save();this.YY.rr(g,xx,yy,nodeW,rowH,7);g.clip();
        this.venuePreview(s.venue,xx,yy,nodeW,rowH,0);
        g.fillStyle=this.grad(xx,0,xx+nodeW,0,[[0,'rgba(7,16,27,.94)'],[.42,'rgba(8,18,30,.70)'],[1,'rgba(9,20,33,.22)']]);g.fillRect(xx,yy,nodeW,rowH);
        g.fillStyle=this.grad(0,yy,0,yy+rowH,[[0,'rgba(6,14,24,.16)'],[.5,'rgba(6,14,24,0)'],[1,'rgba(5,12,21,.76)']]);g.fillRect(xx,yy,nodeW,rowH);
        if(cur){const p=.5+.5*Math.sin(this.now*3.2);g.fillStyle=this.alpha(tone,.06+p*.05);g.fillRect(xx,yy,nodeW,rowH);}
        g.restore();
        this.rect(xx+7,yy+1,nodeW-14,s.boss?2:1.6,this.grad(xx+7,0,xx+nodeW-7,0,[[0,tone],[1,this.alpha(tone,0)]]),0);
        if(cur){const p=.5+.5*Math.sin(this.now*3.2);this.rect(xx-2-p*1.4,yy-2-p*1.4,nodeW+4+p*2.8,rowH+4+p*2.8,null,9,this.alpha(tone,.20+p*.22),1.4);}
        this.rect(xx,yy,nodeW,rowH,null,7,chosen?C.goldHi:cur?tone:done?this.alpha(won?C.gold:C.red,.75):this.alpha(tone,s.boss?.48:.3),chosen?2:cur?1.6:1);
        if(chosen){this.inkTicks(xx+4,yy+4,nodeW-8,rowH-8,this.alpha(C.goldHi,.55),6,3);if(!still)this.inkSheen(xx,yy,nodeW,rowH,{radius:7,period:3.4,alpha:.22,width:Math.min(70,nodeW*.5)});}
        this.rect(xx+7,yy+7,21,15,'rgba(6,13,23,.74)',4,this.alpha(tone,.52),.9);
        this.text(String(i+1).padStart(2,'0'),xx+17.5,yy+14.8,9.5,tone,850,'center');
        this.icon(s.boss?'trophy':s.fork?'map':'racket',xx+36,yy+14.5,12,this.alpha(tone,.92));
        const tag=score?score.join(':'):cur?'当前关':s.target+' 分';
        const tagCol=score?(won?C.goldHi:'#ffc0b6'):cur?C.goldHi:C.sub,tagW=this.measure(tag,10,800)+12;
        this.rect(xx+nodeW-tagW-7,yy+7,tagW,16,score?(won?'rgba(255,207,118,.20)':'rgba(255,150,139,.18)'):cur?this.alpha(C.gold,.22):'rgba(6,13,23,.66)',4,this.alpha(score?(won?C.gold:C.red):cur?C.goldHi:'rgba(154,205,240,.24)',.85),.9);
        this.text(tag,xx+nodeW-tagW/2-7,yy+15.3,10,tagCol,800,'center');
        const px=xx+8+pr,py=yy+rowH-8-pr,tx=xx+txOff;
        this.roundPortrait(s.opponent,px,py,pr,cur||chosen?tone:this.alpha(tone,.55),cur||chosen?1.8:1.1);
        if(!reached){const lx=px+pr-2,ly=py+pr-2;this.circle(lx,ly,5.6,'#0d1a29','rgba(161,186,208,.55)',1);this.icon('lock',lx,ly,7.5,'rgba(161,186,208,.8)');}
        this.text(s.name,tx,py-7,nameSize,cur||chosen?C.goldHi:C.text,850,'left',tw);
        this.text(done?Y.charName(s.opponent):(s.mechanic?'['+s.mechanic+']':''),tx,py+8,subSize,done?(won?C.gold:C.red):C.sub,700,'left',tw);
        g.restore();
        this.buttons.push({id:'cup-map-node-'+i,label:s.name,x:xx,y:yy,w:nodeW,h:rowH,onClick:()=>{if(this.cupMapInspect!==i){this.cupMapInspect=i;this.cupMapPickAt=this.now;}a.requestDraw();}});
      }
      g.restore();
    }

    // 右侧情报台
    const sel=R.stage(run,inspectIdx),selTone=sel.boss?C.gold:sel.elite?C.orange:C.cyan;
    const ie=still?1:this.easeOut(Math.max(0,age-.14)/.36),pickAge=this.cupMapPickAt!=null&&!still?this.now-this.cupMapPickAt:9;
    const pe=still?1:this.easeOut(Math.min(1,Math.max(0,pickAge)/.24));
    g.save();g.globalAlpha*=(.18+ie*.82)*(.35+pe*.65);g.translate((1-ie)*16,0);
    this.kineticBlade(rx,y,rightW,h,{slantL:5,accent:selTone,accentWidth:2.6,top:'#25405a',bot:'#0e1d2e'});
    const px=rx+13,pw=rightW-26,lhOf=s=>Math.round(s*1.32*10)/10;
    const tip=sel.tip||'常规对局，无额外场地机制。',counter=sel.counter||'—';
    const oppH=Math.min(36,Math.round(h*.13)),footH=26,gapY=6;
    let bannerH=Math.round(h*.22),ts=11.5,cs=11,tLines=[],cLines=[];
    for(let guard=0;guard<12;guard++){
      tLines=this.lines(tip,pw-22,ts,650);cLines=this.lines(counter,pw-50,cs,650);
      const need=26+tLines.length*lhOf(ts)+22+cLines.length*lhOf(cs),room=h-11-bannerH-oppH-footH-gapY*4;
      if(need<=room||(ts<=9.5&&cs<=9.5))break;
      if(ts>9.5)ts=Math.max(9.5,ts-.5);
      if(cs>9.5)cs=Math.max(9.5,cs-.5);
    }
    const over=26+tLines.length*lhOf(ts)+22+cLines.length*lhOf(cs)-(h-11-bannerH-oppH-footH-gapY*4);
    if(over>0)bannerH=Math.max(40,bannerH-over);
    const by=y+11+bannerH;
    g.save();this.YY.rr(g,px,y+11,pw,bannerH,6);g.clip();
    this.venuePreview(sel.venue,px,y+11,pw,bannerH,0);
    g.fillStyle=this.grad(0,y+11,0,by,[[0,'rgba(6,14,24,.26)'],[.42,'rgba(6,14,24,.56)'],[1,'rgba(6,14,24,.95)']]);g.fillRect(px,y+11,pw,bannerH);
    g.restore();
    this.rect(px,y+11,pw,bannerH,null,6,this.alpha(selTone,.5),1);
    this.rect(px+6,y+11,Math.min(70,pw*.3),1.6,selTone,0);
    const points=sel.target+' 分',pointsW=this.measure(points,10,750)+14;
    this.rect(px+pw-pointsW-8,y+18,pointsW,17,'rgba(6,13,23,.74)',4,this.alpha(selTone,.55),.9);
    this.text(points,px+pw-pointsW/2-8,y+26.8,10,selTone,750,'center');
    const roundLabel='第 '+(inspectIdx+1)+' 关',chapterLabel=roundLabel+' · '+(sel.chapter||R.acts[sel.act]);
    const titleW=pw-pointsW-28;
    this.text(this.measure(chapterLabel,10.5,800)<=titleW?chapterLabel:roundLabel,px+10,y+26,10.5,selTone,800,'left',titleW);
    const forkOpen=sel.fork&&!run.build.lanes[R.laneIndex(run,inspectIdx)];
    this.text(forkOpen?sel.name+' · 岔路':sel.name,px+10,by-17,Math.min(19,pw/9.5),C.text,900,'left',pw-20);
    const oy=by+gapY;
    this.roundPortrait(sel.opponent,px+15,oy+oppH/2,Math.min(14,oppH*.42),selTone,1.6);
    const pills=pw>=236?rivalPills(sel.stats).slice(0,pw>=300?2:1):[];let sx=px+pw;
    for(const t of pills.slice().reverse()){const w0=this.measure(t,9.5,800)+10;sx-=w0;this.rect(sx,oy+oppH/2-8,w0,16,this.alpha(selTone,.14),4,this.alpha(selTone,.5),.85);this.text(t,sx+w0/2,oy+oppH/2+.4,9.5,this.alpha(selTone,.95),800,'center');sx-=5;}
    const nameW=Math.max(40,sx-px-36-6),kit=sel.kit.filter(Boolean);
    this.text(Y.charName(sel.opponent),px+36,oy+oppH/2-8,13,C.text,850,'left',nameW);
    this.text(kit.length?Y.kitNames(kit,true):'基础球路',px+36,oy+oppH/2+8,10.5,C.cyan,700,'left',nameW);
    const my=oy+oppH+gapY,mh=26+tLines.length*lhOf(ts);
    this.inkInset(px,my,pw,mh,{color:selTone,radius:6});
    this.text(sel.mechanic?'机制 · '+sel.mechanic:'场地规则',px+11,my+12,11,selTone,800,'left',pw-22);
    tLines.forEach((l,i)=>this.text(l,px+11,my+26+i*lhOf(ts),ts,C.text,650));
    const ky=my+mh+gapY,kh=22+cLines.length*lhOf(cs);
    this.inkInset(px,ky,pw,kh,{color:C.green,radius:6});
    this.text('应对',px+11,ky+11,10.5,C.green,800);
    cLines.forEach((l,i)=>this.text(l,px+40,ky+11+i*lhOf(cs),cs,'#c8f5dc',650));
    const fy=y+h-15;
    this.rect(px,fy-12,pw,1,C.line,0);
    this.icon('star',px+8,fy+2,12,C.gold);
    this.text('掉落 · '+(sel.pool||'常规'),px+20,fy+2,11,C.goldHi,750,'left',pw-20-62);
    const sc=run.results[inspectIdx];
    const status=sc?(sc[0]>sc[1]?(rank===1&&inspectIdx===8?'夺冠 '+sc.join(':'):'已过 '+sc.join(':')):'止步 '+sc.join(':')):inspectIdx===n&&!rank?'本关待战':rank?'未抵达':'未解锁';
    this.text(status,px+pw,fy+2,11,sc?(sc[0]>sc[1]?C.gold:C.red):inspectIdx===n&&!rank?selTone:C.dim,800,'right',60);
    g.restore();
  };
  /** 羽冠秘典：2×3 试炼天赋成长台 / 卡牌图鉴陈列架与鉴赏台 */
  P.cupCodex=function(){
    const a=this.app,Y=this.YY,R=Y.CupTrial,meta=Y.Profile.d.tournament.progress,{x,y,w,h,foot}=layout(this,PAD),tab=this.cupCodexTab||'talents',g=this.g;
    this.header('羽冠秘典','',()=>a.back('tournament'));
    this.seg('codex-tab',this.capL-184,10,178,34,[['talents','试炼天赋'],['cards','卡牌图鉴']],tab,v=>{this.cupCodexTab=v;a.requestDraw();},{size:12});
    const totalCards=Object.keys(R.cards).length,discovered=new Set(meta.discovered||[]),found=discovered.size;
    const fullH=foot+34-y;
    if(tab==='talents'){
      this.chip('✦ 羽印  '+(meta.marks||0),x,y+13,C.gold,{size:12.5,h:24,icon:'star'});
      this.text('最佳 '+meta.best+'/9  ·  已击败馆主 '+(meta.distinctBoss||0)+'/'+R.guardians.length,x+w,y+13,11.5,C.sub,650,'right',w-145);
      const bodyY=y+34,bodyH=fullH-40,cols=3,rows=2,gap=10,cw=(w-gap*(cols-1))/cols,ch=(bodyH-gap)/rows;
      R.talentDefs.forEach((def,i)=>{
        const bx=x+(i%cols)*(cw+gap),by=bodyY+Math.floor(i/cols)*(ch+gap),lv=meta.talents?.[def.id]||0,maxed=lv>=def.max;
        const cost=maxed?0:def.costs[lv],canBuy=!maxed&&(meta.marks||0)>=cost;
        this.kineticBlade(bx,by,cw,ch,{slantL:3,accent:def.color,accentWidth:2.2,top:lv?'#254256':'#1a3042',bot:'#0e1e2e'});
        this.circle(bx+24,by+26,15,this.alpha(def.color,lv?.24:.14),this.alpha(def.color,lv?.72:.45),1.1);
        this.icon(def.icon,bx+24,by+26,16,def.color);
        this.text(def.name,bx+46,by+18,15,lv?C.text:C.sub,850,'left',cw-56);
        const segW=18;
        for(let k=0;k<def.max;k++)this.rect(bx+46+k*(segW+4),by+33,segW,4.5,k<lv?def.color:'rgba(154,205,240,.18)',2);
        this.text(maxed?'MAX':lv+'/'+def.max,bx+46+def.max*(segW+4)+5,by+35.5,10,maxed?C.goldHi:lv?def.color:C.dim,800);
        const descText=lv&&!maxed?'当前：'+def.desc(lv)+'\n下级：'+def.desc(lv+1):def.desc(lv||1);
        this.fitWrap(descText,bx+14,by+50,cw-28,ch-88,lv?C.text:C.sub,{size:11.5,min:9.5,weight:650,lead:1.3});
        this.button('cup-talent-'+def.id,maxed?'已满级':'升级 · '+cost+' 羽印',bx+12,by+ch-34,cw-24,26,()=>{
          if(a.buyCupTalent(def.id)){
            this.cupPulse={x:bx+cw/2,y:by+ch/2,r:24,color:def.color,at:this.now};
            this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.55);
          }
        },{primary:canBuy,disabled:!canBuy,size:11.5,radius:5});
      });
      if(this.cupPulse&&!this.cupPulseFx(this.cupPulse))this.cupPulse=null;
      return;
    }
    const filter=this.cupCodexFilter||'all';
    const filters=[['all','全部',C.cyan],['base','常规',C.green],['契约','契约','#ff9b7d'],['珍藏','珍藏',C.gold],['金色','金卡',C.goldHi]];
    let fx=x;
    for(const [k,label,col] of filters){
      const fw=Math.ceil(this.measure(label,11.5,750))+26,on=filter===k;
      this.button('codex-f-'+k,label,fx,y,fw,26,()=>{this.cupCodexFilter=k;this.cupCodexPick=null;a.requestDraw();},{size:11.5,weight:750,radius:5,selected:on,color:on?col:C.sub});
      fx+=fw+5;
    }
    const ms=R.nextMilestone(meta),rightBarW=x+w-fx-8;
    if(ms?.ready){
      const bw=Math.min(176,rightBarW);
      this.button('codex-milestone','领「'+ms.name+'」+'+ms.reward+' 羽印',x+w-bw,y,bw,26,()=>a.claimCupMilestone(),{primary:true,icon:'star',size:11,radius:5});
    }else{
      const barW=Math.min(110,Math.max(54,rightBarW-120)),bx0=x+w-barW;
      this.text('收集 '+found+'/'+totalCards+(ms?' · 里程碑 '+ms.have+'/'+ms.need:''),bx0-8,y+13,11,C.goldHi,750,'right',Math.max(80,rightBarW-barW-10));
      this.rect(bx0,y+10,barW,6,'rgba(154,205,240,.16)',3);
      if(found>0)this.rect(bx0,y+10,Math.max(4,barW*(found/totalCards)),6,this.grad(bx0,0,bx0+barW,0,[[0,C.cyan],[1,C.goldHi]]),3);
    }

    const allCards=Object.values(R.cards);
    const list=allCards.filter(c=>filter==='all'?true:filter==='base'?!['契约','珍藏','金色'].includes(c.kind):c.kind===filter);
    const bodyY=y+34,bodyH=fullH-34,gap=12,leftW=Math.round((w-gap)*.65),inspX=x+leftW+gap,inspW=w-leftW-gap;
    const selCard=list.find(c=>c.id===this.cupCodexPick)||list.find(c=>discovered.has(c.id))||list[0];
    if(selCard)this.cupCodexPick=selCard.id;

    const cols=leftW>=460?4:3,cg=8,cw=(leftW-cg*(cols-1)-8)/cols,ch=Math.max(84,Math.min(104,bodyH*.45));
    const totalH=Math.ceil(list.length/cols)*(ch+cg)+4;
    this.scrollArea('cup-codex-grid',x,bodyY,leftW,bodyH,totalH,yy=>{
      list.forEach((c,i)=>{
        const bx=x+(i%cols)*(cw+cg),by=yy+Math.floor(i/cols)*(ch+cg);
        const on=discovered.has(c.id),sel=selCard?.id===c.id,st=TRIAL_STYLE[c.kind]||TRIAL_STYLE['球路'],ink=st.ink;
        const gold=c.kind==='金色',risk=c.kind==='契约',r=6;
        if(on){
          this.rect(bx,by,cw,ch,this.grad(bx,by,bx+cw,by+ch,[[0,sel?this.mixHex(st.top,C.gold,.22):st.top],[1,st.bot]]),r,sel?C.goldHi:this.alpha(ink,.62),sel?1.8:1);
          this.rect(bx+1,by+1,cw-2,2.4,ink,1);
          this.circle(bx+cw/2,by+ch*.40,Math.min(18,cw*.24),this.alpha(ink,.18),this.alpha(ink,.62),1.1);
          this.icon(c.icon||'spark',bx+cw/2,by+ch*.40,Math.min(18,cw*.24),gold?C.goldHi:st.hi);
          this.text(c.name,bx+cw/2,by+ch-23,11.5,sel||gold?C.goldHi:C.text,850,'center',cw-8);
          const tags=c.tags||[];
          if(tags.length&&R.archetypes){
            const dw=tags.slice(0,2).length*9-3;
            tags.slice(0,2).forEach((t,k)=>{const a0=R.archetypes[t];if(a0)this.circle(bx+cw/2-dw/2+k*9+2,by+ch-9,2.6,a0.color);});
          }else this.text(c.kind,bx+cw/2,by+ch-9,9,ink,700,'center');
        }else{
          const bg=gold?'#221b11':risk?'#211419':'#101d2c';
          this.rect(bx,by,cw,ch,bg,r,sel?C.goldHi:this.alpha(ink,.26),sel?1.5:1);
          this.rect(bx+4,by+4,cw-8,ch-8,null,4,this.alpha(ink,.14),.8);
          const cx0=bx+cw/2,cy0=by+ch*.43,ds=Math.min(14,cw*.18);
          g.save();g.translate(cx0,cy0);g.rotate(Math.PI/4);
          this.rect(-ds,-ds,ds*2,ds*2,'rgba(6,13,22,.6)',2,this.alpha(ink,.32),.9);g.restore();
          this.icon(gold?'trophy':risk?'bolt':'lock',cx0,cy0,12,this.alpha(ink,.55));
          this.text('#'+String(allCards.indexOf(c)+1).padStart(2,'0'),bx+7,by+12,9,this.alpha(ink,.55),700,'left');
          this.text(c.kind,cx0,by+ch-13,10,this.alpha(ink,.72),750,'center',cw-10);
        }
        this.buttons.push({id:'codex-card-'+c.id,label:on?c.name:c.kind,x:bx,y:by,w:cw,h:ch,onClick:()=>{this.cupCodexPick=c.id;a.requestDraw();}});
      });
    });

    if(selCard){
      const unlocked=discovered.has(selCard.id),st=TRIAL_STYLE[selCard.kind]||TRIAL_STYLE['球路'];
      if(unlocked){
        this.cupTrialCard(selCard,inspX,bodyY,inspW,bodyH,{selected:true,index:0});
      }else{
        this.kineticBlade(inspX,bodyY,inspW,bodyH,{slantL:4,accent:st.ink,accentWidth:2,top:'#1d3145',bot:'#0d1a29'});
        const bw=Math.min(inspW-34,116),bh=Math.min(bodyH*.48,128);
        g.save();g.translate(inspX+(inspW-bw)/2,bodyY+14);
        this.cupTrialCardBack(bw,bh,8,selCard.kind);
        g.restore();
        const ty=bodyY+bh+28,px=inspX+14,pw=inspW-28;
        this.text('尚未收录 · '+selCard.kind,inspX+inspW/2,ty,14.5,st.ink,850,'center',pw);
        const archNames=(selCard.tags||[]).map(t=>R.archetypes?.[t]?.name).filter(Boolean).join(' / ');
        if(archNames)this.text('流派 · '+archNames,inspX+inspW/2,ty+19,11,C.sub,700,'center',pw);
        const source=selCard.kind==='金色'?'藏宝室金门（零封必开）'
          :selCard.kind==='珍藏'?'精英关 / 馆主关胜利掉落'
          :selCard.kind==='契约'?'常规关胜利契约位掉落'
          :'常规试炼胜后三选一掉落';
        const boxY=ty+32,boxH=Math.max(42,bodyY+bodyH-boxY-12);
        this.inkInset(px,boxY,pw,boxH,{color:st.ink,radius:6});
        this.fitWrap('获取来源：'+source,px+10,boxY+12,pw-18,boxH-12,C.sub,{size:11.5,min:10,weight:650,lead:1.35});
      }
    }
  };
};
