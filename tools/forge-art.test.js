'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('Dingding wardrobe, account change, mobile layouts and 2D/3D inspection',async t=>{
  for(const [width,height] of [[568,320],[932,430],[1024,768]]){
    const h=loadGame({width,height,safe:true}),a=h.app,ac=a.account;
    t.after(()=>a.destroy());
    const u={id:'owner',forge:'on'};
    ac.user=u;ac.token='local';ac.authToken=async()=>ac.token;
    ac.request=async(path,method,body)=>path.endsWith('reward')?
      {user:{...u,forge:body.action==='remove'?'off':'on'}}:{forge:ac.user.forge};
    h.click('profile-card');h.click('char-dingding');h.click('team-skin');
    await new Promise(setImmediate);
    for(const mode of ['3d','2d']){
      h.click('forge-mode-'+mode);
      for(const id of ['shensuo','xuanpai','youyou','jixie']){
        h.click('forge-skill-'+id);h.frames(16);
        const replay=a.ui.forgeView.replay;
        assert.equal(replay.id,id);assert.equal(replay.mode,mode);
        assert.ok(a.R.lookOf(replay.m,0).forge);
        for(const b of a.ui.buttons){
          assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=a.ui.W+1&&b.y+b.h<=a.ui.H+1,b.id);
        }
      }
    }
    assert.ok(!a.ui.buttons.some(b=>b.id==='forge-action'));
    for(const on of [false,true]){
      h.click('skin-card-'+(on?'forge':'classic'));
      h.frames(2);
      assert.equal(!!a.R.lookOf(a.ui.forgeView.replay.m,0).forge,on);
      assert.notEqual(h.YY.forgeActive(),on);
      h.click('forge-action');await new Promise(setImmediate);
      assert.equal(h.YY.forgeActive(),on);
    }
    h.click('back');assert.equal(a.screen,'team');
    ac.user={id:'visitor'};assert.equal(h.YY.forgeActive(),false);
    h.click('char-lingfeng');h.frames();
    const tabs=['character-bio','tab-gear','team-skin','tab-stats'].map(id=>a.ui.buttons.find(b=>b.id===id));
    assert.ok(tabs.every((b,i)=>b.x===tabs[0].x&&b.w===tabs[0].w&&b.h===tabs[0].h&&(!i||b.y>=tabs[i-1].y+tabs[i-1].h)));
    const starter=a.myChar();
    h.click('team-skin');h.click('skin-heroes');h.click('skin-hero-dingding');
    h.click('skin-next');h.click('skin-prev');
    assert.equal(a.ui.forgeState.hero,'dingding');
    h.click('back');assert.equal(a.teamPeek,'dingding');assert.equal(a.myChar(),starter);
    assert.ok(!h.texts.some(t=>/测试资格|试穿|属性与判定|月末达到/.test(t)));
  }
});

