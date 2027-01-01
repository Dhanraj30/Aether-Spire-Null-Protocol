import { Geo, hex, lerp, mix3, noise, rng, smooth, type P, type RGB } from './floor22geo';
import { lantern, type Kit22 } from './floor22props';

/** What the harbour is built of. Kit22's names are kept, so the camp props of floor 22 fit too. */
export interface Kit41 extends Kit22 { wall: Geo; snow: Geo; ice: Geo }
const WARM: RGB = [1, 0.62, 0.24], LIT: RGB = [1, 0.76, 0.4], SNOW: RGB = [0.93, 0.965, 1];
const put = (x: number, z: number, ry: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];

/** Icicles along a line in the current frame of k.ice. */
export function icicles(k: Kit41, at: [number, number, number, number, number], a: P, b: P, seed: number, max = 0.55, step = 0.2) {
  const r = rng(seed), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.floor(L / step); k.ice.at(at[0], at[1], at[2], at[3], at[4]).tint([0.70, 0.88, 0.98]);
  for (let q = 0; q < n; q++) { if (r() < 0.25) continue; const t = (q + r() * 0.8) / n, h = max * (0.25 + r() * r() * 0.9), w = 0.022 + h * 0.05, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); k.ice.lathe(x, y - h, z, [[0, 0], [w * 0.6, h * 0.45], [w, h]], 5); }
}
/** Snow lying on a ridge roof: a thick soft blanket with a rolled lip over the eaves. */
function blanket(k: Kit41, x: number, y: number, z: number, ry: number, half: number, rise: number, depth: number, seed: number, th = 0.2) {
  k.snow.at(x, y, z, ry).tint(SNOW); const slope = Math.hypot(half, rise);
  for (const s of [-1, 1]) k.snow.sheet(7, 12, (u, v) => { const e = Math.min(1, u * 1.06), lip = smooth(0.86, 1, u), zz = lerp(-depth / 2, depth / 2, v), n = noise(u * 3 + seed, zz * 0.8 + seed), t = th * (0.65 + n * 0.75) * (1 - lip) * (1 - 0.7 * smooth(0.9, 1, Math.abs(v * 2 - 1))); return [s * (e * half + t * rise / slope), rise * (1 - e) + t * half / slope - lip * 0.10, zz]; }, [s * 0.5, 1, 0], { uv: (u, v) => [u * half * 0.3, v * depth * 0.3], col: (_p, n) => mix3([0.72, 0.83, 0.95], SNOW, smooth(0.2, 0.75, n[1])) });
}
const window_ = (k: Kit41, x: number, y: number, z: number, ry: number, w: number, h: number, trim: string, lit: boolean) => {
  k.glass.at(x, y, z, ry).tint(lit ? LIT : [0.16, 0.26, 0.36]).box(0, 0, 0.0, w, h, 0.05); const t = k.wood.at(x, y, z, ry).tint(trim); t.box(0, -0.1, 0.04, w + 0.24, 0.1, 0.2).box(0, h, 0.03, w + 0.2, 0.1, 0.14).box(-w / 2 - 0.05, 0, 0.03, 0.1, h, 0.12).box(w / 2 + 0.05, 0, 0.03, 0.1, h, 0.12).box(0, 0, 0.03, 0.05, h, 0.06).box(0, h * 0.5, 0.03, w, 0.05, 0.06);
  k.snow.at(x, y, z, ry).tint(SNOW).box(0, 0, 0.1, w + 0.2, 0.06, 0.14, { top: 0.9 }); if (lit) { const [hx, hz] = [x + Math.sin(ry) * 0.2, z + Math.cos(ry) * 0.2]; k.halos.push({ x: hx, y: y + h / 2, z: hz, s: Math.max(w, h) * 1.5, c: WARM, a: 0.22 }); }
};
export interface HouseOpts { floors?: number; wall: string; trim?: string; door: string; roof?: string; seed: number; stepped?: boolean; lamp?: boolean; y?: number }
/** A tall harbour house, gable to the street on local +z: painted boards or brick below, a steep roof deep in snow. */
export function gableHouse(k: Kit41, x: number, z: number, ry: number, w: number, d: number, o: HouseOpts) {
  const r = rng(o.seed), y0 = o.y ?? 0, fl = o.floors ?? 2, h = 0.45 + fl * 2.55, rise = w * 0.82, trim = o.trim ?? '#f0e8d8', wall = hex(o.wall); k.stone.at(x, y0, z, ry).tint('#8d98a4').box(0, -0.6, 0, w + 0.24, 1.05, d + 0.24, { jitter: 0.02 });
  const W = k.wall.at(x, y0, z, ry), boards = (p: P, along: number): RGB => { const s = (0.9 + 0.16 * noise(Math.floor(p[1] * 3.2) * 3.1 + o.seed, Math.floor(along * 0.4))) * (0.82 + 0.18 * smooth(0.4, 1.4, p[1])) * (1 - 0.13 * smooth(0.82, 1, (p[1] * 3.2) % 1)); return [wall[0] * s, wall[1] * s, wall[2] * s]; }, rows = Math.round(h * 3.2);
  for (const s of [-1, 1]) { W.sheet(1, rows, (u, v) => [s * w / 2, 0.45 + v * (h - 0.45), lerp(-d / 2, d / 2, u)], [s, 0, 0], { uv: (u, v) => [v * h * 0.5, u * d * 0.5], col: (p) => boards(p, p[2]) }); W.sheet(1, rows, (u, v) => [lerp(-w / 2, w / 2, u), 0.45 + v * (h - 0.45), s * d / 2], [0, 0, s], { uv: (u, v) => [v * h * 0.5, u * w * 0.5], col: (p) => boards(p, p[0]) });
    const gr = Math.round(rise * 3.2); W.sheet(4, gr, (u, v) => [lerp(-w / 2, w / 2, u) * (1 - v), h + v * rise, s * d / 2], [0, 0, s], { uv: (u, v) => [v * rise * 0.5, u * w * 0.5], col: (p) => boards(p, p[0]) });
    k.wood.at(x, y0, z, ry).tint(trim); for (const e of [-1, 1]) k.wood.box(e * w / 2, 0.45, s * d / 2, 0.2, h - 0.45, 0.2); for (let f = 1; f <= fl; f++) k.wood.box(0, 0.35 + f * 2.55, s * (d / 2 + 0.02), w + 0.1, 0.14, 0.12); }
  const ov = 0.5, half = w / 2 + 0.34, rs = rise * half / (w / 2); k.roof.at(x, y0, z, ry).tint(o.roof ?? '#53606f');
  for (const s of [-1, 1]) for (const lay of [0, 1]) k.roof.sheet(4, 6, (u, v) => [s * u * half, h + rise + 0.12 - u * rs - lay * 0.12, lerp(-d / 2 - ov, d / 2 + ov, v)], [s * 0.6, lay ? -1 : 1, 0], { uv: (u, v) => [v * d * 0.4, (1 - u) * half * 0.6] });
  blanket(k, x, y0 + h + 0.13 + rise - rs, z, ry, half, rs, d + ov * 2 - 0.1, o.seed);
  const B = k.wood.at(x, y0, z, ry).tint(trim); for (const s of [-1, 1]) for (const e of [-1, 1]) B.beam([0, h + rise + 0.1, s * (d / 2 + ov)], [e * half, h + rise + 0.1 - rs, s * (d / 2 + ov)], 0.1, 5);
  if (o.stepped) { k.stone.at(x, y0, z, ry); const n = 5; for (let q = 0; q < n; q++) { const ww = (w + 0.3) * (1 - q / n), yy = h - 0.1 + q * (rise + 0.6) / n; k.stone.tint(mix3(wall, [0.9, 0.88, 0.84], 0.25)).box(0, yy, d / 2 + 0.3, ww, (rise + 0.6) / n + 0.02, 0.34); for (const e of [-1, 1]) k.snow.at(x, y0, z, ry).tint(SNOW).box(e * (ww / 2 - w / n / 4 - 0.02), yy + (rise + 0.6) / n, d / 2 + 0.3, w / n / 2 + 0.16, 0.14, 0.44, { top: 0.82 }); } }
  // door, windows, lantern
  const at = (lx: number, lz: number) => put(x, z, ry, lx, lz), dx = w > 4.4 ? -w * 0.24 : 0, [ax, az] = at(dx, d / 2); k.wood.at(ax, y0, az, ry).tint(trim).box(0, 0.05, 0.02, 1.35, 2.5, 0.16).tint(o.door).box(0, 0.12, 0.1, 1.0, 2.15, 0.1).tint(mix3(hex(o.door), [0, 0, 0], 0.3)).box(0, 0.5, 0.15, 0.72, 0.6, 0.04).box(0, 1.35, 0.15, 0.72, 0.7, 0.04); k.glass.at(ax, y0, az, ry).tint([1, 0.8, 0.45]).box(0.36, 1.15, 0.17, 0.07, 0.07, 0.05); k.stone.at(ax, y0, az, ry).tint('#a3adb8').box(0, 0, 0.5, 1.7, 0.16, 0.8).box(0, -0.1, 0.9, 2, 0.14, 0.9);
  const cols = w > 4.4 ? [-w * 0.24, w * 0.24] : [0]; for (let f = 0; f < fl; f++) for (const c of cols) { if (f === 0 && Math.abs(c - dx) < 0.1) continue; const [q, e] = at(c, d / 2 + 0.03); window_(k, q, y0 + 1.15 + f * 2.55, e, ry, 0.95, 1.2, trim, r() < 0.72); }
  { const [q, e] = at(0, d / 2 + 0.03 + (o.stepped ? 0.46 : 0)); window_(k, q, y0 + h + rise * 0.22, e, ry, 0.7, 0.85, trim, r() < 0.7); }
  for (const s of [-1, 1]) for (let f = 0; f < fl; f++) for (const c of [-d * 0.22, d * 0.22]) { const [q, e] = at(s * (w / 2 + 0.03), c); window_(k, q, y0 + 1.15 + f * 2.55, e, ry + s * Math.PI / 2, 0.85, 1.1, trim, r() < 0.55); }
  for (const s of [-1, 1]) icicles(k, [x, y0, z, ry, 0], [s * half, h + rise - rs + 0.05, -d / 2 - ov], [s * half, h + rise - rs + 0.05, d / 2 + ov], o.seed * 7 + s, 0.6);
  const ch = at(w * 0.22, -d * 0.2); k.stone.at(ch[0], y0, ch[1], ry).tint('#8a8f98').box(0, h, 0, 0.8, rise + 0.9, 0.8, { jitter: 0.03 }).tint('#727985').box(0, h + rise + 0.9, 0, 0.98, 0.16, 0.98); k.snow.at(ch[0], y0, ch[1], ry).tint(SNOW).box(0, h + rise + 1.06, 0, 0.9, 0.12, 0.9, { top: 0.8 });
  if (o.lamp !== false) { const [lx, lz] = at(dx + 0.95, d / 2 + 0.34); lantern(k, lx, y0 + 1.95, lz, 0.75); const [gx, gz] = at(dx + 0.4, d / 2 + 1.7); k.pools.push({ x: gx, y: y0 + 0.05, z: gz, s: 3.2, c: WARM, a: 0.2 }); k.lamps.push({ x: gx, y: y0 + 2, z: gz, r: 6.5, k: 0.6, ch: 1 }); }
  const R = Math.min(w, d) / 2; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { if (!a && !b && w < 5) continue; const [cx, cz] = at(a * (w / 2 - R * 0.6), b * (d / 2 - R * 0.6)); k.colliders.push({ x: cx, z: cz, r: R * 0.72 }); }
}

