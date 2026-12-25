'use strict';

const STROKES = ['clear', 'drop', 'smash'];
const AIM_RADIUS = 68;
const AIM_HOLD_MS = 140;
const AIM_KEY_STEP = 20;
const AIM_KEY_SPEED = .25;

class HumanCtrl {
  constructor(netRight) { this.netRight = netRight; this.touchDir = 0; this.queue = []; }
  strafe() { return this.court3D ? this.courtAxes(this.touchDir, this.touchY || 0, this.sharedCourt).across * this.screenSign : 0; }
  move() { return this.court3D ? this.courtAxes(this.touchDir, this.touchY || 0, this.sharedCourt).along * this.depthSign : this.netRight ? this.touchDir : -this.touchDir; }
  push(action, aim, serveAt) {
    if (serveAt != null) this.queue.push({ btn: action, serveAt });
    else if (this.court3D) this.queue.push(aim ? {btn:action,...(STROKES.includes(action)?{strokeAim:aim}:{aim})} : {btn:action});
    else this.queue.push(aim == null ? action : { btn: action, aim });
    this.onChange?.();
  }
  drain() { const q = this.queue; this.queue = []; return q; }
}

class Input {
  constructor(wx, callbacks) {
    this.callbacks = callbacks;
    this.controls = []; this.pointers = new Map(); this.order = 0; this.keys = new Map();
    this.keyboardAims = new Map();
    this.ctrls = []; this.layout = 'solo'; this.skill = null;
    wx.onTouchStart(e => this.start(e.changedTouches));
    wx.onTouchMove(e => this.move(e.changedTouches));
    wx.onTouchEnd(e => {
      this.callbacks.gesture?.();
      this.end(e.changedTouches, false);
    });
    wx.onTouchCancel(e => this.end(e.changedTouches, true));
    // Available in the browser preview / desktop simulator only.
    wx.onKeyDown?.(e => this.key(e, true));
    wx.onKeyUp?.(e => this.key(e, false));
  }
  setCtrls(ctrls, layout = 'solo', skill = null) {
    this.releaseAll(); this.ctrls = ctrls; this.layout = layout; this.skill = skill;
    ctrls.forEach(c => { c.onChange = () => this.callbacks.changed?.(); });
  }
  releaseAll() {
    this.pointers.clear(); this.keys.clear(); this.keyboardAims.clear();
    this.ctrls.forEach(c => { c.touchDir = 0; c.touchY=0; c.queue = []; });
    this.callbacks.cancel?.(); this.callbacks.changed?.();
  }
  setControls(controls) { this.controls = controls; }
  /**
   * 动作键按「最近的圆心」判定（判定半径比视觉半径大一圈，重叠时取更近的）；
   * 方向键是一整块大判定区，按左右半边决定方向，避免手指压在缝隙里没反应。
   */
  hit(x, y, player) {
    let best = null, bestD = Infinity;
    for (const b of this.controls) {
      if (b.dir || b.stick || (player != null && b.player !== player) || this.callbacks.actionAllowed?.(b.player, b.action) === false) continue;
      if (!b.r) { if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; continue; }
      const d = Math.hypot(x - b.x, y - b.y) / (b.hitR || b.r);
      if (d <= 1 && d < bestD) { best = b; bestD = d; }
    }
    return best || this.padAt(x, y, player, 0, 0);
  }
  /** margin：按住后允许手指漂出判定区的距离；current：当前方向，中缝附近保持不变（防抖）。 */
  padAt(x, y, player, margin, current) {
    for (const b of this.controls) {
      if (b.stick && (player == null || b.player === player)) {
        const z = b.zone;
        if (x >= z.x - margin && x <= z.x + z.w + margin && y >= z.y - margin && y <= z.y + z.h + margin) return b;
        continue;
      }
      if (!b.dir || (player != null && b.player !== player)) continue;
      const z = b.zone;
      if (!z) { if (Math.hypot(x - b.x, y - b.y) <= b.r + margin) return b; continue; }
      if (x < z.x - margin || x > z.x + z.w + margin || y < z.y - margin || y > z.y + z.h + margin) continue;
      let dir = x < z.cx ? -1 : 1;
      if (current && Math.abs(x - z.cx) < 10) dir = current;
      return this.controls.find(c => c.zone === z && c.dir === dir) || b;
    }
    return null;
  }
  point(t) { return this.callbacks.point(t.clientX ?? t.x, t.clientY ?? t.y); }
  start(touches) {
    const actions=[];
    for (const t of touches || []) {
      if (this.pointers.has(t.identifier)) continue;
      const p = this.point(t), hit = this.callbacks.playing() && !this.callbacks.uiFirst?.(p) ? this.hit(p.x, p.y) : null;
      if (hit?.stick) {
        let stickTaken = false;
        for (const r of this.pointers.values()) if (r.hit?.stick && r.hit.player === hit.player) { stickTaken = true; break; }
        if (stickTaken) continue;
      }
      const record = { ...p, startX: p.x, startY: p.y, hit, dir: hit?.dir || 0, order: ++this.order };
      // 浮动摇杆在按下处生成底盘，推动幅度决定移动速度。
      if (hit?.stick) { const o = Input.stickOrigin(hit, p.x, p.y); record.ox = o.x; record.oy = o.y; record.dir = 0; }
      this.pointers.set(t.identifier, record);
      if (hit?.aim && !hit.tangentRelease && !(STROKES.includes(hit.action) && this.callbacks.tapStroke?.(hit.player))) {
        if (this.keyboardAims.has(hit.player) || this.aimRecords().some(q => q.hit.player === hit.player)) { record.hit = { player:hit.player }; continue; }
        record.aiming = true; record.startedAt=this.callbacks.now?.(); record.aim = 0; record.cancelled = false;
        this.updateAim(record, p);
      }
      else if (hit && !hit.dir && !hit.stick) actions.push(hit);
      else if (!hit) this.callbacks.start?.(t.identifier, p);
    }
    this.updateMove();
    // 同一触摸批次先更新走位，再发送动作，避免方向与技能/击球错开一帧。
    for (const { player, action } of actions) {
      this.ctrls[player]?.push(action, undefined, this.callbacks.serveAt?.(player, action));
      this.callbacks.feedback?.(action);
    }
  }
  move(touches) {
    for (const t of touches || []) {
      const r = this.pointers.get(t.identifier); if (!r) continue;
      const p = this.point(t); r.x = p.x; r.y = p.y;
      if (r.aiming) this.updateAim(r, p);
      else if (r.hit?.dir) {
        const target = this.padAt(p.x, p.y, r.hit.player, 56, r.dir);
        const dir = target?.dir || 0;
        if (dir !== r.dir) { r.dir = dir; r.order = ++this.order; }
      } else if (r.hit?.stick) {
        const R = r.hit.r;
        if(this.ctrls[r.hit.player]?.court3D){
          const dx = p.x - r.ox, dy = p.y - r.oy, d = Math.hypot(dx, dy);
          if (d > R) {
            const origin = Input.stickOrigin(r.hit, p.x - dx * R / d, p.y - dy * R / d);
            r.ox = origin.x; r.oy = origin.y;
          }
          this.steerStick(r, p);
          continue;
        }
        // 手指拖出摇杆半径时，中心跟着手指走：反向折返不用先拖回中间
        if (Math.abs(p.x - r.ox) > R) r.ox = p.x - Math.sign(p.x - r.ox) * R;
        const dir = Input.stickValue((p.x - r.ox) / R);
        if (Math.sign(dir) !== Math.sign(r.dir)) r.order = ++this.order;
        r.dir = dir;
      } else if (!r.hit) this.callbacks.move?.(t.identifier, p);
    }
    this.updateMove();
  }
  end(touches, cancelled) {
    for (const t of touches || []) {
      const r = this.pointers.get(t.identifier); if (!r) continue;
      this.pointers.delete(t.identifier);
      if (r.aiming) {
        this.updateAim(r, this.point(t));
        const { player, action } = r.hit;
        if (!cancelled && !r.cancelled && this.callbacks.playing() && !(STROKES.includes(action) && this.callbacks.tapStroke?.(player))) {
          this.releaseAim(r);
        }
      }
      if (!r.hit) this.callbacks.end?.(t.identifier, this.point(t), cancelled);
    }
    this.updateMove();
  }
  steerStick(r, p) {
    const { x, y } = this.callbacks.courtStick((p.x - r.ox) / r.hit.r, (r.oy - p.y) / r.hit.r);
    r.dir = x; r.axisY = y;
  }
  updateMove() {
    if (!this.ctrls.length) return;
    for (let i = 0; i < this.ctrls.length; i++) {
      const c = this.ctrls[i];
      if (c.court3D) {
        let x = 0, y = 0;
        for (const p of this.pointers.values()) if (p.hit?.player === i && p.hit.stick) { x = p.dir || 0; y = p.axisY || 0; break; }
        for (const p of this.keys.values()) {
          if (p.direction && this.keyboardAims.get(p.direction.player)?.aiming) continue;
          if (p.hit.player === i) { x += p.dir; y += p.axisY; }
        }
        x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y));
        if (c.touchDir !== x || c.touchY !== y) {
          c.touchDir = x; c.touchY = y; this.callbacks.changed?.();
        }
      } else {
        let latest = null;
        for (const p of this.pointers.values()) if (p.hit?.player === i && p.dir && (!latest || p.order > latest.order)) latest = p;
        for (const p of this.keys.values()) {
          if (p.direction && this.keyboardAims.get(p.direction.player)?.aiming) continue;
          if (p.hit?.player === i && p.dir && (!latest || p.order > latest.order)) latest = p;
        }
        const next = latest?.dir || 0;
        if (c.touchDir !== next) { c.touchDir = next; this.callbacks.changed?.(); }
      }
    }
  }
  updateAim(r, p) {
    const dx = p.x - r.startX, dy = r.startY - p.y;
    const cancel = r.hit.cancel;
    r.cancelled = Math.hypot(dx, dy) > 185 || !!(cancel && Math.hypot(p.x - cancel.x, p.y - cancel.y) < cancel.r);
    this.setAimVector(r, dx, dy);
  }
  setAimVector(r, dx, dy) {
    const c = this.ctrls[r.hit.player];
    if (r.hit.aim === 'court-shot' || c?.court3D && r.hit.aim) {
      r.aim = this.callbacks.courtSwipe(dx, dy, c.screenSign, c.depthSign, c.sharedCourt);
    } else if (r.hit.aim === 'shot') {
      r.aim = Math.abs(dy) < 12 ? 0 : { x: 0, y: Math.max(-1, Math.min(1, dy / AIM_RADIUS)) };
    } else {
      const distance = Math.hypot(dx, dy), radius = Math.max(AIM_RADIUS, distance);
      r.aim = distance < 12 ? 0 : { x: dx / radius * (c?.netRight ? 1 : -1), y: dy / radius };
    }
  }
  releaseAim(record) {
    const { player, action, skillId } = record.hit;
    const spatial = this.ctrls[player]?.court3D;
    // Keep a centered keyboard aim neutral when held movement resumes on release.
    const explicit = ['nuoxiang','jiebi','gaifeng'].includes(skillId) ||
      (spatial ? record.keyboard : ['tianan','jiaoyan','fanlun'].includes(skillId));
    const ctrl=this.ctrls[player];
    const held=skillId==='shensuo'&&ctrl?.cupPole&&this.callbacks.now?.()-record.startedAt>=300;
    if(held)ctrl.queue.push({btn:action,aim:record.aim,cupHold:.3});
    else ctrl?.push(action, record.aim || (explicit ? { x: 0, y: 0 } : undefined));
    this.callbacks.feedback?.(action);
  }
  aimRecords() {
    const records = [...this.pointers.values()].filter(p => p.aiming);
    for (const r of this.keyboardAims.values()) if (r.aiming) records.push(r);
    return records;
  }
  keyboardAimAxes(player) {
    let x = 0, y = 0;
    for (const { direction } of this.keys.values()) {
      if (direction?.player !== player) continue;
      x += direction.x; y += direction.y;
    }
    return { x: Math.sign(x), y: Math.sign(y) };
  }
  stepKeyboardAim(r, x, y, distance) {
    const strength = Math.hypot(x, y);
    if (!strength || !distance) return;
    x = r.dx + x * distance / strength;
    y = r.dy + y * distance / strength;
    const scale = Math.min(1, AIM_RADIUS / Math.hypot(x, y));
    r.dx = x * scale; r.dy = y * scale;
    this.setAimVector(r, r.dx, r.dy);
  }
  advanceKeyboardAim(now) {
    let enteredAim = false;
    for (const [player, r] of this.keyboardAims) {
      if (now < r.updatedAt) continue;
      const { x, y } = this.keyboardAimAxes(player);
      const distance = (now - r.updatedAt) * AIM_KEY_SPEED;
      this.stepKeyboardAim(r, x, y, distance + (r.aiming ? 0 : AIM_KEY_STEP));
      if (!r.aiming) { r.aiming = true; enteredAim = true; }
      r.updatedAt = now;
    }
    if (enteredAim) this.updateMove();
  }
  /** 摇杆中心：按下点，但保证整个底盘留在判定区内 */
  static stickOrigin(b, x, y) {
    const z = b.zone, R = b.r;
    return { x: Math.max(z.x + R, Math.min(z.x + z.w - R, x)), y: Math.max(z.y + R, Math.min(z.y + z.h - R, y)) };
  }
  /** 横向推动比例 → 移动输入：12% 死区，之后线性，推到 85% 即全速 */
  static stickValue(u) {
    const a = Math.abs(u), dz = 0.12, full = 0.85;
    if (a <= dz) return 0;
    return Math.sign(u) * Math.min(1, (a - dz) / (full - dz));
  }
  pressed(b) {
    for (const p of this.pointers.values()) if (p.hit === b || (p.hit?.player === b.player && b.dir && p.dir === b.dir)) return true;
    return false;
  }
  key(e, down) {
    if(this.callbacks.overlayKey?.(e,down))return true;
    const code = e.code || e.key;
    if (!down && !this.callbacks.playing()) {
      if (this.keys.delete(code)) this.updateMove();
      return;
    }
    if (down && code === 'Escape' && this.keyboardAims.size) {
      this.keyboardAims.clear();
      this.updateMove();
      return true;
    }
    if (down && (code === 'Escape' || code === 'KeyP')) {
      if (!e.repeat) this.callbacks.pause?.();
      return true;
    }
    if (!this.callbacks.playing()) return;
    const duo = this.layout === 'duo';
    const map = { KeyU:[0,'sketch'],Numpad4:[1,'sketch'],KeyA: [0, -1], KeyD: [0, 1], ArrowLeft: [duo ? 1 : 0, -1], ArrowRight: [duo ? 1 : 0, 1], KeyW: [0, 'jump'], Space: [0, 'jump'], ArrowUp: [duo ? 1 : 0, 'jump'], KeyJ: [0, 'clear'], KeyK: [0, 'drop'], KeyL: [0, 'smash'], KeyI: [0, 'skill'], KeyO: [0, 'skill2'], KeyF: [0, 'clear'], KeyG: [0, 'drop'], KeyH: [0, 'smash'], KeyT: [0, 'skill'], KeyY: [0, 'skill2'], Comma: [1, 'clear'], Period: [1, 'drop'], Slash: [1, 'smash'], Quote: [1, 'skill'], Semicolon: [1, 'skill2'] };
    if(this.ctrls[0]?.court3D){Object.assign(map,{KeyW:[0,'axisUp'],KeyS:[0,'axisDown'],ArrowUp:[duo?1:0,'axisUp'],ArrowDown:[duo?1:0,'axisDown'],KeyR:[0,'jump'],Enter:[duo?1:0,'jump']});
    }
    const action = this.callbacks.keyBinding?.(code, duo, this.ctrls[0]?.court3D) || map[code];
    const direction = this.callbacks.keyAimDirection?.(code, duo);
    const [player, btn] = action || [direction?.player];
    const ctrl = this.ctrls[player];
    if (!ctrl) return;
    if (down && (e.repeat || this.keys.has(code))) return true;

    const now = this.callbacks.now?.();
    this.advanceKeyboardAim(now);
    const pending = this.keyboardAims.get(player);
    if (!down) {
      this.keys.delete(code);
      if (pending?.code === code) {
        this.keyboardAims.delete(player);
        if (this.callbacks.actionAllowed?.(player, btn) !== false) {
          if (pending.aiming || ctrl.cupPole && pending.hit.skillId==='shensuo') this.releaseAim(pending);
          else ctrl.push(btn);
        }
      }
      this.updateMove();
      return true;
    }

    const control = typeof btn === 'string' && this.controls.find(b => b.player === player && b.action === btn);
    this.keys.set(code, {
      hit: control || { player }, direction, order: ++this.order,
      dir: typeof btn === 'number' ? btn : 0, axisY: btn === 'axisUp' ? 1 : btn === 'axisDown' ? -1 : 0,
    });
    if (direction && pending) {
      // A new direction joins the aim right away, even before the hold threshold.
      pending.aiming = true;
      pending.updatedAt = now;
      const { x, y } = this.keyboardAimAxes(player);
      this.stepKeyboardAim(pending, x === direction.x ? x : 0, y === direction.y ? y : 0, AIM_KEY_STEP);
    } else if (typeof btn === 'string' && !btn.startsWith('axis') && this.callbacks.actionAllowed?.(player, btn) !== false) {
      if (this.callbacks.keyAimDirection && control?.aim && !control.tangentRelease && (btn === 'skill' || btn === 'skill2')) {
        if (!pending && !this.aimRecords().some(r => r.hit.player === player)) {
          this.keyboardAims.set(player, {
            hit: control, code, startedAt:now, keyboard: true, aiming: false, aim: 0,
            // The first continuous step starts at the hold threshold.
            dx: 0, dy: 0, updatedAt: now + AIM_HOLD_MS,
          });
        }
      } else if (btn !== 'sketch' || control) {
        if (ctrl.court3D) this.updateMove();
        ctrl.push(btn, undefined, this.callbacks.serveAt?.(player, btn));
      }
    }
    this.updateMove();
    return true;
  }
}

module.exports = { Input, HumanCtrl };
