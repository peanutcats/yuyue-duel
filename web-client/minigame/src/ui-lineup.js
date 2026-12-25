'use strict';

// One preparation layout for a local player, an AI opponent or a network seat.
module.exports = function install(UI, C) {
  const P = UI.prototype;
  P.lineupCard = function (x,y,w,h,o) {
    const Y=this.YY,g=this.g,color=o.color,inner=10;
    this.kineticBlade(x,y,w,h,{slantL:4,slantR:0,accent:color,accentWidth:2.5,
      top:this.pageStyle().field,mid:this.pageStyle().panel,bot:this.pageStyle().deep,rimAlpha:.48,glowAlpha:.12});
    const headerH=o.identity?36:29,bodyY=y+headerH,gearH=40;
    const bottom=y+h-inner,gearY=bottom-gearH,bodyBottom=o.onLoadout?gearY-5:bottom;
    g.save();this.bladePath(x,y,w,h,4,0);g.clip();
    g.strokeStyle=this.alpha(color,.07);g.lineWidth=1;
    for(let i=0;i<3;i++){
      const px=x+w*(.14+i*.15);
      g.beginPath();g.moveTo(px,bodyY);g.lineTo(px-h*.22,bodyBottom);g.stroke();
    }
    g.restore();
    const band=this.mixHex('#35536e',color,.10);
    const artId=this.skinArtId(o.char,o.identity);
    this.rect(x+5,y+2,w-8,headerH-3,this.grad(x,y,x+w,y,[[0,band],[.50,this.pageStyle().panel],[1,this.pageStyle().deep]]),3);
    if(o.identity){
      const identity=o.identity;
      this.playerAvatar(identity,o.char,x+22,y+19,11,C.green,2,artId);
      this.text(identity.nickname||o.label,x+41,y+13,12,C.text,800,'left',w-154);
      const caption=identity.id?o.label+' · '+identity.id:identity.nickname!==o.label?o.label:'';
      if(caption)this.text(caption,x+41,y+27,10,C.sub,650,'left',w-150);
      this.text(o.status,x+w-12,y+21,20,o.statusColor,800,'right',110);
    }else this.text(o.label,x+15,y+16,12,C.text,800,'left',w-28);
    this.rect(x+inner,bodyY,w-2*inner,1,C.hair);

    const heroX=x+inner,heroY=bodyY+(o.identity?3:5),bh=bodyBottom-heroY,heroW=Math.floor((w-2*inner)*.41);
    const button=(id,bx,by,bw,bh,fn,disabled=false)=>{
      if(fn)this.buttons.push({id,x:bx,y:by,w:bw,h:bh,onClick:fn,disabled});
    };
    if(o.char==='random'){
      const cx=x+w*.5,cy=bodyY+(bottom-bodyY)*.44,r=Math.min(43,(bottom-bodyY)*.23);
      g.save();g.setLineDash([3,6]);this.circle(cx,cy,r+7,null,this.alpha(color,.32));g.restore();
      this.circle(cx,cy,r,'#1a354a',this.alpha(color,.7),1.5);
      this.text('?',cx,cy,r*1.3,color,800,'center');
      this.circle(cx+r*.70,cy+r*.71,9,color);this.icon('retry',cx+r*.70,cy+r*.71,11,C.ink);
      this.text('随机对手',cx,cy+r+24,20,C.text,900,'center');
      button(o.avatarId,x+inner,bodyY,w-2*inner,bottom-bodyY,o.onAvatar);
      return;
    }
    const char=Y.char(o.char),look=Y.lookOf(char.id),faceR=13,nameY=bodyBottom-16;
    const wash=g.createRadialGradient(heroX+heroW*.5,heroY+bh*.54,0,heroX+heroW*.5,heroY+bh*.54,heroW*.66);
    wash.addColorStop(0,this.alpha(color,.14));wash.addColorStop(1,this.alpha(color,0));
    this.rect(heroX,heroY,heroW,bh,wash,6);
    const artH=bh-31,zoom=Math.min(artH*1.95,bh+111);
    const meta=Y.CharacterSprites.info(artId);
    const [iw,ih]=Y.PortraitMotion.frameSize(meta.portrait,artId),artW=Math.max(heroW-4,zoom*iw/ih);
    const faceShift=meta.expression?((meta.expression[0]+meta.expression[2]/2)-meta.portrait[0]/2)*(zoom/ih):0;
    const maxShift=Math.max(0,(artW-heroW)/2);
    const drawX=heroX+(heroW-artW)/2-Math.max(-maxShift,Math.min(maxShift,faceShift));
    g.save();Y.rr(g,heroX,heroY,heroW,artH,5);g.clip();
    this.homeFigure(char.id,drawX,heroY+1,artW,zoom,artId);
    this.rect(heroX,heroY+artH-14,heroW,14,this.grad(0,heroY+artH-14,0,heroY+artH,[[0,'rgba(20,40,58,0)'],[1,'#172c40']]),0);
    g.restore();
    this.roundPortrait(char.id,heroX+faceR+3,nameY,faceR,color,1.5,artId);
    if(o.onAvatar&&!o.disabled){
      this.circle(heroX+faceR+13,nameY+8,6.5,color);this.icon('retry',heroX+faceR+13,nameY+8,8,C.ink);
    }
    this.text(look.name,heroX+36,nameY,17,C.text,900,'left',heroW-38);
    button(o.avatarId,heroX,heroY,heroW,bh,o.onAvatar,o.disabled);

    const sx=heroX+heroW+8,sw=x+w-inner-sx,mode=o.mode||this.app.settings.courtMode;
    if(o.skills){
      const passive=Y.SKILLS[char.passive],resetW=o.onReset?30:0;
      this.text('被动',sx+2,heroY+11,10,C.dim,700);
      this.text(passive.name,sx+29,heroY+11,12,C.sub,700,'left',sw-50-resetW);
      this.icon('info',sx+sw-10-resetW,heroY+11,12,C.dim);
      button(o.passiveId,sx,heroY-3,sw-resetW,28,()=>{this.openSkillInfo(char.passive,mode);this.info.gallery=true;});
      if(o.onReset)this.button('opp-kit-random','',sx+sw-30,heroY-3,30,28,o.onReset,{icon:'retry',iconSize:13,radius:5});
      const sy=heroY+25,space=bodyBottom-sy;
      if(o.kit){
        const rowH=(space-5)/2;
        o.kit.forEach((id,i)=>{
          const skill=Y.SKILLS[id],by=sy+i*(rowH+5),bid=o.skillId+(i?'-1':'');
          const cy=by+rowH/2,iconSize=Math.min(38,sw*.23,rowH-6);
          if(!skill){
            const text=o.onSkill&&!o.disabled&&!o.readOnly?'装配技能':'空槽';
            this.rect(sx,by,sw,rowH,'#132638',6,this.alpha(color,.28));
            this.text('＋',sx+18,cy,21,C.cyan,650,'center');this.text(text,sx+37,cy,12,C.sub,650);
            button(bid,sx,by,sw,rowH,()=>o.onSkill(i),o.disabled);
            return;
          }
          this.rect(sx,by,sw,rowH,this.isPressed(bid)?'#2c4659':'#132638',6,this.alpha(skill.color,.34));
          this.skillIconTile(id,sx+5+iconSize/2,cy,iconSize);
          const tx=sx+iconSize+11;
          this.text(skill.name,tx,cy-7,13,C.text,800,'left',sx+sw-tx-5);
          this.text(skill.cost+' 能量',tx,cy+9,10.5,skill.color,650,'left',sx+sw-tx-6);
          button(bid,sx,by,sw,rowH,()=>o.onSkill(i),o.disabled);
        });
      }else{
        this.rect(sx,sy,sw,space,'#132638',6,C.line);
        this.icon('spark',sx+sw/2,sy+space*.36,22,color);
        this.text('随机携带两招',sx+sw/2,sy+space*.67,13,C.sub,700,'center');
        this.icon('next',sx+sw-12,sy+space*.5,10,C.dim);
        button(o.skillId,sx,sy,sw,space,()=>o.onSkill(0),o.disabled);
      }
    }else{
      this.icon('racket',sx+sw/2,heroY+bh*.38,24,C.dim);
      this.text('角色技能已关闭',sx+sw/2,heroY+bh*.62,12,C.sub,600,'center',sw);
    }
    if(o.onLoadout){
      const bx=x+inner,bw=w-inner*2,cy=gearY+gearH/2;
      this.rect(bx,gearY,bw,gearH,this.grad(bx,0,bx+bw,0,[[0,'#29465e'],[.54,'#20394e'],[1,'#162a3d']]),6,this.alpha(color,.38));
      this.icon('racket',bx+21,cy,17,color);
      this.text(o.readOnly?'查看对手搭配':'出战搭配',bx+39,cy,14,C.text,800);
      this.icon('next',bx+bw-18,cy,12,color);
      button(o.gearId,bx,gearY,bw,gearH,o.onLoadout,o.disabled);
    }
  };
};
