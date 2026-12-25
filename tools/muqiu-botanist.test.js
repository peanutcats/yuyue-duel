'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Y=require('./shared-game');
const {loadGame}=require('./wechat-test-harness');
const keys={C:'clear',D:'drop',F:'smash'};
function arena(mode,seat,act=['luchao','qianhua']){
  const kits=[Y.skillSet('lingfeng'),Y.skillSet('lingfeng')];kits[seat]=Y.skillSet('muqiu',act);
  const m=Y.createMatch({courtMode:mode,skills:kits}),p=m.players[seat];
  p.energy=100;return {m,p,o:m.players[1-seat],g:p.cnt.garden};
}
function incoming(m,p){
  Object.assign(m.shuttle,{live:true,held:false,x:p.x+p.dir*.4,y:p.y+1.6,z:p.z||0,vx:-p.dir*7,vy:-1,vz:0,speed:7,
    isServe:false,crossedNet:true,netHit:false,selfToss:-1,lastHitter:1-p.idx,ctl:null,shot:'drive'});
}
function stroke(m,p,note,air=false){
  Object.assign(p,{onGround:!air,y:air?.7:0,vy:air?4:0});
  incoming(m,p);p.swing={btn:keys[note],t:Y.C.SW_SWEET,dur:.4};
  m.doHit(p,p.swing,0,Y.C.REACH);p.swing=null;
}
function tick(m,seconds){for(let i=0;i<Math.ceil(seconds/Y.C.DT);i++)m.step(Y.C.DT);}
function enterVineAir(m,p) {
  Object.assign(p,{onGround:false,y:.66,vy:4});
  incoming(m,p);m.shuttle.lastHitter=p.idx;
  tick(m,.04);
}
function cast(m,p,slot=0){p.skillCd=0;return m.useSkill(p,slot);}
test('all 27 ordered notebooks invoke ten distinct plant icons',()=>{
  require('../js/skill-icons');const plants=new Set(),icons=new Set();
  for(const a of 'CDF')for(const b of 'CDF')for(const c of 'CDF'){
    const notes=[a,b,c],r=Y.botanyRecipe(notes),key=notes.join('');
    assert.equal(key,notes.join(''));assert.equal(r,Y.BOTANY_RECIPES[[a,b,c].sort().join('')]);
    plants.add(r.species);icons.add(Y.SkillIcons.svg(r.species,'#88aa88'));
  }
  assert.equal(plants.size,10);assert.equal(icons.size,10);assert.ok(!icons.has(''));
});
for(const mode of ['2d','3d'])for(const seat of [0,1]){
  const tag=mode+' seat '+seat;
  test(tag+' real strokes fill a rolling notebook and locked snapshots stay immutable',()=>{
    const {m,p,g}=arena(mode,seat);
    assert.ok(!cast(m,p));assert.equal(p.energy,100);m.phase='rally';
    const base=m.mods(p);stroke(m,p,'C');stroke(m,p,'D');
    assert.ok(Math.abs(m.mods(p).shot/base.shot-1.06)<1e-6);assert.ok(m.mods(p).move>base.move);
    const snap=Y.skPack(m);p.energy=0;stroke(m,p,'F');assert.ok(p.energy>=2);
    assert.deepEqual(snap.p[seat][12].garden.notes,['C','D']);
    stroke(m,p,'D');assert.deepEqual(g.notes,['D','F','D']);
    for(const extra of [{serve:true},{device:true},{ownSide:true}]){
      incoming(m,p);p.swing={btn:'clear',t:.1};m.afterHit(p,{type:'clear',vx:p.dir*7,vy:6},.8,extra);
      assert.deepEqual(g.notes,['D','F','D']);
    }
    m.resetPoint(false);assert.deepEqual(p.cnt.garden.notes,['D','F','D']);
  });
  test(tag+' plants grow only in rallies and each mature recipe changes play',()=>{
    for(const [code,r] of Object.entries(Y.BOTANY_RECIPES)){
      const {m,p,o,g}=arena(mode,seat);g.notes=[...code];assert.ok(cast(m,p),code);
      const e=m.entOf('specimen',seat);assert.equal(e.recipe,r.species,code);assert.equal(e.stage,0);
      m.skStep(.85);assert.equal(e.age,0);
      m.phase='rally';m.skStep(.8);assert.equal(e.stage,1);m.skStep(1.81);assert.equal(e.stage,2);
      Object.assign(p,{x:e.x,z:e.z});if(r.away)Object.assign(o,{x:e.x,z:e.z});
      p.energy=0;
      switch(r.species){
        case 'carpet':m.skStep(.01);assert.ok(o.buff.carpetSlow>0);assert.ok(m.mods(o).move<=.5);break;
        case 'glider':p.onGround=false;p.y=.7;p.vy=-3;assert.ok(cast(m,p));m.updatePlayer(p,Y.C.DT);assert.ok(p.vy>=-.7);assert.ok(cast(m,p));assert.equal(p.buff.canopy,0);break;
        case 'cannon':{
          assert.ok(cast(m,p));const pod=m.entOf('gardenPod',seat);
          Object.assign(o,{x:pod.x+pod.vx*.02,z:pod.z});m.skStep(.02);assert.ok(o.stamina<=91);assert.equal(e.n,2);
          assert.ok(cast(m,p));assert.ok(cast(m,p));assert.ok(!m.entOf('specimen',seat));break;
        }
        case 'gate':assert.ok(cast(m,p));assert.equal(p.x,e.toX);if(mode==='3d')assert.equal(p.z,e.toZ);assert.ok(cast(m,p));assert.equal(p.x,e.x);break;
        case 'bellows':{
          incoming(m,p);Object.assign(m.shuttle,{x:e.x,y:.6,z:e.z,vy:-3});p.energy=60;assert.ok(cast(m,p,1));
          const jaw=m.entOf('mouthFlower',seat);assert.ok(cast(m,p));assert.ok(m.shuttle.vy>0);assert.ok(jaw.flying&&jaw.vy>0);assert.equal(m.hitCount,0);break;
        }
        case 'belt':{
          const x=o.x;m.skStep(.1);assert.ok((o.x-x)*e.dir>0);assert.ok(cast(m,p));m.skStep(.1);assert.ok((o.x-x)*e.dir>0,'reversal briefly overpowers the ordinary belt');break;
        }
        case 'pitcher':{
          incoming(m,p);Object.assign(m.shuttle,{x:e.x,y:.6,z:e.z});const hitter=m.shuttle.lastHitter;
          assert.ok(m.skShuttle({...m.shuttle}));assert.equal(m.shuttle.ctl.k,'botanyCup');assert.equal(m.pred,null);
          assert.ok(cast(m,p));assert.ok(!m.shuttle.ctl);assert.ok(m.shuttle.vy>0);assert.equal(m.shuttle.lastHitter,hitter);
          m.shuttle.vy=-2;assert.ok(!m.skShuttle({...m.shuttle}));m.hitCount++;e.cd=0;assert.ok(m.skShuttle({...m.shuttle}));
          m.skControl(.66);assert.ok(!m.shuttle.ctl);assert.ok(!m.ents.includes(e));break;
        }
        case 'burr':{
          o.vx=2;m.skStep(.01);const trap=m.entOf('gardenBurr',seat);assert.ok(trap);
          o.x=trap.x;m.skStep(.29);assert.ok(!o.buff.burrSlow);m.skStep(.07);assert.ok(o.buff.burrSlow>0);break;
        }
        case 'roller':assert.ok(cast(m,p));assert.ok(m.mods(p).move>1.5&&m.mods(p).noSwing);assert.ok(cast(m,p));assert.ok(!p.buff.rollForm);break;
        case 'graft':{
          const seed=m.addEnt('specimen',seat,p.x,0,18,{recipe:'belt',stage:0,z:e.z});assert.ok(cast(m,p));
          const graft=m.entsOf('specimen',seat).find(q=>q.grafted);assert.equal(graft.recipe,'glider');assert.equal(seed.stage,2);
          p.x=graft.x;p.z=graft.z;p.onGround=false;assert.ok(cast(m,p));assert.ok(p.buff.canopy);break;
        }
      }
    }
  });
  test(tag+' vines stay ordered through point breaks and activate once per airborne entry without a swing',()=>{
    const {m,p,o,g}=arena(mode,seat,['xingyin','qianhua']);g.notes=['C','D','F'];
    assert.ok(cast(m,p));const snap=Y.skPack(m);assert.ok(cast(m,p));assert.ok(cast(m,p));assert.equal(p.energy,78);
    assert.equal(snap.p[seat][12].garden.vines.placed,1);assert.ok(!cast(m,p));
    m.phase='rally';stroke(m,p,'F');assert.deepEqual(g.notes,['C','D','F']);
    incoming(m,o);tick(m,.06);assert.equal(g.vines.spent,0);
    enterVineAir(m,o);assert.equal(g.vines.spent,1);assert.ok(o.vy<4&&m.mods(o).jump<1);
    tick(m,.17);assert.equal(g.vines.spent,1,'an overlap cannot consume a second vine in the same jump');
    m.resetPoint(false);m.phase='rally';assert.equal(p.cnt.garden.vines.spent,1);
    enterVineAir(m,o);assert.ok(o.buff.vineWrist>0&&m.mods(o).shot<1);
    const last=m.entOf('siphonVine',seat);o.x=last.x;o.z=last.z;
    Object.assign(o,{onGround:true,y:0,vy:0});tick(m,.025);
    const stamina=o.stamina;enterVineAir(m,o);assert.ok(stamina-o.stamina>=18);assert.equal(g.vines,undefined);
    stroke(m,p,'F');assert.deepEqual(g.notes,['D','F','F']);assert.equal(m.entsOf('siphonVine',seat).length,0);
  });
  test(tag+' an older out-of-range vine cannot mask a later in-range vine',()=>{
    const {m,p,o}=arena(mode,seat,['xingyin','qianhua']);p.cnt.garden.notes=[...'CDF'];
    const aim=direction=>mode==='3d'?{x:0,y:direction}:{x:direction,y:0};
    assert.ok(m.useSkill(p,0,{aim:aim(-1)}));
    p.skillCd=0;assert.ok(m.useSkill(p,0,{aim:aim(1)}));
    const [first,second]=m.entsOf('siphonVine',seat);
    Object.assign(o,{x:second.x,z:second.z});m.phase='rally';
    enterVineAir(m,o);
    assert.ok(m.ents.includes(first));assert.ok(!m.ents.includes(second));
    assert.ok(o.buff.vineWrist>0);assert.ok(!o.buff.vineWeight);
    const event=m.events.find(e=>e.type==='skillProc'&&e.id==='xingyin');
    assert.equal(event.target,o.idx);assert.equal(event.vineNote,'D');
  });
  test(tag+' alternating button presses keep a single growing flower in play',()=>{
    const {m,p}=arena(mode,seat,['qianhua','luchao']);assert.ok(cast(m,p));
    const jaw=m.entOf('mouthFlower',seat);m.phase='rally';m.shuttle.live=false;
    let requested=-1,midair=0;
    for(let frame=0;frame<2400&&!jaw.rooted;frame++){
      m.step(Y.C.DT);if(jaw.stage===0||requested===jaw.hits||jaw.hits>=6)continue;
      const receiver=m.players[jaw.hits%2===0?seat:1-seat];
      if(jaw.hits&&(jaw.x*receiver.side<.7||jaw.flying&&jaw.vy>=0))continue;
      // Stand where the descending flower will meet the racket. Only the input
      // queue can launch it; never reposition the flower or edit its velocity.
      receiver.x=receiver.side*Y.clamp(receiver.side*(jaw.x+jaw.vx*.10),Y.C.X_NEAR,Y.C.X_FAR);receiver.z=jaw.z;
      if(m.jawInReach(receiver)&&!receiver.swing&&receiver.cooldown<=0){
        m.inputs[receiver.idx].presses.push({btn:'clear'});requested=jaw.hits;if(jaw.flying)midair++;
      }
    }
    assert.equal(jaw.hits,6);assert.ok(midair>=1);assert.ok(jaw.rooted);assert.equal(m.hitCount,0);
  });
  test(tag+' flower weight follows age and a late racket hit restarts rooting at the next landing',()=>{
    const {m,p,o,g}=arena(mode,seat);assert.ok(cast(m,p,1));const jaw=m.entOf('mouthFlower',seat);
    m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;tick(m,.31);
    function swing(hitter){hitter.swing=null;hitter.cooldown=0;m.handlePress(hitter,{btn:'clear'});assert.ok(hitter.swing);hitter.swing.t=Y.C.SW_SWEET;m.skStep(.00001);assert.ok(hitter.swing.hit);hitter.swing=null;}
    const launch=[];
    for(let i=0;i<6;i++){
      const hitter=i%2?o:p;
      Object.assign(hitter,{x:hitter.side*2.6,z:.2,y:0,onGround:true});
      Object.assign(jaw,{x:hitter.x,y:i===1?1.4:.12,z:.2,flying:i===1,vx:0,vy:0,vz:0,netHit:false});
      swing(hitter);launch.push([Math.abs(jaw.vx),jaw.vy]);assert.equal(jaw.hits,i+1);
      if(i===0){let t=0;while(jaw.flying&&t++<600)m.skStep(Y.C.DT);assert.equal(jaw.rooted,false);assert.ok(jaw.x*o.side>0,'landed on the other side');}
    }
    assert.ok(launch[2][0]>launch[3][0]&&launch[2][1]>launch[3][1],'botanist hits harder');
    assert.equal(jaw.stage,1,'six swats do not mature a young flower');
    Object.assign(jaw,{x:o.x,y:.12,z:o.z,flying:false,vx:0,vy:0,vz:0});
    m.skStep(Y.mouthFlowerLife.mature-jaw.age+2.42);
    assert.ok(Y.mouthFlowerRootProgress(jaw)>.96);assert.ok(!jaw.rooted&&!o.buff.jawBind);
    swing(o);assert.equal(jaw.rootStart,null);assert.ok(jaw.flying);
    assert.ok(Math.abs(jaw.vx)<launch[3][0]*.8&&jaw.vy<launch[3][1]*.8,'mature flower is heavier');
    let t=0;while(jaw.flying&&t++<600)m.skStep(Y.C.DT);
    assert.ok(!jaw.flying&&!jaw.rooted);assert.ok(Y.mouthFlowerRootProgress(jaw)<.01);
    const victim=jaw.x*p.side>0?p:o;victim.x=jaw.x;victim.z=jaw.z;
    m.skStep(2.48);assert.ok(!jaw.rooted&&!victim.buff.jawBind);
    m.skStep(.03);assert.ok(jaw.rooted&&victim.buff.jawBind>0);const at=victim.x;m.inputs[victim.idx].move=1;
    m.handlePress(victim,{btn:'jump'});assert.equal(victim.vy,0);tick(m,.45);assert.equal(victim.x,at);
    tick(m,.26);assert.ok(!(victim.buff.jawBind>0)&&victim.buff.jawSlow>0);assert.ok(m.mods(victim).move<1);
    tick(m,1.6);assert.ok(!(victim.buff.jawSlow>0));assert.equal(m.hitCount,0);assert.deepEqual(g.notes,[]);
  });
}
test('native recipe atlas opens each entry and carries the chosen notebook into an isolated trial',t=>{
  const h=loadGame({width:667,height:375});t.after(()=>h.app.destroy());
  const a=h.app;a.show('team');a.ui.openSkillInfo('luchao','2d');h.frames(2);h.click('skill-tab-botany');
  for(const key of Object.keys(h.YY.BOTANY_RECIPES)){h.click('recipe-'+key);assert.equal(a.ui.info.recipeKey,key);}
  h.click('recipe-CFF');h.click('recipe-try');assert.deepEqual([...a.match.players[0].cnt.garden.notes],['C','F','F']);
  assert.equal(a.skillTrial.recipeKey,'CFF');a.returnSkillGuide();assert.equal(a.ui.info.tab,'botany');
});

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  const tag=mode+' seat '+seat;
  test(tag+' a new stroke changes the notebook but never redirects a planted follow-up',()=>{
    for(const code of ['FFF','CCD','CDD','CCC','DDF','CCF','CFF','CDF']){
      const {m,p,g}=arena(mode,seat);m.phase='rally';g.notes=[...code];
      assert.ok(cast(m,p));const root=m.entOf('specimen',seat);
      stroke(m,p,code[0]==='C'?'D':'C');const energy=p.energy;
      assert.notEqual(Y.botanyRecipe(g.notes).species,root.recipe);
      assert.equal(Y.botanyButtonRecipe(m,p).species,root.recipe);
      assert.equal(cast(m,p),false,'no accidental planting while still a seed');
      assert.equal(p.energy,energy);m.skStep(Y.botanyGrowth.mature+.01);p.x=root.x;p.z=root.z;
      if(root.recipe==='glider'){p.onGround=false;p.y=.4;}
      if(root.recipe==='pitcher'){
        incoming(m,p);Object.assign(m.shuttle,{x:root.x,y:.95,z:root.z});assert.ok(m.skShuttle({...m.shuttle}));
      }
      assert.equal(Y.skillFollowUpAvailable(m,p,'luchao'),true,code);
      assert.ok(cast(m,p));assert.equal(p.energy,root.recipe==='graft'?Math.min(100,energy+6):energy,code);assert.equal(m.entsOf('specimen',seat).length,1);
      if(['gate','bellows','cannon'].includes(root.recipe)){
        while(m.ents.includes(root)){assert.ok(cast(m,p));assert.equal(p.energy,energy);}
      }else if(['glider','roller'].includes(root.recipe)){assert.ok(cast(m,p));}
      else if(root.recipe==='graft'){
        assert.equal(m.entOf('specimen',seat).recipe,'glider','graft remembers the oldest note at sowing');
        continue;
      }
      assert.equal(Y.botanyButtonRecipe(m,p).species,Y.botanyRecipe(g.notes).species);
    }
  });
  test(tag+' the scoring cork travels into the pitcher and returns from its lip with its original ownership',()=>{
    for(const manual of [true,false]){
      const {m,p,g}=arena(mode,seat);m.phase='rally';g.notes=[...'CCF'];p.z=.60;
      assert.ok(cast(m,p));m.skStep(Y.botanyGrowth.mature+.01);const e=m.entOf('specimen',seat);p.skillCd=0;
      incoming(m,p);Object.assign(m.shuttle,{x:e.x+p.side*.72,y:.88,z:e.z+.3});e.t=.08;
      assert.ok(m.skShuttle({...m.shuttle}));assert.ok(e.t>Y.pitcherMotion.hold);
      const start={...m.shuttle};m.skControl(.09);
      assert.ok(Math.abs(m.shuttle.x-e.x)<Math.abs(start.x-e.x));
      if(mode==='3d')assert.ok(Math.abs(m.shuttle.z-e.z)<.30);
      m.skControl(.15);assert.equal(m.shuttle.x,e.x);assert.equal(m.shuttle.y,Y.pitcherMotion.belly);
      assert.ok(m.shuttle.ctl);assert.ok(Y.skillFollowUpAvailable(m,p,'luchao'));
      if(manual){assert.ok(cast(m,p));}else m.skControl(.42);
      assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.x,e.x);
      assert.equal(m.shuttle.z,e.z);assert.equal(m.shuttle.y,Y.pitcherMotion.mouth);assert.ok(m.shuttle.vy>0&&m.pred);
      assert.equal(m.hitCount,0);assert.equal(m.shuttle.lastHitter,1-seat);
      assert.equal(e.feedAt,undefined);assert.equal(e.spitAt,e.age);
    }
  });
  test(tag+' expiry and an interrupted queued operation cannot plant the next recipe',()=>{
    const {m,p,g}=arena(mode,seat);m.phase='rally';g.notes=[...'FFF'];assert.ok(cast(m,p));
    const old=m.entOf('specimen',seat);m.skStep(Y.botanyGrowth.mature+.01);g.notes=[...'DDF'];p.skillCd=.08;
    assert.ok(m.useSkill(p,0));assert.equal(p.cnt.skillBuffer.plant,old.id);old.t=.005;m.skStep(.01);
    const energy=p.energy;tick(m,.20);assert.equal(m.entsOf('specimen',seat).length,0);
    assert.equal(p.energy,energy);assert.equal(Y.botanyButtonRecipe(m,p).species,'belt');
  });
}

