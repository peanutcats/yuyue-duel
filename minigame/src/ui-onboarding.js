'use strict';

const { spirit } = require('./guide-art');
const { ROUTE } = require('./onboarding');
const guideTheme = require('./ui-guide-theme');
const T = guideTheme.T;

const chapters = [
  { short:'步法', title:'先把脚步站稳', action:'去选移动方式', tip:'看青色脚印，走到那里就松手。',
    intro:'先选一种适合左手的移动方式，再上场跟着脚印走。', rows:[
      ['pad','左右方向键','按住左、右箭头移动，松手停步。'],
      ['stick','浮动摇杆','按住左侧区域，轻推慢走，推远加速。'],
    ] },
  { short:'球路', title:'打出第一回合', action:'上场练发球', tip:'同一个键，换个击球高度就能换球路。',
    intro:'先发一球，再接沧澜送来的五种球。按键的青色角标亮起时，来球会等你出拍。', rows:[
      ['clear','高远','高点击球送后场。发球时点它发长球。'],
      ['drop','吊球','后场轻吊，贴网搓球。发球时点它发短球。'],
      ['smash','扣杀','地面半高球打平抽，起跳打高球是跳杀。发球时显示「抽球」。'],
    ] },
  { short:'能量', title:'让回球攒出技能', action:'跟小红练折线', tip:'看技能键还差几点，金环亮起就能按。',
    intro:'每位球友有 1 个被动和 3 个主动。主动最多带 2 个，共用一条能量。' },
  { short:'配招', title:'给你的球友配招', action:'去看我的球友', tip:'先看技能怎么触发，再决定带哪两招。',
    intro:'回到大厅，点出战角色查看被动，再亲手试一次更换主动技能。', rows:[
      ['eye','查看技能','点角色下方的技能图标，查看效果和能量消耗。'],
      ['shirt','更换搭配','点已装配的格子卸下，再从列表选新招。'],
    ] },
  { short:'拖瞄', title:'把长拍伸到来球处', action:'和丁丁练长拍', tip:'斜上拖接高球，放平角度拦半高球。',
    intro:'这次你来操作丁丁。凌风会送来一高一平两球，试着让拍头够到两个不同的拦截位。', rows:[
      ['shensuo','按住长拍','用右手按住「长拍」，球场上会出现拍头预览。'],
      ['target','拖动瞄准','改变拖动角度，让拍头移进青色拦截标。'],
      ['racket','松手伸拍','对准后松开即可拦球。拖到 × 松手可取消。'],
    ] },
  { title:'可以上场了', action:'选择实战对手', tip:'对手守在后场？轻吊一拍，把球放近。',
    intro:'你已经会发球、回球和配招了。选一位简单 AI 球友，打一场 7 分制入门赛。', rows:[
      ['racket','打场入门赛','沿用你的角色搭配，在 2D 球场试试。'],
      ['book','回来练习','大厅上方的「新手教程」和自由对战里的「羽球课堂」都能再练。'],
    ] },
];

const electives = [
  {id:'stamina',icon:'steps',title:'体力分配',detail:'跳杀一拍，回中场喘口气。'},
  {id:'timing',icon:'target',title:'击球质量',detail:'跟毛毛接一球，再自己找时机。'},
  {id:'gear',icon:'gear',title:'器械与手感',detail:'接同一个球，中途换装备。'},
  {id:'placement',icon:'xingmen',title:'拖动布点',detail:'拖动星门，把两扇门放在不同半场。'},
];

const coachTips = [
  '回大厅点「设置」，随时能换另一种走法。',
  '发球时的「抽球」键，回合开始后会变回「扣杀」。',
  '两个主动共用能量。放完一招，再看看另一招够不够用。',
  '点「保存搭配」，才能把换好的技能带上场。',
  '长拍靠拖动选角度。想练指定位置，到「进阶选修」跟星星拖放星门。',
  '想换个对手？去自由对战里点「快速对决」。',
];

