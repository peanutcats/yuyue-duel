'use strict';
const {trophy}=require('./cup-art');

const winner=f=>f?.score?(f.score[0]>f.score[1]?f.a:f.b):null;

// The bracket uses official fixture order and leaves future live rounds open.
function bracketRounds(run,view){
  const grouped=run.format==='groups',offset=grouped?3:0,rounds=[];
  const played=view.rounds.concat(view.afterElimination);
  let seeds=run.entrants;
  if(grouped){
    const [a,b]=view.tables;
    seeds=run.results.length>=3?[a[0].id,b[1].id,b[0].id,a[1].id]:[null,null,null,null];
  }
  for(let depth=0;seeds.length>1;depth++){
    const existing=played[depth+offset],pairs=[];
    for(let i=0;i<seeds.length;i+=2)pairs.push(existing?.fixtures[i/2]||{a:seeds[i],b:seeds[i+1],score:null});
    rounds.push({name:view.stages[offset+depth],pairs});
    seeds=pairs.map(winner);
  }
  return rounds;
}

// 玩家路线：自己所在的对阵，以及淘汰自己之后一路走到底的那条线。
function heroPath(run,layers){
  const chain=new Set([run.hero]), on=new Set();
  layers.forEach((layer,d)=>layer.pairs.forEach((f,i)=>{
    if(chain.has(f.a)||chain.has(f.b)){on.add(d+':'+i);if(f.a)chain.add(f.a);if(f.b)chain.add(f.b);}
  }));
  return on;
}

