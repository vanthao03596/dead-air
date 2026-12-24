// Close-up 3D runner busts for the green room. Same designs as the phone portraits, facing +Z, chin at the origin.
import * as THREE from 'three';
import { G, PAL, V3, clamp, lerp, damp, smooth, TAU } from './core.js';
import { toonMat } from './gfx.js';
import { GB, M, P, loft, extrude } from './geom.js';
import { Hand, POSES, buildPhone } from './hands.js';
const INK = 0x1c1630,
  HP = Math.PI / 2,
  BRASS = 0xd9a45c;
// tapered tube through points: hair locks, straps, moustaches, cables
export function tube(pts, rad, o = {}) {
  const seg = o.seg || 9,
    cv = new THREE.CatmullRomCurve3(pts),
    N = o.n || pts.length * 4,
    F = cv.computeFrenetFrames(N, false),
    pos = [],
    idx = [],
    fl = o.flat || 1;
  const c = new THREE.Vector3(),
    n = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    cv.getPointAt(u, c);
    const q = u * (rad.length - 1),
      k = Math.min(q | 0, rad.length - 2),
      r = lerp(rad[k], rad[k + 1], q - k);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU;
      n.copy(F.normals[i])
        .multiplyScalar(Math.cos(a) * fl)
        .addScaledVector(F.binormals[i], Math.sin(a));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  for (const [i, d] of [
    [0, 1],
    [N, -1],
  ]) {
    cv.getPointAt(i / N, c);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg);
      d > 0 ? idx.push(ci, b, a) : idx.push(ci, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const q = g.toNonIndexed();
  return { p: q.attributes.position.array, n: q.attributes.normal.array };
}
const p3 = (a) => a.map((q) => V3(...q));
const I = M();
const wrap = (k) => (v) => {
  v.z -= v.x * v.x * k;
};
const plate = (g, pts, z, d, c, k = 4, o = {}) => g.add(extrude(pts, d), M(0, 0, z), c, { def: wrap(k), ...o });
const both = (g, pts, z, d, c, k, o) => {
  for (const s of [-1, 1])
    plate(
      g,
      pts.map(([x, y]) => [x * s, y]),
      z,
      d,
      c,
      k,
      o,
    );
};
const starPts = (r, q, n = 5) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = HP + (i / (n * 2)) * TAU,
      k = i % 2 ? q : r;
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
export class Bust {
  constructor(who) {
    this.who = who;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.t = 0;
    this.m = {
      skin: toonMat({ id: 21, rim: 0.8, nofog: true }),
      hair: toonMat({ id: 22, rim: 0.85, nofog: true }),
      cloth: toonMat({ id: 23, rim: 0.8, nofog: true }),
      gear: toonMat({ id: 25, rim: 0.5, nofog: true }),
    };
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.neck = new THREE.Group();
    this.neck.position.set(0, -0.02, -0.02);
    this.root.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.set(0, 0.02, 0.02);
    this.neck.add(this.head);
    this.jaw = new THREE.Group();
    this.head.add(this.jaw);
    this.eyes = new THREE.Group();
    this.head.add(this.eyes);
    this.gum = this.mesh('hair', this.jaw, (g) => g.sph(0, 0, 0, 0.5, 0xff7ab8, { sa: 16, sb: 12, g: 0.75 }));
    this.gum.scale.setScalar(0.0001);
    this[who]();
    // the arm that shows the live phone: a mirrored left hand, so the forearm runs back to the body
    const A = (this.arm = new THREE.Group());
    this.root.add(A);
    this.mP = toonMat({ id: 24, rim: 0.5, nofog: true });
    this.phone = buildPhone(who, this.mP, G.phone.tex);
    A.add(this.phone);
    const mir = new THREE.Group();
    mir.scale.x = -1;
    A.add(mir);
    this.hand = new Hand(who, -1, toonMat({ id: 23, rim: 0.7, nofog: true }));
    const h = this.hand.root;
    h.position.set(-0.012, -0.026, -0.031);
    h.rotation.set(0, 0, -1.02);
    this.hand.pose(POSES.phone);
    mir.add(h);
  }
  mesh(m, p, f) {
    const g = new GB();
    f(g);
    const q = new THREE.Mesh(g.build(), this.m[m]);
    q.geometry._keep = true;
    p.add(q);
    return q;
  }
  skull(K, w = 1, jaw = 1) {
    this.mesh('skin', this.head, (g) =>
      g.add(
        loft(
          [
            { y: 0.012, rx: 0.05 * jaw, rz: 0.055, rf: 0.066, z: 0.022, sq: 2.3 },
            { y: 0.035, rx: 0.07 * jaw, rz: 0.075, rf: 0.078, z: 0.016, sq: 2.4 },
            { y: 0.07, rx: 0.086 * w, rz: 0.09, rf: 0.09, z: 0.01, sq: 2.4 },
            { y: 0.115, rx: 0.096 * w, rz: 0.1, rf: 0.097, z: 0.004, sq: 2.3 },
            { y: 0.165, rx: 0.099 * w, rz: 0.106, rf: 0.1, sq: 2.2 },
            { y: 0.21, rx: 0.094 * w, rz: 0.1, rf: 0.094 },
            { y: 0.25, rx: 0.074 * w, rz: 0.08, rf: 0.076 },
            { y: 0.275, rx: 0.036, rz: 0.04 },
          ],
          26,
        ),
        I,
        K,
        { g: 0.3 },
      ),
    );
  }
  chin(K, w = 1, d = 0) {
    this.mesh('skin', this.jaw, (g) =>
      g.add(
        loft(
          [
            { y: -0.004 - d, rx: 0.026 * w, rz: 0.03, rf: 0.046, z: 0.034, sq: 2.6 },
            { y: 0.012 - d, rx: 0.044 * w, rz: 0.05, rf: 0.066, z: 0.028, sq: 2.6 },
            { y: 0.034, rx: 0.066 * w, rz: 0.07, rf: 0.076, z: 0.02, sq: 2.5 },
            { y: 0.056, rx: 0.077 * w, rz: 0.08, rf: 0.079, z: 0.0165, sq: 2.4 },
          ],
          24,
        ),
        I,
        K,
        { g: 0.3 },
      ),
    );
  }
  nose(K, y, s = 1) {
    this.mesh('skin', this.head, (g) => {
      g.add(
        tube(
          p3([
            [0, y + 0.05, 0.098],
            [0, y + 0.018, 0.113],
            [0, y - 0.008, 0.1235],
            [0, y - 0.022, 0.104],
          ]),
          [0.005 * s, 0.0095 * s, 0.0155 * s, 0.006 * s],
          { seg: 10 },
        ),
        I,
        K,
        { g: 0.4 },
      );
    });
  }
  // a curved grin: ink lip line, white teeth, tooth gaps
  grin(w, y, tilt, h = 0.017, z = 0.101, k = 6) {
    this.mouth = new THREE.Group();
    this.mouth.position.set(0, y, z);
    this.jaw.add(this.mouth);
    this.mesh('gear', this.mouth, (g) => {
      const top = [],
        bot = [];
      for (let i = 0; i <= 8; i++) {
        const u = (i / 8) * 2 - 1;
        const c = u * u;
        top.push([u * w, c * 0.009 + u * tilt + h * 0.5]);
        bot.push([u * w * 0.93, c * 0.013 + u * tilt - h * 0.5 * (1 - c * 0.55)]);
      }
      const pts = [...bot, ...top.reverse()];
      const cy = tilt * 0;
      const grow = pts.map(([x, q]) => [x * 1.13, (q - cy) * 1.05 + (q > (x / w) * tilt ? 0.0045 : -0.0045)]);
      plate(g, grow, 0, 0.012, INK, k);
      plate(g, pts, 0.005, 0.012, 0xfffdf6, k, { e: 0.4 });
      for (let i = -2; i <= 2; i++)
        g.box(
          i * w * 0.33,
          i * 0.33 * tilt + (i * 0.33) ** 2 * 0.008,
          0.0125 - (i * w * 0.33) ** 2 * k,
          0.0016,
          h * 0.86,
          0.002,
          0x8f88a8,
        );
    });
  }
  rico() {
    const K = 0xedb58e,
      K2 = 0xc98263,
      H = 0xf6e3ae,
      H2 = 0xe2be74;
    this.skull(K);
    this.chin(K, 1.02, 0.004);
    this.nose(K2, 0.082, 1);
    this.grin(0.036, 0.045, 0.006);
    this.mesh('skin', this.head, (g) => {
      for (const s of [-1, 1]) {
        g.sph(s * 0.1, 0.108, -0.012, 0.021, K, { sx: 0.55, sy: 1.25, sa: 10, sb: 8 });
        g.add(
          tube(
            p3([
              [s * 0.032, 0.068, 0.0965],
              [s * 0.0485, 0.046, 0.0815],
              [s * 0.047, 0.027, 0.0805],
            ]),
            [0.002, 0.0032, 0.001],
            { seg: 5 },
          ),
          I,
          K2,
        );
      }
    });
    this.mesh('skin', this.jaw, (g) => g.box(0, 0.013, 0.0965, 0.003, 0.013, 0.004, K2));
    this.mesh('hair', this.head, (g) => {
      g.sph(0, 0.182, -0.018, 0.108, H2, { sa: 18, sb: 12, sy: 0.98 }); // pompadour: thick locks rolled up, forward and back
      for (let i = -4; i <= 4; i++) {
        const x = i * 0.0215,
          k = 1 - Math.abs(i) * 0.055,
          t = i * 0.0035;
        g.add(
          tube(
            p3([
              [x * 0.95, 0.192, 0.086],
              [x * 1.1 + 0.008, 0.205 + t, 0.142 * k],
              [x * 1.22 + 0.02, 0.248 + t * 1.6, 0.148 * k],
              [x * 1.24 + 0.026, 0.283 * (1 - Math.abs(i) * 0.016) + t * 1.6, 0.085],
              [x * 1.16 + 0.016, 0.284, -0.01],
              [x, 0.235, -0.1],
              [x * 0.8, 0.14, -0.12],
            ]),
            [0.01, 0.02, 0.027, 0.028, 0.025, 0.02, 0.006],
          ),
          I,
          i % 2 ? H : 0xfcefc6,
          { g: 0.55 },
        );
      }
      for (const s of [-1, 1]) {
        g.add(
          tube(
            p3([
              [s * 0.097, 0.082, 0.03],
              [s * 0.103, 0.128, 0.036],
              [s * 0.108, 0.176, 0.022],
              [s * 0.108, 0.215, -0.03],
              [s * 0.075, 0.19, -0.112],
            ]),
            [0.004, 0.013, 0.021, 0.026, 0.01],
          ),
          I,
          H2,
          { g: 0.4 },
        );
        g.add(
          tube(
            p3([
              [s * 0.09, 0.172, 0.066],
              [s * 0.108, 0.205, 0.035],
              [s * 0.112, 0.235, -0.03],
              [s * 0.08, 0.21, -0.11],
            ]),
            [0.007, 0.02, 0.025, 0.008],
          ),
          I,
          H,
          { g: 0.5 },
        );
      }
      g.add(
        tube(
          p3([
            [0.03, 0.205, 0.11],
            [0.052, 0.186, 0.133],
            [0.05, 0.158, 0.134],
            [0.036, 0.144, 0.128],
          ]),
          [0.009, 0.01, 0.007, 0.001],
        ),
        I,
        0xfcefc6,
        { g: 0.5 },
      );
      for (const s of [-1, 1])
        g.add(
          tube(
            p3([
              [s * 0.022, 0.163, 0.121],
              [s * 0.055, 0.172, 0.113],
              [s * 0.088, 0.162, 0.086],
            ]),
            [0.004, 0.0062, 0.002],
            { seg: 6 },
          ),
          I,
          0xb98f4a,
        );
    });
    this.mesh('gear', this.head, (g) => {
      const L = [
          [0.007, 0.152],
          [0.104, 0.156],
          [0.1, 0.112],
          [0.062, 0.095],
          [0.022, 0.106],
        ],
        q = [
          [0.013, 0.147],
          [0.097, 0.15],
          [0.094, 0.115],
          [0.061, 0.101],
          [0.026, 0.111],
        ];
      both(g, L, 0.119, 0.016, 0x2c2452, 4.6, { g: 0.5 });
      plate(
        g,
        [
          [-0.012, 0.15],
          [0.012, 0.15],
          [0.012, 0.138],
          [-0.012, 0.138],
        ],
        0.121,
        0.016,
        0x2c2452,
        4.6,
      );
      both(g, q, 0.1235, 0.012, 0x4cd7e0, 4.6, { e: 0.55 });
      both(
        g,
        [
          [0.021, 0.1195],
          [0.096, 0.1225],
          [0.094, 0.115],
          [0.061, 0.101],
          [0.026, 0.111],
        ],
        0.1245,
        0.012,
        PAL.mag,
        4.6,
        { e: 0.55 },
      );
      for (const s of [-1, 1]) {
        const x = s > 0 ? 0.03 : -0.082;
        plate(
          g,
          [
            [x + 0.012, 0.1475],
            [x + 0.03, 0.1485],
            [x + 0.018, 0.1255],
            [x, 0.1245],
          ],
          0.1255,
          0.012,
          0xffffff,
          4.6,
          { e: 0.8 },
        );
        plate(
          g,
          [
            [x + 0.036, 0.1488],
            [x + 0.041, 0.149],
            [x + 0.029, 0.126],
            [x + 0.024, 0.1258],
          ],
          0.1255,
          0.012,
          0xffffff,
          4.6,
          { e: 0.8 },
        );
        g.rod(V3(s * 0.1, 0.14, 0.068), V3(s * 0.106, 0.128, -0.02), 0.0045, 0x2c2452, { seg: 6 });
      }
    });
    this.mesh('skin', this.neck, (g) =>
      g.add(
        loft(
          [
            { y: -0.13, rx: 0.068, rz: 0.062, z: -0.012 },
            { y: -0.04, rx: 0.056, rz: 0.055 },
            { y: 0.06, rx: 0.058, rz: 0.058 },
          ],
          18,
        ),
        I,
        K2,
        { g: 0.2 },
      ),
    );
    this.mesh('cloth', this.body, (g) => {
      const J = 0x4a3fa8;
      g.add(
        loft(
          [
            { y: -0.62, rx: 0.235, rz: 0.13, sq: 2.8 },
            { y: -0.36, rx: 0.25, rz: 0.14, sq: 2.9 },
            { y: -0.21, rx: 0.255, rz: 0.128, sq: 2.8 },
            { y: -0.145, rx: 0.205, rz: 0.105, sq: 2.4 },
            { y: -0.1, rx: 0.115, rz: 0.085, z: -0.012 },
          ],
          26,
        ),
        I,
        J,
        { g: 0.45 },
      );
      plate(
        g,
        [
          [-0.06, -0.1],
          [0.06, -0.1],
          [0.03, -0.42],
          [-0.03, -0.42],
        ],
        0.128,
        0.03,
        PAL.white,
        2.5,
      );
      for (const s of [-1, 1]) {
        g.push(M(s * 0.075, -0.082, 0.066, -0.15, s * -0.62, s * 0.08));
        g.add(
          extrude(
            [
              [-0.05, -0.06],
              [0.048, -0.075],
              [0.035, 0.052],
              [-0.036, 0.062],
            ],
            0.012,
            { bevel: 0.004 },
          ),
          I,
          PAL.white,
          { g: 0.4 },
        );
        g.box(0, -0.066, 0.009, 0.088, 0.008, 0.004, PAL.mag);
        g.pop();
        plate(
          g,
          [
            [s * 0.052, -0.13],
            [s * 0.105, -0.15],
            [s * 0.06, -0.42],
            [s * 0.032, -0.42],
          ],
          0.137,
          0.02,
          0x6e60da,
          2.6,
          { g: 0.5 },
        );
        for (let i = 0; i < 2; i++)
          g.add(
            extrude(starPts(0.021, 0.009), 0.006),
            M(s * (0.155 - i * 0.012), -0.235 - i * 0.062, 0.124 + i * 0.004, 0, s * 0.42, s * -0.15),
            i ? PAL.white : PAL.mag,
            { e: 0.15 },
          );
        g.add(
          tube(
            p3([
              [s * 0.1, -0.115, -0.04],
              [s * 0.06, -0.055, -0.085],
              [0, -0.04, -0.1],
            ]),
            [0.03, 0.04, 0.04],
            { flat: 0.35 },
          ),
          I,
          PAL.white,
        );
        g.add(
          loft(
            [
              { y: -0.6, rx: 0.066, rz: 0.07, x: s * 0.31 },
              { y: -0.38, rx: 0.07, rz: 0.076, x: s * 0.292 },
              { y: -0.24, rx: 0.068, rz: 0.074, x: s * 0.255 },
              { y: -0.175, rx: 0.04, rz: 0.05, x: s * 0.21 },
            ],
            14,
          ),
          I,
          J,
          { g: 0.45 },
        );
        for (let i = 0; i < 6; i++)
          g.box(s * (0.362 + i * 0.002), -0.3 - i * 0.042, 0.012, 0.008, 0.036, 0.06, PAL.white, { rz: s * 0.25 });
      }
    });
  }
  jinx() {
    const K = 0xb9744c,
      K2 = 0x8e4f35,
      H = 0xff2e88,
      H2 = 0xd81b70;
    this.skull(K, 0.95, 0.9);
    this.chin(K, 0.88);
    this.nose(K2, 0.07, 0.72);
    this.grin(0.028, 0.036, 0.004, 0.014, 0.101, 7);
    this.mesh('hair', this.head, (g) => {
      for (const s of [-1, 1]) {
        for (const [dx, dz, r, c] of [
          [0, 0, 1, H],
          [0.026, -0.02, 0.8, H2],
          [-0.018, 0.026, 0.62, 0xff6aab],
        ])
          g.add(
            tube(
              p3([
                [s * 0.088, 0.135, -0.03 + dz * 0.4],
                [s * (0.138 + dx), 0.125, -0.012 + dz],
                [s * (0.168 + dx), 0.05, 0.008 + dz],
                [s * (0.158 + dx), -0.04, 0.018 + dz],
                [s * (0.176 + dx * 1.2), -0.115, 0.03 + dz],
              ]),
              [0.014, 0.04 * r, 0.044 * r, 0.032 * r, 0.003],
              { seg: 11 },
            ),
            I,
            c,
            { g: 0.5 },
          );
        g.add(
          tube(
            p3([
              [s * 0.1, 0.147, -0.02],
              [s * 0.117, 0.122, -0.01],
              [s * 0.11, 0.1, -0.018],
            ]),
            [0.014, 0.022, 0.014],
          ),
          I,
          PAL.teal,
          { g: 0.6 },
        );
      }
      for (const [x, e, l] of [
        [-0.07, -0.026, 0.05],
        [-0.04, -0.022, 0.036],
        [-0.008, -0.016, 0.032],
        [0.026, 0.014, 0.042],
        [0.058, 0.028, 0.056],
      ])
        g.add(
          tube(
            p3([
              [x * 0.9, 0.172, 0.108 - x * x * 3],
              [x * 1.06 + e * 0.35, 0.147, 0.123 - x * x * 5],
              [x * 1.14 + e * 1.15, 0.158 - l * 1.12, 0.117 - x * x * 5.4],
            ]),
            [0.008, 0.0155, 0.0015],
            { flat: 0.7 },
          ),
          I,
          x < 0 ? 0xff6aab : 0xff8cc0,
          { g: 0.55 },
        );
    });
    this.mesh('gear', this.head, (g) => {
      const V = 0x33256a;
      g.add(P.dome(28, 10), M(0, 0.16, -0.006, 0, 0, 0, 0.252, 0.29, 0.268), V, { g: 0.7 });
      g.cyl(0, 0.162, -0.004, 0.13, 0.024, PAL.teal, { seg: 28, r2: 0.138, g: 0.6 });
      g.add(extrude(starPts(0.034, 0.0145), 0.008, { bevel: 0.002 }), M(0, 0.232, 0.1055, -0.62, 0, 0), PAL.white, {
        e: 0.2,
      });
      for (const s of [-1, 1]) {
        g.add(
          tube(
            p3([
              [s * 0.055, 0.185, 0.112],
              [s * 0.062, 0.255, 0.078],
              [s * 0.05, 0.297, 0],
            ]),
            [0.005, 0.0065, 0.005],
            { seg: 6 },
          ),
          I,
          PAL.mag,
          { g: 0.5 },
        );
        g.sph(s * 0.127, 0.164, 0.012, 0.0095, PAL.white, { g: 0.9, sa: 8, sb: 6 });
        g.add(
          tube(
            p3([
              [s * 0.114, 0.158, 0.03],
              [s * 0.101, 0.08, 0.04],
              [s * 0.07, 0.016, 0.052],
              [0, -0.012, 0.058],
            ]),
            [0.005, 0.0065, 0.0065, 0.006],
            { seg: 6, flat: 0.5 },
          ),
          I,
          V,
          { g: 0.3 },
        );
        g.cbox(s * 0.095, 0.058, 0.045, 0.012, 0.018, 0.012, 0.003, BRASS, { g: 0.8 });
      }
      g.sph(-0.055, 0.272, 0.05, 0.02, 0xffffff, { sx: 1.5, sy: 0.5, sa: 10, sb: 8, e: 0.5 });
      both(
        g,
        [
          [0.064, 0.072],
          [0.086, 0.078],
          [0.075, 0.05],
        ],
        0.111,
        0.006,
        PAL.teal,
        5.2,
        { e: 0.3 },
      );
    });
    this.eye(0.046, 0.104, 0.025, 0.0205, 0x1b9d92, 1.5);
    this.mesh('gear', this.head, (g) => {
      for (const s of [-1, 1]) {
        g.add(
          tube(
            p3([
              [s * 0.019, 0.111, 0.1155],
              [s * 0.03, 0.1225, 0.1145],
              [s * 0.048, 0.1265, 0.108],
              [s * 0.068, 0.1185, 0.0955],
              [s * 0.088, 0.128, 0.076],
            ]),
            [0.002, 0.0052, 0.0068, 0.0058, 0.001],
            { seg: 7 },
          ),
          I,
          INK,
        );
        g.add(
          tube(
            p3([
              [s * 0.024, 0.146, 0.114],
              [s * 0.05, 0.153, 0.104],
              [s * 0.076, 0.144, 0.086],
            ]),
            [0.002, 0.0036, 0.001],
            { seg: 5 },
          ),
          I,
          H2,
        );
      }
    });
    this.mesh('skin', this.neck, (g) =>
      g.add(
        loft(
          [
            { y: -0.13, rx: 0.055, rz: 0.052, z: -0.012 },
            { y: -0.04, rx: 0.043, rz: 0.043 },
            { y: 0.06, rx: 0.046, rz: 0.046 },
          ],
          16,
        ),
        I,
        K2,
        { g: 0.2 },
      ),
    );
    this.mesh('cloth', this.body, (g) => {
      g.add(
        loft(
          [
            { y: -0.62, rx: 0.185, rz: 0.115, sq: 2.6 },
            { y: -0.36, rx: 0.198, rz: 0.125, sq: 2.6 },
            { y: -0.21, rx: 0.202, rz: 0.113, sq: 2.6 },
            { y: -0.145, rx: 0.16, rz: 0.09, sq: 2.3 },
            { y: -0.105, rx: 0.09, rz: 0.07, z: -0.01 },
          ],
          24,
        ),
        I,
        PAL.teal,
        { g: 0.4 },
      );
      plate(
        g,
        [
          [-0.055, -0.11],
          [0.055, -0.11],
          [0.05, -0.45],
          [-0.05, -0.45],
        ],
        0.117,
        0.02,
        PAL.white,
        2.5,
      );
      g.add(extrude(starPts(0.034, 0.014), 0.008), M(0, -0.27, 0.131), PAL.mag, { e: 0.2 });
      g.add(
        tube(
          p3([
            [-0.07, -0.115, 0.02],
            [0, -0.13, 0.078],
            [0.07, -0.115, 0.02],
          ]),
          [0.014, 0.017, 0.014],
          { flat: 0.6 },
        ),
        I,
        INK,
        { g: 0.3 },
      );
      g.box(0, -0.131, 0.1, 0.012, 0.012, 0.012, BRASS, { g: 0.9 });
      for (const s of [-1, 1]) {
        plate(
          g,
          [
            [s * 0.055, -0.12],
            [s * 0.078, -0.122],
            [s * 0.072, -0.45],
            [s * 0.05, -0.45],
          ],
          0.123,
          0.024,
          PAL.mag,
          2.6,
        );
        g.add(
          loft(
            [
              { y: -0.6, rx: 0.052, rz: 0.056, x: s * 0.25 },
              { y: -0.38, rx: 0.056, rz: 0.062, x: s * 0.236 },
              { y: -0.235, rx: 0.056, rz: 0.062, x: s * 0.205 },
              { y: -0.165, rx: 0.032, rz: 0.04, x: s * 0.165 },
            ],
            14,
          ),
          I,
          PAL.teal,
          { g: 0.4 },
        );
        for (let i = 0; i < 2; i++)
          g.add(
            loft(
              [
                { y: -0.325 - i * 0.05, rx: 0.0592, rz: 0.0652, x: s * (0.226 + i * 0.008) },
                { y: -0.3 - i * 0.05, rx: 0.0592, rz: 0.0652, x: s * (0.222 + i * 0.008) },
              ],
              14,
            ),
            I,
            i ? PAL.mag : PAL.white,
          );
      }
    });
  }
  brick() {
    const K = 0x8e5a3e,
      K2 = 0x6a3d2c,
      O = 0xe8662e;
    this.skull(O, 1.08, 1.16);
    this.chin(K, 1.22, 0.008);
    this.grin(0.03, 0.036, 0.002, 0.015, 0.1065, 5);
    this.mesh('skin', this.head, (g) => {
      g.cbox(0, 0.098, 0.117, 0.036, 0.042, 0.04, 0.012, K2, { g: 0.35, tx: 0.6 });
      g.cbox(0, 0.083, 0.128, 0.048, 0.026, 0.032, 0.011, K2, { g: 0.4 });
    });
    this.mesh('cloth', this.head, (g) => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * 2.1;
        const y = 0.15 + Math.sin(a) * 0.131,
          z = Math.cos(a) * 0.109 + 0.002;
        g.cbox(0, y, z, 0.03 + Math.sin((i / 8) * 3.14) * 0.016, 0.034, 0.012, 0.003, PAL.white, { rx: -a, g: 0.3 });
      }
      for (const s of [-1, 1]) {
        plate(
          g,
          [
            [s * 0.054, 0.082],
            [s * 0.108, 0.096],
            [s * 0.1, 0.05],
            [s * 0.074, 0.036],
          ],
          0.12,
          0.014,
          0x4b34a0,
          5,
          { g: 0.4 },
        );
        plate(
          g,
          [
            [s * 0.062, 0.19],
            [s * 0.104, 0.2],
            [s * 0.1, 0.165],
            [s * 0.07, 0.162],
          ],
          0.118,
          0.012,
          0x4b34a0,
          5,
          { g: 0.4 },
        );
        g.sph(s * 0.11, 0.105, -0.01, 0.022, O, { sx: 0.5, sy: 1.3 });
      }
      both(
        g,
        [
          [0.012, 0.124],
          [0.09, 0.147],
          [0.093, 0.102],
          [0.05, 0.088],
          [0.018, 0.098],
        ],
        0.1235,
        0.01,
        INK,
        5,
      );
      both(
        g,
        [
          [0.014, 0.134],
          [0.088, 0.163],
          [0.092, 0.15],
          [0.018, 0.121],
        ],
        0.13,
        0.014,
        PAL.white,
        5,
        { g: 0.3 },
      );
    });
    this.eye(0.05, 0.116, 0.0225, 0.0125, 0x7a4a2a, 0.9, 0.0165);
    this.mesh('hair', this.jaw, (g) => {
      for (const s of [-1, 1]) {
        g.add(
          tube(
            p3([
              [s * 0.002, 0.0665, 0.122],
              [s * 0.034, 0.064, 0.122],
              [s * 0.064, 0.044, 0.106],
              [s * 0.076, 0.006, 0.092],
              [s * 0.07, -0.018, 0.09],
            ]),
            [0.012, 0.0165, 0.0165, 0.013, 0.002],
          ),
          I,
          0xd9d4e4,
          { g: 0.35 },
        );
        g.add(
          tube(
            p3([
              [s * 0.012, 0.074, 0.12],
              [s * 0.044, 0.073, 0.114],
              [s * 0.078, 0.05, 0.092],
              [s * 0.09, 0.02, 0.078],
            ]),
            [0.007, 0.012, 0.012, 0.002],
          ),
          I,
          0xf1edf8,
          { g: 0.35 },
        );
      }
    });
    this.mesh('skin', this.neck, (g) => {
      g.add(
        loft(
          [
            { y: -0.13, rx: 0.115, rz: 0.095, z: -0.02 },
            { y: -0.05, rx: 0.092, rz: 0.082 },
            { y: 0.05, rx: 0.085, rz: 0.078 },
          ],
          18,
        ),
        I,
        K2,
        { g: 0.2 },
      );
    });
    this.mesh('skin', this.body, (g) => {
      g.add(
        loft(
          [
            { y: -0.62, rx: 0.28, rz: 0.17, sq: 2.7 },
            { y: -0.36, rx: 0.315, rz: 0.19, sq: 2.8 },
            { y: -0.22, rx: 0.31, rz: 0.168, sq: 2.6 },
            { y: -0.13, rx: 0.235, rz: 0.135, sq: 2.2 },
            { y: -0.07, rx: 0.12, rz: 0.1, z: -0.015 },
          ],
          26,
        ),
        I,
        K,
        { g: 0.3 },
      );
      for (const s of [-1, 1]) {
        g.sph(s * 0.125, -0.29, 0.118, 0.125, K, { sy: 0.72, sz: 0.62, sa: 18, sb: 12, g: 0.3 });
        g.sph(s * 0.315, -0.23, 0, 0.115, K, { sy: 1.02, sz: 1, sa: 18, sb: 12, g: 0.35 });
        g.add(
          loft(
            [
              { y: -0.62, rx: 0.085, rz: 0.09, x: s * 0.39 },
              { y: -0.4, rx: 0.098, rz: 0.104, x: s * 0.375 },
              { y: -0.24, rx: 0.08, rz: 0.09, x: s * 0.335 },
            ],
            14,
          ),
          I,
          K,
          { g: 0.3 },
        );
      }
    });
    this.mesh('cloth', this.body, (g) => {
      for (const s of [-1, 1]) {
        g.add(
          tube(
            p3([
              [s * 0.15, -0.16, -0.15],
              [s * 0.152, -0.112, -0.02],
              [s * 0.15, -0.135, 0.09],
              [s * 0.14, -0.215, 0.162],
              [s * 0.13, -0.32, 0.206],
              [s * 0.115, -0.5, 0.19],
            ]),
            [0.03, 0.033, 0.034, 0.036, 0.04, 0.04],
            { flat: 0.3, seg: 10 },
          ),
          I,
          0x4b34a0,
          { g: 0.4 },
        );
        g.cyl(s * 0.137, -0.262, 0.2, 0.017, 0.012, BRASS, { rx: HP + 0.3, seg: 12, g: 0.9 });
      }
      g.add(
        tube(
          p3([
            [-0.11, -0.095, 0.02],
            [-0.07, -0.16, 0.13],
            [0, -0.195, 0.165],
            [0.07, -0.16, 0.13],
            [0.11, -0.095, 0.02],
          ]),
          [0.007, 0.008, 0.009, 0.008, 0.007],
          { seg: 6 },
        ),
        I,
        BRASS,
        { g: 0.92 },
      );
      g.add(extrude(starPts(0.036, 0.016), 0.01, { bevel: 0.002 }), M(0, -0.236, 0.19, 0.1), BRASS, { g: 0.92 });
    });
  }
  eye(x, y, a, b, iris, lid, dz = 0) {
    const E = this.eyes;
    E.position.y = y;
    this.pup = [];
    for (const s of [-1, 1]) {
      const o = new THREE.Group();
      o.position.set(s * x, 0, 0.1085 + dz - x * x * 5);
      o.rotation.y = s * x * 9 * 0.8;
      E.add(o);
      this.mesh('gear', o, (g) => {
        g.cyl(0, 0, -0.002, a + 0.003, 0.006, INK, { rx: HP, r2: b + 0.003, seg: 22 });
        g.cyl(0, 0, 0, a, 0.006, 0xffffff, { rx: HP, r2: b, seg: 22, e: 0.45 });
      });
      const q = new THREE.Group();
      q.position.z = 0.0045;
      o.add(q);
      this.mesh('gear', q, (g) => {
        const r = Math.min(a * 0.56, b * 0.8);
        g.cyl(0, 0, 0, r * lid ** 0.3, 0.003, iris, { rx: HP, r2: r * 1.12, seg: 18, e: 0.5 });
        g.cyl(0, 0, 0.001, r * 0.56, 0.003, INK, { rx: HP, r2: r * 0.66, seg: 14 });
        g.cyl(-r * 0.34, r * 0.42, 0.002, r * 0.27, 0.003, 0xffffff, { rx: HP, seg: 10, e: 1 });
      });
      this.pup.push(q);
    }
  }
  // cable from the phone to the heart, plus idle acting: chewing, blinking, checking the phone
  wire() {
    this.cab?.geometry.dispose();
    this.cab?.parent?.remove(this.cab);
    const A = this.arm.position,
      s = this.arm.scale.x;
    const g = new GB();
    const a = V3(A.x + 0.01, A.y - 0.09 * s, A.z + 0.004),
      b = this.who === 'brick' ? V3(-0.06, -0.36, 0.222) : V3(-0.075, -0.33, this.who === 'rico' ? 0.146 : 0.13);
    g.add(
      tube(
        [
          a,
          V3(a.x + 0.01, a.y - 0.06, a.z + 0.012),
          V3(lerp(a.x, b.x, 0.45), Math.min(a.y, b.y) - 0.13, Math.max(a.z, b.z) + 0.05),
          V3(b.x - 0.03, b.y - 0.02, b.z + 0.06),
          b,
        ],
        [0.0058, 0.0058, 0.0058, 0.0058, 0.0058],
        { seg: 7, n: 26 },
      ),
      I,
      INK,
      { p: 15, g: 0.4 },
    );
    g.cyl(b.x, b.y, b.z, 0.03, 0.016, INK, { rx: HP, seg: 16, g: 0.5 });
    g.add(P.torus(0.16, 6, 18), M(b.x, b.y, b.z + 0.008, 0, 0, 0, 0.048), PAL.mag, { e: 1 });
    this.cab = new THREE.Mesh(g.build(), this.m.gear);
    this.root.add(this.cab);
  }
  update(dt, look, mood = 1) {
    const t = (this.t += dt),
      w = this.who;
    const u = (t % 7.5) / 7.5;
    const chk = smooth(0.52, 0.57, u) * (1 - smooth(0.74, 0.79, u));
    this.chk = chk;
    const H = this.neck.rotation,
      k = 1 - Math.exp(-9 * dt);
    const rx = lerp(Math.sin(t * 0.9) * 0.018 + (look?.x || 0), 0.16, chk),
      ry = lerp((look?.y || 0) + Math.sin(t * 0.53) * 0.05, -0.42, chk),
      rz = Math.sin(t * 0.67) * 0.025 + (w === 'jinx' ? 0.07 : w === 'rico' ? -0.045 : 0);
    H.x += (rx - H.x) * k;
    H.y += (ry - H.y) * k;
    H.z += (rz - H.z) * k;
    const br = Math.sin(t * 1.7);
    this.body.scale.set(1 + br * 0.005, 1, 1 + br * 0.012);
    this.neck.position.y = -0.02 + br * 0.0018;
    const c = Math.max(0, Math.sin(t * 6.6)) * (1 - chk * 0.5);
    this.jaw.position.set(Math.sin(t * 3.3) * 0.0022, -c * (w === 'brick' ? 0.0022 : 0.0045), 0);
    if (this.mouth) this.mouth.scale.y = 1 - c * 0.16;
    const S = this.gum.scale;
    if (w === 'jinx') {
      const q = (t % 4.6) / 4.6;
      const r =
        q < 0.1 ? 0.001 : q < 0.55 ? smooth(0.1, 0.5, q) * 0.066 : q < 0.58 ? 0.066 * (1 - (q - 0.55) / 0.03) : 0.001;
      S.setScalar(Math.max(r, 0.0005));
      this.gum.position.set(0.008, 0.034, 0.105 + r * 0.5);
      if (q > 0.55 && !this.pop) {
        this.pop = true;
        this.onPop?.();
      }
      if (q < 0.1) this.pop = false;
    } else if (w === 'rico') {
      const q = (t % 6.4) / 6.4,
        r = q < 0.12 ? smooth(0, 0.11, q) * 0.036 : 0.0005;
      S.setScalar(Math.max(r, 0.0005));
      this.gum.position.set(0.012, 0.043, 0.108 + r * 0.5);
    }
    if (this.pup) {
      const bl = (t * 0.31) % 1 > 0.965 || (t * 0.31 + 0.07) % 1 > 0.985 ? 0.08 : 1;
      this.eyes.scale.y = damp(this.eyes.scale.y, bl, 40, dt);
      for (const q of this.pup) {
        q.position.x = damp(q.position.x, lerp((look?.y || 0) * 0.02, -0.006, chk), 14, dt);
        q.position.y = damp(q.position.y, -chk * 0.004, 14, dt);
      }
    }
    this.arm.rotation.set(
      -0.06 + Math.sin(t * 1.1) * 0.012,
      (this.armY ?? 0.16) + Math.sin(t * 0.8) * 0.02,
      -0.05 + Math.sin(t * 0.93) * 0.014,
    );
    const f = this.hand.f;
    for (let i = 0; i < 4; i++) f[i][2].rotation.x = POSES.phone.f[i][2] + Math.sin(t * 1.6 + i) * 0.035;
  }
}
