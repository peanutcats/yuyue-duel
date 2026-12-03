'use strict';

const { spirit } = require('./guide-art');
const { ROUTE } = require('./onboarding');

const chapters = [
  { name:'步法', title:'先打几拍', action:'跟毛毛热身', lines:[
    '我是毛毛。跟我练几拍，就能上场打球啦！',
    '走到青色脚印再松手，站稳就能恢复体力。',
  ] },
  { name:'发接球', title:'来打个回合', action:'练习发接球', lines:[
    '脚步够稳了。来试试短发球、接球和跳杀！',
    '球落在对方场内就得分。吊球放网前，高远压后场。',
  ] },
  { name:'角色技能', title:'把球打出折线', action:'试试折线回击', lines:[
    '回球能攒能量。借小红的招式，让下一拍拐个弯！',
    '每位球友都有专属招式，赛前最多带两个主动技能。',
  ] },
  { title:'可以上场了！', action:'打 7 分简单赛', lines:[
    '你会接球，也打出过跳杀和折线。来和电脑切磋几拍？',
    '对手站得深时试试吊球。长短交替，容易等到进攻机会。',
  ] },
];

const destinations = [
  { id:'battle', label:'自由对战', sub:'2D / 3D 人机', icon:'racket', action:'去选对手', line:'选个电脑对手，也能切换到 3D 球场。' },
  { id:'story', label:'故事模式', sub:'鹅湾夏日 · 剧情', icon:'book', action:'去鹅湾', line:'在鹅湾认识球友，打比赛、玩小游戏，解锁后续章节。' },
  { id:'friend', label:'联机对决', sub:'在线匹配 · 同屏', icon:'users', action:'去约球', line:'可以用房间码约好友、匹配真人，也能两人同屏打。' },
  { id:'academy', label:'羽球课堂', sub:'分项进阶 · 角色试招', icon:'spark', action:'去课堂', line:'练甜点击球、体力分配，或选一位球友单独试招。' },
  { id:'practice', label:'训练场', sub:'自定义发球机', icon:'target', action:'去训练', line:'自己调发球机的速度和落点，也能试用全部角色。' },
  { id:'team', label:'角色装备', sub:'球友 · 专属招式', icon:'shirt', action:'去看球友', line:'每位球友都有自己的被动和招式，先挑一种喜欢的球风。' },
  { id:'gear', label:'器械库', sub:'球拍 · 球线 · 球鞋', icon:'gear', action:'去看器械', line:'换球拍、调磅数、换球鞋，都能改变球场上的手感。' },
  { id:'account', label:'个人资料', sub:'战绩 · 成就 · 云存档', icon:'trophy', action:'去看资料', line:'在这里查战绩和球馆印记，也能登录微信同步进度。' },
];

const mint = '#a5e5bd';
const paper = '#f3e6c9';
const ink = '#223d35';

