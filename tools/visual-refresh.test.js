'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('showcase gestures keep bounded projected arms, natural elbows and continuous idle motion',()=>{
  const h=loadGame(),Y=h.YY;
  try{
    const fake={idx:0,dir:1,vx:0,vy:0,onGround:true,swing:null,runPhase:0,land:0,x:0,y:0,buff:{}},dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const poses=new Set();
    for(const c of Y.CHARS)for(const time of[0,.8,2.4,4.6]){
      const look=Y.lookOf(c.id),p=Y.CharacterArt.displayPose(fake,time,look,Y.charPose(fake,time));poses.add(JSON.stringify([p.W,p.W2,p.F1,p.F2]));
      for(const [s,e,w]of[[p.S,p.E,p.W],[p.S2,p.E2,p.W2]]){
        // A forearm held towards the viewer is shorter in projection; raised
        // greetings and glasses gestures need not keep the elbow at rest.
        assert.ok(dist(s,e)>.26&&dist(s,e)<.31,c.id+' upper arm');
        assert.ok(dist(e,w)>.17&&dist(e,w)<.28,c.id+' projected forearm');
        assert.ok(e[1]<Math.max(s[1],w[1])+.015,c.id+' elbow below the raised hand');
      }
      const next=Y.CharacterArt.displayPose(fake,time+1/60,look,Y.charPose(fake,time+1/60));
      for(const key of ['E','E2','W','W2','K1','K2'])assert.ok(dist(p[key],next[key])<.005,c.id+' continuous '+key);
      assert.ok(Y.CharacterArt.displayStances[look.name]);
      if(p.showRacket!==false)assert.ok(dist(Y.racketHead(p),p.hd)>.35,c.id+' racket stays clear of face');
    }
    assert.equal(poses.size,Y.CHARS.length*4);
  }finally{h.app.destroy();}
});

test('venue HUD follows the selected venue and changing it cannot alter a match',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  try{
    a.startQuick();const match=JSON.stringify(a.match),palettes=new Set();
    for(const id of Y.VENUE_IDS){a.R.setVenue(id);const skin=a.R.hudTheme();assert.equal(skin.panelTop,Y.VENUE_UI[id].panelTop);palettes.add(skin.panelTop);assert.equal(a.R.hudTheme(),skin);a.R.drawScoreboard(a.R.ctx,a.match);}
    assert.equal(palettes.size,Y.VENUE_IDS.length);assert.equal(JSON.stringify(a.match),match);
    assert.equal(Y.VENUES.neon.name,'夏夜羽球场');
  }finally{a.destroy();}
});

test('rule setup omits redundant narration while shot glyphs retain the original actions and touch targets',()=>{
  const h=loadGame(),a=h.app,u=a.ui;
  try{
    a.show('ai');h.click('match-format');h.texts.length=0;u.draw();
    for(const phrase of ['挑选后点','领先 2 分获胜','场馆改变景色与配乐'])assert.ok(!h.texts.some(s=>String(s).includes(phrase)));
    a.startQuick();a.match.phase='rally';const before=JSON.stringify(u.controls),seen=new Set(),old=u.actionGlyph;
    u.actionGlyph=function(kind,...rest){seen.add(kind);return old.call(this,kind,...rest);};u.draw();
    for(const kind of ['jump','clear','drop','smash'])assert.ok(seen.has(kind),kind);
    assert.equal(JSON.stringify(u.controls),before);
    for(const btn of u.controls.filter(b=>['jump','clear','drop','smash'].includes(b.action))){h.touch('Start',[[7,btn.x,btn.y]]);h.touch('End',[[7,btn.x,btn.y]]);assert.equal(a.ctrlFor[0].drain().at(-1),btn.action);}
  }finally{a.destroy();}
});
