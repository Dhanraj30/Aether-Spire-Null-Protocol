import { Mesh, VertexData, type Material, type Scene } from '@babylonjs/core';
import FastNoiseLite from 'fastnoise-lite';
import { FLOORS, LAYOUT } from '../core/data';
import type { V2 } from '../core/types';
import { fbm, hex, lerp, mix3, noise, smooth, type Lamp, type P, type RGB } from './floor22geo';

/** The lie of the land on floor 22: every height and distance, the ground mesh, and a sampler that agrees with it exactly. */
export const mkNoise = (type: 'OpenSimplex2', freq: number, seed: number, fractal: 'FBm' | 'Ridged' = 'FBm', oct = 4): ((x: number, y: number, z?: number) => number) => {
  const n = new FastNoiseLite(seed); n.SetNoiseType(FastNoiseLite.NoiseType[type]); n.SetFrequency(freq); n.SetFractalType(FastNoiseLite.FractalType[fractal]); n.SetFractalOctaves(oct); return (x, y, z) => z === undefined ? n.GetNoise(x, y) : n.GetNoise(x, y, z);
};
export const nHill = mkNoise('OpenSimplex2', 0.016, 7), nShore = mkNoise('OpenSimplex2', 0.045, 21, 'FBm', 3), nRidge = mkNoise('OpenSimplex2', 0.0095, 5, 'Ridged', 5), nCrag = mkNoise('OpenSimplex2', 0.05, 9, 'Ridged', 4);
const nRoll = mkNoise('OpenSimplex2', 0.034, 88, 'FBm', 2), nPeak = mkNoise('OpenSimplex2', 0.0085, 41, 'Ridged', 5);

// ---------- lake side: unchanged by the wilds ----------
// Shoreline as x at a given z: land lies to the left. North of the pier the lake opens in front of the player.
const SHORE: [number, number][] = [[-170, 60], [-130, 44], [-112, 34], [-98, 26.5], [-78, 25.2], [-64, 22.5], [-55, 15], [-48, 12.6], [-34, 12.4], [-24, 12.2], [-20.5, 4], [-19, -14], [-15, -25], [0, -31], [25, -36], [60, -47], [120, -50]];
export const ISLE = { x: 45, z: 16, r: 14 };
export function shoreX(z: number): number {
  if (z <= SHORE[0][0]) return SHORE[0][1];
  for (let k = 1; k < SHORE.length; k++) if (z <= SHORE[k][0]) { const [a, xa] = SHORE[k - 1], [b, xb] = SHORE[k]; return lerp(xa, xb, smooth(0, 1, (z - a) / (b - a))); }
  return SHORE[SHORE.length - 1][1];
}
const townD = (x: number, z: number) => Math.hypot(x - LAYOUT.town.x, z - LAYOUT.town.z) - LAYOUT.town.r;
export const boxD = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); };
/** Metres outside the camp, the road and the pier. */
export const walkD = (x: number, z: number) => Math.min(townD(x, z), boxD(x, z, -11, 11, -58, -20.4), boxD(x, z, -4.5, 4.5, -23, -15));
export const isleD = (x: number, z: number) => ISLE.r - Math.hypot(x - ISLE.x, (z - ISLE.z) * 1.15) + nShore(x, z) * 3;
/** Metres inland (negative = into the lake). */
export function landD(x: number, z: number): number {
  const s = shoreX(z), g = (shoreX(z + 0.5) - shoreX(z - 0.5)), d = (s - x) / Math.sqrt(1 + g * g) + nShore(x, z) * 2.4 * smooth(0.5, 4, walkD(x, z));
  return Math.max(d, isleD(x, z));
}
/** Trail and boardwalk centre line. */
export const pathX = (z: number) => z < -58 ? Math.sin((z + 58) * 0.11) * 2.4 : 1.9 * Math.sin((z + 58) * 0.165) * smooth(-58, -52, z) * smooth(-21, -27, z);

