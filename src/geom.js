// Procedural mesh kit: primitives, lofts and a merging geometry builder.
import * as THREE from 'three';
const _v = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _c = new THREE.Color(),
  _m3 = new THREE.Matrix3(),
  _e = new THREE.Euler(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3();
const cache = new Map();
const memo = (k, f) => {
  let g = cache.get(k);
  if (!g) cache.set(k, (g = f()));
  return g;
};
const raw = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  return { p: n.attributes.position.array, n: n.attributes.normal.array, u: n.attributes.uv?.array };
};
function flat(tris, uvs) {
  // tris: flat array of xyz
  const n = new Float32Array(tris.length);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = 0; i < tris.length; i += 9) {
    a.fromArray(tris, i);
    b.fromArray(tris, i + 3);
    c.fromArray(tris, i + 6);
    b.sub(a);
    c.sub(a);
    b.cross(c).normalize();
    for (let k = 0; k < 3; k++) b.toArray(n, i + k * 3);
  }
  return { p: new Float32Array(tris), n, u: uvs };
}
export const P = {
  box: () => memo('box', () => raw(new THREE.BoxGeometry(1, 1, 1))),
  plane: () => memo('plane', () => raw(new THREE.PlaneGeometry(1, 1))),
  cyl: (seg = 8, top = 1, open = false) =>
    memo(`cyl${seg}_${top}_${open}`, () => raw(new THREE.CylinderGeometry(0.5 * top, 0.5, 1, seg, 1, open))),
  ico: (d = 1) => memo('ico' + d, () => raw(new THREE.IcosahedronGeometry(0.5, d))),
  sph: (a = 10, b = 7) => memo(`sph${a}_${b}`, () => raw(new THREE.SphereGeometry(0.5, a, b))),
  dome: (a = 12, b = 5) =>
    memo(`dome${a}_${b}`, () => raw(new THREE.SphereGeometry(0.5, a, b, 0, Math.PI * 2, 0, Math.PI / 2))),
  torus: (t = 0.2, a = 6, b = 14, arc = Math.PI * 2) =>
    memo(`tor${t}_${a}_${b}_${arc}`, () => raw(new THREE.TorusGeometry(0.5, t, a, b, arc))),
  cone: (seg = 8) => memo('cone' + seg, () => raw(new THREE.ConeGeometry(0.5, 1, seg))),
  // chamfered unit box, chamfer given in absolute units against real size
  cbox: (sx, sy, sz, c, tx = 1, tz = 1) =>
    memo(`cb${sx.toFixed(4)}_${sy.toFixed(4)}_${sz.toFixed(4)}_${c}_${tx}_${tz}`, () => {
      const X = sx / 2,
        Y = sy / 2,
        Z = sz / 2;
      c = Math.min(c, X * 0.95, Y * 0.95, Z * 0.95);
      const v = (x, y, z, ax) => {
        let px = x * (ax === 0 ? X : X - c),
          py = y * (ax === 1 ? Y : Y - c),
          pz = z * (ax === 2 ? Z : Z - c);
        const t = (py + Y) / (2 * Y);
        return [px * (1 + (tx - 1) * t), py, pz * (1 + (tz - 1) * t)];
      };
      const T = [];
      const tri = (a, b, d) => {
        // orient outward from the centre
        const ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          wx = d[0] - a[0],
          wy = d[1] - a[1],
          wz = d[2] - a[2];
        const nx = uy * wz - uz * wy,
          ny = uz * wx - ux * wz,
          nz = ux * wy - uy * wx;
        if (nx * (a[0] + b[0] + d[0]) + ny * (a[1] + b[1] + d[1]) + nz * (a[2] + b[2] + d[2]) < 0)
          T.push(...a, ...d, ...b);
        else T.push(...a, ...b, ...d);
      };
      const quad = (a, b, d, e) => {
        tri(a, b, d);
        tri(a, d, e);
      };
      for (const s of [-1, 1]) {
        quad(v(s, -1, -1, 0), v(s, 1, -1, 0), v(s, 1, 1, 0), v(s, -1, 1, 0));
        quad(v(-1, s, -1, 1), v(1, s, -1, 1), v(1, s, 1, 1), v(-1, s, 1, 1));
        quad(v(-1, -1, s, 2), v(1, -1, s, 2), v(1, 1, s, 2), v(-1, 1, s, 2));
      }
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          quad(v(a, b, -1, 0), v(a, b, 1, 0), v(a, b, 1, 1), v(a, b, -1, 1));
          quad(v(a, -1, b, 0), v(a, 1, b, 0), v(a, 1, b, 2), v(a, -1, b, 2));
          quad(v(-1, a, b, 1), v(1, a, b, 1), v(1, a, b, 2), v(-1, a, b, 2));
          for (const d of [-1, 1]) tri(v(a, b, d, 0), v(a, b, d, 1), v(a, b, d, 2));
        }
      return flat(T);
    }),
};
// Loft: rings [{y, x, z, rx, rz, rf, sq}] rf = front(+z) radius override, sq = squareness (2 = ellipse, 4+ = boxy). Smooth normals.
export function loft(rings, seg = 12, o = {}) {
  if (rings[0].y > rings[rings.length - 1].y) rings = [...rings].reverse();
  const N = rings.length,
    pos = [],
    idx = [];
  const close = o.close !== false;
  for (let i = 0; i < N; i++) {
    const r = rings[i];
    const e = 2 / (r.sq || 2);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2 + (o.rot || 0);
      const cs = Math.cos(a),
        sn = Math.sin(a);
      const x = Math.sign(cs) * Math.pow(Math.abs(cs), e) * r.rx;
      const zz = Math.sign(sn) * Math.pow(Math.abs(sn), e);
      const z = zz * (zz > 0 ? (r.rf ?? r.rz) : r.rz);
      pos.push((r.x || 0) + x, r.y + (r.tilt || 0) * zz + (r.roll || 0) * cs, (r.z || 0) + z);
    }
  }
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg),
        c = a + seg,
        d = b + seg;
      idx.push(a, c, b, b, c, d);
    }
  if (close) {
    for (const [i, dir] of [
      [0, 1],
      [N - 1, -1],
    ]) {
      const r = rings[i];
      const ci = pos.length / 3;
      pos.push(r.x || 0, r.y + (r.cap || 0), r.z || 0);
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j,
          b = i * seg + ((j + 1) % seg);
        dir > 0 ? idx.push(ci, a, b) : idx.push(ci, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // orientation check: make sure normals point outward
  const n = g.toNonIndexed();
  if (o.flat) n.computeVertexNormals();
  return { p: n.attributes.position.array, n: n.attributes.normal.array };
}
// extrude a 2D polygon (xy) along z, chamferless
export function extrude(pts, depth, o = {}) {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, {
    depth,
    bevelEnabled: !!o.bevel,
    bevelSize: o.bevel || 0,
    bevelThickness: o.bevel || 0,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 6,
  });
  g.translate(0, 0, -depth / 2);
  return raw(g);
}
export function lathe(pts, seg = 12) {
  const g = new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    seg,
  );
  return raw(g);
}
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
export class GB {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.m = [];
    this.base = null;
  }
  push(m) {
    (this.stack ||= []).push(this.base);
    this.base = this.base ? this.base.clone().multiply(m) : m.clone();
    return this;
  }
  pop() {
    this.base = this.stack.pop();
    return this;
  }
  add(prim, mat, color, o = {}) {
    // o: e emissive, g gloss, p pattern, a aux, uv rect, uvBox
    const m = this.base ? this.base.clone().multiply(mat) : mat;
    _m3.getNormalMatrix(m);
    _c.setHex(color);
    const flip = m.determinant() < 0;
    const P0 = prim.p,
      N0 = prim.n,
      U0 = prim.u;
    const cnt = P0.length / 3;
    const cols = o.cols;
    const mm = o.m || [o.e || 0, o.g || 0, o.p || 0, o.a || 0];
    for (let i = 0; i < cnt; i++) {
      const k = flip ? (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i) : i;
      _v.fromArray(P0, k * 3);
      if (cols) _c.setHex(cols(_v.x, _v.y, _v.z));
      if (o.def) o.def(_v);
      _v.applyMatrix4(m);
      _n.fromArray(N0, k * 3)
        .applyMatrix3(_m3)
        .normalize();
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
      this.m.push(mm[0], mm[1], mm[2], mm[3]);
      if (U0) {
        let a = U0[k * 2],
          b = U0[k * 2 + 1];
        if (o.uv) {
          a = o.uv[0] + (o.uv[2] - o.uv[0]) * a;
          b = o.uv[1] + (o.uv[3] - o.uv[1]) * b;
        }
        this.u.push(a, b);
      } else this.u.push(0, 0);
    }
    return this;
  }
  box(x, y, z, sx, sy, sz, color, o) {
    return this.add(P.box(), M(x, y, z, o?.rx || 0, o?.ry || 0, o?.rz || 0, sx, sy, sz), color, o);
  }
  cbox(x, y, z, sx, sy, sz, c, color, o) {
    return this.add(
      P.cbox(sx, sy, sz, c, o?.tx ?? 1, o?.tz ?? 1),
      M(x, y, z, o?.rx || 0, o?.ry || 0, o?.rz || 0),
      color,
      o,
    );
  }
  cyl(x, y, z, r, h, color, o) {
    return this.add(
      P.cyl(o?.seg || 10, o?.top ?? 1, o?.open),
      M(x, y, z, o?.rx || 0, o?.ry || 0, o?.rz || 0, r * 2, h, (o?.r2 || r) * 2),
      color,
      o,
    );
  }
  sph(x, y, z, r, color, o) {
    return this.add(
      o?.ico != null ? P.ico(o.ico) : P.sph(o?.sa || 10, o?.sb || 7),
      M(x, y, z, o?.rx || 0, o?.ry || 0, o?.rz || 0, r * 2 * (o?.sx || 1), r * 2 * (o?.sy || 1), r * 2 * (o?.sz || 1)),
      color,
      o,
    );
  }
  // tube between two points
  rod(a, b, r, color, o) {
    const d = new THREE.Vector3().subVectors(b, a);
    const l = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
      q,
      new THREE.Vector3(r * 2, l, r * 2),
    );
    return this.add(P.cyl(o?.seg || 6, o?.top ?? 1), m, color, o);
  }
  get empty() {
    return this.p.length === 0;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
export function instanced(geo, mat, n) {
  const g = geo.clone();
  const mk = (k, s, f) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s);
    a.setUsage(THREE.DynamicDrawUsage);
    if (f) a.array.fill(f);
    g.setAttribute(k, a);
    return a;
  };
  mk('iMat', 4);
  mk('iCol', 4, 1);
  mk('iUV', 4);
  const m = new THREE.InstancedMesh(g, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}
