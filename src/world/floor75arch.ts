import { Geo, hex, lerp, mix3, noise, type Lamp, type P, type RGB } from './floor22geo';
import type { FlameSpot, Puff } from './flame';
import type { Circle } from '../core/types';

/** Gothic parts, each appended to a merged Geo. */
export interface Kit75 { stone: Geo; warm: Geo; iron: Geo; wood: Geo; glass: Geo; ember: Geo; flames: FlameSpot[]; halos: Puff[]; pools: Puff[]; lamps: Lamp[]; colliders: Circle[] }

/** Pointed-arch profile: 1 at the crown (t = 0), 0 at the springing (t = 1). */
export const pointed = (t: number) => { const e = 0.6, q = Math.min(1, Math.abs(t)); return Math.sqrt(Math.max(0, (1 + e) ** 2 - (q + e) ** 2) / (1 + 2 * e)); };
const STONE = hex('#747a88'), DARKS = hex('#4a505f');
const weather = (base: RGB) => (p: P): RGB => { const s = 0.84 + noise(p[0] * 0.5, p[1] * 0.35, p[2] * 0.5) * 0.32; return [base[0] * s, base[1] * s, base[2] * s]; };

/** Clustered pier: square plinth, moulded base, eight engaged shafts, bell capital. Springs at height h. */
export function pier(g: Geo, x: number, z: number, h: number, R: number, o: { y0?: number; base?: RGB; seg?: number } = {}) {
  const y0 = o.y0 ?? 0, base = o.base ?? STONE, q = R * 1.42;
  g.at(x, y0, z).tint([base[0] * 0.92, base[1] * 0.92, base[2] * 0.95]); for (const [w, y, d] of [[2.35, 0, 0.42], [2.1, 0.42, 0.34]] as const) g.lathe(0, y, 0, [[R * w * 0.7, 0], [R * w * 0.7, d * 0.82], [R * w * 0.66, d], [R * 0.9, d]], 8, { flat: true, col: weather(base) });
  g.lathe(0, 0.76, 0, [[q, 0], [q * 1.03, 0.1], [q * 0.98, 0.2], [q * 0.86, 0.25], [q * 0.86, 0.33], [q * 0.93, 0.4], [q * 0.88, 0.5], [q * 0.8, 0.56]], 32, { col: weather(base) });
  const prof: [number, number][] = [], n = Math.max(6, Math.round((h - 3) / 1.5)); for (let k = 0; k <= n; k++) prof.push([R, lerp(1.25, h - 1.5, k / n)]);
  g.lathe(0, 0, 0, prof, o.seg ?? 40, { mod: (a) => 0.78 + 0.3 * Math.pow(Math.abs(Math.cos(a * 4)), 0.7), col: weather(base) });
  const mid = 1.25 + (h - 2.75) * 0.5; g.lathe(0, mid, 0, [[R * 1.02, 0], [R * 1.16, 0.06], [R * 1.18, 0.16], [R * 1.02, 0.24]], 24, { col: weather(base) });
  g.lathe(0, h - 1.55, 0, [[R * 1.02, 0], [R * 1.14, 0.07], [R * 1.02, 0.16], [R * 1.04, 0.4], [R * 1.22, 0.8], [R * 1.55, 1.12], [R * 1.58, 1.24], [R * 1.5, 1.3], [R * 1.66, 1.4], [R * 1.66, 1.55], [0, 1.6]], 24, { mod: (a, k) => k > 2 && k < 6 ? 1 + 0.07 * Math.cos(a * 8) : 1, col: weather(mix3(base, [1, 1, 1], 0.08)) });
}
/** One groin-vaulted bay: webs plus transverse, diagonal and ridge ribs. */
export function bay(g: Geo, W: number, z0: number, z1: number, h: number, rise: number, rib: number, x0 = 0, base: RGB = DARKS) {
  const B = (z1 - z0) / 2, zc = (z0 + z1) / 2, at = (x: number, z: number) => h + rise * Math.max(pointed(x / W), pointed((z - zc) / B)); g.at();
  g.sheet(18, 10, (u, v) => { const x = lerp(-W, W, u), z = lerp(z0, z1, v); return [x0 + x, at(x, z), z]; }, [0, -1, 0], { uv: (_u, _v, p) => [p[0] * 0.22, p[2] * 0.22], col: weather(base) });
  const L: RGB = [base[0] * 1.3, base[1] * 1.3, base[2] * 1.28]; g.tint(L); const N = 14, cross = (z: number, r: number) => { const p: P[] = []; for (let k = 0; k <= N; k++) { const x = lerp(-W, W, k / N); p.push([x0 + x, h + rise * pointed(x / W) - r * 0.5, z]); } g.tube(p, r, 6); };
  cross(z0, rib * 1.35); for (const s of [-1, 1]) { const p: P[] = []; for (let k = 0; k <= N; k++) { const t = lerp(-1, 1, k / N); p.push([x0 + t * W, h + rise * pointed(t) - rib * 0.4, zc + s * t * B]); } g.tube(p, rib, 6); }
  g.tube([[x0, h + rise - rib * 0.3, z0], [x0, h + rise - rib * 0.3, z1]], rib * 0.8, 6).lathe(x0, h + rise - rib * 2.6, zc, [[0, 0], [rib * 1.7, rib * 0.5], [rib * 2.4, rib * 1.5], [rib * 2, rib * 2.6]], 10);
}
/** Wall in a vertical plane from a to b (xz), between two height functions of the distance along it. */
export function wall(g: Geo, a: [number, number], b: [number, number], lo: (s: number) => number, hi: (s: number) => number, face: P, o: { nu?: number; nv?: number; base?: RGB; both?: boolean } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), base = o.base ?? STONE; g.at().sheet(o.nu ?? Math.ceil(L / 1.4), o.nv ?? 12, (u, v) => [lerp(a[0], b[0], u), lerp(lo(u * L), Math.max(lo(u * L), hi(u * L)), v), lerp(a[1], b[1], u)], face, { uv: (u, _v, p) => [u * L * 0.15, p[1] * 0.15], col: weather(base), both: o.both });
}
/** Lancet window with a moulded frame. c = centre of the sill, n = inward normal (xz). */
export function lancet(k: Kit75, g: Geo, x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, base: RGB = STONE) {
  const tx = nz, tz = -nx, o = 0.07, pt = (s: number, yy: number, d: number): P => [x + tx * s + nx * d, y + yy, z + tz * s + nz * d];
  k.glass.at().face([pt(-w / 2, 0, o), pt(w / 2, 0, o), pt(w / 2, h, o), pt(-w / 2, h, o)], [nx, 0, nz], [[0.01, 0.01], [0.99, 0.01], [0.99, 0.99], [0.01, 0.99]], [1, 1, 1]);
  const sp = h * 0.67, fr: P[] = [pt(-w / 2, -0.1, 0.12), pt(-w / 2, sp * 0.5, 0.12)]; for (let q = 0; q <= 12; q++) { const t = lerp(-1, 1, q / 12); fr.push(pt(t * w / 2, sp + (h - sp) * pointed(t), 0.12)); } fr.push(pt(w / 2, sp * 0.5, 0.12), pt(w / 2, -0.1, 0.12));
  g.at().tint([base[0] * 1.12, base[1] * 1.12, base[2] * 1.12]).tube(fr, 0.17, 6); const ry = Math.atan2(nx, nz); g.at(x + nx * 0.2, y - 0.42, z + nz * 0.2, ry).box(0, 0, 0, w + 0.7, 0.32, 0.55, { top: 0.96 }).box(0, -0.2, -0.05, w + 0.4, 0.2, 0.35); g.at();
}
/** Iron wall sconce with a caged cup. (nx, nz) points away from the wall. */
export function sconce(k: Kit75, x: number, y: number, z: number, nx: number, nz: number, h = 1.35, warm = false, lamp = 11) {
  const I = k.iron.at(x, y, z, Math.atan2(nx, nz)).tint('#6f7488'); I.box(0, -0.75, 0.04, 0.26, 1.2, 0.09).tube([[0, -0.6, 0.08], [0, -0.5, 0.32], [0, -0.28, 0.5], [0, -0.08, 0.55]], 0.05, 6).tube([[0, 0.25, 0.08], [0, 0.15, 0.3], [0, -0.02, 0.42]], 0.035, 5);
  I.lathe(0, -0.1, 0.55, [[0.04, 0], [0.16, 0.05], [0.24, 0.18], [0.27, 0.3], [0.22, 0.3], [0.1, 0.2]], 10); for (let q = 0; q < 6; q++) { const g = q / 6 * 6.283, c = Math.cos(g), s = Math.sin(g); I.tube([[c * 0.25, 0.18, 0.55 + s * 0.25], [c * 0.34, 0.42, 0.55 + s * 0.34], [c * 0.24, 0.72, 0.55 + s * 0.24]], (t) => 0.024 * (1 - t * 0.7), 4); }
  const fx = x + nx * 0.55, fz = z + nz * 0.55; k.flames.push({ x: fx, y: y + 0.12, z: fz, h, w: h * 0.42, warm }); k.halos.push(warm ? { x: fx, y: y + 0.6, z: fz, s: 2.2, c: [1, 0.55, 0.2], a: 0.5 } : { x: fx, y: y + 0.65, z: fz, s: 1.5 + h, c: [1, 1, 1], a: 0.34, kind: 'magic' }); k.lamps.push({ x: fx + nx * 0.35, y: y + 0.6, z: fz + nz * 0.35, r: lamp, k: warm ? 1.7 : 1.15, ch: warm ? 1 : 0 });
  k.pools.push(warm ? { x: fx + nx * 0.5, y: 0.03, z: fz + nz * 0.5, s: 3.2, c: [1, 0.5, 0.18], a: 0.22 } : { x: fx + nx * 0.6, y: 0.03, z: fz + nz * 0.6, s: 4, c: [1, 1, 1], a: 0.10, kind: 'magic' });
}
/** Hanging chain of alternating links. */
export function chain(g: Geo, a: P, b: P, r = 0.13, sag = 0) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / (r * 2.7))); g.at().tint('#4c5064'); let p = a;
  for (let q = 1; q <= n; q++) { const t = q / n, e: P = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)], ox = q % 2 ? r * 0.55 : 0, oz = q % 2 ? 0 : r * 0.55; for (const s of [-1, 1]) g.beam([p[0] + ox * s, p[1] + r * 0.4, p[2] + oz * s], [e[0] + ox * s, e[1] - r * 0.4, e[2] + oz * s], r * 0.28, 4, r * 0.28, false); p = e; }
}
/** Cluster of melted candles; each flame joins the shared flame draw. */
export function candles(k: Kit75, x: number, y: number, z: number, n: number, spread: number, seed: number, lamp = 0) {
  for (let q = 0; q < n; q++) { const a = q * 2.4 + seed, d = spread * Math.sqrt((q + 0.4) / n), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, h = 0.12 + ((q * 7 + seed * 3) % 5) * 0.065; k.warm.at(cx, y, cz).tint('#f1e2c4').lathe(0, 0, 0, [[0.075, 0], [0.05, 0.03], [0.045, h], [0, h + 0.005]], 7); k.flames.push({ x: cx, y: y + h, z: cz, h: 0.27, w: 0.1, warm: true }); }
  k.halos.push({ x, y: y + 0.35, z, s: 0.8 + spread * 1.6, c: [1, 0.55, 0.2], a: 0.55 }); if (lamp) k.lamps.push({ x, y: y + 0.9, z, r: lamp, k: 0.9, ch: 1 });
}
export function pew(k: Kit75, x: number, y: number, z: number, ry: number, rx = 0, rz = 0, w = 3.2) {
  const W = k.wood.at(x, y, z, ry, rx, rz).tint('#7a5f5c').box(0, 0.42, 0, w, 0.07, 0.48); W.tint('#6b524f').box(0, 0.5, -0.24, w, 0.6, 0.06).tint('#846864').box(0, 1.08, -0.25, w + 0.06, 0.08, 0.12); for (const s of [-1, 1]) W.tint('#6b524f').box(s * w / 2, 0, -0.02, 0.09, 0.86, 0.56, { topD: 0.8 }).lathe(s * w / 2, 0.86, -0.02, [[0.09, 0], [0.12, 0.08], [0, 0.2]], 7);
}
