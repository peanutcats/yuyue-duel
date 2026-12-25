/* 星轨棱镜 · shared court-space art for Xiao Hong's prestige skin.
 * Pure visual projection; never modifies simulation state or RNG. */
(function(G){
  'use strict';
  const Y=G.YY, TAU=Math.PI*2;
  const gold='#f7cf73', goldHi='#fff6d2', cyan='#6ef7ee', rose='#ff7cb0', navy='#0e1c3a', white='#ffffff';
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const cycle=v=>v-Math.floor(v);
  const SPECTRUM=['#ff6680','#ffb452','#fff078','#6cf5dc','#6aa6ff','#c885ff'];

  function star(g,x,y,r,col=goldHi){
    if(!(r>0))return;
    g.fillStyle=col;g.beginPath();
    g.moveTo(x-r,y);g.lineTo(x-r*.22,y-r*.22);g.lineTo(x,y-r*1.32);g.lineTo(x+r*.22,y-r*.22);
    g.lineTo(x+r,y);g.lineTo(x+r*.22,y+r*.22);g.lineTo(x,y+r*1.32);g.lineTo(x-r*.22,y+r*.22);
    g.closePath();g.fill();
  }
  function halo(g,x,y,r,tint=cyan){
    if(!(r>0))return;
    const gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,'rgba(255,252,238,.88)');
    gr.addColorStop(.38,tint+'66');
    gr.addColorStop(1,tint+'00');
    g.save();g.globalCompositeOperation='lighter';g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);g.restore();
  }
  function astrolabeRing(g,x,y,r,t,fine=true){
    if(!(r>1))return;
    g.save();g.translate(x,y);
    g.strokeStyle='rgba(247,207,115,.65)';g.lineWidth=Math.max(1,r*.048);
    g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
    if(fine){
      g.strokeStyle='rgba(110,247,238,.78)';g.lineWidth=Math.max(.8,r*.034);
      for(let i=0;i<3;i++){
        const a=t*.9+i*TAU/3;
        g.beginPath();g.arc(0,0,r*1.12,a,a+1.08);g.stroke();
        star(g,Math.cos(a)*r*1.12,Math.sin(a)*r*1.12,Math.max(1.8,r*.11),i===1?rose:i===2?goldHi:cyan);
      }
      g.strokeStyle='rgba(255,244,200,.42)';g.lineWidth=Math.max(.7,r*.024);
      for(let i=0;i<12;i++){
        const a=i*TAU/12-t*.25;
        g.beginPath();g.moveTo(Math.cos(a)*r*.92,Math.sin(a)*r*.92);g.lineTo(Math.cos(a)*r*1.02,Math.sin(a)*r*1.02);g.stroke();
      }
    }
    g.restore();
  }
  function goldGrad(g,x0,y0,x1,y1){
    const gr=g.createLinearGradient(x0,y0,x1,y1);
    for(const [u,c] of [[0,'#fff6d2'],[.28,'#f7cf73'],[.62,'#c78532'],[.86,'#ffeaad'],[1,'#9b5b1d']])gr.addColorStop(u,c);
    return gr;
  }

  /** Astral Prism Reflector (几何反射板 / 晶核) — Astrolabe crystal lens with gold compass frame. */
  function reflector(g,X,Y,k,r,e,t,hot,label,charges,capacity,fontFace){
    const warm=e.warm??.45,ready=e.age>=warm,fine=k>=22;
    g.save();g.translate(X,Y);
    g.globalAlpha*=ready?1:.35+.55*clamp(e.age/(warm||.45),0,1);
    // Astral dispersion glow
    g.save();g.globalCompositeOperation='lighter';
    const gl=g.createRadialGradient(0,0,r*.12,0,0,r*(2.35+hot*1.15));
    gl.addColorStop(0,`rgba(255,246,214,${.48+hot*.44})`);
    gl.addColorStop(.40,`rgba(110,247,238,${.28+hot*.34})`);
    gl.addColorStop(.72,`rgba(255,124,176,${.18+hot*.22})`);
    gl.addColorStop(1,'rgba(22,38,84,0)');
    g.fillStyle=gl;g.beginPath();g.arc(0,0,r*(2.35+hot*1.15),0,TAU);g.fill();
    g.restore();
    // Outer rotating celestial astrolabe ring
    if(ready)astrolabeRing(g,0,0,r*1.26,t+(e.id||0),fine);
    // Faceted 6-point star-cut astral crystal body
    const rot=t*.55+(e.id||0);
    g.save();g.rotate(rot);
    const pts=[0,1,2,3,4,5].map(i=>[Math.cos(i*TAU/6)*r,Math.sin(i*TAU/6)*r*.88]);
    const inner=pts.map(([px,py])=>[px*.50,py*.50]);
    const fg=g.createLinearGradient(-r,-r,r,r);
    fg.addColorStop(0,'rgba(240,255,254,.95)');
    fg.addColorStop(.34,'rgba(110,247,238,.86)');
    fg.addColorStop(.68,'rgba(112,164,255,.82)');
    fg.addColorStop(1,'rgba(255,124,176,.88)');
    g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();
    g.fillStyle=fg;g.fill();
    // Starlight facet shading
    g.fillStyle='rgba(255,252,232,.52)';
    g.beginPath();g.moveTo(inner[3][0],inner[3][1]);g.lineTo(pts[3][0],pts[3][1]);g.lineTo(pts[4][0],pts[4][1]);g.lineTo(pts[5][0],pts[5][1]);g.lineTo(inner[5][0],inner[5][1]);g.closePath();g.fill();
    g.fillStyle='rgba(16,28,66,.36)';
    g.beginPath();g.moveTo(inner[0][0],inner[0][1]);g.lineTo(pts[0][0],pts[0][1]);g.lineTo(pts[1][0],pts[1][1]);g.lineTo(pts[2][0],pts[2][1]);g.lineTo(inner[2][0],inner[2][1]);g.closePath();g.fill();
    // Inscribed golden equilateral triangle inside the crystal
    g.strokeStyle=goldHi;g.lineWidth=Math.max(1.1,r*.055);
    g.beginPath();
    for(let i=0;i<3;i++){const q=pts[i*2];i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);}
    g.closePath();g.stroke();
    // Internal facet lines
    g.strokeStyle='rgba(255,255,255,.68)';g.lineWidth=1;
    g.beginPath();
    inner.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();
    for(let i=0;i<6;i++){g.moveTo(inner[i][0],inner[i][1]);g.lineTo(pts[i][0],pts[i][1]);}
    g.stroke();
    // Specular sweep band
    g.save();g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.clip();
    const sweep=cycle(t*.62+(e.id||0)*.37)*3.4-1.7;
    const sg=g.createLinearGradient(sweep*r-r*.5,-r,sweep*r+r*.5,r);
    sg.addColorStop(0,'rgba(255,255,255,0)');sg.addColorStop(.5,`rgba(255,255,255,${.58+hot*.32})`);sg.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=sg;g.fillRect(-r*1.2,-r*1.2,r*2.4,r*2.4);
    g.restore();
    // Champagne gold outer bevel
    g.lineWidth=Math.max(2,k*.038);g.strokeStyle=navy;
    g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.stroke();
    g.lineWidth=Math.max(1.4,k*.026);g.strokeStyle=hot>.15?white:goldGrad(g,-r,-r,r,r);
    g.stroke();
    g.restore();
    // Chromatic prismatic halo burst on impact
    if(hot>.02){
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=hot;
      for(let i=0;i<6;i++){
        const a=i*TAU/6+t*2,len=r*(1.6+1.7*(1-hot));
        g.strokeStyle=SPECTRUM[i];g.lineWidth=Math.max(1.2,r*.09*hot);g.lineCap='round';
        g.beginPath();g.moveTo(Math.cos(a)*r*.65,Math.sin(a)*r*.65);g.lineTo(Math.cos(a)*len,Math.sin(a)*len);g.stroke();
      }
      g.restore();
    }
    if(label!=null){
      g.fillStyle=navy;g.font=fontFace;g.textAlign='center';g.textBaseline='middle';g.fillText(label,0,.5);
    }
    if(capacity>0){
      const spacing=Math.max(6,r*.34);
      for(let i=0;i<capacity;i++){
        const cx=(i-(capacity-1)/2)*spacing,cy=r*1.08,lit=i<(charges||0);
        g.fillStyle=lit?cyan:'rgba(16,28,58,.6)';g.strokeStyle=gold;g.lineWidth=1;
        g.beginPath();g.moveTo(cx,cy-3.4);g.lineTo(cx+3,cy);g.lineTo(cx,cy+3.4);g.lineTo(cx-3,cy);g.closePath();g.fill();g.stroke();
      }
    }
    g.restore();
  }

  /** Astral Constellation Vertex (落点成图被动顶点) */
  function node(g,q,scale,e,time){
    const pop=1+.34*Math.exp(-e.age*12),r=scale*.115*pop,breathe=.5+.5*Math.sin(time*3.4+(e.id||0));
    g.save();g.globalCompositeOperation='lighter';
    halo(g,q.x,q.y,r*(3.6+1.3*breathe),cyan);
    // Double counter-rotating starlight compass rings
    g.strokeStyle=`rgba(247,207,115,${.52+.24*breathe})`;g.lineWidth=1.35;
    g.beginPath();g.arc(q.x,q.y,r*(2.2+.32*breathe),time*1.1+e.id,time*1.1+e.id+2.3);g.stroke();
    g.strokeStyle=`rgba(110,247,238,${.56+.24*breathe})`;
    g.beginPath();g.arc(q.x,q.y,r*(2.2+.32*breathe),time*1.1+e.id+Math.PI,time*1.1+e.id+Math.PI+2.3);g.stroke();
    // 4-point star flare
    star(g,q.x,q.y,r*(2.0+.5*breathe),goldHi);
    g.restore();
    // Faceted star-crystal vertex core
    g.save();g.translate(q.x,q.y);g.rotate(time*.9+e.id);
    g.fillStyle=goldGrad(g,-r,-r,r,r);
    g.beginPath();g.moveTo(0,-r*1.15);g.lineTo(r*.92,0);g.lineTo(0,r*1.15);g.lineTo(-r*.92,0);g.closePath();g.fill();
    g.strokeStyle=navy;g.lineWidth=1.1;g.stroke();
    g.fillStyle=cyan;
    g.beginPath();g.moveTo(0,-r*.68);g.lineTo(r*.52,0);g.lineTo(0,r*.68);g.lineTo(-r*.52,0);g.closePath();g.fill();
    g.fillStyle=white;g.beginPath();g.arc(0,0,r*.24,0,TAU);g.fill();
    g.restore();
    // Lifetime arc in luminous champagne gold
    g.save();g.globalAlpha*=.82;g.lineWidth=1.8;g.strokeStyle=gold;g.lineCap='round';
    g.beginPath();g.arc(q.x,q.y,r*2.75,-Math.PI/2,-Math.PI/2+TAU*clamp(e.t/10,0,1));g.stroke();g.restore();
  }

  /** Astral Constellation Geometry (全套几何技能特效：棱镜/折线/星轨/星屑/脉冲) */
  function geometry(g,e,m,project,time){
    const spatial=m.courtMode==='3d',pt=(x,y,z=0)=>project(x,y,z),q=pt(e.x,e.y,e.z||0),scale=clamp(q.k||38,20,80);
    const opacity=Y.serveDeviceOpacity(m,e),life=clamp(e.t/.25,0,1),fade=life*opacity*(e.k==='geoPlane'?.56:e.k==='geoRoute'?.68:e.k==='geoNode'?.86:1);
    const path=(points,close=false)=>{g.beginPath();points.forEach((v,i)=>{const p=pt(...v);i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);});if(close)g.closePath();};
    g.save();g.globalAlpha*=fade;
    if(e.k==='geoNode'){
      if(e.guard){
        const anchors=m.ents.filter(v=>v.k==='geoNode'&&v.o===e.o&&v.guard);
        if(anchors.length===1&&!m.ents.some(v=>['geoRoute','geoLineReady'].includes(v.k)&&v.o===e.o)){
          const target=pt(m.players[e.o].dir*e.depth,.04,e.lane||0);
          g.save();g.globalAlpha*=clamp(e.age/e.warm,0,1);g.strokeStyle='rgba(247,207,115,.78)';g.fillStyle='rgba(110,247,238,.12)';
          g.beginPath();g.ellipse(target.x,target.y,scale*.40,scale*.095,0,0,TAU);g.fill();g.stroke();g.restore();
        }
        reflector(g,q.x,q.y,scale,scale*.46,e,time,0,null,0,0);
      }else{
        node(g,q,scale,e,time);
      }
    }else if(e.k==='geoShards'){
      const u=clamp(e.age/.45,0,1),boost=clamp((e.bounces||1)-1,0,2);
      g.globalAlpha*=1-u;
      g.save();g.globalCompositeOperation='lighter';
      halo(g,q.x,q.y,scale*(.45+boost*.14)*(1+u*.65),rose);
      g.strokeStyle=`rgba(247,207,115,${.88*(1-u)})`;g.lineWidth=Math.max(1.5,scale*.04*(1-u));
      g.beginPath();g.arc(q.x,q.y,scale*(.18+u*(.68+boost*.22)),0,TAU);g.stroke();
      g.strokeStyle=`rgba(110,247,238,${.72*(1-u)})`;g.lineWidth=Math.max(1.1,scale*.025*(1-u));
      g.beginPath();g.arc(q.x,q.y,scale*(.10+u*(.50+boost*.18)),0,TAU);g.stroke();
      g.restore();
      for(let i=0;i<12;i++){
        const a=e.id+i*TAU/12,r=scale*(.16+u*(.78+boost*.22)),sx=q.x+r*Math.cos(a),sy=q.y+r*Math.sin(a);
        const col=SPECTRUM[i%SPECTRUM.length];
        g.save();g.translate(sx,sy);g.rotate(a+u*2.4);
        g.fillStyle=col;g.beginPath();g.moveTo(0,-4.5-boost);g.lineTo(3,0);g.lineTo(0,4.5+boost);g.lineTo(-3,0);g.closePath();g.fill();
        star(g,0,0,3.2*(1-u*.4),goldHi);
        g.restore();
      }
    }else if(e.k==='geoDash'){
      const a=pt(e.sx,.06,e.sz),b=pt(e.tx,.06,e.tz),pulse=.5+.5*Math.sin(time*5.5);
      const beam=g.createLinearGradient(a.x,a.y,b.x,b.y);
      beam.addColorStop(0,'rgba(110,247,238,.18)');beam.addColorStop(.5,'rgba(247,207,115,.62)');beam.addColorStop(1,'rgba(255,124,176,.65)');
      g.save();g.globalAlpha*=.86;g.strokeStyle=beam;g.lineWidth=Math.max(3.5,scale*.12);g.lineCap='round';
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
      g.strokeStyle=goldHi;g.lineWidth=1.5;g.setLineDash([6,5]);g.lineDashOffset=-time*44;
      g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.setLineDash([]);
      for(let i=0;i<3;i++){
        const u=cycle(time*.9+i/3);
        star(g,a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,Math.max(2.6,scale*.075)*Math.sin(Math.PI*u),i%2?cyan:goldHi);
      }
      g.strokeStyle=gold;g.lineWidth=1.7;g.fillStyle=`rgba(110,247,238,${.14+.1*pulse})`;
      g.beginPath();g.ellipse(b.x,b.y,scale*.26*(1+.08*pulse),scale*.085*(1+.08*pulse),0,0,TAU);g.fill();g.stroke();
      star(g,b.x,b.y,Math.max(3,scale*.08),goldHi);
      g.restore();
    }else if(e.k==='geoLineReady'){
      // Starlight Constellation Sight above Xiao Hong's head
      const p=m.players[e.o],pts=[[p.x-p.dir*.28,p.y+2.18,p.z||0],[p.x+p.dir*.18,p.y+2.46,p.z||0],[p.x+p.dir*.58,p.y+2.12,p.z||0]];
      const proj=pts.map(v=>pt(...v)),pulse=.5+.5*Math.sin(time*6.5);
      g.save();g.globalAlpha*=.92;g.lineCap='round';g.lineJoin='round';
      g.strokeStyle=`rgba(110,247,238,${.35+.24*pulse})`;g.lineWidth=Math.max(4.5,scale*.14);path(pts);g.stroke();
      g.strokeStyle=goldHi;g.lineWidth=2.1;g.setLineDash([5,4]);g.lineDashOffset=-time*46;path(pts);g.stroke();g.setLineDash([]);
      proj.forEach((v,i)=>star(g,v.x,v.y,Math.max(3.2,scale*.085),i===1?cyan:i===2?rose:goldHi));
      g.restore();
    }else if(e.k==='geoPlane'){
      // Grand Celestial Star-Chart Triangle Prism (三棱镜本体升级：星图晶殿 + 鎏金星轨框 + 极光虹扇)
      const a=[e.ax,spatial?.06:e.ay,e.az],b=[e.bx,spatial?.06:e.by,e.bz],c=[e.cx,spatial?.06:e.cy,e.cz];
      const hot=e.hitT==null?0:clamp(1-(m.time-e.hitT)/.65,0,1),warm=e.age<e.warm,pa=pt(...a),pb=pt(...b),pc=pt(...c);
      const cx=(pa.x+pb.x+pc.x)/3,cy=(pa.y+pb.y+pc.y)/3;
      if(spatial){
        const topH=3.7,aT=[a[0],topH,a[2]],bT=[b[0],topH,b[2]],cT=[c[0],topH,c[2]];
        g.save();g.globalAlpha=fade*(warm?.18:.36+hot*.2);
        for(const [f1,f2,f3,f4,col1,col2] of [
          [a,b,bT,aT,'rgba(110,247,238,.38)','rgba(24,42,96,.08)'],
          [b,c,cT,bT,'rgba(247,207,115,.34)','rgba(110,164,255,.07)'],
          [c,a,aT,cT,'rgba(255,124,176,.30)','rgba(42,32,96,.06)'],
        ]){
          const p1=pt(...f1),p3=pt(...f3),fg=g.createLinearGradient(p1.x,p1.y,p3.x,p3.y);
          fg.addColorStop(0,col1);fg.addColorStop(1,col2);
          path([f1,f2,f3,f4],true);g.fillStyle=fg;g.fill();
        }
        g.strokeStyle=hot>.1?white:'rgba(247,207,115,.68)';g.lineWidth=1.25;
        for(const [v,vT] of [[a,aT],[b,bT],[c,cT]]){path([v,vT]);g.stroke();}
        path([aT,bT,cT],true);g.strokeStyle='rgba(110,247,238,.58)';g.stroke();
        g.restore();
      }
      g.save();g.globalAlpha=fade*(warm?.42:.96);
      const glass=g.createLinearGradient(pa.x,pa.y,pc.x,pc.y);
      glass.addColorStop(0,hot>.1?'rgba(255,252,235,.64)':'rgba(110,247,238,.36)');
      glass.addColorStop(.5,hot>.1?'rgba(247,207,115,.48)':'rgba(44,74,148,.34)');
      glass.addColorStop(1,'rgba(255,124,176,.36)');
      path([a,b,c],true);g.fillStyle=glass;g.fill();
      g.save();g.clip();
      // Inscribed rotating celestial astrolabe ring inside the prism plane
      const radius=Math.max(12,Math.hypot(pa.x-cx,pa.y-cy)*.56);
      g.strokeStyle='rgba(247,207,115,.55)';g.lineWidth=1.1;
      g.beginPath();g.arc(cx,cy,radius,0,TAU);g.stroke();
      g.strokeStyle='rgba(110,247,238,.48)';g.setLineDash([4,4]);g.lineDashOffset=-time*18;
      g.beginPath();g.arc(cx,cy,radius*.72,0,TAU);g.stroke();g.setLineDash([]);
      // Specular sweep
      const glint=cycle(time*.48)*2.2-1.1,gx=cx+glint*scale*1.5;
      const gg=g.createLinearGradient(gx-scale*.35,cy-scale,gx+scale*.35,cy+scale);
      gg.addColorStop(0,'rgba(255,255,255,0)');gg.addColorStop(.5,'rgba(255,250,224,.50)');gg.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=gg;g.fillRect(cx-scale*3,cy-scale*3,scale*6,scale*6);
      g.strokeStyle='rgba(255,244,200,.52)';g.lineWidth=1;
      for(const v of [pa,pb,pc]){g.beginPath();g.moveTo(cx,cy);g.lineTo(v.x,v.y);g.stroke();}
      g.restore();
      if(!warm){
        g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=.48+hot*.4;
        g.translate(-1.8,0);path([a,b,c],true);g.strokeStyle=rose;g.lineWidth=1.5;g.stroke();
        g.translate(3.6,0);path([a,b,c],true);g.strokeStyle=cyan;g.lineWidth=1.5;g.stroke();
        g.restore();
      }
      path([a,b,c],true);g.setLineDash(warm?[5,5]:[]);
      g.strokeStyle=hot>.1?white:goldHi;g.lineWidth=warm?1.5:2.3;g.stroke();g.setLineDash([]);
      g.restore();
      // White incident starbeam -> prismatic aurora dispersion fan
      const origin=pt(e.x,spatial?1.15:e.y,e.z||0),dir=m.players[e.o].dir;
      const end=pt(e.x+dir*1.05,spatial?1.48:e.y+.34,e.z||0),start=pt(e.x-dir*.72,spatial?.95:e.y-.14,e.z||0);
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=fade*(warm?.4:hot?1:.85);
      g.strokeStyle='rgba(255,244,200,.52)';g.lineWidth=5.5;g.beginPath();g.moveTo(start.x,start.y);g.lineTo(origin.x,origin.y);g.stroke();
      g.strokeStyle=white;g.lineWidth=2;g.beginPath();g.moveTo(start.x,start.y);g.lineTo(origin.x,origin.y);g.stroke();
      const dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy)||1,nx=-dy/length,ny=dx/length;
      Y.PRISM_SPECTRUM.forEach((h,i)=>{
        const spread=(i-3)*scale*(hot?.14:.09),ex=end.x+nx*spread,ey=end.y+ny*spread;
        const sg=g.createLinearGradient(origin.x,origin.y,ex,ey);
        sg.addColorStop(0,h.color+'ee');sg.addColorStop(.78,h.color+'aa');sg.addColorStop(1,h.color+'00');
        g.strokeStyle=sg;g.lineWidth=hot>.1?5.2:3.6;g.beginPath();g.moveTo(origin.x,origin.y);g.lineTo(ex,ey);g.stroke();
        g.strokeStyle='#ffffffbb';g.lineWidth=1;g.beginPath();g.moveTo(origin.x,origin.y);g.lineTo(origin.x+(ex-origin.x)*.72,origin.y+(ey-origin.y)*.72);g.stroke();
      });
      halo(g,origin.x,origin.y,scale*(.32+hot*.24),cyan);
      star(g,origin.x,origin.y,scale*(.14+hot*.08),white);
      g.restore();
      g.globalAlpha=fade*.98;
      [pa,pb,pc].forEach((v,i)=>star(g,v.x,v.y,warm?4.2:6.4,i===0?goldHi:i===1?cyan:rose));
      const label='余 '+Math.max(0,e.n||0)+' 次',size=clamp(Math.round(scale*.22),11,15);
      g.globalAlpha=life*(opacity<1?.72:1);g.setLineDash([]);
      g.font=Y.canvasFont(size,800);g.textAlign='center';g.textBaseline='middle';
      const w=g.measureText(label).width+14,h=size+8,owner=m.players[e.o];
      const anchor=[pa,pb,pc].reduce((best,v)=>spatial?(Math.abs(v.x-cx)>Math.abs(best.x-cx)?v:best):(v.y<best.y?v:best));
      const avatar=pt(owner.x,owner.y+2.35,owner.z||0);
      const back=Math.sign(pt(owner.x-owner.dir,0,owner.z||0).x-avatar.x)||1;
      const bx=spatial?Y.lerp(cx,anchor.x,.8):Math.abs(anchor.x-avatar.x)<w/2+12?avatar.x+back*(w/2+17):anchor.x;
      const by=anchor.y-h/2-6;
      g.fillStyle=navy;Y.rr(g,bx-w/2,by-h/2,w,h,h/2);g.fill();
      g.strokeStyle=e.n>0?gold:'#77979c';g.lineWidth=1.2;g.stroke();
      g.fillStyle=e.n>0?goldHi:'#b9c9ca';g.fillText(label,bx,by+.5);
    }else if(e.k==='geoRoute'){
      // Celestial Star-Track Route (折线回击星轨光路)
      const a=[e.ax,e.ay,e.az],c=[e.cx,e.cy,e.cz],route=e.route.map(v=>[v.x,v.y,v.z]);
      let colored=!!e.prism;
      route.forEach((point,i)=>{
        const corner=e.route[i],beamCol=colored||corner.prism?cyan:gold;
        const from=route[i-1]||a,p0=pt(...from),p1=pt(...point);
        g.save();g.globalAlpha*=.34;g.strokeStyle=colored||corner.prism?rose:cyan;g.lineWidth=corner.board?8.5:6.5;g.lineCap='round';path([from,point]);g.stroke();g.restore();
        g.save();g.globalAlpha*=.68;g.strokeStyle=white;g.lineWidth=corner.board?2.8:2.1;g.lineCap='round';path([from,point]);g.stroke();g.restore();
        g.save();g.globalAlpha*=.95;g.setLineDash([7,5]);g.lineDashOffset=-time*50;g.lineWidth=corner.board?2.5:2;g.strokeStyle=beamCol;path([from,point]);g.stroke();g.restore();
        for(let j=0;j<2;j++){
          const u=cycle(time*1.6+j/2+i*.27);
          g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=Math.sin(Math.PI*u);
          star(g,p0.x+(p1.x-p0.x)*u,p0.y+(p1.y-p0.y)*u,Math.max(3.2,scale*.08),j?cyan:goldHi);
          g.restore();
        }
        colored||=!!corner.prism;
      });
      g.save();g.globalAlpha*=.80;g.setLineDash([5,5]);g.lineDashOffset=-time*48;g.strokeStyle=colored?cyan:gold;g.lineWidth=2;path([route.at(-1),...(e.arc||[]),c]);g.stroke();g.restore();
      for(const [i,point] of route.entries()){
        const v=pt(...point),dr=e.route[i].board?6.5:4.5;
        halo(g,v.x,v.y,dr*3.4,e.route[i].prism?cyan:rose);
        star(g,v.x,v.y,dr*1.45,e.route[i].prism?cyan:goldHi);
      }
      const end=pt(...c);
      g.save();g.strokeStyle=colored?cyan:gold;g.lineWidth=1.8;
      g.beginPath();g.ellipse(end.x,end.y,scale*.30,scale*.095,0,0,TAU);g.stroke();
      star(g,end.x,end.y,Math.max(3.5,scale*.08),goldHi);g.restore();
    }else{
      const u=clamp(e.age/.3,0,1);
      g.save();g.globalAlpha*=clamp(e.t/.3,0,1)*(1-u*.72);g.lineCap='round';
      g.strokeStyle=gold;g.lineWidth=Math.max(1.8,scale*.048*(1-u));
      g.beginPath();g.arc(q.x,q.y,scale*(.12+.48*u),0,TAU);g.stroke();
      g.strokeStyle=cyan;g.lineWidth=1.3;
      g.beginPath();g.arc(q.x,q.y,scale*(.06+.32*u),0,TAU);g.stroke();
      for(let i=0;i<6;i++){
        const a=i*TAU/6+u*.5,r0=scale*(.14+.3*u),r1=scale*(.24+.64*u);
        g.strokeStyle=SPECTRUM[i];
        g.beginPath();g.moveTo(q.x+Math.cos(a)*r0,q.y+Math.sin(a)*r0);g.lineTo(q.x+Math.cos(a)*r1,q.y+Math.sin(a)*r1);g.stroke();
      }
      g.restore();
    }
    g.restore();
  }

  /** Prismatic Starlight Shuttle Wake (星轨棱镜羽球虹尾) */
  function wake(g,x,y,k,angle,pace,rainbow){
    const length=.44+Math.min(1,pace-1)*1.85;
    const cols=rainbow?['#ff6c96','#ffe682','#6cf7ee','#8eb8ff']:['#ff88b2','#fff0a6','#6cf7ee','#b594ff'];
    g.save();g.translate(x,y);g.rotate(angle);g.scale(k,k);
    g.globalCompositeOperation='lighter';
    for(let i=0;i<cols.length;i++){
      const off=(i-1.5)*.058,tail=-length*(i===1||i===2?1:.78);
      const fade=g.createLinearGradient(tail,0,-.04,0);fade.addColorStop(0,'transparent');fade.addColorStop(1,cols[i]);
      g.fillStyle=fade;g.beginPath();g.moveTo(-.05,off*.24);g.lineTo(tail,off*1.9);g.lineTo(-.26,off+.024);g.closePath();g.fill();
    }
    star(g,-.22,0,.11,goldHi);
    g.restore();
  }

  /** Wardrobe/Portrait Live Sparkle Overlay */
  function portraitSparkle(g,fx,fy,k,time){
    const p1=.5+.5*Math.cos(time*2.8),p2=.5+.5*Math.sin(time*3.3+1.1);
    // Floating crystal gem at (432, 198), chest core at (268, 272), prism tablet center at (358, 298)
    halo(g,fx+432*k,fy+198*k,k*(26+10*p1),cyan);
    halo(g,fx+268*k,fy+272*k,k*(20+8*p2),gold);
    g.save();g.globalAlpha*=.55+.45*p1;
    star(g,fx+432*k,fy+170*k,k*9,white);
    g.globalAlpha=.45+.55*p2;
    star(g,fx+268*k,fy+274*k,k*6.5,goldHi);
    star(g,fx+356*k,fy+274*k,k*6,cyan);
    star(g,fx+231*k,fy+111*k,k*5.5,white);
    g.restore();
  }

  /** Wardrobe Card Background Emblem (Astrolabe + Prism Motif) */
  function crest(g,x,y,r,rot=0){
    g.save();g.translate(x,y);g.rotate(rot);
    g.strokeStyle=gold;g.lineWidth=Math.max(1.2,r*.045);
    g.beginPath();g.arc(0,0,r*.88,0,TAU);g.stroke();
    g.strokeStyle=cyan;g.lineWidth=Math.max(1,r*.032);
    g.beginPath();g.arc(0,0,r*.66,0,TAU);g.stroke();
    g.beginPath();
    for(let i=0;i<3;i++){const a=-Math.PI/2+i*TAU/3;i?g.lineTo(Math.cos(a)*r*.78,Math.sin(a)*r*.78):g.moveTo(Math.cos(a)*r*.78,Math.sin(a)*r*.78);}
    g.closePath();g.strokeStyle=goldHi;g.lineWidth=Math.max(1.2,r*.042);g.stroke();
    star(g,0,0,r*.24,cyan);
    g.restore();
  }

  Y.PrismArt={reflector,node,geometry,wake,portraitSparkle,crest,star,halo};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
