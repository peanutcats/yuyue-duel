'use strict';

const { spirit } = require('./guide-art');
const { T } = require('./ui-guide-theme');

function bounds(targets) {
  const x = Math.min(...targets.map(b => b.x)) - 4, y = Math.min(...targets.map(b => b.y)) - 4;
  return { x, y, w: Math.max(...targets.map(b => b.x + b.w)) - x + 4,
    h: Math.max(...targets.map(b => b.y + b.h)) - y + 4 };
}

// Place the note beside the live hit areas. Logical safe-area coordinates are
// recomputed after rotation, including the height of the native WeChat capsule.
function notePosition(ui, box, w, h) {
  const gap = 23, top = Math.max(12, ui.capB + 4), pad = 14;
  const clamp = ui.YY.clamp;
  const x = clamp(box.x + box.w / 2 - w / 2, pad, ui.W - w - pad);
  const y = clamp(box.y + box.h / 2 - h / 2, top, ui.H - h - pad);
  const vertical = [
    { x, y: Math.max(top, box.y + box.h + gap), side: 'below' },
    { x, y: box.y - h - gap, side: 'above' },
  ];
  const horizontal = [
    { x: box.x + box.w + gap, y, side: 'right' },
    { x: box.x - w - gap, y, side: 'left' },
  ];
  const slots = box.h > 90 ? [...horizontal, ...vertical] : [...vertical, ...horizontal];
  return slots.find(p => p.x >= pad && p.x + w <= ui.W - pad && p.y >= top && p.y + h <= ui.H - pad)
    || { x: box.x + box.w / 2 > ui.W / 2 ? pad : ui.W - pad - w, y, side: box.x > ui.W / 2 ? 'left' : 'right' };
}

