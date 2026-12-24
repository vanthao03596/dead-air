// Movement, shooting, kicks, specials, Focus and the body the clock keeps alive.
import * as THREE from 'three';
import {
  G,
  PAL,
  clamp,
  lerp,
  damp,
  rr,
  R,
  V3,
  TAU,
  wrapPi,
  IFRAME,
  SPECIALS,
  SPECIAL_KEYS,
  smooth,
  LOSS,
} from './core.js';
import { segDist } from './enemies.js';
import { setTimeout0 } from './fx.js';
const _f = V3(),
  _r = V3(),
  _a = V3(),
  _b = V3(),
  _m = V3(),
  _d = V3();
export class Player {
  constructor() {
    this.reset(0, 0, 0);
  }
  reset(x, z, yaw, y = 0) {
    const run = G.run || { gun: { mag: 6 } };
    Object.assign(this, {
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      r: 0.33,
      h: 1.75,
      yaw,
      pitch: 0,
      alive: true,
      grounded: true,
      coyote: 0,
      jumpB: 0,
      slideB: 0,
      sliding: false,
      slideT: 0,
      slideCd: 0,
      dashT: 0,
      dashN: run.dashes || 1,
      dashCd: 0,
      kickCd: 0,
      kickT: -1,
      eye: 1.6,
      iframe: 0,
      ammo: run.gun.mag,
      reloadT: -1,
      fireCd: 0,
      spCd: {},
      spBusy: 0,
      focusT: 0,
      focusCd: 0,
      safe: { x, y, z },
      safeT: 0,
      speedH: 0,
      hook: null,
      lunge: null,
      hold: 0,
      mantle: null,
      punch: 0,
      punchV: 0,
      roll: 0,
      sp: 0,
      falls: 0,
      hitN: 0,
      fallT: 0,
      stepD: 0,
      dead: 0,
      fx: -Math.sin(yaw),
      fz: -Math.cos(yaw),
      combo3: 0,
      pitQ: 0,
      lastJump: 0,
    });
    for (const k of SPECIAL_KEYS) this.spCd[k] = 0;
    this.special ??= G.save?.special || 'katana';
  }
  get gun() {
    return G.gunStats;
  }
  hurt(n, sx, sy, sz, src) {
    if (!this.alive || this.iframe > 0 || !G.live || G.god) return false;
    this.iframe = IFRAME;
    this.dmgLog = (this.dmgLog || 0) + 1;
    G.ep.loss(n, this.x + (sx - this.x) * 0.25, this.y + 1.5, this.z + (sz - this.z) * 0.25);
    const a = wrapPi(Math.atan2(-(sx - this.x), -(sz - this.z)) - this.yaw);
    G.hud.hurtFrom(a);
    this.punchV += (n > 1 ? 4.2 : 2.4) * (G.opt.reduced ? 0.2 : 1);
    this.roll += Math.sin(a) * -0.05;
    G.fx.shake(n > 1 ? 0.6 : 0.32);
    G.audio.play('hurt', { v: n > 1 ? 1 : 0.7 });
    return true;
  }
  push(x, y, z) {
    this.vx += x;
    this.vy = Math.max(this.vy, y);
    this.vz += z;
    this.grounded = false;
  }
  segHit(a, b, r) {
    // segment against a capsule-ish box around the player
    const h = this.h,
      x0 = this.x - 0.3 - r,
      x1 = this.x + 0.3 + r,
      y0 = this.y + 0.02,
      y1 = this.y + h + r,
      z0 = this.z - 0.3 - r,
      z1 = this.z + 0.3 + r;
    let t0 = 0,
      t1 = 1;
    for (const [o, d, l, m] of [
      [a.x, b.x - a.x, x0, x1],
      [a.y, b.y - a.y, y0, y1],
      [a.z, b.z - a.z, z0, z1],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (o < l || o > m) return false;
        continue;
      }
      const p = (l - o) / d,
        q = (m - o) / d;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
    }
    return t0 <= t1;
  }
  update(dt, wdt, inp) {
    // dt: player time, wdt: world time
    const w = G.world,
      run = G.run;
    this.iframe = Math.max(0, this.iframe - wdt);
    this.dashCdT = 0;
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    this.fx = -sy;
    this.fz = -cy;
    let ix = inp.mx,
      iz = inp.mz;
    const il = Math.hypot(ix, iz);
    if (il > 1) {
      ix /= il;
      iz /= il;
    }
    let wx = this.fx * iz + cy * ix,
      wz = this.fz * iz - sy * ix;
    if (inp.world) {
      wx = inp.world.x;
      wz = inp.world.z;
    }
    const wl = Math.hypot(wx, wz);
    if (inp.jump) this.jumpB = 0.14;
    else this.jumpB -= dt;
    if (inp.slide) this.slideB = 0.2;
    else this.slideB -= dt;
    this.coyote = this.grounded ? 0.11 : this.coyote - dt;
    this.slideCd -= dt;
    if (this.dashN < run.dashes) {
      this.dashCd -= dt * (G.perk('espresso') ? 1.4 : 1);
      if (this.dashCd <= 0) {
        this.dashN++;
        this.dashCd = run.dashCd;
      }
    }
    if (!this.alive) {
      this.dead += dt;
      this.vy -= 20 * dt;
      const q = w.move(this, this.vx * dt, this.vy * dt, this.vz * dt, { player: true });
      if (q.ground) {
        this.vy = 0;
        this.vx *= 0.9;
        this.vz *= 0.9;
      }
      this.eye = damp(this.eye, 0.35, 6, dt);
      this.roll = damp(this.roll, 0.9, 4, dt);
      return;
    }
    // dash
    if (inp.dash && this.dashN > 0 && this.dashT <= 0 && !this.mantle) {
      this.dashN--;
      if (this.dashN === run.dashes - 1) this.dashCd = run.dashCd;
      let dx = wx,
        dz = wz;
      if (wl < 0.1) {
        dx = this.fx;
        dz = this.fz;
      }
      const l = Math.hypot(dx, dz) || 1;
      this.dashT = 0.17;
      this.ddx = dx / l;
      this.ddz = dz / l;
      this.dashV = 21 + (run.speed - 8) * 1.2;
      this.iframe = Math.max(this.iframe, 0.12);
      this.vy = Math.max(this.vy * 0.2, 0);
      G.audio.play('dash');
      this.sliding = false;
      G.stats.dashes++;
    }
    // slide
    if (this.slideB > 0 && this.grounded && !this.sliding && this.slideCd <= 0 && (this.speedH > 2.5 || wl > 0.1)) {
      this.sliding = true;
      this.slideB = 0;
      this.slideT = 0.72;
      const l = this.speedH > 1 ? this.speedH : 1;
      const dx = this.speedH > 1 ? this.vx / l : wl > 0.1 ? wx / wl : this.fx,
        dz = this.speedH > 1 ? this.vz / l : wl > 0.1 ? wz / wl : this.fz;
      const v = Math.max(this.speedH, run.speed * 1.32);
      this.vx = dx * v;
      this.vz = dz * v;
      this.dashT = 0;
      G.audio.play('slide');
      G.stats.slides++;
    }
    if (this.sliding) {
      this.slideT -= dt;
      const k = Math.exp(-0.85 * dt);
      this.vx *= k;
      this.vz *= k;
      if (wl > 0.1) {
        const v = Math.hypot(this.vx, this.vz);
        this.vx = damp(this.vx, (wx / wl) * v, 1.6, dt);
        this.vz = damp(this.vz, (wz / wl) * v, 1.6, dt);
      }
      const under = w.overlaps(this.x, this.y + 0.1, this.z, this.r, 1.6, true);
      const las = this.underLaser();
      if (
        ((this.slideT <= 0 && !inp.slideHold) ||
          this.slideT < -0.35 ||
          this.speedH < 3.4 ||
          (!this.grounded && this.coyote < 0)) &&
        !under &&
        !las
      ) {
        this.sliding = false;
        this.slideCd = 0.18;
      }
      if (R() < dt * 26 && !G.headless)
        G.fx.bit('puff', this.x + rr(-0.2, 0.2), this.y + 0.05, this.z + rr(-0.2, 0.2), 0, 0.5, 0, 0.14, 0xb7a9d8, {
          life: 0.3,
          gr: 0,
          grow: 1,
        });
    }
    this.h = this.sliding ? 0.85 : 1.75;
    this.eye = damp(this.eye, this.sliding ? 0.72 : 1.6, 17, dt);
    if (this.mantle) {
      const m = this.mantle;
      m.t += dt / 0.2;
      const u = Math.min(1, m.t);
      this.y = lerp(m.y0, m.y1, smooth(0, 0.75, u));
      const q = smooth(0.35, 1, u);
      this.x = lerp(m.x0, m.x1, q);
      this.z = lerp(m.z0, m.z1, q);
      if (u >= 1) {
        this.mantle = null;
        this.vx = m.dx * run.speed * 0.8;
        this.vz = m.dz * run.speed * 0.8;
        this.vy = 0;
        this.grounded = true;
      }
      this.speedH = 3;
      return;
    }
    if (this.hook?.zip) {
      const e = this.hook.e;
      const tx = this.hook.x,
        ty = this.hook.y,
        tz = this.hook.z;
      const dx = tx - this.x,
        dy = ty - (this.y + 0.9),
        dz = tz - this.z,
        l = Math.hypot(dx, dy, dz);
      this.hook.t += dt;
      const v = 25;
      this.vx = (dx / l) * v;
      this.vy = (dy / l) * v;
      this.vz = (dz / l) * v;
      const r = w.move(this, this.vx * dt, this.vy * dt, this.vz * dt, { player: true, step: 0.5 });
      this.speedH = Math.hypot(this.vx, this.vz);
      if (l < 1.7 || this.hook.t > 0.9 || ((r.hx || r.hz) && this.hook.t > 0.1)) {
        this.hook = null;
        this.vx *= 0.42;
        this.vz *= 0.42;
        this.vy = Math.min(4, Math.max(this.vy * 0.3, 1.5));
        if (inp.jump || this.jumpB > 0) this.vy = 7;
      }
      return;
    }
    if (this.lunge) {
      const L = this.lunge;
      L.t -= dt;
      this.vx = L.dx * L.v;
      this.vz = L.dz * L.v;
      this.vy = L.dy * L.v * 0.5;
      if (L.t <= 0) {
        this.lunge = null;
        this.vx *= 0.35;
        this.vz *= 0.35;
      }
    } else if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.ddx * this.dashV;
      this.vz = this.ddz * this.dashV;
      this.vy = 0;
      if (this.dashT <= 0) {
        this.vx = this.ddx * run.speed * 1.12;
        this.vz = this.ddz * run.speed * 1.12;
      }
    } else if (!this.sliding) {
      const sp = run.speed;
      const tx = wx * sp,
        tz = wz * sp;
      const ac = this.grounded ? (wl > 0.1 ? 13 : 17) : wl > 0.1 ? 5.5 : 0.6;
      this.vx = damp(this.vx, tx, ac, dt);
      this.vz = damp(this.vz, tz, ac, dt);
    }
    if (this.jumpB > 0 && this.coyote > 0) {
      if (this.dashT > 0) {
        this.dashT = 0;
        this.vx = this.ddx * run.speed * 1.4;
        this.vz = this.ddz * run.speed * 1.4;
      }
      /* dash-jump keeps the momentum */ this.vy = run.jump;
      this.jumpB = 0;
      this.coyote = 0;
      this.grounded = false;
      this.lastJump = G.time;
      if (this.sliding) {
        this.sliding = false;
        this.h = 1.75;
      }
      G.audio.play('jump');
    }
    if (!inp.jumpHold && this.vy > 3 && !this.lunge) this.vy -= 26 * dt;
    if (this.dashT <= 0 && !this.lunge) this.vy -= (this.vy < 0 ? 24 : 19.5) * dt;
    this.vy = Math.max(this.vy, -28);
    const pv = this.vy;
    const r = w.move(this, this.vx * dt, this.vy * dt, this.vz * dt, {
      player: true,
      step: this.grounded ? 0.48 : 0.3,
    });
    const wasG = this.grounded;
    this.grounded = r.ground;
    if (r.ground) {
      if (!wasG && pv < -5) {
        G.vm.land = clamp(-pv / 14);
        G.audio.play('land', { v: clamp(-pv / 14, 0.3, 1) });
      }
      this.vy = 0;
    }
    if (r.ceil) this.vy = Math.min(0, this.vy);
    if (r.hx || r.hz) {
      const c = r.hx ? r.cx : r.cz;
      if ((this.dashT > 0 || this.lunge || this.sliding) && c.kind === 'glassdoor')
        c.ref.break({ x: this.fx, z: this.fz });
      if (!this.grounded && !this.sliding) this.tryLedge(c, wx, wz, wl);
      if (r.hx) this.vx = 0;
      if (r.hz) this.vz = 0;
      if (this.dashT > 0 && r.hx && r.hz) this.dashT = 0;
    }
    this.speedH = Math.hypot(this.vx, this.vz);
    if (this.grounded && !this.sliding) {
      this.stepD += this.speedH * dt;
      if (this.stepD > 2.5) {
        this.stepD = 0;
        G.audio.play('step', { v: 0.5 });
      }
    }
    this.safeT -= dt;
    if (this.grounded && this.safeT <= 0 && this.y > -0.5) {
      this.safeT = 0.1;
      const n = w.nav,
        c = n ? w.cellOf(this.x, this.z) : -1;
      if (c < 0 || (n.t[c] === 1 && n.t[c + 1] !== 2 && n.t[c - 1] !== 2 && n.t[c + n.w] !== 2 && n.t[c - n.w] !== 2)) {
        this.safe.x = this.x;
        this.safe.y = this.y;
        this.safe.z = this.z;
      }
    }
    if (this.y < (w.pitY ?? -2.6)) this.fellIn();
    for (const L of w.lasers)
      if (L.on) {
        L.cool -= wdt;
        if (L.cool <= 0 && segDist(this.x, this.z, L) < this.r + 0.04 && L.y > this.y && L.y < this.y + this.h) {
          L.cool = 0.9;
          const nx = -(L.bz - L.az),
            nz = L.bx - L.ax;
          if (this.hurt(1, this.x + this.vx * 0.1, L.y, this.z + this.vz * 0.1)) {
            G.audio.play('zap', { v: 0.6 });
            G.fx.sparks(this.x, this.y + 1, this.z, 6, 0xff5060, 5);
          }
        }
      }
  }
  underLaser() {
    for (const L of G.world.lasers) if (L.on && !L.low && segDist(this.x, this.z, L) < this.r + 0.45) return true;
    return false;
  }
  tryLedge(c, wx, wz, wl) {
    if (!c || c.kind === 'door' || c.kind === 'glass' || c.kind === 'pane' || c.kind === 'air') return;
    const rise = c.y1 - this.y;
    if (rise < 0.25 || rise > 1.75 || this.vy > 5.5) return;
    const dx = wl > 0.1 ? wx / wl : this.fx,
      dz = wl > 0.1 ? wz / wl : this.fz;
    const tx = clamp(this.x + dx * 0.75, c.x0 + 0.05, c.x1 - 0.05),
      tz = clamp(this.z + dz * 0.75, c.z0 + 0.05, c.z1 - 0.05);
    if ((tx - this.x) * dx + (tz - this.z) * dz < 0.1) return;
    if (G.world.overlaps(tx, c.y1 + 0.02, tz, this.r, 1.7, true)) return;
    this.mantle = { t: 0, x0: this.x, y0: this.y, z0: this.z, x1: tx, y1: c.y1 + 0.01, z1: tz, dx, dz };
    G.audio.play('grab');
  }
  fellIn() {
    G.stats.falls++;
    const s = this.safe;
    this.iframe = 0;
    const px = this.x,
      pz = this.z;
    this.x = s.x;
    this.y = s.y + 0.02;
    this.z = s.z;
    this.vx = this.vy = this.vz = 0;
    this.sliding = false;
    this.dashT = 0;
    this.lunge = null;
    this.hook = null;
    this.h = 1.75;
    if (G.live && !G.god) {
      G.ep.loss(LOSS.pit, this.x + this.fx * 1.6, this.y + 1.6, this.z + this.fz * 1.6);
    }
    this.iframe = 1;
    G.audio.play('fallback');
    G.fx.flash(0.35);
    G.hud.toast('PIT! −3 SEC', 'red');
  }
  choose(inp) {
    if (inp.sel != null) {
      this.special = SPECIAL_KEYS[(inp.sel + 4) % 4];
      G.audio.play('ui');
      G.hud.pickSpecial(this.special);
    }
    if (inp.cycle) {
      const i = SPECIAL_KEYS.indexOf(this.special);
      this.special = SPECIAL_KEYS[(i + inp.cycle + 4) % 4];
      G.audio.play('ui');
      G.hud.pickSpecial(this.special);
    }
  }
  // ---- actions, run once per frame with player time ----
  actions(dt, inp) {
    if (!this.alive) return;
    const run = G.run,
      g = this.gun;
    this.fireCd -= dt;
    this.kickCd -= dt;
    for (const k in this.spCd)
      if (this.spCd[k] > 0) {
        this.spCd[k] -= dt * (G.perk('quick') ? 1.35 : 1);
        if (this.spCd[k] <= 0) {
          this.spCd[k] = 0;
          if (k === this.special) G.audio.play('ready');
          G.hud.ready(k);
        }
      }
    if (this.reloadT >= 0) {
      this.reloadT += dt;
      if (this.reloadT >= g.reload) {
        this.reloadT = -1;
        this.ammo = g.mag;
        G.audio.play('reload3');
      } else if (!this.rl2 && this.reloadT > g.reload * 0.5) {
        this.rl2 = true;
        G.audio.play('reload2');
      }
    }
    this.choose(inp);
    if (inp.focus) this.tryFocus();
    if (this.focusT > 0) {
      this.focusT -= dt;
      if (this.focusT <= 0) {
        this.focusCd = G.diff.focus.rec;
        G.audio.play('focusOut');
      }
    } else if (this.focusCd > 0) {
      this.focusCd -= dt;
      if (this.focusCd <= 0) G.audio.play('ready');
    }
    if (this.kickT >= 0) {
      const p = this.kickT;
      this.kickT += dt;
      if (p < 0.075 && this.kickT >= 0.075) this.kickHit();
      if (this.kickT > 0.3) this.kickT = -1;
    }
    if (this.spBusy > 0) {
      this.spBusy -= dt;
      if (this.spBusy <= 0) G.vm.endSpecial();
    }
    if (inp.kickAuto && this.kickCd <= 0 && this.kickT < 0) {
      this.kickDir = inp.kickAuto;
      inp.kick = true;
    }
    if (inp.kick && this.kickCd <= 0) {
      this.kickCd = (G.perk('steel') ? 0.34 : 0.5) / (run.key === 'brick' ? 0.92 : 1);
      this.kickT = 0;
      if (this.reloadT >= 0) {
        if (this.reloadT > g.reload * 0.62) this.ammo = g.mag;
        this.reloadT = -1;
        G.vm.cancelReload();
      }
      G.vm.kick();
      G.audio.play('kick');
    }
    if (inp.special && this.spBusy <= 0 && this.spCd[this.special] <= 0) this.useSpecial(this.special);
    else if (inp.special && this.spCd[this.special] > 0) G.audio.play('dry', { v: 0.4 });
    if (inp.reload) this.startReload();
    const want = g.auto ? inp.fireHeld || inp.fire : inp.fire || (inp.fireHeld && g.hair);
    if (inp.fire) this.fireB = 0.16;
    else this.fireB = (this.fireB || 0) - dt;
    if ((want || this.fireB > 0) && this.fireCd <= 0 && this.spBusy <= 0.12) {
      if (this.spBusy > 0) {
        this.spBusy = 0;
        G.vm.endSpecial();
      }
      if (this.reloadT >= 0) {
        if (g.key === 'shotgun' && this.ammo > 0) {
          this.reloadT = -1;
          G.vm.cancelReload();
        } else return;
      }
      if (this.ammo <= 0) {
        this.fireB = 0;
        G.audio.play('dry');
        this.startReload();
      } else {
        this.fireB = 0;
        this.shoot();
      }
    }
  }
  startReload() {
    if (this.reloadT >= 0 || this.ammo >= this.gun.mag) return;
    this.reloadT = 0;
    this.rl2 = false;
    G.vm.reload(this.gun.reload);
    G.audio.play('reload1');
  }
  tryFocus() {
    const f = G.diff.focus;
    if (!f) {
      G.hud.toast('AIM ASSIST IS ALREADY ON', 'teal');
      return;
    }
    if (this.focusT > 0) {
      this.focusT = 0;
      this.focusCd = f.rec;
      G.audio.play('focusOut');
      return;
    }
    if (this.focusCd > 0) return;
    this.focusT = f.dur;
    G.audio.play('focusIn');
    G.stats.focus++;
  }
  dir(v, dx = 0, dy = 0) {
    const cp = Math.cos(this.pitch + dy),
      y = this.yaw + dx;
    return v.set(-Math.sin(y) * cp, Math.sin(this.pitch + dy), -Math.cos(y) * cp);
  }
  eyePos(v) {
    return v.set(this.x, this.y + this.eye, this.z);
  }
  assist(d) {
    // gentle magnetism: always on in Rerun, mild on touch and Auto-Run
    const k = Math.max(
      G.diff.assist ? 0.085 : 0,
      G.input.touch ? 0.06 : 0,
      G.opt.auto ? 0.035 : 0,
      G.input.botAim || 0,
    );
    if (!k) return d;
    const e = this.eyePos(_a);
    let best = k,
      bt = null;
    for (const t of G.targets()) {
      const h = t.aimPos(_b);
      const dx = h.x - e.x,
        dy = h.y - e.y,
        dz = h.z - e.z,
        l = Math.hypot(dx, dy, dz);
      if (l > 40) continue;
      const c = (dx * d.x + dy * d.y + dz * d.z) / l;
      const a = Math.acos(clamp(c, -1, 1));
      const kk = k * clamp(7 / l + 0.55, 0.6, 2);
      if (a < kk && a / kk < best / k) {
        if (!G.world.clearLine(e.x, e.y, e.z, h.x, h.y, h.z)) continue;
        best = (a / kk) * k;
        bt = V3(dx / l, dy / l, dz / l);
      }
    }
    if (bt) d.lerp(bt, 0.8).normalize();
    return d;
  }
  shoot() {
    const g = this.gun;
    this.fireCd = g.rate;
    this.ammo--;
    G.stats.shots++;
    const e = this.eyePos(V3()),
      base = this.assist(this.dir(V3()));
    const mz = G.headless ? e.clone() : G.vm.muzzleWorld(V3());
    let any = false,
      killed = false;
    const hits = new Map();
    for (let i = 0; i < g.pellets; i++) {
      const d = base.clone();
      const s = g.spread;
      if (g.fan) {
        const k = (i % 3) - 1;
        rotY(d, k * g.fan);
      }
      if (s) {
        const a = R() * TAU,
          q = Math.sqrt(R()) * s * (this.sliding ? 0.8 : 1);
        d.x += Math.cos(a) * q * Math.cos(this.yaw);
        d.z -= Math.cos(a) * q * Math.sin(this.yaw);
        d.y += Math.sin(a) * q;
        d.normalize();
      }
      this.trace(e, d, g, mz, hits);
    }
    for (const [t, h] of hits) {
      any = true;
      const head = h.head >= Math.max(1, h.n * 0.3);
      const part = h.shield && h.shield >= h.n ? 'shield' : head ? 'head' : h.part;
      const dead = t.takeHit ? t.takeHit(h.dmg, part, h.dir, h) : false;
      if (dead) killed = true;
      if (dead && part === 'head') G.ep.onHead?.(t);
    }
    if (any) {
      G.stats.hits++;
      this.hitN++;
      G.hud.hitmark(killed);
      if (killed) G.fx.stop(g.key === 'smg' ? 0.035 : 0.055);
      if (G.upg.b === 'blood' && G.live && this.hitN % 5 === 0)
        G.ep.gain(0.5, this.x + this.fx * 2.2, this.y + 1.3, this.z + this.fz * 2.2, '+.5');
      G.audio.play(killed ? 'killtick' : 'hit', { v: 0.6 });
    }
    G.vm.fire(g.recoil * (G.upg.a === 'hair' ? 0.7 : 1));
    this.punchV += g.recoil * (G.opt.reduced ? 0.25 : 1) * 1.05;
    G.fx.shake(g.recoil * 0.1);
    if (!G.headless) {
      const s = g.key === 'shotgun' ? 1 : g.key === 'smg' ? 0.42 : 0.72;
      this.dir(_f);
      G.fx.sprite({
        tex: g.key === 'smg' ? 'mz1' : g.key === 'shotgun' ? 'mz2' : 'mz0',
        x: mz.x + _f.x * 0.1,
        y: mz.y + _f.y * 0.1,
        z: mz.z + _f.z * 0.1,
        size: s * rr(0.42, 0.55),
        rot: R() * TAU,
        life: 0.05,
        pool: 'top',
      });
      G.fx.glow(mz.x, mz.y, mz.z, s * 1.6, 0xffb070, 0.07, 0.9);
      G.fx.light(mz.x + _f.x, mz.y, mz.z + _f.z, 6, g.key === 'smg' ? 0x6e3454 : 0x74482a, 0.09);
      if (g.key === 'smg')
        G.fx.casing(
          mz.x - _f.x * 0.35,
          mz.y,
          mz.z - _f.z * 0.35,
          this.vx * 0.7 + Math.cos(this.yaw) * rr(1.5, 2.6),
          rr(1.4, 2.4),
          this.vz * 0.7 - Math.sin(this.yaw) * rr(1.5, 2.6),
        );
      if (g.key !== 'smg') G.fx.smoke(mz.x + _f.x * 0.3, mz.y, mz.z + _f.z * 0.3, 2, 0xb7a9d8, 0.05);
    }
    G.audio.gun(g.key, G.upg.a);
    if (this.ammo <= 0) this.autoR = 0.0;
    G.ep.onShot?.();
  }
  trace(e, d, g, mz, hits) {
    let from = 0,
      pierce = g.pierce || 0;
    const w = G.world;
    let wall = w.ray(e.x, e.y, e.z, d.x, d.y, d.z, g.range);
    let end = wall ? wall.t : g.range;
    const list = [];
    for (const t of G.targets()) {
      const h = t.rayTest(e.x, e.y, e.z, d.x, d.y, d.z, end);
      if (h) {
        h.o = t;
        list.push(h);
      }
    }
    list.sort((a, b) => a.t - b.t);
    let stopT = end,
      k = 1;
    for (const h of list) {
      const x = e.x + d.x * h.t,
        y = e.y + d.y * h.t,
        z = e.z + d.z * h.t;
      const fall = g.fall ? clamp(1.25 - h.t / 26, 0.3, 1) : 1;
      let H = hits.get(h.o);
      if (!H)
        hits.set(
          h.o,
          (H = {
            dmg: 0,
            n: 0,
            head: 0,
            shield: 0,
            part: h.part,
            joint: h.joint,
            x,
            y,
            z,
            force: g.push,
            dir: { x: d.x, y: d.y, z: d.z },
          }),
        );
      H.n++;
      H.dmg += g.dmg * fall * k;
      if (h.part === 'head') H.head++;
      if (h.part === 'shield') {
        H.shield++;
        if (g.pierce) {
          const e2 = h.o;
          const q = e2.shield;
          e2.shield = false;
          const b = e2.rayTest(e.x, e.y, e.z, d.x, d.y, d.z, end);
          e2.shield = q;
          if (b) {
            H.shield--;
            H.part = b.part;
            H.dmg -= g.dmg * fall * k * 0.45;
            if (b.part === 'head') H.head++;
          }
        }
      }
      if (H.part === 'shield' && h.part !== 'shield') {
        H.part = h.part;
        H.joint = h.joint;
      }
      if (pierce > 0) {
        pierce--;
        k *= 0.8;
      } else {
        stopT = h.t;
        break;
      }
    }
    const b = V3(e.x + d.x * stopT, e.y + d.y * stopT, e.z + d.z * stopT);
    G.fx.tracer(mz, b, g.key === 'smg' ? 0.012 : 0.02, g.key === 'smg' ? 0xff9ccc : 0xffd9a8, 0.06);
    if (wall && stopT === end) this.impact(wall, b, d, g, e);
  }
  impact(h, b, d, g, e) {
    const c = h.c,
      dir = { x: d.x, y: d.y, z: d.z };
    if (c.kind === 'glass' || c.kind === 'glassdoor') {
      c.ref.break(dir);
      return;
    }
    if (c.kind === 'prop') {
      G.world.hurtProp(c.ref, g.dmg * (g.pellets > 3 ? 1.6 : 1), b.x, b.y, b.z, dir);
      if (c.ref.alive && c.ref.d.surf !== 'plant')
        G.fx.decal('hole' + ((R() * 3) | 0), b.x, b.y, b.z, h.nx, h.ny, h.nz, 0.12);
      return;
    }
    G.fx.sparks(b.x, b.y, b.z, 4, 0xffd9a0, 5);
    if (!G.headless) {
      G.fx.decal('hole' + ((R() * 3) | 0), b.x, b.y, b.z, h.nx, h.ny, h.nz, g.key === 'smg' ? 0.13 : 0.2);
      if (R() < 0.5)
        G.fx.bit('puff', b.x + h.nx * 0.1, b.y + h.ny * 0.1, b.z + h.nz * 0.1, h.nx, 0.6, h.nz, 0.16, 0xb7a9d8, {
          life: 0.35,
          gr: 0,
          grow: 1,
        });
      if (R() < 0.3) G.audio.at('ricochet', b.x, b.y, b.z, 0.5);
    }
    if (c.ref?.shot) c.ref.shot(dir, b);
  }
  kickHit() {
    const run = G.run,
      reach = 2.55 + clamp(this.speedH / 10) * 0.5;
    let hit = false;
    const kd = this.kickDir;
    this.kickDir = null;
    const fx = kd ? kd.x : this.fx,
      fz = kd ? kd.z : this.fz;
    let best = null,
      bs = 1e9;
    for (const e of G.enemies) {
      if (!e.alive || e.state === 'launched') continue;
      const dx = e.x - this.x,
        dz = e.z - this.z,
        d = Math.hypot(dx, dz),
        dy = e.y - this.y;
      if (d > reach + (e.boss ? 1 : 0) || Math.abs(dy) > 1.9) continue;
      const c = (dx * fx + dz * fz) / (d || 1);
      if (c < 0.5 && d > 0.9) continue;
      const s = d - c * 1.2;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    if (best) {
      hit = true;
      const e = best;
      let dx = fx,
        dz = fz;
      const l0 = Math.hypot(e.x - this.x, e.z - this.z) || 1;
      dx = dx * 0.75 + ((e.x - this.x) / l0) * 0.25;
      dz = dz * 0.75 + ((e.z - this.z) / l0) * 0.25; // steer a kick toward a nearby hazard
      let ha = 0.5,
        hd = null;
      for (const H of G.world.hazards) {
        const hx = clamp(e.x, H.x0, H.x1),
          hz = clamp(e.z, H.z0, H.z1);
        const mx = (H.x0 + H.x1) / 2 - e.x,
          mz = (H.z0 + H.z1) / 2 - e.z;
        const l = Math.hypot(mx, mz);
        if (Math.hypot(hx - e.x, hz - e.z) > 6.5 || l < 0.01) continue;
        const a = Math.acos(clamp((mx * dx + mz * dz) / l / Math.hypot(dx, dz), -1, 1));
        if (a < ha) {
          ha = a;
          hd = { x: mx / l, z: mz / l };
        }
      }
      for (const c of G.world.cols)
        if (c.kind === 'glass' && c.on) {
          const mx = (c.x0 + c.x1) / 2 - e.x,
            mz = (c.z0 + c.z1) / 2 - e.z,
            l = Math.hypot(mx, mz);
          if (l > 6) continue;
          const a = Math.acos(clamp((mx * dx + mz * dz) / l / Math.hypot(dx, dz), -1, 1));
          if (a < ha) {
            ha = a;
            hd = { x: mx / l, z: mz / l };
          }
        }
      if (hd) {
        dx = lerp(dx, hd.x, 0.8);
        dz = lerp(dz, hd.z, 0.8);
      }
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      const dir = { x: dx, z: dz, y: 0 };
      const pw = run.kick;
      G.audio.at('kickhit', e.x, 1.2, e.z);
      G.fx.shake(0.4);
      G.fx.stop(0.05);
      G.hud.hitmark(false);
      G.stats.kicks++;
      if (e.boss) e.kicked(dir, 34 * pw, this);
      else if (e.shield) {
        e.dropShield(dir);
        G.fx.word('CLANG!', e.x, e.y + 2, e.z, 1.3);
        if (pw > 1.2) {
          e.hurt(18, 'torso', dir, 'kick', { force: 6 });
          if (e.alive) e.launch(dx * 11, 3, dz * 11);
        } else {
          e.stagger(1.5);
          e.vx = dx * 7;
          e.vz = dz * 7;
        }
      } else if (e.state === 'stagger' || e.stunT > 0) G.ep.finisher(e, dir);
      else {
        const v = (e.K.light ? 14.5 : 11) * (pw > 1 ? 1.22 : 1);
        G.fx.word('BOOT!', e.x, e.y + 1.8, e.z, 1.1);
        e.hurt((e.K.light ? 12 : 22) * pw, 'torso', dir, 'kick', { force: 7 });
        if (e.alive) e.launch(dx * v, 3.4, dz * v);
      }
    }
    for (const D of G.world.doors)
      if (!D.open) {
        const dx = D.x - this.x,
          dz = D.z - this.z;
        if (
          Math.hypot(dx, dz) < 3.1 &&
          Math.abs(dx * D.nx + dz * D.nz) < 2.4 &&
          Math.abs(dx * D.nz - dz * D.nx) < 1.9 &&
          dx * fx + dz * fz > 0.1
        ) {
          hit = true;
          if (!D.kick({ x: -D.nx, z: -D.nz })) G.hud.toast(G.ep.lockMsg?.() || 'LOCKED', 'red');
          G.fx.shake(0.3);
        }
      }
    if (!best)
      for (const c of G.world.query(this.x - 2.6, this.z - 2.6, this.x + 2.6, this.z + 2.6).slice()) {
        if (c.kind !== 'prop' && c.kind !== 'glass' && c.kind !== 'glassdoor') continue;
        if (c.y0 > this.y + 1.7 || c.y1 < this.y) continue;
        const px = clamp(this.x, c.x0, c.x1) - this.x,
          pz = clamp(this.z, c.z0, c.z1) - this.z,
          d = Math.hypot(px, pz);
        const mx = (c.x0 + c.x1) / 2 - this.x,
          mz = (c.z0 + c.z1) / 2 - this.z,
          ml = Math.hypot(mx, mz) || 1;
        if (d > 1.9 || (mx * fx + mz * fz) / ml < 0.45) continue;
        hit = true;
        const dir = { x: fx, z: fz };
        if (c.ref.glass || c.ref.break) c.ref.break(dir);
        else if (c.ref.d.hp < 900) G.world.breakProp(c.ref, dir, true);
        else {
          G.audio.at('clang', this.x + fx, 1, this.z + fz, 0.6);
          G.fx.shake(0.2);
        }
      }
    for (const s of G.shots.a) {
      const dx = s.x - this.x,
        dy = s.y - this.y - 1,
        dz = s.z - this.z;
      if (Math.hypot(dx, dy, dz) < 2.4 && dx * fx + dz * fz > 0) s.t = 99;
    }
    if (hit) {
      this.vx *= 0.72;
      this.vz *= 0.72;
    } else if (this.grounded) {
      this.vx += fx * 2.6;
      this.vz += fz * 2.6;
    }
  }
  useSpecial(k) {
    const S = SPECIALS[k],
      e = this.eyePos(V3()),
      d = this.assist(this.dir(V3()));
    G.stats.specials++;
    this.spCd[k] = S.cd;
    this.spBusy = k === 'katana' ? 0.5 : 0.56;
    if (this.reloadT >= 0) {
      this.reloadT = -1;
      G.vm.cancelReload();
    }
    G.vm.startSpecial(k);
    if (k === 'katana') this.katana(d);
    else if (k === 'tesla') this.tesla(e, d);
    else if (k === 'boombox') this.boombox(e, d);
    else this.hookShot(e, d);
  }
  katana(d) {
    let dx = d.x,
      dy = d.y,
      dz = d.z,
      dist = 4.6;
    let bt = null,
      bs = 6.4;
    for (const t of G.targets()) {
      const h = t.aimPos(_b);
      const x = h.x - this.x,
        y = h.y - this.y - 1.4,
        z = h.z - this.z,
        l = Math.hypot(x, z);
      if (l < bs && (x * d.x + z * d.z) / l > 0.8 && Math.abs(y) < 2.6) {
        bs = l;
        bt = t;
        dx = x / l;
        dz = z / l;
        dy = clamp(y / l, -0.6, 0.6);
        dist = l + 0.6;
      }
    }
    this.lunge = { dx, dy: this.grounded && dy < 0.15 ? 0 : dy, dz, v: 27, t: clamp(dist / 27, 0.06, 0.2) };
    this.iframe = Math.max(this.iframe, 0.28);
    G.audio.play('katana');
    const x0 = this.x,
      z0 = this.z,
      y0 = this.y;
    setTimeout0(() => {
      const cut = (e, x, z) => e.x + 0;
      let n = 0;
      const x1 = this.x + dx * 2,
        z1 = this.z + dz * 2;
      const L = { ax: x0, az: z0, bx: x1, bz: z1 };
      for (const e of [...G.enemies])
        if (e.alive && segDist(e.x, e.z, L) < 1.35 + (e.boss ? 1.2 : 0) && Math.abs(e.y - this.y) < 2.2) {
          n++;
          if (e.boss) e.takeHit(70, 'torso', { x: dx, y: 0, z: dz }, { x: e.x, y: e.y + 1.5, z: e.z, force: 5 });
          else {
            e.shield && e.dropShield({ x: dx, z: dz });
            e.hurt(200, 'torso', { x: dx, y: 0, z: dz }, 'katana', { force: 5 });
          }
        }
      for (const t of G.targets())
        if (t.part && segDist(t.x, t.z, L) < 1.9 && Math.abs(t.y - this.y - 1.4) < 2.8) {
          t.takeHit(70, 'part', { x: dx, y: 0, z: dz }, { x: t.x, y: t.y, z: t.z, force: 5 });
          n++;
        }
      for (const c of G.world
        .query(Math.min(x0, x1) - 0.5, Math.min(z0, z1) - 0.5, Math.max(x0, x1) + 0.5, Math.max(z0, z1) + 0.5)
        .slice()) {
        if (c.kind === 'prop' && c.ref.d.hp < 900 && segDist((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, L) < 1.1)
          G.world.breakProp(c.ref, { x: dx, z: dz }, false);
        if (c.kind === 'glass' || c.kind === 'glassdoor') c.ref.break({ x: dx, z: dz });
      }
      if (n) {
        G.fx.word('SLICE!', this.x + dx * 1.6, this.y + 1.8, this.z + dz * 1.6, 1.4);
        G.fx.stop(0.08);
        G.fx.shake(0.4);
        G.hud.hitmark(true);
        G.audio.play('slice');
        this.spCd.katana *= 0.75;
      }
    }, 0.1);
    const r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    for (let i = 0; i < 9; i++) {
      const u = i / 8,
        a = lerp(-1.1, 1.1, u),
        b = lerp(-1.1, 1.1, u + 0.14);
      const y = this.y + 1.35;
      const p = (q) =>
        V3(
          this.x + dx * (1.6 + Math.cos(q) * 1.2) + r.x * Math.sin(q) * 1.9,
          y + Math.sin(q) * 0.35,
          this.z + dz * (1.6 + Math.cos(q) * 1.2) + r.z * Math.sin(q) * 1.9,
        );
      setTimeout0(
        () => {
          G.fx.tracer(p(a), p(b), 0.09, PAL.mag, 0.16);
          G.fx.tracer(p(a), p(b), 0.03, 0xffffff, 0.13);
        },
        0.06 + u * 0.05,
      );
    }
  }
  tesla(e, d) {
    const mz = G.headless ? e.clone() : G.vm.muzzleWorld(V3());
    let hit = null;
    const wall = G.world.ray(e.x, e.y, e.z, d.x, d.y, d.z, 24);
    let end = wall ? wall.t : 24;
    let bs = 0.32;
    for (const t of G.targets()) {
      const h = t.aimPos(_b);
      const dx = h.x - e.x,
        dy = h.y - e.y - 0.3,
        dz = h.z - e.z,
        l = Math.hypot(dx, dy, dz);
      if (l > 24) continue;
      const a = Math.acos(clamp((dx * d.x + dy * d.y + dz * d.z) / l, -1, 1));
      if (a < bs && G.world.clearLine(e.x, e.y, e.z, h.x, h.y, h.z)) {
        bs = a;
        hit = t;
      }
    }
    G.audio.play('tesla');
    G.vm.fire(0.9);
    G.fx.light(this.x + d.x * 2, this.y + 1.5, this.z + d.z * 2, 11, 0x5ff7f0, 0.3);
    if (!hit) {
      G.fx.bolt(mz, V3(e.x + d.x * end, e.y + d.y * end, e.z + d.z * end), 0x7ff7f0, 0.22, 0.05);
      this.spCd.tesla *= 0.5;
      return;
    }
    const done = new Set();
    let cur = hit,
      from = mz;
    for (let i = 0; i < 5 && cur; i++) {
      done.add(cur);
      const c = cur.aimPos(V3());
      c.y -= 0.3;
      const f = from;
      const tgt = cur;
      setTimeout0(
        () => {
          G.fx.bolt(f, c, 0x7ff7f0, 0.3, 0.06, 0.4);
          G.fx.bolt(f, c, 0xffffff, 0.2, 0.025, 0.3);
          G.audio.at('zap', c.x, c.y, c.z, 0.7);
          if (tgt.zap) tgt.zap(3.2, 14);
        },
        0.02 + i * 0.07,
      );
      from = c;
      let nx = null,
        nb = 7.5;
      for (const t of G.targets())
        if (!done.has(t)) {
          const h = t.aimPos(_b);
          const l = h.distanceTo(c);
          if (l < nb) {
            nb = l;
            nx = t;
          }
        }
      cur = nx;
    }
    G.fx.word('ZAP!', from.x, from.y + 0.7, from.z, 1.3);
    G.hud.hitmark(false);
  }
  boombox(e, d) {
    G.audio.play('boombox');
    G.vm.fire(2);
    G.fx.shake(0.55);
    G.fx.light(this.x + d.x * 2, this.y + 1.4, this.z + d.z * 2, 12, PAL.mag, 0.25);
    for (let i = 0; i < 4; i++)
      setTimeout0(() => {
        const q = 1.2 + i * 1.7;
        G.fx.sprite({
          tex: 'ring',
          x: e.x + d.x * q,
          y: e.y + d.y * q - 0.2,
          z: e.z + d.z * q,
          size: 1.2 + i * 1.15,
          grow: 1.7,
          life: 0.24,
          r: i % 2 ? 1 : 0.15,
          gg: i % 2 ? 0.18 : 0.9,
          b: i % 2 ? 0.53 : 0.85,
          pool: 'add',
          fade: true,
        });
      }, i * 0.045);
    const l = Math.hypot(d.x, d.z) || 1,
      fx = d.x / l,
      fz = d.z / l;
    let n = 0;
    for (const t of [...G.enemies]) {
      if (!t.alive) continue;
      const x = t.x - this.x,
        z = t.z - this.z,
        r = Math.hypot(x, z);
      if (
        r > 7.8 ||
        Math.abs(t.y - this.y) > 3 ||
        ((x * fx + z * fz) / (r || 1) < 0.5 && r > 1.2) ||
        !G.world.clearLine(e.x, e.y, e.z, t.x, t.y + 1.2, t.z)
      )
        continue;
      n++;
      const dir = { x: (x / (r || 1)) * 0.6 + fx * 0.4, z: (z / (r || 1)) * 0.6 + fz * 0.4, y: 0 };
      const k = clamp(1.3 - r / 9, 0.5, 1.1);
      if (t.boss) {
        t.takeHit(40 * k, 'torso', dir, { x: t.x, y: t.y + 1.4, z: t.z, force: 6 });
        continue;
      }
      if (t.shield) t.dropShield(dir);
      t.hurt(24 * k, 'torso', dir, 'kick', { force: 6 });
      if (t.alive) t.launch(dir.x * 17 * k, 4.4, dir.z * 17 * k, { src: 'kick' });
    }
    for (const t of G.targets())
      if (t.part && Math.hypot(t.x - this.x, t.z - this.z) < 8.5 && (t.x - this.x) * fx + (t.z - this.z) * fz > 0) {
        t.takeHit(45, 'part', { x: fx, y: 0, z: fz }, { x: t.x, y: t.y, z: t.z, force: 4 });
        n++;
      }
    for (const c of G.world.query(this.x - 6, this.z - 6, this.x + 6, this.z + 6).slice()) {
      const x = (c.x0 + c.x1) / 2 - this.x,
        z = (c.z0 + c.z1) / 2 - this.z,
        r = Math.hypot(x, z);
      if (r > 6 || (x * fx + z * fz) / (r || 1) < 0.6) continue;
      if (c.kind === 'glass') c.ref.break({ x: fx, z: fz });
      else if (c.kind === 'prop' && c.ref.d.hp < 70) G.world.breakProp(c.ref, { x: fx, z: fz }, true);
    }
    for (const s of G.shots.a) if (Math.hypot(s.x - this.x, s.z - this.z) < 8) s.t = 99;
    if (n) {
      G.fx.word('BOOM!', this.x + fx * 3, this.y + 2, this.z + fz * 3, 1.7);
      G.hud.hitmark(false);
      G.fx.stop(0.05);
    }
    this.vx -= fx * 3.5;
    this.vz -= fz * 3.5;
    if (!this.grounded) this.vy = Math.max(this.vy, 3);
  }
  hookShot(e, d) {
    G.audio.play('hook');
    G.vm.fire(0.8);
    const w = G.world;
    const wall = w.ray(e.x, e.y, e.z, d.x, d.y, d.z, 26);
    let best = 0.16,
      hit = null;
    for (const t of [...G.targets(), ...(w.anchors || [])]) {
      const h = t.aimPos(_b);
      const x = h.x - e.x,
        y = h.y - e.y - 0.3,
        z = h.z - e.z,
        l = Math.hypot(x, y, z);
      if (l > 26) continue;
      const a = Math.acos(clamp((x * d.x + y * d.y + z * d.z) / l, -1, 1)) - (t.anchor ? 0.06 : 0);
      if (a < best && w.clearLine(e.x, e.y, e.z, h.x, h.y, h.z)) {
        best = a;
        hit = t;
      }
    }
    if (hit && !hit.anchor && !hit.part && !hit.boss && hit.K?.light) {
      hit.wake?.();
      hit.drop();
      hit.state = 'hooked';
      hit.t = 0;
      hit.token = false;
      this.hook = { e: hit, t: 0 };
      G.audio.at('clang', hit.x, 1.4, hit.z, 0.5);
      G.hud.hitmark(false);
      setTimeout0(() => {
        this.hook = null;
      }, 0.42);
      return;
    }
    let p = null;
    if (hit) {
      const h = hit.aimPos(V3());
      p = h;
      if (hit.hurt && hit.K && !hit.boss) hit.stagger?.(1.1);
    } else if (wall && wall.t < 20) p = V3(e.x + d.x * wall.t, e.y + d.y * wall.t, e.z + d.z * wall.t);
    if (!p) {
      this.spCd.hook *= 0.35;
      this.hook = { miss: true, x: e.x + d.x * 18, y: e.y + d.y * 18, z: e.z + d.z * 18, t: 0 };
      setTimeout0(() => {
        this.hook = null;
      }, 0.2);
      return;
    }
    this.hook = { zip: true, x: p.x, y: p.y, z: p.z, e: hit, t: 0 };
    this.sliding = false;
    this.iframe = Math.max(this.iframe, 0.25);
    if (!hit) this.spCd.hook *= 0.7;
  }
  drawHook() {
    const h = this.hook;
    if (!h || G.headless) return;
    const a = G.vm.muzzleWorld(V3(), 0.8);
    const b = h.e && h.e.alive !== false && !h.zip ? V3(h.e.x, h.e.y + 1.2, h.e.z) : V3(h.x, h.y, h.z);
    if (h.e && !h.zip) {
      b.set(h.e.x, h.e.y + 1.2, h.e.z);
    }
    let p = a.clone();
    for (let i = 1; i <= 9; i++) {
      const q = a.clone().lerp(b, i / 9);
      q.y -= Math.sin((i / 9) * Math.PI) * 0.12;
      q.x += Math.sin(i * 2.4 + G.time * 40) * 0.03;
      G.fx.beam(p.x, p.y, p.z, q.x, q.y, q.z, 0.032, 0.3, 1, 0.95, 1);
      p = q;
    }
    G.fx.quad('glow', b.x, b.y, b.z, 0.7, 0.4, 1, 0.95, 1, 'add');
  }
}
const rotY = (d, a) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    x = d.x * c + d.z * s,
    z = -d.x * s + d.z * c;
  d.x = x;
  d.z = z;
};