// ---------- the Hushwood ----------
export const DEF = FLOORS[22], WILDS = DEF.wilds.slice(0, 6), VILLAGE = DEF.village, CAVE = DEF.cave;
/** Metres outside the wilds. */
export const wildD = (x: number, z: number) => { let m = 1e9; for (const c of WILDS) { const d = Math.hypot(x - c.x, z - c.z) - c.r; if (d < m) m = d; } return m; };
export const nearestWild = (x: number, z: number) => { let m = 1e9, b = 0; WILDS.forEach((c, k) => { const d = Math.hypot(x - c.x, z - c.z) - c.r; if (d < m) { m = d; b = k; } }); return b; };
// ---------- the Bamboo Way and the Drowned Gorge: appended to the wilds, with a ground and a light of their own ----------
export const NAT = DEF.wilds.slice(6), NAT_A = NAT.slice(0, 7), NAT_B = NAT.slice(7);
const ringD = (l: { x: number; z: number; r: number }[], x: number, z: number) => { let m = 1e9; for (const c of l) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) > 90 || Math.abs(dz) > 90) continue; const d = Math.hypot(dx, dz) - c.r; if (d < m) m = d; } return m; };
export const bambooD = (x: number, z: number) => ringD(NAT_A, x, z), gorgeD = (x: number, z: number) => ringD(NAT_B, x, z), natD = (x: number, z: number) => ringD(NAT, x, z);
/** Centre lines, with the height of the ground: x, z, y. */
export const WAY_A: P[] = [[-41, -97, 1.3], [-35.5, -101.2, 1.4], [-31, -106.4, 1.6], [-27, -112.5, 1.9], [-22.5, -119, 2.2], [-17.6, -125.6, 2.6], [-13, -131.6, 3.0], [-8.6, -138, 3.4]];
export const WAY_B: P[] = [[-9.5, -138.5, 3.4], [-16.8, -142.6, 3.15], [-23, -144, 2.8], [-30, -145.2, 2.55], [-38.5, -147, 2.4], [-47, -149, 2.3], [-58, -151.6, 2.2]];
/** Nearest point of a way: d = metres off it (positive to the right when walking in), s = metres along, y = its height. */
export function wayAt(l: P[], x: number, z: number): { d: number; s: number; y: number } {
  let m = 1e9, d = 0, s = 0, y = 0, L = 0; for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (n * n))), px = x - a[0] - dx * t, pz = z - a[1] - dz * t, q = Math.hypot(px, pz); if (q < m) { m = q; d = (px * dz - pz * dx) / n < 0 ? -q : q; s = L + n * t; y = lerp(a[2], b[2], t); } L += n; } return { d, s, y };
}
/** The ground of the two places, laid into the hills y that were there before. */
function natureY(x: number, z: number, y: number, wd: number): number {
  const da = bambooD(x, z), db = gorgeD(x, z), nd = Math.min(da, db); if (nd > 34) return y;
  const n1 = noise(x * 0.22, z * 0.22) - 0.5, n2 = noise(x * 0.8, z * 0.8) - 0.5, gate = smooth(-3, 1.5, wd) * smooth(0, 9, walkD(x, z)); // meets the clearing and the camp without a step
  let h = y;
  if (da < 34) { const w = wayAt(WAY_A, x, z), a = Math.abs(w.d), e = Math.max(0, da), up = smooth(-2, 2, w.d), side = smooth(1.7, 4.2, a);
    const g = w.y + side * (0.10 + n1 * 0.5 + n2 * 0.16) + lerp(0.25 * smooth(0, 4, e) + e * 0.05, 2.5 * smooth(0.2, 4.2, e) + e * 0.24, up) + (n1 * 1.1 + n2 * 0.4) * smooth(0, 3, e); h = lerp(y, g, smooth(34, 13, da) * gate); }
  if (db < 12) { const w = wayAt(WAY_B, x, z), a = Math.abs(w.d), g = w.y + n1 * 0.22 + n2 * 0.1 + smooth(3, 7, a) * 0.35 + smooth(0, 2.2, db) * 0.7 - 0.5 * smooth(41, 45, w.s) * smooth(8.5, 6, a), k = smooth(1.5, 4.6, db + n2 * 0.7 - 3.2 * smooth(40, 47, w.s) * smooth(7, 3.5, a)); h = lerp(h, lerp(g, Math.max(h, w.y + 13 + n1 * 5), k), smooth(-0.5, 2.5, da - db)); }
  return h;
}
export const VY = 1.5, CAVE_Y = 2.2, TARN = { x: -60, z: -85.2, r: 4.6, y: 0.85 };
const CAMP_Y = [1.0, 1.9, 1.3];
const LEVEL: { x: number; z: number; r: number; soft: number; y: number }[] = [
  { x: VILLAGE.x, z: VILLAGE.z, r: 17.6, soft: 5, y: VY }, { x: -68.2, z: -83.8, r: 6.6, soft: 4.5, y: 1.5 }, { x: CAVE.x + 0.5, z: CAVE.z + 1.2, r: 5.4, soft: 6, y: CAVE_Y }, ...DEF.camps.map((c, k) => ({ ...c, r: c.r + 0.3, soft: 5, y: CAMP_Y[k] })),
];

