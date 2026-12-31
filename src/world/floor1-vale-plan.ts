import { FLOORS } from '../core/data';
import type { Circle } from '../core/types';
import { n3 } from './citadel';
import { clamp, smooth } from './floor1-geo';
import { wayOf } from './forest-way';

/**
 * Amberfell: the golden hillside south of Larkmere's orchard, the Woven Cross where the birches fork the way, Hollin Abbey
 * and the chapel under the roots. Plain numbers only, so ground and obstacles are known before anything is drawn.
 */
const F = FLOORS[1], hyp = Math.hypot;
/** Its circles come after the downs, the old wood, Larkmere and the widened neck in data.ts. */
export const VALE: Circle[] = F.wilds.slice(37);
/** Metres outside the region; negative inside. */
export const valeD = (x: number, z: number): number => { if (z > -60 || x > -70 || x < -240) return 99; let d = 99; for (const c of VALE) { const q = hyp(x - c.x, z - c.z) - c.r; if (q < d) d = q; } return d; };
/** Ground that the plants of the older country leave alone. */
export const inVale = (x: number, z: number, pad = 13): boolean => z < -77 && valeD(x, z) < pad;

type Line = [number, number][];
/** The ways: up through the meadow, east to the abbey, west to the lookout. */
export const WAYS = [
  [[-158.3, -50.4], [-158.2, -54], [-158.7, -57], [-158.3, -66], [-157.9, -74], [-157.4, -82], [-154.6, -91], [-150.6, -99], [-151.5, -109], [-155.5, -118], [-153.5, -126], [-151, -132]],
  [[-151, -132], [-145.4, -136], [-139.6, -141.8], [-133.6, -146.2], [-128, -150.2]],
  [[-151, -132], [-157.6, -137.6], [-164.5, -143], [-170.5, -147.4], [-174.5, -149.6]],
].map((l) => wayOf(l as Line));
export const wayD = (x: number, z: number): number => { let d = 99; for (const w of WAYS) { const a = w.at(x, z), l = w.line, e = a.s <= 0 ? l[0] : a.s >= w.len ? l[l.length - 1] : null, q = e ? hyp(x - e.x, z - e.z) : Math.abs(a.d); if (q < d) d = q; } return d; };

