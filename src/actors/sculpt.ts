import { Mesh, Scene, Texture, VertexData } from '@babylonjs/core';
import { painted } from '../render/toon';

/**
 * Procedural sculpting tools. A Clay collects parts into a few layers (one layer = one material = one draw call).
 * Every part is a closed, bevelled, smooth-shaded surface, so inverted-hull ink contours never crack open.
 */
export type V = [number, number, number];
export type Col = [number, number, number] | [number, number, number, number];
/** One joint, or a function of the model-space point returning [joint, weight, joint, weight, ...] (max 4 pairs). */
export type Bind = number | ((p: V, u: number, v: number) => number[]);
export type ColFn = (u: number, v: number, p: V) => Col;

export const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixV = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (h: string, k = 1, a?: number): Col => {
  const n = parseInt(h.slice(1), 16), c = [((n >> 16) & 255) / 255 * k, ((n >> 8) & 255) / 255 * k, (n & 255) / 255 * k];
  return (a === undefined ? c : [...c, a]) as Col;
};
export const mixC = (a: Col, b: Col, t: number): Col => a.map((x, i) => mix(x, b[i] ?? x, t)) as Col;

/** Catmull-Rom sample of a list, t in 0..1. */
export function samp(a: number[] | number, t: number): number {
  if (typeof a === 'number') return a;
  const n = a.length - 1; if (n === 0) return a[0];
  const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const p1 = a[i], p2 = a[i + 1], p0 = a[i - 1] ?? 2 * p1 - p2, p3 = a[i + 2] ?? 2 * p2 - p1;
  return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
}
export const sampV = (a: V[], t: number): V => [samp(a.map((p) => p[0]), t), samp(a.map((p) => p[1]), t), samp(a.map((p) => p[2]), t)];

const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Value noise, -1..1. */
export function noise(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t);
  const a = f(x - X), b = f(y - Y), c = f(z - Z);
  const l = (i: number, j: number) => mix(hash(X, Y + i, Z + j), hash(X + 1, Y + i, Z + j), a);
  return mix(mix(l(0, 0), l(1, 0), b), mix(l(0, 1), l(1, 1), b), c) * 2 - 1;
}
export const fbm = (p: V, f: number, o = 3) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(p[0] * f + i * 17, p[1] * f, p[2] * f); f *= 2.03; a *= 0.5; } return s; };
export function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Layer { pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; ji: number[] = []; jw: number[] = []; idx: number[] = []; ao: number[] = []; }
export interface PartOpts {
  col?: Col | ColFn; bone?: Bind; layer?: string;
  /** Atlas cell and how often it repeats around / along. */
  cell?: number; rep?: [number, number];
  /** Skip ambient occlusion (weapons, glowing parts). */
  noAO?: boolean;
  /** Keep the painted cell upright (cloth); otherwise it is mirrored per part so repeats do not show. */
  upright?: boolean;
  /** Bend shading normals towards this local direction (fur reads as one soft mass, not as spikes). */
  soft?: V; softK?: number;
}
export interface LoftOpts extends PartOpts {
  /** Rings after smoothing, points around. */
  rings?: number; seg?: number;
  /** Section radii: sideways, front, back. Lists are sampled along the path. */
  rx: number[] | number; rf?: number[] | number; rb?: number[] | number;
  /** Superellipse exponent: 2 round, 4 boxy, 1.2 diamond. */
  pow?: number[] | number;
  /** Hard facets instead of a round section. */
  facets?: number; twist?: number;
  /** Direction that the 'front' of the section faces. */
  front?: V; disp?: (u: number, v: number, p: V) => number;
  cap?: 'round' | 'flat' | 'none'; straight?: boolean;
}
export interface ShellOpts extends PartOpts {
  nu?: number; nv?: number; th?: number; trim?: number; trimH?: number; bevel?: number;
  trimCol?: Col; edgeCol?: Col; backCol?: Col; out?: V; disp?: (u: number, v: number, p: V) => number;
  /** Which borders carry the raised trim. */
  sides?: { t?: boolean; b?: boolean; s?: boolean };
}
export interface PlateOpts extends ShellOpts {
  /** Section centres from top to bottom. */
  path: V[]; rx: number[] | number; rz: number[] | number;
  /** Half angle covered, radians. */
  ang: number[] | number;
  /** Turns the plate about Y; 0 faces +Z. */
  yaw?: number;
  /** Bottom edge drops at the centre by this fraction of the length; tipT does the same for the top edge. */
  tip?: number; tipT?: number;
  /** Sharp centre ridge height. */
  keel?: number;
  /** Bottom edge flares outwards. */
  flare?: number;
}

