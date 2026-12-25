'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const YY=require('./shared-game');
const gateCost=YY.SKILLS.xingmen.cost;

function landing(m,ball,env=m.physEnv()){
  return m.courtMode==='3d'?YY.simulate3D(ball,env,false):YY.simulate(ball.x,ball.y,ball.vx,ball.vy,6,false,false,env);
}
function legal(m,path){
  return !path.netHit&&Math.abs(path.landX)<=m.halfOf(path.landX<0?0:1)+YY.C.LINE_TOL&&
    (m.courtMode!=='3d'||Math.abs(path.landZ)<=YY.COURT3D.halfWidth+YY.C.LINE_TOL);
}

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' seat '+seat+' placement previews agree with every committed model and leave the match untouched',()=>{
    const entity={fanshe:'geoNode',fengkou:'wind',yueliang:'moon',xingmen:'gate',xingyin:'siphonVine',
      tianan:'paperCart',jiaoyan:'paperPuppet',fanlun:'paperStage',dangteng:'vineNet',shuangji:'pane',haomao:'mini',
      yueqiu:'appoint',biaozhi:'cone',jibei:'newskill',luchao:'specimen',caiqiu:'circusGlobe',huoquan:'circusHoop'};
    for(const id of YY.positionedSkills){
      const owner=YY.skillOwner(id),skills=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];
      skills[seat]=YY.skillSet(owner.id,[id]);
      const m=YY.createMatch({courtMode:mode,skills}),p=m.players[seat];
      p.energy=100;m.phase='rally';m.shuttle.live=m.shuttle.held=false;
      for(const q of m.players)Object.assign(q,{x:q.side*3.3,z:q.dir*.30});
      if(p.cnt.garden)p.cnt.garden.notes=['C','C','D'];
      const aim=mode==='3d'?{x:.36,y:.58}:{x:.58,y:.36};
      const before=JSON.stringify(YY.skPack(m));
      const view=Object.assign(Object.create(m),{players:m.players.slice(),shuttle:{...m.shuttle}});
      const preview=YY.skillPlacementPreview(view,p,id,aim);
      assert.ok(preview?.good,id);
      assert.equal(JSON.stringify(YY.skPack(m)),before,id+' does not change match state');
      assert.ok(m.useSkill(p,0,{aim}),id);
      const e=m.entOf(entity[id],seat),a=preview.mark,point=id==='huanzuo'?
        [p.cnt.school.seat.to,a.y,p.cnt.school.seat.toZ||0]:id==='tianan'?[e.toX,0,e.toZ]:[e.x,e.y,e.z||0];
      assert.deepEqual([a.x,a.y,a.z],point,id);
    }
  });
  test(mode+' seat '+seat+' moon catches only crossed incoming balls and forecasts its physical tangent',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['yueliang','xingmen']))});
    const p=m.players[seat],s=m.shuttle;m.phase='rally';s.live=s.held=false;
    p.energy=0;assert.equal(YY.skillPlacementPreview(m,p,'yueliang'),null);
    p.energy=50;
    assert.ok(m.useSkill(p,0,{aim:{x:.2,y:.24}}));
    const e=m.entOf('moon',seat),row={x:e.x,y:e.y,z:e.z||0};
    assert.equal(YY.skillPlacementPreview(m,p,'yueliang',{x:-1,y:0}),null,'an existing moon cannot be placed again while waiting');
    Object.assign(s,{...row,vx:-p.dir*24,vy:-6,vz:0,live:true,held:false,lastHitter:1-seat,netHit:false,crossedNet:false});
    assert.ok(!m.skShuttle(row),'waits for a crossed ball');
    s.crossedNet=true;
    if(mode==='3d'){
      s.z=e.z+YY.moonRules.radius+.2;assert.ok(!m.skShuttle({...row,z:s.z}),'separate lane');
    }
    Object.assign(s,row);
    assert.ok(m.skShuttle({...row,x:row.x+.22*p.dir}));assert.equal(s.ctl?.k,'orbit');
    assert.equal(p.energy,50-YY.SKILLS.yueliang.cost+YY.moonRules.refund);
    const c=s.ctl; c.t=1.8;
    c.a=-Math.PI/2;c.w=p.dir*4.5;
    for(let i=0;i<80;i++){
      c.a+=.05*Math.sign(c.w);
      Object.assign(s,YY.moonOrbitPoint(c));
      if(YY.moonForecast(m,p,false).good)break;
    }
    const forecast=YY.moonForecast(m,p);
    assert.ok(forecast.good,forecast.label);
    const packet=JSON.parse(JSON.stringify(YY.skPack(m))),remote={players:[{},{}],shuttle:{...s},courtMode:mode,halfOf:i=>m.halfOf(i)};
    YY.skUnpack(remote,packet,packet,1);
    assert.deepEqual(YY.moonForecast(remote,p).velocity,forecast.velocity);
    const position={x:s.x,y:s.y,z:s.z};
    const expected=[-Math.sin(c.a)*c.r*c.w,Math.cos(c.a)*c.r*c.w,Math.cos(c.a)*c.tilt*c.w];
    const aim={x:-.8,y:1};
    assert.equal(YY.skillPlacementPreview(m,p,'yueliang',aim),null);
    p.skillCd=0;assert.ok(m.useSkill(p,0,{aim}));
    assert.equal(s.lastHitter,seat);assert.ok(!s.ctl&&!m.pred.netHit);
    assert.deepEqual({x:s.x,y:s.y,z:s.z},position);
    const speed=Math.hypot(s.vx,s.vy,s.vz),tangent=Math.hypot(...expected);
    assert.ok([s.vx,s.vy,s.vz].every((v,i)=>Math.abs(v/speed-expected[i]/tangent)<1e-9));
    assert.ok(Math.abs(m.pred.landX-forecast.mark.x)<.02);
    if(mode==='3d')assert.ok(Math.abs(m.pred.landZ-forecast.mark.z)<.02);
  });
  test(mode+' seat '+seat+' a tap places the moon on a late low ball even while moving',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['yueliang','xingmen']))});
    const p=m.players[seat],s=m.shuttle,z=mode==='3d'?p.dir*1.55:0;
    m.phase='rally';p.energy=50;p.x=p.side*3.2;p.z=0;
    m.inputs[seat].move=.25;m.inputs[seat].strafe=-p.dir*.58;
    Object.assign(s,{x:p.side*1.45,y:.52,z,vx:p.side*3.6,vy:-5,vz:0,live:true,held:false,lastHitter:1-seat,netHit:false,crossedNet:true});
    m.rePred();
    const preview=YY.skillPlacementPreview(m,p,'yueliang').mark;
    assert.ok(preview.y<=.9);
    assert.equal(preview.z,z);
    assert.ok(m.useSkill(p,0));
    const e=m.entOf('moon',seat);
    assert.deepEqual([e.x,e.y,e.z],[preview.x,preview.y,preview.z]);
    for(let i=0;i<14&&m.phase==='rally'&&!s.ctl;i++)m.step(YY.C.DT);
    assert.equal(s.ctl?.k,'orbit');
    assert.ok(s.y>YY.C.SHUTTLE_R);
  });
  test(mode+' seat '+seat+' the capture sweep keeps the valid part after a rising ball clears the net',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing'))});
    const p=m.players[seat],s=m.shuttle,z=mode==='3d'?.5:0;
    m.phase='rally';m.addEnt('moon',seat,p.side*.65,1.3,8,{z});
    const before={x:p.side*.01,y:2.07,z};
    Object.assign(s,{x:p.side*.115,y:2.21,z,vx:p.side*12.6,vy:16.8,vz:0,live:true,held:false,lastHitter:1-seat,netHit:false,crossedNet:false});
    assert.ok(!m.skShuttle(before));
    s.crossedNet=true;
    assert.ok(m.skShuttle(before));
    assert.ok(s.x*p.side>=YY.C.SHUTTLE_R-1e-9);
  });
  test(mode+' seat '+seat+' low moon waits for a legal tangent at timeout and lifts deep',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['yueliang','zhongli']))});
    const p=m.players[seat],s=m.shuttle,z=mode==='3d'?2.45:0;
    m.phase='rally';m.sk.netUp=1;
    const e=m.addEnt('moon',seat,.76*p.side,.91,YY.moonRules.life,{z});
    Object.assign(s,{x:e.x,y:e.y,z,vx:-p.dir*8,vy:-1,vz:0,live:true,held:false,lastHitter:1-seat,netHit:false,crossedNet:true});
    assert.ok(m.skShuttle({...s,x:s.x+p.dir*.09}));
    const c=s.ctl; c.t=.001;c.a=Math.PI/2;c.w=p.dir*4.5;
    const initial=c.a; m.skControl(YY.C.DT);
    assert.ok(s.ctl?.escape,'keeps rotating through an unsafe tangent');
    for(let i=0;i<150&&s.ctl;i++)m.skControl(YY.C.DT);
    assert.ok(!s.ctl&&!m.pred.netHit);
    assert.ok(c.a!==initial);
    assert.ok(m.pred.landX*p.dir>4.5&&m.pred.landX*p.dir<=m.halfOf(1-seat));
    if(mode==='3d')assert.ok(Math.abs(m.pred.landZ)<YY.COURT3D.halfWidth);
    assert.deepEqual({x:s.x,y:s.y,z:s.z},YY.moonOrbitPoint(c));
    const expected=[-Math.sin(c.a)*c.r*c.w,Math.cos(c.a)*c.r*c.w,Math.cos(c.a)*c.tilt*c.w],tangent=Math.hypot(...expected);
    assert.ok([s.vx,s.vy,s.vz].every((v,i)=>Math.abs(v/s.speed-expected[i]/tangent)<1e-9));
    assert.equal(s.selfToss,-1);
  });
  test(mode+' seat '+seat+' previews and enforces the four-metre boundary',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['xingmen','yueliang']))});
    const p=m.players[seat];p.energy=gateCost;
    const aim=depth=>mode==='2d'?{x:-depth/(YY.C.HALF-.3),y:0}:{x:0,y:-depth/(YY.C.HALF-.3)};
    assert.ok(m.useSkill(p,0,{aim:aim(1.3)}));p.skillCd=0;
    for(const [depth,allowed] of [[5.29,false],[5.3,true]]){
      const raw=aim(depth),preview=YY.skillPreview(m,p,'xingmen',YY.skillVector('xingmen',raw));
      assert.equal(Math.abs(preview.mark.x),depth);
      assert.equal(preview.good,allowed);
      assert.equal(m.useSkill(p,0,{aim:raw}),allowed);
    }
    assert.equal(m.entsOf('gate').length,2);assert.equal(p.energy,0);
  });
  test(mode+' seat '+seat+' rejects overlapping gates and keeps the free charge and original expiry',()=>{
    const kits=[0,1].map(()=>YY.skillSet('xingxing',['xingmen','yueliang']));
    const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat],other=m.players[1-seat];
    p.energy=gateCost;other.energy=gateCost;
    const aim={x:.01,y:-.8};
    const preview=(owner,raw)=>YY.skillPreview(m,owner,'xingmen',YY.skillVector('xingmen',raw));
    const nearNet=preview(p,mode==='3d'?{x:1,y:0}:{x:0,y:-1}).mark;
    assert.equal(Math.abs(nearNet.x),1.2);
    if(mode==='2d')assert.equal(nearNet.y,1.3);
    const proposed=preview(p,aim);assert.ok(proposed.good);
    assert.ok(Math.abs(proposed.mark.x)>=1.2&&proposed.mark.y>=1.3);
    assert.ok(m.useSkill(p,0,{aim}));const first=m.entOf('gate',seat);
    assert.deepEqual([first.x,first.y,first.z],[proposed.mark.x,proposed.mark.y,proposed.mark.z]);
    first.t=7;p.skillCd=0;
    assert.equal(preview(p,aim).good,false);
    assert.equal(m.useSkill(p,0,{aim}),false);
    const mirror=mode==='2d'?{x:-aim.x,y:aim.y}:{x:aim.x,y:-aim.y};
    assert.equal(m.useSkill(other,0,{aim:mirror}),false);
    assert.equal(first.t,7);assert.equal(p.energy,0);assert.equal(other.energy,gateCost);assert.equal(m.entsOf('gate').length,1);
    assert.ok(YY.skillRecastReady(m,p,'xingmen'));
    const next=preview(p,0);assert.ok(next.good);assert.ok(m.useSkill(p,0));
    const second=m.entsOf('gate')[1];assert.ok(first.x*second.x<0);assert.equal(first.t,12);
  });
  test(mode+' seat '+seat+' exit lets its half swing once, even after its own shot',()=>{
    for(const single of [true,false])for(const ownShot of [true,false]){
      const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['xingmen','yueliang']))});
      const p=m.players[seat],s=m.shuttle;m.phase='rally';p.energy=gateCost;p.x=p.side*3.5;p.z=0;
      const aim=along=>mode==='3d'?{x:0,y:along}:{x:along,y:0};
      assert.ok(m.useSkill(p,0,{aim:aim(-.47)}));const exit=m.entOf('gate',seat);
      if(!single){p.skillCd=0;assert.ok(m.useSkill(p,0,{aim:aim(.57)}));}
      const entry=single?exit:m.entsOf('gate')[1],last=ownShot?seat:1-seat;
      Object.assign(s,{x:entry.x,y:entry.y,z:entry.z,vx:-p.dir*3,vy:1.1,vz:0,lastHitter:last,live:true,held:false,netHit:false,crossedNet:false});
      assert.ok(m.skShuttle({...s}));m.skControl(YY.starGate.transitTime+.001);
      assert.equal(s.lastHitter,last);assert.equal(s.selfToss,ownShot?seat:-1);assert.equal(m.hitCount,0);
      assert.equal(m.contactAllowed(m.players[1-seat],s),false);
      p.x=s.x-p.dir*(YY.C.ARM+.16);p.z=s.z;
      m.handlePress(p,{btn:'clear'});
      for(let i=0;i<48&&m.hitCount===0;i++)m.step(YY.C.DT);
      assert.equal(m.hitCount,1,'ordinary stroke reaches the emerging shuttle');
      assert.equal(s.lastHitter,seat);assert.equal(s.selfToss,-1);assert.equal(s.tossSkill,null);
      p.swing={btn:'clear',t:YY.C.SW_SWEET,dur:.4};
      assert.ok(!m.checkContact(p,YY.C.DT,null));assert.equal(m.hitCount,1);
    }
  });
  test(mode+' seat '+seat+' can leave the emerging shot for the other half to return',()=>{
    const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing',['xingmen','zhongli']))});
    const p=m.players[seat],s=m.shuttle;m.phase='rally';p.energy=gateCost;
    const aim=mode==='2d'?{x:-.1,y:.4}:{x:0,y:-.2};
    assert.ok(m.useSkill(p,0,{aim}));const e=m.entOf('gate',seat);
    Object.assign(s,{x:e.x,y:e.y,z:e.z,vx:p.dir*11,vy:4,vz:0,lastHitter:seat,live:true,held:false,netHit:false,crossedNet:false});
    assert.ok(m.skShuttle({...s}));m.skControl(YY.starGate.transitTime+.001);assert.equal(s.selfToss,seat);
    for(let i=0;i<100&&s.x*p.dir<.25;i++)m.step(YY.C.DT);
    assert.ok(s.crossedNet&&!s.netHit);assert.equal(s.selfToss,-1);assert.equal(s.tossSkill,null);
    assert.ok(m.contactAllowed(m.players[1-seat],s));assert.equal(m.hitCount,0);
  });
  test(mode+' seat '+seat+' gates keep legal egress and adjust unsafe egress while refreshing both timers',()=>{
    for(const [a,b] of [[-.94,-.22],[.22,.94],[-.5,.7]]){
      const kits=[0,1].map(()=>YY.skillSet('xingxing',['xingmen','yueliang']));
      const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];m.phase='rally';p.energy=100;
      const aim=along=>mode==='3d'?{x:.18,y:along}:{x:along,y:.18};
      assert.ok(m.useSkill(p,0,{aim:aim(a)}));const first=m.entOf('gate',seat);assert.ok(first.x*p.dir*a>0);
      function enter(g){
        const s=m.shuttle;
        Object.assign(s,{x:g.x,y:g.y,z:g.z,live:true,held:false,ctl:null,netHit:false,lastHitter:1-seat,vx:p.dir*7,vy:1.3,vz:mode==='3d'?.42:0});
        assert.ok(m.skShuttle({...s,x:s.x-p.dir*.21}));assert.equal(s.ctl.k,'warp');
        const c=s.ctl,nominal={x:c.x,y:c.y,z:c.z,vx:c.vx*.88,vy:c.vy*.88,vz:c.vz*.88};
        m.skControl(.399);assert.ok(s.ctl);m.skControl(.002);assert.equal(s.ctl,null);
        const v=[s.vx,s.vy,s.vz],raw=[nominal.vx,nominal.vy,nominal.vz];
        if(legal(m,landing(m,nominal)))assert.deepEqual(v,raw);
        else assert.notDeepEqual(v,raw);
        assert.ok(legal(m,m.pred),'the exit leaves a playable trajectory');
        assert.equal(s.speed,Math.hypot(s.vx,s.vy,s.vz));return s;
      }
      const s=enter(first);assert.equal(s.x,first.x);assert.ok(!m.skShuttle({...s}),'no loop at the exit');
      s.x+=p.dir*2;m.skShuttle({...s});m.skStep(5);
      p.skillCd=0;assert.ok(m.useSkill(p,0,{aim:aim(b)}));assert.equal(p.energy,100-gateCost);
      const second=m.entsOf('gate',seat)[1];assert.ok(second.x*p.dir*b>0);
      assert.equal(first.t,12);assert.equal(second.t,12);
      if(mode!=='3d'){
        s.x=second.x;s.y=second.y;
        assert.equal(m.skShuttle({...s}),false,'the same outgoing shot cannot enter a newly placed gate');
        m.afterHit(m.players[1-seat],{type:'drive',vx:s.vx,vy:s.vy},.9,{});
      }
      enter(second);assert.equal(s.x,first.x);assert.equal(s.z,first.z);
      assert.equal(m.hitCount,mode==='3d'?0:1);p.skillCd=0;assert.ok(!m.useSkill(p,0));
      m.skStep(12);assert.equal(m.entsOf('gate').length,0);
    }
  });
  test(mode+' seat '+seat+' moving a fast ball to the far gate corrects baseline and sideline overshoot',()=>{
    const kits=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];
    kits[seat]=YY.skillSet('xingxing',['xingmen']);
    const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];
    p.energy=100;m.phase='rally';
    const spatial=mode==='3d';
    function place(depth){p.skillCd=0;assert.ok(m.useSkill(p,0,{aim:spatial?{x:.64,y:depth}:{x:depth,y:.5}}));}
    place(-.5);place(.92);
    const [entry,exit]=m.entsOf('gate',seat),s=m.shuttle;
    if(spatial)exit.z=2.03;
    for(const hitter of [seat,1-seat]){
      entry.blocked=false;exit.blocked=false;
      Object.assign(s,{x:entry.x,y:entry.y,z:entry.z,vx:p.dir*14,vy:4.5,vz:spatial?4:0,
        live:true,held:false,netHit:false,ctl:null,crossedNet:true,lastHitter:hitter,isServe:false});
      assert.ok(m.skShuttle({...s}));
      const c=s.ctl,raw=landing(m,{x:c.x,y:c.y,z:c.z,vx:c.vx*.88,vy:c.vy*.88,vz:c.vz*.88});
      assert.ok(!legal(m,raw),'the old egress would land out');
      m.skControl(YY.starGate.transitTime+.001);
      assert.equal(s.lastHitter,hitter);
      assert.equal(s.x,exit.x);assert.equal(s.z,exit.z);
      assert.ok(legal(m,m.pred));
    }
  });
  test(mode+' seat '+seat+' gravity lifts serves after crossing, shortens the pulse near lines and leaves outs alone',()=>{
    const kits=[YY.skillSet('lingfeng'),YY.skillSet('lingfeng')];
    kits[seat]=YY.skillSet('xingxing',['zhongli']);
    const m=YY.createMatch({courtMode:mode,skills:kits}),p=m.players[seat],s=m.shuttle;
    const spatial=mode==='3d',far=m.halfOf(1-seat);
    m.phase='rally';
    const profile=spatial?{x:4.1,y:2.4,z:2.2,vx:2,vy:-.6,vz:.40}:{x:5.9,y:2.3,z:0,vx:.85,vy:-1,vz:0};
    function start(extra={}){
      p.energy=100;p.buff.gravOn=0;p.buff.gravRest=0;p.skillCd=0;
      Object.assign(s,{...profile,x:p.dir*profile.x,vx:p.dir*profile.vx,live:true,held:false,
        netHit:false,ctl:null,crossedNet:true,lastHitter:seat,isServe:false,grav:{o:seat},gravTried:false,gravPulse:0,...extra});
      m.rePred();
      const before=m.pred;
      assert.ok(m.useSkill(p,0));
      return before;
    }
    const before=start();
    assert.ok(legal(m,before));
    assert.ok(!legal(m,landing(m,s,{...m.physEnv(),gravityPulse:YY.starGravity.pulse})));
    assert.ok(s.gravPulse>0&&s.gravPulse<YY.starGravity.pulse,'there is still room for a small lift');
    assert.ok(legal(m,m.pred));
    let a=start({x:p.dir*(far-.4),vx:p.dir*4});
    assert.ok(!legal(m,a));assert.equal(s.gravPulse,0);assert.equal(m.pred.landX,a.landX);
    a=start({x:p.dir,y:3,z:0,vx:p.dir*2.5,vy:-2,vz:0,isServe:true});
    assert.ok(s.gravPulse>0);assert.ok(m.pred.t>a.t);
  });
}

