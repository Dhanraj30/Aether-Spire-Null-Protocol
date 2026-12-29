import { Material, Matrix, Mesh, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import FastNoiseLite from 'fastnoise-lite';
import type { Stage } from '../render/stage';
import { glow, toon, toonLook } from '../render/toon';
import { clamp, fallMaterial, Halos, hex, Kit, mix, mul, rng, smooth, Stamp, type P3, type RGB } from './floor1-geo';
import { bumpOf, texGrass, texRock, texStone, texWater } from './textures';

export interface Citadel { root: TransformNode; update(dt: number, time: number): void; dispose(): void }

const noise = new FastNoiseLite(7); noise.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2); noise.SetFractalType(FastNoiseLite.FractalType.FBm); noise.SetFractalOctaves(4); noise.SetFrequency(1);
export const n3 = (x: number, y: number, z: number) => noise.GetNoise(x, y, z);
const TAU = Math.PI * 2;
const ROCK: RGB = hex('#dcc3a6'), ROCKD: RGB = hex('#93798a'), GRASS: RGB = hex('#cfd684'), GRASSD: RGB = hex('#8fa860'), STONE: RGB = hex('#ffecc8');

/** Floating rock: a lumpy meadow on top of a noise-carved hanging root. Falls run over the rim where asked. */
export function floatIsle(k: Kit, x: number, y: number, z: number, r: number, depth: number, seed: number, o: { seg?: number; falls?: number[]; trees?: number; ruin?: boolean; tree?: (x: number, y: number, z: number, r: number) => void } = {}) {
  const seg = o.seg ?? 32, R = rng(seed), rim = (a: number) => r * (0.82 + 0.34 * n3(Math.sin(a) * 1.1 + seed, Math.cos(a) * 1.1, seed * 0.3));
  k.at(x, y, z, 0, () => {
    k.surf('grass', seg, 5, (u, v) => { const a = (u % 1) * TAU, q = rim(a) * v; return [Math.sin(a) * q, (1 - v * v) * r * 0.10 + n3(Math.sin(a) * v * 2 + seed, 3, Math.cos(a) * v * 2) * r * 0.05 * (1 - v), Math.cos(a) * q]; }, { wrap: true, side: [0, 1, 0], ink: 0, tint: (_u, v, p) => mix(GRASS, GRASSD, clamp(0.35 + n3(p[0] * 2 / r, seed, p[2] * 2 / r) + v * 0.35)), map: (_u, _v, p) => [p[0] / 9, p[2] / 9] });
    k.surf('rock', seg, 14, (u, v) => {
      const a = (u % 1) * TAU, t = Math.pow(v, 0.8), fall = Math.pow(1 - t, 0.75) * (1 - 0.28 * smooth(0, 0.12, t)), sx = Math.sin(a), cz = Math.cos(a);
      const crag = 1 + n3(sx * 2.4 + seed, t * 2.2, cz * 2.4) * 0.55 * smooth(0, 0.2, t) + Math.abs(n3(sx * 6 + seed, t * 1.2, cz * 6)) * 0.25 * smooth(0, 0.1, t), q = rim(a) * fall * crag;
      return [sx * q + n3(seed, t * 1.5, 9) * r * 0.5 * t, -t * depth * (1 + n3(sx * 1.6, seed, cz * 1.6) * 0.35 * t), cz * q];
    }, { wrap: true, side: 'out', ink: 0, tint: (u, v) => { const g = mix(ROCK, ROCKD, clamp(v * 1.15 + n3(u * 14, v * 7, seed) * 0.35)); return v < 0.1 ? mix(GRASSD, g, v * 7) : g; }, map: (u, v) => [u * Math.max(2, Math.round(r / 3)), v * depth / 7] });
    for (let i = 0; i < (o.trees ?? 5); i++) { const a = R() * TAU, q = Math.sqrt(R()) * r * 0.62, h = r * (0.10 + R() * 0.09); if (o.tree) { o.tree(Math.sin(a) * q, r * 0.09, Math.cos(a) * q, h); continue; } k.ball('paint', Math.sin(a) * q, r * 0.09 + h * 0.6, Math.cos(a) * q, h, h * 1.05, h, 10, { ink: 0, tint: (_u, v) => mix(hex('#4f6e42'), hex('#a5b85a'), v) }, (n) => 1 + n3(n[0] * 2 + i, n[1] * 2, n[2] * 2) * 0.35); }
    if (o.ruin) { const h = r * 0.5; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.cyl('stone', Math.sin(a) * r * 0.26, r * 0.07, Math.cos(a) * r * 0.26, r * 0.035, r * 0.03, h * 0.62, 10, { color: STONE, ink: 0 }); } k.lathe('stone', 0, r * 0.07 + h * 0.6, 0, [[r * 0.33, 0], [r * 0.33, r * 0.05], [r * 0.26, r * 0.07], [r * 0.18, r * 0.2], [0, r * 0.28]], 18, { color: STONE, ink: 0 }); }
    for (const a of o.falls ?? []) fallStrip(k, Math.sin(a) * rim(a) * 0.98, r * 0.01, Math.cos(a) * rim(a) * 0.98, a, r * 0.24, depth * 1.7, 0.42);
  });
}
/** Water sheet leaving a lip in direction a, bowing outward and fraying as it drops. */
export function fallStrip(k: Kit, x: number, y: number, z: number, a: number, w: number, h: number, speed = 0.5, fade = true) {
  k.at(x, y, z, a, () => { for (const [dz, s] of [[0, 1], [0.05 * w, 0.72]]) k.surf('fall', 5, 12, (u, v) => { const t = v * h; return [(u - 0.5) * w * s * (1 + v * 0.22), -t + (v < 0.06 ? 0.02 : 0), dz + Math.min(w * 0.28, Math.sqrt(t) * w * 0.07) + (1 - (u * 2 - 1) ** 2) * w * 0.05]; }, { ink: 0, side: [0, 0, 1], tint: (u, v) => [1 - Math.pow(Math.abs(u * 2 - 1), 3) - v * 0.35, speed, smooth(0.5, 1, v) * 0.7 + (v < 0.1 ? 0.6 : 0), (u === 0 || u === 1 ? 0.15 : 1) * (fade ? 1 - smooth(0.62, 1, v) : 1)], map: (u, v) => [u * Math.max(1, Math.round(w / 5)), v * h / 10] }); });
}
const CR: RGB[] = [hex('#eaffff'), hex('#b6f4ff'), hex('#7fe0f2'), hex('#4fbfdc'), hex('#9fd8ff'), hex('#ffe9cf')];
/** Faceted, self-lit aether crystal standing on y. */
export function crystal(k: Kit, x: number, y: number, z: number, r: number, h: number, seed: number, lean = 0) {
  const q = rng(seed), prof = [[0.25, 0], [1, 0.2], [0.92, 0.55], [0.55, 0.82], [0, 1]];
  k.at(x, y, z, seed, () => k.surf('lit', 6, 4, (u, v) => { const [pr, py] = prof[Math.round(v * 4)], a = (u % 1) * TAU; return [Math.sin(a) * pr * r, py * h, Math.cos(a) * pr * r]; }, { flat: true, ink: 0, side: 'out', tint: (u, v) => { const c = CR[Math.floor(q() * CR.length)]; return mix(mul(c, 0.78 + 0.22 * v), hex('#2f8fb4'), 0.30 * (1 - v) + 0.18 * (Math.sin(u * TAU + 2.4) * 0.5 + 0.5)); } }), 1, lean, 0);
}

