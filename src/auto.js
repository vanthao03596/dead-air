// Auto-Run: moves the runner along the route, jumps pits, slides lasers, boots doors. Also drives the scripted test player.
import { G, clamp, lerp, wrapPi, R, rr, V3, damp } from './core.js';
import { segDist } from './enemies.js';
const o1 = {},
  o2 = {},
  _v = V3(),
  _w = V3();
export class AutoRun {
  constructor() {
    this.t = 0;
    this.f = null;
    this.ft = 0;
    this.side = 1;
    this.sideT = 0;
    this.kq = 0;
    this.stuck = 0;
    this.lx = this.lz = 0;
  }
  reset() {
    this.f = null;
    this.ft = 0;
    this.stuck = 0;
    this.detour = 0;
  }
  field(x, z, dt) {
    this.ft -= dt;
    if (!this.f || this.ft <= 0 || Math.hypot(x - this.gx, z - this.gz) > 1.2) {
      this.gx = x;
      this.gz = z;
      this.ft = 0.8;
      this.f = G.world.field(x, z, 'player', this.f);
    }
    return this.f;
  }
  steer(dt, inp, goal, o = {}) {
    // returns world-space move; sets jump / slide / kick edges
    const p = G.player,
      w = G.world,
      n = w.nav;
    let gx = goal.x,
      gz = goal.z;
    const f = this.field(goal.x, goal.z, dt);
    const q = w.descend(f, p.x, p.z, 7, o1, 'player');
    if (q) {
      gx = q.x;
      gz = q.z;
    }
    let dx = gx - p.x,
      dz = gz - p.z,
      l = Math.hypot(dx, dz);
    if (l < 0.25 && Math.hypot(goal.x - p.x, goal.z - p.z) < 6) {
      dx = goal.x - p.x;
      dz = goal.z - p.z;
      l = Math.hypot(dx, dz);
    }
    if (l < 0.05) return { x: 0, z: 0 };
    dx /= l;
    dz /= l;
    let sp = o.speed ?? 1;
    // obstacle look-ahead
    const type = (d) => {
      const c = w.cellOf(p.x + dx * d, p.z + dz * d);
      return c < 0 ? 0 : n.t[c];
    };
    const vz = Math.max(p.speedH, 3);
    if (p.grounded && !p.sliding) {
      const near = 0.55 + vz * 0.035;
      if (type(near) === 2 || type(near * 0.6) === 2) {
        inp.jump = true;
        sp = 1;
        this.air = { x: dx, z: dz, t: 0.75 };
      } else if (type(0.8) === 4 && type(0.35) !== 4) inp.jump = true;
    }
    if (!p.grounded && this.air && this.air.t > 0) {
      this.air.t -= dt;
      sp = 1;
      dx = this.air.x;
      dz = this.air.z;
    } else if (p.grounded) this.air = null;
    if (type(0.9) === 2 || type(1.5) === 2) sp = 1;
    for (const L of w.lasers)
      if (L.on) {
        const d0 = segDist(p.x, p.z, L),
          d1 = segDist(p.x + dx * 0.6, p.z + dz * 0.6, L);
        if (d1 < d0 || d0 < 0.5) {
          if (L.low && L.y > p.y) {
            if (d0 < 1.15 + vz * 0.05 && p.grounded) inp.jump = true;
          } else if (!L.low) {
            if (d0 < 1.9 && p.speedH > 2.6 && !p.sliding && d0 > 0.3) inp.slide = true;
            if (d0 < 3) sp = 1;
            if (d0 < 1.2) inp.slideHold = true;
          }
        }
      }
    for (const D of w.doors)
      if (!D.open && !D.locked) {
        const d = Math.hypot(D.x - p.x, D.z - p.z);
        if (d < 2.5 && p.kickCd <= 0) this.autoKick(() => D.kick({ x: -D.nx, z: -D.nz }));
      }
    for (const c of w.query(p.x - 1.1, p.z - 1.1, p.x + 1.1, p.z + 1.1))
      if (c.kind === 'glassdoor' && p.kickCd <= 0) {
        this.autoKick(() => c.ref.break({ x: dx, z: dz }));
        break;
      }
    const mv = Math.hypot(p.x - this.lx, p.z - this.lz);
    this.lx = p.x;
    this.lz = p.z;
    if (sp > 0.5 && mv < p.r * dt * 3 && !p.mantle) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 0.45) {
      inp.jump = true;
      this.stuck = 0;
      this.wig = 0.35;
      this.ws = R() < 0.5 ? 1 : -1;
    }
    if (this.wig > 0) {
      this.wig -= dt;
      const t = dx;
      dx = dx * 0.5 - dz * this.ws;
      dz = dz * 0.5 + t * this.ws;
    }
    return { x: dx * sp, z: dz * sp };
  }
  autoKick(f) {
    const p = G.player;
    p.kickCd = 0.5;
    p.kickT = 0.08;
    G.vm.kick();
    G.audio.play('kick');
    f();
  }
  safeSide(dx, dz) {
    const p = G.player,
      w = G.world;
    for (const s of [this.side, -this.side]) {
      const c = w.cellOf(p.x - dz * s * 1.3, p.z + dx * s * 1.3);
      if (c >= 0 && w.nav.t[c] === 1) {
        this.side = s;
        return s;
      }
    }
    return 0;
  }
  update(dt, inp, bot) {
    // fills inp.world
    const p = G.player,
      ep = G.ep;
    if (!p.alive || !G.world.nav || !ep) return;
    const goal = ep.autoGoal?.();
    if (!goal) {
      inp.world = { x: 0, z: 0 };
      return;
    }
    let near = null,
      nd = 1e9;
    for (const e of G.enemies)
      if (e.alive && e.awake && !e.boss) {
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < nd && d < 15 && e.see) {
          nd = d;
          near = e;
        }
      }
    const low = G.clock < 4.2;
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = rr(0.7, 1.4);
      this.side *= -1;
    }
    // break a nearby vending machine when the clock is getting low
    let soda = null,
      sd = 1e9;
    for (const it of G.world.items)
      if (it.alive && it.soda) {
        const d = Math.hypot(it.x - p.x, it.z - p.z);
        if (d < sd) {
          sd = d;
          soda = it;
        }
      }
    if (soda && sd < 1.75 && p.kickCd <= 0 && G.clock < G.cap() - 0.8)
      this.autoKick(() => G.world.breakProp(soda, { x: (soda.x - p.x) / sd, z: (soda.z - p.z) / sd }, true));
    if (
      soda &&
      sd < 7 &&
      !goal.run &&
      G.clock < G.cap() - 2.4 &&
      (!near || G.clock < 3) &&
      G.world.clearLine(
        p.x,
        p.y + 1,
        p.z,
        soda.x + ((p.x - soda.x) / sd) * 0.9,
        1,
        soda.z + ((p.z - soda.z) / sd) * 0.9,
      )
    ) {
      inp.world = this.steer(dt, inp, {
        x: soda.x + ((p.x - soda.x) / sd) * 0.8,
        z: soda.z + ((p.z - soda.z) / sd) * 0.8,
      });
      return;
    }
    if (goal.run) {
      inp.world = this.steer(dt, inp, goal);
      return;
    }
    if (goal.orbit) {
      // circle the boss: best of 16 headings, scored by range, open floor ahead and momentum, so corners never trap the runner
      const n = G.world.nav,
        ok = (x, z) => {
          const c = G.world.cellOf(x, z);
          return c >= 0 && n.t[c] === 1;
        };
      let best = null,
        bs = -1e9;
      const L = this.od || (this.od = { x: 0, z: 0 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2,
          x = Math.cos(a),
          z = Math.sin(a);
        if (!ok(p.x + x * 0.7, p.z + z * 0.7) || !ok(p.x + x * 1.3, p.z + z * 1.3)) continue;
        let open = 0;
        for (let k = 2; k <= 5; k++) {
          if (!ok(p.x + x * k, p.z + z * k)) break;
          open++;
        }
        const r = Math.hypot(p.x + x * 2 - goal.x, p.z + z * 2 - goal.z);
        const s = open * 0.35 - Math.abs(r - goal.orbit) * 0.55 - (r < 2.6 ? 2.5 : 0) + (x * L.x + z * L.z) * 0.7;
        if (s > bs) {
          bs = s;
          best = { x, z };
        }
      }
      if (!best) {
        inp.world = this.steer(dt, inp, goal);
        return;
      }
      const k = 1 - Math.exp(-10 * dt);
      L.x = lerp(L.x, best.x, k);
      L.z = lerp(L.z, best.z, k);
      const m = Math.hypot(L.x, L.z) || 1;
      this.dodge(inp);
      inp.world = { x: L.x / Math.max(m, 0.6), z: L.z / Math.max(m, 0.6) };
      return;
    }
    if (near) {
      const dx = near.x - p.x,
        dz = near.z - p.z,
        l = nd || 1;
      const want = low ? 2.4 : near.kind === 'runner' ? 9 : 5.2;
      const pull = clamp((l - want) * 0.4, -0.8, 0.75);
      const s = this.safeSide(dx / l, dz / l);
      let x = (dx / l) * pull - (dz / l) * s * 0.6,
        z = (dz / l) * pull + (dx / l) * s * 0.6;
      const c = G.world.cellOf(p.x + x * 1.6, p.z + z * 1.6);
      const cc = G.world.cellOf(p.x, p.z);
      if (c < 0 || G.world.nav.t[c] !== 1 || (cc >= 0 && G.world.nav.t[cc] !== 1)) {
        inp.world = this.steer(dt, inp, goal, { speed: 0.9 });
        return;
      }
      let las = false;
      for (const L of G.world.lasers) if (L.on && segDist(p.x + x * 1.2, p.z + z * 1.2, L) < 0.8) las = true;
      if (las) {
        inp.world = this.steer(dt, inp, goal);
        return;
      }
      this.dodge(inp);
      if (!bot && (near.state === 'stagger' || near.shield) && l < 2.3 && p.kickCd <= 0)
        inp.kickAuto = { x: dx / l, z: dz / l };
      inp.world = { x, z };
      return;
    }
    inp.world = this.steer(dt, inp, goal);
  }
  dodge(inp) {
    const p = G.player;
    for (const s of G.shots.a) {
      const dx = p.x - s.x,
        dz = p.z - s.z,
        d = Math.hypot(dx, dz);
      if (d < 4 && s.vx * dx + s.vz * dz > 0 && p.dashN > 0 && p.dashT <= 0 && R() < 0.03) inp.dash = true;
    }
    if (G.ep.dodgeHint?.()) inp.jump = true;
  }
}
// The scripted player: human-like limits on turn rate and reaction, real inputs only.
export class Bot {
  constructor(skill = 1) {
    this.skill = skill;
    this.t = 0;
    this.tgt = null;
    this.reT = 0;
    this.hold = 0;
    this.kd = 0;
  }
  update(dt, inp) {
    const p = G.player;
    if (!p.alive) return;
    G.auto.update(dt, inp, true);
    this.reT -= dt;
    const eye = p.eyePos(_v);
    if (!this.tgt || this.tgt.alive === false || this.reT <= 0) {
      let best = null,
        bs = 1e9;
      const old = this.tgt;
      for (const t of G.targets()) {
        if (t.anchor) continue;
        const h = t.aimPos(_w);
        const d = h.distanceTo(eye);
        if (d > 32 || (t.K && !t.awake && d > 13)) continue;
        if (!G.world.clearLine(eye.x, eye.y, eye.z, h.x, h.y, h.z)) continue;
        const s =
          d -
          (t.charge > 0 ? 5 : 0) -
          (t.kind === 'runner' && t.state === 'charge' ? 9 : 0) -
          (t === old ? 2.5 : 0) +
          (t.shield && d > 4 ? 7 : 0) -
          (t.part ? 0 : 1.5);
        if (s < bs) {
          bs = s;
          best = t;
        }
      }
      if (best !== old) this.hold = 0.16 / this.skill;
      this.tgt = best;
      this.reT = 0.22;
      this.err = { x: rr(-0.013, 0.013) / this.skill, y: rr(-0.012, 0.012) / this.skill, b: R() < 0.45 };
    }
    this.hold -= dt;
    let ty, tp;
    if (this.tgt) {
      const h = this.tgt.aimPos(_w);
      if (this.err.b && this.tgt.K && !this.tgt.boss) h.y -= 0.42;
      const dx = h.x - eye.x,
        dy = h.y - eye.y,
        dz = h.z - eye.z,
        l = Math.hypot(dx, dz);
      ty = Math.atan2(-dx, -dz) + this.err.x;
      tp = Math.atan2(dy, l) + this.err.y;
      const d = l;
      const ay = wrapPi(ty - p.yaw),
        ap = tp - p.pitch;
      const mx = 11 * this.skill * dt;
      p.yaw += clamp(ay * Math.min(1, dt * 16), -mx, mx);
      p.pitch = clamp(p.pitch + clamp(ap * Math.min(1, dt * 16), -mx, mx), -1.5, 1.5);
      const on = Math.abs(ay) < 0.05 + 0.28 / Math.max(d, 1) && Math.abs(ap) < 0.09;
      const blocked = this.tgt.shield && G.upg.a !== 'slugs';
      if (on && this.hold <= 0 && !blocked && d < p.gun.range * 0.8) {
        if (p.gun.auto || G.gunStats.hair) inp.fireHeld = true;
        else if (p.fireCd <= 0) inp.fire = true;
      }
      const K = this.tgt;
      if (
        Math.abs(ay) < 0.6 &&
        d < 2.45 &&
        K.K &&
        !K.boss &&
        p.kickCd <= 0 &&
        K.state !== 'launched' &&
        (K.shield || K.state === 'stagger' || K.kind !== 'usher' || R() < 0.06)
      )
        inp.kick = true;
      if (this.hold <= 0 && Math.abs(ay) < 0.1 && R() < dt * 1.4) {
        const S =
          this.only ||
          (G.ep.bossRef ? 'tesla' : d < 5.5 ? (R() < 0.5 ? 'katana' : 'boombox') : d < 14 ? 'tesla' : 'hook');
        if (p.spCd[S] <= 0 && (S !== 'hook' || this.only)) {
          inp.sel = ['katana', 'tesla', 'boombox', 'hook'].indexOf(S);
          inp.special = true;
        }
      }
    } else {
      const w = inp.world;
      if (w && Math.hypot(w.x, w.z) > 0.2) {
        ty = Math.atan2(-w.x, -w.z);
        p.yaw += clamp(wrapPi(ty - p.yaw), -8 * dt, 8 * dt);
        p.pitch = damp(p.pitch, 0, 6, dt);
      }
    }
    if (p.ammo < p.gun.mag * 0.4 && !this.tgt && p.reloadT < 0) inp.reload = true;
    if (G.diff.focus && G.clock < 3 && p.focusCd <= 0 && p.focusT <= 0 && this.tgt) inp.focus = true;
  }
}
