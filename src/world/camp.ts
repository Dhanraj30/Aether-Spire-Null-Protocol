import { Color3, Material, Mesh, Scene, StandardMaterial, Vector3, type FreeCamera } from '@babylonjs/core';
import { CAMP, CAMPS } from '../core/data';
import { groundAt } from '../core/height';
import type { FloorId } from '../core/types';
import type { Stage } from '../render/stage';
import { toon, toonLook, type ToonOpts } from '../render/toon';
import { bake, LampPlugin } from './dungeon-fx';
import { barkTex, floorTex, type Surf } from './dungeon-tex';
import { bindFx, Flames, Glows, Motes, newMood, type FlameSpot } from './flame';
import { Bag, clamp, Geo, hex, lerp, mix3, noise, rng, smooth, type Lamp, type P, type RGB } from './floor22geo';
import { dataTex, rockTex } from './textures2';

export interface CampWorld { setInside(on: boolean): void; update(dt: number, time: number): void; /** Puts the camera at the fire. */ frame(cam: FreeCamera, time: number): void; dispose(): void }
const X = CAMP.x, Z = CAMP.z, TAU = Math.PI * 2, C = (r: number, g: number, b: number) => new Color3(r, g, b), DOME = 44;
const LOOK: Record<FloorId, { low: RGB; mid: RGB; top: RGB; far: RGB; near: RGB; grass: RGB; moon: Color3; cloth: string }> = {
  1: { low: [0.36, 0.44, 0.78], mid: [0.12, 0.2, 0.52], top: [0.025, 0.05, 0.2], far: [0.17, 0.23, 0.5], near: [0.06, 0.1, 0.24], grass: [0.3, 0.46, 0.3], moon: C(0.42, 0.55, 1), cloth: '#b98a58' },
  22: { low: [0.26, 0.55, 0.64], mid: [0.07, 0.25, 0.4], top: [0.015, 0.06, 0.15], far: [0.11, 0.29, 0.38], near: [0.03, 0.12, 0.18], grass: [0.22, 0.42, 0.34], moon: C(0.36, 0.72, 0.9), cloth: '#8a9a78' },
  41: { low: [0.5, 0.66, 0.84], mid: [0.16, 0.28, 0.52], top: [0.03, 0.07, 0.2], far: [0.34, 0.46, 0.62], near: [0.1, 0.16, 0.27], grass: [0.62, 0.7, 0.8], moon: C(0.62, 0.82, 1.05), cloth: '#a85a48' },
  75: { low: [0.46, 0.34, 0.72], mid: [0.18, 0.12, 0.42], top: [0.05, 0.03, 0.15], far: [0.24, 0.17, 0.44], near: [0.09, 0.06, 0.2], grass: [0.34, 0.33, 0.44], moon: C(0.6, 0.48, 1), cloth: '#9a6a78' },
};
/** Ring of stones with crossed logs; the same one stands cold in the open and burns at the camp. */
export function ring(rock: Geo, wood: Geo, x: number, y: number, z: number, burnt: number): void {
  for (let k = 0; k < 11; k++) { const a = k / 11 * TAU; rock.at(x, y, z).rock(Math.sin(a) * 0.66, 0.07, Math.cos(a) * 0.66, 0.17 + (k % 3) * 0.025, { seed: k * 5 + 2, base: [0.5 * burnt, 0.48 * burnt, 0.47 * burnt], sy: 0.75 }); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3, s = Math.sin(a), c = Math.cos(a); wood.at(x, y, z).tint([0.42 * burnt, 0.29 * burnt, 0.2 * burnt]).beam([s * 0.5, 0.05, c * 0.5], [-s * 0.09, 0.5, -c * 0.09], 0.06, 8, 0.045); }
}

