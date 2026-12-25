'use strict';
const TAU=2*Math.PI;

// Tiny illustrated fragments, drawn in local units. The broad coloured
// silhouette survives on small courts; the inner cut or glint reads up close.
function stroke(g,color,width,points){
  g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(points[0],points[1]);
  for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
  g.stroke();
}
function poly(g,color,points){
  g.fillStyle=color;g.beginPath();g.moveTo(points[0],points[1]);
  for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
  g.closePath();g.fill();
}
function oval(g,color,x,y,rx,ry,angle=0){
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,angle,0,TAU);g.fill();
}
function crescent(g,color,rise){
  g.fillStyle=color;g.beginPath();g.moveTo(-1,.23);
  g.bezierCurveTo(-.35,-rise,.65,-rise,1,-.08);
  g.quadraticCurveTo(.50,-rise*.42,-1,.23);g.fill();
}
function mark(g,material,color,i,u){
  const light='#fff6da',pearl='#d9ffff',dark='#354c60';
  switch(material){
    case 'air':case 'steam':
      crescent(g,material==='air'?pearl:'#ffedce',.53);
      g.strokeStyle=color;g.lineWidth=.11;g.beginPath();g.moveTo(-.72,.46);g.quadraticCurveTo(-.12,.08,.48,.18);g.stroke();break;
    case 'surf':case 'undertow':case 'drop':
      if(material==='drop'){oval(g,'#358bc7',0,0,.26,.58,-.48);oval(g,pearl,-.09,-.13,.078,.22,-.48);break;}
      g.fillStyle=material==='surf'?'#23b4c9':'#5283bf';g.beginPath();g.moveTo(-.98,.4);
      g.bezierCurveTo(-.38,.36,-.09,-.69,.57,-.48);g.quadraticCurveTo(.86,-.41,.71,-.11);
      g.quadraticCurveTo(.32,-.42,.31,-.04);g.quadraticCurveTo(.31,.32,.92,.30);g.closePath();g.fill();
      g.strokeStyle=pearl;g.lineWidth=.11;g.beginPath();g.moveTo(-.57,.21);g.quadraticCurveTo(.22,-.78,.62,-.42);g.stroke();break;
    case 'glass':case 'mirror':case 'ice':
      poly(g,color,[-.85,.26,-.18,-.39,.77,-.22,.36,.31,-.21,.47]);
      poly(g,pearl,[-.18,-.39,.77,-.22,-.16,.02]);stroke(g,material==='mirror'?'#7a85bc':'#7098ac',.075,[-.16,.02,.36,.31]);
      if(material==='ice')stroke(g,pearl,.08,[-.73,-.21,-.39,-.53,-.5,-.76]);break;
    case 'silk':case 'wire':case 'vine':case 'brush':case 'ink':
      g.fillStyle=color;g.beginPath();g.moveTo(-1,.19);g.bezierCurveTo(-.35,-.66,.04,.56,.92,-.32);
      g.bezierCurveTo(.21,.72,-.27,-.17,-1,.31);g.fill();
      if(material==='vine'){oval(g,'#cde784',.24,-.13,.28,.105,-.65);oval(g,'#81ac58',-.23,.15,.21,.085,.4);}
      else if(material==='ink'||material==='brush'){oval(g,color,.98,-.39,.11,.058,-.5);stroke(g,light,.055,[-.7,.12,-.43,.035,-.2,.08]);}
      else{stroke(g,light,.07,[-.76,.10,-.41,-.04,-.11,.05]);if(material==='wire')oval(g,pearl,.82,-.28,.12,.12);}
      break;
    case 'star':case 'bell':
      poly(g,color,[0,-.74,.19,-.18,.72,0,.19,.17,0,.70,-.17,.16,-.64,0,-.17,-.16]);
      poly(g,light,[0,-.50,.09,-.07,.39,0,0,.03]);if(material==='bell')crescent(g,light,.30);break;
    case 'gear':case 'metal':case 'pan':case 'coin':
      if(material==='gear'){
        g.fillStyle=color;g.beginPath();
        for(let j=0;j<24;j++){const a=TAU*j/24,r=j%4<2?.64:.46;j?g.lineTo(r*Math.cos(a),r*Math.sin(a)):g.moveTo(r,0);}
        g.closePath();g.fill();oval(g,dark,0,0,.22,.22);
      }else{
        const face=material==='coin'?'#fbd276':color;
        oval(g,dark,0,.07,.60,.39,-.28);oval(g,face,-.045,-.035,.57,.33,-.28);
        g.strokeStyle=light;g.lineWidth=.085;g.beginPath();g.ellipse(-.05,-.06,.39,.21,-.28,3.28,5.95);g.stroke();
        if(material==='pan')stroke(g,dark,.16,[.47,-.20,.96,-.40]);
      }break;
    case 'data':case 'static':case 'relay':case 'key':
      stroke(g,color,.16,[-.89,.23,-.45,.23,-.45,-.23,.20,-.23,.20,.06,.72,.06]);
      g.fillStyle=pearl;g.fillRect(.57,-.26,.23,.20);
      if(material==='key'){g.strokeStyle=color;g.lineWidth=.11;g.strokeRect(-.47,-.43,.81,.67);}
      if(material==='static'){g.fillStyle=color;g.fillRect(-.72,-.49,.31,.13);g.fillRect(.22,.30,.39,.13);}break;
    case 'fold':case 'paper':case 'film':case 'shutter':
      poly(g,material==='film'||material==='shutter'?dark:light,[-.79,-.25,.55,-.46,.85,.24,-.51,.42]);
      if(material==='film'||material==='shutter'){
        g.fillStyle=color;g.fillRect(-.38,-.18,.55,.33);
        for(const x of [-.54,-.17,.2])g.fillRect(x,-.31,.12,.08);
      }else{poly(g,color,[-.79,-.25,.02,.06,.85,.24,-.51,.42]);stroke(g,'#a98567',.07,[-.78,-.25,.02,.06,.55,-.46]);}
      break;
    case 'quill':case 'seed':
      g.fillStyle=color;g.beginPath();g.moveTo(-.72,.44);g.quadraticCurveTo(-.58,-.51,.75,-.50);
      g.quadraticCurveTo(.35,.37,-.72,.44);g.fill();
      stroke(g,light,.078,[-.78,.48,.49,-.31]);
      if(material==='quill')stroke(g,light,.06,[-.27,-.11,-.11,.02,.23,.01]);else oval(g,'#815f45',-.64,.43,.16,.11);break;
    case 'bone':
      stroke(g,color,.30,[-.50,.25,.46,-.24]);
      for(const sign of [-1,1]){oval(g,color,.48*sign,-.24*sign-.11,.20,.20);oval(g,light,.54*sign,-.24*sign+.09,.19,.15);}break;
    case 'wood':case 'clapper':case 'stamp':
      poly(g,color,[-.68,.14,.41,-.48,.65,-.10,-.46,.48]);
      stroke(g,light,.07,[-.44,.17,.33,-.26]);
      if(material==='clapper')stroke(g,'#634b48',.16,[-.41,-.12,.36,.32]);
      if(material==='stamp'){g.fillStyle='#c34e49';g.fillRect(-.42,.34,.81,.14);}break;
    case 'stone':
      poly(g,color,[-.66,.15,-.24,-.50,.43,-.32,.65,.22,-.13,.46]);
      poly(g,light,[-.66,.15,-.24,-.50,.03,-.03]);break;
    case 'sole':case 'chalk':case 'pencil':
      for(let j=0;j<3;j++){const d=j*.21;stroke(g,j===1?light:color,.13-j*.025,[-.80+d,.33-d,.30+d,-.23-d]);}
      if(material==='pencil')poly(g,'#e3be81',[.52,-.21,.74,-.45,.92,-.50,.82,-.29]);break;
    case 'leather':
      oval(g,'#df8c4a',0,0,.53,.48);g.strokeStyle='#744932';g.lineWidth=.08;g.beginPath();
      g.moveTo(-.48,-.18);g.quadraticCurveTo(.05,-.05,.49,.14);g.moveTo(-.24,.41);g.quadraticCurveTo(.24,0,.02,-.46);g.stroke();break;
    default:break;
  }
}

