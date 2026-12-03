/* Playable moments inside a dialogue, at the same checkpoint as the line. */
(function (G) {
  'use strict';
  const Y = G.YY, W = 960, H = 480;
  const laneX = lane => 245 + 235 * lane;
  const lanes = ['网前', '中场', '底线'];
  const clockTargets = [.66, .48, .72];

  class StoryBeat {
    constructor(step, saved) {
      this.step = step;
      this.game = step.game;
      this.started = true;
      this.goal = (step.marks || step.intervals || step.lanes).length;
      this.n = saved?.game === this.game ? Math.max(0, Math.min(this.goal, Math.floor(Number(saved.n) || 0))) : 0;
      this.errors = saved?.game === this.game ? Math.max(0, Math.min(999, Math.floor(Number(saved.errors) || 0))) : 0;
      this.done = this.n === this.goal;
      this.t = 0;
      this.note = step.prompt;
      this.keys = new Set();
      this.drag = false;
      this.feedback = null;
      if(step.opponent)Y.CharacterSprites?.load(step.opponent,['avatar']);
    }

    snapshot() { return { version: 1, game: this.game, n: this.n, errors: this.errors }; }

    get clock() {
      const target = clockTargets[this.n % clockTargets.length], speed = this.step.intervals[this.n] || 1.6;
      return { target, window: Math.min(.24, .091 + this.errors * .018), cursor: this.t % speed / speed };
    }

    update(dt) {
      this.t += dt;
      if (this.feedback && this.t - this.feedback.at >= .8) {
        if (this.feedback.ok && this.game === 'placement') this.accept('落在空当。');
        this.feedback = null;
      }
    }

    accept(note) {
      this.n++;
      this.done = this.n === this.goal;
      this.note = this.done ? '这一段完成了。' : note;
      Y.Audio.storyAction?.(this.game === 'trace' ? 'paper' : 'clamp');
    }

    action(id) {
      if (this.done || this.feedback) return;
      if (this.game === 'rhythm' && id === 'beat') {
        const { target, window, cursor } = this.clock;
        if (Math.abs(cursor - target) <= window) {
          this.accept('对上了，等下一拍。');
          this.t = 0;
        } else {
          this.errors++;
          this.note = cursor < target ? '早了一点。等亮线进刻度。' : '慢了一点。还有下一圈。';
          this.feedback = { at: this.t, ok: false };
        }
      } else if (this.game === 'placement' && /^lane[0-2]$/.test(id)) {
        const lane = Number(id.at(-1)), guard = this.step.lanes[this.n];
        const ok = Math.abs(lane - guard) >= (guard === 1 ? 1 : 2);
        if (!ok) this.errors++;
        this.note = ok ? '对手赶不上了。' : '这球还在对手的覆盖范围内。试试更远的一端。';
        this.feedback = { at: this.t, lane, ok };
      } else if (this.game === 'trace' && /^mark[0-9]$/.test(id)) {
        const index = Number(id.at(-1));
        if (index === this.n) this.accept(this.step.marks[index][2] + ' · 顺着线继续。');
        else if (index > this.n && index < this.goal) this.note = '先找发亮的「' + this.step.marks[this.n][2] + '」。';
      }
    }

    pointer(type, p) {
      if (this.done || this.game !== 'trace') return;
      const hit = this.step.marks.findIndex(([x, y]) => Math.hypot(p.x - x * W, p.y - y * H) <= 40);
      if (type === 'down') {
        this.drag = hit >= 0 && hit <= this.n;
        if (hit >= 0) this.action('mark' + hit);
      } else if (type === 'move' && this.drag && hit === this.n) {
        this.action('mark' + hit);
      } else if (type === 'up') {
        if (this.drag && hit === this.n) this.action('mark' + hit);
        this.drag = false;
      }
    }

    key(code, down) {
      let action = null;
      if (this.game === 'rhythm' && ['Space', 'Enter'].includes(code)) action = 'beat';
      if (/^(Digit|Numpad)[1-4]$/.test(code)) {
        const index = Number(code.at(-1)) - 1;
        if (this.game === 'placement') action = 'lane' + index;
        if (this.game === 'trace') action = 'mark' + index;
      }
      if (!action) return false;
      if (!down) this.keys.delete(code);
      else if (!this.keys.has(code)) { this.keys.add(code); this.action(action); }
      return true;
    }

    cancel() { this.keys.clear(); this.drag = false; }
  }

  Y.StoryBeat = StoryBeat;

  Y.storyBeatControls = a => {
    if (a.done) return [{ id: 'done', text: '返回剧情 →', x: 361, y: 379, w: 238, h: 58 }];
    if (a.game === 'rhythm') return [{ id: 'beat', text: '对准刻度 · 空格', x: 352, y: 368, w: 256, h: 62 }];
    if (a.game === 'placement') return lanes.map((text, i) => ({
      id: 'lane' + i, text: (i + 1) + ' · ' + text, x: wrapX(i) - 96, y: 374, w: 192, h: 61,
      disabled: !!a.feedback,
    }));
    return [];
  };

  function round(g, x, y, radius, fill, stroke, lineWidth = 1) {
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lineWidth; g.stroke(); }
  }

  function line(g, points, color, width = 1) {
    g.beginPath();
    points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }

  function paper(g,x,y,w,h,fill,ink) {
    Y.rr(g,x,y,w,h,8);g.fillStyle=fill;g.fill();g.strokeStyle=ink;g.lineWidth=2;g.stroke();
  }

  function label(g, text, x, y, size, color = '#fff2d7', weight = 700) {
    g.font = Y.canvasFont(size, weight, '"PingFang SC","Microsoft YaHei",sans-serif');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
    g.fillText(text, x, y);
  }

  function drawRhythm(g, a) {
    const { target, window, cursor } = a.clock;
    const x = 150, w = 660, cy = 246, px = x + cursor * w;
    const ready = Math.abs(cursor - target) <= window;
    label(g, a.step.cues[a.n], W / 2, 143, 47);
    g.fillStyle = '#091f23'; g.fillRect(x, cy - 14, w, 28);
    g.fillStyle = ready ? '#f1d293' : '#527a6c';
    g.fillRect(x + (target - window) * w, cy - 14, w * 2 * window, 28);
    for (let i = 0; i <= 20; i++) line(g, [[x + i * 33, cy + 20], [x + i * 33, cy + 28 + (i % 5 ? 0 : 7)]], '#c5dac880');
    line(g, [[px, cy - 24], [px, cy + 16]], ready ? '#fff8e6' : '#9be1cf', 4);
    round(g, px, cy - 26, 6, ready ? '#fff8e6' : '#9be1cf');
  }

  function traceProp(g, prop, count) {
    const pen='#5d634e', rim='#c6a778';
    g.save();g.globalAlpha=.8;
    if (prop==='letter') {
      paper(g,164,174,634,188,'#b49d77',rim);
      if(count>1)paper(g,464,112,306,175,'#e0d5ad','#bca778');
      if(count>1)for(let i=0;i<3;i++)line(g,[[528,140+i*14],[713-i*19,140+i*14]],'#907f5e',2);
      paper(g,164,186,634,count>1?176:165,'#cbb68b','#dbc79a');
      line(g,[[165,187],[478,293],[797,187]],pen,2);
      if(!count)round(g,249,264,17,'#995d52','#e3b896',2);
    } else if (prop==='notebook') {
      paper(g,157,144,646,226,'#5b674e',rim);
      paper(g,165,150,315,207,'#c5ba90',rim);paper(g,480,150,315,207,'#d6c7a0',rim);
      line(g,[[480,155],[480,352]],'#7b745b',4);
      for(let i=0;i<6;i++){
        line(g,[[191,174+i*28],[449,174+i*28]],'#9c906e',1);
        if(i<Math.max(0,5-count))line(g,[[515,174+i*28],[768-i*13,174+i*28]],'#a69873',1);
      }
    } else if (prop==='photo') {
      paper(g,204,133,553,231,'#775f44','#dab27e');
      paper(g,225,151,511,192,count?'#adab7f':'#7f7558','#baa379');
      if(count){
        line(g,[[263,316],[696,316],[633,205],[325,205],[263,316]],'#e2dcad',4);
        line(g,[[480,205],[480,316]],'#e2dcad',3);
        line(g,[[316,240],[646,240]],'#f0e6c1',3);
      }
    } else if (prop==='grip') {
      g.translate(193,316);g.rotate(-.151);
      line(g,[[481,0],[628,0]],'#939c78',12);
      paper(g,0,-32,493,64,'#4d5250','#c9b68e');
      g.beginPath();g.rect(0,-31,493,62);g.clip();
      for(let i=0;i<count*4;i++)line(g,[[i*34-5,42],[i*34+42,-42]],'#cfb18d',20);
    } else if (prop==='shuttle') {
      g.translate(475,340);g.rotate(.11);
      for(let i=-7;i<=8;i++)line(g,[[i*8,0],[i*43,-180-(i%3)*7]],i+7<count*4?'#edca8f':'#c8d6ba',12);
      round(g,0,4,45,'#d2ba92','#f0d7ac',3);
    }
    g.restore();
  }

  function drawTrace(g, a) {
    traceProp(g,a.step.prop,a.n);
    const marks = a.step.marks.map(([x, y, name]) => [x * W, y * H, name]);
    g.setLineDash([6, 8]); line(g, marks, '#bad8cc6b', 3); g.setLineDash([]);
    if (a.n > 1) line(g, marks.slice(0, a.n), '#f3cb83', 4);
    for (const [i, [x, y, name]] of marks.entries()) {
      const current = i === a.n, done = i < a.n;
      if (current) round(g, x, y, 35, null, '#f4cc8a70', 2);
      round(g, x, y, 27, current || done ? '#efd199' : '#193c40', '#c7e1d494', 2);
      label(g, done ? '✓' : String(i + 1), x, y + 1, 22, current || done ? '#142d30' : '#d7ede7');
      label(g, name, x, y + 49, 19, current ? '#ffe9be' : '#c7dfd7', 650);
    }
  }

  function drawPlacement(g, a) {
    const guard = a.step.lanes[a.n], fb = a.feedback;
    const gx = laneX(guard), source = { x: 480, y: 329 };
    const u = fb ? Math.min(1, (a.t - fb.at) / .64) : 0;
    const reach = [laneX(Math.max(0, guard - .65)), laneX(Math.min(2, guard + .65))];
    g.fillStyle = '#163d41'; g.fillRect(125, 121, 710, 230);
    g.strokeStyle = '#94bbb0'; g.lineWidth = 2; g.strokeRect(125, 121, 710, 230);
    g.fillStyle = '#d58d672c';
    g.fillRect(reach[0] - 105, 122, reach[1] - reach[0] + 210, 130);
    g.setLineDash([6, 7]); line(g, [[360, 121], [360, 349]], '#94bbb098'); line(g, [[599, 121], [599, 349]], '#94bbb098'); g.setLineDash([]);
    line(g, [[125, 252], [835, 252]], '#c5ded495', 2);
    const id=a.step.opponent, cx=gx+(fb&&!fb.ok?(laneX(fb.lane)-gx)*u*.75:0), cy=183;
    label(g,id?Y.charName(id):'对手站位',gx,146,18,'#f4cbb2');
    round(g,cx,cy,20,'#784f47');g.save();g.clip();
    const avatar=id&&Y.CharacterSprites?.image(id,'avatar');
    if(avatar)g.drawImage(avatar,cx-20,cy-20,40,40);
    g.restore();round(g,cx,cy,20,null,'#ffdfc6',2);
    lanes.forEach((_, i) => round(g, laneX(i), 221, 17, null, '#e0ead699', 2));
    round(g, source.x, source.y, 9, '#b4d8c5');
    if (fb) {
      const tx = laneX(fb.lane), color = fb.ok ? '#f5d291' : '#eeac90';
      const point = v => [source.x + (tx - source.x) * v, source.y + (221 - source.y) * v - Math.sin(v * Math.PI) * 80];
      const pts = Array.from({ length: 12 }, (_, i) => point(u * i / 11));
      line(g, pts, color, 3); round(g, ...pts.at(-1), 6, '#fff1ca');
      if (u === 1) round(g, tx, 221, 22, null, color, 3);
    }
  }

  Y.drawStoryBeat = function (g, a, x, y, w, h) {
    g.save();
    g.translate(x, y); g.scale(w / W, h / H);
    if (!a.backdrop) {
      a.backdrop = Y.platform.createCanvas(); a.backdrop.width = W; a.backdrop.height = H;
      Y.paintStoryArt(a.backdrop.getContext('2d'),a.step.prop==='drawer'?'cg-drawer':a.step.scene,0,0,W,H);
    }
    g.drawImage(a.backdrop, 0, 0);
    g.fillStyle=a.step.prop==='drawer'?'#11282d65':'#10282ce0';g.fillRect(0,0,W,H);
    g.strokeStyle = '#e3c48a70'; g.lineWidth = 2; g.strokeRect(13, 13, W - 26, H - 26);
    label(g,a.done?'这一段完成了':a.n+' / '+a.goal,W/2,a.done?126:54,a.done?38:25,a.done?'#fff2d7':'#b6d3c7');
    if (a.done) {
      for (let i = 0; i < a.goal; i++) round(g, W / 2 + (i - (a.goal - 1) / 2) * 33, 224, 6, '#f4cb8b');
    } else if (a.game === 'rhythm') drawRhythm(g, a);
    else if (a.game === 'trace') drawTrace(g, a);
    else drawPlacement(g, a);
    g.restore();
    return { x, y, w, h };
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
