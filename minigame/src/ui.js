'use strict';
const ControlLayout = require('./control-layout');
const createGearArt = require('./gear-art');
/*
 * 羽跃对决 · 微信小游戏 Canvas 界面
 * 逻辑坐标以 380 高（或 700 宽）为基准，手机横屏下约 1 逻辑像素 = 1pt，正文 ≥ 14pt。
 * 视觉：夜场球馆墨青纹理 + 暖金细框 + 人物册视觉，矢量图标全部用 Canvas 绘制，不依赖图片资源。
 */
const C = require('./ui-theme').colors;
// 版式尺度：页面留白、卡片间距与字号统一从这里取，避免各页面各写一套。
const SP = { page: 20, gap: 12, row: 8, radius: 4 };
const FS = { display: 25, title: 19, lead: 15, body: 13, caption: 11, micro: 9.5 };
const SERVE_HELP = '发球前可以走位。看头顶力度条，按「吊球」发短球、「高远」发长球或「抽球」发平快球。指针越靠右，球发得越深。发球阶段无法起跳。';
const energyHelp = K => [
  `开局 ${K.ENERGY_START} 点能量，赢分 +${K.ENERGY_WIN}、失分 +${K.ENERGY_LOSS}。首拍回球后，球自由飞行时双方每满 ${1/K.ENERGY_RALLY_RATE} 秒 +1，每分最多各 +${K.ENERGY_RALLY_CAP}。`,
  `回球 +${K.ENERGY_RETURN}，完美和救险分别额外 +${K.ENERGY_PERFECT} 和 +${K.ENERGY_SAVE}，每分共限 ${K.ENERGY_RETURN_CAP}。有效扣杀 +${K.ENERGY_SMASH}，逼对手回球失误 +${K.ENERGY_FORCED_ERROR}。装置或分身代打的回球能量折半，向上取整。`,
  `两个主动技能共用能量。满 ${K.ENERGY_MAX} 后每溢出 ${K.ENERGY_PER_STAMINA} 点能量回复 1 点体力，单次最多回复 ${K.ENERGY_OVERFLOW_STAM_CAP} 点。`,
];
const HELP_2D = [
  '左手按住方向键移动，松开停止；左右滑动可换向。设置里可切换浮动摇杆：轻推慢移，推远加速。',
  '右手点「跃起」起跳，点「高远」「吊球」「扣杀」击球，支持多指同时操作。',
  '球靠近肩部甜区时挥拍，太早或太晚都会落空。',
  '设置里开启「划动控落点」：击球键上划打深、下划收短，松手挥拍；轻点保持默认落区，拖到 × 取消。',
  '引拍早期补按另一种击球键可变拍一次；变拍不重置挥拍时间，命中后不能取消收招。',
  '技能键显示还差多少能量。青环表示能量已够、需等时机，金环表示可按。按住拖动瞄准，松手释放，点按用默认方向。拖到红色 × 会取消，能量不足或条件不满足时也不会扣费。',
  '冲刺、折返、起跳和击球消耗体力；站稳回位恢复。体力条变红时少跳杀，多过渡。',
  '向网移动时击球更容易打出平高、劈吊和近网扣杀；向后移动扣杀会更深。',
  SERVE_HELP,
  '自由对战 7 / 15 / 21 分制，领先 2 分获胜，封顶 11 / 21 / 30 分；压线算界内。',
  '每名角色有 1 个被动和 3 个主动，赛前可带 0 至 2 个主动；标有「再按」的技能可再按同键触发第二段。',
  '训练场可试用全部角色与技能，调发球机并开无限能量、体力；对局中左上角齿轮改设置。',
  '果哥初始 500 金币：回球 +15、完美再 +15、赢分 +100、丢分 −120；金币越高装备越强。',
  '球馆藏册可查看成就目标、追踪进度和佩戴称号；战绩保留最近 80 场。',
];
const PAD = 20;
// 技能说明富文本：{关键效果} 金色加粗、[操作] 青色按键底、<代价> 红色
const RICH = { key: ['#ffd257', 800], op: ['#6be2ff', 750], risk: ['#ff8d96', 700] };
const TEXT_UNITS = /[+\-−]?\d+(?:[.,:/–-]\d+)*(?:[%％])?|[\s\S]/gu;
const NO_HEAD = '，。、；：！？）》】」』,.;:!?)]%％';
const KIND = { inspect:['调查','eye',C.gold], board:['战术板','map',C.cyan], lab:['实验','spark',C.purple], combo:['三拍战术','racket',C.green], pick:['选择','book',C.gold], drill: ['训练', 'target', C.cyan], quiz: ['问答', 'help', C.purple], match: ['比赛', 'racket', C.red], footwork: ['步法', 'steps', C.green], serve: ['发球', 'up', C.orange], special: ['特殊', 'spark', C.gold] };
const DRILL_LOOK = { receive: ['target', C.cyan], clear: ['up', C.gold], drop: ['down', C.green], net: ['spark', C.purple], smash: ['bolt', C.red] };

class UI {
  constructor(YY, app, platform) {
    this.YY = YY; this.app = app; this.P = platform; app.R.uiTheme = C;
    this.buttons = []; this.regions = []; this.scroll = {}; this.pointers = new Map(); this.portraits = new Map();
    this.textWidths = new Map(); this.wrappedText = new Map();
    this.now = 0; this.enterAt = null; this.enterDir = 1; this.prevScreen = null; this.tapFx = [];
    this.GA = createGearArt(YY);
    this.savedControls = ControlLayout.clean(platform.read(ControlLayout.KEY, null));
    this.resize();
  }
  resize(viewport) {
    this.cancel();
    const v = viewport || this.app.R.hostViewport || this.P.viewport(); this.v = v; this.isPortrait = v.H > v.W;
    if(this.isPortrait)this.stopDialogKeyboard();
    // Use equal gutters even if the device has a cutout on only one side.
    // The capsule limits the header locally; it must not push the entire page left.
    const side = Math.max(v.left, v.right, this.isPortrait ? 12 : 16);
    const sw = Math.max(1, v.W - side * 2), sh = Math.max(1, v.H - v.top - v.bottom);
    this.scale = this.isPortrait ? Math.min(sw / 360, sh / 560) : Math.min(sh / 380, sw / 700);
    this.W = sw / this.scale; this.H = sh / this.scale;
    this.originX = (v.W - sw) / 2; this.originY = v.top;
    const cap = v.nativeMenu || v.capsule;
    const hasCap = cap && cap.left > v.W * .5 && cap.bottom > 0;
    this.capL = hasCap ? Math.min(this.W - 8, (cap.left - this.originX) / this.scale - 10) : this.W - PAD;
    this.capB = hasCap ? Math.max(0, (cap.bottom - this.originY) / this.scale + 6) : 0;
    this.pointers.clear();
    if (this.editor) this.refreshControlEditor();
  }
  point(x, y) { return { x: (x - this.originX) / this.scale, y: (y - this.originY) / this.scale }; }
  reset() {
    this.closeDialog();
    this.app.requestDraw();
    const next = this.app.screen;
    if (next !== this.prevScreen) {
      this.enterDir = next === 'menu' || !next ? -1 : 1;
      this.enterAt = this.P.now() / 1000;
      this.prevScreen = next;
      this.tapFx.length = 0;
    }
    this.scroll = {}; this.scrollVel = {}; this.scrollLast = {};
    this.prepGearList=null; this.prepStats=false; this.buttons = []; this.regions = []; this.pointers.clear(); this.picker = null; this.info = null; this.characterPicker = null; this.battleDetail = null; this.galleryPanel = null;
  }
  cancel() {
    if (this.editor?.drag) { this.editor.drag = null; this.refreshControlEditor(); }
    if (this.pointers?.size) this.app.requestDraw();
    this.pointers?.clear();
  }
  releaseCaches() {
    const drop = cv => { if (cv && typeof cv === 'object') { try { cv.width = 0; cv.height = 0; } catch (_) {} } };
    const clearMap = map => {
      if (!map?.size) return;
      for (const v of map.values()) drop(v?.cv || v?.canvas || v);
      map.clear();
    };
    clearMap(this.faceTiles);
    clearMap(this.portraits);
    this.GA.clear();
    if (this.picker) this.picker.gearArt = null;
    drop(this.inkPaper?.cv); drop(this.homeCurtain?.cv); drop(this.homeWordmark);
    if (this.skillReplayView) {
      this.skillReplayView.renderer?.releaseSceneCaches?.();
      drop(this.skillReplayView.cv || this.skillReplayView.renderer?.cv);
    }
    this.inkPaper = this.homeCurtain = this.homeWordmark = this.skillReplayView = null;
    this.groupQr = null;
    clearMap(this.guideLayers);
    clearMap(this.surfaceLayers);
    clearMap(this.venuePreviews);
    this.skillProseLayouts?.clear();
    this.textWidths.clear();
    this.wrappedText.clear();
  }

  // ---------- 触摸 ----------
  touchStart(id, p) {
    if (this.isPortrait) return;
    this.app.requestDraw();
    const list = [...this.buttons].reverse();
    const inClip = (b, pt) => !b.clipRegion || this.contains(b.clipRegion, pt);
    // 精确命中优先；其次给手指 8 逻辑像素的容差，避免点在按钮边缘没反应（滚动区内禁止越界误触）。
    const b = list.find(b => inClip(b, p) && this.contains(b, p)) || list.find(b => !b.disabled && b.h > 0 && inClip(b, p) && this.contains(b, p, 8));
    if (this.app.screen === 'controlEditor' && !b) {
      const e = this.editor;
      if (e.drag) return;
      const hit = [...e.groups].reverse().find(g => Math.hypot(Math.max(0, Math.abs(p.x - g.x) - g.off), p.y - g.y) <= g.r + 8);
      if (hit) { e.selected = hit.id; e.drag = { id, group: hit, dx: p.x - hit.x, dy: p.y - hit.y }; }
      return;
    }
    const region = [...this.regions].reverse().find(r => this.contains(r, p));
    if (region && this.scrollVel) this.scrollVel[region.id] = 0;
    this.pointers.set(id, { x: p.x, y: p.y, lastY: p.y, lastT: this.P.now(), vy: 0, b, region, moved: false, screen: this.app.screen });
  }
  touchMove(id, p) {
    const e = this.editor;
    if (this.app.screen === 'controlEditor' && e?.drag?.id === id) {
      ControlLayout.move(e.drag.group, p.x - e.drag.dx, p.y - e.drag.dy, this.W, this.H, e.mode);
      e.conflicts = ControlLayout.conflicts(e.groups); return;
    }
    const s = this.pointers.get(id); if (!s) return;
    if (Math.hypot(p.x - s.x, p.y - s.y) > 10) s.moved = true;
    const now = this.P.now(), dt = Math.max(.008, (now - (s.lastT || now)) / 1000);
    const dy = s.lastY - p.y;
    if (s.region && s.moved) {
      this.scroll[s.region.id] = Math.max(0, Math.min(s.region.max, (this.scroll[s.region.id] || 0) + dy));
      s.vy = s.vy * .45 + (dy / dt) * .55;
      this.app.requestDraw();
    }
    s.lastY = p.y; s.lastT = now;
  }
  touchEnd(id, p, cancelled) {
    this.app.requestDraw();
    const e = this.editor;
    if (this.app.screen === 'controlEditor' && e?.drag?.id === id) {
      const group = e.drag.group;
      if (!cancelled) this.touchMove(id, p);
      if (!cancelled && !e.conflicts.size) e.draft[e.mode][group.id] = ControlLayout.encode(group, this.W, this.H, e.mode);
      else if (!cancelled) this.P.toast('按键不能重叠，请换个位置');
      e.drag = null; this.refreshControlEditor(); return;
    }
    const s = this.pointers.get(id); this.pointers.delete(id);
    if (!s) return;
    if (s.region && s.moved && !cancelled && Math.abs(s.vy || 0) > 40) {
      this.scrollVel ||= {};
      this.scrollVel[s.region.id] = Math.max(-2400, Math.min(2400, s.vy));
      this.scrollLast ||= {};
      this.scrollLast[s.region.id] = this.now;
      this.app.requestDraw();
      return;
    }
    if (cancelled || s.moved || s.screen !== this.app.screen || !s.b || !this.contains(s.b, p, 14)) return;
    let current = null;
    for (let i = this.buttons.length - 1; i >= 0; i--) if (this.buttons[i].id === s.b.id) { current = this.buttons[i]; break; }
    if (!current || current.disabled) return;
    this.activateButton(current);
  }
  activateButton(current) {
    const screen = this.app.screen;
    this.emitTap?.(current);
    const audio = this.YY.Audio, count = audio.menuCount;
    const panel = () => this.rewardCelebration || this.activeDialog || this.info || this.galleryPanel || this.characterPicker || this.picker;
    const before = panel();
    current.onClick();
    // Resolve after the callback so toggles, validation and rewards reflect the actual result.
    if (count !== audio.menuCount || this.app.settings.sound === false) return;
    const { id, cue } = current, after = panel();
    if (id === 'dialog-submit' && this.activeDialog?.error) audio.menu('error');
    else if (after && after !== before && after === this.activeDialog) audio.menu('open');
    else if (cue) audio.menu(cue);
    else if (after !== before) audio.menu(after ? 'open' : 'close');
    else if (screen !== this.app.screen) audio.menu(this.app.screen ? 'open' : 'confirm');
    else if (/^(pick-|kit-slot-|map-|gitem-|gcat-|venue-|tpre-|cup-format-)/.test(id)) audio.menu('select');
    else if (!/^emo-|-(block|scrim)$/.test(id)) audio.click();
  }
  contains(b, p, slop = 0) { return p.x >= b.x - slop && p.x <= b.x + b.w + slop && p.y >= b.y - slop && p.y <= b.y + b.h + slop; }
  isPressed(id) { for (const p of this.pointers.values()) if (p.b?.id === id && !p.moved) return true; return false; }
  isHovered(id) { return !!this.P.web?.usesKeyboard?.() && this.hoveredId === id && !this.isPressed(id); }

