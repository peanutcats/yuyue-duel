/* Rounded, articulated character meshes over the shared contact rig. */
(function(G){
  'use strict';
  const Y=G.YY,{clamp,lerp}=Y,TAU=Math.PI*2,V=Y.CourtView3D.prototype;
  const mix=(a,b,u)=>a.map((v,i)=>lerp(v,b[i],u)),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,n)=>a.map(v=>v*n);
  function path(g,pts){g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();}
  V.modelLimb=function(g,a,b,r1,r2,color,outline=true){
    const p=this.project(...a),q=this.project(...b),dx=q.x-p.x,dy=q.y-p.y,L=Math.hypot(dx,dy)||1,nx=-dy/L,ny=dx/L;
    const u=Math.max(.7,p.k*r1),v=Math.max(.6,q.k*r2);
    g.beginPath();g.moveTo(p.x+nx*u,p.y+ny*u);g.lineTo(q.x+nx*v,q.y+ny*v);g.quadraticCurveTo(q.x+dx/L*v,q.y+dy/L*v,q.x-nx*v,q.y-ny*v);g.lineTo(p.x-nx*u,p.y-ny*u);g.quadraticCurveTo(p.x-dx/L*u,p.y-dy/L*u,p.x+nx*u,p.y+ny*u);g.closePath();
    const gradient=g.createLinearGradient(p.x-nx*u,p.y-ny*u,p.x+nx*u,p.y+ny*u);
    gradient.addColorStop(0,Y.shade(color,.92));gradient.addColorStop(.45,color);gradient.addColorStop(.72,Y.shade(color,1.06));gradient.addColorStop(1,Y.shade(color,.95));
    g.fillStyle=gradient;g.fill();if(outline){g.lineWidth=.65;g.strokeStyle='#101b2bba';g.stroke();}
  };
  V.modelChain=function(g,a,j,b,widths,color){const A=this.project(...a),J=this.project(...j),B=this.project(...b);Y.CharacterArt.limb(g,[A.x,A.y],[J.x,J.y],[B.x,B.y],widths.map((v,i)=>v*(i<2?A.k:i===2?J.k:B.k)),color,'#182332b0',.65);};
  V.modelBody=function(g,F,look,art){
    const H=mix(F.H1,F.H2,.5),S=mix(F.S1,F.S2,.5),n=12,rings=[];
    if(look.identity==='pupil'){
      const back=add(mix(H,S,.58),mul(F.forward,-.20));
      this.modelLimb(g,add(back,[0,-.17,0]),add(back,[0,.15,0]),.19,.17,'#e9bb50');
      this.modelLimb(g,add(back,mul(F.forward,-.13)),add(add(back,mul(F.forward,-.13)),[0,-.12,0]),.12,.10,'#65c6b8');
    }
    // Rounded horizontal sections provide a waist, ribcage and sloping shoulder.
    for(const [u,w,d]of [[-.05,.16,.12],[.17,.17,.135],[.66,.235,.14],[.91,.24,.115],[1.05,.125,.085]]){
      const c=mix(H,S,u),width=w*(u<.4?art.waist:art.shoulder)+(look.identity==='basketball'&&u<.8?.045:0);
      rings.push(Array.from({length:n},(_,i)=>{
        const point=add(c,add(mul(F.across,Math.sin(i/n*TAU)*width),mul(F.forward,Math.cos(i/n*TAU)*d*(look.belly?1.2:1))));
        return this.project(...point);
      }));
    }
    const faces=[];
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const pts=[rings[j][i],rings[j][(i+1)%n],rings[j+1][(i+1)%n],rings[j+1][i]],a=(i+.5)/n*TAU;
      let col=Math.sin(a)>.55?look.shirt2:look.shirt;
      if(look.dress&&j>=3)col=look.skin;
      if(look.prison&&j%2===0)col='#33414e';
      faces.push({pts,col:Y.shade(col,.96+.065*Math.cos(a-.7)),d:pts.reduce((s,v)=>s+v.d,0)/4});
    }
    faces.sort((a,b)=>b.d-a.d).forEach(({pts,col})=>{
      g.beginPath();g.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<pts.length;i++)g.lineTo(pts[i].x,pts[i].y);
      g.closePath();g.fillStyle=col;g.fill();
    });
    const front=F.forward[0]*(this.r.mirror?-1:1)<0?1:-1;
    const point=(u,v,offset=0)=>add(mix(H,S,u),add(mul(F.across,v*art.shoulder),mul(F.forward,front*(.148+offset))));
    for(const s of[-1,1]){
      this.polygon(g,[point(.08,s*.13),point(.9,s*.2),point(.8,s*.15),point(.1,s*.09)],look.panel,null);
      this.line(g,point(.1,s*.13,.003),point(.84,s*.19,.003),look.trim,.8);
    }
    this.line(g,point(.06,-.13),point(.06,.13),Y.shade(look.shirt2,.78),1.4);
    this.line(g,point(.95,-.09),point(.83,0),look.trim,1.3);this.line(g,point(.83,0),point(.95,.09),look.trim,1.3);
    if(look.identity==='pupil')this.polygon(g,[point(.98,-.13,.025),point(.83,0,.025),point(.98,.13,.025),point(.72,.03,.025),point(.57,.08,.025),point(.77,-.06,.025)],'#ef5e4e','#a93432');
    // Small tailored folds and hem. No flat square chest panel.
    for(const s of[-1,1])this.line(g,point(.28,s*.07),point(.19,s*.12),Y.shade(look.shirt,.83),.7);
    const center=this.project(...point(.55,0,.015)),right=this.project(...point(.55,.1,.015)),up=this.project(...point(.75,0,.015));
    const sx=Math.hypot(right.x-center.x,right.y-center.y),sy=Math.hypot(up.x-center.x,up.y-center.y);
    g.save();g.translate(center.x,center.y);g.rotate(Math.atan2(right.y-center.y,right.x-center.x));
    if(look.plaid){g.strokeStyle=look.plaid;g.lineWidth=.7;for(let i=-2;i<=2;i++){g.beginPath();g.moveTo(-sx*1.2,i*sy*.35);g.lineTo(sx*1.2,i*sy*.35);g.stroke();}}
    if(!look.prison)Y.CharacterArt.emblem(g,art.motif,0,-sy*.18,Math.max(2,sx*.52),look.trim);
    g.restore();
    // Accessories attach to the torso, following rotation and weight transfer.
    if(['field','tool','badge','office'].includes(art.detail)){
      this.polygon(g,[point(.48,-.13,.025),point(.48,-.04,.025),point(.22,-.04,.025),point(.22,-.13,.025)],art.detail==='field'?'#7c6245':look.shirt2,look.trim,.65);
      this.line(g,point(.43,-.12,.03),point(.43,-.05,.03),'#e3e8df',.7);
      if(art.detail==='tool'||art.detail==='field')for(let i=0;i<2;i++)this.line(g,point(.28,-.11+i*.035,.04),point(.58,-.11+i*.035,.04),i?'#a6c3c6':'#e0ba72',1.15);
    }
    if(art.detail==='office'||art.detail==='coat'){
      this.line(g,point(.95,-.12,.015),point(.08,.14,.015),art.detail==='coat'?'#b5c5cf':'#6b7f8d',1.7);
      if(art.detail==='office')this.polygon(g,[point(.96,0,.035),point(.82,.035,.035),point(.3,.02,.035),point(.24,0,.035),point(.3,-.025,.035),point(.82,-.035,.035)],'#ca8d58',null);
    }
    if(look.whistle){this.line(g,point(.97,-.06,.025),point(.5,0,.03),'#ee8b6e',.7);this.line(g,point(.5,0,.03),point(.97,.06,.025),'#ee8b6e',.7);const q=this.project(...point(.48,0,.04));g.fillStyle='#d6e2e8';g.fillRect(q.x-1.5,q.y-1,3,2.8);}
    if(look.marketTier>=4){for(const s of[-1,1])this.line(g,point(.15,s*.1,.025),point(.85,s*.13,.025),look.marketColor,1.8);}
    if(!look.identity&&look.num){const q=this.project(...point(.3,.015,.025));this.label(g,look.num,q.x,q.y,Math.max(4,q.k*.09),look.panel);}
    if(look.dress){
      // Thin straps follow the chest while the skirt follows the pelvis.
      for(const side of[-1,1])this.line(g,point(1,side*.12,.025),point(.69,side*.16,.025),look.shirt,2.2);
    }
    if(art.detail==='apron')this.polygon(g,[point(.83,-.12,.025),point(.83,.12,.025),point(-.25,.2,.025),point(-.25,-.2,.025)],look.panel,look.trim,.8);
    if(['sash','split','wrap','tape'].includes(art.detail)){this.line(g,point(.92,-.16,.03),point(.2,.15,.03),look.panel,4);this.line(g,point(.87,-.17,.04),point(.15,.14,.04),look.trim,1);}
    if(['bow','star'].includes(art.detail)){
      if(art.detail==='bow'){const q=this.project(...point(.83,0,.04));Y.CharacterArt.butterfly(g,q.x,q.y,q.k*.045,this.time,look.shirt2);}
      else{for(const [u,v]of[[.35,-.07],[.58,.08],[.76,-.08]]){const q=this.project(...point(u,v,.04));Y.CharacterArt.emblem(g,'star',q.x,q.y,q.k*.025,look.trim);}}
    }
    if(art.detail==='tool'){this.line(g,point(.12,-.17,.03),point(.12,.17,.03),'#29473a',3);for(let i=0;i<3;i++)this.line(g,point(.2,-.11+i*.045,.04),point(-.08,-.11+i*.045,.04),i%2?'#a4e7d6':'#e9c17e',1.5);}
    if(art.detail==='circuit')for(const side of[-1,1]){this.line(g,point(.85,side*.15,.025),point(.32,side*.15,.025),look.trim,1);this.line(g,point(.32,side*.15,.025),point(.22,side*.08,.025),look.trim,1);}
  };
  V.modelPelvis=function(g,F,look,art,waist,hem,skirt){
    const center=mix(hem[0],hem[1],.5);
    const half=hem[0].map((v,i)=>v-center[i]);
    const span=axis=>Math.abs(half.reduce((sum,v,i)=>sum+v*axis[i],0));
    const width=Math.max(art.waist*(skirt?.23:.19),span(F.stanceAcross)+.10*art.limb);
    const depth=Math.max(.14,span(F.stanceForward)+.10*art.limb);
    const ring=(c,w,d,i)=>add(c,add(mul(F.stanceAcross,Math.sin(i/12*TAU)*w),mul(F.stanceForward,Math.cos(i/12*TAU)*d)));
    const top=Array.from({length:12},(_,i)=>ring(waist,.173*art.waist,.133,i));
    const lower=Array.from({length:12},(_,i)=>ring(center,width,depth,i));
    const color=look.dress?look.shirt:look.shorts;
    top.map((a,i)=>{
      const j=(i+1)%12,pts=[a,top[j],lower[j],lower[i]];
      return {pts,d:this.project(...mix(a,lower[j],.5)).d,i};
    }).sort((a,b)=>b.d-a.d).forEach(({pts,i})=>{
      this.polygon(g,pts,Y.shade(color,.96+.08*Math.cos(i/12*TAU)),null);
      if(skirt)this.line(g,pts[2],pts[3],look.trim,.65);
    });
  };
  const shoeProfile=[[-.100,0,.132],[-.085,-.054,.137],[-.037,-.067,.14],[.058,-.061,.131],
      [.146,-.073,.088],[.190,-.053,.071],[.211,0,.061],[.193,.048,.069],
      [.145,.072,.086],[.055,.060,.13],[-.04,.067,.14],[-.085,.054,.137]];
  V.modelShoe=function(g,F,K,frame,look,index=0){
    if(look.marketTier===0||look.marketTier===1){
      const f=frame.forward,a=frame.across,pt=(x,y,z)=>add(F,add(mul(f,x),add([0,y,0],mul(a,z))));
      this.modelLimb(g,F,pt(.19,.025,0),.065,.055,look.skin,false);
      if(look.marketTier===1){this.polygon(g,[pt(-.12,.01,-.09),pt(.23,.01,-.09),pt(.23,.01,.09),pt(-.12,.01,.09)],'#826f51','#d1bd8a',1);for(const sign of[-1,1])this.line(g,pt(.05,.09,0),pt(.12,.02,sign*.075),'#efd18a',2);}
      return;
    }
    const baseFront=frame.stanceForward||frame.forward,baseAcross=frame.stanceAcross||frame.across,art=look.shoeArt;
    // Feet follow their own lower-leg lane with a small natural toe-out.
    // Rotate in world space, so front, back and mirrored cameras agree.
    const side=index===0?1:-1,lateral=(F[0]-K[0])*baseAcross[0]+(F[2]-K[2])*baseAcross[2];
    const yaw=clamp(side*.065+lateral*.24,-.17,.17),c=Math.cos(yaw),s=Math.sin(yaw);
    const front=add(mul(baseFront,c),mul(baseAcross,s)),across=add(mul(baseAcross,c),mul(baseFront,-s));
    const roll=frame.footRoll?.[index]||0;
    const sole=(art?.midH||.075)/.075,heel=(art?.heel||.085)-.085;
    const pt=(x,y,z)=>{
      const width=z*(art?.outrigger?1.23:art?.low?.91:1);
      const height=y*(.70+.30*sole)+Math.max(0,-x/.09)*heel*.36;
      return add(F,add(mul(front,x+(x>.1?(art?.toe||0)*.24:0)),[across[0]*width,height+Math.max(0,.14-x)*Math.sin(roll*.20),across[2]*width]));
    };
    // Cross sections from the curved heel through the instep to the toe.
    // Three stacked loops close the outsole, cushion and fabric upper, so
    // the heel remains visible as the camera swings behind the athlete.
    const profile=shoeProfile,n=profile.length,verts=[],faces=[];
    for(const [x,z] of profile)verts.push(pt(x,.005+Math.max(0,x-.14)*.19,z));
    for(const [x,z] of profile)verts.push(pt(x,.039+Math.max(0,x-.14)*.23,z*1.02));
    for(const [x,z,h] of profile)verts.push(pt(x*.91,h,z*.81));
    const material=art?.upper||[look.shoe,Y.shade(look.shoe,.83)];
    const seam='#1b273224',trim=art?.trim||look.outline;
    for(let i=0;i<n;i++){
      const j=(i+1)%n,heel=i<2||i>=10;
      faces.push([[i,j,n+j,n+i],i===0||i===11?look.sole:art?.mid[1]||look.sole,seam]);
      faces.push([[n+i,n+j,2*n+j,2*n+i],heel?art?.accent||look.sole:i===2||i===9?material[1]:material[0],seam]);
    }
    faces.push([profile.map((_,i)=>i+2*n),material[0],seam]);
    // A raised toe can expose the outsole. On a planted foot the bottom
    // face would incorrectly occlude the far side of the upper.
    const [heelPt,edgePt,toePt]=[0,3,6].map(i=>this.project(...verts[i]));
    if((edgePt.x-heelPt.x)*(toePt.y-heelPt.y)<(toePt.x-heelPt.x)*(edgePt.y-heelPt.y))
      faces.push([profile.map((_,i)=>i),art?.out||look.sole,trim]);
    this.mesh(g,verts,faces);
    const towardCamera=this.project(...pt(.16,.07,0)).d<this.project(...pt(-.09,.07,0)).d;
    if(towardCamera){
      for(let i=0;i<3;i++)this.line(g,pt(.02+i*.032,.143-i*.013,-.031),pt(.033+i*.032,.139-i*.013,.031),art?.lace||'#e4eee9',.9);
    }else{
      this.line(g,pt(-.098,.086,-.041),pt(-.098,.086,.041),material[0],1.25);
      this.line(g,pt(-.101,.047,-.044),pt(-.101,.047,.044),trim,.72);
    }
    if(look.marketTier>=3){
      this.modelLimb(g,pt(-.065,.068,0),pt(-.14,.055,0),.048,.035,'#2c3d4f',false);
      this.line(g,pt(-.13,.055,-.035),pt(-.13,.055,.035),'#72deff',1.5);
    }
  };
  V.modelRacket=function(g,F,look,p){
    if(look.marketTier>=5&&Y.MarketArt){
      const q=this.project(...F.headR),w=this.project(...F.W),a=Math.atan2(q.y-w.y,q.x-w.x);
      this.modelLimb(g,F.W,F.headR,.016,.012,look.marketColor,false);
      g.save();g.translate(q.x,q.y);g.rotate(a);g.scale(q.k,-q.k);Y.MarketArt.weaponFace(g,look,this.time,p?.buff?.rocketReady>0?1.25:1);g.restore();return;
    }
    const W=F.W,h=F.headR,axis=F.racketAxis||[1,0,0],art=look.racketArt;
    this.modelLimb(g,add(W,mul(axis,-.035)),add(W,mul(axis,.12)),.024,.02,look.grip,false);
    const throat=add(h,mul(axis,-.17));
    const shaft=art?.shaft?.[0]||look.shaft||'#c0d7dd',start=add(W,mul(axis,.12));
    if(Math.abs(F.flex)>.01){
      const a=this.project(...start),b=this.project(...throat);
      const bow=this.project(...add(mix(start,throat,.5),mul(F.across,.09*F.flex)));
      g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo(bow.x,bow.y,b.x,b.y);
      g.strokeStyle=shaft;g.lineWidth=1.25;g.stroke();
    }else this.line(g,start,throat,shaft,1.1);
    const q=this.project(...h),w=this.project(...throat),a=Math.atan2(q.y-w.y,q.x-w.x),rx=q.k*.13*(art?.headW||1),ry=Math.max(q.k*.045,Math.hypot(q.x-w.x,q.y-w.y));
    g.save();g.translate(q.x,q.y);g.rotate(a-Math.PI/2);g.scale(Math.max(.24,F.face||1)*(1-.15*(F.flex||0)),1);
    const shape=()=>{
      g.beginPath();
      if(art?.poly){
        for(let i=0;i<art.poly;i++){const a=i*TAU/art.poly;g.lineTo(rx*Math.cos(a),ry*Math.sin(a));}
      }else{
        const cap=1.02+(art?.sq||0)*.42;
        g.moveTo(0,-ry);g.bezierCurveTo(rx*cap,-ry,rx*1.12,ry*.5,rx*.55,ry*.9);
        g.quadraticCurveTo(0,ry*1.2,-rx*.55,ry*.9);g.bezierCurveTo(-rx*1.12,ry*.5,-rx*cap,-ry,0,-ry);
      }
      g.closePath();
    };
    shape();g.fillStyle=art?art.accent+'40':'#e9fff70d';g.fill();g.save();g.clip();g.strokeStyle=art?.string||'#dcecebc9';g.lineWidth=.45;g.beginPath();for(let i=-3;i<=3;i++){g.moveTo(i*rx/4,-ry);g.lineTo(i*rx/4,ry);g.moveTo(-rx,i*ry/4);g.lineTo(rx,i*ry/4);}g.stroke();g.restore();
    shape();g.strokeStyle='#13212d';g.lineWidth=2.5;g.stroke();g.strokeStyle=look.racket;g.lineWidth=1.6*(art?.thick||1);g.stroke();g.strokeStyle=look.racket2;g.lineWidth=.8;g.beginPath();g.ellipse(0,-ry*.1,rx*.95,ry*.92,0,Math.PI*1.12,TAU-.3);g.stroke();
    for(const s of[-1,1]){g.fillStyle=art?.accent||look.racket2;g.fillRect(s*rx*.74-1,-ry*.38,2,3);}
    if(art){
      const pulse=clamp(((this.r.gearPulse?.[p?.idx]?.racket?.until||0)-this.r.time)/.45,0,1);
      g.strokeStyle=art.accent;g.lineWidth=1.45+pulse*1.8;
      g.beginPath();g.ellipse(0,0,rx,ry,0,-.68,.68);g.stroke();
      g.beginPath();g.ellipse(0,0,rx,ry,0,Math.PI-.68,Math.PI+.68);g.stroke();
    }
    g.restore();
  };
  V.marketRig=function(g,p,F,look,front=false){
    const tier=look.marketTier;
    if(!(tier>=4))return;
    const H=mix(F.H1,F.H2,.5),at=(x,y,z)=>add(H,add(mul(F.forward,x),add([0,y,0],mul(F.across,z))));
    const suit=Y.MarketArt.themes[4];
    if(front){
      this.polygon(g,[[.14,.03,-.13],[.14,.44,-.16],[.14,.50,.15],[.14,.03,.13]].map(v=>at(...v)),suit.metal,suit.dark,1);
      for(const sign of [-1,1])this.line(g,at(.15,.42,sign*.14),at(.15,.29,0),suit.light,1.5);
      const lamp=this.project(...at(.16,.34,0));
      g.fillStyle=p.cnt?.gearEx?.shield?suit.hot:suit.light;g.beginPath();g.arc(lamp.x,lamp.y,Math.max(1,lamp.k*.025),0,TAU);g.fill();
    }else if(tier>=6){
      const pack=Y.MarketArt.themes[6],burn=!p.onGround,boost=p.buff?.jetHover>0;
      for(const sign of [-1,1]){
        const z=sign*.12,nozzle=at(-.22,.15,z);
        this.modelLimb(g,at(-.18,.52,z),nozzle,.076,.058,pack.metal);
        this.modelLimb(g,at(-.19,.46,z),at(-.20,.37,z),.078,.074,pack.plate);
        if(burn){
          const tip=at(-.25,.15-(boost?.32:.16)*(1+.08*Math.sin(this.time*25)),z);
          this.modelLimb(g,nozzle,tip,.043,.003,pack.light,false);
          this.line(g,nozzle,mix(nozzle,tip,.65),pack.hot,1.5);
        }
      }
    }
  };
  V.strokeTrail=function(g,p,F){
    const list=this.racketTrails[p.idx],sw=p.swing;
    const hit=sw?.contact?.t??sw?.strike3D?.t??Y.C.SW_SWEET;
    const heavy=['smash','kill','halfsmash'].includes(sw?.style),soft=['net','slice','drop','block','tumble'].includes(sw?.style);
    const life=heavy?.105:soft?.052:.076;
    if(sw&&sw.t<(list.at(-1)?.swingT??0))list.length=0;
    while(list.length&&this.time-list[0].t>life)list.shift();
    const prev=list.at(-1);
    if(sw&&!sw.serve&&sw.t>hit*.40&&sw.t<hit+(heavy?.13:.085)&&
        (!prev||this.time-prev.t>=1/120)){
      const rim=add(F.headR,mul(F.racketAxis,.12)),inner=add(F.headR,mul(F.racketAxis,-.12));
      const travel=prev?Math.hypot(...rim.map((n,i)=>n-prev.rim[i])):0;
      if(travel>1.35)list.length=0; // discontinuous replay seek / skill blink
      if(!prev||travel>.008)list.push({rim,inner,t:this.time,swingT:sw.t});
    }
    const fiery=(p.cnt?.circus?.flameBlade||0)>0||(p.cnt?.circus?.dash||0)>0;
    const color=fiery?'#ff8c2e':sw?.q<.4?'#ffad8b':heavy?'#ffcf80':soft?'#c4f1df':'#a2efff';
    g.save();
    const alpha=g.globalAlpha;
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i],fade=clamp(1-(this.time-a.t)/life,0,1);
      g.globalAlpha=alpha*fade*(fiery?.52:heavy?.34:.16);
      this.polygon(g,[a.inner,a.rim,b.rim,b.inner],color);
      g.globalAlpha=alpha*fade*(fiery?.95:.72);
      this.line(g,a.rim,b.rim,fiery?'#ff5224':color,fiery?3.4:heavy?2.1:1.1);
      if((heavy||fiery)&&this.r.quality)this.line(g,a.inner,b.inner,fiery?'#fff7be':'#fffcec',fiery?1.8:.9);
    }
    g.restore();
  };
  V.player=function(g,p,m,ghost=false){
    const alpha=ghost?1:Y.teacherAlpha?.(m,p,this.teacherViewer)??1;
    if(!alpha){this.racketTrails[p.idx]=[];return;}
    const r=this.r,look=r.lookOf(m,p.idx),art=Y.CharacterArt.profile(look),cast=r.characterCasts?.[p.idx];
    const action=ghost?null:Y.CharacterArt.sketchAction(m,p)||(cast?.id!=='suxieben'&&cast?Y.CharacterArt.action(cast.id,r.time-cast.start,cast.stage):null);
    const mechanical=Y.CharacterArt.mechanical(m,p);
    const painting=action?.id==='suxieben',showRacket=!(painting&&action.e>.22&&!p.swing)&&!mechanical;
    const serveReady=!ghost&&m.phase==='serve'&&m.shuttle.held&&m.server===p.idx;
    const pose=Y.courtPose3D(p,m,this.time,{look,art,action,serveReady}),base=this.project(p.x,0,p.z);
    const F=look.identity==='pupil'?Y.pupilPose(pose,p,serveReady,true):pose;
    g.save();g.globalAlpha*=alpha;if(ghost)g.globalAlpha*=ghost==='teacher'?(this.teacherViewer==null||this.teacherViewer===p.idx?.65:1):.4;
    const height=clamp(p.y/1.1,0,1),shadowRadius=base.k*(.48+art.waist*.12+.12*height);
    g.save();g.translate(base.x,base.y);g.scale(1,.34);g.globalAlpha*=1-.43*height;
    const shadow=g.createRadialGradient(0,0,0,0,0,shadowRadius);
    shadow.addColorStop(0,'#06101c85');shadow.addColorStop(1,'#06101c00');
    g.fillStyle=shadow;g.beginPath();g.arc(0,0,shadowRadius,0,TAU);g.fill();g.restore();
    if(!ghost&&r.quality){
      // Ground shadows follow the articulated limbs and lift away during a jump.
      const cast=pt=>this.project(pt[0]-.46*pt[1],.022,pt[2]+.24*pt[1]);
      g.save();g.lineCap=g.lineJoin='round';g.globalAlpha*=.15-.085*height;
      g.strokeStyle=g.fillStyle='#061932';
      g.lineWidth=.121*base.k;g.beginPath();
      for(const chain of [[F.F1,F.K1,F.H1,F.S1,F.E,F.W],[F.F2,F.K2,F.H2,F.S2,F.E2,F.W2]]){
        chain.forEach((pt,i)=>{const q=cast(pt);if(i)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);});
      }
      g.stroke();
      const cap=cast(F.hd),hip=cast(mix(F.H1,F.H2,.5)),neck=cast(F.N);
      g.lineWidth=.255*base.k;g.beginPath();g.moveTo(hip.x,hip.y);g.lineTo(neck.x,neck.y);g.stroke();
      g.beginPath();g.ellipse(cap.x,cap.y,.146*cap.k,.081*cap.k,0,0,TAU);g.fill();g.restore();
    }
    for(const foot of [F.F1,F.F2]){
      if(foot[1]>.24)continue;
      const at=this.project(foot[0],.024,foot[2]);
      g.save();g.globalAlpha*=.48*(1-foot[1]/.24);g.fillStyle='#06182a';
      g.beginPath();g.ellipse(at.x,at.y,.114*at.k,.041*at.k,0,0,TAU);g.fill();g.restore();
    }
    if(!ghost&&showRacket)this.strokeTrail(g,p,F);
    this.marketRig(g,p,F,look);
    const hip=mix(F.H1,F.H2,.5),shoulder=mix(F.S1,F.S2,.5),waist=mix(hip,shoulder,.18);
    const skirt=look.dress||look.skirt||art.detail==='bow'||art.detail==='star';
    const ankleHeight=look.marketTier===0?.045:look.marketTier===1?.07:.12;
    const legs=[0,1].map(index=>{
      const suffix=index+1,foot=F['F'+suffix];
      return {h:mix(waist,F['H'+suffix],.68),k:F['K'+suffix],f:foot,ankle:add(foot,[0,ankleHeight,0]),index};
    });
    const hem=legs.map(l=>mix(l.h,l.k,skirt?.54:.43));
    const leg=(l,back)=>{
      const {h,k,f,ankle,index}=l,shade=c=>back?Y.shade(c,.88):c;
      this.modelChain(g,h,k,ankle,[.084,.098,.055,.072,.038].map(v=>v*art.limb),shade(look.stockings||look.skin));
      this.modelLimb(g,mix(k,ankle,.65),ankle,.049,.043,shade(look.sock));
      this.modelShoe(g,f,k,F,look,index);
      if(!skirt){
        this.modelLimb(g,h,mix(h,k,.49),.11*art.waist,.095*art.limb,back?look.shorts2:look.shorts);
        this.line(g,mix(h,k,.18),mix(h,k,.48),look.stripe,1);
      }
    };
    const arm=(S,E,W,back)=>{this.modelChain(g,S,E,W,[.064,.074,.041,.055,.034].map(v=>v*art.limb),back?look.skin2:look.skin);if(!look.tank)this.modelLimb(g,S,mix(S,E,.43),.077*art.shoulder,.064*art.limb,back?look.shirt2:look.shirt);this.modelLimb(g,mix(E,W,.79),mix(E,W,.94),.044,.041,look.wrist);};
    const hand=a=>{const e=this.project(...a.e),w=this.project(...a.w),h=this.project(...F.headR);g.save();g.translate(w.x,w.y);g.scale(w.k,w.k);Y.CharacterArt.hand(g,[(e.x-w.x)/w.k,(e.y-w.y)/w.k],[0,0],look,a.main?{gesture:'grip',angle:Math.atan2(h.y-w.y,h.x-w.x)}:'relaxed');g.restore();};
    const bodyDepth=this.project(...shoulder).d;
    const arms=[{s:mix(shoulder,F.S1,.78),e:F.E,w:F.W,main:true},{s:mix(shoulder,F.S2,.78),e:F.E2,w:F.W2,main:false}];
    const paintedBack=r.modelAngle!=null?Math.cos(r.modelAngle)<0:p.dir*(r.mirror?-1:1)*Math.cos(F.diveYaw??F.spinAngle??0)>0;
    const project=point=>this.project(...point);
    const projected={
      H1:project(legs[0].h),H2:project(legs[1].h),K1:project(legs[0].k),K2:project(legs[1].k),
      F1:project(legs[0].ankle),F2:project(legs[1].ankle),waist:project(waist),hem:hem.map(project),
      S1:project(arms[0].s),S2:project(arms[1].s),E:project(F.E),E2:project(F.E2),W:project(F.W),W2:project(F.W2),N:project(F.N),hd:project(F.hd),
    };
    const spinning=mechanical?.spin&&!ghost;
    const spinBehind=spinning&&look.forge&&projected.W.d>bodyDepth;
    const paintSpin=()=>Y.SkillFX.spinRacket(g,p,mechanical.entity,F.W,(...v)=>this.project(...v),
      mechanical.spatial,look.forge,projected.hd,r.quality&&!r.reducedEffects);
    if(look.forge&&!ghost&&p.buff?.overclock>0){
      const q=this.project(p.x,p.y+.94,p.z);
      q.x-=(r.mirror?-1:1)*p.dir*q.k*.59;
      Y.ForgeArt.overdrive(g,q,p.buff.overclock,m.time,r.quality&&!r.reducedEffects);
    }
    // Respect wrist depth in both follow and orbit views. The back and
    // shoulders occlude a racket held on the far side of the body.
    if(spinBehind)paintSpin();
    const drawRacketAndGrip=()=>{
      if(showRacket){
        this.modelRacket(g,F,look,p);
        if(!ghost&&Y.clubInkReady?.(m,p)){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.inkRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2);}
        if(!ghost&&(p.cnt?.circus?.flameBlade||0)>0){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.circusFlameRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2,r.quality!==0&&!r.reducedEffects);}
      }
      Y.CharacterSprites.grip(g,look,this.project(...F.W),this.project(...F.headR));
    };
    const racketDepth=(project(F.W).d+project(F.headR).d)*.5;
    const racketBehind=paintedBack&&racketDepth>bodyDepth+.05;
    const lateralShoes=Math.abs(Math.sin(F.spinAngle||0))>.55;
    const painted=Y.CharacterSprites?.drawRig(g,look,projected,{
      back:paintedBack,serveReady,quality:r.quality,focus:!!p.swing,torsoYaw:F.torsoYaw,
      time:this.time,vx:p.vx||0,vy:p.vy||0,vz:(p.vz||0)*(r.mirror?-1:1),dir:p.dir||1,
      lateralShoes,diveWeight:F.diveWeight||0,
      footRoll:F.footRoll,
      racketBehind,
      drawRacket:drawRacketAndGrip,
      shoe:look.shoeArt||look.marketTier>=0?index=>{
        const l=legs[index];this.modelShoe(g,l.f,l.k,F,look,index);
      }:null,
    });
    if(!painted){
      legs.sort((a,b)=>project(b.k).d-project(a.k).d).forEach((l,i)=>leg(l,i===0));
      for(const a of arms)if(project(a.e).d>bodyDepth){arm(a.s,a.e,a.w,true);if(!a.main)hand(a);}
      if(racketBehind){
        if(showRacket){
        this.modelRacket(g,F,look,p);
        if(!ghost&&Y.clubInkReady?.(m,p)){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.inkRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2);}
        if(!ghost&&(p.cnt?.circus?.flameBlade||0)>0){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.circusFlameRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2,r.quality!==0&&!r.reducedEffects);}
        }
        hand(arms[0]);
      }
      this.modelPelvis(g,F,look,art,waist,skirt?hem:hem.map(q=>mix(waist,q,.62)),skirt);
      this.modelLimb(g,mix(shoulder,F.N,.12),F.hd,.055,.048,look.skin2,false);
      this.modelBody(g,F,look,art);this.marketRig(g,p,F,look,true);
      const hp=this.project(F.hd[0],F.hd[1]+Y.CharacterArt.style.headLift,F.hd[2]),scale=hp.k*Y.CharacterArt.style.head3D*(1+(art.head-1)*.3)*Y.CharacterArt.headScale(look);
      g.save();g.translate(hp.x,hp.y);g.rotate(clamp(F.torsoYaw*.09,-.12,.12)+(action?.id==='liubai'?-.22*action.e:0));g.scale(scale,scale);Y.CharacterArt.head(g,look,{back:paintedBack,turn:F.torsoYaw,time:this.time,focus:!!p.swing,gaze:Y.clubHintHidden?.(m,p.idx)?0:clamp((m.shuttle.z-p.z)*.2,-1,1),quality:r.quality});g.restore();
      for(const a of arms)if(project(a.e).d<=bodyDepth){arm(a.s,a.e,a.w,false);if(!a.main)hand(a);}
      if(!racketBehind){
        if(showRacket){
          this.modelRacket(g,F,look,p);
          if(!ghost&&Y.clubInkReady?.(m,p)){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.inkRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2);}
          if(!ghost&&(p.cnt?.circus?.flameBlade||0)>0){const q=this.project(...F.headR),w=this.project(...F.W);Y.SkillFX?.circusFlameRacket?.(g,q.x,q.y,q.k/42,this.time,Math.atan2(q.y-w.y,q.x-w.x)-Math.PI/2,r.quality!==0&&!r.reducedEffects);}
        }
        hand(arms[0]);
      }
    }
    if(spinning&&!spinBehind)paintSpin();
    if(painting)Y.SkillFX.sketchHands(g,projected.W2,projected.W,action,!p.swing);
    if(look.prison){
      const chain=(a,b,sag)=>{let prev;for(let i=0;i<=10;i++){const u=i/10,q=mix(a,b,u);q[1]-=Math.sin(Math.PI*u)*sag;if(prev)this.line(g,prev,q,i%2?'#7b8899':'#e4ecf3',i%2?1.5:2.2);prev=q;}};
      for(const [a,b]of[[F.E,F.W],[F.E2,F.W2],[F.K1,F.F1],[F.K2,F.F2]])this.modelLimb(g,mix(a,b,.78),mix(a,b,.94),.063,.063,'#9caab6');
      chain(mix(F.E,F.W,.9),mix(F.E2,F.W2,.9),.12);
      const ball=add(F.F2,mul(F.forward,-.33));ball[1]+=.08;chain(mix(F.K2,F.F2,.9),ball,.055);const q=this.project(...ball);g.fillStyle='#697684';g.strokeStyle='#1b2939';g.lineWidth=1;g.beginPath();g.arc(q.x,q.y,q.k*.09,0,TAU);g.fill();g.stroke();
    }
    if(art.detail==='knee'){const q=this.project(...mix(F.K1,F.F1,.12));g.save();g.translate(q.x,q.y);g.rotate(-.3);g.fillStyle='#e6ccb1';Y.rr(g,-q.k*.038,-q.k*.025,q.k*.076,q.k*.05,.9);g.fill();g.fillStyle='#bb977b';g.fillRect(-.5,-.7,1,1.4);g.restore();}
    if(art.detail==='tape')this.modelLimb(g,mix(F.S1,F.E,.65),mix(F.S1,F.E,.8),.049,.046,'#d1e7db');
    // A thin team marker stays on the ground; clothing carries character identity.
    if(!ghost||ghost==='teacher'&&this.teacherViewer!==p.idx)this.ring(g,p.x,p.z,.35,p.idx?'#80c5dc':'#efc57c',.36);
    g.restore();
  };
  V.drawCastEffects=function(g,m,dt){
    const s=m.shuttle;if(s.live&&s.silkShot&&!Y.clubHintHidden?.(m,this.r.mirror?1:0)){const q=this.project(s.x,s.y+.2,s.z);Y.CharacterArt.butterfly(g,q.x,q.y,q.k*.1,this.time);}
    for(const fx of this.skillBursts){
      fx.t-=dt;const p=m.players[fx.p];if(!p||Y.teacherAlpha?.(m,p,this.teacherViewer)===0)continue;
      const c=Y.SKILLS[fx.id]?.color||'#c9eff6',age=fx.life-fx.t,u=clamp(age/fx.life,0,1),kind=Y.CharacterArt.family(fx.id),d=p.dir;
      const source=[p.x,p.y+.9,p.z],f=(x,y,z)=>[p.x+d*x,p.y+y,p.z+z];
      g.save();g.globalAlpha*=Math.sin(Math.PI*u)*.65;
      if(kind==='sweep'||kind==='leap'){
        for(let j=0;j<2;j++){const pts=Array.from({length:18},(_,i)=>{const a=(-.8+i/17*2.9)+u*.9;return f(Math.cos(a)*(.5+u*.8),.05+j*.1,Math.sin(a)*(.5+u*.8));});for(let i=1;i<pts.length;i++)this.line(g,pts[i-1],pts[i],c,j?1:2);}
      }else if(kind==='summon'){
        for(let i=0;i<(this.r.quality?6:3);i++){const a=i/6*TAU+u*1.5;const q=f(Math.cos(a)*(.4+u*.4),.75+u*.8,Math.sin(a)*(.4+u*.4));this.line(g,source,q,c,1);const s=this.project(...q);g.fillStyle='#edfaff';g.beginPath();g.arc(s.x,s.y,1.5,0,TAU);g.fill();}
      }else if(kind==='place'){
        for(const s of[-1,1]){this.line(g,f(.4,.12,s*.2),f(.4+u*.5,.12,s*.45),c,1.5);this.line(g,f(.4+u*.5,.12,s*.45),f(.4+u*.5,.45,s*.45),c,1.5);}
      }else if(kind==='reach'){
        for(let i=0;i<3;i++)this.line(g,f(.2+i*.16,.95,-.17),f(.6+u*.6+i*.16,1.15,.15),c,1.3);
      }else{
        const q=this.project(...f(.25,1.45,0)),s=q.k*.23;g.strokeStyle=c;g.lineWidth=1.3;g.beginPath();for(const sign of[-1,1]){g.moveTo(q.x+sign*s,q.y-s*.5);g.lineTo(q.x+sign*s,q.y+s*.5);g.moveTo(q.x+sign*s,q.y);g.lineTo(q.x+sign*s*.65,q.y);}g.stroke();
      }g.restore();
    }this.skillBursts=this.skillBursts.filter(f=>f.t>0);
  };
  const legacyDevice=V.device;
  V.device=function(g,e,m,bite){
    const k=e.k;
    if(k==='circusGlobe'){Y.SkillFX?.drawCircusGlobe?.(g,e,m,(...v)=>this.project(...v),clamp(this.r.H/480,.75,1.2),this.r.quality!==0&&!this.r.reducedEffects);return;}
    if(k==='circusHoop'){Y.SkillFX?.drawCircusHoop?.(g,e,m,(...v)=>this.project(...v),clamp(this.r.H/480,.75,1.2),this.r.quality!==0&&!this.r.reducedEffects,'full');return;}
    if(['teacherPlan','teacherMist','teacherTurn'].includes(k))return;
    const color=Y.SKILLS[e.sid||({board:'fanshe',pane:'shuangji',gate:'xingmen',moon:'yueliang',pole:'shensuo',yoyo:'youyou',wind:'fengkou',ribbon:'hongxian',vine:'dangteng'}[k])]?.color||'#abdfdb';
    const x=e.x,y=e.y||0,z=e.z||0,age=e.age||0;
    if(k==='pane'&&e.ground){
      Y.SkillFX?.icePatch(g,e,(...v)=>this.project(...v),this.time,this.r.quality);
      const q=this.project(x,.45,z);this.label(g,'冻结窗格 · '+Math.ceil(e.t)+'s',q.x,q.y,10,'#c4f6ff');return;
    }
    if(k==='replace'){const q=this.project(x,y,z);Y.SkillFX?.rewriteTag(g,e,q.x,Math.max(this.r.H*.25+12,q.y),clamp(q.k/42,.75,1.1),m.phase!=='rally');return;}
    if(k==='officeFold'){const q=this.project(x,y,z);Y.SkillFX?.officeFold(g,e,q.x,q.y,clamp(q.k/38,.8,1.3));return;}
    if(k==='iceSkid'){
      g.save();g.globalAlpha*=clamp(e.t/.4,0,1);
      for(const sign of[-1,1]){
        this.line(g,[x,.04,z+sign*.11],[x-e.vx*.15,.04,z-e.vz*.15+sign*.11],'rgba(140,226,255,0.55)',3.2);
        this.line(g,[x,.042,z+sign*.11],[x-e.vx*.15,.042,z-e.vz*.15+sign*.11],'#f4feff',1.4);
      }g.restore();return;
    }
    if(k==='replaceHit'){const q=this.project(x,y,z);g.save();g.globalAlpha*=clamp(e.t/.4,0,1);this.label(g,'替换 → '+e.to,q.x,q.y-8,12,'#9cffe5');g.restore();return;}
    if(k==='atelier'){
      const q=this.project(x,y,z);
      if(e.sid==='youyou'&&this.r.lookOf(m,e.o)?.forge){
        Y.ForgeArt.clutch(g,q,e,this.r.quality&&!this.r.reducedEffects);
        return;
      }
      if(e.lift){Y.SkillFX.ribbonLift(g,q.x,q.y,q.k,age);return;}
      if(e.sid==='jiewang'&&!e.burst)return;
      Y.CharacterArt.burst(g,q.x,q.y,q.k*.8,age,e.sid,this.r.quality);
      if(this.r.lookOf(m,e.o)?.vibe&&Y.VibeArt){
        const u=clamp(age/.42,0,1),k=q.k;
        g.save();g.globalAlpha*=(1-u)*.9;
        this.ring(g,e.x,e.z||0,.22+.56*u,'#ff4fd8',(1-u)*.8,.02);
        this.ring(g,e.x,e.z||0,.16+.4*u,'#5ef2ff',(1-u)*.66,.02);
        Y.VibeArt.wave(g,q.x,q.y-k*.48,k*.32,this.time,(1-u)*.82,'#5ef2ff');
        for(let i=0;i<4;i++){
          const a=i*TAU/4+age*1.8,sr=k*(.35+.45*u);
          const rp=this.project(e.x+Math.cos(a)*sr,e.y+.92+Math.sin(Math.PI*u)*.36,(e.z||0)+Math.sin(a)*sr*.72);
          Y.VibeArt.shard(g,rp.x,rp.y,k*.12*(1-u*.35),a+age*2,(1-u)*.74,i%2?'#5ef2ff':'#ff4fd8');
        }
        Y.VibeArt.glint(g,q.x-k*.8,q.y-k*.08,k*.11*(1-u),'#e9fcff');
        g.restore();
      }
      if(e.sid==='tangqiu'&&e.to!=null){const to=this.project(e.to,.12,e.toZ||0);g.save();g.globalAlpha*=clamp(e.t/.3,0,1)*.7;Y.CharacterArt.ribbon(g,[q.x,q.y],[to.x,to.y],this.time,q.k*.045);g.restore();}return;
    }
    if(k==='bow'){const q=this.project(x,y,z);
      if(this.r.lookOf(m,e.o)?.vibe&&Y.VibeArt){
        Y.VibeArt.bow(g,q.x,q.y,q.k*.14,Math.sin(this.time*4+(e.id||0))*.18,'#ff4fd8');
        Y.VibeArt.glint(g,q.x+q.k*.12,q.y-q.k*.13,q.k*.045,'#e9fcff');
      }else Y.CharacterArt.butterfly(g,q.x,q.y,q.k*.14,this.time);return;}
    if(k==='pole'||k==='yoyo'){
      const owner=m.players[e.o],r=this.r,look=r.lookOf(m,e.o),cast=r.characterCasts?.[e.o];
      const action=cast?Y.CharacterArt.action(cast.id,r.time-cast.start,cast.stage):null;
      const rig=Y.courtPose3D(owner,m,this.time,{look,art:Y.CharacterArt.profile(look),action});
      const pole=k==='pole',start=pole?rig.W:rig.W2;
      const end=pole?(Y.CharacterArt.mechanical(m,owner)?.head||[x,y,z]):[x,y,z];
      const a=this.project(...start),b=this.project(...end);
      if(look.forge){
        const paint=pole?Y.ForgeArt.pole:Y.ForgeArt.wheel;
        paint(g,a,b,this.project(...rig.hd),e,m.time,r.quality&&!r.reducedEffects);
      }else if(pole){
        const l=Math.hypot(x-start[0],y-start[1],z-start[2]);
        this.modelLimb(g,start,end,.022,.014,'#a5d5c0',false);
        for(let i=1;i<Math.min(7,Math.ceil(l/.4));i++){const t=i/Math.min(7,Math.ceil(l/.4));this.modelLimb(g,mix(start,end,t-.012),mix(start,end,t+.012),.027,.027,'#e6f3d9',false);}
        const q=b;g.save();g.translate(q.x,q.y);g.rotate(Math.sin(age*6)*.18);g.fillStyle='#c5ffe61a';g.strokeStyle=color;g.lineWidth=2;g.beginPath();g.ellipse(0,0,q.k*.16,q.k*.22,0,0,TAU);g.fill();g.stroke();g.lineWidth=.6;g.strokeStyle='#f0fff3aa';g.beginPath();for(let i=-2;i<=2;i++){g.moveTo(i*q.k*.045,-q.k*.19);g.lineTo(i*q.k*.045,q.k*.19);g.moveTo(-q.k*.13,i*q.k*.05);g.lineTo(q.k*.13,i*q.k*.05);}g.stroke();g.restore();
      }else{
        g.save();g.strokeStyle=e.ph===3?'#ffe3a2':'#b8dfd0';g.lineWidth=e.ph===3?1.6:1;g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+(e.ph===3?0:b.k*.17),b.x,b.y);g.stroke();Y.CharacterArt.flywheel(g,b.x,b.y,b.k*.28,e.spin||age*14,e.ph,e.charge||0);g.restore();
      }
      if(!pole&&e.ph===3)this.label(g,'金窗 · 再按弹射',b.x,b.y-b.k*.55,10,'#ffe7ab');
      return;
    }
    if(k==='ribbon'){
      const owner=m.players[e.o],a=this.project(owner.x,owner.y+1.45,owner.z),b=this.project(x,y,z);
      Y.CharacterArt.ribbon(g,[a.x,a.y],[b.x,b.y],this.time,b.k*.045);Y.CharacterArt.butterfly(g,b.x,b.y,b.k*.13,this.time);return;
    }
    if(['vineNet','vineSnap','cloudRest'].includes(k)){Y.SkillFX?.balanceCourt(g,e,m,(...v)=>this.project(...v),this.time);return;}
    if(k.startsWith('geo')){Y.SkillFX?.geometry(g,e,m,(...v)=>this.project(...v),this.time);return;}
    if(['board','pane'].includes(k)){
      const h=k==='pane'?(e.half||.62):.48,w=k==='pane'?.55:.48,pt=(dy,dz,dx=0)=>[x+dx,y+dy,z+dz];
      if(k==='board'){
        g.save();g.globalAlpha*=Y.serveDeviceOpacity(m,e);
        if(e.slide>0)this.line(g,[x,y,z],[e.toX,e.toY,e.toZ],'#ffe3a090',1.5);
        const owner=m.players[e.o],prep=m.ents.some(q=>q.k==='geometryPrep'&&q.o===e.o);
        if(prep)this.line(g,[x,y,z],[owner.x+owner.dir*.5,owner.y+1.9,owner.z],'#ffe3a060',1);
        const q=this.project(x,y,z),hot=e.hitT==null?0:clamp(1-(m.time-e.hitT)/.5,0,1);
        if(Y.SkillFX?.prism)Y.SkillFX.prism(g,q.x,q.y,q.k,q.k*.34,e,this.time,hot,null,e.n||0,2);
        if(e.n>0&&e.age>=e.warm&&!e.slide){const lbl=this.project(x,y+.72,z);this.label(g,prep?'接力待命':'反射 ×'+e.n,lbl.x,lbl.y,10,'#ffe3a0');}
        g.restore();return;
      }
      g.save();g.globalAlpha*=Math.min(1,age/(e.warm||.35));
      this.polygon(g,[pt(-h,-w),pt(h,-w),pt(h,w),pt(-h,w)],'rgba(182,238,255,0.28)','#d6f8ff',1.6);
      this.polygon(g,[pt(-h,w),pt(h,w),pt(h,w,.07),pt(-h,w,.07)],'rgba(160,224,255,0.52)','#d6f8ff',.9);
      this.polygon(g,[pt(h*.25,-w),pt(h,-w),pt(h,-w*.15),pt(-h*.2,w)],'rgba(255,255,255,0.20)');
      for(const u of[-.5,0,.5])this.line(g,pt(h*u,-w),pt(h*u,w),'rgba(220,248,255,0.45)',.65);
      for(const u of[-.5,0,.5])this.line(g,pt(-h,w*u),pt(h,w*u),'rgba(220,248,255,0.45)',.65);
      for(const a of[0,Math.PI/3,Math.PI*2/3]){const p=this.project(x,y,z),r=p.k*.18;g.strokeStyle='#f2ffff';g.lineWidth=1.1;g.beginPath();g.moveTo(p.x-Math.cos(a)*r,p.y-Math.sin(a)*r);g.lineTo(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);g.stroke();}
      g.restore();return;
    }
    if(k==='ribbon'||k==='vine'){
      const owner=m.players[e.o],a=k==='vine'?[x,y,z]:[owner.x,owner.y+1.45,owner.z],b=k==='vine'?[owner.x,owner.y+1.85,owner.z]:[x,y,z];let prev=a;
      for(let i=1;i<=16;i++){const u=i/16,q=mix(a,b,u);q[2]+=Math.sin(u*TAU+this.time*5)*Math.sin(u*Math.PI)*.07;this.line(g,prev,q,k==='ribbon'?'#f6b5d4':'#81b681',k==='ribbon'?2.5:2);prev=q;if(k==='vine'&&i%3===0){const p=this.project(...q);g.save();g.translate(p.x,p.y);g.rotate(i*.6);g.fillStyle='#72b480';g.beginPath();g.ellipse(3,0,4,1.7,-.6,0,TAU);g.fill();g.restore();}}
      return;
    }
    legacyDevice.call(this,g,e,m,bite);
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
