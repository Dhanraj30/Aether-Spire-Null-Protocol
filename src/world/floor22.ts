import { focusOf } from '../core/focus';
import { Color3, Constants, Material, Mesh, Vector3 } from '@babylonjs/core';
import { LAYOUT } from '../core/data';
import type { Circle } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon, type ToonOpts } from '../render/toon';
import type { BuildFloor, FloorWorld } from './types';
import { Bag, fbm, Geo, hex, lerp, mix3, noise, rng, smooth, tuneLook, type P, type RGB } from './floor22geo';
import { barrel, cabin, campfire, canoe, crate, dryingRack, lampPost, railing, stall, tent, woodpile, type Kit22 } from './floor22props';
import { conifer, farTree, flowers, scatter, tuft, type Plant } from './floor22trees';
import { bindFx, Flames, Glows, Mist, Motes, newMood, PortalPane, Shafts, Sigil, TorchPlugin, Veil } from './flame';
import { buildNature } from './floor22-nature';
import { natLook } from './floor22-nature-mat';
import { boxD, COARSE, groundCol, groundY, ISLE, isleD, Land, landD, natD, nCrag, nHill, nRidge, pathX, shoreX, walkD, wildD, BRIDGE, bridgeLocal, trailD, WAY_A, WAY_B, wayAt } from './floor22-land';
import { buildWilds } from './floor22-wilds';
import { GUST, GustPlugin, WIND } from './floor22-wind';
import { buildMeadow } from './meadow';
import { CAMPS } from '../core/data';
import { barkTex, treeLeaf } from './tree-tex';
import { createSky } from './sky';
import { dataTex, farTreeTex, foliageTex, groundTex, rockTex, shingleTex, sigilTex, woodTex, type Surf } from './textures2';
import { Water, Waterfalls, type Fall } from './water';

const LEVEL = -0.55;
// Cliffs are a surface over (angle from north, height). The tiered fall steps straight back in two shelves.
const CC = { x: 6, z: 0 }, TIER = { a: -0.02, y1: 9, y2: 22, top: 39 };
const SIDE: { a: number; w: number; h: number }[] = [{ a: -0.62, w: 5, h: 15 }, { a: 0.62, w: 5.5, h: 31 }];
const cliffTop = (a: number) => {
  let t = lerp(14, 37, smooth(-1.5, -0.8, a) * 0.25 + smooth(-0.45, -0.1, a) * 0.75) * (0.95 + nHill(a * 60, 40) * 0.4);
  for (const f of SIDE) t = lerp(t, f.h, smooth(f.w * 2, f.w * 0.6, Math.abs(a - f.a) * 70)); t = lerp(t, TIER.top, smooth(26, 9, Math.abs(a - TIER.a) * 70)); return lerp(-2.6, t, smooth(1.3, 0.86, a));
};
function cliffR(a: number, y: number): number {
  const s = a * 70, w = smooth(27, 13, Math.abs(a - TIER.a) * 70), notch = SIDE.reduce((m, f) => Math.max(m, smooth(f.w * 1.1, f.w * 0.4, Math.abs(a - f.a) * 70)), 0);
  const crag = nCrag(s, y * 0.55) * 4.2 + nCrag(s * 0.35 + 90, y * 0.2) * 5.5, ledge = Math.floor(y / 7.5 + nHill(s, 9) * 1.2) * 1.5;
  const wild = 68 + 6 * Math.sin(a * 2.3 + 1) - crag + ledge + notch * 5, tier = 56 + 9 * smooth(TIER.y1 - 1.1, TIER.y1, y) + 9 * smooth(TIER.y2 - 1.3, TIER.y2, y) - crag * 0.42 * smooth(4, 14, Math.abs(a - TIER.a) * 70) + 3;
  return lerp(wild, tier, w);
}

