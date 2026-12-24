// All 2D artwork is drawn at boot into one canvas atlas: posters, signs, decals, comic words, time pops.
import * as THREE from 'three';
import { CSS, RNG, TAU } from './core.js';
import { shared } from './gfx.js';
const S = 2048;
const cv = document.createElement('canvas');
cv.width = cv.height = S;
const cx = cv.getContext('2d', { willReadFrequently: false });
export const A = {};
let X = 0,
  Y = 0,
  H = 0;
export const ASPECT = {};
function reg(name, w, h, draw) {
  if (X + w + 4 > S) {
    X = 0;
    Y += H + 4;
    H = 0;
  }
  if (Y + h > S) {
    console.warn('atlas full', name);
    return;
  }
  cx.save();
  cx.beginPath();
  cx.rect(X, Y, w, h);
  cx.clip();
  cx.translate(X, Y);
  draw(cx, w, h);
  cx.restore();
  const p = 0.5;
  A[name] = [(X + p) / S, 1 - (Y + h - p) / S, (X + w - p) / S, 1 - (Y + p) / S];
  ASPECT[name] = w / h;
  X += w + 4;
  H = Math.max(H, h);
}
const txt = (c, s, x, y, size, fill, o = {}) => {
  c.save();
  c.translate(x, y);
  if (o.rot) c.rotate(o.rot);
  if (o.skew !== 0) c.transform(1, 0, -(o.skew ?? 0.18), 1, 0, 0);
  c.font = `${o.w || ''} ${size}px ${o.f || 'Anton'}`;
  c.textAlign = o.al || 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (o.max) {
    const m = c.measureText(s).width;
    if (m > o.max) c.scale(o.max / m, 1);
  }
  if (o.st) {
    c.lineWidth = o.lw || size * 0.16;
    c.strokeStyle = o.st;
    c.strokeText(s, 0, 0);
  }
  c.fillStyle = fill;
  c.fillText(s, 0, 0);
  c.restore();
};
const poly = (c, pts, f, st, lw) => {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  c.closePath();
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (st) {
    c.strokeStyle = st;
    c.lineWidth = lw || 4;
    c.lineJoin = 'round';
    c.stroke();
  }
};
const circ = (c, x, y, r, f, st, lw) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (st) {
    c.strokeStyle = st;
    c.lineWidth = lw || 4;
    c.stroke();
  }
};
const burst = (c, x, y, r1, r2, n, f, st, lw, j = 0, rng) => {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    const r = (i % 2 ? r2 : r1) * (1 + (rng ? rng.range(-j, j) : 0));
    p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  poly(c, p, f, st, lw);
};
const dots = (c, w, h, s, col, fn) => {
  c.fillStyle = col;
  for (let y = 0; y < h / s; y++)
    for (let x = 0; x < w / s; x++) {
      const r = fn(((x + (y % 2) * 0.5) * s) / w, (y * s) / h) * s * 0.55;
      if (r > 0.4) {
        c.beginPath();
        c.arc((x + (y % 2) * 0.5) * s, y * s, r, 0, TAU);
        c.fill();
      }
    }
};
export function thumb(c, x, y, s, fill, ink = CSS.ink) {
  // thumbs-up glyph
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-34, 6);
  c.lineTo(-14, 6);
  c.lineTo(-2, -20);
  c.lineTo(-4, -42);
  c.quadraticCurveTo(6, -52, 14, -40);
  c.lineTo(14, -14);
  c.lineTo(36, -14);
  c.quadraticCurveTo(46, -8, 38, 0);
  c.quadraticCurveTo(46, 8, 36, 14);
  c.quadraticCurveTo(42, 24, 31, 28);
  c.quadraticCurveTo(34, 40, 22, 42);
  c.lineTo(-10, 42);
  c.lineTo(-16, 38);
  c.lineTo(-34, 38);
  c.closePath();
  c.lineWidth = 13;
  c.strokeStyle = ink;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3.4;
  c.strokeStyle = ink;
  c.beginPath();
  c.moveTo(38, 0);
  c.lineTo(16, 0);
  c.moveTo(36, 14);
  c.lineTo(17, 14);
  c.moveTo(31, 28);
  c.lineTo(17, 28);
  c.moveTo(-15, 8);
  c.lineTo(-15, 37);
  c.stroke();
  c.restore();
}
function poster(c, w, h, i) {
  const r = new RNG(i * 77 + 5);
  const T = [
    ['NIGHT OF THE', 'LIVING FAX', 'IT KEEPS SENDING', CSS.teal, CSS.ink],
    ['ROLLER', 'GHOUL', 'EIGHT WHEELS. NO PULSE.', CSS.mag, CSS.violet],
    ['KARATE', 'TAX', 'HE WILL AUDIT YOUR FACE', '#E9833A', CSS.ink],
    ['SHARK', 'PARKING', 'LEVEL B3 IS FLOODED', '#2F63B8', CSS.white],
    ['THE LAST', 'PERM', 'HAIR TODAY. GONE TONIGHT.', CSS.violet, CSS.mag],
    ['MOM IS A', 'MISSILE', 'CURFEW IS MACH 3', '#C9484E', CSS.white],
    ['BEEPERS', 'IN SPACE', 'CALL HOME', '#17123A', CSS.teal],
    ['DISCO', 'LAWYER', 'OBJECTION, BABY', '#7E3FA6', CSS.white],
  ][i];
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, T[3]);
  g.addColorStop(1, T[4]);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const m = w / 2;
  dots(c, w, h, 9, 'rgba(20,16,31,.35)', (x, y) => Math.max(0, y - 0.35) * 0.9);
  const sun = (x, y, rad, col) => {
    circ(c, x, y, rad, col);
    c.fillStyle = T[4];
    for (let k = 0; k < 6; k++) c.fillRect(x - rad, y + rad * (0.1 + k * 0.16), rad * 2, 2 + k * 1.5);
  };
  if (i === 0) {
    poly(
      c,
      [
        [30, 120],
        [150, 105],
        [165, 170],
        [40, 180],
      ],
      CSS.white,
      CSS.ink,
      5,
    );
    poly(
      c,
      [
        [60, 115],
        [120, 60],
        [135, 108],
      ],
      '#CFC7E6',
      CSS.ink,
      4,
    );
    circ(c, 75, 145, 11, CSS.mag, CSS.ink, 4);
    circ(c, 125, 140, 11, CSS.mag, CSS.ink, 4);
    poly(
      c,
      [
        [60, 168],
        [140, 160],
        [150, 205],
        [138, 195],
        [126, 210],
        [112, 196],
        [98, 212],
        [84, 197],
        [66, 210],
      ],
      CSS.white,
      CSS.ink,
      4,
    );
  }
  if (i === 1) {
    sun(m, 120, 62, '#FF9E5E');
    circ(c, m, 108, 34, CSS.white, CSS.ink, 5);
    circ(c, m - 12, 104, 9, CSS.ink);
    circ(c, m + 12, 104, 9, CSS.ink);
    poly(
      c,
      [
        [m - 26, 128],
        [m + 26, 128],
        [m + 34, 176],
        [m + 14, 164],
        [m, 180],
        [m - 14, 164],
        [m - 34, 176],
      ],
      CSS.white,
      CSS.ink,
      5,
    );
    for (const k of [-18, 6, 22]) circ(c, m + k, 188, 8, CSS.teal, CSS.ink, 4);
  }
  if (i === 2) {
    burst(c, m, 125, 84, 48, 13, CSS.white, CSS.ink, 5, 0.1, r);
    poly(
      c,
      [
        [m - 52, 150],
        [m - 12, 88],
        [m + 10, 94],
        [m + 60, 74],
        [m + 66, 88],
        [m + 22, 118],
        [m + 26, 170],
        [m + 4, 172],
        [m - 4, 134],
        [m - 40, 168],
      ],
      CSS.ink,
    );
    circ(c, m - 6, 74, 15, CSS.ink);
    c.fillStyle = CSS.mag;
    c.fillRect(m - 24, 68, 38, 6);
  }
  if (i === 3) {
    poly(
      c,
      [
        [20, 190],
        [70, 80],
        [100, 62],
        [118, 110],
        [172, 190],
      ],
      '#8FA3C9',
      CSS.ink,
      6,
    );
    poly(
      c,
      [
        [62, 150],
        [96, 128],
        [136, 150],
        [124, 164],
        [114, 152],
        [102, 166],
        [90, 152],
        [76, 166],
      ],
      CSS.white,
      CSS.ink,
      4,
    );
    circ(c, 88, 104, 6, CSS.ink);
    c.fillStyle = CSS.white;
    for (let k = 0; k < 4; k++) c.fillRect(20 + k * 46, 194, 26, 8);
  }
  if (i === 4) {
    circ(c, m, 130, 34, '#F0B48C', CSS.ink, 5);
    for (let k = 0; k < 16; k++) {
      const a = Math.PI + (k / 15) * Math.PI;
      circ(c, m + Math.cos(a) * 42, 120 + Math.sin(a) * 44, 15, k % 2 ? '#E9833A' : '#C9601E', CSS.ink, 3);
    }
    c.fillStyle = CSS.ink;
    c.fillRect(m - 26, 122, 22, 10);
    c.fillRect(m + 4, 122, 22, 10);
    poly(
      c,
      [
        [m - 12, 150],
        [m + 12, 148],
        [m, 158],
      ],
      CSS.mag,
    );
  }
  if (i === 5) {
    c.save();
    c.translate(m, 122);
    c.rotate(0.6);
    poly(
      c,
      [
        [-18, 60],
        [-18, -30],
        [0, -66],
        [18, -30],
        [18, 60],
      ],
      CSS.white,
      CSS.ink,
      5,
    );
    poly(
      c,
      [
        [-18, 30],
        [-40, 66],
        [-18, 58],
      ],
      CSS.teal,
      CSS.ink,
      4,
    );
    poly(
      c,
      [
        [18, 30],
        [40, 66],
        [18, 58],
      ],
      CSS.teal,
      CSS.ink,
      4,
    );
    circ(c, 0, -14, 10, CSS.mag, CSS.ink, 4);
    poly(
      c,
      [
        [-12, 62],
        [0, 100],
        [12, 62],
      ],
      '#FF9E5E',
    );
    c.restore();
  }
  if (i === 6) {
    for (let k = 0; k < 40; k++) {
      c.fillStyle = r.chance(0.3) ? CSS.mag : CSS.white;
      c.fillRect(r.range(0, w), r.range(0, 180), 2, 2);
    }
    circ(c, m + 40, 74, 26, CSS.mag, CSS.ink, 4);
    c.save();
    c.translate(m - 8, 134);
    c.rotate(-0.3);
    poly(
      c,
      [
        [-34, -44],
        [34, -44],
        [34, 44],
        [-34, 44],
      ],
      '#4B4670',
      CSS.ink,
      5,
    );
    c.fillStyle = '#9FE8CF';
    c.fillRect(-25, -34, 50, 24);
    txt(c, '911', 0, -21, 20, CSS.ink, { skew: 0 });
    circ(c, -14, 14, 8, CSS.white, CSS.ink, 3);
    circ(c, 14, 14, 8, CSS.white, CSS.ink, 3);
    c.restore();
  }
  if (i === 7) {
    circ(c, m, 90, 46, '#CFC7E6', CSS.ink, 5);
    c.strokeStyle = CSS.ink;
    c.lineWidth = 2;
    for (let k = -3; k <= 3; k++) {
      c.beginPath();
      c.ellipse(m, 90, Math.abs(k) * 14 + 1, 46, 0, 0, TAU);
      c.moveTo(m - 44, 90 + k * 13);
      c.lineTo(m + 44, 90 + k * 13);
      c.stroke();
    }
    poly(
      c,
      [
        [m - 40, 210],
        [m - 22, 146],
        [m + 22, 146],
        [m + 40, 210],
      ],
      CSS.ink,
      CSS.mag,
      4,
    );
    poly(
      c,
      [
        [m - 8, 146],
        [m + 8, 146],
        [m, 196],
      ],
      CSS.mag,
    );
  }
  c.fillStyle = CSS.ink;
  c.fillRect(0, h - 66, w, 66);
  txt(c, T[0], m, h - 57 + 4, 19, CSS.white, { max: w - 16 });
  txt(c, T[1], m, h - 31, 34, i % 2 ? CSS.mag : '#6CE0D8', { max: w - 16 });
  txt(c, T[2], m, h - 8, 10, CSS.white, { f: 'Barlow Condensed', w: '700', skew: 0, max: w - 10 });
  c.strokeStyle = CSS.white;
  c.lineWidth = 6;
  c.strokeRect(3, 3, w - 6, h - 6);
  c.globalAlpha = 0.25;
  c.strokeStyle = CSS.white;
  c.lineWidth = 1.5;
  for (let k = 0; k < 3; k++) {
    const y = r.range(20, h);
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y + r.range(-14, 14));
    c.stroke();
  }
  c.globalAlpha = 1;
}
function neon(c, w, h, s, col, o = {}) {
  if (o.panel) {
    c.fillStyle = o.panel;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = col;
    c.lineWidth = 6;
    c.strokeRect(8, 8, w - 16, h - 16);
  }
  c.save();
  if (o.panel) {
    c.shadowColor = col;
    c.shadowBlur = 18;
  }
  txt(c, s, w / 2, h / 2 + 3, o.size || h * 0.62, o.fill || CSS.white, {
    st: o.panel ? col : CSS.ink,
    lw: h * 0.1,
    max: w - 34,
    skew: o.skew,
  });
  c.restore();
}
function word(c, w, h, s, f, b) {
  const r = new RNG(s.length * 91 + s.charCodeAt(0));
  burst(c, w / 2, h / 2, w * 0.47, w * 0.33, 14, b, CSS.ink, 7, 0.12, r);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(-0.12);
  txt(c, s, 0, 4, h * 0.42, f, { st: CSS.ink, lw: 15, max: w * 0.74 });
  c.restore();
}
function pop(c, w, h, s, col, up) {
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(-0.05);
  if (up) {
    thumb(c, -w * 0.33, 2, 1.12, col);
    txt(c, s, w * 0.13, 4, 76, col, { st: CSS.ink, lw: 17, max: w * 0.6 });
  } else txt(c, s, 0, 4, 84, col, { st: CSS.ink, lw: 17, max: w * 0.9 });
  c.restore();
}
export function screenArt(c, w, h, i) {
  c.fillStyle = '#0d1420';
  c.fillRect(0, 0, w, h);
  if (i === 0) {
    ['#F3F0E6', '#C9B458', '#1FA7A0', '#3E9E56', '#FF2E88', '#B23A48', '#33307A'].forEach((k, j) => {
      c.fillStyle = k;
      c.fillRect((j * w) / 7, 0, w / 7 + 1, h * 0.72);
    });
    c.fillStyle = CSS.ink;
    c.fillRect(0, h * 0.72, w, h);
    txt(c, 'STAND BY', w / 2, h * 0.86, h * 0.2, CSS.white, { skew: 0 });
  }
  if (i === 1) {
    c.fillStyle = CSS.violet;
    c.fillRect(0, 0, w, h);
    c.beginPath();
    c.ellipse(w / 2, h / 2, w * 0.4, h * 0.28, 0, 0, TAU);
    c.fillStyle = CSS.white;
    c.fill();
    circ(c, w / 2, h / 2, h * 0.22, CSS.teal);
    circ(c, w / 2, h / 2, h * 0.1, CSS.ink);
  }
  if (i === 2) {
    c.strokeStyle = '#59f0c8';
    c.lineWidth = 4;
    c.beginPath();
    for (let x = 0; x < w; x++) {
      const t = ((x / w) * 3) % 1;
      const y = h / 2 - (t > 0.4 && t < 0.5 ? Math.sin((t - 0.4) * 62) * h * 0.36 : 0);
      x ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  }
  if (i === 3) {
    c.fillStyle = CSS.mag;
    c.fillRect(0, 0, w, h);
    txt(c, 'HA HA', w / 2, h * 0.34, h * 0.36, CSS.white, { st: CSS.ink });
    txt(c, 'HA!', w / 2, h * 0.74, h * 0.4, CSS.white, { st: CSS.ink });
  }
  if (i === 4) {
    for (let y = 0; y < h; y += 3)
      for (let x = 0; x < w; x += 3) {
        const v = (Math.random() * 200) | 0;
        c.fillStyle = `rgb(${v},${v},${v + 25})`;
        c.fillRect(x, y, 3, 3);
      }
  }
  if (i === 5) {
    c.fillStyle = CSS.teal;
    c.fillRect(0, 0, w, h);
    txt(c, 'SALE', w / 2, h * 0.5, h * 0.6, CSS.white, { st: CSS.ink });
  }
  if (i === 6) {
    c.fillStyle = '#12203a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#59f0c8';
    const r = new RNG(9);
    for (let y = 6; y < h; y += 8) c.fillRect(6, y, r.range(0.2, 0.9) * w, 4);
  }
  if (i === 7) {
    c.fillStyle = '#C9484E';
    c.fillRect(0, 0, w, h);
    txt(c, 'LIVE', w / 2, h / 2, h * 0.62, CSS.white, { st: CSS.ink });
  }
}
export function cutoutArt(c, w, h) {
  // cardboard game-show host
  const m = w / 2;
  c.lineJoin = 'round';
  const sh = [
    [m - 46, 24],
    [m + 46, 24],
    [m + 58, 88],
    [m + 34, 128],
    [m + 92, 158],
    [m + 100, 330],
    [m + 64, 334],
    [m + 62, h - 8],
    [m - 62, h - 8],
    [m - 64, 334],
    [m - 100, 330],
    [m - 92, 158],
    [m - 34, 128],
    [m - 58, 88],
  ];
  poly(c, sh, CSS.white, CSS.white, 20);
  poly(c, sh, CSS.white, CSS.ink, 7);
  poly(
    c,
    [
      [m - 86, 162],
      [m - 26, 134],
      [m + 26, 134],
      [m + 86, 162],
      [m + 92, 322],
      [m + 58, 324],
      [m + 56, 350],
      [m - 56, 350],
      [m - 58, 324],
      [m - 92, 322],
    ],
    '#3D8E8A',
    CSS.ink,
    5,
  );
  poly(
    c,
    [
      [m - 54, 350],
      [m + 54, 350],
      [m + 52, h - 14],
      [m + 6, h - 14],
      [m, 390],
      [m - 6, h - 14],
      [m - 52, h - 14],
    ],
    CSS.violet,
    CSS.ink,
    5,
  );
  poly(
    c,
    [
      [m - 24, 134],
      [m + 24, 134],
      [m, 230],
    ],
    CSS.white,
    CSS.ink,
    4,
  );
  poly(
    c,
    [
      [m - 26, 134],
      [m - 44, 176],
      [m - 2, 250],
    ],
    '#2A6B70',
    CSS.ink,
    4,
  );
  poly(
    c,
    [
      [m + 26, 134],
      [m + 44, 176],
      [m + 2, 250],
    ],
    '#2A6B70',
    CSS.ink,
    4,
  );
  poly(
    c,
    [
      [m - 18, 142],
      [m, 152],
      [m - 18, 164],
    ],
    CSS.mag,
    CSS.ink,
    3,
  );
  poly(
    c,
    [
      [m + 18, 142],
      [m, 152],
      [m + 18, 164],
    ],
    CSS.mag,
    CSS.ink,
    3,
  );
  poly(
    c,
    [
      [m - 40, 52],
      [m + 40, 52],
      [m + 38, 96],
      [m + 20, 124],
      [m - 20, 124],
      [m - 38, 96],
    ],
    '#F0B48C',
    CSS.ink,
    5,
  );
  poly(
    c,
    [
      [m - 46, 64],
      [m - 50, 26],
      [m - 10, 12],
      [m + 46, 22],
      [m + 46, 62],
      [m + 34, 44],
      [m - 28, 46],
    ],
    '#6B3B22',
    CSS.ink,
    5,
  );
  circ(c, m - 16, 74, 6, CSS.ink);
  circ(c, m + 16, 74, 6, CSS.ink);
  poly(
    c,
    [
      [m - 24, 90],
      [m + 24, 90],
      [m + 14, 110],
      [m - 14, 110],
    ],
    CSS.white,
    CSS.ink,
    4,
  );
  c.fillStyle = CSS.ink;
  for (let k = -2; k < 3; k++) c.fillRect(m + k * 8, 91, 2, 16);
  circ(c, m, 250, 30, null, CSS.mag, 6);
  circ(c, m, 250, 14, CSS.mag);
  txt(c, 'YOU COULD BE', m, 296, 17, CSS.white, { st: CSS.ink, lw: 5, max: 110 });
  txt(c, 'DEAD!', m, 322, 32, CSS.white, { st: CSS.ink, lw: 8 });
}
export function buildAtlas() {
  for (let i = 0; i < 8; i++) reg('poster' + i, 192, 272, (c, w, h) => poster(c, w, h, i));
  reg('cutout', 256, 512, cutoutArt);
  const W = [
    ['BAM!', CSS.white, CSS.mag],
    ['KRAK!', CSS.white, CSS.teal],
    ['WHAM!', CSS.white, '#E9833A'],
    ['CRASH!', CSS.ink, CSS.white],
    ['ZAP!', CSS.white, CSS.teal],
    ['SLICE!', CSS.white, CSS.mag],
    ['BOOM!', CSS.white, '#E9833A'],
    ['SPLAT!', CSS.white, CSS.mag],
    ['CLANG!', CSS.ink, '#CFC7E6'],
    ['KA-CHUNK', CSS.white, CSS.violet],
    ['SHRED!', CSS.white, CSS.violet],
    ['BOOT!', CSS.white, '#E9833A'],
  ];
  for (const [s, f, b] of W) reg('w_' + s, 256, 160, (c, w, h) => word(c, w, h, s, f, b));
  for (const [k, s] of [
    ['+2', '+2 SEC'],
    ['+3', '+3 SEC'],
    ['+4', '+4 SEC'],
    ['+5', '+5 SEC'],
    ['+.5', '+0.5'],
  ])
    reg('t' + k, 340, 130, (c, w, h) => pop(c, w, h, s, CSS.acid, true));
  for (const [k, s] of [
    ['-1', '-1 SEC'],
    ['-2', '-2 SEC'],
    ['-3', '-3 SEC'],
  ])
    reg('t' + k, 280, 130, (c, w, h) => pop(c, w, h, s, CSS.red, false));
  const N = [
    ['lobby', 'CHANNEL 86', CSS.mag, '#1b1238'],
    ['onair', 'ON AIR', '#FF5A8A', '#2a0f26'],
    ['ramen', 'HOT NOODLE', CSS.teal, '#0f2030'],
    ['tapes', 'TAPE WORLD', CSS.mag, '#1b1238'],
    ['hair', 'BIG HAIR', '#B78BFF', '#1b1238'],
    ['video', 'VIDEO ZONE', CSS.teal, '#0f2030'],
    ['pizza', 'PIZZA 2000', '#FF9E5E', '#2a1422'],
    ['shoes', 'SHOE JAIL', CSS.mag, '#1b1238'],
    ['exit', 'EXIT', '#6CE0D8', '#0f2030'],
    ['floor', 'KEEP MOVING', CSS.white, '#2b1e4f'],
    ['cool', 'COOLANT', CSS.mag, '#1b1238'],
    ['core', 'CORE 07', CSS.teal, '#0f2030'],
    ['tower', 'STAY TUNED', CSS.mag, '#1b1238'],
    ['applause', 'APPLAUSE', CSS.white, '#5a1238'],
  ];
  for (const [k, s, col, p] of N) reg('n_' + k, 256, 88, (c, w, h) => neon(c, w, h, s, col, { panel: p }));
  reg('tape', 512, 44, (c, w, h) => {
    c.fillStyle = CSS.white;
    c.fillRect(0, 0, w, h);
    c.fillStyle = CSS.ink;
    for (let x = -40; x < w; x += 256) {
      poly(
        c,
        [
          [x, h],
          [x + 24, 0],
          [x + 44, 0],
          [x + 20, h],
        ],
        CSS.ink,
      );
    }
    txt(c, 'DEAD END', 128 + 16, h / 2 + 2, 30, CSS.ink);
    txt(c, 'DEAD END', 384 + 16, h / 2 + 2, 30, CSS.ink);
  });
  reg('vend0', 176, 320, (c, w, h) => vend(c, w, h, CSS.mag, 'FIZZ-O', '#ffd0e4'));
  reg('vend1', 176, 320, (c, w, h) => vend(c, w, h, CSS.teal, 'JOLT-R', '#cffaf4'));
  reg('vendX', 176, 320, (c, w, h) => {
    vend(c, w, h, '#4B4670', '', '#241c3c');
    c.strokeStyle = CSS.white;
    c.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.moveTo(70, 130);
      c.lineTo(70 + Math.cos(i * 0.7) * 130, 130 + Math.sin(i * 0.7) * 130);
      c.stroke();
    }
  });
  for (let i = 0; i < 8; i++) reg('scr' + i, 128, 96, (c, w, h) => screenArt(c, w, h, i));
  for (let i = 0; i < 3; i++)
    reg('hole' + i, 64, 64, (c) => {
      const r = new RNG(i + 40);
      burst(c, 32, 32, 29, 13, 9, '#4a3d66', null, 0, 0.35, r);
      burst(c, 32, 32, 17, 11, 8, CSS.ink, null, 0, 0.2, r);
    });
  for (let i = 0; i < 4; i++)
    reg('splat' + i, 128, 128, (c) => {
      const r = new RNG(i + 80);
      c.fillStyle = CSS.ink;
      const B = [];
      for (let k = 0; k < 13; k++) {
        const a = r.range(0, TAU),
          d = r.range(0, 1) ** 0.6 * 42;
        B.push([64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r.range(5, 17) * (1.3 - d / 60)]);
      }
      B.push([64, 64, 24]);
      for (const b of B) circ(c, b[0], b[1], b[2] + 3.5, CSS.ink);
      for (const b of B) circ(c, b[0], b[1], b[2], CSS.mag);
      for (const b of B) circ(c, b[0] - b[2] * 0.25, b[1] - b[2] * 0.3, b[2] * 0.28, '#FFA3CB');
    });
  reg('scorch', 128, 128, (c) => {
    const r = new RNG(3);
    burst(c, 64, 64, 60, 34, 15, 'rgba(20,16,31,1)', null, 0, 0.3, r);
  });
  reg('crack', 128, 128, (c) => {
    const r = new RNG(12);
    c.strokeStyle = CSS.white;
    c.lineWidth = 3;
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * TAU + r.range(-0.2, 0.2),
        x = 64,
        y = 64;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        a += r.range(-0.4, 0.4);
        x += Math.cos(a) * 19;
        y += Math.sin(a) * 19;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  reg('glow', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  reg('disc', 64, 64, (c) => circ(c, 32, 32, 30, '#fff'));
  reg('ring', 128, 128, (c) => circ(c, 64, 64, 52, null, '#fff', 14));
  reg('mz0', 192, 192, (c) => {
    const r = new RNG(5);
    burst(c, 96, 96, 92, 34, 7, '#FF8A4C', null, 0, 0.15, r);
    burst(c, 96, 96, 70, 28, 7, '#FFE9C9', null, 0, 0.1, r);
    circ(c, 96, 96, 24, '#fff');
  });
  reg('mz1', 192, 192, (c) => {
    const r = new RNG(6);
    burst(c, 96, 96, 88, 22, 4, '#FF66B0', null, 0, 0.1, r);
    burst(c, 96, 96, 58, 20, 4, '#FFE3F0', null, 0, 0.1, r);
    circ(c, 96, 96, 18, '#fff');
  });
  reg('mz2', 192, 192, (c) => {
    const r = new RNG(7);
    burst(c, 96, 96, 94, 50, 11, '#FF7A3C', CSS.ink, 5, 0.2, r);
    burst(c, 96, 96, 70, 40, 11, '#FFD9A0', null, 0, 0.2, r);
    circ(c, 96, 96, 36, '#fff');
  });
  reg('star', 128, 128, (c) => burst(c, 64, 64, 60, 14, 4, '#fff'));
  reg('hit', 128, 128, (c) => {
    const r = new RNG(2);
    burst(c, 64, 64, 60, 22, 9, '#fff', null, 0, 0.25, r);
  });
  reg('diamond', 96, 120, (c, w, h) => {
    poly(
      c,
      [
        [48, 6],
        [90, 60],
        [48, 114],
        [6, 60],
      ],
      CSS.red,
      CSS.ink,
      9,
    );
    poly(
      c,
      [
        [48, 32],
        [68, 60],
        [48, 88],
        [28, 60],
      ],
      CSS.white,
      CSS.ink,
      5,
    );
  });
  reg('warn', 96, 120, (c) => {
    poly(
      c,
      [
        [30, 6],
        [66, 6],
        [58, 76],
        [38, 76],
      ],
      CSS.red,
      CSS.ink,
      9,
    );
    circ(c, 48, 98, 13, CSS.red, CSS.ink, 8);
  });
  reg('stun', 128, 80, (c) => {
    for (const [x, y] of [
      [24, 46],
      [64, 28],
      [104, 46],
    ])
      burst(c, x, y, 22, 9, 5, '#8CF5EC', CSS.ink, 5);
  });
  reg('kick', 200, 84, (c, w, h) => {
    txt(c, 'KICK!', w / 2, h / 2 + 3, 60, CSS.white, { st: CSS.ink, lw: 14 });
  });
  reg('arrow', 96, 96, (c) =>
    poly(
      c,
      [
        [48, 6],
        [90, 54],
        [64, 54],
        [64, 90],
        [32, 90],
        [32, 54],
        [6, 54],
      ],
      CSS.white,
      CSS.ink,
      8,
    ),
  );
  reg('white', 16, 16, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 16, 16);
  });
  reg('smile', 128, 128, (c) => {
    circ(c, 64, 64, 56, CSS.white, CSS.ink, 7);
    circ(c, 44, 50, 8, CSS.ink);
    circ(c, 84, 50, 8, CSS.ink);
    c.beginPath();
    c.arc(64, 66, 32, 0.15, Math.PI - 0.15);
    c.closePath();
    c.fillStyle = CSS.mag;
    c.fill();
    c.strokeStyle = CSS.ink;
    c.lineWidth = 6;
    c.stroke();
  });
  reg('gate', 256, 88, (c, w, h) => neon(c, w, h, '+3 SEC', CSS.acid, { fill: CSS.acid, panel: '#1b1238' }));
  reg('relay', 256, 88, (c, w, h) => neon(c, w, h, 'RELAY', CSS.teal, { panel: '#0f2030' }));
  reg('news', 256, 88, (c, w, h) => {
    c.fillStyle = CSS.white;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#C9484E';
    c.fillRect(0, 0, 76, h);
    txt(c, 'NEWS', 38, h / 2, 34, CSS.white, { max: 66 });
    txt(c, 'YOU ARE NEXT', 166, h / 2, 38, CSS.ink, { max: 164 });
  });
  reg('buy', 256, 88, (c, w, h) => {
    c.fillStyle = CSS.teal;
    c.fillRect(0, 0, w, h);
    txt(c, 'BUY! BUY! BUY!', w / 2, h / 2, 50, CSS.white, { st: CSS.ink, max: w - 16 });
  });
  reg('haha', 256, 88, (c, w, h) => {
    c.fillStyle = CSS.mag;
    c.fillRect(0, 0, w, h);
    txt(c, 'HA HA HA HA', w / 2, h / 2, 50, CSS.white, { st: CSS.ink, max: w - 16 });
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  shared.uAtlas.value = t;
  return t;
}
function vend(c, w, h, col, name, tint) {
  c.fillStyle = col;
  c.fillRect(0, 0, w, h);
  c.fillStyle = CSS.ink;
  c.fillRect(12, 60, 112, 200);
  c.fillStyle = tint;
  c.fillRect(17, 65, 102, 190);
  const r = new RNG(name.length + 3);
  const K = [CSS.mag, CSS.teal, CSS.violet, '#E9833A', CSS.white];
  if (name)
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) {
        c.fillStyle = CSS.ink;
        c.fillRect(20 + x * 20, 69 + y * 37, 15, 28);
        c.fillStyle = r.pick(K);
        c.fillRect(22 + x * 20, 71 + y * 37, 11, 24);
        c.fillStyle = 'rgba(255,255,255,.7)';
        c.fillRect(23 + x * 20, 72 + y * 37, 3, 22);
      }
  if (name) txt(c, name, w / 2, 33, 42, CSS.white, { st: CSS.ink, lw: 9, max: w - 18 });
  c.fillStyle = CSS.ink;
  c.fillRect(132, 70, 34, 60);
  c.fillStyle = '#6CE0D8';
  c.fillRect(136, 75, 26, 14);
  c.fillStyle = CSS.white;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) c.fillRect(137 + x * 9, 95 + y * 10, 6, 6);
  c.fillStyle = CSS.ink;
  c.fillRect(140, 150, 18, 6);
  c.fillRect(22, 274, 90, 30);
  c.fillStyle = 'rgba(255,255,255,.28)';
  poly(
    c,
    [
      [17, 65],
      [58, 65],
      [17, 160],
    ],
    'rgba(255,255,255,.35)',
  );
}
