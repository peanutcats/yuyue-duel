'use strict';
// 教练手册 · Court Playbook —— 新手教程的视觉契约。
// 通用表面材质（墨面板、内嵌条、步骤条、离屏层缓存）在 ui-surface.js；本文件只放教程专属的
// 「迷你战术板」绘制件，并保留旧方法名，让既有调用点与测试不受影响。
// 象牙纸只留给「毛毛的便签」（引导气泡与课堂教练牌），让它成为全屏唯一的暖色焦点。

const surface = require('./ui-surface');
const T = surface.T;

module.exports = function install(UI) {
  surface(UI);
  const P = UI.prototype;
  const TAU = Math.PI * 2;

  // 教程沿用通用表面件的旧名
  P.guideLayer = P.surfaceLayer;
  P.guidePanel = P.inkPanel;
  P.guideInset = P.inkInset;
  P.guideTicks = P.inkTicks;
  P.guideStepper = P.inkStepper;

  // ---------- 迷你战术板（侧视，与 2D 实战场同构） ----------
  /** 侧视球场的坐标换算：u∈[-1,1] 为左右半场，v∈[0,1] 为离地高度（0 = 地面线） */
  P.guideCourtPoint = function (plate, u, v) {
    return { x: plate.x + plate.w * (.5 + u * .5), y: plate.y + plate.h * (1 - v) };
  };

  P.guideSoles = function (x, y, k = 1, color = T.text) {
    const g = this.g;
    g.save(); g.translate(x, y); g.scale(k, k * .56);
    for (const side of [-1, 1]) {
      g.save(); g.translate(side * 6, side * 1.8); g.rotate(side * .17);
      g.beginPath(); g.ellipse(0, -2, 3.3, 5, 0, 0, TAU); g.ellipse(0, 5.6, 2.8, 1.9, 0, 0, TAU);
      g.fillStyle = color; g.fill(); g.restore();
    }
    g.restore();
  };

  /** 迷你球场底板：绿色地面带 + 场地线 + 金色球网柱。u=0 处为球网 */
  P.guideCourt = function (plate) {
    const g = this.g, at = (u, v) => this.guideCourtPoint(plate, u, v);
    const l = at(-1, 0), r = at(1, 0), band = plate.h * .17;
    // 地面：近端宽、远端窄的透视带，用球馆绿让「这是球场」一眼成立
    g.beginPath();
    g.moveTo(l.x, l.y); g.lineTo(r.x, r.y); g.lineTo(r.x - plate.w * .04, l.y + band); g.lineTo(l.x + plate.w * .04, l.y + band);
    g.closePath();
    g.fillStyle = this.grad(plate.x, l.y, plate.x, l.y + band, [[0, 'rgba(46,150,116,.46)'], [1, 'rgba(46,150,116,.10)']]);
    g.fill();
    g.lineCap = 'round'; g.lineWidth = 1.3; g.strokeStyle = 'rgba(200,246,228,.72)';
    g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(r.x, r.y); g.stroke();
    g.strokeStyle = 'rgba(200,246,228,.3)'; g.lineWidth = 1;
    g.beginPath();
    for (const u of [-.74, -.4, .4, .74]) {
      const p = at(u, 0);
      g.moveTo(p.x, p.y); g.lineTo(p.x + (u < 0 ? 1 : -1) * plate.w * .012, p.y + band * .82);
    }
    g.stroke();
    const foot = at(0, 0), top = at(0, .48);
    g.strokeStyle = this.alpha(T.gold, .3); g.lineWidth = 1;
    g.beginPath(); g.moveTo(foot.x, foot.y); g.lineTo(foot.x + plate.w * .016, foot.y + band * .86); g.stroke();
    g.strokeStyle = T.gold; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(foot.x, foot.y); g.lineTo(top.x, top.y); g.stroke();
    g.strokeStyle = T.goldHi; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(top.x - 5.5, top.y); g.lineTo(top.x + 5.5, top.y); g.stroke();
  };

  /** 章节专属战术标记：把「这一课要练什么」画在球场上，而不是只写一行字 */
  P.guideCourtMarks = function (plate, kind) {
    const g = this.g, at = (u, v) => this.guideCourtPoint(plate, u, v);
    const pulse = .5 + .5 * Math.sin(this.now * 3.4);
    const head = (x, y, a, color, s = 5) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * .7, -s * .75); g.lineTo(-s * .7, s * .75); g.closePath();
      g.fillStyle = color; g.fill(); g.restore();
    };
    const arc = (from, to, bend, color, width = 2) => {
      const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2 - bend;
      g.beginPath(); g.moveTo(from.x, from.y); g.quadraticCurveTo(mx, my, to.x, to.y);
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.stroke();
      head(to.x, to.y, Math.atan2(to.y - my, to.x - mx), color);
    };
    const shuttle = (p, color) => this.circle(p.x, p.y, 3.4, color, '#0d1a2b', 1);
    const dashed = (pts, color) => {
      g.setLineDash([3, 4]); g.strokeStyle = color; g.lineWidth = 1.3; g.lineCap = 'round';
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.setLineDash([]);
    };
    /** 地面站位环：压扁的椭圆，暗示透视 */
    const floorRing = (p, color, r = 9) => {
      g.beginPath(); g.ellipse(p.x, p.y, r + pulse * 1.4, (r + pulse * 1.4) * .34, 0, 0, TAU);
      g.fillStyle = this.alpha(color, .16); g.fill(); g.strokeStyle = color; g.lineWidth = 1.6; g.stroke();
    };
    switch (kind) {
      case 'move': { // 步法：青色脚印 → 金色站位环，松手即停
        const from = at(-.84, .06), to = at(-.12, .06);
        this.guideSoles(from.x, from.y, 1.25, this.alpha(T.cyan, .95));
        dashed([{ x: from.x + 15, y: from.y + 1 }, { x: to.x - 18, y: to.y + 1 }], this.alpha(T.cyan, .9));
        head(to.x - 15, to.y + 1, 0, T.cyan, 6);
        floorRing(to, T.gold, 12);
        this.guideSoles(to.x, to.y, 1.25, T.goldHi);
        break;
      }
      case 'rally': { // 球路：同一击球点打出三条不同弧线
        const from = at(-.52, .56);
        arc(from, at(.78, .03), plate.h * .34, T.cyan);
        arc(from, at(.16, .03), plate.h * .13, T.green);
        arc(from, at(.42, .03), plate.h * .04, T.red);
        shuttle(from, T.goldHi);
        break;
      }
      case 'energy': { // 能量：回球过网 → 充能环
        arc(at(-.5, .34), at(.56, .06), plate.h * .32, this.alpha(T.cyan, .95));
        const ring = at(-.28, .72), r = Math.min(14, plate.h * .12);
        this.circle(ring.x, ring.y, r, '#0d1a2b', 'rgba(154,205,240,.26)', 2.4);
        g.beginPath(); g.arc(ring.x, ring.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * (.3 + .6 * ((this.now * .42) % 1)));
        g.strokeStyle = T.gold; g.lineWidth = 2.6; g.lineCap = 'round'; g.stroke();
        this.icon('spark', ring.x, ring.y, r * 1.15, T.goldHi);
        break;
      }
      case 'loadout': { // 配招：1 被动 + 3 主动，最多带 2 个
        const size = Math.min(27, plate.h * .2), gap = size * .4, n = 4;
        const total = n * size + (n - 1) * gap, cx = at(0, 0).x, cy = at(0, .64).y;
        [[T.cyan, 1], [T.gold, 1], [T.gold, 1], ['rgba(161,186,208,.45)', 0]].forEach(([color, on], i) => {
          const bx = cx - total / 2 + i * (size + gap), by = cy - size / 2;
          this.rect(bx, by, size, size, on ? this.alpha(color, .2) : 'rgba(8,17,30,.6)', size * .28, color, on ? 1.6 : 1.1);
          this.icon(i ? 'bolt' : 'shield', bx + size / 2, by + size / 2, size * .52, color);
        });
        this.text('最多带 2 个', cx, at(0, .9).y, 11, T.gold, 750, 'center');
        break;
      }
      case 'pole': { // 拖瞄：拍头角度扫到拦截位
        const base = at(-.56, .26), target = at(-.1, .84);
        const t = .5 - .5 * Math.cos(this.now * 1.8);
        const hx = base.x + (target.x - base.x) * (.42 + .58 * t), hy = base.y - (base.y - target.y) * (.3 + .7 * t);
        g.strokeStyle = T.sub; g.lineWidth = 2.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(base.x, base.y); g.lineTo(hx, hy); g.stroke();
        this.circle(base.x, base.y, 4, this.alpha(T.gold, .3), T.gold, 1.3);
        this.circle(hx, hy, 4.6, '#1b2f47', T.cyan, 1.6);
        const rr = 8;
        g.strokeStyle = T.gold; g.lineWidth = 1.8; g.lineCap = 'round';
        g.beginPath();
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          const ax = target.x + dx * rr, ay = target.y + dy * rr;
          g.moveTo(ax - dx * 4, ay); g.lineTo(ax, ay); g.lineTo(ax, ay - dy * 4);
        }
        g.stroke();
        break;
      }
      case 'match': { // 入门实战：金色弧线越过球网
        const to = at(.52, .04);
        arc(at(-.5, .36), to, plate.h * .34, T.gold, 2.2);
        shuttle(to, T.goldHi);
        this.icon('star', at(.72, .62).x, at(.72, .62).y, 15, T.goldHi);
        break;
      }
      default: { // 空闲：只留一条轻弧线
        const to = at(.44, .06);
        dashed([at(-.44, .32), { x: at(0, .5).x, y: at(0, .86).y }, to], this.alpha(T.cyan, .5));
        shuttle(to, this.alpha(T.cyan, .85));
      }
    }
  };
};
module.exports.T = T;
