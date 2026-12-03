'use strict';

const { titles } = require('./court-lessons');
const { courtDiagram, floodlight, light, shotStepColors } = require('./academy-art');
const { spirit } = require('./guide-art');

const TABS = [['core','入门'],['advanced','进阶'],['heroes','角色试招'],['practice','专项']];
const NOTES = {
  move:'先走到脚印，再松手站稳。', serve:'看头顶力度条，用「吊球」发短球，用「高远」发长球。',
  shots:'先打深，再放短。高球来了就跳杀！', return:'盯住脚印，先到位，再出拍。',
  timing:'先跟我打一球，再自己找甜点。', stamina:'落地休息一下，体力会回来。',
  energy:'每次亲手回球，都会攒一点能量。', footwork:'体力不够时，用吊球赢一点回位时间。',
  placement:'第二扇星门免费，记得放到网的另一边。', rallyPlan:'先后场，再网前，等对手挑高。',
  spatial:'试试沿着边线横移，拉开回球角度。',
};
const SPECIALTIES = [
  ['receive','target'],['clear','up'],['drop','down'],['net','spark'],['smash','bolt'],
];

function plate(ui, x, y, w, h, color, draw) {
  const g = ui.g;
  g.save();
  ui.bladePath(x,y,w,h,0,21);
  g.fillStyle = ui.grad(x,y,x+w*.82,y+h,[[0,'#243e3c'],[.54,'#152b32'],[1,'#101b29']]);
  g.fill();
  g.clip();
  floodlight(ui,x,y,w,h,color);
  draw();
  g.restore();

  ui.bladePath(x,y,w,h,0,21);
  g.strokeStyle = ui.grad(x,y,x+w,y+h,[
    [0,ui.alpha(color,.66)],[.43,ui.alpha(color,.23)],[1,'rgba(151,202,225,.14)'],
  ]);
  g.lineWidth = 1;
  g.stroke();
  ui.rect(x,y,3,45,ui.grad(x,y,x,y+45,[[0,color],[1,ui.alpha(color,0)]]),0);
}

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  P.academy = function () {
    if (this.characterPicker || this.info) return;
    const a = this.app, tab = a.academyTab || 'core';
    const top = Math.max(64,this.capB+6), bottom = this.H-16, width = this.W-2*PAD;
    const color = tab === 'advanced' ? C.cyan : '#eac98a';
    this.rect(0,0,this.W,this.H,this.grad(0,0,this.W,this.H,[[0,'#132b28d9'],[.62,'#10232dd9'],[1,'#121b2be9']]),0);
    this.header('羽球课堂','',()=>a.show(a.academyBack || 'battle'));
    const navX = PAD+176, navW = Math.min(408,this.capL-navX-5), tw = navW/TABS.length;
    this.rect(navX,10,navW,38,'#10242c',8,'#728f8244');
    TABS.forEach(([id,label],i)=>{
      const x = navX+i*tw, on = id === tab, bid = 'academy-tab-'+id;
      if (on || this.isPressed(bid)) {
        this.rect(x+3,13,tw-6,32,on?'#e8d5a8':'#284641',6);
      }
      this.text(label,x+tw/2,29,14,on ? '#243c36' : '#c0d5cc',on ? 850 : 650,'center',tw-12);
      this.buttons.push({id:bid,x,y:9,w:tw,h:42,onClick:()=>{
        a.academyTab = id;
        a.academyPick = null;
        a.suggestedLesson = null;
      }});
    });
    if (tab === 'heroes') return this.academyHeroesPage(top,bottom,width);
    if (tab === 'practice') return this.academySpecialtiesPage(top,width);
    this.academyLessonsPage(tab,top,bottom,width,color);
  };

  P.academyLessonsPage = function (tab, top, bottom, width, color) {
    const a = this.app, Y = this.YY, advanced = tab === 'advanced';
    const series = a.academyLessons.filter(l=>!!l.advanced === advanced);
    const done = Y.Journey.data.lessons, checkpoints = a.guideState.steps;
    const lesson = series.find(l=>l.id===a.academyPick) || series.find(l=>!done[l.id]) || series[0];
    const resume = checkpoints[lesson.id], count = series.filter(l=>done[l.id]).length;
    const w = Math.round(width*.63)-9, rail = PAD+w+18, rw = width-w-18;
    const h = bottom-top, footer = bottom-59, artTop = top+64, coachY = footer-38;

    plate(this,PAD,top,w,h,color,()=>{
      const g=this.g, t=this.now;
      g.save();
      g.strokeStyle='#adcfba23'; g.lineWidth=1;
      for (let x=PAD+25;x<PAD+w+80;x+=30) {
        g.beginPath(); g.moveTo(x,artTop); g.lineTo(x-61,coachY); g.stroke();
      }
      g.restore();
      this.rect(PAD+14,artTop,w-28,coachY-artTop-4,'#12282e72',10,'#80af9b35');
      courtDiagram(this,lesson.id,PAD+12,artTop+1,w-24,coachY-artTop-5);
      this.rect(PAD,footer,w,59,'#10242d',0);
      this.rect(PAD+15,footer,w-31,1,this.alpha(color,.41),0);
      this.rect(PAD+14,coachY+2,w-28,31,'#dce8cb',6);
      spirit(g,PAD+37,coachY+19,37,t,'ready');
      this.text('毛毛',PAD+58,coachY+18,13,'#346259',850);
      this.text(NOTES[lesson.id],PAD+99,coachY+18,12.9,'#203c3b',650,'left',w-117);
    });
    this.circle(PAD+31,top+30,18,'#b9dcc21a','#8fbba864');
    this.icon(lesson.icon,PAD+31,top+30,20,color);
    this.text(lesson.name,PAD+58,top+24,25,'#fff3d8',900,'left',w-76);
    this.text(lesson.goal,PAD+58,top+48,12.3,'#c9dfd2',600,'left',w-74);

    const bw = Math.min(160,Math.round(w*.38)), bx = PAD+w-bw-15, by = footer+9;
    const stepGap = 15, stepY = footer+29-(lesson.steps.length-1)*stepGap/2;
    lesson.steps.forEach((step,i)=>{
      const cy = stepY+i*stepGap, completed = resume == null ? done[lesson.id] : i<resume;
      const current = resume === i, tint = shotStepColors[step] || color;
      this.circle(PAD+25,cy,6.5,completed ? this.alpha(C.green,.13) : '#101f33',this.alpha(completed ? C.green : tint,.55));
      if (completed) this.icon('check',PAD+25,cy,8,C.green);
      else if (current) this.circle(PAD+25,cy,2.6,tint);
      else this.text(i+1,PAD+25,cy,8.5,tint,850,'center');
      this.text(titles[step],PAD+38,cy,11.6,current ? tint : '#cee0d6',650,'left',bx-PAD-51);
    });
    this.button('academy-start',resume!=null ? '继续练习' : done[lesson.id] ? '重新练习' : '开始练习',
      bx,by,bw,42,()=>a.startLesson(lesson.id,resume ?? 0),{primary:true,icon:'play',size:15,radius:7});
    if (a.suggestedLesson === lesson.id) {
      this.rect(bx-2,by-2,bw+4,46,null,9,C.goldHi,1.6);
      this.icon('down',bx+bw/2,by-9+Math.sin(this.now*4)*2,12,C.gold);
    }

    this.rect(rail,top,rw,h,'#0b2229e0',10,'#72978a48');
    this.text('课程路线',rail+13,top+15,15,'#fff0cd',850,'left',rw-102);
    this.text(count+' / '+series.length+' 已完成',rail+rw-12,top+15,12,color,750,'right');
    const progressY = top+28, seg = (rw-24-(series.length-1)*4)/series.length;
    series.forEach((l,i)=>this.rect(rail+12+i*(seg+4),progressY,seg,2.5,done[l.id] ? color : '#304b4b',1.25));
    const y = top+41, end = advanced ? bottom-50 : bottom;
    const stride = Math.min(59,(end-y)/series.length), first = y+stride/2;
    this.rect(rail+22,first,1.2,stride*(series.length-1),this.alpha(color,.35),0);
    series.forEach((l,i)=>{
      const rowY = y+i*stride, cy = rowY+stride/2, id = 'lesson-'+l.id, on = l === lesson;
      const active = on || this.isPressed(id), finished = !!done[l.id];
      if (active) {
        const g = this.g;
        this.bladePath(rail+4,rowY+2,rw-8,stride-4,0,11);
        g.fillStyle = this.grad(rail,rowY,rail+rw,rowY,[[0,'#3d5747'],[1,'#24373b']]);
        g.fill();
        g.strokeStyle = this.alpha(color,on ? .68 : .30); g.lineWidth = 1; g.stroke();
      }
      this.circle(rail+23,cy,9,finished?'#315746':on?color:'#10262d',finished?C.green:this.alpha(color,.57));
      if (finished) this.icon('check',rail+23,cy,10,C.green);
      else this.text(i+1,rail+23,cy,10,on ? C.ink : C.sub,850,'center');
      this.icon(l.icon,rail+46,cy,14,on ? color : '#91b4ab');
      this.text(l.name,rail+59,cy,13.6,on ? C.text : '#d3e2da',on ? 850 : 650,'left',rw-89);
      if (checkpoints[l.id]!=null) this.icon('play',rail+rw-15,cy,10,color);
      else if (on) this.icon('next',rail+rw-15,cy,11,color);
      this.buttons.push({id,x:rail,y:rowY,w:rw,h:stride,onClick:()=>{
        a.academyPick = l.id;
        a.suggestedLesson = null;
      }});
    });
    if (advanced) this.button('academy-spatial-practice','3D 自由训练',rail+8,bottom-46,rw-16,38,
      ()=>a.openSpatialTraining(),{icon:'target',size:13,radius:7});
  };

  P.academyHeroesPage = function (top, bottom, width) {
    const a = this.app, Y = this.YY, g = this.g;
    const hero = Y.CHARS.find(c=>c.id===a.academyChar) || Y.char(a.myChar()), id = hero.id;
    const color = this.vibrantAccent(Y.lookOf(id).trim || Y.lookOf(id).shirt,C.cyan);
    const skill = hero.acts.includes(a.academySkill) ? a.academySkill : hero.acts[0];
    const sk = Y.SKILLS[skill], guide = Y.skillGuide(skill), done = Y.Journey.data.workshops;
    const w = Math.round(width*.35)-6, x = PAD+w+15, rw = width-w-15, h = bottom-top;
    const foot = bottom-60, center = PAD+w*.53;
    plate(this,PAD,top,w,h,color,()=>{
      light(this,PAD,top,w,h,center,foot-h*.29,w*.61,color,.21);
      g.save();
      g.translate(center,foot-h*.31);
      g.strokeStyle = this.alpha(color,.24); g.lineWidth = 1.1;
      const radius = Math.min(w*.34,h*.30);
      g.beginPath(); g.arc(0,0,radius,.10*Math.PI,1.86*Math.PI); g.stroke();
      g.beginPath(); g.arc(0,0,radius+6,1.10*Math.PI,1.80*Math.PI); g.stroke();
      g.restore();
      for (const [rx,ry,alpha] of [[.39,12,.23],[.26,7,.58]]) {
        g.beginPath(); g.ellipse(center,foot,w*rx,ry,0,0,Math.PI*2);
        g.fillStyle = 'rgba(5,13,24,.28)'; g.fill();
        g.strokeStyle = this.alpha(color,alpha); g.lineWidth = 1.2; g.stroke();
      }
      this.homeFigure(id,PAD+10,top+52,w-19,foot-top-52);
      this.rect(PAD,foot+17,w,43,this.grad(0,foot+17,0,bottom,[[0,'#09162255'],[1,'#091622e6']]),0);
    });
    this.text(Y.charName(id),PAD+15,top+24,22,C.text,900,'left',w-126);
    this.text(Y.characterRole(id),PAD+16,top+46,11.5,color,800);
    this.button('academy-choose-hero','换角色',PAD+w-113,top+12,89,37,()=>{
      this.openCharacterPicker({
        title:'选择试招角色',value:id,skillMode:'2d',showLoadout:false,onConfirm:next=>{
          a.academyChar = next;
          if (next !== id) {
            a.academySkill = null;
            this.academyPreview = null;
          }
        },
      });
    },{size:12,icon:'users',radius:7});
    this.button('academy-passive','被动 · '+Y.SKILLS[hero.passive].name,PAD+12,bottom-43,w-24,33,
      ()=>this.openSkillInfo(hero.passive,'2d'),{size:11.7,icon:'info',radius:6});

    const gap = 6, sw = (rw-gap*(hero.acts.length-1))/hero.acts.length;
    hero.acts.forEach((sid,i)=>{
      const bx = x+i*(sw+gap), on = sid === skill, entry = Y.SKILLS[sid], bid = 'workshop-pick-'+sid;
      const fill = on ? this.grad(bx,top,bx+sw,top+44,[[0,this.alpha(entry.color,.25)],[1,'#142c40']])
        : this.isPressed(bid) ? '#2a4358' : '#142638';
      this.rect(bx,top,sw,44,fill,6,on ? this.alpha(entry.color,.75) : C.hair);
      this.icon(sid,bx+19,top+22,22,entry.color);
      this.text(entry.name,bx+35,top+22,12,on ? C.text : C.sub,on ? 820 : 650,'left',sw-46);
      if (on) this.rect(bx+10,top+42,sw-20,2,entry.color,1);
      if (done[sid] && !on) this.circle(bx+sw-7,top+7,2.1,C.green);
      this.buttons.push({id:bid,x:bx,y:top,w:sw,h:44,onClick:()=>{a.academySkill=sid;}});
    });

    const stage = top+53, by = bottom-47, desc = by-34, video = stage+56;
    const videoX = x+11, videoW = rw-31, videoH = desc-video-12;
    plate(this,x,stage,rw,bottom-stage,sk.color,()=>{
      if (this.academyPreview?.skill !== skill) this.academyPreview = {skill,at:this.now};
      const time = this.now-this.academyPreview.at;
      this.skillMedallion(skill,x+30,stage+28,18);
      this.text(sk.name,x+56,stage+23,21,C.text,900,'left',rw-146);
      this.text(sk.cost+' 能量',x+56,stage+44,12,sk.color,750);
      this.text(done[skill] ? '已完成' : '待练习',x+rw-25,stage+24,11.5,done[skill] ? C.green : C.dim,700,'right');
      if (done[skill]) this.icon('check',x+rw-25-this.measure('已完成',11.5,700)-9,stage+24,10,C.green);
      this.rect(videoX,video,videoW,videoH,null,3,this.alpha(sk.color,.30));
      const view=this.workshopReplayView ||= new Y.SkillReplayView(),replay=view.load(skill,'2d');
      if(!this.info)view.draw(g,videoX+1,video+1,videoW-2,videoH-2,time,this.scale*this.app.R.dpr);
      const dw = videoW/3;
      for (let i=0;i<3;i++) this.rect(videoX+i*dw,desc-13,dw-3,2,
        i===replay.stage ? sk.color : this.alpha(sk.color,.18),1);
      this.fitWrap(guide.tactic || guide.steps.join(' → '),videoX+2,desc,videoW-4,31,C.sub,{size:12.2,min:11.2,lead:1.25,weight:600});
    });
    const startW = Math.min(154,rw*.47), infoW = Math.min(107,rw-startW-30);
    this.button('workshop-info-'+skill,'看回放',x+11,by,infoW,37,
      ()=>this.openSkillInfo(skill,'2d'),{size:12.5,icon:'eye',radius:6});
    this.button('workshop-'+skill,done[skill] ? '重新试招' : '开始试招',x+rw-startW-11,by,startW,37,
      ()=>a.startWorkshop(id,skill),{primary:true,size:14,icon:'target',radius:7});
  };

  P.skillMedallion = function (skill, x, y, r) {
    const sk = this.YY.SKILLS[skill];
    this.circle(x,y,r,this.grad(x-r,y-r,x+r,y+r,[[0,this.alpha(sk.color,.3)],[1,'#101e2f']]),
      this.alpha(sk.color,.58),1.2);
    this.icon(skill,x,y,r*1.3,sk.color);
  };

  P.academySpecialtiesPage = function (top, width) {
    const a = this.app, Y = this.YY, venueY = this.H-54, bottom = venueY-12;
    const w = Math.round(width*.58)-9, h = bottom-top, x = PAD+w+16, rw = width-w-16;
    plate(this,PAD,top,w,h,C.gold,()=>{
      courtDiagram(this,'tactics',PAD+12,top+58,w-24,h-110);
      this.icon('racket',PAD+26,top+27,21,C.gold);
      this.text(Y.DRILLS.tactics.name,PAD+45,top+28,24,'#fff3d8',900,'left',w-65);
      this.text('压后场 → 调网前 → 抓机会',PAD+16,top+54,12.5,'#d1e4d7',650,'left',w-32);
    });
    this.button('drill-tactics','练习三拍战术',PAD+w-173,bottom-47,158,38,
      ()=>a.startAcademySpecialty('tactics'),{primary:true,icon:'play',size:13,radius:7});

    this.rect(x,top,rw,h,'#10282ee8',10,'#83b1a05c');
    this.text('单项练习',x+13,top+18,15,'#fff0cd',850);
    const row=(h-35)/SPECIALTIES.length;
    SPECIALTIES.forEach(([id,icon],i)=>{
      const bx=x+8,by=top+32+row*i,bw=rw-16,cy=by+row/2;
      const pressed = this.isPressed('drill-'+id);
      const color=shotStepColors[id]||C.gold;
      if(pressed)this.rect(bx,by+1,bw,row-2,'#2c4c46',5);
      if(i>0)this.rect(bx+28,by,bw-32,1,'#8db5aa36',0);
      this.circle(bx+13,cy,9,this.alpha(color,.15));
      this.icon(icon,bx+13,cy,13,color);
      this.text(Y.DRILLS[id].name,bx+30,cy,13.8,'#e5eee5',750,'left',bw-114);
      courtDiagram(this,id,bx+bw-84,by,63,row-2,false);
      this.icon('next',bx+bw-10,cy,10,'#b9cda4');
      this.buttons.push({id:'drill-'+id,x:bx,y:by,w:bw,h:row,onClick:()=>a.startAcademySpecialty(id)});
    });
    this.venues(venueY);
  };

  P.academyComplete = function () {
    const a = this.app, r = a.academyResult;
    if (!r) return;
    const next = a.academyFollowUp(r), w = Math.min(760,this.W-2*PAD), x = (this.W-w)/2;
    const y = Math.max(64,this.capB+6), foot = this.H-61, h = foot-y-12, inside = w*.50;
    const isBasicEnd = r.id === a.academyCore.at(-1).id, Y = this.YY;
    this.header(isBasicEnd ? '入门训练完成' : '练习完成','',()=>a.quit());
    plate(this,x,y,w,h,C.green,()=>{
      if (r.skill) {
        this.skillMedallion(r.skill,x+inside*.49,y+h*.48,Math.min(66,h*.35));
      } else {
        courtDiagram(this,r.id,x+8,y+14,inside-16,h-18,false);
        this.circle(x+inside*.17,y+h*.25,28,'#dedfb1','#94b5a0');
        spirit(this.g,x+inside*.17,y+h*.25,63,this.now,'happy');
      }
      this.rect(x+inside,y+16,1,h-32,this.alpha(C.green,.28),0);
      this.circle(x+inside+29,y+34,10,this.alpha(C.green,.15),C.green);
      this.icon('check',x+inside+29,y+34,11,C.green);
      this.text(r.name,x+inside+46,y+34,21,C.text,900,'left',w-inside-66);
      const goal = r.skill ? (Y.SKILLS[r.skill].portraitSkill ? '已触发本次写真技能' : '已释放技能并完成回球') : a.academy.lesson.goal;
      this.fitWrap(goal,x+inside+18,y+69,w-inside-39,55,C.sub,{size:14,min:12,lead:1.32,weight:600});
      if (r.fresh.length) this.text('获得印记 · '+r.fresh.map(b=>b.name).join(' / '),x+inside+18,y+h-53,12,C.gold,750,'left',w-inside-40);
      if (next) this.text(next.lesson ? next.label : '下一场 · 2D 简单实战',x+inside+18,y+h-24,13,C.cyan,700,'left',w-inside-40);
    });
    const columns = next ? 3 : 2, bw = (w-(columns-1)*8)/columns;
    this.button('academy-back','返回课堂',x,foot,bw,43,()=>a.quit(),{size:14});
    this.button('academy-retry','再练一次',x+bw+8,foot,bw,43,()=>a.restart(),{icon:'retry',size:14});
    if (next) this.button('academy-continue',isBasicEnd ? '进入进阶' : next.lesson ? '下一课' : '开始实战',
      x+2*(bw+8),foot,bw,43,()=>a.nextAcademy(),{primary:true,icon:'next',size:14});
  };
};
