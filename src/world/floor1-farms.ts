import { Matrix, Vector3, type AbstractMesh, type Material, type Mesh } from '@babylonjs/core';
import type { Circle } from '../core/types';
import type { Stage } from '../render/stage';
import { n3 } from './citadel';
import { house } from './floor1-build';
import { appleTree, barnFront, bridge, bushStamp, cabbage, cart, cow, crag, cropMaterials, EARTH, fenceStamp, GOLD, haystack, hen, brookMaterial, mill, pineStamp, poplar, pumpkin, REACH, SAIL, sails, scarecrow, sheep, treeStamp, tuft, vine, wallStamp, type Beast } from './floor1-farms-parts';
import { BARN, BOULDERS, CAMP, cropD, CROW, FARM_X, farmColliders, farmD, farmGrid, FIELDS, HOUSE, laneD, LAND, LANES, MILL, openD, ORCHARD, POPLARS, RING, RUNS, SPAN, STACKS, STONES, STREAM, VIEW, waterY } from './floor1-farms-plan';
import { clamp, Halos, hex, Kit, mix, mul, rng, smooth, type P3, type RGB, type Stamp } from './floor1-geo';
import { V } from './floor1-land';
import { inVale, wayD } from './floor1-vale-plan';
import { barrel, C, crate, Dresser, pot, sack } from './floor1-props';
import { climber } from './floor1-village';

export { FARM_SOUNDS, type SoundSpot } from './floor1-farms-plan';
const TAU = Math.PI * 2, hyp = Math.hypot;
type Tint = (x: number, z: number) => RGB;

/** The grid of the old west, with the farm country's own grid west of FARM_X. */
export function withFarms<T extends { x0: number; height(x: number, z: number): number }>(land: T, old: (x: number, z: number) => number) {
  const farm = farmGrid(old); return { ...land, x0: FARM_X, farm, height: (x: number, z: number) => (x < FARM_X ? farm.height(x, z) : land.height(x, z)) };
}

/** Peaks beyond the land, in three rows that lose themselves in the haze. Every peak is a ridged pyramid; a row is the highest of them. */
function ranges(k: Kit) {
  const HAZE = [hex('#8fa3c6'), hex('#93aed8'), hex('#aec3e2')], SNOW = hex('#f4f6ff'), SHADE = hex('#a4b8e2'), LOW = hex('#6f8d5c'), ROCK = hex('#8d8898'), DARK = hex('#5d5b7a'), R = rng(8128), X = -185, Z = -70;
  [[98, 300, 13, 88, 0.1, 132, 296], [255, 560, 13, 200, 0.3, 126, 308], [500, 900, 11, 340, 0.6, 134, 316]].forEach(([r0, r1, count, H, haze, a0, a1], n) => {
    const peaks = Array.from({ length: count }, (_, i) => { const a = (a0 + (a1 - a0) * (i + 0.5 + (R() - 0.5) * 0.7) / count) * Math.PI / 180, r = r0 + (r1 - r0) * (0.52 + R() * 0.3), end = Math.min(1, 0.55 + Math.min(i, count - 1 - i) * 0.22), h = H * (0.62 + 0.38 * ((i * 5) % 4) / 3 + (R() - 0.5) * 0.1) * end; return { x: X + Math.sin(a) * r, z: Z + Math.cos(a) * r, h, w: h * (1.15 + R() * 0.35), p: R() * 6, m: 2 + ((R() * 2) | 0) }; });
    const sc = 1 / (22 * (n + 1)), high = (x: number, z: number): number => { let y = 0; for (const q of peaks) { const dx = x - q.x, dz = z - q.z, d = hyp(dx, dz) / q.w; if (d > 1.25) continue; const g = Math.abs(Math.sin(Math.atan2(dx, dz) * q.m * 0.5 + q.p + d * 1.3)), t = 1 - d * (0.82 + 0.4 * g); if (t > 0) y = Math.max(y, q.h * (t * 0.72 + t * t * 0.28)); } return y + n3(x * sc, n, z * sc) * H * 0.1 * smooth(0, H * 0.2, y) + n3(x * sc * 0.3, n + 5, z * sc * 0.3) * H * 0.05; };
    k.surf('paint', 230, 26, (u, v) => { const a = (a0 - 6 + (a1 - a0 + 12) * u) * Math.PI / 180, r = r0 + (r1 - r0) * v, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r, e = smooth(0, 0.07, u) * smooth(1, 0.93, u) * smooth(0, 0.12, v); return [x, -28 + e * (30 + high(x, z)), z]; }, {
      side: [0, 1, 0], ink: 0, tint: (_u, _v, p) => { const h = p[1] / H, f = n3(p[0] * sc * 0.8, 3, p[2] * sc * 0.8), g = n3(p[0] * sc * 2.4, 8, p[2] * sc * 2.4); let c = mix(LOW, mix(ROCK, DARK, clamp(0.5 + g * 1.1)), smooth(0.14, 0.3, h + f * 0.12)); c = mix(c, mix(SNOW, SHADE, clamp(0.35 + g * 1.3)), smooth(0.47, 0.55, h + f * 0.3 + g * 0.16)); return mix(c, HAZE[n], haze + (1 - haze) * 0.5 * smooth(0.34, 0, h)); } });
  });
}

/** Many copies of one small plant, written straight into the instance buffers: tens of thousands of them cost a few milliseconds. */
class Sown {
  m: number[] = []; c: number[] = [];
  add(x: number, y: number, z: number, yaw: number, w: number, h: number, t: RGB, lean = 0) { const c = Math.cos(yaw) * w, s = Math.sin(yaw) * w; this.m.push(c, 0, -s, 0, lean * h * 0.6, h, lean * h, 0, s, 0, c, 0, x, y, z, 1); this.c.push(t[0], t[1], t[2], 1); }
}

