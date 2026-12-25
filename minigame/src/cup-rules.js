'use strict';
// Shared contact rules for v4 and v5. Only the trial introduces guardian AI.
const movement = require('./cup-movement');
const strokes = require('./cup-strokes');
const short = t=>['drop','slice','net','tumble','block'].includes(t);
const long = t=>['clear','flatclear','lift','push'].includes(t);
const smash = t=>['smash','halfsmash','kill'].includes(t);
const family = t=>short(t)?'short':long(t)?'long':smash(t)?'attack':'drive';
const buffs = {tafeng:'jifeng',jiewang:'silkReady',diban:'panReady',huiguo:'wokReady',dangteng:'vine',qiquan:'gold',jiezou:'teacherHide'};
const devices = {yueliang:'moon',xingmen:'gate',fengkou:'wind',chaolai:'pool',tongyin:'surge',yati:'replace',shuangji:'pane',
  yueqiu:'appoint',haomao:'mini',fuzhi:'clone',fanshe:'geoNode',shensuo:'pole',youyou:'yoyo',xuanpai:'spin',
  tianan:'paperCart',jiaoyan:'paperPuppet',fanlun:'paperStage',hongxian:'ribbon',tingyixia:'teacherPlan'};
const selfPrep = new Set(['tafeng','jiewang','diban','huiguo','dixia','lingxin','rongzai','feibai','liubai','luokuan','kongjie','jingxiang','shuizhong','tongqin','gongwei','jiaban','jingmo']);
const position=a=>({x:a.x,z:a.z||0});
const distance=(a,b)=>Math.hypot(a.x-b.x,(a.z||0)-(b.z||0));
const zone=a=>Math.abs(a.x)<2.3?'front':Math.abs(a.x)>4.4?'back':'mid';
const speed=a=>Math.hypot(a.vx,a.vz||0);

const perHitLimit=series=>series==='masters'?9:12;
function amuletBonus(level,series){
  return {stamina:6+level*8,energy:Math.min(2+level*4,perHitLimit(series))};
}