/** Where the talking climber stands: 3 m round it are free. yaw looks down the way one comes up. */
export const CROSS = { x: -151.4, z: -134.6, r: 11, yaw: -0.24 };
/** Level ground for fights (FLOORS[1].camps). */
export const CAMP_A = { x: -137.5, z: -104.5, r: 8.5 }, CAMP_B = { x: -140.2, z: -141.6, r: 6.5 };
/** The abbey's own frame: s metres along the nave from the west front, d metres to the right (south). */
export const NAVE = { x: -132.5, z: -147, yaw: 2.182, y: 11 };
const fx = Math.sin(NAVE.yaw), fz = Math.cos(NAVE.yaw);
export const nave = (s: number, d: number): [number, number] => [NAVE.x + fx * s + fz * d, NAVE.z + fz * s - fx * d];
export const naveAt = (x: number, z: number): { s: number; d: number } => { const a = x - NAVE.x, b = z - NAVE.z; return { s: a * fx + b * fz, d: a * fz - b * fx }; };
export const BAY = 4.4, AISLE = 4.6;
export interface Piece { kind: string; s: number; d: number; /** Turn against the nave's direction. */ turn: number; ivy?: boolean; dy?: number; scale?: number }
/** Arcades (a bay lies along the nave), piers between them, the west front, low outer walls. */
export const PIECES: Piece[] = [
  { kind: 'gable', s: 0, d: 0, turn: 0, ivy: true },
  ...[['bay0', 'bay0', 'bay1', 'bay2'], ['bay1', 'bay2', '', 'bay1']].flatMap((row, k) => row.flatMap((kind, i): Piece[] => (kind ? [{ kind, s: BAY * (i + 0.72), d: k ? AISLE : -AISLE, turn: Math.PI / 2 + (i % 2 ? Math.PI : 0), ivy: true }] : []))),
  ...[0, 1, 2, 3, 4].flatMap((i): Piece[] => [-1, 1].map((e): Piece => ({ kind: e > 0 && i === 5 ? 'stump1' : 'pier', s: BAY * (i + 0.22), d: e * AISLE, turn: i * 1.57, ivy: (i + (e > 0 ? 1 : 0)) % 2 === 0 }))),
  { kind: 'stump1', s: BAY * 5.25, d: -AISLE, turn: 0.4 }, { kind: 'stump0', s: BAY * 5.25, d: AISLE, turn: 1.1 }, { kind: 'stump0', s: BAY * 6.1, d: -AISLE - 0.1, turn: 2 }, { kind: 'stump1', s: BAY * 6.2, d: AISLE + 0.2, turn: 0.2 },
  { kind: 'wall1', s: 4.6, d: -9.4, turn: Math.PI / 2, ivy: true }, { kind: 'wall0', s: 9.2, d: -9.4, turn: -Math.PI / 2, ivy: true }, { kind: 'wall1', s: 17, d: -9.5, turn: Math.PI / 2, ivy: true }, { kind: 'wall0', s: 21.6, d: -9.5, turn: Math.PI / 2 },
  { kind: 'wall0', s: 6.2, d: 9.4, turn: -Math.PI / 2, ivy: true }, { kind: 'wall0', s: 19.5, d: 9.3, turn: Math.PI / 2, ivy: true },
];
export const CHAPEL = (() => { const [x, z] = nave(35, 0); return { x, z, yaw: NAVE.yaw, y: NAVE.y + 0.35 }; })();
export const STATUE = nave(20.6, -7), CHEST = nave(30.2, -3.5);
export const RUBBLE: [kind: string, s: number, d: number, turn: number, r: number][] = [['rubble1', 11.4, 6.9, 0.4, 1.4], ['rubble0', 1.9, 6.6, 1.2, 0.9], ['drums', 15.4, 3.4, 0.5, 1.1], ['rubble0', 24.6, 6.6, 2.2, 0.9], ['rubble1', 25.2, -7.4, 1.1, 1.4], ['rubble0', -2.8, -4.9, 0.2, 0.9], ['drums', -4.4, 5.2, 2.1, 1.1], ['rubble0', 13, -7.2, 0.9, 0.8]];
/** Old jars that can be broken: s, d in the abbey. */
export const URNS: [number, number][] = [[27.6, 3.4], [28.3, 4.1], [17.8, -7.9], [18.6, -8.3], [7.2, 7.6], [30.8, 3.7]];

export const URN_R = 0.301;

