import { Geo, clamp, lerp, norm, rng, type P, type RGB } from './floor22geo';
import type { Kit75 } from './floor75arch';

/** Architecture for the dungeons. Rooms are regular polygons whose bays face the four compass points; k = 0 is north (+z), counting clockwise. */
export type Arch = (t: number) => number;
export const round: Arch = (t) => Math.sqrt(Math.max(0, 1 - t * t));
export const basket: Arch = (t) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.5)), 1 / 2.2);
export const TAU = Math.PI * 2;
export const shadeC = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Every buffer and list one dungeon collects. Kit75's names are kept, so the floor 75 parts fit too. */
export interface DKit extends Kit75 {
  /** Same stone as `stone`, but throwing shadows: piers, props, rubble. */ cast: Geo;
  /** Dressed stone that throws no shadow: ribs, mouldings, wall columns, inlays. */ cut: Geo; floor: Geo; /** Roots, timber, driftwood. */ org: Geo; /** Hanging alpha cards. */ leaf: Geo; shard: Geo;
  r: () => number;
  arch: Arch; style: 'ember' | 'sunken' | 'bells';
  wall: RGB; trim: RGB; ceil: RGB; pave: RGB; dark: RGB;
}
export interface Room { x: number; z: number; /** Distance from the centre to each wall. */ a: number; n: number }
export interface Fr { x: number; z: number; ry: number }
/** Frame of bay k: local x runs along the wall, local +z points into the room. */
export function frame(R: Room, k: number, a = R.a): Fr { const f = k / R.n * TAU; return { x: R.x + Math.sin(f) * a, z: R.z + Math.cos(f) * a, ry: f + Math.PI }; }
export const use = (g: Geo, f: Fr) => g.at(f.x, 0, f.z, f.ry);
export const world = (f: Fr, x: number, y: number, z: number): P => { const c = Math.cos(f.ry), s = Math.sin(f.ry); return [f.x + x * c + z * s, y, f.z - x * s + z * c]; };
export const side = (R: Room, a = R.a) => 2 * a * Math.tan(Math.PI / R.n);
/** Distance from the centre to the wall in direction f. */
export const polyR = (R: Room, f: number, a = R.a) => { const s = TAU / R.n, d = f - Math.round(f / s) * s; return a / Math.cos(d); };
export const corner = (R: Room, k: number, a = R.a): [number, number] => { const f = (k + 0.5) / R.n * TAU, q = a / Math.cos(Math.PI / R.n); return [R.x + Math.sin(f) * q, R.z + Math.cos(f) * q]; };

/** Stone block with worn, chamfered edges, base at y in the current frame. */
export function block(g: Geo, r: () => number, cx: number, y: number, cz: number, w: number, h: number, d: number, b = 0.04, o: { top?: number; jitter?: number; c?: RGB; /** Stands against a wall: the hidden rear is left out. */ rear?: boolean } = {}): void {
  b = Math.min(b, w * 0.3, h * 0.3, d * 0.3); const H = [w / 2, h / 2, d / 2], t = o.top ?? 1, j = o.jitter ?? 0, c = shadeC(o.c ?? g.col, 0.9 + r() * 0.2), ou = r() * 4, ov = r() * 4, off = Array.from({ length: 8 }, (): P => [(r() - 0.5) * 2 * j, (r() - 0.5) * 2 * j, (r() - 0.5) * 2 * j]);
  const v = (ax: number, s: number[]): P => { const k = (s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0), q = [0, 1, 2].map((i) => s[i] * (H[i] - (i === ax ? 0 : b)) * (i !== 1 && s[1] > 0 ? t : 1) + off[k][i]); return [cx + q[0], y + h / 2 + q[1], cz + q[2]]; };
  const put = (pts: P[], n: P, col: RGB) => { const m = Math.abs(n[1]) > 0.6 ? 1 : Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2; g.flat(pts, n, pts.map((q): [number, number] => [(m === 0 ? q[2] : q[0]) * g.uv + ou, (m === 1 ? q[2] : q[1]) * g.uv + ov]), col); };
  const lit = shadeC(c, 1.14);
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    if ((a === 1 && s < 0 && y < 0.02) || (o.rear && a === 2 && s < 0)) continue; const e = (a + 1) % 3, f = (a + 2) % 3, n: P = [0, 0, 0]; n[a] = s;
    const at = (p: number, q: number) => { const S = [0, 0, 0]; S[a] = s; S[e] = p; S[f] = q; return S; };
    put([v(a, at(-1, -1)), v(a, at(1, -1)), v(a, at(1, 1)), v(a, at(-1, 1))], n, c);
    for (const p of [-1, 1]) { if (o.rear && e === 2 && p < 0) continue; const m: P = [0, 0, 0]; m[a] = s; m[e] = p; put([v(a, at(p, -1)), v(a, at(p, 1)), v(e, at(p, 1)), v(e, at(p, -1))], m, lit); }
  }
  for (const x of [-1, 1]) for (const z of o.rear ? [1] : [-1, 1]) put([v(0, [x, 1, z]), v(1, [x, 1, z]), v(2, [x, 1, z])], [x, 1, z], lit);
}

