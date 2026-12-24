// Articulated gloved hands, phone, weapons and boot. Geometry is shared by the first-person rig and the green room.
import * as THREE from 'three';
import { G, PAL, V3, TAU, lerp } from './core.js';
import { toonMat } from './gfx.js';
import { GB, M, P, loft, model, unpack } from './geom.js';
import { A } from './atlas.js';
import REVOLVER from './models/revolver.js';
import SMG from './models/smg.js';
import SHOTGUN from './models/shotgun.js';
const INK = 0x1c1630,
  CHROME = 0xd9d6ee,
  HP = Math.PI / 2,
  BRASS = 0xd9a45c;
export const STYLE = {
  rico: {
    glove: 0xf3f0e6,
    glove2: PAL.mag,
    skin: 0xedb58e,
    tip: false,
    sleeve: 0x4a3fa8,
    sleeve2: 0x6e60da,
    cuff: PAL.white,
    phone: PAL.mag,
    phone2: 0xb81f64,
    scale: 1,
    nail: 0xffe2d4,
    boot: 0xf3f0e6,
    boot2: PAL.mag,
    pant: 0x3c62b8,
  },
  jinx: {
    glove: 0x2b2450,
    glove2: PAL.teal,
    skin: 0xb9744c,
    tip: true,
    sleeve: PAL.teal,
    sleeve2: PAL.white,
    cuff: PAL.mag,
    phone: PAL.teal,
    phone2: 0x146e6b,
    scale: 0.93,
    nail: PAL.mag,
    boot: PAL.mag,
    boot2: PAL.white,
    pant: 0x2b2450,
  },
  brick: {
    glove: 0xe4dccb,
    glove2: 0xe8662e,
    skin: 0x8e5a3e,
    tip: true,
    sleeve: 0x8e5a3e,
    sleeve2: 0x6a3d2c,
    cuff: INK,
    phone: 0x6a4bd0,
    phone2: 0x45309a,
    scale: 1.17,
    nail: 0xd8a78c,
    boot: INK,
    boot2: 0xe8662e,
    pant: 0xe8662e,
  },
};
const FL = [
    [0.043, 0.027, 0.021],
    [0.047, 0.031, 0.022],
    [0.043, 0.029, 0.021],
    [0.035, 0.022, 0.018],
  ],
  FR = [0.0125, 0.0128, 0.0122, 0.0108],
  FX_ = [0.0315, 0.0105, -0.0115, -0.0315],
  FY = [0.043, 0.047, 0.043, 0.036];
const cacheG = {};
const keep = (k, f) =>
  cacheG[k] ||
  (cacheG[k] = (() => {
    const g = new GB();
    f(g);
    const b = g.build();
    b._keep = true;
    return b;
  })());
const phal = (L, r) =>
  loft(
    [
      { y: -r * 0.55, rx: r * 0.55, rz: r * 0.55 },
      { y: -r * 0.1, rx: r * 0.97, rz: r * 0.97, sq: 2.4 },
      { y: L * 0.45, rx: r * 0.9, rz: r * 0.92, sq: 2.6 },
      { y: L * 0.95, rx: r * 0.95, rz: r * 0.95, sq: 2.4 },
      { y: L + r * 0.42, rx: r * 0.62, rz: r * 0.62 },
    ].reverse(),
    9,
  );
