import { FLOORS } from '../core/data';
import type { Circle } from '../core/types';
import { n3 } from './citadel';
import { clamp, smooth } from './floor1-geo';
import { wildD, wildGround } from './floor1-land';
import { valeGround } from './floor1-vale-plan';
import { wayOf } from './forest-way';

/**
 * Larkmere: farm country west of Hollowbrook, up to the Counting Stones. Where everything lies, as plain numbers:
 * no meshes here, so the ground and the obstacles are known before anything is drawn.
 */
const F = FLOORS[1], hyp = Math.hypot;
/** The farm's circles come after the downs (7) and the old wood (15) in data.ts. */
export const LAND: Circle[] = F.wilds.slice(22, 36);
/** West of this line the ground, the grass and the edges belong to the farms. It lies on the grid of floor1-land.ts. */
export const FARM_X = -126.5;
/** Metres outside the farm country; negative inside. */
export const farmD = (x: number, z: number): number => { let d = 1e9; for (const c of LAND) d = Math.min(d, hyp(x - c.x, z - c.z) - c.r); return d; };
/** The same, with the village and the downs counted as open land too. */
export const openD = (x: number, z: number): number => Math.min(farmD(x, z), wildD(x, z));

type Line = [number, number][];
export const STREAM = wayOf([[-180, -121], [-184, -111], [-187, -99], [-190, -87], [-188, -75], [-193, -63], [-190.6, -50], [-195, -38], [-192, -27], [-194.5, -14]] as Line);
export const LANES = [
  [[-112.8, -42.6], [-116.4, -39.6], [-121.2, -38.2], [-125, -38.9], [-129, -40.4], [-134.5, -43], [-143, -47.2], [-154, -48.6], [-165, -50], [-177, -51.5], [-185, -55], [-191.8, -56.4], [-199, -57.6], [-206, -62], [-210, -71], [-216, -81], [-221.5, -90], [-219, -99], [-211, -104.5]],
  [[-160, -49.4], [-163.4, -55], [-165.5, -59.6]],
  [[-172, -50.8], [-174.5, -46], [-176, -40]],
  [[-206, -62], [-213, -59.5], [-221, -57]],
  [[-209, -108], [-204, -112], [-198.5, -111.5]],
].map((l) => wayOf(l as Line));
/** Metres from the middle of the nearest lane. */
export const laneD = (x: number, z: number): number => { let d = 99; for (const l of LANES) { const a = Math.abs(l.at(x, z).d); if (a < d) d = a; } return d; };

/** Ground that the plants of the old west leave alone: the farms, and the lane through the village to them. */
export const farmland = (x: number, z: number): boolean => x < FARM_X || (x < -113 && z > -44 && z < -35 && Math.abs(LANES[0].at(x, z).d) < 1.5);

export interface Field { kind: 'wheat' | 'plough' | 'cabbage' | 'pumpkin'; x: number; z: number; w: number; d: number }
export const FIELDS: Field[] = [
  { kind: 'wheat', x: -147, z: -57.8, w: 18, d: 12.4 }, { kind: 'plough', x: -148.4, z: -37, w: 15, d: 9.6 }, { kind: 'cabbage', x: -164, z: -39.6, w: 9, d: 10 },
  { kind: 'wheat', x: -178.4, z: -65, w: 14, d: 12 }, { kind: 'pumpkin', x: -186.2, z: -46.4, w: 5, d: 6.4 },
];
/** Metres outside a field; negative inside. */
export const fieldD = (f: Field, x: number, z: number): number => Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2);
export const cropD = (x: number, z: number): number => { let d = 99; for (const f of FIELDS) d = Math.min(d, fieldD(f, x, z)); return d; };

export const MILL = { x: -165, z: -66.5, yaw: 0.95 }, HOUSE = { x: -182.6, z: -36.6, yaw: 2.5 }, BARN = { x: -170.2, z: -32.4, yaw: Math.PI }, RING = { x: -209.5, z: -107, r: 5.6 }, VIEW = { x: -197.5, z: -112 };
export const CAMP = { x: -229, z: -55, r: 9 }, CROW = { x: -150.6, z: -59.6 }, SPAN = { x: -191.8, z: -56.4, yaw: Math.PI / 2 - 0.13, half: 5, w: 1.75 };
export const ORCHARD: { x: number; z: number }[] = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (i + j < 6) ORCHARD.push({ x: -143.6 - i * 4.1 + (j % 2) * 0.7, z: -67.6 - j * 3.9 });

