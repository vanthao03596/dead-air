// Handcrafted room modules, set dressing and floor assembly.
import * as THREE from 'three';
import { G, PAL, clamp, lerp, rr, R, V3, TAU, RNG, easeOut } from './core.js';
import { toonMat, fxMat, shared, mkLight } from './gfx.js';
import { GB, M, P } from './geom.js';
import { A } from './atlas.js';
const INK = 0x1c1630,
  CHROME = 0xcfc7e6;
export const SETS = {
  lobby: {
    id: 'lobby',
    wall: 0x5a3a98,
    wp: 6,
    wa: 1.6,
    low: 0x1f8f92,
    lp: 1,
    floor: 0x4a3a86,
    fp: 3,
    fa: 1,
    fg: 0.8,
    ceil: 0x2a1f52,
    trim: PAL.mag,
    trim2: PAL.teal,
    fog: 0x4a1f66,
    fogD: 0.021,
    key: 0xffeef4,
    shade: 0x6652ac,
    rim: 0x6ff7ea,
    keyDir: [0.4, 0.82, 0.42],
    hor: 0xa23a86,
    top: 0x120b28,
    signs: ['lobby', 'onair', 'tower', 'floor', 'applause'],
    rev: 'hall',
    outdoors: false,
  },
  arcade: {
    id: 'arcade',
    wall: 0xc98aa6,
    wp: 0,
    wa: 1,
    low: 0xe9d9d2,
    lp: 1,
    floor: 0x7d6ba8,
    fp: 10,
    fa: 1,
    fg: 0.62,
    ceil: 0x3a4a7a,
    trim: PAL.teal,
    trim2: PAL.mag,
    fog: 0x1d6f7a,
    fogD: 0.02,
    key: 0xfff6e6,
    shade: 0x7a68b4,
    rim: 0xffb0d4,
    keyDir: [-0.4, 0.85, 0.35],
    hor: 0x2f9a9a,
    top: 0x14183a,
    signs: ['ramen', 'tapes', 'hair', 'video', 'pizza', 'shoes'],
    rev: 'mid',
    outdoors: false,
  },
  servers: {
    id: 'servers',
    wall: 0x21466a,
    wp: 6,
    wa: 2.2,
    low: 0x16304c,
    lp: 6,
    floor: 0x3d6484,
    fp: 4,
    fa: 1,
    fg: 0.5,
    ceil: 0x132338,
    trim: PAL.teal,
    trim2: PAL.mag,
    fog: 0x0d5560,
    fogD: 0.025,
    key: 0xe6fbff,
    shade: 0x4a5fae,
    rim: 0x8dfff2,
    keyDir: [0.3, 0.85, 0.45],
    hor: 0x1f7f88,
    top: 0x0b1428,
    signs: ['core', 'cool', 'floor'],
    rev: 'small',
    outdoors: false,
  },
  roof: {
    id: 'roof',
    wall: 0x4b4684,
    wp: 2,
    wa: 1,
    low: 0x3a3570,
    lp: 0,
    floor: 0x5a5596,
    fp: 11,
    fa: 1,
    fg: 0.9,
    ceil: 0,
    trim: PAL.mag,
    trim2: PAL.teal,
    fog: 0x34246e,
    fogD: 0.015,
    key: 0xe4e6ff,
    shade: 0x5a55b4,
    rim: 0xbfd0ff,
    keyDir: [-0.5, 0.8, 0.3],
    hor: 0x8a3f9c,
    top: 0x160f34,
    signs: ['tower', 'onair', 'applause'],
    rev: 'out',
    outdoors: true,
  },
};
export function applySet(k, o = {}) {
  const s = SETS[k];
  shared.uFog.value.setHex(s.fog);
  shared.uFogD.value = o.fogD ?? s.fogD;
  shared.uFogH.value = o.fogH ?? 1;
  shared.uKey.value.setHex(s.key);
  shared.uShade.value.setHex(s.shade);
  shared.uRim.value.setHex(s.rim);
  shared.uKeyDir.value.set(...s.keyDir).normalize();
  const u = G.gfx.sky.material.uniforms;
  u.uTop.value.setHex(s.top);
  u.uHor.value.setHex(s.hor);
  G.setKey = k;
  G.audio?.room(o.rev || s.rev);
  G.rain = s.outdoors;
  return s;
}
function rects(u0, v0, u1, v1, holes) {
  // rectangle minus holes, greedy strips
  const us = [...new Set([u0, u1, ...holes.flatMap((h) => [clamp(h[0], u0, u1), clamp(h[2], u0, u1)])])].sort(
      (a, b) => a - b,
    ),
    vs = [...new Set([v0, v1, ...holes.flatMap((h) => [clamp(h[1], v0, v1), clamp(h[3], v0, v1)])])].sort(
      (a, b) => a - b,
    );
  const out = [];
  for (let j = 0; j < vs.length - 1; j++) {
    let run = null;
    for (let i = 0; i < us.length - 1; i++) {
      const cu = (us[i] + us[i + 1]) / 2,
        cv = (vs[j] + vs[j + 1]) / 2;
      const inH = holes.some((h) => cu > h[0] && cu < h[2] && cv > h[1] && cv < h[3]);
      if (!inH) {
        if (run) run[2] = us[i + 1];
        else run = [us[i], vs[j], us[i + 1], vs[j + 1]];
      } else if (run) {
        out.push(run);
        run = null;
      }
    }
    if (run) out.push(run);
  }
  for (let a = 0; a < out.length; a++)
    for (let b = a + 1; b < out.length; b++)
      if (out[a][0] === out[b][0] && out[a][2] === out[b][2] && out[a][3] === out[b][1]) {
        out[a][3] = out[b][3];
        out.splice(b, 1);
        b = a;
      }
  return out;
}
export class MB {
  constructor(set, rng, ox, oz, k = 0, mir = 1) {
    this.w = G.world;
    this.set = SETS[set];
    this.rng = rng;
    this.solid = new GB();
    this.sign_ = new GB();
    this.glass = new GB();
    this.rainG = new GB();
    this.shaft = new GB();
    this.mir = mir;
    this.k = k;
    this.ox = ox;
    this.oz = oz;
    this.c = [1, 0, -1, 0][(k + 4) % 4];
    this.s = [0, 1, 0, -1][(k + 4) % 4];
    const base = M(ox, 0, oz, 0, (k * Math.PI) / 2, 0).multiply(M(0, 0, 0, 0, 0, 0, mir, 1, 1));
    for (const g of [this.solid, this.sign_, this.glass, this.rainG, this.shaft]) g.base = base;
    this.spawns = [];
    this.openings = [];
    this.mod = { spawns: this.spawns, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, name: '' };
    this.H = 4;
    this.used = [];
  }
  W(x, z) {
    x *= this.mir;
    return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c];
  }
  yaw(a) {
    return (this.k * Math.PI) / 2 + a * this.mir;
  }
  col(x0, y0, z0, x1, y1, z1, o) {
    const a = this.W(x0, z0),
      b = this.W(x1, z1);
    return this.w.addBox(a[0], y0, a[1], b[0], y1, b[1], o);
  }
  grow(x, z) {
    const p = this.W(x, z),
      m = this.mod;
    m.x0 = Math.min(m.x0, p[0]);
    m.x1 = Math.max(m.x1, p[0]);
    m.z0 = Math.min(m.z0, p[1]);
    m.z1 = Math.max(m.z1, p[1]);
  }
  box(x, y, z, sx, sy, sz, color, o = {}) {
    this.solid.add(P.box(), M(x, y + sy / 2, z, o.rx || 0, o.ry || 0, o.rz || 0, sx, sy, sz), color, o);
    if (!o.nc) return this.col(x - sx / 2, y, z - sz / 2, x + sx / 2, y + sy, z + sz / 2, o);
  }
  sign(name, x, y, z, w, h, yaw = 0, o = {}) {
    let u = A[name];
    if (!u) return;
    if (this.mir < 0) u = [u[2], u[1], u[0], u[3]];
    if (o.rep) {
    }
    this.sign_.add(P.plane(), M(x, y, z, o.rx || 0, yaw, o.rz || 0, w, h, 1), o.col ?? 0xffffff, {
      e: o.e ?? 0.15,
      p: o.p || 0,
      a: o.a ?? this.rng.next(),
      uv: u,
    });
  }
  light(x, y, z, r, hex, k = 1) {
    const p = this.W(x, z);
    const l = mkLight(p[0], y, p[1], r, hex, k);
    this.w.lights.push(l);
    return l;
  }
  prop(t, x, z, yaw = 0, o = {}) {
    const p = this.W(x, z);
    return this.w.addProp(t, p[0], o.y || 0, p[1], this.yaw(yaw), o);
  }
  spawn(role, x, z, o = {}) {
    const p = this.W(x, z);
    const s = { role, x: p[0], z: p[1], y: o.y || 0, ...o };
    if (o.to) {
      const q = this.W(o.to[0], o.to[1]);
      s.to = { x: q[0], z: q[1] };
    }
    s.y = o.y || 0;
    s.x = p[0];
    s.z = p[1];
    this.spawns.push(s);
    return s;
  }
  shaftQ(x, y0, y1, z, w, yaw, hex, spread = 1.5, dx = 0) {
    const g = this.shaft;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const a = w / 2,
      b = (w * spread) / 2;
    const p = [
      [x - c * b + dx, y0, z + s * b],
      [x + c * b + dx, y0, z - s * b],
      [x + c * a, y1, z - s * a],
      [x - c * a, y1, z + s * a],
    ];
    const T = [0, 1, 2, 0, 2, 3],
      U = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    g.add({ p: T.flatMap((i) => p[i]), n: T.flatMap(() => [0, 0, 1]), u: T.flatMap((i) => U[i]) }, M(), hex, {});
  }
  floor(x0, z0, x1, z1, holes = [], o = {}) {
    const S = this.set,
      c = o.col ?? S.floor;
    for (const r of rects(x0, z0, x1, z1, holes))
      this.box((r[0] + r[2]) / 2, -0.4, (r[1] + r[3]) / 2, r[2] - r[0], 0.4, r[3] - r[1], c, {
        p: o.p ?? S.fp,
        a: S.fa,
        g: o.g ?? S.fg,
        surf: 'floor',
        kind: 'floor',
      });
    for (const h of holes) {
      const D = 7,
        t = 0.06;
      const wx = h[2] - h[0],
        wz = h[3] - h[1],
        mx = (h[0] + h[2]) / 2,
        mz = (h[1] + h[3]) / 2;
      const q = { p: 1, nc: true };
      const pc = 0x3a5f86;
      this.box(mx, -D, h[1] - 0.02, wx, D, 0.04, pc, q);
      this.box(mx, -D, h[3] + 0.02, wx, D, 0.04, pc, q);
      this.box(h[0] - 0.02, -D, mz, 0.04, D, wz, pc, q);
      this.box(h[2] + 0.02, -D, mz, 0.04, D, wz, pc, q);
      const L = { p: 8, a: 7, nc: true, e: 0.45 };
      const T = 0.16;
      this.box(mx, 0, h[1] - T / 2, wx + T * 2, 0.035, T, PAL.mag, L);
      this.box(mx, 0, h[3] + T / 2, wx + T * 2, 0.035, T, PAL.mag, L);
      this.box(h[0] - T / 2, 0, mz, T, 0.035, wz, PAL.mag, L);
      this.box(h[2] + T / 2, 0, mz, T, 0.035, wz, PAL.mag, L);
      this.box(mx, -1.1, h[1] + 0.02, wx, 0.08, 0.04, PAL.teal, { nc: true, e: 1 });
      this.box(mx, -1.1, h[3] - 0.02, wx, 0.08, 0.04, PAL.teal, { nc: true, e: 1 });
      this.pit(h);
    }
  }
  pit(h) {
    const a = this.W(h[0], h[1]),
      b = this.W(h[2], h[3]);
    this.w.hazards.push({
      type: 'pit',
      x0: Math.min(a[0], b[0]),
      x1: Math.max(a[0], b[0]),
      z0: Math.min(a[1], b[1]),
      z1: Math.max(a[1], b[1]),
      y0: -9,
      y1: -0.6,
    });
  }
  // room shell. openings: [{side, at, w, h, y0, type}]
  shell(x0, x1, L, H, o = {}) {
    const S = this.set,
      T = 0.15;
    this.x0 = x0;
    this.x1 = x1;
    this.L = L;
    this.H = H;
    this.ops = [{ side: 'S', at: 0, w: 2.8, h: 3, y0: 0, door: true }, ...(o.ops || [])];
    const roof = S.outdoors;
    if (o.noS) this.ops.shift();
    this.grow(x0 - T, T);
    this.grow(x1 + T, -L - T);
    const sk = o.skip || [];
    this.floor(x0 - T, -L - (sk.includes('N') ? 0 : T), x1 + T, sk.includes('S') ? 0 : T, o.holes || [], {
      col: o.fcol,
      p: o.fp,
      g: o.fg,
    });
    const side = (sd) =>
      sd === 'N'
        ? { u0: x0 - T, u1: x1 + T, f: (u, y, d) => [u, y, -L - d], yaw: 0, ax: 0 }
        : sd === 'S'
          ? { u0: x0 - T, u1: x1 + T, f: (u, y, d) => [u, y, d], yaw: Math.PI, ax: 0 }
          : sd === 'E'
            ? { u0: -L - T, u1: T, f: (u, y, d) => [x1 + d, y, u], yaw: -Math.PI / 2, ax: 1 }
            : { u0: -L - T, u1: T, f: (u, y, d) => [x0 - d, y, u], yaw: Math.PI / 2, ax: 1 };
    this.side = side;
    for (const sd of ['N', 'S', 'E', 'W']) {
      if (sk.includes(sd)) {
        this.used.push([sd, 0, 999]);
        continue;
      }
      const s = side(sd);
      const ops = this.ops
        .filter((q) => q.side === sd)
        .map((q) => [q.at - q.w / 2, q.y0 || 0, q.at + q.w / 2, (q.y0 || 0) + q.h]);
      const wh = roof ? 1.15 : H;
      const put = (r, col, oo, dep, th) => {
        const u = (r[0] + r[2]) / 2,
          p = s.f(u, r[1], dep);
        const su = r[2] - r[0];
        this.box(p[0], r[1], p[2], s.ax ? th : su, r[3] - r[1], s.ax ? su : th, col, oo);
      };
      for (const r of rects(s.u0, 0, s.u1, wh, ops)) put(r, S.wall, { p: S.wp, a: S.wa, surf: 'wall' }, T / 2, T);
      if (roof) {
        for (const r of rects(s.u0, wh, s.u1, 9, ops)) {
          const u = (r[0] + r[2]) / 2,
            p = s.f(u, 0, T / 2);
          const su = r[2] - r[0];
          const a = s.ax
            ? [p[0] - T / 2, p[2] - su / 2, p[0] + T / 2, p[2] + su / 2]
            : [p[0] - su / 2, p[2] - T / 2, p[0] + su / 2, p[2] + T / 2];
          this.col(a[0], r[1], a[1], a[2], r[3], a[3], { player: false, shot: false, see: false, kind: 'air' });
        }
        const nd = ops.filter((h) => h[1] < 0.5);
        for (const r of rects(
          s.u0,
          0,
          s.u1,
          1,
          nd.map((h) => [h[0], 0, h[2], 1]),
        )) {
          put([r[0], wh, r[2], wh + 0.1], 0x7f78c8, { nc: true, g: 0.4 }, T / 2, T + 0.16);
          put([r[0], 1.62, r[2], 1.68], S.trim2, { nc: true, e: 0.8 }, T / 2, 0.06);
          const n = Math.ceil((r[2] - r[0]) / 2.2);
          for (let i = 0; i <= n; i++) {
            const u = lerp(r[0] + 0.08, r[2] - 0.08, i / n);
            put([u - 0.035, 1.2, u + 0.035, 1.72], INK, { nc: true }, T / 2, 0.07);
          }
        }
      } else {
        // skirting, tiled wainscot, neon trim and cornice, skipping openings
        const strip = (y, h, col, th, oo) => {
          const cut = ops.filter((q) => q[1] < y + h && q[3] > y).map((q) => [q[0], 0, q[2], 1]);
          for (const r of rects(s.u0 + T, 0, s.u1 - T, 1, cut))
            put([r[0], y, r[2], y + h], col, { nc: true, ...oo }, -th / 2 + 0.001, th);
        };
        strip(0, 0.16, INK, 0.07);
        strip(0.16, 0.96, S.low, 0.035, { p: S.lp, a: 2.2, g: 0.3 });
        strip(1.12, 0.05, S.trim, 0.06, { e: 1 });
        strip(H - 0.34, 0.34, S.ceil, 0.12);
        strip(H - 0.42, 0.05, S.trim2, 0.09, { e: 0.9 });
      }
      for (const q of this.ops.filter((q) => q.side === sd && q.door)) this.frame(s, q, roof);
    }
    if (!roof && !o.open) {
      const ch = o.skylight ? [o.skylight] : [];
      for (const r of rects(x0 - T, -L - T, x1 + T, T, ch))
        this.box((r[0] + r[2]) / 2, H, (r[1] + r[3]) / 2, r[2] - r[0], 0.2, r[3] - r[1], S.ceil, {
          p: 16,
          kind: 'ceil',
        });
      this.ceilingBits(o);
    }
  }
  frame(s, q, roof) {
    const S = this.set,
      c = roof ? 0x6b64b4 : 0x2f2558;
    for (const d of [-1, 1]) {
      const p = s.f(q.at + d * (q.w / 2 + 0.09), 0, 0.15);
      this.box(p[0], 0, p[2], s.ax ? 0.5 : 0.2, q.h + 0.12, s.ax ? 0.2 : 0.5, c, { g: 0.4, nc: !roof });
      const e = s.f(q.at + d * (q.w / 2 + 0.09), 0, -0.11);
      this.box(e[0], 0.1, e[2], s.ax ? 0.03 : 0.07, q.h - 0.1, s.ax ? 0.07 : 0.03, S.trim2, { nc: true, e: 1 });
    }
    const p = s.f(q.at, 0, 0.15);
    this.box(p[0], q.h, p[2], s.ax ? 0.52 : q.w + 0.38, 0.24, s.ax ? q.w + 0.38 : 0.52, c, { g: 0.4, nc: true });
    const e = s.f(q.at, 0, -0.115);
    this.box(e[0], q.h + 0.07, e[2], s.ax ? 0.03 : q.w * 0.8, 0.09, s.ax ? q.w * 0.8 : 0.03, S.trim, {
      nc: true,
      e: 1,
      p: 12,
    });
  }
  ceilingBits(o) {
    const { x0, x1, L, H, rng } = this,
      S = this.set;
    const n = Math.max(2, Math.round(L / 4));
    for (let i = 0; i < n; i++) {
      const z = (-L * (i + 0.5)) / n;
      this.box((x0 + x1) / 2, H - 0.26, z, x1 - x0, 0.26, 0.3, 0x241a48, { nc: true });
      const lx = rng.range(x0 + 1.5, x1 - 1.5);
      if (!o.dark) {
        this.box(lx, H - 0.33, z + 0.9, 1.9, 0.06, 0.34, PAL.white, { nc: true, e: 0.95 });
        this.box(lx, H - 0.28, z + 0.9, 2.1, 0.08, 0.5, INK, { nc: true });
        this.shaftQ(lx, 0, H - 0.33, z + 0.9, 1.7, 0, 0xd9ccff, 1.9);
        this.shaftQ(lx, 0, H - 0.33, z + 0.9, 0.5, Math.PI / 2, 0xd9ccff, 3.2);
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = rng.range(x0 + 0.4, x1 - 0.4),
        r = rng.range(0.05, 0.12);
      this.solid.cyl(x, H - 0.46 - r, -L / 2, r, L, i ? 0x3d5c86 : 0x7a4d7c, { rx: Math.PI / 2, seg: 7, g: 0.4 });
    }
    for (let i = 0; i < 4; i++) {
      const x = rng.range(x0 + 1, x1 - 1),
        z = rng.range(-L + 1, -1),
        l = rng.range(0.4, 1.1);
      const a = V3(x, H - 0.2, z),
        b = V3(x + rng.range(-0.7, 0.7), H - 0.2, z + rng.range(-1.4, 1.4)),
        m = a.clone().lerp(b, 0.5);
      m.y -= l;
      this.cable([a, m, b], 0.022, rng.pick([INK, PAL.mag, PAL.teal]));
    }
  }
  cable(pts, r, hex, seg = 6) {
    const c = new THREE.CatmullRomCurve3(pts);
    let p = c.getPoint(0);
    for (let i = 1; i <= seg; i++) {
      const q = c.getPoint(i / seg);
      this.solid.rod(p, q, r, hex, { seg: 5 });
      p = q;
    }
  }
  at(sd, u, f) {
    const s = this.side(sd),
      p = s.f(u, 0, 0);
    const m = M(p[0], 0, p[2], 0, s.yaw, 0);
    for (const g of [this.solid, this.sign_, this.glass, this.rainG, this.shaft]) g.push(m);
    f(s);
    for (const g of [this.solid, this.sign_, this.glass, this.rainG, this.shaft]) g.pop();
  }
  free(sd, u, w) {
    const s = this.side(sd);
    if (u - w / 2 < s.u0 + 0.4 || u + w / 2 > s.u1 - 0.4) return false;
    for (const q of this.ops) if (q.side === sd && Math.abs(q.at - u) < q.w / 2 + w / 2 + 0.3) return false;
    for (const q of this.used) if (q[0] === sd && Math.abs(q[1] - u) < (q[2] + w) / 2 + 0.15) return false;
    return true;
  }
  take(sd, u, w) {
    if (!this.free(sd, u, w)) return false;
    this.used.push([sd, u, w]);
    return true;
  }
  wallLight(sd, u, y, d, r, hex, k) {
    const s = this.side(sd),
      p = s.f(u, 0, -d);
    this.light(p[0], y, p[2], r, hex, k);
  }
  dress(o = {}) {
    // fill free wall space with set-specific detail
    const S = this.set,
      r = this.rng;
    const D = DECOR[S.id];
    for (const sd of ['W', 'E', 'N', 'S']) {
      const s = this.side(sd);
      let u = s.u0 + 0.8 + r.range(0, 0.8);
      let guard = 0;
      while (u < s.u1 - 0.8 && guard++ < 30) {
        const [name, w] = r.pick(D);
        if (this.free(sd, u + w / 2, w)) {
          this.used.push([sd, u + w / 2, w]);
          this.at(sd, u + w / 2, () => DEC[name](this, sd, u + w / 2));
          u += w + r.range(0.25, 0.9);
        } else u += 0.5;
      }
    }
  }
  fan(sd, u, y = 1.75, r = 1.45) {
    // spinning wall fan: housing, blades, hazard volume
    this.used.push([sd, u, r * 2 + 0.5]);
    const s = this.side(sd);
    const c = s.f(u, y, 0),
      p = this.W(c[0], c[2]);
    this.at(sd, u, () => {
      const g = this.solid;
      g.add(P.torus(0.09, 6, 20), M(0, y, 0.06, 0, 0, 0, r * 2.12, r * 2.12, 1.6), 0x8fa3c9, { g: 0.92 });
      g.cyl(0, y, 0.015, r, 0.03, 0x0d0a18, { rx: Math.PI / 2, seg: 20 });
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.785;
        g.box(Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98, 0.1, 0.34, 0.34, 0.22, INK, { rz: a });
      }
      g.box(0, y - r - 0.32, 0.08, r * 1.7, 0.26, 0.06, PAL.mag, { p: 8, a: 9, e: 0.3 });
      g.box(0, y - r - 0.62, 0.09, 1, 0.2, 0.05, PAL.white);
    });
    const g = new GB();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      g.push(M(0, 0, 0, 0, 0, a));
      g.add(P.cbox(0.5, r * 0.86, 0.05, 0.02, 0.7, 1), M(0.1, r * 0.5, 0, 0, 0.5, 0), i % 2 ? 0xaab8dc : 0xcfd8f2, {
        g: 0.92,
      });
      g.pop();
    }
    g.cyl(0, 0, 0, 0.24, 0.26, PAL.mag, { rx: Math.PI / 2, g: 0.6 });
    const m = new THREE.Mesh(g.build(), this.w.mSolid);
    const n = this.W(
      ...(() => {
        const q = s.f(u, 0, -0.2);
        return [q[0], q[2]];
      })(),
    );
    m.position.set(n[0], y, n[1]);
    const nx = n[0] - p[0],
      nz = n[1] - p[1],
      nl = Math.hypot(nx, nz);
    m.rotation.y = Math.atan2(nx, nz);
    const piv = new THREE.Group();
    piv.position.copy(m.position);
    piv.rotation.y = m.rotation.y;
    m.position.set(0, 0, 0);
    m.rotation.y = 0;
    piv.add(m);
    this.w.root.add(piv);
    const F = {
      type: 'fan',
      nx: nx / nl,
      nz: nz / nl,
      x: p[0],
      y,
      z: p[1],
      sp: 9,
      boost: 0,
      r,
      update(dt) {
        this.boost = Math.max(0, this.boost - dt);
        m.rotation.z += dt * (this.sp + this.boost * 40);
      },
    };
    const ax = Math.abs(nx) > Math.abs(nz);
    const dp = 0.95;
    F.x0 = p[0] - (ax ? dp : r);
    F.x1 = p[0] + (ax ? dp : r);
    F.z0 = p[1] - (ax ? r : dp);
    F.z1 = p[1] + (ax ? r : dp);
    F.y0 = y - r - 0.5;
    F.y1 = y + r + 0.4;
    this.w.hazards.push(F);
    this.w.dyn.push(F);
    this.wallLight(sd, u, y, 1.6, 5, PAL.teal, 0.8);
    return F;
  }
  panel(sd, u) {
    // electric panel hazard
    this.used.push([sd, u, 2.4]);
    const s = this.side(sd),
      c = s.f(u, 0, 0),
      p = this.W(c[0], c[2]),
      q = this.W(
        ...(() => {
          const z = s.f(u, 0, -1);
          return [z[0], z[2]];
        })(),
      );
    const nx = q[0] - p[0],
      nz = q[1] - p[1];
    this.at(sd, u, () => {
      const g = this.solid;
      g.cbox(0, 1.4, 0.1, 2, 2.2, 0.2, 0.05, 0x37557a, { g: 0.5 });
      g.box(0, 1.4, 0.205, 1.7, 1.9, 0.02, INK);
      for (let i = -2; i <= 2; i++) {
        g.cyl(i * 0.32, 1.85, 0.24, 0.07, 0.3, PAL.teal, { e: 0.9, seg: 8 });
        g.cyl(i * 0.32, 1.05, 0.24, 0.07, 0.3, PAL.teal, { e: 0.9, seg: 8 });
        g.rod(V3(i * 0.32, 1.7, 0.24), V3(-i * 0.32, 1.2, 0.26), 0.02, PAL.mag);
      }
      g.box(0, 0.42, 0.21, 1.7, 0.16, 0.03, PAL.mag, { p: 8, a: 9, e: 0.3 });
      g.rod(V3(-0.7, 2.5, 0.1), V3(-0.7, this.H, 0.1), 0.06, 0x4f7690);
      g.rod(V3(0.6, 2.5, 0.1), V3(0.6, this.H, 0.1), 0.04, INK);
    });
    const ax = Math.abs(nx) > 0.5;
    const H = {
      type: 'electric',
      x: p[0],
      y: 1.4,
      z: p[1],
      nx,
      nz,
      x0: p[0] - (ax ? 0.9 : 1.05),
      x1: p[0] + (ax ? 0.9 : 1.05),
      z0: p[1] - (ax ? 1.05 : 0.9),
      z1: p[1] + (ax ? 1.05 : 0.9),
      y0: 0,
      y1: 2.8,
      t: 0,
      update(dt) {
        this.t -= dt;
        if (this.t <= 0 && !G.headless) {
          this.t = rr(0.15, 0.9);
          const px = this.x + this.nx * 0.3,
            pz = this.z + this.nz * 0.3;
          const e = Math.hypot(px - G.player.x, pz - G.player.z);
          if (e < 22) {
            const ox = this.nz,
              oz = this.nx;
            const a = rr(-0.8, 0.8),
              b = rr(-0.8, 0.8);
            G.fx.bolt(
              V3(px + ox * a, rr(0.8, 2), pz + oz * a),
              V3(px + ox * b, rr(0.8, 2), pz + oz * b),
              0x7ff7f0,
              0.1,
              0.03,
              0.15,
            );
            if (R() < 0.3) G.audio.at('zapS', px, 1.4, pz, 0.4);
          }
        }
      },
    };
    this.w.hazards.push(H);
    this.w.dyn.push(H);
    this.wallLight(sd, u, 1.5, 0.8, 4, PAL.teal, 0.9);
  }
  window(sd, u, w = 3, y0 = 0.55, h = 2.4) {
    // breakable; add matching opening to ops before shell()
    const s = this.side(sd);
    const a = s.f(u - w / 2, 0, 0.05),
      b = s.f(u + w / 2, 0, 0.1);
    const c = this.col(a[0], y0, a[2], b[0], y0 + h, b[2], { kind: 'glass', see: false, surf: 'glass' });
    this.col(a[0], y0, a[2], b[0], y0 + h, b[2], { kind: 'pane', player: true, shot: false, see: false });
    const g = new GB();
    g.base = this.glass.base.clone();
    const m0 = s.f(u, y0 + h / 2, 0.07);
    g.add(P.plane(), M(m0[0], y0 + h / 2, m0[2], 0, s.yaw, 0, w, h, 1), 0x9fe4f0);
    const mesh = new THREE.Mesh(g.build(), this.w.mRain);
    mesh.renderOrder = 10;
    this.w.root.add(mesh);
    c.ref = {
      glass: true,
      col: c,
      mesh,
      break(dir) {
        if (!c.on) return;
        c.on = false;
        mesh.visible = false;
        G.fx.glassBreak(c, dir);
      },
    };
    this.at(sd, u, () => {
      const g = this.solid;
      for (const d of [-1, 1]) g.box(d * (w / 2 + 0.05), y0 + h / 2, 0.02, 0.14, h + 0.24, 0.3, INK);
      g.box(0, y0 - 0.05, 0.06, w + 0.3, 0.12, 0.42, 0x7f78c8, { g: 0.4 });
      g.box(0, y0 + h + 0.06, 0.02, w + 0.3, 0.14, 0.3, INK);
    });
    return c;
  }
  laser(z, y, x0 = this.x0 + 0.1, x1 = this.x1 - 0.1, o = {}) {
    const a = this.W(x0, z),
      b = this.W(x1, z);
    for (const x of [x0, x1]) {
      this.box(x, 0, z, 0.16, y + 0.28, 0.2, 0x4b4670, { nc: true, g: 0.5 });
      this.box(x, y - 0.07, z, 0.2, 0.16, 0.26, PAL.red, { nc: true, e: 1 });
    }
    this.box((x0 + x1) / 2, 0.0, z, x1 - x0, 0.012, 0.24, PAL.mag, { nc: true, p: 8, a: 7, e: 0.1 });
    const L = { ax: a[0], az: a[1], bx: b[0], bz: b[1], y, low: y < 0.7, on: true, cool: 0, ...o };
    this.w.lasers.push(L);
    return L;
  }
  door(sd, at, o = {}) {
    // kickable door filling an opening
    const s = this.side(sd),
      w = o.w || 2.8,
      h = o.h || 3,
      S = this.set;
    const c0 = s.f(at - w / 2, 0, 0.06),
      c1 = s.f(at + w / 2, 0, 0.24);
    const c = this.col(c0[0], 0, c0[2], c1[0], h, c1[2], { kind: 'door', surf: 'metal' });
    const mid = s.f(at, 0, 0.15),
      p = this.W(mid[0], mid[2]);
    const leaf = new THREE.Group();
    const yaw = this.yaw(s.yaw);
    leaf.position.set(p[0], 0, p[1]);
    leaf.rotation.y = yaw;
    const halves = o.exit ? [0] : [-1, 1];
    const parts = [];
    for (const d of halves) {
      const g = new GB();
      const lw = halves.length > 1 ? w / 2 - 0.02 : w - 0.04;
      g.cbox(0, 0, 0, lw, h - 0.04, 0.14, 0.03, o.exit ? 0x5b4a9a : 0x3f6f8c, { g: 0.5 });
      if (o.exit) {
        g.box(0, 0.95, 0.085, lw * 0.78, 0.5, 0.04, PAL.white, { e: 0.3 });
        for (const e of [-1, 1]) {
          g.box(e * lw * 0.42, 0, 0.08, 0.1, h * 0.9, 0.06, INK);
          for (let i = 0; i < 4; i++)
            g.cyl(e * lw * 0.42, -h * 0.38 + i * h * 0.25, 0.12, 0.05, 0.05, CHROME, { rx: Math.PI / 2, g: 0.95 });
        }
        g.box(0, -0.12, 0.1, lw * 0.7, 0.13, 0.09, PAL.mag, { g: 0.6 });
        g.box(0, -0.95, 0.08, lw * 0.8, 0.5, 0.03, PAL.mag, { p: 8, a: 8 });
      } else {
        g.box(0, 0.55, 0.075, lw * 0.55, 0.9, 0.03, 0x9fe4f0, { e: 0.5 });
        g.box(-d * lw * 0.36, -0.15, 0.1, 0.07, 0.6, 0.07, CHROME, { g: 0.95 });
        g.box(0, -1.05, 0.08, lw * 0.8, 0.5, 0.03, CHROME, { g: 0.92 });
      }
      const m = new THREE.Mesh(g.build(), this.w.mSolid);
      m.position.set((d * w) / 4, h / 2, 0);
      leaf.add(m);
      parts.push(m);
      if (o.exit) {
        const sg = new GB();
        sg.add(P.plane(), M(0, 0.95, 0.11, 0, 0, 0, lw * 0.74, 0.5, 1), 0xffffff, { e: 0.9, p: 1, uv: A.n_exit });
        sg.add(P.plane(), M(0, 0.95, -0.08, 0, Math.PI, 0, lw * 0.74, 0.5, 1), 0xffffff, { e: 0.9, uv: A.n_exit });
        m.add(new THREE.Mesh(sg.build(), this.w.mSign));
      }
    }
    this.w.root.add(leaf);
    const n = s.f(at, 0, 1),
      q = this.W(n[0], n[2]);
    const D = {
      col: c,
      open: false,
      exit: !!o.exit,
      locked: !!o.locked,
      x: p[0],
      z: p[1],
      nx: q[0] - p[0],
      nz: q[1] - p[1],
      leaf,
      parts,
      shakeT: 0,
      kick(dir, force) {
        if (this.open) return true;
        if (this.locked && !force) {
          this.shakeT = 0.25;
          G.audio.at('clang', this.x, 1.4, this.z);
          return false;
        }
        this.open = true;
        c.on = false;
        G.world.touchNav(c);
        for (const m of parts) {
          m.updateWorldMatrix(true, false);
          const o3 = m;
          const pos = new THREE.Vector3(),
            qu = new THREE.Quaternion(),
            sc = new THREE.Vector3();
          m.matrixWorld.decompose(pos, qu, sc);
          G.gfx.scene.add(o3);
          o3.position.copy(pos);
          o3.quaternion.copy(qu);
          o3.scale.copy(sc);
          G.fx.limb(o3, dir.x * 13 + rr(-1, 1), 3.2, dir.z * 13 + rr(-1, 1), 0.15, 4, 4.5);
        }
        G.fx.sparks(this.x, 1.5, this.z, 18, 0xffd9a0, 9);
        G.fx.smoke(this.x, 1, this.z, 7);
        G.fx.word('BOOT!', this.x, 2, this.z, 1.7);
        G.fx.shake(0.6);
        G.fx.stop(0.05);
        G.audio.at('door', this.x, 1.4, this.z);
        G.ep?.onDoor?.(this);
        return true;
      },
      update(dt) {
        if (this.shakeT > 0) {
          this.shakeT -= dt;
          leaf.position.x = this.x + (this.shakeT > 0 ? Math.sin(this.shakeT * 90) * 0.03 : 0);
        }
      },
    };
    c.ref = D;
    this.w.doors.push(D);
    this.w.dyn.push(D);
    return D;
  }
  finish(name) {
    const m = this.mod;
    m.name = name;
    const g = (m.group = new THREE.Group());
    const add = (b, mat, ro) => {
      if (!b.empty) {
        const x = new THREE.Mesh(b.build(), mat);
        x.renderOrder = ro || 0;
        x.matrixAutoUpdate = false;
        g.add(x);
      }
    };
    add(this.solid, this.w.mSolid);
    add(this.sign_, this.w.mSign);
    add(this.glass, this.w.mGlass, 9);
    add(this.rainG, this.w.mRain, 9);
    add(this.shaft, this.w.mShaft, 12);
    this.w.root.add(g);
    this.w.mods.push(m);
    return m;
  }
}
// ---- wall decor, drawn in a wall-local frame: x along, y up, +z into the room ----
const shelfPoster = ['poster0', 'poster1', 'poster2', 'poster3', 'poster4', 'poster5', 'poster6', 'poster7'];
const DEC = {
  poster(b) {
    const r = b.rng,
      t = r.range(-0.04, 0.04);
    b.solid.box(0, 1.98, 0.02, 1.12, 1.52, 0.04, INK, { rz: t });
    b.sign(r.pick(shelfPoster), 0, 1.98, 0.05, 1, 1.42, 0, { rz: t, e: 0.22 });
  },
  posters2(b) {
    const r = b.rng;
    for (const x of [-0.6, 0.6]) {
      b.solid.box(x, 1.98, 0.02, 1.08, 1.5, 0.04, INK, { rz: 0 });
      b.sign(r.pick(shelfPoster), x, 1.98, 0.05, 0.98, 1.4, 0, { e: 0.2 });
    }
  },
  neon(b, sd, u) {
    const s = b.rng.pick(b.set.signs),
      y = b.rng.range(2.35, 2.75);
    b.solid.box(0, y, 0.1, 2.2, 0.82, 0.16, INK);
    b.sign('n_' + s, 0, y, 0.19, 2.1, 0.72, 0, { e: 0.95, p: b.rng.chance(0.4) ? 1 : 0 });
    b.solid.box(-0.8, y + 0.5, 0.08, 0.05, 0.3, 0.05, INK);
    b.solid.box(0.8, y + 0.5, 0.08, 0.05, 0.3, 0.05, INK);
    b.wallLight(
      sd,
      u,
      y,
      0.9,
      5.5,
      { ramen: PAL.teal, video: PAL.teal, core: PAL.teal, hair: 0x9a6bff, pizza: 0xff8a4c }[s] || PAL.mag,
      0.95,
    );
  },
  barred(b) {
    const g = b.solid,
      y = 2.05;
    g.box(0, y, 0.01, 1.7, 1.4, 0.03, 0x3f6fb0, { e: 0.55, p: 9 });
    g.box(0, y - 0.75, 0.1, 1.9, 0.1, 0.24, 0x7f78c8);
    g.box(0, y + 0.75, 0.06, 1.9, 0.1, 0.14, INK);
    for (const d of [-1, 1]) g.box(d * 0.9, y, 0.06, 0.1, 1.5, 0.14, INK);
    for (let i = -2; i <= 2; i++) g.cyl(i * 0.3, y, 0.1, 0.032, 1.44, INK, { seg: 6 });
    g.box(0, y, 0.1, 1.7, 0.05, 0.05, INK);
  },
  tape(b) {
    const g = b.solid;
    g.box(0, 1.35, 0.03, 1.4, 2.5, 0.05, 0x352a5e);
    g.box(0, 1.35, 0.06, 1.2, 2.3, 0.03, 0x1a1330);
    b.sign('tape', 0, 1.55, 0.1, 2, 0.17, 0, { rz: 0.42, e: 0.25 });
    b.sign('tape', 0, 1.2, 0.11, 2, 0.17, 0, { rz: -0.36, e: 0.25 });
    b.sign('tape', 0, 1.9, 0.12, 1.9, 0.17, 0, { rz: -0.1, e: 0.25 });
  },
  cables(b) {
    const r = b.rng;
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.13;
      b.cable(
        [
          V3(x, b.H - 0.4, 0.09),
          V3(x + r.range(-0.2, 0.2), b.H * 0.6, 0.11),
          V3(x * 2.2 + r.range(-0.15, 0.15), 1.4, 0.09),
          V3(x * 1.5, 0.15, 0.16),
        ],
        0.032,
        r.pick([INK, PAL.mag, PAL.teal, 0x7a4d7c]),
        7,
      );
    }
    b.solid.box(0, 1.3, 0.1, 0.6, 0.4, 0.16, 0x4f7690, { g: 0.4 });
    b.solid.box(0, 1.3, 0.19, 0.1, 0.1, 0.02, PAL.mag, { e: 1 });
  },
  pipes(b) {
    const g = b.solid;
    for (const [x, r, c] of [
      [-0.25, 0.12, 0x7a4d7c],
      [0.1, 0.08, 0x3d5c86],
      [0.34, 0.05, 0x2f9c8a],
    ]) {
      g.cyl(x, b.H / 2, r + 0.05, r, b.H - 0.2, c, { seg: 9, g: 0.5 });
      for (const y of [0.9, 2.3]) g.cyl(x, y, r + 0.05, r * 1.3, 0.09, INK, { seg: 9 });
    }
    g.add(P.torus(0.16, 5, 12), M(0.1, 1.5, 0.24, 0, 0, 0, 0.34), PAL.mag, { g: 0.7 });
  },
  screens(b, sd, u) {
    const g = b.solid;
    g.box(0, 2, 0.06, 2.1, 1.5, 0.1, INK);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 3; x++) {
        g.cbox((x - 1) * 0.67, 1.67 + y * 0.68, 0.16, 0.62, 0.62, 0.14, 0.03, 0x4b4670);
        b.sign('scr' + b.rng.int(0, 7), (x - 1) * 0.67, 1.67 + y * 0.68, 0.245, 0.52, 0.46, 0, {
          e: 0.85,
          p: b.rng.chance(0.5) ? 2 : 1,
        });
      }
    b.wallLight(sd, u, 2, 1, 4.2, 0x8fd8ff, 0.6);
  },
  vent(b) {
    const g = b.solid;
    g.box(0, 2.6, 0.04, 1, 0.7, 0.08, 0x5b6a94, { g: 0.4 });
    for (let i = 0; i < 5; i++) g.box(0, 2.36 + i * 0.12, 0.085, 0.86, 0.045, 0.03, INK);
  },
  tube(b, sd, u) {
    const c = b.rng.chance(0.5) ? PAL.mag : PAL.teal;
    b.solid.box(0, 1.95, 0.04, 0.26, 1.6, 0.08, INK);
    b.solid.cyl(0, 1.95, 0.11, 0.045, 1.45, c, { e: 1, seg: 8 });
    b.wallLight(sd, u, 2, 0.7, 4.6, c, 0.9);
  },
  shop(b, sd, u) {
    const r = b.rng,
      g = b.solid,
      s = r.pick(b.set.signs);
    g.box(0, 1.35, 0.05, 3.1, 2.7, 0.08, 0x5a4a86);
    g.box(0, 1.3, 0.1, 2.8, 2.4, 0.04, r.pick([0x7ed2cc, 0xe88db4, 0xa995e0]), { p: 9, e: 0.22 });
    g.box(0, 0.1, 0.16, 2.9, 0.12, 0.1, CHROME, { g: 0.92 });
    for (let i = 0; i < 8; i++)
      g.box(-1.31 + i * 0.375, 2.62, 0.5, 0.375, 0.06, 0.95, i % 2 ? PAL.white : PAL.mag, { rx: 0.42 });
    g.box(0, 3.2, 0.12, 3, 0.8, 0.2, INK);
    b.sign('n_' + s, 0, 3.2, 0.23, 2.6, 0.74, 0, { e: 0.95, p: r.chance(0.3) ? 1 : 0 });
    b.wallLight(sd, u, 3, 1.2, 6, s === 'ramen' || s === 'video' ? PAL.teal : PAL.mag, 0.9);
    if (r.chance(0.4)) {
      b.sign('tape', 0, 1.3, 0.14, 2.9, 0.2, 0, { rz: 0.12, e: 0.2 });
    }
  },
  racks(b) {
    const g = b.solid,
      n = 3;
    for (let i = 0; i < n; i++) {
      const x = (i - 1) * 0.95;
      g.box(x, 1.25, 0.22, 0.9, 2.4, 0.42, 0x223850);
      g.box(x, 1.28, 0.435, 0.78, 2.14, 0.02, 0x101c2c, { p: 7 });
      g.box(x - 0.43, 1.25, 0.44, 0.04, 2.36, 0.04, 0x4f7690, { g: 0.5 });
    }
    g.box(0, 2.5, 0.22, 2.9, 0.08, 0.5, 0x4f7690);
    for (let i = 0; i < 4; i++)
      b.cable(
        [V3(-1 + i * 0.6, 2.54, 0.2), V3(-1 + i * 0.6, b.H * 0.8, 0.12), V3(-0.8 + i * 0.55, b.H - 0.2, 0.1)],
        0.03,
        i % 2 ? PAL.mag : PAL.teal,
        4,
      );
  },
  cool(b, sd, u) {
    const g = b.solid;
    g.cyl(0, 1.2, 0.35, 0.34, 2.2, 0x9fe4f0, { seg: 12, e: 0.3, g: 0.7 });
    g.cyl(0, 1.2, 0.35, 0.2, 2.1, PAL.mag, { seg: 10, e: 0.8 });
    for (const y of [0.12, 1.2, 2.3]) g.cyl(0, y, 0.35, 0.4, 0.16, 0x4f7690, { seg: 12, g: 0.6 });
    g.cyl(0, (b.H + 2.3) / 2, 0.35, 0.1, b.H - 2.3, 0x4f7690, { seg: 8 });
    b.wallLight(sd, u, 1.4, 1, 4.6, PAL.mag, 0.8);
  },
  billboard(b, sd, u) {
    const g = b.solid,
      s = b.rng.pick(b.set.signs);
    for (const d of [-1, 1]) {
      g.box(d * 1.4, 2.2, -0.25, 0.12, 4.4, 0.12, INK);
      g.rod(V3(d * 1.4, 3.6, -0.25), V3(d * 1.4, 1.1, -1.1), 0.05, INK);
    }
    g.box(0, 3.6, -0.15, 3.6, 1.5, 0.16, 0x241a48);
    b.sign('n_' + s, 0, 3.6, -0.05, 3.4, 1.3, 0, { e: 0.95, p: 1, a: 0.3 });
    for (let i = -1; i < 2; i++) {
      g.cyl(i, 4.45, 0.1, 0.07, 0.2, CHROME, { rx: 0.8 });
    }
    b.wallLight(sd, u, 3.4, 1.6, 9, PAL.mag, 1);
  },
  antenna(b, sd, u) {
    const g = b.solid;
    g.cyl(0, 2.4, -0.2, 0.06, 4.8, 0x8fa3c9, { seg: 6, g: 0.6 });
    for (let i = 0; i < 4; i++) g.box(0, 2.4 + i * 0.6, -0.2, 1.4 - i * 0.25, 0.05, 0.05, 0x8fa3c9);
    g.sph(0, 4.85, -0.2, 0.09, PAL.mag, { e: 1 });
  },
  dish(b) {
    const g = b.solid;
    g.cyl(0, 0.8, 0.5, 0.08, 1.6, INK);
    g.add(P.dome(14, 4), M(0, 1.9, 0.5, 2.2, 0.4, 0, 1.7, 0.6, 1.7), 0xcfd8f2, { g: 0.4 });
    g.rod(V3(0, 1.9, 0.5), V3(0.2, 2.6, 1), 0.03, INK);
  },
};
const DECOR = {
  lobby: [
    ['poster', 1.3],
    ['posters2', 2.5],
    ['neon', 2.4],
    ['barred', 2.1],
    ['tape', 2],
    ['tube', 0.6],
    ['pipes', 1],
    ['screens', 2.4],
    ['poster', 1.3],
    ['tube', 0.6],
  ],
  arcade: [
    ['shop', 3.3],
    ['shop', 3.3],
    ['poster', 1.3],
    ['posters2', 2.5],
    ['tube', 0.6],
    ['neon', 2.4],
    ['screens', 2.4],
    ['tape', 2],
  ],
  servers: [
    ['racks', 3],
    ['racks', 3],
    ['cables', 1],
    ['cool', 1.1],
    ['screens', 2.4],
    ['vent', 1.2],
    ['tube', 0.6],
    ['pipes', 1],
    ['tape', 2],
  ],
  roof: [
    ['billboard', 4],
    ['antenna', 1.8],
    ['dish', 2],
    ['antenna', 1.8],
    ['billboard', 4],
  ],
};
// cover prop by set
const cover = (b, x, z, yaw = 0) => {
  const s = b.set.id;
  if (s === 'lobby') b.prop(b.rng.chance(0.6) ? 'crate' : 'crate', x, z, yaw);
  else if (s === 'arcade') b.prop('cabinet', x, z, yaw);
  else if (s === 'servers') b.prop('rack', x, z, yaw);
  else b.prop('ac', x, z, yaw);
};
const small = (b, x, z) => {
  const s = b.set.id,
    r = b.rng;
  b.prop(
    s === 'servers'
      ? r.pick(['monitor', 'barrel', 'monitor'])
      : s === 'roof'
        ? r.pick(['barrel', 'crate'])
        : r.pick(['plant', 'plant', 'monitor', 'chair']),
    x,
    z,
    r.range(-0.6, 0.6),
  );
};
const vend = (b, x, z, yaw) => b.prop(b.rng.chance(0.5) ? 'vend0' : 'vend1', x, z, yaw);
const HP = Math.PI / 2;
// ---- modules. local space: entrance at origin, travel along -z. Each returns its exit. ----
export const MODULES = {
  opening(b) {
    const L = 16,
      H = 4.6;
    b.shell(-5.5, 5.5, L, H, { ops: [{ side: 'N', at: 0, w: 2.8, h: 3, door: true }] }); // the first ten seconds
    b.prop('vend0', -2.7, -6.4, 0.0);
    b.spawn('usher', -2.9, -7.7, { emerge: true, to: [-0.7, -7.6] });
    b.box(3.1, 0, -6.6, 2.6, 1.05, 0.8, 0x6a4bb0, { g: 0.5 });
    b.box(3.1, 1.05, -6.6, 2.8, 0.08, 1, PAL.mag, { nc: true, e: 0.5 });
    b.prop('monitor', 3.5, -7.6, 0.3);
    b.prop('plant', -4.7, -2);
    b.prop('plant', 4.7, -2);
    b.laser(-11, 1.12);
    b.spawn('usher', 2.6, -12.8, { face: true });
    b.spawn('usher', -3.2, -13.6);
    b.prop('crate', -4.3, -13.2, 0.2);
    b.sign('n_floor', 0, 3.55, -15.95, 2.6, 0.8, 0, { e: 0.9 });
    b.dress();
    return { x: 0, z: -L, d: 0 };
  },
  fanhall(b) {
    const L = 15;
    b.shell(-6, 6, L, 4.8, { ops: [{ side: 'N', at: -2, w: 2.8, h: 3, door: true }] });
    b.fan('W', -7.2);
    b.fan('E', -5.4);
    b.fan('E', -11.2);
    cover(b, 2.4, -8.2);
    cover(b, -1.6, -11);
    b.spawn('bouncer', -0.8, -7.4, { face: true });
    b.spawn('usher', 3.4, -11.4);
    b.spawn('runner', -3.8, -12.8);
    b.spawn('usher', 0, -13);
    small(b, -5, -2);
    small(b, 5.2, -13.8);
    b.dress();
    return { x: -2, z: -L, d: 0 };
  },
  pits(b) {
    const L = 16;
    const h = [
      [-3.4, -6.4, -1, -4],
      [1.2, -6.4, 3.6, -4],
      [-1.1, -11, 1.3, -8.6],
      [-5, -11, -2.8, -8.6],
      [3, -11, 5, -8.6],
    ];
    b.shell(-5.6, 5.6, L, 5, { holes: h, fp: 4, ops: [{ side: 'N', at: 1.6, w: 2.8, h: 3, door: true }] });
    b.spawn('camera', 0, -12.6, { y: 2.4 });
    b.spawn('usher', -3.4, -13.4);
    b.spawn('usher', 2.2, -7.5);
    b.spawn('bouncer', -2.2, -7.5);
    vend(b, 5, -14.6, -HP);
    cover(b, -4.4, -14.8);
    b.sign('tape', 0, 2.4, -0.02, 2, 0.17, Math.PI, { e: 0.2 });
    b.dress();
    return { x: 1.6, z: -L, d: 0 };
  },
  mezz(b) {
    const L = 16,
      H = 6;
    b.shell(-6.5, 6.5, L, H, { ops: [{ side: 'N', at: 0, w: 2.8, h: 3, door: true }] });
    for (const s of [-1, 1]) {
      b.box(s * 5.2, 0, -8, 2.6, 1.25, 8, b.set.wall, { p: 1, g: 0.3 });
      b.box(s * 3.87, 1.16, -8, 0.1, 0.1, 8, PAL.mag, { nc: true, e: 1 });
      b.box(s * 5.2, 1.25, -8, 2.6, 0.03, 8, b.set.low, { nc: true, p: 3, a: 1.4 });
      b.box(s * 5.2, 0, -3.5, 1.6, 0.62, 1, 0x4b4670, {});
    }
    b.spawn('usher', -5.2, -9.4, { y: 1.28, face: true });
    b.spawn('usher', 5.2, -10.8, { y: 1.28 });
    b.spawn('runner', 0, -13);
    b.spawn('bouncer', 0, -10.5);
    b.spawn('usher', 5.2, -5.4, { y: 1.28 });
    b.prop('barrel', -1.7, -9.6);
    b.prop('barrel', 1.9, -6.2);
    vend(b, -5.9, -14.5, HP);
    small(b, 4.6, -14.6);
    b.dress();
    return { x: 0, z: -L, d: 0 };
  },
  lasers(b) {
    const L = 15;
    b.shell(-3.6, 3.6, L, 4, { ops: [{ side: 'N', at: 0, w: 2.8, h: 3, door: true }] });
    b.laser(-3.8, 1.12);
    b.laser(-7.4, 0.42);
    b.laser(-11, 1.12);
    b.spawn('runner', 1.4, -13);
    b.spawn('usher', -2, -9.2, { face: true });
    b.spawn('runner', -1.4, -13.6);
    b.spawn('usher', 2, -5.6);
    small(b, -3, -1.6);
    small(b, 3, -9.2);
    b.dress();
    return { x: 0, z: -L, d: 0 };
  },
  windows(b) {
    const L = 15,
      ops = [{ side: 'N', at: -2, w: 2.8, h: 3, door: true }];
    const ws = [-3.4, -7.4, -11.4];
    for (const z of ws) ops.push({ side: 'E', at: z, w: 3, y0: 0.55, h: 2.4 });
    b.shell(-5.5, 5.5, L, 4.8, { ops });
    for (const z of ws) b.window('E', z);
    b.spawn('usher', 4.2, -7.4, { face: true });
    b.spawn('bouncer', 2.6, -10.8);
    b.spawn('usher', -3.6, -12.6);
    b.spawn('camera', 0, -12.4, { y: 2.5 });
    cover(b, -3.4, -7);
    b.prop('chair', 1.8, -4.6, 2);
    vend(b, -4.9, -2.6, HP);
    b.dress();
    return { x: -2, z: -L, d: 0 };
  },
  electric(b) {
    const L = 14;
    b.shell(-5, 5, L, 4.6, { ops: [{ side: 'N', at: 2, w: 2.8, h: 3, door: true }] });
    b.panel('W', -5);
    b.panel('E', -8.4);
    b.panel('W', -11);
    cover(b, 0, -9.4);
    b.spawn('bouncer', 1.2, -6.4, { face: true });
    b.spawn('usher', -2.4, -10.8);
    b.spawn('runner', 3, -11.8);
    b.spawn('usher', -3, -7.6);
    small(b, 4.3, -1.6);
    small(b, -4.2, -13);
    b.dress();
    return { x: 2, z: -L, d: 0 };
  },
  stalls(b) {
    const L = 16;
    b.shell(-6.5, 6.5, L, 4.8, { ops: [{ side: 'N', at: 3, w: 2.8, h: 3, door: true }] });
    for (const [x, z, r] of [
      [-3, -4.6, HP],
      [-3, -5.8, HP],
      [2.6, -5.2, -HP],
      [2.6, -6.4, -HP],
      [-0.4, -9.4, 0],
      [0.9, -9.4, 0],
      [-4.6, -11, HP],
      [4.6, -10.4, -HP],
    ])
      cover(b, x, z, r);
    b.spawn('usher', -0.2, -11.2);
    b.spawn('usher', 5, -7.6);
    b.spawn('runner', -5.2, -13.4);
    b.spawn('camera', 1, -13, { y: 2.5 });
    b.spawn('usher', -5.4, -7.6);
    vend(b, 5.9, -14, -HP);
    b.prop('barrel', -5.6, -9);
    b.dress();
    return { x: 3, z: -L, d: 0 };
  },
  atrium(b) {
    const L = 17,
      H = 8;
    b.shell(-7, 7, L, H, {
      holes: [
        [-4, -11, -1.1, -6],
        [1.1, -11, 4, -6],
      ],
      skylight: [-3, -11, 3, -6],
      ops: [{ side: 'N', at: 0, w: 2.8, h: 3, door: true }],
    });
    for (const x of [-2, 0, 2]) b.shaftQ(x, -1, H, -8.5 + x * 0.4, 1.8, 0.3, 0xb5a6ff, 1.3, 1.6);
    b.box(0, 0, -8.5, 0.001, 0.001, 0.001, INK, { nc: true });
    for (const s of [-1, 1])
      for (const z of [-4.8, -12.4]) b.box(s * 4.8, 0, z, 0.7, H, 0.7, b.set.low, { p: 1, g: 0.3 });
    b.spawn('camera', -3, -9, { y: 3 });
    b.spawn('usher', 5.4, -8.6);
    b.spawn('usher', -5.4, -12.4);
    b.spawn('bouncer', 0, -13);
    b.spawn('camera', 3.4, -8, { y: 3.2 });
    small(b, -6.2, -2);
    small(b, 6.2, -2);
    vend(b, 6.4, -14.8, -HP);
    b.light(0, 5, -8.5, 11, b.set.trim, 0.7);
    b.dress();
    return { x: 0, z: -L, d: 0 };
  },
  turn(b) {
    const L = 12;
    b.shell(-6.5, 5, L, 4.6, { ops: [{ side: 'W', at: -7.6, w: 2.8, h: 3, door: true }] });
    b.fan('N', -1.2);
    b.spawn('usher', -1, -9.6, { face: true });
    b.spawn('runner', -4.8, -7.6);
    b.spawn('bouncer', -2.6, -7.2);
    b.spawn('usher', 3.4, -9);
    cover(b, 2.6, -5.4);
    vend(b, 4.4, -10.4, -HP);
    small(b, -5.6, -2);
    b.sign('arrow', -1.2, 3.9, -11.95, 0.7, 0.7, 0, { rz: HP, e: 0.9 });
    b.dress();
    return { x: -6.5, z: -7.6, d: 1 };
  },
};
export function liftRoom(b) {
  const L = 3.6,
    H = 3;
  b.x0 = -1.7;
  const S = b.set;
  b.shell(-1.75, 1.75, L, H, {
    noS: true,
    open: true,
    ops: [{ side: 'N', at: 0, w: 2.8, h: 2.8, door: false }],
    fcol: 0x5a3a78,
    fp: 3,
    fg: 0.5,
  });
  if (S.outdoors) {
    for (const [x, z, sx, sz] of [
      [-1.82, -L / 2, 0.15, L],
      [1.82, -L / 2, 0.15, L],
      [0, 0.08, 3.8, 0.15],
    ])
      b.box(x, 0, z, sx, H, sz, 0x3f3a78, { p: 6, a: 2, nc: true });
  }
  b.box(0, H, -L / 2, 3.9, 0.2, L + 0.3, 0x241a48, { kind: 'ceil' });
  b.box(0, H - 0.06, -L / 2, 1.6, 0.06, 1.6, PAL.white, { nc: true, e: 1 });
  b.box(-1.7, 0.95, -1.7, 0.06, 0.07, 2.8, CHROME, { nc: true, g: 0.95 });
  b.box(1.7, 0.95, -1.7, 0.06, 0.07, 2.8, CHROME, { nc: true, g: 0.95 });
  b.box(1.68, 1.1, -2.9, 0.06, 0.7, 0.3, CHROME, { nc: true, g: 0.5 });
  for (let i = 0; i < 6; i++)
    b.box(1.64, 1.2 + i * 0.1, -2.9, 0.03, 0.06, 0.06, i === 2 ? PAL.mag : PAL.white, { nc: true, e: 1 });
  b.sign('poster1', -1.68, 1.95, -1.8, 0.75, 1.06, HP, { e: 0.3 });
  b.light(0, 2.4, -1.8, 4, 0xffe0f0, 0.7);
  const doors = [];
  for (const s of [-1, 1]) {
    const g = new GB();
    g.cbox(0, 1.4, 0, 1.4, 2.8, 0.1, 0.03, 0x9a8fc8, { g: 0.92 });
    g.box(-s * 0.66, 1.4, 0.06, 0.05, 2.7, 0.02, INK);
    g.box(0, 1.4, 0.06, 1, 0.5, 0.02, PAL.mag, { p: 8, a: 9 });
    g.box(0, 1.4, -0.06, 1, 0.5, 0.02, PAL.mag, { p: 8, a: 9 });
    const m = new THREE.Mesh(g.build(), b.w.mSolid);
    const p = b.W(s * 0.7, -L - 0.06);
    m.position.set(p[0], 0, p[1]);
    m.rotation.y = b.yaw(0);
    b.w.root.add(m);
    const q = b.W(s * 2.05, -L - 0.06);
    doors.push({ m, a: p, b: q });
  }
  const c = b.col(-1.4, 0, -L - 0.12, 1.4, 2.8, -L, { kind: 'lift' });
  return { doors, col: c, exit: { x: 0, z: -L, d: 0 } };
}
export function exitRoom(b, last) {
  const L = 10;
  b.shell(-5, 5, L, 4.6, { ops: [{ side: 'N', at: 0, w: 2.8, h: 3, door: true }] });
  const d = b.door('N', 0, { exit: true, locked: true });
  b.spawn('usher', -2.8, -7.8, { face: true });
  b.spawn('bouncer', 2, -7);
  b.spawn('runner', 3.4, -8.6);
  b.spawn('usher', 0, -6.8);
  b.spawn('camera', -2.4, -6, { y: 2.4 });
  vend(b, -4.4, -4.2, HP);
  cover(b, 3.2, -4.4);
  b.grow(0, -L - 4.4);
  b.box(0, 3.45, -9.93, 3.4, 0.1, 0.08, PAL.teal, { nc: true, e: 1, p: 12 });
  b.dress();
  b.light(0, 2.6, -8.4, 7, PAL.teal, 0.9); // short bright corridor behind the door
  b.box(0, -0.4, -L - 2.2, 3.4, 0.4, 4.2, 0x4a3a86, { p: 3, a: 1.5, g: 0.8, kind: 'floor' });
  for (const s of [-1, 1]) b.box(s * 1.75, 0, -L - 2.2, 0.1, 3.2, 4.2, 0x5a3a98, { p: 6, a: 2 });
  b.box(0, 3.2, -L - 2.2, 3.6, 0.1, 4.2, 0x2a1f52, { kind: 'ceil' });
  b.box(0, 0, -L - 4.3, 3.4, 3.2, 0.1, PAL.white, { e: 0.9 });
  b.sign('n_exit', 0, 2.2, -L - 4.2, 2, 0.7, 0, { e: 1 });
  return { door: d, exit: { x: 0, z: -L, d: 0 } };
}
// chain: returns next module transform from an exit
const step = (b, e) => {
  const T = 0.3;
  const hd = e.d;
  const dx = hd === 1 ? -T : 0,
    dz = hd === 1 ? 0 : -T;
  const p = b.W(e.x + dx, e.z + dz);
  return { x: p[0], z: p[1], k: (b.k + (hd === 1 ? b.mir : 0) + 4) % 4 };
};
export function buildFloor(seed, set, idx, count) {
  const w = G.world,
    rng = new RNG(seed);
  w.clear();
  applySet(set);
  let at = { x: 0, z: 0, k: 0 };
  let b = new MB(set, rng, 0, 0, 0, 1);
  const lift = liftRoom(b);
  b.finish('lift');
  w.lift = lift;
  at = step(b, lift.exit);
  const pool = rng.shuffle(['fanhall', 'pits', 'mezz', 'lasers', 'windows', 'electric', 'stalls', 'atrium']);
  const list = [];
  const n = count >= 10 ? 5 : 4;
  if (idx === 0) list.push('opening', rng.pick(['fanhall', 'fanhall', 'electric']));
  while (list.length < n) {
    const m = pool.pop();
    if (!list.includes(m)) list.push(m);
  }
  if (idx > 0 && rng.chance(0.7)) list[rng.int(1, n - 2)] = 'turn';
  const boxes = [];
  const fits = (at, w0, L) => {
    const c = [1, 0, -1, 0][at.k],
      s = [0, 1, 0, -1][at.k];
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (const [x, z] of [
      [-w0, -0.2],
      [w0, -L],
    ]) {
      const X = at.x + x * c + z * s,
        Z = at.z - x * s + z * c;
      x0 = Math.min(x0, X);
      x1 = Math.max(x1, X);
      z0 = Math.min(z0, Z);
      z1 = Math.max(z1, Z);
    }
    for (const q of boxes) if (x0 < q.x1 - 0.4 && x1 > q.x0 + 0.4 && z0 < q.z1 - 0.4 && z1 > q.z0 + 0.4) return false;
    return true;
  };
  for (let i = 0; i < list.length; i++) {
    let name = list[i];
    let mir = rng.chance(0.5) && name !== 'opening' ? -1 : 1;
    if (name === 'turn') {
      if (at.k === 1) mir = -1;
      else if (at.k === 3) mir = 1;
    }
    if (!fits(at, 7.4, 17)) name = 'lasers';
    b = new MB(set, rng, at.x, at.z, at.k, mir);
    const e = MODULES[name](b);
    const m = b.finish(name);
    m.idx = i;
    boxes.push(m);
    at = step(b, e);
    m.exit = { x: at.x, z: at.z };
  }
  b = new MB(set, rng, at.x, at.z, at.k, rng.chance(0.5) ? -1 : 1);
  const ex = exitRoom(b);
  const m = b.finish('exit');
  m.idx = list.length;
  w.exitDoor = ex.door;
  w.exit = { x: ex.door.x, z: ex.door.z };
  m.exit = w.exit;
  const q = b.W(0, -11.6);
  w.exitPt = { x: q[0], z: q[1] };
  w.names = list;
  w.buildNav();
  return w;
}