export class Hand {
  constructor(who, s, mat) {
    const S = (this.S = STYLE[who]);
    this.s = s;
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(S.scale);
    const add = (p, k, f) => {
      const m = new THREE.Mesh(keep('h' + who + s + k, f), mat);
      p.add(m);
      return m;
    };
    add(root, 'palm', (g) => {
      g.add(
        loft(
          [
            { y: -0.05, rx: 0.029, rz: 0.0165, sq: 2.6 },
            { y: -0.03, rx: 0.036, rz: 0.0175, sq: 3 },
            { y: 0.01, rx: 0.042, rz: 0.0165, sq: 3.2 },
            { y: 0.038, rx: 0.044, rz: 0.0145, sq: 3.4 },
            { y: 0.052, rx: 0.038, rz: 0.01, sq: 3 },
          ].reverse(),
          14,
        ),
        M(),
        S.glove,
        { g: 0.25 },
      );
      g.sph(s * 0.026, -0.016, 0.01, 0.021, S.glove, { sx: 0.95, sy: 1.35, sz: 0.8, g: 0.2 });
      g.sph(-s * 0.024, -0.018, 0.008, 0.019, S.glove, { sx: 0.9, sy: 1.5, sz: 0.75, g: 0.2 });
      // back-of-hand detail
      if (who === 'rico') {
        g.cbox(0, 0.004, -0.0165, 0.05, 0.046, 0.006, 0.002, S.glove2, { g: 0.4 });
        g.add(star(0.016, 0.007), M(0, 0.004, -0.021), PAL.white, { g: 0.3 });
        for (let i = 0; i < 4; i++)
          g.cbox(FX_[i] * s, FY[i] - 0.006, -0.0145, 0.017, 0.014, 0.011, 0.004, S.glove2, { g: 0.5 });
        g.box(0, -0.034, -0.0185, 0.05, 0.009, 0.005, INK);
        g.cbox(s * 0.008, -0.034, -0.022, 0.013, 0.013, 0.005, 0.002, BRASS, { g: 0.8 });
      }
      if (who === 'jinx') {
        g.cbox(0, 0.0, -0.0175, 0.058, 0.066, 0.008, 0.003, S.glove2, { g: 0.5 });
        g.cbox(0, 0.0, -0.0225, 0.03, 0.048, 0.004, 0.001, PAL.white, { g: 0.3 });
        g.box(0, 0.0, -0.0255, 0.01, 0.05, 0.003, PAL.mag, { rz: 0.6 });
        for (let i = 0; i < 4; i++) g.sph(FX_[i] * s, FY[i] - 0.003, -0.0105, 0.0085, S.glove2, { g: 0.6 });
      }
      if (who === 'brick') {
        for (let i = 0; i < 5; i++)
          g.cbox(
            0,
            -0.036 + i * 0.0175,
            -0.001,
            0.083 - Math.abs(i - 2.4) * 0.004,
            0.0125,
            0.038,
            0.005,
            i % 2 ? S.glove : 0xcfc5b0,
            { rz: i % 2 ? 0.13 : -0.1, g: 0.05 },
          );
        g.box(0, 0.03, -0.0195, 0.05, 0.008, 0.004, S.glove2, { rz: 0.1 });
      }
    });
    this.f = [];
    for (let i = 0; i < 4; i++) {
      const j = [];
      let p = root;
      for (let k = 0; k < 3; k++) {
        const o = new THREE.Group();
        if (k === 0) o.position.set(s * FX_[i], FY[i], 0);
        else o.position.set(0, FL[i][k - 1], 0);
        p.add(o);
        const r = FR[i] * (1 - k * 0.07);
        add(o, `f${i}${k}`, (g) => {
          const bare = S.tip && k > 0;
          g.add(phal(FL[i][k], r), M(), bare ? S.skin : S.glove, { g: bare ? 0.18 : 0.25 });
          if (S.tip && k === 0) g.cyl(0, FL[i][0] * 0.86, 0, r * 1.13, 0.007, S.glove2, { seg: 9 });
          if (k === 2) {
            if (S.tip) g.cbox(0, FL[i][2] * 0.72, -r * 0.8, r * 1.25, 0.013, 0.005, 0.0018, S.nail, { g: 0.8 });
            else g.box(0, FL[i][2] * 0.5, -r * 0.86, r * 0.5, 0.014, 0.004, 0xcfc7e6);
          }
          if (!S.tip && k === 1) g.box(0, FL[i][1] * 0.45, -r * 0.9, r * 1.1, 0.003, 0.004, 0xb9b2c8);
          if (!S.tip && k === 0) g.box(0, FL[i][0] * 0.55, -r * 0.88, r * 1, 0.003, 0.004, 0xb9b2c8);
        });
        j.push(o);
        p = o;
      }
      this.f.push(j);
    }
    const T = [0.037, 0.031, 0.024],
      tj = [];
    let p = root;
    for (let k = 0; k < 3; k++) {
      const o = new THREE.Group();
      if (k === 0) o.position.set(s * 0.031, -0.024, 0.008);
      else o.position.set(0, T[k - 1], 0);
      p.add(o);
      const r = [0.0165, 0.0142, 0.0132][k];
      add(o, 't' + k, (g) => {
        const bare = S.tip && k > 0;
        g.add(phal(T[k], r), M(), bare ? S.skin : S.glove, { g: 0.22 });
        if (S.tip && k === 1) g.cyl(0, 0.002, 0, r * 1.14, 0.007, S.glove2, { seg: 9 });
        if (k === 2) {
          if (S.tip) g.cbox(0, T[2] * 0.7, -r * 0.82, r * 1.2, 0.015, 0.005, 0.0018, S.nail, { g: 0.8 });
          else g.box(0, T[2] * 0.45, -r * 0.86, r * 0.55, 0.015, 0.004, 0xcfc7e6);
        }
      });
      tj.push(o);
      p = o;
    }
    this.th = tj;
    // cuff and sleeve run down the forearm
    add(root, 'arm', (g) => {
      if (who === 'rico') {
        g.add(
          loft(
            [
              { y: -0.045, rx: 0.031, rz: 0.021 },
              { y: -0.062, rx: 0.035, rz: 0.026 },
              { y: -0.078, rx: 0.036, rz: 0.028 },
            ].reverse(),
            14,
          ),
          M(),
          S.glove,
          { g: 0.25 },
        );
        g.cyl(0, -0.081, 0, 0.041, 0.016, S.cuff, { seg: 14, r2: 0.034, g: 0.3 });
        g.add(
          loft(
            [
              { y: -0.082, rx: 0.045, rz: 0.038 },
              { y: -0.13, rx: 0.05, rz: 0.043 },
              { y: -0.17, rx: 0.047, rz: 0.043 },
              { y: -0.24, rx: 0.058, rz: 0.052 },
              { y: -0.46, rx: 0.072, rz: 0.066 },
            ].reverse(),
            14,
          ),
          M(),
          S.sleeve,
          { g: 0.45 },
        );
        for (let i = 0; i < 5; i++)
          g.box(-s * (0.047 + i * 0.003), -0.12 - i * 0.035, -0.012, 0.006, 0.02, 0.05, PAL.white, { rz: s * 0.3 });
        g.box(0, -0.16, -0.043, 0.006, 0.13, 0.006, BRASS, { g: 0.8 });
        for (let i = 0; i < 3; i++)
          g.add(star(0.014, 0.006), M(s * 0.024, -0.115 - i * 0.042, -0.043, -0.15), PAL.mag, { e: 0.2 });
      }
      if (who === 'jinx') {
        g.add(
          loft(
            [
              { y: -0.045, rx: 0.029, rz: 0.019 },
              { y: -0.1, rx: 0.033, rz: 0.028 },
              { y: -0.13, rx: 0.036, rz: 0.031 },
            ].reverse(),
            14,
          ),
          M(),
          S.glove,
          { g: 0.3 },
        );
        for (const y of [-0.062, -0.105]) {
          g.cyl(0, y, 0, 0.037, 0.013, S.cuff, { seg: 14, r2: 0.031 });
          g.cbox(0, y, -0.031, 0.018, 0.016, 0.006, 0.002, PAL.white, { g: 0.4 });
        }
        g.add(
          loft(
            [
              { y: -0.12, rx: 0.032, rz: 0.029 },
              { y: -0.2, rx: 0.037, rz: 0.035 },
            ].reverse(),
            12,
          ),
          M(),
          S.skin,
          { g: 0.15 },
        );
        for (let i = 0; i < 6; i++)
          g.add(
            loft(
              [
                { y: -0.19 - i * 0.045, rx: 0.041 + i * 0.003, rz: 0.038 + i * 0.003 },
                { y: -0.235 - i * 0.045, rx: 0.044 + i * 0.003, rz: 0.041 + i * 0.003 },
              ].reverse(),
              14,
            ),
            M(),
            i % 2 ? S.sleeve2 : S.sleeve,
            { g: 0.2 },
          );
      }
      if (who === 'brick') {
        g.add(
          loft(
            [
              { y: -0.045, rx: 0.032, rz: 0.023 },
              { y: -0.075, rx: 0.036, rz: 0.03 },
            ].reverse(),
            14,
          ),
          M(),
          S.glove,
        );
        g.add(
          loft(
            [
              { y: -0.072, rx: 0.043, rz: 0.036 },
              { y: -0.142, rx: 0.048, rz: 0.043 },
            ].reverse(),
            14,
          ),
          M(),
          S.cuff,
          { g: 0.5 },
        );
        for (let r = 0; r < 2; r++)
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU;
            g.add(
              P.cone(4),
              M(Math.cos(a) * 0.049, -0.092 - r * 0.03, Math.sin(a) * 0.043, 0, -a, -HP, 0.012, 0.014, 0.012),
              CHROME,
              { g: 0.95 },
            );
          }
        g.add(
          loft(
            [
              { y: -0.13, rx: 0.041, rz: 0.037 },
              { y: -0.2, rx: 0.055, rz: 0.052 },
              { y: -0.3, rx: 0.064, rz: 0.062 },
              { y: -0.46, rx: 0.06, rz: 0.06 },
            ].reverse(),
            14,
          ),
          M(),
          S.skin,
          { g: 0.22 },
        );
        g.box(0, -0.235, -0.053, 0.034, 0.034, 0.006, 0x4a2a52, { rz: 0.78 });
        g.box(0, -0.235, -0.0565, 0.012, 0.036, 0.004, PAL.mag, { e: 0.1 });
      }
    });
  }
  pose(p, k = 1) {
    for (let i = 0; i < 4; i++) {
      const q = p.f[i];
      for (let j = 0; j < 3; j++) {
        const o = this.f[i][j];
        o.rotation.x = lerp(o.rotation.x, q[j], k);
        if (j === 0) o.rotation.z = lerp(o.rotation.z, this.s * (q[3] || 0), k);
      }
    }
    const t = p.t,
      b = this.th;
    if (p.td) {
      const q = (this._tq ||= thumbQ(p.td, p.tr));
      for (let i = 0; i < 3; i++) b[i].quaternion.slerp(q[i], k);
      return;
    }
    b[0].rotation.set(
      lerp(b[0].rotation.x, t[0], k),
      lerp(b[0].rotation.y, this.s * t[1], k),
      lerp(b[0].rotation.z, this.s * t[2], k),
      'ZYX',
    );
    b[1].rotation.x = lerp(b[1].rotation.x, t[3], k);
    b[2].rotation.x = lerp(b[2].rotation.x, t[4], k);
  }
}
// thumb wrapped around an edge: segment directions given in phone space, nail toward the viewer
function thumbQ(dirs, rz) {
  const inv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -rz),
    par = new THREE.Quaternion();
  return dirs.map(([d, n]) => {
    const Y = V3(...d)
        .normalize()
        .applyQuaternion(inv),
      Z = V3(...n)
        .negate()
        .applyQuaternion(inv);
    Z.addScaledVector(Y, -Z.dot(Y)).normalize();
    const X = new THREE.Vector3().crossVectors(Y, Z);
    const w = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    const l = par.clone().invert().multiply(w);
    par.copy(w);
    return l;
  });
}
const star = (a, b) => {
  const p = [];
  for (let i = 0; i < 5; i++) {
    const q = (i) => {
      const r = i % 2 ? b : a,
        w = HP + (i / 10) * TAU;
      return [Math.cos(w) * r, Math.sin(w) * r];
    };
    const c = q(i * 2),
      l = q(i * 2 - 1),
      r = q(i * 2 + 1);
    p.push(
      0,
      0,
      -0.002,
      ...r,
      0,
      ...c,
      0,
      0,
      0,
      -0.002,
      ...c,
      0,
      ...l,
      0,
      0,
      0,
      0.002,
      ...c,
      0,
      ...r,
      0,
      0,
      0,
      0.002,
      ...l,
      0,
      ...c,
      0,
    );
  }
  const n = new Float32Array(p.length);
  for (let i = 0; i < n.length; i += 3) n[i + 2] = Math.floor(i / 18) % 2 ? 1 : -1;
  return { p: new Float32Array(p), n };
};
// curls: [knuckle, mid, tip, splay]; thumb: [x, y, z, mid, tip]
export const POSES = {
  grip: {
    f: [
      [0.18, 0.95, 0.55, 0],
      [1.18, 1.45, 0.75, 0],
      [1.24, 1.5, 0.8, 0],
      [1.3, 1.5, 0.85, 0],
    ],
    t: [0.62, 0.45, -0.35, 0.35, 0.3],
  },
  pull: {
    f: [
      [0.34, 1.25, 0.75, 0],
      [1.2, 1.47, 0.75, 0],
      [1.26, 1.52, 0.8, 0],
      [1.32, 1.52, 0.85, 0],
    ],
    t: [0.62, 0.45, -0.35, 0.35, 0.3],
  },
  fist: {
    f: [
      [1.25, 1.5, 0.8, 0],
      [1.28, 1.55, 0.85, 0],
      [1.3, 1.55, 0.85, 0],
      [1.34, 1.52, 0.9, 0],
    ],
    t: [0.85, 0.7, -0.35, 0.75, 0.55],
  },
  phone: {
    f: [
      [0.1, 1.32, 1.12, 0.05],
      [0.12, 1.32, 1.15, 0.0],
      [0.14, 1.35, 1.15, -0.04],
      [0.18, 1.4, 1.1, -0.1],
    ],
    tr: -1.02,
    td: [
      [
        [-0.52, 0.22, 0.82],
        [-1, 0.3, 0],
      ],
      [
        [0.28, 0.62, 0.73],
        [-0.8, 0, 0.7],
      ],
      [
        [0.86, 0.5, -0.02],
        [0, 0, 1],
      ],
    ],
    t: [0.42, -0.35, -0.55, 0.38, 0.5],
  },
  open: {
    f: [
      [0.15, 0.25, 0.2, -0.12],
      [0.1, 0.22, 0.18, -0.03],
      [0.14, 0.25, 0.2, 0.06],
      [0.2, 0.3, 0.25, 0.16],
    ],
    t: [0.2, 0.1, -0.8, 0.15, 0.1],
  },
  thumbs: {
    f: [
      [1.35, 1.6, 0.9, 0],
      [1.38, 1.6, 0.9, 0],
      [1.4, 1.6, 0.9, 0],
      [1.42, 1.55, 0.9, 0],
    ],
    t: [0.05, 0, -0.25, -0.1, -0.1],
  },
};
export const GRIP_M = (() => {
  // hand -> gun space: palm on the right rear of the grip, fingers forward then wrapping left
  const ph = 0.52;
  const Z = new THREE.Vector3(-Math.cos(ph), 0, -Math.sin(ph)),
    Y = new THREE.Vector3(Math.sin(ph), 0, -Math.cos(ph));
  const X = new THREE.Vector3().crossVectors(Y, Z);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  const tilt = new THREE.Matrix4().makeRotationX(-0.2);
  m.premultiply(tilt);
  m.setPosition(0.03, -0.046, 0.066);
  return m;
})();
// ---- weapons. barrel -z, up +y, origin at the trigger. userData holds moving groups ----
const mk = (mat, f) => {
  const g = new GB();
  f(g);
  return new THREE.Mesh(g.build(), mat);
};
const grp = (p, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
};
// Blender guns: art/<gun>.blend -> art/export_model.py -> src/models/<gun>.js. Each PART_* group becomes userData[name], nested under `parents`.
function rig(data, mat, parents = {}) {
  const r = new THREE.Group(),
    u = r.userData,
    m = model(data);
  r.add(new THREE.Mesh(m.body.geo, mat));
  for (const k of Object.keys(m).sort((a, b) => !!parents[a] - !!parents[b])) {
    if (k === 'body') continue;
    const p = parents[k],
      o = p ? m[p].at : [0, 0, 0],
      q = m[k].at;
    u[k] = grp(p ? u[p] : r, q[0] - o[0], q[1] - o[1], q[2] - o[2]);
    u[k].add(new THREE.Mesh(m[k].geo, mat));
  }
  return r;
}
export const loadGuns = () => Promise.all([REVOLVER, SMG, SHOTGUN].map(unpack)); // before the first ViewModel
export const GUNS = {
  revolver(mat) {
    const r = rig(REVOLVER, mat, { cyl: 'swing' }),
      u = r.userData;
    u.muzzle = V3(0, 0.0395, -0.3);
    u.eject = V3(0.02, 0.03, -0.04);
    return r;
  },
  smg(mat) {
    const r = rig(SMG, mat),
      u = r.userData;
    u.muzzle = V3(0, 0.034, -0.245);
    u.eject = V3(0.025, 0.045, -0.04);
    return r;
  },
  shotgun(mat) {
    const r = rig(SHOTGUN, mat, { shellL: 'barrel', shellR: 'barrel' }),
      u = r.userData;
    u.shells = [u.shellL, u.shellR];
    u.muzzle = V3(0, 0.026, -0.29);
    u.eject = V3(0, 0.05, 0);
    return r;
  },
  katana(mat) {
    const r = new THREE.Group(),
      u = r.userData;
    r.add(
      mk(mat, (g) => {
        g.push(M(0, -0.05, 0.034, -0.2, 0, 0));
        g.cyl(0, 0, 0, 0.0145, 0.2, INK, { seg: 8, r2: 0.018 });
        for (let i = 0; i < 7; i++)
          g.box(0, -0.08 + i * 0.026, 0, 0.031, 0.009, 0.037, i % 2 ? PAL.mag : PAL.white, { rx: 0.5 });
        g.cyl(0, -0.104, 0, 0.018, 0.014, BRASS, { seg: 8, g: 0.9 });
        g.cyl(0, 0.106, 0, 0.042, 0.01, BRASS, { seg: 8, g: 0.92 });
        g.cyl(0, 0.114, 0, 0.03, 0.006, INK, { seg: 8 });
        g.pop();
      }),
    );
    u.blade = grp(r, 0, -0.05, 0.034);
    u.blade.rotation.x = -0.2;
    u.blade.add(
      mk(mat, (g) => {
        for (let i = 0; i < 9; i++) {
          const y = 0.14 + i * 0.062,
            b = i * i * 0.00085;
          g.cbox(0, y, b, 0.013, 0.066, 0.036 - i * 0.0011, 0.003, PAL.white, { e: 1, rx: i * 0.024 });
          g.cbox(0, y, b - 0.0195 + i * 0.0005, 0.017, 0.066, 0.012, 0.003, PAL.mag, { e: 1, rx: i * 0.024 });
        }
        g.add(P.cone(4), M(0, 0.72, 0.078, 0.28, 0.785, 0, 0.02, 0.07, 0.026), PAL.white, { e: 1 });
      }),
    );
    u.muzzle = V3(0, 0.4, 0);
    return r;
  },
  tesla(mat) {
    const r = new THREE.Group(),
      u = r.userData;
    r.add(
      mk(mat, (g) => {
        g.cbox(0, 0.025, -0.03, 0.055, 0.07, 0.2, 0.01, 0x4b4aa0, { g: 0.5 });
        g.cbox(0, 0.03, 0.09, 0.05, 0.055, 0.06, 0.012, INK, { g: 0.4 });
        g.cyl(0, 0.036, -0.2, 0.026, 0.16, 0x9ff5ef, { rx: HP, seg: 12, e: 0.55, g: 0.6 });
        for (let i = 0; i < 5; i++)
          g.add(
            P.torus(0.12, 6, 14),
            M(0, 0.036, -0.14 - i * 0.032, 0, 0, 0, 0.072, 0.072, 0.08),
            i % 2 ? BRASS : 0xd98a4c,
            { g: 0.9 },
          );
        g.cyl(0, 0.036, -0.29, 0.034, 0.02, 0x4b4aa0, { rx: HP, seg: 12, g: 0.5 });
        for (let i = 0; i < 3; i++) {
          const a = HP + (i / 3) * TAU;
          g.rod(
            V3(Math.cos(a) * 0.028, 0.036 + Math.sin(a) * 0.028, -0.3),
            V3(Math.cos(a) * 0.012, 0.036 + Math.sin(a) * 0.012, -0.37),
            0.0055,
            CHROME,
            { g: 0.95 },
          );
          g.sph(Math.cos(a) * 0.012, 0.036 + Math.sin(a) * 0.012, -0.372, 0.008, PAL.teal, { e: 1 });
        }
        g.cbox(0, 0.072, -0.02, 0.03, 0.02, 0.1, 0.004, INK);
        g.box(0, 0.084, -0.02, 0.02, 0.004, 0.08, PAL.teal, { e: 1 });
        g.box(-0.0285, 0.025, -0.03, 0.002, 0.03, 0.12, PAL.mag, { p: 8, a: 60 });
        g.push(M(0, -0.012, 0.026, -0.2, 0, 0));
        g.cbox(0, -0.046, 0.01, 0.031, 0.092, 0.042, 0.008, INK);
        g.pop();
        g.add(P.torus(0.1, 5, 12, Math.PI), M(0, -0.008, -0.018, 0, HP, Math.PI, 0.05, 0.046, 0.046), INK);
      }),
    );
    u.muzzle = V3(0, 0.036, -0.4);
    return r;
  },
  boombox(mat) {
    const r = new THREE.Group(),
      u = r.userData;
    r.add(
      mk(mat, (g) => {
        g.push(M(0, 0.07, -0.075));
        g.cbox(0, 0, 0, 0.3, 0.15, 0.085, 0.012, 0xe9833a, { g: 0.5 });
        g.cbox(0, 0, 0, 0.306, 0.1, 0.07, 0.008, INK, { g: 0.3 });
        for (const z of [-1, 1]) {
          for (const s of [-1, 1]) {
            g.cyl(s * 0.096, -0.008, z * 0.044, 0.053, 0.012, 0x4b4670, { rx: HP, seg: 16, g: 0.8 });
            g.cyl(s * 0.096, -0.008, z * 0.049, 0.044, 0.012, INK, { rx: HP, seg: 16 });
            g.cyl(s * 0.096, -0.008, z * 0.053, 0.03, 0.012, 0x3a3158, { rx: HP, seg: 14 });
            g.sph(s * 0.096, -0.008, z * 0.055, 0.014, PAL.mag, { e: 0.4 });
          }
          g.cbox(0, -0.012, z * 0.044, 0.068, 0.044, 0.006, 0.003, 0x8f88b8, { g: 0.6 });
          g.box(0, -0.012, z * 0.0475, 0.05, 0.026, 0.002, INK);
          for (const s of [-1, 1]) g.cyl(s * 0.012, -0.012, z * 0.049, 0.007, 0.003, PAL.white, { rx: HP, seg: 8 });
          for (let i = 0; i < 7; i++)
            g.box(
              -0.03 + i * 0.01,
              0.03,
              z * 0.045,
              0.007,
              0.006 + (i % 3) * 0.006,
              0.003,
              i > 4 ? PAL.mag : PAL.teal,
              { e: 1 },
            );
        }
        for (const s of [-1, 1]) g.rod(V3(s * 0.11, 0.07, 0), V3(s * 0.1, 0.115, 0), 0.007, CHROME, { g: 0.95 });
        g.rod(V3(-0.1, 0.115, 0), V3(0.1, 0.115, 0), 0.01, INK, { seg: 8 });
        g.rod(V3(0.13, 0.07, 0.02), V3(0.2, 0.24, 0.03), 0.003, CHROME, { g: 0.95 });
        for (let i = 0; i < 5; i++)
          g.cbox(-0.04 + i * 0.02, 0.078, 0.02, 0.014, 0.01, 0.018, 0.002, i === 2 ? PAL.mag : PAL.white);
        g.pop();
        g.cbox(0, -0.008, 0.0, 0.04, 0.03, 0.08, 0.006, INK);
        g.push(M(0, -0.012, 0.026, -0.2, 0, 0));
        g.cbox(0, -0.046, 0.01, 0.031, 0.092, 0.042, 0.008, INK);
        g.pop();
        g.add(P.torus(0.1, 5, 12, Math.PI), M(0, -0.016, -0.018, 0, HP, Math.PI, 0.05, 0.046, 0.046), INK);
      }),
    );
    u.muzzle = V3(0, 0.07, -0.15);
    return r;
  },
  hook(mat) {
    const r = new THREE.Group(),
      u = r.userData;
    r.add(
      mk(mat, (g) => {
        g.cbox(0, 0.024, -0.02, 0.06, 0.062, 0.15, 0.012, 0x3f7f9c, { g: 0.5 });
        g.cyl(0.0, 0.026, 0.02, 0.038, 0.066, INK, { rz: HP, seg: 14 });
        for (const s of [-1, 1]) {
          g.cyl(s * 0.036, 0.026, 0.02, 0.042, 0.008, 0x8f88b8, { rz: HP, seg: 14, g: 0.9 });
          g.cyl(s * 0.042, 0.026, 0.02, 0.012, 0.008, PAL.mag, { rz: HP, seg: 8, e: 0.5 });
        }
        g.cyl(0, 0.026, -0.115, 0.024, 0.05, INK, { rx: HP, seg: 12, g: 0.5 });
        g.cyl(0, 0.026, -0.142, 0.028, 0.01, 0x8f88b8, { rx: HP, seg: 12, g: 0.9 });
        g.push(M(0, -0.012, 0.026, -0.2, 0, 0));
        g.cbox(0, -0.046, 0.01, 0.031, 0.092, 0.042, 0.008, INK);
        g.pop();
        g.add(P.torus(0.1, 5, 12, Math.PI), M(0, -0.008, -0.018, 0, HP, Math.PI, 0.05, 0.046, 0.046), INK);
      }),
    );
    u.head = grp(r, 0, 0.026, -0.17);
    u.head.add(
      mk(mat, (g) => {
        g.add(P.torus(0.3, 6, 12, Math.PI), M(0, 0, 0, HP, 0, 0, 0.085, 0.085, 0.085), 0xe8455a, { g: 0.6 });
        for (const s of [-1, 1]) {
          g.cbox(s * 0.0425, 0, -0.022, 0.026, 0.026, 0.044, 0.003, 0xe8455a, { g: 0.6 });
          g.cbox(s * 0.0425, 0, -0.052, 0.027, 0.027, 0.022, 0.003, CHROME, { g: 0.95 });
        }
        g.cyl(0, 0, 0.035, 0.009, 0.03, INK, { rx: HP, seg: 8 });
      }),
    );
    u.muzzle = V3(0, 0.026, -0.24);
    return r;
  },
};
export function buildPhone(who, mat, tex) {
  const S = STYLE[who],
    r = new THREE.Group();
  r.add(
    mk(mat, (g) => {
      const w = who === 'brick' ? 0.104 : 0.094,
        h = 0.172;
      g.cbox(0, 0, 0, w, h, 0.019, 0.007, S.phone, { g: 0.6 });
      g.cbox(0, 0.002, -0.002, w + 0.007, h * 0.5, 0.015, 0.004, S.phone2, { g: 0.5 });
      g.cbox(0, 0.0135, 0.0085, w - 0.009, 0.131, 0.005, 0.002, INK, { g: 0.5 });
      for (let i = 0; i < 3; i++)
        g.cbox((i - 1) * 0.022, -0.069, 0.0105, 0.016, 0.009, 0.005, 0.002, i === 1 ? PAL.white : S.phone2, { g: 0.5 });
      g.cyl(w * 0.33, h * 0.5 + 0.018, -0.002, 0.0055, 0.042, INK, { seg: 8, g: 0.5 });
      g.sph(w * 0.33, h * 0.5 + 0.041, -0.002, 0.0075, S.phone, { g: 0.7 });
      g.box(-0.022, 0.0835, 0.0098, 0.022, 0.003, 0.002, S.phone2);
      if (who === 'jinx') {
        g.add(star(0.011, 0.005), M(0.036, -0.07, 0.0125), PAL.mag, { e: 0.3 });
        g.box(-0.036, -0.07, 0.0112, 0.013, 0.004, 0.002, PAL.white, { rz: 0.6 });
      }
      if (who === 'brick')
        for (const x of [-1, 1])
          for (const y of [-1, 1])
            g.cyl(x * (w / 2 - 0.008), y * (h / 2 - 0.008), 0.0105, 0.004, 0.004, BRASS, { rx: HP, seg: 6, g: 0.9 });
      g.cbox(0, -0.0835, 0.003, w + 0.012, 0.013, 0.0275, 0.004, INK, { g: 0.2 });
      g.cbox(w * 0.28, -0.0835, 0.018, 0.015, 0.016, 0.005, 0.002, BRASS, { g: 0.9 });
    }),
  );
  const sm = toonMat({ id: 24, atlas: true, rim: 0, nofog: true, glow: 0.28 });
  sm.uniforms.uAtlas = { value: tex };
  const sg = new GB();
  sg.add(P.plane(), M(0, 0.0135, 0.0115, 0, 0, 0, 0.0795, 0.124, 1), 0xffffff, { e: 1 });
  const s = new THREE.Mesh(sg.build(), sm);
  r.add(s);
  r.userData.screen = s;
  return r;
}
export function buildBoot(who, mat) {
  // sole faces -z, toe up, shin runs back toward the camera
  const S = STYLE[who];
  return mk(mat, (g) => {
    const w = who === 'brick' ? 1.15 : 1;
    g.push(M(0, 0, 0, 0, 0, 0, w));
    g.cbox(0, 0.02, -0.035, 0.115, 0.3, 0.035, 0.012, INK);
    for (let i = 0; i < 6; i++) g.cbox(0, -0.11 + i * 0.05, -0.056, 0.1, 0.022, 0.014, 0.004, 0x3a3158);
    g.cbox(0, -0.115, -0.012, 0.1, 0.06, 0.06, 0.01, INK);
    g.add(
      loft(
        [
          { y: -0.13, rx: 0.046, rz: 0.02, z: 0.01 },
          { y: -0.09, rx: 0.052, rz: 0.05, z: 0.02 },
          { y: 0.02, rx: 0.054, rz: 0.045, z: 0.01 },
          { y: 0.1, rx: 0.057, rz: 0.034, z: -0.002 },
          { y: 0.15, rx: 0.046, rz: 0.022, z: -0.01 },
          { y: 0.168, rx: 0.024, rz: 0.01, z: -0.014 },
        ].reverse(),
        14,
      ),
      M(),
      S.boot,
      { g: 0.5 },
    );
    g.add(
      loft(
        [
          { y: 0.085, rx: 0.059, rz: 0.037, z: -0.003 },
          { y: 0.15, rx: 0.049, rz: 0.026, z: -0.01 },
          { y: 0.172, rx: 0.026, rz: 0.012, z: -0.014 },
        ].reverse(),
        14,
      ),
      M(),
      S.boot2,
      { g: 0.6 },
    );
    g.push(M(0, -0.075, 0.03, HP - 0.12, 0, 0));
    g.add(
      loft(
        [
          { y: -0.03, rx: 0.05, rz: 0.056 },
          { y: 0.1, rx: 0.054, rz: 0.058 },
          { y: 0.19, rx: 0.062, rz: 0.064 },
        ].reverse(),
        14,
      ),
      M(),
      S.boot,
      { g: 0.5 },
    );
    g.cyl(0, 0.19, 0, 0.067, 0.024, S.boot2, { seg: 14 });
    g.add(
      loft(
        [
          { y: 0.19, rx: 0.06, rz: 0.062 },
          { y: 0.32, rx: 0.078, rz: 0.08 },
          { y: 0.75, rx: 0.1, rz: 0.1 },
        ].reverse(),
        14,
      ),
      M(),
      S.pant,
      { g: 0.15 },
    );
    g.cbox(0, 0.1, -0.056, 0.05, 0.19, 0.014, 0.004, S.boot2);
    for (let i = 0; i < 5; i++)
      g.box(0, 0.03 + i * 0.036, -0.065, 0.06, 0.007, 0.009, PAL.white, { rz: i % 2 ? 0.3 : -0.3 });
    g.pop();
    for (let i = 0; i < 3; i++)
      g.box(0, -0.02 + i * 0.035, 0.058 - i * 0.008, 0.06, 0.007, 0.009, PAL.white, { rz: i % 2 ? 0.3 : -0.3 });
    if (who === 'jinx')
      for (const s of [-1, 1])
        for (const y of [-0.08, 0.09]) {
          g.cyl(s * 0.045, y, -0.075, 0.03, 0.026, PAL.teal, { rz: HP, seg: 12, g: 0.6 });
        }
    if (who === 'rico') g.add(star(0.026, 0.011), M(0, 0.1, 0.036, -0.2), PAL.white);
    g.pop();
  });
}
