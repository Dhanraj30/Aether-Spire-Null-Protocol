import type { Material, Mesh, Scene } from '@babylonjs/core';
import { Matrix } from '@babylonjs/core';
import { hex, Kit, mix, mul, rng, Stamp, type P3, type RGB } from './floor1-geo';
import { C, type Dresser, ivy, leaves, sack } from './floor1-props';

const TAU = Math.PI * 2;

/** Climbing plant on a house front: stems from the ground, foliage that thickens under the eaves. Frame: wall at z = 0, +z out. */
export function climber(d: Dresser, x: number, dir: number, h0: number, top: number, jetty: number, bloom?: RGB) {
  const k = d.k, R = d.R, at = (t: number): P3 => { const y = t * top; return [x + dir * (Math.pow(t, 2.2) * 1.5 + Math.sin(t * 9) * 0.1), y, (y > h0 - 0.1 ? jetty : 0) + 0.09]; };
  for (const o of [0, 0.09]) for (let i = 0; i < 8; i++) { const a = at(i / 8), b = at((i + 1) / 8); a[0] += o * Math.sin(i); b[0] += o * Math.sin(i + 1); k.rod('wood', a, b, 0.028 * (1 - i * 0.08), 5, { color: hex('#7d6048'), ink: 0 }); }
  const n = Math.round(top * 4.2); for (let i = 0; i < n; i++) { const t = 0.12 + 0.88 * (i / n), p = at(t), r = 0.2 + t * 0.2 + R() * 0.1, x1 = p[0] + (R() - 0.5) * (0.3 + t * 1.1); leaves(k, R, x1, p[1], p[2] + 0.02, r, 9, mix(C.leaf, hex('#7fa35a'), R()), 'leaf', 0.72, 0.1); if (bloom && R() < 0.5) leaves(k, R, x1, p[1] + 0.03, p[2] + 0.07, r * 0.9, 5, bloom, 'bloom', 0.6, 0.1); }
  for (let i = 0; i < 4; i++) ivy(k, x + dir * (0.3 + i * 0.42), top + 0.15 - R() * 0.2, jetty + 0.06, 0.55, 0.7 + R() * 0.6, mul(C.leaf, 0.9 + R() * 0.15));
}
/** Stone-edged flower bed against a wall. */
export function bed(d: Dresser, x: number, w: number, cols: RGB[]) {
  const k = d.k, R = d.R, n = Math.round(w / 0.34); k.box('paint', x, 0, 0.32, w, 0.13, 0.5, { color: hex('#6b4c3c'), ink: 0 });
  for (let i = 0; i <= n; i++) k.box('stone', x - w / 2 + (i / n) * w, -0.03, 0.6 + (R() - 0.5) * 0.04, w / n * 0.94, 0.17 + R() * 0.07, 0.15, { color: mul(C.stone, 0.86 + R() * 0.16), ry: (R() - 0.5) * 0.25, ao: 0.6, ink: 0.004 });
  for (let i = 0; i < n * 1.3; i++) { const px = x + (R() - 0.5) * (w - 0.3), pz = 0.2 + R() * 0.28, s = 0.17 + R() * 0.12; leaves(k, R, px, 0.2 + s * 0.4, pz, s, 7, C.leaf, 'leaf', 0.95, 0.12); leaves(k, R, px, 0.27 + s * 0.8, pz + 0.03, s * 0.95, 6, cols[(R() * cols.length) | 0], 'bloom', 0.8, 0.14); }
}
/** Pennants on a sagging line between two points. */
export function bunting(d: Dresser, a: P3, b: P3, sag: number, cols: RGB[]) {
  const k = d.k, L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.62), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), p = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < 14; i++) k.rod('wood', p(i / 14), p((i + 1) / 14), 0.011, 4, { color: C.cream, ink: 0 });
  for (let i = 0; i < n; i++) { const q = p((i + 0.5) / n), c = cols[i % cols.length]; k.at(q[0], q[1], q[2], yaw, () => { for (const e of [-1, 1]) k.surf('cloth', 2, 3, (u, v) => [(u - 0.5) * 0.36 * (1 - v * 0.96), -v * 0.44, e * 0.005], { side: [0, 0, e], ink: 0, tint: (_u, v) => [...mul(c, 0.94 + v * 0.08), v * 0.7] }); }); }
}
/** Two-wheeled cart with a load of hay, resting on its shafts; +z is forward. */
export function hayCart(d: Dresser, x: number, z: number, yaw: number) {
  const k = d.k, R = d.R; k.at(x, 0, z, yaw, () => {
    k.box('plank', 0, 0.62, 0, 1.25, 0.09, 2.1, { color: C.woodL }); for (const s of [-1, 1]) { k.box('plank', s * 0.66, 0.68, 0, 0.06, 0.42, 2.1, { color: C.woodL, rz: s * -0.16 }); k.rod('wood', [s * 0.5, 0.64, 1], [s * 0.38, 0.12, 2.7], 0.045, 6, { color: C.wood }); }
    k.rod('wood', [-0.86, 0.52, -0.1], [0.86, 0.52, -0.1], 0.05, 6, { color: C.wood });
    for (const s of [-1, 1]) { const wx = s * 0.8, n = 18; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; k.rod('wood', [wx, 0.52 + Math.sin(a) * 0.5, -0.1 + Math.cos(a) * 0.5], [wx, 0.52 + Math.sin(b) * 0.5, -0.1 + Math.cos(b) * 0.5], 0.05, 6, { color: C.wood, ink: 0 }); if (i % 3 === 0) k.rod('wood', [wx, 0.52, -0.1], [wx, 0.52 + Math.sin(a) * 0.48, -0.1 + Math.cos(a) * 0.48], 0.026, 5, { color: C.woodL, ink: 0 }); } k.ball('steel', wx + s * 0.05, 0.52, -0.1, 0.09, 0.09, 0.09, 8, { color: C.iron, ink: 0 }); }
    k.ball('grass', 0, 0.95, -0.1, 0.72, 0.52, 1.0, 14, { ink: 0, tint: (_u, v) => mul(hex('#f4d47c'), 0.62 + v * 0.5) }, (p) => 1 + Math.sin(p[0] * 9) * Math.cos(p[2] * 8) * 0.05);
    for (let i = 0; i < 90; i++) { const a = R() * TAU, e = R() * 1.3, r: P3 = [Math.sin(a) * Math.cos(e) * 0.72, 0.95 + Math.sin(e) * 0.52, -0.1 + Math.cos(a) * Math.cos(e)], q: P3 = [r[0] + (R() - 0.5) * 0.4, r[1] + (R() - 0.35) * 0.22, r[2] + (R() - 0.5) * 0.4]; k.rod('paint', r, q, 0.009, 3, { color: mul(hex('#f6d987'), 0.8 + R() * 0.35), ink: 0 }); }
    k.rod('wood', [0.2, 1.1, 0.2], [0.85, 2, 0.75], 0.022, 5, { color: C.woodL, ink: 0 }); d.contact(0, 0.1, 2.3, 3.2, 0, 0.75); d.solid(0, -0.5, 0.8); d.solid(0, 0.5, 0.8);
  });
}
export function bench(d: Dresser, x: number, z: number, yaw: number) { const k = d.k; k.at(x, 0, z, yaw, () => { k.box('plank', 0, 0.42, 0, 1.6, 0.08, 0.42, { color: C.woodL }); for (const s of [-1, 1]) { k.box('wood', s * 0.62, 0, 0, 0.1, 0.43, 0.38, { color: C.wood }); k.box('wood', s * 0.62, 0.45, -0.19, 0.08, 0.48, 0.07, { color: C.wood, ink: 0 }); } for (const y of [0.62, 0.8]) k.box('plank', 0, y, -0.18, 1.6, 0.12, 0.05, { color: C.woodL }); d.contact(0, 0, 2, 0.9, 0, 0.6); d.solid(-0.4, 0, 0.36); d.solid(0.4, 0, 0.36); }); }

