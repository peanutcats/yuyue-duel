'use strict';

// Vector enamel awards. The same pieces are used on the invitation, trophy
// shelf and champion presentation, in the native canvas coordinate system.
const styles={
  rookie:{venue:'bamboo',dark:'#295849',mid:'#69aa89',light:'#d4f3ce',form:0},
  open:{venue:'harbor',dark:'#244e69',mid:'#80bfd3',light:'#def8ff',form:1},
  masters:{venue:'aurora',dark:'#875626',mid:'#e1ae59',light:'#ffefb5',form:2},
};
function polygon(g,points,fill,stroke){
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
}
function trophy(ui,id,cx,cy,size,lit=true){
  const g=ui.g,s=styles[id], light=lit?s.light:'#a1b6c4', mid=lit?s.mid:'#5f7788',dark=lit?s.dark:'#2e4556';
  g.save();g.translate(cx,cy);g.scale(size/100,size/100);
  const metal=ui.grad(-26,-18,28,12,[[0,dark],[.19,mid],[.41,light],[.56,mid],[.83,dark],[1,mid]]);
  // Recessed handles and the small gaps between the handle and the bowl
  // stay legible even at the small size in the bracket's centre.
  for(const dir of [-1,1]){
    g.save();g.scale(dir,1);g.beginPath();g.moveTo(16,-24);g.lineTo(38,-27);
    g.bezierCurveTo(38,-6,29,2,17,1);g.lineWidth=5;g.strokeStyle=mid;g.stroke();
    g.lineWidth=1;g.strokeStyle=light;g.stroke();g.restore();
  }
  const rim=s.form===0?23:s.form===1?27:29;
  polygon(g,[[-rim,-28],[rim,-28],[rim-4,-8],[13,6],[5,12],[-5,12],[-13,6],[-rim+4,-8]],metal,light);
  polygon(g,[[-rim+2,-24],[-rim+8,-23],[-8,6],[-14,0]],light);
  polygon(g,[[2,-25],[rim-4,-24],[15,-3],[5,7]],dark);
  polygon(g,[[-4,11],[5,11],[4,21],[10,25],[13,28],[-13,28],[-10,25],[-3,21]],metal);
  polygon(g,[[-17,28],[17,28],[21,34],[-21,34]],'#243849',mid);
  polygon(g,[[-22,34],[22,34],[25,40],[-25,40]],metal);
  g.lineWidth=2.4;g.strokeStyle=light;g.beginPath();g.moveTo(-rim,-29);g.lineTo(rim,-29);g.stroke();
  if(s.form===2)polygon(g,[[-12,-29],[-15,-40],[-5,-35],[0,-46],[6,-35],[15,-40],[12,-29]],metal,light);
  if(s.form===1){
    for(const dir of [-1,1]){g.save();g.scale(dir,1);polygon(g,[[23,-14],[41,-32],[36,-18],[25,-5]],mid,light);g.restore();}
  }
  ui.icon(s.form===0?'steps':s.form===1?'bolt':'star',0,-12,13,dark);
  g.restore();
}
function stadium(ui,venue,x,y,w,h,tone){
  const g=ui.g;
  g.save();ui.bladePath(x,y,w,h,5,0);g.clip();
  ui.venuePreview(venue,x,y,w,h,0);
  g.fillStyle=ui.grad(x,0,x+w,0,[[0,'rgba(10,22,33,.96)'],[.38,'rgba(12,27,40,.82)'],[.75,'rgba(15,29,40,.17)'],[1,'rgba(11,24,36,.33)']]);g.fillRect(x,y,w,h);
  g.fillStyle=ui.grad(0,y,0,y+h,[[0,'rgba(9,20,31,.16)'],[.56,'rgba(9,20,31,.03)'],[1,'rgba(7,18,28,.85)']]);g.fillRect(x,y,w,h);
  g.restore();ui.bladePath(x,y,w,h,5,0);g.strokeStyle=ui.alpha(tone,.38);g.lineWidth=1;g.stroke();
  ui.rect(x+5,y,Math.min(76,w*.2),2,tone,0);
}
module.exports={styles,trophy,stadium};
