'use strict';

const {styles,trophy}=require('./cup-art');
const {install:installBracket}=require('./ui-cup-bracket');
const cupTheme=require('./ui-cup-theme');
const installCards=require('./ui-cup-cards');
const installToss=require('./ui-cup-toss');
const installCabinet=require('./ui-cup-cabinet');
const {tournamentRewards,tournamentSkins,canClaim}=require('./skin-catalog');
const T=cupTheme.T;

const placements={1:'冠军',2:'亚军',4:'四强',8:'八强',16:'十六强'};
const victories=run=>run.results.filter(([mine,other])=>mine>other).length;
const clamp01=v=>v<0?0:v>1?1:v;
const GATE_REVEAL_DELAY = 1.1;

function gateHeadline(gate,retry){
  if(!gate)return retry?'本场惜败 · 每届可重试 1 次':'本场惜败 · 光门未开';
  if(gate.guaranteed)return '本幕金门 · 必开藏宝室';
  if(gate.bought)return '已用战术星开门';
  if(gate.starProgress===2)return '战术星满格 · 补开藏宝室';
  if(gate.perfect)return '完美零封 · 光门洞开！';
  if(gate.open)return '藏宝室光门开启！';
  return gate.starProgress!=null?'光门未开 · 摘星 '+gate.starProgress+'/2':'藏宝室光门未开';
}

function layout(ui,pad){
  const top=Math.max(60,ui.capB+6),foot=ui.H-54,w=Math.min(1060,ui.W-2*pad);
  const h=Math.min(372,foot-top-12),x=(ui.W-w)/2,y=top+(foot-top-12-h)/2;
  const gap=14,left=Math.round((w-gap)*.53),right=w-left-gap;
  return {x,y,w,h,left,right,rx:x+left+gap,foot};
}

function motion(ui,start,duration){
  if(ui.P.web?.reducedMotion?.())return 1;
  return ui.easeOut((ui.now-(start??ui.enterAt??ui.now))/duration);
}

// A spotlight and a stepped metal podium hold the same award on every screen.
function award(ui,id,cx,cy,size,earned=true){ui.cupAward(id,cx,cy,size,earned);}

function nameplate(ui,name,cx,y,w,tag,mine){
  const col=mine?T.gold:T.cyan;
  ui.text(tag,cx,y-16,10,col,700,'center',w);
  ui.text(name,cx,y+3,18,T.text,850,'center',w);
}