type Line = [number, number][];
/** Tarnlight Lodge: centre, where its front looks, level of its plot, and the middle of its clearing. */
export const LODGE = { x: -68.6, z: -82.8, yaw: 2.85, y: 1.5, glade: { x: -67.6, z: -88.6 } };
const ls = Math.sin(LODGE.yaw), lc = Math.cos(LODGE.yaw);
export const lodgeLocal = (x: number, z: number) => { const dx = x - LODGE.x, dz = z - LODGE.z; return { x: dx * lc - dz * ls, z: dx * ls + dz * lc }; };
export const lodgeWorld = (x: number, z: number): [number, number] => [LODGE.x + x * lc + z * ls, LODGE.z - x * ls + z * lc];
export const LODGE_PATH: Line = [[-75.6, -90.2], [-73.2, -91.3], [-70.4, -91.7], [-67.8, -91.0], [-65.9, -89.6], lodgeWorld(-1.75, 5.7)];
/** Ground the lodge and its clearing claim from the forest. */
export const inGlade = (x: number, z: number) => { if (x > -58 || x < -76 || z > -76 || z < -101) return false; const q = lodgeLocal(x, z); return ((q.x > -6.4 && q.x < 5.2 && q.z > -3.7 && q.z < 6.5) || ((x + 67.6) / 6) ** 2 + ((z + 92.6) / 7.8) ** 2 < 1 || Math.hypot(x + 73.4, z + 89.8) < 1.7) && trailD(x, z) > 1.2 && (tarnD(x, z) > 5.6 || (q.x > -3.6 && q.z < 8)); };
/** Trails, main way first. */
export const TRAILS: Line[] = [
  [[-2, -45], [-8, -44], [-14, -44.6], [-21, -46.2], [-28, -49.6], [-35, -52], [-41, -56.4], [-45, -62], [-48.6, -68], [-53, -70.6], [-58, -70.3], [-62.8, -68.4], [-67, -66.6], [-72, -64.2], [-76.4, -61.8]],
  [[-48.6, -68], [-49.4, -74], [-47.4, -80], [-45, -86], [-44, -93], [-45.6, -99.6]],
  [[-76.4, -61.8], [-77, -69], [-76.4, -77], [-75.4, -84], [-76.6, -92], [-79, -99.2], [-80, -102]],
  [[-32, -51], [-33.6, -56], [-32.6, -60]], [[-19, -45.6], [-22.4, -41], [-25.4, -38.2]], [[-56.6, -70.3], [-58, -67.6]], [[-79, -60.5], [-84.6, -56], [-88.4, -53.8]],
];
const segD = (x: number, z: number, a: readonly number[], b: readonly number[]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return { d: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t }; };
export const lineD = (l: Line, x: number, z: number) => { let m = 1e9; for (let k = 1; k < l.length; k++) m = Math.min(m, segD(x, z, l[k - 1], l[k]).d); return m; };
/** Distance to the nearest trail; side paths count as narrower. */
export const trailD = (x: number, z: number) => { let m = 1e9; TRAILS.forEach((l, k) => { m = Math.min(m, lineD(l, x, z) + (k > 2 ? 0.45 : 0)); }); return m; };

/** Stream from the north hills to the tarn: x, z, water level. */
export const STREAM: P[] = [[-47, -22, 10.6], [-50, -29, 8.9], [-53.4, -37, 6.3], [-56.2, -44.5, 4.1], [-57.6, -48.8, 3.5], [-58.4, -50.7, 1.38], [-59.8, -55.5, 1.24], [-62, -61.5, 1.15], [-62.8, -68, 1.08], [-61.9, -75, 0.98], [-60.4, -80.6, 0.88], [-60, -84, TARN.y]];
export function streamAt(x: number, z: number): { d: number; y: number } {
  let d = 1e9, y = 0; for (let k = 1; k < STREAM.length; k++) { const a = STREAM[k - 1], b = STREAM[k], s = segD(x, z, a, b); if (s.d < d) { d = s.d; y = lerp(a[2], b[2], s.t); } } return { d, y };
}
export const tarnD = (x: number, z: number) => Math.hypot((x - TARN.x) * 0.95, (z - TARN.z) * 0.85);

export const BRIDGE = { x: -62.8, z: -68.4, yaw: Math.atan2(-0.92, 0.39), half: 2.9, w: 2.7, y: VY, rise: 0.52 };
const bs = Math.sin(BRIDGE.yaw), bc = Math.cos(BRIDGE.yaw);
/** Along and across the bridge. */
export const bridgeLocal = (x: number, z: number) => { const dx = x - BRIDGE.x, dz = z - BRIDGE.z; return { s: dx * bs + dz * bc, a: dx * bc - dz * bs }; };
export const bridgeY = (s: number) => BRIDGE.y + 0.015 + BRIDGE.rise * (1 - (s / BRIDGE.half) ** 2);