/** A cold ring near each floor's village: the way to the camp. */
export function buildRing(stage: Stage, floor: FloorId): { dispose(): void } {
  const { scene } = stage, bag = new Bag(stage), { x, z } = CAMPS[floor], rock = new Geo(), wood = new Geo(); rock.uv = 0.5; wood.uv = 0.8; const y = groundAt(x, z);
  ring(rock, wood, x, y, z, 1); wood.at(x + 1.5, groundAt(x + 1.5, z + 0.3) + 0.18, z + 0.3).tint([0.5, 0.36, 0.25]).beam([0, 0, -0.75], [0, 0, 0.75], 0.19, 12);
  const soil = new Geo(); soil.at(x, 0, z).sheet(28, 5, (u, v) => { const a = u * TAU, q = v * (1.75 + noise(Math.sin(a) * 2 + 4, Math.cos(a) * 2) * 0.5), px = Math.sin(a) * q, pz = Math.cos(a) * q; return [px, groundAt(x + px, z + pz) + 0.05 - v * v * 0.07, pz]; }, [0, 1, 0], { loop: true, col: (p) => { const k = (floor === 75 ? 0.45 : 1) * (0.8 + noise(p[0] * 3, p[2] * 3) * 0.4); return [0.4 * k, 0.31 * k, 0.22 * k]; } });
  bag.still(soil.build('ringSoil', bag.add(toon(scene, 'ringSoil', '#ffffff', { rough: 1 })), scene));
  const t = barkTex(scene), r = rockTex(scene); for (const s of [t, r]) { bag.add(s.map); bag.add(s.bump); }
  bag.still(rock.build('ringRock', bag.add(toon(scene, 'ringRock', '#ffffff', { map: r.map, bump: r.bump, rough: 0.9 })), scene), { cast: true }); bag.still(wood.build('ringWood', bag.add(toon(scene, 'ringWood', '#ffffff', { map: t.map, bump: t.bump, rough: 0.9 })), scene), { cast: true });
  return bag;
}

