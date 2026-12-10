'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const{loadGame}=require('./wechat-test-harness');
test('all character models and every skill render at both quality levels without changing match state or RNG',()=>{
 const h=loadGame();try{
  const Y=h.YY,a=h.app,m=new Y.Match3D(),r=a.R;r.resize();
  assert.equal(Object.keys(Y.CharacterArt.profiles).length,Y.CHARS.length);
  const ctx=r.ctx,v=new Y.CourtView3D(r);
  const random=Y.rand;Y.rand=()=>{throw Error('art changed simulation random stream');};
  for(const c of Y.CHARS)for(const quality of[0,1])for(const side of[0,1]){
   r.quality=quality;m.looks=[Y.lookOf(c.id),Y.lookOf(c.id)];const p=m.players[side];p.x=p.side*3;p.z=.4;p.y=.4;p.onGround=false;
   p.swing={t:.11,dur:.48,style:'smash',btn:'smash',hit:true,contact:{x:p.x+p.dir*.5,y:2.8,z:.1,t:.11}};
   const state=JSON.stringify(m);v.time=1;v.player(ctx,p,m);Y.drawCharacter(ctx,p,m.looks[side],{time:1,quality});assert.equal(JSON.stringify(m),state,c.id);
   for(const id of c.acts){r.characterSkill({p:side,id});r.time+=.14;p.swing=null;const opts=r.charOpts(p,m);const before=JSON.stringify(m);Y.drawCharacter(ctx,p,m.looks[side],opts);v.player(ctx,p,m);v.event({type:'skill',p:side,id},m);v.drawCastEffects(ctx,m,1/60);assert.equal(JSON.stringify(m),before,id);}
  }Y.rand=random;
 }finally{h.app.destroy();}
});
test('skill poses have distinct families, return to ready, and never move the exact racket contact',()=>{
 const h=loadGame();try{const Y=h.YY,m=new Y.Match3D(),p=m.players[0],look=Y.lookOf('dingding'),art=Y.CharacterArt.profile(look);
  const poses=new Set();p.swing=null;
  for(const id of['shensuo','chaolai','xingmen','fanshe','tingyixia','yuyue']){
   const pose=Y.courtPose3D(p,m,1,{art,look,action:Y.CharacterArt.action(id,.2)});poses.add(pose.W2.join());
   assert.equal(Y.CharacterArt.action(id,.7),null);assert.equal(Y.CharacterArt.action(id,-1),null);
  }assert.equal(poses.size,6);
  p.swing={t:.11,dur:.48,style:'smash',btn:'smash',contact:{x:p.x+.55,y:2.6,z:.2,t:.11}};
  const a=Y.courtPose3D(p,m,1,{art,look,action:Y.CharacterArt.action('xingmen',.2)});
  assert.deepEqual([...a.headR],[p.x+.55,2.6,.2]);
  const before=Y.courtPose3D(p,m,1,{art,look});p.swing={...p.swing,fromStyle:'smash',fromDur:.48,style:'drive',dur:.34};
  const after=Y.courtPose3D(p,m,1,{art,look});for(const key of['H1','S1','K1','hd'])assert.deepEqual([...after[key]],[...before[key]],key);
 }finally{h.app.destroy();}
});
test('spatial skill props keep their geometry and draw safely during startup and expiry',()=>{
 const h=loadGame();try{const Y=h.YY,m=new Y.Match3D(),v=new Y.CourtView3D(h.app.R),g=h.app.R.ctx;
  m.looks=[Y.lookOf('dingding'),Y.lookOf('laochen')];
  for(const k of['geoNode','pane','gate','moon','pole','yoyo','wind','ribbon','vineNet'])for(const age of[0,.1,1.5]){
   const e={k,id:1,o:0,x:-2,y:1.4,z:.2,t:1,age,warm:.25,half:.6};
   if(k==='geoNode')Object.assign(e,{guard:1,depth:4,lane:.2});
   const before=JSON.stringify(e);v.device(g,e,m);assert.equal(JSON.stringify(e),before,k);
  }
 }finally{h.app.destroy();}
});

