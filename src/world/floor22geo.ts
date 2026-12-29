import {
  BaseTexture, Color3, Material, Matrix, Mesh, Scene, ShaderMaterial, Vector3, VertexData,
} from '@babylonjs/core';
import type { Stage } from '../render/stage';
import { toonLook } from '../render/toon';

/** Geometry kit shared by floors 22 and 75: everything static is baked into a few merged, vertex-coloured meshes. */
export type P = [number, number, number];
export type RGB = [number, number, number];

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Value noise, 0..1. */
export function noise(x: number, y: number, z = 0): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const g = (k: number) => l(l(hash(X, Y, Z + k), hash(X + 1, Y, Z + k), u), l(hash(X, Y + 1, Z + k), hash(X + 1, Y + 1, Z + k), u), v);
  return l(g(0), g(1), w);
}
export const fbm = (x: number, y: number, z = 0) => noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const hex = (h: string, k = 1): RGB => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255 * k, ((n >> 8) & 255) / 255 * k, (n & 255) / 255 * k]; };
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: P): P => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** r: reach in metres, k: strength. ch 0 = magic flame, 1 = warm fire. */
export interface Lamp { x: number; y: number; z: number; r: number; k: number; ch: 0 | 1 }

export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  private torch: Float32Array | null = null;
  col: RGB = [1, 1, 1];
  /** Texture repeats per metre. */
  uv = 0.25;
  private m = Matrix.Identity(); private tv = new Vector3(); private seed = 1;
  /** Local frame for everything added next. */
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1): this {
    this.m = Matrix.Scaling(s, s, s).multiply(Matrix.RotationYawPitchRoll(ry, rx, rz)).multiply(Matrix.Translation(x, y, z)); return this;
  }
  tint(c: RGB | string, k = 1): this { const a = typeof c === 'string' ? hex(c) : c; this.col = [a[0] * k, a[1] * k, a[2] * k]; return this; }
  private rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }
  private vert(p: P, n: P, u: number, v: number, c: RGB) {
    Vector3.TransformCoordinatesFromFloatsToRef(p[0], p[1], p[2], this.m, this.tv); this.p.push(this.tv.x, this.tv.y, this.tv.z);
    Vector3.TransformNormalFromFloatsToRef(n[0], n[1], n[2], this.m, this.tv); this.tv.normalize(); this.n.push(this.tv.x, this.tv.y, this.tv.z);
    this.u.push(u, v); this.c.push(c[0], c[1], c[2], 1);
  }
  /** Convex polygon. The winding is derived from the wanted normal, so callers never think about handedness. */
  face(pts: P[], nor: P | P[], uvs: [number, number][], col?: RGB | RGB[]): this {
    const many = Array.isArray(nor[0]), b = this.p.length / 3;
    const avg: P = many ? (nor as P[]).reduce<P>((a, q) => [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [0, 0, 0]) : (nor as P);
    pts.forEach((q, k) => this.vert(q, many ? (nor as P[])[k] : (nor as P), uvs[k][0], uvs[k][1], col ? (Array.isArray(col[0]) ? (col as RGB[])[k] : (col as RGB)) : this.col));
    for (let k = 1; k < pts.length - 1; k++) {
      const f = dot(cross(sub(pts[k], pts[0]), sub(pts[k + 1], pts[0])), avg) < 0;
      if (f) this.i.push(b, b + k, b + k + 1); else this.i.push(b, b + k + 1, b + k);
    }
    return this;
  }
  /** Flat polygon with its own normal, flipped to agree with hint. */
  flat(pts: P[], hint: P, uvs?: [number, number][], col?: RGB | RGB[]): this {
    let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (dot(n, hint) < 0) n = [-n[0], -n[1], -n[2]];
    return this.face(pts, n, uvs ?? pts.map((q): [number, number] => Math.abs(n[1]) > 0.6 ? [q[0] * this.uv, q[2] * this.uv] : [(Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0]) * this.uv, q[1] * this.uv]), col);
  }
  /** Box centred at cx, cz with its base at y. top scales the upper face; grain runs along the longest side. */
  box(cx: number, y: number, cz: number, w: number, h: number, d: number, o: { top?: number; topD?: number; jitter?: number } = {}): this {
    const t = o.top ?? 1, td = o.topD ?? t, j = o.jitter ?? 0, r = () => (this.rnd() - 0.5) * 2 * j;
    const v: P[] = []; for (const [sy, sx, sz] of [[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]) v.push([cx + sx * w / 2 * (sy ? t : 1) + r(), y + sy * h + r(), cz + sz * d / 2 * (sy ? td : 1) + r()]);
    const ou = this.rnd(), ov = this.rnd(), k = this.uv;
    const f = (a: number, b: number, c: number, e: number, n: P, lu: number, lv: number, shade: number) => {
      const q: [number, number][] = lu > lv ? [[ou, ov], [ou, ov + lu * k], [ou + lv * k, ov + lu * k], [ou + lv * k, ov]] : [[ou, ov], [ou + lu * k, ov], [ou + lu * k, ov + lv * k], [ou, ov + lv * k]];
      this.face([v[a], v[b], v[c], v[e]], n, q, [this.col[0] * shade, this.col[1] * shade, this.col[2] * shade]);
    };
    f(0, 1, 5, 4, [0, 0, -1], w, h, 1); f(2, 3, 7, 6, [0, 0, 1], w, h, 1); f(1, 2, 6, 5, [1, 0, 0], d, h, 1); f(3, 0, 4, 7, [-1, 0, 0], d, h, 1); f(4, 5, 6, 7, [0, 1, 0], w, d, 1.08);
    if (y > 0.3) f(0, 1, 2, 3, [0, -1, 0], w, d, 0.8);
    return this;
  }
  /** Round bar between two points. */
  beam(a: P, b: P, r: number, seg = 6, r2 = r, caps = true): this {
    const ax = norm(sub(b, a)), up: P = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(up, ax)), t = cross(ax, s);
    const L = Math.hypot(...sub(b, a)), ou = this.rnd(), ov = this.rnd(), ring: { d: P; u: number }[] = [];
    for (let k = 0; k <= seg; k++) { const g = k / seg * Math.PI * 2, c = Math.cos(g), e = Math.sin(g); ring.push({ d: [s[0] * c + t[0] * e, s[1] * c + t[1] * e, s[2] * c + t[2] * e], u: ou + k / seg * Math.max(0.25, r * 6.28 * this.uv) }); }
    const at = (o: P, d: P, q: number): P => [o[0] + d[0] * q, o[1] + d[1] * q, o[2] + d[2] * q];
    for (let k = 0; k < seg; k++) { const m = ring[k], q = ring[k + 1]; this.face([at(a, m.d, r), at(a, q.d, r), at(b, q.d, r2), at(b, m.d, r2)], [m.d, q.d, q.d, m.d], [[m.u, ov], [q.u, ov], [q.u, ov + L * this.uv], [m.u, ov + L * this.uv]]); }
    if (caps) { const cap: RGB = [this.col[0] * 1.35, this.col[1] * 1.3, this.col[2] * 1.2], uvs = ring.slice(0, seg).map((_q, k): [number, number] => [0.5 + 0.1 * Math.cos(k / seg * 6.28), 0.5 + 0.1 * Math.sin(k / seg * 6.28)]);
      this.face(ring.slice(0, seg).map((q) => at(a, q.d, r)), [-ax[0], -ax[1], -ax[2]], uvs, cap); this.face(ring.slice(0, seg).map((q) => at(b, q.d, r2)), ax, uvs, cap); }
    return this;
  }
  /** Bent round bar through points, with continuous smooth normals: horns, ropes, roots, ribs. */
  tube(pts: P[], r: number | ((t: number) => number), seg = 5): this {
    const R = typeof r === 'number' ? () => r : r, n = pts.length - 1, fr: { s: P; t: P }[] = []; let s: P = [1, 0, 0], L = 0; const len = [0];
    for (let k = 0; k <= n; k++) { const ax = norm(sub(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)])); if (k === 0) s = norm(cross(Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ax)); const d = dot(s, ax); s = norm([s[0] - ax[0] * d, s[1] - ax[1] * d, s[2] - ax[2] * d]); fr.push({ s, t: cross(ax, s) }); if (k) len.push(L += Math.hypot(...sub(pts[k], pts[k - 1]))); }
    const mid = (p: P): P => { let b = pts[0], m = Infinity; for (let k = 0; k < n; k++) { const d = sub(pts[k + 1], pts[k]), t = clamp(dot(sub(p, pts[k]), d) / (dot(d, d) || 1)), q: P = [pts[k][0] + d[0] * t, pts[k][1] + d[1] * t, pts[k][2] + d[2] * t], e = Math.hypot(...sub(p, q)); if (e < m) { m = e; b = q; } } return b; };
    return this.sheet(seg, n, (u, v) => { const k = Math.round(v * n), g = u * Math.PI * 2, q = R(v), c = Math.cos(g) * q, e = Math.sin(g) * q, f = fr[k]; return [pts[k][0] + f.s[0] * c + f.t[0] * e, pts[k][1] + f.s[1] * c + f.t[1] * e, pts[k][2] + f.s[2] * c + f.t[2] * e]; },
      (p) => sub(p, mid(p)), { loop: true, uv: (u, v) => [u * Math.max(0.25, R(v) * 6.28 * this.uv), len[Math.round(v * n)] * this.uv] });
  }
  /** Parametric surface, u and v in 0..1. out picks the visible side. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => P, out: P | ((p: P) => P), o: { flat?: boolean; uv?: (u: number, v: number, p: P) => [number, number]; col?: (p: P, n: P, u: number, v: number) => RGB; both?: boolean; loop?: boolean; /** Leaves out cells, by index. */ skip?: (a: number, b: number) => boolean } = {}): this {
    const g: P[][] = [], N: P[][] = [], h = typeof out === 'function' ? out : () => out;
    for (let a = 0; a <= nu; a++) { g.push([]); for (let b = 0; b <= nv; b++) g[a].push(f(a / nu, b / nv)); }
    const nAt = (a: number, b: number): P => {
      const du = o.loop ? sub(g[a + 1 > nu ? 1 : a + 1][b], g[a < 1 ? nu - 1 : a - 1][b]) : sub(g[Math.min(nu, a + 1)][b], g[Math.max(0, a - 1)][b]), dv = sub(g[a][Math.min(nv, b + 1)], g[a][Math.max(0, b - 1)]);
      const cr = cross(du, dv), n = norm(cr); if (Math.hypot(...cr) < 1e-7) return norm(h(g[a][b])); return dot(n, h(g[a][b])) < 0 ? [-n[0], -n[1], -n[2]] : n;
    };
    for (let a = 0; a <= nu; a++) { N.push([]); for (let b = 0; b <= nv; b++) N[a].push(nAt(a, b)); }
    const U = o.uv ?? ((_u, _v, p) => [p[0] * this.uv, p[2] * this.uv] as [number, number]), C = o.col ?? (() => this.col);
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      if (o.skip?.(a, b)) continue;
      const ix = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]], q = ix.map(([x, y]) => g[x][y]), uv = ix.map(([x, y]) => U(x / nu, y / nv, g[x][y]));
      const emit = (sg: number) => {
        if (o.flat) for (const t of (a + b) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) {
          const tp = t.map((k) => q[k]); let n = norm(cross(sub(tp[1], tp[0]), sub(tp[2], tp[0]))); if (dot(n, h(tp[0])) * sg < 0) n = [-n[0], -n[1], -n[2]];
          const mid: P = [(tp[0][0] + tp[1][0] + tp[2][0]) / 3, (tp[0][1] + tp[1][1] + tp[2][1]) / 3, (tp[0][2] + tp[1][2] + tp[2][2]) / 3];
          this.face(tp, n, t.map((k) => uv[k]), C(mid, n, a / nu, b / nv));
        } else { const n = ix.map(([x, y]): P => { const w = N[x][y]; return [w[0] * sg, w[1] * sg, w[2] * sg]; }); this.face(q, n, uv, ix.map(([x, y], k) => C(q[k], n[k], x / nu, y / nv))); }
      };
      emit(1); if (o.both) emit(-1);
    }
    return this;
  }
  /** Turned solid: profile of [radius, height]. mod reshapes the radius by angle (flutes, clusters). */
  lathe(x: number, y: number, z: number, prof: [number, number][], seg = 12, o: { mod?: (g: number, k: number) => number; flat?: boolean; col?: (p: P, n: P, u: number, v: number) => RGB } = {}): this {
    const m = o.mod ?? (() => 1), len = prof.reduce((a, q, k) => a + (k ? Math.hypot(q[0] - prof[k - 1][0], q[1] - prof[k - 1][1]) : 0), 0) || 1, R = Math.max(...prof.map((q) => q[0]));
    return this.sheet(seg, prof.length - 1, (u, v) => { const k = Math.round(v * (prof.length - 1)), g = u * Math.PI * 2, r = prof[k][0] * m(g, k); return [x + Math.cos(g) * r, y + prof[k][1], z + Math.sin(g) * r]; },
      (p) => { const dx = p[0] - x, dz = p[2] - z; return Math.hypot(dx, dz) < 0.01 ? [0, p[1] - y > 0 ? 1 : -1, 0] : [dx, 0.001, dz]; },
      { flat: o.flat, uv: (u, v) => [u * Math.max(1, Math.round(R * 6.28 * this.uv)), v * len * this.uv], col: o.col, loop: true });
  }
  /** Weathered boulder: smooth shaded, slightly squared, with moss (or wear) gathering on top. */
  rock(x: number, y: number, z: number, r: number, o: { sx?: number; sy?: number; sz?: number; seed?: number; detail?: number; moss?: RGB; base?: RGB } = {}): this {
    const sd = o.seed ?? this.rnd() * 99, nu = 9 + (o.detail ?? 1) * 6, nv = 5 + (o.detail ?? 1) * 4, base = o.base ?? this.col, moss = o.moss, sq = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), 0.76);
    return this.sheet(nu, nv, (u, v) => {
      const g = (u % 1) * Math.PI * 2, e = (v - 0.5) * Math.PI, c = Math.cos(e), dx = Math.cos(g + sd) * c, dy = Math.sin(e), dz = Math.sin(g + sd) * c;
      const k = noise(dx * 1.5 + sd, dy * 1.5 + sd, dz * 1.5), q = r * (0.7 + 0.42 * k + 0.16 * Math.abs(noise(dx * 3 + sd, dy * 3, dz * 3 + sd) * 2 - 1));
      return [x + sq(dx) * q * (o.sx ?? 1), y + sq(dy) * q * (o.sy ?? 0.8), z + sq(dz) * q * (o.sz ?? 1)];
    }, (p) => [p[0] - x, p[1] - y, p[2] - z], { loop: true, uv: (u, v) => [u * Math.max(1, Math.round(r * 6 * this.uv)), v * r * 3 * this.uv],
      col: (p, n) => { const s = 0.9 + 0.2 * noise(p[0] * 2.3, p[1] * 2.3, p[2] * 2.3), t = moss ? smooth(0.35, 0.8, n[1] + (noise(p[0] * 1.7, p[2] * 1.7) - 0.5) * 0.7) : 0, c = moss ? mix3(base, moss, t) : base; return [c[0] * s, c[1] * s, c[2] * s]; } });
  }
  /** Re-colour every vertex after the fact: contact shading, moss, height tint. */
  shade(f: (p: P, n: P, c: RGB) => RGB): this {
    for (let k = 0; k < this.p.length / 3; k++) { const r = f([this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]], [this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]], [this.c[k * 4], this.c[k * 4 + 1], this.c[k * 4 + 2]]); this.c[k * 4] = r[0]; this.c[k * 4 + 1] = r[1]; this.c[k * 4 + 2] = r[2]; }
    return this;
  }
  /** Bakes lamps into the 'torch' attribute; TorchPlugin colours and flickers them at run time. */
  light(lamps: Lamp[]): this {
    const N = this.p.length / 3, t = (this.torch = new Float32Array(N * 2));
    for (let k = 0; k < N; k++) for (const l of lamps) {
      const dx = l.x - this.p[k * 3], dy = l.y - this.p[k * 3 + 1], dz = l.z - this.p[k * 3 + 2], d = Math.hypot(dx, dy, dz); if (d >= l.r) continue;
      const nl = (dx * this.n[k * 3] + dy * this.n[k * 3 + 1] + dz * this.n[k * 3 + 2]) / (d || 1), a = 1 - d / l.r;
      t[k * 2 + l.ch] += l.k * a * a * (0.25 + 0.75 * Math.max(0, nl));
    }
    return this;
  }
  /** Takes over another part, baked light included. */
  append(o: Geo): this {
    const a = this.p.length / 3, b = o.p.length / 3, t = new Float32Array((a + b) * 2); if (this.torch) t.set(this.torch); if (o.torch) t.set(o.torch, a * 2);
    const put = (to: number[], from: number[], add = 0) => { for (let k = 0; k < from.length; k++) to.push(from[k] + add); }; put(this.p, o.p); put(this.n, o.n); put(this.u, o.u); put(this.c, o.c); put(this.i, o.i, a); this.torch = t; return this;
  }
  get tris() { return this.i.length / 3; }
  build(name: string, mat: Material, scene: Scene): Mesh {
    const m = new Mesh(name, scene), d = new VertexData();
    d.positions = new Float32Array(this.p); d.normals = new Float32Array(this.n); d.uvs = new Float32Array(this.u); d.colors = new Float32Array(this.c); d.indices = new Uint32Array(this.i);
    d.applyToMesh(m); m.setVerticesData('torch', this.torch ?? new Float32Array(this.p.length / 3 * 2), false, 2);
    m.material = mat; m.isPickable = false; return m;
  }
}

