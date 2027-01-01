import { Color3, type Mesh } from '@babylonjs/core';
import { groundAt } from '../core/height';
import { DUMMIES, LODGES, POLES } from '../core/lodge';
import type { FloorId } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon } from '../render/toon';
import { ring } from './camp';
import { barkTex } from './dungeon-tex';
import { bindFx, Flames, Glows, newMood, type FlameSpot } from './flame';
import { Bag, Geo, hex, lerp, noise, rng, type P, type RGB } from './floor22geo';
import { dataTex, rockTex } from './textures2';

export interface LodgeWorld { update(time: number): void; dispose(): void }
const TAU = Math.PI * 2, GOLD = '#d8a84c';
const LOOK: Record<FloorId, { wall: string; beam: string; roof: string; stone: RGB; flag: string; soil: RGB; light: string }> = {
  1: { wall: '#ead9b8', beam: '#7a5236', roof: '#3f6494', stone: [0.72, 0.66, 0.58], flag: '#a8332f', soil: [0.72, 0.58, 0.42], light: '#ffcf7a' },
  22: { wall: '#b9b58f', beam: '#5f4a36', roof: '#3f7564', stone: [0.5, 0.56, 0.5], flag: '#2f7f86', soil: [0.42, 0.4, 0.3], light: '#ffdc94' },
  41: { wall: '#b7c2c6', beam: '#5a4438', roof: '#dfe8f0', stone: [0.6, 0.66, 0.72], flag: '#a8432f', soil: [0.78, 0.84, 0.9], light: '#ffcf7a' },
  75: { wall: '#8d87a0', beam: '#4a4052', roof: '#51457c', stone: [0.5, 0.48, 0.58], flag: '#6a4a9c', soil: [0.4, 0.38, 0.46], light: '#ffc070' },
};
/** The guild lodge of a floor: hall, yard, fire, mission board, straw dummies and standards. */
export function buildLodge(stage: Stage, floor: FloorId): LodgeWorld {
  const { scene } = stage, L = LODGES[floor], T = LOOK[floor], bag = new Bag(stage), wood = new Geo(), rock = new Geo(), paint = new Geo(), lit = new Geo(), flames: FlameSpot[] = [], r = rng(410 + floor); wood.uv = 0.7; rock.uv = 0.45;
  const { w, d, cz } = L, X = L.x, Z = L.z, W = w / 2, back = cz - d / 2, front = cz + d / 2, H = 2.75, top = H + w * 0.34, beam = hex(T.beam, 1.5);
  // Stands level on the highest ground under it, on a stone footing that goes down into the slope.
  let y = -1e9; for (let i = 0; i <= 6; i++) for (const z of [back, cz, front]) y = Math.max(y, groundAt(X - W + (w * i) / 6, Z + z)); y += 0.16;
  const all = [wood, rock, paint, lit], local = (x = 0, h = 0, z = 0, ry = 0) => { for (const g of all) g.at(X + x, y + h, Z + z, ry); };
  local(); rock.tint(T.stone).box(0, -2.6, cz, w + 0.5, 2.6, d + 0.5, { jitter: 0.02 }); wood.tint(beam, 0.95); for (let i = 0; i < 9; i++) wood.box(-W + (w * (i + 0.5)) / 9, 0, cz, w / 9 - 0.02, 0.06, d + 0.3);
  const gf = groundAt(X, Z + front + 0.6), steps = Math.max(1, Math.min(5, Math.ceil((y - gf) / 0.2))); for (let i = 0; i < steps; i++) rock.tint(T.stone, 0.96).box(0, -0.2 * (i + 1) - 0.5, front + 0.4 + i * 0.28, 2.4, 0.5, 0.34, { jitter: 0.012 });

  // ---------- walls, frame and roof ----------
  paint.tint(T.wall).box(0, 0.05, back + 0.09, w - 0.1, H, 0.16); for (const s of [-1, 1]) paint.box(s * (W - 0.09), 0.05, cz, 0.16, H, d - 0.1);
  for (const z of [back, front]) paint.flat([[-W, H, z], [W, H, z], [0, top, z]], [0, 0, z < cz ? -1 : 1]).flat([[-W, H, z + (z < cz ? 0.02 : -0.02)], [W, H, z + (z < cz ? 0.02 : -0.02)], [0, top, z + (z < cz ? 0.02 : -0.02)]], [0, 0, z < cz ? 1 : -1]);
  wood.tint(beam); const post = (x: number, z: number, k = 0.13) => { wood.box(x, 0, z, k * 2, H, k * 2); rock.tint(T.stone, 0.9).box(x, 0, z, k * 3, 0.28, k * 3); };
  for (const x of [-W, W]) for (const z of [back, front]) post(x, z); for (const x of [-w * 0.2, w * 0.2]) { post(x, front, 0.11); for (const s of [-1, 1]) wood.beam([x + s * 0.55, H, front], [x, H - 0.6, front], 0.06, 6); }
  for (const z of [back, front]) { wood.box(0, H - 0.1, z, w + 0.3, 0.24, 0.26); for (const s of [-1, 1]) wood.beam([s * (W + 0.45), H - 0.3, z], [0, top + 0.08, z], 0.11, 6); wood.beam([0, H, z + (z < cz ? -0.02 : 0.02)], [0, top, z], 0.08, 6); }
  for (const s of [-1, 1]) { wood.box(s * W, H - 0.1, cz, 0.26, 0.24, d); for (const t of [0.33, 0.66]) wood.box(s * W, 0, back + d * t, 0.18, H, 0.18); }
  const rows = 9, out = 0.5, slope = (top - H) / W;
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) { // shingles, each row lying on the one below
    const a = i / rows, b = (i + 1) / rows, x0 = (W + out) * (1 - a), x1 = (W + out) * (1 - b) - 0.05, h = (x: number) => H + (W - Math.max(0, x)) * slope + 0.16, n = Math.round((d + 1) / 0.42);
    for (let q = 0; q < n; q++) { const z0 = back - 0.5 + ((d + 1) * q) / n, z1 = back - 0.5 + ((d + 1) * (q + 1)) / n - 0.012, k = 0.8 + r() * 0.36, low = h(x0) + 0.055 + r() * 0.015; paint.tint(T.roof, k).flat([[s * x0, low, z0], [s * x0, low, z1], [s * x1, h(x1), z1], [s * x1, h(x1), z0]], [s * slope, 1, 0]).tint(T.roof, k * 0.6).flat([[s * x0, low, z0], [s * x0, low, z1], [s * x0, low - 0.07, z1], [s * x0, low - 0.07, z0]], [s, 0, 0]); }
    wood.tint(beam, 0.8).flat([[s * x0, h(x0) - 0.03, back - 0.5], [s * x0, h(x0) - 0.03, front + 0.5], [s * x1, h(x1) - 0.03, front + 0.5], [s * x1, h(x1) - 0.03, back - 0.5]], [0, -1, 0]);
  }
  wood.tint(beam).box(0, top + 0.1, cz, 0.3, 0.16, d + 1.1); for (const z of [back - 0.55, front + 0.55]) wood.beam([-0.28, top, z], [0.34, top + 0.55, z], 0.05, 6).beam([0.28, top, z], [-0.34, top + 0.55, z], 0.05, 6);

  // ---------- the sign: a ring with a tower in it ----------
  const ey = H + (top - H) * 0.4, er = Math.min(0.55, (top - H) * 0.3), disc = (x: number, h: number, z: number, q: number, c: string, k = 1) => paint.tint(c, k).flat(Array.from({ length: 22 }, (_, i): P => [x + Math.sin((i / 22) * TAU) * q, h + Math.cos((i / 22) * TAU) * q, z]), [0, 0, 1]);
  const mark = (x: number, h: number, z: number, q: number, c = GOLD) => { paint.tint(c); const f = (a: [number, number][]) => paint.flat(a.map(([u, v]): P => [x + u * q, h + v * q, z]), [0, 0, 1]); f([[-0.16, -0.62], [0.16, -0.62], [0.09, 0.3], [-0.09, 0.3]]); f([[-0.17, 0.3], [0.17, 0.3], [0, 0.72]]); for (const s of [-1, 1]) f([[s * 0.2, -0.1], [s * 0.66, 0.3], [s * 0.2, 0.08]]); };
  wood.tint(beam); disc(0, ey, front + 0.1, er * 1.18, GOLD); disc(0, ey, front + 0.12, er, T.flag); mark(0, ey, front + 0.14, er);

  // ---------- inside ----------
  paint.tint(T.flag).sheet(6, 8, (u, v) => [lerp(-0.8, 0.8, u), lerp(H - 0.25, 0.85 - 0.25 * (1 - Math.abs(u * 2 - 1)), v), back + 0.24 + Math.sin(u * 11) * 0.03 * v], [0, 0, 1], { both: true }); mark(0, 1.85, back + 0.3, 0.52);
  wood.tint(beam, 1.1).box(0, 0.78, cz - 0.1, w * 0.42, 0.09, 0.75); for (const s of [-1, 1]) wood.box(s * w * 0.17, 0, cz - 0.1, 0.12, 0.78, 0.6); paint.tint('#e9dcb8').box(-0.35, 0.87, cz - 0.05, 0.62, 0.012, 0.42).tint('#8a3f34').box(0.5, 0.87, cz - 0.1, 0.22, 0.07, 0.3).tint('#3f6a7c').box(0.5, 0.94, cz - 0.1, 0.2, 0.06, 0.28);
  for (const s of [-1, 1]) { wood.tint(beam, 0.9).box(s * (W - 0.55), 0, back + 0.55, 0.7, 0.55, 0.55); paint.tint(GOLD).box(s * (W - 0.55), 0.22, back + 0.84, 0.72, 0.06, 0.02); for (let k = 0; k < 3; k++) { const x = s * (w * 0.2 + k * 0.28); if (Math.abs(x) > W - 0.3) continue; wood.tint('#8a6a4a').beam([x, 0.5, back + 0.24], [x, 2.25, back + 0.22], 0.022, 6); paint.tint('#c3cad4').lathe(x, 2.25, back + 0.22, [[0.04, 0], [0.05, 0.06], [0, 0.34]], 6); } }
  const lamp = (x: number, h: number, z: number) => { wood.tint('#3a3430').beam([x, h + 0.55, z], [x, h + 0.26, z], 0.012, 4).box(x, h + 0.2, z, 0.2, 0.05, 0.2).box(x, h - 0.1, z, 0.2, 0.05, 0.2); lit.tint(T.light).box(x, h - 0.05, z, 0.13, 0.24, 0.13); };
  for (const x of [-w * 0.2, w * 0.2]) lamp(x, H - 0.72, front + 0.3); lamp(0, H - 0.5, cz + 0.2);

  // ---------- the yard ----------
  const on = (x: number, z: number, ry = 0, up = 0) => { const h = groundAt(x, z) + up; for (const g of all) g.at(x, h, z, ry); };
  ring(rock, wood, X, groundAt(X, Z), Z, 0.8); for (const [x, z, h, q] of [[0, 0, 1, 0.42], [0.16, 0.1, 0.7, 0.3], [-0.17, 0.06, 0.78, 0.3], [0.03, -0.16, 0.6, 0.28]] as const) flames.push({ x: X + x, y: groundAt(X, Z) + 0.16, z: Z + z, h, w: q, warm: true });
  for (const a of [1.05, -1.05, 3.1]) { const q = 1.75; on(X + Math.sin(a) * q, Z + Math.cos(a) * q, a + Math.PI / 2, 0.16); wood.tint([0.62, 0.45, 0.31]).beam([0, 0, -0.7], [0, 0, 0.7], 0.19, 12); }
  // Mission board: a little roof over pinned notices.
  on(L.board.x, L.board.z - 0.35); wood.tint(beam); for (const s of [-1, 1]) wood.beam([s * 0.72, -0.4, 0], [s * 0.72, 2.15, 0], 0.07, 8); wood.tint(beam, 1.15).box(0, 0.75, 0, 1.4, 1.15, 0.07); for (const s of [-1, 1]) wood.tint(beam, 0.9).flat([[-0.95, 2.05, s * 0.36], [0.95, 2.05, s * 0.36], [0.95, 2.36, 0], [-0.95, 2.36, 0]], [0, 1, s]).flat([[-0.95, 2.04, s * 0.36], [0.95, 2.04, s * 0.36], [0.95, 2.35, 0], [-0.95, 2.35, 0]], [0, -1, 0]);
  for (let i = 0; i < 7; i++) { const x = -0.48 + (i % 4) * 0.32 + (i > 3 ? 0.15 : 0), h = i > 3 ? 1.05 : 1.56, t = (r() - 0.5) * 0.16, c = Math.cos(t), s = Math.sin(t), q = (u: number, v: number): P => [x + u * c - v * s, h + u * s + v * c, 0.045]; paint.tint(['#f2e6c4', '#e9d6a8', '#f4ecd6', '#e2c9a0'][i % 4]).flat([q(-0.12, -0.17), q(0.12, -0.17), q(0.12, 0.16), q(-0.12, 0.16)], [0, 0, 1]); paint.tint(i === 2 ? '#b0352c' : '#8a7a62').flat([q(-0.07, 0.05), q(0.07, 0.05), q(0.07, 0.07), q(-0.07, 0.07)].map(([a, b]): P => [a, b, 0.05]), [0, 0, 1]); }
  // Straw men to hit, each with a battered shield.
  for (const p of DUMMIES(L)) { on(p.x, p.z, Math.PI / 2 + 0.2 * r()); wood.tint([0.6, 0.45, 0.32]).beam([0, -0.3, 0], [0, 1.75, 0], 0.055, 8).beam([-0.55, 1.28, 0], [0.55, 1.28, 0], 0.045, 8); paint.tint('#d9b866').lathe(0, 0.72, 0, [[0.05, 0], [0.2, 0.05], [0.17, 0.3], [0.24, 0.55], [0.1, 0.72]], 12).tint('#cfab58').lathe(0, 1.46, 0, [[0.04, 0], [0.14, 0.08], [0.14, 0.2], [0.02, 0.32]], 10).tint(T.flag).lathe(0, 1.05, 0, [[0.215, 0], [0.245, 0.03], [0.245, 0.09], [0.215, 0.12]], 12); }
  // Standards at the way in.
  for (const [i, p] of POLES(L).entries()) { on(p.x, p.z); wood.tint(beam).beam([0, -0.4, 0], [0, 4.5, 0], 0.06, 8).beam([-0.5, 4.2, 0], [0.5, 4.2, 0], 0.035, 6); paint.tint(GOLD).lathe(0, 4.5, 0, [[0.03, 0], [0.09, 0.06], [0.02, 0.3]], 8); const flag = (u: number, v: number, o = 0): P => [lerp(-0.42, 0.42, u), lerp(4.16, 2.6 - 0.3 * (1 - Math.abs(u * 2 - 1)), v), Math.sin(u * 5 + v * 4 + i) * 0.07 * v + o];
    paint.sheet(6, 10, flag, [0, 0, 1], { both: true, col: (_p, _n, u, v) => (u < 0.1 || u > 0.9 || v > 0.92 ? hex(GOLD) : hex(T.flag, 0.92 + 0.16 * Math.sin(u * 5 + v * 4 + i))) }); mark(0, 3.48, 0.09, 0.4); }
  // Barrels and a crate against the left wall.
  for (const [dx, dz, s] of [[0.45, -0.1, 1], [0.95, 0.35, 0.85]]) { on(X - W - dx, Z + front + dz); wood.tint([0.66, 0.47, 0.32]).lathe(0, 0, 0, [[0.25 * s, 0], [0.33 * s, 0.35 * s], [0.25 * s, 0.75 * s], [0.02, 0.75 * s]], 12); paint.tint('#6a6660').lathe(0, 0.14 * s, 0, [[0.3 * s, 0], [0.31 * s, 0.05]], 12).lathe(0, 0.55 * s, 0, [[0.305 * s, 0], [0.295 * s, 0.05]], 12); }
  const soil = new Geo(); soil.at(X, 0, Z).sheet(40, 9, (u, v) => { const a = u * TAU, q = v * L.r * (0.86 + noise(Math.sin(a) * 2 + 4, Math.cos(a) * 2) * 0.2), px = Math.sin(a) * q, pz = Math.cos(a) * q; return [px, groundAt(X + px, Z + pz) + 0.06 - v ** 6 * 0.1, pz]; }, [0, 1, 0], { loop: true, col: (p) => { const k = 0.82 + noise(p[0] * 1.3, p[2] * 1.3) * 0.34; return [T.soil[0] * k, T.soil[1] * k, T.soil[2] * k]; } });

  const bark = barkTex(scene), st = rockTex(scene); for (const s of [bark, st]) { bag.add(s.map); bag.add(s.bump); } const put = (g: Geo, name: string, mat: Parameters<Geo['build']>[1], cast = true): Mesh => bag.still(g.build(name, bag.add(mat), scene), { cast });
  if (floor !== 75) /* the seventy-fifth is paved */ put(soil, 'ldSoil', toon(scene, 'ldSoil', '#ffffff', { rough: 1 }), false); put(wood, 'ldWood', toon(scene, 'ldWood', '#ffffff', { map: bark.map, bump: bark.bump, rough: 0.9 })); put(rock, 'ldRock', toon(scene, 'ldRock', '#ffffff', { map: st.map, bump: st.bump, rough: 0.9 }));
  put(paint, 'ldPaint', toon(scene, 'ldPaint', '#ffffff', { rough: 0.85, rim: 0.2 })); const bulbs = glow(scene, 'ldLight', '#ffffff'); bulbs.emissiveColor = Color3.FromHexString(T.light); put(lit, 'ldLit', bulbs, false);
  const mood = newMood(), fire = new Flames(bag, mood, dataTex(scene), flames), halo = new Glows(bag, mood, 'ldHalo', 'up', [{ x: X, y: groundAt(X, Z) + 0.6, z: Z, s: 2.2, c: [1, 0.5, 0.17], a: 0.4 }, ...[-w * 0.2, w * 0.2].map((x) => ({ x: X + x, y: y + H - 0.65, z: Z + front + 0.3, s: 1, c: [1, 0.66, 0.3] as RGB, a: 0.35 }))]);
  return { update(time) { const cam = scene.activeCamera; if (!cam) return; const near = Math.hypot(cam.globalPosition.x - X, cam.globalPosition.z - Z) < 70; if (!near) return; mood.time = time; bindFx(bag, time, cam.globalPosition); fire.update(); halo.update(); }, dispose() { bag.dispose(); } };
}
