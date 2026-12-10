'use strict';
const surface=require('./ui-surface'),{styles,trophy}=require('./cup-art'),T=surface.T;
module.exports=function install(UI){
  const P=UI.prototype,TAU=Math.PI*2;
  P.cupStadium=function(venue,x,y,w,h,tone,opt={}){
    const pad=8,left=opt.left??.38,slant=opt.slant??5;
    const cv=this.surfaceLayer('stadium:'+[venue,tone,left,slant].join(','),w+pad*2,h+pad*2,()=>{
      const px=pad,py=pad,g=this.g;
      this.rect(px+1,py+5,w,h,'rgba(2,6,14,.34)',4);
      g.save();this.bladePath(px,py,w,h,slant,0);g.clip();
      this.venuePreview(venue,px,py,w,h,0);
      g.fillStyle=this.grad(px,0,px+w,0,[[0,`rgba(9,20,32,${.93-left*.12})`],[left,'rgba(11,24,38,.72)'],[Math.min(.86,left+.34),'rgba(13,27,41,.10)'],[1,'rgba(11,24,36,.20)']]);
      g.fillRect(px,py,w,h);
      g.fillStyle=this.grad(0,py,0,py+h,[[0,'rgba(9,20,31,.12)'],[.5,'rgba(9,20,31,0)'],[1,'rgba(6,16,26,.8)']]);
      g.fillRect(px,py,w,h);
      g.fillStyle=this.grad(px,py,px,py+Math.min(h*.3,28),[[0,'rgba(255,255,255,.09)'],[1,'rgba(255,255,255,0)']]);
      g.fillRect(px,py,w,Math.min(h*.3,28));g.restore();
      this.bladePath(px,py,w,h,slant,0);g.strokeStyle=this.alpha(tone,.4);g.lineWidth=1;g.stroke();
      this.rect(px+slant,py,Math.min(76,w*.2),2,tone,0);
    });
    this.g.drawImage(cv,x-pad,y-pad,w+pad*2,h+pad*2);
  };
  P.cupAward=function(id,cx,cy,size,earned=true){
    const g=this.g,tone=earned?styles[id].mid:'#8197a8',r=size*.68,pulse=.5+.5*Math.sin(this.now*2.4);
    const glow=g.createRadialGradient(cx,cy,0,cx,cy,r*(1+pulse*.06));
    glow.addColorStop(0,this.alpha(tone,earned?.3+pulse*.08:.14));glow.addColorStop(1,this.alpha(tone,0));
    g.fillStyle=glow;g.fillRect(cx-r*1.1,cy-r*1.1,r*2.2,r*2.2);
    const floor=cy+size*.416;
    this.rect(cx-size*.36,floor,size*.72,3,this.alpha(tone,.8),1);
    this.rect(cx-size*.43,floor+4,size*.86,5,'#1c3040',1);
    this.rect(cx-size*.5,floor+10,size,6,'#152838',1);
    this.rect(cx-size*.56,floor+17,size*1.12,1,this.alpha(tone,.5),0);
    trophy(this,id,cx,cy,size,earned);
  };
  P.cupFormatGlyph=function(id,x,y,size,color){
    const g=this.g,s=size/24;g.save();g.translate(x,y);g.scale(s,s);
    g.strokeStyle=color;g.fillStyle=color;g.lineCap='round';g.lineJoin='round';g.lineWidth=1.5;
    const bar=(bx,by,bw,bh)=>{g.beginPath();g.rect(bx,by,bw,bh);g.fill();};
    const link=(x1,y1,x2,y2)=>{g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y1);g.lineTo(x2,y2);g.stroke();};
    if(id==='trial'){
      g.beginPath();g.moveTo(-10,0);g.lineTo(-2,-7);g.lineTo(8,0);g.lineTo(-2,7);g.closePath();g.stroke();
      for(const [xx,yy] of [[-10,0],[-2,-7],[-2,7],[8,0]]){g.beginPath();g.arc(xx,yy,2.4,0,TAU);g.fill();}
    }else if(id==='groups'){
      for(const side of [-1,1]){this.YY.rr(g,side*6.5-4.5,-9,9,11,2);g.stroke();for(const [dx,dy] of [[-2,-5.5],[2,-5.5],[-2,-1.5],[2,-1.5]]){g.beginPath();g.arc(side*6.5+dx,dy,1.15,0,TAU);g.fill();}}
      link(-6.5,2.5,0,8);link(6.5,2.5,0,8);bar(-3.5,7,7,3);
    }else{
      const levels=id==='sixteen'?4:3,rows=2**(levels-1),colX=[-11,-3.5,3.5,10].slice(0,levels),bw=4.6,bh=Math.min(3.4,17/rows);
      for(let d=0;d<levels;d++){
        const n=rows>>d,step=18/n;
        for(let i=0;i<n;i++){const cy=-9+step*(i+.5);bar(colX[d],cy-bh/2,bw,bh);if(d<levels-1)link(colX[d]+bw,cy,colX[d+1]-1.5,-9+(18/(n>>1))*(Math.floor(i/2)+.5));}
      }
    }
    g.restore();
  };
  P.cupCrownEmblem=function(cx,cy,size,color=T.goldHi){
    const g=this.g,s=size/28;
    g.save();g.translate(cx,cy);g.scale(s,s);
    g.fillStyle=this.alpha(color,.16);
    g.beginPath();g.arc(0,0,13,0,TAU);g.fill();
    g.strokeStyle=this.alpha(color,.45);g.lineWidth=1.1;g.stroke();
    // 三羽羽冠：居中主羽 + 两侧展羽 + 底部球托金带
    g.fillStyle=this.grad(0,-11,0,9,[[0,'#fff8e1'],[.48,color],[1,T.goldLo]]);
    g.beginPath();
    g.moveTo(-9,4);g.lineTo(-10.5,-5.5);g.lineTo(-4.5,-1);g.lineTo(0,-10.5);
    g.lineTo(4.5,-1);g.lineTo(10.5,-5.5);g.lineTo(9,4);g.closePath();g.fill();
    g.fillStyle=this.alpha('#fff8ec',.72);
    g.beginPath();g.moveTo(0,-9.2);g.lineTo(2,-1);g.lineTo(0,2.5);g.lineTo(-2,-1);g.closePath();g.fill();
    this.rect(-8.5,5.5,17,2.6,color,1.3);
    g.restore();
  };
  P.cupActProgress=function(x,y,w,done,active){
    const g=this.g,still=!!this.P.web?.reducedMotion?.();
    const tones=['#9ee4b8','#86dcff','#ffcf76'];
    const gap=w/9,r=Math.min(3.8,gap*.28),bossR=r+1.8;
    const cxOf=i=>x+gap*(i+.5);
    // 分幕底轨
    for(let a=0;a<3;a++){
      const x0=cxOf(a*3),x1=cxOf(a*3+2);
      this.rect(x0,y-.9,x1-x0,1.8,this.alpha(tones[a],.22),1);
      if(a<2){
        const bx0=x1+bossR+2,bx1=cxOf((a+1)*3)-r-2;
        if(bx1>bx0)this.rect(bx0,y-.6,bx1-bx0,1.2,'rgba(154,205,240,.14)',1);
      }
    }
    if(done>0){
      const x0=cxOf(0),x1=cxOf(Math.min(done,8));
      this.rect(x0,y-1,Math.max(0,x1-x0),2,this.grad(x0,0,x1,0,[[0,tones[0]],[.5,tones[1]],[1,T.goldHi]]),1);
    }
    for(let i=0;i<9;i++){
      const cx=cxOf(i),act=Math.floor(i/3),col=tones[act],boss=i%3===2;
      const cleared=i<done,cur=i===active;
      if(cur){
        const p=still?.5:.5+.5*Math.sin(this.now*3.4);
        this.circle(cx,y,(boss?bossR:r)+3.2+p*1.8,this.alpha(col,.18+p*.16));
      }
      if(boss){
        g.save();g.translate(cx,y);g.rotate(Math.PI/4);
        const s=bossR*.86;
        if(cleared)this.rect(-s,-s,s*2,s*2,T.gold,1.2,T.goldHi,1.1);
        else if(cur)this.rect(-s,-s,s*2,s*2,'#1b2f47',1.2,col,1.7);
        else this.rect(-s,-s,s*2,s*2,'#111f31',1.2,this.alpha(col,.45),1.1);
        g.restore();
      }else{
        if(cleared)this.circle(cx,y,r,col,this.alpha('#fff8ec',.75),.9);
        else if(cur)this.circle(cx,y,r+0.5,'#1b2f47',col,1.7);
        else this.circle(cx,y,r,'#111f31','rgba(154,205,240,.30)',1);
      }
    }
  };
  P.cupProgress=function(x,y,w,total,done,active,color=T.gold){
    if(total===9){this.cupActProgress(x,y,w,done,active);return;}
    const gap=w/total,r=Math.min(4.4,gap*.34);
    this.rect(x+gap*.5,y-.8,Math.max(0,w-gap),1.6,'rgba(154,205,240,.18)',1);
    if(done>0){const span=gap*Math.min(done,Math.max(0,total-1));this.rect(x+gap*.5,y-.8,span,1.6,this.grad(x,0,x+span,0,[[0,this.alpha(color,.35)],[1,color]]),1);}
    for(let i=0;i<total;i++){
      const cx=x+gap*(i+.5);
      if(i<done)this.circle(cx,y,r,color,this.alpha(T.goldHi,.9),1);
      else if(i===active){const p=.5+.5*Math.sin(this.now*3.2);this.circle(cx,y,r+2.4+p*1.8,this.alpha(color,.18+p*.14));this.circle(cx,y,r,'#1b2f47',color,1.6);}
      else this.circle(cx,y,r,'#111f31','rgba(154,205,240,.3)',1.1);
    }
  };
  P.cupVersus=function(x,y,w,label,mine,theirs,opt={}){
    const color=opt.color||T.gold,total=Math.max(1,mine+theirs),size=opt.size||11.5,mineW=w*mine/total,tail=' / '+theirs,tailW=this.measure(tail,size,650),by=y+(opt.gap||11);
    this.text(label,x,y,size,T.dim,650,'left',w*.5);
    this.text(String(mine),x+w-tailW,y,size+1.5,mine>theirs?T.goldHi:T.text,850,'right');
    this.text(tail,x+w,y,size,T.dim,650,'right');
    this.rect(x,by,w,3.4,'rgba(154,205,240,.16)',1.7);
    if(mineW>0)this.rect(x,by,mineW,3.4,this.grad(x,0,x+mineW,0,[[0,this.alpha(color,.45)],[1,color]]),1.7);
  };
  P.cupFormatTile=function(id,name,x,y,w,h,selected,pressed,badge,sub){
    const g=this.g,accent=selected?T.gold:T.cyan,still=!!this.P.web?.reducedMotion?.();
    this.rect(x,y,w,h,selected?'rgba(255,207,118,.13)':pressed?'rgba(134,220,255,.10)':'rgba(10,21,35,.68)',8,selected?this.alpha(T.goldHi,.88):'rgba(154,205,240,.18)',selected?1.6:1);
    if(selected){
      this.rect(x+2,y+1,w-4,2.4,this.grad(x,0,x+w,0,[[0,T.goldHi],[1,this.alpha(T.gold,.15)]]),1);
      const gl=g.createRadialGradient(x+w*.28,y+h*.34,0,x+w*.28,y+h*.34,Math.max(w,h)*.72);gl.addColorStop(0,this.alpha(T.gold,.20));gl.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gl;g.fillRect(x+1,y+1,w-2,h-2);
      if(!still)this.inkSheen(x,y,w,h,{radius:8,period:4.8,alpha:.14,width:Math.min(64,w*.45)});
    }
    const gx=x+26,gy=y+Math.min(28,h*.32);
    this.circle(gx,gy,15.5,this.alpha(accent,selected?.20:.09),this.alpha(accent,selected?.62:.26),1.1);
    if(id==='trial')this.cupCrownEmblem(gx,gy,22,selected?T.goldHi:T.gold);
    else this.cupFormatGlyph(id,gx,gy,19,selected?T.goldHi:this.alpha(T.cyan,.85));
    if(badge){const bw=this.measure(badge,9.5,800)+10;this.rect(x+w-bw-8,y+8,bw,16,this.alpha(T.gold,selected?.28:.15),4,this.alpha(T.gold,.65),.85);this.text(badge,x+w-bw/2-8,y+16.4,9.5,T.goldHi,800,'center');}
    else if(selected){this.circle(x+w-15,y+15,6.8,T.goldHi);this.icon('check',x+w-15,y+15.3,8.5,'#3a2a10');}
    const nameY=sub?y+h-31:y+h-20;
    this.text(name,x+12,nameY,Math.min(16,w*.125),selected?T.goldHi:T.text,850,'left',w-24);
    if(sub)this.text(sub,x+12,y+h-13,Math.min(10.5,w*.082),selected?this.alpha(T.goldHi,.82):T.dim,650,'left',w-24);
  };
  const clamp01=v=>v<0?0:v>1?1:v,easeOut=t=>{const u=1-clamp01(t);return 1-u*u*u;};
  P.cupRays=function(cx,cy,r,alpha,rot=0,color=T.goldHi){
    if(alpha<=0)return;const g=this.g;g.save();g.translate(cx,cy);g.rotate(rot);g.globalAlpha*=alpha;
    for(let i=0;i<12;i++){g.rotate(TAU/12);g.fillStyle=this.grad(0,0,r,0,[[0,this.alpha(color,.55)],[1,this.alpha(color,0)]]);g.beginPath();g.moveTo(0,0);g.lineTo(r,-r*.09);g.lineTo(r,r*.09);g.closePath();g.fill();}
    g.restore();
  };
  P.cupConfetti=function(x,y,w,h,life,count=34){
    if(life<=0||life>3.4)return;const g=this.g,fade=clamp01((3.4-life)/.8);g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
    for(let i=0;i<count;i++){
      const rnd=((i*9301+49297)%233280)/233280,t=life-rnd*.7;if(t<=0)continue;
      const py=y-12+t*(h*.46+rnd*40);if(py>y+h+10)continue;
      g.save();g.globalAlpha=fade*(.55+rnd*.45);g.translate(x+((i*73+13)%101)/101*w+Math.sin(t*2.4+i)*9,py);g.rotate(i*1.7+t*(2+rnd*3));
      this.rect(-1.5,-3.5,3,7,[T.gold,T.cyan,'#fff8ec',T.goldHi][i%4],0);g.restore();
    }
    g.restore();
  };
  P.cupCrownShow=function(x,y,w,h,id,t){
    const g=this.g,cx=x+w*.75,cy=y+h*.52,size=Math.min(h*.72,w*.41),rise=easeOut((t-.16)/.85),fl=clamp01(1-t/.42);
    g.save();this.bladePath(x,y,w,h,5,0);g.clip();
    this.cupRays(cx,cy,Math.max(w,h)*.78,.34*easeOut((t-.12)/.7),t*.22);
    this.cupAward(id,cx,cy+(1-rise)*34,size*(.72+rise*.28),true);this.cupConfetti(x,y,w,h,t-.45);
    if(fl>0){g.fillStyle=this.alpha('#fff8ec',fl*.5);g.fillRect(x,y,w,h);}g.restore();
  };
  P.cupEliminatedShow=function(x,y,w,h,t,label){
    const g=this.g,close=t<.26?easeOut(t/.26):t<.5?1:1-easeOut((t-.5)/.4),stampT=t-.34,fall=(t-.5)/2.4;
    g.save();this.bladePath(x,y,w,h,5,0);g.clip();
    g.fillStyle=`rgba(8,14,24,${.38*easeOut(t/.6)})`;g.fillRect(x,y,w,h);
    if(close>0){const bar=h*.34*close;g.fillStyle='rgba(4,9,16,.94)';g.fillRect(x,y,w,bar);g.fillRect(x,y+h-bar,w,bar);g.fillStyle=this.alpha(T.gold,.5*close);g.fillRect(x,y+bar-1,w,1);g.fillRect(x,y+h-bar,w,1);}
    if(stampT>0){
      const k=easeOut(stampT/.28),sc=2.1-k*1.1,sh=stampT<.5?Math.sin(stampT*46)*(1-stampT/.5)*2.4:0,sw=Math.min(w*.44,128),sH=44;
      g.save();g.translate(x+w*.70+sh,y+h*.24);g.rotate(-.09);g.scale(sc,sc);g.globalAlpha=clamp01(stampT/.16);
      this.rect(-sw/2,-sH/2,sw,sH,'rgba(10,18,30,.82)',7,this.alpha(T.cyan,.75),1.8);this.rect(-sw/2+4,-sH/2+4,sw-8,sH-8,null,5,this.alpha(T.cyan,.32),1);
      this.text(label,0,.5,22,T.cyan,900,'center',sw-16);g.restore();
    }
    if(fall>0&&fall<1){g.save();g.globalAlpha=clamp01(1.15-fall)*.9;this.shuttle(x+w*.3+Math.sin(fall*5.2)*16,y-18+fall*(h+30),40,1);g.restore();}
    g.restore();
  };
  P.cupAdvanceShow=function(x,y,w,h,t){
    const g=this.g,sweep=clamp01(t/.75),ring=clamp01((t-.1)/.7);if(sweep>=1)return;
    g.save();this.bladePath(x,y,w,h,5,0);g.clip();
    const by=y+h-sweep*(h+60);g.fillStyle=this.grad(0,by,0,by+60,[[0,'rgba(255,207,118,0)'],[.6,this.alpha(T.gold,.26)],[1,'rgba(255,207,118,0)']]);g.fillRect(x,by,w,60);
    if(ring>0&&ring<1){g.strokeStyle=this.alpha(T.goldHi,(1-ring)*.6);g.lineWidth=2;g.beginPath();g.ellipse(x+w*.5,y+h*.86,w*(.2+ring*.34),8+ring*12,0,0,TAU);g.stroke();}
    g.restore();
  };

  P.cupSpark=function(x,y,s,color=T.goldHi,alpha=1){
    if(alpha<=.01||s<=.3)return;const g=this.g;g.save();g.globalAlpha*=alpha;g.fillStyle=color;g.translate(x,y);
    g.beginPath();g.moveTo(0,-s);g.lineTo(s*.28,-s*.28);g.lineTo(s,0);g.lineTo(s*.28,s*.28);g.lineTo(0,s);g.lineTo(-s*.28,s*.28);g.lineTo(-s,0);g.lineTo(-s*.28,-s*.28);g.closePath();g.fill();g.restore();
  };
  P.cupVaultBackdrop=function(x,y,w,h,openT=9){
    const g=this.g,cx=x+w*.5,still=this.P.web?.reducedMotion?.(),open=still?1:easeOut(clamp01(openT/.58)),pulse=still?.5:.5+.5*Math.sin(this.now*2.1);
    g.save();this.YY.rr(g,x,y,w,h,10);g.clip();
    g.fillStyle=this.grad(x,y,x,y+h,[[0,'#1e1912'],[.45,'#151822'],[1,'#0b121c']]);g.fillRect(x,y,w,h);
    const spotR=Math.max(w*.52,h*.85),halo=g.createRadialGradient(cx,y+h*.28,6,cx,y+h*.45,spotR);
    halo.addColorStop(0,this.alpha(T.goldHi,(.20+pulse*.06)*open));halo.addColorStop(.45,this.alpha(T.gold,.09*open));halo.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=halo;g.fillRect(x,y,w,h);
    this.cupRays(cx,y+h*.34,spotR*.95,(.18+pulse*.05)*open,still?0:this.now*.12,T.goldHi);
    const archW=Math.min(w*.44,340),ax=cx-archW/2,ay=y+h-h*.88+10;
    for(const [ins,al,lw] of [[0,.26,1.6],[12,.14,1]]){
      g.strokeStyle=this.alpha(ins?T.goldHi:T.gold,al*open);g.lineWidth=lw;g.beginPath();
      g.moveTo(ax+ins,y+h);g.lineTo(ax+ins,ay+archW*.42);g.arc(cx,ay+archW*.42,archW/2-ins,Math.PI,0,false);g.lineTo(ax+archW-ins,y+h);g.stroke();
    }
    if(!still)for(let i=0;i<16;i++){
      const seed=((i*7919+104729)%1000)/1000,u=(this.now*(.12+seed*.14)+seed)%1;
      this.cupSpark(x+((i*61+17)%97)/97*w+Math.sin(this.now*1.4+i)*7,y+h-u*(h+16),2.2+seed*2.6,i%3===0?'#fff9e6':T.goldHi,Math.sin(u*Math.PI)*(.35+seed*.35)*open);
    }
    if(!still&&open<.99){
      const dW=w*.5*(1-open),fl=clamp01(1-openT/.38);
      g.fillStyle='rgba(10,14,22,.82)';g.fillRect(x,y,dW,h);g.fillRect(x+w-dW,y,dW,h);
      g.fillStyle=this.alpha(T.goldHi,(1-open)*.85);g.fillRect(x+dW-2,y,2,h);g.fillRect(x+w-dW,y,2,h);
      if(fl>0){const sm=g.createLinearGradient(cx-80,0,cx+80,0);sm.addColorStop(0,'rgba(255,235,179,0)');sm.addColorStop(.5,this.alpha('#fff7da',fl*.45));sm.addColorStop(1,'rgba(255,235,179,0)');g.fillStyle=sm;g.fillRect(cx-80,y,160,h);}
    }
    g.restore();this.inkTicks(x+6,y+6,w-12,h-12,this.alpha(T.gold,.38),8,4);
  };
  P.cupVaultGate=function(cx,cy,r,gate,revealAge){
    const g=this.g,waiting=revealAge<0,open=!waiting&&gate.open,still=!!this.P.web?.reducedMotion?.();
    const tone=open?T.goldHi:waiting?T.gold:T.cyan;
    const flare=open&&!still?1-clamp01(revealAge/.62):0;
    if(open){
      const pulse=still?.5:.5+.5*Math.sin(this.now*3.2);
      const glow=g.createRadialGradient(cx,cy,0,cx,cy,r*1.9);
      glow.addColorStop(0,this.alpha(T.gold,.26+pulse*.08+.36*flare));
      glow.addColorStop(1,'rgba(0,0,0,0)');
      this.circle(cx,cy,r*1.9,glow);
      if(!still)this.cupRays(cx,cy,r*1.75,.22+.26*flare,this.now*.35,T.goldHi);
    }
    this.circle(cx,cy,r,'rgba(11,24,38,.82)',this.alpha(tone,.30),1.8);
    if(gate.chance>0){
      g.save();
      g.strokeStyle=tone;g.lineWidth=2.8;g.lineCap='round';g.beginPath();
      g.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+TAU*gate.chance/100);g.stroke();
      g.restore();
    }
    if(waiting&&!still){
      const a0=this.now*5.2;
      g.save();g.strokeStyle=this.alpha(T.goldHi,.82);g.lineWidth=2;g.lineCap='round';
      g.beginPath();g.arc(cx,cy,r+3.5,a0,a0+1.1);g.stroke();g.restore();
    }
    this.icon(waiting?'clock':open?'check':'lock',cx,cy,r*.92,tone);
    if(flare>0){
      this.cupSpark(cx+r*.9,cy-r*.78,5.5*flare+2,'#fff8ec',flare);
      this.cupSpark(cx-r*.88,cy+r*.62,4*flare+1.5,T.goldHi,flare*.85);
    }
  };
  P.cupPulseFx=function(fx){
    if(!fx)return false;
    const still=!!this.P.web?.reducedMotion?.(),age=still?9:this.now-fx.at,dur=.48;
    if(age>=dur)return false;
    const g=this.g,u=easeOut(age/dur),fade=1-u,col=fx.color||T.goldHi;
    g.save();
    g.strokeStyle=this.alpha(col,fade*.75);g.lineWidth=2.2-u*1.4;
    g.beginPath();g.arc(fx.x,fx.y,(fx.r||18)+u*26,0,TAU);g.stroke();
    for(let i=0;i<6;i++){
      const a=i*TAU/6+.4,d=(fx.r||14)+u*30;
      this.cupSpark(fx.x+Math.cos(a)*d,fx.y+Math.sin(a)*d,4.2*fade,i%2?col:'#fff8ec',fade);
    }
    g.restore();
    return true;
  };
  P.cupCardFlyFx=function(fx){
    if(!fx)return false;const age=this.P.web?.reducedMotion?.()?9:this.now-fx.at,dur=.44;if(age>=dur)return false;
    const g=this.g,u=easeOut(age/dur),mx=(fx.x0+fx.x1)*.5,my=Math.min(fx.y0,fx.y1)-42,inv=1-u,col=fx.color||T.goldHi;
    const px=inv*inv*fx.x0+2*inv*u*mx+u*u*fx.x1,py=inv*inv*fx.y0+2*inv*u*my+u*u*fx.y1;
    g.save();
    for(let i=1;i<=5;i++){const tu=clamp01(u-i*.065),ti=1-tu;this.cupSpark(ti*ti*fx.x0+2*ti*tu*mx+tu*tu*fx.x1,ti*ti*fx.y0+2*ti*tu*my+tu*tu*fx.y1,(5.5-i*.8)*(1-u*.4),col,(1-i/6)*(1-u*.3));}
    g.translate(px,py);g.rotate(u*.35);g.scale(1-u*.72,1-u*.72);g.globalAlpha=1-u*.35;
    this.rect(-24,-34,48,68,this.alpha(col,.32),6,col,1.8);this.icon(fx.icon||'spark',0,0,22,'#fff8ec');g.restore();
    if(u>.62){const k=(u-.62)/.38;g.save();g.strokeStyle=this.alpha(col,(1-k)*.78);g.lineWidth=2-k*1.2;g.beginPath();g.arc(fx.x1,fx.y1,10+k*28,0,TAU);g.stroke();g.restore();}
    return true;
  };
};
module.exports.T = T;
module.exports.styles = styles;
