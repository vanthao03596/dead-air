// All sound is synthesised: guns and effects are rendered to buffers, the score is sequenced live at 150 BPM.
import { G, clamp, lerp, rr, R, wrapPi, RNG } from './core.js';
const SR = 44100,
  TAU = Math.PI * 2;
const lp1 = (f, sr = SR) => {
  let y = 0;
  const a = 1 - Math.exp((-TAU * f) / sr);
  return (x) => (y += a * (x - y));
};
const hp1 = (f) => {
  const l = lp1(f);
  return (x) => x - l(x);
};
const bp = (f, q) => {
  const w = (TAU * f) / SR,
    al = Math.sin(w) / (2 * q),
    c = Math.cos(w),
    a0 = 1 + al;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return (x) => {
    const y = (al * x - al * x2 + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
};
const N = () => Math.random() * 2 - 1;
function render(dur, f, o = {}) {
  const n = Math.floor(dur * SR),
    b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = f(i / SR, i);
  let pk = 0;
  const dr = o.drive || 1;
  for (let i = 0; i < n; i++) {
    b[i] = Math.tanh(b[i] * dr);
    pk = Math.max(pk, Math.abs(b[i]));
  }
  const g = (o.gain ?? 0.9) / (pk || 1),
    fo = Math.min(n, (SR * 0.01) | 0);
  for (let i = 0; i < n; i++) {
    b[i] *= g;
    if (i > n - fo) b[i] *= (n - i) / fo;
  }
  const a = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR });
  a.copyToChannel(b, 0);
  return a;
}
const ping = (t, t0, fs, dec, det = 1) => {
  const u = t - t0;
  if (u < 0 || u > 0.35) return 0;
  let s = 0;
  for (let i = 0; i < fs.length; i++) s += Math.sin(TAU * fs[i] * det * u) * Math.exp(-u * dec * (1 + i * 0.3));
  return s / fs.length;
};
const env = (t, a, d) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) * d));
function sweep(f0, f1, k) {
  let ph = 0;
  return (t) => {
    ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t * k))) / SR;
    return ph;
  };
}
function gunTake(kind, i) {
  const r = new RNG(i * 31 + kind.length * 7),
    d = r.range(0.95, 1.05),
    hp = hp1(1800),
    hp2 = hp1(5200);
  if (kind === 'revolver') {
    const b1 = bp(1500 * d, 0.8),
      l1 = lp1(620 * d),
      l2 = lp1(1500),
      ph = sweep(210 * d, 44, 34),
      ti = [r.range(0.3, 0.38), r.range(0.42, 0.52), r.range(0.58, 0.72)],
      tf = ti.map(() => r.range(4200, 7200));
    return render(
      0.98,
      (t) => {
        const n = N();
        return (
          Math.sin(ph(t)) * Math.exp(-t * 13) * 1.35 +
          hp(n) * Math.exp(-t * 230) * 1.5 +
          b1(n) * Math.exp(-t * 48) * 1.5 +
          l1(n) * Math.exp(-t * 15) * 2.1 +
          l2(N()) * Math.exp(-t * 6) * 0.22 +
          ping(t, 0.052, [1870, 2940, 4130, 5610], 42, d) * 0.42 +
          ping(t, 0.128, [1320, 2510, 3890], 60, d) * 0.28 +
          ti.reduce((s, q, k) => s + ping(t, q, [tf[k], tf[k] * 1.52], 55) * 0.05, 0)
        );
      },
      { drive: 2.1, gain: 0.95 },
    );
  }
  if (kind === 'smg') {
    const b1 = bp(1150 * d, 0.9),
      b2 = bp(2900 * d, 1.4),
      l1 = lp1(900 * d),
      ph = sweep(190 * d, 72, 60),
      q = r.range(0.2, 0.28);
    return render(
      0.4,
      (t) => {
        const n = N();
        return (
          Math.sin(ph(t)) * Math.exp(-t * 34) * 0.95 +
          hp(n) * Math.exp(-t * 330) * 1.3 +
          b1(n) * Math.exp(-t * 46) * 1.7 +
          b2(n) * Math.exp(-t * 90) * 0.9 +
          l1(N()) * Math.exp(-t * 30) * 0.7 +
          ping(t, 0.014, [2450, 3710, 5320, 7050], 75, d) * 0.75 +
          ping(t, 0.042, [1980, 3140, 4720], 95, d) * 0.5 +
          ping(t, q, [6100 * d, 8300 * d], 60) * 0.06
        );
      },
      { drive: 1.7, gain: 0.8 },
    );
  }
  const b1 = bp(900 * d, 0.7),
    l1 = lp1(430 * d),
    l2 = lp1(1100),
    ph = sweep(150 * d, 33, 21),
    ti = [0.44, 0.56, 0.7].map((x) => x * d);
  return render(
    1.35,
    (t) => {
      const n = N(),
        t2 = t - 0.008;
      return (
        Math.sin(ph(t)) * Math.exp(-t * 7.6) * 1.7 +
        hp(n) * Math.exp(-t * 120) * 1.4 +
        (t2 > 0 ? hp2(N()) * Math.exp(-t2 * 90) * 0.9 : 0) +
        b1(n) * Math.exp(-t * 26) * 1.7 +
        l1(n) * Math.exp(-t * 9) * 3.2 +
        l2(N()) * Math.exp(-t * 4.6) * 0.3 +
        ping(t, 0.085, [860, 1490, 2380, 3420], 32, d) * 0.5 +
        ping(t, 0.19, [1120, 1890, 2960], 45, d) * 0.36 +
        ti.reduce((s, q, k) => s + ping(t, q, [3100 + k * 800, 5200 + k * 700], 40) * 0.05, 0)
      );
    },
    { drive: 2.5, gain: 1 },
  );
}
const FXR = {
  hit: () => {
    const b = bp(1900, 1.2),
      l = lp1(500);
    return render(
      0.12,
      (t) => b(N()) * Math.exp(-t * 60) * 1.4 + l(N()) * Math.exp(-t * 40) * 1.4 + ping(t, 0, [1450, 2210], 70) * 0.5,
      { drive: 1.6, gain: 0.5 },
    );
  },
  killtick: () =>
    render(
      0.2,
      (t) =>
        ping(t, 0, [1240, 1860, 2480], 30) + ping(t, 0.05, [1650, 2480, 3300], 26) + N() * Math.exp(-t * 160) * 0.5,
      { drive: 1.4, gain: 0.55 },
    ),
  headpop: () => {
    const l = lp1(1400),
      b = bp(700, 1),
      p = sweep(520, 90, 26);
    return render(
      0.4,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 18) +
        l(N()) * Math.exp(-t * 22) * 1.6 +
        b(N()) * Math.exp(-t * 9) * (0.5 + 0.5 * Math.sin(t * 210)) * 1.4 +
        ping(t, 0.01, [2210, 3630, 5120], 24) * 0.5,
      { drive: 1.6, gain: 0.75 },
    );
  },
  kick: () => {
    const b = bp(620, 0.8);
    return render(0.22, (t) => b(N()) * Math.sin(Math.min(1, t / 0.12) * Math.PI) * Math.exp(-t * 7) * 2, {
      gain: 0.45,
    });
  },
  kickhit: () => {
    const l = lp1(700),
      p = sweep(190, 46, 30);
    return render(
      0.42,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 13) * 1.5 +
        l(N()) * Math.exp(-t * 34) * 2.4 +
        hp1(3000)(N()) * Math.exp(-t * 200) +
        ping(t, 0.004, [430, 760, 1210], 34) * 0.5,
      { drive: 2.2, gain: 0.95 },
    );
  },
  slam: () => {
    const l = lp1(420),
      p = sweep(120, 36, 18);
    return render(
      0.6,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 9) * 1.5 +
        l(N()) * Math.exp(-t * 16) * 3 +
        ping(t, 0.01, [310, 540, 910, 1480], 16) * 0.7,
      { drive: 2.1, gain: 0.95 },
    );
  },
  door: () => {
    const l = lp1(520),
      h = hp1(2500),
      p = sweep(130, 30, 13);
    return render(
      1.3,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 6) * 1.6 +
        l(N()) * Math.exp(-t * 11) * 3 +
        h(N()) * Math.exp(-t * 60) +
        ping(t, 0.01, [190, 340, 620, 1130], 7) * 1.1 +
        ping(t, 0.3, [240, 510, 870], 12) * 0.4 +
        ping(t, 0.52, [290, 610, 980], 16) * 0.25,
      { drive: 2.3, gain: 1 },
    );
  },
  clang: () =>
    render(
      0.7,
      (t) =>
        ping(t, 0, [520, 1190, 1840, 2960], 8) * 1.4 +
        ping(t, 0, [3300, 4700], 30) * 0.5 +
        N() * Math.exp(-t * 110) * 0.7,
      { drive: 1.5, gain: 0.65 },
    ),
  ping: () =>
    render(0.4, (t) => ping(t, 0, [2300, 3650, 5480], 16) + N() * Math.exp(-t * 260) * 0.8, { drive: 1.3, gain: 0.5 }),
  ricochet: () => {
    const p = sweep(4200, 1300, 7);
    return render(0.42, (t) => Math.sin(p(t)) * Math.exp(-t * 11) * 0.5 + N() * Math.exp(-t * 180) * 0.5, {
      gain: 0.32,
    });
  },
  glass: () => {
    const h = hp1(2600),
      h2 = hp1(5000);
    const T = Array.from({ length: 26 }, () => [Math.pow(R(), 1.6) * 0.75, rr(2600, 9200), rr(26, 70)]);
    return render(
      1.15,
      (t) =>
        h(N()) * Math.exp(-t * 26) * 1.3 +
        h2(N()) * Math.exp(-t * 6) * 0.25 +
        T.reduce(
          (s, q) =>
            s +
            (t > q[0] && t < q[0] + 0.2 ? Math.sin(TAU * q[1] * (t - q[0])) * Math.exp(-(t - q[0]) * q[2]) * 0.32 : 0),
          0,
        ),
      { drive: 1.4, gain: 0.8 },
    );
  },
  crash: () => {
    const l = lp1(900),
      h = hp1(2400),
      p = sweep(110, 38, 14);
    const T = Array.from({ length: 14 }, () => [R() * 0.55, rr(500, 3600), rr(14, 40)]);
    return render(
      1.2,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 9) * 1.2 +
        l(N()) * Math.exp(-t * 13) * 2 +
        h(N()) * Math.exp(-t * 14) * 0.7 +
        T.reduce(
          (s, q) =>
            s +
            (t > q[0] && t < q[0] + 0.3 ? Math.sin(TAU * q[1] * (t - q[0])) * Math.exp(-(t - q[0]) * q[2]) * 0.3 : 0),
          0,
        ),
      { drive: 1.8, gain: 0.92 },
    );
  },
  crate: () => {
    const b = bp(480, 0.8),
      b2 = bp(1400, 1.4);
    return render(
      0.5,
      (t) => {
        const c =
          Math.exp(-t * 20) +
          Math.exp(-Math.max(0, t - 0.07) * 34) * (t > 0.07) * 0.7 +
          Math.exp(-Math.max(0, t - 0.16) * 40) * (t > 0.16) * 0.4;
        return b(N()) * c * 2.4 + b2(N()) * c * 1.2;
      },
      { drive: 1.6, gain: 0.75 },
    );
  },
  plant: () => {
    const b = bp(2600, 0.7);
    return render(
      0.4,
      (t) => b(N()) * Math.exp(-t * 14) * (0.6 + 0.4 * Math.sin(t * 90)) + ping(t, 0.03, [820, 1240], 40) * 0.7,
      { gain: 0.5 },
    );
  },
  zap: () => {
    const b = bp(2400, 0.8);
    let s = 0,
      c = 0;
    return render(
      0.75,
      (t, i) => {
        if (i % 90 === 0) c = R() < 0.5 ? 1 : 0.15;
        s = ((t * 120) % 1) * 2 - 1;
        return (s * 0.6 + b(N()) * 2.2) * c * Math.exp(-t * 5.5) + N() * Math.exp(-t * 90);
      },
      { drive: 1.9, gain: 0.72 },
    );
  },
  zapS: () => {
    const b = bp(3400, 1);
    return render(0.14, (t) => b(N()) * Math.exp(-t * 26) * (Math.sin(t * 760) > 0 ? 1 : 0.1) * 2, { gain: 0.4 });
  },
  tesla: () => {
    const p = sweep(1400, 90, 9),
      b = bp(2900, 0.8);
    return render(
      0.95,
      (t) =>
        Math.sign(Math.sin(p(t))) * Math.exp(-t * 6) * 0.6 +
        b(N()) * Math.exp(-t * 6) * (Math.sin(t * 380) > -0.2 ? 1.8 : 0.2) +
        Math.sin(TAU * 52 * t) * Math.exp(-t * 7),
      { drive: 1.7, gain: 0.85 },
    );
  },
  katana: () => {
    const b = bp(3300, 1.2),
      b2 = bp(1500, 1);
    return render(
      0.42,
      (t) => {
        const e = Math.sin(clamp(t / 0.2) * Math.PI);
        return b(N()) * e * 1.6 + b2(N()) * e * 0.9 + ping(t, 0.02, [3800, 5710, 7630], 9) * 0.4;
      },
      { gain: 0.7 },
    );
  },
  slice: () => {
    const h = hp1(3600),
      l = lp1(800),
      p = sweep(260, 70, 18);
    return render(
      0.55,
      (t) =>
        h(N()) * Math.exp(-t * 34) * 1.4 +
        l(N()) * Math.exp(-Math.max(0, t - 0.03) * 22) * (t > 0.03) * 2 +
        Math.sin(p(t)) * Math.exp(-t * 16) * 0.7 +
        ping(t, 0, [4100, 6170, 8240], 9) * 0.55,
      { drive: 1.5, gain: 0.85 },
    );
  },
  boombox: () => {
    const p = sweep(240, 31, 9),
      l = lp1(600),
      b = bp(900, 0.8);
    return render(
      1.25,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 4.4) * 2 +
        Math.sign(Math.sin(TAU * 62 * t)) * Math.exp(-t * 6) * 0.4 +
        l(N()) * Math.exp(-t * 9) * 2 +
        b(N()) * Math.exp(-t * 20) * 1.2,
      { drive: 2.6, gain: 1 },
    );
  },
  hook: () => {
    const p = sweep(300, 1500, 8),
      b = bp(1800, 1);
    return render(
      0.4,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 9) * 0.5 + b(N()) * Math.exp(-t * 9) + ping(t, 0, [700, 1330, 2210], 26) * 0.9,
      { drive: 1.4, gain: 0.65 },
    );
  },
  boom: () => {
    const p = sweep(130, 26, 9),
      l = lp1(380),
      b = bp(800, 0.6);
    return render(
      1.6,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 4.2) * 1.8 +
        l(N()) * Math.exp(-t * 5) * 4 +
        b(N()) * Math.exp(-t * 13) * 2 +
        N() * Math.exp(-t * 90),
      { drive: 2.6, gain: 1 },
    );
  },
  shred: () => {
    const b = bp(1700, 1.4),
      l = lp1(500);
    return render(
      0.95,
      (t) => {
        const g = 0.5 + 0.5 * Math.sign(Math.sin(TAU * (44 - t * 16) * t));
        return (
          (b(N()) * 2 + l(N()) * 1.6) * g * Math.exp(-t * 3) +
          ping(t % 0.11, 0, [820, 1630, 2790], 30) * 0.5 * Math.exp(-t * 3)
        );
      },
      { drive: 2, gain: 0.85 },
    );
  },
  soda: () => {
    const h = hp1(3000),
      p = sweep(420, 1250, 9);
    return render(
      0.75,
      (t) =>
        Math.sin(p(t)) * env(t, 0.01, 9) * 0.5 +
        h(N()) * env(t - 0.03, 0.02, 6) * 0.6 +
        ping(t, 0, [1900, 3120], 40) * 0.7 +
        (t > 0.2 && t < 0.55 ? Math.sin(TAU * (190 + 60 * Math.sin(t * 72)) * t) * 0.4 : 0),
      { gain: 0.7 },
    );
  },
  alert: () => {
    const f = 1 + rr(-0.1, 0.1);
    return render(
      0.3,
      (t) => {
        const k = t < 0.11 ? 420 : 620;
        return (
          Math.sign(Math.sin(TAU * k * f * t + Math.sin(TAU * 31 * t) * 1.4)) *
          (t < 0.1 || t > 0.13 ? 1 : 0) *
          Math.exp(-Math.max(0, t - 0.2) * 30) *
          0.6
        );
      },
      { gain: 0.34 },
    );
  },
  charge: () =>
    render(
      0.62,
      (t) => {
        const u = t / 0.62;
        return (
          Math.sign(Math.sin(TAU * (520 * t + 760 * t * t))) *
          (0.25 + 0.75 * u) *
          (Math.sin(TAU * (12 + 20 * u) * t) > 0 ? 1 : 0.25) *
          0.6
        );
      },
      { gain: 0.36 },
    ),
  laser: () =>
    render(
      1,
      (t) =>
        (Math.sin(TAU * (900 * t + 700 * t * t)) + 0.4 * Math.sin(TAU * (1804 * t + 1400 * t * t))) *
        (0.2 + 0.8 * t) *
        0.6,
      { gain: 0.32 },
    ),
  lock: () =>
    render(0.24, (t) => Math.sign(Math.sin(TAU * 1980 * t)) * (t % 0.06 < 0.035 ? 1 : 0) * 0.6, { gain: 0.34 }),
  grunt: () => {
    const l = lp1(700);
    return render(
      0.52,
      (t) =>
        l(((t * (92 - 30 * t)) % 1) * 2 - 1 + N() * 0.5) * env(t, 0.05, 5) * 2 +
        ping(t, 0.3, [310, 620, 1130], 14) * 0.8,
      { drive: 2, gain: 0.62 },
    );
  },
  whoosh: () => {
    const b = bp(540, 0.9);
    return render(0.38, (t) => b(N()) * Math.sin(clamp(t / 0.36) * Math.PI) * 2.2, { gain: 0.55 });
  },
  foeShot: () => {
    const p = sweep(1500, 190, 22),
      b = bp(1300, 1);
    return render(0.3, (t) => Math.sign(Math.sin(p(t))) * Math.exp(-t * 16) * 0.6 + b(N()) * Math.exp(-t * 34) * 1.3, {
      drive: 1.4,
      gain: 0.5,
    });
  },
  foeBeam: () => {
    const p = sweep(2900, 240, 11),
      h = hp1(2000);
    return render(
      0.45,
      (t) => Math.sin(p(t) + Math.sin(TAU * 90 * t) * 2) * Math.exp(-t * 9) + h(N()) * Math.exp(-t * 30) * 0.6,
      { drive: 1.7, gain: 0.6 },
    );
  },
  whizz: () => {
    const p = sweep(1500, 500, 9),
      b = bp(2100, 2);
    return render(0.22, (t) => (b(N()) * 2 + Math.sin(p(t)) * 0.35) * Math.sin(clamp(t / 0.2) * Math.PI), {
      gain: 0.4,
    });
  },
  hurt: () => {
    const p = sweep(170, 48, 17),
      l = lp1(900);
    return render(
      0.42,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 11) * 1.4 +
        l(N()) * Math.exp(-t * 26) * 1.6 +
        Math.sign(Math.sin(TAU * 110 * t)) * Math.exp(-t * 18) * 0.4,
      { drive: 2.1, gain: 0.85 },
    );
  },
  loss: () =>
    render(
      0.42,
      (t) => Math.sign(Math.sin(TAU * (t < 0.12 ? 392 : 262) * t)) * Math.exp(-(t % 0.12) * 9) * Math.exp(-t * 4) * 0.6,
      { gain: 0.36 },
    ),
  chime: () =>
    render(
      0.62,
      (t) =>
        [1, 1.5, 2, 3].reduce(
          (s, k, i) =>
            s +
            Math.sin(TAU * 660 * k * Math.max(0, t - i * 0.032)) *
              (t > i * 0.032 ? Math.exp(-(t - i * 0.032) * (9 + i * 3)) : 0) *
              (0.8 - i * 0.14),
          0,
        ),
      { drive: 1.15, gain: 0.5 },
    ),
  finisher: () => {
    const p = sweep(90, 28, 5),
      l = lp1(500);
    return render(
      1.5,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 3.4) * 1.7 +
        l(N()) * Math.exp(-t * 7) * 2.4 +
        [220, 277.2, 329.6, 440].reduce((s, f) => s + (((f * t) % 1) * 2 - 1), 0) * 0.22 * env(t, 0.01, 3.5),
      { drive: 2, gain: 1 },
    );
  },
  dash: () => {
    const b = bp(900, 0.7);
    return render(0.28, (t) => b(N()) * Math.sin(clamp(t / 0.26) * Math.PI) * Math.exp(-t * 4) * 2, { gain: 0.5 });
  },
  slide: () => {
    const b = bp(1300, 0.8),
      l = lp1(300);
    return render(0.62, (t) => (b(N()) * 0.9 + l(N()) * 1.6) * env(t, 0.03, 4), { gain: 0.42 });
  },
  jump: () => {
    const p = sweep(210, 330, 14);
    return render(0.14, (t) => Math.sin(p(t)) * Math.exp(-t * 20) * 0.5 + lp1(900)(N()) * Math.exp(-t * 40), {
      gain: 0.25,
    });
  },
  land: () => {
    const l = lp1(320);
    return render(0.2, (t) => l(N()) * Math.exp(-t * 26) * 3 + Math.sin(TAU * 68 * t) * Math.exp(-t * 24), {
      gain: 0.5,
    });
  },
  step: () => {
    const l = lp1(700),
      h = hp1(260);
    return render(0.09, (t) => h(l(N())) * Math.exp(-t * 60) * 2, { gain: 0.22 });
  },
  grab: () => {
    const l = lp1(800);
    return render(0.16, (t) => l(N()) * Math.exp(-t * 34) * 2 + ping(t, 0.02, [340, 610], 50) * 0.6, { gain: 0.42 });
  },
  thud: () => {
    const l = lp1(360);
    return render(0.2, (t) => l(N()) * Math.exp(-t * 26) * 3 + ping(t, 0, [260, 610, 1130], 40) * 0.5, { gain: 0.5 });
  },
  tick: () => render(0.12, (t) => ping(t, 0, [4300, 6500], 48) + ping(t, 0.05, [4700, 7100], 70) * 0.5, { gain: 0.2 }),
  casings: () => {
    const T = Array.from({ length: 6 }, () => [rr(0.18, 0.6), rr(3600, 6800)]);
    return render(
      0.85,
      (t) =>
        T.reduce(
          (s, q) => s + ping(t, q[0], [q[1], q[1] * 1.51], 42) * 0.4 + ping(t, q[0] + 0.09, [q[1] * 1.05], 60) * 0.2,
          0,
        ),
      { gain: 0.34 },
    );
  },
  reload1: () => {
    const h = hp1(900);
    return render(
      0.22,
      (t) =>
        h(N()) * (Math.exp(-t * 110) + (t > 0.09 ? Math.exp(-(t - 0.09) * 90) : 0)) +
        ping(t, 0, [1240, 2380, 3610], 48) +
        ping(t, 0.09, [980, 1890], 50) * 0.8,
      { drive: 1.4, gain: 0.5 },
    );
  },
  reload2: () =>
    render(
      0.2,
      (t) => ping(t, 0, [840, 1530, 2610], 44) + ping(t, 0.07, [1410, 2720], 60) * 0.7 + N() * Math.exp(-t * 130) * 0.5,
      { drive: 1.4, gain: 0.48 },
    ),
  reload3: () => {
    const h = hp1(700);
    return render(
      0.26,
      (t) =>
        ping(t, 0, [640, 1310, 2240, 3480], 34) * 1.2 +
        h(N()) * Math.exp(-t * 90) +
        ping(t, 0.05, [1720, 2960], 60) * 0.5,
      { drive: 1.6, gain: 0.58 },
    );
  },
  dry: () => render(0.07, (t) => ping(t, 0, [2100, 3400], 90) + N() * Math.exp(-t * 300) * 0.4, { gain: 0.32 }),
  ready: () =>
    render(
      0.3,
      (t) =>
        Math.sin(TAU * 880 * t) * Math.exp(-t * 16) * 0.6 +
        (t > 0.07 ? Math.sin(TAU * 1318 * t) * Math.exp(-(t - 0.07) * 14) * 0.6 : 0),
      { gain: 0.28 },
    ),
  focusIn: () => {
    const p = sweep(900, 110, 5);
    return render(0.8, (t) => Math.sin(p(t)) * env(t, 0.02, 4) + lp1(500)(N()) * env(t, 0.1, 5) * 1.4, { gain: 0.55 });
  },
  focusOut: () => {
    const p = sweep(120, 760, 6);
    return render(0.4, (t) => Math.sin(p(t)) * env(t, 0.1, 9), { gain: 0.4 });
  },
  ui: () => render(0.07, (t) => Math.sign(Math.sin(TAU * 660 * t)) * Math.exp(-t * 60), { gain: 0.2 }),
  uiGo: () =>
    render(
      0.42,
      (t) =>
        (((330 * t) % 1) * 2 - 1) * Math.exp(-t * 7) * 0.5 +
        (t > 0.08 ? (((495 * t) % 1) * 2 - 1) * Math.exp(-(t - 0.08) * 7) * 0.5 : 0) +
        N() * Math.exp(-t * 70),
      { drive: 1.5, gain: 0.5 },
    ),
  lift: () => {
    const l = lp1(420),
      p = sweep(70, 40, 6);
    return render(
      0.95,
      (t) =>
        l(N()) * env(t, 0.02, 6) * 3 +
        Math.sin(p(t)) * env(t, 0.01, 5) +
        ping(t, 0.02, [410, 730, 1290], 11) +
        ping(t, 0.24, [320, 640, 1090], 14) * 0.9,
      { drive: 2, gain: 0.85 },
    );
  },
  ding: () =>
    render(0.9, (t) => (Math.sin(TAU * 1046 * t) + 0.4 * Math.sin(TAU * 2093 * t)) * Math.exp(-t * 5), { gain: 0.34 }),
  tape: () => {
    const b = bp(1500, 0.6);
    return render(
      0.6,
      (t) =>
        (b(N()) + Math.sin(TAU * (300 + 2400 * t) * t) * 0.4) *
        (Math.sin(TAU * 19 * t) > -0.4 ? 1 : 0.3) *
        Math.sin(clamp(t / 0.6) * Math.PI),
      { gain: 0.5 },
    );
  },
  fall: () => {
    const p = sweep(1100, 160, 2.4);
    return render(0.9, (t) => Math.sin(p(t)) * env(t, 0.02, 3) * 0.6, { gain: 0.34 });
  },
  fallback: () => {
    const p = sweep(200, 900, 6);
    return render(0.42, (t) => Math.sin(p(t)) * env(t, 0.04, 7), { gain: 0.45 });
  },
  thunder: () => {
    const l = lp1(150),
      l2 = lp1(420);
    let c = 1;
    return render(
      3,
      (t, i) => {
        if (i % 1800 === 0) c = rr(0.4, 1);
        return (l(N()) * 7 + l2(N()) * 1.2) * c * env(t, 0.04, 1.4);
      },
      { drive: 1.3, gain: 0.8 },
    );
  },
  laugh: () => {
    const l = bp(900, 1);
    return render(
      1.1,
      (t) => {
        const k = (t * 6.4) % 1,
          f = (300 - t * 70) * (1 + 0.1 * Math.sin(TAU * 5 * t));
        return l(((f * t) % 1) * 2 - 1 + N() * 0.3) * Math.exp(-k * 4) * 2.4;
      },
      { drive: 1.6, gain: 0.55 },
    );
  },
  jingle: () => {
    const F = [523, 659, 784, 1046, 784, 1046];
    return render(
      0.8,
      (t) => {
        const i = Math.min(5, (t / 0.11) | 0);
        return Math.sign(Math.sin(TAU * F[i] * t)) * Math.exp(-(t - i * 0.11) * 10) * 0.6;
      },
      { gain: 0.4 },
    );
  },
  bossdown: () => {
    const p = sweep(160, 22, 2.2),
      l = lp1(420);
    return render(
      2.6,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 1.7) * 1.8 +
        l(N()) * Math.exp(-t * 2.4) * 3 +
        ping(t % 0.26, 0, [210, 430, 890], 9) * Math.exp(-t * 1.5),
      { drive: 2.4, gain: 1 },
    );
  },
  gate: () =>
    render(
      0.5,
      (t) =>
        [523, 784, 1046, 1568].reduce(
          (s, f, i) => s + (t > i * 0.045 ? (((f * t) % 1) * 2 - 1) * Math.exp(-(t - i * 0.045) * 11) : 0),
          0,
        ) * 0.35,
      { drive: 1.3, gain: 0.5 },
    ),
  beat: () => {
    const p = sweep(110, 42, 26),
      p2 = sweep(92, 38, 26);
    return render(
      0.42,
      (t) =>
        Math.sin(p(t)) * Math.exp(-t * 19) * 1.5 +
        (t > 0.14 ? Math.sin(p2(t - 0.14)) * Math.exp(-(t - 0.14) * 18) * 1.1 : 0),
      { drive: 1.6, gain: 1 },
    );
  },
};
const DR = {
  k: () => {
    const p = sweep(190, 46, 34);
    return render(0.3, (t) => Math.sin(p(t)) * Math.exp(-t * 11) * 1.5 + N() * Math.exp(-t * 300) * 0.5, {
      drive: 1.9,
      gain: 0.95,
    });
  },
  s: () => {
    const b = bp(1900, 0.5),
      p = sweep(260, 180, 30);
    return render(
      0.24,
      (t) =>
        (b(N()) * 2.4 + Math.sin(p(t)) * Math.exp(-t * 18)) *
        (t < 0.17 ? Math.exp(-t * 4) : Math.exp(-(t - 0.17) * 90) * 0.5),
      { drive: 1.9, gain: 0.8 },
    );
  },
  h: () => {
    const h = hp1(7000);
    return render(0.06, (t) => h(N()) * Math.exp(-t * 80), { gain: 0.3 });
  },
  o: () => {
    const h = hp1(6500);
    return render(0.2, (t) => h(N()) * Math.exp(-t * 17), { gain: 0.28 });
  },
  t: () => {
    const p = sweep(210, 80, 13);
    return render(0.36, (t) => (Math.sin(p(t)) + N() * 0.1) * Math.exp(-t * 9), { drive: 1.7, gain: 0.7 });
  },
  c: () => {
    const b = bp(1500, 0.9);
    return render(0.2, (t) => b(N()) * ((t < 0.03 ? (t % 0.01 < 0.006 ? 1 : 0.2) : 1) * Math.exp(-t * 20)) * 2, {
      drive: 1.4,
      gain: 0.55,
    });
  },
};
const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);
// progressions are root notes; chord shapes are minor/major triads stacked for the arpeggio
const SONGS = {
  menu: {
    root: [38, 34, 29, 36],
    ch: [
      [0, 3, 7],
      [0, 4, 7],
      [0, 4, 7],
      [0, 4, 7],
    ],
    base: { bass: 0, drums: 0, arp: 0.8, pad: 1, lead: 0, hats: 0.3 },
    lead: [],
  },
  lobby: {
    root: [40, 36, 38, 35],
    ch: [
      [0, 3, 7],
      [0, 4, 7],
      [0, 4, 7],
      [0, 3, 7],
    ],
    lead: [
      [0, 76, 3],
      [3, 79, 3],
      [6, 78, 2],
      [8, 74, 4],
      [14, 71, 2],
      [16, 72, 3],
      [19, 76, 3],
      [22, 74, 6],
      [32, 74, 3],
      [35, 78, 3],
      [38, 81, 2],
      [40, 78, 5],
      [48, 74, 3],
      [51, 71, 3],
      [54, 74, 2],
      [56, 71, 6],
    ],
  },
  arcade: {
    root: [45, 36, 43, 38],
    ch: [
      [0, 3, 7],
      [0, 4, 7],
      [0, 4, 7],
      [0, 4, 7],
    ],
    lead: [
      [0, 81, 2],
      [2, 84, 2],
      [4, 88, 4],
      [10, 86, 2],
      [12, 84, 4],
      [16, 79, 6],
      [24, 84, 2],
      [26, 83, 4],
      [32, 83, 2],
      [34, 79, 2],
      [36, 86, 4],
      [42, 84, 2],
      [44, 83, 4],
      [48, 78, 4],
      [52, 81, 4],
      [56, 86, 6],
    ],
  },
  servers: {
    root: [42, 42, 38, 40],
    ch: [
      [0, 3, 7],
      [0, 3, 10],
      [0, 4, 7],
      [0, 4, 7],
    ],
    lead: [
      [0, 73, 6],
      [8, 76, 3],
      [11, 78, 5],
      [18, 81, 2],
      [20, 80, 2],
      [22, 78, 2],
      [24, 76, 6],
      [32, 74, 6],
      [40, 78, 3],
      [43, 81, 5],
      [48, 80, 6],
      [56, 76, 3],
      [59, 75, 5],
    ],
  },
  roof: {
    root: [37, 35, 33, 32],
    ch: [
      [0, 3, 7],
      [0, 4, 7],
      [0, 4, 7],
      [0, 4, 7],
    ],
    lead: [
      [0, 80, 4],
      [4, 76, 2],
      [6, 80, 2],
      [8, 85, 6],
      [16, 83, 4],
      [20, 78, 2],
      [22, 83, 2],
      [24, 87, 6],
      [32, 85, 4],
      [36, 81, 2],
      [38, 85, 2],
      [40, 88, 6],
      [48, 87, 6],
      [56, 84, 3],
      [59, 80, 5],
    ],
  },
  boss: {
    root: [40, 41, 40, 38],
    ch: [
      [0, 3, 7],
      [0, 4, 7],
      [0, 3, 7],
      [0, 4, 7],
    ],
    lead: [
      [0, 76, 2],
      [3, 76, 2],
      [6, 79, 2],
      [8, 76, 2],
      [11, 74, 2],
      [14, 71, 2],
      [16, 77, 2],
      [19, 77, 2],
      [22, 81, 2],
      [24, 77, 2],
      [27, 76, 2],
      [30, 72, 2],
      [32, 76, 2],
      [35, 76, 2],
      [38, 83, 4],
      [44, 79, 4],
      [48, 78, 4],
      [52, 74, 4],
      [56, 69, 8],
    ],
  },
};
export class Audio_ {
  constructor() {
    this.buf = {};
    this.guns = {};
    this.ctx = null;
    this.lastAt = {};
    this.lastTake = {};
    this.song = 'menu';
    this.combo = 0;
    this.stepN = 0;
    this.nextT = 0;
    this.beatT = 0;
    this.lowK = 0;
    this.roomK = 'mid';
    this.voices = 0;
  }
  // pre-render in idle slices so the first shot never stalls
  prepare() {
    // a browser without Web Audio plays silent
    if (!window.AudioBuffer || !(window.AudioContext || window.webkitAudioContext)) {
      this.dead = true;
      return;
    }
    const jobs = [];
    for (const k of ['revolver', 'smg', 'shotgun']) {
      this.guns[k] = [];
      for (let i = 0; i < 6; i++) jobs.push(() => (this.guns[k][i] = gunTake(k, i)));
    }
    for (const k in FXR) jobs.push(() => (this.buf[k] = FXR[k]()));
    for (const k in DR) jobs.push(() => (this.buf['d_' + k] = DR[k]()));
    this.jobs = jobs;
    const run = () => {
      const t = performance.now();
      while (jobs.length && performance.now() - t < 9) jobs.shift()();
      if (jobs.length) setTimeout(run, 4);
      else this.ready = true;
    };
    run();
  }
  finish() {
    while (this.jobs?.length) this.jobs.shift()();
    this.ready = true;
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C || this.dead) return;
    let c;
    try {
      c = new C({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    // sound is optional: if the graph cannot be built the game runs silent instead of failing to start
    try {
      this.wire(c);
    } catch (e) {
      console.warn('DEAD AIR: sound is off', e);
      this.ctx = null;
      this.dead = true;
      c.close?.();
    }
  }
  wire(c) {
    this.ctx = c;
    const g = (v) => {
      const n = c.createGain();
      n.gain.value = v;
      return n;
    };
    this.master = g(1);
    this.lim = c.createDynamicsCompressor();
    this.lim.threshold.value = -9;
    this.lim.knee.value = 5;
    this.lim.ratio.value = 14;
    this.lim.attack.value = 0.002;
    this.lim.release.value = 0.14;
    this.clip = c.createWaveShaper();
    const cv = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) {
      const x = i / 512 - 1;
      cv[i] = (Math.tanh(x * 1.15) / Math.tanh(1.15)) * 0.97;
    }
    this.clip.curve = cv;
    this.master.connect(this.lim);
    this.lim.connect(this.clip);
    this.clip.connect(c.destination);
    this.sfx = g(1);
    this.sfx.connect(this.master);
    this.mus = g(1);
    this.mlp = c.createBiquadFilter();
    this.mlp.type = 'lowpass';
    this.open = Math.min(18000, c.sampleRate * 0.45);
    this.mlp.frequency.value = this.open;
    this.mlp.Q.value = 0.8;
    this.mus.connect(this.mlp);
    this.mlp.connect(this.master);
    this.pump = g(1);
    this.pump.connect(this.mus);
    this.drum = g(0.85);
    this.drum.connect(this.mus);
    this.dl = c.createDelay(1);
    this.dl.delayTime.value = 0.3;
    this.dfb = g(0.36);
    this.dlp = c.createBiquadFilter();
    this.dlp.frequency.value = 2600;
    this.dl.connect(this.dlp);
    this.dlp.connect(this.dfb);
    this.dfb.connect(this.dl);
    this.dlp.connect(this.pump);
    this.lay = {};
    for (const k of ['bass', 'arp', 'pad', 'lead', 'hats', 'drums']) {
      this.lay[k] = g(0);
      this.lay[k].connect(k === 'drums' || k === 'hats' ? this.drum : this.pump);
    }
    this.lay.arp.connect(this.dl);
    this.lay.lead.connect(this.dl);
    this.rev = {};
    for (const [k, d, w] of [
      ['small', 0.55, 5200],
      ['mid', 1.05, 4200],
      ['hall', 2.1, 3400],
      ['out', 1.5, 1900],
    ]) {
      const sr = c.sampleRate,
        n = (d * sr) | 0,
        b = c.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const a = b.getChannelData(ch),
          f = lp1(w, sr);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          a[i] = f(N()) * Math.pow(1 - t / d, 2.6) * (t < 0.012 ? 0 : 1);
        }
        const er = k === 'out' ? [0.17, 0.34, 0.52] : [0.013, 0.021, 0.034, 0.047].map((x) => x * (0.6 + d * 0.6));
        for (const e of er) {
          const i = ((e + ch * 0.003) * sr) | 0;
          if (i < n) a[i] += (k === 'out' ? 0.5 : 0.8) * (1 - e / d);
        }
      }
      const v = c.createConvolver();
      v.buffer = b;
      const o = g(k === 'out' ? 0.5 : 0.62);
      v.connect(o);
      o.connect(this.sfx);
      this.rev[k] = v;
    }
    this.send = g(1);
    this.room(this.roomK);
    this.setVol();
    this.nextT = c.currentTime + 0.1;
  }
  setVol() {
    if (!this.ctx) return;
    const o = G.opt,
      t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(o.mute ? 0 : 1, t, 0.02);
    this.sfx.gain.setTargetAtTime(o.sfx * 1.0, t, 0.02);
    this.mus.gain.setTargetAtTime(o.music * 0.5, t, 0.02);
  }
  room(k) {
    this.roomK = k;
    if (!this.ctx) return;
    this.send.disconnect();
    this.send.connect(this.rev[k]);
  }
  src(b, v, rate, pan, lpf, wet, when = 0) {
    const c = this.ctx;
    if (this.voices > 46 && v < 0.5) return null;
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = v;
    let n = s;
    if (lpf) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lpf;
      n.connect(f);
      n = f;
    }
    n.connect(g);
    let o = g;
    if (pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      o = p;
    }
    o.connect(this.sfx);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      o.connect(w);
      w.connect(this.send);
    }
    this.voices++;
    s.onended = () => {
      this.voices--;
      o.disconnect();
    };
    s.start(c.currentTime + when);
    return s;
  }
  play(k, o = {}) {
    if (!this.ctx || G.headless || G.opt.mute) return;
    const b = this.buf[k];
    if (!b) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastAt[k] || 0) < 0.022) return;
    this.lastAt[k] = t;
    const slow = G.tscale < 0.8 && k !== 'chime' && k !== 'beat' ? lerp(0.7, 1, G.tscale) : 1;
    this.src(b, o.v ?? 1, (o.rate || 1) * rr(0.96, 1.04) * slow, o.pan || 0, 0, o.wet ?? 0.16);
  }
  spat(x, y, z) {
    const p = G.player,
      dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, y - p.y - 1.4, dz);
    const a = wrapPi(Math.atan2(-dx, -dz) - p.yaw);
    return {
      d,
      pan: -Math.sin(a) * Math.min(1, d / 2.5) * 0.92,
      back: Math.cos(a) < -0.2,
      v: 1 / (1 + Math.pow(d / 7, 1.5)),
    };
  }
  at(k, x, y, z, v = 1) {
    if (!this.ctx || G.headless || G.opt.mute) return;
    const b = this.buf[k];
    if (!b) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastAt[k] || 0) < 0.03) return;
    this.lastAt[k] = t;
    const s = this.spat(x, y, z);
    if (s.d > 45) return;
    const slow = G.tscale < 0.8 ? lerp(0.7, 1, G.tscale) : 1;
    this.src(
      b,
      v * s.v * 1.15,
      rr(0.93, 1.07) * slow,
      s.pan,
      s.back ? 2600 : s.d > 16 ? 5000 : 0,
      0.24 + clamp(s.d / 30) * 0.4,
    );
  }
  gun(k, up) {
    if (!this.ctx || G.headless || G.opt.mute || !this.guns[k][5]) return;
    let i = (R() * 6) | 0;
    if (i === this.lastTake[k]) i = (i + 1) % 6;
    this.lastTake[k] = i;
    const r = up === 'slugs' ? 0.84 : up === 'hair' ? 1.1 : 1;
    const v = k === 'smg' ? 0.66 : k === 'shotgun' ? 1.12 : 0.98;
    this.src(this.guns[k][i], v, r * rr(0.985, 1.015), 0.1, 0, k === 'smg' ? 0.16 : 0.36);
    if (up === 'split') {
      this.src(this.guns[k][(i + 2) % 6], v * 0.5, 1.12, -0.35, 0, 0.2, 0.012);
      this.src(this.guns[k][(i + 4) % 6], v * 0.5, 1.2, 0.5, 0, 0.2, 0.021);
    }
    if (up === 'slugs') this.src(this.buf.kickhit, 0.5, 0.7, 0, 0, 0.1);
    const t = this.ctx.currentTime,
      p = this.pump.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.55, t);
    p.linearRampToValueAtTime(1, t + 0.16);
  }
  chime(n, combo) {
    if (!this.ctx || G.headless || G.opt.mute) return;
    const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    const st = sc[clamp(Math.round(combo * 1.4 + n * 0.5), 0, 8)];
    this.src(this.buf.chime, 0.72, Math.pow(2, (st - 3) / 12), 0, 0, 0.2);
  }
  whine(e) {
    if (!this.ctx || G.headless || G.opt.mute) return null;
    const c = this.ctx,
      o = c.createOscillator(),
      o2 = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      f = c.createBiquadFilter();
    o.type = 'sawtooth';
    o2.type = 'square';
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 1.2;
    g.gain.value = 0;
    o.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(p);
    p.connect(this.sfx);
    o.frequency.value = 300;
    o2.frequency.value = 303;
    o.start();
    o2.start();
    let dead = false;
    const self = {
      set: (k, q) => {
        if (dead) return;
        const s = this.spat(q.x, q.y + 1, q.z),
          t = c.currentTime;
        const fr = 300 + k * k * 1500 + Math.sin(t * (30 + k * 40)) * 30;
        o.frequency.setTargetAtTime(fr, t, 0.02);
        o2.frequency.setTargetAtTime(fr * 1.012, t, 0.02);
        f.frequency.setTargetAtTime(700 + k * 2600, t, 0.03);
        g.gain.setTargetAtTime(s.v * (0.18 + k * 0.3), t, 0.02);
        p.pan.setTargetAtTime(s.pan, t, 0.03);
      },
      stop: () => {
        if (dead) return;
        dead = true;
        const t = c.currentTime;
        g.gain.setTargetAtTime(0, t, 0.02);
        o.stop(t + 0.15);
        o2.stop(t + 0.15);
      },
    };
    (this.whines ||= new Set()).add(self);
    return self;
  }
  stopWhines() {
    for (const w of this.whines || []) w.stop();
    this.whines?.clear();
  }
  setSong(k) {
    if (this.song === k) return;
    this.song = k;
    this.stepN = 0;
  }
  // ---- sequencer ----
  osc(type, f, t, d, v, out, o = {}) {
    const c = this.ctx,
      a = c.createOscillator(),
      g = c.createGain();
    a.type = type;
    a.frequency.setValueAtTime(f, t);
    if (o.det) a.detune.value = o.det;
    let n = a;
    if (o.lp) {
      const q = c.createBiquadFilter();
      q.type = 'lowpass';
      q.Q.value = o.q || 4;
      q.frequency.setValueAtTime(o.lp, t);
      q.frequency.exponentialRampToValueAtTime(Math.max(80, o.lp2 || o.lp), t + (o.fd || d));
      a.connect(q);
      n = q;
    }
    if (o.vib) {
      const l = c.createOscillator(),
        lg = c.createGain();
      l.frequency.value = 5.6;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(d, 0.3));
      l.connect(lg);
      lg.connect(a.frequency);
      l.start(t);
      l.stop(t + d + 0.1);
    }
    n.connect(g);
    g.connect(out);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + (o.a || 0.004));
    g.gain.setValueAtTime(v, t + Math.max(0.005, d * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    a.start(t);
    a.stop(t + d + 0.02);
  }
  hitD(k, t, v, out, r = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.buf['d_' + k];
    if (!s.buffer) return;
    s.playbackRate.value = r;
    const g = this.ctx.createGain();
    g.gain.value = v;
    s.connect(g);
    g.connect(out);
    s.start(t);
  }
  step(n, t) {
    const S = SONGS[this.song] || SONGS.lobby,
      L = this.lay,
      bar = Math.floor(n / 16) % 4,
      s = n % 16,
      root = S.root[bar],
      ch = S.ch[bar],
      menu = this.song === 'menu',
      cyc = Math.floor(n / 64),
      boss = this.song === 'boss';
    const q = 0.1;
    if (!menu) {
      if (s % 4 === 0) {
        this.hitD('k', t, 0.95, L.drums);
        const p = this.pump.gain;
        p.setValueAtTime(0.42, t);
        p.linearRampToValueAtTime(1, t + 0.2);
      }
      if (s === 4 || s === 12) {
        this.hitD('s', t, 0.82, L.drums);
      }
      if (n % 64 >= 60 && cyc % 2) this.hitD('t', t, 0.7, L.drums, 1.5 - (n % 4) * 0.2);
      if (bar === 3 && s === 14) this.hitD('s', t, 0.5, L.drums, 1.1);
      if (s % 2 === 0) this.hitD(s % 4 === 2 ? 'o' : 'h', t, s % 4 === 2 ? 0.55 : 0.4, L.hats);
      else this.hitD('h', t, 0.22, L.hats, 1.1);
      if (s === 4 || s === 12) this.hitD('c', t, 0.4, L.hats);
    }
    const bp_ = boss
      ? [0, 0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 3, 0, 12, 1]
      : [0, null, 0, 12, 0, 0, null, 12, 0, null, 0, 12, 0, 0, 12, 7];
    const b = bp_[s];
    if (b != null && !menu) {
      const f = mf(root - 12 + b);
      this.osc('sawtooth', f, t, q * 0.95, 0.34, L.bass, {
        lp: 340 + (s % 4 === 2 ? 900 : 420),
        lp2: 130,
        q: 7,
        fd: 0.09,
      });
      this.osc('square', (f / 2) * 2, t, q * 0.9, 0.15, L.bass, { lp: 420, lp2: 160 });
    }
    if (menu && s === 0) this.osc('sine', mf(root - 12), t, 1.55, 0.32, L.pad);
    const A = [ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12, ch[2], ch[0] + 12, ch[1]];
    const an = root + 24 + A[(n + (cyc % 2 ? n >> 2 : 0)) % 8];
    if (!menu || s % 2 === 0)
      this.osc('square', mf(an), t, menu ? 0.19 : 0.085, menu ? 0.05 : 0.062, L.arp, {
        lp: menu ? 1500 : 3200,
        lp2: 500,
        q: 2,
      });
    if (s === 0)
      for (const c of ch)
        for (const d of [-9, 8])
          this.osc('sawtooth', mf(root + 12 + c), t, 1.58, menu ? 0.034 : 0.026, L.pad, {
            det: d,
            lp: menu ? 700 : 950,
            lp2: menu ? 1500 : 620,
            q: 1,
            a: menu ? 0.4 : 0.05,
          });
    for (const [st, note, len] of S.lead)
      if (st === n % 64) {
        for (const d of [-8, 7])
          this.osc('sawtooth', mf(note), t, len * q * 1.05, 0.058, L.lead, {
            det: d,
            lp: 3800,
            lp2: 1300,
            q: 2,
            vib: true,
            a: 0.012,
          });
        if (this.combo >= 5)
          this.osc('square', mf(note + (ch[1] === 3 ? -5 : -4)), t, len * q, 0.03, L.lead, { lp: 2400, lp2: 900 });
      }
  }
  update(dt) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || G.headless) return;
    const t = c.currentTime;
    if (this.nextT < t - 0.3) this.nextT = t + 0.05;
    let guard = 0;
    while (this.nextT < t + 0.16 && guard++ < 8) {
      if (this.ready && G.opt.music > 0) this.step(this.stepN, this.nextT);
      this.stepN++;
      this.nextT += 0.1;
    }
    const m = this.combo,
      S = SONGS[this.song]?.base;
    const want = S || {
      bass: 1,
      drums: 1,
      pad: 0.8,
      arp: m >= 2 ? 1 : 0.28,
      hats: m >= 2 ? 1 : 0.45,
      lead: m >= 3 ? 1 : 0,
    };
    for (const k in this.lay) this.lay[k].gain.setTargetAtTime(want[k] ?? 0, t, k === 'lead' ? 0.12 : 0.06);
    const low = G.live && G.clock < 3 && G.player.alive;
    this.lowK = low ? 1 : 0;
    const paused = G.paused || G.state === 'upgrade';
    const f = paused ? 420 : low ? lerp(210, 900, G.clock / 3) : G.player.focusT > 0 ? 900 : this.open;
    this.mlp.frequency.setTargetAtTime(f, t, low || paused ? 0.12 : 0.025);
    if (low && !G.paused) {
      this.beatT -= dt * (G.tscale < 0.8 ? 0.6 : 1);
      if (this.beatT <= 0) {
        this.beatT = lerp(0.3, 0.82, clamp(G.clock / 3));
        this.src(this.buf.beat, lerp(1.25, 0.75, G.clock / 3), lerp(1.12, 0.95, G.clock / 3), 0, 0, 0.05);
        G.hud.beat();
      }
    } else this.beatT = 0;
  }
  hide(h) {
    if (!this.ctx) return;
    if (h) this.ctx.suspend();
    else this.ctx.resume();
  }
}