for(const courtMode of ['2d','3d'])for(const server of [0,1])for(const btn of ['clear','drop','smash']){
  test(courtMode+' seat '+server+' '+btn+' serve travels through paired gates and settles once',()=>{
    const options={courtMode,firstServer:server,skills:[0,1].map(()=>YY.skillSet('xingxing',['xingmen','zhongli'])),random:()=>.5};
    const reference=YY.createMatch(options),m=YY.createMatch(options);
    const launch=game=>game.startServe(game.players[server],btn,null,.65);
    launch(reference);
    for(let i=0;i<90&&!reference.shuttle.live;i++)reference.step(YY.C.DT);
    const path=reference.pred.pts,dir=m.players[server].dir;
    const entry=path.find(q=>q.x*dir>=1.2&&q.y>=1.3&&q.y<=3.65);
    assert.ok(entry);
    const exit=m.addEnt('gate',1-server,-dir*(YY.C.HALF-.4),2,12,{z:0,pair:1});
    m.addEnt('gate',1-server,entry.x,entry.y,12,{z:entry.z||0,pair:0});
    launch(m);
    const s=m.shuttle;
    for(let i=0;i<600&&!s.ctl&&m.phase!=='point';i++)m.step(YY.C.DT);
    assert.ok(s.live&&s.isServe);assert.equal(s.ctl?.k,'warp');assert.equal(s.ctl.x,exit.x);
    assert.equal(m.hitCount,1);assert.deepEqual(m.score,[0,0]);
    for(let i=0;i<100&&s.ctl;i++)m.step(YY.C.DT);
    assert.equal(s.ctl,null);assert.equal(s.x,exit.x);assert.equal(s.z,exit.z);
    assert.equal(s.lastHitter,server);assert.equal(s.selfToss,server);
    for(let i=0;i<1000&&m.phase==='rally';i++)m.step(YY.C.DT);
    assert.equal(m.phase,'point');assert.equal(m.score[0]+m.score[1],1);
  });
}

