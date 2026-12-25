/* 月下美少女 · shared portrait art for Xingxing's limited 'luna' skin.
 * Pure visual decoration; never touches simulation state or RNG. */
(function(G){
  'use strict';
  const Y=G.YY, TAU=Math.PI*2;
  const gold='#ffe9a8', goldHi='#fffbe8', lilac='#b9a6ff', ice='#dff1ff', deep='#6c5ca8';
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
    g.closePath();g.fill();g.restore();
  }
  function star(g,x,y,r,col='#fff7d4',rot=0){
    if(!(r>0))return;
    g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=col;g.beginPath();
    for(let i=0;i<8;i++){const a=i*TAU/8-Math.PI/2,rr=i%2?r*.36:r;i?g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr):g.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);}
    g.closePath();g.fill();g.restore();
  }

  /** Soft moon halo + drifting starlight over the painted portrait (548×820 space). */
  function portraitSparkle(g,fx,fy,k,time){
    const p1=.5+.5*Math.cos(time*2.4),p2=.5+.5*Math.sin(time*3.0+1.1),p3=.5+.5*Math.sin(time*2.1+.4);
    g.save();g.globalCompositeOperation='lighter';
    for(const [cx,cy,rad,c0,c1] of [
      [290,24,34+12*p1,'rgba(255,250,225,0.46)','rgba(185,166,255,0)'],   // crescent tiara
      [270,305,24+8*p2,'rgba(255,240,180,0.40)','rgba(108,92,168,0)'],     // belt moon buckle
      [345,432,22+7*p3,'rgba(255,250,225,0.34)','rgba(185,166,255,0)'],    // skirt crescent
      [295,478,20+6*p1,'rgba(214,236,255,0.32)','rgba(108,92,168,0)'],     // skirt crescent
      [250,730,18+5*p2,'rgba(255,250,225,0.30)','rgba(185,166,255,0)'],    // boot crescent
      [110,128,22+7*p3,'rgba(255,250,225,0.34)','rgba(185,166,255,0)'],      // racket moon
    ]){
      const halo=g.createRadialGradient(fx+cx*k,fy+cy*k,0,fx+cx*k,fy+cy*k,rad*k);
      halo.addColorStop(0,c0);halo.addColorStop(1,c1);
      g.fillStyle=halo;g.beginPath();g.arc(fx+cx*k,fy+cy*k,rad*k,0,TAU);g.fill();
    }
    for(const [px,py,ph,sz,col] of [
      [325,88,0,8.4,goldHi],[247,155,1.3,5.8,ice],[322,145,2.2,6.2,goldHi],
      [270,305,3.1,7.4,goldHi],[345,432,4.0,6.2,lilac],[295,478,4.8,6.6,goldHi],
      [250,730,5.5,6.0,ice],[110,128,6.2,7.0,goldHi],[392,212,1.8,5.2,ice],[140,330,3.7,5.0,lilac],
    ]){
      const p=.40+.60*Math.max(0,Math.sin(time*2.6+ph));
      g.globalAlpha=p*.92;
      glint(g,fx+px*k,fy+(py+Math.sin(time*1.7+ph)*4)*k,sz*k*(.75+.35*p),col);
    }
    g.restore();
  }

  /** Moon-and-stars crest for the wardrobe skin card backdrop. */
  function crest(g,x,y,r,rot=0){
    g.save();g.translate(x,y);g.rotate(rot);
    g.strokeStyle='rgba(255,233,168,.62)';g.lineWidth=Math.max(1.2,r*.042);
    g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
    g.strokeStyle='rgba(185,166,255,.52)';g.lineWidth=Math.max(1,r*.03);
    g.beginPath();g.arc(0,0,r*.78,0,TAU);g.stroke();
    crescent(g,-r*.06,-r*.14,r*.44,-.32,'rgba(255,233,168,.82)');
    star(g,r*.36,-r*.32,r*.14,'rgba(255,251,232,.9)');
    star(g,-r*.40,r*.32,r*.10,'rgba(185,166,255,.8)');
    g.strokeStyle='rgba(185,166,255,.8)';g.lineWidth=Math.max(1.2,r*.04);g.lineCap='round';
    for(let i=0;i<2;i++){
      const yy=r*(.28+i*.16);
      g.beginPath();g.moveTo(-r*.56,yy);g.quadraticCurveTo(-r*.22,yy-r*.12,0,yy);g.quadraticCurveTo(r*.22,yy+r*.12,r*.56,yy);g.stroke();
    }
    glint(g,r*.32,-r*.36,r*.15,goldHi);
    g.restore();
  }

  Y.LunaArt={portraitSparkle,crest,glint,crescent,star};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
