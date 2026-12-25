'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadGame}=require('./wechat-test-harness');
const root=path.resolve(__dirname,'..');
function imageHost(){
  const requests=[];
  return {requests,wxOverrides:{createImage(){return{set src(value){this.path=value;if(value){requests.push(value);queueMicrotask(()=>this.onload?.());}}};},loadSubpackage({success}){queueMicrotask(success);}}};
}
test('every roster identity has transparent key art, a matching avatar and a complete bounded animation atlas',()=>{
  const h=loadGame();try{
    const data=h.YY.CharacterSpriteData;
    assert.deepEqual(Object.keys(data.characters).sort(),Array.from(h.YY.CHARS,c=>c.id).sort());
    for(const [id,c]of Object.entries(data.characters)){
      assert.equal(c.name,h.YY.lookOf(id).name);
      assert.equal(Object.keys(c.parts).length,12);
      for(const rect of Object.values(c.parts)){
        assert.equal(rect.length,4);assert.ok(rect.every(Number.isFinite));
        assert.ok(rect[0]>=0&&rect[1]>=0&&rect[2]>20&&rect[3]>20&&rect[0]+rect[2]<=768&&rect[1]+rect[3]<=1024,id);
      }
      for(const kind of ['portrait','avatar','rig','expression','idle',...(c.hair?['hair']:[])]){
        const png=fs.readFileSync(path.join(root,'assets/characters/painted',id,kind+'.png'));
        assert.equal(png.subarray(1,4).toString(),'PNG');
        assert.ok(png.includes(Buffer.from('tRNS')),id+'/'+kind+' retains palette alpha');
      }
    }
  }finally{h.app.destroy();}
});
test('loaded textures animate both courts and keep simulation, RNG and racket contact untouched',async()=>{
  const host=imageHost(),h=loadGame(host);try{
    const Y=h.YY,S=Y.CharacterSprites;S.cacheLimit=32;
    await Promise.all(Y.CHARS.map(c=>S.load(c.id)));
    const g=h.app.R.ctx,draws=[];g.drawImage=(...args)=>draws.push(args);
    const m=new Y.Match3D(),v=new Y.CourtView3D(h.app.R);Y.rand=()=>{throw Error('render consumed gameplay RNG');};
    for(const c of Y.CHARS)for(const side of [0,1])for(const type of ['ready','smash','lift','drive']){
      const p=m.players[side],look=Y.lookOf(c.id);m.looks=[look,look];p.swing=type==='ready'?null:{style:type,t:.11,dur:.48,contact:{x:p.x+p.dir*.5,y:2.5,z:p.z+.1,t:.11}};
      const before=JSON.stringify(m),at=draws.length;
      Y.drawCharacter(g,p,look,{time:1,quality:1});
      v.time=1;v.player(g,p,m);
      assert.equal(JSON.stringify(m),before,c.id);
      assert.ok(draws.slice(at).some(a=>a[0]?.path?.endsWith(c.id+'/rig.png')),c.id+' uses its generated model, not fallback art');
      if(p.swing){const F=Y.courtPose3D(p,m,1,{look,art:Y.CharacterArt.profile(look)});assert.deepEqual(Array.from(F.headR),[p.swing.contact.x,p.swing.contact.y,p.swing.contact.z]);}
      for(const a of draws.slice(at))assert.ok(a.slice(1).every(Number.isFinite),'texture transforms stay finite');
    }
    assert.ok(host.requests.every(p=>/^characters-[0-3]\/[-a-z]+\/(portrait|avatar|rig|hair)\.png$/.test(p)));
  }finally{h.app.destroy();}
});
test('2D court models keep portrait-consistent painted heads facing the net, pitch with the shuttle and turn on spin',async t=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites,r=h.app.R,g=r.ctx;
  t.after(()=>h.app.destroy());
  const draws=[],stack=[],mirrored=new Set(['xingxing','zhuzhu']);
  let dir=1,angle=0;
  g.save=()=>stack.push([dir,angle]);g.restore=()=>{[dir,angle]=stack.pop();};
  g.scale=x=>{dir*=Math.sign(x);};g.rotate=v=>{angle+=v;};
  g.drawImage=(asset,...args)=>draws.push({asset,rect:args.slice(0,4),dir,angle});
  const inside=(inner,outer)=>inner[0]>=outer[0]&&inner[1]>=outer[1]&&inner[0]+inner[2]<=outer[0]+outer[2]&&inner[1]+inner[3]<=outer[1]+outer[3];
  const looks=Y.CHARS.map(c=>Y.lookOf(c.id));
  for(const [skin,id] of [['forge','dingding'],['prism','xiaohong'],['tide','canglan']])looks.push({...Y.lookOf(id),[skin]:true});
  for(const look of looks){
    const id=S.idOf(look),[rig]=await S.load(look,['rig']),{head,headBack}=S.info(look).parts;
    const findPart=outer=>draws.filter(d=>d.asset===rig&&inside(d.rect,outer));
    for(const p of h.app.match.players)for(const mirror of [false,true]){
      r.mirror=mirror;
      const pitch=[];
      for(const gazeY of [-1,1]){
        draws.length=0;
        r.drawCharAt(g,p,look,{time:.4,gazeY,quality:mirror?0:1});
        const heads=findPart(head);
        assert.equal(heads.length,1,id+' draws its painted head once');
        assert.equal(findPart(headBack).length,0,id+' does not draw back head while facing forward');
        const expectedDir=p.dir*(mirror?-1:1)*(mirrored.has(id)?-1:1);
        assert.equal(heads[0].dir,expectedDir,id+' orients painted face toward the net');
        pitch.push(heads[0].angle);
      }
      assert.ok(pitch[1]<pitch[0],id+' looks up at a high shuttle');
    }
    const p=h.app.match.players[0],pose=Y.charPose(p,.4);
    for(const mood of ['play','cheer','tired','angry']){
      draws.length=0;
      r.drawCharAt(g,p,look,{pose,time:3.82,mood,quality:1});
      assert.equal(findPart(head).length,1,id+' renders mood '+mood);
    }
    draws.length=0;r.drawCharAt(g,p,look,{pose:{...pose,spinAngle:Math.PI}});
    assert.equal(findPart(headBack).length,1,id+' turns its back during a spin');
    assert.equal(findPart(head).length,0,id+' hides front face during a spin');
    draws.length=0;r.drawCharAt(g,p,look,{pose,showcase:true});
    assert.equal(findPart(head).length,1,id+' keeps the showcase portrait head');
    draws.length=0;Y.drawCharacter(g,p,look,{pose});
    assert.equal(findPart(head).length,1,id+' keeps the original head in story illustrations');
  }
});
test('an asynchronously loaded avatar repaints the same cached Canvas and model cache remains bounded',async()=>{
  const h=loadGame(imageHost());try{
    const Y=h.YY,S=Y.CharacterSprites,look=Y.lookOf('zhuzhu');
    const canvas=Y.portrait(look,96),draws=[];canvas.getContext('2d').drawImage=(...a)=>draws.push(a);
    await S.load(look,['avatar']);assert.ok(draws.some(a=>a[0]?.path.endsWith('zhuzhu/avatar.png')));
    const saved=JSON.stringify(Y.Profile.d);
    for(const c of Y.CHARS)await S.load(c.id,['rig']);
    assert.ok(S.stats().byKind.rig<=6,'at most six model sheets stay decoded');
    assert.equal(JSON.stringify(Y.Profile.d),saved);
    S.clear();assert.equal(S.stats().images,0);
  }finally{h.app.destroy();}
});

