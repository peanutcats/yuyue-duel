'use strict';

const lessons=[
  {id:'move',name:'移动与急停',goal:'前移、后退，再松开方向键站稳。',icon:'steps',steps:['right','left','stop']},
  {id:'serve',name:'短发与长发',goal:'看力度条，用「吊球」发短球，再用「高远」发长球。',icon:'target',steps:['shortServe','longServe']},
  {id:'shots',name:'高远、吊球与跳杀',goal:'打深、放短，再起跳抓住进攻高点。',icon:'racket',steps:['clear','drop','smash']},
  {id:'return',name:'看落点迎球',goal:'跟随来球预判，自己走到击球位，再把球接回。',icon:'target',steps:['intercept']},
  {id:'timing',name:'找到完美击球点',goal:'先跟随定格提示，再独立打出一拍完美回球。',icon:'target',steps:['sweet','independent']},
  {id:'stamina',name:'消耗与恢复',goal:'观察一次起跳的体力消耗，落地站稳恢复。',icon:'steps',steps:['jump','rest']},
  {id:'energy',name:'攒能与施放',goal:'用回球攒够能量，准备折线，再亲手击球。',icon:'spark',char:'xiaohong',kit:['zipao','pingyi'],steps:['charge','combine']},
  {id:'footwork',advanced:true,name:'省力回位',goal:'低体力时用吊球过渡，回中场站稳，再抢高球。',icon:'steps',steps:['economy','recover','attack']},
  {id:'placement',advanced:true,name:'瞄准与二段释放',goal:'用技能二拖放第一扇星门，在另一侧免费部署第二扇。',icon:'spark',char:'xingxing',kit:['zhongli','xingmen'],steps:['firstGate','secondGate']},
  {id:'rallyPlan',advanced:true,name:'长短调动',goal:'上划打深、吊向前场，最后独立完成跳杀。',icon:'racket',steps:['swipe','short','finish']},
  {id:'spatial',advanced:true,mode:'3d',name:'纵深步法与选线',goal:'用摇杆向前、横移，再向右划动打出变线球。',icon:'target',steps:['forward3d','across3d','lane3d']},
];
const openingRally = {id:'openingRally',name:'发接球',icon:'racket',steps:['shortServe','intercept','smash']};
const titles={intercept:'迎球到位',forward3d:'向前上网',across3d:'横移换边',lane3d:'划向边线',right:'向网前移动',left:'退回中场',stop:'松手站稳',shortServe:'发短球',longServe:'发长球',clear:'高远压后场',drop:'轻吊网前',smash:'高点跳杀',sweet:'在甜点击球',independent:'独立完成完美回球',jump:'观察起跳消耗',rest:'站稳恢复体力',charge:'靠回球积攒能量',combine:'准备技能再回击',economy:'低体力过渡',recover:'回中场调整',attack:'体力充足后进攻',firstGate:'向己方拖放星门',secondGate:'向对面放第二扇门',swipe:'上划打深',short:'压深后放短',finish:'抓半场高球'};
const shots={intercept:'clear',lane3d:'clear',clear:'clear',drop:'drop',smash:'smash',sweet:'clear',independent:'clear',charge:'clear',combine:'clear',economy:'drop',attack:'smash',swipe:'clear',short:'drop',finish:'smash'};
const rallyKeys=['clear','drop','smash'];
const names={clear:'高远',drop:'吊球',smash:'扣杀',jump:'跳',skill:'折线',skill2:'星门'};
const gestures = {
  firstGate: { dx: -1, dy: 0, hint: '按住星门向左拖，再松手。', prop: 'aim', axis: 'x', threshold: -.35 },
  secondGate: { dx: 1, dy: 0, hint: '按住星门向右拖，再松手。', prop: 'aim', axis: 'x', threshold: .35 },
  swipe: { dx: 0, dy: -1, hint: '按住高远向上划，再松手。', prop: 'aim', axis: 'y', threshold: .25 },
  lane3d: { dx: 1, dy: 0, hint: '按住高远向右划，再松手。', prop: 'strokeAim', axis: 'x', threshold: .35 },
};
const coachHints = {
  right:'一直按住方向，到了青色脚印再松手。',
  left:'试试一直往回走，在下一枚脚印停下。',
  stop:'把手指松开片刻，等双脚站稳。',
  forward3d:'向上推住摇杆，身前的球网会越来越近。',
  across3d:'手指向右推住，不用往网前走。',
  intercept:'青圈是击球位。走进去站稳，来球会接着飞。',
  sweet:'拍面在肩前够球最稳，看到金边就点高远。',
};