const LEVEL = [{ x: CAMP.x, z: CAMP.z, r: CAMP.r - 0.4, e: 7 }, { x: -177, z: -39.6, r: 11.5, e: 8 }, { x: RING.x, z: RING.z, r: 7, e: 6 }, { x: VIEW.x, z: VIEW.z, r: 2.5, e: 5 }];
const hills = (x: number, z: number): number => 3.6 + n3(x * 0.017, 211, z * 0.017) * 2.8 + n3(x * 0.05, 213, z * 0.05) * 0.7
  + 16 * smooth(50, 6, hyp(x + 208, z + 109)) * (0.93 + 0.12 * n3(x * 0.07, 215, z * 0.07)) + 4.2 * smooth(19, 4, hyp(x - MILL.x, z - MILL.z));
const flat = LEVEL.map((c) => ({ ...c, y: hills(c.x, c.z) }));
const land = (x: number, z: number): number => { let y = hills(x, z); for (const c of flat) { const d = hyp(x - c.x, z - c.z); if (d < c.r + c.e) y += (c.y - y) * smooth(c.r + c.e, c.r, d); } return y; };
/** Height of the water, every metre along the stream: always downhill. */
const WATER: number[] = []; for (let s = 0, y = 99; s <= Math.ceil(STREAM.len); s++) { const [x, z] = STREAM.along(s, 0); y = Math.min(y - 0.012, land(x, z) - 0.95); WATER.push(y); }
const SURFACE = WATER.map((_, i) => { let a = 0; for (let k = -3; k <= 3; k++) a += WATER[clamp(i + k, 0, WATER.length - 1)]; return a / 7; });
export const waterY = (s: number): number => { const v = clamp(s, 0, SURFACE.length - 1.001), i = v | 0; return SURFACE[i] + (SURFACE[i + 1] - SURFACE[i]) * (v - i); };
const ridge = (x: number, z: number): number => { const a = 1 - Math.abs(n3(x * 0.012, 241, z * 0.012)) * 1.5, b = 1 - Math.abs(n3(x * 0.034, 243, z * 0.034)) * 1.6; return clamp(a) * 0.72 + clamp(b) * 0.28; };

/** Ground of the farm country and round it, blended into the old ground beside the village. */
export function farmGround(x: number, z: number, old: number): number {
  const near = wildD(x, z), k = smooth(0.5, 9, near) * smooth(FARM_X, FARM_X - 7, x), farm = farmD(x, z); let before = k < 1 ? wildGround(x, z, old) : 0, y = land(x, z);
  // The old edge above the clouds ran through what is now the way in.
  if (farm < 5) before += Math.max(0, y - before) * smooth(5, 0.5, farm) * smooth(FARM_X, FARM_X - 2.5, x);
  if (k <= 0) return before; const w = Math.min(farm, near), out = Math.max(0, w);
  const cliff = smooth(-37, -28, z), m = Math.max(smooth(-88, -116, z), smooth(-226, -250, x)) * smooth(2, 30, w) * (1 - cliff * 0.8);
  y += smooth(0, 14, out) * (1.4 + n3(x * 0.05, 245, z * 0.05) * 3.2) * (1 - cliff) + m * (4 + 27 * ridge(x, z) * smooth(6, 64, w));
  // Rough steps in the upland, away from the way up.
  const up = smooth(10, 14, y) * smooth(2.4, 5, laneD(x, z)) * smooth(7.5, 11, hyp(x - RING.x, z - RING.z)); if (up > 0) { const h = 1.5, q = y / h, f = q - Math.floor(q); y += up * 0.62 * h * (smooth(0.3, 0.75, f) - f); }
  const s = STREAM.at(x, z), a = Math.abs(s.d); if (a < 7) { const wy = waterY(s.s), bed = wy - 0.3 + n3(x * 0.6, 247, z * 0.6) * 0.07; y = bed + (Math.max(y, wy + 0.35) - bed) * smooth(1.2 + n3(s.s * 0.21, 249, 0) * 0.5, 6.2, a); }
  y -= Math.max(0, out - 3.5 - n3(x * 0.07, 47, z * 0.07) * 3) * 3.6 * cliff;
  y = Math.max(y, -52); return before + (y - before) * k;
}