const cs = Math.sin(CAVE.yaw), cc = Math.cos(CAVE.yaw);
/** s: metres behind the cave point, into the rock; a: metres to the side. */
export const caveLocal = (x: number, z: number) => { const dx = x - CAVE.x, dz = z - CAVE.z; return { s: -(dx * cs + dz * cc), a: dx * cc - dz * cs }; };
export const caveWorld = (s: number, a: number): [number, number] => [CAVE.x - s * cs + a * cc, CAVE.z - s * cc - a * cs];
export const STAIR = { s0: 1.3, tread: 0.52, rise: 0.155, half: 2.0, n: 27 };
/** Top of the stair at s, with the edge of each step worn round. */
export function stairY(s: number): number {
  const q = (s - STAIR.s0) / STAIR.tread; if (q <= 0) return CAVE_Y; const n = Math.floor(q), f = (q - n) * STAIR.tread; return CAVE_Y - (n + smooth(-0.03, 0.05, f)) * STAIR.rise;
}

/** Rock faces along the edge: angle range (0 = north, clockwise seen from above is +x) on one of the circles. */
export const CRAGS: { c: { x: number; z: number; r: number }; a0: number; a1: number; top: number; seed: number }[] = [
  { c: WILDS[5], a0: 2.05, a1: 5.15, top: 12.5, seed: 3 }, { c: WILDS[3], a0: 2.1, a1: 4.2, top: 7, seed: 31 }, { c: WILDS[4], a0: 4.15, a1: 5.2, top: 6, seed: 57 }, { c: WILDS[1], a0: 5.7, a1: 6.75, top: 4.5, seed: 74 },
];
const TAU = Math.PI * 2;
/** raw: as first laid out, before the bamboo way opened one end of a face. */
export function cragTop(k: number, a: number, raw = false): number {
  const g = CRAGS[k], q = a < g.a0 - 0.5 ? a + TAU : a, w = (raw || k !== 1 ? 1 : smooth(2.85, 3.3, q)) * smooth(g.a0, g.a0 + 0.42, q) * smooth(g.a1, g.a1 - 0.42, q); return w * g.top * (0.86 + nHill(q * 60, g.seed) * 0.5);
}
/** How much of the edge here is rock face, 0..1. */
export function cragK(x: number, z: number): number { let m = 0; CRAGS.forEach((g, k) => { const a = Math.atan2(x - g.c.x, z - g.c.z), e = Math.hypot(x - g.c.x, z - g.c.z) - g.c.r; if (e < 11) m = Math.max(m, smooth(1.5, 4, cragTop(k, a < 0 ? a + TAU : a))); }); return m; }
function cragLift(x: number, z: number, wd: number): number {
  let m = 0; if (wd > 0.8 && wd < 60) CRAGS.forEach((g, k) => { const dx = x - g.c.x, dz = z - g.c.z, a = Math.atan2(dx, dz), t = cragTop(k, a < 0 ? a + TAU : a), e = Math.hypot(dx, dz) - g.c.r; if (t > m) m = Math.max(m, t * smooth(3.0, 5.4, e) * smooth(0.6, 2.4, wd) * smooth(40, 14, e)); }); return m;
}

