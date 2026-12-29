import { type BaseTexture, Color3, type Material, type Mesh } from '@babylonjs/core';
import type { Circle } from '../core/types';
import { noiseTexture } from '../render/toon';
import { type Mood, Shafts } from './flame';
import { bambooD, gorgeD, Land, NAT_A, wayAt, WAY_A, wildD } from './floor22-land';
import { buildGorge } from './floor22-gorge';
import { boulder, Nat } from './floor22-nature-geo';
import { LAYER, NatureTex, natureMat } from './floor22-nature-mat';
import { type Batch, planted, type Spot } from './floor22-plants';
import { GroundMist, GustPlugin } from './floor22-wind';
import { type Bag, clamp, lerp, noise, norm, type P, rng, smooth } from './floor22geo';

const TAU = Math.PI * 2;
/** Squares of leaves.webp as texture corners: left-bottom, right-bottom, right-top, left-top. */
const cell = (x: number, y: number, w: number, h: number): [number, number][] => { const a = x / 1024, b = (x + w) / 1024, c = 1 - (y + h) / 1024, d = 1 - y / 1024; return [[a, c], [b, c], [b, d], [a, d]]; };
const FROND = [0, 1, 2].map((k) => cell(k * 128 + 3, 4, 122, 760)), TUFT = cell(2, 770, 380, 253), SPRAY = [cell(385, 1, 638, 510), cell(385, 513, 638, 510)];

export interface NatureGround { mesh: Mesh; x: number; z: number; r: number }
export interface Nature { /** 0..1: how far the camera is inside each place. */ bamboo: number; gorge: number; update(dt: number, time: number, cam: { x: number; y: number; z: number }): void }

/** Bamboo: one culm, bent over at the top, and its leaves. Both stand on the same root, so the wind moves them together. */
const HIGH = 12.5, lean = (h: number) => 1.5 * h * h * h, girth = (h: number) => 0.058 * (1 - h * 0.72);
function culm(seg: number, side: number): Nat { return new Nat().grid(side, seg, (u, v) => { const g = u * TAU, r = girth(v); return [lean(v) + Math.cos(g) * r, v * HIGH - 0.15, Math.sin(g) * r]; }, (p, _u, v) => [p[0] - lean(v), 0.001, p[2]], (_p, _n, u, v) => [0, u, v, 0], true); }
function leaves(n: number, size: number, seed: number): Nat {
  const r = rng(seed), G = new Nat(); for (let k = 0; k < n; k++) {
    const h = 0.36 + 0.63 * Math.pow((k + 0.5) / n, 0.8), g = k * 2.4 + r() * 0.7, w = size * (1.15 - h * 0.42) * (0.85 + r() * 0.4), t = w * 0.8, o: P = [lean(h), h * HIGH - 0.15, 0], X: P = [Math.cos(g), -0.05 - r() * 0.4, Math.sin(g)], roll = (r() - 0.5) * 1.5, Y = norm([-Math.sin(g) * Math.sin(roll), Math.cos(roll), Math.cos(g) * Math.sin(roll)]);
    const at = (a: number, b: number): P => [o[0] + X[0] * a * w + Y[0] * b * t, o[1] + X[1] * a * w + Y[1] * b * t, o[2] + X[2] * a * w + Y[2] * b * t], q: [P, P, P, P] = [at(0, -0.6), at(1, -0.6), at(1, 0.4), at(0, 0.4)];
    G.card(q, q.map((p) => norm([p[0] - o[0], 0.55 + (p[1] - o[1]) * 0.4, p[2] - o[2]])), SPRAY[k % 2]);
  } return G;
}
function fern(fronds: number, seed: number): Nat {
  const r = rng(seed), G = new Nat(); for (let k = 0; k < fronds; k++) {
    const g = k / fronds * TAU + (r() - 0.5) * 0.7, L = 0.62 + r() * 0.32, up = 0.75 + r() * 0.55, uv = FROND[k % 3], w = 0.085 + r() * 0.03, c = Math.cos(g), s = Math.sin(g), n = 4; let q: P = [0, 0, 0], a = up;
    const pts: P[] = [q]; for (let j = 0; j < n; j++) { q = [q[0] + c * Math.cos(a) * L / n, q[1] + Math.sin(a) * L / n, q[2] + s * Math.cos(a) * L / n]; a -= 0.45 + r() * 0.12; pts.push(q); }
    for (let j = 0; j < n; j++) { const A = pts[j], B = pts[j + 1], v0 = lerp(uv[0][1], uv[3][1], j / n), v1 = lerp(uv[0][1], uv[3][1], (j + 1) / n), e = (p: P, m: number): P => [p[0] - s * w * m, p[1] + 0.012 * Math.abs(m), p[2] + c * w * m], N: P = norm([c * 0.35, 1, s * 0.35]); G.card([e(A, -1), e(A, 1), e(B, 1), e(B, -1)], [N, N, N, N], [[uv[0][0], v0], [uv[1][0], v0], [uv[1][0], v1], [uv[0][0], v1]]); }
  } return G;
}
function tuft(cards: number): Nat { const G = new Nat(); for (let k = 0; k < cards; k++) { const g = k / cards * Math.PI + 0.3, c = Math.cos(g) * 0.5, s = Math.sin(g) * 0.5, t = 0.12 * (k % 2 ? 1 : -1), N: P = [0, 1, 0]; G.card([[-c, -0.02, -s], [c, -0.02, s], [c - s * t, 0.62, s + c * t], [-c - s * t, 0.62, -s + c * t]], [N, N, N, N], TUFT); } return G; }

