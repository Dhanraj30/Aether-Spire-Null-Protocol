import { hex, lerp, mix3, noise, rng, type Geo, type P, type RGB } from './floor22geo';
import { barrel, canoe, crate, lampPost, lantern, woodpile, type Kit22 } from './floor22props';
import { VILLAGE, VY, type Land } from './floor22-land';
import type { Spot } from './floor22-plants';

/** Fernmere: timber houses of the northern lakes. Each one is built from the same parts with its own plan, paint and roof. */
export interface VKit extends Kit22 {
  /** Cloth that moves, with one weight per vertex: 0 where it is held. */ flap: Geo; flapW: number[]; net: Geo; netW: number[];
  smoke: { x: number; y: number; z: number; k?: number }[]; turf: Spot[]; /** Flowers on the grass roofs. */ turfBloom?: Spot[];
}
/** Runs a builder that assumes y = 0 and lifts everything it made. */
export function raised(k: Kit22, y: number, f: () => void) {
  const gs = [k.wood, k.stone, k.roof, k.cloth, k.glass, ...('flap' in k ? [(k as VKit).flap, (k as VKit).net] : [])], at = gs.map((g) => g.p.length), ls = [k.halos, k.pools, k.lamps, k.flames] as { y: number }[][], n = ls.map((l) => l.length); f();
  gs.forEach((g, i) => { for (let q = at[i] + 1; q < g.p.length; q += 3) g.p[q] += y; }); ls.forEach((l, i) => { for (let q = n[i]; q < l.length; q++) l[q].y += y; });
}
const DARK = '#5a3d2c', PALE = '#cda673', LOG = '#a5744a', WARM: RGB = [1, 0.62, 0.24], WHITE = '#ece4d2';
const put = (x: number, z: number, ry: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];

/** Hanging cloth with its free edge marked for the wind. */
export function hang(k: VKit, net: boolean, a: P, b: P, drop: number, o: { sag?: number; col?: (u: number, v: number) => RGB; nu?: number; nv?: number; uv?: (u: number, v: number) => [number, number]; w?: number; taper?: number; flat?: boolean } = {}) {
  const g = net ? k.net : k.flap, ws = net ? k.netW : k.flapW, nu = o.nu ?? 6, nv = o.nv ?? 4, n0 = g.p.length / 3, sag = o.sag ?? 0, yTop = (u: number) => lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * sag; g.at();
  g.sheet(nu, nv, (u, v) => { const c = (u - 0.5) * (1 - (o.taper ?? 0) * v) + 0.5; return [lerp(a[0], b[0], c), yTop(u) - v * drop, lerp(a[2], b[2], c)]; }, [b[2] - a[2], 0, a[0] - b[0]], { both: true, flat: o.flat, col: o.col ? (_p, _n, u, v) => o.col!(u, v) : undefined, uv: o.uv ? (u, v) => o.uv!(u, v) : (u, v) => [u, v] });
  for (let q = n0; q < g.p.length / 3; q++) { let u = 0; const dx = b[0] - a[0], dz = b[2] - a[2]; u = ((g.p[q * 3] - a[0]) * dx + (g.p[q * 3 + 2] - a[2]) * dz) / (dx * dx + dz * dz); ws.push(Math.max(0, (yTop(Math.max(0, Math.min(1, u))) - g.p[q * 3 + 1]) / Math.max(drop, 0.01)) * (o.w ?? 1) * Math.min(1, drop)); }
}