// ---------- ground ----------
/** Heights the ground passes through. The meadow climbs, the abbey lies on a shelf over the clouds. */
const PTS: [x: number, z: number, y: number][] = [[-158, -80, 4.4], [-172, -84, 6.4], [-143, -86, 5.6], [-154.5, -91, 5.6], [-150, -103, 7.6], [-136, -104, 8.1], [-126, -108, 9.5], [-168, -104, 9.4], [-155, -118, 9.5], [-140, -120, 10.2], [-168, -122, 11.5], [-151, -132, 10.2], [-140, -141, 10.8], [-132, -147, 11], [-121, -155, 11], [-112, -161, 11.1], [-103.8, -167, 11.3], [-160, -140, 10.9], [-168, -146, 12.2], [-175, -150, 13.6], [-186, -140, 12], [-128, -132, 11.6], [-108, -146, 12.4]];
const LEVEL = [{ x: -137.5, z: -104.5, r: 8.2, e: 5, y: 8.1 }, { x: CROSS.x, z: CROSS.z, r: 4.2, e: 5, y: 10.2 }, { x: -140.2, z: -141.6, r: 6.2, e: 4, y: 10.75 }, { x: -175, z: -150, r: 3, e: 4, y: 13.6 }];
const shape = (x: number, z: number): number => {
  let a = 0, b = 0; for (const p of PTS) { const q = (x - p[0]) ** 2 + (z - p[1]) ** 2, w = 1 / (q * q + 900); a += w * p[2]; b += w; } let y = a / b;
  y += (n3(x * 0.05, 311, z * 0.05) * 0.75 + n3(x * 0.13, 313, z * 0.13) * 0.22) * smooth(1, 6, wayD(x, z)) * smooth(-80, -92, z);
  for (const c of LEVEL) y += (c.y - y) * smooth(c.r + c.e, c.r, hyp(x - c.x, z - c.z));
  const n = naveAt(x, z), k = smooth(4, 0, Math.max(-n.s - 5, n.s - 37, Math.abs(n.d) - 10.5)); return y + (NAVE.y + smooth(27, 34, n.s) * 0.35 - y) * k;
};
/** The ground of the region laid into `old`; hold: 1 keeps `old` (Larkmere's brook). Hills behind it stay; to the south and west it breaks off above the clouds. */
export function valeGround(x: number, z: number, old: number, hold = 0): number {
  if (z > -74) return old; const d = valeD(x, z), gulf = smooth(-128, -150, z + n3(x * 0.05, 319, z * 0.05) * 7) * smooth(4, 15, (x + 150) * -0.5 + (z + 140) * -0.866) * (1 - hold); if (d > 48) return old + (Math.min(old, -52) - old) * gulf;
  const near = shape(x, z), out = Math.max(0, d), away = (x + 150) * -0.5 + (z + 140) * -0.866, cliff = smooth(4, 15, away); let y = near + smooth(0, 9, out) * (0.5 + n3(x * 0.07, 315, z * 0.07) * 1.1) * (1 - cliff);
  { const n = naveAt(x, z), b = smooth(35.6, 39, n.s) * smooth(58, 44, n.s) * smooth(11, 5.5, Math.abs(n.d)); if (b > 0) y += 6.2 * b; }   // the bank behind the chapel
  const drop = Math.max(-52, y - Math.max(0, out - 3 - n3(x * 0.09, 317, z * 0.09) * 2.5) * 3.4), hill = y + (Math.max(old, y - 2) - y) * smooth(3, 27, out), far = hill + (Math.min(drop, hill) - hill) * cliff, k = smooth(-75, -84, z) * Math.max(gulf, smooth(46, 34, d)) * smooth(22, 34, hyp(x + 206, z + 104)) * (1 - hold);
  return old + (far - old) * k;
}

// ---------- trees and other big things, for the colliders ----------
/** kind, x, z, size, turn. The leaning tree stands at the lookout. */
export const BIG: [kind: string, x: number, z: number, s: number, turn: number][] = [
  // the meadow
  ['oak0', -164.5, -87.5, 1.05, 0.4], ['oak1', -145.6, -92.6, 0.95, 2.1], ['oak0', -127.4, -99.4, 1.15, 1.2], ['oak1', -161.6, -107.5, 1, 4], ['oak0', -146.2, -115.8, 0.9, 5.2],
  // birches round the cross
  ['birch1', -147.2, -128.2, 1, 0.3], ['birch0', -145, -131.4, 0.95, 1.8], ['birch0', -157.2, -129.4, 1.05, 3.3], ['birch1', -160.4, -134, 0.95, 4.4], ['birch0', -154.4, -141.8, 1.1, 0.9], ['birch1', -150, -143.4, 1, 2.6], ['birch0', -146.8, -141.6, 0.9, 5.1], ['birch0', -159.2, -124.6, 0.9, 2], ['birch0', -143.2, -127, 1.1, 4.7], ['birch0', -151.6, -145.8, 0.95, 1],
  ['lean', -179, -153.2, 1.05, 2.7],
  ['oak1', -138, -153.6, 0.9, 1.1], ['oak0', -126.4, -136.6, 1.1, 2.9], ['oak0', -112.6, -147.4, 1.05, 0.8],
];
export const FENCES: [x: number, z: number, x: number, z: number][] = [[-146.4, -124.8, -144.6, -132.4], [-143.4, -133, -137.6, -136.4], [-160, -127, -159.6, -134.4], [-161, -136.2, -166.4, -140], [-155.2, -139.6, -151.8, -141.6], [-149.6, -140.6, -146, -139.6], [-161.8, -84, -160.6, -92], [-147.6, -101, -147.8, -108.6]];
export const CRAGS: [k: number, x: number, z: number, s: number, turn: number][] = [[0, -168.4, -152.6, 0.7, 0.4], [1, -181.6, -146.4, 0.8, 2], [0, -164, -113.6, 0.65, 3.3], [1, -125.4, -113.2, 0.9, 1], [1, -128.4, -141, 0.6, 5], [0, -144.6, -150, 0.6, 4.1]];
export const BOULDERS: [k: number, x: number, z: number, s: number, turn: number][] = [[0, -162, -97.6, 1, 1], [1, -160.2, -98.8, 0.8, 2.4], [2, -141.6, -96.6, 1.1, 0.2], [0, -147.2, -121.6, 0.8, 3], [1, -162.8, -130.8, 0.9, 4], [2, -155.6, -143.6, 1, 5], [2, -148.6, -139, 0.55, 1], [1, -172, -143.2, 1, 2], [0, -178, -144.6, 1.1, 3], [2, -169.4, -150.6, 1, 0.5], [0, -130.6, -140.2, 0.9, 0.9], [1, -160.6, -116.2, 0.9, 5.4]];
export const SIGN = { x: -151.5, z: -138.6 }, /** Beside the farm lane, where the way up begins. */ SIGN_FARM = { x: -160.3, z: -57.4 };
const TREE_R: Record<string, number> = { oak0: 0.62, oak1: 0.58, birch0: 0.3, birch1: 0.36, lean: 0.6 };