/** Way lantern of the bamboo path: stepped foot, waisted post, a lamp room with one round eye on each side, a wide roof with lifted corners, and a coiled bud on top. */
function lantern(): Nat {
  const G = new Nat(), deep = (p: P) => 0.55 + 0.45 * smooth(0, 0.35, p[1]);
  for (const [w, y, h] of [[0.86, -0.25, 0.41], [0.68, 0.16, 0.15], [0.52, 0.31, 0.14]]) G.square([[w, y], [w, y + h - 0.035], [w - 0.03, y + h], [w - 0.16, y + h + 0.004]], { seed: w * 9, wear: 0.02, ao: deep, seg: 24 });
  G.square([[0.4, 0.45], [0.385, 0.53], [0.30, 0.60], [0.225, 0.74], [0.20, 0.94], [0.215, 1.14], [0.28, 1.27], [0.37, 1.33], [0.39, 1.36], [0.39, 1.42], [0.34, 1.45], [0.27, 1.45]], { round: 0.25, seed: 5 });
  // Lamp room: the wall steps in where the eye is, down to a dark hollow.
  const W = 0.27, y0 = 1.45, y1 = 1.86, cy = (y0 + y1) / 2; for (let q = 0; q < 4; q++) { const g = q * Math.PI / 2, c = Math.cos(g), s = Math.sin(g), pos = (u: number, v: number): P => { const k = v, a = u * TAU, sq = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), R = k < 0.4 ? lerp(1 / sq, 0.52, k / 0.4) : 0.52 * (k > 0.75 ? 1 - (k - 0.75) * 4 : 1), D = k < 0.4 ? 0 : k > 0.75 ? 0.13 : (k - 0.4) / 0.35 * 0.13, x = Math.cos(a) * R * W, y = cy + Math.sin(a) * R * (y1 - y0) / 2, z = W - D; return [x * c + z * s, y, -x * s + z * c]; }; G.grid(14, 8, pos, (p, _u, v) => v > 0.42 && v < 0.74 ? [s * 0.2 - (p[0] - s * W), cy - p[1], c * 0.2 - (p[2] - c * W)] : [s, 0, c], (_p, _n, _u, v) => [v > 0.42 ? 0.04 : 0.8, v > 0.42 ? -2 : -0.1, 0, 0.3], true); }
  const lift = (c: number, k: number) => c * c * [0.0, 0.10, 0.13, 0.12, 0.06, 0.02, 0, 0, 0][k]; G.square([[0.25, 1.86], [0.60, 1.84], [0.66, 1.87], [0.655, 1.92], [0.46, 2.0], [0.30, 2.10], [0.20, 2.20], [0.15, 2.27], [0.12, 2.28]], { round: 0.05, seed: 21, seg: 40, wear: 0.016, moss: 0.12, lift });
  // The bud: a leaf shoot rolled tight, ridges winding up it.
  G.grid(12, 12, (u, v) => { const a = u * TAU, r = [0.13, 0.15, 0.09, 0.075, 0.10, 0.125, 0.135, 0.13, 0.115, 0.09, 0.06, 0.03, 0][Math.round(v * 12)] * (1 + (v > 0.25 ? 0.13 * Math.sin(a * 3 + v * 7) : 0)); return [Math.cos(a) * r, 2.27 + v * 0.42, Math.sin(a) * r]; }, (p, _u, v) => [p[0], v > 0.8 ? 0.1 : 0, p[2]], () => [0.9, 0, 0, 0.7], true);
  return G;
}

