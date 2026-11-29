/* Painted character art, shared by portraits and both articulated courts. */
(function(G){
  'use strict';
  const Y=G.YY,data=Y.CharacterSpriteData,cache=new Map(),packages=new Map();
  let warming=null,cacheEpoch=0,useOrder=0;
  const names=new Map(Object.entries(data.characters).map(([id,c])=>[c.name,id]));
  const script=G.document?.currentScript?.src;
  const webRoot=script?new URL('../assets/characters/painted/',script).href:'assets/characters/painted/';
  const idOf=look=>typeof look==='string'?(data.characters[look]?look:names.get(look)):names.get(look?.name);
  const info=look=>data.characters[idOf(look)];
  const url=(look,kind='portrait')=>{
    const id=idOf(look),meta=data.characters[id];if(!meta)return null;
    const revision=meta.textureRevision||data.revision;
    return Y.platform.wx?(G.document?'/minigame/':'')+meta.package+'/'+id+'/'+kind+'.png':webRoot+id+'/'+kind+'.png?v='+revision;
  };
  function packageReady(meta){
    const wx=Y.platform.wx;if(!wx?.loadSubpackage)return Promise.resolve();
    if(!packages.has(meta.package))packages.set(meta.package,new Promise((resolve,reject)=>wx.loadSubpackage({name:meta.package,success:resolve,fail:reject})).catch(e=>{packages.delete(meta.package);throw e;}));
    return packages.get(meta.package);
  }
  function request(look,kind){
    const id=idOf(look),meta=data.characters[id];if(!meta)return null;
    const key=id+'/'+kind;let entry=cache.get(key);
    if(entry){entry.used=++useOrder;if(!entry.failed||Date.now()-entry.usedAtFailure<15000)return entry;cache.delete(key);}
    const image=Y.platform.wx?.createImage?.()||(typeof G.Image==='function'?new G.Image():null);
    if(!image)return null;
    entry={image,ready:false,used:++useOrder,listeners:new Set()};cache.set(key,entry);
    entry.promise=new Promise(resolve=>{
      const current=()=>cache.get(key)===entry;
      const finish=ok=>{
        if(!entry.cancel)return;
        entry.cancel=null;
        image.onload=image.onerror=null;
        const active=current();
        entry.ready=active&&ok;entry.failed=!entry.ready;
        if(entry.failed)entry.usedAtFailure=Date.now();
        resolve(entry.ready?image:null);
        if(entry.ready)for(const fn of entry.listeners)fn(image);
        entry.listeners.clear();
        if(entry.ready)trim(kind);
      };
      entry.cancel=()=>finish(false);
      image.onload=()=>finish(true);image.onerror=()=>finish(false);
      packageReady(meta).then(()=>{if(current())image.src=url(id,kind);}).catch(()=>finish(false));
    });
    return entry;
  }
  function trim(kind){
    // Keep the finite collection's portraits decoded (about 25 MiB). Match
    // atlases remain separately bounded; browsing must not evict earlier art.
    const limit=kind==='avatar'?32:kind==='portrait'?Object.keys(data.characters).length:(Y.CharacterSprites?.cacheLimit||6);
    const entries=[...cache].filter(([key,e])=>key.endsWith('/'+kind)&&e.ready).sort((a,b)=>b[1].used-a[1].used);
    for(const [key]of entries.slice(limit))cache.delete(key);
  }
  const image=(look,kind)=>{const e=request(look,kind);return e?.ready?e.image:null;};
  const ready=(look,kind)=>!!cache.get(idOf(look)+'/'+kind)?.ready;
  function watch(look,kind,fn){const e=request(look,kind);if(!e)return;if(e.ready)fn(e.image);else if(!e.failed)e.listeners.add(fn);}
  const load=(look,kinds=['portrait','avatar','rig'])=>Promise.all(kinds.map(k=>request(look,k)?.promise||Promise.resolve(null)));
  function warmPortraits(preferred){
    const id=idOf(preferred);
    if(warming){
      const at=warming.queue.indexOf(id);if(at>0)warming.queue.unshift(...warming.queue.splice(at,1));
      return warming.promise;
    }
    const queue=Object.keys(data.characters).filter(key=>!ready(key,'portrait'));
    const at=queue.indexOf(id);if(at>0)queue.unshift(...queue.splice(at,1));
    const job={queue,epoch:cacheEpoch};warming=job;
    const worker=async()=>{while(job.epoch===cacheEpoch&&job.queue.length)await load(job.queue.shift(),['portrait']);};
    // Limit background decoding/downloads; a selected character can still
    // request its own image immediately instead of waiting behind the queue.
    job.promise=Promise.all([worker(),worker()]).then(()=>{if(warming===job)warming=null;});
    return job.promise;
  }
  function avatar(g,look,size){const img=image(look,'avatar');if(!img)return false;g.drawImage(img,0,0,size,size);return true;}
  function figure(g,look,x,y,w,h,time=0,drawGear){
    const entry=request(look,'portrait'),meta=info(look);if(!entry)return null;
    const [iw,ih]=Y.PortraitMotion.frameSize(meta.portrait,idOf(look)),k=Math.min(w/iw,h/ih),dw=iw*k,dh=ih*k;
    const dx=x+(w-dw)/2,dy=y+h-dh;
    if(entry.ready){
      g.save();
      if('imageSmoothingQuality' in g)g.imageSmoothingQuality='high';
      g.save();g.translate(dx+dw*(idOf(look)==='zhuzhu'?.43:.5),y+h-dh*.01);
      g.scale(dw*.30,Math.max(2,dh*.014));
      const ground=g.createRadialGradient(0,0,0,0,0,1);
      ground.addColorStop(0,'rgba(4,12,24,.38)');ground.addColorStop(.64,'rgba(4,12,24,.18)');ground.addColorStop(1,'rgba(4,12,24,0)');
      g.fillStyle=ground;g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.fill();g.restore();
      const sheet=meta.expression?image(look,'expression'):null;
      const idle=meta.idle?image(look,'idle'):null;
      Y.PortraitMotion.draw(g,idOf(look),entry.image,meta.portrait,dx,dy,dw,dh,time,sheet,meta.expression,idle,meta.idle,drawGear);
      g.restore();
    }else{
      // Handled loading state: never fall through to an unrelated vector
      // standee, or keep the previous person's image under the new name.
      g.save();g.fillStyle='#a8bdc1';g.textAlign='center';g.textBaseline='middle';g.font=Y.canvasFont?.(12)||'12px sans-serif';
      g.fillText(entry.failed?'立绘暂未加载':'立绘加载中…',x+w/2,y+h/2);g.restore();
    }
    return{x:dx,y:dy,w:dw,h:dh,pose:{painted:true,loading:!entry.ready,failed:!!entry.failed,character:meta.name,time,revision:data.revision}};
  }
  function part(g,asset,meta,name,x,y,w,h,angle=0,mirror=false){
    const rect=meta.parts[name];if(!rect||!Number.isFinite(w+h+x+y+angle)||w<=0||h<=0)return;
    g.save();g.translate(x,y);if(angle)g.rotate(angle);if(mirror)g.scale(-1,1);
    g.drawImage(asset,...rect,-w/2,-h/2,w,h);g.restore();
  }
  const mid=(a,b,u=.5)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,k:a.k+(b.k-a.k)*u,d:(a.d||0)+((b.d||0)-(a.d||0))*u});
  function bone(g,asset,meta,name,a,b,width){
    const center=mid(a,b),length=Math.hypot(b.x-a.x,b.y-a.y),overlap=center.k*.022;
    const [x,y,w,h]=meta.parts[name],inset=h*.06;
    g.save();g.translate(center.x,center.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x)-Math.PI/2);
    g.drawImage(asset,x,y+inset,w,h-inset*2,-width*center.k/2,-length/2-overlap,width*center.k,length+overlap*2);g.restore();
  }
  function usable(look){return !look.prison&&!(look.marketTier>=3)&&!!info(look)?.parts;}
  function fittedHips(g,asset,meta,P,art){
    const {waist,hem}=P,center=mid(...hem),dx=center.x-waist.x,dy=Math.max(waist.k*.12,center.y-waist.y);
    const angle=Y.clamp(Math.atan2(-dx,dy),-.55,.55),sin=Math.sin(angle),cos=Math.cos(angle);
    const height=Math.max(waist.k*.24,dy*cos-dx*sin+waist.k*.055);
    const edge=Math.max(...hem.map(q=>Math.abs((q.x-waist.x)*cos+(q.y-waist.y)*sin)));
    const width=Math.max(waist.k*.43*art.waist,(edge+waist.k*.085*art.limb)*2.15);
    part(g,asset,meta,'hips',waist.x-sin*height/2,waist.y+cos*height/2,width,height,angle);
  }
  function drawRig(g,look,P,opt={}){
    if(!usable(look))return false;
    const asset=image(look,'rig'),meta=info(look);if(!asset)return false;
    const art=Y.CharacterArt.profile(look),limb=art.limb,hip=mid(P.H1,P.H2),shoulder=mid(P.S1,P.S2),unit=shoulder.k;
    const drawHair=()=>{
      if(!meta.hair||opt.side)return;
      const hair=image(look,'hair');
      if(hair){const h=meta.hairHeight*unit,w=h*meta.hair[0]/meta.hair[1],top=P.hd.y-unit*.215;g.drawImage(hair,P.hd.x-w/2,top,w,h);}
    };
    if(!opt.back)drawHair();
    const bodyAngle=Math.atan2(hip.y-P.N.y,hip.x-P.N.x)-Math.PI/2;
    const joint=(point,r,color)=>{g.fillStyle=color;g.beginPath();g.arc(point.x,point.y,r*point.k,0,Math.PI*2);g.fill();};
    const leg=(h,k,f,index)=>{
      joint(k,.060*limb,look.stockings||look.skin);
      bone(g,asset,meta,'thigh',h,k,.190*limb);
      bone(g,asset,meta,'calf',k,f,.142*limb);
      if(opt.shoe)opt.shoe(index);else{
        const side=!!opt.side,lateral=!!opt.lateralShoes;
        const useSide=side||lateral;
        const toe=Y.clamp((f.x-k.x)/(Math.abs(f.y-k.y)+unit*.18)*.28,-.22,.22);
        const roll=opt.footRoll?.[index]||0;
        const shoeHeight=(useSide?.13:.175)*f.k;
        part(g,asset,meta,useSide?'shoeSide':'shoe',f.x+(side?.035:lateral?toe*.05:0)*f.k,
          f.y+(useSide?.032:.028)*f.k-roll*shoeHeight*.12,(useSide?.25:.175)*f.k,
          shoeHeight*(1+.14*roll),useSide?toe*.45:toe*.65);
      }
    };
    const arm=(s,e,w)=>{joint(e,.046*limb,look.skin);bone(g,asset,meta,'upperArm',s,e,.164*art.shoulder);bone(g,asset,meta,'forearm',e,w,.108*limb);};
    const arms=[{s:P.S1,e:P.E,w:P.W,main:true},{s:P.S2,e:P.E2,w:P.W2,main:false}];
    const legs=[{h:P.H1,k:P.K1,f:P.F1,index:0},{h:P.H2,k:P.K2,f:P.F2,index:1}].sort((a,b)=>(b.k.d||0)-(a.k.d||0));
    for(const l of legs)leg(l.h,l.k,l.f,l.index);
    const isBehind=a=>opt.side?!a.main:(a.e.d||0)>(shoulder.d||0);
    for(const a of arms)if(isBehind(a)){arm(a.s,a.e,a.w);if(!a.main)freeHand(a);}
    if(opt.racketBehind&&opt.drawRacket)opt.drawRacket();
    const bodyHeight=Math.hypot(hip.x-P.N.x,hip.y-P.N.y)+unit*.045;
    const bodyCenter=mid(P.N,hip);bodyCenter.y+=unit*.012;
    // On the spatial rig the sleeve anchors turn with the shoulders. Keep the
    // painted shirt attached as the runner opens their stance to the sideline.
    const facing=P.waist?Y.clamp(Math.abs(P.S1.x-P.S2.x)/(unit*.43*.78*art.shoulder),.72,1.04):1;
    const width=unit*.51*art.shoulder*(opt.side?.76:facing);
    if(P.waist){
      fittedHips(g,asset,meta,P,art);
      const neck=mid(P.N,P.hd,.5);
      g.save();g.strokeStyle=opt.back?look.skin2:look.skin;g.lineCap='round';g.lineWidth=unit*.088;
      g.beginPath();g.moveTo(P.N.x,P.N.y);g.lineTo(neck.x,neck.y);g.stroke();g.restore();
    }else{
      const hipsHeight=unit*((look.dress||look.skirt)?.31:.29),hipsWidth=unit*.45*art.waist*(opt.side?.78:1);
      part(g,asset,meta,'hips',hip.x,hip.y+hipsHeight*.38,hipsWidth,hipsHeight,bodyAngle*.55);
    }
    part(g,asset,meta,opt.back?'torsoBack':'torso',bodyCenter.x,bodyCenter.y,width,bodyHeight,bodyAngle);
    if(opt.back)drawHair();
    if(opt.side&&!opt.back&&Y.CharacterArt?.head){
      // 2D side-view court: orient head in a natural 3/4 profile facing +x (toward the net)
      // with live shuttle gaze tracking instead of staring front-on at the viewer.
      const scale=unit*Y.CharacterArt.style.head2D*Y.CharacterArt.headScale(look);
      const pitch=Y.clamp(-(opt.gazeY||0)*.14,-.22,.16);
      const rot=Y.clamp(bodyAngle*.20+pitch,-.26,.24);
      g.save();g.translate(P.hd.x,P.hd.y-unit*.048);g.rotate(rot);g.scale(scale,scale);
      Y.CharacterArt.head(g,look,{side:true,back:false,turn:.72,time:opt.time||0,focus:!!opt.focus,gaze:Y.clamp(.55+(opt.gazeX||0)*.35,-1,1),gazeY:Y.clamp(opt.gazeY||0,-1,1),mood:opt.mood,quality:opt.quality??1});
      g.restore();
    }else{
      const headHeight=unit*.41*Y.CharacterArt.headScale(look),headName=opt.back?'headBack':'head',rect=meta.parts[headName];
      const headWidth=headHeight*rect[2]/rect[3];
      part(g,asset,meta,headName,P.hd.x,P.hd.y-unit*.012,headWidth,headHeight,Math.max(-.22,Math.min(.22,bodyAngle*.25)));
    }
    for(const a of arms)if(!isBehind(a)){arm(a.s,a.e,a.w);if(!a.main)freeHand(a);}
    if(!opt.racketBehind&&opt.drawRacket)opt.drawRacket();
    function freeHand(a){
      const angle=Math.atan2(a.w.y-a.e.y,a.w.x-a.e.x)+Math.PI/2;
      part(g,asset,meta,'hand',a.w.x,a.w.y,.086*a.w.k,.118*a.w.k,angle,!!opt.back);
    }
    return true;
  }
  function grip(g,look,W,R){
    const asset=image(look,'rig'),meta=info(look);if(!asset||!meta?.parts)return;
    part(g,asset,meta,'hand',W.x,W.y,.092*W.k,.125*W.k,Math.atan2(R.y-W.y,R.x-W.x)+Math.PI/2);
  }
  const screen2D=P=>Object.fromEntries(Object.entries(P).filter(([,v])=>Array.isArray(v)&&v.length===2).map(([key,v])=>[key,{x:v[0],y:-v[1],k:1,d:key.endsWith('2')?1:0}]));
  function rig2D(g,look,P,opt={}){const points=screen2D(P);points.S1=points.S;g.save();g.scale(1,-1);const ok=drawRig(g,look,points,{side:true,...opt});g.restore();return ok;}
  function grip2D(g,look,P){const r=Y.racketHead(P);g.save();g.scale(1,-1);grip(g,look,{x:P.W[0],y:-P.W[1],k:1},{x:r[0],y:-r[1]});g.restore();}
  function head(g,look,back=false){
    if(!ready(look,'rig'))return false;
    const asset=image(look,'rig'),meta=info(look),name=back?'headBack':'head',rect=meta?.parts?.[name];if(!asset||!rect)return false;
    part(g,asset,meta,name,0,-.08,2.47*rect[2]/rect[3],2.47);return true;
  }
  Y.CharacterSprites={revision:data.revision,data,idOf,info,url,image,ready,watch,load,warmPortraits,avatar,figure,drawRig,grip,rig2D,grip2D,head,
    clear(){cacheEpoch++;warming=null;const entries=[...cache.values()];cache.clear();for(const entry of entries)entry.cancel?.();},stats(){return{images:cache.size,loaded:[...cache.values()].filter(e=>e.ready).length,pending:[...cache.values()].filter(e=>!e.ready&&!e.failed).length,
      byKind:Object.fromEntries(['portrait','avatar','rig','hair','expression','idle'].map(kind=>[kind,[...cache].filter(([key,e])=>key.endsWith('/'+kind)&&e.ready).length]))};}};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
