// Boot, wiring, fixed-substep loop, camera, weather, saves and the headless test API.
import * as THREE from 'three';
import {
  G,
  PAL,
  DIFF,
  DIFF_KEYS,
  RUNNERS,
  RUNNER_KEYS,
  SPECIAL_KEYS,
  EPISODES,
  EPISODE_KEYS,
  PERKS,
  SET_KEYS,
  UPG_A,
  UPG_B,
  clamp,
  lerp,
  damp,
  rr,
  R,
  V3,
  TAU,
  smooth,
  easeOut,
} from './core.js';
import { Gfx, shared, fxMat } from './gfx.js';
import { GB, M, P, instanced } from './geom.js';
import { buildAtlas, A } from './atlas.js';
import { World } from './world.js';
import { FX, runTimers, timers } from './fx.js';
import { Director, Shots } from './enemies.js';
import { PhoneScreen } from './phone.js';
import { ViewModel } from './viewmodel.js';
import { Player } from './player.js';
import { Audio_ } from './audio.js';
import { Input } from './input.js';
import { HUD, Screens, drawLogo } from './ui.js';
import { AutoRun, Bot } from './auto.js';
import { Pilot, Rush, Freight, Sweeps, Range } from './episodes.js';
import { GreenRoom } from './green.js';
import { loadGuns } from './hands.js';
const KEY = 'deadair.v1';
const TITLE_FADE = 0.25;
const mq = matchMedia('(prefers-reduced-motion: reduce)');
function load() {
  let d = {};
  try {
    d = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {}
  const o = d.opt || {},
    s = d.save || {};
  G.opt = {
    set: 'auto',
    mute: false,
    sens: 1,
    fov: 74,
    music: 0.7,
    sfx: 0.9,
    auto: false,
    invert: false,
    reduced: mq.matches,
    q: 2,
    raw: true,
    ...o,
  };
  if (o.reduced == null) G.opt.reduced = mq.matches;
  G.save = { runner: 'rico', special: 'katana', ep: 'pilot', diff: 'prime', seen: 0, rec: {}, ...s };
  if (!RUNNERS[G.save.runner]) G.save.runner = 'rico';
  if (!DIFF[G.save.diff]) G.save.diff = 'prime';
  if (!EPISODES[G.save.ep]) G.save.ep = 'pilot';
  if (!SPECIAL_KEYS.includes(G.save.special)) G.save.special = 'katana';
  if (!G.save.rec || typeof G.save.rec !== 'object') G.save.rec = {};
  for (const k of ['sens', 'fov', 'music', 'sfx', 'q'])
    if (!Number.isFinite(G.opt[k])) G.opt[k] = { sens: 1, fov: 74, music: 0.7, sfx: 0.9, q: 2 }[k];
  G.opt.q = clamp(G.opt.q | 0, 0, 2);
}
G.persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ save: G.save, opt: G.opt }));
  } catch {}
};
G.saveOpt = G.persist;
mq.addEventListener?.('change', () => {
  G.opt.reduced = mq.matches;
  document.body.classList.toggle('rm', G.opt.reduced);
});
G.stars = () => {
  let n = 0;
  for (const k in G.save.rec) {
    const m = G.save.rec[k].m || 0;
    n += (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
  }
  return n;
};
G.perk = (k) => G.stars() >= (PERKS.find((p) => p.key === k)?.stars ?? 99);
G.setDiff = (k) => {
  G.diff = DIFF[k];
};
G.cap = () => G.run.cap + (G.upg.b === 'over' ? 3 : 0);
G.setRunner = (k) => {
  G.run = RUNNERS[k];
  G.calcGun();
  G.vm?.setRunner(k);
};
const _t = V3();
G.tmpV = () => _t;
G.calcGun = () => {
  const g = { ...G.run.gun };
  const u = G.upg.a;
  if (u === 'slugs') {
    g.dmg *= 1.45;
    g.pierce = 3;
    g.push *= 1.4;
  }
  if (u === 'hair') {
    g.rate /= 1.8;
    g.hair = true;
    g.reload *= 0.85;
  }
  if (u === 'split') {
    g.pellets *= 3;
    g.fan = g.key === 'shotgun' ? 0.13 : 0.06;
    if (g.key === 'shotgun') g.dmg *= 0.6;
  }
  G.gunStats = g;
};
G.targets = () => {
  const a = G._tg || (G._tg = []);
  a.length = 0;
  for (const e of G.enemies) if (e.alive) a.push(e);
  const t = G.ep?.targets?.();
  if (t) for (const e of t) if (e.alive !== false) a.push(e);
  return a;
};
// ---- episode control ----
const EPS = { pilot: Pilot, rush: Rush, freight: Freight, sweeps: Sweeps };
G.game = {
  clean() {
    if (G.ep) {
      G.ep.resetWorldState();
      G.ep = null;
    }
    G.live = false;
    G.cineCam = null;
    G.gfx.U.uFade.value = 0;
    G.gfx.U.uDanger.value = 0;
    G.rain = false;
  },
  begin(ep) {
    G.green?.hide();
    G.upg.a = G.upg.b = null;
    G.calcGun();
    G.stats = { shots: 0, hits: 0, kicks: 0, dashes: 0, slides: 0, specials: 0, focus: 0, falls: 0, smash: 0, fin: 0 };
    G.ui.unmount();
    G.ui.hint = null;
    G.paused = false;
    G.state = 'play';
    G.input.clear();
    G.ep = ep;
    G.hud.show(true);
    G.hud.scoreShown = 0;
    G.player.special = G.player.special || G.save.special;
    G.vm.setRunner(G.run.key);
    G.clock = G.cap();
    ep.begin();
  },
  start(key) {
    this.clean();
    if (key === 'range') return this.startRange();
    G.save.ep = key;
    G.persist();
    const seed = G.seed ?? (R() * 1e9) | 0;
    this.begin(new EPS[key](seed));
    if (!G.headless) G.input.lock();
  },
  startRange() {
    this.clean();
    this.begin(new Range());
    G.ui.rangePanel();
  },
  regrab() {
    if (!G.headless) G.input.lock();
  },
  toTitle() {
    this.clean();
    G.green.show();
    G.audio.setSong('menu');
  },
  quit() {
    this.clean();
    G.state = 'title';
    G.input.unlock();
    G.hud.show(false);
    G.green.show();
    G.audio.setSong('menu');
  },
  finish(ep, win, where) {
    const E = EPISODES[ep.key],
      k = ep.key + '.' + G.diff.key,
      old = G.save.rec[k] || {};
    const before = G.stars();
    let m = 0;
    if (win) {
      m |= 1;
      if (!ep.lost) m |= 2;
      if (E.hull ? ep.hull >= E.hull : ep.time <= E.par) m |= 4;
    }
    const bestS = G.score > (old.s || 0),
      bestT = win && (!old.t || ep.time < old.t);
    G.save.rec[k] = { m: (old.m || 0) | m, t: bestT ? ep.time : old.t, s: Math.max(old.s || 0, G.score) };
    G.persist();
    const after = G.stars();
    const un = PERKS.filter((p) => before < p.stars && after >= p.stars)
      .map((p) => p.name)
      .join(' + ');
    G.lastResult = {
      key: ep.key,
      win,
      diff: G.diff.key,
      runner: G.run.key,
      where,
      m,
      score: G.score,
      time: ep.time,
      kills: ep.kills,
      combo: ep.bestCombo,
      heads: ep.heads,
      kicks: ep.kicksK,
      bestS,
      bestT,
      unlock: un,
    };
    G.audio.combo = win ? 5 : 0;
    if (!G.headless) {
      G.audio.play(win ? 'jingle' : 'laugh');
      G.ui.results(G.lastResult);
    } else G.state = 'results';
  },
};
// ---- one simulation step of real length h (h <= 1/90 s) ----
const IDLE = {
  mx: 0,
  mz: 0,
  jump: false,
  jumpHold: false,
  dash: false,
  slide: false,
  slideHold: false,
  fire: false,
  fireHeld: false,
  kick: false,
  reload: false,
  focus: false,
  special: false,
  sel: null,
  cycle: 0,
  world: null,
};
function scales() {
  const p = G.player;
  let w = 1,
    q = 1;
  if (p.focusT > 0) {
    w = 0.34;
    q = 0.8;
  }
  if (G.btT > 0) {
    w = Math.min(w, 0.36);
    q = Math.min(q, 0.74);
  }
  if (G.cine) {
    w = 0.2;
    q = 0.06;
  }
  if (G.fx.hitstop > 0) {
    w *= 0.06;
    q *= 0.35;
  }
  if (G.ep?.phase === 'dying') {
    w = 0.3;
    q = 0.6;
  }
  return [w, q];
}
export function simStep(h, inp) {
  const p = G.player,
    ep = G.ep;
  if (!ep) return;
  const [ws, ps] = scales();
  G.tscale = ws;
  const wdt = h * ws,
    pdt = h * ps;
  G.time += h;
  if (G.fx.hitstop > 0) G.fx.hitstop -= h;
  if (G.btT > 0 && !G.cine) G.btT -= h;
  runTimers(Math.max(wdt, pdt * 0.5));
  const ph = ep.phase;
  const act =
    ph === 'live' ||
    ph === 'range' ||
    (ph === 'clear' && (ep.key !== 'pilot' || ep.stage >= 6)) ||
    (ph === 'lift' && G.world.lift);
  const I = act ? inp : IDLE;
  if (act && (G.opt.auto || G.bot) && ph !== 'range') {
    if (G.bot) G.bot.update(h, I);
    else if (Math.hypot(I.mx, I.mz) < 0.1) G.auto.update(h, I);
  }
  p.update(pdt, wdt, I);
  if (ph === 'live' || ph === 'range' || ph === 'clear') p.actions(pdt, I);
  else p.choose(inp);
  if (I.kickAuto) I.kickAuto = null;
  G.dir.update(wdt);
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.boss) continue;
    if (ph === 'lift' || ph === 'wait') {
      if (!e.alive) e.update(wdt);
      continue;
    }
    e.update(wdt);
    if (e.gone) G.enemies.splice(i, 1);
  }
  G.shots.update(wdt);
  G.world.update(wdt, pdt);
  if (G.ep === ep) ep.step(h, wdt);
}
G.simStep = simStep;
function advance(dt) {
  const inp = G.input.poll();
  const n = Math.max(1, Math.ceil(dt * 90 - 1e-6)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    if (G.paused || G.state !== 'play') break;
    simStep(h, inp);
    inp.jump = inp.dash = inp.slide = inp.fire = inp.kick = inp.reload = inp.focus = inp.special = false;
    inp.sel = null;
    inp.cycle = 0;
  }
}
// ---- weather ----
class Weather {
  constructor() {
    const g = new GB();
    g.add(P.box(), M(), 0xbfd4ff, {});
    this.m = instanced(g.build(), fxMat({ alpha: 0.34, glow: 0.1 }), 260);
    G.gfx.scene.add(this.m);
    this.p = Array.from({ length: 260 }, () => [rr(-11, 11), rr(0, 12), rr(-11, 11), rr(0.7, 1.3)]);
    this.lt = 4;
    this.bolt = 0;
    this.seq = [];
  }
  update(dt, cam) {
    const on = G.rain,
      m = this.m;
    m.visible = on;
    const S = G.gfx.sky.material.uniforms;
    this.bolt = Math.max(0, this.bolt - dt * 5.5);
    if (on || G.green?.on) {
      this.lt -= dt;
      if (this.lt <= 0) {
        this.lt = rr(6, 13);
        this.seq = [0, 0.16];
        this.st = 0;
        const s = this;
        this.thT = rr(0.5, 1.6);
      }
      if (this.seq.length) {
        this.st += dt;
        if (this.st >= this.seq[0]) {
          this.seq.shift();
          this.bolt = G.opt.reduced ? 0.25 : 1;
        }
      }
      if (this.thT > 0) {
        this.thT -= dt;
        if (this.thT <= 0) G.audio.play('thunder', { v: 0.55, pan: rr(-0.6, 0.6) });
      }
    }
    S.uBolt.value = this.bolt;
    shared.uFlashL.value = on ? this.bolt * 0.8 : 0;
    if (!on) return;
    const a = m.geometry.attributes;
    const sv = G.tscale * dt * 24;
    for (let i = 0; i < 260; i++) {
      const q = this.p[i];
      q[1] -= sv * q[3];
      q[0] -= sv * 0.13;
      if (q[1] < 0) q[1] += 12;
      const wx = ((((q[0] - cam.x) % 22) + 33) % 22) - 11 + cam.x,
        wz = ((((q[2] - cam.z) % 22) + 33) % 22) - 11 + cam.z;
      _m.makeScale(0.011, 0.62 * q[3], 0.011);
      _m.setPosition(wx, q[1] + cam.y - 5, wz);
      m.setMatrixAt(i, _m);
    }
    m.count = 260;
    m.instanceMatrix.needsUpdate = true;
    if (R() < dt * 40 && G.player) {
      const x = cam.x + rr(-7, 7),
        z = cam.z + rr(-7, 7);
      if (G.world.floorY(x, z, 3) === 0)
        G.fx.sprite({ tex: 'ring', x, y: 0.06, z, size: 0.12, grow: 3, life: 0.2, a: 0.5, fade: true });
    }
  }
}
const _m = new THREE.Matrix4();
// ---- camera ----
const cs = { fov: 74, ck: 0 };
function camera(dt) {
  const p = G.player,
    c = G.gfx.cam,
    red = G.opt.reduced ? 0.2 : 1;
  const t = G.time;
  for (let n = Math.ceil(dt * 120 - 1e-6), h = dt / n, i = 0; i < n; i++) {
    p.punchV += (-p.punch * 290 - p.punchV * 27) * h;
    p.punch += p.punchV * h;
  }
  p.roll = p.alive ? damp(p.roll, 0, 7, dt) : p.roll;
  const sl = p.sliding ? 1 : 0;
  cs.sl = damp(cs.sl || 0, sl, 10, dt);
  const st = (p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw)) / 9;
  cs.st = damp(cs.st || 0, p.alive ? st : 0, 8, dt);
  const s = G.fx.shakeA * G.fx.shakeA * red,
    q = (a, f) => Math.sin(t * f + a) * 0.6 + Math.sin(t * f * 1.7 + a * 2) * 0.4;
  const bob = Math.sin(G.vm.bob * 2) * 0.022 * G.vm.bobA * red - G.vm.land * 0.13;
  c.position.set(p.x + q(1, 61) * s * 0.06, p.y + p.eye + bob + q(2, 67) * s * 0.06, p.z + q(3, 57) * s * 0.06);
  c.rotation.set(
    clamp(p.pitch + p.punch * (G.opt.reduced ? 0.4 : 1) + q(4, 53) * s * 0.022, -1.55, 1.55),
    p.yaw + q(5, 59) * s * 0.022,
    p.roll * red +
      (cs.sl * 0.035 - cs.st * 0.022) * red +
      (p.kickT >= 0 ? Math.sin(clamp(p.kickT / 0.3) * Math.PI) * -0.03 * red : 0) +
      q(6, 49) * s * 0.03,
    'YXZ',
  );
  let f = G.opt.fov;
  const wide = G.opt.reduced ? 0.35 : 1;
  f += (smooth(3, 10, p.speedH) * 5 + (p.dashT > 0 || p.lunge || p.hook?.zip ? 9 : 0) + cs.sl * 2) * wide;
  if (p.focusT > 0) f -= 3;
  if (G.cine) f -= 12;
  cs.fov = damp(cs.fov, f, G.cine ? 14 : 9, dt);
  let v = cs.fov;
  const asp = G.gfx.aspect;
  if (asp < 1.2) {
    const hz = 2 * Math.atan(Math.tan((v * Math.PI) / 360) * 1.05);
    v = Math.min(102, (2 * Math.atan(Math.tan(hz / 2) / asp) * 180) / Math.PI);
  }
  const cc = G.cineCam;
  if (cc && G.ep) {
    const b = G.ep.boss;
    const u = clamp(cc.t / 2);
    const e = easeOut(u);
    if (b) {
      const h = cc.k === 'producer' ? 4.6 : 1.6;
      const d = cc.k === 'producer' ? lerp(13, 9.5, e) : lerp(6.4, 4.2, e);
      const a = lerp(0.55, -0.12, e);
      c.position.set(b.x + Math.sin(a) * d, h * lerp(0.55, 0.9, e) + 0.5, b.z + Math.cos(a) * d);
      c.lookAt(b.x, h, b.z);
      v = asp < 1 ? 78 : 58;
    }
  }
  c.fov = v;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  return !cc;
}
// ---- frame ----
let last = 0,
  flashEl,
  fpsN = 0;
