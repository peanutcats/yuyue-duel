'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {YY} = require('../server/rooms');
const {loadGame} = require('./wechat-test-harness');

function setup(mode,seat,coins=1300) {
  const kits=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];
  kits[seat]=YY.skillSet('guoge');
  const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];
  m.marketGain(p,coins-p.market.coins);m.phase='rally';
  return {m,p};
}

function hit(m,p,btn) {
  p.x=2.9*p.side;p.z=.4;p.swing=null;p.cooldown=0;
  Object.assign(m.shuttle,{x:p.x+.6*p.dir,y:2.65,z:p.z,vx:-8*p.dir,vy:-.3,vz:.2,speed:8,
    live:true,held:false,netHit:false,crossedNet:true,lastHitter:1-p.idx,shot:'clear',selfToss:-1,ctl:null,oppQ:1});
  m.beginSwing(p,btn);
  p.swing.t=YY.C.SW_SWEET;
  m.doHit(p,p.swing,0,YY.C.REACH);
}

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' seat '+seat+' real returns bank charge, hold it on clears and accelerate only the fired shuttle',()=>{
    const {m,p}=setup(mode,seat),s=m.shuttle;
    const normal=m.shuttleScale();
    hit(m,p,'clear');assert.equal(p.cnt.rocketCharge,2);
    hit(m,p,'clear');assert.equal(p.buff.rocketReady,1);
    m.resetPoint(false);m.phase='rally';
    for(let i=0;i<11/YY.C.DT;i++)m.updatePlayer(p,YY.C.DT);
    hit(m,p,'clear');assert.equal(p.buff.rocketReady,1);assert.equal(s.rocket,null);
    hit(m,p,'smash');assert.equal(s.rocket,'thrust');assert.equal(p.buff.rocketReady,0);
    assert.equal(p.cnt.rocketCharge,0);assert.equal(m.shuttleScale(),normal*1.24);
    assert.ok(Math.abs(m.realT(m.pred.t)-m.pred.t/(normal*1.24))<1e-8);
    assert.ok(!m.pred.netHit&&m.pred.landX*p.dir>0);
    const guest={players:[{},{}],shuttle:{}};
    YY.skUnpack(guest,null,JSON.parse(JSON.stringify(YY.skPack(m))),1);
    assert.equal(guest.shuttle.rocket,'thrust');assert.equal(guest.shuttle.gust.rocket,1);
    const o=m.players[1-seat];hit(m,o,'clear');
    assert.ok(o.buff.knock>0);assert.equal(s.rocket,null);assert.equal(m.shuttleScale(),normal);
    YY.skUnpack(guest,null,YY.skPack(m),1);assert.equal(guest.shuttle.rocket,null);
  });

  test(mode+' seat '+seat+' rocket drops cross the same tape and descend sooner on the receiving side',()=>{
    const {m,p}=setup(mode,seat);
    p.buff.rocketReady=1;hit(m,p,'drop');const s=m.shuttle;
    assert.equal(s.rocket,'dive');const dive=m.pred;
    s.rocket=null;m.rePred();const normal=m.pred;
    assert.ok(!normal.netHit&&!dive.netHit&&dive.landX*p.dir>0);
    assert.ok(Math.abs(normal.netY-dive.netY)<.01);
    assert.ok(dive.t<normal.t-.025&&Math.abs(dive.landX)<Math.abs(normal.landX)-.06);
  });
}