function tree(ui,run,view,area,C){
  const g=ui.g,Y=ui.YY,{x,y,w,h}=area;
  const layers=bracketRounds(run,view),depth=layers.length-1,center=x+w/2;
  const short=['A组第一','B组第二','B组第一','A组第二'];
  const final=layers[depth].pairs[0],champ=winner(final),col=view.cup.color;
  const finalW=Math.min(122,w*.166), gap=Math.min(15,w*.017), sideW=(w-finalW)/2-gap;
  const headingY=y+13,fieldY=y+32,fieldH=h-40,mid=fieldY+fieldH/2;
  const progress=ui.P.web?.reducedMotion?.()?1:ui.enterProgress(0,.38);
  const sweep=ui.P.web?.reducedMotion?.()?2:ui.now-(ui.bracketEntered??ui.enterAt);
  const path=heroPath(run,layers),focus=!!ui.cupFocus;
  function wire(x1,y1,x2,y2,highlight,d){
    const elbow=x1+(x2-x1)*.5;
    g.beginPath();g.moveTo(x1,y1);g.lineTo(elbow,y1);g.lineTo(elbow,y2);g.lineTo(x2,y2);
    g.strokeStyle=highlight?ui.alpha(C.gold,.68+.32*progress):'rgba(120,152,178,.46)';g.lineWidth=highlight?2.1:1.1;g.stroke();
    const still=!!ui.P.web?.reducedMotion?.();
    const p=(sweep-d*.17)/.45;
    const pulse=p>0&&p<1?p:(highlight&&!still?((ui.now*.55+d*.22)%1):null);
    if(pulse==null)return;
    const horizontal=Math.abs(elbow-x1),vertical=Math.abs(y2-y1),distance=pulse*(2*horizontal+vertical);
    let px=elbow,py=y1;
    if(distance<horizontal)px=x1+Math.sign(x2-x1)*distance;
    else if(distance<horizontal+vertical)py=y1+Math.sign(y2-y1)*(distance-horizontal);
    else{py=y2;px=elbow+Math.sign(x2-x1)*(distance-horizontal-vertical);}
    if(highlight)ui.circle(px,py,5,ui.alpha(C.goldHi,.22));
    ui.circle(px,py,highlight?2.6:1.9,highlight?C.goldHi:C.cyan);
  }
  function select(d,i){
    const b=ui.bracketPick;
    ui.bracketPick=b?.depth===d&&b.i===i?null:{depth:d,i};
    ui.app.requestDraw();
  }
  const rows=[];
  for(let d=0;d<depth;d++){
    const pairs=layers[d].pairs,count=pairs.length/2;
    const pos=d===0 ? 0 : depth===2 ? .58 : .39+(d-1)*.32;
    const width=depth===1?sideW*.74:depth===2?sideW*.39:(d===0?sideW*.305:sideW*.235);
    const bySide=[];
    for(let side=0;side<2;side++){
      const left=side===0, bx=left?x+3+pos*sideW:x+w-3-pos*sideW-width;
      const blockH=Math.min(48,fieldH/count-7), dy=fieldH/count;
      // 轮次标题：色标 + 名称。色标按实测字宽放在文字左侧，窄列放不下就不画，绝不压字
      const label=layers[d].name.replace('四分之一决赛','八强赛'), size=d===0?12:11;
      const tw=ui.measure(label,size,700), tickX=bx+width/2-tw/2-9;
      if(tickX>bx+2)ui.rect(tickX,headingY-7,3,13,ui.alpha(col,.75),1.5);
      ui.text(label,bx+width/2+2,headingY,size,C.sub,700,'center',width-6);
      for(let n=0;n<count;n++){
        const i=side*count+n,cy=fieldY+(n+.5)*dy;
        bySide.push({x:bx,y:cy-blockH/2,w:width,h:blockH,cy,i,side,f:pairs[i]});
      }
    }
    rows.push(bySide);
  }
  // Connect both halves to the finalists. Outer seeds remain in official
  // order top to bottom; the right half is mirrored horizontally only.
  rows.forEach((nodes,d)=>nodes.forEach(n=>{
    const dir=n.side?-1:1,from=n.x+(n.side?0:n.w),next=rows[d+1]?.[Math.floor(n.i/2)];
    const endX=next?(dir>0?next.x:next.x+next.w):center-dir*finalW/2;
    const mine=path.has(d+':'+n.i);
    wire(from,n.cy,endX,next?.cy??mid,winner(n.f)===run.hero||(focus&&mine),d);
  }));
  rows.forEach((nodes,d)=>nodes.forEach(n=>{
    const {x:bx,y:by,w:bw,h:bh,f,i}=n, own=f.a===run.hero||f.b===run.hero;
    const selected=ui.bracketPick?.depth===d&&ui.bracketPick.i===i, advanced=winner(f);
    const mine=path.has(d+':'+i), faded=focus&&!mine;
    g.save();
    if(faded)g.globalAlpha*=.3;
    // 底板：玩家签位用暖色渐变，已完赛的对阵略微提亮
    ui.rect(bx,by,bw,bh,own?'#2c4553':f.score?'#182f42':'#152b3d',4,selected?C.cyan:own?C.gold:mine?ui.alpha(C.gold,.45):'#3a556a',selected?1.8:1);
    if(own){
      const halo=g.createLinearGradient(bx,by,bx+bw,by);
      halo.addColorStop(0,ui.alpha(C.gold,.16));halo.addColorStop(1,'rgba(255,207,118,0)');
      g.fillStyle=halo;g.fillRect(bx+1,by+1,bw-2,bh-2);
    }
    if(selected)ui.rect(bx-2,by-2,bw+4,bh+4,null,6,ui.alpha(C.cyan,.34),1);
    ui.rect(bx+3,n.cy,bw-6,1,C.hair,0);
    [f.a,f.b].forEach((id,k)=>{
      const yy=by+bh*(k ? .75 : .25), color=id===run.hero?C.goldHi:!id?C.dim:advanced&&id!==advanced?'#a1b4c4':C.text;
      const label=id?Y.Tournament.playerName(run,id):run.format==='groups'&&!d?short[i*2+k]:'待定';
      const hasScore=!!f.score, inset=6;
      if(id===run.hero)ui.rect(bx,yy-bh*.16,2.4,bh*.32,C.gold,1.2);
      const space=bw-inset-(hasScore?20:5),size=Math.min(12,Math.max(10.5,space/label.length));
      ui.text(label,bx+inset,yy,size,color,id===advanced||id===run.hero?800:600,'left',space);
      if(hasScore){
        const win=advanced===id;
        if(win)ui.rect(bx+bw-19,yy-7,15,14,ui.alpha(C.gold,.16),3);
        ui.text(f.score[k],bx+bw-5,yy,11,win?C.goldHi:color,win?850:650,'right');
      }
    });
    g.restore();
    const names=[f.a,f.b].map(id=>id?Y.Tournament.playerName(run,id):'待定');
    ui.buttons.push({id:'cup-node-'+d+'-'+i,label:layers[d].name+' · '+names.join(' 对 '),x:bx,y:by,w:bw,h:bh,onClick:()=>select(d,i)});
  }));
  ui.text('决赛',center,headingY,13,C.gold,800,'center');
  const cy=mid,ch=104,by=cy-ch/2;
  const finalSelected=ui.bracketPick?.depth===depth;
  // 决赛框：冠军已定时点亮奖杯与金边，未定时保持暗色，状态一眼可辨
  ui.rect(center-finalW/2+2,by+5,finalW,ch,'rgba(2,6,14,.42)',8);
  const fBg=ui.grad(center-finalW/2,by,center+finalW/2,by+ch,champ?[[0,'#374854'],[.5,'#213649'],[1,'#112132']]:[[0,'#21384d'],[1,'#112132']]);
  ui.rect(center-finalW/2,by,finalW,ch,fBg,8,finalSelected?C.cyan:ui.alpha(champ?C.goldHi:col,champ?.95:.68),finalSelected?1.9:1.35);
  ui.rect(center-finalW/2+10,by+1,finalW-20,2,ui.grad(center-finalW/2+10,0,center+finalW/2-10,0,[[0,'rgba(255,255,255,0)'],[.5,ui.alpha(champ?C.goldHi:col,.82)],[1,'rgba(255,255,255,0)']]),1);
  ui.inkTicks(center-finalW/2+4,by+4,finalW-8,ch-8,ui.alpha(champ?C.goldHi:col,champ?.52:.28),5,2);
  if(champ){
    const halo=g.createRadialGradient(center,by+26,0,center,by+26,38);
    halo.addColorStop(0,ui.alpha(C.gold,.36));halo.addColorStop(1,ui.alpha(C.gold,0));
    g.fillStyle=halo;g.fillRect(center-finalW/2,by,finalW,58);
  }
  trophy(ui,run.series,center,by+26,36,!!champ);
  const names=[final.a,final.b];
  names.forEach((id,i)=>{
    const name=id?Y.Tournament.playerName(run,id):(i?'右区胜者':'左区胜者');
    ui.text(name+(final.score?'  '+final.score[i]:''),center,by+62+i*20,13,id&&id===champ?C.goldHi:C.sub,750,'center',finalW-8);
  });
  ui.buttons.push({id:'cup-final',label:'决赛详情',x:center-finalW/2,y:by,w:finalW,h:ch,onClick:()=>select(depth,0)});
  const pick=ui.bracketPick, f=pick&&layers[pick.depth]?.pairs[pick.i];
  if(f){
    const names=[f.a,f.b].map((id,k)=>id?Y.Tournament.playerName(run,id):run.format==='groups'&&!pick.depth?short[pick.i*2+k]:'待定');
    return {round:layers[pick.depth].name,a:names[0],b:names[1],ids:[f.a,f.b],score:f.score,venue:f.venue,kit:f.kit,level:f.level};
  }
  if(champ)return {note:'冠军  ·  '+Y.Tournament.playerName(run,champ)+(view.afterElimination.length?'   /   出局后的场次由 AI 完赛':'')};
  return {note:run.format==='groups'&&run.results.length<3?'小组前两名交叉晋级半决赛':'金色为你的签位 · 点选对阵查看详情'};
}

