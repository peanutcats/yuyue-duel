async (page) => {
  await page.evaluate(() => {
    const app = YuyueGame; app.running = false; cancelAnimationFrame(app.raf);
    const canvas = document.createElement('canvas'); canvas.id = 'motion-gallery'; canvas.width = 1680; canvas.height = 1080;
    canvas.style.cssText = 'position:fixed;inset:0;width:1680px;height:1080px;background:#0b1422;z-index:100'; document.body.appendChild(canvas);
    const g = canvas.getContext('2d'), Y = YY, m = new Y.Match({});
    const styles = ['clear','drop','smash','drive','lift','net','tumble','block','kill','push','slice','halfsmash','lserve','sserve'];
    const times = [0, .045, .08, .11, .17, .24];
    g.fillStyle='#0b1422';g.fillRect(0,0,1680,1080);g.fillStyle='#edf7ff';g.font='bold 24px sans-serif';g.fillText('羽跃对决 · 动作分解 / 引拍 → 蹬转 → 击球 → 随挥',32,40);
    for (let row=0;row<7;row++) for(let col=0;col<2;col++) {
      const style=styles[row*2+col], x=col*840, y=65+row*143;
      g.fillStyle='#142337';g.fillRect(x+16,y,808,132);g.fillStyle='#98c6d5';g.font='14px sans-serif';g.fillText(style,x+26,y+20);
      times.forEach((t,i)=>{const p={...m.players[0],x:-3,y:style==='smash'?.55:0,onGround:style!=='smash',runPhase:0,motion:{speed:0,accel:0,air:.25,land:0,split:0},swing:{style,kind:['lift','net','block','lserve','sserve'].includes(style)?'under':'over',t,dur:style==='smash'?.48:.3}};
        g.save();g.translate(x+96+i*126,y+124);g.scale(45,-45);Y.drawCharacter(g,p,Y.LOOKS[0],{time:0,mood:'play'});g.restore();
      });
    }
  });
  await page.setViewportSize({width:1680,height:1080});
  await page.screenshot({path:'output/playwright/motion-gallery.png'});
  return {styles:14,frames:84};
}