const destinations = [
  { id:'tournament', label:'锦标赛', sub:'淘汰赛 · 小组赛', icon:'trophy', action:'进入赛事', line:'点大厅的锦标赛奖杯，选择赛事和赛制。已抽签的比赛可从这里继续。' },
  { id:'battle', label:'自由对战', sub:'人机对战', icon:'racket', action:'去选对手', line:'大厅右侧进自由对战，再点「快速对决」选电脑对手。' },
  { id:'friend', label:'联机对决', sub:'在线匹配 · 同屏', icon:'users', action:'去约球', line:'进「联机对决」，点「在线约球」定时间或应战。也能直接开房、在线匹配或同屏打球。' },
  { id:'academy', label:'羽球课堂', sub:'分项进阶 · 角色试招', icon:'spark', action:'去课堂', line:'从自由对战进「羽球课堂」，练击球甜点、体力分配或角色招式。' },
  { id:'practice', label:'训练场', sub:'自定义发球机', icon:'target', action:'去训练', line:'从自由对战进「训练场」，能调发球机速度和落点。' },
  { id:'team', label:'角色装备', sub:'球友 · 专属招式', icon:'shirt', action:'去看球友', line:'点大厅左侧的出战角色，在立绘下方查看技能和调换搭配。' },
  { id:'gear', label:'器械库', sub:'球拍 · 球线 · 球鞋', icon:'gear', action:'去看器械', line:'大厅右下角是器械库，可以换拍、调磅数、换球鞋。' },
  { id:'account', label:'个人资料', sub:'战绩 · 成就 · 云存档', icon:'stats', action:'去看资料', line:'点出战角色下方的「个人资料」，查战绩、成就或同步进度。' },
];

// 步骤条节点：与章节一一对应，图标让进度一眼可辨
const STEP_ICONS = ['steps', 'racket', 'bolt', 'shirt', 'target'];
const BOARD_KIND = { move:'move', openingRally:'rally', energy:'energy', loadout:'loadout', longRacket:'pole' };

