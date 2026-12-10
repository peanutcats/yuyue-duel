'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const vm = require('node:vm');

test('quick battle armory selection reaches the actual on-court drawing and survives restart', () => {
  const h = loadGame(), { app, YY } = h;
  h.click('battle'); h.click('ai');
  for (const [cat, id] of [['racket','r_heavy'],['shoe','sh_stable']]) {
    h.click('ai-gear'); h.click('gcat-'+cat); h.click('kit-edit');h.click('gitem-' + id); h.click('kit-ok');
  }
  h.click('ai-start');
  const base = { ...app.match.looks[0] }, draws = [], draw = YY.drawCharacter;
  YY.drawCharacter = (ctx, p, look, opt) => { if (p.idx === 0 && !opt.flat) draws.push(look); return draw(ctx, p, look, opt); };
  h.frames(3);
  assert.ok(draws.length);
  for (const look of draws) {
    assert.equal(look.racketArt, YY.GEAR_ART.racket.r_heavy);
    assert.equal(look.shoeArt, YY.GEAR_ART.shoe.sh_stable);
  }
  assert.deepEqual({ ...app.match.looks[0] }, base, 'character palette must not be mutated');
  app.restart(); h.frames(2);
  assert.equal(app.R.lookOf(app.match, 0).racketArt, YY.GEAR_ART.racket.r_heavy);
  app.destroy();
});

test('all equipped rackets and shoes change the drawing, including starters and every character', () => {
  const h = loadGame(), { app, YY } = h; app.startAI('easy');
  const m = app.match, p = m.players[0], R = app.R;
  const gradient = { addColorStop() {} };
  function geometry(look) {
    const paths = [], ctx = new Proxy({}, { set(o,k,v) { o[k]=v;return true; }, get(o,k) {
      if(k in o)return o[k];
      if(k === 'createLinearGradient' || k === 'createRadialGradient')return ()=>gradient;
      if(k === 'measureText')return ()=>({width:1});
      return (...args)=>{ if(['moveTo','lineTo','ellipse','arc','fillRect','quadraticCurveTo','bezierCurveTo'].includes(k))paths.push([k,...args]); };
    }});
    YY.drawCharacter(ctx, p, look, { time: 0, mood: 'play' });
    return JSON.stringify(paths);
  }
  const old = geometry(m.looks[0]);
  for (const c of YY.CHARS) {
    m.looks[0] = YY.lookOf(c.id);
    for (const cat of ['racket','shoe']) for (const item of YY.GEAR[cat]) {
      p.gear = { r: cat==='racket'?item.id:'r_basic', s: cat==='shoe'?item.id:'sh_basic' };
      const look = R.lookOf(m, 0);
      assert.equal(look[cat+'Art'], YY.GEAR_ART[cat][item.id], c.id+'/'+item.id);
      assert.notEqual(geometry(look), old, 'equipment must affect paths, not only a hidden property');
      assert.equal(look, R.lookOf(m,0), 'reuse cached appearance');
    }
  }
  // Same character and pose: themed shapes differ from the starter shapes.
  m.looks[0]=YY.lookOf('lingfeng');p.gear={r:'r_basic',s:'sh_basic'};
  const basic=geometry(R.lookOf(m,0));
  for(const g of [{r:'r_prism',s:'sh_basic'},{r:'r_basic',s:'sh_stable'},{r:'r_basic',s:'sh_cushion'}]) {
    p.gear=g;assert.notEqual(geometry(R.lookOf(m,0)),basic);
  }
  app.destroy();
});

test('jet exhaust follows airborne movement, respects pause and quality budgets, and never mutates authority', t => {
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY}=h;
  YY.Profile.unlock('char','guoge');YY.Profile.choose('char','guoge');app.startAI('easy');
  const m=app.match,p=m.players[0],R=app.R;m.phase='rally';m.marketGain(p,2900);
  // New cosmetic emissions must not draw from the random stream used by shots / stock prices.
  vm.runInContext('Math.random = () => { throw Error("cosmetics used gameplay RNG"); };',h.context);
  for(const quality of [1,0])for(const move of [0,4]){
    R.clearFx();R.quality=quality;p.vx=move;p.onGround=!move;
    const before=JSON.stringify({p,shuttle:m.shuttle,sk:m.sk,score:m.score});
    for(let i=0;i<360;i++){R.time+=1/60;R.marketFx(m,1/60);R.drawParts(R.ctx,1/60);}
    assert.equal(R.parts.some(q=>q.form==='flame'),!!move,'jet exhaust runs only in the air');
    assert.ok(R.parts.length<=(quality?130:40),'bounded long-running emissions');
    assert.equal(JSON.stringify({p,shuttle:m.shuttle,sk:m.sk,score:m.score}),before);
    const frozen=JSON.stringify(R.parts);R.marketFx(m,0);R.drawParts(R.ctx,0);assert.equal(JSON.stringify(R.parts),frozen,'pause freezes particles');
    for(const q of R.parts)for(const v of [q.x,q.y,q.vx,q.vy,q.rot,q.t])assert.ok(Number.isFinite(v));
  }
});

