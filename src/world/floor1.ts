import { focusOf } from '../core/focus';
import { Material, Matrix, Mesh, Quaternion, RenderingGroup, StandardMaterial, Vector3 } from '@babylonjs/core';
import { FLOORS, LAYOUT } from '../core/data';
import type { Circle, Sole } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon, toonLook } from '../render/toon';
import { buildCitadel, crystal, fallStrip, floatIsle, n3 } from './citadel';
import { arcadeTower, hallFront, house, roundTower, sign } from './floor1-build';
import { clamp, cross, fallMaterial, Halos, hex, hullMaterial, Kit, mix, mul, rng, smooth, Stamp, VEIL, veilMaterial, WindPlugin, windClock, type P3, type RGB } from './floor1-geo';
import { landGrid, pathD, trackD, wildD, wildGround, WOOD_LINE, woodA } from './floor1-land';
import { buildWilds, downsPlot } from './floor1-wilds';
import { buildMeadow, type Meadow, type Plot } from './meadow';
import { CAMPS } from '../core/data';
import { barkTex, treeLeaf } from './tree-tex';
import { armourStand, shield, stall, sword, table, well } from './floor1-market';
import { balustrade, bannerCloth, barrel, bush, C, column, crate, Dresser, fallenColumn, ivy, lampPost, lantern, leaves, pot, rockPile, rubble, sack, tree, wallRun } from './floor1-props';
import { buildForestPath } from './forest-path';
import { buildFarms, withFarms, FARM_SOUNDS } from './floor1-farms';
import { buildVale, type Painted } from './floor1-vale';
import { AISLE, naveAt, valeD, VALE_SOUNDS, wayD } from './floor1-vale-plan';
import { FARM_X, laneD, SPAN } from './floor1-farms-plan';
import { skyLight } from '../render/skylight';
import { createSky } from './sky';
import { isleAt, isleTop } from '../core/sky';
import { buildWinds, drawIsles, ISLE_BOXES, islePlot } from './drift';
import { bumpOf, texArena, texBlob, texCobble, texFlag, texFrieze, texGrass, texLeaf, texPlanks, texPlaster, texRock, texRoof, texStone, texTimber, texWater } from './textures';
import type { BuildFloor, FloorWorld } from './types';

const TAU = Math.PI * 2, T = LAYOUT.town, PORTAL = { x: -6.6, z: -70 };
const dist = (x: number, z: number, a: number, b: number) => Math.hypot(x - a, z - b);
/** Point on a town circle: degrees clockwise from +Z (the way to the field). */
const town = (deg: number, r: number): [number, number] => [T.x + Math.sin(deg * Math.PI / 180) * r, T.z + Math.cos(deg * Math.PI / 180) * r];
const facing = (deg: number) => (deg + 180) * Math.PI / 180;

/** Distance outside the flat, walkable footprint (negative inside). */
const flatD = (x: number, z: number) => Math.min(dist(x, z, 0, T.z) - 30, Math.max(Math.abs(x) - 12.6, -62 - z, z + 14), dist(x, z, 0, 0) - 24.5);
/** Distance outside the island. The bay to the right of town and the gap under the bridge open onto the clouds. */
const landD = (x: number, z: number) => {
  const t = Math.max(dist(x, z, 0, -82) - 46, 19 - dist(x, z, 38, -50)), f = Math.max(Math.abs(x) - 30, -64 - z, z + 34), h1 = dist(x, z, -66, -76) - 33, h2 = dist(x, z, 62, -100) - 30;
  return Math.min(t, Math.max(f, 19 - dist(x, z, 38, -50)), h1, h2, dist(x, z, 0, 2) - 27.5);
};
const oldGround = (x: number, z: number) => {
  const w = flatD(x, z), e = landD(x, z) + n3(x * 0.05, 1, z * 0.05) * 5 * smooth(0, 6, w) , roll = smooth(1, 26, w);
  let y = -0.07 + roll * (3.4 + n3(x * 0.022, 4, z * 0.022) * 7.5) + smooth(0, 5, w) * n3(x * 0.11, 7, z * 0.11) * 0.7;
  if (z > -20) y = Math.min(y, 0.4 - w * 0.25);
  if (e > -3) y = y - smooth(-3, 0.5, e) * 1.6 - Math.max(0, e) * (4.2 + n3(x * 0.1, 11, z * 0.1) * 2.4);
  return Math.max(y, -52);
};
const LAND = FLOORS[1].wilds, SEAM = -12.4, MILL = { x: -16.2, z: -61 };
const ground = (x: number, z: number): number => (x < SEAM ? wildGround(x, z, oldGround(x, z)) : oldGround(x, z));