export interface House {
  x: number; z: number; /** Where the front looks. */ yaw: number; w: number; d: number; h: number; pitch: number;
  /** Which side the door is on: the gable, or the long side. */ front: 'gable' | 'long';
  wall: 'log' | 'board' | 'frame'; paint: string; trim: string; roof: string; turf?: boolean; porch?: boolean; dormer?: boolean; loft?: boolean; shutter?: string; chimney: [number, number]; seed: number; finial: 'cross' | 'spire' | 'curl'; sign?: string; barn?: boolean;
}
export function house(k: VKit, land: Land, o: House) {
  const r = rng(o.seed), ry = o.front === 'gable' ? o.yaw : o.yaw - Math.PI / 2, { w, d, h } = o, hw = w / 2, hd = d / 2, F = 0.42, W = k.wood, S = k.stone, G = k.glass; const go = (g: Geo) => g.at(o.x, 0, o.z, ry);
  const rh = hw * o.pitch, ridge = h + rh, og = 0.62, ov = 0.62, hy = (x: number) => h + rh * (1 - Math.abs(x) / hw);
  // Sides: 0 front gable (+z), 1 right (+x), 2 back gable (-z), 3 left (-x). q runs along the wall, e outward.
  const on = (s: number, q: number, y: number, e: number): P => s === 0 ? [q, y, hd + e] : s === 2 ? [q, y, -hd - e] : s === 1 ? [hw + e, y, q] : [-hw - e, y, q], nor = (s: number): P => ([[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] as P[])[s], len = (s: number) => s % 2 ? d : w;
  const bar = (g: Geo, s: number, q0: number, q1: number, y0: number, y1: number, e0: number, e1: number) => { const c = on(s, (q0 + q1) / 2, y0, (e0 + e1) / 2); return s % 2 ? g.box(c[0], y0, c[2], e1 - e0, y1 - y0, q1 - q0) : g.box(c[0], y0, c[2], q1 - q0, y1 - y0, e1 - e0); };
  const doorSide = o.front === 'gable' ? 0 : 1, paint = hex(o.paint), trim = hex(o.trim);

  // Fieldstone footing.
  go(S).tint('#8f938d'); for (const s of [0, 1, 2, 3]) { const L = len(s), n = Math.ceil(L / 0.62); for (let q = 0; q < n; q++) { const c = on(s, -L / 2 + (q + 0.5) * L / n, 0, 0); S.tint(mix3(hex('#8b908c'), hex('#aaa598'), r())).rock(c[0], 0.14, c[2], 0.4, { sx: s % 2 ? 0.75 : 1.05, sz: s % 2 ? 1.05 : 0.75, sy: 0.85, seed: r() * 90, detail: 0, moss: hex('#7c9450') }); } }
  go(W).tint('#3a2a22').box(0, F - 0.1, 0, w - 0.1, h - F, d - 0.1);

  // Walls.
  if (o.wall === 'log') {
    const lr = 0.165, n = Math.round((h - F) / (lr * 1.84)); for (let q = 0; q < n; q++) { const y = F + lr + q * (h - F) / n, v = 0.84 + r() * 0.26, c: RGB = [paint[0] * v, paint[1] * v, paint[2] * v]; W.tint(c); for (const s of [-1, 1]) W.beam([-hw - 0.34, y, s * hd], [hw + 0.34, y, s * hd], lr, 7).beam([s * hw, y + lr * 0.85, -hd - 0.34], [s * hw, y + lr * 0.85, hd + 0.34], lr, 7); }
  }
  for (const s of [0, 1, 2, 3]) {
    const L = len(s), gable = s % 2 === 0, top = (q: number) => gable ? hy(q) - 0.02 : h, y0 = o.wall === 'log' ? h - 0.05 : F, e = o.wall === 'log' ? -0.02 : 0.03; if (o.wall === 'log' && !gable) continue;
    if (o.wall === 'frame') {
      const pts: P[] = gable ? [on(s, -L / 2, F, e), on(s, L / 2, F, e), on(s, L / 2, h, e), on(s, 0, ridge, e), on(s, -L / 2, h, e)] : [on(s, -L / 2, F, e), on(s, L / 2, F, e), on(s, L / 2, h, e), on(s, -L / 2, h, e)];
      go(k.cloth).flat(pts, nor(s), undefined, pts.map((p) => { const t = 0.9 + 0.1 * Math.min(1, (p[1] - F) / 1.4); return [paint[0] * t, paint[1] * t, paint[2] * t]; }));
      go(W).tint(o.trim); const mid = Math.min(2.65, h - 0.1), posts = Math.max(3, Math.round(L / 1.45)); for (let q = 0; q <= posts; q++) { const x = lerp(-L / 2 + 0.09, L / 2 - 0.09, q / posts); bar(W, s, x - 0.085, x + 0.085, F - 0.05, h, 0, 0.1); if (gable && Math.abs(x) < L / 2 - 0.4) bar(W, s, x - 0.07, x + 0.07, h, top(x) - 0.05, 0, 0.09); }
      for (const y of [F - 0.05, mid, h - 0.09]) bar(W, s, -L / 2, L / 2, y, y + 0.18, 0, 0.12); if (gable) { const y = h + rh * 0.45, q = hw * 0.55; bar(W, s, -q, q, y, y + 0.15, 0, 0.1); }
      const brace = (q0: number, a: number, q1: number, b: number) => W.beam(on(s, q0, a, 0.05), on(s, q1, b, 0.05), 0.075, 4, 0.075, false); const p = L / posts; for (const c of [0, posts - 1]) { const x = -L / 2 + c * p, f = c ? 1 : -1; brace(x + (f > 0 ? 0 : p), F + 0.1, x + (f > 0 ? p : 0), mid); if (h > 3.6) brace(x + (f > 0 ? p : 0), mid + 0.15, x + (f > 0 ? 0 : p), h); }
      if (gable) { brace(-hw * 0.5, h + 0.1, 0, h + rh * 0.45); brace(hw * 0.5, h + 0.1, 0, h + rh * 0.45); }
    } else {
      const n = Math.round(L / 0.3), bw = L / n, gc = o.wall === 'log' ? mix3(paint, hex('#6b4a34'), 0.25) : paint; go(W);
      for (let q = 0; q < n; q++) { const a = -L / 2 + q * bw + 0.012, b = a + bw - 0.024, v = 0.84 + r() * 0.26, c: RGB = [gc[0] * v, gc[1] * v, gc[2] * v], low: RGB = [c[0] * 0.72, c[1] * 0.74, c[2] * 0.76], pts = [on(s, a, y0, e), on(s, b, y0, e), on(s, b, top(b), e)], cs = [low, low, c]; if (gable && a < 0 && b > 0) { pts.push(on(s, 0, ridge, e)); cs.push(c); } pts.push(on(s, a, top(a), e)); cs.push(c); W.flat(pts, nor(s), undefined, cs); W.tint(gc, 0.8).box(...((): [number, number, number, number, number, number] => { const m = on(s, a - 0.012, 0, e + 0.02); return [m[0], y0, m[2], s % 2 ? 0.045 : 0.05, top(a) - y0 - 0.03, s % 2 ? 0.05 : 0.045]; })()); }
      go(W).tint(o.trim); if (o.wall === 'board') { for (const q of [-1, 1]) bar(W, s, q * L / 2 - 0.09, q * L / 2 + 0.09, F, h, -0.02, 0.11); bar(W, s, -L / 2, L / 2, F - 0.04, F + 0.14, 0, 0.12); } if (gable) bar(W, s, -hw, hw, h - 0.1, h + 0.08, 0, 0.13);
    }
  }

  // Windows and door.
  const win = (s: number, q: number, y: number, ww: number, hh: number, sh = true) => {
    const e = o.wall === 'log' ? 0.14 : 0.06, lit = r() < 0.86; go(G).tint(lit ? [1, 0.74, 0.38] : [0.35, 0.48, 0.52]); bar(G, s, q - ww / 2, q + ww / 2, y, y + hh, e - 0.05, e + 0.015); go(W).tint(o.trim);
    bar(W, s, q - ww / 2 - 0.1, q + ww / 2 + 0.1, y + hh, y + hh + 0.13, e - 0.1, e + 0.12); bar(W, s, q - ww / 2 - 0.14, q + ww / 2 + 0.14, y - 0.1, y, e - 0.1, e + 0.18); for (const a of [-1, 1]) bar(W, s, q + a * (ww / 2 + 0.05) - 0.05, q + a * (ww / 2 + 0.05) + 0.05, y, y + hh, e - 0.1, e + 0.08); bar(W, s, q - 0.03, q + 0.03, y, y + hh, e, e + 0.05); for (let t = 1; t < (hh > 0.95 ? 3 : 2); t++) bar(W, s, q - ww / 2, q + ww / 2, y + hh * t / (hh > 0.95 ? 3 : 2) - 0.02, y + hh * t / (hh > 0.95 ? 3 : 2) + 0.02, e, e + 0.045);
    // A little carved crown over the window.
    const c = on(s, q, y + hh + 0.13, e + 0.06), l = on(s, q - ww / 2 - 0.08, y + hh + 0.13, e + 0.06), z = on(s, q + ww / 2 + 0.08, y + hh + 0.13, e + 0.06); W.flat([l, z, [c[0], c[1] + 0.2, c[2]]], nor(s));
    if (sh && o.shutter) { W.tint(o.shutter); for (const a of [-1, 1]) { const m = q + a * (ww / 2 + 0.32); bar(W, s, m - 0.2, m + 0.2, y, y + hh, e - 0.04, e + 0.05); W.tint(o.trim); bar(W, s, m - 0.2, m + 0.2, y + hh * 0.2, y + hh * 0.2 + 0.06, e + 0.05, e + 0.075); bar(W, s, m - 0.2, m + 0.2, y + hh * 0.75, y + hh * 0.75 + 0.06, e + 0.05, e + 0.075); W.tint(o.shutter); } }
    if (sh && r() < 0.7) { W.tint(DARK); bar(W, s, q - ww / 2, q + ww / 2, y - 0.3, y - 0.1, e + 0.04, e + 0.28); const C = go(k.cloth), n = 9; for (let t = 0; t < n; t++) { const b = on(s, q + (t / (n - 1) - 0.5) * ww * 0.9, y - 0.08 + r() * 0.07, e + 0.16 + (r() - 0.5) * 0.12); C.tint(t % 3 === 0 ? '#6f9a4a' : (['#e2604f', '#f2c14e', '#e9e3f2', '#c86fb0'] as const)[(o.seed + t) % 4]).lathe(b[0], b[1], b[2], [[0.03, 0], [0.085, 0.05], [0.06, 0.11], [0, 0.13]], 5); } }
  };
  const winY = F + 0.78, dl = len(doorSide), doorQ = o.barn ? 0 : dl > 5.6 ? -0.2 : 0; const dw = o.barn ? 1.9 : 1.05, dh = o.barn ? 2.25 : 2.05, de = o.wall === 'log' ? 0.14 : 0.07;
  go(W).tint(o.barn ? '#6d5a48' : mix3(trim, hex('#5b3524'), 0.75)); for (let q = 0; q < (o.barn ? 8 : 5); q++) { const n = o.barn ? 8 : 5, a = doorQ - dw / 2 + q * dw / n; W.col = mix3(W.col, [0.5, 0.36, 0.26], 0.04); bar(W, doorSide, a + 0.008, a + dw / n - 0.008, F - 0.02, F + dh, de - 0.05, de + 0.03 + (q % 2) * 0.012); }
  W.tint(o.trim); for (const a of [-1, 1]) bar(W, doorSide, doorQ + a * (dw / 2 + 0.09) - 0.09, doorQ + a * (dw / 2 + 0.09) + 0.09, F - 0.1, F + dh, 0, de + 0.13); bar(W, doorSide, doorQ - dw / 2 - 0.26, doorQ + dw / 2 + 0.26, F + dh, F + dh + 0.2, 0, de + 0.17); { const y = F + dh + 0.2, a = on(doorSide, doorQ - dw / 2 - 0.2, y, de + 0.08), b = on(doorSide, doorQ + dw / 2 + 0.2, y, de + 0.08), c = on(doorSide, doorQ, y + 0.36, de + 0.08); W.flat([a, b, c], nor(doorSide)); }
  W.tint('#3f3937'); for (const y of [0.35, 1.55]) bar(W, doorSide, doorQ - dw / 2 + 0.05, doorQ + dw / 2 - 0.05, F + y, F + y + 0.07, de + 0.04, de + 0.06); const kn = on(doorSide, doorQ + dw * 0.36, F + 1.0, de + 0.08); go(G).tint([1, 0.78, 0.42]).box(kn[0], kn[1], kn[2], 0.07, 0.07, 0.07);
  if (!o.barn) { const e = dl / 2 - 0.95; if (dl > 4.6) { win(doorSide, e, winY, 0.86, 1.02); win(doorSide, -e, winY, 0.86, 1.02); } } for (const s of [0, 1, 2, 3]) if (s !== doorSide) { const L = len(s); if (L > 5.2 && !o.barn) { win(s, -L * 0.25, winY, 0.86, 1.02, s !== 2); win(s, L * 0.25, winY, 0.86, 1.02, s !== 2); } else win(s, 0, winY, 0.9, 1.0, false); }
  if (h > 4.2) for (const s of [0, 1, 2, 3]) { const L = len(s), n = L > 6.4 ? 3 : 2; for (let q = 0; q < n; q++) win(s, (q - (n - 1) / 2) * L / (n + 0.25), 3.28, 0.8, 0.95, s === doorSide); }
  for (const s of [0, 2]) if (rh > 2.2) win(s, 0, h + 0.42, 0.74, 0.92, false);

  // Roof: steep, swept at the eaves, sagging a little with age.
  const u1 = (hw + ov) / hw, sag = (v: number) => -Math.sin(v * Math.PI) * 0.13, ry1 = (u: number) => ridge + 0.17 - u * u1 * rh + Math.pow(u, 3.2) * 0.5 + 0.05 * Math.sin(u * 6), Rf = o.turf ? go(k.cloth) : go(k.roof); if (!o.turf) k.roof.uv = 0.42; const rc = hex(o.roof), slope = Math.hypot(hw + ov, rh * u1);
  for (const s of [-1, 1]) {
    Rf.sheet(o.turf ? 16 : 7, o.turf ? 22 : 9, (u, v) => [s * u * (hw + ov), ry1(u) + sag(v) + (o.turf ? 0.1 + noise(u * 5 + o.seed, v * 7) * 0.12 + noise(u * 15 + s * 9, v * 19 + o.seed) * 0.13 - Math.pow(u, 12) * 0.1 : 0), lerp(-hd - og, hd + og, v)], [s * 0.7, 1, 0], { uv: (u, v) => [v * (d + 2 * og) * 0.42, (1 - u) * slope * 0.42], col: (p) => { const m = noise(p[0] * 0.8 + o.seed, p[2] * 0.8 + o.x), q = 0.86 + noise(p[0] * 2.7, p[2] * 2.7) * 0.3, c = o.turf ? mix3(mix3(hex('#5c8238'), hex('#a3b052'), m), hex('#8d7443'), Math.max(0, noise(p[0] * 1.7 + 20, p[2] * 1.7) - 0.6) * 1.8) : m > 0.58 ? mix3(rc, hex('#7f9450'), 0.65) : rc; return [c[0] * q, c[1] * q, c[2] * q]; } });
    go(W).tint('#4a3a30').sheet(3, 1, (u, v) => [s * u * (hw + ov), ry1(u) - 0.15 + Math.min(0, sag(v)), lerp(-hd - og + 0.03, hd + og - 0.03, v)], [s * 0.1, -1, 0]); if (o.turf) go(k.cloth);
    const ex = s * (hw + ov); go(W).tint(o.turf ? '#8a6748' : o.trim, 0.9).beam([ex, ry1(1) - 0.03, -hd - og], [ex, ry1(1) - 0.03, hd + og], o.turf ? 0.11 : 0.07, 5); for (let q = 0; q <= Math.round(d / 0.7); q++) { const z = lerp(-hd - 0.2, hd + 0.2, q / Math.round(d / 0.7)); W.tint(DARK).beam([s * hw * 0.96, h + 0.1, z], [ex * 0.985, ry1(0.97) - 0.2, z], 0.05, 4, 0.045); }
    // Carved bargeboards: a toothed lower edge, shaped ends.
    for (const e of [-1, 1]) { const z = e * (hd + og + 0.04), n = 11; W.tint(o.trim); for (let q = 0; q < n; q++) { const a = q / n, b = (q + 1) / n, xa = s * a * (hw + ov), xb = s * b * (hw + ov), ya = ry1(a) + 0.08, yb = ry1(b) + 0.08; W.flat([[xa, ya, z], [xb, yb, z], [xb, yb - 0.3, z], [(xa + xb) / 2, (ya + yb) / 2 - 0.4, z], [xa, ya - 0.3, z]], [0, 0, e]); W.flat([[xa, ya, z], [xb, yb, z], [xb, yb, z - e * 0.12], [xa, ya, z - e * 0.12]], [s, 1.2, 0]); } }
  }
  go(W).tint(o.turf ? '#7a5a40' : DARK).beam([0, ridge + 0.17 + sag(0.5) * 0.4, -hd - og - 0.05], [0, ridge + 0.17 + sag(0.5) * 0.4, hd + og + 0.05], 0.13, 6);
  for (const e of [-1, 1]) { const z = e * (hd + og + 0.02), y = ridge + 0.14; W.tint(o.trim); if (o.finial === 'spire') W.lathe(0, y, z, [[0.09, -0.35], [0.1, 0.2], [0.17, 0.32], [0.08, 0.46], [0.11, 0.62], [0, 1.15]], 7); else for (const s of [-1, 1]) { const t = o.finial === 'curl' ? [[0, 0], [0.3, 0.5], [0.62, 0.82], [0.92, 0.8], [0.94, 0.58], [0.76, 0.52]] : [[-0.1, -0.15], [0.16, 0.3], [0.42, 0.72], [0.6, 0.98]]; W.tube(t.map(([a, b]): P => [s * a, y + b, z]), (q) => 0.085 * (1 - q * 0.45), 5); } }
  if (o.turf) { // A living roof: a thick pelt of grass, longer at ridge and eaves, with flowers, moss cushions and a sapling.
    for (let q = 0; q < 60; q++) for (let e = 0; e < 5; e++) r(); const t = rng(o.seed * 7 + 1), top = (u: number, v: number) => VY + ry1(u) + sag(v) + 0.1, spot = (s: number, u: number, v: number): [number, number] => put(o.x, o.z, ry, s * u * (hw + ov), lerp(-hd - og, hd + og, v));
    for (let q = 0; q < 620; q++) { const s = t() < 0.5 ? -1 : 1, edge = q % 5 === 0, u = edge ? (q % 2 ? 0.96 + t() * 0.03 : t() * 0.06) : 0.03 + t() * 0.94, v = q % 9 === 0 ? (t() < 0.5 ? 0.035 : 0.965) : 0.035 + t() * 0.93, [wx, wz] = spot(s, u, v), n = noise(wx * 0.9, wz * 0.9), g = 0.8 + t() * 0.35; k.turf.push({ x: wx, y: top(u, v) - 0.02, z: wz, s: (edge ? 0.42 : 0.26) + n * 0.26 + t() * 0.12, ry: t() * 6, c: n > 0.62 ? [g * 1.3, g * 1.08, g * 0.7] : [g * 0.95, g, g * 0.85] }); }
    for (let q = 0; q < 26; q++) { const s = t() < 0.5 ? -1 : 1, u = 0.08 + t() * 0.82, v = 0.05 + t() * 0.9, [wx, wz] = spot(s, u, v); (k.turfBloom ??= []).push({ x: wx, y: top(u, v), z: wz, s: 0.7 + t() * 0.45, ry: t() * 6 }); }
    go(k.stone); for (let q = 0; q < 14; q++) { const s = t() < 0.5 ? -1 : 1, u = 0.1 + t() * 0.82, v = 0.06 + t() * 0.88; k.stone.tint(mix3(hex('#7f9a45'), hex('#a9a95a'), t())).rock(s * u * (hw + ov), ry1(u) + sag(v) + 0.1, lerp(-hd - og, hd + og, v), 0.16 + t() * 0.16, { sy: 0.45, detail: 0, seed: q }); } }

  // Dormer on the door side of a long front, or the right slope.
  if (o.dormer) { const z0 = 0, x1 = hw * 0.86, y0 = h + rh * 0.16, dwid = 1.5, dhh = 1.15; go(W).tint(mix3(paint, [0.5, 0.4, 0.3], 0.1)); if (o.wall === 'frame') go(k.cloth).tint(paint).box(x1 - 0.7, y0 - 0.3, z0, 1.4, dhh + 0.3, dwid); else W.box(x1 - 0.7, y0 - 0.3, z0, 1.4, dhh + 0.3, dwid); const fx = x1 + 0.03; (o.wall === 'frame' ? go(k.cloth) : go(W)).flat([[fx, y0 + dhh, -dwid / 2], [fx, y0 + dhh, dwid / 2], [fx, y0 + dhh + 0.85, 0]], [1, 0, 0]);
    go(G).tint([1, 0.74, 0.38]).box(x1 + 0.02, y0 + 0.2, 0, 0.05, 0.8, 0.8); go(W).tint(o.trim).box(x1 + 0.05, y0 + 0.12, 0, 0.12, 0.08, 1).box(x1 + 0.05, y0 + 1.0, 0, 0.12, 0.08, 1).box(x1 + 0.05, y0 + 0.2, 0, 0.08, 0.8, 0.05).box(x1 + 0.05, y0 + 0.58, 0, 0.08, 0.05, 0.8); for (const s of [-1, 1]) W.box(x1 + 0.05, y0 + 0.12, s * 0.45, 0.12, 0.95, 0.08);
    const R2 = o.turf ? go(k.cloth).tint('#7f9a48') : go(k.roof).tint(rc); for (const s of [-1, 1]) { R2.flat([[x1 + 0.3, y0 + dhh + 1.05, 0], [x1 + 0.3, y0 + dhh - 0.12, s * (dwid / 2 + 0.28)], [x1 - 1.9, y0 + dhh - 0.12, s * (dwid / 2 + 0.28)], [x1 - 1.9, y0 + dhh + 1.05, 0]], [0, 1, s], [[0, 0.8], [0, 0], [0.9, 0], [0.9, 0.8]]); go(W).tint(o.trim).beam([x1 + 0.32, y0 + dhh + 1.05, 0], [x1 + 0.32, y0 + dhh - 0.12, s * (dwid / 2 + 0.28)], 0.06, 4); if (o.turf) go(k.cloth).tint('#7f9a48'); else go(k.roof).tint(rc); } }

  // Chimney.
  { const [a, b] = o.chimney, cx = a * hw, cz = b * hd, out = Math.abs(a) > 0.95, y0 = out ? 0 : hy(cx) - 0.7, y1 = ridge + 0.85; go(S); const n = Math.ceil((y1 - y0) / 0.4); for (let q = 0; q < n; q++) S.tint(mix3(hex('#8d8f8c'), hex('#b1a693'), r())).box(cx + (out ? Math.sign(a) * 0.42 : 0) + (r() - 0.5) * 0.04, y0 + q * (y1 - y0) / n, cz + (r() - 0.5) * 0.04, out && q < 5 ? 1.25 - q * 0.07 : 0.82, (y1 - y0) / n + 0.02, out && q < 5 ? 1.25 - q * 0.07 : 0.82, { jitter: 0.04 }); const tx = cx + (out ? Math.sign(a) * 0.42 : 0); S.tint('#6f7072').box(tx, y1, cz, 1.02, 0.15, 1.02).tint('#a8573f').lathe(tx, y1 + 0.13, cz, [[0.2, 0], [0.17, 0.42], [0.2, 0.46]], 8); const [wx, wz] = put(o.x, o.z, ry, tx, cz); k.smoke.push({ x: wx, y: VY + y1 + 0.55, z: wz, k: 0.85 + r() * 0.3 }); }

  // Porch or doorstep.
  const loc = (q: number, e: number): [number, number] => { const p = on(doorSide, q, 0, e); return put(o.x, o.z, ry, p[0], p[2]); }, col = (q: number, e: number, rad: number) => { const [cx, cz] = loc(q, e); k.colliders.push({ x: cx, z: cz, r: rad }); };
  const deck = (q0: number, q1: number, e0: number, e1: number, y: number) => { const a = on(doorSide, q0, 0, e0), b = on(doorSide, q1, 0, e1); land.decks.push({ x: o.x, z: o.z, sin: Math.sin(ry), cos: Math.cos(ry), x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), y: VY + y }); };
  if (o.porch) {
    const pd = 1.75, pw = dl / 2 - 0.05, n = Math.round(pw * 2 / 0.3); go(W); for (let q = 0; q < n; q++) { W.tint(PALE, 0.72 + r() * 0.2); bar(W, doorSide, lerp(-pw, pw, q / n) + 0.01, lerp(-pw, pw, (q + 1) / n) - 0.01, 0.22, 0.34, 0.02, pd); } W.tint(DARK); bar(W, doorSide, -pw, pw, 0.02, 0.24, pd - 0.14, pd - 0.02); deck(-pw, pw, 0, pd, 0.34);
    W.tint(PALE, 0.8); bar(W, doorSide, doorQ - 0.8, doorQ + 0.8, -0.05, 0.17, pd, pd + 0.4); deck(doorQ - 0.8, doorQ + 0.8, pd, pd + 0.4, 0.17);
    const top = Math.min(2.75, h - 0.1), low = 2.32, ps = [-pw + 0.12, doorQ - 0.95, doorQ + 0.95, pw - 0.12]; for (const q of ps) { const c = on(doorSide, q, 0, pd - 0.12); W.tint(o.trim).box(c[0], 0.3, c[2], 0.2, 0.3, 0.2).lathe(c[0], 0.58, c[2], [[0.075, 0], [0.1, 0.12], [0.065, 0.26], [0.085, 0.75], [0.06, 1.22], [0.1, 1.36], [0.1, 1.5]], 7).box(c[0], 2.05, c[2], 0.2, 0.16, 0.2); col(q, pd - 0.12, 0.2); }
    bar(W, doorSide, -pw, pw, 2.2, 2.36, pd - 0.2, pd - 0.04); for (let q = 0; q < ps.length; q++) for (const f of [-1, 1]) { const x = ps[q] + f * 0.42; if (Math.abs(x) < pw) W.beam(on(doorSide, ps[q], 1.75, pd - 0.12), on(doorSide, x, 2.22, pd - 0.12), 0.045, 4, 0.045, false); }
    for (const [a, b] of [[ps[0], ps[1]], [ps[2], ps[3]]]) { W.tint(o.trim); bar(W, doorSide, a, b, 1.08, 1.16, pd - 0.17, pd - 0.06); bar(W, doorSide, a, b, 0.5, 0.56, pd - 0.15, pd - 0.08); const m = Math.max(2, Math.round((b - a) / 0.2)); for (let q = 1; q < m; q++) { const x = lerp(a, b, q / m); bar(W, doorSide, x - 0.05, x + 0.05, 0.56, 1.08, pd - 0.13, pd - 0.1); } for (let x = a + 0.4; x < b - 0.1; x += 0.45) col(x, pd - 0.12, 0.2); }
    const R3 = o.turf ? go(k.cloth).tint('#7f9a48') : go(k.roof).tint(rc), ea = on(doorSide, -pw - 0.3, low, pd + 0.35), eb = on(doorSide, pw + 0.3, low, pd + 0.35), ia = on(doorSide, -pw - 0.3, top + 0.12, 0.02), ib = on(doorSide, pw + 0.3, top + 0.12, 0.02), up = nor(doorSide), ul = (dl + 0.6) * 0.42; if (!o.turf) R3.flat([ia, ib, eb, ea], [up[0], 2, up[2]], [[0, 0.9], [ul, 0.9], [ul, 0], [0, 0]]); else { const t = rng(o.seed + 400), pt = (u: number, v: number): P => { const a = [0, 1, 2].map((e) => lerp(lerp(ia[e], ib[e], u), lerp(ea[e], eb[e], u), v)) as P; a[1] += 0.03 + noise(u * 14 + o.seed, v * 5) * 0.13; return a; }; R3.sheet(18, 6, pt, [up[0], 2, up[2]], { col: (p) => { const m = noise(p[0] * 0.9 + 4, p[2] * 0.9), q = 0.86 + noise(p[0] * 2.7, p[2] * 2.7) * 0.3, c = mix3(hex('#5c8238'), hex('#a3b052'), m); return [c[0] * q, c[1] * q, c[2] * q]; } });
      for (let q = 0; q < 170; q++) { const edge = q % 4 === 0, p = pt(t(), edge ? 0.97 : t()), [wx, wz] = put(o.x, o.z, ry, p[0], p[2]), g = 0.8 + t() * 0.35; k.turf.push({ x: wx, y: VY + p[1] - 0.02, z: wz, s: (edge ? 0.4 : 0.26) + t() * 0.2, ry: t() * 6, c: q % 3 ? [g * 0.95, g, g * 0.85] : [g * 1.25, g * 1.06, g * 0.7] }); if (q % 17 === 0) (k.turfBloom ??= []).push({ x: wx, y: VY + p[1], z: wz, s: 0.75, ry: t() * 6 }); } } go(W).tint('#4a3a30').flat([ia, ib, eb, ea].map((p): P => [p[0], p[1] - 0.09, p[2]]), [0, -1, 0]).tint(o.trim).beam([ea[0], ea[1] - 0.03, ea[2]], [eb[0], eb[1] - 0.03, eb[2]], 0.07, 5);
    for (let q = -3; q < 0; q++) go(W).tint(LOG, 0.8 + r() * 0.3).box(...((): [number, number, number, number, number, number] => { const p = on(doorSide, pw - 0.75, 0, 0.35); return [p[0], 0.34 + (q + 3) * 0.14, p[2], doorSide ? 0.4 : 0.9, 0.12, doorSide ? 0.9 : 0.4]; })());
  } else { const c = on(doorSide, doorQ, 0, 0.5); go(S).tint('#a09d92').box(c[0], -0.05, c[2], doorSide ? 0.9 : 1.6, 0.2, doorSide ? 1.6 : 0.9, { jitter: 0.03 }); deck(doorQ - 0.8, doorQ + 0.8, 0.05, 0.95, 0.15); }
  const [lx, lz] = loc(doorQ + dw / 2 + 0.42, de + 0.3); lantern(k, lx, F + 1.45, lz, 0.78); const [px, pz] = loc(doorQ, o.porch ? 2.7 : 1.6); k.pools.push({ x: px, y: 0.05, z: pz, s: 2.8, c: WARM, a: 0.2 }); k.lamps.push({ x: px, y: 1.7, z: pz, r: 5.5, k: 0.55, ch: 1 });
  if (o.loft) { // Railed balcony under the front gable.
    go(W).tint(PALE, 0.8); bar(W, doorSide, -hw + 0.3, hw - 0.3, h - 0.02, h + 0.08, 0.05, 1.0); W.tint(o.trim); for (let q = 0; q <= 12; q++) { const x = lerp(-hw + 0.35, hw - 0.35, q / 12); bar(W, doorSide, x - 0.05, x + 0.05, h + 0.08, h + 0.72, 0.9, 0.95); } bar(W, doorSide, -hw + 0.3, hw - 0.3, h + 0.72, h + 0.8, 0.85, 1.0); for (const q of [-hw + 0.5, hw - 0.5]) W.beam(on(doorSide, q, h - 0.9, 0.05), on(doorSide, q, h, 0.9), 0.07, 5); }
  if (o.sign) { const a = on(doorSide, -dl / 2 + 0.25, 3.0, 0.1), b = on(doorSide, -dl / 2 + 0.25, 3.0, 1.3), m = on(doorSide, -dl / 2 + 0.25, 2.2, 0.75); go(W).tint('#3f3937').beam(a, b, 0.04, 5).tint(o.sign); if (doorSide) W.box(m[0], m[1], m[2], 0.9, 0.62, 0.08); else W.box(m[0], m[1], m[2], 0.08, 0.62, 0.9); W.tint('#e9d7a4'); for (const f of [-1, 1]) { if (doorSide) W.flat([[m[0] - 0.3, 2.4, m[2] + f * 0.05], [m[0] + 0.3, 2.4, m[2] + f * 0.05], [m[0] + 0.2, 2.3, m[2] + f * 0.05], [m[0] - 0.2, 2.3, m[2] + f * 0.05]], [0, 0, f]).flat([[m[0], 2.44, m[2] + f * 0.05], [m[0], 2.76, m[2] + f * 0.05], [m[0] + 0.26, 2.46, m[2] + f * 0.05]], [0, 0, f]); else W.flat([[m[0] + f * 0.05, 2.4, m[2] - 0.3], [m[0] + f * 0.05, 2.4, m[2] + 0.3], [m[0] + f * 0.05, 2.3, m[2] + 0.2], [m[0] + f * 0.05, 2.3, m[2] - 0.2]], [f, 0, 0]).flat([[m[0] + f * 0.05, 2.44, m[2]], [m[0] + f * 0.05, 2.76, m[2]], [m[0] + f * 0.05, 2.46, m[2] + 0.26]], [f, 0, 0]); } }

  // The body: circles just inside the walls.
  const R = 1.15, nx = Math.max(2, Math.ceil((w - 1.6) / 1.5) + 1), nz = Math.max(2, Math.ceil((d - 1.6) / 1.5) + 1); for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) if (!a || !b || a === nx - 1 || b === nz - 1) { const [cx, cz] = put(o.x, o.z, ry, lerp(-hw + R - 0.12, hw - R + 0.12, a / (nx - 1)), lerp(-hd + R - 0.12, hd - R + 0.12, b / (nz - 1))); k.colliders.push({ x: cx, z: cz, r: R }); }
}

