/* 齿轮之心 · shared court-space art. All inputs are projected joints or
 * projected contact points. A draw never changes the match or its RNG. */
(function(G){
  'use strict';
  const Y=G.YY, tau=Math.PI*2, gold='#ffbf65', aqua='#58f4ec', ice='#e4ffff', dark='#142333';
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const cycle=v=>v-Math.floor(v);
  function arc(g,x,y,r,c,w,start=0,end=tau){
    if(!(r>0))return;
    g.beginPath();g.arc(x,y,r,start,end);g.lineWidth=w;g.strokeStyle=c;g.stroke();
  }
  function line(g,x,y,X,Z,c,w){
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Z);g.strokeStyle=c;g.lineWidth=w;g.stroke();
  }
  function brass(g,x,y,X,Z){
    const fill=g.createLinearGradient(x,y,X,Z);
    for(const [u,c] of [[0,'#6f371b'],[.23,'#eb9744'],[.44,'#fff6c0'],[.6,'#efa441'],[.85,'#90472b'],[1,'#fac879']])fill.addColorStop(u,c);
    return fill;
  }
  function halo(g,x,y,r,warm=false){
    if(!(r>0))return;
    const glow=g.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,warm?'#ffe5989c':'#c6fffaad');
    glow.addColorStop(.34,warm?'#ff9f3d56':'#12e7dc66');
    glow.addColorStop(1,warm?'#ef613100':'#14dada00');
    g.save();g.globalCompositeOperation='lighter';g.fillStyle=glow;g.fillRect(x-r,y-r,2*r,2*r);g.restore();
  }
  function glint(g,x,y,r,warm){
    const col=warm?'#ffe795':ice;
    g.fillStyle=col;g.beginPath();
    g.moveTo(x-r,y);g.lineTo(x-r*.2,y-r*.16);g.lineTo(x,y-r*1.32);g.lineTo(x+r*.19,y-r*.16);
    g.lineTo(x+r,y);g.lineTo(x+r*.19,y+r*.16);g.lineTo(x,y+r*1.32);g.lineTo(x-r*.2,y+r*.16);g.closePath();g.fill();
  }
  // The same analytical phase is sampled at 30, 60 or 120 Hz, including
  // scrubbed replays. Do not create timers or per-particle Canvas objects.
  function sparks(g,x,y,k,t,angle,count,spread,heat=0){
    const a0=g.globalAlpha;
    for(let i=0;i<count;i++){
      const u=cycle(t*(1.8+(i%3)*.33)+i*.61803),a=angle+Math.sin(i*5.73+1.6)*spread;
      const r=k*(.17+(.26+.095*(i%3)+heat*.15)*u*(2-u)),dx=Math.cos(a),dy=Math.sin(a);
      const X=x+dx*r,Z=y+dy*r+k*.105*u*u,tail=k*(.026+.12*(1-u))*(i%2?.57:1);
      g.globalAlpha=a0*Math.sin(u*Math.PI)*(.72+heat*.22);
      line(g,X,Z,X-dx*tail,Z-dy*tail,i%3?gold:aqua,Math.max(.75,k*.021));
      if(!(i%4))glint(g,X,Z,k*.042*(1-u*.52),i%3);
    }
    g.globalAlpha=a0;
  }
  function core(g,x,y,r,t,fine){
    if(r<1)return;
    if(r>=5)Y.SkillIcons.cog(g,x,y,r,t);
    else {arc(g,x,y,r*.69,dark,r*.68);arc(g,x,y,r*.81,gold,r*.28);}
    arc(g,x,y,r*.27,aqua,r*.38);
    if(fine){halo(g,x,y,r*.95);glint(g,x-r*.16,y-r*.16,r*.27);}
  }
  function face(g,p,ang,t,hot,fine,warm=false){
    const k=p.k,col=warm?gold:aqua;
    g.save();g.translate(p.x,p.y);g.rotate(ang);
    if(fine)halo(g,0,0,k*(.335+.1*hot),warm);
    g.beginPath();g.ellipse(0,0,k*.18,k*.134,0,0,tau);
    g.fillStyle=warm?'#c572374a':'#085d786b';g.fill();
    g.strokeStyle=dark;g.lineWidth=Math.max(2.1,k*.065);g.stroke();
    g.strokeStyle=brass(g,0,-.17*k,0,.17*k);g.lineWidth=Math.max(1.55,k*.045);g.stroke();
    g.save();g.clip();g.lineWidth=Math.max(.48,k*.008);g.strokeStyle='#ecfffa9c';g.beginPath();
    for(let j=-2;j<=2;j++){
      g.moveTo(-k*.19,j*k*.052);g.lineTo(k*.19,j*k*.052);
      g.moveTo(j*k*.06,-k*.15);g.lineTo(j*k*.06,k*.15);
    }
    g.stroke();g.restore();
    g.lineWidth=Math.max(1,k*.025);g.strokeStyle=hot>.4?ice:col;
    for(let j=0;j<2;j++){
      const a=j*Math.PI+t*2;
      g.beginPath();g.ellipse(0,0,k*.174,k*.13,0,a,a+1.67);g.stroke();
    }
    if(fine){
      const a=-.65+Math.sin(t*6)*.55;
      glint(g,Math.cos(a)*k*.18,Math.sin(a)*k*.135,k*(.047+.04*hot),true);
    }
    g.restore();
  }
  // Hide the part of a trailing shaft occluded by the athlete. A reversed
  // contour works on Canvas versions without an even-odd fill mode.
  function behindHead(g,head){
    if(!head||!Number.isFinite(head.x+head.y+head.k))return;
    g.beginPath();g.rect(head.x-8192,head.y-8192,16384,16384);
    g.moveTo(head.x+head.k*.182,head.y-head.k*.016);
    g.ellipse(head.x,head.y-head.k*.016,head.k*.182,head.k*.213,0,0,tau,true);
    g.clip();
  }
  function pole(g,hand,tip,head,e,now,fine){
    const dx=tip.x-hand.x,dy=tip.y-hand.y,L=Math.hypot(dx,dy),k=tip.k;
    if(!Number.isFinite(L+k)||k<=0)return;
    const a=Math.atan2(dy,dx),age=e.age||0,hit=e.impact?clamp(1-(now-e.impact.t)/.24):0;
    const start=Math.min(L,hand.k*.047),end=L-k*.17,n=clamp(Math.floor((end-start)/(k*.42)),1,5);
    g.save();behindHead(g,head);g.lineCap='round';
    if(end>start){
      g.save();g.translate(hand.x,hand.y);g.rotate(a);
      const w=clamp((hand.k+k)*.031,1.6,6.6);
      if(fine)line(g,start,0,end,0,'#4cfbe62c',w*2.5);
      for(let i=0;i<n;i++){
        const x=start+(end-start)*i/n,X=start+(end-start)*(i+1)/n,th=w*(1-.48*i/n);
        line(g,x,0,X,0,dark,th+1.6);
        line(g,x,0,X,0,brass(g,x,-th*.55,x,th*.55),th);
        if(i){
          line(g,x,-th*.89,x,th*.89,'#483525',th*1.18);
          line(g,x,-th*.75,x,th*.75,aqua,Math.max(1.1,th*.54));
        }
      }
      if(fine&&L>k*.6){
        const u=cycle(age*1.95),front=start+(end-start)*(e.ph===2?1-u:u);
        for(let i=0;i<2;i++){
          const side=i?1:-1;
          g.save();g.globalAlpha*=Math.sin(u*Math.PI);
          line(g,clamp(front-(e.ph===2?-1:1)*k*.35,start,end),side*w,front,side*w,ice,1);
          glint(g,front,side*w,w*.94,false);g.restore();
        }
      }
      g.restore();
      if(end-start>k*.35)core(g,tip.x-Math.cos(a)*k*.226,tip.y-Math.sin(a)*k*.226,k*.087,age*6,fine);
    }
    face(g,tip,a,age,hit,fine);
    if(fine&&L>k*.55)sparks(g,tip.x,tip.y,k,age,a+Math.PI,hit?12:6,hit?2.8:.52,hit);
    if(hit)arc(g,tip.x,tip.y,k*(.22+.33*(1-hit)),'#ffe790',Math.max(.7,k*.036)*hit,a-1.05,a+1.05);
    g.restore();
  }
  function wheel(g,hand,tip,head,e,now,fine){
    const dx=tip.x-hand.x,dy=tip.y-hand.y,L=Math.hypot(dx,dy),k=tip.k;
    if(!Number.isFinite(L+k)||k<=0)return;
    const carry=e.ph===3,returning=e.ph>=2,t=e.age||0,spin=e.spin??t*12;
    const reel=e.k==='reel',sag=reel&&returning?0:Math.min(L*.13,k*(carry?.025:.17)),r=k*clamp(L/k*.48,.095,reel?.13:.255);
    g.save();behindHead(g,head);g.lineCap='round';
    if(L>r+hand.k*.065){
      const mx=hand.x+dx*.5,my=hand.y+dy*.5+sag;
      g.beginPath();g.moveTo(hand.x,hand.y);g.quadraticCurveTo(mx,my,tip.x,tip.y);
      g.lineWidth=clamp(k*.057,1.8,reel?2.4:5);g.strokeStyle='#183746';g.stroke();
      g.lineWidth=clamp(k*.025,.85,reel?1.25:2);g.strokeStyle=carry||reel&&returning?gold:aqua;g.stroke();
      const n=clamp(Math.round(L/k*5),2,reel?5:fine?20:6);
      for(let i=0;i<n;i++){
        const u=cycle(i/n+(returning?-1:1)*t*.78);
        if(u*L<hand.k*.075||(1-u)*L<r)continue;
        const x=hand.x+dx*u,y=hand.y+dy*u+2*u*(1-u)*sag;
        g.beginPath();g.ellipse(x,y,k*.049,k*.022,Math.atan2(dy+2*sag*(1-2*u),dx),0,tau);
        g.strokeStyle=i%2?gold:ice;g.lineWidth=1;g.stroke();
      }
    }
    if(fine)halo(g,tip.x,tip.y,r*1.95,carry);
    for(let i=0;i<3;i++){
      const a=i*tau/3+spin*.72;
      arc(g,tip.x,tip.y,r*1.13,i===1?gold:aqua,Math.max(.9,r*.11),a,a+1.46);
      if(fine)glint(g,tip.x+Math.cos(a)*r*1.13,tip.y+Math.sin(a)*r*1.13,r*.136,i===1);
    }
    core(g,tip.x,tip.y,r*.93,spin,fine);
    if(carry)arc(g,tip.x,tip.y,r*1.38,'#ffe68e',Math.max(.9,r*.1),-1.57,-1.57+tau*clamp(e.charge||0));
    if(fine&&L>k*.48)sparks(g,tip.x,tip.y,k,t,Math.atan2(dy,dx)+(returning?0:Math.PI),8,.88,carry?1:0);
    g.restore();
  }
  // A retractable shaft clears the floor at the bottom of a revolution.
  // Keep the axis fixed and join the normal flight with a continuous velocity.
  // The contact anchor is applied afterwards, at the actual shuttle position.
  function spinTip(frame,i,project){
    const v=frame.heads[i],w=frame.grip;
    if(v[1]>=.26)return project(...v);
    const h=.19+Math.max(0,v[1]-.12)**2/.28;
    const u=clamp((w[1]-h)/(w[1]-v[1]));
    return project(w[0]+(v[0]-w[0])*u,h,w[2]+(v[2]-w[2])*u);
  }
  function spin(g,hand,tips,head,e,weight,fine,project,player,spatial){
    const t=e.age||0;
    g.save();behindHead(g,head);g.lineCap='round';
    for(const [i,end] of tips.entries()){
      const angle=Math.atan2(end.y-hand.y,end.x-hand.x),k=end.k,hot=e.hit?.k===i?weight:0;
      const col=i?gold:aqua;
      let prev=end;
      for(let j=1;j<=(fine?8:3);j++){
        const past=Y.spinRacketFrame(player,e,spatial,Math.max(0,t-j*.011));
        const q=spinTip(past,i,project);
        const fade=1-j/(fine?9:4);
        if(Math.hypot(q.x-prev.x,q.y-prev.y)<k*.45){
          g.save();g.globalAlpha*=fade*.32;
          line(g,prev.x,prev.y,q.x,q.y,col,k*.17);
          g.globalAlpha*=2.35;line(g,prev.x,prev.y,q.x,q.y,col,Math.max(.85,k*.026));g.restore();
        }
        prev=q;
      }
      const inset=Math.min(.17*k,Math.hypot(end.x-hand.x,end.y-hand.y));
      const x=end.x-Math.cos(angle)*inset,y=end.y-Math.sin(angle)*inset;
      line(g,hand.x,hand.y,x,y,dark,Math.max(2,k*.072));
      line(g,hand.x,hand.y,x,y,brass(g,hand.x,hand.y,x,y),Math.max(1.35,k*.041));
      face(g,end,angle,t,hot,fine,!!i);
      if(fine)sparks(g,end.x,end.y,k,t,angle-Math.sign(e.w)*1.57,hot?9:4,.56,hot);
    }
    core(g,hand.x,hand.y,hand.k*.095,t*6,fine);
    g.restore();
  }
  function preview(g,id,q,a,t){
    if(id==='youyou')core(g,q.x,q.y,q.k*.24,t*6,false);
    else face(g,q,Math.atan2(q.y-a.y,q.x-a.x),t,0,false);
  }
  // Only the catch and the release have a physical impact point. The launch
  // event carries a shoulder placeholder and needs no extra ring.
  function clutch(g,q,e,fine){
    if(!e.burst)return;
    const u=clamp(e.age/.33);
    if(u>=1)return;
    const k=q.k,r=k*(.18+.37*u*(2-u));
    g.save();g.lineCap='round';g.globalAlpha*=(1-u)**1.5;
    if(fine)halo(g,q.x,q.y,k*.42,!!e.perfect);
    for(let i=0;i<6;i++){
      const a=i*tau/6+u*.7;
      arc(g,q.x,q.y,r,i%2?gold:aqua,Math.max(1,k*.034),a,a+.5);
      if(fine){
        const d=r+k*(.04+u*.12);
        glint(g,q.x+Math.cos(a)*d,q.y+Math.sin(a)*d,k*(e.perfect?.08:.055),i%2);
      }
    }
    g.restore();
  }
  function overdrive(g,q,remaining,time,fine){
    const r=q.k*.139;
    g.save();g.globalAlpha*=clamp(remaining*5);g.lineCap='round';
    arc(g,q.x,q.y,r*1.4,'#182e3bce',Math.max(2,q.k*.049));
    arc(g,q.x,q.y,r*1.4,aqua,Math.max(1,q.k*.025),-Math.PI/2,tau*clamp(remaining/3)-Math.PI/2);
    core(g,q.x,q.y,r,time*3,fine);
    if(fine)sparks(g,q.x,q.y,q.k*.65,time,-1.57,5,.61);
    g.restore();
  }
  Y.ForgeArt={pole,wheel,spin,spinTip,overdrive,glint,halo,clutch,preview};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