// World-projected hand/foot origin, with the court mirror applied exactly once.
// The gesture defines travel as well as the number, size and orientation of marks.
function gesturePos(gesture, f, lane, t, i) {
  switch (gesture) {
    case 'dash': return [4.2 * t - 1.5 * f, lane * .92 - .42 * Math.sin(t * Math.PI), -.18];
    case 'rise': return [lane * (.66 + 1.85 * t), -3.85 * t + f * .58, -1.15 + lane * .72];
    case 'return': return [(1 - t) * 3.8 - .5, lane * 1.48 - Math.sin(t * Math.PI), Math.PI + .36 * Math.cos(t * Math.PI)];
    case 'split': return [2.9 * t, (i % 2 ? 1 : -1) * t * (.78 + 1.8 * f), (i % 2 ? 1 : -1) * .52];
    case 'orbit': case 'turn': {
      const a = (gesture === 'orbit' ? TAU : 4.1) * (f + .52 * t) - 2.5;
      return [Math.cos(a) * (.64 + 2.38 * t), Math.sin(a) * (.56 + 1.54 * t), a + Math.PI / 2];
    }
    case 'stamp': return [lane * 4.3 * t, -Math.sin(Math.PI * t) * (.92 + f) + .52 * t, lane * 1.72];
    case 'spread': case 'pulse':
    default: {
      const a = gesture === 'spread' ? -Math.PI * .78 + f * 1.72 : -Math.PI * .94 + f * 2.34;
      return [Math.cos(a) * (.64 + 2.8 * t), Math.sin(a) * (.64 + 2.25 * t), a];
    }
  }
}

