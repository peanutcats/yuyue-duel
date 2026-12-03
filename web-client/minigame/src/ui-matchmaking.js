'use strict';
module.exports = function (UI, C, PAD) {
  UI.prototype.matchmaking = function () {
    const a=this.app,W=this.W,H=this.H;
    this.header('在线匹配','',()=>a.show('friend'));
    this.courtModeSelector();
    const top=64,foot=H-60,left=Math.round((W-PAD*2-14)*.48),x=PAD+left+14,w=W-PAD-x,h=foot-top-12;
    this.kineticBlade(PAD,top,left,h,{slantL:4,accent:C.cyan,accentWidth:3,top:'#233e52',bot:'#101e31'});
    this.venuePreview('random',PAD+12,top+12,left-24,h-68,8);
    this.text('随机场馆',PAD+17,foot-44,17,C.text,800);
    this.rect(x,top,w,h,'#172d41',8,C.line);
    const mid=top+h/2;
    this.text('匹配规则',x+16,mid-61,16,C.text,800);
    this.button('match-format',a.settings.target+' 分制',x+14,mid-39,w-28,40,()=>this.openMatchSettings('matchmaking'),{icon:'map',size:14,color:C.gold});
    this.button('match-skills','角色技能',x+14,mid+10,w-28,40,()=>{a.settings.skills=!a.settings.skills;a.saveSettings();},{align:'left',size:14,icon:'spark'});
    this.toggle(x+w-65,mid+30,a.settings.skills);
    this.text('配对后有 60 秒调整阵容',PAD+4,H-37,13,C.sub,600,'left',left);
    this.button('match-start','开始匹配',x,foot,w,44,()=>a.startMatchmaking(),{primary:true,disabled:!a.net.configured(),icon:'play',size:17});
  };
  UI.prototype.matching = function () {
    const a = this.app, Y = this.YY, n = a.net, room = a.roomState, q = n.queueState, W = this.W, H = this.H;
    const found = room?.kind === 'matchmaking', rules = found ? room.rules : q?.rules;
    this.header(found ? '赛前准备' : '正在寻找球友', rules ? `${rules.courtMode === '3d' ? '3D 纵深' : '2D 横版'} · ${found?'':rules.target+' 分 · '}${rules.skills ? '角色技能' : '基础对战'}` : '正在连接比赛服务…', () => a.cancelMatchmaking());
    const top=58,h=H-164;
    if(found){
      const me=n.player,ready=room.players[me]?.ready,online=n.status==='connected'&&n.reconnectRemaining()==null&&!n.awaitingWelcome&&!a.roomConfigPending;
      const gap=28,cw=(W-PAD*2-gap)/2;
      this.lobbyPlayer(me,PAD,top,cw,h,online);
      this.lobbyPlayer(1-me,PAD+cw+gap,top,cw,h,online);
      this.circle(W/2,top+h*.45,15,'#1a3049',this.alpha(C.cyan,.3),1);
      this.text(room.phase==='countdown'?String(room.countdown):'VS',W/2,top+h*.45,12,C.gold,900,'center');
      const ry=H-98,seconds=room.confirmRemaining??0;
      this.rect(PAD,ry,W-PAD*2,34,'#284962',10,this.alpha(C.cyan,.22));
      this.text(room.phase==='countdown'?'双方就绪 · 即将开赛':`准备剩余 ${seconds} 秒`,PAD+14,ry+17,14,seconds<=10?C.orange:C.gold,800);
      this.text(`${rules.target} 分 · ${Y.VENUES[room.venue]?.name||'随机场馆'}`,W-PAD-14,ry+17,11.5,C.sub,600,'right',W-PAD*2-190);
      this.button('match-accept',ready?'取消准备':'准备就绪',W-PAD-172,H-56,172,40,()=>a.roomReady(),{primary:!ready,tone:ready?'good':undefined,disabled:!online||room.players[me]?.away,size:16,icon:ready?'cross':'check'});
    } else {
      this.card(PAD,top,W-PAD*2,h,{glow:this.alpha(C.cyan,.12)});
      const elapsed = q ? q.elapsed + Math.max(0, Math.floor((this.P.now() - n.queueReceivedAt) / 1000)) : 0;
      for (let i = 0; i < 3; i++) { const k = (this.now * .35 + i / 3) % 1; this.circle(W / 2, top + h * .36, 22 + k * 35, null, this.alpha(C.cyan, (1 - k) * .55), 1.5); }
      this.icon('target', W / 2, top + h * .36, 27, C.cyan);
      this.text(`${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`, W / 2, top + h * .69, 30, C.text, 900, 'center');
      this.text(q ? `同规则等待 ${q.waiting} 人 · 本轮最多 3 分钟` : n.connectionText(), W / 2, top + h * .89, 14, C.sub, 600, 'center');
      const note = q?.reason || (q?.capacity ? '球场已满，等待空位' : '');
      if(note)this.text(note, W / 2, H - 78, 13, C.dim, 600, 'center', W - 2 * PAD);
    }
    this.button('match-cancel', found ? '离开匹配' : '取消匹配', PAD, found?H-56:H-60, found ? 132 : W - 2 * PAD, found?40:46, () => a.cancelMatchmaking(), { size: 16, icon: 'cross' });
  };
};