/** The drawn ground: a grid, and people stand on the same grid. Same step and origin as floor1-land.ts. */
const STEP = 1.25, NX = 128, NZ = 164, X0 = FARM_X - NX * STEP, Z0 = -196;
export type FarmGrid = ReturnType<typeof farmGrid>;
export function farmGrid(old: (x: number, z: number) => number) {
  const H = new Float32Array((NX + 1) * (NZ + 1)); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = X0 + i * STEP, z = Z0 + j * STEP; H[j * (NX + 1) + i] = valeGround(x, z, farmGround(x, z, old(x, z)), smooth(13, 7, Math.abs(STREAM.at(x, z).d))); }
  const ground = (x: number, z: number): number => {
    const u = clamp((x - X0) / STEP, 0, NX - 1e-4), v = clamp((z - Z0) / STEP, 0, NZ - 1e-4), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * (NX + 1) + i, n = o + NX + 1;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[n] * (1 - a) + H[n + 1] * a) * b;
  };
  // The bridge carries people over the stream: its planks are the ground there.
  const c = Math.cos(SPAN.yaw), s = Math.sin(SPAN.yaw), end = (t: number) => ground(SPAN.x + s * t, SPAN.z + c * t), ya = end(-SPAN.half), yb = end(SPAN.half);
  const deck = (t: number): number => { const q = clamp(t / (2 * SPAN.half) + 0.5); return ya + (yb - ya) * q + Math.sin(Math.PI * q) * 0.55 + 0.06; };
  return { x0: X0, z0: Z0, nx: NX, nz: NZ, step: STEP, H, ground, deck, height(x: number, z: number): number {
    const dx = x - SPAN.x, dz = z - SPAN.z, t = dx * s + dz * c; if (Math.abs(t) > SPAN.half || Math.abs(dx * c - dz * s) > SPAN.w + 0.1) return ground(x, z); return Math.max(deck(t), ground(x, z));
  } };
}

/** Walls and fences: runs from a to b. Gaps are simply left out. */
export const RUNS: { kind: 'wall' | 'fence'; a: [number, number]; b: [number, number] }[] = [
  { kind: 'wall', a: [-138, -51.2], b: [-145, -51.2] }, { kind: 'wall', a: [-148.4, -51.2], b: [-156.6, -51.2] }, { kind: 'wall', a: [-156.6, -53], b: [-156.6, -64.4] }, { kind: 'wall', a: [-139.5, -64.8], b: [-148, -64.8] },
  { kind: 'fence', a: [-140.5, -42.3], b: [-148, -42.3] }, { kind: 'fence', a: [-151, -42.3], b: [-156.6, -42.3] }, { kind: 'fence', a: [-156.8, -41.4], b: [-156.8, -32.4] },
  { kind: 'fence', a: [-159.4, -45.4], b: [-168.4, -45.4] }, { kind: 'fence', a: [-171.4, -58.4], b: [-177, -58.4] }, { kind: 'fence', a: [-179.6, -58.4], b: [-185.2, -58.9] },
  { kind: 'fence', a: [-200, -50], b: [-207, -53.6] }, { kind: 'fence', a: [-209.4, -54.6], b: [-216.4, -52.4] },
];
/** Boulders one can climb round: x, z, size. */
export const BOULDERS: [number, number, number][] = [[-203.5, -73, 1.5], [-213.6, -73.6, 1.1], [-206.6, -83, 1.9], [-222.6, -80.6, 1.3], [-212.4, -90.5, 2.1], [-226.6, -94.4, 1.7], [-203, -98, 1.4], [-218.4, -108.6, 1.6], [-200.8, -104.6, 1.2], [-205, -90.8, 0.9], [-198.8, -66.8, 0.9], [-222.4, -66.6, 1.2], [-160.6, -72.8, 0.8], [-234.6, -46.6, 1.1]];
export const STACKS: [number, number, number][] = [[-160.8, -54.2, 1], [-187.6, -60.2, 0.9], [-163.4, -30.8, 0.95], [-203.6, -46.4, 1]];
/** The stones of the ring; the gap faces the way up. */
export const STONES = Array.from({ length: 9 }, (_, i) => { const a = 0.35 + i * 0.63 + (i > 3 ? 0.25 : 0); return { x: RING.x + Math.sin(a) * RING.r, z: RING.z + Math.cos(a) * RING.r, yaw: a, h: 2.3 + ((i * 7) % 5) * 0.27 }; });

