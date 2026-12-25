/* Painted character art, shared by portraits and both articulated courts. */
(function(G){
  'use strict';
  const Y=G.YY,data=Y.CharacterSpriteData,cache=new Map(),packages=new Map();
  let useOrder=0;
  const names=new Map(Object.entries(data.characters).map(([id,c])=>[c.name,id]));
  const script=!Y.platform.wx&&G.document?.currentScript?.src;
  const webRoot=script?new URL('../assets/characters/painted/',script).href:'assets/characters/painted/';
  const forge={...data.characters.dingding,...(data.forge||{}),name:data.characters.dingding.name,portrait:[548,820]};
  const prism={...data.characters.xiaohong,...(data.prism||{}),name:data.characters.xiaohong.name,portrait:[548,820]};
  const tide={...data.characters.canglan,...(data.tide||{}),name:data.characters.canglan.name,portrait:[548,820]};
  const luna={...data.characters.xingxing,...(data.luna||{}),name:data.characters.xingxing.name,portrait:[548,820]};
  const vibe={...data.characters.ranran,...(data.vibe||{}),name:data.characters.ranran.name,portrait:[548,820]};
  const tempest={...data.characters.lingfeng,...(data.tempest||{}),name:data.characters.lingfeng.name,portrait:[548,820]};
  // These two portraits are painted in the opposite direction to the others.
  const SIDE_MIRROR_HEAD=new Set(['xingxing','zhuzhu','luna']);
  // These three atlases paint the gripping fist horizontally (wrist on left).
  const HORIZ_HAND=new Set(['linyu','muqiu','xiaoguan']);
  // Tight non-transparent sub-rects for atlases with stray alpha padding.
  const TIGHT_PARTS={
    dong:{head:[34,35,166,182],headBack:[273,27,184,201],forearm:[91,525,78,221],hand:[326,586,113,152]},
    linyu:{torso:[530,24,226,195],torsoBack:[25,280,216,195],upperArm:[551,268,115,224],forearm:[122,544,95,206],hand:[317,542,183,195],thigh:[574,527,138,224],shoe:[268,824,167,186],shoeSide:[552,846,204,134]},
    muqiu:{torso:[524,23,232,203],torsoBack:[22,290,208,198],upperArm:[548,272,108,213],hand:[307,551,193,179],thigh:[572,526,129,230],shoe:[298,816,171,191]},
    xiaoguan:{upperArm:[550,268,111,214],hand:[339,546,161,153],thigh:[548,547,126,203],shoeSide:[550,860,188,116]},
  };
  // Calibrated post-mirror head metrics inside tight head rects:
  // [neckX, neckY, skullH, e1x, e1y, e2x, e2y, ew, eh, skin, flags(1=glasses,2=lashes,4=flowHair)]
  const HEAD_METRICS={
    lingfeng:[.587,.928,.90,.524,.647,.821,.627,.142,.108,'#fcc696',0],
    canglan: [.618,.770,.78,.568,.516,.846,.500,.135,.097,'#fcc998',2],
    xiaohong:[.488,.923,.957,.422,.605,.761,.586,.145,.088,'#fbc291',1],
    ranran:  [.525,.749,.78,0,0,.743,.518,.136,.105,'#fccca7',2],
    ruibao:  [.511,.915,.948,.462,.557,.824,.557,.165,.108,'#fcc593',0],
    xingxing:[.481,.849,.86,.402,.540,.727,.523,.163,.108,'#fcd1a9',6],
    dingding:[.541,.928,.961,.528,.639,.814,.624,.145,.088,'#fcc898',1],
    houzi:   [.531,.919,.953,.446,.604,.784,.556,.165,.108,'#fcc38d',0],
    lu:      [.505,.923,.957,.458,.629,.772,.615,.143,.088,'#fcc995',1],
    laochen: [.490,.928,.961,.460,.589,.761,.588,.145,.050,'#fbc496',1],
    guoge:   [.502,.932,.90,.553,.619,.831,.612,.129,.103,'#fcc68c',0],
    tianchu: [.530,.928,.961,.522,.588,.816,.589,.125,.039,'#fbc497',1],
    zhu:     [.528,.923,.957,.474,.610,.826,.596,.145,.088,'#fcc38e',1],
    bobo:    [.548,.923,.957,.478,.654,.791,.614,.145,.088,'#fbc593',1],
    miaomiao:[.587,.778,.79,.542,.517,.822,.514,.139,.088,'#fcc9a1',2],
    mage:    [.495,.923,.957,.457,.620,.778,.620,.145,.080,'#fac89c',1],
    nan:     [.530,.923,.957,.477,.596,.809,.579,.151,.095,'#fcc997',0],
    zhuzhu:  [.448,.824,.84,.403,.550,.687,.598,.140,.071,'#f8c6a9',6],
    sun:     [.513,.915,.948,.455,.567,.797,.553,.163,.082,'#fbc392',0],
    dong:    [.517,.902,.923,.463,.544,.781,.562,.145,.088,'#fac6a1',1],
    pupil:   [.527,.928,.961,0,0,.786,.580,.141,.105,'#fbc798',0],
    linyu:   [.518,.911,.935,.515,.581,.809,.565,.142,.108,'#fac394',1],
    muqiu:   [.580,.892,.915,.552,.609,.834,.576,.136,.108,'#fac6a3',2],
    xiaoguan:[.548,.920,.89,.529,.602,.786,.592,.138,.086,'#f9cca2',1],
    tengzong:[.494,.930,.79,.434,.664,.741,.656,.163,.116,'#f9cba0',0],
    forge:   [.541,.928,.88,.528,.639,.815,.623,.145,.088,'#fcc898',1],
    prism:   [.488,.923,.957,.422,.605,.761,.586,.145,.088,'#fbc291',1],
    tide:    [.618,.770,.78,.568,.516,.846,.500,.135,.097,'#fcc998',2],
    luna:    [.481,.849,.86,.402,.540,.727,.523,.163,.108,'#fcd1a9',6],
    vibe:    [.525,.749,.78,0,0,.743,.518,.136,.105,'#fccca7',2],
    tempest: [.587,.928,.90,.524,.647,.821,.627,.142,.108,'#fcc696',0],
  };
  let tintBuf=null;
  const partRect=(meta,id,name)=>TIGHT_PARTS[id]?.[name]||meta.parts[name];
  const metaOf=id=>id==='forge'?forge:id==='prism'?prism:id==='tide'?tide:id==='luna'?luna:id==='vibe'?vibe:id==='tempest'?tempest:data.characters[id];
  const idOf=look=>look==='forge'||look?.forge===true?'forge':look==='prism'||look?.prism===true?'prism':look==='tide'||look?.tide===true?'tide':look==='luna'||look?.luna===true?'luna':look==='vibe'||look?.vibe===true?'vibe':look==='tempest'||look?.tempest===true?'tempest':typeof look==='string'?(data.characters[look]?look:names.get(look)):names.get(look?.name);
  const info=look=>metaOf(idOf(look));
  const isWeb=()=>!!Y.platform?.web;
  const pngUrl=(id,meta,kind)=>{
    const revision=meta.textureRevision||data.revision;
    if(isWeb())return meta.package+'/'+id+'/'+kind+'.png?v='+revision;
    return Y.platform.wx?meta.package+'/'+id+'/'+kind+'.png':webRoot+id+'/'+kind+'.png?v='+revision;
  };
  const webpUrl=(id,meta,kind)=>{
    const revision=meta.textureRevision||data.revision;
    return '../assets/characters/web/'+id+'/'+kind+'.webp?v='+revision;
  };
  let webpBroken=false;
  const url=(look,kind='portrait')=>{
    const id=idOf(look),meta=metaOf(id);if(!meta)return null;
    if(isWeb()&&!webpBroken)return webpUrl(id,meta,kind);
    return pngUrl(id,meta,kind);
  };
  function packageReady(meta){
    const wx=Y.platform.wx;if(!wx?.loadSubpackage)return Promise.resolve();
    if(!packages.has(meta.package))packages.set(meta.package,new Promise((resolve,reject)=>wx.loadSubpackage({name:meta.package,success:resolve,fail:reject})).catch(e=>{packages.delete(meta.package);throw e;}));
    return packages.get(meta.package);
  }
  function request(look,kind,priority){
    const id=idOf(look),meta=metaOf(id);if(!meta)return null;
    const key=id+'/'+kind;let entry=cache.get(key);
    if(entry){
      entry.used=++useOrder;
      if(priority==='high'&&!entry.ready&&!entry.failed&&entry.image&&'fetchPriority' in entry.image){
        try{entry.image.fetchPriority='high';}catch(_){}
      }
      if(!entry.failed||Date.now()-entry.usedAtFailure<15000)return entry;
      cache.delete(key);
    }
    const image=Y.platform.wx?.createImage?.()||(typeof G.Image==='function'?new G.Image():null);
    if(!image)return null;
    const web=isWeb();
    if(web){
      if('decoding' in image)try{image.decoding='async';}catch(_){}
      if(priority&&'fetchPriority' in image)try{image.fetchPriority=priority;}catch(_){}
    }
    entry={image,ready:false,used:++useOrder,listeners:new Set()};cache.set(key,entry);
    entry.promise=new Promise(resolve=>{
      const current=()=>cache.get(key)===entry;
      let triedFallback=false;
      const finish=ok=>{
        if(!entry.cancel)return;
        entry.cancel=null;
        image.onload=image.onerror=null;
        const active=current();
        entry.ready=active&&ok;entry.failed=!entry.ready;
        if(entry.failed)entry.usedAtFailure=Date.now();
        resolve(entry.ready?image:null);
        if(entry.ready){
          for(const fn of entry.listeners)fn(image);
          Y.CharacterSprites?.onLoad?.(id,kind,image);
        }
        entry.listeners.clear();
        if(entry.ready)trim(kind);
      };
      entry.cancel=()=>finish(false);
      image.onload=()=>{
        if(!current())return finish(false);
        if(web&&typeof image.decode==='function'){
          image.decode().then(()=>finish(true),()=>finish(true));
        }else finish(true);
      };
      image.onerror=()=>{
        if(!current())return finish(false);
        if(web&&!triedFallback&&!webpBroken){
          triedFallback=true;
          image.src=pngUrl(id,meta,kind);
          return;
        }
        finish(false);
      };
      packageReady(meta).then(()=>{if(current())image.src=url(id,kind);}).catch(()=>finish(false));
    });
    return entry;
  }
  function trim(kind){
    // Keep small roster avatars and recently viewed portraits in separate budgets.
    // Browser tabs have generous memory compared to WeChat Mini Games, so keep
    // decoded portraits and idle atlases resident instead of repeatedly re-fetching.
    const web=isWeb();
    const limit=web
      ?(kind==='avatar'||kind==='portrait'?48:kind==='idle'||kind==='expression'?36:(Y.CharacterSprites?.cacheLimit||16))
      :(kind==='avatar'?32:kind==='portrait'?(Y.platform.wx?8:Object.keys(data.characters).length):(Y.CharacterSprites?.cacheLimit||6));
    const entries=[...cache].filter(([key,e])=>key.endsWith('/'+kind)&&e.ready).sort((a,b)=>b[1].used-a[1].used);
    for(const [key,e]of entries.slice(limit)){if(e?.image)try{e.image.src='';}catch(_){}cache.delete(key);}
  }
  const image=(look,kind)=>{const e=request(look,kind);return e?.ready?e.image:null;};
  const ready=(look,kind)=>!!cache.get(idOf(look)+'/'+kind)?.ready;
  function watch(look,kind,fn){const e=request(look,kind);if(!e)return;if(e.ready)fn(e.image);else if(!e.failed)e.listeners.add(fn);}
  const load=(look,kinds=['portrait','avatar','rig'],priority)=>Promise.all(kinds.map(k=>request(look,k,priority)?.promise||Promise.resolve(null)));
  function avatar(g,look,size){const img=image(look,'avatar');if(!img)return false;g.drawImage(img,0,0,size,size);return true;}
  function figure(g,look,x,y,w,h,time=0,drawGear,cue){
    if(!cue?.explicitSkin){
      const cid=idOf(look);
      if(cid==='dingding'&&Y.forgeActive?.())look='forge';
      else if(cid==='xiaohong'&&Y.prismActive?.())look='prism';
      else if(cid==='canglan'&&Y.tideActive?.())look='tide';
      else if(cid==='xingxing'&&Y.lunaActive?.())look='luna';
      else if(cid==='ranran'&&Y.vibeActive?.())look='vibe';
      else if(cid==='lingfeng'&&Y.tempestActive?.())look='tempest';
    }
    const entry=request(look,'portrait','high'),meta=info(look);if(!entry)return null;
    if(isWeb()){
      // Fetch idle animation atlas and expression sheet in parallel instead of waiting for portrait onload.
      if(meta.expression)request(look,'expression','auto');
      if(meta.idle)request(look,'idle','auto');
    }
    const forgeSkin=idOf(look)==='forge',prismSkin=idOf(look)==='prism',tideSkin=idOf(look)==='tide',lunaSkin=idOf(look)==='luna',vibeSkin=idOf(look)==='vibe',tempestSkin=idOf(look)==='tempest';
    const [fw,fh]=Y.PortraitMotion.frameSize(meta.portrait,idOf(look)),k=Math.min(w/fw,h/fh),dw=fw*k,dh=fh*k;
    const dx=x+(w-dw)/2,dy=y+h-dh;
    if(entry.ready){
      g.save();
      if('imageSmoothingQuality' in g)g.imageSmoothingQuality='high';
      if(!cue?.noShadow){
        g.save();g.translate(dx+dw*(idOf(look)==='zhuzhu'?.43:.5),y+h-dh*.01);
        g.scale(dw*.30,Math.max(2,dh*.014));
        const ground=g.createRadialGradient(0,0,0,0,0,1);
        ground.addColorStop(0,'rgba(4,12,24,.38)');ground.addColorStop(.64,'rgba(4,12,24,.18)');ground.addColorStop(1,'rgba(4,12,24,0)');
        g.fillStyle=ground;g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.fill();g.restore();
      }
      const sheet=meta.expression?image(look,'expression'):null;
      const idle=meta.idle?image(look,'idle'):null;
      Y.PortraitMotion.draw(g,idOf(look),entry.image,meta.portrait,dx,dy,dw,dh,time,sheet,meta.expression,idle,meta.idle,drawGear,cue);
      if(forgeSkin&&Y.ForgeArt&&dh>=140){
        // The gear, pauldron and goggle glints sit in painting coordinates.
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k,pulse=.5+.5*Math.cos(time*3);
        Y.ForgeArt.halo(g,fx+318*k,fy+251*k,k*(17+8*pulse));
        g.globalAlpha*=pulse;
        Y.ForgeArt.glint(g,fx+310*k,fy+241*k,k*7,false);
        Y.ForgeArt.glint(g,fx+185*k,fy+164*k,k*8,true);
        Y.ForgeArt.glint(g,fx+305*k,fy+9*k,k*6,true);
      }else if(prismSkin&&Y.PrismArt&&dh>=140){
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k;
        Y.PrismArt.portraitSparkle(g,fx,fy,k,time);
      }else if(tideSkin&&Y.TideArt&&dh>=140){
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k;
        Y.TideArt.portraitSparkle(g,fx,fy,k,time);
      }else if(lunaSkin&&Y.LunaArt&&dh>=140){
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k;
        Y.LunaArt.portraitSparkle(g,fx,fy,k,time);
      }else if(vibeSkin&&Y.VibeArt&&dh>=140){
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k;
        Y.VibeArt.portraitSparkle(g,fx,fy,k,time);
      }else if(tempestSkin&&Y.TempestArt&&dh>=140){
        const [pw,ph]=meta.portrait,fx=dx+(fw-pw)/2*k,fy=dy+(fh-ph)*k;
        Y.TempestArt.portraitSparkle(g,fx,fy,k,time);
      }
      g.restore();
    }else if(!cue?.quiet){
      // Handled loading state: never fall through to an unrelated vector
      // standee, or keep the previous person's image under the new name.
      g.save();g.fillStyle='#a8bdc1';g.textAlign='center';g.textBaseline='middle';g.font=Y.canvasFont?.(12)||'12px sans-serif';
      g.fillText(entry.failed?'立绘暂未加载':'立绘加载中…',x+w/2,y+h/2);g.restore();
    }
    return{x:dx,y:dy,w:dw,h:dh,pose:{painted:true,loading:!entry.ready,failed:!!entry.failed,character:meta.name,time,revision:data.revision}};
  }
  function part(g,asset,meta,name,x,y,w,h,angle=0,mirror=false,id=null){
    const rect=partRect(meta,id,name);if(!rect||!Number.isFinite(w+h+x+y+angle)||w<=0||h<=0)return;
    g.save();g.translate(x,y);if(angle)g.rotate(angle);if(mirror)g.scale(-1,1);
    g.drawImage(asset,...rect,-w/2,-h/2,w,h);g.restore();
  }
  const mid=(a,b,u=.5)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,k:a.k+(b.k-a.k)*u,d:(a.d||0)+((b.d||0)-(a.d||0))*u});
  // Bone-local coordinates are in projected units. Keep the radius at both
  // ends of a hinge equal, even when one segment points into the camera.
  function section(g,a,b,start,belly,end,lower,skin,lit){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),angle=Math.atan2(-dx,dy);
    const u=lower?.33:.4;
    g.save();g.translate(a.x,a.y);g.rotate(angle);
    g.beginPath();
    g.arc(0,0,start,Math.PI,2*Math.PI);
    for(const s of [1,-1]){
      const swell=belly*(lower&&s===1?.91:1);
      if(s===1){
        g.bezierCurveTo(start,len*u*.45,swell,len*u*.46,swell,len*u);
        g.bezierCurveTo(swell,len*.58,end,len*.78,end,len);
        g.arc(0,len,end,0,Math.PI);
      }else{
        g.bezierCurveTo(-end,len*.78,-swell,len*.58,-swell,len*u);
        g.bezierCurveTo(-swell,len*u*.46,-start,len*u*.45,-start,0);
      }
    }
    g.closePath();
    if(!skin)g.stroke();
    else{
      g.fillStyle=skin;
      if(lit){
        // Fixed key light from upper left, continuous as the forearm rolls.
        const light=.68*Math.cos(angle)+.72*Math.sin(angle);
        const fill=g.createLinearGradient(-belly,0,belly,0);
        fill.addColorStop(0,Y.shade(skin,.84));
        fill.addColorStop(.21,Y.shade(skin,.98));
        fill.addColorStop(.5-.23*light,Y.shade(skin,1.19));
        fill.addColorStop(.79,skin);
        fill.addColorStop(1,Y.shade(skin,.86));
        g.fillStyle=fill;
      }
      g.fill();
    }
    g.restore();
  }
  function limbSurface(g,a,j,b,arm,scale,skin,lit,forearm){
    const k=j.k*scale,hinge=(arm?.037:.057)*k;
    g.strokeStyle=arm?'#542e2b':'#402632';g.lineWidth=.012*k;
    const upper=c=>section(g,a,j,(arm?.051:.082)*k,(arm?.058:.091)*k,hinge,false,c,lit);
    const lower=c=>section(g,j,b,hinge,(arm?.047:.065)*k,(arm?.031:.037)*k,true,c,lit);
    // Ink first, then both fills. The two overlapping caps erase the seam.
    upper();lower();
    if(forearm){lower(skin);forearm();upper(skin);}
    else{upper(skin);lower(skin);}
    if(!lit)return;
    const shade=g.createRadialGradient(j.x,j.y,0,j.x,j.y,hinge);
    shade.addColorStop(0,Y.tint(skin,.92));shade.addColorStop(1,Y.tint(skin,0));
    g.fillStyle=shade;g.beginPath();g.arc(j.x,j.y,hinge,0,Math.PI*2);g.fill();
  }
  // Fit the painted sleeve independently of the skin. The collar-to-cuff
  // distance changes with perspective, but the shoulder cap keeps its volume.
  const sleeveEnds={lingfeng:.51,canglan:.47,xiaohong:.51,ranran:.47,ruibao:.56,xingxing:.50,
    dingding:.49,houzi:.53,lu:.53,laochen:.51,tianchu:.52,zhu:.51,bobo:.62,miaomiao:.46,
    mage:.74,nan:.55,dong:.51,pupil:.58,linyu:.58,muqiu:.54,xiaoguan:.47,tengzong:.48,
    forge:.57,prism:.51,tide:.48,luna:.5,vibe:.48,tempest:.53};
  const cuffStarts={forge:.12,prism:.52,vibe:.52,tempest:.70,miaomiao:.70,xiaoguan:.72,tengzong:.72};
  function fabric(g,asset,meta,id,name,a,b,w,from,to,top,bottom){
    const [x,y,sw,sh]=partRect(meta,id,name),dx=b.x-a.x,dy=b.y-a.y;
    const length=Math.hypot(dx,dy),width=w*(a.k+b.k)*.5;
    const start=length*top-(top===0?width*.41:0),end=Math.max(start+width*.48,length*bottom);
    g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(-dx,dy));
    g.drawImage(asset,x,y+sh*from,sw,sh*(to-from),-width/2,start,width,end-start);
    g.restore();
  }
  function usable(look){return !look.prison&&!(look.marketTier>=3)&&!!info(look)?.parts;}
  // Shared offscreen scratch buffer for clean, uniform rear-limb depth shading.
  function drawShadedGroup(g,pts,pad,drawFn,active){
    if(!active){drawFn(g);return;}
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const q of pts){if(q.x<minX)minX=q.x;if(q.x>maxX)maxX=q.x;if(q.y<minY)minY=q.y;if(q.y>maxY)maxY=q.y;}
    minX-=pad;minY-=pad;maxX+=pad;maxY+=pad;
    const bw=maxX-minX,bh=maxY-minY;
    if(!(bw>0&&bh>0)||!Number.isFinite(bw+bh)){drawFn(g);return;}
    if(!tintBuf){
      if(!Y.platform.wx&&typeof G.document?.createElement!=='function'){drawFn(g);return;}
      try{tintBuf=Y.platform.createCanvas();tintBuf.width=256;tintBuf.height=256;}catch(_){drawFn(g);return;}
    }
    const tctx=tintBuf.getContext('2d');
    if(!tctx?.clearRect){drawFn(g);return;}
    const res=Math.min(208,252/Math.max(bw,bh,.2));
    const pw=Math.max(2,Math.min(256,Math.ceil(bw*res))),ph=Math.max(2,Math.min(256,Math.ceil(bh*res)));
    tctx.setTransform?.(1,0,0,1,0,0);
    tctx.clearRect(0,0,tintBuf._w||256,tintBuf._h||256);
    tintBuf._w=pw;tintBuf._h=ph;
    tctx.save();
    tctx.scale(res,res);tctx.translate(-minX,-minY);
    if('imageSmoothingEnabled' in tctx)tctx.imageSmoothingEnabled=true;
    if('imageSmoothingQuality' in tctx)tctx.imageSmoothingQuality=isWeb()?'medium':'high';
    drawFn(tctx);
    tctx.restore();
    tctx.save();
    tctx.globalCompositeOperation='source-atop';
    tctx.fillStyle='rgba(10,22,48,.18)';
    tctx.fillRect(0,0,pw,ph);
    tctx.restore();
    g.drawImage(tintBuf,0,0,pw,ph,minX,minY,bw,bh);
  }
  // Waistband / pelvis anchor so articulated side-view shorts never split open at the hip.
  function sidePelvisCap(g,asset,meta,art,hip,angle,unit){
    const [x,y,w,height]=meta.parts.hips;
    const sh=Math.round(height*.56),dw=unit*.375*art.waist,dh=unit*.175;
    g.save();g.translate(hip.x,hip.y+unit*.018);g.rotate(angle*.58);
    g.beginPath();
    g.moveTo(-dw*.48,-dh*.52);g.lineTo(dw*.48,-dh*.52);
    g.lineTo(dw*.45,dh*.28);g.quadraticCurveTo(0,dh*.54,-dw*.45,dh*.28);
    g.closePath();g.clip();
    g.drawImage(asset,x,y,w,sh,-dw/2,-dh*.52,dw,dh);
    g.restore();
  }
  // The atlas shows both trouser legs from the front. In side view each half
  // needs its own hip-to-knee axis while the player steps or crouches.
  function sideShortsLeg(g,asset,meta,art,h,k,index){
    const [x,y,w,height]=meta.parts.hips;
    const half=Math.floor(w/2),sx=index?x:x+half,sw=index?half:w-half;
    const top=mid(h,k,-.085),cuff=mid(h,k,.49);
    const dx=cuff.x-top.x,dy=cuff.y-top.y;
    const width=h.k*.22*art.limb;
    g.save();g.translate(top.x,top.y);g.rotate(Math.atan2(-dx,dy));
    g.drawImage(asset,sx,y,sw,height,-width/2,0,width,Math.hypot(dx,dy));g.restore();
  }
  // The atlas contains resting sleeves as well as the movable pair. Cut at
  // the armhole, then fit the chest and hem to different projected widths.
  const insetShirts=new Set(['lingfeng','canglan','xiaohong','ranran','dingding','xingxing',
    'pupil','linyu','muqiu','xiaoguan','forge','prism','tide','vibe','luna','tempest']);
  function jersey(g,asset,rect,id,x,y,width,height,angle,bank,lit){
    const inset=insetShirts.has(id),span=inset?.32:.473;
    const tail=HORIZ_HAND.has(id)?.15:.02;
    const w=width/(span*2);
    g.save();g.translate(x,y);g.rotate(angle);g.scale(w,height);
    // The garment moves with the shoulder line, while its centre stays pinned
    // to the spine. Keep a small overlap at the waist in deep lunges.
    if(bank)g.transform(1,Y.clamp(bank/height,-.22,.22),0,1,0,0);
    g.beginPath();
    g.moveTo(-.18,-.47);g.lineTo(.18,-.47);
    g.quadraticCurveTo(span,-.409,span,-.31);g.lineTo(span,tail);
    g.lineTo(.505,tail+.09);g.lineTo(.505,.51);g.lineTo(-.505,.51);
    g.lineTo(-.505,tail+.09);g.lineTo(-span,tail);g.lineTo(-span,-.31);
    g.quadraticCurveTo(-span,-.409,-.18,-.47);g.closePath();g.clip();
    g.drawImage(asset,...rect,-.5,-.5,1,1);
    if(lit){
      // Soft bounce on the fabric, fading out before the silhouette.
      const light=g.createLinearGradient(-span*.86,0,span*.86,0);
      light.addColorStop(0,'rgba(255,247,218,0)');light.addColorStop(.26,'rgba(255,248,220,.14)');
      light.addColorStop(.52,'rgba(255,248,220,0)');light.addColorStop(.85,'rgba(14,18,55,.14)');
      light.addColorStop(1,'rgba(14,18,55,0)');
      g.fillStyle=light;g.fillRect(-span*.86,-.32,span*1.72,.77);
      const shade=g.createRadialGradient(0,-.46,0,0,-.46,.19);
      shade.addColorStop(0,'rgba(49,17,32,.4)');shade.addColorStop(1,'rgba(49,17,32,0)');
      g.fillStyle=shade;g.fillRect(-.19,-.46,.38,.19);
    }
    g.restore();
  }
  function fittedHips(g,asset,meta,P,art,dive){
    const {waist,hem}=P,center=mid(...hem),dx=center.x-waist.x,dy=Y.lerp(Math.max(waist.k*.12,center.y-waist.y),center.y-waist.y,dive);
    const limit=.55+dive*1.16,angle=Y.clamp(Math.atan2(-dx,dy),-limit,limit),sin=Math.sin(angle),cos=Math.cos(angle);
    const height=Math.max(waist.k*.24,dy*cos-dx*sin+waist.k*.055);
    const edge=Math.max(...hem.map(q=>Math.abs((q.x-waist.x)*cos+(q.y-waist.y)*sin)));
    const width=Math.max(waist.k*.415*Y.clamp(art.waist,.87,1.3),(edge+waist.k*.085*art.limb)*2.08);
    part(g,asset,meta,'hips',waist.x-sin*height/2,waist.y+cos*height/2,width,height,angle);
  }
  // Contextual painted-style athletic free hand for 2D side view (replaces oversized racket fist).
  function drawFreeHand(g,e,w,look,opt,skin,unit,limb){
    const ang=Math.atan2(w.y-e.y,w.x-e.x),s=unit*.059*limb,mood=opt.mood||'play';
    const ink='#2c1d24',shade=Y.shade(skin,.86),hi=Y.shade(skin,1.06);
    g.save();g.translate(w.x,w.y);g.rotate(ang);g.lineCap='round';g.lineJoin='round';
    const fill=g.createLinearGradient(-s*.4,-s*.6,s*1.2,s*.7);
    fill.addColorStop(0,hi);fill.addColorStop(.55,skin);fill.addColorStop(1,shade);
    g.fillStyle=fill;g.strokeStyle=ink;g.lineWidth=unit*.0065;
    if(mood==='fist'){
      g.beginPath();
      g.moveTo(-s*.45,-s*.52);g.quadraticCurveTo(s*.55,-s*.68,s*.92,-s*.22);
      g.quadraticCurveTo(s*1.02,s*.32,s*.58,s*.64);g.quadraticCurveTo(0,s*.76,-s*.48,s*.48);
      g.closePath();g.fill();g.stroke();
    }else if(opt.serveReady){
      // Delicate pinch holding the shuttlecock skirt.
      g.beginPath();
      g.moveTo(-s*.45,-s*.42);g.quadraticCurveTo(s*.25,-s*.58,s*1.05,-s*.22);
      g.quadraticCurveTo(s*1.24,-s*.06,s*1.02,s*.16);g.quadraticCurveTo(s*.68,s*.48,s*.12,s*.56);
      g.quadraticCurveTo(-s*.30,s*.58,-s*.48,s*.38);g.closePath();g.fill();g.stroke();
      g.strokeStyle=shade;g.lineWidth=unit*.006;
      g.beginPath();g.moveTo(s*.28,-s*.05);g.quadraticCurveTo(s*.65,s*.04,s*.86,s*.02);g.stroke();
    }else if(mood==='cheer'||mood==='happy'||mood==='wave'){
      // Open expressive balance/celebration hand.
      g.beginPath();
      g.moveTo(-s*.45,-s*.44);g.quadraticCurveTo(s*.15,-s*.72,s*.95,-s*.58);
      g.quadraticCurveTo(s*1.32,-s*.36,s*1.26,s*.04);g.quadraticCurveTo(s*1.16,s*.46,s*.52,s*.60);
      g.quadraticCurveTo(s*.05,s*.66,-s*.46,s*.42);g.closePath();g.fill();g.stroke();
      g.strokeStyle=shade;g.lineWidth=unit*.0055;
      g.beginPath();g.moveTo(s*.36,-s*.26);g.lineTo(s*.94,-s*.20);g.moveTo(s*.38,s*.06);g.lineTo(s*.98,s*.10);g.stroke();
    }
    g.restore();
  }
  // Subtle painted-style living expressions overlaid directly on the calibrated rig head.
  function drawFaceLife(g,id,look,x0,y0,w,h,hm,opt){
    const [,,,e1x,e1y,e2x,e2y,ew,eh,skin,flags]=hm;
    const mood=opt.mood||'play',t=opt.time||0,still=!!opt.still;
    const ink='#2a1922',girls=!!(flags&2),glasses=!!(flags&1);
    const eyes=[];
    if(e1x>0)eyes.push([x0+e1x*w,y0+e1y*h]);
    if(e2x>0)eyes.push([x0+e2x*w,y0+e2y*h]);
    // Keep eyelid masks strictly inside glasses lenses so frames stay crisp.
    const rx=ew*w*(glasses?.48:.56),ry=eh*h*(glasses?.49:.60);
    // 1) Warm cheek blush on happy / cheer / shy / peak exertion
    const warmMood=mood==='cheer'||mood==='happy'||mood==='smile'||mood==='fist'||mood==='shy';
    const exert=!warmMood&&(opt.smash||opt.diveWeight>.25||opt.strain>.3);
    if((warmMood||exert)&&eyes.length){
      const alpha=mood==='shy'?.36:warmMood?.24:.15;
      const col=mood==='shy'?'255,112,126':'255,128,120';
      for(const [ex,ey] of eyes){
        const cx=ex-(glasses?0:w*.015),cy=ey+eh*h*(girls?.88:.82),r=w*.095;
        const gr=g.createRadialGradient(cx,cy,0,cx,cy,r);
        gr.addColorStop(0,`rgba(${col},${alpha})`);gr.addColorStop(1,`rgba(${col},0)`);
        g.fillStyle=gr;g.beginPath();g.ellipse(cx,cy,r*1.12,r*.66,0,0,Math.PI*2);g.fill();
      }
    }
    // 2) Cheerful curved smiling eyes (^^) on victory / point cheer
    if(mood==='cheer'&&eyes.length){
      for(const [ex,ey] of eyes){
        g.save();
        g.fillStyle=skin;g.beginPath();g.ellipse(ex,ey,rx,ry,0,0,Math.PI*2);g.fill();
        if(glasses){g.fillStyle='rgba(215,240,255,.10)';g.fill();}
        g.strokeStyle=ink;g.lineCap='round';g.lineWidth=Math.max(.0045,w*(girls?.025:.021));
        g.beginPath();g.moveTo(ex-rx*.72,ey+ry*.16);g.quadraticCurveTo(ex,ey-ry*.66,ex+rx*.72,ey+ry*.16);g.stroke();
        g.restore();
      }
      return;
    }
    // 3) Natural periodic blink (paused during swings, dives, serves, strong emotes)
    const canBlink=!still&&!opt.focus&&!(opt.diveWeight>.05)&&!opt.serveReady&&mood!=='surprise'&&mood!=='angry';
    if(canBlink&&eyes.length){
      const period=4.15+(opt.idx?.73:0),phase=((t+(opt.idx?1.7:.4))%period+period)%period;
      if(phase<.15){
        const u=Math.sin(Math.PI*(phase/.15));
        if(u>.12){
          const lidH=ry*1.08*u;
          for(const [ex,ey] of eyes){
            g.save();
            g.beginPath();g.ellipse(ex,ey,rx*1.04,ry*1.08,0,0,Math.PI*2);g.clip();
            g.fillStyle=skin;g.fillRect(ex-rx*1.2,ey-ry*1.2,rx*2.4,lidH*2.20);
            if(glasses){g.fillStyle='rgba(215,240,255,.10)';g.fillRect(ex-rx*1.2,ey-ry*1.2,rx*2.4,lidH*2.20);}
            const ly=ey-ry*1.02+lidH*1.86;
            g.strokeStyle=ink;g.lineCap='round';g.lineWidth=Math.max(.0042,w*(girls?.023:.019));
            g.beginPath();g.moveTo(ex-rx*.80,ly-ry*.14*u);g.quadraticCurveTo(ex,ly+ry*.22*u,ex+rx*.80,ly-ry*.10*u);g.stroke();
            g.restore();
          }
        }
      }
    }
    // 4) Tired / low stamina droop + soft sweat drop
    const tired=mood==='tired'||(opt.tired||0)>.48;
    if(tired&&eyes.length){
      for(const [ex,ey] of eyes){
        g.save();
        g.beginPath();g.ellipse(ex,ey,rx,ry,0,0,Math.PI*2);g.clip();
        g.fillStyle=Y.tint(skin,.74);g.fillRect(ex-rx*1.1,ey-ry*1.1,rx*2.2,ry*.80);
        g.restore();
      }
      const bob=Math.sin(t*5.2)*h*.012;
      const sx=x0+(e1x>0?e1x-.16:.24)*w,sy=y0+(e2y-.11)*h+bob,sr=w*.036;
      g.save();
      g.fillStyle='rgba(148,228,255,.86)';g.strokeStyle='rgba(36,92,132,.72)';g.lineWidth=Math.max(.0035,w*.011);
      g.beginPath();g.moveTo(sx,sy-sr*1.45);
      g.bezierCurveTo(sx+sr*1.1,sy-sr*.15,sx+sr*.95,sy+sr*1.15,sx,sy+sr*1.15);
      g.bezierCurveTo(sx-sr*.95,sy+sr*1.15,sx-sr*1.1,sy-sr*.15,sx,sy-sr*1.45);
      g.closePath();g.fill();g.stroke();
      g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.arc(sx-sr*.24,sy+sr*.2,sr*.24,0,Math.PI*2);g.fill();
      g.restore();
    }
    // 5) Fierce athletic focus accent on heavy smash / dive / angry (non-glasses to keep frames crisp)
    if(!glasses&&(opt.smash||opt.diveWeight>.28||mood==='angry')&&eyes.length){
      g.save();
      g.strokeStyle=Y.tint(look.hairC||ink,.58);g.lineCap='round';g.lineWidth=Math.max(.0042,w*.017);
      for(let i=0;i<eyes.length;i++){
        const [ex,ey]=eyes[i],dir=i===0&&eyes.length>1?1:-1;
        g.beginPath();
        g.moveTo(ex-dir*rx*.82,ey-ry*1.28);
        g.lineTo(ex+dir*rx*.48,ey-ry*1.02);
        g.stroke();
      }
      g.restore();
    }
  }
  function drawRig(g,look,P,opt={}){
    if(!usable(look))return false;
    const entry=request(look,'rig');if(!entry?.ready)return false;
    const id=idOf(look),asset=entry.image,meta=info(look),side=!!opt.side;
    const art=Y.CharacterArt.profile(look),limb=art.limb,hip=mid(P.H1,P.H2),shoulder=mid(P.S1,P.S2),unit=shoulder.k;
    const hm=HEAD_METRICS[id];
    const headSkin=hm?hm[9]:look.skin;
    const flowBackHair=side&&hm&&!!(hm[10]&4);
    g.save();
    if('imageSmoothingEnabled' in g)g.imageSmoothingEnabled=true;
    if('imageSmoothingQuality' in g)g.imageSmoothingQuality=isWeb()&&!opt.showcase?'medium':'high';
    const bodyAngle=Math.atan2(hip.y-P.N.y,hip.x-P.N.x)-Math.PI/2;
    const dive=opt.diveWeight||0;
    const chestTurn=Math.sin(opt.chestYaw||0);
    const pitch=side?Y.clamp(-(opt.gazeY||0)*.16,-.22,.18):0;
    const focusTilt=opt.focus?.032:0;
    const breatheNod=side&&!opt.focus&&!dive?Math.sin((opt.time||0)*2.8+(opt.idx||0))*.014:0;
    const headRot=side
      ? Y.clamp(bodyAngle*(.22+.24*dive)+pitch+focusTilt+breatheNod,-.26-.28*dive,.25+.28*dive)
      : Y.clamp(bodyAngle*.24+(opt.torsoYaw||0)*.08+focusTilt,-.22,.22);
    const pivotX=P.N.x+(P.hd.x-P.N.x)*(side?.29:.53)+(side?.019*unit:0);
    const pivotY=P.N.y-unit*(side?.058:.029)*(1-.72*dive);
    const drawHair=()=>{
      if(!meta.hair)return;
      if(side&&!flowBackHair)return;
      const hair=image(look,'hair');
      if(!hair)return;
      if(side){
        const h=meta.hairHeight*unit*.78,w=h*meta.hair[0]/meta.hair[1]*(opt.back?.92:.82);
        const sway=Y.clamp(-(opt.spring?.[0]||0)*.24-dive*.34,-.34,.36)+Math.sin((opt.time||0)*3.1+(opt.idx||0))*.024;
        g.save();g.translate(pivotX,pivotY);g.rotate(headRot);
        g.translate(opt.back?0:-unit*.042,-unit*.174);
        g.rotate((bodyAngle-headRot)*.30+sway);
        g.drawImage(hair,-w*(opt.back?.50:.56),-h*.14,w,h);g.restore();
      }else{
        const h=meta.hairHeight*unit*.90,w=h*meta.hair[0]/meta.hair[1];
        const swing=Y.clamp((opt.vz||0)*.045,-.25,.25)+Math.sin((opt.time||0)*3.1)*.022;
        g.save();g.translate(pivotX,pivotY-unit*.21);g.rotate(headRot*.6+swing);
        g.drawImage(hair,-w/2,-unit*.133,w,h);g.restore();
      }
    };
    if(!opt.back&&!side)drawHair();
    const skirt=look.dress||look.skirt||art.detail==='bow'||art.detail==='star';
    const sleeveless=!!(look.tank||look.dress);
    const lit=opt.quality!==0,stockings=look.stockings;
    const cuff=cuffStarts[id];
    const drawLegBones=(ctx,h,k,f,index)=>{
      const roll=opt.footRoll?.[index]||0,lateral=!!opt.lateralShoes;
      const useSide=side||lateral;
      const toe=Y.clamp((f.x-k.x)/(Math.abs(f.y-k.y)+unit*.18)*.28,-.22,.22);
      const angle=useSide?toe*.42+roll*.45:toe*.50;
      // Side view stores a sole pivot. Rotate the heel around the ball of the
      // foot, moving the ankle and sock with it instead of sliding the shoe.
      const footK=f.k*(.75+.25*limb);
      const shoeHeight=(useSide?.157:.183)*footK,shoeWidth=(useSide?.274:.155)*footK;
      const rise=side?Math.sin(angle)*shoeWidth*.32:0;
      const cy=side?f.y-shoeHeight*.48-rise:f.y+f.k*.12-shoeHeight*.49;
      const cx=f.x+(side?.045*footK:lateral?toe*.05*f.k:0);
      const ankle=side?{...f,x:cx-shoeWidth*.17+angle*.044*footK,y:cy-shoeHeight*.12-rise*.48}:f;
      limbSurface(ctx,h,k,ankle,false,limb,stockings||headSkin,lit);
      if(!stockings&&!(look.marketTier>=0&&look.marketTier<2)){
        const sock=id==='forge'?.49:id==='prism'||id==='vibe'||id==='tengzong'?.66:.78;
        fabric(ctx,asset,meta,id,'calf',k,ankle,(id==='forge'?.13:.108)*limb,sock,1,sock,.995);
      }
      if(id==='vibe')fabric(ctx,asset,meta,id,'thigh',h,k,.151*limb,.70,.88,.7,.87);
      if(!opt.shoe)part(ctx,asset,meta,useSide?'shoeSide':'shoe',cx,cy,shoeWidth,shoeHeight,angle,false,id);
    };
    const drawForearm=(ctx,{e,w,main})=>{
      if(cuff)fabric(ctx,asset,meta,id,'forearm',e,w,(id==='forge'?.132:.10)*limb,cuff,.96,cuff,.96);
      if(!main){
        if(opt.serveReady||['cheer','happy','wave','fist'].includes(opt.mood))drawFreeHand(ctx,e,w,look,opt,headSkin,unit,limb);
        else{
          const k=w.k*limb;
          ctx.save();ctx.translate(w.x,w.y);ctx.scale(k,k);
          Y.CharacterArt.hand(ctx,[(e.x-w.x)/k,(e.y-w.y)/k],[0,0],look,'relaxed');
          ctx.restore();
        }
      }
    };
    const drawArmBones=(ctx,a)=>{
      const {s,e,w}=a,away=!side&&w.d>e.d+.035;
      limbSurface(ctx,s,e,w,true,limb,headSkin,lit,away?()=>drawForearm(ctx,a):null);
      const end=sleeveEnds[id];
      if(end)fabric(ctx,asset,meta,id,'upperArm',s,e,.155*art.shoulder,0,end,0,end*.98);
      if(!away)drawForearm(ctx,a);
    };
    const arms=[{s:P.S1,e:P.E,w:P.W,main:true},{s:P.S2,e:P.E2,w:P.W2,main:false}];
    const legs=[{h:P.H1,k:P.K1,f:P.F1,index:0},{h:P.H2,k:P.K2,f:P.F2,index:1}].sort((a,b)=>(b.k.d||0)-(a.k.d||0));
    const isBehind=a=>side?!a.main:a.e.d*.72+a.w.d*.28>shoulder.d;
    // 1) Rear leg + rear shorts + rear arm (clean uniform shading on far limbs)
    for(const l of legs){
      const rear=side&&l.index===1;
      if(!rear&&side&&!skirt)sidePelvisCap(g,asset,meta,art,hip,bodyAngle,unit);
      drawShadedGroup(g,[l.h,l.k,l.f],.28*unit,ctx=>drawLegBones(ctx,l.h,l.k,l.f,l.index),rear&&!!opt.quality);
      if(opt.shoe)opt.shoe(l.index);
      if(side&&!skirt)sideShortsLeg(g,asset,meta,art,l.h,l.k,l.index);
    }
    if(!opt.back&&side)drawHair();
    if(id==='tempest'&&Y.TempestArt&&!opt.back){
      Y.TempestArt.scarf(g,P.N,unit,opt.time||0,opt.vx||0,opt.vy||0,side,opt.dir||1);
    }
    if(opt.racketBehind&&opt.drawRacket)opt.drawRacket();
    for(const a of arms)if(isBehind(a)){
      drawShadedGroup(g,[a.s,a.e,a.w],.24*unit,ctx=>drawArmBones(ctx,a),side&&!!opt.quality);
    }
    // 2) Hips (skirts / 3D) + Torso + Compact Neck
    const bodyHeight=Math.hypot(hip.x-P.N.x,hip.y-P.N.y)+unit*.035;
    const bodyCenter=mid(P.N,hip);bodyCenter.y+=unit*.018;
    const facing=side?.84+.12*Math.abs(chestTurn):
      Y.clamp(Math.abs(P.S1.x-P.S2.x)/(unit*.43*.78*art.shoulder),.74,1.04);
    const width=unit*(sleeveless?.391:.411)*(.84*art.shoulder+.16*art.waist)*facing;
    if(P.waist)fittedHips(g,asset,meta,P,art,dive);
    else if(skirt||!side)fittedHips(g,asset,meta,{waist:mid(hip,shoulder,.15),hem:[mid(P.H1,P.K1,.52),mid(P.H2,P.K2,.52)]},art,dive);
    const neckWidth=unit*.098*Y.clamp(art.shoulder,.93,1.15);
    const neck=g.createLinearGradient(pivotX,pivotY,pivotX,P.N.y+unit*.07);
    neck.addColorStop(0,Y.shade(headSkin,.72));neck.addColorStop(.68,headSkin);neck.addColorStop(1,Y.shade(headSkin,.95));
    g.save();g.lineCap='round';
    g.beginPath();g.moveTo(P.N.x,P.N.y+unit*.069);g.lineTo(pivotX,pivotY-unit*.017);
    g.strokeStyle='#4d2b2b';g.lineWidth=neckWidth+.010*unit;g.stroke();
    g.strokeStyle=neck;g.lineWidth=neckWidth;g.stroke();g.restore();
    const shirt=opt.back?'torsoBack':'torso',shirtX=bodyCenter.x+(side?.013*unit*chestTurn:0);
    const bank=side?0:(P.S1.y-P.S2.y)*Math.sign(P.S1.x-P.S2.x);
    jersey(g,asset,partRect(meta,id,shirt),id,shirtX,bodyCenter.y,width,bodyHeight,bodyAngle,bank,lit);
    if(opt.back)drawHair();
    if(id==='tempest'&&Y.TempestArt&&opt.back){
      Y.TempestArt.scarf(g,P.N,unit,opt.time||0,opt.vx||0,opt.vy||0,side,opt.dir||1);
    }
    // 3) A single jaw pivot in both views. Long hair, hats and bows are
    // outside the measured skull and do not make the face itself smaller.
    const headName=opt.back?'headBack':'head',rect=partRect(meta,id,headName);
    const skull=unit*(id==='pupil'?.39:.351)*Y.CharacterArt.headScale(look)*(.7+.3*art.head);
    if(!opt.back&&hm){
      const [neckX,neckY,skullH]=hm;
      const headHeight=skull/skullH,headWidth=headHeight*rect[2]/rect[3];
      const reverse=SIDE_MIRROR_HEAD.has(id),mirror=side&&reverse;
      const x0=-(reverse&&!side?1-neckX:neckX)*headWidth,y0=-neckY*headHeight;
      g.save();g.translate(pivotX,pivotY);g.rotate(headRot);
      if(mirror){
        g.save();g.translate(x0+headWidth,y0);g.scale(-1,1);
        g.drawImage(asset,...rect,0,0,headWidth,headHeight);g.restore();
      }else g.drawImage(asset,...rect,x0,y0,headWidth,headHeight);
      if(opt.courtProfile)drawFaceLife(g,id,look,x0,y0,headWidth,headHeight,hm,opt);
      g.restore();
    }else{
      const headHeight=skull/(hm?.[2]||.95);
      g.save();g.translate(pivotX,pivotY);g.rotate(headRot);
      part(g,asset,meta,headName,0,headHeight*(.5-(hm?.[1]||.91)),headHeight*rect[2]/rect[3],headHeight,0,false,id);
      g.restore();
    }
    // 4) Front arm & racket
    for(const a of arms)if(!isBehind(a))drawArmBones(g,a);
    if(!opt.racketBehind&&opt.drawRacket)opt.drawRacket();
    g.restore();
    return true;
  }
  function grip(g,look,W,R,side=false){
    const id=idOf(look),asset=image(look,'rig'),meta=info(look);if(!asset||!meta?.parts)return;
    const horiz=HORIZ_HAND.has(id);
    g.save();if('imageSmoothingQuality' in g)g.imageSmoothingQuality=isWeb()?'medium':'high';
    const angle=Math.atan2(R.y-W.y,R.x-W.x)+(horiz?0:Math.PI/2);
    const shortS=.096*W.k,longS=.128*W.k;
    part(g,asset,meta,'hand',W.x,W.y,horiz?longS:shortS,horiz?shortS:longS,angle,false,id);g.restore();
  }
  const screen2D=P=>Object.fromEntries(Object.entries(P).filter(([,v])=>Array.isArray(v)&&v.length===2).map(([key,v])=>[key,{x:v[0],y:-v[1],k:1,d:key.endsWith('2')?1:0}]));
  function rig2D(g,look,P,opt={}){const points=screen2D(P);points.S1=points.S;g.save();g.scale(1,-1);const ok=drawRig(g,look,points,{side:true,diveWeight:P.diveWeight||0,chestYaw:P.chestYaw,footRoll:P.footRoll,...opt});g.restore();return ok;}
  function grip2D(g,look,P){const r=Y.racketHead(P);g.save();g.scale(1,-1);grip(g,look,{x:P.W[0],y:-P.W[1],k:1},{x:r[0],y:-r[1]},true);g.restore();}
  function head(g,look,back=false){
    if(!ready(look,'rig'))return false;
    const id=idOf(look),asset=image(look,'rig'),meta=info(look),name=back?'headBack':'head',rect=partRect(meta,id,name);if(!asset||!rect)return false;
    part(g,asset,meta,name,0,-.08,2.47*rect[2]/rect[3],2.47,0,false,id);return true;
  }
  Y.CharacterSprites={revision:data.revision,data,idOf,info,url,image,ready,watch,load,avatar,figure,drawRig,grip,rig2D,grip2D,head,onLoad:null,
    warm(ids,kinds=['portrait'],{concurrency=3,pauseIf=null}={}){
      const queue=[];
      for(const id of ids||[]){
        const meta=metaOf(id);if(!meta)continue;
        for(const kind of kinds){
          if((kind==='hair'||kind==='expression'||kind==='idle')&&!meta[kind])continue;
          const key=idOf(id)+'/'+kind;
          if(!cache.get(key)?.ready)queue.push([id,kind]);
        }
      }
      let idx=0,active=0,stopped=false;
      const pump=()=>{
        if(stopped)return;
        if(pauseIf?.()){setTimeout(pump,250);return;}
        while(active<concurrency&&idx<queue.length){
          const [id,kind]=queue[idx++];
          const entry=request(id,kind,'low');
          if(!entry||entry.ready){continue;}
          active++;
          entry.promise.finally(()=>{active--;if(!stopped)setTimeout(pump,0);});
        }
      };
      if(queue.length)setTimeout(pump,0);
      return ()=>{stopped=true;};
    },
    clear(){const entries=[...cache.values()];cache.clear();for(const entry of entries)entry.cancel?.();if(tintBuf){try{tintBuf.width=0;tintBuf.height=0;}catch(_){}tintBuf=null;}},stats(){return{images:cache.size,loaded:[...cache.values()].filter(e=>e.ready).length,pending:[...cache.values()].filter(e=>!e.ready&&!e.failed).length,
      byKind:Object.fromEntries(['portrait','avatar','rig','hair','expression','idle'].map(kind=>[kind,[...cache].filter(([key,e])=>key.endsWith('/'+kind)&&e.ready).length]))};}};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
