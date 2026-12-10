'use strict';
const {trophy}=require('./cup-art');
const TAU=Math.PI*2,PAL=['#ffcf76','#cde3ee','#e3a57d'],LN='rgba(154,205,240,',DK='rgba(8,17,30,',CN='center',RT='right',LT='left';
const FMTS=[['trial','试炼','#ffcf76'],['eight','八强','#9ee4b8'],['sixteen','十六强','#86dcff'],['groups','小组','#c8b5f8']];
const SERS=[['rookie','新秀','#9ee4b8'],['open','公开','#86dcff'],['masters','大师','#ffcf76']];
const rCh=(Y,r)=>{if(r?.char&&Y?.CHARS?.some(c=>c.id===r.char))return r.char;const cs=Y?.CHARS;if(!cs?.length)return 'dingding';let h=0,s=String(r?.id||'');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return cs[h%cs.length].id;};
const poly=(g,p,k)=>{g.beginPath();p.forEach(([a,b],i)=>i?g.lineTo(a*k,b*k):g.moveTo(a*k,b*k));g.closePath();};
const medal=(u,x,y,r,p)=>{const g=u.g,m=PAL[p-1]||'#9eb6c9';g.save();g.translate(x,y);poly(g,[[-.58,.46],[-.74,1.46],[-.26,1.2],[0,1.44],[.26,1.2],[.74,1.46],[.58,.46]],r);g.fillStyle=['#6e4e21','#36586b','#5e3d31'][p-1];g.fill();u.circle(0,0,r,u.grad(-r,-r,r,r,[[0,'#fff7de'],[.28,m],[.66,'#584e3f'],[1,m]]));u.circle(0,0,r*.78,'#142333',m,1.2);u.text(String(p),0,.5,r*1.08,m,900,CN,r*1.5);g.restore();};
const crown=(u,x,y,r,p)=>{const g=u.g,m=PAL[p-1]||'#86dcff';g.save();g.translate(x,y);u.circle(0,0,r,'#102031',m,1.5);if(p===1){poly(g,[[-6.2,3.6],[-7.2,-2.8],[-2.8,.4],[0,-5.2],[2.8,.4],[7.2,-2.8],[6.2,3.6]],r/11);g.fillStyle=m;g.fill();}else u.text('#'+p,0,.5,r*.92,m,900,CN,r*1.8);g.restore();};
const dots=(u,x,y,w,b,c)=>{const sw=Math.max(2,(w-16)/9);for(let i=0;i<9;i++){const bo=i%3===2,h=bo?5:3.5;u.rect(x+i*(sw+2),y+(5-h)/2,sw,h,i<b?(bo?'#ffebb3':c):LN+'.16)',1.2);}};
module.exports=function install(UI,C,PAD){
const P=UI.prototype;
P.openRankings=function(k='match'){this.app.show('leaderboard');this.loadRankings(k);};
P.loadRankings=async function(k){
const a=this.app,ac=a.account,st=this.rankPage={kind:k,user:ac.user?.id||null,loading:true,selectedId:null};
this.scroll['rank-table']=0;a.requestDraw();
const go=t=>ac.request('/api/account/leaderboard/'+k,'GET',undefined,t);
try{let d;try{d=await go(ac.token);}catch(e){if(e.status!==401)throw e;d=await go(null);}
if(d?.kind!==k||!Array.isArray(d.rows))throw Error('榜单暂时不可用');st.data=d;}
catch(_){st.error='暂时无法取得全服战绩';}
finally{st.loading=false;if(this.rankPage===st&&a.screen==='leaderboard')a.requestDraw();}
};
P.leaderboard=function(){
const a=this.app,st=this.rankPage||{},k=st.kind||'match',m=k==='match',data=st.data;
if(st.user!==(a.account.user?.id||null)){this.loadRankings(k);return;}
const still=this.P.web?.reducedMotion?.(),g=this.g,T=this.text.bind(this),R=this.rect.bind(this),O=this.circle.bind(this),A=this.alpha.bind(this),M=this.measure.bind(this),B=this.button.bind(this),av=(r,x,y,rad,col,lw)=>this.playerAvatar(r,rCh(this.YY,r),x,y,rad,col,lw);
const tag=(txt,x,y,col,w0)=>{const w=w0||M(txt,9,850)+10;R(x,y-6.5,w,13,A(col,.18),3,A(col,.55),.8);T(txt,x+w/2,y+.5,9,col,850,CN);return w;};
this.inkBackdrop('page');
const w=Math.min(1060,this.W-2*PAD),x=(this.W-w)/2,top=Math.max(57,this.capB+4),foot=this.H-49,h=foot-top-8,tw0=Math.min(220,Math.max(150,this.capL-PAD-244));
this.header('全服排行榜','',()=>a.back());
this.seg('rank-kind',Math.max(PAD+154,this.capL-tw0-84),11,tw0,34,[['match','匹配战绩'],['cup','锦标赛']],k,v=>{if(v!==k)this.loadRankings(v);},{size:12.5,color:C.gold});
B('rank-refresh','刷新',this.capL-76,10,72,36,()=>this.loadRankings(k),{icon:'retry',size:12,disabled:st.loading});
const lw=Math.round(Math.max(198,Math.min(286,w*.315))),rx=x+lw+12,rw=w-lw-12,pr=still?1:this.enterProgress(0,.22);
const rows=data?.rows||[],sel=st.selectedId?rows.find(r=>r.id===st.selectedId):null,hero=sel||rows[0]||null,pl=hero?.rank||1,acc=pl<=3?PAL[pl-1]:C.cyan,is1=!sel||pl===1,cx=x+lw/2;
g.save();g.globalAlpha*=.85+.15*pr;g.translate((1-pr)*-6,0);
this.kb(x,top,lw,h,acc,{slantL:4,accentWidth:2.5,top:m?'#223b50':'#2c3d46',rimAlpha:.62,glowAlpha:.18});
this.inkTicks(x+6,top+6,lw-12,h-12,A(acc,.26),6,4);
g.save();this.bladePath(x+2,top+2,lw-4,h-4,4,0);g.clip();
const hl=g.createRadialGradient(cx,top+h*.3,2,cx,top+h*.3,lw*.72);hl.addColorStop(0,A(acc,.22));hl.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=hl;g.fillRect(x,top,lw,h);
for(let i=0;i<4;i++){g.beginPath();g.ellipse(cx,top+h*.58,lw*(.26+i*.13),h*(.06+i*.045),0,Math.PI,TAU);g.strokeStyle=A(acc,.1);g.lineWidth=.8;g.stroke();}
g.restore();
if(hero&&!still)this.inkSheen(x+2,top+2,lw-4,h-4,{radius:4,period:4.8,alpha:.12,color:acc});
this.chip(is1?(m?'匹配榜首':'锦标赛榜首'):'第 '+pl+' 名 · 名片',x+12,top+18,acc,{size:10,h:19,icon:pl===1?'trophy':'star'});
if(!is1)B('rank-top','榜首',x+lw-48,top+8,40,20,()=>{st.selectedId=null;},{size:9.5,radius:4});
const avR=Math.min(m?28:24,h*(m?.115:.095),lw*.14),avY=top+Math.max(m?60:54,h*(m?.28:.22));
if(hero){
const pu=still?.45:.5+.5*Math.sin(this.now*2.6),ny=avY+avR+(m?17:15),py=ny+(m?21:19),pt=hero.points+' 积分',pw=Math.min(lw-28,Math.max(84,M(pt,12,850)+26)),bx=x+10,bw=lw-20,it=py+(m?17:15),ah=top+h-it-8;
O(cx,avY,avR+5+pu*2.2,null,A(acc,.18+pu*.16),1.2);O(cx,avY,avR+2.5,null,A(acc,.42),.9);
av(hero,cx,avY,avR,acc,2.2);crown(this,cx+avR*.74,avY+avR*.68,Math.max(9,avR*.38),pl);
T(hero.nickname,cx,ny,Math.min(17.5,lw*.084),C.text,850,CN,lw-22);
R(cx-pw/2,py-9.5,pw,19,A(acc,.15),9.5,A(acc,.55),1);T(pt,cx,py+.5,12,pl===1?C.goldHi:acc,850,CN,pw-10);
if(m){
const cw=(bw-12)/3,ch=Math.min(54,Math.max(42,ah*.58)),by=it+ch+10;
[['胜场',hero.wins,C.green],['胜率',hero.rate+'%',C.goldHi],['总场',hero.games,C.cyan]].forEach(([l,v,c],idx)=>{const sx=bx+idx*(cw+6);R(sx,it,cw,ch,DK+'.58)',6,A(c,.28),1);T(l,sx+cw/2,it+13,9.5,C.dim,700,CN,cw-4);T(String(v),sx+cw/2,it+ch-16,Math.min(15,cw*.26),c,900,CN,cw-6);});
if(top+h-by>=24){R(bx,by,bw,Math.min(28,top+h-by-8),DK+'.46)',6,C.hair,1);T(hero.wins+' 胜 · '+Math.max(0,hero.games-hero.wins)+' 负',bx+8,by+10,9.5,C.sub,700,LT,bw-16);this.bar(bx+8,by+19,bw-16,4,hero.rate/100,C.green);}
}else{
const sc=hero.seriesCrowns||{},fc=hero.formatCrowns||{},sh=Math.min(52,Math.max(38,ah*.38)),sw=(bw-10)/3,ty=it+sh+6,th=Math.min(44,Math.max(32,ah*.31)),fy=ty+th+6,fh=Math.min(24,top+h-fy-8);
SERS.forEach(([sk,sl,c],idx)=>{const sx=bx+idx*(sw+5),n=sc[sk]||0;R(sx,it,sw,sh,n?'#122436':DK+'.48)',6,A(c,n?.56:.18),1);trophy(this,sk,sx+sw*.28,it+sh*.48,Math.min(26,sh*.64),n>0);T(sl,sx+sw*.54,it+sh*.32,9.5,n?C.text:C.dim,750,LT,sw*.44);T('×'+n,sx+sw*.54,it+sh*.7,11.5,n?c:C.dim,900,LT,sw*.44);});
R(bx,ty,bw,th,DK+'.66)',6,A(C.gold,.36),1);R(bx+1,ty+5,2.5,th-10,C.gold,1.2);T('羽跃试炼',bx+9,ty+11,10,C.goldHi,800,LT,bw*.48);
T(hero.brave>0?'勇者通关 ×'+hero.brave:hero.braveBest>0?'勇者 '+hero.braveBest+'/9':'常规 '+(hero.best||0)+'/9',bx+bw-8,ty+11,9.5,hero.brave>0?C.purple:C.cyan,800,RT,bw*.52);
dots(this,bx+9,ty+th-12,bw-56,hero.best||0,C.gold);T((hero.best||0)+'/9 关',bx+bw-8,ty+th-9.5,9.5,C.goldHi,800,RT,42);
if(fh>=18){const fw=(bw-12)/4;FMTS.forEach(([fk,fl,c],idx)=>{const fx=bx+idx*(fw+4),n=fc[fk]||0;R(fx,fy,fw,fh,n?A(c,.14):DK+'.44)',4,A(c,n?.5:.14),.9);T(fl+' '+n,fx+fw/2,fy+fh/2+.5,9,n?c:C.dim,n?800:600,CN,fw-4);});}
}
}else{
O(cx,avY,avR+4,LN+'.06)',A(C.gold,.25),1.2);this.icon('trophy',cx,avY,avR*1.15,C.dim);
T(st.loading?'正在读取榜单':st.error?'等待连接':'虚位以待',cx,avY+avR+24,17,C.text,850,CN,lw-24);
T(st.loading?'同步全服最新排名…':st.error?'点击右上角重试':m?'完成真人匹配即可登顶':'同步锦标赛成绩即可登顶',cx,avY+avR+48,11,C.dim,600,CN,lw-24);
}
g.restore();g.save();g.globalAlpha*=.85+.15*pr;g.translate((1-pr)*6,0);
this.kb(rx,top,rw,h,m?C.cyan:C.gold,{slantL:2,accentWidth:1.8,top:'#1a3043',rimAlpha:.52,glowAlpha:.1});
const tx=rx+11,tw=rw-22,ptsX=tx+tw-4;
if(m){T('名次 · 球员',tx+4,top+18,11,C.dim,750);T('胜场',tx+tw-122,top+18,11,C.dim,750,RT);T('胜率',tx+tw-66,top+18,11,C.dim,750,RT);}
else{T('名次 · 球员与各赛制夺冠',tx+4,top+18,11,C.dim,750);T('羽跃试炼',tx+tw-72,top+18,11,C.cyan,750,RT);}
T('积分',ptsX,top+18,11,C.gold,800,RT);R(tx,top+32,tw,1,C.line,0);
if(rows.length){
const rowH=m?44:58;
this.scrollArea('rank-table',tx,top+36,tw,h-42,rows.length*rowH,yy=>rows.forEach((row,i)=>{
const y=yy+i*rowH;if(y+rowH<top+32||y>top+h)return;
const own=row.id===data.me?.id,pk=st.selectedId===row.id||(!st.selectedId&&!i),tn=PAL[i]||(own?C.cyan:C.dim),rh=rowH-5,my=y+1+rh/2,r0=m?13.5:15.5,ax=tx+48,ix=ax+r0+10;
R(tx,y+1,tw-4,rh,own?'#1f4952':i<3?A(tn,.085):i%2?'#122436':'#0c1928',7,pk?A(tn,.65):own?A(C.cyan,.52):i<3?A(tn,.26):LN+'.08)',pk||own?1.2:.8);
if(i<3||own)R(tx+1,y+7,2.6,rh-12,own?C.cyan:tn,1.3);
if(i<3)medal(this,tx+18,my-2,8.8,i+1);else T(String(row.rank),tx+18,my,12.5,own?C.cyan:C.dim,800,CN,28);
av(row,ax,my,r0,i<3?tn:own?C.cyan:LN+'.35)',i<3||own?1.7:1.1);
if(m){
const rX=tx+tw-66,wX=tx+tw-122,nw=Math.max(54,wX-30-ix),bx=ix+68,bw=Math.max(0,wX-34-bx);
T(row.nickname,ix,y+14.5,13.5,own?C.cyan:C.text,own||i<3?850:700,LT,own?nw-22:nw);
if(own)tag('我',ix+Math.min(nw-22,M(row.nickname,13.5,850))+5,y+14,C.cyan,18);
T(row.games+' 场 · '+Math.max(0,row.games-row.wins)+' 负',ix,y+30.5,9.5,C.dim,600,LT,82);
if(bw>=24)this.bar(bx,y+29,bw,3.2,row.rate/100,i<3?tn:C.green);
T(String(row.wins),wX,my,13.5,C.text,800,RT,42);T(row.rate+'%',rX,my,12.5,row.rate>=60?C.green:C.sub,750,RT,48);T(String(row.points),ptsX-2,my,15,i<3?tn:C.goldHi,900,RT,56);
}else{
const trR=tx+tw-66,trW=Math.min(108,Math.max(82,tw*.22)),lx=trR-trW-8,naw=Math.max(60,lx-ix),ct=row.crowns>0?row.crowns+'冠':'',cw=ct?M(ct,9.5,850)+12:0,mnw=Math.max(40,naw-cw-(own?24:4)),fc=row.formatCrowns||{},pw=Math.min(54,Math.max(34,(naw-12)/4)),tbx=trR-trW;
T(row.nickname,ix,y+15.5,13.5,own?C.cyan:C.text,own||i<3?850:750,LT,mnw);
let gx=ix+Math.min(mnw,M(row.nickname,13.5,own||i<3?850:750))+5;
if(own)gx+=tag('我',gx,y+15,C.cyan,18)+4;if(ct&&gx+cw<=lx+2)tag(ct,gx,y+15,C.goldHi,cw);
FMTS.forEach(([fk,fl,c],idx)=>{const px=ix+idx*(pw+4),n=fc[fk]||0;R(px,y+30.5,pw,17,n?A(c,.15):DK+'.46)',4,A(c,n?.52:.14),.85);T((pw>=46?fl:fl.slice(0,2))+' '+n,px+pw/2,y+39.5,9,n?c:C.dim,n?800:600,CN,pw-4);});
R(tbx,y+6,trW,rh-10,DK+'.52)',5,A(row.brave>0?C.purple:C.gold,row.best>0?.32:.12),.85);
T('试炼 '+(row.best||0)+'/9',tbx+6,y+15,9.5,row.best>=9?C.goldHi:C.text,800,LT,trW-12);
dots(this,tbx+6,y+24.5,trW-12,row.best||0,row.brave>0?C.purple:C.gold);
T(row.brave>0?'勇者通关×'+row.brave:row.braveBest>0?'勇者 '+row.braveBest+'/9':row.wins+' 胜',tbx+6,y+39,9,row.brave>0?C.purple:row.braveBest>0?C.cyan:C.dim,750,LT,trW-12);
T(String(row.points),ptsX-2,y+20,15.5,i<3?tn:C.goldHi,900,RT,56);T(row.wins+' 胜',ptsX-2,y+38,9.5,C.dim,650,RT,54);
}
this.buttons.push({id:'rank-row-'+i,label:row.nickname,x:tx,y:y+1,w:tw-4,h:rh,onClick:()=>{st.selectedId=row.id;}});
}));
}else this.emptyState('trophy',st.loading?'正在读取全服战绩…':st.error||'首份战绩尚待入榜',st.loading?'':st.error?'点击右上角刷新重试':m?'完成真人匹配即可入榜':'同步锦标赛成绩即可入榜',rx,top+34,rw,h-40,C.gold);
g.restore();
const me=data?.me,self=a.account.token?a.account.user:null;
R(x,foot,w,38,this.grad(x,foot,x+w,foot,[[0,'#1e3648'],[.5,'#15293a'],[1,'#102030']]),7,A(C.gold,.42),1.1);
let ml=x+12;if(me||self){av(me||{...self,char:a.myChar()},x+22,foot+19,12.5,me?C.gold:C.cyan,1.4);ml=x+42;}
T(me?'我的排名 #'+me.rank:'我的排名 '+(st.loading?'读取中':st.error?'待获取':a.account.token?'待上榜':'登录后可见'),ml,foot+19,13.5,C.goldHi,850,LT,w*.3);
if(me)T(m?`${me.points} 积分 · ${me.wins} 胜 · ${me.rate}%`:`${me.points} 积分 · ${me.crowns} 冠 · 试炼 ${me.best}/9`+(me.brave>0?` · 勇者×${me.brave}`:''),x+w*.34,foot+19,12,C.text,700,LT,w*.36);
if(data)T('全服 '+data.total+' 人 · 前 50 名',x+w-112,foot+19,11.5,C.sub,650,RT,w*.24);
B('rank-rules','计分规则',x+w-102,foot+3,98,32,()=>this.openDialog({title:'排名如何计算',body:m?'仅计服务器结算的真人匹配。积分取整为 100×(胜场+2)÷(总场+4)×log₂(胜场+1)。同分比胜场、胜率。':'按云存档统计。每胜 1 分，每冠 15 分，勇者通关另加 20 分，羽跃试炼每关 3 分。同分优先勇者、冠军、胜场。',icon:'trophy',action:'知道了'}),{icon:'help',size:12});
};
};