/** Everything solid, as circles. */
export function farmColliders(): Circle[] {
  const out: Circle[] = [], add = (x: number, z: number, r: number) => out.push({ x, z, r }), box = (o: { x: number; z: number; yaw: number }, w: number, d: number) => { const r = d / 2, n = Math.max(2, Math.ceil((w - d) / (r * 0.8)) + 1), c = Math.cos(o.yaw), s = Math.sin(o.yaw); for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * Math.max(0, w - d), l = -d / 2; add(o.x + c * t + s * l, o.z - s * t + c * l, r); } for (const e of [-1, 1]) for (const f of [-0.6, 0.6 - d]) { const t = e * (w / 2 - 0.6); add(o.x + c * t + s * f, o.z - s * t + c * f, 0.65); } };
  add(MILL.x, MILL.z, 3.9); box(HOUSE, 7.6, 6.2); box(BARN, 9.4, 7); for (const t of ORCHARD) add(t.x, t.z, 0.4); add(CROW.x, CROW.z, 0.25);
  for (const [x, z, s] of BOULDERS) add(x, z, s * 0.92); for (const [x, z, s] of STACKS) add(x, z, 1.35 * s); for (const s of STONES) add(s.x, s.z, 0.55); add(RING.x, RING.z, 0.2);
  for (const r of RUNS) { const L = hyp(r.b[0] - r.a[0], r.b[1] - r.a[1]), n = Math.ceil(L / 0.85); for (let i = 0; i <= n; i++) add(r.a[0] + ((r.b[0] - r.a[0]) * i) / n, r.a[1] + ((r.b[1] - r.a[1]) * i) / n, r.kind === 'wall' ? 0.45 : 0.35); }
  const c = Math.cos(SPAN.yaw), s = Math.sin(SPAN.yaw); for (const e of [-1, 1]) for (let i = 0; i <= 14; i++) { const t = (i / 14 - 0.5) * 2 * (SPAN.half + 0.1); add(SPAN.x + s * t + c * e * (SPAN.w + 0.3), SPAN.z + c * t - s * e * (SPAN.w + 0.3), 0.36); }
  for (const p of props) add(p[0], p[1], p[2]); for (const p of POPLARS) add(p.x, p.z, 0.4); return out;
}
/** Barrels, a cart, a trough and the like: x, z, radius. floor1-farms.ts draws them here. */
export const props: [number, number, number][] = [[-176.2, -34.4, 0.45], [-177, -35, 0.45], [-164.2, -34.2, 0.5], [-180.6, -47, 1.3], [-174.4, -35.6, 0.9], [-131, -44.6, 0.25]];

/** Poplars along the main lane, wherever there is room for one. */
export const POPLARS: { x: number; z: number }[] = []; for (let s = 43, side = 1; s < 94; s += 4.6, side = -side) { const [x, z] = LANES[0].along(s, side * 4.1); if (cropD(x, z) > 1.1 && laneD(x, z) > 2.7 && farmD(x, z) < -1.5 && Math.abs(STREAM.at(x, z).d) > 4 && farmColliders().every((c) => hyp(c.x - x, c.z - z) > c.r + 0.9)) POPLARS.push({ x, z }); }

/** Where sounds of nature belong. `r` is how far each one carries, in metres. */
export interface SoundSpot { kind: 'stream' | 'cascade' | 'windmill' | 'sheep' | 'cow' | 'hens' | 'wheat' | 'leaves' | 'upland-wind'; x: number; z: number; r: number }
export const FARM_SOUNDS: SoundSpot[] = [
  ...[12, 24, 38, 50, 62, 74, 86, 98].filter((s) => s < STREAM.len).map((s): SoundSpot => { const [x, z] = STREAM.along(s, 0); return { kind: waterY(s - 4) - waterY(s + 4) > 1.6 ? 'cascade' : 'stream', x, z, r: 15 }; }),
  { kind: 'windmill', x: MILL.x, z: MILL.z, r: 20 }, { kind: 'wheat', x: -147, z: -57.8, r: 15 }, { kind: 'wheat', x: -178.4, z: -65, r: 13 },
  { kind: 'sheep', x: -209, z: -44, r: 24 }, { kind: 'cow', x: -169, z: -76, r: 20 }, { kind: 'hens', x: -177.5, z: -42.6, r: 12 }, { kind: 'leaves', x: -149, z: -71, r: 14 }, { kind: 'upland-wind', x: RING.x, z: RING.z, r: 26 }, { kind: 'upland-wind', x: VIEW.x, z: VIEW.z, r: 18 },
];
