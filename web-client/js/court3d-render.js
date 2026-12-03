/* 纵深球馆：固定底线机位、同屏场边机位及全场视角。 */
(function(G){
  'use strict';const Y=G.YY,{C,clamp,lerp}=Y,TAU=Math.PI*2;
  const schemes={arena:{sky:'#090f1e',top:'#293649',floor:'#142844',court:'#4d9083',near:'#33796f',apron:'#233e71',rim:'#8adfcc'},sunset:{sky:'#3a203f',top:'#c17165',floor:'#5d484a',court:'#3c8b87',near:'#2e666b',rim:'#ffce88',light:'#ffd6a3'},neon:{sky:'#233f64',top:'#dfb0a1',floor:'#314d5f',court:'#4a949e',near:'#397a86',rim:'#f8eccc',light:'#ffe5b1'}};
  for(const id of ['bamboo','harbor','aurora'])schemes[id]=Y.VENUES[id];
  const cameraPresets = {
    baseline: { height: 5.15, back: 20, pitch: .24, yaw: 0, netScale: .164, netTop: .303, span: .492, offset: 0 },
    wide: { height: 4.15, back: 13.8, pitch: .215, yaw: 0, lens: 1.38, span: .405, rear: .895, offset: .10 },
    sideline: { height: 2.85, back: 23, pitch: .11, yaw: Y.COURT3D.sharedYaw, netScale: .145, netTop: .51, span: .49, offset: -.35 },
    sidelineWide: { height: 5.15, back: 17, pitch: .285, yaw: Y.COURT3D.sharedYaw, lens: 1.48, span: .39, rear: .755, offset: -.42 },
    replay: { height: 4.2, back: 18, pitch: .205, yaw: .99, lens: 2.3, span: .46, rear: .95, offset: 0 },
  };
  const ringPoints=Array.from({length:40},(_,i)=>[Math.cos(i*TAU/40),Math.sin(i*TAU/40)]);
  const trailLifetime = 1.45, trailSamples = 72;
  class CourtView {
    constructor(r){this.r=r;this.trail=[];this.fx=[];this.time=0;this.notices=[];this.racketTrails=[[],[]];this.skillBursts=[];this.netPulse=0;this.panX=0;this.setCamera('baseline');}
    setCamera(name) {
      if (name === this.cameraName) return;
      const pose = cameraPresets[name];
      this.cameraName = name;
      this.camera = { ...pose, cp: Math.cos(pose.pitch), sp: Math.sin(pose.pitch), cy: Math.cos(pose.yaw), sy: Math.sin(pose.yaw) };
      this.fitCamera();
    }
    fitCamera() {
      const { W, H, touch } = this.r, c = this.camera;
      let across = 0, rear = -Infinity;
      // The close cameras need room for players outside the lines and for a reaching arm.
      const baseline = this.cameraName === 'baseline';
      const halfLength = baseline ? C.X_FAR : c.netScale ? C.X_FAR + .3 : C.HALF;
      const halfWidth = c.netScale ? Y.COURT3D.moveLimit + (baseline ? .22 : .6) : Y.COURT3D.netWidth;
      for (const x of [-halfLength, halfLength]) for (const z of [-halfWidth, halfWidth]) {
        const forward = c.back + x * c.cy - z * c.sy, depth = forward * c.cp + c.height * c.sp;
        const widthDepth = c.netScale ? depth - 2.4 * c.sp : depth;
        across = Math.max(across, Math.abs(x * c.sy + z * c.cy - c.offset) / widthDepth);
        rear = Math.max(rear, (c.height * c.cp - forward * c.sp) / depth);
      }
      if (c.netScale) {
        // Frame the tape at a fixed screen height. The longer lens brings the far
        // player into the rally without enlarging just the front player's model.
        const playH = touch ? H : H - 70;
        const vertical = C.NET_H - c.height;
        const tapeDepth = c.back * c.cp - vertical * c.sp;
        this.focal = Math.min(playH * c.netScale * tapeDepth, W * c.span / across);
        const tapeSlope = (c.back * c.sp + vertical * c.cp) / tapeDepth;
        const bottom = playH * (baseline ? .984 : .98);
        if (baseline) {
          // Keep both the far player's head and the near receiver's feet in frame.
          const top = this.ballTop ?? 12;
          const far = c.back + C.X_FAR, head = 1.9 - c.height;
          const headSlope = (far * c.sp + head * c.cp) / (far * c.cp - head * c.sp);
          this.focal = Math.min(this.focal, (bottom - top) / (rear + headSlope));
          this.centerY = clamp(playH * c.netTop + tapeSlope * this.focal,
            top + headSlope * this.focal, bottom - rear * this.focal);
        } else {
          this.centerY = Math.min(playH * c.netTop + tapeSlope * this.focal, bottom - rear * this.focal);
        }
        return;
      }
      const floorY = touch ? H * c.rear : Math.min(H * c.rear, H - 70);
      const top = (this.ballTop ?? 12) + 3;
      // Fit a high midcourt clear as well as the court corners. Keep one focal
      // length for every object; extreme shots can leave the frame naturally.
      const replay = this.cameraName === 'replay';
      const high = (replay ? 4.95 : 5.8) - c.height;
      const topSlope = (c.back * c.sp + high * c.cp) / (c.back * c.cp - high * c.sp);
      const headroom = replay ? H * .06 : top;
      this.focal = Math.min(H * c.lens, W * c.span / across, (floorY - headroom) / (rear + topSlope));
      this.centerY = floorY - rear * this.focal;
    }
    event(e,m,notice){
      if(e.type==='hit'){
        const power=['smash','halfsmash','kill'].includes(e.shot),soft=['drop','slice','net','tumble','block','sserve'].includes(e.shot);
        const life=soft?.15:power?.20:.19;
        this.fx.push({x:e.x,y:e.y,z:e.z||0,t:life,life,power,soft,perfect:e.q>=.85,strained:e.q<.4&&!e.serve,
          seed:m.hitCount,high:e.highSmash,extension:e.jumpPower3D||0,rocket:e.rocket,vx:e.vx,vy:e.vy,vz:e.vz||0});
        this.lastShot=e.name;this.lastSpeed=e.displaySpeed??e.speed*Y.COURT3D.flightPace;this.clearFlight();
      }
      if(['step','land','turn'].includes(e.type)&&!m.players[e.p]?.gear?.s&&!Y.teacherConcealed?.(m,m.players[e.p])){const p=m.players[e.p];this.footprints=this.footprints||[];this.footprints.push({x:p.x,z:p.z,t:.28,turn:e.type==='turn'});if(this.footprints.length>12)this.footprints.shift();}
      if(e.type==='net')this.netPulse=.45;
      if(e.type==='skill'&&!this.r.nativeMotion?.clips[e.id]&&!Y.SKILLS[e.id]?.stealth&&Y.teacherAlpha?.(m,m.players[e.p],this.r.mirror?1:0)!==0){this.skillBursts.push({p:e.p,id:e.id,t:.7,life:.7});if(this.skillBursts.length>6)this.skillBursts.shift();}
      if(e.type==='serveReady'){this.clearFlight();this.fx=[];this.racketTrails=[[],[]];}
      const n=notice;
      if(n){this.noticeAt=this.noticeAt||{};const key=e.p+':'+n.key;if(m.time-(this.noticeAt[key]??-99)<.85)return;this.noticeAt[key]=m.time;this.notices=this.notices.filter(q=>q.p!==e.p);this.notices.push({p:e.p,text:n.text,color:n.color,t:n.life});}
    }
    project(x,y=0,z=0){
      const r = this.r, c = this.camera, sign = r.mirror ? -1 : 1, X = x * sign, Z = z * sign;
      const forward = c.back + X * c.cy - Z * c.sy, vertical = y - c.height;
      const depth = Math.max(.65, forward * c.cp - vertical * c.sp);
      const k = this.focal / depth, sy = this.centerY - (forward * c.sp + vertical * c.cp) * k;
      return { x: r.W / 2 + this.panX + (X * c.sy + Z * c.cy - c.offset) * k, y: sy, k, d: depth };
    }
    groundAt(sx,sy){
      const r = this.r, c = this.camera, sign = r.mirror ? -1 : 1;
      const q = (this.centerY - sy) / this.focal;
      const ray = c.sp - q * c.cp;
      if (ray <= 0) return null;
      const forward = c.height * (c.cp + q * c.sp) / ray;
      const across = c.offset + (sx - r.W / 2 - this.panX) * (forward * c.cp + c.height * c.sp) / this.focal;
      const along = forward - c.back;
      return { x: (along * c.cy + across * c.sy) * sign, z: (across * c.cy - along * c.sy) * sign };
    }
    polygon(ctx,pts,fill,stroke,width=1){ctx.beginPath();pts.forEach((p,i)=>{const q=this.project(...p);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
    line(ctx,a,b,color,width=1){const p=this.project(...a),q=this.project(...b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
    ring(ctx,x,z,r,color,alpha=1,y=.015){
      ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
      const stride=this.r.quality===0?2:1;
      for(let i=0;i<ringPoints.length;i+=stride){
        const [dx,dz]=ringPoints[i],q=this.project(x+dx*r,y,z+dz*r);
        if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);
      }
      ctx.closePath();ctx.stroke();ctx.restore();
    }
    label(ctx,text,x,y,size,color='#fff',align='center'){ctx.fillStyle=color;ctx.font=Y.canvasFont(size, 700);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(text,x,y);}
    backdrop(ctx) {
      const { W, H, venueId } = this.r, c = schemes[venueId] || schemes.arena;
      const earth = clamp(this.project(C.HALF, 0, 0).y - H * .03, H * .23, H * .47);
      const sky = ctx.createLinearGradient(0, 0, 0, earth);
      sky.addColorStop(0, c.sky); sky.addColorStop(1, c.top);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, earth + 1);
      if (['bamboo', 'harbor', 'aurora', 'neon'].includes(venueId)) {
        if (venueId === 'neon') Y.paintSummerCourt(ctx, W, earth);
        else Y.paintLandscape(ctx, venueId, W, earth);
      } else if (venueId === 'sunset') {
        const sun = ctx.createRadialGradient(W * .74, H * .19, 3, W * .74, H * .19, H * .34);
        sun.addColorStop(0, '#fff2c8'); sun.addColorStop(.2, '#ffcf86cc'); sun.addColorStop(.48, '#f5986e55'); sun.addColorStop(1, '#ffac7b00');
        ctx.fillStyle = sun; ctx.fillRect(0, 0, W, earth);
        // 晚霞薄云带
        for (let i = 0; i < 4; i++) {
          const cx = W * (.16 + i * .22), cy = H * (.09 + (i % 2) * .06), cw = W * (.14 + (i % 3) * .04);
          const cg = ctx.createLinearGradient(cx - cw, cy, cx + cw, cy);
          cg.addColorStop(0, '#ffd49b00'); cg.addColorStop(.5, '#ffd49b34'); cg.addColorStop(1, '#ffd49b00');
          ctx.fillStyle = cg; Y.rr(ctx, cx - cw, cy, cw * 2, H * .018, 6); ctx.fill();
        }
        // 远景薄雾建筑群 + 近景暖窗剪影
        for (let i = 0; i < 23; i++) {
          const w = W / 23, bh = H * (.11 + (i * 5 % 9) * .011);
          ctx.fillStyle = '#332544'; ctx.fillRect(i * w + 2, earth - bh - H * .03, w - 1, bh + H * .03);
        }
        for (let i = 0; i < 23; i++) {
          const w = W / 23, y = earth - H * (.13 + (i * 7 % 11) * .012);
          ctx.fillStyle = i % 2 ? '#402f4d' : '#553a52'; ctx.fillRect(i * w, y, w + 1, earth - y);
          ctx.fillStyle = '#ffdf9e48';
          for (let wy = y + 6; wy < earth - 12; wy += 13) if ((i * 3 + Math.round(wy)) % 2 === 0) ctx.fillRect(i * w + w * .32, wy, 3.2, 6);
        }
        const haze = ctx.createLinearGradient(0, earth - H * .08, 0, earth);
        haze.addColorStop(0, '#ffba8000'); haze.addColorStop(1, '#ffba8038');
        ctx.fillStyle = haze; ctx.fillRect(0, earth - H * .08, W, H * .08);
      } else {
        this.grandstand(ctx, c, earth);
      }
      const floor = ctx.createLinearGradient(0, earth, 0, H);
      floor.addColorStop(0, c.floor); floor.addColorStop(1, '#0d1726');
      ctx.fillStyle = floor; ctx.fillRect(0, earth, W, H - earth);
      const light = ctx.createRadialGradient(W * .5, H * .59, H * .18, W * .5, H * .59, Math.max(W * .6, H * .85));
      light.addColorStop(0, '#08102100'); light.addColorStop(1, '#081021a3');
      ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);
    }
    drawApron(ctx) {
      const c = schemes[this.r.venueId] || schemes.arena, H = this.r.H;
      const apron = ctx.createLinearGradient(0, H * .35, 0, H * 1.12);
      apron.addColorStop(0, Y.shade(c.apron || c.floor, 1.19)); apron.addColorStop(1, Y.shade(c.apron || c.floor, .71));
      this.polygon(ctx, [[-8.25, .01, -4.68], [8.25, .01, -4.68], [8.25, .01, 4.68], [-8.25, .01, 4.68]], '#0b1524');
      this.polygon(ctx, [[-8.05, .014, -4.56], [8.05, .014, -4.56], [8.05, .014, 4.56], [-8.05, .014, 4.56]], apron);
    }
    scene(ctx) {
      const { W, H, venueId, quality, mirror } = this.r, c = schemes[venueId] || schemes.arena;
      const slab = (x0, x1, width, y) => [[x0, y, -width], [x1, y, -width], [x1, y, width], [x0, y, width]];
      this.polygon(ctx, slab(-7.05, 7.05, 3.3, .017), Y.shade(c.near, .78));
      const near = mirror ? 1 : -1;
      this.polygon(ctx, slab(-6.7, 0, 3.05, .019), near < 0 ? c.near : c.court);
      this.polygon(ctx, slab(0, 6.7, 3.05, .019), near > 0 ? c.near : c.court);
      const sheen = ctx.createLinearGradient(0, H * .31, W * .56, H);
      sheen.addColorStop(0, '#e8fff33b'); sheen.addColorStop(.55, '#c7fde008'); sheen.addColorStop(1, '#071c3629');
      this.polygon(ctx, slab(-6.7, 6.7, 3.05, .021), sheen);
      for (let i = 0; i < (quality ? 680 : 200); i++) {
        const x = (i * 73 % 677) / 677 * 13.4 - 6.7, z = (i * 277 % 683) / 683 * 6.1 - 3.05, p = this.project(x, .022, z);
        ctx.fillStyle = i % 2 ? '#d5fff21b' : '#061a2e1f'; ctx.fillRect(p.x, p.y, 1, .75);
      }
      const singles = Y.COURT3D.halfWidth, doubles = Y.COURT3D.netWidth;
      const line = '#f0fcf2', secondary = '#d3e8dcba';
      for (const z of [-doubles, -singles, singles, doubles]) {
        const inPlay = Math.abs(z) === singles;
        this.line(ctx, [-C.HALF, .024, z], [C.HALF, .024, z], inPlay ? line : secondary, inPlay ? 2.05 : 1.15);
      }
      for (const x of [-C.HALF, -C.LONG_LINE, -C.SHORT_LINE, C.SHORT_LINE, C.LONG_LINE, C.HALF]) {
        this.line(ctx, [x, .024, -doubles], [x, .024, doubles], Math.abs(x) === C.LONG_LINE ? secondary : line, Math.abs(x) === C.HALF ? 2.05 : 1.5);
      }
      for (const side of [-1, 1]) this.line(ctx, [side * C.SHORT_LINE, .024, 0], [side * C.HALF, .024, 0], line, 1.45);
      if (venueId === 'arena') this.arenaFixtures(ctx, c);
      else this.furniture(ctx);
    }
    grandstand(ctx, c, earth) {
      const { W, H, quality } = this.r, section = quality ? 18 : 10, columns = section * 4;
      const shirts = ['#436279', '#6a5d6e', '#43526a', '#685c53', '#344456', '#66535b'];
      for (let row = 0; row < 5; row++) {
        const y = H * (.158 + row * .039), step = H * .039, h = H * .016;
        ctx.fillStyle = row % 2 === 0 ? '#1a2739' : '#142235'; ctx.fillRect(0, y, W, step);
        for (let j = 0; j < columns; j++) {
          if (j % section === 0) continue;
          const v = j * 17 + row * 9, x = (j + .3 + (v % 7) * .08) * W / columns;
          ctx.fillStyle = shirts[v % shirts.length];
          Y.rr(ctx, x - h * .65, y + step * .42, h * 1.3, h * .98, 1.3); ctx.fill();
          ctx.fillStyle = v % 3 === 0 ? '#665a54' : '#897c77';
          ctx.beginPath(); ctx.arc(x, y + step * .38, h * .37, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = '#9fc0db1c'; ctx.fillRect(0, y + step - 1, W, 1);
      }
      ctx.fillStyle = '#101d2e'; ctx.fillRect(0, H * .353, W, earth - H * .353);
      // 冠军赛场围挡金线与斜向光带
      ctx.fillStyle = '#e7c57a55'; ctx.fillRect(0, H * .353, W, 1.8);
      ctx.fillStyle = c.rim + '35'; ctx.fillRect(0, H * .353 + 2.5, W, 1.2);
      for (let i = -1; i <= 6; i++) {
        const x = i * W / 5;
        ctx.strokeStyle = '#84a9bf24'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(W * .5 + (x - W * .5) * .77, H * .158); ctx.stroke();
        if (i < 0 || i > 5) continue;
        // 顶灯柔光锥向球场倾洒
        const beam = ctx.createLinearGradient(x, H * .11, W * .5 + (x - W * .5) * .55, earth);
        beam.addColorStop(0, '#d8eeff1e'); beam.addColorStop(.65, '#c6e5ff08'); beam.addColorStop(1, '#c6e5ff00');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(x - H * .032, H * .11); ctx.lineTo(x + H * .032, H * .11);
        ctx.lineTo(W * .5 + (x - W * .5) * .68 + H * .14, earth); ctx.lineTo(W * .5 + (x - W * .5) * .68 - H * .14, earth);
        ctx.closePath(); ctx.fill();
        const glow = ctx.createRadialGradient(x, H * .11, 1, x, H * .11, H * .16);
        glow.addColorStop(0, '#dcf1ff52'); glow.addColorStop(1, '#c6e5ff00');
        ctx.fillStyle = glow; ctx.fillRect(x - H * .16, 0, H * .32, H * .27);
        ctx.fillStyle = '#f2f7fcc2'; Y.rr(ctx, x - H * .038, H * .103, H * .076, Math.max(2, H * .009), 2); ctx.fill();
      }
    }
    arenaFixtures(ctx, c) {
      // Padded rails sit outside the runoff, with the umpire at the net.
      const far = this.r.mirror ? -1 : 1;
      const boards = [];
      for (const side of [-1, 1]) for (const x of [-5.5, -3.6, 3.6, 5.5]) {
        const z = side * 4.4, a = x - .89, b = x + .89, back = z + side * .20;
        boards.push({ depth: this.project(x, .45, z).d, draw: () => {
          this.polygon(ctx, [[a, .02, z], [b, .02, z], [b, .70, back], [a, .70, back]],
            Math.abs(x) > 5 ? '#244660' : '#182c4b', '#5f779250');
          this.line(ctx, [a + .12, .53, lerp(z, back, .75)], [b - .12, .53, lerp(z, back, .75)], '#80b6cf53', 1);
        } });
      }
      this.polygon(ctx, [[far * 7.7, .02, -4.2], [far * 7.7, .02, 4.2], [far * 7.9, .66, 4.2], [far * 7.9, .66, -4.2]], '#1d3454', '#466485');
      boards.sort((a, b) => b.depth - a.depth).forEach(b => b.draw());
      const z = far * 4.08, outside = z + far * .4;
      this.polygon(ctx, [[-.63, .02, z], [.53, .02, z], [.24, 1.44, z], [-.26, 1.44, z]], '#24405e', '#86aec0', 1.2);
      this.polygon(ctx, [[.53, .02, z], [.53, .02, outside], [.24, 1.44, outside], [.24, 1.44, z]], '#172b46', '#86aec064');
      for (let y = .25; y < 1.25; y += .25) this.line(ctx, [.53 - y * .2, y, z], [.53 - y * .2, y, outside], '#b9ced7', 1.6);
      this.line(ctx, [-.26, 1.44, z], [.24, 1.44, z], c.rim, 2.5);
      this.limb(ctx, [-.05, 1.39, z + far * .15], [-.06, 1.68, z + far * .15], .14, '#b3c8d5');
      this.limb(ctx, [-.06, 1.73, z + far * .15], [-.06, 1.78, z + far * .15], .10, '#bca894');
      this.polygon(ctx, [[-.62, .38, -outside], [.62, .38, -outside], [.62, .38, -z], [-.62, .38, -z]], '#6a8497', '#a8b9c3');
      for (const x of [-.49, .49]) this.line(ctx, [x, 0, -z], [x, .38, -z], '#607589', 2.4);
    }
    furniture(ctx){
      const c=schemes[this.r.venueId]||schemes.arena;
      // Umpire podium, bench, equipment and venue-specific light rails.
      for(const side of[-1,1]){
        const z=side*3.75;
        this.polygon(ctx,[[-.6,0,z-.22],[-.6,0,z+.22],[.6,0,z+.22],[.6,0,z-.22]],'#071527');
        this.polygon(ctx,[[-.3,.75,z-.23],[-.3,.75,z+.23],[.3,.75,z+.23],[.3,.75,z-.23]],'#668394','#d4e5df',1);
        for(const x of[-.27,.27])this.line(ctx,[x,0,z],[x,1.35,z],'#7e96a5',3);
        this.line(ctx,[-.3,1.3,z],[.3,1.3,z],c.rim,3);
        const person=this.project(0,1.25,z);ctx.fillStyle='#d8b99b';ctx.beginPath();ctx.arc(person.x,person.y-7,5,0,TAU);ctx.fill();ctx.fillStyle='#426576';ctx.fillRect(person.x-6,person.y-2,12,13);
        this.polygon(ctx,[[4,.35,z-.2],[4,.35,z+.2],[6,.35,z+.2],[6,.35,z-.2]],'#718a92','#b3caca');
        this.line(ctx,[4.2,0,z],[4.2,.35,z],'#a0b6bc',3);this.line(ctx,[5.8,0,z],[5.8,.35,z],'#a0b6bc',3);
        if(this.r.venueId==='neon'){for(let x=-6;x<7;x+=1)this.line(ctx,[x,.2,side*4.15],[x+.5,.2,side*4.15],x%2?'#ebc5a2':'#c6dbd8',3);}
        if(this.r.venueId==='sunset'){for(let x=-5;x<7;x+=2){this.line(ctx,[x,0,side*4.25],[x,2,side*4.25],'#755557',2);this.line(ctx,[x,2,side*4.25],[x+2,2,side*4.25],'#d4a394',1);const l=this.project(x+1,1.94,side*4.25);ctx.fillStyle='#ffdfa4';ctx.beginPath();ctx.arc(l.x,l.y,2.5,0,TAU);ctx.fill();}}
      }
    }
    net(ctx,m){
      if(this.netPulse>0)return this.paintNet(ctx,m);
      const raised=m.sk?.netUp>0;
      let tile=this.netSprite;
      if(!tile||tile.raised!==raised||tile.scene!==this.key){
        const points=[],width=Y.COURT3D.netWidth+.13;
        for(const x of [-.18,.18])for(const z of [-width,width])for(const y of [0,C.NET_H+(raised?.9:0)+.065]){
          const q=this.project(x,y,z);points.push([q.x,q.y]);
        }
        tile=this.netSprite=this.r.netTile(points,this.r.dpr,g=>this.paintNet(g,m));
        tile.pan=this.panX;tile.raised=raised;tile.scene=this.key;
      }
      ctx.drawImage(tile.cv,tile.x+this.panX-tile.pan,tile.y,tile.w,tile.h);
    }
    paintNet(ctx,m){
      const raised = m.sk?.netUp > 0, h = C.NET_H + (raised ? .9 : 0), bottom = h - .76;
      const width = Y.COURT3D.netWidth, light = schemes[this.r.venueId]?.rim || '#b4f9e7';
      this.polygon(ctx, [[0, bottom, -width], [0, h, -width], [0, h, width], [0, bottom, width]], '#0b192d42');
      const thread = (ay, az, by, bz) => {
        const a = this.project(0, ay, az), b = this.project(0, by, bz);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      };
      ctx.beginPath();
      for (let z = -width; z <= width; z += this.r.quality ? .15 : .26) thread(bottom, z, h, z);
      for (let y = bottom; y < h; y += this.r.quality ? .10 : .17) thread(y, -width, y, width);
      ctx.strokeStyle = '#cfebe33d'; ctx.lineWidth = .65; ctx.stroke();
      const wobble = Math.sin((.45 - this.netPulse) * 48) * this.netPulse * .1;
      ctx.beginPath();
      const segments = wobble ? 24 : 1;
      for (let j = 0; j <= segments; j++) {
        const z = lerp(-width, width, j / segments);
        const p = this.project(wobble * Math.cos(z / width * Math.PI / 2), h, z);
        if (j) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.strokeStyle = raised ? '#ff9061' : '#fff8e7'; ctx.lineWidth = 3.45; ctx.stroke();
      for (const z of [-width, width]) {
        this.polygon(ctx, [[-.18, .015, z - .13], [.18, .015, z - .13], [.18, .015, z + .13], [-.18, .015, z + .13]], '#132738');
        this.line(ctx, [0, 0, z], [0, h + .065, z], '#092032', 6.5);
        this.line(ctx, [0, 0, z], [0, h + .065, z], light, 2.8);
      }
    }
    mesh(ctx,vertices,faces){
      const screen=vertices.map(v=>this.project(...v));
      const layers=faces.map(f=>({f,d:f[0].reduce((sum,i)=>sum+screen[i].d,0)/f[0].length}));
      layers.sort((a,b)=>b.d-a.d);
      for(const {f} of layers){
        ctx.beginPath();f[0].forEach((i,j)=>{const p=screen[i];j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});
        ctx.closePath();if(f[1]){ctx.fillStyle=f[1];ctx.fill();}ctx.strokeStyle=f[2]||'#071222aa';ctx.lineWidth=.85;ctx.stroke();
      }
    }
    limb(ctx,a,b,r,color){
      const p=this.project(...a),q=this.project(...b),width=Math.max(1,r*(p.k+q.k));
      ctx.lineCap='round';ctx.strokeStyle='#111728';ctx.lineWidth=width+2;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.strokeStyle='#ffffff25';ctx.lineWidth=Math.max(1,width*.24);ctx.stroke();
    }
    resources(ctx,p,m,o){
        const st=p.cnt?.nv||{},q=this.project(p.x,p.y+.6,p.z+.32);
        ctx.save();ctx.lineWidth=2;
        const serveCard=m.phase==='serve'&&(!m.serving||Y.isMeterServer(m,p.idx))&&!o?.noHud&&p.idx===m.server&&o?.meterFor?.includes(p.idx);
        if(m.phase==='rally'&&o?.practice&&this.teacherViewer===p.idx&&(p.cnt?.garden||p.cnt?.notes)){
          const at=this.project(p.x,p.y+2.45,p.z);
          const text=Y.courtResourceLabel(p,m),board=this.r.scoreboardLayout(true);
          ctx.font=Y.canvasFont(11, 700);
          const halfWidth=ctx.measureText(text).width/2;
          let x=at.x;
          if(!o?.noHud&&at.y<this.ballTop+49&&Math.abs(x-board.cx)<halfWidth+36){
            x=board.cx+(x<board.cx?-1:1)*(halfWidth+36);
          }
          this.label(ctx,text,clamp(x,halfWidth+4,this.r.W-halfWidth-4),Math.max(this.ballTop+25,at.y),11,p.cnt.notes?'#94e4dc':'#c8df95');
        }
        if(p.market&&!serveCard){
          const gear=Y.marketStyle(p.market),q=this.project(p.x,p.y+2.6,p.z);
          this.label(ctx,Math.round(p.market.coins)+' 金 · '+gear.name,q.x,q.y,10,gear.color);
          const charge=Y.MarketArt.chargeText(p);
          if(charge)this.label(ctx,charge,q.x,q.y+14,9,'#ffe1a2');
        }
        if(st.spin){ctx.strokeStyle='#a7f4df';for(let i=0;i<st.spin;i++){ctx.beginPath();ctx.arc(q.x,q.y,7+i*4,-.8,2.7);ctx.stroke();}}
        if(p.kit?.passive==='gongxiu'&&m.skillsOn)Y.SkillFX?.officePulse?.(ctx,p,q.x,q.y-12,clamp(q.k/38,.72,1.2),m.time);
        if(p.kit?.passive==='lvyue'&&m.skillsOn)Y.SkillFX?.filmMeter?.(ctx,p,q.x,q.y+8,clamp(q.k/38,.72,1.2),m.time);
        ctx.restore();
    }
    player(ctx,p,m,ghost=false){
      const alpha=ghost?1:Y.teacherAlpha?.(m,p,this.teacherViewer)??1;
      if(!alpha){this.racketTrails[p.idx]=[];return;}
      ctx.save();ctx.globalAlpha*=alpha;
      const r=this.r,lk=r.lookOf(m,p.idx),near=(p.x*(r.mirror?-1:1))<0;
      const F=Y.courtPose3D(p,m,this.time);
      const {H1,H2,S1,S2,K1,K2,F1,F2,W,E,W2,E2,pose}=F,dir=p.dir;
      const base=this.project(p.x,0,p.z),shade=ctx.createRadialGradient(base.x,base.y,0,base.x,base.y,base.k*.7);
      shade.addColorStop(0,'#030b20a0');shade.addColorStop(1,'#030b2000');ctx.save();ctx.translate(base.x,base.y);ctx.scale(1,.3);ctx.fillStyle=shade;ctx.translate(-base.x,-base.y);ctx.beginPath();ctx.arc(base.x,base.y,base.k*.7,0,TAU);ctx.fill();ctx.restore();
      if(ghost)ctx.globalAlpha*=ghost==='teacher'?(this.teacherViewer==null||this.teacherViewer===p.idx?.65:1):.4;
      const band=p.idx?'#74cfff':'#ffcb5c';this.ring(ctx,p.x,p.z,.48,band,.75);
      for(const [h,k,f] of[[H2,K2,F2],[H1,K1,F1]]){this.limb(ctx,h,k,.115,lk.shorts);this.limb(ctx,k,f,.068,lk.skin);const sock=[f[0],f[1]+.15,f[2]];this.limb(ctx,sock,f,.073,lk.sock);this.limb(ctx,f,[f[0]+dir*.19,f[1]+.025,f[2]],.085,lk.shoe);}
      this.limb(ctx,S2,E2,.068,lk.skin2);this.limb(ctx,S2,[lerp(S2[0],E2[0],.42),lerp(S2[1],E2[1],.42),lerp(S2[2],E2[2],.42)],.088,lk.shirt2);this.limb(ctx,E2,W2,.058,lk.skin);
      // Four-sided torso, independently shaded front/back, waist and shoulders.
      const off=.115,vertices=[];
      for(const v of[H2,H1,S1,S2])vertices.push([v[0]-off,v[1],v[2]]);
      for(const v of[H2,H1,S1,S2])vertices.push([v[0]+off,v[1],v[2]]);
      this.mesh(ctx,vertices,[[[0,1,2,3],near?lk.shirt:lk.shirt2],[[4,7,6,5],near?lk.shirt2:lk.shirt],[[1,5,6,2],lk.shirt2],[[0,3,7,4],lk.shirt2],[[3,2,6,7],lk.shirt]]);
      this.line(ctx,[H1[0]-dir*.13,H1[1]+.05,H1[2]],[H2[0]-dir*.13,H2[1]+.05,H2[2]],lk.trim,1.8);
      const chest=this.project((S1[0]+S2[0]+H1[0]+H2[0])/4-dir*.12,(S1[1]+H1[1])/2,(S1[2]+S2[2])/2);this.label(ctx,lk.num||String(p.idx+1),chest.x,chest.y,base.k*.19,lk.panel);
      const head=F.hd,hp=this.project(...head),hr=hp.k*.18*(lk.headScale||1);
      this.limb(ctx,F.N,head,.065,lk.skin2);
      const skin=ctx.createRadialGradient(hp.x-hr*.3,hp.y-hr*.4,0,hp.x,hp.y,hr);skin.addColorStop(0,lk.skin);skin.addColorStop(1,lk.skin2);
      ctx.fillStyle=skin;ctx.strokeStyle=lk.outline;ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(hp.x,hp.y,hr,hr*1.12,0,0,TAU);ctx.fill();ctx.stroke();
      // Back of head for the near player, expressive face for the far player.
      ctx.fillStyle=lk.hairC;ctx.beginPath();ctx.ellipse(hp.x,hp.y-hr*.28,hr*1.06,hr*(near?.99:.65),0,0,TAU);ctx.fill();
      if(['spiky','mess','quiff','crew'].includes(lk.hair))for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(hp.x-hr+i*hr*.4,hp.y-hr*.6);ctx.lineTo(hp.x-hr*.85+i*hr*.4,hp.y-hr*(1.2+(i%2)*.2));ctx.lineTo(hp.x-hr*.55+i*hr*.4,hp.y-hr*.55);ctx.fill();}
      if(['ponytail','long','braid','bun'].includes(lk.hair)){this.limb(ctx,[head[0]-dir*.1,head[1]+.06,head[2]],[head[0]-dir*.24,head[1]-.32,head[2]+Math.sin(this.time*8)*.08],.07,lk.hairC);}
      ctx.strokeStyle=lk.band;ctx.lineWidth=Math.max(1.2,hp.k*.035);ctx.beginPath();ctx.moveTo(hp.x-hr*.94,hp.y-hr*.25);ctx.lineTo(hp.x+hr*.94,hp.y-hr*.25);ctx.stroke();
      if(!near){ctx.fillStyle=lk.eye;for(const z of[-1,1]){ctx.beginPath();ctx.ellipse(hp.x+z*hr*.4,hp.y+hr*.1,hr*.10,hr*.15,0,0,TAU);ctx.fill();}ctx.strokeStyle=lk.eye;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(hp.x-hr*.18,hp.y+hr*.58);ctx.lineTo(hp.x+hr*.18,hp.y+hr*.58);ctx.stroke();if(lk.glasses){ctx.strokeStyle=lk.trim;for(const z of[-1,1]){ctx.beginPath();ctx.ellipse(hp.x+z*hr*.4,hp.y+hr*.1,hr*.34,hr*.27,0,0,TAU);ctx.stroke();}}}
      this.limb(ctx,S1,[lerp(S1[0],E[0],.5),lerp(S1[1],E[1],.5),lerp(S1[2],E[2],.5)],.1,lk.shirt);this.limb(ctx,S1,E,.072,lk.skin);this.limb(ctx,E,W,.058,lk.skin);
      const headR=F.headR;
      this.limb(ctx,W,headR,.017,lk.racket2);const rp=this.project(...headR);
      ctx.save();ctx.translate(rp.x,rp.y);ctx.rotate(Math.atan2(this.project(...W).y-rp.y,this.project(...W).x-rp.x)+Math.PI/2);ctx.scale(F.face||1,1);ctx.fillStyle='#dcfaff1c';ctx.strokeStyle=lk.racket;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,rp.k*.17,rp.k*.23,0,0,TAU);ctx.fill();ctx.stroke();ctx.strokeStyle='#edffff77';ctx.lineWidth=.6;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*rp.k*.05,-rp.k*.18);ctx.lineTo(i*rp.k*.05,rp.k*.18);ctx.moveTo(-rp.k*.14,i*rp.k*.065);ctx.lineTo(rp.k*.14,i*rp.k*.065);ctx.stroke();}ctx.restore();
      if(!ghost){const list=this.racketTrails[p.idx];if(p.swing&&!p.swing.serve&&p.swing.t<.26){if(!list.length||this.time-list[list.length-1].t>=1/120)list.push({v:headR.slice(),t:this.time});}while(list.length&&this.time-list[0].t>.105)list.shift();if(list.length>14)list.shift();for(let i=1;i<list.length;i++){ctx.save();ctx.globalAlpha=clamp(1-(this.time-list[i].t)/.105,0,1)*.65;this.line(ctx,list[i-1].v,list[i].v,band,1.5+i/list.length*2);ctx.restore();}}
      const active=Object.keys(p.buff||{}).find(k=>p.buff[k]>0&&Y.SKILLS[k]);if(active)this.ring(ctx,p.x,p.z,.6+Math.sin(this.time*5)*.08,Y.SKILLS[active].color,.8);
      ctx.restore();
    }
    shuttleShadow(ctx,s){
      const g=this.project(s.x,.015,s.z||0);
      const size=clamp(g.k*.105,3.4,10.5)*clamp(1-s.y*.085,.48,1);
      ctx.save();ctx.fillStyle='rgba(6,13,34,'+clamp(.60-s.y*.07,.22,.6)+')';
      ctx.beginPath();ctx.ellipse(g.x,g.y,size*1.25,size*.42,0,0,TAU);ctx.fill();ctx.restore();
    }
    shuttleTop(x) {
      let top = this.ballTop ?? this.r.H * .145;
      for (const rect of this.flightHeader || []) {
        if (x >= rect.x-13 && x <= rect.x+rect.w+13) top = Math.max(top,rect.y+rect.h+6);
      }
      return top;
    }
    shuttle(ctx,s,alpha=1,matchTime){
      if(s.hide||s.veil>0)return;const p=this.project(s.x,s.y,s.z||0),k=clamp(p.k*.11,3.8,11.2);
      if(s.ctl?.k==='warp'){
        const c=s.ctl,exit=this.project(c.x??s.x,c.y??s.y,c.z??s.z??0);
        Y.SkillFX.gateTransit(ctx,this.project(c.ax??s.x,c.ay??s.y,c.az??s.z??0),exit,c.t);
        Y.SkillFX.gateExitCue(ctx,exit.x,exit.y,exit.k,c.t);
        const u=clamp(1-(Y.starGate.transitTime-c.t)/Y.starGate.absorbTime,0,1);
        if(u>0){ctx.save();ctx.translate(p.x,p.y);ctx.scale(u,u);ctx.translate(-p.x,-p.y);this.shuttle(ctx,{...s,ctl:null},alpha,matchTime);ctx.restore();}
        return;
      }
      if(s.ctl?.k==='botanyCup'){Y.SkillFX.pitcherCork(ctx,p.x,p.y,p.k,s.ctl.t);return;}
      const { W, H } = this.r;
      const top = this.shuttleTop(clamp(p.x,18,W-18));
      if (p.y < top || p.x < 14 || p.x > W - 14 || p.y > H - 16) {
        const x = clamp(p.x, 18, W - 18), y = clamp(p.y, top + 9, H - 20);
        const angle = Math.atan2(p.y - y, p.x - x);
        ctx.save(); ctx.globalAlpha *= alpha;
        ctx.fillStyle = '#0c1e2aee'; ctx.strokeStyle = '#ffd47cae'; ctx.lineWidth = 1.35;
        ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = '#fff3ba';
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, 4); ctx.lineTo(-1, 0); ctx.lineTo(-3, -4); ctx.closePath(); ctx.fill();
        ctx.restore();
        if(s.y>2.5 && p.y<top)this.label(ctx,s.y.toFixed(1)+' m',x,y+20,10,'#fff3ba');
        return;
      }
      if(s.live&&s.geoPace>1&&!s.ctl){
        const next=this.project(s.x+s.vx*.025,s.y+s.vy*.025,(s.z||0)+(s.vz||0)*.025);
        Y.SkillFX.geometryWake(ctx,p.x,p.y,p.k,Math.atan2(next.y-p.y,next.x-p.x),s.geoPace,s.rainbow);
      }
      if(s.live&&s.monkey&&!s.ctl){
        const next=this.project(s.x+s.vx*.025,s.y+s.vy*.025,(s.z||0)+(s.vz||0)*.025);
        Y.SkillFX.miniWake(ctx,p.x,p.y,p.k,Math.atan2(next.y-p.y,next.x-p.x),this.time,s.monkey);
      }
      if(s.live&&s.gust&&!s.rocket&&!s.ctl){
        const next=this.project(s.x+s.vx*.03,s.y+s.vy*.03,(s.z||0)+(s.vz||0)*.03);
        Y.SkillFX.windWake(ctx,p.x,p.y,p.k,Math.atan2(next.y-p.y,next.x-p.x),this.time);
      }
      if(s.live&&s.grav&&!s.ctl)Y.SkillFX.gravityBall(ctx,p.x,p.y,p.k,this.time,s.gravPulse>0);
      if(s.rocket||s.gold){
        const next=this.project(s.x+s.vx*.02,s.y+s.vy*.02,(s.z||0)+(s.vz||0)*.02);
        Y.MarketArt.shuttleWake(ctx,s,p.x,p.y,Math.atan2(next.y-p.y,next.x-p.x),p.k,this.time);
      }
      if(s.live&&s.rainbow&&Number.isFinite(matchTime)){
        const next=this.project(s.x+s.vx*.02,s.y+s.vy*.02,(s.z||0)+(s.vz||0)*.02);
        const idx=Y.prismIndex(s.rainbow.start,matchTime);
        Y.SkillFX.rainbowBall(ctx,p.x,p.y,Math.atan2(next.y-p.y,next.x-p.x),clamp(p.k*.145,6.5,12),matchTime,idx);
        Y.SkillFX.rainbowTag?.(ctx,p.x,p.y,idx,matchTime);
        return;
      }
      if(s.nf?.dive){for(let i=1;i<4;i++){const q=this.project(s.x-s.vx*.012*i,s.y-s.vy*.012*i,(s.z||0)-(s.vz||0)*.012*i);ctx.strokeStyle=s.nf.dive===2?'#ffb24c':'#ffe3a7';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}}
      if(s.nf?.curve){ctx.save();ctx.strokeStyle='#85efdc';ctx.lineWidth=1.7;for(let i=0;i<3;i++){const q=this.project(s.x-(s.vx||0)*.015*i,s.y-(s.vy||0)*.015*i,(s.z||0)-(s.vz||0)*.015*i);ctx.globalAlpha=.75-i*.18;ctx.beginPath();ctx.ellipse(q.x,q.y,k*(1.1+i*.2),k*.6,this.time*12-i*.8,.2,TAU*.85);ctx.stroke();}ctx.restore();}
      ctx.save();ctx.globalAlpha*=alpha;
      if(s.live&&s.nf?.paper&&Y.SkillFX?.paperBody){
        const next=this.project(s.x+s.vx*.03,s.y+s.vy*.03,(s.z||0)+(s.vz||0)*.03);
        Y.SkillFX.paperBody(ctx,p.x,p.y,Math.atan2(next.y-p.y,next.x-p.x),Math.max(4.8,k*1.6),Y.paperAero(s.x,s.nf.paper),s.nf);
        ctx.restore();return;
      }
      ctx.translate(p.x,p.y);const next=this.project(s.x+(s.vx||0)*.02,s.y+(s.vy||0)*.02,(s.z||0)+(s.vz||0)*.02);ctx.rotate(Math.atan2(next.y-p.y,next.x-p.x));
      ctx.shadowColor=s.fire?'#ffad63':'#ffe9ad';ctx.shadowBlur=9;ctx.fillStyle='#faffff';ctx.strokeStyle='#112533a6';ctx.lineWidth=1.25;
      ctx.beginPath();ctx.moveTo(k*.15,0);ctx.lineTo(-k*1.7,-k*.68);ctx.quadraticCurveTo(-k*2.2,0,-k*1.7,k*.68);ctx.closePath();ctx.stroke();ctx.fill();
      ctx.shadowBlur=0;ctx.strokeStyle='#acd8df';ctx.lineWidth=.7;for(const v of[-.45,0,.45]){ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-k*1.75,v*k);ctx.stroke();}
      ctx.fillStyle='#ffdf84';ctx.beginPath();ctx.arc(0,0,k*.44,0,TAU);ctx.fill();ctx.restore();
    }
    clearFlight() {
      this.trail.length = 0;
      this.flightId = null;
      this.forecast = null;
    }
    trackFlight(m, visible) {
      const s = m.shuttle;
      if (!visible || !s.live || s.held || m.phase !== 'rally') { this.clearFlight(); return; }
      const id = [m.hitCount, s.ver, s.lastHitter, s.shot, s.netHit].join(':');
      let last = this.trail.at(-1);
      if (last) {
        const elapsed = m.time - last.t, gap = Math.hypot(s.x - last.x, s.y - last.y, (s.z || 0) - last.z);
        const speed = Math.hypot(s.vx || 0, s.vy || 0, s.vz || 0);
        if (id !== this.flightId || elapsed < 0 || elapsed > .22 || gap > Math.max(.9, speed * elapsed * 1.5 + .18)) {
          this.clearFlight();
          last = null;
        }
      }
      this.flightId = id;
      if (last && m.time - last.t < 1 / 36) return;
      this.trail.push({ x: s.x, y: s.y, z: s.z || 0, t: m.time });
      while (this.trail.length > trailSamples || m.time - this.trail[0].t > trailLifetime) this.trail.shift();
    }
    remainingFlight(m) {
      const s = m.shuttle, { landX, landZ, pts, t0 } = m.pred;
      if (!Number.isFinite(landX) || !Number.isFinite(landZ)) return null;
      let samples = pts;
      let elapsed = Math.max(0, m.time - (t0 ?? m.time));
      if (!Number.isFinite(samples?.[0]?.z)) {
        // Older authoritative servers send just the landing point. Reuse the flight
        // integrator and only draw its curve when it agrees with that point.
        const cache = this.forecast;
        if (!cache || m.time - cache.at >= .10 || Math.hypot(landX - cache.x, landZ - cache.z) > .12) {
          const env = m.physEnv ? m.physEnv() : m.sk ? Y.Match.prototype.physEnv.call(m) : m.env;
          const path = Y.simulate3D(s, env);
          this.forecast = { at: m.time, x: landX, z: landZ,
            pts: Math.hypot(path.landX - landX, path.landZ - landZ) <= .28 ? path.pts : null };
        }
        samples = this.forecast.pts;
        elapsed = (m.time - this.forecast.at) * Y.courtFlightScale(m);
      }
      if (!samples || samples.length < 2) return null;
      const end = samples.length - 1, sZ = s.z || 0;
      let nearest = -1, best = .85 * .85;
      for (let i = 0; i <= end; i++) {
        const pt = samples[i];
        if (Math.abs(pt.t - elapsed) > .16) continue;
        const d = (pt.x - s.x) ** 2 + (pt.y - s.y) ** 2 + (pt.z - sZ) ** 2;
        if (d < best) { nearest = i; best = d; }
      }
      if (nearest < 0 || nearest === end) return null;
      const step = Math.max(1, Math.ceil((end - nearest) / 36)), route = [this.project(s.x, s.y, sZ)];
      for (let i = nearest + 1; i < end; i += step) {
        const pt = samples[i];
        route.push(this.project(pt.x, pt.y, pt.z));
      }
      route.push(this.project(landX, samples[end].y, landZ));
      return route;
    }
    flightPath(ctx, route, start = 0, end = route.length - 1) {
      ctx.beginPath();
      ctx.moveTo(route[start].x, route[start].y);
      for (let i = start + 1; i <= end; i++) ctx.lineTo(route[i].x, route[i].y);
    }
    clipFlight(ctx) {
      ctx.beginPath();
      ctx.rect(0, this.ballTop, this.r.W, this.r.H - this.ballTop);
      ctx.clip();
    }
    drawForecast(ctx, m) {
      const route = this.remainingFlight(m);
      if (!route) return;
      ctx.save();
      this.clipFlight(ctx);
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.setLineDash([4, 5]);
      this.flightPath(ctx, route);
      ctx.strokeStyle = '#121c2bb8'; ctx.lineWidth = 3.9; ctx.stroke();
      ctx.strokeStyle = '#ffda8c'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.restore();
    }
    drawFlight(ctx, m) {
      if (!this.trail.length) return;
      const s = m.shuttle, end = this.trail.length - 1;
      const route = this.trail.map(p => this.project(p.x, p.y, p.z));
      route.push(this.project(s.x, s.y, s.z));
      const color = s.fire ? '#ffae76' : ['smash', 'halfsmash', 'kill'].includes(s.shot) ? '#ffd79b' : '#dcfbff';
      ctx.save();
      this.clipFlight(ctx);
      ctx.lineJoin = ctx.lineCap = 'round';
      const stride = Math.max(1, Math.ceil(route.length / 14));
      for (let i = 0; i <= end; i += stride) {
        const j = Math.min(end + 1, i + stride);
        const age = clamp((m.time - this.trail[i].t) / trailLifetime, 0, 1);
        const u = i / Math.max(1, end);
        ctx.globalAlpha = lerp(.88, .12, age) * (.32 + .68 * u);
        this.flightPath(ctx, route, i, j);
        ctx.strokeStyle = '#14263699'; ctx.lineWidth = lerp(2.2, 4.0, u); ctx.stroke();
        ctx.strokeStyle = color; ctx.lineWidth = lerp(.9, 2.35, u); ctx.stroke();
      }
      ctx.restore();
    }
    miniCloseup(ctx,m,board,vision){
      const mini=(m.ents||[]).find(e=>e.k==='mini'&&(e.climb||e.strike?.style===3));
      if(!mini)return;
      const owner=m.players[mini.o],climb=mini.climb,hit=mini.strike;
      const x=climb?climb.toX:hit.x,y=climb?climb.toY+1.03:hit.y,z=climb?climb.toZ:hit.z;
      const peak=this.project(x,y,z);
      if(peak.y>this.ballTop+4||(peak.y>=12&&(peak.x<board.x||peak.x>board.x+board.w)))return;
      const {W,H}=this.r,h=clamp(H*.19,64,93),w=h*1.64;
      const left=clamp(board.side&&board.x<W/2?Math.max(W*.20,board.x+board.w+5):W*.20,8,W-w-8),top=this.ballTop+6;
      const k=h*.37,cx=left+w*.54,ground=Math.max(top+h-7,top+9+(mini.y+1.28)*k);
      const focusX=mini.x*.65+x*.35,focusZ=(mini.z||0)*.65+z*.35;
      const project=(wx,wy,wz)=>({x:cx+(wx-focusX)*owner.dir*k+(wz-focusZ)*k*.14,y:ground-wy*k,k});
      ctx.save();
      Y.rr(ctx,left,top,w,h,8);ctx.fillStyle='#172d31eb';ctx.fill();ctx.strokeStyle='#a3d98db8';ctx.lineWidth=1.25;ctx.stroke();ctx.clip();
      ctx.strokeStyle='#86be8d55';ctx.beginPath();ctx.moveTo(left+8,ground);ctx.lineTo(left+w-8,ground);ctx.stroke();
      const bow=climb&&m.ents.find(e=>e.k==='vineNet'&&e.o===mini.o);
      if(bow)Y.SkillFX.balanceCourt(ctx,bow,m,project,this.time);
      Y.SkillFX.miniGuard(ctx,mini,owner,project,this.time,false);
      const s=m.shuttle;
      if(s.live&&!vision.hidden&&(s.ctl?.miniId===mini.id||s.monkey===3)){
        const q=project(s.x,s.y,s.z||0),angle=Math.atan2(-s.vy,owner.dir*s.vx);
        if(!s.ctl)Y.SkillFX.miniWake(ctx,q.x,q.y,k,angle,this.time,3);
        ctx.fillStyle='#fff3ca';ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2,k*.085),0,TAU);ctx.fill();
      }
      ctx.fillStyle='#e7e5ba';ctx.font=Y.canvasFont(10, 'bold', 'sans-serif');ctx.textAlign='left';ctx.textBaseline='top';
      ctx.fillText(climb?'攀藤':'扣杀',left+7,top+5);ctx.restore();
    }
    device(ctx,e,m,bite){
      const p=this.project(e.x,e.y||0,e.z||0),color=Y.SKILLS[e.sid]?.color||(['pane','pool'].includes(e.k)?'#83ddff':e.k==='moon'?'#d0bcff':'#ffda83');
      if(e.k==='newskill'&&(e.sid==='weichui'||e.sid==='tailFx')){
        const q=m.players[e.o],strike=e.sid==='tailFx',turn=strike?Math.min(1,e.age/.27):0;
        let joint=[q.x,q.y+.92,q.z];
        for(let i=1;i<=7;i++){
          const u=i/7,a=-2.6+turn*3.8-u*1.45;
          const tip=[q.x+q.dir*Math.cos(a)*u*1.3,q.y+.92+.46*u*u+Math.sin(turn*Math.PI)*u*.42,q.z+q.dir*Math.sin(a)*u*1.35];
          this.line(ctx,joint,tip,'#8b643d',5-u*2);this.line(ctx,joint,tip,i%2?'#ffe4b0':'#d6a466',3-u);
          joint=tip;
        }
        const end=this.project(...joint);ctx.fillStyle='#f5d39a';ctx.beginPath();
        ctx.ellipse(end.x,end.y,end.k*.13,end.k*.072,-q.dir*.6,0,TAU);ctx.fill();
        return;
      }
      if(e.k==='fossilImpact'){
        const q=this.project(e.x+e.dx*.03,e.y+e.dy*.03,(e.z||0)+e.dz*.03);
        Y.SkillFX.fossilImpact(ctx,p.x,p.y,p.k,Math.atan2(q.y-p.y,q.x-p.x),e);return;
      }
      if(e.k==='surge'){
        const z=e.z||0,crest=e.x+.24*e.dir,h=1.05+.14*e.power;
        ctx.save();ctx.globalAlpha*=clamp(e.t/.25,0,1);
        const ridge=[];
        for(let i=0;i<=8;i++){
          const u=i/8,peak=h*(.15+.85*Math.sin(Math.PI*u)**.7);
          ridge.push([crest+.12*e.dir*Math.sin(u*9+e.age*7),peak,z+(u-.5)*1.9]);
        }
        const base=ridge.map(q=>[e.x-.65*e.dir,0,q[2]]).reverse();
        this.polygon(ctx,[...ridge,...base],'#4cc9ec9c');
        for(let i=1;i<ridge.length;i++)this.line(ctx,ridge[i-1],ridge[i],'#d8fffa',2);
        ctx.restore();return;
      }
      if(e.k==='wind'){
        const next=this.project(e.x+Math.sign(e.push),e.y,e.z||0);
        Y.SkillFX.windField(ctx,p,Math.atan2(next.y-p.y,next.x-p.x),e,this.time);return;
      }
      if(e.k==='whirl'){Y.SkillFX.windCast(ctx,e,m.players[e.o],(x,y,z)=>this.project(x,y,z));return;}
      if(e.k==='gust'){Y.SkillFX.windImpact(ctx,p,e);return;}
      if(e.k==='gale'){
        for(let i=0;i<4;i++){
          const x=Math.sign(e.w)*(-6+((this.time*3+i*3.2)%12)),z=(i-1.5)*1.15,y=.45+i*.45;
          this.line(ctx,[x,y,z],[x-.57*Math.sign(e.w),y+.05,z],'#ffdfa077',1.4);
        }return;
      }
      if(e.k==='foot'){
        Y.SkillFX.windFoot(ctx,p,m.players[e.o].dir,e.n>=1,this.time);
        if(e.n)this.label(ctx,'+18',p.x,p.y-8,10,'#ffdbaf');
        return;
      }
      if(e.k==='mini'){
        ctx.save();ctx.globalAlpha*=Y.serveDeviceOpacity(m,e);
        Y.SkillFX.miniGuard(ctx,e,m.players[e.o],(x,y,z)=>this.project(x,y,z),this.time);ctx.restore();return;
      }
      if(e.k==='spinImpact'||e.k==='cinnabarMark'){Y.SkillFX.impact(ctx,e,p.x,p.y,p.k);return;}
      if(e.k==='gateFlash'){
        const q=this.project(e.x+e.vx*.03,e.y+e.vy*.03,(e.z||0)+(e.vz||0)*.03);
        Y.SkillFX.gateBurst(ctx,p.x,p.y,p.k,e,Math.atan2(q.y-p.y,q.x-p.x));return;
      }
      if(e.k==='gate'){
        ctx.save();ctx.globalAlpha*=Y.serveDeviceOpacity(m,e);
        Y.SkillFX.gateArt(ctx,p,e,this.time);ctx.restore();return;
      }
      if(e.k==='moon'){
        const ctl=m.shuttle.ctl,orbit=ctl?.k==='orbit'&&ctl.o===e.o?ctl:null;
        const owner=m.players[e.o],project=(x,y,z=0)=>this.project(x,y,z);
        const center=orbit?project(orbit.cx,orbit.cy,orbit.cz):p;
        Y.SkillFX.moonArt(ctx,center,e,this.time,orbit,{project,spatial:true,charged:e.charged||owner.buff?.gravOn>0});
        const label=orbit?orbit.escape?'自动等角度':'再按沿切线 · '+Math.max(0,orbit.t).toFixed(1)+'秒':'过网入圈';
        const above=center.y-center.k*(orbit?.91:.61), top=(this.ballTop??12)+12;
        const labelY=above>=top?above:Math.max(top,center.y+center.k*.46);
        this.label(ctx,label,center.x,labelY,12,'#fff0a8');return;
      }
      if(e.k==='moonFlash'){
        const q=this.project(e.x+(e.vx||0)*.03,e.y+(e.vy||0)*.03,(e.z||0)+(e.vz||0)*.03);
        Y.SkillFX.moonBurst(ctx,p,e,Math.atan2(q.y-p.y,q.x-p.x));return;
      }
      if(Y.SkillFX.botanicalEntities.has(e.k)){
        const opacity=Y.serveDeviceOpacity(m,e);ctx.save();ctx.globalAlpha*=opacity;
        const range=Y.botanySpecies[e.recipe]?.radius;
        if(e.k==='specimen'&&range&&e.stage===2)this.ring(ctx,e.x,e.z,range,color,.40*opacity);
        if(e.k==='specimen'&&e.recipe==='gate'){
          this.ring(ctx,e.toX,e.toZ,range,color,.72);const end=this.project(e.toX,0,e.toZ);
          Y.SkillFX.plantArt(ctx,e,end.x,end.y,clamp(end.k,15,75)*.85,this.time+.25);
        }
        Y.SkillFX.plantWorld(ctx,e,(x,y,z)=>this.project(x,y,z),this.time,p.k,m.time,bite,false);ctx.restore();return;
      }
      if(e.k==='sketchFlash'){
        Y.SkillFX.sketchArt(ctx,e,(x,y,z)=>this.project(x,y,z));return;
      }
      if(['paperStage','paperCart','paperPuppet','paperBurst'].includes(e.k)){
        const opacity=Y.serveDeviceOpacity(m,e);ctx.save();ctx.globalAlpha*=opacity;
        if(e.k==='paperCart'&&e.rolling){this.line(ctx,[e.x,.035,e.z],[e.toX,.035,e.toZ],'#a9ceba88',1);this.ring(ctx,e.toX,e.toZ,.18,'#efd295',.75*opacity);}
        const dir=this.project(e.x+m.players[e.o].dir,e.y,e.z).x-p.x;
        Y.SkillFX.paperArt(ctx,e,p.x,p.y,p.k,Math.sign(dir)||m.players[e.o].dir,(x,y,z)=>this.project(x,y,z));ctx.restore();return;
      }
      if(e.k==='geometryPrep'||e.k==='guide'){
        const owner=m.players[e.o],q=this.project(owner.x+owner.dir*.6,owner.y+1.45,owner.z);
        ctx.save();ctx.strokeStyle='#ffcf76';ctx.lineWidth=1.7;ctx.setLineDash(e.k==='geometryPrep'?[4,4]:[]);ctx.beginPath();ctx.arc(q.x,q.y,clamp(q.k*.28,10,22),-2.8,.5);ctx.stroke();ctx.restore();
        this.label(ctx,e.k==='geometryPrep'?'自抛待接 '+Math.ceil(e.t)+'s':'稳拍 ×'+e.n,q.x,q.y-(e.k==='guide'&&m.ents.some(q=>q.k==='geometryPrep'&&q.o===e.o)?44:26),11,'#ffdf96');return;
      }
      if(e.k==='bow'){Y.CharacterArt?.butterfly(ctx,p.x,p.y,clamp(p.k*.17,5,11),this.time);return;}
      if(e.k==='newskill'&&Y.SkillFX?.officeSkill?.(e.sid)){
        const owner=m.players[e.o],q=this.project(owner.x,owner.y+2.05,owner.z);
        Y.SkillFX.officeReady(ctx,e,q.x,q.y,clamp(q.k/38,.72,1.15));
        const hand=this.project(owner.x+owner.dir*.35,owner.y+1.35,owner.z);
        Y.SkillFX.officeCast(ctx,e,hand.x,hand.y,clamp(q.k/38,.72,1.15),1);return;
      }
      if(e.k==='newskill'&&e.sid==='returnSeal'){
        const owner=m.players[e.o],q=this.project(owner.x+owner.dir*.5,owner.y+1.45,owner.z);
        Y.SkillFX?.officeSeal?.(ctx,q.x,q.y,clamp(q.k/38,.75,1.15),e.age,e.combo);return;
      }
      if(e.k==='teacherEcho'){const owner=m.players[e.o];this.player(ctx,{...owner,x:e.x,y:0,z:e.z||0,vx:e.vx,vz:e.vz,runPhase:e.runPhase,onGround:true,vy:0,swing:e.sw,buff:{},cnt:{},motion:{speed:e.vx*owner.dir,air:0,land:0,split:0},castPose3D:null,hitPose3D:null},m,'teacher');return;}
      if(e.k==='clone'){this.player(ctx,{...m.players[e.o],x:e.x,y:e.y,z:e.z,vx:0,vz:0,swing:e.sw},m,true);return;}
      if(e.k==='shadow'){ctx.save();ctx.globalAlpha=clamp(e.t/.8,0,1)*.38;this.player(ctx,{...m.players[e.o],x:e.x,y:e.y,z:e.z||0,vx:e.v||0,vz:e.vz||0,swing:null,cnt:{},buff:{}},m,true);ctx.restore();return;}
      if(['fake','dirty'].includes(e.k)){this.shuttle(ctx,{...e,live:true});return;}
      if(e.k==='wall'){
        const z=e.z||0,half=.72,fade=clamp(e.t/.25,0,1)*(e.used?.25:.8);
        ctx.save();ctx.globalAlpha=fade;
        if(e.v){this.polygon(ctx,[[e.x,0,z-half],[e.x,e.y1,z-half],[e.x,e.y1,z+half],[e.x,0,z+half]],'#cf6c2433','#ffd49c',2);for(let i=1;i<6;i++)this.line(ctx,[e.x,e.y1*i/6,z-half],[e.x,e.y1*i/6,z+half],'#ffca8277',1);}
        else{this.polygon(ctx,[[e.x0,e.y,z-half],[e.x1,e.y,z-half],[e.x1,e.y,z+half],[e.x0,e.y,z+half]],'#e5953433','#ffd49c',2);for(let i=1;i<5;i++){const x=e.x0+(e.x1-e.x0)*i/5;this.line(ctx,[x,e.y,z-half],[x,e.y,z+half],'#ffca8277',1);}}
        const q=this.project(e.x,e.v?e.y1+.2:e.y+.2,z);this.label(ctx,e.used?'余温':e.v?'锅台 · 后墙':'锅台 · 顶墙',q.x,q.y,11,'#ffcf8f');ctx.restore();return;
      }
      if(e.k==='bunFly'){
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(e.age*5);Y.SkillFX?.bunBody(ctx,clamp(p.k*.3,7,20));ctx.restore();return;
      }
      if(e.k==='wokArc'){
        ctx.save();ctx.setLineDash([5,5]);ctx.lineDashOffset=-this.time*25;ctx.strokeStyle='#ffae65';ctx.lineWidth=2;ctx.beginPath();
        (e.pts||[]).forEach((q,i,pts)=>{const at=this.project(q[0],q[1],(e.z||0)+((e.toZ||0)-(e.z||0))*i/(pts.length-1||1));if(i)ctx.lineTo(at.x,at.y);else ctx.moveTo(at.x,at.y);});ctx.stroke();ctx.restore();return;
      }
      if(e.k==='steam'||e.k==='crumbs'){
        ctx.save();ctx.globalAlpha=clamp(e.t/.6,0,1);ctx.strokeStyle='#fff0d4';ctx.fillStyle='#ffe3ad';ctx.lineWidth=2;
        for(let i=0;i<5;i++){const a=i*TAU/5,spread=(e.age||0)*p.k*.7,x=p.x+Math.cos(a)*spread,y=p.y+Math.sin(a)*spread-(e.age||0)*p.k*.25;ctx.beginPath();if(e.k==='steam'){ctx.moveTo(x,y);ctx.quadraticCurveTo(x-5,y-6,x+2,y-12);ctx.stroke();}else{ctx.ellipse(x,y,3,2,a,0,TAU);ctx.fill();}}
        ctx.restore();return;
      }
      if(e.k==='pool'){
        // 3D 潮来（沧澜）：深浅透视潮汐水池 + 焦散流光波纹 + 涌动白沫潮线
        const owner=m.players[e.o],H=m.halfOf(e.o),sd=owner.side,a=sd*.1,b=sd*H,fade=clamp((e.t||1)/.55,0,1)*clamp((e.age||1)/.3,0,1);
        const p0=this.project(a,.025,-2.59),p1=this.project(b,.025,2.59);
        const wg=ctx.createLinearGradient(p0.x,p0.y,p1.x,p1.y);
        wg.addColorStop(0,'rgba(92,216,255,0.34)');wg.addColorStop(.5,'rgba(36,152,236,0.40)');wg.addColorStop(1,'rgba(18,92,196,0.46)');
        ctx.save();ctx.globalAlpha*=fade;
        this.polygon(ctx,[[a,.025,-2.59],[a,.025,2.59],[b,.025,2.59],[b,.025,-2.59]],wg,'rgba(175,238,255,0.68)',1.5);
        for(let i=0;i<7;i++){
          const u=(this.time*.18+i/7)%1,xx=sd*(.35+u*(H-.7)),zz=-2.1+((i*1.37)%4.2);
          this.line(ctx,[xx-.32,.028,zz],[xx+.32,.028,zz+.14],`rgba(220,250,255,${.48*Math.sin(u*Math.PI)})`,1.5);
        }
        for(const ex of [a+sd*.08,b-sd*.08]){
          let prev;for(let j=0;j<=12;j++){const zz=-2.5+j/12*5,cur=[ex+sd*Math.sin(j*1.6+this.time*4)*.07,.029,zz];if(prev)this.line(ctx,prev,cur,'rgba(225,250,255,0.72)',1.6);prev=cur;}
        }
        for(let i=0;i<3;i++)this.ring(ctx,sd*(1.2+i*1.8),Math.sin(i*5+this.time*.4)*1.4,.28+(this.time*.32+i*.33)%1,'#b5f0ff',.38,.029);
        const mid=this.project(sd*H*.5,.32,0);this.label(ctx,'潮来 '+Math.ceil(e.t)+'s · ×'+(e.n??2),mid.x,mid.y,10,'#aeeeff');
        ctx.restore();return;
      }
      if(e.k==='chips'){Y.MarketArt.betChips(ctx,p.x,p.y+p.k*.28,p.k,e);return;}
      if(e.k==='packet'){
        const fall=clamp((e.age+(e.fallPause||0))/(e.fall||.45),0,1),q=this.project(e.x,(1-fall*fall)*3.4+.07,e.z||0);
        this.ring(ctx,e.x,e.z||0,.32,'#ffcf81',fall*.70);
        ctx.save();ctx.globalAlpha*=clamp(e.t/.35,0,1);ctx.translate(q.x,q.y);
        ctx.rotate(Math.sin(this.time*8+(e.ph||0))*.42*(1-fall)-.12);ctx.scale(1,1-.40*fall);
        Y.MarketArt.envelope(ctx,clamp(q.k*.26,8,28));ctx.restore();return;
      }
      if(['cone','peel','quake','newskill'].includes(e.k)){
        this.ring(ctx,e.x,e.z||0,e.k==='pool'?1.25:.65,color,.55);
        if(e.k==='peel'){ctx.strokeStyle='#ffdb56';ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.x,p.y-4,p.k*.13,0,Math.PI);ctx.stroke();return;}
        if(e.k==='newskill'&&e.sid==='jibei'){
          const h=e.height||0,z=e.z||0;
          for(let i=-3;i<=3;i++){const x=e.x+i*.31;this.line(ctx,[x,0,z-.7],[x,h,z-.7],'#d9b77a',5);this.line(ctx,[x,0,z+.7],[x,h,z+.7],'#e9ca90',4);}
          this.polygon(ctx,[[e.x-1.15,h,z-.9],[e.x-1.15,h,z+.9],[e.x+1.15,h,z+.9],[e.x+1.15,h,z-.9]],'#c5a269dd','#fff0c3',2);
          const top=this.project(e.x,h+.3,z);this.label(ctx,(e.raised?'高台':'降台')+' '+e.t.toFixed(1)+'s',top.x,top.y-10,12,color);return;
        }
        if(e.k==='newskill'&&e.sid==='yimo'){
          const q=m.players[e.o],h=q.y+1.3,beat=Math.sin(this.time*9),span=e.boost?1.7:1.4;
          for(const side of[-1,1]){
            this.polygon(ctx,[[q.x,h,q.z],[q.x-.3*q.dir,h+.45,q.z+side*.55],[q.x-.15*q.dir,h+beat*.2,q.z+side*span],[q.x-.55*q.dir,h-.15,q.z+side*.6]],'#d59c47bb','#ffe3a7',2);
            for(let i=0;i<8;i++){const z=q.z+side*(.45+i*.13);this.polygon(ctx,[[q.x-.15*q.dir,h+.2,z],[q.x-.8*q.dir,h-.22,z+side*.12],[q.x-.35*q.dir,h+.2,z+side*.1]],i%2?'#f6d491':'#c98b3c','#f8dd9e',1);}
          }
          const top=this.project(q.x,q.y+2.6,q.z);this.label(ctx,(e.boost?'化石猎航':'猎航')+' ◆×'+e.n+' '+e.t.toFixed(1)+'s',top.x,top.y,12,'#ffe3a7');return;
        }
        if(e.k==='newskill'&&e.sid==='splitBurst'){ctx.save();ctx.globalAlpha=.32;this.line(ctx,[e.from,.035,e.fromZ||0],[e.to,.035,e.toZ||0],'#8ce7d0',3);ctx.restore();return;}
        if(e.k==='newskill'&&e.sid==='bianpai'){
          const q=m.players[e.o],a=this.project(q.x+q.dir*.3,q.y+1.3,q.z+.2),b=this.project(q.x+q.dir*1.1,q.y+(e.mode>0?1.9:.9),q.z+.2);
          ctx.save();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(a.x+(b.x-a.x)*1.2,a.y-12,b.x,b.y);ctx.stroke();for(let i=0;i<e.n;i++){ctx.fillStyle=color;ctx.beginPath();ctx.arc(a.x+i*6,a.y+10,2,0,TAU);ctx.fill();}ctx.restore();return;
        }
        if(e.k==='newskill'&&['dianbu','curveFx','jieli_jump'].includes(e.sid))return;
        if(e.k==='cone'){this.polygon(ctx,[[e.x-.16,0,(e.z||0)-.15],[e.x,.6,e.z||0],[e.x+.16,0,(e.z||0)+.15]],'#ffac62','#fff1c0');return;}
      }
      if(['ribbon','pole','yoyo','vine'].includes(e.k)){const owner=m.players[e.o],start=e.k==='vine'?[e.x,e.y,e.z]:[owner.x,owner.y+1.45,owner.z],end=e.k==='vine'?[owner.x,owner.y+1.8,owner.z]:[e.x,e.y,e.z];this.line(ctx,start,end,e.k==='ribbon'?'#ff98bf':'#a9ddce',e.k==='ribbon'?3:2);}
      if(e.k==='spin')return; // The character renderer owns the double-ended racket.
      if(['pole','yoyo'].includes(e.k)){ctx.strokeStyle=e.k==='pole'?'#a6ffde':'#b5e6ff';ctx.fillStyle='#b5ffe318';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x,p.y,p.k*.19,p.k*.26,Math.sin(this.time*8)*.3,0,TAU);ctx.fill();ctx.stroke();for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(p.x+i*p.k*.08,p.y-p.k*.21);ctx.lineTo(p.x+i*p.k*.08,p.y+p.k*.21);ctx.stroke();}}
      if(e.k==='newskill'&&Y.SkillFX?.filmSkill?.(e.sid)){
        const owner=m.players[e.o],q=this.project(owner.x,owner.y+2.18,owner.z);
        Y.SkillFX.filmReady(ctx,e,q.x,q.y,clamp(q.k/38,.72,1.16));return;
      }
      if(e.k==='newskill'&&['dianbu','jieli_jump','splitBurst','curveFx','bianpai'].includes(e.sid)){const owner=m.players[e.o];for(let i=0;i<3;i++)this.ring(ctx,owner.x-i*(owner.vx||0)*.025,owner.z-i*(owner.vz||0)*.025,.55+i*.12,color,.35-i*.08,.05);}
      ctx.save();ctx.globalAlpha=clamp(e.t*2,0,.85)*Y.serveDeviceOpacity(m,e);
      if(['board','pane'].includes(e.k)){
        const size=.45;
        this.polygon(ctx,[[e.x,(e.y||1)-size,(e.z||0)-size],[e.x,(e.y||1)+size,(e.z||0)-size],[e.x,(e.y||1)+size,(e.z||0)+size],[e.x,(e.y||1)-size,(e.z||0)+size]],color+'33',color,2);
      }else{ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,clamp(p.k*.24,5,18),this.time,TAU+this.time);ctx.stroke();}
      const names={board:'反射板',pane:'冻结窗格',moon:'月亮',gate:'星门',pool:'潮水',appoint:'预约',mini:'小猴',cone:'标志桶',pole:'长拍',yoyo:'悠悠',ribbon:'红丝带',bunFly:'包子'};
      const name=Y.SKILLS[e.sid]?.short||names[e.k];if(name)this.label(ctx,name,p.x,p.y-p.k*.48,clamp(this.r.H*.017,10,14),color);
      ctx.restore();
    }
    drawMachine(ctx, p) {
      const { x, z } = p, channel = .31;
      const a = [x - .35, .07, z - channel], b = [x - .35, .07, z + channel];
      const c = [x - .35, .78, z + channel], d = [x - .35, .78, z - channel];
      this.ring(ctx, x, z, .46, '#9ddddd', .32);
      this.polygon(ctx, [a, b, c, d], '#273a4b', '#8dc8cc', 1.5);
      this.polygon(ctx, [d, c, [x + .33, .71, z + channel], [x + .33, .71, z - channel]], '#88a9ad', '#a9ccca', 1);
      this.polygon(ctx, [b, [x + .33, .07, z + channel], [x + .33, .71, z + channel], c], '#38737a', '#75a7a8', 1);
      const nozzle = this.project(x - .38, .52, z);
      ctx.fillStyle = '#101c29'; ctx.beginPath(); ctx.arc(nozzle.x, nozzle.y, nozzle.k * .18, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#91f1dd'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(nozzle.x, nozzle.y, nozzle.k * .125, 0, TAU); ctx.stroke();
      const label = this.project(x, 1.15, z);
      this.label(ctx, '发球机', label.x, Math.max(this.ballTop + 12, label.y), 11, '#c9ffef');
    }
    shotPreview(ctx, m, previews) {
      for (const { player, btn, aim } of previews || []) {
        const p = m.players[player], serve = m.phase === 'serve';
        if (!p || !['serve', 'rally'].includes(m.phase) || serve && m.server !== player) continue;
        const type = serve ? btn === 'drop' ? 'sserve' : 'lserve' : Y.strokeSelection(m,p,btn,m.shuttle,aim?.y ?? p.input3D?.move ?? 0,.8).type;
        const target = Y.courtShotTarget(p, type, m.shuttle.z || 0, m.halfOf(1 - player), p.input3D, serve, aim);
        const x = p.dir * target.x, z = target.z, color = btn === 'smash' ? '#ffbe77' : '#9df9dc';
        ctx.save(); ctx.setLineDash([4, 5]); this.line(ctx, [p.x, .03, p.z], [x, .03, z], color + 'b8', 1.5); ctx.restore();
        this.ring(ctx, x, z, .34, color, .98); this.ring(ctx, x, z, .58, color, .65);
        const at = this.project(x, .03, z), r = clamp(at.k * .22, 5, 9), y = at.y - r * 1.7;
        ctx.fillStyle = '#122633ea'; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(at.x, y - r); ctx.lineTo(at.x + r, y); ctx.lineTo(at.x, y + r); ctx.lineTo(at.x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(at.x, y, 1.8, 0, TAU); ctx.fill();
      }
    }
    drawServeStatus(ctx, m, o) {
      const power = Y.isMeterServer(m, m.server);
      if (m.phase !== 'serve' || (m.serving && !power) || o.noHud || !o.meterFor?.includes(m.server)) return;
      const p = m.players[m.server], q = this.project(p.x, p.y + (power ? 2.25 : 2.05), p.z);
      const meter = !Y.isPowerServer(m, m.server);
      if (!meter && !power && !p.market) return;
      const w = clamp(this.r.H * .26, 74, 110), inset = this.ballTop + (p.market ? 32 : 21), y = Math.max(q.y - 9, inset);
      const side = q.x < this.r.W / 2 ? -1 : 1, offset = q.y - 9 < inset ? side * (w / 2 + q.k * .55 + 8) : 0;
      const x = clamp(q.x + offset, w / 2 + 5, this.r.W - w / 2 - 5);
      if (power) this.r.drawServePower(ctx, x, y, w, 7, m.serving?.power ?? m.serveMeter(), !!m.serving);
      if (meter) {
        const mx = x - w / 2 + m.serveMeter() * w;
        ctx.save();
        ctx.fillStyle = 'rgba(6,17,30,0.92)'; Y.rr(ctx, x - w / 2 - 6, y - 8, w + 12, 18, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(232,196,122,0.45)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#1f3f52'; Y.rr(ctx, x - w / 2, y - 2.5, w, 6, 3); ctx.fill();
        const sg = ctx.createLinearGradient(x - w * .14, y, x + w * .14, y);
        sg.addColorStop(0, '#5be8b5'); sg.addColorStop(.5, '#a8ffe0'); sg.addColorStop(1, '#5be8b5');
        ctx.fillStyle = sg; Y.rr(ctx, x - w * .14, y - 2.5, w * .28, 6, 2.5); ctx.fill();
        ctx.fillStyle = '#ffffffcc'; ctx.fillRect(x - .6, y - 3.5, 1.2, 8);
        // 发光金色指针 + 顶部菱标
        ctx.fillStyle = '#ffda79'; ctx.fillRect(mx - 1.5, y - 5.5, 3, 12);
        ctx.beginPath(); ctx.moveTo(mx, y - 9); ctx.lineTo(mx + 3.2, y - 5.5); ctx.lineTo(mx - 3.2, y - 5.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      const label = power ? '力度' : o.serveLabel || '发球';
      if(p.market)Y.MarketArt.serveCaption(ctx,p,meter || power ? label : '',x,meter || power ? y-21 : y,11,8,this.r.W-8);
      else this.label(ctx, label, x, y - 18, 11, '#fff2cf');
    }
    /** 3D 局内全角色技能施放光环与升腾光带（严格避开隐身角色，不遮挡羽球飞行道） */
    drawCastEffects(ctx, m, dt) {
      if (!this.skillBursts?.length) return;
      for (const b of this.skillBursts) {
        b.t -= dt;
        if (b.t <= 0) continue;
        const p = m.players[b.p], sk = Y.SKILLS[b.id];
        if (!p || !sk || sk.stealth || Y.teacherAlpha?.(m, p, this.teacherViewer) === 0) continue;
        const u = clamp(1 - b.t / b.life, 0, 1), fade = (1 - u) * (1 - u), col = sk.color || '#ffd23f';
        const px = p.x, pz = p.z || 0;
        // 双层贴地扩波阵纹
        this.ring(ctx, px, pz, .38 + u * 1.15, col, fade * .85, .02);
        this.ring(ctx, px, pz, .22 + u * .65, '#fff9eb', fade * .62, .025);
        // 4 道环绕升腾光丝，强调 3D 空间纵深感
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, 2.6 * (1 - u));
        for (let i = 0; i < 4; i++) {
          const ang = i * Math.PI * .5 + u * 2.4, rad = .42 + u * .35;
          const rx = px + Math.cos(ang) * rad, rz = pz + Math.sin(ang) * rad;
          const y0 = Math.max(.02, p.y + u * .9), y1 = y0 + .45 * (1 - u * .5);
          const q0 = this.project(rx, y0, rz), q1 = this.project(rx, y1, rz);
          ctx.globalAlpha = fade * .68;
          ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
        }
        ctx.restore();
      }
      this.skillBursts = this.skillBursts.filter(f => f.t > 0);
    }
    draw(ctx,m,o,dt){
      const r = this.r, { W, H } = r;
      this.time += dt; r.time += dt;
      const shared = o.sharedCourt ?? !!(o.labels?.[0] && o.labels?.[1]);
      const wide = o.courtCamera === 'wide';
      this.teacherViewer=o.labels?.[0]&&o.labels?.[1]?null:r.mirror?1:0;r.teacherViewer=this.teacherViewer;
      this.practiceHud=!!o.practice;
      this.scoreRows = o.noHud || o.practice ? null : r.sideScoreRows(m,o);
      const hud = r.scoreboardLayout(true);
      this.ballTop = o.noHud || hud.side ? Math.max(12,r.hostViewport?.top || 0) : hud.y+hud.h+6;
      this.flightHeader = !o.noHud && hud.side ? (r.hudHeaderAvoid?.() || []) : [];
      const menu = r.hostViewport?.nativeMenu;
      if (!o.noHud && hud.side && menu) this.flightHeader=this.flightHeader.concat({x:menu.left,y:menu.top,w:menu.right-menu.left,h:menu.bottom-menu.top});
      this.setCamera(o.courtCamera === 'replay' ? 'replay' : shared ? wide ? 'sidelineWide' : 'sideline' : wide ? 'wide' : 'baseline');
      const key = [W, H, r.dpr, r.touch, r.venueId, r.mirror, r.quality, this.cameraName, this.ballTop].join(':');
      if (key !== this.key || !this.background) {
        this.key = key;
        this.fitCamera();
        this.panX=0; // Cache the fixed court once. Apply follow in projection space.
        this.background = r.layer(c => { this.backdrop(c); this.drawApron(c); this.scene(c); });
      }
      const s=m.shuttle,vision=Y.clubVisibility?.(m,o.practice?.tutorial?0:this.teacherViewer)||{};
      const visible = !vision.hidden && !s.hide && !(s.veil > 0);
      const decoys = (m.ents || []).filter(e => e.k === 'fake' || e.k === 'dirty');
      const trackable = visible && !vision.ghost && !s.ctl && !m.pred?.hidden && !decoys.length;
      const source = Object.prototype.hasOwnProperty.call(m, 'players') && Object.getPrototypeOf(m)?.courtMode === '3d' ? Object.getPrototypeOf(m) : m;
      if (this.source !== source) { this.clearFlight(); this.source = source; }
      const local=m.players[r.mirror?1:0];
      const canFollow=!shared&&!o.fixedCamera&&this.cameraName!=='replay';
      const target=canFollow ? -clamp((local.z||0)*(r.mirror?-1:1)/Y.COURT3D.moveLimit,-1,1)*Math.min(W*.018,16) : 0;
      this.panX=canFollow ? lerp(this.panX,target,1-Math.exp(-5*dt)) : 0;
      this.trackFlight(m, trackable);
      const hintFor = (owner, x) => Number.isFinite(x) && o.landHint?.some(i => owner !== i && m.players[i]?.side * x > 0);
      const hintOwner=s.tossSkill==='xingmen'&&s.selfToss>=0?-1:s.lastHitter;
      const showForecast = trackable && s.live && m.phase === 'rally' && hintFor(hintOwner, m.pred?.landX);
      ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
      ctx.drawImage(this.background,this.panX,0,W,H);
      if(Math.abs(this.panX)>.001){
        const left=this.panX>0,bg=this.background;
        ctx.drawImage(bg,left?0:bg.width-1,0,1,bg.height,left?0:W+this.panX,0,Math.abs(this.panX)+.5,H);
      }
      Y.SkillFX.sketchStill(r,m,o,this);
      ctx.save();
      const me=r.mirror?1:0;
      const project=(x,y,z=0)=>this.project(x,y,z);
      for(const preview of o.skillAims||[]){
        const p=m.players[preview.player],id=preview.id;if(!p||preview.cancelled||!id)continue;
        if(Y.positionedSkills.has(id)){
          Y.SkillFX.positionGhost(ctx,Y.skillPlacementPreview(m,p,id,preview.aim||undefined),p,m,project,this.time,true,this.ballTop+14);
        }else if(Y.SKILLS[id]?.portraitSkill){
          const a=Y.skillPreview(m,p,id,Y.skillVector(id,preview.aim)),q=project(a.mark.x,a.mark.y,a.mark.z||0);
          const color=a.good?'#b6fff4':'#ef8396';
          if(a.line){this.line(ctx,...a.line,color,2);this.ring(ctx,a.mark.x,a.mark.z,.22,color,.9,a.mark.y+.05);}
          this.label(ctx,a.label,q.x,q.y-8,12,color);
        }
      }
      for(const p of m.players)if(o.labels?.[p.idx]&&m.phase==='rally'&&visible&&!Y.teacherConcealed?.(m,p)){
        const radius=Y.courtReceiveRadius(m,p);
        this.ring(ctx,p.x,p.z,radius,'#d2f8e7',.24);
        if(!Y.courtContactPrompt(m,p))continue;
        const shade=p.shotQueue3D?'#ffdc8a':'#c4ffe2';
        this.ring(ctx,p.x,p.z,radius,shade,.82);
        // Mark the side to plant towards on the same floor plane as the shoes.
        // In deceptive rallies the original neutral ring gives no direction.
        if(o.landHint?.includes(p.idx) && trackable && !decoys.length){
          const dx=s.x-p.x,dz=s.z-p.z,d=Math.hypot(dx,dz);
          if(d>.18){
            const ux=dx/d,uz=dz/d;
            const tip=[p.x+(radius+.08)*ux,.025,p.z+(radius+.08)*uz];
            for(const sign of [-1,1])this.line(ctx,[p.x+(radius-.12)*ux-sign*.10*uz,.025,p.z+(radius-.12)*uz+sign*.10*ux],tip,shade,2);
          }
        }
      }
      if(visible&&!vision.ghost&&s.live&&!s.ctl&&!m.pred?.hidden){
        const marks=[{lx:m.pred?.landX,lz:m.pred?.landZ,ball:s},...decoys.map(e=>({lx:e.lx,lz:e.lz,ball:e}))];
        for(const {lx,lz,ball} of marks){
          if(!Number.isFinite(lx)||!Number.isFinite(lz))continue;
          const receiver=m.players[lx<0?0:1],height=ball.y-receiver.y;
          const ideal=receiver.shotQueue3D?.btn==='smash'?2.22:1.55;
          const window=clamp(1-Math.abs(height-ideal)/1.85,0,1)*(ball.vy>2?.48:1);
          const inside=Math.abs(lx)<=(m.halfOf?.(lx<0?0:1)??C.HALF)+C.LINE_TOL;
          const color=!inside||Math.abs(lz)>Y.COURT3D.halfWidth?'#ffc083':window>.73?'#ffed93':'#9afff1';
          const radius=clamp(13/this.project(lx,0,lz).k,.32,.63);
          this.ring(ctx,lx,lz,radius*1.32,'#132e39',.86);
          this.ring(ctx,lx,lz,radius*(.84-.56*window),color,.79+.21*window);
          this.ring(ctx,lx,lz,radius*1.24,inside&&Math.abs(lz)<=Y.COURT3D.halfWidth?'#6cf1ef':color,.70+.25*window);
        }
      }
      if(m.landMark&&['point','over','idle'].includes(m.phase))this.ring(ctx,m.landMark.x,m.landMark.z||0,.3+(m.time-m.landMark.t)*.12,m.landMark.inB?'#9effcd':'#ff7d7d',.8);
      r.drawGearTraits(ctx,m,'shoe',project);
      r.drawColumns(ctx, dt, project);
      this.footprints=(this.footprints||[]).filter(f=>(f.t-=dt)>0);
      for(const f of this.footprints)this.ring(ctx,f.x,f.z,.13+(1-f.t/.28)*.16,f.turn?'#ffdb9b':'#c6eadc',f.t/.28*.28);
      for(const p of m.players){
        if(Y.teacherConcealed?.(m,p))continue;
        const state=Y.staminaState(p),q=this.project(p.x,0,p.z);
        if(state.low||state.recovering){ctx.save();ctx.strokeStyle=state.color;ctx.globalAlpha=state.recovering?.55:.28;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(q.x,q.y,q.k*.46,q.k*.15,0,0,TAU*state.value/100);ctx.stroke();ctx.restore();}
      }
      Y.SkillFX?.clubCourt?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),true);
      const ribbon=overlay=>Y.SkillFX?.ribbonCourt?.(ctx,m,project,clamp(H/480,.75,1.2),overlay);
      ribbon(false);
      const groundEffect=e=>e.k==='iceSkid'||(e.k==='paperStage'||e.k==='specimen')||e.k==='pane'&&e.ground;
      Y.SkillFX.sketchShadow(ctx,m,o,project,true);
      for(const e of m.ents||[]){
        if(groundEffect(e))this.device(ctx,e,m);
        if(e.k==='siphonVine')Y.SkillFX.vineFootprint(ctx,e,project,true);
      }
      if (showForecast) this.drawForecast(ctx, m);
      if (visible && (s.live || s.held) && !vision.ghost && s.ctl?.k!=='botanyCup')this.shuttleShadow(ctx,s);
      this.drawFlight(ctx, m);
      const training = o.practice && m.practice && !m.tutorial && !m.sparring;
      const players = training ? [m.players[0]] : m.players;
      const objects=players.map(p=>({x:p.x,d:this.project(p.x,p.y,p.z).d,draw:()=>{
        if(p.buff?.rollForm>0){
          const q=this.project(p.x,p.y+.54,p.z);
          Y.SkillFX.plantArt(ctx,{k:'gardenForm',recipe:'roller'},q.x,q.y,q.k,this.time);
        }else this.player(ctx,p,m);
        if(p.buff&&Y.SkillFX?.prismStatus&&Y.teacherAlpha?.(m,p,this.teacherViewer)!==0){
          const q=this.project(p.x,p.y,p.z);Y.SkillFX.prismStatus(ctx,q.x,q.y,q.k,p.buff,m.time);
          if(m.phase==='rally')Y.SkillFX.jawStatus(ctx,q.x,q.y,q.k,p.buff,m.time);
        }
      }}));
      if (training) { const p = m.players[1]; objects.push({ x:p.x,d: this.project(p.x, 0, p.z).d, draw: () => this.drawMachine(ctx, p) }); }
      for(const p of m.players){const a=p.cnt?.club?.silhouette;if(a)objects.push({x:a.x,d:this.project(a.x,a.y,a.z).d,draw:()=>{ctx.save();ctx.globalAlpha=.4*clamp(a.t/.6,0,1);this.player(ctx,{...p,...a,swing:null,vx:0,vz:0},m,true);ctx.restore();}});}
      for(const e of m.ents||[])if(!groundEffect(e)){
        const bite=e.strikes&&Y.SkillFX.bitingTarget(m,e,this.teacherViewer);
        const pos=bite?bite.player:e;
        objects.push({x:pos.x,d:this.project(pos.x,pos.y||0,pos.z||0).d-(bite ? .001 : 0),draw:()=>this.device(ctx,e,m,bite)});
      }
      if (visible && (s.live || s.held)) objects.push({x:s.x,d:this.project(s.x,s.y,s.z).d,draw:()=>{
        ctx.save();if(vision.ghost)ctx.globalAlpha*=.24;this.shuttle(ctx,s,1,m.time);ctx.restore();
      }});
      const nearSign=r.mirror?1:-1;
      objects.sort((a,b)=>b.d-a.d);
      for(const o of objects)if(o.x*nearSign<0)o.draw();
      this.net(ctx,m);
      for(const o of objects)if(o.x*nearSign>=0)o.draw();
      // A near-court player can hide the entire plant. Keep the interrupt window readable.
      for(const e of m.ents||[])if(e.k==='mouthFlower'&&(e.rooted||e.rootStart!=null)){
        const q=this.project(e.x,0,e.z||0),labelY=q.y-q.k*.94-9;
        let offset=0;
        for(const p of players){
          if(Y.teacherAlpha?.(m,p,this.teacherViewer)===0)continue;
          const foot=this.project(p.x,p.y,p.z),head=this.project(p.x,p.y+2.1,p.z);
          if(labelY<head.y-7||labelY>foot.y+7)continue;
          const clearance=foot.k*.43+clamp(q.k*1.35,57,88)/2+4;
          if(Math.abs(q.x-foot.x)<clearance){
            offset=foot.x-q.x+(q.x<foot.x?-1:1)*clearance;break;
          }
        }
        Y.SkillFX.rootGauge(ctx,e,q.x,q.y,q.k,offset);
      }
      ribbon(true);
      this.shotPreview(ctx, m, o.shotAims);
      Y.SkillFX.moonLanding(ctx,m,o,project);
      for(const p of players)if(Y.teacherAlpha?.(m,p,this.teacherViewer)!==0)this.resources(ctx,p,m,o);
      for(const p of m.players)if(Y.teacherAlpha?.(m,p,this.teacherViewer)!==0){const q=this.project(p.x,p.y+2.8,p.z);Y.SkillFX?.cookPlayer?.(ctx,p,q.x,q.y,clamp(q.k/42,.7,1));}
      Y.SkillFX?.teacherCourt?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),this.teacherViewer,clamp(H/480,.75,1.2));
      Y.SkillFX?.schoolCourt?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),clamp(H/480,.75,1.2));
      Y.SkillFX?.swallowCourt?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),clamp(H/480,.75,1.2));
      if(m.skillsOn)for(const p of m.players){
        if(Y.teacherAlpha?.(m,p,this.teacherViewer)===0)continue;
        const q=this.project(p.x,p.y+2.35,p.z),shadow=p.cnt?.club?.silhouette;
        Y.SkillFX?.clubPlayer?.(ctx,p,q.x,Math.max(r.H*.15,q.y),clamp(q.k/42,.7,1.05),m.time,this.teacherViewer);
        if(shadow)Y.SkillFX?.clubRecall?.(ctx,shadow,project);
      }
      if(!vision.hidden)Y.SkillFX?.cookBall?.(ctx,s,(x,y,z)=>this.project(x,y,z),this.time);
      Y.SkillFX?.clubBall?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),vision);
      Y.SkillFX?.clubInkSplash?.(ctx,m,(x,y,z)=>this.project(x,y,z||0));
      Y.SkillFX?.clubTiming?.(ctx,m,(x,y,z)=>this.project(x,y,z||0),o.labels?.[0]&&o.labels?.[1]?null:me);
      for(const p of m.players){const d=p.cnt?.club?.decoy;if(d){ctx.save();ctx.globalAlpha*=clamp(d.t/.13,0,1);this.shuttle(ctx,d);ctx.restore();}}
      if(!vision.hidden)Y.SkillFX?.filmBall?.(ctx,m,(x,y,z)=>{const q=this.project(x,y,z);return{...q,y:Math.max(q.y,this.ballTop)};},clamp(H/480,.8,1.2));
      for(const f of this.fx){
        f.t-=dt;const u=clamp(1-f.t/f.life,0,1),p=this.project(f.x,f.y,f.z),color=f.strained?'#ffb794':f.perfect?'#ffe6a2':f.power?'#ffd087':'#e8ffff';
        const size=clamp(p.k/65,.45,1.15)*(f.soft?.65:1);
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(size,size);ctx.translate(-p.x,-p.y);ctx.globalAlpha=(1-u)**1.45;ctx.strokeStyle=color;ctx.lineWidth=f.power?3.2:f.perfect?2.2:1.5;
        ctx.beginPath();ctx.arc(p.x,p.y,3+u*(f.power?38:f.perfect?26:19),0,TAU);ctx.stroke();
        if(f.power||f.perfect){
          ctx.globalAlpha=(1-u)**1.8*.85;ctx.strokeStyle='#fffdf2';ctx.lineWidth=1.4;
          ctx.beginPath();ctx.arc(p.x,p.y,2+u*(f.power?20:14),0,TAU);ctx.stroke();
          // 锐利十字击球星芒
          const sr=(f.power?22:14)*(1-u*.55);
          ctx.beginPath();ctx.moveTo(p.x-sr,p.y);ctx.lineTo(p.x+sr,p.y);ctx.moveTo(p.x,p.y-sr);ctx.lineTo(p.x,p.y+sr);ctx.stroke();
        }
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(0,(f.power?8:6.5)*(1-u)),0,TAU);ctx.fill();
        if(f.high||f.rocket){
          const speed=Math.hypot(f.vx,f.vy,f.vz)||1;
          const length=(.38+.95*f.extension)*(1+u),tip=this.project(f.x+f.vx/speed*length,f.y+f.vy/speed*length,f.z+f.vz/speed*length);
          ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(tip.y-p.y,tip.x-p.x));
          const jet=Math.hypot(tip.x-p.x,tip.y-p.y),width=(2+2.8*f.extension)*(1-u);
          ctx.fillStyle='#fff4ce';ctx.beginPath();ctx.moveTo(-width,0);ctx.lineTo(0,-width);ctx.lineTo(jet,0);ctx.lineTo(0,width);ctx.closePath();ctx.fill();
          ctx.strokeStyle=f.rocket?'#96e8ff':'#ffac53';ctx.lineWidth=1.3;
          ctx.beginPath();ctx.ellipse(0,0,3+u*12,6+u*(16+9*f.extension),0,0,TAU);ctx.stroke();ctx.restore();
        }

        if(!f.soft&&!f.strained)for(let i=0;i<(r.quality?8:4);i++){const a=i/8*TAU+(f.seed||0),rad=u*(f.power?58:30);ctx.beginPath();ctx.moveTo(p.x+Math.cos(a)*rad*.52,p.y+Math.sin(a)*rad*.52);ctx.lineTo(p.x+Math.cos(a)*rad,p.y+Math.sin(a)*rad);ctx.stroke();}ctx.restore();
      }this.fx=this.fx.filter(f=>f.t>0);
      this.drawCastEffects(ctx,m,dt);
      r.drawParts(ctx,dt,project);
      r.drawGearTraits(ctx,m,'racket',project);
      if(r.prismBursts?.length){
        for(const b of r.prismBursts){b.t+=dt;const q=this.project(b.x,b.y,b.z||0);Y.SkillFX?.prismTrigger?.(ctx,q.x,q.y,q.k,b.t/b.life,b.color);}
        r.prismBursts=r.prismBursts.filter(b=>b.t<b.life);
      }
      r.drawEmotes(ctx, m, dt, project);
      r.drawTexts(ctx, dt, project);
      this.netPulse=Math.max(0,this.netPulse-dt);
      for(const n of this.notices){n.t-=dt;const p=m.players[n.p];if(Y.teacherAlpha?.(m,p,this.teacherViewer)===0)continue;const q=this.project(p.x,p.y+2.35,p.z);ctx.save();ctx.globalAlpha=clamp(n.t*3,0,1);this.label(ctx,n.text,q.x,Math.max(H*.17,q.y)-(1.25-n.t)*12,clamp(H*.022,11,17),n.color);ctx.restore();}this.notices=this.notices.filter(n=>n.t>0);
      ctx.restore();
      r.drawHitNotices(ctx, m, o, vision, project);
      // Compact status rail, deliberately outside the flight corridor.
      if(vision.glare>0){
        const side=vision.glareSide,net=this.project(0,Y.C.NET_H,0).y;
        const near=side?(r.mirror?-side:side)<0:false;
        const clip=side?(near?[0,net,W,H-net]:[0,0,W,net]):null;
        Y.SkillFX.prismGlare(ctx,vision.glare,W,H,clip);
      }
      Y.SkillFX.sketchLabels(ctx,m,project);
      Y.SkillFX?.clubScreen?.(ctx,m,o.labels?.[0]&&o.labels?.[1]?null:r.mirror?1:0,W,H);
      Y.SkillFX?.gateTimers(r,ctx,m,project);
      const fs=clamp(H*.022,11,17);
      const left=m.players[me]?.passive==='suxieben'?W-Math.max(118,W*.125)-18:clamp(W*.025,16,42);
      const top=hud.side && left<hud.x+hud.w && left+Math.max(106,W*.125)>hud.x ? Math.max(H*.35,hud.y+hud.h+8) : H*.35;
      if(!r.touch){
      const tw=Math.max(106,W*.125),th=fs*4.25,skin=r.hudTheme();
      ctx.save();
      ctx.fillStyle=skin?.panelBot||'rgba(7,19,38,0.84)';Y.rr(ctx,left,top,tw,th,r.uiTheme?5:10);ctx.fill();
      ctx.strokeStyle=skin?.line||'rgba(155,212,235,0.28)';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=skin?.gold||'#ffd46a';ctx.fillRect(left,top+4,3,th-8);
      ctx.restore();
      this.label(ctx,'3D · 纵深对战',left+12,top+fs*1.1,fs,skin?.gold||'#ffd46a','left');this.label(ctx,`${m.rally||0} 拍回合`,left+12,top+fs*2.4,fs*.85,skin?.sub||'#c9e2ed','left');if(this.lastSpeed)this.label(ctx,Math.round(this.lastSpeed*3.6)+' km/h · '+(this.lastShot||''),left+12,top+fs*3.5,fs*.62,'#89b3c6','left');
      }
      if(!o.noHud){
        if(o.practice)r.drawPracticeHUD(ctx,o.practice,m,o);else r.drawScoreboard(ctx,m,o,hud);
        if(!r.touch&&!o.externalControls&&m.players[me]?.kit){
          const p=m.players[me],y=top+fs*5.5;
          this.label(ctx,'能量 '+Math.round(p.energy||0),left+12,y,fs*.8,'#ffe19a','left');
          p.kit.act.forEach((id,i)=>{
            const sk=Y.SKILLS[id];if(!sk)return;
            const yy=y+fs*(1.6+i*1.9),state=Y.skillState(m,p,id),ready=Y.skillFollowUpAvailable(m,p,id,state);
            const recipe=id==='luchao'&&Y.botanyButtonRecipe(m,p),cost=Y.skillEnergyCost(p,id);
            ctx.save();if(!state.active&&!state.canAct&&(p.energy||0)<cost)ctx.globalAlpha=.4;
            if(sk.portraitSkill&&state.canAct)Y.SkillFX.sketchReady(ctx,id,left+18,yy,fs*.61);
            else Y.SkillIcons?.draw(ctx,recipe?.species||id,left+18,yy,fs*.9,recipe?.color||sk.color);
            if(ready||id==='xingyin'&&state.recast){const sweep=id==='xingyin'?state.ratio:1;ctx.beginPath();ctx.arc(left+18,yy,fs*.65,-Math.PI/2,-Math.PI/2+TAU*sweep);ctx.strokeStyle='#ffd442';ctx.lineWidth=2;ctx.stroke();}
            this.label(ctx,(i?'O':'I')+'  '+(recipe?.name||sk.short),left+32,yy,fs*.85,sk.color,'left');ctx.restore();
            this.label(ctx,state.active||sk.portraitSkill?state.label:state.canAct?'就绪':cost+' 能量',left+12,yy+fs*.85,fs*.62,'#9bbccc','left');
          });
        }
      }
      if(!o.noHud)this.miniCloseup(ctx,m,hud,vision);
      this.drawServeStatus(ctx, m, o);
      // Reuse the established banners, fonts, colors and audiovisual event hooks.
      if(r.titleIntro)r.drawTitleIntro(ctx,dt);else r.drawBanner(ctx,dt);
      if(o.waitText){ctx.fillStyle='#071026d9';ctx.fillRect(0,H*.43,W,H*.13);this.label(ctx,o.waitText,W/2,H*.495,fs,'#ffda7d');}
      if(!r.touch&&!o.noHud&&!o.externalControls){ctx.fillStyle='#081525dc';Y.rr(ctx,W*.14,H-65,W*.72,58,10);ctx.fill();this.label(ctx,o.labels?.[1]&&o.labels?.[0]?'P1  WASD · F/G/H · R跳 · T/Y技能　|　P2  方向键 · , . / · Enter跳 · ; \'技能':'WASD / 方向键 移动　·　J 高远　K 吊球　L 跳杀　Space 起跳　I / O 技能',W/2,H-20,clamp(W*.011,10,14),'#c9dde3');this.label(ctx,'移动方向决定出球 · 触球时推杆打斜线 · 松杆打直线',W/2,H-47,clamp(W*.010,10,13),'#8eb7c8');}
    }
  }
  Y.CourtView3D=CourtView;
  Y.Renderer.prototype.spatialEvent=function(e,m,notice){if(!this.court3D)this.court3D=new CourtView(this);this.court3D.event(e,m,notice);};
  const old=Y.Renderer.prototype.draw;
  Y.Renderer.prototype.draw=function(m,o,dt){
    if(m?.courtMode!=='3d'){this.court3D=null;return old.call(this,m,o,dt);}
    const raw=o?.rawDt??dt;
    if(this.autoQuality!==false&&!o?.fixedCamera&&dt>0&&raw<.12&&!Y.platform.hidden()){this.frameAvg=this.frameAvg*.98+raw*.02;this.slowT=this.frameAvg>.028?(this.slowT||0)+raw:0;if(this.quality&&this.slowT>4){this.quality=0;this.slowT=0;this.resize();}}
    const view=this.court3D||(this.court3D=new CourtView(this));
    view.draw(this.ctx,this.interpolate(m,o?.alpha),o||{},dt);
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
