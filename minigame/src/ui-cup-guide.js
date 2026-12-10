'use strict';
const KEY='yuyue.cupTour.v1',FLOW=['① 察机制','② 抉路线','③ 选卡流派','④ 零封金门'];
const STEPS=[
  {ids:['cup-rookie','cup-open','cup-masters'],title:'① 选择杯赛级别',body:'新秀、公开、大师三档难度递增。建议从新秀杯起步，夺冠赢取专属珐琅奖杯。'},
  {ids:['cup-format-trial','cup-format-eight','cup-format-sixteen','cup-format-groups'],title:'② 挑选赛制',body:'推荐「羽冠试炼」：三幕九关肉鸽挑战，胜后选卡凑流派共鸣；另有八强、十六强与小组赛。'},
  {ids:['cup-hero','cup-starter'],title:'③ 选球员与首发技',body:'左侧更换球员，右侧选定首发主动与流派偏好；完成试炼目标可逐步解锁全员。'},
  {ids:['cup-medal'],title:'④ 勇者勋章',body:'极限纯净挑战：禁用装备、天赋与首发技，夺冠记入专属勇者通关荣耀。'},
  {ids:['rank-cup','cup-codex','cup-cabinet'],title:'⑤ 秘典 · 奖杯 · 排行',body:'每场试炼都会获得羽印，用于「秘典」升级永久天赋与收集卡牌图鉴。'},
  {ids:['cup-draw'],title:'⑥ 试炼核心节奏',flow:true,body:'赛前挑战术摘星，可用星数换开局能量或补开金门；零封对手必开藏宝室！'},
  {ids:['cup-draw'],title:'⑦ 准备开赛！',body:'点击「报名抽签」开启首届锦标赛，后续可随时点「玩法指引」回看。'},
];
const unionBox=l=>{const x=Math.min(...l.map(b=>b.x))-4,y=Math.min(...l.map(b=>b.y))-4;return {x,y,w:Math.max(...l.map(b=>b.x+b.w))-x+4,h:Math.max(...l.map(b=>b.y+b.h))-y+4};};
module.exports=function install(UI,C,PAD){
  const P=UI.prototype;
  P.ensureCupTour=function(){if(this.cupTour||this.P.read(KEY,false)||this.YY.Profile.d.tournament.run)return;this.cupTour={step:0,at:this.now,auto:true};this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.5);};
  P.openCupTour=function(step=0){this.cupTour={step:Math.max(0,Math.min(STEPS.length-1,step)),at:this.now,auto:false};this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.5);if(this.app.settings.sound!==false)this.YY.Audio.play('click',.75);this.app.requestDraw();};
  P.closeCupTour=function(mark=true){if(mark)this.P.write(KEY,true);this.cupTour=null;this.app.requestDraw();};
  P.drawCupTour=function(){
    const t=this.cupTour;if(!t||this.YY.Profile.d.tournament.run)return;
    const step=STEPS[t.step];if(!step){this.closeCupTour(true);return;}
    const targets=this.buttons.filter(b=>step.ids.includes(b.id)&&b.h>0);if(!targets.length)return;
    for(const b of this.buttons){if(b.id==='cup-guide'||b.id.startsWith('cup-tour-'))continue;const o=b.onClick;b.onClick=()=>{if(this.cupTour){this.P.write(KEY,true);this.cupTour=null;}o();};}
    const g=this.g,box=unionBox(targets),still=this.P.web?.reducedMotion?.(),pulse=still?.5:.5+.5*Math.sin(this.now*3.8),enter=still?1:this.easeOut(Math.min(1,(this.now-(t.at||0))/.22));
    const L=-this.originX/this.scale,Tp=-this.originY/this.scale,R=L+this.v.W/this.scale,B=Tp+this.v.H/this.scale;
    g.save();g.fillStyle=`rgba(4,10,20,${.54*enter})`;
    g.fillRect(L,Tp,R-L,Math.max(0,box.y-Tp));g.fillRect(L,box.y+box.h,R-L,Math.max(0,B-box.y-box.h));
    g.fillRect(L,box.y,Math.max(0,box.x-L),box.h);g.fillRect(box.x+box.w,box.y,Math.max(0,R-box.x-box.w),box.h);g.restore();
    this.guideBrackets(box,pulse);
    const top=Math.max(55,this.capB+5),foot=this.H-53,w=Math.min(1060,this.W-2*PAD),h=Math.min(376,foot-top-11),x0=(this.W-w)/2,y0=top+(foot-top-11-h)/2;
    const leftW=Math.round((w-14)*.53),by=y0+47,bh=h-47,cw=Math.min(leftW-12,344),ch=Math.min(bh-10,step.flow?196:164);
    const cx=x0+Math.round((leftW-cw)/2),cy=by+Math.round((bh-ch)/2);
    const tx=box.x+box.w/2,ty=box.y+box.h/2,sx=Math.max(cx+18,Math.min(cx+cw-18,tx)),sy=Math.max(cy+14,Math.min(cy+ch-14,ty));
    const ang=Math.atan2(ty-sy,tx-sx),tipX=tx-Math.cos(ang)*Math.min(box.w*.45,box.h*.45+10),tipY=ty-Math.sin(ang)*Math.min(box.h*.5+8,28);
    g.save();g.strokeStyle=this.alpha(C.goldHi,.72*enter);g.lineWidth=1.6;g.setLineDash([4,4]);g.beginPath();g.moveTo(sx,sy);g.lineTo(tipX,tipY);g.stroke();g.setLineDash([]);
    g.translate(tipX,tipY);g.rotate(ang);g.beginPath();g.moveTo(6,0);g.lineTo(-5,-5.5);g.lineTo(-5,5.5);g.closePath();g.fillStyle=C.goldHi;g.fill();g.restore();
    g.save();g.globalAlpha*=.4+.6*enter;
    this.rect(cx+2,cy+6,cw,ch,'rgba(2,6,14,.55)',10);
    this.kineticBlade(cx,cy,cw,ch,{slantL:5,accent:C.gold,accentWidth:3,top:'#27435c',bot:'#0e1f32',rimAlpha:.85});
    const px=cx+16,pw=cw-32;
    this.text(step.title,px,cy+23,15.5,C.goldHi,900,'left',pw-52);
    this.text((t.step+1)+' / '+STEPS.length,cx+cw-14,cy+23,11.5,C.cyan,800,'right');
    this.rect(px,cy+37,pw,1,C.line,0);
    let textY=cy+49;
    if(step.flow){
      const fw=(pw-12)/4,fh=24;
      FLOW.forEach((label,i)=>{const bx=px+i*(fw+4),col=[C.cyan,C.orange,C.green,C.goldHi][i];this.rect(bx,textY-2,fw,fh,this.alpha(col,.14),4,this.alpha(col,.52),.9);this.text(label,bx+fw/2,textY+10,9.5,col,800,'center',fw-4);});
      textY+=fh+8;
    }
    this.fitWrap(step.body,px,textY,pw,cy+ch-44-textY,C.sub,{size:12,min:10.5,weight:650,lead:1.38});
    const btnY=cy+ch-36,btnH=28,isFirst=t.step===0,isLast=t.step===STEPS.length-1;
    this.button('cup-tour-skip','跳过',px,btnY,54,btnH,()=>this.closeCupTour(true),{size:11.5,radius:5,flat:true,color:C.dim});
    if(!isFirst)this.button('cup-tour-prev','上一步',cx+cw-156,btnY,64,btnH,()=>{t.step--;t.at=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.4);this.app.requestDraw();},{size:11.5,radius:5});
    this.button('cup-tour-next',isLast?'开始试炼':'下一步',cx+cw-86,btnY,72,btnH,()=>{if(isLast)this.closeCupTour(true);else{t.step++;t.at=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.4);this.app.requestDraw();}},{primary:true,size:11.5,radius:5});
    g.restore();
  };
};