test('botanical growth, sway and transfers animate without changing authoritative entities or RNG',()=>{
 const SVGContext=require('./story-svg-context'),h=loadGame();try{
  const Y=h.YY,F=Y.SkillFX,project=(x,y,z)=>({x:640+x*60,y:570-y*60+z*12,k:60});
  Y.rand=()=>{throw Error('botanical art consumed gameplay randomness');};
  const crowns=new Set();
  for(const r of Object.values(Y.BOTANY_RECIPES)){
   const image=(stage,time,extra={})=>{
    const q={k:'specimen',id:3,recipe:r.species,stage,age:stage+.5,...extra},before=JSON.stringify(q),g=new SVGContext();
    F.plantArt(g,q,640,570,100,time);assert.equal(JSON.stringify(q),before);
    const svg=g.svg('plant');assert.doesNotMatch(svg,/NaN|Infinity|undefined/);return svg;
   };
   assert.equal(new Set([0,1,2].map(stage=>image(stage,2))).size,3);
   crowns.add(image(2,2));assert.notEqual(image(2,2),image(2,2.3));
   for(const k of ['gardenPod','gardenBurr','gardenShift','gardenGust','gardenForm','mouthFlower','vineSnare','siphonVine'])image(2,2,{k,note:'D',rooted:true,snap:.2});
  }
  assert.equal(crowns.size,10);
 }finally{h.app.destroy();}
});

test('both courts draw the rooting meter from the same ground timer and clear it on lift-off',()=>{
 const h=loadGame();try{
  const Y=h.YY,F=Y.SkillFX,g=h.app.R.ctx,labels=[];
  g.fillText=(text)=>labels.push(text);
  const jaw={k:'mouthFlower',id:1,stage:2,age:9.25,rootStart:8,x:2,y:.12,z:0,t:12,biteCount:0};
  const project=(x,y,z)=>({x:160+30*x,y:140-y*30+z*12,k:30});
  F.plantWorld(g,jaw,project,0,30,0);assert.deepEqual(labels,['扎根 50%']);
  const court=new Y.CourtView3D(h.app.R),m=new Y.Match3D();
  m.ents=[jaw];court.draw(g,m,{},0);assert.equal(labels.filter(s=>s==='扎根 50%').length,2);
  labels.length=0;jaw.flying=true;jaw.rootStart=null;
  F.plantWorld(g,jaw,project,0,30,0);assert.deepEqual(labels,[]);
  jaw.flying=false;jaw.rooted=true;jaw.biteCount=1;jaw.t=10.3;
  F.plantWorld(g,jaw,project,0,30,0);assert.deepEqual(labels,['可咬2次 · 11秒']);
 }finally{h.app.destroy();}
});

test('every exported standee and avatar matches the current live vector artist and contains only vector graphics',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),SVGContext=require('./story-svg-context');
 const root=path.resolve(__dirname,'..'),context=vm.createContext({console});
 for(const f of['core','roster','character-art','char','venues','render'])vm.runInContext(fs.readFileSync(path.join(root,'js',f+'.js'),'utf8'),context);
 const Y=context.YY;
 Y.platform={createCanvas(){const g=new SVGContext();return{width:0,height:0,getContext:()=>g,svg(title){return g.svg(title).replace('width="1280" height="720" viewBox="0 0 1280 720"',`width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}"`);}};}};
 for(const c of Y.CHARS){
  const look=Y.lookOf(c.id);
  for(const [file,svg]of[[c.id+'.svg',Y.characterIllustration(look,360,460).svg(look.name+' · '+c.title)],['avatars/'+c.id+'.svg',Y.portrait(look,160).svg(look.name+' · 角色头像')]]){
   assert.doesNotMatch(svg,/<image\b|data:image|NaN|Infinity|undefined/);assert.match(svg,/<path\b/);
   assert.equal(fs.readFileSync(path.join(root,'assets/characters',file),'utf8'),svg,file+': run node tools/export-character-art.js');
  }
 }
});

