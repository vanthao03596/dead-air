// Android models, tactics, hit volumes, dismemberment, attack-slot director and enemy projectiles.
import * as THREE from 'three';
import { G, PAL, clamp, lerp, damp, rr, R, V3, TAU, wrapPi, GAIN, easeOut, smooth } from './core.js';
import { toonMat } from './gfx.js';
import { GB, M, P, loft } from './geom.js';
import { setTimeout0 } from './fx.js';
const INK = 0x1c1630,
  CHROME = 0xd9d6ee,
  PORC = 0xf2dccb,
  BRASS = 0xd9a45c,
  HP2 = Math.PI / 2;
const KIND = {
  usher: {
    hp: 50,
    speed: 3.7,
    r: 0.34,
    h: 1.86,
    light: true,
    suit: 0xc42d70,
    suit2: 0x8d1f58,
    pants: 0x2d2450,
    tie: PAL.white,
    eye: 0x6ff7ea,
    sc: 1,
    name: 'USHER',
  },
  bouncer: {
    hp: 105,
    speed: 2.9,
    r: 0.46,
    h: 2.1,
    light: false,
    suit: 0x33498f,
    suit2: 0x24336b,
    pants: 0x1f2547,
    tie: PAL.mag,
    eye: 0xffb86b,
    sc: 1.17,
    name: 'BOUNCER',
  },
  runner: {
    hp: 28,
    speed: 5.4,
    r: 0.32,
    h: 1.8,
    light: true,
    suit: 0xe9833a,
    suit2: 0xb85a22,
    pants: 0xe9833a,
    tie: INK,
    eye: 0xff5a5a,
    sc: 0.97,
    name: 'RUNNER',
  },
  camera: {
    hp: 32,
    speed: 3.4,
    r: 0.36,
    h: 1.7,
    light: true,
    suit: 0x8d7fd8,
    suit2: 0x5f52aa,
    pants: 0x3a3170,
    tie: PAL.mag,
    eye: 0xff6a8a,
    sc: 1,
    name: 'CAMERAMAN',
  },
};
export { KIND };
const geos = {};
const geo = (k, f) =>
  geos[k] ||
  (geos[k] = (() => {
    const g = new GB();
    f(g);
    const b = g.build();
    b._keep = true;
    return b;
  })());
const stump = (g, x, y, z, r, rx = 0) => {
  g.cyl(x, y, z, r, 0.03, PAL.mag, { seg: 8, e: 0.8, rx });
  g.sph(x, y, z, r * 0.5, 0xffc2dc, { e: 1, sa: 6, sb: 4 });
};
function headGeo(k, cracked) {
  return geo('head' + k + cracked, (g) => {
    const K = KIND[k];
    stump(g, 0, 0.0, 0, 0.055);
    g.cyl(0, 0.02, 0, 0.06, 0.12, 0x5b5480, { seg: 8, p: 15 });
    if (k === 'camera') {
      g.cbox(0, 0.2, 0.02, 0.26, 0.26, 0.42, 0.03, 0x4b4670, { g: 0.5 });
      g.cyl(0, 0.2, 0.3, 0.115, 0.2, INK, { rx: HP2, seg: 14, g: 0.7 });
      g.cyl(0, 0.2, 0.405, 0.1, 0.03, 0x3d6fb8, { rx: HP2, seg: 14, g: 0.9, e: 0.35 });
      g.cyl(0.05, 0.24, 0.42, 0.025, 0.02, PAL.white, { rx: HP2, seg: 8, e: 1 });
      g.cbox(0, 0.4, 0.05, 0.12, 0.16, 0.3, 0.03, INK, { g: 0.5 });
      g.cyl(-0.09, 0.43, -0.05, 0.11, 0.06, 0x5f52aa, { rz: HP2, seg: 12 });
      g.cyl(-0.09, 0.43, 0.16, 0.09, 0.06, 0x5f52aa, { rz: HP2, seg: 12 });
      g.cbox(0, 0.05, 0.1, 0.2, 0.07, 0.2, 0.02, CHROME, { g: 0.95 });
      g.box(0.15, 0.22, 0.06, 0.04, 0.14, 0.2, PAL.white);
      if (cracked) {
        g.box(0.04, 0.22, 0.425, 0.012, 0.2, 0.01, INK, { rz: 0.5 });
        g.box(-0.03, 0.18, 0.425, 0.012, 0.16, 0.01, INK, { rz: -0.7 });
      }
      return;
    }
    g.cbox(0, 0.19, -0.03, 0.235, 0.25, 0.22, 0.05, CHROME, { g: 0.95 });
    g.cbox(0, 0.225, 0.065, 0.23, 0.17, 0.13, 0.035, PORC, { g: 0.45, tx: 1.02 }); // porcelain faceplate over a chrome skull
    g.cbox(0, 0.085, 0.045, 0.205, 0.1, 0.2, 0.035, CHROME, { g: 0.95, tx: 1.1 });
    g.box(0, 0.118, 0.1, 0.17, 0.03, 0.1, INK);
    for (let i = -3; i <= 3; i++) g.box(i * 0.023, 0.112, 0.151, 0.017, 0.03, 0.012, PAL.white, { g: 0.4 });
    for (const s of [-1, 1]) {
      g.cyl(s * 0.122, 0.17, -0.01, 0.045, 0.04, CHROME, { rz: HP2, seg: 9, g: 0.95 });
      g.cyl(s * 0.14, 0.17, -0.01, 0.02, 0.03, K.eye, { rz: HP2, seg: 7, e: 0.9 });
      g.box(s * 0.056, 0.238, 0.126, 0.078, 0.06, 0.02, INK);
      g.box(s * 0.058, 0.278, 0.137, 0.09, 0.018, 0.03, k === 'bouncer' ? INK : 0x7a4a3a, { rz: -s * 0.28 });
    }
    g.add(P.cone(4), M(0, 0.2, 0.14, -0.25, 0.785, 0, 0.04, 0.08, 0.05), PORC, { g: 0.3 }); // brow, nose
    if (cracked) {
      g.cbox(0.075, 0.27, 0.085, 0.1, 0.09, 0.11, 0.02, CHROME, { g: 0.95 });
      g.box(0.075, 0.27, 0.142, 0.05, 0.03, 0.01, PAL.mag, { e: 1 });
      g.box(0.012, 0.27, 0.1335, 0.012, 0.13, 0.012, INK, { rz: 0.35 });
      g.box(0.04, 0.19, 0.1335, 0.012, 0.12, 0.012, INK, { rz: -0.8 });
      g.box(-0.035, 0.3, 0.1335, 0.01, 0.09, 0.012, INK, { rz: 1.1 });
      g.box(-0.06, 0.17, 0.1335, 0.01, 0.07, 0.012, INK, { rz: 0.7 });
    }
    if (k === 'usher') {
      g.cyl(0, 0.345, -0.02, 0.115, 0.1, 0x1f8f92, { seg: 14, g: 0.3 });
      g.cyl(0, 0.3, -0.02, 0.121, 0.035, BRASS, { seg: 14, g: 0.7 });
      g.sph(0, 0.4, -0.02, 0.02, BRASS, { g: 0.8 });
      g.box(0.13, 0.24, -0.02, 0.008, 0.2, 0.015, INK);
    }
    if (k === 'bouncer') {
      g.cbox(0, 0.33, -0.03, 0.22, 0.06, 0.22, 0.03, INK);
      for (let i = 0; i < 5; i++)
        g.cbox(0, 0.39 - Math.abs(i - 1.5) * 0.012, 0.07 - i * 0.055, 0.05, 0.1, 0.05, 0.015, PAL.mag, { g: 0.3 });
      g.cyl(-0.13, 0.1, -0.02, 0.012, 0.22, PAL.white, { rx: 0.3, seg: 5 });
    }
    if (k === 'runner') {
      g.cbox(0, 0.325, -0.03, 0.24, 0.08, 0.24, 0.04, 0x3b2a55);
      g.cbox(0, 0.29, 0.0, 0.25, 0.045, 0.25, 0.02, PAL.white, { g: 0.2 });
      g.box(0, 0.29, -0.16, 0.08, 0.05, 0.1, PAL.white, { rx: 0.5 });
      for (let i = 0; i < 4; i++)
        g.add(P.cone(4), M(-0.075 + i * 0.05, 0.385, -0.05 - (i % 2) * 0.05, -0.4, 0, 0, 0.07, 0.13, 0.07), 0x3b2a55);
    }
  });
}
const eyesGeo = (k) =>
  geo('eyes' + k, (g) => {
    if (k === 'camera') {
      g.cyl(0, 0.42, 0.21, 0.03, 0.03, 0xffffff, { rx: HP2, seg: 8, e: 1 });
      return;
    }
    for (const s of [-1, 1]) {
      g.cbox(s * 0.056, 0.236, 0.14, 0.062, 0.03, 0.014, 0.006, 0xffffff, { e: 1, rz: s * 0.26 });
    }
  });
function torsoGeo(k, torn) {
  return geo('torso' + k + torn, (g) => {
    const K = KIND[k],
      b = k === 'bouncer';
    stump(g, 0, 0.02, 0, 0.13);
    stump(g, 0, 0.55, 0, 0.06);
    for (const s of [-1, 1]) stump(g, s * (b ? 0.3 : 0.24), 0.45, 0, 0.06);
    const w = b ? 1.28 : 1;
    const rings = [
      { y: 0.0, rx: 0.165 * w, rz: 0.105 * w, sq: 3.2 },
      { y: 0.1, rx: 0.165 * w, rz: 0.11 * w, sq: 3.2 },
      { y: 0.28, rx: 0.215 * w, rz: 0.135 * w, sq: 3.4 },
      { y: 0.42, rx: 0.262 * w, rz: 0.135 * w, sq: 4 },
      { y: 0.5, rx: 0.25 * w, rz: 0.11 * w, sq: 3.6 },
      { y: 0.56, rx: 0.09 * w, rz: 0.08 * w, sq: 2.4 },
    ];
    g.add(loft(rings, 16), M(), K.suit, { g: 0.12 });
    const z = 0.142 * w;
    g.add(P.cone(3), M(0, 0.4, z - 0.02, Math.PI, 0, 0, 0.2 * w, 0.3, 0.05), k === 'runner' ? INK : PAL.white, {}); // shirt V
    if (k === 'runner') {
      for (const s of [-1, 1]) g.box(s * 0.15, 0.28, z - 0.01, 0.035, 0.44, 0.03, PAL.white);
      g.cbox(0, 0.24, 0.02, 0.4, 0.26, 0.27, 0.03, 0x3a3158);
      for (let i = -1; i <= 1; i++) {
        g.cyl(i * 0.11, 0.24, 0.17, 0.045, 0.22, PAL.red, { seg: 9, e: 0.55, g: 0.5 });
        g.cyl(i * 0.11, 0.37, 0.17, 0.025, 0.05, BRASS, { seg: 6, g: 0.8 });
      }
      g.box(0, 0.24, 0.215, 0.3, 0.03, 0.02, INK);
    } else {
      g.box(0, 0.36, z + 0.008, 0.045, 0.2, 0.018, K.tie, { g: 0.2 });
      g.cbox(0, 0.47, z - 0.005, 0.07, 0.045, 0.04, 0.01, K.tie);
      for (const s of [-1, 1]) {
        g.add(P.cone(3), M(s * 0.085 * w, 0.38, z + 0.005, Math.PI, 0, s * 0.32, 0.1 * w, 0.36, 0.03), K.suit2, {});
        if (k === 'usher') {
          for (let i = 0; i < 3; i++)
            g.sph(s * 0.1, 0.1 + i * 0.075, z - 0.012 - (2 - i) * 0.012, 0.018, BRASS, { g: 0.85, sa: 7, sb: 5 });
          g.cbox(s * 0.235, 0.515, 0, 0.14, 0.035, 0.17, 0.012, BRASS, { g: 0.7 });
        } else g.box(s * 0.13 * w, 0.14, z - 0.014, 0.09, 0.02, 0.03, K.suit2);
      }
      g.box(-0.14 * w, 0.4, z + 0.004, 0.06, 0.03, 0.02, PAL.white);
    }
    if (k === 'camera') {
      g.cbox(0, 0.3, -0.21, 0.34, 0.42, 0.18, 0.04, 0x4b4670, { g: 0.5 });
      for (const s of [-1, 1]) {
        g.cyl(s * 0.25, 0.22, -0.24, 0.09, 0.34, CHROME, { seg: 10, g: 0.92 });
        g.cyl(s * 0.25, 0.04, -0.24, 0.075, 0.08, PAL.teal, { seg: 10, e: 1 });
        g.rod(V3(s * 0.1, 0.3, -0.24), V3(s * 0.25, 0.3, -0.24), 0.03, INK);
      }
    }
    if (b) {
      for (const s of [-1, 1]) g.cbox(s * 0.3, 0.5, 0, 0.2, 0.1, 0.25, 0.04, K.suit2, { g: 0.2 });
    }
    if (torn) {
      const q = w;
      g.cbox(0.09 * q, 0.22, 0.1 * q, 0.17, 0.2, 0.09, 0.02, CHROME, { g: 0.95 });
      for (let i = 0; i < 3; i++) g.box(0.09 * q, 0.16 + i * 0.06, 0.1 * q + 0.048, 0.15, 0.02, 0.015, INK);
      g.box(0.09 * q, 0.22, 0.1 * q + 0.05, 0.05, 0.16, 0.012, PAL.mag, { e: 0.9 });
      for (const [x, y, r] of [
        [0.0, 0.3, 0.5],
        [0.17, 0.33, -0.6],
        [0.0, 0.13, 2.3],
        [0.18, 0.11, -2.3],
      ])
        g.add(P.cone(3), M(x * q, y, 0.135 * q, 0, 0, r, 0.08, 0.12, 0.03), K.suit2, {});
    }
  });
}
const pelvisGeo = (k) =>
  geo('pelvis' + k, (g) => {
    const K = KIND[k],
      w = k === 'bouncer' ? 1.25 : 1;
    stump(g, 0, 0.045, 0, 0.13);
    for (const s of [-1, 1]) stump(g, s * 0.09, -0.08, 0, 0.055);
    g.add(
      loft(
        [
          { y: -0.12, rx: 0.13 * w, rz: 0.1 * w, sq: 3 },
          { y: -0.03, rx: 0.168 * w, rz: 0.112 * w, sq: 3.2 },
          { y: 0.04, rx: 0.168 * w, rz: 0.11 * w, sq: 3.2 },
        ],
        14,
      ),
      M(),
      K.pants,
    );
    g.cyl(0, 0.02, 0, 0.172 * w, 0.045, INK, { seg: 14, r2: 0.117 * w });
    g.box(0, 0.02, 0.118 * w, 0.06, 0.05, 0.02, BRASS, { g: 0.85 });
  });