test('every second-stage skill uses the same gold-ring availability on both courts',()=>{
  const holders={huichao:'rewind',hongxian:'tether',yueliang:'orbit',dangteng:'vineBow',dixia:'schoolRoll'};
  const devices={shensuo:'pole',xuanpai:'spin',youyou:'yoyo',jindou:'cloudRest',fanlun:'paperStage',...Y.assistKinds};
  for(const c of Y.CHARS)for(const id of c.acts)for(const mode of ['2d','3d']){
    const m=Y.createMatch({courtMode:mode,skills:[Y.skillSet(c.id,[id,c.acts.find(a=>a!==id)]),null]}),p=m.players[0];
    m.phase='rally';p.energy=100;incoming(m,p);
    assert.equal(Y.skillFollowUpAvailable(m,p,id),false,id+' fresh cast');
    if(!Y.SKILLS[id].recast&&id!=='fanshe')continue;
    const ent=(k,extra={})=>m.addEnt(k,0,p.x,1,5,{age:1,...extra});
    if(holders[id])m.shuttle.ctl={k:holders[id],o:0,t:.4};
    else if(id==='youyou'&&mode==='2d'){
      ent('reel',{stroke:m.hitCount,open:true});
      Object.assign(m.shuttle,{live:true,held:false,x:p.dir,netHit:false,crossedNet:true,lastHitter:p.idx});
    }
    else if(devices[id])ent(devices[id],{ph:0,...(['fanlun','jiaoyan'].includes(id)?{n:2}:{})});
    else if(['jibei','yimo','yipai','bianpai','jieli_jump','dianbu'].includes(id)){
      ent('newskill',{sid:id,n:2});if(id==='jieli_jump')p.onGround=false;
    }else if(['luokuan','ouzhou','kuorong'].includes(id))p.cnt.club={ready:{[id]:{t:3,second:true}}};
    else if(id==='liubai'){assert.ok(m.useSkill(p,0));p.skillCd=0;}
    else if(id==='jingxiang')p.cnt.mirage={ready:{[id]:{t:3,aim:{}}}};
    else if(id==='shuizhong')Object.assign(m.shuttle,{mirageMoon:{o:0},crossedNet:true});
    else if(id==='chuanmen')p.cnt.school={visit:{phase:'visit',t:1}};
    else if(id==='tianan')ent('paperCart',{rolling:true});
    else if(id==='diban'||id==='huiguo'||id==='baozi'){
      m.shuttle[{diban:'slam',huiguo:'wok',baozi:'bun'}[id]]={o:0,n:1,t:2};m.shuttle.lastHitter=0;
    }else if(id==='tangqiu')p.cnt.ribbon={window:m.time+2};
    else if(id==='jiewang')p.buff.silkReady=3;
    else if(id==='zhongli')p.buff.gravOn=2;
    else if(id==='fanshe')p.cnt.reflectorFreeBoard=true;
    else if(id==='xingmen')ent('gate',{pair:0});
    else if(id==='xingyin')p.cnt.garden.vines={order:[...'CDF'],placed:1,spent:0};
    else if(id==='luchao')ent('specimen',{sid:id,recipe:'cannon',stage:2,followUp:true});
    else if(id==='feisuo')p.cnt.circus={trapeze:{ax:p.x,ay:3.8,az:0,sx:p.x,sy:.4,sz:0,tx:p.x+2,tz:0,t:.6,T:1.15}};
    else if(id==='fuzhi'){ent('clone');if(mode==='3d'){assert.equal(Y.skillFollowUpAvailable(m,p,id),false);continue;}}
    else if(id==='caiqiu')ent('circusGlobe',{kicks:3,kickCd:0});
    else if(id==='huoquan')ent('circusHoop',{n:4,max:4,moves:2});
    else assert.fail('Missing follow-up fixture for '+id);
    p.energy=0;assert.ok(Y.skillFollowUpAvailable(m,p,id),mode+' '+id);
    m.phase='point';assert.equal(Y.skillFollowUpAvailable(m,p,id),false,id+' between points');
    m.phase='rally';p.buff.jawBind=.4;assert.equal(Y.skillFollowUpAvailable(m,p,id),false,id+' while bound');
  }
});