/** Owns everything a floor creates, so dispose() cannot miss anything. */
export class Bag {
  private list: { dispose(...a: any[]): void }[] = []; private casters: Mesh[] = [];
  fx: ShaderMaterial[] = [];
  constructor(readonly stage: Stage) {}
  add<T extends { dispose(...a: any[]): void }>(x: T): T { this.list.push(x); return x; }
  /** Static mesh: frozen, optionally casting and receiving shadows. */
  still(m: Mesh, o: { cast?: boolean; receive?: boolean } = {}): Mesh {
    this.list.push(m); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.isPickable = false; m.receiveShadows = o.receive ?? true;
    if (o.cast) this.cast(m);
    return m;
  }
  cast(m: Mesh) { this.stage.shadows.addShadowCaster(m, false); this.casters.push(m); }
  async ready(tex: BaseTexture[]) { await new Promise<void>((d) => BaseTexture.WhenAllReady(tex, () => d())); }
  dispose() {
    this.casters.forEach((m) => this.stage.shadows.removeShadowCaster(m, false));
    for (const x of this.list.reverse()) { if (x instanceof Mesh) x.dispose(false, false); else x.dispose(); }
    this.list = []; this.casters = []; this.fx = [];
  }
}
/** Tunes toonLook for a floor and puts every field back on dispose. Call before anything else touches it. */
export function tuneLook(bag: Bag): typeof toonLook {
  const L = toonLook as Record<string, any>, saved = Object.entries(L).map(([k, v]) => [k, v instanceof Color3 ? v.clone() : v] as const);
  bag.add({ dispose() { for (const [k, v] of saved) { if (v instanceof Color3) L[k].copyFrom(v); else L[k] = v; } } }); return toonLook;
}
