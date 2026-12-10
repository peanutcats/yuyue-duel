'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
function info(w=844,h=390,extra={}){return{windowWidth:w,windowHeight:h,pixelRatio:3,safeArea:{left:32,top:0,right:w-24,bottom:h-12},...extra};}
function geometry(h){const {R,ui:u}=h.app;return{W:R.W,H:R.H,dpr:R.dpr,scale:u.scale,originX:u.originX,originY:u.originY,w:u.W,h:u.H,canvasW:R.cv.width,canvasH:R.cv.height};}
function lobby(h){
 const a=h.app,Y=h.YY,sent=[];a.net.code='PJNR';a.net.player=0;a.net.status='connected';a.net.features=['skills','ready-room-v1','skill-kit-v2','gear-v1','court3d-v1'];a.net.send=m=>{sent.push(m);return true;};a.net.wake=()=>{};
 a.serverMessage({t:'room',room:'PJNR',phase:'lobby',revision:3,rules:{skills:true,courtMode:'2d',target:7},venue:'arena',wins:[0,0],players:[{char:'zhu',kit:['jiezou','tingyixia'],gear:Y.Profile.gear('zhu'),identity:{nickname:'测试玩家',id:'YY-TEST'},ready:false,connected:true},null]});h.frames();return sent;
}
function tapRaw(h,id){const u=h.app.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled);assert.ok(b,id);const touch={identifier:91,clientX:u.originX+(b.x+b.w/2)*u.scale,clientY:u.originY+(b.y+b.h/2)*u.scale};h.events.TouchStart({changedTouches:[touch]});h.events.TouchEnd({changedTouches:[touch]});h.frames();}

for(const entry of ['invite','capsule'])test(entry+' protects the original landscape before hide and through a slow native restore',()=>{
 let current=info(),menuShare;
 const h=loadGame({windowInfo:()=>current,wxOverrides:{onShareAppMessage(fn){menuShare=fn;}}});
 try{
  const sent=lobby(h),before=geometry(h);
  if(entry==='invite')tapRaw(h,'invite');else assert.match(menuShare().query,/room=PJNR/);
  current=info(390,844);h.events.WindowResize(current);h.frames(12);
  assert.deepEqual(geometry(h),before,'share sheet resize can arrive before hide');
  if(entry==='invite'){h.events.Hide();h.frames();h.events.Show({});}
  h.events.WindowResize(current);h.frames(65,60);
  assert.deepEqual(geometry(h),before,'stale native getter outlives the initial recovery window');
  current=info(932,430);h.frames(45);
  assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.H,430);
  tapRaw(h,'room-ready');assert.ok(sent.some(d=>d.t==='ready'));
  h.frames(200);h.app.R.cv.width=430;h.app.R.cv.height=932;h.frames(10);
  assert.equal(h.app.R.cv.width,Math.round(932*h.app.R.dpr));assert.equal(h.app.R.cv.height,Math.round(430*h.app.R.dpr));
 }finally{h.app.destroy();}
});

test('share-return keeps the lobby scale while window metrics settle without another resize event',()=>{
 let current=info(),shares=0;const h=loadGame({windowInfo:()=>current,wxOverrides:{shareAppMessage(d){shares++;assert.match(d.query,/room=PJNR/);}}});
 try{const sent=lobby(h),before=geometry(h),room=h.app.roomState;
  tapRaw(h,'invite');assert.equal(shares,1);h.events.Hide();h.frames();
  current=info(390,844,{safeArea:{left:0,top:59,right:390,bottom:810}});h.events.Show({query:{}});
  assert.deepEqual(geometry(h),before,'do not commit the share sheet portrait metrics on wake');
  h.frames(3);current=info();h.frames(45);
  assert.deepEqual(geometry(h),before);assert.equal(h.app.screen,'lobby');assert.equal(h.app.roomState,room);assert.equal(h.app.net.code,'PJNR');
  tapRaw(h,'invite');assert.equal(shares,2);tapRaw(h,'room-ready');assert.ok(sent.some(d=>d.t==='ready'&&d.revision===3));
 }finally{h.app.destroy();}
});

test('late safe-area and pixel-ratio corrections restore UI, canvas and touch coordinates together',()=>{
 let current=info();const h=loadGame({windowInfo:()=>current});
 try{lobby(h);const before=geometry(h);h.events.Hide();h.frames();
  current=info(844,390,{pixelRatio:1,safeArea:{left:32,top:59,right:820,bottom:356}});h.events.Show({});h.frames(18);
  current=info();h.frames(65);assert.deepEqual(geometry(h),before);
  assert.equal(h.app.ui.v.W,h.app.R.W);assert.equal(h.app.ui.v.H,h.app.R.H);tapRaw(h,'room-character');assert.ok(h.app.ui.characterPicker);
 }finally{h.app.destroy();}
});