export function valeColliders(): Circle[] {
  const out: Circle[] = [], add = (x: number, z: number, r: number) => out.push({ x, z, r }), at = (s: number, d: number, r: number) => { const [x, z] = nave(s, d); add(x, z, r); };
  for (const [k, x, z, s] of BIG) add(x, z, TREE_R[k] * s);
  for (const [a, b, c, d] of FENCES) { const n = Math.ceil(hyp(c - a, d - b) / 0.8); for (let i = 0; i <= n; i++) add(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 0.32); }
  for (const [k, x, z, s] of CRAGS) add(x, z, (k ? 2.4 : 2.7) * s); for (const [k, x, z, s] of BOULDERS) add(x, z, [1.0, 0.8, 0.58][k] * s); add(SIGN.x, SIGN.z, 0.2); add(SIGN_FARM.x, SIGN_FARM.z, 0.2);
  // The west front with its door, piers, low walls.
  for (const e of [-1, 1]) for (let d = 1.55; d < 4.9; d += 0.55) at(0, e * d, 0.5);
  for (const p of PIECES) { if (p.kind === 'pier' || p.kind.startsWith('stump')) at(p.s, p.d, 0.58); else if (p.kind.startsWith('wall')) for (let q = -2.1; q <= 2.11; q += 0.6) at(p.s + q, p.d, 0.45); }
  for (const [, s, d, , r] of RUBBLE) at(s, d, r); { const [x, z] = STATUE; add(x, z, 0.72); }
  for (const [s, d] of URNS) at(s, d, URN_R);
  // The chapel: front, stepped base with its candles, roots on both sides.
  for (let d = -6.4; d <= 6.41; d += 0.8) at(34.6 + 0.02 * d * d * -1, d, 0.75); for (const e of [-1, 1]) { at(33.5, e * 2.35, 0.55); at(33.1, e * 3.7, 0.6); at(32.2, e * 4.6, 0.45); }
  return out;
}

/** Where sounds of nature belong. */
export const VALE_SOUNDS: { kind: 'wheat' | 'leaves' | 'upland-wind' | 'drips' | 'fire'; x: number; z: number; r: number }[] = [
  { kind: 'wheat', x: -152, z: -98, r: 20 }, { kind: 'wheat', x: -137, z: -106, r: 15 }, { kind: 'leaves', x: -151, z: -133, r: 18 }, { kind: 'upland-wind', x: -175, z: -150, r: 22 },
  { kind: 'leaves', x: -126, z: -150, r: 16 }, { kind: 'upland-wind', x: -118, z: -163, r: 16 }, { kind: 'fire', x: CHAPEL.x - fx * 2, z: CHAPEL.z - fz * 2, r: 9 },
];
/** 0 outside .. 1 well inside. */
export const valeIn = (x: number, z: number): number => clamp(smooth(9, -3, valeD(x, z)) * smooth(-76, -90, z));
