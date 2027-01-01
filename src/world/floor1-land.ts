import { FLOORS } from '../core/data';
import { n3 } from './citadel';
import { clamp, smooth } from './floor1-geo';
import { valeGround } from './floor1-vale-plan';
import { LODGES } from '../core/lodge';
import { wayOf } from './forest-way';

/** Windfall Downs and Hollowbrook: the shape of the ground west of the road. Everything here is plain numbers. */
const F = FLOORS[1];
export const V = F.village, CAVE = F.cave;
const hyp = Math.hypot;
const OPEN = F.wilds.slice(0, 7);
/** Distance outside the open downs; negative inside. The old wood has a ground of its own. */
export const wildD = (x: number, z: number): number => { let d = 1e9; for (const c of OPEN) d = Math.min(d, hyp(x - c.x, z - c.z) - c.r); return d; };

/** Footpaths, as polylines: the main way to the village, then the cave, then the stag's hollow. */
export const PATHS: [number, number][][] = [
  [[-9, -44], [-15, -44.5], [-24, -46], [-33, -50.5], [-42, -53], [-52, -58.5], [-62, -64.5], [-72, -62.5], [-84, -56.5], [-95, -54], [-104, -51]],
  [[-110, -56], [-110.5, -66], [-110, -76], [-113.4, -87.5]],
  [[-64, -67], [-70, -76], [-76.5, -84.5]],
  [[-110.4, -64.5], [-113.2, -67.5], [-116.4, -69.6], [-118, -72]],
];
/** The way through the old wood, and the trodden track that leads to it from the hollow. */
export const WOOD_LINE: [number, number][] = [[-68, -99.5], [-63.5, -107], [-64.5, -116.5], [-71.5, -124.5], [-74, -134], [-68.5, -143.5], [-59, -149.5], [-50, -156], [-46, -165]];
const WOOD = wayOf(WOOD_LINE), TRACK: [number, number][] = [[-77, -85], [-74.5, -91], [-71.5, -96], [-68, -99.5]];
/** Metres from the middle of the way through the wood. The hollow keeps its own grass, so distances grow quickly there. */
export const woodA = (x: number, z: number): number => (x < -140 || x > 20 || z > -40 ? 99 : Math.max(Math.abs(WOOD.at(x, z).d), 14 + (12.2 - hyp(x + 76, z + 86)) * 2));
const segD = (x: number, z: number, a: [number, number], b: [number, number]): number => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return hyp(x - a[0] - dx * t, z - a[1] - dz * t); };
export const pathD = (x: number, z: number): number => { let d = 1e9; for (const p of PATHS) for (let i = 1; i < p.length; i++) d = Math.min(d, segD(x, z, p[i - 1], p[i])); return d + n3(x * 0.3, 21, z * 0.3) * 0.5; };

export const trackD = (x: number, z: number): number => { let d = 1e9; for (let i = 1; i < TRACK.length; i++) d = Math.min(d, segD(x, z, TRACK[i - 1], TRACK[i])); return d + n3(x * 0.3, 21, z * 0.3) * 0.5; };
const roll = (x: number, z: number) => smooth(-15, -58, x) * 1.6 + smooth(-88, -104, x) * 1.7 + smooth(-14, -26, x) * (n3(x * 0.045, 31, z * 0.045) * 2.3 + n3(x * 0.1, 33, z * 0.1) * 0.35);
/** Level ground: fights, the village green, the cave's forecourt. */
const LEVEL = [...F.camps.map((c) => ({ x: c.x, z: c.z, r: c.r - 0.6, e: 6 })), { x: V.x, z: V.z, r: 19.5, e: 5 }, { x: CAVE.x + 1, z: CAVE.z + 3, r: 5, e: 5 }].map((c) => ({ ...c, y: roll(c.x, c.z) }));
const meadow = (x: number, z: number): number => { let y = roll(x, z); for (const c of LEVEL) { const w = smooth(c.r + c.e, c.r, hyp(x - c.x, z - c.z)); y += (c.y - y) * w; } return y; };
const ridge = (x: number, z: number) => { const a = 1 - Math.abs(n3(x * 0.012, 41, z * 0.012)) * 1.5, b = 1 - Math.abs(n3(x * 0.034, 43, z * 0.034)) * 1.6; return clamp(a) * 0.72 + clamp(b) * 0.28; };
/** A hollow way: flat between the trunks, then banks and wooded hills on both sides, so there is no sky between the trees. */
const YARD = { x: LODGES[1].x, z: LODGES[1].z - 2, r: LODGES[1].r + 0.1, y: 4.3 };
/** The guildhouse stands on a terrace halfway up to the cave. Laid over everything else, because the hill behind belongs to the next valley. */
export function terrace(x: number, z: number, y: number): number { const d = hyp(x - YARD.x, z - YARD.z); return d > YARD.r + 5.5 ? y : y + (YARD.y - y) * smooth(YARD.r + 5.5, YARD.r, d); }
export function wildGround(x: number, z: number, old: number): number {
  const y = downs(x, z, old), a = woodA(x, z); if (a > 46) return y;
  const k = smooth(46, 31, a) * smooth(36, 50, hyp(x, z + 78)) * smooth(-13, -22, x) * smooth(-1, 5, wildD(x, z)), n = n3(x * 0.06, 141, z * 0.06);
  return y + (meadow(x, z) + smooth(2, 9, a) * (0.35 + n * 0.8) + smooth(8, 25, a) * (11.5 + n * 5) - y) * k;
}
/** Land beside and beyond the wilds. `old` is the ground the floor had before, near the town. */
function downs(x: number, z: number, old: number): number {
  const w = wildD(x, z); if (w > 90) return old;
  const near = meadow(x, z), out = Math.max(0, w);
  // South and west rise into mountains; the north side breaks off above the clouds.
  const south = smooth(-94, -122, z) * smooth(-14, -52, x), west = smooth(-126, -150, x), m = Math.max(south, west) * smooth(1, 26, w);
  const cliff = smooth(-52, -40, z) * (1 - west * 0.7);
  let y = near + smooth(0, 14, out) * (1.2 + n3(x * 0.05, 45, z * 0.05) * 3.4) * (1 - cliff) + m * (6 + 62 * ridge(x, z) * smooth(4, 60, w));
  y -= Math.max(0, out - 3.5 - n3(x * 0.07, 47, z * 0.07) * 3) * 3.6 * cliff;
  const t = smooth(3, 22, w) * smooth(-74, -40, x);
  return Math.max(-52, y + (old - y) * t);
}

/** The drawn ground is a grid; people stand on the same grid, so feet and grass agree with it. */
const X0 = -214, Z0 = -196, STEP = 1.25, NX = 162, NZ = 164;
export function landGrid(ground: (x: number, z: number) => number) {
  const H = new Float32Array((NX + 1) * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = X0 + i * STEP, z = Z0 + j * STEP; H[j * (NX + 1) + i] = terrace(x, z, valeGround(x, z, ground(x, z))); }
  const at = (i: number, j: number) => H[j * (NX + 1) + i];
  return {
    x0: X0, x1: X0 + NX * STEP, z0: Z0, z1: Z0 + NZ * STEP, nx: NX, nz: NZ,
    height(x: number, z: number): number {
      const u = clamp((x - X0) / STEP, 0, NX - 1e-4), v = clamp((z - Z0) / STEP, 0, NZ - 1e-4), i = u | 0, j = v | 0, a = u - i, b = v - j;
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    },
  };
}