const thighGeo = (k) =>
  geo('thigh' + k, (g) => {
    const w = k === 'bouncer' ? 1.3 : 1;
    stump(g, 0, 0, 0, 0.05);
    stump(g, 0, -0.42, 0, 0.05);
    g.add(
      loft(
        [
          { y: 0, rx: 0.088 * w, rz: 0.098 * w, sq: 2.6 },
          { y: -0.2, rx: 0.08 * w, rz: 0.088 * w, sq: 2.6 },
          { y: -0.43, rx: 0.066 * w, rz: 0.072 * w, sq: 2.6 },
        ].reverse(),
        10,
      ),
      M(),
      KIND[k].pants,
    );
    if (k === 'usher' || k === 'runner')
      g.box(0.0, -0.22, 0, 0.176 * w, 0.4, 0.03, k === 'usher' ? KIND[k].suit : PAL.white);
  });
const shinGeo = (k) =>
  geo('shin' + k, (g) => {
    const w = k === 'bouncer' ? 1.3 : 1;
    stump(g, 0, 0, 0, 0.05);
    g.add(
      loft(
        [
          { y: 0, rx: 0.066 * w, rz: 0.072 * w, sq: 2.6 },
          { y: -0.25, rx: 0.062 * w, rz: 0.068 * w, sq: 2.6 },
          { y: -0.36, rx: 0.078 * w, rz: 0.085 * w, sq: 2.6 },
        ].reverse(),
        10,
      ),
      M(),
      KIND[k].pants,
    );
    g.cyl(0, -0.37, 0, 0.045, 0.06, CHROME, { seg: 8, g: 0.95 });
    const run = k === 'runner';
    g.cbox(0, -0.43, 0.045, 0.115 * w, 0.085, 0.27 * w, 0.03, run ? PAL.white : INK, { g: 0.7 });
    g.box(0, -0.468, 0.045, 0.12 * w, 0.022, 0.28 * w, run ? PAL.mag : 0x3a3158);
    if (run) g.box(0, -0.42, 0.04, 0.12, 0.03, 0.12, PAL.mag);
  });
const upperGeo = (k) =>
  geo('upper' + k, (g) => {
    const w = k === 'bouncer' ? 1.4 : 1;
    stump(g, 0, 0, 0, 0.05);
    stump(g, 0, -0.27, 0, 0.042);
    g.add(
      loft(
        [
          { y: 0.05, rx: 0.05 * w, rz: 0.055 * w },
          { y: 0.02, rx: 0.082 * w, rz: 0.085 * w, sq: 2.6 },
          { y: -0.14, rx: 0.07 * w, rz: 0.072 * w, sq: 2.6 },
          { y: -0.28, rx: 0.058 * w, rz: 0.06 * w, sq: 2.6 },
        ].reverse(),
        10,
      ),
      M(),
      KIND[k].suit,
    );
    if (k === 'runner') g.box(0, -0.12, 0, 0.15, 0.26, 0.03, PAL.white);
  });
const handBits = (g, y, w = 1) => {
  g.cyl(0, y + 0.055, 0, 0.04 * w, 0.05, CHROME, { seg: 8, g: 0.95 });
  g.cbox(0, y - 0.015, 0.005, 0.075 * w, 0.09, 0.055 * w, 0.018, PAL.white, { g: 0.3 });
  for (let i = 0; i < 4; i++) {
    g.cbox((-0.03 + i * 0.02) * w, y - 0.075, 0.018, 0.018 * w, 0.055, 0.024, 0.006, PAL.white, { g: 0.3, rx: -0.5 });
    g.cbox((-0.03 + i * 0.02) * w, y - 0.1, 0.045, 0.017 * w, 0.045, 0.022, 0.006, PAL.white, { g: 0.3, rx: -1.3 });
  }
  g.cbox(0.045 * w, y - 0.03, 0.03, 0.02, 0.06, 0.024, 0.007, PAL.white, { g: 0.3, rx: -0.7 });
};
const foreGeo = (k, arm) =>
  geo('fore' + k + arm, (g) => {
    const w = k === 'bouncer' ? 1.4 : 1;
    stump(g, 0, 0, 0, 0.042);
    g.add(
      loft(
        [
          { y: 0.02, rx: 0.058 * w, rz: 0.06 * w, sq: 2.6 },
          { y: -0.12, rx: 0.056 * w, rz: 0.058 * w, sq: 2.6 },
          { y: -0.23, rx: 0.064 * w, rz: 0.066 * w, sq: 2.6 },
        ].reverse(),
        10,
      ),
      M(),
      KIND[k].suit,
    );
    g.cyl(0, -0.235, 0, 0.06 * w, 0.03, PAL.white, { seg: 10 });
    handBits(g, -0.31, w);
    if (k === 'usher' && arm === 'R') {
      g.push(M(0, -0.37, 0.04, HP2, 0, 0));
      g.cbox(0, 0, 0.04, 0.045, 0.075, 0.3, 0.012, 0x4b4670, { g: 0.7 });
      g.cyl(0, 0.008, 0.25, 0.024, 0.16, INK, { rx: HP2, seg: 8, g: 0.7 });
      g.cbox(0, -0.07, -0.06, 0.04, 0.13, 0.06, 0.01, INK, { rx: 0.25 });
      g.box(0, 0.045, 0.02, 0.02, 0.016, 0.26, PAL.mag, { e: 0.6 });
      g.pop();
    }
  });
const shieldGeo = (cr) =>
  geo('shield' + cr, (g) => {
    // riot shield with a real viewport so the face and eyes stay readable
    for (const s of [-1, 0, 1]) {
      const a = -s * 0.32,
        x = s * 0.255,
        z = -Math.abs(s) * 0.05,
        F = (y, h, c, o = {}) =>
          g.cbox(x, y, z + (o.dz || 0), o.w || 0.275, h, o.d || 0.045, 0.012, c, { ry: a, g: 0.5, ...o });
      F(-0.17, 1.2, 0x2f7f9c);
      F(0.79, 0.1, 0x2f7f9c);
      g.box(x, -0.55, z + 0.027, 0.27, 0.12, 0.01, PAL.mag, { ry: a, p: 8, a: 14, e: 0.2 });
      g.box(x, -0.02, z + 0.027, 0.27, 0.17, 0.01, PAL.white, { ry: a });
      if (s) {
        g.cbox(x + s * 0.115, 0.6, z - 0.04, 0.045, 0.4, 0.05, 0.01, 0x2f7f9c, { ry: a, g: 0.5 });
        g.box(x + s * 0.02, 0.6, z + 0.0, 0.012, 0.3, 0.008, 0xdff8ff, { ry: a, rz: 0.5, e: 0.6 });
        g.box(x - s * 0.02, 0.57, z + 0.0, 0.006, 0.22, 0.008, 0xdff8ff, { ry: a, rz: 0.5, e: 0.6 });
      }
    }
    for (const y of [-0.77, 0.43, 0.85]) g.cbox(0, y, 0.005, 0.57, 0.045, 0.08, 0.015, INK);
    g.box(0, -0.02, 0.035, 0.34, 0.06, 0.01, INK);
    g.cbox(0, -0.1, -0.06, 0.3, 0.05, 0.07, 0.015, INK);
    if (cr)
      for (const [x, y, r] of [
        [0, 0.3, 0.5],
        [0.1, 0.2, -0.7],
        [-0.12, 0.32, 1.2],
        [0.02, 0.1, 0.1],
        [0.22, 0.1, -0.4],
        [-0.2, -0.2, 0.7],
      ])
        g.box(x, y, 0.042, 0.014, 0.34, 0.008, PAL.white, { rz: r });
  });
const mats = [];
const takeMat = () => mats.pop() || toonMat({ id: 8, rim: 0.95, nopat: false });
let IDN = 0;
const _m = new THREE.Matrix4(),
  _o = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  out = {};
