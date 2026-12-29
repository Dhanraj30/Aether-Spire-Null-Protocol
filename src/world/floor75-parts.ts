import type { Circle } from '../core/types';
import { chain, pier, pointed, type Kit75 } from './floor75arch';
import { Geo, hex, lerp, mix3, noise, rng, smooth, type P, type RGB } from './floor22geo';
import { heightAt } from './floor75-land';
import { Cloth } from './floor75-wind';

/** Outdoor kit: the nave's kit plus roofs, plaster, lit windows, bronze and cloth. One set per region of the land. */
export interface Kit extends Kit75 { crag: Geo; roof: Geo; plaster: Geo; win: Geo; bronze: Geo; cloth: Cloth; smoke: { x: number; y: number; z: number; s?: number }[] }
export function newKit(colliders: Circle[]): Kit {
  const g = (uv: number) => { const q = new Geo(); q.uv = uv; return q; };
  return { stone: g(0.17), warm: g(0.25), iron: g(0.25), wood: g(0.5), glass: g(0.25), ember: g(0.25), crag: g(0.2), roof: g(0.3), plaster: g(0.25), win: g(1), bronze: g(0.25), cloth: new Cloth(), smoke: [], flames: [], halos: [], pools: [], lamps: [], colliders };
}
export const COLD = hex('#6f7687'), DARK = hex('#474e5e'), PALE = hex('#8b93a4'), IRON = '#5d6276';
export const weather = (base: RGB, k = 0.32) => (p: P): RGB => { const s = 1 - k / 2 + noise(p[0] * 0.5, p[1] * 0.35, p[2] * 0.5) * k; return [base[0] * s, base[1] * s, base[2] * s]; };
/** Rotates a local offset by yaw. */
export const turn = (ry: number, x: number, z: number): [number, number] => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];

