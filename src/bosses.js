// The Producer, the three Sweeps Week stars, shield drones and the shared attack primitives.
import * as THREE from 'three';
import { G, PAL, clamp, lerp, damp, rr, R, V3, TAU, wrapPi, easeOut, easeBack, smooth } from './core.js';
import { toonMat, shared, mkLight } from './gfx.js';
import { GB, M, P, loft } from './geom.js';
import { A } from './atlas.js';
import { detach } from './enemies.js';
import { setTimeout0 } from './fx.js';
const INK = 0x1c1630,
  CHROME = 0xd9d6ee,
  PORC = 0xf2dccb,
  BRASS = 0xd9a45c,
  HP = Math.PI / 2;
const _v = V3(),
  _w = V3(),
  _m = new THREE.Matrix4(),
  _o = V3(),
  _d = V3();
const mk = (mat, f, x = 0, y = 0, z = 0, p) => {
  const g = new GB();
  f(g);
  const m = new THREE.Mesh(g.build(), mat);
  m.position.set(x, y, z);
  p?.add(m);
  return m;
};
const grp = (p, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
};
const sphereHit = (ox, oy, oz, dx, dy, dz, x, y, z, r, max) => {
  const px = x - ox,
    py = y - oy,
    pz = z - oz;
  const t = px * dx + py * dy + pz * dz;
  if (t < 0) return null;
  const q = px * px + py * py + pz * pz - t * t;
  if (q > r * r) return null;
  const h = t - Math.sqrt(r * r - q);
  return h < max ? Math.max(0, h) : null;
};
const mats = (o) => toonMat({ rim: 0.95, ...o });
// ---- telegraphed attacks: every one is visible and audible for at least 0.42 s before it can hurt ----
export class Attacks {
  constructor(ep) {
    this.ep = ep;
    this.a = [];
  }
  clear() {
    this.a.length = 0;
  }
  get T() {
    return G.diff.tele;
  }
  tell(d) {
    return Math.max(0.42, d * G.diff.tele);
  }
  ring(x, z, o = {}) {
    const t = this.tell(o.tele ?? 0.7);
    this.a.push({
      k: 'ring',
      x,
      z,
      t: -t,
      tele: t,
      r: 0.6,
      v: o.v ?? 8.5,
      max: o.max ?? 17,
      dmg: o.dmg ?? 1,
      src: o.src,
      col: o.col ?? PAL.red,
    });
    G.audio.at('grunt', x, 1, z);
  }
  bomb(x, z, o = {}) {
    const t = this.tell(o.tele ?? 0.95);
    this.a.push({
      k: 'bomb',
      x,
      z,
      t: -t,
      tele: t,
      r: o.r ?? 2.1,
      dmg: o.dmg ?? 2,
      src: o.src,
      from: o.from,
      tex: o.tex || 'tape',
    });
    G.audio.at('charge', x, 1, z);
  }
  line(x0, z0, x1, z1, o = {}) {
    const t = this.tell(o.tele ?? 0.7);
    this.a.push({
      k: 'line',
      x0,
      z0,
      x1,
      z1,
      t: -t,
      tele: t,
      w: o.w ?? 0.7,
      hold: o.hold ?? 0.22,
      dmg: o.dmg ?? 2,
      src: o.src,
      y: o.y ?? 0.1,
    });
    G.audio.at('laser', (x0 + x1) / 2, 1, (z0 + z1) / 2);
  }
  sweep(x, y, z, a0, a1, o = {}) {
    const t = this.tell(o.tele ?? 0.75);
    this.a.push({
      k: 'sweep',
      x,
      y,
      z,
      a0,
      a1,
      t: -t,
      tele: t,
      dur: o.dur ?? 1.5,
      len: o.len ?? 24,
      h: o.h ?? 0.55,
      dmg: o.dmg ?? 1,
      src: o.src,
    });
    G.audio.at('laser', x, y, z);
  }
  fan(b, x, y, z, n, spread, o = {}) {
    const t = this.tell(o.tele ?? 0.6);
    this.a.push({ k: 'fan', b, x, y, z, n, spread, t: -t, tele: t, sp: o.sp ?? 11, o });
    G.audio.at('charge', x, y, z);
  }
  jumpNow() {
    const p = G.player;
    for (const a of this.a)
      if (a.t > 0) {
        if (a.k === 'ring') {
          const d = Math.hypot(p.x - a.x, p.z - a.z);
          if (d > a.r && d - a.r < a.v * 0.2 + 0.3) return true;
        }
        if (a.k === 'sweep') {
          const dx = p.x - a.x,
            dz = p.z - a.z,
            d = Math.hypot(dx, dz);
          const w = (a.a1 - a.a0) / a.dur,
            q = lerp(a.a0, a.a1, a.t / a.dur);
          const df = wrapPi(Math.atan2(dx, dz) - q) * Math.sign(w);
          if (df > 0 && df / Math.abs(w) < 0.2) return true;
        }
      }
    return false;
  }
  safe(x, z) {
    for (const a of this.a) {
      if (a.k === 'bomb' && Math.hypot(x - a.x, z - a.z) < a.r + 0.4) return a;
      if (a.k === 'line') {
        const d = lineD(x, z, a);
        if (d < a.w + 0.5) return a;
      }
    }
    return null;
  }
  update(dt) {
    const p = G.player;
    for (let i = this.a.length - 1; i >= 0; i--) {
      const a = this.a[i];
      a.t += dt;
      if (a.src && a.src.dead) {
        this.a.splice(i, 1);
        continue;
      }
      if (a.t < 0) continue;
      let done = false;
      if (a.k === 'ring') {
        if (!a.on) {
          a.on = 1;
          G.audio.at('slam', a.x, 0.5, a.z);
          G.fx.shake(0.3);
          G.fx.smoke(a.x, 0.2, a.z, 6, 0xffb0c8, 0.5);
        }
        const r0 = a.r;
        a.r += a.v * dt;
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        if (!a.hit && d > r0 - 0.25 && d < a.r + 0.2 && p.y < 0.55 && !p.hook?.zip) {
          a.hit = true;
          p.hurt(a.dmg, a.x, 0.3, a.z, a.src);
        }
        done = a.r > a.max;
      } else if (a.k === 'bomb') {
        G.fx.boom(a.x, 0.4, a.z, a.r);
        G.audio.at('boom', a.x, 0.5, a.z);
        if (Math.hypot(p.x - a.x, p.z - a.z) < a.r && p.y < 2) p.hurt(a.dmg, a.x, 0.5, a.z, a.src);
        for (const e of [...G.enemies])
          if (!e.boss && e.alive && Math.hypot(e.x - a.x, e.z - a.z) < a.r)
            e.hurt(80, 'torso', { x: 0, y: 1, z: 0 }, 'hazard', { force: 8 });
        done = true;
      } else if (a.k === 'line') {
        if (!a.on) {
          a.on = 1;
          G.audio.at('foeBeam', (a.x0 + a.x1) / 2, 1, (a.z0 + a.z1) / 2);
          G.fx.shake(0.25);
        }
        if (!a.hit && lineD(p.x, p.z, a) < a.w + 0.22 && p.y < 2) {
          a.hit = true;
          p.hurt(a.dmg, a.x0, 1, a.z0, a.src);
        }
        done = a.t > a.hold;
      } else if (a.k === 'sweep') {
        const q = lerp(a.a0, a.a1, a.t / a.dur);
        a.q = q;
        const L = { x: a.x + Math.sin(q) * a.len, z: a.z + Math.cos(q) * a.len };
        if (!a.snd || a.snd < a.t - 0.25) {
          a.snd = a.t;
          G.audio.at('foeBeam', p.x + (a.x - p.x) * 0.4, 1, p.z + (a.z - p.z) * 0.4, 0.5);
        }
        if (!a.hit && p.y < a.h + 0.1) {
          const d = Math.hypot(p.x - a.x, p.z - a.z);
          const along = Math.sin(q) * (p.x - a.x) + Math.cos(q) * (p.z - a.z);
          if (along > 0 && along < a.len && Math.abs(Math.cos(q) * (p.x - a.x) - Math.sin(q) * (p.z - a.z)) < 0.42) {
            a.hit = true;
            p.hurt(a.dmg, a.x, a.y, a.z, a.src);
          }
        }
        done = a.t > a.dur;
      } else if (a.k === 'fan') {
        const s = a.b.muz ? a.b.muz(_v, a.o) : _v.set(a.x, a.y, a.z);
        const dx = p.x - s.x,
          dz = p.z - s.z,
          l = Math.hypot(dx, dz) || 1,
          b = Math.atan2(dx, dz);
        for (let k = 0; k < a.n; k++) {
          const u = a.n > 1 ? k / (a.n - 1) - 0.5 : 0;
          const q = b + u * a.spread;
          const dy = (p.y + 1 - s.y) / l;
          G.shots.add(s.x, s.y, s.z, Math.sin(q), dy, Math.cos(q), a.sp, a.o.dmg ?? 1, a.b, {
            r: a.o.r ?? 0.13,
            kind: a.o.home ? 'orb' : 'bolt',
            home: a.o.home ?? 0,
            life: a.o.life ?? 3.2,
            tag: a.o.tag,
          });
        }
        G.audio.at('foeShot', s.x, s.y, s.z, 1.2);
        done = true;
      }
      if (done) this.a.splice(i, 1);
    }
  }
  frame() {
    for (const a of this.a) {
      const w = a.t < 0,
        u = w ? 1 + a.t / a.tele : 1;
      const pulse = 0.6 + 0.4 * Math.sin(G.time * (14 + u * 26));
      if (a.k === 'ring') {
        if (w) circle(a.x, 0.06, a.z, 1.1 + (1 - u) * 1.6, 0.05 + 0.08 * u, 1, 0.16, 0.2, pulse, 18);
        else {
          circle(a.x, 0.18, a.z, a.r, 0.16, 1, 0.2, 0.25, 1.3, 40);
          circle(a.x, 0.42, a.z, a.r - 0.06, 0.07, 1, 0.65, 0.7, 1, 40);
        }
      }
      if (a.k === 'bomb') {
        circle(a.x, 0.05, a.z, a.r, 0.07, 1, 0.16, 0.18, pulse, 24);
        circle(a.x, 0.05, a.z, a.r * (1 - u) + 0.06, 0.05, 1, 0.5, 0.5, 1, 20);
        if (a.from) {
          const q = u;
          const x = lerp(a.from.x, a.x, q),
            z = lerp(a.from.z, a.z, q),
            y = lerp(a.from.y, 0.3, q) + Math.sin(q * Math.PI) * 3.4;
          G.fx.quad('diamond', x, y, z, 0.55, 1, 1, 1, 1, 'spr', G.time * 9);
          G.fx.shadow(x, 0, z, 0.3, 0.4);
        } else G.fx.line(a.x, 0, a.z, a.x, 9 * u, a.z, 0.1, 1, 0.2, 0.2, pulse);
      }
      if (a.k === 'line') {
        const nx = -(a.z1 - a.z0),
          nz = a.x1 - a.x0,
          l = Math.hypot(nx, nz) || 1;
        if (w) {
          for (const s of [-1, 1])
            G.fx.line(
              a.x0 + (nx / l) * a.w * s,
              0.06,
              a.z0 + (nz / l) * a.w * s,
              a.x1 + (nx / l) * a.w * s,
              0.06,
              a.z1 + (nz / l) * a.w * s,
              0.06,
              1,
              0.16,
              0.18,
              pulse,
            );
          G.fx.line(a.x0, 0.06, a.z0, a.x0 + (a.x1 - a.x0) * u, 0.06, a.z0 + (a.z1 - a.z0) * u, 0.1, 1, 0.3, 0.3, 0.8);
        } else
          for (let k = 0; k < 4; k++)
            G.fx.line(
              a.x0,
              0.3 + k * 0.45,
              a.z0,
              a.x1,
              0.3 + k * 0.45,
              a.z1,
              a.w * (0.9 - (a.t / a.hold) * 0.6),
              1,
              0.25 + k * 0.1,
              0.3,
              0.55,
            );
      }
      if (a.k === 'sweep') {
        const q = w ? a.a0 : (a.q ?? a.a0);
        const x1 = a.x + Math.sin(q) * a.len,
          z1 = a.z + Math.cos(q) * a.len;
        if (w) {
          G.fx.line(a.x, a.h, a.z, x1, a.h, z1, 0.04, 1, 0.2, 0.2, pulse);
          const e = a.a1;
          G.fx.line(
            a.x,
            0.06,
            a.z,
            a.x + Math.sin(e) * a.len,
            0.06,
            a.z + Math.cos(e) * a.len,
            0.04,
            1,
            0.2,
            0.2,
            0.35,
          );
        } else {
          G.fx.line(a.x, a.h, a.z, x1, a.h, z1, 0.17, 1, 0.16, 0.2, 1.3);
          G.fx.line(a.x, a.h, a.z, x1, a.h, z1, 0.06, 1, 0.9, 0.9, 1);
          G.fx.line(a.x, 0.05, a.z, x1, 0.05, z1, 0.3, 1, 0.1, 0.15, 0.5);
        }
      }
      if (a.k === 'fan' && w && a.b.muz) {
        const s = a.b.muz(_v, a.o);
        G.fx.quad('star', s.x, s.y, s.z, 0.4 + u * 1.1, 1, 0.3, 0.35, 1, 'add', G.time * 6);
      }
    }
  }
}
const lineD = (x, z, a) => {
  const dx = a.x1 - a.x0,
    dz = a.z1 - a.z0,
    l = dx * dx + dz * dz || 1;
  const t = clamp(((x - a.x0) * dx + (z - a.z0) * dz) / l);
  return Math.hypot(x - a.x0 - dx * t, z - a.z0 - dz * t);
};
const circle = (x, y, z, r, w, cr, g, b, a, n) => {
  let px = x + r,
    pz = z;
  for (let i = 1; i <= n; i++) {
    const q = (i / n) * TAU,
      nx = x + Math.cos(q) * r,
      nz = z + Math.sin(q) * r;
    G.fx.line(px, y, pz, nx, y, nz, w, cr, g, b, a);
    px = nx;
    pz = nz;
  }
};
// ---- a destructible thing attached to a boss: camera arm, reactor, drone ----
class Part {
  constructor(boss, node, r, hp, o = {}) {
    Object.assign(this, {
      boss,
      node,
      r,
      hp,
      max: hp,
      alive: true,
      part: true,
      x: 0,
      y: 0,
      z: 0,
      flash: 0,
      charge: 0,
      mat: o.mat,
      armor: 0,
      ...o,
    });
    this.name = o.name;
    this.sync();
  }
  sync() {
    this.node.getWorldPosition(_v);
    this.x = _v.x;
    this.y = _v.y + (this.oy || 0);
    this.z = _v.z;
  }
  aimPos(v) {
    return v.set(this.x, this.y, this.z);
  }
  rayTest(ox, oy, oz, dx, dy, dz, max) {
    if (!this.alive || this.hidden) return null;
    const t = sphereHit(ox, oy, oz, dx, dy, dz, this.x, this.y, this.z, this.r, max);
    return t == null ? null : { t, part: 'part', e: this };
  }
  takeHit(d, part, dir, h) {
    if (!this.alive || this.hidden || G.ep.phase !== 'live') return false;
    if (this.shielded?.()) {
      this.boss.block(h);
      return false;
    }
    this.hp -= d;
    this.flash = 1;
    G.fx.sparks(h.x, h.y, h.z, 7, 0xffd0e0, 7);
    G.fx.coolant(h.x, h.y, h.z, -dir.x * 0.4, 0.2, -dir.z * 0.4, 5, 4);
    G.audio.at('ping', h.x, h.y, h.z, 0.7);
    if (this.hp <= 0) {
      this.alive = false;
      this.onBreak(dir, h);
      return true;
    }
    return false;
  }
  zap(dur, d) {
    this.takeHit(d * 2.4, 'part', { x: 0, y: 0, z: 0 }, { x: this.x, y: this.y, z: this.z });
    this.stun = 1.2;
  }
}
// ============ THE PRODUCER ============
export class Producer {
  constructor(ep, x, z) {
    this.ep = ep;
    this.x = x;
    this.z = z;
    this.y = 0;
    this.r = 1.6;
    this.phase = 0;
    this.dead = false;
    this.t = 0;
    this.cd = 2.2;
    this.kick_ = 0;
    this.look = 0;
    this.mat = mats({ id: 8 });
    this.eyeM = toonMat({ id: 8, rim: 0, nopat: true, glow: 1 });
    const root = (this.root = new THREE.Group());
    root.position.set(x, 0, z);
    G.world.root.add(root);
    const S = 0x4b2f86,
      S2 = 0x2f1d5c;
    // desk of monitors
    const desk = (this.desk = grp(root, 0, 0, 2.5));
    mk(
      this.mat,
      (g) => {
        g.cbox(0, 0.75, 0, 8.4, 1.5, 1.5, 0.12, 0x2b1a55, { g: 0.6 });
        g.cbox(0, 1.55, 0, 8.8, 0.16, 1.9, 0.05, 0x6a4bb0, { g: 0.8 });
        for (let i = 0; i < 6; i++) {
          g.cbox(-3.45 + i * 1.38, 0.78, 0.82, 1.2, 1, 0.2, 0.06, INK, { g: 0.4 });
        }
        g.box(0, 0.1, 0.8, 8.2, 0.06, 0.06, PAL.mag, { e: 1 });
        g.box(0, 1.46, 0.96, 8.6, 0.05, 0.05, PAL.teal, { e: 1 });
        for (const s of [-1, 1]) {
          g.cbox(s * 3.4, 1.95, 0.1, 1, 0.7, 0.6, 0.06, 0xcfc7e6, { g: 0.3, ry: -s * 0.35 });
          g.cyl(s * 2.3, 1.72, 0.3, 0.2, 0.2, PAL.white, { seg: 10 });
        }
        g.cbox(0, 1.72, 0.5, 1.6, 0.2, 0.16, 0.03, BRASS, { g: 0.85 });
      },
      0,
      0,
      0,
      desk,
    );
    const sg = new GB();
    for (let i = 0; i < 6; i++)
      sg.add(P.plane(), M(-3.45 + i * 1.38, 0.78, 0.93, 0, 0, 0, 1.04, 0.82, 1), 0xffffff, {
        e: 0.9,
        p: 2,
        a: i * 0.17,
        uv: A['scr' + i],
      });
    for (const s of [-1, 1])
      sg.add(P.plane(), M(s * 3.4 - s * 0.105, 1.95, 0.405, 0, -s * 0.35, 0, 0.84, 0.54, 1), 0xffffff, {
        e: 0.9,
        p: 2,
        a: 0.4,
        uv: A.scr6,
      });
    desk.add(new THREE.Mesh(sg.build(), G.world.mSign));
    const c = G.world.addBox(x - 4.3, 0, z + 1.6, x + 4.3, 1.62, z + 3.4, { kind: 'wall', surf: 'metal' });
    this.body = G.world.addBox(x - 1.7, 0, z - 1.2, x + 1.7, 6, z + 1.1, {
      kind: 'boss',
      see: false,
      shot: false,
      player: true,
    });
    // towering torso
    const b = (this.b = grp(root, 0, 0, 0));
    mk(
      this.mat,
      (g) => {
        g.add(
          loft(
            [
              { y: 0, rx: 1.05, rz: 0.75, sq: 3.4 },
              { y: 1.4, rx: 1.2, rz: 0.82, sq: 3.4 },
              { y: 2.9, rx: 1.85, rz: 1, sq: 3.8 },
              { y: 3.8, rx: 2.15, rz: 1, sq: 4.4 },
              { y: 4.35, rx: 1.95, rz: 0.8, sq: 4 },
              { y: 4.65, rx: 0.7, rz: 0.6, sq: 2.6 },
            ],
            20,
          ),
          M(),
          S,
          { g: 0.2 },
        );
        for (const s of [-1, 1]) {
          g.add(P.cone(3), M(s * 0.88, 3.3, 0.95, Math.PI, 0, s * 0.3, 1, 2.6, 0.2), S2);
          g.cbox(s * 1.85, 4.05, 0, 1.1, 0.7, 1.7, 0.22, S2, { g: 0.3 });
          g.box(s * 1.85, 4.42, 0, 1, 0.06, 1.5, PAL.mag, { e: 0.8 });
          for (let i = 0; i < 3; i++) g.sph(s * 0.32, 1 + i * 0.55, 0.92 + i * 0.04, 0.1, BRASS, { g: 0.9 });
        }
        g.add(P.cone(3), M(0, 3.75, 0.86, Math.PI, 0, 0, 1.1, 1.4, 0.3), PAL.white);
        g.cbox(0, 4.45, 0.55, 0.9, 0.3, 0.5, 0.08, PAL.white);
        g.cyl(0, 0.02, 0, 1.5, 0.1, INK, { seg: 20 });
      },
      0,
      0,
      0,
      b,
    );
    this.chestL = grp(b, -0.02, 3.05, 1.02);
    this.chestR = grp(b, 0.02, 3.05, 1.02);
    for (const [n, s] of [
      [this.chestL, -1],
      [this.chestR, 1],
    ])
      mk(
        this.mat,
        (g) => {
          g.cbox(s * 0.42, 0, 0.03, 0.82, 1.5, 0.14, 0.05, S2, { g: 0.5 });
          g.box(s * 0.1, 0, 0.12, 0.07, 1.3, 0.03, PAL.mag, { e: 0.8 });
          g.cbox(s * 0.55, 0.45, 0.12, 0.26, 0.14, 0.05, 0.02, PAL.white);
        },
        0,
        0,
        0,
        n,
      );
    this.core = grp(b, 0, 3.05, 0.9);
    mk(
      this.mat,
      (g) => {
        g.cyl(0, 0, 0, 0.8, 0.2, INK, { rx: HP, seg: 18 });
        g.add(P.torus(0.14, 8, 20), M(0, 0, 0.12, 0, 0, 0, 1.45), CHROME, { g: 0.95 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          g.cbox(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.16, 0.2, 0.12, 0.14, 0.03, BRASS, { g: 0.8, rz: a });
        }
      },
      0,
      0,
      0,
      this.core,
    );
    this.orb = mk(this.eyeM, (g) => g.sph(0, 0, 0.16, 0.44, 0xffffff, { e: 1, ico: 2 }), 0, 0, 0, this.core);
    const h = (this.head = grp(b, 0, 4.95, 0.1));
    mk(
      this.mat,
      (g) => {
        g.cyl(0, -0.3, 0, 0.32, 0.5, 0x5b5480, { seg: 12, p: 15 });
        g.cbox(0, 0.55, -0.06, 1.25, 1.25, 1.1, 0.22, CHROME, { g: 0.95 });
        g.cbox(0, 0.7, 0.4, 1.18, 0.82, 0.55, 0.15, PORC, { g: 0.45 });
        g.box(0, 0.14, 0.52, 0.9, 0.16, 0.4, INK);
        g.cbox(0, 1.2, -0.12, 1.32, 0.4, 1.2, 0.16, INK, { g: 0.6 });
        g.cbox(0, 1.36, 0.25, 1.1, 0.26, 0.6, 0.1, INK, { g: 0.6 });
        for (let i = 0; i < 6; i++) g.box(-0.45 + i * 0.18, 1.42, 0.1, 0.06, 0.1, 1, 0x3a3158);
        for (const s of [-1, 1]) {
          g.box(s * 0.3, 0.76, 0.69, 0.42, 0.28, 0.06, INK);
          g.cbox(s * 0.3, 0.97, 0.72, 0.46, 0.1, 0.1, 0.03, INK, { rz: -s * 0.3 });
          g.cyl(s * 0.66, 0.5, 0, 0.2, 0.14, CHROME, { rz: HP, seg: 12, g: 0.95 });
          g.cbox(s * 0.52, 0.42, 0.5, 0.16, 0.5, 0.24, 0.05, INK);
        }
        g.add(P.cone(4), M(0, 0.56, 0.72, -0.2, 0.785, 0, 0.2, 0.38, 0.24), PORC, { g: 0.3 });
        g.cbox(0, 0.36, 0.72, 0.56, 0.1, 0.12, 0.04, INK);
      },
      0,
      0,
      0,
      h,
    );
    this.jaw = grp(h, 0, 0.12, 0.1);
    mk(
      this.mat,
      (g) => {
        g.cbox(0, -0.1, 0.22, 1.0, 0.34, 0.72, 0.12, CHROME, { g: 0.95 });
        for (let i = -4; i <= 4; i++) g.box(i * 0.1, 0.06, 0.57, 0.082, 0.14, 0.05, PAL.white, { g: 0.4 });
        g.cyl(0.34, 0.06, 0.85, 0.06, 0.7, 0x7a4a2a, { rx: HP - 0.2, seg: 8 });
        g.cyl(0.34, 0.13, 1.2, 0.062, 0.06, 0xff8a4a, { rx: HP - 0.2, seg: 8, e: 1 });
      },
      0,
      0,
      0,
      this.jaw,
    );
    this.eyes = mk(
      this.eyeM,
      (g) => {
        for (const s of [-1, 1]) g.cbox(s * 0.3, 0.76, 0.73, 0.32, 0.15, 0.05, 0.03, 0xffffff, { e: 1, rz: s * 0.22 });
      },
      0,
      0,
      0,
      h,
    );
    // four camera arms
    this.arms = [];
    const hpA = 230 * G.diff.boss;
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1,
        up = i < 2;
      const base = grp(b, s * 1.9, up ? 4.1 : 2.6, -0.2),
        e1 = grp(base),
        e2 = grp(e1, 0, 0, 0),
        hd = grp(e2);
      const m1 = mk(
          this.mat,
          (g) => {
            g.sph(0, 0, 0, 0.3, INK, { g: 0.7 });
            g.rod(V3(0, 0, 0), V3(0, 0, 1), 0.17, 0x5b5480, { seg: 9, p: 15 });
          },
          0,
          0,
          0,
          e1,
        ),
        m2 = mk(
          this.mat,
          (g) => {
            g.sph(0, 0, 0, 0.26, BRASS, { g: 0.85 });
            g.rod(V3(0, 0, 0), V3(0, 0, 1), 0.13, 0x5b5480, { seg: 9, p: 15 });
          },
          0,
          0,
          0,
          e2,
        );
      const mat = mats({ id: 9 + i });
      mk(
        mat,
        (g) => {
          g.cbox(0, 0, 0, 0.74, 0.74, 1.05, 0.09, i % 2 ? 0x2f8f9c : 0xb0306c, { g: 0.5 });
          g.cyl(0, 0, 0.62, 0.32, 0.4, INK, { rx: HP, seg: 16, g: 0.7 });
          g.cyl(0, 0, 0.8, 0.37, 0.08, CHROME, { rx: HP, seg: 16, g: 0.95 });
          g.cbox(0.0, 0.5, 0.05, 0.3, 0.3, 0.6, 0.05, INK, { g: 0.5 });
          g.cyl(-0.24, 0.62, -0.25, 0.3, 0.14, 0x4b4670, { rz: HP, seg: 14 });
          g.cyl(-0.24, 0.62, 0.3, 0.26, 0.14, 0x4b4670, { rz: HP, seg: 14 });
          g.box(0.39, 0, -0.1, 0.04, 0.3, 0.5, PAL.white);
        },
        0,
        0,
        0,
        hd,
      );
      const lens = toonMat({ id: 9 + i, rim: 0, nopat: true, glow: 1 });
      mk(lens, (g) => g.cyl(0, 0, 0.83, 0.28, 0.04, 0xffffff, { rx: HP, seg: 16, e: 1 }), 0, 0, 0, hd);
      lens.uniforms.uTint.value.set(0.3, 0.9, 1, 1);
      const part = new Part(this, hd, 0.66, hpA, {
        mat,
        name: 'CAMERA ARM ' + (i + 1),
        i,
        s,
        up,
        base,
        e1,
        e2,
        m1,
        m2,
        lens,
        home: V3(s * (up ? 3.6 : 4.3), up ? 5.2 : 3.1, 2.4),
        pos: V3(s * 3, 4, 1),
        aimAt: V3(0, 1, 8),
        cd: 1 + i,
        ph: i * 1.7,
      });
      part.onBreak = (d, h) => this.armBreak(part, d, h);
      this.arms.push(part);
    }
    this.reactor = new Part(this, this.core, 0.92, 620 * G.diff.boss, { hidden: true, mat: this.mat, name: 'REACTOR' });
    this.reactor.onBreak = () => {
      this.dead = true;
      G.ep.kill(this, 'boss', { x: this.x, y: 3.4, z: this.z + 1.4 });
    };
    this.gain = 0;
    this.light = mkLight(0, 3, z + 2, 9, PAL.red, 0);
    G.world.lights.push(this.light);
    this.pose(0);
  }
  targets() {
    return [...this.arms, this.reactor];
  }
  armsLeft() {
    return this.arms.filter((a) => a.alive).length;
  }
  frac() {
    const a = this.arms.reduce((s, q) => s + Math.max(0, q.hp), 0),
      t = this.arms.reduce((s, q) => s + q.max, 0);
    return this.phase === 0 ? 0.4 + (0.6 * a) / t : (0.4 * Math.max(0, this.reactor.hp)) / this.reactor.max;
  }
  block() {}
  muz(v, o) {
    const a = this.arms[o?.arm];
    if (a?.alive) {
      a.node.getWorldPosition(v);
      return v;
    }
    return v.set(this.x, 3.1, this.z + 1.5);
  }
  armBreak(a, d, h) {
    G.fx.boom(a.x, a.y, a.z, 2.6);
    G.audio.at('boom', a.x, a.y, a.z);
    G.fx.stop(0.1);
    G.fx.flash(0.25);
    G.ep.kill(a, 'boss', { x: a.x, y: a.y - 0.4, z: a.z + 0.4 });
    a.node.updateWorldMatrix(true, true);
    detach(a.node);
    G.fx.limb(a.node, a.s * 4, 5, 6, 0.35, 8, 6);
    a.e2.updateWorldMatrix(true, true);
    detach(a.e2);
    G.fx.limb(a.e2, a.s * 5, 3, 2, 0.2, 5, 9);
    const n = this.armsLeft();
    G.hud.toast(n ? `${n} CAMERA${n > 1 ? 'S' : ''} LEFT` : 'REACTOR EXPOSED — SHOOT IT', 'mag');
    if (!n) {
      this.phase = 1;
      this.openT = 0;
      this.cd = 1.3;
      G.audio.play('ding');
      G.audio.play('bossdown', { v: 0.6 });
    }
    this.hurtT = 0.7;
  }
  intro(u) {
    this.t += 0.012;
    this.rise = u;
    this.look = Math.sin(u * 5) * 0.2;
    for (const a of this.arms) a.un = easeOut(clamp(u * 1.6 - a.i * 0.16));
    this.pose(0.016);
  }
  update(dt) {
    this.t += dt;
    this.rise = 1;
    this.hurtT = Math.max(0, (this.hurtT || 0) - dt);
    const p = G.player,
      atk = this.ep.atk,
      k = G.diff.cd;
    for (const a of this.arms) {
      if (!a.alive) continue;
      a.un = 1;
      a.stun = Math.max(0, (a.stun || 0) - dt);
      a.flash = Math.max(0, a.flash - dt * 8);
      if (a.charge > 0) {
        a.charge = Math.min(1, a.charge + dt / a.chD);
        if (a.charge >= 1) a.charge = 0;
      }
    }
    if (this.phase === 1) {
      this.openT += dt;
      this.reactor.flash = Math.max(0, this.reactor.flash - dt * 8);
      if (this.openT > 0.8) this.reactor.hidden = false;
    }
    if (this.ep.calm > 0) return this.pose(dt);
    this.cd -= dt;
    if (this.cd > 0) return this.pose(dt);
    const alive = this.arms.filter((a) => a.alive && !(a.stun > 0));
    const roll = R();
    if (this.phase === 0) {
      const a = alive[(R() * alive.length) | 0];
      if (!a) {
        this.cd = 0.4;
        return this.pose(dt);
      }
      const T = atk.tell(0.75);
      a.charge = 0.01;
      a.chD = T;
      const x = a.x - 0,
        z = a.z;
      if (roll < 0.36) {
        const dx = p.x - x,
          dz = p.z - z,
          l = Math.hypot(dx, dz) || 1;
        atk.line(x, z + 0.4, x + (dx / l) * 22, z + (dz / l) * 22, { tele: 0.75, dmg: 1, w: 0.5, src: a.boss });
        a.lockAim = V3(p.x, 0.2, p.z);
      } else if (roll < 0.62) {
        const s = R() < 0.5 ? -1 : 1;
        atk.sweep(this.x, 0, this.z + 3.5, -1.15 * s, 1.15 * s, { tele: 0.85, dur: 1.55, src: this });
      } else if (roll < 0.84)
        atk.fan(this, a.x, a.y, a.z, G.diff.key === 'dead' ? 5 : 3, 0.5, { arm: a.i, tele: 0.6, sp: 12 });
      else atk.ring(this.x, this.z + 3.8, { tele: 0.8, src: this });
      this.cd = (rr(1.3, 1.9) + (alive.length < 2 ? 0.2 : 0)) * k;
    } else {
      this.slam = 1;
      if (roll < 0.4) {
        atk.ring(this.x, this.z + 3.8, { tele: 0.75, src: this });
        if (G.diff.key !== 'rerun')
          setTimeout0(() => {
            if (!this.dead) atk.ring(this.x, this.z + 3.8, { tele: 0.45, src: this });
          }, 0.7);
      } else if (roll < 0.7)
        atk.fan(this, this.x, 3, this.z + 1.5, G.diff.key === 'dead' ? 7 : 5, 0.8, { tele: 0.6, sp: 11 });
      else
        for (let i = 0; i < 3; i++)
          atk.bomb(p.x + rr(-3, 3) * i, clamp(p.z + rr(-3, 3) * i, -12, -1), { tele: 0.9 + i * 0.16, src: this });
      this.cd = rr(1.5, 2.1) * k;
    }
    this.pose(dt);
  }
  pose(dt) {
    const p = G.player,
      t = this.t,
      r = easeBack(clamp(this.rise ?? 0));
    this.b.position.y = lerp(-6.5, 0, r) + Math.sin(t * 1.6) * 0.05;
    const lk = clamp(Math.atan2(p.x - this.x, p.z - this.z), -0.7, 0.7);
    this.look = damp(this.look, lk, 4, dt);
    this.head.rotation.set(
      0.12 + Math.sin(t * 2.1) * 0.03 + this.hurtS(),
      this.look,
      Math.sin(t * 1.1) * 0.05 + (this.hurtT > 0 ? Math.sin(t * 50) * 0.12 : 0),
    );
    this.b.rotation.y = this.look * 0.25;
    this.jaw.rotation.x = 0.08 + Math.max(0, Math.sin(t * 9) * Math.sin(t * 2.3)) * 0.3 + (this.hurtT > 0 ? 0.5 : 0);
    const op = this.phase ? easeOut(clamp(this.openT / 0.7)) : 0;
    this.chestL.rotation.y = -op * 2;
    this.chestR.rotation.y = op * 2;
    this.chestL.position.x = -0.02 - op * 0.6;
    this.chestR.position.x = 0.02 + op * 0.6;
    const gl = 0.5 + 0.5 * Math.sin(t * (6 + op * 8));
    this.orb.scale.setScalar(0.85 + gl * 0.15 * (1 + op));
    const f = this.reactor.flash;
    const E = this.eyeM.uniforms.uTint.value;
    f > 0.1 ? E.set(1, 1, 1, 1) : E.set(1, 0.2 + gl * 0.15, 0.22, 1);
    this.light.k = op * (0.8 + gl * 0.5);
    this.light.y = 3;
    this.root.updateMatrixWorld(true);
    this.reactor.sync();
    for (const a of this.arms) {
      if (!a.alive) {
        a.e1.rotation.z = Math.sin(t * 3 + a.i) * 0.1;
        continue;
      }
      const u = a.un ?? 0;
      const wob = V3(
        Math.sin(t * 0.9 + a.ph) * 0.55,
        Math.sin(t * 1.3 + a.ph * 2) * 0.4,
        Math.sin(t * 0.7 + a.ph) * 0.4,
      );
      const h = _w.copy(a.home).add(wob);
      if (a.stun > 0) h.y -= 0.9;
      h.lerp(_v.set(a.s * 1.6, 2.4, 0.2), 1 - u);
      a.pos.lerp(h, 1 - Math.exp(-6 * dt));
      const bp = a.base.position;
      const tx = a.pos.x - bp.x,
        ty = a.pos.y - bp.y,
        tz = a.pos.z - bp.z;
      const L = Math.hypot(tx, ty, tz) || 0.01;
      const seg = Math.max(L * 0.56, 1.15); // two-bone reach with the elbow pushed up and out
      const mid = V3(tx / 2, ty / 2, tz / 2);
      const hgt = Math.sqrt(Math.max(0.02, seg * seg - (L * L) / 4));
      mid.y += hgt * 0.75;
      mid.x += a.s * hgt * 0.5;
      mid.z -= hgt * 0.3;
      const l1 = mid.length();
      a.e1.quaternion.setFromUnitVectors(_v.set(0, 0, 1), mid.clone().divideScalar(l1));
      a.m1.scale.set(1, 1, l1);
      const e2v = V3(tx, ty, tz).sub(mid),
        l2 = e2v.length();
      a.e2.position.set(0, 0, l1);
      const inv = a.e1.quaternion.clone().invert();
      a.e2.quaternion.setFromUnitVectors(_v.set(0, 0, 1), e2v.divideScalar(l2).applyQuaternion(inv));
      a.m2.scale.set(1, 1, l2);
      a.node.position.set(0, 0, l2);
      a.node.quaternion.copy(a.e2.quaternion).premultiply(a.e1.quaternion).invert();
      const gx = p.x - (this.x + a.pos.x),
        gy = p.y + 1 - a.pos.y,
        gz = p.z - (this.z + a.pos.z);
      const yaw = Math.atan2(gx, gz) - this.b.rotation.y,
        pt = -Math.atan2(gy, Math.hypot(gx, gz));
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pt + (a.stun > 0 ? Math.sin(t * 40) * 0.15 + 0.6 : 0), yaw, Math.sin(t + a.ph) * 0.08, 'YXZ'),
      );
      a.node.quaternion.multiply(q);
      a.node.scale.setScalar(1);
      a.node.updateWorldMatrix(true, false);
      a.sync();
      const c = a.charge;
      const l = a.lens.uniforms.uTint.value;
      c > 0 ? l.set(1, 0.15, 0.15, 1) : l.set(0.35, 0.95, 1, 1);
      a.mat.uniforms.uTint.value.set(1, 1, 1, a.flash * 0.8);
    }
  }
  hurtS() {
    return this.hurtT > 0 ? -0.35 * this.hurtT : 0;
  }
  frameFx() {
    const f = G.fx;
    for (const a of this.arms)
      if (a.alive) {
        if (a.charge > 0) f.quad('star', a.x, a.y, a.z + 0.5, 0.5 + a.charge * 1.3, 1, 0.3, 0.3, 1, 'add', this.t * 5);
        f.shadow(a.x, 0, a.z, 0.8, 0.3);
        if (a.hp < a.max * 0.5 && R() < 0.12)
          f.bit('puff', a.x, a.y + 0.4, a.z, 0, 1.4, 0, 0.3, 0x4b4670, { life: 0.7, gr: -1, grow: 1 });
      }
    if (this.phase === 0 && G.ep.phase === 'live')
      for (const a of this.arms)
        if (a.alive)
          f.quad('arrow', a.x, a.y + 1.15 + Math.sin(this.t * 5) * 0.08, a.z, 0.34, 1, 1, 1, 0.9, 'top', Math.PI);
    if (this.phase === 1 && !this.dead) {
      f.quad('glow', this.x, 3.05, this.z + 1.5, 3 + Math.sin(this.t * 9) * 0.5, 1, 0.25, 0.3, 0.7, 'add');
      if (!this.reactor.hidden)
        f.quad('arrow', this.x, 4.35 + Math.sin(this.t * 5) * 0.08, this.z + 2, 0.5, 1, 1, 1, 1, 'top', Math.PI);
    }
  }
  collapse() {
    G.audio.play('bossdown');
    G.fx.flash(0.5);
    this.fall = 0;
  }
  collapseStep(h, t) {
    this.t += h;
    this.hurtT = 1;
    this.pose(h);
    this.b.rotation.x = easeOut(clamp((t - 0.6) / 1.6)) * 0.55;
    this.b.position.y -= clamp((t - 0.6) / 2) * 2.6;
    this.b.rotation.z = Math.sin(t * 24) * 0.03;
    if (R() < h * 9) {
      const x = this.x + rr(-2, 2),
        y = rr(1, 5.5),
        z = this.z + rr(0.4, 1.6);
      G.fx.boom(x, y, z, 1.6);
      G.audio.at('boom', x, y, z, 0.6);
    }
    if (t > 2.1 && !this.blew) {
      this.blew = true;
      G.fx.boom(this.x, 3.2, this.z + 1, 6);
      G.audio.play('boom');
      this.head.updateWorldMatrix(true, true);
      detach(this.head);
      G.fx.limb(this.head, rr(-2, 2), 7, 8, 0.7, 7, 4);
      G.fx.coolant(this.x, 4.4, this.z + 0.6, 0, 1.3, 0.6, 50, 8);
      G.fx.flash(0.4);
    }
  }
}
// ============ SWEEPS WEEK STARS ============
const LOOK = {
  laugh: { suit: 0xb0245f, suit2: 0x6d1540, skin: 0xffe3d4, eye: 0xffd0e8, hp: 660, sp: 3.3, col: PAL.mag },
  commercial: { suit: 0x1f9f96, suit2: 0x146e6b, skin: 0xf6d2ae, eye: 0xffffff, hp: 800, sp: 3.6, col: PAL.teal },
  anchor: { suit: 0xd9772f, suit2: 0x9a4d18, skin: 0xe9c0a2, eye: 0xfff0d0, hp: 860, sp: 3.1, col: 0xe9833a },
};
const S = 1.42;
export class StarBoss {
  constructor(ep, kind, name, x, z) {
    const L = (this.L = LOOK[kind]);
    Object.assign(this, {
      ep,
      kind,
      name,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      r: 0.62,
      h: 2.9,
      boss: true,
      alive: true,
      awake: true,
      K: { light: false, r: 0.62 },
      charge: 0,
      state: 'move',
      t: 0,
      yaw: 0,
      cd: 1.6,
      dead: false,
      walk: 0,
      moving: 0,
      goalT: 0,
      flash: 0,
      act: null,
      actT: 0,
      face: 0,
      stag: 0,
      tpT: 0,
      relay: false,
      id: 8,
    });
    this.hp = this.max = L.hp * G.diff.boss;
    this.mat = mats({ id: 8 });
    this.eyeM = toonMat({ id: 8, rim: 0, nopat: true, glow: 1 });
    this.root = new THREE.Group();
    G.gfx.scene.add(this.root);
    this.root.scale.setScalar(S);
    this.build(kind);
    this.wave = 0;
    this.drones = [];
    this.links(3);
    this.shieldT = 0;
    this.pose(0);
  }
  build(k) {
    const L = this.L,
      m = this.mat,
      j = (this.j = {});
    const b = (j.body = grp(this.root, 0, 0.98, 0));
    const hips = grp(b);
    const w = k === 'anchor' ? 1.3 : k === 'commercial' ? 1.02 : 0.92;
    const dark = k === 'commercial' ? 0x4a3628 : k === 'anchor' ? 0x3a3158 : 0x3a1330;
    if (k === 'laugh') {
      mk(
        m,
        (g) => {
          g.add(
            loft(
              [
                { y: -0.94, rx: 0.52, rz: 0.5 },
                { y: -0.88, rx: 0.55, rz: 0.52 },
                { y: -0.5, rx: 0.27, rz: 0.24 },
                { y: -0.12, rx: 0.23, rz: 0.18 },
                { y: 0.1, rx: 0.15, rz: 0.12 },
              ],
              16,
            ),
            M(),
            L.suit,
            { g: 0.5 },
          );
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            g.sph(Math.cos(a) * 0.54, -0.9, Math.sin(a) * 0.51, 0.07, 0xffb0d2, { g: 0.3, sa: 7, sb: 5 });
          }
          g.cyl(0, 0.07, 0, 0.165, 0.06, 0xffd0e2, { seg: 14, r2: 0.13 });
        },
        0,
        0,
        0,
        hips,
      );
    } else {
      mk(
        m,
        (g) => {
          g.add(
            loft(
              [
                { y: -0.14, rx: 0.15 * w, rz: 0.12 * w, sq: 3 },
                { y: 0.05, rx: 0.175 * w, rz: 0.12 * w, sq: 3 },
              ],
              14,
            ),
            M(),
            dark,
          );
          g.cyl(0, 0.03, 0, 0.178 * w, 0.05, INK, { seg: 14, r2: 0.125 * w });
          g.cbox(0, 0.03, 0.12 * w, 0.08, 0.06, 0.03, 0.01, BRASS, { g: 0.9 });
        },
        0,
        0,
        0,
        hips,
      );
      for (const s of [-1, 1]) {
        const l = (j[s > 0 ? 'legL' : 'legR'] = grp(hips, s * 0.1 * w, -0.08, 0));
        mk(
          m,
          (g) =>
            g.add(
              loft(
                [
                  { y: -0.43, rx: 0.072 * w, rz: 0.08 * w, sq: 2.6 },
                  { y: 0, rx: 0.09 * w, rz: 0.1 * w, sq: 2.6 },
                ],
                12,
              ),
              M(),
              dark,
            ),
          0,
          0,
          0,
          l,
        );
        const q = (j[s > 0 ? 'kneeL' : 'kneeR'] = grp(l, 0, -0.43, 0));
        mk(
          m,
          (g) => {
            g.add(
              loft(
                [
                  { y: -0.38, rx: 0.1 * w, rz: 0.11 * w, sq: 2.6 },
                  { y: -0.2, rx: 0.07 * w, rz: 0.076 * w, sq: 2.6 },
                  { y: 0, rx: 0.072 * w, rz: 0.08 * w, sq: 2.6 },
                ],
                12,
              ),
              M(),
              dark,
            );
            g.cbox(0, -0.44, 0.05, 0.13 * w, 0.09, 0.3 * w, 0.03, PAL.white, { g: 0.7 });
            g.box(0, -0.485, 0.05, 0.135 * w, 0.02, 0.31 * w, INK);
          },
          0,
          0,
          0,
          q,
        );
      }
    }
    const c = (j.chest = grp(b, 0, 0.08, 0));
    mk(
      m,
      (g) => {
        g.add(
          loft(
            [
              { y: 0, rx: 0.15 * w, rz: 0.11 * w, sq: k === 'laugh' ? 2.2 : 3.2 },
              { y: 0.28, rx: 0.22 * w, rz: 0.14 * w, sq: k === 'laugh' ? 2.3 : 3.4 },
              { y: 0.43, rx: 0.275 * w, rz: 0.14 * w, sq: k === 'laugh' ? 2.6 : 4 },
              { y: 0.52, rx: 0.24 * w, rz: 0.11 * w, sq: 3 },
              { y: 0.57, rx: 0.08, rz: 0.08 },
            ],
            16,
          ),
          M(),
          L.suit,
          { g: k === 'laugh' ? 0.5 : 0.2 },
        );
        if (k === 'laugh') {
          g.cbox(0, 0.5, 0.02, 0.3, 0.1, 0.2, 0.04, L.skin, { g: 0.4 });
          for (let i = 0; i < 9; i++) {
            const a = (i / 8 - 0.5) * 2.4;
            g.sph(Math.sin(a) * 0.15, 0.5 - Math.cos(a) * 0.05, 0.06 + Math.cos(a) * 0.1, 0.024, PAL.white, {
              g: 0.9,
              sa: 7,
              sb: 5,
            });
          }
          for (const s of [-1, 1])
            for (let i = 0; i < 5; i++)
              g.sph(s * (0.27 + Math.sin(i) * 0.03), 0.5 - i * 0.02, -0.1 + i * 0.05, 0.075, 0xffb0d2, {
                sa: 7,
                sb: 5,
              });
        } else {
          g.add(P.cone(3), M(0, 0.4, 0.13 * w, Math.PI, 0, 0, 0.24 * w, 0.34, 0.06), PAL.white);
          for (const s of [-1, 1])
            g.add(P.cone(3), M(s * 0.1 * w, 0.38, 0.15 * w, Math.PI, 0, s * 0.34, 0.13 * w, 0.42, 0.035), L.suit2);
          g.box(0, 0.32, 0.165 * w, 0.07, 0.26, 0.02, k === 'commercial' ? PAL.mag : 0x2f6fb8);
          g.cbox(0, 0.47, 0.155 * w, 0.1, 0.06, 0.05, 0.012, k === 'commercial' ? PAL.mag : 0x2f6fb8);
        }
        if (k === 'commercial') {
          for (let i = 0; i < 4; i++)
            for (const s of [-1, 1])
              g.box(s * 0.13, 0.08 + i * 0.1, 0.125 + i * 0.008, 0.06, 0.035, 0.02, i % 2 ? PAL.white : 0xffa0c8, {
                rz: s * 0.4,
              });
          g.sph(-0.16, 0.42, 0.15, 0.035, PAL.mag, { sa: 6, sb: 5 });
        }
        if (k === 'anchor') {
          for (const s of [-1, 1]) {
            g.cbox(s * 0.36, 0.5, 0, 0.24, 0.13, 0.3, 0.04, L.suit2, { g: 0.3 });
            g.box(s * 0.36, 0.57, 0, 0.2, 0.02, 0.24, PAL.white);
          }
          g.cbox(-0.17, 0.38, 0.185, 0.09, 0.05, 0.02, 0.006, PAL.white);
        }
      },
      0,
      0,
      0,
      c,
    );
    const hd = (j.head = grp(c, 0, 0.58, 0));
    mk(
      m,
      (g) => {
        g.cyl(0, 0, 0, 0.06, 0.12, 0x5b5480, { seg: 8, p: 15 });
        g.cbox(0, 0.2, -0.03, 0.24, 0.27, 0.23, 0.06, CHROME, { g: 0.95 });
        g.cbox(0, 0.235, 0.06, 0.235, 0.19, 0.14, 0.045, L.skin, { g: 0.5 });
        g.box(0, 0.115, 0.1, 0.18, 0.035, 0.1, INK);
        for (const s of [-1, 1]) {
          g.box(s * 0.058, 0.25, 0.128, 0.08, 0.062, 0.02, INK);
          g.cyl(s * 0.125, 0.19, -0.01, 0.04, 0.04, CHROME, { rz: HP, seg: 9, g: 0.95 });
        }
        g.add(P.cone(4), M(0, 0.2, 0.145, -0.25, 0.785, 0, 0.045, 0.08, 0.05), L.skin, { g: 0.3 });
        if (k === 'laugh') {
          for (const s of [-1, 1]) {
            g.box(s * 0.062, 0.3, 0.137, 0.09, 0.014, 0.02, INK, { rz: s * 0.35 });
            g.sph(s * 0.085, 0.2, 0.125, 0.028, 0xff7ab0, { sa: 8, sb: 6, sz: 0.4 });
            g.sph(s * 0.135, 0.12, 0, 0.028, BRASS, { g: 0.9, sa: 8, sb: 6 });
          }
          for (const [x, y, z, r] of [
            [0, 0.46, -0.04, 0.19],
            [-0.15, 0.38, -0.03, 0.13],
            [0.15, 0.38, -0.03, 0.13],
            [-0.1, 0.56, -0.02, 0.13],
            [0.1, 0.56, -0.02, 0.13],
            [0, 0.66, -0.04, 0.13],
            [0, 0.38, -0.16, 0.15],
            [-0.06, 0.4, 0.08, 0.09],
            [0.07, 0.41, 0.08, 0.09],
          ])
            g.sph(x, y, z, r, 0xff8cc0, { ico: 1, g: 0.3 });
          g.cbox(0.13, 0.54, 0.1, 0.1, 0.05, 0.04, 0.012, PAL.teal, { rz: 0.5, g: 0.5 });
          g.cbox(0.19, 0.58, 0.1, 0.1, 0.05, 0.04, 0.012, PAL.teal, { rz: -0.4, g: 0.5 });
        }
        if (k === 'commercial') {
          g.cbox(0, 0.36, -0.03, 0.27, 0.11, 0.27, 0.04, 0x6b3b22, { g: 0.6 });
          g.cbox(-0.04, 0.41, 0.06, 0.22, 0.08, 0.16, 0.035, 0x8a4f2e, { g: 0.6, rz: 0.14 });
          for (const s of [-1, 1]) {
            g.box(s * 0.125, 0.26, -0.02, 0.02, 0.14, 0.14, 0x6b3b22);
            g.box(s * 0.06, 0.3, 0.137, 0.085, 0.02, 0.03, 0x6b3b22, { rz: -s * 0.18 });
          }
          g.cbox(0, 0.155, 0.137, 0.13, 0.026, 0.03, 0.008, 0x6b3b22);
        }
        if (k === 'anchor') {
          g.cbox(0, 0.37, -0.04, 0.28, 0.13, 0.28, 0.05, PAL.white, { g: 0.5 });
          g.cbox(0.05, 0.43, 0.05, 0.22, 0.09, 0.18, 0.04, PAL.white, { g: 0.5, rz: -0.2 });
          g.cbox(-0.1, 0.4, 0.07, 0.1, 0.07, 0.14, 0.03, 0xcfc7e6, { g: 0.5 });
          for (const s of [-1, 1]) {
            g.box(s * 0.13, 0.27, -0.03, 0.025, 0.15, 0.16, PAL.white);
            g.box(s * 0.06, 0.3, 0.14, 0.1, 0.028, 0.04, 0xcfc7e6, { rz: -s * 0.25 });
          }
        }
      },
      0,
      0,
      0,
      hd,
    );
    const jw = (j.jaw = grp(hd, 0, 0.1, 0));
    mk(
      m,
      (g) => {
        g.cbox(0, -0.025, 0.05, k === 'anchor' ? 0.25 : 0.21, 0.1, 0.21, 0.035, CHROME, { g: 0.95 });
        for (let i = -3; i <= 3; i++) g.box(i * 0.025, 0.022, 0.152, 0.02, 0.035, 0.014, PAL.white, { g: 0.4 });
      },
      0,
      0,
      0,
      jw,
    );
    this.eyes = mk(
      this.eyeM,
      (g) => {
        for (const s of [-1, 1])
          g.cbox(s * 0.058, 0.25, 0.142, 0.06, 0.034, 0.014, 0.006, 0xffffff, {
            e: 1,
            rz: s * (k === 'laugh' ? -0.18 : 0.26),
          });
      },
      0,
      0,
      0,
      hd,
    );
    this.eyeM.uniforms.uTint.value.set(1, 0.9, 0.95, 1);
    for (const s of [-1, 1]) {
      const n = s > 0 ? 'L' : 'R';
      const a = (j['arm' + n] = grp(c, s * 0.28 * w, 0.46, 0));
      mk(
        m,
        (g) =>
          g.add(
            loft(
              [
                { y: -0.28, rx: 0.055 * w, rz: 0.058 * w },
                { y: -0.12, rx: 0.068 * w, rz: 0.07 * w },
                { y: 0.03, rx: 0.08 * w, rz: 0.082 * w },
                { y: 0.06, rx: 0.04, rz: 0.04 },
              ],
              12,
            ),
            M(),
            k === 'laugh' ? L.skin : L.suit,
            { g: 0.25 },
          ),
        0,
        0,
        0,
        a,
      );
      const e = (j['elb' + n] = grp(a, 0, -0.28, 0));
      mk(
        m,
        (g) => {
          g.add(
            loft(
              [
                { y: -0.25, rx: 0.06 * w, rz: 0.062 * w },
                { y: 0.02, rx: 0.056 * w, rz: 0.058 * w },
              ],
              12,
            ),
            M(),
            k === 'laugh' ? 0x6d1540 : L.suit,
            { g: 0.3 },
          );
          if (k !== 'laugh') g.cyl(0, -0.255, 0, 0.062 * w, 0.035, PAL.white, { seg: 10 });
          g.cbox(0, -0.33, 0.005, 0.085, 0.1, 0.06, 0.02, k === 'laugh' ? 0x6d1540 : PAL.white, { g: 0.4 });
          for (let i = 0; i < 4; i++)
            g.cbox(-0.032 + i * 0.021, -0.4, 0.025, 0.019, 0.075, 0.026, 0.006, k === 'laugh' ? 0x6d1540 : PAL.white, {
              rx: -0.8,
            });
          g.cbox(s * -0.05, -0.34, 0.035, 0.022, 0.07, 0.026, 0.007, k === 'laugh' ? 0x6d1540 : PAL.white, {
            rx: -0.7,
          });
        },
        0,
        0,
        0,
        e,
      );
    }
    // breakable parts
    this.parts = [];
    const part = (name, parent, x, y, z, r, f) => {
      const n = grp(parent, x, y, z);
      const mat = mats({ id: 9 + this.parts.length });
      mk(mat, f, 0, 0, 0, n);
      const q = new Part(this, n, r, (this.max / 3) * 0.62, { mat, name });
      q.shielded = () => this.shielded();
      q.onBreak = (d, h) => this.partBreak(q, d);
      this.parts.push(q);
    };
    if (k === 'laugh') {
      part('CROWN SPEAKER', hd, 0, 0.86, -0.03, 0.36, (g) => {
        g.cbox(0, 0, 0, 0.3, 0.24, 0.24, 0.04, 0x4b4aa0, { g: 0.5 });
        g.cyl(0, 0, 0.13, 0.1, 0.04, INK, { rx: HP, seg: 14 });
        g.cyl(0, 0, 0.15, 0.05, 0.04, PAL.mag, { rx: HP, seg: 12, e: 0.8 });
        for (const s of [-1, 1])
          g.add(P.cone(5), M(s * 0.16, 0.15, 0, 0, 0, -s * 0.4, 0.07, 0.2, 0.07), BRASS, { g: 0.9 });
      });
      for (const s of [-1, 1])
        part(s > 0 ? 'LEFT HORN' : 'RIGHT HORN', c, s * 0.5, 0.5, -0.1, 0.36, (g) => {
          g.cyl(0, 0, -0.05, 0.06, 0.2, INK, { rx: HP, seg: 10 });
          g.add(P.cyl(14, 0.35), M(0, 0, 0.14, -HP, 0, 0, 0.42, 0.3, 0.42), 0x6a5ad0, { g: 0.7 });
          g.cyl(0, 0, 0.29, 0.16, 0.02, PAL.mag, { rx: HP, seg: 14, e: 0.8 });
        });
    }
    if (k === 'commercial') {
      part('MEGAPHONE', j.elbR, 0, -0.42, 0.12, 0.34, (g) => {
        g.cyl(0, 0.02, -0.02, 0.03, 0.14, INK, { seg: 8 });
        g.add(P.cyl(14, 0.3), M(0, 0.02, 0.18, -HP, 0, 0, 0.34, 0.42, 0.34), PAL.mag, { g: 0.6 });
        g.cyl(0, 0.02, 0.395, 0.145, 0.012, PAL.white, { rx: HP, seg: 14, e: 0.5 });
      });
      part('SAMPLE CASE', j.elbL, 0, -0.52, 0.02, 0.34, (g) => {
        g.cbox(0, 0, 0, 0.12, 0.3, 0.42, 0.03, 0x8a4f2e, { g: 0.5 });
        g.cbox(0, 0.18, 0, 0.03, 0.06, 0.16, 0.01, BRASS, { g: 0.9 });
        for (const s of [-1, 1]) g.cbox(s * 0.063, 0, 0, 0.01, 0.2, 0.3, 0.004, PAL.white, { e: 0.4 });
      });
      part('PRICE TAG', c, 0, 0.3, -0.3, 0.38, (g) => {
        g.add(P.cone(10), M(0, 0.02, 0, 0, 0, 0, 0.1), INK);
        g.cyl(0, 0.02, -0.02, 0.3, 0.07, 0x4b4aa0, { rx: HP, seg: 12, g: 0.5 });
        g.cyl(0, 0.02, -0.06, 0.2, 0.04, PAL.mag, { rx: HP, seg: 12, e: 0.8 });
        for (const s of [-1, 1]) g.cbox(s * 0.33, 0.1, 0, 0.1, 0.4, 0.06, 0.02, CHROME, { g: 0.95 });
      });
    }
    if (k === 'anchor') {
      part('NEWS ANCHOR', j.elbR, 0, -0.55, 0.1, 0.42, (g) => {
        g.cyl(0, -0.02, 0, 0.035, 0.7, CHROME, { seg: 9, g: 0.95 });
        g.add(P.torus(0.2, 7, 14), M(0, 0.36, 0, 0, 0, 0, 0.2), CHROME, { g: 0.95 });
        g.cbox(0, 0.22, 0, 0.3, 0.05, 0.05, 0.015, CHROME, { g: 0.95 });
        g.add(P.torus(0.13, 7, 16, Math.PI), M(0, -0.24, 0, 0, 0, Math.PI, 0.62, 0.5, 0.5), CHROME, { g: 0.95 });
        for (const s of [-1, 1])
          g.add(P.cone(4), M(s * 0.31, -0.2, 0, 0, 0, -s * 0.3, 0.16, 0.2, 0.08), PAL.mag, { e: 0.4 });
      });
      part('TELEPROMPTER', c, 0, 0.3, -0.32, 0.38, (g) => {
        g.cbox(0, 0, 0, 0.46, 0.46, 0.16, 0.03, 0x4b4aa0, { g: 0.5 });
        for (let i = 0; i < 4; i++)
          g.box(0, 0.13 - i * 0.085, -0.085, 0.34, 0.035, 0.01, i % 2 ? PAL.teal : PAL.white, { e: 0.9 });
        g.cyl(0.17, 0.36, 0, 0.014, 0.32, INK, { seg: 6 });
        g.sph(0.17, 0.53, 0, 0.03, PAL.mag, { e: 1 });
      });
      part('CHEST CAM', c, 0.0, 0.16, 0.2, 0.3, (g) => {
        g.cbox(0, 0, 0, 0.22, 0.17, 0.12, 0.03, INK, { g: 0.6 });
        g.cyl(0, 0, 0.08, 0.06, 0.06, CHROME, { rx: HP, seg: 12, g: 0.95 });
        g.cyl(0, 0, 0.112, 0.045, 0.01, 0xff5060, { rx: HP, seg: 12, e: 1 });
      });
    }
    this.bubble = new THREE.Mesh(
      (() => {
        const g = new GB();
        g.add(P.ico(2), M(0, 0, 0, 0, 0, 0, 1), 0xffffff, {});
        return g.build();
      })(),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: shared.uTime, uHit: { value: 0 }, uC: { value: new THREE.Color(this.L.col) } },
        vertexShader:
          'out vec3 vN,vP,vO; void main(){ vO=position; vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*p; }',
        fragmentShader:
          'precision highp float; layout(location=0) out vec4 oC; layout(location=1) out vec4 oD; in vec3 vN,vP,vO; uniform float uTime,uHit; uniform vec3 uC; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vP))); float e=step(.72,f); float h=step(.86,fract((vO.y+vO.x*.5)*9.-uTime*1.4)); float a=e*.75+h*.16+f*.10+uHit*.35; oC=vec4(mix(uC,vec3(1.),e*.35+uHit*.6),a); oD=vec4(0.); }',
      }),
    );
    this.bubble.renderOrder = 24;
    G.gfx.scene.add(this.bubble);
  }
  // linked shield drones
  links(n) {
    this.wave++;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      G.gfx.scene.add(g);
      const mat = mats({ id: 12 + i });
      mk(
        mat,
        (q) => {
          q.sph(0, 0, 0, 0.3, 0x4b4aa0, { g: 0.6, ico: 1 });
          q.add(P.torus(0.12, 6, 16), M(0, 0, 0, HP, 0, 0, 0.95), CHROME, { g: 0.95 });
          q.cyl(0, 0, 0.26, 0.13, 0.1, INK, { rx: HP, seg: 12 });
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * TAU;
            q.cbox(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5, 0.12, 0.16, 0.12, 0.03, this.L.col, { e: 0.5 });
          }
        },
        0,
        0,
        0,
        g,
      );
      const e = toonMat({ id: 12 + i, rim: 0, nopat: true, glow: 1 });
      e.uniforms.uTint.value.set(0.5, 1, 0.95, 1);
      mk(e, (q) => q.cyl(0, 0, 0.32, 0.1, 0.03, 0xffffff, { rx: HP, seg: 12, e: 1 }), 0, 0, 0, g);
      const d = new Part(this, g, 0.5, 66 * G.diff.boss, {
        mat,
        name: 'DRONE',
        drone: true,
        ph: (i / n) * TAU,
        rd: 2.7 + (this.wave > 1 ? 0.8 : 0),
        g,
      });
      g.position.set(this.x, 2, this.z);
      d.onBreak = (dir, h) => {
        G.fx.boom(d.x, d.y, d.z, 1.7);
        G.audio.at('boom', d.x, d.y, d.z, 0.7);
        G.audio.at('glass', d.x, d.y, d.z);
        g.parent?.remove(g);
        G.ep.kill(d, 'body', { x: d.x, y: d.y + 0.3, z: d.z });
        G.fx.stop(0.05);
        if (!this.shielded()) {
          G.hud.toast('SHIELD DOWN — BREAK THE PARTS', 'mag');
          G.audio.play('glass');
          this.state = 'stagger';
          this.stagT = 1.3;
          this.act = null;
          this.charge = 0;
          G.fx.glow(this.x, 1.8, this.z, 6, this.L.col, 0.25);
        }
      };
      this.drones.push(d);
    }
  }
  shielded() {
    return this.drones.some((d) => d.alive);
  }
  targets() {
    return [...this.drones, ...this.parts];
  }
  partsDown() {
    return this.parts.filter((p) => !p.alive).length;
  }
  frac() {
    return clamp(this.hp / this.max);
  }
  block(h) {
    this.bHit = 1;
    if (h) G.fx.sparks(h.x, h.y, h.z, 5, 0xbfe8ff, 6);
    G.audio.at('ping', this.x, 1.6, this.z, 0.7);
    if ((this.bT || 0) < G.time - 3) {
      this.bT = G.time;
      G.hud.toast('SHIELDED — BREAK THE DRONES', 'teal');
    }
  }
  partBreak(q) {
    this.hp -= this.max * 0.14;
    const n = this.partsDown();
    G.fx.boom(q.x, q.y, q.z, 1.8);
    G.fx.stop(0.09);
    G.audio.at('boom', q.x, q.y, q.z, 0.8);
    G.ep.kill(q, 'boss', { x: q.x, y: q.y + 0.2, z: q.z });
    q.node.updateWorldMatrix(true, true);
    detach(q.node);
    G.fx.limb(q.node, rr(-4, 4), 6, rr(-4, 4), 0.2, 6, 9);
    G.fx.coolant(q.x, q.y, q.z, 0, 1, 0, 16, 5);
    G.hud.toast(q.name + ' DESTROYED', 'mag');
    this.state = 'stagger';
    this.stagT = 1;
    this.act = null;
    if (n === 3) {
      this.hp = 0;
      this.finish();
    } else {
      this.hp = Math.min(this.hp, this.max * (1 - n / 3) + 1);
      if (n === 2 && this.wave < 2)
        setTimeout0(() => {
          if (!this.dead) {
            this.links(2);
            G.hud.toast('SHIELD RELINKED — 2 DRONES', 'red');
            G.audio.play('laugh', { v: 0.5 });
          }
        }, 1.1);
    }
  }
  finish() {
    if (this.dead) return;
    this.dead = true;
    this.dT = 0;
    this.alive = false;
    for (const d of this.drones)
      if (d.alive) {
        d.alive = false;
        d.g.parent?.remove(d.g);
      }
    G.fx.boom(this.x, 1.6, this.z, 3.5);
    G.audio.play('bossdown');
    G.fx.flash(0.4);
  }
  // damage to the body chips the current part so any hit makes progress
  takeHit(d, part, dir, h) {
    if (!this.alive || G.ep.phase !== 'live') return false;
    if (this.shielded()) {
      this.block(h);
      return false;
    }
    this.flash = 1;
    G.fx.coolant(h.x ?? this.x, h.y ?? 1.8, h.z ?? this.z, -dir.x * 0.4, 0.2, -dir.z * 0.4, 7, 4);
    G.audio.at('ping', this.x, 1.6, this.z, 0.5);
    const q = this.parts.find((p) => p.alive);
    if (q) {
      const e = d * (part === 'head' ? 1.25 : 0.7);
      q.hp -= e;
      q.flash = 0.6;
      if (q.hp <= 0) {
        q.alive = false;
        q.onBreak(dir, h);
        return true;
      }
    }
    return false;
  }
  hurt(d, part, dir, src, o = {}) {
    return this.takeHit(d, part, dir, { x: o.x ?? this.x, y: o.y ?? 1.8, z: o.z ?? this.z });
  }
  launch() {}
  drop() {
    this.charge = 0;
  }
  dropShield() {}
  stagger() {}
  wake() {}
  kicked(dir, dmg) {
    if (this.shielded()) {
      this.block({ x: this.x, y: 1.4, z: this.z });
      G.player.push(-dir.x * 9, 3, -dir.z * 9);
      return;
    }
    this.takeHit(dmg * 1.6, 'torso', dir, { x: this.x, y: 1.5, z: this.z });
    G.fx.word('BOOT!', this.x, 2.9, this.z, 1.4);
    this.vx = dir.x * 7;
    this.vz = dir.z * 7;
    if (this.state !== 'stagger') {
      this.state = 'stagger';
      this.stagT = 0.55;
      this.act = null;
      this.charge = 0;
    }
  }
  zap(dur, d) {
    if (this.shielded()) return this.block();
    this.takeHit(d * 2, 'torso', { x: 0, y: 0, z: 0 }, {});
    if (this.alive) {
      this.state = 'stagger';
      this.stagT = 1.4;
      this.act = null;
    }
  }
  aimPos(v) {
    return v.set(this.x, 2.05, this.z);
  }
  get cx() {
    return this.x;
  }
  rayTest(ox, oy, oz, dx, dy, dz, max) {
    if (!this.alive) return null;
    if (this.shielded()) {
      const t = sphereHit(ox, oy, oz, dx, dy, dz, this.x, 1.6, this.z, 1.85, max);
      return t == null ? null : { t, part: 'torso', e: this };
    }
    let b = null;
    for (const [y, r, p] of [
      [2.6, 0.34, 'head'],
      [1.95, 0.52, 'torso'],
      [1.4, 0.45, 'torso'],
      [0.7, 0.42, 'leg'],
    ]) {
      const t = sphereHit(ox, oy, oz, dx, dy, dz, this.x, y, this.z, r, max);
      if (t != null && (!b || t < b.t)) b = { t, part: p, e: this };
    }
    return b;
  }
  muz(v, o) {
    if (this.kind === 'commercial') {
      const m = this.parts[0];
      if (m.alive) return v.set(m.x, m.y, m.z);
    }
    return v.set(this.x + Math.sin(this.yaw) * 0.7, 2.1, this.z + Math.cos(this.yaw) * 0.7);
  }
  idle(h) {
    this.t += h;
    this.yaw = damp(this.yaw, Math.atan2(G.player.x - this.x, G.player.z - this.z), 5, h);
    this.taunt = 1;
    this.drift(h);
    this.pose(h);
  }
  drift(dt) {
    for (const d of this.drones)
      if (d.alive) {
        d.ph += dt * (0.7 + 0.15 * this.wave) * (d.stun > 0 ? 0.1 : 1);
        d.stun = Math.max(0, (d.stun || 0) - dt);
        d.flash = Math.max(0, d.flash - dt * 8);
        const x = this.x + Math.sin(d.ph) * d.rd,
          z = this.z + Math.cos(d.ph) * d.rd;
        const g = d.g.position;
        g.x = damp(g.x, clamp(x, -9.8, 9.8), 5, dt);
        g.z = damp(g.z, clamp(z, -20.3, -0.7), 5, dt);
        g.y = damp(g.y, 1.75 + Math.sin(this.t * 2 + d.ph * 3) * 0.35, 4, dt);
        d.g.rotation.y = Math.atan2(G.player.x - g.x, G.player.z - g.z);
        d.mat.uniforms.uTint.value.set(1, 1, 1, d.flash * 0.8);
        d.sync();
      }
  }
  update(dt) {
    if (!this.alive) return;
    this.t += dt;
    this.taunt = 0;
    const p = G.player,
      dx = p.x - this.x,
      dz = p.z - this.z,
      dist = (this.dist = Math.hypot(dx, dz) || 1),
      L = this.L,
      atk = this.ep.atk,
      k = G.diff.cd;
    this.drift(dt);
    this.flash = Math.max(0, this.flash - dt * 8);
    for (const q of this.parts) q.flash = Math.max(0, q.flash - dt * 8);
    const move = (x, z) => G.world.move(this, x, 0, z, { step: 0.3 });
    if (this.state === 'stagger') {
      this.charge = 0;
      this.stag = damp(this.stag, 1, 10, dt);
      this.vx *= Math.exp(-6 * dt);
      this.vz *= Math.exp(-6 * dt);
      move(this.vx * dt, this.vz * dt);
      if ((this.stagT -= dt) <= 0) {
        this.state = 'move';
        this.cd = Math.max(this.cd, 0.4);
      }
      return;
    }
    this.stag = damp(this.stag, 0, 8, dt);
    this.yaw += clamp(wrapPi(Math.atan2(dx, dz) - this.yaw), -4 * dt, 4 * dt);
    if (this.act) {
      this.actT += dt;
      const u = this.actT / this.actD;
      this.charge = clamp(u);
      if (this.act === 'tp') {
        if (u >= 0.5 && !this.tpd) {
          this.tpd = true;
          G.fx.smoke(this.x, 1.2, this.z, 12, 0x9ff5ef, 0.7);
          this.x = this.tp.x;
          this.z = this.tp.z;
          G.fx.smoke(this.x, 1.2, this.z, 12, 0x9ff5ef, 0.7);
          G.audio.at('whoosh', this.x, 1, this.z);
        }
      }
      if (this.act === 'spin') {
        const sp = 5.4 * clamp((this.actT - atk.tell(0.7)) * 4);
        this.spin = (this.spin || 0) + dt * 15 * clamp(sp);
        move((dx / dist) * sp * dt, (dz / dist) * sp * dt);
        if (sp > 1 && dist < 1.9 && p.y < 2)
          p.hurt(2, this.x, 1.4, this.z, this) && p.push((dx / dist) * 9, 3, (dz / dist) * 9);
        if (sp > 1 && R() < dt * 5) G.audio.at('whoosh', this.x, 1, this.z, 0.7);
      }
      if (u >= 1) {
        this.act = null;
        this.charge = 0;
        this.spin = 0;
        this.tpd = false;
      }
      this.moving = damp(this.moving, 0, 8, dt);
      return;
    }
    this.goalT -= dt;
    if (this.goalT <= 0) {
      this.goalT = rr(1, 2.2);
      this.side = R() < 0.5 ? -1 : 1;
      this.want = this.kind === 'anchor' ? 4.5 : 7.5;
    }
    const pull = clamp((dist - this.want) * 0.5, -1, 1);
    const cx = -this.x,
      cz = -10.5 - this.z,
      cl = Math.hypot(cx, cz) || 1,
      cp = clamp((cl - 4.5) * 0.3, 0, 1.3);
    const vx = (dx / dist) * pull - (dz / dist) * this.side * 0.8 + (cx / cl) * cp,
      vz = (dz / dist) * pull + (dx / dist) * this.side * 0.8 + (cz / cl) * cp;
    const l = Math.max(1, Math.hypot(vx, vz));
    this.vx = damp(this.vx, (vx / l) * L.sp, 5, dt);
    this.vz = damp(this.vz, (vz / l) * L.sp, 5, dt);
    const c = G.world.cellOf(this.x + Math.sign(this.vx) * 0.9, this.z + Math.sign(this.vz) * 0.9);
    if (c >= 0 && G.world.nav.t[c] === 2) {
      this.vx *= -1;
      this.vz *= -1;
      this.side *= -1;
    }
    const r = move(this.vx * dt, this.vz * dt);
    if (r.hx || r.hz) this.side *= -1;
    const v = Math.hypot(this.vx, this.vz);
    this.walk += v * dt * 2.3;
    this.moving = damp(this.moving, clamp(v / 3), 8, dt);
    this.cd -= dt;
    if (this.cd > 0 || this.ep.calm > 0) return;
    const q = R(),
      go = (a, d) => {
        this.act = a;
        this.actT = 0;
        this.actD = d;
      };
    const T = atk.tell;
    const dead = G.diff.key === 'dead';
    if (this.kind === 'laugh') {
      if (q < 0.5) {
        go('laugh', atk.tell(0.8) + 0.25);
        const N = this.wave > 1 || dead ? 2 : 1;
        for (let i = 0; i < N; i++)
          setTimeout0(
            () => {
              if (!this.dead) atk.ring(this.x, this.z, { tele: 0.45, src: this, v: 8 });
            },
            i * 0.55 + 0.3,
          );
        G.audio.at('laugh', this.x, 2, this.z);
      } else {
        go('throw', atk.tell(0.65));
        atk.fan(this, this.x, 2, this.z, dead ? 4 : 3, 1.3, { tele: 0.65, sp: 5.6, home: 1.5, r: 0.2, life: 4 });
      }
      this.cd = rr(1.5, 2.3) * k;
    } else if (this.kind === 'commercial') {
      if (q < 0.4) {
        go('throw', atk.tell(0.9));
        const n = dead ? 4 : 3;
        for (let i = 0; i < n; i++)
          atk.bomb(
            clamp(p.x + p.vx * 0.35 + rr(-2.6, 2.6) * (i ? 1 : 0.2), -9.5, 9.5),
            clamp(p.z + p.vz * 0.35 + rr(-2.6, 2.6) * (i ? 1 : 0.2), -20, -1),
            { tele: 0.95 + i * 0.14, src: this, r: 1.9, from: { x: this.x, y: 2.2, z: this.z } },
          );
      } else if (q < 0.72) {
        go('shout', atk.tell(0.6));
        atk.fan(this, this.x, 2, this.z, dead ? 7 : 5, 0.75, { tele: 0.6, sp: 11 });
      } else {
        const a = R() * TAU;
        let x = clamp(p.x + Math.sin(a) * 8, -9, 9),
          z = clamp(p.z + Math.cos(a) * 8, -19.5, -1.8);
        const n = G.world.nearCell(x, z, (t) => t === 1);
        if (n >= 0) {
          const N = G.world.nav;
          x = N.x0 + ((n % N.w) + 0.5) * N.s;
          z = N.z0 + (((n / N.w) | 0) + 0.5) * N.s;
        }
        this.tp = { x, z };
        go('tp', 0.7);
      }
      this.cd = rr(1.2, 2) * k;
    } else {
      if (q < 0.42) {
        go('throw', atk.tell(0.75) + 0.3);
        atk.line(this.x, this.z, this.x + (dx / dist) * 20, this.z + (dz / dist) * 20, {
          tele: 0.75,
          w: 0.6,
          dmg: 2,
          src: this,
          hold: 0.25,
        });
      } else if (q < 0.72) {
        go('spin', atk.tell(0.7) + 1.5);
        G.audio.at('grunt', this.x, 1.5, this.z);
      } else {
        go('shout', atk.tell(0.75) + 1.5);
        const s = R() < 0.5 ? -1 : 1,
          a = Math.atan2(dx, dz);
        atk.sweep(this.x, 1, this.z, a - 1.3 * s, a + 1.3 * s, { tele: 0.75, dur: 1.45, src: this });
      }
      this.cd = rr(1.3, 2.1) * k;
    }
  }
  deathStep(h) {
    this.t += h;
    this.dT = (this.dT || 0) + h;
    this.stag = 1;
    const u = this.dT;
    if (R() < h * 12 && u < 1.2) {
      G.fx.boom(this.x + rr(-0.6, 0.6), rr(0.6, 2.6), this.z + rr(-0.6, 0.6), 1.2);
      G.audio.at('boom', this.x, 1, this.z, 0.5);
    }
    if (u > 0.95 && !this.blew) {
      this.blew = true;
      G.fx.boom(this.x, 1.8, this.z, 5);
      G.audio.play('boom');
      G.fx.coolant(this.x, 1.9, this.z, 0, 1.2, 0, 60, 8);
      for (const n of ['head', 'armL', 'armR']) {
        const o = this.j[n];
        o.updateWorldMatrix(true, true);
        detach(o);
        G.fx.limb(o, rr(-5, 5), rr(5, 9), rr(-5, 5), 0.2, 6, 9);
      }
    }
    this.root.rotation.x = -clamp((u - 0.95) / 0.5) * 1.5;
    this.pose(h);
  }
  pose(dt) {
    const t = this.t,
      j = this.j,
      w = this.walk,
      mv = this.moving,
      s = Math.sin(w),
      c = Math.cos(w);
    this.root.position.set(this.x, this.y + (this.kind === 'laugh' ? Math.abs(Math.sin(t * 3)) * 0.05 : 0), this.z);
    this.root.rotation.y = this.yaw + (this.spin || 0);
    const q = this.stag,
      a = this.act,
      u = clamp(this.charge);
    let lean = mv * 0.1 + q * 0.45;
    if (j.legL) {
      j.legL.rotation.x = -s * 0.6 * mv - q * 0.4;
      j.legR.rotation.x = s * 0.6 * mv + q * 0.1;
      j.kneeL.rotation.x = Math.max(0, c) * 0.8 * mv + q * 0.8;
      j.kneeR.rotation.x = Math.max(0, -c) * 0.8 * mv + q * 0.6;
    }
    j.body.position.y = 0.98 - q * 0.12 + Math.abs(c) * 0.03 * mv;
    j.chest.rotation.set(lean, -s * 0.12 * mv, q * Math.sin(t * 9) * 0.1);
    j.head.rotation.set(
      -lean * 0.5 + (a === 'laugh' ? -0.35 + Math.sin(t * 30) * 0.1 : 0),
      0,
      Math.sin(t * 2.2) * 0.07,
    );
    j.jaw.rotation.x = (a || this.taunt ? 0.25 + Math.abs(Math.sin(t * 17)) * 0.4 : 0.06) + q * 0.4;
    let L = [-0.25 + s * 0.4 * mv, 0, 0.25],
      eL = -0.7,
      Rr = [-0.25 - s * 0.4 * mv, 0, -0.25],
      eR = -0.7;
    if (a === 'throw') {
      const h = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3;
      Rr = [lerp(-0.3, -2.8, h), 0, -0.3];
      eR = -0.4;
    }
    if (a === 'laugh' || (this.taunt && this.kind === 'laugh')) {
      L = [-0.9, 0, 1.1];
      Rr = [-0.9, 0, -1.1];
      eL = eR = -1.5;
    }
    if (a === 'shout' || (this.taunt && this.kind !== 'laugh')) {
      Rr = [-1.55, 0.1, 0];
      eR = -0.1;
      L = [-0.3, 0, 0.9];
      eL = -1.2;
    }
    if (this.taunt && this.kind === 'anchor' && a !== 'shout') {
      Rr = [-1.0, 0, -1.25];
      eR = -0.9;
    }
    if (a === 'spin') {
      Rr = [-1.5, 0, -1.2];
      eR = 0;
      L = [-1.4, 0, 1.3];
      eL = 0;
    }
    if (q > 0.1) {
      L = [-0.2 + Math.sin(t * 9) * 0.2, 0, 0.5];
      Rr = [-0.2 - Math.sin(t * 9) * 0.2, 0, -0.5];
      eL = eR = -0.4;
    }
    const kk = 1 - Math.exp(-14 * Math.max(dt, 0.001));
    for (const [n, v, e] of [
      ['L', L, eL],
      ['R', Rr, eR],
    ]) {
      const A_ = j['arm' + n].rotation,
        E = j['elb' + n].rotation;
      A_.x = lerp(A_.x, v[0], kk);
      A_.y = lerp(A_.y, v[1], kk);
      A_.z = lerp(A_.z, v[2], kk);
      E.x = lerp(E.x, e, kk);
    }
    this.mat.uniforms.uTint.value.set(1, 0.95, 0.97, this.flash * 0.6);
    const E = this.eyeM.uniforms.uTint.value;
    u > 0 ? E.set(1, 0.15, 0.15, 1) : E.set(1, 0.92, 0.96, 1);
    this.eyes.scale.y = 1 + q * 1.2;
    this.root.updateMatrixWorld(true);
    for (const p of this.parts)
      if (p.alive) {
        p.sync();
        p.mat.uniforms.uTint.value.set(
          1,
          1,
          1,
          Math.max(p.flash * 0.8, !this.shielded() ? 0.12 + 0.12 * Math.sin(t * 10) : 0),
        );
      }
    this.bHit = Math.max(0, (this.bHit || 0) - 0.05);
    const B = this.bubble;
    B.visible = this.shielded() && !this.dead;
    B.position.set(this.x, 1.62, this.z);
    B.scale.set(3.4, 3.7, 3.4);
    B.material.uniforms.uHit.value = this.bHit;
  }
  frameFx() {
    const f = G.fx;
    if (G.ep.phase === 'live') this.pose(1 / 60);
    if (!this.blew) f.shadow(this.x, 0, this.z, 1.1, 0.5);
    for (const d of this.drones)
      if (d.alive) {
        const n = 7;
        let px = d.x,
          py = d.y,
          pz = d.z;
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          const x = lerp(d.x, this.x, u),
            z = lerp(d.z, this.z, u),
            y = lerp(d.y, 1.7, u) + Math.sin(u * Math.PI * 3 + this.t * 9) * 0.12;
          f.beam(
            px,
            py,
            pz,
            x,
            y,
            z,
            0.055,
            ...(this.kind === 'laugh' ? [1, 0.3, 0.65] : this.kind === 'commercial' ? [0.2, 1, 0.9] : [1, 0.6, 0.3]),
            1,
          );
          px = x;
          py = y;
          pz = z;
        }
        f.quad('arrow', d.x, d.y + 0.75 + Math.sin(this.t * 5) * 0.07, d.z, 0.3, 1, 1, 1, 1, 'top', Math.PI);
        f.shadow(d.x, 0, d.z, 0.45, 0.35);
        f.quad('glow', d.x, d.y, d.z, 1.3, ...(this.kind === 'commercial' ? [0.2, 1, 0.9] : [1, 0.4, 0.7]), 0.5, 'add');
      }
    if (!this.shielded() && this.alive && G.ep.phase === 'live')
      for (const p of this.parts) if (p.alive) f.quad('arrow', p.x, p.y + 0.62, p.z, 0.26, 1, 1, 1, 1, 'top', Math.PI);
    if (this.charge > 0) f.quad('warn', this.x, 3.45 + Math.sin(this.t * 20) * 0.04, this.z, 0.5, 1, 1, 1, 1, 'top');
    if (this.state === 'stagger' && this.alive)
      f.quad('stun', this.x, 3.3, this.z, 0.7, 1, 1, 1, 1, 'top', Math.sin(this.t * 8) * 0.15);
  }
  remove() {
    if (this.gone) return;
    this.gone = true;
    this.root.parent?.remove(this.root);
    this.bubble.parent?.remove(this.bubble);
    for (const d of this.drones) d.g.parent?.remove(d.g);
  }
}