/** Peaks behind the wood: west and south only, so the camp keeps its view. */
export function mountainY(x: number, z: number, wd: number, w: number): number {
  const k = smooth(20, 80, w) * smooth(-26, -80, x), far = smooth(75, 165, wd); if (k <= 0) return 0;
  return k * (smooth(15, 80, wd) * (4 + nHill(x, z) * 5) + far * (10 + 105 * Math.pow(0.5 + nPeak(x, z) * 0.5, 1.7)));
}
/** Ground as designed. The drawn ground is this function sampled on a grid: use Land.height for anything that must touch it. */
export const groundY = (x: number, z: number): number => { const y = hillY(x, z); return z < -92 && x < 30 && walkD(x, z) > 0 ? natureY(x, z, y, wildD(x, z)) : y; };
function hillY(x: number, z: number): number {
  const d = landD(x, z), w = walkD(x, z), i = isleD(x, z); if (d < 0) return w < 0.6 ? -0.02 : Math.max(-3.2, d * 0.48);
  if (i > 0 && x > 25) return Math.min(1.3, i * 0.3);
  if (w <= 0) return 0;
  const wd = wildD(x, z), near = Math.min(w, wd), e = Math.max(0, near - 1.8);
  const low = 1 - 0.5 * smooth(-60, -84, x) * smooth(8, 0, wd - w); // gentle foothills behind the village keep the peaks in sight
  let y = Math.min(24, e * 0.34 + Math.pow(e, 1.35) * 0.035) * low * (0.95 + nHill(x, z) * 0.75) * smooth(0, 16, d) + (e > 0 ? nShore(x * 3, z * 3) * 0.35 * smooth(0, 3, e) : 0);
  const k = smooth(0, 9, w) * smooth(22, 6, wd - Math.min(0, w)); if (k <= 0) return y + mountainY(x, z, wd, w);
  let h = 0.35 + 2.3 * smooth(-0.5, 0.55, nRoll(x, z)); for (const l of LEVEL) { const q = Math.hypot(x - l.x, z - l.z); if (q < l.r + l.soft) h = lerp(h, l.y, smooth(l.r + l.soft, l.r, q)); }
  // A bank where the walkable land ends, so the edge reads as an edge.
  const tk = tarnD(x, z), bank = wd > 0 && wd < w ? (1.2 + 0.9 * noise(x * 0.3, z * 0.3)) * smooth(0.15, 3, wd) * smooth(5, 7.5, tk) * smooth(0, 5, w) * (1 - 0.85 * cragK(x, z)) : 0;
  y += h * k + bank + mountainY(x, z, wd, w) + cragLift(x, z, wd);
  if (tk < 7) y = lerp(TARN.y - 1.25, y, smooth(2.2, 6.4, tk));
  if (tk < 9 && x < -56) { const q = lodgeLocal(x, z); y = lerp(y, Math.max(y, LODGE.y), smooth(-5.8, -3.2, q.x) * smooth(8, 6.4, q.z) * smooth(-4.4, -3, q.z)); } // firm ground under the lodge, beside the water
  const st = streamAt(x, z); if (st.d < 2.6 && tk > 3) y = lerp(st.y - 0.42, Math.max(y, st.y + 0.15), smooth(0.55, 2.4, st.d));
  if (wd < 14 && x < -72 && z < -98) { const c = caveLocal(x, z); if (c.s > 1.0 && c.s < 17) y = lerp(Math.min(y, stairY(c.s + 0.3) - 0.5), y, smooth(0, 1, (Math.abs(c.a) - lerp(2.3, 3.0, smooth(4.5, 6, c.s))) / 0.45)); }
  return y;
}
/** What lies on the ground there: moss, gravel, water, and how much of the old forest floor is replaced. */
export function natSplat(x: number, z: number, wd: number): [number, number, number, number] {
  const da = bambooD(x, z), db = gorgeD(x, z), n1 = fbm(x * 0.35 + 7, z * 0.35), n2 = noise(x * 1.3, z * 1.3);
  if (db < da && db < 7) { const w = wayAt(WAY_B, x, z), a = Math.abs(w.d); return [smooth(2.2, 6.5, a + (n1 - 0.5) * 5) * 0.95, 1, smooth(4.6, 1.6, a + (n1 - 0.5) * 3), smooth(7, 5.4, db)]; }
  const w = wayAt(WAY_A, x, z), a = Math.abs(w.d), m = smooth(0.8, 1.9, a + (n2 - 0.5)) * smooth(6.4, 3.0, a + (n1 - 0.5) * 5); return [Math.max(m, smooth(0.52, 0.7, n1) * 0.8), smooth(2.1, 1.0, a + (n2 - 0.5) * 0.9) * 0.8, 0, smooth(12.5, 9, da) * smooth(0, 3.5, wd - da)];
}

