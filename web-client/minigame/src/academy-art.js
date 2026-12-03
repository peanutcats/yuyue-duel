'use strict';

const { colors: C } = require('./ui-theme');
const sky = '#92def0', gold = '#ffd489', coral = '#ffae9e', teal = '#9bdfca';
const tau = Math.PI * 2;
const clear = { from:[.24,.67,.76], to:[.91,.73], bow:1.55, color:sky };
const drop = { from:[.24,.67,1.14], to:[.62,.46], bow:.87, color:teal };
const smash = { from:[.34,.36,1.50], to:[.78,.26], bow:0, color:coral };
const incoming = { from:[.86,.64,.80], to:[.19,.48], bow:1.1, color:gold };
const shotStepColors = {
  shortServe:gold, longServe:sky, clear:sky, drop:teal, smash:coral,
  swipe:sky, short:teal, finish:coral,
};
const sketches = {
  move: {
    tracks:[[[.16,.60],[.41,.60]], [[.41,.60],[.41,.39],[.22,.39]]],
    marks:[[.16,.60],[.41,.60],[.22,.39]],
  },
  serve: {
    flights:[
      { from:[.35,.48,.52], to:[.65,.30], bow:1.00, color:gold },
      { from:[.35,.48,.42], to:[.89,.72], bow:1.58, color:sky },
    ],
  },
  shots: { flights:[clear,drop,smash] },
  return: { flights:[incoming], tracks:[[[.36,.31],[.23,.46]]], marks:[[.23,.46]] },
  timing: { flights:[incoming], contact:.73 },
  stamina: { marks:[[.28,.48]], lift:[.28,.48], meter:['体力',gold] },
  energy: {
    flights:[{ from:[.26,.48,.72], mid:[.57,.60,1.19], to:[.83,.22], color:sky }],
    marks:[[.26,.48]], meter:['能量',sky],
  },
  footwork: {
    flights:[drop], tracks:[[[.17,.50],[.32,.50],[.38,.31]]], marks:[[.38,.31]],
  },
  placement: {
    portals:[[.28,.65],[.69,.32]],
    flights:[{ from:[.14,.74,.86], to:[.28,.65,.64], bow:.02, color:sky },
      { from:[.69,.32,.64], to:[.9,.26], bow:.04, color:sky }],
  },
  rallyPlan: {
    flights:[clear,{...drop,to:[.61,.75]},{...smash,to:[.89,.26]}], marks:[[.34,.36]],
  },
  spatial: {
    tracks:[[[.18,.24],[.39,.24]],[[.39,.24],[.39,.76]]],
    marks:[[.39,.76]],
    flights:[{...clear,from:[.39,.76,.80],to:[.85,.20],bow:1.10,color:gold}],
  },
  receive: { flights:[incoming], tracks:[[[.35,.64],[.23,.46]]], marks:[[.23,.46]] },
  clear: { flights:[clear] },
  drop: { flights:[drop] },
  net: { flights:[{ from:[.42,.54,1.03], to:[.57,.42], bow:.73, color:teal }] },
  smash: { flights:[smash], lift:[.34,.36] },
  tactics: { flights:[clear,drop,smash] },
};

// Longitudinal position, court depth, and elevation on a single coaching diagram.
function project(u, v, height = 0) {
  return [20 + 354*u + (99 - 48*u)*v, 152 + 30*u - (84 + 10*u)*v - height*(47 - v*10)];
}

function trace(g, points) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
}

