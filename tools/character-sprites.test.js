'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadGame}=require('./wechat-test-harness');
const root=path.resolve(__dirname,'..');
function imageHost(){
  const requests=[];
  return {requests,wxOverrides:{createImage(){return{set src(value){this.path=value;requests.push(value);queueMicrotask(()=>this.onload?.());}};},loadSubpackage({success}){queueMicrotask(success);}}};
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