class CourtLesson {
  constructor(app,Y,lesson,index,checkpoint){
    this.app=app;this.Y=Y;this.m=app.match;this.lesson=lesson;this.checkpoint=checkpoint;
    this.def={name:lesson.name,zone:null};this.att=0;this.ok=index;this.done=false;
    this.feedback='';
    if(this.step==='secondGate'){
      this.m.phase='rally';this.player.energy=Y.skillEnergyCost(this.player,'xingmen');
      this.m.useSkill(this.player,1,{aim:{x:-1,y:0}});
    }
    this.begin();
  }
  get step(){return this.lesson.steps[this.ok];}
  get player(){return this.m.players[0];}
  get title(){return titles[this.step];}
  get gesture(){return this.gate ? gestures[this.step] : null;}
  get serveAction(){return this.step==='shortServe'?'drop':this.step==='longServe'?'clear':null;}
  begin(){
    const m=this.m,p=this.player,s=this.step,C=this.Y.C;
    this.gate=null;this.plan=null;this.jumpTaken=false;this.cast=false;this.hit=null;this.retry=false;
    this.released=false;this.assisted=false;this.assistPressed=false;this.wait=.42;this.held=0;this.phase='prepare';m.hint=null;
    this.rehearse=false;this.coachTip='';this.coachFor=0;
    if(!['secondGate','rest','left','stop'].includes(s)){
      const carried=p.energy;
      m.server=0;m.resetPoint(false);p.energy=carried;
      m.phase='idle';m.shuttle.held=false;
      p.x=s==='left'? -2.1:s==='recover'?-4.2:-3.3;
    }
    if(this.serveAction){p.x=-2.3;m.phase='serve';m.shuttle.held=true;}
    if(['jump','rest','recover','firstGate','secondGate'].includes(s))m.phase='rally';
    if(s==='rest' && this.afterJump==null){p.stamina=C.STAM_FRESH-10;p.stamDelay=C.STAM_DELAY;}
    if(s==='jump'||s==='economy')p.stamina=C.STAM_FRESH-5;
    if(s==='recover')p.stamina=C.STAM_FRESH-10;
    if(s==='attack')p.stamina=C.STAM_FRESH+5;
    if(s==='forward3d'||s==='across3d'){this.origin={x:p.x,z:p.z};}
    if(s==='charge')p.energy=this.Y.skillEnergyCost(p,'zipao')-C.ENERGY_RETURN;
    if(s==='combine')p.energy=Math.max(p.energy,this.Y.skillEnergyCost(p,'zipao'));
    if(!m.shuttle.held && !m.shuttle.live){m.shuttle.x=m.players[1].x;m.shuttle.y=.45;}
    if(s==='firstGate')p.energy=this.Y.skillEnergyCost(p,'xingmen');
    this.startEnergy=p.energy;this.startStamina=p.stamina;
    if(s==='right'||s==='left'||s==='stop'||s==='recover'){
      this.target=s==='right'?-2.1:-3.3;
      m.hint={standX:this.target,swingAt:Infinity,band:'none'};
    }
  }
  // Called before the normal input drain. A freeze never pauses the UI clock.
  allowTick(ctrl, dt){
    this.coachFor=Math.max(0,this.coachFor-dt);
    if(!ctrl)return true;
    if(this.phase==='feedback'){ctrl.queue.length=0;return true;}
    if(this.serveAction){
      if(this.m.phase==='serve'&&!this.m.serving)ctrl.queue=ctrl.queue.filter(q=>rallyKeys.includes(typeof q==='string'?q:q.btn));
      else ctrl.queue.length=0;
      return true;
    }
    if(this.phase==='assist'){
      const key=this.step==='finish'&&!this.jumpTaken?'jump':shots[this.step];
      const press=this.takeGuidedPress(ctrl,key);
      if(press){
        ctrl.queue.push(press);this.phase='flight';this.assisted=true;this.assistPressed=key!=='jump';return true;
      }
      return false;
    }
    if(this.gate){
      const press=this.takeGuidedPress(ctrl,this.gate,this.gesture);
      if(!press)return false;
      ctrl.queue.push(press);this.gate=null;this.released=true;
      return true;
    }
    if(!this.freeTiming||this.phase!=='flight'){
      if(this.phase==='flight'&&!this.released&&ctrl.queue.length&&!this.hit){
        this.coachTip='再等来球近一点，金边亮起时出拍。';
        this.coachFor=1.1;
      }
      ctrl.queue.length=0;
    }
    else ctrl.queue=ctrl.queue.filter(q=>['jump',shots[this.step]].includes(typeof q==='string'?q:q.btn));
    return true;
  }
  takeGuidedPress(ctrl, action, gesture) {
    const presses=ctrl.drain();
    const matching=presses.filter(q=>(typeof q==='string'?q:q.btn)===action);
    const press=matching.find(q=>{
      if(!gesture)return true;
      const value=q[gesture.prop]?.[gesture.axis]||0;
      return gesture.threshold<0?value<gesture.threshold:value>gesture.threshold;
    });
    if(press)this.coachFor=0;
    else if(presses.length){
      this.coachTip=matching.length&&gesture?gesture.hint:'这一步先用「'+names[action]+'」，球会等你。';
      this.coachFor=1.25;
    }
    return press;
  }
  askCoach() {
    if(this.done||this.phase==='feedback')return;
    if(this.freeTiming){
      this.rehearse=true;
      this.coachTip='先跟我击一球。来球到了，我会为你定格。';
    }else{
      this.coachTip=this.gesture?.hint||coachHints[this.step]||this.resourceHint()||this.prompt().text;
    }
    this.coachFor=2.6;
  }
  positionPlayer(dt){
    const p=this.player,m=this.m,ctrl=this.app.ctrlFor[0];
    ctrl.queue.length=0;
    m.inputs[0].move=ctrl.move();m.updatePlayer(p,dt);
    if(Math.abs(p.x-this.target)<.32 && Math.abs(p.vx)<.45 && !ctrl.move()){
      // Recalculate the precise swing window from the position reached by the player.
      const points=m.pred.pts.filter(pt=>pt.x<-.4&&pt.vy<0&&pt.y>1.7&&pt.y<2.5);
      const best=points.reduce((best,pt)=>!best||m.ringError(p,pt)<m.ringError(p,best)?pt:best,null);
      if(best)this.swingAt=m.pred.t0+m.realT(best.t)-this.Y.C.SW_SWEET;
      m.inputs[0].move=0;
      m.hint.swingAt=this.swingAt;
      this.phase='flight';this.gate=null;
    }
  }
  get freeTiming(){return this.step==='independent'||this.step==='finish';}
  get actions(){
    const s=this.step,shot=shots[s];
    if(this.phase==='feedback')return [];
    if(this.serveAction)return rallyKeys;
    if(s==='firstGate'||s==='secondGate')return ['skill2'];
    if(s==='jump')return ['jump'];
    if(s==='combine')return ['skill','clear'];
    if(this.phase==='position')return [];
    if(shot==='smash')return ['jump','smash'];
    return shot?rallyKeys:[];
  }
  get moveEnabled(){return !!this.serveAction||(this.step==='intercept'&&this.phase==='position')||['right','left','stop','recover','forward3d','across3d'].includes(this.step);}
  feed(){
    const m=this.m,Y=this.Y,p=this.player,smash=shots[this.step]==='smash';
    // Use the same launcher, flight solver, jump lead and contact reach as a match.
    if(this.step==='lane3d'){
      const feed=new Y.Training(m,Y.cleanTrain({type:'clear',height:'mid',lane:'body',depth:'mid',speed:'slow'}));
      feed.feed();
      const point=m.pred?.pts.filter(pt=>pt.x<-.6&&pt.vy<0).sort((a,b)=>Math.abs(a.y-1.95)-Math.abs(b.y-1.95))[0];
      if(!point){m.phase='idle';m.shuttle.live=false;this.wait=.4;return;}
      p.x=point.x-.57;p.z=point.z-.10;p.vx=p.vz=0;
      this.plan={landX:m.pred.landX};this.swingAt=m.time+point.t/Y.courtFlightScale(m)-Y.C.SW_SWEET;
      this.phase='flight';return;
    }
    const feed=new Y.Practice(m,{judge:'clear',source:2.6,feedDepth:smash?3.6:4.3});
    feed.feed();
    const plan=m.shuttle.live&&Y.findContact(m,0,[smash?'smash':'over'],0);
    if(!plan||plan.band==='none'){this.wait=.35;m.phase='idle';m.shuttle.live=false;return;}
    if(this.step==='intercept'){
      this.phase='position';this.gate='position';this.target=plan.standX;
    }else{
      p.x=plan.standX;p.vx=0;this.phase='flight';
    }
    this.plan=plan;
    this.swingAt=plan.tContact-Y.C.SW_SWEET;
    m.hint={standX:plan.standX,landX:plan.landX,swingAt:this.freeTiming?Infinity:this.swingAt,jumpAt:this.freeTiming?null:plan.jumpAt,band:plan.band};
  }
  update(dt){
    const m=this.m,p=this.player,s=this.step,C=this.Y.C;
    if(this.done)return;
    if(this.phase==='feedback'){
      this.wait-=dt;if(this.wait>0)return;
      if(!this.retry){this.ok++;this.checkpoint(this.ok);}
      if(this.ok===this.lesson.steps.length){this.done=true;return;}
      this.feedback='';this.begin();return;
    }
    if(this.serveAction)return;
    if(s==='forward3d'||s==='across3d'){
      const ctrl=this.app.ctrlFor[0],forward=s==='forward3d';
      if(forward?ctrl.move()>.2 && p.x>=this.origin.x+1:ctrl.strafe()>.2 && p.z>=this.origin.z+.85)this.pass();
      return;
    }
    if(this.step!=='intercept'&&this.moveEnabled){
      const move=this.app.ctrlFor[0]?.move()||0;
      if(s==='right'||s==='left'){
        if(Math.sign(move)===(s==='right'?1:-1)&&(s==='right'?p.x>=this.target-.07:p.x<=this.target+.07))this.pass();
      }else{
        if(s==='recover'&&Math.abs(p.x-this.target)>.52){this.held=0;return;}
        this.held=!move && Math.abs(p.vx)<.45?this.held+dt:0;
        if(this.held>.32 && (s==='stop'||p.stamina>=C.STAM_FRESH))this.pass();
      }
      return;
    }
    if(s==='rest'){if(p.onGround&&p.stamina>=this.startStamina+7)this.pass();return;}
    if(s==='jump'){if(!this.released)this.gate='jump';return;}
    if(s==='firstGate'||s==='secondGate'){
      const n=m.entsOf('gate').length;
      if(n===(s==='firstGate'?1:2)){this.pass();return;}
      if(p.skillCd<=0 && !this.released)this.gate='skill2';
      return;
    }
    if(this.phase==='prepare'){
      this.wait-=dt;if(this.wait<=0)this.feed();return;
    }
    if(this.phase!=='flight')return;
    if(this.freeTiming){
      // After repeated misses, rehearse the same window once before the independent attempt.
      if(this.rehearse||this.misses>=2){
        const target=this.step==='finish'&&!this.jumpTaken?this.plan.jumpAt:this.swingAt;
        if(!this.hit&&!p.swing&&target!=null&&m.time>=target-C.DT && !this.assistPressed)this.phase='assist';
      }
      return;
    }
    if(this.released)return;
    if(s==='combine'&&!this.cast){this.gate='skill';return;}
    if(this.plan.jumpAt!=null&&!this.jumpTaken){
      if(m.time>=this.plan.jumpAt-C.DT)this.gate='jump';
    }else if(m.time>=this.swingAt-C.DT)this.gate=shots[s];
  }
  onEvent(e){
    if(this.done||this.phase==='feedback')return;
    const s=this.step,p=this.player;
    if(e.type==='jump'&&e.p===0){
      if(s==='jump'){this.afterJump=p.stamina;this.pass('起跳消耗 '+Math.round(this.startStamina-p.stamina)+' 体力');}
      else {this.jumpTaken=true;this.released=false;}
    }
    if(e.type==='skill'&&e.p===0&&s==='combine'&&e.id==='zipao'){this.cast=true;this.released=false;}
    if(e.type==='skillFail'&&e.p===0){this.released=false;this.feedback=e.label;}
    if(e.type==='hit'&&e.p===0&&!e.device&&!e.dirty){this.hit=e;this.contactTime=p.swing?.contact?.t;}
    if(e.type!=='pland')return;
    this.att++;
    const hit=this.hit,legal=hit&&e.hitter===0&&e.inB&&!e.netHit&&e.x>0;
    if(this.assisted&&legal){
      this.result(false,'跟拍完成。下一球自行判断时机。');
      this.misses=0;return;
    }
    let ok=legal;
    if(ok && this.serveAction)ok=hit.serve && this.Y.SHOT_CAT[hit.shot]===this.serveAction && e.x>=this.Y.C.SHORT_LINE-this.Y.C.LINE_TOL;
    if(ok && s==='lane3d')ok=(e.z??this.m.shuttle.z)>.45;
    if(ok && shots[s])ok=this.Y.SHOT_CAT[hit.shot]===shots[s] && (shots[s]!=='smash'||hit.shot==='smash');
    if(ok && (s==='independent'||s==='sweet'))ok=this.Y.hitTier(hit.q)==='perfect';
    if(ok && ['swipe','clear'].includes(s))ok=e.x>=this.Y.DRILLS.clear.zone[0];
    if(ok && ['short','drop','economy'].includes(s))ok=e.x<=this.Y.DRILLS.drop.zone[1];
    if(ok && s==='charge')ok=p.energy>=this.Y.skillEnergyCost(p,'zipao');
    if(ok && s==='combine')ok=this.cast&&hit.skill==='zipao';
    if(ok)this.pass(this.serveAction?hit.name:s==='charge'?'本拍获得 '+Math.round(p.energy-this.startEnergy)+' 能量':hit.label+' · '+hit.name);
    else {
      let hint='再试一次，留意出拍高度和落点。';
      if(!hit)hint='来球已落地，下球在肩前出拍。';
      else if(!legal)hint=e.netHit?'回球下网，再试一次。':'未落进对方界内，再试一次。';
      else if(this.serveAction)hint=s==='shortServe'?'短发球请按「吊球」。':'长发球请按「高远」。';
      else if(s==='independent')hint=this.contactTime>this.Y.C.SW_SWEET?'出拍偏早，下一球再等一瞬。':'出拍偏晚，下一球稍早按高远。';
      this.result(false,hint);
    }
  }
  result(ok,text){
    this.phase='feedback';this.gate=null;this.retry=!ok;this.feedback=text;
    this.coachFor=0;
    this.misses=ok?0:(this.misses||0)+1;if(this.misses>=2)this.app.academy.slow=true;this.wait=ok ? .78 : 1.15;
    this.m.hint=null;
  }
  pass(text){this.result(true,text||this.title+' · 完成');}
  resourceHint(){
    const C=this.Y.C;
    switch(this.step){
      case 'left':return '冲刺与高速折返都会消耗体力。';
      case 'shortServe':return '短发球越过前发球线，压线算界内。';
      case 'longServe':return '指针靠右时按「高远」，球会飞得更深。';
      case 'clear':return '基础消耗：挥拍 '+C.SWING_COST+'，高远命中另耗 '+C.STAM_POWER+'～'+C.STAM_POWER*1.5+'。';
      case 'drop':return '普通挥拍基础消耗 '+C.SWING_COST+'，挥空额外消耗 '+C.SWING_MISS_COST+'。';
      case 'smash':case 'attack':return '基础消耗：起跳 '+C.JUMP_COST+'、重挥 '+C.SWING_POWER_COST+'、杀球命中另耗 '+C.SMASH_COST+'。';
      case 'economy':return '低于 '+C.STAM_FRESH+' 体力会变慢；贴地吊球省下起跳和重扣的消耗。';
      case 'recover':return '站稳基础恢复 '+C.STAM_REST+' / 秒，每分间基础恢复 '+C.STAM_POINT+'。';
      case 'charge':return '回球 +'+C.ENERGY_RETURN+'，完美额外 +'+C.ENERGY_PERFECT+'，救险额外 +'+C.ENERGY_SAVE+' 能量。';
      case 'combine':if(this.hit&&this.phase==='flight')return '被动「落点成图」自动生效，稳稳回球可留下顶点。';if(this.hit)return '比赛中得分 +'+C.ENERGY_WIN+'、失分 +'+C.ENERGY_LOSS+' 能量。';return '技能一「折线回击」消耗 '+this.Y.skillEnergyCost(this.player,'zipao')+' 能量；须在 6 秒内回击。';
      case 'firstGate':return '技能二「星门对望」消耗 '+this.Y.skillEnergyCost(this.player,'xingmen')+' 能量。';
      case 'secondGate':return '第二扇免费；双门可把来球从另一侧送出。';
      default:return '';
    }
  }
  prompt(){
    const s=this.step,p=this.player,m=this.m,C=this.Y.C,stick=this.app.settings.moveCtrl==='stick';
    if(this.phase==='feedback')return {text:this.feedback};
    if(this.gate==='position'){
      const dx=this.target-p.x;
      return Math.abs(dx)<.32?{text:'松手，在青色击球位站稳。'}:{text:(stick?'推摇杆':'按方向键')+'移到青色脚印，球会等你就位。',direction:Math.sign(dx)};
    }
    if(this.phase==='assist'){
      const key=s==='finish'&&!this.jumpTaken?'jump':shots[s];
      return {text:'跟拍一球：现在按「'+names[key]+'」。下一球再独立完成。',key};
    }
    const move=side=>stick?'向'+side+'推摇杆':'按住'+side+'键';
    if(s==='forward3d')return {text:'按住左侧摇杆向上推，向球网前进。',axis:'up'};
    if(s==='across3d')return {text:'向右推摇杆，横移到右侧通道。',direction:1};
    if(this.serveAction){
      if(m.phase!=='serve'||m.serving)return {text:'看球飞向对方场地，落点要越过前发球线。'};
      return {key:this.serveAction,text:s==='shortServe'
        ? '看头顶力度条。指针靠左时按「吊球」，发向前场。'
        : '指针靠右时按「高远」，发向后场。也可按「抽球」发平快球。'};
    }
    if(this.moveEnabled){
      if(s==='right'||s==='left')return {text:move(s==='right'?'右':'左')+'，走到青色脚印。',direction:s==='right'?1:-1};
      const dx=this.target-p.x;
      if(s==='recover'&&Math.abs(dx)>.45)return {text:move(dx>0?'右':'左')+'，回到中场脚印。',direction:Math.sign(dx)};
      return {text:s==='stop'?'松手站稳，给体力一点恢复时间。':'松手回体，达到 '+C.STAM_FRESH+' 再进攻。回合中站稳恢复更快。'};
    }
    if(s==='rest')return {text:'落地后站稳，等体力回升 7 点。静止回体基础速率 '+C.STAM_REST+' / 秒。'};
    if(s==='jump')return {text:'点「跳」，观察体力下降。起跳基础消耗 '+C.JUMP_COST+' 点。',key:this.gate};
    if(s==='firstGate'||s==='secondGate')return {key:this.gate,text:s==='firstGate'?'按住「星门」向左拖，松手放在己方半场。':'按住「星门」向右拖，松手放第二扇。两门至少相距 '+this.Y.starGate.minSpacing+' 米。'};
    if(s==='combine'&&!this.cast)return {text:'来球时点「折线」，再用下一拍打出折线。',key:this.gate};
    if(this.freeTiming)return {text:s==='independent'?'看球下降到身前，提前约 0.1 秒按高远。此球自行把握。':'看高球下降，先跳，在空中高点按扣杀。'};
    if(this.gate==='jump')return {text:'球已到起跳位置，点「跳」抢高点。',key:'jump'};
    if(this.gate && ['clear','drop','smash'].includes(this.gate) && this.app.academy.shotControl==='swipe' && !['swipe','lane3d'].includes(s))return {text:'现在轻点「'+names[this.gate]+'」并松手出拍。',key:this.gate};
    if(this.gate)return {text:s==='lane3d'?'按住高远向右划，松手打向右侧边线。':s==='swipe'?'按住「高远」向上划，再松手打深。':s==='sweet'?'现在按高远，让球在身前撞上拍面甜区。':'现在点「'+names[this.gate]+'」'+(shots[s]==='drop'?'，把球放到网前。':shots[s]==='smash'?'，从高点击向地面。':'，送向对方后场。'),key:this.gate};
    if(this.hit)return {text:'看这拍的落点和击球评价。'};
    return {text:s==='charge'?'能量还差 '+Math.max(0,this.Y.skillEnergyCost(p,'zipao')-Math.floor(p.energy))+' 点。准备接下一球。':s==='economy'?'体力偏低。这球留在地面，准备轻吊。':'看来球轨迹，等金色箭头亮起。'};
  }
}
module.exports={lessons,openingRally,titles,CourtLesson};