/** Night at the fire, after docs/VISUAL_DIRECTION.md, picture 13: a lit tent, a castle far off, and two people who talk. */
export async function buildCamp(stage: Stage, floor: FloorId): Promise<CampWorld> {
  const { scene, sun, sky: fill } = stage, T = LOOK[floor], bag = new Bag(stage), mood = newMood(), env = { caustic: 0 }, r = rng(9300 + floor), geo = (uv: number) => { const g = new Geo(); g.uv = uv; return g; };
  const ground = geo(0.25), rock = geo(0.4), wood = geo(0.8), cloth = geo(0.6), leaf = geo(1), far = geo(1), lamps: Lamp[] = [], flames: FlameSpot[] = [], polar = (a: number, q: number): [number, number] => [Math.sin(a) * q, Math.cos(a) * q];

  // ---------- ground ----------
  const bump = (x: number, z: number) => smooth(6, 16, Math.hypot(x, z)) * (noise(x * 0.16 + 5, z * 0.16) * 1.5 - 0.35);
  ground.at(X, 0, Z).sheet(80, 34, (u, v) => { const q = v * v * 30, [x, z] = polar(u * TAU, q); return [x, bump(x, z), z]; }, [0, 1, 0], { loop: true, uv: (_u, _v, p) => [p[0] * 0.24, p[2] * 0.24], col: (p) => { const q = Math.hypot(p[0], p[2]), k = 0.75 + noise(p[0] * 0.9, p[2] * 0.9) * 0.4; return mix3([0.66 * k, 0.6 * k, 0.55 * k], [T.grass[0] * k, T.grass[1] * k, T.grass[2] * k], smooth(3.6, 5.4, q + (noise(p[0], p[2]) - 0.5) * 2.4)); } });
  for (let k = 0; k < 2600; k++) { const a = r() * TAU, q = 4.2 + Math.pow(r(), 1.6) * 13, [x, z] = polar(a, q); if (noise(x * 0.5, z * 0.5) < 0.36 || (z < -4 && Math.abs(x) < 2.2)) continue; const h = 0.14 + r() * 0.3, g = 0.7 + r() * 0.6, bend = (r() - 0.3) * 0.8; leaf.at(X + x, bump(x, z), Z + z, r() * TAU).tint([T.grass[0] * g, T.grass[1] * g, T.grass[2] * g]).sheet(1, 2, (u, v) => [(u - 0.5) * 0.05 * (1 - v * 0.9), h * v, bend * h * v * v], [0, 0.6, 1], { both: true }); }
  for (let k = 0; k < 26; k++) { const a = r() * TAU, [x, z] = polar(a, 5.5 + r() * 9); if (z < -3 && Math.abs(x) < 3) continue; rock.at(X, bump(x, z), Z).rock(x, 0.08, z, 0.14 + r() * r() * 0.7, { seed: k * 3 + 1, base: [0.5, 0.5, 0.54], sy: 0.7 }); }

  // ---------- fire and seats ----------
  ring(rock, wood, X, 0, Z, 0.75); wood.uv = 0.8;
  for (const [x, z, h, w] of [[0, 0, 1.05, 0.44], [0.17, 0.1, 0.72, 0.3], [-0.18, 0.07, 0.8, 0.32], [0.04, -0.17, 0.62, 0.3], [-0.09, -0.12, 0.5, 0.26]] as const) flames.push({ x: X + x, y: 0.14, z: Z + z, h, w, warm: true });
  for (const s of CAMP.seats) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), bx = s.x - n * 0.06, bz = s.z - c * 0.06; wood.at(X, 0, Z).tint([0.62, 0.45, 0.31]).beam([bx - c * 0.85, 0.2, bz + n * 0.85], [bx + c * 0.85, 0.21, bz - n * 0.85], 0.2, 16, 0.18); for (const e of [-0.55, 0.55]) wood.beam([bx + c * e - n * 0.24, 0.05, bz - n * e - c * 0.24], [bx + c * e + n * 0.24, 0.05, bz - n * e + c * 0.24], 0.06, 7); }
  // A pot on its tripod, off to the side.
  for (let k = 0; k < 3; k++) { const [x, z] = polar(k / 3 * TAU + 0.4, 0.42); wood.at(X + 1.0, 0, Z + 2.5).tint([0.4, 0.3, 0.24]).beam([x, 0, z], [-x * 0.1, 1.15, -z * 0.1], 0.024, 6); } rock.at(X + 1.0, 0.34, Z + 2.5).tint([0.2, 0.2, 0.23]).lathe(0, 0, 0, [[0, 0], [0.13, 0.01], [0.2, 0.1], [0.21, 0.2], [0.17, 0.27], [0.19, 0.3], [0.15, 0.29], [0.13, 0.2], [0, 0.2]], 20); wood.at(X + 1.0, 0, Z + 2.5).tint([0.2, 0.2, 0.22]).beam([0, 0.62, 0], [0, 1.1, 0], 0.008, 5);

  // ---------- the tent ----------
  const TX = -4.3, TZ = 3.5, TR = 2.42, at = (g: Geo, k = 1) => g.at(X + TX, 0, Z + TZ, TR).tint(T.cloth, k), W = 1.75, D = 1.9, H = 2.5;
  for (const s of [-1, 1]) {
    at(cloth).sheet(10, 14, (u, v) => { const z = lerp(-D, D, u), sag = Math.sin(v * Math.PI) * 0.16 + Math.sin(u * Math.PI) * 0.09 * (1 - v); return [s * (lerp(W, 0, v) - sag * 0.6), H * v - sag + 0.03, z]; }, [s, 0.7, 0], { both: true, col: (p, _n, u) => { const k = (0.8 + 0.2 * Math.abs(Math.sin(u * 15.7))) * (0.85 + noise(p[0] * 3, p[1] * 3, p[2] * 3) * 0.3), c = hex(T.cloth); return [c[0] * k, c[1] * k, c[2] * k]; } });
    // Flaps tied back at the open end.
    at(cloth, 0.95).sheet(5, 10, (u, v) => { const w = lerp(1, 0.55, Math.sin(v * Math.PI * 0.8)); return [s * lerp(W * (1 - v), W * (1 - v) * (1 - 0.42 * w), u), H * v * 0.99, D + Math.sin(u * 9) * 0.045]; }, [0, 0, 1], { both: true });
    for (const z of [-D, 0, D]) { at(wood); wood.tint([0.7, 0.62, 0.48]).beam([s * W, 0.05, z], [s * (W + 0.75), 0.02, z * 1.12], 0.011, 5).tint([0.45, 0.32, 0.22]).beam([s * (W + 0.75), -0.05, z * 1.12], [s * (W + 0.8), 0.2, z * 1.12], 0.025, 6); }
  }
  at(cloth, 0.8).flat([[-W, 0.02, -D], [W, 0.02, -D], [0, H, -D]], [0, 0, 1]).flat([[-W, 0.02, -D - 0.02], [W, 0.02, -D - 0.02], [0, H, -D - 0.02]], [0, 0, -1]); at(wood); for (const z of [-D, D]) wood.tint([0.45, 0.33, 0.23]).beam([0, 0, z], [0, H + 0.22, z], 0.04, 8);
  at(cloth); cloth.tint([0.62, 0.3, 0.28]).box(-0.55, 0.04, -0.3, 0.8, 0.14, 2).tint([0.32, 0.42, 0.62]).box(0.55, 0.04, -0.3, 0.8, 0.14, 2).tint([0.9, 0.85, 0.75]).box(-0.55, 0.18, -1.05, 0.6, 0.12, 0.35).box(0.55, 0.18, -1.05, 0.6, 0.12, 0.35);
  const place = (x: number, y: number, z: number): P => [X + TX + x * Math.cos(TR) + z * Math.sin(TR), y, Z + TZ - x * Math.sin(TR) + z * Math.cos(TR)], lit = place(0, 1.75, 0.9);
  wood.at(...lit).tint([0.25, 0.2, 0.18]).box(0, 0.26, 0, 0.2, 0.04, 0.2).box(0, -0.04, 0, 0.2, 0.04, 0.2); flames.push({ x: lit[0], y: lit[1], z: lit[2], h: 0.2, w: 0.09, warm: true });
  // Crates and a cart wheel by the tent; firewood on the other side.
  wood.at(X - 6.6, 0, Z + 1.2, 0.3).tint([0.56, 0.41, 0.28]).box(0, 0, 0, 0.8, 0.7, 0.7).at(X - 6.5, 0.7, Z + 1.25, 0.7).box(0, 0, 0, 0.5, 0.42, 0.5); for (let k = 0; k < 9; k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, i = row === 0 ? k : row === 1 ? k - 4 : k - 7; wood.at(X + 4.7, 0.13 + row * 0.22, Z + 2.8, 0.5).tint([0.58, 0.42, 0.29], 0.85 + (k % 3) * 0.12).beam([(i - 1.5 + row * 0.5) * 0.26, 0, -0.55], [(i - 1.5 + row * 0.5) * 0.26, 0, 0.55], 0.125, 9); }

  // ---------- far away: painted in the colours of the air ----------
  const sil = (d: number): RGB => mix3(T.near, T.far, d), pine = (x: number, z: number, h: number, c: RGB) => { far.at(X + x, bump(x, z) - 0.4, Z + z).tint(c).beam([0, 0, 0], [0, h * 0.3, 0], h * 0.022, 6, h * 0.018, false); for (let k = 0; k < 7; k++) { const f = k / 7, q = h * 0.2 * (1 - f * 0.86), y = h * (0.16 + f * 0.7), s = r() * 6; far.tint(c, 0.86 + f * 0.4).lathe(0, 0, 0, [[q, y], [q * 0.55, y + h * 0.09], [0.01, y + h * 0.2]], 11, { mod: (g, i) => (i ? 1 : 0.8 + 0.28 * Math.abs(Math.sin(g * 20 + s))) }); } };
  for (let k = 0; k < 74; k++) { const a = -1.75 + r() * 3.5, q = 13 + r() * 11, [x, z] = polar(a, q); if (Math.abs(a - 0.12) < 0.42 && q < 24) { if (r() < 0.75) continue; pine(x, z, 1.4 + r() * 1.3, sil(0.2)); continue; } pine(x, z, 5 + r() * 5.5, sil(smooth(13, 25, q) * 0.7)); }
  // The castle on its hill, windows lit.
  const KX = 4.5, KZ = 37, stone = sil(0.92), glass: { x: number; y: number; z: number }[] = [], tower = (x: number, y: number, w: number, h: number, d = 0) => { far.at(X + KX + x, y, Z + KZ + d).tint(stone, 0.92 + (x % 1) * 0.1).lathe(0, 0, 0, [[w, 0], [w * 0.94, h], [w * 1.2, h + 0.18], [w * 1.2, h + 0.42]], 10).tint(stone, 0.72).lathe(0, h + 0.42, 0, [[w * 1.32, 0], [w * 0.62, w * 1.6], [0.01, w * 4]], 10); for (let k = 0; k < h / 1.3; k++) if (r() < 0.62) glass.push({ x: X + KX + x + (r() - 0.5) * w, y: y + 0.7 + k * 1.2, z: Z + KZ + d - w - 0.03 }); };
  far.at(X, 0, Z).sheet(60, 8, (u, v) => { const x = -36 + u * 72, h = 1.5 + 4.6 * Math.exp(-(((x - KX) / 9) ** 2)) + noise(x * 0.2, 3) * 1.6; return [x, h * v, KZ - 1.6 + v * 1.6]; }, [0, 0.4, -1], { col: (_p, _n, _u, v) => mix3(sil(0.45), sil(0.78), v) });
  for (const [x, y, w, h, d] of [[-6.2, 3.2, 0.62, 3.0, 0], [-4.2, 4.2, 0.8, 4.4, 0.5], [-2.2, 5.0, 0.7, 6.4, 1], [0, 5.2, 1.15, 7.6, 1.2], [1.9, 5.2, 0.62, 8.6, 0.6], [3.7, 4.6, 0.85, 5.2, 0.2], [5.7, 3.7, 0.66, 3.7, 0], [7.4, 2.8, 0.55, 2.6, -0.2]] as const) tower(x, y, w, h, d);
  for (const [x, y, w, h] of [[-3.2, 4, 3, 3], [1.2, 5, 5, 3.6], [5, 3.8, 3, 2.6]] as const) { far.at(X + KX, 0, Z + KZ + 0.9).tint(stone, 0.85).box(x, y, 0, w, h, 1); for (let k = 0; k < w * 2; k++) far.box(x - w / 2 + 0.25 + k * 0.5, y + h, 0, 0.26, 0.26, 1); }
  for (const g of glass) far.at(g.x, g.y, g.z).tint([1.6, 1.05, 0.45]).flat([[-0.07, 0, 0], [0.07, 0, 0], [0.07, 0.3, 0], [-0.07, 0.3, 0]], [0, 0, -1]);
  // Sky: a painted bowl with stars and thin cloud, closed all round.
  const bowl = geo(1); bowl.at(X, 0, Z).sheet(72, 30, (u, v) => { const e = lerp(-0.12, Math.PI / 2, v), q = Math.cos(e) * DOME; return [Math.sin(u * TAU) * q, Math.sin(e) * DOME, Math.cos(u * TAU) * q]; }, (p) => [-p[0], -p[1], -p[2]], { loop: true, col: (p) => { const e = clamp(p[1] / DOME), c = e < 0.34 ? mix3(T.low, T.mid, smooth(0, 0.34, e)) : mix3(T.mid, T.top, smooth(0.34, 0.95, e)), w = smooth(0.52, 0.8, noise(p[0] * 0.07, p[1] * 0.24, p[2] * 0.07)) * (1 - smooth(0.3, 0.7, e)) * 0.45; return mix3(c, [T.low[0] * 1.25, T.low[1] * 1.25, T.low[2] * 1.25], w); } });
  for (let k = 0; k < 900; k++) { const a = r() * TAU, e = 0.1 + Math.pow(r(), 0.8) * 1.3, q = DOME - 0.8, s = 0.045 + r() ** 4 * 0.12, b = 0.55 + r() * 0.8; bowl.at(X + Math.sin(a) * Math.cos(e) * q, Math.sin(e) * q, Z + Math.cos(a) * Math.cos(e) * q, a, -e).tint([b * 0.9, b * 0.95, b]).flat([[-s, 0, 0], [0, -s, 0], [s, 0, 0], [0, s, 0]], [0, 0, -1]); }

  // ---------- shading ----------
  lamps.push({ x: X, y: 0.75, z: Z, r: 9.5, k: 2.6, ch: 1 }, { x: X, y: 1.6, z: Z, r: 17, k: 0.75, ch: 1 }, { x: lit[0], y: lit[1], z: lit[2], r: 4.6, k: 2.2, ch: 1 });
  const own = (s: Surf) => { bag.add(s.map); bag.add(s.bump); return s; }, tFloor = own(floorTex(scene, 'ember')), tBark = own(barkTex(scene)), tRock = own(rockTex(scene)), data = bag.add(dataTex(scene));
  const mat = (name: string, o: ToonOpts, s: Surf | null) => { const m = bag.add(toon(scene, 'cp' + name, '#ffffff', { ...o, map: s?.map, bump: s?.bump })); new LampPlugin(m, mood, env).gloss = 0.12; return m; }, all: Mesh[] = [], put = (g: Geo, name: string, m: Material, cast = false) => { all.push(bag.still(bake(g, 'cp' + name, m, scene, lamps), { cast })); };
  put(ground, 'Ground', mat('Ground', { rough: 0.9, rim: 0 }, tFloor)); put(rock, 'Rock', mat('Rock', { rough: 0.85, rim: 0.2 }, tRock)); put(wood, 'Wood', mat('Wood', { rough: 0.9, rim: 0.2 }, tBark), true); put(cloth, 'Cloth', mat('Cloth', { rough: 0.95, rim: 0.15 }, null), true); put(leaf, 'Leaf', mat('Leaf', { rough: 0.9, rim: 0.1 }, null));
  const paint = bag.add(new StandardMaterial('cpPaint', scene)); paint.disableLighting = true; paint.emissiveColor.set(1, 1, 1); paint.fogEnabled = false; for (const [g, n] of [[bowl, 'Sky'], [far, 'Far']] as const) all.push(bag.still(g.build('cp' + n, paint, scene), { receive: false }));

  // ---------- light ----------
  const N0 = scene.meshes.length, fire = new Flames(bag, mood, data, flames), halo = new Glows(bag, mood, 'cpHalo', 'up', [{ x: X, y: 0.7, z: Z, s: 2.6, c: [1, 0.5, 0.17], a: 0.55 }, { x: lit[0], y: lit[1] + 0.1, z: lit[2], s: 1.6, c: [1, 0.6, 0.24], a: 0.5 }]), pool = new Glows(bag, mood, 'cpPool', 'floor', [{ x: X, y: 0.04, z: Z, s: 3.2, c: [1, 0.46, 0.14], a: 0.45 }]);
  const sparks = new Motes(bag, 'cpSpark', { n: 70, box: new Vector3(5, 5, 5), y0: 0, size: 0.022, fall: -0.7, color: C(1.5, 0.62, 0.18), add: true, twinkle: 0.9 }), flies = new Motes(bag, 'cpFly', { n: 60, box: new Vector3(24, 3, 24), y0: 0, size: 0.03, fall: 0.02, color: floor === 1 ? C(0.8, 1, 0.4) : T.moon.clone(), add: true, twinkle: 1 });
  const mine = [...new Set([...all, ...scene.meshes.slice(N0)])]; await bag.ready([tFloor.map, tBark.map, tRock.map]);

  // ---------- the mood of the place ----------
  const dir = new Vector3(0.35, -0.8, -0.45).normalize(), LK = toonLook as Record<string, any>;
  const night = () => {
    sun.direction.copyFrom(dir); sun.diffuse.copyFrom(T.moon); sun.intensity = 0.55; fill.diffuse.copyFrom(T.moon); fill.groundColor.set(0.6, 0.3, 0.14); fill.intensity = 0.34; scene.fogMode = Scene.FOGMODE_NONE; scene.clearColor.set(T.top[0], T.top[1], T.top[2], 1);
    toonLook.shadow.set(0.34, 0.36, 0.56); toonLook.ground.set(0.5, 0.28, 0.16); toonLook.rim.set(1, 0.6, 0.28); toonLook.sky.set(...T.mid); toonLook.horizon.set(...T.low); toonLook.mistDensity = 0;
  };
  let back: (() => void) | null = null;
  const remember = () => {
    const d = sun.direction.clone(), s = sun.diffuse.clone(), i = sun.intensity, a = fill.diffuse.clone(), b = fill.groundColor.clone(), f = fill.intensity, m = scene.fogMode, g = scene.fogColor.clone(), e = scene.fogDensity, c = scene.clearColor.clone(), look = Object.entries(LK).map(([k, v]) => [k, v instanceof Color3 ? v.clone() : v] as const);
    back = () => { sun.direction.copyFrom(d); sun.diffuse.copyFrom(s); sun.intensity = i; fill.diffuse.copyFrom(a); fill.groundColor.copyFrom(b); fill.intensity = f; scene.fogMode = m; scene.fogColor.copyFrom(g); scene.fogDensity = e; scene.clearColor.copyFrom(c); for (const [k, v] of look) { if (v instanceof Color3) LK[k].copyFrom(v); else LK[k] = v; } };
  };
  const show = (on: boolean) => { for (const m of mine) m.setEnabled(on); }, look = new Vector3(), warm = C(1.5, 0.78, 0.34); show(false);
  return {
    setInside(on) { if (on === !!back) return; show(on); if (on) { remember(); night(); } else { back!(); back = null; } },
    update(_dt, time) {
      const cam = scene.activeCamera; if (!back || !cam) return; night(); mood.time = time; mood.warm.copyFrom(warm).scaleInPlace(0.94 + 0.06 * Math.sin(time * 7.3) * Math.sin(time * 4.1)); sparks.amount = 0.9; flies.amount = 0.5;
      bindFx(bag, time, cam.globalPosition); fire.update(); for (const f of [halo, pool, sparks, flies]) f.update();
    },
    frame(cam, time) { const a = Math.sin(time * 0.09) * 0.16; cam.position.set(X + Math.sin(a) * 5.4, 1.62 + Math.sin(time * 0.13) * 0.08, Z - Math.cos(a) * 5.4); look.set(X, 1.18, Z); cam.setTarget(look); cam.fov = 0.86; },
    dispose() { if (back) { back(); back = null; } bag.dispose(); },
  };
}