export const buildFloor1: BuildFloor = async (stage: Stage): Promise<FloorWorld> => {
  const { scene, shadows } = stage, sky = createSky(stage, 'sunset'), citadel = buildCitadel(stage, 'backdrop');
  // ---------- materials ----------
  const pic = await treeLeaf(), bark = barkTex(scene), tx = { bark: bark.map, cobble: texCobble(scene), flag: texFlag(scene), stone: texStone(scene), plaster: texPlaster(scene), wood: texTimber(scene), plank: texPlanks(scene), roof: texRoof(scene), grass: texGrass(scene), rock: texRock(scene), frieze: texFrieze(scene), arena: texArena(scene), leaf: texLeaf(scene, pic), blob: texBlob(scene), water: texWater(scene) };
  const bump = { bark: bark.bump, cobble: bumpOf(scene, tx.cobble, 2), flag: bumpOf(scene, tx.flag, 1.3), stone: bumpOf(scene, tx.stone, 1.3), plaster: bumpOf(scene, tx.plaster, 1.3, 1024), plank: bumpOf(scene, tx.plank, 1.1, 1024), wood: bumpOf(scene, tx.wood, 1.1, 512), roof: bumpOf(scene, tx.roof, 1.5, 1024), grass: bumpOf(scene, tx.grass, 0.8, 1024), rock: bumpOf(scene, tx.rock, 1.5, 512), arena: bumpOf(scene, tx.arena, 2), frieze: bumpOf(scene, tx.frieze, 1.6, 512) };
  const W = '#ffffff', fall = fallMaterial(scene, tx.water), veil = veilMaterial(scene), barrierMat = veilMaterial(scene), pillarMat = veilMaterial(scene), hullMat = hullMaterial(scene);
  const blob = new StandardMaterial('f1-blob', scene); blob.disableLighting = true; blob.emissiveColor.set(0.20, 0.12, 0.17); blob.diffuseColor.set(0, 0, 0); blob.specularColor.set(0, 0, 0); blob.diffuseTexture = tx.blob; blob.useAlphaFromDiffuseTexture = true; blob.zOffset = -2; blob.disableDepthWrite = true;
  const leaf = toon(scene, 'f1-leaf', W, { map: tx.leaf, rim: 0.45, rough: 0.9 }); leaf.backFaceCulling = false; new WindPlugin(leaf, 0.16);
  const cloth = toon(scene, 'f1-cloth', W, { rim: 0.4, rough: 0.92 }); new WindPlugin(cloth, 0.35);
  const mats: Record<string, Material> = {
    cobble: toon(scene, 'f1-cobble', W, { map: tx.cobble, bump: bump.cobble, rim: 0, rough: 0.74 }), flag: toon(scene, 'f1-flag', W, { map: tx.flag, bump: bump.flag, rim: 0, rough: 0.76 }), path: toon(scene, 'f1-path', W, { map: tx.flag, bump: bump.flag, rim: 0, rough: 0.78 }),
    stone: toon(scene, 'f1-stone', W, { map: tx.stone, bump: bump.stone, rim: 0.2, rough: 0.82 }), frieze: toon(scene, 'f1-frieze', W, { map: tx.frieze, bump: bump.frieze, rim: 0.2, rough: 0.8 }), arena: toon(scene, 'f1-arena', W, { map: tx.arena, bump: bump.arena, rim: 0, rough: 0.72 }),
    plaster: toon(scene, 'f1-plaster', W, { map: tx.plaster, bump: bump.plaster, rim: 0.2, rough: 0.9 }), bark: toon(scene, 'f1-bark', W, { map: tx.bark, bump: bump.bark, rim: 0.15, rough: 0.94 }), wood: toon(scene, 'f1-wood', W, { map: tx.wood, bump: bump.wood, rim: 0.25, rough: 0.66 }), plank: toon(scene, 'f1-plank', W, { map: tx.plank, bump: bump.plank, rim: 0.25, rough: 0.62 }), roof: toon(scene, 'f1-roof', W, { map: tx.roof, bump: bump.roof, rim: 0.25, rough: 0.68 }),
    grass: toon(scene, 'f1-grass', W, { map: tx.grass, bump: bump.grass, rim: 0, rough: 0.95 }), rock: toon(scene, 'f1-rock', W, { map: tx.rock, bump: bump.rock, rim: 0.2, rough: 0.86 }), paint: toon(scene, 'f1-paint', W, { rim: 0.3, rough: 0.85 }), gloss: toon(scene, 'f1-gloss', W, { rim: 0.5, rough: 0.2 }), steel: toon(scene, 'f1-steel', W, { rim: 0.4, rough: 0.34, metal: 0.8 }),
    lit: glow(scene, 'f1-lit', W), leaf, cloth, blob, fall, veil,
  };
  const halo = new Halos(), arenaHalo = new Halos(), motes = new Halos(), colliders: Circle[] = [], R = rng(91);
  const mk = (name: string, seed: number, h = halo) => { const d = new Dresser(new Kit('f1-' + name), h, seed); d.colliders = colliders; return d; };
  const D = mk('town', 5), F = mk('field', 6), A = mk('arena', 7, arenaHalo), X = mk('far', 8); X.k.inkW = 0; X.colliders = [];

  // ---------- land ----------
  const GA = hex('#c3cb92'), GB = hex('#8ca56a'), GC = hex('#e2d199'), RO = hex('#f2dcc0'), RD = hex('#b397a0');
  const gTint = (x: number, z: number): RGB => { const a = clamp(0.5 + n3(x * 0.045, 2, z * 0.045) * 1.2), b = clamp(n3(x * 0.16, 8, z * 0.16) * 1.4); const far = smooth(-13, -26, x), lush = mix(hex('#9dbb62'), hex('#6f9c48'), a); return mix(mix(mix(GA, GB, a), GC, b * 0.5), mix(lush, hex('#e6e08c'), b * 0.28), far); };
  const N = [64, 116], ext = [SEAM - 0.4, 100, -136, 40], at = (u: number, v: number): P3 => { const x = ext[0] + u * (ext[1] - ext[0]), z = ext[2] + v * (ext[3] - ext[2]); return [x, ground(x, z), z]; };
  X.k.surf('grass', N[0], N[1], at, { side: [0, 1, 0], ink: 0, keep: (p, n) => n[1] > 0.62 && p[1] > -14, tint: (_u, _v, p) => mul(gTint(p[0], p[2]), 1 - 0.35 * smooth(-0.2, -5, p[1])), map: (_u, _v, p) => [p[0] / 9, p[2] / 9] });
  X.k.surf('rock', N[0], N[1], at, { side: [0, 1, 0], ink: 0, keep: (p, n) => !(n[1] > 0.62 && p[1] > -14) && p[1] > -51, tint: (_u, _v, p) => mix(p[1] > -1.4 ? GB : RO, RD, clamp(-p[1] / 34 + n3(p[0] * 0.09, p[1] * 0.1, p[2] * 0.09) * 0.4)), map: (_u, _v, p) => [(p[0] + p[2]) / 11, p[1] / 9 + (p[0] - p[2]) / 40] });

  // The west is drawn from a finer grid, and people walk on that same grid.
  const land = withFarms(landGrid(ground), oldGround), wat = (u: number, v: number): P3 => { const x = land.x0 + u * (SEAM - land.x0), z = land.z0 + v * (land.z1 - land.z0); return [x, (x < -20 ? land.height(x, z) : ground(x, z)) - 0.07 * smooth(14, 11, woodA(x, z)) * smooth(1.5, 4, trackD(x, z)), z]; };
  const WN = [Math.round((SEAM - land.x0) / 1.25), land.nz], SNOW = hex('#fffaf6'), EARTH = hex('#dcc79a'), SOIL = hex('#5d5638'), WOODS = hex('#6d8248'), WAY = hex('#8d7a58');
  // Dark ground under and behind the old wood, so nothing pale shows between its trees, also before it has loaded.
  const wooded = (c: RGB, x: number, z: number): RGB => { const a = woodA(x, z), n = n3(x * 0.13, 61, z * 0.13) * 4; if (a > 52) return c; return mix(mix(mix(c, WOODS, smooth(38, 26, a + n) * smooth(-1, 7, wildD(x, z)) * 0.85), SOIL, smooth(20, 13.5, a + n)), WAY, smooth(3.1, 1.2, a) * 0.85); };
  X.k.surf('grass', WN[0], WN[1], wat, { side: [0, 1, 0], ink: 0, keep: (p, n) => n[1] > 0.7 && p[1] > -14 && p[1] < 27, tint: (_u, _v, p) => mul(wooded(mix(gTint(p[0], p[2]), EARTH, 0.75 * smooth(2.6, 1.2, Math.min(pathD(p[0], p[2]), trackD(p[0], p[2]) + 0.25))), p[0], p[2]), 1 - 0.35 * smooth(-0.4, -5, p[1])), map: (_u, _v, p) => [p[0] / 9, p[2] / 9] });
  X.k.surf('rock', WN[0], WN[1], wat, { side: [0, 1, 0], ink: 0, keep: (p, n) => !(n[1] > 0.7 && p[1] > -14 && p[1] < 27) && p[1] > -51, tint: (_u, _v, p) => mix(wooded(mix(p[1] > 1 ? mix(GB, RD, smooth(3, 13, p[1])) : p[1] > -1.4 ? GB : RO, RD, clamp(-p[1] / 34 + n3(p[0] * 0.09, p[1] * 0.1, p[2] * 0.09) * 0.4)), p[0], p[2]), SNOW, smooth(29, 40, p[1] + n3(p[0] * 0.05, 5, p[2] * 0.05) * 14)), map: (_u, _v, p) => [(p[0] + p[2]) / 11, p[1] / 9 + (p[0] - p[2]) / 40] });

  // ---------- town: Celestial Market ----------
  const k = D.k, rail = (deg: number) => (deg > 20 && deg < 66 ? 24.3 : 29.6);
  k.surf('cobble', 72, 13, (u, v) => { const a = (u % 1) * 360, r = rail(a) * v, [x, z] = town(a, r); return [x, 0, z]; }, { wrap: true, side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 5.2 + p[2] * 0.02, p[2] / 5.2 - p[0] * 0.02], tint: (_u, v, p) => mul(mix([1, 1, 1], hex('#e9d3b8'), clamp(0.5 + n3(p[0] * 0.09, 3, p[2] * 0.09) * 1.5)), (1.02 - 0.22 * smooth(0.72, 0.85, v)) * (0.95 + 0.1 * n3(p[0] * 0.3, 5, p[2] * 0.3))) });
  const roofs = [hex('#ee8a66'), hex('#d8694c'), hex('#c96a5c'), hex('#e59668')], place = (deg: number, r: number, f: () => void) => { const [x, z] = town(deg, r); k.at(x, 0, z, facing(deg), f); };
  place(68, 21.4, () => house(D, 8.6, 6.6, { floors: 2, h1: 2.6, roof: roofs[0], bays: '/wfw\\', ground: 'ss', shut: hex('#6f8f6a'), bloom: hex('#ffd36e'), sign: 'mug' }));
  place(93, 22.4, () => house(D, 7.4, 6.4, { floors: 1, roof: roofs[1], bays: 'xwx', ground: 's', shut: hex('#547d9c'), ridgeX: true }));
  place(116, 21.0, () => house(D, 7.6, 6.6, { floors: 2, h1: 2.5, roof: roofs[2], bays: 'wfw', shut: hex('#a4574a'), bloom: hex('#ffb1c4'), plaster: hex('#ffe9c6') }));
  // The Climbers' Hall. Its inside is world/hall.ts; the way in is HALL.door.
  place(140, 21.6, () => { house(D, 8.8, 7.2, { floors: 2, h0: 3.3, h1: 2.6, roof: hex('#4f7f96'), bays: '/wffw\\', shut: hex('#8f3a30'), door: 0, ground: '.' }); hallFront(D); });
  place(164, 25.4, () => house(D, 6.4, 6, { floors: 1, roof: roofs[0], shut: hex('#6f8f6a') }));
  place(196, 25.4, () => house(D, 6.6, 6, { floors: 1, roof: roofs[1], stoneBase: false }));
  place(219, 21.4, () => house(D, 7.6, 6.6, { floors: 2, h1: 2.5, roof: roofs[3], bays: 'xfx', shut: hex('#547d9c'), bloom: hex('#ffd36e') }));
  place(242, 21.2, () => house(D, 7.4, 6.6, { floors: 1, h1: 2.9, roof: roofs[0], bays: 'fwf', shut: hex('#a4574a'), sign: 'potion' }));
  place(301, 21.6, () => house(D, 7.4, 6.4, { floors: 2, h1: 2.5, roof: roofs[2], bays: 'xwx', shut: hex('#6f8f6a'), plaster: hex('#f8e6cb') }));

  // inlaid compass rings mark the middle of the plaza
  for (const [r0, r1, band] of [[0, 1.5, 3], [1.5, 2.6, 2], [8.2, 9.3, 3]]) { const reps = Math.max(1, Math.round((Math.PI * (r0 + r1)) / ((r1 - r0) * 4))); k.surf('arena', 80, 1, (u, v) => { const t = (u % 1) * TAU, q = r0 + (r1 - r0) * v; return [T.x + Math.sin(t) * q, 0.012, T.z + Math.cos(t) * q]; }, { wrap: true, side: [0, 1, 0], ink: 0, color: hex('#ece0cc'), map: (u, v) => [u * reps, band / 4 + 0.003 + v * 0.244] }); }
  // hidden smithy: an arch in an ivied wall, a short alley, a cold forge at its end
  const S = LAYOUT.smith; {
    wallRun(D, [-11.6, S.z + 1.9], [-11.6, S.z + 4.6], 3.5, 0.7, { cren: false, ivy: 3 }); wallRun(D, [-11.6, S.z - 1.9], [-11.6, S.z - 4.6], 3.5, 0.7, { cren: false, ivy: 3 });
    wallRun(D, [-12, S.z + 4.6], [-21, S.z + 4.6], 3.7, 0.7, { cren: false, ivy: 4 }); wallRun(D, [-12, S.z - 4.6], [-21, S.z - 4.6], 3.7, 0.7, { cren: false, ivy: 4 });
    k.at(-11.6, 0, S.z, Math.PI / 2, () => { k.arch('stone', 0, 2.55, 0, 3.9, 1.75, 0.72, 3.15, 1.25, { color: C.stone, voussoirs: true, seg: 9 }); for (const s of [-1, 1]) k.box('stone', s * 1.76, 0, 0, 0.42, 2.6, 0.82, { color: C.stone, ao: 0.62 }); k.box('stone', 0, 4.28, 0, 4.1, 0.18, 0.95, { color: C.stone }); k.at(1.2, 3.35, 0.4, 0, () => sign(D, 'anvil')); lantern(D, -1.5, 1.95, 0.55); for (const x of [-1.5, -0.2, 1.7]) ivy(k, x, 4.4, 0.42, 1.2, 1.1); });
    k.at(S.x, 0, S.z, 0, () => {
      // lean-to over the forge
      for (const z of [-3.6, 0.2, 3.9]) k.box('wood', -2.9, 0, z, 0.17, 3.1, 0.17, { color: C.wood }); k.box('wood', -2.9, 3.0, 0.1, 0.18, 0.2, 8.4, { color: C.wood });
      k.surf('roof', 4, 8, (u, v) => [-8 + u * 5.7, 4.55 - u * 1.45, -4.3 + v * 8.8], { side: [0.3, 1, 0], color: hex('#b98a7c'), map: (u, v) => [v * 3.4, 1 - u * 2.2] }); k.surf('wood', 1, 1, (u, v) => [-8 + u * 5.7, 4.44 - u * 1.45, -4.3 + v * 8.8], { side: [0, -1, 0], color: C.woodD, ink: 0 }); k.surf('wood', 1, 1, (u, v) => [-2.28, 3.12 - v * 0.2, -4.3 + u * 8.8], { side: [1, 0, 0], color: C.wood, ink: 0 });
      k.box('stone', -7.6, 0, 0, 0.7, 4.6, 9, { color: C.stoneD, ao: 0.6 });
      // the forge itself, unlit
      k.box('stone', -5.7, 0, -1.7, 2.1, 0.95, 2.5, { color: C.stone, ao: 0.6 }); k.box('stone', -5.7, 0.95, -1.7, 2.25, 0.14, 2.65, { color: C.stoneD }); k.box('paint', -5.5, 1.09, -1.7, 1.4, 0.04, 1.7, { color: hex('#4a3d48'), ink: 0 }); for (let i = 0; i < 16; i++) k.ball('paint', -5.5 + (D.R() - 0.5) * 1.1, 1.14, -1.7 + (D.R() - 0.5) * 1.4, 0.11, 0.08, 0.1, 6, { color: mul(hex('#5b4e5c'), 0.8 + D.R() * 0.5), ink: 0 });
      k.box('stone', -6.0, 2.25, -1.7, 1.9, 1.1, 2.4, { color: C.stone, taper: [0.55, 0.5] }); k.box('stone', -6.2, 3.3, -1.7, 1.0, 3.4, 1.15, { color: C.stoneD }); for (const z of [-2.75, -0.65]) k.box('stone', -6.4, 1.05, z, 0.6, 1.25, 0.32, { color: C.stone }); D.contact(-5.7, -1.7, 3.6, 4, 0, 0.75); D.solid(-5.6, -1.2, 1.3); D.solid(-5.6, -2.4, 1.3);
      k.at(-6.1, 1.2, 0.2, 0.4, () => { k.surf('wood', 10, 4, (u, v) => { const a = u * TAU, r = 0.36 * (1 - v * 0.8); return [Math.sin(a) * r, Math.cos(a) * r * 0.6, -v * 0.9]; }, { wrap: true, color: hex('#a8674a') }); });
      // anvil on a stump, clear of the smith's feet
      k.at(-0.4, 0, -2.4, 0.5, () => { k.cyl('wood', 0, 0, 0, 0.36, 0.32, 0.55, 14, { color: C.woodL, ao: 0.6 }); k.box('steel', 0, 0.55, 0, 0.5, 0.08, 0.3, { color: C.iron }); k.box('steel', 0, 0.63, 0, 0.26, 0.14, 0.2, { color: C.iron }); k.box('steel', 0.02, 0.77, 0, 0.66, 0.17, 0.27, { color: mul(C.iron, 1.15) }); k.surf('steel', 10, 4, (u, v) => { const a = u * TAU, r = 0.12 * (1 - v * 0.85); return [-0.31 - v * 0.38, 0.86 + Math.cos(a) * r * 0.7 + v * 0.02, Math.sin(a) * r]; }, { wrap: true, color: mul(C.iron, 1.15) }); k.rod('wood', [0.1, 0.96, 0.05], [0.42, 1.0, 0.2], 0.018, 6, { color: C.woodL, ink: 0 }); k.box('steel', 0.08, 0.94, 0.04, 0.09, 0.09, 0.2, { color: C.steel, ink: 0 }); D.contact(0, 0, 1.4, 1.3, 0, 0.7); D.solid(0, 0, 0.45); });
      k.lathe('plank', -4.0, 0, 2.6, [[0.42, 0], [0.48, 0.62], [0.42, 0.62], [0.4, 0.5]], 18, { color: C.wood, ao: 0.65 }); k.lathe('gloss', -4.0, 0.5, 2.6, [[0.42, 0], [0, 0.001]], 16, { color: hex('#4f8b9a'), ink: 0 }); D.solid(-4.0, 2.6, 0.5); D.contact(-4, 2.6, 1.5, 1.5, 0, 0.7);
      k.box('wood', -7.1, 1.5, 2.2, 0.1, 0.1, 2.6, { color: C.wood }); for (let i = 0; i < 5; i++) k.at(-7.05, 1.55, 1.2 + i * 0.5, Math.PI / 2, () => sword(D, 0, 0, 0, 0.9, C.gold)); k.at(-7.1, 0, 3.2, Math.PI / 2, () => shield(D, 0, 1.1, 0.2, 0.4, C.red));
    });
    crate(D, -13.1, S.z + 3.8, 0.75, 0.2); crate(D, -13.1, S.z + 3.8, 0.55, 0.7, 0.75); barrel(D, -14.1, S.z + 3.9); barrel(D, -12.7, S.z - 3.9, 1.05); sack(D, -13.6, S.z - 3.9, 1.1); sack(D, -14.1, S.z - 3.5, 0.95); lantern(D, S.x - 2.9, 2.3, S.z + 0.4);
  }

  // teleport gate: the glowing centrepiece
  k.at(PORTAL.x, 0, PORTAL.z, Math.atan2(4.5 - PORTAL.x, -92 - PORTAL.z), () => {
    k.lathe('arena', 0, 0, 0, [[1.95, 0], [1.95, 0.14], [1.6, 0.16], [1.58, 0.3], [0, 0.31]], 40, { color: C.stone, ao: 0.7, map: (u, v) => [u * 2, 0.51 + v * 0.23] }); D.contact(0, 0, 5.4, 5.4, 0, 0.7);
    for (const s of [-1, 1]) { k.box('stone', s * 1.18, 0.3, 0, 0.5, 0.34, 0.72, { color: C.stone, ao: 0.7 }); k.box('stone', s * 1.18, 0.64, 0, 0.36, 2.15, 0.54, { color: C.stone }); k.box('lit', s * 1.18, 0.9, 0.275, 0.05, 1.6, 0.02, { color: hex('#7fe6ff'), ink: 0 }); k.box('lit', s * 1.18, 0.9, -0.275, 0.05, 1.6, 0.02, { color: hex('#7fe6ff'), ink: 0 }); k.box('stone', s * 1.18, 2.79, 0, 0.5, 0.2, 0.7, { color: C.stone }); crystal(k, s * 1.18, 3.0, 0, 0.1, 0.48, 7 + s); D.halo.add(...k.world(s * 1.18, 3.25, 0), 0.8, [0.16, 0.5, 0.62], 0.3); }
    // pointed arch head
    const arc = (t: number, r: number): [number, number] => { const s = t < 0.5 ? -1 : 1, q = t < 0.5 ? t * 2 : 2 - t * 2, a = q * 1.12; return [s * (1.18 - (1 - Math.cos(a)) * r * 1.02), 2.9 + Math.sin(a) * r]; };
    for (const [r0, r1, dz, m] of [[1.95, 2.4, 0.27, 'stone'], [2.02, 2.09, 0.29, 'lit']] as const) for (const s of [-1, 1]) k.surf(m, 20, 1, (u, v) => { const [x, y] = arc(u, 2.09), l = v ? r1 - 2.09 : r0 - 2.09; const c = u - 0.5; return [x + (c === 0 ? 0 : Math.sign(c)) * l * 0.8, y + l * 0.75, s * dz]; }, { side: [0, 0, s], color: m === 'lit' ? hex('#7fe6ff') : C.stone, ink: s > 0 && m === 'stone' ? 0.003 : 0 });
    for (const [off, s] of [[0.31, 1], [-0.14, -1]] as const) k.surf('stone', 20, 1, (u, v) => { const [x, y] = arc(u, 2.09), c = Math.sign(u - 0.5); return [x + c * off * 0.8, y + off * 0.75, (v - 0.5) * 0.54]; }, { side: s > 0 ? 'out' : 'in', color: C.stone, ink: 0 });
    crystal(k, 0, 4.75, 0, 0.16, 0.8, 21); D.halo.add(...k.world(0, 5.1, 0), 1.5, [0.2, 0.55, 0.68], 0.3); D.halo.add(...k.world(0, 2.2, 0.2), 4.2, [0.10, 0.30, 0.42], 0.2, 0, 0.6);
    const head = (x: number) => { const q = Math.acos(clamp(1 - (1.18 - Math.abs(x)) / (2.09 * 1.02), -1, 1)); return 2.9 + Math.sin(q) * 2.09 - 0.05; };
    k.surf('lit', 16, 6, (u, v) => { const x = (u - 0.5) * 2.02; return [x, 0.32 + (head(x) - 0.32) * v, 0]; }, { side: [0, 0, 1], ink: 0, tint: (u, v) => mix(hex('#1b56a8'), hex('#3fa9dc'), 1 - Math.hypot(u - 0.5, (v - 0.45) * 0.8) * 1.6) }); k.surf('lit', 16, 6, (u, v) => { const x = (u - 0.5) * 2.02; return [x, 0.32 + (head(x) - 0.32) * v, -0.01]; }, { side: [0, 0, -1], ink: 0, color: hex('#2f7fc4') });
    for (const z of [0.05, -0.05]) k.surf('veil', 16, 6, (u, v) => { const x = (u - 0.5) * 2.02; return [x, 0.32 + (head(x) - 0.32) * v, z]; }, { side: [0, 0, 1], ink: 0, map: (u, v) => [u, v], tint: () => [1, 1, 1, VEIL.portal] });
    k.surf('blob', 1, 1, (u, v) => [(u - 0.5) * 3, 0.325, (v - 0.5) * 3], { side: [0, 1, 0], ink: 0, map: (u, v) => [u, v], tint: () => [1, 1, 1, 0.3] }); D.solid(0, 0, 1.6);
  });

  // field gate, clock tower and curtain wall
  for (const s of [-1, 1]) { roundTower(D, s * 7.5, 0, -55, 2, 9.6); D.colliders.push({ x: s * 7.5, z: -55, r: 2.4 }); D.contact(s * 7.5, -55, 7, 7, 0, 0.75); }
  k.at(0, 0, -55, 0, () => { k.arch('stone', 0, 0, 0, 12, 7.8, 1.7, 9.4, 6.3, { color: C.stone, voussoirs: true, seg: 16 }); k.box('frieze', 0, 6.75, 0, 11.4, 0.7, 1.82, { color: C.stone, ink: 0 }); k.box('stone', 0, 7.8, 0, 12, 0.22, 2, { color: C.stone }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box('stone', -5.2 + i * 1.3, 8, s * 0.8, 0.72, 0.7, 0.32, { color: C.stone }); for (const s of [-1, 1]) k.at(s * 5.2, 6.4, -1.05, Math.PI, () => { k.rod('wood', [-0.75, 0.05, 0], [0.75, 0.05, 0], 0.035, 6, { color: C.wood }); bannerCloth(k, 1.25, 3.1, C.blue, C.gold); }); });
  wallRun(D, [-9.3, -55.2], [-15.2, -57.4], 5.2, 1.3, { ivy: 3 }); wallRun(D, [9.3, -55.4], [10.4, -55.8], 3, 1.0, { cren: false, ivy: 1 });
  k.at(-18.4, 0, -59.6, facing(318), () => {
    k.box('stone', 0, -0.5, 0, 5.6, 1.6, 5.6, { color: C.stoneD, ao: 0.6 }); k.box('stone', 0, 1, 0, 5, 15.5, 5, { color: C.stone, ao: 0.75 }); D.solid(0, 0, 3.3); D.contact(0, 0, 8.6, 8.6, 0, 0.8); for (const y of [6, 11.4, 16.4]) k.box('stone', 0, y, 0, 5.5, 0.35, 5.5, { color: C.stone }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('stone', sx * 2.4, 0, sz * 2.4, 0.75, 16.6, 0.75, { color: C.stone, ao: 0.6 }); k.box('frieze', 0, 10.6, 0, 5.12, 0.75, 5.12, { color: C.stone, ink: 0 });
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * Math.PI / 2, () => {
      k.at(0, 14, 2.56, 0, () => { k.lathe('steel', 0, 0, 0, [[1.55, 0], [1.55, 0.12], [1.36, 0.14]], 36, { color: C.brass, ink: 0 }); k.lathe('paint', 0, 0.02, 0, [[1.38, 0], [0, 0.05]], 36, { color: hex('#fff6de'), ink: 0 }); for (let h = 0; h < 12; h++) { const a = h / 12 * TAU; k.box('paint', Math.sin(a) * 1.14, 0.05, Math.cos(a) * 1.14, 0.09, 0.04, h % 3 ? 0.2 : 0.34, { color: hex('#4a3542'), ry: a, ink: 0 }); } k.box('paint', 0.22, 0.09, 0.32, 0.1, 0.03, 0.85, { color: hex('#4a3542'), ry: 0.6, ink: 0 }); k.box('paint', -0.42, 0.1, 0.25, 0.07, 0.03, 1.1, { color: hex('#4a3542'), ry: -1.03, ink: 0 }); }, 1, Math.PI / 2);
      k.arch('stone', 0, 16.75, 2.15, 4.9, 3.5, 0.6, 2.3, 2.9, { color: C.stone, voussoirs: true, seg: 9 }); if (i < 2) k.box('paint', 0, 8.2, 2.5, 0.7, 1.7, 0.05, { color: hex('#5b4350'), ink: 0 });
    });
    k.ball('steel', 0, 18.2, 0, 0.75, 0.85, 0.75, 14, { color: C.brass }); k.box('stone', 0, 20.25, 0, 5.7, 0.4, 5.7, { color: C.stone });
    k.surf('roof', 4, 8, (u, v) => { const c = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]][Math.round(u * 4)], q = 3.3 * Math.pow(1 - v, 1.3); return [c[0] * q, 20.6 + v * 7.4, c[1] * q]; }, { flat: true, tint: (_u, v) => mul(hex('#a9b6cc'), 0.86 + v * 0.16), map: (u, v) => [u * 8, v * 3] }); k.cyl('steel', 0, 27.8, 0, 0.08, 0.02, 1.8, 6, { color: C.brass }); ivy(k, 1.4, 5.8, 2.55, 1.8, 3.6); ivy(k, -1.6, 4.2, 2.55, 1.5, 3);
  });
  // open side: a balustrade over the cloud sea, with the tavern terrace in front of it
  balustrade(D, [26, 34, 42, 50, 58].map((a) => town(a, 23.4)), 0, 0.8); table(D, 11.6, -63.2); table(D, 15.4, -66.4, 3); table(D, 9.6, -59.6, 3); lampPost(D, 13.2, -60.2, 2.2); pot(D, 18.9, -65.6, 1.3, hex('#ffd36e')); pot(D, 8.6, -57.6, 1.2, hex('#ff9fae'));
  // market
  stall(D, 16.3, -80, -Math.PI / 2, 'potion', C.teal, C.cream); stall(D, 13.5, -86.5, -1.3, 'arms', C.red, C.cream); stall(D, -10.4, -86.6, 1.1, 'fruit', hex('#dd9440'), C.cream); stall(D, 16.6, -72.6, -1.95, 'cloth', hex('#7a68a8'), C.cream);
  armourStand(D, 14.5, -89.5, -0.9); armourStand(D, 6.0, -88.8, 0.3); barrel(D, 13.4, -83.6); barrel(D, 14.1, -84.1, 1.08); crate(D, 13.5, -77.2, 0.8, 0.3); crate(D, 14.4, -76.7, 0.7, 0.9); crate(D, 13.8, -76.9, 0.55, 0.5, 0.8); sack(D, 12.8, -76.4); barrel(D, -12.9, -83.8); sack(D, -8.2, -88.6); crate(D, -7.6, -89.2, 0.7, 0.4); pot(D, -12.6, -81.8, 1.2); pot(D, 6.9, -91.2, 1.1, hex('#ffd36e'));
  well(D, 10.2, -69.6 + 1.8 - 7.2); for (const [a, r, y] of [[205, 17, 0.4], [150, 17.5, 2.8], [283, 17.8, 1.9]]) { const [x, z] = town(a, r); lampPost(D, x, z, y); }
  { const [x, z] = town(290, 18.6); tree(D, x, 0, z, 6.4, hex('#a6b873'), 1.2); D.colliders.push({ x, z, r: 0.6 }); k.lathe('stone', x, 0, z, [[1.25, 0], [1.25, 0.42], [1.02, 0.42], [1.0, 0.3], [0, 0.32]], 22, { color: C.stone, ao: 0.6 }); D.contact(x, z, 3.6, 3.6, 0, 0.6); const [p, q] = town(180, 24); tree(D, p, 0, q, 7.5, hex('#a3b571'), 1.2); D.colliders.push({ x: p, z: q, r: 0.7 }); }
  for (const [x, z, y] of [[7.6, -82.4, 2.6], [-5.4, -85.2, 0.5]]) { lampPost(D, x, z, y); pot(D, x + 0.7, z + 0.55, 1.25, hex('#ffb1c4')); pot(D, x - 0.6, z - 0.5, 0.95, hex('#ffe08a')); }
  // bunting between the houses
  const string = (a: P3, b: P3, sag: number) => { const n = 15, P = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, cs = [C.red, C.gold, C.teal, C.cream, C.blue]; for (let i = 0; i < n; i++) { k.rod('paint', P(i / n), P((i + 1) / n), 0.012, 4, { color: hex('#8a6a58'), ink: 0 }); const c = P((i + 0.5) / n); for (const s of [1, -1]) k.surf('cloth', 1, 1, (u, v) => [c[0] + ux * (u - 0.5) * 0.42 * (1 - v), c[1] - v * 0.52, c[2] + uz * (u - 0.5) * 0.42 * (1 - v)], { side: [-uz * s, 0, ux * s], ink: 0, tint: (_u, v) => [...cs[i % 5], v * 0.5] }); } };
  { const p = (a: number, r: number, y: number): P3 => { const [x, z] = town(a, r); return [x, y, z]; }; string(p(140, 20.6, 6.2), p(219, 20.8, 6.2), 1.1); string(p(68, 21, 7), p(140, 21, 6.2), 1.5); string(p(219, 21, 7), p(301, 21.2, 6.8), 1.6); }
  // skyline and greenery behind the houses
  for (const [deg, r, h] of [[81, 33, 8], [105, 32, 9], [129, 32.5, 8.5], [152, 33, 9.5], [172, 35, 8], [187, 34, 9], [207, 33.5, 9], [230, 32.5, 8], [253, 33, 9.5], [287, 33, 8.5], [312, 32, 8]]) { const [x, z] = town(deg, r); tree(D, x, ground(x, z), z, h, mix(C.leaf, hex('#d3bf78'), R() * 0.7), 0.8); }
  for (const deg of [82, 104, 128, 152, 171, 189, 208, 231, 254]) { const [x, z] = town(deg, 28.6); bush(D, x, 0, z, 1.3 + R() * 0.5, R() < 0.5 ? hex('#ffd9e0') : undefined); }
  { const [x, z] = town(108, 39); roundTower(X, x, ground(x, z) - 1, z, 3.2, 19, { roof: hex('#b1bdd2') }); const [p, q] = town(262, 40); roundTower(X, p, ground(p, q) - 1, q, 3.4, 21, { roof: hex('#d8694c') }); const [r, s] = town(232, 43); roundTower(X, r, ground(r, s) - 1, s, 2.6, 15); }
  for (let i = 0; i < 2; i++) X.k.at(-29 - i * 7.6, -3, -24 + i * 1.2, -0.16, () => { X.k.box('stone', -3.3, -24, 0, 1.1, 24, 2.4, { color: C.stoneD }); X.k.arch('stone', 0, 0, 0, 7.7, 12.4, 2.4, 5.6, 10.6, { color: mul(C.stone, 0.96), seg: 12, voussoirs: true }); X.k.arch('stone', -1.92, 12.4, 0, 3.85, 5, 2, 2.5, 4.1, { color: C.stone, seg: 8 }); X.k.arch('stone', 1.92, 12.4, 0, 3.85, 5, 2, 2.5, 4.1, { color: C.stone, seg: 8 }); X.k.box('stone', 0, 17.4, 0, 7.7, 0.5, 2.9, { color: C.stone }); });

  // ---------- field: meadow road, then the bridge ----------
  const f = F.k, road = (z: number) => Math.sin(z * 0.13) * 0.9 * smooth(-34, -40, z);
  f.surf('path', 10, 26, (u, v) => { const z = -57 + v * 24.5, w = 3.5 + n3(3, z * 0.2, u > 0.5 ? 1 : 7) * 1.3 + smooth(-41, -33, z) * 8; return [road(z) + (u - 0.5) * 2 * w, 0.012, z]; }, { side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 6.5, p[2] / 6.5], tint: (u, _v, p) => { const e = Math.abs(u * 2 - 1); return [...mix([1, 1, 1], hex('#d9d6a0'), e * e * 0.8), clamp((1 - e) * 3.2 + n3(p[0] * 0.8, 3, p[2] * 0.8) * 0.8 * (e > 0.3 ? 1 : 0)) * (e > 0.97 ? 0 : 1)]; } });
  f.surf('flag', 16, 14, (u, v) => [(u - 0.5) * 25, 0.018, -34 + v * 17], { side: [0, 1, 0], ink: 0, map: (_u, _v, p) => [p[0] / 6.5, p[2] / 6.5], tint: (u, _v, p) => { const e = Math.abs(u * 2 - 1); return mul(mix([1, 1, 1], hex('#c9cc92'), clamp(e * e * 0.75 + n3(p[0] * 0.25, 9, p[2] * 0.25) * 0.8)), 1.03 - 0.25 * smooth(0.82, 1, e)); } });
  f.box('stone', 0, -1.5, -25.5, 25.2, 1.49, 17, { color: C.stoneD, ink: 0 }); for (const s of [-1, 1]) { f.at(s * 12.1, -11.5, -26.5, Math.PI / 2, () => f.arch('stone', 0, 0, 0, 15.5, 11.4, 1.4, 11.8, 9.6, { color: C.stone, seg: 18, voussoirs: true, ink: 0 })); f.box('stone', s * 12.35, -0.42, -26, 0.9, 0.42, 16.4, { color: C.stone }); for (let i = 0; i < 6; i++) f.at(s * 12.85, 0, -33 + i * 2.7, s * Math.PI / 2, () => ivy(f, 0, 0.05, 0, 1.5 + F.R(), 1.6 + F.R() * 1.6)); }
  f.surf('stone', 12, 10, (u, v) => { const a = u * Math.PI; return [(v - 0.5) * 24, -11.5 + 3.7 + Math.sin(a) * 5.85, -26.5 - Math.cos(a) * 5.85]; }, { side: 'in', color: mul(C.stoneD, 0.8), ink: 0 });
  for (const s of [-1, 1]) {
    balustrade(F, [-33.4, -30.2, -27, -23.8, -20.6].map((z) => [s * 11.75, z] as [number, number]), 0, 0.85);
    // low field walls, broken by gaps and columns
    wallRun(F, [s * 11.9, -54.4], [s * 11.9, -48.6], 1.5, 0.75, { cren: false, ivy: 2 }); if (s > 0) wallRun(F, [s * 11.9, -46.8], [s * 11.9, -41.2], 1.15, 0.75, { cren: false, ivy: 2 }); wallRun(F, [s * 11.9, -39.4], [s * 11.9, -34.2], 1.4, 0.75, { cren: false, ivy: 2 });
    rubble(F, s * 11.6, -48.1, 5, 0.6, 0.5); rubble(F, s * 11.5, -39.9, 5, 0.6, 0.5); column(F, s * 10.5, 0, -52.6, 0.42, 4.6, s < 0); column(F, s * (s > 0 ? 10.5 : 11.4), 0, s > 0 ? -44.4 : -48.2, 0.42, s > 0 ? 2.1 : 4.4, s > 0); column(F, s * 10.4, 0, -35.4, 0.45, 4.8);
    lampPost(F, s * 10.3, -31.8, s > 0 ? Math.PI : 0, 3.2); lampPost(F, s * 10.3, -48.4, s > 0 ? Math.PI : 0);
  }
  fallenColumn(F, -9.6, -38.4, 0.5, 0.46, 4.2); fallenColumn(F, 9.7, -40.2, -0.35, 0.46, 3.8); rockPile(F, 9.8, 0, -49.6, 0.9, 4); rockPile(F, -9.9, 0, -56.0 + 7.6, 0.8, 3);
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = -56 + R() * 21, x = s * (9.9 + R() * 1.3); if (s < 0 && Math.abs(z + 44) < 4.6) continue; bush(F, x, 0, z, 0.4 + R() * 0.45, [hex('#ffb1c4'), hex('#ffe08a'), hex('#d8b8ff'), undefined][i % 4]); }
  for (const [x, z, h] of [[-16, -47, 7.5], [-20, -53, 8.6], [-17.5, -38.5, 6.4], [16.6, -46.5, 7.2], [20, -39.6, 6.8], [-25, -44, 8], [24, -35.5, 5.8], [-22.5, -36, 6.4]]) if (wildD(x, z) > 0.5) tree(F, x, ground(x, z), z, h, mix(hex('#a4b674'), hex('#c0b06c'), R() * 0.8), 0.9);

  // water leaving the meadow for the clouds, on the east side of the bridge
  for (const [x, w] of [[19.5, 4.6]]) { let ze = -30; while (landD(x, ze) + n3(x * 0.05, 1, ze * 0.05) * 5 > -1.5) ze -= 0.25; X.k.surf('fall', 4, 10, (u, v) => { const z = ze - 11 + v * 12.4, y = Math.max(ground(x, z), ground(x + 2, z), ground(x - 2, z)); return [x + (u - 0.5) * w + Math.sin(v * 5) * 0.5 * (1 - v), y + 0.12, z]; }, { side: [0, 1, 0], ink: 0, tint: (u, v) => [1, 0.12, 0, (u === 0 || u === 1 ? 0.2 : 0.95) * smooth(0, 0.2, v)], map: (u, v) => [u, v * 1.5] }); fallStrip(X.k, x, Math.max(ground(x, ze + 1.4), -1.6) + 0.15, ze + 1.2, 0, w, 44, 0.42); for (let i = 0; i < 5; i++) rockPile(X, x + (i % 2 ? 1 : -1) * (w * 0.6), ground(x, ze - i * 2) - 0.1, ze - i * 2, 0.6 + R() * 0.5); }

  // ---------- arena ----------
  const a = A.k, BAYS = 20, RR = 21.4, bw = 2 * RR * Math.tan(Math.PI / BAYS) * 1.01;
  const rings: [number, number, number, RGB][] = [[0, 1.5, 3, [1, 1, 1]], [1.5, 2.9, 2, hex('#fff2dc')], [2.9, 5.2, 0, [1, 1, 1]], [5.2, 6.7, 3, hex('#f6e6cc')], [6.7, 9.3, 0, [1, 1, 1]], [9.3, 10.9, 2, hex('#fff2dc')], [10.9, 14, 0, [1, 1, 1]], [14, 16.6, 1, hex('#f4e4c8')], [16.6, 19.4, 0, hex('#f6ead6')], [19.4, 22.6, 1, hex('#eedfc8')]];
  rings.forEach(([r0, r1, band, c], i) => { const reps = Math.max(1, Math.round((Math.PI * (r0 + r1)) / ((r1 - r0) * 4))); a.surf('arena', 96, r1 - r0 > 4 ? 4 : 2, (u, v) => { const t = (u % 1) * TAU, r = r0 + (r1 - r0) * v; return [Math.sin(t) * r, 0.024, Math.cos(t) * r]; }, { wrap: true, side: [0, 1, 0], ink: 0, map: (u, v) => [u * reps + i * 0.37, band / 4 + 0.003 + v * 0.244], tint: (_u, _v, p) => { const r = Math.hypot(p[0], p[2]); return mul(mix(c, hex('#d6cda0'), clamp(n3(p[0] * 0.14, i, p[2] * 0.14) * 1.1) * 0.6 * smooth(8, 17, r)), 1.03 + 0.08 * n3(p[0] * 0.3, 4, p[2] * 0.3) - 0.34 * smooth(17, 20.5, r)); } }); });
  a.lathe('stone', 0, -14, 0, [[21.5, 0], [23.6, 12.6], [23.6, 13.9], [22.4, 13.98]], 60, { color: C.stoneD, ink: 0 });
  const bars = (w: number, h: number, z: number) => { a.box('paint', 0, 0, z - 0.55, w, h, 0.05, { color: hex('#5c4652'), ink: 0 }); for (let i = 0; i < 9; i++) a.box('steel', (i / 8 - 0.5) * w * 0.92, 0, z, 0.075, h, 0.075, { color: C.iron, ink: 0 }); for (const y of [0.7, 1.9, 3.1]) a.box('steel', 0, y, z - 0.02, w, 0.1, 0.07, { color: C.iron, ink: 0 }); };
  const banners: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < BAYS; i++) {
    if (i === 10) continue; const t = (i / BAYS) * TAU, off = Math.min(i, BAYS - i), tall = off >= 4, low = off <= 1, ruined = i === 5 || i === 15 || i === 8, t0 = mul(C.stone, 0.95 + A.R() * 0.06);
    // local frame: +z points at the arena centre
    a.at(Math.sin(t) * RR, 0, Math.cos(t) * RR, t + Math.PI, () => {
      a.box('stone', 0, 0, 1.35, bw * 0.96, 0.42, 1.0, { color: C.stone, ao: 0.62 }); A.contact(0, 1.8, bw * 1.05, 3.6, 0, 0.6, 0.03); A.solid(-bw / 4, 0.7, 1.75); A.solid(bw / 4, 0.7, 1.75);
      if (low) { const h = [0.9, 2.1, 1.5, 0.7]; h.forEach((q, j) => a.box('stone', (j - 1.5) * bw / 4, 0, 0, bw / 4 * 1.02, q * (off ? 1.25 : 0.7) + 0.4, 1.5, { color: mul(t0, 0.94 + j * 0.02), ao: 0.62 })); rubble(A, 0.6, 1.4, 5, 1.6, 0.6); return; }
      a.arch('stone', 0, 0, 0, bw, 5, 1.6, 3.3, 4.15, { color: t0, voussoirs: true, seg: 12, ao: 0.66 }); if (i % 3 === 1) bars(3.3, 4.1, 0.1); else a.box('stone', 0, 0, -0.35, 3.5, tall ? 4.4 : 2.2, 0.4, { color: mul(C.stoneD, 0.92), ao: 0.66 });
      a.box('frieze', 0, 5, 0, bw, 0.75, 1.72, { color: t0, ink: 0 }); a.box('stone', 0, 5.75, 0, bw, 0.26, 2.05, { color: C.stone, uv: 5 });
      if (off === 2) { [0.7, 1.6, 0.5, 1.1].forEach((q, j) => a.box('stone', (j - 1.5) * bw / 4, 6, 0, bw / 4, (i === 2 ? 1.4 : 1) * q, 1.35, { color: t0 })); return; }
      if (tall && !ruined) { a.arch('stone', 0, 6.01, 0, bw, 4.3, 1.3, 2.7, 3.55, { color: t0, voussoirs: true, seg: 11 }); a.box('frieze', 0, 10.3, 0, bw, 0.6, 1.42, { color: t0, ink: 0 }); a.box('stone', 0, 10.9, 0, bw, 0.3, 1.9, { color: C.stone, uv: 5 }); if (i % 2) for (let j = 0; j < 4; j++) if (A.R() > 0.4) a.box('stone', (j - 1.5) * bw / 4, 11.2, 0, bw / 4.2, 0.35 + A.R() * 0.7, 1.2, { color: t0 }); }
      else [2.6, 1.4, 0.6, 1.9].forEach((q, j) => a.box('stone', (j - 1.5) * bw / 4, 6, 0, bw / 4, q * (0.7 + A.R() * 0.5), 1.25, { color: t0 }));
      if (A.R() < 0.75) ivy(a, (A.R() - 0.5) * bw * 0.8, 5.9, 0.92, 1.7, 2.6); if (A.R() < 0.5) ivy(a, (A.R() - 0.5) * bw * 0.8, tall && !ruined ? 11 : 6.8, 0.85, 1.9, 3);
    });
    // engaged columns between bays
    const c = ((i + 0.5) / BAYS) * TAU, cr = RR - 0.75; if (!low && i !== 9 && i !== 18) a.at(Math.sin(c) * cr, 0, Math.cos(c) * cr, c + Math.PI, () => { const up = off >= 4 && i !== 4 && i !== 15; a.box('stone', 0, 0, 0, 1.05, 0.9, 1.05, { color: C.stone, ao: 0.62 }); a.lathe('stone', 0, 0.9, 0, [[0.44, 0], [0.46, 0.16], [0.36, 0.26], [0.32, 3.7], [0.44, 3.95]], 16, { color: C.stone }); a.box('stone', 0, 4.85, 0, 1.0, 0.3, 1.0, { color: C.stone }); a.box('stone', 0, 5.7, 0.05, 1.15, 0.36, 1.1, { color: C.stone }); if (up) { a.lathe('stone', 0, 6.05, 0, [[0.38, 0], [0.3, 0.2], [0.27, 3.6], [0.38, 3.85]], 14, { color: C.stone }); a.box('stone', 0, 9.9, 0, 0.9, 1.35, 0.95, { color: C.stone }); } });
    if (off >= 4 && i % 2 === 0) banners.push({ x: Math.sin(c) * (cr - 0.72), z: Math.cos(c) * (cr - 0.72), yaw: c + Math.PI });
  }
  // buttresses close the wedge between neighbouring bays
  for (let i = 0; i < BAYS; i++) { const o = Math.min(i + 0.5, BAYS - i - 0.5), c = ((i + 0.5) / BAYS) * TAU; if (o < 2 || i === 9 || i === 10) continue; const h = o > 4 && i !== 4 && i !== 15 && i !== 5 && i !== 14 ? 11 : 5.9; a.at(Math.sin(c) * (RR + 0.45), 0, Math.cos(c) * (RR + 0.45), c, () => { a.box('stone', 0, 0, 0, 1.15, h, 1.7, { color: C.stone, ao: 0.66 }); a.box('stone', 0, h, 0, 1.3, 0.28, 1.9, { color: C.stone }); }); }
  for (const [deg, h] of [[9, 3.4], [-9, 2.2], [27, 4.6], [-27, 3.6]]) { const t = deg * Math.PI / 180; column(A, Math.sin(t) * 19.9, 0, Math.cos(t) * 19.9, 0.62, h, true); }
  // mill wheel on the western stream, seen over the field wall
  const mill = new Kit('f1-mill'); {
    const w = 2.3, ring = (r0: number, r1: number, x: number) => { for (const s of [1, -1]) mill.surf('plank', 32, 1, (u, v) => [x + s * 0.05, Math.cos(u * TAU) * (r0 + (r1 - r0) * v), Math.sin(u * TAU) * (r0 + (r1 - r0) * v)], { wrap: true, side: [s, 0, 0], color: C.wood, ink: 0 }); for (const [r, s] of [[r1, 'out'], [r0, 'in']] as const) mill.surf('plank', 32, 1, (u, v) => [x + (v - 0.5) * 0.1, Math.cos(u * TAU) * r, Math.sin(u * TAU) * r], { wrap: true, side: s, color: C.wood, ink: 0 }); };
    for (const x of [-0.5, 0.5]) { ring(w - 0.42, w, x); for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; mill.rod('plank', [x, 0, 0], [x, Math.cos(t) * (w - 0.3), Math.sin(t) * (w - 0.3)], 0.07, 6, { color: C.woodL, ink: 0 }); } }
    for (let i = 0; i < 16; i++) mill.box('plank', 0, Math.cos(i / 16 * TAU) * (w - 0.12) - 0.25, Math.sin(i / 16 * TAU) * (w - 0.12), 0.95, 0.5, 0.05, { rx: i / 16 * TAU, color: C.woodL, ink: 0 }); mill.rod('plank', [-1.3, 0, 0], [1.3, 0, 0], 0.15, 10, { color: C.woodD, ink: 0 });
    f.at(MILL.x, ground(MILL.x, MILL.z), MILL.z, 0, () => { for (const x of [-1.15, 1.15]) { f.box('stone', x, -1, 0, 0.55, 2.9, 0.9, { color: C.stone, ao: 0.6 }); f.box('wood', x, 1.9, 0, 0.4, 0.3, 0.6, { color: C.wood }); } f.box('plank', 0, 4.35, -2.7, 1.2, 0.1, 4.6, { color: C.woodL }); for (const x of [-0.6, 0.6]) { f.box('plank', x, 4.4, -2.7, 0.08, 0.35, 4.6, { color: C.wood }); f.box('wood', x, -0.5, -4.6, 0.16, 4.9, 0.16, { color: C.wood }); f.box('wood', x, -0.5, -2.75, 0.16, 4.9, 0.16, { color: C.wood }); } }); fallStrip(X.k, MILL.x, ground(MILL.x, MILL.z) + 4.5, MILL.z + 2.25, 0, 0.95, 4.4, 0.3);
  }
  for (const t of [0.35, -0.42, 1.2, -1.3, 2.3, -2.4]) rubble(A, Math.sin(t) * 19.1, Math.cos(t) * 19.1, 6, 1.2, 0.55); fallenColumn(A, 5.2, 19.9, 1.35, 0.55, 4.4);
  // gate
  a.at(0, 0, -20.2, 0, () => { a.arch('stone', 0, 0, 0, 12.6, 8.4, 2, 8.4, 6.9, { color: C.stone, voussoirs: true, seg: 18, ao: 0.64 }); a.box('frieze', 0, 7.35, 0, 12.8, 0.8, 2.12, { color: C.stone, ink: 0 }); a.box('stone', 0, 8.4, 0, 13.2, 0.35, 2.7, { color: C.stone }); a.box('stone', 0, 8.75, 0, 6.4, 1.3, 1.5, { color: C.stone, taper: [0.55, 1] }); crystal(a, 0, 9.5, 0, 0.42, 2.1, 9); halo.add(0, 10.5, -20.2, 2.6, [0.16, 0.48, 0.6], 0.3); for (const s of [-1, 1]) { for (const q of [-1, 1]) { a.lathe('stone', s * 5.25, 0, q * 1.2, [[0.7, 0], [0.7, 0.5], [0.5, 0.7], [0.44, 5.6], [0.62, 5.95], [0.62, 6.3]], 18, { color: C.stone, ao: 0.66 }); } A.contact(s * 5.25, 0, 5, 5, 0, 0.7, 0.03); A.solid(s * 5.4, 0, 1.45); a.at(s * 5.25, 0, -1.9, Math.PI, () => ivy(a, 0.3, 8.3, 0, 1.8, 3.2)); } });
  for (const s of [-1, 1]) for (const [deg, r] of [[150, 18.9], [100, 18.9], [55, 18.9]]) { const t = s * deg * Math.PI / 180, x = Math.sin(t) * r, z = Math.cos(t) * r; a.lathe('stone', x, 0, z, [[0.42, 0], [0.4, 0.2], [0.2, 0.34], [0.17, 1.2], [0.4, 1.42], [0.44, 1.56], [0.3, 1.52]], 14, { color: C.stone, ao: 0.62 }); A.contact(x, z, 1.8, 1.8, 0, 0.6, 0.03); arenaHalo.add(x, 1.95, z, 2.6, [0.95, 0.5, 0.16], 2); arenaHalo.add(x, 1.8, z, 0.8, [1, 0.8, 0.45], 2); }

  // ---------- middle distance ----------
  arcadeTower(X, -47, -7, 72, 10.5, 4, 8); for (let i = 0; i < 7; i++) { X.k.at(-33 + i * 7.4, -16, 77 + i * 1.6, -0.21, () => X.k.arch('stone', 0, 0, 0, 7.5, 16, 2.6, 5.4, 13.4, { color: C.stone, seg: 11 })); }
  for (const [x, y, z, r, s] of [[33, -5, -22, 8.5, 3], [44, 9, 22, 11, 8], [31, 17, 66, 9, 14], [70, 4, -40, 14, 17], [-22, 27, 112, 8, 20], [64, 26, 74, 12, 23]] as const) floatIsle(X.k, x, y, z, r, r * 2, s, { trees: 9, ruin: s % 2 === 1, tree: (a0, b0, c0, h0) => { X.k.ball('paint', a0, b0 + h0 * 0.8, c0, h0 * 0.8, h0 * 0.75, h0 * 0.8, 8, { ink: 0, color: mul(C.leafD, 0.6) }); leaves(X.k, X.R, a0, b0 + h0 * 0.85, c0, h0 * 1.15, 22, C.leaf, 'leaf', 0.72, 0.1); }, falls: [Math.atan2(-x, -30 - z) + 0.35] });

  // ---------- sun shafts and drifting light ----------
  const L = stage.sun.direction.scale(-1), l3: P3 = [L.x, L.y, L.z], side = cross(l3, [0, 0, 1]), sl = Math.hypot(...side), sd: P3 = [side[0] / sl, side[1] / sl, side[2] / sl], vk = new Kit('f1-shaft');
  for (const [x, z, w, g] of [[2, -72, 5, 1], [-9, -64, 4, 0.9], [9, -60, 6, 0.8], [-3, -84, 3.4, 0.7], [-5, -44, 5, 0.9], [6, -34, 6, 0.9], [-8, -26, 4, 0.8], [-6, 2, 6, 0.9], [7, 9, 5, 0.9], [-12, 13, 5, 0.8], [2, -8, 3.6, 0.6]]) vk.surf('veil', 2, 4, (u, v) => { const t = v * 26, s = (u - 0.5) * w * (0.8 + v * 0.5); return [x + l3[0] * t + sd[0] * s, l3[1] * t + sd[1] * s, z + l3[2] * t + sd[2] * s]; }, { side: [0, 0, 1], ink: 0, map: (u, v) => [u, v], tint: () => [0.24 * g, 0.18 * g, 0.09 * g, VEIL.shaft] });
  for (let i = 0; i < 170; i++) { const z = -100 + R() * 122, x = (R() - 0.5) * 34; motes.add(x, 0.4 + R() * 3.5, z, 0.05 + R() * 0.07, i % 5 ? [0.9, 0.7, 0.35] : [0.4, 0.85, 0.95], 0.2, 1, 0); }

  // ---------- grass ----------
  // Lawns beside the road to the citadel and the open downs share one meadow.
  const lawn = (x: number, z: number, c: number): Plot | null => {
    const d = Math.abs(x - road(z)), y = ground(x, z) + (flatD(x, z) < 0 ? 0.07 : 0), tint: RGB = [1, 1, 1];
    if (Math.abs(x) < 12 && z > -57 && z < -33.5) return d < 2.6 + c * 1.2 || (z > -37 && d < (z + 41) * 2 + c * 2) ? null : { y, tall: 0.42 + 0.5 * smooth(4, 10, d), flowers: smooth(4, 7, d), tint };
    if (Math.abs(x) > 12.4 && Math.abs(x) < 32 && z > -62 && z < -34 && !(landD(x, z) > -2.5 || flatD(x, z) < 0)) return { y, tall: 0.95, flowers: 1, tint };
    const a = x - T.x, b = z - T.z, e = Math.hypot(a, b); if (e > 18.4 && e < 20.4 && !(Math.abs(a) < 5 && b < 0)) return { y: 0.02, tall: 0.4, flowers: 1, tint }; // along the foot of the town's walls
    return null;
  };
  const chance = rng(515), meadow = buildMeadow({ stage, seed: 2024, camp: CAMPS[1], box: [[-134, -106, -12, -30], [-12, -62, 32, -33.5], [-12, T.z - 21, 21, -62], ...ISLE_BOXES], at: (x, z) => { const c = chance(); return (x < -12 ? downsPlot(x, z, land.height, c) : null) ?? (z > -32 ? islePlot(x, z, c) : null) ?? lawn(x, z, c); } });

  // ---------- assemble ----------
  const meshes: Mesh[] = [], hulls: Mesh[] = [];
  const I = mk('drift', 31); drawIsles(I); for (const d of [D, F, A, I]) { const b = d.k.build(scene, mats, hullMat); meshes.push(...b.meshes); if (b.hull) hulls.push(b.hull); hulls.push(...b.meshes.filter((m) => m.name.endsWith('-leaf'))); }
  meshes.push(...X.k.build(scene, mats, null).meshes, ...vk.build(scene, mats, null).meshes);
  const wheel = mill.build(scene, mats, null).meshes[0]; wheel.position.set(MILL.x, ground(MILL.x, MILL.z) + 2.05, MILL.z); wheel.unfreezeWorldMatrix(); meshes.push(wheel);
  for (const m of meshes) if (/-(blob|veil|fall|lit)$/.test(m.name)) m.receiveShadows = false;
  for (const h of hulls) shadows.addShadowCaster(h, false);
  const wilds = buildWilds(scene, mats, hullMat, (n, s) => mk(n, s), land.height, halo, gTint);
  meshes.push(...wilds.meshes); hulls.push(...wilds.hulls, ...wilds.casters); for (const h of [...wilds.hulls, ...wilds.casters]) shadows.addShadowCaster(h, false); for (const m of wilds.meshes) if (/-(blob|veil|fall|lit)$/.test(m.name)) m.receiveShadows = false;
  // The old wood, south of the Stag's Hollow. It streams in once the player has left the town and comes near.
  const wood = buildForestPath({
    stage, path: WOOD_LINE, height: land.height, depth: 15, back: 10, reach: 85, seed: 4711, close: true, logs: [{ s: 60, over: true, y: 4.9, tilt: 0.72 }, { s: 27, over: false }],
    avoid: [{ x: -76, z: -86, r: 12 }, { x: -83, z: -95, r: 3.2 }, { x: -86.5, z: -98.6, r: 4.6 }, { x: -62.2, z: -150.3, r: 0.95 }], when: (c) => c.x < -14 && c.x > -130 && !(c.x < -96 && c.z < -95), instead: (at) => { meshes.push(...wilds.instead(at)); },
  });
  colliders.push(...wood.colliders.filter((c) => LAND.some((w) => dist(c.x, c.z, w.x, w.z) < w.r + c.r + 0.5)));
  const farms = buildFarms(stage, mats, hullMat, land, gTint, meshes); colliders.push(...farms.colliders);
  // The farms' own meadow is sown once everything else there stands.
  let fields: Meadow | null = null; const luck = rng(616), sowFields = () => buildMeadow({ stage, seed: 2025, camp: CAMPS[1], box: [farms.box], at: (x, z) => farms.plot(x, z, luck()), lazy: true });
  // Amberfell and the abbey; once its models are there, grown trees take the place of the painted ones on the downs and the farms.
  const soft = [...[wilds.soft, farms.soft].flatMap((q) => [...q.oaks.map((s, i) => [s, 'oak' + (i % 2), 0.86] as const), ...q.pines.map((s, i) => [s, i % 2 ? 'pine1' : 'pine0', 0.66] as const), ...q.bushes.map((s) => [s, 'bush1', 0.72] as const)]), ...farms.soft.poplars.map((s) => [s, 'poplar', 0.98] as const), ...farms.soft.apples.map((s) => [s, 'apple', 0.95] as const)];
  const vale = buildVale({ stage, height: land.height, painted: () => soft.flatMap(([s, kind, k]) => s.spots().map((p): Painted => ({ kind, ...p, y: land.height(p.x, p.z), s: p.s * k, sy: p.sy * k }))), swap() { for (const [s] of soft) for (const m of s.meshes) { m.layerMask = 0; shadows.removeShadowCaster(m, false); } } }); colliders.push(...vale.colliders);
  const flag = new Stamp(new Kit('f1-banner')); bannerCloth(flag.kit, 1.35, 4.2, C.red, C.gold); banners.forEach(() => flag.add(0, 0, 0, 0)); flag.build(scene, mats, null, true);
  const rods = new Stamp(new Kit('f1-rod')); rods.kit.rod('wood', [-0.85, 0, 0], [0.85, 0, 0], 0.045, 8, { color: C.wood }); rods.kit.surf('cloth', 10, 1, (u, v) => [(v - 0.5) * 1.35, -0.06 + Math.sin(u * TAU) * 0.11, 0.05 + Math.cos(u * TAU) * 0.11], { wrap: true, ink: 0, tint: () => [...C.red, 0] }); banners.forEach((b) => rods.add(b.x, 5.55, b.z, b.yaw)); rods.build(scene, mats, null);
  meshes.push(...flag.meshes, ...rods.meshes);
  halo.build(scene, 'f1-halo', 0.55); arenaHalo.build(scene, 'f1-arenaHalo', 0.75); motes.build(scene, 'f1-motes', 0.8); arenaHalo.mesh.setEnabled(false);

  const sheet = (name: string, mat: Material, fn: (q: Kit) => void) => { const q = new Kit(name); fn(q); const m = q.build(scene, { veil: mat }, null).meshes[0]; m.receiveShadows = false; m.setEnabled(false); return m; };
  const barrier = sheet('f1-barrier', barrierMat, (q) => q.surf('veil', 1, 6, (u, v) => [(u - 0.5) * 9.6, v * 7, LAYOUT.gateZ], { side: [0, 0, 1], ink: 0, map: (u, v) => [u, v], tint: () => [0.85, 0.24, 0.16, VEIL.barrier] }));
  const pillar = sheet('f1-pillar', pillarMat, (q) => { for (const [r, h, c] of [[2.1, 70, [0.18, 0.40, 0.48]], [1.2, 90, [0.26, 0.26, 0.20]], [3.4, 5, [0.12, 0.2, 0.2]]] as [number, number, RGB][]) q.surf('veil', 32, 4, (u, v) => [Math.sin(u * TAU) * r * (1 + v * 0.1), v * h, Math.cos(u * TAU) * r * (1 + v * 0.1)], { wrap: true, ink: 0, map: (u, v) => [u, v], tint: () => [...c, VEIL.pillar] }); });

  let sealed = 0, sealTo = 0, clear = 0, clearTo = 0, shown = -1;
  const q = new Quaternion(), p = new Vector3(), sc = new Vector3(), M = new Matrix();
  const unfurl = (v: number) => { shown = v; for (let i = 0; i < banners.length; i++) { const b = banners[i], e = clamp(v * 1.6 - i * 0.06), s = 0.10 + 0.90 * (1 - (1 - e) ** 3); Quaternion.RotationYawPitchRollToRef(b.yaw, 0, 0, q); p.set(b.x, 5.5, b.z); sc.set(1, s, 1); Matrix.ComposeToRef(sc, q, p, M); M.copyToArray(flag.data, i * 16); } flag.flush(); };
  unfurl(0);
  // The daylight of the floor. The wood lays its own over it, so every value it touches starts from here again each frame.
  const { sun } = stage, day = { sun: sun.diffuse.clone(), i: sun.intensity, fog: scene.fogColor.clone(), d: scene.fogDensity, look: { ...toonLook, mist: toonLook.mist.clone(), shadow: toonLook.shadow.clone(), ground: toonLook.ground.clone(), sky: toonLook.sky.clone() } };
  const daylight = () => { const L = toonLook, l = day.look; sun.diffuse.copyFrom(day.sun); sun.intensity = day.i; scene.fogColor.copyFrom(day.fog); scene.fogDensity = day.d; L.mist.copyFrom(l.mist); L.shadow.copyFrom(l.shadow); L.ground.copyFrom(l.ground); L.sky.copyFrom(l.sky); L.mistDensity = l.mistDensity; L.mistFalloff = l.mistFalloff; };
  // Deep in the wood, town, village and meadows lie behind trees and banks: rest whatever is more than 38 m off, and all the painted trees. The land and the firs on it stay.
  // Thick leaves cover each other many times over there, so near things are drawn first.
  const rested = new Set<Mesh>(); let restT = 0, deep = false;
  const rest = (dt: number, c: Vector3) => {
    const w = wood.way(c.x, c.z), now = wood.ready && Math.abs(w.d) < 12 && w.s > (deep ? 8 : 10), inner = w.s > 24; if ((restT -= dt) > 0 && now === deep) return; restT = 0.25; if (now !== deep) scene.setRenderingOrder(0, now ? RenderingGroup.frontToBackSortCompare : null, now ? RenderingGroup.frontToBackSortCompare : null); deep = now;
    if (!deep) { for (const m of rested) m.setEnabled(true); rested.clear(); return; }
    for (const m of new Set([...meshes, ...hulls])) { if (/^f1-(far|fir)/.test(m.name)) continue; const wide = /^f1-(downs|wtree|pine|wrock|shrub|drywall|rail|pebble)/.test(m.name) && inner; const b = m.getBoundingInfo().boundingBox, far = wide || Math.hypot(Math.max(b.minimumWorld.x - c.x, c.x - b.maximumWorld.x, 0), Math.max(b.minimumWorld.z - c.z, c.z - b.maximumWorld.z, 0)) > 38; if (far && !rested.has(m) && m.isEnabled(false)) { m.setEnabled(false); rested.add(m); } else if (!far && rested.delete(m)) m.setEnabled(true); }
  };
  const approach = (v: number, to: number, s: number) => (v < to ? Math.min(to, v + s) : Math.max(to, v - s));
  /** strike: a blade swung here, towards yaw; returns how many old jars break. */
  const land0 = (x: number, z: number): number => (x > -11 ? 0 : x > -14 ? land.height(x, z) * smooth(-11, -14, x) : land.height(x, z)), winds = buildWinds(stage, (x, z) => { const q = isleAt(1, x, z); return q ? isleTop(q, x, z) : land0(x, z); });
  const sole = (x: number, z: number): Sole => {
    if (z > -30 && isleAt(1, x, z)) return 'grass'; if (z > -34 || Math.hypot(x - LAYOUT.town.x, z - LAYOUT.town.z) < LAYOUT.town.r) return 'stone'; if (x > -11) return Math.abs(x - road(z)) < 3.5 + smooth(-41, -33, z) * 8 ? 'stone' : 'grass';
    if (Math.hypot(x - SPAN.x, z - SPAN.z) < SPAN.half) return 'wood'; const n = naveAt(x, z); if (n.s > -1 && n.s < 36 && Math.abs(n.d) < AISLE) return 'stone';
    return Math.min(pathD(x, z) - 0.4, trackD(x, z), Math.abs(woodA(x, z)) - 0.3, wayD(x, z), x < FARM_X ? laneD(x, z) : 99) < 1.3 ? 'dirt' : 'grass';
  };
  const world: FloorWorld & { strike(x: number, z: number, yaw: number): number; meadow: Meadow; readonly fields: Meadow | null } = {
    strike: vale.strike, meadow, get fields() { return fields; },
    colliders, portal: { ...PORTAL }, sole, settled: () => { const c = scene.activeCamera?.globalPosition; return vale.ready || vale.failed ? wood.ready || wood.failed || (!!c && valeD(c.x, c.z) < 30) : false; }, sounds: [...FARM_SOUNDS, ...VALE_SOUNDS],
    height: (x, z) => { const q = z > -30 ? isleAt(1, x, z) : null; return q ? isleTop(q, x, z) : land0(x, z); },
    update(dt, time) {
      const cam = scene.activeCamera; if (cam) { const at = focusOf(cam); wood.update(dt, time, at); vale.update(dt, time, at); rest(dt, at); if (at.x > 60) { meadow.hide(); fields?.hide(); } else { const f = cam.getForwardRay(1).direction, yaw = Math.atan2(f.x, f.z), k = deep ? 0.6 : 1; meadow.update(dt, time, at, yaw, k); if (farms.ready) (fields ??= sowFields()).update(dt, time, at, yaw, k); } } if (skyLight.amount > 0) { daylight(); wood.light(); vale.light(); } /* underground the dungeon owns the light */ windClock.t = time; wheel.rotation.x = time * 0.35; wilds.update(time); if (cam) farms.update(dt, time, focusOf(cam));
      if (cam) { const g = cam.globalPosition; pillarMat.setVector3('uCam', g); sky.update(dt, time, g); veil.setVector3('uCam', g); fall.setVector3('uCam', g); winds.update(time, g); } citadel.update(dt, time);
      for (const m of [veil, barrierMat, pillarMat]) m.setFloat('uT', time); fall.setFloat('uT', time); halo.update(time); arenaHalo.update(time); motes.update(time);
      if (sealed !== sealTo) { sealed = approach(sealed, sealTo, dt * 2.2); barrier.setEnabled(sealed > 0); barrierMat.setFloat('uOn', sealed); }
      if (clear !== clearTo) { clear = approach(clear, clearTo, dt * 0.7); pillar.setEnabled(clear > 0); pillarMat.setFloat('uOn', clear); arenaHalo.mesh.setEnabled(clear > 0); arenaHalo.mat.setFloat('uI', clear * 0.75); }
      if (shown !== clear) unfurl(clear);
    },
    setSealed(on) { sealTo = on ? 1 : 0; }, setCleared(on) { clearTo = on ? 1 : 0; },
    dispose() {
      winds.dispose(); wood.dispose(); vale.dispose(); meadow.dispose(); fields?.dispose(); farms.dispose(); daylight(); if (deep) scene.setRenderingOrder(0); hulls.forEach((h) => shadows.removeShadowCaster(h, false)); [...meshes, ...hulls, barrier, pillar].forEach((m) => m.dispose()); [halo, arenaHalo, motes].forEach((h) => h.dispose());
      Object.values(mats).forEach((m) => m.dispose()); [barrierMat, pillarMat, hullMat].forEach((m) => m.dispose()); [...Object.values(tx), ...Object.values(bump)].forEach((t) => t.dispose()); citadel.dispose(); sky.dispose();
    },
  };
  return world;
};
