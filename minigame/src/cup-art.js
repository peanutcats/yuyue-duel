'use strict';

// Sculpted enamel & metallic vector awards. Shared across the invitation banner,
// series tabs, bracket finale, trophy cabinet and champion celebration.
const styles = {
  rookie: { venue: 'bamboo', dark: '#1f4e3f', mid: '#63b28c', light: '#dcf8d6', sheen: '#f4fff0', rim: '#9ee4b8', form: 0 },
  open: { venue: 'harbor', dark: '#1c4460', mid: '#78bdd8', light: '#e2f9ff', sheen: '#f4fdff', rim: '#86dcff', form: 1 },
  masters: { venue: 'aurora', dark: '#7c4b1a', mid: '#e5b052', light: '#fff2be', sheen: '#fffbe8', rim: '#ffcf76', form: 2 },
};

function polygon(g, points, fill, stroke, lineWidth = 1) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lineWidth; g.stroke(); }
}

function trophy(ui, id, cx, cy, size, lit = true) {
  const g = ui.g, s = styles[id] || styles.masters;
  const light = lit ? s.light : '#a6bac8';
  const sheen = lit ? s.sheen : '#c6d6e2';
  const mid = lit ? s.mid : '#61798b';
  const dark = lit ? s.dark : '#2b4152';
  const fine = size >= 34;

  g.save();
  g.translate(cx, cy);
  g.scale(size / 100, size / 100);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const metal = ui.grad(-28, -22, 30, 14, [
    [0, dark], [.16, mid], [.36, sheen], [.48, light], [.62, mid], [.84, dark], [1, mid],
  ]);
  const rimGrad = ui.grad(-30, -29, 30, -29, [
    [0, mid], [.28, sheen], [.55, light], [.82, mid], [1, dark],
  ]);

  // Sculpted twin handles with recessed bevel highlights
  for (const dir of [-1, 1]) {
    g.save();
    g.scale(dir, 1);
    g.beginPath();
    g.moveTo(17, -23);
    g.bezierCurveTo(37, -27, 42, -16, 36, -5);
    g.bezierCurveTo(31, 3, 23, 5, 14, 3);
    g.lineWidth = 6.2;
    g.strokeStyle = dark;
    g.stroke();
    g.lineWidth = 4.2;
    g.strokeStyle = mid;
    g.stroke();
    g.lineWidth = 1.25;
    g.strokeStyle = light;
    g.stroke();
    g.restore();
  }

  // Open series aerodynamic twin-layered wings behind the bowl
  if (s.form === 1) {
    for (const dir of [-1, 1]) {
      g.save();
      g.scale(dir, 1);
      polygon(g, [[22, -14], [43, -34], [38, -20], [26, -6]], metal, light, 1);
      if (fine) {
        polygon(g, [[24, -6], [38, -16], [33, -7], [22, 1]], mid, light, .85);
      }
      g.restore();
    }
  }

  // Rookie series delicate laurel sprig arcs cradling the lower bowl
  if (s.form === 0 && fine) {
    for (const dir of [-1, 1]) {
      g.save();
      g.scale(dir, 1);
      g.strokeStyle = ui.alpha(light, .65);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(10, 14);
      g.quadraticCurveTo(23, 9, 27, -4);
      g.stroke();
      for (const [lx, ly, rot] of [[17, 10, -.5], [22, 5, -.8], [26, -1, -1.1]]) {
        g.save();
        g.translate(lx, ly);
        g.rotate(rot);
        g.fillStyle = ui.alpha(light, .82);
        g.beginPath();
        g.ellipse(0, 0, 3.6, 1.5, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.restore();
    }
  }

  // Chalice bowl with sculpted curve and recessed inner rim
  const rim = s.form === 0 ? 24 : s.form === 1 ? 27.5 : 29.5;
  g.beginPath();
  g.moveTo(-rim, -28);
  g.lineTo(rim, -28);
  g.bezierCurveTo(rim - 1, -11, 20, 4, 7.5, 11.5);
  g.lineTo(-7.5, 11.5);
  g.bezierCurveTo(-20, 4, -rim + 1, -11, -rim, -28);
  g.closePath();
  g.fillStyle = metal;
  g.fill();
  g.strokeStyle = light;
  g.lineWidth = 1.1;
  g.stroke();

  // Inner recessed bowl opening (top ellipse depth)
  g.beginPath();
  g.ellipse(0, -28, rim, 3.2, 0, 0, Math.PI * 2);
  g.fillStyle = dark;
  g.fill();
  g.strokeStyle = rimGrad;
  g.lineWidth = 2.2;
  g.stroke();

  // Faceted metallic highlights & shadow contour on the bowl
  g.save();
  g.beginPath();
  g.moveTo(-rim + 1, -26);
  g.lineTo(rim - 1, -26);
  g.bezierCurveTo(rim - 2, -11, 19, 3, 6.5, 10.5);
  g.lineTo(-6.5, 10.5);
  g.bezierCurveTo(-19, 3, -rim + 2, -11, -rim + 1, -26);
  g.closePath();
  g.clip();
  polygon(g, [[-rim + 3, -26], [-rim + 10.5, -26], [-9, 10], [-16, 4]], ui.alpha(sheen, .52));
  polygon(g, [[-rim + 12.5, -26], [-rim + 15.5, -26], [-5.5, 10], [-7.5, 10]], ui.alpha(sheen, .26));
  polygon(g, [[4, -26], [rim - 2, -26], [17, 4], [6, 10]], ui.alpha(dark, .44));
  // Subtle lower rim reflection curve
  if (fine) {
    g.strokeStyle = ui.alpha(light, .38);
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-rim + 4, -21);
    g.quadraticCurveTo(0, -17.5, rim - 4, -21);
    g.stroke();
  }
  g.restore();

  // Sculpted stem, collar bead and stepped museum base
  polygon(g, [[-5.5, 11], [5.5, 11], [4.2, 21], [11.5, 26], [14, 29], [-14, 29], [-11.5, 26], [-4.2, 21]], metal, ui.alpha(light, .65), .8);
  // Collar ring at the neck of the stem
  g.fillStyle = rimGrad;
  g.beginPath();
  g.ellipse(0, 13.5, 7.6, 2.3, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = dark;
  g.lineWidth = .7;
  g.stroke();

  // Upper plinth (deep enamel slate with engraved nameplate)
  polygon(g, [[-18, 28.5], [18, 28.5], [22, 34.5], [-22, 34.5]], '#1d3144', mid, 1);
  if (fine) {
    polygon(g, [[-11, 30.2], [11, 30.2], [12, 33], [-12, 33]], ui.alpha(light, lit ? .42 : .2), ui.alpha(light, .45), .6);
  }
  // Lower metallic plinth
  polygon(g, [[-23, 34.5], [23, 34.5], [26.5, 40.5], [-26.5, 40.5]], metal, ui.alpha(light, .75), .9);
  g.strokeStyle = sheen;
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-22, 35.1);
  g.lineTo(22, 35.1);
  g.stroke();

  // Masters imperial 3-plume feather crown
  if (s.form === 2) {
    polygon(g, [[-13.5, -29], [-17, -41.5], [-6.5, -35.5], [0, -48], [6.5, -35.5], [17, -41.5], [13.5, -29]], metal, sheen, 1.05);
    if (fine) {
      polygon(g, [[0, -45.5], [3.2, -33.5], [0, -29.8], [-3.2, -33.5]], ui.alpha(sheen, .75));
      for (const [jx, jy, jr] of [[0, -48.5, 2], [-17, -42, 1.5], [17, -42, 1.5]]) {
        g.fillStyle = sheen;
        g.beginPath();
        g.arc(jx, jy, jr, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // Center recessed emblem medallion
  if (fine) {
    g.fillStyle = ui.alpha(dark, .34);
    g.beginPath();
    g.arc(0, -10.5, 9.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = ui.alpha(light, .55);
    g.lineWidth = .9;
    g.stroke();
  }
  ui.icon(s.form === 0 ? 'steps' : s.form === 1 ? 'bolt' : 'star', 0, -10.5, fine ? 12 : 13, dark);
  g.restore();
}

function stadium(ui, venue, x, y, w, h, tone) {
  const g = ui.g;
  g.save();
  ui.bladePath(x, y, w, h, 5, 0);
  g.clip();
  ui.venuePreview(venue, x, y, w, h, 0);
  g.fillStyle = ui.grad(x, 0, x + w, 0, [[0, 'rgba(10,22,33,.96)'], [.38, 'rgba(12,27,40,.82)'], [.75, 'rgba(15,29,40,.17)'], [1, 'rgba(11,24,36,.33)']]);
  g.fillRect(x, y, w, h);
  g.fillStyle = ui.grad(0, y, 0, y + h, [[0, 'rgba(9,20,31,.16)'], [.56, 'rgba(9,20,31,.03)'], [1, 'rgba(7,18,28,.85)']]);
  g.fillRect(x, y, w, h);
  g.restore();
  ui.bladePath(x, y, w, h, 5, 0);
  g.strokeStyle = ui.alpha(tone, .38);
  g.lineWidth = 1;
  g.stroke();
  ui.rect(x + 5, y, Math.min(76, w * .2), 2, tone, 0);
}

module.exports = { styles, trophy, stadium };
