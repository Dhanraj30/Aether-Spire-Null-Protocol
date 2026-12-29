import { Geo, hex, lerp, noise, rng, type P, type RGB } from './floor22geo';
import type { FlameSpot, Puff } from './flame';
import type { Circle } from '../core/types';

/** Merged builders for Pinewatch Camp and the boardwalk. Everything is added to one Geo per material. */
export interface Kit22 {
  wood: Geo; stone: Geo; roof: Geo; cloth: Geo; glass: Geo;
  flames: FlameSpot[]; halos: Puff[]; pools: Puff[]; colliders: Circle[]; lamps: { x: number; y: number; z: number; r: number; k: number; ch: 0 | 1 }[];
}
const LOG = '#a9764c', DARK = '#6d4a35', PALE = '#c99f6b', WARM: RGB = [1, 0.62, 0.24];

/** World position of a local offset, matching Geo.at(x, 0, z, ry). */
const put = (x: number, z: number, ry: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];

export function lantern(k: Kit22, x: number, y: number, z: number, s = 1) {
  k.wood.at(x, y, z).tint('#4a3a36').box(0, 0.42 * s, 0, 0.36 * s, 0.1 * s, 0.36 * s, { top: 0.3 }).box(0, -0.06 * s, 0, 0.3 * s, 0.06 * s, 0.3 * s);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.wood.box(a * 0.12 * s, 0, b * 0.12 * s, 0.035 * s, 0.42 * s, 0.035 * s);
  k.glass.at(x, y, z).tint([1, 0.8, 0.45]).box(0, 0.02 * s, 0, 0.2 * s, 0.38 * s, 0.2 * s);
  k.halos.push({ x, y: y + 0.2, z, s: 1.5 * s, c: WARM, a: 0.5 }); k.lamps.push({ x, y: y + 0.1, z, r: 6.5, k: 0.55, ch: 1 });
}
export function lampPost(k: Kit22, x: number, z: number, ry: number, h = 3.1) {
  k.wood.at(x, 0, z, ry).tint(DARK).beam([0, -0.4, 0], [0.05, h, 0], 0.11, 6, 0.08).beam([-0.12, h - 0.25, 0], [0.85, h - 0.1, 0], 0.055, 5).beam([0.03, h - 0.85, 0], [0.55, h - 0.16, 0], 0.04, 4, 0.04, false).tint('#4a3a36').beam([0.72, h - 0.12, 0], [0.72, h - 0.42, 0], 0.015, 3, 0.015, false);
  const [lx, lz] = put(x, z, ry, 0.72, 0); lantern(k, lx, h - 0.92, lz); k.pools.push({ x: lx, y: 0.03, z: lz, s: 3, c: WARM, a: 0.22 }); k.stone.at(x, 0, z).tint('#8f9694'); for (let q = 0; q < 4; q++) k.stone.rock(Math.cos(q * 1.6) * 0.24, 0.02, Math.sin(q * 1.6) * 0.24, 0.2, { seed: x + q, detail: 0 });
  k.colliders.push({ x, z, r: 0.25 });
}
/** Log cabin, door on local +z. */
export function cabin(k: Kit22, x: number, z: number, ry: number, w: number, d: number, o: { chimney?: boolean; seed?: number } = {}) {
  const W = k.wood, r = rng(o.seed ?? 3), n = 9, lr = 0.17; W.at(x, 0, z, ry);
  k.stone.at(x, 0, z, ry).tint('#8f948f'); for (let q = -3; q <= 3; q++) for (const s of [-1, 1]) { k.stone.rock(q / 3 * w / 2, 0.08, s * d / 2, 0.36, { seed: q * 3 + s, detail: 0, moss: hex('#6f8f4a') }); k.stone.rock(s * w / 2, 0.08, q / 3 * d / 2, 0.36, { seed: q * 5 + s, detail: 0 }); }
  for (let q = 0; q < n; q++) {
    const y = 0.3 + q * lr * 1.86, v = 0.86 + r() * 0.25; W.tint(LOG, v);
    W.beam([-w / 2 - 0.35, y, -d / 2], [w / 2 + 0.35, y, -d / 2], lr, 7); W.beam([-w / 2, y + lr * 0.9, -d / 2 - 0.35], [-w / 2, y + lr * 0.9, d / 2 + 0.35], lr, 7); W.beam([w / 2, y + lr * 0.9, -d / 2 - 0.35], [w / 2, y + lr * 0.9, d / 2 + 0.35], lr, 7);
    if (y < 2.25) { W.beam([-w / 2 - 0.35, y, d / 2], [-0.62, y, d / 2], lr, 7).beam([0.62, y, d / 2], [w / 2 + 0.35, y, d / 2], lr, 7); } else W.beam([-w / 2 - 0.35, y, d / 2], [w / 2 + 0.35, y, d / 2], lr, 7);
  }
  W.tint('#3a2822').box(0, 0, d / 2 - 0.12, 1.3, 2.3, 0.1).tint(DARK, 1.1).box(0, 0.12, d / 2 + 0.02, 1.0, 2.05, 0.1).tint(PALE).box(-0.66, 0.05, d / 2 + 0.08, 0.16, 2.3, 0.3).box(0.66, 0.05, d / 2 + 0.08, 0.16, 2.3, 0.3).box(0, 2.26, d / 2 + 0.08, 1.6, 0.18, 0.34);
  W.tint('#4a3a36').box(0, 0.6, d / 2 + 0.09, 0.96, 0.07, 0.04).box(0, 1.6, d / 2 + 0.09, 0.96, 0.07, 0.04); k.glass.at(x, 0, z, ry).tint([1, 0.8, 0.45]).box(0.34, 1.1, d / 2 + 0.1, 0.08, 0.08, 0.06);
  const win = (wx: number, wz: number, side: boolean) => { const g = k.glass.at(x, 0, z, ry), a = 0.52, sx = side ? 0.05 : a * 2, sz = side ? a * 2 : 0.05; g.tint([1, 0.76, 0.4]).box(wx, 1.15, wz, sx, 0.9, sz); const t = W.tint(PALE); if (side) { t.box(wx, 1.05, wz, 0.2, 0.12, 1.3).box(wx, 2.02, wz, 0.2, 0.12, 1.3).box(wx, 1.1, wz - 0.58, 0.18, 1, 0.12).box(wx, 1.1, wz + 0.58, 0.18, 1, 0.12).box(wx, 1.15, wz, 0.12, 0.9, 0.06).box(wx, 1.56, wz, 0.12, 0.06, 1.04); } else { t.box(wx, 1.05, wz, 1.3, 0.12, 0.26).box(wx, 2.02, wz, 1.3, 0.12, 0.2).box(wx - 0.58, 1.1, wz, 0.12, 1, 0.18).box(wx + 0.58, 1.1, wz, 0.12, 1, 0.18).box(wx, 1.15, wz, 0.06, 0.9, 0.12).box(wx, 1.56, wz, 1.04, 0.06, 0.12); } };
  if (w > 4.4) { win(-w / 2 + 1.05, d / 2 + 0.16, false); win(w / 2 - 1.05, d / 2 + 0.16, false); } win(w / 2 + 0.16, 0, true); win(-w / 2 - 0.16, 0, true);
  const [gx, gz] = put(x, z, ry, 0, d / 2 + 1.6); k.pools.push({ x: gx, y: 0.03, z: gz, s: 3.2, c: WARM, a: 0.16 }); k.lamps.push({ x: gx, y: 1.8, z: gz, r: 5, k: 0.5, ch: 1 });
  // Gables, roof with a sagging ridge, exposed rafters.
  const rh = w * 0.52, ov = 0.85, base = 0.3 + n * lr * 1.86; for (const s of [-1, 1]) for (let q = 0; q < 9; q++) { const a = -w / 2 + q * w / 9, b = a + w / 9, hy = (t: number) => base + rh * (1 - Math.abs(t) / (w / 2)); W.tint(LOG, 0.8 + r() * 0.25).flat([[a + 0.02, base - 0.15, s * d / 2], [b - 0.02, base - 0.15, s * d / 2], [b - 0.02, hy(b), s * d / 2], ...(a < 0 && b > 0 ? [[0, base + rh, s * d / 2] as P] : []), [a + 0.02, hy(a), s * d / 2]], [0, 0, s]); }
  k.roof.at(x, 0, z, ry); k.roof.uv = 0.4; const sag = (v: number) => -Math.sin(v * Math.PI) * 0.16;
  for (const s of [-1, 1]) for (const lay of [0, 1]) k.roof.sheet(5, 7, (u, v) => { const e = u * (w / 2 + ov), y = base + rh + 0.24 - u * (w / 2 + ov) * (rh / (w / 2)) + Math.sin(u * 3.1) * -0.1 + u * u * 0.22 - lay * 0.2 + sag(v); return [s * e, y, lerp(-d / 2 - ov, d / 2 + ov, v)]; }, [s * 0.5, lay ? -1 : 1, 0], { uv: (u, v) => [v * (d + 2 * ov) * 0.4, (1 - u) * (w / 2 + ov) * 0.45], col: (p, _n) => { if (lay) return hex('#4d4644'); const m = noise(p[0] * 0.9 + x, p[2] * 0.9 + z), c = m > 0.56 ? hex('#7f9450') : hex('#75808c'); const q = 0.92 + noise(p[0] * 3, p[2] * 3) * 0.25; return [c[0] * q, c[1] * q, c[2] * q]; } });
  W.tint(DARK, 1.15); for (const s of [-1, 1]) { for (const e of [-1, 1]) W.beam([0, base + rh + 0.1, s * (d / 2 + ov)], [e * (w / 2 + ov), base + rh + 0.1 - (w / 2 + ov) * rh / (w / 2) + 0.12, s * (d / 2 + ov)], 0.11, 5); W.beam([0, base + rh, s * (d / 2 + ov + 0.3)], [0, base + rh, 0], 0.13, 6); }
  if (o.chimney) { k.stone.tint('#9a9a94'); let y = 0; for (let q = 0; q < 14; q++) { const s = q < 5 ? 1.25 - q * 0.05 : 0.86; k.stone.at(x, 0, z, ry).box(w / 2 + 0.55 + (r() - 0.5) * 0.05, y, -d * 0.2, s, 0.42, s, { jitter: 0.045 }); y += 0.42; } k.stone.tint('#77797c').box(w / 2 + 0.55, y, -d * 0.2, 1.1, 0.16, 1.1); }
  const [lx, lz] = put(x, z, ry, 1.0, d / 2 + 0.42); lantern(k, lx, 1.7, lz, 0.8);
  const step = Math.min(w, d) / 2; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const [cx, cz] = put(x, z, ry, a * (w / 2 - step * 0.55), b * (d / 2 - step * 0.55)); if (a || b || w > 5) k.colliders.push({ x: cx, z: cz, r: step * 0.72 }); }
}
export function tent(k: Kit22, x: number, z: number, ry: number, col: string, trim: string) {
  const C = k.cloth.at(x, 0, z, ry), a = hex(col), b = hex(trim); const hy = 2.35, hw = 1.75, dp = 2.1;
  for (const s of [-1, 1]) for (const lay of [0, 1]) C.sheet(8, 8, (u, v) => { const e = u * hw * 1.12, t = lerp(-dp, dp, v), wr = Math.sin(v * 18 + s) * 0.03 * u; return [s * (e + Math.sin(u * Math.PI) * -0.2), hy - u * hy * 0.98 + Math.sin(v * Math.PI) * -0.14 * (1 - u) + wr - lay * 0.03, t]; }, [s, lay ? -0.8 : 0.8, 0], { col: (_p, _n, u, v) => { const st = Math.floor(v * 8) % 4 === 1 || u > 0.86; const c = st ? b : a, q = lay ? 0.62 : 1; return [c[0] * q, c[1] * q, c[2] * q]; } });
  C.tint(a, 0.75).flat([[-hw, 0.02, -dp + 0.05], [hw, 0.02, -dp + 0.05], [0, hy - 0.05, -dp + 0.05]], [0, 0, -1]).flat([[-hw * 1.02, 0.02, dp - 0.1], [-0.55, 0.02, dp + 0.2], [0, hy - 0.05, dp - 0.1]], [0, 0, 1]).flat([[hw * 1.02, 0.02, dp - 0.1], [0.75, 0.02, dp + 0.25], [0, hy - 0.05, dp - 0.1]], [0, 0, 1]);
  C.tint('#4a4152').flat([[-hw, 0.03, -dp + 0.1], [hw, 0.03, -dp + 0.1], [0, hy - 0.1, -dp + 0.1]], [0, 0, 1]).tint('#b4584c').box(-0.6, 0.02, -0.2, 0.9, 0.2, 2).tint('#e7dcc4').box(-0.6, 0.2, -1.0, 0.8, 0.14, 0.4);
  k.wood.at(x, 0, z, ry).tint(PALE); for (const s of [-1, 1]) for (const e of [-1, 1]) k.wood.beam([e * hw * 1.1, 0, s * (dp + 0.12)], [-e * 0.18, hy + 0.35, s * (dp + 0.12)], 0.055, 5); k.wood.beam([0, hy + 0.08, -dp - 0.4], [0, hy + 0.08, dp + 0.4], 0.05, 5);
  for (const s of [-1, 1]) for (const t of [-1, 0, 1]) { k.wood.tint('#d8c8a0').beam([s * hw * 1.05, 0.2, t * dp * 0.8], [s * (hw + 0.8), 0, t * dp * 0.9], 0.014, 3, 0.014, false); k.wood.tint(DARK).beam([s * (hw + 0.8), -0.1, t * dp * 0.9], [s * (hw + 0.86), 0.18, t * dp * 0.9], 0.03, 4); }
  for (const t of [-1.1, 0, 1.1]) { const [cx, cz] = put(x, z, ry, 0, t); k.colliders.push({ x: cx, z: cz, r: 1.5 }); }
}
export function barrel(k: Kit22, x: number, z: number, s = 1, y = 0) {
  k.wood.at(x, y, z, x * 3).tint('#b58455').lathe(0, 0, 0, [[0.27 * s, 0], [0.34 * s, 0.22 * s], [0.36 * s, 0.42 * s], [0.34 * s, 0.62 * s], [0.27 * s, 0.84 * s]], 10).tint('#8a6242').lathe(0, 0, 0, [[0.27 * s, 0.8 * s], [0, 0.8 * s]], 10).tint('#4b4650');
  for (const h of [0.16, 0.66]) k.wood.lathe(0, 0, 0, [[0.345 * s, h * s], [0.36 * s, (h + 0.035) * s], [0.345 * s, (h + 0.07) * s]], 10); if (y === 0) k.colliders.push({ x, z, r: 0.4 * s });
}
export function crate(k: Kit22, x: number, z: number, s: number, ry: number, y = 0) {
  const W = k.wood.at(x, y, z, ry).tint(PALE, 0.95).box(0, 0, 0, s, s, s); W.tint('#8d6544'); for (const a of [-1, 1]) { for (const b of [-1, 1]) W.box(a * s * 0.47, 0, b * s * 0.47, s * 0.12, s * 1.02, s * 0.12); W.box(0, 0.0, a * s * 0.5, s * 0.9, s * 0.12, 0.04).box(0, s * 0.88, a * s * 0.5, s * 0.9, s * 0.12, 0.04).box(a * s * 0.5, 0, 0, 0.04, s * 0.12, s * 0.9).box(a * s * 0.5, s * 0.88, 0, 0.04, s * 0.12, s * 0.9); } if (y === 0) k.colliders.push({ x, z, r: s * 0.62 });
}
export function campfire(k: Kit22, x: number, z: number) {
  const S = k.stone.at(x, 0, z); for (let q = 0; q < 11; q++) { const g = q / 11 * 6.283; S.tint('#8b8f92', 0.9 + (q % 3) * 0.1).rock(Math.cos(g) * 0.95, 0.1, Math.sin(g) * 0.95, 0.25, { seed: q, detail: 0 }); }
  S.tint('#3b3338').lathe(0, 0, 0, [[0.85, 0.03], [0.5, 0.1], [0, 0.12]], 10);
  const W = k.wood.at(x, 0, z); for (let q = 0; q < 6; q++) { const g = q * 1.05; W.tint(q % 2 ? '#5a3c30' : '#7a5038').beam([Math.cos(g) * 0.65, 0.08, Math.sin(g) * 0.65], [Math.cos(g + 2.8) * 0.12, 0.62, Math.sin(g + 2.8) * 0.12], 0.075, 6); }
  k.flames.push({ x, y: 0.12, z, h: 1.7, w: 0.8, warm: true }, { x: x + 0.22, y: 0.1, z: z + 0.12, h: 1.05, w: 0.5, warm: true }, { x: x - 0.24, y: 0.1, z: z - 0.05, h: 0.95, w: 0.45, warm: true });
  k.halos.push({ x, y: 0.8, z, s: 3.6, c: WARM, a: 0.45 }); k.pools.push({ x, y: 0.035, z, s: 5.2, c: WARM, a: 0.4 }); k.lamps.push({ x, y: 1.1, z, r: 9, k: 1.0, ch: 1 }); k.colliders.push({ x, z, r: 1.15 });
  // Cooking tripod and log seats.
  W.tint(DARK); for (let q = 0; q < 3; q++) { const g = q * 2.094 + 0.5; W.beam([Math.cos(g) * 1.25, 0, Math.sin(g) * 1.25], [Math.cos(g) * -0.08, 2.35, Math.sin(g) * -0.08], 0.045, 5); } W.tint('#3d3a44').beam([0, 2.2, 0], [0, 1.45, 0], 0.012, 3, 0.012, false).lathe(0, 1.02, 0, [[0.05, 0], [0.27, 0.08], [0.32, 0.24], [0.27, 0.4], [0.31, 0.44]], 10);
  for (const [g, L] of [[0.4, 2.1], [2.3, 1.9], [4.1, 2.2]] as const) { const cx = Math.cos(g) * 2.55, cz = Math.sin(g) * 2.55, tx = -Math.sin(g) * L / 2, tz = Math.cos(g) * L / 2; W.tint(LOG, 0.95).beam([cx - tx, 0.24, cz - tz], [cx + tx, 0.24, cz + tz], 0.25, 9); k.colliders.push({ x: x + cx, z: z + cz, r: 0.55 }); }
}
export function dryingRack(k: Kit22, x: number, z: number, ry: number) {
  const W = k.wood.at(x, 0, z, ry).tint(PALE); for (const s of [-1, 1]) for (const e of [-1, 1]) W.beam([s * 1.5, 0, e * 0.5], [s * 1.5, 2.15, -e * 0.1], 0.05, 5); W.beam([-1.8, 1.98, 0], [1.8, 1.98, 0], 0.045, 5).beam([-1.6, 1.2, 0.2], [1.6, 1.2, 0.2], 0.035, 4);
  const C = k.cloth.at(x, 0, z, ry); for (let q = 0; q < 9; q++) { const h = -1.3 + q * 0.325, c = q % 3 === 0 ? '#c8785a' : q % 3 === 1 ? '#8fb0b4' : '#a9b36a'; C.tint(c); const fish: P[] = [[h, 1.94, 0], [h + 0.09, 1.72, 0], [h + 0.03, 1.42, 0], [h + 0.1, 1.3, 0], [h - 0.1, 1.3, 0], [h - 0.03, 1.42, 0], [h - 0.09, 1.72, 0]]; for (const s of [1, -1]) C.flat(fish.map((p): P => [p[0], p[1], 0.012 * s]), [0, 0, s]); }
  for (const s of [-1, 0, 1]) k.colliders.push({ x: x + Math.cos(ry) * s * 1.2, z: z - Math.sin(ry) * s * 1.2, r: 0.6 });
}
export function woodpile(k: Kit22, x: number, z: number, ry: number) {
  const W = k.wood.at(x, 0, z, ry), r = rng(8); for (let y = 0; y < 5; y++) for (let q = 0; q < 8 - y; q++) W.tint(LOG, 0.85 + r() * 0.35).beam([-1.05 + q * 0.29 + y * 0.145, 0.15 + y * 0.25, -0.5 - r() * 0.06], [-1.05 + q * 0.29 + y * 0.145, 0.15 + y * 0.25, 0.5 + r() * 0.06], 0.142, 6); k.colliders.push({ x, z, r: 1.1 });
}
/** Trader's lean-to behind Tobin: counter, shelves, striped awning. Faces local +z. */
export function stall(k: Kit22, x: number, z: number, ry: number) {
  const W = k.wood.at(x, 0, z, ry); W.tint(DARK, 1.1); for (const s of [-1, 1]) { W.beam([s * 2.1, 0, 1.0], [s * 2.1, 2.7, 1.0], 0.08, 6).beam([s * 2.1, 0, -1.1], [s * 2.1, 3.2, -1.1], 0.08, 6); }
  W.tint(PALE).box(0, 0.86, 1.0, 4.4, 0.09, 0.8).tint(LOG); for (let q = 0; q < 9; q++) W.tint(LOG, 0.85 + (q * 7 % 5) * 0.07).box(-1.96 + q * 0.49, 0, 1.24, 0.46, 0.86, 0.06); for (const y of [0.9, 1.7]) W.tint(PALE).box(0, y, -1.1, 4.2, 0.07, 0.45); for (let q = 0; q < 9; q++) W.tint(LOG, 0.7 + (q * 3 % 4) * 0.06).box(-1.96 + q * 0.49, 0, -1.34, 0.46, 2.9, 0.05);
  const cols = ['#58b3b0', '#eadfc2']; for (const lay of [0, 1]) k.cloth.at(x, 0, z, ry).sheet(16, 5, (u, v) => [lerp(-2.5, 2.5, u), lerp(3.3, 2.45, v) - Math.sin(v * Math.PI) * 0.14 - (v > 0.9 ? 0.02 : 0) - lay * 0.02, lerp(-1.4, 1.9, v)], [0, lay ? -1 : 1, 0], { flat: false, col: (_p, _n, u) => hex(cols[Math.floor(Math.min(0.999, u) * 8) % 2], lay ? 0.65 : 1) });
  for (let q = 0; q < 8; q++) k.cloth.tint(cols[q % 2], 0.95).flat([[-2.5 + q * 0.625, 2.44, 1.9], [-1.875 + q * 0.625, 2.44, 1.9], [-1.95 + q * 0.625, 2.16, 1.95], [-2.19 + q * 0.625, 2.06, 1.95], [-2.42 + q * 0.625, 2.16, 1.95]], [0, 0, 1]);
  const r = rng(6), hue = ['#7fd6d0', '#d86a5a', '#e8b14f', '#8c78c8', '#86a94f']; for (const [y, zz] of [[0.97, -1.1], [1.77, -1.1], [0.95, 0.95]]) for (let q = 0; q < 9; q++) { const s = 0.1 + r() * 0.06; k.cloth.at(x, 0, z, ry).tint(hue[Math.floor(r() * 5)]).lathe(-1.8 + q * 0.45, y, zz + (r() - 0.5) * 0.2, r() < 0.5 ? [[s * 0.7, 0], [s, s * 0.8], [s * 0.35, s * 1.8], [s * 0.45, s * 2.3], [0, s * 2.3]] : [[s * 1.3, 0], [s * 1.4, s * 1.2], [0, s * 1.6]], 7); }
  for (const s of [-1.4, 0, 1.4]) { const [cx, cz] = put(x, z, ry, s, 0.3); k.colliders.push({ x: cx, z: cz, r: 1.1 }); } const [lx, lz] = put(x, z, ry, 1.75, 1.2); lantern(k, lx, 1.85, lz, 0.85);
}
/** Rope-and-post railing along a polyline, as in the concept: thick capped posts, sagging rope. */
export function railing(k: Kit22, pts: [number, number][], o: { h?: number; y0?: number; tone?: string } = {}) {
  const h = o.h ?? 1.0, W = k.wood.at(), r = rng(Math.round(pts[0][0] * 7 + pts[0][1])); let prev: P | null = null;
  for (const [x, z] of pts) { const hh = h + (r() - 0.5) * 0.14, lx = (r() - 0.5) * 0.08; W.tint(o.tone ?? '#8a6044', 0.9 + r() * 0.2).beam([x, o.y0 ?? -2.6, z], [x + lx, hh, z], 0.15, 7, 0.135).tint('#5c4034').beam([x + lx, hh - 0.06, z], [x + lx, hh + 0.05, z], 0.165, 7, 0.12); W.tint('#d9c08e').beam([x + lx, hh - 0.32, z], [x + lx, hh - 0.18, z], 0.17, 7, 0.17, false);
    const p: P = [x + lx, hh - 0.25, z]; if (prev && Math.hypot(p[0] - prev[0], p[2] - prev[2]) < 4.5) { const a = prev, rope: P[] = []; for (let q = 0; q <= 7; q++) { const t = q / 7; rope.push([lerp(a[0], p[0], t), lerp(a[1], p[1], t) - Math.sin(t * Math.PI) * 0.24, lerp(a[2], p[2], t)]); } W.tint('#cbb080').tube(rope, 0.035, 5); } prev = p; }
}
export function canoe(k: Kit22, x: number, y: number, z: number, ry: number) {
  for (const s of [-1, 1]) for (const lay of [0, 1]) k.wood.at(x, y, z, ry).sheet(12, 4, (u, v) => { const t = u * 2 - 1, w = 0.55 * (1 - t * t * t * t) * Math.sin(v * Math.PI / 2) * (lay ? 0.92 : 1); return [s * w, 0.55 * (1 - Math.cos(v * Math.PI / 2)) + t * t * t * t * 0.32 + (lay ? 0.03 : 0), t * 2.4]; }, (p) => lay ? [-p[0], 1, 0] : [p[0] || s, -0.3, 0], { uv: (u, v) => [v * 0.5, u * 1.4], col: () => hex(lay ? '#c79a68' : '#4f8f92') }); k.wood.tint(PALE).box(0, 0.42, -0.9, 0.9, 0.05, 0.25).box(0, 0.42, 0.8, 0.9, 0.05, 0.25);
}
