// Live phone screen and the animated 2D runner portraits.
import * as THREE from 'three';
import { G, CSS, clamp, TAU, lerp } from './core.js';
const poly = (c, pts, f, lw = 5, st = CSS.ink) => {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  c.closePath();
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (lw) {
    c.lineWidth = lw;
    c.strokeStyle = st;
    c.lineJoin = 'round';
    c.stroke();
  }
};
const blobP = (c, pts, f, lw = 5) => {
  c.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const mx = (a[0] + b[0]) / 2,
      my = (a[1] + b[1]) / 2;
    i ? c.quadraticCurveTo(a[0], a[1], mx, my) : c.moveTo(mx, my);
  }
  const a = pts[0],
    b = pts[1];
  c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  c.closePath();
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (lw) {
    c.lineWidth = lw;
    c.strokeStyle = CSS.ink;
    c.lineJoin = 'round';
    c.stroke();
  }
};
const ell = (c, x, y, a, b, f, lw = 0) => {
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, TAU);
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (lw) {
    c.lineWidth = lw;
    c.strokeStyle = CSS.ink;
    c.stroke();
  }
};
export const moodOf = (t) => (t > 7 ? 'grin' : t >= 5 ? 'set' : t >= 3 ? 'sweat' : 'panic');
// draws in a 240 x 220 box centred at 120
export function drawPortrait(c, who, mood, t, x = 0, y = 0, s = 1, bg = true) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (bg) {
    c.beginPath();
    c.rect(0, 0, 240, 220);
    c.clip();
    const B = { grin: '#3a2a78', set: '#33277a', sweat: '#5a2a62', panic: '#7a1226' }[mood];
    c.fillStyle = B;
    c.fillRect(0, 0, 240, 220);
    c.fillStyle = mood === 'panic' ? 'rgba(255,42,42,.55)' : 'rgba(255,255,255,.09)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + t * (mood === 'panic' ? 1.6 : 0.25);
      c.beginPath();
      c.moveTo(120, 120);
      c.lineTo(120 + Math.cos(a) * 260, 120 + Math.sin(a) * 260);
      c.lineTo(120 + Math.cos(a + 0.16) * 260, 120 + Math.sin(a + 0.16) * 260);
      c.fill();
    }
  }
  const sh = mood === 'panic' ? Math.sin(t * 46) * 3 : 0;
  const bob = Math.sin(t * (mood === 'grin' ? 5 : 3)) * 2;
  c.translate(sh, bob);
  const m = 120;
  const chew = Math.sin(t * 7) * 2;
  const mouth = (mx, my, w) => {
    if (mood === 'grin') {
      poly(
        c,
        [
          [mx - w, my - 4],
          [mx + w + 5, my - 8],
          [mx + w * 0.7, my + 12],
          [mx - w * 0.6, my + 12],
        ],
        CSS.white,
        4,
      );
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(mx - w + 2, my + 3);
      c.lineTo(mx + w, my + 1);
      for (let i = -1; i < 2; i++) {
        c.moveTo(mx + i * w * 0.5, my - 6);
        c.lineTo(mx + i * w * 0.45, my + 11);
      }
      c.stroke();
    } else if (mood === 'set') {
      c.lineWidth = 5;
      c.strokeStyle = CSS.ink;
      c.beginPath();
      c.moveTo(mx - w * 0.8, my + 2 + chew * 0.4);
      c.lineTo(mx + w * 0.8, my - 3);
      c.stroke();
    } else if (mood === 'sweat') {
      poly(
        c,
        [
          [mx - w * 0.9, my - 3],
          [mx + w * 0.9, my - 3],
          [mx + w * 0.8, my + 9],
          [mx - w * 0.8, my + 9],
        ],
        CSS.white,
        4,
      );
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(mx - w * 0.9, my + 3);
      for (let i = 0; i <= 8; i++) c.lineTo(mx - w * 0.9 + i * w * 0.22, my + 3 + (i % 2 ? 2 : -2));
      c.stroke();
    } else {
      ell(c, mx, my + 8, w * 0.85, 15 + Math.sin(t * 30) * 2, '#3a0a18', 5);
      ell(c, mx, my + 16, w * 0.5, 6, '#FF6A8A');
      c.fillStyle = CSS.white;
      c.fillRect(mx - w * 0.55, my - 5, w * 1.1, 5);
    }
  };
  const drops = () => {
    if (mood === 'sweat' || mood === 'panic') {
      const n = mood === 'panic' ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const q = (t * (0.7 + i * 0.13) + i * 0.37) % 1;
        const dx = [56, 184, 70, 172, 192][i],
          dy = 60 + q * 90;
        c.save();
        c.translate(dx, dy);
        c.beginPath();
        c.moveTo(0, -11);
        c.quadraticCurveTo(9, 3, 0, 7);
        c.quadraticCurveTo(-9, 3, 0, -11);
        c.fillStyle = '#9fe8ff';
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = CSS.ink;
        c.stroke();
        c.restore();
      }
    }
  };
  if (who === 'rico') {
    const K = '#EDB58E',
      K2 = '#C98263';
    poly(
      c,
      [
        [18, 224],
        [42, 182],
        [98, 166],
        [142, 166],
        [198, 182],
        [222, 224],
      ],
      '#4A3FA8',
      6,
    );
    poly(
      c,
      [
        [72, 224],
        [92, 158],
        [148, 158],
        [168, 224],
      ],
      CSS.white,
      5,
    );
    poly(
      c,
      [
        [60, 178],
        [92, 156],
        [104, 206],
      ],
      '#F3F0E6',
      5,
    );
    poly(
      c,
      [
        [180, 178],
        [148, 156],
        [136, 206],
      ],
      '#F3F0E6',
      5,
    );
    poly(
      c,
      [
        [96, 140],
        [144, 140],
        [148, 176],
        [120, 190],
        [92, 176],
      ],
      K2,
      5,
    );
    poly(
      c,
      [
        [72, 66],
        [168, 66],
        [172, 116],
        [158, 148],
        [136, 164],
        [104, 164],
        [82, 148],
        [68, 116],
      ],
      K,
      6,
    );
    poly(
      c,
      [
        [72, 90],
        [84, 90],
        [92, 140],
        [110, 162],
        [104, 162],
        [82, 146],
        [70, 116],
      ],
      K2,
      0,
    );
    ell(c, 66, 108, 9, 14, K, 5);
    ell(c, 174, 108, 9, 14, K, 5);
    c.fillStyle = 'rgba(120,80,70,.35)';
    poly(
      c,
      [
        [84, 134],
        [156, 134],
        [146, 156],
        [130, 162],
        [110, 162],
        [94, 156],
      ],
      'rgba(120,84,78,.32)',
      0,
    );
    blobP(
      c,
      [
        [60, 84],
        [58, 44],
        [84, 10],
        [140, 2],
        [186, 22],
        [190, 58],
        [178, 84],
        [166, 66],
        [130, 74],
        [90, 62],
        [74, 86],
      ],
      '#F6E3AE',
      6,
    );
    c.lineWidth = 4;
    c.strokeStyle = '#D0A860';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(78 + i * 22, 58 - i * 3);
      c.quadraticCurveTo(92 + i * 22, 24, 132 + i * 14, 20 + i * 6);
      c.stroke();
    }
    blobP(
      c,
      [
        [88, 26],
        [120, 10],
        [150, 14],
        [118, 24],
      ],
      '#FFF9E2',
      0,
    );
    poly(
      c,
      [
        [64, 74],
        [76, 74],
        [74, 116],
        [66, 108],
      ],
      '#E9CD8A',
      4,
    );
    poly(
      c,
      [
        [176, 74],
        [164, 74],
        [166, 116],
        [174, 108],
      ],
      '#E9CD8A',
      4,
    );
    poly(
      c,
      [
        [68, 86],
        [172, 86],
        [168, 112],
        [146, 118],
        [126, 108],
        [114, 108],
        [94, 118],
        [72, 112],
      ],
      '#2C2452',
      5,
    );
    poly(
      c,
      [
        [74, 90],
        [112, 90],
        [106, 104],
        [92, 111],
        [78, 107],
      ],
      mood === 'panic' ? '#FF4A5A' : '#4CD7E0',
      0,
    );
    poly(
      c,
      [
        [128, 90],
        [166, 90],
        [162, 107],
        [148, 111],
        [134, 104],
      ],
      mood === 'panic' ? '#FF4A5A' : '#4CD7E0',
      0,
    );
    poly(
      c,
      [
        [78, 90],
        [92, 90],
        [84, 107],
        [78, 105],
      ],
      CSS.white,
      0,
    );
    poly(
      c,
      [
        [134, 90],
        [146, 90],
        [138, 104],
        [134, 100],
      ],
      CSS.white,
      0,
    );
    poly(
      c,
      [
        [74, 104],
        [108, 102],
        [94, 111],
        [78, 108],
      ],
      '#FF2E88',
      0,
    );
    poly(
      c,
      [
        [132, 102],
        [164, 104],
        [148, 111],
        [134, 105],
      ],
      '#FF2E88',
      0,
    );
    c.lineWidth = 6;
    c.strokeStyle = '#B98F4A';
    const br = mood === 'panic' ? -8 : mood === 'grin' ? -3 : 2;
    c.beginPath();
    c.moveTo(78, 80 + br);
    c.lineTo(108, 82 - br);
    c.moveTo(162, 80 + br);
    c.lineTo(132, 82 - br);
    c.stroke();
    poly(
      c,
      [
        [116, 112],
        [124, 112],
        [128, 126],
        [114, 126],
      ],
      K2,
      3,
    );
    mouth(120, 140, 19);
    if (mood === 'set' || mood === 'grin') ell(c, 142 + chew, 134, 5, 4, '#FF8ABF', 2);
  } else if (who === 'jinx') {
    const K = '#B9744C',
      K2 = '#8E4F35';
    poly(
      c,
      [
        [30, 224],
        [58, 184],
        [100, 170],
        [140, 170],
        [182, 184],
        [210, 224],
      ],
      CSS.teal,
      6,
    );
    poly(
      c,
      [
        [92, 224],
        [104, 172],
        [136, 172],
        [148, 224],
      ],
      CSS.white,
      0,
    );
    poly(
      c,
      [
        [100, 144],
        [140, 144],
        [142, 178],
        [120, 188],
        [98, 178],
      ],
      K2,
      5,
    );
    blobP(
      c,
      [
        [44, 96],
        [34, 150],
        [48, 190],
        [72, 170],
        [70, 100],
      ],
      CSS.mag,
      6,
    );
    blobP(
      c,
      [
        [196, 96],
        [206, 150],
        [192, 190],
        [168, 170],
        [170, 100],
      ],
      CSS.mag,
      6,
    );
    poly(
      c,
      [
        [70, 80],
        [170, 80],
        [170, 118],
        [154, 148],
        [128, 164],
        [112, 164],
        [86, 148],
        [70, 118],
      ],
      K,
      6,
    );
    poly(
      c,
      [
        [70, 90],
        [82, 92],
        [94, 142],
        [116, 163],
        [110, 163],
        [86, 147],
        [70, 118],
      ],
      K2,
      0,
    );
    blobP(
      c,
      [
        [70, 104],
        [66, 74],
        [96, 76],
        [134, 72],
        [176, 78],
        [170, 104],
        [152, 88],
        [112, 100],
        [86, 88],
      ],
      '#FF6AAB',
      5,
    );
    blobP(
      c,
      [
        [56, 82],
        [54, 34],
        [96, 8],
        [146, 8],
        [186, 34],
        [184, 82],
        [150, 72],
        [90, 72],
      ],
      '#2B1E4F',
      6,
    );
    poly(
      c,
      [
        [62, 70],
        [178, 70],
        [180, 84],
        [60, 84],
      ],
      CSS.teal,
      5,
    );
    poly(c, starP(120, 40, 24, 10), CSS.white, 4);
    ell(c, 84, 34, 10, 6, 'rgba(255,255,255,.55)');
    const eo = mood === 'panic' ? 17 : mood === 'grin' ? 10 : 13;
    const bl = Math.sin(t * 1.3) > 0.985 ? 0.15 : 1;
    for (const d of [-1, 1]) {
      ell(c, m + d * 25, 112, 15, eo * bl, CSS.white, 5);
      const lx = mood === 'panic' ? Math.sin(t * 40) * 2 : d * 0 + Math.sin(t * 0.9) * 3;
      ell(c, m + d * 25 + lx, 113, mood === 'panic' ? 4 : 8, Math.min(eo, mood === 'panic' ? 5 : 10) * bl, '#1b9d92');
      ell(c, m + d * 25 + lx, 113, 4, 5 * bl, CSS.ink);
      ell(c, m + d * 25 + lx - 3, 108, 3, 3 * bl, '#fff');
      c.lineWidth = 6;
      c.strokeStyle = CSS.ink;
      c.beginPath();
      c.moveTo(m + d * 9, 101 + (mood === 'panic' ? -6 : 2));
      c.quadraticCurveTo(m + d * 26, 92 - (mood === 'panic' ? 6 : 0), m + d * 44, 102);
      c.lineTo(m + d * 49, 95);
      c.stroke();
      poly(
        c,
        [
          [m + d * 34, 126],
          [m + d * 46, 123],
          [m + d * 40, 136],
        ],
        CSS.teal,
        0,
      );
    }
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(118, 126);
    c.lineTo(124, 130);
    c.stroke();
    mouth(121, 144, 14);
    if (mood === 'grin' || mood === 'set') {
      const r = 9 + 5 * Math.sin(t * 1.7);
      if (r > 6) {
        ell(c, 134, 148, r, r, 'rgba(255,120,185,.9)', 4);
        ell(c, 131, 144, 3, 2, '#fff');
      }
    }
  } else {
    const K = '#8E5A3E',
      K2 = '#6A3D2C';
    poly(
      c,
      [
        [2, 224],
        [16, 176],
        [84, 158],
        [156, 158],
        [224, 176],
        [238, 224],
      ],
      K,
      6,
    );
    poly(
      c,
      [
        [52, 224],
        [72, 160],
        [92, 160],
        [84, 224],
      ],
      CSS.violet,
      5,
    );
    poly(
      c,
      [
        [188, 224],
        [168, 160],
        [148, 160],
        [156, 224],
      ],
      CSS.violet,
      5,
    );
    poly(
      c,
      [
        [84, 130],
        [156, 130],
        [166, 172],
        [120, 186],
        [74, 172],
      ],
      K2,
      5,
    );
    poly(
      c,
      [
        [62, 54],
        [84, 28],
        [156, 28],
        [178, 54],
        [180, 122],
        [160, 158],
        [132, 172],
        [108, 172],
        [80, 158],
        [60, 122],
      ],
      '#E8662E',
      6,
    );
    poly(
      c,
      [
        [62, 60],
        [76, 50],
        [84, 142],
        [106, 170],
        [80, 157],
        [60, 122],
      ],
      '#B34717',
      0,
    );
    poly(
      c,
      [
        [120, 26],
        [138, 30],
        [128, 78],
        [120, 88],
        [112, 78],
        [102, 30],
      ],
      CSS.white,
      4,
    );
    poly(
      c,
      [
        [64, 118],
        [92, 126],
        [84, 152],
        [70, 134],
      ],
      CSS.violet,
      4,
    );
    poly(
      c,
      [
        [176, 118],
        [148, 126],
        [156, 152],
        [170, 134],
      ],
      CSS.violet,
      4,
    );
    for (const d of [-1, 1]) {
      poly(
        c,
        [
          [m + d * 12, 98],
          [m + d * 48, 82],
          [m + d * 50, 106],
          [m + d * 28, 116],
        ],
        CSS.ink,
        4,
      );
      const o = mood === 'panic' ? 10 : 6;
      ell(c, m + d * 31, 101, 11, o, CSS.white);
      ell(c, m + d * 31 + Math.sin(t * 0.8) * 2, 101, mood === 'panic' ? 3 : 5, Math.min(o, 5), CSS.ink);
      c.lineWidth = 7;
      c.strokeStyle = CSS.white;
      c.beginPath();
      c.moveTo(m + d * 14, 88 + (mood === 'panic' ? -8 : 2));
      c.lineTo(m + d * 46, 76);
      c.stroke();
    }
    poly(
      c,
      [
        [88, 132],
        [152, 132],
        [150, 164],
        [128, 172],
        [112, 172],
        [90, 164],
      ],
      K,
      5,
    );
    poly(
      c,
      [
        [106, 108],
        [134, 108],
        [140, 126],
        [100, 126],
      ],
      K2,
      4,
    );
    mouth(120, 150, 17);
    blobP(
      c,
      [
        [120, 128],
        [96, 130],
        [78, 144],
        [74, 166],
        [88, 160],
        [98, 144],
        [120, 141],
        [142, 144],
        [152, 160],
        [166, 166],
        [162, 144],
        [144, 130],
      ],
      '#D9D4E4',
      5,
    );
  }
  drops();
  c.restore();
}
const starP = (x, y, a, b) =>
  Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? b : a,
      q = -Math.PI / 2 + (i / 10) * TAU;
    return [x + Math.cos(q) * r, y + Math.sin(q) * r];
  });
