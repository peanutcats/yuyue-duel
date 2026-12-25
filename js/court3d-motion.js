/* Continuous badminton rig. All joints share the player's local court frame. */
(function(G){
  'use strict';
  const Y=G.YY,{clamp,lerp}=Y,TAU=Math.PI*2;
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const mul=(v,k)=>v.map(x=>x*k);
  const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
  const norm=v=>mul(v,1/(Math.hypot(...v)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function ik(a,b,l1,l2,bend){
    const delta=sub(b,a),d=Math.max(.001,Math.hypot(...delta)),u=norm(delta);
    const stretch=Math.max(1,d/(l1+l2-.001));l1*=stretch;l2*=stretch;
    const x=clamp((d*d+l1*l1-l2*l2)/(2*d),0,l1),h=Math.sqrt(Math.max(0,l1*l1-x*x));
    let v=sub(bend,mul(u,dot(bend,u)));
    if(Math.hypot(...v)<.001)v=cross(u,[0,1,0]);
    return add(add(a,mul(u,x)),mul(norm(v),h));
  }
  // Resolve against the blended end points, preserving the sampled bend
  // plane. Interpolating knees and elbows as positions shortens the bones.
  Y.refitCourtLimbs=pose=>{
    if(pose.diveWeight>0)return;
    const joint=(a,j,b,l1,l2)=>{
      const bend=sub(pose[j],pose[a]);
      if(Math.hypot(...cross(bend,sub(pose[b],pose[a])))>.0001)
        pose[j]=ik(pose[a],pose[b],l1,l2,bend);
    };
    const stretch=pose.armStretch||1;
    joint('S1','E','W',.31*stretch,.29*stretch);
    joint('S2','E2','W2',.29,.28);
    for(const leg of [1,2])joint('H'+leg,'K'+leg,'F'+leg,.46,.46);
  };
  // C1 Hermite paths retain velocity at impact and soften every transition.
  function path(keys,t,impact=-1,velocity=null){
    const tangent=i=>{
      if(i===impact&&velocity)return velocity;
      if(i===0||i===keys.length-1)return[0,0,0];
      const prev=keys[i-1],next=keys[i+1];
      return mul(sub(next[1],prev[1]),.72/(next[0]-prev[0]));
    };
    if(t<=keys[0][0])return keys[0][1].slice();
    for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
      const a=keys[i-1],b=keys[i],dt=b[0]-a[0],u=clamp((t-a[0])/dt,0,1),v=u*u,w=v*u,va=tangent(i-1),vb=tangent(i);
      return a[1].map((x,j)=>(2*w-3*v+1)*x+(w-2*v+u)*dt*va[j]+(-2*w+3*v)*b[1][j]+(w-v)*dt*vb[j]);
    }
    return keys.at(-1)[1].slice();
  }
  // Long support phase, short raised recovery. The lateral stride stays inside
  // two distinct foot lanes, including when the opponent faces the camera.
  function gait(phase,support){
    const u=((phase/TAU)%1+1)%1;
    // In support the shoe moves backward exactly one metre per metre travelled
    // by the root. Recovery matches that velocity at both ends of the arc.
    if(u<support)return{travel:support*.5-u,lift:0,roll:smooth((u/support-.52)/.48)};
    const v=(u-support)/(1-support);
    return{travel:-support*.5+smooth(v)-(1-support)*v,lift:Math.sin(Math.PI*v)**2,roll:1-smooth(v/.38)};
  }
  // Anatomically grounded elbow pole: hangs naturally downward, slightly back
  // and gently outward, lifting smoothly only on overhead or cross-body swings.
  function elbowPole(shoulder,wrist,forward,across,side=1){
    const rel=sub(wrist,shoulder),upLift=clamp((rel[1]-.05)/.35,0,1);
    const crossIn=clamp(-dot(rel,across)*side/.32,0,1);
    const raw=add(
      add(mul(forward,lerp(-.28,.45,crossIn)-.08*upLift),mul(across,side*lerp(.34,.18,crossIn)+side*.26*upLift)),
      [0,lerp(-.90,-.22,upLift),0]
    );
    // Parallel-transport the resting elbow plane onto the shoulder–wrist
    // direction. Projecting gravity directly flips the elbow as the hand
    // crosses underneath the shoulder during a lift or the end of a drop.
    const ray=norm(rel),rest=norm(add(forward,mul(across,.30*side)));
    const pole=sub(raw,mul(rest,dot(raw,rest)));
    return norm(sub(pole,mul(add(rest,ray),dot(pole,ray)/Math.max(.001,1+dot(rest,ray)))));
  }
  function swingBasis(ray,forward,across){
    const ref=norm(add(mul(forward,.55),[0,-.83,0]));
    let b=sub(ref,mul(ray,dot(ref,ray)));
    if(Math.hypot(...b)<.05)b=sub(across,mul(ray,dot(across,ray)));
    return norm(b);
  }
  function grip(shoulder,head,lag,twist,forward,across,naturalReady=false,shaft=null,extension=0){
    const delta=sub(head,shoulder),d=Math.max(.001,Math.hypot(...delta)),ray=norm(delta);
    // At the edge of the return window, extend the visible shaft before
    // adding a small amount of shoulder reach. Cap arm stretch on long saves.
    const stretch=clamp(d/1.063,1,1.12),arm=.595*stretch,length=Math.max(.42,d-arm+.003);
    let axis,wrist;
    if(naturalReady&&stretch<=1.01){
      // Ready stance: racket shaft rises comfortably from a relaxed forward-right
      // wrist instead of folding the forearm sideways across the shoulder.
      const wanted=norm(add(add(mul(forward,.36),mul(across,-.05)),[0,.95,0]));
      const candidate=sub(head,mul(wanted,length));
      const toW=sub(candidate,shoulder),dist=Math.hypot(...toW);
      const clamped=clamp(dist,.30,.54);
      wrist=dist>.001?add(shoulder,mul(toW,clamped/dist)):add(shoulder,add(mul(forward,.34),add(mul(across,.14),[0,-.10,0])));
      axis=norm(sub(head,wrist));
    }else{
      const cone=Math.acos(clamp((d*d+length*length-arm*arm)/(2*d*length),-1,1));
      const minWrist=(.27+.275*extension)*stretch;
      const minimum=Math.acos(clamp((d*d+length*length-minWrist*minWrist)/(2*d*length),-1,1));
      const basis=swingBasis(ray,forward,across);
      if(shaft){
        const wanted=norm(shaft),cos=clamp(dot(wanted,ray),-1,1);
        const bend=clamp(Math.acos(cos),minimum,cone),plane=sub(wanted,mul(ray,cos));
        const normal=Math.hypot(...plane)>.001?norm(plane):basis;
        axis=add(mul(ray,Math.cos(bend)),mul(normal,Math.sin(bend)));
      }else{
        const room=Math.max(.00001,cone-minimum);
        const angle=minimum+room*Math.tanh(Math.max(0,lag-minimum)/room);
        const tangent=add(mul(basis,Math.cos(twist)),mul(cross(ray,basis),Math.sin(twist)));
        axis=add(mul(ray,Math.cos(angle)),mul(tangent,Math.sin(angle)));
      }
      wrist=sub(head,mul(axis,length));
      // Keep the wrist from collapsing through the shoulder/neck on tight swings.
      const toW=sub(wrist,shoulder),wd=Math.hypot(...toW);
      if(wd<.25*stretch){
        const push=norm(add(add(mul(forward,.55),mul(across,.55)),[0,-.35,0]));
        wrist=add(shoulder,mul(wd>.01?norm(add(toW,mul(push,.25))):push,.25*stretch));
        axis=norm(sub(head,wrist));
      }
    }
    const pole=elbowPole(shoulder,wrist,forward,across,1);
    return{axis,wrist,elbow:ik(shoulder,wrist,.31*stretch,.29*stretch,pole),stretch};
  }
  const diveLanes={H1:.135,H2:-.135,S1:.20,S2:-.20,N:0,hd:0,K1:.16,K2:-.16,F1:.20,F2:-.20,E:.24,W:.22,headR:.22,E2:-.28,W2:-.23};
  Y.courtPose3D=function(p,m,time,opt={}){
    const art=opt.art||{shoulder:1,waist:1,lean:0},action=opt.action,s=m.shuttle,sw=p.swing;
    const identity=Y.CharacterArt?.motionFor(p,opt.look)||{coil:1,stance:1,lean:0,follow:1,wrist:0};
    const st=sw?.t||0,dur=sw?.dur||.3,hit=sw?.contact,contactT=hit?.t??sw?.strike3D?.t??Math.min(Y.C.SW_SWEET,dur*.5);
    const shot=Y.motionFrame(p,identity,contactT),style=shot?.style||'clear',clip=Y.MOTION_CLIPS[style];
    const under=clip.family==='under',low=under||clip.family==='short',drive=clip.family==='side',power=clip.power;
    const live=s.live&&!s.ctl&&s.lastHitter!==p.idx&&!s.hide&&!(s.veil>0)&&!m.pred?.hidden&&
      !Y.clubHintHidden?.(m,p.idx)&&!m.ents?.some(e=>e.k==='fake'||e.k==='dirty');
    const motion=p.motion, phase=p.runPhase||0;
    const alongV=motion?.lateral!=null && Number.isFinite(motion.speed) ? motion.speed : (p.vx||0)*p.dir;
    const sideV=motion?.lateral ?? (p.vz||0)*p.dir;
    const speed=Math.hypot(alongV,sideV),run=smooth(speed/4.8),moving=smooth(speed/.85);
    const alongUnit=speed?alongV/speed:0, sideUnit=speed?sideV/speed:0;
    const air=p.onGround?0:smooth((motion?.air??.18)/.12)*smooth(p.y/.24);
    const weight=shot?.weight||0,act=Y.CharacterArt?.acting(opt.look),rest=1-(shot?.weight||0),glide=(p.cnt?.ribbon?.dash?Math.sin(Math.PI*(1-p.cnt.ribbon.dash.t/.3)):0)||p.cnt?.nv?.movePose?.w||(p.cnt?.club?.dash?Math.sin(Math.PI*clamp(1-p.cnt.club.dash.t/.27,0,1)):0),turn=p.cnt?.nv?.turnPose||0;
    const plan=sw?.strike3D;
    const step=plan?.step;
    const planted=step?smooth((st-step.start)/Math.max(.02,plan.t-step.start))*(1-smooth((st-plan.t)/Math.max(.09,dur-plan.t))):0;
    const stepLoad=planted*(step?.length||0);
    const lowReach=stepLoad*clamp((1.32-(plan?.y??1.32))/.95,0,1);
    const queue=p.shotQueue3D;
    const preparation=sw?(plan?.prep||0)*(1-smooth(st/Math.min(.065,contactT))):
      queue&&Number.isFinite(queue.until)?Y.courtPrepWeight(queue.until-m.time):0;
    const smashLoad=(queue?.btn==='smash'||sw?.btn==='smash')?preparation:0;
    const highLoad=smashLoad*smooth(((plan?.y??s.y-p.y)-1.65)/.55);
    const lateral=hit ? ((hit.z??p.z)-p.z)*p.dir : plan?.z ?? (live?((s.z??p.z)-p.z)*p.dir:0);
    const backhand=1-smooth((lateral+.36)/.44),hand=backhand>.5?-1:1;
    const spinAngle=!p.onGround?(p.cnt?.nv?.turnAngle||0):0;
    const root=[p.x,p.y,p.z],toWorld=(x,y,z,yaw=spinAngle)=>[
      p.x+p.dir*(x*Math.cos(yaw)-z*Math.sin(yaw)),p.y+y,p.z+p.dir*(x*Math.sin(yaw)+z*Math.cos(yaw))
    ];
    const rotate=v=>[p.dir*(v[0]*Math.cos(spinAngle)-v[2]*Math.sin(spinAngle)),v[1],p.dir*(v[0]*Math.sin(spinAngle)+v[2]*Math.cos(spinAngle))];
    const incomingYaw=sw?Math.atan2(lateral,Math.max(1.8,((hit?.x??s.x)-p.x)*p.dir))*.2*weight:0;
    // Read the visible incoming lane with the shoulders before the feet
    // commit. Fade it out through the stroke to keep the impact pose stable.
    const read=live&&!action&&p.onGround&&!s.netHit?
      smooth((6-Math.abs(s.x-p.x))/4)*(1-.72*run)*(1-preparation)*rest:0;
    const track=read*clamp(lateral/1.7,-1,1);
    const defend=read*clamp((2.1-s.y)/1.4,0,1);
    const age=hit?st-contactT:-1;
    const compression=age>0?Math.sin(Math.PI*clamp(age/.115,0,1))**2*(hit.force??.5):0;
    const travelWeight=moving*(1-air)*(1-glide)*(1-.78*weight);
    const lateralDrive=sideUnit*run, forwardDrive=alongUnit*run;
    const hipTurn=.53*lateralDrive*travelWeight, counter=Math.sin(phase+.26)*.094*run*travelWeight;
    const mechanical=Y.CharacterArt?.mechanical(m,p),spin=mechanical?.spin,turnBeat=spin?Math.cos(spin.angle):0;
    // Positive local yaw draws the racket shoulder behind the hip. The pelvis
    // unwinds first, then the chest carries the elbow past the body.
    const strokeTurn=lerp(-1,.75,backhand);
    const recoil=Math.sin(Math.PI*clamp((p.cnt?.nv?.fossilRecoil||0)/.24,0,1));
    const torsoYaw=clamp(.19*track+.35*recoil*strokeTurn+(.30*preparation+.43*highLoad)*hand+.55*hipTurn-counter+incomingYaw+turn*.55+(!sw&&action?action.yaw*action.e:0)+((shot?.chestYaw||0)*.80+.09*compression)*strokeTurn+turnBeat*.55,-1.08,1.08);
    const pelvisYaw=.16*recoil*strokeTurn+hipTurn+counter+clamp(.26*highLoad*hand+turn*.2+(shot?.hipYaw||0)*.54*strokeTurn+turnBeat*.19,-.43,.43);
    const forward=rotate([Math.cos(torsoYaw),0,Math.sin(torsoYaw)]),across=rotate([-Math.sin(torsoYaw),0,Math.cos(torsoYaw)]);
    const stanceForward=rotate([Math.cos(pelvisYaw),0,Math.sin(pelvisYaw)]),stanceAcross=rotate([-Math.sin(pelvisYaw),0,Math.cos(pelvisYaw)]);
    const reach=shot&&p.onGround?shot.lunge:0;
    const personal=identity.idle?.posture,personalWeight=p.onGround?(1-run)*(1-weight)*(1-glide):0;
    const land=clamp((motion?.land||0)/.2,0,1),split=p.onGround?Math.sin(Math.PI*clamp((motion?.split||0)/.18,0,1))*(1-weight):0;
    const overhead=shot?.overhead||0;
    const extension=overhead?weight*smooth((shot.t-.035)/.071)*(1-smooth((shot.t-.117)/.095)):0;
    const struck=p.scissorAt3D!=null?smooth((m.time-p.scissorAt3D)/.09):0;
    const switchLeg=style==='smash'?Math.max(struck,(shot?.scissor||0)*weight):struck;
    const landingStance=p.onGround?smooth(land):smooth((.40-p.y)/.40)*smooth(-p.vy/2);
    const fatigue=clamp((40-(p.stamina??100))/40,0,1);
    const breath=Math.sin(time*(3+fatigue*3)+p.idx)*(.008+fatigue*.013)*(1-run);
    const loadX=clamp(motion?.accel||0,-1,1), loadZ=clamp((motion?.bank||0)*p.dir,-1,1);
    const riding=p.onGround&&(p.cnt?.circus?.riding||0)>0;
    const rBall=Y.circusRules?.globe?.ballRadius||.34;
    const rph=p.cnt?.circus?.ridePhase||0;
    const rAlong=(p.vx||0)*p.dir,rSide=(p.vz||0)*p.dir,rSpd=Math.hypot(rAlong,rSide);
    const rMv=riding?smooth((rSpd-.06)/1.25):0;
    const lean=riding
      ? .04+clamp(rAlong/6,-.14,.14)*rMv+loadX*.08+Math.sin(time*4.4+p.idx)*.032*(1-rMv)+(shot?.lean||0)*.55
      : (act?.hip||0)*rest*.35+glide*.18+reach*.14-.07*highLoad+(shot?.lean||0)*.6+(art.lean||0)*rest+
        (forwardDrive*.10+loadX*.06)*(1-air)*rest;
    const castLean=.062*rest*(1-air)*(1-glide)+(!sw&&action?action.lean*action.e:0)+(mechanical?.punch||0)*.14+identity.lean;
    const supportShift=riding?Math.sin(rph)*.022*rMv+Math.sin(time*4.4+p.idx)*.016*(1-rMv):Math.sin(phase+.35)*(.018+.021*run)*travelWeight;
    const bob=riding?-Math.sin(2*rph)*.016*rMv:-Math.sin(2*phase)*(.009+.017*run)*travelWeight;
    const braking=Math.max(0,-alongUnit*loadX-sideUnit*loadZ)*travelWeight;
    const hipX=riding?(shot?.hipX||0)*.45+loadX*.03:(shot?.hipX||0)*.7+reach*.07+(personal?personal[2]*personalWeight:0)+forwardDrive*.035*travelWeight;
    const cushion=Math.sin(Math.PI*(1-land)**.73)*land**.3;
    const hipY=riding
      ? .775-.038*rMv+bob-(shot?.load||0)*.42+breath-.03*fatigue-(!sw&&action?action.crouch*.5:0)
      : .805-.065*recoil-.17*stepLoad-.22*lowReach-(.055*preparation+.060*smashLoad+.036*compression)*(1-air)-(!sw&&action?action.crouch:0)-glide*.12-.068*split-.115*reach-(.095+.075*struck)*cushion-.035*run-(shot?.load||0)*.55+breath-.04*fatigue+(personal?personal[3]*personalWeight*.8:0)+bob-.073*braking-.072*defend;
    const leanSide=clamp(lateral,-.85,.85)*reach+(step?.dz||0)*p.dir*planted*.7;
    const H=toWorld(hipX,hipY,supportShift+leanSide*.14),H1=add(H,mul(stanceAcross,.135*art.waist)),H2=add(H,mul(stanceAcross,-.135*art.waist));
    H1[1]+=.27*supportShift;H2[1]-=.27*supportShift;
    const bank=.054*track+(loadZ*.095+lateralDrive*.085)*(1-air)*rest+
      hand*(.115*extension-.055*(overhead*weight*(1-(shot?.scissor||0)) + smashLoad));
    const stepTilt=stepLoad*(.48+.52*lowReach),tip=Math.sin(stepTilt),up=Math.cos(stepTilt);
    const tipX=step?tip*step.dx*p.dir/step.length:0,tipZ=step?tip*step.dz*p.dir/step.length:0;
    const chest=toWorld(hipX+.025+lean+castLean+.47*tipX,hipY+.47*up,bank+supportShift*.78+leanSide*.25+.47*tipZ);
    const S1=add(chest,mul(across,.215*art.shoulder)),S2=add(chest,mul(across,-.215*art.shoulder));
    S1[1]-=.28*supportShift+.13*bank;S2[1]+=.28*supportShift+.13*bank;
    S1[1]+=.115*extension+.04*smashLoad;S2[1]-=.065*extension;
    // The hips rotate over a planted shoe without swivelling it on the floor.
    const footYaw=pelvisYaw-counter, footCos=Math.cos(footYaw),footSin=Math.sin(footYaw);
    const along=alongUnit*footCos+sideUnit*footSin, sideways=sideUnit*footCos-alongUnit*footSin;
    const support=lerp(.59,.41-.045*Math.abs(sideUnit),run);
    const stride=Y.courtStrideLength(speed,alongUnit,sideUnit)*(1-reach*.75)*(1-weight*.40)*(1-glide);
    const feet=[],rolls=[];
    if(riding){
      // 3D 全向真实踩球：球顶随速度 (rAlong, rSide) 同向滚动，支撑脚沿球顶半球面顺行被带走，摆动脚反向倒踩回落。
      const ux=rSpd>.06?rAlong/rSpd:1,uz=rSpd>.06?rSide/rSpd:0;
      const vx=ux*footCos+uz*footSin,vz=uz*footCos-ux*footSin;
      const thetaMax=lerp(.22,.50,smooth((rSpd-.08)/4.5)),arcMax=rBall*Math.sin(thetaMax),sup=.56;
      const micro=Math.sin(time*4.4+p.idx)*.024;
      for(const side of[1,-1]){
        const u=(((rph+(side<0?Math.PI:0))/TAU)%1+1)%1;
        let alongPos,liftRoll,rollRoll;
        if(u<sup){
          const s=u/sup;
          alongPos=lerp(-arcMax,arcMax,s);
          liftRoll=0;
          rollRoll=clamp(alongPos/rBall*1.1,-.45,.55);
        }else{
          const w=(u-sup)/(1-sup);
          alongPos=lerp(arcMax,-arcMax,smooth(w));
          liftRoll=Math.sin(Math.PI*w)**1.45*lerp(.055,.135,rMv);
          rollRoll=clamp(alongPos/rBall*.7,-.4,.4);
        }
        const stance=0.105;
        let fx=lerp(side*.035+micro,vx*alongPos-vz*side*stance,rMv);
        let fz=lerp(side*.115,vz*alongPos+vx*side*stance,rMv);
        const rad=Math.hypot(fx,fz),lim=rBall*.68;
        if(rad>lim){fx*=lim/rad;fz*=lim/rad;}
        const liftIdle=Math.max(0,side*Math.sin(time*4.4+p.idx))*.016;
        const fy=Math.sqrt(Math.max(.005,rBall*rBall-fx*fx-fz*fz))-rBall+lerp(liftIdle,liftRoll,rMv);
        feet.push([fx,fy,fz]);rolls.push(lerp(fx/rBall*.8,rollRoll,rMv));
      }
    }else{
      for(const side of[1,-1]){
        const gaitStep=gait(phase+(side<0?Math.PI:0),support);
        const width=.034*preparation+Math.max(.221*identity.stance,.155+Math.min(.24,stride*.25)*Math.abs(sideways))+.075*split+.047*defend;
        let x=.025+side*.084+(act?(side>0?act.front-.23:act.back+.21)*.6*rest:0)+along*gaitStep.travel*stride+(side>0?.45:-.15)*reach;
        let z=side*width+sideways*gaitStep.travel*stride+leanSide*(side>0?.32:.08);
        let y=gaitStep.lift*lerp(.050,.175-.065*Math.abs(sideways),run)*moving*(1-weight*.7)*(1-glide);
        if(personal){x+=(side>0?personal[0]-.23:personal[1]+.21)*personalWeight*.8;if(side<0)y+=personal[5]*personalWeight*.65;}
        x+=side*glide*.3;
        if(!sw&&p.onGround&&action?.step&&action.id!=='yuyue'){
          const planted=1-moving;
          x+=action.step*(side===1?.55:-.25)*planted;
          if(side<0)y+=(action.heel||0)*.44*planted;
        }
        if(step){
          const leadFoot=Math.abs(step.dz)>.2 ? Math.sign(step.dz*p.dir) : 1;
          const strideShare=side===leadFoot?.46:-.46;
          x+=strideShare*step.dx*p.dir*planted;z+=strideShare*step.dz*p.dir*planted;
          y+=(side===leadFoot?.095*Math.sin(Math.PI*planted):.11*lowReach);
        }
        if(p.onGround){
          if(shot?.overhead){x+=side*.07*weight;y+=side<0?.065*weight*shot.scissor:0;}
        }else{
          const scissor=Math.max(switchLeg,overhead*(shot?.scissor||0)*weight);
          x=lerp(x,side>0?lerp(-.20,.28,scissor):lerp(.21,-.23,scissor),air);
          y=lerp(y,side>0?.10+.14*(1-scissor):.08+.15*scissor,air);
          z=lerp(z,side*(width+.02),air);
        }
        // Carry the exchanged feet through descent. The racket-side foot steps
        // through while the opposite foot takes the first landing load.
        x+=side*.21*struck*landingStance*(1-run);
        y+=side>0?.085*struck*landingStance*(1-run):0;
        if(!sw&&action?.id==='tafeng'){
          const lift=action.e*action.release*(1-action.recover);
          x+=side*.18*lift;y+=(side>0?.22:.04)*lift;
        }
        feet.push([x,y,z]);rolls.push(gaitStep.roll*moving*(1-air)*(1-weight*.7));
      }
      // Make room with the recovering leg; moving the supporting shoe sideways
      // here would make a correctly timed shuffle slide across the court.
      const lane=(feet[0][2]-feet[1][2])*Math.cos(counter)-(feet[0][0]-feet[1][0])*Math.sin(counter);
      const gap=Math.max(0,.30-lane)/Math.cos(counter);
      const share=smooth(.5-2.6*Math.cos(phase-support*Math.PI));
      feet[0][2]+=gap*share;feet[1][2]-=gap*(1-share);
    }
    const [F1,F2]=feet.map(([x,y,z])=>toWorld(x,y,z,footYaw+spinAngle));
    // Mirror the pelvis and feet together. Separate knee poles keep knees over
    // the corresponding foot instead of swapping the opponent's two legs.
    let N=toWorld(hipX+.025+lean*.86+castLean+.58*tipX,hipY+.58*up,bank+supportShift*.65+leanSide*.24+.58*tipZ);
    let hd=toWorld(hipX+.025+lean*.75+castLean+.65*tipX,hipY+.58*up+.19-bob*.32,bank*.83+supportShift*.5+leanSide*.25+.65*tipZ);
    const K1=ik(H1,F1,.46,.46,add(stanceForward,mul(stanceAcross,.1))),K2=ik(H2,F2,.46,.46,add(stanceForward,mul(stanceAcross,-.1)));
    const ownReady=identity.idle?.racket||[.46,1.56,.36];
    const readyX=Math.max(.44,ownReady[0]+.07),readyY=clamp(ownReady[1],1.44,1.72),readyZ=clamp(ownReady[2],.30,.46);
    const pump=Math.cos(phase-.34)*run*(1-air);
    const breathe=Math.sin(time*(identity.idle?.tempo||3)+p.idx-.36)*.012*(1-run);
    const guard=toWorld(readyX+(act?.hip||0)*.45-.097*pump+.11*defend,readyY+breathe+(act?Math.sin(act.arm[0]*Math.PI/180)*.04:0)+bob*.6+Math.sin(phase)*run*.03-.27*defend+.10*read,readyZ-.045+(act?.tilt||0)*.25+bank*.55+supportShift*.65+.19*track);
    const serving=sw?.serve||opt.serveReady&&!sw&&!action;
    const set=serving?1-smooth((st-.13)/Math.max(.01,dur-.13)):0;
    const ready=set?mix(guard,toWorld(.42,.77,.23),set):guard;
    const fore=(a,b)=>mix(a,b,backhand);
    const lowBack=under?.72:style==='kill'?1.38:1.06;
    const lowFinish=under?1.52:style==='kill'?.86:1.12+clip.follow*.004;
    let backs=toWorld(...fore(low?[.04,lowBack,.48]:drive?[-.06,1.46,.58]:[-.14,1.74+power*.08,.54],low?[.22,lowBack+.08,-.42]:drive?[.12,1.44,-.48]:[.16,1.64+power*.08,-.44]));
    // In an overhead wind-up the grip leads and the head drops behind it.
    // Construct the pocket from the turning shoulder so the elbow can stay bent.
    const overSwing=sw&&!sw.serve&&clip.family==='over';
    if(overSwing){
      const cockedWrist=add(S1,add(mul(forward,.10+.15*backhand),add(mul(across,.16-.32*backhand),[0,.41,0])));
      backs=add(cockedWrist,add(mul(forward,-.33+.23*backhand),add(mul(across,.15-.52*backhand),[0,-.20,0])));
    }
    const prep=mix(ready,backs,.3);if(!low&&!drive)prep[1]+=.12;
    let finish=toWorld(...fore(low?[.70,lowFinish,.06]:drive?[.68,1.18,-.32]:[.56,.90+(1-power)*.34,-.38],low?[.66,lowFinish,.16]:drive?[.67,1.12,.38]:[.58,1.06,.48]));
    // Follow-through changes by character and contact quality, while the
    // keyframe at actual impact remains pinned to the authoritative cork.
    finish=add(finish,mul(forward,(identity.follow-1)*.18+(shot?.perfect||0)*.08-(shot?.strain||0)*.12));
    finish[1]-=(shot?.strain||0)*.13;backs=add(backs,mul(across,(identity.coil-1)*.10));
    const lead=clamp(contactT-st,0,.11),pace=Y.courtFlightScale(m);
    let target=hit?[hit.x,hit.y,hit.z??p.z]:live?[s.x+s.vx*lead*pace,s.y+s.vy*lead*pace-.5*Y.C.G*(lead*pace)**2,(s.z||0)+(s.vz||0)*lead*pace]:toWorld(.65,low?.98:drive?1.5:2.12,.16);
    if(plan&&!hit)target=Y.courtRacketAt(p,plan,plan.t);
    if(sw?.serve){
      const cork=Y.serveCork2D(.1);
      if(!hit)target=[p.x+p.dir*cork.x,cork.y,Y.serveLane3D(p)];
      backs=toWorld(.08,.74,.38);finish=toWorld(.64,1.19,-.10);
    }
    if(!hit&&Math.hypot(...sub(target,root))>3.15)target=toWorld(.65,low?.98:drive?1.5:2.12,.16);
    if(!hit){const d=sub(target,S1),length=Math.hypot(...d);if(length>1.012)target=add(S1,mul(d,1.012/length));}
    const windT=Math.min(.064,contactT*.57),prepT=windT*.46,followT=contactT+(dur-contactT)*.54;
    let headR=ready.slice(),lag=.46,twist=2.75,shaft=null;
    if(sw){
      const through=plan&&!plan.emergency?[p.dir*plan.dx,plan.dy,p.dir*plan.dz]:
        mul(norm(sub(finish,backs)),low?3.8+power:drive?6:8+power*2);
      headR=path([[0,ready],[prepT,prep],[windT,backs],[contactT,target],[followT,finish],[dur,ready]],st,3,through);
      if (plan && !hit) {
        // Keep the rig on the simulated string path throughout its active window.
        const half=Y.COURT3D.strikeHalfWindow;
        const first=Math.max(Y.C.SW_W0,plan.t-half),last=plan.t+half;
        const blend=smooth(st/first)*smooth((dur-st)/(dur-last));
        const inWindow=st<first ? smooth((st-first+.026)/.026) : 1-smooth((st-last)/.055);
        headR=mix(headR,Y.courtRacketAt(p,plan,st),blend*inWindow);
      }
      if(overSwing){
        // The shaft drops behind the hand, rolls through horizontal, then
        // straightens above the wrist. Keep this roll in the court frame as
        // the trunk turns underneath it.
        const waiting=[.24,.95,-.16];
        shaft=rotate(path([[0,waiting],[windT,[-.84,-.50,.36*hand]],
          [lerp(windT,contactT,.46),[-.82,.52,.23*hand]],[contactT,[.74,.66,-.09*hand]],
          [lerp(contactT,followT,.52),[.75,.18,-.64*hand]],[followT,[.55,-.58,-.59*hand]],[dur,waiting]],st));
      }else{
        const turn=lerp(1,-.7,backhand),windTwist=2.75+(low?-.35:.75)*turn;
        lag=Y.motionChannel([[0,.46],[windT,low?.62:.88],[contactT,.035],[followT,.72],[dur,.46]],st);
        twist=Y.motionChannel([[0,2.75],[windT,windTwist],[contactT,2.75+.08*turn],[followT,2.75-.55*turn],[dur,2.75]],st);
      }
    }
    if(!sw&&action){
      const targets={reach:[1,1.5,.16],sweep:[.8,1.3,.65],summon:[.1,2.12,.36],place:[.66,.91,.08],focus:[.25,1.58,.36],leap:[0,1.85,.58]};
      const target=targets[action.family].slice();target[0]-=(1-action.release)*.15;target[0]+=action.reach+Math.cos(action.arm[0]*Math.PI/180)*.12;target[2]+=action.variant*.12;target[1]+=(action.release-.5)*.12+Math.sin(action.release*Math.PI)*.16+Math.sin(action.arm[0]*Math.PI/180)*.13;
      if(action.id==='fengkou'){
        target[0]=lerp(-.15,.87,action.release);target[1]=lerp(1.88,1.30,action.release);
        target[2]=lerp(.54,-.40,action.release);
      }else if(action.id==='tafeng'){
        target[0]=lerp(.42,.16,action.release);target[1]=lerp(1.32,2.30,action.release);
      }
      headR=mix(headR,toWorld(...target),action.e);
    }
    if(mechanical&&!sw){
      const direction=norm(sub(mechanical.head,S1));headR=add(S1,mul(direction,.92+.04*mechanical.punch));
      lag=.24;twist=2.75;
    }
    const windup=!action&&!mechanical?preparation:0;
    if(windup){
      const btn=queue?.btn||sw?.btn, lowBall=clamp((1.5-s.y)/.9,0,1);
      const prepare=toWorld(btn==='smash'?-.08:.28,(btn==='drop'?1.55:1.91)-.26*lowBall,.44-.60*backhand);
      headR=mix(headR,prepare,windup*.46);lag=lerp(lag,1.05,windup*.46);
      if(highLoad){
        headR=mix(headR,toWorld(-.18,1.91,.53-.61*backhand),highLoad*.74);
        shaft=mix(shaft||rotate([.24,.95,-.16]),rotate([-.45,.79,.40*hand]),highLoad);
      }
    }
    if(set)shaft=mix(rotate([.24,.95,-.16]),rotate([.45,-.60,-.5]),set);
    const naturalReady=!sw&&!action&&!mechanical&&windup===0&&!set;
    const arm=grip(S1,headR,lag,twist,forward,across,naturalReady,shaft,overSwing?extension:0);
    if((sw||windup>0)&&!action&&!mechanical){
      const settle=sw?(1-set)*(1-smooth(Math.min(st/.038,(dur-st)/.058))):1-windup;
      if(settle>0){
        const waiting=grip(S1,headR,lag,twist,forward,across,true);
        arm.wrist=mix(arm.wrist,waiting.wrist,settle);arm.axis=norm(sub(headR,arm.wrist));
        arm.elbow=ik(S1,arm.wrist,.31*arm.stretch,.29*arm.stretch,elbowPole(S1,arm.wrist,forward,across));
      }
    }
    let W=arm.wrist,E=arm.elbow,racketAxis=arm.axis;
    if(spin){
      W=spin.grip;headR=spin.heads[0];racketAxis=norm(spin.axis);
      E=ik(S1,W,.31,.29,elbowPole(S1,W,forward,across));
    }
    const ownFree=identity.idle?.free||[.24,1.06,-.36];
    const freeX=Math.max(.20,ownFree[0]+.08),freeY=clamp(ownFree[1],1.02,1.26),freeZ=Math.min(-.33,ownFree[2]-.03);
    let W2=toWorld(freeX+(act?.hip||0)*.6,freeY-.056+breathe*.66+(act?(act.arm[2]-75)*.0008:0),freeZ-.024-(act?.tilt||0)*.2);
    if(run&&!riding)W2=mix(W2,toWorld(.16+Math.cos(phase-.34)*.23,1.04+.058*Math.sin(phase),-.32),run);
    if(riding&&!sw&&!action)W2=mix(W2,toWorld(.04+Math.sin(rph)*.14*rMv,1.22+Math.sin(time*4.4+p.idx)*.07,-.50-rMv*.06),.78);
    if(sw){
      const point=toWorld(low?.08:.24,low?1.16:drive?1.36:1.78,-.33);
      const guide=toWorld(low?.06:.17,low?1.14:drive?1.28:1.37,-.38),tuck=toWorld(.14,1.08,-.31);
      W2=path([[0,W2],[contactT*.6,point],[contactT,guide],[followT,tuck],[dur,W2]],st);
    }
    if(smashLoad&&!mechanical&&!action)W2=mix(W2,toWorld(.25+.11*highLoad,1.69+.14*highLoad,-.34+.15*highLoad),smashLoad*.82);
    if(!sw&&action){const targets={reach:[.4,1.55,-.46],sweep:[.55,1.35,-.58],summon:[.24,1.82,-.38],place:[.52,1.04,-.22],focus:[.36,1.28,-.26],leap:[-.18,1.28,-.60]};const point=targets[action.family].slice();point[0]+=Math.cos(action.arm[2]*Math.PI/180)*.14;point[1]+=Math.sin(action.arm[2]*Math.PI/180)*.12;W2=mix(W2,toWorld(...point),action.e);}
    const cast=p.castPose3D,castAge=cast?m.time-cast.t:99;
    if(!sw&&!action&&castAge>=0&&castAge<.42)W2=mix(W2,toWorld(.56,1.45,-.22),Math.sin(castAge/.42*Math.PI));
    if(lowReach)W2=mix(W2,toWorld(.34,.12,-.24),lowReach);
    if(p.cnt?.vine)W2=toWorld(.10,1.98,-.20);
    if(spin)W2=toWorld(.14-.15*turnBeat,1.28+.12*Math.sin(spin.angle),-.43);
    const sketch=action?.id==='suxieben'&&action;
    if(sketch?.draw!=null){
      W2=mix(W2,toWorld(.33,1.16,-.10),sketch.e);
      if(!sw){
        W=mix(W,toWorld(.47+.09*sketch.wave,1.44-.10*sketch.draw,.02),sketch.e);
        E=ik(S1,W,.31,.29,elbowPole(S1,W,forward,across));
      }
    }
    if(sw?.serve||opt.serveReady&&!action&&!sw){
      const cork=Y.serveCork2D(Math.min(st,.025)),pull=smooth((st-.025)/.11);
      const lane=(Y.serveLane3D(p)-p.z)*p.dir;
      W2=mix(W2,toWorld(cork.x-.032-.15*pull,cork.y+.074-p.y+.14*pull,lane-.04*pull),1-smooth((st-.14)/.14));
    }
    const E2=ik(S2,W2,.29,.28,elbowPole(S2,W2,forward,across,-1));
    const result={spinAngle,face:shot?.face||1,H1,H2,S1,S2,K1,K2,F1,F2,W,E,W2,E2,hd,N,headR,racketAxis,forward,across,stanceForward,stanceAcross,footRoll:rolls,hand,backhand,style,torsoYaw,pelvisYaw,power,reach,run,phase,near:p.side<0,armStretch:arm.stretch,pose:{Rk:Math.atan2(racketAxis[1],racketAxis[0]),motion:shot}};
    let dive=Y.diveRig(p),axis=p.cnt?.diveAxis||{x:p.cnt?.diveW||p.dir,z:0};
    if(!dive&&step?.length>.72&&plan.y<.80&&p.onGround){
      // Extreme low receives borrow the articulated dive, timed to the actual
      // contact and follow-through. Only the committed approach moves the root.
      const touch=plan.t,land=touch+(dur-touch)*.37;
      const t=st<touch?.25*clamp((st-step.start)/Math.max(.01,touch-step.start),0,1):
        st<land?lerp(.25,.42,(st-touch)/(land-touch)):lerp(.42,.82,clamp((st-land)/(dur-land),0,1));
      dive=Y.sampleDive(t);axis={x:step.dx/step.length,z:step.dz/step.length};
    }
    if(dive){
      const yaw=Math.atan2(axis.z*p.dir,axis.x*p.dir)*dive.turn;
      const front=[p.dir*Math.cos(yaw),0,p.dir*Math.sin(yaw)],side=[-front[2],0,front[0]];
      const armWeight=Y.diveArmWeight(sw);
      for(const [key,lane] of Object.entries(diveLanes)){
        const [x,y]=dive[key],u=dive.weight*(key==='W'||key==='E'||key==='headR'?armWeight:1);
        result[key]=mix(result[key],[p.x+axis.x*x+side[0]*lane,p.y+y,p.z+axis.z*x+side[2]*lane],u);
      }
      result.diveWeight=dive.weight;result.diveYaw=yaw;
      result.stanceForward=front;result.stanceAcross=side;
      result.across=side;
      result.forward=add(mul(front,Math.cos(dive.lean*dive.weight)),[0,-Math.sin(dive.lean*dive.weight),0]);
      if(sw)result.E=ik(result.S1,result.W,.31,.29,elbowPole(result.S1,result.W,front,side));
      result.racketAxis=norm(sub(result.headR,result.W));
      result.footRoll=rolls.map(roll=>roll*(1-dive.weight));
    }
    if(sw?.fromStyle&&sw.contact&&(sw.fromStyle!==style||sw.fromDur!==sw.dur)&&st<sw.contact.t+.075){
      const previous=Y.courtPose3D({...p,swing:{...sw,style:sw.fromStyle,dur:sw.fromDur||sw.dur,fromStyle:null}},m,time,opt),u=smooth((st-sw.contact.t)/.075);
      for(const key of['H1','H2','S1','S2','K1','K2','F1','F2','W','E','W2','E2','hd','N','headR'])result[key]=mix(previous[key],result[key],u);
      result.racketAxis=norm(sub(result.headR,result.W));result.face=lerp(previous.face,result.face,u);
    }
    result.flex=age>=0&&age<.12?Math.sin(age*103)*Math.exp(-age*31)*(hit.force??.45):0;
    return result;
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
