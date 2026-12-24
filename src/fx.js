// Pooled effects: sprites, decals, beams, blob shadows, debris, coolant, detached limbs, shake and hit-stop.
import * as THREE from 'three';
import { G, PAL, clamp, rr, R, V3, TAU, lerp, easeBack, easeOut } from './core.js';
import { toonMat, fxMat, shared } from './gfx.js';
import { GB, M, P, instanced } from './geom.js';
import { A, ASPECT } from './atlas.js';
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Color(),
  UP = new THREE.Vector3(0, 1, 0),
  FW = new THREE.Vector3(0, 0, 1),
  _e = new THREE.Euler();
const mono = (prim, m, col, o) => {
  const g = new GB();
  g.add(prim, m, col, o);
  return g.build();
};
class Pool {
  // immediate-mode instanced quads / boxes, rewritten each frame
  constructor(geo, mat, n, order) {
    this.mesh = instanced(geo, mat, n);
    this.mesh.renderOrder = order || 0;
    this.n = 0;
    this.max = n;
    const a = this.mesh.geometry.attributes;
    this.col = a.iCol;
    this.uv = a.iUV;
    this.mat = a.iMat;
    G.gfx.scene.add(this.mesh);
  }
  put(m, r, g, b, a, uv, em = 0, id = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    this.col.setXYZW(i, r, g, b, a);
    if (uv) this.uv.setXYZW(i, uv[0], uv[1], uv[2], uv[3]);
    this.mat.setXYZW(i, em, 0, id, 0);
  }
  flush() {
    this.mesh.count = this.n;
    if (this.n) {
      this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.uv.needsUpdate = this.mat.needsUpdate = true;
    }
    this.n = 0;
  }
}
export class FX {
  constructor() {
    const plane = mono(P.plane(), M(), 0xffffff),
      box = mono(P.box(), M(), 0xffffff);
    this.spr = new Pool(plane, fxMat({ atlas: true, nofog: true, glow: 0.0 }), 200, 20);
    this.top = new Pool(plane, fxMat({ atlas: true, nofog: true, depthTest: false, glow: 0.15 }), 64, 40);
    this.add = new Pool(plane, fxMat({ atlas: true, add: true, glow: 0.8 }), 160, 30);
    this.beamP = new Pool(box, fxMat({ add: true, glow: 1 }), 160, 25);
    this.lineP = new Pool(box, fxMat({ glow: 0.3, nofog: true }), 260, 24);
    this.blob = new Pool(
      mono(P.plane(), M(0, 0, 0, -Math.PI / 2), 0x000000),
      fxMat({ atlas: true, offset: true, glow: 0 }),
      64,
      5,
    );
    this.dec = instanced(plane, fxMat({ atlas: true, offset: true, glow: 0, side: THREE.FrontSide }), 150);
    this.dec.renderOrder = 6;
    G.gfx.scene.add(this.dec);
    this.decN = 0;
    this.decC = 0;
    const T = (o) => toonMat({ nopat: true, rim: 0.3, ...o });
    const mk = (geo, mat, n) => ({ pool: new Pool(geo, mat, n), a: [], n });
    const dm = T({ id: 5 }),
      bm = T({ id: 6, rim: 0.6 });
    this.kinds = {
      chunk: mk(box, dm, 150),
      shard: mk(mono(P.cone(3), M(0, 0, 0, 0, 0, 0, 1, 1, 0.15), 0xffffff, { g: 0.8 }), dm, 110),
      blobs: mk(mono(P.ico(1), M(), 0xffffff, { g: 0.7 }), bm, 170),
      casing: mk(mono(P.cyl(7), M(), 0xffffff, { g: 0.95 }), dm, 60),
      puff: mk(mono(P.ico(1), M(), 0xffffff), T({ id: 7, rim: 0 }), 70),
    };
    this.parts = [];
    this.beams = [];
    this.limbs = [];
    this.shakeA = 0;
    this.hitstop = 0;
    this.flashT = 0;
    this.flashK = 0;
    this.flashLog = [];
    this.kickRoll = 0;
    this.lightT = 0;
    this.muzzle = { x: 0, y: 0, z: 0, r: 0, t: 0, life: 1 };
  }
  clear() {
    this.parts.length = 0;
    this.beams.length = 0;
    for (const k in this.kinds) this.kinds[k].a.length = 0;
    for (const l of this.limbs) l.o.parent?.remove(l.o);
    this.limbs.length = 0;
    this.decC = this.decN = 0;
    this.dec.count = 0;
    this.hitstop = 0;
    this.shakeA = 0;
  }
  // ---- emitters ----
  sprite(o) {
    if (this.parts.length < 170)
      this.parts.push({
        t: 0,
        life: 0.4,
        vx: 0,
        vy: 0,
        vz: 0,
        g: 0,
        size: 1,
        rot: 0,
        spin: 0,
        a: 1,
        r: 1,
        gg: 1,
        b: 1,
        pool: 'spr',
        grow: 1,
        min: 0,
        ...o,
      });
  }
  word(s, x, y, z, size = 1) {
    if (G.opt.reduced && R() < 0.5) return;
    this.sprite({
      tex: 'w_' + s,
      x,
      y,
      z,
      size,
      life: 0.42,
      vy: 1.1,
      rot: rr(-0.2, 0.2),
      ease: 'pop',
      pool: 'top',
      min: 0.05,
    });
  }
  time(k, x, y, z) {
    const up = k[0] === '+';
    this.sprite({
      tex: 't' + k,
      x,
      y,
      z,
      size: up ? 1.05 : 0.85,
      life: up ? 0.95 : 0.8,
      vy: up ? 1.25 : 0.9,
      ease: 'pop',
      pool: 'top',
      min: up ? 0.085 : 0.07,
      hold: true,
    });
  }
  glow(x, y, z, size, hex, life = 0.12, a = 1) {
    _c.setHex(hex);
    this.sprite({ tex: 'glow', x, y, z, size, life, r: _c.r, gg: _c.g, b: _c.b, pool: 'add', a, fade: true });
  }
  bit(kind, x, y, z, vx, vy, vz, size, hex, o = {}) {
    const k = this.kinds[kind];
    if (k.a.length >= k.n) k.a.shift();
    _c.setHex(hex);
    k.a.push({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      sx: size,
      sy: o.sy || size,
      sz: o.sz || size,
      r: _c.r,
      g: _c.g,
      b: _c.b,
      rx: rr(0, 6),
      ry: rr(0, 6),
      wx: rr(-14, 14),
      wy: rr(-14, 14),
      t: 0,
      life: o.life || rr(1.6, 2.6),
      gr: o.gr ?? 18,
      b0: o.bounce ?? 0.35,
      e: o.e || 0,
      splat: o.splat,
      rest: false,
      tick: o.tick,
      drag: o.drag || 0,
      grow: o.grow,
    });
  }
  sparks(x, y, z, n = 8, hex = 0xffd9a0, sp = 7) {
    _c.setHex(hex);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU,
        u = rr(-0.4, 1),
        k = rr(0.4, 1) * sp;
      this.beams.push({
        s: 1,
        x,
        y,
        z,
        vx: Math.cos(a) * k,
        vy: u * k + 1,
        vz: Math.sin(a) * k,
        t: 0,
        life: rr(0.14, 0.34),
        w: 0.022,
        r: _c.r,
        g: _c.g,
        b: _c.b,
      });
    }
    this.glow(x, y, z, 0.7, hex, 0.09, 0.8);
  }
  coolant(x, y, z, dx, dy, dz, n = 12, sp = 5) {
    for (let i = 0; i < n; i++)
      this.bit(
        'blobs',
        x,
        y,
        z,
        dx * sp * rr(0.3, 1.2) + rr(-2.4, 2.4),
        dy * sp + rr(0.5, 4.2),
        dz * sp * rr(0.3, 1.2) + rr(-2.4, 2.4),
        rr(0.05, 0.17),
        R() < 0.8 ? PAL.mag : 0xff8cc0,
        { life: rr(0.7, 1.3), gr: 15, splat: R() < 0.3, e: 0.8 },
      );
  }
  smoke(x, y, z, n = 5, hex = 0xb7a9d8, sz = 0.4) {
    for (let i = 0; i < n; i++)
      this.bit(
        'puff',
        x + rr(-0.2, 0.2),
        y + rr(-0.1, 0.2),
        z + rr(-0.2, 0.2),
        rr(-1, 1),
        rr(0.4, 1.9),
        rr(-1, 1),
        sz * rr(0.6, 1.2),
        hex,
        { life: rr(0.4, 0.8), gr: -1.2, drag: 3, grow: 1 },
      );
  }
  casing(x, y, z, vx, vy, vz, big) {
    this.bit('casing', x, y, z, vx, vy, vz, big ? 0.055 : 0.026, big ? 0xc9484e : 0xd9a45c, {
      sy: big ? 0.13 : 0.07,
      life: 3,
      bounce: 0.45,
      tick: true,
    });
  }
  tracer(a, b, w, hex, life = 0.07) {
    _c.setHex(hex);
    this.beams.push({ p0: a.clone(), p1: b.clone(), t: 0, life, w, r: _c.r, g: _c.g, b: _c.b, tr: 1 });
  }
  bolt(a, b, hex, life = 0.16, w = 0.035, jag = 0.35) {
    _c.setHex(hex);
    const n = Math.max(3, Math.ceil(a.distanceTo(b) / 0.9));
    let p = a.clone();
    for (let i = 1; i <= n; i++) {
      const q = a.clone().lerp(b, i / n);
      if (i < n) q.add(_a.set(rr(-jag, jag), rr(-jag, jag), rr(-jag, jag)));
      this.beams.push({ p0: p, p1: q, t: 0, life: life * rr(0.6, 1.1), w, r: _c.r, g: _c.g, b: _c.b, tr: 1 });
      p = q.clone();
    }
  }
  beam(ax, ay, az, bx, by, bz, w, r, g, b, a = 1) {
    // immediate
    _a.set(ax, ay, az);
    _b.set(bx, by, bz);
    this._beam(_a, _b, w, r * a, g * a, b * a);
  }
  // opaque, saturated line for warnings: stays signal red over bright floors, where additive beams wash out to white
  line(ax, ay, az, bx, by, bz, w, r, g, b, a = 1) {
    _a.set(ax, ay, az);
    _b.set(bx, by, bz);
    _s.subVectors(_b, _a);
    const l = _s.length();
    if (l < 0.001) return;
    _s.divideScalar(l);
    _q.setFromUnitVectors(FW, _s);
    _p.addVectors(_a, _b).multiplyScalar(0.5);
    _m.compose(_p, _q, _s.set(w, w, l));
    this.lineP.put(_m, r, g, b, Math.min(1, a));
  }
  _beam(a, b, w, r, g, bl) {
    _s.subVectors(b, a);
    const l = _s.length();
    if (l < 0.001) return;
    _s.divideScalar(l);
    _q.setFromUnitVectors(FW, _s);
    _p.addVectors(a, b).multiplyScalar(0.5);
    _m.compose(_p, _q, _s.set(w, w, l));
    this.beamP.put(_m, r, g, bl, 1);
  }
  decal(tex, x, y, z, nx, ny, nz, size) {
    const i = this.decN;
    this.decN = (this.decN + 1) % 150;
    this.decC = Math.max(this.decC, i + 1);
    _q.setFromUnitVectors(FW, _a.set(nx, ny, nz));
    _q2.setFromAxisAngle(FW, R() * TAU);
    _q.multiply(_q2);
    _m.compose(_p.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012), _q, _s.set(size, size, size));
    this.dec.setMatrixAt(i, _m);
    this.dec.instanceMatrix.needsUpdate = true;
    const u = A[tex];
    const a = this.dec.geometry.attributes;
    a.iUV.setXYZW(i, ...u);
    a.iUV.needsUpdate = true;
    a.iCol.setXYZW(i, 1, 1, 1, tex === 'scorch' ? 0.8 : 1);
    a.iCol.needsUpdate = true;
    this.dec.count = this.decC;
  }
  shadow(x, y, z, r, a = 0.55) {
    _m.compose(_p.set(x, y + 0.02, z), _q.identity(), _s.set(r * 2, 1, r * 2));
    this.blob.put(_m, 0.4, 0.3, 0.6, a, A.disc);
  }
  quad(tex, x, y, z, size, r = 1, g = 1, b = 1, a = 1, pool = 'spr', rot = 0) {
    const cam = G.gfx.cam;
    const as = ASPECT[tex] || 1;
    _q.copy(cam.quaternion);
    if (rot) {
      _q2.setFromAxisAngle(FW, rot);
      _q.multiply(_q2);
    }
    _m.compose(_p.set(x, y, z), _q, _s.set(size * (as > 1 ? 1 : as), size / (as > 1 ? as : 1), 1));
    this[pool].put(_m, r, g, b, a, A[tex]);
  }
  // ---- composites ----
  boom(x, y, z, r = 2.5) {
    const c = G.gfx.cam.position,
      near = clamp(Math.hypot(x - c.x, y - c.y, z - c.z) / 9, 0.3, 1);
    this.glow(x, y, z, r * 1.5 * near, 0xff8a48, 0.12, 0.5);
    this.sprite({ tex: 'mz2', x, y, z, size: r * 1.05 * near, life: 0.12, ease: 'pop' });
    this.smoke(x, y, z, 9, 0xd8b7c8, 0.9);
    this.sparks(x, y, z, 14, 0xffc080, 11);
    for (let i = 0; i < 10; i++) this.bit('chunk', x, y, z, rr(-7, 7), rr(2, 8), rr(-7, 7), rr(0.05, 0.18), 0x4b4670);
    this.light(x, y, z, 6.5, 0xb05028, 0.2);
    this.shake(0.55);
    if (this.floorOk(x, z)) this.decal('scorch', x, Math.max(0, G.world.floorY(x, z, y)), z, 0, 1, 0, r);
    this.word('BOOM!', x, y + 1, z, 1.8);
  }
  floorOk(x, z) {
    const y = G.world.floorY(x, z);
    return y > -1;
  }
  hitProp(it, x, y, z, dir) {
    const c = it.d.cols;
    for (let i = 0; i < 4; i++)
      this.bit(
        it.d.surf === 'glass' ? 'shard' : 'chunk',
        x,
        y,
        z,
        -(dir?.x || 0) * 3 + rr(-2, 2),
        rr(1, 4),
        -(dir?.z || 0) * 3 + rr(-2, 2),
        rr(0.04, 0.1),
        c[i % c.length],
      );
  }
  breakProp(it, dir, kick) {
    const c = it.d.cols,
      d = dir || { x: 0, z: 0 },
      k = kick ? 7 : 3;
    const n = it.d.surf === 'plant' ? 18 : 24;
    const cy = it.y + it.sy * 0.5;
    for (let i = 0; i < n; i++) {
      const kind = it.d.surf === 'glass' && i % 2 ? 'shard' : it.d.surf === 'metal' && i % 3 === 0 ? 'shard' : 'chunk';
      this.bit(
        kind,
        it.x + rr(-0.5, 0.5) * it.sx,
        it.y + rr(0.1, 1) * it.sy,
        it.z + rr(-0.5, 0.5) * it.sz,
        d.x * k * rr(0.3, 1.2) + rr(-3, 3),
        rr(1, 6),
        d.z * k * rr(0.3, 1.2) + rr(-3, 3),
        rr(0.07, 0.28),
        c[i % c.length],
        { sy: rr(0.05, 0.3), sz: rr(0.04, 0.2) },
      );
    }
    this.smoke(it.x, cy, it.z, 4);
    if (it.d.word) this.word(it.d.word, it.x, cy + 0.5, it.z, 1.3);
    G.audio.at(
      it.d.surf === 'glass' ? 'glass' : it.d.surf === 'plant' ? 'plant' : it.d.surf === 'metal' ? 'crash' : 'crate',
      it.x,
      cy,
      it.z,
    );
    this.shake(kick ? 0.3 : 0.12);
    if (it.d.boom) {
      setTimeout0(() => {
        this.boom(it.x, cy, it.z, 2.8);
        G.ep?.blast?.(it.x, cy, it.z, 3.4, 90, 'hazard');
        G.audio.at('boom', it.x, cy, it.z);
      });
    }
    if (it.soda) this.sparks(it.x, cy, it.z, 10, 0x9ff5ff, 6);
  }
  glassBreak(c, dir) {
    const lx = c.x1 - c.x0,
      ly = c.y1 - c.y0,
      lz = c.z1 - c.z0;
    for (let i = 0; i < 40; i++)
      this.bit(
        'shard',
        lerp(c.x0, c.x1, R()),
        lerp(c.y0, c.y1, R()),
        lerp(c.z0, c.z1, R()),
        dir.x * rr(2, 8) + rr(-1.5, 1.5),
        rr(-1, 3),
        dir.z * rr(2, 8) + rr(-1.5, 1.5),
        rr(0.08, 0.3),
        i % 3 ? 0xa9e8ec : PAL.white,
        { sy: rr(0.12, 0.42) },
      );
    G.audio.at('glass', (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2);
    this.word('CRASH!', (c.x0 + c.x1) / 2, c.y0 + ly * 0.6, (c.z0 + c.z1) / 2, 1.4);
  }
  light(x, y, z, r, hex, life) {
    const m = this.muzzle;
    m.x = x;
    m.y = y;
    m.z = z;
    m.r = r;
    m.t = life;
    m.life = life;
    _c.setHex(hex);
    m.cr = _c.r;
    m.cg = _c.g;
    m.cb = _c.b;
  }
  shake(a) {
    this.shakeA = Math.min(1, Math.max(this.shakeA, a * (G.opt.reduced ? 0.15 : 1)));
  }
  stop(t) {
    this.hitstop = Math.max(this.hitstop, G.opt.reduced ? t * 0.5 : t);
  }
  // full-screen flash limiter: never more than three per second
  flash(k) {
    const now = shared.uTime.value;
    this.flashLog = this.flashLog.filter((t) => now - t < 1);
    if (this.flashLog.length >= 2 || G.opt.reduced) return;
    this.flashLog.push(now);
    this.flashK = Math.max(this.flashK, k);
  }
  limb(o, vx, vy, vz, r = 0.12, life = 5, spin = 9) {
    // o already in scene space; keeps its world transform
    this.limbs.push({
      o,
      vx,
      vy,
      vz,
      w: V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(),
      ws: spin * rr(0.6, 1.3),
      r,
      t: 0,
      life,
      rest: false,
    });
    if (this.limbs.length > 46) {
      const l = this.limbs.shift();
      l.o.parent?.remove(l.o);
    }
  }
  // ---- update (called once per frame with world dt) ----
  update(dt) {
    const w = G.world,
      cam = G.gfx.cam;
    if (this.shakeA > 0) this.shakeA = Math.max(0, this.shakeA - dt * 2.6 * (0.5 + this.shakeA));
    this.flashK = Math.max(0, this.flashK - dt * 7);
    const mz = this.muzzle,
      L = shared.uLP.value[0],
      C = shared.uLC.value[0];
    if (mz.t > 0) {
      mz.t -= dt;
      const k = clamp(mz.t / mz.life);
      L.set(mz.x, mz.y, mz.z, mz.r);
      C.set(mz.cr * k * 1.3, mz.cg * k * 1.3, mz.cb * k * 1.3);
    } else {
      L.w = 0.1;
      C.set(0, 0, 0);
    }
    for (const kn in this.kinds) {
      const K = this.kinds[kn],
        a = K.a,
        id = kn === 'blobs' ? 6 : kn === 'puff' ? 7 : 5;
      let n = 0;
      for (let i = 0; i < a.length; i++) {
        const p = a[i];
        p.t += dt;
        if (p.t > p.life) continue;
        a[n++] = p;
        if (!p.rest) {
          p.vy -= p.gr * dt;
          if (p.drag) {
            const d = Math.exp(-p.drag * dt);
            p.vx *= d;
            p.vz *= d;
          }
          let nx = p.x + p.vx * dt,
            ny = p.y + p.vy * dt,
            nz = p.z + p.vz * dt;
          if (kn !== 'puff' && w) {
            const fy = w.floorY(nx, nz, p.y + 0.1);
            const rad = Math.min(p.sy, 0.12) * 0.5;
            if (ny < fy + rad) {
              if (p.splat && fy > -1) {
                this.decal('splat' + ((R() * 4) | 0), nx, fy, nz, 0, 1, 0, rr(0.3, 0.75));
                p.life = 0;
              }
              ny = fy + rad;
              if (p.tick && p.vy < -1.5) {
                G.audio.at('tick', nx, ny, nz);
              }
              p.vy *= -p.b0;
              p.vx *= 0.6;
              p.vz *= 0.6;
              p.wx *= 0.5;
              p.wy *= 0.5;
              if (Math.abs(p.vy) < 0.6 && fy > -9) {
                p.rest = true;
              }
            } else if ((p.wall = ((p.wall || 0) + 1) % 3) === 0 && w.overlaps(nx, ny, nz, 0.02, 0.02)) {
              if (p.splat) {
                const h = w.ray(p.x, p.y, p.z, ...norm(p.vx, p.vy, p.vz), 1);
                if (h)
                  this.decal(
                    'splat' + ((R() * 4) | 0),
                    p.x + (p.vx * h.t) / len(p.vx, p.vy, p.vz),
                    p.y + (p.vy * h.t) / len(p.vx, p.vy, p.vz),
                    p.z + (p.vz * h.t) / len(p.vx, p.vy, p.vz),
                    h.nx,
                    h.ny,
                    h.nz,
                    rr(0.3, 0.7),
                  );
                p.life = 0;
              }
              nx = p.x;
              nz = p.z;
              p.vx *= -0.3;
              p.vz *= -0.3;
            }
          }
          p.x = nx;
          p.y = ny;
          p.z = nz;
          p.rx += p.wx * dt;
          p.ry += p.wy * dt;
        }
        if (w.scroll && p.rest) p.y -= 0;
        const u = p.t / p.life;
        const k = p.grow ? Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12)) : u > 0.75 ? (1 - u) * 4 : 1;
        _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.rx, p.ry, 0)), _s.set(p.sx * k, p.sy * k, p.sz * k));
        K.pool.put(_m, p.r, p.g, p.b, 1, null, p.e, id);
      }
      a.length = n;
      K.pool.flush();
    }
    let n = 0;
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.life) continue;
      this.parts[n++] = p;
      p.vy -= p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt * (p.hold ? clamp(1.4 - p.t / p.life) : 1);
      p.z += p.vz * dt;
      p.rot += p.spin * dt;
      const u = p.t / p.life;
      let s = p.size * lerp(1, p.grow, u),
        al = p.a;
      if (p.ease === 'pop') {
        s *= easeBack(Math.min(1, u * 5));
        al *= clamp((1 - u) * 5);
      }
      if (p.fade) al *= 1 - u;
      if (p.min) {
        const d = Math.max(0.3, Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z));
        s = Math.min(
          Math.max(
            s,
            d * p.min * 2.1 * clamp(1.6 / G.gfx.aspect, 1, 1.6) * (p.ease === 'pop' ? easeBack(Math.min(1, u * 5)) : 1),
          ),
          d * 0.34 * clamp(G.gfx.aspect, 0.5, 1.2),
        );
      }
      this.quad(p.tex, p.x, p.y, p.z, s, p.r, p.gg, p.b, al, p.pool, p.rot);
    }
    this.parts.length = n;
    n = 0;
    for (const b of this.beams) {
      b.t += dt;
      if (b.t >= b.life) continue;
      this.beams[n++] = b;
      const k = 1 - b.t / b.life;
      if (b.s) {
        b.vy -= 13 * dt;
        const x = b.x,
          y = b.y,
          z = b.z;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.y < 0.02 && b.vy < 0 && w.floorY(b.x, b.z, 0.3) > -1) {
          b.y = 0.02;
          b.vy *= -0.5;
        }
        _a.set(b.x, b.y, b.z);
        _b.set(b.x - b.vx * 0.028, b.y - b.vy * 0.028, b.z - b.vz * 0.028);
        this._beam(_a, _b, b.w * (0.4 + k), b.r, b.g, b.b);
      } else this._beam(b.p0, b.p1, b.w * (0.3 + 0.7 * k), b.r * k, b.g * k, b.b * k);
    }
    this.beams.length = n;
    for (let i = this.limbs.length - 1; i >= 0; i--) {
      const l = this.limbs[i],
        o = l.o;
      l.t += dt;
      if (l.t > l.life || o.position.y < -30) {
        o.parent?.remove(o);
        this.limbs.splice(i, 1);
        continue;
      }
      if (!l.rest) {
        l.vy -= 17 * dt;
        let x = o.position.x + l.vx * dt,
          y = o.position.y + l.vy * dt,
          z = o.position.z + l.vz * dt;
        const fy = w.floorY(x, z, o.position.y + 0.3);
        if (y < fy + l.r) {
          y = fy + l.r;
          if (l.vy < -3) G.audio.at('thud', x, y, z, 0.5);
          l.vy *= -0.32;
          l.vx *= 0.55;
          l.vz *= 0.55;
          l.ws *= 0.5;
          if (Math.abs(l.vy) < 0.7) {
            l.vy = 0;
            if (Math.hypot(l.vx, l.vz) < 0.3) l.rest = true;
          }
        }
        if (w.overlaps(x, y, z, l.r * 0.6, 0.05)) {
          x = o.position.x;
          z = o.position.z;
          l.vx *= -0.4;
          l.vz *= -0.4;
        }
        o.position.set(x, y, z);
        _q.setFromAxisAngle(l.w, l.ws * dt);
        o.quaternion.premultiply(_q);
        if (l.drip && R() < 0.35)
          this.bit('blobs', x, y, z, l.vx * 0.3, 0, l.vz * 0.3, rr(0.04, 0.1), PAL.mag, {
            life: 0.6,
            e: 0.8,
            splat: R() < 0.15,
          });
      }
      const rem = l.life - l.t;
      if (rem < 0.4) o.scale.multiplyScalar(Math.max(0.001, 1 - dt * 6));
    }
  }
  flushImmediate() {
    this.spr.flush();
    this.top.flush();
    this.add.flush();
    this.beamP.flush();
    this.lineP.flush();
    this.blob.flush();
  }
}
const len = (x, y, z) => Math.hypot(x, y, z) || 1;
const norm = (x, y, z) => {
  const l = len(x, y, z);
  return [x / l, y / l, z / l];
};
// delayed in simulation time so pauses never leak effects
export const timers = [];
export function setTimeout0(f, t = 0.06) {
  timers.push({ t, f });
}
export function runTimers(dt) {
  for (let i = timers.length - 1; i >= 0; i--) {
    timers[i].t -= dt;
    if (timers[i].t <= 0) {
      const f = timers[i].f;
      timers.splice(i, 1);
      f();
    }
  }
}