function groupSheets(ui,run,view,area,C){
  const {x,y,w,h}=area,g=ui.g,gap=14,cw=(w-gap)/2;
  const index=Math.min(ui.groupRound??2,Math.min(run.results.length,2)),round=view.rounds[index];
  // 面板高度贴合内容（标题 + 四行 + 两场对阵），再整体垂直居中；行高随可用高度伸缩
  const rh=Math.min(46,Math.max(24,(h-120)/4)), panelH=Math.min(h,46+rh*4+58+24), py=y+(h-panelH)/2;
  for(let j=0;j<2;j++){
    const bx=x+j*(cw+gap),group=round.tables[j],col=j?C.cyan:C.gold;
    ui.rect(bx,py,cw,panelH,'#152a3b',6,C.line);ui.rect(bx,py+4,3,28,col,0);
    ui.text(j?'B 组':'A 组',bx+14,py+19,18,col,850);
    ui.text('胜场  /  净胜分  /  得分',bx+cw-14,py+19,11,C.dim,650,'right');
    group.forEach((p,i)=>{
      const yy=py+37+i*rh,advances=i<2,own=p.id===run.hero;
      ui.rect(bx+9,yy,cw-18,rh-1,own?'#334552':advances?'#20394a':'#192f41',3,own?ui.alpha(C.gold,.55):'rgba(154,205,240,.1)',1);
      if(advances)ui.rect(bx+9,yy+4,2.6,rh-9,col,1.3);
      ui.text(i+1,bx+19,yy+rh/2,12,advances?col:C.dim,750);
      const name=(own?'我 · ':'')+ui.YY.Tournament.playerName(run,p.id);
      ui.text(name,bx+38,yy+rh/2,14,own?C.goldHi:C.text,own?800:700);
      // 「晋级」紧跟名字，不和右侧三列数字抢位置
      if(advances)ui.text('晋级',bx+38+ui.measure(name,14,own?800:700)+8,yy+rh/2,10.5,col,750);
      [p.wins,(p.delta>0?'+':'')+p.delta,p.points].forEach((v,k)=>ui.text(v,bx+cw-103+k*40,yy+rh/2,13,k===1&&p.delta>0?col:C.sub,600,'right'));
    });
    // 出线线：把「前两名晋级」画成一条线，而不是靠底色猜
    const lineY=py+37+rh*2-1;
    g.save();g.setLineDash([4,4]);g.strokeStyle=ui.alpha(col,.55);g.lineWidth=1.2;
    g.beginPath();g.moveTo(bx+9,lineY);g.lineTo(bx+cw-9,lineY);g.stroke();g.restore();
    const fy=py+42+rh*4;
    round.fixtures.slice(j*2,j*2+2).forEach((f,i)=>{
      const mid=bx+cw/2,yy=fy+13+i*20,played=!!f.score;
      ui.text(ui.YY.Tournament.playerName(run,f.a),mid-30,yy,12,played?(f.score[0]>f.score[1]?C.text:C.dim):C.sub,played?800:650,'right');
      ui.text(played?f.score.join(' : '):'VS',mid,yy,12,played?col:C.dim,750,'center');
      ui.text(ui.YY.Tournament.playerName(run,f.b),mid+30,yy,12,played?(f.score[1]>f.score[0]?C.text:C.dim):C.sub,played?800:650);
    });
  }
  return {note:'前两名出线，同胜场依次比较净胜分、得分和签位。'};
}

