'use strict';
module.exports=function install(UI,C,PAD){
 const P=UI.prototype,old={result:P.result,scrollArea:P.scrollArea};
 P.collection=function(){const a=this.app,Y=this.YY,J=Y.Journey,W=this.W,H=this.H,group=a.collectionGroup||'first',all=J.catalog(),badges=all.filter(b=>b.group===group),selected=all.find(b=>b.id===a.collectionPick&&b.group===group)||badges.find(b=>!J.has(b.id))||badges[0];
  this.header('球馆藏册','',()=>a.show(a.collectionBack||'battle'));this.button('collection-legacy','荣誉称号',this.capL-104,12,98,33,()=>{a.challengeBack='collection';a.challengeLevel='titles';a.show('challenges');},{size:11,icon:'trophy'});
  const rail=Math.min(240,W*.30),x=PAD+rail+14,w=W-PAD-x;this.card(PAD,65,rail,H-81,{stroke:this.alpha(C.gold,.4)});
  const count=all.filter(b=>J.has(b.id)).length;this.text('印记  '+count+' / '+all.length,PAD+16,89,16,C.gold,900);const eq=Y.AIChallenge.equipped();this.text('佩戴 · '+(eq?.name||'未佩戴称号'),PAD+16,115,11,C.sub,600,'left',rail-32);
  if(selected){const tone=J.groups.find(g=>g.id===selected.group),p=J.progress(selected),has=J.has(selected.id);this.collectionSeal(selected,PAD+rail/2,161,28,has);
   this.text(selected.name,PAD+rail/2,207,19,C.text,900,'center',rail-28);this.wrap(selected.desc,PAD+15,235,rail-30,12,C.sub,19,3);this.text('进度 '+p.current+' / '+p.total,PAD+16,H-115,11,tone.color,700);
   const by=H-78;this.button('collection-track',J.data.tracked===selected.id?'取消追踪':'追踪目标',PAD+12,by,(rail-32)/2,36,()=>a.trackAchievement(J.data.tracked===selected.id?null:'journey-'+selected.id),{size:11,selected:J.data.tracked===selected.id,disabled:has&&J.data.tracked!==selected.id});
   this.button('collection-equip',selected.title?(eq?.id==='journey-'+selected.id?'卸下称号':'佩戴称号'):'纪念印记',PAD+20+(rail-32)/2,by,(rail-32)/2,36,()=>Y.AIChallenge.equip(eq?.id==='journey-'+selected.id?null:'journey-'+selected.id),{size:11,disabled:!has||!selected.title,primary:has&&!!selected.title});
  }
  this.seg('collection-group',x,65,w,35,J.groups.map(g=>[g.id,g.name]),group,id=>{a.collectionGroup=id;this.scroll['collection-grid']=0;},{size:11});
  const cols=w>520?3:2,gap=9,cw=(w-8-gap*(cols-1))/cols,rh=119;
  this.scrollArea('collection-grid',x,112,w-5,H-128,Math.ceil(badges.length/cols)*rh,y=>badges.forEach((b,i)=>{
   const bx=x+i%cols*(cw+gap),by=y+Math.floor(i/cols)*rh,has=J.has(b.id),p=J.progress(b);this.button('badge-'+b.id,'',bx,by,cw,rh-9,()=>a.collectionPick=b.id,{selected:selected?.id===b.id,color:J.groups.find(g=>g.id===group).color});
   this.collectionSeal(b,bx+27,by+29,18,has);this.text(b.name,bx+51,by+24,13,has?C.text:C.sub,800,'left',cw-62);this.text(has?'已获得':p.current+' / '+p.total,bx+51,by+45,10,has?C.green:C.dim,600,'left',cw-62);
   if(b.title)this.text('称号 · '+b.title,bx+12,by+73,11,has?C.gold:C.dim,600,'left',cw-24);this.rect(bx+12,by+94,cw-24,3,C.hair,2);if(p.current)this.rect(bx+12,by+94,(cw-24)*p.current/p.total,3,C.gold,2);
  }));
 };
 P.scrollArea=function(id,...args){const result=old.scrollArea.call(this,id,...args);if(id==='collection-grid')for(const b of this.buttons)if(b.h>0&&b.h<28){b.disabled=true;b.h=0;}return result;};
 P.collectionSeal=function(b,x,y,r,has){const group=this.YY.Journey.groups.find(g=>g.id===b.group),col=has?group.color:C.dim,g=this.g;
  g.save();g.translate(x,y);g.strokeStyle=col;g.fillStyle=this.alpha(col,has?.16:.04);g.lineWidth=has?2:1;g.beginPath();const n={first:8,touch:6,explore:4,rival:5,hero:10}[b.group];for(let i=0;i<n;i++){const a=i*Math.PI*2/n-Math.PI/2,xx=Math.cos(a)*r,yy=Math.sin(a)*r;i?g.lineTo(xx,yy):g.moveTo(xx,yy);}g.closePath();g.fill();g.stroke();if(b.hero&&has)this.roundPortrait(b.hero,0,0,r*.73,this.YY.lookOf(b.hero).shirt);else this.icon(has?group.icon:'lock',0,0,r*.95,col);g.restore();
 };
 P.result=function(){old.result.call(this);const a=this.app,r=a.result;if(a.mode!=='ai'||a.match?.courtMode==='3d'||a.match?.tournament)return;
  const b=this.buttons.find(b=>b.id==='result-challenges');if(b)b.onClick=()=>a.openCollection('result');
  const fresh=r?.challenge?.journey?.fresh||[],track=this.YY.Journey.badge(this.YY.Journey.data.tracked);
  let msg=fresh.length?'新印记 · '+fresh.map(b=>b.name).join(' / '):track?(()=>{const p=this.YY.Journey.progress(track);return '追踪 · '+track.name+' '+p.current+'/'+p.total;})():'';
  const ww=Math.min(650,this.W-PAD*2);if(msg)this.text(msg,this.W/2,this.H-77,11,C.gold,700,'center',ww);
 };
};
