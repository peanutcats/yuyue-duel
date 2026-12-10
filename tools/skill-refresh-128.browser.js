async page => {
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.setViewportSize({width:1100,height:660});
  await page.goto('http://127.0.0.1:8766/');
  await page.waitForFunction(()=>!!globalThis.GameGlobal?.YuyueGame);
  const gallery=async spatial=>{
    await page.evaluate(spatial=>{
      const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;
      a.paused=true;
      const old=document.getElementById('equipment-audit');if(old)old.remove();
      const canvas=document.createElement('canvas');canvas.id='equipment-audit';canvas.width=2200;canvas.height=1320;canvas.style='position:fixed;inset:0;width:1100px;height:660px;z-index:100';document.body.append(canvas);
      const g=canvas.getContext('2d');g.scale(2,2);g.fillStyle='#081523';g.fillRect(0,0,1100,660);g.font='800 25px sans-serif';g.fillStyle='#f2e1bd';g.fillText('果哥 · '+(spatial?'三维装备形态':'八档装备轮廓'),30,42);g.font='13px sans-serif';g.fillStyle='#86a4b6';g.fillText('1.28 / '+(spatial?'真实三维角色模型':'真实比赛骨骼与装备')+' / 拍头中心与碰撞范围保持一致',30,66);
      const coins=[-100,50,200,500,700,1000,1300,1800],skills=[Y.skillSet('guoge'),Y.skillSet('lingfeng')];
      const m=new Y.Match3D({skills,looks:[Y.lookOf('guoge'),Y.lookOf('lingfeng')]});m.phase='rally';m.shuttle.live=false;const p=m.players[0];Object.assign(p,{x:-3,z:0,y:0,onGround:true,energy:100,stamina:100});
      coins.forEach((value,i)=>{
        const x=24+i%4*270,y=86+Math.floor(i/4)*280,gear=Y.marketStyle(value),look=a.ui.marketLook(value);
        g.fillStyle='#10263a';Y.rr(g,x,y,254,264,14);g.fill();g.strokeStyle=gear.color+'77';g.lineWidth=1;g.stroke();
        p.market={coins:value,equipCoins:value,tier:Y.marketTier(value)};
        if(spatial){
          const r={...a.R,mirror:false,modelAngle:0,lookOf:a.R.lookOf.bind(a.R)},v=new Y.CourtView3D(r);v.time=1.4;
          v.project=(xx,yy,zz)=>({x:x+128+(zz*1.1+(xx+3)*.45)*70,y:y+182-yy*70+(xx+3)*10,k:70,d:20+(xx+3)*.8-yy*.5});
          v.player(g,p,m);
        }else{
          g.save();g.translate(x+128,y+184);g.scale(78,-78);Y.drawCharacter(g,p,look,{time:1.4,mood:'play',showcase:false});g.restore();
        }
        g.fillStyle=gear.color;g.font='800 16px sans-serif';g.textAlign='center';g.fillText(gear.name,x+127,y+213);
        g.fillStyle='#a5becd';g.font='12px sans-serif';g.fillText(value+' 金 · '+gear.racket,x+127,y+237);g.textAlign='left';
      });
    },spatial);
    await page.screenshot({path:'output/playwright/refresh-128-market-'+(spatial?'3d':'2d')+'.png'});
  };
  await gallery(false);await gallery(true);
  await page.evaluate(()=>document.getElementById('equipment-audit').remove());
  await page.setViewportSize({width:844,height:390});
  const scene=async (kind,mode)=>{
    await page.evaluate(({kind,mode})=>{
      const a=GameGlobal.YuyueGame,Y=GameGlobal.YY,char=kind==='ice'?'laochen':kind==='lesson'?'zhu':'mage',ids=kind==='ice'?['shuangji','yati']:kind==='lesson'?['tingyixia','jiezou']:['gongwei','jiaban'];
      Y.Profile.choose('char',char);Y.Profile.setKit(char,ids);a.setCourtMode(mode);a.startAI('easy',{opp:'lingfeng'});a.ais=[];a.paused=true;
      const m=a.match,p=m.players[0],o=m.players[1];m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;Object.assign(p,{x:-3,z:mode==='3d'?-.65:0,energy:100,stamina:85});Object.assign(o,{x:3.2,z:mode==='3d'?.4:0,energy:100,stamina:85});
      m.useSkill(p,0);p.skillCd=0;
      if(kind==='ice'){m.useSkill(p,1);const e=m.entOf('pane',0);e.age=.7;o.x=e.x;o.vx=4;m.addEnt('iceSkid',1,o.x,.04,.35,{vx:4,vz:.5,z:o.z||0});m.entOf('replace',0).age=.7;}
      if(kind==='lesson')m.entOf('teacherPlan',0).age=.6;
      if(kind==='paper'){
        m.useSkill(p,1);Object.assign(m.shuttle,{x:-2.45,y:2,z:p.z||0,vx:-18,vy:-1,vz:0,live:true,held:false,lastHitter:1,crossedNet:true,netHit:false,ctl:null,selfToss:-1,shot:'drive'});p.swing={btn:'clear',t:Y.C.SW_SWEET,dur:.4,style:'clear'};
        const random=Math.random;Math.random=()=>.42;try{m.doHit(p,p.swing,.04,m.reachFor(p));}finally{Math.random=random;}
        m.hitstop=0;for(let i=0;i<34;i++)m.step(Y.C.DT);p.swing=null;
      }
      a.R.clearFx();a.R.capture(m);a.render(0);a.ui.draw();
    },{kind,mode});
    await page.screenshot({path:'output/playwright/refresh-128-'+kind+'-'+mode+'.png'});
  };
  for(const mode of ['2d','3d'])for(const kind of ['ice','lesson','paper'])await scene(kind,mode);
  await page.evaluate(()=>{const a=GameGlobal.YuyueGame;a.show('team');a.ui.openSkillInfo('tingyixia');a.ui.info.time=2.6;a.ui.info.paused=true;a.ui.draw();});
  await page.screenshot({path:'output/playwright/refresh-128-coaching-guide.png'});
  const draws=await page.evaluate(()=>{
    const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;let n=0;
    for(const mode of ['2d','3d'])for(const id of Object.keys(Y.SKILLS)){
      a.ui.openSkillInfo(id);a.ui.info.mode=mode;for(const t of [.1,2.3,4.6]){a.ui.info.time=t;a.ui.draw();n++;}
    }
    return n;
  });
  if(errors.length)throw Error(errors.join('\n'));
  return {draws,errors,screenshots:9};
}