test('online market tiers activate cosmetics, upgrades burst once and downgraded equipment sheds stale particles', t=>{
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY}=h;app.startAI('easy');
  const m=new YY.Match({skills:[YY.skillSet('guoge'),null]}),p=m.players[0],R=app.R;m.phase='rally';
  const view={phase:'rally',players:[{...p},{...m.players[1]}],shuttle:{},looks:[YY.lookOf('guoge'),YY.lookOf('lingfeng')]};
  YY.skUnpack(view,null,JSON.parse(JSON.stringify(YY.skPack(m))),1);R.marketFx(view,.02);
  m.marketGain(p,2900);YY.skUnpack(view,null,JSON.parse(JSON.stringify(YY.skPack(m))),1);R.marketFx(view,.02);
  assert.equal(R.lookOf(view,0).marketTier,6);assert.equal(R.parts.filter(q=>q.form==='ascend').length,1);
  for(let i=0;i<5;i++)R.marketFx(view,.02);
  assert.equal(R.parts.filter(q=>q.form==='ascend').length,1,'same tier must not retrigger');
  const smash={x:-2,y:2,vx:20,vy:-4,shot:'smash'};
  R.marketHit(view.players[0],smash);assert.ok(!R.parts.some(q=>q.form==='shock'),'ordinary smash is visually distinct');
  R.marketHit(view.players[0],{...smash,rocket:'overdrive'});assert.ok(R.parts.some(q=>q.form==='shock'));assert.ok(R.parts.some(q=>q.form==='flame'),'rocket hits burn');
  m.marketGain(p,99-p.market.coins);YY.skUnpack(view,null,JSON.parse(JSON.stringify(YY.skPack(m))),1);R.marketFx(view,.02);
  assert.equal(R.parts.filter(q=>q.marketOwner===0).length,0,'old rocket jets disappear on liquidation');
  assert.equal(R.lookOf(view,0).marketTier,0);R.clearFx();assert.equal(R.parts.length,0);
});

test('Guoge tiers draw wood, alloy, shoe and rocket effects only when their equipment is used', t => {
  const h=loadGame();t.after(()=>h.app.destroy());const {app,YY}=h;
  YY.Profile.unlock('char','guoge');YY.Profile.choose('char','guoge');app.startAI('easy');
  const m=app.match,p=m.players[0],R=app.R;m.phase='rally';R.quality=1;
  vm.runInContext('Math.random = () => { throw Error("cosmetics used gameplay RNG"); };',h.context);
  const want={'-1':['clank','iron'],0:['chip','print'],1:['chip'],5:['shock','flame','ember'],6:['shock','flame','ember']};
  for(const [coins,key] of [[-50,-1],[60,0],[200,1],[450,2],[800,3],[1000,4],[1400,5],[3000,6]]){
    m.marketGain(p,coins-p.market.coins);p.gear=null;assert.equal(R.marketKey(p),key,'tier for '+coins);
    R.clearFx();R.marketFx(m,1/60);
    const forms=new Set(),seen=()=>R.parts.forEach(q=>q.marketOwner===0&&forms.add(q.form));
    R.marketHit(p,{x:-2,y:2,vx:18,vy:-5,shot:'smash',rocket:key>=5?'thrust':null});seen();const arc=R.parts.some(q=>q.type==='arc');
    p.onGround=true;p.vx=4.5;for(let i=0;i<40;i++){R.time+=1/60;R.marketFx(m,1/60);R.drawParts(R.ctx,1/60);seen();}
    if(key>=3)assert.ok(R.parts.some(q=>q.type==='streak'),'jet shoes leave a sprint streak');
    p.onGround=false;p.vy=4;for(let i=0;i<6;i++){R.time+=1/60;R.marketFx(m,1/60);seen();}
    for(const f of want[key]||[])assert.ok(forms.has(f),`tier ${key} shows ${f} (got ${[...forms]})`);
    assert.equal(arc,key>=2,'alloy and rocket rackets draw a swing arc');
    for(const q of R.parts)for(const v of [q.x,q.y,q.vx,q.vy,q.t])assert.ok(Number.isFinite(v));
    p.onGround=true;p.vy=0;
    Object.assign(m.shuttle,{live:true,held:false,lastHitter:0,x:0,y:3,vx:12,vy:1,rocket:null});R.marketBall(m,.1);
    assert.equal(R.ballFx,null,'ordinary returns never get a rocket trail');
    if(key>=5){m.shuttle.rocket='thrust';R.marketBall(m,.1);assert.equal(R.ballFx,key);}
    m.shuttle.live=false;
  }
});

