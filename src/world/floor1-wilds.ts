import type { Material, Mesh, Scene } from '@babylonjs/core';
import { FLOORS } from '../core/data';
import { n3 } from './citadel';
import { house } from './floor1-build';
import { clamp, Halos, hex, Kit, mix, mul, smooth, Stamp, type P3, type RGB } from './floor1-geo';
import { CAVE, PATHS, pathD, trackD, V, wildD, woodA } from './floor1-land';
import { FARM_X, farmland } from './floor1-farms-plan';
import type { Spot } from './forest-kit';
import { stall, table, well } from './floor1-market';
import { bed, climber, dressSquare, villageLife } from './floor1-village';
import { barrel, bush, C, column, crate, Dresser, fallenColumn, lampPost, lantern, leaves, pot, rockPile, rubble, sack, tree } from './floor1-props';

const TAU = Math.PI * 2, F = FLOORS[1];
type H = (x: number, z: number) => number;
export interface Wilds { meshes: Mesh[]; hulls: Mesh[]; casters: Mesh[]; update(t: number): void; /** Painted trees and stones where the old wood would stand, should it fail to load. */ instead(at: ReadonlyMap<string, Spot[]>): Mesh[] }

/** Everything that stands on the downs. `at` runs a builder in a frame that sits on the ground. */
export function buildWilds(scene: Scene, mats: Record<string, Material>, hullMat: Material, mk: (n: string, s: number) => Dresser, height: H, halo: Halos, tuftOf: () => Stamp, flowerOf: () => Stamp, tint: (x: number, z: number) => RGB): Wilds {
  const D = mk('downs', 21), W = mk('village', 22), Q = mk('hollow', 23), R = D.R;
  const at = (d: Dresser, x: number, z: number, yaw: number, f: () => void, dy = 0) => d.k.at(x, height(x, z) + dy, z, yaw, f);
  const clear = (x: number, z: number, r: number) => pathD(x, z) > r && trackD(x, z) > r && woodA(x, z) > 13 && F.finds.every((f) => Math.hypot(f.x - x, f.z - z) > r + 1) && F.npcs.every((n) => Math.hypot(n.x - x, n.z - z) > r + 0.8) && Math.hypot(x - V.x, z - V.z) > V.r - 1 && Math.hypot(CAVE.x - x, CAVE.z - z) > 6 && F.camps.every((c) => Math.hypot(c.x - x, c.z - z) > c.r - 0.5);

  // ---------- paths ----------
  for (const p of PATHS) {
    const L: number[] = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const len = L[L.length - 1], on = (s: number): [number, number] => { let i = 1; while (i < p.length - 1 && L[i] < s) i++; const t = clamp((s - L[i - 1]) / (L[i] - L[i - 1])); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
    // Averaging a stretch of the line rounds its corners.
    const mid = (s: number): [number, number] => { let x = 0, z = 0; for (let q = -3; q <= 3; q++) { const [a, b] = on(clamp(s + q * 1.3, 0, len)); x += a / 7; z += b / 7; } return [x, z]; };
    D.k.surf('path', 8, Math.round(len / 0.7), (u, v) => { const [x, z] = mid(v * len), [x1, z1] = mid(Math.min(len, v * len + 0.4)), [x0, z0] = mid(Math.max(0, v * len - 0.4)), l = Math.hypot(x1 - x0, z1 - z0) || 1, w = (u - 0.5) * (4.1 + n3(v * len * 0.23, u > 0.5 ? 3 : 9, 1) * 1.7), px = x - ((z1 - z0) / l) * w, pz = z + ((x1 - x0) / l) * w; return [px, height(px, pz) + 0.035, pz]; },
      { side: [0, 1, 0], ink: 0, map: (_u, _v, q) => [q[0] / 6.5, q[2] / 6.5], tint: (u, v, q) => { const e = Math.abs(u * 2 - 1), a = (1 - smooth(0.45, 0.98, e + n3(q[0] * 0.5, 4, q[2] * 0.5) * 0.35)) * smooth(0, 0.02, v) * smooth(1, 0.98, v); return [...mix(hex('#fff0d2'), hex('#d8c79a'), e), a]; } });
  }

  // ---------- trees, rocks and bushes, drawn many times ----------
  const kinds = [[6.2, '#a9ba72'], [7.6, '#93ab66'], [5.4, '#c9b566'], [6.8, '#e3a873']].map(([h, c], i) => { const s = new Stamp(new Kit('f1-wtree' + i)), d = new Dresser(s.kit, new Halos(), 60 + i); tree(d, 0, 0.5, 0, h as number, hex(c as string), 0.9); return s; });
  const pine = new Stamp(new Kit('f1-pine')); {
    const k = pine.kit; k.cyl('wood', 0, -0.3, 0, 0.26, 0.05, 8.4, 9, { color: C.woodD, ink: 0 });
    for (let i = 0; i < 7; i++) { const y = 1.5 + i * 1.02, r = 2.15 * (1 - i / 8.2); k.surf('paint', 14, 3, (u, v) => { const a = u * TAU, q = r * v * (1 + 0.14 * Math.sin(a * 7 + i * 2) * v); return [Math.sin(a) * q, y + 1.5 * (1 - v) - 0.25 * v * v + 0.12 * Math.sin(a * 7 + i * 2 + 1.6) * v, Math.cos(a) * q]; }, { wrap: true, ink: 0, side: [0, 1, 0], tint: (_u, v) => mul(hex('#5f8060'), 0.62 + v * 0.42 + i * 0.03) }); }
  }
  const rock = new Stamp(new Kit('f1-wrock')); rockPile(new Dresser(rock.kit, new Halos(), 71), 0, 0, 0, 1, 1);
  const shrub = new Stamp(new Kit('f1-shrub')); bush(new Dresser(shrub.kit, new Halos(), 72), 0, 0, 0, 1);
  const hedge = new Stamp(new Kit('f1-drywall')); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const q = n3(i * 3.1, j * 5.7, 2); hedge.kit.box('stone', -1.25 + i * 0.5 + (j % 2) * 0.12, j * 0.21, q * 0.08, 0.5, 0.23, 0.5 - j * 0.05, { color: mul(C.stoneD, 0.78 + q * 0.3), ry: q * 0.2, ink: 0 }); }
  const rail = new Stamp(new Kit('f1-rail')); { const k = rail.kit; for (const x of [-1.25, 1.25]) k.box('wood', x, -0.2, 0, 0.13, 1.3, 0.13, { color: C.woodL }); for (const y of [0.42, 0.82]) k.box('wood', 0, y, 0.05, 2.7, 0.11, 0.06, { color: C.woodL, rz: 0.02 }); }

  /** Plants, but never inside the old wood nor on the track to it. */
  const plant = (s: Stamp, x: number, y: number, z: number, ...o: [yaw: number, sx?: number, sy?: number, sz?: number, tint?: RGB]) => { if (!farmland(x, z) && woodA(x, z) > 13.6 + n3(x * 0.4, 3, z * 0.4) * 2 && trackD(x, z) > 1.7) s.add(x, y, z, ...o); };
  /** Natural edges: every stretch of the boundary gets something a person would not walk through. */
  F.wilds.slice(0, 7).forEach((c, n) => {
    const step = 2.45 / c.r;
    for (let a = R() * step; a < TAU; a += step) {
      const x = c.x + Math.sin(a) * (c.r + 0.75), z = c.z + Math.cos(a) * (c.r + 0.75);
      if (wildD(x, z) < 0.5 || x > -12.4 || x < FARM_X) continue;
      const y = height(x, z), yaw = a, village = n === 5, north = z > -47, q = n3(x * 0.09, 51, z * 0.09);
      if (Math.hypot(x - CAVE.x, z - CAVE.z) < 9) continue;
      if (village) { rail.add(x, y, z, yaw); }
      else if (north || q > 0.12) plant(hedge, x, y - 0.06, z, yaw, 1, 0.85 + R() * 0.3, 1);
      else if (q > -0.16) { const s = 0.9 + R() * 0.8; plant(rock, x, y - 0.1, z, R() * 6, s * 1.15, s, s * 1.15, mul([1, 1, 1], 0.9 + R() * 0.15)); plant(shrub, x + Math.sin(a) * 0.9, y, z + Math.cos(a) * 0.9, R() * 6, 0.7 + R() * 0.5); }
      else { plant(shrub, x, y, z, R() * 6, 0.95 + R() * 0.5); plant(shrub, x + Math.sin(a) + Math.cos(a), y, z + Math.cos(a) - Math.sin(a), R() * 6, 0.8 + R() * 0.6); }
    }
  });
  // Woods outside the edges, thinning uphill, with pines on the high ground.
  for (let i = 0, n = 0; i < 5200 && n < 330; i++) {
    const x = -178 + R() * 160, z = -160 + R() * 132, w = wildD(x, z), y = height(x, z); if (w < 2.6 || w > 62 || y < -1.5 || y > 34) continue;
    const dy = Math.abs(height(x + 1.2, z) - y) + Math.abs(height(x, z + 1.2) - y); if (dy > 1.9 || n3(x * 0.04, 61, z * 0.04) < -0.12 || Math.hypot(x + 74, z + 42) < 7 || (x > -46 && z < -66)) continue;
    n++; const s = 0.75 + R() * 0.6; if (y > 9 || (w > 16 && R() < 0.6)) plant(pine, x, y - 0.2, z, R() * 6, s * 1.1, s * (1 + R() * 0.3)); else plant(kinds[(R() * 4) | 0], x, y - 0.6 * s, z, R() * 6, s);
  }
  // Dark firs on the hills round the old wood: what one sees between its trunks.
  const fir = new Stamp(new Kit('f1-fir')); { const k = fir.kit; k.cyl('wood', 0, -0.4, 0, 0.2, 0.1, 3, 5, { color: hex('#3b2d22'), ink: 0 }); for (let i = 0; i < 5; i++) k.surf('paint', 9, 1, (u, v) => { const a = u * TAU, q = (2.3 - i * 0.4) * v * (1 + 0.12 * Math.sin(a * 4 + i * 2)); return [Math.sin(a) * q, 0.35 + i * 1.6 + 2.3 * (1 - v), Math.cos(a) * q]; }, { wrap: true, ink: 0, side: [0, 1, 0], tint: (_u, v) => mul(hex('#46602f'), 0.6 + v * 0.35 + i * 0.05) }); }
  for (let i = 0, n = 0; i < 6000 && n < 300; i++) { const x = -122 + R() * 104, z = -194 + R() * 104, a = woodA(x, z); if (a < 23 || a > 46 || R() < (a - 30) / 34 || wildD(x, z) < 4) continue; const y = height(x, z); if (y < 0) continue; n++; const s = 0.85 + R() * 0.75; fir.add(x, y, z, R() * 6, s, s * (0.95 + R() * 0.45), s, mul([1, 1, 1], 0.8 + R() * 0.35)); }
  // A few trees and boulders on the walkable grass, as cover and landmarks.
  for (let i = 0, n = 0; i < 900 && n < 24; i++) {
    const x = -104 + R() * 86, z = -98 + R() * 64; if (wildD(x, z) > -1.6 || !clear(x, z, 3.1)) continue;
    n++; if (n % 3) { const s = 0.8 + R() * 0.35; kinds[(R() * 4) | 0].add(x, height(x, z) - 0.55 * s, z, R() * 6, s); D.colliders.push({ x, z, r: 0.5 }); at(D, x, z, 0, () => D.contact(0, 0, 4, 4, 0, 0.5, 0.05)); }
    else { const s = 0.9 + R() * 0.6; rock.add(x, height(x, z) - 0.12, z, R() * 6, s); D.colliders.push({ x, z, r: 0.85 * s }); }
  }

  // ---------- landmarks on the way ----------
  // the miller's rest, by the old water wheel
  at(D, -23, -56, 0.5, () => { table(D, 0, 0, 3); }); at(D, -19.2, -55.4, 0, () => { crate(D, 0, 0, 0.7, 0.4); sack(D, 0.7, 0.4, 1); });
  // Cloudfall Edge: a broken colonnade over the drop
  for (const [x, z, h] of [[-49.5, -39.4, 4.4], [-46.4, -37.7, 5], [-42.6, -37.4, 2.2], [-39.4, -38.3, 4.7]] as const) at(D, x, z, 0, () => column(D, 0, 0, 0, 0.42, h, h !== 5));
  at(D, -51.6, -44, 0.9, () => fallenColumn(D, 0, 0, 0, 0.44, 3.6));
  // shrine clearing: a ring of standing stones
  for (let i = 0; i < 7; i++) { const a = 1.1 + i * 0.62, x = -72 + Math.sin(a) * 3.4, z = -57 + Math.cos(a) * 3.4; if (pathD(x, z) < 1.7) continue; at(D, x, z, a, () => { D.k.box('stone', 0, -0.3, 0, 0.62, 1.5 + (i % 3) * 0.5, 0.4, { color: C.stoneD, taper: 0.78, rz: (R() - 0.5) * 0.14, ao: 0.6 }); D.solid(0, 0, 0.45); }); }
  // the stag's hollow: roots and crystal under a great old tree
  at(Q, -86.5, -98.6, 0, () => { tree(Q, 0, 0.6, 0, 14, hex('#8fc4a0'), 1.5); Q.solid(0, 0, 1.3); });
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, x = -86.5 + Math.sin(a), z = -98.6 + Math.cos(a), x2 = -86.5 + Math.sin(a) * 4.2, z2 = -98.6 + Math.cos(a) * 4.2; Q.k.rod('wood', [x, height(x, z) + 0.7, z], [x2, height(x2, z2) - 0.1, z2], 0.17, 7, { color: C.woodD, ink: 0 }); }
  for (let i = 0; i < 16; i++) { const a = i * 0.41, r = 9.6 + R() * 2.4, x = -78 + Math.sin(a) * r, z = -88 + Math.cos(a) * r; if (pathD(x, z) < 2.4 || trackD(x, z) < 2.6 || Math.hypot(x + 83, z + 95) < 2) continue; const s = 0.5 + R() * 0.9; Q.k.at(x, height(x, z) - 0.1, z, R() * 6, () => { for (let j = 0; j < 3; j++) Q.k.surf('gloss', 6, 3, (u, v) => { const t = u * TAU, q = [1, 0.8, 0.5, 0][Math.round(v * 3)] * 0.13 * s; return [j * 0.18 * s + Math.sin(t) * q + v * (j - 1) * 0.25 * s, v * (1.1 - j * 0.25) * s, Math.cos(t) * q]; }, { wrap: true, flat: true, tint: (_u, v) => mix(hex('#3f9c94'), hex('#c9fff0'), v) }); }); halo.add(x, height(x, z) + 0.5 * s, z, 1.1 * s, [0.12, 0.34, 0.3], 0.3); }

  // a great old oak by the way in, with a drystone wall running away from it
  at(D, -27.5, -39.8, 0.6, () => { tree(D, 0, 0.7, 0, 12.5, hex('#a4cf62'), 1.6); D.solid(0, 0, 1.1); for (let i = 0; i < 8; i++) { const a = i * 0.79 + R() * 0.3, l = 1.9 + R() * 1.3; D.k.rod('wood', [Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5], [Math.sin(a) * l, -0.12, Math.cos(a) * l], 0.17, 7, { color: C.woodD, ink: 0 }); } D.contact(0, 0, 9, 9, 0, 0.5, 0.05); });
  // weathered fences beside the path, with gaps to walk through
  for (const [x, z, a, n] of [[-19.4, -48.3, 0.16, 3], [-47, -58.6, 0.6, 3], [-79.6, -56.3, -0.6, 2], [-106.6, -70, 1.57, 3]] as const) for (let i = 0; i < n; i++) {
    const px = x - Math.cos(a) * i * 2.5, pz = z + Math.sin(a) * i * 2.5; if (pathD(px, pz) < 2.1 || wildD(px, pz) > -0.5) continue;
    rail.add(px, height(px, pz), pz, a, 1, 1, 1, hex('#e9e0cf')); for (const e of [-0.8, 0, 0.8]) D.colliders.push({ x: px + Math.cos(a) * e, z: pz - Math.sin(a) * e, r: 0.42 });
  }
  // The Spire itself: one of its outer shafts, far off, rising out of sight.
  D.k.at(-250, -70, 95, 0, () => {
    const k = D.k, top = hex('#cfe6f2'), low = hex('#eadfd6');
    k.surf('paint', 40, 14, (u, v) => { const a = u * TAU, r = 27 * (1 + 0.035 * Math.cos(a * 10)) * (1 - v * 0.08); return [Math.sin(a) * r, v * 640, Math.cos(a) * r]; }, { wrap: true, ink: 0, tint: (u, v) => mul(mix(low, top, smooth(0.05, 0.4, v)), 0.86 + 0.1 * Math.cos(u * TAU * 10)) });
    for (const [y, r] of [[118, 34], [196, 31], [300, 33]]) { k.surf('paint', 40, 4, (u, v) => { const a = u * TAU, q = [26, r, r, 26][Math.round(v * 3)]; return [Math.sin(a) * q, y + [-7, 0, 2.4, 3.4][Math.round(v * 3)], Math.cos(a) * q]; }, { wrap: true, ink: 0, tint: (_u, v) => mul(top, 0.8 + v * 0.2) }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; k.box('paint', Math.sin(a) * (r - 1.6), y + 2, Math.cos(a) * (r - 1.6), 1.5, 5 + (i % 3) * 2.4, 1.5, { color: mul(top, 0.86), ry: a, taper: 0.5, ink: 0 }); } }
  });

  // ---------- the windmill ----------
  const mx = -74, mz = -41.4, my = height(mx, mz), yawM = 2.75;
  D.k.at(mx, my, mz, yawM, () => {
    const k = D.k; k.lathe('stone', 0, -1.2, 0, [[3.5, 0], [3.3, 1.2], [3.1, 2.6], [3.2, 2.65], [3.2, 2.85]], 24, { color: C.stone, ao: 0.6 }); k.lathe('plaster', 0, 1.6, 0, [[3, 0], [2.1, 7.4]], 24, { color: hex('#fff6e2') });
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; k.rod('wood', [Math.sin(a) * 3.02, 1.65, Math.cos(a) * 3.02], [Math.sin(a) * 2.13, 8.95, Math.cos(a) * 2.13], 0.09, 6, { color: C.wood, ink: 0 }); }
    k.lathe('wood', 0, 8.9, 0, [[2.35, 0], [2.35, 0.25]], 24, { color: C.wood }); k.surf('roof', 24, 6, (u, v) => { const a = u * TAU, r = 2.6 * Math.pow(1 - v, 0.8); return [Math.sin(a) * r, 9.1 + v * 2.9, Math.cos(a) * r]; }, { wrap: true, tint: (_u, v) => mul(hex('#c9735a'), 0.8 + v * 0.3) });
    k.box('plank', 0, 0.2, 3.12, 1.1, 2.1, 0.2, { color: C.teal }); k.box('wood', 0, 2.3, 3.1, 1.5, 0.2, 0.3, { color: C.wood }); for (const [y, r] of [[4.6, 2.62], [7, 2.32]]) { k.box('lit', 0, y, r, 0.62, 0.85, 0.06, { color: hex('#ffd894'), ink: 0 }); k.box('wood', 0, y - 0.1, r, 0.85, 0.1, 0.2, { color: C.wood, ink: 0 }); k.box('wood', 0, y + 0.85, r, 0.85, 0.1, 0.16, { color: C.wood, ink: 0 }); }
    k.rod('wood', [0, 9.3, 1.6], [0, 9.5, 3.35], 0.17, 10, { color: C.woodD }); D.solid(0, 0, 3.6);
  });
  const sails = new Kit('f1-sails'); for (let i = 0; i < 4; i++) sails.at(0, 0, 0, 0, () => {
    const a = i * TAU / 4, c = Math.cos(a), s = Math.sin(a), P = (r: number, w: number, z = 0): P3 => [c * w - s * r, s * w + c * r, z];
    sails.rod('wood', P(0, 0), P(6.1, 0), 0.075, 6, { color: C.wood, ink: 0 }); for (let j = 0; j < 9; j++) sails.rod('wood', P(1.3 + j * 0.58, 0), P(1.3 + j * 0.58, 1.25), 0.025, 4, { color: C.woodL, ink: 0 }); sails.rod('wood', P(1.3, 1.25), P(5.95, 1.25), 0.03, 4, { color: C.woodL, ink: 0 });
    for (const e of [-1, 1]) sails.surf('paint', 3, 10, (u, v) => { const [x, y] = P(1.35 + v * 4.55, 0.08 + u * 1.14); return [x, y, -0.05 + e * 0.008 + Math.sin(u * 3.1) * 0.1]; }, { side: [0, 0, e], ink: 0, color: hex('#fff3da') });
  });

  // ---------- Hollowbrook ----------
  const vy = height(V.x, V.z), roofs = ['#d8694c', '#ee8a66', '#8a93b4', '#c96a5c', '#e59668', '#7f8fa8'].map(hex), ring = (deg: number, r: number): [number, number] => [Math.sin(deg * TAU / 360) * r, Math.cos(deg * TAU / 360) * r];
  W.k.at(V.x, vy, V.z, 0, () => {
    const k = W.k, put = (deg: number, r: number, f: () => void) => { const [x, z] = ring(deg, r); k.at(x, 0, z, (deg + 180) * TAU / 360, f); };
    k.surf('cobble', 48, 8, (u, v) => { const a = u * TAU, r = v * (8.6 + Math.sin(a * 3) * 0.5); return [Math.sin(a) * r, 0.05 - v * v * 0.02, Math.cos(a) * r]; }, { wrap: true, side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 5.2, p[2] / 5.2], tint: (_u, v, p) => mul(mix([1, 1, 1], hex('#d9d0a0'), smooth(0.7, 1, v + n3(p[0] * 0.6, 2, p[2] * 0.6) * 0.2)), 0.98) });
    put(346, 11.8, () => { house(W, 6.6, 6, { floors: 2, h1: 2.5, roof: roofs[0], bays: '/wfw\\', ground: 'fs', shut: hex('#6f8f6a'), bloom: hex('#ffd36e'), sign: 'mug' }); climber(W, 2.95, -1, 3, 4.6, 0.38, hex('#ffd9a0')); bed(W, 1.2, 2.9, [hex('#ffd36e'), hex('#ffb1c4')]); });
    put(22, 12.2, () => { house(W, 6.2, 5.6, { floors: 1, roof: roofs[2], bays: 'xfx', ground: 's', shut: hex('#547d9c'), ridgeX: true }); climber(W, -2.8, 1, 3, 3.6, 0.38); });
    put(58, 11.8, () => { house(W, 6.4, 5.8, { floors: 2, h1: 2.4, roof: roofs[1], bays: 'wfw', ground: 'w', shut: hex('#a4574a'), plaster: hex('#ffe9c6') }); climber(W, 2.85, -1, 3, 5, 0.38, hex('#ff9f8f')); bed(W, 1.1, 2.6, [hex('#ffffff'), hex('#ff9f8f')]); });
    put(135, 12, () => { house(W, 6.6, 6, { floors: 1, h1: 2.9, roof: roofs[3], bays: '/ff\\', ground: 'fs', shut: C.teal, bloom: hex('#ffb1c4') }); climber(W, 2.95, -1, 3, 4.2, 0.38, hex('#ffb1c4')); bed(W, 1.3, 2.9, [hex('#d9c0ff'), hex('#ffe58f')]); });
    put(222, 12, () => { house(W, 6.8, 6, { floors: 2, h1: 2.5, roof: roofs[4], bays: 'xwfx', ground: 'ss', shut: hex('#6f8f6a'), bloom: hex('#d8b8ff') }); climber(W, 3.1, -1, 3, 5.2, 0.38, hex('#d8b8ff')); bed(W, 1.3, 3, [hex('#ffc2d0'), hex('#ffffff')]); });
    put(253, 12.4, () => { house(W, 6, 5.4, { floors: 1, roof: roofs[5], bays: 'wfw', shut: hex('#a4574a'), stoneBase: false, ridgeX: true }); bed(W, 1.1, 2.4, [hex('#ff9f8f'), hex('#ffe58f')]); });
    put(284, 11.8, () => { house(W, 6.6, 5.8, { floors: 2, h1: 2.4, roof: roofs[0], bays: '/xw\\', ground: 'f', shut: hex('#547d9c'), plaster: hex('#f8e6cb'), sign: 'potion' }); climber(W, 2.95, -1, 3, 4.8, 0.38); bed(W, 1.2, 2.7, [hex('#d9c0ff'), hex('#ffc2d0')]); });
    well(W, 0, 0); stall(W, 2.4, 7.2, 3.46, 'fruit', hex('#dd9440'), C.cream); stall(W, -5.4, 3.4, 2.1, 'cloth', hex('#7a68a8'), C.cream); table(W, 2.8, -5.4, 4); table(W, 5.2, -4.2, 3);
    for (const [x, z, a] of [[7.6, 8.2, 2.4], [-8.2, -1.2, 1.4], [8.6, -7, -0.8], [3.6, -13.2, 0]] as const) lampPost(W, x, z, a);
    // bakery yard, wood stacks, garden rows, washing on a line
    for (const [x, z] of [[-7.4, -6.6], [-6.6, -7.3], [9.6, 4]] as const) barrel(W, x, z); crate(W, 9.3, 5.2, 0.8, 0.3); crate(W, 10.1, 5.6, 0.6, 0.8); sack(W, -8.2, -5.8, 1.1); sack(W, -7.8, -5.1, 0.95);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.rod('wood', [-13.4 + j * 0.02, 0.16 + j * 0.24, 9 + i * 0.3], [-11.6, 0.16 + j * 0.24, 9.3 + i * 0.3], 0.12, 7, { color: mul(C.woodL, 0.85 + R() * 0.25), ink: 0 }); W.solid(-12.5, 9.8, 1.1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) leaves(k, R, 13.4 + i * 0.95, 0.16, 1.4 + j * 0.55, 0.27, 7, j % 3 ? hex('#9fc06a') : hex('#d9764e'), j % 3 ? 'leaf' : 'bloom', 0.9, 0.12);
    for (const [x, z] of [[-2.6, 9.6], [4.8, 9.2], [-10, 2.2], [9.9, 2.6], [-9.6, -4.4], [7.2, -9.6]] as const) pot(W, x, z, 1.1 + R() * 0.3, [hex('#ffb1c4'), hex('#ffe08a'), hex('#d8b8ff')][(R() * 3) | 0]);
    k.rod('wood', [-14.8, 0, 13], [-14.8, 2.1, 13], 0.05, 6, { color: C.wood, ink: 0 }); k.rod('wood', [-10.6, 0, 15.6], [-10.6, 2.1, 15.6], 0.05, 6, { color: C.wood, ink: 0 }); k.rod('wood', [-14.8, 2.05, 13], [-10.6, 2.05, 15.6], 0.012, 4, { color: C.cream, ink: 0 });
    for (let i = 0; i < 5; i++) { const t = 0.14 + i * 0.18, x = -14.8 + 4.2 * t, z = 13 + 2.6 * t; for (const e of [-1, 1]) k.at(x, 2.04, z, -0.55, () => k.surf('cloth', 3, 5, (u, v) => [(u - 0.5) * 0.55, -v * (0.7 + (i % 2) * 0.25), e * 0.006], { side: [0, 0, e], ink: 0, tint: (_u, v) => [...[C.cream, hex('#b7cbe0'), hex('#e9b8a8'), C.cream, hex('#c9d9a8')][i], v * 0.8] })); }
    dressSquare(W, ring);
    // the chapel tower, seen from everywhere on the downs
    k.at(-15.6, 0, -13.6, 0.8, () => { const w = 4.2; k.box('stone', 0, -0.6, 0, w, 11.6, w, { color: C.stone, ao: 0.62 }); for (const y of [3.4, 7.4, 10.8]) k.box('stone', 0, y, 0, w + 0.4, 0.28, w + 0.4, { color: C.stoneD }); for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * TAU / 4, () => { k.box('paint', 0, 7.9, w / 2 + 0.01, 1.2, 2.3, 0.06, { color: hex('#5b4350'), ink: 0 }); for (const s of [-1, 1]) k.box('stone', s * 0.72, 7.8, w / 2 + 0.05, 0.22, 2.6, 0.24, { color: C.stone, ink: 0 }); k.box('lit', 0, 4.4, w / 2 + 0.02, 0.5, 1.7, 0.05, { color: hex('#ffd894'), ink: 0 }); });
      k.surf('roof', 4, 8, (u, v) => { const c = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]][Math.round(u * 4)], q = 2.65 * Math.pow(1 - v, 1.2); return [c[0] * q, 11 + v * 7.4, c[1] * q]; }, { flat: true, tint: (_u, v) => mul(hex('#8fa0c4'), 0.82 + v * 0.25), map: (u, v) => [u * 8, v * 3] }); k.cyl('steel', 0, 18.2, 0, 0.05, 0.02, 1.3, 6, { color: C.brass }); W.solid(0, 0, 2.9); W.contact(0, 0, 7, 7, 0, 0.7, 0.05); });
  });
  // smoke and window light
  for (const deg of [346, 58, 222, 284]) { const [x, z] = ring(deg, 15); for (let i = 0; i < 5; i++) halo.add(V.x + x + 1.6 + i * 0.35, vy + 10.6 + i * 0.75, V.z + z + i * 0.2, 1 + i * 0.35, [0.1, 0.09, 0.09], 0.25, 0.6, 0); }
  for (const deg of [346, 22, 58, 135, 222, 253, 284]) { const [x, z] = ring(deg, 11.4); halo.add(V.x + x, vy + 1.8, V.z + z, 2.6, [0.24, 0.13, 0.05], 0.2); }

  // ---------- the Ember Deep ----------
  Q.k.at(CAVE.x, height(CAVE.x, CAVE.z), CAVE.z, CAVE.yaw, () => {
    const k = Q.k; // frame: +z points out of the hill
    const rk = (x: number, y: number, z: number, r: number, sy: number, sd: number) => k.surf('rock', 18, 12, (u, v) => { const a = u * TAU, b = (v - 0.5) * Math.PI, c = Math.cos(b), nx = Math.sin(a) * c, ny = Math.sin(b), nz = Math.cos(a) * c, q = r * (1 + n3(nx * 1.7 + sd, ny * 1.7, nz * 1.7) * 0.55 + n3(nx * 4 + sd, ny * 4, nz * 4) * 0.16); return [x + nx * q, y + ny * q * sy, z + nz * q]; }, { wrap: true, side: 'out', tint: (_u, v, p) => mix(mix(hex('#b397a0'), hex('#f2dcc0'), v), hex('#a3b678'), clamp((p[1] - 5.5) * 0.35) * 0.6), ink: 0 });
    rk(-7.7, 1.6, -4.6, 4.6, 1.2, 1); rk(6.6, 1.4, -4.8, 4.5, 1.3, 5); rk(-3.4, 8.2, -6.4, 4.3, 0.9, 9); rk(3.6, 8.6, -6.6, 4.6, 0.9, 13); rk(0, 11, -9.4, 6, 0.8, 17); rk(-10.4, 1, -2.2, 2.6, 1, 21); rk(10.2, 0.8, -2.4, 2.4, 1, 25);
    k.arch('stone', 0, 0, -2.3, 6.4, 6, 1.7, 3.9, 4.6, { color: C.stoneD, voussoirs: true, seg: 14, ao: 0.6 }); for (const s of [-1, 1]) { k.box('stone', s * 2.55, 0, -1.55, 0.9, 3.3, 0.9, { color: C.stone, ao: 0.6 }); k.box('stone', s * 2.55, 3.3, -1.55, 1.15, 0.3, 1.15, { color: C.stone }); lantern(Q, s * 2.55, 3.95, -1.5, 1.5); Q.solid(s * 2.75, -1.6, 0.8); Q.solid(s * 5.6, -3, 3); }
    // steps going down into ember light
    k.surf('paint', 1, 1, (u, v) => [(u - 0.5) * 4.4, v * 5, -5.8], { side: [0, 0, 1], ink: 0, tint: (_u, v) => mix(hex('#ff9a4a'), hex('#2a1418'), smooth(0, 0.75, v)) }); for (const s of [-1, 1]) k.surf('stone', 6, 4, (u, v) => [s * 2, v * 4.9 - 0.8, -5.8 + u * 3.8], { side: [-s, 0, 0], ink: 0, tint: (u, v) => mix(hex('#ff8a48'), hex('#6d4a48'), clamp(v * 1.3 + u * 0.4)) }); k.surf('stone', 6, 2, (u, v) => [(v - 0.5) * 4, 4.4, -5.8 + u * 3.8], { side: [0, -1, 0], ink: 0, color: hex('#4a3038') });
    for (let i = 0; i < 5; i++) k.box('stone', 0, -0.02 - i * 0.17, -2.7 - i * 0.62, 3.9, 0.06, 0.62, { color: mix(C.stone, hex('#ff9a58'), i / 5), ink: 0 });
    Q.halo.add(...k.world(0, 1.4, -3.4), 5, [0.5, 0.2, 0.06], 0.45); Q.halo.add(...k.world(0, 0.8, -2.4), 2.6, [0.5, 0.24, 0.08], 0.5); Q.solid(0, -4.6, 2.2);
    rubble(Q, 4.8, 1.2, 6, 1.4, 0.6); for (const [x, z] of [[-4.8, 1.2], [4.4, 2.8]] as const) { leaves(k, R, x, 0.3, z, 0.8, 16, hex('#9fb86a'), 'leaf', 0.9, 0.3); }
  });

  // ---------- grass and flowers, in patches so that far ones are skipped ----------
  const cells = new Map<string, { t: Stamp; f: Stamp }>(), cell = (x: number, z: number) => { const k = `${Math.floor(x / 26)},${Math.floor(z / 26)}`; let c = cells.get(k); if (!c) cells.set(k, (c = { t: tuftOf(), f: flowerOf() })); return c; };
  const FC = [hex('#ffc2d0'), hex('#ffe58f'), hex('#ffffff'), hex('#d9c0ff'), hex('#ff9f8f')];
  for (let i = 0, n = 0; i < 160000 && n < 46000; i++) {
    const x = -134 + R() * 122, z = -106 + R() * 76, w = wildD(x, z); if (w > 9 || (w > 0 && R() < w / 9)) continue;
    const p = pathD(x, z), v = Math.hypot(x - V.x, z - V.z); if (p < 1.9 + R() * 0.7 || v < 9.6 || Math.hypot(CAVE.x - x, CAVE.z - z) < 4 || (Math.hypot(CAVE.x - x, CAVE.z - z) < 12 && (x - CAVE.x) * Math.sin(CAVE.yaw) + (z - CAVE.z) * Math.cos(CAVE.yaw) < 0)) continue;
    const y = height(x, z); if (y < -0.6) continue;
    // Camps stay short, so red warnings on the ground can be seen.
    const camp = F.camps.some((c) => Math.hypot(c.x - x, c.z - z) < c.r), long = smooth(-0.1, 0.35, n3(x * 0.06, 71, z * 0.06)), tall = !camp && R() < 0.3, s = camp ? 0.2 + R() * 0.09 : tall ? (0.36 + R() * 0.24) * (1 + long * 0.7) : 0.25 + R() * 0.12 * (v < V.r ? 0.7 : 1);
    n++; const c = cell(x, z); plant(c.t, x, y, z, R() * 3.1, s * (1.25 + R() * 0.6), s * (0.8 + R() * 0.6), s * 1.2, mul(mix(tint(x, z), hex('#f0e58a'), long * 0.3), 1.04 + R() * 0.14));
    if (!camp && R() < 0.02 + (n3(x * 0.13, 81, z * 0.13) > 0.28 ? 0.22 : 0)) plant(c.f, x + 0.2, y, z, R() * 3, 0.26 + R() * 0.14, 0.36 + R() * 0.2, 0.26, FC[Math.floor((n3(x * 0.09, 91, z * 0.09) + 1) * 2.49)]);
  }

  // short thick growth where the lawns meet the square and the paths, with pebbles trodden out to the sides
  const pebble = new Stamp(new Kit('f1-pebble')); pebble.kit.ball('rock', 0, 0.2, 0, 0.5, 0.34, 0.42, 7, { ink: 0, color: hex('#eadbc4') });
  for (let i = 0, n = 0, m = 0; i < 90000 && n < 9000; i++) {
    const near = R() < 0.5, a = R() * TAU, q = 8.5 + R() * R() * 8, x = near ? V.x + Math.sin(a) * q : -134 + R() * 122, z = near ? V.z + Math.cos(a) * q : -106 + R() * 76; if (wildD(x, z) > 2) continue;
    const p = pathD(x, z), v = Math.hypot(x - V.x, z - V.z); if (p < 1.25 || (!near && p > 2.5) || v < 8.5 || Math.hypot(CAVE.x - x, CAVE.z - z) < 12) continue; const y = height(x, z); if (y < -0.6) continue;
    if (p < 2 && m < 1500 && R() < 0.3) { m++; const s = 0.07 + R() * R() * 0.22; plant(pebble, x, y - s * 0.1, z, R() * 6, s, s, s, mul([1, 1, 1], 0.8 + R() * 0.3)); continue; }
    n++; const s = 0.15 + R() * 0.13, c = cell(x, z); plant(c.t, x, y, z, R() * 3.1, s * 1.9, s * (0.8 + R() * 0.6), s * 1.6, mul(tint(x, z), 1 + R() * 0.16)); if (R() < 0.05) plant(c.f, x, y, z, R() * 3, 0.2, 0.24 + R() * 0.1, 0.2, FC[(R() * 5) | 0]);
  }
  const life = villageLife(scene, mats, [V.x, vy, V.z], height);

  // ---------- assemble ----------
  const meshes: Mesh[] = [], hulls: Mesh[] = [], casters: Mesh[] = [];
  for (const d of [D, W, Q]) { const b = d.k.build(scene, mats, hullMat); meshes.push(...b.meshes); if (b.hull) hulls.push(b.hull); hulls.push(...b.meshes.filter((m) => m.name.endsWith('-leaf'))); }
  for (const s of [...kinds, pine, fir, rock, shrub, hedge, rail]) { const m = s.build(scene, mats, null).meshes; meshes.push(...m); if (s !== fir) casters.push(...m.filter((q) => !/-blob$/.test(q.name))); }
  for (const c of cells.values()) for (const s of [c.t, c.f]) meshes.push(...s.build(scene, mats, null).meshes);
  meshes.push(...pebble.build(scene, mats, null).meshes, ...life.meshes);
  const sail = sails.build(scene, mats, null).meshes; for (const m of sail) { m.position.set(mx + Math.sin(yawM) * 3.4, my + 9.5, mz + Math.cos(yawM) * 3.4); m.rotation.y = yawM; m.unfreezeWorldMatrix(); m.receiveShadows = false; } meshes.push(...sail);
  // Its own copies of a few shapes: the shaders are already there, so this costs one short frame.
  const instead = (spots: ReadonlyMap<string, Spot[]>) => {
    const oak = new Stamp(new Kit('f1-oak')), stone = new Stamp(new Kit('f1-stone2')), low = new Stamp(new Kit('f1-low')); tree(new Dresser(oak.kit, new Halos(), 64), 0, 0.5, 0, 8, hex('#7f9a52'), 0.8); rockPile(new Dresser(stone.kit, new Halos(), 71), 0, 0, 0, 1, 1); bush(new Dresser(low.kit, new Halos(), 72), 0, 0, 0, 1);
    for (const [n, l] of spots) for (const p of l) { if (/^tree/.test(n)) oak.add(p.x, p.y - 0.4, p.z, p.ry, p.s * 1.25, p.s * 1.5, p.s * 1.25); else if (/^(tan)?rock/.test(n)) stone.add(p.x, p.y - 0.1, p.z, p.ry, p.s); else if (/^young\d/.test(n)) low.add(p.x, p.y, p.z, p.ry, 0.8, 1.2, 0.8, hex('#a9bd80')); }
    return [oak, stone, low].flatMap((s) => s.build(scene, mats, null).meshes);
  };
  return { meshes, hulls, casters, instead, update(t) { life.update(t); for (const m of sail) m.rotation.z = t * 0.42 + Math.sin(t * 0.3) * 0.12; } };
}
