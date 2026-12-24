// Collision, navigation, props, hazards and room visibility.
import * as THREE from 'three';
import { G, PAL, clamp, rr, V3, TAU, RNG } from './core.js';
import { toonMat, fxMat, shared, mkLight, setLights } from './gfx.js';
import { GB, M, P, instanced } from './geom.js';
import { A } from './atlas.js';
const CELL = 4,
  key = (x, z) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
export class World {
  constructor() {
    this.root = new THREE.Group();
    G.gfx.scene.add(this.root);
    this.mSolid = toonMat({ id: 1, rim: 0.22 });
    this.mSign = toonMat({ id: 2, atlas: true, rim: 0, offset: true, side: THREE.DoubleSide });
    this.mGlass = fxMat({ glass: true, alpha: 0.22 });
    this.mRain = fxMat({ glass: true, rain: true, alpha: 0.2 });
    this.mShaft = fxMat({ shaft: true, add: true, alpha: 0.11, glow: 0 });
    this.mProp = toonMat({ id: 3, rim: 0.5 });
    this.mPropS = toonMat({ id: 3, atlas: true, rim: 0, offset: true });
    this.props = {};
    this.stamp = 0;
    this.clear();
  }
  clear() {
    this.cols = [];
    this.hash = new Map();
    this.mods = [];
    this.lights = [];
    this.hazards = [];
    this.dyn = [];
    this.items = [];
    this.lasers = [];
    this.sodas = [];
    this.doors = [];
    this.nav = null;
    this.killY = -4;
    this.viewDist = 46;
    this.scroll = 0;
    this.gates = [];
    for (const c of [...this.root.children]) {
      this.root.remove(c);
      c.traverse?.((o) => {
        if (o.geometry && !o.geometry._keep) o.geometry.dispose();
      });
    }
    for (const k in this.props) {
      const p = this.props[k];
      p.n = 0;
      p.mesh.count = 0;
      if (p.sign) p.sign.count = 0;
      this.root.add(p.mesh);
      if (p.sign) this.root.add(p.sign);
    }
  }
  // ---- colliders ----
  addBox(x0, y0, z0, x1, y1, z1, o = {}) {
    const c = {
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      y0,
      y1,
      z0: Math.min(z0, z1),
      z1: Math.max(z0, z1),
      on: true,
      solid: o.solid !== false,
      shot: o.shot !== false,
      see: o.see !== false,
      kind: o.kind || 'wall',
      ref: o.ref || null,
      player: !!o.player,
      mark: 0,
      surf: o.surf || 'wall',
    };
    this.cols.push(c);
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++)
      for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
        const k = (i + 512) * 1024 + j + 512;
        let a = this.hash.get(k);
        if (!a) this.hash.set(k, (a = []));
        a.push(c);
      }
    return c;
  }
  query(x0, z0, x1, z1) {
    const out = this._q || (this._q = []);
    out.length = 0;
    const s = ++this.stamp;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const a = this.hash.get((i + 512) * 1024 + j + 512);
        if (a)
          for (let n = 0; n < a.length; n++) {
            const c = a[n];
            if (c.mark !== s) {
              c.mark = s;
              if (c.on && c.solid && c.x1 >= x0 && c.x0 <= x1 && c.z1 >= z0 && c.z0 <= z1) out.push(c);
            }
          }
      }
    return out;
  }
  // Swept, axis-separated AABB motion. b: {x,y,z (feet), r, h}. Exact clipping, so nothing tunnels at any speed.
  move(b, dx, dy, dz, o) {
    const res = this._r || (this._r = {});
    res.hx = res.hz = res.ground = res.ceil = false;
    res.cx = res.cz = res.cy = null;
    const r = b.r,
      h = b.h,
      E = 1e-4;
    const pl = !!(o && o.player);
    const q = this.query(
      Math.min(b.x, b.x + dx) - r - 0.1,
      Math.min(b.z, b.z + dz) - r - 0.1,
      Math.max(b.x, b.x + dx) + r + 0.1,
      Math.max(b.z, b.z + dz) + r + 0.1,
    );
    let n = 0;
    for (let i = 0; i < q.length; i++) {
      const c = q[i];
      if (c.player && !pl) continue;
      if (o && o.skip === c) continue;
      q[n++] = c;
    }
    q.length = n;
    if (dy !== 0) {
      let d = dy;
      for (const c of q)
        if (b.x + r > c.x0 + E && b.x - r < c.x1 - E && b.z + r > c.z0 + E && b.z - r < c.z1 - E) {
          if (dy < 0) {
            if (b.y >= c.y1 - E) {
              const k = c.y1 - b.y;
              if (k > d) {
                d = k;
                res.ground = true;
                res.cy = c;
              }
            }
          } else if (b.y + h <= c.y0 + E) {
            const k = c.y0 - (b.y + h);
            if (k < d) {
              d = k;
              res.ceil = true;
            }
          }
        }
      b.y += d;
    }
    const slide = (ax, dd) => {
      if (dd === 0) return;
      let d = dd,
        hit = null;
      for (const c of q) {
        if (b.y + h <= c.y0 + E || b.y >= c.y1 - E) continue;
        if (ax === 0) {
          if (b.z + r <= c.z0 + E || b.z - r >= c.z1 - E) continue;
          if (dd > 0) {
            if (b.x + r <= c.x0 + E) {
              const k = c.x0 - (b.x + r);
              if (k < d) {
                d = k;
                hit = c;
              }
            }
          } else if (b.x - r >= c.x1 - E) {
            const k = c.x1 - (b.x - r);
            if (k > d) {
              d = k;
              hit = c;
            }
          }
        } else {
          if (b.x + r <= c.x0 + E || b.x - r >= c.x1 - E) continue;
          if (dd > 0) {
            if (b.z + r <= c.z0 + E) {
              const k = c.z0 - (b.z + r);
              if (k < d) {
                d = k;
                hit = c;
              }
            }
          } else if (b.z - r >= c.z1 - E) {
            const k = c.z1 - (b.z - r);
            if (k > d) {
              d = k;
              hit = c;
            }
          }
        }
      }
      if (hit && o && o.step && hit.y1 - b.y <= o.step && hit.y1 - b.y > 0) {
        // step up if there is headroom
        const ny = hit.y1 + E;
        let ok = true;
        const tx = b.x + (ax === 0 ? dd : 0),
          tz = b.z + (ax === 1 ? dd : 0);
        for (const c of q)
          if (
            tx + r > c.x0 + E &&
            tx - r < c.x1 - E &&
            tz + r > c.z0 + E &&
            tz - r < c.z1 - E &&
            ny + h > c.y0 + E &&
            ny < c.y1 - E
          ) {
            ok = false;
            break;
          }
        if (ok) {
          b.y = ny;
          if (ax === 0) b.x = tx;
          else b.z = tz;
          res.ground = true;
          return;
        }
      }
      if (ax === 0) {
        b.x += d;
        if (hit) {
          res.hx = true;
          res.cx = hit;
        }
      } else {
        b.z += d;
        if (hit) {
          res.hz = true;
          res.cz = hit;
        }
      }
    };
    if (Math.abs(dx) > Math.abs(dz)) {
      slide(0, dx);
      slide(1, dz);
    } else {
      slide(1, dz);
      slide(0, dx);
    }
    return res;
  }
  overlaps(x, y, z, r, h, pl) {
    for (const c of this.query(x - r, z - r, x + r, z + r))
      if (
        (pl || !c.player) &&
        x + r > c.x0 + 1e-4 &&
        x - r < c.x1 - 1e-4 &&
        z + r > c.z0 + 1e-4 &&
        z - r < c.z1 - 1e-4 &&
        y + h > c.y0 + 1e-4 &&
        y < c.y1 - 1e-4
      )
        return c;
    return null;
  }
  ray(ox, oy, oz, dx, dy, dz, max, o) {
    let best = max,
      bc = null,
      nx = 0,
      ny = 0,
      nz = 0;
    const ix = 1 / (dx || 1e-9),
      iy = 1 / (dy || 1e-9),
      iz = 1 / (dz || 1e-9);
    const see = o && o.see;
    const cols = this.cols;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.on || !c.shot || (see && !c.see)) continue;
      let t0 = (c.x0 - ox) * ix,
        t1 = (c.x1 - ox) * ix;
      let ax = 0;
      let a = t0 < t1 ? t0 : t1,
        b = t0 < t1 ? t1 : t0;
      if (b < 0 || a > best) continue;
      t0 = (c.y0 - oy) * iy;
      t1 = (c.y1 - oy) * iy;
      const a1 = t0 < t1 ? t0 : t1,
        b1 = t0 < t1 ? t1 : t0;
      if (a1 > a) {
        a = a1;
        ax = 1;
      }
      if (b1 < b) b = b1;
      t0 = (c.z0 - oz) * iz;
      t1 = (c.z1 - oz) * iz;
      const a2 = t0 < t1 ? t0 : t1,
        b2 = t0 < t1 ? t1 : t0;
      if (a2 > a) {
        a = a2;
        ax = 2;
      }
      if (b2 < b) b = b2;
      if (a > b || b < 0 || a < 0 || a >= best) continue;
      best = a;
      bc = c;
      nx = ax === 0 ? -Math.sign(dx) : 0;
      ny = ax === 1 ? -Math.sign(dy) : 0;
      nz = ax === 2 ? -Math.sign(dz) : 0;
    }
    return bc ? { t: best, c: bc, nx, ny, nz } : null;
  }
  clearLine(ax, ay, az, bx, by, bz) {
    let dx = bx - ax,
      dy = by - ay,
      dz = bz - az;
    const l = Math.hypot(dx, dy, dz);
    if (l < 0.01) return true;
    dx /= l;
    dy /= l;
    dz /= l;
    return !this.ray(ax, ay, az, dx, dy, dz, l - 0.05, { see: true });
  }
  floorY(x, z, from = 99) {
    let y = -99;
    for (const c of this.query(x, z, x, z))
      if (!c.player && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && c.y1 > y && c.y1 <= from + 0.05) y = c.y1;
    return y;
  }
  // ---- navigation grid (0.5 m) ----
  buildNav() {
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (const m of this.mods) {
      x0 = Math.min(x0, m.x0);
      x1 = Math.max(x1, m.x1);
      z0 = Math.min(z0, m.z0);
      z1 = Math.max(z1, m.z1);
    }
    const s = 0.5;
    const w = Math.ceil((x1 - x0) / s) + 4,
      h = Math.ceil((z1 - z0) / s) + 4;
    this.nav = { x0: x0 - 1, z0: z0 - 1, s, w, h, t: new Uint8Array(w * h), y: new Float32Array(w * h) };
    this.navDirty = false;
    this.fillNav(0, 0, w, h);
  }
  // t: 0 blocked, 1 walk, 2 pit, 3 door (kickable), 4 ledge (needs jump)
  fillNav(i0, j0, i1, j1) {
    const n = this.nav,
      r = 0.3;
    for (let j = Math.max(0, j0); j < Math.min(n.h, j1); j++)
      for (let i = Math.max(0, i0); i < Math.min(n.w, i1); i++) {
        const x = n.x0 + (i + 0.5) * n.s,
          z = n.z0 + (j + 0.5) * n.s;
        let fy = -99;
        const q = this.query(x - r, z - r, x + r, z + r);
        let door = 0;
        for (const c of q) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.y1 <= 0.5 && c.y1 > fy) fy = c.y1;
        let blk = false,
          led = false;
        for (const c of q) {
          if (c.y1 <= Math.max(fy, 0) + 0.5 || c.y0 > Math.max(fy, 0) + 1.5) continue;
          if (c.kind === 'door' || c.kind === 'glassdoor' || (c.kind === 'glass' && c.ref?.walk)) {
            door = 1;
            continue;
          }
          if (c.player && c.kind === 'pane') continue;
          if (c.y1 <= 1.35) led = true;
          else blk = true;
        }
        const k = j * n.w + i;
        n.y[k] = fy;
        n.t[k] = blk ? 0 : led ? 4 : door ? 3 : fy < -1 ? 2 : 1;
      }
  }
  touchNav(c) {
    if (!this.nav) return;
    const n = this.nav;
    this.fillNav(
      Math.floor((c.x0 - n.x0 - 0.4) / n.s),
      Math.floor((c.z0 - n.z0 - 0.4) / n.s),
      Math.ceil((c.x1 - n.x0 + 0.4) / n.s),
      Math.ceil((c.z1 - n.z0 + 0.4) / n.s),
    );
  }
  cellOf(x, z) {
    const n = this.nav;
    const i = Math.floor((x - n.x0) / n.s),
      j = Math.floor((z - n.z0) / n.s);
    return i < 0 || j < 0 || i >= n.w || j >= n.h ? -1 : j * n.w + i;
  }
  nearCell(x, z, ok = (t) => t === 1 || t === 3) {
    const n = this.nav;
    const i0 = Math.floor((x - n.x0) / n.s),
      j0 = Math.floor((z - n.z0) / n.s);
    for (let r = 0; r < 9; r++) {
      let b = -1,
        bd = 1e9;
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const a = i0 + i,
            c = j0 + j;
          if (a < 0 || c < 0 || a >= n.w || c >= n.h) continue;
          const k = c * n.w + a;
          if (ok(n.t[k])) {
            const d = i * i + j * j;
            if (d < bd) {
              bd = d;
              b = k;
            }
          }
        }
      if (b >= 0) return b;
    }
    return -1;
  }
  // Dijkstra distance field from goal. mode 'player' may cross pits/ledges/doors, 'foe' may not.
  field(gx, gz, mode, out) {
    const n = this.nav,
      N = n.w * n.h;
    let f = out && out.length === N ? out : new Int32Array(N);
    f.fill(1 << 29);
    const g = this.nearCell(gx, gz, mode === 'player' ? (t) => t === 1 || t === 3 || t === 4 : (t) => t === 1);
    if (g < 0) return f;
    const B = this._b || (this._b = Array.from({ length: 128 }, () => []));
    for (const b of B) b.length = 0;
    f[g] = 0;
    B[0].push(g);
    let cur = 0,
      left = 1;
    const w = n.w,
      t = n.t;
    const pc = mode === 'player' ? [0, 0, 26, 6, 40] : [0, 0, 0, 0, 0];
    const pass = mode === 'player' ? [0, 1, 1, 1, 1] : [0, 1, 0, 0, 0];
    while (left > 0) {
      const b = B[cur & 127];
      while (b.length) {
        const c = b.pop();
        left--;
        if (f[c] !== cur) continue;
        const ci = c % w,
          cj = (c / w) | 0;
        for (let k = 0; k < 8; k++) {
          const di = DX[k],
            dj = DZ[k];
          const i = ci + di,
            j = cj + dj;
          if (i < 0 || j < 0 || i >= w || j >= n.h) continue;
          const e = j * w + i;
          if (!pass[t[e]]) continue;
          if (
            k > 3 &&
            (t[cj * w + i] === 0 ||
              t[j * w + ci] === 0 ||
              (mode !== 'player' && (!pass[t[cj * w + i]] || !pass[t[j * w + ci]])))
          )
            continue;
          let hug = 0;
          if (t[e] === 1) {
            if (
              (i > 0 && t[e - 1] === 0) ||
              (i < w - 1 && t[e + 1] === 0) ||
              (j > 0 && t[e - w] === 0) ||
              (j < n.h - 1 && t[e + w] === 0)
            )
              hug = 7;
          }
          const d = cur + (k > 3 ? 14 : 10) + pc[t[e]] + hug;
          if (d < f[e]) {
            f[e] = d;
            B[d & 127].push(e);
            left++;
          }
        }
      }
      cur++;
      if (cur > 60000) break;
    }
    return f;
  }
  // descend a field: returns a direction toward a point a few cells ahead
  descend(f, x, z, steps, out, mode) {
    const n = this.nav;
    let c = this.cellOf(x, z);
    if (c < 0) return null;
    if (f[c] >= 1 << 29) {
      c = this.nearCell(x, z, (t) => t === 1 || t === 3 || (mode === 'player' && t === 4));
      if (c < 0 || f[c] >= 1 << 29) return null;
    }
    let last = c;
    const w = n.w;
    let sx = 0;
    for (let s = 0; s < steps; s++) {
      let b = c,
        bv = f[c];
      const ci = c % w,
        cj = (c / w) | 0;
      for (let k = 0; k < 8; k++) {
        const i = ci + DX[k],
          j = cj + DZ[k];
        if (i < 0 || j < 0 || i >= w || j >= n.h) continue;
        const e = j * w + i;
        if (k > 3 && (n.t[cj * w + i] === 0 || n.t[j * w + ci] === 0)) continue;
        if (f[e] < bv) {
          bv = f[e];
          b = e;
        }
      }
      if (b === c) break;
      c = b;
      if (s > 1 && !this.walkLine(x, z, c, mode)) break;
      last = c;
      sx++;
    }
    out.x = n.x0 + ((last % w) + 0.5) * n.s;
    out.z = n.z0 + (((last / w) | 0) + 0.5) * n.s;
    out.d = f[this.cellOf(x, z)] / 20;
    out.t = n.t[last];
    return out;
  }
  walkLine(x, z, c, mode) {
    const n = this.nav;
    const tx = n.x0 + ((c % n.w) + 0.5) * n.s,
      tz = n.z0 + (((c / n.w) | 0) + 0.5) * n.s;
    const l = Math.hypot(tx - x, tz - z);
    const st = Math.ceil(l / 0.25),
      ox = (-(tz - z) / (l || 1)) * 0.3,
      oz = ((tx - x) / (l || 1)) * 0.3;
    for (let i = 1; i < st; i++) {
      const px = x + ((tx - x) * i) / st,
        pz = z + ((tz - z) * i) / st;
      const k = this.cellOf(px, pz);
      if (k < 0) return false;
      const t = n.t[k];
      if (t === 0 || (mode !== 'player' && t !== 1)) return false;
      if (i > 1)
        for (const s of [-1, 1]) {
          const q = this.cellOf(px + ox * s, pz + oz * s);
          if (q < 0 || n.t[q] === 0) return false;
        }
    }
    return true;
  } // body width included, so diagonals do not clip door frames
  // ---- props ----
  propPool(type) {
    let p = this.props[type];
    if (p) return p;
    const d = PROPS[type];
    const g = d.build();
    p = { n: 0, mesh: instanced(g.solid, this.mProp, 90), sign: g.sign ? instanced(g.sign, this.mPropS, 90) : null };
    p.mesh.geometry._keep = true;
    if (p.sign) p.sign.geometry._keep = true;
    this.props[type] = p;
    this.root.add(p.mesh);
    if (p.sign) this.root.add(p.sign);
    return p;
  }
  addProp(type, x, y, z, yaw = 0, o = {}) {
    const p = this.propPool(type),
      d = PROPS[type];
    if (p.n >= 90) return null;
    const i = p.n++;
    const it = {
      type,
      x,
      y,
      z,
      yaw,
      hp: d.hp,
      i,
      alive: true,
      d,
      pool: p,
      sc: o.sc || 1,
      wob: 0,
      col: null,
      soda: d.soda,
      sx: d.s[0] * (o.sc || 1),
      sy: d.s[1] * (o.sc || 1),
      sz: d.s[2] * (o.sc || 1),
    };
    const m = M(x, y, z, 0, yaw, 0, it.sc);
    p.mesh.setMatrixAt(i, m);
    p.mesh.count = p.n;
    p.mesh.instanceMatrix.needsUpdate = true;
    const ca = p.mesh.geometry.attributes.iCol;
    const c = new THREE.Color(o.tint ?? 0xffffff);
    ca.setXYZW(i, c.r, c.g, c.b, 1);
    ca.needsUpdate = true;
    if (p.sign) {
      p.sign.setMatrixAt(i, m);
      p.sign.count = p.n;
      p.sign.instanceMatrix.needsUpdate = true;
      const uv = A[typeof d.uv === 'function' ? d.uv(i) : o.uv || d.uv];
      p.sign.geometry.attributes.iUV.setXYZW(i, ...uv);
      p.sign.geometry.attributes.iUV.needsUpdate = true;
    }
    const q = Math.abs(Math.sin(yaw)) > 0.7;
    const w = (q ? it.sz : it.sx) / 2,
      l = (q ? it.sx : it.sz) / 2;
    if (d.solid !== false)
      it.col = this.addBox(x - w, y, z - l, x + w, y + it.sy, z + l, {
        kind: 'prop',
        ref: it,
        surf: d.surf,
        see: d.see,
      });
    this.items.push(it);
    return it;
  }
  hurtProp(it, dmg, px, py, pz, dir, kick) {
    if (!it.alive) return;
    it.hp -= dmg;
    it.wob = 1;
    G.fx.hitProp(it, px, py, pz, dir);
    if (it.hp <= 0 || kick) this.breakProp(it, dir, kick);
  }
  breakProp(it, dir, kick) {
    if (!it.alive) return;
    it.alive = false;
    it.pool.mesh.setMatrixAt(it.i, M(0, -999, 0, 0, 0, 0, 0.0001));
    it.pool.mesh.instanceMatrix.needsUpdate = true;
    if (it.pool.sign) {
      it.pool.sign.setMatrixAt(it.i, M(0, -999, 0, 0, 0, 0, 0.0001));
      it.pool.sign.instanceMatrix.needsUpdate = true;
    }
    if (it.col) {
      it.col.on = false;
      this.touchNav(it.col);
    }
    G.fx.breakProp(it, dir, kick);
    if (it.soda)
      this.dropSoda(
        it.x + (dir ? -dir.x * 0.5 : 0),
        it.y + 1,
        it.z + (dir ? -dir.z * 0.5 : 0),
        it.type === 'vend1' ? 1 : 0,
      );
    G.stats && (G.stats.smash = (G.stats.smash || 0) + 1);
    G.ep?.onProp?.(it);
  }
  dropSoda(x, y, z, k) {
    const m = new THREE.Mesh(sodaGeo(k), this.mProp);
    m.position.set(x, y, z);
    this.root.add(m);
    this.sodas.push({ m, x, y, z, vy: 3.4, t: 0, got: false });
  }
  updateSodas(dt, pdt) {
    const p = G.player;
    for (let i = this.sodas.length - 1; i >= 0; i--) {
      const s = this.sodas[i];
      s.t += pdt;
      const dx = p.x - s.x,
        dy = p.y + 1.1 - s.y,
        dz = p.z - s.z,
        d = Math.hypot(dx, dy, dz);
      if (s.t > 0.22 && d < 5.5 && p.alive) {
        const v = Math.min(d, (12 + s.t * 14) * pdt);
        s.x += (dx / d) * v;
        s.y += (dy / d) * v;
        s.z += (dz / d) * v;
      } else {
        s.vy -= 14 * pdt;
        s.y += s.vy * pdt;
        const f = Math.max(this.floorY(s.x, s.z, s.y + 0.4), 0) + 0.45 + Math.sin(s.t * 4) * 0.08;
        if (s.y < f) {
          s.y = f;
          s.vy = 0;
        }
      }
      s.m.position.set(s.x, s.y, s.z);
      s.m.rotation.set(0.4, s.t * 5, 0.3);
      if (d < 0.75 && s.t > 0.2) {
        this.root.remove(s.m);
        this.sodas.splice(i, 1);
        G.ep.soda(s);
      }
    }
  }
  // ---- per frame ----
  update(dt, pdt) {
    for (const d of this.dyn) d.update(dt);
    this.updateSodas(dt, pdt);
  }
  frame(eye) {
    for (const m of this.mods)
      if (m.group) {
        const dx = Math.max(m.x0 - eye.x, 0, eye.x - m.x1),
          dz = Math.max(m.z0 - eye.z, 0, eye.z - m.z1);
        m.group.visible = dx * dx + dz * dz < this.viewDist ** 2;
      }
    setLights(this.lights, eye);
    for (const it of this.items)
      if (it.wob > 0 && it.alive) {
        it.wob = Math.max(0, it.wob - 0.06);
        const w = it.wob * Math.sin(it.wob * 26) * 0.07;
        const m = M(it.x, it.y, it.z, w, it.yaw, w * 0.6, it.sc);
        it.pool.mesh.setMatrixAt(it.i, m);
        it.pool.mesh.instanceMatrix.needsUpdate = true;
        if (it.pool.sign) {
          it.pool.sign.setMatrixAt(it.i, m);
          it.pool.sign.instanceMatrix.needsUpdate = true;
        }
      }
  }
  modAt(x, z) {
    for (const m of this.mods) if (x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1) return m;
    return null;
  }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const _soda = [];