test('a late portrait resize from the share sheet cannot overwrite the restored foreground layout',()=>{
 let current=info();const h=loadGame({windowInfo:()=>current});
 try{lobby(h);const before=geometry(h);h.events.Hide();h.frames();h.events.Show({});
  h.events.WindowResize({windowWidth:390,windowHeight:844});assert.deepEqual(geometry(h),before);
  h.frames(35);assert.deepEqual(geometry(h),before);assert.equal(h.app.screen,'lobby');
  current=info(932,430);h.events.WindowResize({windowWidth:932,windowHeight:430});h.frames(22);
  assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.H,430,'a real foreground window change still takes effect');
 }finally{h.app.destroy();}
});

test('each resize uses one viewport sample even when the native getter changes between reads',()=>{
 let calls=0,current=info();const h=loadGame({windowInfo:()=>{calls++;return current;}});
 try{calls=0;h.app.resize();assert.equal(calls,1,'renderer and UI share one window measurement');
  let n=0;h.wx.getWindowInfo=()=>++n===1?info():info(932,430,{pixelRatio:1});h.app.resize();
  assert.equal(n,1);assert.equal(h.app.R.W,h.app.ui.v.W);assert.equal(h.app.R.H,h.app.ui.v.H);
  assert.equal(h.app.R.cv.width,Math.round(h.app.R.W*h.app.R.dpr));
 }finally{h.app.destroy();}
});

test('resize event dimensions take effect before a stale window getter catches up',()=>{
 let current=info();const h=loadGame({windowInfo:()=>current});
 try{h.events.WindowResize({windowWidth:932,windowHeight:430});assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.H,430);
  h.frames(25);assert.equal(h.app.R.W,932,'stale getter cannot undo the newer event');
  current=info(932,430);h.frames(45);assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.W,932);
  h.events.WindowResize({size:{windowWidth:844,windowHeight:390}});assert.equal(h.app.R.W,844);
 }finally{h.app.destroy();}
});

test('foreground checks back off, preserve an actual new window size and skip unchanged canvas rebuilds',()=>{
 let current=info(),reads=0;const h=loadGame({windowInfo:()=>{reads++;return current;}});
 try{lobby(h);h.events.Hide();h.frames();current=info(932,430);h.events.Show({});
  let builds=0;const build=h.app.R.buildLayers;h.app.R.buildLayers=function(){builds++;return build.call(this);};
  h.frames(90);assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.H,430);const changed=builds;
  h.frames(120);assert.equal(builds,changed,'matching measurements do not reset canvas or controls');assert.ok(reads<50,'no per-frame native API polling');
  const done=reads;h.frames(180);assert.ok(reads>done&&reads-done<=3,'stable windows still catch unannounced changes with at most one read per second');
 }finally{h.app.destroy();}
});

test('repeated sharing repairs a host-reset canvas, ignores hidden resizes and tolerates unavailable metrics',()=>{
 let current=info(),broken=false;const h=loadGame({windowInfo:()=>{if(broken)throw Error('native window not ready');return current;}});
 try{lobby(h);const before=geometry(h);
  for(let i=0;i<3;i++){h.events.Hide();h.frames();current=info(390,844);h.events.WindowResize({windowWidth:390,windowHeight:844});
   h.app.R.cv.width=390;h.app.R.cv.height=844;current=info();h.events.Show({});h.frames(4);assert.deepEqual(geometry(h),before);assert.equal(h.app.net.code,'PJNR');}
  h.app.R.cv.width=844;h.app.R.cv.height=390;h.frames(12);assert.deepEqual(geometry(h),before,'repair a late host canvas reset even when window info stays the same');
  h.events.Hide();h.frames();broken=true;assert.doesNotThrow(()=>h.events.Show({}));h.frames(12);broken=false;h.frames(45);assert.deepEqual(geometry(h),before);
  h.wx.getWindowInfo=()=>info(0,NaN,{pixelRatio:NaN});assert.doesNotThrow(()=>h.app.resize());assert.deepEqual(geometry(h),before);
 }finally{h.app.destroy();}
});