function install(UI,C,PAD){
  UI.prototype.openCupBoard=function(){
    this.cupSheet=null;this.bracketPick=null;this.groupRound=null;this.cupFocus=false;this.bracketEntered=this.P.now()/1000;this.app.show('cupBoard');
  };
  UI.prototype.cupBoard=function(){
    const a=this.app,Y=this.YY,run=Y.Profile.d.tournament.run;
    if(run?.format==='trial')return this.cupTrialMap(run);
    this.header('对阵签表','',()=>a.back('tournament'));if(!run)return;
    const view=Y.Tournament.view(run),groups=run.format==='groups';
    const w=Math.min(1170,this.W-2*PAD),x=(this.W-w)/2;
    const top=Math.max(54,this.capB+4);
    const sheet=groups&&(this.cupSheet??(view.current.inGroup&&!view.rank?'groups':'tree'))==='groups';
    if(groups)this.seg('cup-sheet',this.capL-184,11,179,34,[['groups','小组赛'],['tree','淘汰签表']],sheet?'groups':'tree',v=>{this.cupSheet=v;this.bracketPick=null;this.bracketEntered=this.now;},{size:12});
    this.text(view.cup.name,x+2,top+15,17,C.text,800);
    if(sheet){
      const last=Math.min(2,run.results.length);
      this.seg('cup-round',x+w-220,top,220,30,view.rounds.slice(0,last+1).map((_,i)=>[i,'第 '+(i+1)+' 轮']),Math.min(this.groupRound??last,last),i=>{this.groupRound=i;},{size:11});
    }else{
      this.text(groups?'小组交叉淘汰':run.entrants.length+' 强单败淘汰',x+w-2,top+15,13,C.sub,650,'right');
      // 只看我的路线：把视线收回到自己走过的那几场
      this.button('cup-focus',this.cupFocus?'全部对阵':'只看我的路线',x+w-250,top,118,28,()=>{this.cupFocus=!this.cupFocus;this.bracketPick=null;a.requestDraw();},{size:11.5,icon:this.cupFocus?'expand':'target',iconSize:12,radius:6,selected:this.cupFocus});
    }
    const area={x,y:top+37,w,h:this.H-top-80};
    this.rect(x,area.y,w,1,C.line,0);
    const info=sheet?groupSheets(this,run,view,area,C):tree(this,run,view,area,C);
    const barY=this.H-42;
    if(info.a!=null){
      // 对阵详情条：双方头像、名字、比分与场馆
      this.rect(x,barY,w,36,'#1c3346',5,this.alpha(C.cyan,.45),1);
      const mid=this.W/2,venue=info.venue?Y.VENUES[info.venue]?.name:'';
      this.text(info.round.replace('四分之一决赛','八强赛'),x+12,barY+18,11.5,C.dim,700,'left',78);
      if(info.ids[0])this.roundPortrait(info.ids[0],x+92,barY+18,12,info.ids[0]===run.hero?C.gold:C.edge,1.4);
      this.text(info.a,x+110,barY+18,13.5,info.ids[0]===run.hero?C.goldHi:C.text,800,'left',mid-x-140);
      this.text(info.score?info.score.join('  :  '):'VS',mid,barY+18,15,info.score?C.goldHi:C.dim,850,'center',80);
      if(info.ids[1])this.roundPortrait(info.ids[1],x+w-92,barY+18,12,info.ids[1]===run.hero?C.gold:C.edge,1.4);
      this.text(info.b,x+w-110,barY+18,13.5,info.ids[1]===run.hero?C.goldHi:C.text,800,'right',mid-x-140);
      if(venue)this.text(venue,x+w-12,barY+18,10.5,C.dim,650,'right',60);
    }else{
      this.text(info.note,this.W/2,this.H-21,12,C.goldHi,650,'center',w-24);
    }
  };
}
module.exports={install,bracketRounds};
