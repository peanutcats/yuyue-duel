'use strict';

// Custom brush skeletons for 羽跃对决, independent of platform CJK fonts.
const glyphs = [
  [
    [[3, 6], [16, 5], [15, 27, 13, 34], [9, 32]],
    [[4, 13], [9, 17]], [[10, 20], [2, 26]],
    [[22, 5], [37, 4], [36, 25, 32, 35], [26, 31]],
    [[23, 12], [29, 16]], [[31, 19], [21, 25]],
  ],
  [
    [[4, 6], [16, 5], [14, 14], [5, 15], [4, 6]],
    [[11, 16], [10, 30]], [[11, 21], [16, 20]], [[4, 21], [4, 30]],
    [[1, 33], [18, 28]],
    [[36, 3], [31, 8, 23, 10]], [[21, 15], [39, 14]],
    [[30, 10], [29, 26, 18, 34]], [[29, 19], [33, 29, 40, 33]],
  ],
  [
    [[3, 7], [17, 5], [15, 23, 1, 31]], [[5, 13], [11, 21, 17, 26]],
    [[20, 13], [40, 10]], [[32, 3], [33, 22, 30, 34], [25, 32]],
    [[22, 19], [26, 24]],
  ],
  [
    [[3, 7], [8, 12]], [[2, 30], [9, 21]],
    [[14, 9], [34, 7], [33, 17]], [[13, 18], [40, 17]],
    [[24, 2], [28, 23, 11, 34]], [[25, 19], [31, 29, 41, 34]],
  ],
];

function drawWordmark(g, x, y, scale) {
  g.save();
  g.translate(x, y); g.scale(scale, scale);
  g.transform(1, 0, -.14, 1, 4, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const foil = g.createLinearGradient(0, 3, 0, 37);
  foil.addColorStop(0, '#fff9e8');
  foil.addColorStop(.55, '#ffedb9');
  foil.addColorStop(1, '#f1b958');
  glyphs.forEach((strokes, i) => {
    g.save(); g.translate(i * 43, i === 2 ? .6 : 0);
    for (const points of strokes) {
      g.beginPath(); g.moveTo(...points[0]);
      for (const p of points.slice(1)) {
        if (p.length === 2) g.lineTo(...p);
        else g.quadraticCurveTo(...p);
      }
      g.lineWidth = 7.2; g.strokeStyle = '#102336'; g.stroke();
    }
    for (const points of strokes) {
      g.beginPath(); g.moveTo(...points[0]);
      for (const p of points.slice(1)) {
        if (p.length === 2) g.lineTo(...p);
        else g.quadraticCurveTo(...p);
      }
      g.lineWidth = 4.5; g.strokeStyle = foil; g.stroke();
    }
    g.restore();
  });
  g.beginPath(); g.moveTo(43, 42); g.quadraticCurveTo(100, 43, 173, 36);
  g.lineWidth = 1.65; g.strokeStyle = '#eaa35a'; g.stroke();
  g.restore();
}

module.exports = { drawWordmark };
