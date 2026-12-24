// Keyboard, mouse, touch and pointer-lock handling. Edge events are queued and consumed by one simulation step.
import { G, clamp } from './core.js';
const MAP = {
  KeyW: 'f',
  ArrowUp: 'f',
  KeyS: 'b',
  ArrowDown: 'b',
  KeyA: 'l',
  ArrowLeft: 'l',
  KeyD: 'r',
  ArrowRight: 'r',
};
export class Input {
  constructor(cv) {
    this.cv = cv;
    this.keys = {};
    this.edge = {};
    this.touch = false;
    this.locked = false;
    this.lookX = this.lookY = 0;
    this.fireHeld = false;
    this.arm = false;
    this.stick = { x: 0, y: 0, id: null };
    this.look = {};
    this.free = false;
    this.lockFails = 0;
    this.device = 'kbm';
    this.cursor = { x: innerWidth / 2, y: innerHeight / 2 };
    addEventListener('keydown', (e) => {
      if (e.repeat) {
        if (MAP[e.code] && G.state === 'play' && !G.paused && !G.ui.cur && !e.ctrlKey && !e.metaKey && !e.altKey)
          this.keys[MAP[e.code]] = true;
        /* still held after a menu cleared it */ if (G.state === 'play' && e.code !== 'F5' && e.code !== 'F12')
          e.preventDefault();
        return;
      }
      this.setDevice('kbm');
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const c = e.code;
      if (G.ui?.key(c, e)) {
        e.preventDefault();
        return;
      }
      if (G.state !== 'play' || G.paused) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'KeyF', 'Slash', 'Quote'].includes(c))
        e.preventDefault();
      if (MAP[c]) this.keys[MAP[c]] = true;
      else if (c === 'Space') {
        this.edge.jump = true;
        this.keys.jump = true;
      } else if (c === 'ShiftLeft' || c === 'ShiftRight') this.edge.dash = true;
      else if (c === 'KeyC') {
        this.edge.slide = true;
        this.keys.slide = true;
      } else if (c === 'KeyF') this.edge.kick = true;
      else if (c === 'KeyR') this.edge.reload = true;
      else if (c === 'KeyQ') this.edge.focus = true;
      else if (/^Digit[1-4]$/.test(c)) this.edge.sel = +c[5] - 1;
      else if (c === 'Escape' || c === 'KeyP') G.ui.pause();
    });
    addEventListener('keyup', (e) => {
      const c = e.code;
      if (MAP[c]) this.keys[MAP[c]] = false;
      if (c === 'Space') this.keys.jump = false;
      if (c === 'KeyC') this.keys.slide = false;
    });
    addEventListener('mousemove', (e) => {
      if (this.fake(e)) return;
      this.cursor.x = e.clientX;
      this.cursor.y = e.clientY;
      if (G.state !== 'play' || G.paused || this.touch || G.ui.cur) return;
      if (!this.locked && !this.free) return;
      this.turn(e.movementX, e.movementY, 0.0022);
    });
    addEventListener('mousedown', (e) => {
      if (e.target.closest?.('button,.ui')) return;
      const fake = this.fake(e);
      if (!fake) this.setDevice('kbm');
      if (G.state === 'title' || G.state === 'intro') {
        if (e.button === 0) G.ui.sceneClick(e);
        return;
      }
      if (G.state !== 'play' || G.paused) return;
      if (e.button === 1) e.preventDefault();
      if (G.ui.cur) {
        if (G.ui.cur.id === 'range') G.ui.takeAim();
        return;
      }
      if (fake || !this.arm) return;
      if (e.button === 0) {
        this.edge.fire = true;
        this.fireHeld = true;
      } else if (e.button === 2) this.edge.special = true;
      else if (e.button === 1) this.edge.kick = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.fireHeld = false;
      }
      if (!e.buttons && !this.arm) this.armAt = performance.now() + 90;
    });
    addEventListener(
      'wheel',
      (e) => {
        if (G.state === 'play' && !G.paused) {
          e.preventDefault();
          const t = performance.now();
          if (t - (this.wheelT || 0) > 90) {
            this.wheelT = t;
            this.edge.cycle = e.deltaY > 0 ? 1 : -1;
          }
        }
      },
      { passive: false },
    );
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('auxclick', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === cv;
      if (this.locked) {
        this.lockFails = 0;
        this.free = false;
        G.ui.locked();
      } else if (was && !this.releasing && G.state === 'play' && !G.paused) G.ui.pause();
      this.releasing = false;
    });
    document.addEventListener('pointerlockerror', () => this.lockErr());
    addEventListener('blur', () => {
      if (G.state === 'play' && !G.paused) G.ui.pause(true);
      this.clear();
    });
    document.addEventListener('visibilitychange', () => {
      G.audio.hide(document.hidden);
      if (document.hidden) {
        this.clear();
        if (G.state === 'play' && !G.paused) G.ui.pause(true);
      }
    });
    this.bindTouch();
  }
  // browsers replay every tap as a mouse click; those must not switch the game back to mouse mode
  fake(e) {
    return !!e.sourceCapabilities?.firesTouchEvents || performance.now() - (this.touchT || -1e4) < 900;
  }
  turn(dx, dy, k) {
    const p = G.player;
    if (!p.alive || G.cine) return;
    const s = k * G.opt.sens;
    p.yaw -= dx * s;
    p.pitch = clamp(p.pitch - dy * s * (G.opt.invert ? -1 : 1), -1.5, 1.5);
    this.lookX += dx * s;
    this.lookY += dy * s;
  }
  setDevice(d) {
    if (this.device === d) return;
    this.device = d;
    this.touch = d === 'touch';
    document.body.classList.toggle('touch', this.touch);
    if (this.touch && this.locked) {
      this.releasing = true;
      document.exitPointerLock?.();
    }
  }
  clear() {
    this.keys = {};
    this.edge = {};
    this.fireHeld = false;
    this.stick.x = this.stick.y = 0;
    this.stick.id = null;
    this.look = {};
    this.lookX = this.lookY = 0;
    this.arm = false;
    this.armAt = performance.now() + 140;
    this.drawStick?.();
  }
  lock() {
    // resolves by pointerlockchange; a refusal keeps the clock frozen
    if (this.touch || this.locked) return G.ui.locked();
    if (!this.cv.requestPointerLock) {
      this.free = true;
      return G.ui.locked();
    }
    let p;
    try {
      p = this.cv.requestPointerLock({ unadjustedMovement: !!G.opt.raw });
    } catch {
      return this.lockErr();
    }
    p?.catch?.((err) => {
      if (err?.name === 'NotSupportedError' && G.opt.raw) {
        G.opt.raw = false;
        try {
          this.cv.requestPointerLock()?.catch?.(() => this.lockErr());
        } catch {
          this.lockErr();
        }
      } else this.lockErr();
    });
  }
  lockErr() {
    if (this.locked) return;
    const t = performance.now();
    if (t - (this.lastErr || 0) < 60) return;
    this.lastErr = t;
    this.lockFails++;
    if (this.lockFails >= 3) {
      this.free = true;
      G.ui.locked();
      return;
    }
    G.ui.needClick();
  }
  unlock() {
    this.clear();
    if (this.locked) {
      this.releasing = true;
      document.exitPointerLock();
    }
  }
  poll() {
    if (!this.arm && performance.now() > (this.armAt || 0)) this.arm = true;
    const k = this.keys,
      e = this.edge,
      o = this.out || (this.out = {});
    o.mx = (k.r ? 1 : 0) - (k.l ? 1 : 0) + this.stick.x;
    o.mz = (k.f ? 1 : 0) - (k.b ? 1 : 0) + this.stick.y;
    o.world = null;
    for (const n of ['jump', 'dash', 'slide', 'fire', 'kick', 'reload', 'focus', 'special']) o[n] = !!e[n];
    o.sel = e.sel ?? null;
    o.cycle = e.cycle || 0;
    o.jumpHold = !!k.jump || this.touch;
    o.slideHold = !!k.slide;
    o.fireHeld = this.fireHeld && this.arm;
    this.edge = {};
    return o;
  }
  consumeLook() {
    const o = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return o;
  }
  bindTouch() {
    // floating stick on the left half, drag-to-look anywhere else, large buttons
    const pad = document.getElementById('touchpad'),
      knob = document.getElementById('knob'),
      base = document.getElementById('stick');
    this.drawStick = () => {
      base.style.opacity = this.stick.id === null ? 0.35 : 0.9;
      knob.style.transform = `translate(${this.stick.x * 42}px,${-this.stick.y * 42}px)`;
    };
    const start = (e) => {
      this.setDevice('touch');
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && this.stick.id === null) {
          this.stick.id = t.identifier;
          this.stick.ox = t.clientX;
          this.stick.oy = t.clientY;
          base.style.left = t.clientX + 'px';
          base.style.top = t.clientY + 'px';
          this.drawStick();
        } else this.look[t.identifier] = { x: t.clientX, y: t.clientY };
      }
    };
    const move = (e) => {
      e.preventDefault();
      if (G.state !== 'play' || G.paused) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          let x = (t.clientX - this.stick.ox) / 46,
            y = -(t.clientY - this.stick.oy) / 46;
          const l = Math.hypot(x, y);
          if (l > 1) {
            x /= l;
            y /= l;
          }
          if (l < 0.14) x = y = 0;
          this.stick.x = x;
          this.stick.y = y;
          this.drawStick();
        } else {
          const q = this.look[t.identifier];
          if (q) {
            this.turn(t.clientX - q.x, t.clientY - q.y, 0.0052);
            q.x = t.clientX;
            q.y = t.clientY;
          }
        }
      }
    };
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          this.stick.id = null;
          this.stick.x = this.stick.y = 0;
          base.style.left = base.style.top = '';
          this.drawStick();
        }
        delete this.look[t.identifier];
      }
    };
    pad.addEventListener('touchstart', start, { passive: false });
    pad.addEventListener('touchmove', move, { passive: false });
    pad.addEventListener('touchend', end);
    pad.addEventListener('touchcancel', end);
    const seen = () => {
      this.touchT = performance.now();
      this.setDevice('touch');
    };
    addEventListener('touchstart', seen, { passive: true, capture: true });
    addEventListener('touchend', seen, { passive: true, capture: true });
    for (const b of document.querySelectorAll('#tbtns [data-a]')) {
      const a = b.dataset.a;
      const ids = {};
      const on = (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.classList.add('on');
        if (a === 'pause') return G.ui.pause();
        if (G.state !== 'play' || G.paused) return;
        for (const t of e.changedTouches) {
          ids[t.identifier] = 1;
          if (a === 'fire') this.look[t.identifier] = { x: t.clientX, y: t.clientY };
        }
        if (a === 'fire') {
          this.edge.fire = true;
          this.fireHeld = true;
        } else if (a === 'swap') this.edge.cycle = 1;
        else {
          this.edge[a] = true;
          if (a === 'slide') this.keys.slide = true;
        }
      };
      const off = (e) => {
        e.preventDefault();
        b.classList.remove('on');
        for (const t of e.changedTouches) delete this.look[t.identifier];
        if (a === 'fire') this.fireHeld = false;
        if (a === 'slide') this.keys.slide = false;
      };
      b.addEventListener('touchstart', on, { passive: false });
      b.addEventListener(
        'touchmove',
        (e) => {
          move(e);
        },
        { passive: false },
      );
      b.addEventListener('touchend', off);
      b.addEventListener('touchcancel', off);
    }
  }
}