/** A stone post with a bowl of blue fire: the lights that mark the way. */
export function wayLight(k: Kit, x: number, z: number, o: { solid?: boolean; h?: number; fire?: number; warm?: boolean } = {}) {
  const y = heightAt(x, z), h = o.h ?? 1.15, f = o.fire ?? 0.95; k.stone.at(x, y, z, noise(x, z) * 6).tint(COLD, 1.05).lathe(0, -0.3, 0, [[0.36, 0], [0.36, 0.42], [0.3, 0.5], [0.19, 0.6], [0.17, 0.3 + h * 0.86], [0.27, 0.3 + h * 0.96], [0.3, 0.3 + h], [0, 0.31 + h]], 8, { flat: true });
  k.iron.at(x, y + h, z).tint(IRON).lathe(0, 0, 0, [[0.1, 0], [0.24, 0.06], [0.33, 0.2], [0.3, 0.2], [0, 0.1]], 10); k.flames.push({ x, y: y + h + 0.1, z, h: f, w: f * 0.44, warm: o.warm });
  k.halos.push({ x, y: y + h + 0.45, z, s: 1.5 + f, c: o.warm ? [1, 0.55, 0.2] : [1, 1, 1], a: o.warm ? 0.45 : 0.34, kind: o.warm ? 'glow' : 'magic' }); k.lamps.push({ x, y: y + h + 0.8, z, r: 9.5, k: 1.2, ch: o.warm ? 1 : 0 }); if (o.solid !== false) k.colliders.push({ x, z, r: 0.4 });
}
/** Heap of broken masonry: blocks, column drums and dust. Sits on the ground. */
export function rubble(k: Kit, x: number, z: number, n: number, spread: number, size: number, seed: number, solid = false) {
  const r = rng(seed * 97 + 5);
  for (let q = 0; q < n; q++) {
    const g = r() * 6.283, d = Math.sqrt(r()) * spread, X = x + Math.cos(g) * d, Z = z + Math.sin(g) * d, s = size * (0.25 + r() * r() * 1.1) * (1.15 - d / spread * 0.5), y = heightAt(X, Z) + (1 - d / spread) * size * 0.5 * r(), c = mix3(COLD, DARK, r());
    if (r() < 0.16) k.stone.at(X, y + s * 0.35, Z, r() * 6, 1.45 + r() * 0.2, r()).tint(c).lathe(0, -s * 0.6, 0, [[0, 0], [s * 0.42, 0.01], [s * 0.42, s * 1.2], [0, s * 1.21]], 10);
    else (r() < 0.72 ? k.stone : k.crag).at(X, y + s * 0.2, Z, r() * 6, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9).tint(c).box(0, -s * 0.45, 0, s * (0.9 + r() * 0.8), s * (0.55 + r() * 0.4), s * (0.7 + r() * 0.4), { jitter: s * 0.09 });
  }
  if (solid) k.colliders.push({ x, z, r: spread * 0.72 });
}
/** Split, angular rock: a knot of faceted blades round one mass. Local y 0 is the ground. */
export function shard(k: Kit, x: number, y: number, z: number, R: number, seed: number, tall = 1.3) {
  const r = rng(seed * 211 + 9), base = hex('#59627c'), top = hex('#3d545c'), n = 3 + Math.floor(r() * 2);
  for (let q = 0; q < n; q++) { const g = q / n * 6.283 + r(), d = q ? R * (0.45 + r() * 0.3) : 0, s = q ? R * (0.42 + r() * 0.3) : R * 0.8, h = s * tall * (1.0 + r() * 0.8), sd = seed + q * 3.7;
    k.crag.at(x + Math.cos(g) * d, y - 0.6, z + Math.sin(g) * d, r() * 6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4).lathe(0, 0, 0, [[s * 1.05, 0], [s, h * 0.35], [s * 0.86, h * 0.66], [s * 0.5, h * 0.92], [0, h]], 7, { flat: true, mod: (a, i) => 0.72 + 0.55 * noise(Math.cos(a) * 1.6 + sd, Math.sin(a) * 1.6 + i * 0.6 + sd), col: (p, nn) => { const w = 0.72 + noise(p[0] * 1.3 + sd, p[1], p[2] * 1.3) * 0.55, c = mix3(base, top, smooth(0.35, 0.9, nn[1])); return [c[0] * w, c[1] * w, c[2] * w]; } }); }
  k.crag.at();
}
/** Hooded watcher, about 3.5 m tall at s = 1. pose: 0 cups a flame, 1 leans on a sword, 2 kneels in prayer. */
export function watcher(k: Kit, x: number, z: number, ry: number, s = 1, o: { pose?: 0 | 1 | 2; lean?: number; roll?: number; lit?: boolean; plinth?: number; y?: number } = {}) {
  const y0 = o.y ?? heightAt(x, z), pose = o.pose ?? 0, ph = o.plinth ?? 0.9, G = k.crag, stone = mix3(PALE, COLD, noise(x, z)), sd = x * 1.7 + z, col = (p: P): RGB => { const w = 0.72 + noise(p[0] * 1.1 + sd, p[1] * 0.7, p[2] * 1.1) * 0.5, m = smooth(0.45, 0.85, noise(p[0] * 2.3, p[1] * 1.1 + sd, p[2] * 2.3)) * 0.35; return [stone[0] * w * (1 - m), stone[1] * w * (1 - m * 0.6), stone[2] * w * (1 - m * 0.55)]; };
  G.at(x, y0, z, ry).tint(COLD, 0.95); if (ph > 0) G.lathe(0, -0.6, 0, [[1.15 * s, 0], [1.15 * s, 0.78], [1.02 * s, 0.86], [0.95 * s, 0.9], [0.92 * s, 0.5 + ph], [1.04 * s, 0.6 + ph], [0, 0.61 + ph]], 8, { flat: true, col: weather(COLD) });
  const lean = o.lean ?? 0, roll = o.roll ?? 0; G.at(x, y0 + ph, z, ry, lean, roll, s);
  const kneel = pose === 2, H = kneel ? 1.35 : 2.45;
  // Robe: deep folds at the hem that gather toward the shoulders.
  G.sheet(30, 14, (u, v) => { const g = u * 6.28319, c = Math.cos(g), e = Math.sin(g), f = Math.pow(1 - v, 0.7), fold = 1 + (0.055 + 0.075 * f) * Math.sin(g * 9 + Math.sin(v * 5 + sd) * 0.9 + sd) + 0.03 * Math.sin(g * 17 + v * 3), w = (kneel ? lerp(0.86, 0.47, Math.pow(v, 0.8)) : lerp(0.66, 0.45, Math.pow(v, 0.55))) * (1 + 0.16 * Math.pow(1 - v, 6)) * (v > 0.9 ? 1 - (v - 0.9) * 3.4 : 1);
    return [c * w * fold * (kneel ? 0.86 : 1), v * H, e * w * fold * (kneel ? 1.12 : 0.76) + (kneel ? (1 - v) * -0.12 : 0) + v * v * 0.06]; }, (p) => [p[0], 0.05, p[2]], { loop: true, uv: (u, v) => [u * 2, v * 1.2], col });
  const hy = H + 0.3, hz = kneel ? 0.2 : 0.13, bow = kneel ? 0.34 : 0.16;
  // Hood: a shell drawn to a soft peak behind, open over a hollow.
  G.sheet(22, 12, (u, v) => { const g = u * 6.28319, t = v * Math.PI, c = Math.sin(t), X = Math.cos(g) * c, Z = Math.sin(g) * c, Y = -Math.cos(t), front = smooth(0.35, 0.95, Z), peak = smooth(0.2, 1, Y) * 0.16, dn = Y < -0.2 ? 1 + 0.35 * smooth(-0.2, -0.9, Y) : 1; return [X * 0.36 * dn * (1 + 0.02 * Math.sin(g * 11)), hy + Y * 0.42 + peak, hz + Z * 0.37 * dn - peak * 0.5 - front * (0.22 + bow * 0.1) - Y * bow * 0.1 + bow * 0.2]; }, (p) => [p[0], p[1] - hy, p[2] - hz], { loop: true, uv: (u, v) => [u, v], col: (p) => { const c = col(p), f = smooth(0.12, 0.0, Math.hypot(p[0] * 0.9, (p[1] - hy + 0.03) * 0.72)) * 0; return [c[0] * (1 - f), c[1], c[2]]; } });
  { const f: P[] = []; for (let q = 0; q <= 18; q++) { const g = q / 18 * 6.28319; f.push([Math.cos(g) * 0.255, hy - 0.02 + Math.sin(g) * 0.31, hz + 0.245 + bow * 0.2 + Math.sin(g) * 0.05]); } G.tint(stone, 1.12).tube(f, 0.052, 6); G.tint([0.03, 0.035, 0.05]).sheet(12, 3, (u, v) => { const g = u * 6.28319; return [Math.cos(g) * v * 0.25, hy - 0.02 + Math.sin(g) * v * 0.3, hz + 0.21 + bow * 0.2 + Math.sin(g) * v * 0.05 - (1 - v) * 0.04]; }, [0, 0, 1], { loop: true }); }
  // Mantle over the shoulders, then sleeves that meet in front.
  G.sheet(26, 5, (u, v) => { const g = u * 6.28319, w = lerp(0.2, 0.62, Math.pow(v, 0.7)) * (1 + 0.04 * Math.sin(g * 10 + sd)); return [Math.cos(g) * w, H + 0.13 - v * v * 0.62 + 0.03 * Math.sin(g * 5 + sd) * v, Math.sin(g) * w * 0.8 + 0.06]; }, (p) => [p[0], 0.6, p[2]], { loop: true, col });
  const hY = kneel ? 1.02 : pose === 1 ? 1.32 : 1.62, hZ = kneel ? 0.66 : 0.6; for (const d of [-1, 1]) { G.tint(stone, 0.96).tube([[d * 0.4, H - 0.2, 0.05], [d * 0.56, H - 0.52, 0.2], [d * 0.44, hY - 0.02, 0.42], [d * 0.1, hY, hZ]], (t) => 0.14 + t * 0.075 - (t > 0.95 ? 0.06 : 0), 9); G.sheet(5, 4, (u, v) => [d * (0.46 - v * 0.05 - u * 0.3), hY - 0.05 - v * (0.62 - u * 0.2), 0.36 + u * 0.22 + Math.sin(v * 5 + u * 4) * 0.02], [d * 0.6, 0, 0.7], { both: true, col }); }
  const [ox, oz] = turn(ry, 0, (hZ + Math.sin(lean) * hY) * s);
  if (pose === 0) { G.tint(PALE, 1.05).lathe(0, hY, hZ + 0.02, [[0.05, 0], [0.2, 0.06], [0.27, 0.18], [0.23, 0.18], [0, 0.1]], 12); if (o.lit) { const X = x + ox, Y = y0 + ph + (hY + 0.12) * s, Z = z + oz; k.flames.push({ x: X, y: Y, z: Z, h: 0.85 * s, w: 0.36 * s }); k.halos.push({ x: X, y: Y + 0.35, z: Z, s: 2.3, c: [1, 1, 1], a: 0.36, kind: 'magic' }); k.lamps.push({ x: X, y: Y + 0.5, z: Z, r: 9, k: 0.7, ch: 0 }); } }
  if (pose === 1) { G.tint(PALE).box(0, -0.02, hZ + 0.03, 0.13, hY + 0.02, 0.05, { top: 1.1 }).box(0, hY - 0.05, hZ + 0.03, 0.52, 0.09, 0.09).lathe(0, hY + 0.04, hZ + 0.03, [[0.04, 0], [0.035, 0.22], [0.075, 0.28], [0, 0.36]], 8); }
  G.at();
}
/** Free-standing pier for a great arch, optionally broken off. */
export function greatPier(k: Kit, x: number, z: number, h: number, R: number, o: { solid?: boolean; broken?: boolean } = {}) {
  const y = heightAt(x, z) - 0.35; pier(k.stone, x, z, h, R, { y0: y, base: COLD, seg: 24 }); if (o.broken) { k.stone.at(x, y + h, z, x).tint(COLD).lathe(0, 0, 0, [[R * 1.3, 0], [R * 1.1, 0.5], [R * 0.75, 0.9], [R * 0.35, 1.5], [0, 1.6]], 9, { flat: true, mod: (a, q) => 0.75 + 0.5 * noise(Math.cos(a) * 2 + x, Math.sin(a) * 2 + q) }); k.stone.at(); } if (o.solid !== false) k.colliders.push({ x, z, r: R * 1.75 }); return y + h;
}
/** Pointed rib from a to b, springing at height y. Only the stretch between t0 and t1 (-1..1) still stands. */
export function rib(k: Kit, a: [number, number], b: [number, number], y: number, rise: number, r: number, t0 = -1, t1 = 1, tint: RGB = COLD) {
  const n = Math.max(6, Math.round((t1 - t0) * 11)), at = (t: number, dy = 0): P => [lerp(a[0], b[0], (t + 1) / 2), y + rise * pointed(t) + dy, lerp(a[1], b[1], (t + 1) / 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, line = (o: number, dy: number) => Array.from({ length: n + 1 }, (_q, i): P => { const p = at(lerp(t0, t1, i / n), dy); return [p[0] + nx * o, p[1], p[2] + nz * o]; });
  k.stone.at().tint(tint).tube(line(0, 0), r, 8).tint(tint, 1.12).tube(line(r * 0.85, r * 0.42), r * 0.34, 5).tube(line(-r * 0.85, r * 0.42), r * 0.34, 5); 
  for (const [t, d] of [[t0, -1], [t1, 1]] as const) if (Math.abs(t) < 0.99) { const p = at(t); k.stone.at(p[0], p[1], p[2], t * 5, 0.5, 0.4 * d).tint(tint, 0.85).box(0, -r, 0, r * 1.9, r * 2, r * 1.8, { jitter: r * 0.4 }); }
  k.stone.at(); return at;
}
/** One cloister bay between two points, facing local +z. ruin: 0 whole .. 1 stumps. */
export function cloisterBay(k: Kit, a: { x: number; z: number; y: number }, b: { x: number; z: number; y: number }, inward: [number, number], ruin: number, seed: number, gallery = false) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, y = Math.min(a.y, b.y) - 0.1, ry0 = Math.atan2(-(b.z - a.z), b.x - a.x), flip = Math.sin(ry0) * inward[0] + Math.cos(ry0) * inward[1] < 0, ry = flip ? ry0 + Math.PI : ry0, G = k.stone, H = 4.9, sp = 2.45, r = rng(seed * 31 + 7), w = L / 2 - 0.24, off = ruin > 0.75;
  G.at(mx, y, mz, ry).tint(COLD).box(0, -1.6, 0, L, 2.1, 0.62).tint(COLD, 1.15).box(0, 0.5, 0, L, 0.14, 0.78);
  const post = (x: number, top: number) => { G.tint(COLD, 1.05).box(x, 0.62, 0, 0.5, 0.16, 0.74); for (const s of [-1, 1]) G.lathe(x, 0.76, s * 0.2, [[0.17, 0], [0.15, 0.08], [0.115, 0.14], [0.11, top - 0.98], [0.15, top - 0.9], [0.2, top - 0.76]], 8, { col: weather(PALE) }); if (top >= sp) G.tint(COLD, 1.12).box(x, sp, 0, 0.52, 0.18, 0.78, { top: 1.1 }); else G.at(...local(x, top - 0.1), ry, 0.2).tint(DARK).box(0, 0, 0, 0.36, 0.25, 0.6, { jitter: 0.08 }).at(mx, y, mz, ry); };
  const local = (x: number, h: number): [number, number, number] => { const [X, Z] = turn(ry, x, 0); return [mx + X, y + h, mz + Z]; };
  post(-L / 2, off ? 1.0 + r() * 1.1 : sp); if (off) { rubble(k, mx + inward[0] * -0.5, mz + inward[1] * -0.5, 9, 1.5, 0.75, seed); return; }
  const arch = (t0: number, t1: number, x0: number, hw: number, h: number, base: number, R: number, z = 0) => G.tube(Array.from({ length: 11 }, (_q, i): P => { const t = lerp(t0, t1, i / 10); return [x0 + t * hw, base + h * pointed(t), z]; }), R, 6);
  if (ruin > 0.38) { G.tint(COLD); const c = -0.75 + r() * 0.6; arch(-1, c, 0, w, 1.7, sp + 0.18, 0.17); if (r() < 0.6) arch(0.98 - r() * 0.7, 1, 0, w, 1.7, sp + 0.18, 0.17); for (const s of [-1, 1]) G.sheet(5, 3, (u, v) => { const x = -w + u * w * (1 + c) - 0.2, lo = sp + 0.18 + 1.7 * pointed(clamp1(x / w)); return [x, lerp(lo, Math.max(lo, sp + 1.2 + 1.2 * (1 - u) + 0.4 * noise(u * 4 + seed, 1)), v), s * 0.24]; }, [0, 0, s], { uv: (_u, _v, p) => [p[0] * 0.2, p[1] * 0.2], col: weather(COLD) }); rubble(k, mx, mz, 4, 1.1, 0.6, seed); return; }
  // Whole bay: outer order, twin lights and a ring, then the wall above with its cornice.
  G.tint(COLD, 1.08); arch(-1, 1, 0, w, 1.75, sp + 0.18, 0.15, 0.2); arch(-1, 1, 0, w, 1.75, sp + 0.18, 0.15, -0.2); G.tint(PALE).lathe(0, 0.62, 0, [[0.12, 0], [0.075, 0.12], [0.075, sp - 0.65], [0.13, sp - 0.5]], 7); for (const s of [-1, 1]) arch(-1, 1, s * w / 2, w / 2 - 0.05, 0.85, sp + 0.1, 0.07); { const q = 0.33, c: P[] = []; for (let i = 0; i <= 14; i++) { const g = i / 14 * 6.28319; c.push([Math.cos(g) * q, sp + 1.27 + Math.sin(g) * q, 0]); } G.tube(c, 0.065, 5); }
  for (const s of [-1, 1]) G.sheet(14, 3, (u, v) => { const x = lerp(-L / 2, L / 2, u), lo = sp + 0.18 + 1.75 * pointed(clamp1(x / w)); return [x, lerp(lo, H, v), s * 0.26]; }, [0, 0, s], { uv: (_u, _v, p) => [p[0] * 0.17, p[1] * 0.17], col: weather(COLD) });
  G.tint(COLD, 1.15).box(0, H, 0, L + 0.05, 0.2, 0.8).tint(COLD).box(0, H + 0.2, 0, L, 0.34, 0.5); if (seed % 2) G.lathe(-L / 2, H + 0.5, 0, [[0.2, 0], [0.16, 0.25], [0.2, 0.32], [0, 1.0]], 6, { flat: true });
  if (gallery) { const D = -3.1; k.roof.at(mx, y, mz, ry).tint('#3d4660').sheet(3, 4, (u, v) => [lerp(-L / 2 - 0.05, L / 2 + 0.05, u), H + 0.2 + v * 1.5 - (noise(mx + u * 3, v * 3) - 0.5) * 0.12, -0.15 + v * D], [0, 1, 0.3], { uv: (u, v) => [u * L * 0.3, v * 1.1], both: true }); G.tint(DARK).box(0, -1.6, D, L + 0.3, 8.4, 0.5); G.tint(COLD).box(0, 0.4, D + 0.32, L, 0.4, 0.4); }
  G.at();
}
const clamp1 = (t: number) => Math.max(-1, Math.min(1, t));
/** Stone rail between two points. gap leaves broken balusters. */
export function railing75(k: Kit, a: { x: number; z: number; y: number }, b: { x: number; z: number; y: number }, seed: number, ruin = 0) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), ry = Math.atan2(-(b.z - a.z), b.x - a.x), sl = Math.atan2(b.y - a.y, L), r = rng(seed * 17 + 3), G = k.stone, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2, whole = r() >= ruin;
  G.at(a.x, a.y, a.z, ry).tint(COLD, 1.05).box(0, -1.4, 0, 0.56, 2.45, 0.56).tint(COLD, 1.18).box(0, 1.05, 0, 0.7, 0.14, 0.7).lathe(0, 1.19, 0, [[0.2, 0], [0.12, 0.08], [0.24, 0.26], [0.2, 0.42], [0, 0.5]], 8);
  G.at(mx, my, mz, ry, 0, sl).tint(COLD).box(0, -1.4, 0, L, 1.62, 0.48); if (whole) G.tint(COLD, 1.12).box(0, 0.86, 0, L, 0.15, 0.46);
  for (let s = -L / 2 + 0.5; s < L / 2 - 0.3; s += 0.42) if (whole ? r() > 0.06 : r() > 0.62) G.tint(PALE).lathe(s, 0.2, 0, whole ? [[0.1, 0], [0.15, 0.14], [0.08, 0.36], [0.13, 0.54], [0.1, 0.67]] : [[0.1, 0], [0.15, 0.14], [0.08, 0.3 + r() * 0.2], [0, 0.4]], 6);
  G.at(); if (!whole) rubble(k, mx, mz, 6, 1.0, 0.55, seed);
}
/** Dead garden tree: bent limbs hung with long moss that swings in the wind. */
export function deadTree(k: Kit, x: number, z: number, h: number, seed: number, o: { solid?: boolean; pale?: boolean } = {}) {
  const r = rng(seed * 53 + 11), y = heightAt(x, z) - 0.2, tips: P[] = []; k.wood.at().tint('#4a4a58');
  const limb = (p: P, d: P, L: number, R: number, lv: number) => { const pts: P[] = [p]; let q = p, v = d; const n = lv < 2 ? 4 : 3; for (let i = 0; i < n; i++) { v = [v[0] + (r() - 0.5) * 0.75, v[1] + (r() - 0.42) * 0.45 - lv * 0.05, v[2] + (r() - 0.5) * 0.75]; const l = Math.hypot(...v); v = [v[0] / l, v[1] / l, v[2] / l]; q = [q[0] + v[0] * L / n, q[1] + v[1] * L / n, q[2] + v[2] * L / n]; pts.push(q); if (lv > 0) tips.push(q); }
    k.wood.tube(pts, (t) => R * (1 - t * 0.55) * (lv === 0 ? 1 + 0.9 * Math.pow(1 - t, 8) : 1), lv === 0 ? 9 : lv === 1 ? 6 : 4); if (lv < 3) { const c = lv === 0 ? 5 : 3; for (let i = 0; i < c; i++) { const s = pts[Math.min(n, 1 + Math.floor((i + 1) / c * n))], g = r() * 6.283; limb(s, [Math.cos(g) * 0.95 + v[0] * 0.5, 0.35 + r() * 0.5, Math.sin(g) * 0.95 + v[2] * 0.5], L * (0.55 + r() * 0.2), R * 0.46, lv + 1); } } };
  limb([x, y, z], [0.1 * (r() - 0.5), 1, 0.1 * (r() - 0.5)], h * 0.55, h * 0.045, 0);
  const lo = o.pale ? hex('#8fb3cc') : hex('#5c7f8c'), hi = hex('#24353c');
  for (const t of tips) { if (r() < 0.35) continue; const L = Math.min(0.5 + r() * 1.7, t[1] - heightAt(t[0], t[2]) - 1.9), w = 0.05 + r() * 0.1, g = r() * 3.14, dx = Math.cos(g) * w, dz = Math.sin(g) * w; if (L < 0.3) continue; k.cloth.add((G) => { G.at().sheet(1, 5, (u, v) => [t[0] + (u * 2 - 1) * dx * (1 - v * 0.7), t[1] - v * L, t[2] + (u * 2 - 1) * dz * (1 - v * 0.7)], [-dz, 0.2, dx], { both: true, uv: () => [0.5, 0.5], col: (_p, _n, _u, v) => mix3(hi, lo, v) }); }, (p) => (t[1] - p[1]) * 0.9); }
  if (o.solid) k.colliders.push({ x, z, r: h * 0.06 + 0.15 });
}
/** Banner or laundry: a sheet hanging from a -> b, free at the foot. */
export function hang(k: Kit, a: P, b: P, drop: number, c: RGB, o: { sag?: number; taper?: number; wave?: number; edge?: RGB; stiff?: number } = {}) {
  const wv = o.wave ?? 0.05, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (b[2] - a[2]) / l, nz = -(b[0] - a[0]) / l, sag = o.sag ?? 0, top = (u: number) => lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), tp = o.taper ?? 0;
  k.cloth.add((G) => G.at().sheet(5, 6, (u, v) => { const e = Math.sin(u * 9 + v * 2) * wv * (0.4 + v); return [lerp(a[0], b[0], u) + nx * e, top(u) - v * drop * (1 - tp * Math.abs(u * 2 - 1)), lerp(a[2], b[2], u) + nz * e]; }, [nx, 0.1, nz], { both: true, uv: (u, v) => [u * l * 0.4, v * drop * 0.4], col: (_p, _n, u, v) => { const s = 0.86 + 0.2 * Math.sin(u * 9 + v * 2); const q = o.edge && (v > 0.86 || u < 0.09 || u > 0.91) ? o.edge : c; return [q[0] * s, q[1] * s, q[2] * s]; } }), (p) => { const u = clampU(l > 0 ? ((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / (l * l) : 0); return Math.max(0, top(u) - p[1]) * (o.stiff ?? 0.7); });
}
const clampU = (t: number) => Math.max(0, Math.min(1, t));
/** A bell cast in bronze: r at the lip. Local origin at the crown. */
export function bellShape(G: Geo, R: number) {
  const H = R * 1.75, prof: [number, number][] = [[R * 0.93, -H], [R, -H + 0.02], [R * 1.0, -H + R * 0.1], [R * 0.86, -H + R * 0.32], [R * 0.72, -H + R * 0.7], [R * 0.62, -H + R * 1.1], [R * 0.57, -H + R * 1.38], [R * 0.5, -H + R * 1.55], [R * 0.3, -H + R * 1.68], [0, -H + R * 1.72]];
  const c = hex('#8f7f62'), pat = hex('#4f8078'), col = (p: P): RGB => { const n = noise(p[0] * 2.2 + 5, p[1] * 1.6, p[2] * 2.2), m = smooth(0.48, 0.75, n) * 0.75, s = 0.7 + n * 0.5; const q = mix3(c, pat, m); return [q[0] * s, q[1] * s, q[2] * s]; };
  G.lathe(0, 0, 0, prof, 32, { col }); G.sheet(32, 6, (u, v) => { const g = u * 6.28319, y = lerp(-H, -R * 0.3, v), w = R * lerp(0.92, 0.46, Math.pow(v, 0.6)); return [Math.cos(g) * w, y, Math.sin(g) * w]; }, (p) => [-p[0], -0.1, -p[2]], { loop: true, col: () => [0.12, 0.13, 0.15] });
  for (const [y, w] of [[0.36, 0.835], [0.5, 0.79], [1.24, 0.61], [1.32, 0.595]]) { const ring: P[] = []; for (let q = 0; q <= 32; q++) ring.push([Math.cos(q / 32 * 6.28319) * R * w, -H + R * y, Math.sin(q / 32 * 6.28319) * R * w]); G.tint(c, 1.1).tube(ring, R * 0.022, 5); }
  for (let q = 0; q < 10; q++) { const g = q / 10 * 6.28319; G.tint(c, 1.15).lathe(Math.cos(g) * R * 0.7, -H + R * 0.8, Math.sin(g) * R * 0.7, [[0, 0], [R * 0.05, R * 0.06], [R * 0.03, R * 0.22], [0, R * 0.26]], 5); }
  for (const s of [-1, 1]) G.tint(c, 0.9).tube([[s * R * 0.24, -R * 0.06, 0], [s * R * 0.28, R * 0.16, 0], [0, R * 0.28, 0]], R * 0.07, 6);
}
export { chain, pointed };