function stroke(g, points, color, width = 1) {
  trace(g, points);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function surface(g, points, fill) {
  trace(g, points);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function ellipse(g, x, y, rx, ry, angle = 0) {
  g.beginPath();
  g.ellipse(x,y,rx,ry,angle,0,tau);
}

function light(ui, x, y, w, h, cx, cy, r, color, strength) {
  const g = ui.g, fade = g.createRadialGradient(cx,cy,0,cx,cy,r);
  fade.addColorStop(0,ui.alpha(color,strength));
  fade.addColorStop(.54,ui.alpha(color,strength*.26));
  fade.addColorStop(1,ui.alpha(color,0));
  g.fillStyle = fade;
  g.fillRect(x,y,w,h);
}

// Screen-space floods make the diagram and character feel lit by the same arena.
function floodlight(ui, x, y, w, h, color) {
  const g = ui.g, beamX = x+w*.82, beamY = y+h*.10;
  light(ui,x,y,w,h,beamX,beamY,w*.51,color,.24);
  light(ui,x,y,w,h,x+w*.46,y+h*.69,w*.56,'#589aab',.29);
  const reach = Math.min(h*.63,w*.52);
  g.save();
  g.translate(beamX-reach*.38,beamY+reach*.62);
  g.rotate(.67);
  g.scale(.57,1);
  light(ui,-reach,-reach,reach*2,reach*2,0,0,reach,color,.14);
  g.restore();
  for (let i = 0; i < 5; i++) {
    ui.rect(beamX-12+i*5,beamY-1,2,2,ui.alpha(color,.55-i*.05),1);
  }
}

function drawCourt(ui) {
  const g = ui.g, corners = [[0,0],[1,0],[1,1],[0,1]].map(pt=>project(...pt));
  const [a,b,c,d] = corners, below = ([x,y],depth) => [x,y+depth];
  g.save();
  g.translate(224,142);
  g.rotate(.09);
  g.scale(1,.25);
  light(ui,-222,-222,444,444,0,0,222,'#669ead',.16);
  g.restore();
  const edge = ui.grad(14,151,408,186,[[0,'#12283a'],[.55,'#31566b'],[1,'#14293c']]);
  surface(g,[below(a,10),below(b,10),below(c,8),below(d,8)],'rgba(1,9,18,.55)');
  surface(g,[a,b,below(b,5),below(a,5)],edge);
  surface(g,[b,c,below(c,5),below(b,5)],'#142a3c');
  surface(g,corners,ui.grad(70,161,413,83,[[0,'#284c5b'],[.45,'#3c686f'],[1,'#243b52']]));
  for (const [u0,u1] of [[.08,.34],[.66,.92]]) {
    surface(g,[[u0,.13],[u1,.13],[u1,.87],[u0,.87]].map(pt=>project(...pt)),'rgba(156,216,211,.045)');
  }
  for (let i = 1; i < 11; i++) stroke(g,[project(0,i/11),project(1,i/11)],'rgba(182,224,226,.09)',.65);
  stroke(g,[...corners,corners[0]],'rgba(187,226,233,.66)',1.2);
  const paint = 'rgba(191,230,231,.44)';
  for (const v of [.13,.87]) stroke(g,[project(0,v),project(1,v)],paint,.9);
  for (const u of [.08,.34,.66,.92]) stroke(g,[project(u,0),project(u,1)],paint,.9);
  for (const [u0,u1] of [[0,.34],[.66,1]]) stroke(g,[project(u0,.5),project(u1,.5)],paint,.9);
  stroke(g,[a,b],'rgba(251,221,160,.68)',1.25);
  stroke(g,[project(.5,0),project(.5,1)],'rgba(8,26,36,.68)',3);
}

function drawNet(ui) {
  const g = ui.g;
  const near = project(.5,-.014,.94), far = project(.5,1.014,.94);
  const base = project(.5,-.014), back = project(.5,1.014);
  surface(g,[near,far,back,base],'rgba(14,30,45,.32)');
  for (let i = 0; i <= 15; i++) {
    stroke(g,[project(.5,i/15,.94),project(.5,i/15)],'rgba(185,224,232,.23)',.75);
  }
  for (const h of [.18,.36,.54,.72]) stroke(g,[project(.5,0,h),project(.5,1,h)],'rgba(185,224,232,.21)',.7);
  stroke(g,[near,far],'#b2d4dd',1.6);
  stroke(g,[base,near],'#89b2c8',2);
  stroke(g,[back,far],'#749bb1',1.8);
  ui.circle(...near,1.4,'#e8f8f8');
  ui.circle(...far,1.4,'#e8f8f8');
}

function target(ui, point, color, size, pulse = 0) {
  const g = ui.g, [x,y] = point;
  ellipse(g,x,y,size,size*.42,.09);
  g.fillStyle = ui.alpha(color,.16); g.fill();
  g.strokeStyle = ui.alpha(color,.8); g.lineWidth = 1.25; g.stroke();
  if (pulse > 0) {
    ellipse(g,x,y,size+pulse*8,size*.42+pulse*3,.09);
    g.strokeStyle = ui.alpha(color,(1-pulse)*.55); g.lineWidth = 1; g.stroke();
  }
  ui.circle(x,y,1.65,color);
}

function drawTrack(ui, points) {
  const g = ui.g, coords = points.map(pt=>project(...pt));
  const [x,y] = coords.at(-1), [ax,ay] = coords.at(-2), heading = Math.atan2(y-ay,x-ax);
  g.setLineDash([5,4]);
  stroke(g,coords,ui.alpha(sky,.9),2);
  g.setLineDash([]);
  g.save();
  g.translate(x,y);
  g.rotate(heading);
  surface(g,[[3,0],[-6,-4],[-4,0],[-6,4]],sky);
  g.restore();
}

function drawSteps(ui, tracks, phase) {
  const time = phase*tracks.length, index = Math.min(tracks.length-1,Math.floor(time));
  const track = tracks[index], t = Math.min(1,(time-index)*1.25);
  const pos = t*(track.length-1), at = Math.min(track.length-2,Math.floor(pos));
  const p = project(...track[at]), q = project(...track[at+1]), u = pos-at;
  const x = p[0]+(q[0]-p[0])*u, y = p[1]+(q[1]-p[1])*u;
  const g = ui.g;
  target(ui,[x,y],gold,10);
  g.save();
  g.translate(x,y-6); g.rotate(q[0]<p[0] ? -.78 : .78);
  ui.icon('steps',0,0,17,C.goldHi);
  g.restore();
}

function flightCurve({ from, to, mid, bow }) {
  const [x0,y0] = project(...from), [x1,y1] = project(...to);
  if (mid) {
    const [xm,ym] = project(...mid);
    return t => t < .48 ? [x0+(xm-x0)*t/.48,y0+(ym-y0)*t/.48]
      : [xm+(x1-xm)*(t-.48)/.52,ym+(y1-ym)*(t-.48)/.52];
  }
  return t => [x0+(x1-x0)*t,y0+(y1-y0)*t-Math.sin(t*Math.PI)*bow*35];
}

function flightPath(ui, flight, order) {
  const g = ui.g, point = flightCurve(flight), color = flight.color;
  const points = Array.from({length:25},(_,i)=>point(i/24));
  stroke(g,points,ui.alpha(color,.12),6);
  stroke(g,points,ui.alpha(color,.87),1.65);
  const pin = project(...flight.to);
  target(ui,pin,color,8);
  if (order != null) {
    const [x,y] = pin;
    stroke(g,[[x,y+4],[x,y+8]],ui.alpha(color,.7));
    ui.circle(x,y+12,6,'#102338',ui.alpha(color,.8),1.15);
    ui.text(order,x,y+12,8.8,color,850,'center');
  }
}

function drawFeather(ui, x, y, angle, size) {
  const g = ui.g;
  g.save(); g.translate(x,y); g.rotate(angle); g.scale(size,size);
  for (const offset of [-1,0,1]) {
    surface(g,[[1,1.7*offset],[-11,-2.3+offset*3.15],[-15,offset*3.15],[-11,2.3+offset*3.15]],offset ? '#a3d6e8' : '#f2fbff');
  }
  stroke(g,[[-3,-2.3],[-3,2.3]],'#5d8da8',1.4);
  ui.circle(.7,0,3.35,'#ffe9bb');
  g.restore();
}

function drawLift(ui, point, phase) {
  const g = ui.g, floor = project(...point), peak = project(...point,1.48);
  const [x,y] = floor, jump = Math.sin(phase*Math.PI), at = y + (peak[1]-y)*jump;
  g.setLineDash([3,4]); stroke(g,[floor,peak],ui.alpha(gold,.65),1.3); g.setLineDash([]);
  stroke(g,[[x-5,peak[1]+7],peak,[x+5,peak[1]+7]],gold,1.35);
  ui.circle(x,at,5.8,'#142c3d',gold,1.7);
}

function drawPortals(ui, portals, phase) {
  const g = ui.g;
  for (const [u,v] of portals) {
    const [x,y] = project(u,v,.57);
    light(ui,x-38,y-44,76,88,x,y,35,C.purple,.34);
    ellipse(g,x,y,11,30,.29);
    g.fillStyle = ui.alpha(C.purple,.1); g.fill();
    g.strokeStyle = C.purple; g.lineWidth = 2.1; g.stroke();
    ellipse(g,x,y,6+phase*2,25,.29);
    g.strokeStyle = sky; g.lineWidth = 1; g.stroke();
  }
}

function drawResource(ui, meter, phase) {
  const [label,color] = meter, t = phase < .32 ? phase/.32 : (1-phase)/.68;
  const value = label === '体力' ? .94-.40*t : .24+.60*t;
  ui.rect(27,16,128,28,'rgba(10,24,38,.92)',4,ui.alpha(color,.34));
  ui.text(label,37,30,12,C.text,750);
  for (let i = 0; i < 7; i++) {
    ui.rect(69+i*11,26,8,8,ui.alpha(color, i/7<value ? .92 : .16),1);
  }
}

function courtDiagram(ui, id, x, y, w, h, animated = true) {
  const g = ui.g, scene = sketches[id], phase = animated ? (ui.now*.36)%1 : .58;
  const s = Math.min(w/440,h/197);
  if (!scene || s <= 0) return;
  g.save();
  g.translate(x+(w-440*s)/2,y+(h-197*s)/2);
  g.scale(s,s);
  g.lineJoin = 'round'; g.lineCap = 'round';
  drawCourt(ui);
  for (const p of scene.marks || []) target(ui,project(...p),sky,11,animated ? phase : 0);
  for (const points of scene.tracks || []) drawTrack(ui,points);
  drawNet(ui);
  if (scene.tracks && animated) drawSteps(ui,scene.tracks,phase);
  if (scene.portals) drawPortals(ui,scene.portals,phase);
  if (scene.lift) drawLift(ui,scene.lift,phase);
  if (scene.meter) drawResource(ui,scene.meter,phase);
  const flights = scene.flights || [];
  const ordered = animated && flights.length > 1 && !scene.portals;
  flights.forEach((flight,i)=>flightPath(ui,flight,ordered ? i+1 : null));
  if (flights.length) {
    const cycle = animated ? (ui.now*.36)%flights.length : .58;
    const curve = flightCurve(flights[Math.floor(cycle)]);
    const u = .09+.84*(cycle%1), here = curve(u), [xn,yn] = curve(u+.006);
    drawFeather(ui,...here,Math.atan2(yn-here[1],xn-here[0]),1);
    if (scene.contact) {
      const [cx,cy] = curve(scene.contact);
      ui.circle(cx,cy,10+phase*4,ui.alpha(gold,.12),ui.alpha(gold,.56),1.25);
      ui.icon('spark',cx,cy,13,C.goldHi);
    }
  }
  g.restore();
}

module.exports = { courtDiagram, floodlight, light, shotStepColors };
