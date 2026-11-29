/* 网页端的 3D 走位与击球，共用运动轴和划动方向计算。 */
(function (G) {
  'use strict';
  const Y=G.YY, I=Y.Input;
  const MAPS={
    solo:{left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],forward:['KeyW','ArrowUp'],back:['KeyS','ArrowDown'],jump:['Space'],clear:['KeyJ','KeyZ'],drop:['KeyK','KeyX'],smash:['KeyL','KeyC'],sketch:['KeyU'],skill:['KeyI','KeyV'],skill2:['KeyO','KeyB']},
    p1:{left:['KeyA'],right:['KeyD'],forward:['KeyW'],back:['KeyS'],jump:['KeyR'],clear:['KeyF'],drop:['KeyG'],smash:['KeyH'],skill:['KeyT'],skill2:['KeyY']},
    p2:{left:['ArrowLeft'],right:['ArrowRight'],forward:['ArrowUp'],back:['ArrowDown'],jump:['Enter','Numpad0'],clear:['Comma','Numpad1'],drop:['Period','Numpad2'],smash:['Slash','Numpad3'],skill:['Semicolon'],skill2:['Quote']}
  };
  Y.COURT_KEYMAPS = MAPS;
  const P=Y.HumanCtrl.prototype, old={move:P.move,push:P.push,onKey:P.onKey};
  Y.configureCourtCtrl=function(c,idx,duo,mirror){
    c.court3D=true;c.playerIndex=idx;c.sharedCourt=duo;c.map=MAPS[duo?(idx?'p2':'p1'):'solo'];
    c.screenSign=mirror?-1:1;c.depthSign=(idx?-1:1)*c.screenSign;c.touchX=c.touchY=0;
  };
  const axes = c => {
    const x = c.aiming() ? 0 : c.keyboardDirection(c.map.right, c.map.left);
    const y = c.aiming() ? 0 : c.keyboardDirection(c.map.forward, c.map.back);
    return Y.courtAxes(x + c.touchX, y + c.touchY, c.sharedCourt);
  };
  P.move=function(){return this.court3D ? axes(this).along * this.depthSign : old.move.call(this);};
  P.strafe=function(){return this.court3D ? axes(this).across * this.screenSign : 0;};
  P.push=function(act,aim){
    if(!this.court3D)return old.push.call(this,act,aim);
    this.queue.push({btn:act,...(aim && ['clear','drop','smash'].includes(act) ? {strokeAim:aim} : aim?{aim}:{})});if(act in this.counts)this.counts[act]++;I.changed();
  };
  P.onKey=function(code){return old.onKey.call(this,code)||(this.court3D&&(this.map.forward.includes(code)||this.map.back.includes(code)));};
  const release=I.releaseAll.bind(I);
  I.releaseAll=function(){for(const c of this.ctrls)c.touchX=c.touchY=0;release();};
  function makeCourtStick(c, side) {
    const pad = document.createElement('div');
    pad.className = 'move-pad court3d-stick ' + side;
    pad.setAttribute('role', 'group');
    pad.setAttribute('aria-label', '四向移动摇杆');
    const handle = document.createElement('i');
    pad.appendChild(handle);
    let pointer = null;
    const update = e => {
      const pos = Y.toApp(e.clientX, e.clientY), r = Y.appRect(pad);
      const v = Y.courtStick((pos.x - r.left - r.width / 2) / (r.width * .42), (r.top + r.height / 2 - pos.y) / (r.height * .42));
      c.touchX = v.x; c.touchY = v.y;
      handle.style.transform = `translate(${v.x * r.width * .28}px,${-v.y * r.height * .28}px)`;
      pad.classList.toggle('steering', Math.hypot(v.x, v.y) > .08);
      I.changed();
    };
    pad.addEventListener('pointerdown', e => {
      if (pointer !== null || e.button !== 0) return;
      e.preventDefault(); pointer = e.pointerId;
      try { pad.setPointerCapture(pointer); } catch (_) {}
      update(e);
    });
    pad.addEventListener('pointermove', e => { if (pointer === e.pointerId) update(e); });
    const stop = e => {
      if (e && pointer !== e.pointerId) return;
      const id = pointer;
      pointer = null; c.touchX = c.touchY = 0; handle.style.transform = '';
      pad.classList.remove('steering');
      try { if (id !== null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id); } catch (_) {}
      if (e) I.changed();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(event, stop);
    I.touchResets.push(stop);
    return pad;
  }
  Y.buildTouch3D = function (root, ctrls, duo, kit) {
    const mode = G.App?.mode;
    const courtSwipe = !['host', 'guest'].includes(mode) &&
      (mode !== 'online' || G.App.matchNet.features.includes('court3d-swipe-v1'));
    const [skillId, skillId2] = duo ? [] : kit || [];
    const sk = Y.SKILLS[skillId], sk2 = Y.SKILLS[skillId2];
    Y.buildTouch(root, ctrls, duo ? 'duo' : 'solo', {
      movePad: makeCourtStick, courtSwipe,
      skill: sk?.short, skillId, color: sk?.color, skill2: sk2?.short, skillId2, color2: sk2?.color,
    });
  };
})(window);