/** Compass place on the village ring: t in degrees, 0 = +z, 90 = +x; the house looks back at the square. */
const ring = (t: number, r: number, turn = 0) => { const a = t * Math.PI / 180; return { x: VILLAGE.x + Math.sin(a) * r, z: VILLAGE.z + Math.cos(a) * r, yaw: a + Math.PI + turn }; };
export const HOUSES: House[] = [
  { ...ring(217, 15.0, 0.1), w: 5.4, d: 6.0, h: 2.75, pitch: 1.35, front: 'gable', wall: 'log', paint: '#a5744a', trim: '#6b4630', roof: '#6f7a86', turf: true, porch: true, shutter: '#4f7a72', chimney: [0.45, -0.3], seed: 11, finial: 'curl' },
  { ...ring(245, 15.4), w: 5.2, d: 6.4, h: 2.95, pitch: 1.55, front: 'long', wall: 'board', paint: '#9c4434', trim: WHITE, roof: '#6a727c', dormer: true, shutter: '#ece4d2', chimney: [0.0, 0.62], seed: 23, finial: 'spire' },
  { ...ring(274, 15.2), w: 6.8, d: 6.6, h: 5.0, pitch: 1.3, front: 'gable', wall: 'frame', paint: '#eadfc4', trim: '#5d3f2d', roof: '#7d5a4c', porch: true, shutter: '#3f6d74', chimney: [1.0, -0.25], seed: 37, finial: 'cross', sign: '#2f6d74' },
  { ...ring(329, 15.6), w: 5.0, d: 5.6, h: 2.9, pitch: 1.75, front: 'gable', wall: 'board', paint: '#c79a4a', trim: WHITE, roof: '#5f6a70', loft: true, shutter: '#7a4a3a', chimney: [-0.4, -0.4], seed: 41, finial: 'curl' },
  { ...ring(355, 15.4), w: 4.9, d: 6.0, h: 3.0, pitch: 1.6, front: 'long', wall: 'frame', paint: '#e4d2b4', trim: '#6a4a34', roof: '#8a5a48', dormer: true, shutter: '#8c3f35', chimney: [0.0, -0.66], seed: 53, finial: 'cross' },
  { ...ring(22, 15.6), w: 5.3, d: 5.8, h: 3.05, pitch: 1.5, front: 'gable', wall: 'board', paint: '#5f8390', trim: WHITE, roof: '#6c7078', porch: true, shutter: '#e9d9b0', chimney: [0.42, 0.1], seed: 67, finial: 'spire' },
  { ...ring(48, 15.2), w: 4.7, d: 5.0, h: 2.7, pitch: 1.4, front: 'gable', wall: 'log', paint: '#8a6446', trim: '#4f7d5a', roof: '#64707a', turf: true, shutter: '#4f7d5a', chimney: [-0.45, -0.2], seed: 71, finial: 'cross' },
  { ...ring(143, 15.2), w: 5.4, d: 5.8, h: 3.1, pitch: 1.25, front: 'gable', wall: 'board', paint: '#5b4a40', trim: '#a88258', roof: '#5b6268', barn: true, chimney: [-0.5, -0.5], seed: 83, finial: 'curl' },
];
export const WELL = { x: -79.8, z: -58.2 };

