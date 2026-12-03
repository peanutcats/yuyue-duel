'use strict';
module.exports=function install(UI,C,PAD){
  const P=UI.prototype;
  P.playerAvatar=function(identity,char,x,y,r){
    const img=this.YY.PlayerIdentity?.image(identity?.avatarUrl);
    if(!img)return this.roundPortrait(char,x,y,r,C.green,2);
    const g=this.g;g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();g.drawImage(img,x-r,y-r,r*2,r*2);g.restore();this.circle(x,y,r,null,C.green,2);
  };
  P.battleAvatar=function(row,x,y,r){
    if(row.opponentChar||row.opponentAvatar)return this.playerAvatar({avatarUrl:row.opponentAvatar},row.opponentChar||'lingfeng',x,y,r);
    this.circle(x,y,r,'#28435d',this.alpha(C.cyan,.3),1);this.icon('users',x,y,r,C.dim);
  };
  P.lineupPortrait=function(id,x,y,r,color){
    if(this.YY.CHARS.some(c=>c.id===id))return this.roundPortrait(id,x,y,r,color,1.5);
    this.circle(x,y,r,'#28435d',C.dim,1);this.text('?',x,y,14,C.dim,800,'center');
  };
  P.battleLineup=function(row,x,y,w){
    const Y=this.YY,center=x+w/2,slot=(w-60)/2,nameW=Math.max(24,slot-44);
    this.lineupPortrait(row.char,x+16,y+22,14,C.green);
    this.text(Y.charName(row.char),x+36,y+14,11.5,C.text,800,'left',nameW);
    this.text('你',x+36,y+31,9,C.green,600,'left',nameW);
    this.text(row.score.join(' : '),center,y+22,17,C.text,900,'center',60);
    this.lineupPortrait(row.opponentChar,x+w-16,y+22,14,C.cyan);
    this.text(row.opponentChar?Y.charName(row.opponentChar):'角色未记录',x+w-36,y+14,11.5,C.text,800,'right',nameW);
    this.text(row.opponent||'对手',x+w-36,y+31,9,C.sub,500,'right',nameW);
  };
  P.accountAction=function(fn){return Promise.resolve().then(fn).catch(e=>this.P.toast(e.message||e.errMsg||'操作失败，请重试'));};
  P.hideUserInfoButton=function(){this.userInfoButton?.destroy();this.userInfoButton=null;this.userInfoButtonKey=null;};
  P.syncUserInfoButton=function(){
    const a=this.app,s=a.account,b=this.userInfoRect;
    if(a.screen!=='account'||this.progressChoice||this.battleDetail||this.isPortrait||this.P.hidden()||this.accountModal||this.nicknameSaving||s?.conflict||!s?.token||!b||!this.P.wx.createUserInfoButton){this.hideUserInfoButton();return;}
    const style={left:this.originX+b.x*this.scale,top:this.originY+b.y*this.scale,width:b.w*this.scale,height:b.h*this.scale,fontSize:14*this.scale,lineHeight:b.h*this.scale,color:'#edf5fc',backgroundColor:'#2c4c63',borderColor:'#a4c99b',borderWidth:1,borderRadius:4*this.scale,textAlign:'center'};
    const key=JSON.stringify(style)+s.token;if(this.userInfoButtonKey===key)return;this.hideUserInfoButton();
    try{
      this.userInfoButton=this.P.wx.createUserInfoButton({type:'text',text:'使用微信资料',style,withCredentials:true,lang:'zh_CN'});this.userInfoButtonKey=key;
      this.userInfoButton.onTap(d=>{if(!d.userInfo||!d.rawData||!d.signature)return;this.accountAction(async()=>{await s.updateUserInfo(d);this.P.toast('资料已保存');});});
    }catch(_){/* Nickname editing and login remain available without this optional control. */}
  };
  P.editNickname=function(){
    const s=this.app.account;if(!s.token||this.accountModal||this.nicknameSaving)return;
    this.accountModal=true;this.hideUserInfoButton();
    try{this.P.wx.showModal({title:'修改昵称',editable:true,content:s.user?.nickname||'',placeholderText:'1–24 个字符',confirmText:'保存',confirmColor:'#188958',
      success:r=>{if(!r.confirm)return;this.nicknameSaving=true;this.accountAction(async()=>{await s.updateNickname(r.content);this.P.toast('昵称已修改');}).finally(()=>{this.nicknameSaving=false;});},
      complete:()=>{this.accountModal=false;this.syncUserInfoButton();},
    });}catch(e){this.accountModal=false;this.syncUserInfoButton();this.P.toast(e.message||'暂时无法修改昵称');}
  };
  P.linkBrowser = function () {
    const account = this.app.account;
    if (!account.token || this.accountModal) return;
    this.accountModal = true;
    this.hideUserInfoButton();
    const complete = () => { this.accountModal = false; this.syncUserInfoButton(); };
    try {
      this.P.wx.showModal({
        title: '关联网页', editable: true, placeholderText: '请输入网页上的 8 位关联码', confirmText: '关联',
        success: result => {
          if (!result.confirm) return;
          const code = String(result.content || '').replace(/[ -]/g, '').toUpperCase();
          if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/.test(code)) return this.P.toast('请输入有效的 8 位关联码');
          this.accountAction(async () => {
            await account.request('/api/account/link/confirm', 'POST', { code });
            this.P.toast('网页已关联，返回浏览器继续');
          });
        },
        complete,
      });
    } catch (_) { complete(); this.P.toast('暂时无法打开网页关联'); }
  };
  P.openProgressChoice=function(continueOnline){
    const s=this.app.account;if(!s.conflict)return;
    this.hideUserInfoButton();this.app.show('account');
    this.progressChoice={remote:s.conflict,owner:s.user?.id,selected:null,busy:false,error:'',continueOnline};
    this.draw();
  };
  P.confirmProgressChoice=async function(){
    const choice=this.progressChoice,s=this.app.account;
    if(!choice||choice.busy||!choice.selected)return;
    if(s.user?.id!==choice.owner||s.conflict!==choice.remote){
      choice.remote=s.conflict;choice.owner=s.user?.id;choice.selected=null;
      choice.error='进度已发生变化，请重新查看后选择';return;
    }
    choice.busy=true;choice.error='';
    try{
      await s.resolve(choice.selected);
      if(s.conflict||s.pending)throw Error('进度尚未确认，请重试');
      if(this.progressChoice!==choice||this.app.screen!=='account')return;
      this.progressChoice=null;
      if(choice.continueOnline)await choice.continueOnline();
      else this.P.toast('游戏进度已确认');
    }catch(e){
      if(this.progressChoice===choice){
        if(s.conflict!==choice.remote){choice.remote=s.conflict;choice.selected=null;}
        choice.error=e?.message||'确认失败，请检查网络后重试';
      }
    }finally{choice.busy=false;}
  };
  P.accountProgress=function(){
    const choice=this.progressChoice,s=this.app.account,Y=this.YY,W=this.W,H=this.H;
    this.hideUserInfoButton();this.userInfoRect=null;this.inkBackdrop('page');
    this.header('确认游戏进度','',()=>{if(!choice.busy){this.progressChoice=null;this.app.show('account');}});
    const remote=s.conflict||choice.remote;
    this.text('微信已登录 · 本机与云端记录不同',PAD,76,14,C.text,700);
    this.text('请选择继续使用的一份，确认前不会替换进度。',PAD,100,12,C.sub,500);
    const gap=18,cw=(W-PAD*2-gap)/2,top=122,bottom=H-92,ch=bottom-top;
    for(const [i,key,label,save]of [[0,'local','本机进度',s.capture()],[1,'cloud','云端进度',remote?.save]]){
      const x=PAD+i*(cw+gap),summary=Y.CloudSave.summary(save),p=save?.profile||{},selected=choice.selected===key,color=selected?C.gold:C.cyan;
      this.card(x,top,cw,ch,{radius:14,stroke:this.alpha(color,selected?.9:.35)});
      this.text(label,x+18,top+24,18,color,800);
      this.text(selected?'已选择':'点按选择',x+cw-18,top+24,11,selected?C.gold:C.sub,600,'right');
      this.text(`${summary.stages} 关  ·  ${summary.stars} 星`,x+18,top+57,20,C.text,800);
      this.text(`角色 ${summary.chars} 位  ·  对局 ${p.battles?.total||0} 场  ·  获胜 ${p.battles?.wins||0} 场`,x+18,top+87,12,C.sub,500,'left',cw-36);
      this.text(`当前角色：${Y.charName(p.sel?.char||'dingding')}`,x+18,top+113,12,C.sub,500,'left',cw-36);
      if(ch>150)this.text(key==='local'?'保留当前设备上的记录':'载入这个微信账号保存的记录',x+18,top+140,11,C.dim,500,'left',cw-36);
      this.buttons.push({id:'progress-'+key,x,y:top,w:cw,h:ch,disabled:choice.busy,onClick:()=>{choice.selected=key;choice.error='';}});
    }
    this.text(choice.error||'角色、战绩、成就与设置会随所选进度一起使用。',PAD,H-72,11,choice.error?C.red:C.dim,500,'left',W-PAD*2);
    const bw=Math.min(300,(W-PAD*2-gap)*.55),by=H-54;
    this.button('progress-cancel','暂不处理',W/2-bw-gap/2,by,bw,40,()=>{this.progressChoice=null;this.app.show('account');},{disabled:choice.busy,size:13});
    const label=choice.busy?'正在确认…':!choice.selected?'请先选择一份进度':choice.continueOnline?'确认并继续联机':choice.selected==='local'?'确认保留本机':'确认使用云端';
    this.button('progress-confirm',label,W/2+gap/2,by,bw,40,()=>this.confirmProgressChoice(),{disabled:choice.busy||!choice.selected,primary:true,size:13});
  };
  P.account=function(){
    if(this.progressChoice)return this.accountProgress();
    const a=this.app,s=a.account,W=this.W,H=this.H,logged=!!s.token&&!!s.user;
    this.inkBackdrop('page');
    this.userInfoRect=null;
    this.header('个人资料','',()=>a.back());
    if(s.conflict)this.button('account-progress','确认游戏进度',this.capL-124,12,124,34,()=>this.openProgressChoice(),{size:12,icon:'shield',color:C.gold});
    else if (s.enabled && this.P.web && logged) this.button('web-cloud', '微信云存档', this.capL - 124, 12, 124, 34, () => this.P.web.openAccount(s), { size: 12, icon: 'shield', color: C.gold });
    else if (logged && !this.P.web) this.button('account-link', '关联网页', this.capL - 114, 12, 114, 34, () => this.linkBrowser(), { size: 12, icon: 'share' });
    const Y=this.YY,p=Y.Profile,A=Y.AIChallenge,tab=this.accountTab||'overview',b=p.d.battles||{total:0,wins:0,characters:{},history:[]},equipped=A.equipped();
    const x=PAD,w=W-PAD*2,top=68,side=Math.min(214,w*.28),gap=20,rx=x+side+gap,rw=w-side-gap,bottom=H-16,col=equipped?.color||C.gold;
    this.card(x,top,side,bottom-top,{radius:18,stroke:this.alpha(col,.5),glow:this.alpha(col,.14)});
    // Fine court lines and a feather crest frame the player's identity.
    const g=this.g;g.save();g.beginPath();g.rect(x+1,top+1,side-2,bottom-top-2);g.clip();
    const capH=96;
    this.rect(x+1,top+1,side-2,capH,this.grad(x,top,x+side,top+capH,[[0,'#385773'],[.58,'#29455d'],[1,'#1d3349']]),14);
    for(let i=0;i<4;i++){
      g.strokeStyle='rgba(205,198,173,.27)';g.lineWidth=1;g.beginPath();g.arc(x+side*.9,top-9,30+i*8,.24,1.62);g.stroke();
    }
    this.rect(x+8,top+capH-2,side-16,1,this.alpha(col,.32),1);
    g.restore();
    this.circle(x+side/2,top+68,38,null,this.alpha(col,.28),1.2);
    this.playerAvatar(logged?s.user:null,a.myChar(),x+side/2,top+68,31);
    this.text(logged?s.user.nickname:'球馆新人',x+side/2,top+122,19,C.text,800,'center',side-24);
    this.text(logged?'ID '+s.user.id:'登录后同步资料',x+side/2,top+145,9.5,C.dim,500,'center',side-24);
    this.button('account-title',equipped?equipped.name:'选择成就称号',x+14,top+171,side-28,34,()=>{this.accountTab='achievements';this.scroll['profile-content']=0;},{icon:'trophy',color:col,size:12,selected:!!equipped});
    const by=bottom-(logged&&this.P.wx.createUserInfoButton?84:44);
    if(logged){
      this.button('account-nickname',this.nicknameSaving?'保存中…':'修改昵称',x+14,by,side-28,32,()=>this.editNickname(),{size:12,disabled:!!this.nicknameSaving});
      if(this.P.wx.createUserInfoButton){this.userInfoRect={x:x+14,y:bottom-44,w:side-28,h:32};this.button('account-userinfo','使用微信资料',x+14,bottom-44,side-28,32,()=>{},{size:12,tone:'good'});}
    }else{
      this.hideUserInfoButton();
      const web = this.P.web;
      this.button('account-login', web ? '关联微信' : s.status==='logging'?'登录中…':'微信登录', x+14, by, side-28, 32,
        () => web ? web.openAccount(s) : this.accountAction(() => s.login()), { tone:'good', size:13, disabled:s.status==='logging'||!s.enabled });
    }
    this.seg('profile-tabs',rx,top,rw,34,[['overview','总览'],['history','战绩'],['characters','角色'],['achievements','成就']],tab,v=>{this.accountTab=v;this.accountHistoryChar=null;this.scroll['profile-content']=0;},{size:12});
    const sy=top+48,sh=bottom-sy,rate=(wins,total)=>total?Math.round(wins/total*100)+'%':'—';
    if(tab==='overview'){
      const cells=[['完成对局',String(b.total)],['获胜场次',String(b.wins)],['总胜率',rate(b.wins,b.total)]],cw=(rw-20)/3;
      cells.forEach(([label,value],i)=>this.statCell(rx+i*(cw+10),sy,cw,76,label,value,i===2?C.green:C.text));
      const recent=b.history.slice(0,10),wins=recent.filter(r=>r.won).length,ry=sy+92;
      this.card(rx,ry,rw,70,{radius:12});
      this.text('最近表现',rx+14,ry+18,12,C.text,800);
      this.text(recent.length?`${wins} 胜 / ${recent.length} 场`:'暂无对局',rx+rw-14,ry+18,11,C.sub,600,'right');
      recent.forEach((r,i)=>{const bw=Math.min(30,(rw-28-9*6)/10),xx=rx+14+i*(bw+6);this.rect(xx,ry+35,bw,23,this.alpha(r.won?C.green:C.red,.15),6);this.text(r.won?'胜':'负',xx+bw/2,ry+46,11,r.won?C.green:C.red,800,'center');});
      if(!recent.length)this.text('完成对战，留下你的第一笔战绩',rx+14,ry+47,12,C.dim,500,'left',rw-28);
      const hy=ry+84,hh=bottom-hy,unlocked=A.titles.filter(t=>A.has(t.id)).length;
      this.card(rx,hy,rw,hh,{radius:12,stroke:this.alpha(col,.3)});
      A.drawCrest(g,rx+42,hy+hh/2,Math.min(52,hh-10),equipped,this.now);
      this.text(equipped?.name||'荣誉之路',rx+80,hy+hh/2-12,16,col,800,'left',rw-100);
      this.text(`已收集 ${unlocked} / ${A.titles.length} 枚成就`,rx+80,hy+hh/2+12,11,C.sub,500,'left',rw-100);
      this.buttons.push({id:'account-honors',x:rx,y:hy,w:rw,h:hh,onClick:()=>{this.accountTab='achievements';}});
    }else if(tab==='achievements'){
      const tracked=Y.Journey.data.tracked?'journey-'+Y.Journey.data.tracked:A.data.tracked;
      const list=a.achievementEntries().sort((a,b)=>Number(b.id===tracked)-Number(a.id===tracked)||Number(b.earned)-Number(a.earned)),rh=100;
      const goal=list.find(t=>t.id===tracked);
      this.text(goal?'追踪 · '+goal.name:'成就称号与印记',rx,sy+8,12,C.gold,800,'left',rw-110);
      this.button('account-challenges','挑战进度',rx+rw-94,sy-4,94,26,()=>a.openAIChallenges('account'),{size:11,icon:'trophy'});
      this.scrollArea('profile-content',rx,sy+32,rw,sh-32,list.length*rh,yy=>list.forEach((t,i)=>{
        const y=yy+i*rh,has=t.earned,on=!!t.titleId&&equipped?.id===t.titleId,progress=t.progress,tracking=tracked===t.id;
        this.rect(rx,y,rw-6,rh-8,'#223b55',12,this.alpha(tracking||has?t.color:C.dim,tracking?.65:has?.35:.14));
        A.drawCrest(g,rx+29,y+30,34,has?t:{color:C.dim},this.now);
        this.text(t.name,rx+56,y+18,14,has?t.color:C.text,800,'left',rw-155);
        this.text(progress.current+' / '+progress.total,rx+rw-18,y+18,11,has?C.green:C.gold,700,'right',86);
        this.text(t.description,rx+56,y+39,10.5,C.sub,500,'left',rw-74);
        this.bar(rx+56,y+55,rw-74,3,progress.current/progress.total,t.color);
        if(has){
          if(!tracking)this.text(t.titleId?'称号 · '+A.title(t.titleId).name:'纪念印记',rx+56,y+77,10,C.dim,600,'left',rw-160);
          this.button('account-equip-'+t.id,on?'卸下称号':t.titleId?'佩戴称号':'已获得',rx+rw-100,y+66,82,26,()=>A.equip(on?null:t.titleId),{disabled:!t.titleId,selected:on,size:10,color:t.color});
          if(tracking)this.button('account-track-'+t.id,'结束追踪',rx+56,y+65,76,28,()=>a.trackAchievement(null),{size:10});
        }else{
          this.button('account-track-'+t.id,tracking?'取消追踪':'追踪进度',rx+56,y+65,76,28,()=>a.trackAchievement(tracking?null:t.id),{selected:tracking,size:10,color:t.color});
          this.button('account-go-'+t.id,'去完成',rx+rw-100,y+65,82,28,()=>a.goToAchievement(t.id),{primary:true,size:11,icon:'next'});
        }
      }));
    }else{
      const filter=tab==='history'?this.accountHistoryChar:null;
      const rows=tab==='history'?b.history.filter(r=>!filter||r.char===filter):Object.entries(b.characters).filter(([,v])=>v.total>0).sort((a,b)=>b[1].total-a[1].total),rh=tab==='history'?48:54;
      const offset=filter?30:0;
      if(filter){this.text(Y.charName(filter)+' · 交手记录',rx,sy+12,12,C.gold,800);this.button('history-all','全部战绩',rx+rw-86,sy,80,25,()=>{this.accountHistoryChar=null;this.scroll['profile-content']=0;},{size:10});}
      if(!rows.length)this.emptyState('racket','还没有比赛记录','',rx,sy,rw,sh);
      this.scrollArea('profile-content',rx,sy+offset,rw,sh-offset,rows.length*rh,yy=>rows.forEach((row,i)=>{
        const y=yy+i*rh;this.rect(rx,y,rw-6,rh-5,i%2?'#233d57':'#1a304c',8);
        if(tab==='history'){
          const col=row.won?C.green:C.red;
          this.rect(rx,y+9,3,rh-23,col,1);
          this.text(row.won?'胜':'负',rx+19,y+20,12,col,800,'center');
          this.battleLineup(row,rx+35,y,rw-144);
          this.text(Y.battleMode(row)+' · '+row.court.toUpperCase(),rx+rw-16,y+13,9,C.sub,600,'right',92);
          this.text(Y.battleTime(row.at),rx+rw-16,y+31,9,C.dim,500,'right',103);
          this.buttons.push({id:'battle-'+i,x:rx,y,w:rw-6,h:rh-5,onClick:()=>{this.battleDetail=row;}});
        }else{
          const [id,v]=row;this.roundPortrait(id,rx+27,y+24,16,C.cyan,1);
          this.text(Y.charName(id),rx+54,y+16,13,C.text,800,'left',rw*.35);
          this.text(`${v.total} 场 · ${v.wins} 胜 · 查看对局 ›`,rx+54,y+35,10,C.dim,500,'left',rw*.5-54);
          this.text(rate(v.wins,v.total),rx+rw-20,y+20,20,C.green,800,'right');
          this.bar(rx+rw*.56,y+35,rw*.44-20,3,v.wins/v.total,C.green);
          this.buttons.push({id:'character-history-'+id,x:rx,y,w:rw-6,h:rh-5,onClick:()=>{this.accountTab='history';this.accountHistoryChar=id;this.scroll['profile-content']=0;}});
        }
      }));
    }
    this.syncUserInfoButton();
  };
  P.battleDetailPanel=function(){
    const r=this.battleDetail,Y=this.YY,W=this.W,H=this.H;
    this.modalBase();this.header('对局详情',Y.battleTime(r.at),()=>{this.battleDetail=null;});
    const top=64,left=(W-PAD*2-16)*.35,rx=PAD+left+16,rw=W-PAD-rx;
    this.card(PAD,top,left,H-top-22,{radius:18,stroke:this.alpha(r.won?C.green:C.red,.36)});
    this.text(r.won?'胜利':'失利',PAD+left/2,top+28,15,r.won?C.green:C.red,800,'center');
    this.text(r.score.join(' : '),PAD+left/2,top+76,38,C.text,900,'center');
    this.lineupPortrait(r.char,PAD+left*.25,top+137,25,C.green);this.lineupPortrait(r.opponentChar,PAD+left*.75,top+137,25,C.cyan);
    this.text('VS',PAD+left*.5,top+137,12,C.gold,900,'center');
    this.text(Y.charName(r.char),PAD+left*.25,top+180,13,C.text,800,'center',left*.45);
    this.text(r.opponentChar?Y.charName(r.opponentChar):'角色未记录',PAD+left*.75,top+180,13,C.text,800,'center',left*.45);
    this.text('你',PAD+left*.25,top+205,11,C.green,600,'center');
    this.text(r.opponent,PAD+left*.75,top+205,11,C.sub,600,'center',left*.43);
    this.text('本场出战阵容',PAD+left/2,top+242,11,C.dim,500,'center',left-28);
    const rows=[['对手',r.opponent],['对手身份',r.opponentId?'ID '+r.opponentId:r.mode==='ai'?'电脑 AI':r.mode==='local'?'同屏球友':'好友'],['比赛',Y.battleMode(r)+' · '+r.court.toUpperCase()+(r.level?' · '+({easy:'简单',normal:'普通',hard:'困难',nightmare:'噩梦'}[r.level]):'')],
      ['赛制与场馆',(r.target?r.target+' 分制':'分制未记录')+' · '+(Y.VENUES[r.venue]?.name||'场馆未记录')],['开赛时间',Y.battleTime(r.startedAt)],['结束时间',Y.battleTime(r.endedAt||r.at)],
      ['比赛时长',Y.battleDuration(r.seconds)],['完美 / 总击球',r.perfect+' / '+r.hits],['最长回合',r.longest+' 拍'],['结束方式',r.endReason||'正常完赛']];
    this.card(rx,top,rw,H-top-22,{radius:18});
    this.scrollArea('battle-detail',rx+14,top+10,rw-28,H-top-42,rows.length*37,yy=>rows.forEach(([label,value],i)=>{
      const y=yy+i*37;this.text(label,rx+16,y+17,11,C.dim,600);this.text(value,rx+rw-16,y+17,12,C.text,700,'right',rw-116);if(i<rows.length-1)this.rect(rx+16,y+35,rw-32,1,C.line);
    }));
  };
};
