import { Color3, Material, Mesh, Scene, Texture, DynamicTexture, Vector3 } from '@babylonjs/core';
import { HALL } from '../core/data';
import type { Circle } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon, toonLook, type ToonOpts } from '../render/toon';
import { drawJobMap } from '../ui/jobmap';
import { JOBS } from '../growth/jobs';
import { bake, LampPlugin } from './dungeon-fx';
import { bindFx, Flames, Glows, Motes, newMood, Shafts, type FlameSpot, type Puff } from './flame';
import { Bag, Geo, hex, lerp, noise, rng, smooth, type Lamp, type P, type RGB } from './floor22geo';
import { ashlarTex, dataTex, woodTex, type Surf } from './textures2';

export interface HallWorld { colliders: Circle[]; setInside(on: boolean): void; update(dt: number, time: number): void; dispose(): void }

const CX = 200, CZ = 41, W = 11, D = 10;      // half width and half depth, wall to wall
const EAVE = 7.4, RIDGE = 11.6, DECK = 3.7;   // roof and gallery heights
const OAK = hex('#a07a4c'), DARK = hex('#634630'), PALE = hex('#c39c66'), WALL = hex('#b3aca0'), IRON = hex('#4a4448'), RED = hex('#8f3a30');
const C = (r: number, g: number, b: number) => new Color3(r, g, b);

/**
 * The Climbers' Hall. A two-storey timber hall after docs/VISUAL_DIRECTION.md, picture 1: carved posts, a gallery with rails,
 * tall arched windows, ring lamps, a panelled counter and the great notice board behind it. Lamp light is baked, as in the dungeons.
 */