// Blender models: art/export_model.py describes the packed layout. unpack() runs once at boot, after that model() is synchronous.
const models = new Map();
export async function unpack(d) {
  const z = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)),
    b = new Uint8Array(
      await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(),
    );
  const out = {};
  let o = 0;
  for (const [name, { at, v, i }] of Object.entries(d.parts)) {
    const pos = new Float32Array(v * 3),
      nor = new Int8Array(v * 3),
      col = new Uint8Array(v * 3),
      mat = new Uint8Array(v * 4),
      idx = new Uint16Array(i);
    for (let k = 0; k < 3; k++, o += v * 2)
      for (let j = 0, q = 0; j < v; j++) {
        q = ((q + b[o + j] + (b[o + v + j] << 8)) << 16) >> 16;
        pos[j * 3 + k] = q / 65535;
      }
    for (let k = 0; k < 3; k++, o += v)
      for (let j = 0, q = 0; j < v; j++) nor[j * 3 + k] = q = ((q + b[o + j]) << 24) >> 24;
    for (let j = 0, q = 0; j < v; j++) {
      q = (q + b[o + j]) & 255;
      const [hex, e, g] = d.mats[q];
      col[j * 3] = hex >> 16;
      col[j * 3 + 1] = hex >> 8;
      col[j * 3 + 2] = hex;
      mat[j * 4] = e * 255;
      mat[j * 4 + 1] = g * 255;
    }
    o += v;
    for (let j = 0, top = 0; j < i; j++) {
      const x = b[o + j] | (b[o + i + j] << 8);
      idx[j] = top - x;
      if (!x) top++;
    }
    o += i * 2;
    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3, true));
    geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    out[name] = { geo, at };
  }
  models.set(d, out);
  return out;
}
export const model = (d) => models.get(d);