test('loadout skills and equipment share the active painted idle, including a late texture load',async t=>{
  const h=loadGame({wxOverrides:{createImage(){return {set src(value){this.path=value;queueMicrotask(()=>this.onload());}};}}});
  const {app,YY}=h,u=app.ui,S=YY.CharacterSprites,char='xingxing',gear=YY.Profile.gear(char);
  t.after(()=>app.destroy());
  const poses=[],motion=YY.PortraitMotion.draw;
  YY.PortraitMotion.draw=function(g,id,portrait,size,x,y,w,h,time,face,rect,atlas,rig,drawGear){
    poses.push({id,time,face,atlas,drawGear});
    return motion.apply(this,arguments);
  };
  app.show('ai');u.openKitPicker({char,kit:YY.Profile.kit(char),gear});
  YY.CharacterArt.drawFigure=()=>assert.fail('loadout drew the legacy vector standee');
  u.kitPicker();assert.equal(poses.length,0,'cold selection waits for its own painted image');
  await S.load(char,['portrait','expression','idle']);
  const last=()=>poses.findLast(p=>p.id===char);
  h.frames(2);const first=last();h.frames(3);
  assert.ok(last().time>first.time);assert.equal(last().drawGear,undefined);
  assert.match(last().face.path,/xingxing\/expression.png$/);assert.match(last().atlas.path,/xingxing\/idle.png$/);
  h.click('gcat-racket');h.click('gitem-r_heavy');
  assert.equal(u.picker.gear.racket,gear.racket);
  const preview=u.picker.gearArt;assert.equal(typeof last().drawGear,'function');
  assert.ok(preview.useStand && preview.stand,'the player holding a shuttle keeps her prop and previews the selected racket beside it');
  h.frames(3);assert.equal(u.picker.gearArt,preview,'only equipment layers are cached');assert.equal(last().atlas,first.atlas);
  h.click('kit-edit');h.click('gitem-r_heavy');h.click('gcat-shoe');h.click('gitem-sh_stable');
  h.click('gcat-string');h.click('gitem-s_rep');
  assert.equal(u.picker.gearArt.key,[char,'r_heavy','s_rep','sh_stable'].join('/'));
  h.click('gcat-skill');assert.equal(last().drawGear,undefined);assert.equal(last().atlas,first.atlas);
  h.click('kit-close');assert.deepEqual({...YY.Profile.gear(char)},{...gear});
  // A painted racket that already belongs to the hand keeps its idle layer.
  const held='lingfeng';await S.load(held,['portrait','idle','expression']);
  u.openKitPicker({char:held,kit:YY.Profile.kit(held),gear:YY.Profile.gear(held),tab:'racket'});
  h.frames();assert.equal(u.picker.gearArt.useStand,false);assert.equal(poses.at(-1).id,held);
  assert.match(poses.at(-1).atlas.path,/lingfeng\/idle.png$/);
});

