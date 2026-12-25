'use strict';

/* 好友房间：大状态条 + 可直接点选的角色 / 技能槽。 */
module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;

  P.lobbyAction = function (id, label, x, y, w, h, onClick, opt = {}) {
    const color = opt.color || C.sub, pressed = !opt.disabled && this.isPressed(id);
    this.g.save(); this.g.globalAlpha = opt.disabled ? .42 : 1;
    this.rect(x, y, w, h, pressed ? this.alpha(color, .16) : 'rgba(18,30,23,.55)', 9, this.alpha(color, .28));
    const ix = opt.icon ? 29 : 12;
    if (opt.icon) this.icon(opt.icon, x + 16, y + h / 2, 14, color);
    this.text(label, x + ix, y + h / 2, opt.size || 12, color, 700, 'left', w - ix - 10);
    this.g.restore();
    this.buttons.push({id, x, y, w, h, onClick, disabled:!!opt.disabled});
  };

  P.roomSelectionAvailable = function (char) {
    const a = this.app, room = a.roomState, me = room?.players[a.net.player];
    return !!me && (!char || me.char === char) && ['lobby', 'countdown'].includes(room.phase) &&
      a.net.status === 'connected' && a.net.reconnectRemaining() == null && !a.net.awaitingWelcome && !a.roomConfigPending && me.connected!==false && !me.away;
  };

  P.chooseRoomSkill = function (idx, slot, tab = 'skill') {
    const a=this.app, room=a.roomState, p=room?.players[idx], mine=idx===a.net.player;
    if (!p || (mine && !this.roomSelectionAvailable(p.char))) return;
    const gearFor=seat=>{
      if(!a.roomGearOn())return null;
      return seat.gear?this.YY.cleanGear(seat.gear):mine?this.YY.Profile.gear(seat.char):null;
    };
    const gear=gearFor(p);
    if (!room.rules.skills && !gear) return;
    this.openKitPicker({char:p.char, kit:a.roomKit(idx), gear, room:true, slot, tab:room.rules.skills?tab:'racket',
      readOnly:!mine, mode:room.rules.courtMode,
      live:!mine && (() => {
        const peer=a.roomState?.players[idx];
        return peer && (a.roomState.rules.skills || gearFor(peer)) && {char:peer.char,kit:a.roomKit(idx),gear:gearFor(peer)};
      }),
    });
  };

  P.lobbyPlayer = function (idx,x,y,w,h,online) {
    const a=this.app,Y=this.YY,room=a.roomState,p=room?.players[idx],mine=idx===(a.net.player||0),color=mine?C.gold:C.cyan;
    if(!p){
      this.kineticBlade(x,y,w,h,{slantL:4,accent:color,accentWidth:2,top:'#203648',bot:'#101d2b'});
      const cx=x+w/2,cy=y+h*.43;
      this.circle(cx,cy,27,'#192f40',this.alpha(color,.3));this.icon('users',cx,cy,25,color);
      this.text(room?.kind === 'booking' ? '等待约球对手' : '等待好友加入',cx,cy+49,17,C.sub,700,'center');return;
    }
    const editable=mine&&online&&this.roomSelectionAvailable(p.char),paired=['matchmaking','booking'].includes(room.kind);
    const label=(mine?'你':paired?'对手':'好友')+(idx===0&&!paired?' · 房主':'');
    const status=!p.connected?'连接中':p.away?'暂时离开':p.ready?'已准备':'未准备';
    const gear=p.gear||(mine&&a.roomGearOn()?Y.Profile.gear(p.char):null);
    const identity={...p.identity,nickname:p.identity?.nickname||label};
    if(mine){
      // 准备大厅时 app.mode 还是 attract，isOnline() 为 false：用 net.player 判定本地座位，
      // 只把本地皮肤状态套在自己这张卡上，绝不覆盖对手的皮肤身份。
      for(const [key,state] of [['prism',a.prismOutfit?.()],['tide',a.tideOutfit?.()],['forge',a.forgeOutfit?.()],['luna',a.lunaOutfit?.()],['vibe',a.vibeOutfit?.()],['tempest',a.tempestOutfit?.()]])
        if(state==='on'||state==='off')identity[key]=state;
    }
    this.lineupCard(x,y,w,h,{char:p.char,label,color,identity,
      status,statusColor:!p.connected||p.away?C.orange:p.ready?C.green:C.gold,
      avatarId:'room-character',onAvatar:mine?()=>this.chooseRoomCharacter():null,disabled:mine&&!editable,readOnly:!mine,
      skills:room.rules.skills,mode:room.rules.courtMode,kit:a.roomKit(idx),
      passiveId:mine?'room-passive':'room-peer-passive',skillId:mine?'room-kit':'room-peek',onSkill:slot=>this.chooseRoomSkill(idx,slot),
      gearId:mine?'room-gear':'room-peer-gear',
      onLoadout:gear&&a.roomGearOn()?()=>this.chooseRoomSkill(idx,0):null});
  };

  P.lobby = function () {
    const a = this.app, Y = this.YY, W = this.W, H = this.H, room = a.roomState, me = a.net.player || 0;
    const online = a.net.status === 'connected' && a.net.reconnectRemaining() == null && !a.net.awaitingWelcome;
    const booked = room?.kind === 'booking' || !!a.net.request?.bookingId;
    const host = me === 0 && !booked, skills = room?.rules.skills ?? a.settings.skills;
    this.header(booked ? '约球房间' : '好友房间', '', () => {
      a.net.close(); a.roomState = null; a.startAttract();
      if (booked) a.bookings.enter('mine'); else a.show('friend');
    });
    const codeX = PAD + 178;
    this.rect(codeX - 12, 21, 1, 19, C.line);
    this.text(a.net.code || '····', codeX, 30, 23, C.gold, 800);
    const netW = this.capL - (codeX + 92);
    if (netW > 60) this.text(a.net.connectionText(), this.capL - 6, 31, 11, online ? C.green : C.orange, 600, 'right', netW);

    const gap = 28, cw = (W - PAD * 2 - gap) / 2, top = 58, ch = H - 164;
    this.lobbyPlayer(me, PAD, top, cw, ch, online);
    this.lobbyPlayer(1 - me, PAD + cw + gap, top, cw, ch, online);
    this.circle(W / 2, top + ch * .45, 15, '#1a3049', 'rgba(135,195,235,.18)', 1);
    this.text('VS', W / 2, top + ch * .45, 11, C.gold, 900, 'center');

    // One compact rule rail. It never competes with identity or character information.
    const ry = H - 98, modeW = 176, skillW = 144, inner = PAD + 8, railW = W - PAD * 2;
    this.rect(PAD, ry, railW, 34, 'rgba(12,23,39,.94)', 11, 'rgba(135,195,235,.13)');
    this.text('横版对战',inner+14,ry+17,13,C.sub,750);
    const sx = inner + modeW + 10, disabled = !host || !online || !room;
    this.g.save(); this.g.globalAlpha = disabled ? .6 : 1;
    if (this.isPressed('room-rules') && !disabled) this.rect(sx, ry + 2, skillW, 30, 'rgba(255,255,255,.04)', 8);
    this.icon('spark', sx + 13, ry + 17, 13, skills ? C.gold : C.dim);
    this.text('角色技能', sx + 28, ry + 17, 11.5, C.sub, 700);
    const switchX = sx + skillW - 41;
    this.rect(switchX, ry + 8, 32, 18, skills ? this.alpha(C.gold, .85) : '#424a3d', 9);
    this.circle(switchX + (skills ? 23 : 9), ry + 17, 6, skills ? '#f1e4c4' : '#a7aaa0');
    this.g.restore();
    this.buttons.push({id:'room-rules', x:sx, y:ry, w:skillW, h:34, onClick:() => a.roomConfigure({skills:!skills}), disabled});
    const fx = sx + skillW + 14, fw = W - PAD - 8 - fx, target = room?.rules.target || a.settings.target;
    const venue = Y.VENUES[room?.venueChoice || room?.venue || a.settings.venue]?.name || '随机场馆';
    this.rect(fx - 7, ry + 8, 1, 18, C.line);
    this.icon('map', fx + 10, ry + 17, 14, C.cyan);
    this.text(`${target} 分 · ${venue}`, fx + 26, ry + 17, 11.5, C.text, 600, 'left', fw - 52);
    this.icon(host ? 'gear' : 'eye', fx + fw - 13, ry + 17, 13, C.dim);
    this.buttons.push({id:'match-format', x:fx, y:ry, w:fw, h:34, onClick:() => this.openMatchSettings('lobby'), disabled:!room || !online});

    const fy = H - 56, inviteW = 146, readyW = Math.min(228, railW * .34);
    if (booked) this.text('双方专属 · 约定赛制', PAD + 6, fy + 22, 13, C.cyan, 700);
    else this.lobbyAction('invite', '分享邀请', PAD, fy, inviteW, 44, () => a.shareRoom(), {icon:'share', size:14, disabled:!a.net.code});
    const self = room?.players[me], other = room?.players[1 - me], ready = !!self?.ready, countdown = room?.phase === 'countdown';
    const mx = PAD + inviteW + 12, mw = railW - inviteW - readyW - 24;
    const note = !online ? '正在恢复房间连接' : countdown ? `${room.countdown} 秒后开赛` : other && ready && !other.ready ? '等待对方准备' : '';
    this.text(note, mx + mw / 2, fy + 14, countdown ? 20 : 14, countdown ? C.gold : ready ? C.green : C.sub, 800, 'center', mw);
    const last = room?.lastResult;
    this.text(last ? `上局 ${last.score[me]}:${last.score[1-me]} · 胜场 ${room.wins?.[me] || 0}:${room.wins?.[1-me] || 0}` : '', mx + mw / 2, fy + 34, 10, C.dim, 500, 'center', mw);
    this.button('room-ready', ready ? '取消准备' : '准备就绪', W - PAD - readyW, fy, readyW, 44, () => a.roomReady(), {
      primary:!ready, tone:ready ? 'good' : undefined, disabled:!online || !self || !!self.away,
      icon:ready ? 'cross' : 'check', size:16,
    });
  };
};