export class Enemy {
  constructor(kind, x, y, z, o = {}) {
    const K = (this.K = KIND[kind]);
    this.kind = kind;
    this.hp = K.hp * (o.hp || 1);
    this.maxHp = this.hp;
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.r = K.r;
    this.h = K.h;
    this.yaw = o.yaw || 0;
    this.state = 'idle';
    this.t = 0;
    this.alive = true;
    this.awake = false;
    this.fly = kind === 'camera';
    this.baseY = o.flyY || 2.4;
    this.grounded = true;
    this.cd = rr(0.3, 1);
    this.token = false;
    this.see = false;
    this.seeT = R() * 0.15;
    this.lastSeen = 9;
    this.goal = null;
    this.goalT = 0;
    this.walk = R() * 6;
    this.aim = 0;
    this.recoil = 0;
    this.hx = this.hz = this.hvx = this.hvz = 0;
    this.stag = 0;
    this.stunT = 0;
    this.shield = kind === 'bouncer';
    this.shieldHp = 3;
    this.lost = {};
    this.spawn = o;
    this.flash = 0;
    this.eyeC = new THREE.Color(K.eye);
    this.eyeK = 1;
    this.id = 9 + (IDN++ % 10);
    this.poseT = -1;
    this.spin = 0;
    this.tilt = 0;
    this.stuck = 0;
    this.role = null;
    this.tgt = null;
    this.relay = !!o.relay;
    this.sp = K.speed * G.diff.enemySpeed;
    this.phase = R() * 9;
    this.build();
    this.pose(0, true);
  }
  build() {
    const k = this.kind,
      m = (this.mat = takeMat());
    m.uniforms.uId.value = this.id;
    m.uniforms.uTint.value.set(1, 1, 1, 0);
    const j = (this.j = {});
    const grp = (n, p, x, y, z) => {
      const g = (j[n] = new THREE.Group());
      g.position.set(x, y, z);
      p.add(g);
      return g;
    };
    const mesh = (p, g) => {
      const q = new THREE.Mesh(g, m);
      p.add(q);
      return q;
    };
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(this.K.sc);
    const b = k === 'bouncer' ? 1.25 : 1;
    const body = grp('body', root, 0, 0.97, 0);
    const hips = grp('hips', body, 0, 0, 0);
    mesh(hips, pelvisGeo(k));
    for (const [n, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const l = grp('leg' + n, hips, s * 0.095 * b, -0.07, 0);
      mesh(l, thighGeo(k));
      const q = grp('knee' + n, l, 0, -0.43, 0);
      mesh(q, shinGeo(k));
    }
    const chest = grp('chest', body, 0, 0.05, 0);
    this.torso = mesh(chest, torsoGeo(k, ''));
    const head = grp('head', chest, 0, 0.57, 0);
    this.headM = mesh(head, headGeo(k, ''));
    this.eyes = new THREE.Mesh(
      eyesGeo(k),
      (this.eyeMat = eyeMats.pop() || toonMat({ id: 8, rim: 0, nopat: true, glow: 1 })),
    );
    this.eyeMat.uniforms.uId.value = this.id;
    head.add(this.eyes);
    for (const [n, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const a = grp('arm' + n, chest, s * 0.27 * b, 0.45, 0);
      mesh(a, upperGeo(k));
      const e = grp('elb' + n, a, 0, -0.28, 0);
      mesh(e, foreGeo(k, n));
    }
    if (k === 'bouncer') {
      const s = grp('shield', chest, 0.02, 0.05, 0.52);
      this.shieldM = mesh(s, shieldGeo(''));
    }
    G.gfx.scene.add(root);
    this.vol = [
      ['head', 'head', 0, 0.19, 0.02, 0.17, 0.2, 0.2],
      ['chest', 'torso', 0, 0.27, 0, 0.27 * b, 0.3, 0.17 * b],
      ['hips', 'torso', 0, -0.03, 0, 0.18 * b, 0.13, 0.14 * b],
      ['armL', 'arm', 0, -0.12, 0, 0.1, 0.2, 0.1],
      ['armR', 'arm', 0, -0.12, 0, 0.1, 0.2, 0.1],
      ['elbL', 'arm', 0, -0.2, 0, 0.09, 0.22, 0.09],
      ['elbR', 'arm', 0, -0.2, 0, 0.09, 0.22, 0.09],
      ['legL', 'leg', 0, -0.21, 0, 0.11, 0.24, 0.12],
      ['legR', 'leg', 0, -0.21, 0, 0.11, 0.24, 0.12],
      ['kneeL', 'leg', 0, -0.23, 0.03, 0.1, 0.26, 0.15],
      ['kneeR', 'leg', 0, -0.23, 0.03, 0.1, 0.26, 0.15],
    ];
    if (k === 'bouncer') this.vol.unshift(['shield', 'shield', 0, 0, 0, 0.46, 0.84, 0.09]);
    if (k === 'camera') this.vol[0] = ['head', 'head', 0, 0.22, 0.1, 0.18, 0.26, 0.32];
  }
  get cx() {
    return this.x;
  }
  get cy() {
    return this.y + this.h * 0.6;
  }
  headPos(v) {
    if (this.poseT < 0) this.pose(0, true);
    this.root.updateMatrixWorld(true);
    return v.set(0, 0.2, 0.05).applyMatrix4(this.j.head.matrixWorld);
  }
  aimPos(v) {
    return v.set(
      this.x,
      this.y + (this.state === 'stagger' ? 1.4 : this.kind === 'camera' ? 1.75 : 1.76 * this.K.sc),
      this.z,
    );
  }
  takeHit(d, part, dir, h) {
    return this.hurt(d, part, dir, 'gun', h);
  }
  zap(dur, d) {
    if (!this.alive) return;
    if (this.shield) {
      this.dropShield({ x: 0, z: 0 });
    }
    this.hurt(d, 'torso', { x: 0, y: 0, z: 0 }, 'special', { force: 0 });
    if (this.alive) {
      this.drop();
      this.stunT = dur;
      if (this.state === 'launched') return;
      this.state = 'stagger';
      this.stagDur = 0.1;
      this.t = 0;
    }
  }
  // ---- hit test against posed parts ----
  rayTest(ox, oy, oz, dx, dy, dz, max) {
    // broad phase then part boxes
    const cy = this.y + this.h * 0.5;
    const px = this.x - ox,
      py = cy - oy,
      pz = this.z - oz;
    const t = px * dx + py * dy + pz * dz;
    if (t < -1.6 || t > max + 1.6) return null;
    const qx = px - dx * t,
      qy = py - dy * t,
      qz = pz - dz * t;
    if (qx * qx + qy * qy + qz * qz > 2.2) return null;
    if (G.headless) this.pose(0, true);
    this.root.updateMatrixWorld(true);
    let best = max,
      hit = null;
    for (const v of this.vol) {
      if (this.lost[v[0]]) continue;
      const J = this.j[v[0]];
      if (!J || (v[0] === 'shield' && !this.shield)) continue;
      _m.copy(J.matrixWorld).invert();
      _o.set(ox, oy, oz).applyMatrix4(_m);
      _d.set(ox + dx, oy + dy, oz + dz)
        .applyMatrix4(_m)
        .sub(_o);
      const q = slab(_o.x - v[2], _o.y - v[3], _o.z - v[4], _d.x, _d.y, _d.z, v[5], v[6], v[7]);
      if (q >= 0 && q < best) {
        best = q;
        hit = v;
      }
    }
    return hit ? { t: best, part: hit[1], joint: hit[0], e: this } : null;
  }
  // ---- brain ----
  wake() {
    if (this.awake || !this.alive) return;
    this.awake = true;
    this.state = this.spawn.emerge ? 'emerge' : 'move';
    this.t = 0;
    if (this.spawn.emerge) G.audio.at('alert', this.x, 1.6, this.z);
    else if (R() < 0.5) G.audio.at('alert', this.x, 1.6, this.z, 0.5);
  }
  update(dt) {
    if (!this.alive) return this.updateDead(dt);
    const p = G.player;
    this.t += dt;
    this.poseT = -1;
    this.flash = Math.max(0, this.flash - dt * 9);
    const dx = p.x - this.x,
      dz = p.z - this.z,
      dist = (this.dist = Math.hypot(dx, dz));
    this.cd -= dt;
    this.lastSeen += dt;
    if ((this.seeT -= dt) <= 0) {
      this.seeT = 0.13;
      this.see = dist < 34 && G.world.clearLine(this.x, this.y + 1.5, this.z, p.x, p.y + 1.2, p.z);
      if (this.see) this.lastSeen = 0;
    }
    if (!this.awake) {
      if (this.spawn.emerge ? G.ep.phase === 'live' && G.ep.stTime > 0.3 : (this.see && dist < 15) || dist < 5)
        this.wake();
      this.settle(dt);
      return;
    }
    const st = this.state;
    const faceTo = (x, z, k = 9) => {
      const a = Math.atan2(x - this.x, z - this.z);
      this.yaw += clamp(wrapPi(a - this.yaw), -k * dt, k * dt);
    };
    if (this.stunT > 0) {
      this.stunT -= dt;
      this.drop();
      if (R() < dt * 9)
        G.fx.bolt(
          V3(this.x + rr(-0.3, 0.3), this.y + rr(0.3, 1.8), this.z + rr(-0.3, 0.3)),
          V3(this.x + rr(-0.3, 0.3), this.y + rr(0.3, 1.8), this.z + rr(-0.3, 0.3)),
          0x7ff7f0,
          0.1,
          0.02,
          0.12,
        );
      this.settle(dt);
      if (this.stunT <= 0) {
        this.state = 'move';
        this.cd = 0.5;
      }
      return;
    }
    if (st === 'launched') return this.fly3(dt);
    if (st === 'leap') {
      const L = this.leap;
      L.t += dt;
      const u = clamp(L.t / L.d);
      this.x = lerp(L.x0, L.x1, u);
      this.z = lerp(L.z0, L.z1, u);
      this.y = lerp(L.y0, L.y1, u) + Math.sin(u * Math.PI) * L.h;
      this.walk += dt * 14;
      this.moving = 1;
      faceTo(p.x, p.z, 8);
      if (u >= 1) {
        this.state = 'move';
        this.t = 0;
        this.vy = 0;
        this.vx = this.vz = 0;
        this.cd = rr(0.35, 0.8);
        G.audio.at('land', this.x, 0, this.z);
        G.fx.smoke(this.x, 0.1, this.z, 3, 0xb7a9d8, 0.3);
      }
      return;
    }
    if (st === 'hooked') {
      this.drop();
      const d = Math.hypot(dx, dz);
      const tx = p.x + p.fx * 1.7,
        tz = p.z + p.fz * 1.7;
      const ex = tx - this.x,
        ez = tz - this.z,
        l = Math.hypot(ex, ez);
      const v = Math.min(l, 26 * dt);
      G.world.move(this, (ex / (l || 1)) * v, (p.y + 0.1 - this.y) * Math.min(1, dt * 12), (ez / (l || 1)) * v, {
        step: 0.5,
      });
      faceTo(p.x, p.z, 20);
      if (l < 0.35 || this.t > 0.8) {
        this.state = 'stagger';
        this.t = 0;
        this.stag = 1;
        this.stagDur = 1.3;
      }
      return;
    }
    if (st === 'stagger') {
      this.drop();
      this.stag = Math.min(1, this.stag + dt * 8);
      this.settle(dt);
      if (this.t > (this.stagDur || 1)) {
        this.state = 'move';
        this.t = 0;
        this.cd = Math.max(this.cd, 0.45);
      }
      return;
    }
    this.stag = damp(this.stag, 0, 8, dt);
    if (st === 'getup') {
      this.settle(dt);
      this.tilt = damp(this.tilt, 0, 9, dt);
      if (this.t > 0.7) {
        this.state = 'move';
        this.t = 0;
        this.tilt = 0;
      }
      return;
    }
    if (st === 'emerge') {
      const g = this.spawn.to;
      this.aim = damp(this.aim, 0.3, 6, dt);
      const ex = g.x - this.x,
        ez = g.z - this.z,
        l = Math.hypot(ex, ez);
      if (l > 0.15 && this.t < 2.2) {
        this.go(ex / l, ez / l, 3.4, dt);
        faceTo(p.x, p.z, 8);
      } else {
        this.state = 'move';
        this.t = 0;
        this.cd = 0.5;
      }
      this.gravity(dt);
      return;
    }
    if (this.spawn.dummy) {
      // range target: paces near its mark, never attacks
      this.hm ||= { x: this.x, z: this.z };
      const gx = this.hm.x + Math.sin(this.phase + this.t * 0.7) * 0.55,
        dx2 = gx - this.x,
        dz2 = this.hm.z - this.z,
        l = Math.hypot(dx2, dz2);
      this.aim = damp(this.aim, 0.5, 4, dt);
      faceTo(p.x, p.z, 4);
      this.go(l > 0.12 ? dx2 / l : 0, l > 0.12 ? dz2 / l : 0, Math.min(1.1, l * 3), dt);
      if (this.fly) this.y = damp(this.y, this.hoverY(), 2.5, dt);
      else this.gravity(dt);
      return;
    }
    if (this.kind === 'camera') this.brainCamera(dt, dist, faceTo);
    else if (this.kind === 'runner') this.brainRunner(dt, dist, faceTo);
    else if (this.kind === 'bouncer') this.brainBouncer(dt, dist, faceTo);
    else this.brainUsher(dt, dist, faceTo);
    if (this.kind !== 'camera') this.gravity(dt);
  }
  target() {
    return this.relay && G.ep.relayPos ? G.ep.relayPos : G.player;
  }
  drop() {
    if (this.token) {
      this.token = false;
      G.dir.release(this);
    }
    this.charge = 0;
    this.whine?.stop();
    this.whine = null;
  }
  settle(dt) {
    this.vx *= Math.exp(-9 * dt);
    this.vz *= Math.exp(-9 * dt);
    if (this.kind === 'camera') {
      const ty = this.hoverY();
      this.y = damp(this.y, ty + (this.stunT > 0 ? -0.6 : 0), 3, dt);
      G.world.move(this, this.vx * dt, 0, this.vz * dt);
    } else this.gravity(dt, true);
  }
  hoverY() {
    const f = G.world.floorY(this.x, this.z, Math.min(3.5, this.y + 0.3));
    /* never climb onto roofs: the player could not see it there */ return (
      Math.max(0, f) + this.baseY - 1.1 + Math.sin(this.phase + this.t * 1.7) * 0.16
    );
  }
  gravity(dt, slide) {
    this.vy -= 20 * dt;
    const r = G.world.move(this, slide ? this.vx * dt : 0, this.vy * dt, slide ? this.vz * dt : 0, { step: 0.4 });
    if (r.ground) {
      this.vy = 0;
      this.grounded = true;
    } else this.grounded = false;
    if (this.y < -2.5) this.fallKill();
  }
  fallKill() {
    G.fx.word('BOOT!', this.x, 0.6, this.z, 1);
    this.die('hazard', { x: 0, z: 0, y: 0 }, 0, 'pit');
  }
  go(dx, dz, sp, dt) {
    // steer with separation, refuse pit edges
    for (const e of G.enemies)
      if (e !== this && e.alive && Math.abs(e.y - this.y) < 1.6) {
        const ex = this.x - e.x,
          ez = this.z - e.z,
          d = Math.hypot(ex, ez),
          m = this.r + e.r + 0.3;
        if (d < m && d > 0.01) {
          dx += (ex / d) * (m - d) * 2.4;
          dz += (ez / d) * (m - d) * 2.4;
        }
      }
    const k = damp(0, 1, 9, dt);
    this.vx = lerp(this.vx, dx * sp, k);
    this.vz = lerp(this.vz, dz * sp, k);
    const n = G.world.nav;
    if (!this.fly && n && this.y < 0.6) {
      const c = G.world.cellOf(
        this.x + this.vx * dt + Math.sign(this.vx) * 0.3,
        this.z + this.vz * dt + Math.sign(this.vz) * 0.3,
      );
      if (c >= 0 && n.t[c] === 2 && G.world.floorY(this.x, this.z) > -1) {
        this.vx *= -0.2;
        this.vz *= -0.2;
      }
    }
    const ox = this.x,
      oz = this.z;
    const r = G.world.move(this, this.vx * dt, 0, this.vz * dt, { step: 0.4 });
    const mv = Math.hypot(this.x - ox, this.z - oz);
    this.walk += (mv * (this.kind === 'runner' ? 2.7 : 3.5)) / this.K.sc;
    this.moving = damp(this.moving || 0, clamp(mv / dt / 3), 10, dt);
    if (r.hx || r.hz) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt);
    return r;
  }
  path(tx, tz, sp, dt) {
    const w = G.world;
    let gx = tx,
      gz = tz;
    const c = w.cellOf(tx, tz);
    if (c < 0 || !w.walkLine(this.x, this.z, c, 'foe')) {
      const f = this.relay ? G.dir.fieldR() : G.dir.fieldP();
      const q = w.descend(f, this.x, this.z, 7, out, 'foe');
      if (q) {
        gx = q.x;
        gz = q.z;
      }
    }
    const dx = gx - this.x,
      dz = gz - this.z,
      l = Math.hypot(dx, dz);
    if (l < 0.12) {
      this.go(0, 0, 0, dt);
      return l;
    }
    this.go(dx / l, dz / l, sp, dt);
    return Math.hypot(tx - this.x, tz - this.z);
  }
  pickGoal(dist) {
    // advance, flank or take cover
    const p = this.target(),
      w = G.world;
    const roll = R();
    this.goalT = rr(1.1, 2.2);
    let best = null;
    if (roll < 0.3 && dist < 14) {
      let bs = 1e9;
      for (const c of w.query(this.x - 6, this.z - 6, this.x + 6, this.z + 6).slice()) {
        if (c.y1 < 0.9 || c.y0 > 0.3 || c.x1 - c.x0 > 4 || c.z1 - c.z0 > 4) continue;
        const mx = (c.x0 + c.x1) / 2,
          mz = (c.z0 + c.z1) / 2;
        const l = Math.hypot(mx - p.x, mz - p.z);
        if (l < 3) continue;
        const ux = (mx - p.x) / l,
          uz = (mz - p.z) / l;
        const s = Math.max(c.x1 - c.x0, c.z1 - c.z0) / 2 + 0.7;
        const gx = mx + ux * s,
          gz = mz + uz * s;
        const cell = w.cellOf(gx, gz);
        if (cell < 0 || w.nav.t[cell] !== 1 || !w.walkLine(this.x, this.z, cell, 'foe')) continue;
        const d = Math.hypot(gx - this.x, gz - this.z);
        if (d < bs) {
          bs = d;
          best = { x: gx, z: gz, cover: true };
        }
      }
      if (best) {
        this.role = 'cover';
        this.goalT = rr(1.3, 2);
      }
    }
    if (!best && roll < 0.72) {
      const side = this.id % 2 ? 1 : -1;
      const a = Math.atan2(this.x - p.x, this.z - p.z) + side * rr(0.7, 1.5);
      const rd = rr(3.5, 6);
      const gx = p.x + Math.sin(a) * rd,
        gz = p.z + Math.cos(a) * rd;
      const cell = w.cellOf(gx, gz);
      if (cell >= 0 && w.nav.t[cell] === 1 && w.walkLine(this.x, this.z, cell, 'foe')) {
        best = { x: gx, z: gz };
        this.role = 'flank';
      }
    }
    if (!best) {
      const l = Math.max(dist, 0.1),
        rd = Math.min(l * 0.7, 5);
      best = { x: p.x + ((this.x - p.x) / l) * rd, z: p.z + ((this.z - p.z) / l) * rd };
      this.role = 'advance';
    }
    this.goal = best;
  }
  tele(d) {
    return Math.max(0.42, d * G.diff.tele);
  }
  // the pistol arm needs room: never aim with the gun inside a wall or door frame
  gunClear(p, dt) {
    if ((this.gcT = (this.gcT || 0) - dt) > 0) return this.gc;
    this.gcT = 0.1;
    const a = Math.atan2(p.x - this.x, p.z - this.z),
      s = Math.sin(a),
      c = Math.cos(a),
      k = this.K.sc || 1,
      sx = this.x - c * 0.3 * k,
      sz = this.z + s * 0.3 * k,
      mx = sx + s * 1.05 * k,
      mz = sz + c * 1.05 * k,
      y = this.y + 1.4 * k,
      w = G.world;
    return (this.gc =
      w.clearLine(this.x, y, this.z, sx, y, sz) &&
      w.clearLine(sx, y, sz, mx, y, mz) &&
      !w.overlaps(mx, y - 0.05, mz, 0.07, 0.1) &&
      w.clearLine(mx, y, mz, p.x, (p.y || 0) + 1.2, p.z));
  }
  brainUsher(dt, dist, face) {
    const p = this.target(),
      td = p === G.player ? dist : Math.hypot(p.x - this.x, p.z - this.z);
    const see = p === G.player ? this.see : G.world.clearLine(this.x, this.y + 1.4, this.z, p.x, 1.3, p.z);
    if (this.state === 'tele') {
      this.aim = damp(this.aim, 1, 14, dt);
      face(p.x, p.z, 7);
      this.charge = clamp(this.t / this.teleD);
      this.go(0, 0, 0, dt);
      if (this.t >= this.teleD) {
        this.shots--;
        this.fire(p);
        this.recoil = 1;
        if (this.shots > 0) {
          this.t = this.teleD - 0.16;
        } else {
          this.drop();
          this.state = 'move';
          this.t = 0;
          this.cd = rr(1.1, 2.1) * G.diff.cd;
          this.pickGoal(dist);
        }
      }
      return;
    }
    const gc = see && this.gunClear(p, dt);
    this.aim = damp(this.aim, gc ? 0.55 : 0.05, 5, dt);
    face(p.x, p.z, 6);
    this.goalT -= dt;
    if (!this.goal || this.goalT <= 0) this.pickGoal(dist);
    const far = !see || td > 13 || (!gc && td > 1.6);
    const g = far ? { x: p.x, z: p.z } : this.goal;
    const l = this.path(g.x, g.z, this.sp * (far ? 1.25 : 1), dt);
    if (!far && l < 0.5) {
      this.goalT -= dt * 2;
      if (this.goal.cover && this.goalT < 0.3) {
        this.cd = Math.min(this.cd, 0.1);
        this.goal = null;
      }
    }
    if (this.cd <= 0 && see && (gc || td < 1.6) && td < 17 && G.dir.request(this)) {
      this.state = 'tele';
      this.t = 0;
      this.teleD = this.tele(0.62);
      this.shots = R() < 0.35 ? 2 : 1;
      G.audio.at('charge', this.x, this.y + 1.4, this.z);
    }
  }
  fire(p) {
    const v = this.muzzlePos(_v);
    const lead = p === G.player ? 0.16 : 0;
    const tx = p.x + (p.vx || 0) * lead * rr(0.3, 1),
      ty = p === G.player ? p.y + p.h * 0.62 : 1.3,
      tz = p.z + (p.vz || 0) * lead * rr(0.3, 1);
    const d = Math.hypot(tx - v.x, ty - v.y, tz - v.z) || 1;
    const s = 0.035;
    G.shots.add(
      v.x,
      v.y,
      v.z,
      (tx - v.x) / d + rr(-s, s),
      (ty - v.y) / d + rr(-s, s) * 0.5,
      (tz - v.z) / d + rr(-s, s),
      17,
      1,
      this,
    );
    G.fx.sprite({ tex: 'mz1', x: v.x, y: v.y, z: v.z, size: 0.6, life: 0.07 });
    G.fx.light(v.x, v.y, v.z, 5, 0xff4060, 0.08);
    G.audio.at('foeShot', v.x, v.y, v.z);
  }
  muzzlePos(v) {
    if (G.headless)
      return v.set(
        this.x + Math.sin(this.yaw) * 0.7 - Math.cos(this.yaw) * 0.2,
        this.y + 1.42,
        this.z + Math.cos(this.yaw) * 0.7 + Math.sin(this.yaw) * 0.2,
      );
    this.root.updateMatrixWorld(true);
    return v.set(0, -0.4, 0.38).applyMatrix4(this.j.elbR.matrixWorld);
  }
  brainBouncer(dt, dist, face) {
    const p = this.target(),
      td = p === G.player ? dist : Math.hypot(p.x - this.x, p.z - this.z);
    this.aim = damp(this.aim, this.shield ? 1 : 0.4, 6, dt);
    if (this.state === 'tele') {
      face(p.x, p.z, this.t < this.teleD * 0.7 ? 5 : 0);
      this.charge = clamp(this.t / this.teleD);
      this.go(0, 0, 0, dt);
      if (this.t >= this.teleD) {
        this.state = 'bash';
        this.t = 0;
        this.hit = false;
        G.audio.at('whoosh', this.x, 1.3, this.z);
      }
      return;
    }
    if (this.state === 'bash') {
      const d = this.long ? 0.55 : 0.2;
      const sp = this.long ? 10 : 7.5;
      const sx = Math.sin(this.yaw),
        sz = Math.cos(this.yaw);
      this.vx = sx * sp;
      this.vz = sz * sp;
      const n = G.world.nav,
        c = n ? G.world.cellOf(this.x + sx * 0.7, this.z + sz * 0.7) : -1;
      const r =
        c >= 0 && n.t[c] === 2 ? { hx: true } : G.world.move(this, this.vx * dt, 0, this.vz * dt, { step: 0.4 });
      this.walk += dt * 26;
      const pl = G.player;
      const px = pl.x - this.x,
        pz = pl.z - this.z,
        q = Math.hypot(px, pz);
      if (!this.hit && q < 1.35 && Math.abs(pl.y - this.y) < 1.5 && (px * sx + pz * sz) / (q || 1) > 0.2) {
        this.hit = true;
        pl.hurt(2, this.x, this.y + 1.2, this.z, this);
        pl.push(sx * 8, 3, sz * 8);
      }
      if (this.relay && !this.hit && td < 1.7) {
        this.hit = true;
        G.ep.hitRelay(8, this);
      }
      if (this.t > d || r.hx || r.hz) {
        this.state = 'recover';
        this.t = 0;
        this.drop();
        this.cd = rr(1, 1.7) * G.diff.cd;
      }
      return;
    }
    if (this.state === 'recover') {
      this.go(0, 0, 0, dt);
      this.charge = 0;
      if (this.t > 0.45) {
        this.state = 'move';
        this.t = 0;
      }
      return;
    }
    face(p.x, p.z, this.shield ? 3.1 : 5);
    if (td > 1.5) this.path(p.x, p.z, this.sp * (td > 9 ? 1.5 : 1), dt);
    else this.go(0, 0, 0, dt);
    if (this.cd <= 0 && td < 7 && (p !== G.player || this.see)) {
      const lo = td > 2.7;
      if ((!lo || (td > 3.6 && R() < 0.04)) && G.dir.request(this, true)) {
        this.long = lo;
        this.state = 'tele';
        this.t = 0;
        this.teleD = this.tele(lo ? 0.7 : 0.55);
        G.audio.at('grunt', this.x, 1.6, this.z);
      }
    }
  }
  brainRunner(dt, dist, face) {
    const p = this.target(),
      td = p === G.player ? dist : Math.hypot(p.x - this.x, p.z - this.z);
    if (this.state === 'tele') {
      this.charge = clamp(this.t / this.teleD) * 0.6;
      face(p.x, p.z, 9);
      this.go(0, 0, 0, dt);
      this.whine?.set(this.charge, this);
      if (this.t >= this.teleD) {
        this.state = 'charge';
        this.t = 0;
      }
      return;
    }
    if (this.state === 'charge') {
      this.charge = 0.6 + clamp(this.t / 2.6) * 0.4;
      this.whine?.set(this.charge, this);
      face(p.x, p.z, 4.5);
      const sx = Math.sin(this.yaw),
        sz = Math.cos(this.yaw);
      const l = td < 6 ? this.go(sx, sz, 9.2 * G.diff.enemySpeed, dt) : this.path(p.x, p.z, 9 * G.diff.enemySpeed, dt);
      const d3 = Math.hypot(td, p === G.player ? p.y - this.y : 0);
      if (d3 < 1.45 || this.t > 3.4 || (l && l.hx && l.hz)) this.explode();
      return;
    }
    face(p.x, p.z, 8);
    this.path(p.x, p.z, this.sp, dt);
    if (this.cd <= 0 && td < 12 && (p !== G.player || this.see)) {
      this.state = 'tele';
      this.t = 0;
      this.teleD = this.tele(0.75);
      this.whine = G.audio.whine(this);
    }
  }
  explode() {
    this.drop();
    const x = this.x,
      y = this.y + 0.9,
      z = this.z;
    this.alive = true;
    G.fx.boom(x, y, z, 2.6);
    G.audio.at('boom', x, y, z);
    const p = G.player;
    const d = Math.hypot(p.x - x, (p.y + 0.9 - y) * 0.7, p.z - z);
    this.hp = 0;
    this.die('self', { x: 0, y: 1, z: 0 }, 5, 'boom');
    if (d < 2.7) p.hurt(2, x, y, z, this);
    if (this.relay && G.ep.relayPos && Math.hypot(G.ep.relayPos.x - x, G.ep.relayPos.z - z) < 3.2)
      G.ep.hitRelay(14, this);
    G.ep.blast(x, y, z, 3, 80, 'hazard', this);
  }
  brainCamera(dt, dist, face) {
    const p = this.target();
    this.aim = damp(this.aim, 0.8, 5, dt);
    face(p.x, p.z, this.state === 'tele' && this.t > this.teleD - 0.24 ? 0 : 6);
    if (this.state === 'tele') {
      this.charge = clamp(this.t / this.teleD);
      const lockT = this.teleD - 0.24;
      if (!this.tgt) this.tgt = { x: p.x, y: p === G.player ? p.y + 1 : 1.2, z: p.z };
      if (this.t < lockT) {
        const k = 1 - Math.exp(-dt * 6.5);
        this.tgt.x = lerp(this.tgt.x, p.x, k);
        this.tgt.y = lerp(this.tgt.y, p === G.player ? p.y + p.h * 0.6 : 1.2, k);
        this.tgt.z = lerp(this.tgt.z, p.z, k);
      } else if (!this.locked) {
        this.locked = true;
        G.audio.at('lock', this.x, this.y + 1.5, this.z);
      }
      this.go(0, 0, 0, dt);
      this.y = damp(this.y, this.hoverY(), 3, dt);
      if (this.t >= this.teleD) {
        this.beamFire();
        this.drop();
        this.state = 'move';
        this.t = 0;
        this.locked = false;
        this.cd = rr(1.7, 2.7) * G.diff.cd;
        this.goal = null;
        this.tgt = null;
      }
      return;
    }
    this.goalT -= dt;
    if (!this.goal || this.goalT <= 0) {
      this.goalT = rr(1.2, 2.4);
      for (let i = 0; i < 5; i++) {
        const a = Math.atan2(this.x - p.x, this.z - p.z) + rr(-1, 1),
          rd = rr(6, 9.5);
        const gx = p.x + Math.sin(a) * rd,
          gz = p.z + Math.cos(a) * rd;
        if (
          G.world.modAt(gx, gz) &&
          !G.world.overlaps(gx, 2, gz, 0.5, 1) &&
          G.world.clearLine(this.x, this.y + 1, this.z, gx, this.y + 1, gz)
        ) {
          this.goal = { x: gx, z: gz };
          break;
        }
      }
      if (!this.goal) this.goal = { x: this.x, z: this.z };
    }
    if (!this.see && this.lastSeen > 1) {
      this.path(p.x, p.z, this.sp * 1.5, dt);
    } else {
      const dx = this.goal.x - this.x,
        dz = this.goal.z - this.z,
        l = Math.hypot(dx, dz);
      this.go(l > 0.3 ? dx / l : 0, l > 0.3 ? dz / l : 0, this.sp, dt);
    }
    this.y = damp(this.y, this.hoverY(), 2.5, dt);
    if (this.cd <= 0 && (p !== G.player || this.see) && dist < 24 && G.dir.request(this)) {
      this.state = 'tele';
      this.t = 0;
      this.teleD = this.tele(1);
      this.tgt = null;
      G.audio.at('laser', this.x, this.y + 1.5, this.z);
    }
  }
  lensPos(v) {
    return v.set(this.x + Math.sin(this.yaw) * 0.45, this.y + 1.74, this.z + Math.cos(this.yaw) * 0.45);
  }
  beamFire() {
    const a = this.lensPos(V3()),
      t = this.tgt;
    const dx = t.x - a.x,
      dy = t.y - a.y,
      dz = t.z - a.z,
      l = Math.hypot(dx, dy, dz) || 1;
    const h = G.world.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, 40);
    const m = h ? h.t : 40;
    const b = V3(a.x + (dx / l) * m, a.y + (dy / l) * m, a.z + (dz / l) * m);
    const p = G.player;
    if (p.segHit(a, b, 0.12)) p.hurt(1, a.x, a.y, a.z, this);
    if (this.relay) G.ep.hitRelay(6, this);
    G.fx.tracer(a, b, 0.16, 0xff3344, 0.16);
    G.fx.tracer(a, b, 0.06, 0xffffff, 0.12);
    if (h) {
      G.fx.sparks(b.x, b.y, b.z, 7, 0xff6070, 5);
      if (h.c.kind === 'glass') h.c.ref.break({ x: dx / l, z: dz / l });
    }
    this.recoil = 1;
    G.audio.at('foeBeam', a.x, a.y, a.z);
  }
  // ---- physical reactions ----
  launch(vx, vy, vz, o = {}) {
    this.drop();
    if (this.state === 'bash') this.token = false;
    this.awake = true;
    this.state = 'launched';
    this.t = 0;
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    this.spin = rr(6, 11) * (R() < 0.5 ? -1 : 1);
    this.lsrc = o.src || 'kick';
    this.touched = false;
    this.yaw = Math.atan2(-vx, -vz);
    this.y += 0.08;
  }
  fly3(dt) {
    this.vy -= 15 * dt;
    const sp = Math.hypot(this.vx, this.vz);
    this.tilt = damp(this.tilt, -1.25, 7, dt);
    this.roll = (this.roll || 0) + this.spin * dt * 0.15;
    const sv = { x: this.vx, z: this.vz };
    const sh = this.h;
    this.h = 1.1;
    const r = G.world.move(this, this.vx * dt, this.vy * dt, this.vz * dt);
    this.h = sh;
    const dir = { x: sv.x / (sp || 1), z: sv.z / (sp || 1), y: 0 };
    for (const H of G.world.hazards)
      if (
        this.x + 0.3 > H.x0 &&
        this.x - 0.3 < H.x1 &&
        this.z + 0.3 > H.z0 &&
        this.z - 0.3 < H.z1 &&
        this.y + 1.2 > H.y0 &&
        this.y < H.y1
      ) {
        if (H.type === 'pit') {
          if (this.y < -1) {
            this.die('hazard', dir, 2, 'pit');
            G.audio.at('fall', this.x, -1, this.z);
            return;
          }
        } else if (sp > 1.5 || H.type === 'shredder') {
          this.hazardFx(H, dir);
          return;
        }
      }
    for (const L of G.world.lasers)
      if (L.on && segDist(this.x, this.z, L) < 0.45 && Math.abs(this.y + 0.8 - L.y) < 0.9 && sp > 3) {
        G.fx.word('ZAP!', this.x, this.y + 1.4, this.z, 1.2);
        G.audio.at('zap', this.x, 1, this.z);
        this.die('hazard', dir, 4, 'cut');
        return;
      }
    for (const e of G.enemies)
      if (
        e !== this &&
        e.alive &&
        !e.boss &&
        Math.hypot(e.x - this.x, e.z - this.z) < 0.95 &&
        Math.abs(e.y - this.y) < 1.6 &&
        sp > 4.5 &&
        !(e.state === 'launched' && e.lsrc === 'bump')
      ) {
        G.fx.word('WHAM!', this.x, this.y + 1.5, this.z, 1.3);
        G.audio.at('slam', this.x, 1, this.z);
        G.fx.stop(0.03);
        e.hurt(60, 'torso', dir, 'kick', { force: 6 });
        if (e.alive) {
          if (e.shield) e.dropShield(dir);
          e.launch(this.vx * 0.75, 3, this.vz * 0.75, { src: 'bump' });
        }
        this.vx *= 0.3;
        this.vz *= 0.3;
        this.hurt(55, 'torso', dir, 'kick', { force: 6 });
        if (!this.alive) return;
      }
    if (r.hx || r.hz) {
      const c = r.hx ? r.cx : r.cz;
      if (c.kind === 'glass') {
        c.ref.break(dir);
        this.vx = sv.x * 0.95;
        this.vz = sv.z * 0.95;
        this.vy = Math.max(this.vy, 2);
        this.out = true;
      } else if (sp > 4.5) {
        if (c.ref && c.kind === 'prop' && c.ref.d.hp < 900) G.world.breakProp(c.ref, dir, true);
        if (c.kind === 'door' && c.ref && !c.ref.locked) c.ref.kick(dir);
        G.audio.at('slam', this.x, this.y + 1, this.z);
        G.fx.word('WHAM!', this.x, this.y + 1.4, this.z, 1.3);
        G.fx.smoke(this.x + dir.x * 0.4, this.y + 1, this.z + dir.z * 0.4, 4);
        const hx = r.hx ? this.x + Math.sign(sv.x) * this.r : this.x,
          hz = r.hz ? this.z + Math.sign(sv.z) * this.r : this.z;
        G.fx.decal(
          'splat' + ((R() * 4) | 0),
          hx,
          this.y + 1,
          hz,
          r.hx ? -Math.sign(sv.x) : 0,
          0,
          r.hx ? 0 : -Math.sign(sv.z),
          1.3,
        );
        this.hurt(70 * clamp(sp / 10, 0.5, 1.3), 'torso', dir, 'kick', { force: 3 });
        if (!this.alive) return;
        this.vx *= -0.18;
        this.vz *= -0.18;
      }
    }
    if (this.out || !G.world.modAt(this.x, this.z)) {
      if (this.y < -1.2 || this.t > 1.6) {
        this.die('hazard', dir, 2, 'window');
        G.audio.at('fall', this.x, 0, this.z);
        return;
      }
    }
    if (r.ground && this.t > 0.15) {
      this.vx *= Math.exp(-5 * dt);
      this.vz *= Math.exp(-5 * dt);
      this.vy = 0;
      if (Math.hypot(this.vx, this.vz) < 2.2 || this.t > 1.5) {
        if (this.kind === 'runner' && this.charge > 0) return this.explode();
        this.state = this.kind === 'camera' ? 'stagger' : 'getup';
        this.stagDur = 0.8;
        if (this.kind === 'camera') this.tilt = 0;
        this.t = 0;
        this.roll = 0;
      }
    }
    if (this.y < -3) this.die('hazard', dir, 2, 'pit');
    if (this.t > 4) {
      this.state = 'getup';
      this.t = 0;
      this.roll = 0;
    }
  }
  hazardFx(H, dir) {
    if (H.type === 'fan') {
      H.boost = 1;
      G.fx.word('SHRED!', this.x, this.y + 1.6, this.z, 1.7);
      G.audio.at('shred', H.x, H.y, H.z);
      G.fx.coolant(this.x, this.y + 1.1, this.z, H.nx, 0.5, H.nz, 26, 7);
      G.fx.shake(0.4);
      this.die('hazard', { x: H.nx, z: H.nz, y: 0.4 }, 9, 'shred');
    } else if (H.type === 'electric') {
      G.fx.word('ZAP!', this.x, this.y + 1.6, this.z, 1.7);
      G.audio.at('zap', this.x, 1.4, this.z);
      for (let i = 0; i < 7; i++)
        G.fx.bolt(
          V3(H.x + rr(-0.6, 0.6), rr(0.5, 2.3), H.z + rr(-0.6, 0.6)),
          V3(this.x, this.y + rr(0.3, 1.6), this.z),
          0x7ff7f0,
          0.3,
          0.05,
          0.3,
        );
      G.fx.light(this.x, 1.4, this.z, 8, 0x5ff7f0, 0.3);
      this.die('hazard', { x: H.nx, z: H.nz, y: 0.3 }, 4, 'zap');
    } else if (H.type === 'shredder') {
      G.fx.word('SHRED!', this.x, this.y + 1.6, this.z, 1.7);
      G.audio.at('shred', this.x, 1, this.z);
      this.die('hazard', { x: 0, z: -1, y: 1 }, 8, 'shred');
    }
  }
  dropShield(dir) {
    if (!this.shield) return;
    this.shield = false;
    const s = this.j.shield;
    s.updateWorldMatrix(true, false);
    detach(s);
    G.fx.limb(s, dir.x * 8, 4, dir.z * 8, 0.1, 4, 8);
    this.lost.shield = true;
    G.audio.at('clang', this.x, 1.3, this.z);
    G.fx.word('CLANG!', this.x, this.y + 1.7, this.z, 1.3);
    G.fx.sparks(this.x, this.y + 1.2, this.z, 12, 0xbfe8ff, 7);
  }
  // damage in world terms. src: gun, kick, special, hazard
  hurt(d, part, dir, src, o = {}) {
    if (!this.alive) return false;
    if (!this.awake) this.wake();
    if (this.invuln) return false;
    const px = o.x ?? this.x,
      py = o.y ?? this.y + 1.2,
      pz = o.z ?? this.z;
    const f = o.force ?? 4;
    if (part === 'shield') {
      G.fx.sparks(px, py, pz, 5, 0xbfe8ff, 6);
      G.audio.at('ping', px, py, pz);
      this.hvx += 0.8;
      this.shieldHp -= d / 60;
      if (this.shieldHp < 1.5 && this.shieldM) this.shieldM.geometry = shieldGeo('x');
      if (this.shieldHp <= 0) {
        this.dropShield(dir);
        this.state = 'stagger';
        this.t = 0;
        this.stagDur = 1.1;
      }
      return false;
    }
    let k = part === 'head' ? 4 : part === 'arm' ? 0.75 : part === 'leg' ? 0.85 : 1;
    const dmg = d * k;
    this.hp -= dmg;
    this.flash = 1;
    G.fx.coolant(px, py, pz, -dir.x * 0.5, 0.2, -dir.z * 0.5, src === 'gun' ? 5 : 9, 4);
    const la = Math.atan2(dir.x, dir.z) - this.yaw;
    this.hvx += Math.cos(la) * f * 0.55;
    this.hvz += -Math.sin(la) * f * 0.55;
    if (part === 'torso' && this.torso.geometry !== torsoGeo(this.kind, 'x')) {
      this.torso.geometry = torsoGeo(this.kind, 'x');
      G.fx.bit('chunk', px, py, pz, rr(-2, 2), 2, rr(-2, 2), 0.12, this.K.suit, { sz: 0.02 });
      G.fx.bit('chunk', px, py, pz, rr(-2, 2), 3, rr(-2, 2), 0.09, this.K.suit2, { sz: 0.02 });
    }
    if (part === 'head') this.headM.geometry = headGeo(this.kind, 'x');
    if (this.hp <= 0) {
      this.die(
        src === 'gun' || src === 'special'
          ? part === 'head'
            ? 'head'
            : 'body'
          : src === 'kick'
            ? 'kick'
            : src === 'katana'
              ? 'katana'
              : 'hazard',
        dir,
        f,
        o.how || part,
        o.joint,
        { x: px, y: py, z: pz },
      );
      return true;
    }
    if (part === 'arm' && dmg > 9 && R() < 0.4 && o.joint) {
      this.loseLimb(o.joint.slice(-1) === 'L' ? 'armL' : 'armR', dir, f);
      if (this.kind === 'usher' && o.joint.slice(-1) === 'R') {
        this.cd = Math.max(this.cd, 2);
        this.disarmed = true;
      }
      this.stagger(0.9);
    } else if (part === 'leg' && dmg > 9) {
      this.stagger(1.1);
    } else if (this.hp < this.maxHp * 0.42 && !this.wasStag && this.kind !== 'runner') {
      this.wasStag = true;
      this.stagger(1.25);
    } else if (this.state === 'tele' && dmg > 25) {
      this.drop();
      this.state = 'move';
      this.cd = 0.6;
      this.t = 0;
    }
    return false;
  }
  stagger(d) {
    if (this.state === 'launched' || this.state === 'hooked') return;
    this.drop();
    this.state = 'stagger';
    this.t = 0;
    this.stagDur = d;
  }
  loseLimb(n, dir, f) {
    if (this.lost[n]) return;
    const g = this.j[n];
    if (!g || !g.parent) return;
    this.lost[n] = true;
    const child = { armL: 'elbL', armR: 'elbR', legL: 'kneeL', legR: 'kneeR' }[n];
    if (child) this.lost[child] = true;
    g.updateWorldMatrix(true, true);
    detach(g);
    G.fx.limb(
      g,
      this.vx * 0.6 + dir.x * f * 0.9 + rr(-1.5, 1.5),
      2.5 + rr(0, 3) + (dir.y || 0) * f,
      this.vz * 0.6 + dir.z * f * 0.9 + rr(-1.5, 1.5),
      n === 'head' ? 0.15 : 0.09,
      4.5,
      12,
    );
    G.fx.limbs.at(-1).drip = true;
    this.keepMat();
  }
  keepMat() {
    this.matHeld = true;
  }
  die(type, dir, f, how, joint, at) {
    if (!this.alive) return;
    this.drop();
    this.alive = false;
    this.state = 'dead';
    this.deadT = 0;
    const x = at?.x ?? this.x,
      y = at?.y ?? this.y + 1.2,
      z = at?.z ?? this.z;
    this.how = how;
    const sp = f * 0.8;
    if (this.vx * this.vx + this.vz * this.vz < 20) {
      this.vx = dir.x * sp;
      this.vz = dir.z * sp;
    }
    this.vy = Math.max(this.vy, 1.4 + f * 0.15);
    this.spinD = rr(5, 8);
    this.toppleDir = Math.cos(Math.atan2(dir.x, dir.z) - this.yaw) > 0 ? 1 : -1;
    if (this.shield) this.dropShield(dir);
    if (type === 'head' || how === 'head') {
      this.loseLimb('head', { x: dir.x, z: dir.z, y: 0.5 }, f + 2);
      G.fx.coolant(x, y, z, 0, 1.3, 0, 22, 4.5);
      this.neckT = 0.7;
      G.audio.at('headpop', x, y, z);
    } else if (how === 'shred' || how === 'boom') {
      for (const n of ['head', 'armL', 'armR', 'legL', 'legR'])
        this.loseLimb(n, { x: dir.x + rr(-0.6, 0.6), z: dir.z + rr(-0.6, 0.6), y: 0.5 }, f * rr(0.6, 1.2));
      G.fx.coolant(x, y, z, dir.x, 0.8, dir.z, 26, 6);
    } else if (how === 'katana' || how === 'cut') {
      this.sever(dir, f);
    } else if (how === 'zap') {
      G.fx.smoke(x, y, z, 6, 0x9ff5ff, 0.4);
      if (R() < 0.6) this.loseLimb('head', { x: 0, z: 0, y: 1 }, 4);
    } else {
      G.fx.coolant(x, y, z, dir.x, 0.5, dir.z, 14, 5);
      if (joint && joint !== 'chest' && joint !== 'hips')
        this.loseLimb({ elbL: 'armL', elbR: 'armR', kneeL: 'legL', kneeR: 'legR' }[joint] || joint, dir, f);
      else if (R() < 0.55) this.loseLimb(['armL', 'armR', 'head'][(R() * 3) | 0], dir, f);
    }
    if (
      this.kind === 'runner' &&
      type !== 'self' &&
      how !== 'pit' &&
      how !== 'window' &&
      (this.charge > 0 || type === 'kick' || this.lsrc)
    ) {
      const s = this;
      setTimeout0(() => {
        G.fx.boom(s.x, s.y + 0.8, s.z, 2.2);
        G.audio.at('boom', s.x, 1, s.z);
        G.ep.blast(s.x, s.y + 1, s.z, 2.8, 80, 'hazard', s);
      }, 0.05);
    }
    G.dir.release(this);
    G.ep.kill(this, type, { x: this.x, y: Math.max(this.y, -0.2) + this.h + 0.25, z: this.z, how });
  }
  sever(dir, f) {
    const c = this.j.chest;
    if (this.lost.chest) return;
    this.lost.chest = this.lost.head = this.lost.armL = this.lost.armR = this.lost.elbL = this.lost.elbR = true;
    c.updateWorldMatrix(true, true);
    detach(c);
    const s = R() < 0.5 ? -1 : 1;
    G.fx.limb(c, dir.x * f * 0.7 - dir.z * s * 2.4, 4.2, dir.z * f * 0.7 + dir.x * s * 2.4, 0.2, 4, 5);
    G.fx.limbs.at(-1).drip = true;
    G.fx.coolant(this.x, this.y + 1.05, this.z, 0, 1, 0, 24, 4.5);
  }
  updateDead(dt) {
    this.deadT += dt;
    this.poseT = -1;
    this.flash = Math.max(0, this.flash - dt * 16 - 0.02);
    if (this.neckT > 0) {
      this.neckT -= dt;
      if (R() < dt * 34)
        G.fx.bit(
          'blobs',
          this.x + rr(-0.05, 0.05),
          this.y + (this.tilt ? 1 : 1.6) * Math.cos(this.tilt || 0),
          this.z,
          rr(-1, 1),
          rr(2, 4.4),
          rr(-1, 1),
          rr(0.04, 0.11),
          PAL.mag,
          { life: 0.8, e: 0.8, splat: R() < 0.3 },
        );
    }
    const s = this.h;
    this.h = 0.5;
    this.vy -= 17 * dt;
    const r = G.world.move(this, this.vx * dt, this.vy * dt, this.vz * dt);
    this.h = s;
    if (r.ground) {
      this.vy = 0;
      const k = Math.exp(-6 * dt);
      this.vx *= k;
      this.vz *= k;
    }
    this.tilt = clamp((this.tilt || 0) + this.toppleDir * this.spinD * dt * smooth(0, 0.25, this.deadT), -1.5, 1.5);
    if (this.deadT > 2.6 || this.y < -14) this.remove();
  }
  remove() {
    if (this.gone) return;
    this.gone = true;
    this.drop();
    this.root.parent?.remove(this.root);
    if (!this.matHeld) {
      mats.push(this.mat);
      eyeMats.push(this.eyeMat);
    }
  }
  // ---- animation ----
  pose(dt, force) {
    if (this.gone) return;
    if (force && this.poseT === 0) return;
    this.poseT = 0;
    const j = this.j,
      t = this.t,
      st = this.state,
      K = this.K;
    const root = this.root;
    root.position.set(this.x, this.y, this.z);
    root.rotation.set(0, this.yaw, 0);
    const dd = Math.min(dt || 0.001, 0.05);
    this.hvx += (-this.hx * 160 - this.hvx * 13) * dd;
    this.hvz += (-this.hz * 160 - this.hvz * 13) * dd;
    this.hx = clamp(this.hx + this.hvx * dd, -0.9, 0.9);
    this.hz = clamp(this.hz + this.hvz * dd, -0.7, 0.7);
    this.recoil = damp(this.recoil, 0, 10, dd);
    const mv = this.awake && st !== 'dead' && st !== 'launched' ? clamp(this.moving || 0) : 0;
    const w = this.walk;
    const s = Math.sin(w),
      c = Math.cos(w);
    const run = this.kind === 'runner' ? 1.35 : 1;
    j.body.rotation.set(0, 0, 0);
    let by = 0.97 + Math.abs(c) * 0.045 * mv - 0.02 * mv;
    let lean = mv * 0.13 * run + (st === 'charge' ? 0.42 : 0);
    const breathe = Math.sin(this.phase + performance.now() * 0.002) * 0.012;
    const leg = (n, ph) => {
      const a = Math.sin(w + ph) * 0.72 * mv * run;
      const kn = Math.max(0, Math.cos(w + ph)) * 1.05 * mv * run + 0.06;
      j['leg' + n].rotation.set(-a - lean * 0.4, 0, n === 'L' ? 0.05 : -0.05);
      j['knee' + n].rotation.set(kn, 0, 0);
    };
    leg('L', 0);
    leg('R', Math.PI);
    j.hips.rotation.set(0, s * 0.12 * mv, 0);
    j.chest.rotation.set(lean + this.hx + breathe, -s * 0.16 * mv, this.hz);
    j.head.rotation.set(-lean * 0.7 - this.hx * 0.5, s * 0.06 * mv, -this.hz * 0.4);
    const sw = mv * (1 - this.aim * 0.8);
    let aL = [s * 0.75 * sw * run, 0, 0.1],
      eL = [-0.35 - 0.6 * sw, 0, 0],
      aR = [-s * 0.75 * sw * run, 0, -0.1],
      eR = [-0.35 - 0.6 * sw, 0, 0];
    if (this.kind === 'usher') {
      const a = this.aim,
        q = this.charge || 0;
      aR = [lerp(aR[0], -1.5 + this.recoil * -0.55 - lean, a), lerp(0, 0.12, a), lerp(-0.1, 0, a)];
      eR = [lerp(eR[0], -0.02 - (1 - q) * 0.22 * a, a), 0, 0];
      aL = [lerp(aL[0], 0.25, a), 0, lerp(0.1, 0.3, a)];
      eL = [lerp(eL[0], -1.15, a), 0, 0];
      j.chest.rotation.y += -0.35 * a;
      j.head.rotation.y += 0.35 * a;
    }
    if (this.kind === 'bouncer') {
      if (this.shield) {
        const b = st === 'tele' ? -this.charge * 0.3 : st === 'bash' ? 0.35 : 0;
        aL = [0.3 + b, -0.35, 0.06];
        eL = [-1.5, 0, -0.3];
        aR = [0.3 + b, 0.35, -0.06];
        eR = [-1.5, 0, 0.3];
        by -= 0.07;
        j.shield.position.set(
          0.02,
          0.03 + (st === 'tele' ? 0.1 * this.charge : 0),
          0.5 - (st === 'tele' ? 0.16 * this.charge : 0) + (st === 'bash' ? 0.22 : 0),
        );
        j.shield.rotation.x = st === 'bash' ? 0.25 : st === 'tele' ? -0.18 * this.charge : 0;
      } else if (st === 'tele') {
        aR = [0.9 * this.charge, 0, -0.6];
        eR = [-1.9, 0, 0];
        aL = [-1, 0, 0.1];
        eL = [-1.4, 0, 0];
        j.chest.rotation.y += -0.5 * this.charge;
      } else if (st === 'bash') {
        aR = [-1.5, 0.2, 0];
        eR = [-0.05, 0, 0];
        j.chest.rotation.y += 0.5;
      } else {
        aL = [-0.6, 0, 0.25];
        eL = [-1.6, 0, 0];
        aR = [-0.6, 0, -0.25];
        eR = [-1.6, 0, 0];
      }
    }
    if (this.kind === 'runner') {
      if (st === 'tele') {
        by -= 0.16;
        j.legL.rotation.x = -0.9;
        j.kneeL.rotation.x = 1.5;
        j.legR.rotation.x = -0.5;
        j.kneeR.rotation.x = 1.2;
        j.chest.rotation.x += 0.5;
        aL = [0.7, 0, 0.4];
        aR = [0.7, 0, -0.4];
        const sh = Math.sin(t * 60) * 0.03;
        j.chest.rotation.z += sh;
      } else if (st === 'charge') {
        aL = [0.95 + s * 0.3, 0, 0.35];
        aR = [0.95 - s * 0.3, 0, -0.35];
        eL = [-0.25, 0, 0];
        eR = [-0.25, 0, 0];
      }
    }
    if (this.kind === 'camera') {
      const sw2 = Math.sin(this.phase + t * 2.1);
      j.legL.rotation.set(0.25 + sw2 * 0.1 - this.vz * 0.02, 0, 0.07);
      j.legR.rotation.set(0.42 - sw2 * 0.1, 0, -0.07);
      j.kneeL.rotation.x = 0.55;
      j.kneeR.rotation.x = 0.8;
      aL = [-1.7, 0.2, 0.35];
      eL = [-1.05, 0, -0.5];
      aR = [-1.7, -0.2, -0.35];
      eR = [-1.05, 0, 0.5];
      const fx = Math.sin(this.yaw),
        fz = Math.cos(this.yaw);
      j.body.rotation.set((this.vx * fx + this.vz * fz) * 0.06, 0, (this.vx * fz - this.vz * fx) * -0.07);
      j.head.rotation.x =
        clamp(-Math.atan2(G.player.y + 1.2 - this.y - 1.7, Math.max(this.dist || 5, 1)), -0.8, 0.8) - this.recoil * 0.4;
      if (!G.headless && this.alive && R() < 0.25)
        G.fx.bit(
          'puff',
          this.x - fx * 0.25 + rr(-0.2, 0.2),
          this.y + 1,
          this.z - fz * 0.25 + rr(-0.2, 0.2),
          0,
          -2.4,
          0,
          0.1,
          0x8ff5ee,
          { life: 0.28, gr: 0, e: 0.8, grow: 1 },
        );
    }
    if (this.stag > 0.02 || st === 'stagger' || this.stunT > 0) {
      const q = Math.max(this.stag, this.stunT > 0 ? 1 : 0),
        wv = Math.sin(t * 9) * 0.1;
      by -= 0.12 * q;
      j.legL.rotation.x = lerp(j.legL.rotation.x, -0.55, q);
      j.kneeL.rotation.x = lerp(j.kneeL.rotation.x, 1, q);
      j.legR.rotation.x = lerp(j.legR.rotation.x, 0.1, q);
      j.kneeR.rotation.x = lerp(j.kneeR.rotation.x, 0.7, q);
      j.chest.rotation.x += 0.5 * q;
      j.chest.rotation.z += wv * q;
      j.head.rotation.x += 0.3 * q;
      aL = [lerp(aL[0], -0.1 + wv, q), 0, 0.25];
      aR = [lerp(aR[0], -0.1 - wv, q), 0, -0.25];
      eL = [lerp(eL[0], -0.5, q), 0, 0];
      eR = [lerp(eR[0], -0.5, q), 0, 0];
      if (this.stunT > 0) {
        const zz = Math.sin(t * 70) * 0.06;
        j.chest.rotation.z += zz;
        j.head.rotation.z = -zz * 3;
      }
    }
    if (st === 'launched' || st === 'getup' || st === 'dead' || st === 'hooked') {
      const f = st === 'getup' ? 0 : 1;
      const fl = st === 'dead' ? Math.max(0, 1 - this.deadT * 1.4) : 1;
      const a = Math.sin(this.phase + performance.now() * 0.017),
        b = Math.cos(this.phase + performance.now() * 0.021);
      if (f) {
        aL = [-1.9 + a * 0.5 * fl, 0, 0.9 + b * 0.4 * fl];
        aR = [-1.7 + b * 0.5 * fl, 0, -0.9 - a * 0.4 * fl];
        eL = [-0.5, 0, 0];
        eR = [-0.3, 0, 0];
        j.legL.rotation.set(-0.7 + b * 0.4 * fl, 0, 0.25);
        j.legR.rotation.set(-0.25 + a * 0.4 * fl, 0, -0.25);
        j.kneeL.rotation.x = 0.9;
        j.kneeR.rotation.x = 0.5;
        j.head.rotation.x = -0.3 + a * 0.2 * fl;
      }
    }
    j.armL.rotation.set(...aL);
    j.elbL.rotation.set(...eL);
    j.armR.rotation.set(...aR);
    j.elbR.rotation.set(...eR);
    const tl = this.tilt || 0;
    j.body.position.y = by;
    if (tl) {
      root.rotation.order = 'YXZ';
      root.rotation.x = tl;
      root.rotation.z = st === 'dead' ? this.hz : this.roll || 0;
      const lift = Math.sin(Math.abs(tl)) * 0.16;
      root.position.y += lift;
      if (st === 'launched') {
        root.position.y += 0.35;
      }
    }
    const u = this.mat.uniforms.uTint.value;
    if (this.flash > 0) u.set(1, 0.95, 0.97, this.flash * 0.75);
    else if (this.charge > 0 && this.kind === 'runner')
      u.set(1, 0.16, 0.16, Math.sin(t * (14 + this.charge * 34)) > 0 ? 0.5 : 0);
    else if (this.stunT > 0) u.set(0.4, 1, 0.95, 0.25 + 0.2 * Math.sin(t * 40));
    else if (st === 'stagger') u.set(1, 1, 1, 0.12 + 0.12 * Math.sin(t * 18));
    else u.w = 0;
    // expressive eyes: squint to aim, burn red before an attack, go wide when staggered
    const E = this.eyeMat.uniforms.uTint.value,
      q = this.charge || 0;
    const dead = !this.alive;
    if (dead) E.set(0.2, 0.15, 0.3, 1);
    else if (q > 0) {
      const f = 0.6 + 0.4 * Math.sin(t * 40);
      E.set(1, 0.16 * f, 0.16 * f, 1);
    } else E.set(this.eyeC.r, this.eyeC.g, this.eyeC.b, 1);
    const blink = Math.sin(this.phase * 3 + performance.now() * 0.0011) > 0.995 ? 0.15 : 1;
    const wide = st === 'stagger' || this.stunT > 0 || st === 'launched' ? 2 : 1 + q * 0.9;
    this.eyes.scale.set(1 + q * 0.15, 1, 1 + q * 0.1);
    if (this.kind !== 'camera') {
      this.eyes.scale.y = wide * blink;
      this.eyes.position.y = 0.236 * (1 - this.eyes.scale.y);
    }
  }
  frameFx() {
    // telegraph glints, lasers, shadows
    if (this.gone) return;
    const f = G.fx;
    const fy = G.world.floorY(this.x, this.z, this.y + 0.3);
    if (fy > -2) f.shadow(this.x, fy, this.z, this.r * 1.5, 0.5);
    if (!this.alive) return;
    const hy = this.y + this.h;
    if (this.charge > 0 && this.kind !== 'runner') {
      const p =
        this.kind === 'camera'
          ? this.lensPos(_v)
          : this.kind === 'usher'
            ? this.muzzlePos(_v)
            : _v.set(this.x, this.y + 1.6, this.z);
      const s = this.charge;
      f.quad('star', p.x, p.y, p.z, 0.25 + s * 0.75, 1, 0.35, 0.35, 1, 'add', this.t * 5);
      f.quad('warn', this.x, hy + 0.38 + Math.sin(this.t * 22) * 0.03, this.z, 0.38, 1, 1, 1, 1, 'top');
    }
    if (this.kind === 'camera' && this.state === 'tele' && this.tgt) {
      const a = this.lensPos(_v);
      const t = this.tgt;
      const dx = t.x - a.x,
        dy = t.y - a.y,
        dz = t.z - a.z,
        l = Math.hypot(dx, dy, dz) || 1;
      const h = G.world.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, 40, { see: true });
      const m = h ? h.t : 40;
      const lk = this.locked ? (Math.sin(this.t * 80) > 0 ? 1.6 : 0.4) : 0.75;
      f.line(
        a.x,
        a.y,
        a.z,
        a.x + (dx / l) * m,
        a.y + (dy / l) * m,
        a.z + (dz / l) * m,
        this.locked ? 0.034 : 0.018,
        1,
        0.14,
        0.16,
        Math.min(1, lk + 0.1),
      );
      f.beam(
        a.x,
        a.y,
        a.z,
        a.x + (dx / l) * m,
        a.y + (dy / l) * m,
        a.z + (dz / l) * m,
        this.locked ? 0.07 : 0.045,
        1,
        0.08,
        0.1,
        lk * 0.5,
      );
      f.quad('glow', a.x + (dx / l) * m, a.y + (dy / l) * m, a.z + (dz / l) * m, 0.3, 1, 0.2, 0.2, 1, 'add');
    }
    if (this.kind === 'runner' && this.charge > 0) {
      f.quad('warn', this.x, hy + 0.35, this.z, 0.42, 1, 1, 1, 1, 'top');
      f.quad('glow', this.x, this.y + 1.2, this.z, 1.2 + Math.sin(this.t * 30) * 0.4, 1, 0.2, 0.15, this.charge, 'add');
    }
    if (this.state === 'stagger' && this.dist < 7) {
      f.quad('stun', this.x, hy + 0.22, this.z, 0.55, 1, 1, 1, 1, 'top', Math.sin(this.t * 8) * 0.15);
      if (this.dist < 3.6)
        f.quad('kick', this.x, hy + 0.62, this.z, 0.62 + Math.sin(this.t * 14) * 0.04, 1, 1, 1, 1, 'top');
    }
    if (this.relay) f.quad('diamond', this.x, hy + 0.75 + Math.sin(this.t * 6) * 0.06, this.z, 0.5, 1, 1, 1, 1, 'top');
  }
}
const eyeMats = [];
export function detach(o) {
  const p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3();
  o.matrixWorld.decompose(p, q, s);
  o.parent?.remove(o);
  o.position.copy(p);
  o.quaternion.copy(q);
  o.scale.copy(s);
  G.gfx.scene.add(o);
}
function slab(ox, oy, oz, dx, dy, dz, hx, hy, hz) {
  let a = -1e9,
    b = 1e9;
  for (const [o, d, h] of [
    [ox, dx, hx],
    [oy, dy, hy],
    [oz, dz, hz],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(o) > h) return -1;
      continue;
    }
    const t0 = (-h - o) / d,
      t1 = (h - o) / d;
    a = Math.max(a, Math.min(t0, t1));
    b = Math.min(b, Math.max(t0, t1));
  }
  return a > b || b < 0 ? -1 : Math.max(a, 0);
}
export function segDist(x, z, L) {
  const dx = L.bx - L.ax,
    dz = L.bz - L.az;
  const l = dx * dx + dz * dz || 1;
  const t = clamp(((x - L.ax) * dx + (z - L.az) * dz) / l);
  return Math.hypot(x - L.ax - dx * t, z - L.az - dz * t);
}
// ---- attack slots ----
export class Director {
  constructor() {
    this.reset();
  }
  reset() {
    this.hold = new Set();
    this.melee = new Set();
    this.fp = null;
    this.fpT = -1;
    this.gap = 0;
  }
  update(dt) {
    this.fpT -= dt;
    this.frT = (this.frT || 0) - dt;
    this.gap -= dt;
    this.hunt(dt);
    for (const e of this.hold) if (!e.alive) this.hold.delete(e);
    for (const e of this.melee) if (!e.alive) this.melee.delete(e);
  }
  // standing still is never safe: when nobody is hunting the player, the nearest enemy comes looking
  hunt(dt) {
    if (G.ep?.key !== 'pilot' || G.ep.phase !== 'live') {
      this.quiet = 0;
      return;
    }
    let near = null,
      nd = 1e9;
    for (const e of G.enemies) {
      if (!e.alive) continue;
      if (e.awake) {
        this.quiet = 0;
        return;
      }
      const d = Math.hypot(e.x - G.player.x, e.z - G.player.z);
      if (d < nd) {
        nd = d;
        near = e;
      }
    }
    this.quiet = (this.quiet || 0) + dt;
    if (near && this.quiet > 1.8) {
      this.quiet = 0;
      near.wake();
    }
  }
  request(e, melee) {
    if (G.ep?.calm > 0) return false;
    const set = melee ? this.melee : this.hold;
    if (set.size >= (melee ? 1 : G.diff.slots) || this.gap > 0) return false;
    set.add(e);
    e.token = true;
    this.gap = 0.28;
    return true;
  }
  release(e) {
    this.hold.delete(e);
    this.melee.delete(e);
  }
  fieldP() {
    const p = G.player;
    if (!this.fp || this.fpT <= 0) {
      this.fpT = 0.3;
      this.fp = G.world.field(p.gx ?? p.x, p.gz ?? p.z, 'foe', this.fp);
    }
    return this.fp;
  }
  fieldR() {
    if (!this.fr || this.frT <= 0) {
      this.frT = 2;
      this.fr = G.world.field(G.ep.relayPos.x, G.ep.relayPos.z, 'foe', this.fr);
    }
    return this.fr;
  }
}
// ---- pooled enemy projectiles with swept collision ----
export class Shots {
  constructor() {
    this.a = [];
    this.free = [];
    for (let i = 0; i < 80; i++) this.free.push({});
  }
  clear() {
    while (this.a.length) this.free.push(this.a.pop());
  }
  add(x, y, z, dx, dy, dz, sp, dmg, src, o = {}) {
    const s = this.free.pop();
    if (!s) return null;
    Object.assign(s, {
      x,
      y,
      z,
      vx: dx * sp,
      vy: dy * sp,
      vz: dz * sp,
      t: 0,
      dmg,
      src,
      r: 0.1,
      life: 3,
      home: 0,
      grav: 0,
      col: 0,
      near: false,
      kind: 'bolt',
      ...o,
    });
    this.a.push(s);
    return s;
  }
  update(dt) {
    const p = G.player,
      w = G.world;
    for (let i = this.a.length - 1; i >= 0; i--) {
      const s = this.a[i];
      s.t += dt;
      let dead = s.t > s.life;
      if (!dead) {
        s.vy -= s.grav * dt;
        if (s.home) {
          const dx = p.x - s.x,
            dy = p.y + 1 - s.y,
            dz = p.z - s.z,
            l = Math.hypot(dx, dy, dz) || 1,
            v = Math.hypot(s.vx, s.vy, s.vz);
          const k = 1 - Math.exp(-s.home * dt);
          s.vx = lerp(s.vx, (dx / l) * v, k);
          s.vy = lerp(s.vy, (dy / l) * v, k);
          s.vz = lerp(s.vz, (dz / l) * v, k);
        }
        const l = Math.hypot(s.vx, s.vy, s.vz) * dt || 1e-6,
          dx = (s.vx * dt) / l,
          dy = (s.vy * dt) / l,
          dz = (s.vz * dt) / l;
        const h = w.ray(s.x, s.y, s.z, dx, dy, dz, l + s.r * 0.5);
        const a = _o.set(s.x, s.y, s.z),
          m = h ? Math.max(0, h.t) : l;
        const b = _d.set(s.x + dx * m, s.y + dy * m, s.z + dz * m);
        if (p.segHit(a, b, s.r)) {
          p.hurt(s.dmg, s.x - s.vx * 0.3, s.y, s.z - s.vz * 0.3, s.src);
          dead = true;
        } else if (h) {
          dead = true;
          if (h.c.kind === 'glass') h.c.ref.break({ x: dx, z: dz });
          else {
            G.fx.sparks(b.x, b.y, b.z, 4, 0xff6070, 4);
            if (h.c.kind === 'prop' && h.c.ref.d.hp < 30) w.hurtProp(h.c.ref, 12, b.x, b.y, b.z, { x: dx, z: dz });
            else if (Math.abs(h.nx) + Math.abs(h.nz) + Math.abs(h.ny) > 0)
              G.fx.decal('hole0', b.x, b.y, b.z, h.nx, h.ny, h.nz, 0.16);
          }
          if (s.burst) s.burst(b);
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        if (!s.near && p.alive && Math.hypot(s.x - p.x, s.y - p.y - 1.3, s.z - p.z) < 1.3) {
          s.near = true;
          G.audio.at('whizz', s.x, s.y, s.z);
        }
      }
      if (dead) {
        this.a.splice(i, 1);
        this.free.push(s);
      }
    }
  }
  frame() {
    for (const s of this.a) {
      const v = Math.hypot(s.vx, s.vy, s.vz) || 1,
        k = (s.kind === 'orb' ? 0.02 : 0.55) / v;
      G.fx.beam(s.x - s.vx * k, s.y - s.vy * k, s.z - s.vz * k, s.x, s.y, s.z, s.r * 1.1, 1, 0.12, 0.18, 1.2);
      G.fx.quad('glow', s.x, s.y, s.z, s.r * 7, 1, 0.16, 0.2, 1, 'add');
      G.fx.quad('disc', s.x, s.y, s.z, s.r * 2.2, 1, 0.93, 0.9, 1, 'spr');
      G.fx.shadow(s.x, Math.max(0, G.world.floorY(s.x, s.z, s.y)), s.z, s.r * 1.6, 0.35);
    }
  }
}