test('startup loads the displayed portrait and roster browsing keeps the eight most recently used portraits',async()=>{
  const host=imageHost(),h=loadGame(host);try{
    const Y=h.YY,S=Y.CharacterSprites;
    await flush();
    const portraits=()=>host.requests.filter(p=>p.endsWith('/portrait.png'));
    assert.equal(portraits().length,1);
    assert.match(portraits()[0],/dingding\/portrait\.png$/);
    h.app.show('team');
    await flush();
    assert.equal(portraits().length,2,'only the selected character and next roster entry are primed');
    for(const c of Y.CHARS){
      await S.load(c.id,['portrait']);
      h.app.teamPeek=c.id;h.app.ui.galleryFigure(c.id,0,0,240,320);
      assert.equal(h.app.ui.galleryFigureBounds.pose.loading,false,c.id+' displays in the selection frame');
      assert.ok(S.stats().byKind.portrait<=8);
    }
    assert.equal(S.stats().byKind.portrait,8);
    const before=portraits().length;
    for(const c of Y.CHARS.slice(-8))await S.load(c.id,['portrait']);
    assert.equal(portraits().length,before);
    await S.load(Y.CHARS[0].id,['portrait']);
    assert.equal(portraits().length,before+1);
  }finally{h.app.destroy();}
});