module.exports=function install(UI,C,PAD){
  const P=UI.prototype;
  guideTheme(UI);

  require('./ui-guide-focus')(UI);
  require('./ui-lesson-marks')(UI);
  require('./ui-guide-match')(UI);
  require('./ui-court-practice')(UI);

  P.courtGuide = function () {
    const a = this.app, g = this.g, { W, H } = this;
    const tab = a.guideTab, stage = a.guideState.route.stage;
    const w = Math.min(W - 2 * PAD, 1000), x = (W - w) / 2;
    const top = Math.max(56, this.capB + 8), h = Math.min(350, H - top - 14);
    const y = top + (H - top - 14 - h) * .48, left = Math.round(w * .35);
    // 球馆幕前：深色渐隐遮罩把身后的实战球场压成背景，教程内容才是前景（整块遮罩烘进离屏层）
    const fx = -this.originX / this.scale, fy = -this.originY / this.scale, fw = this.v.W / this.scale, fh = this.v.H / this.scale;
    g.drawImage(this.guideLayer('guide-scrim', fw, fh, () => {
      const c = this.g;
      c.fillStyle = this.grad(0, 0, fw, fh, [[0, '#07101cd9'], [.5, '#0b1a2bb8'], [1, '#050b15f0']]);
      c.fillRect(0, 0, fw, fh);
      const vignette = c.createRadialGradient(fw / 2, fh * .46, fh * .3, fw / 2, fh * .5, fh * 1.05);
      vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(2,6,14,.5)');
      c.fillStyle = vignette; c.fillRect(0, 0, fw, fh);
    }, 1), fx, fy, fw, fh);
    if (a.guideState.required) {
      this.titleTicket('新手教程',PAD,12,160);
      this.button('guide-warmup','先打 3 分',this.capL-140,9,138,37,()=>a.startWarmup(),{primary:true,icon:'play',size:14});
      this.guideBoard(x,y,left,h,stage,'route');
      return this.guideSheet(x+left+12,y,w-left-12,h,stage,false);
    }
    this.header('新手教程','',()=>a.leaveOnboarding());
    const tabs=[['route','基础跟练'],['advanced','进阶选修'],['directory','球馆导览']];
    if(stage===ROUTE.length)tabs.push(['match','入门实战']);
    const tw=Math.min(100,(this.capL-206)/tabs.length),tx=this.capL-tabs.length*tw;
    // 分段控件：底轨 + 当前项金色描边与下划线
    this.rect(tx+2,6,tabs.length*tw-4,39,'rgba(6,13,24,.62)',9,'rgba(154,205,240,.16)',1);
    tabs.forEach(([key,label],i)=>{
      const bx=tx+i*tw, on=tab===key;
      if(on){
        const pulse=.5+.5*Math.sin(this.now*2.6);
        this.rect(bx+3,8,tw-6,35,this.grad(bx,8,bx,43,[[0,'#2f5170'],[1,'#172a40']]),7,this.alpha(T.gold,.55+pulse*.25),1.3);
        this.rect(bx+tw*.26,40.5,tw*.48,2,T.gold,1);
      }
      this.text(label,bx+tw/2,26,14,on?T.goldHi:T.sub,on?850:650,'center',tw-8);
      this.buttons.push({id:'guide-tab-'+key,label,x:bx,y:7,w:tw,h:39,onClick:()=>{if(key==='match')a.returnToOnboarding(key);else a.guideTab=key;}});
    });
    if(tab==='match')return this.guideMatchSheet(x,y,w,h);
    this.guideBoard(x,y,left,h,stage,tab);
    const rx=x+left+12, rw=w-left-12;
    if(tab==='directory')return this.guideDirectory(rx,y,rw,h);
    this.guideSheet(rx,y,rw,h,stage,tab==='advanced');
  };

  P.guideBoard = function (x,y,w,h,stage,tab) {
    const g=this.g, a=this.app;
    this.guidePanel(x,y,w,h,{accent:T.gold,glowAlpha:.1});
    this.guideTicks(x,y,w,h);
    const pole=tab==='route'&&ROUTE[stage]?.id==='longRacket';
    // 头部：身份牌 + 问毛毛
    this.rect(x+15,y+18,3,13,T.gold,1.5);
    this.text(pole?'本课出战球友':'随场教练',x+24,y+24,11,T.gold,750);
    this.text(pole?'丁丁':'毛毛',x+15,y+47,26,T.text,900);
    if(tab==='route'){
      const bw=76,bx=x+w-bw-13,by=y+16;
      this.rect(bx,by,bw,30,this.isPressed('guide-coach')?'#274663':'rgba(8,17,30,.58)',7,this.alpha(T.gold,.5),1.1);
      this.icon('help',bx+16,by+15,13,T.gold);
      this.text('问毛毛',bx+28,by+15.5,12,T.goldHi,750,'left',bw-34);
      this.buttons.push({id:'guide-coach',label:'问毛毛',x:bx,y:by-3,w:bw,h:36,onClick:()=>{
        a.guideTipExtra=!a.guideTipExtra; a.guideTalkAt=this.now;
      }});
    }
    // 战术板：侧视球场 + 章节专属标记。整块板面都留给球场，图示才读得清
    const plate={x:x+14,y:y+70,w:w-28,h:84};
    g.save(); this.YY.rr(g,plate.x-6,plate.y-6,plate.w+12,plate.h+12,8); g.clip();
    g.fillStyle=this.grad(plate.x,plate.y,plate.x,plate.y+plate.h,[[0,'rgba(6,13,24,.55)'],[1,'rgba(6,13,24,.2)']]);
    g.fillRect(plate.x-6,plate.y-6,plate.w+12,plate.h+12);
    this.guideCourt(plate);
    const kind=tab==='route'?(BOARD_KIND[ROUTE[stage]?.id]||'match'):'idle';
    this.guideCourtMarks(plate,kind);
    g.restore();
    // 教练 + 提示气泡：把「谁在说」和「说什么」并排放，视线不用来回跳
    const rowY=y+162, size=70;
    if(pole)this.homeFigure('dingding',x+6,rowY-4,90,size+14);
    else spirit(g,x+50,rowY+size*.46,size,this.now,this.now-a.guideTalkAt<1.2?'talk':stage===ROUTE.length?'happy':'ready');
    const bx=x+90, bw=w-90-12, by=rowY, bh=72;
    const hint=tab==='advanced'?'想练哪项就点哪项，也可以先去打球。':tab==='directory'?'选一个入口，我带你去看看。':a.guideTipExtra?coachTips[stage]:chapters[stage].tip;
    this.rect(bx,by,bw,bh,'rgba(8,17,30,.55)',8,'rgba(154,205,240,.16)',1);
    this.rect(bx+1,by+9,2.6,bh-18,T.gold,1.3);
    g.beginPath(); g.moveTo(bx+1,by+bh*.5-6); g.lineTo(bx-6,by+bh*.5); g.lineTo(bx+1,by+bh*.5+6); g.closePath();
    g.fillStyle='rgba(8,17,30,.55)'; g.fill(); g.strokeStyle='rgba(154,205,240,.16)'; g.lineWidth=1; g.stroke();
    this.fitWrap(hint,bx+11,by+10,bw-22,bh-18,T.text,{size:13,min:11,lead:1.26,weight:650});
    // 步骤条
    this.guideStepper(x+14,y+h-30,w-28,chapters.slice(0,ROUTE.length).map((s,i)=>({
      label:s.short,icon:STEP_ICONS[i],done:i<stage,active:tab==='route'&&i===stage,
    })));
  };

  P.guideRowIcon = function (icon,x,y,done) {
    if(icon==='pad'){
      this.rect(x-16,y-10,32,20,'#1b3350',6,this.alpha(T.cyan,.5),1.1);
      this.icon('left',x-7,y,8,T.cyan); this.icon('right',x+7,y,8,T.cyan);
    }else if(icon==='stick'){
      this.circle(x,y,13,'#1b3350',this.alpha(T.cyan,.5),1.1);
      this.circle(x+3,y-2,6,this.alpha(T.gold,.3),T.gold,1.2);
    }else if(['clear','drop','smash'].includes(icon)){
      const tone={clear:T.cyan,drop:T.green,smash:T.red}[icon];
      this.circle(x,y,14,'#12283f',tone,1.2); this.actionGlyph(icon,x,y,19,tone);
    }else{
      this.circle(x,y,12,done?this.alpha(T.gold,.22):'#1b3350',done?T.gold:'rgba(154,205,240,.34)',1.1);
      this.icon(done?'check':icon,x,y,14,done?T.goldHi:T.sub);
    }
  };

  P.guideSheet = function (x,y,w,h,stage,advanced) {
    const a=this.app, chapter=chapters[stage], K=this.YY.C;
    const pad=18, tx=x+pad, inner=w-2*pad, footer=y+h-54;
    this.guidePanel(x,y,w,h,{accent:T.gold,glowAlpha:.13,spine:true});
    const kicker=advanced ? (stage===ROUTE.length?'基础已完成 · 进阶选修':'进阶选修') :
      stage===ROUTE.length?'基础跟练 · 已完成':'基础跟练 '+(stage+1)+' / '+ROUTE.length;
    this.chip(kicker,tx,y+22,T.gold,{size:11.5,h:20});
    if(a.guideAward && !advanced)this.chip('已获印记 · '+a.guideAward,x+w-pad,y+22,T.green,{size:11,h:19,align:'right',icon:'check'});
    this.text(advanced?'接着想练哪一项？':chapter.title,tx+2,y+52,25,T.text,900,'left',inner-4);
    this.rect(tx,y+68,Math.min(46,inner*.2),2,this.grad(tx,0,tx+46,0,[[0,T.gold],[1,this.alpha(T.gold,0)]]),1);
    const intro=advanced?'任选一项，或先去比赛。以后从大厅的「新手教程」随时回来。':chapter.intro;
    this.fitWrap(intro,tx,y+86,inner,32,T.sub,{size:13.5,min:12,weight:600,lead:1.2});
    let rows=chapter.rows;
    if(advanced)this.guideElectiveGrid(tx,y+116,inner,footer-y-124);
    else if(stage===2)rows=[
      ['racket','接到来球','每次回球 +'+K.ENERGY_RETURN+'，完美额外 +'+K.ENERGY_PERFECT+'，救险额外 +'+K.ENERGY_SAVE+'。'],
      ['target','比赛攒能','开局 '+K.ENERGY_START+' 能量。首拍回球后，球每自由飞行满 '+(1/K.ENERGY_RALLY_RATE)+' 秒 +1，每分最多 +'+K.ENERGY_RALLY_CAP+'。'],
      ['spark','点亮技能','攒够能量点「折线」，再回球，打出小红的折线回击。'],
    ];
    if(!advanced)this.guideLessonRows(rows,tx,y+118,inner,footer-y-126);
    const gap=9, primaryW=inner*.60;
    const graduated=stage===ROUTE.length;
    const main=advanced?(graduated?'选择实战对手':'去快速对决'):stage===0&&a.guideState.movementChosen?'继续练步法':a.guideState.route.step?'继续'+chapter.short:chapter.action;
    this.button(advanced?'guide-duel':'guide-start',main,tx,footer,primaryW,39,advanced&&!graduated?()=>a.findQuickDuel():()=>a.resumeOnboarding(),
      {primary:true,icon:advanced?'racket':'play',size:15,radius:7});
    if(a.guideState.required)return this.button('guide-skip','跳过教程',tx+primaryW+gap,footer,inner-primaryW-gap,39,
      ()=>a.requestSkipOnboarding(),{size:13,radius:7});
    const replay=!advanced&&stage===ROUTE.length;
    this.button(replay?'guide-replay':'guide-skip',replay?'从头再练':advanced?'稍后再学':'先回去',tx+primaryW+gap,footer,inner-primaryW-gap,39,
      replay?()=>a.replayOnboarding():()=>a.leaveOnboarding(),{icon:replay?'retry':'back',size:13,radius:7});
  };

  P.guideLessonRows = function(rows,tx,rowY,inner,height){
    const gap=5, rh=Math.min(66,(height-gap*(rows.length-1))/rows.length);
    // 行块在可用高度里垂直居中，平板上不会把空白全堆在按钮上方
    const blockY=rowY+Math.max(0,(height-(rh*rows.length+gap*(rows.length-1)))/2);
    const titleW=Math.max(52,...rows.map(row=>this.measure(row[1],13.5,850)+9));
    rows.forEach(([icon,title,body],i)=>{
      const by=blockY+i*(rh+gap), cy=by+rh/2;
      this.rect(tx,by,inner,rh,'rgba(8,17,30,.42)',7,'rgba(154,205,240,.12)',1);
      this.rect(tx+1,by+8,2.4,Math.max(2,rh-16),this.alpha(T.gold,.55),1.2);
      this.guideRowIcon(icon,tx+19,cy,false);
      this.text(title,tx+38,cy,13.5,T.text,850,'left',titleW-4);
      const bodyX=tx+38+titleW, bodyW=inner-38-titleW-10;
      const lineH=15.3, count=this.lines(body,bodyW,12.5,600).length;
      this.fitWrap(body,bodyX,cy-(Math.min(2,count)-1)*lineH/2,bodyW,rh-6,T.sub,{size:12.5,min:11.5,lead:1.17,weight:600});
    });
  };

  P.guideElectiveGrid = function(x,y,w,h){
    const a=this.app,gap=7,cw=(w-gap)/2,ch=(h-gap)/2;
    electives.forEach((e,i)=>{
      const bx=x+(i%2)*(cw+gap),by=y+Math.floor(i/2)*(ch+gap),id='guide-elective-'+e.id;
      const done=e.id==='placement'?this.YY.Journey.data.lessons.placement:a.guideState.electiveDone[e.id];
      this.rect(bx,by,cw,ch,this.isPressed(id)?'rgba(134,220,255,.14)':'rgba(8,17,30,.42)',6,this.alpha(done?T.gold:T.cyan,.34),1);
      this.guideRowIcon(e.icon,bx+19,by+19,done);
      this.text(e.title,bx+38,by+19,13.5,T.text,800);
      this.icon('next',bx+cw-12,by+18,10,T.dim);
      this.fitWrap(e.detail,bx+10,by+38,cw-20,ch-30,T.sub,{size:12,min:11,lead:1.16,weight:600});
      this.buttons.push({id,label:e.title,x:bx,y:by,w:cw,h:ch,onClick:()=>a.startGuideElective(e.id)});
    });
  };

  P.guideDirectory = function (x, y, w, h) {
    const a = this.app, inset = 14;
    const selected = destinations.find(place => place.id === a.guideDestination) || destinations[0];
    this.guidePanel(x,y,w,h,{accent:T.cyan,glowAlpha:.1,spine:T.cyan});
    this.text('球馆导览',x+inset,y+25,20,T.text,850);
    this.text('选一处问毛毛',x+w-inset,y+26,11.5,T.dim,600,'right');
    const gap = 6, cols = w >= 540 ? 3 : 2, gridW = w - 2 * inset;
    const cardW = (gridW - gap * (cols-1)) / cols;
    const row = Math.min(54,(h - 109) / Math.ceil(destinations.length/cols)), top = y + 44;
    destinations.forEach((place,i)=>{
      const col=i%cols, bx=x+inset+col*(cardW+gap), by=top+Math.floor(i/cols)*row;
      const cellW=i===destinations.length-1&&col===0?gridW:cardW;
      const id = 'guide-module-'+place.id, on = place===selected, cy = by+(row-4)/2;
      this.rect(bx,by,cellW,row-4,on?'rgba(255,207,118,.13)':this.isPressed(id)?'rgba(134,220,255,.13)':'rgba(8,17,30,.42)',5,on?this.alpha(T.gold,.75):'rgba(154,205,240,.14)',on?1.4:1);
      if (on) this.rect(bx+1,by+7,2.6,row-18,T.gold,1.3);
      this.icon(place.icon,bx+19,cy,17,on?T.gold:T.cyan);
      this.text(place.label,bx+34,cy-7,15,on?T.goldHi:T.text,850,'left',cellW-42);
      this.text(place.sub,bx+34,cy+9,11.5,on?T.sub:T.dim,600,'left',cellW-42);
      this.buttons.push({id,label:place.label,x:bx,y:by,w:cellW,h:row-4,onClick:()=>{a.guideDestination=place.id;}});
    });
    const by = y+h-56, bw = 108;
    this.rect(x+inset,by-6,w-2*inset,1,'rgba(154,205,240,.16)',0);
    const noteW=w-bw-inset*2-10;
    this.guideInset(x+inset,by,noteW,44,{color:T.gold});
    this.fitWrap(selected.line,x+inset+11,by+9,noteW-22,34,T.text,{size:13,min:11.5,lead:1.24,weight:650});
    this.button('guide-visit',selected.action,x+w-inset-bw,by,bw,44,()=>{
      if (selected.id==='tournament') a.openTournament();
      else if (selected.id==='academy') a.openGuideClassroom();
      else if (selected.id==='gear') a.openArmory(null,'courtGuide');
      else a.show(selected.id);
    },{icon:'next',size:12.8,radius:6,primary:true});
  };

  const layout=P.layoutControls,controls=P.drawControls,rects=P.controlRects;
  P.layoutControls=function(){
    layout.call(this);const a=this.app,pr=a.practice;
    if(!a.academy||a.academy.skill)return;
    this.controls=this.controls.filter(b=>b.dir||b.stick?pr.moveEnabled:pr.actions.includes(b.action));
    const skill=this.controls.find(b=>b.cancel&&(b.skillId==='shensuo'||b.skillId==='xingmen'));
    if(skill){
      const hud=this.academyHudLayout(),r=skill.cancel.r;
      const x=skill.x+(skill.x>100?-64:64);
      const y=skill.y+(skill.y+100<this.H?68:-68);
      skill.cancel={x,y:this.YY.clamp(y,hud.y+hud.h+r+4,this.H-r-5),r};
    }
    a.input.setControls(this.controls);
  };
  P.academyHudLayout=function(){
    const x=PAD+45,y=8,w=Math.min(655,this.capL-x-8),h=62;
    const speed={x:x+w-64,y:y+5,w:60,h:50};
    return {x,y,w,h,speed,coach:{x:x+6,y:speed.y,w:59,h:50}};
  };
  P.academyOverlayHit=function(p){
    return !!this.app.academy&&!this.app.screen&&this.buttons.some(b=>['academy-slow','academy-coach','gear-swap','gear-next'].includes(b.id)&&this.contains(b,p,8));
  };
  P.controlRects=function(){
    const out=rects.call(this);
    if(this.app.academy&&!this.app.screen)out.push(this.screenRect(this.academyHudLayout()));
    return out;
  };
  P.drawControls=function(...args){
    const a=this.app,run=a.academy;
    if(!run||args[1])return controls.apply(this,args);
    const pr=a.practice,m=a.match,p=m.players[0],Y=this.YY;
    const {x,y,w,h,speed,coach}=this.academyHudLayout();
    let prompt;
    if(run.skill){
      const sk=Y.SKILLS[run.skill],guide=Y.skillGuide(run.skill),state=Y.skillState(m,p,run.skill);
      if(sk.portraitSkill&&!Y.sketchPhoto(m,p))prompt={text:'等陪练移动或挥拍，点「写生」记录动作。',key:'sketch'};
      else if(sk.portraitSkill)prompt={text:state.label+' · '+guide.steps[1],key:state.canAct?'skill':null};
      else if(run.skill==='youyou'&&m.courtMode!=='3d'&&state.active){
        if(state.recast)prompt={text:'已过网，再按「回线」放短。也可以让球飞向后场。',key:'skill'};
        else if(state.phase==='prepared')prompt={text:'飞轮已上弦，亲手打一拍高远球。',key:'clear'};
        else prompt={text:state.phase==='spent'?'收线成功，观察落点。':'等球过网，留意技能键的金环。'};
      }
      else if(run.cast)prompt={text:'技能已生效，亲手把球打进对方界内。'};
      else if(!state.canAct)prompt={text:guide.steps[0]+' · '+(state.label||'等待施放时机')};
      else prompt={text:guide.steps[0]+'，使用「'+sk.name+'」。',key:'skill'};
    }else prompt=pr.prompt();
    this.lessonCourtMarks(pr,prompt);
    controls.apply(this,args);
    const waiting=pr.gate||pr.phase==='assist', feedback=pr.phase==='feedback';
    const tone=feedback&&pr.retry||prompt.cancelled?T.red:prompt.aligned?T.goldHi:T.cyan;
    const g=this.g,b=m.shuttle;
    const ball=b.live&&(m.courtMode==='3d'&&a.R.court3D?a.R.court3D.project(b.x,b.y,b.z):a.R.screenPoint(b.x,b.y));
    const pt=ball&&this.point(ball.x,ball.y);
    g.save();if(!waiting&&pt&&this.contains({x,y,w,h},pt,12))g.globalAlpha*=.28;
    // 课堂 HUD：深色墨底 + 状态色描边，和球场看台同族，不再是一块绿色浮板
    this.rect(x+1,y+4,w,h,'rgba(2,6,14,.34)',9);
    this.rect(x,y,w,h,this.grad(x,y,x+w*.7,y+h,[[0,'#294663'],[.5,'#182c44'],[1,'#0d1a2b']]),9,this.alpha(tone,.62),1.2);
    g.save();this.YY.rr(g,x+1,y+1,w-2,h-2,8);g.clip();
    g.fillStyle=this.grad(x,y,x,y+20,[[0,'rgba(255,255,255,.09)'],[1,'rgba(255,255,255,0)']]);g.fillRect(x,y,w,20);
    g.fillStyle=this.alpha(tone,.07);g.fillRect(x,y,w,h);
    g.restore();
    this.rect(x+9,y+1,w-18,1,this.grad(x,0,x+w,0,[[0,this.alpha(tone,.6)],[.45,'rgba(255,255,255,.2)'],[1,'rgba(255,255,255,0)']]),0);
    const photo=run.skill?Y.SkillFX.sketchPage(a.R,g,m,{meterFor:[0]},x+9,y+4,94,h-8):0;
    const left=x+(photo?17+photo:76),edge=speed.x-10,inner=edge-left;
    const status=pr.gearDrill?pr.gearDrill.pair.name+'　·　'+pr.gearDrill.label():run.skill?run.lesson.name:pr.title+'　·　'+m.names[1]+'陪练';
    const outcome=feedback?(pr.retry?'再试一球':'通过'):prompt.aligned?'已对准':prompt.cancelled?'取消中':pr.gate==='position'?'等你就位':waiting?(b.live?'来球定格':'等你操作'):'';
    const stam=['stamina','footwork'].includes(run.id),energy=['energy','placement','longRacket'].includes(run.id)||run.skill;
    const metric=stam?'体力 '+Math.floor(p.stamina):energy?'能量 '+Math.floor(p.energy):'';
    const outcomeW=outcome?this.measure(outcome,10.5,750)+14:0;
    const countW=run.skill?0:41;
    if(!run.skill){
      // 步骤计数：金色实体芯片，一眼看到「第几步 / 共几步」
      this.rect(left,y+5,countW-5,17,this.grad(left,y+5,left,y+22,[[0,T.goldHi],[1,T.goldLo]]),4);
      this.text(Math.min(run.lesson.steps.length,pr.ok+1)+'/'+run.lesson.steps.length,left+(countW-5)/2,y+13.5,11,'#2a1c08',850,'center');
    }
    this.text(status,left+countW,y+13,12,tone,800,'left',inner-countW-outcomeW-(metric?58:0)-3);
    if(outcome){
      const right=edge-(metric?58:0);
      this.rect(right-outcomeW,y+5,outcomeW,17,this.alpha(tone,.16),4,this.alpha(tone,.5),1);
      this.text(outcome,right-outcomeW/2,y+13.5,10.5,tone,750,'center');
    }
    if(metric)this.text(metric,edge,y+13,11.3,T.goldHi,750,'right',55);
    if(!run.skill){
      // 分段进度：已完成镀金，当前段带浅金底
      const n=run.lesson.steps.length, width=(inner-(n-1)*4)/n;
      run.lesson.steps.forEach((_,i)=>{
        const sx=left+i*(width+4), passed=i<pr.ok||feedback&&!pr.retry&&i===pr.ok;
        this.rect(sx,y+h-6,width,2.4,passed?this.grad(sx,0,sx+width,0,[[0,T.goldHi],[1,T.gold]]):i===pr.ok?'rgba(255,207,118,.45)':'rgba(154,205,240,.18)',1.2);
      });
    }
    const content=pr.coachFor>0&&!prompt.aligned&&!prompt.cancelled?pr.coachTip:prompt.text;
    this.fitWrap(content,left,y+33,inner,32,T.text,{size:15,min:12,weight:750,lead:1.12});
    if(run.id==='stamina'&&run.elective)this.lessonStaminaGauge(pr,left,y+h-13,inner);
    g.restore();
    if(pr.gearDecision)this.gearBench(pr,{x,y,w,h});
    if(!photo){
      // 教练牌：全屏唯一的象牙纸，教练一开口就换暖色
      const mood=feedback?(pr.retry?'care':'happy'):pr.coachFor>0?'talk':'ready';
      const pressed=this.isPressed('academy-coach');
      this.rect(coach.x+1,coach.y+3,coach.w,coach.h,'rgba(2,6,14,.34)',6);
      this.rect(coach.x,coach.y,coach.w,coach.h,this.grad(coach.x,coach.y,coach.x,coach.y+coach.h,[[0,pressed?'#fff8e8':T.paper],[1,T.paperLo]]),6,T.paperEdge,1.1);
      this.rect(coach.x+2,coach.y+8,2.4,coach.h-16,T.goldLo,1.2);
      spirit(g,coach.x+coach.w/2+1,coach.y+19,35,this.now,mood);
      const label=run.skill?'毛毛':pr.freeTiming?'跟练':'问毛毛';
      this.text(label,coach.x+coach.w/2+1,coach.y+41,10.8,T.paperInk,800,'center',coach.w-6);
      if(!run.skill)this.buttons.push({id:'academy-coach',...coach,onClick:()=>pr.askCoach(),disabled:feedback});
    }
    this.button('academy-slow','',speed.x,speed.y,speed.w,speed.h,()=>{run.slow=!run.slow;},{selected:run.slow,radius:6,top:'#2b4763',bottom:'#13233a'});
    this.text('速度',speed.x+speed.w/2,speed.y+14,10.4,run.slow?T.gold:T.dim,700,'center');
    this.text(run.slow?'0.65×':'1×',speed.x+speed.w/2,speed.y+33,14.5,T.text,850,'center');
    for(const b of this.controls){
      if(!(prompt.axis&&b.stick||prompt.key&&b.action===prompt.key||prompt.direction&&(b.stick||b.dir===prompt.direction)))continue;
      this.lessonKeyCue(b,pr,prompt,{x,y,w,h},pt);
    }
  };
};