test('jetpack upgrades, liquidation and device returns respect stored pressure',()=>{
  const {m,p}=setup('3d',0,1570);
  p.cnt.rocketCharge=2;m.marketGain(p,30);assert.equal(p.buff.rocketReady,1);
  p.buff.jetHover=.30;p.onGround=false;
  for(const type of ['clear','lift','flatclear']){const ctx={};m.skShot(p,{type,vx:10,vy:4},ctx);assert.equal(ctx.rocketShot,undefined);assert.equal(p.buff.rocketReady,1);}
  for(const ctx of [{device:true},{ownSide:true},{serve:true}]){m.skShot(p,{type:'smash',vx:10,vy:-2},ctx);assert.equal(ctx.rocketShot,undefined);assert.equal(p.buff.rocketReady,1);}
  hit(m,p,'smash');assert.equal(m.shuttle.rocket,'overdrive');assert.equal(YY.returnPace(m.shuttle),1.32);
  hit(m,p,'smash');assert.equal(m.shuttle.rocket,'jet');assert.equal(YY.returnPace(m.shuttle),1.12);
  m.marketGain(p,1200-p.market.coins);p.buff.rocketReady=1;m.marketGain(p,-60);assert.equal(p.market.tier,5);assert.equal(p.buff.rocketReady,1);
  m.marketGain(p,-1);assert.equal(p.market.tier,4);assert.equal(p.buff.rocketReady,0);
  m.resetPoint(false);assert.equal(m.shuttle.rocket,null);assert.equal(m.shuttle.gust,null);assert.equal(m.shuttle.gold,null);
});

test('Guoge serve shares one wallet caption with the overhead power meter at phone and tablet widths',t=>{
  for(const [width,height] of [[568,320],[1140,527],[1024,768]]){
    const h=loadGame({width,height,safe:true});t.after(()=>h.app.destroy());
    const {app,YY:Y}=h;Y.Profile.unlock('char','guoge');Y.Profile.choose('char','guoge');
    for(const mode of ['2d','3d']){
      app.setCourtMode(mode);app.startAI('normal');const m=app.match,p=m.players[0];m.server=0;m.resetPoint(false);
      m.marketGain(p,800);p.buff.rocketReady=1;p.market.bet={stake:100,odds:3};
      h.texts.length=0;app.render(0);app.ui.draw();
      const info='1300 金 · 火箭球拍 · 点火就绪 · 押 ×3';
      assert.equal(h.texts.filter(s=>s===info).length,1);
      assert.equal(h.texts.filter(s=>s==='力度').length,1);
      assert.ok(!h.texts.includes('1300')&&!h.texts.includes('点火就绪')&&!h.texts.includes('押 ×3'));
      m.phase='rally';h.texts.length=0;app.render(0);
      assert.ok(!h.texts.includes(info)&&h.texts.some(s=>String(s).includes('点火就绪')));
    }
  }
});

test('3D lateral reversals trigger the jet shoes and a shield blocks a combined gold rocket once',()=>{
  const {m,p}=setup('3d',0,900);
  p.stamina=70;p.runHeading=[0,1];p.peakV=4;p.vx=0;p.vz=-1;m.runCost(p,YY.C.DT);
  assert.equal(p.stamina,70);assert.ok(p.buff.jetBurst>0);
  m.shuttle.gust={o:1,rocket:1};m.shuttle.gold={o:1};hit(m,p,'clear');
  assert.equal(p.cnt.gearEx.shield,0);assert.ok(!(p.buff.knock>0));assert.equal(m.entsOf('suitShield',0).length,1);
});

test('both renderers draw the active bet, red packets and gold shuttle through match frames',t=>{
  for(const mode of ['2d','3d']){
    const h=loadGame(),{app,YY:Y}=h;t.after(()=>app.destroy());
    Y.Profile.unlock('char','guoge');Y.Profile.choose('char','guoge');app.setCourtMode(mode);app.startAI('easy');
    const m=app.match,p=m.players[0],seen=new Set();
    for(const method of ['betChips','envelope','shuttleWake','weaponFace']){
      const draw=Y.MarketArt[method];
      Y.MarketArt[method]=(...args)=>{seen.add(method);return draw(...args);};
    }
    p.energy=100;m.phase='rally';m.marketGain(p,1000);
    for(const id of ['ganggan','jiepan','qiquan'])m.cast(p,id,0);
    hit(m,p,'drop');assert.ok(m.shuttle.gold);
    for(const e of m.ents)e.age=.25;
    app.render(.016);
    for(const method of ['betChips','envelope','shuttleWake','weaponFace'])assert.ok(seen.has(method),mode+' draws '+method);
    m.marketGain(p,950-p.market.coins);seen.clear();app.render(.016);
    assert.ok(!seen.has('weaponFace'),'the suit stage uses the regular racket');
  }
});