for(const mode of ['2d','3d'])test(mode+' moon and gate use their reduced swept capture radii',()=>{
  for(const [kind,radius,charged] of [['gate',.62,false],['moon',1.12,false],['moon',1.40,true]]){
    for(const offset of [radius+.015,radius-.015]){
      const m=YY.createMatch({courtMode:mode,skills:[YY.skillSet('xingxing'),YY.skillSet('lingfeng')]}),s=m.shuttle;
      m.phase='rally';m.addEnt(kind,0,-3,2,8,{charged,z:0});
      Object.assign(s,{live:true,held:false,netHit:false,crossedNet:true,lastHitter:1,isServe:false,x:-3.6,
        y:mode==='2d'?2+offset:2,z:mode==='3d'?offset:0,vx:-8,vy:0,vz:0});
      assert.equal(!!m.skShuttle({...s,x:-2.4}),offset<radius,kind+' '+offset);
    }
  }
});
for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' seat '+seat+' live gates expand the moon sweep to the displayed boundary',()=>{
    for(const setup of ['none','gate-first','moon-first','opposite-owner','expired','two-and-gravity']){
      const range=['none','expired'].includes(setup)?1.12:1.40;
      for(const offset of [range-.001,range+.001]){
        const m=YY.createMatch({courtMode:mode,skills:[0,1].map(()=>YY.skillSet('xingxing'))});
        const p=m.players[seat],s=m.shuttle;m.phase='rally';
        const addGate=owner=>m.addEnt('gate',owner,5,.9,8,{z:0});
        if(setup==='gate-first')addGate(seat);
        const moon=m.addEnt('moon',seat,p.side*3,2,8,{z:0});
        if(setup==='moon-first')addGate(seat);
        if(setup==='opposite-owner')addGate(1-seat);
        if(setup==='expired')addGate(seat).t=0;
        if(setup==='two-and-gravity'){addGate(seat);addGate(1-seat);p.buff.gravOn=4;}
        const packet=JSON.parse(JSON.stringify(YY.skPack(m)));
        const guest={players:[{},{}],shuttle:{},courtMode:mode};
        YY.skUnpack(guest,packet,packet,1);
        assert.equal(YY.moonCaptureRadius(guest,guest.players[seat],guest.ents.find(e=>e.k==='moon')),range);
        Object.assign(s,{lastHitter:1-seat,live:true,crossedNet:true,held:false,netHit:false,isServe:false,
          x:moon.x+p.side*.6,y:2+(mode==='2d'?offset:0),z:mode==='3d'?offset:0,vx:p.side*18,vy:0,vz:0});
        m.skShuttle({...s,x:moon.x-p.side*.6});
        assert.equal(s.ctl?.k==='orbit',offset<range,setup+' '+offset);
      }
    }
  });
}
test('the moon gains angular speed with each completed turn in either direction and caps it',()=>{
  for(const sign of [-1,1]){
    const m=YY.createMatch({skills:[YY.skillSet('xingxing'),YY.skillSet('lingfeng')]}),s=m.shuttle;
    const c={k:'orbit',o:0,cx:-3,cy:2,r:.57,a:0,w:sign*5.4,spun:0,t:8};
    m.phase='rally';s.live=true;s.ctl=c;m.addEnt('moon',0,-3,2,8,{used:1});
    const speeds=[];
    for(let i=0;i<600;i++){
      m.skControl(YY.C.DT);
      if(c.spun>=speeds.length*Math.PI*2)speeds.push(Math.abs(c.w));
      assert.equal(Math.sign(c.w),sign);
      assert.ok(Math.abs(c.w)<=YY.moonRules.maxSpeed);
    }
    assert.ok(speeds.length>=5);assert.ok(speeds[2]>speeds[1]&&speeds[1]>speeds[0]);
    assert.equal(speeds[4],YY.moonRules.maxSpeed);
  }
});
