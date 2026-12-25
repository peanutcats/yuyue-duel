'use strict';
const {skinsFor,status,canClaim}=require('./skin-catalog');
const TAU=Math.PI*2;
const sea='#7be8d9';

module.exports=function install(UI,C){
  const P=UI.prototype;

  P.skinHeroSwitch=function(s){
    const Y=this.YY,n=Y.CHARS.length,index=Y.CHARS.findIndex(c=>c.id===s.hero);
    const cx=Math.min(this.W*.5,this.capL-114),cy=28;
    this.rect(cx-110,cy-19,220,38,'#0c1c2cbf',18,'#94c4df38');
    const change=step=>this.browseSkins(Y.CHARS[(index+step+n)%n].id);
    for(const side of [-1,1]){
      const x=cx+side*90,id=side<0?'skin-prev':'skin-next';
      this.icon(side<0?'back':'next',x,cy,16,this.isPressed(id)?C.gold:C.sub);
      this.rect(cx+side*70,cy-8,1,16,C.line,0);
      this.buttons.push({id,label:side<0?'上个角色':'下个角色',x:x-20,y:cy-20,w:40,h:40,onClick:()=>change(side)});
    }
    const thumb=Y.CharacterSprites.image(s.selected.art,'avatar');
    if(thumb){
      const g=this.g;
      g.save();Y.rr(g,cx-53,cy-14,28,28,7);g.clip();
      g.drawImage(thumb,cx-53,cy-14,28,28);g.restore();
    }
    this.text(Y.charName(s.hero),cx+8,cy+.5,16,C.text,850,'center',60);
    const g=this.g;
    g.beginPath();g.moveTo(cx+42,cy-2);g.lineTo(cx+46,cy+2);g.lineTo(cx+50,cy-2);
    g.strokeStyle=C.gold;g.lineWidth=1.65;g.stroke();
    this.buttons.push({id:'skin-heroes',label:'选择角色',x:cx-69,y:cy-20,w:138,h:40,
      onClick:()=>{s.picking=true;this.scroll['skin-heroes']=0;}});
  };

  // One tap changes only the model being inspected, not the battle lineup.
  P.skinRoster=function(s,x,y,w,h){
    const Y=this.YY,gap=8,cols=Y.CHARS.length>24?7:6,cw=(w-gap*(cols-1))/cols,rh=Math.min(105,(h+gap)/4);
    this.scrollArea('skin-heroes',x,y,w,h,Math.ceil(Y.CHARS.length/cols)*rh-gap,top=>{
      Y.CHARS.forEach(({id},i)=>{
        const bx=x+i%cols*(cw+gap),by=top+Math.floor(i/cols)*rh,ch=rh-gap;
        if(by+ch<=y||by>=y+h)return;
        const on=s.hero===id,key='skin-hero-'+id,ps=Math.min(cw-14,ch-25);
        this.rect(bx,by,cw,ch,on?'#343d44':this.isPressed(key)?'#284462':'#14293e',8,on?C.gold:C.hair,on?1.5:1);
        this.portrait(id,bx+(cw-ps)/2,by+3,ps);
        this.text(Y.charName(id),bx+cw/2,by+ch-11,12.5,on?C.goldHi:C.text,750,'center',cw-10);
        const total=skinsFor(id).length;
        if(total>1){
          this.icon('shirt',bx+cw-26,by+12,12,C.gold);
          this.text(total,bx+cw-10,by+12,11.5,C.gold,750,'center');
        }
        this.buttons.push({id:key,label:Y.charName(id),x:bx,y:by,w:cw,h:ch,onClick:()=>this.browseSkins(id)});
      });
    });
  };

  P.skinStage=function(s,x,y,w,h){
    const g=this.g,Y=this.YY,skin=s.selected,still=this.P.web?.reducedMotion?.();
    const t=still?0:this.now,enter=still?1:this.easeOut((t-s.entered)/.21);
    const color=skin.accent,cx=x+w*.5,cy=y+h*.46,r=Math.min(w*.435,h*.435),base=y+h-12;
    g.save();Y.rr(g,x,y,w,h,10);g.clip();
    const glow=g.createRadialGradient(cx,cy,0,cx,cy,r*1.26);
    glow.addColorStop(0,this.alpha(color,.32));glow.addColorStop(.68,this.alpha(color,.105));glow.addColorStop(1,this.alpha(color,0));
    g.fillStyle=glow;g.fillRect(x,y,w,h);
    const arc=(radius,start,end,paint,line)=>{
      g.beginPath();g.arc(cx,cy,radius,start,end);g.lineWidth=line;g.strokeStyle=paint;g.stroke();
    };
    arc(r*.89,0,TAU,this.alpha(color,.19),1);
    for(let i=0;i<4;i++){
      const start=i*TAU/4+.27+.05*t;
      arc(r,start,start+1.14,this.alpha(i%2?color:C.goldHi,.31),1.4);
      arc(r*.96,start,start+.23,this.alpha(color,.64),1.8);
      const a=start+1.25;
      Y.ForgeArt.glint(g,cx+Math.cos(a)*r,cy+Math.sin(a)*r,3.2,i%2);
    }
    g.beginPath();
    for(let i=0;i<60;i++){
      const a=TAU*i/60+t*.05,dx=Math.cos(a),dy=Math.sin(a),length=i%5?2:5;
      g.moveTo(cx+dx*r*.89,cy+dy*r*.89);g.lineTo(cx+dx*(r*.89-length),cy+dy*(r*.89-length));
    }
    g.strokeStyle=this.alpha(color,.32);g.lineWidth=1;g.stroke();
    for(let i=0;i<13;i++){
      const u=(i*.618+t*.12)%1;
      g.globalAlpha=.52*Math.sin(u*Math.PI);
      Y.ForgeArt.glint(g,cx+r*Math.sin(i*7.62+t*.09),base-u*h*.86,1.3+i%3,!!(i%2));
    }
    g.globalAlpha=1;
    const floor=g.createRadialGradient(cx,base,0,cx,base,r*.83);
    floor.addColorStop(0,this.alpha(color,.32));floor.addColorStop(1,this.alpha(color,0));
    g.save();g.translate(cx,base);g.scale(1,.12);g.translate(-cx,-base);
    this.circle(cx,base,r*.82,floor,this.alpha(color,.54),2);
    this.circle(cx,base,r*.68,'#07132766',this.alpha(color,.58),1.5);
    g.restore();
    g.globalAlpha=.55+.45*enter;
    Y.CharacterSprites.figure(g,skin.art,x+6,y+2+(1-enter)*6,w-12,h-12,t,null,{explicitSkin:true});
    g.restore();
  };

  P.skinRequirement=function(skin,ready,x,y,w,h,buttonX){
    const {icon,source,goal}=skin.requirement,accent=ready?C.gold:skin.accent;
    const cy=y+h/2,tx=x+38,tw=buttonX-tx-8;
    const bg=this.grad(x,y,buttonX,y,[[0,ready?'#393437':'#193c4b'],[1,C.inkPanel]]);
    this.rect(x,y,w,h,bg,10,this.alpha(accent,.32));
    this.icon(ready?'check':icon,x+20,cy,20,accent);
    this.text(source,tx,cy-9,13,accent,700,'left',tw);
    this.text(ready?'条件已达成':goal(this.YY.Profile.d),tx,cy+8.5,14,C.text,800,'left',tw);
  };

  P.skinCards=function(s,x,y,w,h){
    const Y=this.YY,g=this.g,skins=s.skins,index=skins.indexOf(s.selected);
    const perPage=w>=492?3:2,paged=skins.length>perPage;
    const first=paged?Math.floor(index/perPage)*perPage:0;
    const n=Math.min(perPage,skins.length),pad=paged?34:0,gap=9,cw=(w-2*pad-gap*(n-1))/n;
    if(paged){
      for(const side of [-1,1]){
        const bx=x+(side<0?0:w-30);
        this.icon(side<0?'back':'next',bx+15,y+h/2,18,C.text);
        const next=side<0?(first||skins.length)-1:(first+perPage)%skins.length;
        this.buttons.push({id:'skin-page-'+(side<0?'prev':'next'),label:side<0?'上一页':'下一页',x:bx,y,w:30,h,
          onClick:()=>{s.picked=true;this.selectSkin(skins[next]);}});
      }
    }
    skins.slice(first,first+n).forEach((skin,i)=>{
      const key='skin-card-'+skin.id,bx=x+pad+i*(cw+gap),cy=y+h*.5,sel=skin===s.selected;
      const account=status(skin,skins,this.app),accent=skin.accent;
      const artW=Math.min(cw*.45,h*1.4),bg=sel?'#243749':'#142439';
      g.save();Y.rr(g,bx,y,cw,h,9);g.clip();
      const light=this.grad(bx,y,bx+cw,y+h,[[0,this.alpha(accent,sel?.49:.29)],[.61,bg],[1,sel?'#3b3833':'#101e30']]);
      this.rect(bx,y,cw,h,bg,0);this.rect(bx,y,cw,h,light,0);
      g.globalAlpha=sel?.25:.14;
      if(skin.id==='forge')Y.SkillIcons.cog(g,bx+artW*.38,cy,h*.68,-.4);
      else if(skin.id==='prism'&&Y.PrismArt)Y.PrismArt.crest(g,bx+artW*.38,cy,h*.68,-.3);
      else if(skin.id==='tide'&&Y.TideArt)Y.TideArt.crest(g,bx+artW*.38,cy,h*.68,-.25);
      else if(skin.id==='luna'&&Y.LunaArt)Y.LunaArt.crest(g,bx+artW*.38,cy,h*.68,-.25);
      else if(skin.id==='vibe'&&Y.VibeArt)Y.VibeArt.crest(g,bx+artW*.38,cy,h*.68,-.22);
      else if(skin.id==='tempest'&&Y.TempestArt)Y.TempestArt.crest(g,bx+artW*.38,cy,h*.68,-.20);
      else this.circle(bx+artW*.45,cy,h*.6,null,accent,4);
      g.globalAlpha=sel?1:.86;
      const img=Y.CharacterSprites.image(skin.art,'portrait');
      if(img){
        const [iw,ih]=Y.CharacterSprites.info(skin.art).portrait;
        const scale=h/(ih*(skin.id==='forge'||skin.id==='prism'||skin.id==='tide'||skin.id==='luna'||skin.id==='vibe'||skin.id==='tempest'?.295:.267));
        const dx=bx+artW*.46-iw*scale*(skin.id==='forge'?.575:skin.id==='tide'?.52:skin.id==='prism'?.50:skin.id==='luna'?.50:skin.id==='vibe'?.50:skin.id==='tempest'?.49:.5);
        g.save();g.beginPath();g.rect(bx,y,artW,h);g.clip();
        g.drawImage(img,dx,y+2,iw*scale,ih*scale);g.restore();
      }
      g.globalAlpha=1;
      this.rect(bx+artW*.63,y,artW*.38,h,this.grad(bx+artW*.63,0,bx+artW,0,[[0,this.alpha(bg,0)],[1,bg]]),0);
      this.rect(bx+artW,y,cw-artW,h,this.grad(bx+artW,0,bx+cw,0,[[0,bg],[1,sel?'#393937':'#142338']]),0);
      const left=bx+artW+2;
      this.text(skin.name,left,cy,Math.min(17,(cw-artW-9)/4.3),sel?C.goldHi:C.text,850,'left',cw-artW-6);
      if(account==='worn'||account==='locked'){
        const locked=account==='locked',ready=locked&&canClaim(skin,this.app,s.award);
        const color=locked?ready?C.gold:C.dim:sea;
        this.circle(bx+cw-13,y+13,9,'#0a1b29ec',this.alpha(color,.55));
        this.icon(locked?ready?'trophy':'lock':'check',bx+cw-13,y+13,11,color);
      }
      g.restore();
      this.rect(bx,y,cw,h,this.isPressed(key)?'#ffffff12':null,9,sel?C.gold:C.line,sel?1.8:1);
      if(sel&&n>1){
        const mid=bx+cw/2;
        g.beginPath();g.moveTo(mid-5,y+h);g.lineTo(mid,y+h+5);g.lineTo(mid+5,y+h);g.fillStyle=C.gold;g.fill();
      }
      this.buttons.push({id:key,label:skin.name,x:bx,y,w:cw,h,onClick:()=>{
        s.picked=true;
        if(s.selected!==skin)this.selectSkin(skin);
      }});
    });
  };

  P.skinSkillPreview=function(s,x,y,w,h){
    const g=this.g,Y=this.YY,c=Y.char(s.hero),keys=[c.passive,...c.acts];
    const rowH=Math.min(58,Math.max(46,h*.17)),fieldH=h-rowH-8;
    const view=this.forgeView ||= new Y.SkillReplayView();
    view.wardrobe=true;view.outfit=s.selected.identity;
    view.load(keys[s.skill],s.mode);
    const height=Math.min(fieldH,w/view.aspect),fy=y+(fieldH-height)/2;
    g.save();Y.rr(g,x,fy,w,height,9);g.clip();
    view.draw(g,x,fy,w,height,this.now-s.at,this.scale*this.app.R.dpr);
    g.restore();
    this.rect(x,fy,w,height,null,9,'#94bed54d');
    const gap=5,sw=(w-gap*3)/4,by=y+h-rowH;
    keys.forEach((id,i)=>{
      const sk=Y.SKILLS[id],label=sk.name.length>5?sk.short:sk.name,bx=x+i*(sw+gap),on=i===s.skill;
      const d=Math.min(28,sw*.265),size=Math.min(12.5,(sw-d-11)/label.length);
      const tw=this.measure(label,size,750),left=bx+Math.max(4,(sw-d-5-tw)/2);
      this.rect(bx,by,sw,rowH,on?'#1d3b48':'#12253ae0',7,on?'#71d8cc9e':C.hair);
      const iconSkin=s.selected.identity?.forge?'forge':s.selected.identity?.prism?'prism':s.selected.identity?.tide?'tide':s.selected.identity?.luna?'luna':s.selected.identity?.vibe?'vibe':s.selected.identity?.tempest?'tempest':false;
      Y.SkillIcons.draw(g,id,left+d/2,by+rowH/2,d,sk.color,iconSkin);
      this.text(label,left+d+5,by+rowH/2+.5,size,on?sea:C.sub,750,'left',sw-d-8);
      if(on)this.rect(bx+sw*.33,by+rowH-2,sw*.34,2,sea,1);
      this.buttons.push({id:'forge-skill-'+id,label:sk.name,x:bx,y:by,w:sw,h:rowH,onClick:()=>{s.skill=i;s.at=this.now;}});
    });
  };
};
