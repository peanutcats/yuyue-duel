'use strict';
module.exports=function movement({Y,m,p,powers,o,s,bank,q,has,ready,once,move,play,synLevel,zone,speed,position,distance,cue,recover,timers}){
  const C=Y.C,forward=()=>m.inputs[0].move||0,now=()=>m.time;
  const towardMid=()=>forward()*(Math.abs(p.x)-3.35)>0;
  function turn(a){
    if(a===o){
      if(q.stumble){q.stumble=false;o.slow=Math.max(o.slow,.12);q.turnLock=now()+.12;}
      return false;
    }
    if(q.mirage&&once('mirageStep')){q.accel=now()+.3;cue('mirageStep','guard');}
    if(q.freeTurn){q.freeTurn=false;return true;}
    if(has('footwork')&&q.hitAt!=null&&now()-q.hitAt<=.45&&q.turnHit!==q.hits){
      q.turnHit=q.hits;cue('footwork','guard');return true;
    }
    return false;
  }
  function jump(a){
    if(a!==p){
      if(q.shock>=now())q.shocked=true;
      if(powers?.relics?.jump(a))return {free:true};
      return;
    }
    const run=q.runDist>=1.2&&q.runDir===p.dir;
    q.clean=0;if(q.flow){q.flow=false;q.flowEnded=true;}
    q.airRun=run;q.jumpX=p.x;q.swingInAir=!!p.swing;
    let free=false,scale=1;
    if(powers?.relics?.jump(a))free=true;
    else if(q.novaJump){free=true;q.novaJump=false;}
    else if(q.freeJump){free=true;q.freeJump=false;once('third');cue('third','guard');}
    else if(q.energyJump&&p.energy>=4&&play('攻能')){free=true;p.energy-=4;}
    if(q.freeRun&&play('攻逆')){q.gambleArmed=true;q.airRun=true;scale=1.12;}
    if(run&&has('jumpSpring')){scale=1.12;cue('jumpSpring','guard');}
    if(q.chain&&play('攻攻')){q.takeoff=.1;q.chain=false;}
    if(q.secondUntil>=now()&&once('highGear'))cue('highGear','guard');
    return {free,scale};
  }
  function mods(a,M){
    if(m.phase!=='rally')return;
    powers?.relics?.mods(a,M);
    if(a===o){
      if(q.turnLock>now())M.accel*=.1;
      if(q.skid>now())M.accel*=.2;
      return;
    }
    powers?.mods(M);
    if(q.hold||q.slide||q.brake!=null)M.noJump=1;
    if(q.hold)M.fix=1;
    if(q.accel>now())M.accel*=1.35;
    if(has('anchor')&&q.restart>now())M.accel*=.85;
    if(q.heavy>now()&&forward()>0)M.move*=.85;
    const run=has('swiftSole')&&q.runDist>=2.4?1.12:1;
    M.move*=Math.max(run,q.burst>now()&&forward()>0?1.2:1,q.dash>now()&&forward()>0?1.3:1);
  }
  function tick(dt){
    if(m.phase!=='rally')return;
    timers(dt);
    const t=now(),mv=forward(),still=p.onGround&&speed(p)<.6;
    q.stand=still?q.stand+dt:0;
    if(!q.anchor||distance(p,q.anchor)>.4)q.anchor=null;
    if(has('anchor')&&q.stand>=.45)q.anchor=position(p);
    if(q.anchor&&mv&&still)q.restart=t+.2;
    if(q.stand>=.45&&zone(p)==='back'&&mv>0&&has('heavyGuard'))q.heavy=t+.5;
    if(q.low!==true&&p.stamina<25)q.low=true;
    if(speed(p)>C.STAM_JOG)q.sprint=true;
    if(q.flow&&p.swing?.hit)p.slow=0;
    if(p.onGround&&q.deep){
      if(!still)q.deep=false;
      else if(q.stand>=.1){p.stamDelay=Math.max(0,p.stamDelay-.4);q.deep=false;cue('deepRest','heal');}
    }
    if(q.rush&&mv>.15&&p.onGround&&!m.mods(p).fix){
      m.spend(p,4);q.rush=false;q.burst=t+.55;cue('rush','cast');
    }
    if(q.fakeRush&&p.onGround&&mv>.15&&play('攻变')){q.dash=t+.4;q.fakeRush=false;}
    if(q.ferry&&!p.swing?.serve&&p.onGround&&mv<-.2&&p.stamina>=6&&zone(p)==='front'&&once('gFerry')){
      q.slide=true;m.spend(p,6);cue('gFerry','gold');
    }
    if(q.slide){
      if(!p.onGround||Math.abs(p.x)>=3.3||m.mods(p).fix){q.slide=false;p.vx=0;}
      else p.drive=-p.dir*Math.min(7,Math.max(0,3.35-Math.abs(p.x))/dt);
    }
    if(q.returnSafe&&towardMid())p.slow=0;
    if(q.chargeWait&&!still&&move('稳能')&&play('稳能')){q.chargeWait=false;q.freeTurn=true;}
    if(q.spring&&q.spring.until>t&&distance(p,q.spring)<=.65&&still){
      q.spring.still=(q.spring.still||0)+dt;
      if(q.spring.still>=.4){recover(9);q.spring=null;cue('spring','heal');}
    }else if(q.spring)q.spring.still=0;
    if(q.bead&&q.bead.until>t){
      q.bead.x+=(3.35*p.side-q.bead.x)*dt;
      q.bead.z*=1-dt;
      if(p.onGround&&distance(p,q.bead)<=.42){recover(14);q.bead=null;cue('gSpring','heal');}
    }
    if(!p.onGround&&q.airRun&&ready('gWings')&&mv<-.25&&p.stamina>=6){
      once('gWings');q.brake=p.x;p.vx=0;m.spend(p,6);cue('gWings','gold');
    }
    if(!p.onGround&&q.brake!=null&&mv<0){
      const left=.8-(q.brake-p.x)*p.dir;
      if(left>0)p.drive=-p.dir*Math.min(4,left/dt);
      else q.brake=null;
    }
    if(q.preselect){
      const id=q.preselect;q.preselect=null;
      const slot=p.kit.act.indexOf(id);
      if(slot>=0&&m.useSkill(p,slot))cue('gFlare','cast');
    }
    if(q.queue){
      const a=q.queue;
      if(s.ver!==a.ver||t>a.until||p.kit.act[a.slot]!==a.id)q.queue=null;
      else if(p.skillCd<=0&&!p.swing&&p.cooldown<=0&&!Y.skillRecastReady(m,p,a.id)&&!m.castCheck(p,a.id)){
        q.queue=null;
        if(m.useSkill(p,a.slot,a.pr)){if(q.buffer===.18)play('能能');q.buffer=0;}
      }
    }
    if(q.hold&&t>=q.hold.until)m.cupRules.release('drop');
    if(q.adjust&&t>=q.adjust.until){
      const {slot,id,pr,ver}=q.adjust;q.adjust=null;
      if(s.ver===ver&&p.kit.act[slot]===id&&!Y.skillRecastReady(m,p,id))m.useSkill(p,slot,pr);
    }
  }
  function moved(a,dt){
    if(m.phase!=='rally')return;
    const t=now();
    if(a===o){
      if(q.shocked&&o.onGround){q.shocked=false;q.stumble=true;}
      if((q.oldRivalX+o.dir*3.35)*(o.x+o.dir*3.35)<=0&&Math.abs(o.vx)>2)q.crossedMid=t;
      if(o.onGround&&q.oldRival>1&&speed(o)<=1){
        if(q.ice&&q.ice.until>t&&distance(o,q.ice)<=.8){
          o.vx=q.oldVX*1.3;q.skid=t+.32;q.ice=null;
        }
        if(ready('apexHunter')&&t-q.crossedMid<.65){q.hunt=t+1.5;q.huntDir=q.oldVX*o.dir>0?'前冲':'后退';}
      }
      q.oldRival=speed(o);q.oldRivalX=o.x;q.oldVX=o.vx;
      return;
    }
    if(q.hold){p.x=q.hold.x;p.z=q.hold.z;p.vx=p.vz=0;}
    if(q.takeoff&&!p.onGround){
      // No teleport. Front-load part of the jump impulse, never grant another jump.
      p.vy+=Math.min(.95,q.takeoff*Y.C.G);q.takeoff=0;
    }
    const dx=p.x-q.lastX,dz=(p.z||0)-q.lastZ,dir=Math.sign(dx),z=zone(p);
    q.lastX=p.x;q.lastZ=p.z||0;
    const walking=p.onGround&&Math.hypot(dx,dz)<=dt*m.maxSpeed(p)*1.25&&!p.buff.dive&&!p.buff.rollForm&&!p.cnt.school?.visit;
    if(!walking||Math.abs(dx)<.2*dt)q.runDist=0;
    else{q.runDist=(dir===q.runDir?q.runDist:0)+Math.abs(dx);q.runDir=dir;}
    if(has('swiftSole')&&q.runDist>=2.4&&once('swiftSole'))cue('swiftSole','guard',' · 加速');
    if(!p.onGround&&p.swing)q.swingInAir=true;
    if(!q.prevGround&&p.onGround){
      q.brake=null;q.gambleArmed=false;
      if(ready('highGear')&&!q.swingInAir){q.secondUntil=t+.25;p.land=0;}
    }
    q.prevGround=p.onGround;
    if(!walking){q.edge=null;q.fromBack=false;}
    else if(z!=='mid'){
      if(q.edge&&q.edge!==z&&has('coil'))q.coilReady=true;
      q.edge=z;q.fromBack=z==='back';q.midCounted=false;
    }else{
      if(q.purge&&once('rescueMid')){q.purge=false;p.slow=0;cue('rescueMid','heal');}
      if(q.stand>=.35){
        if(synLevel.endure&&once('endureBase'))p.stamDelay=Math.max(0,p.stamDelay-.3);
        if(q.edge&&!q.midCounted){q.returns++;q.midCounted=true;}
        if(q.fromBack&&move('稳能'))q.chargeWait=true;
        if(q.returnSafe&&play('稳逆')){q.returnSafe=false;p.slow=0;p.buff.slip=0;p.buff.tripped=0;}
      }
    }
    if(p.stamina<25)q.low=true;
  }
  function regen(a,rate){
    if(a!==p||!p.onGround||m.phase!=='rally'||p.stamDelay>0||p.swing&&!p.swing.hit)return rate;
    if(has('ironLung')&&p.stamina<55&&speed(p)>=.6&&speed(p)<C.STAM_JOG)return Math.max(rate,C.STAM_REST*.45);
    return q.weave>now()?Math.max(rate,C.STAM_MOVE_REGEN):rate;
  }
  return {tick,moved,mods,regen,jump,turn};
};