function well(k: VKit, x: number, z: number) {
  const S = k.stone.at(x, 0, z), W = k.wood.at(x, 0, z); for (let y = 0; y < 4; y++) for (let q = 0; q < 11; q++) { const g = (q + (y % 2) * 0.5) / 11 * 6.283; S.tint(mix3(hex('#8d9390'), hex('#b3aa98'), ((q * 7 + y * 3) % 5) / 5)).at(x, 0, z, -g).box(1.0, y * 0.23, 0, 0.36, 0.225, 0.56, { jitter: 0.025 }); } S.at(x, 0, z).tint('#263b40').lathe(0, 0.35, 0, [[0.85, 0], [0, 0]], 14);
  W.tint(DARK); for (const s of [-1, 1]) W.box(s * 1.05, 0.9, 0, 0.2, 1.75, 0.2).beam([s * 1.05, 2.0, 0], [s * 1.05, 2.62, 0.65], 0.06, 4).beam([s * 1.05, 2.0, 0], [s * 1.05, 2.62, -0.65], 0.06, 4); W.tint(PALE).beam([-1.2, 1.75, 0], [1.35, 1.75, 0], 0.1, 7).tint('#d8c8a0').beam([0.1, 1.75, 0.08], [0.1, 1.12, 0.08], 0.02, 4); W.tint('#a87850').lathe(0.1, 0.8, 0.08, [[0.15, 0], [0.19, 0.32]], 9).tint('#3f3937').beam([1.35, 1.75, 0], [1.35, 1.4, 0], 0.03, 4).beam([1.35, 1.4, 0], [1.55, 1.4, 0], 0.03, 4);
  k.roof.uv = 0.42; for (const s of [-1, 1]) { k.roof.at(x, 0, z).tint('#6f7a86').flat([[-1.6, 3.5, 0], [1.6, 3.5, 0], [1.6, 2.5, s * 1.15], [-1.6, 2.5, s * 1.15]], [0, 1, s], [[0, 0.6], [1.3, 0.6], [1.3, 0], [0, 0]]); W.tint('#4a3a30').flat([[-1.6, 3.42, 0], [1.6, 3.42, 0], [1.6, 2.42, s * 1.15], [-1.6, 2.42, s * 1.15]], [0, -1, -s * 0.2]); for (const e of [-1, 1]) W.tint('#8a6748').beam([e * 1.62, 3.55, 0], [e * 1.62, 2.45, s * 1.2], 0.06, 4); }
  for (const e of [-1, 1]) for (const s of [-1, 1]) W.beam([e * 1.62, 3.45, 0], [e * 1.62, 3.95, s * 0.35], 0.045, 4, 0.03); lantern(k, x - 0.72, 1.85, z, 0.7); k.colliders.push({ x, z, r: 1.3 });
}
/** Narrow trader's stall; the counter faces local +z. */
function stand(k: VKit, x: number, z: number, ry: number, cols: [string, string], fish: boolean, seed: number) {
  const W = k.wood.at(x, 0, z, ry), r = rng(seed); W.tint(DARK); for (const s of [-1, 1]) W.beam([s * 1.45, 0, 0.6], [s * 1.45, 2.22, 0.6], 0.07, 6).beam([s * 1.45, 0, -0.7], [s * 1.45, 2.68, -0.7], 0.07, 6); W.tint(PALE).box(0, 0.84, 0.45, 3.1, 0.08, 0.85); for (let q = 0; q < 10; q++) W.tint(LOG, 0.8 + r() * 0.3).box(-1.38 + q * 0.306, 0.05, 0.8, 0.28, 0.8, 0.05);
  for (const y of [0.9, 1.6]) W.tint(PALE, 0.9).box(0, y, -0.7, 2.9, 0.06, 0.4);
  const a = put(x, z, ry, -1.75, 1.15), b = put(x, z, ry, 1.75, 1.15); for (const lay of [0, 1]) k.cloth.at(x, 0, z, ry).sheet(14, 4, (u, v) => [lerp(-1.75, 1.75, u), lerp(2.92, 2.25, v) - Math.sin(v * Math.PI) * 0.1 - lay * 0.02, lerp(-0.95, 1.15, v)], [0, lay ? -1 : 1, 0], { flat: true, col: (_p, _n, u) => hex(cols[Math.floor(Math.min(0.999, u + 0.01) * 7) % 2], lay ? 0.55 : 0.86) });
  hang(k, false, [a[0], 2.25, a[1]], [b[0], 2.25, b[1]], 0.32, { nu: 14, nv: 2, w: 0.7, flat: true, col: (u) => hex(cols[Math.floor(Math.min(0.999, u + 0.01) * 7) % 2], 0.92) });
  const C = k.cloth.at(x, 0, z, ry), hue = fish ? ['#a9bcc2', '#c98a72', '#8fb0b4'] : ['#d86a5a', '#e8b14f', '#86a94f', '#8c78c8', '#d8c49a']; for (let q = 0; q < 16; q++) { const px = -1.3 + (q % 8) * 0.37, pz = 0.3 + (q >> 3) * 0.32, c = hue[Math.floor(r() * hue.length)]; C.tint(c); if (fish) C.sheet(6, 4, (u, v) => { const g = u * 6.283, t = v * 2 - 1, w = 0.07 * (1 - t * t) + (v > 0.95 ? 0.05 : 0.002); return [px + Math.cos(g) * w * 0.8, 0.93 + Math.sin(g) * w * 0.4, pz + t * 0.16]; }, (p) => [p[0] - px, p[1] - 0.93, 0], { loop: true }); else C.lathe(px, 0.88, pz, r() < 0.5 ? [[0.05, 0], [0.09, 0.07], [0.04, 0.17], [0.055, 0.24], [0, 0.24]] : [[0.11, 0], [0.12, 0.09], [0.07, 0.15], [0, 0.15]], 7); }
  for (const y of [0.96, 1.66]) for (let q = 0; q < 7; q++) C.tint(hue[Math.floor(r() * hue.length)]).lathe(-1.2 + q * 0.4, y, -0.7, [[0.08, 0], [0.12, 0.1], [0.05, 0.22], [0.06, 0.28], [0, 0.28]], 7);
  const [lx, lz] = put(x, z, ry, 1.3, 0.75); lantern(k, lx, 1.6, lz, 0.7); for (const s of [-1, 0, 1]) { const [cx, cz] = put(x, z, ry, s * 0.95, 0); k.colliders.push({ x: cx, z: cz, r: 0.88 }); }
}
function cart(k: VKit, x: number, z: number, ry: number) {
  const W = k.wood.at(x, 0, z, ry); W.tint('#8f6a48').box(0, 0.72, 0, 1.3, 0.1, 2.3); for (const s of [-1, 1]) { for (let q = 0; q < 3; q++) W.tint(LOG, 0.85 + q * 0.08).box(s * 0.68, 0.84 + q * 0.19, 0, 0.06, 0.17, 2.3); W.tint(DARK).beam([s * 0.45, 0.72, 1.1], [s * 0.4, 0.5, 2.7], 0.05, 5); const ax = s * 0.86; W.tint('#7a5238'); const rim: P[] = []; for (let q = 0; q <= 16; q++) { const g = q / 16 * 6.283; rim.push([ax, 0.58 + Math.sin(g) * 0.56, Math.cos(g) * 0.56]); } W.tube(rim, 0.055, 5); for (let q = 0; q < 8; q++) { const g = q / 8 * 6.283; W.beam([ax, 0.58, 0], [ax, 0.58 + Math.sin(g) * 0.54, Math.cos(g) * 0.54], 0.03, 4, 0.03, false); } W.tint('#3f3937').beam([ax - 0.1, 0.58, 0], [ax + 0.1, 0.58, 0], 0.1, 8); }
  const C = k.cloth.at(x, 0, z, ry), r = rng(9); for (let q = 0; q < 26; q++) { const c = q % 5 === 0 ? '#d9822f' : q % 3 ? '#cfb25e' : '#c4a552'; C.tint(c, 0.85 + r() * 0.3).lathe((r() - 0.5) * 1.0, 0.8 + r() * 0.45, (r() - 0.5) * 1.9, [[0.16, 0], [0.24, 0.12], [0.16, 0.26], [0, 0.3]], 7); }
  for (const s of [-0.7, 0.6]) { const [cx, cz] = put(x, z, ry, 0, s); k.colliders.push({ x: cx, z: cz, r: 0.95 }); }
}
/** Net hung to dry between two poles. */
export function netRack(k: VKit, x: number, z: number, ry: number, w = 3) {
  const W = k.wood.at(x, 0, z, ry).tint(PALE, 0.85); for (const s of [-1, 1]) W.beam([s * w / 2, -0.2, 0], [s * w / 2 + s * 0.06, 2.35, 0], 0.07, 6, 0.05).beam([s * w / 2, 1.0, 0], [s * (w / 2 + 0.55), 0, 0.3], 0.035, 4); W.beam([-w / 2 - 0.2, 2.2, 0], [w / 2 + 0.2, 2.2, 0], 0.05, 5);
  const a = put(x, z, ry, -w / 2, 0), b = put(x, z, ry, w / 2, 0); hang(k, true, [a[0], 2.18, a[1]], [b[0], 2.18, b[1]], 1.7, { nu: 10, nv: 6, sag: 0, w: 0.8, col: () => [0.86, 0.80, 0.62], uv: (u, v) => [0.51 + u * 0.48, 0.01 + (1 - v) * 0.48] });
  for (let q = 0; q < 7; q++) { const [px, pz] = put(x, z, ry, lerp(-w / 2, w / 2, (q + 0.5) / 7), 0.06); k.cloth.at(px, 0, pz).tint(q % 2 ? '#5fb7a8' : '#d5854a').lathe(0, 2.02, 0, [[0, 0], [0.08, 0.05], [0.08, 0.12], [0, 0.17]], 7); }
  for (const s of [-1, 0, 1]) k.colliders.push({ x: x + Math.cos(ry) * s * w * 0.38, z: z - Math.sin(ry) * s * w * 0.38, r: 0.42 });
}
export function fence(k: VKit, pts: [number, number][], solid = true) {
  const r = rng(Math.round(Math.abs(pts[0][0] * 9 + pts[0][1]))), W = k.wood.at(); for (let q = 0; q < pts.length - 1; q++) { const [ax, az] = pts[q], [bx, bz] = pts[q + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.26)); for (const y of [0.32, 0.78]) W.tint('#8a6748').beam([ax, y, az], [bx, y, bz], 0.04, 4); for (let e = 0; e <= n; e++) { const t = e / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), h = 0.98 + r() * 0.16; W.tint(PALE, 0.72 + r() * 0.24).beam([x, -0.15, z], [x + (r() - 0.5) * 0.06, h, z], 0.05, 5, 0.018); } if (solid) for (let e = 0; e <= Math.ceil(L / 0.7); e++) { const t = e / Math.ceil(L / 0.7); k.colliders.push({ x: lerp(ax, bx, t), z: lerp(az, bz, t), r: 0.25 }); } }
}
/** Pennants on a line between two houses. */
function bunting(k: VKit, a: P, b: P, seed: number) {
  const cols = ['#d86a5a', '#e8b14f', '#5fa8a4', '#ece4d2', '#6f8f4a'], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.62), sag = L * 0.075, at = (t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)]; const line: P[] = []; for (let q = 0; q <= 14; q++) line.push(at(q / 14)); k.wood.at().tint('#d8c8a0').tube(line, 0.012, 3);
  for (let q = 0; q < n; q++) hang(k, false, at((q + 0.18) / n), at((q + 0.82) / n), 0.5, { nu: 1, nv: 2, taper: 0.96, w: 0.9, col: () => hex(cols[(q + seed) % 5]) });
}
function laundry(k: VKit, a: [number, number], b: [number, number]) {
  const W = k.wood.at().tint(PALE, 0.8); for (const p of [a, b]) { W.beam([p[0], -0.2, p[1]], [p[0], 2.2, p[1]], 0.06, 5); k.colliders.push({ x: p[0], z: p[1], r: 0.25 }); } W.tint('#d8c8a0').beam([a[0], 2.1, a[1]], [b[0], 2.1, b[1]], 0.012, 3); const at = (t: number): P => [lerp(a[0], b[0], t), 2.1, lerp(a[1], b[1], t)];
  for (const [t0, t1, d, c] of [[0.08, 0.3, 1.1, '#e9e2d0'], [0.35, 0.48, 0.75, '#b8604e'], [0.53, 0.78, 1.25, '#7fa3ac'], [0.82, 0.94, 0.6, '#e3c67a']] as const) hang(k, false, at(t0), at(t1), d, { nu: 4, nv: 5, col: (_u, v) => hex(c, 0.92 + v * 0.08) });
}
function patch(k: VKit, x: number, z: number, ry: number) {
  const W = k.wood.at(x, 0, z, ry), C = k.cloth, r = rng(Math.round(-x * 3)); W.tint('#7a5a40').box(0, -0.02, 0.8, 2.6, 0.2, 0.09).box(0, -0.02, -0.8, 2.6, 0.2, 0.09).box(1.3, -0.02, 0, 0.09, 0.2, 1.6).box(-1.3, -0.02, 0, 0.09, 0.2, 1.6); C.at(x, 0, z, ry).tint('#6a4c37').box(0, 0, 0, 2.5, 0.12, 1.5);
  for (let q = 0; q < 15; q++) { const px = -1.05 + (q % 5) * 0.52, pz = -0.5 + Math.floor(q / 5) * 0.5, s = 0.8 + r() * 0.5; for (let e = 0; e < 5; e++) { const g = e / 5 * 6.283 + q; C.tint(q % 5 < 2 ? '#7fae54' : q % 5 === 2 ? '#a7b860' : '#5f9155', 0.85 + r() * 0.3).flat([[px, 0.1, pz], [px + Math.cos(g - 0.5) * 0.14 * s, 0.24 * s, pz + Math.sin(g - 0.5) * 0.14 * s], [px + Math.cos(g) * 0.24 * s, 0.22 * s, pz + Math.sin(g) * 0.24 * s], [px + Math.cos(g + 0.5) * 0.14 * s, 0.24 * s, pz + Math.sin(g + 0.5) * 0.14 * s]], [Math.cos(g) * 0.2, 1, Math.sin(g) * 0.2]); } }
  k.colliders.push({ x: x + Math.cos(ry) * 0.7, z: z - Math.sin(ry) * 0.7, r: 0.85 }, { x: x - Math.cos(ry) * 0.7, z: z + Math.sin(ry) * 0.7, r: 0.85 });
}
export function bench(k: Kit22, x: number, z: number, ry: number) { k.wood.at(x, 0, z, ry).tint(PALE, 0.85).box(0, 0.4, 0, 1.7, 0.08, 0.42).tint(DARK).box(-0.6, 0, 0, 0.12, 0.4, 0.38).box(0.6, 0, 0, 0.12, 0.4, 0.38); k.colliders.push({ x: x + Math.cos(ry) * 0.45, z: z - Math.sin(ry) * 0.45, r: 0.42 }, { x: x - Math.cos(ry) * 0.45, z: z + Math.sin(ry) * 0.45, r: 0.42 }); }