test('the calligraphy grip stays on its shaft, clear of the face, and fully inside the gallery bounds throughout idle',()=>{
 const h=loadGame();try{
  const Y=h.YY,look=Y.lookOf('zhuzhu'),p={idx:0,dir:1,vx:0,vy:0,onGround:true,swing:null,runPhase:0,land:0,x:0,y:0,buff:{}};
  const distance=(q,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],u=Y.clamp(((q[0]-a[0])*dx+(q[1]-a[1])*dy)/(dx*dx+dy*dy),0,1);return Math.hypot(q[0]-a[0]-u*dx,q[1]-a[1]-u*dy);};
  for(let t=0;t<12;t+=.17){
   const P=Y.CharacterArt.displayPose(p,t,look,Y.charPose(p,t)),ends=Y.CharacterArt.brushEnds(P),bounds=Y.CharacterArt.displayBounds(P);
   assert.equal(P.handGesture,'brush');assert.equal(P.showRacket,false);
   assert.ok(distance(P.W,...ends)<.035,'thumb and index must overlap the shaft');
   assert.ok(distance([P.hd[0],P.hd[1]+Y.CharacterArt.style.headLift],...ends)>.34,'brush stays outside the face');
   for(const [x,y]of ends)assert.ok(x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY,'brush is never cropped');
  }
 }finally{h.app.destroy();}
});

test('every illustrated character has an independent authored silhouette and renders without the match skeleton',()=>{
 const h=loadGame();try{
  const Y=h.YY,bodies=new Set(),arms=new Set(),draw=Y.drawCharacter,pose=Y.charPose;
  Y.drawCharacter=Y.charPose=()=>{throw Error('standees must use their authored SVG contours');};
  try{for(const c of Y.CHARS){
   const look=Y.lookOf(c.id),f=Y.CharacterArt.figures[look.name];assert.ok(f,c.id);
   bodies.add(f.body);arms.add(f.backArm+'|'+f.frontArm);
   const geo=Y.CharacterArt.figureGeometry(look),headHeight=2.37*geo.headRadius,totalHeight=geo.footY-geo.head[1]+1.34*geo.headRadius;
   assert.ok(totalHeight/headHeight>=4.5-1e-9&&totalHeight/headHeight<=5+1e-9,c.id+' stays within 4.5–5 heads');
   for(let y=geo.top-70;y<850;y+=8){assert.ok(geo.mapY(y+1)>geo.mapY(y),'proportion mapping cannot fold a joint');}
   Y.characterIllustration(look,360,460);Y.portrait(look,160);
  }}finally{Y.drawCharacter=draw;Y.charPose=pose;}
  assert.equal(bodies.size,Y.CHARS.length);assert.equal(arms.size,Y.CHARS.length);
 }finally{h.app.destroy();}
});

