import type { Vector3 } from '@babylonjs/core';
import { Geo, V, clamp01, mix, type Rect } from './people-geo';

/**
 * Shapes a sword is made of, in the weapon's own frame: x cutting edge, y thickness, z along the blade, hand at the origin.
 * Every look has one 512 x 256 picture: two long strips (blade, scabbard) and a row of 64-pixel swatches.
 */
export const TEX_W = 512, TEX_H = 256;
export const CELL = {
  blade: { x: 0, y: 0, w: 512, h: 112 }, sheath: { x: 0, y: 116, w: 512, h: 64 },
  metal: { x: 0, y: 184, w: 64, h: 64 }, trim: { x: 64, y: 184, w: 64, h: 64 }, dark: { x: 128, y: 184, w: 64, h: 64 }, glow: { x: 192, y: 184, w: 64, h: 64 },
  gem: { x: 256, y: 184, w: 64, h: 64 }, emblem: { x: 320, y: 184, w: 64, h: 64 }, grip: { x: 384, y: 184, w: 128, h: 64 },
} satisfies Record<string, Rect>;
export type Cell = keyof typeof CELL;
const pad = (r: Rect, p: number): Rect => ({ x: r.x + p, y: r.y + p, w: r.w - p * 2, h: r.h - p * 2 });
export const INNER = Object.fromEntries((Object.keys(CELL) as Cell[]).map((k) => [k, pad(CELL[k], k === 'blade' || k === 'sheath' ? 2 : 6)])) as Record<Cell, Rect>;

export type P2 = [number, number];
export type Keys = P2[];
/** Smooth curve through [t, value] keys that never overshoots; two keys close together make a corner. */
export function mono(k: Keys): (t: number) => number {
  const n = k.length, d = Array.from({ length: n - 1 }, (_, i) => (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  const m = k.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t) => {
    if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1];
    let i = 0; while (t > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], s = (t - k[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * k[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * k[i + 1][1] + (s3 - s2) * h * m[i + 1];
  };
}
export const turn = (s: P2[], a: number, x = 0, z = 0): P2[] => { const c = Math.cos(a), q = Math.sin(a); return s.map(([px, pz]) => [x + px * c - pz * q, z + px * q + pz * c]); };
export const flip = (s: P2[], e: number): P2[] => s.map(([x, z]) => [x * e, z]);
export const diamond = (w: number, h: number): P2[] => [[0, h], [w, 0], [0, -h], [-w, 0]];
export const disc = (r: number, n = 12): P2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; });
export const starShape = (r: number, inner: number, n = 4): P2[] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2, q = i % 2 ? inner : r; return [Math.sin(a) * q, Math.cos(a) * q]; });

export interface BladeShape {
  z0: number; z1: number;
  /** Half width towards the cutting edge and towards the back, by t = 0..1 along the blade. */
  front: Keys; back?: Keys; th: number; n?: number;
  /** Sideways shift of the whole blade, by t. */
  bend?: Keys;
  /** Depth of the middle channel, 0..1 of the thickness. */
  fuller?: number;
  /** Carries writing, which must read the right way round on both faces. */
  script?: boolean;
}
/** The outline of a blade at any z: used for the mesh, and to cut the scabbard to fit. */
export function outline(b: BladeShape) {
  const f = mono(b.front), k = b.back ? mono(b.back) : f, m = b.bend ? mono(b.bend) : () => 0;
  return (z: number): { f: number; b: number } | null => { const t = (z - b.z0) / (b.z1 - b.z0); return t < -1e-6 || t > 1 + 1e-6 ? null : { f: m(clamp01(t)) + f(clamp01(t)), b: m(clamp01(t)) - k(clamp01(t)) }; };
}

const W0 = () => [[0, 1]] as [number, number][];
export class Kit {
  readonly g = new Geo(TEX_W); readonly blades: BladeShape[] = [];
  /** Inside of the scabbard at z, towards the edge and the back. */
  scabbardAt?: { F(z: number): number; K(z: number): number };
  private s(nu: number, nv: number, f: (u: number, v: number) => Vector3, cell: Cell, o: { out?: Vector3; closed?: boolean; uv?: (u: number, v: number, p: Vector3) => P2 } = {}) { this.g.surf(nu, nv, f, { rect: INNER[cell], w: W0, ...o }); }

