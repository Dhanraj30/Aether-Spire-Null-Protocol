import { type BaseTexture, Color3, Mesh, type StandardMaterial, VertexData } from '@babylonjs/core';
import type { Circle } from '../core/types';
import type { Stage } from '../render/stage';
import { noiseTexture, toonLook } from '../render/toon';
import { bindFx, Shafts } from './flame';
import { type Batch, Kit, type Spot } from './forest-kit';
import { forestMat, ForestTex, type Shared } from './forest-mat';
import { grab, wayOf } from './forest-way';
import { GroundMist } from './floor22-wind';
import { Bag, clamp, lerp, noise, norm, rng, smooth } from './floor22geo';

/**
 * An old-growth forest along a path: thick mossy trunks, boulders, undergrowth, a fallen tree overhead, roots across the way.
 * Give it a line of points and the height of the ground; it lays its own forest floor over yours, returns circles to walk
 * around, and streams everything in when the camera comes near. Nothing here adds a light: see light().
 */
export interface ForestPathOpts {
  stage: Stage; path: [x: number, z: number][]; height(x: number, z: number): number; seed?: number;
  /** Half width of the trodden way, metres. */ half?: number;
  /** How far the forest reaches to each side, metres. */ depth?: number;
  /** Fallen trees: s = metres along the path; over: true spans the path, false lies beside it. */ logs?: { s: number; over: boolean; /** Over the path: height of its middle, metres. */ y?: number; tilt?: number }[];
  /** Places to keep free: houses, camps, spawn points, enemies' ground. */ avoid?: Circle[];
  /** A thinner belt of trees behind that, metres: hides the land beyond. */ back?: number;
  /** Trees close the far end. */ close?: boolean;
  /** Load only while this is true for the camera, in addition to reach. */ when?(cam: { x: number; z: number }): boolean;
  /** Called once if the files cannot be had after three tries: put something simple at these places, the colliders are there. */ instead?(at: ReadonlyMap<string, Spot[]>): void;
  /** Load at once instead of when the camera is within this many metres. */ reach?: number;
}
export interface ForestPath {
  /** Obstacles, known at once. */ colliders: Circle[];
  /** True when all is loaded and shown. */ readonly ready: boolean;
  /** Metres from the path's middle line, and metres along it. */ way(x: number, z: number): { d: number; s: number };
  /** The files could not be loaded; the simple forest stands instead. */ readonly failed: boolean;
  /** 0 outside .. 1 well inside the forest, 20 m along the way. */ inside(x: number, z: number): number;
  /** Every frame, before light(). */ update(dt: number, time: number, cam: { x: number; y: number; z: number }): void;
  /** Lays the forest's light over the values the floor has just set. Call it every frame after the floor's own light code. */ light(k?: number): void;
  /** What is switched on now, for tests. */ stats(): { batches: number; on: number; tris: number };
  dispose(): void;
}
/** Which level is shown up to which distance (metres from the patch's edge), and where the patch is switched off. */
const RANGE: Record<string, [l0: number, l1: number, far: number]> = { tree: [2, 22, 130], crown: [2, 16, 130], young: [4, 20, 80], youngcrown: [4, 20, 80], rock: [6, 22, 80], tanrock: [8, 24, 80], log: [8, 26, 90], logivy: [12, 200, 60], roots: [3, 12, 30], broadleaf: [3, 14, 46], cover: [1, 9, 46], fern: [2, 11, 46], shrub: [2, 11, 46], grass: [2, 10, 28], litter: [2, 10, 28], twigs: [6, 100, 18] };
const kind = (n: string) => n.replace(/\d$/, ''), SHADOW = 24, CELL = 20, TAU = Math.PI * 2;
const tick = () => new Promise<void>((d) => setTimeout(d, 0));