function delayedImageHost(){
  const requests=[];
  return {requests,wxOverrides:{createImage(){return{set src(value){this.path=value;requests.push(this);}};},loadSubpackage({success}){queueMicrotask(success);}},
    finish(id,ok=true){const image=requests.findLast(i=>i.path.endsWith('/'+id+'/portrait.png'));assert.ok(image,id+' requested');ok?image.onload():image.onerror();}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('side-view shorts cuffs stay on their own thighs through a step and a dive',async t=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites,g=h.app.R.ctx;
  t.after(()=>h.app.destroy());
  // A developer tool can expose a document alongside the native wx API.
  h.context.GameGlobal.document={};
  await S.load('lingfeng',['rig']);
  assert.match(S.url('lingfeng','rig'),/^characters-\d+\/lingfeng\/rig\.png$/);
  const look=Y.lookOf('lingfeng'),[sx,sy,sw,sh]=S.info(look).parts.hips;
  let x,y,angle;
  const cuffs=[];
  g.translate=(tx,ty)=>{x=tx;y=ty;angle=0;};
  g.rotate=a=>{angle=a;};
  g.drawImage=(_img,left,top,w,height,dx,dy,dw,dh)=>{
    if(top!==sy||height!==sh||left<sx||left+w>sx+sw)return;
    // The centre of this painted cuff in the local, Y-down rig frame.
    const cx=dx+dw/2,cy=dy+dh;
    cuffs.push([x+cx*Math.cos(angle)-cy*Math.sin(angle),y+cx*Math.sin(angle)+cy*Math.cos(angle)]);
  };
  for(const options of [{},{vx:5,runPhase:3.4,motion:{speed:5}},{onGround:false,y:.5},{buff:{dive:.25}}]){
    const p={...h.app.match.players[0],...options},pose=Y.charPose(p,.4);
    cuffs.length=0;Y.drawCharacter(g,p,look,{pose,time:.4});
    assert.equal(cuffs.length,2);
    for(const [i,suffix] of ['2','1'].entries()){
      const hip=pose['H'+suffix],knee=pose['K'+suffix];
      const cx=hip[0]+(knee[0]-hip[0])*.49,cy=-(hip[1]+(knee[1]-hip[1])*.49);
      assert.ok(Math.hypot(cuffs[i][0]-cx,cuffs[i][1]-cy)<1e-6);
    }
  }
});
test('cold, failed and out-of-order portrait loads never draw legacy art or a different selected character',async()=>{
  const host=delayedImageHost(),h=loadGame(host);try{
    const Y=h.YY,S=Y.CharacterSprites,g=h.app.ui.g,draws=[];
    h.app.show('team');g.drawImage=(...a)=>draws.push(a);
    g.bezierCurveTo=()=>{throw Error('legacy vector standee flashed during bitmap loading');};
    const display=id=>{h.app.teamPeek=id;draws.length=0;h.app.ui.galleryFigure(id,0,0,240,320);return h.app.ui.galleryFigureBounds;};
    assert.equal(display('zhuzhu').pose.loading,true);
    assert.equal(display('tianchu').pose.loading,true);await flush();
    host.finish('zhuzhu');await flush();
    assert.equal(display('tianchu').pose.loading,true);assert.equal(draws.length,0,'late image cannot replace current selection');
    host.finish('tianchu');await flush();
    assert.equal(display('tianchu').pose.loading,false);
    assert.equal(draws.length,1);assert.match(draws[0][0].path,/\/tianchu\/portrait\.png$/);
    display('pupil');await flush();host.finish('pupil',false);
    assert.equal(display('pupil').pose.failed,true);assert.equal(draws.length,0);
    h.advance(15001);assert.equal(display('pupil').pose.loading,true);await flush();
    host.finish('pupil');await flush();assert.equal(display('pupil').pose.loading,false);
    assert.match(draws[0][0].path,/\/pupil\/portrait\.png$/);
    S.clear();
  }finally{h.app.destroy();}
});

test('portrait loads settle on a memory warning and late callbacks cannot refill the cache',async()=>{
  const host=delayedImageHost(),h=loadGame(host);try{
    const S=h.YY.CharacterSprites;
    await flush();
    const pending=S.load('zhuzhu',['portrait']);await flush();
    const first=host.requests.filter(i=>i.path.endsWith('/portrait.png')).map(i=>i.onload);
    assert.equal(first.length,2);
    h.events.MemoryWarning();
    first.forEach(done=>done());assert.equal((await pending)[0],null);await flush();
    assert.equal(host.requests.filter(i=>i.path.endsWith('/portrait.png')).length,2);
    assert.equal(S.stats().byKind.portrait,0);
    h.app.show('team');await flush();
    assert.equal(host.requests.filter(i=>i.path.endsWith('/portrait.png')).length,4,'reopening requests the visible pair');
    S.clear();
  }finally{h.app.destroy();}
});

test('painted idle joints stay joined and preserve segment length, grounded feet and the original image proportions',async t=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites,g=h.app.R.ctx;
  t.after(()=>h.app.destroy());
  const point=(m,[x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  Y.rand=()=>{throw Error('idle animation consumed simulation randomness');};
  for(const {id} of Y.CHARS){
    await S.load(id,['portrait','idle','expression']);
    const {idle}=S.info(id),period=Y.PortraitMotion.cycleSeconds(id);
    function render(time){
      const result=[];let current;
      g.transform=(...m)=>{current=m;};
      g.drawImage=(img,...args)=>{
        if(!img.path?.endsWith('/idle.png'))return;
        const [sx,sy,w,h,dx,dy,dw,dh]=args;
        assert.equal(dw,w);assert.equal(dh,h);
        const i=idle.layers.findIndex(r=>r[0]===sx&&r[1]===sy&&r[4]===dx&&r[5]===dy);
        assert.ok(i>=0);result[i]=current;
      };
      S.figure(g,Y.lookOf(id),0,0,200,300,time);
      assert.equal(result.length,idle.layers.length,id);
      return result;
    }
    const rest=render(0),gesture=render(period*.445);
    assert.deepEqual(render(period),rest,id+' returns exactly to rest');
    assert.notDeepEqual(gesture[2],rest[2],id+' moves its head');
    for(const t of [.15,.32,.46,.59,.76,.90]){
      const layers=render(period*t);
      assert.deepEqual(layers[0],rest[0],id+' plants the feet');
      for(const [a,b,c,d] of layers){
        assert.ok(Math.abs(a*a+b*b-1)<1e-9&&Math.abs(c*c+d*d-1)<1e-9&&Math.abs(a*c+b*d)<1e-9);
        assert.ok(a*d-b*c>0);
      }
      const parents=[0,1,1,3,4],children=[1,2,3,4,5];
      idle.pivots.forEach((joint,i)=>{
        assert.ok(distance(point(layers[parents[i]],joint),point(layers[children[i]],joint))<1e-8,id+' articulated socket '+i);
      });
    }
    if(id==='zhuzhu'){
      const tip=[78,443],grip=idle.pivots[4];
      assert.ok(distance(point(rest[5],tip),point(gesture[5],tip))>45,'visible brush gesture');
      assert.ok(Math.abs(distance(point(gesture[5],tip),point(gesture[5],grip))-distance(tip,grip))<1e-8);
    }
  }
});
test('wardrobe and cue-only previews keep every painted layer finite without a story gesture',async t=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites,g=h.app.R.ctx;
  t.after(()=>h.app.destroy());
  for(const {id} of Y.CHARS){
    await S.load(id,['portrait','idle','expression']);
    const {idle}=S.info(id);
    for(const cue of [{explicitSkin:true},{gesture:'nod'},{quiet:true}]){
      const seen=[];let current;
      g.transform=(...m)=>{assert.ok(m.every(Number.isFinite),id+' finite transform');current=m;};
      g.drawImage=(img,...args)=>{
        if(!img.path?.endsWith('/idle.png'))return;
        const i=idle.layers.findIndex(r=>r[0]===args[0]&&r[1]===args[1]);
        assert.ok(i>=0);seen[i]=current;
      };
      S.figure(g,Y.lookOf(id),0,0,200,300,1.23,null,cue);
      assert.equal(seen.length,idle.layers.length,id+' '+JSON.stringify(cue));
      assert.ok(seen.every(m=>m&&m.every(Number.isFinite)),id+' '+JSON.stringify(cue));
    }
  }
});
test('forge skin ships a registered six-layer idle atlas and expression strip',async t=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites,g=h.app.R.ctx;
  t.after(()=>h.app.destroy());
  const meta=S.info('forge');
  assert.ok(meta.idle&&meta.idle.layers.length===6&&meta.idle.pivots.length===5);
  assert.ok(meta.expression&&meta.expression.length===4);
  assert.ok(meta.idle.pivots.every(p=>p.every(Number.isFinite)));
  await S.load('forge',['portrait','idle','expression']);
  const {idle}=meta,seen=[];let current;
  g.transform=(...m)=>{assert.ok(m.every(Number.isFinite),'forge finite transform');current=m;};
  g.drawImage=(img,...args)=>{
    if(!img.path?.endsWith('/idle.png'))return;
    const i=idle.layers.findIndex(r=>r[0]===args[0]&&r[1]===args[1]);
    assert.ok(i>=0);seen[i]=current;
  };
  const bounds=S.figure(g,'forge',0,0,240,320,1.23,null,{explicitSkin:true});
  assert.equal(seen.length,idle.layers.length);
  assert.ok(seen.every(m=>m&&m.every(Number.isFinite)));
  assert.ok(Number.isFinite(bounds.x+bounds.y+bounds.w+bounds.h));
  // The racket hand is its own articulated layer, so it moves between frames.
  seen.length=0;
  S.figure(g,'forge',0,0,240,320,1.23+Y.PortraitMotion.cycleSeconds('forge')*.445,null,{explicitSkin:true});
  assert.equal(seen.length,idle.layers.length);
  assert.ok(seen.every(m=>m&&m.every(Number.isFinite)));
});
test('forge racket travels as one rigid prop layer with the gripping hand',()=>{
  const h=loadGame(imageHost()),Y=h.YY,S=Y.CharacterSprites;
  try{
    const meta=S.info('forge'),layers=meta.idle.layers;
    const [sx,sy,w,hgt,dx,dy]=layers[5];
    // The whole racket (head 392..547,238..344; grip and strap down to 68,443)
    // belongs to the hand layer, so no piece of it can stay behind on the body.
    assert.ok(dx<=70&&dx+w>=547&&dy<=240&&dy+hgt>=440,`prop layer bbox ${JSON.stringify([dx,dy,w,hgt])}`);
    // The torso layer keeps its registered bounds and does not grow into the
    // racket head over the transparent background.
    assert.equal(layers[1][4],39);
    assert.equal(layers[1][5],2);
    assert.ok(layers[1][2]===509&&layers[1][3]===423);
    // The hand outline only covers the cuff and fist, not a band across the torso.
    assert.ok(layers[4][2]<=100&&layers[4][3]<=100,`forearm tile ${JSON.stringify(layers[4])}`);
  }finally{h.app.destroy();}
});