function phone(t, extra={}) {
  let reading=info(844,390,{screenWidth:390,screenHeight:844}),turns=0;
  const h=loadGame({windowInfo:()=>reading,wxOverrides:{getDeviceInfo:()=>({platform:'ios'}),
    setDeviceOrientation(o){assert.equal(o.value,'landscape');turns++;},...extra}});
  t.after(()=>h.app.destroy());
  return {h,set:(w,h,overrides={})=>{reading=info(w,h,{screenWidth:390,screenHeight:844,...overrides});},turns:()=>turns};
}

for(const exit of ['background','delayed share','resize before hide']){
 test(exit+' keeps a phone landscape through reversed measurements and recovers without a final resize',t=>{
  const {h,set}=phone(t);const sent=lobby(h),before=geometry(h);
  if(exit==='delayed share'){tapRaw(h,'invite');h.frames(340);}
  if(exit==='resize before hide'){set(390,844);h.events.WindowResize({windowWidth:390,windowHeight:844});}
  assert.deepEqual(geometry(h),before);
  if(exit!=='delayed share')h.events.Hide();
  set(390,844);if(exit!=='delayed share')h.events.Show({query:{}});
  h.events.WindowResize({windowWidth:390,windowHeight:844});h.frames(110,65);
  assert.deepEqual(geometry(h),before);
  set(932,430,{screenWidth:430,screenHeight:932});h.frames(165);
  assert.equal(h.app.R.W,932);assert.equal(h.app.ui.v.H,430);tapRaw(h,'room-ready');
  assert.ok(sent.some(m=>m.t==='ready'&&m.revision===3));
 });
}

test('positive placeholder, mixed-axis and backing-pixel reports never become a fullscreen phone layout',t=>{
 const {h,set}=phone(t);lobby(h);const before=geometry(h);
 h.events.Hide();h.events.Show({});
 for(const [w,height] of [[1,1],[844,844],[390,390],[844,1170],[2532,1170],[844,130]]){
   set(w,height);h.events.WindowResize({size:{windowWidth:w,windowHeight:height}});h.frames(35);
   assert.deepEqual(geometry(h),before,'rejected native size '+w+'x'+height);
 }
 set(844,390);h.frames(140);assert.deepEqual(geometry(h),before);
});

test('a late silent native correction is detected even after several seconds of apparently stable foreground',t=>{
 const {h,set}=phone(t);lobby(h);
 h.events.Hide();h.events.Show({});h.frames(470);
 set(932,430,{screenWidth:932,screenHeight:430,pixelRatio:2,safeArea:{left:45,top:0,right:907,bottom:415}});
 h.frames(170);const a=h.app;
 assert.deepEqual([a.R.W,a.R.H,a.ui.v.W,a.ui.v.H,a.ui.originX,a.ui.v.dpr],[932,430,932,430,45,2]);
});

test('foreground rebinds both native buffer dimensions even when JS getters still report the expected values',t=>{
 const {h}=phone(t),a=h.app;lobby(h);
 const buffer=a.R.cv,desired=[buffer.width,buffer.height],reported=desired.slice(),native=desired.slice(),writes=[0,0];
 ['width','height'].forEach((key,i)=>Object.defineProperty(buffer,key,{configurable:true,get:()=>reported[i],set:v=>{native[i]=reported[i]=v;writes[i]++;}}));
 h.events.Hide();native.reverse();h.events.Show({});h.frames(1);
 assert.deepEqual(native,desired);assert.ok(writes.every(n=>n>0));
 const count=writes.slice();h.frames(200);assert.deepEqual(writes,count,'stable frames reuse the native surface');
});

test('a newer explicit resize does not borrow safe area or density from the stale window',t=>{
 const {h,set}=phone(t);const a=h.app;h.frames(4);
 set(844,390,{pixelRatio:1,screenWidth:932,screenHeight:430,safeArea:{left:0,top:0,right:840,bottom:388}});
 h.events.WindowResize({size:{windowWidth:932,windowHeight:430}});
 assert.deepEqual([a.R.W,a.R.H,a.ui.v.left,a.ui.v.right,a.ui.v.dpr],[932,430,32,24,3]);
 set(932,430,{screenWidth:932,screenHeight:430,pixelRatio:2});h.frames(30);
 assert.deepEqual([a.ui.v.left,a.ui.v.right,a.ui.v.dpr],[32,24,2]);
});

test('an explicit landscape event survives a stale getter and its metadata can arrive much later',t=>{
 const {h,set}=phone(t);lobby(h);
 h.events.Hide();h.events.Show({});
 h.events.WindowResize({size:{windowWidth:932,windowHeight:430}});
 assert.equal(h.app.R.W,932);
 h.frames(380);assert.equal(h.app.R.W,932,'the old getter must not roll back a newer resize');
 set(932,430,{screenWidth:430,screenHeight:932,pixelRatio:2});
 h.frames(120);assert.equal(h.app.ui.v.dpr,2);assert.equal(h.app.R.W,932);
});