export interface Op {
  /** Centre along the wall, clear width, sill height, height where the arch springs, rise of the arch. */ c: number; w: number; y?: number; spring: number; rise: number;
  depth: number; /** A way through: no back wall. */ door?: boolean; /** Width of the frame mouldings; 0 = none. */ trim?: number; back?: RGB; /** No sill stone, for arches carried by columns. */ bare?: boolean;
}
const opTop = (D: DKit, o: Op, s: number) => o.spring + o.rise * D.arch((s - o.c) / (o.w / 2));
export function outline(D: DKit, o: Op, grow = 0, n = 16): [number, number][] {
  const y0 = o.y ?? 0, w = o.w / 2, p: [number, number][] = [[o.c - w - grow, y0], [o.c - w - grow, lerp(y0, o.spring, 0.5)]];
  for (let k = 0; k <= n; k++) { const f = Math.PI * (1 - k / n), t = Math.cos(f); p.push([o.c + t * (w + grow), o.spring + D.arch(t) * (o.rise + grow)]); }
  p.push([o.c + w + grow, lerp(y0, o.spring, 0.5)], [o.c + w + grow, y0]); return p;
}
/** One flat wall with arched openings and niches cut into it, framed by mouldings or voussoirs. */
export function wallBay(D: DKit, g: Geo, f: Fr, L: number, base: (s: number) => number, top: (s: number) => number, ops: Op[], c: RGB, cell = 0.95) {
  const off = Math.abs(Math.sin(f.x * 3.1 + f.z * 7.7)) * 9; use(g, f).tint(c);
  const strip = (s0: number, s1: number, b0: number, b1: number, t0: number, t1: number, z: number, col: RGB) => {
    const h = Math.max(t0 - b0, t1 - b1); if (h < 0.01) return; t0 = Math.max(t0, b0); t1 = Math.max(t1, b1); const n = Math.ceil(h / cell);
    for (let k = 0; k < n; k++) { const a = k / n, e = (k + 1) / n, q: P[] = [[s0, lerp(b0, t0, a), z], [s1, lerp(b1, t1, a), z], [s1, lerp(b1, t1, e), z], [s0, lerp(b0, t0, e), z]]; g.face(q, [0, 0, 1], q.map((p): [number, number] => [p[0] * g.uv + off, p[1] * g.uv]), col); }
  };
  const plain = (a: number, b: number) => { const n = Math.max(1, Math.ceil((b - a) / cell)); for (let k = 0; k < n; k++) { const s0 = lerp(a, b, k / n), s1 = lerp(a, b, (k + 1) / n); strip(s0, s1, base(s0), base(s1), top(s0), top(s1), 0, c); } };
  let s = -L / 2;
  for (const o of [...ops].sort((a, b) => a.c - b.c)) {
    if (o.c - o.w / 2 > s + 0.01) plain(s, o.c - o.w / 2); s = o.c + o.w / 2; const N = Math.max(8, Math.round(o.w * 3)), at = (k: number) => o.c - Math.cos(k / N * Math.PI) * o.w / 2, y0 = o.y ?? 0, back = o.back ?? shadeC(c, 0.72);
    for (let k = 0; k < N; k++) { const a = at(k), b = at(k + 1), ta = opTop(D, o, a), tb = opTop(D, o, b); strip(a, b, ta, tb, top(a), top(b), 0, c); if (y0 > 0) strip(a, b, base(a), base(b), Math.max(base(a), y0), Math.max(base(b), y0), 0, c); if (!o.door) strip(a, b, y0, y0, ta, tb, -o.depth, back); }
    const P0 = outline(D, o), my = (y0 + o.spring) / 2, len = [0]; for (let k = 1; k < P0.length; k++) len.push(len[k - 1] + Math.hypot(P0[k][0] - P0[k - 1][0], P0[k][1] - P0[k - 1][1]));
    use(g, f).sheet(P0.length - 1, Math.max(1, Math.ceil(o.depth / 0.7)), (u, v) => { const q = P0[Math.round(u * (P0.length - 1))]; return [q[0], q[1], -v * o.depth]; }, (p) => [o.c - p[0], my - p[1], 0], { uv: (u, v) => [v * o.depth * g.uv + off, len[Math.round(u * (P0.length - 1))] * g.uv], col: () => shadeC(c, 0.9) });
    if (!o.door) g.flat([[o.c - o.w / 2, y0, 0], [o.c + o.w / 2, y0, 0], [o.c + o.w / 2, y0, -o.depth], [o.c - o.w / 2, y0, -o.depth]], [0, 1, 0]);
    else use(D.floor, f).tint(D.pave).sheet(Math.ceil(o.w * 1.4), 1, (u, v) => [o.c + (u - 0.5) * o.w, 0, -v * o.depth], [0, 1, 0], { uv: (_u, _v, p) => { const w = world(f, p[0], 0, p[2]); return [w[0] * 0.25, w[2] * 0.25]; } });
    const m = o.trim ?? 0.13; if (m > 0) mould(D, D.cut, f, o, m);
  }
  if (s < L / 2 - 0.01) plain(s, L / 2);
}
/** Frame round an opening: loose voussoirs and quoins, or bundled roll mouldings. */
function mould(D: DKit, g: Geo, f: Fr, o: Op, m: number) {
  const T = D.trim, y0 = o.y ?? 0;
  if (D.style !== 'bells' && o.w > 1.6) {
    const n = Math.max(7, Math.round((o.w + o.rise) * 1.25) | 1), th = m * 3.6, pt = (k: number): [number, number] => { const t = -Math.cos(k / n * Math.PI); return [o.c + t * (o.w / 2 + th * 0.42), o.spring + D.arch(t) * (o.rise + th * 0.42)]; };
    for (let k = 0; k < n; k++) { const a = pt(k), b = pt(k + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = k === n >> 1, w = world(f, (a[0] + b[0]) / 2, 0, 0.06), rz = Math.atan2(b[1] - a[1], b[0] - a[0]); g.at(w[0], (a[1] + b[1]) / 2, w[2], f.ry, 0, rz).tint(T); block(g, D.r, 0, -th / 2, 0, l * 0.965, th * (mid ? 1.4 : 1), mid ? 0.52 : 0.36 + (k & 1) * 0.05, 0.035, { rear: true }); }
    use(g, f).tint(T); for (const s of [-1, 1]) { let y = y0, k = 0; while (y < o.spring - 0.12) { const h = Math.min(0.46 + D.r() * 0.16, o.spring - y), w = k++ & 1 ? th * 1.45 : th; block(g, D.r, o.c + s * (o.w / 2 + w / 2 - 0.03), y, 0.05, w, h * 0.975, 0.34, 0.035, { rear: true }); y += h; } block(g, D.r, o.c + s * (o.w / 2 + th * 0.55), o.spring - 0.1, 0.1, th * 1.75, 0.24, 0.56, 0.05, { rear: true }); }
  } else for (const [q, r, z] of o.w > 1.6 ? [[0.1, m, 0.06], [0.36, m * 0.72, 0.02], [-0.06, m * 0.6, -0.22]] : [[0.05, m * 0.8, 0.02]]) { const p = outline(D, o, q, q === 0.1 ? 16 : 12).map(([a, b]): P => [a, b, z]); use(g, f).tint(T).tube(p, r, q === 0.1 ? 6 : 5); }
  if (y0 > 0.2 && !o.bare) { use(g, f).tint(T); block(g, D.r, o.c, y0 - 0.2, -0.02, o.w + 0.5, 0.2, 0.42, 0.04, { rear: true }); }
}
/** Free-standing or engaged column, springing at height h. */
export function column(D: DKit, g: Geo, x: number, z: number, h: number, R: number, ry = 0, y0 = 0) {
  const r = D.r, T = D.trim, W = shadeC(D.wall, 1.12); g.at(x, y0, z, ry).tint(T);
  block(g, r, 0, 0, 0, R * 2.9, 0.34, R * 2.9, 0.06); block(g, r, 0, 0.34, 0, R * 2.55, 0.2, R * 2.55, 0.05); const b = 0.54, cap = R * 1.25, far = g === D.cut, sg = (n: number) => (far ? Math.round(n * 0.5) : n);
  g.lathe(0, b, 0, [[R * 1.22, 0], [R * 1.3, 0.07], [R * 1.22, 0.17], [R * 1.06, 0.21], [R * 1.1, 0.29], [R * 1.0, 0.36]], sg(20));
  const H = h - b - 0.36 - cap - 0.26, y = b + 0.36;
  if (D.style === 'ember') { const n = Math.round(H / 0.95); for (let k = 0; k < n; k++) { const e = (t: number) => R * (1 - 0.1 * t * t), a = k / n, c = (k + 1) / n, d = H / n; g.tint(shadeC(W, 0.88 + r() * 0.22)).lathe((r() - 0.5) * 0.02, y + a * H, (r() - 0.5) * 0.02, [[e(a) - 0.03, 0], [e(a), 0.03], [lerp(e(a), e(c), 0.5), d * 0.5], [e(c), d - 0.03], [e(c) - 0.03, d]], sg(20)); } }
  else if (D.style === 'sunken') { g.tint(W).lathe(0, y, 0, [[R * 0.95, 0], [R * 0.98, H * 0.25], [R * 0.95, H * 0.5], [R * 0.9, H * 0.75], [R * 0.86, H]], sg(24), { mod: (a) => 0.95 + 0.05 * Math.cos(a * 12) }); g.tint(T); for (const t of [0.33, 0.7]) g.lathe(0, y + H * t, 0, [[R * 0.9, 0], [R * 1.12, 0.05], [R * 1.14, 0.16], [R * 0.9, 0.22]], sg(20)); }
  else { const n = Math.max(4, Math.round(H / 1.1)), pr: [number, number][] = []; for (let k = 0; k <= n; k++) pr.push([R * 0.98, H * k / n]); g.tint(W).lathe(0, y, 0, pr, far ? 32 : 40, { mod: (a) => 0.72 + 0.34 * Math.pow(Math.abs(Math.cos(a * 4)), 0.8) }); g.tint(T).lathe(0, y + H * 0.45, 0, [[R * 0.9, 0], [R * 1.12, 0.06], [R * 1.14, 0.15], [R * 0.9, 0.22]], sg(20)); }
  const c0 = h - cap - 0.26, q = D.style === 'ember' ? R * 0.9 : R * 0.88, lobes = D.style === 'sunken' ? 6 : 8;
  g.tint(T).lathe(0, c0, 0, [[q, 0], [q * 1.14, 0.05], [q, 0.13], [q * 1.05, cap * 0.32], [q * 1.24, cap * 0.62], [q * 1.62, cap * 0.93], [q * 1.5, cap]], sg(32), { mod: (a, k) => (k > 2 && k < 6 ? 1 + 0.1 * Math.abs(Math.cos(a * lobes / 2)) : 1) });
  block(g, r, 0, h - 0.26, 0, R * 3.0, 0.26, R * 3.0, 0.05);
}
/** Paving over a polygon, following its corners, with the baked shading grid the light pools need. */
export function pave(D: DKit, R: Room, y = 0, a = R.a + 0.02, rings = 0) {
  const nu = R.n * Math.max(4, Math.round(side(R) / 0.75)), nv = rings || Math.round(a / 0.6);
  D.floor.at().tint(D.pave).sheet(nu, nv, (u, v) => { const f = u * TAU, q = polyR(R, f, a) * v; return [R.x + Math.sin(f) * q, y, R.z + Math.cos(f) * q]; }, [0, 1, 0], { uv: (_u, _v, p) => [p[0] * 0.25, p[2] * 0.25], loop: true });
}
/** Barrel or pointed vault with ribs, over a straight run from local z = 0 to z = -len. rake lifts it, for stairs. */
export function passage(D: DKit, f: Fr, len: number, hw: number, spring: number, rise: number, o: { ribs?: number; rake?: (z: number) => number; floor?: boolean } = {}) {
  const g = D.stone, prof: [number, number][] = [], rake = o.rake ?? (() => 0), n = 14; for (let k = 0; k < 5; k++) prof.push([-hw, spring * k / 5]); for (let k = 0; k <= n; k++) { const t = -Math.cos(k / n * Math.PI); prof.push([t * hw, spring + rise * D.arch(t)]); } for (let k = 4; k >= 0; k--) prof.push([hw, spring * k / 5]);
  const L = [0]; for (let k = 1; k < prof.length; k++) L.push(L[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1])); const N = prof.length - 1;
  use(g, f).sheet(N, Math.ceil(len / 0.7), (u, v) => { const q = prof[Math.round(u * N)]; return [q[0], q[1] + rake(-v * len), -v * len]; }, (p) => [-p[0], spring * 0.8 + rake(p[2]) - p[1], 0], { uv: (u, v) => [v * len * g.uv, L[Math.round(u * N)] * g.uv], col: (p) => shadeC(p[1] - rake(p[2]) > spring ? D.ceil : D.wall, 1) });
  const m = o.ribs ?? Math.round(len / 2.6); for (let k = 0; k <= m; k++) {
    const z = -len * (m ? k / m : 0.5), y = rake(z), r = 0.17; use(D.cut, f).tint(D.trim).tube(prof.map((q): P => [q[0] * (1 - 0.02 / hw), q[1] - (q[1] > spring ? 0.04 : 0) + y, z]), r, 6);
    if (k > 0 && k < m) for (const s of [-1, 1]) { block(D.cut, D.r, s * (hw + 0.02), y, z, 0.42, 0.5, 0.62, 0.05); block(D.cut, D.r, s * (hw + 0.02), y + spring - 0.12, z, 0.46, 0.22, 0.66, 0.05); }
  }
  if (o.floor !== false) use(D.floor, f).tint(D.pave).sheet(Math.ceil(hw * 3), Math.ceil(len / 0.6), (u, v) => [lerp(-hw - 0.02, hw + 0.02, u), 0, -v * len], [0, 1, 0], { uv: (_u, _v, p) => { const w = world(f, p[0], 0, p[2]); return [w[0] * 0.25, w[2] * 0.25]; } });
}
/** Ribbed dome over a polygon, open at the top by radius oc. */
export function dome(D: DKit, R: Room, a: number, y0: number, H: number, oc: number, rib: number, c = D.ceil) {
  const nu = R.n * 6, nv = 16, qv = (v: number) => lerp(1, oc / a, 1 - Math.cos(v * Math.PI / 2 * 0.98) * 1) , yq = (q: number) => y0 + H * D.arch(q), g = D.stone;
  const at = (f: number, q: number): P => { const k = clamp((1 - q) * 1.4), pr = lerp(polyR(R, f, a), a, k) * q; return [R.x + Math.sin(f) * pr, yq(q), R.z + Math.cos(f) * pr]; };
  g.at().sheet(nu, nv, (u, v) => at(u * TAU, qv(v)), (p) => [R.x - p[0], y0 - 1 - p[1], R.z - p[2]], { loop: true, uv: (u, v) => [Math.round(a * TAU * g.uv) * u, v * a * 1.4 * g.uv], col: () => c });
  const G = D.cut.at().tint(D.trim); for (let k = 0; k < R.n; k++) { const f = (k + 0.5) / R.n * TAU, p: P[] = []; for (let e = 0; e <= 14; e++) { const q = at(f, qv(e / 14)); p.push([lerp(q[0], R.x, 0.012), q[1] - rib * 0.4, lerp(q[2], R.z, 0.012)]); } G.tube(p, rib, 6); if (D.style === 'bells') { const m: P[] = []; for (let e = 0; e <= 14; e++) { const q = at(k / R.n * TAU, qv(e / 14)); m.push([q[0], q[1] - rib * 0.2, q[2]]); } G.tube(m, rib * 0.5, 5); G.at(m[0][0], m[0][1], m[0][2]).lathe(0, 0, 0, [[0, -rib * 2.6], [rib * 0.7, -rib * 1.7], [rib * 0.8, -rib * 0.7], [rib * 1.35, -rib * 0.3], [rib * 1.35, rib * 0.2], [0, rib * 0.25]], 8).at(); } }
  const top = yq(oc / a); if (oc > 0.3) { const ring: P[] = []; for (let e = 0; e <= 32; e++) ring.push([R.x + Math.sin(e / 32 * TAU) * oc * 1.03, top - rib * 0.2, R.z + Math.cos(e / 32 * TAU) * oc * 1.03]); G.tube(ring, rib * 1.35, 7); }
  return top;
}
/** Smooth curve through a few points. */
export function curve(p: P[], n = 6): P[] {
  const o: P[] = []; for (let k = 0; k < p.length - 1; k++) { const a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(p.length - 1, k + 2)]; for (let e = 0; e < n; e++) { const t = e / n; o.push([0, 1, 2].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)) as P); } } o.push(p[p.length - 1]); return o;
}
/** A knotted root or vine along a curve, thinning to its tip, with a few side shoots. */
export function root(D: DKit, pts: P[], r0: number, r1: number, col: RGB, shoots = 0, seg = 7) {
  const r = D.r, w = r0 * 0.22, c = curve(pts, 5).map((p, k, a): P => (k && k < a.length - 1 ? [p[0] + (r() - 0.5) * w, p[1] + (r() - 0.5) * w * 0.6, p[2] + (r() - 0.5) * w] : p));
  D.org.at().tint(shadeC(col, 0.85 + r() * 0.3)).tube(c, (t) => lerp(r0, r1, Math.pow(t, 0.8)) * (1 + 0.14 * Math.sin(t * 19 + r0 * 40)), seg);
  for (let k = 0; k < shoots; k++) { const i = 1 + Math.floor(r() * (c.length - 2)), p = c[i], n = norm([c[i + 1][0] - p[0], c[i + 1][1] - p[1], c[i + 1][2] - p[2]]), l = 0.6 + r() * 1.3, q = (): number => (r() - 0.5) * 1.1; root(D, [p, [p[0] + n[0] * l * 0.4 + q() * 0.5, p[1] + n[1] * l * 0.4 - 0.1, p[2] + n[2] * l * 0.4 + q() * 0.5], [p[0] + n[0] * l * 0.7 + q(), Math.max(0.03, p[1] + n[1] * l - 0.45), p[2] + n[2] * l * 0.7 + q()]], lerp(r0, r1, i / c.length) * 0.5, 0.012, col, 0, 5); }
}
/** Tumbled masonry. */
export function rubble(D: DKit, x: number, z: number, R: number, n: number, big = 0.6) {
  for (let k = 0; k < n; k++) { const a = D.r() * TAU, q = Math.sqrt(D.r()) * R, s = (0.12 + Math.pow(D.r(), 2.2) * big) * (1.25 - q / R * 0.6), up = k < n * 0.25 ? s * 0.7 * (1 - q / R) : 0; D.cast.at(x + Math.cos(a) * q, up + s * 0.22, z + Math.sin(a) * q, D.r() * 6, (D.r() - 0.5) * 0.7, (D.r() - 0.5) * 0.7).tint(D.r() < 0.3 ? D.trim : D.wall); block(D.cast, D.r, 0, -s * 0.45, 0, s * (1 + D.r() * 0.7), s * 0.75, s, s * 0.1, { jitter: s * 0.09 }); }
}
/** Bell with a flared lip, crown loops and a dark, hollow inside. y is the height of the mouth. */
export function bell(g: Geo, x: number, y: number, z: number, s: number, c: RGB, o: { ry?: number; rx?: number; rz?: number; seg?: number } = {}) {
  if ((o.seg ?? 20) < 12) {
    const n = o.seg!; g.at(x, y, z, o.ry ?? 0, 0, 0, s).tint(c).lathe(0, 0, 0, [[0.5, 0], [0.49, 0.07], [0.4, 0.22], [0.34, 0.66], [0.2, 0.86], [0, 0.89]], n).tint(shadeC(c, 1.25)).lathe(0, 0.86, 0, [[0.06, 0], [0.08, 0.08], [0, 0.15]], 5);
    const m = Array.from({ length: n }, (_, k): P => [Math.cos(k / n * TAU) * 0.47, 0.03, Math.sin(k / n * TAU) * 0.47]); g.flat(m, [0, -1, 0], undefined, shadeC(c, 0.16)); return; }
  const pr: [number, number][] = [[0.5, 0], [0.515, 0.04], [0.49, 0.09], [0.43, 0.2], [0.375, 0.36], [0.35, 0.52], [0.345, 0.66], [0.32, 0.76], [0.24, 0.84], [0.1, 0.88], [0, 0.89]], seg = o.seg ?? 20;
  g.at(x, y, z, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, s).tint(c).lathe(0, 0, 0, pr, seg); g.tint(shadeC(c, 1.25)); for (const [r, h] of [[0.452, 0.16], [0.356, 0.5], [0.352, 0.6]]) g.lathe(0, h, 0, [[r - 0.02, 0], [r + 0.022, 0.014], [r - 0.02, 0.03]], seg);
  g.sheet(seg, 5, (u, v) => { const q = [[0.5, 0], [0.4, 0.09], [0.34, 0.3], [0.3, 0.6], [0.2, 0.76], [0, 0.8]][Math.round(v * 5)]; return [Math.cos(u * TAU) * q[0], q[1], Math.sin(u * TAU) * q[0]]; }, (p) => [-p[0], -0.05, -p[2]], { loop: true, col: (p) => shadeC(c, 0.5 - p[1] * 0.4) });
  if (s > 0.4) { g.tint(shadeC(c, 0.9)); for (const a of [0, Math.PI / 2]) { const p: P[] = []; for (let k = 0; k <= 8; k++) { const f = k / 8 * Math.PI; p.push([Math.cos(f) * 0.09 * Math.cos(a), 0.86 + Math.sin(f) * 0.14, Math.cos(f) * 0.09 * Math.sin(a)]); } g.tube(p, 0.022, 5); } g.beam([0, 0.75, 0], [0, 0.06, 0], 0.016, 5).lathe(0, -0.02, 0, [[0, 0], [0.06, 0.03], [0.07, 0.08], [0.02, 0.15]], 10); }
}
/** Two crossed or single hanging cards from the 2 x 2 atlas. cell: 0 strand, 1 leaves, 2 cloth, 3 fern. */
export function card(g: Geo, cell: number, x: number, y: number, z: number, ry: number, w: number, h: number, c: RGB, o: { up?: boolean; cross?: boolean; nv?: number; bow?: number; rx?: number } = {}) {
  const cu = (cell & 1) * 0.5, cv = cell > 1 ? 0.5 : 0, nv = o.nv ?? 3;
  for (const a of o.cross ? [0, Math.PI / 2] : [0]) g.at(x, y, z, ry + a, o.rx ?? 0).sheet(cell === 2 ? 8 : 1, nv, (u, v) => [(u - 0.5) * w, o.up ? v * h : -v * h, (cell === 2 ? Math.sin(u * 17 + x) * 0.07 * (0.4 + v) : 0) + (o.bow ?? 0) * v * v], [0, 0.35, 1], { both: true, uv: (u, v) => [cu + 0.006 + u * 0.488, cv + 0.006 + (o.up ? v : 1 - v) * 0.488], col: (_p, _n, _u, v) => shadeC(c, o.up ? 0.6 + v * 0.5 : 1.05 - v * 0.25) });
}
export { rng, lerp };
