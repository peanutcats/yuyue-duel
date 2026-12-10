'use strict';

// 毛毛：会说话的羽毛球，也是新手教程的教练。
// 用同一套几何在课堂教练牌（约 35px）与教程主页（约 84px）两种尺寸下绘制；
// 大尺寸才补羽枝细纹、地面投影与高光，小尺寸保持轮廓干净不糊。

function spirit(g, x, y, size, time = 0, mood = 'ready') {
  const lift = Math.sin(time * 3.1) * 2;
  const detail = size >= 60;
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.translate(0, lift);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const ink = '#2c4a52';
  const oval = (cx, cy, rx, ry, color) => {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
  };
  // 落地投影：大尺寸才画，避免小尺寸下糊成一团
  if (detail) {
    g.save(); g.translate(0, 44 - lift); g.scale(1, .2);
    g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2);
    g.fillStyle = 'rgba(3,10,20,.32)'; g.fill(); g.restore();
  }

  // 五片羽叶：留出叶间空隙，轮廓才读得出「羽毛球」而不是一团白
  for (let i = -2; i <= 2; i++) {
    g.save();
    g.translate(i * 5.5, -2);
    g.rotate(i * .27);
    const high = -38 - Math.abs(i);
    g.beginPath(); g.moveTo(0, 4); g.lineTo(0, high + 5);
    g.strokeStyle = ink; g.lineWidth = 3.1; g.stroke();
    g.strokeStyle = '#e3dbad'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.moveTo(0, -12);
    g.quadraticCurveTo(-10, -21, -9, high + 7);
    g.quadraticCurveTo(-7, high + 2, 0, high);
    g.quadraticCurveTo(7, high + 2, 8, high + 7);
    g.quadraticCurveTo(10, -20, 0, -12); g.closePath();
    g.fillStyle = i % 2 ? '#dcecf2' : '#fff8e0'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = ink; g.stroke();
    g.beginPath(); g.moveTo(0, -13); g.quadraticCurveTo(-1, high * .56, 1, high + 4);
    g.strokeStyle = '#a6c9c1'; g.lineWidth = 1; g.stroke();
    if (detail) {
      g.beginPath();
      for (const y of [high + 15, high + 21]) {
        g.moveTo(-6, y - 5); g.lineTo(0, y); g.lineTo(6, y - 7);
      }
      g.strokeStyle = '#b4cfc0'; g.lineWidth = .8; g.stroke();
    }
    g.restore();
  }
  // 羽杆上的双道绑线
  for (const y of [-8, -5]) {
    g.beginPath(); g.moveTo(-19, y); g.quadraticCurveTo(0, y + 5, 19, y);
    g.strokeStyle = '#6e9989'; g.lineWidth = 1.5; g.stroke();
  }

  // 小手套：说话 / 开心时举得更高
  const raised = mood === 'happy' || mood === 'talk' ? 18 : 10;
  for (const side of [-1, 1]) {
    const tip = -raised + Math.sin(time * 5 + side) * 3 + (side < 0 ? 7 : 0);
    g.beginPath(); g.moveTo(side * 16, 12);
    g.quadraticCurveTo(side * 33, 17, side * 39, tip);
    g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#fcf0c5'; g.lineWidth = 2.7; g.stroke();
    oval(side * 40, tip, 5.2, 4.4, '#ffd98a');
    if (detail) oval(side * 40 - 1.4, tip - 1.4, 2, 1.5, 'rgba(255,255,255,.6)');
  }

  // 软木球头
  const face = g.createLinearGradient(0, 0, 0, 37);
  face.addColorStop(0, '#fff8dc'); face.addColorStop(1, '#ecc680');
  g.beginPath(); g.moveTo(-22, 2); g.quadraticCurveTo(0, -4, 22, 2);
  g.lineTo(20, 21); g.bezierCurveTo(16, 43, -17, 43, -21, 20);
  g.closePath(); g.fillStyle = face; g.fill();
  g.lineWidth = 2; g.strokeStyle = ink; g.stroke();
  if (detail) {
    // 球头左侧的柔光，让体积感出来
    g.save();
    g.beginPath(); g.moveTo(-22, 2); g.quadraticCurveTo(0, -4, 22, 2);
    g.lineTo(20, 21); g.bezierCurveTo(16, 43, -17, 43, -21, 20); g.closePath(); g.clip();
    g.beginPath(); g.ellipse(-13, 16, 9, 13, .25, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,.34)'; g.fill();
    g.restore();
  }
  // 绿色头带
  g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 4, 22, 0);
  g.lineTo(21, 8); g.quadraticCurveTo(0, 13, -21, 8); g.closePath();
  g.fillStyle = '#378579'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke();
  g.beginPath(); g.moveTo(-13, 4); g.quadraticCurveTo(0, 7, 13, 3);
  g.strokeStyle = '#c3e9ce'; g.stroke();
  // 朱红头巾结
  g.beginPath(); g.moveTo(16, 5); g.lineTo(29, 1); g.lineTo(25, 6); g.lineTo(28, 10);
  g.lineTo(16, 8); g.closePath(); g.fillStyle = '#d56c50'; g.fill();

  oval(-13, 24, 3.5, 2.1, '#e79c82'); oval(13, 24, 3.5, 2.1, '#e79c82');
  if (mood === 'happy') {
    g.beginPath();
    for (const eye of [-8, 8]) { g.moveTo(eye - 3, 21); g.quadraticCurveTo(eye, 14, eye + 3, 21); }
    g.strokeStyle = ink; g.lineWidth = 1.9; g.stroke();
  } else {
    for (const eye of [-8, 8]) oval(eye, 18.7, 2.15, time % 3.7 > 3.62 ? .65 : 3.3, ink);
    if (detail) for (const eye of [-8, 8]) oval(eye + .7, 17.4, .8, .9, 'rgba(255,255,255,.75)');
  }
  g.beginPath(); g.moveTo(-3, 25);
  g.quadraticCurveTo(0, mood === 'care' ? 22 : 30 + Math.sin(time * 11) * (mood === 'talk' ? 3 : 1), 4, 24.7);
  g.strokeStyle = ink; g.lineWidth = 1.7; g.stroke();
  // 开心时冒一颗小星，庆祝通关
  if (mood === 'happy' && detail) {
    const tw = .5 + .5 * Math.sin(time * 6);
    g.save(); g.translate(30, -30); g.rotate(time * .8);
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.4 : 6, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = `rgba(255,235,179,${.55 + tw * .45})`; g.fill(); g.restore();
  }
  g.restore();
}

module.exports = { spirit };