export function buildVillage(k: VKit, land: Land) {
  raised(k, VY, () => {
    for (const h of HOUSES) house(k, land, h);
    well(k, WELL.x, WELL.z);
    // Fenn's stall stands behind Fenn; the fish stall faces the way down to the cave.
    stand(k, -73.55, -59.5, 0.8, ['#58a39f', '#eadfc2'], false, 5); stand(k, -80.3, -69.5, 1.35, ['#c9705a', '#ece0c4'], true, 8);
    cart(k, -70.4, -53.9, 0.55); netRack(k, -66.0, -57.6, 1.9, 3.2); netRack(k, -66.6, -71.0 + 0.9, 0.5, 2.2);
    for (const [x, z, q] of [[-69.4, -62.0, 0.4], [-82.6, -62.2, 2.6], [-75.6, -53.6, -1.2], [-79.2, -74.6, 0.2], [-86.2, -55.0, 0.9], [-68.6, -69.2, 3.4]] as const) lampPost(k, x, z, q, 2.9);
    for (const [x, z, s] of [[-72.2, -72.6, 1], [-72.8, -73.5, 0.85], [-86.6, -65.4, 0.95], [-74.8, -51.5, 0.9], [-80.8, -51.4, 1], [-67.6, -50.0, 0.9]] as const) barrel(k, x, z, s); for (const [x, z, s, q] of [[-71.4, -70.6, 0.75, 0.3], [-86.9, -57.2, 0.7, 0.8], [-75.9, -51.2, 0.6, 0.4]] as const) crate(k, x, z, s, q); crate(k, -71.4, -70.6, 0.5, 0.9, 0.75);
    woodpile(k, -88.2, -76.0, 0.8); woodpile(k, -66.9, -54.6, 2.2); bench(k, -76.7, -56.2, 0.3); bench(k, -83.2, -59.9, 1.45); laundry(k, [-87.2, -51.9], [-84.0, -52.7]);
    patch(k, -80.7, -46.0, 0.1); canoe(k, -69.6, 0.35, -76.0, 0.65); k.wood.at(-69.6, 0, -76.0, 0.65).tint(DARK).box(0, 0, -1.2, 1.2, 0.36, 0.14).box(0, 0, 1.2, 1.2, 0.36, 0.14); for (const s of [-1.2, 0, 1.2]) k.colliders.push({ x: -69.6 + Math.sin(0.65) * s, z: -76.0 + Math.cos(0.65) * s, r: 0.7 });
    for (const f of [[[-73.6, -45.2], [-73.4, -48.6]], [[-81.0, -47.0], [-80.4, -50.2]], [[-66.6, -47.2], [-67.2, -50.6]], [[-91.6, -65.6], [-88.6, -65.9]], [[-88.8, -73.6], [-86.6, -71.4]], [[-93.4, -57.6], [-90.2, -57.8]]] as [number, number][][]) fence(k, f);
    const eave = (i: number, side: number): P => { const h = HOUSES[i], c = Math.cos(h.yaw), s = Math.sin(h.yaw), f = (h.front === 'gable' ? h.d : h.w) / 2 + 0.7; return [h.x + s * f + c * side, h.h + 0.35, h.z + c * f - s * side]; };
    bunting(k, eave(3, 0), eave(5, 0), 0); bunting(k, eave(2, -2.6), eave(3, 2), 2); bunting(k, eave(0, -1.8), eave(1, 1.8), 1);
  });
}
