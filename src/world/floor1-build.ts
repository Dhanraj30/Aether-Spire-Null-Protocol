import { hex, mix, mul, type P3, type RGB } from './floor1-geo';
import { bannerCloth, C, Dresser, lantern, leaves } from './floor1-props';
import { n3 } from './citadel';

// ---------- buildings ----------
function paneWindow(d: Dresser, x: number, y: number, w: number, h: number, o: { shut?: RGB; flowers?: RGB } = {}) {
  const k = d.k, f = 0.08, c = C.wood;
  k.surf('lit', 1, 2, (u, v) => [x + (u - 0.5) * w, y + v * h, 0.025], { ink: 0, side: [0, 0, 1], tint: (u, v) => mix(mix(hex('#ffe0a0'), hex('#f2a052'), v), hex('#a86a4a'), 0.18 * u + (v > 0.9 ? 0.25 : 0)) });
  k.box('wood', x, y - f, 0.05, w + f * 3, f, 0.16, { color: c, ink: 0 }); k.box('wood', x, y + h, 0.05, w + f * 3, f, 0.13, { color: c, ink: 0 }); for (const s of [-1, 1]) k.box('wood', x + s * (w / 2 + f / 2), y, 0.05, f, h, 0.1, { color: c, ink: 0 });
  k.box('wood', x, y, 0.04, 0.035, h, 0.04, { color: c, ink: 0 }); for (const t of [0.36, 0.68]) k.box('wood', x, y + h * t, 0.04, w, 0.03, 0.035, { color: c, ink: 0 });
  if (o.shut) for (const s of [-1, 1]) k.at(x + s * (w / 2 + f), y - 0.02, 0.07, s * -0.32, () => { k.box('plank', s * w * 0.24, 0, 0, w * 0.46, h + 0.04, 0.04, { color: o.shut!, ink: 0.004 }); for (const t of [0.14, 0.76]) k.box('wood', s * w * 0.24, h * t, 0.03, w * 0.42, 0.06, 0.02, { color: mul(o.shut!, 0.75), ink: 0 }); });
  if (o.flowers) { k.box('plank', x, y - 0.34, 0.24, w + 0.2, 0.24, 0.28, { color: C.woodL }); for (let i = 0; i < 3; i++) { const px = x + (i - 1) * w * 0.38; leaves(k, d.R, px, y - 0.04, 0.27, 0.24, 9, C.leaf, 'leaf', 0.95, 0.1); leaves(k, d.R, px, y + 0.03, 0.31, 0.22, 7, o.flowers, 'bloom', 0.85, 0.1); } }
}
/** Half-timbered wall panel in a frame whose +z faces out. bays: '.' plaster, 'w' window, 'f' window with flowers, '/' '\\' 'x' braces. */
function timberWall(d: Dresser, W: number, y: number, H: number, bays: string, shut: RGB, bloom: RGB) {
  const k = d.k, n = bays.length, bw = W / n, t = 0.17, z = 0.045, c = C.wood;
  k.box('wood', 0, y, z, W + 0.1, t * 1.2, 0.14, { color: c, ink: 0 }); k.box('wood', 0, y + H - t, z, W + 0.1, t, 0.14, { color: c, ink: 0 });
  for (let i = 0; i <= n; i++) k.box('wood', -W / 2 + i * bw, y, z, t, H, 0.12, { color: mul(c, 0.92 + d.R() * 0.16), ink: 0 });
  [...bays].forEach((b, i) => {
    const x = -W / 2 + (i + 0.5) * bw, iw = bw - t, ih = H - 2 * t, L = Math.hypot(iw, ih), a = Math.atan2(iw, ih);
    if (b === '/' || b === 'x') k.box('wood', x, y + H / 2 - L / 2, z - 0.01, t * 0.8, L, 0.09, { rz: -a, color: c, ink: 0 }); if (b === '\\' || b === 'x') k.box('wood', x, y + H / 2 - L / 2, z - 0.02, t * 0.8, L, 0.09, { rz: a, color: c, ink: 0 });
    if (b === 'w' || b === 'f') { const w = Math.min(0.95, iw * 0.62), h = H * 0.48; paneWindow(d, x, y + H * 0.34, w, h, { shut, flowers: b === 'f' ? bloom : undefined }); k.box('wood', x, y + H * 0.24, z - 0.02, iw, 0.09, 0.08, { color: c, ink: 0 }); }
  });
}
export interface HouseOpts { floors?: number; h0?: number; h1?: number; jetty?: number; roof?: RGB; plaster?: RGB; stoneBase?: boolean; shut?: RGB; bloom?: RGB; bays?: string; side?: string; ground?: string; rise?: number; chimney?: boolean; door?: number; sign?: string; ridgeX?: boolean }
/** Timber house, origin at the middle of its front edge on the ground; front faces local +z, body runs back to -d. */
export function house(d: Dresser, w: number, dep: number, o: HouseOpts = {}) {
  const k = d.k, h0 = o.h0 ?? 3, h1 = o.h1 ?? 2.7, fl = o.floors ?? 1, j = o.jetty ?? 0.38, pl = o.plaster ?? C.plaster, rc = o.roof ?? C.roof, shut = o.shut ?? C.teal, bloom = o.bloom ?? hex('#ff9fae'), zc = -dep / 2, ground = o.stoneBase === false ? 'plaster' : 'stone';
  k.box('stone', 0, -0.4, zc, w + 0.24, 0.95, dep + 0.24, { color: C.stone, ao: 0.62, open: true });
  k.box(ground, 0, 0.5, zc, w, h0 - 0.5, dep, { color: ground === 'plaster' ? pl : C.stone, ao: 0.82, open: true });
  d.contact(0, zc, w * 1.42, dep * 1.42, 0, 0.8, 0.012); d.solidBox(0, zc, w, dep);
  const dx = o.door ?? -w * 0.22;
  k.at(dx, 0, 0, 0, () => { k.box('stone', 0, 0, 0.35, 1.7, 0.13, 0.75, { color: C.stone, ao: 0.7 }); k.box('plank', 0, 0.13, 0.03, 1.05, 2.05, 0.1, { color: mul(shut, 1.05) }); for (const s of [-1, 1]) k.box('wood', s * 0.62, 0.1, 0.07, 0.18, 2.25, 0.22, { color: C.wood }); k.box('wood', 0, 2.2, 0.08, 1.55, 0.22, 0.26, { color: C.wood }); for (const y of [0.5, 1.7]) k.box('steel', -0.08, y, 0.09, 0.8, 0.07, 0.03, { color: C.iron, ink: 0 }); k.ball('steel', 0.36, 1.15, 0.12, 0.05, 0.05, 0.05, 6, { color: C.brass, ink: 0 }); lantern(d, 0.95, 1.85, 0.24); k.box('steel', 0.95, 2.28, 0.13, 0.03, 0.03, 0.26, { color: C.iron, ink: 0 }); });
  const g = o.ground ?? 'w', gx = (i: number) => (dx < 0 ? -w * 0.02 : -w * 0.42) + (i + 0.5) * (w * 0.44 / g.length); [...g].forEach((b, i) => { if (b !== '.') paneWindow(d, gx(i), 1.15, 0.95, 1.15, { flowers: b === 'f' ? bloom : undefined, shut: b === 's' ? shut : undefined }); });
  let y = h0, W = w, D = dep;
  for (let f = 0; f < fl; f++) {
    const jj = f === 0 ? j : j * 0.5; W += jj * 2; D += jj * 2; const nj = Math.round(W / 0.6);
    for (let i = 0; i <= nj; i++) k.box('wood', -W / 2 + 0.12 + i * ((W - 0.24) / nj), y - 0.02, zc + D / 2 - 0.26, 0.15, 0.2, 0.62, { color: C.woodD, ink: 0 });
    k.box('plaster', 0, y + 0.16, zc, W, h1 - 0.16, D, { color: mul(pl, 0.97 + d.R() * 0.03), ao: 0.86 });
    k.at(0, 0, zc + D / 2, 0, () => timberWall(d, W, y + 0.16, h1 - 0.16, o.bays ?? 'xwfx', shut, bloom));
    for (const s of [-1, 1]) k.at(s * W / 2, 0, zc, s * Math.PI / 2, () => timberWall(d, D, y + 0.16, h1 - 0.16, o.side ?? '/w\\', shut, bloom));
    y += h1;
  }
  const rx = !!o.ridgeX, rise = o.rise ?? (rx ? D : W) * 0.62; k.at(0, y, zc, rx ? Math.PI / 2 : 0, () => roof(d, rx ? D : W, rx ? W : D, rise, rc, pl, shut, !rx));
  if (o.chimney !== false) { const cx = W * 0.27, cz = zc - D * 0.2; k.box('stone', cx, y, cz, 0.85, rise * 0.98, 0.75, { color: C.stoneD, taper: 0.86 }); k.box('stone', cx, y + rise * 0.98, cz, 0.95, 0.18, 0.85, { color: C.stone }); for (const s of [-1, 1]) k.cyl('paint', cx + s * 0.18, y + rise * 0.98 + 0.18, cz, 0.12, 0.1, 0.34, 8, { color: hex('#c9825e') }); }
  if (o.sign) k.at(w * 0.42, h0 - 0.45, 0.05, 0, () => sign(d, o.sign!));
}
/** Porch, banners and the crystal over the door of the Climbers' Hall. Origin as in house(). */
export function hallFront(d: Dresser) {
  const k = d.k, gold = hex('#e0b45c'), red = hex('#a8382f');
  for (const s of [-1, 1]) {
    k.lathe('stone', s * 1.5, 0, 0.95, [[0.3, 0], [0.3, 0.3], [0.2, 0.4]], 12, { color: C.stone }); k.lathe('wood', s * 1.5, 0.38, 0.95, [[0.17, 0], [0.13, 0.5], [0.12, 2.1], [0.2, 2.3], [0.2, 2.5]], 12, { color: C.woodL }); lantern(d, s * 1.5, 2.15, 1.3, 1.1);
    k.at(s * 3.1, 3.2, 0.12, 0, () => bannerCloth(k, 0.95, 2.4, red, gold)); k.rod('steel', [s * 3.1 - 0.6, 3.22, 0.16], [s * 3.1 + 0.6, 3.22, 0.16], 0.03, 6, { color: C.iron });
    paneWindow(d, s * 2.85, 1.05, 1.1, 1.0, {});
    k.rod('wood', [s * 0.98, 3.74, 0.72], [s * 2.03, 3.0, 0.72], 0.09, 6, { color: C.wood });
  }
  k.box('wood', 0, 2.85, 0.95, 3.7, 0.2, 0.24, { color: C.wood }); k.box('plank', 0, 3.02, 0.6, 3.9, 0.1, 1.2, { color: hex('#4f7f96') }); k.box('stone', 0, 0, 0.8, 3.7, 0.1, 1.5, { color: C.stone });
  // The board above the door: the spire's crystal between two crossed swords.
  k.box('plank', 0, 3.22, 0.98, 2.5, 0.86, 0.1, { color: C.woodL }); for (const y of [3.2, 4.06]) k.box('wood', 0, y, 1.0, 2.66, 0.08, 0.16, { color: C.wood });
  for (const s of [-1, 1]) { k.rod('steel', [s * 0.95, 3.36, 1.07], [s * 0.18, 3.95, 1.07], 0.026, 6, { color: hex('#dfe6ee') }); k.rod('paint', [s * 0.98, 3.52, 1.08], [s * 0.78, 3.32, 1.08], 0.025, 5, { color: gold }); }
  k.ball('gloss', 0, 3.65, 1.05, 0.13, 0.3, 0.07, 6, { color: hex('#7fe6f2') });
}
export function sign(d: Dresser, kind: string) {
  const k = d.k; k.rod('steel', [0, 0.35, 0], [0, 0.35, 1.05], 0.022, 6, { color: C.iron }); k.rod('steel', [0, -0.05, 0], [0, 0.33, 0.6], 0.016, 6, { color: C.iron, ink: 0 }); for (const z of [0.35, 0.85]) k.rod('steel', [0, 0.35, z], [0, 0.18, z], 0.01, 4, { color: C.iron, ink: 0 });
  k.box('plank', 0, -0.5, 0.6, 0.06, 0.68, 0.78, { color: C.woodL }); k.box('wood', 0, -0.54, 0.6, 0.08, 0.05, 0.84, { color: C.wood, ink: 0 }); k.box('wood', 0, 0.16, 0.6, 0.08, 0.05, 0.84, { color: C.wood, ink: 0 });
  for (const s of [-1, 1]) { const x = s * 0.04, c = kind === 'anvil' ? hex('#e9e4da') : kind === 'mug' ? C.gold : C.teal, sh = (y: number, z: number, w: number, h: number) => k.box('paint', x, y, z, 0.02, h, w, { color: c, ink: 0 });
    if (kind === 'anvil') { sh(-0.36, 0.6, 0.34, 0.07); sh(-0.3, 0.6, 0.16, 0.12); sh(-0.19, 0.62, 0.48, 0.11); k.box('paint', x, -0.05, 0.56, 0.02, 0.05, 0.34, { color: C.gold, ink: 0, rx: 0.5 }); k.box('paint', x, -0.02, 0.42, 0.02, 0.13, 0.1, { color: C.gold, ink: 0, rx: 0.5 }); }
    else if (kind === 'mug') { sh(-0.36, 0.56, 0.3, 0.34); sh(-0.3, 0.77, 0.05, 0.2); k.box('paint', x, -0.03, 0.56, 0.02, 0.07, 0.36, { color: C.cream, ink: 0 }); } else { sh(-0.4, 0.6, 0.3, 0.2); sh(-0.2, 0.6, 0.1, 0.18); sh(-0.03, 0.6, 0.15, 0.05); } }
}
/** Steep gable roof, ridge along local z, sitting on a wall top at y = 0. */
function roof(d: Dresser, W: number, L: number, rise: number, rc: RGB, pl: RGB, shut: RGB, win: boolean) {
  const k = d.k, ov = 0.55, hw = W / 2 + ov, hl = L / 2 + ov, y0 = -ov * rise / (W / 2) * 0.62, H = rise - y0, col = mul(rc, 0.92 + d.R() * 0.16);
  const pt = (s: number, u: number, v: number, off: number): P3 => [s * hw * (1 - v), y0 + H * (v * 0.84 + v * v * 0.16) - 0.10 * Math.sin(Math.PI * u) * v + off, (u - 0.5) * 2 * hl];
  for (const s of [-1, 1]) {
    k.surf('roof', 8, 6, (u, v) => pt(s, u, v, 0.14), { side: [s, 1, 0], tint: (u, v) => mul(col, 0.78 + 0.26 * v + 0.10 * n3(u * 3, v * 2, s + W)) });
    k.surf('wood', 1, 3, (u, v) => pt(s, u, v, 0), { side: [-s, -1, 0], color: mul(C.woodD, 0.85), ink: 0 });
    for (const e of [0, 1]) k.surf('wood', 6, 1, (u, v) => { const p = pt(s, e, u, v ? 0.17 : -0.16); p[2] += e ? 0.03 : -0.03; return p; }, { side: [0, 0, e ? 1 : -1], color: C.wood, ink: 0 });
    k.surf('roof', 8, 1, (u, v) => pt(s, u, 0, v * 0.16 - 0.02), { side: [s, 0, 0], color: mul(col, 0.62), ink: 0 });
  }
  const n = Math.round(hl * 2 / 0.5); for (let i = 0; i < n; i++) { const p = pt(1, (i + 0.5) / n, 1, 0.14); k.surf('roof', 5, 1, (a, b) => { const t = (a - 0.5) * Math.PI; return [Math.sin(t) * 0.17, p[1] + Math.cos(t) * 0.12, p[2] + (b - 0.5) * 2 * hl / n * 1.05]; }, { side: [0, 1, 0], color: mul(col, 0.95 + (i % 3) * 0.06), ink: 0, map: (a, b) => [a * 0.08, b * 0.08] }); }
  for (const e of [-1, 1]) {
    k.surf('plaster', 1, 6, (u, v) => [(u - 0.5) * W * (1 - v), rise * v, e * L / 2], { side: [0, 0, e], color: pl, ink: 0 });
    k.at(0, 0, e * L / 2, e > 0 ? 0 : Math.PI, () => { k.box('wood', 0, 0, 0.05, W + 0.1, 0.2, 0.14, { color: C.wood, ink: 0 }); k.box('wood', 0, rise * 0.45, 0.05, W * 0.56, 0.15, 0.1, { color: C.wood, ink: 0 }); k.box('wood', 0, rise * 0.45, 0.05, 0.16, rise * 0.5, 0.1, { color: C.wood, ink: 0 }); for (const s of [-1, 1]) { k.box('wood', s * W * 0.24, 0, 0.05, 0.15, rise * 0.48, 0.1, { color: C.wood, ink: 0 }); k.box('wood', s * W * 0.35, 0.1, 0.045, 0.13, rise * 0.30, 0.08, { color: C.wood, ink: 0, rz: s * 0.7 }); } if (win && e > 0) paneWindow(d, 0, rise * 0.13, Math.min(0.9, W * 0.16), rise * 0.24, { shut }); });
  }
}
/** Round tower with corbelled battlements or a cone roof, base at y. */
export function roundTower(d: Dresser, x: number, y: number, z: number, r: number, h: number, o: { roof?: RGB } = {}) {
  const k = d.k; k.lathe('stone', x, y, z, [[r * 1.18, 0], [r * 1.08, h * 0.08], [r, h * 0.12], [r * 0.95, h * 0.86], [r * 1.16, h * 0.91], [r * 1.16, h * 0.96]], 28, { color: C.stone, ao: 0.62 }); k.lathe('frieze', x, y + h * 0.80, z, [[r * 0.985, 0], [r * 0.985, 0.7]], 28, { color: C.stone, ink: 0 });
  const n = Math.max(8, Math.round(r * 5)); if (o.roof) { k.surf('roof', 24, 8, (u, v) => { const a = u * 6.2832, q = r * 1.34 * Math.pow(1 - v, 1.12); return [x + Math.sin(a) * q, y + h * 0.95 + v * r * 2.7, z + Math.cos(a) * q]; }, { wrap: true, tint: (_u, v) => mul(o.roof!, 0.8 + v * 0.25) }); k.cyl('steel', x, y + h * 0.95 + r * 2.6, z, 0.06, 0.02, r * 0.5, 6, { color: C.brass }); }
  else { k.lathe('stone', x, y + h * 0.9, z, [[r * 1.02, 0], [0, 0.02]], 20, { color: C.stoneD, ink: 0 }); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; k.at(x + Math.sin(a) * r * 1.06, y + h * 0.96, z + Math.cos(a) * r * 1.06, a, () => k.box('stone', 0, 0, 0, r * 3.4 / n, r * 0.42, r * 0.24, { color: C.stone })); } }
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 2.6, yy = y + h * (0.35 + (i % 2) * 0.25); k.at(x + Math.sin(a) * r * 0.985, yy, z + Math.cos(a) * r * 0.985, a, () => { k.box('paint', 0, 0, 0, 0.2, 1.1, 0.06, { color: hex('#4a3542'), ink: 0 }); for (const s of [-1, 1]) k.box('stone', s * 0.19, -0.05, 0.02, 0.18, 1.2, 0.14, { color: C.stoneD, ink: 0 }); k.box('stone', 0, 1.1, 0.02, 0.56, 0.16, 0.16, { color: C.stone, ink: 0 }); }); }
}
/** Tall round tower of stacked open arcades, for the middle distance. */
export function arcadeTower(d: Dresser, x: number, y: number, z: number, r: number, tiers: number, th: number) {
  const k = d.k; let R = r, Y = y; k.lathe('stone', x, y - 30, z, [[r * 1.5, 0], [r * 1.12, 22], [r * 1.12, 30]], 32, { color: C.stoneD, ink: 0 });
  for (let t = 0; t < tiers; t++) {
    const n = Math.max(9, Math.round((6.2832 * R) / 3.1)), w = (6.2832 * R) / n; k.lathe('paint', x, Y, z, [[R - 1.5, 0], [R - 1.5, th]], 28, { color: hex('#6d5058'), ink: 0 });
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; k.at(x + Math.sin(a) * R, Y, z + Math.cos(a) * R, a, () => { k.arch('stone', 0, 0, 0, w * 1.02, th * 0.84, 1, w * 0.62, th * 0.7, { seg: 8, color: mul(C.stone, 0.94 + (i % 3) * 0.03), ink: 0 }); k.cyl('stone', -w / 2, 0, 0.5, 0.26, 0.22, th * 0.84, 8, { color: C.stone, ink: 0 }); }); }
    k.lathe('stone', x, Y + th * 0.84, z, [[R - 0.6, 0], [R + 0.95, th * 0.04], [R + 0.95, th * 0.1], [R + 0.5, th * 0.16], [R - 2.6, th * 0.17]], 36, { color: C.stone, ink: 0 }); k.lathe('frieze', x, Y + th * 0.845, z, [[R + 0.97, th * 0.035], [R + 0.97, th * 0.1]], 36, { color: C.stone, ink: 0 });
    Y += th; R -= r * 0.13;
  }
  k.surf('roof', 28, 8, (u, v) => { const a = u * 6.2832, q = (R + 1.1) * Math.pow(1 - v, 1.05); return [x + Math.sin(a) * q, Y + v * R * 1.8, z + Math.cos(a) * q]; }, { wrap: true, ink: 0, tint: (_u, v) => mul(hex('#8f9fb8'), 0.85 + v * 0.2) }); k.cyl('steel', x, Y + R * 1.78, z, 0.12, 0.03, 3, 6, { color: C.brass, ink: 0 });
}