test('personal ready poses differ on both courts while real racket contacts stay exact',()=>{
 const h=loadGame();try{
  const Y=h.YY,m=new Y.Match3D(),p=m.players[0],twod=new Set(),threed=new Set();m.shuttle.live=false;
  for(const c of Y.CHARS){
   const look=Y.lookOf(c.id),identity=Y.CharacterArt.motionFor(p,look);p.swing=null;
   const a=Y.charPose(p,1,{identity}),b=Y.courtPose3D(p,m,1,{look,art:Y.CharacterArt.profile(look)});
   twod.add(JSON.stringify([a.E,a.W,a.E2,a.W2]));threed.add(JSON.stringify([b.headR,b.W2]));
   p.swing={t:.11,dur:.34,style:'clear',kind:'over',contact:{x:p.x+p.dir*.55,y:2.05,z:p.z+.12,t:.11}};
   const hit=Y.courtPose3D(p,m,1,{look,art:Y.CharacterArt.profile(look)});assert.deepEqual([...hit.headR],[p.swing.contact.x,p.swing.contact.y,p.swing.contact.z],c.id);
  }
  assert.equal(twod.size,Y.CHARS.length);assert.equal(threed.size,Y.CHARS.length);
  const t=Y.lookOf('tianchu');assert.equal(t.gender,'male');assert.equal(t.ageYears,29);assert.equal(t.glasses,'rect');assert.equal(t.hair,'part');assert.match(Y.char('tianchu').bio,/29 岁/);
  const x=Y.lookOf('xiaohong');assert.equal(x.gender,'male');assert.equal(x.hair,'side');assert.equal(x.shortHair,true);assert.equal(x.glasses,'rect');assert.equal(x.shirt,'#e8364f');assert.match(Y.char('xiaohong').bio,/男生/);
  const chen=Y.lookOf('laochen');assert.equal(chen.mature,true);assert.equal(chen.glasses,'round');assert.equal(chen.shirt,'#2fb5a8');
 }finally{h.app.destroy();}
});

test('front-facing shoes remain centred under their own ankles instead of projecting sideways',()=>{
 const SVGContext=require('./story-svg-context'),h=loadGame();try{
  const Y=h.YY;
  for(const c of Y.CHARS){
   const look=Y.lookOf(c.id),geo=Y.CharacterArt.figureGeometry(look);
   assert.equal(geo.feet.length,2);
   for(const foot of geo.feet){
    assert.ok([...foot.ankle,...foot.calf,foot.angle].every(Number.isFinite));
    assert.ok(Math.abs(foot.angle)<=.25,c.id+' ankle turns only slightly');
    const g=new SVGContext();Y.CharacterArt.figureShoe(g,{ankle:[0,0],angle:0},look);
    const d=g.body[0].match(/ d="([^"]+)"/)[1],values=d.match(/[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g).map(Number);
    const xs=values.filter((_,i)=>i%2===0),ys=values.filter((_,i)=>i%2===1),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    assert.ok(Math.abs((left+right)*.5)<2,c.id+' collar and toe stay on ankle centreline');
    assert.ok(bottom>20&&top<-15&&right-left<bottom-top,c.id+' toe projects forward, not sideways');
   }
  }
 }finally{h.app.destroy();}
});

test('native renderer carries the actual bitten ankle through the 3D character renderer and both camera mirrors',()=>{
 const h=loadGame();try{
  const Y=h.YY,fx=Y.SkillFX,m=new Y.Match3D(),v=new Y.CourtView3D(h.app.R),g=h.app.R.ctx;
  const p=m.players[1];p.x=2.1;p.z=.5;p.buff={jawBind:.4,jawSlow:1.9};m.phase='rally';
  const jaw={k:'mouthFlower',o:0,id:22,x:2.8,y:.12,z:.72,stage:2,rooted:true,age:3,t:5,
    strikes:[null,{at:2.8,x:p.x,z:p.z}]};
  const before=JSON.stringify(jaw),paint=fx.plantWorld,targets=[];
  fx.plantWorld=(...args)=>{targets.push(args[6]);return paint(...args);};
  const bite=fx.bitingTarget(m,jaw,0);assert.equal(bite.player,p);
  for(const mirror of [false,true]){h.app.R.mirror=mirror;v.device(g,jaw,m,bite);assert.equal(targets.at(-1),bite);}
  assert.equal(JSON.stringify(jaw),before);p.buff.teacherHide=1;p.cnt.teacher={};p.onGround=true;assert.equal(fx.bitingTarget(m,jaw,0),null);
  assert.ok(fx.bitingTarget(m,jaw,1));jaw.age+=1;assert.equal(fx.bitingTarget(m,jaw,1),null);
 }finally{h.app.destroy();}
});
