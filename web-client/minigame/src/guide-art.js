'use strict';

// Draw 毛毛 at both the lesson desk and the in-court coaching size.
function spirit(g, x, y, size, time = 0, mood = 'ready') {
  const lift = Math.sin(time * 3.1) * 2;
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.translate(0, lift);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const ink = '#355456';
  const oval = (cx, cy, rx, ry, color) => {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
  };
  // The five vanes meet at the tape on the cork.
  for (let i = -2; i <= 2; i++) {
    g.save();
    g.translate(i * 6, -5);
    g.rotate(i * .27);
    const high = -38 + Math.abs(i) * 6;
    g.beginPath(); g.moveTo(-5, 4);
    g.quadraticCurveTo(-17, high + 10, -5, high);
    g.quadraticCurveTo(7, high - 4, 9, high + 9);
    g.quadraticCurveTo(12, -13, 5, 4); g.closePath();
    g.fillStyle = i % 2 ? '#e0eee4' : '#fff7dd'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = ink; g.stroke();
    g.beginPath(); g.moveTo(0, -2); g.quadraticCurveTo(-1, high * .56, 1, high + 7);
    g.strokeStyle = '#a6c9c1'; g.lineWidth = 1; g.stroke();
    g.restore();
  }

  // Expressive little flight gloves, attached to the shuttle's tape.
  const raised = mood === 'happy' || mood === 'talk' ? 18 : 10;
  for (const side of [-1, 1]) {
    const tip = -raised + Math.sin(time * 5 + side) * 3 + (side < 0 ? 7 : 0);
    g.beginPath(); g.moveTo(side * 16, 12);
    g.quadraticCurveTo(side * 33, 17, side * 39, tip);
    g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#fcf0c5'; g.lineWidth = 2.7; g.stroke();
    oval(side * 40, tip, 5.2, 4.4, '#ffdf92');
  }

  const face = g.createLinearGradient(0, 0, 0, 37);
  face.addColorStop(0, '#fff6d5'); face.addColorStop(1, '#eec987');
  g.beginPath(); g.moveTo(-22, 2); g.quadraticCurveTo(0, -4, 22, 2);
  g.lineTo(20, 21); g.bezierCurveTo(16, 43, -17, 43, -21, 20);
  g.closePath(); g.fillStyle = face; g.fill();
  g.lineWidth = 2; g.strokeStyle = ink; g.stroke();
  g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 4, 22, 0);
  g.lineTo(21, 8); g.quadraticCurveTo(0, 13, -21, 8); g.closePath();
  g.fillStyle = '#378579'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke();
  g.beginPath(); g.moveTo(-13, 4); g.quadraticCurveTo(0, 7, 13, 3);
  g.strokeStyle = '#c3e9ce'; g.stroke();

  oval(-13, 24, 3.5, 2.1, '#e79c82'); oval(13, 24, 3.5, 2.1, '#e79c82');
  if (mood === 'happy') {
    g.beginPath();
    for (const eye of [-8, 8]) { g.moveTo(eye - 3, 21); g.quadraticCurveTo(eye, 14, eye + 3, 21); }
    g.strokeStyle = ink; g.lineWidth = 1.9; g.stroke();
  } else {
    for (const eye of [-8, 8]) oval(eye, 18.7, 2.15, time % 3.7 > 3.62 ? .65 : 3.3, ink);
  }
  g.beginPath(); g.moveTo(-3, 25);
  g.quadraticCurveTo(0, mood === 'care' ? 22 : 30 + Math.sin(time * 11) * (mood === 'talk' ? 3 : 1), 4, 24.7);
  g.strokeStyle = ink; g.lineWidth = 1.7; g.stroke();
  g.restore();
}

module.exports = { spirit };
