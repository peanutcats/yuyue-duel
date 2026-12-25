'use strict';
const art = require('./cup-illustrations');
const gold = '#ffe29c', navy = '#091727';

function paint(ui,card,x,y,w,h,banner=false) {
  const g = ui.g, size = Math.min(w,h)*(banner?1.03:.92);
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
  ui.rect(x,y,w,h,ui.grad(x,y,x+w,y+h,[[0,'#122840'],[.5,'#0c2035'],[1,'#081421']]),0);
  if (!art.draw(ui,card,x+w/2,y+h*.5,size,true)) ui.icon(card.icon||'spark',x+w/2,y+h/2,size*.58,gold);
  g.restore();
}

function frame(ui, x, y, w, h, tone, selected) {
  const edge = selected ? gold : tone;
  ui.rect(x,y,w,h,null,8,selected ? '#ffe4a4' : ui.alpha(edge,.55),selected?2:1);
  if (selected) {
    ui.rect(x+3,y+3,w-6,h-6,null,5,ui.alpha(edge,.48),.8);
    ui.inkTicks(x+3,y+3,w-6,h-6,'#fff2cf',7,3);
  }
}

function cardFace(ui, card, x, y, w, h, selected, stamp, owned) {
  const g = ui.g, tone = card.roleColor || gold, mini = owned != null;
  g.save(); ui.YY.rr(g,x,y,w,h,8); g.clip();
  const bottom = y+h, center = x+w/2;
  paint(ui,card,x,y,w,h-6);
  ui.rect(x,y,w,h,ui.grad(x,y,x,bottom,[[0,'rgba(0,8,20,.48)'],[.28,'rgba(3,9,20,0)'],[.48,'rgba(5,14,26,0)'],[.84,'rgba(4,11,22,.94)'],[1,'#020b15']]),0);
  if (!mini) {
    const label = card.role || card.kind;
    const badge = Math.min(w-14,ui.measure(label,10,800)+13);
    ui.rect(x+1,y+5,badge,16,'rgba(3,9,18,.87)',3);
    ui.rect(x+1,y+5,2.5,16,tone,1);
    ui.text(label,x+badge/2+2,y+13,10,tone,850,'center',badge-6);
    if (stamp) {
      ui.circle(x+w-14,y+14,9,'#081423',stamp.color,1);
      if (stamp.id) art.draw(ui,{group:'school',id:stamp.id},x+w-14,y+14,15);
      else ui.icon(stamp.icon,x+w-14,y+14,11,stamp.color);
    }
  } else {
    if (!owned) ui.rect(x,y,w,h,'rgba(7,14,24,.60)',0);
    const mark = owned ? '#94ffcd' : '#ffca94';
    ui.rect(x+1,y+2,owned?19:31,16,'rgba(4,14,24,.9)',4);
    if (owned) ui.icon('check',x+11,y+10,11,mark);
    else ui.text('缺少',x+16,y+10,9.5,mark,800,'center');
  }
  const size = Math.min(mini?11:13.5,Math.max(9.5,(w-7)/card.name.length));
  ui.text(card.name,center,bottom-(mini?11:14),size,selected?gold:owned===false?'#d3dce4':'#fffaf0',850,'center',w-6);
  ui.rect(x+w*.21,bottom-2,w*.58,1.6,ui.grad(x+w*.21,0,x+w*.79,0,[[0,ui.alpha(tone,0)],[.5,tone],[1,ui.alpha(tone,0)]]),0);
  g.restore();
  frame(ui,x,y,w,h,owned===false?'#7791ab':tone,selected);
}

// Painted crest dissolves into the text surface instead of sitting in a separate box.
function banner(ui, card, x, y, w, h, tone, right=false) {
  const g = ui.g, bw = Math.min(w*.49, h*1.42), bx = right?x+w-bw:x;
  g.save(); ui.YY.rr(g,x,y,w,h,8); g.clip();
  paint(ui,card,bx,y,bw,h,true);
  const stops = [[0,'rgba(17,35,56,0)'],[.72,'rgba(17,35,56,0)'],[1,'#112338']];
  ui.rect(bx,y,bw,h,ui.grad(right?bx+bw:bx,y,right?bx:bx+bw,y,stops),0);
  ui.rect(right?x:bx+bw-1,y,w-bw+1,h,'#112338',0);
  ui.rect(x,y,w,h,ui.alpha(tone,.045),0);
  g.restore();
  return bw;
}

function medal(ui,x,y,r,icon) {
  const g = ui.g;
  g.save(); g.translate(x,y);
  const metal = ui.grad(-r,-r,r,r,[[0,'#aa6022'],[.27,'#fff4bf'],[.52,'#f2b149'],[.78,'#ac6426'],[1,'#ffef9a']]);
  for (let i=0;i<8;i++) {
    g.rotate(Math.PI/4);
    ui.rect(-r*.23,-r*1.12,r*.46,r*.64,metal,2);
  }
  ui.circle(0,0,r,metal,'#ffe39f',1);
  ui.circle(0,0,r*.81,'#452516','#915728',1);
  ui.circle(0,0,r*.72,'#213749',gold,.8);
  art.draw(ui,{group:'seal',id:icon},0,0,r*1.54);
  g.restore();
}
module.exports={cardFace,banner,frame,medal};
