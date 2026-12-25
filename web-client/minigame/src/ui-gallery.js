'use strict';
const {skinsFor,canClaim}=require('./skin-catalog');
// Character collection: ink, brushed gold, full-body acting and contextual details.
module.exports = function install(UI, C, PAD) {
  const P = UI.prototype, TAU = Math.PI * 2;
  const T = { gold:C.gold, light:C.text, dim:C.dim, ink:C.bg, edge:C.edge };

  P.galleryButton = function(id,label,x,y,w,h,fn,opt={}) {
    const on=opt.selected,pressed=this.isPressed(id),g=this.g;
    this.inkSurface(x,y,w,h,{primary:on,pressed});
    this.text(label,x+w/2,y+h/2,opt.size||12,on?'#162a43':opt.color||T.light,700,'center',w-12);
    this.buttons.push({id,x,y,w,h,onClick:fn,disabled:!!opt.disabled});
  };

  // Authored SVG contours give each person a separate, natural display pose.
  P.galleryFigure = function(id,x,y,w,h) {
    const look=this.YY.lookOf(id),time=this.now;
    this.galleryFigureBounds={id,...this.YY.CharacterArt.fitFigure(this.g,look,x,y,w,h,time)};
  };

  P.team = function() {
    const a=this.app,Y=this.YY,p=Y.Profile,g=this.g,W=this.W,H=this.H,c=Y.char(a.teamPeek||p.sel.char),look=Y.lookOf(c.id),forged=c.id==='dingding'&&Y.forgeActive(),prismed=c.id==='xiaohong'&&Y.prismActive?.(),tided=c.id==='canglan'&&Y.tideActive?.(),lunaed=c.id==='xingxing'&&Y.lunaActive?.(),vibed=c.id==='ranran'&&Y.vibeActive?.(),tempested=c.id==='lingfeng'&&Y.tempestActive?.(),tone=forged?'#38d7d0':prismed?'#6ef7ee':tided?'#6ceff6':lunaed?'#b9a6ff':vibed?'#ff4fd8':tempested?'#38f3ea':look.shirt;
    const top=62,lw=Math.round((W-PAD*2)*.43),rx=PAD+lw+20,rw=W-PAD-rx,bottom=H-18;
    const curSt=p.charStatus(c.id), marks=p.d?.tournament?.progress?.marks||0, ownedN=p.ownedChars().length;
    this.inkBackdrop('page');
    this.galleryButton('back','‹',PAD,12,38,34,()=>{a.back(a.teamBack||'menu');a.teamBack=null;},{size:27});
    this.titleTicket('角色装备',PAD+48,12,150);
    // 顶部羽印余额与收集进度条（统一羽印货币徽章）
    const pillW=172, pillX=Math.min(this.capL-pillW-10, PAD+208);
    if(pillX+pillW<=this.capL){
      this.rect(pillX,15,pillW,28,'rgba(17,35,56,.9)',14,'rgba(247,207,115,.48)',1);
      this.marksEmblem(pillX+15,29,18);
      this.text(`${marks}  ·  ${ownedN}/${Y.CHARS.length}`,pillX+29,29.5,11.5,C.goldHi,850,'left',pillW-36);
    }
    this.rect(PAD-1,top,lw+2,bottom-top,'#112338ec',4,'#9fd7ff22');
    const filter=a.teamFilter||'全部',filters=['全部','强攻','控场','灵动','技巧'],fw=(lw-16)/5;
    filters.forEach((v,i)=>{
      const x=PAD+8+i*fw,on=v===filter;
      this.text(v,x+fw/2,top+19,11.5,on?T.gold:T.dim,on?800:500,'center');
      if(on)this.rect(x+9,top+33,fw-18,2,T.gold);
      this.buttons.push({id:'team-filter-'+v,x,y:top+3,w:fw,h:32,onClick:()=>{a.teamFilter=v;this.scroll.roster=0;}});
    });
    const orderedChars=Y.characterOrder().map(id=>Y.char(id));
    const ids=orderedChars.filter(ch=>filter==='全部'||Y.characterRole(ch.id)===filter),cols=5,gap=7,gy=top+46,gh=bottom-gy-23,cw=(lw-20-gap*(cols-1))/cols,rh=gh/4,ch=rh-gap;
    this.scrollArea('roster',PAD+10,gy,lw-20,gh,Math.ceil(ids.length/cols)*rh,yy=>ids.forEach((chara,i)=>{
      const x=PAD+10+i%cols*(cw+gap),y=yy+Math.floor(i/cols)*rh,on=c.id===chara.id,inUse=p.sel.char===chara.id,st=p.charStatus(chara.id);
      if(y+ch<gy||y>gy+gh)return;
      this.rect(x,y,cw,ch,on?'#e7e0c9':'#243a51',3,on?T.gold:'#94c9e355',on?1.5:1);
      const ps=Math.min(cw-4,ch-17);this.portrait(chara.id,x+(cw-ps)/2,y+1+(ch-17-ps)/2,ps);
      if(st.source==='trial')this.trialBadge(x+2,y+2);
      if(!st.open){
        this.rect(x+1,y+1,cw-2,ch-17,'rgba(9,18,31,.52)',2);
        this.icon('lock',x+8,y+8,9,st.source==='cup'?C.cyan:st.canAfford?C.goldHi:C.sub);
        const tag=st.source==='cup'?'赛':st.price?String(st.price):'';
        if(tag){
          const tw=st.source==='cup'?14:22;
          this.rect(x+cw-tw-2,y+2,tw,12,st.source==='cup'?'rgba(45,142,179,.9)':st.canAfford?'rgba(218,170,66,.95)':'rgba(18,34,52,.92)',3);
          this.text(tag,x+cw-tw/2-2,y+8.5,7.5,st.canAfford?'#162a43':st.source==='cup'?'#e7fbff':T.gold,800,'center');
        }
      }
      this.rect(x+1,y+ch-16,cw-2,15,on?'#e7e0c9':'#252d31ed',1);
      this.text(Y.charName(chara.id),x+cw/2,y+ch-8,10,on?'#302b3e':'#e0dceb',on?800:600,'center',cw-5);
      if(on){g.strokeStyle=T.light;g.lineWidth=2;for(const [dx,dy,sx,sy] of [[x,y,1,1],[x+cw,y,-1,1],[x,y+ch,1,-1],[x+cw,y+ch,-1,-1]]){g.beginPath();g.moveTo(dx+sx*8,dy);g.lineTo(dx,dy);g.lineTo(dx,dy+sy*8);g.stroke();}}
      if(inUse){this.circle(x+cw-6,y+6,6,T.gold);this.icon('check',x+cw-6,y+6,7,'#16314e');}
      this.buttons.push({id:'char-'+chara.id,x,y,w:cw,h:ch,onClick:()=>{
        a.teamPeek=chara.id;this.galleryPanel=null;this.galleryEnter=this.now;
        if(this.P.web&&Y.CharacterSprites){
          const art=this.skinArtId(chara.id);
          Y.CharacterSprites.load(art,['portrait','idle','expression'],'high');
          const next=ids[(i+1)%ids.length];
          if(next)Y.CharacterSprites.load(this.skinArtId(next.id),['portrait']);
        }
      }});
    }));
    this.text(`已解锁 ${ownedN}/${Y.CHARS.length} 位球友`,PAD+12,bottom-10,9.5,T.dim,500);
    // Stage: studio spotlight, signature aura, subtle floor ring and crisp full-body portrait.
    const stageBottom=H-88,cy=top+(stageBottom-top)*.46,cx=rx+rw*.55,R=Math.min(rw*.38,(stageBottom-top)*.52);
    g.save();g.beginPath();g.rect(rx,top,rw,stageBottom-top+2);g.clip();
    const halo=g.createRadialGradient(cx,cy,0,cx,cy,R*1.75);halo.addColorStop(0,this.alpha(tone,.34));halo.addColorStop(.48,'#8bdcff1a');halo.addColorStop(1,'#182f4b00');g.fillStyle=halo;g.fillRect(rx,top,rw,stageBottom-top);
    const topLight=g.createRadialGradient(cx,top+10,0,cx,top+10,R*1.2);topLight.addColorStop(0,'rgba(255,236,194,.16)');topLight.addColorStop(1,'rgba(255,236,194,0)');g.fillStyle=topLight;g.fillRect(rx,top,rw,(stageBottom-top)*.55);
    for(let i=0;i<3;i++){g.strokeStyle=this.alpha(T.gold,.05+i*.015);g.lineWidth=1.8+i*1.2;g.beginPath();g.arc(cx,cy,R+i*4,-.6+i*.1,Math.PI*1.35+i*.1);g.stroke();}
    g.save();g.translate(cx,cy);g.rotate(-.14);Y.CharacterArt.emblem(g,Y.CharacterArt.profile(look).motif,0,0,R*.62,this.alpha(tone,.09));g.restore();
    for(let i=0;i<10;i++){const px=rx+((i*47.1+this.now*(i%2?1.4:-1))%rw+rw)%rw,py=top+(i*31.7+Math.sin(this.now*.5+i)*7)%(stageBottom-top);this.circle(px,py,i%3?1:1.6,this.alpha(T.gold,.12+(i%4)*.03));}
    const nameW=Math.min(112,rw*.28);
    this.text(look.name,rx+8,top+28,Math.min(28,nameW/[...look.name].length),C.text,900,'left',nameW);
    this.rect(rx+9,top+50,28,2.5,T.gold,1);
    this.chip(Y.characterRole(c.id),rx+8,top+70,T.gold,{size:10.5,h:21});
    if(curSt.source==='trial'){
      this.chip('全员限免',rx+8,top+96,C.cyan,{size:10,h:19});
      this.text(Y.CHAR_TRIAL.dates,rx+8,top+117,10,C.cyan,700,'left');
    }else if(!curSt.open){
      const lockBadge=curSt.source==='cup'?'锦标赛限定':`${curSt.price} 羽印`;
      this.chip(lockBadge,rx+8,top+96,curSt.source==='cup'?C.cyan:curSt.canAfford?C.goldHi:C.sub,{size:9.5,h:19});
      if(curSt.source==='cup'){
        this.text(curSt.briefText||curSt.progressText,rx+8,top+122,9.5,C.cyan,700,'left',Math.min(122,rw*.36));
        const bw=Math.min(96,rw*.3);
        this.rect(rx+8,top+132,bw,4,'rgba(154,205,240,.2)',2);
        if(curSt.ratio>0)this.rect(rx+8,top+132,Math.max(4,bw*curSt.ratio),4,C.cyan,2);
      }
    }
    // Full feet-to-hair silhouette with generous stage room.
    const rail=70,inset=c.passive==='jihui'?92:nameW*.76;
    this.galleryFigure(c.id,rx+inset,top+4,rw-inset-rail-6,stageBottom-top-8);
    g.restore();
    const tools=[
      ['character-bio','小传','book',()=>{this.galleryPanel='bio';this.scroll['gallery-detail']=0;}],
      ['tab-gear','装备','racket',()=>{this.galleryPanel='gear';}],
      ['team-skin','皮肤','shirt',()=>this.openWardrobe(c.id)],
      ['tab-stats','能力','stats',()=>{this.galleryPanel='stats';}],
    ];
    const skins=skinsFor(c.id),hasSpecialSkin=skins.length>1;
    const skinClaimable=skins.some(skin=>canClaim(skin,a,a.seasonAwardReady));
    const tx=rx+rw-rail,th=Math.min(40,(stageBottom-top-36)/4);
    tools.forEach(([id,label,icon,onClick],i)=>{
      const y=top+7+i*(th+7),pressed=this.isPressed(id),skinBtn=id==='team-skin'&&hasSpecialSkin;
      this.rect(tx,y,rail,th,pressed?'#31516d':skinBtn?'#1b3850f2':'#162d44ed',8,pressed||skinBtn&&skinClaimable?C.gold:skinBtn?this.alpha(C.gold,.62):'#8ab9d244',skinBtn?1.2:1);
      this.icon(icon,tx+18,y+th/2,16,pressed||skinBtn?C.goldHi:'#a5cce1');
      this.text(label,tx+33,y+th/2+.5,13,skinBtn?C.goldHi:C.text,750);
      if(id==='team-skin'&&skinClaimable){
        const pulse=.55+.45*Math.sin(this.now*3.4);
        this.circle(tx+rail-7,y+7,5,this.alpha('#ff5a6e',.26*pulse));
        this.circle(tx+rail-7,y+7,2.6,'#ff5a6e');
      }
      this.buttons.push({id,label,x:tx,y,w:rail,h:th,onClick});
    });
    if(c.passive==='jihui')this.galleryButton('gallery-forms','形态图鉴',rx+8,top+(curSt.open?92:120),80,34,()=>this.openMarketForms(),{color:T.gold});
    // Small skill seals are the only skill controls on the display stage.
    const by=H-76,kit=p.kit(c.id),keys=[c.passive,...c.acts],size=Math.min(42,(rw-140)/4-9),gapS=10;
    this.rect(rx,by-10,rw,1,'#9fd7ff42');
    keys.forEach((id,i)=>{
      const sk=Y.SKILLS[id],x=rx+i*(size+gapS),on=kit.includes(id),yy=by;
      this.circle(x+size/2,yy+size/2,size/2+1,'#080e10',on?T.gold:'#6f7865',on?1.5:1);
      this.circle(x+size/2,yy+size/2,size/2-3,this.grad(0,yy,0,yy+size,[[0,this.alpha(sk.color,.30)],[1,'#0f1d1e']]),'#d9b96f25');
      this.icon(id,x+size/2,yy+size/2,size*.69,sk.color);
      if(on){this.circle(x+size-2,yy+3,6,C.gold);this.text(String(kit.indexOf(id)+1),x+size-2,yy+3,8,C.ink,800,'center');}
      this.text(i?'主动 '+i:'被动',x+size/2,yy+size+12,9.5,i?T.dim:T.gold,500,'center');
      this.buttons.push({id:i?'kit-info-'+id:'passive-info',x:x-2,y:yy-2,w:size+4,h:size+4,onClick:()=>{
        if(!i){this.openSkillInfo(id);this.info.gallery=true;return;}
        this.openKitPicker({char:c.id,kit:p.kit(c.id),focus:id,gear:p.gear(c.id),onDone:next=>p.setKit(c.id,next)});
      }});
    });
    const use=p.sel.char===c.id,uw=118,ux=rx+rw-uw;
    if(curSt.open){
      this.galleryButton('char-use',use?'出战中':curSt.source==='trial'?'免费出战':'出 战',ux,by+2,uw,40,()=>{
        if(p.choose('char',c.id))this.P.toast(look.name+' 已设为出战角色');
        else this.app.requestDraw();
      },{selected:!use,disabled:use,size:18});
    }else if(curSt.source==='marks'){
      this.galleryButton('unlock-char',`${curSt.price} 羽印解锁`,ux,by+2,uw,40,()=>{
        this.promptUnlockCharacter(c.id,{onUnlocked:id=>{p.choose('char',id);}});
      },{selected:curSt.canAfford,color:curSt.canAfford?'#162a43':T.gold,size:13.5});
    }else{
      this.galleryButton('unlock-char','锦标赛解锁',ux,by+2,uw,40,()=>{
        this.promptUnlockCharacter(c.id,{});
      },{color:C.cyan,size:13.5});
    }
    if(this.galleryPanel)this.galleryDetailPanel();
  };

  P.galleryModal = function(title,subtitle,color=T.gold,icon,withModes=false) {
    const W=this.W,H=this.H,g=this.g,w=Math.min(474,W-120),h=Math.min(withModes?292:322,H-64),x=(W-w)/2,y=(H-h)/2;
    this.buttons=[];this.regions=[];
    this.rect(-this.originX/this.scale,-this.originY/this.scale,this.v.W/this.scale,this.v.H/this.scale,'#071423d1');
    const close=()=>{this.info=null;this.galleryPanel=null;};
    this.buttons.push({id:'modal-block',x:0,y:0,w:W,h:H,onClick:close});
    this.rect(x+5,y+7,w,h,'#00000066',5);
    this.rect(x,y,w,h,this.grad(x,y,x+w,y+h,[[0,'#2d4c68'],[.5,'#1b304b'],[1,'#17283f']]),5,'#94cff59a',1.4);
    this.rect(x+5,y+5,w-10,h-10,null,2,'#9fd7ff22');
    this.buttons.push({id:'gallery-panel-block',x,y,w,h,onClick:()=>{}});
    this.galleryButton('skill-info-close','×',x+w-50,y+11,38,36,close,{size:21});
    const tx=x+(icon?82:24);
    if(icon){this.circle(x+47,y+39,24,'#0f191b',this.alpha(color,.65),1.3);this.icon(icon,x+47,y+39,33,color);}
    const modeWidth=withModes?Math.min(132,w*.31):0;
    this.text(title,tx,y+29,22,T.light,800,'left',x+w-62-modeWidth-tx);
    if(withModes)this.skillModeToggle(x+w-59-modeWidth,y+15,modeWidth,26);
    this.text(subtitle,tx,y+55,11,color,600,'left',x+w-24-tx);
    this.rect(x+22,y+73,w-44,1,'#9fd7ff38');
    return {x,y,w,h};
  };
  P.galleryDetailPanel = function() {
    const Y=this.YY,a=this.app,c=Y.char(a.teamPeek||Y.Profile.sel.char),panel=this.galleryPanel;
    const {x,y,w,h}=this.galleryModal(Y.charName(c.id)+' · '+({bio:'人物小传',gear:'随身器械',stats:'综合能力'})[panel],panel==='bio'?c.title:'');
    if(panel==='gear')this.teamGear(x+22,y+88,w-44,h-109,c.id);
    else if(panel==='stats')this.teamStats(x+22,y+88,w-44,h-109,c.id);
    else {const text=c.bio,lines=this.lines(text,w-48,14);this.scrollArea('gallery-detail',x+24,y+89,w-48,h-114,lines.length*24,yy=>this.wrap(text,x+24,yy+10,w-48,14,T.light,24));}
  };
  const fullSkillInfo=P.skillInfoPanel;
  P.skillInfoPanel = function() {
    if(!this.info?.gallery)return fullSkillInfo.call(this);
    const Y=this.YY,inf=this.info,sk=Y.skillDescription(inf.id,inf.mode),c=Y.skillOwner(inf.id),p=Y.Profile;
    const {x,y,w,h}=this.galleryModal(sk.name,Y.charName(c.id)+' / '+(sk.passive?'被动技能':'主动技能 · '+sk.cost+' 能量'+(sk.preServePlacement?' · 发球前可布置':'')),sk.color,inf.id,true);
    this.skillProse('gallery-detail',sk.prose,x+24,y+88,w-52,h-149,{size:13.5,lead:21});
    const by=y+h-49,bw=(w-56)/2;
    this.galleryButton('gallery-skill-demo','实战回放',x+24,by,sk.passive&&inf.id!=='jihui'?w-48:bw,32,()=>{inf.gallery=false;inf.time=0;inf.last=this.now;this.scroll['skill-info']=0;},{size:12});
    if(inf.id==='jihui')this.galleryButton('gallery-skill-forms','形态图鉴',x+32+bw,by,bw,32,()=>{
      inf.gallery=false;inf.fromGallery=true;inf.tab='performance';this.scroll['market-form-detail']=0;
    },{color:T.gold,size:12});
    else if(!sk.passive)this.galleryButton('kit-'+inf.id,'出战搭配',x+32+bw,by,bw,32,()=>{
      this.info=null;this.openKitPicker({char:c.id,kit:p.kit(c.id),gear:p.gear(c.id),focus:inf.id,onDone:next=>p.setKit(c.id,next)});
    },{selected:true,size:12});
  };
};