  /** Ground blade: flat facets with hard edges between them. */
  blade(b: BladeShape, cell: Cell = 'blade') {
    this.blades.push(b);
    const at = outline(b), ts = new Set<number>(); const n = b.n ?? 18; for (let i = 0; i <= n; i++) ts.add(i / n);
    for (const [t] of [...b.front, ...(b.back ?? [])]) ts.add(t);
    const row = [...ts].sort((x, y) => x - y).filter((t, i, a) => !i || t - a[i - 1] > 0.004), N = row.length - 1;
    const prof: [number, number][] = b.fuller ? [[1, 0], [0.72, 0.7], [0.36, 1], [0.27, 1 - b.fuller], [-0.27, 1 - b.fuller], [-0.36, 1], [-0.72, 0.7], [-1, 0]] : [[1, 0], [0.66, 0.72], [0, 1], [-0.66, 0.72], [-1, 0]];
    for (const s of [1, -1]) for (let k = 0; k < prof.length - 1; k++) this.s(1, N, (u, v) => {
      const t = row[Math.round(v * N)], z = mix(b.z0, b.z1, t), o = at(z)!, q = prof[k + u], c = (o.f + o.b) / 2, h = Math.max(0, (o.f - o.b) / 2), thin = Math.min(1, h / (b.th * 1.6));
      return V(c + q[0] * h, s * q[1] * b.th * thin, z);
    }, cell, { out: V(0, s, 0), uv: (u, v) => [row[Math.round(v * N)], 0.5 - 0.5 * mix(prof[k][0], prof[k + 1][0], u) * (b.script ? s : 1)] });
  }
  /** Flat bevelled piece with this outline [x, z], seen from both sides. Outlines must be visible from their middle. `y` lifts it, `lean` tips it by x. */
  slab(shape: P2[], th: number, cell: Cell, o: { y?: number; face?: boolean; inset?: number; cap?: Cell; both?: boolean; lean?: number } = {}) {
    const n = shape.length, cx = shape.reduce((a, p) => a + p[0], 0) / n, cz = shape.reduce((a, p) => a + p[1], 0) / n, k = o.inset ?? 0.74, y0 = o.y ?? 0;
    const xs = shape.map((p) => p[0]), zs = shape.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const at = (u: number, r: number, y: number) => { const [x, z] = shape[Math.round(u * n) % n], px = cx + (x - cx) * r; return V(px, y + (o.lean ?? 0) * px, cz + (z - cz) * r); };
    const box = o.face ? (_u: number, _v: number, p: Vector3): P2 => [(p.x - x0) / (x1 - x0), 1 - (p.z - z0) / (z1 - z0)] : null;
    // With a lift, the piece is mirrored onto both faces of the sword.
    for (const m of y0 && o.both !== false ? [1, -1] : [1]) for (const s of y0 ? [m] : [1, -1]) {
      const base = m * y0, top = base + s * th;
      // From the rim inwards: Geo finds the outside from the first row, which must not be a point.
      this.s(n, 1, (u, v) => at(u, (1 - v) * k, top), o.cap ?? cell, { closed: true, out: V(0, s, 0), uv: box ?? ((u, v) => [u, 0.55 - v * 0.55]) });
      this.s(n, 1, (u, v) => at(u, mix(k, 1, v), mix(top, base, v)), cell, { closed: true, uv: box ?? ((u, v) => [u, 0.55 + v * 0.45]) });
    }
  }
  /** Tapered rod along points [x, z, radius, y?]: horns, vines, hooks, bows. */
  sweep(pts: [number, number, number, number?][], cell: Cell, o: { flat?: number; sides?: number; n?: number } = {}) {
    const m = pts.length - 1, ks = (j: number) => mono(pts.map((p, i) => [i / m, p[j] ?? 0])), X = ks(0), Z = ks(1), R = ks(2), Y = ks(3), fl = o.flat ?? 1;
    this.s(o.sides ?? 6, o.n ?? m * 3, (u, v) => {
      const d = 0.02, tx = X(Math.min(1, v + d)) - X(Math.max(0, v - d)), tz = Z(Math.min(1, v + d)) - Z(Math.max(0, v - d)), l = Math.hypot(tx, tz) || 1, a = u * Math.PI * 2, r = R(v);
      return V(X(v) + (Math.cos(a) * r * tz) / l, Y(v) + Math.sin(a) * r * fl, Z(v) - (Math.cos(a) * r * tx) / l);
    }, cell, { closed: true, uv: (u, v) => [v, u] });
  }
  /** Turned round the blade's axis: [z, x radius, y radius?]. */
  lathe(p: [number, number, number?][], cell: Cell, o: { sides?: number; x?: number; y?: number; n?: number } = {}) {
    const m = p.length - 1, N = o.n ?? m, zf = mono(p.map((q, i) => [i / m, q[0]])), rx = mono(p.map((q, i) => [i / m, q[1]])), ry = mono(p.map((q, i) => [i / m, q[2] ?? q[1]]));
    this.s(o.sides ?? 10, N, (u, v) => { const a = u * Math.PI * 2; return V((o.x ?? 0) + Math.cos(a) * rx(v), (o.y ?? 0) + Math.sin(a) * ry(v), zf(v)); }, cell, { closed: true, uv: (u, v) => [v, u] });
  }
  ring(x: number, z: number, R: number, r: number, cell: Cell, o: { from?: number; to?: number; n?: number; sides?: number; flat?: number } = {}) {
    const a0 = o.from ?? 0, a1 = o.to ?? Math.PI * 2;
    this.s(o.sides ?? 5, o.n ?? 16, (u, v) => { const a = mix(a0, a1, v), c = u * Math.PI * 2, q = R + Math.cos(c) * r; return V(x + Math.sin(a) * q, Math.sin(c) * r * (o.flat ?? 1), z + Math.cos(a) * q); }, cell, { closed: true, uv: (u, v) => [v, u] });
  }
  /** Scabbard cut to these blades: wide enough at every point for all of the blade that has to pass it. */
  scabbard(seat: number, o: { lv: number; round: number }) {
    const lines = this.blades.map(outline), tip = Math.max(...this.blades.map((b) => b.z1)), end = tip + 0.03, N = 22, th = Math.max(...this.blades.map((b) => b.th)) + 0.0055;
    let f = 0, b = 0; const row: { z: number; f: number; b: number }[] = [];
    for (let i = N; i >= 0; i--) { const z = mix(seat, tip, i / N); for (let j = 4; j >= 0; j--) for (const l of lines) { const q = l(mix(seat, tip, (i - j / 4) / N)); if (q) { f = Math.max(f, q.f); b = Math.min(b, q.b); } } row.unshift({ z, f: f + 0.005, b: b - 0.005 }); }
    const F = mono(row.map((r) => [r.z, r.f])), K = mono(row.map((r) => [r.z, r.b])), e = 2 / o.round, pw = (x: number) => Math.sign(x) * Math.abs(x) ** e;
    const shell = (za: number, zb: number, fat: number, cell: Cell, n: number, close = false, sides = 10) => this.s(sides, n, (u, v) => {
      const z = mix(za, zb, v), q = close ? Math.sqrt(Math.max(0, 1 - Math.max(0, (z - (zb - 0.05)) / 0.05) ** 2)) : 1, a = u * Math.PI * 2, x0 = F(Math.min(z, tip)), x1 = K(Math.min(z, tip)), c = (x0 + x1) / 2, h = ((x0 - x1) / 2 + fat) * q;
      return V(c + pw(Math.cos(a)) * h, pw(Math.sin(a)) * (th + fat) * Math.max(0.12, q), z);
    }, cell, { closed: true, uv: cell === 'sheath' ? (u, v) => [v, Math.abs(1 - u * 2)] : (u, v) => [v, u] });
    const lip = (za: number, zb: number, cell: Cell) => { shell(za, zb, 0.0045, cell, 1); for (const [z, s] of [[za, -1], [zb, 1]] as const) this.s(10, 1, (u, v) => { const a = u * Math.PI * 2, x0 = F(z), x1 = K(z), q = v * 0.0045; return V((x0 + x1) / 2 + pw(Math.cos(a)) * ((x0 - x1) / 2 + q), pw(Math.sin(a)) * (th + q), z); }, cell, { closed: true, out: V(0, 0, s) }); };
    shell(seat, end - 0.03, 0, 'sheath', 9);
    lip(seat - 0.004, seat + 0.05, 'metal'); shell(end - 0.14, end, 0.0035, 'metal', 6, true);
    // The dark inside, seen while the sword is out.
    this.s(10, 1, (u, v) => { const a = u * Math.PI * 2, x0 = F(seat), x1 = K(seat); return V((x0 + x1) / 2 + pw(Math.cos(a)) * ((x0 - x1) / 2) * (1 - v), pw(Math.sin(a)) * th * (1 - v), seat + 0.004); }, 'dark', { closed: true, out: V(0, 0, -1) });
    if (o.lv >= 2) lip(end - 0.165, end - 0.15, 'trim');
    if (o.lv >= 1) lip(seat + 0.058, seat + 0.068, 'trim');
    this.scabbardAt = { F, K };
  }
}