module.exports=function install(UI,C,PAD){
  const P=UI.prototype;

  P.courtGuide = function () {
    const a = this.app, g = this.g, { W, H } = this;
    const w = Math.min(W - 2 * PAD, 1020), x = (W - w) / 2;
    const y = Math.max(59, this.capB + 8, (H - 318) * .55), h = Math.min(344, H - y - 15);
    const left = Math.round((w - 14) * .45);
    g.fillStyle = this.grad(x, 0, W, H, [[0,'#091c20bd'], [.46,'#0c25249f'], [1,'#07161bed']]);
    g.fillRect(-this.originX / this.scale, -this.originY / this.scale, this.v.W / this.scale, this.v.H / this.scale);
    this.header('新手指引', '', () => a.leaveOnboarding());
    this.guideWelcome(x, y, left, h);
    this.guideDirectory(x + left + 14, y, w - left - 14, h);
  };

  P.guideWelcome = function (x, y, w, h) {
    const a = this.app, g = this.g, { stage, step } = a.guideState.route;
    const scene = chapters[stage], complete = stage === ROUTE.length;
    const spoke = this.now - a.guideSpokeAt < .6;
    const inset = 16, footer = y + h - 54, routeY = footer - 45;
    const figureX = x + w * .222, figureY = (y + 58 + routeY - 12) / 2, figureSize = Math.min(125, w * .38, h * .41);
    const talk = { x:x + 8, y:y + 59, w:w * .42 - 9, h:routeY - y - 63 };
    const speechX = x + w * .42, speechY = y + 68, speechW = w - (speechX - x) - inset;
    const speechH = Math.min(110, routeY - speechY - 14);

    this.rect(x,y,w,h,this.grad(x,y,x+w,y+h,[[0,'#193b35e8'],[.58,'#14322bcf'],[1,'#102521fa']]),9,'#88c5ab72');
    this.rect(x+inset,y+1,68,2,mint,1);
    this.text(scene.title,x+inset,y+34,28,C.text,900,'left',w-inset*2);

    // Court lines and the light under 毛毛 tie the conversation to the live court.
    const floor = figureY + figureSize * .34;
    g.save();
    g.strokeStyle = '#c1e3be25'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x+15,floor+13); g.lineTo(x+w-18,floor+13);
    g.moveTo(figureX+8,floor-42); g.lineTo(x+9,floor+20);
    g.moveTo(figureX+36,floor-42); g.lineTo(figureX+54,floor+20); g.stroke();
    const glow = g.createRadialGradient(figureX,figureY,0,figureX,figureY,figureSize*.54);
    glow.addColorStop(0,'#b1e9b643'); glow.addColorStop(1,'#b1e9b600');
    g.fillStyle = glow;
    g.fillRect(figureX-figureSize*.6,figureY-figureSize*.6,figureSize*1.2,figureSize*1.2);
    g.beginPath(); g.ellipse(figureX,floor,figureSize*.40,9,0,0,Math.PI*2);
    g.fillStyle = '#091a17a0'; g.fill();
    g.strokeStyle = spoke ? C.gold : '#b0eed18a'; g.stroke();
    spirit(g,figureX,figureY-7,figureSize,this.now,complete?'happy':spoke?'talk':'ready');
    g.restore();
    const talkLabelY = routeY - 18;
    this.rect(figureX-38,talkLabelY-12,76,24,this.isPressed('guide-coach')?'#59745a':'#102d26',5,'#9dcfa579');
    this.text('聊聊',figureX+6,talkLabelY,13,mint,750,'center');
    this.icon('help',figureX-21,talkLabelY,12,mint);
    this.buttons.push({ id:'guide-coach', ...talk, onClick:() => {
      a.guideLine = (a.guideLine + 1) % scene.lines.length;
      a.guideSpokeAt = this.now;
    } });

    g.fillStyle = paper;
    g.beginPath(); g.moveTo(speechX+2,speechY+18); g.lineTo(speechX-8,speechY+27); g.lineTo(speechX+2,speechY+34); g.fill();
    this.rect(speechX,speechY,speechW,speechH,paper,7);
    this.text('毛毛',speechX+12,speechY+16,13,ink,900);
    this.rect(speechX+12,speechY+27,speechW-24,1,'#48675137',0);
    this.fitWrap(scene.lines[a.guideLine || 0],speechX+12,speechY+41,speechW-24,speechH-33,ink,{size:14,min:12,weight:650,lead:1.26});

    const gap = 5, itemW = (w-inset*2-gap*2)/3;
    ROUTE.forEach((lesson,i)=>{
      const bx = x + inset + i * (itemW + gap), done = i < stage, current = i === stage;
      const color = done ? mint : current ? C.gold : '#afc7bd';
      this.rect(bx,routeY,itemW,29,current?'#315445':'#122c28',4,current?'#e8c077a8':'#71978753');
      this.icon(done?'check':lesson.icon,bx+12,routeY+14.5,11,color);
      this.text(chapters[i].name,bx+23,routeY+15,11.6,color,750,'left',itemW-26);
    });
    if (a.guideAward) this.text('获得印记 · '+a.guideAward,x+w-inset,routeY-10,11,C.gold,750,'right',w*.56);
    const mainW = Math.round((w-inset*2) * .63), by = footer;
    this.button('guide-start',step ? '继续'+chapters[stage].name : scene.action,x+inset,by,mainW,42,
      ()=>a.resumeOnboarding(),{primary:true,icon:complete?'racket':'play',size:14.5,radius:6});
    const secondary = complete ? '重练' : a.onboardingBack==='help' ? '返回说明' : '先去大厅';
    this.button(complete?'guide-replay':'guide-skip',secondary,x+inset+mainW+7,by,w-inset*2-mainW-7,42,
      ()=>complete?a.replayOnboarding():a.leaveOnboarding(),{size:12.5,radius:6});
  };

  P.guideDirectory = function (x, y, w, h) {
    const a = this.app, inset = 13;
    const selected = destinations.find(place => place.id === a.guideDestination) || destinations[0];
    this.rect(x,y,w,h,this.grad(x,y,x+w,y+h,[[0,'#203d3af2'],[1,'#112625f5']]),9,'#88c5ab55');
    this.text('球馆导览',x+inset,y+24,20,C.text,850);
    this.text('选一处问毛毛',x+w-inset,y+25,11.5,'#bfd0c1',600,'right');
    const gap = 6, cardW = (w - 2 * inset - gap) / 2;
    const row = Math.min(49,(h - 109) / 4), top = y + 44;
    destinations.forEach((place,i)=>{
      const bx = x+inset+i%2*(cardW+gap), by = top+Math.floor(i/2)*row;
      const id = 'guide-module-'+place.id, on = place===selected, cy = by+(row-4)/2;
      const color = on ? mint : '#a4c5b7';
      this.rect(bx,by,cardW,row-4,on?'#355c4a':this.isPressed(id)?'#2c4840':'#1b3331',5,on?'#a9e3bca0':'#83b4a13e');
      if (on) this.rect(bx+1,by+8,2,row-20,mint,1);
      this.icon(place.icon,bx+18,cy,17,color);
      this.text(place.label,bx+33,cy-7,15,C.text,850,'left',cardW-40);
      this.text(place.sub,bx+33,cy+9,11.5,on?'#d1ead7':'#b0c8bd',600,'left',cardW-40);
      this.buttons.push({id,x:bx,y:by,w:cardW,h:row-4,onClick:()=>{a.guideDestination=place.id;}});
    });
    const by = y+h-54, bw = 104;
    this.rect(x+inset,by-5,w-2*inset,1,'#98c5b164',0);
    this.fitWrap(selected.line,x+inset,by+11,w-bw-inset*2-14,42,'#dcf0e2',{size:13.2,min:12,lead:1.24,weight:650});
    this.button('guide-visit',selected.action,x+w-inset-bw,by,bw,42,()=>{
      if (selected.id==='academy') a.openGuideClassroom();
      else if (selected.id==='gear') a.openArmory(null,'courtGuide');
      else a.show(selected.id);
    },{icon:'next',size:12.8,radius:6});
  };

  const layout=P.layoutControls,controls=P.drawControls,rects=P.controlRects;
  P.layoutControls=function(){
    layout.call(this);const a=this.app,pr=a.practice;
    if(!a.academy||a.academy.skill)return;
    this.controls=this.controls.filter(b=>b.dir||b.stick?pr.moveEnabled:pr.actions.includes(b.action));
    a.input.setControls(this.controls);
  };
  P.academyHudLayout=function(){
    const x=PAD+45,y=8,w=Math.min(655,this.capL-x-8),h=62;
    const speed={x:x+w-64,y:y+5,w:60,h:50};
    return {x,y,w,h,speed,coach:{x:x+6,y:speed.y,w:59,h:50}};
  };
  P.academyOverlayHit=function(p){
    return !!this.app.academy&&!this.app.screen&&this.buttons.some(b=>['academy-slow','academy-coach'].includes(b.id)&&this.contains(b,p,8));
  };
  P.controlRects=function(){
    const out=rects.call(this);
    if(this.app.academy&&!this.app.screen)out.push(this.screenRect(this.academyHudLayout()));
    return out;
  };
  P.drawControls=function(...args){
    controls.apply(this,args);
    const a=this.app,run=a.academy;if(!run||args[1])return;
    const pr=a.practice,m=a.match,p=m.players[0],Y=this.YY;
    const {x,y,w,h,speed,coach}=this.academyHudLayout();
    let prompt;
    if(run.skill){
      const sk=Y.SKILLS[run.skill],guide=Y.skillGuide(run.skill),state=Y.skillState(m,p,run.skill);
      if(sk.portraitSkill&&!Y.sketchPhoto(m,p))prompt={text:'等陪练移动或挥拍，点「写生」记录动作。',key:'sketch'};
      else if(sk.portraitSkill)prompt={text:state.label+' · '+guide.steps[1],key:state.canAct?'skill':null};
      else if(run.cast)prompt={text:'技能已生效，亲手把球打进对方界内。'};
      else if(!state.canAct)prompt={text:guide.steps[0]+' · '+(state.label||'等待施放时机')};
      else prompt={text:guide.steps[0]+'，使用「'+sk.name+'」。',key:'skill'};
    }else prompt=pr.prompt();
    const waiting=pr.gate||pr.phase==='assist', feedback=pr.phase==='feedback';
    const color=feedback?(pr.retry?C.orange:mint):waiting?C.gold:mint;
    const g=this.g,b=m.shuttle;
    const ball=b.live&&(m.courtMode==='3d'&&a.R.court3D?a.R.court3D.project(b.x,b.y,b.z):a.R.screenPoint(b.x,b.y));
    const pt=ball&&this.point(ball.x,ball.y);
    g.save();if(!waiting&&pt&&this.contains({x,y,w,h},pt,12))g.globalAlpha*=.28;
    this.rect(x,y,w,h,this.grad(x,y,x+w,y+h,[[0,'#214037'],[1,'#102a2a']]),8,this.alpha(color,.65));
    const photo=run.skill?Y.SkillFX.sketchPage(a.R,g,m,{meterFor:[0]},x+9,y+4,94,h-8):0;
    const left=x+(photo?17+photo:76),edge=speed.x-10,inner=edge-left;
    const status=run.skill?run.lesson.name:(pr.ok+1)+' / '+run.lesson.steps.length+'　'+pr.title;
    const outcome=feedback?(pr.retry?'再试一球':'通过'):pr.gate==='position'?'等你就位':waiting?(b.live?'来球定格':'等你操作'):'';
    const stam=['stamina','footwork'].includes(run.id),energy=['energy','placement'].includes(run.id)||run.skill;
    const metric=stam?'体力 '+Math.floor(p.stamina):energy?'能量 '+Math.floor(p.energy):'';
    const outcomeW=outcome?this.measure(outcome,11,800)+11:0;
    this.text(status,left,y+13,11.8,color,800,'left',inner-outcomeW-(metric?58:0));
    if(outcome)this.text(outcome,edge-(metric?58:0),y+13,11,color,800,'right',outcomeW);
    if(metric)this.text(metric,edge,y+13,11.3,C.goldHi,750,'right',55);
    if(!run.skill){
      const n=run.lesson.steps.length, width=(inner-(n-1)*4)/n;
      run.lesson.steps.forEach((_,i)=>this.rect(left+i*(width+4),y+24,width,1.5,
        i<pr.ok||feedback&&!pr.retry&&i===pr.ok?mint:i===pr.ok?C.gold:'#49675a',1));
    }
    const content=pr.coachFor>0?pr.coachTip:prompt.text;
    this.fitWrap(content,left,y+36,inner,31,C.text,{size:14.5,min:12,weight:750,lead:1.14});
    g.restore();
    if(!photo){
      const mood=feedback?(pr.retry?'care':'happy'):pr.coachFor>0?'talk':'ready';
      const tint=pr.coachFor>0?paper:mint;
      this.rect(coach.x,coach.y,coach.w,coach.h,this.isPressed('academy-coach')?'#496856':'#18342d',6,this.alpha(tint,.46));
      spirit(g,coach.x+coach.w/2,coach.y+19,35,this.now,mood);
      const label=run.skill?'毛毛':pr.freeTiming?'跟练':'问毛毛';
      this.text(label,coach.x+coach.w/2,coach.y+41,10.8,tint,800,'center',coach.w-4);
      if(!run.skill)this.buttons.push({id:'academy-coach',...coach,onClick:()=>pr.askCoach(),disabled:feedback});
    }
    this.button('academy-slow','',speed.x,speed.y,speed.w,speed.h,()=>{run.slow=!run.slow;},{selected:run.slow,radius:6,top:'#2d4e44',bottom:'#172f29'});
    this.text('速度',speed.x+speed.w/2,speed.y+14,10.4,run.slow?C.gold:mint,700,'center');
    this.text(run.slow?'0.65×':'1×',speed.x+speed.w/2,speed.y+33,14.5,C.text,850,'center');
    for(const b of this.controls){
      if(!(prompt.axis&&b.stick||prompt.key&&b.action===prompt.key||prompt.direction&&(b.stick||b.dir===prompt.direction)))continue;
      const cx=b.stick?b.x+(prompt.direction||0)*b.r*.58:b.x,cy=b.y-(prompt.axis?b.r*.48:0),r=b.stick?b.r*.46:b.r;
      this.circle(cx,cy,r+4,null,C.gold,2);
      const gesture=pr.gesture;
      const dx=gesture?.dx||0,dy=gesture?.dy??1;
      const distance=r+13+Math.sin(this.now*5)*2;
      const tx=Y.clamp(cx+dx*distance,12,this.W-12),ty=Y.clamp(cy+(gesture?dy:-1)*distance,72,this.H-12);
      g.save();
      if(gesture){
        g.globalAlpha=.72;g.strokeStyle=C.gold;g.lineWidth=2;g.setLineDash([3,4]);
        g.beginPath();g.moveTo(cx+dx*(r*.49),cy+dy*(r*.49));g.lineTo(tx,ty);g.stroke();g.setLineDash([]);
      }
      g.translate(tx,ty);g.rotate(Math.atan2(gesture?dy:1,dx)-Math.PI/2);
      g.beginPath();g.moveTo(-6,-5);g.lineTo(6,-5);g.lineTo(0,3);g.closePath();g.fillStyle=C.gold;g.fill();g.restore();
    }
  };
};
