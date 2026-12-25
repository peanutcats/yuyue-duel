'use strict';
// Shot silhouettes: trajectories carry the action, short labels are secondary.
module.exports=function(UI,C){
  const P=UI.prototype;
  P.actionGlyph=function(kind,x,y,size,color){
    const g=this.g;g.save();g.translate(x,y);g.scale(size/48,size/48);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=2.8;g.lineCap='round';g.lineJoin='round';
    const opacity=g.globalAlpha;
    const arrow=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(-6,-5);g.lineTo(0,0);g.lineTo(-6,5);g.stroke();g.restore();};
    const bird=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(0,3);g.lineTo(-5,-8);g.quadraticCurveTo(0,-11,5,-8);g.closePath();g.fill();g.beginPath();g.arc(0,4,2.7,0,Math.PI*2);g.fill();g.restore();};
    if(kind==='jump'){
      g.beginPath();g.arc(-4,-12,4,0,Math.PI*2);g.fill();
      g.lineWidth=4;g.beginPath();g.moveTo(-4,-5);g.lineTo(-1,5);g.moveTo(-3,-2);g.lineTo(-13,0);g.lineTo(-16,-5);g.moveTo(-3,-2);g.lineTo(7,-7);g.lineTo(10,-17);g.moveTo(-1,5);g.lineTo(-11,10);g.lineTo(-14,17);g.moveTo(-1,5);g.lineTo(8,10);g.lineTo(15,5);g.stroke();
      g.lineWidth=2;g.beginPath();g.moveTo(19,9);g.lineTo(19,-12);g.stroke();arrow(19,-12,-Math.PI/2);g.globalAlpha=opacity*.5;g.beginPath();g.moveTo(-18,22);g.lineTo(9,22);g.stroke();
    }else{
      if(kind==='clear'){g.beginPath();g.moveTo(-19,14);g.bezierCurveTo(-12,-29,13,-29,20,7);g.stroke();arrow(20,7,1.16);bird(0,-17,.36);}
      if(kind==='drop'){g.globalAlpha=opacity*.5;g.lineWidth=1.5;g.beginPath();g.moveTo(7,-2);g.lineTo(7,20);g.moveTo(2,1);g.lineTo(12,1);g.stroke();g.globalAlpha=opacity;g.lineWidth=2.8;g.beginPath();g.moveTo(-20,9);g.quadraticCurveTo(5,-20,17,15);g.stroke();arrow(17,15,1.35);bird(-7,-5,.5);}
      if(kind==='smash'){g.lineWidth=4;g.beginPath();g.moveTo(-13,-14);g.lineTo(18,16);g.stroke();arrow(18,16,.78);g.lineWidth=2;for(let i=0;i<3;i++){g.beginPath();g.moveTo(-20+i*7,-5+i*5);g.lineTo(-11+i*7,4+i*5);g.stroke();}bird(-9,-15,.8);}
      if (kind === 'drive') {
        g.beginPath(); g.moveTo(-20, 5); g.quadraticCurveTo(3, -4, 19, 3); g.stroke();
        arrow(19, 3, .29); bird(0, -7, .99);
      }
    }
    g.restore();
  };
  P.followUpRing=function(x,y,r,time,remaining){
    const timed=Number.isFinite(remaining),start=-Math.PI/2;
    const g=this.g,angle=timed?start+Math.PI*2*remaining:time*2.4+start;
    g.save();g.lineCap='round';
    const gold=this.grad(x-r,y-r,x+r,y+r,[[0,'#fff8bc'],[.32,'#ffd442'],[.70,'#ffad28'],[1,'#ffe879']]);
    this.circle(x,y,r,null,'#67411e',5.8);
    if(timed){g.beginPath();g.arc(x,y,r,start,angle);g.lineWidth=3.9;g.strokeStyle=gold;g.stroke();}
    else this.circle(x,y,r,null,gold,3.9);
    g.beginPath();g.arc(x,y,r,timed?Math.max(start,angle-.70):angle-.70,angle);g.strokeStyle='#fff5ba';g.lineWidth=2;g.stroke();
    this.circle(x+r*Math.cos(angle),y+r*Math.sin(angle),1.9,'#fffbe2');
    g.restore();
  };
  P.controlFace=function(b,r,on,editing,faceAlpha=1){
    const g=this.g,scale=this.scale*this.app.R.dpr,half=Math.ceil(r+5),pixels=Math.ceil(2*half*scale);
    const alpha=g.globalAlpha;
    // Overlapping translucent strokes blend with the court individually. Keep that path live.
    if(on||editing||faceAlpha<1||(alpha!==1&&alpha!==.65)||pixels>384)return this.paintControlFace(b,r,on,editing,faceAlpha);
    const skin=this.app.R.hudTheme?.(),key=[b.action,b.glyph,b.skillId,b.forge,b.prism,b.tide,b.luna,b.vibe,b.tempest,b.recipe?.species,b.recipe?.name,b.recipe?.color,b.label,b.color,r,alpha].join('|');
    if(!this.faceTiles||this.faceScale!==scale||this.faceSkin!==skin){
      this.faceTiles=new Map();this.faceScale=scale;this.faceSkin=skin;
    }
    let tile=this.faceTiles.get(key);
    if(!tile){
      tile=this.P.createCanvas();tile.width=tile.height=pixels;
      const painter=Object.create(this),c=painter.g=tile.getContext('2d');
      c.setTransform(scale,0,0,scale,pixels/2,pixels/2);c.textBaseline='middle';c.globalAlpha=alpha;
      painter.paintControlFace({...b,x:0,y:0},r,false,false,1);
      if(this.faceTiles.size>=12)this.faceTiles.delete(this.faceTiles.keys().next().value);
      this.faceTiles.set(key,tile);
    }
    const size=pixels/scale;g.save();g.globalAlpha=1;g.drawImage(tile,b.x-size/2,b.y-size/2,size,size);g.restore();
  };
  P.paintControlFace=function(b,r,on,editing,faceAlpha=1){
    const g=this.g,skill=b.action==='skill'||b.action==='skill2',color=skill?b.color:({jump:C.gold,clear:C.cyan,drop:C.green,smash:C.red})[b.action]||C.text;
    const skin=this.app.R.hudTheme?.()||C;
    g.save();g.globalAlpha*=faceAlpha;
    // 接地投影 + 按下扩散柔光
    this.circle(b.x,b.y+2.6,r+1,'#040b185c');
    if(on){
      const og=g.createRadialGradient(b.x,b.y,r*.55,b.x,b.y,r*1.28);
      og.addColorStop(0,this.alpha(color,.45));og.addColorStop(1,this.alpha(color,0));
      g.fillStyle=og;g.beginPath();g.arc(b.x,b.y,r*1.28,0,Math.PI*2);g.fill();
    }
    // 金属球馆表盘底面 + 色彩径向高光
    this.circle(b.x,b.y,r,this.grad(b.x-r*.4,b.y-r,b.x+r*.4,b.y+r,[[0,on?this.alpha(color,.62):skin.panelTop],[1,skin.panelBot]]),this.alpha(color,on?1:.88),on?2.2:1.7);
    const core=g.createRadialGradient(b.x,b.y-r*.28,1,b.x,b.y,r*.92);
    core.addColorStop(0,this.alpha(color,on?.36:.16));core.addColorStop(1,this.alpha(color,0));
    g.fillStyle=core;g.beginPath();g.arc(b.x,b.y,r-1.5,0,Math.PI*2);g.fill();
    // 精密内环 + 顶部天光弧反射 + 底部冷暖回光
    this.circle(b.x,b.y,r-4.2,null,this.alpha(color,on?.55:.26),1);
    g.save();
    g.beginPath();g.arc(b.x,b.y,r-2.5,Math.PI*1.12,Math.PI*1.82);g.strokeStyle=this.alpha('#fff7e4',on?.78:.44);g.lineWidth=1.8;g.stroke();
    g.beginPath();g.arc(b.x,b.y,r-2.5,Math.PI*.18,Math.PI*.82);g.strokeStyle=this.alpha(color,.32);g.lineWidth=1.1;g.stroke();
    // 4 点精密表盘刻度
    g.strokeStyle=this.alpha(color,.42);g.lineWidth=1.1;
    for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beginPath();g.moveTo(b.x+Math.cos(a)*(r-4.2),b.y+Math.sin(a)*(r-4.2));g.lineTo(b.x+Math.cos(a)*(r-1.8),b.y+Math.sin(a)*(r-1.8));g.stroke();}
    g.restore();
    if(skill&&b.skillId&&!editing){
      if(b.recipe)this.YY.SkillIcons.draw(g,b.recipe.species,b.x,b.y-6,r*1.12,b.recipe.color);
      else if(!this.YY.SkillIcons.draw(g,b.skillId,b.x,b.y-6,r*1.06,on?'#fffaf0':color,{forge:!!b.forge,prism:!!b.prism,tide:!!b.tide,luna:!!b.luna,vibe:!!b.vibe,tempest:!!b.tempest}))
        this.icon(b.skillId,b.x,b.y-6,r*1.06,on?'#fffaf0':color);
      this.text(b.recipe?.name||b.label,b.x,b.y+r*.36,9,on?'#fffaf0':color,700,'center');
    }
    else{this.actionGlyph(b.glyph||b.action,b.x,b.y-r*.16,r*1.04,on?'#fffaf0':color);this.text(b.action==='jump'?'跃起':b.label,b.x,b.y+r*.60,Math.max(9,r*.25),C.text,700,'center');}
    g.restore();
  };
};