export async function buildHall(stage: Stage): Promise<HallWorld> {
  const { scene, sun, sky: fill } = stage, bag = new Bag(stage), mood = newMood(), env = { caustic: 0 }, r = rng(4242), colliders: Circle[] = [];
  mood.torch.copyFrom(C(0.98, 0.98, 0.92)); mood.warm.copyFrom(C(1.12, 0.78, 0.44));
  const wood = new Geo(), floor = new Geo(), wall = new Geo(), iron = new Geo(), soft = new Geo(), bright = new Geo(); wood.uv = 0.25; floor.uv = 0.25; wall.uv = 0.25;
  const lamps: Lamp[] = [], flames: FlameSpot[] = [], halos: Puff[] = [], pools: Puff[] = [], beams: { a: P; b: P; w0: number; w1: number; k: number }[] = [];
  const at = (g: Geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => g.at(CX + x, y, CZ + z, ry, rx, rz, s);
  const solid = (x: number, z: number, q: number) => colliders.push({ x: CX + x, z: CZ + z, r: q });

  // ---------- floor and rug ----------
  for (let k = 0; k < 40; k++) { const x = -W + (k + 0.5) * (W * 2 / 40); let z = -D - r() * 3; while (z < D) { const L = 2.6 + r() * 2.6, a = Math.max(-D, z), b = Math.min(D, z + L); if (b > a) { at(floor).tint(PALE, 0.72 + r() * 0.34); const u = r(), v = r(); floor.face([[x - 0.268, 0, a + 0.006], [x + 0.268, 0, a + 0.006], [x + 0.268, 0, b - 0.006], [x - 0.268, 0, b - 0.006]], [0, 1, 0], [[u + 0.02, v], [u + 0.23, v], [u + 0.23, v + (b - a) * 0.25], [u + 0.02, v + (b - a) * 0.25]]); } z += L; } }
  at(floor).tint([0.1, 0.07, 0.05]).face([[-W, -0.012, -D], [W, -0.012, -D], [W, -0.012, D], [-W, -0.012, D]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const rug = new Geo(); at(rug).sheet(2, 12, (u, v) => [lerp(-1.9, 1.9, u), 0.02, lerp(-8.6, 2.6, v)], [0, 1, 0], { uv: (u, v) => [u, v] });

  // ---------- walls ----------
  /** One wall seen from inside. s runs along it; openings are arched. */
  const side = (x: number, z: number, ry: number, L: number, top: (s: number) => number, ops: { c: number; w: number; y: number; h: number }[]) => {
    at(wall, x, 0, z, ry).tint(WALL); const arch = (o: { c: number; w: number; y: number; h: number }, s: number) => o.y + o.h - o.w / 2 + Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s - o.c) / (o.w / 2), 2.2)), 0.6) * o.w * 0.62;
    const uv = (_u: number, _v: number, p: P): [number, number] => [p[0] * 0.25, p[1] * 0.25], strip = (a: number, b: number, lo: (s: number) => number, hi: (s: number) => number, nu: number, nv: number) => { if (b - a > 0.01) wall.sheet(nu, nv, (u, v) => { const s = lerp(a, b, u); return [s, lerp(lo(s), hi(s), v), 0]; }, [0, 0, 1], { uv }); };
    let s = -L / 2; for (const o of [...ops].sort((a, b) => a.c - b.c)) {
      const a = o.c - o.w / 2, b = o.c + o.w / 2; strip(s, a, () => 0, top, 6, 14); if (o.y > 0) strip(a, b, () => 0, () => o.y, 6, 3); strip(a, b, (q) => arch(o, q), top, 14, 6); s = b;
      // The reveal, and a frame of dressed stone around it.
      const path: P[] = []; for (let k = 0; k <= 20; k++) { const q = lerp(a, b, k / 20); path.push([q, k === 0 || k === 20 ? o.y + o.h - o.w / 2 : arch(o, q), 0]); } const ring: P[] = [[a, o.y, 0], ...path, [b, o.y, 0]];
      wall.sheet(ring.length - 1, 1, (u, v) => { const p = ring[Math.round(u * (ring.length - 1))]; return [p[0], p[1], -v * 0.55]; }, (p) => [o.c - p[0], o.y + o.h / 2 - p[1], 0], { uv: (u, v) => [u * 1.5, v * 0.15] });
      wall.tint(hex('#c9bfae')).tube(ring.map((p): P => [p[0], p[1], 0.03]), 0.13, 6).tint(WALL); if (o.y > 0) wall.tint(hex('#c9bfae')).box(o.c, o.y - 0.16, 0.06, o.w + 0.6, 0.18, 0.5).tint(WALL);
    }
    strip(s, L / 2, () => 0, top, 6, 14);
    // Panelling up to the hip.
    for (let k = 0, n = Math.round(L / 0.95); k < n; k++) { const q = (k + 0.5) / n * L - L / 2; if (ops.some((o) => o.y < 0.6 && Math.abs(q - o.c) < o.w / 2 + 0.4)) continue; at(wood, x, 0, z, ry).tint(OAK, 0.78 + r() * 0.12); wood.box(q, 0.02, 0.05, L / n - 0.03, 1.14, 0.07); wood.tint(OAK, 0.62).box(q, 0.24, 0.09, L / n - 0.32, 0.7, 0.03); }
    at(wood, x, 0, z, ry).tint(DARK); const cut = ops.filter((o) => o.y < 0.6); let e = -L / 2; for (const o of [...cut, { c: L / 2 + 9, w: 18, y: 0, h: 0 }]) { const b = Math.min(L / 2, o.c - o.w / 2 - 0.15); if (b > e) { wood.box((e + b) / 2, 1.14, 0.08, b - e, 0.12, 0.17); wood.box((e + b) / 2, 0, 0.08, b - e, 0.14, 0.15); } e = o.c + o.w / 2 + 0.15; }
  };
  const flat = () => EAVE, gable = (s: number) => EAVE + (RIDGE - EAVE) * (1 - Math.abs(s) / W);
  const WIN = [-4.6, 0.6, 5.4];
  side(-W, 0, Math.PI / 2, D * 2, flat, WIN.map((z) => ({ c: -z, w: 2.5, y: 1.3, h: 4.1 })));
  side(W, 0, -Math.PI / 2, D * 2, flat, [{ c: 6.2, w: 1.7, y: 1.3, h: 2.1 }]);
  side(0, D, Math.PI, W * 2, gable, []); side(0, -D, 0, W * 2, gable, [{ c: 0, w: 2.7, y: 0, h: 3.5 }]);
  // Windows: bright panes, lead bars, and the light that falls through them.
  const window = (x: number, z: number, ry: number, w: number, y: number, h: number, sunny: boolean) => {
    at(bright, x, 0, z, ry); bright.sheet(10, 10, (u, v) => { const s = (u - 0.5) * w; return [s, lerp(y, y + h + w * 0.14, v), -0.5]; }, [0, 0, 1], { col: (p) => { const k = 0.82 + 0.3 * noise(p[1] * 0.7, p[2] * 0.6 + p[0] * 0.7) + (p[1] - y) * 0.04; return sunny ? [1.1 * k, 1.1 * k, 1.02 * k] : [0.95 * k, 0.95 * k, 0.95 * k]; } });
    at(iron, x, 0, z, ry).tint(DARK, 0.7); iron.box(0, y, -0.42, 0.11, h + 0.3, 0.12); iron.box(0, y + h * 0.62, -0.42, w, 0.09, 0.1); iron.tint(IRON, 0.7); for (let k = 1; k < 8; k++) iron.box((k / 8 - 0.5) * w, y, -0.44, 0.022, h + 0.3, 0.03); for (let k = 1; k < 11; k++) iron.box(0, y + k / 11 * h, -0.44, w, 0.022, 0.03);
  };
  for (const z of WIN) { window(-W, z, Math.PI / 2, 2.5, 1.3, 4.1, true); const wx = CX - W + 0.2; beams.push({ a: [wx, 5.0, CZ + z], b: [wx + 8.6, -0.6, CZ + z + 1.3], w0: 1.1, w1: 1.9, k: 0.85 }, { a: [wx, 4.0, CZ + z - 0.6], b: [wx + 6.6, -0.6, CZ + z + 0.5], w0: 0.5, w1: 0.9, k: 0.55 }); lamps.push({ x: wx + 1.2, y: 3.6, z: CZ + z, r: 7.5, k: 1.35, ch: 0 }, { x: wx + 5.6, y: 1.6, z: CZ + z + 1, r: 4.4, k: 0.85, ch: 0 }); pools.push({ x: wx + 5.4, y: 0.03, z: CZ + z + 0.9, s: 3.0, c: [1, 0.84, 0.56], a: 0.4 }); }
  window(W, -6.2, -Math.PI / 2, 1.7, 1.3, 2.1, false); lamps.push({ x: CX + W - 1, y: 2.4, z: CZ - 6.2, r: 4.5, k: 0.6, ch: 0 });
  // The door out: two leaves with iron bands, standing ajar on daylight.
  at(bright, 0, 0, -D - 0.5); bright.sheet(2, 4, (u, v) => [(u - 0.5) * 2.7, v * 4, 0], [0, 0, 1], { col: () => [1.2, 1.08, 0.86] });
  for (const s of [-1, 1]) { at(wood, s * 1.34, 0, -D + 0.02, s * 1.15); for (let k = 0; k < 4; k++) wood.tint(DARK, 0.95 + r() * 0.2).box(-s * (0.17 + k * 0.33), 0.02, 0, 0.32, 2.9 - Math.abs(k - 1) * 0.02, 0.09); at(iron, s * 1.34, 0, -D + 0.02, s * 1.15).tint(IRON); for (const y of [0.5, 1.5, 2.45]) iron.box(-s * 0.66, y, 0, 1.3, 0.1, 0.12); }
  lamps.push({ x: CX, y: 2.2, z: CZ - D + 0.8, r: 5, k: 1.1, ch: 0 }); pools.push({ x: CX, y: 0.035, z: CZ - D + 1.4, s: 2.2, c: [1, 0.86, 0.6], a: 0.35 });

  // ---------- roof ----------
  for (const s of [-1, 1]) for (let k = 0; k < 22; k++) { const a = k / 22, b = (k + 1) / 22, p = (t: number, z: number): P => [s * W * (1 - t), lerp(EAVE, RIDGE, t), z]; at(wood).tint(OAK, 0.52 + r() * 0.16); const u = r(); wood.face([p(a, -D), p(b, -D), p(b, D), p(a, D)], [-s * 0.36, -0.93, 0], [[u, 0], [u + 0.22, 0], [u + 0.22, 5], [u, 5]]); }
  const TR = [-D + 0.25, -5, 0, 5, D - 0.25];
  /** A square timber from a to b. */
  const beam = (a: P, b: P, w: number, h: number, c: RGB, k = 1) => { const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); wood.at(CX + (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, CZ + (a[2] + b[2]) / 2, Math.atan2(d[0], d[2]), -Math.asin(d[1] / L)).tint(c, k).box(0, -h / 2, 0, w, h, L); wood.at(); };
  const bow = (a: P, m: P, b: P, w: number, c: RGB) => { at(wood).tint(c); const pts: P[] = []; for (let k = 0; k <= 10; k++) { const t = k / 10, q = 1 - t; pts.push([0, 1, 2].map((i) => q * q * a[i] + 2 * q * t * m[i] + t * t * b[i]) as P); } wood.tube(pts, w, 6); };
  for (const z of TR) { beam([-W, EAVE - 0.1, z], [W, EAVE - 0.1, z], 0.34, 0.42, OAK, 0.85); for (const s of [-1, 1]) { beam([s * W, EAVE + 0.02, z], [0, RIDGE - 0.12, z], 0.26, 0.3, OAK, 0.7); bow([s * 5.6, EAVE - 0.3, z], [s * 5.0, RIDGE - 2.0, z], [0, RIDGE - 1.6, z], 0.15, OAK); } beam([0, EAVE, z], [0, RIDGE - 0.1, z], 0.26, 0.26, OAK, 0.8); }
  for (const [x, y] of [[0, RIDGE - 0.25], [5.5, 9.3], [-5.5, 9.3], [W - 0.15, EAVE], [-W + 0.15, EAVE]]) beam([x, y, -D], [x, y, D], 0.26, 0.28, OAK, 0.7);

  // ---------- posts and gallery ----------
  const IN = W - 3.2; // inner edge of the gallery
  const post = (x: number, z: number) => {
    at(wood, x, 0, z).tint(OAK, 1.02); wood.box(0, 0, 0, 0.92, 0.2, 0.92).box(0, 0.2, 0, 0.78, 0.14, 0.78); wood.lathe(0, 0, 0, [[0.36, 0.34], [0.39, 0.42], [0.35, 0.5], [0.35, 1.5], [0.4, 1.56], [0.4, 1.7], [0.29, 1.78], [0.27, DECK - 0.95], [0.34, DECK - 0.86], [0.36, DECK - 0.72], [0.36, DECK - 0.42], [0.42, DECK - 0.34], [0.42, DECK - 0.1], [0.27, DECK + 0.1], [0.25, EAVE - 0.9], [0.36, EAVE - 0.74], [0.38, EAVE - 0.4], [0.3, EAVE - 0.3]], 20);
    // Carved leaves on the lower drum and a knotted band above.
    for (let k = 0; k < 4; k++) { const f = k * Math.PI / 2 + Math.PI / 4; at(wood, x, 0, z, f).tint(PALE, 0.95); const leaf: P[] = [[0, 0.62, 0.36], [0.13, 0.86, 0.365], [0.09, 1.12, 0.365], [0, 1.4, 0.36], [-0.09, 1.12, 0.365], [-0.13, 0.86, 0.365], [0, 0.62, 0.36]]; wood.tube(leaf, 0.022, 4); wood.tube([[0, 0.6, 0.365], [0, 1.0, 0.38], [0, 1.36, 0.365]], 0.018, 4); }
    for (const y of [1.63, DECK - 0.57]) { const pts = (o: number): P[] => Array.from({ length: 49 }, (_, k) => { const f = k / 48 * Math.PI * 2; return [Math.sin(f) * 0.405, y + Math.sin(f * 8 + o) * 0.055, Math.cos(f) * 0.405]; }); at(wood, x, 0, z).tint(PALE); wood.tube(pts(0), 0.017, 4); wood.tube(pts(Math.PI), 0.017, 4); }
    solid(x, z, 0.5); for (const [dx, dz] of [[0, 1], [0, -1], [Math.sign(x), 0], [-Math.sign(x), 0]]) if (Math.abs(z + dz * 1.6) < D) { bow([x + dx * 0.2, DECK + 1.9, z + dz * 0.2], [x + dx * 0.35, EAVE - 0.5, z + dz * 0.35], [x + dx * 1.7, EAVE - 0.35, z + dz * 1.7], 0.11, OAK); if (dx !== -Math.sign(x) || dz) bow([x + dx * 0.25, DECK - 1.35, z + dz * 0.25], [x + dx * 0.35, DECK - 0.45, z + dz * 0.35], [x + dx * 1.25, DECK - 0.3, z + dz * 1.25], 0.1, OAK); }
  };
  const PZ = [-5, 0, 5]; for (const s of [-1, 1]) for (const z of PZ) post(s * IN, z);
  const rail = (a: P, b: P) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.3); beam([a[0], DECK + 1.06, a[2]], [b[0], DECK + 1.06, b[2]], 0.17, 0.11, PALE, 0.9); beam([a[0], DECK + 0.17, a[2]], [b[0], DECK + 0.17, b[2]], 0.13, 0.1, OAK, 0.9); beam([a[0], DECK - 0.2, a[2]], [b[0], DECK - 0.2, b[2]], 0.3, 0.56, OAK, 0.92);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; at(wood, lerp(a[0], b[0], t), DECK, lerp(a[2], b[2], t)).tint(PALE, 0.88 + r() * 0.14); wood.lathe(0, 0, 0, [[0.045, 0.2], [0.035, 0.28], [0.068, 0.42], [0.05, 0.6], [0.03, 0.72], [0.052, 0.82], [0.034, 0.9], [0.045, 1.02]], 7); } };
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) { const x = s * (IN + (k + 0.5) * 0.4); at(wood).tint(OAK, 0.6 + r() * 0.15); const u = r(); wood.face([[x - 0.2, DECK - 0.1, -D], [x + 0.2, DECK - 0.1, -D], [x + 0.2, DECK - 0.1, D], [x - 0.2, DECK - 0.1, D]], [0, -1, 0], [[u, 0], [u + 0.2, 0], [u + 0.2, 5], [u, 5]]); wood.face([[x - 0.2, DECK, -D], [x + 0.2, DECK, -D], [x + 0.2, DECK, D], [x - 0.2, DECK, D]], [0, 1, 0], [[u, 0], [u + 0.2, 0], [u + 0.2, 5], [u, 5]]); }
    for (let z = -D + 0.6; z < D; z += 1.25) beam([s * IN, DECK - 0.24, z], [s * W, DECK - 0.24, z], 0.16, 0.24, OAK, 0.7);
    rail([s * IN, 0, -D], [s * IN, 0, -5.3]); rail([s * IN, 0, -4.7], [s * IN, 0, -0.3]); rail([s * IN, 0, 0.3], [s * IN, 0, 4.7]); rail([s * IN, 0, 5.3], [s * IN, 0, 8.2]); rail([s * IN, 0, 8.2], [s * 6.3, 0, 8.2]); rail([s * 6.3, 0, 8.2], [s * 6.3, 0, D]); post(s * 6.3, 8.2);
    at(wood).tint(OAK, 0.6); { const x0 = s * 6.3, x1 = s * IN; wood.face([[x0, DECK - 0.1, 8.2], [x1, DECK - 0.1, 8.2], [x1, DECK - 0.1, D], [x0, DECK - 0.1, D]], [0, -1, 0], [[0, 0], [0.5, 0], [0.5, 0.4], [0, 0.4]]); }
    // Shields and a banner hung from the gallery.
    for (const z of [-2.5, 2.5]) { at(soft, s * (IN - 0.17), DECK - 0.5, z, -s * Math.PI / 2); const c = z > 0 ? hex('#2f5f8a') : RED; soft.sheet(8, 10, (u, v) => { const x = (u - 0.5) * 1.05; return [x, -v * (1.7 - Math.abs(x) * 0.5), 0.03 * Math.sin(u * 7) * v]; }, [0, 0, 1], { col: (_p, _n, u, v) => (Math.abs(u - 0.5) > 0.42 || v > 0.93 || (Math.abs(v - 0.42) < 0.2 && Math.abs(Math.abs(u - 0.5) * 1.3 + Math.abs(v - 0.42) - 0.2) < 0.045) ? hex('#dcb25e') : c) }); }
  }

  // ---------- the counter ----------
  const TOP = 1.12, path: [number, number][] = [[-5.2, 9.9], [-5.2, 6.6], [-3.2, 4.5], [3.2, 4.5], [5.2, 6.6], [5.2, 9.9]];
  for (let k = 0; k < path.length - 1; k++) {
    const [ax, az] = path[k], [bx, bz] = path[k + 1], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax) + Math.PI, mx = (ax + bx) / 2, mz = (az + bz) / 2, n = Math.max(2, Math.round(L / 0.8));
    at(wood, mx, 0, mz, ry).tint(OAK, 0.86); wood.box(0, 0, -0.18, L, TOP - 0.1, 0.36); wood.tint(DARK, 1.05).box(0, 0, 0.05, L + 0.1, 0.16, 0.16).box(0, TOP - 0.24, 0.05, L + 0.08, 0.14, 0.14); wood.tint(PALE, 1.12).box(0, TOP - 0.1, -0.14, L + 0.42, 0.1, 0.94);
    for (let q = 0; q < n; q++) { const x = ((q + 0.5) / n - 0.5) * L, w = L / n - 0.2; wood.tint(OAK, 0.6).box(x, 0.2, 0.006, w, 0.64, 0.02); const ring: P[] = [[x - w / 2 + 0.05, 0.24, 0.03], [x - w / 2 + 0.05, 0.6, 0.03]]; for (let e = 0; e <= 8; e++) { const f = Math.PI * (1 - e / 8); ring.push([x + Math.cos(f) * (w / 2 - 0.05), 0.6 + Math.sin(f) * 0.2, 0.03]); } ring.push([x + w / 2 - 0.05, 0.24, 0.03], [x - w / 2 + 0.05, 0.24, 0.03]); wood.tint(PALE).tube(ring, 0.024, 4); wood.tube([[x, 0.3, 0.03], [x + 0.08, 0.45, 0.04], [x, 0.64, 0.03], [x - 0.08, 0.45, 0.04], [x, 0.3, 0.03]], 0.018, 4); }
    for (let q = 0; q <= n; q++) { const x = (q / n - 0.5) * L; wood.tint(OAK, 1.08).box(x, 0.14, 0.03, 0.1, TOP - 0.36, 0.09); }
    for (let q = 0; q <= Math.ceil(L / 0.5); q++) { const t = q / Math.ceil(L / 0.5); solid(lerp(ax, bx, t), lerp(az, bz, t), 0.5); }
  }
  const paper = (x: number, y: number, z: number, ry: number, w = 0.3, h = 0.42, c = hex('#f0e2bf')) => { at(soft, x, y, z, ry).tint(c); soft.face([[-w / 2, 0, -h / 2], [w / 2, 0, -h / 2], [w / 2, 0, h / 2], [-w / 2, 0, h / 2]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); soft.tint(hex('#7a5a3a')); for (let k = 0; k < 6; k++) { const q = h / 2 - 0.07 - k * h * 0.12; soft.face([[-w * 0.36, 0.002, q], [w * (0.1 + 0.26 * r()), 0.002, q], [w * 0.3, 0.002, q - 0.012], [-w * 0.36, 0.002, q - 0.012]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); } };
  const books = (x: number, y: number, z: number, n: number, ry = 0) => { let h = y; for (let k = 0; k < n; k++) { const t = 0.05 + r() * 0.05, c = [hex('#7a3a30'), hex('#35566a'), hex('#5a6a3a'), hex('#8a6a3a'), hex('#4a3a5a')][Math.floor(r() * 5)]; at(soft, x, h, z, ry + (r() - 0.5) * 0.6).tint(c); soft.box(0, 0, 0, 0.3, t, 0.22); soft.tint(hex('#efe2c2')).box(0.012, 0.008, 0, 0.285, t - 0.016, 0.205); h += t; } };
  const candle = (x: number, y: number, z: number, h = 0.16) => { at(iron, x, y, z).tint(hex('#b98a42')).lathe(0, 0, 0, [[0.085, 0], [0.09, 0.015], [0.03, 0.03], [0.034, 0.05]], 10); at(soft, x, y, z).tint(hex('#f6ead0')).lathe(0, 0, 0, [[0.026, 0.04], [0.026, h], [0, h + 0.005]], 8); flames.push({ x: CX + x, y: y + h, z: CZ + z, h: 0.13, w: 0.05, warm: true }); halos.push({ x: CX + x, y: y + h + 0.06, z: CZ + z, s: 0.7, c: [1, 0.55, 0.2], a: 0.24 }); lamps.push({ x: CX + x, y: y + h + 0.25, z: CZ + z, r: 2.4, k: 1.0, ch: 1 }); };
  paper(-1.6, TOP + 0.006, 4.55, 0.2); paper(-1.2, TOP + 0.008, 4.7, -0.3); paper(1.4, TOP + 0.006, 4.6, 0.1, 0.5, 0.36); books(-2.6, TOP, 4.75, 4); books(2.7, TOP, 4.85, 3, 0.4); candle(-3.1, TOP, 4.9); candle(2.1, TOP, 4.8, 0.2); candle(4.6, TOP, 6.3, 0.13);
  at(iron, 0.7, TOP, 4.75).tint(hex('#c9974a')).lathe(0, 0, 0, [[0.075, 0], [0.08, 0.02], [0.074, 0.05], [0.05, 0.085], [0.012, 0.1], [0.016, 0.12], [0, 0.13]], 12);
  // A great ledger, open.
  at(soft, -0.35, TOP, 4.72).tint(hex('#5a2f26')).box(0, 0, 0, 0.84, 0.03, 0.56); for (const s of [-1, 1]) soft.tint(hex('#f3e6c6')).sheet(6, 1, (u, v) => [s * u * 0.4, 0.035 + 0.045 * Math.sin(u * 2.4 + 0.5), (v - 0.5) * 0.52], [0, 1, 0]);

  // ---------- the board ----------
  const BW = 8.6, BY = 2.05, BH = 4.7, bz = D - 0.16;
  at(wood, 0, 0, bz).tint(DARK, 0.9).box(0, BY - 0.2, 0.05, BW + 0.9, BH + 0.4, 0.2);
  for (const s of [-1, 1]) { at(wood, 0, 0, bz).tint(OAK, 0.95).box(s * (BW / 2 + 0.28), BY - 0.55, -0.12, 0.46, BH + 1.25, 0.3); const k: P[] = [], q: P[] = []; for (let e = 0; e <= 60; e++) { const y = BY - 0.2 + e / 60 * (BH + 0.3); k.push([s * (BW / 2 + 0.28) + Math.sin(e * 0.52) * 0.12, y, -0.29]); q.push([s * (BW / 2 + 0.28) - Math.sin(e * 0.52) * 0.12, y, -0.29]); } wood.tint(PALE).tube(k, 0.026, 4).tube(q, 0.026, 4); }
  at(wood, 0, 0, bz).tint(OAK, 1.0).box(0, BY + BH + 0.1, -0.12, BW + 1.2, 0.5, 0.32).box(0, BY - 0.42, -0.14, BW + 1.2, 0.26, 0.4);
  { const n = 26; at(wood, 0, 0, bz).tint(OAK, 0.92); wood.sheet(n, 1, (u, v) => { const x = (u - 0.5) * (BW + 0.9), t = Math.abs(u - 0.5) * 2; return [x, BY + BH + 0.58 + v * (0.12 + 1.05 * Math.pow(1 - t, 0.75)), -0.2]; }, [0, 0, -1], { uv: (_u, _v, p) => [p[1] * 0.25, p[0] * 0.25] }); const rim: P[] = []; for (let k = 0; k <= n; k++) { const t = Math.abs(k / n - 0.5) * 2; rim.push([(k / n - 0.5) * (BW + 0.9), BY + BH + 0.7 + 1.05 * Math.pow(1 - t, 0.75), -0.2]); } wood.tint(PALE).tube(rim, 0.07, 6);
    for (const s of [-1, 1]) { const sw: P[] = []; for (let k = 0; k <= 40; k++) { const t = k / 40, a = t * 11, q = 0.42 * (1 - t); sw.push([s * (1.25 + t * 0.1 + Math.cos(a) * q), BY + BH + 1.0 + Math.sin(a) * q * 0.75, -0.24]); } wood.tube(sw, 0.03, 4); wood.tube([[s * 1.7, BY + BH + 0.95, -0.24], [s * 2.5, BY + BH + 0.98, -0.24], [s * 3.3, BY + BH + 0.8, -0.24], [s * 4.1, BY + BH + 0.78, -0.24]], 0.035, 4); }
    // The mark of the climbers: the spire's crystal.
    at(bright, 0, BY + BH + 1.12, bz - 0.27).flat([[0, 0.44, 0], [0.2, 0, 0], [0, -0.44, 0], [-0.2, 0, 0]], [0, 0, -1], undefined, [0.62, 1.05, 1.15]); at(wood, 0, BY + BH + 1.12, bz - 0.27).tint(PALE).tube([[0, 0.52, 0], [0.26, 0, 0], [0, -0.52, 0], [-0.26, 0, 0], [0, 0.52, 0]], 0.03, 4); }
  for (const s of [-1, 1]) { lamps.push({ x: CX + s * 2.6, y: 5, z: CZ + D - 2.6, r: 5.6, k: 1.35, ch: 1 }); }

  // ---------- light: wall lamps and rings of candles ----------
  const sconce = (x: number, y: number, z: number, ry: number) => { const X = Math.sin(ry) * 0.3, Z = Math.cos(ry) * 0.3; at(iron, x, y, z, ry).tint(IRON).box(0, -0.2, 0.03, 0.14, 0.36, 0.05).tube([[0, -0.1, 0.05], [0, -0.17, 0.2], [0, -0.04, 0.3]], 0.02, 5).tint(hex('#b98a42')).lathe(0, 0, 0.3, [[0.02, -0.06], [0.11, 0], [0.12, 0.03]], 10); at(soft, x, y, z, ry).tint(hex('#f6ead0')).lathe(0, 0, 0.3, [[0.04, 0], [0.04, 0.17], [0, 0.18]], 8);
    flames.push({ x: CX + x + X, y: y + 0.17, z: CZ + z + Z, h: 0.24, w: 0.09, warm: true }); halos.push({ x: CX + x + X, y: y + 0.27, z: CZ + z + Z, s: 1.6, c: [1, 0.55, 0.2], a: 0.38 }); lamps.push({ x: CX + x + X * 2.6, y: y + 0.3, z: CZ + z + Z * 2.6, r: 5.2, k: 1.7, ch: 1 }); };
  for (const z of [-7.4, -2, 3, 7.6]) sconce(-W, 2.6, z, Math.PI / 2); for (const z of [-8.6, -3.6, 4.2, 7.6]) sconce(W, 2.6, z, -Math.PI / 2); for (const s of [-1, 1]) { sconce(s * 6.6, 2.7, D, Math.PI); sconce(s * 2.7, 2.8, -D, 0); }
  const ring = (z: number, y: number, q: number, n: number) => { at(iron, 0, y, z).tint(IRON, 1.2); const c = (rr: number, yy: number): P[] => Array.from({ length: 33 }, (_, k) => [Math.sin(k / 32 * 6.2832) * rr, yy, Math.cos(k / 32 * 6.2832) * rr]); iron.tube(c(q, 0), 0.05, 6).tube(c(q, 0.12), 0.03, 5).tube(c(q * 0.45, 0.05), 0.03, 5); for (let k = 0; k < 4; k++) { const f = k * Math.PI / 2 + 0.4; iron.tube([[Math.sin(f) * q, 0.1, Math.cos(f) * q], [0, 1.5, 0]], 0.014, 4); iron.tube([[Math.sin(f) * q, 0.03, Math.cos(f) * q], [0, 0.05, 0]], 0.025, 4); } iron.tube([[0, 1.5, 0], [0, RIDGE - y - 0.3, 0]], 0.022, 5);
    for (let k = 0; k < n; k++) { const f = k / n * 6.2832, x = Math.sin(f) * q, zz = Math.cos(f) * q; at(iron, x, y, z + zz).tint(hex('#b98a42')).lathe(0, 0, 0, [[0.03, 0.05], [0.09, 0.12], [0.095, 0.15]], 9); at(soft, x, y, z + zz).tint(hex('#f6ead0')).lathe(0, 0, 0, [[0.036, 0.13], [0.036, 0.36], [0, 0.37]], 7); flames.push({ x: CX + x, y: y + 0.36, z: CZ + z + zz, h: 0.2, w: 0.075, warm: true }); halos.push({ x: CX + x, y: y + 0.45, z: CZ + z + zz, s: 1.0, c: [1, 0.58, 0.22], a: 0.3 }); }
    lamps.push({ x: CX, y: y + 0.7, z: CZ + z, r: 8.5, k: 1.35, ch: 1 }, { x: CX, y: y - 1, z: CZ + z, r: 7, k: 0.8, ch: 1 }); };
  ring(-4.2, 4.7, 1.25, 10); ring(2.0, 4.9, 1.05, 8);

  // ---------- hearth ----------
  { const x = W - 0.55, z = 0.6; at(wall, x, 0, z).tint(hex('#b7a083')).box(0.1, 0, -1.35, 1.1, 2.3, 0.7).box(0.1, 0, 1.35, 1.1, 2.3, 0.7).box(0.1, 2.05, 0, 1.25, 0.5, 3.5).box(0.25, 2.55, 0, 0.8, DECK - 2.65, 2.5); wall.tint(hex('#4a4038')).box(0.42, 0, 0, 0.1, 2.1, 2.0); at(wall, x, 0, z).tint(hex('#8f7c66')).box(-0.3, 0, 0, 1.7, 0.12, 3.6);
    at(wood, x - 0.35, 0.16, z).tint(hex('#4a3020')); wood.beam([0.2, 0.1, -0.6], [0.25, 0.12, 0.6], 0.09, 7).beam([0.45, 0.1, -0.55], [0.4, 0.12, 0.6], 0.09, 7).beam([0.3, 0.26, -0.5], [0.35, 0.24, 0.5], 0.08, 7);
    for (const [q, h] of [[-0.35, 0.75], [0, 1.05], [0.36, 0.8]]) flames.push({ x: CX + x - 0.02, y: 0.36, z: CZ + z + q, h, w: h * 0.5, warm: true }); halos.push({ x: CX + x - 0.3, y: 0.8, z: CZ + z, s: 4, c: [1, 0.46, 0.14], a: 0.42 }); lamps.push({ x: CX + x - 1.1, y: 1.0, z: CZ + z, r: 6.5, k: 2.4, ch: 1 }); pools.push({ x: CX + x - 1.8, y: 0.03, z: CZ + z, s: 2.6, c: [1, 0.5, 0.18], a: 0.45 });
    for (const q of [-1.5, -0.5, 0.5, 1.5]) solid(x - 0.1, z + q, 0.9); candle(x - 0.35, 2.55, z - 1.3, 0.2); candle(x - 0.35, 2.55, z + 1.2, 0.15);
    // A shield over the mantel.
    at(soft, x - 0.24, 3.05, z, -Math.PI / 2).sheet(12, 10, (u, v) => { const t = v, w = 0.42 * Math.pow(1 - t, 0.45); return [(u - 0.5) * 2 * w, 0.3 - t * 0.85, 0.06 - Math.pow(u - 0.5, 2) * 0.25]; }, [0, 0, 1], { col: (_p, _n, u, v) => (Math.abs(u - 0.5) > 0.41 || v < 0.06 ? hex('#d0a24c') : (u < 0.5) === (v < 0.45) ? hex('#2f5f8a') : hex('#d8d2c4')) }); }

  // ---------- tables, shelves and what lies about ----------
  const table = (x: number, z: number, ry: number, L: number) => { at(wood, x, 0, z, ry); for (let k = 0; k < 4; k++) wood.tint(PALE, 0.8 + r() * 0.16).box((k - 1.5) * 0.235, 0.74, 0, 0.23, 0.07, L); for (const s of [-1, 1]) { wood.tint(OAK, 0.8).box(0, 0, s * (L / 2 - 0.35), 0.72, 0.1, 0.12).box(0, 0.64, s * (L / 2 - 0.35), 0.8, 0.1, 0.12).box(0, 0.1, s * (L / 2 - 0.35), 0.2, 0.56, 0.1); wood.tint(OAK, 0.95).box(s * 0.92, 0.42, 0, 0.34, 0.06, L * 0.92); for (const e of [-1, 1]) wood.box(s * 0.92, 0, e * L * 0.36, 0.28, 0.42, 0.08); } wood.tint(OAK, 0.7).box(0, 0.3, 0, 0.08, 0.1, L - 0.8);
    const c = Math.cos(ry), s = Math.sin(ry); for (let q = -Math.ceil(L / 1.2) / 2; q <= Math.ceil(L / 1.2) / 2; q++) solid(x + s * q * 1.0, z + c * q * 1.0, 0.85); return (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const mug = (x: number, y: number, z: number) => { at(wood, x, y, z, r() * 6).tint(OAK, 1.1).lathe(0, 0, 0, [[0.055, 0], [0.06, 0.06], [0.055, 0.15], [0.047, 0.15], [0.045, 0.1], [0, 0.1]], 10); wood.tube([[0.055, 0.03, 0], [0.11, 0.05, 0], [0.11, 0.1, 0], [0.055, 0.125, 0]], 0.011, 4); at(iron, x, y, z).tint(IRON).lathe(0, 0, 0, [[0.062, 0.03], [0.062, 0.045]], 10).lathe(0, 0, 0, [[0.06, 0.11], [0.06, 0.125]], 10); };
  { const a = table(-8.4, -6.6, 0, 3.2), b = table(-8.4, -2.2, 0, 3.0), c = table(7.9, -7.0, 0.1, 2.8);
    for (const [f, n] of [[a, 3], [b, 2], [c, 3]] as const) { for (let k = 0; k < n; k++) { const [x, z] = f(r() * 0.5 - 0.25, (k + 0.5) / n * 2.4 - 1.2); mug(x, 0.81, z); } const [x, z] = f(0.05, 0.2); candle(x, 0.81, z, 0.17); const [px, pz] = f(-0.18, -0.55); paper(px, 0.816, pz, 0.5); paper(...([f(0.2, 0.7)[0], 0.818, f(0.2, 0.7)[1]] as P), -0.4, 0.6, 0.45, hex('#e2cb94')); } const [bx, bz2] = b(0.2, -0.9); books(bx, 0.81, bz2, 3); }
  const shelf = (x: number, z: number, ry: number, w: number) => { at(wood, x, 0, z, ry).tint(DARK, 1.05); for (const s of [-1, 1]) wood.box(s * w / 2, 0, 0.2, 0.08, 2.5, 0.4); for (let k = 0; k < 5; k++) wood.box(0, 0.08 + k * 0.58, 0.2, w, 0.05, 0.4); wood.tint(DARK, 0.6).box(0, 0, 0.02, w, 2.5, 0.03).tint(OAK, 0.9).box(0, 2.5, 0.2, w + 0.2, 0.1, 0.48);
    for (let k = 0; k < 4; k++) { let q = -w / 2 + 0.1; while (q < w / 2 - 0.15) { if (r() < 0.16) { q += 0.2; continue; } const t = 0.045 + r() * 0.05, h = 0.3 + r() * 0.16; at(soft, x, 0, z, ry).tint([hex('#7a3a30'), hex('#35566a'), hex('#5a6a3a'), hex('#9a7a42'), hex('#4a3a5a'), hex('#6a4a34')][Math.floor(r() * 6)]); soft.box(q + t / 2, 0.13 + k * 0.58, 0.2, t, h, 0.26); q += t + 0.006; } } solid(x + Math.sin(ry) * 0.2 - 0.5 * Math.cos(ry), z + Math.cos(ry) * 0.2, 0.55); solid(x + Math.sin(ry) * 0.2 + 0.5 * Math.cos(ry), z + Math.cos(ry) * 0.2, 0.55); };
  shelf(W - 0.05, -2.7, -Math.PI / 2, 1.9); shelf(W - 0.05, 5.6, -Math.PI / 2, 2.2); shelf(-7.4, D - 0.05, Math.PI, 2.2); shelf(7.4, D - 0.05, Math.PI, 2.2);
  const barrel = (x: number, z: number, s = 1) => { at(wood, x, 0, z, r() * 6, 0, 0, s).tint(OAK, 0.85).lathe(0, 0, 0, [[0.29, 0], [0.37, 0.3], [0.385, 0.48], [0.37, 0.66], [0.29, 0.95], [0.26, 0.95], [0.26, 0.9], [0, 0.9]], 14); at(iron, x, 0, z, 0, 0, 0, s).tint(IRON); for (const [y, q] of [[0.14, 0.345], [0.3, 0.38], [0.66, 0.38], [0.82, 0.34]]) iron.lathe(0, 0, 0, [[q, y], [q, y + 0.05]], 14); solid(x, z, 0.42 * s); };
  barrel(-10.2, 9.1); barrel(-9.4, 9.3, 0.9); barrel(4.2, -9.2); barrel(10.2, 9.2, 0.95);
  // Swords in a rack, ropes and a pack by the door.
  { at(wood, -4.4, 0, -D + 0.3).tint(OAK, 0.9).box(0, 0, 0, 1.9, 0.12, 0.4).box(0, 0.95, -0.1, 1.9, 0.09, 0.12); for (const s of [-1, 1]) wood.box(s * 0.9, 0, -0.1, 0.1, 1.2, 0.12); for (let k = 0; k < 5; k++) { const x = -4.4 + (k - 2) * 0.33; at(iron, x, 0.12, -D + 0.42, 0, -0.16).tint(hex('#b9c2cc')).box(0, 0, 0, 0.05, 0.86, 0.018).tint(hex('#b98a42')).box(0, 0.86, 0, 0.22, 0.035, 0.05); at(wood, x, 0.12, -D + 0.42, 0, -0.16).tint(DARK).box(0, 0.895, 0, 0.035, 0.18, 0.035); } for (const q of [-0.7, 0, 0.7]) solid(-4.4 + q, -D + 0.3, 0.42); }
  { const pot = (x: number, y: number, z: number, s: number) => { at(wall, x, y, z, 0, 0, 0, s).tint(hex('#b5694a')).lathe(0, 0, 0, [[0.16, 0], [0.24, 0.3], [0.26, 0.34], [0.22, 0.34], [0, 0.3]], 12); for (let k = 0; k < 46; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.42, h = 0.4 + r() * 0.55, L = 0.14 + r() * 0.1; at(soft, x + Math.sin(a) * q * s, y + h * s, z + Math.cos(a) * q * s, a, 0.5 + r() * 0.8, 0, s).tint(k % 7 ? [0.24 + r() * 0.1, 0.42 + r() * 0.16, 0.16] : hex('#d8604a')); soft.sheet(1, 2, (u, v) => [(u - 0.5) * L * Math.sin(Math.min(1, v + 0.25) * 2.6), 0.05 * v, v * L * 1.4], [0, 1, 0], { both: true }); } };
    pot(-4.75, TOP, 6.9, 0.9); pot(-10.2, 0, -9.2, 1.5); pot(10.1, 0, -4.6, 1.4); solid(-10.2, -9.2, 0.5); solid(10.1, -4.6, 0.45); }

  // ---------- shading ----------
  const tone = (low: number) => (p: P, n: P, c: RGB): RGB => {
    const x = p[0] - CX, y = p[1], z = p[2] - CZ, wallD = Math.min(W - Math.abs(x), D - Math.abs(z)), under = Math.abs(x) > IN && y < DECK - 0.05 ? 0.8 : 1; let s = 0.84 + 0.26 * noise(p[0] * 0.8, y * 0.9, p[2] * 0.8);
    s *= under * lerp(low, 1, smooth(0, 1.4, y + (n[1] > 0.7 ? smooth(0, 1.6, wallD) * 1.4 : 0.35))); if (y > EAVE - 0.4) s *= lerp(1, 0.62, smooth(EAVE - 0.4, RIDGE, y)); if (n[1] < -0.5) s *= 0.86; return [c[0] * s, c[1] * s, c[2] * s];
  };
  for (const g of [wood, floor, wall, iron]) g.shade(tone(0.66)); soft.shade(tone(0.8));

  // ---------- materials and meshes ----------
  const own = (s: Surf) => { bag.add(s.map); bag.add(s.bump); return s; }, tWood = own(woodTex(scene)), tWall = own(ashlarTex(scene)), data = bag.add(dataTex(scene));
  const mat = (name: string, o: ToonOpts, s: Surf | null, gloss: number) => { const m = bag.add(toon(scene, 'hl' + name, '#ffffff', { ...o, map: s?.map, bump: s?.bump })), l = new LampPlugin(m, mood, env); l.gloss = gloss; return m; };
  const all: Mesh[] = [], put = (g: Geo, name: string, m: Material, o: { cast?: boolean; receive?: boolean } = {}) => { const q = bag.still(bake(g, 'hl' + name, m, scene, lamps), o); all.push(q); return q; };
  put(wood, 'Wood', mat('Wood', { rough: 0.58, rim: 0.16 }, tWood, 0.5)); put(floor, 'Boards', mat('Boards', { rough: 0.42, rim: 0 }, tWood, 0.9)); put(wall, 'Wall', mat('Wall', { rough: 0.9, rim: 0.08 }, tWall, 0.1));
  put(iron, 'Metal', mat('Metal', { rough: 0.38, metal: 0.6, rim: 0.3 }, null, 1)); const mSoft = mat('Cloth', { rough: 0.9, rim: 0.1 }, null, 0); mSoft.backFaceCulling = false; put(soft, 'Soft', mSoft);
  const mLit = bag.add(glow(scene, 'hlLit', '#ffffff')); all.push(bag.still(bright.build('hlBright', mLit, scene), { receive: false }));
  // The face of the board is painted: the floor's map in the middle, notices on both sides.
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1120; paintBoard(cv, r);
  const tBoard = bag.add(new DynamicTexture('hlBoard', cv, scene, true, Texture.TRILINEAR_SAMPLINGMODE)); tBoard.update(true); tBoard.anisotropicFilteringLevel = 8;
  { const g = new Geo(); at(g, 0, 0, bz - 0.055); g.sheet(16, 9, (u, v) => [(u - 0.5) * BW, BY + v * BH, 0], [0, 0, -1], { uv: (u, v) => [u, v] }); const m = bag.add(toon(scene, 'hlPaper', '#ffffff', { map: tBoard, rough: 0.92, rim: 0 })); new LampPlugin(m, mood, env); put(g, 'Board', m); }

  const rv = document.createElement('canvas'); rv.width = 512; rv.height = 1508; paintRug(rv, r); const tRug = bag.add(new DynamicTexture('hlRug', rv, scene, true, Texture.TRILINEAR_SAMPLINGMODE)); tRug.update(true); tRug.anisotropicFilteringLevel = 8;
  { const m = bag.add(toon(scene, 'hlRugM', '#ffffff', { map: tRug, rough: 0.95, rim: 0 })); new LampPlugin(m, mood, env); put(rug, 'Rug', m); }

  const N0 = scene.meshes.length, fire = new Flames(bag, mood, data, flames), halo = new Glows(bag, mood, 'hlHalo', 'up', halos), pool = new Glows(bag, mood, 'hlPool', 'floor', pools), shafts = new Shafts(bag, 'hlShaft', beams, C(1, 0.9, 0.7)); shafts.amount = 0.9;
  const dust = new Motes(bag, 'hlDust', { n: 170, box: new Vector3(18, 6, 18), y0: 0, size: 0.018, fall: -0.06, color: C(1, 0.84, 0.55), add: true, twinkle: 0.6 }); dust.amount = 0.7;
  const mine = [...all, ...scene.meshes.slice(N0)], moving = [halo, pool, shafts, dust]; await bag.ready([tWood.map, tWall.map, tBoard, tRug]);
  // Walls guide the camera of a conversation; nobody can walk through them anyway.
  for (let z = -D; z <= D; z += 1.5) { solid(-W - 0.9, z, 1); solid(W + 0.9, z, 1); } for (let x = -W; x <= W; x += 1.5) { solid(x, D + 0.9, 1); if (Math.abs(x) > 1.6) solid(x, -D - 0.9, 1); }

  // ---------- the mood of the place ----------
  const dir = new Vector3(0.74, -0.62, 0.2).normalize(), sunC = C(1, 0.93, 0.78), fillC = C(0.86, 0.9, 1), low = C(0.34, 0.29, 0.26), fog = C(0.34, 0.31, 0.29), LK = toonLook as Record<string, any>;
  const indoors = () => {
    sun.direction.copyFrom(dir); sun.diffuse.copyFrom(sunC); sun.intensity = 0.62; fill.diffuse.copyFrom(fillC); fill.groundColor.copyFrom(low); fill.intensity = 0.3;
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor.copyFrom(fog); scene.fogDensity = 0.011; scene.clearColor.set(fog.r, fog.g, fog.b, 1);
    toonLook.shadow.set(0.52, 0.52, 0.56); toonLook.ground.set(0.36, 0.3, 0.26); toonLook.rim.set(1, 0.88, 0.68); toonLook.sky.set(0.56, 0.58, 0.6); toonLook.horizon.set(0.8, 0.7, 0.56); toonLook.mist.set(0.72, 0.66, 0.56); toonLook.mistDensity = 0.004; toonLook.mistFalloff = 0.3;
  };
  let back: (() => void) | null = null;
  const remember = () => {
    const d = sun.direction.clone(), s = sun.diffuse.clone(), i = sun.intensity, a = fill.diffuse.clone(), b = fill.groundColor.clone(), f = fill.intensity, m = scene.fogMode, g = scene.fogColor.clone(), e = scene.fogDensity, c = scene.clearColor.clone(), look = Object.entries(LK).map(([k, v]) => [k, v instanceof Color3 ? v.clone() : v] as const);
    back = () => { sun.direction.copyFrom(d); sun.diffuse.copyFrom(s); sun.intensity = i; fill.diffuse.copyFrom(a); fill.groundColor.copyFrom(b); fill.intensity = f; scene.fogMode = m; scene.fogColor.copyFrom(g); scene.fogDensity = e; scene.clearColor.copyFrom(c); for (const [k, v] of look) { if (v instanceof Color3) LK[k].copyFrom(v); else LK[k] = v; } };
  };
  const show = (on: boolean) => { for (const m of mine) m.setEnabled(on); }; show(false);
  return {
    colliders,
    setInside(on) { if (on === !!back) return; show(on); if (on) { remember(); indoors(); } else { back!(); back = null; } },
    update(_dt, time) { if (!back) return; indoors(); mood.time = time; const cam = scene.activeCamera; if (!cam) return; bindFx(bag, time, cam.globalPosition); fire.update(); for (const f of moving) f.update(); },
    dispose() { if (back) { back(); back = null; } bag.dispose(); },
  };
}

/** The painted face of the great board. */
function paintBoard(cv: HTMLCanvasElement, r: () => number): void {
  const c = cv.getContext('2d')!, W = cv.width, H = cv.height, F = '"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif';
  c.fillStyle = '#6b4a2c'; c.fillRect(0, 0, W, H); for (let k = 0; k < 900; k++) { c.fillStyle = r() < 0.5 ? 'rgba(40,22,8,.12)' : 'rgba(220,170,110,.09)'; c.beginPath(); c.arc(r() * W, r() * H, 2 + r() * 7, 0, 7); c.fill(); }
  const map = document.createElement('canvas'); map.width = 1000; map.height = 760; drawJobMap(map, 1, JOBS.filter((j) => j.floor === 1).map((j) => ({ ...j.at, color: '#b8322a' })), 1.15);
  const shade = (x: number, y: number, w: number, h: number) => { c.fillStyle = 'rgba(20,10,4,.4)'; c.fillRect(x + 7, y + 9, w, h); };
  shade(524, 190, 1000, 760); c.drawImage(map, 524, 190); c.fillStyle = '#2f1d10'; c.fillRect(640, 44, 768, 104); c.strokeStyle = '#d0a24c'; c.lineWidth = 6; c.strokeRect(652, 56, 744, 80); c.fillStyle = '#f0cf8a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 66px ${F}`; c.fillText('Work for Climbers', 1024, 99);
  const note = (j: { title: string; from: string; text: string }, x: number, y: number, w: number, h: number) => {
    c.save(); c.translate(x + w / 2, y + h / 2); c.rotate((r() - 0.5) * 0.07); c.translate(-w / 2, -h / 2); shade(0, 0, w, h); c.fillStyle = ['#f3e4bd', '#ecd9ac', '#f6ebce'][Math.floor(r() * 3)]; c.fillRect(0, 0, w, h); c.fillStyle = '#4a2c14'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = `600 30px ${F}`;
    let px = 30; for (; c.measureText(j.title).width > w - 30 && px > 16; px--) c.font = `600 ${px}px ${F}`; c.fillText(j.title, 16, 48); c.font = `500 20px ${F}`; c.fillStyle = '#6a4826'; let line = '', y0 = 82; for (const q of j.text.split(' ')) { if (c.measureText(line + q).width > w - 32) { c.fillText(line, 16, y0); line = ''; y0 += 25; if (y0 > h - 34) break; } line += q + ' '; } if (y0 <= h - 34) c.fillText(line, 16, y0); c.fillStyle = '#8f3a30'; c.fillText(j.from, 16, h - 16);
    c.fillStyle = '#b8322a'; c.beginPath(); c.arc(w / 2, 12, 9, 0, 7); c.fill(); c.fillStyle = 'rgba(255,220,200,.8)'; c.beginPath(); c.arc(w / 2 - 3, 9, 3, 0, 7); c.fill(); c.restore();
  };
  JOBS.slice(0, 12).forEach((j, k) => { const side = k % 4, col = side % 2, row = Math.floor(k / 4), x = side < 2 ? 34 + col * 238 : 1552 + col * 238; note(j, x, 60 + row * 346, 218, 300); });
}

/** A long woven runner: a bordered field with stepped diamonds, and the thread of the weave over it. */
function paintRug(cv: HTMLCanvasElement, r: () => number): void {
  const c = cv.getContext('2d')!, W = cv.width, H = cv.height, S = 8, red = '#6e2a26', wine = '#54201f', blue = '#2b4650', gold = '#b08c50', sand = '#cdb68a';
  const box = (q: number, col: string) => { c.fillStyle = col; c.fillRect(q, q, W - q * 2, H - q * 2); };
  box(0, sand); box(14, blue); box(70, gold); box(78, wine); box(90, red);
  // Border: small stepped lozenges, all the way round.
  const step = (x: number, y: number, n: number, col: string, k = 1) => { c.fillStyle = col; for (let i = -n; i <= n; i++) { const w = (n - Math.abs(i)) * S * k + S / 2; c.fillRect(x - w, y + i * S - S / 2, w * 2, S); } };
  for (let y = 42; y < H - 20; y += 57) for (const x of [42, W - 42]) { step(x, y, 2, gold); step(x, y, 1, red); } for (let x = 99; x < W - 80; x += 52.3) for (const y of [42, H - 42]) { step(x, y, 2, gold); step(x, y, 1, red); }
  for (let k = 0; k < 5; k++) { const y = H * (k + 0.5) / 5; step(W / 2, y, 16, gold); step(W / 2, y, 14, blue); step(W / 2, y, 10, sand); step(W / 2, y, 8, wine); step(W / 2, y, 4, gold); step(W / 2, y, 2, blue); if (k) for (const s of [-1, 1]) { const q = H * k / 5; step(W / 2 + s * 118, q, 5, gold); step(W / 2 + s * 118, q, 3, blue); } }
  for (let y = 0; y < H; y += 3) { c.fillStyle = `rgba(${r() < 0.5 ? '20,8,6' : '255,230,190'},${0.05 + r() * 0.07})`; c.fillRect(0, y, W, 2); } for (let k = 0; k < 5000; k++) { c.fillStyle = r() < 0.6 ? 'rgba(20,10,8,.12)' : 'rgba(255,235,200,.1)'; c.fillRect(r() * W, r() * H, 2, 5); }
}