/** Everything loose in the square. Called inside the village frame. */
export function dressSquare(d: Dresser, ring: (deg: number, r: number) => [number, number]) {
  const cols = ['#e0705c', '#f2c25e', '#5f9fb4', '#f6e6c8', '#8a78b8'].map(hex), P = (deg: number, r: number, y: number): P3 => { const [x, z] = ring(deg, r); return [x, y, z]; };
  bunting(d, P(346, 11.3, 5.1), P(222, 11.5, 5.0), 1.0, cols); bunting(d, P(284, 11.3, 5.0), P(58, 11.3, 5.1), 1.15, cols); bunting(d, P(346, 11.3, 5.0), P(58, 11.3, 5.0), 0.7, cols);
  hayCart(d, -9.4, 6.9, 2.3); bench(d, 8.9, 0.4, -Math.PI / 2); bench(d, -3, 9.3, 2.85); sack(d, -8.4, 8.6, 1); sack(d, -7.9, 9.1, 0.85);
}

type V3 = [number, number, number];
export interface Life { meshes: Mesh[]; update(t: number): void }
/** Hens in the square, butterflies over the flowers, a flock circling the chapel. All moved by one matrix each. */
export function villageLife(scene: Scene, mats: Record<string, Material>, c: V3, height: (x: number, z: number) => number): Life {
  const R = rng(417), hen = new Stamp(new Kit('f1-hen')), fly = new Stamp(new Kit('f1-fly')), bird = new Stamp(new Kit('f1-bird')), h = hen.kit;
  h.ball('paint', 0, 0.27, 0, 0.13, 0.13, 0.19, 10, { ink: 0, tint: (_u, v) => mul([1, 1, 1], 0.72 + v * 0.34) }); h.ball('paint', 0, 0.42, 0.15, 0.062, 0.09, 0.066, 8, { ink: 0, color: [1.04, 1.02, 1] }); h.ball('paint', 0, 0.35, 0.1, 0.075, 0.1, 0.08, 8, { ink: 0 });
  for (let i = -1; i < 2; i++) h.ball('paint', i * 0.03, 0.4 - Math.abs(i) * 0.03, -0.19, 0.03, 0.12, 0.055, 6, { ink: 0, color: [0.62, 0.55, 0.52] }); for (const s of [-1, 1]) { h.ball('paint', s * 0.115, 0.28, -0.02, 0.035, 0.08, 0.13, 7, { ink: 0, color: [0.86, 0.8, 0.76] }); h.rod('paint', [s * 0.05, 0.16, 0], [s * 0.055, 0, 0.02], 0.011, 4, { ink: 0, color: hex('#e8a24c') }); }
  h.ball('paint', 0, 0.52, 0.16, 0.014, 0.036, 0.045, 6, { ink: 0, color: hex('#d8443c') }); h.ball('paint', 0, 0.36, 0.205, 0.016, 0.03, 0.014, 5, { ink: 0, color: hex('#d8443c') }); h.ball('paint', 0, 0.425, 0.225, 0.014, 0.014, 0.034, 5, { ink: 0, color: hex('#f0b04e') });
  const wing = (k: Kit, span: number, len: number, y: number, col: RGB) => { for (const s of [-1, 1]) for (const e of [-1, 1]) k.surf('paint', 1, 1, (u, v) => [s * v * span, v * y + e * 0.002, (u - 0.5) * len * (1 - v * 0.45) - v * len * 0.2], { side: [0, e, 0], ink: 0, color: col }); };
  wing(fly.kit, 0.09, 0.12, 0.07, [1, 1, 1]); fly.kit.ball('paint', 0, 0, 0, 0.008, 0.008, 0.05, 5, { ink: 0, color: [0.3, 0.25, 0.3] });
  wing(bird.kit, 0.55, 0.26, 0.24, hex('#6d7690')); bird.kit.ball('paint', 0, 0, 0, 0.07, 0.06, 0.24, 7, { ink: 0, color: hex('#8a92a8') });
  const hc = ['#fff6e6', '#c98a5a', '#fff6e6', '#8a6250', '#e8c08a', '#fff6e6', '#b87850'].map(hex), fc = ['#ffd36e', '#ffffff', '#9fd0ff', '#ffb0c0'].map(hex);
  const hens = hc.map((col, i) => ({ col, x: c[0] + (i < 4 ? 5.6 : -6.6) + (R() - 0.5) * 2.4, z: c[2] + (i < 4 ? 1.6 : -1.6) + (R() - 0.5) * 2.4, p: R() * 90, s: 0.86 + R() * 0.3 })), flies = Array.from({ length: 22 }, (_, i) => { const a = R() * TAU, r = 9.4 + R() * 7; return { col: fc[i % 4], x: c[0] + Math.sin(a) * r, z: c[2] + Math.cos(a) * r, p: R() * 90 }; }), birds = Array.from({ length: 13 }, () => ({ p: R() * 0.9, r: 15 + R() * 6, y: 17 + R() * 5, f: 6 + R() * 2 }));
  for (const q of hens) hen.add(q.x, c[1], q.z, 0, 1, 1, 1, q.col); for (const q of flies) fly.add(q.x, c[1] + 1, q.z, 0, 1, 1, 1, q.col); for (const q of birds) bird.add(c[0], c[1] + q.y, c[2], 0);
  const all = [hen, fly, bird]; for (const s of all) s.build(scene, mats, null, true);
  const sc = new Matrix(), ro = new Matrix(), m = new Matrix(), put = (s: Stamp, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sx: number, sy: number) => { Matrix.ScalingToRef(sx, sy, sx, sc); Matrix.RotationYawPitchRollToRef(yaw, pitch, roll, ro); sc.multiplyToRef(ro, m); m.setTranslationFromFloats(x, y, z); m.copyToArray(s.data, i * 16); };
  return { meshes: all.flatMap((s) => s.meshes), update(t) {
    // A hen walks a few steps to a new spot, stops, and pecks two or three times.
    hens.forEach((q, i) => { const T = 5.5, n = Math.floor((t + q.p) / T), f = (t + q.p) / T - n, spot = (k: number): [number, number] => [q.x + Math.sin(k * 12.9 + i * 4) * 1.1, q.z + Math.sin(k * 7.3 + i * 9) * 1.1], a = spot(n), b = spot(n + 1), g = Math.min(1, f / 0.36), e = g * g * (3 - 2 * g), walk = g < 1 ? 1 : 0, peck = f > 0.45 && f < 0.92 ? Math.max(0, Math.sin((f - 0.45) * 40)) * 0.85 : 0; put(hen, i, a[0] + (b[0] - a[0]) * e, c[1] + 0.05 + walk * Math.abs(Math.sin(t * 13 + i)) * 0.02, a[1] + (b[1] - a[1]) * e, Math.atan2(b[0] - a[0], b[1] - a[1]) + walk * Math.sin(t * 9) * 0.06, peck + walk * Math.sin(t * 13) * 0.07, 0, q.s, q.s); });
    flies.forEach((q, i) => { const w = t * 0.55 + q.p, x = q.x + Math.sin(w) * 1.1 + Math.sin(w * 2.7) * 0.35, z = q.z + Math.cos(w * 0.83) * 1.1 + Math.sin(w * 3.1) * 0.3; put(fly, i, x, height(x, z) + 0.75 + Math.sin(w * 2.3) * 0.28 + Math.sin(t * 7 + i) * 0.05, z, Math.atan2(Math.cos(w), -Math.sin(w * 0.83)), 0, 0, 1, Math.sin(t * 24 + i * 2) * 1.2 + 0.25); });
    birds.forEach((q, i) => { const w = -t * 0.16 + q.p, glide = Math.sin(t * 0.4 + i) > 0.25 ? 0.25 : 1; put(bird, i, c[0] - 11 + Math.sin(w) * q.r, c[1] + q.y + Math.sin(t * 0.5 + i) * 0.7, c[2] - 9 + Math.cos(w) * q.r, w - Math.PI / 2, 0, 0.3, 1, 0.35 + Math.sin(t * q.f + i) * glide); });
    for (const s of all) s.flush();
  } };
}