export function renderFrame(dt) {
  const g = G.gfx,
    U = g.U;
  shared.uTime.value = (shared.uTime.value + dt) % 3600;
  if (G.state === 'title' || G.state === 'intro') {
    G.green.update(dt);
    G.weather.update(dt, g.cam.position);
    G.fx.update(dt);
    G.fx.flushImmediate();
    U.uDanger.value = 0;
    U.uSpeed.value = 0;
    U.uFocus.value = 0;
    U.uCA.value = 0;
    U.uHurt.value.z = 0;
    U.uStatic.value = G.static_ = Math.max(0, (G.static_ || 0) - dt * 2.4);
    G.phone.draw(dt, G.green.clock, G.run.key, G.run.cap);
    g.render(G.green.vmOn);
    flashEl.style.opacity = 0;
    return;
  }
  if (!G.ep) {
    g.render(false);
    return;
  }
  const p = G.player,
    frozen = G.paused || G.state !== 'play';
  const sdt = frozen ? 0 : dt * G.tscale,
    pd = frozen ? 0 : dt;
  const show = camera(pd || 1e-4);
  if (!frozen) {
    G.fx.update(Math.max(sdt, 0));
  } else G.fx.update(0);
  const cam = g.cam.position;
  G.weather.update(pd, cam);
  for (const e of G.enemies) {
    if (e.gone) continue;
    if (!e.boss) e.pose(sdt || 1e-4, false);
    e.frameFx();
  }
  G.ep.boss?.boss !== true && G.ep.boss?.frameFx?.();
  G.shots.frame();
  G.world.frame(cam);
  G.ep.frame?.();
  G.ep.atk?.frame?.();
  p.drawHook();
  for (const L of G.world.lasers) L.frame?.();
  if (p.alive && show) {
    const f = G.world.floorY(p.x, p.z, p.y + 0.3);
    if (f > -2) G.fx.shadow(p.x, f, p.z, 0.4, 0.4);
  }
  G.fx.flushImmediate();
  const look = G.input.consumeLook();
  G.vm.update(frozen ? 1e-4 : Math.min(dt * (G.cine ? 0.3 : 1), 0.05), p, look);
  G.phone.draw(frozen ? dt * 0.2 : dt, G.clock, G.run.key, G.cap());
  if (!frozen) {
    G.hud.update(dt);
    G.hud.takes(G.ep.takes, G.diff.takes);
  }
  const low = G.live ? clamp((3 - G.clock) / 3) : 0;
  U.uDanger.value = damp(U.uDanger.value, low > 0 ? 0.35 + low * 0.65 : 0, 9, dt);
  U.uFocus.value = damp(U.uFocus.value, p.focusT > 0 ? 1 : G.btT > 0 ? 0.6 : 0, 11, dt);
  U.uSpeed.value = damp(U.uSpeed.value, G.opt.reduced ? 0 : clamp((p.speedH - 8.8) / 9), 9, dt);
  U.uCA.value = (G.fx.shakeA * 0.003 + (p.focusT > 0 ? 0.0012 : 0)) * (G.opt.reduced ? 0 : 1);
  U.uStatic.value = G.static_ = Math.max(0, (G.static_ || 0) - dt * 2.4);
  if (G.opt.reduced) U.uStatic.value *= 0.2;
  if (p.dead > 0.5 && !p.alive) U.uStatic.value = Math.max(U.uStatic.value, 0.3 * (G.opt.reduced ? 0.2 : 1));
  flashEl.style.opacity = (G.fx.flashK * 0.5).toFixed(2);
  G.wantVM = show && p.alive;
  g.render(G.wantVM);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (G.manual) return;
  const raw = now - last;
  last = now;
  if (document.hidden || raw <= 0) return;
  const dt = Math.min(raw / 1000, 0.1);
  tick(dt);
  if (raw < 200) G.gfx.adapt(raw);
}
export function tick(dt) {
  if (G.state === 'play' && !G.paused) advance(dt);
  G.audio.update(dt);
  G.ui.update(dt);
  renderFrame(dt);
}
// ---- boot ----
async function boot() {
  load();
  G.licenses = typeof __LICENSES__ === 'string' ? __LICENSES__ : '';
  G.time = 0;
  G.tscale = 1;
  G.enemies = [];
  G.upg = { a: null, b: null };
  G.stats = {};
  G.live = false;
  G.paused = false;
  G.state = 'boot';
  G.score = 0;
  G.clock = 10;
  G.setDiff(G.save.diff);
  G.run = RUNNERS[G.save.runner];
  G.calcGun();
  document.body.classList.toggle('rm', !!G.opt.reduced);
  flashEl = document.getElementById('flash');
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('40px Anton'),
        document.fonts.load('600 20px "Barlow Condensed"'),
        document.fonts.load('700 20px "Barlow Condensed"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {}
  const cv = document.getElementById('gl'),
    fail = (e, why) => {
      console.error(e);
      document.getElementById('screens').innerHTML =
        '<div class="scr ui dim" style="display:flex;align-items:center;justify-content:center;text-align:center;padding:2em"><div><h2>NO SIGNAL</h2><p style="font-size:1.5em">' +
        why +
        '</p></div></div>';
    };
  try {
    G.gfx = new Gfx(cv);
  } catch (e) {
    return fail(e, 'DEAD AIR needs WebGL 2. Turn on hardware acceleration or try another browser.');
  }
  try {
    await loadGuns();
  } catch (e) {
    return fail(e, 'DEAD AIR needs a newer browser. Update this one or try another.');
  }
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (G.state === 'play') G.ui.pause(true);
    G.lostCtx = true;
  });
  cv.addEventListener('webglcontextrestored', () => {
    G.lostCtx = false;
    G.gfx.rt?.dispose();
    G.gfx.rt = null;
    G.gfx.allocate();
  });
  buildAtlas();
  G.world = new World();
  G.fx = new FX();
  G.phone = new PhoneScreen();
  G.audio = new Audio_();
  G.player = new Player();
  G.vm = new ViewModel();
  G.hud = new HUD();
  G.ui = new Screens();
  G.input = new Input(cv);
  G.dir = new Director();
  G.shots = new Shots();
  G.auto = new AutoRun();
  G.weather = new Weather();
  G.vm.setRunner(G.run.key);
  if (G.opt.q !== 2) G.gfx.setQuality(G.opt.q);
  G.player.special = G.save.special;
  drawLogo(G.ui.logo);
  G.green = new GreenRoom();
  G.audio.prepare();
  const u = () => G.audio.unlock();
  for (const e of ['pointerdown', 'keydown', 'touchend', 'click'])
    addEventListener(e, u, { passive: true, capture: true });
  G.ui.title();
  last = performance.now();
  G.ready = true;
  requestAnimationFrame(frame);
}
// ---- scripted test API: steps the real simulation without rendering ----
G.test = {
  G,
  shared,
  Bot,
  timers,
  tick,
  renderFrame,
  simStep,
  keys: { DIFF_KEYS, RUNNER_KEYS, SPECIAL_KEYS, EPISODE_KEYS, UPG_A, UPG_B },
  run({
    ep = 'pilot',
    diff = 'prime',
    runner = 'rico',
    seed = 1,
    bot = 1,
    max = 600,
    up = {},
    god = false,
    auto = false,
    special,
    dt = 1 / 60,
    noStop = false,
  } = {}) {
    const keep = {
      diff: G.diff,
      run: G.run,
      seed: G.seed,
      auto: G.opt.auto,
      rec: JSON.stringify(G.save.rec),
      ep: G.save.ep,
    };
    G.manual = true;
    G.headless = true;
    G.god = god;
    G.seed = seed;
    G.autoUp = up;
    G.setDiff(diff);
    G.setRunner(runner);
    if (special) G.player.special = special;
    G.bot = bot ? new Bot(bot) : null;
    if (G.bot && special) G.bot.only = special;
    G.opt.auto = auto;
    G.game.start(ep);
    const E = G.ep;
    const log = [];
    let t = 0,
      st = E.stage,
      t0 = 0,
      min = 99,
      stuckT = 0,
      lx = 0,
      lz = 0,
      worst = 0;
    const inp = { ...IDLE };
    let err = null;
    try {
      while (t < max && G.state === 'play') {
        const n = Math.ceil(dt * 90 - 1e-6),
          h = dt / n;
        Object.assign(inp, IDLE);
        inp.jumpHold = true;
        for (let i = 0; i < n && G.state === 'play'; i++) {
          simStep(h, inp);
          inp.jump = inp.dash = inp.slide = inp.fire = inp.kick = inp.reload = inp.focus = inp.special = false;
          inp.sel = null;
          inp.world = null;
          inp.fireHeld = false;
          inp.slideHold = false;
        }
        t += dt;
        const p = G.player;
        if (G.live) {
          min = Math.min(min, G.clock);
          const d = Math.hypot(p.x - lx, p.z - lz);
          if (d > 1.5) {
            lx = p.x;
            lz = p.z;
            stuckT = 0;
          } else stuckT += dt;
          worst = Math.max(worst, stuckT);
        }
        if (E.stage !== st || E.lost !== (log.lost || 0)) {
          log.push({
            s: st,
            t: +(t - t0).toFixed(1),
            min: +min.toFixed(1),
            lost: E.lost - (log.lost || 0),
            worst: +worst.toFixed(1),
          });
          log.lost = E.lost;
          st = E.stage;
          t0 = t;
          min = 99;
          worst = 0;
          stuckT = 0;
        }
      }
    } catch (e) {
      err = e.stack;
    }
    const r =
      G.lastResult && G.ep === E && E.phase === 'done'
        ? { ...G.lastResult }
        : {
            win: false,
            timeout: true,
            where: E.whereText(),
            pos: [G.player.x, G.player.y, G.player.z].map((v) => +v.toFixed(1)),
            clock: G.clock,
          };
    const out = {
      ...r,
      lost: E.lost,
      simT: +t.toFixed(1),
      log,
      gained: E.gained,
      lossT: E.lossT,
      stats: { ...G.stats },
      err,
      hull: E.hull,
    };
    G.game.clean();
    G.state = 'title';
    G.headless = false;
    G.god = false;
    G.bot = null;
    G.seed = keep.seed;
    G.autoUp = null;
    G.diff = keep.diff;
    G.setRunner(keep.run.key);
    G.opt.auto = keep.auto;
    G.save.rec = JSON.parse(keep.rec);
    G.save.ep = keep.ep;
    G.persist();
    return out;
  },
};
window.__DEADAIR = G.test;
boot();
