'use strict';
const {CourtGear,gearLesson}=require('./court-gear');
const LessonPartner = require('./lesson-partner');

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
const openingRally = {id:'openingRally',name:'发球与五种回球',icon:'racket',steps:['openingServe','intercept','drop','tumble','drive','smash']};
const staminaPlan = {id:'staminaPlan',name:'一回合的体力分配',icon:'steps',steps:['attack','sprint','economy','recover','matchServe']};
const longRacket = {id:'longRacket',name:'丁丁的伸缩长拍',icon:'shensuo',char:'dingding',kit:['shensuo','xuanpai'],steps:['poleHigh','poleFlat']};
const poleShots = {
  poleHigh: { dx:.64, dy:-.77, hint:'按住「长拍」向右上拖，让拍头预览对准高处的拦截标。' },
  poleFlat: { dx:.99, dy:-.12, hint:'这球较低。按住「长拍」向右平拖，微微抬高拍头。' },
};
const titles={intercept:'迎球到位',forward3d:'向前上网',across3d:'横移换边',lane3d:'划向边线',right:'向网前移动',left:'退回中场',stop:'松手站稳',shortServe:'发短球',longServe:'发长球',clear:'高远压后场',drop:'轻吊网前',smash:'高点跳杀',sweet:'在甜点击球',independent:'独立完成完美回球',jump:'观察起跳消耗',rest:'站稳恢复体力',charge:'靠回球积攒能量',combine:'准备技能再回击',economy:'低体力过渡',recover:'回中场调整',attack:'体力充足后进攻',firstGate:'向己方拖放星门',secondGate:'向对面放第二扇门',swipe:'上划打深',short:'压深后放短',finish:'抓半场高球'};
Object.assign(titles, {sprint:'追到后场',matchServe:'下一分开球',shoeRun:'追到脚印',openingServe:'发出第一球', tumble:'网前搓球', drive:'中场平抽',poleHigh:'斜上伸拍',poleFlat:'平伸截球'});
const shots={intercept:'clear',lane3d:'clear',clear:'clear',drop:'drop',tumble:'drop',drive:'smash',smash:'smash',sweet:'clear',independent:'clear',charge:'clear',combine:'clear',economy:'drop',attack:'smash',swipe:'clear',short:'drop',finish:'smash'};
const rallyKeys=['clear','drop','smash'];
const names={clear:'高远',drop:'吊球',smash:'扣杀',jump:'跃起',skill:'折线',skill2:'星门'};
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
  intercept:'青色脚印是击球位。走进去站稳，来球会接着飞。',
  openingServe:'头顶指针越靠右，发球越深。吊球发短、高远发长，抽球发平快。',
  tumble:'网带附近，先站稳再轻点「吊球」。球会翻滚着贴网落下。',
  drive:'接中场半高球时留在地面，点「扣杀」就能打出平抽。',
  sweet:'拍面在肩前够球最稳，看到击球键的角标就点高远。',
};

