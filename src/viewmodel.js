// First-person rig: phone hand, weapon hand, boot; all animation is layered procedurally.
import * as THREE from 'three';
import { G, PAL, V3, clamp, lerp, damp, easeOut, easeIn, easeBack, smooth, rr, R, TAU } from './core.js';
import { toonMat } from './gfx.js';
import { Hand, GUNS, POSES, GRIP_M, STYLE, buildPhone, buildBoot } from './hands.js';
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3();
const bump = (t, a, b, c) => (t < a ? 0 : t < b ? smooth(a, b, t) : 1 - smooth(b, c, t));
export class ViewModel {
  constructor() {
    this.mR = toonMat({ id: 21, rim: 0.55, nofog: true });
    this.mG = toonMat({ id: 22, rim: 0.5, nofog: true });
    this.mL = toonMat({ id: 23, rim: 0.55, nofog: true });
    this.mP = toonMat({ id: 24, rim: 0.5, nofog: true });
    this.mB = toonMat({ id: 25, rim: 0.5, nofog: true });
    this.root = new THREE.Group();
    G.gfx.vmScene.add(this.root);
    this.t = 0;
    this.sx = this.sy = this.svx = this.svy = 0;
    this.rec = 0;
    this.recV = 0;
    this.recR = 0;
    this.kickT = -1;
    this.swap = 0;
    this.special = null;
    this.spT = -1;
    this.reloadT = -1;
    this.reloadD = 1;
    this.slide = 0;
    this.trig = 0;
    this.idleT = 4;
    this.idle = null;
    this.cylA = 0;
    this.cylT = 0;
    this.phoneBump = 0;
    this.dash = 0;
    this.land = 0;
    this.bob = 0;
    this.raise = 0;
    this.finT = -1;
    this.who = null;
  }
  setRunner(who) {
    if (this.who === who) return;
    this.who = who;
    this.root.clear();
    const S = STYLE[who];
    this.right = new THREE.Group();
    this.left = new THREE.Group();
    this.root.add(this.right, this.left);
    this.handR = new Hand(who, 1, this.mR);
    this.handR.root.matrixAutoUpdate = false;
    const m = GRIP_M.clone();
    m.scale(_v.set(S.scale, S.scale, S.scale));
    this.handR.root.matrix.copy(m);
    this.handR.pose(POSES.grip);
    this.gunG = new THREE.Group();
    this.right.add(this.gunG);
    this.gunG.add(this.handR.root);
    this.guns = {};
    for (const k of [G.run.gun.key, 'katana', 'tesla', 'boombox', 'hook']) {
      const g = GUNS[k](this.mG);
      g.visible = false;
      this.gunG.add(g);
      this.guns[k] = g;
    }
    this.cur = null;
    this.special = null;
    this.spT = -1;
    this.show(G.run.gun.key);
    this.handL = new Hand(who, -1, this.mL);
    this.phone = buildPhone(who, this.mP, G.phone.tex);
    this.left.add(this.phone);
    const h = this.handL.root;
    h.position.set(-0.012, -0.026, -0.031);
    h.rotation.set(0, 0, -1.02);
    this.handL.pose(POSES.phone);
    this.left.add(h); // the hand lies diagonally behind the phone
    this.boot = buildBoot(who, this.mB);
    this.boot.visible = false;
    this.root.add(this.boot);
  }
  show(k) {
    if (this.cur) this.guns[this.cur].visible = false;
    this.cur = k;
    this.guns[k].visible = true;
  }
  get gun() {
    return this.guns[this.cur];
  }
  fire(k) {
    this.recV += k * 9;
    this.recR += rr(-1, 1) * k * 0.5;
    this.trig = 1;
    this.cylT += TAU / 6;
    if (this.gun.userData.hammer) this.hamT = 1;
    this.boltT = 1;
    this.idleT = 5;
    this.idle = null;
  }
  reload(d) {
    this.reloadT = 0;
    this.reloadD = d;
    this.shellOut = false;
    this.idle = null;
  }
  cancelReload() {
    this.reloadT = -1;
  }
  kick() {
    this.kickT = 0;
    this.idle = null;
  }
  startSpecial(k) {
    this.special = k;
    this.spT = 0;
    this.show(k);
    this.idle = null;
  }
  endSpecial() {
    this.special = null;
    this.spT = -1;
    this.show(G.run.gun.key);
    this.raise = 0.7;
  }
  muzzleWorld(out, dist = 0.9) {
    const cam = G.gfx.vmCam;
    this.gunG.updateWorldMatrix(true, true);
    _v.copy(this.gun.userData.muzzle).applyMatrix4(this.gun.matrixWorld);
    this.muzzleVM = _w.copy(_v);
    const n = _v.project(cam);
    const c = G.gfx.cam;
    const th = Math.tan((c.fov * Math.PI) / 360);
    return out.set(n.x * th * G.gfx.aspect * dist, n.y * th * dist, -dist).applyMatrix4(c.matrixWorld);
  }
  update(dt, p, look) {
    this.t += dt;
    const t = this.t,
      asp = clamp(G.gfx.aspect / 1.6, 0.42, 1.12),
      red = G.opt.reduced ? 0.25 : 1;
    const portrait = G.gfx.aspect < 0.9;
    // sway spring from look motion
    for (let n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n, i = 0; i < n; i++) {
      // substepped springs stay stable through slow frames
      this.svx += (-look.x * 2.6 - this.sx * 130 - this.svx * 17) * h;
      this.svy += (-look.y * 2.6 - this.sy * 130 - this.svy * 17) * h;
      this.sx = clamp(this.sx + this.svx * h, -0.09, 0.09);
      this.sy = clamp(this.sy + this.svy * h, -0.07, 0.07);
      this.recV += (-this.rec * 420 - this.recV * 30) * h;
      this.rec += this.recV * h;
    }
    this.recR = damp(this.recR, 0, 14, dt);
    this.trig = damp(this.trig, 0, 12, dt);
    this.hamT = damp(this.hamT || 0, 0, 9, dt);
    this.boltT = damp(this.boltT || 0, 0, 24, dt);
    this.phoneBump = damp(this.phoneBump, 0, 7, dt);
    this.raise = damp(this.raise, 0, 9, dt);
    this.land = damp(this.land, 0, 10, dt);
    this.slide = damp(this.slide, p.sliding ? 1 : 0, 13, dt);
    this.dash = damp(this.dash, p.dashT > 0 ? 1 : 0, 16, dt);
    const sp = clamp(p.speedH / 8.5, 0, 1.2) * (p.grounded && !p.sliding ? 1 : 0);
    this.bobA = damp(this.bobA || 0, sp, 9, dt);
    this.bob += dt * (5 + p.speedH * 0.85);
    const bx = Math.sin(this.bob) * 0.0105 * this.bobA * red,
      by = -Math.abs(Math.cos(this.bob)) * 0.0125 * this.bobA * red;
    const br = Math.sin(t * 1.9) * 0.0022;
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT > 0.42) this.kickT = -1;
    }
    const kt = this.kickT,
      kk = kt < 0 ? 0 : kt < 0.09 ? easeOut(kt / 0.09) : kt < 0.17 ? 1 : 1 - smooth(0.17, 0.4, kt);
    // idle flourishes
    this.idleT -= dt;
    if (this.idleT <= 0 && !this.idle && this.reloadT < 0 && this.spT < 0 && p.speedH < 1.2) {
      this.idle = { k: R() < 0.5 ? 'phone' : 'spin', t: 0 };
      this.idleT = rr(4, 7);
    }
    let idP = 0,
      idS = 0;
    if (this.idle) {
      this.idle.t += dt;
      const u = this.idle.t / 1.3;
      if (u > 1 || p.speedH > 3) this.idle = null;
      else if (this.idle.k === 'phone') idP = bump(u, 0, 0.35, 1);
      else idS = u;
    }
    // --- right hand ---
    const R_ = this.right,
      special = this.special;
    let x = 0.15 * asp,
      y = -0.15,
      z = -0.385,
      rx = 0.045,
      ry = 0.075,
      rz = 0;
    if (portrait) {
      x = 0.095;
      y = -0.155;
      z = -0.46;
    }
    const g = G.run.gun.key;
    if (!special && g === 'shotgun') {
      y += 0.008;
      ry = 0.06;
    }
    if (!special && g === 'smg') {
      z += 0.015;
    }
    x += bx + this.sx * 0.55;
    y += by + br + this.sy * 0.5 - this.land * 0.035;
    rz += this.sx * 1.1;
    ry += this.sx * 0.9;
    rx += this.sy * 0.9;
    const rk = clamp(this.rec, -0.06, 0.5);
    z += rk * 0.16;
    rx += rk * 1.15;
    y += rk * 0.035;
    rz += this.recR * rk * 0.7;
    y -= kk * 0.055;
    x += kk * 0.035;
    rz -= kk * 0.3;
    rx -= kk * 0.12;
    rz += this.slide * 0.34;
    y += this.slide * 0.018;
    x -= this.slide * 0.018;
    z += this.dash * 0.05;
    rx += this.dash * 0.12;
    y -= this.raise * 0.2;
    rx -= this.raise * 1;
    if (idP) {
      y -= idP * 0.02;
    }
    if (idS && g === 'revolver') {
      rx += smooth(0, 1, idS) * TAU;
    } else if (idS) {
      rz += Math.sin(idS * Math.PI) * 0.5;
      x -= Math.sin(idS * Math.PI) * 0.02;
    }
    const U = this.gun.userData;
    let pose = this.trig > 0.4 ? POSES.pull : POSES.grip;
    if (!special) {
      if (U.cyl) {
        this.cylA = damp(this.cylA, this.cylT, 26, dt);
        U.cyl.rotation.z = -this.cylA;
        U.hammer.rotation.x = this.hamT * 0.7;
        U.swing.rotation.z = 0;
      }
      if (U.bolt) U.bolt.position.z = -0.02 + this.boltT * 0.035;
      if (U.mag) {
        U.mag.position.set(0, -0.012, 0.026);
        U.mag.visible = true;
      }
      if (U.barrel) {
        U.barrel.rotation.x = 0;
        for (const s of U.shells) {
          s.visible = true;
          s.position.z = 0.006;
        }
      }
      if (U.trigger) U.trigger.rotation.x = this.trig * 0.4;
      if (this.reloadT >= 0) {
        this.reloadT += dt;
        const u = this.reloadT / this.reloadD;
        if (u >= 1) this.reloadT = -1;
        else if (g === 'revolver') {
          const o = bump(u, 0.02, 0.16, 0.2) || 0;
          const sw = u < 0.72 ? smooth(0.04, 0.16, u) : 1 - smooth(0.74, 0.82, u);
          U.swing.rotation.z = sw * 1.55;
          U.swing.position.x = -0.012 - sw * 0.004;
          rz += sw * 0.62;
          rx += smooth(0.1, 0.24, u) * (1 - smooth(0.3, 0.42, u)) * 1.25;
          y += smooth(0.1, 0.24, u) * (1 - smooth(0.3, 0.42, u)) * 0.06;
          x -= sw * 0.035;
          rx -= smooth(0.42, 0.5, u) * (1 - smooth(0.7, 0.8, u)) * 0.35;
          rz -= bump(u, 0.74, 0.82, 0.97) * 0.55;
          ry += bump(u, 0.74, 0.82, 0.97) * 0.3;
          if (u > 0.2 && !this.shellOut) {
            this.shellOut = true;
            this.dump(6);
          }
          this.cylT += dt * (u > 0.5 && u < 0.75 ? 14 : 0);
          pose = u > 0.1 && u < 0.8 ? POSES.grip : pose;
        } else if (g === 'smg') {
          const out = smooth(0.08, 0.22, u),
            inn = smooth(0.46, 0.62, u);
          if (u < 0.34) {
            U.mag.position.y = -0.012 - out * 0.3;
            U.mag.position.z = 0.026 + out * 0.04;
          } else if (u < 0.46) U.mag.visible = false;
          else {
            U.mag.position.y = -0.012 - (1 - inn) * 0.22;
          }
          rz += bump(u, 0, 0.25, 0.75) * 0.55;
          rx += bump(u, 0.2, 0.45, 0.8) * 0.4;
          y += bump(u, 0.44, 0.62, 0.72) * 0.025;
          U.bolt.position.z = -0.02 + bump(u, 0.72, 0.84, 0.92) * 0.045;
          ry -= bump(u, 0.7, 0.84, 1) * 0.25;
          if (u > 0.3 && !this.shellOut) {
            this.shellOut = true;
            this.dump(1);
          }
        } else {
          const op = u < 0.62 ? smooth(0.03, 0.16, u) : 1 - smooth(0.66, 0.76, u);
          U.barrel.rotation.x = -op * 0.85;
          rx += op * 0.35;
          ry += op * 0.25;
          rz += op * 0.28;
          y += bump(u, 0.02, 0.14, 0.3) * 0.03;
          const sh = u < 0.24 ? smooth(0.14, 0.24, u) : 0;
          for (const s of U.shells) {
            s.position.z = 0.006 + sh * 0.12;
            s.visible = u < 0.22 || u > 0.5;
            if (u > 0.5 && u < 0.62) s.position.z = 0.006 + (1 - smooth(0.5, 0.6, u)) * 0.07;
          }
          if (u > 0.2 && !this.shellOut) {
            this.shellOut = true;
            this.dump(2);
          }
          rx -= bump(u, 0.66, 0.76, 0.95) * 0.5;
          y -= bump(u, 0.66, 0.78, 0.95) * 0.03;
        }
      }
    } else {
      this.spT += dt;
      const s = this.spT;
      pose = POSES.grip;
      if (special === 'katana') {
        pose = POSES.fist;
        const w = smooth(0, 0.07, s),
          c = smooth(0.07, 0.2, s),
          e = smooth(0.34, 0.5, s);
        x = lerp(0.25, 0.02, c) * asp;
        y = lerp(-0.13, -0.19, c);
        z = -0.44 - c * 0.05;
        rx = lerp(0.12, -0.16, c);
        ry = lerp(0.05, 0.42, c);
        rz = lerp(0.12, 0.62, c);
        y -= e * 0.25;
        {
          const K = this.gun,
            a = lerp(-0.25, -0.95, c),
            cs = Math.cos(a),
            sn = Math.sin(a);
          K.rotation.set(a, 0, lerp(-1.05, 0.55, c), 'ZXY');
          K.position.set(0, -0.05 - (-0.05 * cs - 0.034 * sn), 0.034 - (-0.05 * sn + 0.034 * cs));
        }
      } else {
        const e = 1 - smooth(0, 0.07, s);
        y -= e * 0.22;
        rx -= e * 0.9;
        if (special === 'boombox') {
          x = (portrait ? 0.06 : 0.11) * asp + this.sx * 0.4;
          y -= 0.055;
          z = -0.4 + rk * 0.14;
          ry = 0.16;
          rx += 0.06;
        }
        if (special === 'tesla') {
          z += 0.02;
        }
        if (special === 'hook') {
          U.head.visible = !G.player.hook;
          U.head.position.z = -0.17;
        }
        const q = smooth(0.42, 0.56, s);
        y -= q * 0.22;
        rx -= q * 0.8;
      }
    }
    R_.position.set(x, y, z);
    R_.rotation.set(rx, ry, rz, 'YXZ');
    this.handR.pose(pose, 1 - Math.exp(-22 * dt));
    // --- left hand and phone ---
    const L = this.left;
    let lx = -0.228 * asp,
      ly = -0.108,
      lz = -0.4,
      lrx = -0.1,
      lry = 0.2,
      lrz = 0.07;
    if (portrait) {
      lx = -0.158 * G.gfx.aspect;
      ly = -0.162;
      lz = -0.54;
      lry = 0.1;
    }
    // on touch screens, keep the phone clear of the thumb
    if (G.input.touch) {
      if (portrait) ly += 0.072;
      else {
        lx += 0.066 + clamp((820 - innerWidth) * 0.00024, 0, 0.05);
        ly += 0.03;
      }
    }
    lx += bx * 0.8 + this.sx * 0.4;
    ly += -by * 0.5 + by * 0.9 - br + this.sy * 0.4 - this.land * 0.03;
    lrz += this.sx * 0.8;
    lry += this.sx * 0.8;
    const pb = this.phoneBump;
    lz += pb * 0.035;
    ly += pb * 0.012;
    lrz -= pb * 0.05;
    const low = clamp((3 - G.clock) / 3) * (G.live ? 1 : 0);
    if (low > 0) {
      const f = G.clock < 1.6 ? 13 : 8;
      lx += Math.sin(t * f * 4.1) * 0.0016 * low * red;
      lrz += Math.sin(t * f * 3) * 0.012 * low * red;
      lz += low * 0.02;
    }
    ly -= kk * 0.02;
    lrz += kk * 0.16;
    lrz -= this.slide * 0.16;
    ly -= this.slide * 0.01;
    lz += this.dash * 0.03;
    if (idP) {
      lx += idP * 0.06;
      ly += idP * 0.035;
      lz += idP * 0.05;
      lry -= idP * 0.12;
    }
    if (this.reloadT >= 0) {
      const u = this.reloadT / this.reloadD;
      const q = bump(u, 0.05, 0.5, 0.95);
      ly -= q * 0.018;
      lrz -= q * 0.06;
      lx += q * 0.012;
    }
    if (special === 'katana') {
      const k = smooth(0, 0.1, this.spT) * (1 - smooth(0.34, 0.5, this.spT));
      if (!portrait) lx -= 0.03 * k;
      ly -= 0.03 * k;
    }
    // the clock is the health bar: whatever the hand does, its digits stay on screen
    const edge = Math.tan((G.gfx.vmCam.fov * Math.PI) / 360) * -lz,
      pad = portrait ? 0.04 : 0.052;
    lx = Math.max(lx, pad - edge * G.gfx.aspect);
    ly = Math.max(ly, pad - edge);
    L.position.set(lx, ly, lz);
    L.rotation.set(lrx, lry, lrz, 'YXZ');
    const f = this.handL.f;
    const tap = this.idle?.k === 'phone' ? Math.max(0, Math.sin(this.idle.t * 16)) * 0.5 : 0;
    this.handL.pose(POSES.phone, 0.3);
    this.handL.th[1].rotation.x += tap;
    for (let i = 0; i < 4; i++) f[i][2].rotation.x = POSES.phone.f[i][2] + Math.sin(t * 1.6 + i) * 0.035;
    // --- boot ---
    const B = this.boot;
    B.visible = kt >= 0;
    if (B.visible) {
      const e = kk;
      B.position.set(lerp(0.16, 0.012, e) * (portrait ? 0.6 : 1), lerp(-0.62, -0.125, e), lerp(-0.34, -0.8, e));
      B.rotation.set(lerp(-0.9, 0.2, e), lerp(-0.2, 0.1, e), lerp(0.3, -0.16, e), 'YXZ');
      B.scale.set(1.3, 1.02, 1.5);
    }
  }
  dump(n) {
    if (G.headless) return;
    const c = G.gfx.cam;
    const p = this.muzzleWorld(V3(), 0.7);
    const f = V3(0, 0, -1).applyQuaternion(c.quaternion),
      r = V3(1, 0, 0).applyQuaternion(c.quaternion);
    p.addScaledVector(f, -0.15);
    for (let i = 0; i < n; i++)
      G.fx.casing(
        p.x + rr(-0.03, 0.03),
        p.y,
        p.z + rr(-0.03, 0.03),
        G.player.vx * 0.6 + r.x * rr(-0.6, 1) + rr(-0.4, 0.4),
        rr(0.2, 1.4),
        G.player.vz * 0.6 + r.z * rr(-0.6, 1) + rr(-0.4, 0.4),
        G.run.key === 'brick',
      );
    G.audio.play('casings', { v: 0.5 });
  }
}
