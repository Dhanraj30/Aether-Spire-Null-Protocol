import { Color3, Material, Mesh, Scene, Vector3 } from '@babylonjs/core';
import { swordOnShow } from '../actors/swords';
import { FLOORS, SHRINE } from '../core/data';
import type { Circle, FloorId, V2 } from '../core/types';
import type { Stage } from '../render/stage';
import { toon, toonLook, type ToonOpts } from '../render/toon';
import { bake, LampPlugin } from './dungeon-fx';
import { barkTex, cutTex, floorTex, type Surf } from './dungeon-tex';
import { bindFx, Crystals, Flames, Glows, Mist, Motes, newMood, Shafts, type FlameSpot, type Puff } from './flame';
import { Bag, clamp, Geo, hex, lerp, noise, rng, smooth, type Lamp, type P, type RGB } from './floor22geo';
import { dataTex, rockTex } from './textures2';

export interface ShrineWorld { colliders: Circle[]; setInside(on: boolean): void; update(dt: number, time: number, p: V2): void; /** The sword starts to rise. */ draw(then: () => void): void; /** It is gone from the stone. */ taken(): void; dispose(): void }

const X = SHRINE.x, Z = SHRINE.z, TAU = Math.PI * 2, WALL = SHRINE.r + 1.6, C = (r: number, g: number, b: number) => new Color3(r, g, b);
const LOOK: Record<FloorId, { style: 'ember' | 'sunken' | 'bells'; stone: string; rock: string; gem: Color3; sword: RGB; beam: Color3; foot: RGB; fog: Color3; mist: Color3 }> = {
  1: { style: 'ember', stone: '#b79a78', rock: '#6f6a66', gem: C(0.34, 0.86, 0.95), sword: [1, 0.86, 0.5], beam: C(0.42, 0.86, 0.9), foot: [1, 0.5, 0.16], fog: C(0.045, 0.1, 0.12), mist: C(0.2, 0.4, 0.43) },
  22: { style: 'sunken', stone: '#8fa39a', rock: '#4f6a6c', gem: C(0.3, 0.95, 0.85), sword: [0.55, 0.95, 1], beam: C(0.38, 0.92, 0.95), foot: [1, 0.6, 0.24], fog: C(0.03, 0.12, 0.14), mist: C(0.18, 0.44, 0.46) },
  41: { style: 'sunken', stone: '#a9c2d2', rock: '#6f93ac', gem: C(0.5, 0.86, 1.15), sword: [0.62, 0.86, 1.1], beam: C(0.5, 0.82, 1.1), foot: [1, 0.66, 0.32], fog: C(0.05, 0.12, 0.2), mist: C(0.3, 0.48, 0.64) },
  75: { style: 'bells', stone: '#8f8aa0', rock: '#4a4a62', gem: C(0.62, 0.46, 1.1), sword: [0.78, 0.62, 1], beam: C(0.5, 0.6, 1.05), foot: [1, 0.48, 0.3], fog: C(0.045, 0.05, 0.12), mist: C(0.24, 0.27, 0.48) },
};

/**
 * The chamber behind a seal, after docs/VISUAL_DIRECTION.md, picture 3: a cave with old columns, a round stage with steps,
 * and a sword that is the lamp of the room. Everything answers as you walk closer.
 */
