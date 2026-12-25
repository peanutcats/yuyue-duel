'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const {colors}=require('../minigame/src/ui-theme');
const luminance=hex=>{const n=parseInt(hex.slice(1),16);return [n>>16,(n>>8)&255,n&255].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);};
const contrast=(a,b)=>{a=luminance(a);b=luminance(b);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};

test('ink theme keeps normal text and primary actions readable',()=>{
  for(const label of ['text','sub','dim'])for(const bg of ['panelTop','panelBot','bg'])assert.ok(contrast(colors[label],colors[bg])>=4.5,`${label} on ${bg}`);
  assert.ok(contrast(colors.ink,colors.goldLo)>=4.5,'primary action text');
});

test('paper background is reused across navigation, refreshed on resize and released on memory warning',()=>{
  const h=loadGame(),a=h.app,u=a.ui;
  try{
    a.show('settings');h.frames();const paper=u.inkPaper.cv;const save=JSON.stringify(h.YY.Profile.d);
    for(const screen of ['settings','account','friend','practice','team','story','journal','help']){a.show(screen);h.frames();assert.equal(u.inkPaper.cv,paper);}
    assert.equal(JSON.stringify(h.YY.Profile.d),save);assert.equal(a.R.uiTheme.gold,colors.gold);
    const keyBefore=u.inkPaper.key;
    h.resize(932,430);h.frames();assert.notEqual(u.inkPaper.key,keyBefore);assert.equal(u.inkPaper.cv,paper);
    h.events.MemoryWarning();assert.equal(u.inkPaper,null);h.frames();assert.ok(u.inkPaper.cv);
  }finally{a.destroy();}
});

test('themed page actions fit narrow phones and tablets and keep the complete navigation chain',()=>{
  for(const [width,height]of [[667,375],[844,390],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,u=a.ui;
    try{
      for(const screen of ['menu','battle','ai','practice','drills','friend','duo','join','matchmaking','account','settings','help','story','journal','codex','gear','team','challenges']){
        a.show(screen);h.frames();
        for(const b of u.buttons.filter(b=>b.h>0&&!b.disabled))assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.w<=u.W+1&&b.y+b.h<=u.H+1,`${width} ${screen} ${b.id}`);
      }
      a.show('menu');h.click('settings');h.click('data');h.click('back');assert.equal(a.screen,'settings');h.click('back');assert.equal(a.screen,'menu');
      h.click('battle');h.click('ai');h.click('me-choose');h.click('roster-filter-控场');h.click('roster-canglan');h.click('roster-confirm');assert.equal(a.myChar(),'canglan');h.click('back');assert.equal(a.screen,'battle');
    }finally{a.destroy();}
  }
});
