'use strict';
const TAU=Math.PI*2,clamp01=v=>v<0?0:v>1?1:v;
module.exports=function(UI,C,PAD){
  function drawRadar(ui,cx,cy,r,color,still){
    const g=ui.g,now=ui.now;g.save();
    for(const k of [1,.68,.36]){g.strokeStyle=ui.alpha(color,k===1?.34:.20);g.lineWidth=k===1?1.2:.9;g.beginPath();g.arc(cx,cy,r*k,0,TAU);g.stroke();}
    g.strokeStyle=ui.alpha(color,.15);g.lineWidth=1;g.beginPath();g.moveTo(cx-r*1.12,cy);g.lineTo(cx+r*1.12,cy);g.moveTo(cx,cy-r*1.12);g.lineTo(cx,cy+r*1.12);g.stroke();
    if(!still){
      for(let i=0;i<3;i++){const k=(now*.42+i/3)%1;g.strokeStyle=ui.alpha(color,(1-k)*.48);g.lineWidth=1.6-k*.9;g.beginPath();g.arc(cx,cy,r*.28+k*r*.92,0,TAU);g.stroke();}
      g.save();g.translate(cx,cy);g.rotate(now*1.75);
      g.fillStyle=ui.grad(0,0,r,0,[[0,ui.alpha(color,.30)],[1,ui.alpha(color,0)]]);
      g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-.55,0);g.closePath();g.fill();
      g.strokeStyle=ui.alpha('#dff6ff',.75);g.lineWidth=1.6;g.beginPath();g.moveTo(0,0);g.lineTo(r,0);g.stroke();g.restore();
    }
    const halo=g.createRadialGradient(cx,cy,0,cx,cy,r*.46);halo.addColorStop(0,ui.alpha(color,.34));halo.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=halo;g.fillRect(cx-r*.5,cy-r*.5,r,r);
    ui.circle(cx,cy,Math.max(15,r*.30),'#112639',ui.alpha(color,.82),1.4);
    ui.icon('target',cx,cy,Math.max(16,r*.34),color);g.restore();
  }
  UI.prototype.matchmaking=function(){
    const a=this.app,Y=this.YY,W=this.W,H=this.H,g=this.g,still=this.P.web?.reducedMotion?.(),online=a.net.configured();
    this.header('在线匹配','',()=>a.show('friend'));
    this.button('rank-match','匹配排行',this.capL-92,10,88,36,()=>this.openRankings('match'),{icon:'trophy',color:C.gold,size:12});
    const top=Math.max(60,this.capB+4),foot=H-58,gap=14,left=Math.round((W-PAD*2-gap)*.50),rx=PAD+left+gap,rw=W-PAD-rx,h=foot-top-12;
    const prog=still?1:this.enterProgress(0,.24),modeLabel='横版赛场';
    g.save();g.globalAlpha*=.82+.18*prog;g.translate((1-prog)*-8,0);
    this.kineticBlade(PAD,top,left,h,{slantL:5,accent:C.cyan,accentWidth:3,top:'#244157',bot:'#0d1b2c',rimAlpha:.62,glowAlpha:.16});
    const stageH=Math.max(96,h-68);
    g.save();this.bladePath(PAD+2,top+2,left-4,stageH,4,0);g.clip();
    this.venuePreview('random',PAD+2,top+2,left-4,stageH,0);
    g.fillStyle=this.grad(0,top,0,top+stageH,[[0,'rgba(7,17,29,.42)'],[.52,'rgba(10,22,36,.28)'],[1,'rgba(8,18,30,.94)']]);
    g.fillRect(PAD+2,top+2,left-4,stageH);
    drawRadar(this,PAD+left*.74,top+stageH*.44,Math.min(44,stageH*.32,left*.16),C.cyan,still);
    g.restore();
    this.chip(online?'真人实时匹配':'服务暂未开放',PAD+14,top+20,online?C.cyan:C.orange,{size:10.5,h:20,icon:'target'});
    this.text('随机球馆',PAD+16,top+stageH-32,22,C.text,900,'left',left*.58);
    this.text(modeLabel+' · 公平抽签入场',PAD+16,top+stageH-12,11.5,C.sub,650,'left',left*.72);
    const me=a.myChar(),footY=top+stageH+6,footH=h-stageH-12;
    this.rect(PAD+10,footY,left-20,footH,'rgba(8,17,30,.64)',7,this.alpha(C.cyan,.26),1);
    this.roundPortrait(me,PAD+34,footY+footH/2,Math.min(18,footH*.36),C.gold,1.6);
    const nick=a.account?.user?.nickname||Y.charName(me);
    this.text(Y.charName(me)+(nick!==Y.charName(me)?' · '+nick:''),PAD+60,footY+footH*.35,13.5,C.text,850,'left',left-90);
    this.text('匹配成功后可再微调角色与技能搭配',PAD+60,footY+footH*.71,10.5,C.dim,600,'left',left-90);
    g.restore();
    g.save();g.globalAlpha*=.82+.18*prog;g.translate((1-prog)*8,0);
    this.kineticBlade(rx,top,rw,h,{slantL:0,slantR:5,accent:C.gold,accentWidth:2.6,top:'#213a4f',bot:'#0e1d2e',rimAlpha:.55,glowAlpha:.12});
    this.inkTicks(rx+6,top+6,rw-12,h-12,this.alpha(C.cyan,.24),6,4);
    const px=rx+16,pw=rw-32;
    this.rect(px,top+18,3,15,C.gold,1.5);
    this.text('匹配规则设置',px+10,top+25,16,C.text,850,'left',pw-74);
    this.chip('计入榜单',px+pw,top+25,C.gold,{align:'right',size:10,h:19,icon:'star'});
    const rowH=Math.min(54,Math.max(42,(h-96)/2.2)),r1Y=top+48,r2Y=r1Y+rowH+10;
    this.rect(px,r1Y,pw,rowH,this.isPressed('match-format')?'#29455c':'rgba(9,19,32,.66)',7,this.alpha(C.gold,.42),1.1);
    this.rect(px+1,r1Y+7,2.8,rowH-14,C.gold,1.4);
    this.circle(px+26,r1Y+rowH/2,15,this.alpha(C.gold,.14),this.alpha(C.gold,.48),1);
    this.icon('map',px+26,r1Y+rowH/2,15,C.gold);
    this.text('局数分制',px+50,r1Y+rowH*.34,11.5,C.dim,700);
    this.text(a.settings.target+' 分制',px+50,r1Y+rowH*.68,15,C.goldHi,850);
    this.text('点击切换',px+pw-24,r1Y+rowH/2,11,C.sub,650,'right');
    this.icon('next',px+pw-13,r1Y+rowH/2,11,C.gold);
    this.buttons.push({id:'match-format',label:a.settings.target+' 分制',x:px,y:r1Y,w:pw,h:rowH,onClick:()=>this.openMatchSettings('matchmaking')});
    const skOn=!!a.settings.skills,skCol=skOn?C.cyan:C.dim;
    this.rect(px,r2Y,pw,rowH,this.isPressed('match-skills')?'#29455c':'rgba(9,19,32,.66)',7,this.alpha(skCol,skOn?.46:.24),1.1);
    this.rect(px+1,r2Y+7,2.8,rowH-14,skCol,1.4);
    this.circle(px+26,r2Y+rowH/2,15,this.alpha(skCol,.14),this.alpha(skCol,.48),1);
    this.icon('spark',px+26,r2Y+rowH/2,15,skCol);
    this.text('角色技能',px+50,r2Y+rowH*.34,14,C.text,850);
    this.text(skOn?'开启 · 携带主动与角色被动':'关闭 · 纯粹基础球路对决',px+50,r2Y+rowH*.69,10.5,skOn?C.cyan:C.dim,650,'left',pw-114);
    this.toggle(px+pw-52,r2Y+rowH/2,skOn);
    this.buttons.push({id:'match-skills',label:'角色技能',x:px,y:r2Y,w:pw,h:rowH,onClick:()=>{a.settings.skills=!a.settings.skills;a.saveSettings();}});
    const noteY=r2Y+rowH+10,noteH=top+h-noteY-10;
    if(noteH>=24){this.inkInset(px,noteY,pw,Math.min(36,noteH),{color:C.cyan,radius:6});this.text('系统优先匹配同分制与同技能规则的在线球友',px+11,noteY+Math.min(36,noteH)/2,11,C.sub,650,'left',pw-20);}
    g.restore();
    this.button('match-start','开始在线匹配',rx,foot,rw,44,()=>a.startMatchmaking(),{primary:true,disabled:!online,icon:'play',size:16.5});
    if(online&&!still)this.inkSheen(rx,foot,rw,44,{radius:8,period:3.2,alpha:.26});
    this.text(online?'按确认进入实时联机队列 · 可随时取消':'当前比赛服务器暂未连接',PAD+4,foot+22,12,C.dim,650,'left',left-8);
  };
  UI.prototype.matching=function(){
    const a=this.app,Y=this.YY,n=a.net,room=a.roomState,q=n.queueState,W=this.W,H=this.H,g=this.g;
    const found=room?.kind==='matchmaking',rules=found?room.rules:q?.rules,still=this.P.web?.reducedMotion?.();
    this.header(found?'赛前准备':'正在寻找球友',rules?`横版对战 · ${found?'':rules.target+' 分 · '}${rules.skills?'角色技能':'基础对战'}`:'正在连接比赛服务…',()=>a.cancelMatchmaking());
    const top=Math.max(58,this.capB+4),h=H-top-106;
    if(found){
      if(!this.matchFoundKey||this.matchFoundKey!==(room.code||room.id||'paired')){this.matchFoundKey=room.code||room.id||'paired';this.matchFoundAt=this.now;}
      const enter=still?1:this.easeOut(clamp01((this.now-this.matchFoundAt)/.34)),me=n.player,ready=room.players[me]?.ready;
      const online=n.status==='connected'&&n.reconnectRemaining()==null&&!n.awaitingWelcome&&!a.roomConfigPending,gap=30,cw=(W-PAD*2-gap)/2;
      this.lobbyPlayer(me,PAD,top,cw,h,online);this.lobbyPlayer(1-me,PAD+cw+gap,top,cw,h,online);
      const midX=W/2,midY=top+h*.45,isCd=room.phase==='countdown',vsCol=isCd?C.goldHi:C.cyan;
      g.save();
      g.fillStyle=this.grad(midX,top+12,midX,top+h-12,[[0,'rgba(134,220,255,0)'],[.5,this.alpha(vsCol,.35*enter)],[1,'rgba(134,220,255,0)']]);
      g.fillRect(midX-1,top+12,2,h-24);
      if(isCd&&!still){const p=(this.now*1.6)%1;g.strokeStyle=this.alpha(C.goldHi,(1-p)*.72);g.lineWidth=2;g.beginPath();g.arc(midX,midY,20+p*18,0,TAU);g.stroke();}
      g.translate(midX,midY);g.scale(.7+.3*enter,.7+.3*enter);
      this.bladePath(-20,-16,40,32,6,-6);
      g.fillStyle=this.grad(-20,-16,20,16,isCd?[[0,'#5a431b'],[1,'#241a0d']]:[[0,'#294862'],[1,'#102135']]);g.fill();
      g.strokeStyle=this.alpha(vsCol,.88);g.lineWidth=1.6;g.stroke();
      this.text(isCd?String(room.countdown):'VS',0,.5,isCd?18:14,C.goldHi,900,'center');g.restore();
      const ry=H-98,railW=W-PAD*2,seconds=room.confirmRemaining??0,barCol=isCd?C.green:seconds<=10?C.orange:C.gold,pct=isCd?1:clamp01(seconds/60);
      this.rect(PAD,ry,railW,34,'rgba(13,26,41,.92)',9,this.alpha(barCol,.42),1.1);
      g.save();this.YY.rr(g,PAD+1,ry+1,railW-2,32,8);g.clip();
      g.fillStyle=this.grad(PAD,0,PAD+railW*pct,0,[[0,this.alpha(barCol,.06)],[1,this.alpha(barCol,.20)]]);g.fillRect(PAD,ry,railW*pct,34);
      this.rect(PAD,ry+31,railW*pct,3,barCol,0);g.restore();
      this.icon(isCd?'check':'clock',PAD+18,ry+17,14,barCol);
      this.text(isCd?'双方就绪 · 即将开赛':`准备剩余 ${seconds} 秒`,PAD+34,ry+17,13.5,barCol,850);
      this.text(`${rules.target} 分制 · ${Y.VENUES[room.venue]?.name||'随机场馆'} · ${rules.skills?'角色技能':'基础球路'}`,W-PAD-14,ry+17,11.5,C.sub,700,'right',railW-210);
      this.button('match-accept',ready?'取消准备':'准备就绪',W-PAD-182,H-56,182,40,()=>a.roomReady(),{primary:!ready,tone:ready?'good':undefined,disabled:!online||room.players[me]?.away,size:16,icon:ready?'cross':'check'});
      if(!ready&&online&&!still)this.inkSheen(W-PAD-182,H-56,182,40,{radius:8,period:2.8,alpha:.26});
    }else{
      this.matchFoundKey=null;
      const stageW=W-PAD*2,midX=W/2,cy=top+h*.46,radarR=Math.min(54,h*.28,stageW*.11);
      this.kineticBlade(PAD,top,stageW,h,{slantL:5,accent:C.cyan,accentWidth:2.5,top:'#1e374d',bot:'#0c1928',rimAlpha:.55,glowAlpha:.15});
      this.inkTicks(PAD+8,top+8,stageW-16,h-16,this.alpha(C.cyan,.26),8,4);
      const elapsed=q?q.elapsed+Math.max(0,Math.floor((this.P.now()-n.queueReceivedAt)/1000)):0;
      drawRadar(this,midX,top+h*.37,radarR,C.cyan,still);
      this.text(`${Math.floor(elapsed/60)}:${String(elapsed%60).padStart(2,'0')}`,midX,top+h*.73,30,C.text,900,'center');
      const dots=still?'…':'.'.repeat(1+(Math.floor(this.now*2.2)%3));
      this.text(!q||n.status!=='connected'?n.connectionText():'正在匹配实力相近的球友'+dots,midX,top+h*.89,13,!q||n.status!=='connected'?C.orange:C.sub,650,'center',stageW-40);
      if(stageW>=460){
        const sideW=Math.min(168,(stageW-radarR*2-90)/2),sideH=Math.min(118,h*.64),sideY=cy-sideH/2,me=a.myChar(),lx=PAD+22,rx2=PAD+stageW-22-sideW;
        this.rect(lx,sideY,sideW,sideH,'rgba(9,20,34,.68)',8,this.alpha(C.gold,.48),1.1);
        this.rect(lx+1,sideY+10,2.8,sideH-20,C.gold,1.4);
        this.roundPortrait(me,lx+sideW/2,sideY+sideH*.38,Math.min(24,sideH*.23),C.gold,1.8);
        this.text(Y.charName(me),lx+sideW/2,sideY+sideH*.73,14,C.goldHi,850,'center',sideW-16);
        this.text('已进入队列',lx+sideW/2,sideY+sideH*.89,10.5,C.green,700,'center');
        this.rect(rx2,sideY,sideW,sideH,'rgba(9,20,34,.52)',8,this.alpha(C.cyan,.32),1.1);
        const pulse=still?.5:.5+.5*Math.sin(this.now*3),or=Math.min(24,sideH*.23),ocx=rx2+sideW/2,ocy=sideY+sideH*.38;
        this.circle(ocx,ocy,or+3+pulse*3,null,this.alpha(C.cyan,.22+pulse*.2),1.1);
        this.circle(ocx,ocy,or,'#13283d',this.alpha(C.cyan,.65),1.4);
        this.text('?',ocx,ocy+1,or*1.1,C.cyan,900,'center');
        this.text('搜寻对手中',ocx,sideY+sideH*.73,13.5,C.sub,800,'center',sideW-16);
        this.text(rules?`${rules.target} 分 · ${rules.skills?'技能赛':'基础赛'}`:'等待入场',ocx,sideY+sideH*.89,10.5,C.dim,650,'center',sideW-12);
        g.save();g.setLineDash([4,5]);g.strokeStyle=this.alpha(C.gold,.32);g.lineWidth=1.2;g.beginPath();g.moveTo(lx+sideW+6,cy-10);g.lineTo(midX-radarR-10,top+h*.37);g.stroke();
        g.strokeStyle=this.alpha(C.cyan,.32);g.beginPath();g.moveTo(rx2-6,cy-10);g.lineTo(midX+radarR+10,top+h*.37);g.stroke();g.restore();
      }
      const note=q?.reason||(q?.capacity?'球场已满，等待空位':'');
      if(note)this.text(note,W/2,H-78,13,C.orange,700,'center',W-2*PAD);
    }
    const onCancel = () => {
      if (found) {
        this.openDialog({
          title: '离开当前匹配？', icon: 'cross', danger: true, preferCancel: true,
          body: '已匹配到对手，现在离开将取消本场准备，确定离开吗？',
          cancel: '留在房间', action: '确认离开',
          submit: () => a.cancelMatchmaking(),
        });
        return;
      }
      a.cancelMatchmaking();
    };
    this.button('match-cancel',found?'离开匹配':'取消匹配',PAD,found?H-56:H-60,found?132:W-2*PAD,found?40:46,onCancel,{size:16,icon:'cross'});
  };
};