export class Clay {
  layers = new Map<string, Layer>();
  col: Col | ColFn = [0.6, 0.6, 0.6]; bone: Bind = 0; cell = 0; layer = 'body';
  /** Row-major affine: [ax, ay, az, origin] columns as vectors. */
  private fx: V = [1, 0, 0]; private fy: V = [0, 1, 0]; private fz: V = [0, 0, 1]; private fo: V = [0, 0, 0];
  private part = 0;
  constructor(public cells = 2) {}

  set(o: { col?: Col | ColFn; bone?: Bind; cell?: number; layer?: string }) { Object.assign(this, o); return this; }
  toModel(p: V): V { return add(add(add(this.fo, this.fx, p[0]), this.fy, p[1]), this.fz, p[2]); }
  private dir(p: V): V { return add(add(mul(this.fx, p[0]), this.fy, p[1]), this.fz, p[2]); }
  /** Run fn inside a nested frame. */
  frame(o: V, x: V, y: V, z: V, fn: () => void) {
    const s = [this.fx, this.fy, this.fz, this.fo] as V[];
    const [nx, ny, nz, no] = [this.dir(x), this.dir(y), this.dir(z), this.toModel(o)];
    this.fx = nx; this.fy = ny; this.fz = nz; this.fo = no; fn();
    [this.fx, this.fy, this.fz, this.fo] = s;
  }
  /** Frame along a limb: origin at a, local -Y runs towards b, local +Z is the front. */
  limb(a: V, b: V, front: V, fn: (length: number) => void) {
    const y = norm(sub(a, b)), z = norm(sub(front, mul(y, dot(front, y)))), x = cross(y, z);
    this.frame(a, x, y, z, () => fn(len(sub(b, a))));
  }
  /** Frame with local +Z along n, for studs and spikes sitting on a surface. */
  onto(p: V, n: V, fn: () => void, up: V = [0, 1, 0]) {
    const z = norm(n); let y = sub(up, mul(z, dot(up, z))); if (len(y) < 0.01) y = sub([0, 0, 1], mul(z, z[2])); y = norm(y);
    this.frame(p, cross(y, z), y, z, fn);
  }
  /** Build once on the right (+X, side 1) and once mirrored (side 0). */
  both(fn: (side: 0 | 1, s: 1 | -1) => void) { fn(1, 1); this.frame([0, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], () => fn(0, -1)); }
  rot(o: V, ax: number, ay: number, az: number, fn: () => void) {
    const [sx, cx, sy, cy, sz, cz] = [Math.sin(ax), Math.cos(ax), Math.sin(ay), Math.cos(ay), Math.sin(az), Math.cos(az)];
    const r = (p: V): V => { // Z, then X, then Y
      let [x, y, z] = p; [x, y] = [x * cz - y * sz, x * sz + y * cz]; [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; return [x, y, z];
    };
    this.frame(o, r([1, 0, 0]), r([0, 1, 0]), r([0, 0, 1]), fn);
  }

  /** Raw grid of (nu+1) x (nv+1) points plus optional end fans. All other tools end up here. */
  private emit(nu: number, nv: number, P: (i: number, j: number) => V, C: (i: number, j: number, p: V) => Col, UV: (i: number, j: number) => [number, number], o: PartOpts, capA: boolean, capB: boolean) {
    let key = o.layer ?? this.layer;
    if (this.coarse) {
      if (key !== 'body' && key !== 'soft') return; key = 'shade'; let l = Infinity, h = -Infinity, a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i += 2) { const p = P(i, j); l = Math.min(l, p[0]); h = Math.max(h, p[0]); a = Math.min(a, p[1]); b = Math.max(b, p[1]); c = Math.min(c, p[2]); d = Math.max(d, p[2]); }
      if (Math.hypot(h - l, b - a, d - c) < this.coarse) return;
    }
    let L = this.layers.get(key); if (!L) this.layers.set(key, (L = new Layer()));
    const base = L.pos.length / 3, pts: V[] = [], tri: number[] = [], bone = o.bone ?? this.bone, cell = o.cell ?? this.cell, rep = o.rep ?? [1, 1], fl = o.upright ? 0 : (Math.imul(++this.part, 2654435761) >>> 28) & 3;
    const fold = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
    const push = (local: V, c: Col, uv: [number, number]) => {
      const p = this.toModel(local); pts.push(p); L.pos.push(...p);
      const f = (x: number, r: number) => 0.03 + 0.94 * (r === 1 ? clamp(x) : 1 - fold(x * r));
      let fu = f(uv[0], rep[0]), fv = f(uv[1], rep[1]); if (fl & 1) fu = 1 - fu; if (fl & 2) fv = 1 - fv;
      const cx = cell % this.cells, cy = Math.floor(cell / this.cells);
      L.uv.push((cx + fu) / this.cells, 1 - (cy + fv) / this.cells);
      L.col.push(c[0], c[1], c[2], c[3] ?? 1);
      const b = typeof bone === 'number' ? [bone, 1] : bone(p, uv[0], uv[1]); let s = 0; for (let k = 1; k < 8; k += 2) s += b[k] ?? 0;
      for (let k = 0; k < 8; k += 2) { L.ji.push(b[k] ?? 0); L.jw.push((b[k + 1] ?? 0) / (s || 1)); }
      L.ao.push(o.noAO || (key !== 'body' && key !== 'soft') ? 0 : 1);
    };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i, j); push(p, C(i, j, p), UV(i, j)); }
    const at = (i: number, j: number) => j * (nu + 1) + i;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) tri.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    const fan = (j: number, flip: boolean) => {
      let c: V = [0, 0, 0]; for (let i = 0; i < nu; i++) c = add(c, P(i, j), 1 / nu);
      const k = pts.length; push(c, C(0, j, c), UV(0, j));
      for (let i = 0; i < nu; i++) flip ? tri.push(k, at(i, j), at(i + 1, j)) : tri.push(k, at(i + 1, j), at(i, j));
    };
    if (capA) fan(0, false); if (capB) fan(nv, true);
    // Orientation by signed volume, so callers never think about winding.
    let c: V = [0, 0, 0]; for (const p of pts) c = add(c, p, 1 / pts.length);
    let vol = 0; for (let t = 0; t < tri.length; t += 3) vol += dot(sub(pts[tri[t]], c), cross(sub(pts[tri[t + 1]], c), sub(pts[tri[t + 2]], c)));
    if (vol > 0) for (let t = 0; t < tri.length; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];
    // Area-weighted normals, welded by position.
    const acc = new Map<string, V>(), id = (p: V) => `${Math.round(p[0] * 5000)},${Math.round(p[1] * 5000)},${Math.round(p[2] * 5000)}`, keys = pts.map(id);
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, d] = [tri[t], tri[t + 1], tri[t + 2]], n = cross(sub(pts[d], pts[a]), sub(pts[b], pts[a]));
      if (len(n) < 1e-10) continue;
      for (const k of [a, b, d]) { const e = acc.get(keys[k]); if (e) { e[0] += n[0]; e[1] += n[1]; e[2] += n[2]; } else acc.set(keys[k], [n[0], n[1], n[2]]); }
      L.idx.push(base + a, base + b, base + d);
    }
    const sn = o.soft && norm(this.dir(o.soft)), sk = o.softK ?? 0.7;
    for (const k of keys) { let n = norm(acc.get(k) ?? [0, 1, 0]); if (sn) n = norm(mixV(n, sn, sk)); L.nor.push(...n); }
  }

  /** Detail multiplier for small creatures; counts already at or under `min` stay as written. */
  lod = 1;
  /** Shadow stand-in mode: a sparse single layer that leaves out every part smaller than this many metres. */
  coarse = 0;
  private few(n: number, min: number) { return this.coarse ? Math.max(Math.min(n, min, 4), Math.round(n * 0.3)) : n <= min ? n : Math.max(min, Math.round(n * this.lod)); }

  /** Swept section along a smoothed path: limbs, torsos, horns, tails, ropes, crystals. */
  loft(path: V[], o: LoftOpts) {
    const rings = this.few(o.rings ?? Math.max(2, (path.length - 1) * 3), 2), segs = this.few(o.seg ?? 12, 5), cap = o.cap ?? 'round';
    const pt = (t: number): V => { if (!o.straight) return sampV(path, t); const n = path.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return mixV(path[i], path[i + 1], x - i); };
    const ang: number[] = [];
    if (o.facets) for (let k = 0; k < o.facets; k++) for (const e of [-0.44, 0.44]) ang.push(((k + 0.5 + e) / o.facets) * Math.PI * 2);
    else for (let k = 0; k < segs; k++) ang.push((k / segs) * Math.PI * 2);
    ang.push(ang[0] + Math.PI * 2);
    interface R { p: V; x: V; z: V; k: number; v: number }
    const rs: R[] = []; let z = o.front ?? [0, 0, 1];
    for (let j = 0; j <= rings; j++) {
      const v = j / rings, p = pt(v), d = norm(sub(pt(Math.min(1, v + 0.01)), pt(Math.max(0, v - 0.01))));
      let zz = sub(z, mul(d, dot(z, d))); if (len(zz) < 0.05) zz = Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0]);
      z = norm(zz); rs.push({ p, x: cross(z, d), z, k: 1, v });
    }
    if (cap === 'round') for (const e of [0, 1]) {
      const r = e ? rs[rs.length - 1] : rs[0], q = e ? pt(0.98) : pt(0.02), d = norm(sub(r.p, q)), m = Math.min(samp(o.rx, e), samp(o.rf ?? o.rx, e));
      const extra = [[0.35, 0.86], [0.55, 0.5]].map(([h, k]) => ({ ...r, p: add(r.p, d, m * h), k }));
      e ? rs.push(...extra) : rs.unshift(...extra.reverse());
    }
    const nu = ang.length - 1, col = o.col ?? this.col;
    const grid = rs.map((r) => ang.map((a0, i) => {
      const a = a0 + (o.twist ?? 0) * r.v, rx = samp(o.rx, r.v) * r.k, c = Math.cos(a), s = Math.sin(a), rz = samp(c >= 0 ? o.rf ?? o.rx : o.rb ?? o.rf ?? o.rx, r.v) * r.k;
      const n = samp(o.pow ?? 2, r.v), e = 2 / n, sx = Math.sign(s) * Math.abs(s) ** e, sz = Math.sign(c) * Math.abs(c) ** e;
      let p = add(add(r.p, r.x, sx * rx), r.z, sz * rz);
      if (o.disp) { const u = i / nu, dd = o.disp(u === 1 ? 0 : u, r.v, p); p = add(p, norm(add(mul(r.x, sx), r.z, sz)), dd * r.k); }
      return p;
    }));
    for (const g of grid) g[nu] = g[0];
    this.emit(nu, rs.length - 1, (i, j) => grid[j][i], (i, j, p) => (typeof col === 'function' ? col(i / nu, rs[j].v, p) : col), (i, j) => [i / nu, rs[j].v], o, cap !== 'none', cap !== 'none');
  }

  /** Plate of real thickness over any surface at(u -1..1, v 0..1), with bevelled edge and raised trim. */
  shell(at: (u: number, v: number) => V, o: ShellOpts = {}) {
    const nu = this.few(o.nu ?? 6, 2), nv = this.few(o.nv ?? 5, 1), th = o.th ?? 0.03, tw = this.coarse ? 0 : o.trim ?? 0.03, bev = o.bevel ?? 0.012, sd = { t: true, b: true, s: true, ...o.sides };
    const wid = len(sub(at(1, 0.5), at(0, 0.5))) + len(sub(at(-1, 0.5), at(0, 0.5))), hei = len(sub(at(0, 1), at(0, 0.5))) + len(sub(at(0, 0.5), at(0, 0)));
    const line = (n: number, L: number, a: boolean, b: boolean): { t: number; h: number }[] => {
      const e = Math.min(0.08, bev / L), w = tw > 0 ? Math.min(0.24, tw / L) : 0, r: { t: number; h: number }[] = [];
      r.push({ t: 0, h: -1 }); let s = e, f = 1 - e;
      if (w && a) { r.push({ t: e, h: 1 }, { t: w, h: 1 }); s = w + e; } if (w && b) f = 1 - w - e;
      for (let i = 0; i <= n; i++) r.push({ t: mix(s, f, i / n), h: 0 });
      if (w && b) r.push({ t: 1 - w, h: 1 }, { t: 1 - e, h: 1 }); r.push({ t: 1, h: -1 }); return r;
    };
    const U = line(nu, wid, sd.s!, sd.s!), W = line(nv, hei, sd.t!, sd.b!), H = o.trimH ?? 0.012, E = 0.004;
    const nAt = (u: number, v: number): V => { const a = at(Math.max(-1, u - E), v), b = at(Math.min(1, u + E), v), c = at(u, Math.max(0, v - E)), d = at(u, Math.min(1, v + E)); return norm(cross(sub(b, a), sub(d, c))); };
    const flip = dot(nAt(0, 0.5), o.out ?? [0, 0, 1]) < 0 ? -1 : 1, nx = U.length - 1, ny = W.length - 1;
    const col = o.col ?? this.col, base: Col = typeof col === 'function' ? [0.6, 0.6, 0.6] : col, trimC = o.trimCol ?? base, edgeC = o.edgeCol ?? trimC, backC = o.backCol ?? (mul(base as V, 0.45) as Col);
    // Unroll front then back into one closed strip: columns run front left-right, back right-left.
    const bk = Math.max(2, Math.ceil(nu / 2.7)), B = [{ t: 1, h: -1 }]; for (let i = bk - 1; i > 0; i--) B.push({ t: i / bk, h: 0 }); B.push({ t: 0, h: -1 });
    const cols = [...U.map((x) => ({ ...x, back: false })), ...B.map((x) => ({ ...x, back: true }))]; cols.push(cols[0]);
    const cache: V[][] = [];
    for (let j = 0; j <= ny; j++) { cache[j] = []; for (let i = 0; i < cols.length; i++) {
      const c = cols[i], w = W[j], u = c.t * 2 - 1, p = at(u, w.t), n = mul(nAt(u, w.t), flip);
      const edge = c.h < 0 || w.h < 0, h = c.back ? -th / 2 : th / 2 + (edge ? -Math.min(bev, th * 0.6) : Math.max(c.h, w.h) * (tw > 0 ? H : 0)) + (o.disp && !edge && c.h + w.h <= 0 ? o.disp(u, w.t, p) : 0);
      cache[j][i] = add(p, n, h);
    } }
    const q = cols.length - 1;
    // Extra first/last rows fold the front onto the back so the ends are closed.
    const mid = (j: number, i: number) => { const u = cols[i].t * 2 - 1, w = W[j].t; return add(at(u, w), mul(nAt(u, w), flip), -bev * 0.3); };
    this.emit(q, ny + 2, (i, j) => (j === 0 ? mid(0, i % q) : j === ny + 2 ? mid(ny, i % q) : cache[j - 1][i % q]),
      (i, j, p) => {
        const c = cols[i], w = W[clamp(j - 1, 0, ny)]; if (c.back) return backC; if (c.h < 0 || w.h < 0) return edgeC;
        return tw > 0 && (c.h > 0 || w.h > 0) ? trimC : typeof col === 'function' ? col(c.t * 2 - 1, w.t, p) : col;
      }, (i, j) => [cols[i].t, W[clamp(j - 1, 0, ny)].t], o, false, false);
  }

  /** Armour plate wrapped round an elliptical section: breastplates, lames, greaves, tassets. */
  plate(o: PlateOpts) {
    this.shell(this.plateAt(o), { ...o, out: [Math.sin(o.yaw ?? 0), 0, Math.cos(o.yaw ?? 0)] });
  }
  plateAt(o: PlateOpts) {
    const a = o.path[0], b = o.path[o.path.length - 1], ya = o.yaw ?? 0;
    return (u: number, v: number): V => {
      const k = 1 - Math.abs(u), vv = v + (o.tip ?? 0) * k * v - (o.tipT ?? 0) * k * (1 - v);
      const c = vv > 1 ? add(b, sub(b, sampV(o.path, 0.95)), (vv - 1) * 20) : vv < 0 ? add(a, sub(a, sampV(o.path, 0.05)), -vv * 20) : sampV(o.path, vv);
      const t = ya + u * samp(o.ang, v), f = 1 + (o.flare ?? 0) * smooth(0.6, 1, v), kk = (o.keel ?? 0) * k * k, x = Math.sin(t), z = Math.cos(t);
      return [c[0] + x * (samp(o.rx, v) * f + kk), c[1], c[2] + z * (samp(o.rz, v) * f + kk)];
    };
  }

  /** Tapered curved spike: horns, claws, teeth, thorns. */
  horn(path: V[], r: number, o: Partial<LoftOpts> & { ridges?: number; depth?: number; taper?: number } = {}) {
    const n = 8, tp = o.taper ?? 0.8, rr = Array.from({ length: n }, (_, i) => r * Math.max(0.03, (1 - i / (n - 1)) ** tp));
    this.loft(path, { rings: 8, seg: 7, cap: 'flat', ...o, rx: o.rx ?? rr, disp: o.ridges ? (_u, v) => -(o.depth ?? 0.12) * r * (1 - v) * (0.5 + 0.5 * Math.sin(v * o.ridges! * Math.PI * 2)) : o.disp });
  }
  rivet(p: V, n: V, r = 0.02, o: PartOpts = {}) {
    this.onto(p, n, () => this.loft([[0, 0, -r * 0.4], [0, 0, r * 0.3], [0, 0, r * 0.75]], { rings: 2, straight: true, seg: 6, rx: [r, r * 0.95, r * 0.5], cap: 'flat', front: [0, 1, 0], ...o }));
  }
  /** Rivets along a line on a surface function. */
  rivets(at: (u: number, v: number) => V, uv: [number, number][], r: number, out: V, o: PartOpts = {}) {
    for (const [u, v] of uv) {
      const p = at(u, v), e = 0.01, n = norm(cross(sub(at(u + e, v), at(u - e, v)), sub(at(u, v + e), at(u, v - e))));
      this.rivet(add(p, mul(n, dot(n, out) < 0 ? -1 : 1), 0.02), mul(n, dot(n, out) < 0 ? -1 : 1), r, o);
    }
  }
  /**
   * Blade along +Y. Stations: [y, x of back edge, x of cutting edge, half thickness]. Section is a bevelled diamond with a fuller.
   */
  blade(st: [number, number, number, number][], o: PartOpts & { edgeCol?: Col; coreCol?: Col; fuller?: number; bevel?: number } = {}) {
    const col = (typeof (o.col ?? this.col) === 'function' ? [0.6, 0.6, 0.6] : o.col ?? this.col) as Col, bv = o.bevel ?? 0.22, fu = o.fuller ?? 0.35;
    if (this.coarse) st = st.filter((_q, i) => i % 5 === 0 || i === st.length - 1);
    const prof: [number, number, Col][] = [[0, 0, o.edgeCol ?? col], [bv, 0.8, col], [0.38, 1, col], [0.5, 1 - fu, o.coreCol ?? col], [0.62, 1, col], [1 - bv, 0.8, col], [1, 0, o.edgeCol ?? col]];
    const ring = [...prof.map((p) => [...p, 1] as const), ...prof.slice(1, -1).reverse().map((p) => [...p, -1] as const)], q = ring.length;
    this.emit(q, st.length - 1, (i, j) => { const s = st[j], r = ring[i % q]; return [mix(s[1], s[2], r[0]), s[0], r[1] * s[3] * r[3]]; }, (i) => ring[i % q][2],
      (i, j) => [ring[i % q][0], j / (st.length - 1)], { noAO: true, ...o }, true, true);
  }
  /** Faceted crystal shard. */
  crystal(a: V, b: V, r: number, o: Partial<LoftOpts> = {}) {
    this.loft([a, mixV(a, b, 0.62), b], { rings: 3, straight: true, facets: 5, cap: 'flat', rx: [r * 0.7, r, r * 0.72, r * 0.04], ...o });
  }

  /** One tapered fur clump lying along `dir` on a surface with normal n, curling back down at the tip. */
  tuft(p: V, n: V, dir: V, l: number, r: number, o: PartOpts & { lift?: number; curl?: number; seg?: number } = {}) {
    const k = o.lift ?? 0.4, d = norm(add(dir, n, k)), c = o.curl ?? 0.35;
    this.loft([add(p, d, -l * 0.12), add(add(p, d, l * 0.4), n, l * 0.05), add(add(p, d, l), n, -l * c * 0.5)], { rings: 3, seg: o.seg ?? 4, cap: 'none', rx: [r * 0.7, r, r * 0.62, r * 0.03], rf: [r * 0.45, r * 0.55, r * 0.34, r * 0.03], front: n, soft: n, ...o });
  }
  /** Rows of clumps over a surface function, shingled along the comb direction. */
  pelt(at: (u: number, v: number) => V, o: { nu: number; nv: number; l: number; r: number; seg?: number; comb: (u: number, v: number, n: V) => V; out: (u: number, v: number) => V; lift?: number; curl?: number; col: (v: number, k: number) => Col; seed?: number; skip?: (u: number, v: number) => boolean } & Omit<PartOpts, 'col'>) {
    const r = rng(o.seed ?? 3), { nu, nv } = o;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = ((i + (j & 1) * 0.5 + (r() - 0.5) * 0.5) / nu) * 2 - 1 + 0.5 / nu, v = clamp((j + 0.5 + (r() - 0.5) * 0.5) / nv); if (o.skip?.(u, v)) { r(); r(); continue; }
      const e = 0.02, p = at(u, v); let n = norm(cross(sub(at(u + e, v), at(u - e, v)), sub(at(u, v + e), at(u, v - e)))); if (dot(n, o.out(u, v)) < 0) n = mul(n, -1);
      const cd = o.comb(u, v, n), d = add(cd, cross(n, cd), (r() - 0.5) * 0.7), k = r(), s = 0.7 + 0.6 * r();
      this.tuft(p, n, d, o.l * s, o.r * (0.8 + 0.4 * r()), { ...o, col: (_a, w) => o.col(w, k) });
    }
  }

  /** Flame tongue for the 'flame' layer: vertex alpha is height, the flame material eats it away with noise. */
  flame(a: V, b: V, r: number, hot: Col, cool: Col, o: Partial<LoftOpts> = {}) {
    const m = mixV(a, b, 0.5), side = norm(cross(sub(b, a), [0.3, 0.2, 1]));
    this.loft([a, add(m, side, r * 0.35), b], { rings: 8, seg: 9, cap: 'none', layer: 'flame', noAO: true, rx: [r * 0.55, r, r * 0.85, r * 0.45, 0.004], col: (_u, v) => [...mixC(hot, cool, v).slice(0, 3), v] as Col, ...o });
  }

  /**
   * Bake contact shading into vertex colours from a coarse occupancy grid: cheap, and it is what makes
   * layered armour read as layered.
   */
  occlude(cell: number, strength = 0.55, tint: V = [0.62, 0.5, 0.66]) {
    if (this.coarse) return this;
    const Ls = ['body', 'soft'].map((k) => this.layers.get(k)).filter((l): l is Layer => !!l);
    const occ = new Set<number>(), K = (x: number, y: number, z: number) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    for (const L of Ls) for (let i = 0; i < L.idx.length; i += 3) {
      const [a, b, c] = [L.idx[i] * 3, L.idx[i + 1] * 3, L.idx[i + 2] * 3]; if (!L.ao[a / 3]) continue;
      occ.add(K((L.pos[a] + L.pos[b] + L.pos[c]) / 3, (L.pos[a + 1] + L.pos[b + 1] + L.pos[c + 1]) / 3, (L.pos[a + 2] + L.pos[b + 2] + L.pos[c + 2]) / 3));
      occ.add(K(L.pos[a], L.pos[a + 1], L.pos[a + 2]));
    }
    for (const L of Ls) for (let i = 0; i < L.ao.length; i++) {
      if (!L.ao[i]) continue;
      const p: V = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], n: V = [L.nor[i * 3], L.nor[i * 3 + 1], L.nor[i * 3 + 2]];
      const t = norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, t); let hit = 0, tot = 0;
      for (const [dn, dt, db] of [[1, 0, 0], [0.7, 0.7, 0], [0.7, -0.7, 0], [0.7, 0, 0.7], [0.7, 0, -0.7]]) {
        const d = add(add(mul(n, dn), t, dt), b, db);
        for (const s of [1.7, 3]) { const q = add(p, d, s * cell), w = 1 / s; tot += w; if (occ.has(K(q[0], q[1], q[2]))) hit += w; }
      }
      const k = strength * smooth(0.05, 0.75, hit / tot), up = n[1] * 0.5 + 0.5, lit = mix(0.85, 1.12, up * up * (3 - 2 * up));
      for (let c = 0; c < 3; c++) L.col[i * 4 + c] *= mix(1, tint[c] * 0.55, k) * lit;
    }
    return this;
  }

  tris(layer?: string) { let n = 0; for (const [k, l] of this.layers) if (!layer || k === layer) n += l.idx.length / 3; return n; }
  /** Freeze to typed arrays so many instances can be stamped from one sculpt. */
  bake(): Baked {
    const r: Baked = {};
    for (const [k, l] of this.layers) r[k] = { pos: new Float32Array(l.pos), nor: new Float32Array(l.nor), uv: new Float32Array(l.uv), col: new Float32Array(l.col), ji: new Float32Array(l.ji), jw: new Float32Array(l.jw), idx: new Uint32Array(l.idx) };
    return r;
  }
}
export type Baked = Record<string, { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; ji: Float32Array; jw: Float32Array; idx: Uint32Array }>;
export function stamp(scene: Scene, name: string, b: Baked[string]): Mesh {
  const m = new Mesh(name, scene), d = new VertexData();
  d.positions = b.pos; d.normals = b.nor; d.uvs = b.uv; d.colors = b.col; d.matricesIndices = b.ji; d.matricesWeights = b.jw; d.indices = b.idx;
  d.applyToMesh(m); m.numBoneInfluencers = 4; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.hasVertexAlpha = false;
  return m;
}

