'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('./shared-game');
const { loadGame } = require('./wechat-test-harness');
const { C } = Y;

for (const seat of [0, 1]) {
  test('seat ' + seat + ' keeps the legal return while an overlapping skill waits for the same swing', () => {
    for (const kind of ['dirty', 'mouthFlower']) for (const legal of [true, false]) {
      const m = new Y.Match({ skills:[Y.skillSet('lu'), Y.skillSet('muqiu')] });
      const p = m.players[seat], s = m.shuttle;
      m.phase = 'rally';
      p.x = p.side * 3;
      Object.assign(s, { x:p.x+p.dir*1.10, y:C.SHOULDER, vx:-3*p.dir, vy:.20, speed:3,
        live:true, held:false, crossedNet:legal, lastHitter:legal?1-seat:seat });
      const prop = m.addEnt(kind,1-seat,s.x,s.y,12,{
        age:1, vx:s.vx, vy:s.vy, flying:true, last:1-seat, hits:0, stage:1, n:0, seed:123
      });
      m.handlePress(p,{btn:'clear'});
      p.swing.t = .04;
      m.step(C.DT);
      if (legal) assert.equal(p.swing.hit,false,'real contact is still approaching the sweet spot');
      for (let i=0; i<20 && !p.swing.hit; i++) m.step(C.DT);
      assert.equal(p.swing.hit,true);
      assert.equal(m.hitCount,legal?1:0);
      assert.equal(prop.n+prop.hits,legal?0:1);
      if (legal) {
        assert.equal(s.lastHitter,seat);
        const hits=m.events.filter(e=>e.type==='hit');
        assert.equal(hits.length,1);
        assert.ok(hits[0].impactForce>0 && hits[0].impactForce<=1);
      }
    }
  });

  test('seat ' + seat + ' can clip the tape or hit the mesh with the same live and predicted landing', () => {
    for (const [height,surface,graze] of [[1.02,'mesh',false],[C.NET_H-.02,'tape',false],[C.NET_H+.055,'tape',true],[C.NET_H+.12,null,false]]) {
      const m = new Y.Match(), p=m.players[seat], s=m.shuttle;
      m.phase='rally';
      Object.assign(s,{x:p.side*.18,y:height,vx:p.dir*8,vy:0,live:true,held:false,lastHitter:seat,shot:'drive'});
      const pred=Y.simulate(s.x,s.y,s.vx,s.vy,4,true,false,m.physEnv());
      for(let i=0;i<240 && m.phase==='rally';i++)m.step(C.DT);
      const impacts=m.events.filter(e=>e.type==='net');
      assert.equal(impacts.length,surface?1:0);
      if(surface){
        assert.equal(impacts[0].surface,surface);
        assert.equal(impacts[0].graze,graze);
        assert.equal(impacts[0].dir,p.dir);
        assert.ok(impacts[0].force>0 && impacts[0].force<=1);
      }
      assert.equal(m.phase,'point');
      assert.equal(s.netHit,!!surface && !graze);
      assert.equal(pred.netHit,s.netHit);
      assert.ok(Math.abs(pred.landX-m.landMark.x)<1e-7);
      assert.equal(m.score[s.netHit?1-seat:seat],1);
    }
  });
}

test('a tape graze still triggers the hitter’s net bow once and predicts the redirected flight', () => {
  const m=new Y.Match(), s=m.shuttle;
  m.phase='rally';
  const bow=m.addEnt('bow',0,0,C.NET_H,99);
  Object.assign(s,{x:-.18,y:C.NET_H+.055,vx:8,vy:0,live:true,held:false,lastHitter:0,shot:'drive'});
  for(let i=0;i<8;i++)m.step(C.DT);
  assert.ok(!m.ents.includes(bow));
  assert.equal(m.events.filter(e=>e.type==='net' && e.graze).length,1);
  assert.equal(s.netHit,false);
  const pred=Y.simulate(s.x,s.y,s.vx,s.vy,4,false,false,m.physEnv());
  assert.ok(Math.abs(pred.landX-m.pred.landX)<.002);
});

test('the 2D serve follows the free hand, releases the skirt and meets the strings on the strike frame', t => {
  const {app,YY} = loadGame();
  t.after(()=>app.destroy());
  app.startLocal();
  const m=app.match, r=app.R;
  for(const seat of [0,1])for(const btn of ['drop','clear','smash']){
    m.server=seat; m.resetPoint(false); r.clearFx();
    const p=m.players[seat], poses=[];
    const draw=()=>{
      r.draw(m,{noHud:true},C.DT);
      poses.push(r.nativeMotion.actors[seat].pose);
    };
    draw();
    assert.ok(Math.abs((m.shuttle.x-p.x)*p.dir-poses[0].W2[0]-.032)<1e-7);
    assert.ok(Math.abs(poses[0].W2[1]-m.shuttle.y-.074)<1e-7);
    m.handlePress(p,{btn});
    for(let i=0;i<18 && m.phase==='serve';i++){m.step(C.DT);draw();}
    assert.equal(m.phase,'rally');
    assert.ok(poses[8].W2[1]>poses[0].W2[1]);
    const head=YY.racketHead(poses.at(-1));
    assert.ok(Math.hypot(p.x+p.dir*head[0]-m.shuttle.x,p.y+head[1]-m.shuttle.y)<1e-6);
  }
});

test('2D haptics respond once to confirmed contact and respect the player setting', t => {
  const pulses=[];
  const h=loadGame({wxOverrides:{vibrateShort:({type})=>pulses.push(type)}});
  const a=h.app;
  t.after(()=>a.destroy());
  a.startLocal();
  const m=a.match, p=m.players[0];
  m.phase='rally'; m.shuttle.live=false; m.shuttle.held=false;
  h.frames(2);pulses.length=0;
  h.click('p0-clear');h.frames(8);
  assert.deepEqual(pulses,[]);
  const hit={type:'hit',p:0,x:p.x+.5,y:1.9,vx:12,vy:1,q:.92,speed:12};
  for(const [shot,impactForce] of [['net',.25],['drive',.6],['smash',.95]])
    a.handleEvent({...hit,shot,impactForce},m);
  assert.deepEqual(pulses,['light','medium','heavy']);
  a.settings.haptics=false;
  a.handleEvent({...hit,shot:'smash',impactForce:1},m);
  assert.equal(pulses.length,3);
});
