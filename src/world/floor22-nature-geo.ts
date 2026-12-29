import { Mesh, VertexData, type Material, type Scene } from '@babylonjs/core';
import { noise, norm, rng, smooth, type P } from './floor22geo';

/** Mesh builder for the scanned surfaces: shared vertices, smooth normals, and 'splat' instead of colours (see floor22-nature-mat). */
export type S4 = [number, number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export class Nat {
  p: number[] = []; n: number[] = []; s: number[] = []; u: number[] = []; i: number[] = []; private f: { x: number; y: number; z: number; c: number; e: number } | null = null; private tilt: [number, number] = [0, 0];
  /** Local frame: place, turn, and a slight lean. */
  at(x = 0, y = 0, z = 0, ry = 0, lx = 0, lz = 0): this { this.f = { x, y, z, c: Math.cos(ry), e: Math.sin(ry) }; this.tilt = [lx, lz]; return this; }
  private put(p: P, n: P, s: S4, u = 0, v = 0) {
    const f = this.f; let [x, y, z] = p, [a, b, c] = n; if (f) { const [lx, lz] = this.tilt; if (lx || lz) { const X = x + lx * y, Z = z + lz * y; y = y - lx * x - lz * z; x = X; z = Z; const A = a + lx * b, C = c + lz * b; b = b - lx * a - lz * c; a = A; c = C; } [x, z] = [x * f.c + z * f.e + f.x, -x * f.e + z * f.c + f.z]; y += f.y; [a, c] = [a * f.c + c * f.e, -a * f.e + c * f.c]; }
    this.p.push(x, y, z); this.n.push(a, b, c); this.s.push(...s); this.u.push(u, v);
  }
  /** Surface over a grid. The seen side is the one 'out' points to. */
  grid(nu: number, nv: number, f: (u: number, v: number) => P, out: (p: P, u: number, v: number) => P, splat: (p: P, n: P, u: number, v: number) => S4, loop = false): this {
    const g: P[][] = [], b0 = this.p.length / 3; for (let a = 0; a <= nu; a++) { g.push([]); for (let b = 0; b <= nv; b++) g[a].push(f(a / nu, b / nv)); }
    const N: P[][] = g.map((col, a) => col.map((q, b): P => { const L = loop && a === 0 ? nu - 1 : Math.max(0, a - 1), R = loop && a === nu ? 1 : Math.min(nu, a + 1), h = out(q, a / nu, b / nv), c = cross(sub(g[R][b], g[L][b]), sub(g[a][Math.min(nv, b + 1)], g[a][Math.max(0, b - 1)])); if (Math.hypot(...c) < 1e-8) return norm(h); const n = norm(c); return dot(n, h) < 0 ? [-n[0], -n[1], -n[2]] : n; }));
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) this.put(g[a][b], N[a][b], splat(g[a][b], N[a][b], a / nu, b / nv), a / nu, b / nv);
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const k = (x: number, y: number) => b0 + x * (nv + 1) + y, q = [k(a, b), k(a + 1, b), k(a + 1, b + 1), k(a, b + 1)], P4 = [g[a][b], g[a + 1][b], g[a + 1][b + 1], g[a][b + 1]], w = N[a][b], w2 = N[a + 1][b + 1], fl = dot(cross(sub(P4[2], P4[0]), sub(P4[3], P4[1])), [w[0] + w2[0], w[1] + w2[1], w[2] + w2[2]]) < 0; if (fl) this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); else this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
    return this;
  }
  /** Flat card with its own corner normals and texture square. */
  card(q: [P, P, P, P], n: P[], uv: [number, number][]): this { const b = this.p.length / 3; q.forEach((p, k) => this.put(p, n[k], [1, 0, 0, 0], uv[k][0], uv[k][1])); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this; }
  /** Turned stone with a square plan: profile of [half width, height]; round 0 square .. 1 circle. Edges are worn. */
  square(prof: [number, number][], o: { round?: number; seg?: number; seed?: number; wear?: number; ao?: (p: P) => number; lift?: (corner: number, k: number) => number; moss?: number } = {}): this {
    const seg = o.seg ?? 28, e = 2 + 12 * (1 - (o.round ?? 0.15)) ** 3, sd = o.seed ?? 0, w = o.wear ?? 0.012;
    return this.grid(seg, prof.length - 1, (u, v) => { const k = Math.round(v * (prof.length - 1)), g = u * Math.PI * 2 + Math.PI / 4, c = Math.cos(g), s = Math.sin(g), r = Math.pow(Math.abs(c) ** e + Math.abs(s) ** e, -1 / e), h = prof[k][0], cn = smooth(1.02, 1.38, r), x = c * r * h, z = s * r * h, y = prof[k][1] + (o.lift?.(cn, k) ?? 0), j = h > 0.01 ? (noise(x * 7 + sd, y * 7, z * 7 + sd) - 0.5) * w * 2 : 0; return [x * (1 + j / Math.max(h, 0.05)), y + j * 0.6, z * (1 + j / Math.max(h, 0.05))]; },
      (p, _u, v) => { const k = Math.round(v * (prof.length - 1)), a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], dh = b[1] - a[1], dr = b[0] - a[0], l = Math.hypot(p[0], p[2]) || 1; return [p[0] / l * dh + 1e-6, -dr, p[2] / l * dh]; }, (p) => [o.ao?.(p) ?? 1, o.moss ?? 0, 0, sd % 1], true);
  }
  /** Block with worn edges. */
  block(cx: number, y: number, cz: number, w: number, h: number, d: number, o: { seed?: number; ao?: number; moss?: number } = {}): this {
    const sd = o.seed ?? cx * 3.7 + cz * 1.3, j = (p: P): P => { const n = noise(p[0] * 3 + sd, p[1] * 3, p[2] * 3) - 0.5; return [p[0] + n * 0.05, p[1] + n * 0.03, p[2] + n * 0.05]; }, S: S4 = [o.ao ?? 1, o.moss ?? 0, 0, Math.abs(sd * 0.37) % 1], b = Math.min(0.05, w * 0.1, h * 0.2, d * 0.1);
    // One loop round the block, closed above: corners and rims get their own bevel.
    const X = w / 2, Z = d / 2, ring = (q: number): P[] => [[-X + q + b, 0, -Z + q], [X - q - b, 0, -Z + q], [X - q, 0, -Z + q + b], [X - q, 0, Z - q - b], [X - q - b, 0, Z - q], [-X + q + b, 0, Z - q], [-X + q, 0, Z - q - b], [-X + q, 0, -Z + q + b]], rows: [number, number][] = [[0, 0], [0, h * 0.5], [0, h - b], [b * 0.35, h - b * 0.3], [b, h], [Math.min(X, Z) * 0.98, h]];
    return this.grid(8, 5, (u, v) => { const k = Math.round(u * 8) % 8, [q, t] = rows[Math.round(v * 5)], r = ring(Math.min(q, Math.min(X, Z) - b * 1.01))[k]; return j([cx + r[0], y + t, cz + r[2]]); }, (p, _u, v) => v > 0.75 ? [(p[0] - cx) * 0.01, 1, (p[2] - cz) * 0.01] : [(p[0] - cx) / X, v > 0.5 ? 0.7 : 0, (p[2] - cz) / Z], () => S, true);
  }
  /** Squared timber between two points, for the 'wood' surface: worn corners, split ends. */
  timber(a: P, b: P, w: number, h: number, o: { seed?: number; moss?: number; k?: number } = {}): this {
    const ax = norm(sub(b, a)), L = Math.hypot(...sub(b, a)), t = norm(cross(Math.abs(ax[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], ax)), v = cross(ax, t), sd = o.seed ?? a[0] + b[2], nv = Math.max(3, Math.round(L / 0.8)) + 2, c8: [number, number][] = [[-1, -0.8], [-0.8, -1], [0.8, -1], [1, -0.8], [1, 0.8], [0.8, 1], [-0.8, 1], [-1, 0.8]];
    const mid = (e: number): P => [a[0] + ax[0] * L * e, a[1] + ax[1] * L * e, a[2] + ax[2] * L * e], ev = (q: number) => q === 0 || q === nv ? (q ? 1 : 0) : (q - 1) / (nv - 2);
    return this.grid(8, nv, (u, V) => { const q = Math.round(V * nv), k = Math.round(u * 8) % 8, e = ev(q), end = q === 0 || q === nv ? 0.02 : 1, tip = q === 1 || q === nv - 1 ? (noise(k * 3.1 + sd, q) - 0.5) * 0.3 : 0, m = mid(e), j = 1 + (noise(k * 1.7 + sd, q * 1.3) - 0.5) * 0.16, x = c8[k][0] * w / 2 * j * end, y = c8[k][1] * h / 2 * j * end; return [m[0] + t[0] * x + v[0] * y + ax[0] * tip, m[1] + t[1] * x + v[1] * y + ax[1] * tip, m[2] + t[2] * x + v[2] * y + ax[2] * tip]; },
      (p, _u, V) => { const q = Math.round(V * nv), m = mid(ev(q)); return q === 0 ? [-ax[0], -ax[1], -ax[2]] : q === nv ? ax : sub(p, m); }, (_p, _n, u, V) => [u * 2 * (w + h) + sd, ev(Math.round(V * nv)) * L + sd * 0.7, o.moss ?? 0, o.k ?? 1], true);
  }
  build(name: string, mat: Material, scene: Scene): Mesh { const m = new Mesh(name, scene), d = new VertexData(); d.positions = this.p; d.normals = this.n; d.uvs = this.u; d.indices = this.i; d.applyToMesh(m); m.setVerticesData('splat', this.s, false, 4); m.material = mat; m.isPickable = false; return m; }
}