  // ---------- 绘制基础 ----------
  font(size, weight = 500) {
    const font = this.YY.canvasFont(size, weight);
    this.g.font = font;
    return font;
  }
  textWidth(text, font) {
    const key = font + '\n' + text;
    let width = this.textWidths.get(key);
    if (width == null) {
      width = this.g.measureText(text).width;
      const cap = this.P.web ? 2048 : 1024;
      if (this.textWidths.size >= cap) this.textWidths.delete(this.textWidths.keys().next().value);
      this.textWidths.set(key, width);
    }
    return width;
  }
  measure(text, size, weight = 500) { return this.textWidth(String(text), this.font(size, weight)); }
  grad(x0, y0, x1, y1, stops) { const gr = this.g.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; }
  rect(x, y, w, h, fill, radius = 14, stroke, lineWidth = 1) {
    const g = this.g; this.YY.rr(g, x, y, w, h, Math.max(0, Math.min(radius, w / 2, h / 2)));
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lineWidth; g.stroke(); }
  }
  circle(x, y, r, fill, stroke, lineWidth = 1) {
    const g = this.g; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lineWidth; g.stroke(); }
  }
  text(text, x, y, size = 16, color = C.text, weight = 500, align = 'left', maxWidth) {
    if (maxWidth != null && !(maxWidth > 0)) return;
    const g = this.g, font = this.font(size, weight);
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    const str = maxWidth == null ? String(text) : this.fitLine(String(text), maxWidth, font);
    if (str) g.fillText(str, x, y);
  }
  fitLine(text, width, font) {
    if (this.textWidth(text, font) <= width) return text;
    if (this.textWidth('…', font) > width) return '';
    const units = text.replace(/…$/, '').match(TEXT_UNITS) || [];
    while (units.length && this.textWidth(units.join('') + '…', font) > width) units.pop();
    return units.join('') + '…';
  }
  /** 普通和富文本共用换行规则，测宽与绘制使用同一套字体。 */
  layoutLines(text, width, size, weight, rich) {
    const plain = this.YY.canvasFont(size, weight), value = String(text ?? '');
    const key = (rich ? 'rich' : 'plain') + '\n' + plain + '\n' + width + '\n' + value;
    const cached = this.wrappedText.get(key);
    if (cached) return cached;

    const segs = rich && this.YY.richText ? this.YY.richText(value) : [{ t: value, k: null }];
    const fonts = { plain };
    let currentFont;
    const measure = (t, k) => {
      const font = fonts[k || 'plain'] ??= this.YY.canvasFont(size, RICH[k][1]);
      if (font !== currentFont) this.g.font = currentFont = font;
      return this.textWidth(t, font);
    };
    const rows = [];
    let line = [], lineWidth = 0, runWidth = 0, tail = '';
    const newLine = () => { rows.push(line); line = []; lineWidth = runWidth = 0; };
    const append = (t, k, width) => {
      const last = line[line.length - 1];
      if (last && last.k === k) { last.t += t; lineWidth -= runWidth; }
      else line.push({ t, k });
      lineWidth += runWidth = width;
      tail = t;
    };
    const place = (t, k) => {
      if (t === '\n') { newLine(); return; }
      const last = line[line.length - 1], same = last?.k === k;
      const next = measure(same ? last.t + t : t, k);
      if (!last || lineWidth + next - (same ? runWidth : 0) <= width) {
        append(t, k, next);
        return;
      }
      if (NO_HEAD.includes(t) && !NO_HEAD.includes(tail) && (line.length > 1 || last.t.length > tail.length)) {
        const tailWidth = measure(tail, last.k);
        const joined = same ? measure(tail + t, k) : measure(t, k);
        if (joined + (same ? 0 : tailWidth) <= width) {
          last.t = last.t.slice(0, -tail.length);
          if (!last.t) line.pop();
          newLine(); append(tail, last.k, tailWidth); append(t, k, joined);
          return;
        }
      }
      newLine(); append(t, k, measure(t, k));
    };
    for (const { t, k } of segs) {
      // 短操作提示尽量留在同一行。过长的数字只能在窄栏里逐字换行。
      if (k === 'op' && line.length) {
        const hintWidth = measure(t, k);
        if (lineWidth + hintWidth > width && hintWidth <= width * .7) newLine();
      }
      for (const unit of t.match(TEXT_UNITS) || []) {
        if (unit.length > 1 && measure(unit, k) > width) {
          for (const c of unit) place(c, k);
        } else place(unit, k);
      }
    }
    if (line.length) newLine();
    const out = rich ? rows : rows.map(row => row[0]?.t || '');
    const wrapCap = this.P.web ? 256 : 96;
    if (this.wrappedText.size >= wrapCap) this.wrappedText.delete(this.wrappedText.keys().next().value);
    this.wrappedText.set(key, out);
    return out;
  }
  lines(text, width, size, weight = 500) { return this.layoutLines(text, width, size, weight, false); }
  richLines(text, width, size, weight = 500) { return this.layoutLines(text, width, size, weight, true); }
  wrap(text, x, y, width, size = 16, color = C.sub, leading = Math.round(size * 1.5), maxLines = Infinity, weight = 500) {
    if (!(width > 0) || maxLines < 1) return 0;
    let ls = this.lines(text, width, size, weight);
    if (ls.length > maxLines) {
      ls = ls.slice(0, maxLines);
      ls[ls.length - 1] = this.fitLine(ls[ls.length - 1].replace(/…$/, '') + '…', width, this.font(size, weight));
    }
    ls.forEach((l, i) => this.text(l, x, y + i * leading, size, color, weight, 'left', width));
    return ls.length * leading;
  }
  /** 在给定区域内排版：放不下就逐步缩小字号（不低于 min）；仍放不下则截断并返回 false */
  fitWrap(text, x, y, width, height, color = C.sub, { size = 12, min = 9.5, weight = 500, lead = 1.36 } = {}) {
    const lh = Math.round(min * lead * 10) / 10, max = Math.floor((height + 0.5) / lh);
    if (!(width > 0) || max < 1) return false;
    for (let s = size; s >= min - 1e-6; s -= 0.5) {
      const ls = this.lines(text, width, s, weight), lh = Math.round(s * lead * 10) / 10;
      if (ls.length * lh <= height + 0.5) { ls.forEach((l, i) => this.text(l, x, y + i * lh, s, color, weight, 'left', width)); return true; }
    }
    this.wrap(text, x, y, width, min, color, lh, max, weight);
    return false;
  }
  /** 画富文本行（y 为首行中线）；操作段带青色按键胶囊，注意/代价带浅红底 */
  richDraw(lines, x, y, lh, size, color, weight = 500) {
    const g = this.g;
    lines.forEach((ln, i) => {
      let cx = x; const cy = y + i * lh;
      for (const sg of ln) {
        const st = sg.k && RICH[sg.k];
        const w = this.textWidth(sg.t, this.font(size, st ? st[1] : weight));
        if (sg.k === 'op') this.rect(cx - 2, cy - size * .60, w + 4, size * 1.20, 'rgba(95,212,255,.15)', 4, 'rgba(95,212,255,.34)', .7);
        else if (sg.k === 'risk') this.rect(cx - 1.5, cy - size * .58, w + 3, size * 1.16, 'rgba(255,127,138,.10)', 3.5);
        g.fillStyle = st ? st[0] : color; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(sg.t, cx, cy); cx += w;
      }
    });
  }
  /** fitWrap 的富文本版：逐步缩小字号直到放下；仍放不下就截断加“…”并返回 false */
  fitRich(text, x, y, width, height, color = C.sub, { size = 12, min = 9.5, weight = 500, lead = 1.4 } = {}) {
    const lh = Math.round(min * lead * 10) / 10, max = Math.floor((height + 0.5) / lh);
    const ellipsis = this.measure('…', min, 800);
    if (!(width >= ellipsis) || max < 1) return false;
    for (let s = size; s >= min - 1e-6; s -= 0.5) {
      const ls = this.richLines(text, width, s, weight), lh = Math.round(s * lead * 10) / 10;
      if (ls.length * lh <= height + 0.5) { this.richDraw(ls, x, y, lh, s, color, weight); return true; }
    }
    const ls = this.richLines(text, width - ellipsis, min, weight).slice(0, max), last = ls[ls.length - 1];
    const end = last?.[last.length - 1];
    // 截断只修改当前绘制的行，其他面板仍可复用完整的缓存内容。
    ls[Math.max(0, ls.length - 1)] = end
      ? [...last.slice(0, -1), { t: end.t + '…', k: end.k }]
      : [{ t: '…', k: null }];
    this.richDraw(ls, x, y, lh, min, color, weight);
    return false;
  }
  /** 富文本总高度（用于弹窗量尺寸） */
  richHeight(text, width, size, lh, weight = 500) { return this.richLines(text, width, size, weight).length * lh; }
  /** Ink-paper surface shared by every native screen. */
  card(x, y, w, h, opt = {}) { this.inkSurface(x,y,w,h,opt); }
  panel(x, y, w, h) { this.card(x, y, w, h); }
  chip(label, x, y, color = C.gold, opt = {}) {
    const size = opt.size || 12, h = opt.h || size + 10, w = this.measure(label, size, 700) + (opt.icon ? size + 22 : 18);
    const left = opt.align === 'right' ? x - w : opt.align === 'center' ? x - w / 2 : x;
    this.rect(left, y - h / 2, w, h, opt.fill || this.alpha(color, .10), 3, opt.stroke || this.alpha(color, .45));
    if (opt.icon) this.icon(opt.icon, left + 9 + size / 2, y, size + 1, opt.color || color);
    this.text(label, left + (opt.icon ? size + 15 : 9), y + .5, size, opt.color || color, 700);
    return w;
  }
  alpha(hex, a) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  /** 分区标题：短竖条 + 标题 + 细分隔线，返回下一行内容起点。 */
  section(x, y, w, title, opt = {}) {
    const color = opt.color || C.gold, size = opt.size || 12;
    this.rect(x, y + 6, 3, size, color, 1.5);
    this.text(title, x + 10, y + 6 + size / 2, size, opt.dim ? C.dim : color, 800, 'left', w - 10);
    const tw = this.measure(title, size, 800);
    if (w > tw + 26 && opt.line !== false) this.rect(x + tw + 18, y + 6 + size / 2, w - tw - 18, 1, C.hair, 0);
    return y + 6 + size + (opt.gap != null ? opt.gap : 8);
  }
  /** 一行说明：左侧彩色圆点 + 可自动折行的正文。 */
  note(text, x, y, w, color = C.dim, opt = {}) {
    const size = opt.size || 11.5, lead = opt.lead || Math.round(size * 1.5);
    this.circle(x + 3, y + size * .52, opt.dot || 2.4, color);
    return this.wrap(text, x + 12, y + size * .52, w - 12, size, color, lead, opt.maxLines || 3);
  }
  /** 键帽：触屏 / 键盘操作提示，避免正文里混用括号解释。 */
  keycap(label, x, y, opt = {}) {
    const size = opt.size || 11, h = size + 9, w = this.measure(label, size, 700) + 14;
    this.rect(x, y - h / 2, w, h, opt.fill || 'rgba(155,198,182,.12)', 5, opt.stroke || 'rgba(155,198,182,.32)');
    this.text(label, x + 7, y + .5, size, opt.color || C.cyan, 700, 'left', w - 12);
    return w;
  }
  /** 紧凑数据块：标签在上、数值在下，用于结算与资料页。 */
  statCell(x, y, w, h, label, value, color = C.text, sub) {
    this.rect(x, y, w, h, '#1a304c', 4, C.hair);
    this.text(label, x + 12, y + 16, 10.5, C.dim, 700, 'left', w - 24);
    this.text(value, x + 12, y + (sub ? h / 2 + 2 : h / 2 + 6), 22, color, 900, 'left', w - 24);
    if (sub) this.text(sub, x + 12, y + h - 14, 10, C.dim, 500, 'left', w - 24);
  }
  /** 空状态：图标 + 一句话 + 可选操作，居中排版。 */
  emptyState(icon, title, desc, x, y, w, h, color = C.dim) {
    const cy = y + h * .42;
    this.circle(x + w / 2, cy, 24, this.alpha(color, .08), this.alpha(color, .25));
    this.icon(icon, x + w / 2, cy, 22, color);
    this.text(title, x + w / 2, cy + 40, 16, C.text, 800, 'center', w - 30);
    if (desc) this.wrap(desc, x + 20, cy + 62, w - 40, 12, C.dim, 18, 3);
  }
  bar(x, y, w, h, ratio, color = C.gold) {
    this.rect(x, y, w, h, 'rgba(0,0,0,.35)', h / 2);
    const r = Math.max(0, Math.min(1, ratio));
    if (r > 0) this.rect(x, y, Math.max(h, w * r), h, this.grad(x, 0, x + w, 0, [[0, this.alpha(color, .75)], [1, color]]), h / 2);
  }
  stars(n, x, y, size, align = 'left', gap = 4) {
    const total = size * 3 + gap * 2, left = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    for (let i = 0; i < 3; i++) this.icon('star', left + size / 2 + i * (size + gap), y, size, i < n ? C.gold : 'rgba(255,255,255,.2)');
  }
  /** 统一按钮：primary 金色实体，selected 金色描边，danger 红色，默认玻璃。按下时下沉 2px。 */
  button(id, label, x, y, w, h, onClick, opt = {}) {
    const g = this.g, disabled = !!opt.disabled, pressed = !disabled && this.isPressed(id), hovered = !disabled && this.isHovered(id);
    const dy = pressed ? 1 : 0, prevAlpha = g.globalAlpha;
    if (disabled) g.globalAlpha = prevAlpha * .48;
    this.inkSurface(x,y+dy,w,h,{...opt,pressed,hovered,stroke:opt.danger?C.red:opt.tone==='good'?C.green:undefined});
    const size = opt.size || 16, weight = opt.weight || 700;
    const color = opt.primary ? C.ink : opt.danger ? '#ffc3ca' : opt.tone === 'good' ? C.green : opt.selected ? C.gold : opt.color || C.text;
    const cy = y + dy + h / 2;
    if (opt.icon && !label) this.icon(opt.icon, x + w / 2, cy, opt.iconSize || size + 4, color);
    else if (opt.align === 'left') {
      let tx = x + 14;
      if (opt.icon) { this.icon(opt.icon, tx + 9, cy, size + 2, opt.iconColor || color); tx += size + 12; }
      if (opt.sub) { this.text(label, tx, cy - 9, size, color, weight, 'left', x + w - tx - 10); this.text(opt.sub, tx, cy + 11, 12, opt.primary ? 'rgba(22,42,67,.7)' : C.dim, 500, 'left', x + w - tx - 10); }
      else this.text(label, tx, cy + .5, size, color, weight, 'left', x + w - tx - 10);
    } else {
      const iconW = opt.icon ? size + 8 : 0, tw = Math.min(this.measure(label, size, weight), w - 20 - iconW);
      const left = x + w / 2 - (tw + iconW) / 2;
      if (opt.icon) this.icon(opt.icon, left + size / 2, cy, size + 1, color);
      this.text(label, left + iconW + tw / 2, cy + .5, size, color, weight, 'center', w - 20 - iconW);
    }
    g.globalAlpha = prevAlpha;
    const cue = opt.cue || (opt.icon === 'back' || opt.icon === 'home' || id.endsWith('-cancel') ? 'back'
      : opt.icon === 'cross' || id.endsWith('-close') ? 'close'
      : opt.primary || opt.icon === 'play' || id === 'dialog-submit' ? 'confirm'
      : opt.selected != null ? 'select' : undefined);
    this.buttons.push({ id, label: opt.ariaLabel || label, x, y, w, h, onClick, disabled, cue });
  }
  /** 整张卡片可点击的入口：图标方块 + 标题 + 副标题 + 右箭头 */
  tile(id, x, y, w, h, o) {
    const pressed = !o.disabled && this.isPressed(id), dy = pressed ? 2 : 0, g = this.g, color = o.color || C.gold;
    g.globalAlpha = o.disabled ? .45 : 1;
    if (o.primary) {
      this.rect(x, y + 4, w, h, C.goldLip, 20);
      this.rect(x, y + dy, w, h, this.grad(x, y, x + w, y + h, [[0, C.goldHi], [.55, C.gold], [1, C.goldLo]]), 20);
      g.save(); this.YY.rr(g, x, y + dy, w, h, 20); g.clip();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x + w * .55, y + dy); g.lineTo(x + w * .75, y + dy); g.lineTo(x + w * .6, y + dy + h); g.lineTo(x + w * .4, y + dy + h); g.fill();
      this.shuttle(x + w - 58, y + dy + h * .52, h * .95, .18);
      g.restore();
    } else this.card(x, y + dy, w, h, { radius: 18, glow: this.alpha(color, .16), flat: pressed });
    if (pressed) this.rect(x, y + dy, w, h, 'rgba(255,255,255,.08)', 18);
    const s = Math.min(46, h - 22), ix = x + 14, iy = y + dy + (h - s) / 2;
    this.rect(ix, iy, s, s, o.primary ? 'rgba(22,42,67,.88)' : this.alpha(color, .18), 13, o.primary ? null : this.alpha(color, .4));
    this.icon(o.icon, ix + s / 2, iy + s / 2, s * .52, o.primary ? C.gold : color);
    const tx = ix + s + 13, ink = o.primary ? C.ink : C.text;
    const titleSize = o.titleSize || 18;
    if (o.sub) {
      this.text(o.title, tx, y + dy + h / 2 - 10, titleSize, ink, 800, 'left', x + w - tx - 30);
      this.text(o.sub, tx, y + dy + h / 2 + 13, 13, o.primary ? 'rgba(22,42,67,.72)' : C.dim, 500, 'left', x + w - tx - 30);
    } else this.text(o.title, tx, y + dy + h / 2, titleSize, ink, 800, 'left', x + w - tx - 30);
    if (!o.noArrow) this.icon('next', x + w - 18, y + dy + h / 2, 14, o.primary ? C.ink : C.dim);
    g.globalAlpha = 1;
    this.buttons.push({ id, label: o.title, x, y, w, h, onClick: o.onClick, disabled: !!o.disabled });
  }
  toggle(x, y, on) {
    const w = 44, h = 26;
    this.rect(x, y - h / 2, w, h, on ? this.grad(x, 0, x + w, 0, [[0, C.goldLo], [1, C.goldHi]]) : 'rgba(0,0,0,.35)', h / 2, on ? null : 'rgba(255,255,255,.18)');
    this.circle(on ? x + w - h / 2 : x + h / 2, y, h / 2 - 3, on ? C.text : C.dim);
  }
  header(title, subtitle, back, backId = 'back', rightPad = 0) {
    this.button(backId, '', PAD, 10, 40, 36, back || (() => this.app.back()), { icon: 'back', iconSize: 19, radius: 7, ariaLabel: '返回' });
    const left=PAD+48, right=Math.max(left+40,this.capL-rightPad);
    const width=this.titleTicket(title,left,12,right-left-8);
    if(subtitle){
      const sx=left+width+9;
      if(right-sx-8>24)this.text(subtitle,sx,29,11.5,C.sub,650,'left',right-sx-8);
    }
  }
  recommendButton(x, y, opt = {}) {
    if (this.P.web) return;
    const done = !!this.app.isRecommended?.();
    const w = opt.w || 100, h = opt.h || 36;
    const label = done ? '已推荐' : (opt.label || '推荐游戏');
    const style = done
      ? { icon: 'check', tone: 'good', size: opt.size || 13 }
      : opt.highlight
        ? { icon: 'star', selected: true, color: C.goldHi, size: opt.size || 13 }
        : { icon: 'star', color: C.goldHi, size: opt.size || 13 };
    this.button(opt.id || 'recommend-game', label, x, y, w, h, () => this.app.openRecommend(), style);
  }
  /** 某个座位身份对应的皮肤立绘 id；不传 identity 时沿用本地自己的皮肤状态（本机预览）。 */
  skinArtId(id, identity) {
    if (identity) {
      if (id === 'dingding' && identity.forge === 'on') return 'forge';
      if (id === 'xiaohong' && identity.prism === 'on') return 'prism';
      if (id === 'canglan' && identity.tide === 'on') return 'tide';
      if (id === 'xingxing' && identity.luna === 'on') return 'luna';
      if (id === 'ranran' && identity.vibe === 'on') return 'vibe';
      if (id === 'lingfeng' && identity.tempest === 'on') return 'tempest';
      return id;
    }
    const Y = this.YY;
    return id === 'dingding' && Y.forgeActive?.() ? 'forge' : id === 'xiaohong' && Y.prismActive?.() ? 'prism' : id === 'canglan' && Y.tideActive?.() ? 'tide' : id === 'xingxing' && Y.lunaActive?.() ? 'luna' : id === 'ranran' && Y.vibeActive?.() ? 'vibe' : id === 'lingfeng' && Y.tempestActive?.() ? 'tempest' : id;
  }
  portraitTile(id, skin) {
    id = id === 'me' ? 'lingfeng' : id;
    const key = skin || this.skinArtId(id);
    let cv = this.portraits.get(key);
    if (!cv) {
      const look = this.YY.lookOf(key === 'tide' ? 'canglan' : key === 'luna' ? 'xingxing' : key === 'vibe' ? 'ranran' : key === 'tempest' ? 'lingfeng' : id);
      cv = this.YY.portrait(key === 'forge' ? { ...look, forge: true } : key === 'prism' ? { ...look, prism: true } : key === 'tide' ? { ...look, tide: true } : key === 'luna' ? { ...look, luna: true } : key === 'vibe' ? { ...look, vibe: true } : key === 'tempest' ? { ...look, tempest: true } : look, 160);
      this.portraits.set(key, cv);
    }
    return cv;
  }
  portrait(id, x, y, size, ring) {
    if (id === 'mm' || id === 'nar') {
      this.rect(x, y, size, size, this.grad(0, y, 0, y + size, [[0, '#3f6480'], [1, '#192a22']]), size * .22);
      this.shuttle(x + size * .5, y + size * .52, size * .62);
    } else {
      const cv = this.portraitTile(id);
      const g = this.g; g.save(); this.YY.rr(g, x, y, size, size, size * .22); g.clip(); g.drawImage(cv, x, y, size, size); g.restore();
    }
    if (ring) this.rect(x, y, size, size, null, size * .22, ring, 2);
  }
  shuttle(x, y, size, alpha = 1) {
    const g = this.g; g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(.56); g.scale(size / 100, size / 100);
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = i % 2 ? '#d0e7ef' : '#f5fcff'; g.beginPath(); g.moveTo(-10 + i * 3, 14); g.lineTo(i * 14 - 9, -42); g.quadraticCurveTo(i * 14, -55, i * 14 + 9, -42); g.lineTo(10 + i * 3, 14); g.fill();
    }
    g.fillStyle = C.red; g.fillRect(-16, 10, 32, 10); g.fillStyle = '#ffe8b1'; g.beginPath(); g.arc(0, 23, 16, 0, Math.PI); g.fill(); g.restore();
  }
  /** 矢量图标，s 为外框尺寸 */
  icon(name, x, y, s, color = C.text) {
    if (this.YY.SkillIcons?.paths[name]) return this.YY.SkillIcons.draw(this.g,name,x,y,s,color);
    const g = this.g; g.save(); g.translate(x, y); const k = s / 24; g.scale(k, k);
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    const P = pts => { g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); };
    const ring = (cx, cy, r) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); };
    const dot = (cx, cy, r) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); };
    switch (name) {
      case 'back': P([[5, -9], [-4, 0], [5, 9]]); g.lineWidth = 3; g.stroke(); break;
      case 'pin': g.beginPath(); g.arc(0, -3, 6.5, Math.PI * .85, Math.PI * 2.15); g.lineTo(0, 10); g.closePath(); g.stroke(); dot(0, -3, 2.4); break;
      case 'next': P([[-4, -8], [4, 0], [-4, 8]]); g.lineWidth = 3; g.stroke(); break;
      case 'left': P([[6, -10], [-7, 0], [6, 10]]); g.closePath(); g.fill(); break;
      case 'right': P([[-6, -10], [7, 0], [-6, 10]]); g.closePath(); g.fill(); break;
      case 'pause': this.YY.rr(g, -7, -9, 5, 18, 2); g.fill(); this.YY.rr(g, 2, -9, 5, 18, 2); g.fill(); break;
      case 'play': P([[-6, -9], [9, 0], [-6, 9]]); g.closePath(); g.fill(); break;
      case 'book':
        g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(-5, -9.5, -11, -8); g.lineTo(-11, 8); g.quadraticCurveTo(-5, 6.5, 0, 9.5);
        g.quadraticCurveTo(5, 6.5, 11, 8); g.lineTo(11, -8); g.quadraticCurveTo(5, -9.5, 0, -6); g.lineTo(0, 9.5); g.stroke(); break;
      case 'bolt': P([[3, -12], [-8, 2], [-1, 2], [-3, 12], [8, -2], [1, -2]]); g.closePath(); g.fill(); break;
      case 'target': ring(0, 0, 10); ring(0, 0, 5.5); dot(0, 0, 2); break;
      case 'users':
        ring(-4, -4, 4.2); g.beginPath(); g.arc(-4, 11, 8, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
        ring(7, -5, 3.2); g.beginPath(); g.arc(8, 9, 6, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); break;
      case 'shirt': P([[-4, -10], [-12, -5], [-8.5, 1], [-6, -.5], [-6, 10], [6, 10], [6, -.5], [8.5, 1], [12, -5], [4, -10]]); g.quadraticCurveTo(0, -5.5, -4, -10); g.stroke(); break;
      case 'cards':
        g.save(); g.rotate(-.22); this.YY.rr(g, -10, -9, 12, 17, 2.5); g.stroke(); g.restore();
        g.save(); g.rotate(.18); this.YY.rr(g, -1, -10, 12, 17, 2.5); g.fillStyle = color; g.globalAlpha *= .25; g.fill(); g.globalAlpha /= .25; g.stroke(); g.restore(); break;
      case 'help': ring(0, 0, 10.5); g.beginPath(); g.arc(0, -2.5, 3.6, Math.PI * 1.05, Math.PI * .45); g.lineTo(0, 3); g.stroke(); dot(0, 7, 1.6); break;
      case 'info': ring(0, 0, 10.5); dot(0, -5.5, 1.7); P([[0, -1.5], [0, 6]]); g.stroke(); break;
      case 'gear':
        for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); this.YY.rr(g, -2.2, -12, 4.4, 5, 1.2); g.fill(); g.restore(); }
        ring(0, 0, 7.6); ring(0, 0, 3); break;
      case 'lock': this.YY.rr(g, -8, -1, 16, 12, 3); g.fill(); g.beginPath(); g.arc(0, -3, 5.2, Math.PI, 0); g.lineTo(5.2, 0); g.moveTo(-5.2, -3); g.lineTo(-5.2, 0); g.stroke(); break;
      case 'star':
        g.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 11.5, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill(); break;
      case 'share': dot(-7, 0, 3); dot(7, -7, 3); dot(7, 7, 3); P([[-7, 0], [7, -7]]); g.stroke(); P([[-7, 0], [7, 7]]); g.stroke(); break;
      case 'check': P([[-8, 0], [-2.5, 6], [9, -6]]); g.lineWidth = 3; g.stroke(); break;
      case 'clock': ring(0, 0, 10); P([[0, -6], [0, 0], [5, 3]]); g.stroke(); break;
      case 'cross': P([[-7, -7], [7, 7]]); g.stroke(); P([[7, -7], [-7, 7]]); g.stroke(); break;
      case 'expand': case 'collapse': {
        const i = name === 'expand' ? 9 : 4, j = name === 'expand' ? 3 : 10;
        for (const x of [-1, 1]) for (const y of [-1, 1]) {
          P([[x*j,y*i],[x*i,y*i],[x*i,y*j]]); g.stroke();
        }
        break;
      }
      case 'exit': P([[-1,-10],[-10,-10],[-10,10],[-1,10]]); g.stroke(); P([[-3,0],[11,0]]); g.stroke(); P([[5,-6],[11,0],[5,6]]); g.stroke(); break;
      case 'racket':
        g.save(); g.rotate(-.75); g.beginPath(); g.ellipse(0, -4.5, 6.5, 8.5, 0, 0, Math.PI * 2); g.stroke();
        P([[0, 4], [0, 13]]); g.lineWidth = 3; g.stroke(); g.lineWidth = 1; P([[-3, -9], [-3, 0]]); g.stroke(); P([[3, -9], [3, 0]]); g.stroke(); P([[-5, -4.5], [5, -4.5]]); g.stroke(); g.restore(); break;
      case 'up': P([[0, 11], [0, -8]]); g.stroke(); P([[-7, -2], [0, -10], [7, -2]]); g.stroke(); break;
      case 'down': g.beginPath(); g.arc(-2, 4, 11, Math.PI * 1.25, Math.PI * 1.9); g.stroke(); P([[4, -3], [8.5, 1.5], [9, -5]]); g.stroke(); break;
      case 'steps': this.YY.rr(g, -9, -10, 6, 10, 3); g.fill(); this.YY.rr(g, 3, -2, 6, 10, 3); g.fill(); dot(-6, 3, 2.2); dot(6, 11, 2.2); break;
      case 'spark': P([[0, -11], [2.5, -2.5], [11, 0], [2.5, 2.5], [0, 11], [-2.5, 2.5], [-11, 0], [-2.5, -2.5]]); g.closePath(); g.fill(); break;
      case 'trophy':
        P([[-7, -10], [7, -10], [6, 0]]); g.quadraticCurveTo(0, 6, -6, 0); g.closePath(); g.fill();
        g.beginPath(); g.arc(-8, -5, 3.5, Math.PI * .5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(8, -5, 3.5, -Math.PI * .5, Math.PI * .5); g.stroke();
        P([[0, 3], [0, 8]]); g.stroke(); P([[-6, 10], [6, 10]]); g.lineWidth = 3; g.stroke(); break;
      case 'home': P([[-10, -1], [0, -10], [10, -1]]); g.stroke(); P([[-7, -3], [-7, 9], [7, 9], [7, -3]]); g.stroke(); break;
      case 'map': P([[-10, -7], [-3.5, -10], [3.5, -7], [10, -10], [10, 7], [3.5, 10], [-3.5, 7], [-10, 10]]); g.closePath(); g.stroke(); P([[-3.5, -10], [-3.5, 7]]); g.stroke(); P([[3.5, -7], [3.5, 10]]); g.stroke(); break;
      case 'retry': g.beginPath(); g.arc(0, 0, 8.5, -Math.PI * .1, Math.PI * 1.55); g.stroke(); P([[5, -12], [8.5, -3], [-.5, -3.5]]); g.stroke(); break;
      case 'sound': P([[-10, -4], [-5, -4], [1, -9], [1, 9], [-5, 4], [-10, 4]]); g.closePath(); g.fill(); g.beginPath(); g.arc(2, 0, 6, -.8, .8); g.stroke(); g.beginPath(); g.arc(2, 0, 10.5, -.8, .8); g.stroke(); break;
      case 'vibrate': this.YY.rr(g, -5, -10, 10, 20, 2.5); g.stroke(); P([[-9, -5], [-9, 5]]); g.stroke(); P([[9, -5], [9, 5]]); g.stroke(); break;
      case 'smile': ring(0, 0, 10.5); dot(-3.8, -2.5, 1.7); dot(3.8, -2.5, 1.7); g.beginPath(); g.arc(0, 1.5, 5.2, .2, Math.PI - .2); g.stroke(); break;
      case 'mute': g.beginPath(); g.moveTo(-10, -4); g.lineTo(-5, -4); g.lineTo(1, -9); g.lineTo(1, 9); g.lineTo(-5, 4); g.lineTo(-10, 4); g.closePath(); g.stroke(); P([[5, -4], [11, 4]]); g.stroke(); P([[11, -4], [5, 4]]); g.stroke(); break;
      case 'eye': g.beginPath(); g.moveTo(-11, 0); g.quadraticCurveTo(0, -11, 11, 0); g.quadraticCurveTo(0, 11, -11, 0); g.stroke(); dot(0, 0, 3.4); break;
      case 'shield': g.beginPath(); g.moveTo(0, -11); g.lineTo(9, -7); g.quadraticCurveTo(9, 6, 0, 11); g.quadraticCurveTo(-9, 6, -9, -7); g.closePath(); g.stroke(); P([[-4, 0], [-1, 3.5], [5, -3]]); g.stroke(); break;
      case 'plus': P([[-8, 0], [8, 0]]); g.stroke(); P([[0, -8], [0, 8]]); g.stroke(); break;
      case 'trash': P([[-10, -6], [10, -6]]); g.stroke(); P([[-7, -6], [-6, 10], [6, 10], [7, -6]]); g.stroke(); P([[-3, -6], [-3, -10], [3, -10], [3, -6]]); g.stroke(); break;
      case 'flag': P([[-7, 11], [-7, -10]]); g.stroke(); P([[-7, -10], [9, -6], [-7, -1]]); g.closePath(); g.fill(); break;
      case 'stats': this.YY.rr(g, -10, 0, 5, 10, 1.5); g.fill(); this.YY.rr(g, -2.5, -6, 5, 16, 1.5); g.fill(); this.YY.rr(g, 5, -10, 5, 20, 1.5); g.fill(); break;
      case 'key': ring(-4, 0, 5.5); P([[1.5, 0], [11, 0], [11, 4]]); g.stroke(); P([[7, 0], [7, 3.5]]); g.stroke(); break;
      case 'mark':
        // 羽印：八角金印框 + 羽球三翎徽记
        P([[-5, -10.5], [5, -10.5], [10.5, -5], [10.5, 5], [5, 10.5], [-5, 10.5], [-10.5, 5], [-10.5, -5]]);
        g.closePath(); g.lineWidth = 2; g.stroke();
        P([[0, 2.5], [0, -6.8]]); g.lineWidth = 2.1; g.stroke();
        P([[-.5, 2.5], [-5.2, -4.8]]); g.stroke();
        P([[.5, 2.5], [5.2, -4.8]]); g.stroke();
        dot(0, 5.2, 2.5);
        break;
      default: dot(0, 0, 4);
    }
    g.restore();
  }
  scrollArea(id, x, y, w, h, contentHeight, draw, { bleed = 6, fade = true } = {}) {
    if (!(w > 0 && h > 0)) return 0;
    const max = Math.max(0, contentHeight - h);
    if (this.scrollVel?.[id]) {
      const dt = Math.min(.05, Math.max(0, this.now - (this.scrollLast?.[id] ?? this.now)));
      this.scrollLast ||= {}; this.scrollLast[id] = this.now;
      let v = this.scrollVel[id];
      const next = (this.scroll[id] || 0) + v * dt;
      if (next <= 0 || next >= max) v = 0;
      else v *= Math.exp(-7.5 * dt);
      this.scroll[id] = Math.max(0, Math.min(max, next));
      this.scrollVel[id] = Math.abs(v) > 18 ? v : 0;
      if (this.scrollVel[id]) this.app.requestDraw();
    }
    const off = Math.max(0, Math.min(max, this.scroll[id] || 0)); this.scroll[id] = off;
    const region = { id, x, y, w, h, max };
    this.regions.push(region);
    this.g.save(); this.g.beginPath(); this.g.rect(x - bleed, y, w + 2 * bleed, h); this.g.clip();
    const start = this.buttons.length; draw(y - off);
    for (let i = start; i < this.buttons.length; i++) {
      const b = this.buttons[i], top = Math.max(b.y, y), bottom = Math.min(b.y + b.h, y + h);
      b.y = top; b.h = Math.max(0, bottom - top); b.clipRegion = region; if (b.h === 0) b.disabled = true;
    }
    this.g.restore();
    if (max > 0) {
      // 上下渐隐：明确告诉玩家列表还有内容，而不是把下一行硬切掉。
      const topFade = Math.min(16, h * .25), bottomFade = Math.min(22, h * .25);
      if (fade && off > 2) { this.g.fillStyle = this.grad(0, y, 0, y + topFade, [[0, 'rgba(12,25,40,.8)'], [1, 'rgba(12,25,40,0)']]); this.g.fillRect(x - bleed, y, w + 2 * bleed, topFade); }
      if (fade && off < max - 2) { this.g.fillStyle = this.grad(0, y + h - bottomFade, 0, y + h, [[0, 'rgba(12,25,40,0)'], [1, 'rgba(12,25,40,.78)']]); this.g.fillRect(x - bleed, y + h - bottomFade, w + 2 * bleed, bottomFade); }
      const th = Math.max(Math.min(28, h * .6), h * h / contentHeight);
      this.rect(x + w + 2, y, 3, h, 'rgba(255,255,255,.07)', 2);
      this.rect(x + w + 2, y + off / max * (h - th), 3, th, 'rgba(135,195,235,.75)', 2);
    }
    return max;
  }
  backdrop(kind) { this.inkBackdrop(kind); }

  // ---------- 对局触控 ----------
  makeControls(mode, preview = false, actionOffset = mode === 'duo' ? 6 : 24) {
    const controls = [], W = this.W, H = this.H;
    const circle = (id, action, player, x, y, r, label, color, extra) => controls.push({ id, action, player, x, y, r, hitR: r + 12, label, color, ...extra });
    const SK = this.YY.SKILLS, kits = this.app.input.skill;
    // 携带的两个主动技能：kits 单人为 [a, b]，双人为 [[a, b], [c, d]]
    const list = (k) => Array.isArray(k) ? k : typeof k === 'string' ? [k] : [];
    const match=this.app.isOnline()?this.app.view:this.app.match;
    const actor=i=>match?.players[this.app.isOnline()?this.app.playerIndex:i];
    const kitOf=i=>!preview&&actor(i)?.cnt?.borrow?.act||(mode==='duo'?list(Array.isArray(kits)?kits[i]:null):i===0?list(kits):[]);
    const book=(i,x,y)=>{
      const ownsBook=actor(i)?.passive==='suxieben'||this.app.isOnline()&&list(kits).some(id=>SK[id]?.portraitSkill);
      if(!preview&&ownsBook)circle(mode==='duo'?'p'+i+'-sketch':'sketch','sketch',i,x,y,22,'写生','#dab985',{skillId:'suxieben'});
    };
    const skillKey = (id, slot, player, x, y, r) => {
      const sk = this.YY.skillDescription(kitOf(player)[slot],match?.courtMode);
      if (sk || preview) circle(id, slot ? 'skill2' : 'skill', player, x, y, r, preview ? (slot ? '技能二' : '技能一') : sk.short, sk?.color || C.purple, { cost: sk?.cost || 100, skillId:kitOf(player)[slot], aim:sk?.aim });
    };
    // 方向区：左右两半共用一块大判定区，手指在区内左右滑动即换向，压在中缝也不会丢方向。
    const spatial = this.app.input.ctrls.some(c=>c.court3D) || preview && !this.app.inGame() && this.app.settings.courtMode === '3d';
    const preferStick = this.app.settings.moveCtrl === 'stick';
    const pad = (prefix, player, cx, cy, r, off, zone) => {
      const layout = { cx, cy, r, off };
      if (spatial || preferStick) {
        const R = preferStick ? Math.round(r * 1.15) : r;
        // Use the same saved movement footprint in both courts. In 3D the
        // joystick fits inside the space reserved for the directional pad.
        controls.push({ id: prefix + 'move', player, x: cx, y: cy, r: R, stick: true, label: '摇杆', pad: preferStick ? undefined : layout, zone });
        return;
      }
      zone.cx = cx;
      controls.push({ id: prefix + 'left', player, x: cx - off, y: cy, r, dir: -1, label: '‹', zone, pad: layout });
      controls.push({ id: prefix + 'right', player, x: cx + off, y: cy, r, dir: 1, label: '›', zone, pad: layout });
    };
    if (mode === 'duo') {
      for (let i = 0; i < 2; i++) {
        const base = i * W / 2, half = W / 2;
        pad(`p${i}-`, i, base + 108, H - 72, 32, 36, { x: base, y: H * .45, w: half * .55, h: H * .55 });
        circle(`p${i}-jump`, 'jump', i, base + half - 50, H - 62, 34, '跳', C.gold);
        circle(`p${i}-clear`, 'clear', i, base + half - 128, H - 56, 28, '高远', C.cyan);
        circle(`p${i}-drop`, 'drop', i, base + half - 118, H - 128, 28, '吊球', C.green);
        circle(`p${i}-smash`, 'smash', i, base + half - 48, H - 140, 28, '扣杀', C.red);
        book(i,base+half-190,H-198);
        skillKey(`p${i}-skill`, 0, i, base + half - 124, H - 196, 23);
        skillKey(`p${i}-skill2`, 1, i, base + half - 58, H - 208, 23);
      }
      for (const b of controls) if (b.hitR) b.hitR = b.r + 8;
    } else {
      // Bring the visible pad under the resting thumb; keep the wider slide
      // target so drifting fingers still move without requiring an exact hit.
      const cx = Math.min(164, W * .24);
      pad('', 0, cx, H - 84, 44, 50, { x: 0, y: H * .45, w: cx + 94 + 40, h: H * .55 });
      circle('jump', 'jump', 0, W - 86, H - 74, 42, '跳', C.gold);
      circle('clear', 'clear', 0, W - 182, H - 62, 34, '高远', C.cyan);
      circle('drop', 'drop', 0, W - 170, H - 150, 34, '吊球', C.green);
      circle('smash', 'smash', 0, W - 82, H - 174, 34, '扣杀', C.red);
      book(0,W-249,H-251);
      skillKey('skill', 0, 0, W - 84, H - 260, 27);
      skillKey('skill2', 1, 0, W - 168, H - 250, 27);
    }
    for (const button of controls) if (button.action) button.x += actionOffset;
    const shotControl = this.app.academy?.shotControl ?? this.app.settings.shotControl;
    if(!spatial&&shotControl==='swipe')for(const b of controls)if(['clear','drop','smash'].includes(b.action))b.aim='shot';
    if (spatial) for (const b of controls) {
      b.spatialShot = ['clear', 'drop', 'smash'].includes(b.action);
      const holdPole=b.skillId==='shensuo'&&actor(b.player)?.cupCraft==='shensuo';
      b.aim = holdPole||this.YY.spatialSkillDrag(b.skillId)?'vector':b.spatialShot && this.app.spatialSwipe() ? 'court-shot' : false;
    }
    return controls;
  }
  arrangedControls(mode, saved, preview = false) {
    const result = ControlLayout.apply(this.makeControls(mode, preview), saved, this.W, this.H, mode);
    if (result.fits) return result;
    // Older saves store only the buttons the player dragged. A moved default
    // can now collide with one of those buttons on the same screen.
    if (Object.keys(saved || {}).length) {
      const previous = ControlLayout.apply(this.makeControls(mode, preview, 0), saved, this.W, this.H, mode);
      if (previous.fits) return previous;
    }
    // A much narrower screen may no longer fit a stored layout. Use a valid
    // default without deleting the saved layout for the original screen.
    return { ...ControlLayout.apply(this.makeControls(mode, preview), {}, this.W, this.H, mode), adapted: true };
  }
  /** 触屏按键在屏幕上的矩形（渲染器的技能播报卡据此让位） */
  screenRect(r) {
    const k = this.scale;
    return { x: this.originX + r.x * k, y: this.originY + r.y * k, w: r.w * k, h: r.h * k };
  }
  courtButtons() {
    const a = this.app, x = PAD - 6;
    const tools = [{ id: 'pause', x, icon: 'pause', run: () => a.togglePause() }];
    if (a.isTraining()) tools.push({ id: 'train-open', x: x + 48, icon: 'gear', run: () => a.openTrainer() });
    if (a.skillTrial) tools.push({ id: 'trial-back', x: x + 96, icon: 'book', run: () => a.returnSkillGuide() });
    return tools.map(b => ({ ...b, y: 10, w: 42, h: 40 }));
  }
  headerControlRects() {
    const buttons = this.courtButtons();
    const powers=this.app.match?.cupRules?.powers;
    if(!this.app.screen&&powers?.selected)for(const slot of this.cupActiveSlots?.(this.app.match)||[])buttons.push(slot);
    if (this.app.emoteOn?.()) buttons.push(...this.emoteButtons());
    return buttons.map(b => this.screenRect(b));
  }
  courtOverlayHit(p) {
    return this.buttons.some(b=>b.id?.startsWith('cup-cast-')&&this.contains(b,p,3))||this.courtButtons().some(b => this.contains(b, p, 4)) || this.emoteHit(p);
  }
  courtControlRects() {
    const rects = this.headerControlRects();
    for (const b of this.controls || []) if (b.r > 0) rects.push(this.screenRect({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }));
    return rects;
  }
  controlRects() {
    const rects = this.courtControlRects();
    const open = this.app.emotePanel && this.emoteButtons().find(b => b.who === this.app.emotePanel.who);
    const panel = open && this.emotePanelRect(open);
    if (panel) rects.push(this.screenRect(panel));
    return rects;
  }
  painterLayoutKey() {
    const m=this.app.isOnline()?this.app.view:this.app.match;
    return m?.players.map(p=>p.passive==='suxieben'?'book:'+ (p.cnt?.borrow?.act||[]).join():'').join('|');
  }
  layoutControls() {
    if (!this.app.input) return;
    const mode = this.app.input.layout;
    const { controls } = this.arrangedControls(mode, this.savedControls[mode]);
    this.controls = this.P.web?.arrangeControls(this, controls) || controls;
    this.app.input.setControls(this.controls);
    this.painterControls=this.painterLayoutKey();
    for (const b of this.controls) if (b.aim && b.aim !== 'court-shot') b.cancel = { x:Math.max(60,b.x-110), y:Math.max(68,b.y-90), r:25 };
  }
  openControlEditor(back = 'settings') {
    this.app.show('controlEditor');
    this.editor = { back, mode: back === 'pause' ? this.app.input.layout : 'solo', draft: ControlLayout.clean(this.savedControls), selected: null, drag: null };
    this.refreshControlEditor();
  }
  refreshControlEditor() {
    const e = this.editor; if (!e) return;
    const layout = this.arrangedControls(e.mode, e.draft[e.mode], true);
    if (layout.adapted) e.draft[e.mode] = {};
    e.controls = layout.controls; e.groups = layout.groups; e.adapted = layout.adapted;
    e.conflicts = new Set();
  }
  closeControlEditor(save = false) {
    const e = this.editor; if (!e) return;
    if (save) {
      if (e.drag || e.conflicts.size) return this.P.toast('请先松开按键，完成位置调整');
      if (!this.P.write(ControlLayout.KEY, e.draft)) return this.P.toast('保存失败，请检查设备存储空间');
      this.savedControls = ControlLayout.clean(e.draft);
    }
    this.editor = null; this.app.show(e.back); this.layoutControls();
    if (save) this.P.toast('键位已保存');
  }
  controlEditor() {
    const e = this.editor; if (!e) return;
    const g = this.g, W = this.W, H = this.H;
    this.header('自定义键位', '', () => this.closeControlEditor(false));
    this.button('layout-save', '保存', this.capL - 96, 10, 96, 40, () => this.closeControlEditor(true), { primary: true, size: 16 });
    for (const [i, mode] of ['solo', 'duo'].entries()) this.button('layout-' + mode, i ? '同屏双人' : '单人 / 联机', PAD + i * 116, 62, 108, 28, () => {
      this.cancel(); e.mode = mode; e.selected = null; this.refreshControlEditor();
    }, { selected: e.mode === mode, size: 12, radius: 10 });
    this.button('layout-reset', '恢复默认', W - PAD - 100, 62, 100, 28, () => {
      this.cancel(); e.draft[e.mode] = {}; e.selected = null; this.refreshControlEditor();
    }, { size: 12, radius: 10 });
    this.seg('movectl-editor', 244, 62, 150, 28, [['pad', '方向键'], ['stick', '摇杆']], this.app.settings.moveCtrl === 'stick' ? 'stick' : 'pad', v => { this.cancel(); this.app.setMoveCtrl(v); }, { size: 12 });
    const hint = e.conflicts.size ? '位置重叠，松手将回到原位' : e.adapted ? '当前屏幕使用默认布局，可重新拖动调整' : '拖动按键 · 移动区整体调整';
    this.text(hint, 404, 76, 12, e.conflicts.size ? C.red : C.sub, 500, 'left', W - 520);
    g.save(); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
    for (let x = PAD; x < W; x += 32) { g.beginPath(); g.moveTo(x, 100); g.lineTo(x, H - 12); g.stroke(); }
    for (let y = 100; y < H; y += 32) { g.beginPath(); g.moveTo(PAD, y); g.lineTo(W - PAD, y); g.stroke(); }
    if (e.mode === 'duo') { g.strokeStyle = 'rgba(135,195,235,.35)'; g.beginPath(); g.moveTo(W / 2, 100); g.lineTo(W / 2, H - 12); g.stroke(); }
    g.restore();
    this.drawControls(e.controls, true);
    for (const item of e.groups) {
      const color = e.conflicts.has(item.id) ? C.red : item.id === e.selected ? C.gold : 'rgba(220,235,255,.48)';
      this.rect(item.x - item.off - item.r - 4, item.y - item.r - 4, (item.off + item.r + 4) * 2, (item.r + 4) * 2, null, item.r + 4, color, item.id === e.selected ? 2 : 1);
      if (item.off || item.buttons[0]?.stick) this.text(e.mode === 'duo' ? `${item.player + 1}号移动` : '移动区', item.x, item.y - (item.buttons[0]?.stick ? item.r + 12 : 0), 11, color, 700, 'center');
    }
  }
  drawControls(controls = this.controls, editing = false) {
    const g = this.g, a = this.app;
    if (!controls) { this.layoutControls(); controls = this.controls; }
    const m = a.isOnline() ? a.view : a.match;
    if(!editing&&controls===this.controls&&m?.players){
      if(this.painterControls!==this.painterLayoutKey()){this.layoutControls();controls=this.controls;}
    }
    const server = editing ? null : a.serveControlPlayer();
    const ready = !editing&&m?.players ? m.players.map(p=>m.courtMode==='3d'
      ?this.YY.courtContactPrompt(m,p):a.settings.hint&&this.YY.sideContactPrompt(m,p)):[];
    const renderer=a.R, motion=renderer.nativeMotion;
    const frame=!editing && m && motion?.source===m ? motion.view : null;
    const bodies=[];
    const addBody=(points,pad)=>{
      const xs=points.map(q=>(q.x-this.originX)/this.scale), ys=points.map(q=>(q.y-this.originY)/this.scale);
      pad/=this.scale;
      bodies.push({left:Math.min(...xs)-pad,right:Math.max(...xs)+pad,top:Math.min(...ys)-pad,bottom:Math.max(...ys)+pad*.4});
    };
    if(frame)for(const p of frame.players){
      if(frame.practice && !frame.tutorial && !frame.sparring && p.idx===1 || this.YY.teacherAlpha?.(frame,p,renderer.teacherViewer)===0)continue;
      if(frame.courtMode==='3d'){
        const rig=motion.rigs.get(p), view=renderer.court3D;
        if(rig&&view){
          const points=[rig.hd,rig.W,rig.headR,rig.F1,rig.F2].map(v=>view.project(...v));
          addBody(points,points[0].k*.24);
        }
      }else{
        const pose=motion.cache.get(p), project=v=>renderer.screenPoint(p.x+p.dir*v[0],p.y+v[1]);
        const low=p.buff?.dive>0||p.buff?.prone>0;
        const joints=low ? [[-.5,0],[1.45,.7]] : pose ? [pose.hd,pose.F1,pose.F2,pose.W,this.YY.racketHead(pose)] : [[-.34,0],[.42,1.65]];
        addBody(joints.map(project),renderer.sc*renderer.cam.z*.25);
      }
    }
    const shuttles=frame ? motion.shuttles.map(q=>({...this.point(q.x,q.y),r:q.r/this.scale})) : [];
    const faceAlpha = (x, y, r) => {
      let opacity = 1;
      for (const body of bodies) {
        const dx = Math.max(body.left-x, x-body.right, 0), dy = Math.max(body.top-y, y-body.bottom, 0);
        opacity = Math.min(opacity, .14 + .86 * this.YY.clamp((Math.hypot(dx,dy) / r - .35) / .85, 0, 1));
      }
      for(const s of shuttles)opacity=Math.min(opacity,.16+.84*this.YY.clamp((Math.hypot(s.x-x,s.y-y)-s.r)/r,0,1));
      return opacity;
    };
    // Keep the actual shuttle pixels untouched. Controls remain interactive
    // over this area, but their paint is clipped away so the flight path is
    // always readable beneath the HUD.
    if (shuttles.length) {
      g.save();
      g.beginPath();
      g.rect(-this.originX / this.scale, -this.originY / this.scale, this.v.W / this.scale, this.v.H / this.scale);
      for (const s of shuttles) { g.moveTo(s.x + s.r, s.y); g.arc(s.x, s.y, s.r, Math.PI * 2, 0, true); }
      g.clip('evenodd');
    }
    const held = b => { if (editing) return false; for (const p of a.input.pointers.values()) if (p.hit?.id === b.id || (b.dir && p.hit?.player === b.player && p.dir === b.dir)) return true; for (const k of a.input.keys.values()) if (b.dir ? k.hit?.player === b.player && k.dir === b.dir : k.hit?.id === b.id) return true; return false; };
    const pads = new Set(), energyAnchor = controls.some(c => c.action === 'skill2') ? 'skill2' : 'skill';
    for (const b of controls) {
      if (b.stick) {
        this.drawStick(b, editing, faceAlpha);
        const sp = !editing && m?.players?.[a.isOnline() ? a.playerIndex : b.player];
        if (sp?.buff?.prismDizzy > 0) {
          this.circle(b.x, b.y, b.r + 3, null, '#ffa044', 2.2);
          this.chip('左右反转', b.x, b.y - b.r - 12, '#ffa044', { align: 'center', size: 10, h: 18 });
        } else if (sp?.buff?.prismFrost > 0) {
          this.circle(b.x, b.y, b.r + 3, null, '#639bff', 2.2);
          this.chip('冰冻减速', b.x, b.y - b.r - 12, '#639bff', { align: 'center', size: 10, h: 18 });
        } else if (sp?.buff?.prismBurn > 0) {
          this.circle(b.x, b.y, b.r + 3, null, '#ff685e', 2);
        }
        continue;
      }
      if (b.dir) {
        if (pads.has(b.zone)) continue; pads.add(b.zone);
        const { cx, cy, r, off } = b.pad, left = controls.find(c => c.zone === b.zone && c.dir < 0), right = controls.find(c => c.zone === b.zone && c.dir > 0);
        const x = cx - off - r, w = (off + r) * 2, h = r * 2, y = cy - r;
        const dp = !editing && m?.players?.[a.isOnline() ? a.playerIndex : b.player];
        const dizzy = dp?.buff?.prismDizzy > 0, frost = dp?.buff?.prismFrost > 0, burn = dp?.buff?.prismBurn > 0;
        const padStroke = dizzy ? '#ffa044' : frost ? '#639bff' : burn ? '#ff685e' : 'rgba(190,222,247,.38)';
        g.save();g.globalAlpha*=faceAlpha(cx,cy,r);
        this.rect(x, y, w, h, this.grad(0, y, 0, y + h, [[0, 'rgba(190,222,247,.06)'], [1, 'rgba(26,48,76,.12)']]), r, padStroke, dizzy || frost || burn ? 2 : 1.2);
        for (const [c, d] of [[left, -1], [right, 1]]) {
          const on = held(c);
          if (on) {
            g.save(); this.YY.rr(g, x, y, w, h, r); g.clip();
            g.fillStyle = this.grad(cx, 0, cx + d * w / 2, 0, [[0, 'rgba(135,195,235,.04)'], [1, 'rgba(135,195,235,.18)']]);
            g.fillRect(d < 0 ? x : cx, y, w / 2, h); g.restore();
          }
          this.icon(d < 0 ? 'left' : 'right', cx + d * off, cy + 1.2, r * .62, 'rgba(0,0,0,.45)');
          this.icon(d < 0 ? 'left' : 'right', cx + d * off, cy, r * .62, on ? C.gold : dizzy ? '#ffd49b' : 'rgba(255,245,224,.92)');
        }
        this.rect(cx - .75, cy - r * .55, 1.5, r * 1.1, 'rgba(255,255,255,.18)', 1);
        if (dizzy) this.chip('左右反转', cx, y - 12, '#ffa044', { align: 'center', size: 10, h: 18 });
        else if (frost) this.chip('冰冻减速', cx, y - 12, '#639bff', { align: 'center', size: 10, h: 18 });
        g.restore();continue;
      }
      const on = held(b), r = b.r * (on ? .94 : 1);
      const serveStroke = b.player === server && this.YY.SERVE_STROKES.includes(b.action);
      const servingDrive = serveStroke && b.action === 'smash';
      const disabled = !editing && !a.courtActionAllowed(b.player, b.action);
      const skillButton = b.action === 'skill' || b.action === 'skill2';
      const player = a.isOnline() ? a.playerIndex : b.player, p = m?.players[player], energy = p?.energy || 0;
      if(!editing&&b.skillId==='yueliang'&&m?.shuttle.ctl?.k==='orbit'&&m.shuttle.ctl.o===player)b.tangentRelease=true;
      else if(b.tangentRelease)delete b.tangentRelease;
      const again = skillButton && !editing && p && this.YY.skillRecastReady?.(m,p,b.skillId);
      const prepared = skillButton && !editing && p && this.YY.skillPrepared?.(m,p,b.skillId);
      const portrait=this.YY.SKILLS[b.skillId]?.portraitSkill;
      if(b.skillId==='shensuo'&&a.ctrlFor?.[player])a.ctrlFor[player].cupPole=p?.cupCraft==='shensuo';
      const phase=skillButton&&!editing&&p?this.YY.skillState(m,p,b.skillId):null;
      const gold=portrait&&phase?.canAct,color=gold?'#ffdf61':b.color||C.text;
      const cost = again || prepared ? 0 : this.YY.skillEnergyCost(p,b.skillId,m.courtMode);
      // An already paid device has its own clock. Never grey out a free follow-up.
      const running = again || prepared || phase?.active && b.skillId!=='fanshe';
      const energyLow = !editing && skillButton && !running && !phase?.canAct && energy < cost;
      const opacity=faceAlpha(b.x,b.y,r+6) * (disabled ? .32 : 1);
      g.save(); if (energyLow) g.globalAlpha *= .65;
      if(b.action==='sketch'&&!editing&&p){
        const seconds=Math.ceil((p.cnt?.drawReady||0)-m.time);
        this.circle(b.x,b.y,r,'#344254','#d8bd88',2);
        this.YY.SkillIcons.draw(g,'suxieben',b.x,b.y-r*.23,r*.93,'#f1dca7');
        this.text(seconds>0?seconds+'秒':'写生',b.x,b.y+r*.42,11,seconds>0?C.sub:C.text,800,'center');
        g.restore();continue;
      }
      const recipe=b.skillId==='luchao'&&p&&this.YY.botanyButtonRecipe(m,p);
      const face = energyLow ? {...b,color:'#abbcc4'} : servingDrive ? { ...b, glyph: 'drive', label: '抽球' } : recipe ? { ...b, recipe, color: recipe.color } : gold ? { ...b, color } : b;
      const playerLook=skillButton&&p&&!editing?a.R.lookOf(m,player):null;
      this.controlFace(playerLook?{...face,forge:!!playerLook.forge,prism:!!playerLook.prism,tide:!!playerLook.tide,luna:!!playerLook.luna,vibe:!!playerLook.vibe,tempest:!!playerLook.tempest}:face,r,on,editing,opacity);
      g.restore();
      g.save(); g.globalAlpha*=opacity;
      if (!editing && p?.buff) {
        if (!serveStroke && (p.buff.prismScrambleA > 0 || p.buff.prismScrambleB > 0) && ['clear', 'drop', 'smash'].includes(b.action)) {
          const mapped = this.YY.prismShotButton?.(p.buff, b.action) || b.action;
          const mappedName = { clear: '高远', drop: '吊球', smash: '扣杀' }[mapped] || '';
          g.save(); g.globalAlpha *= .65 + .3 * Math.sin(this.now * 10);
          this.circle(b.x, b.y, r + 4.5, null, '#58dfdc', 2.2); g.restore();
          this.chip('→' + mappedName, b.x, b.y - r - 8, '#58dfdc', { align: 'center', size: 9.5, h: 16 });
        } else if (p.buff.prismThorns > 0 && b.action === 'jump') {
          this.circle(b.x, b.y, r, 'rgba(16,38,24,.58)', '#75e781', 2);
          this.text('禁跳', b.x, b.y, 12, '#a9f8a6', 900, 'center');
        }
      }
      if(!editing&&p&&!serveStroke&&this.YY.SERVE_STROKES.includes(b.action)){
        const btn=p.buff?this.YY.prismShotButton(p.buff,b.action):b.action;
        const queued=p.shotQueue3D?.btn===btn||p.bufferedShot===btn;
        const stroke=motion?.source===m&&motion.strokes[player];
        const age=stroke?renderer.time-stroke.at:1;
        if(queued)this.circle(b.x,b.y,r+4,null,'#ffdc8a',2.6);
        else if(stroke?.btn===btn&&age>=0&&age<.19){
          const u=age/.19,hit=stroke.type==='hit';
          const tint=stroke.type==='whiff'||hit&&stroke.tier==='strained'?'#ff977d':
            hit&&stroke.tier==='perfect'?'#ffe18c':hit?'#98ffde':'#e1f5ff';
          g.save();g.globalAlpha*=(1-u)**1.3;
          this.circle(b.x,b.y,r+2+u*(hit?10:4),null,tint,hit?2+2*stroke.force:1.8);
          g.restore();
        }else if(ready[player])this.circle(b.x,b.y,r+4,null,'#acffde',2);
      }
      if (skillButton && !editing) {
        const ready=!!phase?.canAct;
        const follow=this.YY.skillFollowUpAvailable(m,p,b.skillId,phase);
        const ring=energyLow?'#a5c8de':ready?'#ffda65':running?color:'#91e4df';
        const ratio=running?phase.ratio:cost?Math.min(1,energy/cost):1;
        this.circle(b.x,b.y,b.r+4,null,'#11212ee6',5.5);
        if(ready){
          g.save();g.globalAlpha*=.56+.23*Math.sin(this.now*6);
          this.circle(b.x,b.y,b.r+7,null,'#ffedaa',2);g.restore();
        }
        g.lineCap='round';g.beginPath();
        g.arc(b.x,b.y,b.r+4,-Math.PI/2,-Math.PI/2+Math.PI*2*ratio);
        g.strokeStyle=ring;g.lineWidth=ready?4:energyLow?2.5:3;g.stroke();g.lineCap='butt';
        if(b.skillId==='xingyin'&&phase?.recast||follow)this.followUpRing(b.x,b.y,r-2,this.now,b.skillId==='xingyin'?phase?.ratio:undefined);
        let caption;
        if(energyLow)caption='差'+Math.ceil(cost-energy);
        else if(follow&&b.skillId==='fanshe')caption='免费';
        else if(running||portrait||phase?.label==='集齐三拍'||m?.cupRules&&phase?.canAct||b.skillId==='zhongli'&&ready)
          caption=(phase?.label||'').split(' · ')[0];
        else if(ready)caption='就绪 '+cost;
        else if(m.phase==='serve')caption='待发球';
        else if(p.skillCd>0)caption='冷却';
        else if(b.skillId==='meida'||b.skillId==='huichao')caption='等来球';
        else caption='已充能';
        if(b.skillId==='xingyin'&&p.cnt?.garden){
          const book=p.cnt.garden,order=book.vines?.order||book.notes;
          for(let i=0;i<3;i++){
            const used=i<(book.vines?.spent||0),tint=this.YY.BOTANY_NOTES[order[i]]?.color||'#8a999a';
            this.circle(b.x+(i-1)*r*.35,b.y-r*.83,r*.085,used||!order[i]?'#29373c':tint,tint,1);
          }
        }
        if(caption){
          const w=Math.min(b.r*2.1,Math.max(34,this.measure(caption,10,800)+10)),y=b.y+b.r*.87;
          const bg=energyLow?'#522d26':ready?'#ffdb69':'#132b38';
          const fg=energyLow?'#ffceaf':ready?'#332310':'#e4ffff';
          this.rect(b.x-w/2,y-7,w,14,bg,7,energyLow?'#ff996b':ready?'#fff1ad':ring,1);
          this.text(caption,b.x,y,10,fg,800,'center',w-5);
        }
        const charges = phase?.charges ?? (!phase && prepared ? this.YY.skillState?.(m,p,b.skillId)?.charges : null);
        if(phase?.maxCharges){
          const radius = Math.max(2.6, r * .115);
          for(let i=0;i<phase.maxCharges;i++){
            const x = b.x + (i - (phase.maxCharges - 1) / 2) * radius * 3;
            const filled = i < charges;
            this.circle(x, b.y - r * .75, radius, filled ? color : '#17283c', this.alpha(color, filled ? 1 : .55), 1);
          }
        }else if(charges != null&&b.skillId!=='xingyin'){
          this.text('×'+charges,b.x,b.y-b.r*.8,10,color,800,'center',b.r*1.8);
        }
        if (!b.keyHint && a.input.layout !== 'duo' && b.action === energyAnchor) {
          const below=p.passive==='suxieben';
          const meter=!below&&phase&&p.passive!=='biaochi'&&this.YY.skillPassiveState?.(m,p);
          this.drawControlEnergy(b,energy,meter,below,shuttles);
        }
      }
      g.restore();
    }
    if (!editing) for (const p of a.input.aimRecords()) {
      const b = p.hit, col = p.cancelled ? C.red : b.color, c = b.cancel;
      if(a.academy && a.practice.gesture && b.action===a.practice.gate){
        if(c&&!p.keyboard){
          this.rect(c.x-22,c.y-14,44,28,p.cancelled?'#9c5046':'#293d39',6,p.cancelled?'#ffe4d5':'#cb9e89');
          this.text('× 取消',c.x,c.y,11.5,'#fff1e4',750,'center');
        }
        continue;
      }
      if (p.keyboard || b.aim === 'court-shot') { this.circle(b.x, b.y, b.r + 5, null, col, 2); continue; }
      if(b.aim==='shot'){
        // Only the vertical component reaches the 2D shot solver. Keep the
        // thumb marker in its actual dead zone even during a sideways drag.
        const y=Math.max(82,Math.min(this.H-82,p.startY));
        const gap=b.r+21,side=b.x>this.W/2?-1:1;
        const clear=x=>x>=20&&x<=this.W-20&&!controls.some(q=>q!==b&&q.r&&
          Math.abs(q.x-x)<q.r+15&&Math.abs(q.y-y)<78+q.r);
        const x=[b.x+side*gap,b.x-side*gap,b.x+side*(gap+28)].find(clear)??b.x;
        const strength=Math.abs(p.aim?.y||0)>.18?p.aim.y:0;
        this.rect(x-14,y-78,28,156,'rgba(6,24,37,.84)',14,col,1.3);
        this.text('深',x,y-64,11,col,800,'center');
        this.text('短',x,y+64,11,col,800,'center');
        this.rect(x-1,y-48,2,96,'rgba(200,239,240,.32)',1);
        this.rect(x-9,y-1,18,2,'rgba(235,248,255,.76)',1);
        const aimY=y-48*strength;
        this.rect(x-2,Math.min(y,aimY),4,Math.abs(y-aimY),col,2);
        this.circle(x,aimY,7,col,'#fffbef',1.5);
        if(c){this.circle(c.x,c.y,c.r,p.cancelled?'#b83747':'#142635df',C.red,2);this.text('×',c.x,c.y,25,'#fff',800,'center');}
        continue;
      }
      this.circle(p.startX,p.startY,68,'rgba(15,28,22,.28)',col,1.5);
      const dx=p.x-p.startX,dy=p.y-p.startY,n=Math.max(68,Math.hypot(dx,dy));
      this.circle(p.startX+dx/n*68,p.startY+dy/n*68,15,this.alpha(col,.3),col,2);
      if(c){ this.circle(c.x,c.y,c.r,p.cancelled?'rgba(255,70,80,.7)':'rgba(32,42,30,.85)',p.cancelled?'#fff':C.red,2); this.text('×',c.x,c.y,27,'#fff',800,'center'); }
    }
    if (shuttles.length) g.restore();
    if (!editing) this.P.web?.drawKeyboardHints(this, controls, server);
    if(!editing && a.isOnline() && a.net.status==='connected' && !a.net.awaitingWelcome){
      const latency=a.net.latencyMs;
      this.text(latency==null?'延迟 —':`延迟 ${latency} ms`,this.W/2,this.H-14,11,C.green,600,'center');
    }
    if (!editing) for (const b of this.courtButtons()) this.button(b.id, '', b.x, b.y, b.w, b.h, b.run, { icon: b.icon, iconSize: 18, radius: 14,
      ariaLabel: { pause: '暂停', 'train-open': '训练设置', 'trial-back': '返回技能详情' }[b.id] });
    if (!editing && a.emoteOn?.()) this.emoteBar();
    if(!editing&&m?.cupRules?.powers&&['serve','rally'].includes(m.phase))this.cupActiveHUD(m);
  }

  drawControlEnergy(b,energy,meter,below,shuttles) {
    const title='能量 '+Math.floor(energy),size=below?11:13;
    const detail=meter?meter.label+' '+meter.value+(meter.max?'/'+meter.max:''):'';
    const width=Math.max(this.measure(title,size,800),detail?Math.min(100,this.measure(detail,10,700)):0);
    const x=this.YY.clamp(below?b.x+width/2:b.x-b.r-10,width+2,this.W-2);
    const above=size/2+2, under=detail?25:above;
    const wanted=this.YY.clamp(below?b.y+b.r+15:b.y,above,this.H-under);
    // Keep both lines intact as a shuttle crosses the readout's normal spot.
    // Its cutout and the skill button stay at their original coordinates.
    const near=shuttles.filter(s=>s.x+s.r>=x-width-2 && s.x-s.r<=x+2);
    const clear=y=>near.every(s=>y+under<s.y-s.r || y-above>s.y+s.r);
    let y=wanted;
    if(!clear(y)){
      const slots=near.flatMap(s=>[s.y-s.r-under-2,s.y+s.r+above+2])
        .filter(v=>v>=above && v<=this.H-under && clear(v));
      if(!slots.length)return;
      y=slots.reduce((a,b)=>Math.abs(b-wanted)<Math.abs(a-wanted)?b:a);
    }
    this.text(title,x,y,size,C.gold,800,'right');
    if(detail)this.text(detail,x,y+18,10,C.sub,700,'right',100);
  }

  // ---------- 对局互动表情 ----------
  /** 表情按钮的位置：P1 / 在线在暂停键右侧；同屏 P2 在右上胶囊左侧 */
  emoteButtons() {
    const a = this.app;
    const button = (who, id, x, align) => ({ who, id, x, y: 10, w: 42, h: 40, align });
    if (a.mode === 'local') return [button(0, 'emote-0', PAD + 42, 'left'), button(1, 'emote-1', this.capL - 46, 'right')];
    return [button(a.isOnline()?a.playerIndex||0:0, 'emote', PAD + 42, 'left')];
  }
  emotePanelRect(b) {
    const hud = this.app.R.scoreboardLayout(), belowHud = (hud.y + hud.h + 5 - this.originY) / this.scale;
    const top = hud.side ? 58 : Math.max(58, belowHud);
    const besideHud = (hud.x + hud.w + 5 - this.originX) / this.scale;
    const clear = (r) => {
      const box = this.screenRect(r);
      if (hud.side && box.x < hud.x+hud.w && box.x+box.w > hud.x && box.y < hud.y+hud.h && box.y+box.h > hud.y) return false;
      return (this.controls || []).every((c) => {
        if (c.dir || c.stick) {
          const z = c.zone;
          return r.y + r.h <= z.y || r.y >= z.y + z.h || r.x >= z.x + z.w || r.x + r.w <= z.x;
        }
        const nx = Math.max(r.x, Math.min(c.x, r.x + r.w)), ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
        return Math.hypot(c.x - nx, c.y - ny) >= (c.hitR || c.r) + 3;
      });
    };
    if (this.app.isOnline() || this.app.mode==='ai') {
      // Keep the trigger above its popup. Mute shares the final row so a
      // separate header cannot push the panel down into the movement pad.
      const y=Math.max(b.y+b.h+5,top);
      for (const [cols,cell] of [[5,44],[7,44],[7,40],[7,36],[7,32],[14,32]]) {
        const rows=Math.ceil((this.YY.EMOTES.length+2)/cols), w=cols*cell+10, h=rows*cell+10;
        if(w>this.W-2*PAD || y+h>this.H-12)continue;
        const x=this.YY.clamp(b.x+b.w/2-cell/2-5,PAD-6,this.W-PAD-w);
        for (const py of hud.side ? [y,Math.max(y,belowHud)] : [y]) {
          if (py+h>this.H-12)continue;
          for (const left of hud.side ? [x,besideHud,PAD-6] : [x,PAD-6]) {
            if (left+w>this.W-PAD)continue;
            const panel={x:left,y:py,w,h,cell,cols};
            if(clear(panel))return panel;
          }
        }
      }
      return null;
    }
    for (const [cols, cell] of [[6,48], [6,42], [6,38], [6,34], [4,38], [4,34], [12,32]]) {
      const w = cols * cell + 10, h = Math.ceil(this.YY.EMOTES.length / cols) * cell + 10;
      const left = PAD - 6, right = this.W - PAD - w;
      const anchor = b.align === 'right' ? b.x + b.w - w : b.x - 48;
      const first = Math.max(left, Math.min(right, anchor));
      const candidates = [first, left, right];
      for (let x = left + 18; x < right; x += 18) candidates.push(x);
      candidates.sort((x, y) => Math.abs(x - first) - Math.abs(y - first));
      for (const y of [top + 23, top, top + 44, top + 72]) {
        if (y + h > this.H - 12) continue;
        for (const x of candidates) {
          const r = { x, y, w, h, cell, cols };
          if (clear(r)) return r;
        }
      }
    }
    return null;
  }
  emoteBar() {
    const a = this.app, YY = this.YY, g = this.g, t = this.now, panel = a.emotePanel;
    if (panel && t - panel.t > 6) a.emotePanel = null; // 6 秒不选自动收起
    for (const b of this.emoteButtons()) {
      const open = a.emotePanel && a.emotePanel.who === b.who, ready = a.emoteReady(b.who);
      this.button(b.id, '', b.x, b.y, 42, 40, () => a.toggleEmotes(b.who), { icon: 'smile', iconSize: 19, radius: 14, selected: open, color: ready ? C.text : C.dim });
      if (a.mode === 'local') this.text(b.who ? '2号' : '1号', b.x + 21, b.y + 46, 9, C.dim, 800, 'center');
      if (!open) continue;
      const r = this.emotePanelRect(b);
      if (!r) continue;
      this.rect(r.x, r.y, r.w, r.h, 'rgba(26,48,76,.9)', 16, 'rgba(135,195,235,.45)', 1.2);
      if (a.isOnline() || a.mode==='ai') {
        const muted = !!a.settings.emoteMute;
        this.button('emote-mute', muted ? '已屏蔽对方' : '屏蔽对方', r.x+r.w-2*r.cell-3,r.y+r.h-r.cell-3,2*r.cell-4,r.cell-4,
          () => a.toggleEmoteMute(), {size:11,radius:9,selected:muted});
      }
      YY.EMOTES.forEach((e, i) => {
        const cx = r.x + 5 + (i % r.cols) * r.cell, cy = r.y + 5 + Math.floor(i / r.cols) * r.cell, id = 'emo-' + e.id, pressed = this.isPressed(id);
        this.rect(cx + 2, cy + 2 + (pressed ? 1 : 0), r.cell - 4, r.cell - 4, pressed ? this.alpha(e.color, .3) : 'rgba(255,255,255,.05)', 12, this.alpha(e.color, pressed ? .8 : .25));
        g.save(); if (!ready) g.globalAlpha = .4;
        YY.drawEmote(g, e.id, cx + r.cell / 2, cy + r.cell / 2 - 5, r.cell * .26, pressed ? t * 2 : t * .6);
        this.text(e.name.replace(/[！…]/g, ''), cx + r.cell / 2, cy + r.cell - 8, r.cell < 44 ? 7.5 : 8.5, C.sub, 700, 'center', r.cell - 4);
        if (e.kind === 'throw') this.icon('next', cx + r.cell - 9, cy + 9, 8, C.gold);
        g.restore();
        this.buttons.push({ id, x: cx, y: cy, w: r.cell, h: r.cell, onClick: () => a.sendEmote(e.id, b.who) });
      });
    }
  }
  /** 表情按钮与打开的面板：触摸优先交给界面（不当作移动 / 击球） */
  emoteHit(p) {
    const a = this.app; if (!a.emoteOn?.() || a.screen) return false;
    for (const b of this.emoteButtons()) {
      if (this.contains(b, p, 4)) return true;
      const panel = a.emotePanel?.who === b.who && this.emotePanelRect(b);
      if (panel && this.contains(panel, p)) return true;
    }
    return false;
  }
  /** 浮动摇杆：松手时停在默认位置；按住时底盘出现在按下处，摇杆头跟随手指（横向决定移动） */
  drawStick(b, editing, faceAlpha) {
    const g = this.g, a = this.app;
    let held = null;
    if (!editing) for (const p of a.input.pointers.values()) if (p.hit === b || p.hit?.id === b.id) { held = p; break; }
    const R = b.r, ox = held?.ox ?? b.x, oy = held?.oy ?? b.y;
    const spatial = a.input.ctrls[b.player]?.court3D || editing && a.settings.courtMode === '3d';
    const dx = held ? spatial ? held.dir * R * .65 : Math.max(-R, Math.min(R, held.x - ox)) : 0;
    const dy = held ? spatial ? -(held.axisY || 0) * R * .65 : Math.max(-R * .35, Math.min(R * .35, (held.y - oy) * .35)) : 0;
    this.circle(ox, oy + 3, R, 'rgba(0,0,0,.22)');
    this.circle(ox, oy, R, this.grad(0, oy - R, 0, oy + R, [[0, 'rgba(190,222,247,.10)'], [1, 'rgba(26,48,76,.20)']]), held ? 'rgba(135,195,235,.75)' : 'rgba(190,222,247,.42)', held ? 2 : 1.2);
    if(spatial){this.icon('up',ox,oy-R*.7,R*.24,C.sub);this.icon('down',ox,oy+R*.7,R*.24,C.sub);}
    // 速度刻度：死区与全速位置
    g.save(); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1;
    for (const k of [-.85, -.12, .12, .85]) { g.beginPath(); g.moveTo(ox + k * R, oy - 6); g.lineTo(ox + k * R, oy + 6); g.stroke(); }
    g.restore();
    const v = held ? held.dir || 0 : 0;
    for (const d of [-1, 1]) this.icon(d < 0 ? 'left' : 'right', ox + d * R * .7, oy, R * .26, v * d > 0 ? C.gold : 'rgba(255,245,224,.7)');
    if (v) { g.save(); g.globalAlpha = .25 + .45 * Math.abs(v); this.rect(v < 0 ? ox + dx : ox, oy - 4, Math.abs(dx), 8, C.gold, 4); g.restore(); }
    const kr = R * .46;
    g.save(); g.globalAlpha *= faceAlpha(ox + dx, oy + dy, kr);
    this.circle(ox + dx, oy + dy + 2, kr, 'rgba(0,0,0,.3)');
    this.circle(ox + dx, oy + dy, kr, this.grad(0, oy + dy - kr, 0, oy + dy + kr, held ? [[0, C.goldHi], [1, C.goldLo]] : [[0, 'rgba(255,245,224,.92)'], [1, 'rgba(167,170,160,.88)']]));
    this.circle(ox + dx, oy + dy - kr * .25, kr * .62, 'rgba(255,255,255,.18)');
    g.restore();
  }

  draw(now = this.P.now()) {
    const a = this.app, g = this.g = a.R.ctx, dpr = a.R.dpr;
    this.buttons = []; this.regions = []; this.now = now / 1000;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(this.originX, this.originY); g.scale(this.scale, this.scale);
    g.textBaseline = 'middle';
    if (this.isPortrait) { this.portraitHint(); g.restore(); return; }
    if (this.picker && this.picker.screen !== a.screen) this.picker = null;
    if (this.characterPicker && this.characterPicker.screen !== a.screen) this.characterPicker = null;
    if (this.info && this.info.screen !== a.screen) this.info = null;
    if (!a.screen) { if (!a.highlight?.isPlaying()) this.drawControls(); }
    else {
      if (a.screen === 'controlEditor') {
        g.fillStyle = 'rgba(18,34,60,.18)'; g.fillRect(-this.originX / this.scale, -this.originY / this.scale, this.v.W / this.scale, this.v.H / this.scale);
        this.rect(0, 0, this.W, 96, 'rgba(18,34,60,.92)', 12);
      } else if (a.screen !== 'courtGuide') this.backdrop(['dialog','inspect'].includes(a.screen) ? 'dialog' : a.screen === 'menu' ? 'menu' : 'page');
      const screen = this[a.screen];
      if (typeof screen === 'function') screen.call(this);
      if (this.picker) this.kitPicker();
      if (this.characterPicker) this.characterPickerPanel();
      if (this.info) this.skillInfoPanel();
      if(this.battleDetail){if(a.screen==='account')this.battleDetailPanel();else this.battleDetail=null;}
      const prep=a.roomState;
      if(prep?.kind==='matchmaking'&&prep.phase==='lobby'&&(a.screen==='matching'&&(this.picker||this.characterPicker||this.info))){
        this.rect(0,this.H-14,this.W,14,'#213c56');
        this.text(`赛前准备剩余 ${prep.confirmRemaining} 秒`,this.W/2,this.H-7,10,prep.confirmRemaining<=10?C.orange:C.gold,700,'center');
      }
      this.drawTapFx?.();
      if (a.guideCue) this.drawGuideFocus();
    }
    if(this.activeDialog)this.drawDialog();
    if(this.rewardCelebration)this.drawCelebration();
    this.drawFeedback(now);
    g.restore();
  }
  // ---------- 技能选择面板（同屏 / 联机准备 / 快速对战共用） ----------
  openKitPicker(opt) {
    const Y = this.YY, char = Y.char(opt.char);
    const kit = Y.skillSet(char.id, opt.kit).act.slice();
    const slot = opt.slot ?? Math.max(0,kit.indexOf(opt.focus));
    const gear = opt.gear && Y.cleanGear(opt.gear);
    this.picker = {
      ...opt, char:char.id, screen:this.app.screen, mode:Y.cleanCourtMode(opt.mode ?? this.app.settings.courtMode),
      sel:kit.slice(), initialKit:kit, slot, focus:opt.focus || kit[slot], editing:false,
      gear, initialGear:gear && {...gear}, gearPick:{}, tab:opt.tab || 'skill',
    };
    this.scroll['kit-effect'] = this.scroll['kit-gear-effect'] = 0;
    this.prepStats = false; this.prepGearList = null;
    this.app.requestDraw();
  }
  closeKitPicker() { this.picker = null; this.app.requestDraw(); }
  kitCanEdit() {
    const p = this.picker;
    return !!p && !p.readOnly && (!p.room || this.roomSelectionAvailable(p.char));
  }
  beginLoadoutChange() {
    const p=this.picker;
    if (!this.kitCanEdit()) return false;
    if (p.room && !p.unreadyRequested && this.app.roomState.players[this.app.net.player].ready) {
      p.unreadyRequested=true;
      this.app.roomReady();
    }
    return true;
  }
  saveKitPicker() {
    const p = this.picker;
    if (!this.kitCanEdit()) return;
    const skillsOn = p.room ? this.app.roomState.rules.skills : p.skills !== false;
    const changedKit = skillsOn && (p.sel.some((id,i) => id !== p.initialKit[i]) || (p.skillTouched && p.randomKit));
    const gearChanges = p.gearReadOnly || (p.room && !this.app.roomGearOn()) ? [] :
      Object.entries(p.gear || {}).filter(([k,v]) => p.initialGear[k] !== v);
    const kit = changedKit ? p.sel.slice() : null;
    if (p.room) this.app.roomSaveLoadout(p.char, kit, gearChanges);
    else {
      for (const [k,v] of gearChanges) this.YY.Profile.setGear(p.char,k,v);
      if (kit) p.onDone?.(kit);
    }
    this.closeKitPicker();
  }
  // ---------- 技能详情页（技能面板、角色页共用）：完整说明、应对方法；果哥另有装备档位预览 ----------
  /** 在 (cx, footY) 画一个站立的全身角色，h 为约 2 米对应的像素高度 */
  figure(look, cx, footY, h, mood = 'focus') {
    const g = this.g, k = h / 2.1, fake = { idx: 0, dir: 1, vx: 0, vy: 0, onGround: true, swing: null, runPhase: 0, land: 0, x: 0, y: 0, buff: {} };
    g.save(); g.translate(cx - k * .08, footY); g.scale(k, -k);
    this.YY.drawCharacter(g, fake, look, { time: this.now, mood, gazeX: 1 });
    g.restore();
  }
  /** 果哥某一档金币对应的外观（与比赛中完全一致） */
  marketLook(coins) {
    const YY = this.YY, base = YY.lookOf('guoge'), R = this.app.R;
    return R && R.lookOf ? R.lookOf({ looks: [base], players: [{ market: { coins }, gear: null }] }, 0) : base;
  }
  marketTiers() {
    const YY = this.YY, T = YY.MARKET_TIERS;
    return [{ ...YY.MARKET_DEBT, coins: -100, range: '≤ 0' }, ...T.map((t, i) => ({ ...t, coins: Math.min(t.max, t.min + 50), range: i === T.length - 1 ? t.min + '+' : t.min + '–' + t.max }))];
  }
  previewKitSkill(id) {
    const p = this.picker;
    p.focus = id;
    this.scroll['kit-effect'] = 0;
    const slot = p.sel.indexOf(id);
    if (id && slot >= 0) p.slot = slot;
  }
  selectKitSkill(id) {
    this.previewKitSkill(id);
    const p = this.picker, empty = p.sel.indexOf(null);
    if (empty < 0 || p.sel.includes(id) || !this.YY.char(p.char).acts.includes(id)) return;
    if ((p.room && !this.app.roomState?.rules.skills) || !this.beginLoadoutChange()) return;
    p.sel[empty] = id;
    p.slot = empty;
    p.editing = true;
    p.skillTouched = true;
  }
  pickKitSlot(slot) {
    const p = this.picker, id = p.sel[slot];
    p.slot = slot;
    this.previewKitSkill(id);
    if (!id || (p.room && !this.app.roomState?.rules.skills) || !this.beginLoadoutChange()) return;
    p.sel[slot] = null;
    p.editing = true;
    p.skillTouched = true;
  }
  portraitHint() {
    const g = this.g, x = -this.originX / this.scale, y = -this.originY / this.scale;
    g.fillStyle = this.grad(0, y, 0, y + this.v.H / this.scale, [[0, '#1b2e24'], [1, '#0e1915']]); g.fillRect(x, y, this.v.W / this.scale, this.v.H / this.scale);
    const cx = this.W / 2, cy = this.H / 2 - 60, t = this.now % 2.4, k = Math.min(1, Math.max(0, (t - .4) / .8)), ang = -Math.PI / 2 * (k * k * (3 - 2 * k));
    g.save(); g.translate(cx, cy); g.rotate(ang);
    this.rect(-30, -50, 60, 100, 'rgba(255,255,255,.06)', 12, C.gold, 3); this.rect(-10, -43, 20, 4, C.gold, 2);
    g.restore();
    this.text('请横屏游玩', cx, cy + 90, 26, C.gold, 800, 'center');
  }

  // ---------- 页面 ----------
  /** 分段选择：options 为 [[值, 文字], ...]；当前值金色高亮 */
  seg(id, x, y, w, h, options, current, onPick, opt = {}) {
    const n = options.length, gap = 3, bw = (w - 8 - gap * (n - 1)) / n, size = opt.size || 13;
    this.rect(x,y,w,h,this.grad(x,y,x+w,y+h,[[0,'#192d41'],[1,'#102133']]),5,C.hair);
    const prevAlpha = this.g.globalAlpha;
    options.forEach(([value, label], i) => {
      const sel = value === current, bx = x + 4 + i * (bw + gap), bid = id + '-' + value, dis = !!opt.disabled;
      this.g.globalAlpha = dis ? prevAlpha * .45 : prevAlpha;
      if (sel) this.rect(bx, y + 3, bw, h - 6, this.grad(0, y, 0, y + h, [[0, this.alpha(opt.color || C.gold, .3)], [1, this.alpha(opt.color || C.gold, .12)]]), 3, opt.color || C.gold);
      else if (!dis && this.isPressed(bid)) this.rect(bx, y + 3, bw, h - 6, 'rgba(255,255,255,.08)', 3);
      this.text(label, bx + bw / 2, y + h / 2 + .5, size, sel ? (opt.color || C.gold) : C.sub, sel ? 800 : 600, 'center', bw - 6);
      this.g.globalAlpha = prevAlpha;
      this.buttons.push({ id: bid, cue: 'select', x: bx, y, w: bw, h, onClick: () => onPick(value), disabled: dis });
    });
  }
  /** 带勾选状态的小开关按钮 */
  switchBtn(id, label, x, y, w, h, on, onClick, opt = {}) {
    this.button(id, label, x, y, w, h, onClick, { cue: on ? 'off' : 'on', selected: on, icon: on ? 'check' : null, size: opt.size || 13, disabled: opt.disabled, color: on ? C.gold : C.sub });
  }
  ai() {
    const a=this.app,Y=this.YY,W=this.W,H=this.H,q=a.quick,me=a.myChar(),skills=a.settings.skills;
    this.header('快速对决','',()=>a.back('battle'));
    const top=58,rowY=H-103,ch=rowY-top-9,gap=24,cw=(W-PAD*2-gap)/2;
    for(const seat of [0,1]){
      const opponent=seat===1,id=opponent?q.opp:me,random=id==='random',kit=opponent?q.kit:Y.Profile.kit(id);
      const onSkill=(slot,tab)=>this.openKitPicker({char:id,slot,tab,skills,kit:kit||Y.Profile.kit(id),randomKit:opponent&&!kit,
        gear:opponent?Y.recommendedGear(id):Y.Profile.gear(id),gearReadOnly:opponent,
        onDone:next=>{if(opponent){q.kit=next;a.saveQuick();}else Y.Profile.setKit(id,next);}});
      this.lineupCard(PAD+seat*(cw+gap),top,cw,ch,{
        char:id,label:opponent?'电脑对手':'你的出战',color:opponent?C.cyan:C.gold,skills,kit,
        avatarId:opponent?'opp-choose':'me-choose',onAvatar:()=>this.chooseBattleCharacter(opponent?'opponent':'me'),
        passiveId:opponent?'opp-passive':'me-passive',skillId:opponent?'opp-kit':'loadout',onSkill,
        onReset:opponent&&kit?()=>{q.kit=null;a.saveQuick();}:null,gearId:opponent?'ai-opp-gear':'ai-gear',
        onLoadout:()=>onSkill(0,skills?'skill':'racket'),
      });
    }
    this.text('VS',W/2,top+ch/2,11,C.gold,900,'center');
    const sw=144,lw=W-PAD*2-sw-10;
    const levels = Object.keys(a.ai2dTiers).map(id => [id, a.aiLevelName(id, a.settings.courtMode)]);
    this.seg('level',PAD,rowY,lw,38,levels,q.level,v=>{q.level=v;a.saveQuick();},{size:13,color:({easy:C.green,normal:C.gold,hard:C.red,nightmare:C.purple})[q.level]});
    this.button('skills','角色技能',W-PAD-sw,rowY,sw,38,()=>{a.settings.skills=!skills;a.saveSettings();},{cue:skills?'off':'on',align:'left',size:12});
    this.toggle(W-PAD-53,rowY+19,skills);
    const by=H-54,fw=Math.round((W-PAD*2-12)*.44),startX=PAD+fw+12;
    this.formatButton(PAD,by,fw,'ai');
    this.button('ai-start','开始对战',startX,by,W-PAD-startX,40,()=>a.startQuick(),{primary:true,icon:'play',size:17});
  }
  venues(y) {
    const a = this.app, ids = ['random', ...this.YY.VENUE_IDS], names = ['随机', ...this.YY.VENUE_IDS.map(id => this.YY.VENUES[id].name)];
    const x = PAD + 48, w = this.W - x - PAD, bw = (w - 8 - (ids.length - 1) * 4) / ids.length;
    this.icon('map', PAD + 9, y + 20, 16, C.dim); this.text('场馆', PAD + 22, y + 20, 13, C.dim, 600);
    this.rect(x, y, w, 40, 'rgba(0,0,0,.28)', 14, 'rgba(255,255,255,.08)');
    ids.forEach((id, i) => {
      const sel = a.settings.venue === id, bx = x + 4 + i * (bw + 4);
      if (sel) this.rect(bx, y + 4, bw, 32, this.grad(0, y, 0, y + 36, [[0, 'rgba(135,195,235,.28)'], [1, 'rgba(135,195,235,.12)']]), 11, C.gold);
      else if (this.isPressed('venue-' + id)) this.rect(bx, y + 4, bw, 32, 'rgba(255,255,255,.08)', 11);
      this.text(names[i], bx + bw / 2, y + 20.5, 14, sel ? C.gold : C.sub, sel ? 800 : 600, 'center', bw - 10);
      this.buttons.push({ id: 'venue-' + id, x: bx, y, w: bw, h: 40, onClick: () => a.setVenueSetting(id), disabled: false });
    });
  }
  /** 训练场：开训前的设置页 */
  practice() { this.trainPanel(false); }
  /** 训练中暂停打开的设置面板 */
  trainer() { this.trainPanel(true); }
  trainPanel(live) {
    const a=this.app,Y=this.YY,W=this.W,H=this.H,d=a.trainDraft||a.trainCfg,id=d.char,top=68,barY=H-54,bh=barY-top-12,lw=Math.round((W-PAD*2)*.42),rx=PAD+lw+16,rw=W-PAD-rx;
    const spatial = (live ? a.match?.courtMode : a.trainCourt) === '3d';
    this.header(live ? '训练设置' : '训练场','',()=>live?a.closeTrainer():a.back('battle'));
    this.card(PAD,top,lw,bh,{radius:16,stroke:this.alpha(C.cyan,.25)});
    this.text('选择角色',PAD+14,top+20,13,C.text,800);
    this.text(Y.charName(id),PAD+lw-14,top+20,13,C.gold,800,'right',lw-100);
    const cols=4,gap=6,cw=(lw-28-gap*3)/cols,gridTop=top+40,gridH=bh-91,rh=gridH/Math.max(2,Math.floor(gridH/64));
    this.scrollArea('train-roster',PAD+14,gridTop,lw-28,gridH,Math.ceil(Y.CHARS.length/cols)*rh,yy=>Y.CHARS.forEach((c,i)=>{
      const x=PAD+14+i%cols*(cw+gap),y=yy+Math.floor(i/cols)*rh,on=c.id===id;
      if(y+rh<gridTop||y>gridTop+gridH)return;
      this.button('train-char-'+c.id,'',x,y,cw,rh-6,()=>a.setTrain('char',c.id),{selected:on,radius:9});
      this.roundPortrait(c.id,x+cw/2,y+(rh-6)*.37,18,on?C.gold:Y.lookOf(c.id).shirt);
      this.text(Y.charName(c.id),x+cw/2,y+rh-19,11,on?C.gold:C.sub,700,'center',cw-6);
    }));
    const trial = live && a.skillTrial, kit = trial ? a.trainKit(id) : Y.Profile.kit(id);
    this.button('train-kit',Y.kitNames(kit),PAD+14,top+bh-42,lw-28,30,()=>this.openKitPicker({
      char:id,kit,title:'训练技能',mode:spatial?'3d':'2d',onDone:k=>{if(trial)a.trialKitDraft={char:id,kit:k.slice()};else Y.Profile.setKit(id,k);}
    }),{icon:'spark',size:11,align:'left'});
    this.card(rx,top,rw,bh,{radius:16,stroke:this.alpha(C.cyan,.25)});
    this.text('发球机',rx+16,top+20,13,C.cyan,800);
    const options=Y.TRAIN_OPTIONS,rows=[['type','球路'],['depth',spatial?'前后':'落点'],['height','高度'],['speed','速度'],['gap','节奏']];
    if (spatial) rows.splice(2, 0, ['lane', '左右']);
    const step=(bh-42)/rows.length;
    rows.forEach(([key,label],i)=>{
      const y=top+38+i*step;
      this.text(label,rx+14,y+step/2,11.5,C.sub,600);
      this.seg('train-'+key,rx+48,y+3,rw-62,step-6,options[key],d[key],v=>a.setTrain(key,v),{size:key==='type'?10.5:12});
    });
    const goW=156,tw=(W-PAD*2-goW-20-18)/4;
    [['freeEnergy','无限能量'],['freeStamina','无限体力'],['hint',spatial?'预判轨迹':'落点提示'],['skills','角色技能']].forEach(([key,label],i)=>{
      const x=PAD+i*(tw+6),on=!!d[key];
      this.button('train-'+key,label,x,barY,tw,40,()=>a.setTrain(key,!d[key]),{cue:on?'off':'on',size:11.5,selected:on,icon:on?'check':null,disabled:key==='freeEnergy'&&!d.skills});
    });
    this.button(live?'train-apply':'train-start',live?'应用并继续':'开始训练',W-PAD-goW,barY,goW,40,()=>live?a.applyTrainer():a.startTrainingFromSetup(),{primary:true,icon:'play',size:16});
  }
  /** 专项课程：固定目标的分项练习与三拍战术教学 */
  drills() {
    this.header('专项课程', '', () => this.app.back('battle'));
    const W = this.W, H = this.H, entries = Object.entries(this.YY.DRILLS), venueY = H - 54, top = Math.max(64, this.capB + 6);
    const cols = entries.length > 4 ? 3 : 2, rows = Math.ceil(entries.length / cols);
    const w = (W - 2 * PAD - 12 * (cols - 1)) / cols, h = (venueY - 12 - top - 12 * (rows - 1)) / rows;
    entries.forEach(([id, def], i) => {
      const [icon, color] = DRILL_LOOK[id] || ['target', C.gold], bid = 'drill-' + id, pressed = this.isPressed(bid);
      const x = PAD + (i % cols) * (w + 12), y0 = top + Math.floor(i / cols) * (h + 12), y = y0 + (pressed ? 2 : 0);
      this.card(x, y, w, h, { glow: this.alpha(color, .14), flat: pressed });
      this.icon(icon, x + 25, y + 30, 20, color);
      this.text(def.name, x + 48, y + 30, 17, C.text, 800, 'left', w - 80);
      this.wrap(def.tip, x + 16, y + 62, w - 32, 13, C.sub, 19, Math.max(1, Math.floor((h - 56) / 19)));
      this.circle(x + w - 22, y + 30, 12, C.gold);
      this.icon('play', x + w - 21, y + 30, 10, C.ink);
      this.buttons.push({ id: bid, x, y: y0, w, h, onClick: () => this.app.startPractice(id), disabled: false });
    });
    this.venues(venueY);
  }
  tacticsComplete() {
    const a = this.app, W = this.W, H = this.H;
    this.header('三拍战术 · 已掌握', '', () => a.quit());
    const w = (W - PAD * 2 - 24) / 3, top = 68, h = H - 152;
    this.YY.TACTIC_LESSON.forEach((step, i) => {
      const x = PAD + i * (w + 12);
      this.card(x, top, w, h, { glow: 'rgba(135,195,235,.12)' });
      this.chip('0' + (i + 1) + '  已完成', x + 16, top + 24, C.green);
      this.text(step.title, x + 16, top + 64, 20, C.gold, 800, 'left', w - 32);
      this.wrap(step.why, x + 16, top + 100, w - 32, 14, C.sub, 22, Math.floor((h - 100) / 22) + 1);
    });
    const bw = (W - PAD * 2 - 24) / 3;
    this.button('tactics-back', '返回课程', PAD, H - 62, bw, 46, () => a.quit(), { icon: 'back' });
    this.button('tactics-retry', '再练一遍', PAD + bw + 12, H - 62, bw, 46, () => a.restart(), { icon: 'retry' });
    this.button('tactics-match', '实战试一试', PAD + 2 * (bw + 12), H - 62, bw, 46, () => a.startAI('easy'), { primary: true, icon: 'play' });
  }
  duo() {
    const a = this.app, YY = this.YY, W = this.W, H = this.H, { pick } = a.duoChars();
    this.header('同屏对战', '', () => a.show('friend'));
    const top=58,gap=24,w=(W-2*PAD-gap)/2,h=H-top-72;
    pick.forEach((id,i)=>{
      const open=(slot,tab)=>this.openKitPicker({char:id,slot,tab,skills:a.settings.skills,kit:YY.Profile.kit(id),
        gear:YY.Profile.gear(id),onDone:k=>YY.Profile.setKit(id,k)});
      this.lineupCard(PAD+i*(w+gap),top,w,h,{char:id,label:i?'2号 · 右侧':'1号 · 左侧',color:i?C.cyan:C.gold,
        avatarId:'duo-choose-'+i,onAvatar:()=>this.openCharacterPicker({title:(i?'2号':'1号')+' · 选择角色',value:id,exclude:pick[1-i],requireOwned:true,onConfirm:next=>{pick[i]=next;}}),
        passiveId:'duo-passive-'+i,skills:a.settings.skills,kit:YY.Profile.kit(id),skillId:'duo-kit-'+i,
        onSkill:open,gearId:'duo-gear-'+i,onLoadout:()=>open(0,a.settings.skills?'skill':'racket')});
    });
    this.text('VS',W/2,top+h/2,11,C.gold,900,'center');
    const by = H - 58;
    this.button('duo-skills', '角色技能', PAD, by, 168, 44, () => { a.settings.skills = !a.settings.skills; a.saveSettings(); }, { cue: a.settings.skills ? 'off' : 'on', align: 'left', icon: 'spark', size: 14, iconColor: a.settings.skills ? C.gold : C.dim });
    this.toggle(PAD + 168 - 54, by + 22 + (this.isPressed('duo-skills') ? 2 : 0), a.settings.skills);
    this.formatButton(PAD+180,by,Math.min(180,W-2*PAD-392),'duo');
    this.button('duo-start', '开始对战', W - PAD - 200, by, 200, 44, () => a.startLocal(), { primary: true, size: 17, icon: 'play' });
  }
  join() {
    const a = this.app, W = this.W; this.header('加入房间', '输入好友分享的 4 位房间码', () => a.show('friend'));
    const code = a.roomInput || '', alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const sw = 50, gap = 12, sx = W / 2 - (sw * 4 + gap * 3) / 2;
    for (let i = 0; i < 4; i++) {
      const x = sx + i * (sw + gap), active = i === code.length;
      this.rect(x, 62, sw, 58, code[i] ? 'rgba(135,195,235,.14)' : 'rgba(0,0,0,.3)', 14, code[i] || active ? C.gold : 'rgba(255,255,255,.16)', active ? 2 : 1.2);
      if (code[i]) this.text(code[i], x + sw / 2, 92, 30, C.gold, 900, 'center');
      else if (active && Math.floor(this.now * 2) % 2) this.rect(x + sw / 2 - 1, 78, 2, 28, C.gold, 1);
    }
    const kw = Math.min(64, (W - 2 * PAD - 9 * 6) / 10), kh = 42, kx = W / 2 - (kw * 10 + 54) / 2, ky = 136;
    [...alphabet].forEach((char, i) => this.button('key-' + char, char, kx + (i % 10) * (kw + 6), ky + Math.floor(i / 10) * (kh + 7), kw, kh, () => { if ((a.roomInput || '').length < 4) a.roomInput = (a.roomInput || '') + char; }, { size: 19, radius: 11 }));
    const ly = ky + 3 * (kh + 7), lx = kx + kw + 6, right = kx + kw * 10 + 54;
    this.button('erase', '删除', lx, ly, kw * 2 + 6, kh, () => { a.roomInput = code.slice(0, -1); }, { size: 15, icon: 'back' });
    this.button('enter', '加入比赛', lx + kw * 2 + 12, ly, right - (lx + kw * 2 + 12), kh, () => a.joinOnline(a.roomInput), { primary: true, disabled: code.length !== 4, size: 16 });
  }
  resultCard(h) {
    const w = Math.min(600, this.W - 2 * PAD), x = (this.W - w) / 2;
    this.card(x, 62, w, h, { glow: 'rgba(135,195,235,.14)' });
    return { x, w };
  }
  placeResultNativeAd(x, w, contentBottom) {
    const ad = this.P.resultNativeAd, a = this.app;
    if (!ad) return;
    if (!a.result.battle || a.result.breakAd || a.academyMatch || this.activeDialog || a.nativeViewport?.interrupted) {
      ad.hide();
      return;
    }
    // Prefer the existing space between the match details and the footer.
    // The configured 20:7 template uses window pixels rather than Canvas units.
    const width = 375, templateHeight = Math.ceil(width * 7 / 20);
    const start = contentBottom + 12;
    const room = this.screenRect({x: x + 16, y: start, w: w - 32, h: this.H - 92 - start});
    const minTop = Math.ceil(room.y), bottom = Math.floor(room.y + room.h);
    if (room.w < width || bottom - minTop < templateHeight) {
      ad.noSpace(a.result);
      return;
    }
    const left = Math.round(room.x + (room.w - width) / 2);
    const top = minTop + Math.floor((bottom - minTop - templateHeight) / 2);
    ad.place(a.result, {left, top, width, height: Math.min(bottom - top, Math.ceil(width * 9 / 16))});
  }
  result() {
    const a = this.app, r = a.result; if (!r) return;
    if(a.match?.tournament)return this.cupResult(r,a.match.tournament);
    const guideMatch = a.academyMatchBack === 'courtGuide';
    const W = this.W, H = this.H;
    const brief=this.capL<620;
    const elapsed=Math.floor(r.seconds/60)+'分'+r.seconds%60+'秒';
    const subtitle = a.rallyTarget ? (r.longest>=a.rallyTarget?'达标 ':'挑战 ')+(r.longest||0)+'/'+a.rallyTarget+' 拍'
      : a.warmup ? '3 分热身赛 · 不计战绩' : guideMatch ? '入门实战已完成' : a.isOnline() ? a.roomScore()
      : r.dailyReady ? '每日福利可领羽印'
      : brief ? (r.longest||0)+' 拍 · '+elapsed : '最长回合 '+(r.longest||0)+' 拍 · 用时 '+elapsed;
    const showRecommend = !this.P.web && r.won && !guideMatch && !a.academyMatch;
    const ordinary=a.mode==='ai' && !a.academyMatch && r.battle;
    const drill=ordinary&&!r.won&&a.practiceTip;
    const share=ordinary&&!drill&&(!this.P.web||!!this.P.shareText)&&r.longest>=2&&r.longest<=9999;
    const reserved=showRecommend?112:0;
    this.header(r.title, subtitle, () => a.returnFromResult(), 'back', reserved+(drill||share?108:0));
    if (drill) {
      const label={shots:'练习吊球',return:'练习接球',timing:'练击球点'}[drill];
      this.button('result-practice',label,this.capL-102,10,102,36,()=>a.startLesson(drill,drill==='shots'?1:0),{icon:'racket',size:12});
    } else if (share) {
      this.button('share-rally','挑战好友',this.capL-reserved-102,10,102,36,()=>a.shareRally(),{icon:'share',size:12});
    }
    if (showRecommend) this.recommendButton(this.capL - 105, 10, { highlight: true });
    const rows = [['击球', 'hits'], ['完美', 'perfect'], ['扣杀', 'smash'], ['致胜', 'winners'], ['失误', 'errors']];
    const { x, w } = this.sideResult(r, rows) || this.fullResult(r, rows);
    const bw = (w - 12) / 2;
    const returnLabel = guideMatch ? '返回新手教程' : a.academyMatch ? '返回课堂' : ({ai:'返回快速对决',friend:'返回联机对决',battle:'返回自由对战',challenges:'返回挑战'})[a.exitDestination()] || '返回主页';
    this.button('result-menu', returnLabel, x, H - 60, bw, 46, () => a.returnFromResult(), { icon: a.academyMatch ? 'book' : 'home', size: 16 });
    this.button('again', a.net.roomKind === 'matchmaking' ? '继续匹配' : a.isOnline() ? '换角色再战' : '再来一局', x + bw + 12, H - 60, bw, 46, () => a.restart(), { primary: true, icon:'retry', size: 16, disabled: a.isOnline() && a.net.reconnectRemaining() != null });
  }
  // Short landscape windows cannot fit a 375 × 132 template below the score.
  // Reserve physical pixels beside the stats, outside the footer hit areas.
  sideResult(r, rows) {
    const a = this.app, ad = this.P.resultNativeAd, { W, H, scale } = this;
    const width = 375, height = Math.ceil(width * 7 / 20);
    const x = PAD, w = W - PAD * 2, y = 62, h = H - 138;
    const panel = w - width / scale - 34;
    if (!ad?.available(r) || !r.battle || r.breakAd || a.academyMatch || H > 510 ||
        panel < 224 || h * scale < height + 26) return null;
    const room = this.screenRect({x:x+panel+22, y, w:width/scale, h});
    this.card(x, y, panel, h, { glow:'rgba(135,195,235,.14)' });
    const cx = x + panel/2, sy = y + 41;
    for (let i=0; i<2; i++) {
      const direction = i ? 1 : -1;
      this.text(r.names?.[i] || (i?'对手':'你'),cx+direction*panel*.255,sy-17,13,C.sub,650,'center',panel*.42);
      this.text(r.score[i],cx+direction*panel*.255,sy+16,38,i===Number(!r.won)?C.gold:C.text,900,'center');
    }
    this.text(':',cx,sy+12,26,C.dim,700,'center');
    const rowH = Math.min(30,(h-135)/5);
    rows.forEach(([title,key],i) => {
      const cy = y+81+(i+.5)*rowH;
      if (!(i%2)) this.rect(x+12,cy-rowH/2,panel-24,rowH,'rgba(0,0,0,.21)',4);
      this.text(title,cx,cy,12,C.dim,600,'center');
      for (let j=0;j<2;j++) this.text(r.stats[j][key]||0,cx+(j?1:-1)*panel*.255,cy,14,C.text,750,'center');
    });
    if (r.challenge) {
      const color=r.challenge.rewards.length?C.gold:C.purple;
      this.fitWrap(this.YY.AIChallenge.resultText(r.challenge),x+14,y+h-44,panel-112,38,color,{size:12,min:11,lead:1.2});
      this.button('result-challenges','查看挑战',x+panel-94,y+h-43,82,34,()=>a.openAIChallenges('result'),{size:12,color});
    } else {
      const note = a.isOnline() && (a.net.reconnectRemaining()!=null ? a.net.connectionText() : a.serverWait);
      this.fitWrap(note || r.note,x+14,y+h-45,panel-28,39,C.sub,{size:13,min:11,lead:1.2});
    }
    const left = Math.round(room.x), top = Math.round(room.y+(room.h-height)/2);
    if (this.activeDialog || a.nativeViewport?.interrupted) ad.hide();
    else ad.place(r,{left,top,width,height:Math.floor(room.y+room.h-top-10)},()=>a.requestDraw());
    return { x, w };
  }
  fullResult(r, rows) {
    const a = this.app, {W,H} = this;
    const { x, w } = this.resultCard(H - 62 - 76);
    if (r.won || a.mode==='local') this.icon('trophy', W / 2, 86, 26, C.gold);
    this.text(r.score[0], W / 2 - 46, 122, 52, r.won ? C.gold : C.text, 900, 'right');
    this.text(':', W / 2, 119, 40, C.dim, 800, 'center');
    this.text(r.score[1], W / 2 + 46, 122, 52, r.won ? C.text : C.gold, 900, 'left');
    this.text(r.names?.[0] || '你', W / 2 - 120, 122, 14, C.sub, 700, 'right', 120);
    this.text(r.names?.[1] || '对手', W / 2 + 120, 122, 14, C.sub, 700, 'left', 120);
    const sw = (w - 40 - 32) / 5, sy = 160;
    rows.forEach(([label, key], i) => {
      const sx = x + 20 + i * (sw + 8);
      this.rect(sx, sy, sw, 58, 'rgba(0,0,0,.26)', 4, C.hair);
      this.text(label, sx + sw / 2, sy + 18, 12, C.dim, 600, 'center');
      this.text(`${r.stats[0][key] || 0}`, sx + sw / 2 - 8, sy + 40, 18, C.text, 800, 'right');
      this.text('/', sx + sw / 2, sy + 40, 13, C.dim, 600, 'center');
      this.text(`${r.stats[1][key] || 0}`, sx + sw / 2 + 8, sy + 40, 15, C.dim, 700, 'left');
    });
    let contentBottom;
    if (r.challenge) {
      const fresh = r.challenge.rewards.length > 0, color = fresh ? C.gold : C.purple;
      this.rect(x + 16, sy + 70, w - 32, 54, this.alpha(color, .09), 12, this.alpha(color, .4));
      this.icon(fresh ? 'trophy' : 'stats', x + 34, sy + 96, 18, color);
      this.wrap(this.YY.AIChallenge.resultText(r.challenge), x + 52, sy + 88, w - 184, 13, color, 20, 2);
      this.button('result-challenges', '查看挑战', x + w - 114, sy + 80, 88, 34, () => a.openAIChallenges('result'), { size: 12, color, icon: 'next' });
      contentBottom = sy + 124;
    } else {
      const tipY = sy + 84, lineHeight = 21;
      this.icon('spark', x + 30, tipY, 14, C.gold);
      const connectionNote = a.isOnline() ? (a.net.reconnectRemaining() != null ? a.net.connectionText() : a.serverWait) : null;
      const height = this.wrap(connectionNote || r.note, x + 44, tipY, w - 64, 14, C.sub, lineHeight,
        Math.max(1, Math.floor((H - 76 - sy - 76) / lineHeight) + 1));
      contentBottom = tipY + Math.max(0, height - lineHeight) + 8;
    }
    this.placeResultNativeAd(x, w, contentBottom);
    return { x, w };
  }
  pause() {
    const a = this.app, W = this.W, H = this.H, w = Math.min(408, W - 2 * PAD), h = 350, x = (W - w) / 2, y = Math.max(10, (H - h) / 2);
    this.card(x, y, w, h, { glow: 'rgba(135,195,235,.14)', radius: 22 });
    const lesson = a.academy || a.academySpecialty;
    const classroom = lesson || a.academyMatch;
    const guideRun = a.academy?.intro || a.academy?.elective || a.academyMatchBack === 'courtGuide';
    this.chip(lesson ? '羽球课堂' : a.academyMatch ? '简单实战' : a.isTraining() ? '训练场' : a.isOnline() ? '联机对局' : a.match?.tournament ? '锦标赛' : '本机对局', x + 20, y + 24, lesson || a.isTraining() ? C.cyan : a.isOnline() ? C.green : C.gold, { size: 10.5, h: 20 });
    this.icon('pause', W / 2, y + 34, 19, C.gold);
    this.text(lesson ? '练习暂停' : '比赛暂停', W / 2, y + 66, 24, C.text, 800, 'center');
    const m = a.isOnline() ? a.view : a.match, score = m?.score || [0, 0], names = m?.names || ['你', '对手'];
    if(a.academy){
      this.text(a.academy.lesson.name,x+w/2,y+94,14,C.sub,700,'center',w-40);
    }else{
      this.text(names[0], x + w / 2 - 54, y + 94, 12, C.sub, 700, 'right', 110);
      this.text(`${score[0]} : ${score[1]}`, x + w / 2, y + 93, 19, C.gold, 900, 'center');
      this.text(names[1], x + w / 2 + 54, y + 94, 12, C.sub, 700, 'left', 110);
    }
    if(a.isOnline()&&(a.net.reconnectRemaining()!=null||a.serverWait))this.text(a.net.reconnectRemaining()!=null?a.net.connectionText():a.serverWait, W / 2, y + 111, 10.5, C.dim, 500, 'center', w - 32);
    if(m?.tournament?.merchant){
      this.text('退出会随机失去一张常驻卡',W/2,y+112,11,C.goldHi,700,'center',w-44);
    }else if(m?.tournament){
      const cup=this.YY.Tournament,plan=cup.plans[m.tournament.plan],val=cup.planProgress(plan,m),done=val>=plan.target;
      const label=plan.name+' · '+plan.goal+'  '+val+'/'+plan.target,lw=this.measure(label,11,700);
      this.cupStarIcon(W/2-lw/2-9,y+112,5.6,done,{glow:done?.45:0});
      this.text(label,W/2+4,y+112.5,11,done?C.goldHi:C.sub,700,'center',w-44);
    }
    const me=a.isOnline()?a.playerIndex:0;
    const marketSeat=m?.players?.[me]?.market?me:m?.players?.findIndex(p=>p.market)??-1;
    const formsWidth=marketSeat>=0?136:0;
    this.button('resume', lesson ? '继续练习' : '继续比赛', x + 22, y + 126, w - 44 - formsWidth, 48, () => a.togglePause(), { primary: true, size: 18, icon: 'play' });
    if(marketSeat>=0)this.button('pause-market-forms','果哥形态',x+w-22-formsWidth+8,y+126,formsWidth-8,48,
      ()=>this.openMarketForms(m.courtMode,marketSeat),{icon:'book',size:14});
    const bw = (w - 54) / 2;
    this.button('help-pause', '操作与技能', x + 22, y + 184, bw, 42, () => a.show('help'), { icon: 'help', size: 14 });
    this.button('restart', '重新开始', x + 32 + bw, y + 184, bw, 42, () => a.restart(), { disabled: a.isOnline() || !!m?.tournament, icon: 'retry', size: 14 });
    if (a.isTraining()) {
      this.button('trainer-pause', '训练设置', x + 22, y + 234, bw, 42, () => a.openTrainer(), { icon: 'target', size: 14 });
      this.button('layout-pause', '调整键位', x + 32 + bw, y + 234, bw, 42, () => this.openControlEditor('pause'), { icon: 'gear', size: 14 });
    } else this.button('layout-pause', '调整键位', x + 22, y + 234, w - 44, 42, () => this.openControlEditor('pause'), { icon: 'gear', size: 14 });
    const returnLabel = m?.tournament?.merchant?'黑市弃权 · 失去一张牌':m?.tournament ? (m.tournament.run.inFlight?'本轮弃权 · 记负':'返回锦标赛') : a.skillTrial ? '返回技能详情' : guideRun ? '返回新手教程' : classroom ? '返回课堂' : '离开对局';
    const canSkip = a.guideState.required && a.academy?.intro;
    const onQuit = () => {
      if(m?.tournament?.merchant){
        this.openDialog({title:'放弃黑市挑战？',icon:'flag',danger:true,preferCancel:true,bodyHeight:64,
          body:'夜枭将随机拿走一张常驻卡。',cancel:'继续比赛',action:'确认弃权',
          submit:()=>{if(a.match===m)a.quit();}});
        return;
      }
      if (m?.tournament?.run.inFlight) {
        const run=m.tournament.run,target=this.YY.Tournament.targetOf(run);
        this.openDialog({
          title:'确认本轮弃权？',icon:'flag',danger:true,preferCancel:true,bodyHeight:64,
          body:'退出或关闭游戏将按 0 比 '+target+' 判负，本场无奖励。'+
            (run.build?.medal?'勇者模式不能重试。':run.retryRound?'本届重试机会已用完。':'每届只有一次重试机会。'),
          cancel:'继续比赛', action:'确认弃权',
          submit:()=>{if(a.match===m && run.inFlight)a.quit();},
        });
        return;
      }
      if (a.isOnline()) {
        this.openDialog({
          title: '确认离开对局？', icon: 'home', danger: true, preferCancel: true,
          body: '现在退出联机对局将直接判负，确定要离开吗？',
          cancel: '继续比赛', action: '确认离开',
          submit: () => a.quit(),
        });
        return;
      }
      a.quit();
    };
    this.button('quit', returnLabel, x + 22, y + 286, canSkip ? bw : w - 44, 42, onQuit, { danger: !canSkip, icon: classroom || a.skillTrial ? 'book' : 'home', size: 14 });
    if (canSkip) this.button('guide-skip', '跳过教程', x + 32 + bw, y + 286, bw, 42, () => a.requestSkipOnboarding(), { size: 14 });
  }
  help() {
    const a = this.app, YY = this.YY, W = this.W, H = this.H;
    const m = a.isOnline() ? a.view : a.match, idx = a.isOnline() ? (a.playerIndex || 0) : 0;
    this.header('玩法说明', '横版对战', () => a.inGame() ? a.show('pause') : a.back());
    if (!a.inGame()) this.button('onboarding-help', '新手教程', this.capL - 130, 10, 122, 36, () => a.openOnboarding('help'), { icon: 'book', size: 13 });
    const top = 62, tw = W - 2 * PAD - 70, size = 14, lead = 22;
    const touchGuide = HELP_2D;
    const guideLines = [...(this.P.web?.keyboardGuide(false) || []), ...energyHelp(YY.C), ...touchGuide];
    const kit = (m?.players?.[idx]?.kit?.act || []).filter(id => YY.SKILLS[id]);
    const kitH = kit.length ? 28 + kit.length * 58 : 0;
    const heights = guideLines.map(line => this.lines(line, tw, size).length * lead + 22);
    const total = kitH + heights.reduce((s, h) => s + h + 8, 0) + (kit.length ? 10 : 0) + 22;
    this.scrollArea('help-text', PAD, top, W - 2 * PAD - 6, H - top - 12, total, y => {
      let yy = y;
      if (kit.length) {
        this.section(PAD, yy + 2, W - 2 * PAD - 6, '本局携带技能', { color: C.gold, line: false });
        yy += 28;
        kit.forEach(id => {
          const court = '2d', sk = YY.skillDescription ? YY.skillDescription(id, court) : YY.SKILLS[id], color = sk.color || C.gold;
          this.button('help-skill-' + id, '', PAD, yy, W - 2 * PAD - 6, 52, () => { this.openSkillInfo(id); this.info.mode = court; }, { radius: 13, flat: true });
          this.rect(PAD, yy + 9, 3, 34, color, 2);
          this.rect(PAD + 14, yy + 10, 32, 32, this.alpha(color, .16), 9, this.alpha(color, .4));
          this.icon(id, PAD + 30, yy + 26, 23, color);
          this.text(sk.name, PAD + 56, yy + 17, 13.5, C.text, 800, 'left', W - PAD * 2 - 160);
          this.text(sk.passive ? '被动' : '能量 ' + sk.cost, PAD + 56, yy + 36, 10, color, 700, 'left', 120);
          this.fitRich(sk.desc, PAD + 148, yy + 15, W - PAD * 2 - 218, 34, C.sub, { size: 11, min: 10, lead: 1.3 });
          this.icon('next', W - PAD - 20, yy + 26, 11, C.dim);
          yy += 58;
        });
        this.section(PAD, yy + 2, W - 2 * PAD - 6, '通用操作', { color: C.cyan, line: false });
        yy += 30;
      }
      guideLines.forEach((line, i) => {
        this.card(PAD, yy, W - 2 * PAD - 6, heights[i], { radius: 14, flat: true });
        this.circle(PAD + 26, yy + 23, 13, 'rgba(135,195,235,.16)', 'rgba(135,195,235,.5)');
        this.text(i + 1, PAD + 26, yy + 23.5, 13, C.gold, 900, 'center');
        this.wrap(line, PAD + 52, yy + 22, tw, size, C.text, lead);
        yy += heights[i] + 8;
      });
    });
  }
  settings() {
    const a=this.app,W=this.W,H=this.H,w=W-PAD*2,top=68,bottom=H-64,gap=18,lw=Math.round(w*.4),rx=PAD+lw+gap,rw=w-lw-gap;
    const cfg=a.account.config;
    this.header('设置',cfg.storagePrefix ? '当前服务 · '+(cfg.networkTransport==='socket'?'直连':cfg.cloud.service) : '',()=>a.back(),'back',this.P.web?0:236);
    this.recommendButton(this.capL-228,10,{w:100,h:36,label:'推荐评价'});
    this.exitButton(this.capL-120,10,120,36);
    this.card(PAD,top,lw,bottom-top,{radius:18,stroke:this.alpha(C.gold,.24)});
    this.card(rx,top,rw,bottom-top,{radius:18,stroke:this.alpha(C.cyan,.24)});
    this.rect(PAD+2,top+2,lw-4,32,this.grad(PAD,top,PAD+lw,top+32,[[0,'#35536b'],[1,'#20374c']]),12);
    this.text('声音与反馈',PAD+17,top+18,14,C.text,850);
    const rows=[['music','背景音乐','sound'],['sound','游戏音效','sound'],['haptics','击球振动','vibrate'],['highlightReplay','精彩回放','spark'],['hint',this.app.settings.courtMode==='3d'?'预判轨迹':'落点提示','eye'],['skills','角色技能','spark']],rh=Math.min(42,(bottom-top-46)/rows.length);
    rows.forEach(([key,label,icon],i)=>{
      const y=top+38+i*rh,on=a.settings[key]!==false;
      this.icon(icon,PAD+26,y+rh/2,15,on?C.gold:C.dim);
      this.text(label,PAD+48,y+rh/2,13,C.text,600,'left',lw-116);
      this.toggle(PAD+lw-66,y+rh/2,on);
      if(i<rows.length-1)this.rect(PAD+16,y+rh-1,lw-32,1,C.hair);
      this.buttons.push({id:'setting-'+key,label,cue:on?'off':'on',x:PAD+12,y,w:lw-24,h:rh,onClick:()=>{a.settings[key]=!on;a.saveSettings();}});
    });
    this.rect(rx+2,top+2,rw-4,32,this.grad(rx,top,rx+rw,top+32,[[0,'#304f67'],[1,'#20374c']]),12);
    this.text('画面与操作',rx+17,top+18,14,C.text,850);
    const bodyY=top+38,step=Math.min(60,(bottom-48-bodyY)/3),sx=rx+91,sw=rw-107;
    this.text('对局帧率',rx+16,bodyY+16,12,C.sub,700);
    this.seg('match-fps',sx,bodyY,sw,32,this.YY.matchFrameRates.map(v=>[v,v+' FPS']),a.settings.matchFps,v=>{a.settings.matchFps=v;a.saveSettings();},{size:12});
    if(this.P.wx.setPreferredFramesPerSecond)this.text('微信当前最高 60 FPS',sx+4,bodyY+41,10,C.dim,500);
    else if(this.P.web)this.text('按屏幕刷新率匹配，性能吃紧时自动降特效',sx+4,bodyY+41,10,C.dim,500,'left',sw-4);
    this.text(this.P.web?'触屏移动':'移动方式',rx+16,bodyY+step+16,12,C.sub,700);
    this.seg('movectl',sx,bodyY+step,sw,32,[['pad','左右方向键'],['stick','浮动摇杆']],a.settings.moveCtrl==='stick'?'stick':'pad',v=>a.setMoveCtrl(v),{size:12});
    this.text(this.P.web?'触屏击球':'2D 击球',rx+16,bodyY+2*step+16,12,C.sub,700);
    this.seg('shot-control',sx,bodyY+2*step,sw,32,[['tap','点按挥拍'],['swipe','划动控落点']],a.settings.shotControl||'tap',v=>{a.input.releaseAll();a.settings.shotControl=v;a.saveSettings();this.layoutControls();},{size:12});
    this.button('layout-settings',this.P.web?'调整触控键位':'自定义键位',rx+16,bottom-46,rw-32,34,()=>this.openControlEditor('settings'),{icon:'gear',size:13});
    const bw=(w-24)/3,by=H-50;
    this.button('help','玩法说明',PAD,by,bw,38,()=>a.show('help'),{icon:'help',size:12.5});
    this.button('data','个人资料',PAD+bw+12,by,bw,38,()=>a.show('account'),{icon:'users',size:12.5});
    const privacyText = this.P.web
      ? '游戏角色、设置与战绩保存在当前浏览器本地存储中。开启联机服务或关联云存档后，昵称、头像与对局成绩会用于匹配和全服排行榜展示。游戏不收集手机号或位置信息。'
      : '微信登录用于保存游戏进度。昵称、头像和玩家 ID 会向对局对手展示。微信头像与昵称经你授权后获取，游戏昵称可自行修改。游戏不索取手机号或位置。';
    this.button('privacy-info','数据与隐私',PAD+2*(bw+12),by,bw,38,()=>a.message('数据与隐私',privacyText,'settings'),{icon:'shield',size:12.5});
  }
  message() {
    const a = this.app, m = a.messageData, W = this.W, H = this.H;
    this.header(m.title, '', () => a.show(m.back));
    const top = 62, h = H - top - 76, tw = W - 2 * PAD - 48, size = 16, lead = 26;
    this.card(PAD, top, W - 2 * PAD, h);
    this.scrollArea('message', PAD + 24, top + 16, tw + 4, h - 32, this.lines(m.text, tw, size).length * lead + 6, y => this.wrap(m.text, PAD + 24, y + 13, tw, size, C.text, lead));
    this.button('message-ok', '知道了', W / 2 - 120, H - 60, 240, 46, () => a.show(m.back), { primary: true, size: 16 });
  }
}
UI.C = C; UI.PAD = PAD; UI.SP = SP; UI.FS = FS;
require('./ui-hub')(UI, C, PAD);
require('./ui-account')(UI, C, PAD);
require('./ui-lineup')(UI, C);
require('./ui-lobby')(UI, C, PAD);
require('./ui-bookings')(UI, C, PAD);
require('./ui-matchmaking')(UI, C, PAD);
require('./ui-challenges')(UI, C, PAD);
require('./ui-selection')(UI, C, PAD);
require('./ui-theme').install(UI, PAD);
require('./ui-control-art')(UI, C);
require('./ui-gallery')(UI, C, PAD);
require('./ui-journey')(UI, C, PAD);
require('./ui-home')(UI, C, PAD);
require('./ui-tournament')(UI, C, PAD);
require('./ui-leaderboard')(UI,C,PAD);
require('./ui-dialog')(UI, C);
require('./ui-announcement')(UI, C, PAD);
require('./ui-retention')(UI, C, PAD);
require('./ui-forge')(UI,C,PAD);
require('./ui-cup-skins')(UI, C, PAD);
require('./ui-celebration')(UI, C);
require('./ui-onboarding')(UI, C, PAD);
require('./ui-academy')(UI, C, PAD);
module.exports = UI;