/** One side-view line of a clinker hull. t: 0 stern .. 1 bow, a: 0 keel .. 1 rail. Right way up, keel at y = 0. */
const hullAt = (L: number, B: number, D: number) => (t: number, a: number, s: number): P => {
  const body = Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.13) * Math.PI), 0.62) * (t > 0.5 ? 1 : lerp(0.72, 1, t * 2)), sheer = Math.pow(Math.abs(t - 0.42) * 1.72, 2.4) * D * 0.62, e = Math.sin(a * Math.PI / 2);
  return [s * B / 2 * body * Math.pow(e, 0.72), (1 - Math.cos(a * Math.PI / 2)) * 0.25 * D + a * (D * 0.75 + sheer) + Math.pow(Math.max(0, t - 0.82) / 0.18, 2) * D * 0.28 * (1 - a), (t - 0.5) * L + (t > 0.5 ? a * (t - 0.5) * L * 0.13 : -a * (0.5 - t) * L * 0.05)];
};
const planks = (c: RGB, rows: number, seed: number) => (p: P, _n: P, _u: number, v: number): RGB => { const q = v * rows, s = (0.82 + 0.26 * noise(Math.floor(q) * 2.3 + seed, p[2] * 0.35)) * (1 - 0.3 * smooth(0.75, 1, q % 1)); return [c[0] * s, c[1] * s, c[2] * s]; };
/** A boat turned over and made into a roof, over a low round-cornered house: the way Netherstrand builds. */
export function boatHouse(k: Kit41, x: number, z: number, ry: number, L: number, B: number, o: { y: number; wall: string; door: string; hull: string; seed: number }) {
  const h = 2.25, w = B * 0.84, d = L * 0.74, y0 = o.y, H = hullAt(L, B * 1.12, B * 0.62), trim = '#efe6d4', wall = hex(o.wall), r = rng(o.seed); k.stone.at(x, y0, z, ry).tint('#8d98a4').box(0, -0.8, 0, w + 0.3, 1.1, d + 0.3, { jitter: 0.03 });
  const W = k.wall.at(x, y0, z, ry), col = (p: P): RGB => { const s = (0.86 + 0.2 * noise(Math.floor(p[0] * 4) + o.seed, Math.floor(p[2] * 4))) * (0.84 + 0.16 * smooth(0.3, 1, p[1])); return [wall[0] * s, wall[1] * s, wall[2] * s]; };
  // The boat was sawn through behind the mast: the flat end is the front, and the bow still points away behind.
  const top = h + B * 0.62 + 0.1, c = hex(o.hull), T = (u: number) => lerp(0.34, 1, u), Z = (u: number) => lerp(d / 2 + 0.75, -d / 2 - L * 0.22, u), R = (u: number, a: number, s: number, in_ = 0): P => { const p = H(T(u), a, s), drop = Math.min(p[1], top - 0.15); return [p[0] * (1 - in_ * 0.03), top - drop - in_ * 0.1, Z(u) - in_ * 0.02]; };
  for (const s of [-1, 1]) W.sheet(10, 1, (u, v) => [s * w / 2, 0.3 + v * (h - 0.1), lerp(-d / 2, d / 2, u)], [s, 0, 0], { uv: (u, v) => [u * d * 0.5, v * 1.2], col });
  for (const e of [-1, 1]) for (const s of [-1, 1]) W.sheet(9, 1, (u, v) => { const q = H(T(e > 0 ? 0.12 : 0.7), u, s), x1 = Math.min(Math.abs(q[0]), w / 2); return [s * x1, 0.3 + v * (Math.max(h + 0.1, top - q[1] - 0.16) - 0.3), e * d / 2]; }, [0, 0, e], { uv: (_u, v, p) => [p[0] * 0.5, v * 1.9], col });
  for (const s of [-1, 1]) for (const lay of [0, 1]) k.wood.at(x, y0, z, ry).sheet(20, 9, (u, v) => R(u, v, s, lay), lay ? (p) => [-p[0], -1, 0] : (p) => [p[0], 0.9, 0], { uv: (u, v) => [u * L * 0.5, v * B * 0.5], col: planks(lay ? [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5] : c, 9, o.seed) });
  const keel: P[] = [], rim: P[] = []; for (let q = 0; q <= 14; q++) { const p = R(q / 14, 0, 1); keel.push([0, p[1] + 0.07, p[2]]); } for (let q = -9; q <= 9; q++) { const p = R(0, Math.abs(q) / 9, q < 0 ? -1 : 1); rim.push([p[0], p[1] - 0.03, p[2]]); } k.wood.at(x, y0, z, ry).tint('#5a4438').tube(keel, 0.11, 6).tint(trim).tube(rim, 0.12, 6); for (const s of [-1, 1]) k.wood.tint('#5a4438').tube(Array.from({ length: 15 }, (_, q) => R(q / 14, 1, s)), 0.09, 5);
  k.snow.at(x, y0, z, ry); for (const s of [-1, 1]) k.snow.sheet(20, 7, (u, v) => { const a = v * 0.8, p = R(0.01 + u * 0.97, a, s), t = (0.17 + 0.12 * noise(u * 9 + o.seed, v * 3)) * (1 - smooth(0.8, 1, v)) * (1 - 0.8 * smooth(0.85, 1, Math.abs(u * 2 - 1))); return [p[0] * (1 + t * 0.2), p[1] + t, p[2]]; }, (p) => [p[0], 1.4, 0], { uv: (u, v) => [u * L * 0.3, v * B * 0.3], col: (_p, n) => mix3([0.72, 0.83, 0.95], SNOW, smooth(0.15, 0.7, n[1])) });
  const at = (lx: number, lz: number) => put(x, z, ry, lx, lz), [ax, az] = at(0, d / 2); k.wood.at(ax, y0, az, ry).tint(trim).box(0, 0.1, 0.02, 1.35, 2.25, 0.14).tint(o.door).box(0, 0.16, 0.09, 1.02, 1.98, 0.1).tint(mix3(hex(o.door), [0, 0, 0], 0.28)).box(0, 0.4, 0.14, 0.74, 0.55, 0.04).box(0, 1.2, 0.14, 0.74, 0.65, 0.04); k.glass.at(ax, y0, az, ry).tint([1, 0.8, 0.45]).box(0.37, 1.05, 0.17, 0.07, 0.07, 0.05); k.stone.at(ax, y0, az, ry).tint('#a3adb8').box(0, -0.25, 0.6, 1.8, 0.42, 1.0).box(0, -0.35, 1.1, 2.1, 0.38, 0.9);
  if (w > 3.4) for (const s of [-1, 1]) { const [q, e] = at(s * w * 0.33, d / 2 + 0.03); window_(k, q, y0 + 1.0, e, ry, 0.72, 0.85, trim, true); } for (const s of [-1, 1]) for (const c of [-d * 0.25, d * 0.25]) { const [q, e] = at(s * (w / 2 + 0.03), c); window_(k, q, y0 + 1.05, e, ry + s * Math.PI / 2, 0.8, 0.85, trim, r() < 0.75); }
  for (const s of [-1, 1]) { const a = R(0.04, 1, s), b = R(0.6, 1, s); icicles(k, [x, y0, z, ry, 0], a, b, o.seed + 3 + s, 0.4); } { const [q, e] = at(0, d / 2 + 0.03); window_(k, q, y0 + h + 0.45, e, ry, 0.6, 0.6, trim, true); } const [lx, lz] = at(0.98, d / 2 + 0.32); lantern(k, lx, y0 + 1.75, lz, 0.72); const [gx, gz] = at(0.2, d / 2 + 1.6); k.pools.push({ x: gx, y: y0 + 0.06, z: gz, s: 3.2, c: WARM, a: 0.24 }); k.lamps.push({ x: gx, y: y0 + 1.9, z: gz, r: 6.5, k: 0.7, ch: 1 });
  const C = w / 2; for (let q = -1; q <= 1; q += 0.5) { const [cx, cz] = at(0, q * (d / 2 - C * 0.75)); k.colliders.push({ x: cx, z: cz, r: C + 0.15 }); }
}

