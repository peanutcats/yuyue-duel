'use strict';
const {trophy}=require('./cup-art');
const TAU=Math.PI*2,PAL=['#ffcf76','#cde3ee','#e3a57d'],LN='rgba(154,205,240,',DK='rgba(8,17,30,',CN='center',RT='right',LT='left';
const SERS=[['rookie','新秀','#9ee4b8'],['open','公开','#86dcff'],['masters','大师','#ffcf76']];
const bestText=trial=>trial?`${trial.best}/9`:'—';
const passText=trial=>trial?`×${trial.passes}`:'—';
function cupRules(scoring){
  if(!scoring)return '各难度计分规则暂未加载。';
  return [
    `每胜 ${scoring.win} 分，其他赛制每冠 ${scoring.crown} 分。`,
    ...SERS.map(([id,label])=>{
      const {stage,clear,brave}=scoring.trial[id];
      return `${label}　最佳每关 ${stage} 分 · 每次通关 ${clear} 分 · 勇者 +${brave} 分`;
    }),
    '同分依次比较勇者通关总数、冠军总数、胜场。',
  ].join('\n');
}
const rCh=(Y,r)=>{if(r?.char&&Y?.CHARS?.some(c=>c.id===r.char))return r.char;const cs=Y?.CHARS;if(!cs?.length)return 'dingding';let h=0,s=String(r?.id||'');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return cs[h%cs.length].id;};
const poly=(g,p,k)=>{g.beginPath();p.forEach(([a,b],i)=>i?g.lineTo(a*k,b*k):g.moveTo(a*k,b*k));g.closePath();};
const medal=(u,x,y,r,p)=>{const g=u.g,m=PAL[p-1]||'#9eb6c9';g.save();g.translate(x,y);poly(g,[[-.58,.46],[-.74,1.46],[-.26,1.2],[0,1.44],[.26,1.2],[.74,1.46],[.58,.46]],r);g.fillStyle=['#6e4e21','#36586b','#5e3d31'][p-1];g.fill();u.circle(0,0,r,u.grad(-r,-r,r,r,[[0,'#fff7de'],[.28,m],[.66,'#584e3f'],[1,m]]));u.circle(0,0,r*.78,'#142333',m,1.2);u.text(String(p),0,.5,r*1.08,m,900,CN,r*1.5);g.restore();};
const crown=(u,x,y,r,p)=>{const g=u.g,m=PAL[p-1]||'#86dcff';g.save();g.translate(x,y);u.circle(0,0,r,'#102031',m,1.5);if(p===1){poly(g,[[-6.2,3.6],[-7.2,-2.8],[-2.8,.4],[0,-5.2],[2.8,.4],[7.2,-2.8],[6.2,3.6]],r/11);g.fillStyle=m;g.fill();}else u.text('#'+p,0,.5,r*.92,m,900,CN,r*1.8);g.restore();};
module.exports=function install(UI,C,PAD){
const P=UI.prototype;

function awardBadge(ui, id, color, count, x, y, width) {
  const caption = '×' + count;
  const inline = ui.measure(caption, 9.5, 850) + 23 <= width;
  const active = count > 0;
  ui.rect(x, y, width, 24, ui.alpha(color, active ? .14 : .045), 5, ui.alpha(color, active ? .46 : .18), .85);
  ui.g.save();
  if (!active) ui.g.globalAlpha *= .53;
  trophy(ui, id, inline ? x + 10.5 : x + width / 2, y + (inline ? 10.5 : 7.5), inline ? 21 : 15);
  ui.g.restore();
  ui.text(caption, inline ? x + width - 4 : x + width / 2, y + (inline ? 11.5 : 18),
    9.5, active ? color : C.dim, 850, inline ? RT : CN, width - (inline ? 22 : 3));
}

function trialRail(ui, x, y, width, best, known) {
  const gap = Math.min(2.1, width / 32), segment = (width - gap * 8) / 9;
  const gold = best > 0 ? ui.grad(0, y - 2.5, 0, y + 2.5, [[0, C.goldHi], [.5, C.gold], [1, '#e5a74e']]) : null;
  const empty = LN + (known ? '.15)' : '.09)');
  for (let i = 0; i < 9; i++) {
    const guardian = i % 3 === 2, complete = i < best, height = guardian ? 5 : 3.6;
    const fill = complete ? (guardian ? C.goldHi : gold) : empty;
    const rim = guardian ? (complete ? ui.alpha(C.goldHi, .6) : ui.alpha(C.edge, .28)) : null;
    ui.rect(x + i * (segment + gap), y - height / 2, segment, height, fill, 1.35, rim, .65);
  }
}

function trialCard(ui, trial, x, y, width, height, color, label) {
  const best = trial?.best || 0, inner = width - 8, left = x + 4, right = x + width - 4;
  const clears = '通关 ' + passText(trial), bestLabel = '最佳 ' + bestText(trial);
  const brave = trial?.bravePasses ? `勇者×${trial.bravePasses}` : trial?.braveBest ? `勇者 ${trial.braveBest}/9` : '';
  const header = label ? 14 : 0, top = y + header, body = height - header;
  const compactBody = body < 42;
  const countSize = compactBody ? 8.5 : 9, braveSize = compactBody ? 8 : 8.8;
  const inline = !!brave && ui.measure(clears, countSize, 850) + ui.measure(brave, braveSize, 800) + 3 <= inner;
  const fill = ui.grad(0, y, 0, y + height, [[0, ui.alpha(color, best ? .095 : .05)], [1, DK + '.56)']]);
  ui.rect(x, y, width, height, fill, 5, ui.alpha(color, best ? .37 : .18), .9);
  if (label) ui.text(label, x + width / 2, y + 7.5, 9, color, 800, CN, inner);
  if (compactBody) {
    // 手机横屏紧凑态：上方并排显示最佳/通关，下方画 9 格进度条，彻底杜绝文字与进度条重叠
    const summary = `${bestText(trial)} · ${passText(trial)}`;
    ui.text(summary, x + width / 2, top + body * .28, 8.8, best ? C.goldHi : C.dim, 850, CN, inner);
    trialRail(ui, left, top + body * .64, inner, best, !!trial);
    if (brave && body >= 32) ui.text(brave, x + width / 2, top + body * .89, 7.8, C.purple, 800, CN, inner);
    return;
  }
  const countY = top + body * .19, railY = top + body * .43, bestY = top + body * .65;
  ui.text(clears, left, countY, countSize, trial?.passes ? C.goldHi : C.dim, 850, LT, inner);
  trialRail(ui, left, railY, inner, best, !!trial);
  ui.text(bestLabel, left, bestY, 10, best ? C.goldHi : C.dim, 850, LT, inner);
  if (brave) ui.text(brave, inline ? right : left, inline ? countY : top + body * .86,
    braveSize, C.purple, 800, inline ? RT : LT, inner);
}

P.openRankings=function(k='match'){this.app.show('leaderboard');this.loadRankings(k,'season');};
P.loadRankings=async function(k,scope='season'){
  const a=this.app,ac=a.account,previous=this.rankPage,user=ac.user?.id||null;
  const same=previous?.user===user&&previous.kind===k&&previous.scope===scope;
  const st=this.rankPage={kind:k,scope,user,loading:true,selectedId:null};
  this.scroll['rank-table']=0;a.requestDraw();
  const go=t=>ac.request('/api/account/'+(scope==='season'?'season':'leaderboard')+'/'+k,'GET',undefined,t);
  try{
    let d;
    if(!a.P.web&&ac.cachedUser&&!ac.token&&!ac.conflict&&!ac.pending){
      await ac.authToken().catch(()=>{});
      if(this.rankPage!==st)return;
      st.user=ac.user?.id||null;
    }
    try{d=await go(ac.token);}catch(e){if(e.status!==401)throw e;d=await go(null);}
    if(d?.kind!==k||!Array.isArray(d.rows))throw Error('榜单暂时不可用');
    st.data=d;
  }catch(_){
    st.error='暂时无法取得全服战绩';
    const month=new Date(Date.now()+28800000).toISOString().slice(0,7);
    if(same&&previous.data?.rows?.length&&(scope==='all'||previous.data.season===month)){
      st.data=previous.data;
      if(this.rankPage===st&&a.screen==='leaderboard')a.P.toast('刷新失败，保留上次排名');
    }
  }finally{st.loading=false;if(this.rankPage===st&&a.screen==='leaderboard')a.requestDraw();}
};
P.leaderboard=function(){
const a=this.app,st=this.rankPage||{},k=st.kind||'match',m=k==='match',data=st.data,scope=st.scope||'season';
if(st.user!==(a.account.user?.id||null)){this.loadRankings(k,scope);return;}
const still=this.P.web?.reducedMotion?.(),g=this.g,Y=this.YY,T=this.text.bind(this),R=this.rect.bind(this),O=this.circle.bind(this),A=this.alpha.bind(this),M=this.measure.bind(this),B=this.button.bind(this),av=(r,x,y,rad,col,lw)=>this.playerAvatar(r,rCh(Y,r),x,y,rad,col,lw);
const tag=(txt,x,y,col,w0)=>{const w=w0||M(txt,9,850)+10;R(x,y-6.5,w,13,A(col,.18),3,A(col,.55),.8);T(txt,x+w/2,y+.5,9,col,850,CN);return w;};
this.inkBackdrop('page');
if(!this.rankForgeWatched){this.rankForgeWatched=true;Y.CharacterSprites?.watch('forge','avatar',()=>a.requestDraw());}
const w=Math.min(1060,this.W-2*PAD),x=(this.W-w)/2,foot=this.H-48;
const barY=Math.max(54,this.capB+3),tightH=this.H<420,barH=this.H<350?38:tightH?43:48;
const top=barY+barH+(tightH?6:8),h=foot-top-8;
const month=Number((data?.season||new Date(Date.now()+28800000).toISOString().slice(0,7)).slice(-2));
const compact=this.capL<560,refreshW=compact?42:72,scopeW=compact?120:144;
const scopeX=this.capL-refreshW-8-scopeW,kindW=Math.min(212,scopeX-PAD-153);
this.header('排行榜','',()=>a.back());
this.seg('rank-kind',scopeX-kindW-10,11,kindW,34,[['match','匹配'],['cup','锦标赛']],k,v=>{if(v!==k)this.loadRankings(v,scope);},{size:13,color:C.gold});
this.seg('rank-scope',scopeX,11,scopeW,34,[['season',month+'月榜'],['all','总榜']],scope,v=>{if(v!==scope)this.loadRankings(k,v);},{size:13,color:C.cyan});
B('rank-refresh',compact?'':'刷新',this.capL-refreshW,10,refreshW,36,()=>this.loadRankings(k,scope),{icon:'retry',ariaLabel:'刷新',size:12,disabled:st.loading});

// 顶部通栏：丁丁限定皮肤「齿轮之心」醒目奖励展示横幅（月榜/总榜常驻可见，点击直达衣橱）
const ownsSkin=!!(a.forgeOutfit()||data?.forge),canClaim=!!data?.award&&!ownsSkin;
const fPressed=this.isPressed('rank-forge'),fAccent=canClaim?C.goldHi:ownsSkin?C.cyan:'#5ce5d5';
const fFill=canClaim
  ? this.grad(x,barY,x+w,barY+barH,[[0,'rgba(76,56,22,.94)'],[.55,'rgba(24,44,64,.94)'],[1,'rgba(12,26,42,.95)']])
  : this.grad(x,barY,x+w,barY+barH,[[0,fPressed?'#214358':'#153348'],[.55,'#11273b'],[1,'#0c1d30']]);
R(x,barY,w,barH,fFill,9,A(fAccent,canClaim?.92:.58),canClaim?1.4:1.1);
R(x+1,barY+6,3,barH-12,canClaim?C.goldHi:C.gold,1.5);
if(Y.SkillIcons?.cog){
  g.save();Y.rr(g,x,barY,w,barH,9);g.clip();
  g.globalAlpha=.13;Y.SkillIcons.cog(g,x+w-128,barY+barH*.55,barH*.95,.3);
  g.globalAlpha=.09;Y.SkillIcons.cog(g,x+w-78,barY+barH*.22,barH*.62,-.5);
  g.restore();
}
const fAvS=barH-(tightH?8:10),fAvX=x+10,fAvY=barY+(barH-fAvS)/2;
const fAv=Y.CharacterSprites?.image('forge','avatar');
g.save();Y.rr(g,fAvX,fAvY,fAvS,fAvS,7);g.clip();
g.fillStyle='#0e2638';g.fillRect(fAvX,fAvY,fAvS,fAvS);
if(fAv)g.drawImage(fAv,fAvX,fAvY,fAvS,fAvS);
else this.portrait('dingding',fAvX,fAvY,fAvS);
g.restore();
R(fAvX,fAvY,fAvS,fAvS,null,7,A(canClaim?C.goldHi:C.gold,.85),1.25);
const fCtaW=w<620?82:104,fCtaH=Math.min(30,barH-10),fCtaX=x+w-fCtaW-10,fCtaY=barY+(barH-fCtaH)/2;
const fCtaFill=canClaim?this.grad(fCtaX,fCtaY,fCtaX+fCtaW,fCtaY+fCtaH,[[0,C.goldHi],[1,C.goldLo]]):A(fAccent,.16);
R(fCtaX,fCtaY,fCtaW,fCtaH,fCtaFill,fCtaH/2,A(fAccent,canClaim?1:.76),1.1);
const fCtaLabel=canClaim?'立即领取':ownsSkin?'去衣橱':'预览皮肤';
if(!canClaim&&fCtaW>=96){
  this.icon('shirt',fCtaX+18,fCtaY+fCtaH/2,12,fAccent);
  T(fCtaLabel,fCtaX+30,fCtaY+fCtaH/2+.5,11.5,fAccent,850,LT,fCtaW-36);
}else{
  T(fCtaLabel,fCtaX+fCtaW/2,fCtaY+fCtaH/2+.5,11.5,canClaim?C.ink:fAccent,850,CN,fCtaW-10);
}
if(canClaim){
  const pulse=.55+.45*Math.sin(this.now*3.4);
  O(fCtaX+fCtaW-4,fCtaY+3,5,A('#ff5a6e',.26*pulse));
  O(fCtaX+fCtaW-4,fCtaY+3,2.6,'#ff5a6e');
}
const fTx=fAvX+fAvS+10,fTw=Math.max(120,fCtaX-fTx-10);
const badgeW=tag(canClaim?'可免费领取':ownsSkin?'已拥有':'月赛限定',fTx,barY+barH*(tightH?.31:.33),canClaim?C.goldHi:ownsSkin?C.green:C.gold);
T('丁丁 · 齿轮之心',fTx+badgeW+7,barY+barH*(tightH?.32:.34),tightH?12:14,C.goldHi,900,LT,fTw-badgeW-7);
const fSub=canClaim?'恭喜上月冲榜达标！点击立即免费领取丁丁限定皮肤'
  : ownsSkin?'已拥有丁丁限定皮肤 · 含全新机械立绘、齿轮特效与四款技能图标'
  : fTw<320?'匹配月榜前3 / 锦标赛前10 · 每月1日免费领'
  : m?'匹配月榜前 3 名 或 锦标赛月榜前 10 名 · 每月 1 日结算永久领取'
  : '锦标赛月榜前 10 名 或 匹配月榜前 3 名 · 每月 1 日结算永久领取';
T(fSub,fTx,barY+barH*(tightH?.73:.71),tightH?9.5:11,canClaim?C.goldHi:'#9deef0',650,LT,fTw);
this.buttons.push({id:'rank-forge',label:'丁丁皮肤·齿轮之心',x,y:barY,w,h:barH,onClick:()=>this.openForge()});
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
const cupTight=!m&&h<250;
const avR=Math.min(m?26:cupTight?18:22,h*(m?.12:.085),lw*.14),avY=top+Math.max(m?(h<185?44:54):(cupTight?36:46),h*(m?.27:cupTight?.165:.19));
if(hero){
const shortCard=h<195||cupTight,pu=still?.45:.5+.5*Math.sin(this.now*2.6),ny=avY+avR+(shortCard?11:m?17:15),py=ny+(shortCard?16:m?21:19),pt=hero.points+' 积分',pw=Math.min(lw-28,Math.max(84,M(pt,12,850)+26)),bx=x+10,bw=lw-20,it=py+(shortCard?12:m?17:15),ah=top+h-it-6;
O(cx,avY,avR+5+pu*2.2,null,A(acc,.18+pu*.16),1.2);O(cx,avY,avR+2.5,null,A(acc,.42),.9);
av(hero,cx,avY,avR,acc,2.2);crown(this,cx+avR*.74,avY+avR*.68,Math.max(9,avR*.38),pl);
T(hero.nickname,cx,ny,Math.min(17.5,lw*.084),C.text,850,CN,lw-22);
R(cx-pw/2,py-9.5,pw,19,A(acc,.15),9.5,A(acc,.55),1);T(pt,cx,py+.5,12,pl===1?C.goldHi:acc,850,CN,pw-10);
if(m){
const cw=(bw-12)/3,ch=Math.min(54,Math.max(42,ah*.58)),by=it+ch+10;
[['胜场',hero.wins,C.green],['胜率',hero.rate+'%',C.goldHi],['总场',hero.games,C.cyan]].forEach(([l,v,c],idx)=>{const sx=bx+idx*(cw+6);R(sx,it,cw,ch,DK+'.58)',6,A(c,.28),1);T(l,sx+cw/2,it+13,9.5,C.dim,700,CN,cw-4);T(String(v),sx+cw/2,it+ch-16,Math.min(15,cw*.26),c,900,CN,cw-6);});
if(top+h-by>=24){R(bx,by,bw,Math.min(28,top+h-by-8),DK+'.46)',6,C.hair,1);T(hero.wins+' 胜 · '+Math.max(0,hero.games-hero.wins)+' 负',bx+8,by+10,9.5,C.sub,700,LT,bw-16);this.bar(bx+8,by+19,bw-16,4,hero.rate/100,C.green);}
}else{
const sh=Math.min(48,Math.max(28,ah*.27)),sw=(bw-10)/3,ty=it+sh+7,th=Math.min(108,ah-sh-7);
SERS.forEach(([id,label,color],idx)=>{
  const sx=bx+idx*(sw+5),n=hero.seriesCrowns?.[id]||0,on=n>0;
  R(sx,it,sw,sh,on?'#122436':DK+'.48)',6,A(color,on?.58:.18),1);
  trophy(this,id,sx+sw*.25,it+sh*.53,Math.min(29,sh*.69),on);
  T(label,sx+sw*.49,it+sh*.31,9.5,on?C.text:C.dim,750,LT,sw*.47);
  T('×'+n,sx+sw*.49,it+sh*.71,11,on?color:C.dim,900,LT,sw*.47);
});
R(bx,ty,bw,th,DK+'.66)',7,A(C.gold,.34),1);
T('羽冠试炼',bx+8,ty+11,11,C.goldHi,850);
R(bx+58,ty+11,bw-67,1,A(C.gold,.18),0);
const cellY=ty+21,cellH=th-26,cellW=(bw-20)/3;
SERS.forEach(([id,label,color],idx)=>{
  trialCard(this,hero.trialBySeries?.[id],bx+6+idx*(cellW+4),cellY,cellW,cellH,color,label);
});
}
}else{
O(cx,avY,avR+4,LN+'.06)',A(C.gold,.25),1.2);this.icon('trophy',cx,avY,avR*1.15,C.dim);
T(st.loading?'正在读取榜单':st.error?'等待连接':'虚位以待',cx,avY+avR+24,17,C.text,850,CN,lw-24);
T(st.loading?'同步全服最新排名…':st.error?'点击右上角重试':m?'完成真人匹配即可登顶':'同步锦标赛成绩即可登顶',cx,avY+avR+48,11,C.dim,600,CN,lw-24);
}
g.restore();g.save();g.globalAlpha*=.85+.15*pr;g.translate((1-pr)*6,0);
this.kb(rx,top,rw,h,m?C.cyan:C.gold,{slantL:2,accentWidth:1.8,top:'#1a3043',rimAlpha:.52,glowAlpha:.1});
const tx=rx+11,tw=rw-22,ptsX=tx+tw-4;
const trialW=Math.min(286,tw*.48),trialX=ptsX-54-trialW,trialCol=(trialW-8)/3;
const listY=top+(m?36:51),headerY=top+(m?18:24);
if(m){T('名次 · 球员',tx+4,top+18,11,C.dim,750);T('胜场',tx+tw-122,top+18,11,C.dim,750,RT);T('胜率',tx+tw-66,top+18,11,C.dim,750,RT);}
else{
  T('名次 · 球员与奖杯',tx+4,headerY,11,C.dim,750,LT,trialX-tx-11);
  T('羽冠试炼',trialX+trialW/2,top+13,11,C.goldHi,800,CN,trialW);
  SERS.forEach(([,label,color],idx)=>T(label,trialX+idx*(trialCol+4)+trialCol/2,top+33,10.5,color,800,CN,trialCol));
}
T('积分',ptsX,headerY,11,C.gold,800,RT);R(tx,listY-4,tw,1,C.line,0);
if(rows.length){
const rowH=m?44:58;
this.scrollArea('rank-table',tx,listY,tw,top+h-listY-6,rows.length*rowH,yy=>rows.forEach((row,i)=>{
const y=yy+i*rowH;if(y+rowH<listY||y>top+h)return;
const own=row.id===data.me?.id,pk=st.selectedId===row.id||(!st.selectedId&&!i),tn=PAL[i]||(own?C.cyan:C.dim),rh=rowH-5,my=y+1+rh/2,r0=m?13.5:13,ax=tx+(m?48:44),ix=ax+r0+(m?9:8);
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
const nameW=trialX-ix-8,nameWeight=own||i<3?850:750,limit=nameW-(own?22:0),awardW=(nameW-6)/3;
T(row.nickname,ix,y+15.5,13.5,own?C.cyan:C.text,nameWeight,LT,limit);
if(own)tag('我',ix+Math.min(limit,M(row.nickname,13.5,nameWeight))+4,y+15,C.cyan,18);
SERS.forEach(([id,,color],idx)=>{
  awardBadge(this,id,color,row.seriesCrowns?.[id]||0,ix+idx*(awardW+3),y+25,awardW);
  trialCard(this,row.trialBySeries?.[id],trialX+idx*(trialCol+4),y+5,trialCol,rh-8,color);
});
T(String(row.points),ptsX-2,y+17,15.5,i<3?tn:C.goldHi,900,RT,50);T(row.wins+' 胜',ptsX-2,y+35,9.5,C.dim,650,RT,50);
}
this.buttons.push({id:'rank-row-'+i,label:row.nickname,x:tx,y:y+1,w:tw-4,h:rh,onClick:()=>{st.selectedId=row.id;}});
}));
}else this.emptyState('trophy',st.loading?'正在读取全服战绩…':st.error||'首份战绩尚待入榜',st.loading?'':st.error?'点击右上角刷新重试':m?'完成真人匹配即可入榜':'同步锦标赛成绩即可入榜',rx,listY,rw,top+h-listY-6,C.gold);
g.restore();
const me=data?.me,self=a.account.token?a.account.user:null;
R(x,foot,w,38,this.grad(x,foot,x+w,foot,[[0,'#1e3648'],[.5,'#15293a'],[1,'#102030']]),7,A(C.gold,.42),1.1);
let ml=x+12;if(me||self){av(me||{...self,char:a.myChar()},x+22,foot+19,12.5,me?C.gold:C.cyan,1.4);ml=x+42;}
T(me?'我的排名 #'+me.rank:'我的排名 '+(st.loading?'读取中':st.error?'待获取':a.account.token?'待上榜':'登录后可见'),ml,foot+(!m&&me?11.5:19),13.5,C.goldHi,850,LT,!m&&me?111:w*.3);
if(me&&m)T(`${me.points} 积分 · ${me.wins} 胜 · ${me.rate}%`,x+w*.32,foot+19,12,C.text,700,LT,w*.68-227);
if(me&&!m){
  T(`${me.points} 分 · ${me.crowns} 冠`,ml,foot+27,10.5,C.text,700,LT,111);
  const ownCol=Math.min(133,(w-382)/3);
  SERS.forEach(([id,label,color],idx)=>{
    const trial=me.trialBySeries?.[id],center=x+156+(idx+.5)*ownCol;
    T(label,center,foot+11.5,9.5,color,750,CN,ownCol);
    T(`${bestText(trial)} · ${passText(trial)}`,center,foot+26.5,10.5,C.text,750,CN,ownCol-4);
  });
}
if(scope==='all'&&data)T('共 '+data.total+' 人',x+w-114,foot+19,12,C.sub,700,RT,95);
B('rank-rules','计分规则',x+w-102,foot+3,98,32,()=>this.openDialog({
  title:'排名如何计算',icon:'trophy',action:'知道了',
  body:m?'仅计服务器结算的真人匹配。积分取整为 100×(胜场+2)÷(总场+4)×log₂(胜场+1)。同分比胜场、胜率。':cupRules(data?.scoring)+(scope==='season'?'\n按北京时间同步月份计分。首季含历史成绩。'+(a.account.dirty||a.account.conflict?'本机有未同步进度。':''):''),
  bodyHeight:!m&&data?.scoring?(scope==='season'?155:118):undefined,
}),{icon:'help',size:12});
};
};
