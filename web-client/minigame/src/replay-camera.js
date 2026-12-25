'use strict';

// Use the real court renderer, with a separate particle list and camera.
// Replay the recorded contact and flight on the same side court.
const clamp = (v,a,b) => Math.max(a,Math.min(v,b));
function angleFor(pl, time = pl.simT) {
  const flight = Math.max(.01, pl.endT - pl.strikeT);
  const dt = time - pl.strikeT;
  if (dt < -.195) return 'wide';
  if (dt < Math.min(.135,flight*.37)) return 'strike';
  if (pl.endT - time > Math.min(.22,flight*.32)) return 'flight';
  return 'line';
}
const names = {wide:'全场机位',strike:'拍面特写',flight:'球路追踪',line:'落点机位'};

function createView(Y,R){
  // Reuse the painted venue layers without sharing live poses, FX or camera.
  if(!R.far)R.buildLayers();
  const r=Object.create(Y.Renderer.prototype);
  for(const [key,value] of Object.entries(R))if(typeof value!=='function')r[key]=value;
  Object.assign(r,{cam:{...R.cam},vst:{...R.vst},poseCache:new Map(),previous:null,shake:0,flash:0,autoQuality:false});
  r.clearFx();
  require('./motion')(Y,{R:r,mode:'local'});
  const scene={r,project:(x,y)=>r.screenPoint(x,y)};
  return scene;
}

function camera(pl,sample){
  const p=sample.view.players[pl.winner],s=sample.view.shuttle;
  switch(sample.angle){
    case 'strike':return {x:(pl.strike?.x??p.x)*.88+p.x*.12,y:pl.strike?.y??p.y+1.6,z:1.62};
    case 'line':return {x:pl.landX,y:.65,z:1.45};
    case 'flight':return {x:s.x,y:s.y,z:1.10};
    default:return {x:0,y:1.8,z:1};
  }
}

// Snapshot only at transitions. Keep a single small buffer independent of
// the match renderer and fall back to a cut on low-memory WeChat devices.
function capture(Y,R,scene){
  if(!scene||R.reducedEffects||!R.ctx?.canvas||!Y.platform?.createCanvas)return null;
  try{
    const layer=scene.cutLayer ||= Y.platform.createCanvas();
    const ratio=Math.min(1,900/R.W),w=Math.round(R.W*ratio),h=Math.round(R.H*ratio);
    if(layer.width!==w)layer.width=w;
    if(layer.height!==h)layer.height=h;
    layer.getContext('2d').drawImage(R.ctx.canvas,0,0,w,h);
    return layer;
  }catch(_){return null;}
}

function draw(Y,pl,sample,R) {
  const angle=angleFor(pl);
  let scene=pl.scene;
  if (!scene||scene.r.W!==R.W||scene.r.H!==R.H||scene.r.dpr!==R.dpr||scene.r.quality!==R.quality) {
    scene=pl.scene=createView(Y,R);
  }
  const r=scene.r,m=sample.view,g=R.ctx;
  if(scene.angle!==angle){
    scene.cutAt=scene.angle&&capture(Y,R,scene)?pl.wallT:null;
    scene.angle=angle;
  }
  const dt=clamp(pl.simT-(pl.lastPainted??pl.simT),0,.05);
  r.time=pl.simT-dt;
  if(pl.fxFired&&!pl.impactDrawn&&pl.strike){
    r.hitFx({type:'hit',...pl.strike,speed:pl.strike.kmh/3.6});
    r.shake=0;r.flash=0;pl.impactDrawn=true;
  }
  g.save();
  try{
    r.draw(m,{noHud:true,fixedCamera:true,replayCam:{...camera(pl,sample),snap:sample.cut,track:true},labels:null,meterFor:[]},dt);
    g.setTransform(R.dpr,0,0,R.dpr,0,0);
    if(angle==='line'||angle==='flight'){
      // Draw only the recorded part of the flight, never a predicted winner.
      g.lineCap='round';g.lineJoin='round';g.lineWidth=2.2;g.strokeStyle='#ffe8a8bf';
      g.beginPath();
      let last;
      for(const f of pl.frames){
        if(f.t<pl.strikeT||f.t>pl.simT)continue;
        const s=f.shuttle,q=scene.project(s.x,s.y,s.z);
        if(!last||Math.hypot(last.x-s.x,last.y-s.y,last.z-s.z)>2.2)g.moveTo(q.x,q.y);
        else g.lineTo(q.x,q.y);
        last=s;
      }
      if(last&&pl.simT<pl.endT){
        const s=m.shuttle,q=scene.project(s.x,s.y,s.z);
        if(Math.hypot(last.x-s.x,last.y-s.y,last.z-s.z)<2.2)g.lineTo(q.x,q.y);
      }
      g.stroke();
      if(pl.simT>=pl.endT){
        const q=scene.project(pl.landX,.05);
        for(const rad of [.1,.23+pl.freezeT*.24]){
          const radius=rad*r.sc*r.cam.z;
          g.beginPath();g.ellipse(q.x,q.y,radius,radius*.34,0,0,Math.PI*2);g.stroke();
        }
        g.fillStyle='#ffefbf';g.beginPath();g.arc(q.x,q.y,3,0,Math.PI*2);g.fill();
      }
    }
    if(scene.cutAt!=null&&pl.wallT-scene.cutAt<.125){
      const u=clamp((pl.wallT-scene.cutAt)/.125,0,1);
      g.globalAlpha=.9*(1-u*u*(3-2*u));
      g.drawImage(scene.cutLayer,0,0,R.W,R.H);
    }
  }finally{g.restore();}
  pl.lastPainted=pl.simT;
}
module.exports = { angleFor, names, draw, capture };