class CourtLesson {
  constructor(app,Y,lesson,index,checkpoint){
    this.app=app;this.Y=Y;this.m=app.match;this.lesson=lesson;this.checkpoint=checkpoint;
    this.partner=new LessonPartner(this.m,Y);
    this.def={name:lesson.name,zone:null};this.att=0;this.ok=index;this.done=false;
    this.feedback='';
    if(lesson===gearLesson)this.gearDrill=new CourtGear(this,app);
    if(this.step==='secondGate'){
      this.m.phase='rally';this.player.energy=Y.skillEnergyCost(this.player,'xingmen');
      this.m.useSkill(this.player,1,{aim:{x:-1,y:0}});
    }
    this.begin();
  }
  get step(){return this.lesson.steps[this.ok];}
  get player(){return this.m.players[0];}
  get title(){
    if(this.lesson===staminaPlan&&this.step==='attack')return '先扣一拍';
    return titles[this.step];
  }
  get gesture(){return this.gate ? poleShots[this.step] || gestures[this.step] : null;}
  get serveAction(){return ['shortServe','openingServe','matchServe'].includes(this.step)?'drop':this.step==='longServe'?'clear':null;}
  begin(){
    const m=this.m,p=this.player,s=this.step,C=this.Y.C;
    const endurance=this.lesson===staminaPlan, previousStamina=p.stamina, previousStep=this.lastStep;
    this.lastStep=s;this.restFrom=null;this.whiff=null;this.gearDecision=false;this.contactTime=null;
    this.gate=null;this.plan=null;this.jumpTaken=false;this.cast=false;this.hit=null;this.retry=false;
    this.poleTarget=null;
    this.released=false;this.assisted=false;this.assistPressed=false;this.wait=.42;this.held=0;this.phase='prepare';m.hint=null;
    this.rehearse=false;this.coachTip='';this.coachFor=0;
    if(!['secondGate','rest','left','stop'].includes(s)){
      const carried=p.energy;
      m.server=0;m.resetPoint(false);p.energy=carried;
      m.phase='idle';m.shuttle.held=false;
      p.x=({recover:-4.2,tumble:-1.65,poleHigh:-4.1,poleFlat:-4.8})[s]??-3.3;
    }
    if(this.serveAction){p.x=-2.3;m.phase='serve';m.shuttle.held=true;}
    if(['jump','rest','recover','sprint','firstGate','secondGate'].includes(s))m.phase='rally';
    if(s==='rest' && this.afterJump==null){p.stamina=C.STAM_FRESH-10;p.stamDelay=C.STAM_DELAY;}
    if(s==='jump')p.stamina=C.STAM_FRESH-5;
    if(s==='sprint'){
      p.x=-1.4;
      p.stamina=previousStep==='attack'?this.afterSmash:C.STAM_MAX-30;
      this.target=-5.7;m.hint={standX:this.target,swingAt:Infinity,band:'none'};
    }
    if(s==='economy')p.stamina=endurance?C.STAM_FRESH*.4:C.STAM_FRESH-5;
    if(s==='recover')p.stamina=endurance&&previousStep==='economy'?this.staminaAfterDrop:C.STAM_FRESH-10;
    if(s==='attack')p.stamina=endurance?C.STAM_MAX:C.STAM_FRESH+5;
    if(s==='matchServe'){
      p.stamina=previousStep==='recover'?previousStamina:C.STAM_FRESH;
      const before=p.stamina;p.stamina=this.Y.pointStamina(p);this.pointGain=Math.round(p.stamina-before);
    }
    if(s==='forward3d'||s==='across3d'){this.origin={x:p.x,z:p.z};}
    if(s==='charge')p.energy=this.Y.skillEnergyCost(p,'zipao')-C.ENERGY_RETURN;
    if(s==='combine')p.energy=Math.max(p.energy,this.Y.skillEnergyCost(p,'zipao'));
    if(poleShots[s])p.energy=this.Y.skillEnergyCost(p,'shensuo');
    if(!m.shuttle.held && !m.shuttle.live){m.shuttle.x=m.players[1].x;m.shuttle.y=.45;}
    if(s==='firstGate')p.energy=this.Y.skillEnergyCost(p,'xingmen');
    if(this.gearDrill)this.gearDrill.begin();
    this.startSpent=p.spent;
    this.startEnergy=p.energy;this.startStamina=p.stamina;
    if(s==='right'||s==='left'||s==='stop'||s==='recover'){
      this.target=s==='right'?-2.1:-3.3;
      m.hint={standX:this.target,swingAt:Infinity,band:'none'};
    }
  }
  // Called before the normal input drain. A freeze never pauses the UI clock.
  allowTick(ctrl, dt){
    if(this.gearDecision){if(ctrl)ctrl.queue.length=0;return false;}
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
        this.coachTip='等球再近点，按键一亮就挥拍。';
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
      if(poleShots[this.step])return this.poleAligned(q.aim);
      const value=q[gesture.prop]?.[gesture.axis]||0;
      const directed=gesture.threshold<0?value<gesture.threshold:value>gesture.threshold;
      if(!directed)return false;
      if(this.step==='firstGate'||this.step==='secondGate')return this.gatePlacementReady(q.aim);
      return true;
    });
    if(press)this.coachFor=0;
    else if(presses.length){
      const key=poleShots[this.step]?'长拍':names[action];
      this.coachTip=matching.length&&gesture?gesture.hint:'这一步先用「'+key+'」，球会等你。';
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
      this.coachTip=this.app.academy.elective?this.prompt().text:this.gesture?.hint||coachHints[this.step]||this.resourceHint()||this.prompt().text;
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
  continueGear(){
    if(!this.gearDecision)return;
    this.gearDecision=false;this.ok++;this.checkpoint(this.ok);
    if(this.ok===this.lesson.steps.length){this.done=true;this.app.finishAcademy();return;}
    this.feedback='';this.begin();this.app.ui.layoutControls();
  }
  get positionDrill(){return this.step==='intercept'||this.step==='sweet'&&this.app.academy.elective;}
  get freeTiming(){return this.step==='independent'||this.step==='finish';}
  get actions(){
    const s=this.step,shot=shots[s];
    if(this.phase==='feedback')return [];
    if(this.serveAction)return rallyKeys;
    if(poleShots[s])return ['skill'];
    if(s==='firstGate'||s==='secondGate')return ['skill2'];
    if(s==='jump')return ['jump'];
    if(s==='combine')return ['skill','clear'];
    if(this.phase==='position')return [];
    if(shot==='smash'&&s!=='drive')return this.app.academy.intro?['jump',...rallyKeys]:['jump','smash'];
    return shot?rallyKeys:[];
  }
  get moveEnabled(){return this.step==='sprint'||this.step==='shoeRun'&&!this.gearDecision||!!this.serveAction||(this.positionDrill&&this.phase==='position')||['right','left','stop','recover','forward3d','across3d'].includes(this.step);}
  poleAligned(raw) {
    const v=this.Y.skillVector('shensuo',raw);
    if(!v.manual || !this.poleTarget)return false;
    const {mark}=this.Y.mechanicalPlacement(this.m,this.player,'shensuo',v);
    return Math.hypot(mark.x-this.poleTarget.x,mark.y-this.poleTarget.y)<=.65;
  }
  gatePlacementReady(raw) {
    if(!raw || !this.Y.skillVector('xingmen',raw).manual)return false;
    const preview=this.Y.skillPlacementPreview(this.m,this.player,'xingmen',raw);
    return !!preview?.good && (this.step==='firstGate'?preview.mark.x<0:preview.mark.x>0);
  }
  planPole() {
    const m=this.m,p=this.player,guide=poleShots[this.step],Y=this.Y;
    // Aim with the same deployable racket tip that the match previews.
    p.x=-Y.C.X_FAR;
    const v=Y.skillVector('shensuo',{x:guide.dx,y:-guide.dy});
    const at=Y.mechanicalPlacement(m,p,'shensuo',v).mark,reach=at.x-p.x;
    const points=m.pred.pts.filter(q=>q.x<-.3 && q.vy<0 && q.x-reach>=-Y.C.X_FAR && q.t>.55);
    const target=points.reduce((best,q)=>!best||Math.abs(q.y-at.y)<Math.abs(best.y-at.y)?q:best,null);
    if(!target)return false;
    p.x=target.x-reach;p.vx=0;
    this.poleTarget=Y.mechanicalPlacement(m,p,'shensuo',v).mark;
    this.swingAt=m.time+m.realT(target.t)-.45;
    this.phase='flight';
    return true;
  }
  feed(dt){
    const m=this.m,Y=this.Y,p=this.player,s=this.step;
    const low=s==='tumble'||s==='drive',smash=shots[s]==='smash'&&!low;
    const flat=s==='poleFlat',depth=s==='tumble'?1.35:flat?2.65:smash?3.6:4.3;
    const angle=flat?24:s==='poleHigh'?54:62;
    if(!this.partner.stroke(dt,depth,angle,flat?'drive':'clear'))return;
    if(poleShots[s]){
      if(!this.planPole())this.result(false,'陪练再送一球，准备瞄准。');
      return;
    }
    if(this.step==='lane3d'){
      const point=m.pred?.pts.filter(pt=>pt.x<-.6&&pt.vy<0).sort((a,b)=>Math.abs(a.y-1.95)-Math.abs(b.y-1.95))[0];
      if(!point){m.phase='idle';m.shuttle.live=false;this.wait=.4;return;}
      p.x=point.x-.57;p.z=point.z-.10;p.vx=p.vz=0;
      this.plan={landX:m.pred.landX};this.swingAt=m.time+point.t/Y.courtFlightScale(m)-Y.C.SW_SWEET;
      this.phase='flight';return;
    }
    const plan=m.shuttle.live&&Y.findContact(m,0,[low?'low':smash?'smash':'over'],0);
    if(!plan||plan.band==='none'){this.wait=.35;m.phase='idle';m.shuttle.live=false;return;}
    if(this.positionDrill){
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
    this.partner.follow();
    if(this.phase==='feedback'){
      if(this.gearDecision)return;
      this.wait-=dt;if(this.wait>0)return;
      if(!this.retry){this.ok++;this.checkpoint(this.ok);}
      if(this.ok===this.lesson.steps.length){this.done=true;return;}
      this.feedback='';this.begin();return;
    }
    if(s==='shoeRun'){this.gearDrill.run();return;}
    if(s==='sprint'){
      if(p.x<=this.target+.06&&m.inputs[0].move<0)
        this.pass('追到啦！这趟跑动花了 '+(p.spent-this.startSpent).toFixed(1)+' 点。');
      return;
    }
    if(this.serveAction)return;
    if(s==='forward3d'||s==='across3d'){
      const ctrl=this.app.ctrlFor[0],forward=s==='forward3d';
      if(forward?ctrl.move()>.2 && p.x>=this.origin.x+1:ctrl.strafe()>.2 && p.z>=this.origin.z+.85)this.pass();
      return;
    }
    if(!this.positionDrill&&this.moveEnabled){
      const move=this.app.ctrlFor[0]?.move()||0;
      if(s==='right'||s==='left'){
        if(Math.sign(move)===(s==='right'?1:-1)&&(s==='right'?p.x>=this.target-.07:p.x<=this.target+.07))this.pass();
      }else{
        if(s==='recover'){
          if(Math.abs(p.x-this.target)>.45){this.held=0;return;}
          if(!move&&Math.abs(p.vx)<.45&&this.restFrom==null){
            this.restFrom=p.stamina;this.restAt=m.time;
          }
          if(move||Math.abs(p.vx)>=.45){this.restFrom=null;}
        }
        this.held=!move && Math.abs(p.vx)<.45?this.held+dt:0;
        if(this.held>.32 && (s==='stop'||p.stamina>=C.STAM_FRESH)){
          const recovered=this.lesson===staminaPlan&&s==='recover';
          this.pass(recovered?'歇了 '+(m.time-this.restAt).toFixed(1)+' 秒，回了 '+Math.round(p.stamina-this.restFrom)+' 点！':null);
        }
      }
      return;
    }
    if(s==='rest'){if(p.onGround&&p.stamina>=Math.min(C.STAM_MAX,this.startStamina+7))this.pass('落地站稳，体力从 '+Math.floor(this.startStamina)+' 回到 '+Math.floor(p.stamina)+'。');return;}
    if(s==='jump'){if(!this.released)this.gate='jump';return;}
    if(s==='firstGate'||s==='secondGate'){
      const n=m.entsOf('gate').length;
      if(n===(s==='firstGate'?1:2)){this.pass();return;}
      if(p.skillCd<=0 && !this.released)this.gate='skill2';
      return;
    }
    if(this.phase==='prepare'){
      this.partner.footwork(3.25);
      this.wait-=dt;if(this.wait<=0)this.feed(dt);else this.partner.toss(1.8);
      return;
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
    if(poleShots[s]){if(m.time>=this.swingAt-C.DT)this.gate='skill';return;}
    if(s==='combine'&&!this.cast){this.gate='skill';return;}
    if(this.plan.jumpAt!=null&&!this.jumpTaken){
      if(m.time>=this.plan.jumpAt-C.DT)this.gate='jump';
    }else if(m.time>=this.swingAt-C.DT)this.gate=shots[s];
  }
  onEvent(e){
    if(this.done||this.phase==='feedback')return;
    const s=this.step,p=this.player;
    if(e.type==='whiff'&&e.p===0)this.whiff=e.label;
    if(e.type==='jump'&&e.p===0){
      if(s==='jump'){this.afterJump=p.stamina;this.pass('起跳消耗 '+Math.round(this.startStamina-p.stamina)+' 体力');}
      else {this.jumpTaken=true;this.released=false;}
    }
    if(e.type==='skill'&&e.p===0&&s==='combine'&&e.id==='zipao'){this.cast=true;this.released=false;}
    if(e.type==='skill'&&e.p===0&&poleShots[s]&&e.id==='shensuo')this.cast=true;
    if(e.type==='skillFail'&&e.p===0){this.released=false;this.feedback=e.label;}
    if(e.type==='hit'&&e.p===0&&!e.device&&!e.dirty){this.hit=e;this.contactTime=p.swing?.contact?.t;}
    if(this.gearDrill?.pair.cat==='tension'&&e.type==='swing'&&e.p===0)this.gearDrill.contact();
    if(this.lesson===staminaPlan&&e.type==='hit'&&e.p===0){
      if(s==='economy')this.staminaAfterDrop=p.stamina;
      if(s==='attack')this.afterSmash=p.stamina;
      this.hitCost=Math.round((p.spent-this.startSpent)*10)/10;
    }
    if(e.type==='hit'&&e.p===0&&poleShots[s]&&e.device&&e.skill==='shensuo')this.hit=e;
    if(e.type!=='pland')return;
    this.att++;
    const hit=this.hit,legal=hit&&e.hitter===0&&e.inB&&!e.netHit&&e.x>0;
    if(this.assisted&&legal){
      this.result(false,'跟拍完成。下一球自行判断时机。');
      this.misses=0;return;
    }
    let ok=legal;
    if(ok && this.serveAction)ok=hit.serve && (s==='openingServe'||s==='matchServe'||this.Y.SHOT_CAT[hit.shot]===this.serveAction) && e.x>=this.Y.C.SHORT_LINE-this.Y.C.LINE_TOL;
    if(ok && s==='lane3d')ok=(e.z??this.m.shuttle.z)>.45;
    if(ok && shots[s]){
      if(s==='tumble'||s==='drive')ok=hit.shot===s;
      else ok=this.Y.SHOT_CAT[hit.shot]===shots[s] && (shots[s]!=='smash'||hit.shot==='smash');
    }
    if(ok && (s==='independent'||s==='sweet'&&!this.app.academy.elective))ok=this.Y.hitTier(hit.q)==='perfect';
    if(ok && ['swipe','clear'].includes(s))ok=e.x>=this.Y.DRILLS.clear.zone[0];
    if(ok && ['short','drop','economy'].includes(s))ok=e.x<=this.Y.DRILLS.drop.zone[1];
    if(ok && s==='charge')ok=p.energy>=this.Y.skillEnergyCost(p,'zipao');
    if(ok && s==='combine')ok=this.cast&&hit.skill==='zipao';
    if(ok && poleShots[s])ok=this.cast&&hit.device&&hit.skill==='shensuo';
    if(ok && this.gearDrill){
      this.gearDrill.landing(hit,e);return;
    }
    if(this.lesson.id==='timing'){
      const timing=this.contactTime-this.Y.C.SW_SWEET;
      let correction='先站稳，等球落到肩膀前面。';
      if(!hit)correction=this.whiff==='挥拍太早'?'拍子先到了，再等一小下。':this.whiff==='挥拍太晚'?'球已经过去啦，下次早一点挥。':'球擦过去了！下一球在肩前接。';
      else if(!legal)correction='差一点！先站稳，把球送过网。';
      else if(ok&&this.Y.hitTier(hit.q)==='perfect')correction='这一下正中拍心！';
      else if(ok)correction='接到了！下一球试着打在拍心。';
      else if(Math.abs(timing)>.015)correction=timing>0?'手快了，下一球稍等一下。':'再早一点出手，就能迎上球。';
      this.result(!!ok,(hit?hit.label+' '+Math.floor(hit.q*100)+' 分 · ':'')+correction);
      return;
    }
    if(ok&&s==='matchServe'){this.pass('好球！下一分也记得给回位留点力。');return;}
    if(ok&&this.lesson===staminaPlan){
      this.pass(s==='economy'?'轻轻一吊，只花了 '+this.hitCost+' 点。回中场！':'好杀！连跳带扣用了 '+this.hitCost+' 点，落地喘口气。');
      return;
    }
    if(ok)this.pass(poleShots[s]?'拍头截中，回球界内':this.serveAction?hit.name:s==='charge'?'本拍获得 '+Math.round(p.energy-this.startEnergy)+' 能量':hit.label+' · '+hit.name);
    else {
      let hint='再试一次，留意出拍高度和落点。';
      if(!hit)hint=poleShots[s]?'拍头错过来球。下一球对准标记中心再松手。':'来球已落地，下球在肩前出拍。';
      else if(!legal)hint=e.netHit?'回球下网，再试一次。':'未落进对方界内，再试一次。';
      else if(s==='openingServe')hint='发球要越过前发球线，等指针往右再点。';
      else if(this.serveAction)hint=s==='shortServe'?'短发球请按「吊球」。':'长发球请按「高远」。';
      this.result(false,hint);
    }
  }
  result(ok,text){
    this.phase='feedback';this.gate=null;this.retry=!ok;this.feedback=text;
    if(this.gearDrill&&ok)this.gearDecision=true;
    this.coachFor=0;
    this.misses=ok?0:(this.misses||0)+1;
    if(this.misses>=2)this.app.academy.slow=true;
    const readFeedback=this.lesson.id==='timing'||this.lesson===staminaPlan&&this.step!=='jump';
    this.wait=readFeedback ? 2.2 : ok ? .78 : 1.15;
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
    if(this.gearDrill)return this.gearDrill.prompt();
    if(this.lesson===staminaPlan){
      if(s==='sprint')return {direction:-1,text:stick?'向左推住摇杆，追到后场脚印！':'按住左箭头，追到后场脚印！'};
      if(s==='matchServe')return m.serving||m.phase!=='serve'?{text:'过网了，看看落点。'}:
        {key:'drop',text:'换分回了 '+this.pointGain+' 点。点「吊球」，发个短球！'};
      if(s==='recover'){
        const dx=this.target-p.x;
        return Math.abs(dx)>.45?{direction:Math.sign(dx),text:'跑回脚印，到了就松手。'}:{text:'站稳喘口气，等体力回到 '+C.STAM_FRESH+'。'};
      }
      if(this.hit)return {text:s==='attack'?'扣下去了！看它落在哪儿。':'看，球往网前去了。'};
      if(s==='economy')return {key:this.gate,text:this.gate?'脚别离地！点「吊球」轻放过去。':'这回体力见红了，咱们贴地接一拍。'};
      if(this.gate==='jump')return {key:this.gate,text:'体力回来了，点「跃起」追这颗高球！'};
      if(this.gate==='smash')return {key:this.gate,text:'够到高点了，点「扣杀」！'};
      return {text:'满体力出场！等陪练挑高，咱们跳杀。'};
    }
    if(this.lesson.id==='timing'&&this.app.academy.elective){
      if(this.hit)return {text:'接到了，看看球落在哪儿！'};
      if(this.gate==='position'){
        const dx=this.target-p.x;
        return Math.abs(dx)<.32?{text:'松手站稳，让球飞到肩前。'}:{direction:Math.sign(dx),text:'先走到蓝色脚印，我帮你看着球。'};
      }
      if(this.gate==='clear'||this.phase==='assist')return {key:'clear',text:'球到肩前了，点「高远」！'};
      return {text:s==='sweet'?'跟着球看，我会标出接球的位置。':'这一球你来。球快到肩前时点「高远」。'};
    }
    if(poleShots[s]){
      if(this.cast)return {text:'看拍头伸出，碰到来球就会自动拦回。'};
      if(!this.gate)return {text:s==='poleHigh'?'已备好 '+this.Y.skillEnergyCost(p,'shensuo')+' 能量。看凌风送球，等拦截标出现就按住「长拍」。':'这次来球更平。看凌风送球，准备把拍头放低。'};
      const held=this.app.input.aimRecords().find(r=>r.hit.skillId==='shensuo');
      if(held?.cancelled)return {text:'已移入取消区。松手可取消，或拖回拦截方向。',key:'skill',cancelled:true};
      if(held&&this.poleAligned(held.aim))return {text:'拍头已对准。现在松手，长拍会从丁丁手中伸出。',key:'skill',aligned:true};
      return {text:poleShots[s].hint,key:'skill'};
    }
    if(this.gate==='position'){
      const dx=this.target-p.x;
      return Math.abs(dx)<.32?{text:'松手，在青色击球位站稳。'}:{text:(stick?'推摇杆':'按方向键')+'移到青色脚印，球会等你就位。',direction:Math.sign(dx)};
    }
    if(this.phase==='assist'){
      const key=s==='finish'&&!this.jumpTaken?'jump':shots[s];
      return {text:'跟拍一球：现在按「'+names[key]+'」。下一球再独立完成。',key};
    }
    const move=side=>stick?'向'+side+'推摇杆':'按住'+side+'箭头';
    if(s==='forward3d')return {text:'按住左侧摇杆向上推，向球网前进。',axis:'up'};
    if(s==='across3d')return {text:'向右推摇杆，横移到右侧通道。',direction:1};
    if(this.serveAction){
      if(m.phase!=='serve'||m.serving)return {text:'看球飞向对方场地，落点要越过前发球线。'};
      if(s==='openingServe')return {key:'drop',text:'看头顶力度条，越靠右越深。点吊球发短、高远发长，或抽球发平快。'};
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
    if(s==='jump')return {text:'点「跃起」，观察体力下降。起跳基础消耗 '+C.JUMP_COST+' 点。',key:this.gate};
    if(s==='firstGate'||s==='secondGate'){
      const held=this.app.input.aimRecords().find(r=>r.hit.skillId==='xingmen');
      if(held?.cancelled)return {key:this.gate,cancelled:true,text:'已移入取消区，松手取消放置。'};
      const dir=(held?.aim?.x||0)*(s==='firstGate'?-1:1);
      if(dir>.35&&this.gatePlacementReady(held.aim))return {key:this.gate,aligned:true,text:'预览位置可放置。松手，把星门留在这里。'};
      return {key:this.gate,text:s==='firstGate'?'按住「星门」向左拖，看球场预览。松手放在己方半场。':'第二扇免费。按住「星门」向右拖，两门至少相距 '+this.Y.starGate.minSpacing+' 米。'};
    }
    if(s==='combine'&&!this.cast)return {text:'点「折线」消耗 '+this.Y.skillEnergyCost(p,'zipao')+' 能量，再用高远打出折线回击。',key:this.gate};
    if(this.freeTiming)return {text:s==='independent'?'这次你来！球快落到肩前时，点「高远」。':'看高球下降，先跳，在空中高点按扣杀。'};
    if(this.gate==='jump')return {text:'点「跃起」。跳到空中高点，再点「扣杀」。',key:'jump'};
    if(this.gate&&['drop','tumble','drive','intercept','smash'].includes(s)){
      const cue={drop:'后场接高球，轻点「吊球」放向网前。',tumble:'球在网带旁，轻点「吊球」搓过网。',drive:'站在地面，轻点「扣杀」打出中场平抽。',intercept:'球到了身前，轻点「高远」把球送到后场。',smash:'人在空中，轻点「扣杀」从高点向下打。'};
      return {text:cue[s],key:this.gate};
    }
    if(this.gate && ['clear','drop','smash'].includes(this.gate) && this.app.academy.shotControl==='swipe' && !['swipe','lane3d'].includes(s))return {text:'现在轻点「'+names[this.gate]+'」并松手出拍。',key:this.gate};
    if(this.gate)return {text:s==='lane3d'?'按住高远向右划，松手打向右侧边线。':s==='swipe'?'按住「高远」向上划，再松手打深。':s==='sweet'?'现在按高远，让球在身前撞上拍面甜区。':'现在点「'+names[this.gate]+'」'+(shots[s]==='drop'?'，把球放到网前。':shots[s]==='smash'?'，从高点击向地面。':'，送向对方后场。'),key:this.gate};
    if(this.hit)return {text:'看这拍的落点和击球评价。'};
    return {text:s==='charge'?'能量还差 '+Math.max(0,this.Y.skillEnergyCost(p,'zipao')-Math.floor(p.energy))+' 点。准备接下一球。':s==='economy'?'体力偏低。这球留在地面，准备轻吊。':'看来球轨迹，等击球键亮起青色角标。'};
  }
}
module.exports={lessons,openingRally,longRacket,staminaPlan,titles,CourtLesson};
