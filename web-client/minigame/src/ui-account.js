'use strict';
const {trophy}=require('./cup-art');
const TAU=Math.PI*2,c01=v=>v<0?0:v>1?1:v,LN='rgba(154,205,240,',DK='rgba(8,17,30,',TR='rgba(0,0,0,0)',CN='center',RT='right',LT='left';
const TABS=[['overview','总览','stats'],['history','战绩','racket'],['characters','角色','users'],['achievements','成就','trophy']];
const streak=h=>{let n=0;for(const r of h||[]){if(r?.won)n++;else break;}return n;};
const sumC=o=>Object.values(o||{}).reduce((u,v)=>u+v,0);
module.exports=function install(UI,C,PAD){
const P=UI.prototype;
P.kb=function(x,y,w,h,ac,o){return this.kineticBlade(x,y,w,h,{slantL:3,accent:ac,accentWidth:2.2,top:'#1e364c',mid:'#142639',bot:'#0b1725',rimAlpha:.5,glowAlpha:.12,...o});};
const hit=(u,id,x,y,w,h,fn,ex)=>u.buttons.push({id,x,y,w,h,onClick:fn,...ex});
P.playerAvatar=function(id,ch,x,y,r,col=C.green,lw=2,skin){
const img=this.YY.PlayerIdentity?.image(id?.avatarUrl);if(!img)return this.roundPortrait(ch,x,y,r,col,lw,skin);
const g=this.g;g.save();g.beginPath();g.arc(x,y,r,0,TAU);g.clip();g.drawImage(img,x-r,y-r,r*2,r*2);g.restore();this.circle(x,y,r,null,col,lw);
};
P.battleAvatar=function(r,x,y,rad){if(r.opponentChar||r.opponentAvatar)return this.playerAvatar({avatarUrl:r.opponentAvatar},r.opponentChar||'lingfeng',x,y,rad);this.circle(x,y,rad,'#28435d',this.alpha(C.cyan,.3),1);this.icon('users',x,y,rad,C.dim);};
P.lineupPortrait=function(id,x,y,r,c){if(this.YY.CHARS.some(v=>v.id===id))return this.roundPortrait(id,x,y,r,c,1.5);this.circle(x,y,r,'#28435d',C.dim,1);this.text('?',x,y,14,C.dim,800,CN);};
P.battleLineup=function(r,x,y,w,rh=44){
const Y=this.YY,mid=x+w/2,my=y+rh/2,nw=Math.max(24,(w-62)/2-40),T=this.text.bind(this);
this.lineupPortrait(r.char,x+15,my,13.5,C.green);T(Y.charName(r.char),x+34,my-7.5,11.5,C.text,800,LT,nw);T('你',x+34,my+8.5,9,C.green,650,LT,nw);
this.rect(mid-27,my-12,54,24,DK+'.68)',6,this.alpha(r.won?C.green:C.red,.34),.9);T(r.score.join(' : '),mid,my+.5,14.5,C.text,900,CN,50);
this.lineupPortrait(r.opponentChar,x+w-15,my,13.5,C.cyan);T(r.opponentChar?Y.charName(r.opponentChar):'角色未记录',x+w-34,my-7.5,11.5,C.text,800,RT,nw);T(r.opponent||'对手',x+w-34,my+8.5,9,C.sub,550,RT,nw);
};
P.accountAction=function(fn){return Promise.resolve().then(fn).catch(e=>this.P.toast(e.message||e.errMsg||'操作失败，请重试'));};
P.syncProgress=function(profile){
  const a=this.app,s=a.account;
  return this.accountAction(async()=>{
    if(s.token)await s.sync();else await s.login(profile);
    if(a.screen!=='account')return;
    if(s.conflict)this.openProgressChoice();
    else if(!s.pending&&!s.dirty)this.P.toast('进度已同步');
    a.requestDraw();
  });
};
P.hideUserInfoButton=function(){this.userInfoButton?.destroy();this.userInfoButton=null;this.userInfoButtonKey=null;};
P.syncUserInfoButton=function(){
const a=this.app,s=a.account,b=this.userInfoRect;
if(a.screen!=='account'||this.progressChoice||this.battleDetail||this.isPortrait||this.P.hidden()||this.activeDialog||this.nicknameSaving||s?.conflict||!b||!this.P.wx.createUserInfoButton){this.hideUserInfoButton();return;}
const m=b.mode||'userinfo';if(m==='userinfo'&&!s?.token||m==='login'&&(s?.token||this.P.web||!s?.enabled||s?.status==='logging')){this.hideUserInfoButton();return;}
const sc=this.scale,st={left:this.originX+b.x*sc,top:this.originY+b.y*sc,width:b.w*sc,height:b.h*sc,color:TR,backgroundColor:TR,borderColor:TR,borderWidth:0,borderRadius:6*sc};
const key=m+JSON.stringify(st)+(s.token||'');if(this.userInfoButtonKey===key)return;this.hideUserInfoButton();
try{
this.userInfoButton=this.P.wx.createUserInfoButton({type:'text',text:'',style:st,withCredentials:true,lang:'zh_CN'});this.userInfoButtonKey=key;
this.userInfoButton.onTap(d=>{
if(m==='login')return this.syncProgress(d);
if(d?.userInfo)this.accountAction(async()=>{if(d.rawData&&d.signature){try{await s.updateUserInfo(d);this.P.toast('微信资料已同步');return;}catch(e){if(e?.status!==401)throw e;}}if(await s.bindWechatProfile(d))this.P.toast('微信资料已同步');});
});
}catch(_){}
};
P.editNickname=function(){
const s=this.app.account,web=this.P.web;
if(this.activeDialog||this.nicknameSaving)return;
if(!s.token){
  if(!web)return;
  const current=this.P.getStorage?.('yuyue.web.nickname')||'';
  this.openDialog({title:'设置本机昵称',value:current,input:true,placeholder:'输入游戏昵称',maxLength:48,icon:'users',body:'昵称可使用 1–24 个字符，保存在当前浏览器。',action:'保存昵称',validate:v=>!v.trim()||[...v.trim()].length>24?'请输入 1–24 个字符的昵称':'',submit:v=>{
    const clean=v.trim().slice(0,24);
    this.P.setStorage?.('yuyue.web.nickname',clean);
    this.notify('昵称已更新');
    this.app.requestDraw();
  }});
  return;
}
this.openDialog({title:'修改昵称',value:s.user?.nickname||'',input:true,placeholder:'输入游戏昵称',maxLength:48,icon:'users',body:'昵称可使用 1–24 个字符。',action:'保存昵称',validate:v=>!v.trim()||[...v.trim()].length>24?'请输入 1–24 个字符的昵称':'',submit:v=>{this.nicknameSaving=true;this.accountAction(async()=>{await s.updateNickname(v);this.notify('昵称已修改');}).finally(()=>{this.nicknameSaving=false;this.syncUserInfoButton();this.app.requestDraw();});}});
};
P.linkBrowser=function(){
const ac=this.app.account;if(!ac.token||this.activeDialog)return;
const code=v=>v.replace(/[ -]/g,'').toUpperCase();
this.openDialog({title:'关联网页',input:true,maxLength:14,placeholder:'输入 8 位关联码',body:'请填写网页「关联微信」窗口中的关联码。',action:'关联网页',icon:'share',validate:v=>/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/.test(code(v))?'':'请输入有效的 8 位关联码',submit:v=>this.accountAction(async()=>{await ac.request('/api/account/link/confirm','POST',{code:code(v)});this.notify('网页已关联，返回浏览器继续');})});
};
P.openProgressChoice=function(next){const s=this.app.account;if(!s.conflict)return;this.hideUserInfoButton();this.app.show('account');this.progressChoice={remote:s.conflict,owner:s.user?.id,selected:null,busy:false,error:'',continueOnline:next};this.draw();};
P.confirmProgressChoice=async function(){
const ch=this.progressChoice,s=this.app.account;if(!ch||ch.busy||!ch.selected)return;
if(s.user?.id!==ch.owner||s.conflict!==ch.remote){ch.remote=s.conflict;ch.owner=s.user?.id;ch.selected=null;ch.error='进度已发生变化，请重新查看后选择';return;}
ch.busy=true;ch.error='';
try{await s.resolve(ch.selected);if(s.conflict||s.pending)throw Error('进度尚未确认，请重试');if(this.progressChoice!==ch||this.app.screen!=='account')return;this.progressChoice=null;if(ch.continueOnline)await ch.continueOnline();else this.P.toast('游戏进度已确认');}
catch(e){if(this.progressChoice===ch){if(s.conflict!==ch.remote){ch.remote=s.conflict;ch.selected=null;}ch.error=e?.message||'确认失败，请检查网络后重试';}}
finally{ch.busy=false;}
};
P.switchAccountTab=function(next){
const cur=this.accountTab||'overview';if(cur===next)return;
const fi=Math.max(0,TABS.findIndex(t=>t[0]===cur)),ti=Math.max(0,TABS.findIndex(t=>t[0]===next));
this.accountTabAnim={from:fi,to:ti,at:this.now,dir:ti>=fi?1:-1};this.accountTab=next;this.accountHistoryChar=null;this.scroll['profile-content']=0;this.app.requestDraw();
};
P.accountProgress=function(){
const ch=this.progressChoice,s=this.app.account,Y=this.YY,W=this.W,H=this.H,T=this.text.bind(this),B=this.button.bind(this),remote=s.conflict||ch.remote,gap=16,cw=(W-PAD*2-gap)/2,top=114,ht=H-200;
this.hideUserInfoButton();this.userInfoRect=null;this.inkBackdrop('page');
this.header('确认游戏进度','',()=>{if(!ch.busy){this.progressChoice=null;this.app.show('account');}});
T('微信已登录 · 本机与云端记录不同',PAD,74,14,C.text,800);T('请选择继续使用的一份，确认前不会替换进度。',PAD,96,11.5,C.sub,550);
[[0,'local','本机进度',s.capture()],[1,'cloud','云端进度',remote?.save]].forEach(([i,k,l,sv])=>{
const x=PAD+i*(cw+gap),sm=Y.CloudSave.summary(sv),p=sv?.profile||{},sel=ch.selected===k,col=sel?C.gold:C.cyan;
this.kb(x,top,cw,ht,col,{slantL:i?0:5,slantR:i?5:0,accentWidth:sel?3.2:2,top:sel?'#2a4459':'#1b3145',rimAlpha:sel?.88:.42,glowAlpha:sel?.22:.1});
T(l,x+18,top+24,17,col,850);this.chip(sel?'已选择':'点按选择',x+cw-14,top+24,sel?C.gold:C.sub,{align:RT,size:10,h:19,icon:sel?'check':null});
T(`${sm.stages} 关 · ${sm.stars} 星`,x+18,top+58,20,C.text,900);
T(`角色 ${sm.chars} 位 · 对局 ${p.battles?.total||0} 场 · 获胜 ${p.battles?.wins||0} 场`,x+18,top+88,11.5,C.sub,600,LT,cw-36);
T('当前角色：'+Y.charName(p.sel?.char||'dingding'),x+18,top+112,11.5,C.sub,600,LT,cw-36);
if(ht>144)T(k==='local'?'保留当前设备上的记录':'载入这个微信账号保存的记录',x+18,top+138,10.5,C.dim,500,LT,cw-36);
hit(this,'progress-'+k,x,top,cw,ht,()=>{ch.selected=k;ch.error='';},{disabled:ch.busy});
});
T(ch.error||'角色、战绩、成就与设置会随所选进度一起使用。',PAD,H-68,11,ch.error?C.red:C.dim,550,LT,W-PAD*2);
const bw=Math.min(300,(W-PAD*2-gap)*.55),by=H-52;
B('progress-cancel','暂不处理',W/2-bw-gap/2,by,bw,38,()=>{this.progressChoice=null;this.app.show('account');},{disabled:ch.busy,size:13});
B('progress-confirm',ch.busy?'正在确认…':!ch.selected?'请先选择一份进度':ch.continueOnline?'确认并继续联机':ch.selected==='local'?'确认保留本机':'确认使用云端',W/2+gap/2,by,bw,38,()=>this.confirmProgressChoice(),{disabled:ch.busy||!ch.selected,primary:true,size:13});
};
P.account=function(){
if(this.progressChoice)return this.accountProgress();
const a=this.app,s=a.account,W=this.W,H=this.H,g=this.g,logged=!!s.token&&!!s.user,still=this.P.web?.reducedMotion?.();
const T=this.text.bind(this),R=this.rect.bind(this),O=this.circle.bind(this),I=this.icon.bind(this),AL=this.alpha.bind(this),B=this.button.bind(this),BR=this.bar.bind(this),CH=this.chip.bind(this),PR=this.isPressed.bind(this),K=this.kb.bind(this),GR=this.grad.bind(this);
this.inkBackdrop('page');this.userInfoRect=null;this.header('个人资料','',()=>a.back(),'back',logged&&!this.P.web?224:124);
if(s.conflict)B('account-progress','确认游戏进度',this.capL-124,12,124,34,()=>this.openProgressChoice(),{size:12,icon:'shield',color:C.gold});
else if(s.enabled&&this.P.web&&logged)B('web-cloud','微信云存档',this.capL-124,12,124,34,()=>this.P.web.openAccount(s),{size:12,icon:'shield',color:C.gold});
else if(logged&&!this.P.web){
  const busy=!!(s.logging||s.writing||s.syncing);
  B('account-sync',busy?'同步中…':'同步进度',this.capL-222,12,100,34,()=>this.syncProgress(),{size:12,icon:'retry',disabled:busy});
  B('account-link','关联网页',this.capL-114,12,114,34,()=>this.linkBrowser(),{size:12,icon:'share'});
}
const Y=this.YY,p=Y.Profile,A=Y.AIChallenge,tab=this.accountTab||'overview',b=p.d.battles||{total:0,wins:0,characters:{},history:[]},eq=A.equipped(),col=eq?.color||C.gold;
const x=PAD,w=W-PAD*2,top=Math.max(62,this.capB+5),bot=H-14,h=bot-top,side=Math.round(Math.max(182,Math.min(220,w*.285))),rx=x+side+16,rw=w-side-16;
const ep=still?1:this.enterProgress(0,.22),cid=a.myChar(),acc=eq?.color||this.vibrantAccent(Y.lookOf(cid)?.shirt,C.cyan)||C.gold;
g.save();g.globalAlpha*=.86+.14*ep;g.translate((1-ep)*-6,0);
K(x,top,side,h,acc,{slantL:5,accentWidth:2.8,top:'#223b52',rimAlpha:.62,glowAlpha:.18});
this.inkTicks(x+6,top+6,side-12,h-12,AL(acc,.26),6,4);
const capH=Math.min(98,h*.34);
g.save();this.bladePath(x+2,top+2,side-4,h-4,5,0);g.clip();
g.fillStyle=GR(x,top,x+side,top+capH,[[0,AL(acc,.22)],[.55,'rgba(26,48,70,.42)'],[1,TR]]);g.fillRect(x,top,side,capH);
for(let i=0;i<4;i++){g.strokeStyle=AL(acc,.18-i*.03);g.lineWidth=.9;g.beginPath();g.arc(x+side*.92,top-6,26+i*9,.22,1.65);g.stroke();}
this.shuttle(x+side-24,top+28,36,.09);R(x+10,top+capH-1,side-20,1,AL(acc,.3),0);g.restore();
const cx=x+side/2,avR=Math.min(30,h*.102,side*.165),avY=top+Math.max(46,capH*.64),pu=still?.45:.5+.5*Math.sin(this.now*2.4);
O(cx,avY,avR+7+pu*2.2,null,AL(acc,.14+pu*.14),1.1);O(cx,avY,avR+3.5,null,AL(acc,.36),.9);
if(!still){g.save();g.translate(cx,avY);g.rotate(this.now*.45);g.strokeStyle=AL(C.goldHi,.62);g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.arc(0,0,avR+3.5,-.4,.55);g.stroke();g.restore();}
this.playerAvatar(logged?s.user:null,cid,cx,avY,avR,acc,2.2);
const localNick=this.P.web?(this.P.getStorage?.('yuyue.web.nickname')||''):'';
const ny=avY+avR+18,iy=ny+20,it=logged?'ID '+s.user.id:s.cachedUser?'本机进度 · 可同步':this.P.web?(s.enabled?'本机存档 · 可关联云端':'本机浏览器存档'):'仅存本机 · 登录可同步',iw=Math.min(side-20,Math.max(98,this.measure(it,9.5,650)+18));
T(s.cachedUser?.nickname||localNick||'球馆新人',cx,ny,Math.min(18.5,side*.095),C.text,850,CN,side-22);
R(cx-iw/2,iy-8.5,iw,17,DK+'.58)',8.5,LN+'.16)',.8);T(it,cx,iy+.5,9.5,C.dim,600,CN,iw-10);
const ty=iy+18,th=36,tx=x+12,tw=side-24,tp=PR('account-title')?1:0;
R(tx,ty+tp,tw,th,eq?GR(tx,ty,tx+tw,ty+th,[[0,AL(col,.2)],[1,'#0c1826']]):'#0c1826',7,AL(col,eq?.65:.28),eq?1.2:1);
if(eq&&!still)this.inkSheen(tx,ty,tw,th,{radius:7,period:4.4,alpha:.16,color:col});
if(eq)A.drawCrest(g,tx+18,ty+th/2+tp,22,eq,this.now);else I('trophy',tx+18,ty+th/2+tp,14,C.dim);
T(eq?eq.name:'选择成就称号',tx+34,ty+th/2+.5+tp,12,eq?col:C.sub,eq?850:700,LT,tw-50);I('next',tx+tw-12,ty+th/2+tp,10,eq?col:C.dim);
hit(this,'account-title',tx,ty,tw,th,()=>this.switchAccountTab('achievements'),{label:eq?eq.name:'选择成就称号'});
const bh=31;
if(logged){
const wxB=!!this.P.wx.createUserInfoButton,ky=bot-(wxB?bh*2+17:bh+10);
B('account-nickname',this.nicknameSaving?'保存中…':'修改昵称',x+12,ky,side-24,bh,()=>this.editNickname(),{size:12,disabled:!!this.nicknameSaving});
if(wxB){const wy=bot-bh-10;this.userInfoRect={mode:'userinfo',x:x+12,y:wy,w:side-24,h:bh};B('account-userinfo','使用微信资料',x+12,wy,side-24,bh,()=>{},{size:12,tone:'good'});}
}else{
const web=this.P.web,ly=bot-bh-12,dis=s.status==='logging'||!s.enabled;
if(web){
  const hasCloud=s.enabled;
  const nyBtn=hasCloud?ly-bh-7:ly;
  B('account-nickname','修改昵称',x+12,nyBtn,side-24,bh,()=>this.editNickname(),{size:12});
  if(hasCloud){
    B('account-login','关联云存档',x+12,ly,side-24,bh,()=>web.openAccount(s),{tone:'good',size:12.5,disabled:dis});
    if(!dis&&!still)this.inkSheen(x+12,ly,side-24,bh,{radius:8,period:3.4,alpha:.2,color:C.green});
  }
  this.hideUserInfoButton();
}else{
  B('account-login',s.status==='logging'?'登录中…':s.cachedUser?'同步微信进度':'微信登录',x+12,ly,side-24,bh,()=>this.syncProgress(),{tone:'good',size:13,disabled:dis});
  if(!dis&&!still)this.inkSheen(x+12,ly,side-24,bh,{radius:8,period:3.4,alpha:.2,color:C.green});
  if(!dis&&!s.cachedUser&&this.P.wx.createUserInfoButton)this.userInfoRect={mode:'login',x:x+12,y:ly,w:side-24,h:bh};else this.hideUserInfoButton();
}
}
g.restore();
const bw=(rw-20)/4,ci=Math.max(0,TABS.findIndex(t=>t[0]===tab)),an=this.accountTabAnim;
const si=an&&!still?an.from+(an.to-an.from)*this.easeOut(c01((this.now-an.at)/.18)):ci,px=rx+4+si*(bw+4);
R(rx,top,rw,34,GR(rx,top,rx+rw,top+34,[[0,'#172b3f'],[1,'#0e1d2e']]),7,LN+'.22)',1);
R(px,top+3,bw,28,GR(px,top,px,top+34,[[0,AL(col,.32)],[1,AL(col,.12)]]),5,AL(col,.82),1.1);R(px+10,top+29.8,Math.max(10,bw-20),2,col,1);
TABS.forEach(([v,l,ic],i)=>{
const sel=v===tab,bx=rx+4+i*(bw+4),bid='profile-tabs-'+v;
if(!sel&&PR(bid))R(bx,top+3,bw,28,'rgba(255,255,255,.07)',5);
if(bw>=72){const sx=bx+(bw-(this.measure(l,12,sel?850:650)+16))/2;I(ic,sx+6,top+17,11.5,sel?col:C.dim);T(l,sx+16,top+17.5,12,sel?C.goldHi:C.sub,sel?850:650,LT,bw-22);}
else T(l,bx+bw/2,top+17.5,12,sel?C.goldHi:C.sub,sel?850:650,CN,bw-6);
hit(this,bid,bx,top,bw,34,()=>this.switchAccountTab(v),{label:l});
});
const sy=top+44,sh=bot-sy,rate=(wn,tt)=>tt?Math.round(wn/tt*100)+'%':'—';
const ta=an&&!still?this.easeOut(c01((this.now-an.at)/.18)):1,ts=(1-ta)*7*(an?.dir||1),ga=still?1:Math.min(this.enterProgress(.04,.34),ta);
if(tab==='overview'){
g.save();g.globalAlpha*=.82+.18*ta;g.translate(ts,0);
const kh=Math.min(76,Math.max(64,sh*.3)),cw=(rw-18)/3,st=streak(b.history),wr=b.total?b.wins/b.total:0,c2=rx+cw+9,c3=rx+(cw+9)*2,gr=Math.min(20,kh*.29),gx=c3+cw-gr-13,gy=sy+kh/2+2,pct=c01(wr)*c01(ga);
K(rx,sy,cw,kh,C.cyan,{slantL:4});T('完成对局',rx+12,sy+16,10.5,C.dim,750);I('racket',rx+cw-15,sy+16,12,AL(C.cyan,.72));
T(String(b.total),rx+12,sy+kh*.54,22,C.text,900,LT,cw-24);T(b.total?`${b.wins} 胜 · ${Math.max(0,b.total-b.wins)} 负`:'等待首场开赛',rx+12,sy+kh-12,9.5,C.dim,600,LT,cw-24);
K(c2,sy,cw,kh,C.gold,{top:'#243a4c'});T('获胜场次',c2+12,sy+16,10.5,C.dim,750);
if(st>=2)CH(st+' 连胜',c2+cw-8,sy+16,C.gold,{align:RT,size:9,h:16});else I('star',c2+cw-15,sy+16,12,AL(C.gold,.72));
T(String(b.wins),c2+12,sy+kh*.54,22,C.goldHi,900,LT,cw-24);BR(c2+12,sy+kh-13,cw-24,3.2,wr,C.gold);
K(c3,sy,cw,kh,C.green,{top:'#1a3843'});T('总胜率',c3+12,sy+16,10.5,C.dim,750);T(rate(b.wins,b.total),c3+12,sy+kh*.57,21,C.green,900,LT,Math.max(40,cw-gr*2-28));
g.save();g.lineWidth=4.5;g.lineCap='round';g.strokeStyle=LN+'.16)';g.beginPath();g.arc(gx,gy,gr,0,TAU);g.stroke();
if(pct>.005){const e=-Math.PI/2+TAU*pct;g.strokeStyle=C.green;g.beginPath();g.arc(gx,gy,gr,-Math.PI/2,e);g.stroke();O(gx+Math.cos(e)*gr,gy+Math.sin(e)*gr,2.4,'#fff8ec');}
g.restore();T(b.total?String(Math.round(wr*100)):'—',gx,gy+.5,10.5,C.text,850,CN,gr*1.6);
const rec=b.history.slice(0,10),rwins=rec.filter(r=>r.won).length,ry=sy+kh+10,rh=Math.min(72,Math.max(60,sh*.28));
this.inkPanel(rx,ry,rw,rh,{radius:9,accent:C.cyan,glowAlpha:.07,court:false});R(rx+12,ry+13,3,12,C.cyan,1.5);T('最近表现',rx+20,ry+19,12,C.text,850);
T(rec.length?`近 ${rec.length} 场 · ${rwins} 胜 ${rec.length-rwins} 负`:'暂无对局记录',rx+rw-12,ry+19,10.5,rec.length?C.sub:C.dim,650,RT);
if(rec.length){
const mw=Math.min(34,(rw-78)/10),cy=ry+34,ch=Math.max(22,rh-44);R(rx+12,cy+ch/2,Math.max(0,rec.length*(mw+6)-6),1,LN+'.14)',0);
rec.forEach((r,i)=>{const xx=rx+12+i*(mw+6),tn=r.won?C.green:C.red;g.save();g.globalAlpha*=still?1:this.easeOut(c01(ta*1.25-i*.04));this.bladePath(xx,cy,mw,ch,3,0);g.fillStyle=AL(tn,i?.14:.24);g.fill();g.strokeStyle=AL(tn,i?.34:.72);g.lineWidth=i?.85:1.2;g.stroke();if(!i)R(xx+4,cy,mw-8,2,C.goldHi,1);T(r.won?'胜':'负',xx+mw/2,cy+ch/2+.5,11,tn,850,CN);g.restore();});
}else T('完成对战，留下你的第一笔球场战绩',rx+14,ry+rh*.68,11.5,C.dim,550,LT,rw-28);
const hy=ry+rh+10,hh=Math.max(66,bot-hy),hw=Math.round((rw-10)*.54),cx2=rx+hw+10,cw2=rw-hw-10,unl=A.titles.filter(t=>A.has(t.id)).length;
K(rx,hy,hw,hh,col,{slantL:4,accentWidth:2.5,pressed:PR('account-honors'),top:'#21384e',rimAlpha:.55,glowAlpha:.14});
A.drawCrest(g,rx+36,hy+hh/2,Math.min(46,hh-16),eq,this.now);
T(eq?.name||'荣誉之路',rx+68,hy+hh*.33,15,col,850,LT,hw-86);T(`已收集 ${unl} / ${A.titles.length} 枚成就`,rx+68,hy+hh*.6,10.5,C.sub,600,LT,hw-86);
BR(rx+68,hy+hh*.78,Math.max(24,hw-92),3.2,A.titles.length?unl/A.titles.length:0,col);I('next',rx+hw-14,hy+hh/2,11,AL(col,.8));
const tr=p.d.tournament||{records:{},progress:{}},ser=Y.Tournament?.series||[],sc=id=>sumC(tr.records?.[id]?.crowns),tc=ser.reduce((m,u)=>m+sc(u.id),0);
K(cx2,hy,cw2,hh,C.gold,{pressed:PR('account-cup-peek'),top:'#243844'});
T('锦标赛荣誉',cx2+12,hy+16,11.5,C.goldHi,850,LT,cw2-60);T(tc+' 冠',cx2+cw2-22,hy+16,11,tc?C.gold:C.dim,850,RT);I('next',cx2+cw2-12,hy+16,10,AL(C.gold,.75));
const sfY=hy+hh*.55,tg=(cw2-24)/3;
ser.forEach((u,idx)=>{const n=sc(u.id),tcx=cx2+12+tg*(idx+.5);trophy(this,u.id,tcx-10,sfY,Math.min(26,hh*.32),n>0);T('×'+n,tcx+10,sfY+1,10.5,n>0?u.color:C.dim,800,LT,26);});
T('羽冠试炼 · 最佳 '+(tr.progress?.best||0)+'/9 关',cx2+12,hy+hh-13,9.5,C.cyan,700,LT,cw2-24);g.restore();
hit(this,'account-honors',rx,hy,hw,hh,()=>this.switchAccountTab('achievements'),{label:'荣誉成就'});
hit(this,'account-cup-peek',cx2,hy,cw2,hh,()=>a.show('cupCabinet'),{label:'锦标赛奖杯柜'});
}else if(tab==='achievements'){
const trk=Y.Journey.data.tracked?'journey-'+Y.Journey.data.tracked:A.data.tracked;
const list=a.achievementEntries().sort((u,v)=>Number(v.id===trk)-Number(u.id===trk)||Number(v.earned)-Number(u.earned)),rh=100,goal=list.find(t=>t.id===trk);
if(goal){const dp=still?.5:.5+.5*Math.sin(this.now*3.2);O(rx+6,sy+11,3.5+dp*1.5,AL(C.gold,.25));O(rx+6,sy+11,2.4,C.goldHi);T('正在追踪 · '+goal.name,rx+16,sy+11,12,C.goldHi,850,LT,rw-122);}
else{R(rx,sy+5,3,12,C.gold,1.5);T('成就称号与纪念印记',rx+10,sy+11,12,C.goldHi,850,LT,rw-116);}
B('account-challenges','挑战进度',rx+rw-96,sy-2,96,26,()=>a.openAIChallenges('account'),{size:11,icon:'trophy'});
g.save();g.globalAlpha*=.84+.16*ta;
this.scrollArea('profile-content',rx,sy+30,rw,sh-30,list.length*rh,yy=>list.forEach((t,i)=>{
const y=yy+i*rh;if(y+rh<sy+24||y>bot+8)return;
const has=t.earned,on=!!t.titleId&&eq?.id===t.titleId,pg=t.progress,tk=trk===t.id,cw=rw-6,ch=rh-8,ac=tk||has?t.color:C.dim;
R(rx,y,cw,ch,GR(rx,y,rx+cw,y+ch,[[0,has?'#223c54':'#182d43'],[1,'#102033']]),10,AL(ac,tk?.76:has?.46:.16),tk?1.3:1);
if(has||tk)R(rx+1,y+9,2.8,ch-18,ac,1.4);R(rx+10,y+10,42,42,DK+'.56)',8,AL(ac,has?.45:.14),.9);A.drawCrest(g,rx+31,y+31,32,has?t:{color:C.dim},this.now);
T(t.name,rx+60,y+18,13.5,has?t.color:C.text,850,LT,cw-156);CH(pg.current+' / '+pg.total,rx+cw-10,y+18,has?C.green:C.gold,{align:RT,size:10,h:18});
T(t.description,rx+60,y+38,10.5,C.sub,550,LT,cw-72);BR(rx+60,y+53,cw-72,3.5,pg.total?pg.current/pg.total:0,has?C.green:t.color);
if(has){
if(!tk)T(t.titleId?'称号 · '+A.title(t.titleId).name:'纪念印记',rx+60,y+74,10,C.dim,650,LT,cw-160);
B('account-equip-'+t.id,on?'卸下称号':t.titleId?'佩戴称号':'已获得',rx+cw-94,y+62,84,26,()=>A.equip(on?null:t.titleId),{disabled:!t.titleId,selected:on,size:10.5,color:t.color});
if(tk)B('account-track-'+t.id,'结束追踪',rx+60,y+61,78,27,()=>a.trackAchievement(null),{size:10});
}else{
B('account-track-'+t.id,tk?'取消追踪':'追踪进度',rx+60,y+61,78,27,()=>a.trackAchievement(tk?null:t.id),{selected:tk,size:10,color:t.color});
B('account-go-'+t.id,'去完成',rx+cw-94,y+61,84,27,()=>a.goToAchievement(t.id),{primary:true,size:11,icon:'next'});
}
}));g.restore();
}else{
const hist=tab==='history',flt=hist?this.accountHistoryChar:null,rh=hist?52:58,off=flt?34:0;
const rows=hist?b.history.filter(r=>!flt||r.char===flt):Object.entries(b.characters).filter(([,v])=>v.total>0).sort((u,v)=>v[1].total-u[1].total);
if(flt){R(rx,sy,rw-6,28,'#122436',7,AL(C.gold,.38),1);this.roundPortrait(flt,rx+16,sy+14,10,C.gold,1.2);T(Y.charName(flt)+' · 交手记录（'+rows.length+' 场）',rx+32,sy+14.5,11.5,C.goldHi,800,LT,rw-130);B('history-all','全部战绩',rx+rw-88,sy+2,78,24,()=>{this.accountHistoryChar=null;this.scroll['profile-content']=0;},{size:10});}
if(!rows.length)this.emptyState('racket','还没有比赛记录','完成对战后，战绩将记录在这里',rx,sy+off,rw,sh-off,C.cyan);
g.save();g.globalAlpha*=.84+.16*ta;
this.scrollArea('profile-content',rx,sy+off,rw,sh-off,rows.length*rh,yy=>rows.forEach((row,i)=>{
const y=yy+i*rh;if(y+rh<sy+off-6||y>bot+8)return;
const cw=rw-6,ch=rh-6,bg=i%2?'#182d43':'#102032';
if(hist){
if(row.kind==='match-bot')row={...row,opponent:row.opponent.replace(/ · AI$/,''),opponentId:'',level:''};
const rc=row.won?C.green:C.red,pr=PR('battle-'+i);
R(rx,y,cw,ch,pr?'#25425d':bg,8,AL(rc,pr?.58:.22),.9);R(rx+1,y+7,3,ch-14,rc,1.5);R(rx+9,y+(ch-22)/2,22,22,AL(rc,.16),5,AL(rc,.46),.85);
T(row.won?'胜':'负',rx+20,y+ch/2+.5,11.5,rc,850,CN);this.battleLineup(row,rx+36,y,cw-150,ch);
T(Y.battleMode(row)+' · '+row.court.toUpperCase(),rx+cw-20,y+ch*.34,9.5,C.sub,700,RT,96);T(Y.battleTime(row.at),rx+cw-20,y+ch*.7,9,C.dim,550,RT,104);I('next',rx+cw-10,y+ch/2,9.5,C.dim);
hit(this,'battle-'+i,rx,y,cw,ch,()=>{this.battleDetail=row;this.battleDetailAt=this.now;});
}else{
const [id,v]=row,ca=this.vibrantAccent(Y.lookOf(id)?.shirt,C.cyan),pr=PR('character-history-'+id),wr=v.total?v.wins/v.total:0,nm=Y.charName(id);
R(rx,y,cw,ch,pr?'#25425d':bg,8,AL(ca,pr?.68:i?.2:.42),i?.9:1.15);R(rx+1,y+8,3,ch-16,ca,1.5);this.roundPortrait(id,rx+29,y+ch/2,17.5,ca,1.8);
T(nm,rx+56,y+ch*.34,13.5,C.text,850,LT,cw*.36);if(!i)CH('常用',rx+62+Math.min(cw*.36,this.measure(nm,13.5,850)),y+ch*.34,C.gold,{size:9,h:16});
T(`${v.total} 场 · ${v.wins} 胜 · 查看对局 ›`,rx+56,y+ch*.7,10,C.dim,600,LT,cw*.5-56);
T(rate(v.wins,v.total),rx+cw-16,y+ch*.36,19,wr>=.5?C.green:C.sub,900,RT);BR(rx+cw*.56,y+ch*.72,cw*.44-16,4,wr*ga,ca);
hit(this,'character-history-'+id,rx,y,cw,ch,()=>{this.accountTab='history';this.accountHistoryChar=id;this.accountTabAnim={from:2,to:1,at:this.now,dir:-1};this.scroll['profile-content']=0;});
}
}));g.restore();
}
this.syncUserInfoButton();
};
P.battleDetailPanel=function(){
const r=this.battleDetail,Y=this.YY,W=this.W,H=this.H,g=this.g,still=this.P.web?.reducedMotion?.(),tn=r.won?C.green:C.red,T=this.text.bind(this),R=this.rect.bind(this),AL=this.alpha.bind(this);
const op=still||this.battleDetailAt==null?1:this.easeOut(c01((this.now-this.battleDetailAt)/.2));
this.modalBase();this.header('对局详情',Y.battleTime(r.at),()=>{this.battleDetail=null;});
const top=Math.max(62,this.capB+4),left=Math.round((W-PAD*2-14)*.365),rx=PAD+left+14,rw=W-PAD-rx,ph=H-top-18,lx=PAD+left/2,ay=top+138,pL=PAD+left*.25,pR=PAD+left*.75;
g.save();g.globalAlpha*=.82+.18*op;g.translate(0,(1-op)*6);
this.kb(PAD,top,left,ph,tn,{slantL:5,accentWidth:3,top:r.won?'#1a3b42':'#3a2535',rimAlpha:.64,glowAlpha:.2});
this.inkTicks(PAD+6,top+6,left-12,ph-12,AL(tn,.28),6,4);
this.chip(r.won?'本场胜利':'本场失利',lx,top+24,tn,{align:CN,size:11,h:21,icon:r.won?'trophy':'racket'});
T(r.score.join(' : '),lx,top+70,36,C.text,900,CN,left-20);R(PAD+22,top+100,left-44,1,AL(tn,.28),0);
this.lineupPortrait(r.char,pL,ay,24,C.green);this.lineupPortrait(r.opponentChar,pR,ay,24,C.cyan);
R(lx-15,ay-11,30,22,DK+'.86)',6,AL(C.gold,.65),1);T('VS',lx,ay+.5,11,C.goldHi,900,CN);
T(Y.charName(r.char),pL,ay+38,12.5,C.text,850,CN,left*.44);T(r.opponentChar?Y.charName(r.opponentChar):'角色未记录',pR,ay+38,12.5,C.text,850,CN,left*.44);
T('你',pL,ay+58,10.5,C.green,700,CN);T(r.opponent,pR,ay+58,10.5,C.sub,650,CN,left*.44);
if(ph>=244)T('本场出战阵容',lx,top+ph-18,10.5,C.dim,600,CN,left-24);
this.inkPanel(rx,top,rw,ph,{radius:10,accent:C.cyan,glowAlpha:.08});
const ky=top+12,kh=44,kw=(rw-44)/3,ly=ky+kh+10;
[['比赛时长',Y.battleDuration(r.seconds),C.cyan],['完美 / 击球',r.perfect+' / '+r.hits,C.goldHi],['最长回合',r.longest+' 拍',C.green]].forEach(([k,v,c],idx)=>{const bx=rx+14+idx*(kw+8);R(bx,ky,kw,kh,DK+'.56)',6,AL(c,.26),.9);T(k,bx+kw/2,ky+13,9.5,C.dim,700,CN,kw-8);T(v,bx+kw/2,ky+31,13,c,850,CN,kw-8);});
const rows=[['对手',r.opponent],['对手身份',r.opponentId?'ID '+r.opponentId:r.kind==='tournament'?'赛事选手':r.mode==='ai'?'电脑 AI':r.mode==='local'?'同屏球友':['matchmaking','match-bot'].includes(r.kind)?'匹配球友':'好友'],['比赛',Y.battleMode(r)+' · '+r.court.toUpperCase()+(r.level?' · '+({easy:'简单',normal:'普通',hard:'困难',nightmare:'噩梦'}[r.level]):'')],['赛制与场馆',(r.target?r.target+' 分制':'分制未记录')+' · '+(Y.VENUES[r.venue]?.name||'场馆未记录')],['开赛时间',Y.battleTime(r.startedAt)],['结束时间',Y.battleTime(r.endedAt||r.at)],['结束方式',r.endReason||'正常完赛']];
this.scrollArea('battle-detail',rx+14,ly,rw-28,top+ph-ly-12,rows.length*34,yy=>rows.forEach(([l,v],i)=>{const y=yy+i*34;T(l,rx+18,y+16,11,C.dim,650);T(v,rx+rw-18,y+16,12,C.text,750,RT,rw-120);if(i<rows.length-1)R(rx+18,y+33,rw-36,1,C.line,0);}));
g.restore();
};
};
