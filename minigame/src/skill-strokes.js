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
function draw(g,spec,x,y,size,dir,u,color,low,passive=false){
  if(!spec||u<=0||u>=1)return;
  const n=low?2:passive?3:5;
  const fade=Math.min(1,u*7,(1-u)*3.5);
  g.save();g.translate(x,y);g.scale(dir*size,size);g.lineJoin='round';g.lineCap='round';
  g.globalAlpha*=fade*(passive?.65:.88);
  for(let i=0;i<n;i++){
    const f=n===1?0:i/(n-1),lane=f-.5,t=Math.max(0,(u-.10*f)/(1-.10*f));
    let dx,dy,angle;
    switch(spec.gesture){
      case 'dash':dx=4*t-1.6*f;dy=lane*.86-.39*Math.sin(t*Math.PI);angle=-.18;break;
      case 'rise':dx=lane*(.62+1.7*t);dy=-3.6*t+f*.6;angle=-1.15+lane*.7;break;
      case 'return':dx=(1-t)*3.6-.5;dy=lane*1.4-Math.sin(t*Math.PI);angle=Math.PI+.36*Math.cos(t*Math.PI);break;
      case 'split':dx=2.7*t;dy=(i%2?1:-1)*t*(.72+1.7*f);angle=(i%2?1:-1)*.52;break;
      case 'orbit':case 'turn':{
        const a=(spec.gesture==='orbit'?TAU:3.9)*(f+.48*t)-2.5;
        dx=Math.cos(a)*(.58+2.25*t);dy=Math.sin(a)*(.52+1.46*t);angle=a+Math.PI/2;break;
      }
      case 'stamp':dx=lane*4.1*t;dy=-Math.sin(Math.PI*t)*(.84+f)+.5*t;angle=lane*1.7;break;
      case 'spread':case 'pulse':{
        const a=spec.gesture==='spread'?-Math.PI*.78+f*1.7:-Math.PI*.93+f*2.3;
        dx=Math.cos(a)*(.60+2.65*t);dy=Math.sin(a)*(.60+2.15*t);angle=a;break;
      }
    }
    g.save();g.translate(dx,dy);g.rotate(angle);
    const scale=(.86-.28*f)*(1-.27*u);g.scale(scale,scale);
    mark(g,i%3===2?spec.accent:spec.material,color,i,u);g.restore();
  }
  g.restore();
}
module.exports={draw,mark};