export function buildNature(o: { bag: Bag; mood: Mood; data: BaseTexture; land: Land; colliders: Circle[]; earth: { map: BaseTexture; bump: BaseTexture }; pine: Material }): Nature {
  const { bag, land, mood } = o, { scene } = bag.stage, r = rng(5113), nz = noiseTexture(scene), tex = bag.add(new NatureTex(scene)), gy = (x: number, z: number) => land.ground(x, z), solid = (x: number, z: number, q: number) => o.colliders.push({ x, z, r: q });
  const gone: Mesh[] = [], batches: (Batch & { near?: number })[] = [], shown = new Map<Mesh, boolean>();
  const mat = (n: string, q: Parameters<typeof natureMat>[4]) => bag.add(natureMat(scene, n, tex, nz, q));
  const mStone = mat('natStone', { mode: 'rock', layer: LAYER.slab, scale: 0.75, moss: 0.36, tint: [1.15, 1.12, 1.0], sat: 0.5 }), mSlab = mat('natSlab', { mode: 'rock', layer: LAYER.slab, scale: 0.42, moss: 0.06, tint: [2.5, 2.2, 1.8], sat: 1 }), mBank = mat('natBank', { mode: 'rock', layer: LAYER.slab, scale: 0.34, moss: 0.40, tint: [1.65, 1.55, 1.4], sat: 1 });
  const mCulm = mat('natCulm', { mode: 'culm' }), mLeaf = mat('natLeaf', { mode: 'leaf', tint: [0.46, 0.62, 0.56], sat: 0.6, rough: 0.42 }), mFern = mat('natFern', { mode: 'leaf', tint: [0.9, 0.9, 0.7], sat: 0.8, rough: 0.6 }), mGrass = mat('natGrass', { mode: 'leaf', tint: [0.85, 0.85, 0.55], sat: 0.75, rough: 0.65 });
  const sway = { lean: 0.0042, branch: 0, flutter: 0, freq: 1.15 }; new GustPlugin(mCulm, mood, sway); new GustPlugin(mLeaf, mood, { ...sway, branch: 0.03, flutter: 0.03, sheen: 0.12 }); new GustPlugin(mFern, mood, { lean: 0.14, branch: 0.10, flutter: 0.008, freq: 3 }); new GustPlugin(mGrass, mood, { lean: 0.22, branch: 0, flutter: 0.006, freq: 4 });
  const cellOf = (q: number) => (x: number, z: number) => Math.floor((x + 200) / q) * 1000 + Math.floor((z + 300) / q);
  const add = (m: Mesh, at: Spot[], size: number, far: number, cast = false, near?: number, receive = true) => { for (const b of planted(bag, m, at, cellOf(size), { cast, receive, far, pad: 1.5 })) { batches.push({ ...b, near }); b.mesh.setEnabled(false); gone.push(b.mesh); } };
  const still = (m: Mesh, far: number, cast: boolean) => { bag.still(m); const e = m.getBoundingInfo().boundingSphere; batches.push({ mesh: m, x: e.centerWorld.x, z: e.centerWorld.z, r: e.radiusWorld, far, cast }); m.setEnabled(false); };

  // ==================== the bamboo way ====================
  const A = (x: number, z: number) => wayAt(WAY_A, x, z), along = (s: number, d: number): [number, number, number] => { let q = s; for (let k = 1; k < WAY_A.length; k++) { const a = WAY_A[k - 1], b = WAY_A[k], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz); if (q <= n || k === WAY_A.length - 1) return [a[0] + dx * q / n + dz / n * d, a[1] + dz * q / n - dx / n * d, Math.atan2(dx, dz)]; q -= n; } return [0, 0, 0]; };
  const LEN = WAY_A.reduce((s, b, k) => k ? s + Math.hypot(b[0] - WAY_A[k - 1][0], b[1] - WAY_A[k - 1][1]) : 0, 0), taken: Circle[] = [], free = (x: number, z: number, q: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + q);
  // Slabs: rows of one or two worn stones, never quite in line.
  const slabs = new Nat(), joints: Spot[] = []; for (let s = 5; s < LEN - 1.6;) {
    const L = 0.95 + r() * 0.75, two = r() < 0.62, W = 2.35 + r() * 0.7, off = (r() - 0.5) * 0.55, cut = (r() - 0.5) * 0.7; for (const [d0, d1] of two ? [[-W / 2, cut], [cut, W / 2]] : [[-W / 2 + 0.25, W / 2 - 0.2]]) {
      if (two && r() < 0.1) continue; const hw = (d1 - d0) / 2 - 0.05, hl = L / 2 - 0.035, [x, z, yaw] = along(s + L / 2 + (r() - 0.5) * 0.16, (d0 + d1) / 2 + off), n = 9 + Math.floor(r() * 3), sd = r() * 99, P2: [number, number][] = [], tx = (r() - 0.5) * 0.035, tz = (r() - 0.5) * 0.035;
      for (let k = 0; k < n; k++) { const g = (k + (r() - 0.5) * 0.55) / n * TAU, c = Math.cos(g), e = Math.sin(g), q = (Math.abs(c) ** 5 + Math.abs(e) ** 5) ** -0.2 * (0.9 + r() * 0.16); P2.push([c * q * hw, e * q * hl]); }
      const rim = (u: number): [number, number] => { const q = u * n, k = Math.floor(q) % n, t = q - Math.floor(q), a = P2[k], b = P2[(k + 1) % n]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }, y = gy(x, z) + 0.045 + r() * 0.03, rg = [0, 0.45, 0.8, 0.95, 1, 1.02], dn = [0, 0, 0, -0.006, -0.035, -0.2], w = r();
      slabs.at(x, y, z, yaw + (r() - 0.5) * 0.1, tx, tz).grid(n * 2, 5, (u, v) => { const k = Math.round(v * 5), [a, b] = rim(u), q = rg[k]; return [a * q, dn[k] + (noise(a * q * 2.2 + sd, b * q * 2.2) - 0.5) * 0.035, b * q]; }, (p, _u, v) => v > 0.75 ? [p[0], 0.35, p[2]] : [0, 1, 0], (p, _n, _u, v) => [v > 0.85 ? 0.35 : 1, (v > 0.7 ? 0.42 : v > 0.5 ? 0.12 : -0.1) + (noise(p[0] * 1.6 + sd, p[2] * 1.6) - 0.5) * 0.5, 0, w], true);
      for (let k = 0; k < 3; k++) { const [a, b] = rim(r()), c = Math.cos(yaw), e = Math.sin(yaw), X = x + (a * c + b * e) * 1.05, Z = z + (-a * e + b * c) * 1.05; if (r() < 0.75) joints.push({ x: X, y: gy(X, Z) - 0.01, z: Z, s: 0.14 + r() * 0.24, ry: r() * 6 }); }
    } s += L + 0.05 + (r() < 0.12 ? 0.3 : 0); }
  still(slabs.build('natSlabs', mSlab, scene), 60, false);
  // Lanterns, in pairs that have drifted apart over the years.
  const lampAt: Spot[] = []; for (let k = 0; k < 8; k++) for (const e of [-1, 1]) { const s = 9.5 + k * 5.0 + (e > 0 ? 0.6 : 0) + (r() - 0.5) * 0.5; if (s > LEN - 4.5) continue; const [x, z, yaw] = along(s, e * (2.75 + r() * 0.3)), q = 0.92 + r() * 0.16; lampAt.push({ x, y: gy(x, z) + 0.04, z, s: q, ry: yaw + (r() - 0.5) * 0.16, tilt: (r() - 0.5) * 0.07 }); solid(x, z, 0.8 * q); taken.push({ x, z, r: 0.95 }); }
  add(lantern().build('natLantern', mStone, scene), lampAt, 24, 70, true);
  // Rock beds that show through the bank, uphill side mostly.
  const rocks: Spot[][] = [[], [], []]; const put = (x: number, z: number, s: number, sink = 0.25, hit = true) => { rocks[Math.floor(r() * 3)].push({ x, y: gy(x, z) + s * (0.45 - sink), z, s, ry: r() * 6, tilt: (r() - 0.5) * 0.3 }); taken.push({ x, z, r: s * 0.85 }); if (hit && bambooD(x, z) < s) solid(x, z, s * 0.86); };
  for (let k = 0; k < 13; k++) { const [x, z] = along(7 + k * 3.35 + r() * 1.2, 4.7 + r() * 1.3); if (!free(x, z, 0.7) || wildD(x, z) < 1) continue; put(x, z, 0.9 + r() * 0.75, 0.2); for (let q = 0; q < 3; q++) { const [u, v] = along(6.4 + k * 3.35 + r() * 3, 5.6 + r() * 2.6); put(u, v, 0.7 + r() * 0.9, 0.3); } if (r() < 0.7) { const [u, v] = along(7 + k * 3.35 + r() * 2.5, 3.9 + r() * 0.5); if (free(u, v, 0.4)) put(u, v, 0.28 + r() * 0.3, 0.2); } }
  for (let k = 0; k < 9; k++) { const [x, z] = along(8 + k * 4.6 + r() * 2, -(4.4 + r() * 1.6)); if (free(x, z, 0.5) && wildD(x, z) > 1) { put(x, z, 0.4 + r() * 0.55, 0.3); } }
  [boulder(11, { layered: 0.5, sx: 1.25, nu: 22, nv: 16 }), boulder(47, { layered: 0.7, sy: 0.6, sx: 1.4, nu: 22, nv: 16 }), boulder(83, { sy: 0.85, nu: 20, nv: 14 })].forEach((b, k) => add(b.build('natRock' + k, mBank, scene), rocks[k], 32, 70, true));

  // The shrine: a moon door in a block of stone, on two steps, between low walls.
  { const [sx, sz, sy] = [-4.9, -143.2, Math.atan2(-9 + 4.9, -136.5 + 143.2)], Y = gy(sx, sz) - 0.05, S = new Nat().at(sx, Y, sz, sy); S.block(0, -0.4, 0.35, 4.6, 0.58, 3.0).block(0, 0.16, 0.1, 3.7, 0.22, 2.2); const B = 1.15;
    S.block(0, 0.36, -0.15, 2.7, 0.24, 1.5, { moss: 0.1 }); const f = (u: number, v: number): P => { const a = u * TAU, sq = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), R = v < 0.4 ? lerp(1 / sq, 0.62, v / 0.4) : v < 0.8 ? 0.62 : 0.62 * (1 - v) * 5, D = v < 0.4 ? 0 : v < 0.8 ? (v - 0.4) / 0.4 * 0.75 : 0.75; return [Math.cos(a) * R * B, 1.65 + Math.sin(a) * R * 1.06, 0.42 - D]; };
    S.grid(36, 10, f, (p, _u, v) => v > 0.42 && v < 0.79 ? [-p[0], 1.65 - p[1], 0.1] : [0, 0, 1], (_p, _n, _u, v) => [v > 0.78 ? 0.05 : v > 0.42 ? 0.3 : 0.9, v > 0.42 ? -1 : 0, 0, 0.5], true); S.block(0, 0.59, -0.6, 2.32, 2.12, 0.5, { ao: 0.85 });
    S.block(-1.32, 0.59, -0.1, 0.42, 1.9, 1.05).block(1.32, 0.59, -0.1, 0.42, 1.9, 1.05).block(0, 2.68, -0.15, 3.5, 0.26, 1.75, { moss: 0.25 }).block(0, 2.93, -0.15, 2.7, 0.2, 1.35, { moss: 0.35 }).block(0, 3.12, -0.15, 1.5, 0.22, 0.8, { moss: 0.4 });
    for (const e of [-1, 1]) for (let k = 0; k < 3; k++) { const x = e * (3.0 + k * 1.7), bz = -0.25 + k * k * 0.32; S.block(x, -0.6, bz, 1.62, 1.2 + (k === 1 ? -0.12 : 0), 0.5, { moss: 0.12, seed: x * 3 }).block(x - e * 0.82, -0.6, bz, 0.42, 1.65, 0.6, { moss: 0.1, seed: x * 5 }); const c = Math.cos(sy), s = Math.sin(sy); for (const q of [-0.5, 0.4]) solid(sx + (x + q) * c + bz * s, sz - (x + q) * s + bz * c, 0.5); }
    for (const [a, b, q] of [[0, -0.1, 1.1], [-1.2, 0, 0.9], [1.2, 0, 0.9], [0, 0.6, 1.0], [-1.4, 0.8, 0.8], [1.4, 0.8, 0.8]]) solid(sx + a * Math.cos(sy) + b * Math.sin(sy), sz - a * Math.sin(sy) + b * Math.cos(sy), q);
    taken.push({ x: sx, z: sz, r: 3.4 }); still(S.build('natShrine', mStone, scene), 80, true); }

  // Bamboo.
  const stalk: Spot[] = [], grid = new Map<number, [number, number][]>(), gk = (x: number, z: number) => Math.floor((x + 200) / 1.2) * 1000 + Math.floor((z + 300) / 1.2);
  for (let q = 0; q < 26000 && stalk.length < 1150; q++) {
    const c = NAT_A[Math.floor(r() * NAT_A.length)], g = r() * TAU, d = c.r * 0.6 + r() * 17, x = c.x + Math.cos(g) * d, z = c.z + Math.sin(g) * d, e = bambooD(x, z), w = A(x, z), a = Math.abs(w.d); if (e < -2.1 || e > 14 || a < 3.7 || wildD(x, z) < 1.2 || gorgeD(x, z) < 2.4 || (w.s > LEN - 3 && e < 0.4) || w.s < 4) continue;
    const grove = noise(x * 0.31 + 3, z * 0.31); if (r() > smooth(0.30, 0.55, grove) * lerp(1, 0.45, smooth(4, 14, e)) * (e < 0 ? 0.35 : 1)) continue; if (!free(x, z, 0.12)) continue; let ok = true; const min = 0.34 + r() * 0.3; for (let i = -1; i < 2 && ok; i++) for (let j = -1; j < 2 && ok; j++) for (const p of grid.get(gk(x + i * 1.2, z + j * 1.2)) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < min) { ok = false; break; } if (!ok) continue;
    const k = gk(x, z), l = grid.get(k); if (l) l.push([x, z]); else grid.set(k, [[x, z]]); const young = r(), v = 0.75 + r() * 0.5; stalk.push({ x, y: gy(x, z), z, s: 0.62 + r() * r() * 0.72, ry: r() * TAU, tilt: (r() - 0.5) * 0.17, c: young < 0.14 ? [0.62 * v, 0.56 * v, 0.34 * v] : young < 0.5 ? [0.36 * v, 0.48 * v, 0.26 * v] : [0.27 * v, 0.42 * v, 0.28 * v] }); if (e < 0.3) solid(x, z, 0.14);
  }
  const leafy = stalk.map((s): Spot => { const v = 0.8 + r() * 0.45; return { ...s, c: [v * (0.9 + r() * 0.35), v, v * 0.9] }; });
  // From afar no shadow is looked up on them, which is most of what they would cost; they are a little darker instead.
  const leafyFar = leafy.map((s): Spot => ({ ...s, c: [s.c![0] * 0.72, s.c![1] * 0.76, s.c![2] * 0.8] }));
  add(culm(7, 7).build('natCulmN', mCulm, scene), stalk, 20, 9, true, 0); add(culm(4, 4).build('natCulmF', mCulm, scene), stalk, 20, 75, false, 9, false);
  add(leaves(30, 1.62, 3).build('natLeafN', mLeaf, scene), leafy, 20, 9, true, 0); add(leaves(19, 1.95, 9).build('natLeafF', mLeaf, scene), leafyFar, 20, 75, false, 9, false);

  // Ferns and grass.
  const fernAt: Spot[] = [], grassAt: Spot[] = joints; for (let q = 0; q < 5200; q++) { const s = 5 + r() * (LEN - 5), d = (r() < 0.5 ? -1 : 1) * (1.35 + Math.pow(r(), 1.3) * 7), [x, z] = along(s, d); if (!free(x, z, -0.1) || wildD(x, z) < 0.5 || gorgeD(x, z) < 0.5) continue; const n = noise(x * 0.4 + 9, z * 0.4), a = Math.abs(d);
    if (fernAt.length < 270 && r() < 0.16 && a > 1.7 && n > 0.42) fernAt.push({ x, y: gy(x, z) - 0.02, z, s: 0.65 + r() * 0.75, ry: r() * 6, c: [0.85 + r() * 0.3, 0.9 + r() * 0.25, 0.9] }); else if (grassAt.length < 2300 && r() < smooth(0.62, 0.40, n) + 0.12) grassAt.push({ x, y: gy(x, z) - 0.02, z, s: 0.2 + r() * 0.34, ry: r() * 6, c: [0.75 + r() * 0.5, 0.8 + r() * 0.4, 0.8] }); }
  for (let k = 0; k < 26; k++) { const [x, z] = along(7 + r() * 38, (k % 4 ? 1 : -1) * (2.0 + r() * 1.6)); for (let q = 0; q < 3; q++) { const u = x + (r() - 0.5) * 1.3, v = z + (r() - 0.5) * 1.3; if (free(u, v, -0.15) && Math.abs(A(u, v).d) > 1.75) fernAt.push({ x: u, y: gy(u, v) - 0.02, z: v, s: 1.05 + r() * 0.65, ry: r() * 6, c: [0.95, 1, 0.9] }); } }

  // Air: beams between the stalks, blue-green haze lying in the hollow.
  const beams: ConstructorParameters<typeof Shafts>[2] = [], sun = [0.70, 0.62, -0.34]; for (let k = 0; k < 20; k++) { const [x, z] = along(8 + k * 2.1 + r(), (r() - 0.5) * 9), y = gy(x, z), L = 13 + r() * 5; beams.push({ a: [x + sun[0] * L, y + sun[1] * L, z + sun[2] * L], b: [x, y - 0.4, z], w0: 0.25 + r() * 0.35, w1: 0.45 + r() * 0.8, k: 0.35 + r() * 0.6 }); }
  const shafts = new Shafts(bag, 'natBeam', beams, new Color3(1, 0.95, 0.72)), mistAt: ConstructorParameters<typeof GroundMist>[2] = []; for (let k = 0; k < 16; k++) { const [x, z] = along(12 + r() * 36, (r() < 0.5 ? -1 : 1) * (6 + r() * 9)); mistAt.push({ x, y: gy(x, z), z, w: 6 + r() * 6, h: 2 + r() * 2.5, a: 0.4 }); }
  const mist = new GroundMist(bag, o.data, mistAt, new Color3(0.42, 0.66, 0.62));

  // ==================== the gorge ====================
  const own = batches.length, watery: Mesh[] = [], gorge = buildGorge({ bag, land, data: o.data, pine: o.pine, r, solid, mat, add, still, plants: (f, g) => { fernAt.push(...f); grassAt.push(...g); }, fxMesh: (m) => { watery.push(m); m.setEnabled(false); } });
  const upTo = batches.length;
  add(fern(9, 4).build('natFern', mFern, scene), fernAt, 22, 32, false); add(tuft(3).build('natTuft', mGrass, scene), grassAt, 22, 24, false);

  // ==================== ground, and what is shown when ====================
  const ground = land.buildNature(mat('natGroundM', { mode: 'ground', layer: LAYER.slab, moss: 0.12, wet: 1, tint: [1.25, 1.12, 0.95], base: { map: o.earth.map, bump: o.earth.bump } }), scene); for (const g of ground) bag.still(g.mesh);
  const casters = batches.filter((b) => b.cast).map((b) => ({ b, on: false })); bag.add({ dispose() { for (const c of casters) if (c.on) bag.stage.shadows.removeShadowCaster(c.b.mesh, false); } });
  const set = (m: Mesh, on: boolean) => { if (shown.get(m) !== on) { shown.set(m, on); m.setEnabled(on); } };
  // Shaders are built in the background, one after the other, before anything is shown.
  let warm = false, warming = false; const warmUp = async () => { warming = true; const seen = new Set<string>(); for (const b of [...batches, ...ground.map((g) => ({ ...g, cast: false }))]) { const m = b.mesh, k = m.material!.name + (b.cast ? 's' : ''); if (seen.has(k) || m.isDisposed()) continue; seen.add(k); await Promise.race([m.material!.forceCompilationAsync(m, { useInstances: m.hasThinInstances }).catch(() => {}), new Promise((d) => setTimeout(d, 4000))]); if (b.cast && !m.isDisposed()) bag.stage.shadows.isReady(m.subMeshes[0], m.hasThinInstances, false); } warm = true; };
  const out: Nature = { bamboo: 0, gorge: 0, update(dt, time, cam) {
    const da = bambooD(cam.x, cam.z), db = gorgeD(cam.x, cam.z), low = smooth(22, 14, cam.y); out.bamboo = smooth(5, -4, da) * low; out.gorge = smooth(2.5, -2.5, db) * low; if (time > 1.5 && Math.min(da, db) < 85) void tex.load(); if (tex.ready && !warming) void warmUp(); if (warm && tex.amount < 1) tex.amount = Math.min(1, tex.amount + dt * 1.5);
    for (let k = 0; k < batches.length; k++) { const b = batches[k], d = Math.hypot(cam.x - b.x, cam.z - b.z) - b.r; set(b.mesh, warm && d < (k < own && out.gorge >= 1 ? Math.min(b.far, 26) : b.far) && (k < own || k >= upTo || db < 24) && (b.near === undefined || d >= b.near || b.near === 0)); }
    for (const c of casters) { const on = warm && Math.hypot(cam.x - c.b.x, cam.z - c.b.z) - c.b.r < 24; if (on !== c.on) { c.on = on; if (on) bag.stage.shadows.addShadowCaster(c.b.mesh, false); else bag.stage.shadows.removeShadowCaster(c.b.mesh, false); } }
    shafts.amount = smooth(18, 4, da) * tex.amount * 0.55; shafts.update(); mist.amount = smooth(20, 4, da) * 0.8; mist.update(); const wet = warm && db < 50; for (const m of watery) if (m.name !== 'gorgeSky') set(m, wet); gorge(time, cam, out.gorge, wet ? smooth(26, 6, db) : 0);
  } };
  void clamp; return out;
}