// ---------- ground mesh ----------
const NX = 104, NZ = 138, X0 = -118, Z0 = -172, CX = 188 / NX, CZ = 250 / NZ, SUB = 4, FX = NX * SUB + 1, FZ = NZ * SUB + 1, fx = CX / SUB, fz = CZ / SUB;
export const COARSE = { nu: NX, nv: NZ, x: (u: number) => X0 + 188 * u, z: (v: number) => Z0 + 250 * v };
const C3 = { grassA: hex('#94b250'), grassB: hex('#5f8a48'), dirt: hex('#c2a06c'), sand: hex('#cfc096'), wet: hex('#6f8a70'), needles: hex('#77804a'), moss: hex('#6c8f45'), duff: hex('#94774e'), trail: hex('#c0a072'), earth: hex('#bda37b'), gravel: hex('#94917c'), rock: hex('#a5a49c'), rockB: hex('#c4bdae'), alp: hex('#7f9a52'), snow: [0.95, 0.97, 1] as RGB, silk: hex('#d8d6cf'), gold: hex('#b59a45') };
/** Ground colour by the camp and the lake. */
function campCol(p: P): RGB {
  const [x, y, z] = p, d = landD(x, z), w = walkD(x, z), n = fbm(x * 0.13, z * 0.13), n2 = noise(x * 0.5, z * 0.5);
  let c = mix3(C3.grassB, C3.grassA, smooth(0.32, 0.62, n)); if (w > 3) c = mix3(c, C3.needles, smooth(0.45, 0.7, noise(x * 0.09 + 5, z * 0.09)) * 0.6);
  const onPath = Math.abs(x - pathX(z)) + (n2 - 0.5) * 2.2, clear = Math.hypot(x + 3.5, z + 77) + (n2 - 0.5) * 3, pt = z > -104 && z < -50 ? smooth(3.0, 1.5, onPath) : 0, ct = smooth(7.6, 5, clear);
  c = mix3(c, C3.dirt, Math.max(pt, ct) * 0.88); c = mix3(c, C3.sand, smooth(1.5, 0.1, d + (n2 - 0.5)) * (w > -1.2 ? 1 : 0.2)); c = mix3(c, C3.wet, smooth(-0.4, -1.4, d)); const s = 0.92 + n2 * 0.16 - smooth(5, 16, y) * 0.08; return [c[0] * s, c[1] * s, c[2] * s];
}
export function groundCol(p: P, n: P): RGB {
  const [x, y, z] = p, wd = Math.min(wildD(x, z), natD(x, z)), td = x < 0 ? trailD(x, z) : 99, base = campCol(p); if (wd > 60 && y < 14) return base;
  const w = walkD(x, z), k = Math.max(smooth(24, 6, wd - Math.min(0, w)) * smooth(0, 7, w), smooth(-2, -40, x) * smooth(12, 30, y)), n1 = fbm(x * 0.17 + 9, z * 0.17), n2 = noise(x * 0.62, z * 0.62), n3 = noise(x * 1.9, z * 1.9);
  const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z), town = smooth(20, 13, vd + (n1 - 0.5) * 9);
  let c = mix3(C3.moss, C3.duff, smooth(0.42, 0.66, n1) * 0.75 * (1 - town)); c = mix3(c, C3.grassA, smooth(0.5, 0.72, noise(x * 0.12 + 30, z * 0.12)) * 0.55 + town * 0.35);
  for (const q of DEF.camps) c = mix3(c, mix3(C3.duff, C3.grassA, 0.45 + n2 * 0.4), smooth(q.r + 0.5, q.r - 3, Math.hypot(x - q.x, z - q.z) + (n2 - 0.5) * 3) * 0.7);
  c = mix3(c, C3.earth, smooth(8.4, 5.2, Math.hypot(x + 78, z + 60.5) + (n2 - 0.5) * 3) * 0.85);
  const mo = smooth(12, 5, Math.hypot(x + 46, z + 104) + n1 * 3); c = mix3(c, C3.silk, mo * 0.4 * smooth(0.35, 0.7, n2));
  if (x < -56 && z < -76) { const g = smooth(12, 5, Math.hypot(x - LODGE.glade.x, z - LODGE.glade.z)); c = mix3(c, C3.gold, g * 0.72); c = mix3(c, C3.trail, smooth(1.0, 0.45, lineD(LODGE_PATH, x, z) + (n2 - 0.5) * 0.7) * 0.8); }
  const st = streamAt(x, z), wetK = Math.max(smooth(2.3, 1.2, st.d + (n2 - 0.5) * 0.7), smooth(5.6, 4.2, tarnD(x, z) + (n2 - 0.5))); c = mix3(c, C3.gravel, wetK); const s0 = 1 - wetK * 0.18;
  const steep = smooth(0.80, 0.62, n[1]) * smooth(1, 3.5, wd); c = mix3(c, mix3(C3.rock, C3.rockB, n2), steep);
  if (y > 14) { c = mix3(c, C3.alp, smooth(14, 30, y) * (1 - steep) * 0.7); c = mix3(c, C3.rockB, smooth(38, 58, y + n1 * 16) * 0.8); c = mix3(c, C3.snow, smooth(60, 74, y + n1 * 18) * smooth(0.45, 0.7, n[1])); }
  c = mix3(base, c, k);
  const tr = smooth(1.75, 0.75, td + (n2 - 0.5) * 1.1 + (n3 - 0.5) * 0.4) * (1 - wetK) * smooth(-6, -10, x); c = mix3(c, C3.trail, tr * 0.86);
  const s = lerp(1, (0.86 + n2 * 0.16 + n3 * 0.12) * s0, k) * (1 - 0.14 * smooth(0.6, 0.1, Math.abs(td - 1.6)) * (tr > 0 ? 1 : 0)); return [c[0] * s, c[1] * s, c[2] * s];
}

