// The green room: title scene, cutout target practice and the four intro shots.
import * as THREE from 'three';
import { G, PAL, V3, clamp, lerp, damp, smooth, easeOut, rr, R, TAU } from './core.js';
import { setLights, mkLight, shared } from './gfx.js';
import { GB, M, P } from './geom.js';
import { A } from './atlas.js';
import { applySet } from './rooms.js';
import { Bust, tube } from './bust.js';
const INK = 0x1c1630,
  HP = Math.PI / 2;
const _v = V3(),
  _w = V3();
const BZ = -3.3,
  CZ = -2.55,
  D0 = 1.22;
export class GreenRoom {
  constructor() {
    this.clock = 10;
    this.on = false;
    this.t = 0;
    this.busts = {};
    this.i = -1;
    this.vmOn = false;
    this.gunT = 0;
    this.look = { x: 0, y: 0 };
    this.root = new THREE.Group();
    G.gfx.scene.add(this.root);
    this.root.visible = false;
    this.build();
    this.setRunner(G.run.key);
  }
  build() {
    const g = new GB(),
      s = new GB(),
      W = 3.7,
      H = 2.85,
      Z = 2.6;
    const wall = 0x2b2553,
      tile = 0x18545a;
    // shell with a real hole for the window
    const wx0 = -1.35,
      wx1 = 1.3,
      wy0 = 1.02,
      wy1 = 2.36;
    const back = (x0, x1, y0, y1, c, o) => g.box((x0 + x1) / 2, (y0 + y1) / 2, BZ - 0.1, x1 - x0, y1 - y0, 0.2, c, o);
    for (const [x0, x1] of [
      [-W, wx0],
      [wx1, W],
    ]) {
      back(x0, x1, 1.15, H, wall, { p: 6, a: 2 });
      back(x0, x1, 0, 1.15, tile, { p: 1, g: 0.4 });
    }
    back(wx0, wx1, 0, wy0, tile, { p: 1, g: 0.4 });
    back(wx0, wx1, wy1, H, wall, { p: 6, a: 2 });
    for (const q of [-1, 1]) {
      g.box(q * (W + 0.1), 0.575, (BZ + Z) / 2, 0.2, 1.15, Z - BZ, tile, { p: 1, g: 0.4 });
      g.box(q * (W + 0.1), 2, (BZ + Z) / 2, 0.2, 1.7, Z - BZ, wall, { p: 6, a: 2 });
      g.box(q * W, 1.17, (BZ + Z) / 2, 0.07, 0.06, Z - BZ, PAL.mag, { e: 0.8 });
    }
    g.box(wx0 / 2 - W / 2, 1.17, BZ + 0.02, W + wx0, 0.06, 0.06, PAL.mag, { e: 0.8 });
    g.box(wx1 / 2 + W / 2, 1.17, BZ + 0.02, W - wx1, 0.06, 0.06, PAL.mag, { e: 0.8 });
    g.box(0, -0.05, (BZ + Z) / 2, W * 2, 0.1, Z - BZ, 0x352c61, { p: 3, a: 2, g: 0.75 });
    g.box(0, H + 0.05, (BZ + Z) / 2, W * 2, 0.1, Z - BZ, 0x1a1336, { p: 16 });
    // window frame, bars, sill
    for (const y of [wy0, wy1]) g.box((wx0 + wx1) / 2, y, BZ + 0.02, wx1 - wx0 + 0.2, 0.1, 0.3, 0x7f78c8, { g: 0.5 });
    for (const x of [wx0, wx1]) g.box(x, (wy0 + wy1) / 2, BZ + 0.02, 0.1, wy1 - wy0, 0.3, 0x7f78c8, { g: 0.5 });
    for (let i = 1; i < 7; i++)
      g.cyl(lerp(wx0, wx1, i / 7), (wy0 + wy1) / 2, BZ + 0.06, 0.021, wy1 - wy0, INK, { seg: 7 });
    g.box((wx0 + wx1) / 2, 1.72, BZ + 0.06, wx1 - wx0, 0.045, 0.045, INK);
    g.cbox(-0.95, 1.14, BZ + 0.16, 0.13, 0.15, 0.13, 0.02, 0xcfc7e6);
    g.cyl(0.75, 1.17, BZ + 0.16, 0.05, 0.2, PAL.mag, { seg: 10, g: 0.7, e: 0.2 });
    // left: monitor stack, on-air sign, pipes
    for (const [x, y, w, h, k, r] of [
      [-3, 0.42, 0.95, 0.74, 3, 0.35],
      [-2.92, 1.14, 0.8, 0.62, 6, 0.3],
      [-3.05, 1.72, 0.6, 0.46, 1, 0.42],
    ]) {
      g.push(M(x, y, BZ + 0.5, 0, r, 0));
      g.cbox(0, 0, 0, w, h, 0.6, 0.06, 0xcfc7e6, { g: 0.3 });
      g.box(0, 0, 0.29, w * 0.84, h * 0.78, 0.04, INK);
      s.push(M(x, y, BZ + 0.5, 0, r, 0));
      s.add(P.plane(), M(0, 0, 0.316, 0, 0, 0, w * 0.76, h * 0.7, 1), 0xffffff, {
        e: 0.85,
        p: 2,
        a: k * 0.13,
        uv: A['scr' + k],
      });
      s.pop();
      g.pop();
    }
    s.add(P.plane(), M(-2.15, 2.12, BZ + 0.04, 0, 0, 0, 1.05, 0.42, 1), 0xffffff, {
      e: 1,
      p: 1,
      a: 0.3,
      uv: A.n_onair,
    });
    g.box(-2.15, 2.12, BZ + 0.015, 1.16, 0.52, 0.04, INK);
    for (let i = 0; i < 3; i++)
      g.cyl(-W + 0.16 + i * 0.15, H / 2, BZ + 0.16, 0.05, H, [0x7a4d7c, 0x3d5c86, 0x8d4a5c][i], { seg: 8, g: 0.4 });
    s.add(P.plane(), M(-1.86, 1.52, BZ + 0.03, 0, 0, 0.05, 0.56, 0.78, 1), 0xffffff, { e: 0.15, uv: A.poster2 });
    s.add(P.plane(), M(0.02, 1.72, BZ + 0.24, 0, 0, -0.33, 3.15, 0.24, 1), 0xffffff, { e: 0.15, uv: A.tape });
    // right: dressing mirror ringed with bulbs, couch, lockers, posters
    g.push(M(2.55, 0, BZ + 0.02));
    g.cbox(0, 1.66, 0.06, 1.75, 1.22, 0.12, 0.04, 0xb0245f, { g: 0.5 });
    g.box(0, 1.66, 0.125, 1.42, 0.92, 0.02, 0x9fd8e4, { g: 0.92 });
    for (let i = 0; i < 7; i++)
      for (const y of [1.12, 2.2]) g.sph(-0.78 + i * 0.26, y, 0.14, 0.042, 0xfff0c8, { e: 1, sa: 8, sb: 6 });
    for (const x of [-0.8, 0.8])
      for (let i = 1; i < 4; i++) g.sph(x, 1.12 + i * 0.27, 0.14, 0.042, 0xfff0c8, { e: 1, sa: 8, sb: 6 });
    g.cbox(0, 0.84, 0.3, 1.9, 0.08, 0.62, 0.02, 0x7f78c8, { g: 0.6 });
    for (const [x, h, c] of [
      [-0.6, 0.2, PAL.mag],
      [-0.42, 0.14, PAL.teal],
      [0.3, 0.24, PAL.white],
      [0.5, 0.12, 0xe9833a],
    ])
      g.cyl(x, 0.88 + h / 2, 0.32, 0.04, h, c, { seg: 9, g: 0.6 });
    g.pop();
    g.push(M(W - 0.52, 0, -0.7, 0, -HP, 0));
    g.cbox(0, 0.28, 0, 2.2, 0.34, 0.86, 0.1, 0x9c2360, { g: 0.2 });
    g.cbox(0, 0.66, -0.34, 2.2, 0.72, 0.26, 0.1, 0x9c2360, { g: 0.2 });
    for (const q of [-1, 1]) {
      g.cbox(q * 1.12, 0.46, 0, 0.24, 0.6, 0.9, 0.09, 0x7d1a4d, { g: 0.2 });
      g.cbox(q * 0.53, 0.5, 0.04, 0.98, 0.18, 0.7, 0.07, PAL.mag, { g: 0.2 });
    }
    g.pop();
    s.add(P.plane(), M(W - 0.02, 1.95, 0.2, 0, -HP, -0.04, 0.7, 0.98, 1), 0xffffff, { e: 0.15, uv: A.poster5 });
    s.add(P.plane(), M(-W + 0.02, 1.9, -1.5, 0, HP, 0.04, 0.75, 1.05, 1), 0xffffff, { e: 0.15, uv: A.poster0 });
    // ceiling lamp, cables, stains, light pool
    g.cyl(-0.1, H - 0.35, -1.7, 0.012, 0.7, INK, { seg: 5 });
    g.add(P.cone(14), M(-0.1, H - 0.72, -1.7, 0, 0, 0, 0.56, 0.24, 0.56), PAL.teal, { g: 0.5 });
    g.sph(-0.1, H - 0.84, -1.7, 0.075, 0xfff0d0, { e: 1 });
    for (let i = 0; i < 4; i++)
      g.add(
        tube(
          [
            V3(-3.5 + i * 0.5, H - 0.04, BZ + 0.1),
            V3(-2.4 + i * 0.7, H - 0.42 - i * 0.07, BZ + 0.3),
            V3(-1 + i, H - 0.3, BZ + 0.25),
            V3(0.4 + i, H - 0.03, BZ + 0.12),
          ],
          [0.022, 0.022, 0.022],
          { seg: 5, n: 14 },
        ),
        M(),
        [INK, PAL.mag, PAL.teal, 0x7a4d7c][i],
      );
    for (const [x, z, r, a] of [
      [-0.7, -1.2, 1.1, 0.3],
      [1.6, -2.3, 0.8, 1.4],
      [-2, -0.4, 0.9, 2.2],
    ])
      s.add(P.plane(), M(x, 0.004, z, -HP, 0, a, r, r, 1), 0x6a5aa8, { uv: A.splat0 || A.splat });
    g.cbox(-1.75, 0.22, -2.55, 0.62, 0.44, 0.5, 0.03, 0x8d633c);
    g.cbox(-1.72, 0.52, -2.58, 0.5, 0.16, 0.4, 0.02, 0xb98a5a, { ry: 0.2 });
    this.room = new THREE.Mesh(g.build(), G.world.mSolid);
    this.signs = new THREE.Mesh(s.build(), G.world.mSign);
    for (const m of [this.room, this.signs]) {
      m.geometry._keep = true;
      this.root.add(m);
    }
    const gl = new GB();
    gl.add(P.plane(), M((wx0 + wx1) / 2, (wy0 + wy1) / 2, BZ - 0.02, 0, 0, 0, wx1 - wx0, wy1 - wy0, 1), 0x6fb4e6, {});
    const G1 = new THREE.Mesh(gl.build(), G.world.mRain);
    G1.renderOrder = 5;
    this.root.add(G1);
    const sh = new GB();
    for (const [x, r] of [
      [-0.1, 0],
      [-0.1, HP],
    ])
      sh.add(P.plane(), M(x, H / 2 - 0.45, -1.7, 0, r, 0, 1.5, 2, 1), 0xb8907a, {});
    const G2 = new THREE.Mesh(sh.build(), G.world.mShaft);
    G2.renderOrder = 6;
    this.root.add(G2);
    this.lights = [
      mkLight(-0.1, 1.95, -1.7, 3.2, 0xffd8b8, 0.75),
      mkLight(2.5, 1.7, -2.6, 2.8, 0xffb890, 0.9),
      mkLight(-2.4, 1.9, -2.6, 3, PAL.mag, 1),
      mkLight(0, 1.7, -3, 2.6, 0x5fd8ff, 0.8),
      mkLight(-3, 0.9, -2, 2.4, PAL.teal, 0.8),
      mkLight(1.3, 1.9, 0.6, 1.4, PAL.mag, 0.55),
      mkLight(-0.5, 1.2, 1.1, 1.3, 0x6ff7ea, 0.45),
    ];
  }
  show() {
    if (this.on) return;
    this.on = true;
    this.root.visible = true;
    this.i = -1;
    this.t = 0;
    const w = G.world;
    w.clear();
    G.fx.clear();
    this.setMood();
    const H = 2.85;
    w.addBox(-4, -0.4, -3.6, 4, 0, 3, { kind: 'floor', surf: 'floor' });
    w.addBox(-4, 0, -3.6, 4, 1.02, BZ);
    w.addBox(-4, 2.36, -3.6, 4, H, BZ);
    w.addBox(-4, 1.02, -3.6, -1.35, 2.36, BZ);
    w.addBox(1.3, 1.02, -3.6, 4, 2.36, BZ);
    w.addBox(-4, 0, -3.6, -3.7, H, 3);
    w.addBox(3.7, 0, -3.6, 4, H, 3);
    w.addBox(-4, H, -3.6, 4, H + 0.2, 3);
    this.cut = null;
    this.cutT = 0;
    this.setRunner(G.run.key);
  }
  hide() {
    if (!this.on) return;
    this.on = false;
    this.root.visible = false;
    for (const k in this.busts) this.busts[k].root.visible = false;
    this.vmOn = false;
    G.vm.root.position.set(0, 0, 0);
    G.vm.left.visible = true;
    G.vm.endSpecial();
    G.world.clear();
    G.fx.clear();
  }
  setMood() {
    if (!this.on) return;
    const k = ['lobby', 'arcade', 'servers', 'roof'].includes(G.opt.set) ? G.opt.set : 'lobby';
    applySet(k, { fogD: 0.03, fogH: 0, rev: 'small' });
    G.rain = false;
    shared.uKeyDir.value.set(-0.55, 0.62, 0.62).normalize();
  }
  setRunner(k) {
    if (!this.busts[k]) {
      const b = (this.busts[k] = new Bust(k));
      G.gfx.scene.add(b.root);
      b.onPop = () => G.state === 'title' && this.on && G.audio.play('hit', { v: 0.25 });
    }
    for (const q in this.busts) this.busts[q].root.visible = this.on && q === k;
    this.b = this.busts[k];
    this.clock = G.run.cap;
    this.lay = 0;
  }
  // the bust and cutout are placed by where they must land on screen, so every aspect ratio frames them
  layout() {
    const a = G.gfx.aspect;
    if (this.lay === a) return;
    this.lay = a;
    const P_ = a < 1;
    const fov = (this.fov = P_ ? 50 : 40),
      th = Math.tan((fov * Math.PI) / 360);
    const S = { rico: 1.3, jinx: 1.36, brick: 1.16 }[this.b.who];
    const d = P_ ? 1.95 : D0;
    const nx = P_ ? 0.3 : a < 1.45 ? 0.5 : 0.47,
      ny = P_ ? -0.1 : 0.22;
    const x = nx * th * a * d,
      y = 1.5 + ny * th * d;
    this.b.root.position.set(x, y - 0.15 * S, 1.55 - d);
    this.b.root.scale.setScalar(S);
    this.b.root.rotation.y = -0.16 - nx * 0.3;
    const A_ = this.b.arm;
    const br = this.b.who === 'brick';
    A_.scale.setScalar(br ? 1.2 : 1.12);
    A_.position.set(br ? -0.285 : -0.212, br ? -0.03 : -0.012, br ? 0.25 : 0.2);
    this.b.armY = 0.1;
    this.b.wire();
    const cx = (P_ ? -0.5 : -0.1) * th * a * (1.55 - CZ);
    if (this.cut && G.world.breakProp && this.cut.x !== cx) {
      this.cut.alive = false;
      G.world.clearProps?.();
    }
    this.cx = cx;
    if (!this.cut) this.spawnCut();
  }
  spawnCut() {
    this.cut = G.world.addProp('cutout', this.cx, 0, CZ, 0.12);
  }
  hintPos() {
    if (!this.on || G.state !== 'title') return null;
    const c = G.gfx.cam;
    _v.set(this.cx, G.gfx.aspect < 1 ? 0.62 : 1.98, CZ).project(c);
    return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight };
  }
  click(px, py) {
    if (!this.on || !this.cut) return;
    if (this.gunT > 1.5 - G.gunStats.rate) return;
    const c = G.gfx.cam;
    _v.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(c);
    const o = c.position,
      d = _v.sub(o).normalize().clone();
    if (this.gunT <= 0) {
      G.vm.raise = 0.25;
    }
    this.gunT = 1.5;
    this.aimX = (px / innerWidth) * 2 - 1;
    this.vmOn = true;
    this.poseVM(0.016);
    const g = G.gunStats,
      mz = G.vm.muzzleWorld(V3(), 0.5);
    const h = G.world.ray(o.x, o.y, o.z, d.x, d.y, d.z, 30);
    const n = g.pellets > 1 ? 7 : 1;
    for (let i = 0; i < n; i++) {
      const e = d.clone();
      if (n > 1) {
        e.x += rr(-0.035, 0.035);
        e.y += rr(-0.035, 0.035);
        e.normalize();
      }
      const q = i ? G.world.ray(o.x, o.y, o.z, e.x, e.y, e.z, 30) : h;
      const t = q ? q.t : 30,
        b = V3(o.x + e.x * t, o.y + e.y * t, o.z + e.z * t);
      G.fx.tracer(mz, b, 0.008, 0xffd9a8, 0.06);
      if (!q) {
        if (!i) G.audio.at('glass', b.x, b.y, b.z, 0.4);
        continue;
      }
      G.fx.decal('hole' + ((R() * 3) | 0), b.x, b.y, b.z, q.nx, q.ny, q.nz, q.c.kind === 'prop' ? 0.1 : 0.15);
      G.fx.sparks(b.x, b.y, b.z, 4, 0xffd9a0, 4);
      if (q.c.kind === 'prop') {
        const it = q.c.ref;
        if (!i && b.y > 1.42) {
          G.fx.word('BAM!', b.x + 0.25, b.y + 0.1, b.z + 0.1, 0.55);
          it.hp -= 30;
        }
        G.world.hurtProp(it, n > 1 ? 9 : 30, b.x, b.y, b.z, { x: e.x, y: e.y, z: e.z });
        if (!it.alive) {
          this.cut = null;
          this.cutT = 1.4;
        }
      } else if (!i && R() < 0.5) G.audio.at('ricochet', b.x, b.y, b.z, 0.4);
    }
    G.fx.sprite({
      tex: g.key === 'smg' ? 'mz1' : 'mz0',
      x: mz.x + d.x * 0.05,
      y: mz.y + d.y * 0.05,
      z: mz.z + d.z * 0.05,
      size: 0.15,
      rot: R() * TAU,
      life: 0.05,
      pool: 'top',
    });
    G.fx.glow(mz.x, mz.y, mz.z, 0.2, 0xffb070, 0.06, 0.5);
    G.fx.light(mz.x + d.x * 1.6, mz.y + d.y * 1.6, mz.z + d.z * 1.6, 1.7, 0xffb070, 0.07);
    G.audio.gun(g.key);
    G.vm.fire(g.recoil);
    this.jolt = 1;
  }
  poseVM(dt) {
    const v = G.vm;
    v.update(Math.max(dt, 1e-4), IDLE_P, { x: 0, y: 0 });
    v.left.visible = false;
    const k = smooth(0, 0.3, this.gunT);
    const asp = clamp(G.gfx.aspect / 1.6, 0.42, 1.12);
    v.right.position.x += clamp((this.aimX || 0) * 0.16, -0.16, 0.03) * asp - 0.15 * asp;
    v.right.position.y += -0.015 - (1 - k) * 0.3;
    v.right.rotation.y -= (this.aimX || 0) * 0.5 - 0.02;
    v.root.updateMatrixWorld(true);
  }
  shot(i) {
    this.i = i;
    this.st = 0;
  }
  update(dt) {
    if (!this.on) return;
    this.t += dt;
    const t = this.t,
      c = G.gfx.cam;
    this.layout();
    this.clock = G.run.cap;
    const b = this.b;
    if (!this.cut && (this.cutT -= dt) <= 0) this.spawnCut();
    const cur = G.input?.cursor;
    const mx = cur ? clamp((cur.x / innerWidth) * 2 - 1, -1, 1) : 0,
      my = cur ? clamp((cur.y / innerHeight) * 2 - 1, -1, 1) : 0;
    this.look.x = my * 0.07;
    this.look.y = (mx - 0.5) * 0.2 + 0.1;
    b.update(dt, this.i < 0 ? this.look : { x: 0, y: 0.05 });
    this.jolt = damp(this.jolt || 0, 0, 9, dt);
    if (this.i < 0) {
      const red = G.opt.reduced ? 0 : 1;
      c.position.set(
        Math.sin(t * 0.31) * 0.012 * red + mx * 0.018 * red,
        1.5 + Math.sin(t * 0.43) * 0.006 * red - this.jolt * 0.006,
        1.55,
      );
      c.rotation.set(-my * 0.006 * red + this.jolt * 0.012, 0, Math.sin(t * 0.27) * 0.003 * red);
      c.fov = this.fov;
    } else {
      this.st += dt;
      const u = easeOut(clamp(this.st / 1.9)),
        S = b.root.scale.x,
        r = b.root.position;
      const face = _v.set(r.x, r.y + 0.13 * S, r.z + 0.05),
        pa = G.gfx.aspect < 1 ? 1.35 : 1;
      if (this.i === 0) {
        c.position.set(lerp(-1.25, -0.75, u), lerp(1.72, 1.62, u), 1.75);
        c.lookAt(lerp(-0.15, 0.3, u), 1.62, -1.6);
        c.fov = pa > 1 ? 58 : 42;
      } else if (this.i === 1) {
        b.phone.getWorldPosition(_w);
        c.position.set(_w.x + lerp(0.05, -0.03, u), _w.y + 0.015, _w.z + lerp(0.5, 0.37, u) * pa);
        c.lookAt(_w.x + 0.015, _w.y, _w.z);
        c.fov = 38;
      } else if (this.i === 2) {
        c.position.set(face.x - lerp(0.3, 0.16, u), face.y + 0.01, face.z + lerp(0.72, 0.56, u) * pa);
        c.lookAt(face.x + 0.01, face.y - 0.01, face.z);
        c.fov = 36;
      } else {
        c.position.set(face.x - lerp(0.15, 0.32, u), face.y - 0.3, face.z + lerp(0.8, 1.0, u) * pa);
        c.lookAt(face.x - 0.06, face.y - 0.05, face.z);
        c.fov = 46;
      }
    }
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    if (this.gunT > 0) {
      this.gunT -= dt;
      this.poseVM(dt);
      if (this.gunT <= 0) this.vmOn = false;
    }
    for (const L of this.lights) if (L.r === 3) L.k = Math.sin(t * 31) * Math.sin(t * 1.7) > 0.82 ? 0.35 : 1;
    setLights(this.lights, c.position);
    // a glint runs across the shades; bulbs and signs glow
    if (b.who === 'rico' && b.chk < 0.1) {
      const q = (t % 4.2) / 0.5;
      if (q < 1) {
        _w.set(lerp(-0.08, 0.09, q), 0.14, 0.13).applyMatrix4(b.head.matrixWorld);
        G.fx.quad('star', _w.x, _w.y, _w.z, 0.085 * Math.sin(q * Math.PI), 1, 1, 1, 1, 'top', q * 1.5);
      }
    }
    const f = G.fx;
    f.quad('glow', -2.15, 2.12, BZ + 0.2, 1.7, 1, 0.2, 0.45, 0.35, 'add');
    f.quad('glow', -0.1, 2.01, -1.68, 0.8, 1, 0.85, 0.6, 0.5, 'add');
    f.shadow(this.cx, 0, CZ, 0.45, 0.5);
  }
}
const IDLE_P = { speedH: 0, grounded: true, sliding: false, dashT: 0 };
