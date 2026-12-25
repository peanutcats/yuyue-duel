'use strict';

// Coordinates are percentages of each cropped painted portrait, before the idle
// rig moves it. Each shoe has its own collar height (including raised heels).
const feet = {
  bobo:[13,37,90,53,94,90], canglan:[8,31,90,52,91,90],
  dingding:[19,40,90,55,89,90], dong:[13,39,90,55,90,90],
  guoge:[10,35,90,56,96,90], houzi:[19,38,90,57,85,90],
  laochen:[6,31,90,49,91,90], lingfeng:[17,34,90,45,75,89],
  linyu:[19,37,89,49,78,89], lu:[16,40,90,53,90,90],
  mage:[11,37,90,52,93,90], miaomiao:[0,16,89,38,66,89],
  muqiu:[0,27,88.5,41,78,88.5], nan:[10,37,90,55,94,90],
  pupil:[12,35,90,50,87,89], ranran:[0,31,90,41,82,91],
  ruibao:[15,40,91,55,95,91], sun:[14,35,90,54,79,90],
  tianchu:[0,21,90,36,68,90], xiaoguan:[32,62,91,46,77,83.5],
  tengzong:[28,45,90.5,54,73,90.5],
  xiaohong:[12,35,90,50,90,90], xingxing:[0,31,90,52,99,90],
  zhu:[10,27,90,40,68,90], zhuzhu:[24,34,94,45,61,93],
};

// Start of exposed shaft, centre of the head, and its two radii (fractions of height).
// Other paintings hold personal props, so their selected racket uses the stand.
const rackets = {
  canglan:[14,61,24.4,77,.053,.077], houzi:[76,32,88.2,14.2,.055,.077],
  lingfeng:[79.7,27.6,89,10.1,.054,.077], linyu:[19.1,63.5,11,79.4,.062,.095],
  miaomiao:[70.6,44.9,87.5,29.8,.052,.081], muqiu:[76.2,60.3,84.3,76.5,.057,.083],
  sun:[79.3,62.3,89.4,77.5,.052,.081], tianchu:[73.7,63.8,86.6,81.4,.049,.077],
  xiaoguan:[17.3,60.8,13,77.7,.048,.075], tengzong:[76.3,57.2,84.5,76.2,.043,.057],
};

const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));

function shoeMaterial(id,art,w,h) {
  const bounds=feet[id];
  if(!bounds)return null;
  const shoes=[0,3].map(i=>({left:w*bounds[i]/100,right:w*bounds[i+1]/100,top:h*bounds[i+2]/100}));
  const upper=rgb(art.upper[0]),accent=rgb(art.accent),sole=rgb(art.out);
  return {
    bounds:[Math.min(...shoes.map(s=>s.left)),Math.min(...shoes.map(s=>s.top)),Math.max(...shoes.map(s=>s.right)),h],
    color(x,y,r,g,b){
      const foot=x<shoes[0].right && y>=shoes[0].top ? shoes[0] : shoes[1];
      if(x<foot.left || x>=foot.right || y<foot.top)return null;
      if(y>h*.976)return sole;
      return Math.max(r,g,b)-Math.min(r,g,b)>28?accent:upper;
    },
  };
}

function racketMaterial(id,art,thread,w,h) {
  const reg=rackets[id];
  if(!reg)return null;
  const [sx,sy,cx,cy]=reg.slice(0,4).map((n,i)=>n*(i%2?h:w)/100);
  const rx=reg[4]*h,ry=reg[5]*h,len=Math.hypot(cx-sx,cy-sy),ux=(cx-sx)/len,uy=(cy-sy)/len;
  const frame=rgb(art.accent),edge=rgb(art.frame[0]),string=rgb(thread.color),shaft=rgb(art.shaft[1]);
  const pad=ry*1.2;
  return {
    bounds:[Math.min(sx-h*.012,cx-pad),Math.min(sy-h*.012,cy-pad),Math.max(sx+h*.012,cx+pad),Math.max(sy+h*.012,cy+pad)],
    color(x,y,r,g,b){
      const ax=x-cx,ay=y-cy,along=ax*ux+ay*uy,across=ay*ux-ax*uy;
      const radius=(along/ry)**2+(across/rx)**2;
      // The blue racket crosses the player's bare knee and sock in this painting.
      if(id==='canglan' && (r>g+15 && g>b+15 || along>0 && b>r+40 && radius<.72))return null;
      if(radius<=1.28)return radius<.72?string:radius<.96?frame:edge;
      if(along>=-len && along<0 && Math.abs(across)<h*.011)return shaft;
      return null;
    },
  };
}

// Prepare only the small material patches. The original soft alpha, outlines
// and painted shadows stay registered with their own hand or leg layer.
function tintPatch(Y,source,layer,material) {
  const [sx,sy,w,h,dx,dy]=layer,[l,t,r,b]=material.bounds;
  const x=Math.max(dx,Math.floor(l)),y=Math.max(dy,Math.floor(t));
  const pw=Math.min(dx+w,Math.ceil(r))-x,ph=Math.min(dy+h,Math.ceil(b))-y;
  if(pw<=0||ph<=0)return null;
  const cv=Y.platform.createCanvas();cv.width=pw;cv.height=ph;
  const g=cv.getContext('2d');
  g.drawImage(source,sx+x-dx,sy+y-dy,pw,ph,0,0,pw,ph);
  // Some low-memory canvas implementations cannot read back an image.
  // The painted idle can still play normally when a material is unavailable.
  let pixels;
  try { pixels=g.getImageData(0,0,pw,ph); } catch { return null; }
  if(!pixels?.data || typeof g.putImageData!=='function')return null;
  const p=pixels.data;
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3])continue;
    const color=material.color(x+(i/4)%pw,y+Math.floor(i/4/pw),p[i],p[i+1],p[i+2]);
    if(!color || p[i+3]<180){p[i+3]=0;continue;}
    const light=(p[i]*.30+p[i+1]*.59+p[i+2]*.11)/255;
    // Keep ink lines dark and the highlights of glossy uppers visible.
    for(let c=0;c<3;c++)p[i+c]=color[c]*(.23+.77*light)+22*light**4;
  }
  g.putImageData(pixels,0,0);
  return {cv,x,y};
}

function create(Y,id,gear) {
  const [w,h]=Y.CharacterSprites.info(id).portrait;
  const shoe=shoeMaterial(id,Y.GEAR_ART.shoe[gear.shoe],w,h);
  const racket=racketMaterial(id,Y.GEAR_ART.racket[gear.racket],Y.GEAR_ART.string[gear.string],w,h);
  const patches=new Map();
  let lastSource=null;
  return {
    useStand:!racket,
    drawLayer(g,source,index,layer){
      // When the idle atlas arrives it supersedes the still. Never use a patch
      // cropped from the previous image, even if both share a layer index.
      if(lastSource!==source){patches.clear();lastSource=source;}
      if(!patches.has(index)){
        const materials=[];
        if((index===0||index===null)&&shoe)materials.push(shoe);
        if(racket)materials.push(racket);
        patches.set(index,materials.map(m=>tintPatch(Y,source,layer,m)).filter(Boolean));
      }
      for(const {cv,x,y} of patches.get(index))g.drawImage(cv,x,y);
    },
  };
}

module.exports={create};