export function buildFarms(stage: Stage, mats: Record<string, Material>, hullMat: Material, land: { height(x: number, z: number): number; farm: ReturnType<typeof farmGrid> }, tint: Tint, others: AbstractMesh[] = []) {
  const { scene, shadows } = stage, grid = land.farm, height = land.height, eye = { p: new Vector3(1e4, 0, 1e4) }, colliders: Circle[] = farmColliders(), halo = new Halos(), all: AbstractMesh[] = [], R = rng(4242);
  const crops = cropMaterials(scene, eye), water = brookMaterial(scene), M: Record<string, Material> = { ...mats, brook: water, crop: crops.mid, cropN: crops.near, cropF: crops.far };

  // ---------- ground and mountains: always there ----------
  const G = new Kit('f1-farmland'), RO = hex('#f2dcc0'), RD = hex('#b397a0'), GB = hex('#8ca56a'), MOOR = hex('#b9b873'), SNOW = hex('#fffaf6'), DIRT = hex('#dcc79a'), BED = hex('#b8a37c'), WET_EARTH = hex('#7b6846');
  const soil = (x: number, z: number, y: number): RGB => {
    let c = mix(tint(x, z), MOOR, 0.6 * smooth(7, 13, y)); const a = Math.abs(STREAM.at(x, z).d); c = mix(c, WET_EARTH, 0.85 * smooth(3.7, 2.3, a + n3(x * 0.5, 1, z * 0.5) * 0.7)); c = mix(c, mul(BED, 0.8 + n3(x * 2.3, 1, z * 2.3) * 0.3), smooth(2.1, 1.2, a + n3(x * 0.4, 1, z * 0.4) * 0.4)); c = mix(c, DIRT, 0.75 * smooth(2.7, 1.2, laneD(x, z) + n3(x * 0.3, 21, z * 0.3) * 0.5));
    for (const f of FIELDS) { const d = Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2); if (d < 1) c = mix(c, f.kind === 'wheat' ? hex('#c89a4c') : mix(EARTH, DIRT, 0.35), smooth(1, -0.2, d)); }
    const yard = hyp(x + 177, z + 40.5); if (yard < 10) c = mix(c, DIRT, 0.7 * smooth(9.5, 5, yard + n3(x * 0.35, 9, z * 0.35) * 2)); return c;
  };
  const NQ = 2, qx = grid.nx / NQ, qz = grid.nz / NQ, quads: Mesh[] = [];
  for (let a = 0; a < NQ; a++) for (let b = 0; b < NQ; b++) {
    const g = new Kit('f1-farmland' + a + b), at = (u: number, v: number): P3 => { const i = Math.round(u * qx) + a * qx, j = Math.round(v * qz) + b * qz; return [grid.x0 + i * grid.step, grid.H[j * (grid.nx + 1) + i], grid.z0 + j * grid.step]; };
    const steep = (p: P3, n: P3) => !(n[1] > 0.66 && p[1] > -14 && p[1] < 31);
    g.surf('grass', qx, qz, at, { side: [0, 1, 0], ink: 0, keep: (p, n) => !steep(p, n), tint: (_u, _v, p) => mul(soil(p[0], p[2], p[1]), 1 - 0.35 * smooth(-0.4, -5, p[1])), map: (_u, _v, p) => [p[0] / 9, p[2] / 9] });
    g.surf('rock', qx, qz, at, { side: [0, 1, 0], ink: 0, keep: (p, n) => steep(p, n) && p[1] > -51, tint: (_u, _v, p) => mix(mix(p[1] > 1 ? mix(mix(GB, BED, 0.45), hex('#b9b0ae'), smooth(6, 20, p[1])) : p[1] > -1.4 ? GB : RO, RD, clamp(-p[1] / 34 + n3(p[0] * 0.09, p[1] * 0.1, p[2] * 0.09) * 0.4)), SNOW, smooth(33, 44, p[1] + n3(p[0] * 0.05, 5, p[2] * 0.05) * 14)), map: (_u, _v, p) => [(p[0] + p[2]) / 7, p[1] / 6 + (p[0] - p[2]) / 30] });
    quads.push(...g.build(scene, mats, null).meshes);
  }
  ranges(G); const far = G.build(scene, mats, null).meshes; for (const m of far) m.receiveShadows = false; all.push(...quads, ...far);

  /** Stones that stand in the water: metres along, metres across, size. */
  const WET: [number, number, number][] = []; for (let s = 4, i = 0; s < STREAM.len - 8; s += 1.5 + n3(s, 5, 1) * 0.9, i++) { const [x, z] = STREAM.along(s, 0); if (hyp(x - SPAN.x, z - SPAN.z) > 3.5) WET.push([s, n3(s * 3.1, 7, 2) * 2.6, 0.2 + Math.abs(n3(s * 1.7, 9, 4)) * 0.55]); }

  // ---------- the rest is made a little at a time, once somebody comes near ----------
  interface Zone { list: AbstractMesh[]; cast: AbstractMesh[]; x: number; z: number; r: number; /** Seen from the village and the downs. */ tall: boolean; /** Reach of its shadows. */ dark: number; on: boolean; near: boolean }
  const zones: Zone[] = [], jobs: (() => void)[] = []; let dead = false;
  const zone = (x: number, z: number, r: number): Zone => { const q: Zone = { list: [], cast: [], x, z, r, tall: r > 125, dark: r > 125 ? 1e3 : 85, on: false, near: false }; zones.push(q); return q; };
  /** Hidden until its shaders are ready, so a new thing never stops the game. */
  const show = (q: Zone, meshes: AbstractMesh[], cast: AbstractMesh[] = [], shade = true) => {
    all.push(...meshes, ...cast.filter((m) => !meshes.includes(m)));
    for (const m of new Set([...meshes, ...cast])) { m.setEnabled(false); if (!shade || /-(blob|veil|fall|lit|brook)$/.test(m.name)) m.receiveShadows = false; }
    const list = meshes as Mesh[]; void Promise.all(list.map((m) => m.material!.forceCompilationAsync(m, { useInstances: m.thinInstanceCount > 0 }).catch(() => {}))).then(() => { if (dead) return; for (const m of cast as Mesh[]) for (const s of m.subMeshes ?? []) shadows.isReady(s, m.thinInstanceCount > 0, false); q.list.push(...meshes); q.cast.push(...cast); for (const m of meshes) m.setEnabled(q.on); for (const m of cast) if (!meshes.includes(m)) m.setEnabled(q.on); if (q.near) for (const m of cast) shadows.addShadowCaster(m, false); });
  };
  const at = (d: Dresser, x: number, z: number, yaw: number, f: () => void, dy = 0) => d.k.at(x, height(x, z) + dy, z, yaw, f);
  const piece = (name: string, seed: number, x: number, z: number, r: number, f: (d: Dresser) => void, done?: () => void) => jobs.push(() => { const d = new Dresser(new Kit('f1-' + name), halo, seed); f(d); const b = d.k.build(scene, M, hullMat); show(zone(x, z, r), b.meshes, [...(b.hull ? [b.hull] : []), ...b.meshes.filter((m) => m.name.endsWith('-leaf'))]); done?.(); });
  const stamps = (s: Stamp, x: number, z: number, r: number, cast = true) => jobs.push(() => { if (!s.count) return; const l = s.build(scene, M, null).meshes; show(zone(x, z, r), l, cast ? l.filter((m) => !/-(blob|crop|gloss)$/.test(m.name) && !(m.name.endsWith('-wood') && l.length > 1)) : []); });
  const sown = (kind: 'wheat' | 'grass' | 'flower', mat: string, planes: number, s: Sown, x: number, z: number, r: number, sway?: number) => { if (!s.m.length) return; const l = tuft(kind, mat, planes, sway).kit.build(scene, M, null).meshes; for (const m of l) { m.thinInstanceSetBuffer('matrix', new Float32Array(s.m), 16, true); m.thinInstanceSetBuffer('color', new Float32Array(s.c), 4, true); m.doNotSyncBoundingInfo = false; m.thinInstanceRefreshBoundingInfo(); } const q = zone(x, z, r); q.tall = false; show(q, l); };

  // the mill comes first: it is what one sees from the village
  let turning: Mesh[] = []; piece('mill', 301, MILL.x, MILL.z, 170, (d) => at(d, MILL.x, MILL.z, MILL.yaw, () => mill(d)));
  jobs.push(() => { turning = sails().build(scene, M, null).meshes; const y = height(MILL.x, MILL.z); for (const m of turning) { m.position.set(MILL.x + Math.sin(MILL.yaw) * SAIL.z, y + SAIL.y, MILL.z + Math.cos(MILL.yaw) * SAIL.z); m.rotation.y = MILL.yaw; m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; } show(zone(MILL.x, MILL.z, 170), turning, turning.filter((m) => m.name.endsWith('paint'))); });
  piece('farmhouse', 302, HOUSE.x, HOUSE.z, 130, (d) => at(d, HOUSE.x, HOUSE.z, HOUSE.yaw, () => { house(d, 7.6, 6.2, { floors: 1, h0: 2.9, h1: 2.7, roof: hex('#d8694c'), bays: '/ffw\\', ground: 'fs', shut: hex('#547d9c'), bloom: hex('#ff9f8f'), sign: 'mug', rise: 4.4 }); climber(d, 3.4, -1, 2.9, 4.6, 0.38, hex('#ffd9a0')); for (const [x, z] of [[0.6, 0.8], [3.2, 0.9], [-3.4, 0.8]] as const) pot(d, x, z, 1.2, hex('#ffb1c4')); }));
  piece('barn', 303, BARN.x, BARN.z, 130, (d) => at(d, BARN.x, BARN.z, BARN.yaw, () => { house(d, 9.4, 7, { floors: 1, h0: 3.3, h1: 1.8, roof: hex('#b9654c'), bays: 'x..x', side: '/.\\', ground: '', shut: hex('#a85a44'), plaster: hex('#f4dcae'), ridgeX: true, chimney: false, door: -3.4, rise: 3.9 }); barnFront(d); }));
  piece('yard', 304, -165, -42, 85, (d) => {
    const y = (x: number, z: number, f: () => void, yaw = 0) => at(d, x, z, yaw, f); y(-176.2, -34.4, () => barrel(d, 0, 0)); y(-177, -35, () => barrel(d, 0, 0, 0.9)); y(-164.2, -34.2, () => { crate(d, 0, 0, 0.8, 0.3); crate(d, 0.1, 0.05, 0.55, 0.7, 0.8); }); y(-180.6, -47, () => cart(d), 2.2);
    y(-174.4, -35.6, () => { d.k.box('stone', 0, 0, 0, 2, 0.62, 0.9, { color: C.stone, ao: 0.6 }); d.k.box('gloss', 0, 0.55, 0, 1.7, 0.08, 0.62, { color: hex('#7fb6c4'), ink: 0 }); }, 0.1); y(-165, -33.7, () => sack(d, 0, 0, 1.1)); y(-165.6, -33.4, () => sack(d, 0, 0, 0.95));
    // a signpost where the lane leaves the village
    y(-131, -44.6, () => { const k = d.k; k.cyl('wood', 0, -0.2, 0, 0.09, 0.07, 2.7, 8, { color: C.wood }); k.lathe('stone', 0, -0.1, 0, [[0.32, 0], [0.28, 0.2], [0.12, 0.26]], 9, { color: C.stone }); k.cyl('roof', 0, 2.5, 0, 0.17, 0.001, 0.2, 8, { color: hex('#d8694c') });
      for (const [h, a, c] of [[2.02, -1.75, '#e8c890'], [1.66, 1.1, '#d9b47c']] as const) k.at(0, h, 0, a, () => { k.box('plank', 0, 0, 0.5, 0.05, 0.25, 0.86, { color: hex(c) }); k.surf('plank', 1, 1, (u, v) => [(u - 0.5) * 0.05, 0.125 + (v - 0.5) * 0.25, 0.93], { side: [0, 0, 1], ink: 0, color: hex(c) }); k.box('plank', 0, 0.035, 0.93, 0.05, 0.18, 0.18, { color: hex(c), rx: Math.PI / 4 }); for (const s of [-1, 1]) for (const q of [0.24, 0.38, 0.52, 0.66]) k.box('paint', s * 0.028, 0.09, q, 0.006, 0.07, 0.08, { ink: 0, color: hex('#6a4634') }); }); });
  });
  const ricks = haystack(); for (const [x, z, s] of STACKS) ricks.add(x, height(x, z), z, R() * 6, s); stamps(ricks, -175, -45, 120);
  piece('crow', 306, CROW.x, CROW.z, 70, (d) => at(d, CROW.x, CROW.z, 0.6, () => scarecrow(d)));
  piece('bridge', 307, SPAN.x, SPAN.z, 100, (d) => d.k.at(SPAN.x, 0, SPAN.z, SPAN.yaw, () => bridge(d.k, SPAN.half, SPAN.w, grid.deck)));
  piece('ring', 308, RING.x, RING.z, 170, (d) => {
    const k = d.k; for (const s of STONES) at(d, s.x, s.z, s.yaw, () => { k.box('rock', 0, -0.5, 0, 1.05, s.h + 0.5, 0.55, { color: hex('#d9cdbd'), taper: 0.74, rz: (R() - 0.5) * 0.12, rx: (R() - 0.5) * 0.1, ao: 0.6, uv: 3 }); k.ball('paint', 0.1, 0.1, 0.2, 0.55, 0.16, 0.42, 7, { ink: 0, color: hex('#8fa45c') }); d.contact(0, 0, 2.6, 2.2, 0, 0.5, 0.06); });
    for (const [i, j] of [[1, 2], [6, 7]]) { const a = STONES[i], b = STONES[j], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = Math.min(a.h + height(a.x, a.z), b.h + height(b.x, b.z)); k.at(x, y - 0.08, z, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, () => k.box('rock', 0, 0, 0, hyp(b.x - a.x, b.z - a.z) + 1.2, 0.5, 0.75, { color: hex('#d9cdbd'), rz: 0.02, uv: 3 })); }
    k.surf('path', 30, 6, (u, v) => { const a = u * TAU, r = v * 4.6, x = RING.x + Math.sin(a) * r, z = RING.z + Math.cos(a) * r; return [x, height(x, z) + 0.04, z]; }, { wrap: true, side: [0, 1, 0], ink: 0, map: (_u, _v, q) => [q[0] / 5, q[2] / 5], tint: (_u, v, q) => [...hex('#e6d8b4'), 0.8 * smooth(1, 0.5, v + n3(q[0] * 0.5, 4, q[2] * 0.5) * 0.4)] });
  });
  // lanes
  piece('lanes', 309, -175, -65, 130, (d) => LANES.forEach((w, n) => {
    const len = w.len; d.k.surf('path', 8, Math.round(len / 0.8), (u, v) => { const s = v * len, q = (u - 0.5) * (n ? 3 : 3.9 + n3(s * 0.23, u > 0.5 ? 3 : 9, 1) * 1.5), [x, z] = w.along(s, q), on = Math.abs((x - SPAN.x) * Math.sin(SPAN.yaw) + (z - SPAN.z) * Math.cos(SPAN.yaw)) < SPAN.half + 0.2; return [x, grid && x < FARM_X && on ? grid.ground(x, z) - 0.2 : height(x, z) + 0.065 + n * 0.004, z]; },
      { side: [0, 1, 0], ink: 0, map: (_u, _v, q) => [q[0] / 6.5, q[2] / 6.5], tint: (u, v, q) => { const e = Math.abs(u * 2 - 1), rut = 1 - 0.16 * smooth(0.14, 0.02, Math.abs(e - 0.42)); return [...mul(mix(hex('#ffeccb'), hex('#d8c79a'), e), rut), (1 - smooth(0.42, 0.98, e + n3(q[0] * 0.5, 4, q[2] * 0.5) * 0.35)) * smooth(0, 1.6, v * len) * smooth(len, len - 2.5, v * len)]; } });
  }));
  // the stream: a ribbon on the water line, whiter where it drops, then over the edge of the land
  piece('stream', 310, -190, -70, 150, (d) => {
    let L = STREAM.len; while (L > 60 && grid.ground(...STREAM.along(L, 0).slice(0, 2) as [number, number]) < waterY(L) - 0.55) L -= 0.4; const drop = (s: number) => smooth(0.05, 0.34, (waterY(s - 1.2) - waterY(s + 1.2)) / 2.4), edge = 0.6; d.k.surf('brook', 6, Math.round(L / 0.7), (u, v) => { const s = v * L, w = (u - 0.5) * 2 * (2.25 + n3(s * 0.21, 249, 0) * 0.5), [x, z] = STREAM.along(s, w); return [x, waterY(s) + 0.02, z]; }, { side: [0, 1, 0], ink: 0, map: (u, v) => [(u - 0.5) * 4.6, v * L], tint: (_u, v, p) => { const f = drop(v * L); return [clamp(p[1] - grid.ground(p[0], p[2])), f, 0, 1]; } });
    for (const [s, w, q] of WET) { if (s > L - 3) continue; const [x0, z0, dir] = STREAM.along(s, w), y = waterY(s) + 0.035, dx = Math.sin(dir), dz = Math.cos(dir), strong = 0.55 + 0.45 * drop(s); d.k.surf('brook', 14, 3, (u, v) => { const a = u * TAU, back = 0.5 + 0.5 * Math.cos(a), r = q * (0.82 + v * (0.55 + 1.7 * back ** 3)), t = Math.cos(a) * r, e = Math.sin(a) * r * (1 - 0.2 * back); return [x0 + dx * t + dz * e, y - Math.max(0, t) * drop(s) * 0.3, z0 + dz * t - dx * e]; }, { wrap: true, side: [0, 1, 0], ink: 0, map: (_u, _v, p) => { const m = STREAM.at(p[0], p[2]); return [m.d, m.s]; }, tint: (_u, v) => [0.16, 0.1, strong * (1 - v), 1 - v] }); }
    const [x0, z0, yaw] = STREAM.along(L - edge, 0), y0 = waterY(L - edge); d.k.at(x0, y0, z0, yaw, () => d.k.surf('fall', 4, 14, (u, v) => { const t = v * 3.4; return [(u - 0.5) * (4 + v * 3), 0.05 - 4.6 * Math.max(0, t - 0.25) ** 2, t * 3.4]; }, { side: [0, 0, 1], ink: 0, map: (u, v) => [u * 1.4, v * 9], tint: (u, v) => [0.5, 1.4, 0.9, smooth(0, 0.08, v) * smooth(1, 0.6, v) * smooth(1, 0.8, Math.abs(u * 2 - 1))] }));
  });
  // ploughed land, and beds for cabbages and pumpkins
  piece('soil', 311, -165, -42, 95, (d) => { for (const f of FIELDS) { if (f.kind === 'wheat') continue; const long = f.w > f.d, L = long ? f.w : f.d, W = long ? f.d : f.w, rows = Math.round(W / 0.95), col = f.kind === 'plough' ? EARTH : mix(EARTH, hex('#8a6a4c'), 0.4);
    d.k.surf('plaster', rows * 6, Math.round(L / 0.7), (u, v) => { const e = Math.min(1, Math.min(u, 1 - u) * 14, Math.min(v, 1 - v) * 16), q = (u - 0.5) * W + n3(v * 5, 3, f.x) * 0.12, t = (v - 0.5) * L, x = f.x + (long ? t : q), z = f.z + (long ? q : t); return [x, height(x, z) - 0.05 + e * (0.13 + 0.12 * Math.cos(u * rows * TAU)) + n3(x * 3, 1, z * 3) * 0.035 * e, z]; }, { side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 2.2, p[2] / 2.2], tint: (u, _v, p) => mul(col, 0.78 + 0.26 * (0.5 + 0.5 * Math.cos(u * rows * TAU)) + n3(p[0] * 1.6, 2, p[2] * 1.6) * 0.12) }); } });
  const greens = cabbage(), gourds = pumpkin(), vines = vine(); for (const f of FIELDS) if (f.kind === 'cabbage' || f.kind === 'pumpkin') { const long = f.w > f.d, L = long ? f.w : f.d, W = long ? f.d : f.w, rows = Math.round(W / 0.95), gap = f.kind === 'cabbage' ? 0.86 : 1.05; for (let i = 0; i < rows; i++) for (let j = 0; j < Math.floor(L / gap); j++) { const q = ((i + 0.0) / rows - 0.5) * W + 0.02, t = (j + 0.5) * gap - L / 2 + (R() - 0.5) * 0.16; if (i === 0 || R() < 0.06) continue; const x = f.x + (long ? t : q), z = f.z + (long ? q : t), y = height(x, z) + 0.14, s = 0.85 + R() * 0.4; if (f.kind === 'cabbage') greens.add(x, y, z, R() * 6, s, s, s, mul(i % 3 === 1 ? hex('#d3b4d8') : [1, 1, 1], 0.9 + R() * 0.16)); else { vines.add(x, y, z, R() * 6, s * 1.05); if (R() < 0.62) gourds.add(x + 0.2, y - 0.02, z + 0.1, R() * 6, 0.75 + R() * 0.65, 0.75 + R() * 0.5, 0.75 + R() * 0.65, mix([1, 1, 1], hex('#ffd9a0'), R())); } } }
  stamps(greens, -164, -40, 62); stamps(gourds, -186, -46, 58); stamps(vines, -186, -46, 58, false);

  // walls, fences and the edges of the land
  const wall = wallStamp(), fence = fenceStamp(), shrubs = bushStamp(), crags = [crag(1, 0.8), crag(2, 0.62), crag(3, 1.05)], stones = crag(4, 0.6);
  const lay = (s: Stamp, x: number, z: number, yaw: number, sx = 1, sy = 1, t: RGB = [1, 1, 1]) => { const e = 1.2, c = Math.cos(yaw), q = Math.sin(yaw), slope = Math.atan2(height(x + c * e, z - q * e) - height(x - c * e, z + q * e), 2 * e); s.add(x, height(x, z), z, yaw, sx, sy, 1, t, 0, slope); };
  for (const r of RUNS) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], L = hyp(dx, dz), n = Math.max(1, Math.round(L / 2.5)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; lay(r.kind === 'wall' ? wall : fence, r.a[0] + dx * t, r.a[1] + dz * t, Math.atan2(-dz, dx), L / n / 2.5, 1, mul([1, 1, 1], 0.94 + R() * 0.1)); } }
  const rock = (x: number, z: number, s: number, dy = 0.25) => crags[(R() * 3) | 0].add(x, height(x, z) - s * dy, z, R() * 6, s * (0.9 + R() * 0.25), s * (0.75 + R() * 0.4), s * (0.9 + R() * 0.25), mul(mix([1, 1, 1], hex('#ffe8cc'), R()), 0.88 + R() * 0.16));
  for (const [x, z, s] of BOULDERS) { rock(x, z, s); if (s > 1.2) stones.add(x + s * 1.05, height(x + s, z) - 0.05, z + s * 0.4, R() * 6, 0.35 * s); }
  const oaks = [treeStamp('oakA', 60, 6.6, '#a9c266', 0.85), treeStamp('oakB', 61, 8, '#8fae5e', 0.85), treeStamp('oakC', 62, 5.8, '#d2bd62', 0.85)], pines = pineStamp(), pops = poplar(), apples = appleTree();
  for (const c of [...LAND, { x: V.x, z: V.z, r: V.r }]) for (let a = R() * 0.1, st = 2.42 / c.r; a < TAU; a += st) {
    const x = c.x + Math.sin(a) * (c.r + 0.75), z = c.z + Math.cos(a) * (c.r + 0.75); if (x > FARM_X || openD(x, z) < 0.5) continue; if (inVale(x, z)) continue; const y = height(x, z), s = Math.abs(STREAM.at(x, z).d);
    if (c.r === V.r && c.x === V.x) lay(fence, x, z, a); else if (s < 3.6) { stones.add(x, y - 0.05, z, R() * 6, 0.5 + R() * 0.4); }
    else if (y > 9.5 || z < -83) { if (R() < 0.62) rock(x + Math.sin(a) * 0.9, z + Math.cos(a) * 0.9, 0.9 + R() * 1.1); else shrubs.add(x, y, z, R() * 6, 0.7 + R() * 0.5, 0.6 + R() * 0.4, 0.8, hex('#e6d9a0')); }
    else if (z > -37) lay(wall, x, z, a, 1, 0.95 + R() * 0.12, mul([1, 1, 1], 0.92 + R() * 0.12)); else { for (const e of [0, 1]) shrubs.add(x + Math.cos(a) * e * 1.2 + Math.sin(a) * R() * 0.5, y - 0.1, z - Math.sin(a) * e * 1.2 + Math.cos(a) * R() * 0.5, R() * 6, 0.95 + R() * 0.35, 1.05 + R() * 0.5, 0.95 + R() * 0.3, mul([1, 1, 1], 0.86 + R() * 0.2)); if (R() < 0.12) oaks[(R() * 3) | 0].add(x + Math.sin(a) * 1.6, y - 0.4, z + Math.cos(a) * 1.6, R() * 6, 0.8 + R() * 0.3); }
  }
  for (const p of POPLARS) { const s = 0.88 + R() * 0.26; pops.add(p.x, height(p.x, p.z), p.z, R() * 6, 0.95, s, 0.95, mul([1, 1, 1], 0.92 + R() * 0.14)); } for (const t of ORCHARD) apples.add(t.x, height(t.x, t.z) - 0.45, t.z, R() * 6, 0.9 + R() * 0.2);
  for (let i = 0, n = 0; i < 5000 && n < 150; i++) {
    const x = -262 + R() * 132, z = -158 + R() * 128, w = openD(x, z), y = height(x, z); if (w < 3 || w > 52 || inVale(x, z, 46) || y < 0 || y > 30 || Math.abs(STREAM.at(x, z).d) < 4) continue; if (Math.abs(height(x + 1.2, z) - y) + Math.abs(height(x, z + 1.2) - y) > 2 || n3(x * 0.035, 261, z * 0.035) < -0.05 || (hyp(x - VIEW.x, z - VIEW.z) < 24 && z > VIEW.z - 6)) continue;
    n++; const s = 0.78 + R() * 0.55; if (y > 9 || (w > 14 && R() < 0.5)) pines.add(x, y - 0.3, z, R() * 6, s * 1.1, s * (1 + R() * 0.35)); else oaks[(R() * 3) | 0].add(x, y - 0.6 * s, z, R() * 6, s, s, s, mul([1, 1, 1], 0.9 + R() * 0.16));
  }
  // outcrops above the edges of the upland, and stones along the water
  for (let i = 0, n = 0; i < 2600 && n < 44; i++) { const x = -250 + R() * 72, z = -140 + R() * 66, w = openD(x, z); if (w < 1.6 || w > 20 || inVale(x, z) || Math.abs(STREAM.at(x, z).d) < 2.5 || (hyp(x - VIEW.x, z - VIEW.z) < 12 && z > VIEW.z)) continue; n++; rock(x, z, 1.2 + R() * R() * 3.2, 0.3); }
  for (let s = 2; s < STREAM.len - 6; s += 0.55) { const e = R() < 0.5 ? -1 : 1, [x, z] = STREAM.along(s, e * (1.5 + R() * 1.6)); if (hyp(x - SPAN.x, z - SPAN.z) < 4) continue; const q = 0.12 + R() * R() * 0.42; stones.add(x, height(x, z) - q * 0.15, z, R() * 6, q, q * 0.8, q, mul([1, 1, 1], 0.8 + R() * 0.25)); }
  for (const [s, w, q] of WET) { const [x, z] = STREAM.along(s, w); stones.add(x, waterY(s) - q * 0.22, z, s * 7, q, q * 0.95, q, mul(hex('#cfc4b4'), 0.72 + n3(s, 1, 9) * 0.2)); }
  stamps(wall, -160, -48, 125); stamps(fence, -165, -46, 105); for (const s of crags) stamps(s, -210, -92, 150); stamps(stones, -192, -70, 95, false); stamps(shrubs, -185, -65, 130); for (const s of oaks) stamps(s, -185, -70, 170); stamps(pines, -200, -95, 190); stamps(pops, -178, -52, 150); stamps(apples, -149, -71, 90);

  // ---------- crops and meadow ----------
  const lane = new Float32Array(130 * 110).fill(99), LX = -250, LZ = -126; for (let j = 0; j < 110; j += 11) jobs.push(() => { for (let q = j; q < j + 11; q++) for (let i = 0; i < 130; i++) lane[q * 130 + i] = laneD(LX + i, LZ + q); });
  const laneAt = (x: number, z: number) => { const u = clamp(x - LX, 0, 128.99), v = clamp(z - LZ, 0, 108.99), i = u | 0, j = v | 0, a = u - i, b = v - j; return (lane[j * 130 + i] * (1 - a) + lane[j * 130 + i + 1] * a) * (1 - b) + (lane[(j + 1) * 130 + i] * (1 - a) + lane[(j + 1) * 130 + i + 1] * a) * b; };
  for (const f of FIELDS) if (f.kind === 'wheat') {
    // A low roof of ears closes the field from afar; the stalks stand through it.
    piece('ears', 320, f.x, f.z, 170, (d) => d.k.surf('grass', 40, 28, (u, v) => { const e = Math.min(u, 1 - u) * f.w, g = Math.min(v, 1 - v) * f.d, x = f.x + (u - 0.5) * f.w, z = f.z + (v - 0.5) * f.d; return [x, height(x, z) + 0.6 * smooth(0, 0.7, Math.min(e, g)) + n3(x * 1.3, 1, z * 1.3) * 0.07, z]; }, { side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 1.6, p[2] / 1.6], tint: (_u, _v, p) => mul(hex('#c99a48'), 0.74 + n3(p[0] * 0.5, 6, p[2] * 0.5) * 0.14) }));
    for (let q = 0; q < 2; q++) jobs.push(() => { const near = new Sown(), mid = new Sown(), pop = new Sown(), n = f.w * f.d * 5.5; for (let i = 0; i < n; i++) { const x = f.x + (q / 2 + R() / 2 - 0.5) * f.w, z = f.z + (R() - 0.5) * f.d, gap = hyp(x - CROW.x, z - CROW.z); if (gap < 1.5) continue; const edge = Math.min(f.w / 2 - Math.abs(x - f.x), f.d / 2 - Math.abs(z - f.z)), t = mul(mix(hex('#f2dfae'), hex('#e6bd68'), clamp(0.5 + n3(x * 0.16, 12, z * 0.16))), 0.84 + R() * 0.16), s = (0.92 + R() * 0.2) * (edge < 0.5 ? 0.86 : 1); (i % 3 ? near : mid).add(x, height(x, z), z, R() * 3.1, 0.95 + R() * 0.3, s, t, (R() - 0.5) * 0.1); if (edge < 0.9 && R() < 0.24) pop.add(x, height(x, z), z, R() * 3, 0.5, 0.72 + R() * 0.2, R() < 0.68 ? hex('#ff6a4a') : hex('#8fa4ff')); }
      const cx = f.x + (q / 2 - 0.25) * f.w; sown('wheat', 'cropN', 2, near, cx, f.z, REACH.near + 8); sown('wheat', 'crop', 2, mid, cx, f.z, REACH.mid + 8); sown('flower', 'cropN', 2, pop, cx, f.z, REACH.near + 8, 0.6); });
  }
  const FC = ['#fff6ea', '#ffe27a', '#ffb7cb', '#c9b2ff', '#ff8a6a', '#ffffff'].map(hex);
  const sow = (x0: number, z0: number, size: number, dense: number, layer: 'near' | 'far') => {
    const g = new Sown(), f = new Sown(), PARTS = 6, n = size * size * dense / PARTS; for (let part = 0; part < PARTS; part++) jobs.push(() => { for (let i = 0; i < n; i++) {
      const x = x0 + R() * size, z = z0 + R() * size; if (x > FARM_X + 0.4) continue; const w = openD(x, z); if (inVale(x, z, 9) || (x < -154 && z < -51 && wayD(x, z) < 1.3)) continue; if (w > 8 || (w > 0 && R() < w / 8)) continue; const v = hyp(x - V.x, z - V.z); if (v < 14 || cropD(x, z) < 0.25) continue;
      const p = laneAt(x, z) + n3(x * 0.3, 21, z * 0.3) * 0.5; if (p < 1.5 + R() * 0.7) continue; const y = height(x, z); if (y < -0.6 || Math.abs(STREAM.at(x, z).d) < 2.1 || hyp(x - MILL.x, z - MILL.z) < 4 || (hyp(x + 177, z + 40.5) < 6.5 && R() < 0.85) || hyp(x - RING.x, z - RING.z) < 3.4) continue;
      const camp = hyp(x - CAMP.x, z - CAMP.z) < CAMP.r + 0.5, long = smooth(-0.15, 0.35, n3(x * 0.055, 71, z * 0.055)), up = smooth(7, 13, y), lawn = smooth(4.5, 1.5, p), s = camp ? 0.17 + R() * 0.08 : (0.3 + R() * 0.26) * (1 + long * 0.75) * (1 - lawn * 0.4) * (1 - up * 0.25) * (layer === 'far' ? 1.05 : 1), t = mul(mix(mix(tint(x, z), hex('#e6dc8a'), long * 0.26 + R() * 0.08), hex('#cfc07c'), up * 0.4), 0.84 + R() * 0.16);
      g.add(x, y, z, R() * 3.1, s * (1.3 + R() * 0.7), s * (0.9 + R() * 0.6), t, (R() - 0.5) * 0.2); if (layer === 'near' && !camp && R() < 0.012 + (n3(x * 0.12, 81, z * 0.12) > 0.22 ? 0.17 : 0)) f.add(x + 0.15, y, z, R() * 3, 0.36 + R() * 0.16, (0.34 + R() * 0.2) * (1 + long * 0.4), FC[Math.floor((n3(x * 0.08, 91, z * 0.08) + 1) * 2.99) % 6]);
    } });
    const c = size / 2; jobs.push(() => sown('grass', layer === 'near' ? 'cropN' : 'cropF', layer === 'near' ? 3 : 2, g, x0 + c, z0 + c, REACH[layer] + size * 0.72)); jobs.push(() => sown('flower', 'cropN', 2, f, x0 + c, z0 + c, REACH.near + size * 0.72, 0.6));
  };
  for (let x = -250; x < FARM_X; x += 26) for (let z = -126; z < -18; z += 26) if (farmD(x + 13, z + 13) < 20) sow(x, z, 26, 6.2, 'near');
  for (let x = -250; x < FARM_X; x += 42) for (let z = -130; z < -18; z += 42) if (farmD(x + 21, z + 21) < 32) sow(x, z, 42, 2.1, 'far');

  // long grass and rushes that hang over the banks
  for (let q = 0; q < 4; q++) jobs.push(() => { const g = new Sown(), f = new Sown(), L = STREAM.len - 9; let cx = 0, cz = 0, n = 0; for (let i = 0; i < 620; i++) { const s = 3 + (q + R()) * L / 4, e = R() < 0.5 ? -1 : 1, w = 2 + R() * R() * 1.7, [x, z, dir] = STREAM.along(s, e * w); if (hyp(x - SPAN.x, z - SPAN.z) < 3.2 || n3(x * 0.25, 33, z * 0.25) < -0.2) continue; const rush = n3(x * 0.4, 44, z * 0.4) > 0.16, h = rush ? 0.95 + R() * 0.4 : 0.42 + R() * 0.25; cx += x; cz += z; n++; g.add(x, height(x, z) - 0.04, z, dir + (R() - 0.5) * 0.8, rush ? 0.6 : 0.85, h, mul(mix(tint(x, z), hex('#8fae62'), 0.5), 0.72 + R() * 0.16), 0.08); if (rush && R() < 0.14) f.add(x, height(x, z), z, R() * 3, 0.4, 0.6, hex('#ffe27a')); } if (n) { sown('grass', 'crop', 3, g, cx / n, cz / n, REACH.mid + 14); sown('flower', 'crop', 2, f, cx / n, cz / n, REACH.mid + 14, 0.6); } });

  // ---------- animals ----------
  interface One { x: number; z: number; p: number; s: number; r: number }
  const herd = (x: number, z: number, n: number, spread: number, roam: number, s0: number): One[] => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + R(), q = spread * Math.sqrt((i + 0.6) / n); return { x: x + Math.sin(a) * q, z: z + Math.cos(a) * q, p: R() * 90, s: s0 * (0.9 + R() * 0.2), r: roam }; });
  const herds: { b: Beast; list: One[]; T: number }[] = [{ b: sheep(), list: [...herd(-210, -43, 9, 7.5, 1.6, 1.12), ...herd(-214, -84, 3, 2.6, 1, 1.05)], T: 13 }, { b: cow(), list: [...herd(-169, -76, 3, 3.4, 1.1, 1.05), ...herd(-219, -40.5, 2, 2.6, 1, 1.05)], T: 21 }];
  const hens = hen(), flock = herd(-177.6, -42.4, 6, 2.6, 1.2, 1), sc = new Matrix(), ro = new Matrix(), mm = new Matrix(); let life: Zone | null = null;
  const put = (s: Stamp, i: number, x: number, y: number, z: number, yaw: number, pitch: number, k: number) => { Matrix.ScalingToRef(k, k, k, sc); Matrix.RotationYawPitchRollToRef(yaw, pitch, 0, ro); sc.multiplyToRef(ro, mm); mm.setTranslationFromFloats(x, y, z); mm.copyToArray(s.data, i * 16); };
  jobs.push(() => { life = zone(-190, -60, 95); const list: AbstractMesh[] = []; for (const h of herds) for (const s of [h.b.body, h.b.head, h.b.a, h.b.b]) { for (const o of h.list) s.add(o.x, 0, o.z, 0); s.build(scene, M, null, true); list.push(...s.meshes); } flock.forEach((o, i) => hens.add(o.x, 0, o.z, 0, 1, 1, 1, hex(['#fff6e6', '#c98a5a', '#8a6250', '#e8c08a', '#fff6e6', '#b87850'][i]))); hens.build(scene, M, null, true); list.push(...hens.meshes); show(life, list, list.filter((m) => /(cow|sheep)B/.test(m.name))); });
  const walk = (o: One, i: number, t: number, T: number, rate: number) => { const q = (t + o.p) / T, n = Math.floor(q), f = q - n, sp = (k: number): [number, number] => [o.x + Math.sin(k * 12.9 + i * 4) * o.r, o.z + Math.sin(k * 7.3 + i * 9) * o.r], a = sp(n), b = sp(n + 1), g = Math.min(1, f / rate), e = g * g * (3 - 2 * g), c = sp(n - 1), y0 = Math.atan2(a[0] - c[0], a[1] - c[1]), y1 = Math.atan2(b[0] - a[0], b[1] - a[1]), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)); return { x: a[0] + (b[0] - a[0]) * e, z: a[1] + (b[1] - a[1]) * e, yaw: y0 + dy * smooth(0, 0.3, g), go: g < 1 ? Math.sin(g * Math.PI) : 0, d: hyp(b[0] - a[0], b[1] - a[1]) * e, rest: smooth(rate, rate + 0.08, f) * smooth(1, 0.93, f) }; };
  const graze = (t: number) => {
    for (const h of herds) { h.list.forEach((o, i) => { const w = walk(o, i, t, h.T, 0.34), y = height(w.x, w.z), sn = Math.sin(w.yaw), cs = Math.cos(w.yaw), k = o.s, e = 0.5, pitch = -Math.atan((height(w.x + sn * e, w.z + cs * e) - height(w.x - sn * e, w.z - cs * e)) / (2 * e)) * 0.8, look = smooth(0.6, 0.9, Math.sin(t * 0.21 + o.p)), down = w.rest * (1 - look), nod = -0.05 + down * h.b.graze + Math.sin(t * 2.2 + o.p) * 0.05 * down, sw = Math.sin(w.d / h.b.step * Math.PI) * 0.42 * Math.min(1, w.go * 2.5), bob = Math.abs(Math.sin(w.d / h.b.step * Math.PI)) * 0.02 * w.go, cp = Math.cos(pitch), sp = Math.sin(pitch), off = (up: number, fw: number): [number, number, number] => { const a = (fw * cp + up * sp) * k; return [w.x + sn * a, y + bob + (up * cp - fw * sp) * k, w.z + cs * a]; };
      put(h.b.body, i, ...off(0, 0), w.yaw, pitch, k); put(h.b.head, i, ...off(h.b.neck[0], h.b.neck[1]), w.yaw + Math.sin(t * 0.37 + o.p * 2) * 0.35 * (1 - down), pitch + nod, k); put(h.b.a, i, ...off(h.b.hip, 0), w.yaw, pitch + sw, k); put(h.b.b, i, ...off(h.b.hip, 0), w.yaw, pitch - sw, k); }); for (const s of [h.b.body, h.b.head, h.b.a, h.b.b]) s.flush(); }
    flock.forEach((o, i) => { const w = walk(o, i, t, 5.5, 0.36), peck = w.rest * Math.max(0, Math.sin(t * 7 + i * 2)) * 0.8; put(hens, i, w.x, height(w.x, w.z) + 0.02 + Math.abs(Math.sin(t * 12)) * 0.02 * w.go, w.z, w.yaw, peck, 1); }); hens.flush();
  };

  // lamps and drifting seeds in one draw; made after the buildings have added theirs
  jobs.push(() => { for (let i = 0; i < 70; i++) { const x = -132 - R() * 96, z = -34 - R() * 44; if (farmD(x, z) < 0) halo.add(x, height(x, z) + 0.9, z, 0.07 + R() * 0.06, [0.5, 0.42, 0.24], 0.4, 1); } halo.build(scene, 'f1-farmhalo', 0.55); all.push(halo.mesh); });

  // Small things of the old downs and the town, too far away to be seen from here.
  const small = others.filter((m) => /^f1-(tuft|flower|pebble|hen|fly|rail|rod|drywall|shrub|wrock)/.test(m.name)).map((m) => { const b = m.getBoundingInfo().boundingSphere; return { m, x: b.centerWorld.x, z: b.centerWorld.z, r: b.radiusWorld + 72, off: false, mask: m.layerMask }; });
  let clock = 0, active = false, hidden = false;
  return {
    colliders, soft: { oaks, pines: [pines], poplars: [pops], apples: [apples], bushes: [shrubs] }, /** True once everything has been made. */ get ready() { return !jobs.length; },
    update(_dt: number, time: number, cam: Vector3) {
      eye.p.copyFrom(cam); water.setVector3('uCam', cam); water.setFloat('uT', time); const wood = cam.x > -92 && cam.z < -100, open = cam.x < -64 && cam.x > -400 && !wood; // later than the old wood, so the two never load at once
     
      if (wood !== hidden) { hidden = wood; for (const m of [...quads, ...far]) m.setEnabled(!wood); } // nothing of this shows between the old trees
      if (open && jobs.length) { const t0 = performance.now(); do jobs.shift()!(); while (jobs.length && performance.now() - t0 < 5); }
      if (!open && !active) return; active = open; if (halo.mat) halo.update(time);
      for (const m of turning) m.rotation.z = time * 0.36 + Math.sin(time * 0.27) * 0.14;
      if (life?.on) graze(time);
      if (time > clock && time - clock < 0.25) return; clock = time; let budget = 4;
      for (const q of small) { const off = cam.x < FARM_X && hyp(cam.x - q.x, cam.z - q.z) > q.r; if (off !== q.off) { q.off = off; q.m.layerMask = off ? 0 : q.mask; } } // the mask, because floor1.ts switches the same meshes on and off itself
      for (const q of zones) {
        const d = hyp(cam.x - q.x, cam.z - q.z), on = open && d < q.r + (q.on ? 2 : 0) && (q.tall || cam.x < -109), near = on && cam.x < -109 && d < q.dark;
        if ((on === q.on && near === q.near) || !(q.list.length || q.cast.length)) { q.on = on; q.near = near; continue; }
        if (!budget--) { clock = -1; break; } // a few at a time; the rest in the next frame
        if (on !== q.on) { q.on = on; for (const m of q.list) m.setEnabled(on); for (const m of q.cast) m.setEnabled(on); }
        if (near !== q.near) { q.near = near; for (const m of q.cast) near ? shadows.addShadowCaster(m, false) : shadows.removeShadowCaster(m, false); }
      }
    },
    dispose() { dead = true; jobs.length = 0; for (const q of zones) for (const m of q.cast) shadows.removeShadowCaster(m, false); for (const m of all) m.dispose(); crops.dispose(); water.dispose(); if (halo.mat) halo.dispose(); },
  };
}
