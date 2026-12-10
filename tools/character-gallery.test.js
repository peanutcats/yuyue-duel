'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('all full-body gallery poses fit compact and tablet stages, animate, and leave gameplay untouched',()=>{
  for(const [width,height]of[[667,375],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,Y=h.YY,u=a.ui;
    try{
      a.show('team');const before=JSON.stringify(Y.Profile.d),match=JSON.stringify(a.match),rand=Y.rand;Y.rand=()=>{throw Error('gallery must not consume match randomness');};
      for(const c of Y.CHARS){
        a.teamPeek=c.id;const poses=[];
        for(const t of[0,.8,2.7]){
          u.now=t;u.buttons=[];u.regions=[];u.team();const b=u.galleryFigureBounds;
          assert.equal(b.id,c.id);assert.ok(b.x>u.W*.4&&b.x+b.w<=u.W-20&&b.y>=62&&b.y+b.h<=u.H-88,`${width}: full silhouette ${c.id}`);
          poses.push(JSON.stringify(b.pose));
        }
        assert.equal(new Set(poses).size,3,`${c.id} has moving joints`);
        for(const b of u.buttons.filter(b=>b.h>0))assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,`${width}: ${b.id}`);
        assert.equal(u.buttons.filter(b=>b.id.startsWith('char-')&&b.id!=='char-use'&&b.h>0).length,20);
      }
      Y.rand=rand;assert.equal(JSON.stringify(Y.Profile.d),before);assert.equal(JSON.stringify(a.match),match);
    }finally{a.destroy();}
  }
});

test('skill seals open contextual popovers, equip a skill persistently and retain the selected character on close',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  try{
    a.show('team');h.click('char-canglan');const before=a.myChar();
    const c=Y.char('canglan'),id=c.acts.find(id=>!Y.Profile.kit(c.id).includes(id));
    h.click('kit-info-'+id);assert.equal(a.ui.picker.focus,id);
    assert.ok(!a.ui.buttons.some(b=>b.id==='char-use'));
    h.click('pick-info-'+id);assert.equal(a.ui.info.id,id);h.click('skill-info-close');
    h.click('pick-'+id);assert.ok(!a.ui.picker.sel.includes(id));
    h.click('kit-slot-0');h.click('pick-'+id);h.click('kit-ok');assert.ok(Y.Profile.kit(c.id).includes(id));
    assert.equal(a.teamPeek,c.id);assert.equal(a.myChar(),before);
    h.click('passive-info');assert.ok(!a.ui.buttons.some(b=>b.id.startsWith('kit-')));h.click('gallery-skill-demo');assert.equal(a.ui.info.gallery,false);assert.ok(a.ui.buttons.find(b=>b.id==='demo-play'));h.click('skill-info-close');
    h.click('char-use');assert.equal(a.myChar(),c.id);
    const restored=loadGame({storage:h.storage});try{assert.ok(restored.YY.Profile.kit(c.id).includes(id));}finally{restored.app.destroy();}
  }finally{a.destroy();}
});

test('equipment, biography and ability panels isolate clicks and return without resetting the roster',()=>{
  const h=loadGame(),a=h.app;
  try{
    h.click('profile-card');h.click('char-ranran');
    for(const [id,panel]of[['character-bio','bio'],['tab-stats','stats'],['tab-gear','gear']]){
      h.click(id);assert.equal(a.ui.galleryPanel,panel);assert.ok(!a.ui.buttons.some(b=>b.id.startsWith('char-')));h.click('skill-info-close');assert.equal(a.ui.galleryPanel,null);assert.equal(a.teamPeek,'ranran');
    }
    h.click('tab-gear');h.click('slot-racket');assert.equal(a.screen,'gear');h.click('back');assert.equal(a.screen,'team');assert.equal(a.teamPeek,'ranran');
    h.click('tab-gear');h.touch('Start',[[99,5,5]]);h.touch('End',[[99,5,5]]);h.frames();assert.equal(a.ui.galleryPanel,null);assert.equal(a.screen,'team');
  }finally{a.destroy();}
});

test('Guoge forms open from the gallery, passive summary and roster without changing a loadout',t=>{
  const h=loadGame({width:568,height:320,safe:true}),{app:a,YY:Y}=h,u=a.ui;
  t.after(()=>a.destroy());
  const saved=JSON.stringify(Y.Profile.sel);
  a.show('team');h.click('char-guoge');h.click('gallery-forms');
  assert.equal(u.buttons.filter(b=>b.id.startsWith('market-form-')).length,8);
  h.click('market-form-7');assert.equal(u.info.formIndex,7);
  h.click('skill-info-close');assert.equal(a.teamPeek,'guoge');
  h.click('passive-info');h.click('gallery-skill-forms');h.click('skill-info-close');
  assert.equal(u.info.gallery,true);h.click('skill-info-close');
  a.show('ai');h.click('me-choose');h.click('roster-guoge');h.click('roster-forms');
  h.click('forms-skill-guide');h.click('skill-tab-performance');h.click('skill-info-close');
  assert.equal(u.characterPicker.value,'guoge');h.click('roster-cancel');
  assert.equal(JSON.stringify(Y.Profile.sel),saved);
});

test('paused Guoge guide opens at the equipped tier including protected balances and debt',t=>{
  for(const mode of ['2d','3d']){
    const h=loadGame(),{app:a,YY:Y}=h,u=a.ui;t.after(()=>a.destroy());
    Y.Profile.unlock('char','guoge');Y.Profile.choose('char','guoge');a.setCourtMode(mode);a.startAI('normal');
    const m=a.match,p=m.players[0];m.marketGain(p,700);m.marketGain(p,-60);
    a.togglePause();h.click('pause-market-forms');
    h.texts.length=0;u.draw();
    assert.ok(h.texts.includes('本局 · 你 · 1140 金 · 火箭球拍'));assert.ok(h.texts.join('').includes('球速提高24%'));
    h.click('market-form-0');assert.equal(p.market.coins,1140);h.click('skill-info-close');
    assert.equal(a.screen,'pause');assert.equal(a.paused,true);h.click('resume');
    m.marketGain(p,-1200);a.togglePause();h.click('pause-market-forms');h.texts.length=0;u.draw();
    assert.ok(h.texts.includes('本局 · 你 · -60 金 · 负债入狱'));assert.ok(h.texts.join('').includes('立即入狱'));
  }
});
