'use strict';
const { clips, sample, smooth, passiveBeat, passiveProps } = require('./motion-clips');
const skillMaterials=require('./skill-materials');
const strokes=require('./skill-strokes');
const TAU=Math.PI*2;
const joints=['H','H1','H2','K1','K2','F1','F2','N','S','S2','S1','E','W','E2','W2','hd','headR'];
const mix=(a,b,u)=>a+(b-a)*u;
const angle=(a,b,u)=>b+Math.atan2(Math.sin(a-b),Math.cos(a-b))*u;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Installed on the native app only. No match method, input, clock, collision or
// shared asset is replaced. All state here is disposable presentation state.
module.exports=function installMotion(Y,app) {
  const R=app.R;
  const state={source:null,casts:[],passives:[],triggers:[],actors:[],feet:[],shuttles:[],frame:0,serial:0,rendering:false,options:[],cache:new Map(),rigs:new Map(),clips};
  R.nativeMotion=state;
  function reset(m=null) {
    state.source=m;state.casts=[];state.passives=[];state.triggers=[];state.actors=[];state.feet=[];state.shuttles.length=0;state.cache.clear();state.rigs.clear();
  }
  const visible=(m,p)=>p&&!Y.teacherConcealed?.(m,p)&&(Y.teacherAlpha?.(m,p,app.mode==='local'?null:R.mirror?1:0)??1)>0;
  function event(e,m) {
    if(state.source!==m)reset(m);
    if(['serveReady','point','over'].includes(e.type)) {state.casts=[];state.passives=[];state.triggers=[];state.feet=[];return;}
    const p=m.players[e.p];if(!visible(m,p))return;
    if(m.courtMode!=='3d' && e.type==='skillProc' && skillMaterials[e.id] && !skillMaterials[e.id].passive &&
        (!Y.SKILLS[e.id]?.stealth||app.isMe(e.p))){
      const old=state.triggers[e.p];
      if(old?.id!==e.id||R.time-old.start>.24)state.triggers[e.p]={id:e.id,start:R.time,
        point:Number.isFinite(e.x)&&Number.isFinite(e.y)?[e.x,e.y,0]:null};
    }
    if((e.type==='skillProc'||e.type==='passiveCue'||e.type==='hit')&&p.passive&&(e.id||e.skill)===p.passive&&passiveProps[p.passive]){
      if(!Y.SKILLS[p.passive]?.stealth||app.isMe(e.p)||app.mode==='local'){
        const previous=state.passives[e.p];
        if(!previous||R.time-previous.start>.52)state.passives[e.p]={id:p.passive,start:R.time};
      }
    }
    if(e.type==='skill'||e.type==='skillMotion') {
      if(!clips[e.id] || Y.SKILLS[e.id]?.stealth&&!app.isMe(e.p)&&app.mode!=='local')return;
      const targets=(e.id==='suxieben'?[]:m.ents||[]).filter(q=>q.o===e.p&&q.age<=.12&&!['fake','dirty','teacherEcho'].includes(q.k))
        .slice(-4).map(q=>({id:q.id,x:q.x,y:q.y||0,z:q.z||0}));
      state.casts[e.p]={id:e.id,start:R.time,serial:++state.serial,stage:e.stage||'cast',targets,trace:[]};
    }
    if(!p.gear?.s&&['step','turn','land','jump'].includes(e.type)) {
      const actor=state.actors[e.p],F=actor?.pose;
      const foot=F?(F.F1[1]<F.F2[1]?F.F1:F.F2):[0,0,0];
      const spatial=m.courtMode==='3d';
      state.feet.push({p:e.p,x:F?spatial?foot[0]:p.x+foot[0]*p.dir:p.x,
        z:spatial&&F?foot[2]:p.z||0,start:R.time,kind:e.type,vx:p.vx||0});
      if(state.feet.length>16)state.feet.shift();
    }
    if(e.type==='blink'){const actor=state.actors[e.p];if(actor){actor.transition=null;actor.trail=[];}}
  }
  for(const key of ['handleEvent','attractEvent']) {
    const old=app[key];app[key]=function(e,m){
      event(e,m);
      state.castFeedback=e.type==='skill'&&state.casts[e.p]?.id===e.id;
      try{return old.call(this,e,m);}finally{state.castFeedback=false;}
    };
  }
  // Replace the generic instant floor explosion with wrist/foot choreography.
  for(const key of ['burst','ring']){const old=R[key];R[key]=function(...args){if(!state.castFeedback)return old.apply(this,args);};}
  const clear=R.clearFx;
  R.clearFx=function(){reset();this.previous=null;this.skillHolds=[];return clear.call(this);};
  // A shuttle contact invalidates its old flight, not the athletes' positions.
  // Keep player interpolation even on the precise frame that a hit is accepted.
  R.interpolate=function(m,alpha) {
    const old=this.previous;
    if(alpha==null||!old||old.source!==m||old.phase!==m.phase||old.time>=m.time)return m;
    const u=clamp(alpha,0,1),view=Object.create(m);
    view.players=m.players.map((p,i)=>{
      const a=old.players[i];if(!a||Math.hypot(p.x-a.x,p.y-a.y,(p.z||0)-(a.z||0))>.6)return p;
      const q={...p};
      for(const key of ['x','y','z','vx','vy','vz','runPhase'])q[key]=mix(a[key]||0,p[key]||0,u);
      if(p.motion&&a.motion){q.motion={};for(const key of Object.keys(p.motion))q.motion[key]=mix(a.motion[key]||0,p.motion[key],u);}
      if(p.swing&&p.swing.t>=a.swingTime&&p.swing.style===a.swingStyle&&p.swing.contact===a.contact)
        q.swing={...p.swing,t:mix(a.swingTime,p.swing.t,u)};
      return q;
    });
    const a=old.shuttle,s=m.shuttle;
    if(old.hits===m.hitCount&&s.live===a.live&&s.held===a.held&&s.ver===a.ver&&s.netHit===a.netHit&&!s.ctl&&Math.hypot(s.x-a.x,s.y-a.y,(s.z||0)-(a.z||0))<1.5)
      view.shuttle={...s,x:mix(a.x,s.x,u),y:mix(a.y,s.y,u),z:mix(a.z||0,s.z||0,u)};
    return view;
  };

  function action(p,m) {
    const cast=state.casts[p.idx];
    const sketch=Y.CharacterArt.sketchAction(m,p);
    if(sketch)return sketch;
    if(!['rally','serve','idle'].includes(m.phase))return null;
    const active=cast&&cast.id!=='suxieben'&&sample(cast.id,R.time-cast.start,cast.stage,Y.CharacterArt.gestures);
    if(active)return active;
    const beat=state.passives[p.idx];
    const reaction=beat&&passiveBeat(beat.id,R.time-beat.start);
    if(reaction)return reaction;
    // Sustained gestures use the real controller/buff, never a local duration.
    const hold=Y.CharacterArt.matchAction(m,{...p,swing:null},null,R.time);
    if(hold?.holding)return {...hold,yaw:hold.yaw*hold.e};
    return null;
  }
  state.action=action;
  function compose(p,m,pose,ac,spatial) {
    const key=p.idx,sw=p.swing,cast=state.casts[key];
    const mode=sw?'swing':ac?.holding?'hold:'+ac.id:ac?'cast:'+cast?.serial+':'+ac.id:'ready:'+m.phase;
    let a=state.actors[key];
    if(!a||a.spatial!==spatial)state.actors[key]=a={spatial,mode,pose:null,trail:[]};
    if(a.frame===state.frame&&a.pose)return a.pose;
    const teleport=a.root&&Math.hypot(p.x-a.root[0],p.y-a.root[1],(p.z||0)-a.root[2])>.7;
    const newSwing=sw&&(a.mode!=='swing'||sw.t<(a.swingT||0)-.01);
    if(!teleport&&a.pose&&(mode!==a.mode||newSwing)){
      a.transition={pose:a.pose,root:a.root,start:R.time};
      if(spatial){
        // Decay the initial joint offset while the new stride keeps moving.
        // Blending toward a frozen leg pose otherwise drags a planted shoe.
        const rootDelta=[p.x-a.root[0],p.y-a.root[1],p.z-a.root[2]];
        const offsets={};
        for(const name of ['H1','H2','K1','K2','F1','F2']){
          offsets[name]=a.pose[name].map((v,i)=>v+rootDelta[i]-pose[name][i]);
        }
        a.transition.legOffsets=offsets;
      }
    }
    if(teleport){a.transition=null;a.trail=[];}
    const tr=a.transition;
    if(tr) {
      let w=1-smooth((R.time-tr.start)/.085);
      // Full hit authority: do not smooth the racket off the real contact.
      if(sw)w*=1-smooth(sw.t/Math.max(.018,Math.min(.055,sw.contact?.t??Y.C.SW_W0)));
      if(sw?.contact&&sw.t>=sw.contact.t)w=0;
      if(w>0) {
        pose={...pose};
        const rootDelta=spatial?[p.x-tr.root[0],p.y-tr.root[1],p.z-tr.root[2]]:[0,0];
        for(const name of joints)if(pose[name]&&tr.pose[name]){
          const offset=tr.legOffsets?.[name];
          pose[name]=pose[name].map((v,i)=>offset?v+offset[i]*w:mix(v,tr.pose[name][i]+rootDelta[i],w));
        }
        if(spatial){
          pose.F1[1]=Math.max(p.y,pose.F1[1]);pose.F2[1]=Math.max(p.y,pose.F2[1]);
          const shaft=pose.headR.map((v,i)=>v-pose.W[i]);
          const length=Math.hypot(...shaft)||1;
          pose.racketAxis=shaft.map(v=>v/length);
        }
        for(const name of ['Rk','A','lean','hipYaw','chestYaw','torsoYaw'])if(Number.isFinite(pose[name])&&Number.isFinite(tr.pose[name]))pose[name]=angle(tr.pose[name],pose[name],w);
        if(Number.isFinite(pose.rs))pose.rs=mix(pose.rs,tr.pose.rs||1,w);
      } else a.transition=null;
    }
    a.mode=mode;a.swingT=sw?.t;a.root=[p.x,p.y,p.z||0];a.pose=pose;a.frame=state.frame;
    return pose;
  }

  const charOpts=R.charOpts;
  function knee(hip,foot,bend) {
    const dx=foot[0]-hip[0],dy=foot[1]-hip[1],d=Math.min(.9399,Math.hypot(dx,dy));
    const a=Math.atan2(dy,dx)+Math.acos(clamp(d/.94,-1,1))*bend;
    return [hip[0]+Math.cos(a)*.47,hip[1]+Math.sin(a)*.47];
  }
  R.charOpts=function(p,m,extra) {
    const primary=state.rendering&&m.courtMode!=='3d'&&p===m.players[p.idx]&&!extra?.flat&&!extra?.mood;
    if(primary&&!extra&&state.options[p.idx]?.actor===p)return state.options[p.idx].value;
    // Supplying the existing mood asks the shared options builder to skip its
    // pose solve. The native compositor solves once, then shares it with the
    // reflection, racket trail and attached prop for the rest of this frame.
    const o=charOpts.call(this,p,m,primary?{...extra,mood:this.moodOf(p,m)}:extra);
    if(!primary)return o;
    const cached=state.cache.get(p);if(cached)return {...o,pose:cached};
    const ac=action(p,m);
    // charPose owns contact IK. Skills own only the free motion around it.
    const opt={...o,action:ac};delete opt.pose;
    let target=Y.charPose(p,this.time,opt);
    if(ac&&ac.id!=='yuyue'&&p.swing) {
      // A cast during a stroke is visible in the free hand. Never displace the
      // racket chain, which has to meet the real shuttle on the exact frame.
      const free=Y.charPose({...p,swing:null},this.time,{...opt,mechanical:null});
      for(const key of ['E2','W2'])target[key]=target[key].map((v,i)=>mix(v,free[key][i],ac.e*.65));
    } else if(ac?.step&&ac.id!=='yuyue'&&p.onGround&&!o.mechanical) {
      const planted=1-smooth(Math.abs(p.vx||0)/3);
      target.F1=[target.F1[0]+ac.step*.55*planted,target.F1[1]];
      target.F2=[target.F2[0]-ac.step*.25*planted,target.F2[1]+(ac.heel||0)*.42*planted];
      target.K1=knee(target.H1,target.F1,1);target.K2=knee(target.H2,target.F2,1);
    }
    const pose=compose(p,m,target,ac,false);
    state.cache.set(p,pose);this.poseCache?.set(p,pose);
    const value={...o,action:ac,pose};
    if(!extra)state.options[p.idx]={actor:p,value};
    return value;
  };
  const courtPose=Y.courtPose3D;
  Y.courtPose3D=function(p,m,time,opt={}) {
    if(!state.rendering||m.courtMode!=='3d'||p!==m.players[p.idx])return courtPose(p,m,time,opt);
    if(state.cache.has(p)){const rig={...state.cache.get(p)};state.rigs.set(p,rig);return rig;}
    const ac=action(p,m),target=courtPose(p,m,time,{...opt,action:ac});
    if(ac&&ac.id!=='yuyue'&&p.swing){const free=courtPose({...p,swing:null},m,time,{...opt,action:ac});for(const key of ['E2','W2'])target[key]=target[key].map((v,i)=>mix(v,free[key][i],ac.e*.65));}
    const pose=compose(p,m,target,ac,true);
    state.cache.set(p,pose);const rig={...pose};state.rigs.set(p,rig);return rig;
  };

  // Small, physical props at the wrist. These never cover the shuttle or act as
  // a second collision marker. The actual device/ball remains fully visible.
  function prop(g,kind,x,y,size,rotation,color,alpha) {
    g.save();g.translate(x,y);g.rotate(rotation);g.globalAlpha*=alpha;
    g.strokeStyle=color;g.fillStyle=color;g.lineWidth=Math.max(1,size*.13);g.lineCap='round';
    g.beginPath();
    if(kind==='quote'){
      for(let i=-1;i<=1;i++){const x=i*size*.64,y=-i*size*.2;g.beginPath();g.moveTo(x,y-size*.65);g.lineTo(x,y+size*.65);g.stroke();g.fillRect(x-size*.14,y-size*.3,size*.28,size*.6);}
    }else if(kind==='leaf'){
      g.moveTo(-size*.7,size*.62);g.quadraticCurveTo(-size*.9,-size*.56,size*.76,-size*.72);g.quadraticCurveTo(size*.63,size*.58,-size*.7,size*.62);g.fill();
      g.beginPath();g.moveTo(-size*.55,size*.46);g.lineTo(size*.46,-size*.48);g.strokeStyle='#fff3c9';g.stroke();
    }else if(kind==='sketchbook'){
      g.rotate(-.22);g.fillStyle='#fff0ce';g.strokeStyle='#5c4760';g.fillRect(-size*.78,-size,size*1.56,size*2);g.strokeRect(-size*.78,-size,size*1.56,size*2);
      for(let i=0;i<3;i++){g.beginPath();g.moveTo((i-1)*size*.5,-size*1.08);g.lineTo((i-1)*size*.5,-size*.76);g.stroke();}
      g.beginPath();g.moveTo(-size*.48,size*.55);g.quadraticCurveTo(size*.48,-size*.45,size*.26,size*.18);g.stroke();
    }else if(kind.startsWith('geo')){
      if(kind==='geoPoint'){g.beginPath();g.arc(0,0,size*.4,0,TAU);g.fill();g.beginPath();g.arc(0,0,size*.8,0,TAU);g.stroke();}
      else {g.beginPath();g.moveTo(-size,size*.65);g.lineTo(0,-size*.8);g.lineTo(size,size*.65);if(kind==='geoPlane'){g.closePath();g.fill();}g.stroke();}
    }else if(['panel','paper','film','packet','door','box'].includes(kind)) {
      g.rect(-size,-size*.7,size*2,size*1.4);g.stroke();
      g.beginPath();g.moveTo(-size*.7,0);g.lineTo(size*.7,0);g.stroke();
      if(kind==='film'){g.beginPath();g.moveTo(-size,-size*.7);g.lineTo(size,-size*1.15);g.stroke();}
      if(kind==='paper'||kind==='packet'){g.beginPath();g.moveTo(-size,-size*.7);g.lineTo(0,size*.1);g.lineTo(size,-size*.7);g.stroke();}
    } else if(kind==='bone') {
      g.moveTo(-size*.65,0);g.lineTo(size*.65,0);g.stroke();
      for(const side of [-1,1]){g.beginPath();g.ellipse(side*size*.7,0,size*.24,size*.43,0,0,TAU);g.stroke();}
    } else if(kind==='cone'||kind==='shuttle') {
      g.moveTo(0,-size);g.lineTo(size*.8,size*.65);g.lineTo(-size*.8,size*.65);g.closePath();g.stroke();
      if(kind==='shuttle'){g.beginPath();g.moveTo(0,-size);g.lineTo(0,size*.65);g.stroke();}
    } else if(kind==='star'||kind==='gear') {
      const n=kind==='gear'?8:5;
      for(let i=0;i<n*2;i++){const a=i*Math.PI/n,r=size*(i%2?.52:1);i?g.lineTo(Math.cos(a)*r,Math.sin(a)*r):g.moveTo(Math.cos(a)*r,Math.sin(a)*r);}g.closePath();g.stroke();
    } else if(['water','wind','ribbon','vine','ink','wing','cloud'].includes(kind)) {
      for(let i=0;i<2;i++){g.beginPath();g.moveTo(-size,size*(i*.5-.3));g.bezierCurveTo(-size*.1,-size*(1-i*.3),size*.1,size*(1-i*.3),size,size*(.3-i*.5));g.stroke();}
    } else {
      g.arc(0,0,size,kind==='banana'?-.7:0,kind==='banana'?2.7:TAU);g.stroke();
      if(kind==='pan'){g.beginPath();g.moveTo(size,0);g.lineTo(size*1.8,0);g.stroke();}
      if(kind==='clock'){g.beginPath();g.moveTo(0,-size*.65);g.lineTo(0,0);g.lineTo(size*.5,0);g.stroke();}
      if(kind==='bun'||kind==='ball'){g.beginPath();g.moveTo(-size*.7,-size*.25);g.quadraticCurveTo(0,size*.5,size*.7,-size*.25);g.stroke();}
    }
    g.restore();
  }
  const materials={
    wind:'silk',wing:'silk',ribbon:'silk',water:'water',cloud:'water',ink:'ink',sketchbook:'ink',
    paper:'fold',packet:'fold',box:'fold',panel:'pixel',film:'pixel',clock:'metal',gear:'metal',
    geoLine:'prism',geoPoint:'prism',geoPlane:'prism',star:'prism',leaf:'leaf',vine:'leaf',
    coin:'metal',bone:'fold',pan:'metal',bun:'water',door:'pixel',ball:'metal',quote:'ink',banana:'leaf'
  };
  function materialStroke(g,kind,color,index,u){
    g.fillStyle=color;g.strokeStyle=color;g.lineWidth=.13;g.beginPath();
    switch(kind){
      case 'ink':
        g.moveTo(-.95,.18);g.quadraticCurveTo(-.12,-.67,.71,-.2);g.quadraticCurveTo(.10,.12,-.95,.18);g.fill();
        g.beginPath();g.arc(.90,-.31,.12,0,TAU);g.fill();break;
      case 'silk':
        g.moveTo(-.94,.13);g.bezierCurveTo(-.28,-.65,.46,.36,.78,-.18);
        g.quadraticCurveTo(.27,.39,-.94,.13);g.fill();break;
      case 'water':
        g.ellipse(0,0,.52+.14*u,.22,.21,-1.12,3.88);g.stroke();break;
      case 'prism':
        g.moveTo(-.65,0);g.lineTo(.08,-.44);g.lineTo(.72,-.06);g.lineTo(-.04,.41);g.closePath();g.fill();
        g.strokeStyle='#eeffff';g.lineWidth=.08;g.beginPath();g.moveTo(.08,-.44);g.lineTo(-.04,.41);g.lineTo(.72,-.06);g.stroke();break;
      case 'fold':
        g.moveTo(-.65,.19);g.lineTo(.40,-.39);g.lineTo(.68,.23);g.lineTo(-.18,.34);g.closePath();g.fill();
        g.strokeStyle='#ffefd7';g.lineWidth=.095;g.beginPath();g.moveTo(-.65,.19);g.lineTo(.12,.04);g.lineTo(.4,-.39);g.stroke();break;
      case 'pixel':
        g.moveTo(-.68,.24);g.lineTo(-.68,-.28);g.lineTo(.18,-.28);g.stroke();g.fillRect(.23,-.05,.28,.23);break;
      case 'leaf':
        g.moveTo(-.65,.22);g.quadraticCurveTo(-.18,-.62,.65,-.23);g.quadraticCurveTo(.24,.48,-.65,.22);g.fill();break;
      default:
        g.arc(0,0,.49,-1.38,.72);g.stroke();g.fillRect(.38,.28,.18,.18);break;
    }
    if(index%2===0){
      g.fillStyle='#fff6d9';g.beginPath();g.ellipse(.22,-.11,.10,.06,0,0,TAU);g.fill();
    }
  }
  // Material fragments leave the confirmed cork contact in its real 3D
  // direction. Reuse the renderer particle budget and pause/reset handling.
  state.contact=function(e,m){
    const skill=Y.SKILLS[e.skill],prop=clips[e.skill]?.prop||passiveProps[e.skill];
    if(!prop||!skill||e.feed||!Number.isFinite(e.x+e.y)||skill.stealth||!visible(m,m.players[e.p]))return false;
    const vx=e.vx||0,vy=e.vy||0,vz=e.vz||0,speed=Math.hypot(vx,vy,vz)||1;
    const n=R.quality&&!R.reducedEffects?6:3,lateral=Math.hypot(vx,vz)||1;
    const spec=m.courtMode!=='3d' && skillMaterials[e.skill];
    for(let i=0;i<n;i++){
      const a=(i+.5)*TAU/n,fan=e.big?2.1:1.4,spread=Math.cos(a)*fan;
      R.add({type:'skillMaterial',form:materials[prop]||'metal',material:spec?(i%3===1?spec.material:spec.accent):null,color:skill.color,
        x:e.x,y:e.y,z:e.z??m.shuttle.z??0,t:0,life:.19+.06*(i%3),size:.065+.018*(i%2),rot:a,
        vx:vx/speed*2.7-vz/lateral*spread,vy:vy/speed*2.7+Math.sin(a)*fan,
        vz:vz/speed*2.7+vx/lateral*spread,g:1.3,drag:3});
    }
    return true;
  };
  state.drawFragment=function(g,q,x,y,k,u){
    const scale=Math.max(1.5,q.size*k)*(1-.45*u);
    g.save();g.translate(x,y);g.rotate(q.rot+.7*u);g.scale(scale,scale);
    g.globalAlpha*=(1-u)*(1-u*.3);
    if(q.material)strokes.mark(g,q.material,q.color,0,u);else materialStroke(g,q.form,q.color,0,u);
    g.restore();
  };
  function feedback(g,p,m,F,project,spatial,groundProject=project) {
    if(!visible(m,p)||!F)return;
    const toWorld=pt=>spatial?pt:[p.x+pt[0]*p.dir,p.y+pt[1],0];
    const actor=state.actors[p.idx],cast=state.casts[p.idx],ac=action(p,m);
    const head=spatial?F.headR:toWorld(Y.racketHead(F)),now=R.time;
    if(actor&&p.swing&&!spatial) {
      const sw=p.swing,hit=sw.contact?.t??Y.C.SW_SWEET;
      const smash=sw.style==='smash'||sw.style==='halfsmash'||sw.style==='kill';
      const soft=Y.MOTION_CLIPS[sw.style]?.family==='short'&&!smash;
      const lifetime=smash?.090:soft?.048:.070,trail=actor.trail;
      if(trail.length&&sw.t<trail[trail.length-1].swingT)trail.length=0;
      const prev=trail[trail.length-1];
      const moving=!prev||Math.hypot(head[0]-prev.pt[0],head[1]-prev.pt[1])>.01;
      if(!sw.serve&&sw.t>hit*.36&&sw.t<hit+(smash?.13:.09)&&moving&&(!prev||now-prev.t>=1/120)){
        const reach=(smash?.125:.08)*(F.rs||1),dx=Math.cos(F.Rk)*reach*p.dir,dy=Math.sin(F.Rk)*reach;
        trail.push({pt:head,edge:[head[0]+dx,head[1]+dy,0],inner:[head[0]-dx,head[1]-dy,0],t:now,swingT:sw.t});
      }
      while(trail.length&&(now-trail[0].t>lifetime||trail.length>(R.quality&&!R.reducedEffects?10:5)))trail.shift();
      if(trail.length>1) {
        const armed=cast&&ac?Y.SKILLS[cast.id]?.color:null;
        const color=armed||(smash?'#ffcf76':'#bedfe6');
        g.save();g.lineCap='round';
        const opacity=g.globalAlpha;
        for(let i=1;i<trail.length;i++){
          const a=project(trail[i-1].edge),b=project(trail[i].edge);
          const fade=1-(now-trail[i-1].t)/lifetime;
          if(R.quality&&!R.reducedEffects){
            const c=project(trail[i].inner),d=project(trail[i-1].inner);
            g.fillStyle=color;g.globalAlpha=opacity*fade*(smash?.26:.14);
            g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.lineTo(d.x,d.y);g.closePath();g.fill();
          }
          g.strokeStyle=color;g.globalAlpha=opacity*fade*(smash?.66:.42);
          g.lineWidth=Math.max(.8,b.k*(smash?.03:.016)*fade);
          g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
        }
        g.restore();
      }
    } else if(actor)actor.trail=[];
    const passive=state.passives[p.idx],age=passive?now-passive.start:1;
    const screenDir=p.dir*(R.mirror?-1:1),low=!R.quality||R.reducedEffects;
    const trigger=state.triggers[p.idx];
    if(!spatial&&trigger&&now-trigger.start<.28&&!(cast?.id===trigger.id&&now-cast.start<clips[cast.id].duration)){
      const at=project(trigger.point||toWorld(F.W2));
      strokes.draw(g,skillMaterials[trigger.id],at.x,at.y,Math.max(3,at.k*.12),screenDir,
        (now-trigger.start)/.28,Y.SKILLS[trigger.id].color,low,true);
    }
    if(passive&&age>=0&&age<.41){
      const u=age/.41,at=project(toWorld(F.W2)),size=clamp(at.k*.20,8,20);
      if(!spatial)strokes.draw(g,skillMaterials[passive.id],at.x,at.y,size*.51,screenDir,u,Y.SKILLS[passive.id].color,low,true);
      g.save();g.globalAlpha*=smooth(u/.18)*(1-smooth((u-.46)/.54))*.88;
      Y.SkillIcons.draw(g,passive.id,at.x,at.y-size*(.6+u),size*(.85+.25*u),Y.SKILLS[passive.id]?.color);
      g.restore();
    }
    if(cast&&ac&&ac.id===cast.id&&!ac.holding&&!ac.passive) {
      const c=clips[cast.id],color=Y.SKILLS[cast.id]?.color||'#a9edf0';
      const origin=c.source==='racket'?head:c.source==='feet'?toWorld(F.F1):toWorld(F.W2);
      const a=project(origin),size=Math.max(3.5,a.k*.125)*(.6+ac.e*.45);
      // Reproject a short world-space trace. The afterimage follows the
      // actual hand, including mirrors, instead of sweeping a fixed UI arc.
      if(c.source!=='feet'&&ac.u<.77){
        const points=cast.trace,last=points[points.length-1];
        if(!last||now-last.time>=1/90)points.push({pt:origin.slice(),time:now});
        while(points.length&&(now-points[0].time>.095||points.length>(R.quality&&!R.reducedEffects?7:3)))points.shift();
        g.save();g.lineCap='round';g.globalAlpha*=ac.e*.66;
        for(let i=1;i<points.length;i++){
          const start=project(points[i-1].pt),end=project(points[i].pt),weight=i/points.length;
          if(Math.hypot(end.x-start.x,end.y-start.y)>a.k*.65)continue;
          g.strokeStyle=color;g.lineWidth=Math.max(1,a.k*.046*weight);
          g.beginPath();g.moveTo(start.x,start.y);g.lineTo(end.x,end.y);g.stroke();
          if(R.quality&&!R.reducedEffects){g.strokeStyle='#fff4d9';g.lineWidth=Math.max(.65,a.k*.012*weight);g.stroke();}
        }
        g.restore();
      }
      const ink=materials[c.prop]||'metal',u=ac.u;
      const open=smooth((u-.09)/.34),fade=1-smooth((u-.45)/.43);
      if(!spatial)strokes.draw(g,skillMaterials[cast.id],a.x,a.y,Math.max(3.5,a.k*.15),screenDir,u,color,low);
      else if(open>0&&fade>0){
        const count=R.quality&&!R.reducedEffects?5:3,radius=size*(.50+open*2.25);
        g.save();g.translate(a.x,a.y);g.lineCap='round';g.lineJoin='round';
        for(let i=0;i<count;i++){
          const phase=i/(count-1),turn=(phase-.5)*(ink==='water'?3.7:2.65);
          const theta=turn-p.dir*.72+open*(c.body[3]||0)*.7;
          const radiusAt=radius*(.74+.26*Math.sin(phase*7+.4));
          g.save();g.globalAlpha*=open*fade*(.72-.28*phase);
          g.translate(p.dir*Math.cos(theta)*radiusAt,Math.sin(theta)*radiusAt*.78);
          g.rotate(theta+(p.dir<0?Math.PI:0));g.scale(size,size);
          materialStroke(g,ink,color,i,open);g.restore();
        }
        g.restore();
      }
      if(c.source==='feet'||c.family==='place'){
        const anchor=groundProject(toWorld(F.F1).map((v,i)=>i===1?.018:v));
        const width=anchor.k*(.16+.45*open);
        g.save();g.globalAlpha*=ac.e*(1-open*.8)*.7;g.strokeStyle=color;g.lineWidth=1.35;
        for(const side of [-1,1]){g.beginPath();g.ellipse(anchor.x,anchor.y,width,width*(spatial?.3:.16),0,
          side>0?-.8:Math.PI-.8,side>0?.8:Math.PI+.8);g.stroke();}g.restore();
      }
      if(ac.id!=='suxieben')prop(g,c.prop,a.x,a.y,size,ac.release*.65*p.dir,color,ac.e*.95);
      // 3) 施法点 → 场内技能装置的双层流光牵引弧
      for(const target of cast.targets.slice(0,R.quality&&!R.reducedEffects?3:1)) {
        const entity=m.ents?.find(e=>e.id===target.id&&e.o===p.idx);if(!entity||ac.u>.68)continue;
        const b=project([entity.x,entity.y||0,entity.z||0]);
        if(Math.hypot(a.x-b.x,a.y-b.y)<8)continue;
        const progress=smooth(ac.u/.34),x=mix(a.x,b.x,progress),y=mix(a.y,b.y,progress)-Math.sin(progress*Math.PI)*a.k*.22;
        const ctrlX=mix(a.x,x,.5),ctrlY=Math.min(a.y,y)-a.k*.16;
        const arcAlpha=ac.e*(1-smooth((ac.u-.34)/.34));
        g.save();
        g.globalAlpha*=arcAlpha*.32;g.strokeStyle=color;g.lineWidth=Math.max(2.4,a.k*.052);
        g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo(ctrlX,ctrlY,x,y);g.stroke();
        g.globalAlpha*=1.7;g.strokeStyle='#fffaf0';g.lineWidth=Math.max(1,a.k*.018);
        g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo(ctrlX,ctrlY,x,y);g.stroke();
        g.fillStyle='#fffaf0';g.beginPath();g.arc(x,y,Math.max(2,a.k*.035),0,TAU);g.fill();
        g.restore();
        prop(g,c.prop,x,y,size*.68,progress*2.2,color,ac.e*(1-progress)*.75);
      }
    }
    for(const f of state.feet) {
      if(f.p!==p.idx)continue;const age=now-f.start,u=clamp(age/.24,0,1);if(u>=1)continue;
      const at=groundProject([f.x,.018,f.z]),heavy=f.kind!=='step',r=at.k*(heavy?.22:.105)*( .65+u*.9);
      g.save();g.globalAlpha*=(1-u)*(heavy?.35:.20);g.strokeStyle='#c9e7df';g.lineWidth=heavy?1.4:1;g.beginPath();
      g.ellipse(at.x,at.y,r,r*(spatial?.35:.20),0,0,TAU);g.stroke();
      if(f.kind==='turn'){g.beginPath();g.moveTo(at.x,at.y);g.lineTo(at.x-Math.sign(f.vx||p.dir)*r*1.6,at.y-1);g.stroke();}g.restore();
    }
  }
  const swoosh=R.drawSwoosh;
  R.drawSwoosh=function(g,p,look) {
    if(!state.rendering||state.source?.courtMode==='3d')return swoosh.call(this,g,p,look);
    const F=this.poseCache?.get(p),m=state.view;
    feedback(g,p,m,F,pt=>({x:this.sx(pt[0]),y:this.sy(pt[1]),k:this.sc}),false);
  };
  const player=Y.CourtView3D.prototype.player;
  Y.CourtView3D.prototype.player=function(g,p,m,ghost) {
    const out=player.call(this,g,p,m,ghost);
    if(this.r===R&&!ghost&&state.rendering)feedback(g,p,m,state.rigs.get(p),pt=>this.project(...pt),true);
    return out;
  };
  const interpolate=R.interpolate;
  R.interpolate=function(m,alpha){const v=interpolate.call(this,m,alpha);state.view=v;return v;};
  // Record what was actually painted, including decoys. Hidden shuttles must
  // never give away their position by punching a hole in the touch controls.
  const flatShuttle=R.drawShuttle;
  R.drawShuttle=function(g,s,time){
    if(state.rendering&&!s.hide&&!(s.veil>0)){
      const q=this.screenPoint(s.x,s.y);
      state.shuttles.push({...q,r:Math.max(12,this.sc*this.cam.z*.40+2)});
    }
    return flatShuttle.call(this,g,s,time);
  };
  const spatialShuttle=Y.CourtView3D.prototype.shuttle;
  Y.CourtView3D.prototype.shuttle=function(g,s,...args){
    if(this.r===R&&state.rendering&&!s.hide&&!(s.veil>0)){
      const q=this.project(s.x,s.y,s.z||0);
      const top=this.shuttleTop(clamp(q.x,18,R.W-18));
      if(q.y<top||q.x<14||q.x>R.W-14||q.y>R.H-16)
        state.shuttles.push({x:clamp(q.x,18,R.W-18),y:clamp(q.y,top+9,R.H-20),r:13});
      else state.shuttles.push({x:q.x,y:q.y,r:clamp(q.k*.11,3.8,11.2)*2.4+3});
    }
    return spatialShuttle.call(this,g,s,...args);
  };
  const draw=R.draw;
  R.draw=function(m,o,dt) {
    if(state.source!==m)reset(m);
    state.frame++;state.options.length=0;state.cache.clear();state.rigs.clear();state.shuttles.length=0;state.rendering=true;state.view=m;
    state.feet=state.feet.filter(f=>this.time-f.start<.24);
    try{return draw.call(this,m,o,dt);}finally{state.rendering=false;}
  };
  return state;
};