function drawOriginBurst(g, gesture, color, u, passive, low) {
  if (u >= .52) return;
  const p = Math.min(1, u / .52);
  const ease = 1 - (1 - p) ** 3;
  const alpha = (1 - p) * (passive ? .55 : .85);
  g.save();
  g.globalCompositeOperation = 'lighter';
  // 1) Crisp luminous core flash at ignition
  if (p < .45) {
    const coreA = (1 - p / .45) * (passive ? .45 : .78);
    const r = .65 + ease * (passive ? 1.15 : 1.75);
    g.globalAlpha = coreA;
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, '#fffdf2');
    gr.addColorStop(.38, color);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  }
  // 2) Directional gesture ring / shock crescent
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = Math.max(.08, (.22 - .13 * p) * (passive ? .8 : 1));
  if (gesture === 'dash' || gesture === 'split') {
    const r = .75 + ease * 2.2;
    g.beginPath(); g.arc(ease * .9, 0, r, -.95, .95); g.stroke();
    if (!low) {
      g.strokeStyle = '#fff9e6'; g.lineWidth *= .42;
      g.beginPath(); g.arc(ease * 1.05, 0, r * .82, -.68, .68); g.stroke();
    }
  } else if (gesture === 'rise') {
    const r = .72 + ease * 1.9;
    g.beginPath(); g.arc(0, -ease * .85, r, -Math.PI * .82, -Math.PI * .18); g.stroke();
  } else if (gesture === 'stamp') {
    const rx = .9 + ease * 2.55, ry = rx * .36;
    g.beginPath(); g.ellipse(0, .25, rx, ry, 0, 0, TAU); g.stroke();
  } else if (gesture === 'orbit' || gesture === 'turn') {
    const r = .75 + ease * 2.0, spin = p * 2.8;
    for (let k = 0; k < 2; k++) {
      g.beginPath(); g.arc(0, 0, r, spin + k * Math.PI, spin + k * Math.PI + 1.55); g.stroke();
    }
  } else {
    const r = .68 + ease * 2.15;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    if (!low) {
      g.strokeStyle = '#fff9e6'; g.lineWidth *= .42;
      g.beginPath(); g.arc(0, 0, r * .68, 0, TAU); g.stroke();
    }
  }
  g.restore();
}

function draw(g,spec,x,y,size,dir,u,color,low,passive=false){
  if(!spec||u<=0||u>=1)return;
  const n=low?3:passive?4:6;
  const fade=Math.min(1,u*7.5,(1-u)*3.4);
  g.save();g.translate(x,y);g.scale(dir*size,size);g.lineJoin='round';g.lineCap='round';
  g.globalAlpha*=fade*(passive?.72:.94);
  drawOriginBurst(g, spec.gesture, color, u, passive, low);
  for(let i=0;i<n;i++){
    const f=n===1?0:i/(n-1),lane=f-.5,t=Math.max(0,(u-.09*f)/(1-.09*f));
    const [dx,dy,angle]=gesturePos(spec.gesture,f,lane,t,i);
    // Tapered glowing motion wake behind each animated skill fragment
    if(!low&&t>.05){
      const t0=Math.max(0,t-.20);
      const [px,py]=gesturePos(spec.gesture,f,lane,t0,i);
      const mx=(px+dx)*.5,my=(py+dy)*.5-(spec.gesture==='rise'?0:.14);
      g.save();
      g.globalCompositeOperation='lighter';
      g.globalAlpha*=(1-u)*.62;
      g.strokeStyle=color;g.lineWidth=.22*(1-.3*f);
      g.beginPath();g.moveTo(px,py);g.quadraticCurveTo(mx,my,dx,dy);g.stroke();
      g.strokeStyle='#fffbe8';g.lineWidth=.085*(1-.3*f);
      g.beginPath();g.moveTo((px+dx)*.35,(py+dy)*.35);g.lineTo(dx,dy);g.stroke();
      g.restore();
    }
    g.save();g.translate(dx,dy);g.rotate(angle);
    const scale=(.94-.26*f)*(1-.22*u);g.scale(scale,scale);
    if(!low&&i%2===0){
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=.34;
      g.fillStyle=color;g.beginPath();g.arc(0,0,.95,0,TAU);g.fill();g.restore();
    }
    mark(g,i%3===2?spec.accent:spec.material,color,i,u);
    g.restore();
    // Delicate trailing sparkle motes peeling off the gesture arc
    if(!low&&!passive&&i%2===0&&t>.12&&t<.88){
      const t1=Math.max(0,t-.12);
      const [sx,sy]=gesturePos(spec.gesture,f,lane,t1,i);
      const jitter=((i*7+3)%5-2)*.14;
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=(1-t)*.78;
      g.fillStyle='#fff9df';
      g.beginPath();g.arc(sx+jitter,sy-jitter*.7,.12*(1-t*.5),0,TAU);g.fill();
      g.restore();
    }
  }
  g.restore();
}
module.exports={draw,mark};
