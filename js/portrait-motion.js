/* Idle acting for the painted portraits. The on-court skeleton has its own poses. */
(function (G) {
  'use strict';
  const Y=G.YY, radians=Math.PI/180;
  // Duration, acting cue, torso, head, upper arm, forearm, wrist (degrees).
  // Held books and two-handed grips stay together. The planted arm of the
  // crossed-arm/low-racket poses limits how far the torso can turn.
  const acting={
    bobo:     [7.4,'study',-.85, 3.3],
    canglan:  [7.3,'look',  .48,-3.6],
    tide:     [7.2,'look',  .50,-3.5],
    luna:     [7.3,'look',  .78, 3.5],
    dingding: [6.5,'offer',-.75,-3.5, 2.4,-8, -7],
    forge:    [6.8,'offer',-.7,-3.0, 0.9,-1.2,-0.9],
    dong:     [8.0,'study', .85, 3.8],
    guoge:    [7.0,'ready', .85,-3.7, 2.8, 4, -6],
    houzi:    [6.5,'offer', .95, 4.3, 3.3,10,  6],
    laochen:  [8.3,'study',-.78, 3.8],
    lingfeng: [6.2,'ready',-.85,-3.4,-3.4,-9, -8],
    tempest:  [6.0,'ready',-.88,-3.5,-3.4,-9, -8],
    linyu:    [7.2,'offer',-.48,-3.5,-2.1,-7,-10],
    lu:       [7.5,'study',-.82, 3.4],
    mage:     [7.8,'look',  .83,-3.2],
    miaomiao: [6.7,'ready',-.9, -3.6,-3.1,-9, -7],
    muqiu:    [7.6,'ready', .83, 3.6,-2.6,-6,-10],
    nan:      [8.2,'study', .78,-4.1],
    pupil:    [6.3,'offer',-.85,-4.0,-2.5,-7, -6],
    ranran:   [6.9,'offer',-.65,-3.5,-1.6,-6,  5],
    vibe:     [6.8,'offer',-.65,-3.5,-1.6,-6,  5],
    ruibao:   [7.8,'study', .92, 3.6],
    sun:      [7.0,'ready',-.72,-3.3,-2.7,-6, -5],
    tianchu:  [7.9,'study', .24, 4.3],
    tengzong: [6.4,'offer',-.85,-3.8,-2.8,-8, -9],
    xiaoguan: [7.7,'ready', .80, 3.9, 2.2, 5,  6],
    xiaohong: [7.8,'study',-.82, 4.1],
    prism:    [7.4,'study',-.88, 3.8],
    xingxing: [7.5,'look',  .80, 3.6],
    zhu:      [7.6,'offer',-.96,-3.2,-2.0,-8, -7],
    zhuzhu:   [6.8,'brush', .96,-3.3, 4.8,19, -9],
  };
  const wide=new Set(['canglan','houzi','lingfeng','tempest','miaomiao','muqiu','sun','tianchu','xiaoguan','tengzong','forge','prism','tide','luna','vibe']);
  const frameSize=([w,h],id)=>[w+2*h*(wide.has(id) ? .17 : .062),h*1.018];
  const cycleSeconds=id=>acting[id]?.[0]||7;
  const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  // Each beat has an arrival, a held pose and a release. Long quiet intervals
  // let an eye movement read before the head and the hand follow it.
  function beat(t,start,arrival,leave,end){
    return ease((t-start)/(arrival-start))*(1-ease((t-leave)/(end-leave)));
  }
  function angles(profile,t){
    const [,cue,spine,neck,shoulder=0,elbow=0,wrist=0]=profile;
    const inhale=beat(t,.045,.215,.23,.47)+.67*beat(t,.59,.72,.75,.92);
    const glance=beat(t,.12,.25,.36,.53),lift=beat(t,.42,.55,.67,.86);
    const head=neck*(glance-.58*lift+.13*inhale);
    const torso=spine*(.42*inhale-.30*glance+.95*lift);
    if(cue==='brush'){
      // Look down the brush, open the elbow, describe a short hook from the
      // wrist, look up and let the brush come to rest before the next breath.
      const reach=beat(t,.245,.432,.50,.766),finish=beat(t,.49,.59,.64,.77);
      return [torso,head,
        shoulder*(reach-.24*beat(t,.15,.224,.235,.31)),
        elbow*(beat(t,.285,.469,.528,.75)-.10*finish),
        wrist*(beat(t,.325,.48,.50,.608)-.75*beat(t,.518,.604,.66,.794))];
    }
    if(cue==='study'||cue==='look')return [torso,head];
    const prepare=beat(t,.125,.23,.242,.355);
    const hold=cue==='offer' ? .605 : .52;
    return [torso,head,
      shoulder*(beat(t,.243,.399,hold,.79)-.23*prepare),
      elbow*(beat(t,.273,.441,hold+.025,.77)-.12*prepare),
      wrist*(beat(t,.312,.477,hold+.052,.81)-.35*beat(t,.62,.704,.73,.845))];
  }

  const gestures={ line:[.9,2.5,0,-3,0], nod:[1.4,7,0,0,0], turn:[-2,-9,-1,1,0],
    startle:[-4,-7,-1,5,2], bow:[3.5,10,0,4,0], laugh:[-2,-6,1,-6,3],
    reach:[2,-3,5,-15,8], arrive:[4,-4,3,6,-4], brace:[-3,4,-2,5,0], still:[0,0,0,0,0] };
  function storyAngles(cue,profile){
    const pose=gestures[cue.gesture]||gestures.line;
    const t=Number.isFinite(cue.age)?cue.age:0, quick=cue.gesture==='startle'||cue.gesture==='nod';
    const hold=beat(t,0,quick?.16:.38,quick?.27:.75,quick?.68:1.32);
    const bounce=cue.gesture==='laugh'?.72+.28*Math.cos(t*22):1;
    const direction=cue.facing||1;
    return pose.map((angle,i)=>{
      const sign=i<2?direction:Math.sign(profile[i+2]||1);
      return angle*hold*bounce*sign;
    });
  }

  // A rotation followed by a translation. No skin weights or per-axis scales:
  // parent and child share the same joint in every pose including the loop seam.
  const identity=[1,0,0,0];
  function about(parent,pivot,degrees){
    const [a,b,x,y]=parent,[px,py]=pivot;
    const c=Math.cos(degrees*radians),s=Math.sin(degrees*radians);
    const u=a*c-b*s,v=b*c+a*s;
    return [u,v,x+(a-u)*px+(v-b)*py,y+(b-v)*px+(a-u)*py];
  }
  function place(g,matrix){
    const [a,b,x,y]=matrix;
    g.transform(a,b,-b,a,x,y);
  }
  function face(g,id,sheet,rect,t,cue){
    if(!sheet||!rect)return;
    const [x,y,w,h]=rect,alpha=g.globalAlpha,brush=id==='zhuzhu';
    const playful=brush||['ranran','vibe','pupil','houzi','ruibao','xingxing','forge','tengzong'].includes(id),story=cue?.gesture?cue:null;
    const glance=story?(['turn','bow','reach'].includes(story.gesture)?beat(story.age,.03,.2,.56,1.2):0):beat(t,.073,.133,.275,.373);
    const smile=story?(story.gesture==='laugh'?beat(story.age,.06,.25,.84,1.45):0):brush?beat(t,.458,.57,.71,.87):beat(t,.391,.51,.64,.81);
    const wink=!story&&playful?beat(t,.536,.565,.596,.638):0;
    const blink=story?(story.fixed?0:beat(t,.277,.29,.298,.316)):beat(t,.292,.311,.317,.345)+beat(t,.851,.869,.874,.902);
    function tile(i,opacity){
      if(opacity<=.002)return;
      g.globalAlpha=alpha*Math.min(1,opacity);
      g.drawImage(sheet,i*w,0,w,h,x,y,w,h);
    }
    tile(0,glance);tile(3,smile);tile(4,wink);
    tile(1,Math.min(1,blink*2));tile(2,Math.max(0,blink*2-1));
    g.globalAlpha=alpha;
  }
  function draw(g,id,portrait,size,x,y,w,h,time,expression,faceRect,atlas,rig,drawGear,cue){
    const [fw,fh]=frameSize(size,id),[iw,ih]=size;
    const profile=acting[id],seconds=Number.isFinite(time)?time:0;
    const period=cycleSeconds(id),t=((seconds%period)+period)%period/period;
    g.save();
    g.translate(x+(fw-iw)/2*w/fw,y+(fh-ih)*h/fh);
    g.scale(w/fw,h/fh);
    if(!profile||!atlas||!rig){
      g.drawImage(portrait,0,0,iw,ih);
      drawGear?.(g,portrait,null,[0,0,iw,ih,0,0]);
      face(g,id,expression,faceRect,t,cue);
    }else{
      const theta=cue?.gesture?storyAngles(cue,profile):angles(profile,t),p=rig.pivots;
      const torso=about(identity,p[0],theta[0]),head=about(torso,p[1],theta[1]);
      function piece(index,transform){
        const [sx,sy,pw,ph,dx,dy]=rig.layers[index];
        g.save();place(g,transform);
        g.drawImage(atlas,sx,sy,pw,ph,dx,dy,pw,ph);
        drawGear?.(g,atlas,index,rig.layers[index]);
        if(index===2)face(g,id,expression,faceRect,t,cue);
        g.restore();
      }
      piece(0,identity);piece(1,torso);
      if(p.length===5){
        const upper=about(torso,p[2],theta[2]),fore=about(upper,p[3],theta[3]),hand=about(fore,p[4],theta[4]);
        piece(3,upper);piece(4,fore);piece(5,hand);
      }
      piece(2,head);
    }
    g.restore();
  }
  Y.PortraitMotion={frameSize,cycleSeconds,draw};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