export function buildCitadel(stage: Stage, detail: 'backdrop' | 'hero'): Citadel {
  const { scene } = stage, hero = detail === 'hero', R = rng(3), root = new TransformNode('citadel', scene);
  if (hero) { root.position.set(0, 9, 0); root.scaling.setAll(0.74); } else { root.position.set(-6, -24, 430); root.scaling.setAll(1.32); }
  root.computeWorldMatrix(true);
  // Ground mist tuned for a 3 m eye height would bury the whole base from the title camera.
  const mist = toonLook.mistDensity, mistF = toonLook.mistFalloff, fogD = scene.fogDensity; if (hero) { scene.fogDensity = 0.0017; toonLook.mistDensity = 0.0007; toonLook.mistFalloff = 0.05; }
  // The backdrop is only ever seen from its -Z side.
  const seen = (a: number) => hero || Math.cos(a) < 0.25;
  const tS = texStone(scene), tG = texGrass(scene), tR = texRock(scene), tW = texWater(scene), bS = bumpOf(scene, tS, 1.2, 512), bR = bumpOf(scene, tR, 1.6, 512);
  const fall = fallMaterial(scene, tW);
  const mats: Record<string, Material> = {
    stone: toon(scene, 'cit-stone', '#ffffff', { map: tS, bump: bS, rim: 0.25, rough: 0.85 }), grass: toon(scene, 'cit-grass', '#ffffff', { map: tG, rim: 0, rough: 0.95 }), rock: toon(scene, 'cit-rock', '#ffffff', { map: tR, bump: bR, rim: 0.2, rough: 0.9 }),
    paint: toon(scene, 'cit-paint', '#ffffff', { rim: 0.25, rough: 0.8 }), brass: toon(scene, 'cit-brass', '#ffffff', { rim: 0.4, rough: 0.38, metal: 0.8 }), lit: glow(scene, 'cit-lit', '#ffffff'), fall,
  };
  const k = new Kit('citadel'), halo = new Halos();

  // ---- models for repeats (unit-sized, scaled per instance) ----
  const model = (name: string) => { const s = new Stamp(new Kit('cit-' + name)); s.kit.inkW = 0; return s; };
  const bay = model('bay'), cren = model('cren'), tower = model('tower'), house = model('house'), tree = model('tree');
  bay.kit.arch('stone', 0, 0, 0, 1, 1, 0.24, 0.66, 0.84, { seg: hero ? 8 : 5, uv: 0.42, ao: 0.72 }); bay.kit.box('stone', -0.5, 0, 0.12, 0.13, 1, 0.14, { uv: 0.42, ao: 0.75 }); bay.kit.box('stone', 0, 0.94, 0.12, 1, 0.09, 0.16, { uv: 0.42 });
  cren.kit.box('stone', 0, 0, 0, 0.6, 1, 1, { uv: 1.4 });
  tower.kit.lathe('stone', 0, 0, 0, [[0.5, 0], [0.45, 0.8], [0.6, 0.84], [0.6, 1], [0.44, 1.0], [0.44, 0.95], [0, 0.95]], 14, { uv: 0.34, ao: 0.7 });
  { const h = house.kit, wall = hex('#f1dfbd');
    h.box('paint', 0, 0, 0, 1, 0.8, 1.35, { color: wall, ao: 0.62, open: true }); h.surf('paint', 1, 2, (u, v) => [(v - 0.5) * 1.24, v === 0.5 ? 1.45 : 0.72, (u - 0.5) * 1.6], { side: [0, 1, 0], tint: (_u, v) => (v === 0.5 ? hex('#d8764e') : hex('#a5432f')), flat: true });
    for (const s of [-1, 1]) h.poly('paint', [[-0.5, 0.8, s * 0.675], [0.5, 0.8, s * 0.675], [0, 1.4, s * 0.675]], [0, 0, s], { color: wall }); h.box('paint', 0.25, 1, 0.3, 0.14, 0.6, 0.14, { color: hex('#8d705e') });
    for (const x of [-0.22, 0.22]) for (const s of [-1, 1]) h.poly('lit', [[x - 0.09, 0.3, s * 0.69], [x + 0.09, 0.3, s * 0.69], [x + 0.09, 0.54, s * 0.69], [x - 0.09, 0.54, s * 0.69]], [0, 0, s], { color: hex('#ffc46a') }); }
  tree.kit.ball('paint', 0, 0.55, 0, 0.5, 0.6, 0.5, hero ? 9 : 6, { tint: (_u, v) => mix(hex('#4d6b40'), hex('#b3c260'), v) }, (n) => 1 + n3(n[0] * 2, n[1] * 2, n[2] * 2) * 0.4);

  const ringBays = (rad: number, y: number, h: number, w: number, tint: RGB) => { const n = Math.round((TAU * rad) / w), ww = (TAU * rad) / n; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; if (seen(a)) bay.add(Math.sin(a) * rad, y, Math.cos(a) * rad, a, ww * 1.01, h, Math.min(ww, 7) * 0.9, mul(tint, 0.9 + R() * 0.16)); } };
  const ring = (mat: string, prof: [number, number][], y: number, seg: number, color: RGB, ao?: number) => k.lathe(mat, 0, y, 0, prof, seg, { color, ao, ink: 0, uv: 2.2 });

  // ---- the base: a carved floating mountain carrying the lower town ----
  const B = 96, edge = (a: number) => B * (1.03 + 0.035 * n3(Math.sin(a) * 2, 1, Math.cos(a) * 2));
  k.surf('rock', 96, 20, (u, v) => {
    const a = (u % 1) * TAU, sx = Math.sin(a), cz = Math.cos(a), t = v, prof = 1 - 0.10 * smooth(0, 0.08, t) - 0.80 * Math.pow(t, 1.7), crag = 1 + n3(sx * 4, t * 2.6, cz * 4) * 0.30 * smooth(0, 0.16, t) + Math.abs(n3(sx * 11, t * 1.4, cz * 11)) * 0.16 * smooth(0, 0.08, t);
    return [sx * edge(a) * prof * crag, -t * 64 * (1 + n3(sx * 3, 5, cz * 3) * 0.4 * t), cz * edge(a) * prof * crag];
  }, { wrap: true, side: 'out', ink: 0, tint: (u, v) => { const g = mix(ROCK, ROCKD, clamp(v * 1.3 + n3(u * 30, v * 9, 2) * 0.4)); return v < 0.07 ? mix(GRASSD, g, v * 9) : g; }, map: (u, v) => [u * 24, v * 7] });
  const FIELDS = [hex('#e2c46a'), hex('#b7c763'), hex('#8fae55'), hex('#d3a957')];
  const field = (p: P3): RGB => {
    const a = Math.atan2(p[0], p[2]), r = Math.hypot(p[0], p[2]), base = mix(GRASS, GRASSD, clamp(0.45 + n3(p[0] * 0.05, 2, p[2] * 0.05) * 1.1));
    if (Math.sin(a * 3 + 1.2) > 0.35 && r > 72) { const s = Math.floor(a * 22) + Math.floor(r / 7) * 5; return mix(base, FIELDS[((s % 4) + 4) % 4], 0.85); }
    return Math.abs(r - 82) < 1.6 ? hex('#d9bf95') : base;
  };
  k.surf('grass', hero ? 160 : 110, 9, (u, v) => { const a = (u % 1) * TAU, r = 62 + (edge(a) - 62) * v; return [Math.sin(a) * r, 0.02, Math.cos(a) * r]; }, { wrap: true, side: [0, 1, 0], ink: 0, tint: (_u, _v, p) => field(p), map: (_u, _v, p) => [p[0] / 14, p[2] / 14] });
  ring('stone', [[B - 1.4, -3], [B - 1.8, 7], [B - 1.4, 7.2], [B - 1.4, 8], [B - 3.8, 8], [B - 3.8, 0]], 0, 96, STONE, 0.6);
  for (let i = 0; i < 250; i++) { const a = (i / 250) * TAU; if (seen(a)) cren.add(Math.sin(a) * (B - 1.9), 8, Math.cos(a) * (B - 1.9), a, 2, 1.5, 0.9, STONE); }
  for (let i = 0; i < 22; i++) { const a = ((i + 0.5) / 22) * TAU; if (seen(a)) tower.add(Math.sin(a) * (B - 1.6), -4, Math.cos(a) * (B - 1.6), a, 8, i % 3 ? 17 : 23, 8, mul(STONE, 0.94 + R() * 0.1)); }
  for (let c = 0; c < 26; c++) { const ca = (c / 26) * TAU + R() * 0.2, cr = 74 + R() * 13; if (Math.sin(ca * 3 + 1.2) > 0.45 && c % 3) continue; for (let i = 0; i < (hero ? 17 : 13); i++) { const a = ca + (R() - 0.5) * 0.24, r = cr + (R() - 0.5) * 17; if (r > 89 || r < 70 || !seen(a)) continue; const s = 2.6 + R() * 1.9; house.add(Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.floor(R() * 4) * 1.57 + R() * 0.3, s, s * (0.95 + R() * 0.55), s, mix([1, 1, 1], [0.86, 0.80, 0.86], R())); } }
  for (let i = 0; i < 420; i++) { const a = R() * TAU, r = 70 + R() * 24; if (!seen(a)) continue; const s = 1.6 + R() * 2.8; tree.add(Math.sin(a) * r, -0.1, Math.cos(a) * r, R() * 6, s, s * 1.15, s, mix([1, 1, 1], [0.8, 0.9, 0.75], R())); }
  // aqueducts crossing the lower town
  for (const a of [Math.PI * 0.72, Math.PI * 1.27, Math.PI * 0.2, Math.PI * 1.78]) if (seen(a)) { for (let i = 0; i < 5; i++) { const r = 70.5 + i * 5.4; bay.add(Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.PI / 2, 5.4, 15, 9, STONE); } tower.add(Math.sin(a) * 96, -3, Math.cos(a) * 96, a, 9, 25, 9, STONE); }

  // ---- stacked arcade tiers ----
  const tiers: [number, number, number][] = [[67, 0, 19], [57, 19, 14], [48, 33, 14], [39, 47, 12.5], [30.5, 59.5, 11.5], [22.5, 71, 10]];
  const dark = hex('#5a4048');
  tiers.forEach(([r, y, h], i) => {
    const nr = tiers[i + 1]?.[0] ?? 15, warm = mix(STONE, hex('#d9b48c'), i % 2 ? 0.35 : 0), seg = 90 - i * 6, h1 = h * (i % 2 ? 0.86 : 0.58), top = y + h;
    k.lathe('paint', 0, y, 0, [[r - 1.9, 0], [r - 1.9, h]], seg, { ink: 0, tint: (u, v) => mix(mul(dark, 0.85 + 0.3 * n3(u * 40, v, i)), hex('#a86a48'), 0.15 + v * 0.25) });
    ringBays(r, y, h1, i === 0 ? 7 : 5.6 - i * 0.35, warm);
    if (!(i % 2)) ringBays(r - 0.4, y + h1 + h * 0.06, h * 0.30, 3.4 - i * 0.2, mul(warm, 1.05));
    ring('stone', [[r - 1, 0], [r + 0.9, 0.3], [r + 0.9, h * 0.05], [r - 1.2, h * 0.055]], y + h1, seg, mul(warm, 1.08));
    ring('stone', [[r - 1.2, -h * 0.10], [r + 1.3, -h * 0.045], [r + 1.3, 0.5], [r + 0.5, 0.5], [r + 0.5, 0]], top, seg, mul(warm, 1.1));
    // grass terrace, with greenery spilling over the lip
    k.surf('grass', seg, 3, (u, v) => { const a = (u % 1) * TAU, q = nr - 2 + (r + 0.7 - nr + 2) * v; return [Math.sin(a) * q, top + 0.05 + n3(Math.sin(a) * 6, i, Math.cos(a) * 6) * 0.6 * (v > 0.1 && v < 0.9 ? 1 : 0), Math.cos(a) * q]; }, { wrap: true, side: [0, 1, 0], ink: 0, tint: (_u, _v, p) => mix(GRASS, GRASSD, clamp(0.4 + n3(p[0] * 0.12, i, p[2] * 0.12))), map: (_u, _v, p) => [p[0] / 9, p[2] / 9] });
    k.surf('paint', seg * 2, 2, (u, v) => { const a = (u % 1) * TAU, g = n3(Math.sin(a) * 9, i * 3, Math.cos(a) * 9), d = clamp(g * 1.8 + 0.12) * h * 0.30, q = r + 1.45 + (v === 0.5 ? 0.35 : 0); return [Math.sin(a) * q, top + 0.7 - d * v, Math.cos(a) * q]; }, { wrap: true, side: 'out', ink: 0, tint: (u, v) => mix(hex('#a9bd5e'), hex('#5d7a44'), v * 0.8 + n3(u * 60, i, 1) * 0.3) });
    const span = r - nr; if (span > 5) for (let j = 0; j < 34 - i * 4; j++) { const a = R() * TAU, q = nr + 1.5 + R() * (span - 2.2); if (!seen(a)) continue; if (j % 3 === 0) { const s = 1.9 + R() * 1.2; house.add(Math.sin(a) * q, top, Math.cos(a) * q, a, s, s * 1.2, s); } else { const s = 1.3 + R() * 2.1; tree.add(Math.sin(a) * q, top - 0.1, Math.cos(a) * q, R() * 6, s, s * 1.2, s); } }
    for (let j = 0; j < 9 - i; j++) { const a = (j / (9 - i)) * TAU + i * 0.5; if (seen(a)) tower.add(Math.sin(a) * (r + 0.3), y, Math.cos(a) * (r + 0.3), a, 5 - i * 0.4, h * (1.22 + R() * 0.2), 5 - i * 0.4, warm); }
    for (let j = 0; j < 12; j++) { const a = R() * TAU; if (seen(a)) halo.add(Math.sin(a) * (r - 0.6), y + h1 * 0.4, Math.cos(a) * (r - 0.6), 2.6, [0.75, 0.42, 0.16], 1, 0, 2); }
  });

  // ---- crown: pale spires around a hexagonal aether crystal ----
  const pale = hex('#f6ead2'); ring('stone', [[17, 0], [16.5, 7], [17.6, 7.4], [17.6, 8.6], [13, 8.6]], 81, 48, pale, 0.75); ringBays(17, 81, 7, 3.2, pale);
  const spire = (x: number, y: number, z: number, r: number, h: number) => k.lathe('stone', x, y, z, [[r, 0], [r * 0.82, h * 0.45], [r * 1.04, h * 0.48], [r * 1.04, h * 0.53], [r * 0.7, h * 0.56], [0, h]], 10, { color: pale, ao: 0.7, uv: 5, ink: 0 });
  for (const [n, q, h, r] of [[14, 15.4, 13, 1.25], [11, 11.6, 22, 1.5], [8, 7.8, 31, 1.6]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + q; spire(Math.sin(a) * q, 88, Math.cos(a) * q, r, h * (0.85 + R() * 0.3)); if (i % 2) k.surf('stone', 3, 5, (u, v) => { const t = v * 1.4, p = q - 1 - t * 2.4; return [Math.sin(a) * p + (u - 0.5) * 0.7 * Math.cos(a), 88 + h * 0.42 + Math.sin(t) * h * 0.22, Math.cos(a) * p - (u - 0.5) * 0.7 * Math.sin(a)]; }, { color: pale, side: [0, 1, 0], ink: 0 }); }
  crystal(k, 0, 92, 0, 6.6, 50, 5); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3, q = 5.6 + (i % 3) * 1.5; crystal(k, Math.sin(a) * q, 90, Math.cos(a) * q, 1.7 + R(), 17 + R() * 13, i + 11, 0.12); }
  halo.add(0, 122, 0, 40, [0.07, 0.20, 0.25], 0.25, 0, 0); halo.add(0, 128, 0, 15, [0.13, 0.26, 0.29], 0.25, 0, 0); halo.add(0, 104, 0, 24, [0.05, 0.15, 0.19], 0.2, 0, 0);

  // ---- water: tier to tier, then over the edge of the world ----
  const drop = (a: number, from: number, to: number, w: number) => { if (!seen(a)) return; const r = tiers[from][0], y0 = tiers[from][1] + tiers[from][2], y1 = to < 0 ? 0 : tiers[to][1] + tiers[to][2]; fallStrip(k, Math.sin(a) * (r + 1.5), y0 + 0.7, Math.cos(a) * (r + 1.5), a, w, y0 - y1 - 0.5, 0.35, false); for (let i = 0; i < 4; i++) halo.add(Math.sin(a) * (r + 3 + i * 0.6), y1 + 1.2, Math.cos(a) * (r + 3 + i * 0.6), 4 + i, [0.20, 0.21, 0.20], 0.6, 0, 1); };
  drop(3.42, 3, 2, 4.6); drop(3.36, 2, 1, 6); drop(3.30, 1, 0, 6.5); drop(3.52, 0, -1, 7); drop(2.62, 1, 0, 5); drop(2.55, 0, -1, 7); drop(4.3, 2, 1, 5); drop(4.35, 0, -1, 8);
  if (hero) { drop(0.4, 3, 2, 5); drop(0.45, 2, 1, 6); drop(0.5, 1, 0, 6); drop(0.55, 0, -1, 8); drop(1.5, 0, -1, 7); drop(5.4, 1, 0, 6); drop(5.45, 0, -1, 7); }
  for (const [a, w] of [[2.55, 11], [3.62, 15], [4.4, 10], [0.6, 14], [1.5, 10], [5.4, 12]]) if (seen(a)) { const e = edge(a); fallStrip(k, Math.sin(a) * e, 0.6, Math.cos(a) * e, a, w, 58, 0.22); k.at(Math.sin(a) * (B - 9), 0.06, Math.cos(a) * (B - 9), a, () => k.surf('fall', 3, 6, (u, v) => [(u - 0.5) * w * 0.8, 0.05, -9 + v * 19], { ink: 0, side: [0, 1, 0], tint: () => [1, 0.12, 0, 1], map: (u, v) => [u, v * 2] })); }

  // ---- bridges out to satellite rocks ----
  const sats: [number, number, number, number][] = [[1.72, 26, 58, 17], [4.55, 26, 60, 16], [2.35, -2, 96, 15], [3.98, -2, 96, 17]]; if (hero) sats.push([0.55, -2, 96, 16], [5.75, 26, 58, 15]);
  sats.forEach(([a, y, r0, r], i) => { const n = 6, w = 6.6, end = r0 + n * w; for (let j = 0; j < n; j++) { const q = r0 + (j + 0.5) * w; bay.add(Math.sin(a) * q, y - 17, Math.cos(a) * q, a + Math.PI / 2, w, 17, 15, STONE); } floatIsle(k, Math.sin(a) * (end + r * 0.7), y - 0.6, Math.cos(a) * (end + r * 0.7), r, r * 2.1, i + 3, { ruin: i % 2 === 0, trees: 7, falls: i % 2 ? [a + 0.5] : [] }); tower.add(Math.sin(a) * (end + 1), y - 5, Math.cos(a) * (end + 1), a, 7, 21, 7, STONE); });
  for (let i = 0; i < (hero ? 11 : 7); i++) { const a = hero ? i * 0.63 + 0.2 : Math.PI + (i - 3) * 0.32, d = 118 + R() * 60, s = 5 + R() * 7; floatIsle(k, Math.sin(a) * d, 38 + R() * 62, Math.cos(a) * d, s, s * 2.3, 20 + i, { seg: 22, trees: 4, falls: i % 3 ? [] : [a] }); }

  // ---- clockwork: slow gears on the walls and great toothed rings around the tiers ----
  const gear = model('gear'), hoop = model('hoop'), c1 = hex('#c79a5e'), c2 = hex('#93694a');
  const annulus = (g: Kit, r0: number, r1: number, t: number, seg: number) => { for (const z of [-t, t]) g.surf('brass', seg, 1, (u, v) => { const a = (u % 1) * TAU, q = v ? r1 : r0; return [Math.sin(a) * q, Math.cos(a) * q, z]; }, { wrap: true, side: [0, 0, z], color: c1 }); for (const [q, s] of [[r1, 'out'], [r0, 'in']] as const) g.surf('brass', seg, 1, (u, v) => { const a = (u % 1) * TAU; return [Math.sin(a) * q, Math.cos(a) * q, (v - 0.5) * 2 * t]; }, { wrap: true, side: s, color: c2 }); };
  const teeth = (g: Kit, n: number, r: number, w: number, h: number, d: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.box('brass', Math.sin(a) * r, Math.cos(a) * r - h / 2, 0, w, h, d, { rz: -a, color: c1 }); } };
  annulus(gear.kit, 0.66, 0.84, 0.09, 48); teeth(gear.kit, 24, 0.92, 0.13, 0.18, 0.17); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; gear.kit.box('brass', Math.sin(a) * 0.38, Math.cos(a) * 0.38 - 0.32, 0, 0.09, 0.64, 0.11, { rz: -a, color: c2 }); }
  gear.kit.at(0, 0, 0, 0, () => gear.kit.lathe('brass', 0, -0.16, 0, [[0.18, 0], [0.18, 0.32], [0, 0.34]], 16, { color: c1 }), 1, Math.PI / 2);
  const hs = hero ? 160 : 96; annulus(hoop.kit, 0.965, 1, 0.011, hs); annulus(hoop.kit, 0.935, 0.945, 0.005, hs); teeth(hoop.kit, 96, 1.008, 0.022, 0.018, 0.014); teeth(hoop.kit, 32, 0.955, 0.012, 0.03, 0.01); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; hoop.kit.box('brass', Math.sin(a) * 0.985, Math.cos(a) * 0.985 - 0.025, 0, 0.07, 0.05, 0.045, { rz: -a, color: c2 }); }
  const gears = [{ a: 4.62, r: 49, y: 62, s: 10, w: 0.10 }, { a: 2.30, r: 50, y: 44, s: 12, w: -0.08 }, { a: 2.02, r: 45, y: 57, s: 8, w: 0.12 }, { a: 4.05, r: 58.5, y: 28, s: 7, w: -0.14 }, { a: 2.75, r: 58.5, y: 27, s: 5.5, w: 0.17 }, { a: 1.1, r: 50, y: 48, s: 12, w: 0.08 }, { a: 5.6, r: 58, y: 33, s: 10, w: -0.1 }, { a: 3.0, r: 74, y: -26, s: 17, w: 0.05 }, { a: 3.75, r: 70, y: -30, s: 14, w: -0.06 }, { a: 0.1, r: 74, y: -26, s: 16, w: 0.05 }].filter((g) => seen(g.a));
  const hoops = [{ y: 52, r: 68, p: 0.13, ro: 0.05, w: 0.030 }, { y: 66, r: 53, p: -0.09, ro: -0.11, w: -0.042 }, { y: 83, r: 36, p: 0.06, ro: 0.15, w: 0.055 }];
  gears.forEach(() => gear.add(0, 0, 0, 0)); hoops.forEach(() => hoop.add(0, 0, 0, 0));

  // ---- shards, airships, birds ----
  const shard = model('shard'), ship = model('ship'), bird = model('bird'); crystal(shard.kit, 0, -0.5, 0, 0.3, 1, 31);
  const shards = Array.from({ length: 34 }, (_, i) => ({ a: R() * TAU, r: 13 + R() * 9, y: 112 + (R() - 0.5) * 16 + (i % 2) * 5, s: 1.2 + R() * 2.6, w: 0.06 + R() * 0.10, t: R() * 6 })); shards.forEach(() => shard.add(0, 0, 0, 0));
  { const g = ship.kit, hull = hex('#b8794a'), bag = hex('#efd9ae'), band = hex('#b5523c');
    g.at(0, 1.1, 0, 0, () => g.surf('paint', 18, 16, (u, v) => { const a = (u % 1) * TAU, e = Math.pow(Math.sin(Math.PI * clamp(v * 0.96 + 0.02)), 0.62) * 0.85; return [Math.sin(a) * e, Math.cos(a) * e, (v - 0.5) * 5]; }, { wrap: true, tint: (u, v) => mul(Math.abs(v - 0.3) < 0.05 || Math.abs(v - 0.7) < 0.05 ? band : bag, 0.9 + 0.12 * Math.cos(u * 12 * Math.PI)) }));
    g.surf('paint', 10, 8, (u, v) => { const w = 0.55 * Math.sin(Math.PI * clamp(0.1 + v * 0.75)), a = (u - 0.5) * Math.PI; return [Math.sin(a) * w, -0.35 - Math.cos(a) * 0.5 + (v < 0.2 ? 0.25 : 0), (v - 0.5) * 3.2]; }, { side: [0, -1, 0], color: hull }); g.box('paint', 0, -0.38, 0, 0.95, 0.08, 2.9, { color: mul(hull, 1.2) }); g.box('paint', 0, -0.3, -1, 0.7, 0.4, 0.7, { color: hull });
    for (const [x, z] of [[-0.4, 1], [0.4, 1], [-0.4, -0.9], [0.4, -0.9]]) g.rod('paint', [x, -0.3, z], [x * 1.4, 0.8, z], 0.025, 4, { color: hex('#6b4a38') }); for (const s of [-1, 0, 1]) g.box('paint', s * 0.75, s ? 1.05 : 1.5, -2.35, s ? 0.9 : 0.05, s ? 0.05 : 0.9, 0.7, { color: band }); }
  const ships = Array.from({ length: hero ? 8 : 5 }, (_, i) => ({ a: hero ? i * 0.79 : Math.PI + (i - 2) * 0.3, r: 135 + R() * 60, y: 14 + R() * 70, s: 2.2 + R() * 1.7, w: (i % 2 ? 1 : -1) * (0.010 + R() * 0.008) })); ships.forEach(() => ship.add(0, 0, 0, 0));
  { const c = hex('#4a3a40'); for (const s of [-1, 1]) for (const up of [-1, 1]) bird.kit.poly('paint', [[0, 0, 0.18], [s * 0.45, 0.22, 0.02], [s, 0.1, -0.16], [0, 0, -0.14]], [0, up, 0], { color: c }); }
  const birds = Array.from({ length: 42 }, (_, i) => { const f = Math.floor(i / 7); return { a: (hero ? f * 1.05 : Math.PI + (f - 3) * 0.25) + (i % 7) * 0.016 + R() * 0.01, r: 110 + f * 9 + Math.abs((i % 7) - 3) * 2.4, y: 40 + f * 9 + R() * 3, w: 0.035, t: R() * 6 }; }); birds.forEach(() => bird.add(0, 0, 0, 0));

  const built = k.build(scene, mats, null, root);
  const stat = [bay, cren, tower, house, tree].map((s) => s.build(scene, mats, root)), dyn = [gear, hoop, shard, ship, bird].map((s) => s.build(scene, mats, root, true));
  const all: Mesh[] = [...built.meshes, ...[...stat, ...dyn].flatMap((s) => s.meshes)]; all.forEach((m) => { m.receiveShadows = false; });
  halo.build(scene, 'cit-halo', 1, root);

  const M = new Matrix(), q = new Quaternion(), p = new Vector3(), sc = new Vector3();
  const put = (s: Stamp, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => { p.set(x, y, z); sc.set(sx, sy, sz); Matrix.ComposeToRef(sc, q, p, M); M.copyToArray(s.data, i * 16); };
  const tilt = new Quaternion(), spin = new Quaternion(), flat = Quaternion.RotationYawPitchRoll(0, Math.PI / 2, 0), Z = new Vector3(0, 0, 1);
  const update = (_dt: number, t: number) => {
    for (let i = 0; i < gears.length; i++) { const g = gears[i]; Quaternion.RotationYawPitchRollToRef(g.a, 0, t * g.w, q); put(gear, i, Math.sin(g.a) * g.r, g.y, Math.cos(g.a) * g.r, g.s, g.s, g.s * 1.3); } gear.flush();
    // Hoops are modelled upright, so: spin about their own axis, lay flat, then tilt.
    for (let i = 0; i < hoops.length; i++) { const h = hoops[i]; Quaternion.RotationAxisToRef(Z, t * h.w, spin); Quaternion.RotationYawPitchRollToRef(0, h.p, h.ro, tilt); tilt.multiplyToRef(flat, q); q.multiplyInPlace(spin); put(hoop, i, 0, h.y, 0, h.r, h.r, h.r); } hoop.flush();
    for (let i = 0; i < shards.length; i++) { const s = shards[i], a = s.a + t * s.w; Quaternion.RotationYawPitchRollToRef(t * 0.3 + s.t, 0.4, s.t, q); put(shard, i, Math.sin(a) * s.r, s.y + Math.sin(t * 0.6 + s.t) * 0.8, Math.cos(a) * s.r, s.s, s.s * 1.6, s.s); } shard.flush();
    for (let i = 0; i < ships.length; i++) { const s = ships[i], a = s.a + (hero ? t * s.w : Math.sin(t * s.w + i) * 0.35); Quaternion.RotationYawPitchRollToRef(a + (s.w > 0 ? Math.PI / 2 : -Math.PI / 2), 0, Math.sin(t * 0.4 + i) * 0.03, q); put(ship, i, Math.sin(a) * s.r, s.y + Math.sin(t * 0.3 + i) * 1.5, Math.cos(a) * s.r, s.s, s.s, s.s); } ship.flush();
    for (let i = 0; i < birds.length; i++) { const b = birds[i], a = b.a + t * b.w * (hero ? 1 : 0.3); Quaternion.RotationYawPitchRollToRef(a + Math.PI / 2, 0, 0, q); put(bird, i, Math.sin(a) * b.r, b.y + Math.sin(t * 0.5 + b.t) * 1.2, Math.cos(a) * b.r, 1.5, 2.4 * Math.sin(t * 6 + b.t), 1.5); } bird.flush();
    halo.update(t); fall.setFloat('uT', t); if (scene.activeCamera) fall.setVector3('uCam', scene.activeCamera.globalPosition);
  };
  update(0, 0);
  return { root, update, dispose() { /* skip when the sky went first and already restored the look */ if (hero && toonLook.mistDensity === 0.0007 && scene.fogDensity === 0.0017) { toonLook.mistDensity = mist; toonLook.mistFalloff = mistF; scene.fogDensity = fogD; } all.forEach((m) => m.dispose()); halo.dispose(); Object.values(mats).forEach((m) => m.dispose()); [tS, tG, tR, tW, bS, bR].forEach((t) => t.dispose()); root.dispose(); } };
}