export function buildForestPath(o: ForestPathOpts): ForestPath {
  const { stage } = o, { scene } = stage, bag = new Bag(stage), nz = noiseTexture(scene), r = rng(o.seed ?? 4711), half = o.half ?? 1.25, depth = o.depth ?? 15, gy = o.height, colliders: Circle[] = [], avoid = o.avoid ?? [];
  const W = wayOf(o.path), { line, len: LEN, at: way, along } = W;
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const l of line) { bx0 = Math.min(bx0, l.x); bx1 = Math.max(bx1, l.x); bz0 = Math.min(bz0, l.z); bz1 = Math.max(bz1, l.z); }
  const away = (x: number, z: number, q: number) => avoid.every((a) => Math.hypot(a.x - x, a.z - z) > a.r + q);

  // ---------- what stands where. Big things now, for the colliders; small ones when the forest loads ----------
  const spots = new Map<string, Spot[]>(), put = (n: string, s: Spot) => { const l = spots.get(n); if (l) l.push(s); else spots.set(n, [s]); }, taken: Circle[] = [], free = (x: number, z: number, q: number) => away(x, z, q) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + q);
  const solid = (x: number, z: number, q: number) => colliders.push({ x, z, r: q }), shade = (v: number, w = 0.1): [number, number, number] => { const a = v * (0.9 + r() * 0.2); return [a * (1 + r() * w), a, a * (1 - r() * w)]; };
  /** Trees that hold the high end of a fallen one. */ const props: [number, number][] = [];
  // Fallen trees first: others keep clear of them.
  for (const l of o.logs ?? [{ s: LEN * 0.42, over: true }]) {
    if (l.over) { const [x, z, yaw] = along(l.s, 0.4), ry = yaw + 0.42, tilt = l.tilt ?? 0.215, y = gy(x, z) + (l.y ?? 3.55); put('log', { x, y, z, s: 1.18, ry, tz: tilt, moss: 0.9 }); put('logivy', { x, y, z, s: 1.18, ry, tz: tilt }); for (const e of [-1, 1]) { const q = e * 5.6, X = x + Math.cos(ry) * q, Z = z - Math.sin(ry) * q; taken.push({ x: X, z: Z, r: 1.4 }); if (e < 0) rockAt(X - 0.3, Z, 1.15, 0, 0.5); else props.push([X + Math.sin(ry) * 1.25, Z + Math.cos(ry) * 1.25]); } }
    else { const e = r() < 0.5 ? -1 : 1, [x, z, yaw] = along(l.s, e * (half + 2.6)), ry = yaw + Math.PI / 2 + (r() - 0.5) * 0.5, c = Math.cos(ry), s = Math.sin(ry), h = (q: number) => gy(x + c * q, z - s * q), tz = Math.atan2(h(4) - h(-4), 8); put('log', { x, y: gy(x, z) + 0.26, z, s: 0.95, ry, tz, moss: 0.7 }); for (let q = -4.6; q <= 4.7; q += 0.92) { solid(x + c * q, z - s * q, 0.62); taken.push({ x: x + c * q, z: z - s * q, r: 0.6 }); } }
  }
  function rockAt(x: number, z: number, s: number, k: number, moss: number) { const n = k < 3 ? 'rock' + k : 'tanrock', w = [1.3, 1.15, 0.85, 1.4][k]; put(n, { x, y: gy(x, z) - 0.10 * s, z, s, ry: r() * TAU, tx: (r() - 0.5) * 0.16, tz: (r() - 0.5) * 0.16, c: k < 3 ? shade(0.88, 0.06) : [1.15, 1.1, 1.0], moss }); taken.push({ x, z, r: w * s * 0.72 }); solid(x, z, w * s * 0.8); }
  // Trees lining the way, one side then the other, never opposite each other.
  const tree = (x: number, z: number, big: number) => { const k = big > 1.05 ? 1 : r() < 0.5 ? 0 : r() < 0.6 ? 2 : 1, s = big * (0.9 + r() * 0.25), foot = Math.min(gy(x, z), ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => gy(x + a * s, z + b * s) + 0.12)), y = Math.max(foot, gy(x, z) - 0.7), ry = r() * TAU, c = shade(0.95, 0.12), tx = (r() - 0.5) * 0.10, tz = (r() - 0.5) * 0.10; put('tree' + k, { x, y, z, s, ry, tx, tz, c, moss: 0.15 + r() * 0.35 }); const v = 0.8 + r() * 0.35; put('crown' + k, { x, y, z, s, ry, tx, tz, c: [v * (0.9 + r() * 0.3), v, v * 0.9] }); taken.push({ x, z, r: 0.85 * s }); solid(x, z, [0.72, 0.9, 0.58][k] * s); };
  for (const [x, z] of props) tree(x, z, 1.12);
  for (const e of [-1, 1]) for (let s = e > 0 ? 2.5 : 5; s < LEN - 1; s += 4.3 + r() * 2.6) { const [x, z] = along(s, e * (half + 1.35 + r() * 1.5)); if (free(x, z, 1.1)) tree(x, z, r() < 0.3 ? 1.12 : 0.92); }
  for (let k = 0; k < LEN * 1.7; k++) { const f = r(); const [x, z] = along(r() * (LEN + 8) - 4, (r() < 0.5 ? -1 : 1) * lerp(half + 4, depth, f)), d = Math.abs(way(x, z).d); if (d > half + 3.4 && d < depth && free(x, z, 1.7)) tree(x, z, 0.8 + r() * 0.35); }
  if (o.back) for (let k = 0; k < LEN * o.back * 0.13; k++) { const [x, z] = along(r() * (LEN + 4) - 2, (r() < 0.5 ? -1 : 1) * (depth + r() * o.back)), d = Math.abs(way(x, z).d); if (d > depth - 0.5 && free(x, z, 2.2)) tree(x, z, 0.85 + r() * 0.35); }
  if (o.close) { const [ex, ez, yaw] = along(LEN, 0); for (const [q, n] of [[5.6, 5], [9, 7], [13, 9]]) for (let k = 0; k < n; k++) { const a = yaw + (k / (n - 1) - 0.5) * 3.3 + (r() - 0.5) * 0.25, R = q + r() * 1.6, x = ex + Math.sin(a) * R, z = ez + Math.cos(a) * R; if (free(x, z, 1.0) && Math.abs(way(x, z).d) > half + 2) tree(x, z, 0.85 + r() * 0.35); } }
  // Boulders in families at the edge of the way.
  for (let s = 3; s < LEN - 2; s += 4 + r() * 3.5) { const e = r() < 0.5 ? -1 : 1, [x, z] = along(s, e * (half + 1.3 + r() * 1.4)), big = 0.55 + r() * 0.5, k = Math.floor(r() * 3); if (!free(x, z, big * 0.8)) continue; const m = 0.35 + r() * 0.35; rockAt(x, z, big, k, m); for (let q = 0; q < 2; q++) { const g = r() * TAU, w = big * (0.35 + r() * 0.3), X = x + Math.cos(g) * big * 1.7, Z = z + Math.sin(g) * big * 1.7; if (Math.abs(way(X, Z).d) > half + w && free(X, Z, w * 0.4)) rockAt(X, Z, w, (k + q + 1) % 3, m); } }
  for (let s = 9; s < LEN - 4; s += 16 + r() * 7) for (const e of [1, -1]) { const [x, z] = along(s, e * (half + 2.3)); if (free(x, z, 1.3)) { rockAt(x, z, 0.95 + r() * 0.25, 3, -0.05); break; } }
  for (let k = 0; k < LEN * 0.32; k++) { const [x, z] = along(r() * LEN, (r() < 0.5 ? -1 : 1) * (half + 1.0 + r() * 7)); if (!free(x, z, 0.5) || Math.abs(way(x, z).d) < half + 0.7) continue; const y = gy(x, z), n = r() < 0.45 ? 0 : 1, s = 0.75 + r() * 0.4, ry = r() * TAU; put('young' + n, { x, y, z, s, ry, c: n ? shade(1.0) : shade(1.45, 0.15), moss: -0.25 }); const v = 0.95 + r() * 0.35; put('youngcrown' + n, { x, y, z, s, ry, c: [v * (0.95 + r() * 0.3), v, v * 0.8] }); taken.push({ x, z, r: 0.22 }); solid(x, z, 0.16); }

  const small = async (): Promise<void> => {
    for (let s = 6; s < LEN - 3; s += 7 + r() * 6) { const [x, z, yaw] = along(s, (r() - 0.5) * 0.8), c = Math.cos(yaw), e = Math.sin(yaw), side = Math.atan2(gy(x + c, z - e) - gy(x - c, z + e), 2); if (away(x, z, 1)) put('roots', { x, y: gy(x, z) + 0.01, z, s: 0.9 + r() * 0.35, ry: yaw + (r() - 0.5) * 0.7 + (r() < 0.5 ? Math.PI : 0), tz: side, c: shade(0.9), moss: -0.12 }); }
    const slope = (x: number, z: number): [number, number, number] => norm([gy(x - 0.4, z) - gy(x + 0.4, z), 0.8, gy(x, z - 0.4) - gy(x, z + 0.4)]);
    /** Lays a flat thing on the slope. */
    const lay = (n: string, x: number, z: number, s: number, c: [number, number, number], moss?: number, y = 0) => { const N = slope(x, z), ry = r() * TAU, C = Math.cos(ry), S = Math.sin(ry); put(n, { x, y: gy(x, z) + y, z, s, ry, tx: Math.atan2(N[0] * S + N[2] * C, N[1]), tz: -Math.atan2(N[0] * C - N[2] * S, N[1]), c, moss }); };
    const green = (v: number): [number, number, number] => { const a = v * (0.82 + r() * 0.36); return [a * (0.88 + r() * 0.34), a, a * (0.8 + r() * 0.2)]; }, area = LEN * depth * 2, N = Math.round(area * 1.6);
    for (let k = 0; k < N; k++) {
      if (k % 400 === 0) await tick(); const f = Math.pow(r(), 1.35), [x, z] = along(r() * LEN, (r() < 0.5 ? -1 : 1) * lerp(half - 0.15, depth - 1.5, f)), { d } = way(x, z), a = Math.abs(d), e = a - half; if (e < -0.3 || !away(x, z, 0.3)) continue; const hit = taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r * 0.82), p = noise(x * 0.23 + 5, z * 0.23), q = noise(x * 0.5 - 9, z * 0.5), w = r(); if (hit) continue;
      // Each kind keeps to its own drifts, so the undergrowth changes as one walks.
      if (e > -0.1 && w < 0.40 * smooth(0.30, 0.55, p)) lay('cover', x, z, 0.72 + r() * 0.6, green(0.95), undefined, -0.03);
      else if (e > 0.4 && w < 0.44 + 0.22 * smooth(0.66, 0.42, p)) put('shrub', { x, y: gy(x, z), z, s: 0.65 + r() * 0.75, ry: r() * TAU, c: green(0.95) });
      else if (e > 0.45 && w < 0.76 && q > 0.45) put('fern', { x, y: gy(x, z) - 0.02, z, s: 0.55 + r() * 0.6, ry: r() * TAU, c: green(1) });
      else if (e > 0.5 && w > 0.77 && w < 0.83 && q < 0.5) put('broadleaf', { x, y: gy(x, z), z, s: 0.75 + r() * 0.6, ry: r() * TAU, c: green(1.1) });
      else if (e > -0.1 && e < 4 && w > 0.83 && w < 0.95) put('grass', { x, y: gy(x, z), z, s: 0.5 + r() * 0.65, ry: r() * TAU, c: green(1) });
    }
    for (let k = 0; k < LEN * 3.6; k++) { const d = (r() < 0.5 ? -1 : 1) * Math.abs(half * (0.35 + r() * 1.1)), [x, z] = along(r() * LEN, d); if (away(x, z, 0.2)) lay('litter', x, z, 0.65 + r() * 0.6, shade(0.95, 0.2), undefined, 0.012); }
    for (let k = 0; k < LEN * 0.55; k++) { const [x, z] = along(r() * LEN, (r() - 0.5) * 2 * (half + 1.6)); if (away(x, z, 0.4)) lay('twigs', x, z, 0.7 + r() * 0.6, shade(0.8), -1, 0.01); }
    // Round every trunk and stone: something always grows at the foot.
    for (const t of taken) if (t.r > 0.4) for (let k = 0; k < 4; k++) { const g = r() * TAU, x = t.x + Math.cos(g) * (t.r + 0.18), z = t.z + Math.sin(g) * (t.r + 0.18); if (Math.abs(way(x, z).d) < half + 0.1 || !away(x, z, 0.3)) continue; const w = r(); if (w < 0.45) lay('cover', x, z, 0.5 + r() * 0.4, green(0.9), undefined, -0.02); else if (w < 0.7) put('fern', { x, y: gy(x, z), z, s: 0.45 + r() * 0.4, ry: r() * TAU, c: green(0.95) }); else put('grass', { x, y: gy(x, z), z, s: 0.45 + r() * 0.4, ry: r() * TAU, c: green(0.9) }); }
  };

  // ---------- the forest floor: patches of 20 m, laid a hand above the ground that is there ----------
  /** The floor fades out towards big free places and runs on under small ones. */ const hold = (x: number, z: number) => avoid.reduce((m, a) => (a.r < 2 ? m : Math.min(m, smooth(a.r - 1.5, a.r + 2.5, Math.hypot(a.x - x, a.z - z)))), 1);
  const patches: { mesh: Mesh; x: number; z: number; r: number }[] = [], floorPatch = (cx: number, cz: number, mat: StandardMaterial) => {
    const n = 34, st = CELL / n, p: number[] = [], nn: number[] = [], sp: number[] = [], ix: number[] = [], ok: boolean[] = []; let any = false;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = cx + i * st, z = cz + j * st, { d, s } = way(x, z), a = Math.abs(d), end = s < 0.3 || s > LEN - 0.3 ? Math.hypot(x - along(s, 0)[0], z - along(s, 0)[1]) : a, w = half * (0.82 + 0.4 * noise(x * 0.35, z * 0.35)), path = smooth(w + 0.75, w - 0.55, end), rough = (noise(x * 1.7, z * 1.7) - 0.5) * 0.07 * (1 - path) + 0.05 * smooth(w - 0.2, w + 0.7, end) * smooth(w + 2, w + 0.7, end); const edge = smooth(depth + 1.2, depth - 2.8, end) * hold(x, z), N = norm([gy(x - 0.3, z) - gy(x + 0.3, z), 0.6, gy(x, z - 0.3) - gy(x, z + 0.3)]); let dark = 1; for (const t of taken) { const q = Math.hypot(t.x - x, t.z - z); if (q < t.r + 0.9) dark = Math.min(dark, lerp(0.35, 1, smooth(t.r * 0.7, t.r + 0.9, q))); } p.push(x, gy(x, z) + 0.05 + rough * edge, z); nn.push(...N); sp.push(path, clamp(0.40 + 0.35 * noise(x * 0.3 + 40, z * 0.3) + 0.25 * smooth(half + 2, half + 6, a)) * (1 - path), edge, dark * lerp(0.8, 1, path)); ok.push(edge > 0.01); any ||= edge > 0.01; }
    if (!any) return; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; if (ok[a] || ok[b] || ok[a + 1] || ok[b + 1]) ix.push(a, b, b + 1, a, b + 1, a + 1); }
    const m = new Mesh('forest-floor', scene), v = new VertexData(); v.positions = p; v.normals = nn; v.indices = ix; v.applyToMesh(m); m.setVerticesData('splat', sp, false, 4); m.material = mat; bag.still(m); m.setEnabled(false); patches.push({ mesh: m, x: cx + CELL / 2, z: cz + CELL / 2, r: CELL * 0.71 });
  };

  // ---------- loading: a little per frame, shaders in the background ----------
  const sh: Shared = { time: 0, cam: { x: 0, y: 0, z: 0 }, grow: 0 }, batches: Batch[] = [], tex = bag.add(new ForestTex(scene)), kit = bag.add(new Kit(scene)); let dead = false, started = false, ready = false, failed = false, shafts: Shafts | null = null, mist: GroundMist | null = null;
  const frame = () => new Promise<void>((d) => scene.getEngine().onEndFrameObservable.addOnce(() => d()));
  const load = async (): Promise<void> => {
    const mats = { solid: bag.add(forestMat(scene, 'forestSolid', 'solid', tex, nz, sh)), tree: bag.add(forestMat(scene, 'forestCrown', 'leaf', tex, nz, sh, { sway: 0.05 })), plant: bag.add(forestMat(scene, 'forestPlant', 'leaf', tex, nz, sh, { far: 46, sway: 0.035 })), dead: bag.add(forestMat(scene, 'forestLitter', 'leaf', tex, nz, sh, { far: 28, thin: 0, sway: 0 })), grass: bag.add(forestMat(scene, 'forestGrass', 'leaf', tex, nz, sh, { far: 28, sway: 0.03 })), floor: bag.add(forestMat(scene, 'forestFloor', 'ground', tex, nz, sh)) };
    await Promise.all([tex.load(), kit.load(`${import.meta.env.BASE_URL}models/forest.glb`, frame), small()]); if (dead) return;
    const matOf = (n: string) => (/^(tree|young\d|rock|tanrock|log$|roots|twigs)/.test(n) ? mats.solid : /crown|ivy/.test(n) ? mats.tree : n === 'litter' ? mats.dead : n === 'grass' ? mats.grass : mats.plant);
    for (let x = Math.floor((bx0 - depth) / CELL) * CELL; x < bx1 + depth; x += CELL) for (let z = Math.floor((bz0 - depth) / CELL) * CELL; z < bz1 + depth; z += CELL) { floorPatch(x, z, mats.floor); await frame(); if (dead) return; }
    for (const [n, l] of spots) { const by = new Map<string, Spot[]>(); for (const s of l) { const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL), q = by.get(k); if (q) q.push(s); else by.set(k, [s]); } let t = performance.now(); for (const q of by.values()) { batches.push(kit.plant(n, q, matOf(n), /^(tree|crown|young|rock|tanrock|log$)/.test(n))); if (performance.now() - t > 2) { await frame(); if (dead) return; t = performance.now(); } } }
    air(); const airy = scene.meshes.filter((q) => q.material && (bag.fx as unknown[]).includes(q.material)); for (const m of airy) m.setEnabled(false);
    const seen = new Set<unknown>(), rest = async () => { for (let k = 0; k < 4; k++) await frame(); }, wait = (p: Promise<unknown>) => Promise.race([p.catch(() => {}), new Promise((d) => setTimeout(d, 6000))]);
    for (const m of [...batches.map((b) => b.mesh), ...patches.map((q) => q.mesh)]) { const t = m.material as StandardMaterial; if (seen.has(t)) continue; seen.add(t); await wait(t.forceCompilationAsync(m, { useInstances: m.hasThinInstances })); await rest(); if (dead) return; }
    for (const m of airy) { await wait(m.material!.forceCompilationAsync(m, { useInstances: m.hasThinInstances })); await rest(); if (dead) return; }
    for (const m of [mats.solid, mats.tree]) { const b = batches.find((q) => q.cast && q.mesh.material === m); if (!b) continue; if (!stage.shadows.isReady(b.mesh.subMeshes[0], true, false)) await new Promise((d) => setTimeout(d, 400)); for (let k = 0; k < 120 && !stage.shadows.isReady(b.mesh.subMeshes[0], true, false); k++) await frame(); await rest(); if (dead) return; }
    await frame(); if (dead) return; for (const m of airy) m.setEnabled(true); ready = true;
  };
  const air = () => {
    const L = stage.sun.direction, beams: ConstructorParameters<typeof Shafts>[2] = [], fog: ConstructorParameters<typeof GroundMist>[2] = []; for (let s = 5; s < LEN; s += 2.6) { const [x, z] = along(s + r(), (r() - 0.5) * 11), y = gy(x, z), H = 11 + r() * 4, q = H / Math.max(0.2, -L.y); beams.push({ a: [x - L.x * q, y + H, z - L.z * q], b: [x, y - 0.3, z], w0: 0.2 + r() * 0.35, w1: 0.4 + r() * 0.7, k: 0.35 + r() * 0.6 }); }
    for (let s = 2; s < LEN + 6; s += 3.2) { const [x, z] = along(Math.min(s, LEN), (r() < 0.5 ? -1 : 1) * (5 + r() * 8)); fog.push({ x, y: gy(x, z), z, w: 6 + r() * 5, h: 2 + r() * 2.5, a: 0.34 }); }
    shafts = new Shafts(bag, 'forestBeam', beams, new Color3(1, 0.9, 0.62)); mist = new GroundMist(bag, nz as BaseTexture, fog, new Color3(0.50, 0.62, 0.42));
  };

  // ---------- light: warm low sun, green depth ----------
  const C = { sun: Color3.FromHexString('#ffd793'), fog: new Color3(0.50, 0.60, 0.40), shade: new Color3(0.62, 0.66, 0.53), ground: new Color3(0.46, 0.42, 0.28), sky: new Color3(0.72, 0.82, 0.66) }; let inK = 0;
  const inside = (x: number, z: number) => { const { d, s } = way(x, z), e = s < 0.3 ? Math.hypot(x - line[0].x, z - line[0].z) : s > LEN - 0.3 ? Math.hypot(x - line[line.length - 1].x, z - line[line.length - 1].z) : Math.abs(d); return smooth(depth + 2, depth - 7, e) * smooth(1, 20, s); };
  return {
    colliders, way, inside, get ready() { return ready; }, get failed() { return failed; },
    update(dt, time, cam) {
      sh.time = time; sh.cam = cam; const dx = Math.max(bx0 - cam.x, cam.x - bx1, 0), dz = Math.max(bz0 - cam.z, cam.z - bz1, 0), near = Math.hypot(dx, dz);
      if (!started && near < (o.reach ?? 70) && (o.when?.(cam) ?? true)) { started = true; load().catch((e) => { if (dead) return; console.warn('forest path', e); failed = true; for (const p of patches) p.mesh.setEnabled(false); for (const b of batches) b.mesh.setEnabled(false); o.instead?.(spots); }); }
      if (!ready) return; sh.grow = Math.min(1, sh.grow + dt * 0.9); inK = inside(cam.x, cam.z) * smooth(24, 12, cam.y - gy(cam.x, cam.z)) * sh.grow;
      // A few patches a frame: the first drawing of each one costs the most.
      let fresh = 3; for (const b of batches) {
        const d = Math.hypot(cam.x - b.x, cam.z - b.z) - b.r, [l0, l1, far] = RANGE[kind(b.name)], on = d < far && (b.on || fresh > 0), slack = 1.5; if (on !== b.on) { b.on = on; b.mesh.setEnabled(on); if (on) fresh--; }
        // A little slack, so a level does not flicker at its border.
        if (on) { let l = d < l0 ? 0 : d < l1 ? 1 : 2; if (l < b.lod && d > (l === 0 ? l0 : l1) - slack) l = b.lod; l = Math.min(l, b.subs.length - 1); if (l !== b.lod) { b.lod = l; b.mesh.subMeshes = [b.subs[l]]; } }
        if (b.cast) { const c = on && d < (/^(tree|log)/.test(b.name) ? SHADOW : /^crown/.test(b.name) ? 15 : 9); if (c !== b.casting) { b.casting = c; if (c) stage.shadows.addShadowCaster(b.mesh, false); else stage.shadows.removeShadowCaster(b.mesh, false); } }
      }
      for (const p of patches) p.mesh.setEnabled(Math.hypot(cam.x - p.x, cam.z - p.z) - p.r < 90);
      bindFx(bag, time, cam as any); if (shafts) { shafts.amount = inK * 0.34; shafts.update(); } if (mist) { mist.amount = inK * 0.65; mist.update(); }
    },
    light(k = 1) {
      const q = inK * k; if (q <= 0) return; const { sun } = stage, L = toonLook; Color3.LerpToRef(sun.diffuse, C.sun, q, sun.diffuse); sun.intensity = lerp(sun.intensity, 1.35, q); Color3.LerpToRef(scene.fogColor, C.fog, q, scene.fogColor); scene.fogDensity = lerp(scene.fogDensity, 0.0135, q); Color3.LerpToRef(L.mist, C.fog, q, L.mist); L.mistDensity = lerp(L.mistDensity, 0.011, q); L.mistFalloff = lerp(L.mistFalloff, 0.10, q); Color3.LerpToRef(L.shadow, C.shade, q, L.shadow); Color3.LerpToRef(L.ground, C.ground, q, L.ground); Color3.LerpToRef(L.sky, C.sky, q, L.sky);
    },
    stats: () => ({ batches: batches.length, on: batches.filter((b) => b.on).length, tris: batches.reduce((s, b) => s + (b.on ? b.tris[b.lod] : 0), 0) }),
    dispose() { dead = true; ready = false; for (const b of batches) { if (b.casting) stage.shadows.removeShadowCaster(b.mesh, false); b.mesh.dispose(); } bag.dispose(); },
  };
}
