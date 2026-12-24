// Episode rules: the clock economy, combo, takes, and the four shows.
import * as THREE from 'three';
import {
  G,
  PAL,
  GAIN,
  LOSS,
  RUNNERS,
  EPISODES,
  SET_NAMES,
  SET_KEYS,
  clamp,
  lerp,
  damp,
  rr,
  R,
  V3,
  TAU,
  RNG,
  smooth,
  easeOut,
  easeIn,
  SPECIAL_KEYS,
} from './core.js';
import { shared, mkLight, toonMat } from './gfx.js';
import { MB, buildFloor, applySet, SETS, MODULES } from './rooms.js';
import { Enemy, segDist, KIND } from './enemies.js';
import { setTimeout0, timers } from './fx.js';
import { GB, M, P } from './geom.js';
import { A } from './atlas.js';
import { Producer, StarBoss, Attacks } from './bosses.js';
const SEC = { body: 2, head: 3, katana: 3, kick: 4, hazard: 4, finisher: 5, self: 0, boss: 4 };
const PTS = { body: 100, head: 200, katana: 220, kick: 260, hazard: 320, finisher: 450, self: 50, boss: 800 };
export class Episode {
  constructor(key, seed) {
    this.key = key;
    this.seed = seed;
    this.takes = G.diff.takes;
    this.stage = 0;
    this.phase = 'idle';
    this.pt = 0;
    this.comboP = 0;
    this.comboT = 0;
    this.lastType = '';
    this.time = 0;
    this.bestCombo = 1;
    this.kills = 0;
    this.heads = 0;
    this.kicksK = 0;
    this.lost = 0;
    this.calm = 0;
    this.atk = new Attacks(this);
    this.targetsX = [];
    this.sd = 0;
  }
  mult() {
    return Math.min(5, 1 + Math.floor(this.comboP));
  }
  // ---- clock events: shown at the source and on the phone in the same step ----
  gain(n, x, y, z, tag, quiet) {
    if (G.live || this.key === 'range') G.clock = Math.min(G.cap(), G.clock + n);
    const t = tag || '+' + n;
    G.fx.time(t, x, y, z);
    G.phone.gain(t === '+.5' ? '+0.5' : t);
    G.vm.phoneBump = 1;
    if (!quiet) G.audio.chime(n, this.mult());
    this.gained = (this.gained || 0) + n;
  }
  loss(n, x, y, z) {
    G.clock = Math.max(0, G.clock - n);
    G.fx.time('-' + n, x, y, z);
    G.phone.hit('-' + n);
    G.audio.play('loss');
    this.lossT = (this.lossT || 0) + n;
    this.comboP = Math.max(0, this.comboP - 1);
    this.comboT = Math.min(this.comboT, 1.5);
  }
  kill(e, type, at) {
    const s = SEC[type] ?? 2;
    if (type === 'head') this.heads++;
    if (type === 'kick' || type === 'hazard' || type === 'finisher') this.kicksK++;
    if (type !== 'self') {
      this.kills++;
      this.comboP = Math.min(5, this.comboP + (type !== this.lastType ? 1 : 0.6));
      this.lastType = type;
      this.comboT = 3.4;
      G.score += PTS[type] * this.mult();
      this.bestCombo = Math.max(this.bestCombo, this.mult());
      G.audio.combo = this.mult();
      this.gain(s, at.x, Math.max(at.y, 0.8), at.z);
      this.lastKillT = G.time;
    }
    if (type === 'head' && G.upg.b === 'bullet') G.btT = 0.85;
    this.onKill?.(e, type, at);
    if (!G.headless && type !== 'self') {
      const W = {
        head: ['BAM!', 'KRAK!', 'SPLAT!'],
        body: ['BAM!', 'KRAK!'],
        kick: ['WHAM!', 'BOOT!'],
        finisher: ['KA-CHUNK'],
      }[type];
      if (W && R() < (type === 'finisher' ? 1 : 0.55))
        G.fx.word(W[(R() * W.length) | 0], at.x + rr(-0.4, 0.4), at.y - 0.55, at.z, type === 'finisher' ? 2 : 1);
      if (type === 'finisher') G.fx.flash(0.3);
    }
  }
  soda(s) {
    this.gain(GAIN.soda, s.x, s.y + 0.4, s.z);
    G.score += 50 * this.mult();
    G.audio.play('soda');
    G.fx.sparks(s.x, s.y, s.z, 6, 0x9ff5ff, 4);
  }
  blast(x, y, z, r, d, src, from) {
    for (const e of [...G.enemies])
      if (e !== from && e.alive && !e.boss) {
        const dx = e.x - x,
          dz = e.z - z,
          l = Math.hypot(dx, dz, e.y + 1 - y);
        if (l < r) {
          const h = Math.hypot(dx, dz) || 1;
          const dir = { x: dx / h, z: dz / h, y: 0.4 };
          if (e.shield) e.dropShield(dir);
          e.hurt(d * clamp(1.3 - l / r, 0.4, 1), 'torso', dir, 'hazard', { force: 8 });
          if (e.alive) e.launch(dir.x * 9, 4, dir.z * 9);
        }
      }
    for (const t of this.targets())
      if (t.part && Math.hypot(t.x - x, t.y - y, t.z - z) < r + 0.6)
        t.takeHit(d * 0.6, 'part', { x: 0, y: 1, z: 0 }, { x: t.x, y: t.y, z: t.z });
    for (const c of G.world.query(x - r, z - r, x + r, z + r).slice()) {
      if (c.kind === 'glass') c.ref.break({ x: 0, z: 0 });
      else if (c.kind === 'prop' && c.ref.d.hp < 100 && Math.hypot((c.x0 + c.x1) / 2 - x, (c.z0 + c.z1) / 2 - z) < r)
        G.world.breakProp(c.ref, null, false);
    }
  }
  finisher(e, dir) {
    if (G.cine) return;
    e.drop();
    e.invuln = true;
    e.state = 'stagger';
    e.stagDur = 9;
    e.t = 0;
    G.cine = { t: 0, e, dir, done: false };
    G.hud.card('FINISHER!', '', 'fin', 0.75);
    G.audio.play('finisher');
    G.stats.fin++;
  }
  cineStep(h) {
    const c = G.cine;
    c.t += h;
    if (!c.done && c.t > 0.16) {
      c.done = true;
      const e = c.e;
      e.invuln = false;
      e.vx = c.dir.x * 10;
      e.vz = c.dir.z * 10;
      e.vy = 4;
      G.fx.shake(0.9);
      const x = e.x,
        y = e.y + 1.1,
        z = e.z;
      G.fx.coolant(x, y, z, c.dir.x, 0.8, c.dir.z, 26, 8);
      G.fx.glow(x, y, z, 5, PAL.mag, 0.2, 0.8);
      G.fx.sprite({ tex: 'hit', x, y, z, size: 3.2, life: 0.16, r: 1, gg: 0.95, b: 0.9, ease: 'pop' });
      e.die('finisher', { ...c.dir, y: 0.5 }, 12, R() < 0.5 ? 'katana' : 'shred');
    }
    if (c.t > 0.62) G.cine = null;
  }
  targets() {
    return this.targetsX;
  }
  autoGoal() {
    return null;
  }
  // ---- life cycle ----
  begin() {
    G.score = 0;
    this.startStage(0);
  }
  resetWorldState() {
    timers.length = 0;
    G.fx.clear();
    G.shots.clear();
    G.dir.reset();
    G.audio.stopWhines();
    for (const e of G.enemies) e.remove();
    G.enemies.length = 0;
    this.targetsX.length = 0;
    this.atk.clear();
    G.cine = null;
    G.btT = 0;
    G.world.anchors = [];
    G.auto.reset();
    this.bossRef = null;
    G.hud.boss('', null);
    G.world.pitY = undefined;
    G.vm.endSpecial();
    G.vm.raise = 0;
    G.vm.kickT = -1;
    G.vm.reloadT = -1;
    G.world.gates = [];
  }
  startStage(i, retry) {
    this.stage = i;
    this.resetWorldState();
    this.build(i, retry);
    this.phase = 'lift';
    if (this.key === 'pilot' && i < 6) G.hud.objective(`FLOOR ${i + 1}/6`, 'KEEP MOVING');
    if (this.key === 'rush') G.hud.objective(`SECTOR ${i + 1}/3`, 'HIT THE GATES', [0, 4]);
    if (this.key === 'freight') G.hud.objective(`LEG ${i + 1}/3`, 'DEFEND THE RELAY');
    this.pt = 0;
    G.live = false;
    G.clock = G.cap();
    this.comboP = 0;
    this.comboT = 0;
    G.audio.combo = 0;
    G.phone.bump = 0;
    this.calm = 0.9;
    this.retry = retry;
    this.stTime = 0;
    G.fx.flashK = 0;
  }
  go() {
    this.phase = 'live';
    G.live = true;
    this.pt = 0;
  }
  step(h, wdt) {
    // h real sim time, wdt world time
    this.pt += h;
    if (this.phase === 'lift') this.liftStep(h);
    if (this.phase === 'live') {
      if (!G.cine) {
        this.time += wdt;
        this.stTime += wdt;
        G.clock -= wdt * G.diff.drain;
        this.calm -= wdt;
        this.comboT -= wdt;
        if (this.comboT <= 0 && this.comboP > 0) {
          this.comboP = 0;
          G.audio.combo = 0;
        }
        this.minClock = Math.min(this.minClock ?? 99, G.clock);
      }
      this.liveStep(wdt, h);
      if (G.clock <= 0 && this.phase === 'live' && !G.cine) {
        G.clock = 0;
        this.die('FLATLINE');
      }
    } else if (this.phase === 'dying') {
      if (this.pt > 0.78) this.afterDeath();
    } else if (this.phase === 'clear') {
      this.clearStep(h, wdt);
    }
    this.atk.update(wdt);
    if (G.cine) this.cineStep(h);
  }
  liftStep(h) {
    const L = G.world.lift;
    const wait = this.retry ? 0.12 : 0.55;
    const open = clamp((this.pt - wait) / 0.13);
    if (L) {
      if (this.pt > wait && !L.snd) {
        L.snd = 1;
        L.col.on = false;
        G.world.touchNav(L.col);
        G.audio.play('lift');
        G.fx.shake(0.45);
        G.fx.sparks(0, 0.1, -3.7, 10);
      }
      for (const d of L.doors) {
        const k = easeOut(open);
        d.m.position.x = lerp(d.a[0], d.b[0], k);
        d.m.position.z = lerp(d.a[1], d.b[1], k);
      }
    }
    if (open >= 1) this.go();
  }
  liveStep() {}
  clearStep() {}
  die(why) {
    if (this.phase !== 'live') return;
    this.phase = 'dying';
    this.pt = 0;
    G.live = false;
    const p = G.player;
    p.alive = false;
    p.dead = 0;
    this.takes--;
    this.lost++;
    G.audio.stopWhines();
    G.audio.play('bossdown', { v: 0.5 });
    G.hud.card(
      this.takes > 0 ? 'CUT!' : 'DEAD AIR',
      this.takes > 0 ? `${this.takes} TAKE${this.takes > 1 ? 'S' : ''} LEFT` : why,
      'red',
      this.takes > 0 ? 0.7 : 1.2,
    );
  }
  afterDeath() {
    if (this.takes > 0) {
      G.audio.play('tape');
      G.static_ = 0.35;
      this.startStage(this.stage, true);
      G.hud.card(null);
    } else this.finish(false);
  }
  finish(win, where) {
    G.live = false;
    this.phase = 'done';
    G.game.finish(this, win, where || this.whereText());
  }
  whereText() {
    return `STAGE ${this.stage + 1}`;
  }
  clearStage(t = 0.55) {
    if (this.phase !== 'live') return;
    this.phase = 'clear';
    this.pt = 0;
    this.clearT = t;
    G.live = false;
    G.audio.stopWhines();
    G.shots.clear();
    G.player.iframe = 9;
  }
  afterClear(up) {
    const n = this.stage + 1;
    const next = () => this.startStage(n);
    if (up && !G.headless) {
      this.phase = 'wait';
      G.ui.upgrade(up, (k) => {
        this.applyUp(up, k);
        G.state = 'play';
        next();
        G.game.regrab();
      });
    } else {
      if (up) this.applyUp(up, G.autoUp?.[up] || (up === 'a' ? 'slugs' : 'over'));
      next();
    }
  }
  applyUp(t, k) {
    G.upg[t] = k;
    G.calcGun();
    G.player.ammo = G.gunStats.mag;
    G.hud.c.tk = null;
  }
  spawnEnemy(kind, x, y, z, o = {}) {
    const e = new Enemy(kind, x, y, z, o);
    G.enemies.push(e);
    return e;
  }
  // pick a hidden, reachable cell near the player for reinforcements and stragglers
  hiddenCell(dMin = 7, dMax = 14, m) {
    const w = G.world,
      p = G.player,
      n = w.nav;
    const f = G.dir.fieldP();
    for (let i = 0; i < 40; i++) {
      const a = R() * TAU,
        d = rr(dMin, dMax);
      const x = p.x + Math.sin(a) * d,
        z = p.z + Math.cos(a) * d;
      const c = w.cellOf(x, z);
      if (c < 0 || n.t[c] !== 1 || f[c] > 420) continue;
      const mo = w.modAt(x, z);
      if (!mo || (m && mo !== m)) continue;
      const beh = (x - p.x) * p.fx + (z - p.z) * p.fz < d * 0.35;
      if (i < 26 && !beh && w.clearLine(p.x, p.y + 1.5, p.z, x, 1.2, z)) continue;
      return { x, z };
    }
    return null;
  }
}
// ============ 1. PILOT EPISODE ============
const FLOOR_SETS = ['lobby', 'arcade', 'servers', 'arcade', 'servers', 'roof'];
export class Pilot extends Episode {
  constructor(seed) {
    super('pilot', seed);
  }
  build(i, retry) {
    if (i >= 6) return this.buildBoss(retry);
    const set = FLOOR_SETS[i],
      n = G.diff.count;
    buildFloor((this.seed * 131 + i * 9973) >>> 0, set, i, n);
    G.audio.setSong(set);
    const w = G.world;
    this.total = n;
    this.dead = 0;
    this.exitOpen = false;
    this.mods = w.mods.filter((m) => m.idx != null);
    this.queue = [];
    this.enter = 0;
    this.strayT = 0;
    const rng = new RNG(this.seed * 17 + i * 101);
    const ok = (r) => (r === 'runner' ? i >= 1 : r === 'camera' ? i >= 2 : true);
    const cnt = this.mods.map(() => 1);
    let left = n - cnt.length;
    const max = this.mods.map((m) => m.spawns.length);
    let g = 0;
    if (i === 0 && left > 0) {
      cnt[1]++;
      left--;
    }
    while (left > 0 && g++ < 200) {
      const k = rng.int(0, cnt.length - 1);
      if (cnt[k] < max[k] && cnt[k] < (n > 8 ? 4 : 3)) {
        cnt[k]++;
        left--;
      }
    }
    this.mods.forEach((m, k) => {
      for (let j = 0; j < cnt[k]; j++) {
        const s = m.spawns[j];
        const role = ok(s.role) ? s.role : s.role === 'camera' ? 'usher' : rng.chance(0.4) ? 'bouncer' : 'usher';
        this.queue.push({ role, s, m: k });
      }
    });
    G.player.reset(0, -1.1, 0);
    G.player.special = G.player.special || 'katana';
    w.fogD = null;
    if (!retry) G.hud.card(`FLOOR ${i + 1}`, SET_NAMES[set], '', 1.15);
    this.field = null;
    this.fieldT = 0;
  }
  whereText() {
    return this.stage >= 6 ? 'STUDIO 7' : `FLOOR ${this.stage + 1} OF 6`;
  }
  liveStep(dt, h) {
    if (this.stage >= 6) return this.bossStep(dt);
    const p = G.player,
      w = G.world;
    const m = w.modAt(p.x, p.z);
    if (m && m.idx != null) this.enter = Math.max(this.enter, m.idx);
    let alive = 0;
    for (const e of G.enemies) if (e.alive) alive++;
    for (let i = 0; i < this.queue.length && alive < G.diff.cap; i++) {
      const q = this.queue[i];
      if (q.m > this.enter + 1 || (q.m === this.enter + 1 && this.enterDist(q.m) > 15)) continue;
      this.queue.splice(i--, 1);
      alive++;
      let { x, z } = q.s;
      let o = { ...q.s, yaw: Math.atan2(p.x - x, p.z - z) };
      if (
        q.m < this.enter ||
        (q.m === this.enter && w.clearLine(p.x, p.y + 1.5, p.z, x, 1.2, z) && this.pt > 1 && !q.s.emerge)
      ) {
        const c = this.hiddenCell(6, 13);
        if (c) {
          x = c.x;
          z = c.z;
          o = { yaw: 0 };
        }
      }
      this.spawnEnemy(q.role, x, q.role === 'camera' ? 1.3 : o.y || 0, z, o);
    }
    // stragglers come to the player rather than forcing a backtrack
    this.strayT -= dt;
    if (this.strayT <= 0) {
      this.strayT = 0.5;
      for (const e of G.enemies)
        if (e.alive && e.state !== 'launched' && !e.see) {
          const far = Math.hypot(e.x - p.x, e.z - p.z);
          e.strayN =
            far > 17 ||
            (e.awake && e.lastSeen > (far > 6 ? 3.2 : 6)) ||
            (this.queue.length === 0 && !e.awake && e.modI < this.enter)
              ? (e.strayN || 0) + 1
              : 0;
          if (e.strayN > 3) {
            const c = this.hiddenCell(5, 11);
            if (c) {
              e.x = c.x;
              e.z = c.z;
              e.y = e.fly ? 1.3 : 0.02;
              e.vy = 0;
              e.strayN = 0;
              e.lastSeen = 0;
              e.goal = null;
              e.spawn = {};
              e.wake();
              G.audio.at('alert', e.x, 1.5, e.z);
            }
          }
        } else e.strayN = 0;
    }
    if (this.dead >= this.total && !this.exitOpen) {
      this.exitOpen = true;
      w.exitDoor.locked = false;
      w.touchNav(w.exitDoor.col);
      G.audio.play('ding');
      G.hud.toast('EXIT UNLOCKED — BOOT IT', 'teal');
    }
    if (w.exitDoor.open) {
      const e = w.exitPt;
      if (Math.hypot(p.x - e.x, p.z - e.z) < 2.6 || (this.doorT = (this.doorT || 0) + h) > 0.75) {
        this.doorT = 0;
        if (G.live) this.clearStage(0.4);
      }
    }
    const left = this.total - this.dead;
    G.hud.objective(
      `FLOOR ${this.stage + 1}/6`,
      left > 0 ? `${left} THREAT${left > 1 ? 'S' : ''} LEFT` : 'KICK THE EXIT DOOR',
      [this.dead, this.total],
    );
  }
  enterDist(k) {
    const m = this.mods[k],
      p = G.player;
    return Math.hypot(Math.max(m.x0 - p.x, 0, p.x - m.x1), Math.max(m.z0 - p.z, 0, p.z - m.z1));
  }
  lockMsg() {
    const l = this.total - this.dead;
    return `LOCKED — ${l} LEFT`;
  }
  onKill(e) {
    if (this.stage < 6) this.dead++;
  }
  clearStep(h) {
    if (this.stage >= 6) return this.collapse(h);
    G.gfx.U.uFade.value = clamp(this.pt / this.clearT) * 0.9;
    if (this.pt > this.clearT) {
      G.gfx.U.uFade.value = 0;
      this.phase = 'wait';
      this.afterClear(this.stage === 1 ? 'a' : this.stage === 3 ? 'b' : null);
    }
  }
  onDoor(d) {
    if (d.exit) {
      this.doorT = 0;
      this.boot = true;
    }
  }
  routeTo() {
    const p = G.player,
      w = G.world;
    if (this.exitOpen)
      return {
        x: w.exitDoor.open ? w.exitPt.x : w.exit.x,
        z: w.exitDoor.open ? w.exitPt.z : w.exit.z,
        exit: true,
        label: 'EXIT',
      };
    let b = null,
      bd = 1e9;
    for (const e of G.enemies)
      if (e.alive) {
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < bd) {
          bd = d;
          b = e;
        }
      }
    const cur = this.mods[this.enter];
    if (b && (b.awake || bd < 13)) return { x: b.x, z: b.z, label: 'THREAT', e: b };
    if (this.queue.length) {
      const m = this.mods[Math.min(this.enter, this.mods.length - 1)];
      const nx = this.mods[this.enter + 1];
      if (nx) return { x: (nx.x0 + nx.x1) / 2, z: (nx.z0 + nx.z1) / 2, label: 'NEXT ROOM' };
    }
    if (b) return { x: b.x, z: b.z, label: 'THREAT', e: b };
    return { x: w.exit.x, z: w.exit.z, label: 'EXIT' };
  }
  guide() {
    if (this.stage >= 6) return null;
    const r = this.routeTo();
    this.gT = (this.gT || 0) - 0.016;
    const p = G.player;
    if (this.gT <= 0) {
      this.gT = 0.15;
      this._gf = G.world.field(r.x, r.z, 'player', this._gf);
      const q = G.world.descend(this._gf, p.x, p.z, 9, this._go || (this._go = {}), 'player');
      if (q) this._g = { lx: q.x, lz: q.z, d: q.d };
    }
    const g = this._g || {};
    const direct = r.e && r.e.see;
    return { ...r, lx: direct ? r.x : (g.lx ?? r.x), lz: direct ? r.z : (g.lz ?? r.z), d: direct ? undefined : g.d };
  }
  autoGoal() {
    if (this.stage >= 6) return this.bossGoal();
    const r = this.routeTo();
    return { x: r.x, z: r.z, run: r.exit };
  }
  // ---- Studio 7 ----
  buildBoss(retry) {
    const w = G.world;
    w.clear();
    applySet('lobby', { fogD: 0.013 });
    shared.uFog.value.setHex(0x331a5c);
    G.audio.setSong('boss');
    const b = new MB('lobby', new RNG(this.seed + 77), 0, 0, 0, 1);
    b.shell(-11, 11, 21, 10, { noS: false, ops: [], open: true, fp: 3, fg: 0.9 });
    studioDress(b);
    b.fan('W', -5.5, 1.75, 1.45);
    b.fan('E', -5.5, 1.75, 1.45);
    b.panel('W', -11.5);
    b.panel('E', -11.5);
    b.prop('vend0', -10.2, -1.6, Math.PI / 2);
    b.prop('vend1', 10.2, -1.6, -Math.PI / 2);
    b.prop('crate', -4.6, -8, 0.2);
    b.prop('crate', 4.8, -8.4, 0.5);
    b.prop('barrel', -7.6, -8.8);
    b.prop('barrel', 7.4, -9);
    b.finish('studio');
    w.lift = null;
    this.boss = new Producer(this, 0, -16.6);
    w.buildNav();
    G.player.reset(0, -1.6, 0);
    this.bossRef = this.boss;
    this.targetsX.push(...this.boss.targets());
    this.addT = 1.5;
    this.sodaT = 9;
    this.introB = !retry;
    this.dead = 0;
    this.phase = 'lift';
  }
  liftStep(h) {
    if (this.stage < 6) return super.liftStep(h);
    const D = this.introB ? 2 : 0.25;
    if (this.introB) {
      G.cineCam = { t: this.pt, k: 'producer' };
      if (this.pt < 0.05) G.hud.card('THE PRODUCER', 'HE GREENLIT YOUR FUNERAL', '', 1.7);
    }
    G.hud.objective('STUDIO 7', 'DESTROY THE CAMERA ARMS', [0, 4]);
    this.boss.intro(clamp(this.pt / D));
    if (this.pt > D) {
      G.cineCam = null;
      this.go();
      this.calm = 1;
    }
  }
  bossStep(dt) {
    this.boss.update(dt);
    G.hud.boss('THE PRODUCER', this.boss.frac());
    G.hud.objective('STUDIO 7', this.boss.phase === 0 ? `DESTROY THE CAMERA ARMS` : 'SHOOT THE REACTOR', [
      4 - this.boss.armsLeft(),
      4,
    ]);
    keepAdds(this, dt, 5);
    respawnSoda(this, dt, [
      [-10.2, -1.6, Math.PI / 2],
      [10.2, -1.6, -Math.PI / 2],
    ]);
    if (this.boss.dead) {
      this.clearStage(4.2);
      this.boss.collapse();
      for (const e of G.enemies)
        if (e.alive) {
          e.drop();
          e.die('self', { x: 0, y: 1, z: 0 }, 3, 'zap');
        }
    }
  }
  bossGoal() {
    return { x: 0, z: -7, orbit: 5.2 };
  }
  dodgeHint() {
    return this.atk.jumpNow();
  }
  collapse(h) {
    const t = this.pt;
    const p = G.player;
    if (this.colT === undefined || t < 0.05) {
      this.colT = 0;
      G.hud.boss('', null);
      G.hud.card('SHOW CANCELLED', 'GET OUT', '', 1.6);
    }
    this.boss.collapseStep(h, t);
    G.fx.shake(0.28 + 0.25 * Math.sin(t * 7));
    this.colT -= h;
    if (this.colT <= 0) {
      this.colT = rr(0.1, 0.24);
      const a = R() * TAU,
        d = rr(2.4, 9);
      const x = clamp(p.x + Math.sin(a) * d, -10, 10),
        z = clamp(p.z + Math.cos(a) * d, -20, -1);
      for (let i = 0; i < 5; i++)
        G.fx.bit(
          'chunk',
          x + rr(-0.6, 0.6),
          9.5,
          z + rr(-0.6, 0.6),
          rr(-1, 1),
          -4,
          rr(-1, 1),
          rr(0.3, 0.9),
          [0x4b4670, 0x2f2558, PAL.mag, PAL.teal][i % 4],
          { sy: rr(0.2, 0.6), life: 3 },
        );
      setTimeout0(() => {
        G.fx.smoke(x, 0.3, z, 6, 0xb7a9d8, 0.8);
        G.audio.at('slam', x, 0, z);
      }, 0.7);
      if (R() < 0.4) (G.fx.boom(rr(-9, 9), rr(2, 7), rr(-19, -12), 2.5), G.audio.at('boom', 0, 4, -15, 0.8));
    }
    if (t > 3.4) G.gfx.U.uFade.value = clamp((t - 3.4) / 0.7);
    if (t > 4.2) {
      G.gfx.U.uFade.value = 0;
      this.finish(true);
    }
  }
}
function studioDress(b) {
  const g = b.solid;
  for (let i = -1; i <= 1; i++) {
    g.box(i * 7.2, 5.6, -20.9, 6.6, 7, 0.1, 0x241a48);
    b.sign('scr0', i * 7.2, 5.6, -20.8, 6.2, 6.4, 0, { e: 0.5, p: 2 });
  }
  for (let i = -3; i <= 3; i++) {
    g.box(i * 3.2, 9.2, -10, 0.16, 0.16, 21, 0x1c1630);
  }
  for (let j = 0; j < 4; j++) g.box(0, 9.3, -3 - j * 5, 22, 0.2, 0.2, 0x1c1630);
  for (const [x, z, c] of [
    [-6, -6, PAL.mag],
    [6, -6, PAL.teal],
    [-6, -13, PAL.teal],
    [6, -13, PAL.mag],
    [0, -9.5, 0xffe9f2],
  ]) {
    g.cyl(x, 8.8, z, 0.34, 0.6, 0x1c1630, { seg: 10, top: 0.7 });
    g.cyl(x, 8.45, z, 0.3, 0.06, c, { seg: 10, e: 1 });
    b.shaftQ(x, 0, 8.4, z, 1.1, 0, c, 4);
    b.shaftQ(x, 0, 8.4, z, 1.1, Math.PI / 2, c, 4);
    b.light(x, 4.5, z, 9, c, 0.8);
  }
  b.sign('n_applause', -10.9, 5.4, -8.5, 4, 1.4, Math.PI / 2, { e: 0.95, p: 1 });
  b.sign('n_onair', 10.9, 5.4, -8.5, 4, 1.4, -Math.PI / 2, { e: 0.95 });
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      g.cbox(s * 10.4, 0.35, -13.6 - i * 1.2, 0.8, 0.7, 0.9, 0.08, PAL.mag, { g: 0.3 });
      g.cbox(s * 10.75, 1, -13.6 - i * 1.2, 0.18, 0.9, 0.9, 0.06, PAL.mag, { g: 0.3 });
    }
  b.box(0, 0.0, -13.2, 12, 0.02, 0.2, PAL.white, { nc: true, e: 0.6 });
  b.dress();
}
export function keepAdds(ep, dt, base) {
  ep.addT -= dt;
  let n = 0;
  for (const e of G.enemies) if (e.alive && !e.boss) n++;
  const want = Math.min(
    G.diff.cap - 1,
    base >= 5 ? G.diff.slots + (G.clock < 5 ? 2 : 1) : 2 + (G.diff.key === 'dead' ? 1 : 0) + (G.clock < 5.5 ? 1 : 0),
  );
  if (ep.addT <= 0 && n < want) {
    ep.addT = (G.clock < 5 ? 1 : base >= 5 ? 2.4 : 2) * (G.diff.key === 'dead' ? 0.8 : 1);
    const c = ep.hiddenCell(6, 13);
    if (c) {
      const k = R();
      const e = ep.spawnEnemy(
        k < 0.62 ? 'usher' : k < 0.82 ? 'runner' : k < 0.92 ? 'bouncer' : 'camera',
        c.x,
        0.02,
        c.z,
        { yaw: Math.atan2(G.player.x - c.x, G.player.z - c.z) },
      );
      if (e.fly) e.y = 1.3;
      G.fx.smoke(c.x, 0.8, c.z, 6, 0xd8b7ff, 0.5);
      e.wake();
    }
  }
}
export function respawnSoda(ep, dt, spots) {
  ep.sodaT -= dt;
  if (ep.sodaT <= 0) {
    ep.sodaT = 9;
    for (const [x, z, y] of spots) {
      if (
        !G.world.items.some((i) => i.alive && i.soda && Math.hypot(i.x - x, i.z - z) < 1) &&
        Math.hypot(G.player.x - x, G.player.z - z) > 2.5
      ) {
        const it = G.world.addProp(R() < 0.5 ? 'vend0' : 'vend1', x, 0, z, y);
        if (it) {
          G.world.touchNav(it.col);
          G.audio.at('ding', x, 1, z, 0.6);
        }
        break;
      }
    }
  }
}
// ============ 2. RATINGS RUSH ============
const SEGL = 27;
const SEGS = {
  gap(b) {
    hall(b, [[-4.5, -15.4, 4.5, -12.2]]);
    b.anchor(0, 4.1, -17.6);
    b.spawn('usher', 2.6, -20);
    b.spawn('camera', -2, -22, { y: 2.4 });
    b.prop('crate', -3.6, -6.6, 0.2);
  },
  slalom(b) {
    hall(b, []);
    for (const [x, z] of [
      [-2.2, -7],
      [2.2, -12],
      [-2.2, -17],
    ]) {
      b.box(x, 0, z, 4.6, 2.9, 0.7, b.set.low, { p: 1, g: 0.3 });
      b.box(x, 2.9, z, 4.7, 0.1, 0.8, b.set.trim, { nc: true, e: 1 });
      b.sign('n_floor', x, 1.8, z + 0.37, 2.4, 0.8, 0, { e: 0.9 });
    }
    b.spawn('usher', 2.8, -8.6);
    b.spawn('runner', -2.6, -20);
    b.anchor(0, 4.2, -21);
  },
  lasers(b) {
    hall(b, []);
    b.laser(-6, 1.12);
    b.laser(-11.5, 0.42);
    b.laser(-17, 1.12);
    b.spawn('usher', -2.4, -14);
    b.spawn('usher', 2.6, -20.4);
    b.prop('barrel', 3.4, -9);
  },
  pits(b) {
    hall(
      b,
      [
        [-4.5, -9.4, -1.2, -6.4],
        [1.4, -13.2, 4.5, -10],
        [-3, -18.4, 1, -15.4],
      ],
      4,
    );
    b.anchor(1, 4.2, -19.6);
    b.spawn('usher', 0, -13.6);
    b.spawn('camera', 0, -21.5, { y: 2.6 });
  },
  crates(b) {
    hall(b, []);
    for (let i = 0; i < 6; i++) b.prop('crate', -3.9 + i * 1.02, -9.6, 0);
    b.prop('barrel', 2.4, -9.6);
    for (let i = 0; i < 5; i++) b.prop('crate', 4 - i * 1.02, -16.6, 0);
    b.spawn('bouncer', 1.5, -13);
    b.spawn('usher', -3, -20);
    b.spawn('runner', 2.8, -21);
  },
  fans(b) {
    hall(b, []);
    b.fan('W', -9);
    b.fan('E', -14);
    b.spawn('bouncer', -1, -10);
    b.spawn('usher', 2, -15.4);
    b.spawn('runner', 0, -20.5);
    b.box(0, 0, -12, 1.6, 1.1, 1.6, b.set.low, { p: 1, g: 0.3 });
  },
};
function hall(b, holes, fp) {
  b.shell(-4.5, 4.5, SEGL, 5.2, { skip: ['N', 'S'], noS: true, holes, fp });
}
MB.prototype.anchor = function (x, y, z) {
  const p = this.W(x, z);
  this.solid.add(P.torus(0.16, 6, 14), M(x, y, z, 0, 0, 0, 0.9), PAL.teal, { e: 1 });
  this.solid.cyl(x, (y + this.H) / 2 + 0.2, z, 0.03, this.H - y - 0.3, 0x1c1630, { seg: 6 });
  const a = { anchor: true, x: p[0], y, z: p[1], aimPos: (v) => v.set(p[0], y - 0.3, p[1]) };
  (G.world.anchors ||= []).push(a);
  this.light(x, y, z, 4, PAL.teal, 0.7);
};
export class Rush extends Episode {
  constructor(seed) {
    super('rush', seed);
    this.sectors = 3;
  }
  build(i, retry) {
    const w = G.world;
    w.clear();
    const set = ['arcade', 'servers', 'roof'][i];
    applySet(set, { fogD: 0.017 });
    G.audio.setSong(set);
    G.world.anchors = [];
    const rng = new RNG(this.seed * 53 + i * 777);
    const names = rng.shuffle(Object.keys(SEGS));
    if (i === 0) names.sort((a, b) => (a === 'gap' ? -1 : b === 'gap' ? 1 : 0));
    let b = new MB(set, rng, 0, 0, 0, 1);
    b.shell(-4.5, 4.5, 6, 5.2, { skip: ['N'], noS: true, open: false });
    b.dress();
    b.finish('start');
    this.sg = [];
    w.gates = [];
    this.gi = 0;
    const N = G.diff.key === 'dead' ? 3 : G.diff.key === 'prime' ? 2 : 1;
    for (let j = 0; j < 4; j++) {
      b = new MB(set, rng, 0, -6 - j * SEGL, 0, rng.chance(0.5) ? -1 : 1);
      SEGS[names[j]](b);
      b.dress();
      const gx = rng.range(-1.3, 1.3);
      const zz = -SEGL + 2.4;
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? -4.5 : gx + 2.1,
          x1 = s < 0 ? gx - 2.1 : 4.5;
        b.box((x0 + x1) / 2, 0, zz, x1 - x0, 3.6, 0.4, b.set.low, { p: 6, a: 3 });
        b.box(gx + s * 2.1, 0, zz, 0.22, 3.9, 0.56, PAL.mag, { nc: true, e: 1, p: 12 });
      }
      b.box(gx, 3.6, zz, 9 > 4 ? 4.4 : 4, 0.5, 0.5, 0x241a48, { nc: true });
      b.sign('gate', gx, 3.86, zz + 0.27, 1.8, 0.6, 0, { e: 1 });
      const m = b.finish(names[j]);
      m.idx = j;
      const wx = b.W(gx, zz);
      w.gates.push({ x: wx[0], z: wx[1], n: i * 4 + j + 1, done: false, ring: this.ring(wx[0], wx[1]), seg: m });
      this.sg.push({ m, spawned: false, n: Math.min(N, m.spawns.length) });
    }
    const endZ = -6 - 4 * SEGL;
    b = new MB(set, rng, 0, endZ, 0, 1);
    b.shell(-4.5, 4.5, 8, 5.2, { skip: ['S'], noS: true });
    b.finish('end');
    this.endZ = endZ;
    this.mkShredder();
    w.buildNav();
    w.lift = null;
    G.player.reset(0, -1.4, 0);
    this.wz = 7.5;
    if (!retry) G.hud.card(`SECTOR ${i + 1}`, 'OUTRUN THE SHREDDER', '', 1.1);
    this.missed = 0;
    if (i === 0 && !retry) this.centers = 0;
    w.viewDist = 60;
  }
  ring(x, z) {
    const g = new GB();
    g.add(P.torus(0.05, 6, 28), M(0, 0, 0, 0, 0, 0, 3.1), PAL.acid, { e: 1 });
    g.add(P.torus(0.05, 6, 22), M(0, 0, 0, 0, 0, 0, 1.3), PAL.white, { e: 1 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.box(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0, 0.5, 0.06, 0.06, PAL.acid, { e: 1, rz: a });
    }
    const m = new THREE.Mesh(g.build(), G.world.mSolid);
    m.position.set(x, 1.75, z);
    G.world.root.add(m);
    return m;
  }
  mkShredder() {
    const g = new THREE.Group();
    G.world.root.add(g);
    this.drums = [];
    for (let i = 0; i < 4; i++) {
      const b = new GB();
      b.cyl(0, 0, 0, 0.52, 9, 0x6b6496, { rz: Math.PI / 2, seg: 10, g: 0.92 });
      for (let k = 0; k < 15; k++)
        for (let j = 0; j < 5; j++) {
          const a = (j / 5) * TAU + k * 0.4;
          b.add(
            P.cone(4),
            M(-4.2 + k * 0.6, Math.sin(a) * 0.66, Math.cos(a) * 0.66, Math.PI / 2 - a, 0, 0, 0.3, 0.5, 0.16),
            0xd9d6ee,
            { g: 0.95 },
          );
        }
      const m = new THREE.Mesh(b.build(), G.world.mSolid);
      m.position.y = 0.5 + i * 1.12;
      g.add(m);
      this.drums.push(m);
    }
    const f = new GB();
    f.box(0, 2.4, 0.9, 9, 5.2, 0.3, PAL.red, { p: 8, a: 5, e: 0.5 });
    for (const s of [-1, 1]) f.box(s * 4.3, 2.4, 0.2, 0.3, 5, 1.2, 0x1c1630);
    f.box(0, 4.95, -0.2, 9, 0.3, 1.4, PAL.red, { e: 0.9, p: 12 });
    g.add(new THREE.Mesh(f.build(), G.world.mSolid));
    this.wall = g;
    this.wl = mkLight(0, 2, 0, 11, PAL.red, 1.1);
    G.world.lights.push(this.wl);
    this.hz = { type: 'shredder', x0: -5, x1: 5, y0: -1, y1: 6, z0: 0, z1: 3 };
    G.world.hazards.push(this.hz);
  }
  whereText() {
    return `GATE ${this.stage * 4 + this.gi} OF 12`;
  }
  liftStep(h) {
    this.moveWall(0, h);
    const D = this.retry ? 0.25 : 0.7;
    if (this.pt > D) {
      this.go();
      this.calm = 0.8;
      G.audio.play('lift');
    }
  }
  moveWall(dt, h) {
    const p = G.player,
      d = this.wz - p.z;
    const base = 5.7 * G.diff.shredder;
    const v = d > 17 ? 11 : d > 9 ? base * 1.12 : base * 0.94;
    this.wz -= v * dt;
    this.wall.position.set(0, 0, this.wz);
    this.drums.forEach((m, i) => (m.rotation.x -= (i % 2 ? -1 : 1) * h * 13));
    this.wl.z = this.wz - 1.5;
    this.hz.z0 = this.wz - 0.6;
    this.hz.z1 = this.wz + 3;
    if (!G.headless) {
      if (R() < h * 30) G.fx.sparks(rr(-4, 4), rr(0.2, 4), this.wz - 0.6, 3, 0xff9a60, 7);
      if ((this.sT = (this.sT || 0) - h) < 0) {
        this.sT = 0.42;
        G.audio.at('shred', p.x, 1.5, this.wz, 0.55);
      }
      if (d < 8) G.fx.shake(0.12 * (1 - d / 8) + 0.02);
    }
  }
  liveStep(dt, h) {
    const p = G.player,
      w = G.world;
    this.moveWall(dt, h);
    if (p.z > this.wz - 0.75 && !G.god) {
      p.vz = -9;
      G.fx.coolant(p.x, 1.2, p.z, 0, 0.5, -1, 20, 6);
      G.fx.word('SHRED!', p.x, 1.8, p.z - 2, 2);
      G.audio.play('shred');
      return this.die('SHREDDED');
    }
    for (const s of this.sg)
      if (!s.spawned && p.z - 24 < s.m.z1) {
        s.spawned = true;
        for (let i = 0; i < s.n; i++) {
          const q = s.m.spawns[i];
          const e = this.spawnEnemy(q.role, q.x, q.role === 'camera' ? 1.4 : 0, q.z, { yaw: 0 });
        }
      }
    for (const e of G.enemies)
      if (e.alive && e.z > this.wz - 0.5) {
        G.fx.coolant(e.x, e.y + 1, this.wz - 0.7, 0, 0.6, -1, 18, 6);
        e.die('self', { x: 0, y: 0.5, z: -1 }, 6, 'shred');
      } else if (e.alive && !e.awake && p.z - e.z < 16) e.wake();
    const g = w.gates[this.gi];
    w.gates.forEach((q, i) => {
      q.ring.visible = !q.done;
      q.ring.rotation.z += h * (i === this.gi ? 1.6 : 0.4);
      const s = i === this.gi ? 1 + Math.sin(G.time * 8) * 0.04 : 0.82;
      q.ring.scale.setScalar(s);
    });
    if (g && p.z < g.z) {
      g.done = true;
      this.gi++;
      const off = Math.abs(p.x - g.x),
        c = off < 0.62;
      const n = c ? 4 : 3;
      if (off < 2.4) {
        this.gain(n, g.x, 2.6, g.z - 1.4);
        G.score += (c ? 250 : 150) * this.mult();
        this.comboP = Math.min(5, this.comboP + 0.5);
        this.comboT = 3.4;
        G.audio.combo = this.mult();
        G.audio.play('gate');
        if (c) {
          this.centers++;
          G.hud.toast('DEAD CENTER', 'mag');
        }
      }
      if (this.gi >= 4) {
        this.clearStage(0.6);
        return;
      }
    }
    G.hud.objective(`GATE ${this.stage * 4 + this.gi + 1}/12`, 'HIT THE CENTER', [this.gi, 4]);
  }
  clearStep(h, wdt) {
    this.moveWall(0, h);
    if (this.pt > this.clearT) {
      if (this.stage >= 2) return this.finish(true);
      this.phase = 'wait';
      this.afterClear(this.stage === 0 ? 'a' : 'b');
    }
  }
  guide() {
    const g = G.world.gates[this.gi];
    return g ? { x: g.x, z: g.z, label: `GATE ${g.n}`, exit: true } : null;
  }
  autoGoal() {
    const g = G.world.gates[this.gi];
    const p = G.player;
    if (!g) return null;
    return { x: g.x, z: g.z - (p.z - g.z < 2.5 ? 2 : 0.3), run: true };
  }
  frame() {
    const g = G.world.gates[this.gi],
      q = G.world.gates[this.gi + 1];
    if (g) {
      G.fx.quad('arrow', g.x, 4.55 + Math.sin(G.time * 6) * 0.12, g.z, 0.6, 1, 1, 1, 1, 'top', Math.PI);
      G.fx.beam(g.x, 0, g.z, g.x, 9, g.z, 0.1, 0.9, 0.88, 0.1, 0.5);
    }
    if (q) G.fx.quad('arrow', q.x, 4.5, q.z, 0.45, 0.5, 0.95, 0.9, 0.6, 'top', Math.PI);
  }
}
// ============ 3. FREIGHT ELEVATOR ============
export class Freight extends Episode {
  constructor(seed) {
    super('freight', seed);
    this.hull = 100;
    this.legHull = 100;
  }
  build(i, retry) {
    if (retry) this.hull = this.legHull;
    else this.legHull = this.hull;
    const w = G.world;
    w.clear();
    const set = ['servers', 'lobby', 'roof'][i];
    const S = applySet(set, { fogD: 0.02, fogH: 0 });
    G.audio.setSong(set);
    G.rain = i === 2;
    const b = new MB(set, new RNG(this.seed + i), 0, 0, 0, 1),
      g = b.solid,
      H = 7;
    this.H = H;
    b.x0 = -H;
    b.x1 = H;
    b.H = 6;
    b.grow(-H - 2, H + 2);
    b.grow(H + 2, -H - 2);
    b.floor(-H, -H, H, H, [], { p: 4, col: 0x4d6f96, g: 0.5 });
    for (const s of [-1, 1]) {
      b.box(s * (H - 0.15), 0, 0, 0.3, 0.05, H * 2, PAL.mag, { nc: true, p: 8, a: 6, e: 0.4 });
      b.box(0, 0, s * (H - 0.15), H * 2, 0.05, 0.3, PAL.mag, { nc: true, p: 8, a: 6, e: 0.4 });
      b.box(s * H, -0.9, 0, 0.3, 0.9, H * 2, 0x24336b, { nc: true, p: 6, a: 3 });
      b.box(0, -0.9, s * H, H * 2, 0.9, 0.3, 0x24336b, { nc: true, p: 6, a: 3 });
      for (const t of [-1, 1]) {
        b.box(s * (H - 0.5), 0, t * (H - 0.5), 0.7, 7, 0.7, 0x3a4f8c, { p: 6, a: 4 });
        g.rod(V3(s * (H - 0.5), 7, t * (H - 0.5)), V3(0, 13, 0), 0.09, 0x1c1630);
        b.box(s * (H - 0.5), 3, t * (H - 0.5), 0.76, 0.12, 0.76, PAL.teal, { nc: true, e: 1 });
        b.light(s * (H - 1.2), 3, t * (H - 1.2), 6, s * t > 0 ? PAL.teal : PAL.mag, 0.8);
      }
      b.box(s * (H - 0.5), 6.8, 0, 0.5, 0.4, H * 2, 0x24336b, { nc: true });
      b.box(0, 6.8, s * (H - 0.5), H * 2, 0.4, 0.5, 0x24336b, { nc: true });
    }
    // relay
    const c = w.addBox(-0.75, 0, -0.75, 0.75, 2.4, 0.75, { kind: 'relay', surf: 'metal' });
    g.cbox(0, 0.25, 0, 1.9, 0.5, 1.9, 0.1, 0x2f2558, { g: 0.4 });
    g.cbox(0, 1.1, 0, 1.3, 1.3, 1.3, 0.12, 0x3f7f9c, { g: 0.5 });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      g.push(M(0, 0, 0, 0, a, 0));
      g.box(0, 1.15, 0.66, 0.9, 0.7, 0.03, 0x101c2c, { p: 7 });
      g.pop();
    }
    g.cyl(0, 2.6, 0, 0.1, 1.9, 0xd9d6ee, { g: 0.92, seg: 8 });
    for (let k = 0; k < 4; k++)
      b.sign(
        'relay',
        Math.sin((k * Math.PI) / 2) * 0.67,
        1.98,
        Math.cos((k * Math.PI) / 2) * 0.67,
        1,
        0.34,
        (k * Math.PI) / 2,
        { e: 1 },
      );
    this.relayPos = { x: 0, z: 0, y: 0, h: 2.2 };
    b.light(0, 3.2, 0, 8, PAL.teal, 1);
    this.rings = [];
    for (let k = 0; k < 3; k++) {
      const q = new GB();
      q.add(P.torus(0.05, 5, 24), M(0, 0, 0, Math.PI / 2, 0, 0, 1.5 - k * 0.35), PAL.teal, { e: 1 });
      const m = new THREE.Mesh(q.build(), w.mSolid);
      m.position.y = 2.8 + k * 0.45;
      w.root.add(m);
      this.rings.push(m);
    }
    b.prop('crate', -3.8, -2.8, 0.2);
    b.prop('crate', 3.9, 3.2, 0.5);
    b.prop('crate', -3.2, 3.9, 0);
    b.prop('vend0', 5.2, -5.2, (-Math.PI / 4) * 0 - (Math.PI / 2) * 0);
    b.prop('vend1', -5.2, 5.2, Math.PI);
    b.finish('lift');
    const m = w.mods[0];
    w.buildNav(); // moving shaft
    this.shaft = [];
    for (let k = 0; k < 5; k++) {
      const q = new GB(),
        s2 = new GB();
      for (const a of [0, 1, 2, 3]) {
        q.push(M(0, 0, 0, 0, (a * Math.PI) / 2, 0));
        s2.push(M(0, 0, 0, 0, (a * Math.PI) / 2, 0));
        if (!(i === 2)) q.box(0, 0, -12, 24, 12, 0.3, S.wall, { p: i === 1 ? 2 : 6, a: 1 });
        q.box(0, 5.6, -11.7, 24, 0.5, 0.6, 0x1c1630);
        q.box(0, 5.3, -11.6, 24, 0.08, 0.3, a % 2 ? PAL.mag : PAL.teal, { e: 1 });
        for (const x of [-8, 8]) q.box(x, 0, -11.7, 0.6, 12, 0.5, 0x24336b, { p: 6, a: 2 });
        if ((k + a) % 2 === 0) {
          q.box(0, -1, -11.75, 4, 4, 0.2, 0x0d0a18);
          q.box(0, 1.2, -11.6, 4.4, 0.3, 0.3, PAL.mag, { e: 0.9 });
          q.box(0, -3.1, -11, 5, 0.3, 1.6, 0x4b4670, { g: 0.4 });
          s2.add(P.plane(), M(0, 2.3, -11.5, 0, 0, 0, 3.4, 1.15, 1), 0xffffff, {
            e: 0.9,
            uv: A['n_' + S.signs[(k + a) % S.signs.length]],
          });
        } else {
          s2.add(P.plane(), M(-4.4, 0, -11.8, 0, 0, 0, 2.6, 3.6, 1), 0xffffff, {
            e: 0.3,
            uv: A['poster' + ((k * 3 + a) % 8)],
          });
          for (let z = 0; z < 5; z++)
            q.cyl(3 + z * 0.35, 0, -11.6, 0.1, 12, [0x7a4d7c, 0x3d5c86][z % 2], { seg: 6, g: 0.4 });
        }
        q.pop();
        s2.pop();
      }
      const gr = new THREE.Group();
      gr.add(new THREE.Mesh(q.build(), w.mSolid), new THREE.Mesh(s2.build(), w.mSign));
      w.root.add(gr);
      this.shaft.push(gr);
    }
    this.scrollY = 0;
    for (const [x0, z0, x1, z1] of [
      [-H, -14, H, -H],
      [-H, H, H, 14],
      [-14, -14, -H, 14],
      [H, -14, 14, 14],
    ])
      w.hazards.push({ type: 'pit', x0, x1, z0, z1, y0: -30, y1: -0.6 });
    G.player.reset(0, 4.4, 0);
    this.legT = 20;
    this.spT = 0.3;
    this.wave = 0;
    w.lift = null;
    if (!retry) G.hud.card(`LEG ${i + 1} OF 3`, 'DEFEND THE RELAY', '', 1.15);
  }
  whereText() {
    return this.hull <= 0 ? 'RELAY DESTROYED' : `LEG ${this.stage + 1} OF 3`;
  }
  onProp() {}
  liftStep(h) {
    this.scroll(h);
    if (this.pt > (this.retry ? 0.25 : 0.8)) {
      this.go();
      this.calm = 0.5;
      G.audio.play('lift');
    }
  }
  scroll(h) {
    this.scrollY += h * 7.5;
    this.shaft.forEach((g, i) => {
      g.position.y = ((((i * 12 - this.scrollY) % 60) + 60) % 60) - 24;
    });
    this.rings.forEach((r, i) => {
      r.position.y = 2.7 + i * 0.42 + Math.sin(G.time * 3 + i) * 0.08;
      const s = 1 + 0.08 * Math.sin(G.time * 6 + i * 2);
      r.scale.setScalar(s);
    });
    G.gfx.sky.material.uniforms.uScroll.value = this.scrollY * 0.002;
  }
  hitRelay(n, e) {
    if (this.phase !== 'live') return;
    this.hull = Math.max(0, this.hull - n * (G.diff.key === 'rerun' ? 0.7 : G.diff.key === 'dead' ? 1.2 : 1));
    G.fx.sparks(rr(-0.6, 0.6), rr(0.8, 2), rr(-0.6, 0.6), 10, 0x9ff5ff, 7);
    G.audio.at('zap', 0, 1.4, 0, 0.8);
    G.hud.toast(`RELAY HIT — ${Math.ceil(this.hull)}%`, 'red');
    if (this.hull <= 0) {
      G.fx.boom(0, 1.4, 0, 4);
      G.audio.play('bossdown');
      this.phase = 'done';
      G.live = false;
      G.hud.card('SIGNAL LOST', 'RELAY DESTROYED', 'red', 1.4);
      this.phase = 'lostRelay';
      this.pt = 0;
    }
  }
  step(h, w) {
    super.step(h, w);
    if (this.phase === 'lostRelay' && this.pt > 1.3) this.finish(false, 'RELAY DESTROYED');
    if (this.phase !== 'live') this.scroll(h);
  }
  leap(kind, relay) {
    const side = (R() * 4) | 0,
      mode = (R() * 3) | 0;
    const s = side < 2 ? -1 : 1,
      ax = side % 2;
    let fx, fy, fz, tx, tz;
    const u = rr(-4.5, 4.5);
    if (mode === 0) {
      fx = ax ? s * 11 : u;
      fz = ax ? u : s * 11;
      fy = 2.5;
    } else if (mode === 1) {
      fx = ax ? s * 8.4 : u;
      fz = ax ? u : s * 8.4;
      fy = -2.6;
    } else {
      fx = u;
      fz = rr(-4, 4);
      fy = 11;
    }
    tx = mode === 2 ? fx : ax ? s * 5.2 : u;
    tz = mode === 2 ? fz : ax ? u : s * 5.2;
    if (Math.hypot(tx, tz) < 2) {
      tx += 3;
    }
    if (Math.hypot(tx - G.player.x, tz - G.player.z) < 2.5) {
      tx = -tx;
      tz = -tz;
      if (mode === 2) {
        fx = tx;
        fz = tz;
      }
    }
    const e = this.spawnEnemy(kind, fx, fy, fz, { yaw: Math.atan2(-fx, -fz), relay });
    e.awake = true;
    e.state = 'leap';
    e.leap = {
      x0: fx,
      y0: fy,
      z0: fz,
      x1: tx,
      y1: e.fly ? 1.4 : 0.02,
      z1: tz,
      t: 0,
      d: mode === 2 ? 0.8 : 0.85,
      h: mode === 0 ? 1.8 : mode === 1 ? 2.8 : 0,
    };
    G.audio.at('alert', fx, fy, fz);
    G.fx.glow(fx, fy + 1, fz, 3, mode === 2 ? PAL.teal : PAL.mag, 0.3);
  }
  liveStep(dt, h) {
    this.scroll(dt);
    this.legT -= dt;
    this.spT -= dt;
    let n = 0,
      rl = 0;
    for (const e of G.enemies)
      if (e.alive) {
        n++;
        if (e.relay) rl++;
      }
    if (this.legT > 0.9 && this.spT <= 0 && n < Math.min(G.diff.cap, 3 + this.stage + G.diff.slots - 1)) {
      this.wave++;
      this.spT = [1.25, 1, 0.85][this.stage] * (G.diff.key === 'dead' ? 0.8 : G.diff.key === 'rerun' ? 1.25 : 1);
      const k = R();
      const relay = rl < 2 && this.wave % 2 === 1;
      const pack = this.wave % 4 === 0 ? 2 : 1;
      for (let i = 0; i < pack; i++)
        this.leap(
          relay
            ? k < 0.55
              ? 'usher'
              : k < 0.8
                ? 'runner'
                : 'bouncer'
            : k < 0.5
              ? 'usher'
              : k < 0.68
                ? 'runner'
                : k < 0.86
                  ? 'bouncer'
                  : 'camera',
          relay,
        );
    }
    respawnSoda(this, dt, [
      [5.2, -5.2, 0],
      [-5.2, 5.2, Math.PI],
    ]);
    G.hud.boss('RELAY HULL ' + Math.ceil(this.hull) + '%', this.hull / 100);
    G.hud.objective(
      `LEG ${this.stage + 1}/3 — ${Math.max(0, this.legT).toFixed(0)}`,
      rl ? 'KILL THE SABOTEURS' : 'HOLD THE RELAY',
    );
    if (this.legT <= 0) {
      for (const e of G.enemies)
        if (e.alive) {
          e.drop();
          e.die('self', { x: Math.sign(e.x) || 1, y: 1, z: Math.sign(e.z) }, 9, 'zap');
        }
      G.audio.play('ding');
      this.clearStage(1);
      G.hud.card(this.stage < 2 ? 'LEG CLEAR' : 'SIGNAL HELD', `HULL ${Math.ceil(this.hull)}%`, '', 0.95);
    }
  }
  clearStep() {
    if (this.pt > this.clearT) {
      G.hud.boss('', null);
      if (this.stage >= 2) return this.finish(true);
      this.phase = 'wait';
      this.afterClear(this.stage === 0 ? 'a' : 'b');
    }
  }
  autoGoal() {
    let b = null,
      bd = 1e9;
    for (const e of G.enemies)
      if (e.alive && e.relay) {
        const d = Math.hypot(e.x - G.player.x, e.z - G.player.z);
        if (d < bd) {
          bd = d;
          b = e;
        }
      }
    return b && b.state !== 'leap' ? { x: b.x, z: b.z, orbit: 3 } : { x: 0, z: 0, orbit: 3.6 };
  }
  guide() {
    let b = null,
      bd = 1e9;
    for (const e of G.enemies)
      if (e.alive && e.relay) {
        const d = Math.hypot(e.x - G.player.x, e.z - G.player.z);
        if (d < bd) {
          bd = d;
          b = e;
        }
      }
    return b ? { x: b.x, z: b.z, label: 'SABOTEUR' } : null;
  }
}
// ============ 4. SWEEPS WEEK ============
const STARS_ = [
  { k: 'laugh', name: 'LADY LAUGHTRACK', sub: 'SHE LAUGHS LAST', set: 'lobby' },
  { k: 'commercial', name: 'MISTER COMMERCIAL', sub: 'LIMITED TIME ONLY', set: 'arcade' },
  { k: 'anchor', name: 'THE ANCHOR', sub: 'BREAKING NEWS. AND BONES.', set: 'roof' },
];
export class Sweeps extends Episode {
  constructor(seed) {
    super('sweeps', seed);
  }
  build(i, retry) {
    const Q = STARS_[i],
      w = G.world;
    w.clear();
    applySet(Q.set, { fogD: 0.013 });
    G.audio.setSong('boss');
    const b = new MB(Q.set, new RNG(this.seed + i * 5), 0, 0, 0, 1);
    const holes =
      i === 2
        ? [
            [-8, -13, -5.4, -9.4],
            [5.4, -13, 8, -9.4],
          ]
        : [];
    b.shell(-10.5, 10.5, 21, i === 2 ? 6 : 8, { ops: [], holes });
    const E = Math.PI / 2;
    if (i === 0) {
      b.fan('W', -10.5, 1.75, 1.45);
      b.fan('E', -10.5, 1.75, 1.45);
      for (const x of [-1, 1]) {
        for (let k = 0; k < 7; k++)
          b.solid.add(
            P.cone(4),
            M(x * (7.4 + k * 0.5), 4.4, -20.7 + (k % 2) * 0.16, 0, 0, 0, 0.9, 7.2, 0.4),
            k % 2 ? 0xb0245f : PAL.mag,
            {},
          );
      }
      b.sign('haha', 0, 5.4, -20.8, 7, 2.4, 0, { e: 0.95, p: 1 });
      b.solid.box(0, 0.06, -18.4, 13, 0.12, 4, 0x6a4bb0, { p: 6, a: 2, g: 0.7 });
    }
    if (i === 1) {
      b.panel('W', -10);
      b.panel('E', -10);
      for (const x of [-6.6, 0, 6.6]) {
        b.solid.box(x, 4.8, -20.8, 5.8, 3, 0.14, 0x1c1630);
        b.sign('buy', x, 4.8, -20.65, 5.4, 2.5, 0, { e: 0.95, p: 1 });
      }
      b.fan('N', 0, 1.75, 1.2);
    }
    if (i === 2) {
      b.sign('news', 0, 3.9, -21.2, 10, 3.2, 0, { e: 0.9 });
    }
    for (const [x, z] of [
      [-4.4, -6],
      [4.4, -6],
      [-4.4, -15],
      [4.4, -15],
    ]) {
      if (i === 2) b.prop('ac', x, z, 0);
      else {
        b.box(x, 0, z, 1, i ? 1.15 : 8, 1, b.set.low, { p: 1, g: 0.3 });
        if (!i) b.box(x, 2.6, z, 1.08, 0.1, 1.08, b.set.trim, { nc: true, e: 1 });
      }
    }
    b.prop('vend0', -9.7, -3, E);
    b.prop('vend1', 9.7, -17, -E);
    b.prop('barrel', -8, -17.6);
    b.prop('barrel', 8, -4.4);
    b.prop('crate', -7, -7.6, 0.3);
    b.prop('crate', 7.2, -13.8, 0.1);
    b.light(0, 4, -10.5, 14, b.set.trim, 0.6);
    b.dress();
    b.finish('arena');
    w.lift = null;
    w.buildNav();
    G.player.reset(0, -1.6, 0);
    const B = (this.boss = new StarBoss(this, Q.k, Q.name, 0, -14.5));
    this.bossRef = B;
    G.enemies.push(B);
    this.sync();
    this.addT = 2.2;
    this.sodaT = 8;
    this.introB = !retry;
    this.Q = Q;
  }
  whereText() {
    return this.Q.name;
  }
  sync() {
    this.targetsX.length = 0;
    this.targetsX.push(...this.boss.targets());
  }
  liftStep(h) {
    const D = this.introB ? 1.9 : 0.25;
    if (this.introB) {
      G.cineCam = { t: this.pt, k: 'star' };
      if (this.pt < 0.05) G.hud.card(this.Q.name, this.Q.sub, '', 1.6);
    }
    G.hud.objective(`SWEEPS ${this.stage + 1}/3`, 'BREAK THE LINKED DRONES', [0, 3]);
    this.boss.idle(h);
    if (this.pt > D) {
      G.cineCam = null;
      this.go();
      this.calm = 0.9;
    }
  }
  liveStep(dt) {
    const B = this.boss;
    B.update(dt);
    this.sync();
    G.hud.boss(this.Q.name, B.frac());
    G.hud.objective(`SWEEPS ${this.stage + 1}/3`, B.shielded() ? 'BREAK THE LINKED DRONES' : 'BREAK THE PARTS', [
      B.partsDown(),
      3,
    ]);
    keepAdds(this, dt, 3);
    respawnSoda(this, dt, [
      [-9.7, -3, Math.PI / 2],
      [9.7, -17, -Math.PI / 2],
    ]);
    if (B.dead) {
      this.clearStage(1.7);
      for (const e of G.enemies)
        if (e.alive && !e.boss) {
          e.drop();
          e.die('self', { x: 0, y: 1, z: 0 }, 3, 'zap');
        }
      G.hud.boss('', null);
      G.hud.card('CANCELLED', this.Q.name, '', 1.5);
    }
  }
  clearStep(h, wdt) {
    this.boss.deathStep(h);
    if (this.pt > this.clearT) {
      if (this.stage >= 2) return this.finish(true);
      this.phase = 'wait';
      this.afterClear(this.stage === 0 ? 'a' : 'b');
    }
  }
  autoGoal() {
    return { x: this.boss.x, z: this.boss.z, orbit: 6.4 };
  }
  guide() {
    return null;
  }
  dodgeHint() {
    return this.atk.jumpNow();
  }
}
// ============ SHOOTING RANGE ============
export class Range extends Episode {
  constructor() {
    super('range', 7);
    this.takes = 3;
  }
  build() {
    G.live = false;
    const w = G.world;
    const pos = this.keepPos;
    w.clear();
    const set = SET_KEYS.includes(G.opt.set) ? G.opt.set : 'lobby';
    applySet(set);
    G.audio.setSong(set);
    for (const e of G.enemies) e.remove();
    G.enemies.length = 0;
    G.fx.clear();
    const b = new MB(set, new RNG(12), 0, 0, 0, 1);
    b.shell(-7, 7, 20, 5, { ops: [], holes: [[4.2, -13.6, 6.4, -11.2]] });
    b.fan('E', -7.4);
    b.panel('W', -11);
    b.box(0, 0, -4.4, 6.4, 0.95, 0.5, b.set.low, { p: 1, g: 0.4 });
    b.box(0, 0.95, -4.4, 6.6, 0.07, 0.7, PAL.mag, { nc: true, e: 0.4 });
    b.prop('cutout', -3.4, -9, 0.1);
    b.prop('cutout', 3.4, -10, -0.1);
    b.prop('vend0', -6.2, -3.4, Math.PI / 2);
    b.prop('crate', 5.6, -16.6, 0.2);
    b.prop('barrel', -1.8, -15.6);
    b.prop('monitor', 1.8, -15.6);
    b.prop('plant', -5.6, -17);
    b.dress();
    b.finish('range');
    w.lift = null;
    w.buildNav();
    G.player.reset(0, -1.6, 0);
    this.slots = [
      ['usher', 0, -8.6],
      ['bouncer', 2.6, -7.6],
      ['usher', -2, -12],
      ['runner', 4.4, -7.4],
      ['camera', 1.4, -14],
    ].map(([k, x, z]) => ({ k, x, z, e: null, t: 0 }));
    this.propT = 0;
    this.phase = 'range';
  }
  begin() {
    this.resetWorldState();
    this.build();
    this.phase = 'range';
    G.clock = G.cap();
    G.audio.combo = 2;
  }
  step(h, wdt) {
    G.clock = G.cap();
    this.phase = 'range';
    this.comboT -= wdt;
    if (this.comboT <= 0) this.comboP = 0;
    for (const s of this.slots) {
      if (!s.e || !s.e.alive) {
        s.t -= wdt;
        if (s.t <= 0) {
          s.e = this.spawnEnemy(s.k, s.x, s.k === 'camera' ? 1.3 : 0, s.z, {
            yaw: Math.atan2(G.player.x - s.x, G.player.z - s.z),
            dummy: true,
          });
          s.e.awake = true;
          s.t = 1.6;
        }
      }
    }
    if ((this.propT += wdt) > 14) {
      this.propT = 0;
      for (const [t, x, z, y] of [
        ['cutout', -3.4, -9, 0.1],
        ['cutout', 3.4, -10, -0.1],
        ['vend0', -6.2, -3.4, Math.PI / 2],
      ])
        if (!G.world.items.some((i) => i.alive && i.type === t && Math.abs(i.x - x) < 0.3))
          G.world.addProp(t, x, 0, z, y);
    }
    if (G.cine) this.cineStep(h);
    G.hud.objective('SHOOTING RANGE', 'CLOCK HELD');
    this.atk.update(wdt);
  }
  onKill() {}
  kill(e, t, at) {
    G.live = false;
    super.kill(e, t, at);
  }
  testFire() {
    const p = G.player;
    const t = this.slots.find((s) => s.e?.alive && s.k === 'usher')?.e || this.slots.find((s) => s.e?.alive)?.e;
    if (!t) return;
    const e = p.eyePos(V3()),
      h = t.aimPos(V3());
    p.yaw = Math.atan2(-(h.x - e.x), -(h.z - e.z));
    p.pitch = Math.atan2(h.y - 0.45 - e.y, Math.hypot(h.x - e.x, h.z - e.z));
    const n = G.run.key === 'jinx' ? 6 : G.upg.a === 'hair' ? 4 : 2;
    for (let i = 0; i < n; i++)
      setTimeout0(
        () => {
          if (p.ammo <= 0) p.ammo = G.gunStats.mag;
          p.shoot();
        },
        0.02 + i * G.gunStats.rate,
      );
  }
  guide() {
    return null;
  }
  loss() {}
  autoGoal() {
    return null;
  }
}