function aligned(actual,target){
  assert.ok(Number.isFinite(actual.x+actual.y+actual.k)&&actual.k>0);
  assert.ok(Math.hypot(actual.x-target.x,actual.y-target.y)<1e-5,
    'expected ('+target.x+', '+target.y+'), got ('+actual.x+', '+actual.y+')');
}
for(const mode of ['2d','3d']){
  test('Forge gear tracks composed joints, contacts and opposing looks in '+mode,t=>{
    const h=loadGame(),a=h.app,Y=h.YY,R=a.R,spatial=mode==='3d';
    t.after(()=>a.destroy());
    const counts={pole:0,wheel:0,spin:0,overdrive:0};
    let r;
    const project=q=>spatial?R.court3D.project(...q):{x:R.sx(q[0]),y:R.sy(q[1])};
    for(const type of Object.keys(counts)){
      const original=Y.ForgeArt[type];
      Y.ForgeArt[type]=function(g,hand,tip,head,e,...args){
        counts[type]++;
        if(type!=='overdrive'){
          const p=r.p,pose=R.nativeMotion.cache.get(p);
          const joint=v=>project(spatial?v:[p.x+p.dir*v[0],p.y+v[1]]);
          aligned(hand,joint(type==='wheel'?pose.W2:pose.W));
          aligned(head,joint(pose.hd));
          if(type==='wheel')aligned(tip,project([e.x,e.y,e.z||0]));
          if(type==='pole')aligned(tip,project(Y.CharacterArt.mechanical(r.m,p).head));
          if(type==='spin'){
            const frame=Y.spinRacketFrame(p,e,spatial);
            for(let k=0;k<2;k++){
              const v=frame.heads[k];
              if(e.hit?.k===k&&args[0]>0){
                if(args[0]===1)aligned(tip[k],project([e.hit.x,e.hit.y,e.hit.z]));
              }else if(v[1]>=.26)aligned(tip[k],project(v));
              else assert.ok(tip[k].y<=R.sy(.19)+1e-5);
            }
          }
        }
        return original(g,hand,tip,head,e,...args);
      };
    }
    for(const [id,fx] of Object.entries({shensuo:'pole',xuanpai:'spin',youyou:'wheel',jixie:'overdrive'})){
      r=new Y.SkillReplay(id,mode);
      const control=new Y.SkillReplay(id,mode),start=counts[fx];
      r.m.identities=[{forge:'on'},{}];a.match=r.m;a.mode='local';R.clearFx();
      assert.ok(!R.lookOf(r.m,1).forge);
      let sent=0;
      while(!r.ended&&r.tick<700){
        for(let i=0;i<4;i++){r.step();control.step();}
        while(sent<r.events.length)a.handleEvent(r.events[sent++].event,r.m);
        R.mirror=(r.tick%32)<16;R.reducedEffects=r.tick%24<12;
        R.draw(r.m,{alpha:1,noHud:true},1/30);
      }
      assert.ok(r.ended&&counts[fx]>start,id);
      assert.deepEqual(r.m.score,control.m.score);
      assert.deepEqual(r.events.filter(x=>x.event.type==='hit'),control.events.filter(x=>x.event.type==='hit'));
    }
  });
}

test('Replay camera keeps a 2D spin in the recorded plane, even when rendered in 3D',t=>{
  const h=loadGame(),Y=h.YY,r=new Y.SkillReplay('xuanpai','2d');
  t.after(()=>h.app.destroy());
  while(!r.ended&&!r.m.ents.some(e=>e.k==='spin'))r.step();
  const m=Object.assign(Object.create(r.m),{courtMode:'3d',replaySource:r.m});
  const view=Y.CharacterArt.mechanical(m,r.p),live=Y.CharacterArt.mechanical(r.m,r.p);
  assert.deepEqual(view.spin.heads,live.spin.heads);
  assert.deepEqual(view.spin.grip,live.spin.grip);
});


test('All roster skin previews keep a finite 3D wrist and racket on cast and recast',t=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  t.after(()=>a.destroy());
  a.ui.openWardrobe('dingding');
  h.click('forge-mode-3d');
  const draw=Y.CourtView3D.prototype.modelRacket;
  let frames=0;
  Y.CourtView3D.prototype.modelRacket=function(g,F,look,p){
    assert.ok([...F.W,...F.headR,...F.racketAxis].every(Number.isFinite),look.name);
    frames++;
    return draw.apply(this,arguments);
  };
  for(const c of Y.CHARS){
    h.click('skin-heroes');h.click('skin-hero-'+c.id);
    for(const id of [c.passive,...c.acts]){
      for(const stage of ['cast','recast','jump','off']){
        const action=Y.CharacterArt.action(id,.2,stage);
        assert.ok(Number.isFinite(action.variant),id+' '+stage);
      }
      h.click('forge-skill-'+id);
      for(const seconds of [.17,.33,.61,.9,1.4]){
        a.ui.draw((a.ui.forgeState.at+seconds)*1000);
      }
      assert.equal(a.ui.forgeView.replay.id,id);
    }
  }
  assert.ok(frames>100);
});
