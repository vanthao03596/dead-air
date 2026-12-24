// Shared singleton, palette, tuning and math helpers.
import * as THREE from 'three';
export const G = { debug: {} };
export const PAL = {
  ink: 0x14101f,
  violet: 0x2b1e4f,
  teal: 0x1fa7a0,
  mag: 0xff2e88,
  acid: 0xf4f01b,
  red: 0xff2a2a,
  white: 0xf3f0e6,
};
export const CSS = {
  ink: '#14101F',
  violet: '#2B1E4F',
  teal: '#1FA7A0',
  mag: '#FF2E88',
  acid: '#F4F01B',
  red: '#FF2A2A',
  white: '#F3F0E6',
};
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t) => Math.pow(clamp(t), 3);
export const easeBack = (t) => {
  t = clamp(t);
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
export const wrapPi = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const TAU = Math.PI * 2;
export class RNG {
  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) {
    return a + (b - a) * this.next();
  }
  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  pick(a) {
    return a[Math.floor(this.next() * a.length)];
  }
  chance(p) {
    return this.next() < p;
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}
export const R = Math.random;
export const rr = (a, b) => a + (b - a) * Math.random();
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const DIFF = {
  rerun: {
    key: 'rerun',
    name: 'RERUN',
    blurb: '3 takes · slow drain · aim assist',
    takes: 3,
    drain: 0.75,
    count: 6,
    cap: 5,
    slots: 2,
    assist: 1,
    focus: null,
    tele: 1.35,
    enemySpeed: 0.88,
    cd: 1.35,
    boss: 0.8,
    shredder: 0.86,
  },
  prime: {
    key: 'prime',
    name: 'PRIME TIME',
    blurb: '3 takes · full drain · 4 s Focus',
    takes: 3,
    drain: 1,
    count: 8,
    cap: 7,
    slots: 2,
    assist: 0,
    focus: { dur: 4, rec: 6 },
    tele: 1,
    enemySpeed: 1,
    cd: 1,
    boss: 1,
    shredder: 1,
  },
  dead: {
    key: 'dead',
    name: 'DEAD AIR',
    blurb: '2 takes · fast drain · 2.5 s Focus',
    takes: 2,
    drain: 1.25,
    count: 10,
    cap: 9,
    slots: 3,
    assist: 0,
    focus: { dur: 2.5, rec: 8 },
    tele: 0.85,
    enemySpeed: 1.1,
    cd: 0.8,
    boss: 1,
    shredder: 1.08,
  },
};
export const DIFF_KEYS = ['rerun', 'prime', 'dead'];
export const GAIN = { body: 2, head: 3, kick: 4, hazard: 4, finisher: 5, soda: 2 };
export const LOSS = { light: 1, heavy: 2, pit: 3 };
export const IFRAME = 0.5;

export const RUNNERS = {
  rico: {
    key: 'rico',
    name: 'RICO FLASH',
    tag: 'ALL-ROUND STUNTMAN',
    cap: 10,
    speed: 8.2,
    dashes: 1,
    dashCd: 1.15,
    kick: 1,
    jump: 7.4,
    gun: {
      key: 'revolver',
      name: 'HEAVY REVOLVER',
      mag: 6,
      rate: 0.27,
      dmg: 34,
      pellets: 1,
      spread: 0.002,
      reload: 0.92,
      recoil: 1.15,
      range: 70,
      fall: 0,
      auto: false,
      push: 5,
    },
  },
  jinx: {
    key: 'jinx',
    name: 'JINX VEGA',
    tag: 'ROLLER-DERBY SPEEDSTER',
    cap: 8,
    speed: 9.4,
    dashes: 2,
    dashCd: 0.95,
    kick: 0.92,
    jump: 7.8,
    gun: {
      key: 'smg',
      name: 'MACHINE PISTOL',
      mag: 30,
      rate: 0.075,
      dmg: 14,
      pellets: 1,
      spread: 0.017,
      reload: 0.78,
      recoil: 0.34,
      range: 55,
      fall: 0,
      auto: true,
      push: 1.6,
    },
  },
  brick: {
    key: 'brick',
    name: 'BRICK MALONE',
    tag: 'RETIRED WRESTLER',
    cap: 12,
    speed: 7.3,
    dashes: 1,
    dashCd: 1.35,
    kick: 1.5,
    jump: 7.2,
    gun: {
      key: 'shotgun',
      name: 'SAWN-OFF',
      mag: 2,
      rate: 0.24,
      dmg: 11,
      pellets: 9,
      spread: 0.062,
      reload: 0.82,
      recoil: 1.9,
      range: 32,
      fall: 1,
      auto: false,
      push: 3.2,
    },
  },
};
export const RUNNER_KEYS = ['rico', 'jinx', 'brick'];
export const SPECIALS = {
  katana: { key: 'katana', name: 'NEON KATANA', short: 'KATANA', cd: 4, range: 5.2, tip: 'LUNGE + SPLIT' },
  tesla: { key: 'tesla', name: 'TESLA RIFLE', short: 'TESLA', cd: 6, range: 22, tip: 'CHAIN STUN' },
  boombox: { key: 'boombox', name: 'BOOMBOX CANNON', short: 'BOOMBOX', cd: 7, range: 7.5, tip: 'WIDE BLAST' },
  hook: { key: 'hook', name: 'MAGNETIC HOOK', short: 'HOOK', cd: 3.2, range: 24, tip: 'PULL + ZIP' },
};
export const SPECIAL_KEYS = ['katana', 'tesla', 'boombox', 'hook'];
export const UPG_A = {
  slugs: {
    key: 'slugs',
    name: 'HEAVY SLUGS',
    desc: 'Shots punch through bodies and shields.',
    stat: '45% MORE DAMAGE. PIERCES',
  },
  hair: { key: 'hair', name: 'HAIR TRIGGER', desc: 'Same iron, far less patience.', stat: '1.8X FIRE RATE' },
  split: { key: 'split', name: 'SPLIT SHOT', desc: 'Every trigger pull fans out.', stat: '3X PROJECTILES' },
};
export const UPG_B = {
  blood: {
    key: 'blood',
    name: 'BLOOD BANK',
    desc: 'Every fifth hit pays back half a second.',
    stat: '5 HITS = 0.5 SEC BACK',
  },
  over: { key: 'over', name: 'OVERTIME', desc: 'Your heart learns to count higher.', stat: '3 SEC MORE CLOCK CAP' },
  bullet: {
    key: 'bullet',
    name: 'BULLET TIME',
    desc: 'Headshots drag the world, and the clock.',
    stat: 'HEADSHOT = SLOW-MO',
  },
};
export const PERKS = [
  { key: 'espresso', stars: 2, name: 'ESPRESSO', desc: 'Faster dash recovery' },
  { key: 'steel', stars: 5, name: 'STEEL TOE', desc: 'Quicker kicks' },
  { key: 'quick', stars: 9, name: 'QUICK DRAW', desc: 'Faster special reloads' },
];
export const EPISODES = {
  pilot: {
    key: 'pilot',
    no: 1,
    name: 'PILOT EPISODE',
    blurb: 'Six floors up. One very tall producer.',
    chal: 'Clear in under 170 s',
    par: 170,
  },
  rush: {
    key: 'rush',
    no: 2,
    name: 'RATINGS RUSH',
    blurb: 'Twelve gates. One wall of shredders.',
    chal: 'Clear in under 50 s',
    par: 50,
  },
  freight: {
    key: 'freight',
    no: 3,
    name: 'FREIGHT ELEVATOR',
    blurb: 'Hold the relay. Three legs. Going up.',
    chal: 'Keep the relay at 70% or more',
    hull: 70,
  },
  sweeps: {
    key: 'sweeps',
    no: 4,
    name: 'SWEEPS WEEK',
    blurb: 'Three stars to cancel. In person.',
    chal: 'Clear in under 100 s',
    par: 100,
  },
};
export const EPISODE_KEYS = ['pilot', 'rush', 'freight', 'sweeps'];
export const SET_KEYS = ['lobby', 'arcade', 'servers', 'roof'];
export const SET_NAMES = {
  lobby: 'NEON LOBBY',
  arcade: 'SHOPPING ARCADE',
  servers: 'SERVER FARM',
  roof: 'STORM ROOFTOP',
  auto: 'AUTO',
};
