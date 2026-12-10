async page=>{
 const errors=[],results={};page.on('pageerror',e=>errors.push(e.message));const check=(v,m)=>{if(!v)throw Error(m);};
 await page.goto('http://127.0.0.1:8794/tools/character-lab.html');await page.waitForFunction(()=>!!window.CharacterLab);await page.setViewportSize({width:1480,height:1100});
 results.lab=await page.evaluate(()=>{
  const check=(v,m)=>{if(!v)throw Error(m);};CharacterLab.setTime(1);
  for(const id of['side','hand','move','speed'])check(document.querySelector('#'+id),'missing '+id);
  const input=(id,value)=>{const e=document.querySelector('#'+id);e.value=value;e.dispatchEvent(new Event('change'));};
  for(const side of['0','1'])for(const hand of['.28','-.45'])for(const action of['ready','run',...YY.SWING_STYLES]){
   input('side',side);input('hand',hand);input('action',action);
   for(const u of[0,.15,.3,.5,.75,1]){document.querySelector('#timeline').value=u;CharacterLab.draw();}
  }
  input('side','1');input('hand','.28');input('action','ready');CharacterLab.draw();return{roles:CharacterLab.cards.length,views:2,strokes:YY.SWING_STYLES.length};
 });
 await page.screenshot({path:'output/playwright/fluid-opponent-roster.png'});
 await page.evaluate(()=>{
  const sheet=document.createElement('canvas');sheet.id='fluid-sheet';sheet.width=1800;sheet.height=1120;document.body.prepend(sheet);const g=sheet.getContext('2d');
  g.fillStyle='#111e2b';g.fillRect(0,0,1800,1120);
  const rows=[['己方 · 高远','clear',0,.28],['对方 · 高远','clear',1,.28],['对方 · 跳杀','smash',1,.28],['对方 · 反手救球','lift',1,-.45]];
  const moments=[0,.035,.065,.11,.15,.23,.34,.48],c=YY.CHARS[0];
  for(let row=0;row<rows.length;row++){
   const [label,style,side,hand]=rows[row],m=new YY.Match3D();m.looks=[YY.lookOf(c.id),YY.lookOf(c.id)];m.shuttle.live=false;
   const r={W:225,H:280,quality:1,time:1,mirror:false,lookOf:(m,i)=>m.looks[i]},v=new YY.CourtView3D(r);v.time=1;
   v.project=(x,y=0,z=0)=>({x:112+z*80+x*13,y:252-y*88-x*12,k:88,d:20+x});
   for(let col=0;col<moments.length;col++){
    const t=moments[col],p=m.players[side];Object.assign(p,{x:0,z:0,y:style==='smash'?.4:0,vy:0,onGround:style!=='smash',vx:0,vz:0,runPhase:0,motion:{air:.2,speed:0,land:0,split:0}});
    p.swing={t,dur:.48,style,btn:style==='smash'?'smash':'clear',kind:style==='lift'?'under':'over',contact:{x:p.dir*.54,y:p.y+(style==='lift'?.9:2.12),z:p.dir*hand,t:.11}};
    v.racketTrails=[[],[]];g.save();g.translate(col*225,row*280);g.strokeStyle='#344653';g.strokeRect(1,1,223,278);g.fillStyle='#aac5ce';g.font='12px sans-serif';g.fillText(label,12,21);g.fillStyle='#e8c78a';g.fillText((t*1000).toFixed(0)+' ms',12,40);v.player(g,p,m);
    if(t===.11){const q=v.project(p.swing.contact.x,p.swing.contact.y,p.swing.contact.z);g.fillStyle='#fff6bc';g.beginPath();g.arc(q.x,q.y,3.5,0,Math.PI*2);g.fill();}
    g.restore();
   }
  }
 });await page.locator('#fluid-sheet').screenshot({path:'output/playwright/fluid-stroke-sequence.png'});
 for(const mode of['2d','3d']){
  await page.goto('http://127.0.0.1:8794');await page.waitForFunction(()=>!!window.App?.R);await page.setViewportSize({width:1280,height:720});
  await page.evaluate(mode=>{
   YY.Audio.enabled=false;YY.Profile.choose('char','lingfeng');App.setCourtMode(mode);App.startAI('hard',{opp:'dingding'});App.ais.unshift(YY.createAI(App.match,0,'hard','lingfeng'));App.R.banner=null;App.R.setVenue('arena');App.match.opt.target=99;App.match.opt.cap=99;App.paused=false;
   window.motionStats={samples:0,crossed:0};const pose=YY.courtPose3D;
   YY.courtPose3D=function(...args){const F=pose(...args);motionStats.samples++;if(F.stanceAcross){const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);if(dot(F.F1.map((n,i)=>n-F.F2[i]),F.stanceAcross)<.28||dot(F.K1.map((n,i)=>n-F.K2[i]),F.stanceAcross)<.1)motionStats.crossed++;}return F;};
  },mode);
  results[mode]=await page.evaluate(async()=>{const gaps=[];let prev=0,start=performance.now();await new Promise(resolve=>{function frame(t){if(prev)gaps.push(t-prev);prev=t;if(t-start<6000)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});gaps.sort((a,b)=>a-b);return{fps:1000*gaps.length/gaps.reduce((s,n)=>s+n,0),p95Ms:gaps[Math.floor(gaps.length*.95)],hits:App.match.hitCount,quality:App.R.quality,...motionStats};});
  check(results[mode].crossed===0,mode+' crossed a leg during actual play');check(results[mode].hits>0,mode+' did not exercise any hits');
  await page.screenshot({path:'output/playwright/fluid-rally-'+mode+'.png'});
 }
 const browser=page.context().browser(),context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true}),phone=await context.newPage();phone.on('pageerror',e=>errors.push(e.message));
 try{
  await phone.goto('http://127.0.0.1:8795');await phone.waitForFunction(()=>!!window.YuyueGame?.ui);
  results.native=await phone.evaluate(()=>{YY.Audio.enabled=false;const a=YuyueGame;YY.Profile.choose('char','lingfeng');a.setCourtMode('3d');a.quick.opp='dingding';a.startQuick();a.ais.unshift(YY.createAI(a.match,0,'hard','lingfeng'));a.R.banner=null;return{mode:a.match.courtMode,rig:!!YY.courtPose3D(a.match.players[1],a.match,0).stanceAcross};});
  await phone.waitForTimeout(1800);await phone.screenshot({path:'output/playwright/fluid-native.png'});
 }finally{await context.close();}
 check(!errors.length,errors.join('\n'));return{passed:true,results,errors};
}