test('only an equipped, activated trait paints in 2D and 3D, including low quality',t=>{
  const {app:a,YY:Y}=loadGame({width:568,height:320,safe:true});t.after(()=>a.destroy());
  const R=a.R,calls=[],paint=Y.gearFeedback.drawTrait;
  Y.gearFeedback.drawTrait=(ctx,key,u,quality)=>{calls.push([key,u,quality]);paint(ctx,key,u,quality);};
  for(const mode of ['2d','3d'])for(const quality of [0,1]){
    a.setCourtMode(mode);a.settings.skills=false;a.startAI('easy');R.quality=quality;
    const m=a.match,p=m.players[0];m.phase='rally';
    for(const slot of ['racket','shoe'])for(const item of Y.GEAR[slot]){
      R.clearFx();calls.length=0;
      p.gear={r:slot==='racket'?item.id:'r_basic',s:slot==='shoe'?item.id:'sh_basic'};
      Object.assign(p,{onGround:true,vx:3,vz:.6,z:1.1,runPhase:0});
      for(const type of ['step','turn','jump','land','hit']){
        a.handleEvent({type,p:0,x:p.x,y:1.85,z:.65,vx:12,vy:2,vz:1,q:.8,shot:'clear'},m);
        p.runPhase+=Math.PI;
        R.draw(m,{},.016);
      }
      assert.deepEqual(calls,[],item.id+' ordinary play');
      const activate=k=>a.handleEvent({type:'gear',k,p:0,x:p.x,y:slot==='shoe'?0:1.85,z:p.z,w:1},m);
      activate('pressReady');activate('unknown');activate(slot==='shoe'?'quick':'moon');
      R.draw(m,{},.016);assert.deepEqual(calls,[],'readiness and unrelated events stay quiet');
      if(!item.trait)continue;
      activate(item.trait.k);
      const before=JSON.stringify(R.gearPulse[0]);
      R.draw(m,{},.10);R.draw(m,{},0);
      assert.deepEqual(calls.map(c=>c[0]),[item.trait.k,item.trait.k]);
      assert.equal(calls[0][1],calls[1][1],'pause holds the envelope');
      assert.equal(calls[0][2],!!quality);
      assert.equal(before,JSON.stringify(R.gearPulse[0]));
      assert.ok(R.charOpts(p,m)[slot+'Pulse']>0);
      R.time+=1.1;calls.length=0;R.draw(m,{},0);
      assert.equal(calls.length,0);assert.equal(R.gearPulse[0][slot],undefined);
    }
  }
});

test('trait presentation follows match settlement for the third crossing and the second takeoff',t=>{
  const {app:a,YY:Y}=loadGame();t.after(()=>a.destroy());
  for(const mode of ['2d','3d']){
    a.setCourtMode(mode);a.startAI('easy');
    const m=a.match,p=m.players[0],R=a.R;
    p.gear={r:'r_tide',s:'sh_cushion'};p.stamina=60;m.phase='rally';m.events.length=0;
    const drain=()=>{for(const e of m.events.splice(0))a.handleEvent(e,m);};
    for(let ver=1;ver<=3;ver++){
      Object.assign(m.shuttle,{live:true,netHit:false,crossedNet:true,lastHitter:0,ver});
      p.gt.pend=ver;m.gearStep();m.gearStep();drain();
      assert.equal(R.gearPulse[0].racket?.key,ver===3?'tide':undefined);
    }
    assert.equal(p.stamina,63);
    assert.equal(m.gearJump(p),1);m.gearLanded(p);drain();assert.equal(R.gearPulse[0].shoe,undefined);
    m.time+=.5;assert.ok(m.gearJump(p)<1);drain();assert.equal(R.gearPulse[0].shoe.key,'rebound');
    assert.equal(R.gearPulse[0].racket.key,'tide','shoe and racket can light independently');
    const original=R.gearPulse[0].shoe;m.gearLanded(p);m.time+=.1;
    assert.equal(m.gearJump(p),1);drain();assert.equal(R.gearPulse[0].shoe,original,'cooldown never restarts the effect');
    a.handleEvent({type:'serveReady'},m);assert.deepEqual(Object.keys(R.gearPulse[0]),[]);
  }
});

test('online trait cues restore both loadouts from the authoritative frame and contact lane',t=>{
  const h=loadGame();t.after(()=>h.app.destroy());
  const server=require('../server/rooms').YY,R=h.app.R;
  const m=server.createMatch({courtMode:'3d',gear:[{racket:'r_heavy',shoe:'sh_light'},{racket:'r_prism',shoe:'sh_stable'}]});
  m.phase='rally';const p=m.players[1];
  p.x=3;p.z=-.4;
  Object.assign(m.shuttle,{x:2.5,y:1.9,z:-1.2,live:true,held:false,lastHitter:0,crossedNet:true,shot:'clear'});
  m.beginSwing(p,'clear');p.swing.t=server.C.SW_SWEET;m.events.length=0;
  m.doHit(p,p.swing,.02,1);
  const sn=server.snapshot(m,m.events,1),view=new h.YY.GuestView();
  view.push(JSON.parse(JSON.stringify(sn)),1);view.update(1.2);
  assert.equal(view.players[0].gear.r,'r_heavy');assert.equal(view.players[1].gear.s,'sh_stable');
  const trigger=view.events.find(e=>e.k==='precise');assert.ok(trigger);
  R.gearFx(trigger,view);const cue=R.gearPulse[1].racket;
  assert.equal(cue.key,'precise');assert.equal(cue.z,m.shuttle.z);
  assert.notEqual(cue.z,p.z);
});