test('native buttons ring the free reflector and the bound plant, then clear at the end of each stage',t=>{
  const h=loadGame({width:844,height:390}),a=h.app;t.after(()=>a.destroy());
  const calls=[],ring=a.ui.followUpRing;
  a.ui.followUpRing=function(x,y,...args){calls.push(this.controls.find(b=>b.x===x&&b.y===y)?.action);return ring.call(this,x,y,...args);};
  for(const [role,id] of [['xiaohong','fanshe'],['muqiu','luchao']]){
    a.startWorkshop(role,id);h.frames(2);const m=a.match,p=m.players[0];
    m.phase='rally';p.energy=100;if(id==='luchao')p.cnt.garden.notes=[...'CCD'];
    assert.ok(m.useSkill(p,0));p.skillCd=0;
    if(id==='luchao'){p.cnt.garden.notes=[...'FFF'];m.skStep(Y.botanyGrowth.mature+.01);}
    calls.length=0;a.ui.drawControls();assert.deepEqual(calls,['skill'],id);
    assert.ok(cast(m,p));if(id==='luchao')assert.ok(cast(m,p));
    calls.length=0;a.ui.drawControls();assert.deepEqual(calls,[],id);
    a.quit();
  }
});

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  function sow(code){
    const game=arena(mode,seat),{m,p,g}=game;
    m.phase='rally';m.shuttle.live=false;g.notes=[...code];assert.ok(cast(m,p));
    const root=m.entOf('specimen',seat);
    m.skStep(.79);assert.equal(root.stage,0);m.skStep(.02);assert.equal(root.stage,1);
    m.skStep(1.8);assert.equal(root.stage,2);return {...game,root};
  }
  test(mode+' seat '+seat+' ground plants disrupt movement with jump and sidestep counterplay',()=>{
    const {m,p,o,root}=sow('DDD');o.x=root.x+1.8*p.dir;o.z=root.z;
    m.skStep(.01);assert.equal(m.mods(o).move,.5);
    o.x=root.x+2.1*p.dir;tick(m,.10);assert.equal(m.mods(o).move,.8);
    o.onGround=false;assert.equal(m.mods(o).move,1);
    tick(m,.5);assert.ok(!(o.buff.carpetPollen>0));

    const turf=sow('DDF'),belt=turf.root,rival=turf.o;
    rival.x=belt.x;rival.z=belt.z;const x=rival.x;
    assert.ok(cast(turf.m,turf.p,1));const flower=turf.m.entOf('mouthFlower',seat);
    Object.assign(flower,{x,z:belt.z});
    turf.m.skStep(.10);assert.ok(Math.abs((rival.x-x)*belt.dir-.155)<1e-8);
    assert.ok(Math.abs((flower.x-x)*belt.dir-.31)<1e-8);
    assert.ok(cast(turf.m,turf.p));const before=rival.x;turf.m.skStep(.10);
    assert.ok(Math.abs((rival.x-before)*belt.dir-.24)<1e-8);
    const takeoff=rival.x;rival.onGround=false;turf.m.skStep(.15);assert.equal(rival.x,takeoff);
    rival.onGround=true;turf.m.inputs[rival.idx].move=-belt.dir*rival.dir;
    tick(turf.m,.32);assert.ok((rival.x-takeoff)*belt.dir<0,'can run against a reversed belt');

    const traps=sow('DFF'),runner=traps.o;
    Object.assign(runner,{x:traps.root.x,z:traps.root.z,vx:mode==='2d'?2:0,vz:mode==='3d'?2:0});
    traps.m.skStep(.01);const burr=traps.m.entOf('gardenBurr',seat);assert.ok(burr);
    if(mode==='3d')assert.ok(burr.z<runner.z-.65,'a lateral run leaves the burr in the lane behind it');
    Object.assign(runner,{x:burr.x,z:burr.z,vx:0,vz:0,onGround:false,y:.25});
    traps.m.skStep(.37);assert.equal(runner.buff.burrSlow,undefined);
    runner.onGround=true;runner.y=0;traps.m.skStep(.01);
    assert.equal(traps.m.mods(runner).move,.55);assert.equal(traps.m.mods(runner).jump,.8);
  });

  test(mode+' seat '+seat+' movement plants turn manual positioning into a return opportunity',()=>{
    const {m,p,root}=sow('CCC');p.x=root.x;p.z=root.z;
    const normal=m.jumpVelocity(p),power=m.mods(p).shot;
    p.buff.prismThorns=.15;assert.ok(!cast(m,p));assert.ok(p.onGround);
    p.buff.prismThorns=0;assert.ok(cast(m,p));assert.ok(!p.onGround&&p.vy>normal);
    assert.equal(m.mods(p).move,1.5);assert.equal(m.mods(p).shot,power);assert.equal(m.hitCount,0);
    assert.ok(cast(m,p));assert.ok(!p.buff.canopy);

    const lotus=sow('CDD'),player=lotus.p;Object.assign(player,{x:lotus.root.x+1.18*player.dir,z:lotus.root.z});
    const reach=lotus.m.reachFor(player);assert.ok(cast(lotus.m,player));assert.equal(player.x,lotus.root.toX);
    assert.ok(Math.abs(lotus.m.reachFor(player)/reach-1.20)<1e-8);tick(lotus.m,.82);
    assert.ok(!(player.buff.lotusReach>0));assert.equal(lotus.m.hitCount,0);

    for(const btn of ['clear','drop','smash']){
      const roll=sow('CFF'),r=roll.p;r.x=roll.root.x+2.25*r.side;r.z=roll.root.z;
      assert.ok(!cast(roll.m,r));r.x=roll.root.x+2.1*r.side;
      assert.ok(cast(roll.m,r));assert.ok(cast(roll.m,r));assert.equal(roll.m.mods(r).reach,1,'plain brake');
      assert.ok(cast(roll.m,r));r.vx=3*r.dir;r.vz=1;
      incoming(roll.m,r);
      roll.m.inputs[seat].presses.push({btn});roll.m.step(Y.C.DT);
      assert.ok(!r.buff.rollForm,'shot key brakes before normal stroke handling');
      assert.ok(r.swing?.btn===btn||r.shotQueue3D?.btn===btn);
      assert.ok(!roll.root.followUp);
      assert.equal(roll.m.mods(r).reach,1.15);
      tick(roll.m,.37);assert.equal(roll.m.mods(r).reach,1);
    }
  });

  test(mode+' seat '+seat+' traps can be timed before a feed and manual pitcher pops lead the owner',()=>{
    const {m,p,o,root}=sow('CCD');
    assert.ok(cast(m,p));const gust=m.entOf('gardenGust',seat);assert.ok(!gust.lifted);
    tick(m,.30);incoming(m,p);Object.assign(m.shuttle,{x:root.x+p.side*.62,y:1.2,z:root.z,vy:-2,isServe:true});
    m.step(Y.C.DT);assert.ok(gust.lifted);assert.ok(m.shuttle.vy>6);assert.equal(m.shuttle.lastHitter,o.idx);
    assert.equal(m.hitCount,0);m.shuttle.vy=-2;m.step(Y.C.DT);assert.ok(m.shuttle.vy<0);
    m.shuttle.live=false;tick(m,.38);assert.ok(!m.entOf('gardenGust',seat));

    for(const manual of [true,false]){
      const pot=sow('CCF'),{m,p,root}=pot;
      p.x=root.x+p.side*1.8;if(mode==='3d')p.z=root.z+1.2;
      incoming(m,p);Object.assign(m.shuttle,{x:root.x+p.side*1.08,y:1.37,z:root.z,vy:-3});
      m.shuttle.isServe=true;assert.equal(root.n,2);
      assert.ok(m.skShuttle({...m.shuttle}));m.skControl(.3);
      assert.equal(Y.skillState(m,p,'luchao').charges,1);
      if(manual)assert.ok(cast(m,p));else m.skControl(.36);
      assert.equal(m.shuttle.ctl,null);assert.equal(m.shuttle.lastHitter,1-seat);assert.equal(m.hitCount,0);
      if(manual){assert.ok(m.shuttle.vx*p.side>0&&m.shuttle.vy>6);if(mode==='3d')assert.ok(m.shuttle.vz>0);}
      else{assert.equal(m.shuttle.vx,0);assert.equal(m.shuttle.vz,0);assert.ok(m.shuttle.vy>5);}
      m.resetPoint(false);m.phase='rally';tick(m,1.25);assert.equal(root.n,1);
      incoming(m,p);Object.assign(m.shuttle,{x:root.x,y:.7,z:root.z});
      assert.ok(m.skShuttle({...m.shuttle}));assert.equal(root.n,0);
      assert.ok(Y.skillFollowUpAvailable(m,p,'luchao'),'last catch can still be released');
      if(manual)m.skControl(.66);else assert.ok(cast(m,p));
      assert.ok(!m.shuttle.ctl&&m.shuttle.vy>0);assert.ok(!m.ents.includes(root));
      m.hitCount++;m.skStep(1.25);incoming(m,p);Object.assign(m.shuttle,{x:root.x,y:.7,z:root.z});
      assert.ok(!m.skShuttle({...m.shuttle}),'a third distinct arrival passes through');
    }
  });

  test(mode+' seat '+seat+' a roller brake shot can save a low feed at the edge of reach',()=>{
    for(const brakeWithShot of [false,true]){
      const {m,p,root}=sow('CFF');p.x=p.side*4;p.z=root.z=0;
      assert.ok(cast(m,p));if(!brakeWithShot)assert.ok(cast(m,p));
      incoming(m,p);
      const spatial=mode==='3d';
      Object.assign(m.shuttle,{x:p.x+p.dir*(spatial?2.05:.6),y:spatial?.35:.22,vx:-p.dir*.5,speed:Math.hypot(.5,1),shot:'drop'});
      m.inputs[seat].presses.push({btn:'drop'});
      tick(m,.5);
      assert.equal(m.hitCount,brakeWithShot?1:0);
    }
  });

  test(mode+' seat '+seat+' phoenix hits and graft support have bounded rewards',()=>{
    const {m,p,o,root}=sow('FFF');assert.ok(cast(m,p));const pod=m.entOf('gardenPod',seat);
    assert.equal(Math.abs(pod.vx),10);o.x=pod.x+pod.vx*.04;o.z=pod.z;o.stamina=80;
    o.onGround=false;o.y=.7;m.skStep(.02);assert.equal(o.stamina,80);
    o.onGround=true;o.y=0;m.skStep(.02);assert.equal(o.stamina,68);
    assert.equal(m.mods(o).accel,.5);assert.equal(root.n,2);assert.equal(m.hitCount,0);

    const dual=arena(mode,seat);dual.m.phase='rally';dual.g.notes=[...'DDD'];assert.ok(cast(dual.m,dual.p));
    const carpet=dual.m.entOf('specimen',seat);dual.m.skStep(5);const t=carpet.t;
    dual.g.notes=[...'FCD'];assert.ok(cast(dual.m,dual.p));dual.m.skStep(2.61);
    const energy=dual.p.energy;dual.p.stamina=94;assert.ok(cast(dual.m,dual.p));
    assert.equal(dual.p.energy,energy+6);assert.equal(dual.p.stamina,100);
    assert.ok(Math.abs(carpet.t-(t-2.61+4))<1e-7);
    assert.equal(dual.m.entsOf('specimen',seat).length,2);
    assert.equal(dual.m.entsOf('specimen',seat).find(e=>e.grafted).recipe,'cannon');
  });
}

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' flower grows without volleys, pauses between points and expires after twelve rooted seconds, seat '+seat,()=>{
    const {m,p,o}=arena(mode,seat,['qianhua','luchao']);assert.ok(cast(m,p));
    const jaw=m.entOf('mouthFlower',seat),life=Y.mouthFlowerLife;
    m.skStep(20);assert.equal(jaw.age,0);
    m.phase='rally';m.skStep(4);assert.ok(Y.mouthFlowerGrowth(jaw)>.4&&Y.mouthFlowerGrowth(jaw)<.6);
    p.x=p.side*5.9;o.x=o.side*5.9;
    m.skStep(5.25);assert.equal(jaw.hits,0);assert.equal(Y.mouthFlowerRootProgress(jaw),.5);
    m.resetPoint(false);m.skStep(10);assert.equal(Y.mouthFlowerRootProgress(jaw),.5);
    m.phase='rally';p.x=p.side*5.9;o.x=o.side*5.9;m.skStep(1.24);assert.ok(!jaw.rooted);
    m.skStep(.01);assert.ok(jaw.rooted);assert.ok(Math.abs(jaw.t-life.rootLife)<1e-8);
    m.skStep(11.99);assert.equal(m.entOf('mouthFlower',seat),jaw);assert.equal(jaw.biteCount,0);
    p.x=jaw.x;p.z=jaw.z;m.skStep(.01);assert.ok(!m.entOf('mouthFlower',seat));assert.ok(!p.buff.jawBind);
  });
  test(mode+' bite records owner and opponent contacts and releases each only once per entry, seat '+seat,()=>{
    const {m,p,o}=arena(mode,seat,['qianhua','luchao']);m.phase='rally';m.shuttle.live=false;
    assert.ok(cast(m,p));const jaw=m.entOf('mouthFlower',seat);
    Object.assign(jaw,{x:p.side*2,z:0,y:2,age:7.8,flying:true,vy:1});
    p.x=o.x=p.side*4;tick(m,.25);assert.equal(jaw.stage,2);assert.ok(jaw.flying);assert.equal(jaw.rootStart,null);
    tick(m,1);assert.ok(!jaw.rooted&&jaw.rootStart>Y.mouthFlowerLife.mature);
    tick(m,3);assert.ok(jaw.rooted);
    for(const q of [p,o]){q.x=jaw.x+q.dir*.65;q.z=0;q.onGround=false;q.y=.7;}
    m.skStep(.01);assert.ok(!jaw.strikes);
    for(const q of [p,o]){q.onGround=true;q.y=0;}
    m.skStep(.01);
    for(const q of [p,o]){
      assert.deepEqual(jaw.strikes[q.idx],{at:jaw.age,x:q.x,z:0});
      assert.equal(q.buff.jawBind,Y.mouthFlowerBite.bind);
      assert.equal(q.buff.jawSlow-Y.mouthFlowerBite.bind,Y.mouthFlowerBite.slow);
      assert.ok(m.mods(q).noSwing&&m.mods(q).noJump);
    }
    const serialized=JSON.parse(JSON.stringify(Y.skPack(m)));
    const view={players:[{cnt:{}},{cnt:{}}],shuttle:{}};
    Y.skUnpack(view,serialized,serialized,1);assert.deepEqual(view.ents.find(e=>e.id===jaw.id).strikes,jaw.strikes);
    m.skStep(1);assert.equal(jaw.biteCount,2);
    m.resetPoint(false);assert.ok(!jaw.strikes);assert.ok(!(p.buff.jawBind>0));assert.deepEqual(jaw.bites,[false,false]);
    assert.equal(jaw.biteCount,2);m.phase='rally';
    for(const q of m.players){q.x=jaw.x;q.z=0;q.y=0;}
    m.skStep(.01);assert.equal(jaw.biteCount,3);assert.ok(!m.entOf('mouthFlower',seat));
    assert.equal(m.players.filter(q=>q.buff.jawBind>0).length,1,'last charge can bite only one entrant');
    assert.ok(m.entOf('mouthFlowerFade',seat));
    tick(m,1);assert.ok(!m.entOf('mouthFlowerFade',seat));assert.ok(cast(m,p));
  });
}