export const buildFloor22: BuildFloor = async (stage: Stage): Promise<FloorWorld> => {
  const { scene, sun, sky: fill } = stage, bag = new Bag(stage), mood = newMood(), r = rng(2222), reach: Circle[] = [];
  const look = tuneLook(bag), sky = bag.add(createSky(stage, 'lake'));
  sun.direction = new Vector3(-0.70, -0.62, 0.34).normalize(); fill.intensity = 0.34;
  look.shadow.set(0.47, 0.57, 0.68); look.ground.set(0.42, 0.47, 0.40); look.sky.set(0.72, 0.86, 0.98); look.horizon.set(1, 0.95, 0.80); look.mist.set(0.90, 0.96, 0.92); look.mistFalloff = 0.2;
  mood.warm.set(1.35, 0.72, 0.3); mood.torch.set(0.3, 1.1, 1.0); mood.blueIn.set(0.86, 1, 0.96); mood.blueOut.set(0.08, 0.78, 0.7);
  const own = (s: Surf): Surf => { bag.add(s.map); bag.add(s.bump); return s; };
  const data = bag.add(dataTex(scene)), tWood = own(woodTex(scene)), tRock = own(rockTex(scene)), tGround = own(groundTex(scene)), tRoof = own(shingleTex(scene)), pic = await treeLeaf(), tBark = own(barkTex(scene) as unknown as Surf), tLeaf = bag.add(foliageTex(scene, pic)), tPine = bag.add(farTreeTex(scene, pic)), tRune = bag.add(sigilTex(scene, 2)), tRing = bag.add(sigilTex(scene, 0));
  const mat = (name: string, o: ToonOpts, s?: Surf) => { const m = bag.add(toon(scene, name, '#ffffff', { ...o, map: s?.map ?? o.map, bump: s?.bump })); new TorchPlugin(m, mood); return m; };
  const mWood = mat('w22', { rough: 0.78, rim: 0.2 }, tWood), mDeck = mat('deck22', { rough: 0.36, rim: 0.15 }, tWood), mRock = mat('r22', { rough: 0.86, rim: 0.15 }, tRock), mWet = mat('wet22', { rough: 0.27, rim: 0.2 }, tRock), mGround = mat('g22', { rough: 0.95, rim: 0 }, tGround), mRoof = mat('roof22', { rough: 0.8, rim: 0.1 }, tRoof), mCloth = mat('c22', { rough: 0.92, rim: 0.25 }), mFlag = mat('f22', { rough: 0.55, rim: 0 }, tRock);
  const mFar = bag.add(toon(scene, 'far22', '#ffffff', { rim: 0, rough: 1 })), mBark = bag.add(toon(scene, 'bark22', '#ffffff', { map: tBark.map, bump: tBark.bump, rim: 0.12, rough: 0.94 })), mLeaf = bag.add(toon(scene, 'leaf22', '#ffffff', { map: tLeaf, rim: 0, rough: 0.9, twoSided: true })), mGrass = bag.add(toon(scene, 'grass22', '#ffffff', { map: tLeaf, rim: 0, rough: 0.95 })); mGrass.backFaceCulling = false;
  for (const m of [mLeaf, mGrass]) { m.transparencyMode = Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.4; m.useAlphaFromDiffuseTexture = true; }
  mLeaf.twoSidedLighting = false; new GustPlugin(mLeaf, mood, { lean: 0.0011, branch: 0.036, flutter: 0.018, freq: 1.05, sheen: 0.12 }); new GustPlugin(mBark, mood, { lean: 0.0011, branch: 0, flutter: 0, freq: 1.05 }); new GustPlugin(mGrass, mood, { lean: 0.42, branch: 0.02, flutter: 0.02, freq: 4.6, sheen: 0.34 });
  const mFlower = bag.add(toon(scene, 'flower22', '#ffffff', { rim: 0, rough: 0.9 })), mPine = bag.add(toon(scene, 'pine22', '#ffffff', { map: tPine, rim: 0, rough: 1 })), mGlow = bag.add(glow(scene, 'gl22', '#ffffff'));

  mFlower.backFaceCulling = mPine.backFaceCulling = false; mPine.transparencyMode = Material.MATERIAL_ALPHATEST; mPine.alphaCutOff = 0.4; mPine.useAlphaFromDiffuseTexture = true;

  // ---------- ground ----------
  const G = new Geo(), land = new Land();
  G.sheet(COARSE.nu, COARSE.nv, (u, v) => { const x = COARSE.x(u), z = COARSE.z(v); return [x, groundY(x, z), z]; }, [0, 1, 0], { uv: (_u, _v, p) => [p[0] * 0.2, p[2] * 0.2], col: groundCol, skip: land.skip });

  // ---------- Pinewatch Camp ----------
  const k: Kit22 = { wood: new Geo(), stone: new Geo(), roof: new Geo(), cloth: new Geo(), glass: new Geo(), flames: [], halos: [], pools: [], colliders: reach, lamps: [] }, deck = new Geo(), shoreRock = new Geo();
  k.wood.uv = deck.uv = 0.5; k.stone.uv = shoreRock.uv = 0.4;
  cabin(k, -17.5, -68.5, 1.95, 6.4, 5, { chimney: true, seed: 4 }); cabin(k, -18.6, -85, 1.35, 5.6, 4.8, { chimney: true, seed: 9 }); cabin(k, 15.8, -93.5, -0.75, 5.8, 4.8, { seed: 12, chimney: true });
  tent(k, -9.5, -92.5, 0.5, '#e8dcc0', '#4fa3a0'); tent(k, 17.5, -65.8, -2.0, '#dccfb0', '#b4584c');
  campfire(k, -4.2, -78); dryingRack(k, -12.2, -78.6, 1.5); woodpile(k, -13.4, -63.8, 0.5); woodpile(k, -12.6, -87.6, -0.3); stall(k, 15.3, -78, -Math.PI / 2);
  for (const [x, z, s] of [[-13.2, -73.6, 1], [-12.4, -74.2, 0.85], [10.6, -92.6, 1], [11.5, -91.8, 0.9], [14.2, -73.2, 1]] as const) barrel(k, x, z, s);
  for (const [x, z, s, q] of [[15.5, -73.6, 0.8, 0.3], [16.3, -72.7, 0.62, 0.9], [-5.6, -95.4, 0.8, 0.2], [9.7, -89.6, 0.7, 0.5]] as const) crate(k, x, z, s, q); crate(k, 15.55, -73.5, 0.55, 0.8, 0.8);
  for (const [x, z, q] of [[-4.4, -67.5, 0], [8.6, -88.5, Math.PI], [-6.8, -58.8, 0], [12.6, -70.5, Math.PI], [-9.4, -49.4, 0], [9.4, -31.5, Math.PI], [-8.9, -26.5, 0]] as const) lampPost(k, x, z, q);
  // Cabin on the water, seen across the lake from the arena and the walk.
  const isleY = groundY(ISLE.x, ISLE.z); { const k2: Kit22 = { ...k, colliders: [], lamps: [], pools: [] }, y0 = isleY - 0.15, lift = (g: Geo, from: number) => { for (let q = from; q < g.p.length; q += 3) g.p[q + 1] += y0; }, at = [k.wood, k.stone, k.roof, k.glass].map((g) => g.p.length), h0 = k.halos.length; cabin(k2, ISLE.x, ISLE.z, -2.0, 7, 5.4, { chimney: true, seed: 21 }); [k.wood, k.stone, k.roof, k.glass].forEach((g, i) => lift(g, at[i])); for (let q = h0; q < k.halos.length; q++) k.halos[q].y += y0; }
  for (let x = 24.5; x < 36; x += 0.46) deck.at(x, 0, 12.2, 0).tint(mix3(hex('#a87850'), hex('#c89a68'), r())).box(0, -0.13, (r() - 0.5) * 0.12, 0.415, 0.145, 2.4); railing(k, [[24.6, 11.1], [27.6, 11.1], [30.6, 11.1], [33.6, 11.1]]); railing(k, [[24.6, 13.3], [27.6, 13.3], [30.6, 13.3], [33.6, 13.3]]); canoe(k, 27.4, -0.72, 15.2, 1.4);

  // Teleport gate: two bowed ironwood trunks over a mossy stone step, a lake-coloured vortex between them.
  const PORTAL = { x: 8.6, z: -65.5 }, pry = Math.atan2(-PORTAL.x, -88 - PORTAL.z); reach.push({ ...PORTAL, r: 1.65 });
  k.stone.at(PORTAL.x, 0, PORTAL.z, pry).tint('#a9ada4').lathe(0, 0, 0, [[2.15, 0], [2.12, 0.16], [2.0, 0.2]], 28).lathe(0, 0.2, 0, [[1.98, 0], [0, 0.01]], 28).lathe(0, 0.18, 0, [[1.7, 0], [1.66, 0.16], [1.55, 0.2]], 28).tint('#bfc2b6').lathe(0, 0.38, 0, [[1.55, 0], [0, 0.005]], 28);
  for (const s of [-1, 1]) { const arch: P[] = []; for (let q = 0; q <= 12; q++) { const t = q / 12, g = t * Math.PI * 0.54; arch.push([s * (Math.cos(g) * 1.38 + 0.1 * Math.sin(t * 9)), 0.3 + Math.sin(g) * 3.25 + t * 0.15, 0.06 * s * Math.sin(t * 7)]); } k.wood.at(PORTAL.x, 0, PORTAL.z, pry).tint('#94694a').tube(arch, (t) => 0.27 * (1 - t * 0.62), 9).tint('#6f8f4a').tube(arch.slice(0, 9).map((p, q): P => [p[0] + Math.cos(q * 1.5) * 0.24, p[1], p[2] + Math.sin(q * 1.5) * 0.24]), 0.045, 5); k.stone.at(PORTAL.x, 0, PORTAL.z, pry).tint('#8f9894').rock(s * 1.5, 0.35, 0.1, 0.52, { seed: s + 4, moss: hex('#86a24d') }).rock(s * 1.75, 0.2, 0.5, 0.34, { seed: s + 9, moss: hex('#86a24d') }); for (let q = 0; q < 3; q++) k.glass.at(PORTAL.x, 0, PORTAL.z, pry).tint([0.45, 1, 0.94]).lathe(s * (1.28 - q * 0.16), 1.1 + q * 0.72, 0.26, [[0, 0], [0.07, 0.1], [0, 0.26]], 6); }
  k.halos.push({ x: PORTAL.x, y: 1.9, z: PORTAL.z, s: 3.4, c: [0.2, 0.85, 0.85], a: 0.4 }); k.pools.push({ x: PORTAL.x, y: 0.05, z: PORTAL.z, s: 4.2, c: [0.15, 0.7, 0.7], a: 0.4 });

  // Trailhead arch between camp and lake walk.
  for (const s of [-1, 1]) { k.wood.at(s * 7.6, 0, -57).tint('#8a6044').beam([0, -0.5, 0], [-s * 0.15, 5.7, 0], 0.32, 10, 0.25).tint('#5c4034').beam([0, 1.3, 0], [0, 1.6, 0], 0.36, 10, 0.36); k.stone.at(s * 7.6, 0, -57).tint('#959c98'); for (let q = 0; q < 6; q++) k.stone.rock(Math.cos(q * 1.05) * 0.5, 0.1, Math.sin(q * 1.05) * 0.5, 0.36, { seed: q + s, detail: 0, moss: hex('#7f9c4c') }); reach.push({ x: s * 7.6, z: -57, r: 0.7 }); }
  k.wood.at(0, 0, -57).tint('#9a6c4a').tube([[-8.9, 5.2, 0], [-4.5, 5.6, 0], [0, 5.75, 0], [4.5, 5.6, 0], [8.9, 5.2, 0]], 0.27, 9).tint('#7a5238').tube([[-7.6, 4.6, 0], [0, 4.95, 0], [7.6, 4.6, 0]], 0.16, 7);
  k.wood.tint('#c99f6b').box(0, 4.0, 0, 3.4, 0.85, 0.12).tint('#5c4034').box(0, 4.8, 0, 3.6, 0.1, 0.18).box(0, 3.92, 0, 3.6, 0.1, 0.18); for (const s of [-1, 1]) k.wood.tint('#cbb080').beam([s * 1.4, 4.85, 0], [s * 1.4, 5.5, 0], 0.03, 5);
  k.cloth.at(0, 0, -57).tint('#2f6d74'); for (const s of [-1, 1]) for (const a of [-0.9, 0, 0.9]) k.cloth.flat([[a, 4.68, s * 0.075], [a + 0.24, 4.26, s * 0.075], [a - 0.24, 4.26, s * 0.075]], [0, 0, s]);
  for (const s of [-1, 1]) { const x = s * 5.2; k.wood.at().tint('#4a3a36').beam([x, 5.4, -57], [x, 4.3, -57], 0.02, 4); k.halos.push({ x, y: 4.0, z: -57, s: 2.0, c: [1, 0.62, 0.24], a: 0.5 }); k.glass.at(x, 3.8, -57).tint([1, 0.8, 0.45]).lathe(0, 0, 0, [[0.05, 0], [0.24, 0.12], [0.27, 0.3], [0.16, 0.48], [0.05, 0.5]], 10); k.lamps.push({ x, y: 4, z: -57, r: 7, k: 0.6, ch: 1 }); }

  // ---------- lakeside boardwalk ----------
  const plank = (x: number, z: number, yaw: number, w: number, d: number) => deck.at(x, 0, z, yaw).tint(mix3(hex('#a87850'), hex('#c89a68'), r()), 0.88 + r() * 0.2).box((r() - 0.5) * 0.14, -0.13, 0, w * (0.96 + r() * 0.06), 0.145, d + 0.03);
  for (let z = -55.4; z < -20.4; z += 0.46) { const x = pathX(z), sl = (pathX(z + 0.4) - pathX(z - 0.4)) / 0.8; plank(x, z, Math.atan(sl), lerp(5.2, 6.2, smooth(-28, -23, z)), 0.46); }
  for (const s of [-1, 1]) { const b: P[] = []; for (let z = -55.6; z <= -20.3; z += 1.8) b.push([pathX(z) + s * 2.45, -0.16, z]); k.wood.at().tint('#6d4a35').tube(b, 0.12, 6); }
  for (let z = -43.6; z < -33.4; z += 0.46) plank(9.4, z, 0, 4.2, 0.46); railing(k, [[11.6, -44], [11.65, -40.8], [11.65, -37.4], [11.6, -33.6]]); railing(k, [[7.6, -33.2], [11.5, -33.2]]);
  k.wood.at(10.6, 0, -39).tint('#c99f6b').box(0, 0.42, 0, 0.45, 0.07, 2.2).tint('#6d4a35').box(0, 0, -0.8, 0.4, 0.42, 0.12).box(0, 0, 0.8, 0.4, 0.42, 0.12); reach.push({ x: 10.7, z: -38.6, r: 0.5 }, { x: 10.7, z: -39.5, r: 0.5 });
  for (let z = -20.5; z < -17.3; z += 0.46) plank(0, z, 0, 9.4, 0.46);
  for (const s of [-1, 1]) { railing(k, [[s * 5.0, -20.6], [s * 8.1, -20.9], [s * 11.2, -21.2]]); railing(k, [[s * 5, -20.6], [s * 5.4, -18.4]]); }

  // Raised trestle walkway climbing the west shore towards the falls. Scenery only.
  reach.push({ x: -17, z: -32.4, r: 1.3 });
  const walkPts: P[] = [[-17, 2.2, -33], [-23, 4.0, -22], [-27.5, 5.6, -9], [-30.5, 6.6, 6], [-31, 7.4, 21], [-27, 8.2, 35], [-20, 8.8, 45]];
  for (let q = 0; q < walkPts.length - 1; q++) { const [ax, ay, az] = walkPts[q], [bx, by, bz] = walkPts[q + 1], L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), n = Math.round(L / 0.5);
    for (let e = 0; e < n; e++) { const t = e / n; k.wood.at(lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t), yaw).tint(mix3(hex('#a87850'), hex('#c89a68'), r())).box(0, -0.1, 0, 2.6, 0.12, 0.45); }
    const sx = Math.cos(yaw), sz = -Math.sin(yaw); for (const s of [-1, 1]) { let prev: P | null = null; k.wood.at().tint('#6d4a35').beam([ax + sx * s, ay - 0.25, az + sz * s], [bx + sx * s, by - 0.25, bz + sz * s], 0.13, 6); for (let e = 0; e <= 4; e++) { const t = e / 4, x = lerp(ax, bx, t) + sx * s * 1.25, y = lerp(ay, by, t), z = lerp(az, bz, t) + sz * s * 1.25; k.wood.tint('#7d573f').beam([x, Math.min(y - 0.5, groundY(x, z) - 0.5), z], [x, y + 1.05, z], 0.14, 7, 0.12); if (prev) k.wood.tint('#8a6044').beam(prev, [x, y + 0.95, z], 0.06, 5); prev = [x, y + 0.95, z]; } }
    for (const t of [0.25, 0.75]) { const x = lerp(ax, bx, t), y = lerp(ay, by, t), z = lerp(az, bz, t), g = Math.max(-2, groundY(x, z)); if (y - g > 2) k.wood.tint('#6d4a35').beam([x - sx * 1.2, y - 0.4, z - sz * 1.2], [x + sx * 1.2, Math.max(g, y - 4), z + sz * 1.2], 0.08, 5).beam([x + sx * 1.2, y - 0.4, z + sz * 1.2], [x - sx * 1.2, Math.max(g, y - 4), z - sz * 1.2], 0.08, 5); } }

  // ---------- arena: stone heart, carved ring, timber deck ----------
  const S = new Geo(), stoneC = hex('#cfc6b0'), stoneD = hex('#aeaa9e'); S.uv = 0.3;
  S.tint('#5d6158').sheet(64, 6, (u, v) => [Math.cos(u * 6.28319) * v * 13.8, 0, Math.sin(u * 6.28319) * v * 13.8], [0, 1, 0]);
  const pol = (a: number, d: number, y: number): P => [Math.cos(a) * d, y, Math.sin(a) * d];
  /** One course of cut blocks: a flat crown inside a worn, sloping arris. */
  const course = (r0: number, r1: number, n: number, off: number, base: RGB) => { for (let q = 0; q < n; q++) {
    const a0 = (q + off) / n * 6.28319, a1 = (q + 1 + off) / n * 6.28319, seg = Math.max(1, Math.round((a1 - a0) / 0.14)), t = 0.86 + r() * 0.26, m = noise(Math.cos(a0) * r1 * 0.3 + 5, Math.sin(a0) * r1 * 0.3) > 0.6 ? 0.45 : 0.08, c = mix3([base[0] * t, base[1] * t, base[2] * t * (0.95 + r() * 0.08)], hex('#9aa869'), m), e = [c[0] * 0.74, c[1] * 0.74, c[2] * 0.76] as RGB, ou = r() * 4;
    S.sheet(seg + 2, 3, (u, v) => { const su = u === 0 ? 0 : u > 0.999 ? 1 : (Math.round(u * (seg + 2)) - 1) / seg, k1 = [0, 0, 1, 1][Math.round(v * 3)], gap = 0.028, bev = 0.06, ou1 = u === 0 || u > 0.999, ov1 = v === 0 || v > 0.999, i0 = gap + (ov1 ? 0 : bev), d = lerp(r0 + i0, r1 - i0, k1), pa = (gap + (ou1 ? 0 : bev)) / d, a = lerp(a0 + pa, a1 - pa, su); return pol(a, d, ou1 || ov1 ? 0.002 : 0.022); }, [0, 1, 0], { uv: (_u, _v, p) => [p[0] * 0.3 + ou, p[2] * 0.3 + ou], col: (p) => p[1] < 0.01 ? e : c });
  } };
  course(0.9, 2.2, 8, 0.3, stoneC); course(2.2, 3.5, 13, 0, stoneD); course(3.5, 5.4, 16, 0.4, stoneC); course(5.4, 7.2, 23, 0.1, stoneD); course(7.2, 8.8, 30, 0.6, stoneC); course(8.8, 11.3, 26, 0.2, hex('#d8cfb8')); course(11.3, 12.6, 46, 0.5, stoneD); course(12.6, 13.75, 52, 0, stoneC); course(0.02, 0.9, 1, 0, hex('#d8cfb8'));
  for (let q = 0; q < 40; q++) { const a0 = q / 40 * Math.PI * 2 + 0.012, a1 = (q + 1) / 40 * Math.PI * 2 - 0.012; k.stone.at().tint('#b9bcb2', 0.88 + r() * 0.2).flat([pol(a0, 13.75, 0.02), pol(a1, 13.75, 0.02), pol(a1, 14.7, 0.02), pol(a0, 14.7, 0.02)], [0, 1, 0]); }
  for (let q = 0; q < 96; q++) { const g = (q + 0.5) / 96 * Math.PI * 2, a = Math.PI / 96 - 0.0016; for (const [r0, r1] of [[14.76, 16.8], [16.84, 18.85]]) { const tone = mix3(hex('#a87850'), hex('#caa070'), r()), u0 = r(), v0 = r(); deck.at().face([pol(g - a, r0, 0.015), pol(g + a, r0, 0.015), pol(g + a, r1, 0.015), pol(g - a, r1, 0.015)], [0, 1, 0], [[u0, v0], [u0 + 0.24, v0], [u0 + 0.27, v0 + 0.9], [u0 - 0.03, v0 + 0.9]], tone); if (r0 > 16.8) deck.face([pol(g - a, r1, 0.015), pol(g + a, r1, 0.015), pol(g + a, r1, -0.28), pol(g - a, r1, -0.28)], [Math.cos(g), 0, Math.sin(g)], [[u0, v0], [u0 + 0.27, v0], [u0 + 0.27, v0 + 0.15], [u0, v0 + 0.15]], [tone[0] * 0.7, tone[1] * 0.7, tone[2] * 0.7]); } }
  k.wood.at().tint('#5c4034').lathe(0, -0.75, 0, [[18.5, 0], [18.62, 0.2], [18.5, 0.42]], 56); shoreRock.at().tint('#77807c').lathe(0, -3.6, 0, [[17.4, 0], [16.6, 1.6], [17.2, 2.9]], 40);
  const rail: [number, number][] = []; for (let q = 0; q <= 34; q++) { const g = -Math.PI / 2 + 0.33 + q / 34 * (Math.PI * 2 - 0.66); rail.push([Math.cos(g) * 18.72, Math.sin(g) * 18.72]); } railing(k, rail, { h: 0.86 });
  for (const s of [-1, 1]) { k.stone.at(s * 5.6, 0, -18.2).tint('#a8ada6').box(0, -2.5, 0, 1.5, 3.1, 1.5, { jitter: 0.06 }).tint('#bfc3ba').box(0, 0.6, 0, 1.15, 0.3, 1.15, { jitter: 0.03 }); k.wood.at(s * 5.6, 0, -18.2).tint('#8a6044').tube([[0, 0.8, 0], [s * 0.15, 2.2, 0], [s * 0.1, 3.2, 0], [-s * 0.2, 4.2, 0], [-s * 0.85, 5.1, 0], [-s * 1.8, 5.7, 0]], (t) => 0.36 * (1 - t * 0.8), 10); for (let q = 0; q < 4; q++) k.wood.tint('#d9c08e').beam([s * (0.06 + q * 0.03), 1.2 + q * 0.5, 0], [s * (0.08 + q * 0.03), 1.32 + q * 0.5, 0], 0.4 - q * 0.02, 10, 0.4 - q * 0.02, false); }

  // Runestones stand in the lake, well outside the camera's reach.
  const runes = new Geo(), stones: { x: number; z: number }[] = [];
  for (let q = 0; q < 9; q++) { const g = -Math.PI / 2 + (q + 1) / 10 * Math.PI * 2, d = 27 + (q % 2) * 2.4, x = Math.cos(g) * d, z = Math.sin(g) * d, h = 4.4 + (q * 5 % 4) * 0.6, ry = Math.atan2(-x, -z); stones.push({ x, z });
    k.stone.at(x, 0, z, ry).tint('#98a3a0').sheet(16, 12, (u, v) => { const e = u * Math.PI * 2, y = lerp(-3, h, v), t = Math.max(0, y / h), w = lerp(1, 0.66, t) * (v > 0.93 ? 0.72 : 1) * (v === 1 ? 0.02 : 1), c = Math.cos(e), s = Math.sin(e), sq = (m: number) => Math.sign(m) * Math.pow(Math.abs(m), 0.45), b = 1 + (noise(c * 2 + q * 5, y * 0.8, s * 2) - 0.5) * 0.14; return [sq(c) * w * b, y, sq(s) * 0.46 * w * b]; }, (p) => [p[0], 0.05, p[2]], { loop: true, uv: (u, v) => [u * 3, v * 2.6], col: (p, n) => mix3(hex('#98a3a0', 0.9 + noise(p[0], p[1]) * 0.2), hex('#86a24d'), smooth(0.8, -0.2, p[1] + noise(p[0] * 2, p[2] * 2)) * 0.8 + smooth(0.5, 0.9, n[1]) * 0.6) });
    for (let e = 0; e < 5; e++) shoreRock.at(x, 0, z).tint('#8d9896').rock(Math.cos(e * 1.3) * 1.5, -0.6, Math.sin(e * 1.3) * 1.2, 0.85, { seed: q + e, detail: 0, moss: hex('#7f9c4c') });
    runes.at(x, 0, z, ry).face([[-0.42, 0.8, 0.545], [0.42, 0.8, 0.545], [0.32, h - 0.9, 0.42], [-0.32, h - 0.9, 0.42]], [0, 0, 1], [[0.2, 0], [0.8, 0], [0.8, 1], [0.2, 1]], [1, 1, 1]); }

  // Jetty and canoes beside the camp.
  for (let x = 23.6; x < 38; x += 0.46) deck.at(x, 0, -84).tint(mix3(hex('#a87850'), hex('#c89a68'), r())).box(0, -0.13, (r() - 0.5) * 0.12, 0.415, 0.145, 2.9); railing(k, [[24.5, -82.4], [27.8, -82.4], [31.1, -82.4], [34.4, -82.4], [37.8, -82.4]]); railing(k, [[24.5, -85.6], [27.8, -85.6], [31.1, -85.6]]); canoe(k, 34.5, -0.72, -87.4, 1.35); canoe(k, 21.2, 0.02, -88.8, 0.5); reach.push({ x: 21.2, z: -88.8, r: 1.3 });

  // ---------- rocks ----------
  const moss = hex('#86a24d'), rk = (x: number, y: number, z: number, s: number, o: { solid?: boolean; wet?: boolean; detail?: number } = {}) => { const c = mix3(hex('#98a0a2'), hex('#a9a69a'), r()), q = { sx: 1 + r() * 0.5, sy: 0.62 + r() * 0.25, sz: 0.9 + r() * 0.4, seed: r() * 90 }; if ((wildD(x, z) < s * 0.4 && !o.solid) || natD(x, z) < 3) return; (o.wet ? shoreRock : k.stone).at().tint(c).rock(x, y, z, s, { ...q, detail: o.detail ?? (s > 0.9 ? 1 : 0), moss }); if (o.solid) reach.push({ x, z, r: s * 0.95 }); };
  const rocksAt: { x: number; z: number; r: number }[] = [];
  for (const [x, z, s] of [[-10.6, -53, 1.5], [-11.8, -50.6, 1.0], [-10.9, -38.4, 1.3], [-11.6, -27.6, 1.7], [-9.4, -24.4, 0.8], [8.6, -53.8, 1.1], [9.8, -52.6, 0.7], [9.7, -25.4, 1.2], [21.4, -73.4, 1.3], [-6.5, -101.0, 1.4], [6.4, -100.4, 1.2], [22.3, -95.4, 1.3], [-22.6, -77.2, 1.5]] as const) rk(x, 0.15, z, s, { solid: true });
  for (let q = 0; q < 170; q++) { const z = -112 + r() * 150, x = shoreX(z) + (r() - 0.62) * 4.5, s = 0.3 + r() * r() * 1.7; if (walkD(x, z) < s + 0.4 || Math.hypot(x, z) < 21 + s || (z > -88 && z < -80 && x > 22)) continue; const d = landD(x, z); rk(x, Math.max(-1.0, groundY(x, z)) + 0.05, z, s, { wet: d < 0.8 }); if (d < 0) rocksAt.push({ x, z, r: s }); }
  for (let q = 0; q < 26; q++) { const g = q / 26 * 6.283 + r() * 0.2, d = ISLE.r + 0.6 - r() * 2, x = ISLE.x + Math.cos(g) * d, z = ISLE.z + Math.sin(g) * d / 1.15, s = 0.6 + r() * 1.3; if (Math.abs(z - 12.2) < 2.4 && x < 40) continue; rk(x, -0.4, z, s, { wet: true }); rocksAt.push({ x, z, r: s }); }
  for (let q = 0; q < 26; q++) { const x = -16 - r() * 45, z = -110 + r() * 100; if (landD(x, z) > 4 && walkD(x, z) > 3) rk(x, groundY(x, z) + 0.2, z, 0.8 + r() * 2); }

  // ---------- cliffs, far hills, mountains ----------
  const C = new Geo(), rockL = hex('#d2cabc'), rockD = hex('#989aa0'), top = hex('#83a24c');
  C.sheet(230, 26, (u, v) => { const a = lerp(-1.62, 1.28, u), y = lerp(-3, cliffTop(a), v), q = cliffR(a, y); return [CC.x + Math.sin(a) * q, y, CC.z + Math.cos(a) * q]; }, (p) => [-(p[0] - CC.x), 14, -(p[2] - CC.z)], { uv: (u, v) => [u * 34, v * 7], col: (p, n) => { const m = noise(p[0] * 0.13, p[2] * 0.13, p[1] * 0.2), s = 0.88 + noise(p[0] * 0.7, p[1] * 0.7, p[2]) * 0.24, c = mix3(rockD, rockL, smooth(0.25, 0.7, m)), g = Math.max(smooth(0.42, 0.7, n[1]), smooth(0.62, 0.78, m) * smooth(0.05, 0.3, n[1])), wetK = smooth(4, 0, p[1]) * 0.25; const q = mix3(c, top, g); return [q[0] * s * (1 - wetK), q[1] * s * (1 - wetK), q[2] * s * (1 - wetK)]; } });
  const topY = (a: number, v: number) => cliffTop(a) + Math.sin(v * 1.4) * 10 * (0.7 + nHill(a * 80, 8) * 0.6) - (v < 0.05 ? 0 : 0.2) - smooth(1.0, 1.28, a) * v * 26;
  C.sheet(150, 6, (u, v) => { const a = lerp(-1.62, 1.28, u), d = cliffR(a, cliffTop(a)) - 0.4 + v * 52; return [CC.x + Math.sin(a) * d, topY(a, v), CC.z + Math.cos(a) * d]; }, [0, 1, 0], { uv: (_u, _v, p) => [p[0] * 0.12, p[2] * 0.12], col: (p) => { const s = 0.85 + fbm(p[0] * 0.1, p[2] * 0.1) * 0.35; return [top[0] * s, top[1] * s, top[2] * s]; } });
  const hillY = (a: number, v: number) => -1.5 + /* both ends run down into the lake */ smooth(1.2, 1.62, a + nHill(v * 60, 31) * 0.05) * smooth(3.0, 2.8, a) * Math.sin(Math.min(1, v * 1.15) * 1.57) * (20 + nHill(a * 90, 2) * 13), hillD = (a: number, v: number) => 96 + v * 60 + nHill(a * 100, 60) * 9;
  C.sheet(80, 8, (u, v) => { const a = lerp(1.2, 3.0, u), d = hillD(a, v); return [Math.sin(a) * d, hillY(a, v), Math.cos(a) * d - 30]; }, [0, 1, 0], { uv: (_u, _v, p) => [p[0] * 0.1, p[2] * 0.1], col: (p) => { const s = 0.8 + fbm(p[0] * 0.07, p[2] * 0.07) * 0.45; return p[1] < 0.4 ? [0.8 * s, 0.76 * s, 0.6 * s] : [0.42 * s, 0.56 * s, 0.34 * s]; } });
  const M = new Geo(); for (const [d0, hh, tint] of [[230, 74, '#7f9a86'], [340, 150, '#8ea3b4']] as const) M.sheet(170, 12, (u, v) => { const a = lerp(-2.3, 2.5, u), d = d0 + v * 90, X = Math.sin(a) * d, Z = Math.cos(a) * d, e = Math.sin(Math.min(1, v * 1.25) * 1.57), pk = 0.5 + nHill(X * 0.45, Z * 0.45) * 0.5, y = hh * e * (0.18 + 0.82 * pk) * (0.72 + 0.42 * nRidge(X, Z)); return [X, -5 + y, Z]; }, (p) => [-p[0], 80, -p[2]], { uv: (u, v) => [u, v], col: (p, n) => { const c = mix3(hex('#a9b0b4'), hex(tint), smooth(0.35, 0.65, n[1])), sn = d0 > 300 ? smooth(hh * 0.55, hh * 0.7, p[1]) * smooth(0.3, 0.6, n[1]) : 0; return mix3(c, [0.95, 0.97, 1], sn); } });

  // ---------- trees ----------
  const near: Plant[][] = [[], [], []], far: Plant[] = [], taken: [number, number][] = [], kept: [number, number][] = [];
  const tree = (x: number, z: number, kd: 0 | 1 | 2, s: number, solid = false) => { const ry = r() * 6.28; taken.push([x, z]); if (natD(x, z) < 13 || wildD(x, z) < 1.2 || (kd < 2 && wildD(x, z) < [3.8, 6][kd] * s && walkD(x, z) > 2)) return; near[kd].push({ x, y: groundY(x, z) - 0.1, z, s, ry }); kept.push([x, z]); if (solid) reach.push({ x, z, r: 0.75 * s }); };
  for (const [x, z, kd, s] of [[-10.2, -55.5, 2, 0.95], [-13.6, -46.8, 1, 1.05], [-12.8, -35.2, 2, 0.9], [-14.5, -28.5, 1, 0.95], [11.6, -57.4, 2, 0.95], [21.2, -69.6, 2, 0.95], [-21.4, -62.5, 2, 1.05], [-23.6, -75.8, 1, 1.1], [-14.6, -97.4, 2, 1.0], [5.2, -103.5, 1, 1], [20.4, -99.4, 1, 0.95], [-3.6, -104.6, 2, 0.95], [13.4, -101.2, 2, 0.9], [-17.2, -56.8, 1, 1]] as const) tree(x, z, kd, s, true);
  for (const [x, z, kd, s] of [[50, 21, 1, 0.9], [53, 14, 0, 0.95], [47, 24, 2, 0.75], [54, 19, 2, 0.8], [39.5, 21.5, 0, 0.7], [49, 7.5, 0, 0.75]] as const) tree(x, z, kd, s);
  const nearWalk = (x: number, z: number) => walkPts.some((p, q) => { const b = walkPts[q + 1]; if (!b) return false; const dx = b[0] - p[0], dz = b[2] - p[2], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t, z - p[2] - dz * t) < 3.4; });
  for (let q = 0; q < 1200 && taken.length < 84; q++) { const x = -52 + r() * 95, z = -128 + r() * 135, w = walkD(x, z); if (w < 2.8 || w > 26 || landD(x, z) < 2.2 || nearWalk(x, z) || x > 34 && z > -10 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 4.4)) continue; tree(x, z, Math.floor(r() * 3) as 0 | 1 | 2, 0.72 + r() * 0.42); }
  for (let q = 0; q < 2600 && far.length < 300; q++) { const x = -116 + r() * 146, z = -170 + r() * 245; if (landD(x, z) < 3 || walkD(x, z) < 24 || nearWalk(x, z) || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 3.4) || (Math.hypot(x - CC.x, z - CC.z) > 52 && z > 5)) continue; far.push({ x, y: groundY(x, z) - 0.2, z, s: 0.8 + r() * 0.6, ry: r() * 6 }); }
  for (let q = 0; q < 280; q++) { const a = lerp(-1.6, 1.26, r()), v = r() * r(), d = cliffR(a, cliffTop(a)) + 1.5 + v * 46; if ([...SIDE, { a: TIER.a, w: 9 }].some((f) => Math.abs(a - f.a) * 70 < f.w * 0.8 && v < 0.5)) continue; if (cliffTop(a) < 5) continue; far.push({ x: CC.x + Math.sin(a) * d, y: topY(a, (1.9 + v * 46) / 52) - 0.5, z: CC.z + Math.cos(a) * d, s: 0.6 + r() * 0.62, ry: r() * 6 }); }
  for (const [y, w0, w1] of [[TIER.y1, 11, 24], [TIER.y2, 8, 22]]) for (let q = 0; q < 14; q++) { const a = TIER.a + (q % 2 ? 1 : -1) * lerp(w0, w1, r()) / 70, d = cliffR(a, y + 0.6) - 1.5 - r() * 3; far.push({ x: CC.x + Math.sin(a) * d, y: y - 0.6, z: CC.z + Math.cos(a) * d, s: 0.32 + r() * 0.3, ry: r() * 6 }); }
  for (let q = 0; q < 170; q++) { const a = lerp(1.24, 2.95, r()), v = 0.1 + r() * 0.85, d = hillD(a, v), s0 = 0.8 + r() * 0.8, ry0 = r() * 6; if (hillY(a, v) > 1.2) far.push({ x: Math.sin(a) * d, y: hillY(a, v) - 0.4, z: Math.cos(a) * d - 30, s: s0 * smooth(-4, 14, hillY(a, v)), ry: ry0 }); }
  // The Hushwood plants its own ground. The loops above still run in full, so the camp and the field keep every tree they had.
  for (let q = far.length - 1; q >= 0; q--) if (Math.min(wildD(far[q].x, far[q].z), natD(far[q].x, far[q].z)) < 13) far.splice(q, 1);
  const crowns: Mesh[] = [], trunks: Mesh[] = [];
  ([0, 1, 2] as const).forEach((kd) => { const t = conifer(scene, kd, mBark, mLeaf); const close = near[kd].filter((t) => walkD(t.x, t.z) < 7), rest = near[kd].filter((t) => walkD(t.x, t.z) >= 7), tr = t.trunk.clone('trunkB' + kd), cr = t.crown.clone('crownB' + kd);
    trunks.push(scatter(bag, t.trunk, close, { cast: true, receive: true }), scatter(bag, tr, rest)); crowns.push(scatter(bag, t.crown, close, { cast: true }), scatter(bag, cr, rest)); });
  const farM = scatter(bag, farTree(scene, mPine), far);

  // ---------- undergrowth ----------
  const grass: Plant[] = [], fern: Plant[] = [], reed: Plant[] = [], onWood = (x: number, z: number) => (z > -56 && z < -17 && Math.abs(x - pathX(z)) < 3.3) || (x > 7 && z > -44.5 && z < -33) || Math.hypot(x - PORTAL.x, z - PORTAL.z) < 2.4;
  for (let q = 0; q < 9000 && grass.length < 3800; q++) { const x = -34 + r() * 62, z = -112 + r() * 92, w = walkD(x, z), d = landD(x, z); if (d < 0.6 || onWood(x, z)) continue; const trail = z < -50 ? Math.min(Math.abs(x - pathX(z)) - 2.4, Math.hypot(x + 3.5, z + 77) - 6.6) : 9; if (trail < 0 || r() > smooth(-14, 1.5, w) * 0.8 + 0.3 + (z > -56 ? 0.25 : 0)) continue; if (fbm(x * 0.2 + 4, z * 0.2) < 0.4) continue; grass.push({ x, y: groundY(x, z) - 0.04, z, s: 0.5 + r() * 0.6, ry: r() * 6 }); }
  for (let q = 0; q < 5000 && fern.length < 520; q++) { const x = -40 + r() * 66, z = -114 + r() * 96, w = walkD(x, z); if (landD(x, z) < 1.5 || w < -1.1 || w > 15 || onWood(x, z) || (z < -56 && Math.abs(x) < 6)) continue; if (noise(x * 0.25, z * 0.25 + 9) < 0.45) continue; fern.push({ x, y: groundY(x, z) - 0.05, z, s: 0.7 + r() * 0.75, ry: r() * 6 }); }
  for (let q = 0; q < 4000 && reed.length < 420; q++) { const z = -112 + r() * 118, x = shoreX(z) + (r() - 0.35) * 3.4, d = landD(x, z); if (d > 0.35 || d < -3.2 || Math.hypot(x, z) < 21 || Math.abs(x) < 5.8 && z > -24 || (z > -88 && z < -80) || noise(x * 0.3, z * 0.3) < 0.42) continue; reed.push({ x, y: Math.max(-1.1, groundY(x, z)) - 0.1, z, s: 0.8 + r() * 0.65, ry: r() * 6 }); }
  for (const l of [grass, fern]) for (let q = l.length - 1; q >= 0; q--) if (wildD(l[q].x, l[q].z) < 0.5 || natD(l[q].x, l[q].z) < 13) l.splice(q, 1);
  scatter(bag, tuft(scene, 'fern22', mGrass, [1, 1], 1.7, 1.0, 3, '#3f6d47', '#9cc05c', 0.22), fern, { receive: true }); scatter(bag, tuft(scene, 'reed22', mGrass, [1, 0], 1.3, 2.1, 3, '#5f7d4a', '#cdc777', 0.1), reed, { receive: true });

  const bloom: Plant[] = []; for (let q = 0; q < 6000 && bloom.length < 260; q++) { const x = -30 + r() * 56, z = -108 + r() * 88, w = walkD(x, z); if (landD(x, z) < 0.8 || w > 6 || onWood(x, z) || noise(x * 0.22 + 40, z * 0.22) < 0.62 || (z < -50 && Math.min(Math.abs(x - pathX(z)) - 2.6, Math.hypot(x + 3.5, z + 77) - 7) < 0)) continue; bloom.push({ x, y: groundY(x, z), z, s: 0.8 + r() * 0.6, ry: r() * 6 }); }

  // ---------- the Hushwood, Fernmere and the Sunken Stair ----------
  const wildReach: Circle[] = [], wilds = buildWilds({ pic, bag, mood, data, land, colliders: wildReach, taken: kept, nearWalk, mats: { wood: mWood, stone: mRock, ground: mGround, roof: mRoof, cloth: mCloth, glow: mGlow, bark: mBark, leaf: mLeaf, grass: mGrass, pine: mPine, flower: mFlower } });
  const nature = buildNature({ bag, mood, data, land, colliders: wildReach, earth: tGround, pine: mPine });
  const meadow = bag.add(buildMeadow({ stage, seed: 2222, camp: CAMPS[22], wind: { glsl: GUST, gust: 'gust22(o.xz,t)', dir: [WIND.x, WIND.z], lean: 0.2 }, old: { grass: [...grass, ...wilds.grass, ...nature.grass].map((g) => { const c = (g as { c?: RGB }).c ?? [1, 1, 1]; return { ...g, s: g.s * 1.12, c: [c[0] * 0.66, c[1] * 0.80, c[2] * 0.72] as RGB }; }), /* darker than on the downs: it stands under trees */ bloom: [...bloom.filter((b) => wildD(b.x, b.z) > 0.5 && natD(b.x, b.z) > 13), ...wilds.bloom], more: 2.2, round: 0.5 } }));
  for (const w of wilds.kits) { k.flames.push(...w.flames); k.halos.push(...w.halos); k.pools.push(...w.pools); }

  // ---------- bake and build ----------
  const contact = (p: P, _n: P, c: RGB): RGB => { const s = p[1] < 0.9 && p[1] > 0.03 ? 0.72 + 0.28 * smooth(0, 0.9, p[1]) : 1; return [c[0] * s, c[1] * s, c[2] * s]; };
  for (const g of [k.wood, k.stone, k.roof, k.cloth]) g.shade(contact);
  for (const g of [G, k.wood, k.stone, k.roof, k.cloth, S, deck, shoreRock]) g.light(k.lamps);
  bag.still(G.build('ground22', mGround, scene)); const wood = bag.still(k.wood.build('wood22', mWood, scene), { cast: true }), stone = bag.still(k.stone.build('stone22', mRock, scene), { cast: true }), wetM = bag.still(shoreRock.build('shore22', mWet, scene));
  bag.still(deck.build('deck22', mDeck, scene)); const roof = bag.still(k.roof.build('roof22', mRoof, scene), { cast: true }); bag.still(k.cloth.build('cloth22', mCloth, scene), { cast: true }); bag.still(k.glass.build('glass22', mGlow, scene), { receive: false }); bag.still(S.build('arena22', mFlag, scene));
  const cliffs = bag.still(C.build('cliff22', mRock, scene), { receive: false }), mounts = bag.still(M.build('mount22', mFar, scene), { receive: false });

  // ---------- water ----------
  const cp3 = (a: number, d: number, y: number): P => [CC.x + Math.sin(a) * d, y, CC.z + Math.cos(a) * d], falls: Fall[] = [];
  for (const f of SIDE) { const q = cliffR(f.a, f.h); falls.push({ top: cp3(f.a, q - 0.2, f.h + 0.3), foot: cp3(f.a, Math.min(cliffR(f.a, 0), q) - 5, LEVEL - 0.3), w0: f.w, w1: f.w * 1.35 }); }
  falls.push({ top: cp3(TIER.a, 77, TIER.top + 0.3), foot: cp3(TIER.a, 73.4, TIER.y2), w0: 6.5, w1: 9 }, { top: cp3(TIER.a, 68.4, TIER.y2 + 0.3), foot: cp3(TIER.a, 64.2, TIER.y1), w0: 10, w1: 13 }, { top: cp3(TIER.a, 59.2, TIER.y1 + 0.3), foot: cp3(TIER.a, 54, LEVEL - 0.3), w0: 15, w1: 19 });
  const fallMesh = new Waterfalls(bag, data, falls), piles: [number, number][] = rail.concat([[11.6, -44], [11.65, -40.8], [11.65, -37.4], [11.6, -33.6]]);
  const water = new Water(bag, { y: LEVEL, x0: -60, z0: -175, x1: 200, z1: 85, data, reflect: [cliffs, mounts, farM, ...crowns, ...trunks, fallMesh.mesh, stone, wood, roof, wetM, ...scene.meshes.filter((m) => m.name === 'skyDome')], shore: (x, z) => {
    let d = -landD(x, z) - 1.15; const a = Math.atan2(x - CC.x, z - CC.z), rad = Math.hypot(x - CC.x, z - CC.z); if (rad > 40 && a > -1.62 && a < 1.28) d = Math.min(d, cliffR(a, -0.5) - rad);
    d = Math.min(d, 100 - Math.hypot(x, z + 30) + (a > 1.1 || a < -2.9 ? 0 : 200)); const ar = Math.hypot(x, z); if (ar < 24) d = Math.min(d, Math.max(ar - 18.3, -1)); d = Math.min(d, Math.max(-1, boxD(x, z, -4.6, 4.6, -24, -15)));
    if (ar < 34) for (const s of stones) d = Math.min(d, Math.hypot(x - s.x, z - s.z) - 1.9); for (const q of rocksAt) if (Math.abs(q.x - x) < 6 && Math.abs(q.z - z) < 6) d = Math.min(d, Math.hypot(x - q.x, z - q.z) - q.r * 1.05);
    for (const f of falls) if (f.foot[1] < 0) d = Math.min(d, Math.max(-0.1, Math.hypot((x - f.foot[0]) * 0.8, z - f.foot[2]) - f.w1 * 0.5)); for (const q of piles) if (Math.abs(q[0] - x) < 1 && Math.abs(q[1] - z) < 1) d = Math.min(d, Math.hypot(x - q[0], z - q[1]) - 0.1); return d; } });
  water.sun.set(0.557, 0.5, 0.663);

  // ---------- light, mist, motes ----------
  const additive = (name: string, map: typeof tRune) => { const m = bag.add(glow(scene, name, '#000000')); m.diffuseTexture = map; m.alphaMode = Constants.ALPHA_ONEONE; m.alpha = 0.999; m.disableDepthWrite = true; m.zOffset = -1; return m; };
  const mRune = additive('rune22', tRune), ring = new Sigil(bag, 'ring22', tRing, [{ x: 0, z: 0, r: 11.6 }], 0.024, new Color3()); bag.still(runes.build('runes22', mRune, scene), { receive: false }).alphaIndex = 6;
  const pane = new PortalPane(bag, data, PORTAL.x, 0.42, PORTAL.z, pry, 2.5, 3.1, new Color3(0.10, 0.60, 0.66), true);
  const flames = new Flames(bag, mood, data, k.flames), halos = new Glows(bag, mood, 'halo22', 'up', k.halos), pools = new Glows(bag, mood, 'pool22', 'floor', k.pools);
  const mistAt: { x: number; y: number; z: number; w: number; h: number; a: number; rise?: number }[] = [];
  for (const f of falls) for (let q = 0; q < 4; q++) mistAt.push({ x: f.foot[0] + (r() - 0.5) * f.w1, y: Math.max(0, f.foot[1]) + 0.8 + q * 1.4, z: f.foot[2] - 1.2 * q, w: f.w1 * 0.7 + q * 2, h: 2.4 + q * 1.3, a: 0.6 - q * 0.1, rise: 1 });
  for (let q = 0; q < 26; q++) { const g = r() * 6.28, d = 30 + r() * 24, x = Math.cos(g) * d + 6, z = Math.sin(g) * d; if (landD(x, z) < -2) mistAt.push({ x, y: 0.9, z, w: 16 + r() * 12, h: 2.4 + r() * 2, a: 0.3 }); }
  for (let q = 0; q < 22; q++) { const x = -20 - r() * 26, z = -110 + r() * 95; const w = 12 + r() * 9, h = 3 + r() * 2.4; if (wildD(x, z) > 9 && natD(x, z) > 9) mistAt.push({ x, y: groundY(x, z) + 1.8, z, w, h, a: 0.36 }); }
  const mist = new Mist(bag, 'mist22', data, mistAt, new Color3(0.94, 0.98, 0.95));
  const motes = new Motes(bag, 'motes22', { n: 190, box: new Vector3(34, 7, 34), y0: 0.2, size: 0.055, fall: 0.12, color: new Color3(1, 0.93, 0.55), add: true, twinkle: 0.8 });
  const beams: ConstructorParameters<typeof Shafts>[2] = [], sd = [0.557, 0.62, 0.553];
  for (let q = 0; q < 24; q++) { const z = -108 + q * 4.1 + r() * 3, x = q % 3 === 2 ? 12 + r() * 8 : -8 - r() * 22; if (walkD(x, z) < -9) continue; beams.push({ a: [x + sd[0] * 27, sd[1] * 27 + 1, z + sd[2] * 27], b: [x, -0.5, z], w0: 0.8 + r(), w1: 1.5 + r() * 1.8, k: 0.3 + r() * 0.4 }); }
  const shafts = new Shafts(bag, 'shaft22', beams, new Color3(1, 0.9, 0.62)), veil = new Veil(bag, data, -18.2, 5.3, 5, new Color3(0.35, 0.95, 0.92));
  await bag.ready([tBark.map, tBark.bump, tWood.map, tRock.map, tGround.map, tLeaf, tRoof.map, tRune, tRing]);

  let clear = 0, clearT = 0, seal = 0, sealT = 0; const c3 = Color3.FromHexString, fogA = c3('#c4dde0'), fogB = c3('#bfe0f2'), sunA = c3('#ffedc4'), sunB = c3('#fff4da'), rA = c3('#2c8f8c'), rB = c3('#9dfff0'), rS = c3('#5fd8ff'), tmp = new Color3(); const gSun = c3('#ffa552'), gFog = c3('#e9bd84'), gRim = new Color3(1.25, 0.72, 0.32), gMist = new Color3(1, 0.80, 0.52), gShade = new Color3(0.60, 0.46, 0.46), base = { rim: look.rim.clone(), mist: look.mist.clone(), shade: look.shadow.clone(), sky: look.sky.clone(), hor: look.horizon.clone() }; let gold = 0, natK = 0; const bSun = c3('#ffe9bd'), bFog = c3('#4a837f'), bShade = new Color3(0.36, 0.44, 0.44); const dSun = c3('#cfe0dc'), dFog = c3('#7d9193'), dSky = new Color3(0.60, 0.67, 0.67), dShade = new Color3(0.44, 0.50, 0.48);
  const apply = () => {
    scene.fogDensity = lerp(0.0042, 0.0022, clear); Color3.LerpToRef(fogA, fogB, clear, scene.fogColor); sun.intensity = lerp(0.92, 1.06, clear); Color3.LerpToRef(sunA, sunB, clear, sun.diffuse); look.mistDensity = lerp(0.008, 0.002, clear);
    mist.amount = lerp(1, 0.28, clear); shafts.amount = lerp(0.42, 0.6, clear); motes.amount = lerp(0.75, 1.2, clear); water.glow = lerp(0.5, 1.3, clear) + seal * 0.3;
  };
  apply();
  // Only obstacles a walker or the camera can touch.
  const colliders = reach.filter((c) => Math.min(walkD(c.x, c.z), wildD(c.x, c.z)) < c.r + 0.5).concat(wildReach.filter((c) => Math.min(wildD(c.x, c.z), natD(c.x, c.z)) < c.r + 0.5));
  return {
    colliders, portal: PORTAL, height: land.height,
    sole: (x, z) => (z > -17 ? 'stone' : z > -56 && Math.abs(x - pathX(z)) < 2.7 ? 'wood' : Math.abs(x - 9.4) < 2.2 && z > -44 && z < -33 ? 'wood' : (() => { const q = bridgeLocal(x, z); return Math.abs(q.s) < BRIDGE.half && Math.abs(q.a) < BRIDGE.w / 2; })() ? 'wood' : Math.hypot(x + 3.5, z + 77) < 15 || trailD(x, z) < 1.3 || Math.abs(wayAt(WAY_A, x, z).d) < 1.4 || Math.abs(wayAt(WAY_B, x, z).d) < 1.6 ? 'dirt' : 'grass'),
    update(dt, time) {
      mood.time = time; const cam = scene.activeCamera; if (!cam) return; const cp = focusOf(cam);
      if (clear !== clearT || seal !== sealT) { clear += Math.sign(clearT - clear) * Math.min(Math.abs(clearT - clear), dt * 0.4); seal += Math.sign(sealT - seal) * Math.min(Math.abs(sealT - seal), dt * 2); apply(); }
      // Under the trees the air thickens; by the lake it is as it was.
      // The lake and its mirror rest while the forest hides them.
      const vm = cam.getViewMatrix().m, away = cp.x < -14 && cp.y < 14 && vm[2] < -0.35 && vm[10] < -0.1, lake = (cp.x > -29 || cp.y > 14) && !away; /* away: in the wood, looking inland */ if (water.mesh.isEnabled(false) !== lake) water.mesh.setEnabled(lake);
      wilds.update(dt, time, cp, clear); scene.fogDensity = lerp(0.0042, 0.0022, clear) * (1 + wilds.mist * 0.75); look.mistDensity = lerp(0.008, 0.002, clear) * (1 + wilds.mist * 0.9); look.mistFalloff = lerp(0.2, 0.13, wilds.mist);
      // The lodge's clearing holds the evening; it fades in and out with the camera.
      if (wilds.gold > 0 || gold > 0) { gold = wilds.gold; Color3.LerpToRef(sunA, sunB, clear, tmp); Color3.LerpToRef(tmp, gSun, gold * 0.85, sun.diffuse); Color3.LerpToRef(fogA, fogB, clear, tmp); Color3.LerpToRef(tmp, gFog, gold * 0.8, scene.fogColor); scene.fogDensity *= 1 + gold * 1.1; look.mistDensity *= 1 + gold * 0.8; Color3.LerpToRef(base.rim, gRim, gold, look.rim); Color3.LerpToRef(base.mist, gMist, gold * 0.85, look.mist); Color3.LerpToRef(base.shade, gShade, gold * 0.7, look.shadow); }
      // The bamboo way: deep shade, hard sun, blue-green air. Everything here is laid over the values above, by camera.
      nature.update(dt, time, cp); wilds.calm = nature.gorge; if (cp.x > 100) meadow.hide(); else { const f = cam.getForwardRay(1).direction; meadow.update(dt, time, cp, Math.atan2(f.x, f.z), wilds.calm >= 1 ? 0.45 : 1); } const nb = nature.bamboo * (1 - nature.gorge), ng = nature.gorge;
      if (nb > 0 || ng > 0 || natK > 0) { if (gold === 0) { Color3.LerpToRef(sunA, sunB, clear, sun.diffuse); Color3.LerpToRef(fogA, fogB, clear, scene.fogColor); look.rim.copyFrom(base.rim); look.mist.copyFrom(base.mist); look.shadow.copyFrom(base.shade); } natK = Math.max(nb, ng);
        Color3.LerpToRef(sun.diffuse, bSun, nb, sun.diffuse); Color3.LerpToRef(scene.fogColor, bFog, nb, scene.fogColor); scene.fogDensity = lerp(scene.fogDensity, 0.019, nb); look.mistDensity = lerp(look.mistDensity, 0.010, nb); Color3.LerpToRef(look.mist, bFog, nb, look.mist); Color3.LerpToRef(look.shadow, bShade, nb, look.shadow);
        // The gorge: no sun gets down here. Grey light from above, thick haze, everything wet.
        Color3.LerpToRef(sun.diffuse, dSun, ng, sun.diffuse); sun.intensity = lerp(lerp(0.92, 1.06, clear), 0.3, ng); Color3.LerpToRef(scene.fogColor, dFog, ng, scene.fogColor); scene.fogDensity = lerp(scene.fogDensity, 0.0225, ng); look.mistDensity = lerp(look.mistDensity, 0.004, ng); Color3.LerpToRef(look.mist, dFog, ng, look.mist); Color3.LerpToRef(look.shadow, dShade, ng, look.shadow); Color3.LerpToRef(base.sky, dSky, ng, look.sky); Color3.LerpToRef(base.hor, dSky, ng, look.horizon); natLook.amb = lerp(0.62, 1.25, ng); natLook.sun = lerp(2.2, 1.5, ng); }
      const pulse = 0.8 + 0.2 * Math.sin(time * 1.7); Color3.LerpToRef(rA, rS, seal, tmp); Color3.LerpToRef(tmp, rB, clear, tmp); tmp.scaleToRef(pulse, mRune.emissiveColor); tmp.scaleToRef(0.30 + 0.16 * seal + 0.10 * clear, ring.color); ring.update(dt);
      bindFx(bag, time, cam.globalPosition); sky.update(dt, time, cam.globalPosition); water.update(); pane.update(); flames.update(); halos.update(); pools.update(); mist.update(); motes.update(); shafts.update(); veil.update(dt);
    },
    setSealed(on) { sealT = on ? 1 : 0; veil.target = sealT; },
    setCleared(on) { clearT = on ? 1 : 0; if (on) { sealT = 0; veil.target = 0; } },
    dispose() { bag.dispose(); },
  };
};
