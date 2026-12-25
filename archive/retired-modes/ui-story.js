'use strict';
const CHAPTER_MARKS = ['序','一','二','三','四','五','六','七','八','九','十','终'];
const ACT_TINTS = { 听见:'#eac18a', 被听见:'#a8d4c4', 说出来:'#edab96' };
const night = '#102529', pine = '#183538', cream = '#f6e5c5', gold = '#e5ba79', teal = '#aac9bf';

const stageIcon = activities => {
 if (activities.some(v=>['对局','接力','训练','步法','发球','读球路'].includes(v))) return 'racket';
 if (activities.includes('调查')) return 'eye';
 if (activities.some(v=>['动手','节奏','穿线','接包子','分拣','潜入'].includes(v))) return 'target';
 return 'book';
};

module.exports=function(UI,C,PAD){
 const P=UI.prototype,ink=C.text,muted=C.sub,accent=C.gold;
 P.storyButton=function(id,label,x,y,w,h,fn,opt={}){
  const hot=this.isPressed(id), on=opt.primary||opt.on;
  const bg=opt.disabled?'#29403f':on?(hot?'#cda168':'#efd3a0'):hot?'#385650':'#1c3739';
  const fg=opt.disabled?'#9caea7':on?'#202d29':'#f4e6cb';
  this.rect(x,y,w,h,bg,5,on?'#f8dfb4':'#96b2a160',1);
  if(label)this.text(label,x+w/2+(opt.icon?6:0),y+h/2+.5,Math.min(opt.size||14,h*.4),fg,750,'center',w-(opt.icon?24:12));
  if(opt.icon)this.icon(opt.icon,x+(label?13:w/2),y+h/2,Math.min(15,h*.48),fg);
  this.buttons.push({id,label:label||opt.label,x,y,w,h,onClick:fn,disabled:opt.disabled,gameHold:opt.gameHold});
 };
 P.storyHeader=function(title,sub,back){
  const W=this.W,H=this.H,vx=-this.originX/this.scale,vy=-this.originY/this.scale,vw=this.v.W/this.scale,vh=this.v.H/this.scale;
  this.rect(vx,vy,vw,vh,this.grad(vx,vy,vx+vw,vy+vh,[[0,'#263e3d'],[.4,'#172e33'],[1,'#111f27']]),0);
  this.rect(PAD,52,W-2*PAD,1,'#c7d2ad48',0);
  this.storyButton('back','',PAD,10,38,33,back||(()=>this.app.show('menu')),{icon:'back',label:'返回'});
  this.text(title,PAD+51,sub?18:27,25,cream,850,'left',this.capL-PAD-63);
  if(sub)this.text(sub,PAD+52,40,11.6,teal,650,'left',this.capL-PAD-64);
 };
 P.storyImage=function(id,x,y,w,h){
  const Y=this.YY, art=Y.STORY_ART[id]||Y.STORY_CGS[id];
  if(!art)return;
  const width=Math.max(1,Math.round(w*1.5)),height=Math.max(1,Math.round(h*1.5));
  const key=id+':'+width+':'+height,cache=this.storyImages ||= new Map();
  const sprites=Y.CharacterSprites;
  const ready=!Y.STORY_ART[id]?art.shapes.filter(s=>s.type==='actor').map(s=>{
   const meta=sprites?.info(s.id);if(!meta)return '';
   return (s.hand?['rig']:['portrait',...(meta.idle?['idle']:[]),...(meta.expression?['expression']:[])])
    .map(kind=>Number(!!sprites.image(s.id,kind))).join('');
  }).join(':'):'';
  let entry=cache.get(key);
  if(entry)cache.delete(key);
  if(!entry||entry.ready!==ready){
   const cv=entry?.cv||Y.platform.createCanvas();
   cv.width=width;cv.height=height;
   const k=Math.max(width/1280,height/720);
   Y.paintStoryArt(cv.getContext('2d'),art,(width-1280*k)/2,(height-720*k)/2,1280*k,720*k,Y.paintStoryCGActor);
   entry={cv,ready};
  }
  if(cache.size>=9){const oldKey=cache.keys().next().value,old=cache.get(oldKey);if(old?.cv)try{old.cv.width=0;old.cv.height=0;}catch(_){}cache.delete(oldKey);}
  cache.set(key,entry);
  this.g.drawImage(entry.cv,x,y,w,h);
 };
 P.story=function(){
  const Y=this.YY,a=this.app,g=this.g,save=Y.Profile.d.campaign;
  const ch=a.storyMapChapter(), st=a.storyMapStage(ch), tint=ACT_TINTS[ch.act];
  const open=Y.stageOpen(st.id),resume=open&&save.checkpoint?.stage===st.id&&save.checkpoint.difficulty===save.difficulty;
  const completed=ch.stages.filter(s=>Y.Profile.storyStars(s.id)).length;
  const total=Y.STAGES.reduce((n,s)=>n+(Y.Profile.storyStars(s.id)>0),0);
  this.storyHeader('十六根羽毛',`已读 ${total} / ${Y.STAGES.length} 段 · ${save.feathers.length} 枚羽毛记号`,()=>a.back('battle'));
  this.storyButton('story-journal','羽毛册',this.capL-77,12,77,31,()=>a.show('journal'),{icon:'book',size:12});
  this.storyButton('story-codex','羽球图鉴',this.capL-168,12,84,31,()=>a.show('codex'),{icon:'cards',size:11.5});

  const top=Math.max(64,this.capB+7), bottom=this.H-82, h=bottom-top, w=this.W-2*PAD;
  const artW=Math.min(560,Math.round(w*.44)), x=PAD+artW+14, rw=w-artW-14;
  const [chapter,title]=ch.title.split(' · ');
  g.save();Y.rr(g,PAD,top,artW,h,5);g.clip();
  this.storyImage(ch.scene,PAD,top,artW,h);
  this.rect(PAD,top,artW,h,this.grad(0,top,0,bottom,[[0,'#192b2db0'],[.36,'#13292c12'],[.53,'#13292c4a'],[1,'#0c201ff5']]),0);
  this.rect(PAD+9,top+9,artW-18,h-18,null,2,'#f1dfab69');
  this.text(chapter+'  /  '+ch.date,PAD+18,top+25,12.5,cream,800,'left',artW-36);
  this.text(title,PAD+17,bottom-80,32,cream,900,'left',artW-34);
  this.fitWrap(ch.blurb,PAD+19,bottom-55,artW-38,31,'#e3ead8',{size:12.5,min:11,weight:600,lead:1.23});
  this.rect(PAD+19,bottom-19,artW-38,2.5,'#e4dab741',1);
  if(completed)this.rect(PAD+19,bottom-19,(artW-38)*completed/ch.stages.length,2.5,tint,1);
  g.restore();
  this.rect(PAD,top,artW,h,null,5,'#e9c98e9c');

  this.rect(x,top,rw,h,pine,5,'#a7bfa45f');
  this.text('章节路线',x+15,top+23,15.5,cream,850,'left',rw-154);
  this.seg('story-difficulty',x+rw-134,top+8,124,28,[['story','故事'],['challenge','挑战']],save.difficulty,
    value=>{a.storyStagePick=null;a.setStoryDifficulty(value);},{size:11.3,color:tint});
  this.rect(x+12,top+43,rw-24,1,'#b4cab44d',0);
  const detailY=bottom-83, routeTop=top+47, routeH=detailY-routeTop;
  const gap=(rw-16)/ch.stages.length, radius=Math.min(19,routeH*.18);
  const points=ch.stages.map((s,i)=>({ x:x+8+gap*i, cx:x+8+gap*(i+.5),cy:routeTop+routeH*.32+(i%2?6:0) }));
  g.save();g.strokeStyle='#9cbea3a0';g.lineWidth=1.5;g.setLineDash([3,5]);
  g.beginPath();g.moveTo(points[0].cx,points[0].cy);
  for(const {cx,cy} of points.slice(1))g.lineTo(cx,cy);
  g.stroke();g.restore();
  ch.stages.forEach((s,i)=>{
   const point=points[i],{cx,cy}=point,on=s===st,unlocked=Y.stageOpen(s.id),stars=Y.Profile.storyStars(s.id);
   const id='stage-'+s.id,color=unlocked?tint:'#9bb0a5';
   if(on)this.circle(cx,cy,radius+4,null,this.alpha(tint,.6),1);
   this.circle(cx,cy,radius,on?'#ecd3a1':this.isPressed(id)?'#42625f':'#1a3638',this.alpha(color,unlocked?.82:.45),1.4);
   this.icon(unlocked?stageIcon(Y.storyStageActivities(s)):'lock',cx,cy,radius*(unlocked?1:.72),on?'#25423a':color);
   this.text(s.title,cx,cy+radius+13,12,on?cream:teal,on?850:650,'center',gap-6);
   if(stars)this.text('★'.repeat(stars),cx,cy+radius+28,10,tint,750,'center');
   this.buttons.push({id,label:s.title,x:point.x+2,y:routeTop,w:gap-4,h:routeH,onClick:()=>{a.storyStagePick=s.id;}});
  });

  const acts=Y.storyStageActivities(st).join(' · '), startW=Math.min(138,rw*.38), textW=rw-startW-35;
  this.rect(x+6,detailY,rw-12,77,'#244647',4,'#a0b79b54');
  this.text(st.title,x+16,detailY+17,16,cream,850,'left',textW);
  this.fitWrap(open?st.desc:'完成前一段后解锁。',x+16,detailY+34,textW,acts&&open?23:32,teal,{size:11.7,min:10.5,weight:600,lead:1.15});
  if(open&&acts)this.text(acts,x+16,detailY+65,10.5,tint,700,'left',textW);
  this.storyButton('story-stage-start',resume?'继续故事':open?'开始本段':'尚未解锁',x+rw-startW-13,detailY+19,startW,39,
   ()=>a.startStage(st.id),{primary:open,disabled:!open,icon:open?'play':'lock',size:13});

  const chapterY=bottom+11, step=w/Y.STORY.length;
  for(const [i,c] of Y.STORY.entries()){
   const bx=PAD+step*i,selected=c===ch,enabled=Y.stageOpen(c.stages[0].id),color=ACT_TINTS[c.act], id='chapter-'+c.id;
   if(i===0||Y.STORY[i-1].act!==c.act){
    const group=Y.STORY.filter(ch=>ch.act===c.act).length;
    this.text(c.act,bx+4,chapterY+5,10.5,color,800);
    this.rect(bx+47,chapterY+4,step*group-53,1,this.alpha(color,.45),0);
   }
   this.rect(bx+2,chapterY+15,step-4,35,selected?'#ebcf9d':this.isPressed(id)?'#34524f':'#1a3437',4,
    this.alpha(color,selected?1:enabled?.55:.24));
   this.text(CHAPTER_MARKS[i],bx+step/2,chapterY+32,15.5,selected?'#263e39':enabled?cream:'#9db0a7',800,'center');
   if(!enabled)this.icon('lock',bx+step-10,chapterY+22,7,'#9db0a7');
   this.buttons.push({id,label:c.title,x:bx+2,y:chapterY+15,w:step-4,h:36,disabled:!enabled,onClick:()=>{
    a.storyChap=c.id;a.storyStagePick=null;
   }});
  }
 };
 P.dialog=function(){
  const a=this.app,d=a.dlg;if(!d)return;
  const Y=this.YY,W=this.W,H=this.H,view=a.storyView(d);
  const line=d.lines[d.i],meta=line[4]||{},intro=d.step.intro;
  const auto=a.storyAutoEnabled(), beat=a.storyDialogueBeat(d);
  const label=Y.storyDialogueLabel(d.step,line);
  const cw=81,gap=6,ct=this.capL,top=11;
  this.storyButton('story-dialog-exit','',PAD,top,35,33,()=>a.quit(),{icon:'back',label:'保存并回到故事地图'});
  const title=a.story.st.title,tagW=Math.min(ct-PAD-228,this.measure(title,13.5,800)+20);
  this.rect(PAD+41,top,tagW,33,'#12282de0',4);
  this.text(title,PAD+50,27,13.5,cream,800,'left',tagW-15);
  this.storyButton('story-autoplay',auto?'暂停播放':'自动播放',ct-cw*2-gap,top,cw,33,()=>a.toggleStoryAuto(),{on:auto,size:11.7});
  this.storyButton('skip','跳过对白',ct-cw,top,cw,33,()=>a.skipStoryDialogue(),{size:11.7});
  if(intro){
   const g=this.g;
   g.fillStyle=this.grad(0,0,W*.83,0,[[0,'#10272cf4'],[.53,'#162a2ac4'],[1,'#1020230d']]);
   g.fillRect(PAD,H*.17,W-2*PAD,H*.64);
   this.rect(PAD+22,H*.25,42,2,gold,1);
   this.text(label,PAD+22,H*.21,14,gold,770);
   this.text(line[1],PAD+20,H*.40,Math.min(54,W*.072),cream,900,'left',W-2*PAD-44);
   this.text(meta.caption||'',PAD+23,H*.54,14,teal,650,'left',W-2*PAD-46);
   this.storyButton('advance','进入本段',PAD+22,H*.64,143,41,()=>a.dlgAdvance(),{primary:true,icon:'play',size:14});
   if(auto)this.rect(PAD+23,H*.64+48,141*Math.min(1,d.readTime/d.hold),2,gold,1);
   return;
  }
  const subtitleW=Math.min(W-PAD*2,1020), x=(W-subtitleW)/2;
  const textW=subtitleW-42, size=W>=1020?20:17, lead=size*1.36;
  const rows=this.lines(line[1],textW,size).length, textHeight=rows*lead;
  const h=Math.min(154,H*.38,Math.max(103,77+textHeight)),py=H-h-14;
  const tone=line[2]==='intent'?'#ade0d0':line[2]==='thought'?'#d7c5ed':gold;
  this.rect(x,py,subtitleW,h,'#112a2def',5,'#e9c48a88',1);
  this.rect(x+13,py+14,2,22,tone,1);
  if(line[0]!=='nar'&&Y.CharacterSprites?.info(line[0])){
   this.roundPortrait(line[0],x+34,py+24,12,tone,1.2);
   this.text(label,x+55,py+24,14.5,tone,850,'left',textW-160);
  }else this.text(label,x+23,py+24,14.3,tone,800,'left',textW-160);
  if(meta.direction)this.text(meta.direction,x+textW+17,py+24,10.3,teal,600,'right',textW*.42);
  this.scrollArea('dialog-text',x+22,py+40,textW,h-77,textHeight,y=>this.wrap(line[1],x+22,y+size*.55+1,textW,size,cream,lead),{bleed:0,fade:false});
  this.text(`${d.i+1} / ${d.lines.length}`,x+22,py+h-20,11,teal,700);
  if(auto&&!beat){
   const track=Math.min(95,subtitleW*.15), px=x+73;
   this.rect(px,py+h-21,track,2,'#a8c6ae44',1);
   if(d.readTime)this.rect(px,py+h-21,track*Math.min(1,d.readTime/d.hold),2,tone,1);
  }
  if(view?.framing==='cg')this.text('已收入羽毛册',x+textW*.54,py+h-20,10.5,teal,650,'center',textW*.22);
  const nextW=beat?147:80;
  this.storyButton('dialog-prev','上一句',x+subtitleW-nextW-89,py+h-36,64,29,()=>a.dlgBack(),{size:11.8,disabled:d.i===0});
  this.storyButton('advance',beat?beat.title+' →':'继续 →',x+subtitleW-nextW-15,py+h-36,nextW,29,()=>a.dlgAdvance(),{primary:!!beat,size:12.3});
 };
 P.minigame=function(){
  const a=this.app,v=a.storyGame;if(!v)return;const W=this.W,H=this.H;
  const embedded=!!a.dlg?.playing;
  this.storyHeader(v.step.title,embedded ? a.story.st.title : ({stringing:'丁记穿线铺',baozi:'王记包子铺',sorting:'刘家鹅场',stealth:'城郊仓库'})[v.game],()=>a.quit());
  const y=Math.max(62,this.capB+6),k=Math.min((W-PAD*2)/960,(H-y-42)/480),w=960*k,h=480*k,x=(W-w)/2;
  this.gameFrame={x,y,w,h};this.YY.drawStoryGame(this.g,v,x,y,w,h,C);
  this.rect(x,y,w,h,null,4,'#c4ccac55');
  for(const b of this.YY.storyGameControls(v))this.storyButton('storygame-'+b.id,b.text,x+b.x*k,y+b.y*k,b.w*k,b.h*k,()=>a.storyGameAction(b.id),{primary:['done','start','beat'].includes(b.id),size:Math.max(10,18*k),gameHold:b.hold?b.id:null,disabled:b.disabled});
  const note=v.note||({stringing:'从金色孔拖到绿色孔，先竖后横。',sorting:'同一侧的羽毛，弧度才一致。',baozi:'先到位，再接。',stealth:'货架的影子不会泄露你的脚步。'})[v.game];
  this.text(note,W/2,y+h+20,13,teal,650,'center',W-PAD*2);
 };
 const oldStart=P.touchStart,oldMove=P.touchMove,oldEnd=P.touchEnd,oldCancel=P.cancel;
 const gamePoint=(ui,p)=>({x:(p.x-ui.gameFrame.x)/ui.gameFrame.w*960,y:(p.y-ui.gameFrame.y)/ui.gameFrame.h*480});
 P.touchStart=function(id,p){
  if(this.app.screen==='minigame'&&this.gameFrame&&!this.storyPointer){const b=[...this.buttons].reverse().find(b=>this.contains(b,p));if(b?.gameHold){this.storyPointer={id,hold:b.gameHold};this.app.storyGameAction(b.gameHold,true);return;}if(!b&&this.contains(this.gameFrame,p)){this.storyPointer={id};this.app.storyGamePointer('down',gamePoint(this,p));return;}}
  return oldStart.call(this,id,p);
 };
 P.touchMove=function(id,p){if(this.storyPointer?.id===id){if(!this.storyPointer.hold)this.app.storyGamePointer('move',gamePoint(this,p));return;}return oldMove.call(this,id,p);};
 P.touchEnd=function(id,p,cancelled){if(this.storyPointer?.id===id){const hold=this.storyPointer.hold;this.storyPointer=null;if(cancelled)this.app.storyGame?.cancel();else if(hold)this.app.storyGameAction(hold,false);else this.app.storyGamePointer('up',gamePoint(this,p));return;}return oldEnd.call(this,id,p,cancelled);};
 P.cancel=function(){this.storyPointer=null;this.app?.storyGame?.cancel();return oldCancel?.call(this);};
 P.knowledge=function(){const a=this.app,c=a.knowledge;if(!c)return;const W=this.W,H=this.H;this.storyHeader('羽球笔记 · '+c.num,'鹅湾周六课',()=>a.quit());const x=PAD+29,w=W-PAD*2-58;this.text(c.title,x,99,30,ink,500);this.rect(x,121,51,3,accent,0);const h=H-204,tw=w-16;this.scrollArea('knowledge',x,146,tw,h,this.lines(c.text,tw,17).length*28,y=>this.wrap(c.text,x,y+15,tw,17,ink,28));this.storyButton('knowledge-next','记住了 · 继续',W-PAD-217,H-54,217,39,()=>a.finishKnowledge(),{primary:true});};
 P.inspect=function(){
  const a=this.app,v=a.activity;if(!v)return;
  const Y=this.YY,W=this.W,H=this.H,top=Math.max(65,this.capB+7),fullW=W-PAD*2,h=H-top-16;
  this.storyHeader(v.step.title,`${Y.SCENES[v.step.scene].name} · 已发现 ${v.found.length} / ${v.step.items.length}`,()=>a.quit());
  const leftW=Math.round(fullW*.66), iw=Math.min(leftW,h*16/9), ih=iw*9/16, ix=PAD+(leftW-iw)/2, iy=top+(h-ih)/2;
  this.rect(PAD,top,leftW,h,night,5,'#9db9aa55');
  this.storyImage(v.step.scene,ix,iy,iw,ih);
  this.rect(ix,iy,iw,ih,'#07171c34',0);
  v.step.items.forEach((it,i)=>{
   const x=ix+iw*it.x,y=iy+ih*it.y,id='inspect-'+it.id,seen=v.found.includes(it.id),on=v.selected===it.id;
   if(on)this.circle(x,y,19,null,'#ffe0a69c',1.4);
   this.circle(x,y,13,seen?'#d4b781':'#13353bcc',on?'#fff1c9':'#ffe1a6',1.4);
   this.text(seen?'✓':String(i+1),x,y,12,seen?'#1e3935':'#ffeac5',850,'center');
   this.buttons.push({id,label:it.label,x:x-18,y:y-18,w:36,h:36,onClick:()=>a.inspectItem(it.id)});
  });
  const x=PAD+leftW+14,w=W-x-PAD,tx=x+17,tw=w-34;
  const item=v.step.items.find(it=>it.id===v.selected);
  this.rect(x,top,w,h,'#ecdcb6',5,'#faeac8');
  this.text(item?.label||'找到场景里的线索',tx,top+31,18,'#243b35',850,'left',tw);
  this.rect(tx,top+53,tw,1,'#a19771aa',0);
  const prose=item?.text||'点按发亮的记号，看看每件东西藏着什么。';
  this.scrollArea('inspect-clue',tx,top+66,tw,h-129,this.lines(prose,tw,15).length*23,yy=>this.wrap(prose,tx,yy+10,tw,15,'#344c40',23),{bleed:0,fade:false});
  this.storyButton('inspect-done','收好线索 →',tx,H-61,tw,37,()=>a.finishInspect(),{disabled:v.found.length!==v.step.items.length,primary:true,size:13});
 };
 P.storysetup=function(){
  const a=this.app,v=a.storySetup;if(!v)return;const Y=this.YY,W=this.W,H=this.H;this.storyHeader(v.relay?'排好棒次':'选好你的球拍',v.relay?'丢一分换下一棒 · 最多八棒 · 丁丁固定最后一棒':'最多携带两个主动技能，也可保留空位',()=>a.quit());
  const x=PAD,w=W*.42;this.text(v.relay?'按点击顺序加入接力':'这一场，由谁上场',x,80,16,ink,600);const tw=(w-12)/2;
  this.scrollArea('setup-actors',x,101,w,H-169,Math.ceil(v.ids.length/2)*43,y=>v.ids.forEach((id,i)=>this.storyButton('setup-'+id,(v.relay?(v.lineup.includes(id)?String(v.lineup.indexOf(id)+1)+' · ':''):'')+Y.charName(id),x+(i%2)*(tw+8),y+Math.floor(i/2)*43,tw,35,()=>v.relay?a.setupRelay(id):a.setupActor(id),{on:v.relay?v.lineup.includes(id):v.actor===id,disabled:v.relay&&id==='dingding',size:12})));
  const rx=x+w+24,rw=W-rx-PAD,id=v.actor,g=Y.Profile.storyGear(id);this.text(v.relay?'最后一棒 · 丁丁':Y.charName(id),rx,82,23,ink,500);
  if(v.relay){[...v.lineup,'dingding'].forEach((id,i)=>this.text((i+1)+'. '+Y.charName(id),rx+Math.floor(i/4)*(rw/2),121+i%4*29,16,ink,500,'left',rw/2-12));this.text('前半场先取五分，再接住最后两分。',rx,270,11,muted,500,'left',rw);}else{
   [['racket','球拍'],['string','球线'],['shoe','球鞋'],['tension','磅数']].forEach(([cat,label],i)=>this.storyButton('setup-gear-'+cat,label+'  '+(cat==='tension'?g.tension+' 磅':Y.gear(g[cat]).name),rx,108+i*39,rw,33,()=>a.setupGear(cat),{size:12}));const kit=Y.Profile.kit(id);this.storyButton('setup-kit',Y.kitNames(kit),rx,268,rw,37,()=>this.openKitPicker({char:id,kit,onDone:next=>Y.Profile.setKit(id,next)}),{on:true,size:12});
  }
  this.storyButton('setup-done',v.step.t==='loadout'?'配好了 · 继续':'进入羽场 →',W-PAD-220,H-53,220,39,()=>a.finishStorySetup(),{primary:true,size:14});
 };
 P.journal=function(){
  const a=this.app,Y=this.YY,W=this.W,H=this.H,save=Y.Profile.d.campaign,tab=a.journalTab||'feathers';this.storyHeader('羽毛册',`${save.feathers.length} 个记号 · 最后一根，留给说出口的话`,()=>a.back());
  [['feathers','十六根羽毛'],['clues','夏天的旧物'],['gallery','显影相册']].forEach(([id,label],i)=>this.storyButton('journal-'+id,label,PAD+i*126,64,118,30,()=>{a.journalTab=id;},{on:tab===id,size:12}));
  if(tab==='feathers'){
   const cw=(W-PAD*2-7*8)/8,ch=(H-166)/2;Y.FEATHER_PEOPLE.forEach(([id,symbol,stage],i)=>{const x=PAD+i%8*(cw+8),y=106+Math.floor(i/8)*(ch+6),on=id!=='dingding'&&save.feathers.includes(id);this.rect(x,y,cw,ch,on?'#3b5c74':'#263f58',8,on?'#d9b96f88':'#8c967355',1);const g=this.g,cx=x+cw/2,cy=y+ch*.39,k=Math.min(cw*.18,ch*.21);g.save();g.translate(cx,cy);g.rotate(.42);g.beginPath();g.moveTo(0,k*1.6);g.quadraticCurveTo(-k*1.15,0,-k*.4,-k*1.5);g.quadraticCurveTo(k*.8,-k*2.1,k*.7,-k*.3);g.quadraticCurveTo(k*1.2,k*.7,0,k*1.6);g.fillStyle=on?'#f1e4c4':'#49563e';g.fill();g.strokeStyle=on?'#ffd078':'#87906a';g.lineWidth=1;g.stroke();g.beginPath();g.moveTo(0,k*2);g.lineTo(0,-k*1.4);g.stroke();g.restore();if(on)this.roundPortrait(id,cx,cy,Math.min(cw*.29,ch*.25),Y.lookOf(id).shirt,1.5);this.text(id==='dingding'?'留 白':on?Y.charName(id):'·',cx,y+ch-27,12,on?ink:muted,500,'center',cw-7);if(on)this.text(symbol,cx,y+ch-10,8.5,muted,500,'center',cw-6);this.buttons.push({id:'feather-'+id,x,y,w:cw,h:ch,onClick:()=>{if(on){const st=Y.stage(stage);if(st)a.message(Y.charName(id)+' · '+symbol,st.title+'\n'+st.desc,'journal');}},disabled:!on});});
  }else if(tab==='gallery'){
   const ids=Object.keys(Y.STORY_CGS),cw=(W-PAD*2-24)/3,rh=cw*.59+31,top=107,h=H-165;
   this.scrollArea('cg-gallery',PAD,top,W-PAD*2,h,Math.ceil(ids.length/3)*rh,y=>ids.forEach((id,i)=>{
    const x=PAD+i%3*(cw+12),yy=y+Math.floor(i/3)*rh;
    if(yy>=top+h||yy+rh<=top)return;
    const on=save.gallery.includes(id);
    if(on)this.storyImage(id,x,yy,cw,cw*.5625);else this.rect(x,yy,cw,cw*.5625,'#263f58',2);
    this.text(on?Y.STORY_CGS[id].name:'尚未显影',x+2,yy+cw*.5625+15,11,muted,500,'left',cw-4);
   }));
  }else{
   const items=Y.STAGES.flatMap(st=>st.steps.flatMap(s=>s.items||[])).filter(it=>save.clues.includes(it.clue)),tw=W-PAD*2-24,text=items.map(it=>it.label+'\n'+it.text).join('\n\n')||'没有人催你读。留意身边的旧物，慢慢看。';this.scrollArea('journal-clues',PAD+12,112,tw,H-167,this.lines(text,tw,15).length*24,y=>this.wrap(text,PAD+12,y+10,tw,15,ink,24));
  }
  const cp=save.checkpoint;this.storyButton('journal-return',cp?'继续上次 · '+(Y.stage(cp.stage)?.title||''):'回到故事地图',W-PAD-217,H-44,217,32,()=>cp?a.resumeStoryCheckpoint():a.show('story'),{primary:true,size:12});
 };
 const oldHero=P.storyHero;
 const controls=P.drawControls;
 P.drawControls=function(...args){controls.apply(this,args);const runtime=this.app.match?.story;if(!args[1]&&runtime){for(const b of this.controls)if(b.player===0&&(runtime.fear&&b.action==='smash'||runtime.relayPhase==='truth'&&['skill','skill2'].includes(b.action))){this.circle(b.x,b.y,b.r+1,'#263228fa','#8b9876',1);this.text(runtime.fear?'别输':'锁定',b.x,b.y,12,'#c8ceae',500,'center');}if(runtime.step.training)this.storyButton('story-kit','轮换技能',PAD+43,11,91,31,()=>this.app.cycleStorySkills(),{size:11});if(runtime.progressReady)this.storyButton('story-progress','三分已得 · 继续故事',PAD+43,11,165,31,()=>this.app.continueStoryExhibition(),{size:11});}};
 P.storyOverlayHit=function(p){return !this.app.screen&&this.buttons.some(b=>['story-kit','story-progress'].includes(b.id)&&this.contains(b,p));};
 P.storyOutcome=function(scene,title,stars){
  const g=this.g,w=this.W-2*PAD,y=Math.max(65,this.capB+7),h=this.H-y-68,art=Math.min(396,w*.45);
  this.rect(PAD,y,w,h,'#183138',10,'#8baba15c');
  g.save();this.YY.rr(g,PAD,y,art,h,10);g.clip();
  if(scene)this.storyImage(scene,PAD,y,art,h);
  this.rect(PAD,y,art,h,this.grad(0,y,0,y+h,[[0,'#142c3440'],[.56,'#152c363f'],[1,'#10232cfc']]),0);
  this.rect(PAD+10,y+10,art-20,h-20,null,5,'#e3c69b55');
  this.text(title,PAD+21,y+h-30,23,'#ffefd1',850,'left',art-44);
  for(let i=0;i<3;i++)this.icon('star',PAD+30+i*28,y+h-65,17,i<stars?C.gold:'#acbcb478');
  g.restore();
  return {x:PAD+art+21,y,w:w-art-39,h};
 };
 P.step=function(){
  const a=this.app,r=a.stepRes;if(!r)return;
  const st=a.story?.st,y=this.H-54,bw=(this.W-2*PAD-24)/3;
  this.storyHeader(r.win?'这一段，完成了':r.canContinue?'可以继续故事':'再接一次','',()=>a.quit());
  const pane=this.storyOutcome(st?.chapter?.scene,st?.title||'十六根羽毛',r.stars);
  this.fitWrap(r.main,pane.x,pane.y+28,pane.w,48,'#fff0d2',{size:18,min:14,weight:800});
  r.goals.slice(0,3).forEach((goal,i)=>{
   const cy=pane.y+80+i*35,color=goal.ok?C.green:'#92aba9';
   this.circle(pane.x+6,cy,8,this.alpha(color,.16));
   this.icon(goal.ok?'check':'target',pane.x+6,cy,10,color);
   this.text(goal.text,pane.x+21,cy,13.5,goal.ok?ink:muted,650,'left',pane.w-21);
  });
  this.storyButton('retry-step','再来一次',PAD,y,bw,39,()=>a.stepRetry());
  this.storyButton('exit-step','故事地图',PAD+bw+12,y,bw,39,()=>a.quit());
  this.storyButton('continue-step','继续故事',PAD+2*(bw+12),y,bw,39,()=>a.stepContinue(),{primary:true,disabled:!(r.win||r.canContinue)});
 };
 P.clear=function(){
  const a=this.app,r=a.clearResult;if(!r)return;
  this.storyHeader('收好这一页','',()=>a.show('story'));
  this.recommendButton(this.capL-105,10,{w:100,h:33,highlight:r.stars>=3||!a.clearNextId});
  const p=this.storyOutcome(r.scene,r.title,r.stars),y=this.H-54;
  this.text(r.rewards.length?'本页收获':'故事进度已保存',p.x,p.y+30,18,'#f8e4c1',850);
  const rewards=r.rewards.map(item=>(item.isNew?'新获得 · ':'')+item.name).join('\n')||'这一页已收进羽毛册。';
  this.scrollArea('summer-rewards',p.x,p.y+51,p.w,p.h-65,this.lines(rewards,p.w,15).length*25,
    yy=>this.wrap(rewards,p.x,yy+12,p.w,15,ink,25));
  this.storyButton('map','返回故事地图',PAD,y,176,39,()=>a.show('story'));
  this.storyButton('next',a.clearNextId?'下一段 →':'翻开羽毛册',this.W-PAD-195,y,195,39,
    ()=>a.clearNextId?a.clearNext():a.show('journal'),{primary:true});
 };
 P.storyHero=oldHero;
};