// ---------- painted atlases ----------
export type Paint = (c: CanvasRenderingContext2D, s: number, r: () => number) => void;
/** 2x2 sheet of painted cells; the matching cell index goes into Clay.cell. */
export function atlas(scene: Scene, name: string, size: number, cells: Paint[], n = 2): Texture {
  return painted(scene, name, size, (c, s) => {
    const k = s / n;
    cells.forEach((p, i) => { c.save(); c.translate((i % n) * k, Math.floor(i / n) * k); c.beginPath(); c.rect(0, 0, k, k); c.clip(); p(c, k, rng(i * 97 + 11)); c.restore(); });
  });
}
/** Normal map from painted heights (mid grey = flat). */
export function atlasBump(scene: Scene, name: string, size: number, cells: Paint[], strength = 1, n = 2): Texture {
  return painted(scene, name, size, (c, s) => {
    const k = s / n; c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
    cells.forEach((p, i) => { c.save(); c.translate((i % n) * k, Math.floor(i / n) * k); c.beginPath(); c.rect(0, 0, k, k); c.clip(); p(c, k, rng(i * 97 + 11)); c.restore(); });
    const img = c.getImageData(0, 0, s, s), d = img.data, h = new Float32Array(s * s); for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255;
    const at = (x: number, y: number) => h[Math.min(s - 1, Math.max(0, y)) * s + Math.min(s - 1, Math.max(0, x))];
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength * 4, ny = (at(x, y + 1) - at(x, y - 1)) * strength * 4, l = 1 / Math.hypot(nx, ny, 1), i = (y * s + x) * 4;
      d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}