export async function buildShrine(stage: Stage, floor: FloorId, empty: boolean): Promise<ShrineWorld> {
  const { scene, sun, sky: fill } = stage, T = LOOK[floor], bag = new Bag(stage), mood = newMood(), env = { caustic: 0 }, r = rng(7100 + floor), colliders: Circle[] = [], STONE = hex(T.stone), ROCK = hex(T.rock);
  const geo = (uv: number) => { const g = new Geo(); g.uv = uv; return g; }, cut = geo(0.4), rock = geo(0.22), ground = geo(0.25), org = geo(0.5), leaf = geo(1), shard = new Geo();
  const lamps: Lamp[] = [], flames: FlameSpot[] = [], halos: Puff[] = [], pools: Puff[] = [], solid = (x: number, z: number, q: number) => colliders.push({ x: X + x, z: Z + z, r: q });
  const polar = (a: number, q: number): [number, number] => [Math.sin(a) * q, Math.cos(a) * q];

  // ---------- the cave ----------
  const wob = (a: number, y: number) => noise(Math.sin(a) * 2.6 + 9, y * 0.32, Math.cos(a) * 2.6 + 4) * 2.6 + noise(Math.sin(a) * 7, y * 0.9, Math.cos(a) * 7) * 0.8;
  rock.at(X, 0, Z).tint(ROCK).sheet(96, 30, (u, v) => { const a = u * TAU, y = -0.4 + v * 15.5, dome = 1 - Math.pow(clamp((y - 7) / 9), 1.7) * 0.82, q = Math.max(2.1, (WALL + 1.1 - wob(a, y) * smooth(-0.4, 2.5, y) * 0.9 + 0.7) * dome); return [Math.sin(a) * q, y, Math.cos(a) * q]; }, (p) => [-p[0], 0, -p[2]], { loop: true, uv: (u, v) => [u * 14, v * 4], col: (_p, _n, u, v) => { const k = 0.7 + noise(u * 40, v * 14) * 0.55; return [ROCK[0] * k, ROCK[1] * k, ROCK[2] * k]; } });
  ground.at(X, 0, Z).sheet(72, 22, (u, v) => { const [x, z] = polar(u * TAU, v * (WALL + 1.4)); return [x, -0.01 + smooth(0.8, 1, v) * 0.3 * noise(x, z), z]; }, [0, 1, 0], { loop: true, uv: (_u, _v, p) => [p[0] * 0.21, p[2] * 0.21], col: (p) => { const q = Math.hypot(p[0], p[2]), path = smooth(2.4, 1.5, Math.abs(p[0]) + noise(p[0], p[2]) * 0.7) * (p[2] < 0 ? 1 : 0), k = lerp(0.42, 1.05, Math.max(path, smooth(5.4, 3.4, q))) * (0.8 + noise(p[0] * 1.3, p[2] * 1.3) * 0.4), e = 0.55; return [lerp(STONE[0], ROCK[0], e) * k, lerp(STONE[1], ROCK[1], e) * k, lerp(STONE[2], ROCK[2], e) * k]; } });
  for (let k = 0; k < 40; k++) { const a = r() * TAU; if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.3) continue; const [x, z] = polar(a, WALL - 0.5 - r() * 1.8), s = 0.3 + r() * r() * 1.1; rock.at(X, 0, Z).rock(x, s * 0.2, z, s, { seed: k * 7 + 3, base: ROCK, sy: 0.7 }); }

  // ---------- the stage ----------
  const steps: [number, number, number][] = [[3.0, 0, 0.17], [2.5, 0.17, 0.17], [2.0, 0.34, 0.17]];
  for (const [q, y, h] of steps) { cut.at(X, y, Z).tint(STONE, 0.95 + y * 0.3).lathe(0, 0, 0, [[q, 0], [q, h - 0.035], [q - 0.035, h], [q - 0.62, h]], 56); for (let k = 0; k < 20; k++) { const [x, z] = polar(k / 20 * TAU + y, q + 0.002), a = k / 20 * TAU + y; cut.tint(STONE, 0.35).at(X + x, y, Z + z, a).box(0, 0.01, 0, 0.02, h - 0.04, 0.012); } }
  cut.at(X, 0.5, Z).tint(STONE, 1.08).lathe(0, 0, 0, [[1.4, 0], [1.4, 0.05], [0.98, 0.09], [0.94, 0.16], [0.9, 0.2], [0.86, 0.62], [0.96, 0.68], [1.04, 0.72], [1.04, 0.84], [0.98, 0.88], [0, 0.88]], 40); solid(0, 0, SHRINE.steps - 0.2);
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; cut.at(X + Math.sin(a) * 0.885, 0.5, Z + Math.cos(a) * 0.885, a).tint(STONE, 1.25).tube([[-0.1, 0.28, 0.01], [-0.1, 0.52, 0.01], [0, 0.6, 0.01], [0.1, 0.52, 0.01], [0.1, 0.28, 0.01], [-0.1, 0.28, 0.01]], 0.013, 4); }

  // ---------- columns ----------
  const drum = (n: number): [number, number][] => { const p: [number, number][] = []; for (let k = 0; k < n; k++) p.push([0.72 - k * 0.012, k * 1.05 + 0.02], [0.745 - k * 0.012, k * 1.05 + 0.06], [0.735 - k * 0.012, k * 1.05 + 0.99], [0.71 - k * 0.012, k * 1.05 + 1.04]); return p; };
  const flute = { mod: (g: number) => 1 - 0.035 * (0.5 + 0.5 * Math.cos(g * 16 * TAU)) };
  const column = (a: number, n: number, whole: boolean) => {
    const [x, z] = polar(a, 8.3); cut.at(X + x, 0, Z + z, a).tint(STONE, 0.92).box(0, 0, 0, 2.3, 0.5, 2.3).box(0, 0.5, 0, 2.0, 0.85, 2.0).box(0, 1.35, 0, 2.2, 0.18, 2.2); cut.lathe(0, 1.53, 0, [[1.0, 0], [1.04, 0.1], [0.98, 0.2], [0.82, 0.24], [0.86, 0.34], [0.76, 0.42]], 28); cut.lathe(0, 1.95, 0, drum(n), 48, flute);
    // A knotted ring on each face of the base.
    for (let f = 0; f < 4; f++) { cut.at(X + x, 0, Z + z, a + f * Math.PI / 2).tint(STONE, 1.2); const p: P[] = Array.from({ length: 49 }, (_, i): P => { const t = i / 48 * TAU, q = 0.24 + 0.05 * Math.cos(t * 6); return [Math.sin(t) * q, 0.92 + Math.cos(t) * q, 1.005]; }); cut.tube(p, 0.018, 4); for (const s of [-1, 1]) cut.tube([[s * 0.42, 0.62, 1.005], [s * 0.86, 0.62, 1.005], [s * 0.86, 1.22, 1.005], [s * 0.42, 1.22, 1.005], [s * 0.62, 0.92, 1.005], [s * 0.42, 0.62, 1.005]], 0.016, 4); }
    const top = 1.95 + n * 1.05; if (whole) cut.at(X + x, top, Z + z, a).tint(STONE, 1.05).lathe(0, 0, 0, [[0.66, 0], [0.8, 0.12], [0.74, 0.24], [0.86, 0.5], [1.14, 0.86], [1.18, 1.0]], 32).box(0, 1.0, 0, 2.5, 0.42, 2.5); else rock.at(X + x, top - 0.2, Z + z).rock(0, 0.1, 0, 0.66, { seed: Math.floor(a * 50), base: STONE, sy: 0.55 });
    solid(x, z, 1.35); lamps.push({ x: X + x * 0.8, y: 1.2, z: Z + z * 0.8, r: 3.6, k: 0.9, ch: 1 });
  };
  for (const [a, n, w] of [[Math.PI - 0.62, 7, 1], [Math.PI + 0.62, 7, 1], [Math.PI / 2 + 0.12, 3, 0], [-Math.PI / 2 - 0.12, 6, 1], [0.62, 6, 1], [-0.62, 2, 0]] as const) column(a, n, !!w);
  // Two fallen drums and what broke off them.
  for (const [x, z, ry] of [[6.6, 3.6, 0.7], [-7.2, 4.4, -0.5]] as const) { cut.at(X + x, 0.66, Z + z, ry, Math.PI / 2).tint(STONE, 0.85).lathe(0, 0, 0, [[0, 0], [0.64, 0], [0.68, 0.06], [0.67, 1.5], [0.62, 1.56], [0, 1.56]], 40, flute); solid(x + Math.sin(ry) * 0.7, z + Math.cos(ry) * 0.7, 0.95); for (let k = 0; k < 6; k++) rock.at(X, 0, Z).rock(x + (r() - 0.5) * 2.6, 0.1, z + (r() - 0.5) * 2.6, 0.12 + r() * 0.24, { seed: k + 90, base: STONE }); }

  // ---------- bowls of fire ----------
  const bowls: P[] = []; for (const [a, q] of [[Math.PI - 0.36, 6.4], [Math.PI + 0.36, 6.4], [Math.PI - 1.0, 4.7], [Math.PI + 1.0, 4.7], [0.9, 5.0], [-0.9, 5.0]] as const) {
    const [x, z] = polar(a, q); cut.at(X + x, 0, Z + z).tint(STONE, 0.95).lathe(0, 0, 0, [[0.4, 0], [0.4, 0.1], [0.2, 0.18], [0.17, 0.42], [0.3, 0.5], [0.56, 0.66], [0.6, 0.78], [0.53, 0.8], [0.4, 0.7], [0, 0.68]], 28); solid(x, z, 0.6); bowls.push([x, 0.72, z]);
    for (const [dx, dz, h] of [[0.1, 0.06, 0.36], [-0.14, 0.02, 0.28], [0.02, -0.15, 0.32]] as const) { cut.at(X + x + dx, 0.68, Z + z + dz).tint([1.1, 0.98, 0.78]).lathe(0, 0, 0, [[0.05, 0], [0.045, h * 0.5], [0, h * 0.52]], 8); flames.push({ x: X + x + dx, y: 0.68 + h * 0.48, z: Z + z + dz, h: 0.26, w: 0.1, warm: true }); }
    halos.push({ x: X + x, y: 1.05, z: Z + z, s: 1.5, c: [1, 0.5, 0.17], a: 0.5 }); pools.push({ x: X + x, y: 0.03, z: Z + z, s: 2.1, c: [1, 0.46, 0.14], a: 0.34 }); lamps.push({ x: X + x, y: 1.1, z: Z + z, r: 4.4, k: 1.7, ch: 1 });
  }

  // ---------- roots and moss ----------
  for (let k = 0; k < 26; k++) { const a = r() * TAU, q0 = 3.2 + r() * 4, [x, z] = polar(a, q0), y0 = 14.2 - Math.pow(q0 / 9, 2) * 4.5, L = 2 + r() * 5, pts: P[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([x + Math.sin(t * 5 + k) * 0.34 * t, y0 - t * L, z + Math.cos(t * 4 + k * 2) * 0.34 * t]); } org.at(X, 0, Z).tint([0.42, 0.33, 0.25]).tube(pts, (t) => lerp(0.1, 0.012, t), 5); }
  for (let k = 0; k < 5; k++) { const a = [2.2, -2.3, 1.2, -1.1, 0.1][k], pts: P[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = lerp(11, 0.05, t), q = Math.min(WALL - 0.9, WALL - 1.5 + Math.sin(t * 6 + k) * 0.35 - t * 0.9), [x, z] = polar(a + Math.sin(t * 5 + k) * 0.09 + t * 0.12, q); pts.push([x, y, z]); } org.at(X, 0, Z).tint([0.46, 0.36, 0.27]).tube(pts, (t) => lerp(0.2, 0.34, t * t), 7); }
  for (let k = 0; k < 240; k++) { const a = r() * TAU, q = 3.6 + r() * 6.2, [x, z] = polar(a, q); if (Math.abs(x) < 2 && z < 0) continue; const h = 0.16 + r() * 0.34, w = 0.022, ry = r() * TAU, g = 0.6 + r() * 0.6, bend = 0.5 + r() * 0.8; leaf.at(X + x, 0, Z + z, ry).tint([0.2 * g, 0.4 * g, 0.3 * g]).sheet(1, 3, (u, v) => [(u - 0.5) * 2 * w * (1 - v), h * v, bend * h * v * v * 0.6], [0, 0.6, 1], { both: true }); }

  // ---------- crystals: grown and floating ----------
  const gem = (x: number, y: number, z: number, q: number, h: number, ry: number, rx: number, both: boolean) => { shard.at(X + x, y, Z + z, ry, rx); const n = 6, ring = (yy: number, k: number): P => { const f = k / n * TAU; return [Math.sin(f) * q, yy, Math.cos(f) * q]; }; for (let k = 0; k < n; k++) { const a = ring(both ? 0 : h * 0.72, k), b = ring(both ? 0 : h * 0.72, k + 1), out: P = [a[0] + b[0], 0, a[2] + b[2]]; shard.flat([a, b, [0, both ? h * 0.6 : h, 0]], [out[0], q, out[2]]); if (both) shard.flat([a, b, [0, -h, 0]], [out[0], -q, out[2]]); else { const c = ring(0, k), d = ring(0, k + 1); shard.flat([c, d, b, a], out); } } };
  for (const [a, q, s] of [[2.05, 9.2, 1.5], [-2.0, 9.4, 1.0], [0.25, 8.9, 1.9], [-1.15, 9.3, 1.3]] as const) { const [x, z] = polar(a, q); for (let k = 0; k < 6; k++) gem(x + (r() - 0.5) * 1.5 * s, -0.1, z + (r() - 0.5) * 1.3 * s, (0.13 + r() * 0.17) * s, (0.8 + r() * 1.5) * s, r() * 6, (r() - 0.5) * 0.7, false); solid(x, z, 1.0 * s); pools.push({ x: X + x, y: 0.03, z: Z + z, s: 2.8 * s, c: [T.gem.r, T.gem.g, T.gem.b], a: 0.2 }); lamps.push({ x: X + x * 0.9, y: 1.5, z: Z + z * 0.9, r: 4.5, k: 0.8, ch: 0 }); }
  for (const [x, y, z, q] of [[2.5, 2.9, -0.6, 0.24], [-2.7, 3.7, 0.4, 0.2], [1.5, 4.7, 1.8, 0.15], [-1.7, 2.1, -1.7, 0.11], [3.4, 4.3, 1.5, 0.13], [-3.3, 5.0, 1.9, 0.17]] as const) gem(x, y, z, q, q * 1.9, r() * 6, 0, true);

  // ---------- shading ----------
  lamps.push({ x: X, y: 1.9, z: Z, r: 10, k: 2.1, ch: 1 }, { x: X, y: 0.9, z: Z - 2.6, r: 4, k: 0.8, ch: 1 }, { x: X, y: 11.5, z: Z, r: 11, k: 1.5, ch: 0 }, { x: X - 3, y: 6, z: Z + 2, r: 9, k: 0.8, ch: 0 }, { x: X + 4, y: 5, z: Z + 4, r: 8, k: 0.6, ch: 0 });
  const tone = (low: number) => (p: P, n: P, c: RGB): RGB => { const y = p[1], q = Math.hypot(p[0] - X, p[2] - Z); let s = 0.76 + noise(p[0] * 1.1, y * 1.1, p[2] * 1.1) * 0.42; s *= lerp(low, 1, smooth(0, 1.6, y + (n[1] > 0.7 ? smooth(WALL, WALL - 3, q) * 1.6 : 0))); if (y > 6) s *= lerp(1, 0.62, smooth(6, 14, y)); const moss = smooth(0.62, 0.95, n[1]) * smooth(0.46, 0.66, noise(p[0] * 0.7 + 3, p[2] * 0.7)) * (q > 3.6 ? 0.75 : 0) * (y < 6 ? 1 : 0); return [lerp(c[0], 0.22, moss) * s, lerp(c[1], 0.36, moss) * s, lerp(c[2], 0.22, moss) * s]; };
  cut.shade(tone(0.5)); rock.shade(tone(0.42)); ground.shade(tone(0.5)); org.shade(tone(0.5));
  const own = (s: Surf) => { bag.add(s.map); bag.add(s.bump); return s; }, tCut = own(cutTex(scene, T.style)), tFloor = own(floorTex(scene, T.style)), tBark = own(barkTex(scene)), tRock = own(rockTex(scene)), data = bag.add(dataTex(scene));
  const mat = (name: string, o: ToonOpts, s: Surf | null, gloss: number) => { const m = bag.add(toon(scene, 'sh' + name, '#ffffff', { ...o, map: s?.map, bump: s?.bump })), l = new LampPlugin(m, mood, env); l.gloss = gloss; return m; };
  const all: Mesh[] = [], put = (g: Geo, name: string, m: Material, cast = false) => { const q = bag.still(bake(g, 'sh' + name, m, scene, lamps), { cast }); all.push(q); };
  put(cut, 'Cut', mat('Cut', { rough: 0.7, rim: 0.3 }, tCut, 0.35), true); put(rock, 'Rock', mat('Rock', { rough: 0.85, rim: 0.2 }, tRock, 0.2)); put(ground, 'Ground', mat('Ground', { rough: 0.6, rim: 0 }, tFloor, 0.6)); put(org, 'Root', mat('Root', { rough: 0.9, rim: 0.25 }, tBark, 0.1)); const mLeaf = mat('Leaf', { rough: 0.9, rim: 0.2 }, null, 0); mLeaf.backFaceCulling = false; put(leaf, 'Leaf', mLeaf);

  // ---------- light ----------
  const N0 = scene.meshes.length, fire = new Flames(bag, mood, data, flames), halo = new Glows(bag, mood, 'shHalo', 'up', halos), pool = new Glows(bag, mood, 'shPool', 'floor', pools);
  const day = new Shafts(bag, 'shDay', [[-2.2, 1.4, 1.5, 0.8], [0.6, 1.0, 2.1, 0.7], [2.0, 0.6, 1.1, 0.55], [-0.8, 0.5, 0.9, 0.6]].map(([dx, w0, w1, k]) => ({ a: [X + dx * 0.4 - 1, 14.6, Z + 1.2], b: [X + dx * 2.1 + 1.4, -0.4, Z - 0.8 + dx * 0.5], w0, w1, k })), T.beam);
  const rays = new Shafts(bag, 'shRays', Array.from({ length: 15 }, (_, k) => { const a = (k - 7) * 0.165, L = 4.4 + (k % 3) * 1.1; return { a: [X, 1.3, Z] as P, b: [X + Math.sin(a) * L, 1.2 + Math.cos(a) * L, Z + (k % 2 ? 0.5 : -0.5)] as P, w0: 0.05, w1: 0.5 + (k % 4) * 0.12, k: 0.5 + (k % 3) * 0.14 }; }), C(...T.sword));
  const heart = new Glows(bag, mood, 'shHeart', 'up', [{ x: X, y: 2.6, z: Z + 0.2, s: 2.3, sy: 4, c: T.sword, a: 0.5 }, { x: X, y: 1.45, z: Z, s: 2.4, sy: 1.5, c: T.foot, a: 0.85 }, { x: X, y: 2.5, z: Z, s: 0.8, sy: 2.6, c: T.sword, a: 0.5 }]), foot = new Glows(bag, mood, 'shFoot', 'floor', [{ x: X, y: 0.56, z: Z, s: 3.4, c: T.foot, a: 0.7 }, { x: X, y: 0.04, z: Z, s: 7.5, c: T.foot, a: 0.42 }]);
  const flash = new Glows(bag, mood, 'shFlash', 'up', [{ x: X, y: 3, z: Z, s: 11, c: T.sword, a: 2.2 }]), sparks = new Motes(bag, 'shSpark', { n: 90, box: new Vector3(14, 9, 14), y0: 0, size: 0.035, fall: 0.5, color: C(T.foot[0] * 1.4, T.foot[1] * 1.3, T.foot[2]), add: true, twinkle: 0.9 }), dust = new Motes(bag, 'shDust', { n: 130, box: new Vector3(20, 10, 20), y0: 0, size: 0.022, fall: -0.1, color: T.beam.clone(), add: true, twinkle: 0.7 });
  const mist = new Mist(bag, 'shMist', data, Array.from({ length: 16 }, (_, k) => { const [x, z] = polar(k / 16 * TAU + 0.2, 6.4 + (k % 3) * 1.5); return { x: X + x, y: 0.7, z: Z + z, w: 4.2, h: 1.3, a: 0.3 }; }), T.mist);
  const mGem = mat('Gem', { rough: 0.2 }, null, 1), gems = new Crystals(bag, data, bag.still(shard.build('shGem', mGem, scene), { receive: false }), T.gem);
  const id = FLOORS[floor].finds.find((f) => f.kind === 'legend')!.reward.weapon!, sword = swordOnShow(stage, id, 3.1); bag.add(sword); sword.position.set(X, 1.2, Z);
  const mine = [...new Set([...all, ...scene.meshes.slice(N0)])], glows = [heart.mesh, foot.mesh, ...scene.meshes.filter((m) => m.name === 'shRays')]; await bag.ready([tCut.map, tFloor.map, tBark.map, tRock.map]);

  // ---------- the mood of the place ----------
  const dir = new Vector3(0.2, -0.95, -0.25).normalize(), LK = toonLook as Record<string, any>;
  const indoors = () => {
    sun.direction.copyFrom(dir); sun.diffuse.copyFrom(T.beam); sun.intensity = 0.5; fill.diffuse.copyFrom(T.beam); fill.groundColor.set(0.4, 0.24, 0.14); fill.intensity = 0.26;
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor.copyFrom(T.fog); scene.fogDensity = 0.022; scene.clearColor.set(T.fog.r, T.fog.g, T.fog.b, 1);
    toonLook.shadow.set(0.36, 0.44, 0.52); toonLook.ground.set(0.36, 0.26, 0.2); toonLook.rim.set(T.sword[0], T.sword[1], T.sword[2]); toonLook.sky.set(0.2, 0.42, 0.46); toonLook.horizon.set(0.7, 0.4, 0.2); toonLook.mist.copyFrom(T.mist).scaleInPlace(0.55); toonLook.mistDensity = 0.01; toonLook.mistFalloff = 0.5;
  };
  let back: (() => void) | null = null, near = 0, rise = -1, gone = empty, then: (() => void) | null = null;
  const remember = () => {
    const d = sun.direction.clone(), s = sun.diffuse.clone(), i = sun.intensity, a = fill.diffuse.clone(), b = fill.groundColor.clone(), f = fill.intensity, m = scene.fogMode, g = scene.fogColor.clone(), e = scene.fogDensity, c = scene.clearColor.clone(), look = Object.entries(LK).map(([k, v]) => [k, v instanceof Color3 ? v.clone() : v] as const);
    back = () => { sun.direction.copyFrom(d); sun.diffuse.copyFrom(s); sun.intensity = i; fill.diffuse.copyFrom(a); fill.groundColor.copyFrom(b); fill.intensity = f; scene.fogMode = m; scene.fogColor.copyFrom(g); scene.fogDensity = e; scene.clearColor.copyFrom(c); for (const [k, v] of look) { if (v instanceof Color3) LK[k].copyFrom(v); else LK[k] = v; } };
  };
  const show = (on: boolean) => { for (const m of mine) m.setEnabled(on); }; show(false);
  const torch = T.beam.scale(0.95), warm = C(1.35, 0.72, 0.32);
  return {
    colliders,
    setInside(on) { if (on === !!back) return; show(on); if (on) { remember(); indoors(); } else { back!(); back = null; } },
    draw(f) { if (rise < 0 && !gone) { rise = 0; then = f; } },
    taken() { gone = true; rise = -1; then?.(); then = null; },
    update(dt, time, p) {
      if (!back) return; indoors(); mood.time = time; const cam = scene.activeCamera; if (!cam) return;
      if (rise >= 0) rise += dt; const d = Math.hypot(p.x - X, p.z - Z), want = gone ? 0.12 : rise >= 0 ? 1.25 : 0.3 + 0.7 * smooth(8.5, 3.6, d); near += (want - near) * Math.min(1, dt * 1.6);
      mood.torch.copyFrom(torch); mood.warm.copyFrom(warm).scaleInPlace(0.5 + near * 0.75); day.amount = 0.55 + near * 0.35; rays.amount = near * near * 0.75; dust.amount = 0.6; sparks.amount = near; gems.power = 0.45 + Math.min(1, near) * 0.75;
      const up = rise >= 0 ? smooth(0.4, 4.4, rise) * 1.5 : 0, held = !gone && !(rise > 5.0); if (rise > 5 && then) { then(); then = null; } sword.setEnabled(held); sword.position.y = 1.2 + up + Math.sin(time * 1.1) * 0.03 * (1 + up * 2); sword.rotation.y = Math.sin(time * 0.45) * 0.4;
      for (const m of glows) m.setEnabled(held); flash.mesh.setEnabled(rise > 4.5 && rise < 5.9);
      bindFx(bag, time, cam.globalPosition); fire.update(); gems.update(); for (const f of [halo, pool, day, rays, heart, foot, flash, sparks, dust, mist]) f.update();
    },
    dispose() { if (back) { back(); back = null; } bag.dispose(); },
  };
}
