'use strict';

// Each side has its own contact history. A dealer actually plays with the
// three relics shown for sale. Free device returns never advance a recipe.
module.exports=function effects({Y,R,m,p,o,s,q,bank,has,once,cue,bonus,recover,smash,short,long},run,cooldown){
  const sets=new Map(R.relics.combos(run).filter(c=>c.active).map(c=>[c.id,c.name]));
  const goods=new Set(m.tournament?.merchant?.hand||[]);
  const pair=(id,f,detail)=>{
    if(!sets.has(id)||!once('pair-'+id))return false;
    cue(sets.get(id),f,' · '+detail);return true;
  };
  function rewind(seconds=Infinity,all=false){
    const list=[...cooldown].filter(([,t])=>t>m.time).sort((a,b)=>b[1]-a[1]);
    for(const [id,t] of all?list:list.slice(0,1))cooldown.set(id,Math.max(m.time,t-seconds));
    return list.length>0;
  }
  const ready=a=>q['relic'+a.idx]||={start:a.stamina,types:new Set(),hits:0};
  function reset(){
    ready(p);ready(o);
  }
  function shorten(a,percent){
    if(a.swing)a.swing.dur-=Math.max(0,a.swing.dur-a.swing.t-.01)*percent;
  }
  function step(a,f,perfect){
    const x=ready(a),other=a===p?o:p,off=a===p?has:id=>goods.has(id);
    const check=id=>off(id)&&once('stock-'+a.idx+id);
    const show=(id,f,desc)=>cue(id,f,' · '+desc,a.idx);
    const gain=(id,n)=>{
      if(a===p)bonus(id,n);
      else{m.gainEnergy(a,n);show(id,'charge','+'+n+' 能');}
    };
    const change=f==='long'&&x.last==='short'||f==='short'&&x.last==='long';
    x.hits++;x.last=f;x.types.add(f);
    if(x.paper)x.paper=false;
    if(x.immediate){shorten(a,1);x.immediate--;}
    if(f==='short'&&check('kite')){x.wind=m.time+2;show('kite','guard','加速');}
    if(perfect&&check('lantern'))gain('lantern',6);
    if(smash(s.shot)&&check('clasp')){a.slow=0;recover(12,a);show('clasp','heal','+12 体');}
    if(f==='attack'&&check('salt')){shorten(a,.35);show('salt','crit','快收拍');}
    if(x.hits===3&&check('sundial')){shorten(a,1);gain('sundial',8);show('sundial','cast','收势');}
    if(change&&check('paper')){x.paper=true;show('paper','guard','下拍扩拍');}
    if(a.stamina<45&&check('jade')){a.slow=0;x.free=m.time+3;show('jade','heal','自由跑');}
    if(smash(s.shot)&&check('decree')){
      const n=Math.min(12,other.stamina,Y.C.STAM_MAX-a.stamina);
      m.spend(other,n);recover(n,a);seal(other,.65);show('decree','drain','封跳');
    }
    if(x.start-a.stamina>=25&&check('hourglass')){
      a.stamina=x.start;shorten(a,1);show('hourglass','gold','体力回溯');
    }
    if(change&&check('duet')){
      x.jump=true;gain('duet',Math.min(12,other.energy));show('duet','gold','免费跳');
    }
    if(x.types.size>=3&&check('eclipse')){
      seal(other,1);x.eclipse=m.time+3;show('eclipse','gold','封跳 · 加速');
    }
    const uses='rebirth'+a.idx;
    if(off('rebirth')&&a.stamina<25&&(bank[uses]||0)<2){
      bank[uses]=(bank[uses]||0)+1;a.slow=0;recover(100,a);x.immediate=2;show('rebirth','heal','重生 · 快收拍');
    }
  }
  function seal(a,t){
    const x=ready(a);x.lock=Math.max(x.lock||0,m.time+t);
  }
  function returned(f,perfect,save,switched,behind){
    step(p,f,perfect);
    const x=ready(p);
    if(q.drumFinish){shorten(p,.5);q.drumFinish=false;cue('charge','cast',' · 快收拍');}
    if(q.calm&&q.focusEnd>m.time&&perfect){recover(10);q.calm=false;cue('calm','heal',' +10体');}
    if(save&&q.insured&&once('insured')){p.slow=0;cooldown.delete('rallyMed');cue('rallyMed','heal',' · 重置');}
    if(behind&&pair('dew','heal','+12体')){p.slow=0;recover(12);}
    if(perfect&&pair('lens','heal','+8体'))recover(8);
    if(smash(s.shot)&&pair('stride','guard','加速'))x.wind=m.time+2;
    if(q.hits===2&&sets.has('song'))bonus(sets.get('song'),7);
    if(save&&pair('balance','guard','免费跳'))x.jump=true;
    if(q.hits===3&&pair('stream','heal','自由跑')){x.free=m.time+3;recover(12);}
    if(q.hits===1&&bank.losses&&pair('torch','cast','加速')){rewind();x.wind=m.time+2;}
    if(f==='short'&&pair('pearl','crit','蓄力'))q.pearl=true;
    if(f==='short'&&perfect&&pair('moon','heal','+16体'))recover(16);
    if(switched&&pair('orbit','gold','回满 · 重置')){recover(100);rewind(Infinity,true);}
    if(p.stamina<35&&pair('phoenix','heal','回满 · 免费跳')){recover(100);x.jump=true;}
  }
  function shot(type,ctx,air){
    let boost=1;
    if(short(type)){
      if(Math.abs(p.x)<2.3&&pair('mist','leaf','急坠'))air.leaf=true;
      if(q.prev==='long'&&pair('frost','leaf','真假落叶'))air.leaf=ctx.cupFake=true;
      if(sets.has('moon')&&(q.moonShots||0)<2){
        q.moonShots=(q.moonShots||0)+1;ctx.cupFake=true;cue(sets.get('moon'),'leaf',' · 幻影');
      }
      if(q.nova){q.nova=q.novaJump=false;ctx.cupFake=air.leaf=true;cue('nova','gold',' · 佯攻');}
      if(q.bladeReturn&&q.blades){q.blades--;q.bladeReturn=false;air.leaf=true;cue('redBlade','leaf',' · 变线');}
    }
    if(smash(type)){
      if(pair('bolt','crit','扣杀 +16%'))boost=1.16;
      if(q.pearl){q.pearl=false;boost=1.26;cue(sets.get('pearl'),'crit',' +26%');}
      if(!p.onGround&&pair('hunter','crit','免体耗')){q.hunter=true;ctx.cupFreeSmash=true;}
      if(q.current){q.current=false;ctx.cupFreeSmash=true;cue('current','gold',' · 免体耗');}
      if(q.bladeReturn&&q.blades){q.bladeReturn=false;ctx.cupFreeSmash=true;}
      if(q.blades===2)q.bladeShot=true;
    }
    return boost;
  }
  function blocked(){
    if(q.bladeShot){q.bladeShot=false;q.bladeReturn=true;}
    if(q.hunter){q.hunter=false;ready(p).jump=true;}
    if(pair('storm','gold','封跳 · 免费跳')){seal(o,1);ready(p).jump=true;}
  }
  function mods(a,M){
    const x=q['relic'+a.idx];
    if(!x)return;
    if(x.lock>m.time)M.noJump=1;
    if(x.wind>m.time||x.eclipse>m.time)M.move*=1.18;
    if(x.paper||x.eclipse>m.time)M.timing*=1.5;
    if(x.paper){M.reach*=1.18;M.reachFast*=1.18;}
  }
  function jump(a){
    const x=ready(a);
    if(x.jump){x.jump=false;return true;}
    return false;
  }
  function runFactor(a){
    return ready(a).free>m.time?0:1;
  }
  reset();
  return {step,reset,returned,shot,blocked,mods,rewind,seal,jump,runFactor,
    cast(){if(pair('spark','cast','冷却 −10秒'))rewind(10,true);}};
};