const inNature = (x: number, z: number) => natD(x, z) < Math.min(wildD(x, z), 13);
export class Land {
  private fine = new Uint8Array(NX * NZ); private H = new Float32Array(FX * FZ).fill(NaN);
  /** Porches and other low platforms: local box, height above y = 0. */
  decks: { x: number; z: number; sin: number; cos: number; x0: number; x1: number; z0: number; z1: number; y: number }[] = [];
  constructor() {
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const x = X0 + (i + 0.5) * CX, z = Z0 + (j + 0.5) * CZ, c = caveLocal(x, z); if (wildD(x, z) < 5.2 || bambooD(x, z) < 13 || gorgeD(x, z) < 7 || (c.s > 0 && c.s < 19 && Math.abs(c.a) < 4.8)) this.fine[i * NZ + j] = 1; }
    const { H } = this, at = (a: number, b: number) => a * FZ + b, get = (a: number, b: number) => { const k = at(a, b); return Number.isNaN(H[k]) ? (H[k] = groundY(X0 + a * fx, Z0 + b * fz)) : H[k]; };
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) get(i * SUB, j * SUB);
    this.cells((i, j) => { for (let a = 0; a <= SUB; a++) for (let b = 0; b <= SUB; b++) get(i * SUB + a, j * SUB + b); });
    // Edges shared with a coarse cell follow its straight side, so there are no cracks.
    this.cells((i, j) => { const I = i * SUB, J = j * SUB; for (let q = 1; q < SUB; q++) { const t = q / SUB;
      if (!this.isFine(i - 1, j)) H[at(I, J + q)] = lerp(H[at(I, J)], H[at(I, J + SUB)], t); if (!this.isFine(i + 1, j)) H[at(I + SUB, J + q)] = lerp(H[at(I + SUB, J)], H[at(I + SUB, J + SUB)], t);
      if (!this.isFine(i, j - 1)) H[at(I + q, J)] = lerp(H[at(I, J)], H[at(I + SUB, J)], t); if (!this.isFine(i, j + 1)) H[at(I + q, J + SUB)] = lerp(H[at(I, J + SUB)], H[at(I + SUB, J + SUB)], t); } });
  }
  isFine(i: number, j: number) { return i >= 0 && j >= 0 && i < NX && j < NZ && this.fine[i * NZ + j] === 1; }
  /** True where a cell of the coarse sheet is replaced by the fine mesh. */
  skip = (a: number, b: number) => this.isFine(a, b);
  private cells(f: (i: number, j: number) => void) { for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (this.fine[i * NZ + j]) f(i, j); }
  /** Height of the drawn ground, triangle by triangle. */
  ground(x: number, z: number): number {
    const u = (x - X0) / CX, v = (z - Z0) / CZ, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX || j >= NZ) return x < 0 ? groundY(x, z) : 0;
    const st = this.isFine(i, j) ? 1 : SUB, a0 = st === 1 ? Math.min(FX - 2, Math.floor((x - X0) / fx)) : i * SUB, b0 = st === 1 ? Math.min(FZ - 2, Math.floor((z - Z0) / fz)) : j * SUB, p = ((x - X0) / fx - a0) / st, q = ((z - Z0) / fz - b0) / st, H = this.H;
    const h00 = H[a0 * FZ + b0], h10 = H[(a0 + st) * FZ + b0], h11 = H[(a0 + st) * FZ + b0 + st], h01 = H[a0 * FZ + b0 + st];
    return p > q ? h00 + (h10 - h00) * p + (h11 - h10) * q : h00 + (h11 - h01) * p + (h01 - h00) * q;
  }
  /** What people stand on: ground, bridge, porches and the cave stair. Flat on the older parts of the floor. */
  height = (x: number, z: number): number => {
    if (x > 70 || walkD(x, z) <= 0 || (Math.abs(x) <= 11 && z > -58 && z < -15) || Math.hypot(x, z) <= LAYOUT.arena.r) return 0;
    if (x < -70 && z < -100) { const c = caveLocal(x, z); if (c.s > STAIR.s0 && c.s < STAIR.s0 + STAIR.n * STAIR.tread && Math.abs(c.a) < STAIR.half) return stairY(c.s); if (c.s > -0.87 && c.s <= STAIR.s0 && Math.abs(c.a) < 2.72) return Math.max(CAVE_Y + 0.012, this.ground(x, z)); }
    let y = this.ground(x, z); if (x > -8) return Math.max(0, y);
    if (Math.abs(x - BRIDGE.x) < 4 && Math.abs(z - BRIDGE.z) < 4) { const b = bridgeLocal(x, z); if (Math.abs(b.s) < BRIDGE.half && Math.abs(b.a) < BRIDGE.w / 2) y = Math.max(y, bridgeY(b.s)); }
    for (const d of this.decks) { const dx = x - d.x, dz = z - d.z, lx = dx * d.cos - dz * d.sin, lz = dx * d.sin + dz * d.cos; if (lx > d.x0 && lx < d.x1 && lz > d.z0 && lz < d.z1) y = Math.max(y, d.y); }
    return y;
  };
  /** The ground of the bamboo way and the gorge: patches of about 20 m, with what covers them in 'splat'. */
  buildNature(mat: Material, scene: Scene): { mesh: Mesh; x: number; z: number; r: number }[] {
    type O = { p: number[]; n: number[]; c: number[]; u: number[]; s: number[]; i: number[]; id: Map<number, number> }; const by = new Map<string, O>(), { H } = this, hAt = (a: number, b: number, k: number) => { const v = H[a * FZ + b]; return Number.isNaN(v) ? H[k] : v; };
    const vert = (o: O, a: number, b: number): number => { const k = a * FZ + b, had = o.id.get(k); if (had !== undefined) return had; const x = X0 + a * fx, z = Z0 + b * fz, y = H[k]; let nx = -(hAt(a + 1, b, k) - hAt(a - 1, b, k)) / (2 * fx), nz = -(hAt(a, b + 1, k) - hAt(a, b - 1, k)) / (2 * fz); const l = 1 / Math.hypot(nx, 1, nz); nx *= l; nz *= l; const c = groundCol([x, y, z], [nx, l, nz]), id = o.p.length / 3; o.p.push(x, y, z); o.n.push(nx, l, nz); o.c.push(c[0], c[1], c[2], 1); o.u.push(x * 0.2, z * 0.2); o.s.push(...natSplat(x, z, wildD(x, z))); o.id.set(k, id); return id; };
    this.cells((i, j) => { const cx = X0 + (i + 0.5) * CX, cz = Z0 + (j + 0.5) * CZ; if (!inNature(cx, cz)) return; const key = Math.floor(cx / 22) + ',' + Math.floor(cz / 22); let o = by.get(key); if (!o) by.set(key, (o = { p: [], n: [], c: [], u: [], s: [], i: [], id: new Map() })); for (let a = 0; a < SUB; a++) for (let b = 0; b < SUB; b++) { const A = i * SUB + a, B = j * SUB + b, v00 = vert(o, A, B), v10 = vert(o, A + 1, B), v11 = vert(o, A + 1, B + 1), v01 = vert(o, A, B + 1); o.i.push(v00, v10, v11, v00, v11, v01); } });
    return [...by.values()].map((o, k) => { const m = new Mesh('natGround' + k, scene), d = new VertexData(); d.positions = o.p; d.normals = o.n; d.colors = o.c; d.uvs = o.u; d.indices = o.i; d.applyToMesh(m); m.setVerticesData('splat', o.s, false, 4); m.setVerticesData('torch', new Float32Array(o.p.length / 3 * 2), false, 2); m.material = mat; const e = m.getBoundingInfo().boundingSphere; return { mesh: m, x: e.centerWorld.x, z: e.centerWorld.z, r: e.radiusWorld }; });
  }
  /** The fine ground, one mesh per circle of the wilds. */
  build(name: string, mat: Material, scene: Scene, lamps: Lamp[]): Mesh[] {
    const n = WILDS.length, out = WILDS.map(() => ({ p: [] as number[], n: [] as number[], c: [] as number[], u: [] as number[], t: [] as number[], i: [] as number[], id: new Map<number, number>() })), { H } = this;
    const hAt = (a: number, b: number, a1: number, b1: number) => { const v = H[a1 * FZ + b1]; return Number.isNaN(v) ? H[a * FZ + b] : v; };
    const vert = (o: (typeof out)[0], a: number, b: number): number => {
      const k = a * FZ + b, had = o.id.get(k); if (had !== undefined) return had; const x = X0 + a * fx, z = Z0 + b * fz, y = H[k];
      let nx = -(hAt(a, b, a + 1, b) - hAt(a, b, a - 1, b)) / (2 * fx), nz = -(hAt(a, b, a, b + 1) - hAt(a, b, a, b - 1)) / (2 * fz); const l = 1 / Math.hypot(nx, 1, nz); nx *= l; nz *= l;
      const c = groundCol([x, y, z], [nx, l, nz]); let lit = 0; for (const q of lamps) { const d = Math.hypot(q.x - x, q.y - y, q.z - z); if (d < q.r) { const f = 1 - d / q.r; lit += q.k * f * f * (0.25 + 0.75 * Math.max(0, (q.y - y) / (d || 1))); } }
      const id = o.p.length / 3; o.p.push(x, y, z); o.n.push(nx, l, nz); o.c.push(c[0], c[1], c[2], 1); o.u.push(x * 0.2, z * 0.2); o.t.push(0, lit); o.id.set(k, id); return id;
    };
    this.cells((i, j) => { const cx = X0 + (i + 0.5) * CX, cz = Z0 + (j + 0.5) * CZ; if (inNature(cx, cz)) return; const o = out[nearestWild(cx, cz)]; for (let a = 0; a < SUB; a++) for (let b = 0; b < SUB; b++) { const A = i * SUB + a, B = j * SUB + b, v00 = vert(o, A, B), v10 = vert(o, A + 1, B), v11 = vert(o, A + 1, B + 1), v01 = vert(o, A, B + 1); o.i.push(v00, v10, v11, v00, v11, v01); } });
    return out.slice(0, n).filter((o) => o.i.length).map((o, k) => { const m = new Mesh(name + k, scene), d = new VertexData(); d.positions = o.p; d.normals = o.n; d.colors = o.c; d.uvs = o.u; d.indices = o.i; d.applyToMesh(m); m.setVerticesData('torch', o.t, false, 2); m.material = mat; m.isPickable = false; return m; });
  }
}
export const inCamp = (x: number, z: number, pad: number) => DEF.camps.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + pad);
export const near = (x: number, z: number, l: readonly V2[], r: number) => l.some((q) => Math.hypot(x - q.x, z - q.z) < r);