module.exports=function attach(Y,m,run,stage){
  const R=Y.CupTrial,K=R.kit,{skills,cards,tactic}=R.buildOf(run),[p,o]=m.players,s=m.shuttle;
  const has=id=>cards.has(id),form=m.tournament?.run===run&&!m.tournament.merchant&&R.practice(run),practice=form?{...form,done:0}:null;
  const synLevel=Object.fromEntries(R.synergies(run).map(x=>[x.id,x.level]));
  const feats={polePoints:0,rollPoints:0,boardPoints:0,netWins:0,smashWins:0,castsWon:0,families:new Set(),behind:false};
  const hall=stage?.boss?null:stage?.hall,amulet=!run.build.medal&&run.build.talents?.amulet;
  const limit=run.series==='masters'?{loss:22,drain:38,back:.6,total:26}:{loss:28,drain:50,back:.65,total:36};
  limit.hit=perHitLimit(run.series);
  const bank={debt:0,heat:0,losses:0,watch:new Map()};
  const q={};
  let powers,rival;
  const recover=(n,a=p)=>{a.stamina=Math.min(Y.C.STAM_MAX,a.stamina+n);};
  const hints={flash:'跳杀 +18%',amber:'急坠',relayStep:'加速',iceheart:'解缓',hawk:'跳杀 +24%',
    current:'长球 +20%',nova:'追杀 +32%',redEcho:'重置冷却',tide:'自由跑',jet:'加速',redBlade:'追击',
    gPhoenix:'涅槃',gWings:'空中折返',gDrum:'免扣杀体耗',gNerve:'修正失位',gTitan:'定点重杀',
    gFerry:'回中',gSpring:'+14体',gMirror:'镜返',gHook:'反手钩救',third:'免费跳',rescueMid:'解缓',
    footwork:'急停免耗',jumpSpring:'助跑起跳',longArm:'伸臂',critFeather:'蓄力',zenith:'变招',aurora:'蓄力'};
  const cue=(id,f='synergy',suffix='',who=0)=>{
    if(!who&&powers&&cards.has(id))powers.calls.set(id,(powers.calls.get(id)||0)+1);
    const spec=K.spec(id);
    const name=spec&&R.relics.current(run)?R.describe(id,run).name:spec?.name||K.tactics[id]?.name||id;
    if(!suffix&&R.relics.current(run)&&hints[id])suffix=' · '+hints[id];
    const label=name+suffix,a=m.players[who];
    m.emit({type:'cupProc',p:who,x:a.x,y:a.y+2.2,z:a.z,label,cues:[{n:label,f,q:f==='synergy'?3:2}]});
  };
  function once(id){if(q.used.has(id))return false;q.used.add(id);return true;}
  const ready=id=>has(id)&&!q.used.has(id);
  const move=id=>tactic===id&&!q.used.has('tactic');
  function play(id){if(!move(id))return false;q.used.add('tactic');cue(id);return true;}
  const manual=a=>m.phase==='rally'&&s.live&&!s.held&&!s.netHit&&!m.cloneHitting&&
    (s.lastHitter!==a.idx&&s.crossedNet||s.assistSetup===a.idx);
  function bonus(id,n,kind='hit'){
    if(kind==='hit'&&q.perBall>0)return 0;
    const grant=Math.max(0,Math.min(n,limit.total-q.energy,kind==='hit'?limit.hit-q.perBall:kind==='point'?10-q.onScore:n,
      Y.C.ENERGY_MAX-p.energy+bank.debt));
    if(grant<=0)return 0;
    q.energy+=grant;
    if(kind==='hit')q.perBall+=grant;
    if(kind==='point')q.onScore+=grant;
    m.gainEnergy(p,grant);cue(id,'charge',' +'+Number(grant.toFixed(1))+'能');
    return grant;
  }
  function drain(id,n){
    if(q.ballDrain>0)return;
    const paid=Math.max(0,Math.min(o.stamina,n,limit.loss-q.ballDrain,limit.drain-q.drain));
    if(!paid)return;
    m.spend(o,paid);q.ballDrain+=paid;q.drain+=paid;cue(id,'drain',' −'+Number(paid.toFixed(1))+'体');
  }
  function reset(){
    for(const k of Object.keys(q))delete q[k];
    Object.assign(q,{used:new Set(),hits:0,perfect:0,casts:0,spark:0,energy:0,drain:0,perBall:0,ballDrain:0,onScore:0,
      swaps:0,alternations:0,clean:0,walk:0,stand:0,returns:0,coil:0,runDist:0,lastX:p.x,lastZ:p.z||0,
      prevGround:p.onGround,oldSpeed:0,oldRival:0,oldRivalX:o.x,streak:0,drum:bank.drum,mark:bank.mark});
    bank.drum=false;bank.mark=null;
    if(bank.ration&&p.stamina<45){recover(12);bank.ration=false;cue('rations','heal');}
    if(bank.wager){m.gainEnergy(p,8);bonus('gambler',6,'point');bank.wager=false;}
    if(bank.deposit){bonus('tempoBank',7,'point');bank.deposit=false;}
    if(bank.penalty){p.energy=Math.max(0,p.energy-4);bank.penalty=false;}
    bank.heat=Math.min(1,bank.heat);
    if(s.ctl?.k==='cupSilk')s.ctl=null;
    delete s.cupAir;
  }
  const hasPrep=skills.some(id=>selfPrep.has(id)&&!Y.SKILLS[id].preServePlacement);
  const dawn=()=>has('gFlare')&&m.score[0]+m.score[1]<2&&!q.used.has('gFlare');
  function timer(id){
    const entry=p.cnt.club?.ready?.[id]||p.cnt.mirage?.ready?.[id]||m.ents.find(e=>e.o===0&&(devices[id]===e.k||e.sid===id)&&e.t>0);
    if(entry)return [entry,'t'];
    if(buffs[id]&&p.buff[buffs[id]]>0)return [p.buff,buffs[id]];
    if(id==='dixia'&&p.cnt.school?.ready>0)return [p.cnt.school,'ready'];
    if(id==='zhongli'&&p.buff.gravOn>0)return [p.cnt,'gravLeft'];
  }
  // A preview is pure. Only a successful first-stage cast commits sources, discounts or debt.
  function quote(id,base){
    const skill=Y.SKILLS[id];
    base??=(m.courtMode==='3d'?skill?.cost3d:null)??skill?.cost??0;
    const thrift=has('thrift:'+id),light=thrift&&!q.used.has('thrift:'+id);
    let fee=light?Math.ceil(base*.8):base;
    const credits=[];
    function reduce(key,n){
      const cut=Math.max(0,Math.min(n,fee-Math.ceil(base*.5)));
      if(cut){fee-=cut;credits.push(key);}
    }
    if(!thrift){
      if(bank.heat>=2)reduce('gDynamo',8);
      if(q.relay&&q.relay!==id&&ready('relay'))reduce('relay',5);
      if(q.drum)reduce('gDrum',5);
      if(dawn()&&!hasPrep)reduce('gFlare',5);
      if(q.arcane)reduce('arcane',3);
      if(q.spark)reduce('comboSpark',q.spark);
    }
    const gap=fee-p.energy;
    let source=null,cash=fee;
    if(gap>0&&gap<=12&&has('battery')&&!bank.battery){source='battery';cash=p.energy;}
    else if(!thrift&&ready('bloodEngine')&&p.stamina>=60&&gap<=7){source='bloodEngine';cash=Math.max(0,fee-7);}
    else if(gap>0&&gap<=6&&ready('sparkDebt')&&!bank.debt){source='sparkDebt';cash=p.energy;}
    return {id,cash,fee,source,credits,light,thrift};
  }
  function pay(a,id,cost,pr){
    if(a!==p||id==='fanshe'&&p.cnt.reflectorFreeBoard)return;
    const bill=quote(id);
    if(bill.light&&once('thrift:'+id))cue('thrift:'+id,'cast',' · 减费');
    for(const key of bill.credits){
      if(has(key))cue(key,'charge',' · 减费');
      if(key==='arcane')q.arcane=false;
      else if(key==='gDynamo')bank.heat=0;
      else if(key==='gDrum')q.drum=false;
      else once(key);
    }
    if(bill.source){
      const diff=bill.fee-cost;
      if(bill.source==='battery')bank.battery=true;
      if(bill.source==='sparkDebt'){bank.debt=diff+2;once('sparkDebt');}
      if(bill.source==='bloodEngine'){m.spend(p,12);once('bloodEngine');}
      cue(bill.source,'cast',bill.source==='sparkDebt'?' 欠'+bank.debt+'能':'');
    }
    q.bill=bill;
    if(has('echo:'+id)&&!bill.thrift&&!q.used.has('echo:'+id))bank.watch.set(id,{cost,hit:m.hitCount});

    if(has('craft:shensuo')&&id==='shensuo')q.longPole=pr?.cupHold>=.3;
  }
  function placed(a,id){
    if(a!==p)return;
    if(id==='shensuo'&&has('craft:shensuo')){
      const pole=m.entOf('pole',0);
      if(pole){pole.boost=!!q.longPole;if(!q.longPole)pole.cupRetract=8.7;}
    }
    const w=bank.watch.get(id);
    if(w){
      const t=timer(id);
      if(t&&t[0]!==p.buff)Object.assign(w,{timer:t[0],charges:t[0].n});
      else bank.watch.delete(id);
    }
  }
  function skill(e){
    const a=m.players[e.p],bill=e.p===0?q.bill:null;
    if(!e.p)delete q.bill;
    if(!(e.paid>0||bill?.source))return;
    if(!bank.first&&hall?.firstCastRefund){
      bank.first=true;
      if(a===o)m.gainEnergy(o,hall.firstCastRefund);
      else if(!bill?.thrift)bonus('落日抢先',Math.min(hall.firstCastRefund,Math.floor(e.paid*limit.back)),'cast');
    }
    if(a===o){q.siphon=true;if(hall?.skillStam)recover(hall.skillStam,o);return;}
    if(!skills.includes(e.id))return;
    if(q.arcane&&bill?.thrift)q.arcane=false;
    powers?.cast(e.id);
    q.casts++;q.clean=0;if(q.flow)q.flowEnded=true;q.flow=false;q.lastCast=e.id;q.afterCast=0;q.spark=0;q.relay=null;q.deposit=false;
    if(q.stored){q.switchCast=true;q.stored=false;}
    if(q.flipChance&&move('能逆')){q.force=true;q.flipChance=false;}
    if(ready('rebound')&&m.time-q.hitAt<=.25&&p.swing?.hit){
      p.swing.dur-=(p.swing.dur-p.swing.t)*.5;once('rebound');cue('rebound','cast');
    }
    if(has('overdriveHit'))q.driveUntil=m.time+2;
    if(ready('shockWave'))q.wave=true;
    if(has('gDynamo')){
      if(bank.heat&&!bank.cooled)bank.heat=0;
      else if(e.paid>=15)bank.heat=Math.min(2,bank.heat+1);
      bank.cooled=false;
    }
    if(ready('gClock')){
      const other=skills.find(id=>id!==e.id),t=other&&timer(other);
      once('gClock');
      if(t&&other!=='zhongli')q.freeze={obj:t[0],key:t[1],left:1.2};
      else q.buffer=.12;
      cue('gClock','gold',q.freeze?' 暂停计时':' 可预按');
    }
    if(stage?.boss?.mirrorCast){m.gainEnergy(o,6);recover(8,o);cue('镜面反制','rival','',1);}
  }
  function point(e){
    const won=e.winner===0,direct=won&&e.kind==='winner'&&!s.isServe&&!s.cupDevice&&q.lastHit===m.hitCount;
    bank.deposit=q.deposit;
    if(has('rations')&&p.stamina>75)bank.ration=true;
    if(won){
      bank.losses=0;
      if(q.casts)feats.castsWon++;
      if(e.kind==='winner'&&!s.isServe){
        const key={shensuo:'polePoints',dixia:'rollPoints',fanshe:'boardPoints'}[e.finisher];
        if(key)feats[key]++;
        if(direct){
          feats.families.add(q.prev);
          if(q.prev==='short')feats.netWins++;
          if(q.prev==='attack')feats.smashWins++;
          if(q.wager===m.hitCount)bank.wager=true;
          if(has('gDrum')&&(smash(e.shot)||e.shot==='drive'))bank.drum=true;
          if(has('gSovereign')){bank.mark=q.lastPlace;cue('gSovereign','gold',' · 记住落点');}
        }
      }
      if(bank.escrow!=null){
        m.gainEnergy(p,bank.escrow);delete bank.escrow;bonus('lastCall',6,'point');
      }
    }else{
      bank.losses++;
      if(m.score[1]-m.score[0]>=2)feats.behind=true;
      if(q.gamble===m.hitCount&&e.kind==='error')bank.penalty=true;
      if(hall?.shortWinStam&&e.kind==='winner'&&short(e.shot))recover(hall.shortWinStam,o);
      if(has('lastCall')&&!bank.locked&&m.score[1]===m.opt.target-1&&m.score[0]<m.score[1]){
        bank.locked=true;bank.escrow=Math.min(12,p.energy);p.energy-=bank.escrow;cue('lastCall','guard',' 封存'+bank.escrow);
      }
    }
    if(!won&&has('ember')&&(bank.emberCount||0)<2){bank.ember=true;bank.emberCount=(bank.emberCount||0)+1;}
    bank.mistake=q.lastType;
    q.queue=null;q.hold=null;
  }
  function opponent(type,quality,ctx,assisted){
    const direct=q.lastHit===m.hitCount;
    if(!assisted){
      if(q.storm&&distance(q.storm,s)<=1&&q.storm.until>m.time){
        q.storm=null;drain('gStorm',9);powers?.relics?.seal(o,.5);
      }
      if(direct&&q.prev==='attack'){
        powers?.relics?.blocked();
        if(ready('nova')&&once('nova'))q.nova=q.novaJump=true;
        if(ready('thunder')&&(ctx.save||ctx.lowSave||quality<.4)){once('thunder');drain('thunder',7);}
        if(ready('gStorm')){once('gStorm');q.storm={...position(s),until:m.time+2};cue('gStorm','gold',' 追同区');}
      }
      q.shortTaken=direct&&q.prev==='short'?(q.shortTaken||0)+1:0;
      if(q.shortTaken===2&&ready('frost')){
        once('frost');q.ice={...position(s),until:m.time+1.8};cue('frost','slow');
      }
      if(q.force&&quality<.4&&play('能逆')){
        if(bank.debt)bank.debt=Math.max(0,bank.debt-6);else q.quick=true;
      }
      if(q.chargeWait&&move('稳能')&&q.stand>=.35&&play('稳能'))bonus('长跑蓄电',5);
      q.oppPlace=position(s);
    }else q.shortTaken=0;
    if(direct&&q.prev==='attack'){
      if(move('攻攻')&&q.firstSmash===m.hitCount)q.chain=true;
      if(move('攻能')&&q.castSmash===m.hitCount)q.energyJump=true;
    }
    q.force=false;q.chargeWait=false;
  }
  function returned(a,type,quality,ctx={},assisted=false,fromSetup=false){
    if(q.credited===m.hitCount||s.lastHitter===a.idx&&!fromSetup&&!ctx.schoolSteal)return;
    q.credited=m.hitCount;
    if(a===o){
      if(!assisted)powers?.relics?.step(o,family(type),quality>=.85);
      opponent(type,quality,ctx,assisted);return;
    }
    if(assisted){
      q.perfect=q.clean=q.streak=q.alternations=q.consecutive=q.spark=0;
      q.prev=q.lastType=q.comboType=null;q.combo=[];q.swap=q.siphon=false;
      if(q.flow){q.flow=false;q.flowEnded=true;}
      return;
    }
    const f=family(type),prev=q.prev,perfect=quality>=.85,save=ctx.save||ctx.lowSave,behind=m.score[0]<m.score[1];
    const switched=prev==='long'&&f==='short'||prev==='short'&&f==='long';
    q.hits++;q.consecutive=(q.consecutive||0)+1;q.hitAt=m.time;q.lastHit=m.hitCount+1;q.lastPlace=position(s);
    q.ballDrain=q.perBall=0;
    q.streak=f===prev?q.streak+1:1;q.perfect=perfect?q.perfect+1:0;
    q.alternations=switched?q.alternations+1:0;
    q.prev=f;q.lastType=type;q.mark=null;
    powers?.returned(f,perfect,save,switched,behind);
    if(amulet&&!bank.amulet&&p.stamina<30){
      const gain=amuletBonus(amulet,run.series);
      bank.amulet=true;recover(gain.stamina);bonus('羽冠护符',gain.energy);
    }
    if(practice&&!q.used.has('practice')&&practice.done<practice.target){
      const done={power:smash(type)&&(prev==='long'||perfect),trick:switched,endure:q.hits>=3,arcane:q.casts>0,gambit:save||bank.losses};
      if(done[practice.id]){once('practice');practice.done++;cue('试招 '+practice.done+'/'+practice.target);}
    }
    if(stage?.readAfter&&q.streak>=stage.readAfter&&once('read')){
      o.slow=0;recover(12,o);m.gainEnergy(o,8);cue('识破球路','rival','',1);
    }
    if(stage?.boss?.antiShort&&f==='short'&&prev==='short'){recover(8,o);m.gainEnergy(o,8);cue('封网戒备','rival','',1);}
    if(hall?.rallyEnergy&&q.hits%3===0)m.gainEnergy(o,hall.rallyEnergy);
    if(hall?.rallyStam&&q.hits===5)recover(hall.rallyStam,o);
    if(stage?.boss?.rallyHeal6&&q.hits===6)recover(stage.boss.rallyHeal6,o);
    bank.cooled=true;
    if(q.casts){
      q.afterCast++;q.relay=q.lastCast;
      if(synLevel.arcane&&once('arcaneBase'))q.arcane=true;
      if(q.afterCast===2&&move('能能'))q.buffer=.18;
      if(f==='attack')q.castSmash=q.lastHit;
    }
    if(has('comboSpark'))q.spark=q.comboType===type?0:Math.min(6,q.spark+2);
    q.comboType=type;
    if(has('tempoBank')&&!q.casts&&q.hits===3)q.deposit=true;
    if(ready('surge')&&bank.losses===2&&smash(s.shot)){once('surge');bonus('surge',9);}
    if(has('breath')&&bank.losses&&q.hits===1&&!q.sprint){recover(12);cue('breath','heal');}
    if(has('coil')&&q.coilReady&&q.coil<2){q.coil++;q.coilReady=false;bonus('coil',5);}
    if(ready('siphonHit')&&q.siphon&&perfect&&o.energy>0){
      const n=bonus('siphonHit',Math.min(5,o.energy));o.energy-=n;if(n)once('siphonHit');
    }
    q.siphon=false;
    if(ready('gPhoenix')&&!bank.phoenix&&p.stamina<18&&p.energy>=10&&save){
      bank.phoenix=true;if(powers?.relics)q.relic0.jump=true;p.energy=0;p.stamina=40;p.slow=0;cue('gPhoenix','gold');
    }
    if(ready('reserve')&&q.low&&quality>=.4){once('reserve');recover(16);cue('reserve','heal');}
    if(ready('third')&&q.consecutive===3)q.freeJump=true;
    if(has('switch')&&switched&&q.swaps<2)q.swap=true;
    if(synLevel.trick&&switched&&once('trickBase'))q.lateDrop=true;
    if(synLevel.gambit&&save&&once('gambitBase'))q.timing=true;
    if(synLevel.power&&long(type)&&zone(p)==='back'&&once('powerBase'))q.power=true;
    if(save){
      if(has('rescueMid'))q.purge=true;
      if(ready('mirageStep'))q.mirage=true;
      if(move('逆逆')&&behind&&smash(s.shot))q.recoverShot=true;
      if(move('攻逆')&&p.stamina<35&&smash(s.shot))q.freeRun=true;
      if(move('稳逆')&&p.stamina<35&&s.y<.6)q.returnSafe=true;
    }
    if(smash(s.shot)&&behind&&move('能逆'))q.flipChance=true;
    if(smash(s.shot)&&zone(p)==='mid'&&q.stand>=.35&&move('攻稳'))q.drive=true;
    if(p.vx*p.dir<-.5&&ctx.incomingSpeed>12&&move('变逆'))q.disguise=true;
    if(prev==='long'&&short(type)&&move('变能'))q.stored=true;
    if(f==='attack'&&!p.onGround&&q.gambleArmed){q.gamble=q.lastHit;q.gambleArmed=false;}
    if(f==='attack'&&!q.firstSmash)q.firstSmash=q.lastHit;
    if(f==='short'&&zone(p)==='front'){
      if(ready('gFerry'))q.ferry=true;
      if(move('变稳'))q.retreat=true;
      if(has('netTrap')){
        q.net=distance(q.lastPlace,q.net||{x:99})<=.8?q.net:q.lastPlace;
        q.netCount=q.net===q.lastPlace?1:q.netCount+1;
      }
    }
    if(has('gMirror')&&perfect&&short(s.shot))q.mirror=q.oppPlace;
    if(has('switchGrip')&&short(type))q.kill=m.time+2;
    if(long(type)&&zone(p)==='back'){
      if(ready('spring')){q.spring={...position(p),until:m.time+1.2};once('spring');}
      if(has('rush'))q.rush=true;
    }
    if(long(type)&&!p.onGround&&has('deepRest'))q.deep=true;
    if(ready('gSpring')&&quality>=.4){
      q[zone(p)]=true;
      if(q.front&&q.back){q.bead={...position(p),until:m.time+3};once('gSpring');}
    }
    if(has('weave')){
      q.combo=(q.combo||[]).slice(-2).concat(f);
      if(q.combo.join()==='long,short,attack'&&once('weave')){q.weave=m.time+.6;cue('weave','heal',' · 回气');}
    }
    if(quality>=.4&&p.onGround&&!ctx.skill&&!q.flowEnded){
      if(++q.clean>=4&&has('flowMaster')&&!q.flow){q.flow=true;cue('flowMaster','guard',' · 自由回位');}
    }else q.clean=0;
    if(has('gChain')&&q.hits===4){
      if(powers?.relics?.rewind())cue('gChain','gold',' · 冷却重置');
      if(long(type)){recover(10);cue('gChain','heal');}
      else if(short(type))bonus('gChain',6);
      else{shorten(.3);cue('gChain','gold');}
    }
    if(q.quick){shorten(.2);q.quick=false;}
    if(ready('first')&&s.isServe&&m.time-q.crossAt<=.55){once('first');shorten(.25);cue('first','cast');}
  }
  function shorten(f){if(p.swing?.hit)p.swing.dur-=(p.swing.dur-p.swing.t)*f;}
  function event(e){
    if(e.type==='serveReady'){reset();powers?.relics?.reset();}
    rival?.event(e);
    if(e.type==='skill')skill(e);
    if(e.type==='point')point(e);
    if(e.type==='hit'&&!e.p&&e.skill&&!e.serve){
      bank.watch.delete(e.skill);
      if(has('follow:'+e.skill)&&!q.follow&&!q.used.has('follow:'+e.skill))q.follow={id:e.skill,x:m.pred?.landX,z:m.pred?.landZ||0};
      if(has('shock:'+e.skill)&&once('shock:'+e.skill))q.shock=m.time+.5;
    }
    if(e.type==='skillProc'&&e.p===0&&m.hitCount>bank.watch.get(e.id)?.hit)bank.watch.delete(e.id);
    if(e.type==='skillMotion'&&!e.p&&e.stage==='recast')bank.watch.delete(e.id);
  }
  function timers(dt){
    if(q.freeze){
      const {obj,key,left}=q.freeze;
      if(obj[key]>0)obj[key]+=Math.min(dt,left);
      if((q.freeze.left-=dt)<=0)q.freeze=null;
    }
    for(const [id,w] of bank.watch){
      if(!w.timer)continue;
      if(w.timer.used||w.timer.hit||w.timer.n<w.charges){bank.watch.delete(id);continue;}
      if(w.timer.t>0&&(m.ents.includes(w.timer)||timer(id)?.[0]===w.timer))continue;
      bank.watch.delete(id);
      if(w.timer.t<=0&&once('echo:'+id))bonus('echo',Math.min(6,Math.floor(w.cost/3)),'cast');
    }
  }
  const env={Y,m,R,K,p,o,s,bank,q,has,ready,once,move,play,manual,synLevel,skills,short,long,smash,zone,speed,position,distance,
    cue,bonus,recover,dawn,hasPrep,selfPrep,timers,tactic};
  reset();
  if(R.evolution.current(run))env.powers=powers=require('./cup-powers')(env,run,cards);
  if(powers&&run.format==='trial')rival=require('./cup-rivals')(env,run,stage);
  p.cupCraft=skills.find(id=>has('craft:'+id));
  p.cupCost=(id,base)=>quote(id,base).cash;
  m.cupRules=m.cupEffects={rival,powers,feats,practice,synLevel,q,bank,tactic,limit,quote,pay,placed,event,returned,
    runFactor:powers?.relics?.runFactor,
    repay(n){const paid=Math.min(n,bank.debt);bank.debt-=paid;return n-paid;},
    hit(type,q,ctx,assisted){returned(p,type,q,ctx,assisted,false);},
    ...movement(env),...strokes(env)};
  const opening=R.openingBonus(run);
  if(opening)m.gainEnergy(p,opening);
  if(run.blessed&&!run.results.length)cue('冠军徽章','gold',' +'+R.relics.blessing[run.series]+'能');
};
module.exports.amuletBonus=amuletBonus;
