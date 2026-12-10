'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {YY:Y,Rooms}=require('../server/rooms');
const {loadGame}=require('./wechat-test-harness');
function match(id,acts,i=0){const skills=[null,null];skills[i]=Y.skillSet(id,acts);const m=new Y.Match({skills});m.phase='rally';m.players.forEach(p=>{p.x=p.side*3;p.energy=100;});return m;}
function incoming(m,i=0,extra={}){const p=m.players[i];Object.assign(m.shuttle,{x:p.x+p.dir*.6,y:2,vx:-p.dir*8,vy:-1,lastHitter:1-i,live:true,held:false,crossedNet:true,netHit:false,selfToss:-1,ctl:null,...extra});m.rePred();}
function cast(m,i,id,aim){const p=m.players[i];p.skillCd=0;assert.ok(m.useSkill(p,p.kit.act.indexOf(id),{aim}));}
const copy=x=>JSON.parse(JSON.stringify(x));

test('yoyo default brings the shuttle home for a player-selected second shot; ignoring it still loses the rally',()=>{
 for(const i of [0,1]){
  const m=match('dingding',['youyou','shensuo'],i),p=m.players[i];incoming(m,i);cast(m,i,'youyou',{x:.6,y:.3});const e=m.entOf('yoyo',i);e.ph=1;e.x=p.x+p.dir*1.4;e.y=2;
  incoming(m,i,{x:e.x,y:e.y});m.skStep(Y.C.DT);assert.equal(m.shuttle.ctl.k,'yoyo');assert.equal(m.shuttle.lastHitter,i);
  const energy=p.energy;assert.ok(m.entOf('yoyo',i));assert.equal(p.energy,energy);
  for(let j=0;j<160&&m.shuttle.ctl;j++)m.step(Y.C.DT);
  assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.selfToss,i);assert.equal(m.shuttle.tossSkill,'youyou');assert.ok(p.side*m.shuttle.x>.2);
  assert.equal(m.mods(p).reach,1,'no hidden handle reach penalty');
  m.events.length=0;for(let j=0;j<180&&m.phase==='rally';j++){if(!p.swing&&m.shuttle.selfToss===i&&m.shuttle.y<2.5)m.handlePress(p,{btn:'clear'});m.step(Y.C.DT);}
  assert.ok(m.events.some(e=>e.type==='hit'&&e.p===i&&!e.device&&e.skill==='youyou'),'manual followup reaches the ball');assert.ok(m.shuttle.lastHitter===i);
 }
 const m=match('dingding',['youyou']);incoming(m);cast(m,0,'youyou');const e=m.entOf('yoyo',0);m.yoyoCatch(m.players[0],e);
 for(let j=0;j<500&&m.phase==='rally';j++)m.step(Y.C.DT);
 assert.deepEqual(m.score,[0,1],'no swing means the recalled ball lands on your side');
});

test('short story games have bounded orders, a distinct knot finish and eight batch sorting decisions',t=>{
 const h=loadGame();t.after(()=>h.app.destroy());const {StoryGame}=h.YY;
 const v=new StoryGame({game:'stringing',tension:24});v.start();for(let i=0;i<4;i++){v.action('thread');v.action('pull',true);v.update(6/4.6);v.action('pull',false);}assert.equal(v.phase,'tie');assert.equal(v.done,false);
 const saved=v.snapshot(),r=new StoryGame(v.step,saved);r.start();assert.equal(r.phase,'tie');r.key('Space',true);r.update(.6);r.key('Space',false);assert.equal(r.done,true);
 const b=new StoryGame({game:'baozi',goal:30});b.start();let time=0;while(!b.done&&time<30){b.x=175;b.update(.02);time+=.02;}assert.ok(b.done&&b.n===9&&b.errors>0,'misses do not restart a 30-catch grind');assert.ok(time<25);
 const s=new StoryGame({game:'sorting',goal:16});s.start();for(let i=0;i<8&&!s.done;i++)s.action(s.feather.type);assert.equal(s.done,true);assert.equal(s.n,8);assert.equal(s.progress,16);
 const bad=new StoryGame({game:'stringing'}, {version:2,game:'stringing',n:4});bad.start();bad.action('pull',true);bad.update(.6);bad.cancel();bad.action('pull',false);assert.equal(bad.done,false,'background cannot finish a held knot');
});

function socket(){return{readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw));},close(){this.readyState=3;}};}
test('titles travel with each PvP seat through start, snapshots, reconnect and rematch, and unknown IDs are dropped',()=>{
 let now=0;const r=new Rooms({clock:()=>now}),a=socket(),b=socket();r.create(a,{char:'dingding',title:'nightmare-10'});const room=[...r.rooms.values()][0];r.join(b,{room:room.code,char:'xiaohong',title:'normal-3'});
 assert.deepEqual(r.roomState(room).players.map(p=>p.title),['nightmare-10','normal-3']);
 for(const p of room.players)r.ready(p,{revision:room.revision,ready:true});room.phase='countdown';r.start(room);
 assert.deepEqual(room.match.titles,['nightmare-10','normal-3']);assert.deepEqual(Y.snapshot(room.match,[]).titles,room.match.titles);assert.deepEqual(r.startMessage(room).titles,room.match.titles);
 r.disconnected(b);const b2=socket();r.resume(b2,{room:room.code,token:room.players[1].token});assert.deepEqual(b2.messages.find(d=>d.t==='start').titles,room.match.titles);
 room.match.phase='over';room.match.winner=0;r.rematch(room);assert.deepEqual(room.players.map(p=>p.title),['nightmare-10','normal-3']);
 r.configure(room.players[1],{revision:room.revision,title:'<script>bad</script>'});assert.equal(room.players[1].title,null);
 for(const p of room.players)r.ready(p,{revision:room.revision,ready:true});r.start(room);assert.deepEqual(room.match.titles,['nightmare-10',null]);
});

test('native player matches carry compact title badges and mirror them with the corresponding seat',t=>{
 const h=loadGame({width:844,height:390});t.after(()=>h.app.destroy());const {YY,app}=h;
 YY.Profile.d.aiChallenges.unlocked['nightmare-10']=1;YY.Profile.d.aiChallenges.equipped='nightmare-10';app.startLocal();assert.equal(app.match.titles[0],'nightmare-10');assert.equal(app.match.titles[1],null);
 app.match.titles[1]='normal-3';app.render(.016);const left=copy(app.R.titleBounds);assert.equal(left.length,2);assert.ok(left.every(b=>b.w<=150&&b.h<=23&&b.y<100));
 app.R.mirror=true;app.render(.016);const right=app.R.titleBounds;assert.equal(left[0].player,right[1].player);assert.ok(right[0].x<right[1].x);
 const view=new YY.GuestView();view.push(YY.snapshot?YY.snapshot(app.match,[],0):Y.snapshot(app.match,[],0),0);view.update(.1);assert.deepEqual(copy(view.titles),copy(app.match.titles));
});
