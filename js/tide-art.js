/* 月澜汐影 · shared court-space art for Canglan's 7-day check-in prestige skin.
 * Pure visual projection; never modifies simulation state or RNG. */
(function(G){
  'use strict';
  const Y=G.YY, TAU=Math.PI*2;
  const gold='#f6d178', goldHi='#fff8da', aqua='#76f8ff', teal='#168ca8', deep='#083049', pearl='#ebffff', white='#ffffff';
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const hash=(i,s)=>{const x=Math.sin(i*127.1+s*311.7)*43758.5453;return x-Math.floor(x);};

  function glint(g,x,y,r,col=goldHi){
    if(!(r>0))return;
    g.fillStyle=col;g.beginPath();
    g.moveTo(x-r,y);g.lineTo(x-r*.22,y-r*.22);g.lineTo(x,y-r*1.32);g.lineTo(x+r*.22,y-r*.22);
    g.lineTo(x+r,y);g.lineTo(x+r*.22,y+r*.22);g.lineTo(x,y+r*1.32);g.lineTo(x-r*.22,y+r*.22);
    g.closePath();g.fill();
  }
  function crescent(g,x,y,r,rot=0,col=gold){
    if(!(r>0))return;
    g.save();g.translate(x,y);g.rotate(rot);
    g.fillStyle=col;g.beginPath();
    g.arc(0,0,r,0.52,TAU-0.52,false);
    g.arc(r*.36,0,r*.78,TAU-0.78,0.78,true);
    g.closePath();g.fill();
    g.restore();
  }
  function pearlDrop(g,x,y,r,alpha=1){
    const grad=g.createLinearGradient(x,y-r*1.88,x,y+r*1.12);
    grad.addColorStop(0,`rgba(255,252,232,${alpha})`);
    grad.addColorStop(.32,`rgba(138,252,255,${alpha})`);
    grad.addColorStop(.72,`rgba(26,158,184,${alpha})`);
    grad.addColorStop(1,`rgba(9,54,84,${alpha})`);
    g.fillStyle=grad;g.beginPath();
    g.moveTo(x,y-r*1.88);
    g.bezierCurveTo(x+r*.24,y-r*1.12,x+r*1.04,y-r*.34,x+r*.98,y+r*.14);
    g.arc(x,y+r*.14,r*.98,0,Math.PI);
    g.bezierCurveTo(x-r*1.04,y-r*.34,x-r*.24,y-r*1.12,x,y-r*1.88);
    g.fill();
    // Moon-gold rim highlight
    g.strokeStyle=`rgba(246,209,120,${alpha*.85})`;g.lineWidth=Math.max(.8,r*.11);
    g.stroke();
    // Inner moon-pearl core glow
    g.fillStyle=`rgba(255,255,255,${alpha*.95})`;
    g.beginPath();g.ellipse(x-r*.32,y-r*.04,r*.21,r*.35,-.42,0,TAU);g.fill();
    g.fillStyle=`rgba(255,248,218,${alpha*.72})`;
    g.beginPath();g.arc(x+r*.18,y+r*.32,r*.22,0,TAU);g.fill();
  }
  function pearlBead(g,x,y,r,alpha=1){
    const gr=g.createRadialGradient(x-r*.28,y-r*.28,0,x,y,r);
    gr.addColorStop(0,`rgba(255,255,255,${alpha})`);
    gr.addColorStop(.45,`rgba(146,252,255,${alpha*.94})`);
    gr.addColorStop(1,`rgba(18,128,154,${alpha*.88})`);
    g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
    g.strokeStyle=`rgba(246,209,120,${alpha*.75})`;g.lineWidth=Math.max(.6,r*.16);g.stroke();
  }

  /** 滴水回澜（月澜汐影）：月珠凝露 + 鎏金弯月涟漪 + 珠光星点 */
  function drop(g,e,project,time,fine){
    const z=e.z||0,bob=Math.sin(time*2.6+e.id)*.045,q=project(e.x,.31+bob,z),f=project(e.x,0,z),r=q.k*.094;
    const ring=(rad,stroke,lw)=>{g.strokeStyle=stroke;g.lineWidth=lw;g.beginPath();g.ellipse(f.x,f.y,rad*q.k,rad*q.k*.29,0,0,TAU);g.stroke();};
    // Moonlit water pool base + gilded crescent arc
    g.fillStyle='rgba(28,168,196,0.24)';g.beginPath();g.ellipse(f.x,f.y,.20*q.k,.20*q.k*.29,0,0,TAU);g.fill();
    ring(.19,'rgba(246,209,120,0.72)',1.4);
    const ru=(time*.82+e.id*.37)%1;
    ring(.18+ru*.48,`rgba(138,252,255,${.70*(1-ru)})`,1.7);
    if(fine){
      const ru2=(ru+.5)%1;
      ring(.16+ru2*.44,`rgba(246,209,120,${.48*(1-ru2)})`,1.2);
    }
    g.fillStyle='rgba(6,28,44,0.26)';g.beginPath();g.ellipse(f.x,f.y,r*.96,r*.3,0,0,TAU);g.fill();
    // Luminous aqua-gold moon halo
    g.save();g.globalCompositeOperation='lighter';
    const halo=g.createRadialGradient(q.x,q.y,0,q.x,q.y,r*3.0);
    halo.addColorStop(0,'rgba(255,248,218,0.58)');
    halo.addColorStop(.42,'rgba(118,248,255,0.40)');
    halo.addColorStop(1,'rgba(22,140,168,0)');
    g.fillStyle=halo;g.beginPath();g.arc(q.x,q.y,r*3.0,0,TAU);g.fill();
    g.restore();
    // Orbiting mini crescent ring behind the pearl drop
    g.save();g.translate(q.x,q.y);
    g.strokeStyle='rgba(246,209,120,0.68)';g.lineWidth=Math.max(.9,r*.14);
    g.beginPath();g.arc(0,0,r*1.48,time*1.8+e.id,time*1.8+e.id+Math.PI*1.18);g.stroke();
    const wob=1+.055*Math.sin(time*5+e.id);
    g.scale(wob,2-wob);
    pearlDrop(g,0,0,r,1);
    g.restore();
    if(fine){
      const gx=q.x+Math.cos(time*2.3+e.id)*r*1.55,gy=q.y-r*.7+Math.sin(time*2.7+e.id)*r*.5;
      glint(g,gx,gy,Math.max(1.8,r*.42),goldHi);
    }
    const du=(time*1.05+e.id*.53)%1;
    if(du<.55)pearlBead(g,q.x,q.y+r*1.05+du*2*q.k*.2,Math.max(1.4,r*.28),(1-du/.55)*.9);
  }

  /** 潮来（2D 月镜潮池）：月映青碧水体 + 鎏金波光焦散 + 银浪潮边 + 月珠计数 */
  function pool2D(R,ctx,m,e,p,k,HW,t,C){
    const H=m.sk&&m.sk.half?m.sk.half[e.o]:(C?C.HALF:6.7),fade=clamp(e.t/.55,0,1)*clamp(e.age/.32,0,1),sd=p.side;
    const p0=R.P(sd*.08,0,-HW),p1=R.P(sd*H,0,-HW),p2=R.P(sd*H,0,HW),p3=R.P(sd*.08,0,HW);
    const fine=R.quality&&!R.reducedEffects;
    ctx.save();ctx.globalAlpha=fade;
    // Outer moonlit glow
    ctx.save();ctx.globalCompositeOperation='lighter';
    const glow=ctx.createLinearGradient(p0[0],p0[1],p1[0],p2[1]);
    glow.addColorStop(0,'rgba(118,248,255,0.14)');glow.addColorStop(.5,'rgba(246,209,120,0.08)');glow.addColorStop(1,'rgba(14,104,136,0.16)');
    ctx.fillStyle=glow;ctx.beginPath();ctx.moveTo(p0[0],p0[1]);ctx.lineTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1]);ctx.lineTo(p3[0],p3[1]);ctx.closePath();ctx.fill();
    ctx.restore();
    // Deep celadon-teal moon-mirror gradient
    const wg=ctx.createLinearGradient(p0[0],p0[1],p1[0],p2[1]);
    wg.addColorStop(0,'rgba(130,248,252,0.48)');
    wg.addColorStop(.38,'rgba(30,162,190,0.52)');
    wg.addColorStop(.75,'rgba(14,92,126,0.56)');
    wg.addColorStop(1,'rgba(8,48,76,0.62)');
    ctx.beginPath();ctx.moveTo(p0[0],p0[1]);ctx.lineTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1]);ctx.lineTo(p3[0],p3[1]);ctx.closePath();
    ctx.fillStyle=wg;ctx.fill();
    ctx.save();ctx.clip();
    // Moon reflection disc shimmering in the center of the tide pool
    const mc=R.P(sd*H*.52,0,0);
    const moonRef=ctx.createRadialGradient(mc[0],mc[1],0,mc[0],mc[1],k*1.35);
    moonRef.addColorStop(0,'rgba(255,250,224,0.34)');moonRef.addColorStop(.45,'rgba(118,248,255,0.16)');moonRef.addColorStop(1,'rgba(22,140,168,0)');
    ctx.fillStyle=moonRef;ctx.beginPath();ctx.ellipse(mc[0],mc[1],k*1.35,k*.52,0,0,TAU);ctx.fill();
    if(fine){
      // Crescent moon watermark reflected in water
      ctx.save();ctx.globalAlpha*=.48+.16*Math.sin(t*2.1);
      crescent(ctx,mc[0],mc[1],Math.max(8,k*.36),-.35,goldHi);
      ctx.restore();
    }
    // Shimmering aqua + moon-gold caustic lattice
    const cells=fine?7:4;
    for(let i=0;i<cells;i++){
      const u=(i+.5)/cells,z=-HW+u*HW*2;
      ctx.strokeStyle=i%2?`rgba(246,209,120,${.16+.10*Math.sin(t*1.7+i*1.3)})`:`rgba(186,252,255,${.18+.11*Math.sin(t*1.7+i*1.3)})`;
      ctx.lineWidth=Math.max(1,k*.018);ctx.beginPath();
      for(let j=0;j<=8;j++){
        const xx=sd*(.1+(H-.2)*j/8),pt=R.P(xx,.012,z+Math.sin(j*1.1+t*1.6+i*1.7)*.24);
        j?ctx.lineTo(pt[0],pt[1]):ctx.moveTo(pt[0],pt[1]);
      }
      ctx.stroke();
    }
    // Sweeping luminous golden-pearl tidal ripples
    for(let lane=0;lane<(fine?3:1);lane++){
      const phase=(e.age*.32+lane/3)%1;
      ctx.strokeStyle=lane===1?`rgba(255,244,200,${.38*Math.sin(Math.PI*phase)})`:`rgba(168,255,252,${.36*Math.sin(Math.PI*phase)})`;
      ctx.lineWidth=Math.max(1.3,k*.034);ctx.beginPath();
      for(let j=0;j<=10;j++){
        const z=HW*(j/5-1),dist=.1+phase*(H-.2)+.14*Math.cos(z*1.4+e.age);
        const pt=R.P(sd*dist,.014,z);j?ctx.lineTo(pt[0],pt[1]):ctx.moveTo(pt[0],pt[1]);
      }
      ctx.stroke();
    }
    // Moonlight glints across the water
    for(let i=0;i<(fine?10:4);i++){
      const u=(t*.16+i/10)%1,x0=sd*(.24+u*(H-.4)),z0=-HW*.86+((i*.67)%1)*HW*1.72;
      const sp=R.P(x0,0,z0),al=.68*Math.sin(u*Math.PI);
      ctx.save();ctx.globalAlpha*=al;
      glint(ctx,sp[0],sp[1],Math.max(2.2,k*.058),i%2?goldHi:pearl);
      ctx.restore();
    }
    // Gilded & pearlescent foam edges at net and baseline
    for(const edgeX of [.14,H-.08]){
      const surge=Math.sin(t*3.1+edgeX)*.07;
      for(const [layer,w,col] of [[0,.038,'rgba(246,209,120,0.68)'],[1,.024,'rgba(236,255,255,0.92)']]){
        ctx.strokeStyle=col;ctx.lineWidth=Math.max(1.5,k*w);ctx.beginPath();
        for(let j=0;j<=14;j++){
          const zz=-HW+(j/14)*HW*2,lap=Math.sin(j*1.6+t*4.2+layer*.9)*(.08-layer*.03)+surge;
          const q=R.P(sd*(edgeX+lap+layer*.05),0,zz);j?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    // Near-side water depth wall + gilded moon border
    const wall=Math.max(2,k*.05);
    const wg2=ctx.createLinearGradient(0,p3[1],0,p3[1]+wall);
    wg2.addColorStop(0,'rgba(12,78,108,0.58)');wg2.addColorStop(1,'rgba(8,46,72,0)');
    ctx.fillStyle=wg2;ctx.beginPath();ctx.moveTo(p3[0],p3[1]);ctx.lineTo(p2[0],p2[1]);ctx.lineTo(p2[0],p2[1]+wall);ctx.lineTo(p3[0],p3[1]+wall);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(246,209,120,0.82)';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.moveTo(p0[0],p0[1]);ctx.lineTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1]);ctx.lineTo(p3[0],p3[1]);ctx.closePath();ctx.stroke();
    ctx.restore();
    // Remaining pearl charge emblems
    const rem=e.n??2,mx=R.sx(sd*H*.5),my=R.sy(.56);
    for(let i=0;i<rem;i++){
      const dx=mx+(i-(rem-1)/2)*k*.24,dr=Math.max(3.8,k*.074);
      ctx.save();ctx.globalAlpha=fade;
      pearlDrop(ctx,dx,my,dr,1);
      ctx.restore();
    }
    return {x:sd*H*.5,y:.28,fade};
  }

  /** 潮来（3D 月镜潮池） */
  function pool3D(view,ctx,m,e){
    const owner=m.players[e.o],H=m.halfOf(e.o),sd=owner.side,a=sd*.1,b=sd*H;
    const fade=clamp((e.t||1)/.55,0,1)*clamp((e.age||1)/.3,0,1);
    const fine=view.r.quality&&!view.r.reducedEffects,T=view.time;
    const p0=view.project(a,.025,-2.59),p1=view.project(b,.025,2.59);
    const wg=ctx.createLinearGradient(p0.x,p0.y,p1.x,p1.y);
    wg.addColorStop(0,'rgba(130,248,252,0.40)');wg.addColorStop(.4,'rgba(30,162,190,0.46)');wg.addColorStop(.78,'rgba(14,92,126,0.50)');wg.addColorStop(1,'rgba(8,48,76,0.56)');
    ctx.save();ctx.globalAlpha*=fade;
    view.polygon(ctx,[[a,.025,-2.59],[a,.025,2.59],[b,.025,2.59],[b,.025,-2.59]],wg,'rgba(246,209,120,0.82)',1.8);
    // Moon reflection & caustic weave
    const mid=view.project(sd*H*.52,.03,0);
    if(fine){
      ctx.save();ctx.globalAlpha*=.46;
      crescent(ctx,mid.x,mid.y,Math.max(7,mid.k*.34),-.32,goldHi);
      ctx.restore();
    }
    const cells=fine?6:3;
    for(let i=0;i<cells;i++){
      const u=(i+.5)/cells,zz=-2.45+u*4.9;
      ctx.strokeStyle=i%2?`rgba(246,209,120,${.18+.10*Math.sin(T*1.7+i*1.3)})`:`rgba(186,252,255,${.18+.11*Math.sin(T*1.7+i*1.3)})`;
      ctx.lineWidth=Math.max(1,p0.k*.018);ctx.beginPath();
      for(let j=0;j<=8;j++){const q=view.project(sd*(.12+(H-.24)*j/8),.028,zz+Math.sin(j*1.1+T*1.6+i*1.7)*.24);j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);}
      ctx.stroke();
    }
    for(const ex of [a+sd*.08,b-sd*.08]){
      for(const [layer,w,col] of [[0,2.2,'rgba(246,209,120,0.7)'],[1,1.5,'rgba(236,255,255,0.92)']]){
        let prev;for(let j=0;j<=12;j++){const zz=-2.5+j/12*5,cur=[ex+sd*Math.sin(j*1.6+T*4+layer*.9)*(.07-layer*.025)+sd*layer*.05,.029,zz];if(prev)view.line(ctx,prev,cur,col,w);prev=cur;}
      }
    }
    for(let i=0;i<3;i++)view.ring(ctx,sd*(1.2+i*1.8),Math.sin(i*5+T*.4)*1.4,.28+(T*.32+i*.33)%1,i===1?gold:aqua,.42,.029);
    view.polygon(ctx,[[a,.025,2.59],[b,.025,2.59],[b,0,2.59],[a,0,2.59]],'rgba(10,64,92,0.46)',null);
    const lbl=view.project(sd*H*.5,.34,0);
    view.label(ctx,'月潮 '+Math.ceil(e.t)+'s · ×'+(e.n??2),lbl.x,lbl.y,10,'#fff3c4');
    ctx.restore();
  }

  /** 涌浪推潮（月澜汐影）：青碧琉璃浪峰 + 鎏金弯月浪脊 + 月珠飞沫 */
  function wave(g,age,fine){
    const roll=Math.sin(age*8.2),crest=-.96+.035*roll,lip=.33+.09*roll;
    const sea=g.createLinearGradient(0,-1,-.25,.05);
    sea.addColorStop(0,'#f2ffff');sea.addColorStop(.16,'rgba(118,248,255,.94)');
    sea.addColorStop(.52,'rgba(22,148,176,.88)');sea.addColorStop(1,'rgba(8,52,82,.64)');
    g.lineJoin='round';g.lineCap='round';
    // Back depth shell
    g.fillStyle='rgba(8,46,72,.36)';g.beginPath();
    g.moveTo(-1.30,.005);g.bezierCurveTo(-.66,-.03,-.58,-.74,-.02,crest+.04);
    g.bezierCurveTo(.36,crest-.06,.72,crest+.16,.56,crest+.38);
    g.bezierCurveTo(.44,crest+.46,.30,crest+.42,.24,crest+.34);
    g.bezierCurveTo(-.06,crest+.36,.02,-.14,.92,-.015);g.closePath();g.fill();
    // Primary jade-teal wave body
    g.fillStyle=sea;g.beginPath();
    g.moveTo(-1.36,.005);g.bezierCurveTo(-.69,-.06,-.55,-.79,.04,crest);
    g.bezierCurveTo(.40,crest-.13,.78,crest+.12,.60,crest+.35);
    g.bezierCurveTo(.49,crest+.44,lip+.05,crest+.43,lip,crest+.39);
    g.bezierCurveTo(.63,crest+.36,.49,crest+.15,.30,crest+.20);
    g.bezierCurveTo(-.02,crest+.30,.09,-.17,.95,-.015);g.closePath();g.fill();
    // Luminous moonlit core inside the wave curl
    const inner=g.createRadialGradient(-.12,crest+.40,0,-.12,crest+.40,.62);
    inner.addColorStop(0,'rgba(255,248,218,.48)');inner.addColorStop(.5,'rgba(118,248,255,.28)');inner.addColorStop(1,'rgba(118,248,255,0)');
    g.save();g.clip();g.fillStyle=inner;g.fillRect(-1.4,-1.2,2.6,1.4);g.restore();
    // Gilded & aqua subsurface silk filaments
    for(let i=0;i<(fine?5:2);i++){
      const off=i*.085,sway=.02*Math.sin(age*7+i);
      g.strokeStyle=i%2?'rgba(246,209,120,.84)':'rgba(154,252,255,.78)';g.lineWidth=.022+.005*i;g.beginPath();
      g.moveTo(-1.02+off,-.045);g.bezierCurveTo(-.53+off,-.14,-.53+off+sway,-.64,.01+off,crest+.11+off*.25);g.stroke();
    }
    // Pearl-white & champagne-gold breaking foam crest
    g.fillStyle='#f6ffff';g.beginPath();g.moveTo(-.51,-.59);
    g.bezierCurveTo(-.23,-.91,.05,crest-.10,.29,crest-.065);
    g.bezierCurveTo(.60,crest-.12,.80,crest+.13,.59,crest+.34);
    g.quadraticCurveTo(.73,crest+.09,.43,crest+.07);
    g.quadraticCurveTo(.41,crest+.14,.33,crest+.075);
    g.quadraticCurveTo(.12,crest-.064,-.10,crest+.095);g.closePath();g.fill();
    g.strokeStyle=gold;g.lineWidth=.026;g.beginPath();
    g.moveTo(-.48,-.60);g.bezierCurveTo(-.20,-.89,.07,crest-.08,.33,crest-.04);g.stroke();
    // Glowing moon-pearl & gold spray beads
    for(let i=0;i<(fine?12:4);i++){
      const u=(age*(1.48+.08*(i%3))+i*.381)%1;
      const x=.36+u*(.38+.30*(i%3)),y=crest-.05-(.14+.035*(i%4))*Math.sin(Math.PI*u)+.31*u*u;
      g.save();g.globalAlpha*=(1-u)*.95;
      g.fillStyle=i%3===0?goldHi:i%3===1?pearl:aqua;
      g.beginPath();g.arc(x,y,.024+.012*(i%3),0,TAU);g.fill();
      g.restore();
    }
    // Trailing moon-gold water-silk wake
    g.strokeStyle='rgba(246,209,120,.78)';g.lineWidth=.028;g.beginPath();g.moveTo(-1.44,.016);
    g.bezierCurveTo(-1,-.09,-.79,.06,-.46,-.03);g.moveTo(.42,-.07);g.quadraticCurveTo(.75,.03,1.08,-.018);g.stroke();
  }

  /** 回潮（月澜汐影）：银碧鎏金倒流丝带 + 绕球月环 + 回卷月珠 */
  function rewind(g,e,project,time,fine,shuttle){
    const pts=e.pts,n=pts.length;if(n<2)return null;
    const z=shuttle?.z||0,fade=clamp(e.t/.5,0,1);
    const at=u=>{const pos=clamp(u,0,1)*(n-1),j=Math.min(Math.floor(pos),n-2),a=pts[j],b=pts[j+1];return project(lerp(a[0],b[0],pos-j),lerp(a[1],b[1],pos-j),z);};
    const first=at(0),last=at(1),k=first.k||38;
    const path=()=>{g.beginPath();for(let i=0;i<n;i++){const q=project(pts[i][0],pts[i][1],z);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}};
    g.save();
    // Broad luminous celadon-gold water-silk band
    const band=g.createLinearGradient(first.x,first.y,last.x,last.y);
    band.addColorStop(0,`rgba(118,248,255,${.38*fade})`);band.addColorStop(.5,`rgba(246,209,120,${.26*fade})`);band.addColorStop(1,`rgba(22,140,168,${.08*fade})`);
    g.strokeStyle=band;g.lineWidth=Math.max(4.5,k*.12);g.lineCap='round';g.lineJoin='round';path();g.stroke();
    // Flowing golden moon-thread dashes
    g.strokeStyle=`rgba(255,246,210,${.90*fade})`;g.lineWidth=Math.max(2,k*.034);g.setLineDash([k*.10,k*.14]);g.lineDashOffset=time*k*.95;path();g.stroke();g.setLineDash([]);
    // Rewinding luminous moon-pearls along the reverse path
    const count=fine?6:3;
    for(let i=0;i<count;i++){
      const u=1-(e.age*.94+i/count)%1,a=at(u),b=at(Math.min(1,u+.07));
      g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x));g.globalAlpha*=Math.sin(Math.PI*u)*fade;
      const tail=g.createLinearGradient(0,0,k*.32,0);
      tail.addColorStop(0,'rgba(255,248,218,.92)');tail.addColorStop(.5,'rgba(118,248,255,.65)');tail.addColorStop(1,'rgba(118,248,255,0)');
      g.fillStyle=tail;g.beginPath();g.moveTo(0,-k*.046);g.lineTo(k*.32,0);g.lineTo(0,k*.046);g.closePath();g.fill();
      pearlBead(g,0,0,Math.max(2.4,k*.062),1);
      g.restore();
    }
    // Start & end moonlit tide halos
    for(let i=0;i<2;i++){
      const qq=(time*1.4+i/2)%1;
      g.globalAlpha=(1-qq)*fade;g.strokeStyle=i?gold:aqua;g.lineWidth=1.9;
      g.beginPath();g.ellipse(first.x,first.y,k*(.11+qq*.28),k*(.065+qq*.16),0,0,TAU);g.stroke();
    }
    g.globalAlpha=fade;
    g.fillStyle='rgba(118,248,255,0.34)';g.beginPath();g.ellipse(last.x,last.y,k*.15,k*.085,0,0,TAU);g.fill();
    g.strokeStyle=gold;g.lineWidth=2;g.beginPath();g.ellipse(last.x,last.y,k*.15,k*.085,0,0,TAU);g.stroke();
    g.restore();
    if(shuttle&&shuttle.live&&shuttle.ctl?.k==='rewind'){
      const c=project(shuttle.x,shuttle.y,shuttle.z||0),ck=c.k||k;
      g.save();g.globalAlpha=.94*fade;g.lineCap='round';
      for(let i=0;i<3;i++){
        const a0=-time*5.2+i*TAU/3;
        g.strokeStyle=i===0?goldHi:i===1?aqua:pearl;
        g.lineWidth=Math.max(1.8,ck*.030);
        g.beginPath();g.arc(c.x,c.y,ck*(.25+.035*i),a0,a0+1.55);g.stroke();
      }
      if(fine)glint(g,c.x+Math.cos(-time*5.2)*ck*.27,c.y+Math.sin(-time*5.2)*ck*.27,Math.max(2.4,ck*.07),goldHi);
      g.restore();
      return c;
    }
    return null;
  }

  /** 水花 / 积水托球（月澜汐影）：珠光月晕 + 鎏金扩散水环 + 青碧珠冠飞沫 */
  function splash(g,e,project,time,fine,pool){
    const life=pool?.8:.6,u=1-clamp(e.t/life,0,1),z=e.z||0;
    const q=project(e.x,pool?.02:(e.y||0),z),f=project(e.x,0,z),k=q.k;
    g.save();g.globalAlpha*=1-u*u;
    const mist=g.createRadialGradient(q.x,q.y,0,q.x,q.y,k*.85);
    mist.addColorStop(0,`rgba(255,250,224,${.58*(1-u)})`);mist.addColorStop(.45,`rgba(118,248,255,${.28*(1-u)})`);mist.addColorStop(1,'rgba(22,140,168,0)');
    g.fillStyle=mist;g.beginPath();g.ellipse(q.x,q.y,k*.85,k*.36,0,0,TAU);g.fill();
    for(let i=0;i<(fine?4:2);i++){
      const uu=clamp(u*1.5-i*.17,0,1);if(uu<=0)continue;
      const rad=(pool?.16:.12)+uu*(pool?1.08:.65);
      g.strokeStyle=i%2?`rgba(246,209,120,${(1-uu)*.92})`:`rgba(162,252,255,${(1-uu)*.95})`;
      g.lineWidth=2.8-i*.5;g.beginPath();g.ellipse(f.x,f.y,rad*k,rad*k*.3,0,0,TAU);g.stroke();
    }
    const rise=Math.sin(Math.PI*clamp(u*1.7,0,1)),cnt=fine?(pool?9:7):4,fadeC=clamp(1-(u-.3)/.5,0,1);
    if(fadeC>0){
      const spread=k*(pool?.36+u*.52:.26+u*.44),hMax=k*(pool?.66:.54)*rise;
      for(let i=0;i<cnt;i++){
        const s=(i+.5)/cnt*2-1,lean=s*spread,h=hMax*(.55+.45*Math.cos(s*1.35))*(.8+.4*hash(i,7));
        const bx=q.x+lean*.35,tx=q.x+lean,ty=q.y-h;
        const grad=g.createLinearGradient(0,q.y,0,ty);
        grad.addColorStop(0,`rgba(22,148,176,${.55*fadeC})`);grad.addColorStop(.65,`rgba(128,248,255,${.88*fadeC})`);grad.addColorStop(1,`rgba(255,248,218,${.98*fadeC})`);
        g.fillStyle=grad;g.beginPath();
        g.moveTo(bx-k*.044,q.y);g.quadraticCurveTo(bx+lean*.3,q.y-h*.55,tx,ty);
        g.quadraticCurveTo(bx+lean*.45+k*.03,q.y-h*.45,bx+k*.044,q.y);g.closePath();g.fill();
        pearlBead(g,tx,ty,Math.max(1.8,k*.034),fadeC);
      }
    }
    const n=fine?(pool?10:14):5;
    for(let i=0;i<n;i++){
      const a=pool?(i-(n-1)/2)/((n-1)/2):i/n*TAU+e.id*.7,sp=.6+.5*hash(i,e.id);
      const vx=pool?a*k*.56*sp:Math.cos(a)*k*.68*sp,vy=pool?k*(.86+.36*(1-Math.abs(a)))*sp:Math.abs(Math.sin(a))*k*.82*sp+k*.14;
      const tt=u*.96,px=q.x+(pool?a*k*.1:0)+vx*tt,py=Math.min(f.y,q.y-k*.06-vy*tt+k*1.5*tt*tt);
      const rad=Math.max(1.6,k*.038*(1-u*.4));
      if(i%3===0)glint(g,px,py,rad*1.5,goldHi);
      else pearlBead(g,px,py,rad,(1-u)*.95);
    }
    g.restore();
  }

  /** Portrait shimmer: moonlit pearl droplets & soft crescent glints in 548x820 portrait pixel space. */
  function portraitSparkle(g,fx,fy,k,time){
    const p1=.5+.5*Math.cos(time*2.6),p2=.5+.5*Math.sin(time*3.1+1.2);
    g.save();g.globalCompositeOperation='lighter';
    // Gentle moon halo pulse at crescent moon (368, 152) and chest pearl crest (284, 246)
    for(const [cx,cy,rad,c0,c1] of [
      [368,152,32+10*p1,'rgba(255,250,224,0.44)','rgba(118,248,255,0)'],
      [284,246,24+8*p2,'rgba(118,248,255,0.42)','rgba(22,140,168,0)'],
      [324,333,22+6*p1,'rgba(255,250,224,0.34)','rgba(118,248,255,0)'],
    ]){
      const halo=g.createRadialGradient(fx+cx*k,fy+cy*k,0,fx+cx*k,fy+cy*k,rad*k);
      halo.addColorStop(0,c0);halo.addColorStop(1,c1);
      g.fillStyle=halo;g.beginPath();g.arc(fx+cx*k,fy+cy*k,rad*k,0,TAU);g.fill();
    }
    // Orbiting moon-glints around hairpin, moon crest, floating pearls & racket tip
    for(const [px,py,ph,sz,col] of [
      [388,146,0,8.2,goldHi],[229,64,1.2,6.2,white],[88,222,2.1,7.0,aqua],
      [466,228,3.2,7.2,goldHi],[284,246,4.0,6.0,white],[206,682,5.0,6.8,aqua]
    ]){
      const p=.42+.58*Math.max(0,Math.sin(time*2.7+ph));
      g.globalAlpha=p*.92;
      glint(g,fx+px*k,fy+(py+Math.sin(time*1.8+ph)*4)*k,sz*k*(.75+.35*p),col);
    }
    g.restore();
  }

  /** Moon-and-wave crest for wardrobe skin card background. */
  function crest(g,x,y,r,rot=0){
    g.save();g.translate(x,y);g.rotate(rot);
    g.strokeStyle='rgba(246,209,120,.65)';g.lineWidth=Math.max(1.2,r*.042);
    g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
    g.strokeStyle='rgba(118,248,255,.55)';g.lineWidth=Math.max(1,r*.03);
    g.beginPath();g.arc(0,0,r*.78,0,TAU);g.stroke();
    crescent(g,-r*.06,-r*.14,r*.44,-.32,'rgba(246,209,120,.82)');
    g.strokeStyle='rgba(118,248,255,.82)';g.lineWidth=Math.max(1.2,r*.045);g.lineCap='round';
    for(let i=0;i<2;i++){
      const yy=r*(.26+i*.18);
      g.beginPath();g.moveTo(-r*.56,yy);g.quadraticCurveTo(-r*.22,yy-r*.14,0,yy);g.quadraticCurveTo(r*.22,yy+r*.14,r*.56,yy);g.stroke();
    }
    glint(g,r*.34,-r*.34,r*.14,goldHi);
    g.restore();
  }

  Y.TideArt={drop,pool2D,pool3D,wave,rewind,splash,portraitSparkle,crest,pearlDrop,pearlBead,crescent,glint};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
