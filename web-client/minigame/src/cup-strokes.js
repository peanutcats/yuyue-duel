'use strict';
module.exports=function strokes({Y,m,p,powers,o,s,bank,q,skills,has,ready,once,move,play,manual,zone,short,long,smash,position,distance,cue,bonus,dawn,hasPrep,selfPrep}){
  const C=Y.C,space=m.courtMode==='3d',input=()=>m.inputs[0],half=()=>m.halfOf(1);
  const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
  const directional=id=>space?Y.spatialSkillDrag(id):Y.SKILLS[id].aim;
  const opening=id=>dawn()&&selfPrep.has(id)&&!Y.SKILLS[id].preServePlacement;
  function press(a,pr){
    if(a!==p)return false;
    const btn=pr.btn,t=m.time,sw=p.swing;
    if(btn==='skill'||btn==='skill2'){
      const slot=Number(btn==='skill2'),id=p.kit.act[slot];
      if(!id||q.hold)return !!q.hold;
      if(m.phase==='serve'&&opening(id)&&!m.serving){
        q.preselect=q.preselect===id?null:id;cue(q.preselect?'发球后启动':'已取消预选','cast');return true;
      }
      if(m.phase!=='rally'||Y.skillRecastReady(m,p,id))return false;
      if(q.adjust?.id===id){q.adjust=null;return false;}
      const wait=Math.max(p.skillCd||0,sw?.hit?sw.dur-sw.t:0,p.cooldown||0);
      if(q.buffer>0&&wait>0&&wait<=q.buffer){
        q.queue={slot,id,pr,until:t+q.buffer+C.DT,ver:s.ver};return true;
      }
      if(ready('skillVortex')&&directional(id)&&pr.aim&&m.canUse(p,slot)&&!m.castCheck(p,id)){
        q.adjust={slot,id,pr,until:t+.35,ver:s.ver};once('skillVortex');cue('skillVortex','cast',' 再按改向');return true;
      }
      return false;
    }
    if(m.phase!=='rally'||!['clear','smash','drop'].includes(btn))return false;
    if(q.slide){q.slide=false;p.vx=0;}
    if(q.hold){release(btn==='clear'?'clear':'drop');return true;}
    if(!sw||sw.hit||sw.serve||sw.rewritten||sw.t>C.SW_W1||m.mods(p).noSwing)return false;
    if(!has('phantomDrop')&&!has('switch')&&!has('skillVortex')&&!q.lateDrop&&!q.switchCast&&
       !['变变','攻变','变稳','变逆'].includes(m.cupRules.tactic))return false;
    const different=sw.btn!==btn,original=sw.cupStart||sw.btn;
    const trick=original==='smash'&&btn==='drop'&&(!p.onGround&&ready('phantomDrop')||move('攻变'));
    const fake=original==='clear'&&btn==='drop'&&move('变变')&&q.alternations>=2;
    const hidden=btn==='drop'&&move('变逆')&&q.disguise;
    const soft=btn==='drop'&&q.lateDrop&&sw.t<.165;
    const deep=btn==='clear'&&q.retreat&&move('变稳')&&zone(p)==='mid'&&sw.t<.205;
    const alternate=ready('skillVortex')&&!skills.some(directional);
    const free=!space&&sw.t<.085&&!sw.feinted;
    if(sw.cupChanged||!different&&!soft&&!deep)return false;
    if(!(trick||fake||hidden||soft||deep||q.swap||q.switchCast||alternate))return false;
    if(free&&different&&!trick&&!fake&&!hidden&&!deep)return false;
    if(btn==='smash'&&different&&original!=='smash')m.spend(p,(C.SWING_POWER_COST-C.SWING_COST)*m.costMul(p,true));
    if(fake)play('变变');
    else if(deep){play('变稳');sw.cupDepth=input().move;}
    else if(hidden)play('变逆');
    else if(!trick&&!soft&&!free){
      if(q.switchCast){play('变能');q.switchCast=false;}
      else if(q.swap){q.swap=false;q.swaps++;cue('switch','leaf',' · 改拍');}
      else once('skillVortex');
    }
    if(trick&&ready('phantomDrop')&&once('phantomDrop'))cue('phantomDrop','leaf',' · 假杀');
    sw.cupFake=original==='smash'&&btn==='drop';
    sw.btn=btn;sw.feinted=true;sw.cupChanged=!free||trick||fake||deep||hidden;
    sw.aim=Y.cleanSkillAim(pr.aim);sw.strokeAim=Y.cleanSkillAim(pr.strokeAim);
    if(!(trick||fake||hidden))sw.style=m.swingStyle(p,btn);
    return true;
  }
  function begin(a,sw){
    if(a!==p||m.cloneHitting)return;
    sw.cupStart=sw.btn;
    if(q.disguise&&move('变逆')&&sw.btn==='drop'){sw.style=m.swingStyle(p,'clear');play('变逆');}
    if(ready('netTrap')&&q.netCount>=2&&distance(q.net,p)<=.8){
      sw.cupEarly=.06;sw.t+=.025;once('netTrap');cue('netTrap','guard');
    }
    if(has('berserk')&&(q.prev==='attack'||q.prev==='drive')&&sw.btn==='smash'){m.spend(p,8);sw.cupHeavy=true;}
  }
  function hold(a,sw,e,reach){
    if(a!==p||!manual(a)||!ready('gSilk')||q.stand<.35||s.shot!=='drive'||s.speed<12||s.ctl)return false;
    once('gSilk');q.hold={...position(p),sw,e,reach,until:m.time+.18};sw.hit=true;
    s.ctl={k:'cupSilk',o:0,t:.18};p.vx=p.vz=0;m.pred=null;cue('gSilk','gold',' 挑深或放短');return true;
  }
  function release(btn){
    const h=q.hold;q.hold=null;
    if(!h||s.ctl?.k!=='cupSilk'||!s.live||m.phase!=='rally')return;
    s.ctl=null;p.swing=h.sw;h.sw.btn=btn;h.sw.hit=false;h.sw.cupSilk=btn;
    m.doHit(p,h.sw,h.e,h.reach);
  }
  function miss(a){
    if(a!==p||m.cloneHitting)return;
    q.spark=q.perfect=0;q.comboType=null;q.swap=false;q.consecutive=0;
  }
  function extra(){
    let n=0;
    if(q.anchor&&(s.x-p.x)*p.dir>0)n=.32;
    if(has('heavyGuard')&&zone(p)==='back'&&q.stand>=.35&&smash(s.shot))n=Math.max(n,.22);
    return n;
  }
  const extension=()=>ready('longArm')&&p.onGround&&p.stamina>=4&&manual(p) ? .18 : 0;
  function reach(a,value){
    if(a!==p||m.cloneHitting)return value;
    return value*(has('glass')&&zone(p)==='front'?.92:1)+extra()+extension();
  }
  function timing(a,e,range){
    if(a!==p||!manual(p))return 1;
    const precise=has('sweetSpot')&&e<=range*.24;
    const setup=ready('supportTap')&&(s.assistSetup===0||s.isServe&&(s.shot==='sserve'||s.y<1.6));
    if(setup&&once('supportTap'))cue('supportTap','guard',' · 接应');
    if(precise&&once('sweetSpot'))cue('sweetSpot','guard',' · 容错');
    return (has('tuning')?.88:1)*Math.max(precise?1.15:1,setup?1.18:1,q.timing?1.12:1);
  }
  function steady(a){return a===p&&manual(p)&&(q.returns>=2&&play('稳稳')||q.drive&&p.vx*p.dir<0&&p.swing?.btn==='smash'&&s.y<2&&play('攻稳'));}
  function quality(a,sw,v,ctx,e,range){
    if(a!==p||!manual(p))return v;
    if(extension()&&(sw.cupReach||e>=range-.18)&&once('longArm')){ctx.arm=true;m.spend(p,4);cue('longArm','guard');}
    if(q.recoverShot&&v<.4&&play('逆逆'))v=.4;
    if(bank.losses===2&&ready('gNerve')&&(!bank.mistake||Y.strokeSelection(m,p,sw.btn,s,input().move,v).type!==bank.mistake)&&
       (ctx.stretch||v<.4)){v=Math.max(.55,v);ctx.stretch=false;once('gNerve');cue('gNerve','guard');}
    if(q.perfect>=2&&ready('critFeather')&&sw.btn==='smash'&&!ctx.arm){once('critFeather');v=Math.max(v,.92);cue('critFeather','crit');}
    if(has('heavyGuard')&&zone(p)==='back'&&q.stand>=.35&&ctx.save)v=Math.min(1,v/.8);
    return v;
  }
  function path(shot,air=m.physEnv()){
    return space?Y.simulate3D({x:s.x,y:s.y,z:s.z,...shot,netHit:false,crossedNet:false},air,false):
      Y.simulate(s.x,s.y,shot.vx,shot.vy,6,false,false,air);
  }
  function legal(pred){
    return !pred.netHit&&pred.landX*p.dir>C.SHUTTLE_R&&pred.landX*p.dir<=half()&&(!space||Math.abs(pred.landZ)<=Y.COURT3D.halfWidth);
  }
  function aimed(type,depth,z,angle){
    const env=m.physEnv();
    if(space)return Y.solveShot3D(s,{x:p.dir*depth,z:clamp(z||0,-2.45,2.45)},type,1,env,angle);
    if(type==='clear')angle=Math.min(angle,Y.clearAngle(s.y,depth-p.dir*s.x,4.8,env));
    const [vx,vy]=m.launchFrom(s.x,s.y,p.dir,angle,depth,.07,env);
    return {vx,vy};
  }
  function shot(a,ball,v,ctx,sw){
    if(a!==p||!manual(p)||ctx.replaced||ctx.device||ctx.ownSide)return;

    const t=m.time,front=zone(p)==='front',back=zone(p)==='back',dir=p.dir,button=sw.btn;
    const impact=Math.abs(sw.t-C.SW_SWEET),air={dir},perfect=v>=.85;
    const place=(type,x,z,angle)=>{
      if(x<=.1||x>half())return false;
      const vel=aimed(type,x,z,angle);
      if(!legal(path(vel)))return false;
      Object.assign(ball,vel,{type,reason:null});return true;
    };
    const f=path(ball),ok=legal(f);
    if(ctx.arm)place('lift',half()-1,0,62);
    else if(sw.cupSilk)place(button==='clear'?'lift':'drop',button==='clear'?half()-.6:1.3,0,button==='clear'?57:20);
    else if(has('fragileEdge')&&button==='drop'&&v<.4)place('lift',4,0,64);
    else if(ready('gHook')&&button==='drop'&&s.y<.8&&(s.x-p.x)*dir<0&&place('drop',1.05,o.z>=0?-2:2,35)){
      once('gHook');sw.dur+=.12;cue('gHook','gold');
    }else if(ready('gMirror')&&q.mirror&&button==='drop'&&place('drop',dir*q.mirror.x,q.mirror.z,18)){
      once('gMirror');if(powers?.relics)ctx.cupFake=true;cue('gMirror','gold');
    }else if(q.mark&&distance(q.mark,p)<=.9&&['clear','drop'].includes(button)){
      place(button==='clear'?'flatclear':'drop',button==='clear'?half()-.35:.95,space?-(o.z||0):0,button==='clear'?23:16);
    }else if(q.kill>=t&&front&&s.y>C.NET_H+C.SHUTTLE_R&&p.onGround&&button==='smash'){
      if(place('kill',3,0,-10))cue('switchGrip','crit',' · 扑网');
    }else if(bank.losses&&has('chase')&&!q.hits&&p.vx*dir<-.3&&button==='clear'){
      if(place('flatclear',half()-.65,f.landZ,19))cue('chase','leaf',' · 平高');
    }else if(ready('rescue')&&s.y<.6&&button==='clear'&&ok){
      for(const angle of [64,68,72,76]){
        const vel=aimed('lift',Math.abs(f.landX),f.landZ,angle),next=path(vel);
        if(legal(next)&&next.t>=f.t+.3){Object.assign(ball,vel,{type:'lift'});once('rescue');cue('rescue','guard',' · 高挑');break;}
      }
    }else if(ok&&sw.cupDepth!=null)place('clear',sw.cupDepth>0?3.9:half()-.55,f.landZ,42);
    else if(ok&&short(ball.type)){
      const axis=space?input().strafe:input().move;
      if(has('fragileEdge')&&perfect){if(place('drop',.54,f.landZ,21))cue('fragileEdge','leaf',' · 贴网');}
      else if(has('cut')&&Math.abs(axis)>.15&&place(ball.type,clamp(Math.abs(f.landX)-(space?0:Math.sign(axis)*.6),.5,half()-.2),
        (f.landZ||0)+Math.sign(axis)*.7,16))cue('cut','leaf',' · 变线');
    }else if(ok&&has('pressLine')&&perfect&&ball.type==='clear'&&Math.abs(f.landX)>=half()-1)
      {if(place('clear',half()-.3,f.landZ,45))cue('pressLine','leaf',' · 压线');}
    else if(ok&&(has('glass')&&back&&smash(ball.type)||has('stepChase')&&long(ball.type)&&o.vx*o.dir>.5)){
      const angle=Math.atan2(ball.vy,Math.hypot(ball.vx,ball.vz||0))*180/Math.PI;
      for(let i=smash(ball.type)?4:5;i>0;i--){
        const vel=aimed(ball.type,Math.abs(f.landX),f.landZ,angle-i);
        if(legal(path(vel))&&Math.atan2(vel.vy,Math.hypot(vel.vx,vel.vz||0))*180/Math.PI<angle){Object.assign(ball,vel);cue(smash(ball.type)?'glass':'stepChase','crit',' · 压低');break;}
      }
    }
    const type=ball.type,attack=smash(type),dest=path(ball),lane=Math.round(Math.abs(dest.landX)/1.6)+'/'+Math.round((dest.landZ||0)/1.3);
    if(short(type)&&front&&s.vy<0&&ready('leaf')){air.leaf=true;once('leaf');cue('leaf','leaf',' · 急坠');}
    if(q.drum&&attack){ctx.cupFreeSmash=true;q.drum=false;cue('gDrum','gold');}
    if(sw.cupFake&&short(type)&&move('攻变'))q.fakeRush=true;
    if(short(type)&&q.phantom&&ready('gPhantom')){ctx.cupFake=true;once('gPhantom');cue('gPhantom','gold',' · 假球');}
    if(q.prev==='long'&&short(type)&&has('gPhantom'))q.phantom=true;
    if(type==='drive'&&q.driveUntil>=t&&(q.glides||0)<2){
      air.glide=true;cue('overdriveHit','crit',' · 减阻');q.glides=(q.glides||0)+1;q.driveUntil=0;
    }
    // Mutually exclusive speed envelopes. Keep the actual landing in court and use the same clock for prediction.
    let boost=powers?.shot(type,perfect,air,ctx)||1;
    if(has('tuning')&&impact<=.035){boost=Math.max(boost,1.14);cue('tuning','crit',' +14%');}
    if(type==='drive'){
      if(has('counter')&&smash(s.shot)){boost=Math.max(boost,1+Math.min(.18,(ctx.incomingSpeed||0)/110));cue('counter','crit',' · 反抽');}
      if(q.chain&&play('攻攻')){q.chain=false;boost=Math.max(boost,1.10);}
      if(q.alternations>=2&&ready('gChrono')&&Math.abs(s.x)>1.3){air.pace=.8;air.until=0;once('gChrono');cue('gChrono','gold',' · 变速');}
      else if(has('silk')){air.pace=.9;air.until=dest.landX;}
      else if(has('powerCore')&&zone(p)==='mid'&&p.onGround&&boost<1.12){air.pace=1.12;air.until=s.x+dir*2;cue('powerCore','crit',' +12%');}
    }
    if(short(type)&&has('silk')&&s.shot==='drive'){air.pace=.78;air.until=(s.x+dest.landX)/2;}
    if(attack){
      if(q.power){boost=Math.max(boost,1.08);q.power=false;}
      if(sw.cupHeavy){boost=Math.max(boost,1.2);cue('berserk','crit',' +20%');}
      if(ready('gambler')&&!p.onGround&&once('gambler')&&p.energy>=8){
        p.energy-=8;q.wager=m.hitCount+1;boost=Math.max(boost,1.15);cue('gambler','crit',' 押8能');
      }
      if(!p.onGround&&s.y>=2.6&&q.lane===lane&&ready('gTitan')){
        boost=Math.max(boost,1.22);once('gTitan');cue('gTitan','gold');
      }
      q.lane=lane;
      if(q.wave&&ready('shockWave')){q.wave=false;ctx.wave=true;once('shockWave');}
    }
    if((attack||type==='drive')&&q.hunt>=t&&ready('apexHunter')){
      boost=Math.max(boost,1.1);once('apexHunter');cue('apexHunter','crit',q.huntDir);
    }
    if(q.follow){
      if(Math.abs(q.follow.x-dest.landX)<1.2&&Math.abs(q.follow.z-(dest.landZ||0))<1){boost=Math.max(boost,1.12);cue('follow:'+q.follow.id,'crit',' · 追击');}
      once('follow:'+q.follow.id);q.follow=null;
    }
    if(boost>1&&(!air.pace||air.pace>1&&air.pace<boost)){air.pace=boost;air.until=dest.landX;}
    if(air.glide&&legal(dest)&&!legal(path(ball,{...m.physEnv(),cupAir:air})))air.glide=false;
    if(air.pace||air.glide||air.leaf)ctx.cupAir=air;
    q.timing=q.swap=q.lateDrop=q.switchCast=q.drive=q.disguise=q.purge=q.ferry=q.retreat=false;
    if(button!=='drop')q.mirror=null;
    q.kill=null;q.chain=false;
  }
  function launched(a,ctx){
    if(a!==p)return;
    if(ctx.wave)q.waveVer=s.ver;
    if(ctx.cupFake){
      const v=aimed('clear',half()-.45,0,42);
      m.addEnt('fake',0,s.x,s.y,4,{...v,z:s.z||0,space3D:space,lx:p.dir*(half()-.45),kind:'clear',mirage:true,cupFake:true});
    }
  }
  function flight(prev){
    if(m.cupRules.paused&&!m.cupRules.getPaused())m.cupRules.paused=false;
    if(!s.live||s.netHit||s.ctl)return;
    if(s.crossedNet&&q.crossed!==s.ver){
      q.crossed=s.ver;q.crossAt=m.time;
      if(s.lastHitter===0&&q.lastHit===m.hitCount){
        const u=clamp(-prev.x/(s.x-prev.x||1),0,1),h=prev.y+(s.y-prev.y)*u-(m.physEnv()?.netH||C.NET_H);
        if(ready('netCharge')&&short(s.shot)&&h>=0&&h<=.25){once('netCharge');bonus('netCharge',6);}
        if(q.waveVer===s.ver){
          const target={x:m.pred?.landX,z:m.pred?.landZ||0};
          const obj=m.ents.find(e=>e.o===1&&['geoNode','board','mini','moon','paperCart','paperPuppet','geoPlane','appoint','clone'].includes(e.k)&&distance(target,e)<=1);
          if(obj){obj.cupPaused=m.time+.45;m.cupRules.paused=true;cue('shockWave','guard');}
          else q.openSide={text:space?(o.z>0?'左侧空当':'右侧空当'):zone(o)==='front'?'后场空当':'网前空当',until:m.time+1};
        }
      }
    }
    for(const b of m.ents)if(b.cupPass&&b.age>=b.warm&&b.o===0&&s.lastHitter===0&&b.ver!==s.ver&&distance(b,s)<.78&&Math.abs(b.y-s.y)<.78){
      b.ver=s.ver;
      if(!(s.cupAir?.pace>1)){s.cupAir={ver:s.ver,dir:p.dir,pace:1.12,until:p.dir*half()};m.rePred();cue('craft:fanshe','guard');}
    }
  }
  return {opening,press,begin,miss,hold,release,reach,extension,timing,steady,quality,shot,launched,flight,
    getPaused:()=>m.ents.some(e=>e.cupPaused>m.time),
    intercept(prev,r){
      const saved=m.ents.filter(e=>e.cupPaused>m.time).map(e=>[e,e.k]);
      for(const [e] of saved)e.k='pausedCupDevice';
      try{return m.skShuttle(prev,r);}finally{for(const [e,k] of saved)e.k=k;}
    },
    line:has('cleanArc'),
    preview(){
      if(!p.swing||p.swing.hit||q.stand<.35||!has('poise')||!manual(p))return null;
      const {type}=Y.strokeSelection(m,p,p.swing.btn,s,input().move,1);
      const target=space?m.shotTarget(p,type,false,p.swing.strokeAim):null;
      const depth=short(type)?1.3:long(type)?half()-.7:3.9;
      return {landX:p.dir*(target?.x??depth),landZ:target?.z||0};
    }};
};