test('an interrupted share without hide/show rebinds once when the game window returns',t=>{
 const {h,set,turns}=phone(t);lobby(h);
 const canvas=h.app.R.cv;let height=canvas.height,writes=0;
 Object.defineProperty(canvas,'height',{configurable:true,get:()=>height,set:n=>{height=n;writes++;}});
 tapRaw(h,'invite');set(390,844);h.events.WindowResize({windowWidth:390,windowHeight:844});h.frames(90);
 assert.equal(turns(),0,'do not turn the active contact picker');assert.equal(writes,0);
 set(844,390);h.frames(45);assert.equal(writes,1);
 h.frames(200);assert.equal(writes,1);
});

test('phone cold start can recover upright window metrics, and a desktop keeps genuine portrait windows',t=>{
 let raw=info(390,844,{screenWidth:390,screenHeight:844}),turns=0;
 const h=loadGame({windowInfo:()=>raw,wxOverrides:{getDeviceInfo:()=>({platform:'android'}),
   setDeviceOrientation(o){turns++;assert.equal(o.value,'landscape');}}});
 t.after(()=>h.app.destroy());h.frames(100);assert.equal(h.app.R.W,844);assert.equal(h.app.R.H,390);
 assert.equal(turns,1);raw=info(844,390,{screenWidth:390,screenHeight:844});h.frames(80);
 assert.equal(h.app.ui.isPortrait,false);assert.equal(turns,1);
 const d=loadGame({wxOverrides:{getDeviceInfo:()=>({platform:'devtools'})}});
 t.after(()=>d.app.destroy());d.events.Hide();d.events.Show({});d.resize(390,844);d.frames();
 assert.equal(d.app.ui.isPortrait,true);d.resize(844,390);d.frames();assert.equal(d.app.ui.isPortrait,false);
});

for(const court of ['2d','3d'])test(court+' match, pause and raw touch hit targets use one landscape even after hidden memory pressure',t=>{
 const {h,set}=phone(t),a=h.app;a.setCourtMode(court);a.startQuick();h.frames(3);
 const m=a.match,pre=a.ui.v,button=a.ui.controls.find(c=>c.id===(court==='3d'?'move':'right')),touchScale=a.ui.scale;
 const rawTouch={identifier:63,clientX:a.ui.originX+button.x*touchScale,clientY:a.ui.originY+button.y*touchScale};
 h.events.Hide();h.events.MemoryWarning();set(390,844);h.events.Show({});h.frames(320);
 assert.equal(a.screen,'pause');assert.equal(a.match,m);assert.equal(a.ui.scale,touchScale);
 assert.equal(a.R.W,pre.W);assert.equal(a.R.H,pre.H);
 assert.equal(a.R.cv.width,Math.round(pre.W*a.R.dpr));assert.equal(a.R.cv.height,Math.round(pre.H*a.R.dpr));
 set(844,390);h.frames(60);h.click('resume');
 h.events.TouchStart({changedTouches:[rawTouch]});
 if(court==='3d')h.events.TouchMove({changedTouches:[{...rawTouch,clientX:rawTouch.clientX+button.r*touchScale}]});
 assert.ok(a.ctrlFor[0].touchDir>.9);h.events.TouchEnd({changedTouches:[rawTouch]});
 assert.equal(a.ctrlFor[0].touchDir,0);assert.equal(a.match,m);
});

test('left/right landscape rotation updates inset, native menu, HUD and hit testing as one layout',t=>{
 let orientation,cap={left:746,right:834,top:12,bottom:39};
 const {h,set}=phone(t,{getMenuButtonBoundingClientRect:()=>cap,onDeviceOrientationChange:fn=>{orientation=fn;}});
 const a=h.app;
 const before=a.ui.originX;
 set(844,390,{safeArea:{left:0,top:0,right:789,bottom:381}});
 cap={left:691,right:779,top:14,bottom:41};
 orientation({value:'landscapeReverse'});h.frames(28);
 assert.notEqual(a.ui.originX,before);assert.equal(a.ui.originX,55);
 assert.equal(a.ui.v.right,55);assert.equal(a.R.hudRight,a.ui.originX+a.ui.capL*a.ui.scale);
 const point=a.ui.point(a.ui.originX+100*a.ui.scale,a.ui.originY+50*a.ui.scale);
 assert.ok(Math.abs(point.x-100)<1e-6 && Math.abs(point.y-50)<1e-6);
});