for(const mode of ['2d','3d'])for(const seat of [0,1]){
  test(mode+' seat '+seat+' vine placements refresh their window and each expires on its own clock',()=>{
    const {m,p,o,g}=arena(mode,seat,['xingyin','qianhua']);g.notes=[...'CDF'];
    const firstAim=mode==='3d'?{x:.2,y:-.8}:{x:-.8,y:.2};
    assert.ok(m.useSkill(p,0,{aim:firstAim}));const first=m.entOf('siphonVine',seat);
    assert.ok(Math.abs(first.x)<1.4);assert.equal(first.t,12);
    m.skStep(3.6);assert.ok(Y.skillState(m,p,'xingyin').ratio<.11);assert.equal(first.age,0);
    m.phase='rally';p.skillCd=0;assert.ok(m.useSkill(p,0));assert.equal(g.vines.window,4);assert.equal(p.energy,78);
    m.skStep(4.01);assert.equal(g.vines,undefined);assert.ok(!Y.skillRecastReady(m,p,'xingyin'));
    assert.equal(m.entsOf('siphonVine',seat).length,2);assert.ok(cast(m,p));assert.equal(p.energy,56);
    o.x=first.x;o.z=first.z;enterVineAir(m,o);
    assert.ok(o.buff.vineWeight>0);assert.equal(g.vines.spent,0,'an older vine cannot consume the new charge');
    m.skStep(8);assert.equal(m.entsOf('siphonVine',seat).length,1);
    m.skStep(4);assert.equal(m.entsOf('siphonVine',seat).length,0);
  });
  test(mode+' seat '+seat+' a real racket press can lift a mature grounded flower from the foot of the net',()=>{
    for(const key of ['clear','drop','smash'])for(const hitter of [seat,1-seat]){
      const {m,p}=arena(mode,seat,['qianhua','luchao']);m.phase='rally';m.shuttle.live=false;m.shuttle.held=false;
      assert.ok(cast(m,p));const jaw=m.entOf('mouthFlower',seat);
      Object.assign(jaw,{age:9,stage:2,rootStart:8,x:p.side*(Y.C.SHUTTLE_R+.0001),z:0});
      const q=m.players[hitter];jaw.x=q.side*(Y.C.SHUTTLE_R+.0001);q.x=q.side*Y.C.X_NEAR;q.z=0;m.inputs[hitter].presses.push({btn:key});
      for(let i=0;i<380;i++){m.step(Y.C.DT);if(jaw.hits&&!jaw.flying)break;}
      assert.equal(jaw.hits,1,key);assert.ok(!jaw.flying&&!jaw.netHit,key);
      assert.ok(jaw.x*q.dir>0,key+' lands beyond the net');assert.equal(m.hitCount,0);
    }
  });
}