module.exports = function install(UI) {
  const P = UI.prototype;

  /** 聚焦角标：金色呼吸描边 + 四角折角 + 一圈极淡的外扩光晕。位置固定，只有透明度与光晕半径在动 */
  P.guideBrackets = function (b, pulse) {
    const g = this.g, len = Math.min(13, b.h * .27, b.w * .22);
    this.rect(b.x, b.y, b.w, b.h, this.alpha(T.gold, .05 + pulse * .05), 7, this.alpha(T.gold, .3 + pulse * .2));
    this.rect(b.x - 3 - pulse * 2, b.y - 3 - pulse * 2, b.w + 6 + pulse * 4, b.h + 6 + pulse * 4, null, 10, this.alpha(T.gold, .1 + pulse * .1), 1);
    g.save(); g.strokeStyle = T.goldHi; g.lineWidth = 2.6; g.lineCap = 'round';
    for (const [x,y,dx,dy] of [[b.x,b.y,1,1],[b.x+b.w,b.y,-1,1],[b.x,b.y+b.h,1,-1],[b.x+b.w,b.y+b.h,-1,-1]]) {
      g.beginPath(); g.moveTo(x+dx*len,y); g.lineTo(x+dx*3,y);
      g.quadraticCurveTo(x,y,x,y+dy*3); g.lineTo(x,y+dy*len); g.stroke();
    }
    g.restore();
  };

  P.drawGuideFocus = function () {
    const a = this.app, name = a.guideCue, note = a.guideInstruction();
    const targets = this.buttons.filter(b => note?.ids.includes(b.id) && !b.disabled && b.h > 0);
    if (!targets.length) {
      if (!a.guideState.required) return;
      this.buttons = []; this.regions = [];
      this.button('guide-retry','继续教程',this.W/2-155,this.H-64,176,44,()=>a.openOnboarding(),{primary:true});
      this.button('guide-skip','跳过教程',this.W/2+31,this.H-64,124,44,()=>a.requestSkipOnboarding());
      return;
    }
    const box = bounds(targets), g = this.g, pulse = .5 + .5 * Math.sin(this.now * 4);
    const homeFigure = name === 'welcome' && this.buttons.find(b => b.id === 'profile-card');
    const details = this.picker && !this.info && this.buttons.find(b => b.id === 'pick-info-' + this.picker.focus);
    const slot = details && this.buttons.find(b => b.id === 'kit-slot-0');
    const columnX = details && details.x + details.w + 14;
    const columnW = slot && slot.x - 14 - columnX;
    const compact = columnW >= 130;
    if (!note.loose) {
      const browsing = note.quiet ? this.buttons.filter(b => b.id === 'gallery-skill-demo' || /^demo-(play|replay|speed|step-\d+)$/.test(b.id)) : [];
      this.buttons = details ? [...targets, details] : [...targets, ...browsing];
      if (!note.quiet) this.regions = details ? this.regions.filter(r => r.id === 'kit-effect') : [];
    }
    for (const b of targets) {
      const act = b.onClick;
      b.onClick = () => {
        if (a.guideCue !== name) return;
        if (!note.previewOnly) act();
        note.after?.();
        a.requestDraw();
      };
    }
    if (!note.quiet) {
      const left = -this.originX / this.scale, top = -this.originY / this.scale;
      const right = left + this.v.W / this.scale, bottom = top + this.v.H / this.scale;
      // 四块遮罩围出聚焦窗口；窗口外压暗，窗口内保持原样可读
      g.fillStyle = compact ? 'rgba(5,14,26,.2)' : note.loose ? 'rgba(5,14,26,.5)' : 'rgba(5,14,26,.6)';
      g.fillRect(left,top,right-left,box.y-top);
      g.fillRect(left,box.y+box.h,right-left,bottom-box.y-box.h);
      g.fillRect(left,box.y,box.x-left,box.h);
      g.fillRect(box.x+box.w,box.y,right-box.x-box.w,box.h);
    }
    for (const b of targets) this.guideBrackets(bounds([b]), pulse);
    if (note.quiet) {
      // 静默态：只在顶栏留一条窄提示，不打断阅读
      const x = box.y < 38 ? box.x+box.w+9 : 16, w = Math.min(340,this.capL-x-8);
      this.rect(x+1,7,w,32,'rgba(2,6,14,.4)',7);
      this.rect(x,5,w,32,this.grad(x,5,x,37,[[0,'#2b4763'],[1,'#13233a']]),7,this.alpha(T.gold,.5),1.1);
      spirit(g,x+20,21,27,this.now,'ready');
      this.text(note.title,x+40,21,13.5,T.goldHi,750,'left',w-48);
      return;
    }
    // The large tournament tile leaves a narrow column on some phones.
    const tourWidth = note.previewOnly && box.h>90
      ? Math.max(196,Math.max(box.x,this.W-box.x-box.w)-38) : 334;
    const w = compact ? Math.min(220,columnW) : homeFigure ? Math.min(318,homeFigure.w-8) : Math.min(334, tourWidth, this.W * .435), textW = w - 30;
    const font = compact ? 13 : 14, lead = compact ? 18 : 19, bodyY = compact ? 64 : 51;
    const lines = this.lines(note.text, textW, font, 600).length;
    const h = bodyY + 27 + Math.max(2, lines) * lead;
    let pos;
    if(compact)pos={x:columnX+(columnW-w)/2,y:this.YY.clamp(box.y+box.h/2-h/2,this.capB+10,this.H-h-12),side:'left'};
    else if(homeFigure)pos={x:homeFigure.x+4,y:homeFigure.y+Math.max(10,(homeFigure.h-h)*.48),side:'below'};
    else pos=notePosition(this,box,w,h);
    const {x,y,side}=pos;
    const vertical = side === 'below' || side === 'above';
    const dx = side === 'right' ? -1 : side === 'left' ? 1 : 0;
    const dy = side === 'below' ? -1 : side === 'above' ? 1 : 0;
    const preferred = targets.find(b => b.id === 'movectl-' + a.settings.moveCtrl) || targets[0];
    const aim = bounds([preferred]);
    const ax = vertical ? aim.x + aim.w / 2 : dx < 0 ? aim.x + aim.w : aim.x;
    const ay = vertical ? dy < 0 ? aim.y + aim.h : aim.y : aim.y + aim.h / 2;
    if(homeFigure){
      g.save(); g.strokeStyle=this.alpha(T.gold,.78); g.lineWidth=1.5; g.setLineDash([4,5]);
      g.beginPath(); g.moveTo(x+w-22,y+2);
      g.bezierCurveTo(x+w+10,y-34,ax-16,ay+35,ax,ay+14); g.stroke(); g.restore();
    }
    // 指向箭头：只做 ±3px 的呼吸位移，命中区不动
    g.save(); g.translate(ax-dx*(7+pulse*3),ay-dy*(7+pulse*3)); g.rotate(Math.atan2(dy,dx));
    g.beginPath(); g.moveTo(6,0); g.lineTo(-5,-6.5); g.lineTo(-5,6.5); g.closePath(); g.fillStyle=T.goldHi; g.fill(); g.restore();

    // 教练便签：象牙纸 + 金色书脊 + 头像环。几何位置固定，动效只走透明度
    this.rect(x+2,y+5,w,h,'rgba(2,6,14,.46)',10);
    this.rect(x,y,w,h,T.paper,10,this.alpha(T.paperEdge,.95),1.2);
    this.rect(x+1.5,y+12,3.4,h-24,this.grad(x,y+12,x,y+h-12,[[0,T.goldHi],[.5,T.gold],[1,this.alpha(T.gold,.3)]]),1.7);
    this.circle(x+35,y+23,17,'#d6e6cf',this.alpha(T.goldLo,.55),1.2);
    spirit(g,x+35,y+23,32,this.now,'talk');
    if(compact){
      this.text('毛毛教练',x+56,y+22,12,T.paperSub,750);
      this.text(note.title,x+15,y+45,15,T.paperInk,850,'left',textW);
    }else this.text(note.title,x+60,y+23,17,T.paperInk,850,'left',w-76);
    this.wrap(note.text,x+15,y+bodyY,textW,font,T.paperInk,lead,lines,600);
    this.rect(x+15,y+h-31,textW,1,'rgba(25,61,58,.16)',0);
    // A tap on the paper should never activate a menu entry underneath.
    if (note.loose) this.buttons.push({id:'guide-note',x,y,w,h,disabled:true});
    if (note.footer) {
      const required = a.guideState.required, label = required ? '跳过教程' : '返回手册';
      const id = required ? 'guide-skip' : 'guide-focus-alt';
      if(name==='welcome' && required && !a.guideState.started){
        const label='先打 3 分', width=Math.min(114,w-108);
        this.rect(x+10,y+h-28,width,25,this.isPressed('guide-warmup')?'#154e48':'#20675b',6);
        this.text(label,x+10+width/2,y+h-15,13,'#fff9dd',800,'center',width-6);
        this.buttons.push({id:'guide-warmup',label,x:x+8,y:y+h-32,w:width+4,h:32,onClick:()=>{
          if(a.guideCue==='welcome')a.startWarmup();
        }});
      }else this.text(note.footer,x+15,y+h-15,12,T.paperSub,700,'left',textW-76);
      this.rect(x+w-81,y+h-27,70,23,this.isPressed(id)?'#c5d4bd':'#dce2cd',6);
      this.text(label,x+w-46,y+h-15,12,'#2c5145',750,'center');
      this.buttons.push({id,label,x:x+w-88,y:y+h-32,w:84,h:32,
        onClick:required?()=>a.requestSkipOnboarding():()=>a.returnToOnboarding('match')});
      return;
    }
    const alternate = note.alternate || { label:'返回手册', act:()=>a.returnToOnboarding() };
    const actionW = Math.max(84,this.measure(alternate.label,12,750)+24);
    if(!compact)this.text('毛毛教练',x+15,y+h-15,11,T.paperSub,700);
    this.text(alternate.label,x+w-16,y+h-15,12,'#2c5145',750,'right');
    this.buttons.push({id:'guide-focus-alt',label:alternate.label,x:x+w-actionW-4,y:y+h-32,w:actionW,h:32,onClick:alternate.act});
  };
};