function sodaGeo(k) {
  if (_soda[k]) return _soda[k];
  const g = new GB();
  g.cyl(0, 0, 0, 0.1, 0.26, k ? PAL.teal : PAL.mag, { seg: 10, g: 0.7, e: 0.35 });
  g.cyl(0, 0.14, 0, 0.085, 0.03, 0xcfc7e6, { seg: 10, g: 0.95 });
  g.cyl(0, -0.14, 0, 0.085, 0.03, 0xcfc7e6, { seg: 10, g: 0.95 });
  g.cyl(0, 0.02, 0, 0.103, 0.08, PAL.white, { seg: 10, e: 0.3 });
  const o = g.build();
  o._keep = true;
  return (_soda[k] = o);
}
const INK = 0x1c1630;
export const PROPS = {
  vend0: {
    hp: 60,
    s: [1.15, 2.1, 0.85],
    soda: true,
    surf: 'metal',
    word: 'CRASH!',
    cols: [PAL.mag, 0x4b4670, PAL.white],
    uv: 'vend0',
    build: () => vendGeo(PAL.mag),
  },
  vend1: {
    hp: 60,
    s: [1.15, 2.1, 0.85],
    soda: true,
    surf: 'metal',
    word: 'CRASH!',
    cols: [PAL.teal, 0x4b4670, PAL.white],
    uv: 'vend1',
    build: () => vendGeo(PAL.teal),
  },
  plant: {
    hp: 10,
    s: [0.6, 1.3, 0.6],
    surf: 'plant',
    see: false,
    cols: [0x2f9c6a, 0x1f7a5c, 0xb5583c],
    build: () => {
      const g = new GB();
      g.cyl(0, 0.25, 0, 0.3, 0.5, 0xb5583c, { top: 1.25, seg: 9, g: 0.2 });
      g.cyl(0, 0.5, 0, 0.33, 0.06, 0x3a2a30, { seg: 9 });
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU + (i % 2) * 0.3,
          t = 0.5 + (i % 3) * 0.28;
        const m = M(0, 0.52, 0, 0, a, 0).multiply(M(0, 0, 0, t, 0, 0));
        g.add(
          P.cone(4),
          m.multiply(M(0, 0.48, 0, 0, 0.78, 0, 0.2, 0.98 - (i % 3) * 0.12, 0.05)),
          i % 2 ? 0x2f9c6a : 0x238a62,
          { g: 0.3 },
        );
      }
      return { solid: g.build() };
    },
  },
  crate: {
    hp: 34,
    s: [1, 1, 1],
    surf: 'wood',
    cols: [0xb98a5a, 0x8d633c, 0xd1a878],
    build: () => {
      const g = new GB();
      g.box(0, 0.5, 0, 0.94, 0.94, 0.94, 0xb98a5a);
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          g.box(s * 0.45, 0.5, t * 0.45, 0.13, 1, 0.13, 0x8d633c);
          g.box(0, 0.5 + s * 0.44, t * 0.45, 1, 0.13, 0.13, 0x8d633c);
          g.box(t * 0.45, 0.5 + s * 0.44, 0, 0.13, 0.13, 1, 0x8d633c);
        }
      for (const [x, z, r] of [
        [0, 0.48, 0],
        [0, -0.48, 0],
        [0.48, 0, 1],
        [-0.48, 0, 1],
      ])
        g.box(x, 0.5, z, r ? 0.05 : 1.05, 0.11, r ? 1.05 : 0.05, 0x8d633c, r ? { rx: 0.78 } : { rz: 0.78 });
      return { solid: g.build() };
    },
  },
  monitor: {
    hp: 12,
    s: [0.85, 1.45, 0.6],
    surf: 'glass',
    see: false,
    cols: [0x4b4670, 0x9fe8cf, INK],
    uv: (i) => 'scr' + (i % 8),
    build: () => {
      const g = new GB();
      g.cbox(0, 1.05, 0, 0.85, 0.72, 0.55, 0.06, 0xcfc7e6, { g: 0.3, tz: 0.9 });
      g.box(0, 1.08, 0.275, 0.7, 0.54, 0.02, INK);
      g.cyl(0, 0.35, 0, 0.05, 0.7, INK);
      g.cyl(0, 0.03, 0, 0.28, 0.06, INK);
      g.sph(0.32, 0.78, 0.29, 0.03, PAL.mag, { e: 1 });
      const s = new GB();
      s.add(P.plane(), M(0, 1.08, 0.292, 0, 0, 0, 0.64, 0.48, 1), 0xffffff, { e: 0.75, p: 2, a: 0.3 });
      return { solid: g.build(), sign: s.build() };
    },
  },
  chair: {
    hp: 14,
    s: [0.6, 0.95, 0.6],
    surf: 'wood',
    see: false,
    cols: [PAL.mag, INK, 0xcfc7e6],
    build: () => {
      const g = new GB();
      g.cbox(0, 0.48, 0, 0.56, 0.1, 0.56, 0.03, PAL.mag, { g: 0.4 });
      g.cbox(0, 0.8, -0.24, 0.56, 0.5, 0.08, 0.03, PAL.mag, { g: 0.4, rx: -0.12 });
      for (const x of [-0.22, 0.22])
        for (const z of [-0.22, 0.22]) g.cyl(x, 0.22, z, 0.025, 0.45, 0xcfc7e6, { g: 0.95, seg: 6 });
      return { solid: g.build() };
    },
  },
  cabinet: {
    hp: 46,
    s: [0.95, 2, 0.95],
    surf: 'glass',
    word: 'KRAK!',
    cols: [PAL.violet, PAL.mag, 0x9fe8cf],
    uv: (i) => 'scr' + [1, 3, 6, 5, 2][i % 5],
    build: () => {
      const g = new GB();
      g.box(0, 0.5, 0.0, 0.92, 1, 0.9, PAL.violet);
      g.box(0, 1.5, -0.18, 0.92, 1, 0.54, PAL.violet);
      g.box(0, 1.92, 0.12, 0.92, 0.18, 0.6, PAL.mag, { e: 0.7 });
      g.box(0, 1.03, 0.22, 0.92, 0.08, 0.5, INK, { rx: 0.16 });
      for (const s of [-1, 1]) {
        g.box(s * 0.47, 1, -0.02, 0.05, 2, 0.92, PAL.mag);
        g.box(s * 0.3, 0.5, 0.455, 0.1, 0.8, 0.02, PAL.teal, { e: 0.5 });
      }
      g.cyl(-0.2, 1.14, 0.24, 0.02, 0.14, 0xcfc7e6);
      g.sph(-0.2, 1.23, 0.24, 0.045, PAL.mag, { g: 0.8 });
      for (let i = 0; i < 3; i++)
        g.cyl(0.04 + i * 0.13, 1.1, 0.24, 0.035, 0.04, [PAL.teal, PAL.white, PAL.mag][i], { e: 0.4 });
      g.box(0, 1.45, 0.1, 0.8, 0.62, 0.02, INK, { rx: -0.2 });
      const s = new GB();
      s.add(P.plane(), M(0, 1.45, 0.125, -0.2, 0, 0, 0.7, 0.54, 1), 0xffffff, { e: 0.8, p: 2, a: 0.6 });
      return { solid: g.build(), sign: s.build() };
    },
  },
  rack: {
    hp: 9999,
    s: [1, 2.5, 1],
    surf: 'metal',
    cols: [0x223850, 0x59f0c8, INK],
    build: () => {
      const g = new GB();
      g.box(0, 1.25, 0, 1, 2.5, 1, 0x223850);
      g.box(0, 1.28, 0.505, 0.86, 2.2, 0.02, 0x101c2c, { p: 7 });
      g.box(0, 1.28, -0.505, 0.86, 2.2, 0.02, 0x101c2c, { p: 7 });
      for (const s of [-1, 1]) g.box(s * 0.47, 1.25, 0.51, 0.05, 2.4, 0.05, 0x4f7690, { g: 0.4 });
      g.box(0, 2.52, 0, 1.04, 0.06, 1.04, 0x4f7690);
      return { solid: g.build() };
    },
  },
  barrel: {
    hp: 20,
    s: [0.72, 1.05, 0.72],
    surf: 'metal',
    boom: true,
    word: 'BOOM!',
    cols: [0xe9833a, INK, PAL.white],
    build: () => {
      const g = new GB();
      g.cyl(0, 0.52, 0, 0.35, 1.02, 0xe9833a, { seg: 12, g: 0.5 });
      for (const y of [0.06, 0.52, 0.98]) g.cyl(0, y, 0, 0.37, 0.07, 0x8d4a24, { seg: 12, g: 0.5 });
      g.box(0, 0.74, 0.345, 0.26, 0.26, 0.03, INK, { rz: 0.78 });
      g.box(0, 0.74, 0.355, 0.06, 0.18, 0.03, PAL.white, { e: 0.6 });
      return { solid: g.build() };
    },
  },
  cutout: {
    hp: 90,
    s: [0.9, 1.9, 0.14],
    surf: 'wood',
    see: false,
    cols: [PAL.white, 0xf0b48c, 0x3d8e8a],
    uv: 'cutout',
    build: () => {
      const g = new GB();
      g.box(0, 0.5, -0.2, 0.05, 0.9, 0.05, 0x8d633c, { rx: 0.35 });
      g.box(0, 0.03, -0.05, 0.7, 0.05, 0.5, 0x8d633c);
      const s = new GB();
      s.add(P.plane(), M(0, 0.98, 0.02, 0, 0, 0, 0.96, 1.92, 1), 0xffffff, {});
      s.add(P.plane(), M(0, 0.98, -0.02, 0, Math.PI, 0, 0.96, 1.92, 1), 0xb09a80, {});
      return { solid: g.build(), sign: s.build() };
    },
  },
  ac: {
    hp: 9999,
    s: [1.8, 1.3, 1.4],
    surf: 'metal',
    cols: [0x5b6a94, INK, PAL.white],
    build: () => {
      const g = new GB();
      g.cbox(0, 0.65, 0, 1.8, 1.3, 1.4, 0.05, 0x5b6a94, { g: 0.3 });
      for (let i = 0; i < 6; i++) g.box(0, 0.25 + i * 0.17, 0.705, 1.5, 0.06, 0.03, INK);
      g.cyl(0, 1.31, 0, 0.5, 0.06, INK, { seg: 14 });
      for (let i = 0; i < 4; i++) g.box(0, 1.35, 0, 0.9, 0.03, 0.1, 0x8fa3c9, { ry: i * 0.785 });
      return { solid: g.build() };
    },
  },
};
function vendGeo(col) {
  const g = new GB();
  g.cbox(0, 1.05, 0, 1.15, 2.1, 0.85, 0.05, col, { g: 0.5 });
  g.box(0, 0.06, 0.02, 1.17, 0.12, 0.87, INK);
  g.box(0, 2.02, 0.4, 1.05, 0.1, 0.1, PAL.white, { e: 0.9 });
  g.box(0.42, 0.55, 0.43, 0.2, 0.25, 0.03, INK);
  const s = new GB();
  s.add(P.plane(), M(0, 1.06, 0.436, 0, 0, 0, 1.05, 1.9, 1), 0xffffff, { e: 0.5, p: 1, a: 0.4 });
  return { solid: g.build(), sign: s.build() };
}
