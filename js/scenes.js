/* Shot composition and performance for The Sixteen Feathers. */
(function (G) {
  'use strict';
  const Y = G.YY, TAU = Math.PI * 2;
  const { clamp, lerp } = Y;
  Y.SCENES = {};

  function gestureFor(text, mood) {
    if (/愣住|吓|吃惊|猛地|突然|后退/.test(text) || mood === 'surprise') return 'startle';
    if (/冲进来|跑过来|走进来|走过来/.test(text)) return 'arrive';
    if (/大笑|笑出了声|笑得|哈哈|笑着/.test(text) || mood === 'cheer') return 'laugh';
    if (/低头|低下头|低声|攥|抽泣|眼泪/.test(text) || ['sad','shy'].includes(mood)) return 'bow';
    if (/递|伸手|摊开|举起|拉开|拿出|拧开/.test(text)) return 'reach';
    if (/转头|转身|回头|抬头|回望/.test(text) || mood === 'think') return 'turn';
    if (/点头|颔首/.test(text)) return 'nod';
    return 'line';
  }

  function castAt(step, i) {
    const seen = new Set();
    for (const id of step.cast || []) seen.add(id);
    const recent = [];
    for (let at = 0; at <= i; at++) {
      const id = step.lines[at][0];
      if (id === 'nar') continue;
      seen.add(id);
      if (at >= i - 11) {
        const before = recent.indexOf(id);
        if (before >= 0) recent.splice(before, 1);
        recent.push(id);
      }
    }
    return [...seen].filter(id => recent.slice(-3).includes(id) || !recent.length && step.cast?.includes(id));
  }

  Y.storyShot = function (step, index, stage) {
    const i = clamp(index, 0, step.lines.length - 1);
    const [who, text, mood, cue, meta = {}] = step.lines[i];
    const { cg, white, black } = meta;
    const narration = who === 'nar';
    const cast = step.intro ? [] : castAt(step, i);
    const acting = narration ? text : meta.direction || '';
    const named = narration && cast.find(id => text.includes(id==='ruibao'?'阿岩':Y.charName(id)));
    const focus = narration ? named || cast.at(-1) : who;
    const gesture = gestureFor(acting, mood);
    const property = narration && /相框|信封|抽屉|拍线|夹头|观众席|幕布|罐子|白板|便签|笔记本|望远镜/.test(text);
    const intimate = mood==='thought'||(!narration&&(['sad','shy','surprise'].includes(mood)||text.length>=57));
    const framing = black || white ? 'blank' : cg ? 'cg' : step.intro ? 'chapter' : property ? 'detail' :
      intimate && cast.length ? 'close' : cast.length ? 'ensemble' : 'wide';
    const scenery = stage==='7-2' && (step.intro||step.lines.length>7&&i<7) ? 'rooftop' : step.scene;
    return {
      scene:scenery, cg, white, black, cast, focus, who, gesture, framing,
      transition:step.transition, group:step, lineKey:i, cue,
      highlight:mood==='intent'?'memory':cue==='snap'?'impact':cue==='enter'?'light':null,
      property:text.includes('夹头')||text.includes('拍线')?.65:text.includes('望远镜')?.72:.5,
    };
  };

  function bake(art, scene, W, H) {
    const layers = [], width = Math.min(1280, Math.ceil(Math.max(W, H * 16 / 9))), height = Math.ceil(width * 9 / 16);
    const shapes = [];
    function flush() {
      if (!shapes.length && art) return;
      const canvas = Y.platform.createCanvas();
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (art) Y.paintStoryArt(ctx, { shapes }, 0, 0, width, height);
      else if (scene?.bake) scene.bake(ctx, width, height);
      else { ctx.fillStyle = '#162e36'; ctx.fillRect(0, 0, width, height); }
      shapes.length = 0;
      layers.push({ canvas });
    }
    for (const shape of art?.shapes || []) {
      if (shape.type === 'actor') { flush(); layers.push({ actor:shape }); }
      else shapes.push(shape);
    }
    flush();
    return layers;
  }

  function drawBackdrop(g, layers, W, H, zoom, pan) {
    const w = Math.max(W, H * 16 / 9) * zoom, h = w * 9 / 16;
    const x = (W - w) * pan, y = (H - h) * .42;
    for (const layer of layers) {
      if (layer.canvas) g.drawImage(layer.canvas, x, y, w, h);
      else {
        g.save(); g.translate(x, y); g.scale(w / 1280, h / 720);
        Y.paintStoryCGActor(g, layer.actor); g.restore();
      }
    }
  }

  const water = new Set(['river','island','ferry']);
  const warm = new Set(['shop','bakery','square','market','quarry','farm']);
  function atmosphere(g, info, scene, W, H, t, quiet) {
    const kind = scene?.kind;
    if (info.scene==='rooftop-rain') {
      g.strokeStyle='#bfe2f781';g.lineWidth=1;
      for(let i=0;i<(quiet?20:42);i++){
        const x=(i*149+t*(57+i%4*11))%W,y=(i*71+t*(180+i%5*14))%H;
        g.beginPath();g.moveTo(x,y);g.lineTo(x-9,y+17+i%4*3);g.stroke();
      }
    } else if (water.has(kind)) {
      g.strokeStyle=scene.night?'#a0d9e62a':'#ffe2b244';g.lineWidth=1.5;
      for(let i=0;i<13;i++){
        const y=H*(.49+(i%7)*.027),x=((i*149+t*(16+i%3*8))%(W+70))-70;
        g.beginPath();g.moveTo(x,y);g.lineTo(x+24+i%3*13,y);g.stroke();
      }
    } else if (kind==='bakery' || kind==='backroom') {
      for(let i=0;i<(quiet?2:5);i++){
        const u=(t*.21+i*.19)%1, x=W*(.2+i*.125)+Math.sin(u*5+i)*12,y=H*(.61-u*.26);
        g.strokeStyle=kind==='bakery'?'#ffe3b3':'#a7def3';g.globalAlpha=Math.sin(u*Math.PI)*.13;g.lineWidth=3+u*9;
        g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x-24,y-H*.06,x+10,y-H*.11);g.stroke();
      }
    } else if(kind!=='locker') {
      g.fillStyle=warm.has(kind)?'#ffdc97':'#a9e6df';
      for(let i=0;i<(quiet?7:17);i++){
        g.globalAlpha=.12+Math.max(0,Math.sin(t*.9+i))*.32;
        const x=(i*107+t*(i%4+4))%W,y=(i*59+t*(i%3+3))%H;
        g.beginPath();g.arc(x,y,1+i%3*.5,0,TAU);g.fill();
      }
    }
    g.globalAlpha=1;
  }

  function paintedActor(g, id, x, base, height, facing, time, age, gesture, fixed) {
    if (Y.CharacterSprites?.info(id)) {
      g.save();g.translate(x,base);
      Y.CharacterSprites.figure(g,id,-height/2,-height,height,height,time,undefined,{age,gesture,facing,fixed,quiet:true,noShadow:true});
      g.restore();
    } else if (id === 'goose') {
      Y.paintStoryGoose?.(g,x,base-height*.08,height*.0025);
    } else if (Y.STORY_NPCS?.[id]) {
      const pose = { idx:0,dir:1,vx:0,vy:0,onGround:true,swing:null,runPhase:0,land:0,x:0,y:0 };
      g.save();g.translate(x,base);g.scale(facing*height*.54,-height*.54);
      Y.drawCharacter(g,pose,Y.lookOf(id),{time,hideRacket:true,mood:gesture==='laugh'?'cheer':gesture==='bow'?'think':'talk',f:facing,spring:[0,0]});
      g.restore();
    }
  }

  function drawCast(g, info, state, W, H, t, dt, still) {
    const cast = ['ensemble','close'].includes(info.framing) ? info.cast : [];
    const moving = still ? 1 : 1 - Math.exp(-dt * 14);
    for (const [i,id] of (cast||[]).entries()) {
      const focus = id===info.focus, count = cast.length;
      const close = info.framing==='close';
      const ax = count===1 ? .49 : count===2 ? (i===0?.306:.694) : [.23,.5,.77][i];
      const height = close && focus ? 1.20 : count>=3 ? .70 : .79;
      const bx = close && focus ? .53 : ax;
      const base = close && focus ? 1.37 : 1.00;
      const alpha = close && !focus ? .11 : focus ? 1 : .74;
      const facing = ax > .51 ? -1 : 1;
      if (!state.actors.has(id)) state.actors.set(id,{ x:bx-facing*.045, base:base+.022, height, opacity:0, facing });
      const actor = state.actors.get(id);
      const gesture = focus ? info.gesture : info.gesture==='startle'?'brace':'still';
      const actionAge = still ? .48 : state.lineAge;
      let dy=0, dx=0;
      if (!still && gesture==='startle') dx=-facing*Math.sin(Math.min(1,actionAge/.48)*Math.PI)*.023;
      if (!still && gesture==='arrive') {
        const u=Math.min(1,actionAge/.72);
        dx=-facing*(1-u)**2*.094;dy=-Math.abs(Math.sin(u*TAU*2))*(1-u)*.023;
      }
      if (!still && gesture==='laugh') dy=-Math.sin(actionAge*19)*Math.max(0,1-actionAge)*.012;
      if (!still && gesture==='bow') dy=Math.sin(Math.min(1,actionAge/1.2)*Math.PI)*.016;
      actor.x=lerp(actor.x,bx,moving);actor.base=lerp(actor.base,base,moving);
      actor.height=lerp(actor.height,height,moving);actor.opacity=lerp(actor.opacity,alpha,moving);
      actor.facing=facing;actor.gesture=gesture;actor.age=actionAge;
      actor.dx=dx;actor.dy=dy;
    }
    for (const [id, actor] of state.actors) {
      if (!cast?.includes(id)) actor.opacity=lerp(actor.opacity,0,moving);
      if (actor.opacity<.015 && !cast?.includes(id)) state.actors.delete(id);
    }
    const ordered = [...state.actors].sort(([a],[b]) => Number(a===info.focus)-Number(b===info.focus));
    for (const [id, actor] of ordered) {
      g.globalAlpha=actor.opacity;
      paintedActor(g,id,(actor.x+actor.dx)*W,(actor.base+actor.dy)*H,actor.height*H,actor.facing,t+actor.x*4,actor.age,actor.gesture,still);
    }
    g.globalAlpha=1;
  }

  function wash(g, W, H, night) {
    const shade=g.createLinearGradient(0,0,0,H);
    shade.addColorStop(0,night?'#07171fc4':'#172525a6');shade.addColorStop(.28,'#102a2c08');
    shade.addColorStop(.63,'#14272b20');shade.addColorStop(1,'#0a181ecf');
    g.fillStyle=shade;g.fillRect(0,0,W,H);
  }

  function transition(g, info, W, H, age) {
    const fade = Math.max(0, 1 - age / .55);
    if (fade > 0) {
      if (info.transition==='feather') {
        g.fillStyle='#0b2129';g.globalAlpha=fade*fade;g.fillRect(0,0,W,H);
        g.globalAlpha=fade*.8;g.fillStyle='#ffdf9a';
        const x=W*(1.35-age*2.45);
        g.beginPath();g.moveTo(x+H*.22,0);g.lineTo(x+H*.23,0);g.lineTo(x+8,H);g.lineTo(x,H);g.fill();
      } else {
        g.globalAlpha=fade*.82;g.fillStyle='#0a1e23';g.fillRect(0,0,W,H);
      }
    }
    g.globalAlpha=1;
  }

  Y.Renderer.prototype.drawStory = function (info, dt) {
    const g=this.ctx, W=this.W, H=this.H, d=this.dpr;
    const scene=Y.SCENES[info.scene], key=info.cg||info.scene;
    const still=info.reducedMotion===true, quiet=still||this.reducedEffects;
    if (!this.storyShotCanvas || this.storyShotKey!==key) {
      const art=info.cg ? Y.STORY_CGS[info.cg] : Y.STORY_ART[info.scene];
      this.storyShotCanvas=bake(art,scene,W,H);this.storyShotKey=key;
      this.storyStage={age:0,lineAge:0,actors:new Map(),zoom:1,pan:.5,group:null,line:null};
    }
    const state=this.storyStage;
    if (info.framing==='chapter'&&state.group!==info.group) { state.age=0;state.actors.clear(); }
    state.age+=dt;
    if (state.group!==info.group || state.line!==info.lineKey) {
      state.group=info.group;state.line=info.lineKey;state.lineAge=0;
    } else state.lineAge+=dt;

    const framing=info.framing||'wide';
    const zoom=framing==='detail'?1.32:framing==='close'?1.15:framing==='chapter'?1.08:framing==='cg'?1.015:1.02;
    const pan=framing==='detail'?info.property:framing==='close'&&info.cast.length>1 ? .5 + (info.cast.indexOf(info.focus) / (info.cast.length-1)-.5)*.5 : .5;
    const k=still?1:1-Math.exp(-dt*(framing==='detail'?10:5));
    state.zoom=lerp(state.zoom,zoom,k);state.pan=lerp(state.pan,pan,k);
    const push=still?0:Math.min(state.age,5)*.004;
    const t=still?.6:state.age;
    g.setTransform(d,0,0,d,0,0);g.save();
    drawBackdrop(g,this.storyShotCanvas,W,H,state.zoom+push,state.pan);
    if (!info.cg) atmosphere(g,info,scene,W,H,t,quiet);
    if (!info.cg&&!info.noCast&&!info.white&&!info.black) drawCast(g,info,state,W,H,t,dt,still);
    wash(g,W,H,scene?.night);
    if (!quiet) {
      transition(g,info,W,H,state.age);
      const hit=Math.max(0,1-state.lineAge/.57);
      if (hit && info.highlight) {
        g.globalAlpha=hit*(info.highlight==='impact'?.22:.26);
        g.fillStyle=info.highlight==='impact'?'#ed9987':info.highlight==='memory'?'#9de1c9':'#e8e8bd';
        g.fillRect(0,0,W,H);g.globalAlpha=1;
      }
    }
    if(info.white||info.black){g.fillStyle=info.white?'#f5efd9':'#090f16';g.fillRect(0,0,W,H);}
    g.restore();
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
