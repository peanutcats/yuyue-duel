/* 酷甜电波 · shared portrait, crest, hologram & neon-wave art for Ranran's limited 'vibe' skin.
 * Pure visual decoration; never touches simulation state or RNG. */
(function(G){
  'use strict';
  const Y=G.YY, TAU=Math.PI*2;
  const pink='#ff4fd8', cyan='#5ef2ff', ice='#e9fcff', ink='#141022', violet='#b98cff', silver='#d8e4f5';

  function neon(g,x0=-13,y0=-13,x1=13,y1=13){
    const gr=g.createLinearGradient(x0,y0,x1,y1);
    gr.addColorStop(0,pink);gr.addColorStop(.52,violet);gr.addColorStop(1,cyan);return gr;
  }

  function bolt(g,x,y,r,rot=0,col=pink){
    if(!(r>0))return;
    g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=col;g.beginPath();
    g.moveTo(r*.12,-r);g.lineTo(-r*.56,r*.06);g.lineTo(-r*.04,r*.06);
    g.lineTo(-r*.22,r);g.lineTo(r*.58,-r*.08);g.lineTo(r*.06,-r*.08);
    g.closePath();g.fill();g.restore();
  }

  function glint(g,x,y,r,col=ice){
    if(!(r>0))return;
    g.save();g.fillStyle=col;g.beginPath();
    g.moveTo(x-r,y);g.lineTo(x-r*.22,y-r*.22);g.lineTo(x,y-r*1.32);g.lineTo(x+r*.22,y-r*.22);
    g.lineTo(x+r,y);g.lineTo(x+r*.22,y+r*.22);g.lineTo(x,y+r*1.32);g.lineTo(x-r*.22,y+r*.22);
    g.closePath();g.fill();g.restore();
  }

  function bow(g,x,y,r,rot=0,col=pink){
    if(!(r>0))return;
    g.save();g.translate(x,y);g.rotate(rot);
    const fill=g.createLinearGradient(-r,-r,r,r);fill.addColorStop(0,col);fill.addColorStop(.6,violet);fill.addColorStop(1,cyan);
    g.fillStyle=fill;
    for(const s of [-1,1]){
      g.beginPath();g.moveTo(0,0);
      g.quadraticCurveTo(s*r*.75,-r*.72,s*r,-r*.18);
      g.quadraticCurveTo(s*r*.82,r*.54,0,r*.14);
      g.closePath();g.fill();
    }
    g.fillStyle=ice;g.beginPath();g.arc(-r*.12,-r*.10,r*.09,0,TAU);g.fill();
    g.fillStyle=cyan;g.beginPath();g.arc(0,0,r*.24,0,TAU);g.fill();
    g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=Math.max(.6,r*.07);g.beginPath();g.arc(0,0,r*.24,0,TAU);g.stroke();
    g.restore();
  }

  /** Equalizer wave: a compact set of glowing bars used by skill bursts and the crest. */
  function wave(g,x,y,r,time=0,alpha=1,col=cyan){
    if(!(r>0))return;
    const hs=[.28,.55,.38,.82,.48,.66,.32,.5,.24];
    g.save();g.globalAlpha*=alpha;g.lineCap='round';
    for(let i=0;i<hs.length;i++){
      const bx=x+(i-(hs.length-1)/2)*r*.22;
      const bh=r*hs[i]*(.78+.22*Math.sin(time*5.2+i*1.3));
      g.strokeStyle=i%3===0?pink:(i%3===1?cyan:ice);
      g.lineWidth=Math.max(1.1,r*.075);
      g.beginPath();g.moveTo(bx,y-bh*.5);g.lineTo(bx,y+bh*.5);g.stroke();
    }
    g.restore();
  }

  /** Holographic shard with a pink-to-cyan glass gradient. */
  function shard(g,x,y,r,rot=0,alpha=.65,col=cyan){
    if(!(r>0))return;
    g.save();g.translate(x,y);g.rotate(rot);g.globalAlpha*=alpha;
    const fill=g.createLinearGradient(-r,-r,r,r);
    fill.addColorStop(0,col);fill.addColorStop(.48,ice);fill.addColorStop(1,pink);
    g.fillStyle=fill;g.beginPath();g.moveTo(0,-r*1.15);g.lineTo(r*.62,-r*.1);g.lineTo(r*.18,r*1.1);g.lineTo(-r*.58,r*.25);g.closePath();g.fill();
    g.strokeStyle='rgba(233,252,255,.72)';g.lineWidth=Math.max(.7,r*.055);g.stroke();
    g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=Math.max(.5,r*.035);g.beginPath();g.moveTo(-r*.16,-r*.55);g.lineTo(r*.22,r*.26);g.stroke();
    g.restore();
  }

  /** Neon cyber-wave halo + drifting bolts, glints and equalizer accents over the key art (548×820 space). */
  function portraitSparkle(g,fx,fy,k,time){
    const p1=.5+.5*Math.cos(time*2.8),p2=.5+.5*Math.sin(time*3.2+1.0),p3=.5+.5*Math.sin(time*2.3+.5);
    g.save();g.globalCompositeOperation='lighter';
    for(const [cx,cy,rad,c0,c1] of [
      [196,66,36+11*p1,'rgba(94,242,255,0.40)','rgba(94,242,255,0)'],     // holographic bow
      [165,118,26+8*p2,'rgba(255,79,216,0.34)','rgba(255,79,216,0)'],      // headphones
      [402,96,30+9*p3,'rgba(94,242,255,0.36)','rgba(94,242,255,0)'],       // neon racket
      [276,360,23+7*p1,'rgba(255,79,216,0.30)','rgba(255,79,216,0)'],      // equalizer belt
      [236,438,23+8*p2,'rgba(94,242,255,0.30)','rgba(94,242,255,0)'],      // holo skirt
      [148,236,25+8*p3,'rgba(255,79,216,0.30)','rgba(255,79,216,0)'],      // cropped jacket
      [184,724,23+6*p1,'rgba(94,242,255,0.28)','rgba(94,242,255,0)'],      // chunky sneakers
    ]){
      const halo=g.createRadialGradient(fx+cx*k,fy+cy*k,0,fx+cx*k,fy+cy*k,rad*k);
      halo.addColorStop(0,c0);halo.addColorStop(1,c1);
      g.fillStyle=halo;g.beginPath();g.arc(fx+cx*k,fy+cy*k,rad*k,0,TAU);g.fill();
    }
    for(const [px,py,ph,sz,col,kind] of [
      [206,48,0,8.0,pink,'bolt'],[168,120,1.1,6.2,cyan,'glint'],[420,92,2.0,6.0,ice,'glint'],
      [356,142,2.9,7.0,cyan,'bolt'],[296,360,3.8,5.6,pink,'glint'],[226,450,4.5,6.5,pink,'bolt'],
      [140,230,5.2,5.8,cyan,'glint'],[350,468,5.9,5.6,ice,'glint'],[180,744,6.3,5.2,cyan,'glint'],
      [262,694,1.7,5.0,pink,'glint'],
    ]){
      const p=.42+.58*Math.max(0,Math.sin(time*2.9+ph));
      g.globalAlpha=p*.92;
      const sx=fx+px*k, sy=fy+(py+Math.sin(time*1.9+ph)*4.5)*k;
      if(kind==='bolt') bolt(g,sx,sy,sz*k*(.8+.3*p),.18*Math.sin(time+ph),col);
      else glint(g,sx,sy,sz*k*(.75+.35*p),col);
    }
    // Two tiny equalizer signals floating near the skirt / racket, kept out of the face.
    g.globalAlpha=.55+.25*p2;
    wave(g,fx+310*k,fy+394*k,34*k,time,.85,cyan);
    g.restore();
  }

  /** Premium headphone-bow crest with segmented neon halo & equalizer, for wardrobe/card backdrops. */
  function crest(g,x,y,r,rot=0){
    g.save();g.translate(x,y);g.rotate(rot);
    // segmented outer halo
    g.lineCap='round';
    for(let i=0;i<12;i++){
      const a0=i*TAU/12+.08,a1=(i+1)*TAU/12-.16;
      g.strokeStyle=i%3===0?'rgba(255,79,216,.78)':'rgba(94,242,255,.50)';
      g.lineWidth=Math.max(1.2,r*(i%3===0?.055:.028));
      g.beginPath();g.arc(0,0,r*.95,a0,a1);g.stroke();
    }
    g.strokeStyle='rgba(94,242,255,.32)';g.lineWidth=Math.max(1,r*.024);
    g.beginPath();g.arc(0,0,r*.78,0,TAU);g.stroke();
    // glass disc
    const disc=g.createRadialGradient(-r*.18,-r*.22,r*.06,0,0,r*.74);
    disc.addColorStop(0,'rgba(82,54,124,.46)');disc.addColorStop(.55,'rgba(29,20,48,.20)');disc.addColorStop(1,'rgba(11,8,20,0)');
    g.fillStyle=disc;g.beginPath();g.arc(0,0,r*.74,0,TAU);g.fill();
    // headphone arc + ear cups
    g.strokeStyle='rgba(94,242,255,.76)';g.lineWidth=Math.max(1.5,r*.06);
    g.beginPath();g.arc(0,r*.06,r*.53,Math.PI*1.08,Math.PI*1.92);g.stroke();
    for(const s of [-1,1]){
      g.fillStyle='rgba(22,15,38,.85)';g.strokeStyle='rgba(94,242,255,.86)';g.lineWidth=Math.max(1.2,r*.04);
      g.beginPath();g.ellipse(s*r*.54,r*.09,r*.12,r*.19,0,0,TAU);g.fill();g.stroke();
      g.fillStyle='rgba(255,79,216,.78)';g.beginPath();g.ellipse(s*r*.54,r*.09,r*.045,r*.085,0,0,TAU);g.fill();
    }
    // equalizer bottom
    wave(g,0,r*.47,r*.32,rot*3+.4,.92,cyan);
    // bow, bolt, shards
    bow(g,-r*.02,-r*.24,r*.34,-.10,'rgba(255,79,216,.95)');
    bolt(g,r*.38,-r*.34,r*.19,.15,'rgba(94,242,255,.95)');
    shard(g,-r*.43,r*.30,r*.16,-.55,.72,cyan);
    glint(g,r*.42,r*.18,r*.12,ice);
    g.restore();
  }

  Y.VibeArt={portraitSparkle,crest,bolt,glint,bow,wave,shard,neon,palette:{pink,cyan,ice,ink,violet,silver}};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