module.exports=function install(UI,C,PAD){
  const P=UI.prototype;
  cupTheme(UI);
  installCards(UI);
  installToss(UI);
  installCabinet(UI,C,PAD);
  installBracket(UI,C,PAD);
  require('./ui-cup-practice')(UI,C);
  require('./ui-cup-trial')(UI,C,PAD,layout);
  require('./ui-cup-guide')(UI,C,PAD);

  P.homeTournament=function(x,y,w,h){
    const a=this.app,Y=this.YY,Tr=Y.Tournament,g=this.g;
    const run=Y.Profile.d.tournament.run, view=run && Tr.view(run);
    const art=run?.series||'masters',tone=view?.cup.color||C.gold;
    const action=!view?'报名参赛':view.rank?'查看赛果':'继续参赛';
    const status=!view?'羽冠试炼':a.cupRetryAvailable(run)?'本轮可重试':view.rank?'本届已完赛':'第 '+(run.results.length+1)+' / '+view.length+' 轮';
    const pressed=this.isPressed('tournament');
    const enter=this.P.web?.reducedMotion?.()?1:this.enterProgress(0,.32);
    g.save();
    g.translate(0,(1-enter)*5+(pressed?1:0));
    this.cupStadium(styles[art].venue,x,y,w,h,C.gold,{left:.5});
    const cx=x+w*.76,cy=y+h*.48,span=Math.min(w*.195,h*.65),halfH=h*.30;
    // The bracket is printed on the backdrop, behind the enamel award.
    for(const sign of [-1,1]){
      const outer=cx+sign*span,join=cx+sign*span*.8,inner=cx+sign*span*.58;
      g.beginPath();
      for(const end of [-1,1]){
        const mid=cy+end*halfH*.65;
        g.moveTo(outer,cy+end*halfH);g.lineTo(join,cy+end*halfH);
        g.lineTo(join,cy+end*halfH*.30);g.lineTo(outer,cy+end*halfH*.30);
        g.moveTo(join,mid);g.lineTo(inner,mid);
      }
      g.moveTo(inner,cy-halfH*.65);g.lineTo(inner,cy+halfH*.65);
      g.moveTo(inner,cy);g.lineTo(cx,cy);
      g.strokeStyle=this.alpha(tone,.5);g.lineWidth=1.1;g.stroke();
    }
    award(this,art,cx,cy,Math.min(h*.84,w*.28));
    if(pressed)this.rect(x+5,y+1,w-6,h-2,'rgba(255,240,206,.06)',1);
    const tx=x+20,textW=w*.58-20;
    this.rect(tx,y+h*.17-1,15,2,tone,0);
    this.text(status,tx+22,y+h*.17,12,tone,750,'left',textW-22);
    this.text('锦标赛',tx-1,y+h*.45,Math.min(42,h*.245),C.text,900,'left',textW);
    const bw=108,bh=31,by=y+h-13-bh;
    this.bladePath(tx,by,bw,bh,4,0);
    g.fillStyle=this.grad(tx,by,tx+bw,by+bh,[[0,C.goldHi],[1,C.goldLo]]);g.fill();
    this.inkSheen(tx,by,bw,bh,{radius:3,period:3.4,alpha:.34});
    this.text(action,tx+13,by+bh/2,14,C.ink,820);
    this.icon('next',tx+bw-14,by+bh/2,11,C.ink);
    if(view&&!view.rank){
      // 报名中的轮次进度：节点 + 轨道，比三道细线更清楚走到哪一步
      const rail=Math.min(92,textW-bw-22),rx=tx+bw+14;
      this.cupProgress(rx,by+bh/2,rail,view.length,run.results.length,run.results.length,tone);
    }
    const meta=Y.Profile.d.tournament.progress;
    const codexReady=!!Y.CupTrial.nextMilestone?.(meta)?.ready||Y.CupTrial.talentDefs?.some(d=>(meta.talents?.[d.id]||0)<d.max&&(meta.marks||0)>=d.costs[meta.talents?.[d.id]||0]);
    if(codexReady||tournamentSkins().some(s=>canClaim(s,a))){
      const pulse=.55+.45*Math.sin(this.now*3.4);
      this.circle(x+w-14,y+14,6.5,this.alpha('#ff5a6e',.24*pulse));
      this.circle(x+w-14,y+14,3.4,'#ff5a6e');
    }
    g.restore();
    this.buttons.push({id:'tournament',label:'锦标赛 · '+action,x,y,w,h,onClick:()=>a.openTournament()});
  };

  P.tournament=function(){
    const a=this.app,Y=this.YY,Tr=Y.Tournament,run=Y.Profile.d.tournament.run,box=layout(this,PAD);
    if(a.cupReveal?.run===run && run){this.cupDrawScene(a.cupReveal,box);return;}
    this.header('锦标赛','',()=>a.back());
    const meta=Y.Profile.d.tournament.progress;
    const codexReady=!!Y.CupTrial.nextMilestone?.(meta)?.ready||Y.CupTrial.talentDefs?.some(d=>(meta.talents?.[d.id]||0)<d.max&&(meta.marks||0)>=d.costs[meta.talents?.[d.id]||0]);
    const compact = this.capL < 620;
    // 顶部左侧紧贴标题展示玩家当前羽印资源货币（报名态与试炼进行态统一常驻）
    const titleW = this.measure('锦标赛', 22, 850) + 23;
    this.marksPill(PAD + 48 + titleW + 8, 13, {
      h: 28, size: 12.5, id: 'cup-marks',
      showLabel: this.capL >= 620,
      onClick: () => {
        if (run) this.openRetention();
        else { this.cupCodexTab = 'talents'; a.show('cupCodex'); }
      },
    });
    this.button('cup-cabinet','奖杯',this.capL-56,11,54,32,()=>a.show('cupCabinet'),{color:C.gold,size:12});
    if(run){
      this.button('cup-board',run.format==='trial'?'试炼路线':'对阵签表',this.capL-160,11,96,32,()=>this.openCupBoard(),{icon:'map',size:11.5});
      this.button('rank-cup','排行',this.capL-224,11,56,32,()=>this.openRankings('cup'),{size:11.5});
      if(Y.CupTrial.pending(run)){this.cupRewards(run,box);return;}
      const offer=Y.CupTrial.relics.offer(run);
      if(offer){this.cupMarket(run,offer,box);return;}
      if(run.format==='trial')this.cupTrialStage(run,box);
      else this.cupMatchCard(run,box);
      this.cupPracticeModal(run);
      return;
    }
    this.button('cup-codex','秘典',this.capL-116,11,54,32,()=>{this.cupCodexTab='talents';a.show('cupCodex');},{color:codexReady?C.goldHi:C.cyan,size:12});
    if(codexReady)this.circle(this.capL-68,16,3.2,C.goldHi);
    this.button('rank-cup','排行',this.capL-176,11,54,32,()=>this.openRankings('cup'),{size:12});
    const {skins:cupSkinList,ownedCount:cupSkinsOwned,ready}=tournamentRewards(a);
    const cupSkinsReady=ready.length,allOwned=cupSkinsOwned===cupSkinList.length,claimable=cupSkinsReady>0;
    const missing=cupSkinList.filter(s=>!s.state(a));
    const featured=ready[0]||missing.find(s=>Y.Profile.canPlayChar(s.hero))||missing[0]||cupSkinList[0];
    if(!this.cupPrismAvatarWatched){
      this.cupPrismAvatarWatched=true;
      for (const s of cupSkinList) Y.CharacterSprites?.watch(s.art,'avatar',()=>a.requestDraw());
    }
    const prismBtnW=compact?66:104,prismBtnX=this.capL-182-prismBtnW,prismBtnY=11,prismBtnH=32;
    const pPressed=this.isPressed('cup-prism-skin');
    const pAccent=claimable?C.goldHi:allOwned?C.cyan:'#6ef7ee';
    const pFill=claimable
      ? this.grad(prismBtnX,prismBtnY,prismBtnX+prismBtnW,prismBtnY+prismBtnH,[[0,C.goldHi],[1,C.goldLo]])
      : this.grad(prismBtnX,prismBtnY,prismBtnX+prismBtnW,prismBtnY+prismBtnH,[[0,pPressed?'#244968':'#183654'],[1,'#0e2038']]);
    this.rect(prismBtnX,prismBtnY,prismBtnW,prismBtnH,pFill,8,this.alpha(pAccent,claimable?.95:.65),1.15);
    const pAv=Y.CharacterSprites?.image(featured.art,'avatar');
    if(!compact){
      const avS=20,avX=prismBtnX+6,avY=prismBtnY+6;
      this.g.save();Y.rr(this.g,avX,avY,avS,avS,5);this.g.clip();
      this.g.fillStyle='#102240';this.g.fillRect(avX,avY,avS,avS);
      if(pAv)this.g.drawImage(pAv,avX,avY,avS,avS);
      else this.portrait(featured.hero,avX,avY,avS);
      this.g.restore();
      this.rect(avX,avY,avS,avS,null,5,this.alpha(pAccent,.78),1);
      this.text(claimable?`领皮肤(${cupSkinsReady})`:`锦标赛皮肤`,avX+avS+6,prismBtnY+prismBtnH/2+.5,11.5,claimable?C.ink:pAccent,850,'left',prismBtnW-avS-12);
    }else{
      this.text(claimable?'领皮肤':'皮肤',prismBtnX+prismBtnW/2,prismBtnY+prismBtnH/2+.5,11.5,claimable?C.ink:pAccent,850,'center',prismBtnW-8);
    }
    this.buttons.push({id:'cup-prism-skin',label:'锦标赛限定皮肤',x:prismBtnX,y:prismBtnY,w:prismBtnW,h:prismBtnH,onClick:()=>this.openCupSkins()});
    if(claimable){
      const pulse=.55+.45*Math.sin(this.now*3.4);
      this.circle(prismBtnX+prismBtnW-5,prismBtnY+5,5,this.alpha('#ff5a6e',.26*pulse));
      this.circle(prismBtnX+prismBtnW-5,prismBtnY+5,2.6,'#ff5a6e');
    }
    const cup=Tr.series.find(s=>s.id===a.cupSeries)||Tr.series[0];
    const format=a.cupRegistrationFormat();
    const {x,y,w,h,left,right,rx,foot}=box,tabH=36,gap=10,tabW=(w-2*gap)/3;
    // 顶部三杯赛切换条
    const still = !!this.P.web?.reducedMotion?.();
    Tr.series.forEach((s,i)=>{
      const bx=x+i*(tabW+gap),on=cup===s,ty=y+tabH/2,pressed=this.isPressed('cup-'+s.id);
      const tabBg=on
        ? this.grad(bx,y,bx+tabW*.7,y+tabH,[[0,this.mixHex('#233c52',s.color,.20)],[1,'#102133']])
        : pressed
          ? '#1c3245'
          : this.grad(bx,y,bx,y+tabH,[[0,'rgba(20,38,56,.88)'],[1,'rgba(11,23,37,.90)']]);
      this.rect(bx,y,tabW,tabH,tabBg,8,on?this.alpha(s.color,.92):s.id==='masters'&&!allOwned?this.alpha('#6ef7ee',.45):'rgba(154,205,240,.20)',on?1.5:1);
      if(on){
        this.rect(bx+8,y+1,tabW-16,1.2,this.grad(bx,0,bx+tabW,0,[[0,'rgba(255,255,255,0)'],[.35,this.alpha(s.color,.55)],[1,'rgba(255,255,255,0)']]),0);
        this.rect(bx+8,y+tabH-2.6,tabW-16,2.2,this.grad(bx,0,bx+tabW,0,[[0,s.color],[.65,C.goldHi],[1,this.alpha(s.color,.35)]]),1.1);
        const halo=this.g.createRadialGradient(bx+22,ty,0,bx+22,ty,24);
        halo.addColorStop(0,this.alpha(s.color,.32));halo.addColorStop(1,this.alpha(s.color,0));
        this.g.fillStyle=halo;this.g.fillRect(bx+1,y+1,50,tabH-2);
        if(!still)this.inkSheen(bx,y,tabW,tabH,{radius:8,period:5.2,alpha:.12,width:Math.min(54,tabW*.4)});
      }
      trophy(this,s.id,bx+22,ty-1,25,on);
      const showMastersBadge=s.id==='masters'&&tabW>=146&&!allOwned;
      const badgeText=claimable?'可领':'赠皮肤';
      const badgeW=showMastersBadge?this.measure(badgeText,9,850)+12:0;
      this.text(s.name,bx+42,ty,13.5,on?C.text:C.sub,on?850:700,'left',tabW-46-(showMastersBadge?badgeW+12:38));
      if(showMastersBadge){
        const bCol=claimable?C.goldHi:'#6ef7ee';
        const mbx=bx+tabW-badgeW-8;
        this.rect(mbx,ty-8.5,badgeW,17,claimable?this.alpha(C.gold,.28):'rgba(18,52,72,.92)',8.5,this.alpha(bCol,.78),.95);
        this.text(badgeText,mbx+badgeW/2,ty+.4,9,bCol,850,'center');
      }else{
        for(let k=0;k<3;k++){
          const dx=bx+tabW-28+k*8.5, lit=k<s.rank, dr=lit?2.7:1.9;
          this.g.save();this.g.translate(dx,ty);this.g.rotate(Math.PI/4);
          this.rect(-dr,-dr,dr*2,dr*2,lit?(on?s.color:C.dim):'rgba(154,205,240,.20)',.8);
          this.g.restore();
        }
      }
      this.buttons.push({id:'cup-'+s.id,label:s.name,x:bx,y,w:tabW,h:tabH,onClick:()=>{
        if(a.cupSeries!==s.id){a.cupSeries=s.id;this.cupSeriesAt=this.now;}
      }});
    });

    // 中部主展示台（左：清爽分区布局，左侧信息与限定皮肤卡不遮挡右侧奖杯；右：2×2 赛制矩阵）
    const by=y+tabH+11,bh=h-tabH-11,tone=cup.color,tight=bh<188;
    this.cupStadium(styles[cup.id].venue,x,by,left,bh,tone,{left:.50});
    const reveal=motion(this,Math.max(this.cupSeriesAt||0,this.enterAt||0),.36);
    const hasCourtSwitch=false;
    const cupSize=Math.min(bh*(hasCourtSwitch?(tight?.58:.66):(tight?.68:.74)),left*.36);
    award(this,cup.id,x+left*.77+(1-reveal)*8,by+bh*(hasCourtSwitch?.50:.44),cupSize);
    this.inkSheen(x+left*.52,by+bh*.14,left*.46,bh*.58,{radius:6,period:4.6,alpha:.1,width:left*.46});
    const tx=x+18,leftColW=Math.max(176,Math.round(left*.54)-18);
    this.rect(tx,by+(tight?16:22),14,2,tone,0);
    this.text(cup.name,tx+20,by+(tight?17:23),11.5,tone,750);
    this.text(format.name,tx,by+(tight?40:50),Math.min(tight?23:28,leftColW/4.2),C.text,900,'left',leftColW);
    // 左列清爽入口：玩法指引 + 限定皮肤卡（严格收束于左半区，绝不横穿奖杯底座）
    if(!this.cupTour){
      const cardH=tight?36:42;
      const cardW=leftColW,cardX=tx,cardY=by+bh-32-cardH-(tight?6:10);
      const gw=92,gh=tight?24:26,gy=Math.min(cardY-gh-(tight?6:12),by+(tight?58:Math.min(82,bh*.35)));
      const gp=this.isPressed('cup-guide');
      this.rect(tx,gy,gw,gh,gp?'rgba(134,220,255,.22)':'rgba(12,28,44,.78)',gh/2,this.alpha(C.goldHi,.68),1.1);
      this.circle(tx+gh/2,gy+gh/2,gh*.29,this.alpha(C.gold,.22));
      this.icon('help',tx+gh/2,gy+gh/2,10.5,C.goldHi);
      this.text('玩法指引',tx+gh+1,gy+gh/2+.5,11,C.goldHi,800,'left');
      this.icon('next',tx+gw-10,gy+gh/2,8.5,C.goldHi);
      this.buttons.push({id:'cup-guide',label:'玩法指引',x:tx,y:gy,w:gw,h:gh,onClick:()=>this.openCupTour(0)});

      const isMasters=cup.id==='masters',sp=this.isPressed('cup-masters-skin');
      const sAccent=claimable?C.goldHi:allOwned?C.cyan:'#6ef7ee';
      const cardFill=claimable
        ? this.grad(cardX,cardY,cardX+cardW,cardY+cardH,[[0,'rgba(72,56,22,.94)'],[1,'rgba(16,30,48,.95)']])
        : isMasters
          ? this.grad(cardX,cardY,cardX+cardW,cardY+cardH,[[0,sp?'rgba(32,68,94,.95)':'rgba(20,48,74,.92)'],[1,'rgba(11,22,42,.92)']])
          : this.grad(cardX,cardY,cardX+cardW,cardY+cardH,[[0,sp?'rgba(24,50,72,.90)':'rgba(14,30,48,.86)'],[1,'rgba(9,19,35,.88)']]);
      this.rect(cardX,cardY,cardW,cardH,cardFill,8,this.alpha(sAccent,claimable?.92:isMasters?.74:.42),claimable||isMasters?1.25:1);
      this.rect(cardX+1,cardY+6,2.5,cardH-12,sAccent,1.25);
      const avS=cardH-10,avX=cardX+7,avY=cardY+(cardH-avS)/2;
      this.g.save();Y.rr(this.g,avX,avY,avS,avS,6);this.g.clip();
      this.g.fillStyle='#102240';this.g.fillRect(avX,avY,avS,avS);
      if(pAv)this.g.drawImage(pAv,avX,avY,avS,avS);
      else this.portrait(featured.hero,avX,avY,avS);
      this.g.restore();
      this.rect(avX,avY,avS,avS,null,6,this.alpha(sAccent,.80),1);
      const midX=avX+avS+8,midW=Math.max(60,cardW-(midX-cardX)-20);
      const count=`${cupSkinsOwned}/${cupSkinList.length}`,skinTitle=`锦标赛限定皮肤 (${count})`,font=tight?10.5:11.5;
      this.text(this.measure(skinTitle,font,850)<=midW?skinTitle:'限定皮肤 '+count,midX,cardY+cardH*.34,font,claimable||isMasters?C.goldHi:C.text,850,'left',midW);
      const subText=claimable?`有 ${cupSkinsReady} 款可立即领取`:allOwned?'已集齐 · 查看详情':'用对应角色通关大师赛';
      this.text(subText,midX,cardY+cardH*.71,tight?9:9.8,claimable?C.goldHi:'#9df9f2',700,'left',midW);
      this.icon('next',cardX+cardW-11,cardY+cardH/2,9,sAccent);
      if(claimable){
        const pulse=.55+.45*Math.sin(this.now*3.4);
        this.circle(cardX+cardW-6,cardY+6,4.5,this.alpha('#ff5a6e',.26*pulse));
        this.circle(cardX+cardW-6,cardY+6,2.4,'#ff5a6e');
      }
      this.buttons.push({id:'cup-masters-skin',label:'锦标赛限定皮肤',x:cardX,y:cardY,w:cardW,h:cardH,onClick:()=>this.openCupSkins()});
    }
    this.rect(tx,by+bh-30,left-36,1,C.line,0);
    const talentLv=Object.values(meta.talents||{}).reduce((s,v)=>s+v,0);
    const best=format.id==='trial'?'本级最佳 '+meta.series[cup.id].best+'/9':'夺冠 '+Y.Profile.d.tournament.records[cup.id].crowns[format.id]+' 次';
    const next=format.id==='trial'&&Y.CupTrial.nextCupTarget(meta);
    const goal=cup.id==='masters'&&!allOwned&&!claimable
      ? Y.Profile.canPlayChar(featured.hero)?Y.charName(featured.hero)+'夺冠领皮肤':`解锁${Y.charName(featured.hero)}需 ${Y.CHAR_PRICES[featured.hero]} 羽印`
      : next?Y.charName(next.id)+' · '+next.goal.shortText:null;
    this.text((goal||best)+(!goal&&talentLv?'  ·  天赋 Lv.'+talentLv:''),tx,by+bh-14,11,tone,750,'left',left-36);

    // 右侧：2×2 精致赛制矩阵（精简直观）
    const g2=10,tileW=(right-g2)/2,tileH=(bh-g2)/2;
    const formatSubs={trial:'三幕九关 · 选卡',eight:'8人单败',sixteen:'16人单败',groups:'小组循环'};
    Tr.allFormats.forEach((f,i)=>{
      const col=i%2,row=Math.floor(i/2),fx=rx+col*(tileW+g2),fy=by+row*(tileH+g2),selected=f===format;
      this.cupFormatTile(f.id,f.name,fx,fy,tileW,tileH,selected,this.isPressed('cup-format-'+f.id),f.id==='trial'?'推荐':null,formatSubs[f.id]);
      this.buttons.push({id:'cup-format-'+f.id,label:f.name,x:fx,y:fy,w:tileW,h:tileH,onClick:()=>{a.cupFormat=f.id;}});
    });

    // 底部：一体化「出战筹备舱」（头像 + 技能图标 + 勇者开关）+ 右侧独立主按钮「报名抽签」
    const {hero,starter}=a.cupEntrant(),ctaW=Math.min(206,Math.max(146,w*.255)),dockW=w-ctaW-12,dockH=44;
    this.rect(x+1,foot+3,dockW,dockH,'rgba(2,6,14,.36)',9);
    this.rect(x,foot,dockW,dockH,this.grad(x,foot,x,foot+dockH,[[0,'rgba(20,38,56,.94)'],[1,'rgba(9,19,32,.96)']]),9,'rgba(154,205,240,.24)',1.1);
    this.rect(x+10,foot+1,dockW-20,1,this.grad(x,0,x+dockW,0,[[0,'rgba(255,255,255,0)'],[.3,'rgba(255,255,255,.16)'],[1,'rgba(255,255,255,0)']]),0);
    const s1W=Math.round(dockW*.34),s2W=Math.round(dockW*.35),s3W=dockW-s1W-s2W;
    // 槽 1：出战球员
    const pHero=this.isPressed('cup-hero');
    if(pHero)this.rect(x+2,foot+2,s1W-4,dockH-4,'rgba(255,255,255,.07)',7);
    this.circle(x+23,foot+dockH/2,17,this.alpha(C.gold,.12));
    this.roundPortrait(hero,x+23,foot+dockH/2,14.5,C.goldHi,1.6);
    this.text(Y.charName(hero),x+45,foot+dockH/2-6.5,13,C.text,850,'left',s1W-65);
    this.text('换球员',x+45,foot+dockH/2+9.5,9.5,C.dim,650,'left',s1W-65);
    this.icon('retry',x+s1W-14,foot+dockH/2,11,this.alpha(C.sub,.75));
    this.buttons.push({id:'cup-hero',label:'球员 · '+Y.charName(hero),x,y:foot,w:s1W,h:dockH,onClick:()=>this.openCharacterPicker({
      title:'锦标赛球员',subtitle:'已解锁 '+Y.Profile.ownedChars().length+' / '+Y.CHARS.length+'  ·  '+(meta.marks||0)+' 羽印',value:hero,showLoadout:false,fixedSkillMode:format.fixedCourt,
      ids:Y.CupTrial.orderedIds(),goal:id=>Y.CupTrial.goal(Y.Profile.d.tournament.progress,id),
      onConfirm:id=>{if(id!==hero){a.cupStarter=null;a.cupIntent=undefined;}a.cupHero=id;}
    })});
    this.rect(x+s1W,foot+9,1,dockH-18,'rgba(154,205,240,.18)',0);
    // 槽 2：首发主动技能
    const s2X=x+s1W,pStart=this.isPressed('cup-starter');
    if(pStart&&!a.cupMedal)this.rect(s2X+2,foot+2,s2W-4,dockH-4,'rgba(255,255,255,.07)',7);
    if(a.cupMedal){
      this.circle(s2X+23,foot+dockH/2,13.5,'rgba(8,17,30,.75)',this.alpha(C.dim,.4),1);
      this.icon('lock',s2X+23,foot+dockH/2,13,C.dim);
      this.text('空技开局',s2X+43,foot+dockH/2,12,C.dim,700,'left',s2W-49);
    }else{
      this.rect(s2X+9,foot+dockH/2-14,28,28,'rgba(6,16,28,.65)',7,this.alpha(Y.SKILLS[starter]?.color||C.cyan,.48),1);
      this.skillIconTile(starter,s2X+23,foot+dockH/2,24);
      this.text(Y.SKILLS[starter].short,s2X+43,foot+dockH/2-6.5,13,C.cyan,850,'left',s2W-61);
      const regIntent=format.id==='trial'?a.cupRegistrationIntent(hero):null;
      const intentAr=regIntent?Y.CupTrial.archetypes[regIntent]:null;
      const subText=intentAr?intentAr.short+'流':format.id==='trial'?'自由构筑':'首发技';
      this.text(subText,s2X+43,foot+dockH/2+9.5,9.5,intentAr?intentAr.color:C.dim,intentAr?750:650,'left',s2W-61);
      this.icon('next',s2X+s2W-13,foot+dockH/2,10,this.alpha(C.sub,.75));
    }
    this.buttons.push({id:'cup-starter',label:a.cupMedal?'空技能开局':'首技 · '+Y.SKILLS[starter].short,x:s2X,y:foot,w:s2W,h:dockH,disabled:!!a.cupMedal,onClick:()=>a.show('cupStarterSkill')});
    this.rect(s2X+s2W,foot+9,1,dockH-18,'rgba(154,205,240,.18)',0);
    // 槽 3：勇者勋章切换胶囊
    const s3X=s2X+s2W,onMedal=!!a.cupMedal,mBg=onMedal
      ? this.grad(s3X+5,foot+5,s3X+s3W-5,foot+dockH-5,[[0,'rgba(92,66,24,.90)'],[1,'rgba(44,32,16,.92)']])
      : this.grad(s3X+5,foot+5,s3X+5,foot+dockH-5,[[0,'rgba(24,44,64,.78)'],[1,'rgba(12,24,38,.82)']]);
    this.rect(s3X+5,foot+5,s3W-10,dockH-10,mBg,7,onMedal?C.goldHi:'rgba(154,205,240,.22)',onMedal?1.45:.95);
    if(onMedal&&!still)this.inkSheen(s3X+5,foot+5,s3W-10,dockH-10,{radius:7,period:3.8,alpha:.22});
    this.cupStarIcon(s3X+20,foot+dockH/2,6.2,onMedal,{glow:onMedal?.55:0});
    this.text(onMedal?'勇者已开':'勇者勋章',s3X+33,foot+dockH/2+.3,12,onMedal?C.goldHi:C.sub,onMedal?850:700,'left',s3W-42);
    this.buttons.push({id:'cup-medal',label:onMedal?'已佩戴勇者勋章':'佩戴勇者勋章',x:s3X+2,y:foot,w:s3W-4,h:dockH,onClick:()=>{a.cupMedal=!a.cupMedal;}});

    // 主行动按钮：报名抽签
    this.button('cup-draw','报名抽签',x+dockW+12,foot,ctaW,dockH,()=>a.drawTournament(),{primary:true,icon:'play',size:16});
    if(!this.P.web?.reducedMotion?.())this.inkSheen(x+dockW+12,foot,ctaW,dockH,{radius:8,period:3.4,alpha:.26});

    // 首次进入自动引导 / 主动重播聚光灯新手指引
    this.drawCupTour();
  };

  P.cupDrawScene=function(draw,box){
    const a=this.app,Y=this.YY,{run,position,locked,reel}=draw,view=Y.Tournament.view(run),tone=view.cup.color;
    const {x,y,w,h,foot}=box,cx=x+w/2;
    this.header('赛事抽签',view.cup.name,()=>a.finishCupDraw());
    this.cupStadium(styles[run.series].venue,x,y,w,h,tone,{left:.12,slant:0});
    this.text(locked?'首轮对手已定':'抽取首轮对手',cx,y+h*.13,24,locked?C.goldHi:C.text,850,'center');
    const by=y+h*.25,rh=h*.56,ry=by+rh/2,step=Math.min(110,w*.155),cw=step*.87;
    const g=this.g;
    g.save();g.beginPath();g.rect(x+9,by-5,w-18,rh+10);g.clip();
    this.rect(x+9,by,w-18,rh,'rgba(7,18,29,.72)',0);
    this.rect(x+9,by,w-18,1,this.alpha(tone,.3),0);this.rect(x+9,by+rh-1,w-18,1,this.alpha(tone,.3),0);
    const radius=Math.ceil(w/(2*step))+1;
    for(let n=Math.floor(position)-radius;n<=Math.ceil(position)+radius;n++){
      const id=reel[(n%reel.length+reel.length)%reel.length];
      const dx=n-position,dist=Math.abs(dx),focus=Math.max(0,1-dist),px=cx+dx*step;
      if(px+cw/2<x||px-cw/2>x+w)continue;
      const ch=rh*(.78+focus*.14),py=ry-ch/2,selected=dist<.5;
      g.save();g.globalAlpha=.67+.33*Math.max(0,1-dist/3.5);
      // 卡片越靠近中线越亮、越高：靠尺寸与亮度读出景深，而不是靠模糊
      this.rect(px-cw/2,py,cw,ch,selected?'#354d59':'#1c3245',5,selected?C.gold:C.edge,selected?1.5:1);
      if(selected){
        const halo=g.createRadialGradient(px,py+ch*.42,0,px,py+ch*.42,ch*.5);
        halo.addColorStop(0,this.alpha(C.gold,.2));halo.addColorStop(1,this.alpha(C.gold,0));
        g.fillStyle=halo;g.fillRect(px-cw/2,py,cw,ch);
      }
      const r=Math.min(cw*.28,ch*.25);
      this.roundPortrait(id,px,py+ch*.42,r,selected?C.gold:C.edge,selected?2:1);
      this.text(Y.Tournament.playerName(run,id),px,py+ch*.80,selected?16:14,selected?C.goldHi:C.text,750,'center',cw-9);
      g.restore();
    }
    const fade=Math.min(90,w*.11);
    for(const right of [false,true]){
      const edge=right?x+w-9:x+9,inner=edge+(right?-fade:fade);
      g.fillStyle=this.grad(edge,by,inner,by,[[0,'#0d1c2b'],[1,'rgba(13,28,43,0)']]);g.fillRect(Math.min(edge,inner),by,fade,rh);
    }
    g.restore();
    const frameW=cw+8,frameH=rh+6,frameX=cx-frameW/2,frameY=ry-frameH/2;
    const flash=locked?Math.max(0,1-draw.lockTime/.36):0;
    if(locked){
      const lg=g.createRadialGradient(cx,ry,4,cx,ry,Math.max(frameW,frameH)*.72);
      lg.addColorStop(0,this.alpha(C.goldHi,.20+flash*.28));lg.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=lg;g.fillRect(frameX-24,frameY-18,frameW+48,frameH+36);
    }
    this.rect(frameX,frameY,frameW,frameH,null,6,this.alpha(locked?C.goldHi:C.gold,locked?.85:.36),locked?1.8:1);
    for(const side of [-1,1])for(const vert of [-1,1]){
      const xx=side<0?frameX:frameX+frameW,yy=vert<0?frameY:frameY+frameH;
      g.beginPath();g.moveTo(xx-side*13,yy);g.lineTo(xx,yy);g.lineTo(xx,yy-vert*15);
      g.lineWidth=locked?2.8:1.8;g.strokeStyle=locked?C.goldHi:C.gold;g.stroke();
    }
    if(flash>0){
      this.rect(frameX,frameY,frameW,frameH,this.alpha(C.goldHi,flash*.30),6);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3+.3,d=frameW*.55+(1-flash)*22;
        this.cupSpark(cx+Math.cos(a)*d,ry+Math.sin(a)*d*.75,5.5*flash,'#fff8ec',flash);
      }
    }
    // Index marks are fixed to the machine while the signed players pass beneath.
    for(const bottom of [false,true]){
      const yy=bottom?by+rh+5:by-5,dir=bottom?-1:1;
      g.beginPath();g.moveTo(cx-7,yy);g.lineTo(cx+7,yy);g.lineTo(cx,yy+dir*8);g.closePath();g.fillStyle=C.gold;g.fill();
    }
    this.text(locked?Y.charName(run.hero)+'   对阵   '+Y.Tournament.playerName(run,draw.rival):view.current.name,cx,y+h*.905,16,locked?C.goldHi:C.sub,700,'center',w-30);
    this.text('我方出战 · '+Y.charName(run.hero),x+4,foot+20,14,C.sub,700);
    this.button('cup-skip',locked?'查看对阵':'跳过动画',x+w-135,foot,135,41,()=>a.finishCupDraw(),{icon:'next',size:14});
  };

  /** 备战页：左侧对垒舞台，右侧「对手特点 / 对手技能 / 本轮战术」三个可交互组件。 */
  P.cupRetryButton=function(run,x,y,w){
    if(!this.app.cupRetryAvailable(run))return 0;
    const offset=Math.round(w*.49),busy=this.P.cupRewardAd?.busy;
    const label=busy?'加载中…':'重试本轮';
    this.button('cup-retry',label,x,y,offset-7,41,()=>this.app.offerCupRetry(run),
      {icon:'retry',size:13,disabled:busy,color:C.goldHi});
    return offset;
  };
  P.cupPlayButtons=function(run,label,x,y,w,ready=true){
    const index=run.results.length,T=this.YY.Tournament;
    const quick=ready&&index>0&&this.YY.CupTrial.current(run)&&!T.tossOf(run,index);
    const retry=this.cupRetryButton(run,x,y,w);
    if(retry){x+=retry;w-=retry;label='下一轮投币';}
    else if(quick){
      const offset=Math.round(w*.45);
      this.button('cup-quick','快捷开赛',x,y,offset-7,41,()=>this.app.quickCupRound(run,index),{icon:'bolt',size:13});
      x+=offset;w-=offset;
    }
    this.button('cup-play',label,x,y,w,41,()=>this.app.playTournamentRound(),{primary:true,disabled:!ready,icon:'play',size:16});
  };
  P.cupMatchCard=function(run,box){
    const a=this.app,Y=this.YY,Tr=Y.Tournament,{cup,current,rank,length,field}=Tr.view(run);
    const f=current.mine,rival=f.a===run.hero?f.b:f.a,player=field[rival],tone=cup.color;
    const {x,y,w,h,left,right,rx,foot}=box,format=Tr.formats.find(item=>item.id===run.format);
    const bandH=30,by=y+bandH+10,bh=h-bandH-10;
    this.text(cup.name,x+2,y+14,19,C.text,850);
    this.text(format.name+'  /  '+run.court.toUpperCase(),x+118,y+14,12,C.dim,650,'left',w/3);
    const n=run.results.length,stage=rank?n:n+1;
    this.text('第 '+stage+' / '+length+' 轮',x+w-94,y+14,13,tone,750,'right');
    this.cupProgress(x+w-78,y+13,78,length,n,rank?-1:n,tone);
    if(rank){this.cupFinishedCard(run,box,{by,bh,rank,n});return;}
    const g=this.g,mid=x+left/2,fh=bh*.83,delta=(1-motion(this,Math.max(this.enterAt||0,this.cupEntered||0),.46))*15;
    this.cupStadium(f.venue,x,by,left,bh,tone,{left:.1,slant:5});
    g.save();this.bladePath(x,by,left,bh,5,0);g.clip();
    this.homeFigure(run.hero,x+left*.015-delta,by+bh*.055,left*.46,fh);
    this.homeFigure(rival,x+left*.525+delta,by+bh*.055,left*.46,fh);
    g.fillStyle=this.grad(0,by+bh*.61,0,by+bh,[[0,'rgba(8,19,30,0)'],[.75,'rgba(10,23,35,.94)'],[1,'#0c1c2b']]);
    g.fillRect(x,by+bh*.61,left,bh*.39);
    // VS 徽记：菱形切角 + 双色对撞光带，把「对垒」做成一个可识别的符号
    const vy=by+bh*.51;
    g.fillStyle=this.grad(mid-left*.24,0,mid+left*.24,0,[[0,'rgba(255,207,118,0)'],[.32,this.alpha(C.gold,.24)],[.5,this.alpha(C.goldHi,.52)],[.68,this.alpha(T.cyan,.24)],[1,'rgba(134,220,255,0)']]);
    g.fillRect(mid-left*.24,vy-1.2,left*.48,2.4);
    const vsGlow=g.createRadialGradient(mid,vy,2,mid,vy,34);
    vsGlow.addColorStop(0,this.alpha(C.gold,.32));vsGlow.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=vsGlow;g.fillRect(mid-34,vy-34,68,68);
    this.bladePath(mid-20,vy-16,40,32,6,-6);
    g.fillStyle=this.grad(mid-20,vy-16,mid+20,vy+16,[[0,'#345573'],[.5,'#192f48'],[1,'#0c1a2c']]);g.fill();
    g.strokeStyle=this.alpha(C.goldHi,.82);g.lineWidth=1.4;g.stroke();
    this.text('VS',mid,vy+.5,17,C.goldHi,900,'center');
    nameplate(this,Y.charName(run.hero),x+left*.26,by+bh-18,left*.46,'我方出战',true);
    nameplate(this,player.name,x+left*.74,by+bh-18,left*.46,'出战角色 · '+Y.charName(rival),false);
    // 投币结果：发球权直接挂在先发球一方的名牌上
    const toss=Tr.tossOf(run,n);
    if(toss){
      const mine=toss.server===0,cx=mine?x+left*.26:x+left*.74,cy=by+bh-58;
      this.chip(mine?'你先发球':'对手先发球',cx,cy,mine?C.gold:T.cyan,{align:'center',size:10.5,h:19,icon:mine?'play':'shield'});
    }
    g.restore();

    const tx=rx+17,tw=right-34;
    this.kineticBlade(rx,by,right,bh,{slantL:4,accent:tone,top:'#284256',bot:C.inkPanel,accentWidth:2.4});
    this.text(current.name,tx,by+19,19,C.text,850,'left',tw*.56);
    this.chip(Y.VENUES[f.venue].name+' · '+Tr.targetOf(run)+' 分',tx+tw,by+19,T.sub,{align:'right',size:11,h:21});
    // 两个信息组件：点开看详情，页面上只留一行摘要
    const tileY=by+38,tileH=Math.min(40,bh*.175),tileW=(tw-8)/2;
    const tiles=[
      {id:'cup-info-style',icon:'eye',label:'对手特点',value:player.style.name,color:tone},
      {id:'cup-info-kit',icon:'spark',label:'对手技能',value:cup.skills?null:'基础球路',color:T.cyan,kit:cup.skills?f.kit:null},
    ];
    tiles.forEach((tile,i)=>{
      const bx=tx+i*(tileW+8),pressed=this.isPressed(tile.id);
      const tFill=pressed?'#2c475c':this.grad(bx,tileY,bx,tileY+tileH,[[0,'rgba(16,32,48,.78)'],[1,'rgba(8,17,30,.72)']]);
      this.rect(bx,tileY,tileW,tileH,tFill,7,this.alpha(tile.color,.42),1.05);
      this.rect(bx+1,tileY+7,2.6,tileH-14,this.alpha(tile.color,.88),1.3);
      this.circle(bx+19,tileY+tileH/2,11.5,this.alpha(tile.color,.15),this.alpha(tile.color,.45),.9);
      this.icon(tile.icon,bx+19,tileY+tileH/2,13,tile.color);
      const labelW=this.measure(tile.label,12,800);
      this.text(tile.label,bx+35,tileY+tileH/2,12,C.text,800,'left',labelW+2);
      const room=tileW-35-labelW-12;
      if(tile.kit){
        const ids=tile.kit.filter(Boolean);
        if(room>=ids.length*19)ids.forEach((id,k)=>this.icon(id,bx+tileW-16-k*19,tileY+tileH/2,15,Y.SKILLS[id]?.color||T.cyan));
        else if(!ids.length)this.text('未装配',bx+tileW-10,tileY+tileH/2,11,C.dim,650,'right',46);
      }else if(room>=36)this.text(tile.value,bx+tileW-10,tileY+tileH/2,11.5,tile.color,750,'right',room);
      this.buttons.push({id:tile.id,label:tile.label,x:bx,y:tileY,w:tileW,h:tileH,onClick:()=>{this.cupInfo=tile.id.slice(9);a.requestDraw();}});
    });
    const headY=tileY+tileH+16;
    this.text('本轮战术',tx,headY,13,C.text,800,'left');
    const labelW=this.measure('本轮战术',13,800),hintW=tw>=315?this.measure('二选一',11,650)+8:0;
    if(hintW)this.text('二选一',tx+labelW+7,headY,11,C.dim,650);
    const detailX=tx+labelW+8+hintW,rackR=5.8,rackGap=2.8,rackW=length*(rackR*2)+(length-1)*rackGap;
    this.button('cup-plan-detail','详情',detailX,headY-11,44,22,()=>{this.cupInfo='plan';a.requestDraw();},{size:11,radius:5,flat:true});
    const showStarLabel=tx+tw-(rackW+68)>detailX+50;
    const starLabel=showStarLabel?'战术星 ':'',countText=run.stars+'/'+length;
    const countW=this.measure(countText,11,750),labelStarW=starLabel?this.measure(starLabel,11,700):0;
    const chipW=labelStarW+rackW+countW+18;
    if(tx+tw-chipW>detailX+48){
      const cx0=tx+tw-chipW;
      this.rect(cx0,headY-10.5,chipW,21,'rgba(8,17,30,.52)',6,this.alpha(T.gold,run.stars>0?.42:.2),1);
      if(starLabel)this.text(starLabel,cx0+8,headY+.3,11,C.sub,700,'left');
      this.cupStarRack(cx0+8+labelStarW,headY,length,run.stars,{r:rackR,gap:rackGap,still:this.P.web?.reducedMotion?.()});
      this.text(countText,cx0+chipW-7,headY+.5,11,run.stars>0?C.goldHi:C.dim,750,'right');
    }
    // 战术卡：发牌动画只在首次进入本轮时播放一次；切换选牌时触发瞬态脉冲
    const key=run.seed+':'+n;
    if(this.cupDealtKey!==key){this.cupDealtKey=key;this.cupDealtAt=this.now;this.cupPlanPickId=null;this.cupPlanPickAt=null;}
    const deal=(this.now-this.cupDealtAt)/.92;
    const cardsY=headY+15,cardH=Math.max(102,by+bh-8-cardsY),cardW=Math.min(138,(tw-12)/2);
    const chosen=Tr.activePlan(run),pairW=cardW*2+12,cardX=tx+(tw-pairW)/2;
    const deck=cardX-tx>30?{x:cardX-10-Math.min(28,cardX-tx-8)/2,y:cardsY+cardH*.5}:{x:tx+14,y:cardsY+cardH*.5};
    const pickAge=this.cupPlanPickAt!=null?this.now-this.cupPlanPickAt:99;
    if((deal<1.1||pickAge<.45)&&!this.P.web?.reducedMotion?.())a.requestDraw();
    current.plans.forEach((id,i)=>{
      const card=Tr.plans[id],bx=cardX+i*(cardW+12),active=id===chosen.id;
      this.cupPlanCard(id,bx,cardsY,cardW,cardH,{
        selected:active,dim:!active,pressed:this.isPressed('cup-plan-'+id),goalOnly:run.build?.medal,
        t:deal,delay:i*.15,from:deck,spin:-.48+i*.18,
        pickAt:active&&this.cupPlanPickId===id?this.cupPlanPickAt:null,
      });
      this.buttons.push({id:'cup-plan-'+id,label:card.name+' · '+card.goal,x:bx,y:cardsY,w:cardW,h:cardH,onClick:()=>{
        if(Y.Profile.d.tournament.run===run && Tr.view(run).current===current){
          if(run.plan!==id){this.cupPlanPickId=id;this.cupPlanPickAt=this.now;}
          run.plan=id;Y.Profile.save();a.requestDraw();
        }
      }});
    });
    // 牌堆：发牌的起点，也让「二选一」有来处
    if(cardX-tx>30){
      const deckW=Math.min(28,cardX-tx-8),deckH=Math.min(42,cardH*.40);
      this.cupDeck(cardX-10-deckW/2,cardsY+cardH*.5,deckW,deckH,3);
    }
    this.button('cup-withdraw','退赛',x,foot,71,41,()=>a.leaveTournament(),{size:13});
    const practiceW=this.cupPracticeButton(run,x+79,foot,left-79);
    this.button('cup-kit',run.build?'本届构筑':'出战搭配',x+79,foot,left-79-practiceW,41,()=>run.build?a.show('cupBuild'):this.openKitPicker({char:run.hero,skills:cup.skills,
      tab:cup.skills?'skill':'racket',mode:run.court,kit:Y.Profile.kit(run.hero),gear:Y.Profile.gear(run.hero),
      onDone:kit=>Y.Profile.setKit(run.hero,kit)}),{icon:'racket',size:14});
    this.cupPlayButtons(run,!toss?'投币开赛':run.retryRound===n+1?'开始重试':'开始'+current.name,rx,foot,right);
    if(this.cupInfo)this.drawCupInfo(run,current,f,rival,player);
    else this.cupInfoShown=null;
    if(this.cupToss)this.drawCupToss();
  };

  /** 完赛成绩卡（冠军 / 亚军 / 止步）：左舞台 + 右战报。 */
  P.cupFinishedCard=function(run,box,o){
    const a=this.app,Y=this.YY,Tr=Y.Tournament,{cup,current,rank}=Tr.view(run);
    const f=current.mine,rival=f.a===run.hero?f.b:f.a,player=Tr.view(run).field[rival],tone=cup.color;
    const {x,left,right,rx,foot}=box,{by,bh,n}=o,g=this.g;
    this.cupStadium(f.venue,x,by,left,bh,tone,{left:.52});
    award(this,run.series,x+left*.74,by+bh*.49,Math.min(bh*.81,left*.39),rank===1);
    this.inkSheen(x+left*.5,by+bh*.2,left*.5,bh*.6,{radius:6,period:4.6,alpha:.1,width:left*.5});
    this.kineticBlade(rx,by,right,bh,{slantL:4,accent:tone,top:'#284256',bot:C.inkPanel,accentWidth:2});
    this.text('本届最终成绩',x+21,by+bh*.26,13,tone,700);
    this.text(placements[rank],x+19,by+bh*.49,37,C.goldHi,900,'left',left*.52);
    this.text(victories(run)+' 胜 '+(n-victories(run))+' 负  ·  战术星 '+run.stars+'/'+Tr.view(run).length,x+21,by+bh*.70,13.5,C.sub,700,'left',left*.58);
    this.cupStarRack(x+21,by+bh*.82,Tr.view(run).length,run.stars,{r:6.2,gap:4,still:this.P.web?.reducedMotion?.()});
    const tx=rx+17,tw=right-34;
    this.text(run.loss?.forfeit?'末场弃权 · 判负':'末场赛果',tx,by+bh*.16,14,tone,750);
    this.text(current.name,tx,by+bh*.34,24,C.text,850,'left',tw);
    this.text(run.results[n-1].join('  :  '),tx,by+bh*.57,32,C.goldHi,850);
    this.text(Y.charName(run.hero)+'   对阵   '+player.name,tx,by+bh*.77,14,C.sub,650,'left',tw);
    this.button('cup-back','返回大厅',x,foot,left,41,()=>a.show('menu'),{icon:'back',size:14});
    const retry=this.cupRetryButton(run,rx,foot,right);
    this.button('cup-new',retry?'下一届':'报名新赛事',rx+retry,foot,right-retry,41,()=>a.leaveTournament(),{primary:true,icon:'next',size:16});
  };

  /** 备战页的弹出详情：对手特点 / 对手技能 / 战术卡。 */
  P.drawCupInfo=function(run,current,f,rival,player){
    const a=this.app,Y=this.YY,Tr=Y.Tournament,kind=this.cupInfo,cup=Tr.view(run).cup,g=this.g;
    if(!['style','kit','plan'].includes(kind)){this.cupInfo=null;return;}
    if(this.cupInfoShown!==kind){this.cupInfoShown=kind;this.cupInfoAt=this.now;}
    const accent=kind==='style'?cup.color:kind==='kit'?T.cyan:T.gold;
    const box=this.cupModal(kind==='plan'?538:470,kind==='plan'?318:280,{accent,at:this.cupInfoAt,onScrim:()=>{this.cupInfo=null;a.requestDraw();}});
    const {x,y,w,h}=box,tx=x+22,tw=w-44;
    const head=kind==='style'?'对手特点':kind==='kit'?'对手技能':'本轮战术';
    this.text(head,tx,y+26,19,C.text,850,'left',tw-60);
    const R=Y.CupTrial,n=run.results.length+1;
    if(kind==='plan'&&R.hasStarWallet(run)){
      const bought=R.hasStarBuy(run,n,'energy'),balance=R.starBalance(run);
      const gain=R.starGain(run);
      const label=(!gain?'开局能量已满':bought?'已备能量 +'+gain:R.starCosts.energy+'星换 '+gain+' 能量')+' · 余'+balance+'星';
      this.button('cup-star-energy',label,x+w-248,y+9,195,30,()=>a.spendCupStars(run,n,'energy'),
        {size:12,disabled:!gain||!R.canSpendStars(run,n,'energy'),color:C.goldHi});
    }
    this.button('cup-info-close','',x+w-46,y+8,34,32,()=>{this.cupInfo=null;a.requestDraw();},{icon:'cross',iconSize:15,radius:6,flat:true,ariaLabel:'关闭'});
    this.rect(tx,y+44,tw,1,C.line,0);
    const top=y+58;
    if(kind==='style'){
      const style=player.style,tempo=player.tempo<.96?'偏快':player.tempo>1.05?'偏慢':'均衡';
      this.roundPortrait(rival,tx+22,top+22,22,accent,1.6);
      this.text(player.name,tx+54,top+13,16,C.text,850,'left',tw-150);
      this.text(Y.charName(rival)+' · '+style.name,tx+54,top+32,12,accent,750,'left',tw-150);
      this.chip('节奏 '+tempo,tx+tw,top+22,T.sub,{align:'right',size:11,h:21});
      this.text(style.scout,tx,top+62,12.5,C.sub,650,'left',tw);
      const rows=[
        ['高远球',style.clear/2.4],['吊球',style.drop/2.3],['扣杀',style.smash/2.25],
        ['起跳',(style.jump-.6)/.8],['站位',(style.home+.85)/1.7],['发球',style.longServe],
      ];
      const rowH=Math.min(26,(h-top-86)/rows.length),ry=top+80;
      rows.forEach(([label,value],i)=>{
        const yy=ry+i*rowH,v=clamp01(value);
        this.text(label,tx,yy,11.5,C.sub,700,'left',52);
        const bx=tx+56,bw=tw-56-46;
        this.rect(bx,yy-2.5,bw,5,'rgba(154,205,240,.14)',2.5);
        this.rect(bx,yy-2.5,Math.max(5,bw*v),5,this.grad(bx,0,bx+bw,0,[[0,this.alpha(accent,.4)],[1,accent]]),2.5);
        if(label==='站位'){this.text(v<.5?'靠前':'靠后',bx+bw+8,yy,11,C.dim,650,'left',40);}
        else this.text(Math.round(v*100),bx+bw+8,yy,11,C.dim,650,'left',40);
      });
    }else if(kind==='kit'){
      if(!cup.skills){
        this.shuttle(x+w/2,top+52,58,.9);
        this.text('基础球路赛',x+w/2,top+104,16,C.text,850,'center',tw);
        this.text('双方都使用常规击球，不带角色技能',x+w/2,top+126,12,C.sub,650,'center',tw);
        return;
      }
      const ids=f.kit.filter(Boolean);
      if(!ids.length){this.text('对手本场没有携带主动技能',x+w/2,top+80,13,C.sub,650,'center',tw);return;}
      const cardH=Math.min(74,(h-top-14)/ids.length-8);
      ids.forEach((id,i)=>{
        const sk=Y.skillDescription(id,run.court),yy=top+i*(cardH+8),col=sk?.color||T.cyan;
        this.rect(tx,yy,tw,cardH,'rgba(8,17,30,.5)',6,this.alpha(col,.36),1);
        this.rect(tx+1,yy+7,2.6,cardH-14,this.alpha(col,.8),1.3);
        this.circle(tx+26,yy+cardH/2,16,this.alpha(col,.14),this.alpha(col,.5),1);
        this.icon(id,tx+26,yy+cardH/2,18,col);
        this.text(sk?.name||id,tx+52,yy+cardH*.32,14,C.text,850,'left',tw-110);
        if(sk?.cost)this.chip('能量 '+sk.cost,tx+tw-10,yy+cardH*.32,col,{align:'right',size:10.5,h:19});
        const desc=(Y.skillDescription?Y.skillDescription(id,run.court)?.desc:'')||'';
        this.fitWrap(desc,tx+52,yy+cardH*.58,tw-64,cardH*.42,C.sub,{size:11.5,min:9.5,weight:600});
      });
    }else{
      const view=Tr.view(run),chosen=Tr.activePlan(run),cardW=Math.min(168,(tw-18)/2),cardH=Math.min(176,h-(top-y)-59);
      const cx0=x+w/2-cardW-9,still=this.P.web?.reducedMotion?.();
      current.plans.forEach((id,i)=>{
        const bx=cx0+i*(cardW+18),card=Tr.plans[id],active=id===chosen.id,bid='cup-plan-pick-'+id;
        this.cupPlanCard(id,bx,top,cardW,cardH,{
          selected:active,dim:!active,pressed:this.isPressed(bid),big:true,goalOnly:run.build?.medal,
          pickAt:active&&this.cupPlanPickId===id?this.cupPlanPickAt:null,
        });
        this.buttons.push({id:bid,label:card.name+' · '+card.goal,x:bx,y:top,w:cardW,h:cardH,onClick:()=>{
          if(Y.Profile.d.tournament.run===run && Tr.view(run).current===current){
            if(run.plan!==id){this.cupPlanPickId=id;this.cupPlanPickAt=this.now;}
            run.plan=id;Y.Profile.save();
          }
          this.cupInfo=null;a.requestDraw();
        }});
      });
      // 战术简报条：选中战术的具体作用 + 本届战术星槽总览
      const barY=top+cardH+11,barH=38,st=installCards.PLAN[chosen.id]||installCards.PLAN.attack;
      this.inkInset(tx,barY,tw,barH,{color:st.color,radius:7});
      this.text(run.build?.medal?'勇者模式 · 达成目标仅摘战术星':chosen.name+' · '+chosen.effect,tx+12,barY+12,11.5,C.text,700,'left',tw-150);
      this.text('达成「'+chosen.goal+'」点亮 1 颗战术星',tx+12,barY+27,10.5,st.hi,650,'left',tw-150);
      this.cupStarRack(tx+tw-12,barY+19,view.length,run.stars,{r:5.8,gap:3,align:'right',still});
    }
  };

  P.cupResult=function(r,tag){
    const a=this.app,Y=this.YY,g=this.g,run=tag.run,view=Y.Tournament.view(run),{cup,rank}=view;
    if(tag.merchant)return this.cupMarketResult(r,tag);
    const adReward=a.cupVideoReward();
    const gate=Y.CupTrial.gate(run,tag.index+1);
    const still=this.P.web?.reducedMotion?.();
    const t=still?9:this.now-this.enterAt;
    if(gate){
      r.cupGateRevealAt ??= this.now + GATE_REVEAL_DELAY;
      this.cupShowUntil=Math.max(this.cupShowUntil||0,r.cupGateRevealAt+.6);
    }
    // Keep drawing through the reveal, even when reduced motion skips the page effects.
    if(!still)this.cupShowUntil=Math.max(this.cupShowUntil||0,this.enterAt+3.9);
    const revealAge=this.now-(r.cupGateRevealAt??this.now), awaitingGate=!!gate&&revealAge<0;
    const share=typeof this.P.wx.shareAppMessage==='function'||!!this.P.shareText;
    const reserve=this.P.web?(share?112:0):(share?222:112);
    const caption=cup.name+' · '+tag.round;
    this.header('赛事战报',this.measure(caption,11.5,650)<this.capL-reserve-204?caption:cup.name,
      ()=>a.returnFromResult(),'back',reserve);
    if(share)this.button('cup-share','分享战报',this.P.web?this.capL-105:this.capL-215,10,102,36,()=>a.shareCupResult(),{icon:'share',size:12});
    this.recommendButton(this.capL-105,10,{highlight:rank===1||r.won});
    const {x,y,h,left,right,rx,foot}=layout(this,PAD);
    const crown=rank===1,tone=crown?C.gold:cup.color;
    const stage=crown?(run.build?.medal?'勇者夺冠':'夺得冠军'):rank===-1?'止步第 '+(tag.index+1)+' 关':rank?(rank===2?'获得亚军':'止步'+(view.current.inGroup?'小组赛':tag.round)):r.won?(tag.round.includes('小组赛')?'本轮获胜':'晋级下一轮'):'本轮惜败';
    const venue=r.battle?.venue||a.R.venueId||styles[cup.id].venue;
    this.cupStadium(venue,x,y,left,h,tone,{left:.52});
    if(crown){
      this.cupCrownShow(x,y,left,h,cup.id,t);
    }else{
      const progress=motion(this,this.enterAt,.72);
      this.homeFigure(run.hero,x+left*.50+(1-progress)*10,y+h*.10,left*.50,h*.78);
      if(rank)this.cupEliminatedShow(x,y,left,h,t,placements[rank]||'试炼结束');
      else if(r.won)this.cupAdvanceShow(x,y,left,h,t);
    }
    this.rect(x+18,y+h*.21-1,15,2,tone,0);
    this.text(tag.round,x+40,y+h*.21,14,tone,750,'left',left*.52);
    this.text(stage,x+17,y+h*.39,Math.min(32,left*.52/(stage.length+.1)),C.text,900,'left',left*.60);
    const plan=Y.Tournament.plans[tag.plan]||Y.Tournament.activePlan(run),earned=Y.Tournament.planProgress(plan,a.match);
    const starDone=earned===plan.target,st=installCards.PLAN[plan.id]||installCards.PLAN.attack;
    const starColor=starDone?C.goldHi:st.color,boxX=x+18,boxW=left*.54;
    this.cupStarIcon(boxX+7,y+h*.545,6.5,starDone,{glow:starDone?.45:0});
    this.text(plan.name,boxX+18,y+h*.545,13,starDone?C.goldHi:C.text,800,'left',boxW-70);
    this.text(earned+'/'+plan.target,boxX+boxW,y+h*.545,13,starColor,850,'right',48);
    const barY=y+h*.615,fillAnim=still?1:this.easeOut(clamp01((t-.12)/.55)),ratio=clamp01(earned/plan.target)*fillAnim;
    this.rect(boxX,barY,boxW,5,'rgba(154,205,240,.16)',2.5);
    if(ratio>0)this.rect(boxX,barY,Math.max(5,boxW*ratio),5,this.grad(boxX,0,boxX+boxW,0,[[0,this.alpha(starColor,.45)],[1,starColor]]),2.5);
    const rackY=y+h*.725,stampT=starDone?clamp01((t-.38)/.78):null;
    const rackW=this.cupStarRack(boxX,rackY,view.length,run.stars,{r:view.length>5?4.8:6.6,gap:view.length>5?2:4,newIndex:starDone?Math.max(0,run.stars-1):-1,stampT,still});
    if(starDone){
      const badgeA=still?1:clamp01((t-.45)/.35);
      g.save();g.globalAlpha*=badgeA;
      const balance=Y.CupTrial.hasStarWallet(run)?' · 可用 '+Y.CupTrial.starBalance(run):'';
      this.chip('本场 +1 星'+balance,boxX+rackW+8,rackY,C.gold,{size:10.5,h:19});
      g.restore();
    }else{
      this.text('差 '+(plan.target-earned)+' 次 · 本届 '+run.stars+' 星',boxX+rackW+8,rackY+.5,11,C.dim,650,'left',Math.max(40,boxW-rackW+24));
    }
    const skinUnlock=crown&&run.series==='masters'&&tournamentSkins().find(s=>s.hero===run.hero&&canClaim(s,a));
    const meta=Y.Profile.d.tournament.progress, nextCup=Y.CupTrial.nextCupTarget?.(meta);
    const trialStage=run.format==='trial'?Y.CupTrial.stage(run,tag.index):null;
    const closeLoss=trialStage&&!r.won&&!run.loss?.forfeit&&r.score[1]-r.score[0]<=(trialStage.boss?3:2);
    const seal=Y.CupTrial.relics.seals(run).find(s=>s.round===tag.index+1);
    const feedback=trialStage&&(r.won?tag.topCard:closeLoss&&adReward?.retry?
      '重试保留 '+tag.index+' 胜与现有构筑 · 从 0 比 0 开赛':trialStage.counter);
    const message=skinUnlock?`可领取「${skinUnlock.name}」`:tag.unlocked?.length?'新球员 · '+tag.unlocked.map(Y.charName).join('、'):tag.medals?.length?'新称号 · '+tag.medals.map(m=>m.title).join('、'):
      feedback|| (run.build&&nextCup?Y.charName(nextCup.id)+' · '+nextCup.goal.text:rank?'本届成绩已记录':'下一场 · '+view.current.name);
    this.rect(x+17,y+h-49,left-34,1,C.line,0);
    this.icon(skinUnlock?'shirt':tag.medals?.length?'star':'flag',x+24,y+h-26,13,skinUnlock?C.cyan:tag.medals?.length?C.gold:T.cyan);
    this.text(message,x+38,y+h-26,13,skinUnlock?C.goldHi:C.sub,skinUnlock?800:650,'left',left-(skinUnlock?142:56));
    if(skinUnlock){
      this.button('cup-result-'+skinUnlock.id,'领取皮肤',x+left-98,y+h-40,82,28,()=>{a.quit();this.openWardrobe(skinUnlock.hero,skinUnlock.id);},{primary:true,icon:'shirt',size:11.5,radius:6});
    }
    this.kineticBlade(rx,y,right,h,{slantL:4,accent:tone,top:'#253e52',bot:C.inkPanel,accentWidth:2.4});
    const mid=rx+right/2,tx=rx+17,tw=right-34;
    const marks=(tag.marks||0)+(tag.rewardedMarks||0);
    if(gate||run.format==='trial'&&run.build?.version===2&&!r.won){
      const odds=gate||{open:false,chance:0};
      const gateY=y+h*.145,open=!awaitingGate&&odds.open;
      const boxH=46,boxY=gateY-boxH/2;
      this.rect(tx-4,boxY,tw+8,boxH,
        open?this.grad(tx,boxY,tx+tw,boxY+boxH,[[0,'rgba(68,52,20,.65)'],[1,'rgba(14,26,40,.65)']]):'rgba(8,17,30,.56)',
        8,this.alpha(open?C.goldHi:T.cyan,open?.56:.24),open?1.2:.9);
      const marksLabel=marks?'+'+marks+' 羽印':'', marksW=marks?this.measure(marksLabel,10,800)+10:0;
      const oddsText=!r.won&&run.rulesVersion===5?(closeLoss&&adReward?.retry?'惜败 · 可再战':'对手战术'):'光门概率 '+odds.chance+'%',oddsRoom=Math.max(76,tw-48-marksW);
      const oddsSize=this.measure(oddsText,15,850)<=oddsRoom?15:this.measure(oddsText,13,850)<=oddsRoom?13:12;
      this.cupVaultGate(tx+19,gateY,17,odds,revealAge);
      this.text(oddsText,tx+44,gateY-9,oddsSize,open?C.goldHi:C.text,850,'left',oddsRoom);
      if(marks){
        this.rect(tx+tw-marksW,gateY-16.5,marksW,16.5,this.alpha(C.gold,.20),4.5,this.alpha(C.goldHi,.62),.9);
        this.text(marksLabel,tx+tw-marksW/2,gateY-8.2,10,C.goldHi,800,'center');
      }
      this.text(!r.won&&trialStage&&run.rulesVersion===5?(closeLoss&&adReward?.retry?'本届仅一次 · 原对手':trialStage.mechanic):awaitingGate?'即将揭晓…':gateHeadline(gate,adReward?.retry),
        tx+44,gateY+10,12.5,open?C.goldHi:C.sub,750,'left',tw-46);
    }else{
      const caption=marks?'本场比分  ·  +'+marks+' 羽印':'本场比分';
      this.text(caption+(adReward?.retry?'  ·  每届可重试 1 次':''),mid,y+h*.13,13,marks?C.goldHi:C.dim,750,'center',tw);
    }
    const scGlow=g.createRadialGradient(mid,y+h*.34,4,mid,y+h*.34,Math.min(tw*.42,90));
    scGlow.addColorStop(0,this.alpha(tone,.20));scGlow.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=scGlow;g.fillRect(tx,y+h*.22,tw,h*.24);
    this.text(r.score.join('  :  '),mid,y+h*.34,36,C.goldHi,900,'center',tw);
    const played=view.rounds[tag.index].mine,opponent=played.a===run.hero?played.b:played.a;
    this.text(Y.charName(run.hero)+'   对阵   '+Y.Tournament.playerName(run,opponent),mid,y+h*.48,15,C.text,700,'center',tw);
    if(seal){
      this.rect(tx,y+h*.58-10,tw,20,this.alpha(C.goldHi,.13),6,this.alpha(C.goldHi,.5),1);
      this.text('获得「'+seal.name+'」 · '+seal.effect,mid,y+h*.58,11.5,C.goldHi,850,'center',tw-10);
    }else if(tag.practice){
      const p=tag.practice,ar=Y.CupTrial.archetypes[p.id],progress=p.done+'/'+p.target;
      const result=p.won?(p.promotion?'晋级'+p.promotion.name+' · ':'')+'+'+p.bonus+' 羽印':p.done===p.target?'达标 · 胜局计入修习':'下场再试';
      const pText=ar.short+'试招 '+progress+'   '+result;
      const pCol=p.won?C.goldHi:ar.color;
      this.rect(tx,y+h*.58-10,tw,20,this.alpha(pCol,.12),5,this.alpha(pCol,.38),.85);
      this.text(pText,mid,y+h*.58+.3,11.5,pCol,800,'center',tw-12);
    }else this.rect(tx,y+h*.58,tw,1,C.line,0);
    // 数据：每项一条双方对比条，占优一侧镀金
    const stats=[['击球','hits'],['完美','perfect'],['扣杀','smash'],['致胜','winners'],['失误','errors']];
    const sy=y+h*.64,rowH=(h*.33)/stats.length;
    stats.forEach(([name,key],i)=>this.cupVersus(tx,sy+i*rowH+7,tw,name,r.stats[0][key]||0,r.stats[1][key]||0,{color:tone,gap:9}));
    if(awaitingGate){
      this.button('cup-reveal-gate','立即揭晓',x,foot,left,41,()=>{
        r.cupGateRevealAt=this.P.now()/1000;
        a.requestDraw();
      },{primary:true,icon:'next',size:15});
    }else{
      const reward=Y.CupTrial.rewardType(run);
      const label=reward==='gold'?'进入藏宝室':reward?'领取三选一奖励':rank?'返回锦标赛':'下一轮备战';
      this.button('result-menu',label,x,foot,left,41,()=>a.returnFromResult(),
        {primary:!rank||!!gate?.open,icon:rank&&!gate?.open?'back':'next',size:15});
    }
    const boardW = adReward ? Math.floor((right-8)*.44) : right;
    this.button('again',run.format==='trial'?'查看试炼路线':rank?'查看最终签表':'查看对阵签表',rx,foot,boardW,41,()=>{
      a.quit();this.openCupBoard();
    },{primary:!!rank&&!adReward?.retry,icon:'map',size:adReward?13:15});
    if (adReward) {
      if(!this.activeDialog)a.cupOfferShown?.(tag,adReward);
      const amount = adReward.marks + ' 羽印';
      const label = adReward.claimed ? '已领取 ' + amount : adReward.busy ? '正在打开广告…' :
        adReward.retry ? (run.format==='trial'&&adReward.marks?'看广告重试 +50羽印':'看广告重试本轮') : '看完广告领 ' + amount;
      this.button('cup-reward-ad',label,rx+boardW+8,foot,right-boardW-8,41,()=>a.claimCupVideoReward(),
        {primary:!!adReward.retry&&(!trialStage||!!closeLoss),disabled:adReward.claimed||adReward.busy,icon:adReward.claimed?'check':adReward.retry?'retry':'play',size:12.5,color:adReward.retry&&(!trialStage||!!closeLoss)?C.ink:C.goldHi});
    }
  };
};
