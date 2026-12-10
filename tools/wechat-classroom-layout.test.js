'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const overlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
function check(h){
 const a=h.app,u=a.ui;a.render(.016);u.draw();const header=u.academyHudLayout(),button=u.buttons.find(b=>b.id==='academy-slow');
 assert.ok(button);assert.ok(button.h*u.scale>=36,'speed has a usable physical touch height');
 assert.ok(header.y+header.h<=70,'lesson stays in the top status area');
 assert.ok(header.x>=56&&header.x+header.w<=u.capL,'clear of pause and native capsule');
 for(const b of u.controls){
  const box=b.dir||b.stick?b.zone:{x:b.x-(b.hitR||b.r),y:b.y-(b.hitR||b.r),w:2*(b.hitR||b.r),h:2*(b.hitR||b.r)};
  assert.ok(!overlap(header,box),'hint overlaps expanded control '+b.id);
 }
 const before=a.ctrlFor[0].queue.length,energy=a.match.players[0].energy;
 for(const [x,y]of[[button.x+button.w/2,button.y+button.h/2],[button.x-6,button.y+button.h/2]]){
  const slow=a.academy.slow;h.touch('Start',[[25,x,y]]);h.touch('End',[[25,x,y]]);
  assert.equal(a.academy.slow,!slow,'tap and padded edge both toggle speed');
  assert.equal(a.ctrlFor[0].queue.length,before,'speed tap must not enqueue a skill');assert.equal(a.match.players[0].energy,energy);
 }
 assert.ok(u.controlRects().some(r=>Math.abs(r.x-(u.originX+header.x*u.scale))<.01&&Math.abs(r.w-header.w*u.scale)<.01),'skill cut-ins avoid the lesson strip');
}
test('classroom hint and speed control avoid all gameplay touch regions across screens, courses and skills',()=>{
 for(const[width,height]of[[568,320],[667,375],[844,390],[932,430],[1024,768]]){
  const h=loadGame({width,height,safe:true});try{
   for(const l of h.app.academyLessons){h.app.startLesson(l.id);check(h);}
   for(const c of h.YY.CHARS)for(const id of c.acts){h.app.startWorkshop(c.id,id);check(h);}
  }finally{h.app.destroy();}
 }
});
test('speed remains tappable with top-aligned custom controls, after resize and after automatic slow assistance',()=>{
 const h=loadGame({width:844,height:390,safe:true}),a=h.app;try{
  a.ui.savedControls.solo.skill={x:1,y:0};a.startWorkshop('xingxing','yueliang');check(h);
  assert.equal(a.ui.controls.find(b=>b.id==='skill').y,117,'exercise the closest allowed custom position');
  a.academy.slow=true;check(h);h.resize(667,375);check(h);
  const u=a.ui,b=u.buttons.find(b=>b.id==='academy-slow'),skill=u.controls.find(b=>b.id==='skill');
  // UI dispatch must also win for a stale legacy control underneath the button.
  skill.x=b.x+b.w/2;skill.y=b.y+b.h/2;a.ctrlFor[0].queue=[];a.academy.slow=false;
  h.touch('Start',[[77,skill.x,skill.y]]);h.touch('End',[[77,skill.x,skill.y]]);
  assert.equal(a.academy.slow,true);assert.equal(a.ctrlFor[0].queue.length,0);
  a.quit();assert.equal(u.academyOverlayHit({x:skill.x,y:skill.y}),false);
 }finally{a.destroy();}
});
test('hint fades for a high ball without disabling or fading the speed button',()=>{
 const h=loadGame(),a=h.app;try{
  a.startLesson('shots');const u=a.ui,b=u.academyHudLayout(),alphas=[];
  const oldRect=u.rect,oldButton=u.button,oldPoint=a.R.screenPoint;let buttonAlpha;
  u.rect=function(x,y,w,h,...args){if(x===b.x&&y===b.y)alphas.push(this.g.globalAlpha);return oldRect.call(this,x,y,w,h,...args);};
  u.button=function(id,...args){if(id==='academy-slow')buttonAlpha=this.g.globalAlpha;return oldButton.call(this,id,...args);};
  // The harness canvas does not implement save/restore, so emulate alpha only.
  const g=a.R.ctx,save=g.save,restore=g.restore,stack=[];g.globalAlpha=1;g.save=()=>{stack.push(g.globalAlpha);};g.restore=()=>{g.globalAlpha=stack.pop();};
  a.match.shuttle.live=true;a.R.screenPoint=()=>({x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+30)*u.scale});u.draw();
  assert.ok(alphas.at(-1)<.3);assert.equal(buttonAlpha,1);
  a.R.screenPoint=()=>({x:0,y:250});u.draw();assert.equal(alphas.at(-1),1);
  a.R.screenPoint=oldPoint;g.save=save;g.restore=restore;
 }finally{a.destroy();}
});