export class PhoneScreen {
  constructor() {
    const c = (this.cv = document.createElement('canvas'));
    c.width = 256;
    c.height = 400;
    this.cx = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.anisotropy = 4;
    this.t = 0;
    this.last = 0;
    this.shown = -1;
    this.beat = 0;
    this.bump = 0;
    this.loss = 0;
    this.msg = '';
    this.msgT = 0;
    this.trace = new Float32Array(64);
    this.ti = 0;
  }
  gain(txt) {
    this.bump = 1;
    this.msg = txt;
    this.msgT = 0.9;
    this.loss = 0;
  }
  hit(txt) {
    this.loss = 1;
    this.msg = txt;
    this.msgT = 0.8;
  }
  draw(dt, time, who, cap) {
    this.t += dt;
    this.bump = Math.max(0, this.bump - dt * 3);
    this.loss = Math.max(0, this.loss - dt * 3);
    this.msgT -= dt;
    if ((this.last -= dt) > 0 && Math.abs(time - this.shown) < 0.15) return;
    this.last = 1 / 30;
    this.shown = time; // jumps in the clock show at once
    const c = this.cx,
      t = this.t,
      W = 256,
      H = 400,
      mood = moodOf(time),
      red = time < 3;
    c.fillStyle = red ? (Math.sin(t * 14) > 0 ? '#C81420' : '#8E0F1C') : '#17102e';
    c.fillRect(0, 0, W, H);
    drawPortrait(c, who, this.loss > 0.3 ? 'panic' : this.bump > 0.3 ? 'grin' : mood, t, 8, 26, 1);
    c.lineWidth = 5;
    c.strokeStyle = red ? '#FFD9D9' : CSS.mag;
    c.strokeRect(8, 26, 240, 220);
    c.fillStyle = red ? CSS.white : CSS.mag;
    c.fillRect(0, 0, W, 24);
    c.fillStyle = red ? CSS.red : CSS.white;
    c.font = '17px Anton';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillText(Math.sin(t * 6) > 0 ? '● LIVE' : '○ LIVE', 8, 13);
    c.textAlign = 'right';
    c.fillText('CAP ' + cap.toFixed(0), W - 8, 13);
    const s = Math.max(0, time).toFixed(1);
    const sc = 1 + this.bump * 0.12;
    c.save();
    c.translate(W / 2 - 18, 298);
    c.scale(sc, sc);
    c.font = '96px Anton';
    c.textAlign = 'center';
    c.lineWidth = 14;
    c.strokeStyle = CSS.ink;
    c.lineJoin = 'round';
    c.strokeText(s, 0, 4);
    c.fillStyle = this.bump > 0.1 ? CSS.acid : this.loss > 0.1 ? CSS.red : CSS.white;
    c.fillText(s, 0, 4);
    c.font = '25px Anton';
    c.textAlign = 'left';
    const off = s.length > 3 ? 82 : 60;
    c.fillStyle = red ? CSS.white : '#6CE0D8';
    c.fillText('SEC', off, 30);
    c.restore();
    if (this.msgT > 0) {
      c.save();
      c.translate(W - 12, 228);
      c.rotate(-0.06);
      c.font = '46px Anton';
      c.textAlign = 'right';
      c.lineWidth = 11;
      c.strokeStyle = CSS.ink;
      c.strokeText(this.msg, 0, 0);
      c.fillStyle = this.msg[0] === '+' ? CSS.acid : CSS.red;
      c.fillText(this.msg, 0, 0);
      c.restore();
    }
    c.fillStyle = 'rgba(20,16,31,.55)';
    c.fillRect(0, 350, W, 50);
    const rate = time < 3 ? lerp(3.2, 1.7, time / 3) : time < 5 ? 1.5 : 1.1;
    c.beginPath();
    for (let x = 0; x <= W; x += 3) {
      const q = ((((x / W) * 2 + 1000 - t * rate * 0.8) % 1) + 1) % 1;
      let y = 0;
      if (q > 0.42 && q < 0.46) y = -0.35;
      else if (q >= 0.46 && q < 0.5) y = 1;
      else if (q >= 0.5 && q < 0.54) y = -0.7;
      else if (q > 0.62 && q < 0.7) y = 0.22;
      const py = 375 - y * 21;
      x ? c.lineTo(x, py) : c.moveTo(x, py);
    }
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = red ? CSS.white : CSS.mag;
    c.stroke();
    this.tex.needsUpdate = true;
  }
}