export interface ShipOpts { hull: string; stripe: string; masts?: number; roll?: number; sink?: number; sail?: string; seed: number; lit?: boolean; solid?: boolean }
/** A trading ship the sea closed on: bow on local +z, heeled over, rigging furred with ice, slabs pushed up along her side. */
export function ship(k: Kit41, x: number, z: number, ry: number, L: number, o: ShipOpts) {
  const B = L * 0.3, D = L * 0.25, H = hullAt(L, B, D), roll = o.roll ?? 0.16, y = -(o.sink ?? D * 0.34), c = hex(o.hull), r = rng(o.seed), W = k.wood.at(x, y, z, ry, 0, roll); W.uv = 0.5;
  for (const s of [-1, 1]) for (const lay of [0, 1]) W.sheet(26, 12, (u, v) => { const p = H(u, v, s); return lay ? [p[0] * 0.94, p[1], p[2] * 0.985] : p; }, (p) => (lay ? [-p[0], 0.1, 0] : [p[0], -0.2, 0]), { uv: (u, v) => [u * L * 0.5, v * D * 0.6], col: (p, n, u, v) => { const b = planks(c, 12, o.seed)(p, n, u, v); return v > 0.8 && v < 0.9 && !lay ? mix3(hex(o.stripe), b, 0.25) : mix3([0.72, 0.84, 0.94], b, smooth(D * 0.25, D * 0.62, p[1] + noise(p[2], p[1] * 2) * D * 0.25)); } });
  const edge = (a: number, e: number): P[] => Array.from({ length: 19 }, (_, q) => { const p = H(q / 18, a, e); return p; }); for (const s of [-1, 1]) W.tint('#6b4a38').tube(edge(1, s), L * 0.0085, 6).tube(edge(0.78, s), L * 0.006, 5); W.tube(Array.from({ length: 9 }, (_, q) => H(1, q / 8, 1)).map((p): P => [0, p[1], p[2] + 0.05]), L * 0.012, 6).tube(Array.from({ length: 9 }, (_, q) => H(0, q / 8, 1)).map((p): P => [0, p[1], p[2]]), L * 0.012, 6);
  // deck, snow on it, cabin aft
  const deckY = D * 0.72, dk = (t: number, e: number): P => { const p = H(t, 0.78, 1); return [e * p[0] * 0.97, deckY + Math.pow(Math.abs(t - 0.42) * 1.72, 2.4) * D * 0.45, p[2]]; };
  W.tint('#a58a70').sheet(18, 8, (u, v) => dk(0.02 + u * 0.96, v * 2 - 1), [0, 1, 0], { uv: (_u, _v, p) => [p[2] * 0.5, p[0] * 0.5] }); k.snow.at(x, y, z, ry, 0, roll).sheet(18, 8, (u, v) => { const e = v * 2 - 1, p = dk(0.03 + u * 0.94, e); return [p[0], p[1] + (0.05 + 0.3 * noise(u * 8 + o.seed, v * 4)) * (1 - 0.55 * Math.exp(-e * e * 6)), p[2]]; }, [0, 1, 0], { uv: (_u, _v, p) => [p[2] * 0.3, p[0] * 0.3], col: () => SNOW });
  const cabZ = -L * 0.34, cw = B * 0.62; W.tint(mix3(c, [1, 0.95, 0.88], 0.2)).box(0, deckY, cabZ, cw, D * 0.55, L * 0.17).tint('#5a4438').box(0, deckY + D * 0.55, cabZ, cw + 0.3, 0.14, L * 0.17 + 0.3); k.snow.tint(SNOW).box(0, deckY + D * 0.55 + 0.14, cabZ, cw + 0.2, 0.26, L * 0.17 + 0.2, { top: 0.84 }); k.glass.at(x, y, z, ry, 0, roll).tint(o.lit ? LIT : [0.2, 0.36, 0.48]); for (const e of [-1, 0, 1]) k.glass.box(e * cw * 0.3, deckY + D * 0.16, cabZ + L * 0.086, cw * 0.17, D * 0.22, 0.05);
  // masts, yards, furled canvas, shrouds
  const n = o.masts ?? 2, R = k.wood; for (let m = 0; m < n; m++) {
    const mz = n === 1 ? L * 0.06 : lerp(-L * 0.13, L * 0.24, m / (n - 1)), mh = L * (0.72 - 0.1 * Math.abs(m - (n - 1) / 2)), snapped = r() < 0.34; R.at(x, y, z, ry, 0, roll).tint('#8a6a50').beam([0, deckY - 0.3, mz], [0, snapped ? mh * 0.66 : mh, mz - mh * 0.03], L * 0.0135, 8, L * 0.008);
    for (const [f, yw] of snapped ? [[0.5, 0.42]] : [[0.5, 0.46], [0.78, 0.32]]) { const yy = mh * f, hw = L * yw * 0.5, tilt = (r() - 0.5) * 0.14; R.tint('#7a5c46').beam([-hw, yy - hw * tilt, mz + 0.16], [hw, yy + hw * tilt, mz + 0.16], L * 0.007, 6);
      const sag = L * 0.03; k.cloth.at(x, y, z, ry, 0, roll).tint(o.sail ?? '#d9d6cc').sheet(18, 7, (u, v) => { const a = v * 6.283, e = u * 2 - 1, q = L * 0.016 * (0.65 + 0.5 * Math.abs(Math.sin(u * 9.4))) * (1 - 0.5 * e * e); return [e * hw * 0.94, yy + e * hw * tilt - sag * 0.6 + Math.sin(a) * q * 1.25, mz + 0.16 + Math.cos(a) * q]; }, (p) => [0, p[1] - yy + sag * 0.6, p[2] - mz - 0.16], { loop: false }); k.snow.at(x, y, z, ry, 0, roll).tint(SNOW).beam([-hw * 0.9, yy - hw * tilt * 0.9 + 0.02, mz + 0.16], [hw * 0.9, yy + hw * tilt * 0.9 + 0.02, mz + 0.16], L * 0.0085, 5); icicles(k, [x, y, z, ry, 0], [-hw * 0.9, yy - sag - 0.1, mz + 0.16], [hw * 0.9, yy - sag - 0.1, mz + 0.16], o.seed * 5 + m, L * 0.05, 0.4); }
    R.at(x, y, z, ry, 0, roll); for (const s of [-1, 1]) for (const e of [-0.06, 0, 0.06]) { const p = H(0.5 + mz / L + e, 1, s); R.tint('#c6d2dc').beam(p, [0, mh * (snapped ? 0.62 : 0.84), mz], 0.022, 3, 0.016, false); }
  }
  R.at(x, y, z, ry, 0, roll).tint('#7a5c46').beam([0, D * 1.02, L * 0.5], [0, D * 1.5, L * 0.72], L * 0.01, 7, L * 0.005); if (!o.lit) void 0; else { const [lx, lz] = put(x, z, ry, 0, -L * 0.45); lantern(k, lx, y + D * 1.45, lz, 1); k.halos.push({ x: lx, y: y + D * 1.45, z: lz, s: 3.4, c: WARM, a: 0.35 }); k.lamps.push({ x: lx, y: y + D * 1.4, z: lz, r: 12, k: 1, ch: 1 }); }
  for (const s of [-1, 1]) icicles(k, [x, y, z, ry, 0], [s * B * 0.46, D * 0.9, -L * 0.3], [s * B * 0.46, D * 0.9, L * 0.22], o.seed + s, 0.8, 0.34);
  // where the ice gripped her
  for (let q = 0; q < Math.round(L * 1.5); q++) { const t = r() * 6.283, [sx, sz] = put(x, z, ry, Math.cos(t) * (B * 0.52 + r() * 0.8), Math.sin(t) * (L * 0.5 + r() * 0.5)); slab(k, sx, sz, 0.5 + r() * 1.1, r() * 9, Math.atan2(sx - x, sz - z)); }
  if (o.solid !== false) for (let q = -3; q <= 3; q++) { const [cx, cz] = put(x, z, ry, 0, q * L * 0.13); k.colliders.push({ x: cx, z: cz, r: B * 0.5 * (1 - Math.abs(q) * 0.11) + 0.25 }); }
}
/** A broken plate of sea ice, tipped up; its edges are clear and its face is snowed on. */
export function slab(k: Kit41, x: number, z: number, s: number, seed: number, face: number, y = 0) {
  const r = rng(Math.floor(seed * 977) + 5), n = 5 + Math.floor(r() * 2), th = 0.16 + s * 0.13, tilt = 0.25 + r() * 0.85, pts: [number, number][] = []; for (let q = 0; q < n; q++) { const a = q / n * 6.283 + r() * 0.6, d = s * (0.7 + r() * 0.45); pts.push([Math.cos(a) * d * 1.2, Math.sin(a) * d]); }
  const g = k.ice.at(x, y + s * 0.22 * tilt, z, face + (r() - 0.5) * 0.9, -tilt, (r() - 0.5) * 0.3); g.face(pts.map(([a, b]): P => [a, th, b]), [0, 1, 0], pts.map(([a, b]): [number, number] => [a * 0.2, b * 0.2]), [0.84, 0.92, 0.985]); g.face(pts.map(([a, b]): P => [a * 0.95, 0, b * 0.95]), [0, -1, 0], pts.map(([a, b]): [number, number] => [a * 0.2, b * 0.2]), [0.22, 0.5, 0.66]);
  for (let q = 0; q < n; q++) { const [a, b] = pts[q], [c, d] = pts[(q + 1) % n]; g.face([[a * 0.95, 0, b * 0.95], [c * 0.95, 0, d * 0.95], [c, th, d], [a, th, b]], [(a + c) / 2, 0.1, (b + d) / 2], [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]], [[0.26, 0.58, 0.74], [0.26, 0.58, 0.74], [0.58, 0.83, 0.93], [0.58, 0.83, 0.93]] as RGB[]); }
}
/** A cluster of clear crystals growing out of the ice. */
export function spire(k: Kit41, x: number, z: number, h: number, seed: number, y = 0, n = 6) {
  const r = rng(seed); for (let q = 0; q < n; q++) { const a = q * 2.4 + r(), d = q ? 0.16 * h * (0.5 + r() * 0.9) : 0, hh = h * (q ? 0.3 + r() * 0.5 : 1), w = hh * (0.12 + r() * 0.05), t = q ? 0.2 + r() * 0.45 : 0.04; k.ice.at(x + Math.cos(a) * d, y - 0.15, z + Math.sin(a) * d, Math.atan2(Math.cos(a), Math.sin(a)), t).lathe(0, 0, 0, [[w * 0.72, 0], [w, hh * 0.55], [w * 0.72, hh * 0.78], [0, hh]], 6, { flat: true, col: (_p, _n, _u, v) => mix3([0.16, 0.46, 0.66], [0.80, 0.95, 1], Math.pow(v, 1.3) * (0.8 + 0.4 * r())) }); }
}
export const putAt = put;