/** Boulder: a hull cut by a handful of planes, then worn. layered pulls it into flat beds, like slate. */
export function boulder(seed: number, o: { nu?: number; nv?: number; sx?: number; sy?: number; sz?: number; soft?: number; layered?: number; rough?: number } = {}): Nat {
  const r = rng(seed), pl: [P, number][] = []; for (let k = 0; k < 15; k++) { const y = 1 - (2 * (k + 0.5)) / 15, g = k * 2.4 + r() * 0.8, q = Math.sqrt(1 - y * y); pl.push([norm([Math.cos(g) * q + (r() - 0.5) * 0.5, y + (r() - 0.5) * 0.4, Math.sin(g) * q + (r() - 0.5) * 0.5]), 0.66 + r() * 0.36]); }
  const e = o.soft ?? 16, nu = o.nu ?? 20, nv = o.nv ?? 13, L = o.layered ?? 0, R = o.rough ?? 0.1, sx = o.sx ?? 1, sy = o.sy ?? 0.72, sz = o.sz ?? 0.9;
  const f = (u: number, v: number): P => { const g = (u % 1) * Math.PI * 2, a = (v - 0.5) * Math.PI, c = Math.cos(a), d: P = [Math.cos(g) * c, Math.sin(a), Math.sin(g) * c]; let s = 0; for (const [n, h] of pl) { const q = dot(n, d) / h; if (q > 0) s += q ** e; } let q = s ** (-1 / e); q *= 1 + (noise(d[0] * 2.4 + seed, d[1] * 2.4, d[2] * 2.4) - 0.5) * R * 2 + (noise(d[0] * 6 + seed, d[1] * 6, d[2] * 6) - 0.5) * R; let y = d[1] * q; if (L) { const b = 5.5, w = (noise(y * b + seed, 3) - 0.5) * L; q *= 1 + w; y += Math.sin(y * b * 6.28) * 0.012; } return [d[0] * q * sx, y * sy, d[2] * q * sz]; };
  return new Nat().grid(nu, nv, f, (p) => p, (p) => [0.35 + 0.65 * smooth(-0.55, 0.15, p[1] / sy), 0, 0, 0], true);
}
