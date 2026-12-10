'use strict';

// Both passes change only the item being tested. Measurements are taken
// from the player's legal contact, landing or completed run.
const pairs = [
  {cat:'racket', name:'球拍', items:['r_basic','r_heavy'], step:'attack',
    question:'试试重头拍，同一个高球再扣一次。', result:'重头拍更有劲。看看两拍的球速！', compare:'出球', unit:'米/秒'},
  {cat:'string', name:'球线', items:['s_ctrl','s_rep'], step:'clear',
    question:'换根高弹线，同样往后场打。', result:'同样一拍高远，看看哪根线把球送得更深。', compare:'落点距网', unit:'米'},
  {cat:'tension', name:'磅数', items:[29,21], step:'clear',
    question:'把线放松些，试试离拍心远一点还能不能接。', result:'看，低磅这边更宽！偏一点也更容易接住。', compare:'拍面容错', unit:'厘米'},
  {cat:'shoe', name:'球鞋', items:['sh_basic','sh_light'], step:'shoeRun',
    question:'换轻鞋，从同一条线再跑一次。', result:'两趟一样远，看看哪次先跑到脚印。', compare:'跑到脚印', unit:'秒'},
];
const gearLesson={id:'gearCourt',name:'场边换装备',steps:pairs.flatMap(p=>[p.step,p.step])};

function itemName(Y,pair,index){
  const id=pair.items[index];
  return pair.cat==='tension'?id+' 磅':Y.gear(id).name;
}
function drillRandom(){
  let seed=8123;
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+1)/4294967297;
}

class CourtGear {
  constructor(pr,app){
    this.pr=pr;
    this.hero=app.myChar();
    this.base={...pr.Y.Profile.gear(this.hero)};
    this.results=[];
  }
  get index(){return this.pr.ok%2;}
  get pair(){return pairs[Math.floor(this.pr.ok/2)];}
  label(index=this.index){return itemName(this.pr.Y,this.pair,index);}
  begin(){
    if(!this.index)this.results.length=0;
    const {pr}=this,p=pr.player;
    const gear={...this.base,[this.pair.cat]:this.pair.items[this.index]};
    const kit=pr.app.trainLoadout(this.hero,gear);
    Object.assign(p.st,kit.stats);
    p.gear={r:kit.gear.racket,s:kit.gear.shoe};
    pr.m.opt.gear[0]=kit.gear;
    pr.m.opt.random=drillRandom();
    this.runningSince=null;
    if(this.pair.cat==='shoe'){
      p.x=-5.4;pr.target=-2.2;pr.m.phase='rally';
      pr.m.hint={standX:pr.target,swingAt:Infinity,band:'none'};
    }else{
      // Identical start state and coaching partner for A and B.
      p.stamina=pr.Y.C.STAM_MAX;
    }
  }
  run(){
    const {pr}=this,move=pr.app.ctrlFor[0].move();
    if(this.runningSince==null && move>.1)this.runningSince=pr.m.time;
    if(this.runningSince!=null && pr.player.x>=pr.target-.03)this.record(pr.m.time-this.runningSince);
  }
  contact(){
    this.tolerance=this.pr.m.reachFor(this.pr.player);
  }
  landing(hit,e){
    if(this.pair.cat==='racket')this.record(hit.speed);
    else if(this.pair.cat==='string')this.record(e.x);
    else this.record(this.tolerance*100);
  }
  record(value){
    const {pr,pair}=this;
    const result=Number(value.toFixed(pair.cat==='string'||pair.cat==='shoe'?2:1));
    this.results[this.index]=result;
    pr.pass(this.index?pair.result:this.label()+'试过了。'+pair.question);
  }
  get button(){
    if(!this.index)return {id:'swap',label:'换上'+this.label(1),icon:'retry'};
    if(this.pr.ok===gearLesson.steps.length-1)return {id:'next',label:'练好了',icon:'check'};
    return {id:'next',label:'接着试'+pairs[(this.pr.ok+1)/2].name,icon:'next'};
  }
  prompt(){
    const {pr,pair}=this,gate=pr.gate;
    if(pair.cat==='shoe')return {direction:1,text:pr.app.settings.moveCtrl==='stick'?'把摇杆向右推到底，跑到脚印。':'按住右箭头，一口气跑到脚印。'};
    if(pr.hit)return {text:pair.cat==='string'?'看它的落点，离网越远就越深。':'跟着球看，它落进场内就算接住了。'};
    if(gate==='jump')return {key:'jump',text:'高球来了！点「跃起」。'};
    if(gate==='smash')return {key:'smash',text:'就在这儿，点「扣杀」！'};
    if(pair.cat==='string'&&gate==='clear')return {key:'clear',text:'点「高远」，试试能把球送多远。'};
    if(gate==='clear')return {key:'clear',text:'看拍面亮起的边缘，点「高远」接回来。'};
    return {text:pair.cat==='tension'?'盯住拍面，等球飞进亮起的范围。':pair.cat==='string'?'等球到身前，这次把它送去后场。':'准备好，等高球到头顶！'};
  }
}

module.exports={CourtGear,gearLesson,pairs};
