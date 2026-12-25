'use strict';
// The portrait loads only on a trial surface. The mask is
// drawn directly in head space so the dealer still uses the real racket rig.
function image(ui,id){
  const store=ui.nightArt||={};
  if(store[id])return store[id].ready?store[id].img:null;
  const img=ui.P.wx?.createImage?.()||(typeof Image==='function'?new Image():null);
  if(!img)return null;
  const item=store[id]={img};
  img.onload=()=>{item.ready=true;ui.app.requestDraw();};
  img.onerror=()=>{item.failed=true;};
  img.src='assets/cup/'+id+'.jpg';
  return null;
}
function mask(g,P,p,opts){
  const [x,y]=P.hd;
  g.save();g.translate(x,y);g.scale(.0037,-.0037);
  g.lineJoin='round';g.lineCap='round';
  const poly=(c,pts,line='#0c1523',width=2)=>{
    g.beginPath();
    pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
    g.closePath();g.fillStyle=c;g.fill();
    if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke();}
  };
  const gold='#ffcc69',dark='#102139',red='#bd3729',teal='#217779';
  // High collar and windblown streamers trail the free shoulder.
  const sway=Math.sin((opts.time||0)*5)*3-(p.vx||0)*p.dir*1.8;
  poly(dark,[[-22,3],[-62,19],[-41,51],[-23,72],[18,42],[34,20]],gold);
  poly(teal,[[-32,24],[-102,35+sway],[-80,49+sway],[-119,60+sway],[-35,49]]);
  poly(red,[[-24,23],[-92,28+sway],[-52,37+sway],[-113,44+sway],[-30,41]],null);
  poly('#091224',[[-41,-22],[27,-30],[36,13],[13,47],[-21,42],[-38,20]]);
  poly('#eed8ac',[[-28,-20],[34,-16],[39,7],[27,32],[13,42],[-12,26]]);
  poly('#bba589',[[-28,-20],[-7,7],[13,42],[-12,26]],null);
  poly(red,[[-22,-17],[11,8],[10,23],[-9,7],[-17,-4]],null);
  poly(red,[[32,-14],[19,5],[20,17],[34,-2]],null);
  poly(dark,[[-15,-4],[9,7],[9,16],[-2,11]]);
  poly(gold,[[-10,0],[7,8],[8,13],[-1,8]],null);
  poly(dark,[[23,8],[37,-5],[31,9],[22,14]]);
  poly(gold,[[25,9],[34,0],[30,8],[24,12]],null);
  poly('#6b2c2b',[[9,27],[21,27],[14,32]],null);
  poly('#10203b',[[-78,-16],[1,-63],[82,-13],[25,-7],[-50,-10]],gold,3);
  poly('#273e51',[[-67,-17],[-1,-59],[-30,-17]],null);
  poly(teal,[[-14,-20],[2,-58],[14,-20]],null);
  for(const [px,py,r,c] of [[8,-37,11,gold],[8,-37,7,'#925022'],[8,-37,4,dark]]){
    g.fillStyle=c;g.beginPath();g.arc(px,py,r,0,Math.PI*2);g.fill();
  }
  poly('#e7552d',[[-52,-14],[-47,-14],[-51+sway,24],[-61+sway,30]],null);
  poly(gold,[[-56+sway,12],[-50+sway,14],[-50+sway,19],[-58+sway,17]],null);
  g.restore();
}
function portrait(ui,x,y,w,h){
  const img=image(ui,'dealer'),g=ui.g;
  ui.rect(x,y,w,h,'#0b2530',10,'#be914b',1);
  g.save();ui.YY.rr(g,x,y,w,h,10);g.clip();
  if(img){
    const scale=Math.max(w/420,h/630);
    g.drawImage(img,x+(w-scale*420)/2,y,420*scale,630*scale);
  }else{
    g.translate(x+w*.5,y+h*.38);g.scale(w*1.48,-w*1.48);mask(g,{hd:[0,0]},{},{time:0});
  }
  g.restore();
  ui.rect(x,y+h-54,w,54,ui.grad(x,y+h-54,x,y+h,[[0,'rgba(5,12,21,0)'],[.86,'#08141f']]),7);
  ui.text('夜 枭',x+w/2,y+h-31,19,'#ffdf95',900,'center',w-8);
  ui.text('黑 市 商 人',x+w/2,y+h-13,10,'#fff0c4',700,'center',w-6);
}
function avatar(ui,g,x,y,r){
  const img=image(ui,'dealer');
  if(img)g.drawImage(img,45,35,330,330,x-r,y-r,r*2,r*2);
  else{g.save();g.translate(x,y);g.scale(4*r,-4*r);mask(g,{hd:[0,0]},{},{time:0});g.restore();}
}
module.exports={portrait,mask,avatar};
