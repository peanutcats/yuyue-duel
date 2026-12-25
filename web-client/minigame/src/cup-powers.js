'use strict';
// Cooldowns cross points, never matches. Old draws keep their original use-once lifecycle.
module.exports=function powers(env,run,cards){
  const {Y,m,R,p,s,q,bank,has,once,cue,recover,bonus,short,long,smash,zone}=env;
  const book=R.evolution.cards, cooldown=new Map(), calls=new Map();
  const available=()=>[...cards].filter(id=>book[id]?.active);
  const relics=R.relics.current(run)?require('./cup-relic-effects')(env,run,cooldown):null;
  const state={relics,selected:available()[0],available,calls,
    cycle(){
      const a=available();
      state.selected=a[(a.indexOf(state.selected)+1)%a.length];
    },
    left(id){return Math.max(0,Math.ceil((cooldown.get(id)||0)-m.time));},
    use(id=state.selected){
      if(!cards.has(id)||!book[id]?.active||state.left(id)||!['rally','serve'].includes(m.phase)||
        m.winner>=0||m.hitstop>0||m.tournament?.run!==run||run.results.length!==m.tournament.index)return false;
      const card=relics?R.describe(id,run):book[id];
      switch(id){
        case 'mint':
          if(p.stamina>=Y.C.STAM_MAX&&!p.slow)return false;
          p.slow=0;recover(Y.C.STAM_MAX);q.mintEnd=m.time+5;break;
        case 'cell': case 'charge':
          if(p.energy>=Y.C.ENERGY_MAX)return false;
          if(relics&&id==='charge')q.drumFinish=true;
          m.gainEnergy(p,id==='cell'?60:22);break;
        case 'needle': case 'calm':
          if(q.focusEnd>m.time)return false;
          q.focusEnd=m.time+(id==='needle'?8:5);
          if(id==='needle'){q.focusSuper=true;q.needleReady=true;}
          else q.focusSuper=false;
          q.calm=id==='calm';
          break;
        case 'jet':q.jetEnd=m.time+4;break;
        case 'smite':
          if(q.smiteReady)return false;
          recover(30);q.smiteReady=true;break;
        case 'redBlade':
          if(q.blades)return false;
          q.blades=2;break;
        case 'rallyMed':
          if(p.stamina>=Y.C.STAM_MAX&&!p.slow)return false;
          p.slow=0;recover(35);q.insured=true;break;
        default:return false;
      }
      const effect={mint:'回满体力',cell:'+60能',charge:'+22能',smite:'蓄力',needle:'精准',calm:'扩拍',rallyMed:'解缓',redBlade:'双斩',jet:'加速'};
      cue(id,'cast',relics?' · '+effect[id]:card.cd?' · '+card.cd+'秒':' · 已消耗');
      if(card.cd)cooldown.set(id,m.time+card.cd);
      else{
        (run.build.spent||=[]).push(id);
        cards.delete(id);
        if(state.selected===id)state.selected=available()[0];
        if(Y.Profile?.d?.tournament?.run===run)Y.Profile.save();
      }
      return true;
    },
    cast(id){
      relics?.cast();
      const flow='flow:'+id,art='art:'+id;
      if(has(flow)&&once(flow)){recover(6);q.fastFinish=true;cue(flow,'heal');}
      if(!has(art))return;
      switch(book[art].branch){
        case 0:q.sprintEnd=m.time+2;break;
        case 1:q.artHit=art;break;
        case 2:if(once(art))q.artHeart=art;break;
        case 3:if(!q.used.has(art))q.artCharge=art;break;
        case 4:q.steadyEnd=m.time+2.5;break;
        default:return;
      }
      cue(art,'cast');
    },
    mods(M){
      if(q.jetEnd>m.time){M.move*=1.24;M.accel*=1.35;}
      else if(q.sprintEnd>m.time){M.move*=1.2;M.accel*=1.30;}
      if(q.mintEnd>m.time){M.move*=1.15;if(relics)M.cupCost=.5;}
      if(q.focusEnd>m.time){
        const k=q.focusSuper?1.35:1.2;
        M.timing*=q.focusSuper?1.8:1.45;M.reach*=k;M.reachFast*=k;
      }
      else if(q.steadyEnd>m.time)M.timing*=1.30;
    },
    returned(f,perfect,save,switched,behind){
      relics?.returned(f,perfect,save,switched,behind);
      if(q.fastFinish&&p.swing){p.swing.dur-=Math.max(0,p.swing.dur-p.swing.t)*.25;q.fastFinish=false;}
      if(q.artHeart){recover(14);q.artHeart=null;}
      if(perfect&&q.artCharge&&once(q.artCharge)){bonus(q.artCharge,7);q.artCharge=null;}
      if(has('ember')&&bank.ember){if(relics){p.slow=0;q.sprintEnd=m.time+2;}bank.ember=false;recover(20);bonus('ember',8);}
      if(has('relayStep')&&smash(s.shot)&&once('relayStep')){q.sprintEnd=m.time+1.6;cue('relayStep');}
      if(has('iceheart')&&save&&behind&&once('iceheart')){p.slow=0;recover(14);cue('iceheart','heal');}
      if(has('forkSpark')){
        (q.variety||=new Set()).add(f);
        if(q.variety.size===3&&once('forkSpark'))bonus('forkSpark',10);
      }
      if(has('pulse')&&q.casts&&perfect&&once('pulse')){bonus('pulse',9);if(relics?.rewind(6))cue('pulse','cast',' · 冷却 −6秒');}
      if(has('redEcho')&&p.stamina<30&&(bank.refills||0)<2){
        bank.refills=(bank.refills||0)+1;recover(42);p.slow=0;relics?.rewind(Infinity,true);cue('redEcho','heal');
      }
      if(has('zenith')&&perfect&&once('zenith')){bonus('zenith',12);q.unity=true;}
      if(has('aurora')&&switched&&once('aurora')){recover(100);bonus('aurora',12);q.aurora=true;}
      if(has('hawk')&&zone(p)==='back'&&f==='long'&&!q.used.has('hawk'))q.hawk=true;
      if(has('current')&&f==='short'&&switched&&once('current'))q.current=true;
      if(has('tide')){
        const z=zone(p);if(z!=='mid')q['tide'+z]=true;
        if(q.tidefront&&q.tideback&&once('tide')){recover(18);if(relics)q.relic0.free=m.time+3;bonus('tide',8);cue('tide','heal');}
      }
    },
    shot(type,perfect,air,ctx={}){
      let rate=relics?.shot(type,ctx,air)||1;
      const boost=(id,k)=>{rate=Math.max(k,rate);cue(id,'gold');};
      const attack=smash(type),f=attack?'attack':long(type)?'long':short(type)?'short':'drive';
      if(q.unity&&q.prev&&f!==q.prev){recover(8);boost('zenith',1.2);}
      if(has('amber')&&q.prev==='long'&&short(type)&&once('amber')){air.leaf=true;cue('amber');}
      if(q.current&&long(type)){q.current=false;boost('current',1.20);}
      if(has('art:gongdan')&&s.selfToss===0&&s.tossSkill==='gongdan'){
        if(short(type)){air.leaf=true;cue('art:gongdan');}
        if(attack)boost('art:gongdan',1.18);
      }
      if(attack){
        if(q.hawk&&!p.onGround&&once('hawk')){q.hawk=false;boost('hawk',1.24);recover(8);if(relics)q.sprintEnd=m.time+2;}
        if(has('flash')&&!p.onGround&&perfect&&once('flash'))boost('flash',1.18);
        if(q.artHit){boost(q.artHit,1.2);q.artHit=null;}
        if(q.smiteReady){boost('smite',1.50);q.smiteReady=false;}
        if(q.blades){boost('redBlade',1.30);q.blades--;}
        else if(q.needleReady){boost('needle',1.30);q.needleReady=false;}
        if(q.nova){q.nova=false;q.novaJump=false;boost('nova',1.32);}
        if(q.aurora){q.aurora=false;boost('aurora',1.35);}
      }
      return rate;
    }
  };
  return state;
};
