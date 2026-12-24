// HUD, menus and screens. DOM is only touched when a value changes.
import {
  G,
  CSS,
  RUNNERS,
  RUNNER_KEYS,
  SPECIALS,
  SPECIAL_KEYS,
  UPG_A,
  UPG_B,
  PERKS,
  DIFF,
  DIFF_KEYS,
  EPISODES,
  EPISODE_KEYS,
  SET_KEYS,
  SET_NAMES,
  clamp,
  lerp,
  TAU,
  RNG,
  R,
} from './core.js';
import { drawPortrait, moodOf } from './phone.js';
import { ASPECT } from './atlas.js';
const $ = (s, r = document) => r.querySelector(s);
const ICON = {
  katana:
    '<svg viewBox="0 0 60 40"><path d="M4 34 44 6q8-3 13-2-3 6-9 10L12 36z"/><path d="M8 26l9 11-4 3L4 29z"/></svg>',
  tesla: '<svg viewBox="0 0 60 40"><path d="M34 1 12 23h13l-5 16 26-23H32z"/></svg>',
  boombox:
    '<svg viewBox="0 0 60 40"><path fill-rule="evenodd" d="M14 9V3h32v6h10v27H4V9zM19 7h22v2H19zM16 15a8 8 0 100 16 8 8 0 000-16zm28 0a8 8 0 100 16 8 8 0 000-16zm-19 1v6h10v-6zM16 20a3 3 0 110 6 3 3 0 010-6zm28 0a3 3 0 110 6 3 3 0 010-6z"/></svg>',
  hook: '<svg viewBox="0 0 60 40"><path fill-rule="evenodd" d="M4 4h16v10h14a6 6 0 010 12H20v10H4V26h14V14H4zm34 1c20 0 20 30 0 30v-9c8 0 8-12 0-12z"/></svg>',
};
const UI = {
  slugs:
    '<svg viewBox="0 0 200 90"><g fill="#F3F0E6"><path d="M20 36h60l26 9-26 9H20z"/><path d="M112 20h10v50h-10zM136 20h10v50h-10zM160 20h10v50h-10z" fill="#1FA7A0"/><path d="M100 43h92v4h-92z" fill="#FF2E88"/></g></svg>',
  hair: '<svg viewBox="0 0 200 90"><g fill="#F3F0E6"><path d="M16 20h34l14 6-14 6H16zM66 39h34l14 6-14 6H66zM116 58h34l14 6-14 6h-34z"/><path fill="#FF2E88" d="M4 23h8v6H4zM50 42h12v6H50zM98 61h14v6H98zM130 20h50v6h-50zM150 32h34v6h-34z"/></g></svg>',
  split:
    '<svg viewBox="0 0 200 90"><g fill="#F3F0E6"><path d="M20 38h30v14H20z"/><path d="m160 8 24-2-14 18zM166 38l26 7-26 7zM160 82l24 2-14-18z"/><path stroke="#FF2E88" stroke-width="5" d="M54 45h108M54 42l106-26M54 48l106 26"/></g></svg>',
  blood:
    '<svg viewBox="0 0 200 90"><path fill="#FF2E88" d="M100 8q30 34 30 50a30 30 0 01-60 0q0-16 30-50z"/><path fill="#F3F0E6" d="M94 42h12v12h12v12h-12v12H94V66H82V54h12z"/></svg>',
  over: '<svg viewBox="0 0 200 90"><circle cx="100" cy="48" r="32" fill="none" stroke="#F3F0E6" stroke-width="8"/><path d="M97 28h7v20l14 9-4 6-17-11zM90 4h20v10H90z" fill="#F3F0E6"/><path fill="#1FA7A0" d="M150 40h12V28h12v12h12v12h-12v12h-12V52h-12z"/></svg>',
  bullet:
    '<svg viewBox="0 0 200 90"><g fill="none" stroke="#1FA7A0" stroke-width="5"><ellipse cx="60" cy="45" rx="10" ry="34"/><ellipse cx="86" cy="45" rx="8" ry="25"/><ellipse cx="108" cy="45" rx="6" ry="17"/></g><path fill="#F3F0E6" d="M120 36h30l24 9-24 9h-30z"/><path stroke="#FF2E88" stroke-width="4" d="M20 45h96"/></svg>',
};
export class HUD {
  constructor() {
    this.el = $('#hud');
    this.c = {};
    this.th = [];
    const T = $('#threats');
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      d.className = 'th';
      T.append(d);
      this.th.push(d);
    }
    this.hurts = [];
    const sp = $('#sps');
    sp.innerHTML = SPECIAL_KEYS.map(
      (k, i) =>
        `<div class="sp" data-k="${k}"><em>${i + 1}</em>${ICON[k]}<u></u><small>${SPECIALS[k].short}</small></div>`,
    ).join('');
    this.sp = {};
    for (const d of sp.children) this.sp[d.dataset.k] = { d, u: $('u', d), v: -1 };
    this.scoreShown = 0;
  }
  set(id, v) {
    if (this.c[id] === v) return;
    this.c[id] = v;
    $('#' + id).textContent = v;
  }
  cls(id, k, on) {
    const q = id + k;
    if (this.c[q] === on) return;
    this.c[q] = on;
    (id === 'body' ? document.body : $('#' + id)).classList.toggle(k, on);
  }
  sty(id, p, v) {
    const q = id + p;
    if (this.c[q] === v) return;
    this.c[q] = v;
    $('#' + id).style[p] = v;
  }
  show(on) {
    this.el.classList.toggle('hide', !on);
    document.body.classList.toggle('playing', on);
  }
  takes(n, max) {
    const k = n + '/' + max + G.run.key;
    if (this.c.tk === k) return;
    this.c.tk = k;
    const t = $('#takeN');
    t.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 88;
      drawPortrait(c.getContext('2d'), G.run.key, i < n ? 'grin' : 'panic', 0.4, 0, 0, 0.4);
      if (i >= n) c.className = 'off';
      t.append(c);
    }
  }
  objective(a, b, pips) {
    this.set('objA', a);
    if (this.c.objB !== b) {
      this.set('objB', b);
      const o = $('#obj');
      o.classList.add('hot');
      clearTimeout(this.ht);
      this.ht = setTimeout(() => o.classList.remove('hot'), 900);
    }
    const k = pips ? pips.join() : '';
    if (this.c.pp !== k) {
      this.c.pp = k;
      $('#pips').innerHTML =
        pips && pips[1]
          ? Array.from({ length: pips[1] }, (_, i) => `<u class="${i < pips[0] ? 'x' : ''}"></u>`).join('')
          : '';
    }
  }
  toast(t, c = '') {
    const T = $('#toast');
    if (T.lastChild && T.lastChild.textContent === t && performance.now() - this.lt < 900) return;
    this.lt = performance.now();
    while (T.children.length > 1) T.firstChild.remove();
    const d = document.createElement('div');
    d.textContent = t;
    d.className = c;
    T.append(d);
    setTimeout(() => d.remove(), 1250);
  }
  hitmark(k) {
    const h = $('#hm');
    h.className = '';
    void h.offsetWidth;
    h.className = k ? 'k' : 'h';
  }
  beat() {
    const l = $('#lowT');
    l.classList.remove('bt');
    void l.offsetWidth;
    l.classList.add('bt');
  }
  hurtFrom(a) {
    this.hurts.push({ a: a + G.player.yaw, t: 0.9 });
    const x = -Math.sin(a),
      y = Math.cos(a);
    G.gfx.U.uHurt.value.set(x, y, 1);
  }
  ready(k) {
    const s = this.sp[k];
    if (!s) return;
    s.d.classList.remove('rdy');
    void s.d.offsetWidth;
    s.d.classList.add('rdy');
  }
  pickSpecial() {}
  update(dt) {
    const p = G.player,
      ep = G.ep;
    if (!ep) return;
    const sc = Math.round((this.scoreShown += (G.score - this.scoreShown) * Math.min(1, dt * 14)));
    this.set('scN', sc.toLocaleString('en-US'));
    const m = ep.mult();
    this.set('cbN', '×' + m);
    this.sty('cbF', 'transform', `scaleX(${clamp(ep.comboT / 3.4).toFixed(2)})`);
    this.cls('combo', 'c3', m >= 3);
    this.cls('combo', 'c5', m >= 5);
    const g = p.gun;
    this.set('amN', p.reloadT >= 0 ? '··' : p.ammo);
    this.set('amM', '/' + g.mag);
    this.set('amG', p.reloadT >= 0 ? 'RELOADING' : g.name);
    this.cls('amN', 'low', p.ammo <= Math.ceil(g.mag * 0.2));
    for (const k in this.sp) {
      const s = this.sp[k],
        v = clamp(p.spCd[k] / SPECIALS[k].cd),
        q = Math.round(v * 40);
      if (s.v !== q) {
        s.v = q;
        s.u.style.transform = `scaleY(${v.toFixed(3)})`;
        s.d.classList.toggle('cd', q > 0);
      }
      const on = p.special === k;
      if (s.on !== on) {
        s.on = on;
        s.d.classList.toggle('on', on);
      }
      if (on) {
        const b = this.tx || (this.tx = $('#tbtns .tx'));
        if (this.txK !== k) {
          this.txK = k;
          b.textContent = SPECIALS[k].short;
        }
        if (this.txQ !== q) {
          this.txQ = q;
          b.classList.toggle('cd', q > 0);
          b.style.setProperty('--q', (q / 40) * 100 + '%');
        }
      }
    }
    const low = G.live && G.clock < 3 && p.alive;
    this.cls('lowT', 'on', low);
    if (low) this.set('lowT', G.clock.toFixed(1));
    const sp = Math.round(clamp(p.speedH * 0.5 + (p.fireCd > 0 ? 6 : 0), 0, 11));
    this.sty('ret', '--x', sp);
    if (this.c.rs !== sp) {
      this.c.rs = sp;
      $('#ret').style.setProperty('--sp', sp + 'px');
    }
    // aim highlight
    this.aimT = (this.aimT || 0) - dt;
    if (this.aimT <= 0) {
      this.aimT = 0.06;
      let hot = false;
      const d = p.dir(this._d || (this._d = p.eyePos(G.tmpV()).clone())),
        e = { x: p.x, y: p.y + p.eye, z: p.z };
      const w = G.world.ray(e.x, e.y, e.z, d.x, d.y, d.z, 50);
      for (const t of G.targets())
        if (t.rayTest(e.x, e.y, e.z, d.x, d.y, d.z, w ? w.t : 50)) {
          hot = true;
          break;
        }
      this.cls('ret', 'hot', hot);
    }
    // directional threats
    let n = 0;
    const add = (a, cl, op) => {
      if (n >= this.th.length) return;
      const d = this.th[n++];
      d.style.transform = `rotate(${(-a).toFixed(3)}rad)`;
      d.style.opacity = op;
      if (d._c !== cl) {
        d._c = cl;
        d.className = 'th ' + cl;
      }
    };
    for (const h of this.hurts) {
      h.t -= dt;
      if (h.t > 0) add(h.a - p.yaw, 'hurt', Math.min(1, h.t * 2));
    }
    this.hurts = this.hurts.filter((h) => h.t > 0);
    const ang = (x, z) => {
      let a = Math.atan2(-(x - p.x), -(z - p.z)) - p.yaw;
      return Math.atan2(Math.sin(a), Math.cos(a));
    };
    for (const e of G.enemies)
      if (e.alive && e.charge > 0) {
        const a = ang(e.x, e.z);
        if (Math.abs(a) > 0.5) add(a, '', 0.55 + 0.45 * Math.sin(G.time * 24));
      }
    for (const s of G.shots.a)
      if (n < 7) {
        const a = ang(s.x, s.z);
        if (Math.abs(a) > 0.9 && Math.hypot(s.x - p.x, s.z - p.z) < 14) add(a, '', 0.8);
      }
    for (; n < this.th.length;) {
      const d = this.th[n++];
      if (d.style.opacity !== '0') d.style.opacity = 0;
    }
    // guide arrow
    const gd = ep.guide?.();
    if (gd && p.alive) {
      const a = ang(gd.lx ?? gd.x, gd.lz ?? gd.z);
      this.cls('guide', 'hide', false);
      const q = Math.round(-a * 40) / 40;
      if (this.c.ga !== q) {
        this.c.ga = q;
        $('#guide svg').style.transform = `rotate(${q}rad)`;
      }
      this.set('guideT', gd.label + ' ' + Math.max(1, Math.round(gd.d ?? Math.hypot(gd.x - p.x, gd.z - p.z))) + ' M');
      this.cls('guide', 'ex', !!gd.exit);
    } else this.cls('guide', 'hide', true);
    const f = G.diff.focus;
    this.cls('fbar', 'hide', !f);
    if (f) {
      const v = p.focusT > 0 ? p.focusT / f.dur : 1 - clamp(p.focusCd / f.rec);
      this.sty('fbar', '--v', 0);
      if (Math.abs((this.c.fv ?? -1) - v) > 0.01) {
        this.c.fv = v;
        $('#fbar u').style.transform = `scaleX(${v.toFixed(2)})`;
      }
      this.cls('fbar', 'rdy', p.focusCd <= 0);
    }
    const H = G.gfx.U.uHurt.value;
    if (H.z > 0) H.z = Math.max(0, H.z - dt * 2.6);
  }
  boss(name, v) {
    this.cls('bossbar', 'on', v != null);
    this.cls('body', 'boss', v != null);
    if (v == null) return;
    this.set('bossN', name);
    const q = Math.round(v * 200) / 200;
    this.sty('bossF', 'transform', `scaleX(${q})`);
  }
  card(b, s, cl = '', t = 0) {
    const c = $('#card');
    clearTimeout(this.ct);
    if (b == null) {
      c.className = 'hide';
      return;
    }
    c.className = cl;
    c.innerHTML = cl === 'fin' ? `<b>${b}</b>` : `<div class="bar"><b>${b}</b>${s ? `<span>${s}</span>` : ''}</div>`;
    if (t)
      this.ct = setTimeout(() => {
        c.className = 'hide';
      }, t * 1000);
  }
}
export function drawLogo(cv) {
  // distressed italic broadcast logo
  const W = (cv.width = 1180),
    H = (cv.height = 640),
    c = cv.getContext('2d');
  const lay = (f) => {
    const l = document.createElement('canvas');
    l.width = W;
    l.height = H;
    const k = l.getContext('2d');
    f(k);
    return l;
  };
  const text = (k, s, x, y, sz, sx = 1) => {
    k.save();
    k.translate(x, y);
    k.transform(sx, -0.045, -0.24, 1, 0, 0);
    k.font = `${sz}px Anton`;
    k.textBaseline = 'alphabetic';
    return k;
  };
  const letters = (k, mode, dx = 0, dy = 0) => {
    for (const [s, x, y, sz] of [
      ['DEAD', 96, 292, 300],
      ['AIR', 330, 556, 300],
    ]) {
      text(k, s, x + dx, y + dy, sz, 1.16);
      if (mode === 'f') k.fillText(s, 0, 0);
      else k.strokeText(s, 0, 0);
      k.restore();
    }
  };
  c.lineJoin = 'round';
  c.fillStyle = CSS.violet;
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(812, 176);
    c.rotate(-0.2);
    c.beginPath();
    c.arc(0, 0, 62 + i * 44, -1, 1);
    c.lineWidth = 20;
    c.strokeStyle = i % 2 ? CSS.teal : CSS.mag;
    c.stroke();
    c.restore();
  }
  c.strokeStyle = CSS.ink;
  c.lineWidth = 58;
  letters(c, 's', 8, 12);
  c.fillStyle = CSS.ink;
  letters(c, 'f', 8, 12);
  c.strokeStyle = CSS.mag;
  c.lineWidth = 34;
  letters(c, 's', 10, 12);
  c.fillStyle = CSS.mag;
  letters(c, 'f', 16, 18);
  c.strokeStyle = CSS.ink;
  c.lineWidth = 20;
  letters(c, 's');
  const face = lay((k) => {
    k.fillStyle = CSS.white;
    letters(k, 'f');
    k.globalCompositeOperation = 'source-atop';
    const g = k.createLinearGradient(0, 40, 0, H);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.42, CSS.white);
    g.addColorStop(0.43, '#CFC1EA');
    g.addColorStop(0.55, CSS.white);
    g.addColorStop(0.82, '#fff');
    g.addColorStop(0.83, '#CFC1EA');
    g.addColorStop(1, '#e8def5');
    k.fillStyle = g;
    k.fillRect(0, 0, W, H);
    k.fillStyle = 'rgba(43,30,79,.8)';
    for (let y = 0; y < H; y += 11)
      for (let x = 0; x < W; x += 11) {
        const r = clamp((Math.sin(y * 0.0236 + 1.4) - 0.35) * 5, 0, 4.2);
        if (r > 0.5) {
          k.beginPath();
          k.arc(x + ((y / 11) % 2) * 5.5, y, r, 0, TAU);
          k.fill();
        }
      }
    const r = new RNG(86);
    k.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 240; i++) {
      const x = r.range(80, 1000),
        y = r.range(30, 570),
        s = r.range(1, 7) * (r.chance(0.08) ? 3 : 1);
      k.beginPath();
      k.ellipse(x, y, s * r.range(0.5, 2.4), s * 0.5, r.range(-0.5, 0.3), 0, TAU);
      k.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = r.range(60, 1000),
        y = r.range(20, 580),
        l = r.range(40, 190);
      k.lineWidth = r.range(1, 5);
      k.beginPath();
      k.moveTo(x, y);
      k.lineTo(x + l, y - l * r.range(0.1, 0.5));
      k.stroke();
    }
  });
  c.drawImage(face, 0, 0); // tape tracking error: shifted slices
  const snap = lay((k) => k.drawImage(cv, 0, 0));
  const r = new RNG(7);
  for (const [y, h, d] of [
    [118, 15, 26],
    [226, 9, -20],
    [386, 20, 34],
    [470, 8, -26],
  ]) {
    c.clearRect(0, y, W, h);
    c.drawImage(snap, 0, y, W, h, d, y, W, h);
  }
  c.save();
  c.translate(600, 606);
  c.transform(1, -0.045, -0.24, 1, 0, 0);
  c.fillStyle = CSS.ink;
  c.fillRect(-352, -44, 860, 66);
  c.fillStyle = CSS.teal;
  c.fillRect(-344, -38, 844, 54);
  c.font = '46px Anton';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = CSS.white;
  c.fillText('T E N   S E C O N D S   L I V E', 78, -9);
  c.restore();
  c.save();
  c.translate(112, 430);
  c.transform(1, -0.045, -0.24, 1, 0, 0);
  c.fillStyle = CSS.ink;
  c.fillRect(-8, -48, 224, 90);
  c.fillStyle = CSS.mag;
  c.fillRect(0, -40, 208, 74);
  c.fillStyle = CSS.white;
  c.beginPath();
  c.arc(36, -3, 15, 0, TAU);
  c.fill();
  c.font = '56px Anton';
  c.textBaseline = 'middle';
  c.fillText('LIVE', 64, 0);
  c.restore();
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export class Screens {
  constructor() {
    this.el = $('#screens');
    this.cur = null;
    this.logo = document.createElement('canvas');
    this.anim = [];
  }
  mount(id, html, cl = '') {
    this.unmount();
    if (id !== 'range') G.hud.card(null);
    const d = document.createElement('div');
    d.className = 'scr ui ' + cl;
    d.id = id;
    d.innerHTML = html;
    this.el.append(d);
    this.cur = d;
    this.anim = [];
    for (const b of d.querySelectorAll('button')) {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        G.audio.unlock();
        G.audio.play('ui');
        e.stopPropagation();
      });
    }
    return d;
  }
  unmount() {
    this.cur?.remove();
    this.cur = null;
    this.anim = [];
  }
  on(sel, f) {
    for (const b of this.cur.querySelectorAll(sel)) b.addEventListener('click', (e) => f(b, e));
  }
  update(dt) {
    this.t = (this.t || 0) + dt;
    if ((this.at = (this.at || 0) - dt) < 0) {
      this.at = 1 / 15;
      for (const a of this.anim) a(this.t);
    }
    if (this.hint) {
      const h = G.green?.hintPos();
      if (h) {
        this.hint.style.left = h.x + 'px';
        this.hint.style.top = h.y + 'px';
      }
    }
  }
  sceneClick(e) {
    G.audio.unlock();
    if (G.state === 'intro') return this.introNext();
    if (this.cur?.id === 'title') G.green.click(e.clientX, e.clientY);
  }
  key(c, e) {
    const s = this.cur?.id;
    if (s === 'up' && /^Digit[1-3]$/.test(c)) {
      this.cur.querySelectorAll('.cd3')[+c[5] - 1]?.click();
      return true;
    }
    if (s === 'intro' && (c === 'Enter' || c === 'Space' || c === 'Escape')) {
      this.introEnd();
      return true;
    }
    if (s === 'title' && c === 'Enter' && !e.target.closest('button')) {
      $('[data-go]', this.cur).click();
      return true;
    }
    if (c === 'Escape' || (c === 'KeyP' && s === 'pause')) {
      if (s === 'pause') {
        this.resumeAsk();
        return true;
      }
      if (s === 'set' || s === 'lic' || s === 'eps') {
        this.back();
        return true;
      }
      if (s === 'range') return false;
    }
    return (
      !!s &&
      s !== 'range' &&
      !['Tab', 'Enter', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F5', 'F11', 'F12'].includes(c) &&
      G.state !== 'play'
    );
  }
  back() {
    if (G.paused) this.pauseScreen();
    else this.title();
  }
  topBar() {
    return `<div class="top"><button class="btn sm" data-t="range"><span>SHOOTING RANGE</span></button><button class="btn sm" data-t="set"><span>SET: ${SET_NAMES[G.opt.set] || 'AUTO'}</span></button><button class="btn sm" data-t="snd"><span>SOUND: ${G.opt.mute ? 'OFF' : 'ON'}</span></button><button class="btn sm" data-t="opt"><span>SETTINGS</span></button><button class="btn sm" data-t="fs"><span>FULLSCREEN</span></button></div>`;
  }
  bindTop() {
    this.on('[data-t]', (b) => {
      const k = b.dataset.t;
      if (k === 'range') G.game.startRange();
      if (k === 'set') {
        const L = ['auto', ...SET_KEYS];
        G.opt.set = L[(L.indexOf(G.opt.set) + 1) % L.length];
        G.saveOpt();
        b.innerHTML = `<span>SET: ${SET_NAMES[G.opt.set]}</span>`;
        G.green?.setMood();
      }
      if (k === 'snd') {
        G.opt.mute = !G.opt.mute;
        G.saveOpt();
        G.audio.setVol();
        b.innerHTML = `<span>SOUND: ${G.opt.mute ? 'OFF' : 'ON'}</span>`;
      }
      if (k === 'opt') this.settings();
      if (k === 'fs') this.fullscreen();
    });
  }
  fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.()?.catch?.(() => {});
    } catch {}
  }
  title() {
    G.state = 'title';
    G.hud.show(false);
    G.game.toTitle();
    const S = G.save;
    const d = this.mount(
      'title',
      `${this.topBar()}<div class="lg" role="img" aria-label="DEAD AIR — Ten Seconds Live"></div><div class="go"><div class="row"><button class="btn big" data-go><span>GO LIVE</span></button><button class="btn" data-eps style="font-size:2.1em"><span>EPISODES</span></button></div><p>Your heart is wired to the clock.<br>Kill to add seconds. Bore them and it stops.</p></div><div class="hint">CLICK THE CUTOUT TO TEST FIRE</div><div class="sel"><div class="who"><b></b><span></span></div><div class="rw r"></div><div class="rw w"></div></div>`,
    );
    $('.lg', d).append(this.logo);
    this.hint = $('.hint', d);
    const R_ = $('.rw.r', d),
      W = $('.rw.w', d);
    R_.innerHTML = RUNNER_KEYS.map(
      (k) =>
        `<button class="rc" data-r="${k}"><canvas width="176" height="160"></canvas><span><b>${RUNNERS[k].name.split(' ')[0]}</b><small>${RUNNERS[k].cap} SEC · ${{ rico: 'REVOLVER', jinx: 'PISTOL', brick: 'SAWN-OFF' }[k]}</small></span></button>`,
    ).join('');
    W.innerHTML = SPECIAL_KEYS.map(
      (k) => `<button class="rc sp2" data-s="${k}">${ICON[k]}<b>${SPECIALS[k].short}</b></button>`,
    ).join('');
    const sync = () => {
      for (const b of R_.children) b.classList.toggle('on', b.dataset.r === S.runner);
      for (const b of W.children) b.classList.toggle('on', b.dataset.s === S.special);
      $('.who b', d).textContent = RUNNERS[S.runner].name;
      $('.who span', d).textContent = RUNNERS[S.runner].tag;
    };
    sync();
    for (const b of [...R_.children, ...W.children]) {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        G.audio.unlock();
        G.audio.play('ui');
        if (b.dataset.r) {
          S.runner = b.dataset.r;
          G.setRunner(S.runner);
          G.green.setRunner(S.runner);
        } else {
          S.special = b.dataset.s;
          G.player.special = S.special;
        }
        G.persist();
        sync();
      });
    }
    const cs = [...R_.querySelectorAll('canvas')].map((c, i) => [c.getContext('2d'), RUNNER_KEYS[i]]);
    this.anim.push((t) => {
      for (const [c, k] of cs) drawPortrait(c, k, k === S.runner ? 'grin' : 'set', t, 0, 0, 0.735);
    });
    this.bindTop();
    this.on('[data-go]', () => {
      G.audio.play('uiGo');
      this.goLive();
    });
    this.on('[data-eps]', () => this.episodes());
  }
  goLive() {
    const S = G.save;
    if (!S.seen) {
      S.seen = 1;
      G.persist();
      if (!G.input.touch) G.input.lock();
      /* the click is the only gesture before the clock starts */ return this.intro(() =>
        G.game.start(S.ep || 'pilot'),
      );
    }
    G.game.start(S.ep || 'pilot');
  }
  intro(cb) {
    G.state = 'intro';
    this.icb = cb;
    this.ii = 0;
    const caps = [
      `${G.run.name}. OFF THE CIRCUIT SINCE '88.`,
      `ONE PHONE. ${G.cap().toFixed(1)} SEC. WIRED TO THE HEART.`,
      'IF THE LIVE AUDIENCE GETS BORED, IT STOPS.',
      "SO DON'T BE BORING.",
    ];
    this.caps = caps;
    this.mount(
      'intro',
      '<div class="lb" style="top:0"></div><div class="lb" style="bottom:0"></div><div class="cap"><b></b></div><button class="skip btn sm"><span>SKIP · SPACE</span></button>',
    );
    this.on('.skip', () => this.introEnd());
    this.introShow();
  }
  introShow() {
    $('.cap b', this.cur).textContent = this.caps[this.ii];
    G.green.shot(this.ii);
    G.audio.play(this.ii ? 'ui' : 'uiGo');
    clearTimeout(this.it);
    this.it = setTimeout(() => this.introNext(), 1900);
  }
  introNext() {
    if (++this.ii >= this.caps.length) return this.introEnd();
    this.introShow();
  }
  introEnd() {
    clearTimeout(this.it);
    if (G.state !== 'intro') return;
    const f = this.icb;
    this.unmount();
    f();
  }
  episodes() {
    const S = G.save;
    G.state = G.state === 'play' ? 'play' : 'title';
    this.hint = null;
    const total = G.stars();
    const d = this.mount(
      'eps',
      `<div class="stage"><h2>EPISODES</h2><div class="sub">${total} / 36 STARS${PERKS.map((p) => ` · ${p.name} ${total >= p.stars ? 'UNLOCKED' : 'AT ' + p.stars}`).join('')}</div><div class="eps">${EPISODE_KEYS.map(
        (k) => {
          const E = EPISODES[k];
          return `<button class="ep" data-e="${k}"><canvas width="420" height="190"></canvas><h3>${E.no}. ${E.name}</h3><p>${E.blurb}</p><div class="md">${DIFF_KEYS.map(
            (q) => {
              const r = S.rec[k + '.' + q] || {};
              const m = r.m || 0;
              return `<span><i style="font-style:normal">${DIFF[q].name}</i><i class="st" style="font-style:normal"><i>${'★'.repeat(bits(m))}</i>${'★'.repeat(3 - bits(m))}${r.t ? ' ' + r.t.toFixed(1) + 's' : ''}</i></span>`;
            },
          ).join(
            '',
          )}<span><i style="font-style:normal">BEST SCORE</i><i style="font-style:normal">${Math.max(0, ...DIFF_KEYS.map((q) => (S.rec[k + '.' + q] || {}).s || 0)).toLocaleString('en-US')}</i></span></div></button>`;
        },
      ).join(
        '',
      )}</div><div class="dif">${DIFF_KEYS.map((k) => `<button class="btn" data-d="${k}"><span>${DIFF[k].name}<br><small>${DIFF[k].blurb}</small></span></button>`).join('')}</div><div class="row"><button class="btn sm" data-b><span>GREEN ROOM</span></button><button class="btn big" style="font-size:2.4em" data-go><span>GO LIVE</span></button></div></div>`,
      'dim',
    );
    EPISODE_KEYS.forEach((k, i) => epArt(d.querySelectorAll('.ep canvas')[i], i));
    const sync = () => {
      for (const b of d.querySelectorAll('.ep')) b.classList.toggle('on', b.dataset.e === (S.ep || 'pilot'));
      for (const b of d.querySelectorAll('[data-d]')) b.classList.toggle('on', b.dataset.d === S.diff);
    };
    sync();
    this.on('.ep', (b) => {
      S.ep = b.dataset.e;
      G.persist();
      sync();
    });
    this.on('[data-d]', (b) => {
      S.diff = b.dataset.d;
      G.setDiff(S.diff);
      G.persist();
      sync();
    });
    this.on('[data-b]', () => this.title());
    this.on('[data-go]', () => {
      G.audio.play('uiGo');
      this.goLive();
    });
  }
  upgrade(tier, cb) {
    G.state = 'upgrade';
    G.input.unlock();
    const U = tier === 'a' ? UPG_A : UPG_B;
    const d = this.mount(
      'up',
      `<div class="stage"><h2>${tier === 'a' ? 'RE-ARM' : 'RE-WIRE'}</h2><div class="sub">The clock is frozen. Pick one.</div><div class="cards">${Object.values(
        U,
      )
        .map(
          (u, i) =>
            `<div><button class="cd3" data-u="${u.key}"><kbd>${i + 1}</kbd>${UI[u.key]}<b>${u.name}</b><p>${u.desc}</p><small>${u.stat}</small></button><div class="row" style="margin-top:1.3em"><button class="btn sm" data-f="${u.key}"><span>TEST FIRE</span></button></div></div>`,
        )
        .join('')}</div></div>`,
      'dim',
    );
    let done = false;
    this.on('.cd3', (b) => {
      if (done) return;
      done = true;
      G.audio.play('uiGo');
      this.unmount();
      cb(b.dataset.u);
    });
    this.on('[data-f]', (b) => {
      const k = b.dataset.f;
      const g = G.run.gun;
      const n = k === 'hair' ? 5 : 2;
      if (tier === 'b') {
        G.audio.chime(1, 2);
        return;
      }
      for (let i = 0; i < n; i++)
        setTimeout(
          () => {
            if (this.cur === d) {
              G.audio.gun(g.key, k);
              b.previousTest = 1;
              const s = $(`[data-u="${k}"] svg`, d);
              s.style.transform = 'skewX(4deg) translateX(-10px)';
              setTimeout(() => (s.style.transform = ''), 50);
            }
          },
          i * g.rate * 1000 * (k === 'hair' ? 0.55 : 1),
        );
    });
  }
  pause(auto) {
    if (G.state !== 'play' || G.paused) return;
    if (G.ep?.key === 'range' && this.cur?.id !== 'range') {
      G.input.unlock();
      G.input.clear();
      return this.rangePanel();
    }
    G.paused = true;
    G.audio.stopWhines();
    G.input.unlock();
    G.input.clear();
    this.keep = this.cur;
    this.pauseScreen(auto);
  }
  pauseScreen() {
    const rng = G.ep?.key === 'range';
    this.mount(
      'pause',
      `<div class="stage"><h2>OFF AIR</h2><div class="sub">Clock held at ${rng ? '∞' : G.clock.toFixed(1)}. Your heart can wait.</div><div class="row"><button class="btn big" data-p="res"><span>RESUME</span></button></div><div class="row">${rng ? '' : '<button class="btn" data-p="retry"><span>RESTART EPISODE</span></button>'}<button class="btn" data-p="set"><span>SETTINGS</span></button><button class="btn" data-p="eps"><span>EPISODES</span></button><button class="btn" data-p="home"><span>GREEN ROOM</span></button></div><div class="keys"><b>WASD / ARROWS</b><i>MOVE</i><b>MOUSE</b><i>LOOK</i><b>LEFT CLICK</b><i>FIRE</i><b>RIGHT CLICK</b><i>SPECIAL</i><b>1–4 / SCROLL</b><i>CHANGE SPECIAL</i><b>F / MIDDLE</b><i>KICK</i><b>SPACE</b><i>JUMP</i><b>SHIFT</b><i>DASH</i><b>C</b><i>SLIDE</i><b>R</b><i>RELOAD</i><b>Q</b><i>FOCUS</i><b>ESC</b><i>PAUSE</i></div></div>`,
      'dim',
    );
    this.on('[data-p]', (b) => {
      const k = b.dataset.p;
      if (k === 'res') this.resumeAsk();
      if (k === 'retry') {
        this.unmount();
        G.paused = false;
        G.game.start(G.ep.key);
      }
      if (k === 'set') this.settings();
      if (k === 'eps') {
        G.paused = false;
        G.game.quit();
        this.episodes();
      }
      if (k === 'home') {
        G.paused = false;
        G.game.quit();
        this.title();
      }
    });
  }
  resumeAsk() {
    G.input.clear();
    if (G.input.touch || G.input.free || G.input.locked) return this.resume();
    this.mount('resume', '<b>CLICK TO RESUME</b><span>Clock frozen</span>', 'dim');
    this.cur.addEventListener('click', () => G.input.lock());
    G.input.lock();
  }
  needClick() {
    if (G.state !== 'play') return;
    if (!G.paused) {
      G.paused = true;
    }
    if (this.cur?.id !== 'resume') {
      this.mount('resume', '<b>CLICK TO RESUME</b><span>Clock frozen</span>', 'dim');
      this.cur.addEventListener('click', () => G.input.lock());
    }
  }
  locked() {
    if (G.state === 'play' && G.paused && (this.cur?.id === 'resume' || this.cur?.id === 'pause')) this.resume();
  }
  resume() {
    if (document.hidden) return;
    this.unmount();
    G.input.clear();
    G.paused = false;
    if (G.ep?.key === 'range' && !G.input.locked) this.rangePanel();
  }
  takeAim() {
    this.unmount();
    G.input.clear();
    if (!G.input.touch) G.input.lock();
    G.hud.toast(G.input.touch ? 'PAUSE FOR THE PANEL' : 'ESC FOR THE PANEL', 'teal');
  }
  settings() {
    const o = G.opt;
    const sl = (k, n, a, b, s, f) =>
      `<label>${n}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${o[k]}"><output>${f(o[k])}</output></label>`;
    const F = {
      sens: (v) => (+v).toFixed(2),
      fov: (v) => v + '°',
      music: (v) => Math.round(v * 100),
      sfx: (v) => Math.round(v * 100),
    };
    const ck = (k, n) => `<label class="ck">${n}<input type="checkbox" data-k="${k}" ${o[k] ? 'checked' : ''}></label>`;
    this.hint = null;
    const d = this.mount(
      'set',
      `<div class="stage"><h2>SETTINGS</h2><div class="box">${sl('sens', 'MOUSE SENSITIVITY', 0.2, 3, 0.05, F.sens)}${sl('fov', 'FIELD OF VIEW', 60, 92, 1, F.fov)}${sl('music', 'MUSIC', 0, 1, 0.05, F.music)}${sl('sfx', 'EFFECTS', 0, 1, 0.05, F.sfx)}${ck('mute', 'MUTE ALL')}${ck('auto', 'AUTO-RUN (MOUSE ONLY)')}${ck('invert', 'INVERT LOOK')}${ck('reduced', 'REDUCED MOTION')}</div><div class="row"><button class="btn sm" data-l><span>LICENSES</span></button><button class="btn sm" data-q><span>QUALITY: ${['LOW', 'MEDIUM', 'HIGH'][o.q]}</span></button><button class="btn" data-b><span>BACK</span></button></div></div>`,
      'dim',
    );
    for (const i of d.querySelectorAll('input'))
      i.addEventListener('input', () => {
        const k = i.dataset.k;
        o[k] = i.type === 'checkbox' ? i.checked : +i.value;
        if (i.nextElementSibling) i.nextElementSibling.textContent = F[k](o[k]);
        G.saveOpt();
        G.audio.setVol();
        document.body.classList.toggle('rm', !!o.reduced);
      });
    this.on('[data-b]', () => this.back());
    this.on('[data-q]', (b) => {
      o.q = (o.q + 1) % 3;
      G.saveOpt();
      G.gfx.setQuality(o.q);
      b.innerHTML = `<span>QUALITY: ${['LOW', 'MEDIUM', 'HIGH'][o.q]}</span>`;
    });
    this.on('[data-l]', () => {
      this.mount(
        'lic',
        `<div class="stage"><h2>LICENSES</h2><div class="lic">${esc(G.licenses)}</div><button class="btn" data-b><span>BACK</span></button></div>`,
        'dim',
      );
      this.on('[data-b]', () => this.settings());
    });
  }
  results(r) {
    G.state = 'results';
    G.input.unlock();
    G.hud.show(false);
    const E = EPISODES[r.key];
    const star =
      '<svg viewBox="0 0 40 40"><path d="m20 2 5.3 12.3L38.6 15.600l-10 8.800 3 13.100L20 30.600 8.400 37.500l3-13.100-10-8.800 13.300-1.300z"/></svg>';
    this.mount(
      'res',
      `<div class="stage"><h2>${r.win ? "THAT'S A WRAP" : 'CANCELLED'}</h2><div class="sub">${E.name} · ${DIFF[r.diff].name} · ${RUNNERS[r.runner].name}${r.win ? '' : ' · ' + r.where}</div>${
        r.win
          ? `<div class="stars">${[
              ['VICTORY', r.m & 1],
              ['NO TAKES LOST', r.m & 2],
              [E.chal.toUpperCase(), r.m & 4],
            ]
              .map(([n, g]) => `<div class="star ${g ? 'got' : ''}">${star}${n}</div>`)
              .join('')}</div>`
          : ''
      }<div class="res"><span>SCORE</span><b>${r.score.toLocaleString('en-US')}${r.bestS ? ' ★' : ''}</b><span>TIME</span><b>${r.time.toFixed(1)}s${r.bestT ? ' ★' : ''}</b><span>KILLS</span><b>${r.kills}</b><span>BEST COMBO</span><b>×${r.combo}</b><span>HEADSHOTS</span><b>${r.heads}</b><span>KICK + HAZARD</span><b>${r.kicks}</b></div>${r.unlock ? `<div class="sub" style="color:var(--tealL)">UNLOCKED: ${r.unlock}</div>` : ''}<div class="row"><button class="btn big" data-x="retry"><span>${r.win ? 'RUN IT AGAIN' : 'RETRY'}</span></button><button class="btn" data-x="eps"><span>EPISODES</span></button><button class="btn" data-x="home"><span>GREEN ROOM</span></button></div></div>`,
      'dim',
    );
    this.on('[data-x]', (b) => {
      const k = b.dataset.x;
      if (k === 'retry') {
        this.unmount();
        G.game.start(r.key);
      }
      if (k === 'eps') {
        G.game.quit();
        this.episodes();
      }
      if (k === 'home') this.title();
    });
  }
  rangePanel() {
    const U = G.upg;
    const d = this.mount(
      'range',
      `<div class="side ui"><h4>PRIMARY</h4><div class="g">${Object.values(UPG_A)
        .map((u) => `<button class="btn" data-a="${u.key}"><span>${u.name}</span></button>`)
        .join('')}</div><h4>WIRING</h4><div class="g">${Object.values(UPG_B)
        .map((u) => `<button class="btn" data-b="${u.key}"><span>${u.name}</span></button>`)
        .join(
          '',
        )}</div><h4>RUNNER</h4><div class="g">${RUNNER_KEYS.map((k) => `<button class="btn" data-r="${k}"><span>${RUNNERS[k].name.split(' ')[0]}</span></button>`).join('')}</div><h4>SET</h4><div class="g">${SET_KEYS.map((k) => `<button class="btn" data-s="${k}"><span>${{ lobby: 'LOBBY', arcade: 'ARCADE', servers: 'SERVERS', roof: 'ROOF' }[k]}</span></button>`).join('')}</div><div class="g"><button class="btn" data-x="fire" style="background:var(--mag);font-size:1.5em"><span>TEST FIRE</span></button><button class="btn" data-x="aim"><span>TAKE AIM</span></button><button class="btn" data-x="home"><span>EXIT</span></button></div></div><div class="mini hide">ESC FOR THE PANEL · CLOCK HELD</div>`,
    );
    const sync = () => {
      for (const b of d.querySelectorAll('[data-a]')) b.classList.toggle('on', G.upg.a === b.dataset.a);
      for (const b of d.querySelectorAll('[data-b]')) b.classList.toggle('on', G.upg.b === b.dataset.b);
      for (const b of d.querySelectorAll('[data-r]')) b.classList.toggle('on', G.run.key === b.dataset.r);
      for (const b of d.querySelectorAll('[data-s]')) b.classList.toggle('on', G.setKey === b.dataset.s);
    };
    sync();
    this.on('[data-a]', (b) => {
      G.upg.a = G.upg.a === b.dataset.a ? null : b.dataset.a;
      G.calcGun();
      sync();
      G.ep.testFire();
    });
    this.on('[data-b]', (b) => {
      G.upg.b = G.upg.b === b.dataset.b ? null : b.dataset.b;
      G.calcGun();
      sync();
    });
    this.on('[data-r]', (b) => {
      G.save.runner = b.dataset.r;
      G.persist();
      G.setRunner(b.dataset.r);
      G.player.ammo = G.gunStats.mag;
      sync();
    });
    this.on('[data-s]', (b) => {
      G.opt.set = b.dataset.s;
      G.saveOpt();
      G.ep.build();
      sync();
    });
    this.on('[data-x]', (b) => {
      const k = b.dataset.x;
      if (k === 'fire') G.ep.testFire();
      if (k === 'home') {
        G.game.quit();
        this.title();
      }
      if (k === 'aim') this.takeAim();
    });
  }
}
const bits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
function epArt(cv, i) {
  const c = cv.getContext('2d'),
    W = 420,
    H = 190;
  const g = c.createLinearGradient(0, 0, W, H);
  const P = [
    [CSS.mag, CSS.violet],
    [CSS.teal, CSS.violet],
    ['#E9833A', CSS.violet],
    ['#7E3FA6', CSS.ink],
  ][i];
  g.addColorStop(0, P[0]);
  g.addColorStop(1, P[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(20,16,31,.35)';
  for (let y = 0; y < H; y += 9)
    for (let x = 0; x < W; x += 9) {
      const r = clamp((y / H) * 4.4, 0, 4);
      c.beginPath();
      c.arc(x + ((y / 9) % 2) * 4.5, y, r, 0, TAU);
      c.fill();
    }
  c.lineWidth = 7;
  c.strokeStyle = CSS.ink;
  c.lineJoin = 'round';
  const poly = (p, f) => {
    c.beginPath();
    p.forEach((q, j) => (j ? c.lineTo(...q) : c.moveTo(...q)));
    c.closePath();
    c.fillStyle = f;
    c.fill();
    c.stroke();
  };
  if (i === 0) {
    poly(
      [
        [150, 190],
        [166, 34],
        [254, 34],
        [270, 190],
      ],
      CSS.violet,
    );
    for (let k = 0; k < 6; k++) {
      c.fillStyle = k % 2 ? CSS.teal : CSS.white;
      c.fillRect(178 - k * 2, 48 + k * 23, 64 + k * 4, 11);
    }
    poly(
      [
        [204, 34],
        [210, 2],
        [216, 34],
      ],
      CSS.white,
    );
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.arc(210, 12, 24 + k * 22, -2.5, -0.6);
      c.strokeStyle = CSS.white;
      c.lineWidth = 6;
      c.stroke();
    }
  }
  if (i === 1) {
    for (let k = 0; k < 4; k++) {
      const s = 1 - k * 0.22;
      c.strokeStyle = CSS.ink;
      c.lineWidth = 20 * s;
      c.beginPath();
      c.arc(250 + k * 18, 100 - k * 5, 82 * s, 0, TAU);
      c.stroke();
      c.strokeStyle = k ? CSS.mag : CSS.white;
      c.lineWidth = 10 * s;
      c.stroke();
    }
    for (let k = 0; k < 7; k++)
      poly(
        [
          [0, k * 30 - 8],
          [70, k * 30 + 7],
          [0, k * 30 + 22],
        ],
        '#CFC7E6',
      );
  }
  if (i === 2) {
    poly(
      [
        [70, 140],
        [350, 140],
        [390, 178],
        [30, 178],
      ],
      '#4B4670',
    );
    poly(
      [
        [190, 60],
        [230, 60],
        [238, 140],
        [182, 140],
      ],
      CSS.teal,
    );
    c.fillStyle = CSS.white;
    c.beginPath();
    c.arc(210, 48, 20, 0, TAU);
    c.fill();
    c.stroke();
    for (const x of [84, 332]) {
      c.fillStyle = CSS.ink;
      c.fillRect(x, 0, 8, 140);
    }
    for (const [x, y] of [
      [120, 70],
      [300, 62],
      [330, 110],
    ])
      poly(
        [
          [x, y - 20],
          [x + 15, y],
          [x, y + 20],
          [x - 15, y],
        ],
        CSS.red,
      );
  }
  if (i === 3) {
    [
      [90, CSS.mag],
      [210, CSS.teal],
      [330, '#E9833A'],
    ].forEach(([x, f], k) => {
      poly(
        [
          [x - 52, 190],
          [x - 40, 126],
          [x + 40, 126],
          [x + 52, 190],
        ],
        f,
      );
      poly(
        [
          [x - 30, 46],
          [x + 30, 46],
          [x + 26, 104],
          [x, 122],
          [x - 26, 104],
        ],
        '#CFC7E6',
      );
      c.fillStyle = CSS.ink;
      c.fillRect(x - 22, 68, 16, 8);
      c.fillRect(x + 6, 68, 16, 8);
      c.fillStyle = CSS.white;
      c.fillRect(x - 16, 96, 32, 9);
      if (k === 0)
        poly(
          [
            [x - 36, 50],
            [x - 20, 14],
            [x + 4, 30],
            [x + 26, 10],
            [x + 36, 50],
          ],
          '#FF9CC4',
        );
      if (k === 1)
        poly(
          [
            [x - 32, 46],
            [x - 20, 26],
            [x + 20, 26],
            [x + 32, 46],
          ],
          '#6B3B22',
        );
      if (k === 2)
        poly(
          [
            [x - 34, 48],
            [x - 30, 22],
            [x + 34, 18],
            [x + 32, 48],
          ],
          CSS.white,
        );
    });
  }
}
